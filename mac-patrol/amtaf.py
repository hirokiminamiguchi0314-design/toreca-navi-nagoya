#!/usr/bin/env python3
"""AMTAF（アムタフ）名古屋大須店 公式買取価格検索 — 取得・解析・突合の共通部品。

①BOX・PSAジョブ（BOX）と②シングルジョブ（シングル）の両方から使う。
一覧ページは高額順（price_desc）で1ページ30件。タイトルごとの最終更新が変わっていなければ
取得済みキャッシュを再利用し、変わったときだけ全ページを取り直す（店サイトへの負荷を抑える）。
"""
from __future__ import annotations

import collections
import gzip
import html as H
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import common_sync as cs

AMTAF_BASE = "https://kaitori-amtaf.com/price/"
AMTAF_SLUGS = {"pokemon": "pokemon", "onepiece": "one_piece", "dragon_ball": "dragon_ball", "yugioh": "yu_gi_oh"}
UA = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")
HDR = {"User-Agent": UA, "Accept-Language": "ja-JP,ja;q=0.9", "Accept-Encoding": "gzip"}
TIMEOUT = 35


def http_get(url, *, retries=2, timeout=TIMEOUT, limit=4_000_000):
    last = None
    for i in range(retries + 1):
        try:
            req = urllib.request.Request(url, headers=HDR)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                raw = r.read(limit + 1)
                enc = r.headers.get("Content-Encoding", "")
            if len(raw) > limit:
                raise ValueError("response too large")
            if enc == "gzip" or raw[:2] == b"\x1f\x8b":
                raw = gzip.decompress(raw)
            return raw
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(1.0 * (i + 1))
    raise last


def parse_html(h):
    out = []
    for blk in h.split('class="kt-row"')[1:]:
        nm = re.search(r'data-kt-name="([^"]+)" data-kt-price="([^"]+)"', blk)
        if not nm:
            continue
        rar = re.search(r'border-radius:4px;">([^<]+)</span>', blk)
        md = re.search(r"<span>型番 ([^<]+)</span><span>([^<]+)</span>", blk)
        out.append({
            "name": H.unescape(nm.group(1)),
            "price": int(re.sub(r"[^\d]", "", nm.group(2)) or 0),
            "rarity": rar.group(1) if rar else "",
            "code": H.unescape(md.group(1)) if md else "",
            "pack": H.unescape(md.group(2)) if md else "",
        })
    return out


def fetch(url):
    h = http_get(url).decode("utf-8", "replace")
    upd = re.search(r"最終更新[：:]\s*([0-9/: ]+)", h)
    return h, (upd.group(1).strip() if upd else "")


def parse_updated(updated: str):
    mu = re.match(r"(\d{4})/(\d{2})/(\d{2})\s*(\d{2}):(\d{2})", updated or "")
    if not mu:
        return "", ""
    obs = f"{mu.group(1)}-{mu.group(2)}-{mu.group(3)}"
    posted = f"{obs}T{mu.group(4)}:{mu.group(5)}:00+09:00"
    return obs, posted


def crawl_full(slug, cache_dir=None):
    """1タイトルを全ページ取得。updated が前回と同じならキャッシュを返す。"""
    base = f"{AMTAF_BASE}{slug}/"
    cache_path = (Path(cache_dir) / f"amtaf_{slug}.json") if cache_dir else None
    first_html, updated = fetch(base)
    rows = parse_html(first_html)
    pgs = [int(x) for x in re.findall(r"[?&]pg=(\d+)", first_html)]
    maxpg = max(pgs) if pgs else 1
    # 型番（コード）付きの行がほとんど無いタイトル（例: 遊戯王）はシングル突合できないため全ページ取得しない
    if maxpg > 60 and rows and sum(1 for r in rows if r.get("code")) < 3:
        print(f"[amtaf] {slug}: 型番なしのため全ページ取得をスキップ (pages={maxpg})", file=sys.stderr, flush=True)
        return {"rows": rows, "updated": updated, "cached": False, "pages": 1, "code_poor": True}
    if cache_path and cache_path.exists():
        try:
            c = json.loads(cache_path.read_text(encoding="utf-8"))
            if c.get("updated") == updated and c.get("rows"):
                return {"rows": c["rows"], "updated": updated, "cached": True, "pages": c.get("pages", maxpg)}
        except Exception:  # noqa: BLE001
            pass
    all_rows = list(rows)

    def one(pg):
        try:
            h, _ = fetch(f"{base}?pg={pg}")
            return parse_html(h)
        except Exception:  # noqa: BLE001
            return []

    if maxpg > 1:
        done = 0
        with ThreadPoolExecutor(max_workers=12) as ex:
            for rs in ex.map(one, range(2, maxpg + 1)):
                all_rows.extend(rs)
                done += 1
                if done % 100 == 0:
                    print(f"[amtaf] {slug} {done}/{maxpg - 1} pages", file=sys.stderr, flush=True)
    if cache_path:
        cache_path.parent.mkdir(parents=True, exist_ok=True)
        tmp = cache_path.with_suffix(".tmp")
        tmp.write_text(json.dumps({"updated": updated, "pages": maxpg, "rows": all_rows}, ensure_ascii=False),
                       encoding="utf-8")
        tmp.replace(cache_path)
    return {"rows": all_rows, "updated": updated, "cached": False, "pages": maxpg, "code_poor": False}


