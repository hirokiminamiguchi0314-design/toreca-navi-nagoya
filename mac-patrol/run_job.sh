#!/bin/bash
# CARD MARKET Mac patrol — 共通ランナー
# 使い方:  ~/bin/cm-patrol box|single|x|aichi|lottery|all|status|test|logs [--dry-run など]
set -u

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
APP_HOME="${CM_PATROL_HOME:-$HOME/card-market-patrol}"
STATE="$APP_HOME/state"
LOGS="$APP_HOME/logs"
mkdir -p "$STATE" "$LOGS"

if [ -x "$APP_HOME/.venv/bin/python3" ]; then
  PY="$APP_HOME/.venv/bin/python3"
elif command -v python3 >/dev/null 2>&1; then
  PY="$(command -v python3)"
else
  echo "python3 が見つかりません。setup_mac.sh を先に実行してください。" >&2
  exit 1
fi

cmd="${1:-help}"
if [ $# -gt 0 ]; then shift; fi

# ログが大きくなりすぎないよう、2MBを超えたら末尾1MBに切る
trim_log() {
  local f="$1"
  if [ -f "$f" ]; then
    local sz
    sz=$(wc -c < "$f" | tr -d ' ')
    if [ "$sz" -gt 2097152 ]; then
      tail -c 1048576 "$f" > "$f.tmp" && mv "$f.tmp" "$f"
    fi
  fi
}

run_py() {
  local name="$1"; shift
  local log="$LOGS/$name.log"
  (
    cd "$SCRIPT_DIR" || exit 1
    echo "=== $(date '+%Y-%m-%d %H:%M:%S %Z') cm-patrol $name ==="
    "$PY" "$@" --repo "$REPO_DIR" --state "$STATE"
  ) 2>&1 | tee -a "$log"
  local rc=${PIPESTATUS[0]}
  trim_log "$log"
  return "$rc"
}

case "$cmd" in
  box)
    run_py box job_web_box.py "$@"
    ;;
  single)
    run_py single job_web_single.py "$@"
    ;;
  x|osu)
    run_py x_osu job_x_patrol.py --targets x_targets.json "$@"
    ;;
  aichi)
    run_py x_aichi job_x_patrol.py --targets x_targets_aichi.json "$@"
    ;;
  lottery)
    run_py lottery job_lottery.py "$@"
    ;;
  sale)
    run_py sale job_sale.py "$@"
    ;;
  all)
    run_py box job_web_box.py "$@"
    run_py single job_web_single.py "$@"
    run_py x_osu job_x_patrol.py --targets x_targets.json "$@"
    run_py x_aichi job_x_patrol.py --targets x_targets_aichi.json "$@"
    run_py lottery job_lottery.py "$@"
    run_py sale job_sale.py "$@"
    ;;
  test)
    ( cd "$SCRIPT_DIR" && "$PY" test_x_match.py && "$PY" common_sync.py info --repo "$REPO_DIR" )
    ;;
  status)
    echo "== CARD MARKET Mac patrol 状態 =="
    echo "APP_HOME: $APP_HOME"
    echo "REPO:     $REPO_DIR"
    echo "Python:   $PY ($("$PY" --version 2>&1))"
    echo
    echo "-- 最後の実行結果 --"
    "$PY" - "$STATE" <<'PYEOF'
import json, sys, pathlib
state = pathlib.Path(sys.argv[1])
for name in ["last_box.json", "last_single.json", "last_x_osu.json", "last_x_aichi.json", "last_lottery.json", "last_sale.json"]:
    p = state / name
    if not p.exists():
        print(f"{name}: まだ実行なし")
        continue
    try:
        d = json.loads(p.read_text(encoding="utf-8"))
    except Exception as e:
        print(f"{name}: 読み取り失敗 {e}")
        continue
    extra = ""
    if "sources" in d:
        extra = " sources=" + ",".join(f"{k}:{'ok' if v.get('ok') else 'NG'}" for k, v in d["sources"].items() if not v.get("skipped"))
    if d.get("skipped"):
        extra += " skipped=" + str(d.get("skipped"))
    if d.get("error"):
        extra += " error=" + str(d.get("error"))[:120]
    print(f"{name}: ok={d.get('ok')} at={d.get('at')} rows={d.get('rows')}{extra}")
PYEOF
    echo
    echo "-- launchd 登録状況 --"
    if command -v launchctl >/dev/null 2>&1; then
      launchctl list 2>/dev/null | grep -E "com\.cardmarket\.patrol" || echo "  (登録が見つかりません)"
    else
      echo "  (この環境には launchctl がありません)"
    fi
    ;;
  logs)
    n="${1:-40}"
    for f in "$LOGS"/*.log; do
      [ -f "$f" ] || continue
      echo "===== $f (tail $n) ====="
      tail -n "$n" "$f"
    done
    ;;
  *)
    cat <<'USAGE'
CARD MARKET Mac patrol — 使い方
  cm-patrol box            ① BOX・PSA（公式Web：EXPO/トレカバンク/AMTAF BOX/海峡通信/ホムラ/シンソク）
  cm-patrol single         ② シングル（公式Web：晴れる屋2/AMTAF/シンソク/遊々亭）
  cm-patrol x              ③ 大須組X投稿（テキスト＋OCR）
  cm-patrol aichi          ④ 大須以外の愛知X投稿（テキスト＋OCR）
  cm-patrol lottery        ⑤ 抽選・予約情報（公式URLのみ・受付中/開始前を締切順）
  cm-patrol sale           ⑥ 販売価格（晴れる屋2通販・トレカキャンプ通販の状態A在庫）
  cm-patrol all            ①〜⑥を順番に実行
  cm-patrol status         最後の実行結果とlaunchd登録状況
  cm-patrol logs [行数]     ログ表示
  cm-patrol test           ユニットテストとマスター確認
  どのコマンドにも --dry-run を付けると本番を書き換えずテストできます（例: cm-patrol box --dry-run）
USAGE
    ;;
esac
