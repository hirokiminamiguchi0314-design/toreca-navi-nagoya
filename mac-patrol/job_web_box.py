#!/usr/bin/env python3
"""① BOX・PSA（ホームページ組）— CARD MARKET Mac patrol

軽くて数十秒で終わる公式Web取得（BOX/PSA中心）:
  * 買取EXPO 大須店     公式カタログAPI（BOX/未開封/パック/PSA/汎用シングル1件）
  * トレカバンク         公式郵送買取表（PSA10・未開封BOX）
  * AMTAF 名古屋大須店   公式買取価格検索（BOX。②シングル組のキャッシュが新しければ再利用）
  * 海峡通信(モバイル一番) 公式共通価格表（シュリンク付き新品未開封BOX）
  * 買取ホムラ 名古屋店   公式サイト BOX買取表（ポケカ/ワンピース）＋公式コラム UA BOX表（カートン除外）
  * シンソク             公式郵送API（BOX/PSA/未開封その他）
  * ラントゥ買取         WooCommerce Store API（BOX/パック・シュリンク有無区分）
  * おたちゅう秋葉原5号店 公式買取価格表（ポケカ/ワンピBOX・ポケカPSA10）
  * 買取ルデヤ           公式買取価格表（ポケカ/ワンピ/DB/遊戯王BOX）
  * 買取ひよこ           X投稿の「本日の買取価格」画像のみ（公式Web価格表なし）→ ③X組がOCRで担当

使い方:
  python3 job_web_box.py --dry-run     # 取得と突合だけ（git操作・本番書き換えなし）
  python3 job_web_box.py               # 本番 prices-latest.js へマージ → commit → push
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
import common_sync as cs  # noqa: E402
import extra_stores as ex  # noqa: E402

JST = cs.JST
UA = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")
HDR = {"User-Agent": UA, "Accept-Language": "ja-JP,ja;q=0.9", "Accept-Encoding": "gzip"}
TIMEOUT = 45

# --- 担当ソース定義 -------------------------------------------------------------
EXPO_API = "https://kaitori-expo.com/expo-build/cms/buyback/api.php?action=catalog"
EXPO_URL = "https://kaitori-expo.com/expo-build/cms/buyback/"
BANK_URL = "https://store.torecabank.com/mail_buy_list"
MOBILE_URL = "https://www.mobile-ichiban.com/Prod/3/04"
HOMURA_POKE_URL = "https://kaitori-homura.com/column/2026/10/21/pokemon-box-buyback-price-list/"
HOMURA_OP_URL = "https://kaitori-homura.com/column/2026/10/21/onepiece-box-buyback-price-list/"
HOMURA_UA_COLUMN_URL = "https://kaitori-homura.com/column/2026/10/21/trading-card-kaitori-price-table/"
SHINSOKU_URL = "https://shinsoku-tcg.com/yuso-kaitori"
SHINSOKU_API = "https://shinsoku-tcg.com/api/items"
AMTAF_BASE = "https://kaitori-amtaf.com/price/"

AMTAF_SLUGS = {"pokemon": "pokemon", "onepiece": "one_piece", "dragon_ball": "dragon_ball", "yugioh": "yu_gi_oh"}
EXPO_T = {"pokemon": "pokemon", "onepiece": "one_piece", "dragonball": "dragon_ball",
          "union": "union_arena", "yugioh": "yu_gi_oh"}
SHIN_T = {"ポケモン": "pokemon", "ワンピース": "one_piece", "DB": "dragon_ball", "遊戯王": "yu_gi_oh"}

SHOP_EXPO = "買取EXPO 大須店"
SHOP_BANK = "トレカバンク(PSA10・未開封BOX専門 郵送買取)"
SHOP_AMTAF = "AMTAF(アムタフ)大阪日本橋店"
SHOP_MOBILE = "海峡通信(モバイル一番)名古屋大須店"
SHOP_HOMURA = "買取ホムラ 名古屋店"
SHOP_SHIN = "シンソク(トレカ買取・販売)"

# 担当行（置き換え対象）。②シングル組・③X組の行には触れない。
BOX_OWNED_SOURCES = {"kaitori-expo", "torecabank", "mobile-ichiban", "homura-official", "shinsoku",
                     "runto-official", "otachu-akiba", "kaitori-rudeya"}


def owned_box_row(r):
    src = r.get("officialSource")
    if src == "kaitori-expo":
        return True  # EXPOはBOX/PSA/パック＋汎用シングル1件を①で一括管理
    if src in BOX_OWNED_SOURCES:
        return r.get("type") in ("box", "psa", "pack", "carton")
    if src == "amtaf-official":
        return r.get("type") == "box"
    return False


# --------------------------------------------------------------------------- http
def http_get(url, *, retries=2, timeout=TIMEOUT, limit=32_000_000):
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


def text_of(h):
    return re.sub(r"\s+", " ", H.unescape(re.sub(r"<[^>]+>", " ", h))).strip()


# --------------------------------------------------------------------------- EXPO
def collect_expo(master, now):
    checked = now.isoformat(timespec="seconds")
    d = json.loads(http_get(EXPO_API).decode("utf-8", "replace"))
    upd = d.get("updated", "")
    mu = re.match(r"(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})", upd)
    if not mu:
        raise ValueError("EXPO: updated timestamp missing")
    obs = f"{mu.group(1)}-{mu.group(2)}-{mu.group(3)}"
    posted = f"{obs}T{mu.group(4)}:{mu.group(5)}:00+09:00"
    terms_box = ("買取EXPO公式買取価格一覧（最終更新 " + upd + "）の掲載価格。名古屋大須店・名古屋天白店の店頭および"
                 "全国郵送買取の共通表示。在庫・状態・買取枠により変動、受付状況は公式で要確認。")
    terms_single = ("買取EXPO公式買取価格一覧（最終更新 " + upd + "）の掲載シングル価格。名古屋大須店・名古屋天白店の"
                    "店頭および全国郵送買取の共通表示。状態・在庫・買取枠により変動、受付状況は公式で要確認。")
    terms_psa = ("買取EXPO公式買取価格一覧（最終更新 " + upd + "）のPSA10掲載価格。名古屋大須店・名古屋天白店の"
                 "店頭および全国郵送買取の共通表示。受付状況・実査定は公式で要確認。")
    products = d.get("products") or []
    feed_cnt = master.feed_counts
    boxes = master.box_products
    stats = collections.Counter()
    rows = []

    def box_candidates(cat, name):
        t = EXPO_T[cat]
        n = cs.N(name).lower()
        n = re.sub(r"^psa10\s*", "", n)
        n = re.sub(r"シュリ無.*$", "", n).strip()
        n = re.sub(r"\s*box$", "", n).strip()
        n = re.sub(r"^遊戯王\s*", "", n).strip()
        n = re.sub(r"^union arena\s*", "", n).strip()
        n = re.sub(r"^【box】\s*", "", n).strip()
        n = re.sub(r"^【初版】\s*", "", n).strip()
        n = re.sub(r"^【第2版】\s*", "", n).strip()
        n = re.sub(r"^(ua|ex|pc)\d+bt\s*", "", n).strip()
        n = re.sub(r"\s*\[[a-z0-9]+\]$", "", n).strip()
        n = re.sub(r"\s+", " ", n).strip()
        sqn = cs.sq(n)
        if not sqn:
            return []
        out = []
        for p in boxes:
            if p.get("t") != t:
                continue
            pn, pc = cs.sq(p["n"]), cs.sq(p.get("c") or "")
            if sqn == pn or (pc and sqn == pc):
                out.append(p)
        if not out:
            for p in boxes:
                if p.get("t") != t:
                    continue
                pn, pc = cs.sq(p["n"]), cs.sq(p.get("c") or "")
                if len(sqn) >= 4 and (sqn in pn or pn in sqn):
                    out.append(p)
                elif pc and len(pc) >= 4 and (pc in sqn or sqn in pc):
                    out.append(p)
        return out

    def pick_box(cat, name):
        cand = list({p["id"]: p for p in box_candidates(cat, name)}.values())
        if not cand:
            return None, "none"
        if len(cand) == 1:
            return cand[0], "unique"

        def score(p):
            return (1 if (p.get("c") or "").strip() else 0, feed_cnt.get(p["id"], 0), len(p["n"]))

        cand.sort(key=score, reverse=True)
        if score(cand[0]) != score(cand[1]):
            return cand[0], "resolved_multi"
        return None, "ambig"

    # 受付状態: available=false / remaining=0 は「本日の受付枠終了」。
    # 商品を消さずに acceptance="ended"（サイト側で「本日受付終了」表示・最高買取の計算からは除外）として残す。
    def quota_state(e):
        if int(e.get("price") or 0) <= 0:
            return None
        if not e.get("available") or int(e.get("remaining") or 0) <= 0:
            return "ended"
        return "accepting"

    ended_note = " 本日の受付枠終了（残り0）。受付状況は公式で要確認。"

    for kind in ("box", "unsealed"):
        for e in products:
            if e.get("category") not in EXPO_T or e.get("kind") != kind:
                continue
            acc = quota_state(e)
            if not acc:
                stats["skip_no_price_" + kind] += 1
                continue
            if e["category"] == "yugioh" and not e["name"].lower().startswith("遊戯王"):
                pass
            p, why = pick_box(e["category"], e["name"])
            if not p and kind == "unsealed" and e["name"].startswith("151"):
                p = next((q for q in boxes if q.get("t") == "pokemon" and cs.norm(q["n"]) == "ポケモン151"), None)
                why = "special_151"
            if not p:
                stats["held_" + why] += 1
                continue
            if master.image_blocked(p["id"]):
                stats["skip_corp_blocked"] += 1
                continue
            cond = "シュリンク無" if kind == "unsealed" else "シュリンク有"
            if "ペリペリ" in e["name"]:
                cond = "シュリンク無"
            row = master.make_row(
                p["id"], shop=SHOP_EXPO, region="愛知", method="bring_in", price=int(e["price"]),
                condition=cond, source="kaitori-expo", url=EXPO_URL,
                terms=terms_box + (" 特記: " + e["note"] if e.get("note") else "") + (ended_note if acc == "ended" else ""),
                observed=obs, checked_at=checked, posted=posted, unit="個", acceptance=acc,
                src_key="kaitori-expo:" + str(e.get("id")), src_name=e["name"])
            if row:
                rows.append(row)
                stats[("box_stopped_" if acc == "ended" else "box_") + why] += 1

    # packs: master のパック名と完全一致のみ
    for e in products:
        if e.get("category") not in EXPO_T or e.get("kind") != "pack":
            continue
        acc = quota_state(e)
        if not acc:
            stats["skip_no_price_pack"] += 1
            continue
        t = EXPO_T[e["category"]]
        n = cs.sq(e["name"])
        cand = [p for p in master.market_products if p.get("y") == "pack" and p.get("t") == t and cs.sq(p["n"]) == n]
        if len(cand) == 1 and not master.image_blocked(cand[0]["id"]):
            row = master.make_row(
                cand[0]["id"], shop=SHOP_EXPO, region="愛知", method="bring_in", price=int(e["price"]),
                condition="未開封", source="kaitori-expo", url=EXPO_URL,
                terms=terms_box + (ended_note if acc == "ended" else ""),
                observed=obs, checked_at=checked, posted=posted, unit="個", acceptance=acc,
                src_key="kaitori-expo:" + str(e.get("id")), src_name=e["name"])
            if row:
                rows.append(row)
                stats["pack_stopped" if acc == "ended" else "pack"] += 1
        else:
            stats["held_pack"] += 1

    # 汎用シングル（手動クリーンマップのみ）
    man_single = {"WCS2026 ピカチュウ 133/M-P プロモ": "product_389eff51392bcdc311f3"}
    for e in products:
        if e.get("kind") != "single" or e.get("category") == "psa":
            continue
        acc = quota_state(e)
        if not acc:
            continue
        pid = man_single.get(e["name"])
        if not pid or pid not in master.by_id:
            continue
        if master.image_blocked(pid):
            continue
        row = master.make_row(
            pid, shop=SHOP_EXPO, region="愛知", method="bring_in", price=int(e["price"]),
            condition="通常", source="kaitori-expo", url=EXPO_URL,
            terms=terms_single + (ended_note if acc == "ended" else ""),
            observed=obs, checked_at=checked, posted=posted, unit="枚", acceptance=acc,
            src_key="kaitori-expo:" + str(e.get("id")), src_name=e["name"])
        if row:
            rows.append(row)
            stats["generic_single_stopped" if acc == "ended" else "generic_single"] += 1

    # PSA
    psa = [p for p in master.market_products if p.get("y") == "psa"]

    def code_cands(body):
        toks = cs.N(body).split(" ")
        out = set()
        for i, t in enumerate(toks):
            if re.fullmatch(r"\d{1,3}/\d{2,3}", t):
                out.add(cs.sq(t))
            if re.fullmatch(r"\d{3}/[A-Za-z0-9\-]+", t):
                out.add(cs.sq(t))
            if re.fullmatch(r"\d{1,3}", t) and i > 0 and re.fullmatch(r"[A-Za-z0-9]+-[A-Za-z]", toks[i - 1]):
                out.add(cs.sq(toks[i - 1] + " " + t))
                out.add(cs.sq(t + "/" + toks[i - 1]))
        return out

    def base_name(n):
        s = cs.N(n)
        s = re.sub(r"\[[^\]]*\]", "", s)
        s = re.sub(r"\([^)]*\)", "", s)
        s = re.sub(r"（[^）]*）", "", s)
        return cs.sq(s)

    byc = collections.defaultdict(list)
    for p in psa:
        c = cs.N(p.get("c") or "")
        if c:
            toks = c.split(" ")
            byc[cs.sq(toks[-1])].append(p)
            if len(toks) > 1:
                byc[cs.sq(" ".join(toks))].append(p)
    for e in products:
        if e.get("category") != "psa":
            continue
        acc = quota_state(e)
        if not acc:
            stats["skip_no_price_psa"] += 1
            continue
        if not e["name"].startswith("PSA10"):
            stats["psa_non10"] += 1
            continue
        body = re.sub(r"^PSA10\s*", "", cs.N(e["name"]))
        sb = cs.sq(body)
        cands = []
        for c in code_cands(body):
            cands += byc.get(c, [])
        cands = list({p["id"]: p for p in cands}.values())
        cands = [p for p in cands if base_name(p["n"]) and base_name(p["n"]) in sb]
        if not cands:
            stats["held_psa"] += 1
            continue
        cands.sort(key=lambda p: (feed_cnt.get(p["id"], 0), 1 if len(cs.N(p.get("c") or "").split()) > 1 else 0,
                                  len(p["n"])), reverse=True)
        p = cands[0]
        if master.image_blocked(p["id"]):
            continue
        row = master.make_row(
            p["id"], shop=SHOP_EXPO, region="愛知", method="bring_in", price=int(e["price"]),
            condition="PSA" + cs.N(p.get("g") or "10"), source="kaitori-expo", url=EXPO_URL,
            terms=terms_psa + (ended_note if acc == "ended" else ""),
            observed=obs, checked_at=checked, posted=posted, unit="枚", acceptance=acc,
            src_key="kaitori-expo:" + str(e.get("id")), src_name=e["name"])
        if row:
            rows.append(row)
            stats["psa_stopped" if acc == "ended" else "psa"] += 1
    good, bad = cs.finalize_rows(master, rows)
    return {"ok": True, "rows": good, "stats": {"fetched": len(products), "rows": len(good), "rejected": len(bad),
                                                "updated": upd, "detail": dict(stats)}, "rejected": bad}


# --------------------------------------------------------------------------- トレカバンク
def collect_torecabank(master, now):
    checked = now.isoformat(timespec="seconds")
    obs = now.date().isoformat()
    html = http_get(BANK_URL).decode("utf-8", "replace")
    body = html.split('class="tab__body list list--text"', 1)[0]
    cards = re.findall(r'<li class="item[^"]*" data-id="(\d+)" data-max="(\d+)"[^>]*>(.*?)</li>', body, re.S)
    rows = []
    stats = collections.Counter()
    terms_box = "公式郵送買取表の取得時点の表示価格。店頭適用・残枠と受付は要確認。"
    terms_psa = "公式郵送買取表の取得時点の表示価格（PSA10）。受付・実査定は要確認。"
    for sku, maxq, c in cards:
        nm = re.search(r'<p class="name">(.*?)</p>', c, re.S)
        tg = re.search(r'<p class="tag">(.*?)</p>', c, re.S)
        pr = re.search(r'<p class="price">([\d,]+)<span>円</span></p>', c)
        if not (nm and tg and pr) or int(maxq) <= 0:
            continue
        n, tgv, price = text_of(nm.group(1)), text_of(tg.group(1)), int(pr.group(1).replace(",", ""))
        if price <= 0:
            continue
        if "未開封BOX" in tgv:
            p = master.find_box(n, "pokemon")
            if not p:
                m = re.search(r"『([^』]+)』", n)
                if m:
                    p = master.find_box(m.group(1), "pokemon")
            if not p and sku == "5645":
                p = master.by_id.get("product_4b00eca06337d065e8ac")
            if not p:
                stats["held_box"] += 1
                continue
            cond = "テープ付" if "テープ付き" in tgv else "シュリンク有"
            row = master.make_row(p["id"], shop=SHOP_BANK, region="東京", method="mail_in", price=price,
                                  condition=cond, source="torecabank", url=BANK_URL, terms=terms_box,
                                  observed=obs, checked_at=checked, unit="個",
                                  src_key="torecabank:" + sku, src_name=n)
            if row:
                rows.append(row)
                stats["box"] += 1
        elif tgv == "PSA10":
            p = master.find_graded(n, grade="10")
            if not p:
                stats["held_psa"] += 1
                continue
            row = master.make_row(p["id"], shop=SHOP_BANK, region="東京", method="mail_in", price=price,
                                  condition="PSA10", source="torecabank", url=BANK_URL, terms=terms_psa,
                                  observed=obs, checked_at=checked, unit="枚",
                                  src_key="torecabank:" + sku, src_name=n)
            if row:
                rows.append(row)
                stats["psa"] += 1
    good, bad = cs.finalize_rows(master, rows)
    return {"ok": True, "rows": good, "stats": {"fetched": len(cards), "rows": len(good), "rejected": len(bad),
                                                "detail": dict(stats)}, "rejected": bad}


# --------------------------------------------------------------------------- モバイル一番（海峡通信）
def match_mobile_box(master, name):
    n = cs.N(name)
    m = re.search(r"(?:box\s+)?([a-z]{1,3}\d{1,2}[a-z]?)\s*$", n.lower())
    if m:
        cn = master.boxcat.get(m.group(1).lower())
        if cn:
            p = master.find_box(cn, "pokemon")
            if p:
                return p
    base = re.sub(r"\s+[a-z]{1,3}\d{1,2}[a-z]?\s*$", "", n).strip()
    return master.find_box(base, "pokemon") or master.find_box(n, "pokemon")


def collect_mobile(master, now):
    checked = now.isoformat(timespec="seconds")
    html = http_get(MOBILE_URL).decode("utf-8", "replace")
    dates = set(re.findall(r"更新日:\s*(\d{4})年(\d{2})月(\d{2})日", html))
    if len(dates) != 1:
        raise ValueError("mobile-ichiban: 更新日が特定できません")
    y, mo, d = map(int, next(iter(dates)))
    stamp = datetime(y, mo, d, tzinfo=JST)
    markers = list(re.finditer(r'id="Img_(S\d+)"', html))
    rows = []
    stats = collections.Counter()
    terms = "公式共通価格表のシュリンク付き新品未開封BOX。名古屋大須店での適用・受付は要確認。"
    for i, mk in enumerate(markers):
        block = html[mk.end(): markers[i + 1].start() if i + 1 < len(markers) else len(html)]
        price = re.search(r'id="NewPrice_' + mk.group(1) + r'"[^>]*>\s*([0-9,]+)円\s*</label>', block)
        name = re.search(r'<label\b[^>]*title="([^"]+)"', block)
        if not price or not name or "シュリンク付き、新品未開封" not in block:
            stats["skip"] += 1
            continue
        pv = int(price.group(1).replace(",", ""))
        if pv <= 0:
            continue
        nm = H.unescape(name.group(1)).strip()
        p = match_mobile_box(master, nm)
        if not p:
            stats["held"] += 1
            continue
        row = master.make_row(p["id"], shop=SHOP_MOBILE, region="愛知", method="bring_in", price=pv,
                              condition="シュリンク有", source="mobile-ichiban", url=MOBILE_URL, terms=terms,
                              observed=stamp.date().isoformat(), checked_at=checked,
                              posted=stamp.isoformat(), unit="個", src_name=nm)
        if row:
            rows.append(row)
            stats["box"] += 1
    good, bad = cs.finalize_rows(master, rows)
    return {"ok": True, "rows": good, "stats": {"fetched": len(markers), "rows": len(good), "rejected": len(bad),
                                                "date": stamp.date().isoformat(), "detail": dict(stats)},
            "rejected": bad}


# --------------------------------------------------------------------------- 買取ホムラ
HOMURA_MAN_POKE = {
    "熱風のアリーナ": "product_549d66b14b177a15ee4f",
    "スペースジャグラー": "product_49af351ce2cffd6d9bb0",
    "30th CELEBRATION カードセット 9種セット ※\u2060輸送箱未開封": "product_798b1784e3e07304337e",
    "ロケット団の栄光 アタッシュケースセット ※\u2060輸送箱未開封": "product_58bcc6c668cbf177a5ac",
    "バトルパートナーズデッキビルドBOX": "product_37c709acc1addf04c7b6",
    "プレシャスコレクターボックス": "product_fcbd3dc263dcc3232a66",
}


def _parse_homura_html(html):
    m = re.search(r'<p class="khc-price-updated"><span>価格最終更新</span>\s*<time datetime="([^"]+)"', html)
    stamp = None
    if m:
        try:
            stamp = datetime.fromisoformat(m.group(1)).astimezone(JST)
        except Exception:  # noqa: BLE001
            stamp = None
    out = []
    seen = set()
    for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", html, re.S):
        mm = re.search(r'hmr-hublist__ttl">(.*?)</span></a>', tr, re.S)
        if not mm:
            continue
        name = H.unescape(re.sub(r"<[^>]+>", "", mm.group(1))).strip()
        cells = re.findall(r'<td class="hmr-hublist__num[^"]*" data-label="([^"]+)">(.*?)</td>', tr, re.S)
        prices = {}
        for lab, c in cells:
            pp = re.search(r"([\d,]+)円", c)
            prices[lab] = int(pp.group(1).replace(",", "")) if pp else None
        key = (name, tuple(sorted(prices.items())))
        if key in seen:
            continue
        seen.add(key)
        out.append((name, prices))
    return stamp, out


def _homura_ua_sq(x):
    x = cs.N(x or "")
    x = re.sub(r"【(?:初版|第2版|BOX)】", "", x)
    x = re.sub(r"[\(（](?:初版|第2版)[\)）]", "", x)
    x = re.sub(r"【[A-Z0-9]+】", "", x)
    x = x.replace("UNION ARENA", "")
    x = re.sub(r"^[A-Z0-9]{2,8}\s+(?=\S)", "", x.strip())
    return re.sub(r"[\s\u3000\-–—・「」『』（）()【】\[\]/／:：,、。!?！？〜~+]", "", x).lower()


def _homura_version(name):
    if "【初版】" in name:
        return "初版"
    if "【第2版】" in name:
        return "第2版"
    return ""


def _parse_homura_ua_column(html):
    """買取ホムラ公式コラム（全商品価格表）の UNION ARENA BOX 表（cat-200）を読む。

    戻り値 (stamp, box_items, carton_count)。box_items は {name, jan, price} の list。
    """
    m = re.search(r'<p class="khc-price-updated"><span>価格最終更新</span>\s*<time datetime="([^"]+)"', html)
    stamp = None
    if m:
        try:
            stamp = datetime.fromisoformat(m.group(1)).astimezone(JST)
        except Exception:  # noqa: BLE001
            stamp = None
    box_items = []
    i = html.find('id="cat-200"')
    if i >= 0:
        j = html.find("<h3", i + 10)
        seg = html[i:j if j > i else len(html)]
        for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", seg, re.S):
            tds = re.findall(r"<td[^>]*>(.*?)</td>", tr, re.S)
            if len(tds) < 3:
                continue
            name = H.unescape(re.sub(r"<[^>]+>", "", tds[0])).strip()
            jan = H.unescape(re.sub(r"<[^>]+>", "", tds[1])).strip()
            pm = re.search(r'data-price="(\d+)"', tds[2])
            if pm:
                price = int(pm.group(1))
            else:
                pp = re.search(r"([\d,]+)円", H.unescape(re.sub(r"<[^>]+>", "", tds[2])))
                price = int(pp.group(1).replace(",", "")) if pp else 0
            if name and price > 0:
                box_items.append({"name": name, "jan": jan, "price": price})
    carton_count = 0
    k = html.find('id="cat-205"')
    if k >= 0:
        l = html.find("<h3", k + 10)
        seg2 = html[k:l if l > k else len(html)]
        carton_count = sum(1 for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", seg2, re.S)
                           if len(re.findall(r"<td[^>]*>", tr)) >= 3)
    return stamp, box_items, carton_count


def _match_homura_ua_box(master, items, stats, held):
    """ホムラ UA BOX 46行を既存 market-data の UA BOX 商品へ突合（カートン除外・初版/第2版を区別）。"""
    boxes = [p for p in master.market_products if p.get("t") == "union_arena" and p.get("y") == "box"]
    bycode_count = collections.Counter()
    codes_by_name = {}
    for it in items:
        m = re.search(r"【([A-Z0-9]+)】\s*$", it["name"])
        if m:
            bycode_count[m.group(1)] += 1

    def pversion(p):
        n = p.get("n") or ""
        if "初版" in n:
            return "初版"
        if "第2版" in n:
            return "第2版"
        return ""

    out = []
    for it in items:
        name = it["name"]
        if not name.startswith("【BOX】"):
            stats["ua_box_skip_not_box"] += 1
            continue
        cm = re.search(r"【([A-Z0-9]+)】\s*$", name)
        code = cm.group(1) if cm else ""
        ver = _homura_version(name)
        core = _homura_ua_sq(name)
        cands = [p for p in boxes if code and str(p.get("c") or "").upper() == code]
        how = "code"
        if not cands:
            cands = [p for p in boxes if core and _homura_ua_sq(p.get("n")) == core]
            how = "name"
        if len(cands) > 1:
            vc = [p for p in cands if ver and pversion(p) == ver]
            if len(vc) == 1:
                cands = vc
            else:
                stats["ua_box_held_ambig_multi"] += 1
                held.append({"name": name, "reason": "multi_candidate", "code": code})
                continue
        if len(cands) == 1:
            p = cands[0]
            pv = pversion(p)
            if ver and pv and ver != pv:
                stats["ua_box_held_ver_mismatch"] += 1
                held.append({"name": name, "reason": "version_mismatch", "code": code, "product": p.get("n")})
                continue
            if not pv and bycode_count.get(code, 0) > 1:
                stats["ua_box_held_ambig_version"] += 1
                held.append({"name": name, "reason": "unmarked_product_multiple_versions", "code": code,
                             "product": p.get("n")})
                continue
            out.append((it, p, how))
            stats["ua_box_matched_" + how] += 1
        else:
            stats["ua_box_held_no_candidate"] += 1
            held.append({"name": name, "reason": "no_candidate", "code": code})
    return out


def collect_homura(master, now):
    checked = now.isoformat(timespec="seconds")
    rows = []
    stats = collections.Counter()
    infos = {}
    for title, url in (("pokemon", HOMURA_POKE_URL), ("one_piece", HOMURA_OP_URL)):
        html = http_get(url).decode("utf-8", "replace")
        stamp, items = _parse_homura_html(html)
        if not stamp:
            raise ValueError("homura: timestamp missing")
        obs = stamp.date().isoformat()
        posted = stamp.isoformat(timespec="seconds")
        if title == "pokemon":
            terms = ("買取ホムラ公式サイト「ポケカ買取表 未開封BOX」（価格最終更新 "
                     + stamp.strftime("%Y-%m-%d %H:%M") + " JST）の掲載価格。名古屋店（栄）·秋葉原·なんば·福岡の"
                     "共通表示。シュリンク有は減額なし。受付·在庫は店舗で要確認。")
        else:
            terms = ("買取ホムラ公式サイト「ワンピースBOX買取表」（価格最終更新 "
                     + stamp.strftime("%Y-%m-%d %H:%M") + " JST）の掲載価格。名古屋店（栄）·秋葉原·なんば·福岡の"
                     "共通表示。受付·在庫は店舗で要確認。")
        infos[title] = {"updated": posted, "items": len(items)}
        for name, prices in items:
            if name in ("30th CELEBRATION（シュリンク有りBOX）", "30th CELEBRATION（シュリンク無しBOX）"):
                continue
            pid = None
            if title == "pokemon":
                pid = HOMURA_MAN_POKE.get(name)
                if not pid:
                    p = master.find_box(name, "pokemon")
                    pid = p["id"] if p else None
                if not pid:
                    stats["held_pokemon"] += 1
                    continue
                # 2026-12-24: 【プロモセット】30th CELEBRATIONプロモ9種セット 等が通常 30th celebration BOX に
                # 誤マッチしないよう、商品名に無い別商品の目印語（プロモ/FUTURISTIC/パック等）があれば採用しない
                if cs.variant_blocked(master.by_id.get(pid), name):
                    stats["held_pokemon_mixin"] += 1
                    continue
                if prices.get("シュリンク有り"):
                    r = master.make_row(pid, shop=SHOP_HOMURA, region="愛知", method="bring_in",
                                        price=prices["シュリンク有り"], condition="シュリンク有",
                                        source="homura-official", url=url, terms=terms + " 表記: " + name,
                                        observed=obs, checked_at=checked, posted=posted, unit="個")
                    if r:
                        rows.append(r)
                        stats["box"] += 1
                if prices.get("シュリンク無し"):
                    r = master.make_row(pid, shop=SHOP_HOMURA, region="愛知", method="bring_in",
                                        price=prices["シュリンク無し"], condition="シュリンク無",
                                        source="homura-official", url=url, terms=terms + " 表記: " + name,
                                        observed=obs, checked_at=checked, posted=posted, unit="個")
                    if r:
                        rows.append(r)
                        stats["box"] += 1
                if prices.get("買取価格"):
                    if name in ("【スペシャルセット】コンゴウ団", "【スペシャルセット】シンジュ団"):
                        continue
                    r = master.make_row(pid, shop=SHOP_HOMURA, region="愛知", method="bring_in",
                                        price=prices["買取価格"], condition="未開封",
                                        source="homura-official", url=url, terms=terms + " 表記: " + name,
                                        observed=obs, checked_at=checked, posted=posted, unit="個")
                    if r:
                        rows.append(r)
                        stats["box"] += 1
            else:
                if name.startswith("プレミアムカードコレクション ONE PIECE DAY"):
                    if "26" in name:
                        pid = "product_e31b1ca44ea581577981"
                    else:
                        stats["held_one_piece"] += 1
                        continue
                    r = master.make_row(pid, shop=SHOP_HOMURA, region="愛知", method="bring_in",
                                        price=prices.get("買取価格") or 0, condition="未開封",
                                        source="homura-official", url=url, terms=terms + " 表記: " + name,
                                        observed=obs, checked_at=checked, posted=posted, unit="個")
                    if r and r["price"] > 0:
                        rows.append(r)
                        stats["box"] += 1
                    continue
                p = master.find_box(name, "one_piece")
                if not p or cs.variant_blocked(p, name):
                    stats["held_one_piece"] += 1
                    continue
                if prices.get("BOX"):
                    r = master.make_row(p["id"], shop=SHOP_HOMURA, region="愛知", method="bring_in",
                                        price=prices["BOX"], condition="未開封",
                                        source="homura-official", url=url, terms=terms + " 表記: " + name,
                                        observed=obs, checked_at=checked, posted=posted, unit="個")
                    if r:
                        rows.append(r)
                        stats["box"] += 1
    # ---- UNION ARENA BOX（公式コラム全商品価格表 cat-200。カートン13件は別扱い・除外）
    ua_held = []
    try:
        ua_html = http_get(HOMURA_UA_COLUMN_URL, timeout=45, limit=8_000_000).decode("utf-8", "replace")
        ua_stamp, ua_items, carton_n = _parse_homura_ua_column(ua_html)
        if not ua_stamp:
            raise ValueError("homura ua: timestamp missing")
        ua_obs = ua_stamp.date().isoformat()
        ua_posted = ua_stamp.isoformat(timespec="seconds")
        ua_terms = ("買取ホムラ公式コラム「トレカ買取価格表 全商品」（価格最終更新 " +
                    ua_stamp.strftime("%Y-%m-%d %H:%M") + " JST）の UNION ARENA BOX 欄の掲載価格。"
                    "名古屋店（栄）·秋葉原·なんば·福岡の共通表示。受付·在庫は店舗で要確認。")
        matched = _match_homura_ua_box(master, ua_items, stats, ua_held)
        ua_pairs = collections.Counter()
        for it, p, _how in matched:
            ua_pairs[(p["id"], "未開封")] += 1
        for it, p, _how in matched:
            r = master.make_row(p["id"], shop=SHOP_HOMURA, region="愛知", method="bring_in",
                                price=it["price"], condition="未開封",
                                source="homura-official", url=HOMURA_UA_COLUMN_URL,
                                terms=ua_terms + " 表記: " + it["name"],
                                observed=ua_obs, checked_at=checked, posted=ua_posted, unit="個")
            if r:
                rows.append(r)
                stats["ua_box_rows"] += 1
        infos["union_arena"] = {"updated": ua_posted, "items": len(ua_items), "carton_excluded": carton_n,
                                "matched": stats["ua_box_rows"], "held": len(ua_held)}
        if ua_held:
            stats["ua_box_held"] += len(ua_held)
    except Exception as e:  # noqa: BLE001
        infos["union_arena"] = {"error": str(e)[:200]}

    good, bad = cs.finalize_rows(master, rows)
    return {"ok": True, "rows": good, "stats": {"rows": len(good), "rejected": len(bad), "titles": infos,
                                                "detail": dict(stats)}, "rejected": bad}


# --------------------------------------------------------------------------- シンソク
def collect_shinsoku(master, now):
    checked = now.isoformat(timespec="seconds")
    obs = now.date().isoformat()
    posted = checked
    terms = ("シンソク公式郵送買取価格一覧（/api/items " + now.strftime("%Y-%m-%d %H:%M") +
             "取得・状態S・減額なし）の掲載価格。郵送買取・受付条件は公式で要確認。")

    def get_page(typ, page):
        q = (f"{SHINSOKU_API}?postal_only=true&sort=popular_desc&type={typ}&page={page}"
             "&limit=100&bulk=exclude")
        d = json.loads(http_get(q, timeout=40).decode("utf-8", "replace"))
        data = d.get("data") or {}
        return data.get("items") or [], bool(data.get("has_more"))

    items_by_type = {}
    for typ in ("BOX", "PSA", "UNOPENED_OTHER"):
        items, page = [], 0
        while page < 30:
            got, more = get_page(typ, page)
            items.extend(got)
            if not got or not more:
                break
            page += 1
        items_by_type[typ] = items
    api = []
    seen_id = set()
    for lst in items_by_type.values():
        for i in lst:
            if i.get("id") in seen_id:
                continue
            seen_id.add(i.get("id"))
            api.append(i)

    boxes = master.box_products

    def sk_clean(n):
        n = cs.N(n)
        n = re.sub(r"^.*?[「『]([^」』]+)[」』]", r"\1", n)
        n = re.sub(r"[（(][^）)]*[）)]", "", n)
        n = re.sub(r"BOX|ボックス|未開封|《.*?》|\+1エクスパンションパック付き|拡張パック|強化拡張パック|"
                   r"ハイクラスパック|コンセプトパック|ムービースペシャルパック|プレミアム", "", n, flags=re.I)
        return cs.sq(n)

    SK_AMB_OK = {
        "強化拡張パック「熱風のアリーナ」（SV9a）BOX": "product_549d66b14b177a15ee4f",
        "拡張パック「スペースジャグラー」（S10P）BOX": "product_49af351ce2cffd6d9bb0",
        "拡張パック「ミラクルツイン」（SM11）BOX": "product_3d264cadd6e764c14e35",
    }
    SK_UNOPENED = {
        "30th CELEBRATION プレミアムデッキセット エーフィ・ブラッキー（MF）未開封": "product_14542eb0333ebe9412bb",
        "30th CELEBRATION FUTURISTIC BOX（M-P）未開封": "product_fb7d42f380680a8980e8",
        "スペシャルBOX ポケモンセンターヒロシマ（SV-P）未開封": "product_b35bd5be4784a6d3c62c",
        "スペシャルBOX ポケモンセンターフクオカ（SV-P）未開封": "product_44c9084231a5f4ba0c10",
        "スペシャルBOX ポケモンセンタートウホク（SV-P）未開封": "product_34722647dac94f247817",
        "30th CELEBRATION カードセット 9種セット(段ボール未開封)": "product_798b1784e3e07304337e",
        "ONE PIECE HEROINES PRECIOUS BOX\u3000（未開封）": "product_16ebdf72583f202d8148",
        "プレシャスコレクターボックス": "product_fcbd3dc263dcc3232a66",
        "25th ANNIVERSARY GOLDEN BOX（S8a-G）未開封": "product_1aa0c0253b60ffe2721a",
        "ロケット団の栄光 アタッシュケースセット（未開封）": "product_58bcc6c668cbf177a5ac",
        "スペシャルデッキセットex フシギバナ・リザードン・カメックス（SVG）未開封": "product_7dcf7a50569149610d16",
    }
    rows = []
    stats = collections.Counter()
    for i in api:
        if i.get("type") == "BOX" and i.get("postal_purchase_price_s"):
            t = SHIN_T.get(i.get("brand"))
            if not t:
                continue
            if any(k in i["name"] for k in ("デラックス", "CHAOS ORIGINS", "QUARTER CENTURY CHRONICLE")):
                stats["skip_amb"] += 1
                continue
            pid = SK_AMB_OK.get(i["name"])
            if not pid:
                key = sk_clean(i["name"])
                cand = [p for p in boxes if p.get("t") == t and sk_clean(p["n"]) == key]
                if len(cand) == 1:
                    pid = cand[0]["id"]
            if not pid and t == "one_piece":
                mm = re.match(r"^([A-Za-z]{2,3})\s?[\-]?\s?(\d{2})", cs.N(i["name"]))
                if mm:
                    code = f"{mm.group(1).upper()}-{mm.group(2)}"
                    cand = [p for p in boxes if p.get("t") == "one_piece" and (p.get("c") or "") == code]
                    if len(cand) == 1:
                        pid = cand[0]["id"]
            if not pid or pid not in master.by_id:
                stats["held_box"] += 1
                continue
            if master.image_blocked(pid):
                stats["skip_corp_blocked"] += 1
                continue
            cond = "シュリンク有" if t == "pokemon" else "未開封"
            row = master.make_row(pid, shop=SHOP_SHIN, region="未確認", method="mail_in",
                                  price=int(i["postal_purchase_price_s"]), condition=cond,
                                  source="shinsoku", url=SHINSOKU_URL,
                                  terms=terms + " 掲載名: " + i["name"], observed=obs, checked_at=checked,
                                  posted=posted, unit="個")
            if row:
                rows.append(row)
                stats["box"] += 1
        elif i.get("type") == "UNOPENED_OTHER" and i.get("postal_purchase_price_s"):
            pid = SK_UNOPENED.get(i["name"])
            if pid and pid in master.by_id and not master.image_blocked(pid):
                row = master.make_row(pid, shop=SHOP_SHIN, region="未確認", method="mail_in",
                                      price=int(i["postal_purchase_price_s"]), condition="未開封",
                                      source="shinsoku", url=SHINSOKU_URL,
                                      terms=terms + " 掲載名: " + i["name"], observed=obs, checked_at=checked,
                                      posted=posted, unit="個")
                if row:
                    rows.append(row)
                    stats["unopened_other"] += 1
    # PSA
    psa = [p for p in master.market_products if p.get("y") == "psa"]
    psa_by = collections.defaultdict(list)
    for p in psa:
        psa_by[(p.get("t"), cs.sq(p["n"]), cs.sq(p.get("c")), cs.sq(p.get("r") or ""))].append(p)
    psa_rows = []
    psa_dup_ids = set()
    seen_ids = collections.Counter()
    for i in api:
        if i.get("type") != "PSA" or not i.get("postal_purchase_price_s"):
            continue
        t = SHIN_T.get(i.get("brand"))
        if not t:
            continue
        nm = cs.sq(i.get("name"))
        mn = cs.sq(i.get("modelno") or "")
        rar = cs.sq(i.get("rarity") or "")
        if not mn:
            continue
        cand = psa_by.get((t, nm, mn, rar), [])
        if len(cand) != 1:
            c2 = [p for p in psa if p.get("t") == t and cs.sq(p["n"]) == nm and cs.sq(p.get("c")) == mn]
            if len(c2) == 1:
                cand = c2
            else:
                cand = []
        if len(cand) == 1 and cand[0].get("c"):
            p = cand[0]
            row = master.make_row(p["id"], shop=SHOP_SHIN, region="未確認", method="mail_in",
                                  price=int(i["postal_purchase_price_s"]), condition="PSA10",
                                  source="shinsoku", url=SHINSOKU_URL,
                                  terms=terms + " 掲載名: " + i["name"] + "（型番 " + str(i.get("modelno")) + " / " +
                                        str(i.get("rarity")) + "）",
                                  observed=obs, checked_at=checked, posted=posted, unit="枚")
            if row:
                psa_rows.append(row)
                seen_ids[p["id"]] += 1
    for row in psa_rows:
        if seen_ids[row["product"]] > 1:
            stats["psa_dup_skipped"] += 1
            continue
        rows.append(row)
        stats["psa"] += 1
    good, bad = cs.finalize_rows(master, rows)
    return {"ok": True, "rows": good, "stats": {"fetched": len(api), "rows": len(good), "rejected": len(bad),
                                                "detail": dict(stats)}, "rejected": bad}


# --------------------------------------------------------------------------- AMTAF（BOX）
def collect_amtaf_box(master, now, state_dir, max_cache_hours=6.0):
    import amtaf
    checked = now.isoformat(timespec="seconds")
    cache_file = Path(state_dir) / "amtaf_cache.json" if state_dir else None
    cache_rows = None
    cache_note = "none"
    cache_age_h = None
    if cache_file and cache_file.exists():
        try:
            c = json.loads(cache_file.read_text(encoding="utf-8"))
            fa = datetime.fromisoformat(c.get("fetchedAt", ""))
            if fa.tzinfo is None:
                fa = fa.replace(tzinfo=JST)
            cache_age_h = (now - fa).total_seconds() / 3600.0
            if 0 <= cache_age_h <= max_cache_hours and c.get("slugs"):
                cache_rows = c["slugs"]
                cache_note = "used"
        except Exception:  # noqa: BLE001
            cache_rows = None
    rows = []
    stats = collections.Counter()
    slug_info = {}
    for slug, title in amtaf.AMTAF_SLUGS.items():
        if cache_rows and slug in cache_rows:
            d = cache_rows[slug]
            got = {"rows": d.get("rows") or [], "updated": d.get("updated", ""), "cached": True}
        else:
            try:
                got = amtaf.crawl_light(slug)
            except Exception as e:  # noqa: BLE001
                slug_info[slug] = {"error": str(e)[:150]}
                continue
        upd = got.get("updated") or ""
        obs, posted = amtaf.parse_updated(upd)
        if not obs:
            slug_info[slug] = {"error": "updated missing", "updated": upd}
            continue
        terms = ("AMTAF公式サイト買取価格検索（最終更新" + upd + "・大阪日本橋店基準）の掲載価格。"
                 "状態・在庫で変動、数量限定は予定数終了次第変更。店頭適用・受付は公式/Xで要確認。")
        matched, st = amtaf.match_boxes(master, title, got["rows"])
        for p, r, cond in matched:
            if master.image_blocked(p["id"]):
                stats["skip_corp_blocked"] += 1
                continue
            row = master.make_row(p["id"], shop=SHOP_AMTAF, region="大阪", method="bring_in",
                                  price=int(r["price"]), condition=cond, source="amtaf-official",
                                  url=f"{amtaf.AMTAF_BASE}{slug}/", terms=terms, observed=obs, checked_at=checked,
                                  posted=posted, unit="個", src_key="amtaf-official:" + slug,
                                  src_name=r["name"])
            if row:
                rows.append(row)
        slug_info[slug] = {"fetched": len(got["rows"]), "updated": upd, "cached": got.get("cached", False),
                           "matched": len(matched), "detail": dict(st)}
        stats.update(st)
    good, bad = cs.finalize_rows(master, rows)
    return {"ok": True, "rows": good,
            "stats": {"rows": len(good), "rejected": len(bad), "cache": cache_note,
                      "cache_age_h": round(cache_age_h, 2) if cache_age_h is not None else None,
                      "slugs": slug_info, "detail": dict(stats)}, "rejected": bad}


# --------------------------------------------------------------------------- main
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
    ap = argparse.ArgumentParser(description="CARD MARKET Mac patrol ① BOX・PSA (公式Web)")
    ap.add_argument("--dry-run", action="store_true", help="取得と突合のみ。git操作・本番書き換えなし")
    ap.add_argument("--repo", default=str(cs.DEFAULT_REPO))
    ap.add_argument("--state", default=str(cs.DEFAULT_STATE))
    ap.add_argument("--now", default="")
    ap.add_argument("--out", default="", help="--dry-run 時のプレビューJSON出力先")
    ap.add_argument("--skip", default="", help="カンマ区切りで除外する取得元 (expo,torecabank,amtaf,mobile,homura,shinsoku,runto,otachu,rudeya)")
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
        ("expo", lambda: collect_expo(master, now)),
        ("torecabank", lambda: collect_torecabank(master, now)),
        ("amtaf", lambda: collect_amtaf_box(master, now, state_dir)),
        ("mobile", lambda: collect_mobile(master, now)),
        ("homura", lambda: collect_homura(master, now)),
        ("shinsoku", lambda: collect_shinsoku(master, now)),
        ("runto", lambda: ex.collect_runto(master, now)),
        ("otachu", lambda: ex.collect_otachu_box(master, now)),
        ("rudeya", lambda: ex.collect_rudeya(master, now)),
    ]
    results = {}
    all_rows = []
    succeeded = []
    source_of = {"expo": "kaitori-expo", "torecabank": "torecabank", "amtaf": "amtaf-official",
                 "mobile": "mobile-ichiban", "homura": "homura-official", "shinsoku": "shinsoku",
                 "runto": "runto-official", "otachu": "otachu-akiba", "rudeya": "kaitori-rudeya"}
    for key, fn in tasks:
        if key in skip:
            results[key] = {"ok": False, "skipped": True}
            continue
        t0 = time.time()
        try:
            res = fn()
            res["sec"] = round(time.time() - t0, 1)
            results[key] = res
            all_rows.extend(res["rows"])
            succeeded.append(source_of[key])
        except Exception as e:  # noqa: BLE001  1店失敗しても他店・他ジョブへ影響させない
            results[key] = {"ok": False, "error": str(e)[:250], "sec": round(time.time() - t0, 1)}

    if not succeeded:
        print(json.dumps({"ok": False, "job": "box", "error": "all sources failed", "results": results},
                         ensure_ascii=False))
        sys.exit(1)

    # 担当ソースのうち「今回成功したもの」だけ置き換える（失敗ソースの既存行は残す）
    replace_sources = set(succeeded)

    def owned(r):
        src = r.get("officialSource")
        if src not in replace_sources:
            return False
        if src == "amtaf-official":
            return r.get("type") == "box"
        return owned_box_row(r)

    rows_dedup = list({(r["product"], r["shop"], r.get("condition")): r for r in all_rows}.values())

    def mutate(f, n):
        purged_amtaf = _purge_amtaf_official(f)
        st = cs.replace_rows(f, rows_dedup, owned)
        st["purged_amtaf_official"] = purged_amtaf
        st["by_source"] = dict(collections.Counter(r["officialSource"] for r in rows_dedup))
        st["by_type"] = dict(collections.Counter(r["type"] for r in rows_dedup))
        return st

    src_summary = {k: ({kk: vv for kk, vv in v.items() if kk in ("ok", "error", "sec")} |
                       (v.get("stats", {}) if isinstance(v.get("stats"), dict) else {})) for k, v in results.items()}
    meta = {
        "job": "box", "slot": "auto", "rows": len(rows_dedup),
        "sources": {k: {"ok": bool(v.get("ok")), "rows": (v.get("stats") or {}).get("rows", 0),
                        "error": v.get("error", ""), "sec": v.get("sec")}
                    for k, v in results.items()},
        "succeeded": succeeded,
    }
    labels = ["Mac自動巡回① BOX・PSA(" + checked[:16].replace("T", " ") + " JST)"]
    out = cs.publish("box", mutate, repo=args.repo, dry_run=args.dry_run, now=now, meta=meta,
                     source_labels=labels, state_dir=state_dir, master=master,
                     out=(args.out or None))
    out["sources"] = src_summary
    out["rejected"] = {k: (v.get("rejected") or [])[:25] for k, v in results.items() if v.get("rejected")}
    (state_dir / "last_box.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(out, ensure_ascii=False))
    if not out.get("ok"):
        sys.exit(2)


if __name__ == "__main__":
    main()
