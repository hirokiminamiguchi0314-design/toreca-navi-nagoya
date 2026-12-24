#!/usr/bin/env python3
"""② シングル（ホームページ組）— CARD MARKET Mac patrol

件数が多く重めの公式Webシングル取得:
  * 晴れる屋2 大須店       公式共通買取表 JSON（ハレツーネット products_all.json）
  * AMTAF 名古屋大須店     公式買取価格検索（全ページ。最終更新が変わったときだけ再取得）
  * シンソク               公式郵送API（/api/items type=NORMAL）
  * 遊々亭                 公式郵送買取表（環境により403。取得できたときだけ更新）
  * おたちゅう秋葉原5号店  公式買取価格表（ポケカ各シリーズ・プロモ・ワンピ・遊戯王 singles）
  * カードラッシュ         公式買取価格一覧 JSON（ワンピース・遊戯王 singles）
  * BIGWEB                公式通販 買取API（ワンピース singles）
  * フルアヘッド          公式UNION ARENA買取価格表（kintoneプロキシJSON・UA singles・0件時は安全スキップ）
  * ローリエ本舗 AKIHABARA本店 公式UNION ARENA買取表（GAS API JSON・UA singles）
  * トレカライン          公式UNION ARENA買取表 ベータ版 JSON（UA singles）
  * PRICE BASE            公式UNION ARENA宅配買取価格表（admin-ajax・高額カード枠除外・UA singles）
  * ドラゴンボールFW       同6ソース（カードラッシュ・フルアヘッド・カードラボオンライン・おたちゅう・PRICE BASE・トレカライン）の
                         DBFW公式シングル（db:card:*）突合。フルアヘッドは14時以降の買取停止中0件でも既存行を消さない。

AMTAF の取得結果は state/amtaf_cache.json に保存し、①BOXジョブが BOX 突合に再利用する。
使い方:
  python3 job_web_single.py --dry-run
  python3 job_web_single.py
"""
from __future__ import annotations

import argparse
import collections
import gzip
import html as H
import json
import re
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import amtaf  # noqa: E402
import common_sync as cs  # noqa: E402
import extra_stores as ex  # noqa: E402

JST = cs.JST
UA = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")
HDR = {"User-Agent": UA, "Accept-Language": "ja-JP,ja;q=0.9", "Accept-Encoding": "gzip"}
TIMEOUT = 60

HARE_URL = "https://api.corp.hareruyamtg.com/user_data/hareruya2/json/products_all.json"
HARE_RE = re.compile(r"^(.+?)\(([A-Za-z0-9\-]+)\)\{[^{}]*\}〈([^〉]+)〉\[([^\]]+)\]$")
YUYU_URL = "https://yuyu-tei.jp/buy/poc/s/m06"
SHINSOKU_URL = "https://shinsoku-tcg.com/yuso-kaitori"
SHINSOKU_API = "https://shinsoku-tcg.com/api/items"
SHIN_T = {"ポケモン": "pokemon", "ワンピース": "one_piece", "DB": "dragon_ball", "遊戯王": "yu_gi_oh"}

SHOP_HARE = "晴れる屋2 大須店"
SHOP_AMTAF = "AMTAF(アムタフ)大阪日本橋店"
SHOP_SHIN = "シンソク(トレカ買取・販売)"
SHOP_YUYU = "遊々亭"


def http_get(url, *, retries=2, timeout=TIMEOUT, limit=40_000_000):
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


