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

投稿取得の優先順:
  1. xsearch CLI（`from:<handle>` 検索。ある環境だけ）
  2. 環境変数 X_BEARER_TOKEN があれば X API v2
  3. 公開 syndication エンドポイント（取れる環境だけ）
画像の原寸URL取得: api.fxtwitter.com/<handle>/status/<id>（画像投稿のときだけ）
"""
from __future__ import annotations

import argparse
import collections
import fcntl
import gzip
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
    re.compile(r"[A-Z]{1,4}\d{1,2}[A-Z]?-\d{2,3}"),
]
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


def analyze_line(line, pending_name, master):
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
    rarity = find_rarity(t) or (find_rarity(pending_name) if pending_name else "")
    name_part = clean_name(before)
    if not name_part and pending_name:
        name_part = clean_name(pending_name)
    psa_hint = re.search(r"PSA\s*(10|9)", ctx)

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
            if p:
                out.append((p, price, _cond_candidates(p, flags), line))
                return out
    else:
        for nm in names:
            p = master.find_single(nm, None, rarity=rarity or None)
            if p:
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
        if p:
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


def make_fetcher(now, max_age_hours, limit):
    """使える取得手段を順に試す fetcher(handle) -> (posts, method) を返す。"""
    xsearch_bin = shutil.which("xsearch")
    token = os.environ.get("X_BEARER_TOKEN", "").strip()
    if xsearch_bin:
        return "xsearch", lambda h: fetch_via_xsearch(h, limit, xsearch_bin)
    if token:
        return "x_api_v2", lambda h: fetch_via_api(h, limit, token, now)
    return "syndication", lambda h: fetch_via_syndication(h, limit, now)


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
        obs = dt.date().isoformat()
        posted = dt.isoformat(timespec="seconds")
        checked = now.isoformat(timespec="seconds")
        jst_str = dt.strftime("%Y-%m-%d %H:%M")
        text = preprocess(post.get("text") or "")

        def emit(matches, excerpt_src):
            for p, price, conds, excerpt in matches:
                built = None
                for cond in conds:
                    terms = (f"{shop}のX投稿（{jst_str} JST）{kind_label}の記載価格。状態・在庫状況により変動あり。 "
                             + (excerpt_src or "").strip())
                    row = master.make_row(p["id"], shop=shop, region=region, method=method, price=int(price),
                                          condition=cond, source=official_source, url=post["url"], terms=terms,
                                          observed=obs, checked_at=checked, posted=posted, src_name=excerpt[:120])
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
            matches = analyze_line(ln, pending if len(nm_before) < 2 else None, master)
            if not matches and pending:
                matches = analyze_line(ln, pending, master)
            if matches:
                emit(matches, "本文表記: " + re.sub(r"\s+", " ", ln)[:90])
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
                    pz = extract_price(ln)
                    if not pz:
                        c = clean_name(ln)
                        if c and len(c) >= 2:
                            pending = ln
                        continue
                    matches = analyze_line(ln, pending if pending else None, master)
                    if matches:
                        emit(matches, "画像OCR表記: " + re.sub(r"\s+", " ", ln)[:90])
                        pending = ln if any(m[0].get("y") in ("box", "carton") for m in matches) else ""
                    else:
                        pending = ""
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

    method, fetcher = make_fetcher(now, args.max_age_hours, args.limit)
    cutoff = now - timedelta(hours=args.max_age_hours)
    handle_posts = {}
    fetch_status = {}
    fetch_ok = 0
    fetch_fail = 0
    # xsearch があるときは少数並列で取得（無い環境は syndication を1件ずつ）
    workers = 4 if method == "xsearch" else 2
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
                fetch_status[h] = {"ok": True, "fetched": n_all, "fresh": len(keep)}
                fetch_ok += 1
            except Exception as e:  # noqa: BLE001
                handle_posts[h] = []
                fetch_status[h] = {"ok": False, "error": str(e)[:160]}
                fetch_fail += 1

    total_posts = sum(len(v) for v in handle_posts.values())
    if fetch_ok == 0 or total_posts == 0:
        out = {"ok": True, "job": job_name, "dry_run": args.dry_run, "at": checked, "method": method,
               "skipped": "x_fetch_unavailable_or_no_recent_posts", "fetch_ok": fetch_ok, "fetch_fail": fetch_fail,
               "posts": total_posts, "note": "X取得不可のため prices-latest.js は変更していません"}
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

    meta = {"job": job_name, "group": group, "slot": "auto", "method": method, "targets": len(targets),
            "handles_ok": fetch_ok, "handles_fail": fetch_fail, "posts": total_posts,
            "rows": len(rows_dedup), "ocr": ocr_note,
            "per_handle": per_handle, "fetch": fetch_status}
    labels = [f"Mac自動巡回 {job_name} X投稿({checked[:16].replace('T', ' ')} JST)"]
    out = cs.publish(job_name, mutate, repo=args.repo, dry_run=args.dry_run, now=now, meta=meta,
                     source_labels=labels, state_dir=state_dir, master=master, out=(args.out or None))
    out["method"] = method
    out["ocr"] = ocr_note
    out["targets_ok"] = fetch_ok
    out["targets_fail"] = fetch_fail
    out["posts"] = total_posts
    out["per_handle"] = per_handle
    out["skipped_sample"] = all_skipped
    (state_dir / f"last_{job_name}.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(out, ensure_ascii=False))
    if not out.get("ok"):
        sys.exit(2)


if __name__ == "__main__":
    main()
