import React, { useState } from 'react';
import { useNexus, useQueueSnapshot, type ThemePreference } from '../session';
import { buildInfo, sourceLink } from '../../config/runtime';
import { agplLink, controllerLabel, legalLinks } from '../legal';
import type { LocationTrackingResult } from '../hooks';
import { Banner, Button, Card, Dialog, EmptyState, ExternalLink, InfoRow, MenuRow, ScreenHeader, StatusPill } from '../components/ui';
import { LegalFooter } from '../components/LegalFooter';

export interface AccountScreenProps {
    onOpenSync: () => void;
    onOpenPermissions: () => void;
    onOpenSettings: () => void;
    onOpenHelp: () => void;
    onOpenAbout: () => void;
}

export function AccountScreen({ onOpenSync, onOpenPermissions, onOpenSettings, onOpenHelp, onOpenAbout }: AccountScreenProps) {
    const { driver, organization, signOut, branding } = useNexus();
    const queue = useQueueSnapshot();
    const [confirming, setConfirming] = useState(false);
    const [signingOut, setSigningOut] = useState(false);
    const waiting = queue.pendingCount + queue.failedCount;

    const doSignOut = async () => {
        setSigningOut(true);
        try {
            await signOut();
        } finally {
            setSigningOut(false);
            setConfirming(false);
        }
    };

    const requestSignOut = () => {
        if (waiting > 0) setConfirming(true);
        else void doSignOut();
    };

    return (
        <div data-testid="account-screen">
            <ScreenHeader title="Conta" subtitle={branding.name} />
            <div className="nx-scroll nx-stack">
                <Card className="nx-stack" testId="account-profile">
                    <div className="nx-row-start">
                        <div className="nx-avatar" aria-hidden="true">
                            {(driver?.nome || 'M').slice(0, 1).toUpperCase()}
                        </div>
                        <div className="nx-grow">
                            <h2 className="nx-card-title" data-testid="account-driver-name">
                                {driver?.nome || 'Motorista'}
                            </h2>
                            {driver?.telefone ? <p className="nx-body">{driver.telefone}</p> : null}
                            {organization?.nome ? <p className="nx-muted">{organization.nome}</p> : null}
                        </div>
                    </div>
                </Card>

                <Card className="nx-card--flush" testId="account-menu">
                    <MenuRow icon="sync" label="Fila de envio" description={waiting ? `${queue.pendingCount} pendente(s) · ${queue.failedCount} com falha` : 'Tudo enviado'} onClick={onOpenSync} testId="account-link-sync" trailing={<StatusPill label={waiting ? String(waiting) : '0'} tone={queue.failedCount ? 'danger' : waiting ? 'warning' : 'success'} />} />
                    <MenuRow icon="pin" label="Permissões de localização" description="Usada só com o app aberto e carga em rota" onClick={onOpenPermissions} testId="account-link-permissions" />
                    <MenuRow icon="settings" label="Configurações" description="Tema e aparelho compartilhado" onClick={onOpenSettings} testId="account-link-settings" />
                    <MenuRow icon="info" label="Sobre e licenças" description="Versão, AGPL, terceiros e controlador" onClick={onOpenAbout} testId="account-link-about" />
                    <MenuRow icon="help" label="Ajuda" description="Privacidade, suporte e código-fonte" onClick={onOpenHelp} testId="account-link-help" />
                </Card>

                <p className="nx-muted">Aparelho compartilhado: sair limpa os dados do aparelho. A fila pendente será descartada após confirmação.</p>

                <Button variant="danger" fullWidth icon="exit" onClick={requestSignOut} testId="account-sign-out">
                    Sair
                </Button>

                <LegalFooter />
            </div>

            <Dialog
                open={confirming}
                title="Sair do app?"
                onClose={() => !signingOut && setConfirming(false)}
                testId="sign-out-dialog"
                actions={
                    <>
                        <Button variant="secondary" onClick={() => setConfirming(false)} disabled={signingOut}>
                            Ficar
                        </Button>
                        <Button variant="danger" onClick={() => void doSignOut()} loading={signingOut} testId="sign-out-confirm">
                            Sair e descartar
                        </Button>
                    </>
                }
            >
                <p className="nx-body" data-testid="sign-out-pending-message">
                    Há {waiting} itens não enviados; sair agora os descarta.
                </p>
            </Dialog>
        </div>
    );
}

