/**
 * Fixture determinística do contrato N1 do motorista (dev/testes apenas).
 *
 * Fica ATRÁS do mesmo adapter/caminho `/api/v1/expedicao/motorista-app/**`: o
 * app nunca sabe se está falando com o BFF #1393 ou com a fixture. Produção
 * não habilita (`runtime.ts` força `fixture=false` fora de `__DEV__`). Dados
 * sintéticos; nenhum segredo real; `ndm_` montado em runtime para não parecer
 * credencial em varredura.
 */
import { MOTORISTA_API_BASE } from './endpoints';
import type { NexusRuntimeConfig } from '../config/runtime';
import { NEXUS_SOURCE_URL } from '../config/runtime';
import type { ManifestDetalhe, ManifestResumo, PedidoProjecao, RotaManifesto, StopManifesto } from './contract';

export const FIXTURE_TOKEN = ['ndm_', '00000000', '_', 'A'.repeat(43)].join('');
export const FIXTURE_DRIVER = {
    id: 'd0000000-0000-4000-8000-000000000001',
    nome: 'Motorista Sintético',
    user_id: 'u0000000-0000-4000-8000-000000000001',
    telefone: '+55 49 90000-0000',
};
export const FIXTURE_ORG = {
    id: 'o0000000-0000-4000-8000-000000000001',
    nome: 'Transportes Sintéticos Ltda',
    timezone: 'America/Sao_Paulo',
    locale: 'pt-BR',
};
export const FIXTURE_MANIFEST_EM_ROTA = 'a1000000-0000-4000-8000-000000000001';
export const FIXTURE_MANIFEST_CONCLUIDA = 'a1000000-0000-4000-8000-000000000002';
export const FIXTURE_STOP_1 = 'b1000000-0000-4000-8000-000000000001';
export const FIXTURE_STOP_2 = 'b1000000-0000-4000-8000-000000000002';
export const FIXTURE_ORDER_1 = 'c1000000-0000-4000-8000-000000000001';
export const FIXTURE_ORDER_2 = 'c1000000-0000-4000-8000-000000000002';
export const FIXTURE_ORDER_3 = 'c1000000-0000-4000-8000-000000000003';
export const FIXTURE_ORDER_HIST = 'c1000000-0000-4000-8000-000000000004';

const MOTIVOS = ['cliente_ausente', 'endereco_incorreto', 'recusado', 'estabelecimento_fechado', 'problema_no_pedido', 'outro'] as const;

export function fixtureConfig(): NexusRuntimeConfig {
    return {
        app: {
            name: 'Motorista Nexus',
            version: '0.2.0-fixture',
            commit: 'fixture',
            source_url: NEXUS_SOURCE_URL,
        },
        branding: { name: 'Motorista Nexus', logo_url: null, primary: '#2563eb' },
        controller: {
            name: 'Transportes Sintéticos Ltda',
            cnpj: '00.000.000/0001-00',
            dpo_email: 'privacidade@exemplo.invalid',
            dpo_name: 'Encarregado Sintético',
            privacy_url: 'https://exemplo.invalid/privacidade',
            terms_url: 'https://exemplo.invalid/termos',
            support_url: 'https://exemplo.invalid/ajuda',
        },
        maps: { provider: 'fallback', tiles_light: null, tiles_dark: null },
        aviso: { versao: 'lgpd-n1-2026-12-26', hash: 'f'.repeat(64), retencao: { posicao_dias: 90, credencial_dias: 30, ip_dias: 90, idempotencia_dias: 7 } },
        api_base: '',
        fixture: true,
    };
}

interface FixtureOrder {
    id: string;
    order_id: string;
    shipment_order_id: string;
    numero: number;
    status: string;
    total_cents: number;
    motivo?: string | null;
}

interface FixtureStop {
    id: string;
    sequence: number;
    place: StopManifesto['place'];
    orders: FixtureOrder[];
    itens: StopManifesto['itens'];
}