# --------------------------------------------------------------------------- 晴れる屋2
def collect_hareruya2(master, now):
    checked = now.isoformat(timespec="seconds")
    d = json.loads(http_get(HARE_URL).decode("utf-8", "replace"))
    stamp = datetime.strptime(d["date"], "%Y/%m/%d %H:%M").replace(tzinfo=JST)
    obs = stamp.date().isoformat()
    posted = stamp.isoformat(timespec="seconds")
    terms = "晴れる屋2公式共通買取表（大須店を含む）。支店別の適用・受付は要確認。"
    rows = []
    stats = collections.Counter()
    for item in d.get("products", []):
        m = HARE_RE.match(item.get("title") or "")
        if not m:
            stats["parse_skip"] += 1
            continue
        name, rarity, code, setcode = m.groups()
        if not re.fullmatch(r"\d{1,3}/\d{1,3}", code):
            stats["code_skip"] += 1
            continue
        price = item.get("buy_price")
        if type(price) is not int or price <= 0:
            stats["price_skip"] += 1
            continue
        stats["fetched"] += 1
        p = master.find_single(name.strip(), code, rarity=rarity, series=setcode, title="pokemon", price=price)
        if not p:
            stats["held"] += 1
            continue
        row = master.make_row(p["id"], shop=SHOP_HARE, region="愛知", method="bring_in", price=price,
                              condition="通常", source="hareruya2", url=HARE_URL, terms=terms,
                              observed=obs, checked_at=checked, posted=posted, unit="枚",
                              src_name=item.get("title"))
        if row:
            rows.append(row)
            stats["matched"] += 1
    good, bad = cs.finalize_rows(master, rows)
    return {"ok": True, "rows": good, "stats": {"fetched": stats["fetched"], "rows": len(good), "rejected": len(bad),
                                                "date": posted, "detail": dict(stats)}, "rejected": bad}


# --------------------------------------------------------------------------- AMTAF（シングル）
def collect_amtaf_single(master, now, state_dir, only_slug=None):
    checked = now.isoformat(timespec="seconds")
    state_dir = Path(state_dir) if state_dir else cs.DEFAULT_STATE
    pages_dir = state_dir / "amtaf_pages"
    rows = []
    stats = collections.Counter()
    slug_info = {}
    cache_slugs = {}
    cache_file = state_dir / "amtaf_cache.json"
    if cache_file.exists():
        try:
            cache_slugs = (json.loads(cache_file.read_text(encoding="utf-8")).get("slugs") or {})
        except Exception:  # noqa: BLE001
            cache_slugs = {}
    for slug, title in amtaf.AMTAF_SLUGS.items():
        if only_slug and slug != only_slug:
            continue
        got = amtaf.crawl_full(slug, pages_dir)
        if got.get("code_poor"):
            cache_slugs.pop(slug, None)  # BOXジョブ側は必要なら軽量取得する
        else:
            cache_slugs[slug] = {"updated": got["updated"], "rows": got["rows"]}
        obs, posted = amtaf.parse_updated(got["updated"])
        if not obs:
            slug_info[slug] = {"error": "updated missing", "updated": got["updated"]}
            continue
        terms = ("AMTAF公式サイト買取価格検索（最終更新" + got["updated"] + "・大阪日本橋店基準）の掲載価格。"
                 "状態・在庫で変動、数量限定は予定数終了次第変更。店頭適用・受付は公式/Xで要確認。")
        matched, st, amb = amtaf.match_singles(master, title, got["rows"])
        for o in matched:
            p, r = o["p"], o["r"]
            if master.image_blocked(p["id"]):
                stats["skip_corp_blocked"] += 1
                continue
            row = master.make_row(p["id"], shop=SHOP_AMTAF, region="大阪", method="bring_in",
                                  price=int(r["price"]), condition="通常", source="amtaf-official",
                                  url=f"{amtaf.AMTAF_BASE}{slug}/", terms=terms, observed=obs,
                                  checked_at=checked, posted=posted, unit="枚",
                                  src_key="amtaf-official:" + slug, src_name=r["name"])
            if row:
                rows.append(row)
        slug_info[slug] = {"fetched": len(got["rows"]), "updated": got["updated"], "cached": got.get("cached"),
                           "matched": len(matched), "detail": dict(st), "amb": len(amb),
                           "code_poor": bool(got.get("code_poor"))}
        stats.update(st)
    cache = {"fetchedAt": checked, "slugs": cache_slugs}
    tmp = state_dir / "amtaf_cache.json.tmp"
    tmp.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")
    tmp.replace(state_dir / "amtaf_cache.json")
    good, bad = cs.finalize_rows(master, rows)
    return {"ok": True, "rows": good,
            "stats": {"rows": len(good), "rejected": len(bad), "slugs": slug_info,
                      "detail": dict(stats), "only_slug": only_slug}, "rejected": bad}


