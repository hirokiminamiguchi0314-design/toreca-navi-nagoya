#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""auto_entry.py のユニットテスト（python3 -m unittest test_auto_entry.py -v）

・ダミープロフィール読込
・アダプター判定（google_form / dorasuta / livepocket / generic_form）
・dry-run ガード（ドラスタ通販・LivePocket は --submit でも送信しない）
・モックHTML（Googleフォーム風 / 一般フォーム風 / ドラスタ通販風 / LivePocket風）に対するフィールド判定・フォーム入力
・dry-run 実行（送信されない）／--submit 明示時のみ送信される
"""
from __future__ import annotations

import functools
import http.server
import json
import socketserver
import tempfile
import threading
import unittest
from pathlib import Path

import auto_entry as ae

try:
    from playwright.sync_api import sync_playwright
except Exception:  # noqa: BLE001
    sync_playwright = None

HERE = Path(__file__).resolve().parent
DUMMY_PROFILE = {
    "last": "テスト", "first": "太郎", "kanaLast": "テスト", "kanaFirst": "タロウ",
    "postal": "100-0001", "address": "東京都千代田区千代田1-1 テストビル101",
    "tel": "03-0000-0000", "email": "test@example.com", "x": "@test_user", "memo": "",
}
BIRTHDAY_PROFILE = dict(DUMMY_PROFILE, birthday="1990-01-01")

GOOGLE_FORM_MOCK = """<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>抽選応募フォーム</title></head><body>
<form id="f" onsubmit="window.__submitted=true; return false;">
  <div role="listitem"><div role="heading" aria-level="2" id="q1">姓</div><input type="text" aria-labelledby="q1"></div>
  <div role="listitem"><div role="heading" aria-level="2" id="q2">名</div><input type="text" aria-labelledby="q2"></div>
  <div role="listitem"><div role="heading" aria-level="2" id="q3">セイ</div><input type="text" aria-labelledby="q3"></div>
  <div role="listitem"><div role="heading" aria-level="2" id="q4">メイ</div><input type="text" aria-labelledby="q4"></div>
  <div role="listitem"><div role="heading" aria-level="2" id="q5">郵便番号</div><input type="text" aria-labelledby="q5"></div>
  <div role="listitem"><div role="heading" aria-level="2" id="q6">電話番号</div><input type="text" aria-labelledby="q6"></div>
  <div role="listitem"><div role="heading" aria-level="2" id="q7">住所</div><textarea aria-labelledby="q7"></textarea></div>
  <div role="listitem"><div role="heading" aria-level="2" id="q8">メールアドレス</div><input type="email" aria-labelledby="q8"></div>
  <div role="listitem"><div role="heading" aria-level="2" id="q9">X（旧Twitter）アカウント</div><input type="text" aria-labelledby="q9"></div>
  <div role="listitem"><div role="heading" aria-level="2" id="q10">商品名</div><input type="text" aria-labelledby="q10"></div>
  <div role="listitem"><div role="heading" aria-level="2" id="q11">ニックネーム</div><input type="text" aria-labelledby="q11"></div>
  <div role="button" id="submit" onclick="window.__submitted=true;">送信</div>
</form></body></html>"""

GENERIC_FORM_MOCK = """<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>会員登録</title></head><body>
<form id="f" onsubmit="window.__submitted=true; return false;">
  <label for="ln">姓</label><input id="ln" autocomplete="family-name">
  <label for="fn">名</label><input id="fn" autocomplete="given-name">
  <label for="em">メールアドレス</label><input id="em" type="email" name="email">
  <label for="ph">電話番号</label><input id="ph" type="tel" name="tel">
  <label for="pc">郵便番号</label><input id="pc" name="postal_code" autocomplete="postal-code">
  <label for="ad">住所</label><input id="ad" autocomplete="street-address">
  <input name="company_name" placeholder="会社名">
  <button type="submit">送信する</button>
