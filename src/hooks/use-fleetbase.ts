import { useMemo, useState, useEffect, useCallback } from 'react';
import Fleetbase from '@fleetbase/sdk';
import { useConfig } from '../contexts/ConfigContext';
import useStorage from './use-storage';
import { NavigatorAdapter } from '../v3/api/NavigatorAdapter';
import { MutationQueue } from '../v3/api/queue';

const useFleetbase = () => {
    const { bffBaseUrl } = useConfig();
    const [error, setError] = useState<Error | null>(null);
    const [authToken] = useStorage('_driver_token');
    const [fleetbase, setFleetbase] = useState<Fleetbase | null>(null);

    const hasFleetbaseConfig = useCallback(() => Boolean(bffBaseUrl), [bffBaseUrl]);

    useEffect(() => {
        if (!bffBaseUrl) {
            setFleetbase(null);
            setError(null);
            return;
        }

        try {
            const adapter = new NavigatorAdapter({
                host: bffBaseUrl,
                userToken: authToken ?? undefined,
                queue: new MutationQueue(),
            });
            setFleetbase(new Fleetbase(authToken ?? 'unconfigured', { host: bffBaseUrl, adapter }));
            setError(null);
        } catch (initializationError) {
            setFleetbase(null);
            setError(initializationError as Error);
        }
    }, [authToken, bffBaseUrl]);

    // Memoize the adapter so that its reference only changes when the fleetbase instance updates.
    const adapter = useMemo(() => {
        if (!fleetbase) return null;
        return fleetbase.getAdapter();
    }, [fleetbase, authToken]);

    // Memoize the returned object to prevent unnecessary re-renders.
    const api = useMemo(
        () => ({
            fleetbase,
            adapter,
            error,
            hasFleetbaseConfig,
        }),
        [fleetbase, adapter, error, hasFleetbaseConfig]
    );

    return api;
};

export default useFleetbase;