# --------------------------------------------------------------------------- シンソク（シングル）
def collect_shinsoku_single(master, now):
    checked = now.isoformat(timespec="seconds")
    obs = now.date().isoformat()
    posted = checked
    terms = ("シンソク公式郵送買取価格一覧（/api/items " + now.strftime("%Y-%m-%d %H:%M") +
             "取得・状態S・減額なし）の掲載価格。郵送買取・受付条件は公式で要確認。")

    def get_page(page):
        q = (f"{SHINSOKU_API}?postal_only=true&sort=popular_desc&type=NORMAL&page={page}"
             "&limit=100&bulk=exclude")
        d = json.loads(http_get(q, timeout=40).decode("utf-8", "replace"))
        data = d.get("data") or {}
        return data.get("items") or [], bool(data.get("has_more"))

    items, page = [], 0
    while page < 80:
        got, more = get_page(page)
        items.extend(got)
        if not got or not more:
            break
        page += 1
    rows = []
    stats = collections.Counter()
    for i in items:
        if i.get("type") != "NORMAL" or not i.get("postal_purchase_price_s"):
            continue
        t = SHIN_T.get(i.get("brand"))
        if not t:
            stats["brand_skip"] += 1
            continue
        nm = cs.N(i.get("name") or "")
        mn = cs.N(i.get("modelno") or "")
        if "未開封" in nm:
            stats["unopened_skip"] += 1
            continue
        if not re.fullmatch(r"\d{1,3}/[A-Za-z0-9\-]+", mn):
            stats["code_skip"] += 1
            continue
        cands = [p for p in (master.s_by_code.get(cs.code_norm(mn)) or []) if p.get("t") == t]
        if not cands:
            stats["nocode_canon"] += 1
            continue
        c2 = [p for p in cands if cs.compact(p["n"]) == cs.compact(nm)]
        if not c2:
            c2 = [p for p in cands if cs.sq(p["n"]) == cs.sq(nm)]
        if not c2:
            stats["nomatch"] += 1
            continue
        p = master.choose_single(c2, rarity=i.get("rarity") or None, price=int(i["postal_purchase_price_s"]),
                                 title=t)
        if not p:
            stats["amb"] += 1
            continue
        row = master.make_row(p["id"], shop=SHOP_SHIN, region="未確認", method="mail_in",
                              price=int(i["postal_purchase_price_s"]), condition="通常", source="shinsoku",
                              url=SHINSOKU_URL, terms=terms + " 掲載名: " + i["name"], observed=obs,
                              checked_at=checked, posted=posted, unit="枚")
        if row:
            rows.append(row)
            stats["matched"] += 1
    good, bad = cs.finalize_rows(master, rows)
    return {"ok": True, "rows": good, "stats": {"fetched": len(items), "rows": len(good), "rejected": len(bad),
                                                "detail": dict(stats)}, "rejected": bad}


