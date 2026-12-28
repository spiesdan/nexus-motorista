#!/usr/bin/env node
/**
 * Varredura de segredos do fork (árvore, dist e história da branch).
 * Zero hits = ok. Nenhum valor encontrado é impresso (só arquivo:linha e tipo).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const mode = process.argv.includes('--dist') ? 'dist' : process.argv.includes('--history') ? 'history' : 'tree';
const isPlaceholder = (v) => /^(?:your|xxx+|changeme|example|placeholder|<|\.\.\.|\*+)/i.test(v) || /example\.(com|invalid)|yourcompany/i.test(v);

const PATTERNS = [
    ['mapbox-token', /(?:pk|sk)\.eyJ[A-Za-z0-9_-]{20,}(?:\.[A-Za-z0-9_-]{10,})?/],
    ['mapbox-token-env', /MAPBOX_(?:ACCESS_)?TOKEN\s*[=:]\s*['"]?(?!$|<|xxx|your|changeme)[A-Za-z0-9._-]{20,}/i],
    ['private-key', /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/],
    ['service-role-jwt', /eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/],
    ['supabase-secret', /\bsb_secret_[A-Za-z0-9_-]{16,}/],
    ['github-token', /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{30,}/],
    ['aws-access-key', /\bAKIA[0-9A-Z]{16}\b/],
    ['google-api-key', /\bAIza[0-9A-Za-z_-]{30,}\b/],
    ['ndm-literal', /\bndm_[0-9a-f]{8}_[A-Za-z0-9_-]{43}\b/],
];

const TREE_SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'evidence', '.yarn']);
const TREE_EXT = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.yml', '.yaml', '.html', '.css', '.md', '.sql', '.sh', '.env', '.example', '.txt', '']);

function walk(dir, out = []) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) {
            if (TREE_SKIP_DIRS.has(entry.name)) continue;
            walk(path.join(dir, entry.name), out);
        } else if (entry.isFile()) {
            const ext = path.extname(entry.name);
            if (TREE_EXT.has(ext) || entry.name.startsWith('.env')) out.push(path.join(dir, entry.name));
        }
    }
    return out;
}

function scanText(text) {
    const hits = [];
    for (const line of text.split(/\r?\n/)) {
        for (const [name, re] of PATTERNS) {
            if (name === 'mapbox-token-env') {
                const m = line.match(/MAPBOX_(?:ACCESS_)?TOKEN\s*[=:]\s*['\"]?([A-Za-z0-9._-]{20,})/i);
                if (m && !isPlaceholder(m[1])) hits.push(name);
                continue;
            }
            const rx = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
            if (rx.test(line)) hits.push(name);
        }
    }
    return hits;
}

let total = 0;
if (mode === 'tree') {
    for (const file of walk(root)) {
        const rel = path.relative(root, file);
        if (rel === 'scripts/check-secrets.mjs' || rel === 'yarn.lock') continue;
        const text = fs.readFileSync(file, 'utf8');
        const hits = scanText(text);
        if (hits.length) {
            for (const h of hits) console.error(`SECRET tree ${rel} (${h})`);
            total += hits.length;
        }
    }
} else if (mode === 'dist') {
    const dist = path.join(root, 'dist');
    if (!fs.existsSync(dist)) {
        console.error('dist/ não existe; rode web:build antes.');
        process.exit(1);
    }
    for (const file of walk(dist)) {
        const rel = path.relative(root, file);
        if (rel.endsWith('.map')) {
            console.error(`SOURCE MAP publicado: ${rel}`);
            total += 1;
            continue;
        }
        const text = fs.readFileSync(file, 'utf8');
        const hits = scanText(text);
        if (hits.length) {
            for (const h of hits) console.error(`SECRET dist ${rel} (${h})`);
            total += hits.length;
        }
    }
} else if (mode === 'history') {
    const range = process.env.SECRET_SCAN_RANGE || 'HEAD';
    const log = execFileSync('git', ['log', '-p', '--no-color', '--no-merges', range], { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    const hits = scanText(log);
    for (const h of hits) console.error(`SECRET history (${h})`);
    total += hits.length;
}

if (total > 0) {
    console.error(`check-secrets [${mode}]: ${total} hit(s)`);
    process.exit(1);
}
console.log(`check-secrets [${mode}]: 0 hits`);
