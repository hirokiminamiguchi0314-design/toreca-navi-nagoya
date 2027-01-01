#!/usr/bin/env python3
"""⑥ 販売価格（晴れる屋2通販・トレカキャンプ通販の状態A在庫）— CARD MARKET Mac patrol

差益レーダー（cm=5）と差益詳細（cm=6）が「販売在庫価格」として使う、
状態A・在庫ありの販売価格を取得して card-market/sale-latest.js に書き出す。

  * 晴れる屋2通販  https://www.hareruya2.com
      Shopify /collections/{handle}/products.json?limit=250&page=N
      variants の title が「状態A」、または旧式の Default Title（本文に
      「状態表記の無いカードは状態A」の記載があるものだけを状態Aとして扱う。
      単品出品の【状態B】〜【状態D】等（タイトルに【状態…】が付くもの）は除外。
  * トレカキャンプ通販  https://torecacamp-pokemon.com
      Shopify /collections/{handle}/products.json?limit=250&page=N
      variants の title が「【状態A】」のものだけ（【状態A-】や B/C/D は除外）。

厳密なフィルタ:
  * available === true かつ price > 0
  * condition は「状態A」のみ
  * PSA・鑑定品・委託・福袋・BOX・オリパ・セット売り等は除外
  * 既存 card-market/prices-latest.js（ポケモン・シングル）の買取キー
    （商品名 + 型番。レアリティ・シリーズは両方に値があるときは一致必須）に
    一致する販売レコードだけ残してファイルサイズを軽量化

出力形式（market.html の sale36 / approved.js が参照）:
  window.CM_SALE_OFFERS=[{productName,code,rarity,series,saleUrl,seller,price,checkedAt,condition:'状態A'},...];

使い方:
  python3 job_sale.py --dry-run
  python3 job_sale.py
"""
from __future__ import annotations

import argparse
import collections
import json
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import common_sync as cs  # noqa: E402

JST = cs.JST
UA = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")
HDR = {"User-Agent": UA, "Accept-Language": "ja-JP,ja;q=0.9", "Accept": "application/json"}
TIMEOUT = 60

SALE_REL = Path("card-market") / "sale-latest.js"
PRICES_REL = Path("card-market") / "prices-latest.js"

HARERUYA2_HOST = "https://www.hareruya2.com"
HARERUYA2_SELLER = "晴れる屋2通販"
# 主要シリーズ（コレクションが存在するもの）。MEGA・スカーレット&バイオレット・ソード&シールド・サン&ムーン
HARERUYA2_COLLECTIONS = ["mega", "sv", "ss", "sm"]

TORECACAMP_HOST = "https://torecacamp-pokemon.com"
TORECACAMP_SELLER = "トレカキャンプ通販"
# 主要セット（新しめの MEGA / SV シリーズ + 主なハイクラスパック）。torecacamp_collections.json で確認済み
TORECACAMP_COLLECTIONS = [
    "m7", "m6", "m6a", "m5", "m4", "m3", "m2a", "m2", "m1l", "m1s",
    "sv11b", "sv11w", "sv10", "sv9", "sv9a",
    "s12a", "s8b", "s4a",
    "sv1a-トリプレットビート", "sv1s-スカーレットex", "sv1v-バイオレットex",
    "sv2a-ポケモンカード151", "sv2d-クレイバースト", "sv2p-スノーハザード",
    "sv3-黒炎の支配者", "sv3a-レイジングサーフ", "sv4a-シャイニートレジャーex",
    "sv4k-古代の咆哮", "sv4m-未来の一閃", "sv5a-クリムゾンヘイズ",
    "sv5k-ワイルドフォース", "sv5m-サイバージャッジ", "sv6-変幻の仮面",
    "sv6a-ナイトワンダラー", "sv7-ステラミラクル", "sv7a-楽園ドラゴーナ",
    "sv8-超電ブレイカー", "sv8a-テラスタルフェスex",
]

PAGE_LIMIT = 250
MAX_PAGE = 100          # Shopify の 25,000 件上限（250×100）
DEFAULT_SLEEP = 0.9     # 429 を避けるためのページ間隔（実測 0.5〜1.2 秒で安定）

