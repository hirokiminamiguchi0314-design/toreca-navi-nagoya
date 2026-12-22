#!/bin/bash
# CARD MARKET Mac patrol — ワンライン導入スクリプト（macOS用）
#
# ターミナルにこの1行を貼り付けて Enter するだけで導入できます:
#   curl -fsSL https://raw.githubusercontent.com/hirokiminamiguchi0314-design/toreca-navi-nagoya/main/mac-patrol/setup_mac.sh | bash
#
# 行うこと:
#   1) 必要な道具（git / python3）の確認
#   2) リポジトリを ~/card-market-patrol/repo に clone（2回目以降は最新化）
#   3) GitHubへの書き込み認証（gh auth / macOSキーチェーン）を確認。未認証なら日本語で案内
#   4) Python仮想環境 ~/card-market-patrol/.venv を作成（追加ライブラリ不要・標準ライブラリのみ）
#   5) ~/bin/cm-patrol ショートカットを作成
#   6) launchd に6本の自動実行を登録
#        ① com.cardmarket.patrol.box         10:00, 12:00, 13:05, 14:05, 15:00, 16:00, 18:00, 21:45
#        ② com.cardmarket.patrol.single      10:05, 12:05, 15:05, 18:05
#        ③ com.cardmarket.patrol.x.osu       12:15, 14:15, 16:15, 19:15   （大須・名駅など）
#        ④ com.cardmarket.patrol.x.aichi     12:35, 14:35, 16:35, 19:35   （大須以外の愛知県内）
#        ⑤ com.cardmarket.patrol.lottery     07:30, 12:30, 18:30, 22:00   （抽選・予約情報）
#        ⑥ com.cardmarket.patrol.sale        07:50, 13:50, 19:50         （販売価格：晴れる屋2通販・トレカキャンプ通販 状態A）
#   7) 動作テスト（Xテキスト抽出＋DB突合ユニットテスト）を実行
set -euo pipefail

REPO_URL="https://github.com/hirokiminamiguchi0314-design/toreca-navi-nagoya.git"
APP_HOME="${CM_PATROL_HOME:-$HOME/card-market-patrol}"
REPO_DIR="${CM_PATROL_REPO:-$APP_HOME/repo}"
STATE="$APP_HOME/state"
LOGS="$APP_HOME/logs"
VENV="$APP_HOME/.venv"
LAUNCH_AGENTS="$HOME/Library/LaunchAgents"
BIN_DIR="$HOME/bin"
FORCE="${CM_PATROL_FORCE:-0}"
SKIP_AUTH="${CM_PATROL_SKIP_AUTH:-0}"

say()  { printf '\n\033[1;35m%s\033[0m\n' "$*"; }
info() { printf '  %s\n' "$*"; }
die()  { printf '\n\033[1;31m%s\033[0m\n' "$*" >&2; exit 1; }

say "CARD MARKET Mac patrol セットアップ開始"

# ---------------------------------------------------------------- 1) OS・道具の確認
OS="$(uname -s)"
if [ "$OS" != "Darwin" ] && [ "$FORCE" != "1" ]; then
  die "このセットアップは macOS 用です (いまのOS: ${OS})。MacBookのターミナルで実行してください。"
fi

if ! xcode-select -p >/dev/null 2>&1 && [ "$FORCE" != "1" ]; then
  echo "Macの開発ツール（git を含む）がまだ入っていません。"
  echo "これから『xcode-select --install』を実行します。画面の案内に従ってインストールし、"
  echo "終わったら、もう一度このコマンドを貼り付けてください。"
  xcode-select --install || true
  exit 1
fi

command -v git >/dev/null 2>&1 || die "git が見つかりません。Xcodeのコマンドラインツールを入れてください（xcode-select --install）。"
command -v python3 >/dev/null 2>&1 || die "python3 が見つかりません。Xcodeのコマンドラインツールを入れてください（xcode-select --install）。"
PYV="$(python3 -c 'import sys;print("%d.%d"%sys.version_info[:2])')"
python3 - <<'PYEOF' || die "Python 3.9 以上が必要です (いまのバージョン: ${PYV})。"
import sys
sys.exit(0 if sys.version_info >= (3, 9) else 1)
PYEOF
info "git: $(git --version)"
info "python3: $PYV"

