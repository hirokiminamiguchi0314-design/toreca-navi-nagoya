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
import job_x_patrol as jx  # noqa: E402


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

    print(f"\nRESULT: {passed} passed, {failed} failed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
