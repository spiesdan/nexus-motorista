import {
    createFixtureFetch,
    FIXTURE_DRIVER,
    FIXTURE_MANIFEST_CONCLUIDA,
    FIXTURE_MANIFEST_EM_ROTA,
    FIXTURE_ORDER_1,
    FIXTURE_ORDER_3,
    FIXTURE_STOP_1,
    FIXTURE_TOKEN,
} from '../fixture';
import { MOTORISTA_API_BASE, MOTORISTA_ENDPOINTS } from '../endpoints';

const NOW = Date.parse('2026-12-27T12:00:00Z');
const AUTH = { Authorization: `Bearer ${FIXTURE_TOKEN}` };

function novo() {
    return createFixtureFetch(() => NOW);
}

function postJson(path: string, body: unknown, key?: string, auth = true): RequestInit {
    const headers: Record<string, string> = { ...(auth ? AUTH : {}), 'Content-Type': 'application/json' };
    if (key) headers['Idempotency-Key'] = key;
    return { method: 'POST', headers, body: JSON.stringify(body) };
}

describe('fixture determinística atrás do BFF #1393', () => {
    it('fala somente o prefixo novo /api/v1/expedicao/motorista-app e não monta o antigo', async () => {
        expect(MOTORISTA_API_BASE).toBe('/api/v1/expedicao/motorista-app');
        expect(MOTORISTA_ENDPOINTS.config).toBe('/api/v1/expedicao/motorista-app/config');
        expect(MOTORISTA_ENDPOINTS.login).toBe('/api/v1/expedicao/motorista-app/drivers/login');
        expect(MOTORISTA_ENDPOINTS.logout).toBe('/api/v1/expedicao/motorista-app/drivers/logout');
        expect(MOTORISTA_ENDPOINTS.me).toBe('/api/v1/expedicao/motorista-app/drivers/me');
        expect(MOTORISTA_ENDPOINTS.avisoCiencia).toBe('/api/v1/expedicao/motorista-app/avisos/ciencia');
        expect(MOTORISTA_ENDPOINTS.manifest('m1')).toBe('/api/v1/expedicao/motorista-app/manifests/m1');
        expect(MOTORISTA_ENDPOINTS.manifestRouteConfirm('m1')).toBe('/api/v1/expedicao/motorista-app/manifests/m1/route/confirm');
        expect(MOTORISTA_ENDPOINTS.manifestStop('s1')).toBe('/api/v1/expedicao/motorista-app/manifest-stops/s1');
        expect(MOTORISTA_ENDPOINTS.orderActivity('o1')).toBe('/api/v1/expedicao/motorista-app/orders/o1/update-activity');
        expect(MOTORISTA_ENDPOINTS.orderFail('o1')).toBe('/api/v1/expedicao/motorista-app/orders/o1/fail');
        expect(MOTORISTA_ENDPOINTS.orderCapturePhoto('o1')).toBe('/api/v1/expedicao/motorista-app/orders/o1/capture-photo');
        expect(MOTORISTA_ENDPOINTS.track('d1')).toBe('/api/v1/expedicao/motorista-app/drivers/d1/track');

        const fixture = novo();
        const antigo = await fixture('/api/v1/motorista-app/config', { headers: AUTH });
        expect(antigo.status).toBe(404);
        const bffAntigo = await fixture('/api/v1/expedicao-bff/motorista/config', { headers: AUTH });
        expect(bffAntigo.status).toBe(404);
    });

    it('config pública sem segredo e com aviso versao/hash/retencao', async () => {
        const fixture = novo();
        const r = await fixture(MOTORISTA_ENDPOINTS.config);
        expect(r.status).toBe(200);
        const body = await r.json();
        expect(body.data.fixture).toBe(true);
        expect(body.data.aviso.versao).toBeTruthy();
        expect(body.data.aviso.hash).toMatch(/^[0-9a-f]{64}$/);
        expect(body.data.aviso.retencao.posicao_dias).toBe(90);
        expect(JSON.stringify(body)).not.toMatch(/service_role|secret|password/i);
    });

    it('login válido devolve ndm_ com expiração <= 24h; inválido 401 uniforme', async () => {
        const fixture = novo();
        const ok = await fixture(MOTORISTA_ENDPOINTS.login, postJson(MOTORISTA_ENDPOINTS.login, { email: 'motorista@exemplo.invalid', password: 'senha-sintetica' }, undefined, false));
        expect(ok.status).toBe(201);
        const data = (await ok.json()).data;
        expect(data.token).toBe(FIXTURE_TOKEN);
        expect(Date.parse(data.expires_at) - NOW).toBeLessThanOrEqual(24 * 3600 * 1000);

        const bad = await fixture(MOTORISTA_ENDPOINTS.login, postJson(MOTORISTA_ENDPOINTS.login, { email: 'x@y.invalid', password: 'errada' }, undefined, false));
        expect(bad.status).toBe(401);
        expect((await bad.json()).error.code).toBe('invalid_credentials');
    });

    it('me/logout exigem bearer ndm_ válido', async () => {
        const fixture = novo();
        const noAuth = await fixture(MOTORISTA_ENDPOINTS.me);
        expect(noAuth.status).toBe(401);
        const me = await fixture(MOTORISTA_ENDPOINTS.me, { headers: AUTH });
        expect(me.status).toBe(200);
        expect((await me.json()).data.role).toBe('motorista');
        const out = await fixture(MOTORISTA_ENDPOINTS.logout, { method: 'POST', headers: AUTH });
        expect(out.status).toBe(200);
    });

    it('Minhas entregas, detalhe, rota e paradas vêm no envelope {data} e escopados ao motorista do token', async () => {
        const fixture = novo();
        const lista = await fixture(MOTORISTA_ENDPOINTS.manifestsDoMotorista(FIXTURE_DRIVER.id), { headers: AUTH });
        expect(lista.status).toBe(200);
        const listaBody = await lista.json();
        expect(listaBody.meta.total).toBe(2);
        expect(listaBody.data.map((m: { id: string }) => m.id)).toEqual([FIXTURE_MANIFEST_EM_ROTA, FIXTURE_MANIFEST_CONCLUIDA]);
        expect(listaBody.data[0].status_carga).toBe('em_rota');
        expect(listaBody.data[1].status_carga).toBe('concluida');

        const outro = await fixture(MOTORISTA_ENDPOINTS.manifestsDoMotorista('outro-motorista'), { headers: AUTH });
        expect(outro.status).toBe(404);

        const detalhe = await fixture(MOTORISTA_ENDPOINTS.manifest(FIXTURE_MANIFEST_EM_ROTA), { headers: AUTH });
        expect(detalhe.status).toBe(200);
        const detailBody = await detalhe.json();
        expect(detailBody.data.stops).toHaveLength(2);
        expect(detailBody.data.revision).toBe(3);
        expect(detailBody.data.stops[0].id).toBe(FIXTURE_STOP_1);

        const rota = await fixture(MOTORISTA_ENDPOINTS.manifestRoute(FIXTURE_MANIFEST_EM_ROTA), { headers: AUTH });
        expect(rota.status).toBe(200);
        const rotaBody = await rota.json();
        expect(rotaBody.data.polyline.length).toBeGreaterThan(1);
        expect(rotaBody.data.provider).toBe('fixture');

        const faltando = await fixture(MOTORISTA_ENDPOINTS.manifest('nao-existe'), { headers: AUTH });
        expect(faltando.status).toBe(404);
    });

    it('confirmar versão publicada exige Idempotency-Key, faz replay e devolve 409 em versão obsoleta', async () => {
        const fixture = novo();
        const path = MOTORISTA_ENDPOINTS.manifestRouteConfirm(FIXTURE_MANIFEST_EM_ROTA);
        const semChave = await fixture(path, { method: 'POST', headers: { ...AUTH, 'Content-Type': 'application/json' }, body: JSON.stringify({ versao: 3 }) });
        expect(semChave.status).toBe(422);

        const ok = await fixture(path, postJson(path, { versao: 3 }, 'cas-1'));
        expect(ok.status).toBe(200);
        expect((await ok.json()).data.rota_versao_confirmada).toBe(3);

        const replay = await fixture(path, postJson(path, { versao: 3 }, 'cas-1'));
        expect(replay.status).toBe(200);
        expect(replay.headers.get('Idempotency-Replayed')).toBe('true');

        const conflito = await fixture(path, postJson(path, { versao: 2 }, 'cas-1'));
        expect(conflito.status).toBe(409);
        expect((await conflito.json()).error.code).toBe('idempotency_conflict');

        const obsoleta = await fixture(path, postJson(path, { versao: 2 }, 'cas-2'));
        expect(obsoleta.status).toBe(409);
        expect((await obsoleta.json()).error.code).toBe('state_conflict');
    });

    it('Cheguei, Entregue sem foto, Devolver e Não entregue atualizam o pedido e respeitam 6 motivos/409', async () => {
        const fixture = novo();
        const chegada = await fixture(MOTORISTA_ENDPOINTS.manifestStop(FIXTURE_STOP_1), {
            method: 'PATCH',
            headers: { ...AUTH, 'Content-Type': 'application/json', 'Idempotency-Key': 'stop-1' },
            body: JSON.stringify({ status: 'arrived', ocorrido_em: '2026-12-27T11:55:00.000Z' }),
        });
        expect(chegada.status).toBe(200);
        const chegadaBody = await chegada.json();
        expect(chegadaBody.data.orders.find((o: { order_id: string }) => o.order_id === FIXTURE_ORDER_1).status).toBe('em_atendimento');

        const entregue = await fixture(MOTORISTA_ENDPOINTS.orderActivity(FIXTURE_ORDER_1), postJson(MOTORISTA_ENDPOINTS.orderActivity(FIXTURE_ORDER_1), { activity: 'entregue', ocorrido_em: '2026-12-27T11:56:00.000Z' }, 'entrega-1'));
        expect(entregue.status).toBe(200);
        expect((await entregue.json()).data.status).toBe('entregue');

        const detalhe = await (await fixture(MOTORISTA_ENDPOINTS.manifest(FIXTURE_MANIFEST_EM_ROTA), { headers: AUTH })).json();
        expect(detalhe.data.delivered_count).toBe(2);
        expect(detalhe.data.stops[0].orders[0].status).toBe('entregue');

        const motivoInvalido = await fixture(MOTORISTA_ENDPOINTS.orderFail(FIXTURE_ORDER_3), postJson(MOTORISTA_ENDPOINTS.orderFail(FIXTURE_ORDER_3), { motivo: 'sumiu' }, 'falha-inv'));
        expect(motivoInvalido.status).toBe(422);

        const devolvido = await fixture(MOTORISTA_ENDPOINTS.orderFail(FIXTURE_ORDER_3), postJson(MOTORISTA_ENDPOINTS.orderFail(FIXTURE_ORDER_3), { motivo: 'cliente_ausente', ocorrido_em: '2026-12-27T11:57:00.000Z' }, 'falha-1'));
        expect(devolvido.status).toBe(200);
        expect((await devolvido.json()).data.status).toBe('devolvido');

        const jaFinal = await fixture(MOTORISTA_ENDPOINTS.orderActivity(FIXTURE_ORDER_3), postJson(MOTORISTA_ENDPOINTS.orderActivity(FIXTURE_ORDER_3), { activity: 'entregue' }, 'entrega-final'));
        expect(jaFinal.status).toBe(409);

        const naoEntregue = await fixture(MOTORISTA_ENDPOINTS.orderActivity(FIXTURE_ORDER_1), postJson(MOTORISTA_ENDPOINTS.orderActivity(FIXTURE_ORDER_1), { activity: 'devolvido', motivo: 'recusado' }, 'nao-entregue'));
        expect(naoEntregue.status).toBe(409);
    });

    it('comprovante por foto opcional: captura base64, lista prova e recusa fora de rota/pedido final', async () => {
        const fixture = novo();
        const semFoto = await fixture(MOTORISTA_ENDPOINTS.orderCapturePhoto(FIXTURE_ORDER_3), postJson(MOTORISTA_ENDPOINTS.orderCapturePhoto(FIXTURE_ORDER_3), { photo: 'data:image/jpeg;base64,abc' }, 'foto-inv'));
        expect(semFoto.status).toBe(422);

        const foto = await fixture(MOTORISTA_ENDPOINTS.orderCapturePhoto(FIXTURE_ORDER_3), postJson(MOTORISTA_ENDPOINTS.orderCapturePhoto(FIXTURE_ORDER_3), { photo: 'aGVsbG8=' }, 'foto-1'));
        expect(foto.status).toBe(201);
        expect((await foto.json()).data.method).toBe('photo');

        const provas = await fixture(MOTORISTA_ENDPOINTS.orderProofs(FIXTURE_ORDER_3), { headers: AUTH });
        expect(provas.status).toBe(200);
        const provasBody = await provas.json();
        expect(provasBody.data).toHaveLength(1);
        expect(provasBody.data[0].url).toMatch(/^https:\/\//);

        const entrega = await fixture(MOTORISTA_ENDPOINTS.orderActivity(FIXTURE_ORDER_3), postJson(MOTORISTA_ENDPOINTS.orderActivity(FIXTURE_ORDER_3), { activity: 'entregue', proof_id: (await (await fixture(MOTORISTA_ENDPOINTS.orderProofs(FIXTURE_ORDER_3), { headers: AUTH })).json()).data[0].id }, 'entrega-com-foto'));
        expect(entrega.status).toBe(200);

        const depoisFinal = await fixture(MOTORISTA_ENDPOINTS.orderCapturePhoto(FIXTURE_ORDER_3), postJson(MOTORISTA_ENDPOINTS.orderCapturePhoto(FIXTURE_ORDER_3), { photo: 'aGVsbG8=' }, 'foto-2'));
        expect(depoisFinal.status).toBe(409);
    });

    it('GPS só aceita carga em rota e exige shipment_id se houver mais de uma', async () => {
        const fixture = novo();
        const errado = await fixture(MOTORISTA_ENDPOINTS.track('outro-driver'), postJson(MOTORISTA_ENDPOINTS.track('outro-driver'), { latitude: -26.9, longitude: -49.3 }, 'gps-0'));
        expect(errado.status).toBe(404);
        const ok = await fixture(MOTORISTA_ENDPOINTS.track(FIXTURE_DRIVER.id), postJson(MOTORISTA_ENDPOINTS.track(FIXTURE_DRIVER.id), { latitude: -26.9, longitude: -49.3, precisao_m: 12 }, 'gps-1'));
        expect(ok.status).toBe(200);
        expect((await ok.json()).data.shipment_id).toBe(FIXTURE_MANIFEST_EM_ROTA);
        const concluida = await fixture(MOTORISTA_ENDPOINTS.track(FIXTURE_DRIVER.id), postJson(MOTORISTA_ENDPOINTS.track(FIXTURE_DRIVER.id), { shipment_id: FIXTURE_MANIFEST_CONCLUIDA, latitude: -26.9, longitude: -49.3 }, 'gps-2'));
        expect(concluida.status).toBe(409);
    });

    it('ciência de aviso grava versao+hash+data/hora com Idempotency-Key e replay', async () => {
        const fixture = novo();
        const path = MOTORISTA_ENDPOINTS.avisoCiencia;
        const corpo = { versao: 'lgpd-n1-2026-12-26', hash: 'a'.repeat(64), ocorrido_em: '2026-12-27T11:50:00.000Z' };
        const semChave = await fixture(path, { method: 'POST', headers: { ...AUTH, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
        expect(semChave.status).toBe(422);
        const ok = await fixture(path, postJson(path, corpo, 'aviso-1'));
        expect(ok.status).toBe(201);
        const body = await ok.json();
        expect(body.data.driver_id).toBe(FIXTURE_DRIVER.id);
        expect(body.data.versao).toBe(corpo.versao);
        expect(body.data.reconhecido_em).toBe(new Date(NOW).toISOString());
        const replay = await fixture(path, postJson(path, corpo, 'aviso-1'));
        expect(replay.status).toBe(201);
        expect(replay.headers.get('Idempotency-Replayed')).toBe('true');
        const hashRuim = await fixture(path, postJson(path, { ...corpo, hash: 'curto' }, 'aviso-2'));
        expect(hashRuim.status).toBe(422);
    });
});
