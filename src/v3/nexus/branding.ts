import type { RuntimeConfig } from '../config/runtime';
import { DEFAULT_BRAND_NAME } from '../config/runtime';

export interface ResolvedBranding {
    name: string;
    logoUrl: string | null;
    primary: string | null;
}

export function resolveBranding(config: Pick<RuntimeConfig, 'branding'> | null | undefined): ResolvedBranding {
    const branding = config?.branding;
    return {
        name: branding?.name?.trim() || DEFAULT_BRAND_NAME,
        logoUrl: branding?.logo_url ?? null,
        primary: branding?.primary && /^#[0-9a-fA-F]{6}$/.test(branding.primary) ? branding.primary.toUpperCase() : null,
    };
}

function luminance(hex: string): number {
    const value = hex.replace('#', '');
    const channels = [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16) / 255);
    const linear = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrast(a: number, b: number): number {
    const lighter = Math.max(a, b);
    const darker = Math.min(a, b);
    return (lighter + 0.05) / (darker + 0.05);
}

export function onColorFor(hex: string): string {
    const bg = luminance(hex);
    const white = contrast(1, bg);
    const ink = contrast(luminance('#0B1017'), bg);
    return ink >= white ? '#0B1017' : '#FFFFFF';
}

/** Variáveis CSS da marca runtime (cores primárias; troca dinâmica completa fica N3). */
export function brandCssVars(config: Pick<RuntimeConfig, 'branding'> | null | undefined): Record<string, string> {
    const branding = resolveBranding(config);
    const vars: Record<string, string> = {};
    if (branding.primary) {
        vars['--nx-primary'] = branding.primary;
        vars['--nx-on-primary'] = onColorFor(branding.primary);
    }
    return vars;
}

export function applyBrandingToDocument(config: Pick<RuntimeConfig, 'branding'> | null | undefined): ResolvedBranding {
    const branding = resolveBranding(config);
    if (typeof document !== 'undefined') {
        const root = document.documentElement;
        for (const [key, value] of Object.entries(brandCssVars(config))) root.style.setProperty(key, value);
        if (branding.primary) {
            root.style.removeProperty('--nx-primary');
            root.style.setProperty('--nx-primary', branding.primary);
            root.style.setProperty('--nx-on-primary', onColorFor(branding.primary));
        }
        if (typeof document !== 'undefined') document.title = branding.name;
    }
    return branding;
}
