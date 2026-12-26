import React, { useCallback, useState } from 'react';
import { useNexus } from '../session';
import { friendlyError } from '../errors';
import { agplLink, controllerLabel } from '../legal';
import { Banner, BrandMark, Button, Card, ExternalLink, TextField } from '../components/ui';
import { Icon } from '../components/Icon';
import { LegalFooter } from '../components/LegalFooter';

function BrandHeader() {
    const { branding } = useNexus();
    return (
        <div className="nx-brand">
            {branding.logoUrl ? <img src={branding.logoUrl} alt="" className="nx-brand-logo" /> : <BrandMark size={44} />}
            <span className="nx-brand-name" data-testid="brand-name">
                {branding.name}
            </span>
        </div>
    );
}

export function LoginScreen({ initialView = 'welcome' }: { initialView?: 'welcome' | 'signin' } = {}) {
    const nx = useNexus();
    const { config, configLoaded, configLoading, reloadConfig, isOnline } = nx;
    const [view, setView] = useState<'welcome' | 'signin'>(initialView);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const submit = useCallback(
        async (event: React.FormEvent) => {
            event.preventDefault();
            if (!email.trim() || !password) {
                setError('Informe o e-mail e a senha.');
                return;
            }
            setSubmitting(true);
            setError(null);
            try {
                await nx.signIn(email, password);
            } catch (err) {
                setError(friendlyError(err));
            } finally {
                setSubmitting(false);
            }
        },
        [email, nx, password]
    );

    const signedOutMessage = nx.signedOutReason ? friendlyError({ code: nx.signedOutReason }) : null;
    const controllerName = controllerLabel(config.controller);

    if (!configLoaded) {
        return (
            <main className="nx-auth" data-testid="login-screen">
                <div className="nx-auth-inner">
                    <BrandHeader />
                    <h1 className="nx-display">Seu turno de entregas</h1>
                    <Banner tone="warning" testId="config-offline-banner">
                        {configLoading ? 'Carregando a configuração do app...' : 'Sem conexão com o servidor. Não foi possível carregar a configuração do app.'}
                    </Banner>
                    <Button variant="secondary" fullWidth icon="refresh" onClick={() => void reloadConfig()} loading={configLoading} testId="config-retry">
                        Tentar novamente
                    </Button>
                    <p className="nx-muted">Quando o servidor responder, o login e os links de privacidade aparecem aqui.</p>
                </div>
                <LegalFooter showController={false} />
            </main>
        );
    }

    if (view === 'signin') {
        return (
            <main className="nx-auth" data-testid="signin-screen">
                <div className="nx-auth-inner">
                    <div className="nx-row-between">
                        <button type="button" className="nx-icon-btn" onClick={() => setView('welcome')} aria-label="Voltar para a tela inicial" data-testid="auth-back">
                            <Icon name="back" size={22} />
                        </button>
                        <BrandHeader />
                        <span className="nx-icon-spacer" />
                    </div>
                    <div>
                        <h1 className="nx-display">Entrar</h1>
                        <p className="nx-subtitle">Use o e-mail e a senha da sua conta de motorista da {controllerName}.</p>
                    </div>
                    {signedOutMessage ? (
                        <Banner tone="warning" testId="signed-out-banner">
                            {signedOutMessage}
                        </Banner>
                    ) : null}
                    {!isOnline ? (
                        <Banner tone="warning" testId="signin-offline">
                            Sem conexão com o servidor. Verifique a rede e tente novamente.
                        </Banner>
                    ) : null}
                    <Card>
                        <form className="nx-form" onSubmit={submit} noValidate>
                            <TextField
                                label="E-mail"
                                type="email"
                                inputMode="email"
                                autoComplete="email"
                                autoCapitalize="none"
                                placeholder="nome@empresa.com.br"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                testId="sign-in-email"
                                inputTestId="sign-in-email-input"
                            />
                            <TextField
                                label="Senha"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete="current-password"
                                placeholder="Sua senha"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                testId="sign-in-password"
                                inputTestId="sign-in-password-input"
                                rightAction={
                                    <button type="button" className="nx-field-action" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'} data-testid="toggle-password">
                                        {showPassword ? 'Ocultar' : 'Mostrar'}
                                    </button>
                                }
                            />
                            {error ? (
                                <Banner tone="danger" testId="sign-in-error">
                                    {error}
                                </Banner>
                            ) : null}
                            <Button type="submit" fullWidth loading={submitting} disabled={submitting} testId="sign-in-submit">
                                Entrar
                            </Button>
                        </form>
                    </Card>
                    <p className="nx-muted">
                        O acesso é criado pelo administrador da sua empresa. Se ainda não tiver conta de motorista, fale com ele.
                    </p>
                </div>
                <LegalFooter />
            </main>
        );
    }

    return (
        <main className="nx-auth" data-testid="login-screen">
            <div className="nx-auth-inner">
                <BrandHeader />
                <div className="nx-hero">
                    <p className="nx-eyebrow">App do motorista</p>
                    <h1 className="nx-display">Seu turno de entregas, organizado.</h1>
                    <p className="nx-body">Rotas, entregas e comprovantes em um só lugar. Aberto por {controllerName}.</p>
                </div>
                {signedOutMessage ? (
                    <Banner tone="warning" testId="signed-out-banner">
                        {signedOutMessage}
                    </Banner>
                ) : null}
                {!isOnline ? (
                    <Banner tone="warning" testId="login-offline">
                        Sem conexão com o servidor. Você pode tentar entrar quando a rede voltar.
                    </Banner>
                ) : null}
                <Button fullWidth onClick={() => setView('signin')} testId="welcome-sign-in">
                    Entrar com e-mail e senha
                </Button>
                <p className="nx-muted" data-testid="login-software-role">
                    O Nexus é o fornecedor do software e não decide como os seus dados são tratados.
                </p>
                <div className="nx-auth-links">
                    <ExternalLink href={agplLink(config).href} testId="welcome-source-link">
                        {agplLink(config).label}
                    </ExternalLink>
                </div>
            </div>
            <LegalFooter />
        </main>
    );
}

export default LoginScreen;
