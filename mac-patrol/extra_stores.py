#!/usr/bin/env python3
"""郵送・東京 Web 3店の取得 — CARD MARKET Mac patrol（①BOX/②シングル 追加分）

  * ラントゥ買取           公式 WooCommerce Store API（BOX・パック・カートン区分）
  * おたちゅう秋葉原5号店  公式買取価格表（ポケカ/ワンピ singles・PSA10・BOX）
  * 買取ルデヤ             公式買取価格表（ポケカ/ワンピ/DB/遊戯王 BOX）

方針:
  - 商品名・型番・レアリティ・状態が確実に一致した行だけ採用する。
    条件が分かれたり候補が複数で絞れない場合は推測せず held としてスキップ。
  - 標準ライブラリのみ（urllib / re / html）。
"""
from __future__ import annotations

import collections
import gzip
import html as H
import json
import re
import time
import unicodedata
import urllib.parse
import urllib.request
from datetime import datetime
from pathlib import Path

import common_sync as cs

JST = cs.JST
UA = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")
HDR = {"User-Agent": UA, "Accept-Language": "ja-JP,ja;q=0.9", "Accept-Encoding": "gzip"}
TIMEOUT = 60

SHOP_RUNTO = "ラントゥ買取"
SHOP_OTACHU = "おたちゅう秋葉原5号店"
SHOP_RUDEYA = "買取ルデヤ"
SHOP_CARDRUSH = "カードラッシュ"
SHOP_BIGWEB = "BIGWEB"
REGION_TOKYO = "東京"
REGION_UNKNOWN = "未確認"

RUNTO_API = "https://runto666.com/wp-json/wc/store/v1/products"
RUNTO_URL = "https://runto666.com/"
OTACHU_BASE = "https://otachu-akiba.com/1gocard/buying_price/"
RUDEYA_BASE = "https://kaitori-rudeya.com/category/detail/"
# カードラッシュ（ラッシュメディア）公式買取価格一覧（Next.js JSON）。店舗メタは market-data.js の
# "カードラッシュ"（region 未確認）に合わせて重複店舗名を作らない。
CARDRUSH_BASE = "https://cardrush.media/"
CARDRUSH_LIMIT = 1000
CARDRUSH_MAX_PAGES = 30
# BIGWEB 公式通販 買取API（ONE PIECEカードゲーム game_id=177・遊戯王 game_id=9 は買取1行のみで対象外）。
# 店舗メタは market-data.js の "BIGWEB"（region 未確認）に合わせる。
BIGWEB_API = "https://api.bigweb.co.jp/products?game_id=177&is_purchase=1"
BIGWEB_URL = "https://www.bigweb.co.jp/ja/purchase/onepiece"

# --------------------------------------------------------------------------- http
def http_get(url, *, retries=2, timeout=TIMEOUT, limit=40_000_000, headers=None):
    """(body_bytes, headers dict) を返す。失敗時は例外。"""
    last = None
    for i in range(retries + 1):
        try:
            hh = dict(HDR)
            if headers:
                hh.update(headers)
            req = urllib.request.Request(url, headers=hh)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                raw = r.read(limit + 1)
                enc = r.headers.get("Content-Encoding", "")
                resp_headers = {k.lower(): v for k, v in r.headers.items()}
            if len(raw) > limit:
                raise ValueError("response too large")
            if enc == "gzip" or raw[:2] == b"\x1f\x8b":
                raw = gzip.decompress(raw)
            return raw, resp_headers
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(1.0 * (i + 1))
    raise last


# --------------------------------------------------------------------------- text / matching
STOP_WORDS = [
    "ポケモンカードゲーム", "ポケモンカード", "onepieceカードゲーム", "onepiece cardgame",
    "one pieceカードゲーム", "one piece cardgame", "one piece", "onepiece", "カードゲーム",
    "遊戯王ocgデュエルモンスターズ", "遊戯王ocg", "遊戯王", "ocg", "デュエルモンスターズ",
    "ドラゴンボールスーパーカードゲーム", "ドラゴンボールスーパーダイバーズ", "フュージョンワールド",
    "アドバンスパック", "アシストパック付き", "基本拡張パック",
    "s&v", "s&s", "スカーレット&バイオレット", "スカーレット＆バイオレット",
    "ソード&シールド", "ソード＆シールド",
    "拡張パック", "強化拡張パック", "ハイクラスパック", "ブースターパック",
    "エクストラブースター", "プレミアムブースター", "box", "ボックス", "card",
]
_CODE_TOKEN = re.compile(
    r"^(?:op|eb|prb|st|fb|sb|sv\d+[a-z]*|[ms]\d+[a-z]?|ua\d*bt)[\-_]?\d*[a-z_]*$", re.I)


def _tokens(s):
    s = unicodedata.normalize("NFKC", str(s or "")).lower()

    def _br(m):
        inner = m.group(1).strip()
        if re.fullmatch(r"[a-z0-9_.\-]+", inner.lower()):
            return " "
        return " " + inner + " "

    s = re.sub(r"[\[【]([^\]】]*)[\]】]", _br, s)
    s = re.sub(r"[（(]([^）)]*)[）)]", r" \1 ", s)
    s = re.sub(r"[「」『』]", " ", s)

    words = []
    for w in s.split():
        if _CODE_TOKEN.match(w):
            continue
        words.append(w)
    s = " ".join(words)
    for w in sorted(STOP_WORDS, key=len, reverse=True):
        s = s.replace(w, " ")
    s = re.sub(r"(?<=[a-z])(?=\d)", " ", s)
    s = re.sub(r"(?<=\d)(?=[a-z])", " ", s)
    s = re.sub(r"[&/／・\-–—,、]", " ", s)
    return [x for x in s.split() if x]


def _sealed_index(master):
    """(title, トークン集合) と (title, 連結文字列) の2索引（masterにキャッシュ）。"""
    idx = getattr(master, "_extra_sealed_idx", None)
    if idx is not None:
        return idx
    k1 = collections.defaultdict(list)
    k2 = collections.defaultdict(list)
    for p in master.market_products:
        if p.get("y") not in ("box", "pack") or not p.get("t"):
            continue
        t = _tokens(p.get("n") or "")
        if not t:
            continue
        k1[(p["t"], tuple(sorted(set(t))))].append(p)
        k2[(p["t"], "".join(t))].append(p)
    idx = {"k1": k1, "k2": k2}
    master._extra_sealed_idx = idx
    return idx


def _resolve_ranked(master, cands):
    """候補が複数なら既存フィード採用実績で一意に絞る。絞れなければ None。"""
    cands = list({p["id"]: p for p in cands}.values())
    if not cands:
        return None
    if len(cands) == 1:
        return cands[0]
    mx = max(master.feed_counts.get(p["id"], 0) for p in cands)
    top = [p for p in cands if master.feed_counts.get(p["id"], 0) == mx]
    if mx > 0 and len(top) == 1:
        return top[0]
    return None


_TITLE_ALIAS = {
    ("one_piece", "romance dawn"): "ロマンスドーン",
}
_JAN_BOX_MAP = {
    "4521329462448": "product_4b00eca06337d065e8ac",  # ハドウシーカー
    "4521329462233": "product_b05079f0c583ae88ec81",  # ストームエメラルダ
    "4521329431932": "product_2a54c7f20649624568b8",  # MEGAドリームex
    "4521329346038": "product_2c33f2afc91d09a4b033",  # ポケモンカード151
    "4521329361239": "product_4d36cbdb592d87334310",  # クリムゾンヘイズ
    "4521329346182": "product_ac7e72621ef782a45959",  # クレイバースト
}


def match_sealed(master, title, name, kinds=("box",), extra=""):
    """箱・パック商品を名前トークン一致で一意に引く。戻り値は (product or None, why)。"""
    text = (cs.N(name) + (" " + cs.N(extra) if extra else "")).strip()
    if not text:
        return None, "empty"
    low = text.lower()
    for (t, alias), target in _TITLE_ALIAS.items():
        if t == title and alias in low:
            return match_sealed(master, title, target, kinds=kinds)
    toks = _tokens(text)
    if not toks:
        return None, "empty"
    idx = _sealed_index(master)

    def lookup(ts):
        out = {}
        if not ts:
            return []
        for p in idx["k1"].get((title, tuple(sorted(set(ts)))), []):
            out[p["id"]] = p
        for p in idx["k2"].get((title, "".join(ts)), []):
            out[p["id"]] = p
        return [p for p in out.values() if p.get("y") in kinds]

    out = lookup(toks)
    if not out and "mega" in toks:
        out = lookup([x for x in toks if x != "mega"])
    if not out:
        return None, "no_match"
    if len(out) == 1:
        return out[0], "unique"
    if "mega" in toks and all(t != "mega" for t in toks):
        pass
    if "mega" in toks and len(out) > 1:
        mm = [p for p in out if "mega" in cs.N(p["n"]).lower()]
        if len(mm) == 1:
            return mm[0], "unique_mega"
    pick = _resolve_ranked(master, out)
    if pick:
        return pick, "ranked"
    return None, "ambig"


def _make_row(master, pid, **kw):
    return master.make_row(pid, **kw)


# --------------------------------------------------------------------------- ラントゥ（Runto）
_RUNTO_CAT = {"ポケモンカード": "pokemon", "ONE PIECE": "one_piece",
              "遊戯王": "yu_gi_oh", "ドラゴンボール": "dragon_ball"}
_RUNTO_COND_MAP = {
    "シュリンク有": "シュリンク有",
    "シュリンク無": "シュリンク無",
    "旧・シュリンク有": "シュリンク有",
    "新:ペリペリ・シュリンク有": "シュリンク有",
    "新:ペリペリ・シュリンク無": "シュリンク無",
}


def _runto_title(p):
    for c in p.get("categories") or []:
        n = H.unescape(c.get("name") or "")
        if n in _RUNTO_CAT:
            return _RUNTO_CAT[n]
    nm = H.unescape(p.get("name") or "")
    if "UNION ARENA" in nm.upper():
        return "union_arena"
    return None


def _price_of(p):
    try:
        return int(str((p.get("prices") or {}).get("price") or "0").strip())
    except Exception:  # noqa: BLE001
        return 0


def _parse_last_modified(headers):
    lm = (headers or {}).get("last-modified", "").strip()
    if not lm:
        return None
    try:
        if lm.isdigit():
            return datetime.fromtimestamp(int(lm), tz=JST).replace(microsecond=0)
        from email.utils import parsedate_to_datetime
        dt = parsedate_to_datetime(lm)
        if dt.tzinfo is None:
            return None
        return dt.astimezone(JST).replace(microsecond=0)
    except Exception:  # noqa: BLE001
        return None


def _fetch_runto_pages(kind):
    out = []
    last_mod = None
    for page in range(1, 11):
        if kind == "variation":
            url = f"{RUNTO_API}?type=variation&per_page=100&page={page}"
        else:
            url = f"{RUNTO_API}?per_page=100&page={page}"
        raw, hdr = http_get(url, timeout=45)
        arr = json.loads(raw.decode("utf-8", "replace"))
        if not isinstance(arr, list) or not arr:
            break
        out.extend(arr)
        if last_mod is None and kind == "product":
            last_mod = _parse_last_modified(hdr)
        if len(arr) < 100:
            break
    return out, last_mod


def collect_runto(master, now):
    checked = now.isoformat(timespec="seconds")
    products, last_mod = _fetch_runto_pages("product")
    variations, _ = _fetch_runto_pages("variation")
    obs_dt = last_mod or now
    obs = obs_dt.date().isoformat()
    posted = obs_dt.isoformat(timespec="seconds")
    base_terms = ("ラントゥ公式オンライン買取ストア（WooCommerce Store API "
                  + now.strftime("%Y-%m-%d %H:%M")
                  + " 取得）の出品価格。店頭・郵送の適用、在庫・事前予約の状況は公式で要確認。")

    by_parent = collections.defaultdict(list)
    for v in variations:
        if isinstance(v, dict) and v.get("parent"):
            by_parent[v["parent"]].append(v)

    rows = []
    stats = collections.Counter()
    for p in products:
        if not isinstance(p, dict):
            continue
        title = _runto_title(p)
        if not title:
            stats["skip_nocategory"] += 1
            continue
        name = H.unescape(p.get("name") or "").strip()
        ptype = p.get("type")
        if ptype == "variable":
            vs = by_parent.get(p.get("id")) or []
            if not vs:
                stats["skip_var_no_children"] += 1
                continue
            for v in vs:
                if v.get("is_in_stock") is False:
                    stats["skip_out_of_stock"] += 1
                    continue
                price = _price_of(v)
                if price <= 0:
                    stats["skip_price0"] += 1
                    continue
                var = v.get("variation") or ""
                attr, _, val = var.partition(": ")
                val = val.strip()
                extra = ""
                if val in _RUNTO_COND_MAP:
                    cond = _RUNTO_COND_MAP[val]
                    kinds = ("box",)
                elif val == "パック":
                    cond, kinds, extra = "バラパック", ("pack",), "パック"
                elif val == "カートン":
                    stats["skip_carton"] += 1
                    continue
                elif "ペリペリ" in val or "ぺりぺり" in val:
                    stats["skip_periperi"] += 1
                    continue
                elif attr == "デッキ" and val == "BOX":
                    cond, kinds = "未開封", ("box",)
                elif attr == "Box" and val in ("ロングパック", "ショートパック"):
                    cond, kinds, extra = "バラパック", ("pack",), val
                elif attr == "pa_３" or val in ("2セット", "3"):
                    stats["skip_bundle"] += 1
                    continue
                else:
                    stats["skip_variation_other"] += 1
                    continue
                cand, why = match_sealed(master, title, name, kinds=kinds, extra=extra)
                if not cand:
                    stats["held_variation_" + why] += 1
                    continue
                row = _make_row(
                    master, cand["id"], shop=SHOP_RUNTO, region=REGION_TOKYO, method="mail_in",
                    price=price, condition=cond, source="runto-official", url=RUNTO_URL,
                    terms=base_terms + " 条件表記: " + var.strip(),
                    observed=obs, checked_at=checked, posted=posted, unit="個",
                    src_key="runto-official:" + str(v.get("id")),
                    src_name=name + (" / " + var.strip() if var else ""))
                if row:
                    rows.append(row)
                    stats["box_variation" if kinds == ("box",) else "pack_variation"] += 1
        elif ptype == "simple":
            if p.get("is_in_stock") is False:
                stats["skip_out_of_stock"] += 1
                continue
            price = _price_of(p)
            if price <= 0:
                stats["skip_price0"] += 1
                continue
            cand, why = match_sealed(master, title, name, kinds=("box",))
            if not cand:
                stats["held_simple_" + why] += 1
                continue
            cond = "シュリンク有" if title == "pokemon" else "未開封"
            row = _make_row(
                master, cand["id"], shop=SHOP_RUNTO, region=REGION_TOKYO, method="mail_in",
                price=price, condition=cond, source="runto-official", url=RUNTO_URL,
                terms=base_terms + " 条件表記: 表示は新品・未開封の買取価格。",
                observed=obs, checked_at=checked, posted=posted, unit="個",
                src_key="runto-official:" + str(p.get("id")), src_name=name)
            if row:
                rows.append(row)
                stats["box_simple"] += 1
        else:
            stats["skip_other_type"] += 1

    # 同じ商品×条件で価格が割れたら推測せず両方保留（旧/新シュリンク等）
    prices_by_key = collections.defaultdict(set)
    for r in rows:
        prices_by_key[(r["product"], r["condition"])].add(r["price"])
    conflicts = {k for k, v in prices_by_key.items() if len(v) > 1}
    if conflicts:
        stats["conflict_dropped"] = sum(1 for r in rows if (r["product"], r["condition"]) in conflicts)
        rows = [r for r in rows if (r["product"], r["condition"]) not in conflicts]

    good, bad = cs.finalize_rows(master, rows)
    return {"ok": True, "rows": good,
            "stats": {"fetched_products": len(products), "fetched_variations": len(variations),
                      "rows": len(good), "rejected": len(bad), "observed": obs,
                      "detail": dict(stats)}, "rejected": bad}


# --------------------------------------------------------------------------- おたちゅう
def _plain(x):
    x = re.sub(r"<br\s*/?>", " ", x or "", flags=re.I)
    x = re.sub(r"<[^>]+>", "", x)
    return re.sub(r"\s+", " ", H.unescape(x)).strip()


def _split_small(cell_html):
    m = re.search(r"<small[^>]*>(.*?)</small>", cell_html or "", re.S)
    small = _plain(m.group(1)) if m else ""
    name = _plain(re.sub(r"<small[^>]*>.*?</small>", "", cell_html or "", flags=re.S))
    return name, small


def _iter_tables(html):
    for tm in re.finditer(r"<table[^>]*>", html):
        end = html.find("</table>", tm.start())
        if end < 0:
            continue
        tbl = html[tm.start():end]
        trs = re.findall(r"<tr[^>]*>(.*?)</tr>", tbl, re.S)
        if not trs:
            continue
        hdr = [_plain(x) for x in re.findall(r"<th[^>]*>(.*?)</th>", trs[0], re.S)]
        rows = []
        for tr in trs[1:]:
            tds = re.findall(r"<td[^>]*>(.*?)</td>", tr, re.S)
            if tds:
                rows.append(tds)
        yield hdr, rows


_OTACHU_HEAD_RE = re.compile(r"<h[1-4][^>]*>(.*?)</h[1-4]>", re.S)


