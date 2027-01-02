import { isNexusBffUrl, normalizeNexusBffBaseUrl, NEXUS_BFF_PATH, resolveBuildBffBaseUrl } from '../bff';
import { ApiError, NavigatorAdapter } from '../NavigatorAdapter';
import { MutationQueue } from '../queue';

const ORIGIN = 'https://nexus.example.test';
const BASE = `${ORIGIN}${NEXUS_BFF_PATH}`;

describe('Nexus BFF base URL', () => {
    it('normalizes an HTTPS build origin to the BFF prefix', () => {
        expect(normalizeNexusBffBaseUrl(ORIGIN)).toBe(BASE);
        expect(normalizeNexusBffBaseUrl(`${ORIGIN}/`)).toBe(BASE);
        expect(normalizeNexusBffBaseUrl(BASE)).toBe(BASE);
    });

    it('rejects external, insecure, credentialed or arbitrary-path inputs', () => {
        for (const value of [
            undefined,
            null,
            '',
            'http://nexus.example.test',
            'https://user:pass@nexus.example.test',
            'https://nexus.example.test/?host=evil',
            'https://nexus.example.test/other',
            'https://nexus.example.test/api/v1/expedicao/motorista-app/../other',
            'not a url',
        ]) {
            expect({ value, result: normalizeNexusBffBaseUrl(value) }).toEqual({ value, result: null });
        }
    });

    it('reads only NEXUS_BFF_ORIGIN from build env — legacy host keys are ignored', () => {
        expect(resolveBuildBffBaseUrl({ NEXUS_BFF_ORIGIN: ORIGIN })).toBe(BASE);
        expect(resolveBuildBffBaseUrl({ FLEETBASE_HOST: ORIGIN })).toBeNull();
        expect(resolveBuildBffBaseUrl({})).toBeNull();
    });

    it('recognises only URLs inside the BFF prefix on the build origin', () => {
        expect(isNexusBffUrl(`${BASE}/orders`, BASE)).toBe(true);
        expect(isNexusBffUrl(BASE, BASE)).toBe(true);
        expect(isNexusBffUrl(`${ORIGIN}/api/v1/motorista-app/orders`, BASE)).toBe(false);
        expect(isNexusBffUrl('https://evil.example/api/v1/expedicao/motorista-app/orders', BASE)).toBe(false);
        expect(isNexusBffUrl('http://evil.example/api/v1/expedicao/motorista-app/orders', BASE)).toBe(false);
    });
});

describe('NavigatorAdapter fail-closed BFF', () => {
    let fetchMock: jest.Mock;
    beforeEach(() => {
        fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 200, statusText: 'OK', json: () => Promise.resolve({}) });
        (globalThis as unknown as { fetch: jest.Mock }).fetch = fetchMock;
    });

    it('requires an explicit HTTPS host (no default)', () => {
        expect(() => new NavigatorAdapter({ host: '', queue: new MutationQueue() })).toThrow('Nexus BFF endpoint is not configured for this build');
        expect(() => new NavigatorAdapter({ host: 'http://nexus.example.test', queue: new MutationQueue() })).toThrow('Nexus BFF endpoint is not configured for this build');
        expect(() => new NavigatorAdapter({ host: `${ORIGIN}/other`, queue: new MutationQueue() })).toThrow('Nexus BFF endpoint is not configured for this build');
    });

    it('sends requests only under the BFF prefix on the build origin', async () => {
        const adapter = new NavigatorAdapter({ host: ORIGIN, queue: new MutationQueue() });
        await adapter.get('orders');
        expect(fetchMock).toHaveBeenCalledWith(`${BASE}/orders`, expect.anything());
        expect(adapter.absoluteUrl('ledger/v1', 'wallet/balance')).toBe(`${BASE}/ledger/v1/wallet/balance`);
    });

    it('rejects absolute/external URLs and path escapes before fetch', async () => {
        const adapter = new NavigatorAdapter({ host: BASE, queue: new MutationQueue() });
        await expect(
            adapter.get('orders', {}, { url: `https://evil.example${NEXUS_BFF_PATH}/orders` })
        ).rejects.toMatchObject({ message: 'Request outside the Nexus BFF endpoint' });
        await expect(adapter.get('orders', {}, { url: 'https://nexus.example.test/other/orders' })).rejects.toBeInstanceOf(ApiError);
        expect(() => adapter.get('../secret')).toThrow('Invalid BFF request path');
        expect(fetchMock).not.toHaveBeenCalled();
    });
});
