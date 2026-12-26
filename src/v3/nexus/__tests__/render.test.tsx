import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NexusProvider, type NexusProviderProps } from '../session';
import { sanitizeConfig, type LoadedRuntimeConfig } from '../../config/runtime';
import { LoginScreen } from '../screens/Login';
import { NoticeScreen } from '../screens/Notice';
import { AboutScreen, HelpScreen } from '../screens/Account';
import { MapView } from '../maps/MapView';
import { __resetMemoryStorage } from '../../api/storage';
import { __resetTokenMemory } from '../../api/tokenStore';

function loaded(overrides: Record<string, unknown> = {}): LoadedRuntimeConfig {
    const config = sanitizeConfig({
        maps: { provider: 'fallback', fallback_tiles: { light: null, dark: null } },
        branding: { name: 'Transportes Exemplo', logo_url: null, primary: '#0FA36B' },
        controller: {
            name: 'Transportes Exemplo Ltda',
            cnpj: '12.345.678/0001-90',
            privacy_url: 'https://app.exemplo.com/legal/privacy',
            terms_url: 'https://app.exemplo.com/legal/terms',
            dpo_email: 'dpo@exemplo.com',
            dpo_name: 'Maria DPO',
            support_url: 'https://app.exemplo.com/suporte',
        },
        api_base: 'https://app.exemplo.com',
        source: { url: 'https://github.com/spiesdan/nexus-motorista', version: 'v0.1.0', commit: 'abc1234' },
        ...overrides,
    });
    return { config, loaded: true, apiBase: 'https://app.exemplo.com' };
}

function renderWith(node: React.ReactNode, props: Partial<NexusProviderProps> = {}): string {
    return renderToStaticMarkup(
        <NexusProvider initialLoaded={loaded()} production={false} {...props}>
            {node}
        </NexusProvider>
    );
}

describe('telas N1 renderizadas (pt-BR)', () => {
    beforeEach(() => {
        __resetMemoryStorage();
        __resetTokenMemory();
    });

    it('tela inicial pré-login mostra marca, controlador, política/DPO e link AGPL sem login', () => {
        const html = renderWith(<LoginScreen />);
        expect(html).toContain('Transportes Exemplo');
        expect(html).toContain('Entrar com e-mail e senha');
        expect(html).toContain('Controlador:');
        expect(html).toContain('Transportes Exemplo Ltda');
        expect(html).toContain('https://app.exemplo.com/legal/privacy');
        expect(html).toContain('https://app.exemplo.com/legal/terms');
        expect(html).toContain('mailto:dpo@exemplo.com');
        expect(html).toContain('Código-fonte (AGPL)');
        expect(html).toContain('https://github.com/spiesdan/nexus-motorista/tree/abc1234');
        expect(html).not.toContain('login-with-sms');
        expect(html).not.toContain('Join code');
    });

    it('login é só e-mail+senha, sem OTP/SMS, reset, scan ou troca de servidor', () => {
        const html = renderWith(<LoginScreen initialView="signin" />);
        expect(html).toContain('type="email"');
        expect(html).toContain('type="password"');
        expect(html).toContain('Entrar');
        expect(html).not.toMatch(/código por SMS|Text me a code|Scan its QR|Join your organisation|Trocar servidor|Esqueci/i);
        expect(html).toContain('https://app.exemplo.com/legal/privacy');
        expect(html).toContain('https://github.com/spiesdan/nexus-motorista/tree/abc1234');
    });

    it('aviso de primeiro login traz fornecedor do software, retenção e foto opcional com ciência local', () => {
        const html = renderWith(<NoticeScreen />);
        expect(html).toContain('Antes de começar o seu turno');
        expect(html).toContain('O Nexus é o fornecedor do software');
        expect(html).toContain('90 dias após a conclusão da carga');
        expect(html).toContain('30 dias após expirar ou ser revogada');
        expect(html).toContain('A foto é opcional');
        expect(html).toContain('Entendi e continuar');
        expect(html).toContain('não é um consentimento');
        expect(html).toContain('Transportes Exemplo Ltda');
    });

    it('Sobre/Licenças tem versão+commit, licença AGPL, fonte exata, terceiros e controlador/DPO', () => {
        const html = renderWith(<AboutScreen onBack={() => undefined} />);
        expect(html).toContain('Sobre e licenças');
        expect(html).toContain('v0.1.0');
        expect(html).toContain('abc1234');
        expect(html).toContain('AGPL-3.0-or-later');
        expect(html).toContain('https://github.com/spiesdan/nexus-motorista/tree/abc1234');
        expect(html).toContain('Transportes Exemplo Ltda');
        expect(html).toContain('12.345.678/0001-90');
        expect(html).toContain('dpo@exemplo.com');
        expect(html).toContain('Maria DPO');
        expect(html).toContain('Font Awesome');
        expect(html).toContain('Geist');
        expect(html).toContain('OpenStreetMap');
        expect(html).toContain('O Nexus é o fornecedor do software');
        expect(html).toContain('https://app.exemplo.com/legal/privacy');
        expect(html).toContain('https://app.exemplo.com/legal/terms');
        expect(html).not.toContain(['fleet', 'base', '.io'].join(''));
    });

    it('Ajuda linka privacidade, DPO, suporte e código-fonte AGPL', () => {
        const html = renderWith(<HelpScreen onBack={() => undefined} />);
        expect(html).toContain('Como usar o app');
        expect(html).toMatch(/foto do comprovante é opcional/i);
        expect(html).toContain('mailto:dpo@exemplo.com');
        expect(html).toContain('https://app.exemplo.com/suporte');
        expect(html).toContain('Código-fonte (AGPL)');
    });

    it('mapa em fallback mostra faixa de degradação e não usa tiles OSM público padrão', () => {
        const html = renderWith(<MapView markers={[{ id: 's1', position: { latitude: -15.79, longitude: -47.88 }, label: 'Parada 1' }]} />);
        expect(html).toContain('data-provider="leaflet"');
        expect(html).toContain('Mapa simplificado: Google Maps indisponível');
        expect(html).toContain('Camada de ruas não configurada pelo operador.');
        expect(html).not.toContain('tile.openstreetmap.org');
    });
});
