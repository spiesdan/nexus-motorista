#!/bin/sh
# Container estático: o Caddyfile já é a configuração final; sem substituição de segredo.
set -eu
exec caddy run --config /etc/caddy/Caddyfile --adapter caddyfile
