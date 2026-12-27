/**
 * Shell mínimo Nexus (PR-A) sobre a base limpa Navigator v3.0.10.
 *
 * PR-A entrega a base web same-origin `/motorista/`: login do motorista via
 * BFF (`ndm_` só em memória/sessionStorage), white-label/LGPD vindos do config
 * público e oferta de código-fonte AGPL visível sem login. As jornadas N1
 * (turno, entregas, rota, ações, fila offline, GPS em rota) entram no PR-B.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { NexusRuntimeConfig } from '../config/runtime';
import { clearCredential, describeSignedOut, readCredential, saveCredential, type NexusCredential, type NexusSignedOutReason } from '../session/nexusSession';
import { MOTORISTA_ENDPOINTS } from './endpoints';
import { LegalFooter, SourceOffer } from './legal';
import { mutationQueue } from '../api/queue';
import { clearResponseCache } from '../data/responseCache';
import { orderStore } from '../data/orderStore';
import { manifestStore } from '../data/manifestStore';

const NDM_RE = /^ndm_[0-9a-f]{8}_[A-Za-z0-9_-]{43}$/;
const MAX_TTL_MS = 24 * 60 * 60 * 1000;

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

async function readError(response: Response): Promise<{ code?: string; message?: string }> {
    try {
        const json = (await response.json()) as { error?: { code?: string; message?: string } };
        return json?.error ?? {};
    } catch {
        return {};
    }
}

function formatExpiry(iso: string): string {
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return '';
    try {
        return d.toLocaleString(undefined, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    } catch {
        return d.toISOString();
    }
}

export interface NexusAppProps {
    config: NexusRuntimeConfig;
}

export function NexusApp({ config }: NexusAppProps) {
    const [credential, setCredential] = useState<NexusCredential | null>(() => readCredential());
    const [reason, setReason] = useState<NexusSignedOutReason>(null);
    const [theme, setTheme] = useState<'system' | 'light' | 'dark'>('system');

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

    const signIn = useCallback(async (email: string, password: string): Promise<void> => {
        let response: Response;
        try {
            response = await fetch(MOTORISTA_ENDPOINTS.login, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                credentials: 'omit',
                cache: 'no-store',
                body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
            });
        } catch {
            throw new Error('Sem conexão com o servidor. Verifique a rede e tente novamente.');
        }
        if (!response.ok) {
            const err = await readError(response);
            if (response.status === 401 || response.status === 422) {
                throw new Error(err.message || 'E-mail ou senha inválidos.');
            }
            throw new Error(err.message || 'Não foi possível entrar agora. Tente novamente.');
        }
        let payload: { data?: { token?: string; expires_at?: string; driver?: NexusCredential['driver']; organization?: NexusCredential['organization'] } };
        try {
            payload = await response.json();
        } catch {
            throw new Error('Resposta inválida do servidor.');
        }
        const data = payload?.data;
        const candidate = data ? { token: data.token, expires_at: data.expires_at, driver: data.driver, organization: data.organization } : null;
        if (!isCredential(candidate)) {
            throw new Error('Sessão inválida recebida do servidor.');
        }
        const saved = saveCredential(candidate);
        mutationQueue.resume();
        setReason(null);
        setCredential(saved);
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
        clearCredential();
        mutationQueue.clear();
        clearResponseCache();
        orderStore.clear();
        manifestStore.clear();
        setCredential(null);
        setReason('logout');
    }, [credential?.token]);

    const expire = useCallback(() => {
        clearCredential();
        // Fila continua escopada ao motorista (pausada); só credencial/caches efêmeros saem.
        clearResponseCache();
        setCredential(null);
        setReason('expirada');
    }, []);

    const notice = useMemo(() => describeSignedOut(reason), [reason]);

    return (
        <div className="nexus-app" data-testid="nexus-app">
            <header className="nexus-topbar">
                <div className="nexus-brand">
                    {config.branding.logo_url ? <img src={config.branding.logo_url} alt="" height={28} /> : null}
                    <span className="nexus-brand-name">{config.branding.name}</span>
                </div>
                <button
                    type="button"
                    className="nexus-theme-toggle"
                    onClick={() => setTheme((t) => (t === 'system' ? 'dark' : t === 'dark' ? 'light' : 'system'))}
                    aria-label={`Tema: ${theme === 'system' ? 'sistema' : theme === 'dark' ? 'escuro' : 'claro'}. Alternar tema.`}
                    data-testid="theme-toggle"
                >
                    Tema
                </button>
            </header>

            <main className="nexus-main">
                {credential ? (
                    <section className="nexus-card" aria-labelledby="nexus-home-title" data-testid="nexus-home">
                        <h1 id="nexus-home-title">Turno</h1>
                        <p className="nexus-muted">
                            {credential.driver?.nome ? `Olá, ${credential.driver.nome}.` : 'Sessão do motorista ativa.'}
                            {credential.organization?.nome ? ` Organização: ${credential.organization.nome}.` : ''}
                        </p>
                        <p className="nexus-muted" data-testid="session-expiry">
                            Sessão válida até {formatExpiry(credential.expires_at)}.
                        </p>
                        <div className="nexus-placeholder" role="status">
                            <strong>Minhas entregas e rota</strong>
                            <p>
                                As jornadas de turno, entregas, rota e ações chegam no próximo lote (PR-B) falando somente com o BFF
                                <code> /api/v1/expedicao-bff/**</code>.
                            </p>
                        </div>
                        <div className="nexus-actions">
                            <button type="button" className="nexus-button nexus-button-secondary" onClick={() => void signOut()} data-testid="sign-out">
                                Sair
                            </button>
                            <button type="button" className="nexus-button nexus-button-ghost" onClick={expire} data-testid="simulate-expire">
                                Encerrar sessão local
                            </button>
                        </div>
                    </section>
                ) : (
                    <LoginScreen config={config} notice={notice} onSignIn={signIn} />
                )}
            </main>

            <LegalFooter config={config} />
        </div>
    );
}

function LoginScreen({
    config,
    notice,
    onSignIn,
}: {
    config: NexusRuntimeConfig;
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
            <p className="nexus-muted">
                Use o e-mail e a senha cadastrados pela sua transportadora. Não há cadastro nem login por SMS.
            </p>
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
            <p className="nexus-muted nexus-small">
                Sua localização só é enviada enquanto houver uma carga em rota. <SourceOffer config={config} />
            </p>
        </section>
    );
}

export default NexusApp;
