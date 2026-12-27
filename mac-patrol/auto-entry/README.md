# ⚡ CARD MARKET 応募1タップ自動入力パック（MacBook用）

抽選・応募フォームに、自分の情報をワンタップで自動入力するためのセットです。

- **Chrome拡張（`chrome-extension/`）** … 開いている応募フォームに「⚡ このページに自動入力」。
  入力内容はこのChromeの中（`chrome.storage.local`）だけに保存し、**外部送信ゼロ**。**送信ボタンは絶対に押しません。**
- **Playwright 土台（`auto_entry.py`）** … Googleフォーム／一般フォームに自動入力し、**既定は送信手前で止めて**
  `screenshots/` にスクリーンショットを保存します（`--submit` を明示した時だけ送信）。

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

> 保存先はこの Chrome の中だけ（`chrome.storage.local`）。GitHub や外部には送信されません。

---

## 使い方（Chrome拡張）

1. 応募フォーム（Googleフォーム・店舗の応募ページなど）を開く
2. 右上の拡張アイコン（⚡）を押す →「**⚡ このページに自動入力**」
3. 「✅ ○項目を入力しました／🔍 このページに見つからなかった欄」が表示される
4. 内容を確認して、**自分で**送信ボタンを押す（拡張は送信しません）

- 権限は `activeTab`・`scripting`・`storage` だけ。**アイコンを押したタブにだけ**入力します（常時のページ閲覧権限なし）。
- すでに入力済みの欄は上書きしません。
- 対応：Googleフォーム（質問見出し・aria-labelledby から判定）、一般HTMLフォーム（`autocomplete` / `label` / `name` / `placeholder` から判定）。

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
- アダプターはURLから自動判定（`docs.google.com/forms` → `google_form`、その他 → `generic_form`）。`--adapter` で明示も可。
- `--headed` でブラウザ画面を表示、`--help` で全オプション表示。

```bash
python3 auto_entry.py --help
python3 -m unittest test_auto_entry.py -v   # テスト（17件）
```

---

## ファイル一覧

| パス | 内容 |
|---|---|
| `chrome-extension/manifest.json` | Manifest V3・権限は `activeTab` / `scripting` / `storage` のみ |
| `chrome-extension/popup.html` / `popup.js` / `popup.css` | プロフィール入力・保存（`chrome.storage.local` のみ）・「⚡ このページに自動入力」 |
| `chrome-extension/content-fill.js` | 汎用フォーマッター（Googleフォーム／一般フォーム、native setter＋input/change/blur、**送信しない**） |
| `chrome-extension/icons/` | 16 / 48 / 128 px アイコン |
| `auto_entry.py` | Playwright 自動応募スクリプト土台（既定 `--dry-run`） |
| `test_auto_entry.py` | ユニットテスト（モックHTML・プロフィール読込・dry-runガード） |
| `local_profile.example.json` | ダミー値だけの見本（`local_profile.json` は `.gitignore` 済み） |
| `README.md` | このファイル |

## 安全ルール

- 個人情報は `local_profile.json`（GitHub へコミットしない）と、Chrome の `chrome.storage.local`（端末内のみ）にだけ保存します。
- **自動送信・自動応募・自動購入はしません。** Playwright は既定 `--dry-run`、Chrome拡張は送信ボタンを押しません。
- X（Twitter）の自動フォロー・自動リポスト・自動リプは作りません（凍結リスクのため）。
- スクリーンショット（`screenshots/`）には入力内容が写るので、GitHub へコミットしないでください（`.gitignore` 済み）。