def crawl_light(slug, max_search_pages=10):
    """②のキャッシュが古いときの軽量取得：上位8ページ + BOX系検索クエリ（30件未満で終端）。"""
    base = f"{AMTAF_BASE}{slug}/"

    def get_rows(u):
        try:
            h, _ = fetch(u)
            return parse_html(h)
        except Exception:  # noqa: BLE001
            return []

    rows = []
    top_urls = [base] + [f"{base}?pg={p}" for p in range(2, 9)]
    with ThreadPoolExecutor(max_workers=8) as ex:
        for rs in ex.map(get_rows, top_urls):
            rows.extend(rs)

    def chain(q):
        out = []
        for p in range(1, max_search_pages + 1):
            qs = {"q": q}
            if p > 1:
                qs["pg"] = str(p)
            rs = get_rows(base + "?" + urllib.parse.urlencode(qs))
            out.extend(rs)
            if len(rs) < 30:
                break
        return out

    with ThreadPoolExecutor(max_workers=8) as ex:
        for rs in ex.map(chain, ("BOX", "ボックス", "未開封")):
            rows.extend(rs)
    try:
        _, updated = fetch(base)
    except Exception:  # noqa: BLE001
        updated = ""
    seen = set()
    uniq = []
    for r in rows:
        k = (r["name"], r["code"], r["rarity"], r["pack"], r["price"])
        if k in seen:
            continue
        seen.add(k)
        uniq.append(r)
    return {"rows": uniq, "updated": updated, "cached": False, "pages": "light"}


# --------------------------------------------------------------------------- 突合：BOX
BOX_GOODS_WORDS = (
    "ダメカン", "プレイマット", "デッキケース", "カードボックス", "フリップ", "購入キャンペーン",
    "特典", "スリーブ", "バインダー", "キーホルダー", "アクリル", "ぬいぐるみ", "フィギュア",
    "ステッカー", "コイン", "ジグソー", "ポスター", "タペストリー", "クリアファイル", "マスコット",
    "デッキシールド", "ファイルセット", "カードファイル",
)
# 商品の「型」を変える修飾語（これが一致しないと別商品とみなして採用しない）
BOX_MODS = [
    "デッキビルドbox", "デッキビルド", "vmaxスペシャルセット", "vスペシャルセット", "スペシャルセット",
    "カードファイルセット", "ファイルセット", "デラックス", "dx", "shinybox", "プロモカードパック",
    "プレミアムデッキセット", "アタッシュケースセット", "9種セット", "カードセット",
    "goldenbox", "futuristicbox", "スペシャルbox", "マスターバトルセット",
]
# 商品名の前後につく装飾語（型には影響しない）
BOX_GENERIC = sorted([
    "onepiececardgame", "onepiece", "ワンピース", "カードゲーム", "ドラゴンボールスーパーカードゲーム",
    "フュージョンワールド", "ブースターパック", "拡張パックデラックス", "拡張パック",
    "強化拡張パック", "ハイクラスパック", "コンセプトパック", "プレミアムブースター",
    "ムービースペシャルパック", "ブースター", "未開封box", "未開封", "日本語版", "英語版",
    "国内版", "box", "ボックス",
], key=len, reverse=True)


def _box_sig(name):
    t = cs.N(name).lower()
    t = re.sub(r"[\s\-–—・「」『』（）()【】\[\]/／’'：:]+", "", t)
    mods = set()
    for m in BOX_MODS:
        if m in t:
            mods.add(m)
            t = t.replace(m, "")
    for _ in range(2):
        for g in BOX_GENERIC:
            t = t.replace(g, "")
    t = re.sub(r"[^0-9a-zぁ-んァ-ヶ一-龠ー★☆&]+", "", t)
    # 末尾の型番（OP-17 / FB05 / M6a / SV2A など）を除去
    t = re.sub(r"(?:op|eb|prb|fb|sb|ua|ex|m|sv|sm|s|xy)\d{1,2}[a-z]?$", "", t)
    return t, frozenset(mods)


def _box_code_of(p):
    c = cs.code_norm(p.get("c") or "")
    if not c or c == cs.compact(p.get("n") or ""):
        return ""
    return c.replace("-", "")


