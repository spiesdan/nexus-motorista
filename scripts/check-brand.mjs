#!/usr/bin/env node
/**
 * Brand scan da base nativa P5 — zero marca Fleetbase/Navigator em superfícies visíveis.
 * Cobre traduções (valores), identidade do app (.env.example, app.json, Android/iOS metadata)
 * e URLs/backend/links Fleetbase em arquivos ativos (fora de licença/atribuição e testes).
 * Identificadores internos do código-fonte (imports, classes, comentários) não são marca visível.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const FLEETBASE = /fleetbase/gi;
const NAVIGATOR_BRAND = /\bNavigator\b/g;
const ALLOW_FILES = new Set([
    'LICENSE.md', 'NOTICE', 'UPSTREAM.md', 'MODIFICATIONS.md', 'THIRD_PARTY_NOTICES',
    'docs/licencas.md', 'docs/modificacoes-nexus.md', 'README.md', 'docs/branding.md', 'docs/client-builds.md',
    'scripts/check-brand.mjs',
]);
const ALLOW_PATH_RE = /(^|\/)(__tests__|tests?|docs|\.github)(\/|$)|\.test\.|\.spec\.|^src\/v3\/preview\//;

let total = 0;
const report = (where, count) => {
    if (count > 0) { console.error(`BRAND ${where}: ${count} ocorrência(s)`); total += count; }
};
const brandCount = (text) => (text.match(FLEETBASE)?.length ?? 0) + (text.match(NAVIGATOR_BRAND)?.length ?? 0);

function translationValues(obj, out = []) {
    if (typeof obj === 'string') out.push(obj);
    else if (Array.isArray(obj)) obj.forEach((v) => translationValues(v, out));
    else if (obj && typeof obj === 'object') Object.values(obj).forEach((v) => translationValues(v, out));
    return out;
}
const trDir = path.join(root, 'translations');
for (const f of fs.readdirSync(trDir)) {
    if (!f.endsWith('.json')) continue;
    const vals = translationValues(JSON.parse(fs.readFileSync(path.join(trDir, f), 'utf8')));
    report(`translations/${f}`, vals.reduce((n, v) => n + brandCount(v), 0));
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
if (/fleetbase|navigator/i.test(pkg.name ?? '')) report('package.json#name', 1);
report('package.json#description', brandCount(pkg.description ?? ''));

const appJson = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
report('app.json#displayName', brandCount(appJson.displayName ?? ''));

// Superfícies visíveis nativas e env de exemplo.
const visibleFiles = [
    '.env.example',
    'android/app/src/main/AndroidManifest.xml',
    'android/app/src/main/res/values/colors.xml',
    'android/app/src/main/res/values/styles.xml',
    'android/app/src/main/res/values/push_actions.xml',
    'ios/Config.xcconfig',
    'ios/NavigatorApp/Info.plist',
    'ios/NavigatorApp/NavigatorApp.entitlements',
    'ios/NavigatorApp/BootSplash.storyboard',
    'ios/NavigatorApp/LaunchScreen.storyboard',
];
for (const rel of visibleFiles) {
    const full = path.join(root, rel);
    if (fs.existsSync(full)) report(rel, brandCount(fs.readFileSync(full, 'utf8')));
}

// URLs/backend/deep-link Fleetbase em arquivos ativos (fora de atribuição/testes).
const walk = (dir, out = []) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (['node_modules', '.git', 'ios', 'android', 'assets', '.yarn'].includes(e.name)) continue;
        const full = path.join(dir, e.name);
        if (e.isDirectory()) walk(full, out);
        else if (/\.(ts|tsx|js|jsx|mjs|cjs|json|yml|yaml|html|css|md)$/.test(e.name)) out.push(full);
    }
    return out;
};
const FORBIDDEN_ACTIVE = [/https?:\/\/[a-z0-9.-]*fleetbase\.[a-z]{2,}[^\s'"`)]*/i, /\bapi\.fleetbase\.io\b/i, /\bsocket\.fleetbase\.io\b/i, /\bflbnavigator\b/i, /\bfleetbase\.engineering\b/i];
for (const full of walk(root)) {
    const rel = path.relative(root, full);
    if (ALLOW_FILES.has(rel) || ALLOW_PATH_RE.test(rel)) continue;
    const text = fs.readFileSync(full, 'utf8');
    let n = 0;
    for (const re of FORBIDDEN_ACTIVE) n += (text.match(new RegExp(re.source, 'gi'))?.length ?? 0);
    if (n > 0) report(`${rel} (URL/backend/deep-link Fleetbase ativo)`, n);
}

if (total > 0) {
    console.error(`check-brand: FAIL (${total} ocorrência(s) de marca em superfície visível)`);
    process.exit(1);
}
console.log('check-brand: OK (zero marca Fleetbase/Navigator em superfícies visíveis; sem URL/backend/deep-link Fleetbase ativo)');