# ---------------------------------------------------------------- 2) リポジトリ取得・最新化
say "リポジトリを準備しています (${REPO_DIR})"
mkdir -p "$APP_HOME" "$STATE" "$LOGS"
if [ ! -d "$REPO_DIR/.git" ]; then
  info "初回クローン中です（数十秒かかることがあります）..."
  git clone "$REPO_URL" "$REPO_DIR"
else
  info "既存のクローンを最新化します..."
  git -C "$REPO_DIR" fetch origin main
  git -C "$REPO_DIR" checkout main
  git -C "$REPO_DIR" pull --ff-only origin main || info "pull をスキップしました（後で自動巡回時に最新化されます）"
fi
chmod +x "$REPO_DIR/mac-patrol/run_job.sh" "$REPO_DIR/mac-patrol/setup_mac.sh" 2>/dev/null || true

# コミット作者（未設定のときだけ）
if [ -z "$(git -C "$REPO_DIR" config user.name || true)" ]; then
  git -C "$REPO_DIR" config user.name "${CM_GIT_NAME:-CARD MARKET Mac Patrol}"
fi
if [ -z "$(git -C "$REPO_DIR" config user.email || true)" ]; then
  git -C "$REPO_DIR" config user.email "${CM_GIT_EMAIL:-hirokiminamiguchi0314-design@users.noreply.github.com}"
fi

# ---------------------------------------------------------------- 3) GitHub書き込み認証
say "GitHubへの書き込み認証を確認しています"
AUTH_OK=0
AUTH_VIA=""
if command -v gh >/dev/null 2>&1 && gh auth status --hostname github.com >/dev/null 2>&1; then
  AUTH_OK=1; AUTH_VIA="gh"
elif GIT_TERMINAL_PROMPT=0 git credential fill 2>/dev/null <<'CRED' | grep -q '^password='
protocol=https
host=github.com

CRED
then
  AUTH_OK=1; AUTH_VIA="keychain-or-helper"
fi

if [ "$AUTH_OK" != "1" ] && [ "$SKIP_AUTH" != "1" ]; then
  if command -v gh >/dev/null 2>&1; then
    echo "GitHub CLI（gh）でブラウザ認証を行います。"
    echo "表示される8桁のコードを、開いたブラウザ画面に入力してください。"
    gh auth login --hostname github.com --git-protocol https --web </dev/tty || die "gh の認証が完了しませんでした。もう一度 setup コマンドを実行してください。"
    gh auth setup-git >/dev/null 2>&1 || true
    AUTH_OK=1; AUTH_VIA="gh"
  else
    cat <<'GUIDE'
  GitHubへの書き込み認証がまだありません。次のどちらかを行ってから、
  このセットアップコマンドをもう一度貼り付けてください。

  ■ かんたん（おすすめ）: GitHub CLI を使う
     1. ターミナルで次を実行（Homebrewが入っている場合）
          brew install gh
        （Homebrewが無ければ https://cli.github.com/ からmacOS版をインストール）
     2. 続けて次を実行し、ブラウザの案内に従ってログイン
          gh auth login --hostname github.com --git-protocol https --web
     3. もう一度、setup コマンドを貼り付ける

  ■ 別の方法: アクセストークンを使う
     1. GitHub の Settings → Developer settings → Personal access tokens で
        このリポジトリの「Contents: Read and write」権限のトークンを作る
     2. ターミナルで次を実行し、ユーザー名に hirokiminamiguchi0314-design、
        パスワード欄に作ったトークンを入力（macOSキーチェーンに保存されます）
          git -C ~/card-market-patrol/repo push origin main
     3. もう一度、setup コマンドを貼り付ける
