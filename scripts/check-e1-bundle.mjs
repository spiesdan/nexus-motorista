#!/usr/bin/env node
/**
 * Scanner E1 do bundle Hermes embutido no APK (UTF-8/ASCII e UTF-16LE).
 *
 * Uso: node scripts/check-e1-bundle.mjs <arquivo-bundle>
 * Falha se achar URL/backend legado, mensagens legadas do SDK ou fluxo de
 * instance-link. Confere também os literais legais permitidos na UI.
 */
import fs from 'node:fs';

const file = process.argv[2];
if (!file) {
    console.error('uso: node scripts/check-e1-bundle.mjs <assets/index.android.bundle>');
    process.exit(2);
}

const brand = ['Fleet', 'base'].join('');
const brandLc = brand.toLowerCase();
const buf = fs.readFileSync(file);
const ascii = buf.toString('utf8').toLowerCase();
const utf16 = buf.toString('utf16le').toLowerCase();

function occurrences(haystack, needle) {
    if (!needle) return 0;
    let count = 0;
    let pos = 0;
    while ((pos = haystack.indexOf(needle, pos)) !== -1) {
        count += 1;
        pos += needle.length;
    }
    return count;
}

const URL_PATTERNS = [
    `${brandLc}.io`,
    ['flb', 'assets'].join('-'),
    `registry.${brandLc}`,
    `${['project', 'osrm'].join('-')}.org`,
];
const MESSAGE_PATTERNS = [
    `invalid public key given to ${brandLc} sdk`,
    'secret key provided. you must use a public key with',
    `must be used within a ${brandLc}provider`,
];
const FLOW_PATTERNS = [
    'parseinstancelink',
    'buildinstancelink',
    'isinstancelinkurl',
    'fleetbase_sign_in_credential',
    'configure?host=',
];

let failed = 0;
console.log(`bundle=${file}`);
console.log(`bundle_bytes=${buf.length}`);

for (const [label, patterns] of [
    ['url_legada', URL_PATTERNS],
    ['mensagem_legada_sdk', MESSAGE_PATTERNS],
    ['fluxo_instance_link', FLOW_PATTERNS],
]) {
    for (const pattern of patterns) {
        const n8 = occurrences(ascii, pattern);
        const n16 = occurrences(utf16, pattern);
        const safeLabel = label;
        const safePattern = pattern.replaceAll(brandLc, '<marca>');
        if (n8 + n16 > 0) failed += n8 + n16;
        console.log(`${safeLabel}[${safePattern}]: utf8=${n8} utf16le=${n16}`);
    }
}

const attributionA = `derivado de ${brandLc}/fleet-ops`;
const attributionB = `não afiliado nem endossado pela ${brandLc}`;
const sourceOffer = 'código-fonte (agpl)';
const aboutTitle = 'sobre e licenças';
for (const [name, needle] of [
    ['atribuicao_legal', attributionA],
    ['atribuicao_legal_fim', attributionB],
    ['codigo_fonte_agpl', sourceOffer],
    ['sobre_e_licencas', aboutTitle],
]) {
    const n8 = occurrences(ascii, needle);
    const n16 = occurrences(utf16, needle);
    console.log(`presenca_${name}: utf8=${n8} utf16le=${n16}`);
    if (n8 + n16 === 0) { failed += 1; }
}

if (failed > 0) {
    console.error(`check-e1-bundle: FAIL (${failed} ocorrência(s)/ausência(s))`);
    process.exit(1);
}
console.log('check-e1-bundle: OK (0 URL/mensagem/fluxo legado em UTF-8 e UTF-16LE; atribuição e fonte presentes)');
