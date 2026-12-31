#!/usr/bin/env node
/**
 * Gate P5 do manifesto mesclado (aapt2 dump xmltree): componentes exportados.
 *
 * Regra: alem do MainActivity (launcher), todo componente com exported=true no
 * manifesto mesclado precisa declarar android:permission. Os dois componentes
 * herdados de libs que vinham exportados sem permission
 * (TSLocationManagerActivity e FcmInstanceIdListenerService) sao forçados a
 * exported=false pelo AndroidManifest.xml do app (tools:replace) e precisam
 * continuar existindo no manifesto mesclado.
 *
 * Uso: node scripts/check-android-exported.mjs <android-manifest-xmltree.txt>
 */
import fs from 'node:fs';

const file = process.argv[2] || 'ci-out/android-manifest-xmltree.txt';
if (!fs.existsSync(file)) {
    console.error(`check-android-exported: arquivo ausente: ${file}`);
    process.exit(2);
}

const MAIN = 'br.com.nexus.motorista.MainActivity';
const TARGETS = [
    'com.transistorsoft.locationmanager.activity.TSLocationManagerActivity',
    'com.wix.reactnativenotifications.fcm.FcmInstanceIdListenerService',
];
const TYPES = new Set(['activity', 'activity-alias', 'service', 'receiver', 'provider']);

function firstQuoted(v) {
    const m = String(v || '').match(/^"([^"]*)"/);
    return m ? m[1] : String(v || '').trim();
}

function firstBool(v) {
    const m = String(v || '').match(/^"?(true|false)/);
    return m ? m[1] : '';
}

function parseComponents(text) {
    const lines = text.split(/\r?\n/);
    const comps = [];
    let cur = null;
    for (const ln of lines) {
        const e = ln.match(/^(\s*)E: (\S+)/);
        if (e) {
            const depth = e[1].length;
            if (cur && depth <= cur.depth) {
                comps.push(cur);
                cur = null;
            }
            if (!cur && TYPES.has(e[2])) cur = { type: e[2], depth, attrs: {} };
            continue;
        }
        if (!cur) continue;
        const a = ln.match(/^(\s*)A: http:\/\/schemas\.android\.com\/apk\/res\/android:(\w+)\(0x[0-9a-f]+\)=(.*)$/);
        // So atributos diretos do componente (filhos como intent-filter/action ficam em depth maior).
        if (a && a[1].length === cur.depth + 2 && ['name', 'exported', 'permission'].includes(a[2])) {
            cur.attrs[a[2]] = a[3].trim();
        }
    }
    if (cur) comps.push(cur);
    return comps.map((c) => ({
        type: c.type,
        name: firstQuoted(c.attrs.name),
        exported: firstBool(c.attrs.exported),
        permission: firstQuoted(c.attrs.permission),
    }));
}

const comps = parseComponents(fs.readFileSync(file, 'utf8'));
let failed = 0;

const main = comps.find((c) => c.name === MAIN);
if (!main || main.exported !== 'true') {
    console.error(`check-android-exported: FAIL MainActivity ausente ou nao exportada (launcher): ${JSON.stringify(main || null)}`);
    failed += 1;
}

let allowedWithPermission = 0;
for (const c of comps) {
    if (c.exported !== 'true' || c.name === MAIN) continue;
    if (c.permission) {
        allowedWithPermission += 1;
        continue;
    }
    console.error(`check-android-exported: FAIL componente exportado sem android:permission: ${c.type} ${c.name}`);
    failed += 1;
}

for (const target of TARGETS) {
    const c = comps.find((x) => x.name === target);
    if (!c) {
        console.error(`check-android-exported: FAIL componente esperado ausente no manifesto mesclado: ${target}`);
        failed += 1;
        continue;
    }
    console.log(`componente_${c.type}=${target} exported=${c.exported || '(ausente)'}`);
    if (c.exported !== 'false') {
        console.error(`check-android-exported: FAIL ${target} deveria estar exported=false (tools:replace no AndroidManifest.xml)`);
        failed += 1;
    }
}

if (failed > 0) {
    console.error(`check-android-exported: FAIL (${failed} achado(s))`);
    process.exit(1);
}
console.log(
    `EXPORTED_ANDROID_OK: ${comps.length} componentes no manifesto mesclado; MainActivity exportada (launcher); ` +
        `${allowedWithPermission} exportado(s) com android:permission; 2 herdados forcados a exported=false`,
);
