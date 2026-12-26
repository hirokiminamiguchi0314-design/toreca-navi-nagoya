#!/usr/bin/env python3
"""CARD MARKET Mac patrol — common core (master DB, matching, feed merge, git sync).

すべて標準ライブラリのみで動作します（Python 3.9+ / macOS）。

主な役割
  * card-market/market-data.js と card-market/common-master-extension.js を読み込み、
    全タイトル（ポケカ・ワンピース・遊戯王・ドラゴンボール・ユニオンアリーナ）の
    商品マスターをメモリ上に構築する。
  * カード名・型番・レアリティ・シリーズから正規商品ID（product_...）へ突合する。
  * prices-latest.js（window.CM_PRICES_LATEST={...};）を読み込み、担当分だけを安全に
    マージして書き出す。書き出し前に Web サイト側（r3-prices.js）と同じ検証を通す。
  * fcntl.flock で 3〜4 本のジョブが同時に走っても衝突しないよう直列化し、
    `git pull --rebase origin main` → マージ → `git commit` → `git push origin main`
    までを担当する。`--dry-run` では git 操作もファイル書き換えもしない。

主な公開 API
  Master.load(repo_root)                : 商品マスター + 突合インデックス
  Master.validate_row(row)             : サイト互換の行検証
  Master.make_row(...)                 : 正規フォーマットの価格行を生成
  load_feed(repo_root) / dump_feed(f)  : prices-latest.js の読み書き
  publish(job, mutate, ...)            : flock + pull --rebase + merge + commit + push
  replace_rows(feed, rows, pred)       : 置き換えマージ（Web公式ソース用）
  upsert_x_rows(feed, rows, ...)       : 追記・更新マージ（X投稿用）
"""
from __future__ import annotations

import argparse
import fcntl
import json
import os
import re
import subprocess
import sys
import time
import unicodedata
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path

JST = timezone(timedelta(hours=9))
TITLES = ("pokemon", "one_piece", "dragon_ball", "union_arena", "yu_gi_oh")
HERE = Path(__file__).resolve().parent
DEFAULT_REPO = HERE.parent
FEED_REL = Path("card-market") / "prices-latest.js"
MARKET_REL = Path("card-market") / "market-data.js"
EXT_REL = Path("card-market") / "common-master-extension.js"
DEFAULT_STATE = Path.home() / "card-market-patrol" / "state"

COND_ALIAS = {
    "未開封": "未明記",
    "シュリンク付": "シュリンク有",
    "シュリンクあり": "シュリンク有",
    "シュリンクなし": "シュリンク無",
    "シュリンク無し": "シュリンク無",
}
BANNED_COND = re.compile(r"未確認|未記載|未明記|不明")
CODE_RE = re.compile(r"\d{1,3}/\d{1,3}|\d{1,3}/[A-Za-z0-9\-]+|[A-Z]{1,3}-?\d{3}")

# ---- 誤爆防止ガード（2026-12-24 追加） --------------------------------------
THIRTY_CELEBRATION_BOX_ID = "product_c99e20968866a7d74559"
# 通常の 30th celebration BOX とは別商品を示す語（FUTURISTIC BOX・プロモセット・パック等）
THIRTY_MIXIN_RE = re.compile(r"FUTURISTIC|プロモ|パック", re.I)
# 商品名に無い『別商品の目印語』が投稿・行の文脈に含まれていたら、その候補は誤爆として拒否する
VARIANT_BLOCK_TERMS = (
    "FUTURISTIC", "プロモ", "パック", "プレミアムデッキセット", "デッキセット", "カードセット",
    "9種セット", "カートン", "スペシャルセット", "サプライ", "デッキシールド", "スリーブ",
    "ファイルセット", "コレクションファイル", "カードファイル", "プレイマット",
    "スターターセット", "スタートデッキ", "カードダス", "SOFVIMATES", "フィギュア", "プライズ", "一番くじ",
)
SINGLE_CARD_CODE_RE = re.compile(r"^\d{1,3}/\d{1,3}(?:/[A-Za-z]+)?$")


def is_30th_mixin(text: str) -> bool:
    """通常の 30th celebration BOX に混ぜてはいけない語（FUTURISTIC/プロモ/パック）を含むか。"""
    return bool(THIRTY_MIXIN_RE.search(N(text or "")))


def variant_blocked(product, context: str) -> bool:
    """候補商品の名前には無い別商品の目印語が文脈にあるなら True（誤爆として拒否）。"""
    if not product:
        return False
    pname = N(product.get("n") or "").lower()
    ctx = N(context or "").lower()
    if pname and not ctx:
        return False
    for term in VARIANT_BLOCK_TERMS:
        tl = term.lower()
        if tl in ctx and tl not in pname:
            return True
    return False


def is_card_coded_box(product) -> bool:
    """box なのに型番がカード番号（例 092/101）になっているマスタ異常（シークレットボックス等）。"""
    if not product or product.get("y") != "box":
        return False
    return bool(SINGLE_CARD_CODE_RE.match(str(product.get("c") or "").strip()))