export function SyncQueueScreen({ onBack }: { onBack: () => void }) {
    const { queue } = useNexus();
    const snapshot = useQueueSnapshot();
    const { pendingCount, failedCount, items, paused, isFlushing } = snapshot;
    const [discardId, setDiscardId] = useState<string | null>(null);
    const [clearOpen, setClearOpen] = useState(false);

    const retry = () => {
        queue.retryFailed();
        queue.resume();
        void queue.flush();
    };

    return (
        <div data-testid="sync-queue-screen">
            <ScreenHeader title="Fila de envio" subtitle={`${pendingCount} pendente(s) · ${failedCount} com falha`} onBack={onBack} />
            <div className="nx-scroll nx-stack">
                {paused ? (
                    <Banner tone="warning" testId="sync-paused">
                        Sua sessão precisa ser renovada para enviar a fila. Entre novamente; os itens deste motorista ficam guardados.
                    </Banner>
                ) : null}
                {!items.length ? (
                    <EmptyState icon="sync" title="Tudo enviado" action={<Button variant="secondary" onClick={onBack}>Voltar</Button>}>
                        Não há itens esperando para serem enviados neste aparelho.
                    </EmptyState>
                ) : (
                    <>
                        <div className="nx-button-row">
                            <Button variant="secondary" onClick={retry} loading={isFlushing} disabled={isFlushing || paused} testId="sync-retry">
                                Tentar novamente
                            </Button>
                            <Button variant="ghost" onClick={() => setClearOpen(true)} testId="sync-clear">
                                Descartar todos
                            </Button>
                        </div>
                        {isFlushing ? <Banner tone="info" testId="sync-flushing">Enviando itens da fila...</Banner> : null}
                        <ul className="nx-list" data-testid="sync-list">
                            {items.map((item) => (
                                <li key={item.id}>
                                    <Card className="nx-stack-tight" testId={`sync-item-${item.id}`}>
                                        <div className="nx-row-between">
                                            <span className="nx-strong">{item.label}</span>
                                            <StatusPill
                                                label={item.status === 'failed' ? 'Falhou' : item.status === 'syncing' ? 'Enviando' : 'Pendente'}
                                                tone={item.status === 'failed' ? 'danger' : item.status === 'syncing' ? 'brand' : 'warning'}
                                            />
                                        </div>
                                        <p className="nx-muted">
                                            {new Date(item.createdAt).toLocaleString('pt-BR')} · tentativa(s): {item.attempts}
                                        </p>
                                        {item.lastError ? (
                                            <p className="nx-error-text" data-testid="sync-item-error">
                                                {item.lastError}
                                                {item.lastStatus ? ` (HTTP ${item.lastStatus})` : ''}
                                            </p>
                                        ) : null}
                                        <div>
                                            <Button variant="ghost" onClick={() => setDiscardId(item.id)} testId={`sync-discard-${item.id}`}>
                                                Descartar item
                                            </Button>
                                        </div>
                                    </Card>
                                </li>
                            ))}
                        </ul>
                    </>
                )}
            </div>
            <Dialog
                open={Boolean(discardId)}
                title="Descartar item?"
                onClose={() => setDiscardId(null)}
                testId="sync-discard-dialog"
                actions={
                    <>
                        <Button variant="secondary" onClick={() => setDiscardId(null)}>
                            Ficar
                        </Button>
                        <Button
                            variant="danger"
                            onClick={() => {
                                if (discardId) queue.discard(discardId);
                                setDiscardId(null);
                            }}
                            testId="sync-discard-confirm"
                        >
                            Descartar
                        </Button>
                    </>
                }
            >
                <p className="nx-body">Este item não será enviado e será removido deste aparelho.</p>
            </Dialog>
            <Dialog
                open={clearOpen}
                title="Descartar todos os itens?"
                onClose={() => setClearOpen(false)}
                testId="sync-clear-dialog"
                actions={
                    <>
                        <Button variant="secondary" onClick={() => setClearOpen(false)}>
                            Ficar
                        </Button>
                        <Button
                            variant="danger"
                            onClick={() => {
                                queue.clear();
                                setClearOpen(false);
                            }}
                            testId="sync-clear-confirm"
                        >
                            Descartar todos
                        </Button>
                    </>
                }
            >
                <p className="nx-body">Os itens pendentes e com falha deste motorista serão apagados deste aparelho.</p>
            </Dialog>
        </div>
    );
}

