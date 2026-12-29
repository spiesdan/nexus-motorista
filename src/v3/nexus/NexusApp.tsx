/**
 * App do motorista Nexus (PR-B) sobre a base limpa v3.0.10.
 *
 * Fala somente o BFF do motorista em `/api/v1/expedicao/motorista-app/**`
 * (PR #1393): `ndm_` só em memória/sessionStorage, envelope `{ data }`,
 * white-label/LGPD vindos do config público e oferta "Código-fonte (AGPL)"
 * única no rodapé. Jornadas N1: ciência de aviso, turno, Minhas entregas,
 * rota/paradas com confirmação de versão (CAS/409), ações Cheguei/Entregue/
 * Devolver/Não entregue (foto opcional online), fila offline com retry
 * idempotente e GPS somente em carga `em_rota`.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { NexusRuntimeConfig } from '../config/runtime';
import { clearCredential, describeSignedOut, readCredential, saveCredential, type NexusCredential, type NexusSignedOutReason } from '../session/nexusSession';
import { MOTORISTA_ENDPOINTS } from './endpoints';
import { LegalFooter } from './legal';
import { ApiError, capturarFotoDoPedido, loginMotorista, novoIdempotencyKey, obterManifesto, obterManifestos, obterRotaDoManifesto, requestJson } from './api';
import { ROTULO_MOTIVO, type ManifestDetalhe, type ManifestResumo, type MotivoDevolucao, type RotaManifesto } from './contract';
import { ShiftScreen } from './ShiftScreen';
import { DeliveriesScreen } from './DeliveriesScreen';
import { ManifestScreen } from './ManifestScreen';
import { StopScreen } from './StopScreen';
import { prepararFotoBase64 } from './photo';
import { mutationQueue, type QueueSnapshot } from './offlineQueue';
import { QueuePanel } from './QueuePanel';
import { NoticeGate } from './NoticeGate';
import { GpsControl, type GpsSample } from './GpsControl';
import { avisoFoiAceito, limparAvisosAceitos, marcarAvisoAceito } from './notice';
import { clearResponseCache } from '../data/responseCache';
import { orderStore } from '../data/orderStore';
import { manifestStore } from '../data/manifestStore';

const NDM_RE = /^ndm_[0-9a-f]{8}_[A-Za-z0-9_-]{43}$/;
const MAX_TTL_MS = 24 * 60 * 60 * 1000;

type View = 'turno' | 'entregas' | 'historico' | 'detalhe';

interface Mutacao {
    method: 'POST' | 'PATCH';
    path: string;
    body: unknown;
    label: string;
}

function isCredential(value: unknown): value is NexusCredential {
    if (!value || typeof value !== 'object') return false;
    const c = value as Partial<NexusCredential>;
    if (typeof c.token !== 'string' || !NDM_RE.test(c.token)) return false;
    if (typeof c.expires_at !== 'string') return false;
    const exp = Date.parse(c.expires_at);
    if (!Number.isFinite(exp) || exp <= Date.now()) return false;
    if (exp - Date.now() > MAX_TTL_MS + 5 * 60 * 1000) return false;
    return true;
}

function mensagemDeErro(err: unknown, padrao: string): string {
    if (err instanceof ApiError) return err.message || padrao;
    if (err instanceof Error) return err.message || padrao;
    return padrao;
}

export interface NexusAppProps {
    config: NexusRuntimeConfig;
}

export function NexusApp({ config }: NexusAppProps) {
    const [credential, setCredential] = useState<NexusCredential | null>(() => readCredential());
    const [reason, setReason] = useState<NexusSignedOutReason>(null);
    const [theme, setTheme] = useState<'system' | 'light' | 'dark'>('system');
    const [view, setView] = useState<View>('turno');
    const [filtroEntregas, setFiltroEntregas] = useState<'ativas' | 'historico'>('ativas');
    const [manifests, setManifests] = useState<ManifestResumo[]>([]);
    const [loadingManifests, setLoadingManifests] = useState(false);
    const [manifestsError, setManifestsError] = useState<string | null>(null);
    const [selectedManifestId, setSelectedManifestId] = useState<string | null>(null);
    const [manifestDetalhe, setManifestDetalhe] = useState<ManifestDetalhe | null>(null);
    const [rota, setRota] = useState<RotaManifesto | null>(null);
    const [loadingDetalhe, setLoadingDetalhe] = useState(false);
    const [detalheError, setDetalheError] = useState<string | null>(null);
    const [confirming, setConfirming] = useState(false);
    const [confirmError, setConfirmError] = useState<string | null>(null);
    const [confirmOk, setConfirmOk] = useState<string | null>(null);
    const [stopSelecionadaId, setStopSelecionadaId] = useState<string | null>(null);
    const [online, setOnline] = useState<boolean>(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
    const [actionBusy, setActionBusy] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const [actionOk, setActionOk] = useState<string | null>(null);
    const [queueSnapshot, setQueueSnapshot] = useState<QueueSnapshot>(() => mutationQueue.snapshot());
    const [filaAberta, setFilaAberta] = useState(false);
    const [avisoAceito, setAvisoAceito] = useState(false);
    const [noticeQueued, setNoticeQueued] = useState(false);
    const viewAntesDetalhe = useRef<View>('turno');

    useEffect(() => {
        if (typeof document === 'undefined') return;
        if (theme === 'system') document.documentElement.removeAttribute('data-theme');
        else document.documentElement.setAttribute('data-theme', theme);
    }, [theme]);

    useEffect(() => {
        if (typeof document !== 'undefined' && config.branding.name) {
            document.title = config.branding.name;
        }
    }, [config.branding.name]);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const ficouOnline = () => setOnline(true);
        const ficouOffline = () => setOnline(false);
        window.addEventListener('online', ficouOnline);
        window.addEventListener('offline', ficouOffline);
        return () => {
            window.removeEventListener('online', ficouOnline);
            window.removeEventListener('offline', ficouOffline);
        };
    }, []);

    useEffect(() => mutationQueue.subscribe((snapshot) => setQueueSnapshot(snapshot)), []);

    const encerrarSessaoLocal = useCallback((why: NexusSignedOutReason) => {
        clearCredential();
        clearResponseCache();
        orderStore.clear();
        manifestStore.clear();
        limparAvisosAceitos();
        setAvisoAceito(false);
        setNoticeQueued(false);
        setCredential(null);
        setManifests([]);
        setManifestsError(null);
        setManifestDetalhe(null);
        setRota(null);
        setDetalheError(null);
        setConfirmError(null);
        setConfirmOk(null);
        setStopSelecionadaId(null);
        setActionBusy(null);
        setActionError(null);
        setActionOk(null);
        setSelectedManifestId(null);
        setView('turno');
        setReason(why);
        setQueueSnapshot(mutationQueue.snapshot());
    }, []);

    const trataErroDeSessao = useCallback(
        (err: unknown): boolean => {
            if (!(err instanceof ApiError)) return false;
            if (err.status === 401) {
                mutationQueue.pause();
                encerrarSessaoLocal('expirada');
                return true;
            }
            if (err.status === 403) {
                mutationQueue.pause();
                encerrarSessaoLocal('revogada');
                return true;
            }
            return false;
        },
        [encerrarSessaoLocal]
    );

    useEffect(() => {
        mutationQueue.setSender(async (item) => {
            const current = readCredential();
            const token = current?.token;
            if (!token) return { ok: false, status: 401, message: 'Sessão expirada.', code: 'unauthenticated' };
            try {
                await requestJson(item.path, { method: item.method, body: item.body, token, idempotencyKey: item.idempotencyKey });
                return { ok: true };
            } catch (err) {
                if (err instanceof ApiError) {
                    if (err.status === 401) {
                        mutationQueue.pause();
                        encerrarSessaoLocal('expirada');
                    } else if (err.status === 403) {
                        mutationQueue.pause();
                        encerrarSessaoLocal('revogada');
                    }
                    return { ok: false, status: err.status, message: err.message, code: err.code };
                }
                return { ok: false, message: 'Sem conexão com o servidor.' };
            }
        });
    }, [encerrarSessaoLocal]);

    const loadManifests = useCallback(async () => {
        const current = readCredential() ?? credential;
        const driverId = current?.driver?.id;
        if (!current || !driverId) return;
        setLoadingManifests(true);
        setManifestsError(null);
        try {
            const { itens } = await obterManifestos(current.token, driverId, { pagina: 1, limite: 30 });
            setManifests(itens);
        } catch (err) {
            if (trataErroDeSessao(err)) return;
            setManifestsError(mensagemDeErro(err, 'Não foi possível carregar suas cargas agora. Tente novamente.'));
        } finally {
            setLoadingManifests(false);
        }
    }, [credential, trataErroDeSessao]);

    useEffect(() => {
        if (!credential?.driver?.id) return;
        void loadManifests();
        const refresh = setInterval(() => void loadManifests(), 60_000);
        return () => clearInterval(refresh);
    }, [credential?.driver?.id, loadManifests]);

    const carregarDetalhe = useCallback(
        async (id: string) => {
            const current = readCredential() ?? credential;
            if (!current) return;
            setLoadingDetalhe(true);
            setDetalheError(null);
            try {
                const [detalhe, rotaCarregada] = await Promise.all([
                    obterManifesto(current.token, id),
                    obterRotaDoManifesto(current.token, id).catch((err) => {
                        if (err instanceof ApiError && (err.status === 401 || err.status === 403 || err.status === 404)) throw err;
                        return null;
                    }),
                ]);
                setManifestDetalhe(detalhe);
                setRota(rotaCarregada);
            } catch (err) {
                if (trataErroDeSessao(err)) return;
                setManifestDetalhe(null);
                setRota(null);
                setDetalheError(mensagemDeErro(err, 'Não foi possível carregar a carga agora. Tente novamente.'));
            } finally {
                setLoadingDetalhe(false);
            }
        },
        [credential, trataErroDeSessao]
    );

    useEffect(() => {
        if (view !== 'detalhe' || !selectedManifestId || !credential) return;
        setConfirmError(null);
        setConfirmOk(null);
        void carregarDetalhe(selectedManifestId);
    }, [view, selectedManifestId, credential, carregarDetalhe]);

    const executarMutacao = useCallback(
        async (input: Mutacao): Promise<{ queued: boolean; data?: unknown }> => {
            const current = readCredential() ?? credential;
            const ownerId = current?.driver?.id;
            if (!current || !ownerId) throw new ApiError('Sua sessão expirou. Entre novamente para continuar.', 401, false, 'unauthenticated');
            const idempotencyKey = novoIdempotencyKey();
            const enfileirar = (): { queued: true } => {
                mutationQueue.enqueue({ method: input.method, path: input.path, body: input.body, label: input.label, ownerId, idempotencyKey });
                return { queued: true };
            };
            if (typeof navigator !== 'undefined' && navigator.onLine === false) return enfileirar();
            try {
                const res = await requestJson(input.path, { method: input.method, body: input.body, token: current.token, idempotencyKey });
                return { queued: false, data: res.data };
            } catch (err) {
                if (err instanceof ApiError && err.isTransport) return enfileirar();
                throw err;
            }
        },
        [credential]
    );

    const flushQueue = useCallback(async () => {
        const current = readCredential() ?? credential;
        const driverId = current?.driver?.id;
        if (!current || !driverId) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        mutationQueue.setOwner(driverId);
        mutationQueue.resume();
        const antes = mutationQueue.snapshot().pendingCount;
        await mutationQueue.flush();
        const depois = mutationQueue.snapshot().pendingCount;
        if (depois < antes) {
            void loadManifests();
            if (selectedManifestId) void carregarDetalhe(selectedManifestId);
        }
    }, [credential, selectedManifestId, loadManifests, carregarDetalhe]);

    useEffect(() => {
        if (!credential?.driver?.id) return;
        mutationQueue.setOwner(credential.driver.id);
        mutationQueue.resume();
        void flushQueue();
        const aoVoltarOnline = () => void flushQueue();
        window.addEventListener('online', aoVoltarOnline);
        const timer = setInterval(() => {
            if (typeof navigator === 'undefined' || navigator.onLine !== false) void flushQueue();
        }, 20_000);
        return () => {
            window.removeEventListener('online', aoVoltarOnline);
            clearInterval(timer);
        };
    }, [credential?.driver?.id, flushQueue]);

    useEffect(() => {
        if (!credential?.driver?.id) {
            setAvisoAceito(false);
            return;
        }
        if (!config.aviso) {
            setAvisoAceito(true);
            return;
        }
        setNoticeQueued(false);
        setAvisoAceito(avisoFoiAceito(credential.driver.id, config.aviso));
    }, [credential?.driver?.id, config.aviso]);

    useEffect(() => {
        if (!credential) return;
        const timer = setInterval(() => {
            const exp = Date.parse(credential.expires_at);
            if (!Number.isFinite(exp) || exp <= Date.now()) {
                mutationQueue.pause();
                encerrarSessaoLocal('expirada');
            }
        }, 15_000);
        return () => clearInterval(timer);
    }, [credential, encerrarSessaoLocal]);

    const aceitarAviso = useCallback(async () => {
        const current = readCredential() ?? credential;
        const aviso = config.aviso;
        const driverId = current?.driver?.id;
        if (!current || !driverId || !aviso) {
            setAvisoAceito(true);
            return;
        }
        try {
            const res = await executarMutacao({
                method: 'POST',
                path: MOTORISTA_ENDPOINTS.avisoCiencia,
                body: { versao: aviso.versao, hash: aviso.hash, ocorrido_em: new Date().toISOString() },
                label: `Ciência do aviso ${aviso.versao}`,
            });
            marcarAvisoAceito(driverId, aviso);
            setNoticeQueued(res.queued);
            setAvisoAceito(true);
            if (!res.queued) void flushQueue();
        } catch (err) {
            if (trataErroDeSessao(err)) return;
            throw err;
        }
    }, [credential, config.aviso, executarMutacao, trataErroDeSessao, flushQueue]);

    const confirmarRota = useCallback(async () => {
        const current = readCredential() ?? credential;
        if (!current || !selectedManifestId || !manifestDetalhe) return;
        const id = selectedManifestId;
        const versao = manifestDetalhe.revision;
        setConfirming(true);
        setConfirmError(null);
        setConfirmOk(null);
        try {
            const res = await executarMutacao({
                method: 'POST',
                path: MOTORISTA_ENDPOINTS.manifestRouteConfirm(id),
                body: { versao },
                label: `Confirmar versão v${versao} da rota`,
            });
            if (res.queued) {
                setConfirmOk(`Sem conexão: confirmação da versão v${versao} salva na fila do aparelho. Será enviada com a mesma chave quando o sinal voltar.`);
                return;
            }
            setConfirmOk(`Versão v${versao} confirmada. A rota publicada está alinhada com este aparelho.`);
            await carregarDetalhe(id);
            void loadManifests();
        } catch (err) {
            if (trataErroDeSessao(err)) return;
            if (err instanceof ApiError && err.status === 409) {
                setConfirmError('A rota mudou no servidor (409). Atualizamos a carga; confira a nova versão e confirme de novo.');
                await carregarDetalhe(id);
                void loadManifests();
            } else {
                setConfirmError(mensagemDeErro(err, 'Não foi possível confirmar a versão agora. Tente novamente.'));
            }
        } finally {
            setConfirming(false);
        }
    }, [credential, selectedManifestId, manifestDetalhe, executarMutacao, carregarDetalhe, loadManifests, trataErroDeSessao]);

    const registrarChegada = useCallback(
        async (stopId: string): Promise<boolean> => {
            const current = readCredential() ?? credential;
            const manifestId = selectedManifestId;
            if (!current || !manifestId) return false;
            setActionBusy(`chegada:${stopId}`);
            setActionError(null);
            setActionOk(null);
            try {
                const res = await executarMutacao({
                    method: 'PATCH',
                    path: MOTORISTA_ENDPOINTS.manifestStop(stopId),
                    body: { status: 'arrived', ocorrido_em: new Date().toISOString() },
                    label: 'Chegada na parada',
                });
                if (res.queued) {
                    setActionOk('Sem conexão: chegada salva na fila do aparelho. Será enviada com a mesma chave quando o sinal voltar.');
                    return true;
                }
                setActionOk('Chegada registrada nesta parada.');
                await carregarDetalhe(manifestId);
                void loadManifests();
                return true;
            } catch (err) {
                if (trataErroDeSessao(err)) return false;
                if (err instanceof ApiError && (err.status === 409 || err.status === 404)) {
                    setActionError(`${err.message || 'O estado da carga mudou.'} Atualizamos os dados; confira antes de tentar de novo.`);
                    await carregarDetalhe(manifestId);
                    void loadManifests();
                } else {
                    setActionError(mensagemDeErro(err, 'Não foi possível registrar a chegada agora. Tente novamente.'));
                }
                return false;
            } finally {
                setActionBusy(null);
            }
        },
        [credential, selectedManifestId, executarMutacao, carregarDetalhe, loadManifests, trataErroDeSessao]
    );

    const entregarPedido = useCallback(
        async (orderId: string, opts: { foto: File | null }): Promise<boolean> => {
            const current = readCredential() ?? credential;
            const manifestId = selectedManifestId;
            if (!current || !manifestId) return false;
            setActionError(null);
            setActionOk(null);
            try {
                let proofId: string | undefined;
                if (opts.foto) {
                    if (!online) {
                        setActionError('Sem conexão: a foto precisa de internet. Você pode entregar sem foto ou tentar quando o sinal voltar.');
                        return false;
                    }
                    setActionBusy(`foto:${orderId}`);
                    const base64 = await prepararFotoBase64(opts.foto);
                    const prova = await capturarFotoDoPedido(current.token, orderId, { photo: base64 });
                    proofId = typeof prova.id === 'string' ? prova.id : undefined;
                }
                setActionBusy(`entregue:${orderId}`);
                const res = await executarMutacao({
                    method: 'POST',
                    path: MOTORISTA_ENDPOINTS.orderActivity(orderId),
                    body: {
                        activity: 'entregue',
                        ocorrido_em: new Date().toISOString(),
                        ...(proofId ? { proof_id: proofId } : {}),
                    },
                    label: opts.foto ? 'Entrega com comprovante por foto' : 'Entrega sem foto',
                });
                if (res.queued) {
                    setActionOk(opts.foto ? 'Sem conexão: a foto já foi enviada; a confirmação da entrega ficou na fila do aparelho com a mesma chave.' : 'Sem conexão: entrega sem foto salva na fila do aparelho. Será enviada com a mesma chave quando o sinal voltar.');
                    return true;
                }
                setActionOk(opts.foto ? 'Entrega registrada com comprovante por foto.' : 'Entrega registrada sem foto.');
                await carregarDetalhe(manifestId);
                void loadManifests();
                return true;
            } catch (err) {
                if (trataErroDeSessao(err)) return false;
                if (err instanceof ApiError && err.isTransport) {
                    setActionError('Sem conexão: não foi possível enviar a foto. Você pode entregar sem foto ou tentar quando o sinal voltar.');
                } else if (err instanceof ApiError && (err.status === 409 || err.status === 404)) {
                    setActionError(`${err.message || 'O estado da carga ou do pedido mudou.'} Atualizamos os dados; confira antes de tentar de novo.`);
                    await carregarDetalhe(manifestId);
                    void loadManifests();
                } else {
                    setActionError(mensagemDeErro(err, 'Não foi possível registrar a entrega agora. Tente novamente.'));
                }
                return false;
            } finally {
                setActionBusy(null);
            }
        },
        [credential, selectedManifestId, online, executarMutacao, carregarDetalhe, loadManifests, trataErroDeSessao]
    );

    const devolverPedido = useCallback(
        async (orderId: string, motivo: MotivoDevolucao): Promise<boolean> => {
            const current = readCredential() ?? credential;
            const manifestId = selectedManifestId;
            if (!current || !manifestId) return false;
            setActionBusy(`devolver:${orderId}`);
            setActionError(null);
            setActionOk(null);
            try {
                const res = await executarMutacao({
                    method: 'POST',
                    path: MOTORISTA_ENDPOINTS.orderFail(orderId),
                    body: { motivo, ocorrido_em: new Date().toISOString() },
                    label: `Devolução de pedido (${ROTULO_MOTIVO[motivo]})`,
                });
                if (res.queued) {
                    setActionOk('Sem conexão: devolução salva na fila do aparelho. Será enviada com a mesma chave quando o sinal voltar.');
                    return true;
                }
                setActionOk(`Pedido devolvido: ${ROTULO_MOTIVO[motivo]}.`);
                await carregarDetalhe(manifestId);
                void loadManifests();
                return true;
            } catch (err) {
                if (trataErroDeSessao(err)) return false;
                if (err instanceof ApiError && (err.status === 409 || err.status === 404)) {
                    setActionError(`${err.message || 'O estado da carga ou do pedido mudou.'} Atualizamos os dados; confira antes de tentar de novo.`);
                    await carregarDetalhe(manifestId);
                    void loadManifests();
                } else {
                    setActionError(mensagemDeErro(err, 'Não foi possível registrar a devolução agora. Tente novamente.'));
                }
                return false;
            } finally {
                setActionBusy(null);
            }
        },
        [credential, selectedManifestId, executarMutacao, carregarDetalhe, loadManifests, trataErroDeSessao]
    );

    const naoEntreguePedido = useCallback(
        async (orderId: string, motivo: MotivoDevolucao): Promise<boolean> => {
            const current = readCredential() ?? credential;
            const manifestId = selectedManifestId;
            if (!current || !manifestId) return false;
            setActionBusy(`nao_entregue:${orderId}`);
            setActionError(null);
            setActionOk(null);
            try {
                const res = await executarMutacao({
                    method: 'POST',
                    path: MOTORISTA_ENDPOINTS.orderActivity(orderId),
                    body: { activity: 'devolvido', motivo, ocorrido_em: new Date().toISOString() },
                    label: `Pedido não entregue (${ROTULO_MOTIVO[motivo]})`,
                });
                if (res.queued) {
                    setActionOk('Sem conexão: pedido não entregue salvo na fila do aparelho. Será enviado com a mesma chave quando o sinal voltar.');
                    return true;
                }
                setActionOk(`Pedido marcado como não entregue: ${ROTULO_MOTIVO[motivo]}.`);
                await carregarDetalhe(manifestId);
                void loadManifests();
                return true;
            } catch (err) {
                if (trataErroDeSessao(err)) return false;
                if (err instanceof ApiError && (err.status === 409 || err.status === 404)) {
                    setActionError(`${err.message || 'O estado da carga ou do pedido mudou.'} Atualizamos os dados; confira antes de tentar de novo.`);
                    await carregarDetalhe(manifestId);
                    void loadManifests();
                } else {
                    setActionError(mensagemDeErro(err, 'Não foi possível marcar o pedido como não entregue agora. Tente novamente.'));
                }
                return false;
            } finally {
                setActionBusy(null);
            }
        },
        [credential, selectedManifestId, executarMutacao, carregarDetalhe, loadManifests, trataErroDeSessao]
    );

    const registrarPosicao = useCallback(
        async (shipmentId: string, sample: GpsSample): Promise<'enviado' | 'fila' | 'erro'> => {
            const current = readCredential() ?? credential;
            const driverId = current?.driver?.id;
            if (!current || !driverId) return 'erro';
            try {
                const res = await executarMutacao({
                    method: 'POST',
                    path: MOTORISTA_ENDPOINTS.track(driverId),
                    body: {
                        shipment_id: shipmentId,
                        latitude: sample.latitude,
                        longitude: sample.longitude,
                        ...(sample.precisao_m != null ? { precisao_m: sample.precisao_m } : {}),
                    },
                    label: 'Posição da carga em rota',
                });
                return res.queued ? 'fila' : 'enviado';
            } catch (err) {
                if (trataErroDeSessao(err)) return 'erro';
                return 'erro';
            }
        },
        [credential, executarMutacao, trataErroDeSessao]
    );

    const signIn = useCallback(async (email: string, password: string): Promise<void> => {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            throw new Error('Sem conexão com o servidor. Verifique a rede e tente novamente.');
        }
        let data;
        try {
            data = await loginMotorista(email, password);
        } catch (err) {
            if (err instanceof ApiError) {
                if (err.status === 401 || err.status === 422) throw new Error(err.message || 'E-mail ou senha inválidos.');
                throw new Error(err.message || 'Não foi possível entrar agora. Tente novamente.');
            }
            throw new Error('Sem conexão com o servidor. Verifique a rede e tente novamente.');
        }
        const candidate = data ? { token: data.token, expires_at: data.expires_at, driver: data.driver, organization: data.organization } : null;
        if (!isCredential(candidate)) {
            throw new Error('Sessão inválida recebida do servidor.');
        }
        const saved = saveCredential(candidate);
        mutationQueue.resume();
        if (saved.driver?.id) mutationQueue.setOwner(saved.driver.id);
        setReason(null);
        setNoticeQueued(false);
        setCredential(saved);
        setView('turno');
        setManifests([]);
        setManifestsError(null);
        setManifestDetalhe(null);
        setRota(null);
        setDetalheError(null);
        setConfirmError(null);
        setConfirmOk(null);
        setStopSelecionadaId(null);
        setActionBusy(null);
        setActionError(null);
        setActionOk(null);
        setSelectedManifestId(null);
    }, []);

    const signOut = useCallback(async (): Promise<void> => {
        const token = credential?.token;
        if (token) {
            try {
                await fetch(MOTORISTA_ENDPOINTS.logout, {
                    method: 'POST',
                    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
                    credentials: 'omit',
                    cache: 'no-store',
                });
            } catch {
                // Logout local segue mesmo se o servidor não responder.
            }
        }
        mutationQueue.clear();
        mutationQueue.resume();
        encerrarSessaoLocal('logout');
    }, [credential?.token, encerrarSessaoLocal]);

    const abrirManifesto = useCallback(
        (id: string) => {
            if (view !== 'detalhe') viewAntesDetalhe.current = view;
            setSelectedManifestId(id);
            setManifestDetalhe(null);
            setRota(null);
            setDetalheError(null);
            setConfirmError(null);
            setConfirmOk(null);
            setStopSelecionadaId(null);
            setActionBusy(null);
            setActionError(null);
            setActionOk(null);
            setView('detalhe');
        },
        [view]
    );

    const voltarDoDetalhe = useCallback(() => {
        setView(viewAntesDetalhe.current === 'detalhe' ? 'turno' : viewAntesDetalhe.current);
        setSelectedManifestId(null);
        setManifestDetalhe(null);
        setRota(null);
        setDetalheError(null);
        setConfirmError(null);
        setConfirmOk(null);
        setStopSelecionadaId(null);
        setActionBusy(null);
        setActionError(null);
        setActionOk(null);
    }, []);

    const paradaSelecionada = useMemo(
        () => (stopSelecionadaId && manifestDetalhe ? manifestDetalhe.stops.find((s) => s.id === stopSelecionadaId) ?? null : null),
        [stopSelecionadaId, manifestDetalhe]
    );

    const notice = useMemo(() => describeSignedOut(reason), [reason]);
    const timezone = credential?.organization?.timezone ?? null;
    const mostrarGate = Boolean(credential && config.aviso && !avisoAceito);

    const tentarFalhas = useCallback(() => {
        mutationQueue.retryFailed();
        void flushQueue();
    }, [flushQueue]);
    const tentarItem = useCallback(
        (id: string) => {
            if (mutationQueue.retryItem(id)) void flushQueue();
        },
        [flushQueue]
    );
    const removerItem = useCallback((id: string) => {
        mutationQueue.removeItem(id);
    }, []);

    return (
        <div className="nexus-app" data-testid="nexus-app">
            <header className="nexus-topbar">
                <div className="nexus-brand">
                    {config.branding.logo_url ? <img src={config.branding.logo_url} alt="" height={28} /> : null}
                    <span className="nexus-brand-name">{config.branding.name}</span>
                </div>
                <div className="nexus-topbar-acoes">
                    <button
                        type="button"
                        className="nexus-theme-toggle"
                        onClick={() => setTheme((t) => (t === 'system' ? 'dark' : t === 'dark' ? 'light' : 'system'))}
                        aria-label={`Tema: ${theme === 'system' ? 'sistema' : theme === 'dark' ? 'escuro' : 'claro'}. Alternar tema.`}
                        data-testid="theme-toggle"
                    >
                        Tema
                    </button>
                    {credential ? (
                        <button type="button" className="nexus-theme-toggle" onClick={() => void signOut()} data-testid="sign-out">
                            Sair
                        </button>
                    ) : null}
                </div>
            </header>

            {credential && !mostrarGate ? (
                <nav className="nexus-nav" aria-label="Navegação principal">
                    <button
                        type="button"
                        className={view === 'turno' || view === 'detalhe' ? 'nexus-nav-item ativo' : 'nexus-nav-item'}
                        aria-current={view === 'turno' ? 'page' : undefined}
                        onClick={() => {
                            setSelectedManifestId(null);
                            setStopSelecionadaId(null);
                            setView('turno');
                        }}
                        data-testid="nav-turno"
                    >
                        Turno
                    </button>
                    <button
                        type="button"
                        className={view === 'entregas' ? 'nexus-nav-item ativo' : 'nexus-nav-item'}
                        aria-current={view === 'entregas' ? 'page' : undefined}
                        onClick={() => {
                            setFiltroEntregas('ativas');
                            setSelectedManifestId(null);
                            setStopSelecionadaId(null);
                            setView('entregas');
                        }}
                        data-testid="nav-entregas"
                    >
                        Entregas
                    </button>
                    <button
                        type="button"
                        className={view === 'historico' ? 'nexus-nav-item ativo' : 'nexus-nav-item'}
                        aria-current={view === 'historico' ? 'page' : undefined}
                        onClick={() => {
                            setFiltroEntregas('historico');
                            setSelectedManifestId(null);
                            setStopSelecionadaId(null);
                            setView('historico');
                        }}
                        data-testid="nav-historico"
                    >
                        Histórico
                    </button>
                </nav>
            ) : null}

            <main className="nexus-main">
                {credential ? (
                    mostrarGate && config.aviso ? (
                        <NoticeGate config={config} aviso={config.aviso} onAccept={aceitarAviso} />
                    ) : (
                        <>
                            {!online ? (
                                <p className="nexus-banner nexus-banner-warn" role="status" data-testid="offline-banner">
                                    Sem conexão. Você pode continuar: chegada, entrega sem foto, devolução e posição em rota ficam na fila do aparelho até o sinal voltar.
                                </p>
                            ) : null}
                            {noticeQueued ? (
                                <p className="nexus-banner nexus-banner-info" role="status" data-testid="aviso-fila-aviso">
                                    A ciência do aviso está salva no aparelho e será enviada ao servidor quando houver conexão.
                                </p>
                            ) : null}
                            <QueuePanel
                                snapshot={queueSnapshot}
                                online={online}
                                aberto={filaAberta}
                                onToggle={() => setFilaAberta((a) => !a)}
                                onFlush={() => void flushQueue()}
                                onRetryFailed={tentarFalhas}
                                onRetryItem={tentarItem}
                                onRemoveItem={removerItem}
                            />
                            {view === 'detalhe' && selectedManifestId ? (
                                stopSelecionadaId ? (
                                    <StopScreen
                                        manifest={manifestDetalhe}
                                        stop={paradaSelecionada}
                                        online={online}
                                        busyAction={actionBusy}
                                        actionError={actionError}
                                        actionOk={actionOk}
                                        onBackToManifest={() => {
                                            setStopSelecionadaId(null);
                                            setActionError(null);
                                            setActionOk(null);
                                        }}
                                        onRefresh={() => void carregarDetalhe(selectedManifestId)}
                                        onCheguei={registrarChegada}
                                        onEntregue={entregarPedido}
                                        onDevolver={devolverPedido}
                                        onNaoEntregue={naoEntreguePedido}
                                    />
                                ) : (
                                    <ManifestScreen
                                        manifestId={selectedManifestId}
                                        manifest={manifestDetalhe}
                                        rota={rota}
                                        loading={loadingDetalhe}
                                        error={detalheError}
                                        timezone={timezone}
                                        confirming={confirming}
                                        confirmError={confirmError}
                                        confirmOk={confirmOk}
                                        onBack={voltarDoDetalhe}
                                        onRefresh={() => void carregarDetalhe(selectedManifestId)}
                                        onConfirmRoute={() => void confirmarRota()}
                                        onOpenStop={(stopId) => {
                                            setActionError(null);
                                            setActionOk(null);
                                            setStopSelecionadaId(stopId);
                                        }}
                                        gps={
                                            manifestDetalhe?.status_carga === 'em_rota' ? (
                                                <GpsControl key={selectedManifestId} shipmentId={selectedManifestId} onSample={(sample) => registrarPosicao(selectedManifestId, sample)} />
                                            ) : undefined
                                        }
                                    />
                                )
                            ) : view === 'entregas' || view === 'historico' ? (
                                <DeliveriesScreen
                                    key={view === 'historico' ? 'historico' : `entregas-${filtroEntregas}`}
                                    manifests={manifests}
                                    loading={loadingManifests}
                                    error={manifestsError}
                                    timezone={timezone}
                                    initialFilter={view === 'historico' ? 'historico' : filtroEntregas}
                                    onRefresh={() => void loadManifests()}
                                    onOpenManifest={abrirManifesto}
                                />
                            ) : (
                                <ShiftScreen
                                    driverName={credential.driver?.nome}
                                    organizationName={credential.organization?.nome}
                                    timezone={timezone}
                                    expiresAt={credential.expires_at}
                                    manifests={manifests}
                                    loading={loadingManifests}
                                    error={manifestsError}
                                    onRefresh={() => void loadManifests()}
                                    onOpenManifest={abrirManifesto}
                                    onOpenDeliveries={() => {
                                        setFiltroEntregas('ativas');
                                        setSelectedManifestId(null);
                                        setStopSelecionadaId(null);
                                        setView('entregas');
                                    }}
                                    onOpenHistory={() => {
                                        setFiltroEntregas('historico');
                                        setSelectedManifestId(null);
                                        setStopSelecionadaId(null);
                                        setView('historico');
                                    }}
                                />
                            )}
                        </>
                    )
                ) : (
                    <LoginScreen notice={notice} onSignIn={signIn} />
                )}
            </main>

            <LegalFooter config={config} />
        </div>
    );
}

function LoginScreen({
    notice,
    onSignIn,
}: {
    notice: string | null;
    onSignIn: (email: string, password: string) => Promise<void>;
}) {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [show, setShow] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const submit = useCallback(
        async (event: React.FormEvent) => {
            event.preventDefault();
            if (busy) return;
            if (!email.trim() || !password) {
                setError('Informe e-mail e senha.');
                return;
            }
            setBusy(true);
            setError(null);
            try {
                await onSignIn(email, password);
            } catch (err) {
                setError((err as Error)?.message || 'Não foi possível entrar.');
            } finally {
                setBusy(false);
            }
        },
        [busy, email, onSignIn, password]
    );

    return (
        <section className="nexus-card" aria-labelledby="nexus-login-title" data-testid="nexus-login">
            <h1 id="nexus-login-title">Entrar no app do motorista</h1>
            <p className="nexus-muted">Use o e-mail e a senha cadastrados pela sua transportadora. Não há cadastro nem login por SMS.</p>
            {notice ? (
                <p className="nexus-banner nexus-banner-info" role="status" data-testid="login-notice">
                    {notice}
                </p>
            ) : null}
            {error ? (
                <p className="nexus-banner nexus-banner-error" role="alert" data-testid="login-error">
                    {error}
                </p>
            ) : null}
            <form className="nexus-form" onSubmit={submit} noValidate>
                <label className="nexus-field">
                    <span>E-mail</span>
                    <input
                        type="email"
                        name="email"
                        autoComplete="username"
                        inputMode="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="motorista@exemplo.com"
                        required
                        data-testid="login-email"
                    />
                </label>
                <label className="nexus-field">
                    <span>Senha</span>
                    <span className="nexus-password">
                        <input
                            type={show ? 'text' : 'password'}
                            name="password"
                            autoComplete="current-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            data-testid="login-password"
                        />
                        <button type="button" className="nexus-show" onClick={() => setShow((s) => !s)} aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}>
                            {show ? 'Ocultar' : 'Mostrar'}
                        </button>
                    </span>
                </label>
                <button type="submit" className="nexus-button" disabled={busy} aria-busy={busy} data-testid="login-submit">
                    {busy ? 'Entrando…' : 'Entrar'}
                </button>
            </form>
            <p className="nexus-muted nexus-small">Sua localização só é enviada enquanto houver uma carga em rota.</p>
        </section>
    );
}

export default NexusApp;
