#!/usr/bin/env python3
"""③④ X（テキスト投稿＋OCR組）— CARD MARKET Mac patrol

  python3 job_x_patrol.py --targets x_targets.json --dry-run        # ③ 大須・名駅など
  python3 job_x_patrol.py --targets x_targets_aichi.json --dry-run  # ④ 大須以外の愛知県内

対象アカウント（targets JSON）の最近の投稿を取得し、
  * テキスト投稿: 「カード名・型番・価格」を抽出してDBの商品IDへ突合（一意に決まったものだけ）
  * 画像投稿: macOS標準の swift + Vision.framework（ocr_vision.swift）で日本語OCRし、
    カード名/型番＋価格が確実に特定できたものだけ反映（読めない・曖昧なものは推測せずスキップして記録）
Xの取得手段が環境により制限されている場合（xsearch も API トークンも無い等）は、
何も書き換えずに安全終了する（①②のホームページ組には影響しない）。

投稿取得の優先順（handle ごとに失敗・空応答なら次へ自動フォールバック）:
  1. xsearch CLI（`from:<handle>` 検索。ある環境だけ）
  2. 環境変数 X_BEARER_TOKEN があれば X API v2
  3. 無料公開ミラー（ログイン・APIキー不要。標準ライブラリのみ）:
       teapawt.org RSS → xcopy.uk RSS → nitter.netbub.com RSS
       → nitter.mizuki.st RSS → teapawt.org HTML
     空レスポンス・ボットブロックページ・古いだけのキャッシュは「0件の成功」とみなさず次のミラーへ回す
  4. 公開 syndication エンドポイント（最後の保険）
画像の原寸URL取得: ミラーRSS/HTMLの画像URLに ?name=orig を付与（無ければ api.fxtwitter.com/... で補完）
"""
from __future__ import annotations

import argparse
import collections
import email.utils
import fcntl
import gzip
import html
import json
import os
import re
import shutil
import subprocess
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import common_sync as cs  # noqa: E402

JST = cs.JST
UA = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")
HDR = {"User-Agent": UA, "Accept-Language": "ja-JP,ja;q=0.9"}

RARITY_TOKENS = ["SAR", "SR", "AR", "RRR", "RR", "UR", "HR", "MUR", "MA", "CSR", "CHR",
                 "ACE", "PROMO", "FUR", "BWR", "SRR", "SA", "SP", "PR", "CSR"]
RARITY_RE = re.compile(
    r"(?:^|[\s\[\(（【◆●★☆])(SAR|SRR|SR|AR|RRR|RR|UR|HR|MUR|MA|CSR|CHR|ACE|PROMO|FUR|BWR|SA|SP|PR)(?=$|[\s\]\)）】])")
CODE_PATTERNS = [
    re.compile(r"\d{1,3}/\d{1,3}(?:/[A-Za-z]+)?"),
    re.compile(r"\d{1,3}/[A-Za-z]{1,3}-?P"),
    re.compile(r"[A-Za-z]{2,4}\d{1,2}[A-Za-z]{0,2}/[A-Za-z]+-\d{1,2}-\d{1,3}"),  # UA03BT/HTR-1-037
    re.compile(r"(?:OP|EB|ST|PRB|RB|SP)\d{1,2}-\d{2,3}", re.I),  # OP18-118 / eb04-061
    re.compile(r"[A-Z]{1,4}\d{1,2}[A-Z]?-\d{2,3}"),
]

# ---- 誤爆防止ガード（2026-12-24 追加） --------------------------------------
# 販売・入荷・告知ツイート（買取表ではない）を丸ごとスキップする
SALES_ONLY_RE = re.compile(
    r"商品案内|入荷しました|入荷いたしました|入荷致しました|入荷情報|再入荷|販売中|販売します|販売いたします"
    r"|で販売|販売開始|販売価格|店頭販売|特価販売|特価|お求めの|お買い求め|お探しの方|予約受付|予約開始"
    r"|受付開始|完売|お買い得品|値下げ|お安くなって|くじ作成|クジ作成|オリパ|1口|全\d+口")
# 明確な買取見出しがあれば販売語が混ざっていても買取投稿として扱う
BUYBACK_HEADING_RE = re.compile(
    r"買取表|買取価格|買取価格表|買取情報|高価買取|高額買取|強化買取|買取強化|買取募集|買取大募集|買取中"
    r"|買取致します|買取いたします|買取しております|買取っております|買い取ります|買い取って|本日の買取"
    r"|買取保証|買取査定|超強化買取|高く買い取|買取速報")
# カード（5タイトル）買取ではない投稿
NON_TCG_POST_RE = re.compile(
    r"フィギュア|プライズ|一番くじ|カードダス|SOFVIMATES|#3DS|#Switch|Switch2|ゲーム\s*買取|#ゲーム"
    r"|ヴァイスシュヴァルツ|WSBuyList|#デュエマ|デュエル・マスターズ")

def guarded_post_reason(text):
    """投稿丸ごとスキップすべきなら理由文字列、そうでなければ空文字。"""
    t = preprocess(text or "")
    m = NON_TCG_POST_RE.search(t)
    if m:
        return "non_tcg_post:" + m.group(0)[:20]
    if SALES_ONLY_RE.search(t) and not BUYBACK_HEADING_RE.search(t):
        return "sales_post"
    return ""


# ---- 誤マッチ根本修正ガード（2026-12-26 追加） -----------------------------
# a) 本文（srcName）にカード名そのものが無い行を弾く
# b) SA / SP / 騎士団 / G/RGB / MUR / コミパラ / 和柄 / プロモ 等の仕様タグ矛盾を弾く
# c) 型番なしの名前だけマッチで既存相場から異常倍率（2.5倍超かつ差額3,000円以上）に
#    跳ね上がる場合は自動確定させず除外する
# d) 2026-12-31 追加: 型番なしの名前だけマッチで高レアリティ商品なのに既存相場の1/10以下
#    （差額3,000円以上）の異常安値なら自動確定させず除外する
#    （例: トップカード「メガルカリオZex 400円」が MUR 114/078(相場2〜3万円)へ誤マッチした事例）
ABNORMAL_RATIO = 2.5
ABNORMAL_MIN_DIFF = 3000
ABNORMAL_LOW_RATIO = 10
ABNORMAL_LOW_MIN_DIFF = 3000
_HIGH_RARITY_RE = re.compile(r"(?<![A-Z])(?:MUR|SAR|SRR|SSR|SR|AR|UR|HR|RRR|MA|CSR|CHR|BWR|FUR|ACE|SA|SP|RGB)(?![A-Z])")

_SA_TAG_RE = re.compile(r"\[SA\]|（SA）|\(SA\)|(?<![A-Za-z])SA(?![A-Za-z])|SA仕様|(?<![A-Za-z])sa(?![A-Za-z])")
_SP_TAG_RE = re.compile(r"(?<![A-Za-z])SP(?![A-Za-z])|SPカード")
_KNIGHT_TAG_RE = re.compile(r"騎士団")
_RGB_TAG_RE = re.compile(r"G\s*/\s*RGB|RGB")
_MUR_TAG_RE = re.compile(r"(?<![A-Za-z])MUR(?![A-Za-z])")
_KOMIPARA_TAG_RE = re.compile(r"コミパラ|コミックパラレル")
_WAGARA_TAG_RE = re.compile(r"和柄")
_PROMO_TAG_RE = re.compile(r"プロモ|(?<![A-Za-z])PROMO(?![A-Za-z])")
_PARA_TAG_RE = re.compile(r"パラレル")

