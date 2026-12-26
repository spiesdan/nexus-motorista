/** LGPD N1: textos, ciência local de avisos, links do controlador e oferta AGPL. */
import type { RuntimeConfig, RuntimeController } from '../config/runtime';
import { isSafeUrl, sourceLink } from '../config/runtime';
import { readJSON, writeJSON, removeKey } from '../api/storage';

export const NOTICE_VERSION = 'n1-2026-12-26';
export const NOTICE_PREFIX = 'nexus.motorista.notice.';

export interface NoticeAck {
    notice_version: string;
    acknowledged_at: string;
}

export function noticeKey(orgId: string, userId: string): string {
    return `${NOTICE_PREFIX}${orgId}.${userId}`;
}

export function readNoticeAck(orgId?: string | null, userId?: string | null): NoticeAck | null {
    if (!orgId || !userId) return null;
    const ack = readJSON<NoticeAck | null>(noticeKey(orgId, userId), null);
    if (!ack || typeof ack.acknowledged_at !== 'string' || ack.notice_version !== NOTICE_VERSION) return null;
    return ack;
}

/** "Entendi e continuar" = ciência local (versão + data/hora), não consentimento. */
export function acknowledgeNotice(orgId: string, userId: string, now: Date = new Date()): NoticeAck {
    const ack: NoticeAck = { notice_version: NOTICE_VERSION, acknowledged_at: now.toISOString() };
    writeJSON(noticeKey(orgId, userId), ack);
    return ack;
}

export function clearNoticeAck(orgId?: string | null, userId?: string | null): void {
    if (!orgId || !userId) return;
    removeKey(noticeKey(orgId, userId));
}

export function controllerLabel(controller: RuntimeController | null | undefined): string {
    return controller?.name?.trim() || 'o operador da instalação';
}

export interface LegalLink {
    label: string;
    href: string;
    testId: string;
}

export function legalLinks(config: Pick<RuntimeConfig, 'controller'>): LegalLink[] {
    const c = config.controller;
    if (!c) return [];
    const links: LegalLink[] = [];
    if (c.privacy_url && isSafeUrl(c.privacy_url)) links.push({ label: 'Política de privacidade', href: c.privacy_url, testId: 'legal-privacy' });
    if (c.terms_url && isSafeUrl(c.terms_url)) links.push({ label: 'Termos de uso', href: c.terms_url, testId: 'legal-terms' });
    if (c.dpo_email) links.push({ label: `DPO: ${c.dpo_email}`, href: `mailto:${c.dpo_email}`, testId: 'legal-dpo' });
    else if (c.contact_channel) links.push({ label: 'Canal de privacidade', href: isSafeUrl(c.contact_channel) ? c.contact_channel : `mailto:${c.contact_channel}`, testId: 'legal-contact' });
    if (c.support_url && isSafeUrl(c.support_url)) links.push({ label: 'Suporte', href: c.support_url, testId: 'legal-support' });
    return links;
}

export function agplLink(config: Pick<RuntimeConfig, 'source'>): { label: string; href: string } {
    return { label: 'Código-fonte (AGPL)', href: sourceLink(config) };
}

export interface NoticeCopy {
    version: string;
    title: string;
    controllerLine: string;
    softwareProviderLine: string;
    locationLine: string;
    retentionLine: string;
    photoLine: string;
    rightsLine: string;
    buttonLabel: string;
}

export function noticeCopy(config: Pick<RuntimeConfig, 'controller'>): NoticeCopy {
    const controller = controllerLabel(config.controller);
    return {
        version: NOTICE_VERSION,
        title: 'Antes de começar o seu turno',
        controllerLine: `Este app é usado por ${controller} para organizar entregas e registrar o que acontece na rota.`,
        softwareProviderLine: 'O Nexus é o fornecedor do software e não decide como os seus dados são tratados. Quem decide é o controlador acima.',
        locationLine:
            'Localização em rota: usada só enquanto você está logado, com uma carga em rota e o app aberto, para registrar onde a entrega está. Sem o app aberto não há rastreamento em segundo plano.',
        retentionLine:
            'Retenção: localização por até 90 dias após a conclusão da carga; credencial apagada em até 30 dias após expirar ou ser revogada; endereço IP por até 90 dias; idempotência e fila por até 7 dias; foto de comprovante pelo prazo definido na política do controlador. A fila offline é apagada ao sair.',
        photoLine: 'A foto é opcional — você pode concluir a entrega sem foto. Se alguém aparecer na imagem, avise a pessoa e evite enquadrar terceiros.',
        rightsLine:
            'Você pode pedir acesso, correção ou exclusão dos seus dados e falar com o encarregado (DPO) pelos canais do controlador na política de privacidade.',
        buttonLabel: 'Entendi e continuar',
    };
}
