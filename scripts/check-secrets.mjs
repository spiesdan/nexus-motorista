#!/usr/bin/env node
/**
 * Varredura de segredos no tree versionado e no bundle web (--dist).
 * Não imprime o valor encontrado, apenas arquivo:linha e o nome da regra.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const distOnly = process.argv.includes('--dist');
const root = process.cwd();

const RULES = [
    ['google-api-key', /AIza[0-9A-Za-z_-]{35}/],
    ['private-key', /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/],
    ['github-token', /(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}/],
    ['stripe-live', /sk_live_[0-9A-Za-z]{20,}/],
    ['supabase-service-role', /SUPABASE_SERVICE_ROLE_KEY\s*=\s*[^\s"'#]{20,}/],
    ['sentry-auth-token', /SENTRY_AUTH_TOKEN\s*=\s*[^\s"'#]{12,}/],
    ['fleetbase-secret', /FLEETBASE_(?:KEY|PLATFORM_TOKEN|PUSH_APP|WEB_KEY)\s*=\s*[^\s"'#]{6,}/],
];

const SKIP_DIRS = new Set(['.git', 'node_modules', 'coverage', '.yarn']);
const BINARY_EXT = /\.(?:png|jpe?g|gif|webp|svg|ico|ttf|otf|woff2?|zip|gz|pdf|map)$/i;

function walk(dir, out = []) {
    for (const entry of readdirSync(dir)) {
        if (SKIP_DIRS.has(entry)) continue;
        const p = join(dir, entry);
        const s = statSync(p);
        if (s.isDirectory()) walk(p, out);
        else if (!BINARY_EXT.test(p)) out.push(p);
    }
    return out;
}

const files = distOnly
    ? existsSync(join(root, 'dist'))
        ? walk(join(root, 'dist'))
        : []
    : execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' })
          .split('\0')
          .filter(Boolean)
          .map((f) => join(root, f))
          .filter((f) => existsSync(f));

const findings = [];
for (const file of files) {
    let text;
    try {
        text = readFileSync(file, 'utf8');
    } catch {
        continue;
    }
    for (const [rule, pattern] of RULES) {
        const match = text.match(pattern);
        if (match) {
            const line = text.slice(0, match.index ?? 0).split('\n').length;
            findings.push(`${file.replace(root + '/', '')}:${line} [${rule}]`);
        }
    }
}

if (findings.length) {
    console.error('Segredos potenciais encontrados:\n' + findings.join('\n'));
    process.exit(1);
}
console.log(`check-secrets: ok (${files.length} arquivos, ${RULES.length} regras${distOnly ? ', dist' : ''})`);
