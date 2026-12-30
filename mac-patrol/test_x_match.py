#!/usr/bin/env python3
"""job_x_patrol.py のテキスト抽出＋DB突合ユニットテスト（ネットワーク不要）

実行: python3 test_x_match.py
内容:
  1. 実際のX投稿文面（テキスト買取表）からのカード名・型番・価格抽出 → 商品ID・価格・条件の一致
  2. キーキャップ数字（6⃣0⃣0⃣円）の価格抽出
  3. 「見出し行 → 価格・条件行」の文脈引き継ぎ（30th CELEBRATION 17000 / シュリンクなし 12600）
  4. OCR座標行（Vision出力を模したセル）→ 行再構成 → 突合
  5. 曖昧なカード名（同名複数商品）は推測せずスキップされること
  6. 生成した価格行がサイト互換の validate_row を通ること
"""
import collections
import json
import os
import re
import sys
from datetime import timedelta
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import common_sync as cs  # noqa: E402
import extra_stores as ex  # noqa: E402
import job_web_box as jb  # noqa: E402
import job_x_patrol as jx  # noqa: E402


def otachu_html(*tables):
    """おたちゅう ワンピースの構造を模した最小HTML（見出し＋テーブル）。"""
    out = []
    for title, hdr, trows in tables:
        out.append("<h2>%s</h2>" % title)
        out.append("<table><tr>" + "".join("<th>%s</th>" % h for h in hdr) + "</tr>")
        for r in trows:
            out.append("<tr>" + "".join("<td>%s</td>" % c for c in r) + "</tr>")
        out.append("</table>")
    return "".join(out)


def otachu_rows(master, html):
    now = cs.parse_now("2026-12-23T09:00:00+09:00")
    return ex._parse_otachu_single_page(
        master, html, "https://otachu-akiba.com/1gocard/buying_price/onepiececard/",
        "ワンピース シングルカード", "one_piece", now, now.isoformat(timespec="seconds"))


OTACHU_HDR_R = ["型番", "レア", "カード名", "買取金額", "更新"]
OTACHU_HDR_N = ["型番", "カード名", "買取金額", "更新"]
OTACHU_YGO_HDR = ["ＮＯ．", "レア", "カード名", "買取金額", "更新"]


def otachu_ygo_rows(master, html):
    now = cs.parse_now("2026-12-23T09:00:00+09:00")
    return ex._parse_otachu_single_page(
        master, html, "https://otachu-akiba.com/1gocard/buying_price/yugioh/",
        "遊戯王 シングルカード", "yu_gi_oh", now, now.isoformat(timespec="seconds"))


def cr_item(**kw):
    d = {"id": 1, "name": "", "extra_difference": "", "rarity": "", "model_number": "", "amount": 0,
         "product_category": "シングル", "display_category": "通常弾",
         "updated_at": "2026-12-23T09:05:10+09:00"}
    d.update(kw)
    return d


def cardrush_rows(master, items, title):
    now = cs.parse_now("2026-12-23T09:00:00+09:00")
    url = "https://cardrush.media/" + ("onepiece" if title == "one_piece" else "yugioh") + "/buying_prices"
    rows, _st = ex._parse_cardrush_items(master, items, title, "テスト", url, now,
                                         now.isoformat(timespec="seconds"))
    return rows


def bw_item(**kw):
    d = {"id": 1, "name": "", "fname": "", "rarity": {"slip": ""}, "cardset": {"slip": ""},
         "comment": "", "price": 0, "is_sold_out": False}
    d.update(kw)
    return d


def bigweb_rows(master, items):
    now = cs.parse_now("2026-12-23T09:00:00+09:00")
    rows, _st = ex._parse_bigweb_items(master, items, now, now.isoformat(timespec="seconds"))
    return rows


def build_master(repo=None):
    m = cs.Master.load(repo)
    # ユニットテストは日々の prices-latest.js 変動に左右されないよう固定実績を使う
    m.set_feed_counts(collections.Counter({
        "product_b7da2e2890cc734eb5a5": 10,  # トウコ
        "product_d2b8b17aacb56ca87ca1": 10,  # タケシのスカウト
        "product_13becfc22a4427557ec2": 10,  # ワンダーパッチ
        "product_9a94737616fbe3150fc9": 10,  # ミュウex 347/190
        "product_c4df414c32f6823bb4c5": 10,  # ミュウex 205/165
        "product_1171c85d8e32bfb25111": 10,  # サーナイトex 101/078
        "product_eb443be1f8504a0f56f9": 10,  # ピカチュウex 234/193
        "product_f7c1d7e048034a01e77d": 10,  # メガルカリオZex 114/078
        "product_f36ef6e103daa24542c6": 10,  # ポケパッド
        "product_e1a3ebc23a89d948618a": 10,  # ハイパーボール
    }))
    return m


def run_text(master, text, target=None, url="https://x.com/test/status/1", time_s="2026-12-20T05:00:00Z"):
    target = target or {"handle": "test", "shop": "テスト店", "region": "愛知", "method": "bring_in"}
    now = cs.parse_now("2026-12-21T00:30:00+09:00")
    post = {"text": text, "time": time_s, "url": url, "author": "test", "media": []}
    rows, skipped = jx.process_posts([post], target, master, now, {}, "x-auto-test", "「買取価格」")
    return rows, skipped


def keyset(rows):
    return {(r["product"], r["price"], r["condition"]) for r in rows}


