#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""CARD MARKET 応募フォーム自動入力（Playwright 土台）

・local_profile.json（.gitignore 済み・GitHub には送られない）を読み込み、
  対象 URL を開いてサイト別アダプター（google_form / dorasuta / livepocket / generic_form）でフォームに自動入力する。
・既定は --dry-run：送信ボタンを押す手前で止め、入力後のスクリーンショットを screenshots/ に保存する。
  実際に送信するときだけ --submit を明示する（自動送信は絶対に既定にしない）。
・ドラスタ通販（dorasuta.membercard.jp）と LivePocket（livepocket.jp）は、
  ログイン・Cloudflare認証・決済・最終送信（申込）ボタンの押下を絶対に自動化しない（本人操作前提。--submit も不可）。
・LivePocket アダプターは、ふるいち抽選の応募フォームにある会員番号（memberNo）・プレイヤーID（playerId）
  （どちらも任意・local_profile.json にある時だけ）も content-fill.js の共通ロジックで自動入力する。
・入力ロジックは Chrome 拡張の chrome-extension/content-fill.js と共通。

使い方:
  python3 auto_entry.py --url "https://docs.google.com/forms/d/e/.../viewform"
  python3 auto_entry.py --url "https://dorasuta.membercard.jp/lottery-entry?ekey=..."
  python3 auto_entry.py --url "https://t.livepocket.jp/e/..."   # ふるいち会員番号・プレイヤーIDも自動入力（任意）
  python3 auto_entry.py --url "https://example.com/form" --adapter generic_form
  python3 auto_entry.py --url "..." --profile local_profile.json --dry-run
  python3 auto_entry.py --help