# 縮小ガード: 取得が一部失敗したまま前回の sale-latest.js を極端に縮めて上書き・push するのを防ぐ
# （2027-01-01 13:50 に 晴れる屋2 全滅・トレカキャンプ1コレクションのみ成功の 52 件が公開されかけた事故の再発防止）
SHRINK_GUARD_RATIO = 0.5     # 前回の 50% 未満に縮んだら異常として書き込みを中止
SHRINK_GUARD_MIN_PREV = 20   # 前回がこの件数未満のときは比率判定しない（小さなファイルの通常変動を許容）

# 誤検知防止: 単品カード以外（鑑定品・セット売り・BOX等）を除外
EXCLUDE_RE = re.compile(
    r"PSA|ARS|鑑定|委託|福袋|オリパ|カートン|コンプリートセット|セット売り|"
    r"未開封|シュリンク|デッキ|くじ|ジャンク|訳あり|BOX|ボックス",
    re.IGNORECASE,
)

HARERUYA2_TITLE_RE = re.compile(
    r"^(?P<name>.+?)\((?P<rar>[^()]*)\)\{[^{}]*\}〈(?P<code>[^〉]+)〉\[(?P<series>[^\]]+)\]$"
)
TORE_CODE_RE = re.compile(r"(\d{1,3}/[A-Za-z0-9\-]+)\s*$")
HARERUYA2_PREFIX_RE = re.compile(r"^【状態([^】]*)】(.*)$")
HARERUYA2_STATE_NOTE = "状態表記の無いカードは状態A"

RARITY_PLACEHOLDERS = {"", "-", "‐", "−", "—", "–", "－"}


# --------------------------------------------------------------------------- text utils
def norm_text(x) -> str:
    return unicodedata.normalize("NFKC", str(x if x is not None else "")).strip()


def key_name(x) -> str:
    return re.sub(r"\s+", "", norm_text(x)).lower()


def key_code(x) -> str:
    return re.sub(r"\s+", "", norm_text(x)).upper()


def key_series(x) -> str:
    return re.sub(r"\s+", "", norm_text(x)).lower()


def key_rarity(x) -> str:
    s = norm_text(x)
    if s in RARITY_PLACEHOLDERS:
        return ""
    s = re.sub(r"\s+", "", s).replace("☆", "★")
    s = re.sub(r"[‐−—–－]", "-", s)
    return s.upper()


def iso(dt: datetime) -> str:
    return dt.astimezone(JST).isoformat(timespec="seconds")


# --------------------------------------------------------------------------- http
def http_json(url: str, *, retries: int = 5) -> dict:
    """Shopify products.json を取得する。429/503 は待機して再試行。"""
    last = None
    for attempt in range(retries + 1):
        try:
            req = urllib.request.Request(url, headers=HDR)
            with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
                return json.loads(r.read().decode("utf-8", "replace"))
        except urllib.error.HTTPError as e:
            last = e
            if e.code in (429, 503) and attempt < retries:
                time.sleep(min(60, 8 * (2 ** attempt)))
                continue
            raise
        except Exception as e:  # noqa: BLE001
            last = e
            if attempt < retries:
                time.sleep(min(30, 3 * (attempt + 1)))
                continue
            raise
    raise RuntimeError(f"HTTP failed: {last}")


def fetch_collection(host: str, handle: str, sleep_s: float = DEFAULT_SLEEP) -> list:
    """コレクションの商品を page= で順に取得（1ページ250件・25,000件上限）。"""
    out = []
    quoted = urllib.parse.quote(handle, safe="")
    for pg in range(1, MAX_PAGE + 1):
        url = f"{host}/collections/{quoted}/products.json?limit={PAGE_LIMIT}&page={pg}"
        data = http_json(url)
        ps = data.get("products") or []
        out.extend(ps)
        if len(ps) < PAGE_LIMIT:
            break
        time.sleep(sleep_s)
    return out


# --------------------------------------------------------------------------- parsing
def parse_hareruya2_title(title: str):
    t = norm_text(title)
    prefix = ""
    m = HARERUYA2_PREFIX_RE.match(t)
    if m:
        prefix = m.group(1).strip()
        t = m.group(2).strip()
    t = re.sub(r"#\d+\s*$", "", t).strip()
    m = HARERUYA2_TITLE_RE.match(t)
    if not m:
        return None
    name = m.group("name").strip()
    if not name:
        return None
    return {
        "productName": name,
        "rarity": m.group("rar").strip(),
        "code": m.group("code").strip(),
        "series": m.group("series").strip(),
        "prefix": prefix,
    }


