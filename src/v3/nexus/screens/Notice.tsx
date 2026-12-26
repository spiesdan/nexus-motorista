import React from 'react';
import { useNexus } from '../session';
import { noticeCopy } from '../legal';
import { Banner, Button, Card, ScreenHeader } from '../components/ui';
import { LegalFooter } from '../components/LegalFooter';

export function NoticeScreen() {
    const { config, acknowledgeNoticeNow, signOut, organization, branding } = useNexus();
    const copy = noticeCopy(config);
    return (
        <main className="nx-page nx-page--notice" data-testid="notice-screen">
            <ScreenHeader title={copy.title} subtitle={branding.name} />
            <div className="nx-scroll">
                <Card className="nx-stack">
                    <p className="nx-body">{copy.controllerLine}</p>
                    <p className="nx-body nx-strong">{copy.softwareProviderLine}</p>
                </Card>
                <Card className="nx-stack">
                    <h2 className="nx-section-title">Localização</h2>
                    <p className="nx-body">{copy.locationLine}</p>
                    <h2 className="nx-section-title">Retenção dos dados</h2>
                    <p className="nx-body">{copy.retentionLine}</p>
                    <h2 className="nx-section-title">Comprovante por foto</h2>
                    <p className="nx-body">{copy.photoLine}</p>
                    <h2 className="nx-section-title">Seus direitos</h2>
                    <p className="nx-body">{copy.rightsLine}</p>
                    {organization?.nome ? (
                        <p className="nx-muted" data-testid="notice-org">
                            Empresa: {organization.nome}
                        </p>
                    ) : null}
                </Card>
                <Banner tone="info" testId="notice-not-consent">
                    Ao tocar em “{copy.buttonLabel}”, você só confirma que leu este aviso neste aparelho. Isso não é um consentimento e pode ser revisto com o controlador.
                </Banner>
                <div className="nx-stack">
                    <Button fullWidth onClick={acknowledgeNoticeNow} testId="notice-continue">
                        {copy.buttonLabel}
                    </Button>
                    <Button variant="ghost" fullWidth onClick={() => void signOut()} testId="notice-sign-out">
                        Sair
                    </Button>
                </div>
                <LegalFooter />
            </div>
        </main>
    );
}

export default NoticeScreen;
