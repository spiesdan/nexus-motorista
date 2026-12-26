import React from 'react';
import { useNexus } from '../session';
import { agplLink, controllerLabel, legalLinks } from '../legal';
import { ExternalLink } from './ui';

export function LegalFooter({ showController = true, testId = 'legal-footer' }: { showController?: boolean; testId?: string }) {
    const { config } = useNexus();
    const links = legalLinks(config);
    const agpl = agplLink(config);
    const controller = config.controller;
    return (
        <footer className="nx-legal" data-testid={testId}>
            {showController ? (
                <p className="nx-legal-controller" data-testid="controller-line">
                    Controlador: <strong>{controllerLabel(controller)}</strong>
                    {controller?.cnpj ? ` · CNPJ ${controller.cnpj}` : ''}
                    {controller?.dpo_name ? ` · Encarregado: ${controller.dpo_name}` : ''}
                </p>
            ) : null}
            <nav className="nx-legal-links" aria-label="Links legais e código-fonte">
                {links.map((link) => (
                    <ExternalLink key={link.testId} href={link.href} testId={link.testId}>
                        {link.label}
                    </ExternalLink>
                ))}
                <ExternalLink href={agpl.href} testId="agpl-source-link">
                    {agpl.label}
                </ExternalLink>
            </nav>
        </footer>
    );
}

export default LegalFooter;
