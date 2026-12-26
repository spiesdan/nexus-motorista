import React from 'react';
import { NexusProvider, useNexus, type NexusProviderProps } from './session';
import { Banner, BrandMark, Button, Spinner } from './components/ui';
import { LoginScreen } from './screens/Login';
import { NoticeScreen } from './screens/Notice';
import { Shell } from './Shell';

function BootScreen() {
    return (
        <main className="nx-boot" data-testid="boot-screen">
            <BrandMark size={48} />
            <Spinner label="Carregando o app..." />
        </main>
    );
}

function OfflineRestoreScreen() {
    const nx = useNexus();
    return (
        <main className="nx-auth" data-testid="offline-restore-screen">
            <div className="nx-auth-inner">
                <BrandMark size={44} />
                <h1 className="nx-display">Não foi possível confirmar sua sessão</h1>
                <Banner tone="warning" testId="restore-offline-message">
                    {nx.restoreError || 'Sem conexão com o servidor.'} Sua credencial continua guardada só nesta aba até você tentar novamente.
                </Banner>
                <Button
                    fullWidth
                    icon="refresh"
                    onClick={() => {
                        void nx.reloadConfig().then(() => nx.retryRestore());
                    }}
                    testId="restore-retry"
                >
                    Tentar novamente
                </Button>
                <Button variant="ghost" fullWidth onClick={() => void nx.signOut()} testId="restore-sign-out">
                    Sair e entrar de novo
                </Button>
            </div>
        </main>
    );
}

function Root() {
    const nx = useNexus();
    if (nx.status === 'loading') return <BootScreen />;
    if (nx.status === 'offline') return <OfflineRestoreScreen />;
    if (nx.status !== 'signedIn') return <LoginScreen />;
    if (!nx.noticeAck) return <NoticeScreen />;
    return <Shell />;
}

export function NexusApp(props: NexusProviderProps = {}) {
    const { children: _children, ...providerProps } = props;
    return (
        <NexusProvider {...providerProps}>
            <Root />
        </NexusProvider>
    );
}

export default NexusApp;