</form></body></html>"""

# ドラスタ通販（dorasuta.membercard.jp）の抽選応募フォームを模したモック
DORASUTA_FORM_MOCK = """<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>抽選応募フォーム</title></head><body>
<form id="f" onsubmit="window.__submitted=true; return false;">
  <h1>ドラゴンスター通販 抽選応募フォーム</h1>
  <fieldset>
    <legend>応募する商品を選択してください</legend>
    <label><input type="checkbox" name="item[]" value="a" checked>30th CELEBRATION 1BOX</label>
    <label><input type="checkbox" name="item[]" value="b">ストームエメラルダ 1BOX</label>
  </fieldset>
  <div><label for="d_sei">氏名（姓）</label><input id="d_sei" name="last_name" placeholder="山田"></div>
  <div><label for="d_mei">氏名（名）</label><input id="d_mei" name="first_name" placeholder="太郎"></div>
  <div><label for="d_kana">フリガナ</label><input id="d_kana" name="kana" placeholder="ヤマダ タロウ"></div>
  <div><label for="d_mail">メールアドレス</label><input id="d_mail" type="email" name="email"></div>
  <div><label for="d_tel">電話番号</label><input id="d_tel" type="tel" name="tel"></div>
  <div><label for="d_zip">郵便番号</label><input id="d_zip" name="postal_code" placeholder="000-0000"></div>
  <div><label for="d_pref">都道府県</label><input id="d_pref" name="pref"></div>
  <div><label for="d_city">市区町村</label><input id="d_city" name="city"></div>
  <div><label for="d_street">番地</label><input id="d_street" name="street"></div>
  <div><label for="d_bld">建物名</label><input id="d_bld" name="building"></div>
  <label><input type="checkbox" id="d_agree" name="agree">上記の内容を確認し、応募規約に同意します</label>
  <label><input type="checkbox" id="d_mailmaga" name="newsletter">メールマガジンの配信を希望する</label>
  <button type="submit" id="d_submit">応募する</button>
</form></body></html>"""

# LivePocket（t.livepocket.jp）の抽選申込フォームを模したモック
LIVEPOCKET_FORM_MOCK = """<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>LivePocket 申込</title></head><body>
<form id="f" onsubmit="window.__submitted=true; return false;">
  <h1>30th CELEBRATION 1BOX 抽選</h1>
  <label for="lp_sei">姓</label><input id="lp_sei" name="familyName">
  <label for="lp_mei">名</label><input id="lp_mei" name="givenName">
  <label for="lp_sei_kana">セイ</label><input id="lp_sei_kana" name="familyNameKana">
  <label for="lp_mei_kana">メイ</label><input id="lp_mei_kana" name="givenNameKana">
  <label for="lp_mail">メールアドレス</label><input id="lp_mail" type="email" name="email">
  <label for="lp_tel">電話番号</label><input id="lp_tel" type="tel" name="tel">
  <label for="lp_bd">生年月日</label><input id="lp_bd" name="birthday" placeholder="1990/01/01">
  <label for="lp_zip">郵便番号</label><input id="lp_zip" name="postalCode">
  <label for="lp_addr">住所</label><input id="lp_addr" name="address">
  <label for="lp_qty">チケット枚数</label>
  <select id="lp_qty" name="quantity"><option value="">選択してください</option><option value="1" selected>1枚</option><option value="2">2枚</option></select>
  <label><input type="radio" name="slot" value="a" checked>12月28日 第1部</label>
  <label><input type="radio" name="slot" value="b">12月28日 第2部</label>
  <label><input type="checkbox" id="lp_agree" name="agree">利用規約と個人情報の取り扱いに同意します</label>
  <label><input type="checkbox" id="lp_news" name="newsletter">お得な情報の配信を受け取る</label>
  <button type="submit" id="lp_submit">申込を確定する</button>