def parse_torecacamp_title(title: str):
    t = norm_text(title)
    t = re.sub(r"【KK】.*$", "", t).strip()
    t = re.sub(r"^【[左右上下]】", "", t).strip()
    m = TORE_CODE_RE.search(t)
    if not m:
        return None
    code = m.group(1)
    toks = t[: m.start()].strip().split()
    if len(toks) >= 3:
        series, rarity, name = toks[-1], toks[-2], " ".join(toks[:-2])
    elif len(toks) == 2:
        series, rarity, name = toks[-1], "", toks[0]
    else:
        return None
    if not re.fullmatch(r"[A-Za-z0-9\-]+", series):
        return None
    name = name.strip()
    if not name:
        return None
    return {"productName": name, "rarity": rarity.strip(), "code": code, "series": series, "prefix": ""}


def of_price(value) -> int:
    try:
        f = float(str(value).strip())
    except (TypeError, ValueError):
        return 0
    if f <= 0 or abs(f - round(f)) > 1e-6:
        return 0
    return int(round(f))


# --------------------------------------------------------------------------- state A filters
def hareruya2_state_a(product: dict, variant: dict) -> bool:
    """状態A在庫あり判定（旧式 Default Title は本文確認の上で状態A扱い）。"""
    title = norm_text(product.get("title"))
    # 単品出品（【状態A】〜【状態D】等の接頭辞つき）は状態を厳密に扱えないため除外
    if title.startswith("【状態"):
        return False
    vt = norm_text(variant.get("title"))
    if vt == "状態A":
        return True
    if vt == "Default Title":
        body = product.get("body_html") or ""
        return HARERUYA2_STATE_NOTE in body
    return False


def torecacamp_state_a(product: dict, variant: dict) -> bool:
    """【状態A】だけを採用（【状態A-】や B/C/D は除外）。"""
    return norm_text(variant.get("title")) == "【状態A】"


def collect_offers(products: list, *, parser, state_a, seller: str, host: str,
                   url_of) -> tuple:
    """商品一覧から状態A・在庫あり・価格>0 の販売候補を抽出する。"""
    stats = {"products": len(products), "state_a_in_stock": 0, "parsed": 0, "excluded": 0}
    offers = []
    for p in products:
        title = norm_text(p.get("title"))
        variants = p.get("variants") or []
        for v in variants:
            if not state_a(p, v):
                continue
            if v.get("available") is not True:
                continue
            price = of_price(v.get("price"))
            if price <= 0:
                continue
            stats["state_a_in_stock"] += 1
            if EXCLUDE_RE.search(title):
                stats["excluded"] += 1
                continue
            parsed = parser(title)
            if not parsed:
                continue
            stats["parsed"] += 1
            offers.append({
                "productName": parsed["productName"],
                "code": parsed["code"],
                "rarity": parsed["rarity"],
                "series": parsed["series"],
                "saleUrl": url_of(p, v),
                "seller": seller,
                "price": price,
            })
    return offers, stats


# --------------------------------------------------------------------------- price key index
def load_price_index(repo: Path) -> dict:
    """prices-latest.js（ポケモン・シングル）の買取キー索引を作る。"""
    raw = (repo / PRICES_REL).read_text(encoding="utf-8")
    i = raw.index("{")
    feed, _ = cs.parse_extract_title(raw, i)
    rows = [r for r in feed.get("prices", []) if r.get("title") == "pokemon" and r.get("type") == "single"]
    idx = {}
    for r in rows:
        k = (key_name(r.get("name")), key_code(r.get("code")))
        idx.setdefault(k, []).append({
            "rarity": key_rarity(r.get("rarity")),
            "series": key_series(r.get("series")),
        })
    return idx


def offer_matches_price(offer: dict, idx: dict) -> bool:
    """正規化一致（名前 + 型番）。レアリティ・シリーズは両方に値があるとき一致必須。"""
    cands = idx.get((key_name(offer.get("productName")), key_code(offer.get("code"))))
    if not cands:
        return False
    orar = key_rarity(offer.get("rarity"))
    oser = key_series(offer.get("series"))
    for c in cands:
        if orar and c["rarity"] and orar != c["rarity"]:
            continue
        if oser and c["series"] and oser != c["series"]:
            continue
        return True
    return False


