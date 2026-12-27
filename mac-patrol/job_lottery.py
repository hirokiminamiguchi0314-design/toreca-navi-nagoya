#!/usr/bin/env python3
"""⑤ 抽選・予約情報（自動取得）— CARD MARKET Mac patrol

抽選まとめページを「発見の索引」としてだけ使い、店舗・公式側の応募URLと
客観事実（商品名・店舗名・受付開始/締切・当選発表日・定価・受付区分・対象エリア・条件タグ）だけを
構造化して card-market/reservation-feed.js へ書き出す。

  * chusen-master.com/lotteries.html   … ポケカ抽選（全国オンライン＋愛知/東海の店頭）
  * tcg-chusen.com/pokeka/online/      … ポケカ全国オンライン（補完）
  * tcg-chusen.com/onepiece/online/    … ワンピース全国オンライン

保存する url は必ず店舗・公式側（公式通販、LivePocket、公式Xの告知、Googleフォーム等）のみ。
まとめサイトのURL・サイト名・紹介/要約文は一切保存しない（assert_safe で検査）。

出力形式は approved.js の cm=32〜40（ltFeed / window.cmReservationFeed）と100%互換:
  window.cmReservationFeed=[{...},...];

使い方:
  python3 job_lottery.py --dry-run
  python3 job_lottery.py
"""
from __future__ import annotations

import argparse
import collections
import gzip
import hashlib
import html as H
import json
import re
import sys
import time
import unicodedata
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urljoin, urlparse

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import common_sync as cs  # noqa: E402

JST = cs.JST
UA = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")
HDR = {"User-Agent": UA, "Accept-Language": "ja-JP,ja;q=0.9", "Accept-Encoding": "gzip"}
TIMEOUT = 60

CM_HTML_URL = "https://chusen-master.com/lotteries.html"
TCG_POKE_URL = "https://tcg-chusen.com/pokeka/online/"
TCG_ONEPIECE_URL = "https://tcg-chusen.com/onepiece/online/"
FEED_REL = Path("card-market") / "reservation-feed.js"

# まとめサイト（保存してはいけない文字列）
AGG_HOSTS = ("chusen-master.com", "tcg-chusen.com")
AGG_TOKENS = ("chusen-master", "tcg-chusen", "抽選マスター", "トレカ抽選ナビ")

# 出力 feed の必須キー（approved.js 互換）
REQUIRED_KEYS = ("id", "title", "name", "store", "url", "start", "end", "observed")


def N(x) -> str:
    return unicodedata.normalize("NFKC", str(x if x is not None else "")).strip()


def http_get(url, *, retries=2, timeout=TIMEOUT, limit=12_000_000):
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


def parse_iso(s):
    """JST付き datetime に変換。読めなければ None。"""
    s = N(s)
    if not s:
        return None
    try:
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", s):
            d = datetime.strptime(s, "%Y-%m-%d").replace(tzinfo=JST)
        else:
            d = datetime.fromisoformat(s.replace("Z", "+00:00"))
            if d.tzinfo is None:
                d = d.replace(tzinfo=JST)
        return d.astimezone(JST).replace(microsecond=0)
    except Exception:  # noqa: BLE001
        return None


def iso(d):
    return d.astimezone(JST).isoformat(timespec="seconds") if d else ""


def date_only(s):
    s = N(s)
    m = re.match(r"^(\d{4}-\d{2}-\d{2})", s)
    return m.group(1) if m else ""


def clean_text(s):
    x = H.unescape(N(s))
    return re.sub(r"\s+", " ", x).strip()


def official_url(u):
    """店舗・公式側の https URL だけを通す（まとめサイトは拒否）。"""
    if not isinstance(u, str):
        return ""
    u = u.strip()
    if not u.startswith("https://"):
        return ""
    low = u.lower()
    if any(t in low for t in AGG_TOKENS):
        return ""
    host = urlparse(u).netloc.lower()
    if any(host == h or host.endswith("." + h) for h in AGG_HOSTS):
        return ""
    return u


# --------------------------------------------------------------------------- エリア判定
# 店舗名・id の地名から都道府県を推定する（愛知/東海の店頭抽選を残すため）。
# 明確な都道府県名 → 地名キーワードの順に判定し、分からなければ "" を返す。
PREF_NAMES = (
    "北海道", "青森", "岩手", "宮城", "秋田", "山形", "福島", "茨城", "栃木", "群馬",
    "埼玉", "千葉", "東京", "神奈川", "新潟", "富山", "石川", "福井", "山梨", "長野",
    "岐阜", "静岡", "愛知", "三重", "滋賀", "京都", "大阪", "兵庫", "奈良", "和歌山",
    "鳥取", "島根", "岡山", "広島", "山口", "徳島", "香川", "愛媛", "高知", "福岡",
    "佐賀", "長崎", "熊本", "大分", "宮崎", "鹿児島", "沖縄",
)

