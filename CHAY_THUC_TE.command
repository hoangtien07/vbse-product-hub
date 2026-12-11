#!/bin/bash
cd "$(dirname "$0")/backend" || exit 1
command -v node >/dev/null 2>&1 || { echo "Chưa cài Node.js. Tải bản LTS mới nhất tại https://nodejs.org rồi chạy lại."; read -p "Nhấn Enter để đóng"; exit 1; }
node --disable-warning=ExperimentalWarning scripts/run.js local
