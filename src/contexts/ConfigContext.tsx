import React, { createContext, useContext, useEffect, useMemo, ReactNode } from 'react';
import Env from 'react-native-config';
import Config from '../../navigator.config';
import { config } from '../utils';
import { navigatorConfig } from '../utils/navigator-config';
import { storage } from '../hooks/use-storage';
import { resolveBuildBffBaseUrl } from '../v3/api/bff';

const ConfigContext = createContext();

/**
 * Chaves do antigo vínculo a instância self-hosted. A base P5 só fala com o
 * BFF Nexus definido no build; qualquer vínculo persistido por uma versão
 * anterior é apagado no boot para não sobrar host/credencial de terceiro.
 */
export const LEGACY_INSTANCE_LINK_STORAGE_KEYS = [
    'INSTANCE_LINK_FLEETBASE_HOST',
    'INSTANCE_LINK_FLEETBASE_KEY',
    'INSTANCE_LINK_SOCKETCLUSTER_HOST',
    'INSTANCE_LINK_SOCKETCLUSTER_PORT',
    'INSTANCE_LINK_SOCKETCLUSTER_SECURE',
] as const;

export function clearLegacyInstanceLinkStorage(): void {
    for (const key of LEGACY_INSTANCE_LINK_STORAGE_KEYS) {
        try {
            storage.removeItem(key);
        } catch {
            // Storage indisponível no boot não pode derrubar o app.
        }
    }
}

export const ConfigProvider = ({ children }: { children: ReactNode }) => {
    useEffect(() => {
        clearLegacyInstanceLinkStorage();
    }, []);

    const bffBaseUrl = useMemo(() => resolveBuildBffBaseUrl(), []);

    const value = useMemo(() => {
        return {
            ...Config,
            ...Env,
            navigatorConfig,
            config,
            bffBaseUrl,
        };
    }, [bffBaseUrl]);

    return <ConfigContext.Provider value={value}>{children}</ConfigContext.Provider>;
};

export const useConfig = (): any => {
    const context = useContext(ConfigContext);
    if (!context) {
        throw new Error('useConfig must be used within a ConfigProvider');
    }
    return context;
};
