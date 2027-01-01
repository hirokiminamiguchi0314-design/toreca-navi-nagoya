# CARD MARKET Mac自動巡回パック（6本立て）

MacBookで公式サイト・X投稿の買取価格と抽選・予約情報を取得し、CARD MARKET本番の
`card-market/prices-latest.js` / `card-market/reservation-feed.js` を安全にマージ更新して GitHub（`main`）へ push する自動巡回パックです。
Node.js やブラウザ操作は不要で、**Python 3.9以上（標準ライブラリのみ）** と macOS標準の `swift`（OCR用）だけで動きます。

## 1行セットアップ（コピペ用）

Macのターミナルを開き、次の1行を貼り付けて Enter：

```bash
curl -fsSL https://raw.githubusercontent.com/hirokiminamiguchi0314-design/toreca-navi-nagoya/main/mac-patrol/setup_mac.sh | bash
```

これだけで次が完了します。

- リポジトリを `~/card-market-patrol/repo` に clone（2回目以降は最新化）
- GitHubへの書き込み認証を確認（`gh auth` か macOSキーチェーン。未認証なら日本語で案内）
- Python仮想環境 `~/card-market-patrol/.venv` を作成（追加パッケージなし）
- `~/bin/cm-patrol` ショートカットを作成
- `launchd` に6本の自動実行を登録（下記スケジュール）
- 動作テスト（Xテキスト抽出＋DB突合のユニットテスト）を実行

> このリポジトリは **public** です（`raw.githubusercontent.com` から直接ダウンロードできます）。
> パスワード・トークンなどの秘密情報はこのパック内には保存しません。

## 6本立て構成とスケジュール（日本時間）

| # | ジョブ | コマンド | 内容 | 自動実行（毎日） |
|---|---|---|---|---|
| ① | BOX・PSA（爆速） | `cm-patrol box` | 買取EXPO 大須店（BOX/PSA）、トレカバンク（BOX/PSA）、AMTAF（BOX）、海峡通信/モバイル一番（BOX）、買取ホムラ（BOX＋公式コラム UNION ARENA BOX※カートン除外）、シンソク（BOX/PSA）、ラントゥ買取（BOX/パック）、おたちゅう秋葉原5号店（BOX/PSA）、買取ルデヤ（BOX） | 10:00, 12:00, 13:05, 14:05, 15:00, 16:00, 18:00, 21:45 |
| ② | シングルWeb（重め） | `cm-patrol single` | 晴れる屋2 大須店（シングル）、AMTAF（シングル全ページ）、シンソク（シングルAPI）、遊々亭（取得できる環境のみ）、おたちゅう秋葉原5号店（ポケカ/ワンピ/遊戯王 singles）、カードラッシュ（ワンピ/遊戯王 singles）、BIGWEB（ワンピ singles）、フルアヘッド（UNION ARENA singles・郵送／0件時は安全スキップ）、ローリエ本舗 AKIHABARA本店（UA singles）、トレカライン（UA singles）、PRICE BASE（UA singles・高額カード枠除外） | 10:05, 12:05, 15:05, 18:05 |
| ③ | 大須X（テキスト＋OCR） | `cm-patrol x` | 大須・名駅・大阪など（買取サムライ、GIRAFULL、トレカキャンプ、トレカマスター、プレイズ、トップカード、Wonder Liz、らいおん、買取番長、トレカリミテッド、竜星の嵐、トレカチャンピオン、KoDuckYa、AMTAF、ドラゴンスター オタロード中央店、カードラボ 大阪日本橋店、GIRAFULLなんば店、買取ひよこ 等） | 12:15, 14:15, 16:15, 19:15 |
| ④ | 愛知その他X（テキスト＋OCR） | `cm-patrol aichi` | 大須以外の愛知県内（カードラボ名駅9F・豊橋、宝島師勝・長久手、バズーカ豊田・名古屋、プレイズ安城/ららぽーと安城、お宝創庫 大府/豊田/西尾/半田/安城/知立/刈谷/中村/鳴海/みなと/堀田、三洋堂トレカ館 新開橋/清洲/鳥居松/愛知東郷/梅坪/乙川 等） | 12:35, 14:35, 16:35, 19:35 |
| ⑤ | 抽選・予約情報 | `cm-patrol lottery` | ポケカ（全国オンライン＋愛知/東海の店頭）、ワンピース（全国オンライン）の受付中・開始前を締切順で `card-market/reservation-feed.js` へ反映 | 07:30, 12:30, 18:30, 22:00 |
| ⑥ | 販売価格 | `cm-patrol sale` | 晴れる屋2通販・トレカキャンプ通販の状態A在庫あり価格を取得し、買取DBに一致する販売レコードを `card-market/sale-latest.js`（`window.CM_SALE_OFFERS`）へ反映。差益レーダー（cm=5）・差益詳細（cm=6）の販売在庫価格に使用 | 07:50, 13:50, 19:50 |