def match_boxes(master, title, rows):
    boxes = [p for p in master.box_products if p.get("t") == title]
    sig_idx = collections.defaultdict(list)
    code_idx = collections.defaultdict(list)
    for p in boxes:
        sig_idx[_box_sig(p["n"])].append(p)
        cd = _box_code_of(p)
        if cd:
            code_idx[cd].append(p)
    out = []
    stats = collections.Counter()
    for r in rows:
        name = cs.N(r["name"])
        price = r["price"]
        rar = cs.N(r["rarity"])
        has_box_word = "BOX" in name.upper() or "ボックス" in name
        is_box = rar == "強化買取" or has_box_word or "未開封BOX" in name.upper()
        if not is_box:
            continue
        if any(k in name for k in BOX_GOODS_WORDS):
            stats["box_goods_skip"] += 1
            continue
        sig = _box_sig(name)
        core, mods = sig
        if not core:
            stats["box_not_boxlike"] += 1
            continue
        cands = list({p["id"]: p for p in sig_idx.get(sig, [])}.values())
        how = "sig"
        if not cands:
            # 型番コード一致のフォールバック（BOX語があるか、ワンピの強化買取のみ）
            allow_code = has_box_word or "未開封BOX" in name.upper() or (title == "one_piece" and rar == "強化買取")
            if allow_code:
                codes = set(re.findall(r"(?:OP|EB|PRB|FB|SB|UA|EX)-?\d{2}", name.upper()))
                hits = []
                for c in codes:
                    hits += code_idx.get(c.replace("-", ""), [])
                cands = list({p["id"]: p for p in hits}.values())
                how = "code"
        if len(cands) > 1:
            c2 = [p for p in cands if p.get("h") == price]
            if len(c2) == 1:
                cands = c2
        if len(cands) == 1:
            p = cands[0]
            if how == "code":
                # コード一致でも修飾語の型が食い違うものは採用しない
                pcore, pmods = _box_sig(p["n"])
                if mods != pmods and how != "sig":
                    stats["box_mod_mismatch"] += 1
                    continue
            if cs.cond_match(p.get("cond"), "シュリンク有"):
                out.append((p, r, "シュリンク有"))
                stats["box"] += 1
            else:
                stats["box_cond_ng"] += 1
        else:
            stats["box_" + ("amb" if cands else "none")] += 1
    return out, stats


# --------------------------------------------------------------------------- 突合：シングル
def _is_plain(n):
    return not re.search(r"[\(（《〔【].*?[\)）》〕】]", cs.N(n))


def _full_key(x):
    return re.sub(r"[\s　・]", "", cs.N(x).lower())


def _plain_key(x):
    return re.sub(r"[\s　・:：/]", "", cs.N(x).lower())


GOODS_WORDS = ("スリーブ", "プレイマット", "バインダー", "ドン!!", "サウンドローダー", "デッキケース",
               "アクリル", "フィギュア", "ぬいぐるみ", "キーホルダー", "ステッカー")


def match_singles(master, title, rows):
    """AMTAFのシングル行を名前+型番（括弧の有無を区別）で突合する。"""
    by_code = collections.defaultdict(list)
    for p in master.market_products:
        if p.get("t") != title or p.get("y") != "single":
            continue
        code = cs.code_norm(cs.split_code(p.get("c") or "")[0])
        if code:
            by_code[code].append(p)
    out = []
    stats = collections.Counter()
    amb = []
    for r in rows:
        name = cs.N(r["name"])
        price = r["price"]
        rar = cs.N(r["rarity"])
        code = cs.N(r["code"])
        if "PSA" in name.upper() or "ARS" in name.upper():
            stats["psa_skip"] += 1
            continue
        if any(k in name for k in GOODS_WORDS):
            stats["goods_skip"] += 1
            continue
        if rar == "強化買取" or "BOX" in name.upper() or "ボックス" in name:
            stats["box_skip"] += 1
            continue
        if not code:
            stats["nocode"] += 1
            continue
        cands = by_code.get(cs.code_norm(code), [])
        if not cands:
            stats["nocode_canon"] += 1
            continue
        if re.search(r"[\(（《〔【].*?[\)）》〕】]", name):
            c2 = [p for p in cands if _full_key(p["n"]) == _full_key(name)]
        else:
            c2 = [p for p in cands if _is_plain(p["n"]) and _plain_key(p["n"]) == _plain_key(name)]
        c2 = list({p["id"]: p for p in c2}.values())
        if not c2:
            stats["nomatch"] += 1
            continue
        p = master.choose_single(c2, rarity=rar, series=None, price=price, title=title)
        if p:
            out.append({"p": p, "r": r, "cond": "通常", "rar": rar})
            stats["single_match"] += 1
        else:
            stats["amb"] += 1
            amb.append((name, code, rar, price, [x["n"] for x in c2]))
    # 同じ商品に複数のAMTAF行 → レアリティが一意に決まるものだけ残す
    by_p = collections.defaultdict(list)
    for o in out:
        by_p[(o["p"]["id"], o["cond"])].append(o)
    keep = []
    dropped = 0
    for k, lst in by_p.items():
        if len(lst) == 1:
            keep.append(lst[0])
            continue
        pr = lst[0]["p"].get("r") or ""
        c = [o for o in lst if pr and cs.rar_norm(pr) == cs.rar_norm(o.get("rar", ""))]
        if len(c) == 1:
            keep.append(c[0])
        else:
            dropped += len(lst)
    stats["multi_dropped"] = dropped
    return keep, stats, amb
