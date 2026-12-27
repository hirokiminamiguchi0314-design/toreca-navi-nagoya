# ⚡ CARD MARKET 応募1タップ自動入力パック（MacBook用）

抽選・応募フォームに、自分の情報をワンタップで自動入力するためのセットです。

- **Chrome拡張（`chrome-extension/`）** … 開いている応募フォームに「⚡ このページに自動入力」。
  入力内容はこのChromeの中（`chrome.storage.local`）だけに保存し、**外部送信ゼロ**。**送信ボタンは絶対に押しません。**
- **Playwright 土台（`auto_entry.py`）** … 応募フォームに自動入力し、**既定は送信手前で止めて**
  `screenshots/` にスクリーンショットを保存します（`--submit` を明示した時だけ送信。ただしドラスタ通販・LivePocketは `--submit` も不可）。

## 対応サイト（4アダプター）

| アダプター | 対象ホスト | 自動入力する項目 | 自動化しないこと |
|---|---|---|---|
| `google_form` | `docs.google.com/forms/...` | 氏名・フリガナ・郵便番号・住所・電話・メール・X | 送信（`--submit` 明示時以外） |
| `dorasuta`（ドラスタ通販） | `dorasuta.membercard.jp` | 氏名・フリガナ・連絡先・郵便番号・住所（都道府県/市区町村/番地/建物の分割欄）・同意/確認チェック補助・選択中の商品名の案内 | **ログイン・Cloudflare認証・最終送信ボタン**（本人操作） |
| `livepocket`（LivePocket） | `t.livepocket.jp` / `livepocket.jp` | 氏名・フリガナ・連絡先・郵便番号・住所・生年月日（プロフィールにあれば）・**ふるいち会員番号（memberNo）・プレイヤーID（playerId）**（どちらも任意・入力がある時だけ）・同意チェック補助・選択項目（枚数/日程など）の案内 | **ログイン・決済・最終申込ボタン**（本人操作） |
| `generic_form`（汎用フォーム） | その他 | `autocomplete` / `label` / `name` / `placeholder` から判定できる範囲 | 送信（`--submit` 明示時以外） |

- ポップアップには「対応サイト：Googleフォーム／ドラスタ通販／LivePocket／汎用フォーム」の一覧が小さく出て、**いま開いているタブ**がどれかが強調表示されます。
- 同意・確認チェックは「同意」「規約」「確認しました」等の欄だけを入れます。**メルマガ・配信希望などの任意オプトインは絶対に触りません。**
- ドラスタ通販・LivePocket で **ログイン画面やCloudflare認証を検知したら、入力せずに止まって**案内を出します（突破は自動化しません）。

---

## 超シンプル導入（コピペだけ・3ステップ）

**① 最新を取得**（ターミナルに1行コピペして Enter）

```bash
git -C ~/card-market-patrol/repo pull --rebase origin main
```

**② Chrome で拡張機能を読み込む**

1. Chrome のアドレスバーに `chrome://extensions/` と入力して Enter
2. 右上の「**デベロッパーモード**」をON
3. 「**パッケージ化されていない拡張機能を読み込む**」を押し、次のフォルダを選ぶ
   `~/card-market-patrol/repo/mac-patrol/auto-entry/chrome-extension`

**③ ポップアップに情報を1回保存**

右上のパズルピース →「⚡ CARD MARKET 応募フォーム自動入力」を開く → 姓・名・セイ・メイ・郵便番号・電話番号・住所・メールアドレスを入れて「**保存**」。
ふるいちの抽選用に「**ふるいち会員番号（任意）**」「**プレイヤーID（任意）**」も入れておけば、LivePocketの応募フォームで該当欄にだけ自動入力されます（空欄なら何もしません）。

> 保存先はこの Chrome の中だけ（`chrome.storage.local`）。GitHub や外部には送信されません。

---

## 使い方（Chrome拡張）

1. 応募フォーム（Googleフォーム・ドラスタ通販・LivePocket・店舗の応募ページなど）を開く
2. 右上の拡張アイコン（⚡）を押す → ポップアップの「このタブ：〜」で対応サイトを確認し →「**⚡ このページに自動入力**」
3. 「✅ ○項目を入力しました／🔍 このページに見つからなかった欄」が表示される
4. 同意・確認チェック、選択中の商品名（ドラスタ通販）や選択項目（LivePocket）も一緒に表示されるので確認する
5. 内容を確認して、**自分で**送信ボタンを押す（拡張は送信しません）