# --------------------------------------------------------------------------- 遊々亭（任意）
def collect_yuyu_tei(master, now):
    checked = now.isoformat(timespec="seconds")
    obs = now.date().isoformat()
    html = http_get(YUYU_URL, timeout=25).decode("utf-8", "replace")
    terms = "遊々亭公式郵送買取表の取得時点の表示価格。掲載更新日時・受付・実査定は要確認。"
    rows = []
    stats = collections.Counter()
    for card in re.split(r'<div\s+class="card-product\b', html)[1:]:
        links = re.findall(r'href="(https://yuyu-tei\.jp/buy/poc/card/m06/\d+)"', card)
        if len(links) < 2 or links[0] != links[1]:
            continue
        identity = re.search(
            r'<img\b[^>]*src="https://card\.yuyu-tei\.jp/poc/[^"]+"[^>]*alt="(\d{1,3}/\d{1,3}) ([A-Z]{1,8}) ([^"]+)"',
            card)
        price = re.search(r"<strong\b[^>]*>\s*([0-9,]+)\s*円\s*</strong>", card)
        if not identity or not price or re.search(r"買取停止|買取不可", card[:price.start()]):
            stats["skip"] += 1
            continue
        stats["fetched"] += 1
        name = H.unescape(identity.group(3)).strip()
        pv = int(price.group(1).replace(",", ""))
        p = master.find_single(name, identity.group(1), rarity=identity.group(2), series="m6", title="pokemon")
        if not p:
            stats["held"] += 1
            continue
        row = master.make_row(p["id"], shop=SHOP_YUYU, region="東京", method="mail_in", price=pv,
                              condition="通常", source="yuyu-tei", url=YUYU_URL, terms=terms,
                              observed=obs, checked_at=checked, posted=checked, unit="枚")
        if row:
            rows.append(row)
            stats["matched"] += 1
    good, bad = cs.finalize_rows(master, rows)
    return {"ok": True, "rows": good, "stats": {"fetched": stats["fetched"], "rows": len(good), "rejected": len(bad),
                                                "detail": dict(stats)}, "rejected": bad}


# --------------------------------------------------------------------------- main
def owned_single_row(r):
    src = r.get("officialSource")
    if src in ("hareruya2", "yuyu-tei"):
        return r.get("type") == "single"
    if src in ("amtaf-official", "shinsoku", "otachu-akiba", "cardrush-media", "bigweb-api",
               "fullahead-web", "laurier-honten", "torecaline-web", "pricebase-web", "cardlabo-web"):
        return r.get("type") == "single"
    return False


def _purge_amtaf_official(feed):
    """宅配Web(kaitori-amtaf.com / officialSource=="amtaf-official")は停止済み。
    skip で収集を止めていても、既存フィードに残った古い行が休日非表示の解除などで
    復活しないよう、毎回必ず除去する（AMTAFのX由来 @AMTAF_SHOP_2 / @AMTAF_SHOP は
    x-* ソースなのでここでは消さない）。"""
    prices = feed.get("prices", [])
    kept = [r for r in prices if r.get("officialSource") != "amtaf-official"]
    feed["prices"] = kept
    return len(prices) - len(kept)