# 投稿見出し（短い行）から判定する仕様タグ
_POST_TAG_RULES = (
    ("SUPER_PARA", re.compile(r"スーパーパラレル")),
    ("LEADER_PARA", re.compile(r"リーダーパラレル")),
    ("PRISMATIC", re.compile(r"プリズマティック")),
    ("20TH_SECRET", re.compile(r"20th\s*シークレット|20thSE", re.I)),
    ("KOMIPARA", re.compile(r"コミパラ|コミックパラレル")),
    ("WAGARA", re.compile(r"和柄")),
    ("PROMO", re.compile(r"^[\s✨🔥⭐️]*プロモ(カード)?[\s✨🔥⭐️]*$")),
    # 2026-12-30 追加: 「MUR買取表更新」のような投稿見出しのレアリティ。
    # 見出しが MUR なのにレアリティ無記載の本文行が SAR/SR 等へ誤マッチするのを防ぐ
    ("MUR", re.compile(r"(?:(?<![A-Za-z])MUR(?![A-Za-z])[^\n]{0,12}(?:買取|レア|表|更新)|(?:買取|レア|更新)[^\n]{0,12}(?<![A-Za-z])MUR(?![A-Za-z]))")),
)


def _guard_norm(text):
    """記号・空白を落として比較する（ボア・ハンコック / Mr.1(ダズ・ボーネス) 等のゆれ吸収）。"""
    t = unicodedata.normalize("NFKC", str(text or "")).lower()
    return re.sub(r"[^0-9a-zぁ-んァ-ヶ一-龠ー]", "", t)


def name_in_source(product_name, source_text):
    """a) 商品名（または見出し部分）が本文に含まれるか。"""
    pn = _guard_norm(product_name)
    src = _guard_norm(source_text)
    if not pn or not src:
        return False
    if pn in src:
        return True
    raw = unicodedata.normalize("NFKC", str(product_name or ""))
    toks = [t for t in re.split(r"[\s　]+", raw) if t]
    # 「30th スペシャルデッキセットMEGA メガオーダイル…」のような付記付きBOX名は先頭部分でも可
    for n in range(min(3, len(toks)), 0, -1):
        head = _guard_norm(" ".join(toks[:n]))
        if len(head) >= 4 and head in src:
            return True
        tail = _guard_norm(" ".join(toks[-n:]))
        if len(tail) >= 4 and tail in src:
            return True
    # 括弧内を除いた形
    np = re.sub(r"[（(【\[].*?[）)】\]]", "", raw)
    nn = _guard_norm(np)
    if len(nn) >= 4 and nn in src:
        return True
    return False


def _product_blob(p):
    texts = [p.get("n") or "", p.get("cond") or "", p.get("r") or "", p.get("variant") or ""]
    return unicodedata.normalize("NFKC", " ".join(str(x) for x in texts)).upper()


def _has_sibling_sa_product(product, master):
    """同じカード名で、型番付きかつレアリティに SA を含む別商品がマスターにあるか。"""
    if not master or not product:
        return False
    nm = cs.sq(product.get("n") or "")
    for q in getattr(master, "products", []) or getattr(master, "market_products", []) or []:
        if q.get("id") == product.get("id") or q.get("y") != "single":
            continue
        if not str(q.get("c") or "").strip():
            continue
        if cs.sq(q.get("n") or "") == nm and "SA" in _product_blob(q):
            return True
    return False


def post_spec_tags(text):
    """投稿の短い見出し行から仕様タグ（プロモ / スーパーパラレル / リーダーパラレル 等）を拾う。"""
    tags = set()
    for raw in unicodedata.normalize("NFKC", str(text or "")).splitlines():
        ln = raw.strip()
        if not ln or len(ln) > 30 or extract_price(ln):
            continue
        for tag, rx in _POST_TAG_RULES:
            if rx.search(ln):
                tags.add(tag)
    return tags


def post_rarity_hint(text):
    """投稿見出し（短い行）に単一のレアリティだけが書かれていれば、そのレアリティを返す。

    例: 「MUR買取表更新🆙」→ "MUR"。
    「SR・SSR・HR・URなどなど」のように複数レアリティが並ぶ行はヒントにしない。
    本文行にレアリティが無いときだけ analyze_line がフォールバックとして使う。
    """
    tokens = ("MUR", "SRR", "SAR", "CSR", "CHR", "ACE", "BWR", "FUR", "RRR",
              "UR", "HR", "SR", "AR", "RR", "MA", "PR")
    for raw in unicodedata.normalize("NFKC", str(text or "")).splitlines():
        ln = raw.strip()
        if not ln or len(ln) > 30 or extract_price(ln):
            continue
        up = ln.upper()
        found = [tok for tok in tokens if re.search(r"(?<![A-Z])" + tok + r"(?![A-Z])", up)]
        if len(found) == 1 and re.search(r"買取|価格|更新|表", ln):
            return found[0]
    return ""


def detect_psa10_context(text):
    """投稿が PSA10 の買取表か（素体リストや #PSA10 ハッシュタグ、「PSA10も大歓迎」は除く）。"""
    t = unicodedata.normalize("NFKC", str(text or ""))
    if "素体" in t:
        return False
    if re.search(r"PSA\s*10[^\n]{0,20}(買取表を更新|強化買取|減額なし|減額無し)", t):
        return True
    for raw in t.splitlines():
        ln = raw.strip()
        if not ln or ln.startswith("#") or re.search(r"歓迎", ln):
            continue
        if re.search(r"PSA\s*10", ln, re.I):
            return True
    return False


def spec_tag_conflicts(product, context, master=None, post_tags=None):
    """b) 文脈の仕様タグと候補商品が矛盾していれば理由リストを返す。"""
    reasons = []
    ctx = unicodedata.normalize("NFKC", str(context or ""))
    blob = _product_blob(product)
    code = str(product.get("c") or "")
    if _SA_TAG_RE.search(ctx) and "SA" not in blob:
        if not str(product.get("r") or "").strip() or _has_sibling_sa_product(product, master):
            reasons.append("spec_tag_SA")
    if _SP_TAG_RE.search(ctx) and "SP" not in blob:
        reasons.append("spec_tag_SP")
    if _KNIGHT_TAG_RE.search(ctx) and "騎士団" not in blob:
        reasons.append("spec_tag_騎士団")
    if _RGB_TAG_RE.search(ctx) and "RGB" not in blob:
        reasons.append("spec_tag_RGB")
    if _MUR_TAG_RE.search(ctx) and "MUR" not in blob:
        reasons.append("spec_tag_MUR")
    if _KOMIPARA_TAG_RE.search(ctx) and "コミパラ" not in blob:
        reasons.append("spec_tag_コミパラ")
    if _WAGARA_TAG_RE.search(ctx) and "和柄" not in blob:
        reasons.append("spec_tag_和柄")
    if _PROMO_TAG_RE.search(ctx) and not ("プロモ" in blob or "PROMO" in blob
                                         or re.search(r"(?:S|M|SM)-P$|^PRB|/PRB", code, re.I)):
        reasons.append("spec_tag_プロモ")
    if _PARA_TAG_RE.search(ctx) and "パラレル" not in blob and not re.match(r"^p\d+$", str(product.get("variant") or "")):
        reasons.append("spec_tag_パラレル")
    for tag in (post_tags or ()):
        if tag == "SUPER_PARA" and "スーパーパラレル" not in blob and "SP" not in blob:
            reasons.append("post_tag_スーパーパラレル")
        elif tag == "LEADER_PARA" and "リーダーパラレル" not in blob and "パラレル" not in blob:
            reasons.append("post_tag_リーダーパラレル")
        elif tag == "PRISMATIC" and not ("プリズマ" in blob or "PSE" in blob):
            reasons.append("post_tag_プリズマティック")
        elif tag == "20TH_SECRET" and not ("20TH" in blob):
            reasons.append("post_tag_20thシークレット")
        elif tag == "KOMIPARA" and "コミパラ" not in blob:
            reasons.append("post_tag_コミパラ")
        elif tag == "WAGARA" and "和柄" not in blob:
            reasons.append("post_tag_和柄")
        elif tag == "PROMO" and not ("プロモ" in blob or "PROMO" in blob
                                    or re.search(r"(?:S|M|SM)-P$|^PRB|/PRB", code, re.I)):
            reasons.append("post_tag_プロモ")
        elif tag == "MUR" and "MUR" not in blob:
            reasons.append("post_tag_MUR")
    return reasons