def _iter_tables_with_section(html):
    """_iter_tables と同じ走査で、直前の見出しの区分（COMIPA/SP/None）も返す。"""
    heads = []
    for hm in _OTACHU_HEAD_RE.finditer(html):
        text = _plain(hm.group(1))
        if not text or len(text) > 60:
            continue
        if "コミパラ" in text:
            kind = "COMIPA"
        elif re.search(r"SP\s*[（(]", text) or "スペシャル" in text:
            kind = "SP"
        else:
            kind = None
        heads.append((hm.start(), kind))
    hi = 0
    cur = None
    for tm in re.finditer(r"<table[^>]*>", html):
        while hi < len(heads) and heads[hi][0] < tm.start():
            cur = heads[hi][1]
            hi += 1
        end = html.find("</table>", tm.start())
        if end < 0:
            continue
        tbl = html[tm.start():end]
        trs = re.findall(r"<tr[^>]*>(.*?)</tr>", tbl, re.S)
        if not trs:
            continue
        hdr = [_plain(x) for x in re.findall(r"<th[^>]*>(.*?)</th>", trs[0], re.S)]
        rows = []
        for tr in trs[1:]:
            tds = re.findall(r"<td[^>]*>(.*?)</td>", tr, re.S)
            if tds:
                rows.append(tds)
        yield hdr, rows, cur


def _parse_price_cell(cell_html):
    t = _plain(cell_html).replace(",", "")
    m = re.search(r"[¥￥]\s*(\d+)", t)
    return int(m.group(1)) if m else 0


def _md_to_dt(md, now):
    m = re.fullmatch(r"(\d{1,2})/(\d{1,2})", (md or "").strip())
    if not m:
        return None
    mo, d = int(m.group(1)), int(m.group(2))
    y = now.year
    try:
        dt = datetime(y, mo, d, tzinfo=JST)
    except ValueError:
        return None
    if dt.date() > now.date():
        try:
            dt = dt.replace(year=y - 1)
        except ValueError:
            return None
    return dt


# おたちゅう ワンピースのレアリティ表記 → 版区分（通常/パラレル/SP/コミパラ）
_OP_PAR_SUFFIX_RAR = re.compile(r"^(?:UC|C|R|SR|SEC|L)P$")
_OP_PAR_PREFIX_RAR = re.compile(r"^P-(?:UC|C|R|SR|SEC|L)$")
_OP_PAR_HYPHEN_RAR = re.compile(r"^(?:UC|C|R|SR|SEC|L)-P$")
_OP_NORM_RAR = re.compile(r"^(?:UC|C|R|SR|SEC|L|TR)$")


def _op_rar_class_otachu(rar, section=None):
    """おたちゅうのレアリティ表記・見出し区分 → 版区分（NORM/PAR/SP/COMIPA）。判別不能は None。"""
    x = cs.N(rar or "").upper().replace(" ", "")
    if x in ("", "–", "-"):
        if section == "SP":
            return "SP"
        if section == "COMIPA":
            return "COMIPA"
        return None
    if "コミパラ" in x or "コミック" in x:
        return "COMIPA"
    if "パラレル" in x:
        return "PAR"
    if "SP" in x:
        return "SP"
    if _OP_PAR_SUFFIX_RAR.match(x) or _OP_PAR_PREFIX_RAR.match(x) or _OP_PAR_HYPHEN_RAR.match(x):
        return "PAR"
    if _OP_NORM_RAR.match(x):
        return "NORM"
    return None


def _op_rar_class_market(rar):
    """マスター商品のレアリティ表記 → 版区分（NORM/PAR/SP/COMIPA）。判別不能は None。"""
    x = cs.N(rar or "").upper().replace(" ", "")
    if not x or x in ("–", "未記載"):
        return None
    if "コミパラ" in x or "コミック" in x or "漫画" in x:
        return "COMIPA"
    if "パラレル" in x:
        return "PAR"
    if "SP" in x:
        return "SP"
    if (_OP_PAR_SUFFIX_RAR.match(x) or _OP_PAR_PREFIX_RAR.match(x) or _OP_PAR_HYPHEN_RAR.match(x)
            or re.fullmatch(r"[A-Z]+/P", x)):
        return "PAR"
    if _OP_NORM_RAR.match(x) or x == "P":
        return "NORM"
    return None


def _op_base_name(nm):
    """おたちゅう表記の末尾（イラストレーター等の括弧）を除いたカード名。"""
    x = cs.N(nm)
    mm = re.match(r"^(.*?)\s*[（(](.*)[）)]\s*$", x)
    return mm.group(1).strip() if mm else x.strip()


# --------------------------------------------------------------------------- ワンピ公式カード（op:card:*）
# common-master-extension.js の公式ワンピースシングル 5,335 件を market-data.js へ昇格した。
# 昇格後は id が "op:card:" で始まる商品が公式カード（cond: 通常版/パラレル/SP/再録）、
# "product_" で始まる既存 589 件が従来からの市場商品。
_OP_OFFICIAL_PREFIX = "op:card:"
_OP_OFFICIAL_COND_CLASS = {"通常版": "NORM", "パラレル": "PAR", "SP": "SP", "再録": "REC"}


def _is_op_official(p):
    return str(p.get("id") or "").startswith(_OP_OFFICIAL_PREFIX)


def _op_official_class(p):
    return _OP_OFFICIAL_COND_CLASS.get(cs.N(p.get("cond") or "").strip())


def _op_official_index(master):
    """公式ワンピ singles（op:card:*）を型番→{id: product} で索引化（昇格済み市場商品＋未昇格拡張）。"""
    idx = getattr(master, "_op_official_idx", None)
    if idx is not None:
        return idx
    idx = collections.defaultdict(dict)
    for p in master.all_products:
        if p.get("t") != "one_piece" or p.get("y") != "single" or not _is_op_official(p):
            continue
        cd = cs.code_norm(cs.split_code(p.get("c") or "")[0])
        if cd:
            idx[cd][p["id"]] = p
    master._op_official_idx = idx
    return idx


def _op_legacy_index(master):
    """市場既存のワンピ singles（product_* id）を型番→[product] で索引化。"""
    idx = getattr(master, "_op_legacy_idx", None)
    if idx is not None:
        return idx
    idx = collections.defaultdict(list)
    for p in master.market_products:
        if p.get("t") != "one_piece" or p.get("y") != "single" or _is_op_official(p):
            continue
        cd = cs.code_norm(cs.split_code(p.get("c") or "")[0])
        if cd:
            idx[cd].append(p)
    master._op_legacy_idx = idx
    return idx


def _op_name_match(official_name, store_name):
    """公式カード名と店舗表記の一致（イラストレーター等の末尾括弧を除いたベース名で比較）。"""
    key = cs.compact(store_name)
    bkey = cs.compact(_op_base_name(store_name))
    on = cs.compact(official_name)
    if on == key or on == bkey:
        return True
    return cs.sq(official_name) == cs.sq(store_name) or cs.sq(official_name) == cs.sq(_op_base_name(store_name))


def _op_store_name_specific(name):
    """店舗名が公式ベース名より具体的（イラストレーター等の末尾括弧付き）か。"""
    return cs.compact(name) != cs.compact(_op_base_name(name))


def _op_official_candidates(master, code, name, cls):
    """公式カードの候補（型番一致・名前一致・版区分一致）。2件以上なら版が特定できない。"""
    if cls not in ("NORM", "PAR", "SP"):
        return []
    cd = cs.code_norm(code)
    return [p for p in _op_official_index(master).get(cd, {}).values()
            if _op_official_class(p) == cls and _op_name_match(p.get("n") or "", name)]


def _op_legacy_candidates(master, code, name, cls, exact=False):
    """既存市場商品（product_*）の候補。exact=True は括弧付きの店舗名まで完全一致。"""
    cd = cs.code_norm(code)
    out = []
    for p in _op_legacy_index(master).get(cd, []):
        if _op_rar_class_market(p.get("r")) != cls:
            continue
        if exact:
            if cs.compact(p.get("n") or "") == cs.compact(name):
                out.append(p)
        elif _op_name_match(p.get("n") or "", name):
            out.append(p)
    return out


def _op_pick_aligned_legacy(legs, off):
    """公式カードと同一画像（=同一絵柄）の既存市場商品が1件だけなら、その既存IDを維持する。"""
    aligned = [p for p in legs
               if p.get("priorityImage") and p.get("priorityImage") == off.get("priorityImage")]
    return aligned[0] if len(aligned) == 1 else None


def _resolve_single_op_legacy(master, name, rar, code):
    """従来ロジックの後方互換（市場既存の product_* のみ対象）。"""
    cd = cs.code_norm(code)
    cands = _op_legacy_index(master).get(cd) or []
    if not cands:
        return None
    nm = cs.N(name)
    key = cs.compact(nm)
    pool = [p for p in cands if cs.compact(p["n"]) == key]
    if len(pool) == 1:
        return pool[0]
    if not pool:
        return None
    rc = _op_rar_class_otachu(rar)
    if rc:
        f = [p for p in pool if _op_rar_class_market(p.get("r")) == rc]
        if len(f) == 1:
            return f[0]
    return master.choose_single(pool, rarity=rar or None, title="one_piece")


def _resolve_single_op(master, name, rar, section, code, multi=False):
    """おたちゅう ワンピース: 公式カード（op:card:*）の版区分一致で一意確定。戻り値 (product|None, reason)。
    multi=True は同一ページ内に同一型番・同一区分で別名（別イラスト）が複数あることを示す。
    reason=='ambiguous' は版を特定できないため保留確定。"""
    rc = _op_rar_class_otachu(rar, section)
    if rc == "COMIPA":
        exact = _op_legacy_candidates(master, code, name, "COMIPA", exact=True)
        if len(exact) == 1:
            return exact[0], "legacy_comipa"
        legs = _op_legacy_candidates(master, code, name, "COMIPA")
        if len(legs) == 1:
            return legs[0], "legacy_comipa"
        return None, "unmatched"
    if rc in ("NORM", "PAR", "SP"):
        offs = _op_official_candidates(master, code, name, rc)
        if offs and (multi or len(offs) > 1):
            # 別イラスト複数で公式1件に絞れない場合、店舗名がイラスト名付きで既存商品に完全一致するときだけ採用
            if _op_store_name_specific(name):
                exact = _op_legacy_candidates(master, code, name, rc, exact=True)
                if len(exact) == 1:
                    return exact[0], "legacy_exact"
            return None, "ambiguous"
        if len(offs) == 1:
            off = offs[0]
            exact = _op_legacy_candidates(master, code, name, rc, exact=True)
            if len(exact) == 1:
                return exact[0], "legacy_exact"
            legs = _op_legacy_candidates(master, code, name, rc)
            al = _op_pick_aligned_legacy(legs, off)
            if al:
                return al, "legacy_aligned"
            return off, "official"
        p = _resolve_single_op_legacy(master, name, rar, code)
        return (p, "legacy") if p else (None, "unmatched")
    p = _resolve_single_op_legacy(master, name, rar, code)
    return (p, "legacy") if p else (None, "unmatched")


def _resolve_op_source(master, code, name, vc, multi=False):
    """カードラッシュ / BIGWEB ワンピ: 公式カードを優先し、版区分一致で一意確定。曖昧は保留。
    multi=True は同一取得内に同一型番・同一区分で別名（別イラスト）が複数あることを示す。"""
    cd = cs.code_norm(code)
    if not cd or vc not in ("NORM", "PAR", "SP"):
        return None
    nm = cs.N(name)
    offs = _op_official_candidates(master, cd, nm, vc)
    if offs and (multi or len(offs) > 1):
        if _op_store_name_specific(nm):
            exact = _op_legacy_candidates(master, cd, nm, vc, exact=True)
            if len(exact) == 1:
                return exact[0]
        return None
    if len(offs) == 1:
        off = offs[0]
        exact = _op_legacy_candidates(master, cd, nm, vc, exact=True)
        if len(exact) == 1:
            return exact[0]
        legs = _op_legacy_candidates(master, cd, nm, vc)
        al = _op_pick_aligned_legacy(legs, off)
        return al or off
    # 公式候補なし → 従来の市場既存（product_*）フォールバック
    cands = _op_legacy_index(master).get(cd) or []
    if not cands:
        return None
    pool = [p for p in cands if cs.compact(p["n"]) == cs.compact(nm)]
    if not pool:
        pool = [p for p in cands if cs.sq(p["n"]) == cs.sq(nm)]
    if not pool:
        return None
    mp = [p for p in pool if _op_rar_class_market(p.get("r")) == vc]
    if len(mp) != 1:
        return None
    if not _op_ext_variant_ok(master, cd, vc):
        return None
    return mp[0]


def _op_pair_otachu_onepiece(master, pending, used_ids):
    """おたちゅう ワンピースの未確定行を「同一型番・同一カード名ベース・同一版区分」の
    1 対 1 一致のときだけ確定する（市場既存 product_* のみ）。曖昧・公式上パラレル複数・レアリティ不明は残す。"""
    by_code = collections.defaultdict(list)
    for it in pending:
        by_code[cs.code_norm(it["code"])].append(it)
    pairs = []
    for cd, items in by_code.items():
        cands = _op_legacy_index(master).get(cd) or []
        if not cands:
            continue
        ext = list(_op_official_index(master).get(cd, {}).values())
        for kind in ("NORM", "PAR", "SP", "COMIPA"):
            op = [it for it in items if _op_rar_class_otachu(it.get("rar"), it.get("section")) == kind]
            if len(op) != 1:
                continue
            mp = [p for p in cands if p["id"] not in used_ids and _op_rar_class_market(p.get("r")) == kind]
            if len(mp) != 1:
                continue
            it, p = op[0], mp[0]
            if cs.compact(_op_base_name(it["name"])) != cs.compact(_op_base_name(p["n"])):
                continue
            if kind == "PAR" and sum(1 for x in ext if _op_official_class(x) == "PAR") > 1:
                continue  # 公式上パラレルが複数 → どれか特定できない
            if kind == "SP" and sum(1 for x in ext if _op_official_class(x) == "SP") > 1:
                continue
            used_ids.add(p["id"])
            pairs.append((it, p))
    return pairs


def _resolve_single(master, title, name, rar, code):
    """型番+カード名（+レアリティ）でマスター既存商品に一意突合。誤爆なら None。"""
    cd = cs.code_norm(code)
    cands = [p for p in (master.s_by_code.get(cd) or [])
             if p.get("t") == title and p.get("y") == "single" and p["id"] in master.by_id]
    if not cands:
        return None
    nm = cs.N(name)
    key = cs.compact(nm)
    pool = [p for p in cands if cs.compact(p["n"]) == key]
    if not pool:
        # (SA) 表記（別イラスト）: 名前末尾の (SA) をレアリティ指定として扱う
        m = re.match(r"^(.*?)\s*[（(]\s*SA\s*[）)]\s*$", nm)
        if m:
            base = cs.compact(m.group(1))
            pool = [p for p in cands
                    if cs.compact(p["n"]) == base and cs.rarity_match(p.get("r"), "SA")]
        if not pool:
            # （マスターボール）/（モンスターボール）表記
            m2 = re.match(r"^(.*?)\s*[（(]\s*(マスターボール|モンスターボール)\s*[）)]\s*$", nm)
            if m2:
                base = cs.compact(m2.group(1))
                ball = m2.group(2)
                pool = [p for p in cands
                        if cs.compact(p["n"]).startswith(base) and ball in cs.N(p["n"])]
        if not pool:
            return None
    if len(pool) == 1:
        return pool[0]
    if title == "one_piece" and rar:
        # 同名の重複商品（通常版/パラレル等）は版区分で1件に絞れるときだけ確定
        rc = _op_rar_class_otachu(rar)
        if rc:
            f = [p for p in pool if _op_rar_class_market(p.get("r")) == rc]
            if len(f) == 1:
                return f[0]
    return master.choose_single(pool, rarity=rar or None, title=title)


def _resolve_psa(master, name, rar, code):
    cd = cs.code_norm(code)
    cands = [p for p in (master.g_by_code.get(cd) or [])
             if p["id"] in master.by_id and p.get("y") == "psa" and cs.N(p.get("g")) == "10"]
    if not cands:
        return None

    def base_name(x):
        x = cs.N(x)
        x = re.sub(r"\[[^\]]*\]", "", x)
        x = re.sub(r"\([^)]*\)", "", x)
        x = re.sub(r"（[^）]*）", "", x)
        return cs.compact(x)

    nm = cs.N(name)
    cn = cs.compact(nm)
    pn_ex_big = ("EX" in nm)
    pn_ex_small = ("ex" in nm)

    def ex_ok(p):
        pn = cs.N(p.get("n") or "")
        return ("EX" in pn) == pn_ex_big and ("ex" in pn) == pn_ex_small

    pool = [p for p in cands if cs.compact(p.get("n") or "") == cn and ex_ok(p)]
    if not pool:
        pool = [p for p in cands if base_name(p.get("n") or "") == base_name(nm) and ex_ok(p)]
    if not pool:
        pool = [p for p in cands if cs.compact(p.get("n") or "") and cs.compact(p["n"]) in cn and ex_ok(p)]
    if not pool:
        return None
    if rar:
        f = [p for p in pool if p.get("r") and cs.rarity_match(p.get("r"), rar)]
        if f:
            pool = f
        elif any(p.get("r") for p in pool):
            return None
    if len(pool) > 1:
        mxlen = max(len(cs.compact(p.get("n") or "")) for p in pool)
        pool = [p for p in pool if len(cs.compact(p.get("n") or "")) == mxlen]
    if len(pool) == 1:
        return pool[0]
    return _resolve_ranked(master, pool)


