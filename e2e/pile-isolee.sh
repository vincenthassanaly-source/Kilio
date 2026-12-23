#!/usr/bin/env bash
# Exécute une commande dans une pile de test ISOLÉE : espace réseau privé
# (unshare -n) où tournent un faux Supabase neuf (:54321) et l'app buildée
# (:3100). Plusieurs piles tournent en parallèle sans se gêner, et l'état du
# faux Supabase repart des fixtures à chaque appel.
# Prérequis : `next build` fait avec les variables du rig (voir run-instant-rig.sh).
# Usage : e2e/pile-isolee.sh <commande…>   (ex. node …/ecrans.mjs officine --base http://localhost:3100)
set -euo pipefail
cd "$(dirname "$0")/.."
if [ "${PILE_ISOLEE_INTERNE:-}" != "1" ]; then
  # --pid/--fork : à la sortie, le noyau tue tout ce qui a été lancé (next-server forké compris).
  exec unshare -n -p -f --mount-proc --kill-child env PILE_ISOLEE_INTERNE=1 "$0" "$@"
fi
python3 - <<'PY'
import fcntl, socket, struct
s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
ifr = struct.pack("16sH14s", b"lo", 0, b"")
flags = struct.unpack("16sH14s", fcntl.ioctl(s, 0x8913, ifr))[1]
fcntl.ioctl(s, 0x8914, struct.pack("16sH14s", b"lo", flags | 1, b""))
PY
export E2E_SUPABASE_URL=http://localhost:54321 SUPABASE_SERVICE_ROLE_KEY=e2e-dummy
export E2E_TMDB_URL=http://localhost:54321/tmdb TMDB_API_KEY=e2e-dummy
export EXPOSE_TESTING_API=1 E2E_VERROU_DESACTIVE=1 NEXT_TELEMETRY_DISABLED=1
# Sandbox cloud : le Chromium préinstallé n'a pas la révision attendue par le
# Playwright du dépôt ; on l'expose sous le chemin attendu (sans rien installer).
ATTENDU="$(node -e "const b=JSON.parse(require('fs').readFileSync('node_modules/playwright-core/browsers.json','utf8')).browsers.find(x=>x.name==='chromium-headless-shell');console.log(b.revision)" 2>/dev/null || true)"
if [ -n "$ATTENDU" ] && [ -x /opt/pw-browsers/chromium ] && [ ! -d "/opt/pw-browsers/chromium_headless_shell-$ATTENDU" ]; then
  SHIM=/tmp/pw-shim; mkdir -p "$SHIM/chromium_headless_shell-$ATTENDU/chrome-linux"
  ln -sf /opt/pw-browsers/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell "$SHIM/chromium_headless_shell-$ATTENDU/chrome-linux/headless_shell"
  touch "$SHIM/chromium_headless_shell-$ATTENDU/INSTALLATION_COMPLETE"
  export PLAYWRIGHT_BROWSERS_PATH="$SHIM"
fi
LOG="${TMPDIR:-/tmp}/pile-$$"; mkdir -p "$LOG"
node e2e/mock-supabase.mjs > "$LOG/mock.log" 2>&1 & MOCK=$!
npx next start --port 3100 > "$LOG/next.log" 2>&1 & NEXT=$!
# `|| true` sur chaque commande : `set -e` s'applique aussi dans le piège, et un `pkill` sans enfant à tuer faisait
# sortir la pile en code 1 même quand la commande lancée avait réussi (le `; true` final n'était jamais atteint).
trap 'kill $MOCK $NEXT 2>/dev/null || true; pkill -P $NEXT 2>/dev/null || true' EXIT
for _ in $(seq 1 150); do curl -sf -o /dev/null http://localhost:3100/plus && break; sleep 0.2; done
"$@"
