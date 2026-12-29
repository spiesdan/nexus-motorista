/**
 * Tela de ciência do aviso do primeiro login: mostra o contexto do
 * controlador/marca e a retenção técnica que vieram do config público e envia
 * `{ versao, hash, ocorrido_em }` ao BFF. É ciência técnica, não consentimento;
 * não redigita texto legal: aponta para as páginas de privacidade/termos do
 * controlador.
 */
import React, { useCallback, useState } from 'react';
import type { NexusRuntimeConfig } from '../config/runtime';
import type { AvisoConfig } from './notice';

export function NoticeGate({ config, aviso, onAccept }: { config: NexusRuntimeConfig; aviso: AvisoConfig; onAccept: () => Promise<void> }) {
    const [busy, setBusy] = useState(false);
    const [erro, setErro] = useState<string | null>(null);
    const c = config.controller;
    const ret = aviso.retencao ?? {};

    const aceitar = useCallback(async () => {
        if (busy) return;
        setBusy(true);
        setErro(null);
        try {
            await onAccept();
        } catch (err) {
            setErro((err as Error)?.message || 'Não foi possível registrar a ciência agora. Tente novamente.');
        } finally {
            setBusy(false);
        }
    }, [busy, onAccept]);

    return (
        <section className="nexus-card nexus-aviso" aria-labelledby="nexus-aviso-title" data-testid="aviso-ciencia">
            <h1 id="nexus-aviso-title">Aviso de privacidade e uso</h1>
            <p className="nexus-muted">
                Antes de acessar suas cargas, confira como esta instalação trata seus dados. Este registro é a ciência técnica desta versão do aviso
                {config.app.version ? ` (${config.app.version})` : ''}; ele não substitui as páginas de privacidade e termos do controlador.
            </p>
            <dl className="nexus-meta-grid">
                <div>
                    <dt>Controlador</dt>
                    <dd>{c.name || 'Não configurado pela instalação'}</dd>
                </div>
                {c.cnpj ? (
                    <div>
                        <dt>CNPJ</dt>
                        <dd>{c.cnpj}</dd>
                    </div>
                ) : null}
                <div>
                    <dt>Privacidade / DPO</dt>
                    <dd>{c.dpo_email || c.contact_channel || 'Não configurado'}</dd>
                </div>
                <div>
                    <dt>Versão do aviso</dt>
                    <dd>{aviso.versao}</dd>
                </div>
            </dl>
            <ul className="nexus-aviso-lista">
                <li>Sua localização só é enviada enquanto houver uma carga em rota e o app estiver aberto; não há rastreamento em segundo plano.</li>
                <li>O comprovante por foto é opcional; quando enviado, o app trata a imagem no aparelho para remover EXIF/GPS antes do envio.</li>
                {typeof ret.posicao_dias === 'number' ? <li>Retenção técnica da posição: {ret.posicao_dias} dias.</li> : null}
                {typeof ret.credencial_dias === 'number' ? <li>Retenção técnica da credencial: {ret.credencial_dias} dias.</li> : null}
                {typeof ret.ip_dias === 'number' ? <li>Retenção técnica do IP de auditoria: {ret.ip_dias} dias.</li> : null}
                {typeof ret.idempotencia_dias === 'number' ? <li>Retenção técnica das chaves de idempotência: {ret.idempotencia_dias} dias.</li> : null}
            </ul>
            <p className="nexus-muted nexus-small">Hash do contexto exibido: {aviso.hash.slice(0, 12)}… (SHA-256 completo enviado ao servidor com a ciência).</p>
            <div className="nexus-legal-links">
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
            </div>
            {erro ? (
                <p className="nexus-banner nexus-banner-error" role="alert" data-testid="aviso-erro">
                    {erro}
                </p>
            ) : null}
            <div className="nexus-actions">
                <button type="button" className="nexus-button" onClick={() => void aceitar()} disabled={busy} aria-busy={busy} data-testid="aviso-ciente">
                    {busy ? 'Registrando…' : 'Li e estou ciente'}
                </button>
            </div>
        </section>
    );
}
