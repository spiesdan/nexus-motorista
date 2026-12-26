#!/bin/sh
set -eu
if [ -n "${MOTORISTA_API_BASE:-}" ]; then
    # URL pública da API (não é segredo): injetada no meta do index.html servido.
    escaped=$(printf '%s' "$MOTORISTA_API_BASE" | sed 's/[&|]/\\&/g')
    sed -i "s|<meta name=\"nexus-api-base\" content=\"\">|<meta name=\"nexus-api-base\" content=\"${escaped}\">|" /srv/motorista/index.html
fi
exec caddy run --config /etc/caddy/Caddyfile --adapter caddyfile