# --------------------------------------------------------------------------- text utils
def N(x) -> str:
    return unicodedata.normalize("NFKC", str(x if x is not None else "")).strip()


def norm(x) -> str:
    return re.sub(r"\s+", " ", N(x)).strip().lower()


def compact(x) -> str:
    return re.sub(r"\s+", "", N(x)).lower()


def sq(x) -> str:
    """記号・空白を落として比較するキー（商品名のゆれ吸収用）。"""
    return re.sub(r"[\s\-–—・「」『』（）()【】\[\]/／’']", "", N(x)).lower()


def code_norm(x) -> str:
    return re.sub(r"\s+", "", N(x)).upper()


def rar_norm(x) -> str:
    return N(x or "").replace("☆", "★").replace(" ", "").upper()


def rarity_match(product_rarity, src_rarity) -> bool:
    """レアリティ表記の一致判定（完全一致、または 'SR SA' のような複合表記のトークン一致）。"""
    pr = rar_norm(product_rarity)
    sr = rar_norm(src_rarity)
    if not pr or not sr:
        return False
    if pr == sr:
        return True
    toks = [t for t in re.split(r"[/・\-+]", pr) if t]
    if sr in toks:
        return True
    # 'SR SA' のように空白区切りの複合表記（rar_normで空白を消しているので元表記も見る）
    raw_toks = [rar_norm(t) for t in re.split(r"[\s/・]+", N(product_rarity)) if t]
    return sr in raw_toks


def cond_match(pc, rc) -> bool:
    """サイト側 r3-prices.js の condMatch と同じ判定。"""
    a, b = norm(pc), norm(rc)
    if a == b:
        return True
    lst = [norm(t) for t in re.split(r"[・/]", str(pc or "")) if t.strip()]
    if b in lst:
        return True
    return COND_ALIAS.get(b, b) in lst


def parse_now(s: str | None = None) -> datetime:
    if not s:
        return datetime.now(JST).replace(microsecond=0)
    v = s.strip()
    if len(v) == 5:  # HH:MM
        v = datetime.now(JST).date().isoformat() + "T" + v + ":00"
    dt = datetime.fromisoformat(v)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=JST)
    return dt.astimezone(JST)


# --------------------------------------------------------------------------- master loading
def _load_market_js(path: Path):
    s = path.read_text(encoding="utf-8")
    i = s.index("{")
    j = s.rindex("}")
    return json.loads(s[i : j + 1])


EXT_FIELDS = [
    "id", "t", "y", "n", "c", "s", "setCode", "r", "cond", "variant",
    "officialId", "aliases", "rel", "priorityImage",
]


def _load_extension_js(path: Path):
    if not path.exists():
        return []
    s = path.read_text(encoding="utf-8")
    m = re.search(r"var D=(\[.*?\]);return D\.map", s, re.S)
    if not m:
        return []
    rows = json.loads(m.group(1))
    out = []
    for r in rows:
        o = {k: (r[i] if i < len(r) else "") for i, k in enumerate(EXT_FIELDS)}
        o["masterOnly"] = True
        if not o.get("aliases"):
            o.pop("aliases", None)
        if not o.get("priorityImage"):
            o.pop("priorityImage", None)
        if not o.get("officialId"):
            o.pop("officialId", None)
        out.append(o)
    return out


def split_code(c: str):
    toks = N(c).split()
    if not toks:
        return "", ""
    code = toks[-1]
    series = toks[0] if len(toks) > 1 else ""
    return code, series


def parse_extract_title(json_text: str, start: int = 0):
    dec = json.JSONDecoder()
    return dec.raw_decode(json_text, start)