interface FixtureManifest {
    id: string;
    numero: number;
    status_carga: string;
    rota_versao: number;
    rota_versao_confirmada: number | null;
    rota_confirmada_em: string | null;
    started_at: string | null;
    finished_at: string | null;
    scheduled_date: string | null;
    placa: string | null;
    veiculo_tipo: string | null;
    motorista_nome: string;
    distancia_m: number | null;
    duracao_s: number | null;
    stops: FixtureStop[];
}

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers },
    });
}

function ok<T>(data: T, status = 200): { status: number; body: { data: T } } {
    return { status, body: { data } };
}

function erro(code: string, message: string, status: number): { status: number; body: { error: { code: string; message: string } } } {
    return { status, body: { error: { code, message } } };
}

function estadoInicial(): FixtureManifest[] {
    return [
        {
            id: FIXTURE_MANIFEST_EM_ROTA,
            numero: 12,
            status_carga: 'em_rota',
            rota_versao: 3,
            rota_versao_confirmada: null,
            rota_confirmada_em: null,
            started_at: '2026-12-27T10:00:00.000Z',
            finished_at: null,
            scheduled_date: '2026-12-27',
            placa: 'ABC1D23',
            veiculo_tipo: 'Van',
            motorista_nome: FIXTURE_DRIVER.nome,
            distancia_m: 12_500,
            duracao_s: 2_400,
            stops: [
                {
                    id: FIXTURE_STOP_1,
                    sequence: 1,
                    place: {
                        id: FIXTURE_STOP_1,
                        name: 'Cliente Sintético A',
                        address: 'Rua Sintética',
                        number: '100',
                        city: 'Blumenau',
                        province: 'SC',
                        postal_code: '89000-000',
                        phone: '+55 49 90000-0001',
                        location: { type: 'Point', coordinates: [-49.3, -26.9] },
                    },
                    orders: [
                        { id: FIXTURE_ORDER_1, order_id: FIXTURE_ORDER_1, shipment_order_id: 's1000000-0000-4000-8000-000000000001', numero: 101, status: 'na_carga', total_cents: 12_500 },
                        { id: FIXTURE_ORDER_2, order_id: FIXTURE_ORDER_2, shipment_order_id: 's1000000-0000-4000-8000-000000000002', numero: 102, status: 'entregue', total_cents: 8_900 },
                    ],
                    itens: [{ codigo: 'SKU-1', nome: 'Caixa sintética', quantidade: 2 }],
                },
                {
                    id: FIXTURE_STOP_2,
                    sequence: 2,
                    place: {
                        id: FIXTURE_STOP_2,
                        name: 'Cliente Sintético B',
                        address: 'Avenida de Teste',
                        number: '250',
                        city: 'Blumenau',
                        province: 'SC',
                        postal_code: '89000-001',
                        phone: null,
                        location: { type: 'Point', coordinates: [-49.28, -26.88] },
                    },
                    orders: [{ id: FIXTURE_ORDER_3, order_id: FIXTURE_ORDER_3, shipment_order_id: 's1000000-0000-4000-8000-000000000003', numero: 103, status: 'em_rota', total_cents: 5_400 }],
                    itens: [{ codigo: 'SKU-2', nome: 'Pacote sintético', quantidade: 1 }],
                },
            ],
        },
        {
            id: FIXTURE_MANIFEST_CONCLUIDA,
            numero: 11,
            status_carga: 'concluida',
            rota_versao: 2,
            rota_versao_confirmada: 2,
            rota_confirmada_em: '2026-12-26T09:00:00.000Z',
            started_at: '2026-12-26T08:00:00.000Z',
            finished_at: '2026-12-26T12:30:00.000Z',
            scheduled_date: '2026-12-26',
            placa: 'ABC1D23',
            veiculo_tipo: 'Van',
            motorista_nome: FIXTURE_DRIVER.nome,
            distancia_m: 8_200,
            duracao_s: 1_800,
            stops: [
                {
                    id: 'b1000000-0000-4000-8000-000000000003',
                    sequence: 1,
                    place: {
                        id: 'b1000000-0000-4000-8000-000000000003',
                        name: 'Cliente Histórico',
                        address: 'Rua do Histórico',
                        number: '10',
                        city: 'Blumenau',
                        province: 'SC',
                        postal_code: '89000-002',
                        phone: null,
                        location: { type: 'Point', coordinates: [-49.31, -26.91] },
                    },
                    orders: [{ id: FIXTURE_ORDER_HIST, order_id: FIXTURE_ORDER_HIST, shipment_order_id: 's1000000-0000-4000-8000-000000000004', numero: 90, status: 'entregue', total_cents: 3_300 }],
                    itens: [{ codigo: 'SKU-3', nome: 'Item histórico', quantidade: 1 }],
                },
            ],
        },
    ];
}