# --------------------------------------------------------------------------- 版・レアリティ判定の共通部品
_YGO_RAR_ALIAS = {
    "シークレット": "sec", "se": "sec", "シークレットレア": "sec",
    "ウルトラ": "ur", "ur": "ur", "ウルトラレア": "ur",
    "スーパー": "sr", "sr": "sr", "スーパーレア": "sr",
    "レア": "r", "r": "r",
    "ノーマル": "n", "n": "n",
    "ノーマルレア": "nr", "nr": "nr",
    "レリーフ": "ul", "ul": "ul", "アルティメット": "ul", "アルティメットレア": "ul",
    "ul(アルティメットレア)": "ul", "アルティメット(ul)": "ul",
    "グランドマスター": "gmr", "gmr": "gmr", "グランドマスターレア": "gmr",
    "クォーターセンチュリーシークレット": "qcse", "qcse": "qcse",
    "クォーターセンチュリーシークレットレア": "qcse",
    "プリズマティックシークレット": "pse", "pse": "pse",
    "プリズマティックシークレットレア": "pse", "プリズマティック": "pse",
    "コレクターズレア": "cr", "コレクターズ": "cr", "cr": "cr",
    "ホログラフィック": "hr", "ホログラフィックレア": "hr", "hr": "hr",
    "エクストラシークレット": "exse", "エクストラシークレットレア": "exse", "exse": "exse",
    "20thシークレット": "20thse", "20thse": "20thse", "20thシークレットレア": "20thse",
    "ofプリズマティックシークレット": "of-pse", "ofプリズマティック": "of-pse",
    "ofシークレット": "of-sec", "シークレットof": "of-sec",
    "ofウルトラ": "of-ur",
    # Phase1: 公式DBのレアリティ別名（パラレル系は P/P+UR/P+SR/P+SE/P+HR として収録）
    "exシークレット": "exse", "exシークレットレア": "exse",
    "パラレル": "p", "ノーマルパラレル": "p",
    "p+ur": "p+ur", "ウルトラパラレル": "p+ur",
    "p+sr": "p+sr", "スーパーパラレル": "p+sr",
    "p+se": "p+se", "シークレットパラレル": "p+se", "パラレルシークレット": "p+se", "シクパラ": "p+se",
    "p+hr": "p+hr", "ホログラフィックパラレル": "p+hr", "ホロパラ": "p+hr", "パラレルホログラフィック": "p+hr",
    "m": "m", "ミレニアム": "m", "m+ur": "m+ur", "ミレニアムウルトラ": "m+ur",
    "pg": "pg", "プレミアムゴールド": "pg",
    "10000se": "10000se", "10000シークレット": "10000se", "10000シークレットレア": "10000se",
    # 特殊バージョン（v41: SE(SPECIAL RED Ver.) 等 / 店舗: シークレットSPECIALREDVer. 等）
    "se(specialredver.)": "se-specialred", "シークレットspecialredver.": "se-specialred",
    "シークレットspecialred": "se-specialred",
    "se(specialbluever.)": "se-specialblue", "シークレットspecialbluever.": "se-specialblue",
    "シークレットbluever.": "se-specialblue", "blueシク": "se-specialblue",
    "ur(specialpurplever.)": "ur-specialpurple", "ウルトラspecialpurplever.": "ur-specialpurple",
    "ur(sumieblackver.)": "ur-sumieblack", "pse(sumieblackver.)": "pse-sumieblack",
    "qcse(tokyodomegreenver.)": "qcse-tokyodomegreen",
    "クォーターセンチュリーシークレットgreenver.": "qcse-tokyodomegreen",
}


def _ygo_rar_key(s):
    """遊戯王のレアリティ表記（日本語/略号）を同一の意味のキーへ正規化する。未知は原文のまま。"""
    k = re.sub(r"\s+", "", cs.N(s or "")).lower()
    if not k:
        return ""
    return _YGO_RAR_ALIAS.get(k, k)


# v41 略号（SE/UR/SR/R/N/PSE/QCSE/UL/CR/GMR/P/NR/EXSE/HR/UR-BLUE）と日本語表記の対応。
# (v41略号, オーバーフレーム区分 or None)。v41 に無い旧レア（10th/20th/ゴールド等）は変換しない。
_YGO_JP_TO_V41 = {
    "シークレット": ("SE", None), "シークレットレア": ("SE", None),
    "ウルトラ": ("UR", None), "ウルトラレア": ("UR", None),
    "スーパー": ("SR", None), "スーパーレア": ("SR", None),
    "レア": ("R", None), "ノーマル": ("N", None), "ノーマルレア": ("NR", None),
    "レリーフ": ("UL", None), "アルティメット": ("UL", None), "アルティメットレア": ("UL", None),
    "プリズマティック": ("PSE", None), "プリズマティックシークレット": ("PSE", None),
    "プリズマティックシークレットレア": ("PSE", None),
    "クォーターセンチュリーシークレット": ("QCSE", None),
    "クォーターセンチュリーシークレットレア": ("QCSE", None),
    "コレクターズ": ("CR", None), "コレクターズレア": ("CR", None),
    "グランドマスター": ("GMR", None), "グランドマスターレア": ("GMR", None),
    "ホログラフィック": ("HR", None), "ホログラフィックレア": ("HR", None),
    "エクストラシークレット": ("EXSE", None),
    "20thシークレット": ("20thSE", None),
    # Phase1: 公式DBの別名（EXシークレット/パラレル系/ミレニアム/プレミアムゴールド/10000SE）
    "exシークレット": ("EXSE", None), "exシークレットレア": ("EXSE", None),
    "パラレル": ("P", None), "ノーマルパラレル": ("P", None),
    "ウルトラパラレル": ("P+UR", None),
    "スーパーパラレル": ("P+SR", None),
    "シークレットパラレル": ("P+SE", None), "パラレルシークレット": ("P+SE", None),
    "パラレル仕様シークレットレア": ("P+SE", None), "シクパラ": ("P+SE", None),
    "ホログラフィックパラレル": ("P+HR", None), "ホロパラ": ("P+HR", None),
    "パラレルホログラフィック": ("P+HR", None),
    "ミレニアム": ("M", None), "ミレニアムウルトラ": ("M+UR", None),
    "プレミアムゴールド": ("PG", None),
    "10000シークレット": ("10000SE", None), "10000シークレットレア": ("10000SE", None),
}
_YGO_V41_RARITY_CODES = {"SE", "UR", "SR", "R", "N", "PSE", "QCSE", "UL", "CR", "GMR", "P", "NR",
                         "EXSE", "HR", "UR-BLUE", "20thSE", "P+UR", "P+SR", "P+SE", "P+HR",
                         "M", "M+UR", "PG", "10000SE"}
_YGO_LEGACY_KEY_TO_CODE = {"sec": "SE", "ur": "UR", "sr": "SR", "r": "R", "n": "N", "ul": "UL",
                           "pse": "PSE", "qcse": "QCSE", "gmr": "GMR", "cr": "CR", "hr": "HR",
                           "exse": "EXSE", "nr": "NR", "p": "P", "20thse": "20thSE",
                           "p+ur": "P+UR", "p+sr": "P+SR", "p+se": "P+SE", "p+hr": "P+HR",
                           "m": "M", "m+ur": "M+UR", "pg": "PG", "10000se": "10000SE"}

# 店舗の特殊バージョン表記（空白・ピリオド除去・小文字化したキー）→ (v41略号, 版トークン)
_YGO_SPECIAL_RAR = {
    "シークレットspecialredver": ("SE", "SPECIALRED"),
    "シークレットspecialred": ("SE", "SPECIALRED"),
    "シークレットspecialbluever": ("SE", "SPECIALBLUE"),
    "シークレットbluever": ("SE", "SPECIALBLUE"),
    "blueシク": ("SE", "SPECIALBLUE"),
    "ウルトラspecialpurplever": ("UR", "SPECIALPURPLE"),
    "クォーターセンチュリーシークレットgreenver": ("QCSE", "TOKYODOMEGREEN"),
}


def _ygo_variant_token(text):
    """特殊バージョンの注記（SPECIAL RED Ver. / SUMI-E BLACK Ver. / TOKYO DOME GREEN Ver. 等）→ トークン。"""
    t = re.sub(r"[^A-Z]", "", cs.N(text or "").upper())
    if not t:
        return None
    if "TOKYODOMEGREEN" in t:
        return "TOKYODOMEGREEN"
    if "SPECIALRED" in t:
        return "SPECIALRED"
    if "SPECIALBLUE" in t:
        return "SPECIALBLUE"
    if "SPECIALPURPLE" in t:
        return "SPECIALPURPLE"
    if "SPECIALILLUST" in t:
        return "SPECIALILLUST"
    if "SUMIEBLACK" in t:
        return "SUMIEBLACK"
    return None


def _ygo_rar_info(r):
    """遊戯王のレアリティ表記（v41略号 / 店舗の日本語 / 既存市場の表記）→ (v41略号, 版トークン or None)。未知は (None, None)。

    版トークンはオーバーフレームの 'OF' と、Phase1 の特殊バージョン
    （SPECIALRED / SPECIALBLUE / SPECIALPURPLE / SUMIEBLACK / TOKYODOMEGREEN）。
    既存市場の「SE(SPECIAL RED Ver.)」と店舗の「シークレットSPECIALREDVer.」を同じ (略号, トークン) に揃える。
    """
    x = re.sub(r"\s+", "", cs.N(r or "")).replace("・", "")
    if not x:
        return None, None
    up = x.upper()
    if up in _YGO_V41_RARITY_CODES:
        return up, None
    if "オーバーフレーム" in x or re.search(r"OF", up):
        for c in ("QCSE", "PSE", "SE", "UR", "UL", "CR", "GMR", "SR", "R", "N"):
            if c in up:
                return c, "OF"
    # 括弧付きの特殊バージョン: 例 SE(SPECIAL RED Ver.) / UR(SUMI-E BLACK Ver.) / QCSE(TOKYO DOME GREEN Ver.)
    mv = re.match(r"^([A-Z0-9+]+)[（(](.+)[）)]$", up)
    if mv and mv.group(1) in _YGO_V41_RARITY_CODES:
        tok = _ygo_variant_token(mv.group(2))
        if tok:
            return mv.group(1), tok
    # 店舗の特殊バージョン表記: 例 シークレットSPECIALREDVer. / クォーターセンチュリーシークレットGREEN Ver.
    sk = re.sub(r"[\s.。]+", "", cs.N(r or "")).lower()
    if sk in _YGO_SPECIAL_RAR:
        return _YGO_SPECIAL_RAR[sk]
    for k, v in _YGO_JP_TO_V41.items():
        if (x == k or up == k.upper()) and v[1] is None:
            return v[0], None
    k = _ygo_rar_key(r)
    if k in _YGO_LEGACY_KEY_TO_CODE:
        return _YGO_LEGACY_KEY_TO_CODE[k], None
    if k == "of-sec":
        return "SE", "OF"
    if k == "of-pse":
        return "PSE", "OF"
    if k == "of-ur":
        return "UR", "OF"
    return None, None


def _ygo_plain_cond(cond):
    """v41 の cond が通常版（オーバーフレーム等の特殊版でない）かを判定する。"""
    c = cs.N(cond or "")
    return c == "" or c.startswith("通常") or c in ("状態未記載", "状態指定なし")


def _ext_single_index(master):
    """公式拡張（masterOnly）の単品を (title, code) で索引化（版の曖昧さ判定に使う）。"""
    idx = getattr(master, "_extra_ext_single_idx", None)
    if idx is not None:
        return idx
    idx = collections.defaultdict(list)
    for p in master.ext_products:
        if p.get("y") != "single" or not p.get("t"):
            continue
        cd = cs.code_norm(cs.split_code(p.get("c") or "")[0])
        if cd:
            idx[(p.get("t"), cd)].append(p)
    master._extra_ext_single_idx = idx
    return idx


def _op_ext_variant_ok(master, code, vc):
    """ワンピース: 公式カードで同じ版区分のバリエーションが2件以上ある型番は保留（別版混同の防止）。"""
    ext = list(_op_official_index(master).get(cs.code_norm(code), {}).values())
    if vc == "NORM":
        return sum(1 for q in ext if _op_official_class(q) == "NORM") <= 1 and sum(1 for q in ext if _op_official_class(q) == "REC") == 0
    if vc == "PAR":
        return sum(1 for q in ext if _op_official_class(q) == "PAR") <= 1
    if vc == "SP":
        return sum(1 for q in ext if _op_official_class(q) == "SP") <= 1
    return False


def _resolve_ygo_single_diag(master, name, rar, code, title="yu_gi_oh"):
    """遊戯王シングル突合（v41略号・variant対応）: (product or None, reason)。

    型番+カード名+レアリティ（v41略号と日本語表記は同一意味に正規化）に加えて、
    cond/variant の「オーバーフレーム」「MANGA-STYLE」等の版区分を区別する。
    候補が1件に確定できないとき・レアリティが対応表に無いときは推測せず保留（None）。
    後方互換: v41 に無い旧レアや既存市場商品は現行キー（完全一致）へフォールバックする。
    """
    cd = cs.code_norm(code)
    nm = cs.N(name)
    # 1) そのままの型番・名前（既存 _YAC1 商品など）と、アンダースコア除去／MANGA-STYLE 括弧注記の別名
    trials = [(cd, nm)]
    m = re.match(r"^(.*?)\s*[（(]\s*MANGA-STYLE\s*[）)]\s*[［\[]?型番無し[］\]]?\s*(カラー|モノクロ)\s*$", nm)
    variant_hint = ("MANGA-STYLE" + m.group(2) + "版") if m else None
    trials.append((cd.lstrip("_"), m.group(1).strip() if m else nm))

    for tcd, tnm in trials:
        cands = [p for p in (master.s_by_code.get(tcd) or [])
                 if p.get("t") == title and p.get("y") == "single" and p["id"] in master.by_id]
        if not cands:
            continue
        pool = [p for p in cands if cs.compact(p["n"]) == cs.compact(tnm)]
        if not pool:
            pool = [p for p in cands if cs.sq(p["n"]) == cs.sq(tnm)]
        if not pool:
            continue
        code_r, var_req = _ygo_rar_info(rar)
        if code_r is None:
            # 未対応のレアリティ表記は現行キー（完全一致）でフォールバック
            ck = _ygo_rar_key(rar)
            mp = [p for p in pool if p.get("r") and _ygo_rar_key(p.get("r")) == ck]
            if len(mp) == 1:
                return mp[0], "ok_legacy"
            if len(mp) > 1:
                return None, "rarity_multi_legacy"
            return None, "rarity_unmapped"
        targets = []
        for p in pool:
            pc, pvar = _ygo_rar_info(p.get("r"))
            if pc != code_r:
                continue
            if "オーバーフレーム" in (p.get("cond") or p.get("variant") or ""):
                pvar = "OF"
            if var_req is not None or pvar is not None:
                # OF は OF 同士、特殊バージョン（SPECIAL RED 等）は同じバージョン同士だけ一致とする
                if var_req == pvar:
                    targets.append(p)
            elif variant_hint:
                if variant_hint in (p.get("cond") or ""):
                    targets.append(p)
            else:
                targets.append(p)
        if len(targets) > 1 and variant_hint is None and var_req is None:
            plain = [p for p in targets if _ygo_plain_cond(p.get("cond"))]
            if plain:
                targets = plain
        if len(targets) == 1:
            return targets[0], "ok"
        if len(targets) > 1:
            return None, "rarity_multi_v41"
    # 2) フォールバック: 現行キー（完全一致の意味キー）
    cands = [p for p in (master.s_by_code.get(cd) or [])
             if p.get("t") == title and p.get("y") == "single" and p["id"] in master.by_id]
    pool = [p for p in cands if cs.compact(p["n"]) == cs.compact(nm) or cs.sq(p["n"]) == cs.sq(nm)]
    if pool:
        ck = _ygo_rar_key(rar)
        if not ck:
            return None, "empty_rarity"
        code_f, var_f = _ygo_rar_info(rar)
        want_of = (var_f == "OF")

        def _variant_ok(p):
            """フォールバックでも版の誤爆を防ぐ: 通常表記→OF版/OF表記→通常版 は採用しない。
            GMR は v41 に通常版が存在せず、シリアルNo.付き/OF系が同じ意味のため除外対象。"""
            if code_f == "GMR":
                return True
            cond = p.get("cond") or ""
            is_of = ("オーバーフレーム" in cond) or ("オーバーフレーム" in (p.get("variant") or ""))
            return is_of == want_of

        mp = [p for p in pool if p.get("r") and _ygo_rar_key(p.get("r")) == ck and _variant_ok(p)]
        if len(mp) == 1:
            ext = _ext_single_index(master).get((title, cd), [])
            if sum(1 for q in ext if _ygo_rar_key(q.get("r")) == ck) > 1:
                return None, "ext_dup_guard"
            return mp[0], "ok_legacy"
        if len(mp) > 1:
            return None, "rarity_multi_legacy"
        return None, "rarity_no_match_v41"
    if not cands:
        return None, "no_code_cands"
    return None, "no_name_match"


def _resolve_single_ygo(master, name, rar, code):
    """おたちゅう 遊戯王: 型番+カード名+レアリティ+版区分が一意一致するときだけ確定（曖昧は保留）。"""
    p, _why = _resolve_ygo_single_diag(master, name, rar, code)
    return p


OTACHU_PAGES_SINGLE = [
    ("mega", "pokemoncardgamemega/", "pokemon", "ポケカ MEGA"),
    ("sv", "%e3%83%9d%e3%82%b1%e3%82%ab/", "pokemon", "ポケカ スカーレット＆バイオレット"),
    ("swsh", "%e5%89%a3%e7%9b%be/", "pokemon", "ポケカ ソード＆シールド"),
    ("sm", "sunmoon/", "pokemon", "ポケカ サン＆ムーン"),
    ("promo", "promotional-card/", "pokemon", "ポケカ プロモーションカード"),
    ("op-single", "onepiececard/", "one_piece", "ワンピース シングルカード"),
    ("yg-single", "yugioh/", "yu_gi_oh", "遊戯王 シングルカード"),
    ("db-fw", "fusionworld/", "dragon_ball", "ドラゴンボールFW シングル"),
]
OTACHU_PAGES_BOX = [
    ("poke-box", "pokemon-card-game/", "pokemon", "ポケカ BOX"),
    ("op-box", "onepiecscardgame-box/", "one_piece", "ワンピース BOX"),
    ("psa", "psa-pokemon-cards/", "pokemon", "ポケカ PSA"),
    ("db-box", "fusionworld/", "dragon_ball", "ドラゴンボールFW BOX"),
]