class Master:
    """商品マスター（market-data.js + common-master-extension.js）と突合インデックス。"""

    def __init__(self, market_products, ext_products):
        self.market_products = market_products
        self.feed_counts = {}
        self.market_refs = {"by_prod": {}, "sale": {}}
        self.by_id = {p["id"]: p for p in market_products}
        self.ext_products = []
        ext_by_id = {}
        for p in ext_products:
            if p["id"] in self.by_id or p["id"] in ext_by_id:
                continue
            p["masterOnly"] = True
            ext_by_id[p["id"]] = p
            self.ext_products.append(p)
        self.all_products = market_products + self.ext_products
        self.all_by_id = dict(self.by_id)
        self.all_by_id.update(ext_by_id)

        # ---- singles
        self.s_by_nc = {}       # (compact(name), CODE) -> [p]
        self.s_by_nc_sq = {}    # (sq(name), CODE) -> [p]
        self.s_by_code = {}     # CODE -> [p]
        self.s_by_name = {}     # compact(name) -> [p]
        for p in self.all_products:
            if p.get("y") != "single" or p.get("t") not in TITLES:
                continue
            code, _series = split_code(p.get("c") or "")
            if not code:
                continue
            code = code_norm(code)
            self.s_by_nc.setdefault((compact(p["n"]), code), []).append(p)
            self.s_by_nc_sq.setdefault((sq(p["n"]), code), []).append(p)
            self.s_by_code.setdefault(code, []).append(p)
            self.s_by_name.setdefault(compact(p["n"]), []).append(p)

        # ---- sealed (box / carton / pack)
        self.sealed = [p for p in self.all_products if p.get("y") in ("box", "carton", "pack")]
        self.box_products = [p for p in self.all_products if p.get("y") == "box"]
        self.sealed_by_sq = {}
        self.sealed_by_plain = {}
        self.sealed_by_code = {}
        for p in self.sealed:
            keys = {sq(p["n"]), sq(re.sub(r"【.*?】", "", p["n"]))}
            for k in keys:
                if k:
                    self.sealed_by_sq.setdefault(k, []).append(p)
            pk = re.sub(r"[\s　・:：/]", "", N(p["n"]).lower())
            self.sealed_by_plain.setdefault(pk, []).append(p)
            c = p.get("c") or ""
            if c and c != p["n"]:
                self.sealed_by_code.setdefault(code_norm(c), []).append(p)
        self.boxcat = {}
        for p in self.box_products:
            c = p.get("c") or ""
            if c and c != p["n"]:
                self.boxcat[str(c).lower()] = p["n"]

        # ---- graded (psa / ars)
        self.graded = [p for p in self.all_products if p.get("y") in ("psa", "ars")]
        self.g_by_code = {}
        for p in self.graded:
            codes = set()
            c = p.get("c") or ""
            if c:
                codes.add(code_norm(split_code(c)[0]))
                toks = N(c).split()
                if len(toks) > 1:
                    codes.add(code_norm(" ".join(toks)))
            m = re.search(r"\d{1,3}/[A-Za-z0-9\-]+", p.get("n") or "")
            if m:
                codes.add(code_norm(m.group(0)))
            for cd in codes:
                if cd:
                    self.g_by_code.setdefault(cd, []).append(p)

    # ---------------------------------------------------------------- loading
    @classmethod
    def load(cls, repo=None, *, market_path=None, ext_path=None):
        repo = Path(repo or DEFAULT_REPO)
        mpath = Path(market_path) if market_path else repo / MARKET_REL
        epath = Path(ext_path) if ext_path else repo / EXT_REL
        md = _load_market_js(mpath)
        ext = _load_extension_js(epath)
        return cls(md.get("products") or [], ext)

    # ---------------------------------------------------------------- product helpers
    @staticmethod
    def product_code_series(p):
        code, series = split_code(p.get("c") or "")
        if not series:
            series = N(p.get("setCode") or "")
        return code_norm(code), series

    def set_feed_counts(self, counts):
        """既存 prices-latest.js に現れる商品IDの件数（重複商品の正規ID選択に使う）。"""
        self.feed_counts = dict(counts or {})

    def set_market_refs(self, feed_rows, sale_offers=None):
        """既存相場（他店の確定買取・販売価格）を異常倍率ガード用に索引化する。

        by_prod: product -> [確定価格, ...]（同一行は除外できないので呼び出し側で自分を除く）
        sale: (compact(name), CODE) -> [販売価格, ...]
        """
        by_prod = {}
        for r in feed_rows or []:
            if not isinstance(r, dict) or r.get("state") != "confirmed":
                continue
            pr = r.get("price")
            if isinstance(pr, int) and pr > 0:
                by_prod.setdefault(r.get("product"), []).append(pr)
        sale = {}
        for o in sale_offers or []:
            try:
                pr = int(o.get("price") or 0)
            except Exception:  # noqa: BLE001
                continue
            if pr > 0:
                key = (compact(o.get("productName")), code_norm(o.get("code")))
                sale.setdefault(key, []).append(pr)
        self.market_refs = {"by_prod": by_prod, "sale": sale}
        return self.market_refs

    def market_reference(self, pid, name, code):
        """既存相場の中央値（他店確定買取 + 販売価格）。基準が無ければ None。"""
        refs = self.market_refs or {}
        vals = [v for v in (refs.get("by_prod") or {}).get(pid, []) if isinstance(v, int) and v > 0]
        vals += [v for v in (refs.get("sale") or {}).get((compact(name), code_norm(code)), []) if v > 0]
        if not vals:
            return None
        vals.sort()
        n = len(vals)
        return vals[n // 2] if n % 2 else round((vals[n // 2 - 1] + vals[n // 2]) / 2, 1)

    def _rank(self, p):
        """同一カードの重複商品が複数あるときの優先順（既存フィード採用 → officialId → base → ID順）。"""
        return (
            -(self.feed_counts.get(p["id"], 0)),
            0 if p.get("officialId") else 1,
            0 if (p.get("variant") in (None, "", "base")) else 1,
            p["id"],
        )

    def choose_single(self, cands, rarity=None, series=None, price=None, title=None):
        """候補から1件に絞る。重複商品は既存フィード採用実績で正規IDを選ぶ。"""
        cand = list({p["id"]: p for p in cands}.values())
        if title:
            cand = [p for p in cand if p.get("t") == title]
        if not cand:
            return None
        if rarity:
            f = [p for p in cand if p.get("r") and rarity_match(p["r"], rarity)]
            if f:
                cand = f
            elif any(p.get("r") for p in cand):
                # レアリティが明示されていて一致する商品が無い → 推測せず保留
                return None
        if series and len(cand) > 1:
            f = [p for p in cand if compact(self.product_code_series(p)[1]) == compact(series)]
            if f:
                cand = f
        if price and len(cand) > 1:
            f = [p for p in cand if p.get("h") == price]
            if f:
                cand = f
        if len(cand) == 1:
            return cand[0]
        if len(cand) == 0:
            return None
        rarities = {rar_norm(p.get("r")) for p in cand}
        ranked = sorted(cand, key=self._rank)
        top = ranked[0]
        # レアリティが割れていて、既存フィードでの採用実績も無い場合は推測しない
        if len(rarities) > 1 and self.feed_counts.get(top["id"], 0) == 0:
            return None
        if len(rarities) > 1:
            top_fc = self.feed_counts.get(top["id"], 0)
            if top_fc == 0 or top_fc == self.feed_counts.get(ranked[1]["id"], 0):
                return None
        return top

    def _pick_by_meta(self, lst, rarity=None, series=None, title=None, price=None):
        p = self.choose_single(lst, rarity=rarity, series=series, price=price, title=title)
        return [p] if p else []

    # ---------------------------------------------------------------- single
    def find_single(self, name, code=None, rarity=None, series=None, title=None, price=None):
        """名前+型番（任意でレアリティ・シリーズ・タイトル）から single 商品を一意に引く。"""
        cn = compact(name)
        if not cn:
            return None
        lst = []
        if code:
            cd = code_norm(code)
            lst = self.s_by_nc.get((cn, cd)) or self.s_by_nc_sq.get((sq(name), cd)) or []
            if not lst:
                # シリーズ接頭辞付きの型番（例 "M6 113/076"）や記号違い
                alt = self.s_by_code.get(cd) or []
                if alt:
                    lst = [p for p in alt if sq(p["n"]) == sq(name)]
        else:
            lst = self.s_by_name.get(cn) or []
        return self.choose_single(lst, rarity=rarity, series=series, price=price, title=title)

    def find_single_exact(self, name, code, rarity=None, series=None, title=None):
        """AMTAF と同様の strict 突合（名前の括弧有無を区別）候補一覧を返す。"""
        cd = code_norm(code)
        cands = [p for p in (self.s_by_code.get(cd) or [])]
        if title:
            cands = [p for p in cands if p.get("t") == title]
        name_n = N(name)
        if re.search(r"[\(（《〔【].*?[\)）》〕】]", name_n):
            c2 = [p for p in cands if sq(p["n"]) == sq(name_n)]
        else:
            c2 = [p for p in cands if not re.search(r"[\(（《〔【].*?[\)）》〕】]", N(p["n"])) and sq(p["n"]) == sq(name_n)]
        return list({p["id"]: p for p in c2}.values())

    # ---------------------------------------------------------------- box / sealed
    def find_box(self, name, title=None, *, allow_fuzzy=True):
        p = self._find_sealed(name, title, kinds=("box",), allow_fuzzy=allow_fuzzy)
        # box なのに型番がカード番号のマスタ異常（シークレットボックス 092/101 等）は box として返さない
        if is_card_coded_box(p):
            return None
        return p

    def find_sealed(self, name, title=None, kinds=None):
        return self._find_sealed(name, title, kinds=kinds)

    def _find_sealed(self, name, title=None, kinds=None, allow_fuzzy=True):
        n = N(name)
        if not n:
            return None

        def ok(p):
            return kinds is None or p.get("y") in kinds

        def uniq(lst):
            arr = list({p["id"]: p for p in lst if ok(p)}.values())
            if title:
                arr = [p for p in arr if p.get("t") == title]
            return arr

        for key in (sq(n), sq(re.sub(r"【.*?】", "", n))):
            arr = uniq(self.sealed_by_sq.get(key) or [])
            if len(arr) == 1:
                return arr[0]
            if len(arr) > 1:
                boxes = [p for p in arr if p.get("y") == "box"]
                if len(boxes) == 1:
                    return boxes[0]
        # 型番コードでの一致（例: "OP-18 神の支配", "拡張パック「ハドウシーカー」(M7)"）
        codes = set()
        for m in re.finditer(r"[A-Za-z]{1,4}[－\-]?\d{2,3}[A-Za-z]?", n):
            codes.add(code_norm(m.group(0).replace("－", "-")))
        for m in re.finditer(r"[\(（]([A-Za-z0-9\-]{2,8})[\)）]", n):
            codes.add(code_norm(m.group(1)))
        for cd in codes:
            arr = uniq(self.sealed_by_code.get(cd) or [])
            if len(arr) == 1:
                return arr[0]
        if not allow_fuzzy:
            return None
        # 部分一致（長い名前どうしの包含。候補が1件のときだけ採用）
        sk = sq(n)
        if len(sk) >= 5:
            hits = {}
            for k, v in self.sealed_by_sq.items():
                if len(k) >= 5 and (k in sk or sk in k):
                    for p in v:
                        if ok(p) and (not title or p.get("t") == title):
                            hits[p["id"]] = p
            if len(hits) == 1:
                return next(iter(hits.values()))
            boxes = {i: p for i, p in hits.items() if p.get("y") == "box"}
            if len(boxes) == 1:
                return next(iter(boxes.values()))
        return None

    # ---------------------------------------------------------------- graded
    def find_graded(self, name, code=None, rarity=None, grade=None):
        """PSA/ARS 商品を 型番 + 名前 で突合する（トレカバンク・EXPO・X投稿用）。"""
        n = N(name)
        codes = set()
        if code:
            codes.add(code_norm(code))
        for m in re.finditer(r"\d{1,3}/[A-Za-z0-9\-]+", n):
            codes.add(code_norm(m.group(0)))
        if not codes:
            return None
        cands = []
        for cd in codes:
            cands += self.g_by_code.get(cd) or []
        cands = list({p["id"]: p for p in cands}.values())
        if not cands:
            return None
        if grade:
            g = [p for p in cands if N(p.get("g")) == N(grade)]
            if g:
                cands = g
        cn = compact(n)

        def base(x):
            x = re.sub(r"\[[^\]]*\]", "", N(x))
            x = re.sub(r"\([^)]*\)", "", x)
            x = re.sub(r"（[^）]*）", "", x)
            return compact(x)

        hits = [p for p in cands if compact(p["n"]) and compact(p["n"]) in cn]
        if not hits:
            hits = [p for p in cands if base(p["n"]) and base(p["n"]) in cn]
        if not hits:
            return None  # 型番はあるが商品名が一致しない → 誤突合を避けて保留
        if rarity:
            f = [p for p in hits if p.get("r") and rarity_match(p["r"], rarity)]
            if f:
                hits = f
            elif any(p.get("r") for p in hits):
                return None
        if len(hits) > 1:
            mx = max(len(compact(p["n"])) for p in hits)
            hits = [p for p in hits if len(compact(p["n"])) == mx]
        if len(hits) == 1:
            return hits[0]
        return None

    # ---------------------------------------------------------------- site-compat validation
    def matches(self, p, r) -> bool:
        """r3-prices.js matches(p, r) の Python 移植。"""
        if norm(p.get("n")) != norm(r.get("name")):
            return False
        pn, rn = N(p.get("n")), N(r.get("name"))
        if ("EX" in pn) != ("EX" in rn) or ("ex" in pn) != ("ex" in rn):
            return False
        y = p.get("y")
        if y in ("pack", "carton"):
            return r.get("product") == p["id"] or (
                cond_match(p.get("cond"), r.get("condition")) and r.get("code") == p["n"]
            )
        if not r.get("code"):
            return False
        if y == "box":
            return r.get("product") == p["id"] or (
                cond_match(p.get("cond"), r.get("condition")) and r.get("code") == p["n"]
            )
        if y in ("psa", "ars") and norm(r.get("condition")) != norm(f"{y}{p.get('g', '')}"):
            return False
        if r.get("rarity") and p.get("r") and norm(r["rarity"]) != norm(p["r"]):
            return False
        parts = norm(p.get("c") or "").split(" ")
        return parts[-1] == norm(r.get("code")) and (
            not r.get("series") or len(parts) == 1 or norm(r["series"]) == parts[0]
        )

    def validate_row(self, r):
        """(ok, reason) を返す。サイトの attach + classify で確定価格になれる行か確認する。"""
        if not isinstance(r, dict):
            return False, "not_dict"
        p = self.by_id.get(r.get("product"))
        if not p:
            if r.get("product") in self.all_by_id:
                return False, "master_only"
            return False, "no_existing_product"
        if p.get("t") != r.get("title") or p.get("y") != r.get("type"):
            return False, "title_type_mismatch"
        if r.get("masterStatus") != "existing":
            return False, "masterStatus"
        if not self.matches(p, r):
            return False, "matches"
        if not (isinstance(r.get("price"), int) and r["price"] > 0):
            return False, "price"
        if not re.match(r"^https://", str(r.get("url") or "")):
            return False, "url"
        if not re.match(r"^\d{4}-\d{2}-\d{2}$", str(r.get("observed") or "")):
            return False, "observed"
        # acceptance: accepting=受付中 / ended=本日受付終了（枠満了）。ended もサイト側で「受付終了」扱い・最高買取の対象外。
        if r.get("state") != "confirmed" or r.get("acceptance") not in ("accepting", "ended"):
            return False, "state"
        cond = str(r.get("condition") or "")
        if not cond or BANNED_COND.search(cond):
            return False, "condition"
        return True, ""

    def image_blocked(self, pid) -> bool:
        """ONE PIECE公式画像の一部は CORP: same-site で GitHub Pages から表示できないため除外。"""
        p = self.by_id.get(pid) or {}
        pu = p.get("priorityImage") or ""
        return "onepiece-cardgame.com" in pu and "/onepiececg/" not in pu

    # ---------------------------------------------------------------- row factory
    def make_row(self, pid, *, shop, region, method, price, condition, source, url, terms,
                 observed, checked_at, posted=None, unit=None, grade=None, src_key=None,
                 src_name=None, acceptance="accepting"):
        p = self.by_id.get(pid)
        if not p:
            return None
        y = p.get("y")
        code, series = self.product_code_series(p)
        if y in ("box", "carton", "pack"):
            code = p["n"]
            series = ""
            rarity = ""
            unit = unit or "個"
        elif y in ("psa", "ars"):
            rarity = N(p.get("r") or "")
            unit = unit or "枚"
            condition = condition or ("PSA" + N(p.get("g") or "10"))
            grade = grade or N(p.get("g") or "10")
            if not code:
                return None
        else:
            rarity = N(p.get("r") or "")
            unit = unit or "枚"
        row = {
            "product": p["id"], "title": p["t"], "type": y, "name": p["n"], "code": code,
            "rarity": rarity, "series": series, "condition": condition, "shop": shop,
            "region": region, "method": method, "price": int(price), "state": "confirmed",
            "acceptance": acceptance, "observed": observed, "checkedAt": checked_at,
        }
        if posted:
            row["posted"] = posted
        row["url"] = url
        row["terms"] = terms
        row["officialSource"] = source
        row["masterStatus"] = "existing"
        if grade:
            row["grade"] = grade
        row["unit"] = unit
        if src_key:
            row["srcKey"] = src_key
        if src_name:
            row["srcName"] = src_name
        return row

    @staticmethod
    def finalize(rows):
        """(ok_rows, rejected) を返す。重複（product/shop/condition）は後勝ちで1件に。"""
        good, bad = [], []
        for r in rows:
            if r is None:
                continue
            ok, why = MASTER_SINGLETON.validate_row(r) if MASTER_SINGLETON else (True, "")
            if ok:
                good.append(r)
            else:
                bad.append({"product": r.get("product"), "name": r.get("name"), "shop": r.get("shop"),
                            "price": r.get("price"), "reason": why, "officialSource": r.get("officialSource")})
        seen = {}
        out = []
        for r in good:
            k = (r["product"], r["shop"], r.get("condition"))
            if k in seen:
                out[seen[k]] = r
            else:
                seen[k] = len(out)
                out.append(r)
        return out, bad


MASTER_SINGLETON = None  # finalize() 用（マッチング直後に set_master_for_validation()）


def set_master_for_validation(master):
    global MASTER_SINGLETON
    MASTER_SINGLETON = master


def finalize_rows(master, rows):
    """Master を明示して検証する版（マルチスレッドに安全）。"""
    good, bad = [], []
    for r in rows:
        if r is None:
            continue
        ok, why = master.validate_row(r)
        if ok:
            good.append(r)
        else:
            bad.append({"product": r.get("product"), "name": r.get("name"), "shop": r.get("shop"),
                        "price": r.get("price"), "reason": why, "officialSource": r.get("officialSource")})
    seen = {}
    out = []
    for r in good:
        k = (r["product"], r["shop"], r.get("condition"))
        if k in seen:
            out[seen[k]] = r
        else:
            seen[k] = len(out)
            out.append(r)
    return out, bad


# --------------------------------------------------------------------------- feed IO & merge
def load_feed(repo=None, path=None):
    p = Path(path) if path else Path(repo or DEFAULT_REPO) / FEED_REL
    raw = p.read_text(encoding="utf-8")
    i = raw.index("{")
    feed, _ = parse_extract_title(raw, i)
    return feed, raw


def dump_feed(feed) -> str:
    return "window.CM_PRICES_LATEST=" + json.dumps(feed, ensure_ascii=False, separators=(",", ":")) + ";"


def load_sale_offers(repo=None, path=None):
    """card-market/sale-latest.js（window.CM_SALE_OFFERS=[...]）を読む。無ければ []。"""
    p = Path(path) if path else Path(repo or DEFAULT_REPO) / "card-market" / "sale-latest.js"
    if not p.exists():
        return []
    raw = p.read_text(encoding="utf-8")
    i = raw.find("[")
    if i < 0:
        return []
    arr, _ = parse_extract_title(raw, i)
    return arr if isinstance(arr, list) else []


def dedupe_rows(rows):
    """(product, shop, condition, observed) の完全重複は後勝ちで1件に。"""
    seen = {}
    for r in rows:
        k = (r.get("product"), r.get("shop"), r.get("condition"), r.get("observed"))
        seen[k] = r
    return list(seen.values())


def replace_rows(feed, new_rows, predicate):
    """predicate(row) が True の既存行だけを new_rows に置き換える（Web公式ソース用）。"""
    kept = [r for r in feed.get("prices", []) if not predicate(r)]
    removed = len(feed.get("prices", [])) - len(kept)
    feed["prices"] = dedupe_rows(kept + list(new_rows))
    return {"replaced": removed, "added": len(new_rows), "total": len(feed["prices"])}


def _age_hours(observed_date, now):
    try:
        d = datetime.strptime(str(observed_date), "%Y-%m-%d").replace(tzinfo=JST)
    except Exception:
        return 1e9
    return (now - d).total_seconds() / 3600.0


def _is_x(row):
    return str(row.get("officialSource") or "").startswith("x-")


def upsert_x_rows(feed, new_rows, owned_shops, now, prune_hours=96):
    """X投稿ソース用の追記・更新マージ。

    * 担当店舗（owned_shops）の X 由来既存行と (product, shop) が同じなら、新しい投稿の行（条件違いの複数可）で置き換える。
    * 既存行の observed のほうが新しければ、その商品は既存を残し新規は採用しない（古い投稿で上書きしない）。
    * 新投稿で言及されなかった商品の既存行は、期限切れ（prune_hours）まで残す。
    * 担当店舗の X 由来行で observed が prune_hours より古いものは掃除する（サイト側でも72hで失効）。
    """
    owned = set(owned_shops)
    by_ps = {}
    for r in new_rows:
        if _is_x(r) and r.get("shop") in owned:
            by_ps.setdefault((r["product"], r["shop"]), []).append(r)
    newmax = {k: max(str(x.get("observed") or "") for x in lst) for k, lst in by_ps.items()}
    stale_groups = set()
    for r in feed.get("prices", []):
        if _is_x(r) and r.get("shop") in owned:
            k = (r.get("product"), r.get("shop"))
            if k in by_ps and str(r.get("observed") or "") > newmax[k]:
                stale_groups.add(k)
    stale_skipped = sum(len(lst) for k, lst in by_ps.items() if k in stale_groups)
    kept = []
    replaced = 0
    pruned = 0
    for r in feed.get("prices", []):
        if _is_x(r) and r.get("shop") in owned:
            k = (r.get("product"), r.get("shop"))
            if k in by_ps:
                if k in stale_groups:
                    kept.append(r)
                else:
                    replaced += 1
                continue
            if _age_hours(r.get("observed"), now) > prune_hours:
                pruned += 1
                continue
        kept.append(r)
    add = [r for k, lst in by_ps.items() if k not in stale_groups for r in lst]
    feed["prices"] = dedupe_rows(kept + add)
    return {"replaced": replaced, "added": len(add), "pruned": pruned,
            "stale_skipped": stale_skipped, "total": len(feed["prices"])}


def sanity_check_feed(feed, master, prev_count=None):
    """書き出し前の安全確認。問題があれば ValueError。"""
    if not isinstance(feed, dict) or not isinstance(feed.get("prices"), list):
        raise ValueError("feed structure broken")
    for k in ("version", "generatedAt", "asOf", "prices"):
        if k not in feed:
            raise ValueError(f"feed missing key: {k}")
    prices = feed["prices"]
    n = len(prices)
    if n < 500 or n > 30000:
        raise ValueError(f"unexpected row count: {n}")
    if prev_count and n < int(prev_count * 0.75):
        raise ValueError(f"row count dropped too much: {prev_count} -> {n}")
    bad = []
    for r in prices:
        ok, why = master.validate_row(r)
        if not ok:
            bad.append((r.get("product"), r.get("shop"), r.get("name"), why))
    if bad:
        raise ValueError(f"invalid rows: {len(bad)} e.g. {bad[:5]}")
    keys = {}
    dups = 0
    for r in prices:
        k = (r.get("product"), r.get("shop"), r.get("condition"), r.get("observed"))
        if k in keys:
            dups += 1
        keys[k] = 1
    if dups:
        raise ValueError(f"duplicate rows: {dups}")
    return True


# --------------------------------------------------------------------------- git & lock
@contextmanager
def state_lock(state_dir=None, timeout=600):
    d = Path(state_dir) if state_dir else DEFAULT_STATE
    d.mkdir(parents=True, exist_ok=True)
    fh = open(d / ".sync.lock", "a+")
    deadline = time.time() + timeout
    try:
        while True:
            try:
                fcntl.flock(fh.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
                break
            except BlockingIOError:
                if time.time() > deadline:
                    raise TimeoutError("sync lock timeout (another patrol job is running)")
                time.sleep(1)
        yield d
    finally:
        try:
            fcntl.flock(fh.fileno(), fcntl.LOCK_UN)
        finally:
            fh.close()


def _git(repo, *args, timeout=120, check=True):
    p = subprocess.run(["git", "-C", str(repo), *args], capture_output=True, text=True, timeout=timeout)
    if check and p.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)} failed: {p.stderr.strip()[:300]}")
    return p