③は大須の爆速反映を邪魔しないよう、①の直後ではなく少し後の時間帯に走ります。④は③のさらに後に追いかけます。

### ⑤ 抽選・予約情報のルール

- 抽選まとめページを「発見の索引」としてだけ使い、**保存する `url` は店舗・公式側のみ**（公式通販、LivePocket、公式Xの告知、Googleフォーム、公式会員サイト 等）。まとめサイトのURL・サイト名・紹介/要約文は保存しません（`assert_safe` で自動検査し、混入時は書き込みを中止）。
- 保存するのは客観事実のみ：商品名・店舗名・受付開始/締切日時・当選発表日・購入/受取期間・定価・受付区分（`lottery`/`reserve`）・対象エリア（愛知/東海/全国）・条件タグ。
- 対象は「受付中・開始前」のみ。全国オンライン（配送可）と愛知・東海の店頭抽選を残し、他県の遠方店頭限定は載せません。
- 出力は `window.cmReservationFeed=[...];` 形式で、`approved.js` の `cm=32`〜`40`（抽選・予約情報／詳細／カレンダー）と互換です。

### ⑥ 販売価格の縮小ガード

- 取得結果が直前の `card-market/sale-latest.js` より **極端に縮小**（前回の50%未満）した場合、または前回あった販売元が0件になった場合は、ファイルを書き換えず commit・push もせず **警告を出して中断**します（終了コード2）。
- 2027-01-01 13:50 に 晴れる屋2 の取得が全滅・トレカキャンプも1コレクションだけ成功した52件（131KB→13KB）がそのまま公開された事故の再発防止です。
- 前回が20件未満の小さいファイルでは比率判定をせず、通常の変動はそのまま通します。
- 在庫が本当に減ったと確認したうえで手動公開したいときだけ `cm-patrol sale --allow-shrink` を使います。

- 対象Xアカウントは `x_targets.json`（③）と `x_targets_aichi.json`（④）で管理しています。
- `launchd` はMacがスリープ中・電源OFF・ログアウト中の時刻には動きません（起きたあと最初の機会に実行）。
  Wi-Fiにつないだまま電源接続し、スリープしない設定にしておくと安定します。

## 手動で使う

```bash
cm-patrol box --dry-run      # ① を取得だけ（git操作・本番書き換えなし）
cm-patrol box                # ① を本番へ反映（pull --rebase → マージ → commit → push）
cm-patrol single             # ②
cm-patrol x                  # ③ 大須
cm-patrol aichi              # ④ 愛知その他
cm-patrol lottery            # ⑤ 抽選・予約情報
cm-patrol sale               # ⑥ 販売価格（晴れる屋2通販・トレカキャンプ通販 状態A在庫）
cm-patrol all                # ①〜⑥を順に実行
cm-patrol status             # 最後の実行結果と launchd 登録状況
cm-patrol logs 50            # ログ表示
cm-patrol test               # ユニットテスト＋マスター件数確認
```

（ターミナルを開き直すと `cm-patrol` が使えます。使えない場合は `~/bin/cm-patrol` とフルパスで実行できます）

## 仕組み（安全マージ）