def _otachu_single_row(master, p, *, price, dt, page_url, page_label, now, checked, code, name, rar):
    obs = dt.date().isoformat()
    posted = dt.isoformat(timespec="seconds")
    terms = ("おたちゅう秋葉原5号店 公式買取価格表「" + page_label + "」（"
             + now.strftime("%Y-%m-%d %H:%M") + " 取得・更新日 " + dt.strftime("%Y-%m-%d")
             + "）の掲載価格。店頭・宅配共通表示。状態・在庫により変動、受付は公式で要確認。")
    return _make_row(
        master, p["id"], shop=SHOP_OTACHU, region=REGION_TOKYO, method="both",
        price=price, condition="通常", source="otachu-akiba", url=page_url, terms=terms,
        observed=obs, checked_at=checked, posted=posted, unit="枚",
        src_key="otachu-akiba:" + page_url + ":" + code + ":" + name,
        src_name=(name + " " + rar + " " + code).strip())


def _parse_otachu_single_page(master, html_text, page_url, page_label, title, now, checked):
    rows = []
    stats = collections.Counter()
    pending = []  # ワンピース: 1回目突合で保留になった行（2回目の区分1対1突合へ）
    used_ids = set()
    items = []  # ワンピースは同一型番・区分で別名が複数ないか先に確認するため2段階で処理
    for hdr, trows, section in _iter_tables_with_section(html_text):
        price_idx = next((i for i, h in enumerate(hdr) if "金額" in h), None)
        if price_idx is None or not any("カード名" in h for h in hdr):
            continue
        name_idx = next((i for i, h in enumerate(hdr) if "カード名" in h), None)
        date_idx = next((i for i in range(len(hdr) - 1, -1, -1) if "更新" in hdr[i]), len(hdr) - 1)
        code_idx = next((i for i, h in enumerate(hdr) if "型番" in h), None)
        rar_idx = next((i for i, h in enumerate(hdr) if "レア" in h), None)
        if code_idx is None and title == "yu_gi_oh":
            # 遊戯王の表は見出しが "ＮＯ．"（NFKCで NO.）
            code_idx = next((i for i, h in enumerate(hdr)
                             if re.fullmatch(r"NO\.?", cs.N(h).strip(), re.I)), None)
        if code_idx is None and title in ("one_piece", "yu_gi_oh"):
            continue  # 型番の無い表（ドンカード等）は突合不能
        for td in trows:
            if len(td) <= max(price_idx, name_idx):
                continue
            price = _parse_price_cell(td[price_idx])
            if price <= 0:
                stats["skip_price0"] += 1
                continue
            dt = _md_to_dt(_plain(td[date_idx]) if date_idx < len(td) else "", now)
            if not dt:
                stats["skip_nodate"] += 1
                continue
            if code_idx is not None:
                # ワンピース・遊戯王 singles: 型番・レア・カード名が別セル
                code = _plain(td[code_idx])
                rar = _plain(td[rar_idx]) if rar_idx is not None and rar_idx < len(td) else ""
                name = _plain(td[name_idx])
                if title == "yu_gi_oh":
                    # 遊戯王: 型番（–/空欄は除外）＋カード名＋レアリティが一意一致するときだけ
                    if not re.fullmatch(r"[A-Za-z0-9_\-]+", code or ""):
                        stats["skip_nocode"] += 1
                        continue
                    p = _resolve_single_ygo(master, name, rar, code)
                    if not p:
                        stats["held_single"] += 1
                        continue
                    row = _otachu_single_row(master, p, price=price, dt=dt, page_url=page_url,
                                             page_label=page_label, now=now, checked=checked,
                                             code=code, name=name, rar=rar)
                    if row:
                        rows.append(row)
                        stats["single"] += 1
                    continue
                # ワンピース: 型番が「–」等のプレースホルダの行は突合しない（例: OP18-031, P-001, EB05-034）
                if not re.fullmatch(r"[A-Za-z]{1,4}\d{0,3}-\d{2,3}", code or ""):
                    stats["skip_nocode"] += 1
                    continue
            else:
                name, small = _split_small(td[name_idx])
                mm = re.match(r"^(\S+)\s+(\d{1,3}/[A-Za-z0-9\-]+)$", small)
                if mm:
                    rar, code = mm.group(1), mm.group(2)
                elif re.fullmatch(r"\d{1,3}/[A-Za-z0-9\-]+", small):
                    rar, code = "", small
                else:
                    stats["skip_nocode"] += 1
                    continue
            if not code or not name:
                stats["skip_nocode"] += 1
                continue
            items.append({"code": code, "rar": rar, "name": name, "price": price, "dt": dt, "section": section})

    # ワンピース: 同一型番・同一版区分で別名（イラストレーター等）が複数ある場合は
    # 公式候補が1件でも絵柄を特定できないため保留する（公式DBのパラレル件数が実物より少ない型番があるため）
    op_multi = set()
    if title == "one_piece":
        seen = collections.defaultdict(set)
        for it in items:
            rc = _op_rar_class_otachu(it["rar"], it["section"])
            if rc in ("NORM", "PAR", "SP"):
                seen[(cs.code_norm(it["code"]), rc)].add(cs.compact(it["name"]))
        op_multi = {k for k, v in seen.items() if len(v) > 1}

    for it in items:
        code, rar, name, price, dt, section = it["code"], it["rar"], it["name"], it["price"], it["dt"], it["section"]
        if title == "one_piece":
            multi = (cs.code_norm(code), _op_rar_class_otachu(rar, section)) in op_multi
            p, why = _resolve_single_op(master, name, rar, section, code, multi=multi)
            if p is None and why == "ambiguous":
                stats["held_single"] += 1
                continue
        else:
            p = _resolve_single(master, title, name, rar, code)
        if not p:
            if title == "one_piece":
                pending.append({"code": code, "rar": rar, "name": name, "price": price,
                                "dt": dt, "section": section})
            else:
                stats["held_single"] += 1
            continue
        if title == "one_piece":
            used_ids.add(p["id"])
        row = _otachu_single_row(master, p, price=price, dt=dt, page_url=page_url,
                                 page_label=page_label, now=now, checked=checked,
                                 code=code, name=name, rar=rar)
        if row:
            rows.append(row)
            stats["single"] += 1
    if pending:
        pairs = _op_pair_otachu_onepiece(master, pending, used_ids)
        paired = {id(it) for it, _ in pairs}
        for it, p in pairs:
            row = _otachu_single_row(master, p, price=it["price"], dt=it["dt"], page_url=page_url,
                                     page_label=page_label, now=now, checked=checked,
                                     code=it["code"], name=it["name"], rar=it["rar"])
            if row:
                rows.append(row)
                stats["single"] += 1
                stats["paired_class"] += 1
        stats["held_single"] += sum(1 for it in pending if id(it) not in paired)
    return rows, stats


def _parse_otachu_psa_page(master, html_text, page_url, page_label, now, checked):
    rows = []
    stats = collections.Counter()
    for hdr, trows in _iter_tables(html_text):
        price_idx = next((i for i, h in enumerate(hdr) if "金額" in h), None)
        if price_idx is None or not any("カード名" in h for h in hdr):
            continue
        name_idx = next((i for i, h in enumerate(hdr) if "カード名" in h), None)
        date_idx = next((i for i in range(len(hdr) - 1, -1, -1) if "更新" in hdr[i]), len(hdr) - 1)
        for td in trows:
            if len(td) <= max(price_idx, name_idx):
                continue
            price = _parse_price_cell(td[price_idx])
            if price <= 0:
                stats["skip_price0"] += 1
                continue
            dt = _md_to_dt(_plain(td[date_idx]) if date_idx < len(td) else "", now)
            if not dt:
                stats["skip_nodate"] += 1
                continue
            name, small = _split_small(td[name_idx])
            mm = re.match(r"^(\S+)\s+(\d{1,3}/[A-Za-z0-9\-]+)$", small)
            if mm:
                rar, code = mm.group(1), mm.group(2)
            elif re.fullmatch(r"\d{1,3}/[A-Za-z0-9\-]+", small):
                rar, code = "", small
            else:
                stats["skip_nocode"] += 1
                continue
            if not code or not name:
                stats["skip_nocode"] += 1
                continue
            p = _resolve_psa(master, name, rar, code)
            if not p:
                stats["held_psa"] += 1
                continue
            obs = dt.date().isoformat()
            posted = dt.isoformat(timespec="seconds")
            terms = ("おたちゅう秋葉原5号店 公式買取価格表「" + page_label + "」（"
                     + now.strftime("%Y-%m-%d %H:%M") + " 取得・更新日 " + dt.strftime("%Y-%m-%d")
                     + "）のPSA10掲載価格。店頭・宅配共通表示。状態・在庫・実査定は公式で要確認。")
            row = _make_row(
                master, p["id"], shop=SHOP_OTACHU, region=REGION_TOKYO, method="both",
                price=price, condition="PSA10", source="otachu-akiba", url=page_url, terms=terms,
                observed=obs, checked_at=checked, posted=posted, unit="枚", grade="10",
                src_key="otachu-akiba:" + page_url + ":" + code + ":" + name,
                src_name=(name + " " + rar + " " + code).strip())
            if row:
                rows.append(row)
                stats["psa"] += 1
    return rows, stats


def _parse_otachu_box_page(master, html_text, page_url, page_label, title, now, checked):
    rows = []
    stats = collections.Counter()
    for hdr, trows in _iter_tables(html_text):
        # メインのBOX価格表（画像列＋商品名＋買取金額）だけを採用。デッキ・限定品表は対象外。
        if not any("画像" in h for h in hdr):
            continue
        price_idx = next((i for i, h in enumerate(hdr) if "金額" in h), None)
        name_idx = next((i for i, h in enumerate(hdr) if "商品名" in h), None)
        date_idx = next((i for i in range(len(hdr) - 1, -1, -1) if "更新" in hdr[i]), len(hdr) - 1)
        if price_idx is None or name_idx is None:
            continue
        for td in trows:
            if len(td) <= max(price_idx, name_idx):
                continue
            price = _parse_price_cell(td[price_idx])
            if price <= 0:
                stats["skip_price0"] += 1
                continue
            dt = _md_to_dt(_plain(td[date_idx]) if date_idx < len(td) else "", now)
            if not dt:
                stats["skip_nodate"] += 1
                continue
            raw_name = _plain(td[name_idx])
            jan = ""
            mj = re.search(r"JAN\s*[:：]\s*(\d+)", raw_name)
            if mj:
                jan = mj.group(1)
                raw_name = raw_name[:mj.start()].strip()
            name = re.sub(r"\s+", " ", raw_name).strip()
            if not name:
                continue
            cond = "未開封" if title == "one_piece" else "シュリンク有"
            base = name
            if "シュリンクなし" in name:
                cond = "シュリンク無"
                base = re.sub(r"[（(]?\s*シュリンクなし\s*[）)]?", "", name).strip()
            p = None
            if jan and jan in _JAN_BOX_MAP:
                cand = master.by_id.get(_JAN_BOX_MAP[jan])
                if cand and cand.get("t") == title and cand.get("y") == "box":
                    p = cand
            if p is None:
                p, why = match_sealed(master, title, base, kinds=("box",))
                if p is None:
                    stats["held_box_" + why] += 1
                    continue
            obs = dt.date().isoformat()
            posted = dt.isoformat(timespec="seconds")
            terms = ("おたちゅう秋葉原5号店 公式買取価格表「" + page_label + "」（"
                     + now.strftime("%Y-%m-%d %H:%M") + " 取得・更新日 " + dt.strftime("%Y-%m-%d")
                     + "）の掲載価格。店頭・宅配共通表示。状態・在庫により変動、受付は公式で要確認。"
                     + " 表記: " + name)
            row = _make_row(
                master, p["id"], shop=SHOP_OTACHU, region=REGION_TOKYO, method="both",
                price=price, condition=cond, source="otachu-akiba", url=page_url, terms=terms,
                observed=obs, checked_at=checked, posted=posted, unit="個",
                src_key="otachu-akiba:" + page_url + ":" + name, src_name=name)
            if row:
                rows.append(row)
                stats["box"] += 1
    return rows, stats


def collect_otachu_single(master, now):
    checked = now.isoformat(timespec="seconds")
    rows = []
    stats = collections.Counter()
    page_info = {}
    ok_pages = 0
    for key, path, title, label in OTACHU_PAGES_SINGLE:
        url = OTACHU_BASE + path
        try:
            raw, _ = http_get(url, timeout=60)
            html_text = raw.decode("utf-8", "replace")
            if title == "dragon_ball":
                prows, st = _parse_otachu_dbfw_page(master, html_text, url, label, now, checked)
            else:
                prows, st = _parse_otachu_single_page(master, html_text, url, label, title, now, checked)
            rows.extend(prows)
            stats.update(st)
            page_info[key] = {"rows": len(prows), "detail": dict(st)}
            ok_pages += 1
        except Exception as e:  # noqa: BLE001
            page_info[key] = {"error": str(e)[:160]}
    if ok_pages == 0:
        raise RuntimeError("otachu single: all pages failed")
    # 同一商品×条件で価格が割れたら保留
    pairs = collections.defaultdict(set)
    for r in rows:
        pairs[(r["product"], r["condition"])].add(r["price"])
    conflicts = {k for k, v in pairs.items() if len(v) > 1}
    if conflicts:
        stats["conflict_dropped"] = sum(1 for r in rows if (r["product"], r["condition"]) in conflicts)
        rows = [r for r in rows if (r["product"], r["condition"]) not in conflicts]
    good, bad = cs.finalize_rows(master, rows)
    return {"ok": True, "rows": good,
            "stats": {"rows": len(good), "rejected": len(bad), "pages": page_info,
                      "detail": dict(stats)}, "rejected": bad}


def collect_otachu_box(master, now):
    checked = now.isoformat(timespec="seconds")
    rows = []
    stats = collections.Counter()
    page_info = {}
    ok_pages = 0
    for key, path, title, label in OTACHU_PAGES_BOX:
        url = OTACHU_BASE + path
        try:
            raw, _ = http_get(url, timeout=60)
            html_text = raw.decode("utf-8", "replace")
            if key == "psa":
                prows, st = _parse_otachu_psa_page(master, html_text, url, label, now, checked)
            else:
                prows, st = _parse_otachu_box_page(master, html_text, url, label, title, now, checked)
            rows.extend(prows)
            stats.update(st)
            page_info[key] = {"rows": len(prows), "detail": dict(st)}
            ok_pages += 1
        except Exception as e:  # noqa: BLE001
            page_info[key] = {"error": str(e)[:160]}
    if ok_pages == 0:
        raise RuntimeError("otachu box: all pages failed")
    pairs = collections.defaultdict(set)
    for r in rows:
        pairs[(r["product"], r["condition"])].add(r["price"])
    conflicts = {k for k, v in pairs.items() if len(v) > 1}
    if conflicts:
        stats["conflict_dropped"] = sum(1 for r in rows if (r["product"], r["condition"]) in conflicts)
        rows = [r for r in rows if (r["product"], r["condition"]) not in conflicts]
    good, bad = cs.finalize_rows(master, rows)
    return {"ok": True, "rows": good,
            "stats": {"rows": len(good), "rejected": len(bad), "pages": page_info,
                      "detail": dict(stats)}, "rejected": bad}


# --------------------------------------------------------------------------- 買取ルデヤ
RUDEYA_CATS = [
    ("114", "pokemon", "ポケモンカード"),
    ("224", "one_piece", "ONE PIECE"),
    ("225", "dragon_ball", "ドラゴンボール"),
    ("116", "yu_gi_oh", "遊戯王"),
]


def _parse_rudeya_ts(html_text):
    m = re.search(r'<span class="cat-intro-time">\s*(\d{4})年(\d{1,2})月(\d{1,2})日\s*(\d{1,2})時(\d{1,2})分現在', html_text)
    if not m:
        return None
    y, mo, d, hh, mm = map(int, m.groups())
    return datetime(y, mo, d, hh, mm, tzinfo=JST)


def _parse_rudeya_items(html_text):
    out = []
    for a in re.findall(r'<article class="pgrid-card[^"]*"[^>]*>(.*?)</article>', html_text, re.S):
        nm = re.search(r'<a class="product-card-name-link"[^>]*>(.*?)</a>', a, re.S)
        pr = re.search(r'<span class="product-card-price-value">\s*([\d,]+)', a)
        memo = re.search(r'<span class="product-card-memo">(.*?)</span>', a, re.S)
        jan = re.search(r'JAN:\s*(\d+)', a)
        stopped = "お申込一時停止中" in a
        if not nm or not pr:
            continue
        out.append({
            "name": _plain(nm.group(1)),
            "price": int(pr.group(1).replace(",", "")),
            "memo": _plain(memo.group(1)) if memo else "",
            "jan": jan.group(1) if jan else "",
            "stopped": stopped,
        })
    return out