"""
from __future__ import annotations

import argparse
import datetime as _dt
import json
import os
import sys
from pathlib import Path
from urllib.parse import urlparse

HERE = Path(__file__).resolve().parent
DEFAULT_PROFILE = HERE / "local_profile.json"
EXAMPLE_PROFILE = HERE / "local_profile.example.json"
CONTENT_FILL_JS = HERE / "chrome-extension" / "content-fill.js"
DEFAULT_SCREENSHOT_DIR = HERE / "screenshots"

# local_profile.json で使うキー（_ で始まる説明用キーは読み飛ばす）
PROFILE_KEYS = ["last", "first", "kanaLast", "kanaFirst", "fullName", "birthday", "postal", "address", "tel", "email", "x", "memberNo", "playerId", "memo"]
REQUIRED_FILL_KEYS = ["last", "first", "kanaLast", "kanaFirst", "postal", "address", "tel", "email", "x"]
# LivePocket（ふるいち抽選）の任意項目：ふるいち会員番号（memberNo）・プレイヤーID（playerId）。
# 値がある時だけ content-fill.js が会員番号・プレイヤーIDの欄へ入力する（電話・郵便・ログインIDには誤爆しない）。
LIVEPOCKET_EXTRA_KEYS = ("memberNo", "playerId")

ADAPTERS = ("google_form", "dorasuta", "livepocket", "generic_form")
# ログイン・Cloudflare認証・決済・最終送信を絶対に自動化しないサイト（本人操作前提）
NO_AUTO_SUBMIT = {
    "dorasuta": "ドラスタ通販はログイン・Cloudflare認証・最終送信ボタンの押下を自動化しません（本人操作）。入力後に自分で送信ボタンを押してください。",
    "livepocket": "LivePocket はログイン・決済・最終申込ボタンの押下を自動化しません（本人操作）。入力後に自分で申込ボタンを押してください。",
}

SUBMIT_SELECTORS = {
    "google_form": [
        'div[role="button"]:has-text("送信")',
        'div[role="button"]:has-text("Submit")',
        'button:has-text("送信")',
        'button:has-text("Submit")',
    ],
    "dorasuta": [
        'button:has-text("応募する")',
        'button:has-text("応募")',
        'button:has-text("確認画面へ")',
        'input[type="submit"]',
        'button[type="submit"]',
    ],
    "livepocket": [
        'button:has-text("申込を確定")',
        'button:has-text("申し込む")',
        'button:has-text("確定する")',
        'button:has-text("次へ")',
        'input[type="submit"]',
        'button[type="submit"]',
    ],
    "generic_form": [
        'button[type="submit"]',
        'input[type="submit"]',
        'button:has-text("送信")',
        'button:has-text("応募する")',
        'button:has-text("応募")',
        'button:has-text("申し込む")',
        'button:has-text("Submit")',
    ],
}


class AutoEntryError(RuntimeError):
    pass


class DryRunSubmitBlocked(AutoEntryError):
    """--dry-run（既定）なのに送信しようとしたときのガード。"""


# --------------------------------------------------------------------------
# プロフィール読み込み
# --------------------------------------------------------------------------

def load_profile(path: os.PathLike | str | None = None) -> dict:
    """local_profile.json を読み込む（無ければ example のダミーで動かさず、エラーにする）。"""
    p = Path(path) if path else DEFAULT_PROFILE
    if not p.exists():
        raise AutoEntryError(
            f"プロフィールファイルがありません: {p}\n"
            f"  {EXAMPLE_PROFILE.name} をコピーして {p.name} を作り、自分の情報を入れてください。"
            f"（{p.name} は .gitignore 済みで GitHub には送られません）"
        )
    try:
        raw = json.loads(p.read_text(encoding="utf-8"))
    except Exception as exc:  # noqa: BLE001
        raise AutoEntryError(f"プロフィールのJSONを読めません: {p}: {exc}") from exc
    if not isinstance(raw, dict):
        raise AutoEntryError(f"プロフィールの形式が不正です（JSONオブジェクトである必要があります）: {p}")

    prof: dict[str, str] = {}
    for k in PROFILE_KEYS:
        v = raw.get(k, "")
        prof[k] = str(v).strip() if v is not None else ""

    # _comment / _fields / _about のような説明キーは無視される（PROFILE_KEYS 以外を読まない）
    if not any(prof[k] for k in REQUIRED_FILL_KEYS):
        raise AutoEntryError(
            f"プロフィールが空です: {p}\n"
            f"  {EXAMPLE_PROFILE.name} を参考に、姓・名・メールなどを入れてください。"
        )
    return prof


def is_example_profile(profile: dict) -> bool:
    """example のダミー値のままかどうか（うっかりダミーで送らないための目印）。"""
    return profile.get("email") == "example@example.com" or profile.get("last") == "山田"


# --------------------------------------------------------------------------
# アダプター判定
# --------------------------------------------------------------------------

def detect_adapter(url: str) -> str:
    try:
        u = urlparse(url)
        host = (u.hostname or "").lower()
        path = u.path or ""
    except Exception:  # noqa: BLE001
        return "generic_form"
    if host == "docs.google.com" and "/forms/" in path:
        return "google_form"
    if host == "dorasuta.membercard.jp":
        return "dorasuta"
    if host == "livepocket.jp" or host.endswith(".livepocket.jp"):
        return "livepocket"
    return "generic_form"


def resolve_adapter(adapter: str | None, url: str) -> str:
    if not adapter or adapter == "auto":
        return detect_adapter(url)
    if adapter not in ADAPTERS:
        raise AutoEntryError(f"未知のアダプターです: {adapter}（{' / '.join(ADAPTERS)} / auto）")
    return adapter


def guard_no_auto_submit(adapter: str) -> None:
    """ドラスタ通販・LivePocket は最終送信（申込・決済）を自動化しない。"""
    if adapter in NO_AUTO_SUBMIT:
        raise AutoEntryError(NO_AUTO_SUBMIT[adapter])


def adapter_extra_keys(adapter: str) -> tuple[str, ...]:
    """アダプター固有の任意入力キー。

    LivePocket（ふるいち抽選）は会員番号（memberNo）・プレイヤーID（playerId）に対応する。
    値は PROFILE_KEYS 経由でプロフィールからそのまま content-fill.js に渡り、
    値がある時だけ該当の欄へ入力される（電話番号・郵便番号・ログインIDには誤爆しない）。
    """
    return LIVEPOCKET_EXTRA_KEYS if adapter == "livepocket" else ()


# --------------------------------------------------------------------------
# 送信ガード
# --------------------------------------------------------------------------

def guard_dry_run(dry_run: bool, allow_submit: bool = False) -> None:
    """dry_run が有効なまま送信しようとしたら止める。"""
    if dry_run and not allow_submit:
        raise DryRunSubmitBlocked("--dry-run 中は送信ボタンを押しません（送信する時だけ --submit を明示してください）")


# --------------------------------------------------------------------------
# Playwright 本体
# --------------------------------------------------------------------------

def _screenshot_path(out_dir: Path, url: str) -> Path:
    host = (urlparse(url).hostname or "page").replace(":", "_").replace("/", "_")
    stamp = _dt.datetime.now().strftime("%Y%m%d-%H%M%S")
    safe = "".join(c if (c.isalnum() or c in "-_.") else "_" for c in host)[:40] or "page"
    return out_dir / f"entry_{stamp}_{safe}.png"


def _first_visible(page, selectors):
    for sel in selectors:
        try:
            loc = page.locator(sel).first
            if loc.count() and loc.is_visible():
                return loc
        except Exception:  # noqa: BLE001
            continue
    return None


def fill_current_page(page, profile: dict, site: str | None = None) -> dict:
    """content-fill.js を注入し、共通の入力ロジックでフォームへ入力する（送信しない）。"""
    if not CONTENT_FILL_JS.exists():
        raise AutoEntryError(f"content-fill.js が見つかりません: {CONTENT_FILL_JS}")
    page.add_script_tag(path=str(CONTENT_FILL_JS))
    res = page.evaluate(
        "([p, s]) => (window.__cmAutoFill ? window.__cmAutoFill.fill(p, s ? {site: s} : {}) : {error: 'no_filler'})",
        [profile, site or ""],
    )
    if not isinstance(res, dict) or res.get("error"):
        raise AutoEntryError(f"フォームの自動入力に失敗しました: {res}")
    return res


def _blocked_reason(page) -> str:
    """ログイン画面・Cloudflare チャレンジを検知したら自動入力を止める（突破は絶対にしない）。"""
    try:
        title = page.title() or ""
        if "Just a moment" in title or "Attention Required" in title or "Cloudflare" in title:
            return "cloudflare"
        if page.locator('#challenge-form, #cf-challenge-running, .cf-turnstile').count() > 0:
            return "cloudflare"
        if page.locator('input[type="password"]:visible').count() > 0:
            return "login"
    except Exception:  # noqa: BLE001
        pass
    return ""


def run_entry(
    url: str,
    profile: dict,
    *,
    adapter: str | None = None,
    dry_run: bool = True,
    screenshot_dir: os.PathLike | str | None = None,
    headed: bool = False,
    timeout_ms: int = 45000,
    viewport: tuple[int, int] = (430, 932),
) -> dict:
    """URL を開いて自動入力 →（既定は）送信せずスクリーンショット保存。結果を dict で返す。"""
    if not url or not url.startswith(("http://", "https://")):
        raise AutoEntryError("--url には http:// または https:// の URL を指定してください")

    resolved = resolve_adapter(adapter, url)
    if not dry_run:
        guard_no_auto_submit(resolved)
    out_dir = Path(screenshot_dir) if screenshot_dir else DEFAULT_SCREENSHOT_DIR
    out_dir.mkdir(parents=True, exist_ok=True)

    from playwright.sync_api import sync_playwright  # ここで遅延 import（--help は playwright なしでも動く）

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=not headed)
        ctx = browser.new_context(viewport={"width": viewport[0], "height": viewport[1]}, locale="ja-JP")
        page = ctx.new_page()
        console_errors = []
        page.on("pageerror", lambda e: console_errors.append(str(e)[:200]))
        page.goto(url, wait_until="load", timeout=timeout_ms)
        try:
            page.wait_for_load_state("networkidle", timeout=5000)
        except Exception:  # noqa: BLE001
            pass
        page.wait_for_timeout(600)

        blocked = _blocked_reason(page)
        if blocked:
            shot = _screenshot_path(out_dir, url)
            page.screenshot(path=str(shot), full_page=False)
            result = {
                "url": url, "adapter": resolved, "dry_run": bool(dry_run),
                "adapter_extra_keys": list(adapter_extra_keys(resolved)),
                "blocked": blocked, "filled": 0, "field_labels": [], "missing_labels": [],
                "already_filled": [], "candidates": 0, "agree_checked": 0, "agree_already": 0,
                "agree_labels": [], "products": [], "selections": [],
                "guidance": "ログイン画面またはCloudflare認証を検知したため自動入力しませんでした。自分でログイン/認証してから、もう一度実行してください（ログイン・認証の突破は自動化しません）。",
                "submit_button_found": False, "submitted": False, "screenshot": str(shot),
                "page_errors": console_errors,
            }
            browser.close()
            return result

        res = fill_current_page(page, profile, site=resolved)
        page.wait_for_timeout(300)

        shot = _screenshot_path(out_dir, url)
        page.screenshot(path=str(shot), full_page=False)

        submit_btn = _first_visible(page, SUBMIT_SELECTORS[resolved])
        result = {
            "url": url,
            "adapter": resolved,
            "site": res.get("site") or resolved,
            "adapter_extra_keys": list(adapter_extra_keys(resolved)),
            "dry_run": bool(dry_run),
            "filled": res.get("filled", 0),
            "field_labels": res.get("fieldLabels", []),
            "missing_labels": res.get("missingLabels", []),
            "already_filled": res.get("alreadyFilled", []),
            "candidates": res.get("candidates", 0),
            "agree_checked": res.get("agreeChecked", 0),
            "agree_already": res.get("agreeAlready", 0),
            "agree_labels": res.get("agreeLabels", []),
            "products": res.get("products", []),
            "selections": res.get("selections", []),
            "guidance": res.get("guidance", ""),
            "submit_button_found": bool(submit_btn),
            "submitted": False,
            "screenshot": str(shot),
            "page_errors": console_errors,
        }

        if not dry_run:
            guard_dry_run(dry_run, allow_submit=True)
            guard_no_auto_submit(resolved)
            if not submit_btn:
                result["submit_error"] = "送信ボタンが見つかりませんでした"
            else:
                submit_btn.click()
                page.wait_for_timeout(1200)
                after = _screenshot_path(out_dir, url).with_name(shot.stem + "_after_submit.png")
                page.screenshot(path=str(after), full_page=False)
                result["submitted"] = True
                result["after_submit_screenshot"] = str(after)
        browser.close()
    return result


# --------------------------------------------------------------------------
# CLI
# --------------------------------------------------------------------------

def build_parser() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(
        prog="auto_entry.py",
        description="CARD MARKET 応募フォーム自動入力（既定 --dry-run：送信ボタンの手前で止めてスクリーンショット保存）",
        epilog="例: python3 auto_entry.py --url 'https://docs.google.com/forms/d/e/.../viewform'",
    )
    ap.add_argument("--url", required=True, help="応募フォームのURL（http/https）")
    ap.add_argument("--profile", default=None, help=f"プロフィールJSON（既定: {DEFAULT_PROFILE.name}）")
    ap.add_argument("--adapter", choices=["auto", *ADAPTERS], default="auto",
                    help="サイト別アダプター（既定 auto：URLから自動判定）")
    ap.add_argument("--dry-run", action="store_true", help="送信せずスクリーンショット保存だけ（既定の動作）")
    ap.add_argument("--submit", action="store_true", help="入力後に送信ボタンを押す（明示した時だけ。既定は押さない）")
    ap.add_argument("--headed", action="store_true", help="ブラウザ画面を表示して動かす")
    ap.add_argument("--timeout", type=int, default=45000, help="ページ読み込みタイムアウト(ms)")
    ap.add_argument("--out", default=None, help="スクリーンショット保存先（既定: screenshots/）")
    return ap


def main(argv: list[str] | None = None) -> int:
    ap = build_parser()
    args = ap.parse_args(argv)
    if args.dry_run and args.submit:
        ap.error("--dry-run と --submit は同時に指定できません")
    dry_run = not args.submit  # 既定は常に dry-run

    try:
        resolved = resolve_adapter(args.adapter, args.url)
        if args.submit:
            guard_no_auto_submit(resolved)
        profile = load_profile(args.profile)
        if args.submit and is_example_profile(profile):
            raise AutoEntryError("example のダミープロフィールのまま送信はできません。local_profile.json に自分の情報を入れてください。")
        result = run_entry(
            args.url, profile,
            adapter=args.adapter, dry_run=dry_run,
            screenshot_dir=args.out, headed=args.headed, timeout_ms=args.timeout,
        )
    except AutoEntryError as exc:
        print(f"[auto_entry] {exc}", file=sys.stderr)
        return 2
    except ImportError as exc:
        print("[auto_entry] Playwright が必要です: pip install playwright && playwright install chromium", file=sys.stderr)
        return 3
    except Exception as exc:  # noqa: BLE001
        print(f"[auto_entry] 実行に失敗しました: {exc}", file=sys.stderr)
        return 1

    print(json.dumps(result, ensure_ascii=False, indent=2))
    if dry_run:
        print("[auto_entry] dry-run のため送信していません。内容を確認して、自分で送信ボタンを押してください。", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