def main():
    m = build_master()
    passed = failed = 0

    def check(name, cond, detail=""):
        nonlocal passed, failed
        if cond:
            passed += 1
            print(f"PASS {name}")
        else:
            failed += 1
            print(f"FAIL {name} {detail}")

    # 1) Wonder Liz 汎用買取表（本文）
    text = ("【WonderLiz #ポケカ 買取情報】\n\n🚃名古屋大須上前津駅ｽｸﾞのﾜﾝﾘｽﾞです🚃\n\n"
            "🏮本日の高価買取表となります🏮\n\nスタンダードレギュレーション買取表\n"
            "📈トウコ　150円\n📈ロケット団のラムダ　250円\n📈タケシのスカウト　250円\n📈ワンダーパッチ　250円\n\n"
            "その他の汎用札も大募集中です！")
    rows, _ = run_text(m, text)
    got = keyset(rows)
    check("wonderliz トウコ 150", ("product_b7da2e2890cc734eb5a5", 150, "通常") in got)
    check("wonderliz タケシのスカウト 250", ("product_d2b8b17aacb56ca87ca1", 250, "通常") in got)
    check("wonderliz ワンダーパッチ 250", ("product_13becfc22a4427557ec2", 250, "通常") in got)
    # 同名商品が複数ある「ロケット団のラムダ」は推測せずスキップ
    check("wonderliz 曖昧名はスキップ", all("ラムダ" not in r["name"] for r in rows), str(got))
    check("wonderliz 行数3", len(rows) == 3, str(len(rows)))

    # 2) プレイズ名駅 緊急買取（型番+レアリティ+価格）
    text2 = "【ポケカ緊急買取募集】\nAR ペルシアン (089/078) 200円\nAR ガラルニャース (117/103) 200円\nAR カメックス(081/078) 200円"
    rows2, _ = run_text(m, text2)
    got2 = keyset(rows2)
    check("playze ペルシアン 200", ("product_79e16861c0940cc7206b", 200, "通常") in got2)
    check("playze ガラルニャース 200", ("product_daca035dffd8e32426ad", 200, "通常") in got2)
    check("playze カメックス 200", ("product_1808f683b7285b6eb437", 200, "通常") in got2)
    check("playze 行数3", len(rows2) == 3, str(len(rows2)))

    # 3) 買取番長 BOX見出し＋価格行（見出し→価格の文脈、複数BOX）
    text3 = ("OP17 世界最強の戦士 BOX\n🔥🔥🔥8500円🔥🔥🔥\n\n"
             "EB-05 Heroines Edition vol.2 BOX\n🔥🔥🔥8200円🔥🔥🔥")
    rows3, _ = run_text(m, text3)
    got3 = keyset(rows3)
    check("bancho 世界最強の戦士 8500", ("product_d7b088cba020dc39e243", 8500, "シュリンク有") in got3, str(got3))
    check("bancho Heroines EB-05 8200", ("product_40f6971b8733c1fad2e4", 8200, "シュリンク有") in got3, str(got3))

    # 4) 30th CELEBRATION 見出し → 「シュリンクなし」の条件引き継ぎ
    text4 = "30th CELEBRATION 17000円\nシュリンクなし 12600円"
    rows4, _ = run_text(m, text4)
    got4 = keyset(rows4)
    check("30th シュリンク有 17000", ("product_c99e20968866a7d74559", 17000, "シュリンク有") in got4, str(got4))
    check("30th シュリンク無 12600", ("product_c99e20968866a7d74559", 12600, "シュリンク無") in got4, str(got4))

    # 5) 幸せを呼ぶ3匹（型番つきシングル）
    text5 = "幸せを呼ぶ3匹 買取大募集中\nミュウex 347/190 50,000円\nミュウex 205/165 25,000円\nサーナイトex 101/078 18,000円"
    rows5, _ = run_text(m, text5)
    got5 = keyset(rows5)
    check("miux 347/190 50000", ("product_9a94737616fbe3150fc9", 50000, "通常") in got5, str(got5))
    check("miux 205/165 25000", ("product_c4df414c32f6823bb4c5", 25000, "通常") in got5, str(got5))
    check("sirnight 101/078 18000", ("product_1171c85d8e32bfb25111", 18000, "通常") in got5, str(got5))

    # 6) キーキャップ数字（6⃣0⃣0⃣円）
    text6 = "📱ポケパッド　6⃣0⃣0⃣円📱\n🟡ハイパーボール　1⃣2⃣0⃣円🟡"
    rows6, _ = run_text(m, text6)
    got6 = {(r["name"], r["price"]) for r in rows6}
    check("keycap ポケパッド 600", ("ポケパッド", 600) in got6, str(got6))
    check("keycap ハイパーボール 120", ("ハイパーボール", 120) in got6, str(got6))

    # 7) PSA10 テキスト（型番+レアリティ+価格）
    text7 = "PSA10 ピカチュウex 234/193 SAR 35,100円"
    rows7, _ = run_text(m, text7)
    got7 = keyset(rows7)
    check("PSA10 ピカチュウex 234/193 35100", ("product_eb443be1f8504a0f56f9", 35100, "PSA10") in got7, str(got7))

    # 8) OCR座標行（Vision出力を模した表セル）→ 行再構成 → 突合
    ocr_lines = [
        {"text": "ハドウシーカー", "conf": 0.95, "x": 0.10, "y": 0.80, "w": 0.30, "h": 0.04},
        {"text": "5,900円", "conf": 0.95, "x": 0.60, "y": 0.80, "w": 0.20, "h": 0.04},
        {"text": "メガルカリオZex", "conf": 0.93, "x": 0.10, "y": 0.70, "w": 0.30, "h": 0.04},
        {"text": "MUR", "conf": 0.91, "x": 0.42, "y": 0.70, "w": 0.08, "h": 0.04},
        {"text": "114/078", "conf": 0.94, "x": 0.50, "y": 0.70, "w": 0.15, "h": 0.04},
        {"text": "30,000円", "conf": 0.95, "x": 0.75, "y": 0.70, "w": 0.20, "h": 0.04},
        {"text": "メガルカリオZex", "conf": 0.20, "x": 0.10, "y": 0.60, "w": 0.30, "h": 0.04},
        {"text": "9,999円", "conf": 0.20, "x": 0.75, "y": 0.60, "w": 0.20, "h": 0.04},
    ]
    synth = jx.ocr_lines_to_text(ocr_lines)
    check("ocr 行再構成 2行", len(synth) == 2, str(synth))
    target = {"handle": "GIRAFULL_nagoya", "shop": "GIRAFULL名古屋大須店", "region": "愛知", "method": "bring_in"}
    now = cs.parse_now("2026-12-21T00:30:00+09:00")
    post = {"text": "https://t.co/xxxx", "time": "2026-12-20T03:30:58Z",
            "url": "https://x.com/GIRAFULL_nagoya/status/9", "author": "GIRAFULL_nagoya",
            "media": [{"cache_key": "k1", "url": "https://pbs.twimg.com/media/x.jpg"}]}
    ocr_results = {"k1": ocr_lines}
    rows8, _ = jx.process_posts([post], target, m, now, ocr_results, "x-auto-GIRAFULL_nagoya", "「買取価格」")
    got8 = keyset(rows8)
    check("ocr ハドウシーカー 5900", ("product_4b00eca06337d065e8ac", 5900, "シュリンク有") in got8, str(got8))
    check("ocr メガルカリオZex MUR 114/078 30000", ("product_f7c1d7e048034a01e77d", 30000, "通常") in got8, str(got8))
    check("ocr 低信頼行(conf0.20)は不採用", all(r["price"] != 9999 for r in rows8), str(got8))

    # 9) 生成行がサイト互換 validate_row を通り、必須項目が入っている
    allrows = rows + rows2 + rows3 + rows4 + rows5 + rows6 + rows7 + rows8
    bad = [m.validate_row(r) for r in allrows if not m.validate_row(r)[0]]
    check("validate_row 全行通過", not bad, str(bad[:3]))
    check("shop/region/method/source/url/terms 設定",
          all(r["shop"] and r["region"] and r["method"] and r["officialSource"] == "x-auto-test"
              and r["url"].startswith("https://") and r["terms"] for r in rows + rows2 + rows3))
    check("OCR行のurl/terms", all(r["url"] == "https://x.com/GIRAFULL_nagoya/status/9" and "画像OCR表記" in r["terms"]
                               for r in rows8))

    # 10) レアリティ不一致は誤突合しない（114/078 はMUR。SAR表記なら不採用）
    check("レアリティ不一致は突合しない", m.find_single("メガルカリオZex", "114/078", "SAR") is None)

    # 11) X行の追記・更新マージ（同じ商品×店舗は新しい投稿の条件組で置換、既存が新しければスキップ、古い行は掃除）
    def xrow(pid, cond, price, obs):
        return {"product": pid, "shop": "テスト店", "condition": cond, "price": price, "observed": obs,
                "type": "box", "officialSource": "x-auto-test"}
    feed = {"prices": [xrow("A", "シュリンク有", 100, "2026-12-20"), xrow("A", "シュリンク無", 80, "2026-12-20"),
                       xrow("C", "未開封", 500, "2026-12-10"), xrow("D", "未開封", 300, "2026-12-20"),
                       xrow("F", "未開封", 400, "2026-12-20")]}
    newx = [xrow("A", "シュリンク有", 110, "2026-12-20"), xrow("A", "シュリンク無", 90, "2026-12-20"),
            xrow("E", "未開封", 200, "2026-12-19"), xrow("F", "未開封", 390, "2026-12-19")]
    st = cs.upsert_x_rows(feed, newx, {"テスト店"}, cs.parse_now("2026-12-21T00:30:00+09:00"))
    gotx = {(r["product"], r["condition"], r["price"]) for r in feed["prices"]}
    check("upsert A 2条件とも新価格で置換", ("A", "シュリンク有", 110) in gotx and ("A", "シュリンク無", 90) in gotx
          and ("A", "シュリンク有", 100) not in gotx and ("A", "シュリンク無", 80) not in gotx, str(gotx))
    check("upsert 既存が新しいFは新規を採用しない", ("F", "未開封", 400) in gotx and ("F", "未開封", 390) not in gotx and st["stale_skipped"] == 1, str(st))
    check("upsert 新商品Eは追加", ("E", "未開封", 200) in gotx)
    check("upsert 新しい投稿に無いDは残す／古いCは掃除", ("D", "未開封", 300) in gotx and all(r["product"] != "C" for r in feed["prices"]) and st["pruned"] == 1, str(st))
    check("upsert 合計5行", len(feed["prices"]) == 5 and st["replaced"] == 2 and st["added"] == 3, str(st))

    # 12) おたちゅう ワンピース: 同名重複（通常版/パラレル）は版区分で1件に絞れるときだけ確定
    r12, _ = otachu_rows(m, otachu_html(
        ("準新作(EB-05・OP-17)", OTACHU_HDR_R, [["EB05-034", "SRP", "シュガー", "¥600", "12/15"]])))
    check("otachu 同名重複 SRP→SR-P に一意確定",
          len(r12) == 1 and r12[0]["product"] == "product_c98068b733cfaa0042f7" and r12[0]["price"] == 600,
          str([(r["product"], r["name"], r["rarity"]) for r in r12]))

    # 13) 通常版/パラレルは区分を跨がない（SR の行は公式通常版に確定し、レガシーSR-Pには付けない）
    r13, _ = otachu_rows(m, otachu_html(
        ("新弾(OP-18)", OTACHU_HDR_R, [["OP18-011", "SR", "ネフェルタリ・ビビ （SHIE NANAHARA）", "¥10", "12/15"]])))
    got13 = {(r["product"], r["price"], r["rarity"]) for r in r13}
    check("otachu 通常版SR→公式通常版OP18-011（パラレルSR-Pに誤突合しない）",
          got13 == {("op:card:OP18-011", 10, "SR")}, str(got13))

    # 14) 版区分ごとの1対1一致（パラレル: RP→R-P、通常: SR→SR、SRP→SR-P）
    r14, _ = otachu_rows(m, otachu_html(
        ("準新作(EB-05・OP-17)", OTACHU_HDR_R, [
            ["EB05-004", "RP", "ベビー５ （Ozu）", "¥500", "12/15"],
            ["EB05-001", "SR", "ジュエリー・ボニー （Minato Sashima）", "¥100", "12/15"],
            ["EB05-001", "SRP", "ジュエリー・ボニー （Tanaka）", "¥300", "12/15"]])))
    got14 = {(r["product"], r["price"]) for r in r14}
    check("otachu パラレル1対1 RP→R-P", ("product_8c135a2987642415f751", 500) in got14, str(got14))
    check("otachu 通常1対1 SR→SR", ("product_c4a282e894405d3d8031", 100) in got14, str(got14))
    check("otachu パラレル1対1 SRP→SR-P", ("product_36a4243a3d4b28974da5", 300) in got14, str(got14))
    check("otachu 1対1 行数3", len(r14) == 3, str(len(r14)))

    # 15) 公式上パラレルが複数ある型番は1対1でも確定しない（EB05-014 は p1/p2 の2種）
    r15, _ = otachu_rows(m, otachu_html(
        ("準新作(EB-05・OP-17)", OTACHU_HDR_R, [["EB05-014", "SRP", "しらほし （Nanami）", "¥400", "12/15"]])))
    check("otachu パラレル複数型番は保留", len(r15) == 0, str([(r["product"], r["name"]) for r in r15]))

    # 16) 通常版は公式通常版へ／レアリティ不明の既存空欄商品は選ばない／SP表は1対1で確定
    r16, _ = otachu_rows(m, otachu_html(
        ("新弾(OP-18)", OTACHU_HDR_R, [["ST17-004", "SR", "ボア・ハンコック", "¥50", "12/15"]]),
        ("SP(スペシャル)", OTACHU_HDR_N, [["ST17-004", "ボア・ハンコック （Sunohara）", "¥40000", "12/15"]])))
    got16 = {(r["product"], r["price"]) for r in r16}
    check("otachu 通常版SR→公式通常版ST17-004", ("op:card:ST17-004", 50) in got16, str(got16))
    check("otachu SP表1対1→SPC", ("product_b0a382277d936fb7b660", 40000) in got16, str(got16))
    check("otachu レアリティ不明の空欄商品は採用しない", ("product_468bf4d02e64915ee98c", 50) not in got16, str(got16))
    check("otachu SP＋通常で行数2", len(r16) == 2, str(len(r16)))

    # 17) コミパラ表・SP表の見出しから区分を判定（SPC/SR-P と混同しない）
    r17, _ = otachu_rows(m, otachu_html(
        ("SP(スペシャル)", OTACHU_HDR_N, [["EB05-006", "ミス・バッキンガム・ステューシー（Sunohara）", "¥7000", "12/15"]]),
        ("準新作(EB-05・OP-17)", OTACHU_HDR_R, [["EB05-006", "SRP", "ミス・バッキンガム・ステューシー（kunyamon）", "¥600", "12/15"]])))
    got17 = {(r["product"], r["price"]) for r in r17}
    check("otachu SP表→SPC", ("product_4876e4e9667f152e8f55", 7000) in got17, str(got17))
    check("otachu SRP→公式パラレルEB05-006_p1", ("op:card:EB05-006_p1", 600) in got17, str(got17))
    check("otachu レアリティ空欄の商品は採用しない(EB05-006)", ("product_b310ca813b98e549a8f2", 600) not in got17, str(got17))

    # 17b) ワンピ公式 singles 5,335 件が market-data.js の市場商品へ昇格済み（安定ID op:card:*）
    op_off = [p for p in m.by_id.values() if p.get("t") == "one_piece" and p.get("y") == "single"
              and str(p.get("id", "")).startswith("op:card:")]
    check("公式ワンピ singles 5,335件が市場商品へ昇格", len(op_off) == 5335, str(len(op_off)))
    check("昇格商品は既存WebP画像・版区分(cond)・型番・名前を持つ",
          all(p.get("priorityImage", "").startswith("assets/onepiece_card/")
              and p.get("cond") in ("通常版", "パラレル", "SP", "再録")
              and p.get("c") and p.get("n") and p.get("o") == [] for p in op_off))
    ex_prod = m.by_id.get("op:card:EB05-001_p1") or {}
    check("昇格商品の安定ID・属性(EB05-001_p1)",
          ex_prod.get("c") == "EB05-001" and ex_prod.get("cond") == "パラレル"
          and ex_prod.get("r") == "SR" and ex_prod.get("variant") == "p1")
    check("既存589件のproduct_* IDは維持", sum(1 for p in m.by_id.values() if p.get("t") == "one_piece"
          and p.get("y") == "single" and str(p.get("id", "")).startswith("product_")) == 589)

    # 17c) 同一ページ内に同じ型番・区分で別イラスト名が複数 → 公式が1件でも絵柄特定不可として保留
    r18, _ = otachu_rows(m, otachu_html(
        ("準新作(OP-13)", OTACHU_HDR_R, [
            ["OP13-002", "LP", "ポートガス・D・エース （原作絵）", "¥1000", "12/07"],
            ["OP13-002", "LP", "ポートガス・D・エース （Hokuyuu）", "¥3000", "12/07"]])))
    check("otachu 別イラスト複数(LP×2)→公式1件でも保留", len(r18) == 0,
          str([(r["product"], r["price"]) for r in r18]))

    # 17d) 通常版C→公式通常版（再録 r1 は混ぜない）
    r19, _ = otachu_rows(m, otachu_html(
        ("新弾(OP-18)", OTACHU_HDR_R, [["EB01-009", "C", "うるせェ!!!いこう!!!!", "¥50", "12/15"]])))
    got19 = {(r["product"], r["price"]) for r in r19}
    check("otachu 通常版C→公式通常版EB01-009（再録r1は選ばない）",
          got19 == {("op:card:EB01-009", 50)}, str(got19))

    # 18) おたちゅう 遊戯王: ＮＯ．見出し＋型番・カード名・レアリティ一致で確定
    ry1, _ = otachu_ygo_rows(m, otachu_html(
        ("最新弾", OTACHU_YGO_HDR, [["CH03-JP027", "ウルトラ", "賢者の書簡", "¥100", "12/17"]]),
        ("準新作（CH03/RV02/IMPH）", OTACHU_YGO_HDR,
         [["CH03-JPP01", "シークレット", "大いなる三賢者", "¥30", "12/17"]])))
    got_y1 = {(r["product"], r["price"], r["rarity"]) for r in ry1}
    check("otachu-ygo ウルトラ一意確定", ("product_8cdf0a4030a90ad65f81", 100, "ウルトラ") in got_y1, str(got_y1))
    check("otachu-ygo 複数候補はレアリティで1件確定",
          ("product_8d3dacc5db6976547fb3", 30, "シークレット") in got_y1, str(got_y1))
    check("otachu-ygo 2行", len(ry1) == 2, str(len(ry1)))

    # 19) おたちゅう 遊戯王: v41取り込み後も別レア・曖昧複数版・型番なし・名前不一致は突合しない
    ry2, _ = otachu_ygo_rows(m, otachu_html(
        ("最新弾", OTACHU_YGO_HDR, [
            ["QCCU-JP147", "グランドマスター", "幻影騎士団ティアースケイル", "¥350", "12/17"],  # v41はUR/SEのみ・既存はQCSE→別レア
            ["IMPH-JP034", "レリーフ", "白鴉の森の女主人ディアベルゼ", "¥1000", "12/17"],  # UL表記の既存が2件→曖昧保留
            ["–", "シークレット", "黒魔導のカーテン", "¥999", "12/17"],  # 型番プレースホルダ
            ["CH03-JP027", "ウルトラ", "別のカード名", "¥100", "12/17"],  # カード名不一致
        ])))
    check("otachu-ygo 別レア/曖昧複数版/型番なし/名前不一致は突合しない", len(ry2) == 0,
          str([(r["product"], r["rarity"]) for r in ry2]))

    # 20) 遊戯王レアリティ表記の正規化（同一意味のみ統合・パラレル等は別扱い）
    check("ygo rar レリーフ=UL", ex._ygo_rar_key("レリーフ") == ex._ygo_rar_key("UL") == "ul")
    check("ygo rar シークレット=SE", ex._ygo_rar_key("シークレット") == ex._ygo_rar_key("SE") == "sec")
    check("ygo rar ウルトラパラレル≠ウルトラ", ex._ygo_rar_key("ウルトラパラレル") != ex._ygo_rar_key("ウルトラ"))
    check("ygo rar_info コレクターズレア=CR", ex._ygo_rar_info("コレクターズレア") == ("CR", None))
    check("ygo rar_info ノーマルレア=NR", ex._ygo_rar_info("ノーマルレア") == ("NR", None))
    check("ygo rar_info ホログラフィック=HR", ex._ygo_rar_info("ホログラフィック") == ("HR", None))
    check("ygo rar_info エクストラシークレット=EXSE", ex._ygo_rar_info("エクストラシークレット") == ("EXSE", None))
    check("ygo rar_info OFシークレット=SE+OF", ex._ygo_rar_info("OFシークレット") == ("SE", "OF"))
    check("ygo rar_info ウルトラパラレル=P+UR", ex._ygo_rar_info("ウルトラパラレル") == ("P+UR", None))
    check("ygo rar ノーマルパラレル≠ノーマル", ex._ygo_rar_key("ノーマルパラレル") != ex._ygo_rar_key("ノーマル"))

    # 21) カードラッシュ ワンピース: 版区分（通常/パラレル/SP）で一意確定・別版/曖昧は保留
    ry4 = cardrush_rows(m, [
        cr_item(id=201, name="ナミ", rarity="SEC", model_number="EB05-061", amount=400),
        cr_item(id=202, name="ジュエリー・ボニー", extra_difference="パラレル/illust:Tanaka",
                rarity="SR/P", model_number="EB05-001", amount=800),
        cr_item(id=203, name="ミス・バッキンガム・ステューシー", extra_difference="パラレル/SP/illust:Sunohara",
                rarity="SP", model_number="EB05-006", amount=7000),
        cr_item(id=204, name="ニコ・ロビン", extra_difference="パラレル/illust:Sunohara",
                rarity="L/P", model_number="EB05-010", amount=3300),  # 公式パラレル2種→保留
        cr_item(id=205, name="ジュエリー・ボニー", extra_difference="フルアート",
                rarity="SR", model_number="EB05-001", amount=50000),  # 別版→保留
        cr_item(id=206, name="ロキ", extra_difference="パラレル/illust:AKIRA EGAWA",
                rarity="SEC/P", model_number="OP17-119", amount=500),  # 公式パラレル3種→保留
        cr_item(id=207, name="ナミ", rarity="SEC/P", model_number="EB05-061[EB05]", amount=9999),  # 版注記→保留
    ], "one_piece")
    got4 = {(r["product"], r["price"], r["shop"]) for r in ry4}
    check("cardrush OP 通常(SEC)確定", ("product_e297fa6204c33749ed7a", 400, "カードラッシュ") in got4, str(got4))
    check("cardrush OP パラレル(SR-P)確定", ("product_36a4243a3d4b28974da5", 800, "カードラッシュ") in got4, str(got4))
    check("cardrush OP SP(SPC)確定", ("product_4876e4e9667f152e8f55", 7000, "カードラッシュ") in got4, str(got4))
    check("cardrush OP 曖昧/別版は保留 行数3", len(ry4) == 3, str([(r["product"], r["price"]) for r in ry4]))

    # 22) NEXT_DATA抽出と カードラッシュ 遊戯王（レア略号正規化・別レア/複数版/ラッシュデュエル除外）
    sample_html = ('<html><script id="__NEXT_DATA__" type="application/json">'
                   '{"props":{"pageProps":{"buyingPrices":[{"id":1}],"lastPage":1}}}</script></html>')
    check("cardrush NEXT_DATA抽出", ex._next_data_json(sample_html)["props"]["pageProps"]["buyingPrices"][0]["id"] == 1)
    ry5 = cardrush_rows(m, [
        cr_item(id=301, name="ブラックマジシャン", rarity="クォーターセンチュリーシークレット",
                model_number="QCCU-JP001", amount=11000),
        cr_item(id=302, name="黒魔導のカーテン", rarity="グランドマスター", model_number="LOCH-JP003", amount=2500000),
        cr_item(id=303, name="幻影騎士団ティアースケイル", rarity="グランドマスター",
                model_number="QCCU-JP147", amount=350),  # v41はUR/SEのみ→別レア→保留
        cr_item(id=304, name="白鴉の森の女主人ディアベルゼ", rarity="レリーフ",
                model_number="IMPH-JP034", amount=1000),  # UL表記の既存が2件→曖昧保留
        cr_item(id=305, name="ブラックマジシャン", rarity="クォーターセンチュリーシークレット",
                model_number="QCCU-JP001", amount=9999, display_category="ラッシュデュエル"),  # 対象外
    ], "yu_gi_oh")
    got5 = {(r["product"], r["price"]) for r in ry5}
    check("cardrush YGO QCSE確定", ("product_e92cbd935b2d8d7a8f11", 11000) in got5, str(got5))
    check("cardrush YGO グランドマスター=GMR 確定", ("product_410f2fc940634231d5f0", 2500000) in got5, str(got5))
    check("cardrush YGO 別レア/曖昧複数版/ラッシュデュエルは採用しない 行数2", len(ry5) == 2,
          str([(r["product"], r["price"]) for r in ry5]))

    # 22b) 遊戯王 v41 取り込み後: CR/OF版/variant区別・曖昧保留
    ry7 = cardrush_rows(m, [
        cr_item(id=501, name="ガーディアン・スライム", rarity="コレクターズレア", model_number="LOCH-JP039", amount=1200),
        cr_item(id=502, name="ブルーアイズ・トゥーン・ドラゴン", rarity="OFシークレット", model_number="RV01-JP008", amount=3000),
        cr_item(id=503, name="ブルーアイズ・トゥーン・ドラゴン", rarity="シークレット", model_number="RV01-JP008", amount=999),  # 通常SEは無い→OF版へ誤爆させない
        cr_item(id=504, name="黒魔導のカーテン", rarity="OFウルトラ", model_number="LOCH-JP003", amount=2000),
        cr_item(id=505, name="黒魔導のカーテン", rarity="ウルトラ", model_number="LOCH-JP003", amount=1500),
        cr_item(id=506, name="伝説の白き龍", rarity="エクストラシークレット", model_number="EP13-JP051", amount=10000),  # 既存EXSE重複2件→保留
    ], "yu_gi_oh")
    got7 = {(r["product"], r["price"]) for r in ry7}
    check("v41 CR コレクターズレア確定", ("yugioh:LOCH:039:cr", 1200) in got7, str(got7))
    check("v41 OFシークレット→OF版", ("yugioh:RV01:008:se-of", 3000) in got7, str(got7))
    check("v41 通常シークレット→OF版へ誤爆しない", all(pr != 999 for _, pr in got7) and
          ("yugioh:RV01:008:se-of", 3000) in got7, str(got7))
    check("v41 通常ウルトラ→通常UR(既存商品)", ("product_7a16f96352f9c3758592", 1500) in got7, str(got7))
    check("v41 OFウルトラ→既存OFウルトラ", ("product_a48745437b971e7d094b", 2000) in got7, str(got7))
    check("v41 重複EXSEは曖昧保留", all(pr != 10000 for _, pr in got7), str(got7))
    check("v41 CR/OF/variant テスト行数4", len(ry7) == 4, str([(r["product"], r["price"]) for r in ry7]))

    # 22c) おたちゅう 遊戯王 v41: CR と OF版（v41新規商品）
    ry8, _ = otachu_ygo_rows(m, otachu_html(
        ("最新弾", OTACHU_YGO_HDR, [
            ["LOCH-JP039", "コレクターズレア", "ガーディアン・スライム", "¥1200", "12/17"],
            ["RV01-JP008", "OFシークレット", "ブルーアイズ・トゥーン・ドラゴン", "¥3000", "12/17"],
        ])))
    got8 = {(r["product"], r["price"]) for r in ry8}
    check("otachu v41 CR 確定", ("yugioh:LOCH:039:cr", 1200) in got8, str(got8))
    check("otachu v41 OFシークレット→OF版", ("yugioh:RV01:008:se-of", 3000) in got8, str(got8))
    check("otachu v41 テスト行数2", len(ry8) == 2, str([(r["product"], r["price"]) for r in ry8]))

    # 22d) Phase1（旧世代6,386行）取り込み: レアリティ別名（パラレル系/EXシークレット/ミレニアム/プレミアムゴールド/10000SE）
    check("ygo rar_info EXシークレットレア=EXSE", ex._ygo_rar_info("EXシークレットレア") == ("EXSE", None))
    check("ygo rar_info EXシークレット=EXSE", ex._ygo_rar_info("EXシークレット") == ("EXSE", None))
    check("ygo rar_info ノーマルパラレル=P", ex._ygo_rar_info("ノーマルパラレル") == ("P", None))
    check("ygo rar_info スーパーパラレル=P+SR", ex._ygo_rar_info("スーパーパラレル") == ("P+SR", None))
    check("ygo rar_info シークレットパラレル/シクパラ=P+SE",
          ex._ygo_rar_info("シークレットパラレル") == ex._ygo_rar_info("シクパラ") == ("P+SE", None))
    check("ygo rar_info ホログラフィックパラレル/ホロパラ=P+HR",
          ex._ygo_rar_info("ホログラフィックパラレル") == ex._ygo_rar_info("ホロパラ") == ("P+HR", None))
    check("ygo rar_info プレミアムゴールド=PG", ex._ygo_rar_info("プレミアムゴールド") == ("PG", None))
    check("ygo rar_info ミレニアム=M / ミレニアムウルトラ=M+UR",
          ex._ygo_rar_info("ミレニアム") == ("M", None) and ex._ygo_rar_info("ミレニアムウルトラ") == ("M+UR", None))
    check("ygo rar_info 10000シークレット=10000SE", ex._ygo_rar_info("10000シークレット") == ("10000SE", None))
    check("ygo rar_info シークレットSPECIALREDVer.=(SE,SPECIALRED)",
          ex._ygo_rar_info("シークレットSPECIALREDVer.") == ("SE", "SPECIALRED"))
    check("ygo rar_info シークレットBLUEVer./Blueシク=(SE,SPECIALBLUE)",
          ex._ygo_rar_info("シークレットBLUEVer.") == ex._ygo_rar_info("Blueシク") == ("SE", "SPECIALBLUE"))
    check("ygo rar_info ウルトラSPECIALPURPLEVer.=(UR,SPECIALPURPLE)",
          ex._ygo_rar_info("ウルトラSPECIALPURPLEVer.") == ("UR", "SPECIALPURPLE"))
    check("ygo rar_info クォーターセンチュリーシークレットGREEN Ver.=(QCSE,TOKYODOMEGREEN)",
          ex._ygo_rar_info("クォーターセンチュリーシークレットGREEN Ver.") == ("QCSE", "TOKYODOMEGREEN"))
    check("ygo rar_info Phase1括弧付き特殊バージョン",
          ex._ygo_rar_info("SE(SPECIAL RED Ver.)") == ("SE", "SPECIALRED")
          and ex._ygo_rar_info("SE(SPECIAL BLUE Ver.)") == ("SE", "SPECIALBLUE")
          and ex._ygo_rar_info("UR(SPECIAL PURPLE Ver.)") == ("UR", "SPECIALPURPLE")
          and ex._ygo_rar_info("UR(SUMI-E BLACK Ver.)") == ("UR", "SUMIEBLACK")
          and ex._ygo_rar_info("PSE(SUMI-E BLACK Ver.)") == ("PSE", "SUMIEBLACK")
          and ex._ygo_rar_info("QCSE(TOKYO DOME GREEN Ver.)") == ("QCSE", "TOKYODOMEGREEN"))

    # 22e) Phase1 カードの確定（実データの店舗表記）・特殊バージョンの誤爆防止・曖昧保留
    ry9 = cardrush_rows(m, [
        cr_item(id=601, name="エンディミオンの侍女ジェニー", rarity="シークレットSPECIALREDVer.",
                model_number="26PP-JP018", amount=5000),
        cr_item(id=602, name="エンディミオンの侍女ジェニー", rarity="シークレット",
                model_number="26PP-JP018", amount=2500),
        cr_item(id=603, name="無垢なる者メディウス", rarity="シークレットBLUEVer.",
                model_number="26TP-JP111", amount=4000),
        cr_item(id=604, name="青眼の白龍", rarity="クォーターセンチュリーシークレットGREEN Ver.",
                model_number="TD02-JP001", amount=18000),
        cr_item(id=605, name="青眼の白龍", rarity="シークレットSPECIALREDVer.",
                model_number="QCCP-JP001", amount=9999),  # 特殊レアの商品が無い→通常SEへ誤爆しない
        cr_item(id=606, name="超電導波サンダーフォース", rarity="ミレニアムウルトラ",
                model_number="PGB1-JP001", amount=2700),  # ULとM+URの2候補→M+URだけを選ぶ
        cr_item(id=607, name="万物創世龍", rarity="10000シークレット",
                model_number="IGAS-JP000", amount=250000),
        cr_item(id=608, name="フォッシル・ダイナパキケファロ", rarity="ノーマルパラレル",
                model_number="20AP-JP043", amount=10),
        cr_item(id=609, name="伝説の白き龍", rarity="EXシークレットレア",
                model_number="EP13-JP051", amount=10000),  # 既存EXSE重複2件→曖昧保留
    ], "yu_gi_oh")
    got9 = {(r["product"], r["price"]) for r in ry9}
    check("Phase1 SPECIAL RED確定", ("yugioh:1000009549000:22320:1:se_specialredver", 5000) in got9, str(got9))
    check("Phase1 通常シークレットは通常SE(SPECIAL REDへ誤爆しない)",
          ("yugioh:1000009549000:22320:1:se", 2500) in got9, str(got9))
    check("Phase1 SPECIAL BLUE確定", ("yugioh:1000009578000:21419:1:se_specialbluever", 4000) in got9, str(got9))
    check("Phase1 TOKYO DOME GREEN確定", ("yugioh:1000008199000:4007:10:qcse_tokyodomegreenver", 18000) in got9, str(got9))
    check("Phase1 特殊レア不在のSPECIAL REDは保留(通常SEへ誤爆しない)", all(pr != 9999 for _, pr in got9), str(got9))
    check("Phase1 ミレニアムウルトラ→M+UR(ULへ誤爆しない)", ("yugioh:3304012:15836:1:m+ur", 2700) in got9, str(got9))
    check("Phase1 10000SE確定", ("yugioh:1122002:14809:1:10000se", 250000) in got9, str(got9))
    check("Phase1 ノーマルパラレル→P確定", ("yugioh:3304004:7405:1:p", 10) in got9, str(got9))
    check("Phase1 EX重複は曖昧保留", all(pr != 10000 for _, pr in got9), str(got9))
    check("Phase1 カードラッシュ確定 行数7", len(ry9) == 7, str(len(ry9)))

    ry10, _ = otachu_ygo_rows(m, otachu_html(
        ("最新弾", OTACHU_YGO_HDR, [
            ["20AP-JP051", "シクパラ", "コズミック・ブレイザー・ドラゴン", "¥30", "12/23"],
            ["RC04-JP001", "EXシークレットレア", "溶岩魔神ラヴァ・ゴーレム", "¥100", "12/23"],
            ["24TP-JP401", "スーパーパラレル", "スペースオマジナイウサギ", "¥800", "12/23"],
            ["RC03-JP049", "プレミアムゴールド", "無限泡影", "¥1100", "12/23"],
            ["EP13-JP051", "EXシークレットレア", "伝説の白き龍", "¥10000", "12/23"],
        ])))
    got10 = {(r["product"], r["price"]) for r in ry10}
    check("otachu シクパラ→P+SE確定", ("yugioh:3304005:12998:1:p+se", 30) in got10, str(got10))
    check("otachu EXシークレットレア→EXSE確定", ("yugioh:1000007505000:5496:1:exse", 100) in got10, str(got10))
    check("otachu スーパーパラレル→P+SR確定", ("yugioh:1000005371000:20901:1:p+sr", 800) in got10, str(got10))
    check("otachu プレミアムゴールド→PG確定", ("yugioh:3318002:13631:1:pg", 1100) in got10, str(got10))
    check("otachu EX重複は曖昧保留・行数4", len(ry10) == 4, str(got10))

    # 23) BIGWEB API ワンピース: fname版区分・通常・commentの店頭注記耐性・コミパラ/曖昧は保留
    ry6 = bigweb_rows(m, [
        bw_item(id=401, name="ナミ", fname="【SEC/P】", rarity={"slip": "SEC/P"}, comment="EB05-061",
                price=1100, cardset={"slip": "EB-05"}),
        bw_item(id=402, name="ナミ", fname="", rarity={"slip": "シークレット"}, comment="EB05-061", price=400),
        bw_item(id=403, name="ニコ・ロビン", fname="【L/P】", rarity={"slip": "L/P"}, comment="EB05-010",
                price=3000),  # 公式パラレル2種→保留
        bw_item(id=404, name="トラファルガー・ロー", fname="【コミパラ】", rarity={"slip": "SEC/SP"},
                comment="OP10-119", price=53000),  # コミパラは保留
        bw_item(id=405, name="シャムロック聖", fname="", rarity={"slip": "シークレット"},
                comment="OP18-119 なんば店で展示中(4枚)", price=1050),
        bw_item(id=406, name="しらほし", fname="【SR/P】", rarity={"slip": "SR/P"}, comment="EB05-014",
                price=200),  # 公式パラレル2種→保留
    ])
    got6 = {(r["product"], r["price"], r["shop"]) for r in ry6}
    check("BIGWEB 【SEC/P】確定", ("product_12ea1a25fc2ca4702f26", 1100, "BIGWEB") in got6, str(got6))
    check("BIGWEB 通常(シークレット)確定", ("product_e297fa6204c33749ed7a", 400, "BIGWEB") in got6, str(got6))
    check("BIGWEB comment店頭注記付きでも確定", ("product_3378b76c18d619d89af3", 1050, "BIGWEB") in got6, str(got6))
    check("BIGWEB 曖昧/コミパラは保留 行数3", len(ry6) == 3, str([(r["product"], r["price"]) for r in ry6]))


    # 24) UNION ARENA 公式シングル（ua:card:*）: 通常/パラレル・UAPB,PR/ 正規化・AP/AP★・曖昧保留
    def _ua(model, rar, par=False, name=""):
        return ex.resolve_ua_single(m, model, rar, par, name)

    pA, sA = _ua("UA01BT/CGH-1-017", "SR")
    check("UA 通常 SR → base", pA and pA["id"] == "ua:card:UA01BT/CGH-1-017" and sA == "exact_cr", (pA and pA["id"], sA))
    pB, sB = _ua("UA01BT/CGH-1-017", "SR★")
    check("UA パラレル SR★ → p1", pB and pB["id"] == "ua:card:UA01BT/CGH-1-017_p1" and sB == "exact_cr", (pB and pB["id"], sB))
    pC, sC = _ua("UA01BT/CGH-1-017", "SR★★★")
    check("UA パラレル SR★★★ → p2", pC and pC["id"] == "ua:card:UA01BT/CGH-1-017_p2", (pC and pC["id"], sC))
    pD, sD = _ua("UA01BT/CGH-1-017", "SR★★")
    check("UA 存在しない★数は保留（通常へ誤フォールバックしない）", pD is None and sD == "no_rarity_match", (pD, sD))
    # プロモ UAPR は通常版と _p1 が同レアリティ（OBC/UR）で (c,r) が割れる → パラレル明示が無ければ保留
    pE, sE = _ua("UAPR/HTR-2-029", "OBC")
    check("UA UAPR 通常/_p1 同レア OBC は曖昧保留", pE is None and sE == "ambig_cr", (pE, sE))
    pF, sF = _ua("UAPR/HTR-2-029", "OBC", par=True)
    check("UA UAPR パラレル明示 OBC → _p1", pF and pF["id"] == "ua:card:UAPR/HTR-2-029_p1", (pF and pF["id"], sF))
    # ローリエの UAPB,PR/ は UAPR/ と UAPB/ の両候補で解決（ここは UAPR のみ存在し曖昧さは同じ）
    pG, sG = ex.resolve_ua_models(m, ["UAPR/HTR-2-029", "UAPB/HTR-2-029"], "OBC", False, "キルア・ゾルディック")
    check("UA UAPB,PR/ 正規化（UAPR/ と UAPB/ 両試行・曖昧は保留）", pG is None and sG == "ambig_cr", (pG, sG))
    pH, sH = ex.resolve_ua_models(m, ["UAPR/BTR-P-003", "UAPB/BTR-P-003"], "PR", False, "ロボコ（昭和ギャグ漫画の世界線）")
    check("UA UAPB,PR/ 正規化で UAPR/ の一意カードに確定", pH and pH["id"] == "ua:card:UAPR/BTR-P-003", (pH and pH["id"], sH))
    # AP（レアリティ空欄）と AP★（限定AP★の★型番）
    pI, sI = _ua("UA01ST/CGH-1-AP01", "AP")
    check("UA AP（空欄レア）→ 通常AP", pI and pI["id"] == "ua:card:UA01ST/CGH-1-AP01" and pI["cond"] == "通常", (pI and pI["id"], sI))
    pJ, sJ = _ua("UA01ST/CGH-1-AP01", "なし")
    check("UA レア『なし』= AP として通常AP", pJ and pJ["id"] == "ua:card:UA01ST/CGH-1-AP01", (pJ and pJ["id"], sJ))
    pK, sK = _ua("UA23BT/AOT-1-AP01★", "AP★")
    check("UA AP★ → 限定AP★カード", pK and pK["id"] == "ua:card:UA23BT/AOT-1-AP01★" and pK["cond"] == "限定AP★", (pK and pK["id"], sK))
    pL, sL = _ua("UA23BT/AOT-1-AP01", "AP★")
    check("UA AP★ 型番に★が無くても公式★型番へ", pL and pL["id"] == "ua:card:UA23BT/AOT-1-AP01★", (pL and pL["id"], sL))
    pM, sM = _ua("EX17BT/REZ-2-AP02★", "AP★")
    check("UA AP★ 公式に★型番が無い直筆/シリアルは保留", pM is None and sM == "no_star_card", (pM, sM))
    pN, sN = _ua("PC01BT/IMS-3-501", "AP")
    check("UA 存在しない型番は保留", pN is None, (pN, sN))
    pO, sO = _ua("PC01BT/IMS-3-AP05", "AP")
    check("UA AP は base/_p1.. 複数で曖昧保留", pO is None and sO == "ambig_cr", (pO, sO))
    # セットコード欠落は一意サフィックスのみ解決
    pP, sP = _ua("BLC-4-053", "SR★")
    check("UA セットコード無しは一意サフィックスで解決", pP and pP["id"] == "ua:card:EX15BT/BLC-4-053_p1" and sP == "suffix", (pP and pP["id"], sP))
    pQ, sQ = _ua("UA48BT/KGD-1-055", "SR")
    check("UA カード名不一致（李牧 vs 信）は _ua_name_ok で拒否", pQ and not ex._ua_name_ok(pQ, "李牧"), (pQ and pQ["n"],))

    # 24b) フルアヘッド: kintone value形式のパース・【パラレル】/ -p・曖昧/名破綻/重複価格の保留
    now_u = cs.parse_now("2026-12-23T16:00:00+09:00")
    chk_u = now_u.isoformat(timespec="seconds")

    def _fhr(name, price, origin="ua-x"):
        return {"PRODUCT_NAME": {"value": name}, "PURCHASE_PRICE": {"value": str(price)},
                "ORGIN_CODE": {"value": origin}}

    fh_recs = [
        _fhr("UA01BT/CGH-1-017 ルルーシュ・ランペルージ SR★", 55000),
        _fhr("【パラレル】UA01BT/CGH-1-017 ルルーシュ・ランペルージ SR★", 55000, "ua-01bt-cgh-1-017-p"),
        _fhr("UAPR/KMY-1-006 竈門 炭治郎 U", 5),
        _fhr("UAPR/HTR-2-029 キルア・ゾルディック OBC", 330000),
        _fhr("UA01BT/CGH-1-017 別人 SR★", 30),
        _fhr("9ポケットバインダー【9ポケットバインダーセット】【宅配便のみ】", 100),
        _fhr("UA01BT/CGH-1-007 C.C. SR", 1000),
        _fhr("UA01BT/CGH-1-007 C.C. SR", 1200),
    ]
    fh_rows, fh_st = ex._parse_fullahead_ua(m, fh_recs, now_u, chk_u)
    fh_ids = {(r["product"], r["price"], r["condition"], r["shop"], r["region"], r["method"]) for r in fh_rows}
    check("FH パラレル SR★ 確定", ("ua:card:UA01BT/CGH-1-017_p1", 55000, "パラレル",
                                 "フルアヘッド(郵送買取)", "全国", "mail_in") in fh_ids, str(fh_ids))
    check("FH 通常 U 確定", ("ua:card:UAPR/KMY-1-006", 5, "通常",
                           "フルアヘッド(郵送買取)", "全国", "mail_in") in fh_ids, str(fh_ids))
    check("FH OBC曖昧/名不一致/型番なしは保留", fh_st.get("held_ambig_cr") == 1 and fh_st.get("held_name_mismatch") == 1
          and fh_st.get("held_no_model") >= 1, dict(fh_st))
    fh_rows2 = ex._ua_conflict_filter(fh_rows, fh_st)
    check("FH 同商品で価格が割れた行は両方保留", all(r["product"] != "ua:card:UA01BT/CGH-1-007" for r in fh_rows2)
          and fh_st.get("conflict_dropped") == 2, dict(fh_st))
    fh_good, fh_bad = cs.finalize_rows(m, fh_rows2)
    fg_ids = {r["product"] for r in fh_good}
    check("FH 行 validate_row 全通過・重複は1件に", len(fh_good) == 2 and not fh_bad
          and "ua:card:UA01BT/CGH-1-017_p1" in fg_ids and "ua:card:UAPR/KMY-1-006" in fg_ids, (len(fh_good), str(fh_bad[:2])))
    check("FH パラレル行の condition/ rarity", all(r["rarity"] == "SR★" and r["code"] == "UA01BT/CGH-1-017"
                                                for r in fh_good if r["product"].endswith("_p1")))

    # 24c) ローリエ: UAPB,PR/→UAPR/・OBC曖昧保留・AP★保留・JST更新日
    lau_data = {"updated": "2026-12-22T12:13:08.507Z", "cards": {"テスト": [
        ["C.C.", "SR★★", "UA01BT/CGH-1-007", 10000, "img", 1],
        ["キルア・ゾルディック", "OBC", "UAPB,PR/HTR-2-029", 330000, "img", 2],
        ["アクションポイントカード", "AP★", "EX17BT/REZ-2-AP02★", 5000, "img", 3],
        ["アクションポイントカード(To LOVEる-とらぶる-)", "OBC", "UAPB,PR/TLR-1-AP01", 700, "img", 4],
    ]}}
    lau_rows, lau_st = ex._parse_laurier_ua(m, lau_data, now_u, chk_u)
    lk = {(r["product"], r["price"], r["condition"], r["shop"], r["region"], r["observed"]) for r in lau_rows}
    check("LAU UAPB,PR/ 正規化で _p1 確定・東京店頭・更新日JST", ("ua:card:UA01BT/CGH-1-007_p1", 10000, "パラレル",
          "ローリエ本舗 AKIHABARA本店", "東京", "2026-12-22") in lk, str(lk))
    check("LAU OBC曖昧・公式★型番なし・レア不整合は保留 行数1", len(lau_rows) == 1 and lau_st.get("held_ambig_cr") == 1
          and lau_st.get("held_no_star_card") == 1 and lau_st.get("held_no_rarity_match") == 1, (len(lau_rows), dict(lau_st)))
    lau_good, lau_bad = cs.finalize_rows(m, lau_rows)
    check("LAU 行 validate_row 全通過", len(lau_good) == 1 and not lau_bad, str(lau_bad[:2]))

    # 24d) トレカライン: PSA10/BOX除外・未開封品の扱い・他タイトル無視・旧日付
    tl_data = {"data": {"updated": "12/23 14:00", "cards": [
        {"category": "ユニオンアリーナ", "name": "C.C.", "rarity": "SR★★", "model": "UA01BT/CGH-1-007",
         "price": 10000, "grade": "", "updatedAtIso": "2026-12-23"},
        {"category": "ユニオンアリーナ", "name": "時透 無一郎", "rarity": "SR", "model": "EX05BT/KMY-3-039",
         "price": 65000, "grade": "未開封品", "updatedAtIso": "2026-12-20"},
        {"category": "ユニオンアリーナ", "name": "C.C.", "rarity": "SR★★", "model": "UA01BT/CGH-1-007",
         "price": 50000, "grade": "PSA10", "updatedAtIso": "2026-12-23"},
        {"category": "ユニオンアリーナ", "name": "チェンソーマン", "rarity": "", "model": "",
         "price": 7500, "grade": "BOX", "updatedAtIso": "2026-12-23"},
        {"category": "遊戯王", "name": "x", "rarity": "", "model": "QCCU-JP001", "price": 100,
         "grade": "", "updatedAtIso": "2026-12-23"},
        {"category": "ユニオンアリーナ", "name": "ACTION POINT", "rarity": "なし", "model": "UA34BT/CGD-1-AP01★",
         "price": 30000, "grade": "", "updatedAtIso": "2026-12-23"},
    ]}}
    tl_rows, tl_st = ex._parse_torecaline_ua(m, tl_data, now_u, chk_u)
    tk = {(r["product"], r["price"], r["condition"], r["observed"], r["shop"]) for r in tl_rows}
    check("TL パラレル p1 確定", ("ua:card:UA01BT/CGH-1-007_p1", 10000, "パラレル", "2026-12-23",
                              "トレカライン オタロード店【総合フロア】") in tk, str(tk))
    check("TL 未開封品は condition=未開封で採用", ("ua:card:EX05BT/KMY-3-039", 65000, "未開封", "2026-12-20",
          "トレカライン オタロード店【総合フロア】") in tk, str(tk))
    check("TL PSA10/BOX/他タイトル/公式に無い★APは保留", len(tl_rows) == 2 and tl_st.get("skip_grade_PSA10") == 1
          and tl_st.get("skip_grade_BOX") == 1 and tl_st.get("held_no_model") >= 1, (len(tl_rows), dict(tl_st)))
    tl_good, tl_bad = cs.finalize_rows(m, tl_rows)
    check("TL 行 validate_row 全通過", len(tl_good) == 2 and not tl_bad, str(tl_bad[:2]))

    # 24e) PRICE BASE: HTML断片パース（li単位の title/meta/price/date）・サフィックス・名前不一致保留
    pb_html = ('<ul class="price-list price-list-all">'
               '<li><p class="price-list-title">C.C.(パラレル)</p>'
               '<p class="price-list-meta">SR★★ UA01BT/CGH-1-007</p><img alt="">'
               '<p class="price-list-price">￥10,000</p><p class="price-list-date">2026年12月23日現在</p></li>'
               '<li><p class="price-list-title">アクションポイントカード(ミカサ)</p>'
               '<p class="price-list-meta">AP UA23BT/AOT-1-AP02★</p>'
               '<p class="price-list-price">￥5,000</p><p class="price-list-date">2026年12月23日現在</p></li>'
               '<li><p class="price-list-title">朽木 白哉</p>'
               '<p class="price-list-meta">SR★ BLC-4-053</p>'
               '<p class="price-list-price">￥3,000</p><p class="price-list-date">2026年12月23日現在</p></li>'
               '<li><p class="price-list-title">李牧</p>'
               '<p class="price-list-meta">SR UA48BT/KGD-1-055</p>'
               '<p class="price-list-price">￥15,000</p><p class="price-list-date">2026年12月23日現在</p></li>'
               '<li><p class="price-list-title">アクションポイントカード</p>'
               '<p class="price-list-price">￥120,000</p><p class="price-list-date">2026年12月23日現在</p></li>'
               '</ul>')
    pb_items = ex._parse_pricebase_html("テストパック", pb_html)
    check("PB HTMLパース 5行", len(pb_items) == 5 and pb_items[0]["price"] == 10000
          and pb_items[0]["date"] == "2026-12-23" and pb_items[4]["meta"] == "", pb_items[:2])
    pb_rows, pb_st = ex._parse_pricebase_ua(m, pb_items, now_u, chk_u)
    pk = {(r["product"], r["price"], r["condition"], r["shop"], r["region"], r["method"]) for r in pb_rows}
    check("PB パラレル p1 確定（全国・mail_in）", ("ua:card:UA01BT/CGH-1-007_p1", 10000, "パラレル",
          "PRICE BASE", "全国", "mail_in") in pk, str(pk))
    check("PB AP★ 公式カード確定", ("ua:card:UA23BT/AOT-1-AP02★", 5000, "限定AP★",
                           "PRICE BASE", "全国", "mail_in") in pk, str(pk))
    check("PB セットコード欠落を一意サフィックスで解決", any(r["product"] == "ua:card:EX15BT/BLC-4-053_p1" for r in pb_rows), str(pk))
    check("PB カード名不一致（李牧/信）・meta無しは保留", pb_st.get("held_name_mismatch") == 1
          and pb_st.get("held_no_model") == 1 and len(pb_rows) == 3, (len(pb_rows), dict(pb_st)))
    pb_good, pb_bad = cs.finalize_rows(m, pb_rows)
    check("PB 行 validate_row 全通過", len(pb_good) == 3 and not pb_bad, str(pb_bad[:2]))

    # 24f) 買取ホムラ公式コラム UA BOX（カートン除外・初版/第2版の区別・曖昧保留）
    import job_web_box as jb
    hm_html = ('<p class="khc-price-updated"><span>価格最終更新</span>'
               '<time datetime="2026-12-23T12:16:54+09:00">2026年12月23日 12:16</time></p>'
               '<h3 id="cat-200">UNION ARENA（4件）</h3><table><tbody>'
               '<tr><td><a href="#">【BOX】UNION ARENA コードギアス 反逆のルルーシュ【UA01BT】</a></td>'
               '<td class="hmr-kt__jan">1</td><td class="hmr-kt__p" data-price="7000">7,000円</td><td></td></tr>'
               '<tr><td><a href="#">【BOX】【初版】UNION ARENA Re:ゼロから始める異世界生活【UA40BT】</a></td>'
               '<td class="hmr-kt__jan">2</td><td class="hmr-kt__p" data-price="6500">6,500円</td><td></td></tr>'
               '<tr><td><a href="#">【BOX】【第2版】UNION ARENA Re:ゼロから始める異世界生活【UA40BT】</a></td>'
               '<td class="hmr-kt__jan">3</td><td class="hmr-kt__p" data-price="6000">6,000円</td><td></td></tr>'
               '<tr><td><a href="#">【BOX】UNION ARENA 魔都精兵のスレイブ【UA49BT】</a></td>'
               '<td class="hmr-kt__jan">4</td><td class="hmr-kt__p" data-price="7500">7,500円</td><td></td></tr>'
               '</tbody></table>'
               '<h3 id="cat-205">UNION ARENA 未開封カートン（1件）</h3><table><tbody>'
               '<tr><td>【カートン】UNION ARENA Re:ゼロから始める異世界生活【UA40BT】</td>'
               '<td class="hmr-kt__jan">5</td><td class="hmr-kt__p" data-price="190000">190,000円</td></tr>'
               '</tbody></table>')
    hm_stamp, hm_items, hm_cartons = jb._parse_homura_ua_column(hm_html)
    check("HOMURA UA表パース 4件・カートン1件別カウント",
          hm_stamp is not None and len(hm_items) == 4 and hm_cartons == 1 and hm_items[0]["price"] == 7000,
          (len(hm_items), hm_cartons))
    hm_held = []
    hm_st = collections.Counter()
    hm_matched = jb._match_homura_ua_box(m, hm_items, hm_st, hm_held)
    hm_ids = {(p["id"], it["price"]) for it, p, _how in hm_matched}
    check("HOMURA UA BOX コード一致で確定", ("product_1e5643f66775b49d971a", 7000) in hm_ids, str(hm_ids))
    check("HOMURA UA BOX 初版は第2版商品へ誤爆させず保留", all(p["id"] != "product_04157dfbfc6d2b9df8d2"
          for _, p, _ in [x for x in hm_matched if "【初版】" in x[0]["name"]]), str(hm_ids))
    check("HOMURA UA BOX 第2版は第2版商品へ確定", ("product_04157dfbfc6d2b9df8d2", 6000) in hm_ids, str(hm_ids))
    check("HOMURA UA BOX 既存に無いUA49BTは保留", all("UA49BT" not in x["name"] for x in hm_held) is False
          and any(x.get("code") == "UA49BT" for x in hm_held), str(hm_held))
    hm_rows_syn = []
    for it, pp, _how in hm_matched:
        tt = "買取ホムラ公式コラム（価格最終更新 2026-12-23 12:16 JST）。"
        rr = m.make_row(pp["id"], shop=jb.SHOP_HOMURA, region="愛知", method="bring_in", price=it["price"],
                        condition="未開封", source="homura-official", url=jb.HOMURA_UA_COLUMN_URL,
                        terms=tt, observed="2026-12-23", checked_at=chk_u, posted=hm_stamp.isoformat())
        if rr:
            hm_rows_syn.append(rr)
    hm_good, hm_bad = cs.finalize_rows(m, hm_rows_syn)
    check("HOMURA UA BOX 行 validate_row 全通過", len(hm_good) == 2 and not hm_bad, str(hm_bad[:2]))


    bad_new = [m.validate_row(r) for r in ry1 + ry2 + ry4 + ry5 + ry6 + ry7 + ry8 + ry9 + ry10 + r12 + r13 + r14 + r16 + r17 + r19
               + fh_good + lau_good + tl_good + pb_good + hm_good
               if not m.validate_row(r)[0]]
    check("新ソース行も validate_row 全行通過", not bad_new, str(bad_new[:3]))

    # =========================================================================
    # X無料ミラー取得（nitter互換RSS / teapawt HTML のパーサーとフォールバック）
    # =========================================================================
    def raises_value_error(fn, *a, **kw):
        try:
            fn(*a, **kw)
            return False
        except ValueError:
            return True
        except Exception:  # noqa: BLE001
            return False

    rss_fixture = """<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>テスト / @testshop</title>
<item>
  <title>Pinned: 固定のお知らせ</title>
  <dc:creator>@testshop</dc:creator>
  <description><![CDATA[<p>Pinned: 固定投稿の本文<br>です</p>]]></description>
  <pubDate>Mon, 01 Dec 2026 01:00:00 GMT</pubDate>
  <guid isPermaLink="false">111</guid>
  <link>https://nitter.example/testshop/status/111#m</link>
</item>
<item>
  <title>🔥#ポケカ 買取情報🔥 ハドウシーカー 5,900円</title>
  <dc:creator>@testshop</dc:creator>
  <description><![CDATA[<p>🔥<a href="/search?q=%23ポケカ">#ポケカ</a> 買取情報🔥<br>
<br>
ハドウシーカー 5,900円<br>
ミュウex 347/190 50,000円</p>
<img src="https://pbs.twimg.com/media/AAA.jpg" style="max-width:250px;" />
<img src="https://pbs.twimg.com/media/AAA2.jpg?name=small&amp;format=webp" style="max-width:250px;" />
<img src="https://pbs.twimg.com/ext_tw_video_thumb/VID.jpg" style="max-width:250px;" />]]></description>
  <pubDate>Wed, 23 Dec 2026 11:30:02 GMT</pubDate>
  <guid isPermaLink="false">222</guid>
  <link>https://nitter.example/testshop/status/222#m</link>
</item>
<item>
  <title>引用つき投稿</title>
  <dc:creator>@testshop</dc:creator>
  <description><![CDATA[<p>本題 10,000円</p>
<img src="https://pbs.twimg.com/media/BBB.jpg" style="max-width:250px;" />

<hr/>
<blockquote>
<b>テスト店 (@testshop)</b>
<p>引用元の本文 3,000円</p>
<img src="https://pbs.twimg.com/media/CCC.jpg" style="max-width:250px;" />
</blockquote>]]></description>
  <pubDate>Wed, 23 Dec 2026 10:00:00 GMT</pubDate>
  <guid isPermaLink="false">333</guid>
  <link>https://nitter.example/testshop/status/333#m</link>
</item>
<item>
  <title>他アカウントのRT</title>
  <dc:creator>@othershop</dc:creator>
  <description><![CDATA[<p>RT本文</p>]]></description>
  <pubDate>Wed, 23 Dec 2026 09:00:00 GMT</pubDate>
  <guid isPermaLink="false">444</guid>
  <link>https://nitter.example/othershop/status/444#m</link>
</item>
</channel></rss>"""
    rss_posts = jx.parse_rss_posts(rss_fixture, "testshop")
    check("rss パース 3件（固定・通常・引用、他アカウントRT除外）", len(rss_posts) == 3,
          str([p["url"] for p in rss_posts]))
    check("rss 新しい順に並ぶ", [p["url"].rsplit("/", 1)[-1] for p in rss_posts] == ["222", "333", "111"],
          str([p["url"] for p in rss_posts]))
    rss_normal = rss_posts[0]
    check("rss 本文のタグ除去・ハッシュタグ保持", "#ポケカ 買取情報" in rss_normal["text"]
          and "<a" not in rss_normal["text"] and "ハドウシーカー 5,900円" in rss_normal["text"], rss_normal["text"][:120])
    rss_lines = [ln for ln in rss_normal["text"].splitlines() if ln.strip()]
    check("rss 本文の<br>が改行になる", "\n" in rss_normal["text"] and rss_lines == [
        "🔥#ポケカ 買取情報🔥", "ハドウシーカー 5,900円", "ミュウex 347/190 50,000円"], repr(rss_lines))
    check("rss 画像URLは?name=origに正規化・動画サムネ除外", rss_normal["media"] == [
        "https://pbs.twimg.com/media/AAA.jpg?name=orig",
        "https://pbs.twimg.com/media/AAA2.jpg?name=orig"], str(rss_normal["media"]))
    check("rss 投稿URLはx.com形式", rss_normal["url"] == "https://x.com/testshop/status/222"
          and rss_normal["author"] == "testshop", rss_normal["url"])
    check("rss pubDate→JST時刻", jx._parse_iso_jst(rss_normal["time"]).strftime("%Y-%m-%d %H:%M") == "2026-12-23 20:30",
          rss_normal["time"])
    ct = rss_posts[1]
    check("rss 引用ツイートの本文・画像は主投稿に混ぜない", "本題 10,000円" in ct["text"] and "引用元" not in ct["text"]
          and ct["media"] == ["https://pbs.twimg.com/media/BBB.jpg?name=orig"], str(ct["media"]))
    check("rss Pinned:接頭辞を除去", rss_posts[2]["text"].startswith("固定投稿の本文") and "Pinned:" not in rss_posts[2]["text"],
          rss_posts[2]["text"][:40])
    check("rss 空レスポンスはValueError", raises_value_error(jx.parse_rss_posts, "", "testshop"))
    check("rss 0バイト/空白はValueError", raises_value_error(jx.parse_rss_posts, "   \n", "testshop"))
    check("rss ボットブロック(200のHTML)はValueError",
          raises_value_error(jx.parse_rss_posts, "You seem like a bot - goodbye.", "testshop")
          and raises_value_error(jx.parse_rss_posts, "<html><title>Just a moment...</title></html>", "testshop"))
    check("rss item無しのRSSはValueError", raises_value_error(jx.parse_rss_posts, "<rss version=\"2.0\"><channel></channel></rss>", "testshop"))
    check("media URL正規化: ?name=orig維持・他サイトURL不変",
          jx._orig_media_url("https://pbs.twimg.com/media/A.jpg?name=orig") == "https://pbs.twimg.com/media/A.jpg?name=orig"
          and jx._orig_media_url("https://example.com/x.jpg") == "https://example.com/x.jpg")

    html_fixture = """<div class="timeline">
<div class="timeline-item author-testshop" data-username="testshop"><a class="tweet-link" href="/testshop/status/555#m"></a><div class="tweet-body"><div class="pinned"><span>Pinned Tweet</span></div><div class="tweet-header"><span class="tweet-date"><a href="/testshop/status/555#m" title="Dec 23, 2026 · 11:30 AM UTC">11h</a></span></div><div class="tweet-content media-body" dir="auto">🔥<a href="/search?q=x">#ポケカ</a> 買取情報<br>ハドウシーカー 6,200円</div><div class="attachments"><div class="attachment image"><a class="still-image" href="https://pbs.twimg.com/media/HTML1.jpg?name=orig" target="_blank"><img src="https://pbs.twimg.com/media/HTML1.jpg?name=small&amp;format=webp"></a></div></div><div class="quote quote-big"><a class="still-image" href="https://pbs.twimg.com/media/QUOTE.jpg?name=orig"></a></div></div></div>
<div class="timeline-item author-other" data-username="other"><a class="tweet-link" href="/other/status/999#m"></a><div class="tweet-content media-body" dir="auto">別垢の投稿</div></div>
</div>"""
    html_posts = jx.parse_teapawt_html(html_fixture, "testshop")
    check("teapawt HTMLパース 1件（別data-username除外）", len(html_posts) == 1, str(html_posts))
    hp = html_posts[0]
    check("teapawt HTML 本文・日時・URL", "#ポケカ 買取情報" in hp["text"] and "ハドウシーカー 6,200円" in hp["text"]
          and hp["time"] == "2026-12-23T11:30:00+00:00" and hp["url"] == "https://x.com/testshop/status/555",
          (hp["text"], hp["time"], hp["url"]))
    check("teapawt HTML 添付画像のみ採用（引用画像は除外）", hp["media"] == ["https://pbs.twimg.com/media/HTML1.jpg?name=orig"],
          str(hp["media"]))
    check("teapawt HTML ボットチェックページはValueError",
          raises_value_error(jx.parse_teapawt_html, "<html><title>verifying you are human</title></html>", "testshop"))

    now_t = cs.parse_now("2026-12-24T08:00:00+09:00")
    cutoff_t = now_t - timedelta(hours=48)
    fresh_post = {"text": "fresh", "time": "2026-12-23T02:00:00+00:00", "url": "https://x.com/testshop/status/1",
                  "author": "testshop", "media": []}
    fresh_post2 = dict(fresh_post, time="2026-12-23T03:00:00+00:00", url="https://x.com/testshop/status/3")
    stale_post = {"text": "old", "time": "2026-12-01T02:00:00+00:00", "url": "https://x.com/testshop/status/2",
                  "author": "testshop", "media": []}
    calls = []

    def fake_rss(host, handle):
        calls.append((host, "rss"))
        if host == "bad":
            raise ValueError("not_rss")
        if host == "stale":
            return [stale_post]
        if host == "down":
            raise RuntimeError("HTTP 503")
        return [fresh_post]

    def fake_html(host, handle):
        calls.append((host, "html"))
        return [fresh_post2]

    orig_rss_fn, orig_html_fn = jx.fetch_via_mirror_rss, jx.fetch_via_mirror_html
    try:
        jx.fetch_via_mirror_rss, jx.fetch_via_mirror_html = fake_rss, fake_html
        p_m, r_m = jx.fetch_via_mirrors("testshop", 20, cutoff_t, now_t,
                                        sources=[("bad", "rss"), ("down", "rss"), ("good", "rss")])
        check("mirror fallback 空/失敗→次のミラーで成功", r_m == "good:rss" and p_m[0]["url"].endswith("/1")
              and calls == [("bad", "rss"), ("down", "rss"), ("good", "rss")], (r_m, calls))
        calls.clear()
        p_s, r_s = jx.fetch_via_mirrors("testshop", 20, cutoff_t, now_t,
                                        sources=[("stale", "rss"), ("good", "rss")])
        check("mirror fallback 古いだけのキャッシュ→次ミラーへ", r_s == "good:rss" and p_s[0]["url"].endswith("/1"),
              (r_s, [p["url"] for p in p_s]))
        calls.clear()
        p_h, r_h = jx.fetch_via_mirrors("testshop", 20, cutoff_t, now_t,
                                        sources=[("bad", "rss"), ("stale", "rss"), ("htmlhost", "html")])
        check("mirror fallback HTMLルート（time窓内）", r_h == "htmlhost:html" and p_h[0]["url"].endswith("/3"),
              (r_h, calls))
        raised_m = False
        try:
            jx.fetch_via_mirrors("testshop", 20, cutoff_t, now_t, sources=[("bad", "rss"), ("down", "rss")])
        except RuntimeError as e:
            raised_m = "bad:rss" in str(e) and "down:rss" in str(e)
        check("mirror 全滅はRuntimeError（0件成功と誤認しない）", raised_m)
        p_o, r_o = jx.fetch_via_mirrors("testshop", 20, cutoff_t, now_t, sources=[("stale", "rss")])
        check("mirror 期限内0件でも取得自体は成功（staleを返す）", r_o == "stale:rss" and len(p_o) == 1, r_o)
    finally:
        jx.fetch_via_mirror_rss, jx.fetch_via_mirror_html = orig_rss_fn, orig_html_fn

    # make_fetcher の優先順と per-handle フォールバック
    orig_which = jx.shutil.which
    orig_xs, orig_api, orig_mir, orig_syn = (jx.fetch_via_xsearch, jx.fetch_via_api,
                                             jx.fetch_via_mirrors, jx.fetch_via_syndication)
    had_token = os.environ.pop("X_BEARER_TOKEN", None)
    try:
        jx.shutil.which = lambda name: None
        jx.fetch_via_mirrors = lambda h, lim, cut, nw, sources=None: ([fresh_post], "m.example:rss")
        jx.fetch_via_syndication = lambda h, lim, nw: []
        mth, fet = jx.make_fetcher(now_t, 48, 20)
        ps = fet("testshop")
        check("make_fetcher: xsearch/token無しはmirror優先", mth == "mirror" and len(ps) == 1
              and fet.route_used.get("testshop") == "mirror:m.example:rss", (mth, getattr(fet, "route_used", None)))

        jx.shutil.which = lambda name: ("/fake/xsearch" if name == "xsearch" else None)
        jx.fetch_via_xsearch = lambda h, lim, b: [fresh_post]
        mth_x, fet_x = jx.make_fetcher(now_t, 48, 20)
        ps_x = fet_x("testshop")
        check("make_fetcher: xsearch成功は最優先", mth_x == "xsearch" and fet_x.route_used.get("testshop") == "xsearch",
              (mth_x, getattr(fet_x, "route_used", None)))

        def fail_xs(h, lim, b):
            raise RuntimeError("xsearch quota")
        jx.fetch_via_xsearch = fail_xs
        mth_f, fet_f = jx.make_fetcher(now_t, 48, 20)
        ps_f = fet_f("testshop")
        check("make_fetcher: xsearch失敗→mirrorへフォールバック", len(ps_f) == 1
              and fet_f.route_used.get("testshop", "").startswith("mirror:"), getattr(fet_f, "route_used", None))

        jx.shutil.which = lambda name: None
        os.environ["X_BEARER_TOKEN"] = "dummy-token"
        api_called = []
        jx.fetch_via_api = lambda h, lim, tk, nw: (api_called.append(h) or [fresh_post])
        jx.fetch_via_mirrors = lambda *a, **k: (api_called.append("mirror") or ([fresh_post], "x"))
        mth_t, fet_t = jx.make_fetcher(now_t, 48, 20)
        ps_t = fet_t("testshop")
        check("make_fetcher: token有りはx_api_v2優先（mirrorを呼ばない）", mth_t == "x_api_v2" and len(ps_t) == 1
              and fet_t.route_used.get("testshop") == "x_api_v2" and api_called == ["testshop"], api_called)
        os.environ.pop("X_BEARER_TOKEN", None)

        jx.shutil.which = lambda name: ("/fake/xsearch" if name == "xsearch" else None)
        jx.fetch_via_xsearch = lambda h, lim, b: []

        def all_down(*a, **k):
            raise RuntimeError("all mirrors failed")
        jx.fetch_via_mirrors = all_down
        jx.fetch_via_syndication = lambda h, lim, nw: []
        mth_e, fet_e = jx.make_fetcher(now_t, 48, 20)
        raised_e = False
        try:
            fet_e("testshop")
        except RuntimeError as e:
            raised_e = "xsearch" in str(e) and "mirror" in str(e) and "syndication" in str(e)
        check("make_fetcher: 全ルート失敗はRuntimeError（順に試して全部記録）", raised_e)
    finally:
        jx.shutil.which = orig_which
        jx.fetch_via_xsearch, jx.fetch_via_api, jx.fetch_via_mirrors, jx.fetch_via_syndication = (orig_xs, orig_api, orig_mir, orig_syn)
        if had_token is not None:
            os.environ["X_BEARER_TOKEN"] = had_token
        else:
            os.environ.pop("X_BEARER_TOKEN", None)

    # ======================================================================
    # 誤爆防止ガードの回帰テスト（2026-12-24 追加）
    # ======================================================================
    THIRTY = cs.THIRTY_CELEBRATION_BOX_ID

    # A) 販売・入荷・告知ツイートは丸ごとスキップ（買取見出しが無い）
    sales_cases = [
        ("playze 商品案内/入荷",
         "【#プレイズ大須 商品案内📢】\n\n#遊戯王OCG \n\n遊戯王OCG CHRONICLES DECK DX\nマギストス\n\n入荷しました！！\n\nお求めの方は是非当店までお越しくださいませ💁\n皆様のご来店お待ちしております‼️\n#プレイズ"),
        ("girafull 入荷いたしました",
         "#ポケカ #ポケモンカードゲーム ポケモンカード入荷いたしました✨ お求めのお客様は是非当店までお越しください #ジラフル名古屋大須店"),
        ("girafull キズアリ特価入荷",
         "#ポケカ ポケカ キズアリ特価 入荷いたしました✨ ぜひお買い求めくださいませ🌈 #GIRAFULL名古屋大須店"),
        ("raion 1BOX 6,000円で販売します",
         "🎅らいおんから少し早めのクリスマスプレゼント🎄🎁 🔥ハドウシーカー🔥 ✨シュリンクあり✨ 🎁【1BOX 6,000円】で販売します‼️ 数はなんと50箱相当❣️ 個数制限なし！！ 欲しい方はらいおんへお急ぎください💨 #ポケカ #ハドウシーカー"),
        ("champion 20000円くじ販売",
         "✨ワンピース20000円くじ作成いたしました✨ 16時より販売いたします 大当たりには『モンキー・Ⅾ・ルフィ 手配書』🔥🔥 ※お1人様1口までとさせていただきます ぜひ当店までお越しください🙌 ＃大須 ＃ワンピース ＃オリパ"),
        ("labo ポケカオリパ販売情報",
         "【ポケカオリパ販売情報】 ただいまカードラボ豊橋店では3種類のオリパを展開中です‼ 🎉カードラボ15周年 1口5,000円 全100口 ✊マキシマム 1口 3,000円 全100口 🌳エンシェント 1口 3,000円 全100口 お好きなものを選んでぜひお試しください‼"),
        ("torecatchi 入荷情報/値下げ",
         "#ユニアリ #ユニオンアリーナ ユニオンアリーナ入荷情報📣 ウマ娘デッキ販売コーナー‼️ 大幅値下げしました✨️ ダスカウオッカ ¥13800 オグリキャップ ¥9980 シンボリルドルフ ¥6980 お求めの方は名古屋トレカっちまで‼️"),
        ("arashi キズあり特価コーナー販売価格",
         "🔥嵐の商品情報🔥 キズあり特価コーナーの 補充&販売価格を更新しました🔥 是非に……🙇 #嵐のワンピースカード"),
        ("toremaster お買い得品追加",
         "🔥遊戯王ゲートボールコーナーお買い得品追加🔥 #黄泉ガエル ウルトラ ¥1280 #EHEROエアーマン VJMP ウルトラ ¥380 などお安くなってます✨ 是非ご来店下さい☺️"),
    ]
    for label, text in sales_cases:
        r, sk = run_text(m, text)
        check(f"sales post skip: {label}", len(r) == 0 and any(str(s.get("why", "")).startswith("sales_post") or str(s.get("why", "")).startswith("non_tcg") for s in sk), (r, sk))
        check(f"guarded_post_reason: {label}", bool(jx.guarded_post_reason(text)))

    # B) カード買取ではない投稿（ゲーム・フィギュア・カードダス・デュエマ・WS）もスキップ
    nontcg_cases = [
        ("game 3DS ウルトラサン", "🎮#ゲーム 買取情報👾 #3DS #DS ★ポケットモンスターウルトラサン ⇨2,200円買取 ★妖怪ウォッチバスターズ白犬隊 ⇨2,200円買取 #お宝創庫"),
        ("game Switch2 進撃の巨人", "🎮#ゲーム 買取情報👾 #Switch2 ★進撃の巨人3 通常版 ⇨6,000円買取 ★ゼルダの伝説 #お宝創庫"),
        ("figure カメックス", "【買取情報】 一番くじ・新作プライズフィギュアの買取価格を更新しました！！ #お宝創庫大府店"),
        ("carddass ギャラドス", "🔥【ポケモンカードダス ジャンク買取保証】🔥 カードダスもめちゃくちゃ高く買い取ります！！ 🔸ギャラドス 2,000円 🔸ゼニガメ 2,000円"),
        ("duelmasters 三洋堂", "＃デュエマ 高価買取情報更新 原死殻と宙星始の決断(SR)(S11/S11) ￥1,300 #三洋堂トレカ館 #梅坪"),
        ("weiss ドラゴンスター", "#ドラスタオタ中 #ヴァイスシュヴァルツ #買取 明日12/25からのWSBuyListです✨ 累 ¥5000"),
    ]
    for label, text in nontcg_cases:
        r, sk = run_text(m, text)
        check(f"non-tcg post skip: {label}", len(r) == 0 and any(str(s.get("why", "")).startswith("non_tcg") for s in sk), (r, sk))

    # C) 明確な買取見出しがある買取投稿はスキップしない（販売語が混ざっても）
    buy_text = "🔥 30th CELEBRATION 買取強化中 🔥\n💰 BOX（シュリンクあり） 17,400円\n💰 BOX（シュリンクなし） 14,200円\n※パック買取は10パックからとなります。\n🐥 全国から郵送買取受付中！"
    r_b, _ = run_text(m, buy_text)
    check("buyback post not skipped: ひよこ30th", (THIRTY, 17400, "シュリンク有") in keyset(r_b) and (THIRTY, 14200, "シュリンク無") in keyset(r_b), str(keyset(r_b)))
    check("guarded_post_reason empty for buyback post", jx.guarded_post_reason(buy_text) == "", jx.guarded_post_reason(buy_text))

    # D) FUTURISTIC BOX が通常 30th celebration BOX に誤マッチしない（買取番長 12/23 本文）
    bancho_text = ("30th CELEBRATION 関連商品買取しております‼️\n\n30th CELEBRATION FUTURISTIC BOX買取\n🔥🔥🔥36000円🔥🔥🔥\n🔥🔥🔥36000円🔥🔥🔥\n\n"
                   "プレミアムデッキセット エーフィ&ブラッキー\n🔥🔥🔥9500円🔥🔥🔥\n\n"
                   "30th CELEBRATION 9種セット\n（ポケセンダンボール未開封のみ）\n🔥🔥🔥12600円🔥🔥🔥\n\n"
                   "30th CELEBRATION カードセット\n初代御三家（ヒトカゲ、ゼニガメ、フシギダネ）プロモ 未開封\n🔥🔥🔥500円🔥🔥🔥")
    r_ban, _ = run_text(m, bancho_text)
    check("bancho FUTURISTIC 36000 が 30th celebration に入らない",
          all(not (x["product"] == THIRTY and x["price"] == 36000) for x in r_ban), str(keyset(r_ban)))
    check("bancho エーフィ&ブラッキー 9500 は残る", any(x["price"] == 9500 and "エーフィ" in x["name"] for x in r_ban), str([(x["name"], x["price"]) for x in r_ban]))

    # E) プロモ／FUTURISTIC／パック 混入行は 30th celebration BOX に誤マッチしない（ホムラ公式表記）
    check("variant_blocked プロモ9種セット→30th BOX", cs.variant_blocked(m.by_id[THIRTY], "【プロモセット】30th CELEBRATIONプロモ9種セット(未開封)"))
    check("variant_blocked FUTURISTIC→30th BOX", cs.variant_blocked(m.by_id[THIRTY], "30th CELEBRATION FUTURISTIC BOX"))
    check("variant_blocked パック→30th BOX", cs.is_30th_mixin("30th CELEBRATION 1パック 370円"))
    check("variant_blocked 通常30thはFalse", not cs.variant_blocked(m.by_id[THIRTY], "30th CELEBRATION"))

    # F) 30th CELEBRATION プレミアムデッキセット が 30th celebration BOX に誤マッチしない（バズーカ）
    bazuka_text = ("📣ポケカ未開封BOX(スペシャルBOX)買取中📣\n\n30th CELEBRATION FUTURISTIC BOX  ¥29000\n"
                   "30th CELEBRATION プレミアムデッキセット  ¥7500\n30th CELEBRATION カードセット９種セット ￥12000")
    r_bz, _ = run_text(m, bazuka_text)
    check("bazuka プレミアムデッキセット7500 が 30th BOX に入らない",
          all(not (x["product"] == THIRTY and x["price"] in (7500, 29000)) for x in r_bz), str(keyset(r_bz)))
    check("bazuka カードセット9種セット 12000 は正しく入る",
          any(x["price"] == 12000 and "9種セット" in x["name"] for x in r_bz), str([(x["name"], x["price"]) for x in r_bz]))

    # G) 型番を持つ買取行の誤マッチ（シークレット／ボックス等）
    r_sec, _ = run_text(m, "シークレットボックス ¥400")
    check("シークレットボックス(boxマスタ異常)はboxとして採用しない", all(x["type"] != "box" for x in r_sec), str(keyset(r_sec)))
    check("is_card_coded_box: シークレットボックス", cs.is_card_coded_box(m.by_id.get("product_0fbb69f03950772b2894")))
    r_sup, _ = run_text(m, "【✨デッキシールド買取情報✨】\nデッキシールド ビッパ ￥2,500\nデッキシールド プレミアム・グロス ミネズミ ￥1,000")
    check("デッキシールド→ポケカ単体カードに誤マッチしない", len(r_sup) == 0, str(keyset(r_sup)))
    r_n, _ = run_text(m, "⚡コレクションファイルセット\n・N 2,000円")
    check("コレクションファイルセット→単体カードNに誤マッチしない", len(r_n) == 0, str(keyset(r_n)))

    # H) OCR合成行の誤爆（2商品・2価格・特有ペア）をスキップ
    check("ambiguous_ocr_line: 2価格/ペア混在行", jx.ambiguous_ocr_line("ストームエメラルダ 6500/5600 ¥70 ポケモンカード151 ¥37,500") != "", jx.ambiguous_ocr_line("ストームエメラルダ 6500/5600 ¥70 ポケモンカード151 ¥37,500"))
    check("ambiguous_ocr_line: 2価格行", jx.ambiguous_ocr_line("メガシンフォニア ¥980 パラダイムトリガー ¥18,500") == "multi_price")
    check("ambiguous_ocr_line: ペア+価格行", jx.ambiguous_ocr_line("アビスアイ 7100/6000 ¥100") == "ratio_pair_with_price")
    check("ambiguous_ocr_line: カード番号+価格は正常", jx.ambiguous_ocr_line("ミュウex 347/190 50,000円") == "", jx.ambiguous_ocr_line("ミュウex 347/190 50,000円"))
    ocr_post = {"text": "🔥郵送買取🔥 本日の買取価格🐥", "time": "2026-12-20T05:00:00Z", "url": "https://x.com/test/status/2", "author": "test",
                "media": [{"cache_key": "k1", "url": "https://example.com/a.jpg"}]}
    ocr_res = {"k1": [
        {"text": "ストームエメラルダ 6500/5600 ¥70 ポケモンカード151 ¥37,500", "conf": 0.95, "x": 0.1, "y": 0.9, "w": 0.8, "h": 0.04},
        {"text": "アビスアイ 7100/6000 ¥100", "conf": 0.95, "x": 0.1, "y": 0.8, "w": 0.8, "h": 0.04},
        {"text": "ブラックボルト", "conf": 0.95, "x": 0.1, "y": 0.7, "w": 0.5, "h": 0.04},
        {"text": "18,700円", "conf": 0.95, "x": 0.6, "y": 0.7, "w": 0.3, "h": 0.04},
    ]}
    now_o = cs.parse_now("2026-12-21T00:30:00+09:00")
    r_ocr, sk_ocr = jx.process_posts([ocr_post], {"handle": "test", "shop": "テスト店", "region": "愛知", "method": "bring_in"}, m, now_o, ocr_res, "x-auto-test", "「買取価格」")
    check("OCR 曖昧行はスキップ（ストームエメラルダ37500/アビスアイ100を作らない）",
          all(x["price"] not in (37500, 100) for x in r_ocr) and any(str(s.get("why", "")).startswith("ocr_") for s in sk_ocr), (keyset(r_ocr), sk_ocr))
    check("OCR 正常な1価格行は採用（ブラックボルト18700）",
          any(x["name"] == "ブラックボルト" and x["price"] == 18700 for x in r_ocr), str(keyset(r_ocr)))

    # I) 型番突合：UA/OP型番を抽出し別弾の同名カードに誤マッチしない
    r_cl, _ = run_text(m, "✨✨#ユニオンアリーナ #買取✨✨ \n➤クロロ(SR)(UA03BT/HTR-1-037)￥700\n➤クラピカ(SR)(UA03BT/HTR-1-074)￥800")
    check("クロロ UA03BT/HTR-1-037 が別弾 EX01BT に誤マッチしない",
          all(not (x["name"] == "クロロ" and "EX01BT" in str(x.get("terms", "")) + str(x.get("officialSource", ""))) for x in r_cl)
          and all(not (x["name"] == "クロロ" and x["product"].startswith("ua:card:EX01BT")) for x in r_cl), str([(x["name"], x["product"]) for x in r_cl]))
    r_lf, _ = run_text(m, "✨ワンピース買取表✨\nモンキー・Ⅾ・ルフィ eb04-061 ￥1,100,000🔥🔥")
    check("ルフィ eb04-061 が OP18-118 に誤マッチしない",
          all(not (x["name"] == "モンキー・D・ルフィ" and x["price"] == 1100000 and "OP18-118" in str(x.get("terms", ""))) for x in r_lf)
          and all(not (x["product"] == "product_6a081dac768a42106447" and x["price"] == 1100000) for x in r_lf), str([(x["name"], x["price"], x["product"]) for x in r_lf]))

    # J) 買取EXPOの残枠0（available=false）は消さずに acceptance=ended（本日受付終了）で残す
    expo_catalog = {"updated": "2026-12-24 22:55 JST", "products": [
        {"id": "p1", "name": "ニンジャスピナー", "price": 6300, "limit": 10, "category": "pokemon",
         "kind": "box", "remaining": 0, "available": False, "note": ""},
        {"id": "p2", "name": "ニンジャスピナーシュリ無", "price": 5400, "limit": 42, "category": "pokemon",
         "kind": "unsealed", "remaining": 31, "available": True, "note": ""},
    ]}
    orig_http_get = jb.http_get
    jb.http_get = lambda url, **kw: json.dumps(expo_catalog, ensure_ascii=False).encode("utf-8")
    try:
        expo_res = jb.collect_expo(m, cs.parse_now("2026-12-24T22:55:00+09:00"))
    finally:
        jb.http_get = orig_http_get
    expo_rows = expo_res.get("rows", [])
    got_expo = {(r["product"], r["condition"], r["price"], r["acceptance"]) for r in expo_rows}
    check("EXPO 枠終了のシュリンク有は acceptance=ended で残る",
          ("product_4cce941f81a7a653e43c", "シュリンク有", 6300, "ended") in got_expo, str(got_expo))
    check("EXPO 受付中のシュリンク無は acceptance=accepting のまま",
          ("product_4cce941f81a7a653e43c", "シュリンク無", 5400, "accepting") in got_expo, str(got_expo))
    check("EXPO ended 行も validate_row を通過する",
          all(m.validate_row(r)[0] for r in expo_rows), str([(r["name"], m.validate_row(r)) for r in expo_rows]))
    bad_acc = dict(expo_rows[0], acceptance="stopped") if expo_rows else {}
    check("validate_row は未知の acceptance=stopped を弾く",
          bool(bad_acc) and m.validate_row(bad_acc)[1] == "state", str(m.validate_row(bad_acc) if bad_acc else None))

    # =========================================================================
    # 25) DBFW 公式シングル（db:card:*）: カードラッシュ/フルアヘッド/カードラボ/おたちゅう/PRICE BASE/トレカライン
    # =========================================================================
    now_d = cs.parse_now("2026-12-25T08:30:00+09:00")
    chk_d = now_d.isoformat(timespec="seconds")

    def _db(model, rar, par=False, name="", set_code=""):
        return ex.resolve_db_single(m, model, rar, par, name, set_code=set_code)

    pA, sA = _db("FB12-001", "L")
    check("DB 通常 L → base", pA and pA["id"] == "db:card:FB12-001" and sA == "ok", (pA and pA["id"], sA))
    pB, sB = _db("FB12-001", "L★")
    check("DB パラレル L★ → _p1", pB and pB["id"] == "db:card:FB12-001_p1", (pB and pB["id"], sB))
    pC, sC = _db("FB12-001", "L★★")
    check("DB 存在しない★数は保留（通常へ誤フォールバックしない）", pC is None and sC == "no_variant", (pC, sC))
    pD, sD = _db("FB12-122", "SCR★★", False, "孫悟空")
    check("DB SCR★★ → _p2", pD and pD["id"] == "db:card:FB12-122_p2", (pD and pD["id"], sD))
    pE, sE = _db("FB05-119", "SCR★★", False, "孫悟空", "SB01")
    check("DB 別弾再録（FB05-119 SCR★★ を SB01 区分）は set_mismatch で保留", pE is None and sE == "set_mismatch",
          (pE and pE["id"], sE))
    pF, sF = _db("FB05-119[SB01]", "SCR★★", False, "孫悟空")
    check("DB 型番注記 [SB01] 付きは注記を除いて★数で variant を決める", pF and pF["id"] == "db:card:FB05-119_p2",
          (pF and pF["id"], sF))
    pG, sG = _db("FB01-140", "SCR★★", False, "孫悟飯：少年期", "SB02")
    check("DB SB02 再録 p2 は set 一致で確定", pG and pG["id"] == "db:card:FB01-140_p2", (pG and pG["id"], sG))
    pH, sH = _db("FB09-121", "L")
    check("DB レア不一致（FB09-121 は SCR）は保留", pH is None and sH == "rarity_mismatch", (pH, sH))
    pI, sI = _db("FB09-121", "SCR★", False, "別人")
    check("DB カード名不一致は保留", pI is None and sI == "name_mismatch", (pI, sI))
    pJ, sJ = _db("FB10-025", "L★", False, "ベジット")
    check("DB リーダーは裏面名（ベジット）でも一致", pJ and pJ["id"] == "db:card:FB10-025_p1", (pJ and pJ["id"], sJ))
    pK, sK = _db("E-42★", "", False, "エナジーマーカー", "SB01")
    check("DB 型番★付き（E-42★）→ パラレル", pK and pK["id"] == "db:card:E-42_p1", (pK and pK["id"], sK))
    pL, sL = _db("FB1-001", "L")
    check("DB 型番の0埋め欠け（FB1-001）を正規化", pL and pL["id"] == "db:card:FB01-001", (pL and pL["id"], sL))
    pM, sM = _db("FB01-090", "R★")
    check("DB PR版パラレルは基本レア（R）の★指定でも一致", pM and pM["id"] == "db:card:FB01-090_p1", (pM and pM["id"], sM))

    # 25b) カードラッシュ DBFW: extra_difference のサブタイプ除外・エナジーマーカーの表紙注記許容・pack_code セット検証
    def _cri(**kw):
        d = {"id": 1, "name": "", "extra_difference": "", "rarity": "", "model_number": "", "amount": 0,
             "product_category": "シングル", "display_category": "通常弾", "pack_code": "",
             "updated_at": "2026-12-25T07:20:10+09:00"}
        d.update(kw)
        return d

    cr_rows, cr_st = ex._parse_cardrush_items(m, [
        _cri(id=1, name="ゴジータ：BR", model_number="FB09-121", rarity="SCR★", extra_difference="パラレル",
             amount=2500, pack_code="FB09"),
        _cri(id=2, name="ゴジータ：BR", model_number="FB09-121", rarity="SCR", extra_difference="", amount=300,
             pack_code="FB09"),
        _cri(id=3, name="ベジット", model_number="FB04-130", rarity="SCR☆", extra_difference="パラレル/金文字/CS",
             amount=700000),
        _cri(id=4, name="エナジーマーカー", model_number="E-42", rarity="☆", extra_difference="パラレル/1巻表紙",
             amount=800000, pack_code="SB01"),
        _cri(id=5, name="孫悟空", model_number="FB05-119[SB01]", rarity="SCR☆☆", extra_difference="パラレル/漫画絵",
             amount=90000, pack_code="SB01"),
        _cri(id=6, name="ベジータ", model_number="FB12-001", rarity="L★", extra_difference="パラレル", amount=2800,
             pack_code="FB12"),
        _cri(id=7, name="孫悟空", model_number="FB05-119", rarity="SCR★", extra_difference="パラレル", amount=3000,
             pack_code="SB01"),  # pack_code と p1 の収録弾(FB05)が食い違う再録 → 保留
    ], "dragon_ball", "ドラゴンボール", "https://cardrush.media/dragon_ball/buying_prices", now_d, chk_d)
    crk = {(r["product"], r["price"], r["condition"], r["shop"]) for r in cr_rows}
    check("CR DB パラレル → _p1・condition=パラレル", ("db:card:FB09-121_p1", 2500, "パラレル", "カードラッシュ") in crk,
          str(crk))
    check("CR DB 通常 → base", ("db:card:FB09-121", 300, "通常", "カードラッシュ") in crk, str(crk))
    check("CR DB エナジーマーカーの表紙注記は許容（E-42_p1）",
          ("db:card:E-42_p1", 800000, "パラレル", "カードラッシュ") in crk, str(crk))
    check("CR DB 金文字/CS はサブタイプ除外・型番注記[SB01]付きは既存ガードで除外",
          cr_st.get("held_db_subtype") == 1 and cr_st.get("skip_annotated_model") == 1, dict(cr_st))
    check("CR DB pack_code と収録弾が食い違う再録は set_mismatch で保留", cr_st.get("held_db_set_mismatch") == 1,
          dict(cr_st))
    check("CR DB 採用は4行", len(cr_rows) == 4, len(cr_rows))
    cr_good, cr_bad = cs.finalize_rows(m, cr_rows)
    check("CR DB 行 validate_row 全通過", len(cr_good) == 4 and not cr_bad, str(cr_bad[:2]))

    # 25c) フルアヘッド DBFW: 【パラレル】/★数・別版注記（特別再録等）除外・エナジーマーカーの注記許容・MEMO停止除外
    def _fhd(name, price, p2="ブースターパック【FB01~】", p3="FB09", memo=""):
        return {"PRODUCT_NAME": {"value": name}, "PURCHASE_PRICE": {"value": str(price)},
                "ORGIN_CODE": {"value": "fw-x"}, "CATEGORY_PATH_2": {"value": p2},
                "CATEGORY_PATH_3": {"value": p3}, "MEMO": {"value": memo}}

    fh_rows, fh_st = ex._parse_fullahead_db(m, [
        _fhd("【パラレル】FB09-121 ゴジータ:BR SCR★", 2500, p3="FB09"),
        _fhd("FB09-121 ゴジータ:BR SCR", 300, p3="FB09"),
        _fhd("【特別再録】【パラレル】FB05-119 孫悟空 SCR★", 12000, p3="FB05"),
        _fhd("【パラレル】E01-01 ★エナジーマーカー【FS01-01 孫悟空】", 4200, p2="エナジーマーカー",
             p3="エナジーマーカーパック【E01】"),
        _fhd("E01-01 エナジーマーカー【FS01-01 孫悟空】", 700, p2="エナジーマーカー",
             p3="エナジーマーカーパック【E01】"),
        _fhd("FB09-121 ゴジータ:BR SCR", 0, p3="FB09"),
        _fhd("【パラレル】FB09-121 ゴジータ:BR SCR★", 999, p3="FB09", memo="※禁止、制限情報に伴い買取を停止いたします。"),  # noqa
        _fhd("【パラレル】FB05-119 孫悟空 SCR★★", 90000, p3="SB01"),  # p2 は FB05 収録 → set_mismatch
    ], now_d, chk_d)
    fhk = {(r["product"], r["price"], r["condition"], r["shop"]) for r in fh_rows}
    check("FH DB パラレル ★ → _p1", ("db:card:FB09-121_p1", 2500, "パラレル", "フルアヘッド(郵送買取)") in fhk, str(fhk))
    check("FH DB 通常 → base", ("db:card:FB09-121", 300, "通常", "フルヘッド(郵送買取)".replace("フルヘッド", "フルアヘッド"))
          in fhk, str(fhk))
    check("FH DB エナジーマーカー★付き注記は許容（E01-01_p1 / base）",
          ("db:card:E01-01_p1", 4200, "パラレル", "フルアヘッド(郵送買取)") in fhk
          and ("db:card:E01-01", 700, "通常", "フルアヘッド(郵送買取)") in fhk, str(fhk))
    check("FH DB 特別再録・MEMO停止・set不一致は保留",
          fh_st.get("skip_annotation") == 1 and fh_st.get("skip_memo") == 1 and fh_st.get("held_db_set_mismatch") == 1,
          dict(fh_st))
    check("FH DB 採用は4行", len(fh_rows) == 4, len(fh_rows))
    fh_good, fh_bad = cs.finalize_rows(m, fh_rows)
    check("FH DB 行 validate_row 全通過", len(fh_good) == 4 and not fh_bad, str(fh_bad[:2]))

    # フルアヘッド: DBFW が0件（12/25 14時以降の買取停止）でも UA は継続し DBFW は安全スキップ、全0件なら ok=False
    orig_fh_fetch = ex._fullahead_fetch
    try:
        ex._fullahead_fetch = lambda query=None: ([], 0) if query else ([{
            "PRODUCT_NAME": {"value": "UA01BT/CGH-1-017 ルルーシュ・ランペルージ SR★"},
            "PURCHASE_PRICE": {"value": "55000"}, "ORGIN_CODE": {"value": "ua-1"}}], 1)
        fh_skip = ex.collect_fullahead(m, now_d)
        ex._fullahead_fetch = lambda query=None: ([], 0)
        fh_skip2 = ex.collect_fullahead(m, now_d)
    finally:
        ex._fullahead_fetch = orig_fh_fetch
    check("FH DBFW 0件でも UA は成功・DBFW は db_skipped（既存行維持の合図）",
          fh_skip.get("ok") is True and fh_skip["stats"].get("db_skipped") is True
          and fh_skip["stats"].get("db_records") == 0, fh_skip.get("stats"))
    check("FH 全0件は安全スキップ（ok=False / skipped）", fh_skip2.get("ok") is False and fh_skip2.get("skipped") is True,
          fh_skip2)

    # 25d) カードラボ: HTMLパース・〔別版〕除外・set 検証
    cl_html = ('<div class="list_item_data"><p class="item_name">'
               '<span class="goods_name">【DBFW】ベジータ〔パラレル〕【L★】FB12-001</span></p>'
               '<p class="selling_price"><span class="figure">3,200<span class="currency_label">円</span></span></p></div>'
               '<div class="list_item_data"><p class="item_name">'
               '<span class="goods_name">【DBFW】孫悟空〔金文字/モノクロ〕【SCR★★】FB01-139</span></p>'
               '<p class="selling_price"><span class="figure">55,000<span>円</span></span></p></div>'
               '<div class="list_item_data"><p class="item_name">'
               '<span class="goods_name">【DBFW】タイムマシン【UC】FB01-065</span></p>'
               '<p class="selling_price"><span class="figure">50<span>円</span></span></p></div>'
               '<div class="list_item_data"><p class="item_name">'
               '<span class="goods_name">【DBFW】孫悟飯：少年期【R★】FB01-090</span></p>'
               '<p class="selling_price"><span class="figure">800<span>円</span></span></p></div>')
    cl_items = ex._parse_cardlabo_page(cl_html)
    check("CL HTMLパース 4行", len(cl_items) == 4 and cl_items[0]["price"] == 3200
          and cl_items[2]["name"].endswith("FB01-065"), cl_items)
    cl_rows, cl_st = ex._parse_cardlabo_db(m, cl_items, "FB12", "https://www.c-labo-kaitori.jp/product-list/1153",
                                           now_d, chk_d)
    clk = {(r["product"], r["price"], r["condition"], r["shop"], r["region"], r["method"]) for r in cl_rows}
    check("CL DB パラレル確定（全国・mail_in）", ("db:card:FB12-001_p1", 3200, "パラレル", "カードラボオンライン買取",
          "全国", "mail_in") in clk, str(clk))
    check("CL DB 〔金文字〕別版は skip_subtype", cl_st.get("skip_subtype") == 1, dict(cl_st))
    check("CL DB 別弾 FB01 は set_mismatch で保留", cl_st.get("held_db_set_mismatch") == 2, dict(cl_st))
    cl_good, cl_bad = cs.finalize_rows(m, cl_rows)
    check("CL DB 行 validate_row 全通過", len(cl_good) == 1 and not cl_bad, str(cl_bad[:2]))

    # 25e) おたちゅう DBFW: 見出し行→弾コード・SB01 再録の set_mismatch・エナジーマーカー表（パラレル/通常）
    ot_dbfw_html = otachu_html(
        ("シングルカード 買取価格", ["NO.", "レア", "カード名", "買取金額", "日付"], [
            ["", "", "REACH THE GOD", "", ""],
            ["FB12-001", "L★", "ベジータ【パラレル】", "¥2,800", "12/22"],
            ["FB12-001", "L", "ベジータ", "¥100", "12/22"],
            ["", "", "FB09 DUAL EVOLUTION", "", ""],
            ["FB09-121", "SCR★", "ゴジータ:BR", "¥2,500", "12/22"],
            ["", "", "SB01 MANGA BOOSTER", "", ""],
            ["FB05-119", "SCR★", "孫悟空", "¥3,000", "12/13"],
            ["FB05-100", "SR★", "孫悟空（金文字）", "¥1,200", "12/10"],
        ]),
        ("エナジーマーカー【プロモ】買取価格", ["Ｎｏ．", "", "カード名", "買取金額", "日付"], [
            ["", "", "エナジーマーカー", "", ""],
            ["E-42", "パラレル", "(1巻表紙)エナジーマーカー", "¥800,000", "12/17"],
            ["E-42", "通常", "(1巻表紙)エナジーマーカー", "¥45,000", "12/17"],
            ["E-69", "モノクロ", "(GOD RANK)エナジーマーカー", "¥35,000", "12/17"],
        ]))
    ot_rows, ot_st = ex._parse_otachu_dbfw_page(m, ot_dbfw_html,
                                               "https://otachu-akiba.com/1gocard/buying_price/fusionworld/",
                                               "ドラゴンボールFW シングル", now_d, chk_d)
    otk = {(r["product"], r["price"], r["condition"], r["shop"], r["region"], r["method"]) for r in ot_rows}
    check("OT DB パラレル/通常 確定（東京・both）",
          ("db:card:FB12-001_p1", 2800, "パラレル", "おたちゅう秋葉原5号店", "東京", "both") in otk
          and ("db:card:FB12-001", 100, "通常", "おたちゅう秋葉原5号店", "東京", "both") in otk, str(otk))
    check("OT DB エナジーマーカー表 パラレル/通常",
          ("db:card:E-42_p1", 800000, "パラレル", "おたちゅう秋葉原5号店", "東京", "both") in otk
          and ("db:card:E-42", 45000, "通常", "おたちゅう秋葉原5号店", "東京", "both") in otk, str(otk))
    check("OT DB SB01 見出し下の FB05-119（再録）は set_mismatch、金文字は subtype で保留",
          ot_st.get("held_db_set_mismatch") == 1 and ot_st.get("skip_subtype") == 2, dict(ot_st))
    check("OT DB 採用は5行", len(ot_rows) == 5, len(ot_rows))
    ot_good, ot_bad = cs.finalize_rows(m, ot_rows)
    check("OT DB 行 validate_row 全通過", len(ot_good) == 5 and not ot_bad, str(ot_bad[:2]))

    # 25f) PRICE BASE DBFW: meta の レア+型番・N（レア無し）・括弧内サブタイプ除外・pack→弾 set 検証
    pb_db_items = [
        {"pack": "REACH THE GOD", "name": "孫悟空(パラレル)", "meta": "SCR★ FB12-122", "price": 4000,
         "date": "2026-12-25"},
        {"pack": "REACH THE GOD", "name": "孫悟空", "meta": "SCR★★ FB12-122", "price": 90000, "date": "2026-12-25"},
        {"pack": "REACH THE GOD", "name": "ベジット(未開封/パラレル/金文字/CS)", "meta": "SCR★ FB12-121",
         "price": 700000, "date": "2026-12-25"},
        {"pack": "エナジーマーカー", "name": "エナジーマーカー", "meta": "N E-157", "price": 1000,
         "date": "2026-12-25"},
        {"pack": "REACH THE GOD", "name": "ウイス", "meta": "SR★ FB12-077", "price": 0, "date": "2026-12-25"},
        {"pack": "覚醒の鼓動", "name": "ベジータ", "meta": "L★ FB12-001", "price": 2700, "date": "2026-12-25"},
    ]
    pb_db_rows, pb_db_st = ex._parse_pricebase_db(m, pb_db_items, now_d, chk_d)
    pbk = {(r["product"], r["price"], r["condition"], r["shop"], r["region"], r["method"]) for r in pb_db_rows}
    check("PB DB パラレル/★★ 確定（全国・mail_in）",
          ("db:card:FB12-122_p1", 4000, "パラレル", "PRICE BASE", "全国", "mail_in") in pbk
          and ("db:card:FB12-122_p2", 90000, "パラレル", "PRICE BASE", "全国", "mail_in") in pbk, str(pbk))
    check("PB DB エナジーマーカー N レアは base", ("db:card:E-157", 1000, "通常", "PRICE BASE", "全国", "mail_in") in pbk,
          str(pbk))
    check("PB DB 括弧内サブタイプ・価格0・pack と弾の不一致は保留",
          pb_db_st.get("skip_subtype") == 1 and pb_db_st.get("skip_price0") == 1
          and pb_db_st.get("held_db_set_mismatch") == 1, dict(pb_db_st))
    check("PB DB 採用は3行", len(pb_db_rows) == 3, len(pb_db_rows))
    pb_db_good, pb_db_bad = cs.finalize_rows(m, pb_db_rows)
    check("PB DB 行 validate_row 全通過", len(pb_db_good) == 3 and not pb_db_bad, str(pb_db_bad[:2]))

    # 25g) トレカライン DBFW: 日本語レア→★・PSA10/BOX除外・未開封品 condition・★型番
    tl_db = {"data": {"cards": [
        {"category": "ﾄﾞﾗｺﾞﾝﾎﾞｰﾙSCGFW", "name": "孫悟空", "rarity": "シークレットスーパーパラレル", "model": "FB01-139",
         "price": 60000, "grade": "", "updatedAtIso": "2026-12-22"},
        {"category": "ﾄﾞﾗｺﾞﾝﾎﾞｰﾙSCGFW", "name": "孫悟飯：少年期", "rarity": "レアパラレル", "model": "FB01-090",
         "price": 800, "grade": "", "updatedAtIso": "2026-12-09"},
        {"category": "ﾄﾞﾗｺﾞﾝﾎﾞｰﾙSCGFW", "name": "孫悟空", "rarity": "スーパーレアパラレル", "model": "FB01-015",
         "price": 50000, "grade": "未開封品", "updatedAtIso": "2026-12-09"},
        {"category": "ﾄﾞﾗｺﾞﾝﾎﾞｰﾙSCGFW", "name": "孫悟空", "rarity": "シークレットスーパーパラレル", "model": "FB01-139",
         "price": 99000, "grade": "PSA10", "updatedAtIso": "2026-12-22"},
        {"category": "ﾄﾞﾗｺﾞﾝﾎﾞｰﾙSCGFW", "name": "エナジーマーカー", "rarity": "なし", "model": "E-42★", "price": 500000,
         "grade": "", "updatedAtIso": "2026-12-23"},
        {"category": "ﾄﾞﾗｺﾞﾝﾎﾞｰﾙSCGFW", "name": "STORY BOOSTER 01", "rarity": "", "model": "", "price": 6500,
         "grade": "", "updatedAtIso": "2026-12-23"},
        {"category": "ユニオンアリーナ", "name": "x", "rarity": "SR", "model": "UA01BT/CGH-1-017", "price": 100,
         "grade": "", "updatedAtIso": "2026-12-23"},
    ]}}
    tl_db_rows, tl_db_st = ex._parse_torecaline_db(m, tl_db, now_d, chk_d)
    tlk = {(r["product"], r["price"], r["condition"], r["observed"]) for r in tl_db_rows}
    check("TL DB シークレットスーパーパラレル → _p2", ("db:card:FB01-139_p2", 60000, "パラレル", "2026-12-22") in tlk,
          str(tlk))
    check("TL DB レアパラレル → FB01-090_p1（PR版）", ("db:card:FB01-090_p1", 800, "パラレル", "2026-12-09") in tlk,
          str(tlk))
    check("TL DB 未開封品は condition=未開封", ("db:card:FB01-015_p1", 50000, "未開封", "2026-12-09") in tlk, str(tlk))
    check("TL DB ★型番 E-42★ → _p1", ("db:card:E-42_p1", 500000, "パラレル", "2026-12-23") in tlk, str(tlk))
    check("TL DB PSA10/BOX/型番なし/他タイトルは除外",
          tl_db_st.get("skip_grade_PSA10") == 1 and tl_db_st.get("held_no_model") == 1 and len(tl_db_rows) == 4,
          (len(tl_db_rows), dict(tl_db_st)))
    tl_db_good, tl_db_bad = cs.finalize_rows(m, tl_db_rows)
    check("TL DB 行 validate_row 全通過", len(tl_db_good) == 4 and not tl_db_bad, str(tl_db_bad[:2]))

    # 35) 誤マッチ根本修正ガード（2026-12-26）: a 本文に名前なし / b 仕様タグ矛盾 / c 型番なし名前だけの異常倍率
    mg = build_master()
    mg.feed_counts.update({
        "op:card:OP18-084_p1": 4, "op:card:OP18-084": 1, "op:card:OP18-084_p2": 1, "product_93240f03d67a1cd01742": 1,
        "product_9e1e8f7cb52c500c9825": 1, "product_1dee1c4e37c5b38ad9d3": 1, "product_1b90bd5444b73a9c218a": 3,
        "product_0c191b3c81573d2b2cd0": 2, "op:card:ST30-012": 3, "op:card:OP09-051": 2,
        "product_53bf28690891373eeb51": 1,
    })
    mg.set_market_refs([
        {"product": "product_53bf28690891373eeb51", "state": "confirmed", "price": 16000},
        {"product": "product_53bf28690891373eeb51", "state": "confirmed", "price": 20000},
    ], [])
    # a) 名前が本文に無い
    check("guard-a ボア・ハンコック 表記ゆれは本文に含む",
          jx.name_in_source("ボア・ハンコック", "ボアハンコック(SP/SR)(OP01-078) ¥52,000"))
    check("guard-a 括弧・記号を除いて名前一致(MレックウザEX)",
          jx.name_in_source("MレックウザEX", "「MレックウザEX(086/078)」380,000円"))
    check("guard-a BOX見出し部分一致(30th スペシャルデッキセットMEGA …)",
          jx.name_in_source("30th スペシャルデッキセットMEGA メガオーダイル・メガカイリュー・メガゲンガー",
                            "30th スペシャルデッキセットMEGA ¥3,800"))
    check("guard-a 名前なし本文は不採用", not jx.name_in_source("軍子宮", "❤❤❤20,0000円❤❤❤"))
    check("guard-a guard理由 name_not_in_source",
          jx.row_guard_reasons({"id": "op:card:OP18-084", "n": "軍子宮", "r": "SR", "cond": "通常版", "c": "OP18-084"},
                               9400, "❤❤❤20,0000円❤❤❤", True, mg) == ["name_not_in_source"])
    # b) 仕様タグ矛盾（既知の誤マッチ7件の再現）
    for label, text, why in [
        ("騎士団パラレル→通常SR-P", "✨軍子宮(騎士団パラレル)¥180000✨", "spec_tag_騎士団"),
        ("SP→通常パラレル", "軍子宮(SP/★SR)(OP18-084) ¥9,400", "spec_tag_SP"),
        ("バシャーモVMAX SA→085/070", "🔥バシャーモVmax sa ¥85000買取-🔥", "spec_tag_SA"),
        ("グレイシアVMAX SA→090/069", "🔥グレイシアVmax sa ¥85000買取-🔥", "spec_tag_SA"),
        ("ミュウ G/RGB→AR", "⚡ミュウ(G/RGB)➡ ¥250,000", "spec_tag_RGB"),
        ("メガリザードンYex MUR仕様→ホイル", "メガリザードンYex MUR仕様 ¥200,000", "spec_tag_MUR"),
        ("プロモカード見出し→通常版", "✨プロモカード✨\n\nモンキー･D･ルフィ(ST30-012) ￥85,000", "post_tag_プロモ"),
        ("スーパーパラレル見出し→通常R", "🚩ワンピースカード スーパーパラレル 買取情報🚩\n🤡バギー(OP09-051)85,000円🤡",
         "post_tag_スーパーパラレル"),
    ]:
        gr, gsk = run_text(mg, text)
        check(f"guard-b {label} を弾く", len(gr) == 0 and any(s.get("why") == why for s in gsk),
              str([(r["name"], r["price"]) for r in gr]) + " / " + str([(s.get("name"), s.get("why")) for s in gsk]))
    check("guard-b 本物のSA表記(SR=SA)は通す",
          "spec_tag_SA" not in jx.spec_tag_conflicts(
              {"id": "product_blacky", "n": "ブラッキーV", "r": "SR", "cond": "", "c": "085/069", "y": "single"},
              "ブラッキーV(085/069 SR)[SA] ¥45,000", mg))
    check("guard-b コミパラ・和柄タグ",
          "spec_tag_コミパラ" in jx.spec_tag_conflicts(
              {"id": "c1", "n": "バギー", "r": "R", "cond": "通常版", "c": "OP09-051", "y": "single"},
              "コミパラ バギー(OP09-051)85,000円", mg)
          and "spec_tag_和柄" in jx.spec_tag_conflicts(
              {"id": "op:card:OP01-078_p2", "n": "ボア・ハンコック", "r": "SPカード", "cond": "SP", "c": "OP01-078", "y": "single"},
              "和柄SP ボア・ハンコック(SP/SR)(OP01-078) ¥52,000", mg))
    check("guard-b プリズマティック見出し(PSEは通す/シークレットは弾く)",
          "post_tag_プリズマティック" in jx.spec_tag_conflicts(
              {"id": "x1", "n": "召喚獣マギストス・ヘルヴィム", "r": "シークレット", "cond": "", "c": "CH03-JPP02", "y": "single"},
              "召喚獣マギストス・ヘルヴィム 10,000円", mg, {"PRISMATIC"})
          and "post_tag_プリズマティック" not in jx.spec_tag_conflicts(
              {"id": "x2", "n": "召喚獣マギストス・ヘルヴィム", "r": "PSE", "cond": "", "c": "CH03-JPP02", "y": "single"},
              "召喚獣マギストス・ヘルヴィム 10,000円", mg, {"PRISMATIC"}))
    check("guard-b 20thシークレット見出し",
          "20TH_SECRET" in jx.post_spec_tags("🔴20thシークレットレア🔴買取大募集中‼️")
          and "post_tag_20thシークレット" in jx.spec_tag_conflicts(
              {"id": "y1", "n": "真紅眼の黒竜", "r": "UL", "cond": "", "c": "QCCP-JP108", "y": "single"},
              "真紅眼の黒竜 15,000円", mg, {"20TH_SECRET"}))
    # c) 型番なし名前だけマッチの異常倍率（リーリエのピッピex ❤❤❤20,0000円❤❤❤）
    gr_c, gsk_c = run_text(mg, "🎎リーリエのピッピex　SAR\n❤❤❤20,0000円❤❤❤")
    check("guard-c ピッピ 200,000は異常倍率で自動確定しない",
          len(gr_c) == 0 and any(str(s.get("why", "")).startswith("abnormal_ratio_name_only") for s in gsk_c),
          str([(r["name"], r["price"]) for r in gr_c]) + " / " + str([(s.get("name"), s.get("why")) for s in gsk_c]))
    gr_c2, _ = run_text(mg, "🎎リーリエのピッピex　SAR\n❤❤❤20,000円❤❤❤")
    check("guard-c 相場内(20,000)は通す", any(r["price"] == 20000 and r["name"] == "リーリエのピッピex" for r in gr_c2),
          str([(r["name"], r["price"]) for r in gr_c2]))
    check("guard-c 型番ありなら倍率ガードは適用しない",
          not any("abnormal_ratio" in x for x in jx.row_guard_reasons(
              {"id": "product_53bf28690891373eeb51", "n": "リーリエのピッピex", "r": "SAR", "cond": "通常", "c": "SV9 126/100", "y": "single"},
              200000, "リーリエのピッピex(126/100 SAR) 200,000円", True, mg)))
    # PSA10 投稿の判定（素体リスト・ハッシュタグ・大歓迎は対象外）
    check("guard PSA 素体リストはPSA10投稿とみなさない",
          not jx.detect_psa10_context("＼✨掲載価格はすべて素体（未鑑定）の価格です✨／\nその他の高額シングル・PSA10も大歓迎💪"))
    check("guard PSA #PSA10ハッシュタグのみは対象外", not jx.detect_psa10_context("#PSA10 #ポケカ\nBOX買取表"))
    check("guard PSA PSA10強化買取/減額なし買取はPSA10投稿",
          jx.detect_psa10_context("🔥KoDuckYa大須店 PSA10強化買取🔥") and jx.detect_psa10_context("PSA10の買取表を更新いたしました✨"))
    check("guard PSA PSA10投稿に素体商品が混ざれば弾く",
          "psa10_tag_mismatch" in jx.row_guard_reasons(
              {"id": "product_x", "n": "レックウザVMAX", "r": "HR SA", "cond": "通常", "c": "083/067", "y": "single"},
              900000, "レックウザVMAX(SA) 083/067 ¥900,000", True, mg, None, True)
          and "psa10_tag_mismatch" not in jx.row_guard_reasons(
              {"id": "product_psa", "n": "レックウザVMAX", "r": "HR", "cond": "PSA10", "c": "083/067", "y": "psa", "g": "10"},
              900000, "レックウザVMAX(SA) 083/067 ¥900,000", True, mg, None, True))

    # 36) 差益レーダー誤マッチ根本修正ガード（2026-12-30）:
    #   MUR買取表の見出しをレアリティヒントにして SAR/SR への誤マッチを防ぐ
    #   同一商品に複数価格がある投稿は自動確定しない
    #   OCR合成行に別カードの番号が2つ混ざる行は使わない
    check("guard-36 MUR見出しはレアリティヒント MUR",
          jx.post_rarity_hint("MEGAシリーズ\nMUR買取表更新🆙") == "MUR"
          and jx.post_rarity_hint("なつかしのSR・SSR・HR・URなどなど💫") == ""
          and jx.post_rarity_hint("💧メガゲッコウガex　SAR\n💧💧💧10,000円買取💧💧💧") == "")
    mur_text = ("【買取情報】\n\nMEGAシリーズ\nMUR買取表更新🆙\n\nメガサーナイトex ￥23,000\n"
                "メガリザードンXex ￥90,000\nメガダークライex ￥20,000\nメガカイリューex ￥13,000\n\n"
                "一枚からでも買い取ります❕")
    r_mur, sk_mur = run_text(mg, mur_text)
    got_mur = {(r["product"], r["code"], r["rarity"], r["price"]) for r in r_mur}
    check("guard-36 MUR表 メガリザードンXex は MUR/116/080 90,000 に入る(SAR 110/080に誤マッチしない)",
          ("product_cd659cf164855ad0550a", "116/080", "MUR", 90000) in got_mur
          and all(not (r["rarity"] == "SAR" and r["price"] in (90000, 20000, 13000)) for r in r_mur),
          str(got_mur))
    check("guard-36 MUR表 メガダークライex・メガカイリューex も MUR に入る",
          ("product_02be7ae00dedd529b9ff", "118/081", "MUR", 20000) in got_mur
          and ("product_04bfcf018fa03524fad8", "250/193", "MUR", 13000) in got_mur, str(got_mur))
    wl_text = ("【ワンリズ本店 #ポケカ 買取情報】\n\n💧ゲッコウガex　MUR\n　💧💧💧25,000円買取💧💧💧\n\n"
               "💧メガゲッコウガex　SAR\n　💧💧💧10,000円買取💧💧💧\n\n"
               "💧メガゲッコウガex　SAR\n　💧💧💧20,000円買取💧💧💧")
    r_wl, sk_wl = run_text(mg, wl_text)
    check("guard-36 同一商品に2価格(10,000/20,000)の投稿は自動確定しない",
          len(r_wl) == 0 and sum(1 for s in sk_wl if s.get("why") == "multi_price_same_product") == 2,
          str([(r["name"], r["price"]) for r in r_wl]) + " / " + str([(s.get("name"), s.get("why")) for s in sk_wl]))
    r_rio, _ = run_text(mg, "【買取情報】\n✨スタン汎用大募集✨pickup！！\n\nリオル SVI,MC ￥700\nリオル SVM ￥1,300\n\n一枚からでも買い取ります❕")
    check("guard-36 リオル SVM/SVI,MC 行が M7 AR 085/078 に誤マッチしない",
          all(not (r["name"] == "リオル" and r["code"] == "085/078") for r in r_rio),
          str([(r["name"], r["code"], r["price"]) for r in r_rio]))
    check("guard-36 OCR 2カード混在行(093/071 と 131/106)は multi_code で弾く",
          jx.ambiguous_ocr_line("デカヌチャンex(093/071 SAR ミロカロスex(131/106 SAR) 税込 ¥11,000") == "multi_code"
          and jx.ambiguous_ocr_line("ダークライ&クレセリアLEGEND M6a 151/103・152/103 ¥25,000") == "")
    m_q = build_master()
    m_q.feed_counts.update({"product_84ad1987eb8c20e91c60": 5})
    r_q, _ = run_text(m_q, "高価買取更新しました\nﾘｵﾙ(ﾊﾟﾝﾁ) ￥900\nﾘｵﾙ(でんこうせっか) ￥1,100")
    check("guard-36 わざ名付き リオル(でんこうせっか) が M7 AR 085/078 に推測マッチしない",
          all(not (r["name"] == "リオル" and r["code"] == "085/078") for r in r_q),
          str([(r["name"], r["code"], r["price"]) for r in r_q]))

    # 37) 2026-12-31: トップカード「メガルカリオZex 400円」→ MUR 114/078 誤マッチの再発防止
    #   型番なし名前だけマッチで高レアリティ商品なのに既存相場の1/10以下の異常安値は推測しない
    m_low = build_master()
    m_low.feed_counts.update({"product_1e89ecd8cc95b973c959": 10, "product_5ac369a9fb25be842656": 5,
                              "product_f7c1d7e048034a01e77d": 3})
    m_low.set_market_refs([
        {"product": "product_f7c1d7e048034a01e77d", "state": "confirmed", "price": 25000},
        {"product": "product_1e89ecd8cc95b973c959", "state": "confirmed", "price": 7250},
        {"product": "product_5ac369a9fb25be842656", "state": "confirmed", "price": 200},
    ], [])
    r_low, sk_low = run_text(m_low, "✊メガルカリオZex　400円✊")
    check("guard-37 高レア(SAR/MUR)への異常安値400円は名前だけマッチで自動確定しない",
          len(r_low) == 0 and any(str(s.get("why", "")).startswith("abnormal_low_name_only") for s in sk_low),
          str([(r["name"], r["code"], r["rarity"], r["price"]) for r in r_low]) + " / " + str([(s.get("name"), s.get("why")) for s in sk_low]))
    r_low2, _ = run_text(m_low, "✊メガルカリオZex　8,000円✊")
    check("guard-37 相場内(8,000円)は通す",
          any(r["price"] == 8000 and r["rarity"] == "SAR" for r in r_low2),
          str([(r["name"], r["code"], r["rarity"], r["price"]) for r in r_low2]))
    m_low2 = build_master()
    m_low2.set_market_refs([{"product": "product_5ac369a9fb25be842656", "state": "confirmed", "price": 5000}], [])
    check("guard-37 RR等の低レアは異常安値ガードの対象外",
          not any("abnormal_low" in x for x in jx.row_guard_reasons(
              {"id": "product_5ac369a9fb25be842656", "n": "メガルカリオZex", "r": "RR", "cond": "通常", "c": "M7 057/078", "y": "single"},
              400, "メガルカリオZex 400円", False, m_low2)))

    bad_db = [m.validate_row(r) for r in cr_good + fh_good + cl_good + ot_good + pb_db_good + tl_db_good
              if not m.validate_row(r)[0]]
    check("DBFW 新ソース行も validate_row 全行通過", not bad_db, str(bad_db[:3]))

    print(f"\nRESULT: {passed} passed, {failed} failed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