def finalize_offers(offers: list, idx: dict, checked_at: str) -> tuple:
    """買取キーに一致するレコードだけ残し、重複除去・価格昇順に整える。"""
    matched, seen, out = 0, set(), []
    for o in offers:
        if not offer_matches_price(o, idx):
            continue
        matched += 1
        rec = {
            "productName": o["productName"],
            "code": o["code"],
            "rarity": o["rarity"],
            "series": o["series"],
            "saleUrl": o["saleUrl"],
            "seller": o["seller"],
            "price": int(o["price"]),
            "checkedAt": checked_at,
            "condition": "状態A",
        }
        k = (key_name(rec["productName"]), key_code(rec["code"]), key_rarity(rec["rarity"]),
             key_series(rec["series"]), rec["seller"], rec["saleUrl"], rec["price"])
        if k in seen:
            continue
        seen.add(k)
        out.append(rec)
    out.sort(key=lambda r: (key_name(r["productName"]), key_code(r["code"]),
                            key_rarity(r["rarity"]), key_series(r["series"]),
                            r["price"], r["seller"]))
    return out, matched


# --------------------------------------------------------------------------- validation / io
REQUIRED_KEYS = ("productName", "code", "rarity", "series", "saleUrl", "seller", "price", "checkedAt", "condition")


def assert_safe(records: list) -> None:
    """書き出し前の安全確認。問題があれば例外。"""
    if not isinstance(records, list):
        raise ValueError("records must be a list")
    for i, r in enumerate(records):
        for k in REQUIRED_KEYS:
            if k not in r:
                raise ValueError(f"missing key {k} at {i}")
        if r["seller"] not in (HARERUYA2_SELLER, TORECACAMP_SELLER):
            raise ValueError(f"unexpected seller: {r['seller']}")
        if r["condition"] != "状態A":
            raise ValueError(f"unexpected condition: {r['condition']}")
        if not isinstance(r["price"], int) or r["price"] <= 0:
            raise ValueError(f"bad price at {i}: {r['price']}")
        url = str(r["saleUrl"] or "")
        host_ok = url.startswith(HARERUYA2_HOST + "/products/") or url.startswith(TORECACAMP_HOST + "/products/")
        if not host_ok:
            raise ValueError(f"unexpected saleUrl: {url[:80]}")
        if not str(r["productName"]).strip() or not str(r["code"]).strip():
            raise ValueError(f"empty name/code at {i}")
        try:
            datetime.fromisoformat(str(r["checkedAt"]).replace("Z", "+00:00"))
        except Exception as e:  # noqa: BLE001
            raise ValueError(f"bad checkedAt at {i}: {r['checkedAt']}") from e


def dump_feed(records: list) -> str:
    return "window.CM_SALE_OFFERS=" + json.dumps(records, ensure_ascii=False, separators=(",", ":")) + ";"


def shrink_guard(prev_records: list, records: list, *, ratio: float = SHRINK_GUARD_RATIO,
                 min_prev: int = SHRINK_GUARD_MIN_PREV) -> list:
    """前回の公開内容と比べて極端な縮小・販売元の欠落があれば理由のリストを返す。空なら公開OK。

    * 前回の件数が min_prev 以上で、今回が ratio（既定 50%）未満に減った
    * 前回 min_prev 件以上あった販売元が今回 0 件になった（片方の店の取得が全滅した）
    """
    reasons: list = []
    prev_n, new_n = len(prev_records), len(records)
    if prev_n >= min_prev and new_n < prev_n * ratio:
        reasons.append(f"極端な縮小 ({prev_n} -> {new_n} rows, {new_n / prev_n:.0%} < {ratio:.0%})")
    prev_sellers = collections.Counter(
        r.get("seller") for r in prev_records if isinstance(r, dict) and r.get("seller"))
    new_sellers = collections.Counter(r.get("seller") for r in records)
    for seller, n in prev_sellers.items():
        if n >= min_prev and new_sellers.get(seller, 0) == 0:
            reasons.append(f"販売元が0件になった: {seller}（前回 {n} rows）")
    return reasons


def load_existing(repo: Path) -> list:
    p = repo / SALE_REL
    if not p.exists():
        return []
    raw = p.read_text(encoding="utf-8")
    i = raw.index("[")
    recs, _ = cs.parse_extract_title(raw, i)
    return recs if isinstance(recs, list) else []