# 地名キーワード（先頭ほど優先。曖昧な地名はより特定できる語を先に置く）
CITY_KEYWORDS = [
    # 東京（浜松町は静岡の浜松より先に判定）
    ("浜松町", "東京"), ("秋葉原", "東京"), ("池袋", "東京"), ("新宿", "東京"), ("渋谷", "東京"),
    ("錦糸町", "東京"), ("上野", "東京"), ("中野", "東京"), ("吉祥寺", "東京"), ("立川", "東京"),
    ("八王子", "東京"), ("町田", "東京"), ("高田馬場", "東京"), ("蒲田", "東京"), ("葛西", "東京"),
    ("大島", "東京"), ("新小岩", "東京"), ("竹の塚", "東京"), ("北千住", "東京"), ("神田", "東京"),
    ("有楽町", "東京"), ("銀座", "東京"), ("六本木", "東京"), ("恵比寿", "東京"), ("目黒", "東京"),
    ("品川", "東京"), ("赤羽", "東京"), ("王子", "東京"), ("巣鴨", "東京"), ("駒込", "東京"),
    ("田端", "東京"), ("荻窪", "東京"), ("阿佐ヶ谷", "東京"), ("武蔵野", "東京"), ("三鷹", "東京"),
    ("調布", "東京"), ("府中", "東京"), ("小金井", "東京"), ("国分寺", "東京"), ("練馬", "東京"),
    ("板橋", "東京"), ("北区", "東京"), ("足立", "東京"), ("荒川", "東京"), ("墨田", "東京"),
    ("江東", "東京"), ("葛飾", "東京"), ("江戸川", "東京"), ("世田谷", "東京"), ("杉並", "東京"),
    ("豊島", "東京"), ("文京", "東京"), ("台東", "東京"), ("ゲーマーズ", "東京"),
    # 神奈川
    ("横浜", "神奈川"), ("川崎", "神奈川"), ("本厚木", "神奈川"), ("厚木", "神奈川"), ("戸塚", "神奈川"),
    ("平塚", "神奈川"), ("藤沢", "神奈川"), ("茅ヶ崎", "神奈川"), ("相模原", "神奈川"), ("大和", "神奈川"),
    ("海老名", "神奈川"), ("小田原", "神奈川"), ("横須賀", "神奈川"), ("鎌倉", "神奈川"), ("逗子", "神奈川"),
    ("秦野", "神奈川"), ("伊勢原", "神奈川"), ("座間", "神奈川"), ("上大岡", "神奈川"), ("センター南", "神奈川"),
    ("あざみ野", "神奈川"), ("青葉台", "神奈川"), ("長津田", "神奈川"), ("二俣川", "神奈川"), ("港北", "神奈川"),
    ("綱島", "神奈川"), ("日吉", "神奈川"), ("武蔵小杉", "神奈川"), ("溝の口", "神奈川"), ("登戸", "神奈川"),
    ("新百合ヶ丘", "神奈川"), ("橋本", "神奈川"), ("相模大野", "神奈川"), ("中央林間", "神奈川"),
    # 埼玉
    ("大宮", "埼玉"), ("浦和", "埼玉"), ("川口", "埼玉"), ("川越", "埼玉"), ("所沢", "埼玉"), ("越谷", "埼玉"),
    ("草加", "埼玉"), ("春日部", "埼玉"), ("上尾", "埼玉"), ("蓮田", "埼玉"), ("与野", "埼玉"), ("志木", "埼玉"),
    ("富士見", "埼玉"), ("八潮", "埼玉"), ("三郷", "埼玉"), ("吉川", "埼玉"), ("さいたま", "埼玉"), ("新座", "埼玉"),
    ("朝霞", "埼玉"), ("和光", "埼玉"), ("蕨", "埼玉"), ("岩槻", "埼玉"), ("久喜", "埼玉"), ("加須", "埼玉"),
    ("熊谷", "埼玉"), ("深谷", "埼玉"), ("本庄", "埼玉"), ("東松山", "埼玉"), ("坂戸", "埼玉"), ("鶴ヶ島", "埼玉"),
    ("狭山", "埼玉"), ("入間", "埼玉"), ("飯能", "埼玉"),
    # 千葉
    ("千葉", "千葉"), ("船橋", "千葉"), ("市川", "千葉"), ("松戸", "千葉"), ("柏", "千葉"), ("流山", "千葉"),
    ("我孫子", "千葉"), ("野田", "千葉"), ("鎌ヶ谷", "千葉"), ("白井", "千葉"), ("印西", "千葉"), ("佐倉", "千葉"),
    ("四街道", "千葉"), ("八千代", "千葉"), ("習志野", "千葉"), ("浦安", "千葉"), ("市原", "千葉"),
    ("木更津", "千葉"), ("茂原", "千葉"), ("東金", "千葉"), ("成田", "千葉"), ("銚子", "千葉"), ("八街", "千葉"),
    # 茨城・栃木・群馬・山梨
    ("水戸", "茨城"), ("つくば", "茨城"), ("土浦", "茨城"), ("日立", "茨城"), ("ひたちなか", "茨城"),
    ("取手", "茨城"), ("守谷", "茨城"), ("龍ケ崎", "茨城"), ("牛久", "茨城"), ("古河", "茨城"),
    ("宇都宮", "栃木"), ("足利", "栃木"), ("佐野", "栃木"), ("小山", "栃木"), ("鹿沼", "栃木"),
    ("真岡", "栃木"), ("大田原", "栃木"), ("那須塩原", "栃木"),
    ("前橋", "群馬"), ("高崎", "群馬"), ("太田", "群馬"), ("伊勢崎", "群馬"), ("桐生", "群馬"), ("館林", "群馬"),
    ("甲府", "山梨"), ("富士吉田", "山梨"), ("富士河口湖", "山梨"), ("大月", "山梨"), ("韮崎", "山梨"),
    # 東海（愛知・岐阜・静岡・三重）
    ("名古屋", "愛知"), ("大須", "愛知"), ("名駅", "愛知"), ("栄", "愛知"), ("金山", "愛知"),
    ("藤が丘", "愛知"), ("豊田", "愛知"), ("岡崎", "愛知"), ("豊橋", "愛知"), ("豊川", "愛知"),
    ("一宮", "愛知"), ("春日井", "愛知"), ("安城", "愛知"), ("刈谷", "愛知"), ("半田", "愛知"),
    ("東浦", "愛知"), ("東海市", "愛知"), ("知多", "愛知"), ("長久手", "愛知"), ("日進", "愛知"),
    ("鳴海", "愛知"), ("堀田", "愛知"), ("熱田", "愛知"), ("千種", "愛知"), ("瑞穂", "愛知"),
    ("守山", "愛知"), ("志段味", "愛知"), ("高蔵寺", "愛知"), ("小牧", "愛知"), ("犬山", "愛知"),
    ("江南", "愛知"), ("稲沢", "愛知"), ("津島", "愛知"), ("大府", "愛知"), ("常滑", "愛知"),
    ("碧南", "愛知"), ("西尾", "愛知"), ("蒲郡", "愛知"), ("新城", "愛知"), ("瀬戸", "愛知"),
    ("尾張旭", "愛知"), ("北名古屋", "愛知"), ("清須", "愛知"), ("東郷", "愛知"), ("豊明", "愛知"),
    ("蟹江", "愛知"), ("弥富", "愛知"), ("岩倉", "愛知"), ("三好", "愛知"), ("田原", "愛知"),
    ("岐阜", "岐阜"), ("大垣", "岐阜"), ("各務原", "岐阜"), ("多治見", "岐阜"), ("土岐", "岐阜"),
    ("関市", "岐阜"), ("中津川", "岐阜"), ("美濃", "岐阜"), ("瑞浪", "岐阜"), ("羽島", "岐阜"),
    ("可児", "岐阜"), ("本巣", "岐阜"), ("下呂", "岐阜"), ("恵那", "岐阜"), ("養老", "岐阜"),
    ("海津", "岐阜"), ("美濃加茂", "岐阜"), ("郡上", "岐阜"), ("飛騨", "岐阜"), ("高山", "岐阜"),
    ("浜松", "静岡"), ("静岡", "静岡"), ("沼津", "静岡"), ("富士宮", "静岡"), ("富士市", "静岡"),
    ("三島", "静岡"), ("焼津", "静岡"), ("藤枝", "静岡"), ("島田", "静岡"), ("掛川", "静岡"),
    ("磐田", "静岡"), ("袋井", "静岡"), ("御殿場", "静岡"), ("熱海", "静岡"), ("伊東", "静岡"),
    ("清水", "静岡"), ("湖西", "静岡"), ("牧之原", "静岡"), ("菊川", "静岡"), ("下田", "静岡"),
    ("長泉", "静岡"), ("裾野", "静岡"), ("四日市", "三重"), ("松阪", "三重"), ("桑名", "三重"),
    ("鈴鹿", "三重"), ("名張", "三重"), ("尾鷲", "三重"), ("亀山", "三重"), ("鳥羽", "三重"),
    ("熊野", "三重"), ("伊賀", "三重"), ("志摩", "三重"), ("いなべ", "三重"), ("津市", "三重"),
    # 近畿
    ("大津", "滋賀"), ("彦根", "滋賀"), ("長浜", "滋賀"), ("近江八幡", "滋賀"), ("草津", "滋賀"),
    ("栗東", "滋賀"), ("甲賀", "滋賀"), ("東近江", "滋賀"), ("米原", "滋賀"), ("野洲", "滋賀"),
    ("京都", "京都"), ("宇治", "京都"), ("亀岡", "京都"), ("城陽", "京都"), ("長岡京", "京都"),
    ("八幡", "京都"), ("京田辺", "京都"), ("木津川", "京都"), ("舞鶴", "京都"), ("福知山", "京都"),
    ("大阪", "大阪"), ("梅田", "大阪"), ("難波", "大阪"), ("NAMBA", "大阪"), ("心斎橋", "大阪"),
    ("天王寺", "大阪"), ("京橋", "大阪"), ("鶴見", "大阪"), ("東大阪", "大阪"), ("堺", "大阪"),
    ("岸和田", "大阪"), ("豊中", "大阪"), ("吹田", "大阪"), ("茨木", "大阪"), ("高槻", "大阪"),
    ("枚方", "大阪"), ("寝屋川", "大阪"), ("守口", "大阪"), ("門真", "大阪"), ("大東", "大阪"),
    ("四條畷", "大阪"), ("交野", "大阪"), ("泉大津", "大阪"), ("和泉", "大阪"), ("高石", "大阪"),
    ("藤井寺", "大阪"), ("羽曳野", "大阪"), ("松原", "大阪"), ("富田林", "大阪"), ("河内長野", "大阪"),
    ("大阪狭山", "大阪"), ("泉佐野", "大阪"), ("泉南", "大阪"), ("阪南", "大阪"), ("熊取", "大阪"),
    ("田尻", "大阪"), ("貝塚", "大阪"), ("箕面", "大阪"), ("池田", "大阪"), ("能勢", "大阪"),
    ("神戸", "兵庫"), ("三宮", "兵庫"), ("姫路", "兵庫"), ("尼崎", "兵庫"), ("西宮", "兵庫"),
    ("芦屋", "兵庫"), ("伊丹", "兵庫"), ("宝塚", "兵庫"), ("川西", "兵庫"), ("猪名寺", "兵庫"),
    ("三田", "兵庫"), ("明石", "兵庫"), ("加古川", "兵庫"), ("高砂", "兵庫"), ("西脇", "兵庫"),
    ("三木", "兵庫"), ("小野", "兵庫"), ("加東", "兵庫"), ("加西", "兵庫"), ("丹波", "兵庫"),
    ("篠山", "兵庫"), ("養父", "兵庫"), ("朝来", "兵庫"), ("宍粟", "兵庫"), ("たつの", "兵庫"),
    ("相生", "兵庫"), ("赤穂", "兵庫"), ("洲本", "兵庫"), ("淡路", "兵庫"), ("豊岡", "兵庫"),
    ("奈良", "奈良"), ("大和郡山", "奈良"), ("橿原", "奈良"), ("生駒", "奈良"), ("香芝", "奈良"),
    ("大和高田", "奈良"), ("天理", "奈良"), ("桜井", "奈良"), ("五條", "奈良"), ("御所", "奈良"),
    ("和歌山", "和歌山"), ("田辺", "和歌山"), ("新宮", "和歌山"), ("海南", "和歌山"), ("御坊", "和歌山"),
    # 中国・四国
    ("岡山", "岡山"), ("倉敷", "岡山"), ("津山", "岡山"), ("玉野", "岡山"), ("笠岡", "岡山"),
    ("総社", "岡山"), ("高梁", "岡山"), ("新見", "岡山"), ("備前", "岡山"), ("瀬戸内", "岡山"),
    ("赤磐", "岡山"), ("浅口", "岡山"), ("真庭", "岡山"), ("美作", "岡山"), ("広島", "広島"),
    ("福山", "広島"), ("呉市", "広島"), ("三原", "広島"), ("尾道", "広島"), ("三次", "広島"),
    ("庄原", "広島"), ("東広島", "広島"), ("廿日市", "広島"), ("大竹", "広島"), ("山口", "山口"),
    ("下関", "山口"), ("宇部", "山口"), ("周南", "山口"), ("岩国", "山口"), ("防府", "山口"),
    ("徳島", "徳島"), ("鳴門", "徳島"), ("高松", "香川"), ("丸亀", "香川"), ("松山", "愛媛"),
    ("今治", "愛媛"), ("高知", "高知"), ("鳥取", "鳥取"), ("米子", "鳥取"), ("松江", "島根"),
    ("出雲", "島根"), ("浜田", "島根"),
    # 九州・沖縄
    ("福岡", "福岡"), ("博多", "福岡"), ("天神", "福岡"), ("小倉", "福岡"), ("北九州", "福岡"),
    ("久留米", "福岡"), ("飯塚", "福岡"), ("柳川", "福岡"), ("大牟田", "福岡"), ("八女", "福岡"),
    ("朝倉", "福岡"), ("糸島", "福岡"), ("宗像", "福岡"), ("福津", "福岡"), ("古賀", "福岡"),
    ("直方", "福岡"), ("田川", "福岡"), ("行橋", "福岡"), ("豊前", "福岡"), ("大川", "福岡"),
    ("佐賀", "佐賀"), ("唐津", "佐賀"), ("鳥栖", "佐賀"), ("多久", "佐賀"), ("伊万里", "佐賀"),
    ("武雄", "佐賀"), ("嬉野", "佐賀"), ("小城", "佐賀"), ("神埼", "佐賀"), ("白石", "佐賀"),
    ("長崎", "長崎"), ("佐世保", "長崎"), ("諫早", "長崎"), ("大村", "長崎"), ("島原", "長崎"),
    ("五島", "長崎"), ("平戸", "長崎"), ("松浦", "長崎"), ("雲仙", "長崎"),
    ("熊本", "熊本"), ("八代", "熊本"), ("人吉", "熊本"), ("玉名", "熊本"), ("山鹿", "熊本"),
    ("菊池", "熊本"), ("阿蘇", "熊本"), ("天草", "熊本"), ("水俣", "熊本"), ("荒尾", "熊本"),
    ("大分", "大分"), ("別府", "大分"), ("中津", "大分"), ("日田", "大分"), ("佐伯", "大分"),
    ("臼杵", "大分"), ("竹田", "大分"), ("宇佐", "大分"), ("国東", "大分"), ("由布", "大分"),
    ("宮崎", "宮崎"), ("都城", "宮崎"), ("延岡", "宮崎"), ("日向", "宮崎"), ("小林", "宮崎"),
    ("日南", "宮崎"), ("串間", "宮崎"), ("西都", "宮崎"), ("えびの", "宮崎"), ("高鍋", "宮崎"),
    ("鹿児島", "鹿児島"), ("霧島", "鹿児島"), ("薩摩川内", "鹿児島"), ("出水", "鹿児島"),
    ("指宿", "鹿児島"), ("枕崎", "鹿児島"), ("鹿屋", "鹿児島"), ("垂水", "鹿児島"),
    ("奄美", "鹿児島"), ("日置", "鹿児島"), ("姶良", "鹿児島"), ("曽於", "鹿児島"),
    ("沖縄", "沖縄"), ("那覇", "沖縄"), ("小禄", "沖縄"), ("糸満", "沖縄"), ("豊見城", "沖縄"),
    ("名護", "沖縄"), ("うるま", "沖縄"), ("宜野湾", "沖縄"), ("浦添", "沖縄"), ("読谷", "沖縄"),
    ("北谷", "沖縄"), ("宮古", "沖縄"), ("石垣", "沖縄"),
    # 東北
    ("仙台", "宮城"), ("石巻", "宮城"), ("塩竈", "宮城"), ("気仙沼", "宮城"), ("名取", "宮城"),
    ("多賀城", "宮城"), ("岩沼", "宮城"), ("登米", "宮城"), ("栗原", "宮城"), ("大崎", "宮城"),
    ("利府", "宮城"), ("福島", "福島"), ("郡山", "福島"), ("いわき", "福島"), ("会津", "福島"),
    ("白河", "福島"), ("須賀川", "福島"), ("喜多方", "福島"), ("二本松", "福島"), ("南相馬", "福島"),
    ("青森", "青森"), ("八戸", "青森"), ("弘前", "青森"), ("十和田", "青森"), ("むつ", "青森"),
    ("盛岡", "岩手"), ("一関", "岩手"), ("花巻", "岩手"), ("北上", "岩手"), ("奥州", "岩手"),
    ("秋田", "秋田"), ("横手", "秋田"), ("大館", "秋田"), ("能代", "秋田"), ("由利本荘", "秋田"),
    ("山形", "山形"), ("酒田", "山形"), ("鶴岡", "山形"), ("米沢", "山形"), ("天童", "山形"),
    # 北陸・信越・北海道
    ("新潟", "新潟"), ("長岡", "新潟"), ("上越", "新潟"), ("三条", "新潟"), ("新発田", "新潟"),
    ("小千谷", "新潟"), ("十日町", "新潟"), ("見附", "新潟"), ("村上", "新潟"), ("燕", "新潟"),
    ("糸魚川", "新潟"), ("妙高", "新潟"), ("五泉", "新潟"), ("阿賀野", "新潟"), ("佐渡", "新潟"),
    ("魚沼", "新潟"), ("湯沢", "新潟"), ("長野", "長野"), ("松本", "長野"), ("上田", "長野"),
    ("飯田", "長野"), ("軽井沢", "長野"), ("佐久", "長野"), ("小諸", "長野"), ("茅野", "長野"),
    ("諏訪", "長野"), ("岡谷", "長野"), ("伊那", "長野"), ("駒ヶ根", "長野"), ("飯山", "長野"),
    ("須坂", "長野"), ("千曲", "長野"), ("東御", "長野"), ("安曇野", "長野"), ("大町", "長野"),
    ("塩尻", "長野"), ("富山", "富山"), ("高岡", "富山"), ("魚津", "富山"), ("氷見", "富山"),
    ("滑川", "富山"), ("黒部", "富山"), ("砺波", "富山"), ("小矢部", "富山"), ("南砺", "富山"),
    ("射水", "富山"), ("上市", "富山"), ("立山", "富山"), ("金沢", "石川"), ("小松", "石川"),
    ("加賀", "石川"), ("白山", "石川"), ("野々市", "石川"), ("能美", "石川"), ("河北", "石川"),
    ("羽咋", "石川"), ("七尾", "石川"), ("輪島", "石川"), ("珠洲", "石川"), ("福井", "福井"),
    ("敦賀", "福井"), ("小浜", "福井"), ("大野", "福井"), ("勝山", "福井"), ("鯖江", "福井"),
    ("越前", "福井"), ("あわら", "福井"), ("坂井", "福井"), ("永平寺", "福井"), ("南越前", "福井"),
    ("札幌", "北海道"), ("函館", "北海道"), ("旭川", "北海道"), ("釧路", "北海道"), ("帯広", "北海道"),
    ("苫小牧", "北海道"), ("小樽", "北海道"), ("北見", "北海道"), ("室蘭", "北海道"), ("千歳", "北海道"),
    ("江別", "北海道"), ("恵庭", "北海道"), ("石狩", "北海道"), ("滝川", "北海道"), ("岩見沢", "北海道"),
]