def abnormal_price_reason(master, product, price):
    """c) 型番なしの名前だけマッチで既存相場から異常倍率なら理由を返す。"""
    if not master or not hasattr(master, "market_reference"):
        return ""
    code = cs.split_code(product.get("c") or "")[0]
    ref = master.market_reference(product.get("id"), product.get("n") or "", code)
    if not ref or ref <= 0:
        return ""
    if price > ref * ABNORMAL_RATIO and price - ref >= ABNORMAL_MIN_DIFF:
        return f"abnormal_ratio_name_only:{price}>{ref}x{ABNORMAL_RATIO:g}"
    # 2026-12-31 追加: 高レアリティ商品への異常安値（名前だけマッチの誤マッチ防止）
    rar = str(product.get("r") or "").upper()
    if (_HIGH_RARITY_RE.search(rar) and price > 0
            and price * ABNORMAL_LOW_RATIO <= ref and ref - price >= ABNORMAL_LOW_MIN_DIFF):
        return f"abnormal_low_name_only:{price}<{ref}/{ABNORMAL_LOW_RATIO:g}"
    return ""


def row_guard_reasons(product, price, src_name, code_present, master, post_tags=None, psa_post=False):
    """a/b（＋PSA10投稿・異常倍率）ガード。理由が空なら採用可。"""
    reasons = []
    if not name_in_source(product.get("n") or "", src_name):
        reasons.append("name_not_in_source")
    reasons += spec_tag_conflicts(product, src_name, master, post_tags)
    if psa_post and product.get("y") not in ("psa", "ars"):
        reasons.append("psa10_tag_mismatch")
    if not code_present:
        r = abnormal_price_reason(master, product, int(price))
        if r:
            reasons.append(r)
    return reasons


# BOXのシュリンク有/無ペア（5900/5200 等、4桁以上）だけを対象にする（カード番号 347/190 等は除外）
_RATIO_PAIR_RE = re.compile(r"[1-9]\d{3,5}\s*/\s*[1-9]\d{3,5}")

_SMALL_PRICE_RE = re.compile(r"(?:¥|￥)\s*[0-9]{1,2}(?![0-9,])|(?<![0-9,])[0-9]{1,2}\s*円")

def count_price_tokens(text):
    spans = []
    for pat in PRICE_PATTERNS + [_SMALL_PRICE_RE]:
        for m in pat.finditer(text):
            spans.append((m.start(), m.end()))
    spans.sort()
    merged = []
    for s, e in spans:
        if merged and s < merged[-1][1]:
            continue
        merged.append((s, e))
    return len(merged)

def _card_code_spans(t):
    """カード番号らしい 3桁/3桁（085/078 等）の出現位置。日付のような 12/30 は拾わない。"""
    spans = []
    for m in re.finditer(r"(?<![0-9])\d{1,3}/\d{3}(?![0-9])", t):
        spans.append((m.start(), m.end()))
    return spans


def ambiguous_ocr_line(line):
    """OCR合成行が2商品・2価格（A 7300/6500 ¥70 B ¥13,000 等）を1行に混ぜている場合は誤爆の温床なので使わない。"""
    t = preprocess(line)
    n = count_price_tokens(t)
    if n >= 2:
        return "multi_price"
    if n >= 1 and _RATIO_PAIR_RE.search(t):
        return "ratio_pair_with_price"
    # 2026-12-30 追加: 1行に別カードの番号が2つ以上混ざっている場合（例「デカヌチャンex(093/071 SAR ミロカロスex(131/106 SAR) 税込 ¥11,000」）。
    # ただし「151/103・152/103」のように記号だけで並ぶ2枚1組カードは正常なので除外する。
    spans = _card_code_spans(t)
    if len(spans) >= 2:
        for (s0, e0), (s1, e1) in zip(spans, spans[1:]):
            gap = t[e0:s1]
            if not re.fullmatch(r"[\s・/／&＆,、\-–—()（）\[\]【】]*", gap):
                return "multi_code"
    return ""

COND_WORDS = ("買取", "買取価格", "買取表", "価格", "更新", "本日", "BOX", "ボックス", "未開封",
              "シュリンク", "あり", "なし", "有", "無", "テープカット", "テープあり", "テープなし",
              "高価", "高額", "単価", "強化", "募集", "募集中", "大募集", "限定", "1ED",
              "即金", "店頭", "持込", "持ち込み", "受付", "価格表", "買取価格表")


# --------------------------------------------------------------------------- text utils
def preprocess(s):
    s = str(s or "")
    # キーキャップ数字（6⃣0⃣0⃣円）→ 数字
    for d in "0123456789":
        s = s.replace(d + "\u20e3", d)
    s = s.replace("\ufe0f", "").replace("\u200d", "").replace("\u2060", "")
    s = unicodedata.normalize("NFKC", s)
    return s.replace("\u20e3", "")


def strip_symbols(s):
    out = []
    for ch in s:
        cat = unicodedata.category(ch)
        if cat[0] in ("L", "N"):
            out.append(ch)
        elif ch in "&＆・:：/()（）【】[]「」『』-－+＋．.’'％%":
            out.append(ch)
        else:
            out.append(" ")
    return re.sub(r"\s+", " ", "".join(out)).strip()


PRICE_PATTERNS = [
    re.compile(r"(?:¥|￥)\s*([0-9][0-9,]{2,9})"),
    re.compile(r"([0-9][0-9,]{2,9})\s*円"),
]


def extract_price(text):
    best = None
    for pat in PRICE_PATTERNS:
        m = pat.search(text)
        if m:
            v = int(m.group(1).replace(",", ""))
            if v >= 10 and (best is None or m.start() < best[1]):
                best = (v, m.start(), m.end())
    return best  # (price, start, end) or None


def extract_code(text):
    for pat in CODE_PATTERNS:
        m = pat.search(text)
        if m:
            return m.group(0)
    return ""


def find_rarity(text):
    m = RARITY_RE.search(" " + text + " ")
    if m:
        return m.group(1)
    for sym in ("★", "☆", "◆", "●"):
        if sym in text:
            return sym
    return ""


def clean_name(text):
    s = preprocess(text)
    s = strip_symbols(s)
    # 型番・レアリティ表記を除去
    s = re.sub(r"\d{1,3}/\d{1,3}(?:/[A-Za-z]+)?", " ", s)
    s = re.sub(r"\d{1,3}/[A-Za-z]{1,3}-?P", " ", s)
    s = re.sub(r"[A-Z]{1,4}\d{1,2}[A-Z]?-\d{2,3}", " ", s)
    s = re.sub(r"[\(（\[【]\s*(?:SAR|SRR|SR|AR|RRR|RR|UR|HR|MUR|MA|CSR|CHR|ACE|PROMO|FUR|BWR|SA|SP|PR)\s*[\)）\]】]", " ", s)
    s = RARITY_RE.sub(" ", " " + s + " ")
    s = re.sub(r"^(?:SAR|SRR|SR|AR|RRR|RR|UR|HR|MUR|MA|CSR|CHR|ACE|PROMO|FUR|BWR|SA|SP|PR)\s+", "", s.strip())
    # 条件・見出し語を除去
    for w in sorted(COND_WORDS, key=len, reverse=True):
        s = re.sub(r"(?<![A-Za-z])" + re.escape(w) + r"(?![A-Za-z])", " ", s, flags=re.I)
    s = re.sub(r"\bPSA\s*\d{1,2}\b", " ", s, flags=re.I)
    s = re.sub(r"\bPSA\b", " ", s, flags=re.I)
    s = re.sub(r"[\(（]\s*[\)）]", " ", s)
    s = re.sub(r"\s+", " ", s).strip(" -:：/・")
    return s


def name_variants(name):
    """表記ゆれ用の候補（元名 → 括弧除去 → 先頭/末尾トークン）。"""
    cands = [name]
    no_paren = re.sub(r"[\(（][^)）]*[\)）]", "", name).strip()
    if no_paren and no_paren not in cands:
        cands.append(no_paren)
    if " " in name:
        for tok in (name.split(" ")[0], name.split(" ")[-1]):
            if tok and tok not in cands:
                cands.append(tok)
    return [c for c in cands if c]


