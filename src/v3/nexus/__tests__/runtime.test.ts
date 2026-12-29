import { DEFAULT_RUNTIME_CONFIG, parseRuntimeConfig, NEXUS_BFF_BASE, NEXUS_RUNTIME_CONFIG_PATH, NEXUS_SOURCE_URL } from '../../config/runtime';

describe('runtime config do motorista', () => {
    it('aponta o config para o BFF do #1393 em /api/v1/expedicao/motorista-app', () => {
        expect(NEXUS_BFF_BASE).toBe('/api/v1/expedicao/motorista-app');
        expect(NEXUS_RUNTIME_CONFIG_PATH).toBe('/api/v1/expedicao/motorista-app/config');
    });

    it('normaliza envelope {data} e mantém white-label/controlador', () => {
        const cfg = parseRuntimeConfig({
            data: {
                app: { name: 'Transportes X', version: '1.2.3', commit: 'abc123', source_url: 'https://github.com/spiesdan/nexus-motorista' },
                branding: { name: 'Transportes X', primary: '#112233' },
                controller: { name: 'Transportes X Ltda', cnpj: '00.000.000/0001-00', dpo_email: 'dpo@x.invalid', privacy_url: 'https://x.invalid/privacidade' },
            },
        });
        expect(cfg.branding.name).toBe('Transportes X');
        expect(cfg.branding.primary).toBe('#112233');
        expect(cfg.controller.dpo_email).toBe('dpo@x.invalid');
        expect(cfg.controller.terms_url).toBeNull();
        expect(cfg.api_base).toBe('');
        expect(cfg.fixture).toBe(false);
    });

    it('descarta URLs não-http(s), cor inválida e campos livres', () => {
        const cfg = parseRuntimeConfig({
            branding: { name: 'X', primary: 'javascript:alert(1)', logo_url: 'javascript:alert(1)' },
            controller: { name: 'X', privacy_url: 'data:text/html,oi', terms_url: 'ftp://x' },
            app: { source_url: 'javascript:alert(1)' },
            token: 'deve-ser-ignorado',
        });
        expect(cfg.branding.primary).toBeNull();
        expect(cfg.branding.logo_url).toBeNull();
        expect(cfg.controller.privacy_url).toBeNull();
        expect(cfg.controller.terms_url).toBeNull();
        expect(cfg.app.source_url).toBe(NEXUS_SOURCE_URL);
        expect((cfg as unknown as Record<string, unknown>).token).toBeUndefined();
    });

    it('aceita o config real do BFF (source, fallback_tiles e aviso)', () => {
        const cfg = parseRuntimeConfig({
            data: {
                branding: { name: 'Nexus Staging', logo_url: null, primary: '#2563eb' },
                controller: { name: 'Controlador Sintético', privacy_url: 'https://x.invalid/privacidade', terms_url: 'https://x.invalid/termos', dpo_email: 'dpo@x.invalid' },
                maps: { provider: 'fallback', fallback_tiles: { light: 'https://tiles.invalid/light.png', dark: null } },
                aviso: { versao: 'lgpd-n1-2026-12-26', hash: 'a'.repeat(64), retencao: { posicao_dias: 90 } },
                source: { url: 'https://github.com/spiesdan/nexus-motorista', version: '0.2.0', commit: 'abc123' },
                api_base: '',
            },
        });
        expect(cfg.app.version).toBe('0.2.0');
        expect(cfg.app.commit).toBe('abc123');
        expect(cfg.maps?.tiles_light).toBe('https://tiles.invalid/light.png');
        expect(cfg.aviso?.versao).toBe('lgpd-n1-2026-12-26');
        expect(cfg.aviso?.hash).toBe('a'.repeat(64));
        expect(cfg.fixture).toBe(false);
    });

    it('payload inválido cai no default neutro sem controlador', () => {
        expect(parseRuntimeConfig(null)).toEqual(DEFAULT_RUNTIME_CONFIG);
    });
});