def _write_state(state_dir, name, data):
    d = Path(state_dir) if state_dir else DEFAULT_STATE
    d.mkdir(parents=True, exist_ok=True)
    tmp = d / (name + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(d / name)


def publish(job, mutate, *, repo=None, dry_run=False, now=None, meta=None,
            source_labels=None, state_dir=None, out=None, master=None):
    """1ジョブ分のマージを安全に本番へ反映する。

    mutate(feed, now) -> stats dict
      feed を直接書き換える（replace_rows / upsert_x_rows など）。stats はログに残る。
    dry_run=True のときは git 操作・本番ファイル書き換えを行わず、結果だけを返す。
    """
    repo = Path(repo or DEFAULT_REPO)
    state_dir = Path(state_dir) if state_dir else DEFAULT_STATE
    now = now or parse_now()
    checked = now.isoformat(timespec="seconds")
    master = master or MASTER_SINGLETON

    if dry_run:
        feed, _raw = load_feed(repo)
        prev_count = len(feed.get("prices", []))
        stats = mutate(feed, now)
        feed["generatedAt"] = checked
        feed["asOf"] = now.date().isoformat()
        if meta:
            feed.setdefault("patrol", {}).setdefault("mac", {})[job] = dict(meta, at=checked)
        if source_labels:
            srcs = feed.setdefault("sources", [])
            for s in source_labels:
                if s not in srcs:
                    srcs.append(s)
        if master is not None:
            sanity_check_feed(feed, master, prev_count)
        if out:
            Path(out).write_text(dump_feed(feed), encoding="utf-8")
        return {"ok": True, "dry_run": True, "job": job, "at": checked, "stats": stats,
                "rows": len(feed.get("prices", [])), "prev_rows": prev_count}

    last_err = None
    with state_lock(state_dir):
        for attempt in range(3):
            try:
                _git(repo, "fetch", "origin", "main", timeout=120)
                pull = _git(repo, "pull", "--rebase", "origin", "main", timeout=120, check=False)
                if pull.returncode != 0:
                    _git(repo, "rebase", "--abort", check=False)
                    raise RuntimeError("git pull --rebase failed: " + pull.stderr.strip()[:300])
                feed, _raw = load_feed(repo)
                prev_count = len(feed.get("prices", []))
                stats = mutate(feed, now)
                feed["generatedAt"] = checked
                feed["asOf"] = now.date().isoformat()
                if meta:
                    feed.setdefault("patrol", {}).setdefault("mac", {})[job] = dict(meta, at=checked)
                if source_labels:
                    srcs = feed.setdefault("sources", [])
                    for s in source_labels:
                        if s not in srcs:
                            srcs.append(s)
                if master is not None:
                    sanity_check_feed(feed, master, prev_count)
                text = dump_feed(feed)
                feed_path = repo / FEED_REL
                tmp = feed_path.with_suffix(".js.tmp")
                tmp.write_text(text, encoding="utf-8")
                tmp.replace(feed_path)
                _git(repo, "add", str(FEED_REL))
                diff = _git(repo, "diff", "--cached", "--quiet", check=False)
                if diff.returncode == 0:
                    return {"ok": True, "dry_run": False, "job": job, "at": checked, "stats": stats,
                            "rows": len(feed["prices"]), "committed": False, "pushed": False,
                            "note": "no change"}
                msg = f"CARD MARKET mac-patrol ({job}): {checked}"
                _git(repo, "commit", "-m", msg, timeout=120)
                push = _git(repo, "push", "origin", "main", timeout=180, check=False)
                if push.returncode == 0:
                    return {"ok": True, "dry_run": False, "job": job, "at": checked, "stats": stats,
                            "rows": len(feed["prices"]), "committed": True, "pushed": True}
                last_err = push.stderr.strip()[:300]
                # リモートが進んでいた → 取り込み直して再適用
                _git(repo, "fetch", "origin", "main", timeout=120)
                _git(repo, "reset", "--hard", "origin/main", timeout=120)
                time.sleep(2 + attempt * 2)
            except Exception as e:  # noqa: BLE001
                last_err = str(e)
                _git(repo, "checkout", "--", str(FEED_REL), check=False)
                _git(repo, "rebase", "--abort", check=False)
                break
    return {"ok": False, "dry_run": False, "job": job, "at": checked, "error": last_err}


# --------------------------------------------------------------------------- misc CLI
def cmd_info(args):
    m = Master.load(args.repo)
    print(json.dumps({
        "market_products": len(m.market_products),
        "extension_products": len(m.ext_products),
        "singles": sum(1 for p in m.all_products if p.get("y") == "single"),
        "boxes": len(m.box_products),
        "sealed": len(m.sealed),
        "graded": len(m.graded),
        "titles": sorted({p.get("t") for p in m.all_products}),
    }, ensure_ascii=False))


def main():
    ap = argparse.ArgumentParser(description="CARD MARKET Mac patrol common core")
    sub = ap.add_subparsers(dest="cmd")
    p_info = sub.add_parser("info", help="マスター件数などを表示")
    p_info.add_argument("--repo", default=str(DEFAULT_REPO))
    args = ap.parse_args()
    if args.cmd == "info":
        cmd_info(args)
    else:
        ap.print_help()


if __name__ == "__main__":
    main()