export function PermissionsScreen({ onBack, location }: { onBack: () => void; location: LocationTrackingResult }) {
    const nx = useNexus();
    const labels: Record<string, string> = {
        unknown: 'Ainda não pedida',
        granted: 'Permitida',
        denied: 'Negada pelo navegador',
        unsupported: 'Não disponível neste aparelho',
    };
    return (
        <div data-testid="permissions-screen">
            <ScreenHeader title="Permissões de localização" onBack={onBack} />
            <div className="nx-scroll nx-stack">
                <Card className="nx-stack">
                    <div className="nx-row-between">
                        <span className="nx-label">Status da permissão</span>
                        <StatusPill label={labels[location.permission] ?? labels.unknown} tone={location.permission === 'granted' ? 'success' : location.permission === 'denied' ? 'danger' : 'neutral'} />
                    </div>
                    <p className="nx-body">
                        A localização é usada só enquanto você está logado, com uma carga em rota e o app aberto. Não há rastreamento em segundo plano; ao fechar ou
                        ocultar a aba, o envio para.
                    </p>
                    <p className="nx-body">Ela ajuda o despachante a acompanhar a entrega e não é usada para outra finalidade. O Nexus é o fornecedor do software; o controlador é {controllerLabel(nx.config.controller)}.</p>
                    {location.permission !== 'unsupported' && location.permission !== 'granted' ? (
                        <Button fullWidth onClick={() => void location.requestPermission()} testId="request-location-permission">
                            Permitir localização
                        </Button>
                    ) : null}
                    {location.permission === 'denied' ? (
                        <Banner tone="warning">Você pode continuar o turno sem GPS. Para liberar depois, altere a permissão de localização nas configurações do navegador.</Banner>
                    ) : null}
                    {location.permission === 'unsupported' ? <Banner tone="warning">Este navegador não oferece localização. O turno continua funcionando sem GPS.</Banner> : null}
                    {location.active ? <Banner tone="success" testId="location-active">Localização ativa para a carga em rota.</Banner> : null}
                </Card>
            </div>
        </div>
    );
}

export function SettingsScreen({ onBack }: { onBack: () => void }) {
    const { theme, setTheme } = useNexus();
    const info = buildInfo();
    const options: Array<[ThemePreference, string, string]> = [
        ['system', 'Sistema', 'Segue o tema claro ou escuro do aparelho'],
        ['light', 'Claro', 'Fundo claro'],
        ['dark', 'Escuro', 'Fundo escuro'],
    ];
    return (
        <div data-testid="settings-screen">
            <ScreenHeader title="Configurações" onBack={onBack} />
            <div className="nx-scroll nx-stack">
                <Card className="nx-stack">
                    <fieldset className="nx-radio-group">
                        <legend className="nx-section-title">Tema</legend>
                        {options.map(([value, label, description]) => (
                            <label key={value} className={theme === value ? 'nx-radio-row nx-radio-row--selected' : 'nx-radio-row'}>
                                <input type="radio" name="theme" value={value} checked={theme === value} onChange={() => setTheme(value)} data-testid={`theme-${value}`} />
                                <span className="nx-grow">
                                    <span className="nx-strong">{label}</span>
                                    <span className="nx-muted nx-block">{description}</span>
                                </span>
                            </label>
                        ))}
                    </fieldset>
                </Card>
                <Card className="nx-stack">
                    <InfoRow label="Idioma" value="Português (Brasil)" />
                    <InfoRow label="Versão do app" value={info.version} />
                </Card>
                <Banner tone="warning" testId="shared-device-warning">
                    Aparelho compartilhado: sair limpa os dados do aparelho; fila pendente será descartada após confirmação.
                </Banner>
                <LegalFooter />
            </div>
        </div>
    );
}

export function HelpScreen({ onBack }: { onBack: () => void }) {
    const { config } = useNexus();
    const links = legalLinks(config);
    const support = links.find((l) => l.testId === 'legal-support');
    return (
        <div data-testid="help-screen">
            <ScreenHeader title="Ajuda" onBack={onBack} />
            <div className="nx-scroll nx-stack">
                <Card className="nx-stack">
                    <h2 className="nx-section-title">Como usar o app</h2>
                    <ol className="nx-help-steps">
                        <li>Na aba Rota, veja as paradas em ordem e confirme a versão publicada.</li>
                        <li>Ao chegar, toque em “Chegar ao local”.</li>
                        <li>No pedido, a foto do comprovante é opcional. Você pode entregar sem foto.</li>
                        <li>Toque em “Entregar” ou, se não for possível entregar, em “Devolver” e escolha o motivo.</li>
                        <li>Sem sinal, chegadas, entregas e devoluções ficam na fila de envio. A foto exige conexão.</li>
                    </ol>
                </Card>
                <Card className="nx-stack">
                    <h2 className="nx-section-title">Privacidade e suporte</h2>
                    <p className="nx-body">O Nexus é o fornecedor do software e não decide como os seus dados são tratados. O controlador é {controllerLabel(config.controller)}.</p>
                    <div className="nx-legal-links">
                        {links.map((link) => (
                            <ExternalLink key={link.testId} href={link.href} testId={`help-${link.testId}`}>
                                {link.label}
                            </ExternalLink>
                        ))}
                        {support ? null : <span className="nx-muted">Fale com o administrador da sua empresa para suporte.</span>}
                    </div>
                </Card>
                <Card className="nx-stack">
                    <h2 className="nx-section-title">Código-fonte e licenças</h2>
                    <p className="nx-body">Este app é software livre licenciado sob AGPL-3.0-or-later. A oferta de código-fonte fica disponível mesmo sem login.</p>
                    <ExternalLink href={agplLink(config).href} testId="help-source-link">
                        {agplLink(config).label}
                    </ExternalLink>
                </Card>
                <LegalFooter />
            </div>
        </div>
    );
}