def infer_pref(*texts):
    """店舗名などから都道府県を推定する（不明なら空文字）。"""
    s = N(" ".join(str(t or "") for t in texts))
    if not s:
        return ""
    # 1) 都道府県名がそのまま入っていれば最優先（ただし「東海」等は都道府県ではない）
    hits = [(s.find(p), p) for p in PREF_NAMES if p in s]
    if hits:
        hits.sort()
        return hits[0][1]
    # 2) 地名キーワード（長い語を優先して誤判定を防ぐ）
    up = s.upper()
    for kw, pref in CITY_KEYWORDS:
        if kw.upper() in up:
            return pref
    return ""


def clean_store_name(name):
    """「〜（大阪）」「〜（岐阜県各務原市・…オープン）」のような補足を外す。"""
    s = clean_text(name)
    def repl(m):
        inner = m.group(1)
        if re.search(r"[都道府県]$|[都道府県][・\s]|オープン|開店", inner) or infer_pref(inner):
            return ""
        return m.group(0)
    s = re.sub(r"[（(]([^（）()]{1,40})[）)]", repl, s)
    return s.strip() or clean_text(name)


# --------------------------------------------------------------------------- 商品メタ（kind / release / 定価 / 表記ゆれ）
PROD_ROW_RE = re.compile(
    r"\{\s*slug:\s*\"([^\"]+)\",\s*name:\s*\"([^\"]+)\",\s*kind:\s*\"([^\"]+)\","
    r"\s*release:\s*(?:\"([^\"]*)\"|null),\s*price:\s*(?:\"([^\"]*)\"|null),"
    r"\s*keys:\s*\[(.*?)\]",
    re.S,
)