function statusDaParada(stop: FixtureStop): StopManifesto['status'] {
    const statuses = stop.orders.map((o) => o.status);
    if (statuses.some((s) => s === 'em_atendimento')) return 'arrived';
    if (statuses.length > 0 && statuses.every((s) => s === 'entregue' || s === 'devolvido')) return 'completed';
    return 'pending';
}

function resumoDe(m: FixtureManifest): ManifestResumo {
    const orders = m.stops.flatMap((s) => s.orders);
    const entregues = orders.filter((o) => o.status === 'entregue').length;
    const pendentes = orders.filter((o) => ['na_carga', 'em_rota', 'em_atendimento'].includes(o.status)).length;
    return {
        id: m.id,
        numero: m.numero,
        status: m.status_carga === 'em_rota' ? 'in_progress' : m.status_carga === 'concluida' ? 'completed' : 'active',
        status_carga: m.status_carga,
        revision: m.rota_versao,
        rota_versao_confirmada: m.rota_versao_confirmada,
        rota_confirmada_em: m.rota_confirmada_em,
        scheduled_date: m.scheduled_date,
        started_at: m.started_at,
        completed_at: m.finished_at,
        driver_id: FIXTURE_DRIVER.id,
        driver_name: m.motorista_nome,
        vehicle: m.placa ? { id: 'v0000000-0000-4000-8000-000000000001', placa: m.placa, tipo: m.veiculo_tipo } : null,
        total_distance_m: m.distancia_m,
        total_duration_s: m.duracao_s,
        stops_count: m.stops.length,
        orders_count: orders.length,
        delivered_count: entregues,
        pending_count: pendentes,
    };
}

function detalheDe(m: FixtureManifest): ManifestDetalhe {
    const stops: StopManifesto[] = m.stops.map((stop) => {
        const orders = stop.orders.map((o) => ({ id: o.id, order_id: o.order_id, shipment_order_id: o.shipment_order_id, numero: o.numero, status: o.status, total_cents: o.total_cents }));
        return {
            id: stop.id,
            sequence: stop.sequence,
            status: statusDaParada(stop),
            place: stop.place,
            orders,
            order: orders[0] ?? null,
            itens: stop.itens,
        };
    });
    return { ...resumoDe(m), stops };
}

function rotaDe(m: FixtureManifest): RotaManifesto {
    if (m.status_carga === 'concluida') {
        return { polyline: null, legs: [], distance_m: m.distancia_m, duration_s: m.duracao_s, provider: null, warnings: ['sem_rota_salva'] };
    }
    const polyline: [number, number][] = [
        [-49.31, -26.91],
        [-49.3, -26.9],
        [-49.29, -26.89],
        [-49.28, -26.88],
    ];
    return { polyline, legs: [], distance_m: m.distancia_m, duration_s: m.duracao_s, provider: 'fixture', warnings: [] };
}

