import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import Fleetbase from '@fleetbase/sdk';
import { clearLegacyInstanceLinkStorage, LEGACY_INSTANCE_LINK_STORAGE_KEYS } from '../../contexts/ConfigContext';
import { storage } from '../../hooks/use-storage';
import { parseAppLink } from '../links/appLinks';

const ROOT = path.resolve(__dirname, '../../..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const ATTRIBUTION =
    'Derivado de Fleetbase/Fleet-Ops (copyright Fleetbase Pte Ltd. e autores), sob AGPL-3.0-or-later; não afiliado nem endossado pela Fleetbase.';

describe('E1(A) — SDK fail-closed e sem host padrão', () => {
    it('o yarn patch está aplicado e o SDK recusa host ausente/não-HTTPS', () => {
        const pkg = JSON.parse(read('package.json'));
        expect(pkg.resolutions['@fleetbase/sdk@^1.2.13']).toMatch(/^patch:@fleetbase\/sdk@/);
        expect(read('node_modules/@fleetbase/sdk/src/fleetbase.js')).not.toMatch(/api\.fleetbase\.io|Invalid public key given to Fleetbase SDK/);
        expect(() => new Fleetbase('unconfigured')).toThrow('An explicit HTTPS API host is required');
        expect(() => new Fleetbase('unconfigured', { host: 'http://nexus.example.test' })).toThrow('An explicit HTTPS API host is required');
        expect(() => new Fleetbase('', { host: 'https://nexus.example.test/api/v1/expedicao/motorista-app' })).toThrow('Invalid application credential');
        const client = new Fleetbase('unconfigured', { host: 'https://nexus.example.test/api/v1/expedicao/motorista-app' });
        expect(client.options.host).toBe('https://nexus.example.test/api/v1/expedicao/motorista-app');
    });
});

describe('E1(B) — self-hosted/link-instance/deep link configure removidos', () => {
    it('não existem mais os módulos/telas de vínculo a host arbitrário', () => {
        for (const rel of [
            'src/v3/onboarding/LinkFlow.tsx',
            'src/v3/onboarding/JoinFlow.tsx',
            'src/v3/connection/instanceLink.ts',
            'src/v3/connection/probeHost.ts',
            'src/v3/screens/SelfHostedConnectionScreen.tsx',
            'src/components/InstanceLinkHandler.tsx',
            'src/screens/InstanceLinkScreen.tsx',
        ]) {
            expect({ rel, exists: fs.existsSync(path.join(ROOT, rel)) }).toEqual({ rel, exists: false });
        }
    });

    it('App.v3 não lê deep link configure nem grava host/key/SocketCluster de conexão', () => {
        const app = read('App.v3.tsx');
        expect(app).not.toMatch(/parseInstanceLink|isInstanceLinkUrl|setInstanceLinkConfig|openedLink|linkedHost/);
        expect(app).not.toMatch(/SOCKETCLUSTER_HOST|FLEETBASE_HOST/);
    });

    it('limpa as chaves antigas de vínculo no storage sem tocar no resto', () => {
        storage.setString('outside-key', 'keep');
        for (const key of LEGACY_INSTANCE_LINK_STORAGE_KEYS) storage.setString(key, 'https://evil.example');
        clearLegacyInstanceLinkStorage();
        for (const key of LEGACY_INSTANCE_LINK_STORAGE_KEYS) expect(storage.getString(key)).toBeUndefined();
        expect(storage.getString('outside-key')).toBe('keep');
        storage.removeItem('outside-key');
    });

    it('deep link configure coletado com host/key não vira AppLink; links Nexus válidos seguem aceitos', () => {
        const configure = ['nexusmotorista', ':', '//', 'configure?host=evil.example&key=abc'].join('');
        expect(parseAppLink(configure)).toBeNull();
        expect(parseAppLink('nexusmotorista://order/order_123')).toMatchObject({ kind: 'order', id: 'order_123' });
        expect(parseAppLink('nexusmotorista://chat/chat_123')).toMatchObject({ kind: 'chat', id: 'chat_123' });
    });
});

describe('E1(C) — marca visível, atribuição e oferta de fonte', () => {
    it('o gate check-brand passa (URLs, marca, SDK fail-closed e atribuição)', () => {
        const out = execFileSync(process.execPath, ['scripts/check-brand.mjs'], { cwd: ROOT, encoding: 'utf8' });
        expect(out).toContain('check-brand: OK');
    });

    it('preserva a linha legal e "Código-fonte (AGPL)" em Sobre e licenças/Ajuda e boas-vindas', () => {
        const help = read('src/v3/screens/HelpScreen.tsx');
        expect(help).toContain(ATTRIBUTION);
        expect(help).toContain('Sobre e licenças');
        expect(help).toContain('Código-fonte (AGPL)');
        expect(read('src/v3/onboarding/WelcomeScreen.tsx')).toContain('Código-fonte (AGPL)');
    });

    it('erros do SDK/contexto não exibem marca legada', () => {
        const sdk = read('node_modules/@fleetbase/sdk/dist/cjs/fleetbase.js');
        expect(sdk).not.toMatch(/Invalid public key given to Fleetbase SDK|Secret key provided/);
        const provider = read('src/v3/api/FleetbaseProvider.tsx');
        expect(provider).not.toMatch(/must be used within a FleetbaseProvider/);
    });

    it('Android/iOS registram o componente JS NexusMotorista (não o nome legado)', () => {
        const appName = JSON.parse(read('app.json')).name;
        expect(appName).toBe('NexusMotorista');
        expect(read('android/app/src/main/java/br/com/nexus/motorista/MainActivity.kt')).toContain('getMainComponentName(): String = "NexusMotorista"');
        expect(read('ios/NavigatorApp/AppDelegate.swift')).toContain('moduleName = "NexusMotorista"');
    });
});