# --------------------------------------------------------------------------- publish
def publish_sale(offers: list, *, repo: Path, dry_run: bool, now: datetime, state_dir: Path, out: str = "",
                 allow_shrink: bool = False) -> dict:
    repo = Path(repo)
    checked_at = iso(now)
    prev = load_existing(repo)
    base = {"ok": True, "job": "sale", "at": checked_at, "prev_rows": len(prev)}

    def build(repo_dir: Path):
        idx = load_price_index(repo_dir)
        records, matched = finalize_offers(offers, idx, checked_at)
        assert_safe(records)
        prev_now = load_existing(repo_dir)
        return records, {"fetched_state_a": len(offers), "matched_price_keys": matched, "rows": len(records),
                         "by_seller": dict(collections.Counter(r["seller"] for r in records))}, prev_now

    if dry_run:
        records, stats, prev_now = build(repo)
        reasons = shrink_guard(prev_now, records)
        text = dump_feed(records)
        if out:
            Path(out).write_text(text, encoding="utf-8")
        res = dict(base)
        res.update({"dry_run": True, "rows": len(records), "stats": stats,
                    "guard_blocked": bool(reasons) and not allow_shrink, "guard": reasons})
        return res

    last_err = None
    with cs.state_lock(state_dir):
        for attempt in range(3):
            try:
                cs._git(repo, "fetch", "origin", "main", timeout=120)
                pull = cs._git(repo, "pull", "--rebase", "origin", "main", timeout=120, check=False)
                if pull.returncode != 0:
                    cs._git(repo, "rebase", "--abort", check=False)
                    raise RuntimeError("git pull --rebase failed: " + pull.stderr.strip()[:300])
                # pull 後の最新 prices-latest.js でキーを照合する
                records, stats, prev_now = build(repo)
                # 縮小ガード: 前回より極端に減った・販売元が欠けた結果は書き込みも push もしない
                reasons = [] if allow_shrink else shrink_guard(prev_now, records)
                if reasons:
                    res = dict(base)
                    res.update({"ok": False, "dry_run": False, "prev_rows": len(prev_now), "rows": len(records),
                                "stats": stats, "guard_blocked": True, "guard": reasons,
                                "committed": False, "pushed": False,
                                "error": "縮小ガード: " + " / ".join(reasons)})
                    return res
                text = dump_feed(records)
                target = repo / SALE_REL
                tmp = target.with_suffix(".js.tmp")
                tmp.write_text(text, encoding="utf-8")
                tmp.replace(target)
                cs._git(repo, "add", str(SALE_REL))
                diff = cs._git(repo, "diff", "--cached", "--quiet", check=False)
                if diff.returncode == 0:
                    res = dict(base)
                    res.update({"dry_run": False, "prev_rows": len(prev_now), "rows": len(records), "stats": stats,
                                "guard_blocked": False, "committed": False, "pushed": False, "note": "no change"})
                    return res
                msg = "CARD MARKET mac-patrol (sale): " + checked_at
                cs._git(repo, "commit", "-m", msg, timeout=120)
                push = cs._git(repo, "push", "origin", "main", timeout=180, check=False)
                if push.returncode == 0:
                    res = dict(base)
                    res.update({"dry_run": False, "prev_rows": len(prev_now), "rows": len(records), "stats": stats,
                                "guard_blocked": False, "committed": True, "pushed": True})
                    return res
                last_err = push.stderr.strip()[:300]
                # リモートが進んでいた → 取り込み直して再適用
                cs._git(repo, "fetch", "origin", "main", timeout=120)
                cs._git(repo, "reset", "--hard", "origin/main", timeout=120)
                time.sleep(2 + attempt * 2)
            except Exception as e:  # noqa: BLE001
                last_err = str(e)
                cs._git(repo, "checkout", "--", str(SALE_REL), check=False)
                cs._git(repo, "rebase", "--abort", check=False)
                break
    res = dict(base)
    res.update({"ok": False, "dry_run": False, "error": last_err})
    return res