export function AboutScreen({ onBack }: { onBack: () => void }) {
    const { config, branding } = useNexus();
    const info = buildInfo();
    const version = config.source.version || info.version;
    const commit = config.source.commit || info.commit;
    const source = sourceLink(config);
    const controller = config.controller;
    const links = legalLinks(config);
    return (
        <div data-testid="about-screen">
            <ScreenHeader title="Sobre e licenças" onBack={onBack} />
            <div className="nx-scroll nx-stack">
                <Card className="nx-stack">
                    <div>
                        <p className="nx-eyebrow">{branding.name}</p>
                        <h2 className="nx-card-title" data-testid="about-app-name">
                            App do motorista
                        </h2>
                    </div>
                    <InfoRow label="Versão" value={version} />
                    <InfoRow label="Commit" value={commit} />
                    <p className="nx-muted" data-testid="about-version-commit">
                        Versão {version} · commit {commit}
                    </p>
                    <p className="nx-body">
                        Licenciado sob <strong>AGPL-3.0-or-later</strong>. Copyright (c) Fleetbase Pte Ltd e contribuidores. Modificações Nexus: adaptação web N1,
                        código-fonte público neste repositório. Sem garantia. Não afiliado à Fleetbase.
                    </p>
                    <ExternalLink href={source} testId="about-source-link">
                        Código-fonte (AGPL) desta versão
                    </ExternalLink>
                    <p className="nx-muted" data-testid="about-source-url">
                        {source}
                    </p>
                </Card>

                <Card className="nx-stack" testId="about-controller">
                    <h2 className="nx-section-title">Controlador e privacidade</h2>
                    <p className="nx-body">O Nexus é o fornecedor do software e não decide como os seus dados são tratados.</p>
                    <InfoRow label="Controlador" value={controllerLabel(controller)} />
                    {controller?.cnpj ? <InfoRow label="CNPJ" value={controller.cnpj} /> : null}
                    {controller?.dpo_name ? <InfoRow label="Encarregado (DPO)" value={controller.dpo_name} /> : null}
                    {controller?.dpo_email ? <InfoRow label="E-mail do DPO" value={controller.dpo_email} /> : null}
                    {controller?.contact_channel ? <InfoRow label="Canal de privacidade" value={controller.contact_channel} /> : null}
                    {!controller?.dpo_email && controller?.contact_channel ? (
                        <p className="nx-muted">Canal de agente de pequeno porte declarado pelo controlador (Res. CD/ANPD nº 18/2024).</p>
                    ) : null}
                    <div className="nx-legal-links">
                        {links.map((link) => (
                            <ExternalLink key={link.testId} href={link.href} testId={`about-${link.testId}`}>
                                {link.label}
                            </ExternalLink>
                        ))}
                    </div>
                </Card>

                <Card className="nx-stack">
                    <h2 className="nx-section-title">Avisos de terceiros</h2>
                    <ul className="nx-notice-list">
                        <li>Font Awesome Free: ícones CC BY 4.0; código MIT.</li>
                        <li>Fontes Archivo, JetBrains Mono, Geist e Geist Mono: SIL Open Font License 1.1.</li>
                        <li>Leaflet: BSD-2-Clause. React e React DOM: MIT.</li>
                        <li>OpenStreetMap: dados © contribuidores do OpenStreetMap, ODbL. OpenFreeMap: atribuição exigida.</li>
                        <li>Google Maps Platform: uso sujeito aos termos e à atribuição do Google.</li>
                    </ul>
                    <p className="nx-muted">Lista consolidada em THIRD_PARTY_NOTICES e docs/licencas.md.</p>
                </Card>
                <LegalFooter />
            </div>
        </div>
    );
}

export default AccountScreen;