def main():
    ap = argparse.ArgumentParser(description="CARD MARKET Mac patrol ② シングル (公式Web)")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--repo", default=str(cs.DEFAULT_REPO))
    ap.add_argument("--state", default=str(cs.DEFAULT_STATE))
    ap.add_argument("--now", default="")
    ap.add_argument("--out", default="")
    ap.add_argument("--skip", default="", help="カンマ区切り除外: hareruya,amtaf,shinsoku,yuyu,otachu,cardrush,bigweb,fullahead,laurier,torecaline,pricebase,cardlabo")
    ap.add_argument("--amtaf-slug", default="", help="デバッグ用: AMTAFを1タイトルだけクロール (pokemon/onepiece/dragon_ball/yugioh)")
    args = ap.parse_args()
    now = cs.parse_now(args.now)
    checked = now.isoformat(timespec="seconds")
    state_dir = Path(args.state)
    state_dir.mkdir(parents=True, exist_ok=True)
    master = cs.Master.load(args.repo)
    feed, _ = cs.load_feed(args.repo)
    master.set_feed_counts(collections.Counter(r["product"] for r in feed["prices"]))
    skip = {s.strip() for s in args.skip.split(",") if s.strip()}
    # 宅配サイト(kaitori-amtaf.com)は更新ズレがあるため停止。大須=@AMTAF_SHOP_2、日本橋=@AMTAF_SHOPのXから取得する。
    skip.add("amtaf")

    tasks = [
        ("hareruya", "hareruya2", lambda: collect_hareruya2(master, now)),
        ("amtaf", "amtaf-official", lambda: collect_amtaf_single(master, now, state_dir, args.amtaf_slug or None)),
        ("shinsoku", "shinsoku", lambda: collect_shinsoku_single(master, now)),
        ("yuyu", "yuyu-tei", lambda: collect_yuyu_tei(master, now)),
        ("otachu", "otachu-akiba", lambda: ex.collect_otachu_single(master, now)),
        ("cardrush", "cardrush-media", lambda: ex.collect_cardrush(master, now)),
        ("bigweb", "bigweb-api", lambda: ex.collect_bigweb(master, now)),
        ("fullahead", "fullahead-web", lambda: ex.collect_fullahead(master, now)),
        ("laurier", "laurier-honten", lambda: ex.collect_laurier(master, now)),
        ("torecaline", "torecaline-web", lambda: ex.collect_torecaline(master, now)),
        ("pricebase", "pricebase-web", lambda: ex.collect_pricebase(master, now)),
        ("cardlabo", "cardlabo-web", lambda: ex.collect_cardlabo(master, now)),
    ]
    results = {}
    all_rows = []
    succeeded = []
    for key, src, fn in tasks:
        if key in skip:
            results[key] = {"ok": False, "skipped": True}
            continue
        t0 = time.time()
        try:
            res = fn()
            res["sec"] = round(time.time() - t0, 1)
            results[key] = res
            all_rows.extend(res.get("rows") or [])
            # 0件・安全スキップのソースは「成功」にしない（既存行を空で消さない）
            if res.get("ok") and len(res.get("rows") or []) > 0:
                succeeded.append(src)
        except Exception as e:  # noqa: BLE001
            results[key] = {"ok": False, "error": str(e)[:250], "sec": round(time.time() - t0, 1)}

    if not succeeded:
        print(json.dumps({"ok": False, "job": "single", "error": "all sources failed", "results": results},
                         ensure_ascii=False))
        sys.exit(1)

    replace_sources = set(succeeded)
    rows_dedup = list({(r["product"], r["shop"], r.get("condition")): r for r in all_rows}.values())
    # 取得元×タイトル単位で置き換える（例: フルアヘッドがUAだけ返しDBFWが買取停止で0件のとき、
    # DBFWの既存行を消さない）。今回1行も採れなかったタイトルの既存行はそのまま残す。
    title_sets = collections.defaultdict(set)
    for r in rows_dedup:
        title_sets[r.get("officialSource")].add(r.get("title"))

    def owned(r):
        src = r.get("officialSource")
        return (owned_single_row(r) and src in replace_sources
                and r.get("title") in title_sets.get(src, set()))

    def mutate(f, n):
        purged_amtaf = _purge_amtaf_official(f)
        st = cs.replace_rows(f, rows_dedup, owned)
        st["purged_amtaf_official"] = purged_amtaf
        st["by_source"] = dict(collections.Counter(r["officialSource"] for r in rows_dedup))
        st["by_type"] = dict(collections.Counter(r["type"] for r in rows_dedup))
        return st

    src_summary = {k: ({kk: vv for kk, vv in v.items() if kk in ("ok", "error", "sec")} |
                       (v.get("stats", {}) if isinstance(v.get("stats"), dict) else {})) for k, v in results.items()}
    meta = {"job": "single", "slot": "auto", "rows": len(rows_dedup),
            "sources": {k: {"ok": bool(v.get("ok")), "rows": (v.get("stats") or {}).get("rows", 0),
                            "error": v.get("error", ""), "sec": v.get("sec")}
                        for k, v in results.items()},
            "succeeded": succeeded}
    labels = ["Mac自動巡回② シングルWeb(" + checked[:16].replace("T", " ") + " JST)"]
    out = cs.publish("single", mutate, repo=args.repo, dry_run=args.dry_run, now=now, meta=meta,
                     source_labels=labels, state_dir=state_dir, master=master, out=(args.out or None))
    out["sources"] = src_summary
    out["rejected"] = {k: (v.get("rejected") or [])[:25] for k, v in results.items() if v.get("rejected")}
    (state_dir / "last_single.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(out, ensure_ascii=False))
    if not out.get("ok"):
        sys.exit(2)


if __name__ == "__main__":
    main()