- **共通コア `common_sync.py`**
  - `card-market/market-data.js`（商品 39,516件）と `card-market/common-master-extension.js`（拡張 31,705件）を読み込み、
    全5タイトル（ポケカ・ワンピース・遊戯王・ドラゴンボール・ユニオンアリーナ）の商品マスターを構築。
    ワンピース公式シングル 5,335件は `market-data.js` へ昇格済み（ID: `op:card:*`、`cond`: 通常版/パラレル/SP/再録、
    `variant`: base/p1…/r1…、画像は `assets/onepiece_card/*.webp` を再利用。ID・画像・セット情報は拡張と同一で重複しない）。
    遊戯王公式シングル 4,432件（Drive の v41 マスターから既存 market 商品と重複する333行を除いたもの）に加え、
    旧世代 Phase1 の公式シングル 6,386件（252パック抽出・重複除外済み。うち 25PP-JP019 は既存市場の同型番・同レアと重複したため1行除外）も
    `market-data.js` へ昇格済み（合計 10,818件。ID: `yugioh:*`、`cond`: 通常/イラスト違いVer./オーバーフレーム/CLASSIC-STYLE/MANGA-STYLE…、
    `variant`: UR/SE/UR-OF/20thse/se-specialredver…、`aliases`/`setCode`/`rel`/`officialId`、画像は `priorityImage:""`）。
    既存の遊戯王シングル 1,664件（`product_*`）は変更せず、同レアリティ意味の重複は昇格せずに既存商品を正としています。
    UNION ARENA 公式シングル 11,652件（`ua:card:<公式型番>`、公式DB v1 由来）も `market-data.js` へ昇格済みです
    （`cond`: 通常/パラレル/限定AP★、`variant`: base/p1/p2/p3/star/star_p1、`r`: 公式レアリティ★付き・APは空欄）。
    既存の UA 585件（`product_*`）は変更せず、`priorityImage` は空欄（公式画像URLは CORP: same-site のため GitHub Pages から表示不可）。
    UA シングルの突合は `(c, r)` で版が一意に決まる行のみ採用し、UAPR の通常版/_p1 同レアや AP の複数版は保留、
    `AP★` は公式に★型番があるカード（限定AP★54件）だけ一致させます。
  - カード名・型番・レアリティ・シリーズから正規商品ID（`product_...`）へ突合。同名商品が複数あるときは
    既存 `prices-latest.js` での採用実績 → officialId → ID順で決め、レアリティや型番が食い違う場合は推測せず保留します。
  - 書き出し前に Web サイト側 `r3-prices.js` と同じ検証（`validate_row`）を全行に実行し、行数急減・重複・形式破れを検知したら書き込みを中止。
  - `fcntl.flock` により6本が同時に走っても衝突しないよう直列化。
  - 更新は必ず `git pull --rebase origin main` → 担当分だけマージ → `git add card-market/prices-latest.js` → `git commit` → `git push origin main`。
    失敗時はリモートに合わせて取り込み直し、最大3回まで自動再試行します（`--dry-run` は一切書き換えません）。
- **① `job_web_box.py`**：BOX/PSA中心。買取EXPOは公式カタログAPI、トレカバンク・海峡通信は公式ページ、買取ホムラは公式BOX表、
  シンソクは公式郵送API、AMTAFはBOXを軽量取得（②のキャッシュが6時間以内なら再利用）。
  「買取ひよこ」は公式Web価格表が無くXの画像投稿のみのため、③のOCRで拾います。
