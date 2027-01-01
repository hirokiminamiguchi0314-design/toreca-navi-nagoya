#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""job_sale.py 縮小ガード（sale-latest.js の極端な縮小・販売元欠落を公開しない）のユニットテスト

実行: python3 test_sale_guard.py
ネットワーク不要（一時ディレクトリに作った git リポジトリで publish_sale まで通す）。
2027-01-01 13:50 に 晴れる屋2 全滅・トレカキャンプ1コレクションのみ（52件）の結果が
sale-latest.js を 521KB→13KB に縮めて公開された事故の再発防止を検証する。
"""
from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import unittest
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import job_sale as js  # noqa: E402

HARERUYA = js.HARERUYA2_SELLER
TORECACAMP = js.TORECACAMP_SELLER


def sale_rec(i: int, seller: str) -> dict:
    return {
        "productName": f"テストカード{i}",
        "code": f"{i:03d}/100",
        "rarity": "C",
        "series": "SV1",
        "saleUrl": (f"{js.HARERUYA2_HOST}/products/{i}?variant={i}"
                    if seller == HARERUYA else f"{js.TORECACAMP_HOST}/products/rc_{i}"),
        "seller": seller,
        "price": 100 + i,
        "checkedAt": "2027-01-01T07:50:05+09:00",
        "condition": "状態A",
    }


def prev_records(n_hareruya: int, n_torecacamp: int) -> list:
    rows = [sale_rec(i, HARERUYA) for i in range(1, n_hareruya + 1)]
    rows += [sale_rec(i, TORECACAMP) for i in range(1, n_torecacamp + 1)]
    return rows


def price_offer(i: int, seller: str) -> dict:
    """prices-latest.js の買取キーに一致する販売候補（offer）。"""
    return {
        "productName": f"テストカード{i}",
        "code": f"{i:03d}/100",
        "rarity": "C",
        "series": "SV1",
        "saleUrl": (f"{js.HARERUYA2_HOST}/products/{i}?variant={i}"
                    if seller == HARERUYA else f"{js.TORECACAMP_HOST}/products/rc_{i}"),
        "seller": seller,
        "price": 100 + i,
    }


def make_repo(tmp: Path, prev: list, n_keys: int = 200) -> Path:
    """card-market/sale-latest.js（前回）と prices-latest.js（買取キー）を持つ git リポジトリを作る。"""
    repo = tmp / "repo"
    cm = repo / "card-market"
    cm.mkdir(parents=True)
    (cm / "sale-latest.js").write_text(js.dump_feed(prev), encoding="utf-8")
    prices = [{
        "title": "pokemon", "type": "single", "name": f"テストカード{i}",
        "code": f"{i:03d}/100", "rarity": "C", "series": "SV1",
    } for i in range(1, n_keys + 1)]
    feed = {"version": 1, "generatedAt": "2027-01-01T07:50:05+09:00", "asOf": "2027-01-01", "prices": prices}
    (cm / "prices-latest.js").write_text(
        "window.CM_PRICES_LATEST=" + json.dumps(feed, ensure_ascii=False, separators=(",", ":")) + ";",
        encoding="utf-8")
    git(repo, "init", "-q", "-b", "main")
    git(repo, "config", "user.email", "test@example.com")
    git(repo, "config", "user.name", "test")
    git(repo, "add", "-A")
    git(repo, "commit", "-q", "-m", "initial")
    origin = tmp / "origin.git"
    git(tmp, "init", "-q", "--bare", str(origin))
    git(repo, "remote", "add", "origin", str(origin))
    git(repo, "push", "-q", "-u", "origin", "main")
    return repo


def git(cwd: Path, *args: str) -> str:
    p = subprocess.run(["git", "-C", str(cwd), *args], capture_output=True, text=True)
    if p.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)} failed: {p.stderr}")
    return p.stdout.strip()


def head(repo: Path) -> str:
    return git(repo, "rev-parse", "HEAD")


def origin_head(repo: Path) -> str:
    return git(repo, "ls-remote", "origin", "refs/heads/main").split()[0]


def run_publish(tmp: Path, repo: Path, offers: list, *, dry_run: bool = False, allow_shrink: bool = False) -> dict:
    state = tmp / "state"
    state.mkdir(exist_ok=True)
    now = datetime.fromisoformat("2027-01-01T19:50:05+09:00")
    return js.publish_sale(offers, repo=repo, dry_run=dry_run, now=now, state_dir=state,
                           allow_shrink=allow_shrink)


class ShrinkGuardFunctionTests(unittest.TestCase):
    def test_normal_fluctuation_passes(self):
        prev = prev_records(120, 70)
        new = prev[:-15]
        self.assertEqual(js.shrink_guard(prev, new), [])

    def test_catastrophic_shrink_blocked(self):
        prev = prev_records(121, 70)   # 1915件相当の構成比
        new = [sale_rec(i, TORECACAMP) for i in range(1, 52)] + [sale_rec(999, TORECACAMP)]
        reasons = js.shrink_guard(prev, new)
        self.assertTrue(any("極端な縮小" in r for r in reasons), reasons)
        self.assertTrue(any("晴れる屋2通販" in r for r in reasons), reasons)

    def test_exact_half_is_allowed(self):
        prev = prev_records(60, 40)  # 100件
        new = prev_records(30, 20)   # 50件ちょうど（両店とも残る）
        self.assertEqual(js.shrink_guard(prev, new), [])

    def test_below_half_is_blocked(self):
        prev = prev_records(60, 40)
        reasons = js.shrink_guard(prev, prev_records(29, 20))  # 49件
        self.assertTrue(any("極端な縮小" in r for r in reasons), reasons)

    def test_small_previous_file_not_ratio_guarded(self):
        prev = prev_records(6, 4)  # 10件 < 20件
        self.assertEqual(js.shrink_guard(prev, prev_records(1, 1)), [])

    def test_single_seller_dropped_to_zero_blocked(self):
        prev = prev_records(70, 50)  # 120件
        new = [r for r in prev if r["seller"] == HARERUYA]  # 70件（58%なので比率は通る）
        reasons = js.shrink_guard(prev, new)
        self.assertEqual(len(reasons), 1, reasons)
        self.assertIn("販売元が0件になった", reasons[0])
        self.assertIn(TORECACAMP, reasons[0])

    def test_no_previous_file_passes(self):
        self.assertEqual(js.shrink_guard([], prev_records(10, 10)[:3]), [])


class PublishSaleGuardTests(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp = Path(self._tmp.name)

    def tearDown(self):
        self._tmp.cleanup()

    def test_shrink_blocked_no_write_no_commit_no_push(self):
        prev = prev_records(120, 72)  # 192件
        repo = make_repo(self.tmp, prev)
        before_head, before_origin = head(repo), origin_head(repo)
        before_bytes = (repo / js.SALE_REL).read_bytes()
        offers = [price_offer(i, TORECACAMP) for i in range(1, 7)]  # 6件だけ（3%）
        res = run_publish(self.tmp, repo, offers)
        self.assertFalse(res["ok"])
        self.assertTrue(res.get("guard_blocked"))
        self.assertEqual(res["rows"], 6)
        self.assertEqual(res["prev_rows"], 192)
        self.assertIn("縮小ガード", res["error"])
        self.assertFalse(res.get("pushed"))
        self.assertEqual(head(repo), before_head, "commit してはいけない")
        self.assertEqual(origin_head(repo), before_origin, "push してはいけない")
        self.assertEqual((repo / js.SALE_REL).read_bytes(), before_bytes, "ファイルを書き換えてはいけない")

    def test_seller_zero_blocked_even_above_half(self):
        prev = prev_records(72, 48)  # 120件
        repo = make_repo(self.tmp, prev)
        before_head, before_origin = head(repo), origin_head(repo)
        offers = [price_offer(i, HARERUYA) for i in range(1, 73)]  # 晴れる屋2のみ72件 = 60%
        res = run_publish(self.tmp, repo, offers)
        self.assertFalse(res["ok"])
        self.assertTrue(res.get("guard_blocked"))
        self.assertTrue(any(TORECACAMP in r for r in res["guard"]), res["guard"])
        self.assertEqual(head(repo), before_head)
        self.assertEqual(origin_head(repo), before_origin)

    def test_normal_update_is_published(self):
        prev = prev_records(70, 50)  # 120件
        repo = make_repo(self.tmp, prev)
        offers = [price_offer(i, HARERUYA) for i in range(1, 61)] + [price_offer(i, TORECACAMP) for i in range(1, 51)]
        res = run_publish(self.tmp, repo, offers)
        self.assertTrue(res["ok"], res)
        self.assertFalse(res.get("guard_blocked"))
        self.assertTrue(res["committed"] and res["pushed"])
        self.assertEqual(res["rows"], 110)
        self.assertEqual(head(repo), origin_head(repo))
        raw = (repo / js.SALE_REL).read_text(encoding="utf-8")
        self.assertTrue(raw.startswith("window.CM_SALE_OFFERS=["))
        self.assertEqual(len(json.loads(raw[len("window.CM_SALE_OFFERS="):].rstrip(";"))), 110)

    def test_small_file_update_is_published(self):
        prev = prev_records(10, 5)  # 15件 < 20件
        repo = make_repo(self.tmp, prev)
        offers = [price_offer(i, HARERUYA) for i in range(1, 8)]  # 7件（47%）
        res = run_publish(self.tmp, repo, offers)
        self.assertTrue(res["ok"], res)
        self.assertEqual(res["rows"], 7)
        self.assertTrue(res["pushed"])

    def test_allow_shrink_flag_bypasses_guard(self):
        prev = prev_records(70, 50)
        repo = make_repo(self.tmp, prev)
        offers = [price_offer(i, TORECACAMP) for i in range(1, 7)]
        res = run_publish(self.tmp, repo, offers, allow_shrink=True)
        self.assertTrue(res["ok"], res)
        self.assertFalse(res.get("guard_blocked"))
        self.assertTrue(res["pushed"])
        self.assertEqual(res["rows"], 6)

    def test_dry_run_reports_guard_without_touching_file(self):
        prev = prev_records(70, 50)
        repo = make_repo(self.tmp, prev)
        before = (repo / js.SALE_REL).read_bytes()
        offers = [price_offer(i, TORECACAMP) for i in range(1, 7)]
        res = run_publish(self.tmp, repo, offers, dry_run=True)
        self.assertTrue(res["dry_run"])
        self.assertTrue(res["guard_blocked"])
        self.assertTrue(res["guard"])
        self.assertEqual((repo / js.SALE_REL).read_bytes(), before)


if __name__ == "__main__":
    unittest.main(verbosity=2)