# --------------------------------------------------------------------------- matching a line
def _cond_candidates(p, flags):
    """サイトの condMatch を通る condition 文字列だけを優先順に返す。"""
    if p.get("y") in ("single", "psa", "ars", "pack"):
        if p.get("y") in ("psa", "ars"):
            return ["PSA" + cs.N(p.get("g") or "10")]
        if p.get("y") == "pack":
            return ["未開封"] if cs.cond_match(p.get("cond"), "未開封") else [p.get("cond") or "未開封"]
        return ["通常"]
    # box / carton
    order = []
    if flags.get("shr_none"):
        order += ["シュリンク無", "テープカット", "未開封", "シュリンク有"]
    elif flags.get("tape_cut"):
        order += ["テープカット", "シュリンク無", "未開封", "シュリンク有"]
    elif p.get("t") == "pokemon":
        order += ["シュリンク有", "未開封", "シュリンク無", "テープ付"]
    else:
        order += ["未開封", "シュリンク有", "シュリンク無", "テープ付"]
    valid = [c for c in order if cs.cond_match(p.get("cond"), c)]
    if valid:
        return valid
    # masterのcondをそのまま（未明記等は不可）
    raw = [t.strip() for t in re.split(r"[・/]", p.get("cond") or "") if t.strip()]
    return [t for t in raw if not cs.BANNED_COND.search(t)]


def analyze_line(line, pending_name, master, rarity_hint=""):
    """1行（または名前行＋価格行の組）から (product, price, conds, excerpt) 候補を返す。"""
    t = preprocess(line)
    pz = extract_price(t)
    if not pz:
        return []
    price, ps, pe = pz
    before = t[:ps]
    ctx = (pending_name + " " + t) if pending_name else t
    flags = {
        "shr_none": bool(re.search(r"シュリンク\s*(なし|無し|無|カット)|シュリ無", ctx))
        or ("開封済" in ctx and "未開封" not in ctx),
        "tape_cut": "テープカット" in ctx,
    }
    code = extract_code(t) or (extract_code(pending_name) if pending_name else "")
    rarity = find_rarity(t) or (find_rarity(pending_name) if pending_name else "") or (rarity_hint or "")
    name_part = clean_name(before)
    if not name_part and pending_name:
        name_part = clean_name(pending_name)
    psa_hint = re.search(r"PSA\s*(10|9)", ctx)

    # --- 誤爆防止（2026-12-24）: 別商品の目印語が文脈にある候補は使わない
    def single_ok(p):
        return p is not None and not cs.variant_blocked(p, ctx)

    def box_ok(p):
        if p is None or cs.is_card_coded_box(p):
            return False
        if p.get("id") == cs.THIRTY_CELEBRATION_BOX_ID and cs.is_30th_mixin(ctx):
            return False
        return not cs.variant_blocked(p, ctx)

    out = []
    # 1) PSA
    if psa_hint and code:
        grade = psa_hint.group(1)
        p = master.find_graded(name_part or clean_name(ctx), code=code, rarity=rarity, grade=grade)
        if p:
            out.append((p, price, _cond_candidates(p, flags), line))
            return out
    # 2) シングル
    names = name_variants(name_part) if name_part else []
    if code:
        for nm in names:
            p = master.find_single(nm, code, rarity=rarity or None)
            if single_ok(p):
                out.append((p, price, _cond_candidates(p, flags), line))
                return out
    else:
        # 2026-12-30 追加: 「リオル(でんこうせっか) ¥1,100」のように括弧内にカード名以外の
        # 特徴（わざ名など）が付いた行で、括弧を外した同名カードが別型番で複数ある場合（リオル等）は
        # 既存フィード採用実績で推測しない（M7のARリオルへ誤マッチした事例）。
        has_qualifier = bool(re.search(r"[（(][^）)]+[）)]", name_part or ""))
        for nm in names:
            p = master.find_single(nm, None, rarity=rarity or None)
            if single_ok(p):
                if has_qualifier and nm != name_part:
                    lst = list(master.s_by_name.get(cs.compact(nm), []))
                    if rarity:
                        lst = [q for q in lst if q.get("r") and cs.rarity_match(q["r"], rarity)]
                    ids = {cs.code_norm(cs.split_code(q.get("c") or "")[0]) or "" for q in lst}
                    # 仕様タグ矛盾で確実に弾かれる行（軍子宮(騎士団パラレル)等）は従来どおり
                    # guard理由を記録させるため通し、それ以外の推測マッチだけ止める。
                    if len(ids) > 1 and not spec_tag_conflicts(p, ctx, master):
                        continue
                out.append((p, price, _cond_candidates(p, flags), line))
                return out
    # 3) BOX
    box_names = []
    for src in (name_part, clean_name(ctx)):
        for v in name_variants(src):
            if v and v not in box_names:
                box_names.append(v)
    for nm in box_names:
        p = master.find_box(nm, allow_fuzzy=len(nm) >= 5)
        if box_ok(p):
            out.append((p, price, _cond_candidates(p, flags), line))
            return out
    return out