- **② `job_web_single.py`**：晴れる屋2（公式JSON）、AMTAF（全ページ。タイトルの最終更新が変わったときだけ取り直し、
  遊戯王は型番が無いため全ページ取得をスキップ）、シンソク（シングルAPI）、遊々亭（403のときは既存行を維持）。
  AMTAFの取得結果は `state/amtaf_cache.json` に保存し、①がBOX突合に再利用します。
  ワンピース シングルは、昇格済みの公式カード（`op:card:*`）を型番+カード名（イラストレーター括弧のベース名）+
  版区分（見出し・レアリティの 通常/パラレル/SP/コミパラ）で突合し、1件に確定できるときだけ採用します。
  公式上同区分が複数ある型番・同一ページ内に同型番同区分で別イラスト名が複数ある場合は、公式候補が1件でも保留します。
  既存の市場商品（`product_*`・589件）は、店舗名がイラスト名付きで一致するとき／公式と同一WebP画像の既存商品が1件だけのとき／
  既存商品だけが一致する従来ケースで維持され、既存の product_* ID・価格・お気に入り・在庫紐付けは変更しません。
  おたちゅう秋葉原5号店の遊戯王 シングル（`/yugioh/`・見出し `ＮＯ．/レア/カード名/買取金額/更新`）は、
  型番+カード名+レアリティ（日本語表記と v41/Phase1 略号 SE/UR/SR/R/N/PSE/QCSE/UL/CR/GMR/NR/EXSE/HR/20thSE/P+UR/P+SR/P+SE/P+HR/M/M+UR/PG/10000SE 等は同一意味に正規化）に
  版区分（オーバーフレーム・SPECIAL RED/BLUE/PURPLE Ver.・SUMI-E BLACK Ver.・TOKYO DOME GREEN Ver. 等）を加えて
  `market-data.js` の既存商品・昇格済み公式商品（`yugioh:*`）へ突合し、1件に確定した行のみ採用します
  （別レア・空欄レア・同レア複数版で絞れない行・対応表に無い旧レアは保留。特殊バージョン表記は同じバージョンの商品にだけ一致させ、
  通常表記を特殊バージョンへ、特殊バージョン表記を通常版へ誤爆させません）。
  UNION ARENA シングルは、公式マスターの `(c, r)` で variant が一意に決まる行のみ採用します:
  フルアヘッド（公式kintoneプロキシJSON）は `【パラレル】` 接頭辞と `ORGIN_CODE` 末尾 `-p` で版を判定し、0件時は安全スキップ。
  ローリエ本舗 AKIHABARA本店（GAS API JSON）は `UAPB,PR/` を `UAPR/` と `UAPB/` の両候補へ正規化して解決。
  トレカライン（公開JSON）は PSA10・BOX 区分を除外し「未開封品」は condition=未開封として採用（型番空欄80行は保留）。
  PRICE BASE（admin-ajax POST・79パック）は高額カード枠を除外し、同商品で価格が割れた重複行は両方保留します。
  カード名が公式と明確に食い違う行（読み仮名・表記揺れを含む）も誤爆防止のため保留します。
  買取ホムラは公式コラム「トレカ買取価格表 全商品」の UNION ARENA BOX 欄（46件）を既存 UA BOX 商品へ突合し、
  【初版】/【第2版】の版が確定しない行・既存に無い商品は保留、カートン13件は除外します。
  カードラッシュ（ラッシュメディア）は `cardrush.media/<title>/buying_prices` の Next.js JSON を `limit=1000` で全ページ取得し、
  ワンピースは `extra_difference`（パラレル/SP/illust 等）とレアリティから版区分（通常/パラレル/SP）を判定し、
  昇格済み公式カード（`op:card:*`）の版区分一致を優先（同一取得内で同型番同区分の別名が複数・公式で複数版ある型番は保留）します。
  遊戯王はおたちゅうと同じ正規化＋版区分で突合します（「OFシークレット」「オーバーフレームウルトラ」等の OF 表記は
  `cond` がオーバーフレームの商品だけに一致させ、通常表記を OF 版へ誤爆させない。フォールバックでも版の食い違いは採用しない）。
  [OP05]・(PRB01版) 等の版注記付き型番、ラッシュデュエル、対応する公式商品が無いレア（ミレニアムシークレット・DTC・初期再販等）は保留します。
  Phase1 取り込みに合わせてパラレル系（ノーマルパラレル→P、ウルトラパラレル→P+UR、スーパーパラレル→P+SR、シークレットパラレル/シクパラ→P+SE、
  ホログラフィックパラレル/ホロパラ→P+HR）・EXシークレットレア→EXSE・プレミアムゴールド→PG・ミレニアム→M・ミレニアムウルトラ→M+UR・10000シークレット→10000SE、
  特殊バージョン（シークレットSPECIALREDVer./BLUEVer.、クォーターセンチュリーシークレットGREEN Ver. 等）を別名に追加しました。
  BIGWEB は公式通販 買取API（`game_id=177&is_purchase=1`・ワンピース）を
  全ページ取得し、`fname` の版区分（【SR/P】等→パラレル、【SP】→SP、空欄＋通常レア→通常）と公式カードの一致で確定します
  （コミパラ・ドン!!・※注記付き fname は保留）。3ソースとも店舗名は既存の `market-data.js` 店舗メタ
  （`カードラッシュ` / `BIGWEB`・region 未確認・`mail_in`）に揃えています。
- **③④ `job_x_patrol.py`**：X投稿を取得し、テキスト投稿は「カード名・型番・価格」を抽出してDB突合。
  画像投稿はmacOS標準の `swift` + `Vision.framework`（`ocr_vision.swift`）で日本語OCRし、
  カード名/型番＋価格が確実に特定できたものだけ反映（低信頼・曖昧なものはスキップして記録）。
  X投稿は追記・更新型マージ（同じ商品×店舗×条件は新しい投稿で置き換え、古い投稿では上書きしない）。
  Xの取得手段が使えない環境では何も書き換えずに安全終了します（①②には影響しません）。
- **⑤ `job_lottery.py`**：抽選まとめページ（`chusen-master.com/lotteries.html`、`tcg-chusen.com/pokeka/online/`、`tcg-chusen.com/onepiece/online/`）から受付中・開始前の抽選を取得し、
  公式URL・客観事実だけを抽出して重複排除。`common_sync.state_lock` のロック内で `git pull --rebase origin main` → `card-market/reservation-feed.js` 更新 → `git commit` → `git push origin main`。
  まとめサイトのURL・サイト名・要約文が1件でも混入すれば書き込みを中止します。取得元が全部失敗したときも本番は書き換えません。

### X投稿の取得方法（handleごとに順にフォールバック）

