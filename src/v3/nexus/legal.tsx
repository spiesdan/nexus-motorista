/**
 * Rodapé legal white-label: controlador/DPO/política/termos vêm do config
 * público. O link literal "Código-fonte (AGPL)" fica sempre visível, inclusive
 * sem login (oferta de código-fonte da AGPL-3.0-or-later).
 */
import React from 'react';
import type { NexusRuntimeConfig } from '../config/runtime';

export function SourceOffer({ config }: { config: NexusRuntimeConfig }) {
    const source = config.app.source_url;
    return (
        <a className="nexus-source" href={source} target="_blank" rel="noopener noreferrer" data-testid="source-offer">
            Código-fonte (AGPL)
        </a>
    );
}

export function LegalFooter({ config }: { config: NexusRuntimeConfig }) {
    const c = config.controller;
    const hasController = Boolean(c.name);
    return (
        <footer className="nexus-legal" data-testid="legal-footer">
            {hasController ? (
                <p className="nexus-legal-controller">
                    Controlador: <strong>{c.name}</strong>
                    {c.cnpj ? ` · CNPJ ${c.cnpj}` : ''}
                </p>
            ) : (
                <p className="nexus-legal-controller">Controlador não configurado pela instalação.</p>
            )}
            <p className="nexus-legal-contact">
                {c.dpo_email ? (
                    <>
                        Privacidade / DPO: <a href={`mailto:${c.dpo_email}`}>{c.dpo_email}</a>
                    </>
                ) : c.contact_channel ? (
                    <>Privacidade: {c.contact_channel}</>
                ) : (
                    <>Canal de privacidade não configurado.</>
                )}
            </p>
            <nav className="nexus-legal-links" aria-label="Privacidade e licenças">
                {c.privacy_url ? (
                    <a href={c.privacy_url} target="_blank" rel="noopener noreferrer">
                        Política de privacidade
                    </a>
                ) : null}
                {c.terms_url ? (
                    <a href={c.terms_url} target="_blank" rel="noopener noreferrer">
                        Termos de uso
                    </a>
                ) : null}
                {c.support_url ? (
                    <a href={c.support_url} target="_blank" rel="noopener noreferrer">
                        Ajuda
                    </a>
                ) : null}
                <SourceOffer config={config} />
            </nav>
            <p className="nexus-legal-note">
                {config.app.name}
                {config.app.version ? ` ${config.app.version}` : ''}
                {config.app.commit ? ` (${config.app.commit.slice(0, 12)})` : ''} · O app trata dados de localização apenas
                enquanto houver carga em rota.
            </p>
        </footer>
    );
}
