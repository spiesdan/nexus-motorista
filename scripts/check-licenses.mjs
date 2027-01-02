#!/usr/bin/env node
/**
 * Gate de licença/AGPL e identidade da base nativa P5.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const fail = (msg) => {
    console.error(`check-licenses: FAIL ${msg}`);
    process.exitCode = 1;
};

const required = ['LICENSE.md', 'NOTICE', 'UPSTREAM.md', 'MODIFICATIONS.md', 'THIRD_PARTY_NOTICES', 'docs/licencas.md', 'docs/modificacoes-nexus.md'];
for (const file of required) {
    const full = path.join(root, file);
    if (!fs.existsSync(full) || fs.statSync(full).size < 40) fail(`arquivo ausente/vazio: ${file}`);
}

const license = fs.readFileSync(path.join(root, 'LICENSE.md'), 'utf8');
if (!/GNU AFFERO GENERAL PUBLIC LICENSE/i.test(license) || !/Version 3/i.test(license)) fail('LICENSE.md não é AGPL-3.0');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
if (pkg.license !== 'AGPL-3.0-or-later') fail(`package.json license=${pkg.license}`);
if (pkg.name !== 'nexus-motorista-app') fail(`package.json name=${pkg.name}`);
const notice = fs.readFileSync(path.join(root, 'NOTICE'), 'utf8');
if (!/Fleetbase/i.test(notice) || !/AGPL-3\.0-or-later/.test(notice)) fail('NOTICE sem atribuição AGPL');

// Identidade white-label Nexus e ausência de configs de terceiros no repo.
const mustContain = [
    ['android/app/build.gradle', /namespace "br\.com\.nexus\.motorista"/],
    ['android/app/build.gradle', /applicationId project\.env\.get\("APP_IDENTIFIER"\) \?: "br\.com\.nexus\.motorista"/],
    ['ios/Config.xcconfig', /APP_IDENTIFIER = br\.com\.nexus\.motorista/],
    ['.env.example', /APP_IDENTIFIER=br\.com\.nexus\.motorista/],
    ['.env.example', /APP_NAME=Nexus Motorista/],
];
for (const [file, re] of mustContain) {
    const full = path.join(root, file);
    if (!fs.existsSync(full) || !re.test(fs.readFileSync(full, 'utf8'))) fail(`${file} sem identidade Nexus esperada (${re})`);
}
for (const file of ['android/app/google-services.json', 'ios/GoogleService-Info.plist', 'ios/NavigatorApp/GoogleService-Info.plist', 'android/app/debug.keystore']) {
    if (fs.existsSync(path.join(root, file))) fail(`config/segredo de terceiro no repo: ${file}`);
}

const DENY = [/^UNLICENSED$/i, /^SEE LICENSE IN/i, /^BUSL/i, /^SSPL/i, /^Elastic/i, /proprietary/i, /^Commons-Clause/i];
const nodeModules = path.join(root, 'node_modules');
if (fs.existsSync(nodeModules)) {
    for (const dep of Object.keys(pkg.dependencies ?? {})) {
        const p = path.join(nodeModules, dep, 'package.json');
        if (!fs.existsSync(p)) continue;
        const dp = JSON.parse(fs.readFileSync(p, 'utf8'));
        let lic = typeof dp.license === 'string' ? dp.license : dp.license?.type ?? '';
        if (!lic) {
            const licFile = ['LICENSE', 'LICENSE.md', 'LICENSE.txt'].map((f) => path.join(nodeModules, dep, f)).find((f) => fs.existsSync(f));
            if (licFile) {
                const head = fs.readFileSync(licFile, 'utf8').slice(0, 400);
                if (/MIT License/i.test(head)) lic = 'MIT';
                else if (/Apache License/i.test(head)) lic = 'Apache-2.0';
                else if (/ISC License/i.test(head)) lic = 'ISC';
                else if (/BSD/i.test(head)) lic = 'BSD';
            }
        }
        if (!lic) { fail(`dependência direta sem licença declarada: ${dep}`); continue; }
        if (DENY.some((re) => re.test(lic))) fail(`licença incompatível: ${dep} (${lic})`);
    }
    // Varredura transitiva (pacotes instalados): bloqueia licenças incompatíveis sob node_modules.
    let checked = 0;
    const walkModules = (dir) => {
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
            if (!e.isDirectory()) continue;
            const full = path.join(dir, e.name);
            if (e.name === '.bin' || e.name === '.cache' || e.name === '.yarn-state.yml') continue;
            if (e.name.startsWith('@')) { walkModules(full); continue; }
            checked++;
            const pj = path.join(full, 'package.json');
            if (fs.existsSync(pj)) {
                try {
                    const dp = JSON.parse(fs.readFileSync(pj, 'utf8'));
                    const raw = typeof dp.license === 'string' ? dp.license : dp.license?.type ?? (Array.isArray(dp.licenses) ? dp.licenses.map((x) => x?.type ?? x).join(' OR ') : '');
                    if (raw && DENY.some((re) => re.test(raw))) fail(`licença transitiva incompatível: ${path.relative(nodeModules, full)} (${raw})`);
                } catch {}
            }
            const nested = path.join(full, 'node_modules');
            if (fs.existsSync(nested)) walkModules(nested);
        }
    };
    walkModules(nodeModules);
    console.log(`check-licenses: ${checked} pacote(s) transitivo(s) verificado(s) contra licenças bloqueadas`);
}
if (!process.exitCode) console.log('check-licenses: OK (AGPL-3.0-or-later, docs presentes, identidade Nexus, sem configs de terceiros no repo)');