1. `xsearch` コマンドが使える環境では `from:<handle>` 検索で取得（画像URLは fxtwitter API から原寸取得）
2. 環境変数 `X_BEARER_TOKEN` があれば X API v2
3. ログイン・APIキー不要の無料公開ミラーを順に試す（標準ライブラリのみ・追加インストール不要）
   - `teapawt.org` RSS（最優先・軽量で応答が速い。最新20件）
   - `xcopy.uk` RSS / `nitter.netbub.com` RSS（深い履歴。botブロック・429・古いだけのキャッシュは次へ）
   - `nitter.mizuki.st` RSS / `teapawt.org` HTML（最後のミラー）
   - RSS/HTMLの画像URLは `?name=orig`（原寸）に正規化してOCRへ渡します
4. どれも取れない場合の最後の保険として公開 syndication エンドポイント

> 空レスポンス（HTTP 200・0バイト）やボットブロックのHTMLは「0件の成功」とみなさず、次のミラーへ自動で回ります。
> ミラーが全滅したhandleだけ `fetch` 失敗として記録され、全件取得不可のときは従来どおり安全終了（本番ファイルは書き換えません）。
> `xsearch` も `X_BEARER_TOKEN` も無いMacBookでも、③④のX巡回はこの無料ミラー経由で動きます。
> 実際にどの経路で取れたかは `last_x_osu.json` / `last_x_aichi.json` の `routes`（例: `mirror:teapawt.org:rss`）と `fetch.<handle>.method` で確認できます。

## ファイル一覧

```
mac-patrol/
  common_sync.py        共通コア（マスター読込・突合・検証・flock・git同期）
  amtaf.py              AMTAF取得・解析・突合の共通部品
  extra_stores.py       ラントゥ / おたちゅう秋葉原5号店 / 買取ルデヤ / カードラッシュ / BIGWEB / UA4ソース（フルアヘッド・ローリエ本舗・トレカライン・PRICE BASE）の取得・解析・突合
  job_web_box.py        ① BOX・PSA（公式Web）
  job_web_single.py     ② シングル（公式Web）
  job_lottery.py        ⑤ 抽選・予約情報（公式URLのみ）
  job_sale.py           ⑥ 販売価格（晴れる屋2通販・トレカキャンプ通販 状態A在庫）
  test_sale_guard.py    ⑥ 縮小ガードのユニットテスト（ネットワーク不要）
  job_x_patrol.py       ③④ X（テキスト＋OCR）
  ocr_vision.swift      macOS Vision OCRヘルパー
  x_targets.json        ③ 大須・名駅などのXアカウント
  x_targets_aichi.json  ④ 大須以外の愛知県内Xアカウント
  setup_mac.sh          1行セットアップ（Mac用）
  run_job.sh            共通ランナー（cm-patrol の実体）
  test_x_match.py       Xテキスト抽出＋DB突合ユニットテスト
  README.md             このファイル
```

インストール後の実体：

- リポジトリ：`~/card-market-patrol/repo`
- 仮想環境：`~/card-market-patrol/.venv`
- 状態・キャッシュ：`~/card-market-patrol/state/`（`last_*.json`, `amtaf_cache.json`, `amtaf_pages/`, `x_img/`, `x_ocr/`）
- ログ：`~/card-market-patrol/logs/`
- launchd：`~/Library/LaunchAgents/com.cardmarket.patrol.{box,single,x.osu,x.aichi,lottery,sale}.plist`

## 止め方・入れ直し方

```bash
# 自動実行を止める
launchctl bootout gui/$(id -u) ~/Library/LaunchAgents/com.cardmarket.patrol.box.plist
launchctl bootout gui/$(id -u) ~/Library/LaunchAgents/com.cardmarket.patrol.single.plist
launchctl bootout gui/$(id -u) ~/Library/LaunchAgents/com.cardmarket.patrol.x.osu.plist
launchctl bootout gui/$(id -u) ~/Library/LaunchAgents/com.cardmarket.patrol.x.aichi.plist
launchctl bootout gui/$(id -u) ~/Library/LaunchAgents/com.cardmarket.patrol.lottery.plist
```

もう一度1行セットアップを実行すれば、最新版に更新して登録し直せます。

## 検証（開発・確認用）

```bash
python3 test_x_match.py        # 188項目のユニットテスト（ネットワーク不要・XミラーRSS/HTMLパーサーとフォールバックを含む）
python3 test_sale_guard.py     # ⑥ 縮小ガード（縮小・販売元欠落の中断と通常公開）13項目
python3 test_lottery_history.py # ⑤ 購入履歴必要判定のユニットテスト
python3 common_sync.py info    # マスター読込件数
python3 job_web_box.py --dry-run
python3 job_web_single.py --dry-run
python3 job_lottery.py --dry-run
```
