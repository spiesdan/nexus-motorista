/**
 * App do motorista Nexus (PR-B) sobre a base limpa v3.0.10.
 *
 * Fala somente o BFF do motorista em `/api/v1/expedicao/motorista-app/**`
 * (PR #1393): `ndm_` só em memória/sessionStorage, envelope `{ data }`,
 * white-label/LGPD vindos do config público e oferta "Código-fonte (AGPL)"
 * única no rodapé. As jornadas N1 (turno, Minhas entregas, rota/paradas,
 * ações, ciência de aviso, fila offline e GPS só em rota) vivem neste shell.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { NexusRuntimeConfig } from '../config/runtime';
import { clearCredential, describeSignedOut, readCredential, saveCredential, type NexusCredential, type NexusSignedOutReason } from '../session/nexusSession';
import { MOTORISTA_ENDPOINTS } from './endpoints';
import { LegalFooter } from './legal';
import {
    ApiError,
    atualizarAtividadeDoPedido,
    capturarFotoDoPedido,
    confirmarVersaoDaRota,
    loginMotorista,
    marcarChegadaNaParada,
    obterManifesto,
    obterManifestos,
    obterRotaDoManifesto,
    registrarFalhaDoPedido,
} from './api';
import { ROTULO_MOTIVO, type ManifestDetalhe, type ManifestResumo, type MotivoDevolucao, type RotaManifesto } from './contract';
import { ShiftScreen } from './ShiftScreen';
import { DeliveriesScreen } from './DeliveriesScreen';
import { ManifestScreen } from './ManifestScreen';
import { StopScreen } from './StopScreen';
import { prepararFotoBase64 } from './photo';
import { mutationQueue } from '../api/queue';
import { clearResponseCache } from '../data/responseCache';
import { orderStore } from '../data/orderStore';
import { manifestStore } from '../data/manifestStore';

const NDM_RE = /^ndm_[0-9a-f]{8}_[A-Za-z0-9_-]{43}$/;
const MAX_TTL_MS = 24 * 60 * 60 * 1000;

type View = 'turno' | 'entregas' | 'historico' | 'detalhe';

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

    const encerrarSessaoLocal = useCallback((why: NexusSignedOutReason) => {
        clearCredential();
        clearResponseCache();
        orderStore.clear();
        manifestStore.clear();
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

    const confirmarRota = useCallback(async () => {
        const current = readCredential() ?? credential;
        if (!current || !selectedManifestId || !manifestDetalhe) return;
        const id = selectedManifestId;
        const versao = manifestDetalhe.revision;
        setConfirming(true);
        setConfirmError(null);
        setConfirmOk(null);
        try {
            await confirmarVersaoDaRota(current.token, id, versao);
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
    }, [credential, selectedManifestId, manifestDetalhe, carregarDetalhe, loadManifests, trataErroDeSessao]);

    const registrarChegada = useCallback(
        async (stopId: string): Promise<boolean> => {
            const current = readCredential() ?? credential;
            const manifestId = selectedManifestId;
            if (!current || !manifestId) return false;
            const chave = `chegada:${stopId}`;
            setActionBusy(chave);
            setActionError(null);
            setActionOk(null);
            try {
                await marcarChegadaNaParada(current.token, stopId, { status: 'arrived', ocorrido_em: new Date().toISOString() });
                setActionOk('Chegada registrada nesta parada.');
                await carregarDetalhe(manifestId);
                void loadManifests();
                return true;
            } catch (err) {
                if (trataErroDeSessao(err)) return false;
                if (err instanceof ApiError && err.status === 409) {
                    setActionError('A carga não está mais em rota (409). Atualizamos os dados da carga.');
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
        [credential, selectedManifestId, carregarDetalhe, loadManifests, trataErroDeSessao]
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
                await atualizarAtividadeDoPedido(current.token, orderId, {
                    activity: 'entregue',
                    ocorrido_em: new Date().toISOString(),
                    ...(proofId ? { proof_id: proofId } : {}),
                });
                setActionOk(opts.foto ? 'Entrega registrada com comprovante por foto.' : 'Entrega registrada sem foto.');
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
                    setActionError(mensagemDeErro(err, 'Não foi possível registrar a entrega agora. Tente novamente.'));
                }
                return false;
            } finally {
                setActionBusy(null);
            }
        },
        [credential, selectedManifestId, online, carregarDetalhe, loadManifests, trataErroDeSessao]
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
                await registrarFalhaDoPedido(current.token, orderId, { motivo, ocorrido_em: new Date().toISOString() });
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
        [credential, selectedManifestId, carregarDetalhe, loadManifests, trataErroDeSessao]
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
                await atualizarAtividadeDoPedido(current.token, orderId, { activity: 'devolvido', motivo, ocorrido_em: new Date().toISOString() });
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
        [credential, selectedManifestId, carregarDetalhe, loadManifests, trataErroDeSessao]
    );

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
        setReason(null);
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

            {credential ? (
                <nav className="nexus-nav" aria-label="Navegação principal">
                    <button
                        type="button"
                        className={view === 'turno' || view === 'detalhe' ? 'nexus-nav-item ativo' : 'nexus-nav-item'}
                        aria-current={view === 'turno' ? 'page' : undefined}
                        onClick={() => {
                            setSelectedManifestId(null);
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
                    view === 'detalhe' && selectedManifestId ? (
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
                                setView('entregas');
                            }}
                            onOpenHistory={() => {
                                setFiltroEntregas('historico');
                                setSelectedManifestId(null);
                                setView('historico');
                            }}
                        />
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