GUIDE
    exit 1
  fi
  if [ "$AUTH_VIA" = "gh" ]; then gh auth setup-git >/dev/null 2>&1 || true; fi
fi

if [ "$AUTH_OK" = "1" ]; then
  if GIT_TERMINAL_PROMPT=0 git -C "$REPO_DIR" push --dry-run origin main >/dev/null 2>&1; then
    info "認証OK (${AUTH_VIA}) — 自動コミット＆pushできます"
  else
    echo "  認証情報は見つかりましたが、push の確認に失敗しました。"
    echo "  ネットワーク接続とGitHub権限（Contents: Read and write）を確認し、setup を再実行してください。"
    [ "$SKIP_AUTH" = "1" ] || exit 1
  fi
else
  info "認証チェックをスキップしました（CM_PATROL_SKIP_AUTH=1）"
fi

# ---------------------------------------------------------------- 4) Python venv
say "Python仮想環境を作成しています (${VENV})"
if [ ! -x "$VENV/bin/python3" ]; then
  python3 -m venv "$VENV" || die "venv の作成に失敗しました。python3 -m venv が使えるか確認してください。"
fi
"$VENV/bin/python3" - <<'PYEOF' || die "標準ライブラリの確認に失敗しました。"
import fcntl, gzip, json, ssl, urllib.request, subprocess, concurrent.futures
print("  標準ライブラリOK（追加パッケージのインストールは不要です）")
PYEOF
"$VENV/bin/python3" -m pip install --quiet --upgrade pip >/dev/null 2>&1 || true

# ---------------------------------------------------------------- 5) ショートカット ~/bin/cm-patrol
say "ショートカットを作成しています (${BIN_DIR}/cm-patrol)"
mkdir -p "$BIN_DIR"
cat > "$BIN_DIR/cm-patrol" <<EOF
#!/bin/bash
exec "$REPO_DIR/mac-patrol/run_job.sh" "\$@"
EOF
chmod +x "$BIN_DIR/cm-patrol"
for rc in "$HOME/.zshrc" "$HOME/.bash_profile"; do
  if [ ! -f "$rc" ] && [ "$rc" = "$HOME/.bash_profile" ]; then continue; fi
  touch "$rc"
  if ! grep -q 'card-market-patrol PATH' "$rc" 2>/dev/null; then
    printf '\n# card-market-patrol PATH\nexport PATH="$HOME/bin:$PATH"\n' >> "$rc"
    info "$rc に PATH を追加しました"
  fi
done

# ---------------------------------------------------------------- 6) launchd 登録
say "自動実行（launchd）を登録しています"

write_plist() {
  local label="$1" key="$2" times="$3"
  local plist="$LAUNCH_AGENTS/$label.plist"
  {
    cat <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$label</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/bash</string>
    <string>$REPO_DIR/mac-patrol/run_job.sh</string>
    <string>$key</string>
  </array>
  <key>WorkingDirectory</key><string>$REPO_DIR/mac-patrol</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key><string>$HOME/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
    <key>HOME</key><string>$HOME</string>
    <key>LANG</key><string>ja_JP.UTF-8</string>
    <key>CM_PATROL_HOME</key><string>$APP_HOME</string>
  </dict>
  <key>StartCalendarInterval</key>
  <array>
PLIST
    for t in $times; do
      local h="${t%%:*}" m="${t##*:}"
      printf '    <dict><key>Hour</key><integer>%d</integer><key>Minute</key><integer>%d</integer></dict>\n' "$((10#$h))" "$((10#$m))"
    done
    cat <<PLIST
  </array>
  <key>StandardOutPath</key><string>$LOGS/launchd_$key.log</string>
  <key>StandardErrorPath</key><string>$LOGS/launchd_$key.log</string>
  <key>RunAtLoad</key><false/>
</dict>
</plist>
PLIST
  } > "$plist"
  echo "$plist"
}

