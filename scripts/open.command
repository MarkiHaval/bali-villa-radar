#!/bin/zsh
cd "/Users/mak/Projects/bali-villa-radar" || exit 1
PORT=4173
if ! nc -z 127.0.0.1 "$PORT" >/dev/null 2>&1; then
  (nohup node src/serve.mjs >> logs/server.log 2>&1 &)
  sleep 1
fi
open "http://127.0.0.1:$PORT"