def parse_products_js(text):
    out = []
    for m in PROD_ROW_RE.finditer(text):
        slug, name, kind, release, price, keys_raw = m.groups()
        keys = re.findall(r"\"([^\"]*)\"", keys_raw)
        out.append({
            "slug": slug, "name": name, "kind": kind,
            "release": release or "", "price": price or "",
            "keys": keys or [name],
        })
    return out


def norm_key(s):
    x = N(s).lower()
    x = re.sub(r"[\s　・「」『』（）()【】\[\]/／\-－–—:：'’\"]+", "", x)
    return x


def build_product_matcher(products):
    table = []
    for p in products:
        for k in list(p["keys"]) + [p["name"]]:
            nk = norm_key(k)
            if nk:
                table.append((nk, p))
    table.sort(key=lambda x: len(x[0]), reverse=True)

    def match(text):
        nt = norm_key(text)
        if not nt:
            return None
        for nk, p in table:
            if nk and nk in nt:
                return p
        return None

    return match


def plain_total_price(price_str):
    """products.js の price が「6,200円」のような総額表記なら整数にする（パック単価等は除外）。"""
    s = N(price_str)
    if not s or "パック" in s or "各" in s or "〜" in s or "～" in s:
        return None
    m = re.fullmatch(r"(\d{1,3}(?:,\d{3})*|\d{3,6})円", s)
    if not m:
        return None
    v = int(m.group(1).replace(",", ""))
    return v if 500 <= v <= 200000 else None


