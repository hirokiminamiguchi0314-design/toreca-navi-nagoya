#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""auto_entry.py のユニットテスト（python3 -m unittest test_auto_entry.py -v）

・ダミープロフィール読込
・アダプター判定
・dry-run ガード
・モックHTML（Googleフォーム風 / 一般フォーム風）に対するフィールド判定・フォーム入力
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

    def test_resolve_adapter(self):
        self.assertEqual(ae.resolve_adapter("auto", "https://docs.google.com/forms/d/e/x/viewform"), "google_form")
        self.assertEqual(ae.resolve_adapter("generic_form", "https://docs.google.com/forms/d/e/x/viewform"), "generic_form")
        with self.assertRaises(ae.AutoEntryError):
            ae.resolve_adapter("unknown", "https://example.com")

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
        }
        got = {k: page.evaluate("(t) => window.__cmAutoFill.classifyText(t)", k) for k in cases}
        page.close()
        self.assertEqual(got, cases)


@unittest.skipUnless(sync_playwright is not None, "playwright が無い環境ではスキップ")
class DryRunEndToEndTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        root = Path(cls.tmp.name)
        (root / "google.html").write_text(GOOGLE_FORM_MOCK, encoding="utf-8")
        (root / "generic.html").write_text(GENERIC_FORM_MOCK, encoding="utf-8")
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


if __name__ == "__main__":
    unittest.main(verbosity=2)