def collect_rudeya(master, now):
    checked = now.isoformat(timespec="seconds")
    rows = []
    stats = collections.Counter()
    page_info = {}
    ok_pages = 0
    for cid, title, label in RUDEYA_CATS:
        url = RUDEYA_BASE + cid
        try:
            raw, _ = http_get(url, timeout=60)
            html_text = raw.decode("utf-8", "replace")
            stamp = _parse_rudeya_ts(html_text)
            if not stamp:
                raise ValueError("timestamp missing")
            obs = stamp.date().isoformat()
            posted = stamp.isoformat(timespec="seconds")
            items = _parse_rudeya_items(html_text)
            seen = {}
            for it in items:
                if it["stopped"]:
                    stats["skip_stopped"] += 1
                    continue
                if "[カートン]" in it["name"] or "カートン" in it["name"] and "[BOX]" not in it["name"]:
                    stats["skip_carton"] += 1
                    continue
                key = it["name"]
                if key in seen:
                    if seen[key]["price"] != it["price"]:
                        stats["duplicate_conflict"] += 1
                    continue
                seen[key] = it
            n_rows = 0
            for it in seen.values():
                price = it["price"]
                if price <= 0:
                    stats["skip_price0"] += 1
                    continue
                memo = it["memo"]
                if re.search(r"ダンボール|段ボール|輸送箱|茶箱", memo):
                    if "未開封" in memo:
                        cond = "段ボール未開封"
                    else:
                        stats["held_special_condition"] += 1
                        continue
                else:
                    cond = "シュリンク有" if title == "pokemon" else "未開封"
                base = it["name"]
                p, why = match_sealed(master, title, base, kinds=("box",))
                if p is None and it["jan"] in _JAN_BOX_MAP:
                    cand = master.by_id.get(_JAN_BOX_MAP[it["jan"]])
                    if cand and cand.get("t") == title and cand.get("y") == "box":
                        p = cand
                if p is None:
                    stats["held_box_" + why] += 1
                    continue
                terms = ("買取ルデヤ公式買取価格表「" + label + "」（" + stamp.strftime("%Y-%m-%d %H:%M")
                         + " 現在）の掲載価格。店頭（池袋・秋葉原等）および郵送買取の表示。"
                         "状態・在庫で変動、受付は公式で要確認。 表記: " + it["name"])
                if memo:
                    terms += " 条件メモ: " + memo[:120]
                row = _make_row(
                    master, p["id"], shop=SHOP_RUDEYA, region=REGION_TOKYO, method="both",
                    price=price, condition=cond, source="kaitori-rudeya", url=url, terms=terms,
                    observed=obs, checked_at=checked, posted=posted, unit="個",
                    src_key="kaitori-rudeya:" + cid + ":" + it["name"], src_name=it["name"])
                if row:
                    rows.append(row)
                    n_rows += 1
                    stats["box"] += 1
            page_info[cid] = {"rows": n_rows, "items": len(items), "stamp": posted}
            ok_pages += 1
        except Exception as e:  # noqa: BLE001
            page_info[cid] = {"error": str(e)[:160]}
    if ok_pages == 0:
        raise RuntimeError("rudeya: all pages failed")

    pairs = collections.defaultdict(set)
    for r in rows:
        pairs[(r["product"], r["condition"])].add(r["price"])
    conflicts = {k for k, v in pairs.items() if len(v) > 1}
    if conflicts:
        stats["conflict_dropped"] = sum(1 for r in rows if (r["product"], r["condition"]) in conflicts)
        rows = [r for r in rows if (r["product"], r["condition"]) not in conflicts]
    good, bad = cs.finalize_rows(master, rows)
    return {"ok": True, "rows": good,
            "stats": {"rows": len(good), "rejected": len(bad), "pages": page_info,
                      "detail": dict(stats)}, "rejected": bad}


# --------------------------------------------------------------------------- カードラッシュ（ラッシュメディア）
CARDRUSH_TITLES = [
    ("onepiece", "one_piece", "ワンピース"),
    ("yugioh", "yu_gi_oh", "遊戯王"),
    ("dragon_ball", "dragon_ball", "ドラゴンボール"),
]


def _next_data_json(html_text):
    """Next.js の <script id="__NEXT_DATA__"> JSON を取り出す。"""
    i = html_text.find("__NEXT_DATA__")
    if i < 0:
        raise ValueError("__NEXT_DATA__ not found")
    j = html_text.find(">", i) + 1
    k = html_text.find("</script>", j)
    if j <= 0 or k < 0:
        raise ValueError("__NEXT_DATA__ script broken")
    return json.loads(html_text[j:k])


def _cardrush_fetch(slug):
    """カードラッシュ買取価格一覧を limit=1000 のページ単位で全件取得する。"""
    items = []
    page = 1
    last_page = 1
    while page <= CARDRUSH_MAX_PAGES:
        url = f"{CARDRUSH_BASE}{slug}/buying_prices?limit={CARDRUSH_LIMIT}&page={page}"
        raw, _ = http_get(url, timeout=90)
        d = _next_data_json(raw.decode("utf-8", "replace"))
        pp = ((d.get("props") or {}).get("pageProps") or {})
        got = pp.get("buyingPrices") or []
        if not isinstance(got, list):
            raise ValueError("cardrush: buyingPrices not list")
        items.extend(got)
        try:
            last_page = int(pp.get("lastPage") or 1)
        except Exception:  # noqa: BLE001
            last_page = page
        if not got or page >= last_page:
            break
        page += 1
        time.sleep(0.3)
    return items, last_page


def _iso_jst(s):
    t = str(s or "").strip()
    if not t:
        return None
    try:
        dt = datetime.fromisoformat(t.replace("Z", "+00:00"))
    except ValueError:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=JST)
    return dt.astimezone(JST).replace(microsecond=0)


def _cardrush_op_class(x):
    """カードラッシュ ワンピースの extra_difference・rarity → 版区分（NORM/PAR/SP）。判別不能は None。
    イラストレーター・金枠・フルアート・未開封・foil 等の接尾辞がある行は別版につき None（保留）。"""
    ed = str(x.get("extra_difference") or "").strip()
    rar = str(x.get("rarity") or "").strip()
    r = cs.N(rar).upper().replace(" ", "")
    parts = [p.strip() for p in re.split(r"/", ed) if p.strip()]
    if ed:
        if any(p.upper() == "SP" for p in parts):
            return "SP"
        if parts and parts[0] == "パラレル":
            pass
        else:
            return None
    if r in ("-", "", "–"):
        return None
    if "/" in r:
        _a, b = r.split("/", 1)
        if b == "P":
            return "PAR"
        if b == "SP":
            return "SP"
        return None
    if r == "SP":
        return "SP"
    if re.fullmatch(r"(C|UC|R|SR|SEC|L|TR)", r):
        if any(p == "パラレル" for p in parts):
            return "PAR"
        return "NORM"
    return None


def _resolve_cardrush_onepiece(master, x, multi=False):
    cd = str(x.get("model_number") or "").strip()
    vc = _cardrush_op_class(x)
    return _resolve_op_source(master, cd, str(x.get("name") or ""), vc, multi=multi)


def _resolve_cardrush_yugioh(master, x):
    """カードラッシュ 遊戯王: 型番+カード名+レアリティ+版区分が一意一致するときだけ確定（曖昧は保留）。"""
    cd = cs.code_norm(str(x.get("model_number") or "").strip())
    if not cd:
        return None
    p, _why = _resolve_ygo_single_diag(master, str(x.get("name") or ""),
                                       str(x.get("rarity") or ""), cd)
    return p


def _parse_cardrush_items(master, items, title, label, url, now, checked):
    rows = []
    stats = collections.Counter()
    op_multi = set()
    if title == "one_piece":
        seen = collections.defaultdict(set)
        for x in items:
            vc = _cardrush_op_class(x)
            mn = str(x.get("model_number") or "").strip()
            if vc in ("NORM", "PAR", "SP") and mn and mn not in ("-", "–", "—") and not re.search(r"[\[\(（]", mn):
                seen[(cs.code_norm(mn), vc)].add(cs.compact(str(x.get("name") or "")))
        op_multi = {k for k, v in seen.items() if len(v) > 1}
    for x in items:
        try:
            amt = int(x.get("amount") or 0)
        except Exception:  # noqa: BLE001
            amt = 0
        if amt <= 0:
            stats["skip_price0"] += 1
            continue
        pc = str(x.get("product_category") or "")
        if pc and pc != "シングル":
            stats["skip_not_single"] += 1
            continue
        if title == "yu_gi_oh" and str(x.get("display_category") or "") == "ラッシュデュエル":
            stats["skip_rush"] += 1
            continue
        mn = str(x.get("model_number") or "").strip()
        if not mn or mn in ("-", "–", "—"):
            stats["skip_nocode"] += 1
            continue
        if re.search(r"[\[\(（]", mn):
            stats["skip_annotated_model"] += 1
            continue  # [OP05]・(PRB01版) 等の再録・版注記付き型番は別版につき保留
        if title == "one_piece":
            cd0 = cs.code_norm(mn)
            multi = (cd0, _cardrush_op_class(x)) in op_multi
            p = _resolve_cardrush_onepiece(master, x, multi=multi)
        elif title == "dragon_ball":
            p, db_why = _resolve_cardrush_db(master, x)
            if not p:
                stats["held_db_" + db_why] += 1
        else:
            p = _resolve_cardrush_yugioh(master, x)
        if not p:
            stats["held_single"] += 1
            continue
        dt = _iso_jst(x.get("updated_at")) or now
        obs = dt.date().isoformat()
        posted = dt.isoformat(timespec="seconds")
        name = cs.N(x.get("name") or "")
        rar = str(x.get("rarity") or "").strip()
        ed = str(x.get("extra_difference") or "").strip()
        shown = " / ".join(v for v in (name, rar, ed) if v)
        terms = ("カードラッシュ（ラッシュメディア）公式買取価格一覧「" + label + "」（"
                 + now.strftime("%Y-%m-%d %H:%M") + " 取得・掲載更新 " + dt.strftime("%Y-%m-%d %H:%M")
                 + "）の掲載価格。状態・在庫・受付は公式で要確認。 表記: " + shown)
        row = _make_row(
            master, p["id"], shop=SHOP_CARDRUSH, region=REGION_UNKNOWN, method="mail_in",
            price=amt, condition=((cs.N(p.get("cond") or "") or "通常") if title == "dragon_ball" else "通常"),
            source="cardrush-media", url=url, terms=terms,
            observed=obs, checked_at=checked, posted=posted, unit="枚",
            src_key="cardrush-media:" + str(x.get("id")), src_name=shown)
        if row:
            rows.append(row)
            stats["single"] += 1
    return rows, stats


def collect_cardrush(master, now):
    checked = now.isoformat(timespec="seconds")
    rows = []
    stats = collections.Counter()
    info = {}
    ok = 0
    for slug, title, label in CARDRUSH_TITLES:
        url = CARDRUSH_BASE + slug + "/buying_prices"
        try:
            items, last_page = _cardrush_fetch(slug)
            if not items:
                raise RuntimeError("cardrush: empty items")
            got, st = _parse_cardrush_items(master, items, title, label, url, now, checked)
            rows.extend(got)
            stats.update(st)
            info[slug] = {"fetched": len(items), "rows": len(got), "lastPage": last_page, "detail": dict(st)}
            ok += 1
        except Exception as e:  # noqa: BLE001
            info[slug] = {"error": str(e)[:160]}
    if ok == 0:
        raise RuntimeError("cardrush: all titles failed")
    pairs = collections.defaultdict(set)
    for r in rows:
        pairs[(r["product"], r["condition"])].add(r["price"])
    conflicts = {k for k, v in pairs.items() if len(v) > 1}
    if conflicts:
        stats["conflict_dropped"] = sum(1 for r in rows if (r["product"], r["condition"]) in conflicts)
        rows = [r for r in rows if (r["product"], r["condition"]) not in conflicts]
    good, bad = cs.finalize_rows(master, rows)
    return {"ok": True, "rows": good,
            "stats": {"rows": len(good), "rejected": len(bad), "titles": info,
                      "detail": dict(stats)}, "rejected": bad}


# --------------------------------------------------------------------------- BIGWEB API（ワンピース買取）
def _bigweb_fetch():
    """BIGWEB 公式通販 買取API（100件/ページ）を全ページ取得する。"""
    items = []
    page = 1
    page_count = 1
    hdrs = {"Origin": "https://www.bigweb.co.jp", "Referer": BIGWEB_URL}
    while page <= 40:
        url = f"{BIGWEB_API}&page={page}"
        raw, _ = http_get(url, timeout=45, headers=hdrs)
        d = json.loads(raw.decode("utf-8", "replace"))
        if not d.get("success"):
            raise ValueError("bigweb: api not success")
        batch = d.get("items") or []
        items.extend(batch)
        try:
            page_count = int(((d.get("pagenate") or {}).get("pageCount")) or 1)
        except Exception:  # noqa: BLE001
            page_count = page
        if not batch or page >= page_count:
            break
        page += 1
        time.sleep(0.15)
    return items, page_count


def _bigweb_code(x):
    c = str(x.get("comment") or "").strip()
    m = re.match(r"^([A-Za-z0-9]+-[A-Za-z0-9]+)", c)
    return cs.code_norm(m.group(1)) if m else ""


def _bigweb_class(x):
    """BIGWEB の fname【…】・rarity → 版区分（NORM/PAR/SP）。判別不能・コミパラ・ドン・その他は None。"""
    fn = str(x.get("fname") or "").strip()
    rar = str((x.get("rarity") or {}).get("slip") or "").strip()
    if "ドン" in fn or "ドン" in rar:
        return None
    if fn:
        if "コミパラ" in fn:
            return None  # コミパラは公式拡張で区分を確認できないため保留
        if "SP" in fn:
            return "SP"
        if "/P" in fn or "パラレル" in fn:
            return "PAR"
        return None  # ※注記付き fname・金枠・TR 等は版を特定できない
    r = cs.N(rar).upper()
    if r in ("シークレット", "SR", "L", "R", "C", "UC", "SEC"):
        return "NORM"
    return None


def _resolve_bigweb_onepiece(master, x, multi=False):
    cd = _bigweb_code(x)
    vc = _bigweb_class(x)
    return _resolve_op_source(master, cd, str(x.get("name") or ""), vc, multi=multi)


def _parse_bigweb_items(master, items, now, checked):
    rows = []
    stats = collections.Counter()
    obs = now.date().isoformat()
    posted = checked
    op_multi = set()
    seen = collections.defaultdict(set)
    for x in items:
        vc0 = _bigweb_class(x)
        cd0 = _bigweb_code(x)
        if vc0 in ("NORM", "PAR", "SP") and cd0:
            seen[(cd0, vc0)].add(cs.compact(str(x.get("name") or "")))
    op_multi = {k for k, v in seen.items() if len(v) > 1}
    for x in items:
        try:
            amt = int(x.get("price") or 0)
        except Exception:  # noqa: BLE001
            amt = 0
        if amt <= 0:
            stats["skip_price0"] += 1
            continue
        if x.get("is_sold_out"):
            stats["skip_sold_out"] += 1
            continue
        p = _resolve_bigweb_onepiece(master, x, multi=(_bigweb_code(x), _bigweb_class(x)) in op_multi)
        if not p:
            stats["held_single"] += 1
            continue
        name = cs.N(x.get("name") or "")
        fn = str(x.get("fname") or "").strip()
        rar = str((x.get("rarity") or {}).get("slip") or "").strip()
        code = _bigweb_code(x)
        shown = " ".join(v for v in (name, fn, rar, code) if v)
        terms = ("BIGWEB公式通販 買取価格（api.bigweb.co.jp game_id=177 is_purchase=1 を "
                 + now.strftime("%Y-%m-%d %H:%M") + " 取得）の掲載価格。状態・在庫・受付は公式で要確認。 表記: " + shown)
        row = _make_row(
            master, p["id"], shop=SHOP_BIGWEB, region=REGION_UNKNOWN, method="mail_in",
            price=amt, condition="通常", source="bigweb-api", url=BIGWEB_URL, terms=terms,
            observed=obs, checked_at=checked, posted=posted, unit="枚",
            src_key="bigweb-api:" + str(x.get("id")), src_name=shown)
        if row:
            rows.append(row)
            stats["single"] += 1
    return rows, stats


def collect_bigweb(master, now):
    checked = now.isoformat(timespec="seconds")
    items, page_count = _bigweb_fetch()
    if not items:
        raise RuntimeError("bigweb: empty items")
    rows, stats = _parse_bigweb_items(master, items, now, checked)
    pairs = collections.defaultdict(set)
    for r in rows:
        pairs[(r["product"], r["condition"])].add(r["price"])
    conflicts = {k for k, v in pairs.items() if len(v) > 1}
    if conflicts:
        stats["conflict_dropped"] = sum(1 for r in rows if (r["product"], r["condition"]) in conflicts)
        rows = [r for r in rows if (r["product"], r["condition"]) not in conflicts]
    good, bad = cs.finalize_rows(master, rows)
    return {"ok": True, "rows": good,
            "stats": {"rows": len(good), "rejected": len(bad),
                      "pages": page_count, "detail": dict(stats)}, "rejected": bad}


# =========================================================================== UNION ARENA 公式シングル（ua:card:*）
# 2026-12-23 追加: market-data.js に昇格した UA 公式カード 11,652件（id: ua:card:<公式型番>）へ、
# フルアヘッド / ローリエ本舗 AKIHABARA本店 / トレカライン / PRICE BASE の UA 買取表を突合する。
#
# 誤爆ゼロ方針:
#   * (c, r) で variant が一意に決まる行だけ採用する。
#   * ★付きレアリティ（SR★ 等）はパラレル版のレアリティなので、通常版へフォールバックしない。
#   * UAPR プロモの通常版・_p1 は同じレアリティ（OBC/UR/C/U、APは空欄）で (c,r) が割れるため、
#     パラレル明示（【パラレル】/-p）が無い限り保留する。
#   * AP★（直筆・シリアル系の★型番）は公式マスターに★型番があるもの（限定AP★54件）だけ一致させる。
#   * カード名がマスターと明確に食い違う行は保留（誤った行の取り込み防止）。
UA_OFFICIAL_PREFIX = "ua:card:"
_UA_VS_RE = re.compile("[\ufe00-\ufe0f\U000E0100-\U000E01EF]")
_UA_OK = {"exact_cr", "parallel_cr", "star_card", "suffix", "parallel_by_base_rarity"}