def price_from_text(text):
    s = N(text)
    vals = [int(x.replace(",", "")) for x in re.findall(r"(\d{1,3}(?:,\d{3})+|\d{4,6})\s*円", s)]
    vals = [v for v in vals if 500 <= v <= 200000]
    uniq = sorted(set(vals))
    if len(uniq) == 1:
        return uniq[0]
    return None


def price_from_requirement(text):
    s = N(text)
    pats = (
        r"1\s*BOX[^。\n]{0,24}?(\d{1,3}(?:,\d{3})+)円",
        r"(?:税込|定価)\s*(\d{1,3}(?:,\d{3})+)円",
    )
    vals = []
    for pat in pats:
        vals += [int(x.replace(",", "")) for x in re.findall(pat, s)]
    uniq = sorted({v for v in vals if 500 <= v <= 200000})
    if len(uniq) == 1:
        return uniq[0]
    return None


# --------------------------------------------------------------------------- 共通: 受付区分・条件・方法
RECEIVE_LABEL = {
    "A": "郵送・配送（全国）",
    "B": "店舗受取（関東）",
    "C": "店舗受取（関東以外）",
}
METHOD_LABEL_CM = {
    "web": "Web抽選",
    "app": "アプリ抽選",
    "store": "店頭抽選",
    "x": "X抽選",
    "invite": "招待制",
}
COND_LABEL_CM = {
    "会員登録": "会員登録",
    "アプリ": "アプリ",
    "購入実績": "購入実績",
    "本人確認": "本人確認",
    "SNS": "SNS",
    "その他": "その他",
}
COND_LABEL_TCG = {
    "会員": "会員登録",
    "アプリ": "アプリ",
    "レシート": "レシート",
    "購入履歴": "購入実績",
    "SNS応募": "SNS応募",
    "SNS抽選": "SNS応募",
    "本人確認": "本人確認",
}


def judge_kind(text):
    s = N(text)
    if re.search(r"抽選|応募|リポスト|フォロー|くじ|抽選券", s):
        return "lottery"
    if "予約" in s:
        return "reserve"
    return "lottery"


def method_label_tcg(o):
    m = N(o.get("method") or "")
    tags = [N(t) for t in (o.get("tags") or [])]
    url = str(o.get("url") or "")
    if "SNS" in m or "SNS応募" in tags or "x.com/" in url or "twitter.com/" in url:
        return "X抽選"
    if m == "オンライン":
        return "Web抽選"
    if "アプリ" in m or "アプリ" in tags:
        return "アプリ抽選"
    if "店頭" in m:
        return "店頭抽選"
    return m or "Web抽選"


def make_id(key):
    return "lt-" + hashlib.sha1(key.encode("utf-8")).hexdigest()[:12]


# --------------------------------------------------------------------------- 購入履歴必要 判定
# card-market/entry-launcher.js の「⚠️ 購入履歴必要」自動検出バッジと同じ規則。
# フラグは参考情報（フロントは feed の文面からも同じ判定をする）。
HIST_NEED_RE = re.compile(
    r"購入履歴|購入実績|ご?購入いただいた|ご?購入頂いた|ご利用いただいたお客様|過去に(ご)?購入|過去\s*[0-9]+\s*日|"
    r"購入者限定|以上(の|のご)?購入|購入のある方|購入のあるお客様|購入された方|購入済み|お買い上げ|お買い求め"
)
HIST_NONE_RE = re.compile(
    r"購入履歴(は|が|も)?\s*(不要|なし|無し|ありません|ない|不問|条件なし)|"
    r"購入実績(は|が|も)?\s*(不要|なし|無し|ありません|ない|不問|条件なし)|"
    r"購入履歴の条件(は|が)?(なし|ありません|不要)|購入(は|の)?(不要|不問)|購入条件なし|"
    r"誰でも(応募|参加|購入)|どなたでも|誰でもOK|"
    r"レシート(は|が|も)?\s*(不要|なし|無し|いりません|必要ありません)|レシート不要"
)
HIST_RECEIPT_RE = re.compile(r"レシート|領収書")
HIST_RECEIPT_COND_RE = re.compile(
    r"(レシート|領収書)[^。\n]{0,12}(必要|必須|提示|持参|確認|条件)|(必要|要|提示|持参|条件)[^。\n]{0,6}(レシート|領収書)"
)
HIST_KNOWN_HOSTS = ("gamesearch.base.ec", "card.luruna.jp", "pokemon.fukufukutoreka.com")
HIST_KNOWN_STORE_RE = re.compile(r"dandan|ダンダン|eightman|エイトマン|hobby\s*base|ホビーベース|ゲームサーチ|luruna|ルルナ", re.I)
HIST_SKIP_FIELDS = {"id", "url", "start", "end", "observed", "title", "kind", "verified"}


def _hist_norm(s) -> str:
    return re.sub(r"\s+", " ", unicodedata.normalize("NFKC", str(s or ""))).strip()


def needs_purchase_history(rec: dict) -> bool:
    """抽選レコードから「購入履歴が必要」な案件かを判定する。

    - 「購入履歴不要」「誰でも応募」「どなたでも」などの明確な不要表現を最優先で除外（誤爆防止）
    - 購入履歴キーワード → 条件文脈の「レシート」 → 既知の購入履歴系ショップ（URL・店名）の順で判定
    """
    if not isinstance(rec, dict):
        return False
    parts = [str(v) for k, v in rec.items() if k not in HIST_SKIP_FIELDS and isinstance(v, str) and v]
    text = _hist_norm(" ".join(parts))
    if text:
        if HIST_NONE_RE.search(text):
            return False
        if HIST_NEED_RE.search(text):
            return True
        if HIST_RECEIPT_RE.search(text):
            conds = _hist_norm(rec.get("conditions") or "")
            if HIST_RECEIPT_RE.search(conds) or HIST_RECEIPT_COND_RE.search(text):
                return True
    host = (urlparse(str(rec.get("url") or "")).hostname or "").lower()
    for h in HIST_KNOWN_HOSTS:
        if host == h or host.endswith("." + h):
            return True
    if HIST_KNOWN_STORE_RE.search(_hist_norm(rec.get("store") or "")):
        return True
    return False


# --------------------------------------------------------------------------- chusen-master
def _decode_js_array(text, marker):
    i = text.find(marker)
    if i < 0:
        raise ValueError("marker not found: " + marker)
    k = text.index("[", i)
    arr, _end = json.JSONDecoder().raw_decode(text, k)
    return arr


