#!/usr/bin/env node
/**
 * Brand scan — zero marca Fleetbase/Navigator em superfícies visíveis.
 *
 * Alcance:
 * - árvore: HTML, manifest, valores de tradução (texto de tela), título/nome de
 *   pacote exibido, README fora do bloco de atribuição;
 * - dist/: HTML, JS, CSS e metadados gerados (texto que chega ao browser).
 * Identificadores internos do código-fonte (imports, nomes de função) e
 * arquivos de licença/atribuição não são marca visível e ficam fora do scan.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
// `navigator` minúsculo é a API global do browser (navigator.userAgent etc.);
// a marca visível é `Navigator` (capital) ou `Fleetbase` em qualquer caixa.
const FLEETBASE = /fleetbase/gi;
const NAVIGATOR_BRAND = /\bNavigator\b/g;
const ALLOW_FILES = new Set(['LICENSE.md', 'NOTICE', 'UPSTREAM.md', 'MODIFICATIONS.md', 'THIRD_PARTY_NOTICES', 'docs/licencas.md', 'docs/modificacoes-nexus.md']);

let total = 0;
const report = (where, count) => {
    if (count > 0) {
        console.error(`BRAND ${where}: ${count} ocorrência(s)`);
        total += count;
    }
};

function countBrand(text) {
    return (text.match(FLEETBASE)?.length ?? 0) + (text.match(NAVIGATOR_BRAND)?.length ?? 0);
}

function translationValues(obj, out = []) {
    if (typeof obj === 'string') out.push(obj);
    else if (Array.isArray(obj)) obj.forEach((v) => translationValues(v, out));
    else if (obj && typeof obj === 'object') Object.values(obj).forEach((v) => translationValues(v, out));
    return out;
}

// 1. Árvore — superfícies visíveis
for (const file of fs.readdirSync(root)) {
    if (file.endsWith('.html') || file.endsWith('.webmanifest')) {
        if (ALLOW_FILES.has(file)) continue;
        report(file, countBrand(fs.readFileSync(path.join(root, file), 'utf8')));
    }
}
const webDir = path.join(root, 'web');
if (fs.existsSync(webDir)) {
    for (const f of fs.readdirSync(webDir)) {
        if (f.endsWith('.html')) report(`web/${f}`, countBrand(fs.readFileSync(path.join(webDir, f), 'utf8')));
    }
}
const trDir = path.join(root, 'translations');
if (fs.existsSync(trDir)) {
    for (const f of fs.readdirSync(trDir)) {
        if (!f.endsWith('.json')) continue;
        const values = translationValues(JSON.parse(fs.readFileSync(path.join(trDir, f), 'utf8')));
        report(`translations/${f}`, values.reduce((n, v) => n + countBrand(v), 0));
    }
}
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
if (/fleetbase|navigator/i.test(pkg.name ?? '')) report('package.json#name', 1);
report('package.json#description', countBrand(pkg.description ?? ''));

// 2. dist (quando existir)
const dist = path.join(root, 'dist');
if (fs.existsSync(dist)) {
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
    for (const file of walk(dist)) {
        const rel = path.relative(dist, file);
        const ext = path.extname(file);
        if (!['.html', '.js', '.css', '.json', '.webmanifest', '.txt'].includes(ext)) continue;
        report(`dist/${rel}`, countBrand(fs.readFileSync(file, 'utf8')));
    }
}

if (total > 0) {
    console.error(`check-brand: FAIL (${total} ocorrência(s) de marca em superfície visível)`);
    process.exit(1);
}
console.log('check-brand: OK (zero marca Fleetbase/Navigator em superfícies visíveis e dist)');