mkdir -p "$LAUNCH_AGENTS"
PLIST_LIST=()
PLIST_LIST+=("$(write_plist com.cardmarket.patrol.box        box       '10:00 12:00 13:05 14:05 15:00 16:00 18:00 21:45')")
PLIST_LIST+=("$(write_plist com.cardmarket.patrol.single     single    '10:05 12:05 15:05 18:05')")
PLIST_LIST+=("$(write_plist com.cardmarket.patrol.x.osu      x         '12:15 14:15 16:15 19:15')")
PLIST_LIST+=("$(write_plist com.cardmarket.patrol.x.aichi   aichi     '12:35 14:35 16:35 19:35')")
PLIST_LIST+=("$(write_plist com.cardmarket.patrol.lottery  lottery   '07:30 12:30 18:30 22:00')")
PLIST_LIST+=("$(write_plist com.cardmarket.patrol.sale     sale      '07:50 13:50 19:50')")

if command -v launchctl >/dev/null 2>&1 && [ "$OS" = "Darwin" ]; then
  UID_NUM="$(id -u)"
  for plist in "${PLIST_LIST[@]}"; do
    label="$(basename "$plist" .plist)"
    launchctl bootout "gui/$UID_NUM/$label" >/dev/null 2>&1 || true
    launchctl bootstrap "gui/$UID_NUM" "$plist" || die "launchd 登録に失敗しました: $plist"
    launchctl enable "gui/$UID_NUM/$label" >/dev/null 2>&1 || true
    info "登録: $label"
  done
else
  info "launchctl が無い環境のため、plist生成のみ行いました (${LAUNCH_AGENTS})"
fi

# ---------------------------------------------------------------- 7) テスト実行
say "動作テスト（Xテキスト抽出＋DB突合ユニットテスト）"
CM_PATROL_HOME="$APP_HOME" "$REPO_DIR/mac-patrol/run_job.sh" test || die "ユニットテストに失敗しました。上のメッセージを確認してください。"

cat <<SUMMARY

========================================================================
 CARD MARKET Mac patrol セットアップ完了！
========================================================================
 手動実行（ターミナルを開き直すか、 source ~/.zshrc のあと）:
   cm-patrol box --dry-run      ① BOX・PSA の取得テスト（本番は書き換えない）
   cm-patrol box                ① BOX・PSA を取得して本番へ反映（git pushまで）
   cm-patrol single             ② シングル（晴れる屋2/AMTAF/シンソク）
   cm-patrol x                  ③ 大須・名駅などのX投稿（テキスト＋OCR）
   cm-patrol aichi              ④ 大須以外の愛知県内X投稿（テキスト＋OCR）
   cm-patrol lottery            ⑤ 抽選・予約情報（公式URLのみ・受付中/開始前を締切順）
   cm-patrol sale               ⑥ 販売価格（晴れる屋2通販・トレカキャンプ通販の状態A在庫）
   cm-patrol all                ①〜⑥を順番に実行
   cm-patrol status             最後の実行結果・launchd登録状況
   cm-patrol logs 50            ログ表示

 自動実行スケジュール（日本時間・Macがスリープ中は起きてから実行）:
   ① BOX・PSA   10:00 / 12:00 / 13:05 / 14:05 / 15:00 / 16:00 / 18:00 / 21:45
   ② シングル   10:05 / 12:05 / 15:05 / 18:05
   ③ 大須X      12:15 / 14:15 / 16:15 / 19:15
   ④ 愛知X      12:35 / 14:35 / 16:35 / 19:35
   ⑤ 抽選・予約 07:30 / 12:30 / 18:30 / 22:00
   ⑥ 販売価格   07:50 / 13:50 / 19:50

 メモ:
   ・Wi-Fiにつながっていて、フタを閉じていてもスリープしない設定（電源接続＋設定）だと安定します。
   ・X（Twitter）の投稿取得は、環境により制限されることがあります。取得できないときは
     ①②の公式Web巡回だけが動き、本番ファイルは書き換えません（安全に終了）。
   ・画像OCRはmacOS標準のVisionフレームワークを使います（追加インストール不要・初回のみ準備に数十秒）。
   ・ログ: $LOGS/
========================================================================
SUMMARY
