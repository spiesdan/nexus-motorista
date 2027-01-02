#!/usr/bin/env node
/**
 * Gate E1 (marca/URL/deep-link) da base nativa P5.
 *
 * Bloqueia:
 *  A) URL/backend legado em qualquer arquivo da árvore (fora da allowlist legal);
 *     SDK patchado fail-closed sem default externo.
 *  B) fluxos self-hosted/link-instance/deep link configure e storage de conexão.
 *  C) marca legada visível em traduções, metadados e strings/JSX do app — única
 *     exceção é a linha literal de atribuição em "Sobre e licenças" (Ajuda).
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const parser = require('@babel/parser');

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

// Construídos em partes para o próprio scanner não reintroduzir os literais.
const LEGACY_BRAND = ['Fleet', 'base'].join('');
const LEGACY_BRAND_LC = LEGACY_BRAND.toLowerCase();
const NAVIGATOR = ['Navi', 'gator'].join('');
const LEGACY_BRAND_RE = new RegExp(LEGACY_BRAND, 'i');
const VISIBLE_BRAND_RE = new RegExp(`${LEGACY_BRAND}|${NAVIGATOR}`, 'i');
const FORBIDDEN_URL_RE = new RegExp(`${LEGACY_BRAND_LC}\\.io|flb-assets|registry\\.${LEGACY_BRAND_LC}|project-osrm\\.org`, 'i');

const LEGAL_ALLOWLIST = new Set([
    'LICENSE.md',
    'NOTICE',
    'UPSTREAM.md',
    'MODIFICATIONS.md',
    'THIRD_PARTY_NOTICES',
    'docs/licencas.md',
    'docs/modificacoes-nexus.md',
]);

const ATTRIBUTION_LINE = `Derivado de ${LEGACY_BRAND}/Fleet-Ops (copyright ${LEGACY_BRAND} Pte Ltd. e autores), sob AGPL-3.0-or-later; não afiliado nem endossado pela ${LEGACY_BRAND}.`;

const SKIP_DIRS = new Set(['node_modules', '.git', '.yarn', 'Pods', 'build', '.gradle', '.next', 'coverage', 'graphify-out']);
const TEXT_EXT = /\.(?:ts|tsx|js|jsx|mjs|cjs|json|md|txt|yml|yaml|xml|plist|kt|java|swift|m|h|gradle|properties|xcconfig|storyboard|strings|pbxproj|sh|example)$/;

let failures = 0;
const fail = (where, count, detail) => {
    if (!count) return;
    failures += count;
    console.error(`BRAND ${where}: ${count} ocorrência(s)${detail ? ` — ${detail}` : ''}`);
};

function walk(dir, out = []) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith('.') && entry.name !== '.env.example') {
            if (entry.name === '.github') {
                // workflows são texto ativo; continuar
            } else {
                continue;
            }
        }
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            if (SKIP_DIRS.has(entry.name)) continue;
            walk(full, out);
        } else {
            out.push(full);
        }
    }
    return out;
}

const allFiles = walk(root);
const relOf = (full) => path.relative(root, full).split(path.sep).join('/');

// A) URL/backend legado em toda a árvore fora da allowlist legal.
for (const full of allFiles) {
    const rel = relOf(full);
    if (LEGAL_ALLOWLIST.has(rel) || rel === 'scripts/check-brand.mjs') continue;
    if (!TEXT_EXT.test(rel) && !rel.startsWith('.github/')) continue;
    if (rel.startsWith('.yarn/patches/')) continue; // diff precisa citar a linha antiga removida; node_modules é conferido abaixo
    let text;
    try {
        text = fs.readFileSync(full, 'utf8');
    } catch {
        continue;
    }
    const matches = text.match(new RegExp(FORBIDDEN_URL_RE.source, 'gi')) ?? [];
    fail(`${rel} (URL/backend legado)`, matches.length);
}

// @fleetbase/sdk: resolução patchada e conteúdo instalado fail-closed, sem termos proibidos.
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const sdkResolution = pkg.resolutions?.[`@${LEGACY_BRAND_LC}/sdk@^1.2.13`] ?? pkg.resolutions?.[`@${LEGACY_BRAND_LC}/sdk`];
if (typeof sdkResolution !== 'string' || !sdkResolution.startsWith('patch:')) {
    fail('package.json#resolutions', 1, `@${LEGACY_BRAND_LC}/sdk precisa de yarn patch`);
}
for (const rel of ['src/fleetbase.js', 'dist/cjs/fleetbase.js', 'dist/esm/fleetbase.js']) {
    const full = path.join(root, 'node_modules', `@${LEGACY_BRAND_LC}`, 'sdk', rel);
    if (!fs.existsSync(full)) {
        fail(`node_modules/@${LEGACY_BRAND_LC}/sdk/${rel}`, 1, 'ausente (rode yarn install)');
        continue;
    }
    const text = fs.readFileSync(full, 'utf8');
    fail(`node_modules/@${LEGACY_BRAND_LC}/sdk/${rel} (URL legada)`, new RegExp(FORBIDDEN_URL_RE.source, 'gi').test(text) ? 1 : 0);
    fail(`node_modules/@${LEGACY_BRAND_LC}/sdk/${rel} (host explícito)`, /An explicit HTTPS API host is required/.test(text) ? 0 : 1);
    fail(`node_modules/@${LEGACY_BRAND_LC}/sdk/${rel} (erro visível legado)`, new RegExp(`Invalid public key|Secret key provided|must be used within a ${LEGACY_BRAND}Provider`, 'i').test(text) ? 1 : 0);
}

// B) fluxos self-hosted/link-instance/deep link configure e storage de conexão.
const REMOVED_FILES = [
    'src/v3/onboarding/LinkFlow.tsx',
    'src/v3/onboarding/JoinFlow.tsx',
    'src/v3/connection/instanceLink.ts',
    'src/v3/connection/probeHost.ts',
    'src/v3/screens/SelfHostedConnectionScreen.tsx',
    'src/components/InstanceLinkHandler.tsx',
    'src/screens/InstanceLinkScreen.tsx',
];
for (const rel of REMOVED_FILES) {
    if (fs.existsSync(path.join(root, rel))) fail(`${rel} (fluxo self-hosted/link-instance deveria ter sido removido)`, 1);
}
const FORBIDDEN_CONFIGURE_RE = new RegExp(`:[/]{2}configure(?:\\?|/|$)|parseInstanceLink|buildInstanceLink|isInstanceLinkUrl|setInstanceLinkConfig|resolveConnectionConfig`, 'i');
for (const full of allFiles) {
    const rel = relOf(full);
    if (rel.startsWith('scripts/') || rel.startsWith('node_modules/') || rel.startsWith('.yarn/')) continue;
    if (!/\.(?:ts|tsx|js|jsx|mjs|cjs)$/.test(rel)) continue;
    if (/(^|\/)(?:__tests__|tests?)\//.test(rel) || /(?:^|\/)[^/]*(?:-test|\.test|\.spec)\.[cm]?[jt]sx?$/.test(rel)) continue;
    let text;
    try {
        text = fs.readFileSync(full, 'utf8');
    } catch {
        continue;
    }
    const matches = text.match(new RegExp(FORBIDDEN_CONFIGURE_RE.source, 'gi')) ?? [];
    fail(`${rel} (fluxo de conexão/deep link configure ativo)`, matches.length);
}

// C) traduções e metadados visíveis.
function translationValues(value, out = []) {
    if (typeof value === 'string') out.push(value);
    else if (Array.isArray(value)) value.forEach((v) => translationValues(v, out));
    else if (value && typeof value === 'object') Object.values(value).forEach((v) => translationValues(v, out));
    return out;
}
for (const file of fs.readdirSync(path.join(root, 'translations'))) {
    if (!file.endsWith('.json')) continue;
    const values = translationValues(JSON.parse(fs.readFileSync(path.join(root, 'translations', file), 'utf8')));
    const hits = values.filter((v) => VISIBLE_BRAND_RE.test(v) || /fleet-ops/i.test(v)).length;
    fail(`translations/${file}`, hits, 'valor visível com marca legada');
}

const metadataFiles = [
    '.env.example',
    'app.json',
    'package.json',
    'android/app/src/main/AndroidManifest.xml',
    'android/app/src/main/res/values/colors.xml',
    'android/app/src/main/res/values/styles.xml',
    'android/app/src/main/res/values/strings.xml',
    'android/app/src/main/res/values/push_actions.xml',
    'ios/Config.xcconfig',
    'ios/NavigatorApp/Info.plist',
    'ios/NavigatorApp/NavigatorApp.entitlements',
    'ios/NavigatorApp/BootSplash.storyboard',
    'ios/NavigatorApp/LaunchScreen.storyboard',
];
for (const rel of metadataFiles) {
    const full = path.join(root, rel);
    if (!fs.existsSync(full)) continue;
    let text = fs.readFileSync(full, 'utf8');
    if (rel === 'package.json') {
        // Nomes de pacotes/módulos internos em dependencies/resolutions são permitidos (D);
        // apenas os campos de identidade visível precisam estar limpos.
        const data = JSON.parse(text);
        text = [data.name, data.displayName, data.description, data.author].filter(Boolean).join('\n');
    }
    fail(rel, (text.match(new RegExp(VISIBLE_BRAND_RE.source, 'gi')) ?? []).length, 'metadado visível com marca legada');
}

// Strings/JSX visíveis no código ativo (parser AST), com allowlist apenas para identificadores técnicos internos.
const INTERNAL_ALLOW = [
    /^@fleetbase(?:\/|;)/i,
    /^INSTANCE_LINK_/,
    /^DriverNavigator$/,
    /^DRIVER_NAVIGATOR_/,
    /^(?:\.{1,2}\/|\/)[A-Za-z0-9_@./-]+$/,
    /^(?:navigator\/|navigator\.|navigator_|driverNavigator\.)/i,
    /^navigator$/i,
    /^StoreNavigator$/,
    /^NavigatorPushAction$/,
    /^NavigatorLiveActivityAction$/,
    /^\[extensions\] navigator\.extensions\.ts\b/i,
    /^navigator\.(?:brand|extensions)\.ts$/,
    /^assets\/navigator-icon-transparent\.png$/,
    /^react-native-launch-navigator$/,
];
const MODULE_PARENTS = new Set([
    'ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration', 'ImportExpression', 'TSImportType',
]);
const visibleHits = [];
const sourceFiles = allFiles.filter((full) => {
    const rel = relOf(full);
    if (rel.startsWith('node_modules/') || rel.startsWith('src/v3/generated/') || rel.startsWith('scripts/') || rel.startsWith('docs/')) return false;
    if (/(^|\/)(?:__tests__|tests?)\//.test(rel) || /(?:^|\/)[^/]*(?:-test|\.test|\.spec)\.[cm]?[jt]sx?$/.test(rel)) return false;
    if (!(rel.startsWith('src/') || rel.startsWith('config/') || /^(?:App\.v3\.tsx|App\.tsx|index\.native\.tsx)$/.test(rel))) return false;
    return /\.(?:ts|tsx|js|jsx|mjs|cjs)$/.test(rel);
});

for (const full of sourceFiles) {
    const rel = relOf(full);
    let ast;
    try {
        ast = parser.parse(fs.readFileSync(full, 'utf8'), {
            sourceType: 'unambiguous',
            plugins: ['typescript', 'jsx', 'classProperties', 'decorators-legacy', 'dynamicImport', 'importMeta', 'topLevelAwait'],
        });
    } catch (error) {
        fail(`${rel} (parse)`, 1, error.message);
        continue;
    }
    const stack = [{ node: ast, parent: null }];
    while (stack.length) {
        const { node, parent } = stack.pop();
        if (!node || typeof node !== 'object') continue;
        if (node.type === 'StringLiteral' || node.type === 'DirectiveLiteral') {
            const value = node.value;
            if (typeof value === 'string' && VISIBLE_BRAND_RE.test(value)) {
                const isModuleSpecifier = MODULE_PARENTS.has(parent?.type) || (parent?.type === 'CallExpression' && parent.callee?.name === 'require');
                const allowed = isModuleSpecifier || value === ATTRIBUTION_LINE || INTERNAL_ALLOW.some((re) => re.test(value));
                if (!allowed) visibleHits.push(`${rel}:${node.loc?.start.line} ${JSON.stringify(value.slice(0, 160))}`);
            }
        } else if (node.type === 'TemplateElement') {
            const value = node.value?.raw ?? '';
            if (VISIBLE_BRAND_RE.test(value) && !INTERNAL_ALLOW.some((re) => re.test(value))) {
                visibleHits.push(`${rel}:${node.loc?.start.line} TPL ${JSON.stringify(value.slice(0, 160))}`);
            }
        } else if (node.type === 'JSXText') {
            const value = node.value ?? '';
            if (VISIBLE_BRAND_RE.test(value) && value.trim() !== ATTRIBUTION_LINE) {
                visibleHits.push(`${rel}:${node.loc?.start.line} JSX ${JSON.stringify(value.trim().slice(0, 160))}`);
            }
        }
        for (const [key, value] of Object.entries(node)) {
            if (key === 'loc' || key === 'start' || key === 'end' || key === 'extra' || key === 'parent') continue;
            if (Array.isArray(value)) {
                for (const child of value) if (child && typeof child === 'object' && child.type) stack.push({ node: child, parent: node });
            } else if (value && typeof value === 'object' && value.type) {
                stack.push({ node: value, parent: node });
            }
        }
    }
}
visibleHits.forEach((hit) => console.error(`BRAND visível: ${hit}`));
failures += visibleHits.length;

// Atribuição legal + oferta de fonte preservadas.
const help = fs.readFileSync(path.join(root, 'src/v3/screens/HelpScreen.tsx'), 'utf8');
const welcome = fs.readFileSync(path.join(root, 'src/v3/onboarding/WelcomeScreen.tsx'), 'utf8');
if (!help.includes(ATTRIBUTION_LINE)) fail('HelpScreen (atribuição legal)', 1);
if (!help.includes('Código-fonte (AGPL)')) fail('HelpScreen (Código-fonte AGPL)', 1);
if (!help.includes('Sobre e licenças')) fail('HelpScreen (Sobre e licenças)', 1);
if (!welcome.includes('Código-fonte (AGPL)')) fail('WelcomeScreen (Código-fonte AGPL)', 1);

if (failures > 0) {
    console.error(`check-brand: FAIL (${failures} ocorrência(s) bloqueantes E1 A/B/C)`);
    process.exit(1);
}
console.log('check-brand: OK (E1 A/B/C: 0 URLs legadas fora da allowlist; SDK fail-closed; fluxos self-hosted/deep-link configure removidos; 0 marca legada visível; atribuição/fonte preservadas)');
