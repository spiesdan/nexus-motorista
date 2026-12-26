#!/usr/bin/env node
/**
 * Gate de marca: Fleetbase/Navigator só aparecem em arquivos de atribuição.
 * Uso: node scripts/check-brand.mjs [--dist]
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const distOnly = process.argv.includes('--dist');
const ALLOW = new Set([
    'LICENSE.md',
    'NOTICE',
    'UPSTREAM.md',
    'MODIFICATIONS.md',
    'README.md',
    'THIRD_PARTY_NOTICES',
    'docs/licencas.md',
    'docs/modificacoes-nexus.md',
    'assets/font-licenses/README.md',
    'scripts/check-brand.mjs',
    'scripts/check-licenses.mjs',
    'scripts/check-secrets.mjs',
]);
const ALLOWED_ATTRIBUTION = [/Fleetbase Pte Ltd/g, /não afiliado à Fleetbase/gi, /Fleetbase Navigator/gi, /@fleetbase\/[a-z0-9-]+/gi];
const PATTERN = /fleetbase|io\.fleetbase|flbnavigator|NavigatorApp|\bNavigator\b/;
const SKIP = new Set(['.git', 'node_modules', 'coverage', '.yarn']);
const BINARY = /\.(?:png|jpe?g|gif|webp|svg|ico|ttf|otf|woff2?|zip|gz|pdf|map)$/i;

function walk(dir, out = []) {
    for (const entry of readdirSync(dir)) {
        if (SKIP.has(entry)) continue;
        const p = join(dir, entry);
        const s = statSync(p);
        if (s.isDirectory()) walk(p, out);
        else if (!BINARY.test(p)) out.push(p);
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
    const rel = file.replace(root + '/', '');
    if (!distOnly && ALLOW.has(rel)) continue;
    let text;
    try {
        text = readFileSync(file, 'utf8');
    } catch {
        continue;
    }
    const lines = text.split('\n');
    lines.forEach((line, i) => {
        let clean = line;
        for (const allowed of ALLOWED_ATTRIBUTION) clean = clean.replace(allowed, '');
        if (PATTERN.test(clean)) findings.push(`${rel}:${i + 1}: ${line.trim().slice(0, 120)}`);
    });
}
if (findings.length) {
    console.error(`check-brand: ${findings.length} ocorrência(s) fora da allowlist de atribuição:`);
    console.error(findings.slice(0, 80).join('\n'));
    if (findings.length > 80) console.error(`... e mais ${findings.length - 80}`);
    process.exit(1);
}
console.log(`check-brand: ok (${files.length} arquivos${distOnly ? ', dist' : ''})`);