# --------------------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser(description="CARD MARKET Mac patrol ⑥ 販売価格（晴れる屋2通販・トレカキャンプ通販 状態A在庫）")
    ap.add_argument("--dry-run", action="store_true", help="取得と検証のみ。git操作・本番書き換えなし")
    ap.add_argument("--repo", default=str(cs.DEFAULT_REPO))
    ap.add_argument("--state", default=str(cs.DEFAULT_STATE))
    ap.add_argument("--now", default="")
    ap.add_argument("--out", default="", help="--dry-run 時のプレビューJS出力先")
    ap.add_argument("--hareruya2", default="", help="晴れる屋2のコレクションhandleをカンマ区切りで上書き")
    ap.add_argument("--torecacamp", default="", help="トレカキャンプのセットhandleをカンマ区切りで上書き")
    ap.add_argument("--skip-hareruya2", action="store_true", help="晴れる屋2を取得しない")
    ap.add_argument("--skip-torecacamp", action="store_true", help="トレカキャンプを取得しない")
    ap.add_argument("--sleep", type=float, default=DEFAULT_SLEEP, help="ページ間の待機秒（既定 0.9）")
    ap.add_argument("--allow-shrink", action="store_true",
                    help="縮小ガードを無視して公開する（在庫が本当に減ったと確認済みのときだけ）")
    args = ap.parse_args()

    now = cs.parse_now(args.now)
    state_dir = Path(args.state)
    state_dir.mkdir(parents=True, exist_ok=True)

    h_cols = [s.strip() for s in args.hareruya2.split(",") if s.strip()] or list(HARERUYA2_COLLECTIONS)
    t_cols = [s.strip() for s in args.torecacamp.split(",") if s.strip()] or list(TORECACAMP_COLLECTIONS)

    results = {}
    offers = []

    if not args.skip_hareruya2:
        t0 = time.time()
        col_stats = {}
        failed = 0
        total_offers = 0
        for handle in h_cols:
            try:
                products = fetch_collection(HARERUYA2_HOST, handle, sleep_s=args.sleep)
                got, st = collect_offers(
                    products, parser=parse_hareruya2_title, state_a=hareruya2_state_a,
                    seller=HARERUYA2_SELLER, host=HARERUYA2_HOST,
                    url_of=lambda p, v: f"{HARERUYA2_HOST}/products/{p['id']}?variant={v['id']}",
                )
                offers.extend(got)
                total_offers += len(got)
                col_stats[handle] = st
            except Exception as e:  # noqa: BLE001
                failed += 1
                col_stats[handle] = {"error": str(e)[:200]}
        results["hareruya2"] = {
            "ok": failed < len(h_cols), "failed": failed, "collections": len(h_cols),
            "offers": total_offers, "sec": round(time.time() - t0, 1), "detail": col_stats,
        }

    if not args.skip_torecacamp:
        t0 = time.time()
        col_stats = {}
        failed = 0
        total_offers = 0
        for handle in t_cols:
            try:
                products = fetch_collection(TORECACAMP_HOST, handle, sleep_s=args.sleep)
                got, st = collect_offers(
                    products, parser=parse_torecacamp_title, state_a=torecacamp_state_a,
                    seller=TORECACAMP_SELLER, host=TORECACAMP_HOST,
                    url_of=lambda p, v: f"{TORECACAMP_HOST}/products/{p['handle']}",
                )
                offers.extend(got)
                total_offers += len(got)
                col_stats[handle] = st
            except Exception as e:  # noqa: BLE001
                failed += 1
                col_stats[handle] = {"error": str(e)[:200]}
        results["torecacamp"] = {
            "ok": failed < len(t_cols), "failed": failed, "collections": len(t_cols),
            "offers": total_offers, "sec": round(time.time() - t0, 1), "detail": col_stats,
        }

    succeeded = [k for k, v in results.items() if v.get("ok") and v.get("offers")]
    if not succeeded:
        out = {"ok": False, "job": "sale", "at": iso(now), "error": "all sources failed", "sources": results}
        (state_dir / "last_sale.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
        print(json.dumps(out, ensure_ascii=False))
        sys.exit(1)

    out = publish_sale(offers, repo=Path(args.repo), dry_run=args.dry_run, now=now, state_dir=state_dir,
                       out=(args.out or ""), allow_shrink=args.allow_shrink)
    out["sources"] = {k: {"ok": bool(v.get("ok")), "collections": v.get("collections"),
                          "failed": v.get("failed"), "offers": v.get("offers"), "sec": v.get("sec")}
                      for k, v in results.items()}
    out["source_detail"] = results
    (state_dir / "last_sale.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps({k: v for k, v in out.items() if k != "source_detail"}, ensure_ascii=False))
    if out.get("guard_blocked"):
        print("WARNING: 縮小ガードにより sale-latest.js の上書き・push を中止しました: "
              + " / ".join(out.get("guard") or []), file=sys.stderr)
    if not out.get("ok"):
        sys.exit(2)


if __name__ == "__main__":
    main()
