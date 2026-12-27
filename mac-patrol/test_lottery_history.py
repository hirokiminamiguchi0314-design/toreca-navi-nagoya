#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""job_lottery.py の「購入履歴必要」判定（needs_purchase_history）のユニットテスト

実行: python3 test_lottery_history.py
ネットワーク不要。card-market/entry-launcher.js の自動検出バッジと同じ規則を検証する。
"""
from __future__ import annotations

import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import job_lottery as jl  # noqa: E402


def rec(**kw):
    base = {
        "id": "lt-test", "title": "pokemon", "name": "", "store": "", "url": "https://example.com/item",
        "start": "2026-12-27T10:00:00+09:00", "end": "2026-12-28T23:59:00+09:00",
        "observed": "2026-12-27T12:00:00+09:00", "verified": True, "kind": "lottery",
    }
    base.update(kw)
    return base


class NeedPurchaseHistoryTests(unittest.TestCase):
    def test_text_keywords_need(self):
        cases = [
            "ポケモンカード151 1BOX(5,800円・抽選販売・期間中3,300円以上の購入履歴が条件)",
            "30th CELEBRATION 1BOX 抽選販売(購入履歴1回以上の会員限定)",
            "超電ブレイカー 1BOX(12/1以降に1万円以上の購入者限定)",
            "抽選販売（過去30日以内にご購入いただいた方限定）",
            "抽選販売（ご購入いただいた方限定）",
            "抽選販売（ご利用いただいたお客様限定）",
            "抽選販売（過去に購入された方）",
        ]
        for name in cases:
            with self.subTest(name=name):
                self.assertTrue(jl.needs_purchase_history(rec(name=name)))

    def test_conditions_purchase_history_tag(self):
        self.assertTrue(jl.needs_purchase_history(rec(name="30th CELEBRATION BOX（抽選販売）", conditions="会員登録・購入実績")))

    def test_receipt_condition_context(self):
        # conditions タグに「レシート」→ 条件文脈とみなす
        self.assertTrue(jl.needs_purchase_history(rec(name="30th CELEBRATION 1BOX(定価抽選販売)", store="HOBBY BASE (R)(ホビー通販)", conditions="会員登録・レシート")))
        # 本文で「レシート持参」明示
        self.assertTrue(jl.needs_purchase_history(rec(name="抽選販売（レシート持参が必要です）")))
        # レシートに触れているだけ（条件文脈なし）では付けない
        self.assertFalse(jl.needs_purchase_history(rec(name="抽選販売のお知らせ", note="レシートは同封しません")))

    def test_known_shop_url(self):
        for url in (
            "https://gamesearch.base.ec/items/168612853",
            "https://card.luruna.jp/items/167558822",
            "https://pokemon.fukufukutoreka.com/lottery/36",
        ):
            with self.subTest(url=url):
                self.assertTrue(jl.needs_purchase_history(rec(url=url)))

    def test_known_shop_name(self):
        for store in (
            "トレカショップ「DANDAN」BASE店",
            "るるなカード(Luruna Card)オンラインショップ",
            "HOBBY BASE (R)(ホビー通販)",
            "トイショップ エイトマン",
            "EightMan 通販",
        ):
            with self.subTest(store=store):
                self.assertTrue(jl.needs_purchase_history(rec(store=store)))

    def test_known_shop_lookalike_not_flagged(self):
        self.assertFalse(jl.needs_purchase_history(rec(store="ガンギ HOBBY SHOP(通販)", name="ロストアビス（抽選販売）")))
        self.assertFalse(jl.needs_purchase_history(rec(store="ガンギ HOBBYSHOP", name="ROMANCE DAWN 1BOX（抽選販売）")))
        self.assertFalse(jl.needs_purchase_history(rec(store="WIN-WINトレカ(通販)", name="30th CELEBRATION カードセット 1セット")))

    def test_exclusions_win_over_keywords_and_known_shop(self):
        cases = [
            dict(name="30th CELEBRATION BOX抽選販売（購入履歴不要）", url="https://card.luruna.jp/items/1"),
            dict(name="抽選販売（購入履歴なし・どなたでも応募可）", store="トレカショップ「DANDAN」BASE店"),
            dict(name="抽選販売（購入履歴の条件なし）", url="https://gamesearch.base.ec/items/2"),
            dict(name="抽選販売（誰でも応募OK）", store="るるなカード(Luruna Card)オンラインショップ"),
            dict(name="抽選販売（購入実績不問・レシート不要）", url="https://pokemon.fukufukutoreka.com/lottery/1"),
            dict(name="抽選販売（どなたでもご応募いただけます）", store="HOBBY BASE (R)(ホビー通販)"),
        ]
        for kw in cases:
            with self.subTest(name=kw["name"]):
                self.assertFalse(jl.needs_purchase_history(rec(**kw)))

    def test_fullwidth_and_spacing_normalized(self):
        self.assertTrue(jl.needs_purchase_history(rec(name="抽選販売（購入履歴　必須）")))
        self.assertTrue(jl.needs_purchase_history(rec(name="抽選販売（過去３０日以内に購入）")))

    def test_existing_feed_records_match_frontend_rule(self):
        """card-market/reservation-feed.js があれば実データでも動作することを確認。"""
        feed = HERE.parent / "card-market" / "reservation-feed.js"
        if not feed.exists():
            self.skipTest("reservation-feed.js が無い環境ではスキップ")
        import json
        raw = feed.read_text(encoding="utf-8")
        arr = json.loads(raw[raw.index("["):raw.rindex("]") + 1])
        flags = [jl.needs_purchase_history(r) for r in arr]
        # 既知の購入履歴系案件（DANDAN・福福・るるな・HOBBY BASE）は拾い、無関係な店舗は拾わない
        for r, f in zip(arr, flags):
            if any(k in (r.get("url") or "") for k in ("gamesearch.base.ec", "card.luruna.jp", "pokemon.fukufukutoreka.com")) or "HOBBY BASE" in (r.get("store") or ""):
                self.assertTrue(f, r.get("id"))
            if "ガンギ" in (r.get("store") or ""):
                self.assertFalse(f, r.get("id"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
