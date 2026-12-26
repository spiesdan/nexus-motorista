declare const __DEV__: boolean;
declare const __WEB_CONFIG__: Record<string, string | undefined>;
declare const __APP_VERSION__: string;
declare const __APP_COMMIT__: string;
declare const __AGPL_SOURCE_URL__: string;

interface Window {
    __NEXUS_API_BASE__?: string;
    google?: any;
    gm_authFailure?: () => void;
    __nexusConfig?: unknown;
}