SHOP_FULLAHEAD = "フルアヘッド(郵送買取)"
SHOP_LAURIER = "ローリエ本舗 AKIHABARA本店"
SHOP_TORECALINE = "トレカライン オタロード店【総合フロア】"
SHOP_PRICEBASE = "PRICE BASE"
SHOP_PRICEBASE_ALT = "PRICE BASE"  # market-data.js shops 既存表記

FULLAHEAD_PAGE = "https://fullahead-buy.com/shopbrand/ua/"
FULLAHEAD_RECORDS = ("https://fullahead-buy.com/wp-content/themes/fullahead_purchasing/"
                     "include/system/fetchRecords.php")
# フルアヘッド公式サイトの公開JS（getProductRecords.js）に埋め込まれた読取専用トークン。
_FULLAHEAD_APP = "38"
_FULLAHEAD_TOKEN = "xqpvNRbbpEDRl3F6XroxSvXrYJS9SRnmm7bsJ8Ad"
_FULLAHEAD_QUERY = '(CATEGORY_PATH_1 = "ユニオンアリーナ") and PURCHASE_PRICE > 0 and VALID_INVALID in ("有効")'
_FULLAHEAD_FIELDS = [
    "ORGIN_CODE", "CATEGORY_CODE_MAKESHOP", "CATEGORY_PATH_MAKESHOP", "CATEGORY_CODE_KINTONE",
    "CATEGORY_PATH_KINTONE", "PRODUCT_NAME", "PURCHASE_PRICE", "VALID_INVALID",
    "PURCHASE_STRONG_PRODUCT", "IMAGE_PATH", "PRICE_CHANGE_EXAGGRATION_DATE", "MEMO",
    "CATEGORY_PATH_1", "CATEGORY_PATH_2", "CATEGORY_PATH_3", "ORDER", "$id",
]
FULLAHEAD_CONFLICT_RE = re.compile(r"買取停止")

LAURIER_PAGE = "https://laurier-shop.com/honten/ua/"
LAURIER_API_PARAM = "uahonten"

TORECALINE_API = "https://torecaline.com/api/apps/dete/card-buyback-state"
TORECALINE_PAGE = "https://torecaline.com/apps/dete/public.html"

PRICEBASE_PAGE = "https://price-base.com/useful/unionarena-kaitorilist"
PRICEBASE_AJAX = "https://price-base.com/useful/wp-admin/admin-ajax.php"
PRICEBASE_FIELD = "12"


def _ua_sq(x):
    x = _UA_VS_RE.sub("", cs.N(x or ""))
    return re.sub(r"[\s\u3000・「」『』（）()【】\[\]/／\-–—’'!！?？：:・,、。.〜~]", "", x).lower()


def _ua_rar_norm(r):
    r = cs.N(r or "").replace("☆", "★").replace(" ", "")
    if r in ("なし", "－", "-", "AP", "アクションポイント", "アクションポイントカード"):
        return ""
    return r


def _ua_index(master):
    idx = getattr(master, "_ua_idx", None)
    if idx:
        return idx
    by_c = collections.defaultdict(list)
    by_suffix = collections.defaultdict(set)
    by_cardno = {}
    for p in master.market_products:
        if p.get("t") != "union_arena" or p.get("y") != "single":
            continue
        if not str(p.get("id", "")).startswith(UA_OFFICIAL_PREFIX):
            continue
        c = cs.N(p.get("c") or "").upper().replace(" ", "")
        by_c[c].append(p)
        if "/" in c:
            by_suffix[c.split("/", 1)[1]].add(c)
        by_cardno[cs.N(str(p["id"])[len(UA_OFFICIAL_PREFIX):]).upper()] = p
    idx = {"by_c": dict(by_c), "by_suffix": {k: sorted(v) for k, v in by_suffix.items()},
           "by_cardno": by_cardno}
    master._ua_idx = idx
    return idx


def _ua_name_ok(p, src_name):
    """カード名の確認。レアリティなし（AP等）は店舗側の呼び方が揺れるためスキップ。"""
    if cs.N(p.get("r")) == "" or not src_name:
        return True
    a = _ua_sq(p.get("n"))
    b = _ua_sq(src_name)
    if not a or not b:
        return True
    return a == b or a in b or b in a


def resolve_ua_single(master, model, rarity, par_flag=False, src_name=""):
    """UA公式シングル1件へ厳密に解決する。戻り値 (product or None, status)。"""
    idx = _ua_index(master)
    by_c, by_suffix, by_cardno = idx["by_c"], idx["by_suffix"], idx["by_cardno"]
    model = cs.N(model or "").replace(" ", "").upper().rstrip(".")
    if not model:
        return None, "no_model"
    rar = _ua_rar_norm(rarity)

    def suffix_cands(model_):
        if "/" in model_:
            return None, "no_model"
        cs_ = by_suffix.get(model_, [])
        if len(cs_) == 1:
            return by_c[cs_[0]], "suffix"
        return None, ("suffix_ambig" if cs_ else "no_model")

    if rar == "AP★":
        cand = None
        if "★" in model and model in by_cardno:
            cand = by_cardno[model]
        elif model + "★" in by_cardno:
            cand = by_cardno[model + "★"]
        elif model in by_c:
            stars = [p for p in by_c[model] if "★" in str(p.get("id"))]
            if len(stars) == 1:
                cand = stars[0]
        if cand:
            return cand, "star_card"
        return None, "no_star_card"

    if rar.endswith("★"):
        cands = by_c.get(model)
        src = "c"
        if cands is None:
            cands, src = suffix_cands(model)
            if cands is None:
                return None, src
        f = [p for p in cands if cs.N(p.get("r")).upper() == rar]
        if len(f) == 1:
            return f[0], ("suffix" if src == "suffix" else "exact_cr")
        if len(f) > 1:
            return None, "ambig_cr"
        return None, "no_rarity_match"

    if rar == "":
        if model.endswith("★") and model in by_cardno:
            return by_cardno[model], "star_card"
        cands = by_c.get(model)
        src = "c"
        if cands is None:
            cands, src = suffix_cands(model)
            if cands is None:
                return None, src
        f = [p for p in cands if cs.N(p.get("r")) == ""]
        if len(f) == 1:
            p = f[0]
            if par_flag and p.get("variant") == "base":
                pc = [x for x in cands if x.get("variant") != "base"]
                if len(pc) == 1:
                    return pc[0], "parallel_cr"
                return None, "parallel_unresolved"
            return p, ("suffix" if src == "suffix" else "exact_cr")
        if len(f) > 1:
            if par_flag:
                pc = [p for p in f if p.get("variant") != "base"]
                if len(pc) == 1:
                    return pc[0], "parallel_cr"
            return None, "ambig_cr"
        return None, "no_rarity_match"

    # 通常レアリティ（★なし）
    cands = by_c.get(model)
    src = "c"
    if cands is None:
        cands, src = suffix_cands(model)
        if cands is None:
            return None, src
    exact = [p for p in cands if cs.N(p.get("r")).upper() == rar]
    if len(exact) == 1:
        p = exact[0]
        if par_flag and p.get("variant") == "base":
            pc = [x for x in cands if x.get("variant") != "base"]
            if len(pc) == 1:
                return pc[0], "parallel_cr"
            return None, "parallel_unresolved"
        return p, ("suffix" if src == "suffix" else "exact_cr")
    if len(exact) > 1:
        if par_flag:
            pc = [p for p in exact if p.get("variant") != "base"]
            if len(pc) == 1:
                return pc[0], "parallel_cr"
            return None, "ambig_cr"
        return None, "ambig_cr"
    if par_flag:
        pc = [p for p in cands if p.get("variant") != "base" and cs.N(p.get("r")).rstrip("★") == rar]
        if len(pc) == 1:
            return pc[0], "parallel_by_base_rarity"
        return None, ("parallel_ambig" if len(pc) > 1 else "parallel_no_rarity")
    return None, "no_rarity_match"


def resolve_ua_models(master, models, rarity, par_flag=False, src_name=""):
    """複数候補の型番表記（ローリエの UAPB,PR/ → UAPR/ と UAPB/）を試し、1商品に確定したときだけ返す。"""
    hits = {}
    statuses = []
    for mv in models:
        p, code = resolve_ua_single(master, mv, rarity, par_flag, src_name)
        statuses.append(code)
        if p:
            hits[p["id"]] = p
    if len(hits) == 1:
        p = next(iter(hits.values()))
        if not _ua_name_ok(p, src_name):
            return None, "name_mismatch"
        return p, ("multi_model_ok" if len(models) > 1 else statuses[0])
    if len(hits) > 1:
        return None, "multi_model_ambig"
    for s in statuses:
        if s not in ("none", "no_model"):
            return None, s
    return None, (statuses[0] if statuses else "none")


def _ua_make_row(master, p, *, shop, region, method, price, source, url, terms, observed, checked_at,
                 posted=None, condition=None):
    cond = condition or cs.N(p.get("cond") or "通常") or "通常"
    return _make_row(
        master, p["id"], shop=shop, region=region, method=method, price=int(price), condition=cond,
        source=source, url=url, terms=terms, observed=observed, checked_at=checked_at,
        posted=posted, unit="枚")


def _ua_conflict_filter(rows, stats):
    """同一 (product, shop, condition) で価格が割れた行は両方保留（誤った方を選ばない）。"""
    pairs = collections.defaultdict(set)
    for r in rows:
        pairs[(r["product"], r["shop"], r["condition"])].add(r["price"])
    conflicts = {k for k, v in pairs.items() if len(v) > 1}
    if conflicts:
        stats["conflict_dropped"] += sum(1 for r in rows if (r["product"], r["shop"], r["condition"]) in conflicts)
        rows = [r for r in rows if (r["product"], r["shop"], r["condition"]) not in conflicts]
    return rows


# --------------------------------------------------------------------------- ① フルアヘッド（UAシングル・郵送）
def _fh_val(rec, key):
    v = rec.get(key)
    if isinstance(v, dict) and "value" in v:
        return v.get("value")
    return v


def _fullahead_fetch(query=None):
    recs = []
    last = -1
    pages = 0
    q = query or _FULLAHEAD_QUERY
    while pages < 60:
        params = [("app", _FULLAHEAD_APP), ("query", q),
                  ("apiToken", _FULLAHEAD_TOKEN), ("lastRecId", str(last))]
        params += [("fields[]", f) for f in _FULLAHEAD_FIELDS]
        qs = urllib.parse.urlencode(params)
        raw, _hd = http_get(FULLAHEAD_RECORDS + "?" + qs, limit=24_000_000, timeout=45)
        d = json.loads(raw.decode("utf-8", "replace"))
        batch = ((d.get("json") or {}).get("records")) or []
        pages += 1
        if not batch:
            break
        recs.extend(batch)
        ids = []
        for x in batch:
            try:
                ids.append(int(str(_fh_val(x, "$id") or "-1")))
            except Exception:  # noqa: BLE001
                pass
        if ids:
            last = max(ids)
        if len(batch) < 500:
            break
    return recs, pages


_FH_TOKEN_RE = re.compile(r"[A-Z0-9]{2,10}/[A-Z0-9_]+(?:-[A-Z0-9]+)+★?(?:_p\d)?|[A-Z0-9]{2,10}/[A-Z0-9]+_[A-Z0-9]+")
_FH_RARE_RE = re.compile(r"(Pc(?:C|R|SR|U)★*|OBC|UR|SR★*|R★*|U★*|C★*|AP★?|SP|PR)\s*$")


def _parse_fullahead_ua(master, recs, now, checked):
    rows = []
    stats = collections.Counter()
    obs = now.date().isoformat()
    terms_base = ("フルアヘッド公式UA買取価格表（郵送・全国・" + obs +
                  "取得）。12/25 14:00〜1/4は買取申込停止の告知あり。状態・枚数で減額あり。")
    for rec in recs:
        nm = cs.N(_fh_val(rec, "PRODUCT_NAME") or "")
        try:
            price = int(str(_fh_val(rec, "PURCHASE_PRICE") or "0").replace(",", ""))
        except Exception:  # noqa: BLE001
            price = 0
        if price <= 0:
            stats["skip_price0"] += 1
            continue
        stats["fetched"] += 1
        par_flag = ("【パラレル】" in nm) or str(_fh_val(rec, "ORGIN_CODE") or "").endswith("-p")
        m = _FH_TOKEN_RE.search(nm)
        if not m:
            stats["held_no_model"] += 1
            continue
        model = m.group(0)
        tail = nm[m.end():].strip()
        tail_clean = re.sub(r"【[^】]*】", " ", tail).strip()
        rm = _FH_RARE_RE.search(tail_clean)
        if rm:
            rarity = rm.group(1)
            cname = tail_clean[:rm.start()].strip()
        else:
            rarity = "AP" if "アクションポイント" in nm else ""
            cname = tail_clean
        p, code = resolve_ua_single(master, model, rarity, par_flag, cname)
        if p and not _ua_name_ok(p, cname):
            p, code = None, "name_mismatch"
        if not p:
            stats["held_" + code] += 1
            continue
        row = _ua_make_row(
            master, p, shop=SHOP_FULLAHEAD, region="全国", method="mail_in", price=price,
            source="fullahead-web", url=FULLAHEAD_PAGE, terms=terms_base,
            observed=obs, checked_at=checked)
        if row:
            rows.append(row)
            stats["matched"] += 1
    return rows, stats


def collect_fullahead(master, now):
    checked = now.isoformat(timespec="seconds")
    recs, pages = _fullahead_fetch()
    db_recs, db_pages = _fullahead_fetch(_FULLAHEAD_DB_QUERY)
    if not recs and not db_recs:
        # 年末年始の買取停止等で0件のときは既存行を消さず安全スキップ
        return {"ok": False, "skipped": True, "reason": "fullahead: 0 records (safe skip)",
                "rows": [], "stats": {"rows": 0, "pages": pages, "db_pages": db_pages}, "rejected": []}
    rows, stats = _parse_fullahead_ua(master, recs, now, checked) if recs else ([], collections.Counter())
    db_rows, db_stats = _parse_fullahead_db(master, db_recs, now, checked) if db_recs else ([], collections.Counter())
    stats.update({"db_" + k: v for k, v in db_stats.items()})
    rows = rows + db_rows
    rows = _ua_conflict_filter(rows, stats)
    good, bad = cs.finalize_rows(master, rows)
    stats["rejected"] = len(bad)
    return {"ok": True, "rows": good,
            "stats": {"rows": len(good), "rejected": len(bad), "pages": pages, "db_pages": db_pages,
                      "ua_records": len(recs), "db_records": len(db_recs),
                      "db_skipped": (not db_recs), "detail": dict(stats)},
            "rejected": bad}


# --------------------------------------------------------------------------- ② ローリエ本舗 AKIHABARA本店（UAシングル）
def _laurier_fetch():
    html_text = http_get(LAURIER_PAGE, timeout=40)[0].decode("utf-8", "replace")
    m = re.search(r"API_URL\s*=\s*['\"]([^'\"]+)['\"]", html_text)
    if not m:
        raise RuntimeError("laurier: API_URL not found")
    api_url = m.group(1)
    sep = "&" if "?" in api_url else "?"
    raw, _hd = http_get(api_url + sep + "api=" + LAURIER_API_PARAM, timeout=45)
    return json.loads(raw.decode("utf-8", "replace"))


def _parse_laurier_ua(master, data, now, checked):
    rows = []
    stats = collections.Counter()
    up = str(data.get("updated") or "").strip()
    stamp = None
    if up:
        try:
            stamp = datetime.fromisoformat(up.replace("Z", "+00:00")).astimezone(JST)
        except Exception:  # noqa: BLE001
            stamp = None
    obs = stamp.date().isoformat() if stamp else now.date().isoformat()
    posted = stamp.isoformat(timespec="seconds") if stamp else checked
    terms_base = ("ローリエ本舗 AKIHABARA本店 公式UA買取表（更新 " +
                  (stamp.strftime("%Y-%m-%d %H:%M") + " JST" if stamp else obs) +
                  "）。店頭・秋葉原。状態・在庫で変動あり。")
    cards = data.get("cards") or {}
    for _title, items in cards.items():
        for r in (items or []):
            if not isinstance(r, (list, tuple)) or len(r) < 4:
                stats["skip_row"] += 1
                continue
            name, rarity, model, price = (list(r) + ["", "", "", 0])[:4]
            try:
                amt = int(price or 0)
            except Exception:  # noqa: BLE001
                amt = 0
            if amt <= 0:
                stats["skip_price0"] += 1
                continue
            stats["fetched"] += 1
            models = []
            mdel = str(model or "").strip()
            if mdel.startswith("UAPB,PR/"):
                rest = mdel[len("UAPB,PR/"):]
                models = ["UAPR/" + rest, "UAPB/" + rest]
            else:
                models = [mdel.replace(",", "")]
            p, code = resolve_ua_models(master, models, rarity, False, str(name or ""))
            if not p:
                stats["held_" + code] += 1
                continue
            row = _ua_make_row(
                master, p, shop=SHOP_LAURIER, region=REGION_TOKYO, method="bring_in", price=amt,
                source="laurier-honten", url=LAURIER_PAGE,
                terms=terms_base,
                observed=obs, checked_at=checked)
            if row:
                rows.append(row)
                stats["matched"] += 1
    return rows, stats


def collect_laurier(master, now):
    checked = now.isoformat(timespec="seconds")
    data = _laurier_fetch()
    if not (data.get("cards") or {}):
        return {"ok": False, "skipped": True, "reason": "laurier: empty cards (safe skip)",
                "rows": [], "stats": {"rows": 0}, "rejected": []}
    rows, stats = _parse_laurier_ua(master, data, now, checked)
    rows = _ua_conflict_filter(rows, stats)
    good, bad = cs.finalize_rows(master, rows)
    stats["rejected"] = len(bad)
    return {"ok": True, "rows": good,
            "stats": {"rows": len(good), "rejected": len(bad), "updated": data.get("updated"),
                      "titles": len(data.get("cards") or {}), "detail": dict(stats)},
            "rejected": bad}