</form></body></html>"""


def _parse_js_result(raw):
    """page.evaluate の戻り値は dict のことが多いが、念のため JSON 文字列にも対応。"""
    if isinstance(raw, str):
        return json.loads(raw)
    return raw


class ProfileTests(unittest.TestCase):
    def test_example_profile_loads(self):
        prof = ae.load_profile(ae.EXAMPLE_PROFILE)
        self.assertEqual(prof["last"], "山田")
        self.assertEqual(prof["first"], "太郎")
        self.assertEqual(prof["email"], "example@example.com")
        # _about / _fields のような説明キーは読み込まれない
        self.assertNotIn("_about", prof)
        self.assertNotIn("_fields", prof)
        self.assertEqual(set(prof.keys()), set(ae.PROFILE_KEYS))

    def test_missing_profile_raises(self):
        with self.assertRaises(ae.AutoEntryError):
            ae.load_profile(HERE / "__not_exists__.json")

    def test_empty_profile_raises(self):
        with tempfile.TemporaryDirectory() as td:
            p = Path(td) / "local_profile.json"
            p.write_text(json.dumps({"_about": "empty", "last": "", "email": ""}), encoding="utf-8")
            with self.assertRaises(ae.AutoEntryError):
                ae.load_profile(p)

    def test_values_are_trimmed_and_strings(self):
        with tempfile.TemporaryDirectory() as td:
            p = Path(td) / "local_profile.json"
            p.write_text(json.dumps({"last": "  テスト ", "email": " test@example.com "}, ensure_ascii=False), encoding="utf-8")
            prof = ae.load_profile(p)
            self.assertEqual(prof["last"], "テスト")
            self.assertEqual(prof["email"], "test@example.com")
            self.assertEqual(prof["first"], "")

    def test_example_profile_flag(self):
        self.assertTrue(ae.is_example_profile(ae.load_profile(ae.EXAMPLE_PROFILE)))
        self.assertFalse(ae.is_example_profile(DUMMY_PROFILE))


class AdapterAndGuardTests(unittest.TestCase):
    def test_detect_adapter(self):
        self.assertEqual(ae.detect_adapter("https://docs.google.com/forms/d/e/ABC/viewform"), "google_form")
        self.assertEqual(ae.detect_adapter("https://docs.google.com/document/d/ABC"), "generic_form")
        self.assertEqual(ae.detect_adapter("https://example.com/form"), "generic_form")
        self.assertEqual(ae.detect_adapter("https://www.gangi.co.jp/blog/drawsale-737"), "generic_form")
        # ドラスタ通販（dorasuta.membercard.jp 配下）
        self.assertEqual(ae.detect_adapter("https://dorasuta.membercard.jp/lottery"), "dorasuta")
        self.assertEqual(ae.detect_adapter("https://dorasuta.membercard.jp/lottery-entry?ekey=abc"), "dorasuta")
        # LivePocket（livepocket.jp / t.livepocket.jp）
        self.assertEqual(ae.detect_adapter("https://t.livepocket.jp/e/jy-cp"), "livepocket")
        self.assertEqual(ae.detect_adapter("https://livepocket.jp/p/hpmzs"), "livepocket")
        # 別店舗の membercard.jp は汎用フォームのまま
        self.assertEqual(ae.detect_adapter("https://torecaplaza55.membercard.jp/lottery"), "generic_form")
        # なりすましホストは拾わない
        self.assertEqual(ae.detect_adapter("https://dorasuta.membercard.jp.evil.example/lottery"), "generic_form")
        self.assertEqual(ae.detect_adapter("https://livepocket.jp.evil.example/e/x"), "generic_form")

    def test_resolve_adapter(self):
        self.assertEqual(ae.resolve_adapter("auto", "https://docs.google.com/forms/d/e/x/viewform"), "google_form")
        self.assertEqual(ae.resolve_adapter("generic_form", "https://docs.google.com/forms/d/e/x/viewform"), "generic_form")
        self.assertEqual(ae.resolve_adapter("auto", "https://dorasuta.membercard.jp/lottery"), "dorasuta")
        self.assertEqual(ae.resolve_adapter("auto", "https://t.livepocket.jp/e/abc"), "livepocket")
        self.assertEqual(ae.resolve_adapter("dorasuta", "https://example.com/form"), "dorasuta")
        self.assertEqual(ae.resolve_adapter("livepocket", "https://example.com/form"), "livepocket")
        with self.assertRaises(ae.AutoEntryError):
            ae.resolve_adapter("unknown", "https://example.com")

    def test_parser_choices_include_site_adapters(self):
        choices = ae.build_parser()._option_string_actions["--adapter"].choices
        for name in ("auto", "google_form", "dorasuta", "livepocket", "generic_form"):
            self.assertIn(name, choices)

    def test_dorasuta_and_livepocket_never_auto_submit(self):
        # --submit 相当（dry_run=False）でもブラウザを起動せずに止める
        for adapter, url in (("dorasuta", "https://dorasuta.membercard.jp/lottery"),
                             ("livepocket", "https://t.livepocket.jp/e/abc")):
            with self.subTest(adapter=adapter):
                with self.assertRaises(ae.AutoEntryError) as cm:
                    ae.run_entry(url, DUMMY_PROFILE, adapter=adapter, dry_run=False)
                self.assertIn("本人操作", str(cm.exception))
        with self.assertRaises(ae.AutoEntryError):
            ae.guard_no_auto_submit("dorasuta")
        with self.assertRaises(ae.AutoEntryError):
            ae.guard_no_auto_submit("livepocket")
        ae.guard_no_auto_submit("google_form")  # Googleフォームは従来どおり

    def test_cli_submit_is_rejected_for_dorasuta_and_livepocket(self):
        with tempfile.TemporaryDirectory() as td:
            prof_path = Path(td) / "local_profile.json"
            prof_path.write_text(json.dumps(DUMMY_PROFILE, ensure_ascii=False), encoding="utf-8")
            rc1 = ae.main(["--url", "https://dorasuta.membercard.jp/lottery", "--adapter", "dorasuta", "--submit", "--profile", str(prof_path)])
            rc2 = ae.main(["--url", "https://t.livepocket.jp/e/abc", "--submit", "--profile", str(prof_path)])
            self.assertEqual(rc1, 2)
            self.assertEqual(rc2, 2)

    def test_dry_run_guard_blocks_by_default(self):
        with self.assertRaises(ae.DryRunSubmitBlocked):
            ae.guard_dry_run(True)
        ae.guard_dry_run(True, allow_submit=True)  # 明示時は通る
        ae.guard_dry_run(False)                    # --submit なら通る

    def test_parser_default_is_dry_run(self):
        args = ae.build_parser().parse_args(["--url", "https://example.com/form"])
        self.assertFalse(args.submit)   # 既定は送信しない
        self.assertFalse(args.dry_run)  # フラグなし = main() 内で暗黙の dry-run（dry_run = not args.submit）


@unittest.skipUnless(sync_playwright is not None, "playwright が無い環境ではスキップ")
class MockFormTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch(headless=True)

    @classmethod
    def tearDownClass(cls):
        try:
            cls.browser.close()
        finally:
            cls.pw.stop()

    def _fill(self, html, profile):
        page = self.browser.new_page(viewport={"width": 430, "height": 932})
        page.set_content(html)
        page.add_script_tag(path=str(ae.CONTENT_FILL_JS))
        res = _parse_js_result(page.evaluate("(p) => window.__cmAutoFill.fill(p)", profile))
        values = page.evaluate("""() => Array.from(document.querySelectorAll('input,textarea')).map(e => e.value)""")
        submitted = page.evaluate("() => !!window.__submitted")
        page.close()
        return res, values, submitted

    def test_google_form_mock_classify_and_fill(self):
        res, values, submitted = self._fill(GOOGLE_FORM_MOCK, DUMMY_PROFILE)
        self.assertEqual(res["filled"], 9, res)
        self.assertEqual(res["fields"], ["last", "first", "kanaLast", "kanaFirst", "postal", "tel", "address", "email", "x"])
        self.assertEqual(res["missingLabels"], [])
        self.assertEqual(values[:9], [
            "テスト", "太郎", "テスト", "タロウ", "100-0001", "03-0000-0000",
            "東京都千代田区千代田1-1 テストビル101", "test@example.com", "@test_user",
        ])
        # 商品名・ニックネームは空のまま（誤入力しない）
        self.assertEqual(values[9], "")
        self.assertEqual(values[10], "")
        # 送信ボタンは絶対に押されない
        self.assertFalse(submitted)
        self.assertEqual(res["alreadyFilled"], [])

    def test_generic_form_mock_classify_and_fill(self):
        res, values, submitted = self._fill(GENERIC_FORM_MOCK, DUMMY_PROFILE)
        self.assertEqual(res["filled"], 6, res)
        self.assertEqual(res["fields"], ["last", "first", "email", "tel", "postal", "address"])
        self.assertEqual(values[:6], [
            "テスト", "太郎", "test@example.com", "03-0000-0000", "100-0001", "東京都千代田区千代田1-1 テストビル101",
        ])
        self.assertEqual(values[6], "")  # 会社名は触らない
        self.assertFalse(submitted)
        # kanaLast/kanaFirst/x はこのページに欄が無い → missing に載る
        self.assertIn("セイ", res["missingLabels"])
        self.assertIn("Xハンドル", res["missingLabels"])

    def test_already_filled_field_is_not_overwritten(self):
        html = GENERIC_FORM_MOCK.replace('<input id="ln" autocomplete="family-name">',
                                         '<input id="ln" autocomplete="family-name" value="既入力">')
        res, values, submitted = self._fill(html, DUMMY_PROFILE)
        self.assertEqual(values[0], "既入力")
        self.assertIn("姓", res["alreadyFilled"])
        self.assertEqual(res["filled"], 5)
        self.assertFalse(submitted)

    def test_classify_text_unit_cases(self):
        page = self.browser.new_page()
        page.set_content("<p>x</p>")
        page.add_script_tag(path=str(ae.CONTENT_FILL_JS))
        cases = {
            "メールアドレス": "email", "E-mail": "email", "電話番号": "tel", "TEL（ハイフンなし）": "tel",
            "郵便番号": "postal", "住所（都道府県から）": "address", "お名前": "fullName", "氏名": "fullName",
            "姓": "last", "名": "first", "セイ": "kanaLast", "メイ": "kanaFirst",
            "姓（カナ）": "kanaLast", "名（カナ）": "kanaFirst", "X（旧Twitter）アカウント": "x",
            "商品名": None, "ニックネーム": None,
            # フリガナ（姓・名に分かれていない）・生年月日・分割住所（ドラスタ通販 / LivePocket 対応）
            "フリガナ": "kanaFull", "フリガナ（全角カナ）": "kanaFull", "氏名（カナ）": "kanaFull",
            "氏名（姓）": "last", "氏名（名）": "first", "お名前（姓）": "last", "お名前（名）": "first",
            "生年月日": "birthday", "誕生日": "birthday", "birthday": "birthday",
            "都道府県": "pref", "市区町村": "city", "番地": "street", "建物名": "building", "番地・建物": "street",
        }
        got = {k: page.evaluate("(t) => window.__cmAutoFill.classifyText(t)", k) for k in cases}
        page.close()
        self.assertEqual(got, cases)

    def test_split_address_unit_cases(self):
        page = self.browser.new_page()
        page.set_content("<p>x</p>")
        page.add_script_tag(path=str(ae.CONTENT_FILL_JS))
        cases = {
            "東京都千代田区千代田1-1 テストビル101": {"pref": "東京都", "city": "千代田区", "street": "千代田1-1", "building": "テストビル101"},
            "愛知県岡崎市明大寺町2-1-2": {"pref": "愛知県", "city": "岡崎市", "street": "明大寺町2-1-2"},
            "北海道札幌市中央区北1条西2丁目": {"pref": "北海道", "city": "札幌市中央区", "street": "北1条西2丁目"},
            "京都府京都市左京区一乗寺1-2-3": {"pref": "京都府", "city": "京都市左京区", "street": "一乗寺1-2-3"},
        }
        got = {k: page.evaluate("(a) => window.__cmAutoFill.splitAddress(a)", k) for k in cases}
        page.close()
        self.assertEqual(got, cases)


@unittest.skipUnless(sync_playwright is not None, "playwright が無い環境ではスキップ")
class SiteAdapterFormTests(unittest.TestCase):
    """ドラスタ通販・LivePocket の専用アダプター（モックHTML・実サイトへは一切アクセスしない）"""

    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch(headless=True)

    @classmethod
    def tearDownClass(cls):
        try:
            cls.browser.close()
        finally:
            cls.pw.stop()

    def _fill(self, html, profile, site=None, url=None):
        """url を指定した場合は page.route でモックHTMLを返し、実サイトへは通信しない。"""
        page = self.browser.new_page(viewport={"width": 430, "height": 932})
        try:
            if url:
                page.route("**/*", lambda route: route.fulfill(status=200, content_type="text/html; charset=utf-8", body=html))
                page.goto(url, wait_until="load", timeout=15000)
            else:
                page.set_content(html)
            page.add_script_tag(path=str(ae.CONTENT_FILL_JS))
            expr = "([p, s]) => window.__cmAutoFill.fill(p, s ? {site: s} : {})" if site else "(p) => window.__cmAutoFill.fill(p)"
            arg = [profile, site] if site else profile
            res = _parse_js_result(page.evaluate(expr, arg))
            values = page.evaluate("""() => {
              const o = {};
              document.querySelectorAll('input,textarea').forEach(e => { o[e.id || e.name || e.type] = e.type === 'checkbox' || e.type === 'radio' ? e.checked : e.value; });
              return o;
            }""")
            submitted = page.evaluate("() => !!window.__submitted")
            return res, values, submitted
        finally:
            page.close()

    def test_dorasuta_adapter_fill_split_address_agree_and_products(self):
        res, values, submitted = self._fill(DORASUTA_FORM_MOCK, DUMMY_PROFILE, site="dorasuta")
        self.assertEqual(res["site"], "dorasuta")
        self.assertEqual(values["d_sei"], "テスト")
        self.assertEqual(values["d_mei"], "太郎")
        self.assertEqual(values["d_kana"], "テスト タロウ")
        self.assertEqual(values["d_mail"], "test@example.com")
        self.assertEqual(values["d_tel"], "03-0000-0000")
        self.assertEqual(values["d_zip"], "100-0001")
        # 分割住所：都道府県 / 市区町村 / 番地 / 建物名
        self.assertEqual(values["d_pref"], "東京都")
        self.assertEqual(values["d_city"], "千代田区")
        self.assertEqual(values["d_street"], "千代田1-1")
        self.assertEqual(values["d_bld"], "テストビル101")
        # 同意・確認チェックだけを入れ、メルマガ（任意オプトイン）は触らない
        self.assertTrue(values["d_agree"])
        self.assertFalse(values["d_mailmaga"])
        self.assertEqual(res["agreeChecked"], 1)
        self.assertEqual(res["agreeAlready"], 0)
        # 選択中の商品名を案内用に返す（チェック済みの 30th CELEBRATION 1BOX のみ）
        self.assertEqual(len(res["products"]), 1)
        self.assertIn("30th CELEBRATION 1BOX", res["products"][0])
        self.assertIn("ドラスタ通販", res["guidance"])
        self.assertIn("30th CELEBRATION 1BOX", res["guidance"])
        self.assertIn("本人操作", res["guidance"])
        # 送信ボタンは絶対に押されない
        self.assertFalse(submitted)
        # 分割住所が入ったので「住所」は missing にしない
        self.assertNotIn("住所", res["missingLabels"])

    def test_dorasuta_site_detected_from_hostname(self):
        res, values, submitted = self._fill(DORASUTA_FORM_MOCK, DUMMY_PROFILE,
                                            url="https://dorasuta.membercard.jp/lottery-entry?ekey=test")
        self.assertEqual(res["site"], "dorasuta")
        self.assertEqual(values["d_sei"], "テスト")
        self.assertTrue(values["d_agree"])
        self.assertFalse(submitted)

    def test_livepocket_adapter_fill_birthday_agree_and_selections(self):
        res, values, submitted = self._fill(LIVEPOCKET_FORM_MOCK, BIRTHDAY_PROFILE,
                                            url="https://t.livepocket.jp/e/test-only-mock")
        self.assertEqual(res["site"], "livepocket")
        self.assertEqual(values["lp_sei"], "テスト")
        self.assertEqual(values["lp_mei"], "太郎")
        self.assertEqual(values["lp_sei_kana"], "テスト")
        self.assertEqual(values["lp_mei_kana"], "タロウ")
        self.assertEqual(values["lp_mail"], "test@example.com")
        self.assertEqual(values["lp_tel"], "03-0000-0000")
        self.assertEqual(values["lp_bd"], "1990-01-01")
        self.assertEqual(values["lp_zip"], "100-0001")
        self.assertEqual(values["lp_addr"], "東京都千代田区千代田1-1 テストビル101")
        self.assertTrue(values["lp_agree"])
        self.assertFalse(values["lp_news"])  # 配信希望は触らない
        self.assertEqual(res["agreeChecked"], 1)
        # 選択中の項目（枚数・日程）を案内用に返す
        joined = " / ".join(res["selections"])
        self.assertIn("1枚", joined)
        self.assertIn("12月28日 第1部", joined)
        self.assertNotIn("同意します", joined)  # 同意チェックは selections に混ぜない
        self.assertIn("LivePocket", res["guidance"])
        self.assertIn("本人操作", res["guidance"])
        self.assertFalse(submitted)

    def test_livepocket_without_birthday_leaves_field_empty(self):
        res, values, submitted = self._fill(LIVEPOCKET_FORM_MOCK, DUMMY_PROFILE,
                                            url="https://t.livepocket.jp/e/test-only-mock")
        self.assertEqual(values["lp_bd"], "")
        self.assertNotIn("生年月日", res["missingLabels"])
        self.assertFalse(submitted)

    def test_chrome_message_listener_passes_site_option(self):
        """ポップアップからの cm-auto-fill メッセージ（options.site 付き）が fill まで届く。"""
        page = self.browser.new_page(viewport={"width": 430, "height": 932})
        try:
            page.set_content("<p>x</p>")
            page.evaluate("() => { window.__listeners = []; window.chrome = { runtime: { onMessage: { addListener: (fn) => window.__listeners.push(fn) } } }; }")
            page.add_script_tag(path=str(ae.CONTENT_FILL_JS))
            res = page.evaluate("""() => {
                let got = null;
                window.__listeners[0]({ type: 'cm-auto-fill', profile: { last: 'テスト', first: '太郎', email: 'a@example.com' }, options: { site: 'dorasuta' } }, {}, (r) => { got = r; });
                return got;
            }""")
            res = _parse_js_result(res)
            self.assertTrue(res["ok"])
            self.assertEqual(res["site"], "dorasuta")
            self.assertIn("ドラスタ通販", res["guidance"])
        finally:
            page.close()


@unittest.skipUnless(sync_playwright is not None, "playwright が無い環境ではスキップ")
class DryRunEndToEndTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        root = Path(cls.tmp.name)
        (root / "google.html").write_text(GOOGLE_FORM_MOCK, encoding="utf-8")
        (root / "generic.html").write_text(GENERIC_FORM_MOCK, encoding="utf-8")
        (root / "dorasuta.html").write_text(DORASUTA_FORM_MOCK, encoding="utf-8")
        (root / "livepocket.html").write_text(LIVEPOCKET_FORM_MOCK, encoding="utf-8")
        class Quiet(http.server.SimpleHTTPRequestHandler):
            def log_message(self, *a):  # noqa: D401
                pass
        handler = functools.partial(Quiet, directory=str(root))
        cls.httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
        cls.port = cls.httpd.server_address[1]
        cls.thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.thread.start()
        cls.shots = root / "screenshots"

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()
        cls.tmp.cleanup()

    def test_dry_run_stops_before_submit_and_saves_screenshot(self):
        url = f"http://127.0.0.1:{self.port}/google.html"
        result = ae.run_entry(url, DUMMY_PROFILE, adapter="google_form", dry_run=True, screenshot_dir=self.shots)
        self.assertEqual(result["adapter"], "google_form")
        self.assertTrue(result["dry_run"])
        self.assertFalse(result["submitted"])
        self.assertTrue(result["submit_button_found"])
        self.assertEqual(result["filled"], 9)
        self.assertTrue(Path(result["screenshot"]).exists())
        self.assertGreater(Path(result["screenshot"]).stat().st_size, 1000)

    def test_submit_only_when_explicitly_requested(self):
        url = f"http://127.0.0.1:{self.port}/generic.html"
        result = ae.run_entry(url, DUMMY_PROFILE, adapter="generic_form", dry_run=False, screenshot_dir=self.shots)
        self.assertEqual(result["adapter"], "generic_form")
        self.assertFalse(result["dry_run"])
        self.assertTrue(result["submitted"])
        self.assertTrue(Path(result["screenshot"]).exists())
        self.assertTrue(Path(result["after_submit_screenshot"]).exists())

    def test_cli_rejects_dry_run_and_submit_together(self):
        with self.assertRaises(SystemExit):
            ae.main(["--url", f"http://127.0.0.1:{self.port}/google.html", "--dry-run", "--submit"])

    def test_cli_dry_run_default_with_temp_profile(self):
        prof_path = Path(self.tmp.name) / "local_profile.json"
        prof_path.write_text(json.dumps(DUMMY_PROFILE, ensure_ascii=False), encoding="utf-8")
        rc = ae.main([
            "--url", f"http://127.0.0.1:{self.port}/generic.html",
            "--profile", str(prof_path), "--out", str(self.shots),
        ])
        self.assertEqual(rc, 0)

    def test_dry_run_dorasuta_adapter_on_local_mock(self):
        url = f"http://127.0.0.1:{self.port}/dorasuta.html"
        result = ae.run_entry(url, DUMMY_PROFILE, adapter="dorasuta", dry_run=True, screenshot_dir=self.shots)
        self.assertEqual(result["adapter"], "dorasuta")
        self.assertEqual(result["site"], "dorasuta")
        self.assertTrue(result["dry_run"])
        self.assertFalse(result["submitted"])
        self.assertTrue(result["submit_button_found"])  # 見つけるだけ（押さない）
        self.assertEqual(result["filled"], 10)  # 姓・名・フリガナ・メール・電話・郵便・都道府県・市区町村・番地・建物名
        self.assertEqual(result["agree_checked"], 1)
        self.assertIn("30th CELEBRATION 1BOX", " / ".join(result["products"]))
        self.assertIn("ドラスタ通販", result["guidance"])
        self.assertTrue(Path(result["screenshot"]).exists())

    def test_dry_run_livepocket_adapter_on_local_mock(self):
        url = f"http://127.0.0.1:{self.port}/livepocket.html"
        result = ae.run_entry(url, BIRTHDAY_PROFILE, adapter="livepocket", dry_run=True, screenshot_dir=self.shots)
        self.assertEqual(result["adapter"], "livepocket")
        self.assertEqual(result["site"], "livepocket")
        self.assertFalse(result["submitted"])
        self.assertTrue(result["submit_button_found"])
        self.assertEqual(result["filled"], 9)  # 姓・名・セイ・メイ・メール・電話・生年月日・郵便・住所
        self.assertEqual(result["agree_checked"], 1)
        self.assertIn("1枚", " / ".join(result["selections"]))
        self.assertTrue(Path(result["screenshot"]).exists())
        # --submit を明示しても LivePocket アダプターでは送信しない（AutoEntryError）
        with self.assertRaises(ae.AutoEntryError):
            ae.run_entry(url, BIRTHDAY_PROFILE, adapter="livepocket", dry_run=False, screenshot_dir=self.shots)

    def test_login_page_is_not_filled_or_entered(self):
        login_html = "<!doctype html><html lang=\"ja\"><head><meta charset=\"utf-8\"><title>ログイン</title></head><body><h1>会員ログイン</h1><form onsubmit=\"window.__submitted=true; return false;\"><label for=\"u\">メールアドレス</label><input id=\"u\" name=\"email\"><label for=\"pw\">パスワード</label><input id=\"pw\" type=\"password\" name=\"password\"><button type=\"submit\">ログイン</button></form></body></html>"
        path = Path(self.tmp.name) / "login.html"
        path.write_text(login_html, encoding="utf-8")
        url = f"http://127.0.0.1:{self.port}/login.html"
        result = ae.run_entry(url, DUMMY_PROFILE, adapter="dorasuta", dry_run=True, screenshot_dir=self.shots)
        self.assertEqual(result["blocked"], "login")
        self.assertEqual(result["filled"], 0)
        self.assertFalse(result["submitted"])
        self.assertTrue(Path(result["screenshot"]).exists())
        self.assertIn("ログイン", result["guidance"])


@unittest.skipUnless(sync_playwright is not None, "playwright が無い環境ではスキップ")
class PopupUiTests(unittest.TestCase):
    """Chrome拡張ポップアップ（popup.html）: 360px固定幅・対応サイト表示・送信する options.site"""

    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch(headless=True)
        cls.popup_uri = (HERE / "chrome-extension" / "popup.html").resolve().as_uri()

    @classmethod
    def tearDownClass(cls):
        try:
            cls.browser.close()
        finally:
            cls.pw.stop()

    def _open(self, tab_url):
        ctx = self.browser.new_context(viewport={"width": 360, "height": 900}, locale="ja-JP")
        stub = """
          window.__sentMsgs = [];
          window.chrome = {
            storage: { local: {
              get: () => Promise.resolve({ cmAutoEntryProfile: { last: '山田', first: '太郎', email: 'example@example.com' } }),
              set: () => Promise.resolve(),
              remove: () => Promise.resolve()
            } },
            tabs: {
              query: () => Promise.resolve([{ id: 7, url: %s }]),
              sendMessage: (id, msg) => {
                window.__sentMsgs.push(msg);
                return Promise.resolve({ ok: true, site: msg.options && msg.options.site, filled: 1, fieldLabels: ['姓'], alreadyFilled: [], missingLabels: [], candidates: 3, agreeChecked: 1, agreeAlready: 0, agreeLabels: ['応募規約に同意します'], products: ['30th CELEBRATION 1BOX'], selections: [], guidance: 'ドラスタ通販：ログイン・Cloudflare認証・最終送信ボタンは押しません（本人操作）。' });
              }
            },
            scripting: { executeScript: () => Promise.resolve([]) }
          };
        """ % json.dumps(tab_url, ensure_ascii=False)
        ctx.add_init_script(stub)
        pg = ctx.new_page()
        pg.goto(self.popup_uri)
        pg.wait_for_timeout(350)
        return ctx, pg

    def test_popup_width_fixed_360_and_site_chips(self):
        cases = (
            ("https://dorasuta.membercard.jp/lottery-entry?ekey=x", "dorasuta", "ドラスタ通販", "ログイン・Cloudflare認証"),
            ("https://t.livepocket.jp/e/abc", "livepocket", "LivePocket", "ログイン・決済"),
            ("https://docs.google.com/forms/d/e/ABC/viewform", "google_form", "Googleフォーム", ""),
            ("https://example.com/form", "generic_form", "汎用フォーム", ""),
        )
        for url, site, label, guard in cases:
            with self.subTest(url=url):
                ctx, pg = self._open(url)
                try:
                    s = pg.evaluate("""() => {
                      const de = document.documentElement;
                      const chips = [...document.querySelectorAll('.siteChip')].map(c => ({ site: c.dataset.site, text: c.textContent, on: c.classList.contains('on'), right: Math.round(c.getBoundingClientRect().right) }));
                      return { innerW: innerWidth, scrollW: Math.max(de.scrollWidth, document.body.scrollWidth),
                               chips, cur: document.getElementById('curSite').textContent,
                               labels: chips.map(c => c.text) };
                    }""")
                    self.assertEqual(s["innerW"], 360)
                    self.assertEqual(s["scrollW"], 360)  # 360px固定・横溢れなし
                    self.assertEqual([c["site"] for c in s["chips"] if c["on"]], [site])
                    self.assertTrue(all(c["right"] <= 360 for c in s["chips"]))
                    self.assertIn(label, s["cur"])
                    if guard:
                        self.assertIn(guard, s["cur"])
                    for lab in ("Googleフォーム", "ドラスタ通販", "LivePocket", "汎用フォーム"):
                        self.assertIn(lab, s["labels"])
                finally:
                    ctx.close()

    def test_popup_autofill_sends_site_option_and_renders_guidance(self):
        ctx, pg = self._open("https://dorasuta.membercard.jp/lottery-entry?ekey=x")
        try:
            pg.click("#autofillBtn")
            pg.wait_for_timeout(300)
            sent = pg.evaluate("() => window.__sentMsgs")
            self.assertEqual(len(sent), 1)
            self.assertEqual(sent[0]["type"], "cm-auto-fill")
            self.assertEqual(sent[0]["options"]["site"], "dorasuta")
            res = pg.evaluate("() => document.getElementById('result').innerText")
            self.assertIn("同意・確認チェック", res)
            self.assertIn("30th CELEBRATION 1BOX", res)
            self.assertIn("送信ボタンは押していません", res)
        finally:
            ctx.close()


if __name__ == "__main__":
    unittest.main(verbosity=2)