def _find_script_url(html_text, base_url, needle, fallback):
    for m in re.finditer(r"<script[^>]+src=\"([^\"]+)\"", html_text):
        src = m.group(1)
        if needle in src:
            return urljoin(base_url, src)
    return urljoin(base_url, fallback)


def collect_chusen_master(now, prod_match, html_text=""):
    stats = collections.Counter()
    if not html_text:
        html_text = http_get(CM_HTML_URL).decode("utf-8", "replace")
    lot_url = _find_script_url(html_text, CM_HTML_URL, "data/lotteries.js", "data/lotteries.js")
    lot_data = http_get(lot_url).decode("utf-8", "replace")
    arr = _decode_js_array(lot_data, "window.LOTTERIES")
    matcher = prod_match
    stats["fetched"] = len(arr)

    out = []

    def add_record(l, *, products_list, end_dt, start_dt, store, pref, url, receive_code, stats_key,
                   branch=False):
        name_products = "・".join(clean_text(x) for x in products_list if clean_text(x))
        if not name_products:
            stats["skip_no_product"] += 1
            return
        kind = judge_kind(name_products)
        kind_word = "抽選販売" if kind == "lottery" else "予約販売"
        name = name_products + "（" + kind_word + "）"
        p = matcher(name_products) if matcher else None
        category = (p["kind"] if p else "") or "ポケモンカード"
        rec = {
            "id": make_id("cm|" + str(stats_key)),
            "title": "pokemon",
            "name": name,
            "store": store,
            "url": url,
            "start": iso(start_dt),
            "end": iso(end_dt),
            "observed": iso(now),
            "verified": True,
            "kind": kind,
            "category": category,
            "region": "",
            "methodLabel": METHOD_LABEL_CM.get(str(l.get("method") or ""), "Web抽選"),
        }
        # region: 愛知 → 愛知 / 岐阜・三重・静岡 → 東海 / 郵送可(A) → 全国 / それ以外は除外
        # 支店展開（branch=True）は店頭受取なので、愛知・東海の店舗だけを残す
        if pref == "愛知":
            rec["region"] = "愛知"
        elif pref in ("岐阜", "三重", "静岡"):
            rec["region"] = "東海"
        elif receive_code == "A" and not branch:
            rec["region"] = "全国"
        else:
            stats["skip_outside_region"] += 1
            return
        if receive_code in RECEIVE_LABEL:
            rec["receive"] = RECEIVE_LABEL[receive_code]
        if p:
            if p.get("release"):
                rec["release"] = date_only(p["release"])
            pv = plain_total_price(p.get("price") or "")
            if pv:
                rec["price"] = pv
        if "price" not in rec:
            req = l.get("requirement") or ""
            pv = price_from_requirement(req)
            if pv:
                rec["price"] = pv
        res = date_only(l.get("result")) or (iso(parse_iso(l.get("result"))) if l.get("result") else "")
        if res:
            rec["result"] = res
        # 購入・受取期間
        bs = date_only(l.get("buy_start"))
        be = date_only(l.get("buy_end"))
        if bs and be:
            rec["pickup"] = bs if bs == be else bs + " 〜 " + be
        elif l.get("buy_text"):
            rec["pickup"] = clean_text(l.get("buy_text"))
        # 条件タグ
        conds = l.get("conditions")
        if isinstance(conds, list):
            labels = []
            for c in conds:
                lab = COND_LABEL_CM.get(N(c), N(c))
                if lab and lab not in labels:
                    labels.append(lab)
            rec["conditions"] = "・".join(labels) if labels else "条件なし"
        if "本人確認" in str(rec.get("conditions") or ""):
            rec["identity"] = "要本人確認"
        # 商品メタの正規キー（重複排除・カテゴリ補完用）
        pk = p["name"] if p else ""
        out.append((rec, pk))

    for l in arr:
        if not isinstance(l, dict):
            continue
        if l.get("tentative") and not l.get("start"):
            stats["skip_tentative"] += 1
            continue
        store_raw = clean_text(l.get("store"))
        if not store_raw:
            stats["skip_no_store"] += 1
            continue
        url = official_url(l.get("url"))
        if not url:
            stats["skip_no_official_url"] += 1
            continue
        pref = infer_pref(store_raw, l.get("id") or "")
        receive_code = str(l.get("receive") or "")
        products_list = l.get("products") or []

        # 「古本市場 各店」のような支店まとめは、受付中の支店ごとに展開する
        branches = l.get("branches")
        if isinstance(branches, list) and branches:
            parent_prefix = re.sub(r"\s*(?:各店)?[（(].*$", "", store_raw).strip() or store_raw
            for b in branches:
                if not isinstance(b, dict):
                    continue
                b_end = parse_iso(b.get("end"))
                if not b_end or b_end <= now:
                    continue
                b_url = official_url(b.get("url"))
                if not b_url:
                    stats["skip_branch_no_url"] += 1
                    continue
                b_name = clean_text(b.get("name"))
                b_pref = infer_pref(b_name)
                b_store = clean_store_name(parent_prefix + " " + re.sub(r"[（(].*?[）)]\s*$", "", b_name))
                b_start = parse_iso(l.get("start"))
                if not b_start:
                    md = re.search(r"(20\d{2})(\d{2})(\d{2})", str(l.get("id") or ""))
                    if md:
                        b_start = datetime(int(md.group(1)), int(md.group(2)), int(md.group(3)), tzinfo=JST)
                if not b_start or b_start > b_end:
                    b_start = datetime(now.year, now.month, now.day, tzinfo=JST)
                add_record(l, products_list=products_list, end_dt=b_end, start_dt=b_start,
                           store=b_store, pref=b_pref, url=b_url, receive_code="C",
                           stats_key="cm|branch|" + str(l.get("id")) + "|" + b_name, branch=True)
            continue

        end_dt = parse_iso(l.get("end"))
        if not end_dt or end_dt <= now:
            stats["skip_closed"] += 1
            continue
        start_dt = parse_iso(l.get("start"))
        if not start_dt:
            md = re.search(r"(20\d{2})(\d{2})(\d{2})", str(l.get("id") or ""))
            if md:
                try:
                    start_dt = datetime(int(md.group(1)), int(md.group(2)), int(md.group(3)), tzinfo=JST)
                except ValueError:
                    start_dt = None
        if not start_dt:
            start_dt = datetime(now.year, now.month, now.day, tzinfo=JST)
        if start_dt > end_dt:
            start_dt = datetime(now.year, now.month, now.day, tzinfo=JST)
        s = clean_text(store_raw)
        add_record(l, products_list=products_list, end_dt=end_dt, start_dt=start_dt, store=clean_store_name(s),
                   pref=pref, url=url, receive_code=receive_code, stats_key="cm|" + str(l.get("id")))

    stats["rows"] = len(out)
    return out, stats


# --------------------------------------------------------------------------- tcg-chusen
def _parse_tcg_data(html_text):
    m = re.search(r"<script[^>]*id=\"data\"[^>]*>(.*?)</script>", html_text, re.S)
    if not m:
        raise ValueError("tcg-chusen data script not found")
    return json.loads(m.group(1))