/** Instala a fixture em `${prefix}` atrás do fetch global (somente dev/teste). */
export function createFixtureFetch(now: () => number = Date.now): typeof fetch {
    let manifests = estadoInicial();
    const provas = new Map<string, { id: string; order_id: string; created_at: string }>();
    const idem = new Map<string, { hash: string; status: number; body: unknown }>();

    const acharManifest = (id: string) => manifests.find((m) => m.id === id) ?? null;
    const acharParada = (stopId: string) => {
        for (const m of manifests) {
            const stop = m.stops.find((s) => s.id === stopId);
            if (stop) return { manifest: m, stop };
        }
        return null;
    };
    const acharPedido = (orderId: string) => {
        for (const m of manifests) {
            for (const stop of m.stops) {
                const order = stop.orders.find((o) => o.order_id === orderId);
                if (order) return { manifest: m, stop, order };
            }
        }
        return null;
    };

    return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        const fullPath = url.replace(/^https?:\/\/[^/]+/i, '');
        const [pathOnly, queryString = ''] = fullPath.split('?');
        const method = (init?.method ?? 'GET').toUpperCase();
        const headers = new Headers(init?.headers ?? {});
        const bearer = (() => {
            const auth = headers.get('Authorization') ?? '';
            return auth.startsWith('Bearer ') ? auth.slice(7) : '';
        })();
        const idempotencyKey = headers.get('Idempotency-Key')?.trim() ?? '';
        const agora = () => new Date(now()).toISOString();

        let body: unknown = undefined;
        if (init?.body !== undefined && init?.body !== null) {
            try {
                body = JSON.parse(String(init.body));
            } catch {
                return jsonResponse({ error: { code: 'validation_failed', message: 'JSON inválido.' } }, 422);
            }
        }

        const rel = pathOnly.startsWith(`${MOTORISTA_API_BASE}/`) ? pathOnly.slice(MOTORISTA_API_BASE.length) : null;
        if (!rel || rel === '/') {
            return jsonResponse({ error: { code: 'not_found', message: 'Recurso não encontrado.' } }, 404);
        }
        const segs = rel
            .slice(1)
            .split('/')
            .filter(Boolean)
            .map((s) => decodeURIComponent(s));

        // Rotas públicas: config e login.
        if (segs.length === 1 && segs[0] === 'config' && method === 'GET') {
            return jsonResponse({ data: fixtureConfig() }, 200, { 'Cache-Control': 'public, max-age=60' });
        }
        if (segs.length === 2 && segs[0] === 'drivers' && segs[1] === 'login' && method === 'POST') {
            const b = (body ?? {}) as { email?: string; password?: string };
            if (b.email === 'motorista@exemplo.invalid' && b.password === 'senha-sintetica') {
                const expires = new Date(now() + 12 * 60 * 60 * 1000).toISOString();
                return jsonResponse({ data: { token: FIXTURE_TOKEN, token_type: 'Bearer', expires_at: expires, driver: FIXTURE_DRIVER, organization: FIXTURE_ORG } }, 201);
            }
            return jsonResponse({ error: { code: 'invalid_credentials', message: 'E-mail ou senha inválidos.' } }, 401);
        }

        if (bearer !== FIXTURE_TOKEN) {
            return jsonResponse({ error: { code: 'unauthenticated', message: 'Credencial inválida.' } }, 401);
        }

        const mutate = (execute: (b: any) => { status: number; body: unknown }): Response => {
            if (!idempotencyKey || idempotencyKey.length > 200) {
                return jsonResponse({ error: { code: 'validation_failed', message: 'Informe Idempotency-Key (1 a 200 caracteres).' } }, 422);
            }
            const chave = `${method} ${pathOnly} ${idempotencyKey}`;
            const hash = JSON.stringify(body ?? null);
            const anterior = idem.get(chave);
            if (anterior) {
                if (anterior.hash !== hash) {
                    return jsonResponse({ error: { code: 'idempotency_conflict', message: 'A mesma Idempotency-Key foi usada com outro corpo.' } }, 409);
                }
                return jsonResponse(anterior.body, anterior.status, { 'Idempotency-Replayed': 'true' });
            }
            const out = execute(body ?? {});
            if (out.status >= 200 && out.status < 300) idem.set(chave, { hash, status: out.status, body: out.body });
            return jsonResponse(out.body, out.status);
        };

        // Sessão.
        if (segs.length === 2 && segs[0] === 'drivers' && segs[1] === 'me' && method === 'GET') {
            return jsonResponse({ data: { ...FIXTURE_DRIVER, organization: FIXTURE_ORG, role: 'motorista' } });
        }
        if (segs.length === 2 && segs[0] === 'drivers' && segs[1] === 'logout' && method === 'POST') {
            return jsonResponse({ data: { ok: true, revoked_at: agora() } });
        }

        // Minhas cargas.
        if (segs.length === 3 && segs[0] === 'drivers' && segs[2] === 'manifests' && method === 'GET') {
            if (segs[1] !== FIXTURE_DRIVER.id) return jsonResponse({ error: { code: 'not_found', message: 'Carga não encontrada.' } }, 404);
            const q = new URLSearchParams(queryString);
            const pagina = Math.max(1, Number.parseInt(q.get('pagina') ?? '1', 10) || 1);
            const limite = Math.min(50, Math.max(1, Number.parseInt(q.get('limite') ?? '30', 10) || 30));
            const todos = manifests.map(resumoDe);
            const inicio = (pagina - 1) * limite;
            const itens = todos.slice(inicio, inicio + limite);
            return jsonResponse({ data: itens, meta: { total: todos.length, pagina, limite, tem_mais: inicio + itens.length < todos.length } });
        }

        // GPS só em rota.
        if (segs.length === 3 && segs[0] === 'drivers' && segs[2] === 'track' && method === 'POST') {
            if (segs[1] !== FIXTURE_DRIVER.id) return jsonResponse({ error: { code: 'not_found', message: 'Motorista não encontrado.' } }, 404);
            return mutate((b) => {
                if (typeof b.latitude !== 'number' || typeof b.longitude !== 'number') return erro('validation_failed', 'Dados de posição inválidos.', 422);
                const emRota = manifests.filter((m) => m.status_carga === 'em_rota');
                if (b.shipment_id) {
                    const alvo = acharManifest(String(b.shipment_id));
                    if (!alvo) return erro('not_found', 'Carga não encontrada.', 404);
                    if (alvo.status_carga !== 'em_rota') return erro('state_conflict', 'A carga não está em rota.', 409);
                    return ok({ aceito: true, shipment_id: alvo.id });
                }
                if (emRota.length === 0) return erro('state_conflict', 'Nenhuma carga em rota.', 409);
                if (emRota.length > 1) return erro('state_conflict', 'Há mais de uma carga em rota: informe shipment_id da carga ativa.', 409);
                return ok({ aceito: true, shipment_id: emRota[0]!.id });
            });
        }

        // Detalhe, rota e confirmação CAS.
        if (segs[0] === 'manifests' && segs.length >= 2) {
            const manifest = acharManifest(segs[1]!);
            if (!manifest) return jsonResponse({ error: { code: 'not_found', message: 'Carga não encontrada.' } }, 404);
            if (segs.length === 2 && method === 'GET') return jsonResponse({ data: detalheDe(manifest) });
            if (segs.length === 3 && segs[2] === 'route' && method === 'GET') return jsonResponse({ data: rotaDe(manifest) });
            if (segs.length === 4 && segs[2] === 'route' && segs[3] === 'confirm' && method === 'POST') {
                return mutate((b) => {
                    if (!Number.isInteger(b.versao) || b.versao < 1) return erro('validation_failed', 'Versão inválida.', 422);
                    if (manifest.status_carga !== 'em_rota' || b.versao !== manifest.rota_versao) return erro('state_conflict', 'Essa versão não é mais a atual.', 409);
                    manifest.rota_versao_confirmada = b.versao;
                    manifest.rota_confirmada_em = agora();
                    return ok({ manifest_id: manifest.id, versao: manifest.rota_versao, rota_versao_confirmada: manifest.rota_versao_confirmada, rota_confirmada_em: manifest.rota_confirmada_em });
                });
            }
            return jsonResponse({ error: { code: 'n2_nao_habilitado', message: 'Disponível em fase posterior.' } }, 501);
        }

        // Cheguei na parada.
        if (segs.length === 2 && segs[0] === 'manifest-stops' && method === 'PATCH') {
            const found = acharParada(segs[1]!);
            if (!found) return jsonResponse({ error: { code: 'not_found', message: 'Parada não encontrada.' } }, 404);
            return mutate((b) => {
                if (b.status !== 'arrived') return erro('validation_failed', 'Status inválido: use arrived.', 422);
                if (found.manifest.status_carga !== 'em_rota') return erro('state_conflict', 'A carga não está em rota.', 409);
                for (const o of found.stop.orders) {
                    if (o.status === 'na_carga' || o.status === 'em_rota') o.status = 'em_atendimento';
                }
                const occurredAt = typeof b.ocorrido_em === 'string' ? b.ocorrido_em : agora();
                return ok({
                    manifest_id: found.manifest.id,
                    stop_id: found.stop.id,
                    status: 'arrived',
                    occurred_at: occurredAt,
                    orders: found.stop.orders.map((o) => ({ order_id: o.order_id, status: o.status })),
                });
            });
        }

        // Pedidos.
        if (segs.length === 1 && segs[0] === 'orders' && method === 'GET') {
            const projecoes: PedidoProjecao[] = [];
            for (const m of manifests) {
                for (const stop of m.stops) {
                    for (const o of stop.orders) {
                        const prova = provas.get(o.order_id);
                        projecoes.push({
                            order_id: o.order_id,
                            shipment_order_id: o.shipment_order_id,
                            shipment_id: m.id,
                            numero: o.numero,
                            cliente_nome: stop.place.name,
                            status: o.status,
                            endereco_entrega: stop.place.address,
                            total_cents: o.total_cents,
                            itens: stop.itens.map((i) => ({ produto_codigo: i.codigo, produto_nome: i.nome, quantidade: i.quantidade, preco_unit_cents: null })),
                            proof: prova ? { id: prova.id, created_at: prova.created_at } : null,
                        });
                    }
                }
            }
            return jsonResponse({ data: projecoes, meta: { total: projecoes.length, pagina: 1, limite: 50, tem_mais: false } });
        }
        if (segs[0] === 'orders' && segs.length >= 2) {
            const found = acharPedido(segs[1]!);
            if (!found) return jsonResponse({ error: { code: 'not_found', message: 'Pedido não encontrado.' } }, 404);
            if (segs.length === 2 && method === 'GET') {
                const prova = provas.get(found.order.order_id);
                return jsonResponse({
                    data: {
                        order_id: found.order.order_id,
                        shipment_order_id: found.order.shipment_order_id,
                        shipment_id: found.manifest.id,
                        numero: found.order.numero,
                        cliente_nome: found.stop.place.name,
                        status: found.order.status,
                        endereco_entrega: found.stop.place.address,
                        total_cents: found.order.total_cents,
                        itens: found.stop.itens.map((i) => ({ produto_codigo: i.codigo, produto_nome: i.nome, quantidade: i.quantidade, preco_unit_cents: null })),
                        proof: prova ? { id: prova.id, created_at: prova.created_at } : null,
                    } satisfies PedidoProjecao,
                });
            }
            if (segs.length === 3 && segs[2] === 'proofs' && method === 'GET') {
                const prova = provas.get(found.order.order_id);
                if (!prova) return jsonResponse({ data: [] });
                return jsonResponse({
                    data: [{ id: prova.id, order_id: prova.order_id, method: 'photo', created_at: prova.created_at, url: `https://exemplo.invalid/comprovante/${found.order.order_id}`, url_expira_em: new Date(now() + 300_000).toISOString() }],
                });
            }
            if (segs.length === 3 && segs[2] === 'update-activity' && method === 'POST') {
                return mutate((b) => {
                    const bruto = String(b.activity ?? b.status ?? '');
                    const status = bruto === 'em_atendimento' || bruto === 'arrived' ? 'em_atendimento' : bruto === 'entregue' || bruto === 'completed' || bruto === 'delivered' ? 'entregue' : bruto === 'devolvido' ? 'devolvido' : null;
                    if (!status) return erro('validation_failed', 'Atividade inválida.', 422);
                    if (found.manifest.status_carga !== 'em_rota') return erro('state_conflict', 'A carga não está em rota.', 409);
                    if (status === 'devolvido' && !MOTIVOS.includes(b.motivo)) return erro('validation_failed', 'Devolução pede o motivo.', 422);
                    if (status === 'entregue' && found.order.status === 'devolvido') return erro('state_conflict', 'Este pedido já foi devolvido.', 409);
                    if (status === 'devolvido' && found.order.status === 'entregue') return erro('state_conflict', 'Este pedido já foi entregue.', 409);
                    found.order.status = status;
                    if (status === 'devolvido') found.order.motivo = String(b.motivo);
                    return ok({
                        order_id: found.order.order_id,
                        shipment_order_id: found.order.shipment_order_id,
                        shipment_id: found.manifest.id,
                        status,
                        ocorrido_em: typeof b.ocorrido_em === 'string' ? b.ocorrido_em : agora(),
                        ...(status === 'entregue' ? { proof_id: b.proof_id ?? null } : {}),
                        ...(status === 'devolvido' ? { motivo: found.order.motivo ?? null } : {}),
                    });
                });
            }
            if (segs.length === 3 && segs[2] === 'fail' && method === 'POST') {
                return mutate((b) => {
                    const motivo = b.motivo ?? b.reason;
                    if (!MOTIVOS.includes(motivo)) return erro('validation_failed', 'Informe um motivo de devolução válido.', 422);
                    if (found.manifest.status_carga !== 'em_rota') return erro('state_conflict', 'A carga não está em rota.', 409);
                    if (found.order.status === 'entregue') return erro('state_conflict', 'Este pedido já foi entregue.', 409);
                    found.order.status = 'devolvido';
                    found.order.motivo = motivo;
                    return ok({ order_id: found.order.order_id, shipment_order_id: found.order.shipment_order_id, shipment_id: found.manifest.id, status: 'devolvido', motivo, ocorrido_em: typeof b.ocorrido_em === 'string' ? b.ocorrido_em : agora() });
                });
            }
            if (segs.length === 3 && segs[2] === 'capture-photo' && method === 'POST') {
                return mutate((b) => {
                    const b64 = typeof b.photo === 'string' ? b.photo : Array.isArray(b.photos) && b.photos.length === 1 ? b.photos[0] : b.foto_base64;
                    if (typeof b64 !== 'string' || !b64 || /^data:/i.test(b64) || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) {
                        return erro('validation_failed', 'Foto em base64 inválida (sem data URI).', 422);
                    }
                    if (found.manifest.status_carga !== 'em_rota') return erro('state_conflict', 'A carga não está em rota.', 409);
                    if (found.order.status === 'entregue' || found.order.status === 'devolvido') return erro('state_conflict', 'Pedido já finalizado.', 409);
                    const prova = { id: 'p1000000-0000-4000-8000-000000000001', order_id: found.order.order_id, created_at: agora() };
                    provas.set(found.order.order_id, prova);
                    return ok({ ...prova, shipment_id: found.manifest.id, method: 'photo' }, 201);
                });
            }
            return jsonResponse({ error: { code: 'n2_nao_habilitado', message: 'Disponível em fase posterior.' } }, 501);
        }

        // Ciência de aviso.
        if (segs.length === 2 && segs[0] === 'avisos' && segs[1] === 'ciencia' && method === 'POST') {
            return mutate((b) => {
                if (typeof b.versao !== 'string' || !b.versao.trim() || b.versao.length > 80) return erro('validation_failed', 'Dados inválidos.', 422);
                if (typeof b.hash !== 'string' || !/^[0-9a-f]{64}$/.test(b.hash)) return erro('validation_failed', 'Dados inválidos.', 422);
                const reconhecidoEm = agora();
                const ocorridoEm = typeof b.ocorrido_em === 'string' && b.ocorrido_em ? b.ocorrido_em : reconhecidoEm;
                return ok({ driver_id: FIXTURE_DRIVER.id, versao: b.versao, hash: b.hash, ocorrido_em: ocorridoEm, reconhecido_em: reconhecidoEm }, 201);
            });
        }

        return jsonResponse({ error: { code: 'not_found', message: 'Recurso não encontrado.' } }, 404);
    };
}

/** Troca o fetch global pela fixture (usar só em desenvolvimento/teste). */
export function installFixtureFetch(): void {
    if (typeof globalThis.fetch === 'function' && (globalThis.fetch as { __nexusFixture?: boolean }).__nexusFixture) return;
    const fixture = createFixtureFetch();
    (fixture as { __nexusFixture?: boolean }).__nexusFixture = true;
    globalThis.fetch = fixture;
}