# --------------------------------------------------------------------------- OCR lines → synthetic text lines
def ocr_lines_to_text(lines, min_conf=0.45):
    """Vision OCR の行（text/conf/x/y/w/h）を、表の行ごとに「名前 型番 価格円」へ組み直す。"""
    good = []
    for ln in lines:
        txt = preprocess(ln.get("text", ""))
        if not txt.strip():
            continue
        if float(ln.get("conf", 0)) < min_conf:
            continue
        h = float(ln.get("h", 0.02))
        cy = float(ln.get("y", 0)) + h / 2
        good.append({"text": txt, "x": float(ln.get("x", 0)), "cy": cy, "h": h, "conf": float(ln.get("conf", 0))})
    if not good:
        return []
    hs = sorted(g["h"] for g in good)
    tol = max(0.008, hs[len(hs) // 2] * 0.6)
    good.sort(key=lambda g: -g["cy"])
    groups = []
    for g in good:
        if groups and abs(groups[-1][0]["cy"] - g["cy"]) <= tol:
            groups[-1].append(g)
        else:
            groups.append([g])
    out = []
    for grp in groups:
        grp.sort(key=lambda g: g["x"])
        price_idx = None
        for i, g in enumerate(grp):
            if extract_price(g["text"]):
                price_idx = i
                break
        if price_idx is None:
            continue
        # 価格セルの左側にあるセルを名前・型番とみなす（無ければ価格セル同一行の前置き）
        name_cells = [g["text"] for g in grp[:price_idx] if g["text"].strip()]
        ptxt = grp[price_idx]["text"]
        if not name_cells:
            # 「ミュウex 3,500円」のように1セル内に両方ある
            pz = extract_price(ptxt)
            name_cells = [ptxt[:pz[1]]] if pz and pz[1] > 0 else []
            ptxt = ptxt[pz[1]:pz[2]] if pz else ptxt
        synth = (" ".join(name_cells) + " " + ptxt).strip()
        if synth:
            out.append(synth)
    return out


# --------------------------------------------------------------------------- X fetch
def _http(url, headers=None, timeout=30, limit=12_000_000):
    req = urllib.request.Request(url, headers=headers or {"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        raw = r.read(limit + 1)
        enc = r.headers.get("Content-Encoding", "")
    if r.headers.get("Content-Type", "").startswith("application/json") and enc == "gzip":
        raw = gzip.decompress(raw)
    return raw


def _parse_iso_jst(s):
    if not s:
        return None
    v = str(s).strip()
    try:
        if v.endswith("Z"):
            dt = datetime.fromisoformat(v.replace("Z", "+00:00"))
        else:
            dt = datetime.fromisoformat(v)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(JST)
    except Exception:  # noqa: BLE001
        # Twitter format "Sun Dec 20 05:00:55 +0000 2026"
        try:
            return datetime.strptime(v, "%a %b %d %H:%M:%S %z %Y").astimezone(JST)
        except Exception:  # noqa: BLE001
            return None


def fetch_via_xsearch(handle, limit, xsearch_bin):
    p = subprocess.run([xsearch_bin, f"from:{handle}", "--limit", str(limit)],
                       capture_output=True, text=True, timeout=120)
    if p.returncode != 0:
        raise RuntimeError((p.stderr or p.stdout or "")[:200])
    out = p.stdout
    i = out.find("{")
    if i < 0:
        return []
    d, _ = cs.parse_extract_title(out, i)
    posts = ((d.get("data") or {}).get("posts")) or []
    res = []
    for x in posts:
        author = (x.get("author") or "").lower()
        if author and author != handle.lower():
            continue
        res.append({"text": x.get("text") or "", "time": x.get("time") or "", "url": x.get("url") or "",
                    "author": handle, "media": []})
    return res


def fetch_via_api(handle, limit, token, since):
    hdr = {"User-Agent": UA, "Authorization": "Bearer " + token}
    raw = _http("https://api.twitter.com/2/users/by/username/" + urllib.parse.quote(handle), headers=hdr, timeout=20)
    uid = (json.loads(raw).get("data") or {}).get("id")
    if not uid:
        return []
    q = urllib.parse.urlencode({
        "max_results": str(max(5, min(100, limit))),
        "tweet.fields": "created_at,attachments",
        "expansions": "attachments.media_keys",
        "media.fields": "url,type",
    })
    raw = _http(f"https://api.twitter.com/2/users/{uid}/tweets?{q}", headers=hdr, timeout=25)
    d = json.loads(raw)
    media = {}
    for m in ((d.get("includes") or {}).get("media") or []):
        if m.get("type") == "photo" and m.get("url"):
            media[m.get("media_key")] = m["url"]
    out = []
    for tw in d.get("data") or []:
        keys = ((tw.get("attachments") or {}).get("media_keys")) or []
        out.append({
            "text": tw.get("text") or "",
            "time": tw.get("created_at") or "",
            "url": f"https://x.com/{handle}/status/{tw.get('id')}",
            "author": handle,
            "media": [media[k] for k in keys if k in media],
        })
    return out


def fetch_via_syndication(handle, limit, since):
    url = f"https://cdn.syndication.twimg.com/timeline/profile?screen_name={urllib.parse.quote(handle)}&dnt=false&lang=ja"
    try:
        raw = _http(url, timeout=20)
    except Exception:  # noqa: BLE001
        return []
    if not raw or not raw.strip():
        return []
    try:
        d = json.loads(raw)
    except Exception:  # noqa: BLE001
        return []
    entries = []
    body = d.get("body") if isinstance(d, dict) else None
    if isinstance(body, str):
        m = re.search(r'<script id="__FRONTITY_CONNECT_STATE__" type="application/json">(.*?)</script>', body, re.S)
        if m:
            try:
                st = json.loads(m.group(1))
                for v in st.values():
                    for tf in (v.get("data") or {}).values() if isinstance(v, dict) else []:
                        tl = ((tf or {}).get("entries")) if isinstance(tf, dict) else None
                        if tl:
                            entries += tl
            except Exception:  # noqa: BLE001
                pass
    out = []
    for e in entries:
        tw = ((e or {}).get("content") or {}).get("tweet") if isinstance(e, dict) else None
        if not tw:
            continue
        tid = tw.get("id_str")
        text = tw.get("full_text") or tw.get("text") or ""
        med = [m.get("media_url_https") for m in ((tw.get("entities") or {}).get("media") or [])
               if m.get("type") == "photo" and m.get("media_url_https")]
        out.append({"text": text, "time": tw.get("created_at") or "",
                    "url": f"https://x.com/{handle}/status/{tid}", "author": handle, "media": med})
        if len(out) >= limit:
            break
    return out


def fetch_fx_media(handle, tweet_url):
    """fxtwitter で画像URL（原寸）だけを取る。取れなければ空。"""
    m = re.search(r"/status/(\d+)", tweet_url or "")
    if not m:
        return []
    tid = m.group(1)
    try:
        raw = _http(f"https://api.fxtwitter.com/{handle}/status/{tid}",
                    headers={"User-Agent": UA, "Accept": "application/json"}, timeout=20)
        d = json.loads(raw)
    except Exception:  # noqa: BLE001
        return []
    tw = d.get("tweet") or {}
    photos = []
    for x in ((tw.get("media") or {}).get("all") or []):
        if x.get("type") == "photo" and x.get("url"):
            photos.append(x["url"])
    return photos


# --------------------------------------------------------------------------- free mirrors (login/API key free)
# 2026-12-24 実測: MacBookには xsearch も X_BEARER_TOKEN も無い。syndication は HTTP 200・本文0バイトで
# 無言終了するため、ログイン不要の公開フロントエンド（nitter互換RSS / teapawt）を順に試す。
# (host, kind) の順。RSSは nitter 互換（dc:creator / pubDate / CDATA description）。
# 2026-12-24 実測: teapawt は 49/49 ハンドルが200・応答0.4秒前後・軽量で最も安定（RSSは最新20件）。
# 深い履歴（最大120件前後）が必要なとき用に xcopy.uk / nitter.netbub.com を次に置く
# （netbub は短時間に連続アクセスすると 429 になったので3番手。429/タイムアウトは次へ回る）。
MIRROR_SOURCES = [
    ("teapawt.org", "rss"),
    ("xcopy.uk", "rss"),
    ("nitter.netbub.com", "rss"),
    ("nitter.mizuki.st", "rss"),
    ("teapawt.org", "html"),
]
MIRROR_TIMEOUT = 10


def _orig_media_url(url):
    """pbs.twimg.com の画像URLを原寸（?name=orig）に揃える。"""
    u = html.unescape(str(url or "")).strip()
    if "pbs.twimg.com/" not in u:
        return u
    base, _, query = u.partition("?")
    params = [(k, v) for k, v in urllib.parse.parse_qsl(query, keep_blank_values=True)
              if k not in ("name", "format")]
    params.append(("name", "orig"))
    return base + "?" + urllib.parse.urlencode(params)


def _html_fragment_to_text(s):
    """ミラーRSS/HTMLの本文HTMLを素のテキストにする（タグ除去・<br>改行・エンティティ復元）。"""
    s = str(s or "")
    s = re.sub(r"<br\s*/?>", "\n", s, flags=re.I)
    s = re.sub(r"</p\s*>", "\n", s, flags=re.I)
    s = re.sub(r"<[^>]+>", "", s)
    s = html.unescape(s).replace("\u00a0", " ")
    s = re.sub(r"[ \t]+\n", "\n", s)
    s = re.sub(r"\n{3,}", "\n\n", s)
    return s.strip()


def _parse_pubdate(s):
    """RSSの pubDate（RFC822: Wed, 23 Dec 2026 11:30:02 GMT）を aware datetime に。"""
    v = str(s or "").strip()
    if not v:
        return None
    try:
        dt = email.utils.parsedate_to_datetime(v)
        if dt is not None and dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except Exception:  # noqa: BLE001
        return _parse_iso_jst(v)


def _parse_teapawt_date(s):
    """teapawt HTMLの tweet-date title（Dec 23, 2026 · 11:30 AM UTC）を aware datetime に。"""
    v = re.sub(r"\s+", " ", str(s or "").replace("\u00b7", " ")).strip()
    for fmt in ("%b %d, %Y %I:%M %p UTC", "%b %d, %Y %I:%M %p +0000"):
        try:
            return datetime.strptime(v, fmt).replace(tzinfo=timezone.utc)
        except Exception:  # noqa: BLE001
            pass
    return None


def parse_rss_posts(xml_text, handle, limit=None):
    """nitter / teapawt 互換RSS → 投稿dictリスト。

    空応答・ボットブロックページ・RSSでない本文は ValueError（「0件の成功」と誤認させない）。
    引用ツイート（<hr/> 以降の blockquote）は本文・画像とも主投稿に含めない。
    limit は互換引数（RSSの全件を新しい順で返し、時間窓での絞り込みは呼び出し側で行う）。
    """
    text = str(xml_text or "")
    if "<rss" not in text or "<item" not in text:
        raise ValueError("not_rss")
    items = re.findall(r"<item\b[^>]*>(.*?)</item>", text, re.S)
    if not items:
        raise ValueError("no_items")
    out = []
    for it in items:
        mc = re.search(r"<dc:creator>(.*?)</dc:creator>", it, re.S)
        creator = html.unescape(mc.group(1)).strip() if mc else ""
        if creator and creator.lstrip("@").lower() != handle.lower():
            continue  # 他アカウントのRT等
        mi = re.search(r"<guid[^>]*>(\d+)</guid>", it) or re.search(r"/status/(\d+)", it)
        if not mi:
            continue
        tid = mi.group(1)
        mp = re.search(r"<pubDate>(.*?)</pubDate>", it, re.S)
        dt = _parse_pubdate(html.unescape(mp.group(1))) if mp else None
        if not dt:
            continue
        md = re.search(r"<description><!\[CDATA\[(.*?)\]\]></description>", it, re.S)
        desc = md.group(1) if md else ""
        if not desc:
            mt = re.search(r"<title>(.*?)</title>", it, re.S)
            desc = mt.group(1) if mt else ""
        main_html = re.split(r"<hr\s*/?>", desc, maxsplit=1)[0]
        media = []
        for im in re.finditer(r'<img[^>]+src="([^"]+)"', main_html):
            u = html.unescape(im.group(1))
            if "pbs.twimg.com/media/" not in u:
                continue  # 動画サムネ等は対象外
            u = _orig_media_url(u)
            if u not in media:
                media.append(u)
        body = _html_fragment_to_text(main_html)
        body = re.sub(r"^Pinned:\s*", "", body)
        out.append({"text": body, "time": dt.isoformat(),
                    "url": f"https://x.com/{handle}/status/{tid}",
                    "author": handle, "media": media})
    if not out:
        raise ValueError("no_posts")
    out.sort(key=lambda p: _parse_iso_jst(p["time"]) or datetime.min.replace(tzinfo=timezone.utc), reverse=True)
    return out


def parse_teapawt_html(html_text, handle, limit=None):
    """teapawt のプロフィールHTML（timeline-item）→ 投稿dictリスト。

    ボットチェックページや空のHTMLは ValueError。引用部分（div class="quote"）の画像は含めない。
    """
    s = str(html_text or "")
    if 'class="timeline-item' not in s:
        raise ValueError("not_timeline_html")
    parts = re.split(r'<div class="timeline-item\s+', s)[1:]
    out = []
    for part in parts:
        mu = re.search(r'data-username="([^"]+)"', part)
        if mu and mu.group(1).lower() != handle.lower():
            continue
        mi = re.search(r"/status/(\d+)", part)
        if not mi:
            continue
        tid = mi.group(1)
        md = re.search(r'class="tweet-date"><a[^>]*title="([^"]+)"', part)
        dt = _parse_teapawt_date(md.group(1)) if md else None
        if not dt:
            continue
        mc = re.search(r'<div class="tweet-content media-body"[^>]*>(.*?)</div>', part, re.S)
        body = _html_fragment_to_text(mc.group(1)) if mc else ""
        # 引用ツイート（div class="quote..."）より前だけを主投稿の添付とみなす
        mq = re.search(r'<div class="quote\b', part)
        att = part[:mq.start()] if mq else part
        media = []
        for mh in re.finditer(r'class="still-image" href="([^"]+)"', att):
            u = html.unescape(mh.group(1))
            if "pbs.twimg.com/media/" not in u:
                continue
            u = _orig_media_url(u)
            if u not in media:
                media.append(u)
        out.append({"text": body, "time": dt.isoformat(),
                    "url": f"https://x.com/{handle}/status/{tid}",
                    "author": handle, "media": media})
    if not out:
        raise ValueError("no_posts")
    out.sort(key=lambda p: _parse_iso_jst(p["time"]) or datetime.min.replace(tzinfo=timezone.utc), reverse=True)
    return out


def _decode_http_body(raw):
    if isinstance(raw, (bytes, bytearray)) and raw[:2] == b"\x1f\x8b":
        try:
            return gzip.decompress(raw)
        except Exception:  # noqa: BLE001
            pass
    return raw


def fetch_via_mirror_rss(host, handle):
    url = f"https://{host}/{urllib.parse.quote(handle)}/rss"
    raw = _decode_http_body(_http(url, headers={**HDR, "Accept": "application/rss+xml, application/xml;q=0.9, */*;q=0.8"},
                                   timeout=MIRROR_TIMEOUT))
    return parse_rss_posts(raw.decode("utf-8", "replace") if isinstance(raw, (bytes, bytearray)) else raw, handle)


def fetch_via_mirror_html(host, handle):
    url = f"https://{host}/{urllib.parse.quote(handle)}"
    raw = _decode_http_body(_http(url, headers={**HDR, "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8"},
                                   timeout=MIRROR_TIMEOUT))
    return parse_teapawt_html(raw.decode("utf-8", "replace") if isinstance(raw, (bytes, bytearray)) else raw, handle)


def fetch_via_mirrors(handle, limit, cutoff, now, sources=None):
    """無料公開ミラーを順に試す。

    空応答・ボットブロック・RSS破損・古いだけのキャッシュ（時間窓内の投稿が0）は次へ回し、
    どれも時間窓内の投稿を返せなかった場合は、いちばん新しい内容を返す（取得自体は成功＝fresh 0扱い）。
    すべて失敗したら RuntimeError（呼び出し側で fetch_fail に数える）。
    戻り値: (posts, route)
    """
    srcs = MIRROR_SOURCES if sources is None else sources
    best = None  # (newest_dt, posts, route)
    errors = []
    upper = now + timedelta(minutes=10)
    for host, kind in srcs:
        try:
            if kind == "html":
                posts = fetch_via_mirror_html(host, handle)
            else:
                posts = fetch_via_mirror_rss(host, handle)
        except Exception as e:  # noqa: BLE001
            errors.append(f"{host}:{kind}:{str(e)[:60]}")
            continue
        if not posts:
            errors.append(f"{host}:{kind}:empty")
            continue
        times = [t for t in (_parse_iso_jst(p.get("time")) for p in posts) if t]
        if not times:
            errors.append(f"{host}:{kind}:no_time")
            continue
        newest = max(times)
        route = f"{host}:{kind}"
        if any(cutoff <= t <= upper for t in times):
            return posts, route
        if best is None or newest > best[0]:
            best = (newest, posts, route)
    if best is not None:
        return best[1], best[2]
    raise RuntimeError("all mirrors failed: " + "; ".join(errors)[:200])


def make_fetcher(now, max_age_hours, limit):
    """取得手段を handle ごとに順へフォールバックする fetcher(handle) -> posts を返す。

    1. xsearch（あれば） 2. X API v2（X_BEARER_TOKEN があれば）
    3. 無料公開ミラー（MIRROR_SOURCES を順に） 4. syndication（最後の保険）
    実際に採用した手段は fetcher.route_used[handle] に残る。全滅なら RuntimeError。
    """
    xsearch_bin = shutil.which("xsearch")
    token = os.environ.get("X_BEARER_TOKEN", "").strip()
    primary = "xsearch" if xsearch_bin else ("x_api_v2" if token else "mirror")
    cutoff = now - timedelta(hours=max_age_hours)
    route_used = {}

    def fetch(handle):
        errors = []
        if xsearch_bin:
            try:
                posts = fetch_via_xsearch(handle, limit, xsearch_bin)
                if posts:
                    route_used[handle] = "xsearch"
                    return posts
                errors.append("xsearch:empty")
            except Exception as e:  # noqa: BLE001
                errors.append("xsearch:" + str(e)[:80])
        if token:
            try:
                posts = fetch_via_api(handle, limit, token, now)
                if posts:
                    route_used[handle] = "x_api_v2"
                    return posts
                errors.append("x_api_v2:empty")
            except Exception as e:  # noqa: BLE001
                errors.append("x_api_v2:" + str(e)[:80])
        try:
            posts, route = fetch_via_mirrors(handle, limit, cutoff, now)
            if posts:
                route_used[handle] = "mirror:" + route
                return posts
            errors.append("mirror:empty")
        except Exception as e:  # noqa: BLE001
            errors.append("mirror:" + str(e)[:120])
        try:
            posts = fetch_via_syndication(handle, limit, now)
            if posts:
                route_used[handle] = "syndication"
                return posts
            errors.append("syndication:empty")
        except Exception as e:  # noqa: BLE001
            errors.append("syndication:" + str(e)[:80])
        raise RuntimeError("; ".join(errors)[:240])

    fetch.route_used = route_used
    return primary, fetch


# --------------------------------------------------------------------------- OCR
def run_swift_ocr(images, swift_script, cache_dir):
    """[{path, cache_key}] → {cache_key: [lines]}。swift が無い環境では None。"""
    if not images:
        return {}
    swift = shutil.which("swift")
    if not swift or not Path(swift_script).exists():
        return None
    result = {}
    todo = []
    cache_dir.mkdir(parents=True, exist_ok=True)
    for img in images:
        cf = cache_dir / (re.sub(r"[^A-Za-z0-9_.-]", "_", img["cache_key"]) + ".json")
        if cf.exists():
            try:
                result[img["cache_key"]] = json.loads(cf.read_text(encoding="utf-8"))
                continue
            except Exception:  # noqa: BLE001
                pass
        todo.append((img, cf))
    if todo:
        cmd = [swift, str(swift_script)] + [str(t[0]["path"]) for t in todo]
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=600)
        if p.returncode != 0:
            raise RuntimeError("swift OCR failed: " + (p.stderr or "")[:200])
        data = json.loads(p.stdout)
        by_file = {d.get("file"): d.get("lines") or [] for d in data}
        for img, cf in todo:
            lines = by_file.get(str(img["path"])) or []
            result[img["cache_key"]] = lines
            cf.write_text(json.dumps(lines, ensure_ascii=False), encoding="utf-8")
    return result


# --------------------------------------------------------------------------- main per-post processing
def process_posts(posts, target, master, now, ocr_results, official_source, kind_label):
    rows = []
    skipped = []
    shop = target["shop"]
    region = target.get("region") or "愛知"
    method = target.get("method") or "bring_in"
    for post in posts:
        dt = _parse_iso_jst(post.get("time"))
        if not dt:
            continue
        guard = guarded_post_reason(post.get("text") or "")
        if guard:
            skipped.append({"url": post.get("url"), "why": guard, "posted": dt.isoformat(timespec="seconds")})
            continue
        obs = dt.date().isoformat()
        posted = dt.isoformat(timespec="seconds")
        post_start = len(rows)
        checked = now.isoformat(timespec="seconds")
        jst_str = dt.strftime("%Y-%m-%d %H:%M")
        text = preprocess(post.get("text") or "")
        post_tags = post_spec_tags(text)
        rarity_hint = post_rarity_hint(text)
        psa_post = detect_psa10_context(text)

        def guard_reasons(p, price, src_name, code_present):
            return row_guard_reasons(p, price, src_name, code_present, master, post_tags, psa_post)

        def emit(matches, excerpt_src, src_name_text=None, code_present=True):
            src_name = (src_name_text if src_name_text is not None else " ".join(
                (excerpt_src or "").replace("本文表記:", "").replace("画像OCR表記:", "").split()))[:120]
            for p, price, conds, excerpt in matches:
                reasons = guard_reasons(p, price, src_name, code_present)
                if reasons:
                    skipped.append({"name": p.get("n"), "price": price, "why": reasons[0],
                                    "excerpt": src_name[:120], "reasons": reasons})
                    continue
                built = None
                for cond in conds:
                    terms = (f"{shop}のX投稿（{jst_str} JST）{kind_label}の記載価格。状態・在庫状況により変動あり。 "
                             + (excerpt_src or "").strip())
                    row = master.make_row(p["id"], shop=shop, region=region, method=method, price=int(price),
                                          condition=cond, source=official_source, url=post["url"], terms=terms,
                                          observed=obs, checked_at=checked, posted=posted, src_name=src_name)
                    if row and master.validate_row(row)[0]:
                        built = row
                        break
                if built:
                    rows.append(built)
                else:
                    skipped.append({"name": p.get("n"), "price": price, "why": "cond_validate_failed",
                                    "excerpt": excerpt[:120]})

        # --- テキスト投稿
        pending = ""
        for ln in (text or "").splitlines():
            ln = ln.strip()
            if not ln:
                continue
            t2 = preprocess(ln)
            pz = extract_price(t2)
            if not pz:
                cleaned = clean_name(ln)
                if cleaned and len(cleaned) >= 2 and not ln.startswith("http"):
                    pending = ln
                continue
            nm_before = clean_name(t2[:pz[1]])
            pend = pending if len(nm_before) < 2 else ""
            matches = analyze_line(ln, pend or None, master, rarity_hint=rarity_hint)
            if not matches and pending and not pend:
                matches = analyze_line(ln, pending, master, rarity_hint=rarity_hint)
                if matches:
                    pend = pending
            if matches:
                src_txt = (pend + " " + ln).strip() if pend else ln
                code_present = bool(extract_code(t2) or (pend and extract_code(pend)))
                emit(matches, "本文表記: " + re.sub(r"\s+", " ", ln)[:90],
                     src_name_text=re.sub(r"\s+", " ", src_txt)[:120], code_present=code_present)
                used_name = nm_before if len(nm_before) >= 2 else clean_name(pending)
                # BOXの見出し直後に「シュリンクなし 12600円」が続く形に備えて名前文脈を引き継ぐ
                pending = used_name if any(m[0].get("y") in ("box", "carton") for m in matches) else ""
            else:
                pending = ""

        # --- 画像OCR
        if ocr_results:
            for im in post.get("media") or []:
                key = im.get("cache_key") if isinstance(im, dict) else None
                if not key:
                    continue
                lines = ocr_results.get(key) or []
                if not lines:
                    continue
                synth_lines = ocr_lines_to_text(lines)
                pending = ""
                for ln in synth_lines:
                    amb = ambiguous_ocr_line(ln)
                    if amb:
                        skipped.append({"name": ln[:80], "why": "ocr_" + amb, "excerpt": ln[:120]})
                        pending = ""
                        continue
                    pz = extract_price(ln)
                    if not pz:
                        c = clean_name(ln)
                        if c and len(c) >= 2:
                            pending = ln
                        continue
                    matches = analyze_line(ln, pending if pending else None, master, rarity_hint=rarity_hint)
                    if matches:
                        src_txt = (pending + " " + ln).strip() if pending else ln
                        code_present = bool(extract_code(ln) or (pending and extract_code(pending)))
                        emit(matches, "画像OCR表記: " + re.sub(r"\s+", " ", ln)[:90],
                             src_name_text=re.sub(r"\s+", " ", src_txt)[:120], code_present=code_present)
                        pending = ln if any(m[0].get("y") in ("box", "carton") for m in matches) else ""
                    else:
                        pending = ""

        # 2026-12-30 追加: 同じ投稿の中で同じ商品・同じ条件に複数の異なる価格が出た場合は、
        # どちらが正しいか決められない（例: 同じ「メガゲッコウガex SAR」が 10,000円・20,000円）ので自動確定しない。
        post_rows = rows[post_start:]
        price_sets = {}
        for r in post_rows:
            price_sets.setdefault((r.get("product"), r.get("condition")), set()).add(r.get("price"))
        conflict_keys = {k for k, v in price_sets.items() if len(v) > 1}
        if conflict_keys:
            kept = []
            for r in post_rows:
                k = (r.get("product"), r.get("condition"))
                if k in conflict_keys:
                    skipped.append({"name": r.get("name"), "price": r.get("price"),
                                    "why": "multi_price_same_product",
                                    "prices": sorted(price_sets[k])})
                else:
                    kept.append(r)
            rows[post_start:] = kept
    return rows, skipped


def load_targets(path):
    p = Path(path)
    if not p.is_absolute():
        p = HERE / p
    d = json.loads(p.read_text(encoding="utf-8"))
    return d, p


def main():
    ap = argparse.ArgumentParser(description="CARD MARKET Mac patrol ③④ X（テキスト＋OCR）")
    ap.add_argument("--targets", default=str(HERE / "x_targets.json"))
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--repo", default=str(cs.DEFAULT_REPO))
    ap.add_argument("--state", default=str(cs.DEFAULT_STATE))
    ap.add_argument("--now", default="")
    ap.add_argument("--limit", type=int, default=20)
    ap.add_argument("--max-age-hours", type=float, default=48.0)
    ap.add_argument("--only", default="", help="カンマ区切りのhandleだけ処理（テスト用）")
    ap.add_argument("--no-ocr", action="store_true")
    ap.add_argument("--out", default="")
    args = ap.parse_args()
    now = cs.parse_now(args.now)
    checked = now.isoformat(timespec="seconds")
    state_dir = Path(args.state)
    state_dir.mkdir(parents=True, exist_ok=True)
    td, tpath = load_targets(args.targets)
    group = td.get("group") or tpath.stem
    targets = td.get("targets") or []
    if args.only:
        only = {s.strip().lower() for s in args.only.split(",") if s.strip()}
        targets = [t for t in targets if str(t.get("handle", "")).lower() in only]
    job_name = f"x_{group}"

    master = cs.Master.load(args.repo)
    feed, _ = cs.load_feed(args.repo)
    master.set_feed_counts(collections.Counter(r["product"] for r in feed["prices"]))
    try:
        sale_offers = cs.load_sale_offers(args.repo)
    except Exception:  # noqa: BLE001
        sale_offers = []
    master.set_market_refs(feed["prices"], sale_offers)

    method, fetcher = make_fetcher(now, args.max_age_hours, args.limit)
    route_used = getattr(fetcher, "route_used", None)
    if route_used is None:  # 参照を共有する（fetcher が記録した実際の経路を集計）
        route_used = {}
    cutoff = now - timedelta(hours=args.max_age_hours)
    handle_posts = {}
    fetch_status = {}
    fetch_ok = 0
    fetch_fail = 0
    # xsearch / ミラーは少数並列で取得（その他は控えめに2並列）
    workers = 4 if method in ("xsearch", "mirror") else 2
    with ThreadPoolExecutor(max_workers=workers) as ex:
        futs = {t["handle"]: ex.submit(fetcher, t["handle"]) for t in targets}
        for t in targets:
            h = t["handle"]
            try:
                posts = futs[h].result(timeout=180)
                n_all = len(posts)
                keep = []
                for p in posts:
                    dt = _parse_iso_jst(p.get("time"))
                    if dt and cutoff <= dt <= now + timedelta(minutes=10):
                        keep.append(p)
                handle_posts[h] = keep
                fetch_status[h] = {"ok": True, "fetched": n_all, "fresh": len(keep),
                                   "media": sum(len(p.get("media") or []) for p in keep),
                                   "method": route_used.get(h) or method}
                fetch_ok += 1
            except Exception as e:  # noqa: BLE001
                handle_posts[h] = []
                fetch_status[h] = {"ok": False, "error": str(e)[:160]}
                fetch_fail += 1
    route_counts = dict(collections.Counter(v.get("method") for v in fetch_status.values() if v.get("ok")))
    total_media = sum(v.get("media", 0) for v in fetch_status.values() if v.get("ok"))

    total_posts = sum(len(v) for v in handle_posts.values())
    if fetch_ok == 0 or total_posts == 0:
        out = {"ok": True, "job": job_name, "dry_run": args.dry_run, "at": checked, "method": method,
               "routes": route_counts,
               "skipped": "x_fetch_unavailable_or_no_recent_posts", "fetch_ok": fetch_ok, "fetch_fail": fetch_fail,
               "posts": total_posts, "media": total_media,
               "note": "X取得不可のため prices-latest.js は変更していません"}
        (state_dir / f"last_{job_name}.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
        print(json.dumps(out, ensure_ascii=False))
        return

    # --- 画像URL取得（fxtwitter）＋ OCR
    ocr_results = {}
    ocr_note = "not_run"
    if not args.no_ocr:
        img_dir = state_dir / "x_img"
        img_dir.mkdir(parents=True, exist_ok=True)
        tasks = []
        for t in targets:
            h = t["handle"]
            for idx, post in enumerate(handle_posts.get(h) or []):
                media = post.get("media") or []
                if not media and post.get("url"):
                    media = fetch_fx_media(h, post["url"])
                    post["media"] = media
                m_st = re.search(r'/status/(\d+)', post.get('url', ''))
                st_id = m_st.group(1) if m_st else str(idx)
                for j, url in enumerate(media[:8]):
                    tasks.append({"handle": h, "post": post, "url": url,
                                  "cache_key": f"{h}_{st_id}_{j}"})
        if tasks:
            def dl(tk):
                p = img_dir / (tk["cache_key"] + ".jpg")
                if not p.exists():
                    try:
                        data = _http(tk["url"], headers={"User-Agent": UA}, timeout=30, limit=8_000_000)
                        p.write_bytes(data)
                    except Exception:  # noqa: BLE001
                        return None
                tk["path"] = p
                return tk
            with ThreadPoolExecutor(max_workers=4) as ex:
                done = [x for x in ex.map(dl, tasks) if x]
            if done:
                try:
                    res = run_swift_ocr(done, HERE / "ocr_vision.swift", state_dir / "x_ocr")
                    if res is None:
                        ocr_note = "swift_unavailable"
                    else:
                        ocr_results = res
                        ocr_note = f"ok:{len(done)} images"
                        # post["media"] を dict 形式へ
                        for t in targets:
                            for post in handle_posts.get(t["handle"]) or []:
                                newm = []
                                for tk in done:
                                    if tk["post"] is post:
                                        newm.append({"cache_key": tk["cache_key"], "url": tk["url"]})
                                post["media"] = newm
                except Exception as e:  # noqa: BLE001
                    ocr_note = "error:" + str(e)[:120]
        else:
            ocr_note = "no_images"

    # --- 突合・行生成
    all_rows = []
    all_skipped = {}
    per_handle = {}
    for t in targets:
        h = t["handle"]
        posts = handle_posts.get(h) or []
        if not posts:
            per_handle[h] = {"posts": 0, "rows": 0}
            continue
        official_source = f"x-auto-{h}"
        rows, skipped = process_posts(posts, t, master, now, ocr_results, official_source,
                                      "「買取価格」" if True else "")
        all_rows.extend(rows)
        per_handle[h] = {"posts": len(posts), "rows": len(rows), "skipped": len(skipped)}
        if skipped:
            all_skipped[h] = skipped[:10]

    rows_dedup = list({(r["product"], r["shop"], r.get("condition")): r for r in all_rows}.values())
    owned_shops = {t["shop"] for t in targets}

    def mutate(f, n):
        st = cs.upsert_x_rows(f, rows_dedup, owned_shops, n)
        st["by_shop"] = dict(collections.Counter(r["shop"] for r in rows_dedup))
        return st

    meta = {"job": job_name, "group": group, "slot": "auto", "method": method, "routes": route_counts,
            "targets": len(targets),
            "handles_ok": fetch_ok, "handles_fail": fetch_fail, "posts": total_posts,
            "rows": len(rows_dedup), "ocr": ocr_note,
            "per_handle": per_handle, "fetch": fetch_status}
    labels = [f"Mac自動巡回 {job_name} X投稿({checked[:16].replace('T', ' ')} JST)"]
    out = cs.publish(job_name, mutate, repo=args.repo, dry_run=args.dry_run, now=now, meta=meta,
                     source_labels=labels, state_dir=state_dir, master=master, out=(args.out or None))
    out["method"] = method
    out["routes"] = route_counts
    out["ocr"] = ocr_note
    out["targets_ok"] = fetch_ok
    out["targets_fail"] = fetch_fail
    out["posts"] = total_posts
    out["media"] = total_media
    out["per_handle"] = per_handle
    out["fetch"] = fetch_status
    out["skipped_sample"] = all_skipped
    (state_dir / f"last_{job_name}.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(out, ensure_ascii=False))
    if not out.get("ok"):
        sys.exit(2)


if __name__ == "__main__":
    main()