def collect_tcg(url, title, now, prod_match):
    stats = collections.Counter()
    html_text = http_get(url).decode("utf-8", "replace")
    d = _parse_tcg_data(html_text)
    cols = d.get("cols") or []
    rows = d.get("rows") or []
    lock_channel = (d.get("lock") or {}).get("channel") or "online"
    stats["fetched"] = len(rows)
    out = []
    for raw in rows:
        if not isinstance(raw, list):
            continue
        o = dict(zip(cols, raw))
        if str(o.get("channel") or "") != lock_channel:
            stats["skip_other_channel"] += 1
            continue
        end_dt = parse_iso(o.get("end"))
        if not end_dt or end_dt <= now:
            stats["skip_closed"] += 1
            continue
        u = official_url(o.get("url"))
        if not u:
            stats["skip_no_official_url"] += 1
            continue
        store = clean_store_name(o.get("store"))
        product = clean_text(o.get("product"))
        if not store or not product:
            stats["skip_empty"] += 1
            continue
        found = parse_iso(o.get("found_at"))
        fdate = found.date() if found else now.date()
        start_dt = datetime(fdate.year, fdate.month, fdate.day, tzinfo=JST)
        if start_dt >= end_dt:
            start_dt = datetime(now.year, now.month, now.day, tzinfo=JST)
        series = clean_text(o.get("series"))
        # 商品メタ・重複キーは series（シリーズ名）基準。福袋など複数商品を含む文言での誤一致を避ける
        p = prod_match(series) if (series and prod_match) else None
        pk = p["name"] if p else series
        category = (p["kind"] if p else "") or ("ポケモンカード" if title == "pokemon" else "ワンピースカード")
        kind = judge_kind(product)
        rec = {
            "id": make_id("tcg|" + title + "|" + str(o.get("key") or u + "|" + product)),
            "title": title,
            "name": product,
            "store": store,
            "url": u,
            "start": iso(start_dt),
            "end": iso(end_dt),
            "observed": iso(now),
            "verified": True,
            "kind": kind,
            "category": category,
            "region": "全国",
            "methodLabel": method_label_tcg(o),
            "receive": "郵送・配送（全国）",
        }
        if p:
            if p.get("release"):
                rec["release"] = date_only(p["release"])
            pv = plain_total_price(p.get("price") or "")
            if pv:
                rec["price"] = pv
        if "price" not in rec:
            pv = price_from_text(product)
            if pv:
                rec["price"] = pv
        tags = [N(t) for t in (o.get("tags") or []) if N(t)]
        if o.get("id_check") is True and "本人確認" not in tags:
            tags.append("本人確認")
        labels = []
        for t in tags:
            lab = COND_LABEL_TCG.get(t, t)
            if lab and lab not in labels:
                labels.append(lab)
        if labels:
            rec["conditions"] = "・".join(labels)
            if "本人確認" in labels:
                rec["identity"] = "要本人確認"
        out.append((rec, pk))
    stats["rows"] = len(out)
    return out, stats


# --------------------------------------------------------------------------- 統合・重複排除
def norm_store(s):
    x = N(s).lower()
    x = re.sub(r"[（(][^（）()]*[）)]", "", x)
    x = re.sub(r"[\s　・ｰ\-－_/／:：,，.。'\"「」『』]+", "", x)
    return x


def norm_url(u):
    return str(u or "").split("#")[0].strip()


def dedupe_records(items):
    """items: [(rec, product_key)] を重複排除して rec のリストを返す。"""
    merged = {}
    order = []

    def merge(base, rec):
        # 欠けている客観項目だけ補完する（url/name/storeは先勝ち）
        for f in ("price", "release", "result", "pickup", "conditions", "identity", "category", "receive", "limit"):
            if base.get(f) in (None, "") and rec.get(f) not in (None, ""):
                base[f] = rec[f]
        if not base.get("identity") and base.get("conditions") and "本人確認" in str(base.get("conditions")):
            base["identity"] = "要本人確認"

    for rec, pk in items:
        key = (rec["title"], norm_url(rec["url"]), norm_store(rec["store"]), norm_key(pk))
        if key in merged:
            merge(merged[key], rec)
            continue
        merged[key] = rec
        order.append(key)

    # product_key が空のレコードは、同じ (title, url, store) に非空キーが1件だけあるなら同一とみなす
    groups = {}
    for key in order:
        groups.setdefault(key[:3], []).append(key)
    drop = set()
    for gkey, keys in groups.items():
        nonempty = [k for k in keys if k[3]]
        empty = [k for k in keys if not k[3]]
        if len(nonempty) == 1 and empty:
            base_key = nonempty[0]
            for k in empty:
                merge(merged[base_key], merged[k])
                drop.add(k)
    return [merged[k] for k in order if k not in drop]


def assert_safe(records):
    if not isinstance(records, list) or not records:
        raise ValueError("empty reservation feed")
    ids = set()
    for r in records:
        for k in REQUIRED_KEYS:
            if r.get(k) in (None, ""):
                raise ValueError("missing key: " + k + " in " + str(r.get("id")))
        if r["id"] in ids:
            raise ValueError("duplicate id: " + r["id"])
        ids.add(r["id"])
        if not str(r["url"]).startswith("https://"):
            raise ValueError("non-https url: " + str(r["url"]))
        host = urlparse(str(r["url"])).netloc.lower()
        if any(host == h or host.endswith("." + h) for h in AGG_HOSTS):
            raise ValueError("aggregator url leaked: " + r["url"])
        if r.get("title") not in ("pokemon", "one_piece"):
            raise ValueError("bad title: " + str(r.get("title")))
        if "T" not in str(r["start"]) or "T" not in str(r["end"]):
            raise ValueError("start/end must be datetime: " + str(r["id"]))
        if DateLt(r["end"], r["start"]):
            raise ValueError("end <= start: " + str(r["id"]))
    blob = json.dumps(records, ensure_ascii=False)
    for tok in AGG_TOKENS:
        if tok.lower() in blob.lower():
            raise ValueError("aggregator token leaked: " + tok)
    return True


def DateLt(a, b):
    da, db = parse_iso(a), parse_iso(b)
    return bool(da and db and da < db)


def dump_feed(records):
    return "window.cmReservationFeed=" + json.dumps(records, ensure_ascii=False, separators=(",", ":")) + ";\n"


def load_existing(repo):
    p = Path(repo) / FEED_REL
    if not p.exists():
        return []
    try:
        raw = p.read_text(encoding="utf-8")
        i = raw.index("[")
        j = raw.rindex("]")
        arr = json.loads(raw[i:j + 1])
        return arr if isinstance(arr, list) else []
    except Exception:  # noqa: BLE001
        return []


