import { createFixtureFetch, FIXTURE_TOKEN } from '../fixture';
import { MOTORISTA_ENDPOINTS } from '../endpoints';

describe('fixture determinística atrás do BFF', () => {
    const fetchImpl = createFixtureFetch(() => Date.parse('2026-12-27T12:00:00Z'));

    it('fala somente o prefixo real do BFF na main (/api/v1/motorista-app)', async () => {
        expect(MOTORISTA_ENDPOINTS).toEqual({
            config: '/api/v1/motorista-app/config',
            login: '/api/v1/motorista-app/drivers/login',
            logout: '/api/v1/motorista-app/drivers/logout',
            me: '/api/v1/motorista-app/drivers/me',
        });
        const antigo = await fetchImpl('/api/v1/expedicao-bff/motorista/config', { headers: { Authorization: `Bearer ${FIXTURE_TOKEN}` } });
        expect(antigo.status).toBe(404);
    });

    it('config pública sem segredo', async () => {
        const r = await fetchImpl('/api/v1/motorista-app/config');
        expect(r.status).toBe(200);
        const body = await r.json();
        expect(body.data.fixture).toBe(true);
        expect(JSON.stringify(body)).not.toMatch(/service_role|secret|password/i);
    });

    it('login válido devolve ndm_ com expiração <= 24h; inválido 401 uniforme', async () => {
        const ok = await fetchImpl('/api/v1/motorista-app/drivers/login', { method: 'POST', body: JSON.stringify({ email: 'motorista@exemplo.invalid', password: 'senha-sintetica' }) });
        const data = (await ok.json()).data;
        expect(data.token).toBe(FIXTURE_TOKEN);
        expect(Date.parse(data.expires_at) - Date.parse('2026-12-27T12:00:00Z')).toBeLessThanOrEqual(24 * 3600 * 1000);

        const bad = await fetchImpl('/api/v1/motorista-app/drivers/login', { method: 'POST', body: JSON.stringify({ email: 'x@y.invalid', password: 'errada' }) });
        expect(bad.status).toBe(401);
        expect((await bad.json()).error.code).toBe('invalid_credentials');
    });

    it('me/logout exigem bearer ndm_ válido', async () => {
        const noAuth = await fetchImpl('/api/v1/motorista-app/drivers/me');
        expect(noAuth.status).toBe(401);
        const me = await fetchImpl('/api/v1/motorista-app/drivers/me', { headers: { Authorization: `Bearer ${FIXTURE_TOKEN}` } });
        expect(me.status).toBe(200);
        expect((await me.json()).data.role).toBe('motorista');
        const out = await fetchImpl('/api/v1/motorista-app/drivers/logout', { method: 'POST', headers: { Authorization: `Bearer ${FIXTURE_TOKEN}` } });
        expect(out.status).toBe(200);
    });
});