- 権限は `activeTab`・`scripting`・`storage` だけ。**アイコンを押したタブにだけ**入力します（常時のページ閲覧権限なし）。
- すでに入力済みの欄は上書きしません。
- 対応：Googleフォーム（質問見出し・aria-labelledby から判定）、ドラスタ通販、LivePocket、汎用HTMLフォーム（`autocomplete` / `label` / `name` / `placeholder` から判定）。
- 生年月日は任意項目です。ポップアップの「生年月日（任意）」に入れた場合だけ、生年月日欄に自動入力されます。
- ふるいち会員番号・プレイヤーIDも任意項目です。ポップアップの「ふるいち会員番号（任意）」「プレイヤーID（任意）」に値を入れた時だけ、次の欄へ自動入力されます（電話番号・郵便番号・ログインID・パスワードには絶対に誤爆しません）。
  - 会員番号（`memberNo`）：ラベル・placeholder・name・id・aria-label に `会員番号` / `メンバー番号` / `メンバーズ番号` / `メンバーID` / `ふるいち…番号` / `furuichi` / `member_no` 等
  - プレイヤーID（`playerId`）：`プレイヤーID` / `プレーヤーID` / `プレイヤーズID` / `トレーナーID` / `player_id` / `playerid` / `player id` 等

---

## Playwright で使う場合（任意・上級）

```bash
cd ~/card-market-patrol/repo/mac-patrol/auto-entry
cp local_profile.example.json local_profile.json   # 中身を自分の情報に書き換える（.gitignore 済み）
pip3 install playwright && python3 -m playwright install chromium
python3 auto_entry.py --url "https://docs.google.com/forms/d/e/…/viewform"
```

- **既定は `--dry-run`**：送信ボタンの手前で止め、`screenshots/entry_日時_ホスト.png` を保存します。
- 実際に送信する時だけ `--submit` を明示（`--dry-run` と同時指定はエラー）。
- アダプターはURLから自動判定（`docs.google.com/forms` → `google_form`、`dorasuta.membercard.jp` → `dorasuta`、`livepocket.jp` / `t.livepocket.jp` → `livepocket`、その他 → `generic_form`）。`--adapter` で明示も可。
- **ドラスタ通販・LivePocket では `--submit` を指定しても送信しません**（ログイン・Cloudflare認証・決済・最終送信は本人操作。エラーで止まります）。
- LivePocket アダプターは、`local_profile.json` に `memberNo`（ふるいち会員番号）・`playerId`（プレイヤーID）があれば、ふるいちの抽選フォーム（会員番号のみ／会員番号＋プレイヤーID）の該当欄にも自動入力します（空なら何もしません）。
- ログイン画面（パスワード欄）やCloudflareチャレンジを検知した場合は、入力せずに止めてスクリーンショットだけ保存します（突破はしません）。
- `--headed` でブラウザ画面を表示、`--help` で全オプション表示。

```bash
python3 auto_entry.py --help
python3 auto_entry.py --url "https://dorasuta.membercard.jp/lottery-entry?ekey=..."   # ドラスタ通販（既定 dry-run）
python3 auto_entry.py --url "https://t.livepocket.jp/e/..."                          # LivePocket（既定 dry-run・会員番号/プレイヤーIDも自動入力）
python3 -m unittest test_auto_entry.py -v   # テスト（40件）
```

---

## ファイル一覧

| パス | 内容 |
|---|---|
| `chrome-extension/manifest.json` | Manifest V3・権限は `activeTab` / `scripting` / `storage` のみ |
| `chrome-extension/popup.html` / `popup.js` / `popup.css` | プロフィール入力・保存（`chrome.storage.local` のみ・ふるいち会員番号/プレイヤーIDの任意欄を含む）・対応サイト表示（現在のタブを強調）・「⚡ このページに自動入力」 |
| `chrome-extension/content-fill.js` | 汎用フォーマッター＋サイト別アダプター（Googleフォーム／ドラスタ通販／LivePocket／汎用）。native setter＋input/change/blur、同意チェック補助、**送信しない** |
| `chrome-extension/icons/` | 16 / 48 / 128 px アイコン |
| `auto_entry.py` | Playwright 自動応募スクリプト土台（既定 `--dry-run`、サイト別アダプター、ログイン/Cloudflare検知で停止） |
| `test_auto_entry.py` | ユニットテスト（モックHTML・サイト別アダプター・プロフィール読込・dry-runガード・送信禁止ガード） |
| `local_profile.example.json` | ダミー値だけの見本（`local_profile.json` は `.gitignore` 済み） |
| `README.md` | このファイル |

## 安全ルール

- 個人情報は `local_profile.json`（GitHub へコミットしない）と、Chrome の `chrome.storage.local`（端末内のみ）にだけ保存します。
- **自動送信・自動応募・自動購入はしません。** Playwright は既定 `--dry-run`、Chrome拡張は送信ボタンを押しません。
- **ドラスタ通販・LivePocket のログイン・Cloudflare認証・決済・最終送信（申込）ボタンは絶対に自動化しません（本人操作前提）。** Playwright でも `--submit` は拒否されます。
- 同意・確認チェックは「同意」「規約」「確認しました」等の欄だけ。メルマガ・配信希望などの任意オプトインは触りません。
- X（Twitter）の自動フォロー・自動リポスト・自動リプは作りません（凍結リスクのため）。
- スクリーンショット（`screenshots/`）には入力内容が写るので、GitHub へコミットしないでください（`.gitignore` 済み）。
