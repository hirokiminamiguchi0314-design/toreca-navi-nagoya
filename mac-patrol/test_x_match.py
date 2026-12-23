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
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import common_sync as cs  # noqa: E402
import extra_stores as ex  # noqa: E402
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
    check("ygo rar_info ウルトラパラレルは未対応", ex._ygo_rar_info("ウルトラパラレル") == (None, None))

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

    bad_new = [m.validate_row(r) for r in ry1 + ry2 + ry4 + ry5 + ry6 + ry7 + ry8 + r12 + r13 + r14 + r16 + r17 + r19
               if not m.validate_row(r)[0]]
    check("新ソース行も validate_row 全行通過", not bad_new, str(bad_new[:3]))

    print(f"\nRESULT: {passed} passed, {failed} failed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
