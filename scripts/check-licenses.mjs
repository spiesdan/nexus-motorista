#!/usr/bin/env node
/**
 * Gate simples de licenças: falha em GPL/AGPL/SSPL novo fora de @fleetbase/*
 * (pacotes AGPL herdados e mantidos no fork também AGPL).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const nm = join(root, 'node_modules');
const ALLOW_COPYLEFT = /^@fleetbase\//;
const FORBIDDEN = /\b(?:AGPL|GPL|SSPL)(?:-|v|\b)/i;

function readLicenseText(dir) {
    for (const name of ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'LICENCE', 'COPYING']) {
        const p = join(dir, name);
        if (!existsSync(p)) continue;
        try {
            const text = readFileSync(p, 'utf8').slice(0, 4000);
            if (/GNU AFFERO GENERAL PUBLIC LICENSE/i.test(text)) return 'AGPL';
            if (/GNU GENERAL PUBLIC LICENSE/i.test(text)) return 'GPL';
            if (/SERVER SIDE PUBLIC LICENSE/i.test(text)) return 'SSPL';
        } catch {
            /* ignore */
        }
    }
    return '';
}

function licenseOf(dir, pkg) {
    if (typeof pkg.license === 'string' && pkg.license.trim()) return pkg.license.trim();
    if (pkg.license && typeof pkg.license.type === 'string') return pkg.license.type;
    if (Array.isArray(pkg.licenses)) return pkg.licenses.map((l) => (typeof l === 'string' ? l : l?.type || '')).filter(Boolean).join(' OR ');
    return readLicenseText(dir);
}

function scan(dir, depth = 0, out = []) {
    if (depth > 2 || !existsSync(dir)) return out;
    for (const entry of readdirSync(dir)) {
        if (entry === '.bin' || entry === '.cache' || entry.startsWith('.')) continue;
        const p = join(dir, entry);
        if (!statSync(p).isDirectory()) continue;
        if (entry.startsWith('@')) {
            scan(p, depth, out);
            continue;
        }
        const pkgPath = join(p, 'package.json');
        if (existsSync(pkgPath)) {
            try {
                const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
                out.push({ name: pkg.name || entry, license: licenseOf(p, pkg) || 'UNKNOWN', dir: p });
            } catch {
                /* ignore */
            }
        }
    }
    return out;
}

const packages = scan(nm);
const bad = packages.filter((p) => FORBIDDEN.test(p.license) && !ALLOW_COPYLEFT.test(p.name));
const unknown = packages.filter((p) => p.license === 'UNKNOWN');

if (bad.length) {
    console.error('Licenças copyleft não permitidas fora de @fleetbase/*:');
    for (const p of bad) console.error(`- ${p.name}: ${p.license}`);
    process.exit(1);
}
console.log(`check-licenses: ok (${packages.length} pacotes; ${unknown.length} sem metadado reconhecido)`);