# --------------------------------------------------------------------------- ③ トレカライン（UAシングル）
def _torecaline_fetch():
    raw, _hd = http_get(TORECALINE_API, timeout=80, limit=40_000_000)
    return json.loads(raw.decode("utf-8", "replace"))


def _parse_torecaline_ua(master, data, now, checked):
    rows = []
    stats = collections.Counter()
    cards = ((data.get("data") or {}).get("cards")) or []
    terms_base = ("トレカライン公式UA買取表（ベータ版・大阪オタロード店・" + now.date().isoformat() +
                  "取得）。状態・在庫で変動あり。")
    for x in cards:
        if x.get("category") != "ユニオンアリーナ":
            continue
        stats["ua_rows"] += 1
        gr = cs.N(x.get("grade") or "")
        if gr in ("PSA10", "BOX"):
            stats["skip_grade_" + gr] += 1
            continue
        try:
            amt = int(x.get("price") or 0)
        except Exception:  # noqa: BLE001
            amt = 0
        if amt <= 0:
            stats["skip_price0"] += 1
            continue
        stats["fetched"] += 1
        model = cs.N(x.get("model") or "")
        rar = x.get("rarity") or ""
        name = str(x.get("name") or "")
        p, code = resolve_ua_single(master, model, rar, False, name)
        if p and not _ua_name_ok(p, name):
            p, code = None, "name_mismatch"
        if not p:
            stats["held_" + code] += 1
            continue
        cond = "未開封" if gr == "未開封品" else None
        up = str(x.get("updatedAtIso") or "")
        obs = up if re.match(r"^\d{4}-\d{2}-\d{2}$", up) else now.date().isoformat()
        term = terms_base + ("（表記: 未開封品）" if cond else "")
        row = _ua_make_row(
            master, p, shop=SHOP_TORECALINE, region="大阪", method="bring_in", price=amt,
            source="torecaline-web", url=TORECALINE_PAGE, terms=term,
            observed=obs, checked_at=checked, condition=cond)
        if row:
            rows.append(row)
            stats["matched"] += 1
    return rows, stats


def collect_torecaline(master, now):
    checked = now.isoformat(timespec="seconds")
    data = _torecaline_fetch()
    if not ((data.get("data") or {}).get("cards")):
        return {"ok": False, "skipped": True, "reason": "torecaline: empty cards (safe skip)",
                "rows": [], "stats": {"rows": 0}, "rejected": []}
    rows, stats = _parse_torecaline_ua(master, data, now, checked)
    db_rows, db_stats = _parse_torecaline_db(master, data, now, checked)
    stats.update({"db_" + k: v for k, v in db_stats.items()})
    rows = rows + db_rows
    rows = _ua_conflict_filter(rows, stats)
    good, bad = cs.finalize_rows(master, rows)
    stats["rejected"] = len(bad)
    return {"ok": True, "rows": good,
            "stats": {"rows": len(good), "rejected": len(bad),
                      "updated": (data.get("data") or {}).get("updated"), "detail": dict(stats)},
            "rejected": bad}


# --------------------------------------------------------------------------- ④ PRICE BASE（UAシングル・宅配買取）
def _http_post(url, form, *, timeout=TIMEOUT, limit=8_000_000, retries=2):
    last = None
    body = urllib.parse.urlencode(form).encode("utf-8")
    headers = dict(HDR)
    headers.update({"Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
                    "X-Requested-With": "XMLHttpRequest", "Accept": "*/*"})
    for i in range(retries + 1):
        try:
            req = urllib.request.Request(url, data=body, headers=headers, method="POST")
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


def _pricebase_packs(page_url=None):
    html_text = http_get(page_url or PRICEBASE_PAGE, timeout=50, limit=8_000_000)[0].decode("utf-8", "replace")
    packs = []
    seen = set()
    for m in re.finditer(r'class="pack-section[^"]*"\s+data-pack="([^"]+)"\s+data-field="(\d+)"', html_text):
        pack, field = m.group(1), m.group(2)
        if pack not in seen:
            seen.add(pack)
            packs.append((pack, field))
    return packs


def _pricebase_fetch_pack(pack, field):
    raw = _http_post(PRICEBASE_AJAX, {"action": "pb_card_all_v2_load_pack", "field_number": field,
                                      "pack": pack}, timeout=45)
    return raw.decode("utf-8", "replace")


def _parse_pricebase_html(pack, html_frag):
    out = []
    for li in re.findall(r"<li[^>]*>(.*?)</li>", html_frag, re.S):
        mt = re.search(r'class="price-list-title">(.*?)</p>', li, re.S)
        if not mt:
            continue
        name = H.unescape(re.sub(r"<[^>]+>", "", mt.group(1))).strip()
        mm = re.search(r'class="price-list-meta"[^>]*>(.*?)</p>', li, re.S)
        meta = H.unescape(re.sub(r"<[^>]+>", "", mm.group(1))).strip() if mm else ""
        mp = re.search(r'class="price-list-price"[^>]*>(.*?)</p>', li, re.S)
        price_raw = H.unescape(re.sub(r"<[^>]+>", "", mp.group(1))).strip() if mp else ""
        pd = re.search(r'class="price-list-date"[^>]*>(.*?)</p>', li, re.S)
        date_raw = H.unescape(re.sub(r"<[^>]+>", "", pd.group(1))).strip() if pd else ""
        pm = re.search(r"([0-9,]+)", price_raw.replace("￥", "").replace("¥", ""))
        price = int(pm.group(1).replace(",", "")) if pm else 0
        dm = re.search(r"(\d{4})年(\d{1,2})月(\d{1,2})日", date_raw)
        obs = ("%s-%02d-%02d" % (dm.group(1), int(dm.group(2)), int(dm.group(3)))) if dm else ""
        out.append({"pack": pack, "name": name, "meta": meta, "price": price, "date": obs})
    return out


def _parse_pricebase_ua(master, items, now, checked):
    rows = []
    stats = collections.Counter()
    terms_base = ("PRICE BASE公式UA宅配買取表（" + now.date().isoformat() +
                  "現在・郵送/全国）。")
    for x in items:
        stats["fetched"] += 1
        if x["price"] <= 0:
            stats["skip_price0"] += 1
            continue
        meta = cs.N(x.get("meta") or "").strip()
        toks = meta.split()
        if not toks:
            stats["held_no_model"] += 1
            continue
        if len(toks) >= 2 and "/" in toks[-1]:
            model = toks[-1]
            rarity = " ".join(toks[:-1])
        elif len(toks) == 1:
            model, rarity = toks[0], ""
        else:
            model, rarity = toks[-1], " ".join(toks[:-1])
        if rarity in ("-", "－"):
            rarity = ""
        par_flag = "パラレル" in (x.get("name") or "")
        p, code = resolve_ua_single(master, model, rarity, par_flag, x.get("name") or "")
        if p and not _ua_name_ok(p, x.get("name") or ""):
            p, code = None, "name_mismatch"
        if not p:
            stats["held_" + code] += 1
            continue
        obs = x.get("date") or now.date().isoformat()
        row = _ua_make_row(
            master, p, shop=SHOP_PRICEBASE, region="全国", method="mail_in", price=x["price"],
            source="pricebase-web", url=PRICEBASE_PAGE,
            terms=terms_base + "パック: " + x["pack"] + "。状態により変動あり。",
            observed=obs, checked_at=checked)
        if row:
            rows.append(row)
            stats["matched"] += 1
    return rows, stats


def collect_pricebase(master, now):
    from concurrent.futures import ThreadPoolExecutor
    checked = now.isoformat(timespec="seconds")
    packs_ua = _pricebase_packs(PRICEBASE_PAGE)
    packs_db = _pricebase_packs(PRICEBASE_DB_PAGE)
    if not packs_ua and not packs_db:
        return {"ok": False, "skipped": True, "reason": "pricebase: no packs (safe skip)",
                "rows": [], "stats": {"rows": 0}, "rejected": []}
    # 高額カード枠は他パックと重複するため除外（指示どおり）
    fetch_packs = [(p, f, "ua") for p, f in packs_ua if p != "高額カード"]
    fetch_packs += [(p, f, "db") for p, f in packs_db if p != "高額カード"]
    htmls = {}
    errors = collections.Counter()
    with ThreadPoolExecutor(max_workers=4) as ex:
        futs = {ex.submit(_pricebase_fetch_pack, p, f): (p, kind) for p, f, kind in fetch_packs}
        for fut, key in futs.items():
            try:
                htmls[key] = fut.result()
            except Exception:  # noqa: BLE001
                errors[key] += 1
    items_ua, items_db = [], []
    for p, _f, kind in fetch_packs:
        if (p, kind) in htmls:
            (items_db if kind == "db" else items_ua).extend(_parse_pricebase_html(p, htmls[(p, kind)]))
    stats0 = collections.Counter({"skipped_high_pack": 1, "pack_errors": len(errors)})
    if not items_ua and not items_db:
        return {"ok": False, "skipped": True, "reason": "pricebase: 0 items (safe skip)",
                "rows": [], "stats": {"rows": 0, "packs": len(packs_ua) + len(packs_db), "pack_errors": len(errors)},
                "rejected": []}
    rows, stats = _parse_pricebase_ua(master, items_ua, now, checked) if items_ua else ([], collections.Counter())
    db_rows, db_stats = _parse_pricebase_db(master, items_db, now, checked) if items_db else ([], collections.Counter())
    stats.update({"db_" + k: v for k, v in db_stats.items()})
    stats.update(stats0)
    rows = rows + db_rows
    rows = _ua_conflict_filter(rows, stats)
    good, bad = cs.finalize_rows(master, rows)
    stats["rejected"] = len(bad)
    return {"ok": True, "rows": good,
            "stats": {"rows": len(good), "rejected": len(bad), "packs": len(fetch_packs),
                      "pack_errors": dict(errors), "detail": dict(stats)},
            "rejected": bad}


# =========================================================================== DRAGON BALL FW 公式シングル（db:card:*）
# 2026-12-25 追加: market-data.js の DBFW 公式カード 3,499件（id: db:card:<公式型番>[_pN]）へ、
# カードラッシュ / フルアヘッド / カードラボ オンライン買取 / おたちゅう秋葉原5号店 / PRICE BASE / トレカライン の
# 買取表を突合する。
#
# 誤爆ゼロ方針:
#   * 公式型番＋版（base / p1..p5）が一意に決まる行だけ採用する。
#   * パラレルの★数は pN に対応（★→p1, ★★→p2）。該当しない★数は通常版へフォールバックせず保留。
#   * 金文字・漫画絵・フルアート・シリアル・未開封・CS・特別再録・限定パック等の別版注記は保留。
#   * 店の収録弾区分が公式 variant の収録弾と食い違う行（別弾の再録）は保留。
#   * カード名が公式（表・裏の両方）と食い違う行は保留。
DB_OFFICIAL_PREFIX = "db:card:"
SHOP_CARDLABO = "カードラボオンライン買取"

CARDLABO_DBFW_PAGE = "https://www.c-labo-kaitori.jp/page/64"
CARDLABO_BASE = "https://www.c-labo-kaitori.jp/"

FULLAHEAD_DB_PAGE = "https://fullahead-buy.com/shopbrand/no-dbscfw/"
_FULLAHEAD_DB_QUERY = ('(CATEGORY_PATH_1 like "フュージョンワールド") and PURCHASE_PRICE > 0 '
                       'and VALID_INVALID in ("有効")')

PRICEBASE_DB_PAGE = "https://price-base.com/useful/fusionworld-kaitorilist"
PRICEBASE_DB_FIELD = "5"

TORECALINE_DB_CATEGORY = "ﾄﾞﾗｺﾞﾝﾎﾞｰﾙSCGFW"

# 別版・特殊仕様の注記トークン（1つでも含めば保留）
_DB_SUB_TOKENS = frozenset({
    "金文字", "漫画絵", "フルアート", "シリアル", "CS", "未開封", "未開封品", "フレーム有", "フレーム無",
    "白文字", "カラー", "正面", "背面", "ASIA", "赤背景", "モノクロ", "金箔加工", "SRイラスト",
    "アニメイラスト", "DOKKAN BATTLE", "Sparking ZEROロゴ", "ロゴ", "原作絵", "再録", "再録SP", "プロモ",
    "NOT FOR SALE", "プロモーション", "記念品", "限定カード", "ナンバー", "金枠", "白枠", "フレーム", "箔",
})
_DB_OK_PAR_TOKENS = frozenset({"パラレル", "スーパーパラレル", "ウルトラパラレル"})

# トレカラインの日本語レアリティ → 公式レア＋★数
_DB_TL_RAR = {
    "スーパーレアパラレル": "SR★", "シークレットスーパーパラレル": "SCR★★", "シークレットパラレル": "SCR★",
    "レアパラレル": "R★", "アンコモンパラレル": "UC★", "コモンパラレル": "C★", "プロモパラレル": "PR★",
    "スーパーレア": "SR", "レア": "R", "リーダー": "L", "シークレット": "SCR",
    "プロモーションカード": "PR", "プロモ": "PR", "レアスーパーパラレル": "R★★",
    "スーパーレアスーパーパラレル": "SR★★", "なし": "", "": "",
    "SR★": "SR★", "R★": "R★", "アンコモン": "UC", "コモン": "C",
}

# PRICE BASE のパック名 → 収録弾コード（該当なしはセット検証をスキップ）
_DB_PB_PACK_SET = {
    "REACH THE GOD": "FB12", "BRIGHTNESS OF HOPE": "FB11", "STORY BOOSTER 01": "ST01", "CROSS FORCE": "FB10",
    "DUAL EVOLUTION": "FB09", "誇り高き戦闘民族": "FB08", "MANGA BOOSTER02": "SB02", "神龍への願い": "FB07",
    "MANGA BOOSTER01": "SB01", "迫り来る脅威": "FB06", "未知なる冒険": "FB05", "限界を超えし者": "FB04",
    "怒りの咆哮": "FB03", "烈火の闘気": "FB02", "覚醒の鼓動": "FB01", "エナジーマーカー": "", "スタートデッキ": "",
    "プロモーションカード": "PROMO",
}
# おたちゅうの弾見出し（コードを含まないもの）→ 収録弾コード
_DB_OTACHU_GROUP_SET = {"REACH THE GOD": "FB12", "BRIGHTNESS OF HOPE": "FB11", "STORY BOOSTER 01": "ST01"}


def _db_sq(x):
    x = cs.N(x or "")
    return re.sub(r"[\s\u3000・「」『』（）()【】\[\]/／\-–—:：’'\"“”!！?？.。、,〜~★☆]", "", x).lower()


def _db_set_of(p):
    s = str(p.get("s") or "")
    m = re.search(r"\[([A-Z0-9]+)\]\s*$", s)
    if m:
        return m.group(1)
    if "プロモーションカード" in s:
        return "PROMO"
    return ""


def _db_norm_model(model):
    x = cs.N(model or "").upper().replace(" ", "")
    x = re.sub(r"\[[^\]]*\]|\([^)]*\)", "", x).strip("★")
    m = re.match(r"^(FB|FS|SB|ST)(\d+)-(\d+)$", x)
    if m:
        pre, num, sub = m.groups()
        return "%s%02d-%0*d" % (pre, int(num), 3 if pre in ("FB", "SB", "ST") else 2, int(sub))
    m = re.match(r"^FP-(\d+)$", x)
    if m:
        return "FP-%03d" % int(m.group(1))
    m = re.match(r"^E-(\d+)$", x)
    if m:
        return "E-%02d" % int(m.group(1))
    m = re.match(r"^E(\d+)-(\d+)$", x)
    if m:
        return "E%02d-%02d" % (int(m.group(1)), int(m.group(2)))
    return x


def _db_index(master):
    idx = getattr(master, "_db_idx", None)
    if idx:
        return idx
    by_code = collections.defaultdict(dict)
    for p in master.market_products:
        if p.get("t") != "dragon_ball" or p.get("y") != "single":
            continue
        if not str(p.get("id", "")).startswith(DB_OFFICIAL_PREFIX):
            continue
        by_code[cs.N(p.get("c") or "").upper()][p.get("variant") or "base"] = p
    master._db_idx = dict(by_code)
    return master._db_idx


def _db_name_ok(p, src_name):
    b = _db_sq(src_name)
    if not b:
        return True
    names = [a for a in (_db_sq(p.get("n")), _db_sq(p.get("nb"))) if a]
    if not names:
        return True
    return any(a == b or a in b or b in a for a in names)


def resolve_db_single(master, model, rarity="", par_flag=False, src_name="", set_code=""):
    """DBFW 公式シングル1件へ厳密に解決する。戻り値 (product or None, status)。"""
    raw = cs.N(model or "").upper().replace(" ", "")
    star_suffix = 1 if raw.endswith("★") else 0
    code = _db_norm_model(model)
    if not code:
        return None, "no_code"
    variants = _db_index(master).get(code)
    if not variants:
        return None, "no_code"
    rar = cs.rar_norm(rarity or "")
    stars = rar.count("★") + star_suffix
    base_rar = rar.replace("★", "")
    if stars == 0 and par_flag:
        stars = 1
    variant = "base" if stars == 0 else "p%d" % stars
    p = variants.get(variant)
    if not p:
        return None, "no_variant"
    if set_code:
        ps = _db_set_of(p)
        if ps and ps != str(set_code).upper():
            return None, "set_mismatch"
    br = base_rar if base_rar not in ("", "-", "_", "=", "—", "–") else ""
    if br:
        allowed = {cs.rar_norm(variants.get("base", {}).get("r") or ""), cs.rar_norm(p.get("r") or "")}
        if br not in allowed:
            return None, "rarity_mismatch"
    if src_name and not _db_name_ok(p, src_name):
        return None, "name_mismatch"
    return p, "ok"