# --------------------------------------------------------------------------- 公開（ロック + git pull --rebase → add → commit → push）
def publish_lottery(records, *, repo, dry_run, now, state_dir, meta=None, out=None):
    repo = Path(repo)
    now_s = iso(now)
    assert_safe(records)
    text = dump_feed(records)
    prev = load_existing(repo)
    prev_ids = {r.get("id") for r in prev if isinstance(r, dict)}
    new_ids = {r["id"] for r in records}
    base = {
        "ok": True, "job": "lottery", "at": now_s, "rows": len(records),
        "prev_rows": len(prev), "added": len(new_ids - prev_ids), "removed": len(prev_ids - new_ids),
    }
    if dry_run:
        if out:
            Path(out).write_text(text, encoding="utf-8")
        base["dry_run"] = True
        return base

    last_err = None
    with cs.state_lock(state_dir):
        for attempt in range(3):
            try:
                cs._git(repo, "fetch", "origin", "main", timeout=120)
                pull = cs._git(repo, "pull", "--rebase", "origin", "main", timeout=120, check=False)
                if pull.returncode != 0:
                    cs._git(repo, "rebase", "--abort", check=False)
                    raise RuntimeError("git pull --rebase failed: " + pull.stderr.strip()[:300])
                target = repo / FEED_REL
                tmp = target.with_suffix(".js.tmp")
                tmp.write_text(text, encoding="utf-8")
                tmp.replace(target)
                cs._git(repo, "add", str(FEED_REL))
                diff = cs._git(repo, "diff", "--cached", "--quiet", check=False)
                if diff.returncode == 0:
                    res = dict(base)
                    res.update({"dry_run": False, "committed": False, "pushed": False, "note": "no change"})
                    return res
                msg = "CARD MARKET mac-patrol (lottery): " + now_s
                cs._git(repo, "commit", "-m", msg, timeout=120)
                push = cs._git(repo, "push", "origin", "main", timeout=180, check=False)
                if push.returncode == 0:
                    res = dict(base)
                    res.update({"dry_run": False, "committed": True, "pushed": True})
                    return res
                last_err = push.stderr.strip()[:300]
                # リモートが進んでいた → 取り込み直して再適用
                cs._git(repo, "fetch", "origin", "main", timeout=120)
                cs._git(repo, "reset", "--hard", "origin/main", timeout=120)
                time.sleep(2 + attempt * 2)
            except Exception as e:  # noqa: BLE001
                last_err = str(e)
                cs._git(repo, "checkout", "--", str(FEED_REL), check=False)
                cs._git(repo, "rebase", "--abort", check=False)
                break
    res = dict(base)
    res.update({"ok": False, "dry_run": False, "error": last_err})
    return res


# --------------------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser(description="CARD MARKET Mac patrol ⑤ 抽選・予約情報 (公式URLのみ)")
    ap.add_argument("--dry-run", action="store_true", help="取得と検証のみ。git操作・本番書き換えなし")
    ap.add_argument("--repo", default=str(cs.DEFAULT_REPO))
    ap.add_argument("--state", default=str(cs.DEFAULT_STATE))
    ap.add_argument("--now", default="")
    ap.add_argument("--out", default="", help="--dry-run 時のプレビューJS出力先")
    ap.add_argument("--skip", default="", help="カンマ区切り除外: chusen_master,tcg_pokeka,tcg_onepiece")
    args = ap.parse_args()
    now = cs.parse_now(args.now)
    state_dir = Path(args.state)
    state_dir.mkdir(parents=True, exist_ok=True)
    skip = {s.strip() for s in args.skip.split(",") if s.strip()}

    # products.js（kind/release/定価/表記ゆれ）を事前に読む（失敗しても続行）
    prod_match = None
    cm_html = ""
    try:
        cm_html = http_get(CM_HTML_URL).decode("utf-8", "replace")
        prod_url = _find_script_url(cm_html, CM_HTML_URL, "data/products.js", "data/products.js")
        products = parse_products_js(http_get(prod_url).decode("utf-8", "replace"))
        if products:
            prod_match = build_product_matcher(products)
    except Exception:  # noqa: BLE001
        prod_match = None

    tasks = [
        ("chusen_master", "chusen-master", lambda: collect_chusen_master(now, prod_match, cm_html)),
        ("tcg_pokeka", "tcg-chusen-pokeka", lambda: collect_tcg(TCG_POKE_URL, "pokemon", now, prod_match)),
        ("tcg_onepiece", "tcg-chusen-onepiece", lambda: collect_tcg(TCG_ONEPIECE_URL, "one_piece", now, prod_match)),
    ]
    results = {}
    items = []
    succeeded = []
    for key, label, fn in tasks:
        if key in skip:
            results[key] = {"ok": False, "skipped": True}
            continue
        t0 = time.time()
        try:
            res_items, stats = fn()
            results[key] = {"ok": True, "stats": dict(stats), "sec": round(time.time() - t0, 1)}
            items.extend(res_items)
            succeeded.append(label)
        except Exception as e:  # noqa: BLE001
            results[key] = {"ok": False, "error": str(e)[:250], "sec": round(time.time() - t0, 1)}

    if not succeeded:
        print(json.dumps({"ok": False, "job": "lottery", "error": "all sources failed", "results": results},
                         ensure_ascii=False))
        sys.exit(1)

    records = dedupe_records(items)
    # 締切が近い順（開始前・受付中のみ）
    records.sort(key=lambda r: (parse_iso(r["end"]) or now, parse_iso(r["start"]) or now, r["id"]))

    # 「購入履歴が必要」フラグ（entry-launcher.js の自動検出バッジと同じ規則・参考情報）
    need_history = 0
    for r in records:
        if needs_purchase_history(r):
            r["needHistory"] = True
            need_history += 1

    # 同じ締切・URL・商品の重複が残っていないか最終確認
    try:
        assert_safe(records)
    except Exception as e:  # noqa: BLE001
        print(json.dumps({"ok": False, "job": "lottery", "error": "assert_safe failed: " + str(e)},
                         ensure_ascii=False))
        sys.exit(3)

    stats_summary = {
        "total": len(records),
        "lottery": sum(1 for r in records if r.get("kind") == "lottery"),
        "reserve": sum(1 for r in records if r.get("kind") == "reserve"),
        "by_title": dict(collections.Counter(r["title"] for r in records)),
        "by_region": dict(collections.Counter(r.get("region") or "" for r in records)),
        "by_method": dict(collections.Counter(r.get("methodLabel") or "" for r in records)),
        "need_history": need_history,
    }
    out = publish_lottery(records, repo=args.repo, dry_run=args.dry_run, now=now, state_dir=state_dir,
                          meta=stats_summary, out=(args.out or None))
    out["stats"] = stats_summary
    out["sources"] = {
        k: {"ok": bool(v.get("ok")), "skipped": bool(v.get("skipped")),
            "rows": (v.get("stats") or {}).get("rows", 0), "error": v.get("error", ""), "sec": v.get("sec")}
        for k, v in results.items()
    }
    out["source_detail"] = {k: (v.get("stats") or {}) for k, v in results.items()}
    (state_dir / "last_lottery.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(out, ensure_ascii=False))
    if not out.get("ok"):
        sys.exit(2)


if __name__ == "__main__":
    main()