def _db_make_row(master, p, *, shop, region, method, price, source, url, terms, observed, checked_at,
                 posted=None, condition=None):
    cond = condition or (cs.N(p.get("cond") or "") or "通常")
    return _make_row(
        master, p["id"], shop=shop, region=region, method=method, price=int(price), condition=cond,
        source=source, url=url, terms=terms, observed=observed, checked_at=checked_at,
        posted=posted, unit="枚")


# --------------------------------------------------------------------------- ① カードラッシュ（DBFW）
def _resolve_cardrush_db(master, x):
    ed = str(x.get("extra_difference") or "").strip()
    model = cs.N(x.get("model_number") or "")
    toks = [t.strip() for t in ed.split("/") if t.strip()]
    if any(t in _DB_SUB_TOKENS for t in toks):
        return None, "subtype"
    code = _db_norm_model(model)
    if not code.startswith("E") and any(t not in _DB_OK_PAR_TOKENS for t in toks):
        return None, "subtype"
    return resolve_db_single(master, model, x.get("rarity") or "", "パラレル" in toks,
                             str(x.get("name") or ""), set_code=cs.N(x.get("pack_code") or ""))


# --------------------------------------------------------------------------- ② フルアヘッド（DBFW）
def _parse_fullahead_db(master, recs, now, checked):
    rows = []
    stats = collections.Counter()
    obs = now.date().isoformat()
    terms_base = ("フルアヘッド公式 ドラゴンボール フュージョンワールド買取価格表（郵送・全国・" + obs +
                  "取得）。12/25 14:00〜1/4は買取申込停止の告知あり（停止中は0件・既存行を維持）。"
                  "状態・枚数で減額あり。")
    for rec in recs:
        nm = cs.N(_fh_val(rec, "PRODUCT_NAME") or "")
        try:
            price = int(str(_fh_val(rec, "PURCHASE_PRICE") or "0").replace(",", ""))
        except Exception:  # noqa: BLE001
            price = 0
        if price <= 0:
            stats["skip_price0"] += 1
            continue
        stats["fetched"] += 1
        memo = str(_fh_val(rec, "MEMO") or "")
        if FULLAHEAD_CONFLICT_RE.search(memo) or "買取を停止" in memo or "誤り" in memo:
            stats["skip_memo"] += 1
            continue
        p2 = str(_fh_val(rec, "CATEGORY_PATH_2") or "")
        par_flag = nm.startswith("【パラレル】")
        body = nm[len("【パラレル】"):] if par_flag else nm
        extra = re.findall(r"【([^】]*)】", body)
        body_clean = re.sub(r"【[^】]*】", " ", body).strip()
        if p2 != "エナジーマーカー" and any(not re.search(r"[A-Z]{1,3}\d{0,2}-\d+", e) for e in extra):
            stats["skip_annotation"] += 1
            continue
        m = re.search(r"(?:FB|FS|SB|ST)\d{2}-\d{3}|(?:FB|FS|SB|ST)\d{2}-\d{2}|E\d{2}-\d{2}|E-\d{2,3}|FP-\d{3}",
                      body_clean)
        if not m:
            stats["held_no_model"] += 1
            continue
        model = m.group(0)
        tail = body_clean[m.end():].strip()
        star_suffix = 0
        if tail.startswith("★"):
            star_suffix = 1
            tail = tail[1:].strip()
        rm = re.search(r"(SCR★*|SR★*|R★*|UC★*|C★*|L★*|PR★*)\s*$", tail)
        if rm:
            rarity = rm.group(1)
            cname = tail[:rm.start()].strip()
        else:
            rarity = ""
            cname = tail
        rarity = ("★" * star_suffix) + rarity
        p3 = str(_fh_val(rec, "CATEGORY_PATH_3") or "")
        mset = re.search(r"【([A-Z0-9]+)】", p3)
        set_code = mset.group(1) if mset else p3
        if set_code.startswith("プロモーション") or re.fullmatch(r"E0\d", set_code):
            set_code = "PROMO"
        if p2 == "エナジーマーカー":
            set_code = ""
        p, code = resolve_db_single(master, model, rarity, par_flag, cname, set_code=set_code)
        if not p:
            stats["held_db_" + code] += 1
            continue
        row = _db_make_row(master, p, shop=SHOP_FULLAHEAD, region="全国", method="mail_in", price=price,
                           source="fullahead-web", url=FULLAHEAD_DB_PAGE, terms=terms_base,
                           observed=obs, checked_at=checked)
        if row:
            rows.append(row)
            stats["matched"] += 1
    return rows, stats


# --------------------------------------------------------------------------- ③ カードラボ オンライン買取（DBFW）
def _cardlabo_dbfw_lists():
    html_text = http_get(CARDLABO_DBFW_PAGE, timeout=50)[0].decode("utf-8", "replace")
    out = []
    seen = set()
    for m in re.finditer(r'href="[^"]*/product-(list|group)/(\d+)[^"]*"[^>]*>([^<]*)</a>', html_text):
        kind, pid, text = m.group(1), m.group(2), H.unescape(m.group(3)).strip()
        if not text:
            continue
        key = (kind, pid)
        if key in seen:
            continue
        seen.add(key)
        mset = re.search(r"\[([A-Z0-9]+)\]", text)
        set_code = mset.group(1) if mset else ("PROMO" if "プロモ" in text else "")
        out.append((kind, pid, text, set_code))
    return out


def _parse_cardlabo_page(html_text):
    out = []
    for block in html_text.split('class="list_item_data"')[1:]:
        m = re.search(r'<span class="goods_name">(.*?)</span>', block, re.S)
        if not m:
            continue
        name = _plain(m.group(1))
        mp = re.search(r'<span class="figure">\s*([0-9,]+)', block)
        price = int(mp.group(1).replace(",", "")) if mp else 0
        out.append({"name": name, "price": price})
    return out


def _cardlabo_fetch_list(kind, pid):
    base = "%sproduct-%s/%s" % (CARDLABO_BASE, kind, pid)
    first = http_get(base, timeout=50)[0].decode("utf-8", "replace")
    pages = {1: first}
    nums = [int(n) for n in re.findall(r"[?&]page=(\d+)", first)]
    last = min(max(nums) if nums else 1, 8)
    for n in range(2, last + 1):
        raw, _ = http_get("%s?page=%d" % (base, n), timeout=50)
        pages[n] = raw.decode("utf-8", "replace")
    items = []
    for n in sorted(pages):
        items.extend(_parse_cardlabo_page(pages[n]))
    return items, last, base


def _parse_cardlabo_db(master, items, set_code, page_url, now, checked):
    rows = []
    stats = collections.Counter()
    terms_base = ("カードラボ オンライン買取 公式 ドラゴンボール フュージョンワールド買取表（" +
                  now.date().isoformat() + "取得・オンライン買取/郵送）。お振込停止 12/26〜1/5 の告知あり。"
                  "状態・在庫で変動あり。")
    for x in items:
        nm = cs.N(x.get("name") or "")
        if not nm.startswith("【DBFW】"):
            stats["skip_not_dbfw"] += 1
            continue
        stats["fetched"] += 1
        body = nm[len("【DBFW】"):]
        # 〔...〕 は版の注記。無地の「パラレル」だけ許容し、金文字・白文字・漫画絵・枠・収録弾注記などは別版として保留
        par_flag = False
        an = re.findall(r"〔([^〕]*)〕", body)
        if an:
            atoks = [t.strip() for t in "/".join(an).split("/") if t.strip()]
            if any(t not in _DB_OK_PAR_TOKENS for t in atoks):
                stats["skip_subtype"] += 1
                continue
            par_flag = "パラレル" in atoks
            body = re.sub(r"〔[^〕]*〕", " ", body).strip()
        m = re.search(r"【([^【】]*)】([A-Za-z0-9]+-?\d*★?)$", body)
        if not m:
            stats["held_parse"] += 1
            continue
        rarity, code = m.group(1), m.group(2)
        cname = body[:m.start()].strip()
        if rarity == "-":
            rarity = ""
        p, why = resolve_db_single(master, code, rarity, par_flag, cname, set_code=set_code)
        if not p:
            stats["held_db_" + why] += 1
            continue
        price = int(x.get("price") or 0)
        if price <= 0:
            stats["skip_price0"] += 1
            continue
        row = _db_make_row(master, p, shop=SHOP_CARDLABO, region="全国", method="mail_in", price=price,
                           source="cardlabo-web", url=page_url, terms=terms_base,
                           observed=now.date().isoformat(), checked_at=checked)
        if row:
            rows.append(row)
            stats["matched"] += 1
    return rows, stats


def collect_cardlabo(master, now):
    checked = now.isoformat(timespec="seconds")
    lists = _cardlabo_dbfw_lists()
    if not lists:
        return {"ok": False, "skipped": True, "reason": "cardlabo: no lists (safe skip)",
                "rows": [], "stats": {"rows": 0}, "rejected": []}
    rows = []
    stats = collections.Counter()
    info = {}
    ok_lists = 0
    for kind, pid, text, set_code in lists:
        try:
            items, last, base = _cardlabo_fetch_list(kind, pid)
            got, st = _parse_cardlabo_db(master, items, set_code, base, now, checked)
            rows.extend(got)
            stats.update(st)
            info[pid] = {"label": text, "set": set_code, "items": len(items), "rows": len(got),
                         "pages": last, "detail": dict(st)}
            ok_lists += 1
        except Exception as e:  # noqa: BLE001
            info[pid] = {"label": text, "error": str(e)[:160]}
    if ok_lists == 0:
        raise RuntimeError("cardlabo: all lists failed")
    rows = _ua_conflict_filter(rows, stats)
    good, bad = cs.finalize_rows(master, rows)
    stats["rejected"] = len(bad)
    return {"ok": True, "rows": good,
            "stats": {"rows": len(good), "rejected": len(bad), "lists": info, "detail": dict(stats)},
            "rejected": bad}


# --------------------------------------------------------------------------- ④ おたちゅう秋葉原5号店（DBFW）
def _otachu_db_group_set(group):
    m = re.search(r"(FB|SB|ST|FS)\s?(\d{2})", group or "")
    if m:
        return m.group(1) + m.group(2)
    return _DB_OTACHU_GROUP_SET.get(cs.N(group or ""), "")


def _parse_otachu_dbfw_page(master, html_text, page_url, page_label, now, checked):
    rows = []
    stats = collections.Counter()
    for hdr, trows in _iter_tables(html_text):
        price_idx = next((i for i, h in enumerate(hdr) if "金額" in h), None)
        name_idx = next((i for i, h in enumerate(hdr) if "カード名" in h), None)
        if price_idx is None or name_idx is None or len(hdr) < 4:
            continue
        date_idx = next((i for i in range(len(hdr) - 1, -1, -1) if "更新" in hdr[i] or "日付" in hdr[i]),
                        len(hdr) - 1)
        code_idx, rar_idx = 0, 1
        # シングル表は2列目が「レア」。エナジーマーカー表は2列目が見出し空欄で「パラレル/通常/モノクロ」の版表記。
        energy_tbl = "レア" not in (hdr[rar_idx] if len(hdr) > rar_idx else "")
        group = ""
        for td in trows:
            if len(td) <= max(price_idx, name_idx):
                continue
            code = _plain(td[code_idx]) if code_idx < len(td) else ""
            name_raw = _plain(td[name_idx])
            if not code:
                if name_raw:
                    group = cs.N(name_raw)
                stats["skip_group_row"] += 1
                continue
            price = _parse_price_cell(td[price_idx])
            if price <= 0:
                stats["skip_price0"] += 1
                continue
            dt = _md_to_dt(_plain(td[date_idx]) if date_idx < len(td) else "", now)
            if not dt:
                stats["skip_nodate"] += 1
                continue
            nm = cs.N(name_raw)
            paren = re.findall(r"[（(]([^）)]*)[）)]", nm)
            ptoks = [t.strip() for t in "/".join(paren).split("/") if t.strip()] if paren else []
            if any(t in _DB_SUB_TOKENS for t in ptoks) or re.search(
                    r"原作絵|再録|NOT FOR SALE|金文字|漫画絵|フルアート|シリアル|未開封", nm):
                stats["skip_subtype"] += 1
                continue
            par_flag = "パラレル" in nm
            cname = re.sub(r"【[^】]*】|［[^］]*］", "", nm)
            cname = re.sub(r"[（(][^）)]*[）)]", "", cname).strip()
            col2 = _plain(td[rar_idx]) if rar_idx < len(td) else ""
            if energy_tbl:
                kind = cs.N(col2)
                if kind == "パラレル":
                    par_flag = True
                elif kind in ("通常", ""):
                    pass
                else:  # モノクロ 等の別版
                    stats["skip_subtype"] += 1
                    continue
                rar = ""
            else:
                rar = col2
            # エナジーマーカー表はカード名がキャラ名表記（公式名は全て「エナジーマーカー」）のため名前検証をしない
            p, why = resolve_db_single(master, code, rar, par_flag, ("" if energy_tbl else cname),
                                       set_code=_otachu_db_group_set(group))
            if not p:
                stats["held_db_" + why] += 1
                continue
            obs = dt.date().isoformat()
            posted = dt.isoformat(timespec="seconds")
            terms = ("おたちゅう秋葉原5号店 公式買取価格表「" + page_label + "」（"
                     + now.strftime("%Y-%m-%d %H:%M") + " 取得・更新日 " + dt.strftime("%Y-%m-%d")
                     + "）の掲載価格。店頭・宅配共通表示。状態・在庫により変動、受付は公式で要確認。")
            row = _db_make_row(master, p, shop=SHOP_OTACHU, region=REGION_TOKYO, method="both", price=price,
                               source="otachu-akiba", url=page_url, terms=terms, observed=obs,
                               checked_at=checked, posted=posted)
            if row:
                rows.append(row)
                stats["matched"] += 1
    return rows, stats


# --------------------------------------------------------------------------- ⑤ PRICE BASE（DBFW）
def _parse_pricebase_db(master, items, now, checked):
    rows = []
    stats = collections.Counter()
    terms_base = ("PRICE BASE公式 ドラゴンボール フュージョンワールド宅配買取表（" +
                  now.date().isoformat() + "現在・郵送/全国）。")
    for x in items:
        stats["fetched"] += 1
        if int(x.get("price") or 0) <= 0:
            stats["skip_price0"] += 1
            continue
        toks = cs.N(x.get("meta") or "").split()
        if not toks:
            stats["held_no_model"] += 1
            continue
        model = toks[-1]
        rarity = " ".join(toks[:-1])
        if rarity == "N":
            rarity = ""
        nm = cs.N(x.get("name") or "")
        paren = re.findall(r"[（(]([^）)]*)[）)]", nm)
        ptoks = [t.strip() for t in "/".join(paren).split("/") if t.strip()] if paren else []
        if any(t in _DB_SUB_TOKENS for t in ptoks):
            stats["skip_subtype"] += 1
            continue
        par_flag = "パラレル" in nm
        cname = re.sub(r"[（(][^）)]*[）)]", "", nm).strip()
        p, why = resolve_db_single(master, model, rarity, par_flag, cname,
                                   set_code=_DB_PB_PACK_SET.get(cs.N(x.get("pack") or ""), ""))
        if not p:
            stats["held_db_" + why] += 1
            continue
        obs = x.get("date") or now.date().isoformat()
        row = _db_make_row(master, p, shop=SHOP_PRICEBASE, region="全国", method="mail_in", price=x["price"],
                           source="pricebase-web", url=PRICEBASE_DB_PAGE,
                           terms=terms_base + "パック: " + str(x.get("pack") or "") + "。状態により変動あり。",
                           observed=obs, checked_at=checked)
        if row:
            rows.append(row)
            stats["matched"] += 1
    return rows, stats


# --------------------------------------------------------------------------- ⑥ トレカライン（DBFW）
def _parse_torecaline_db(master, data, now, checked):
    rows = []
    stats = collections.Counter()
    cards = ((data.get("data") or {}).get("cards")) or []
    terms_base = ("トレカライン公式 ドラゴンボール フュージョンワールド買取表（ベータ版・大阪オタロード店・" +
                  now.date().isoformat() + "取得）。状態・在庫で変動あり。")
    for x in cards:
        if x.get("category") != TORECALINE_DB_CATEGORY:
            continue
        stats["db_rows"] += 1
        gr = cs.N(x.get("grade") or "")
        if gr in ("PSA10", "BOX"):
            stats["skip_grade_" + gr] += 1
            continue
        try:
            amt = int(x.get("price") or 0)
        except Exception:  # noqa: BLE001
            amt = 0
        if amt <= 0:
            stats["skip_price0"] += 1
            continue
        model = cs.N(x.get("model") or "")
        if not model:
            stats["held_no_model"] += 1
            continue
        rar = cs.N(x.get("rarity") or "")
        if rar not in _DB_TL_RAR:
            stats["held_unknown_rarity"] += 1
            continue
        stats["fetched"] += 1
        p, code = resolve_db_single(master, model, _DB_TL_RAR[rar], False, str(x.get("name") or ""))
        if not p:
            stats["held_db_" + code] += 1
            continue
        cond = "未開封" if gr == "未開封品" else None
        up = str(x.get("updatedAtIso") or "")
        obs = up if re.match(r"^\d{4}-\d{2}-\d{2}$", up) else now.date().isoformat()
        row = _db_make_row(master, p, shop=SHOP_TORECALINE, region="大阪", method="bring_in", price=amt,
                           source="torecaline-web", url=TORECALINE_PAGE, terms=terms_base,
                           observed=obs, checked_at=checked, condition=cond)
        if row:
            rows.append(row)
            stats["matched"] += 1
    return rows, stats
