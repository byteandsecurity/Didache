'use client';

import { useState, useEffect, useCallback } from 'react';

export interface DevTestConfig {
    /** true = allow any day of the week (default on dev); false = simulate Sunday-only production rules */
    anyDayMode: boolean;
    /** true = bypass GPS geofence distance check (default on dev); false = enforce strict church geofence */
    bypassGeofence: boolean;
    /** QR expiration in minutes for testing (e.g., 1 min vs 60 min) */
    qrExpiryMinutes: number;
}

const STORAGE_KEY = 'didache_dev_test_controls';
const EVENT_NAME = 'didache-test-controls-updated';

export const DEFAULT_DEV_TEST_CONFIG: DevTestConfig = {
    anyDayMode: true,
    bypassGeofence: true,
    qrExpiryMinutes: 60,
};

export function getDevTestConfig(): DevTestConfig {
    if (typeof window === 'undefined') {
        return DEFAULT_DEV_TEST_CONFIG;
    }
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return DEFAULT_DEV_TEST_CONFIG;
        const parsed = JSON.parse(raw) as Partial<DevTestConfig>;
        return {
            anyDayMode: typeof parsed.anyDayMode === 'boolean' ? parsed.anyDayMode : DEFAULT_DEV_TEST_CONFIG.anyDayMode,
            bypassGeofence:
                typeof parsed.bypassGeofence === 'boolean'
                    ? parsed.bypassGeofence
                    : DEFAULT_DEV_TEST_CONFIG.bypassGeofence,
            qrExpiryMinutes:
                typeof parsed.qrExpiryMinutes === 'number' && parsed.qrExpiryMinutes > 0
                    ? parsed.qrExpiryMinutes
                    : DEFAULT_DEV_TEST_CONFIG.qrExpiryMinutes,
        };
    } catch {
        return DEFAULT_DEV_TEST_CONFIG;
    }
}

export function setDevTestConfig(updates: Partial<DevTestConfig>): DevTestConfig {
    const next = { ...getDevTestConfig(), ...updates };
    if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: next }));
    }
    return next;
}

export function resetDevTestConfig(): DevTestConfig {
    if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_DEV_TEST_CONFIG));
        window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: DEFAULT_DEV_TEST_CONFIG }));
    }
    return DEFAULT_DEV_TEST_CONFIG;
}

export function useDevTestConfig() {
    const [config, setConfig] = useState<DevTestConfig>(DEFAULT_DEV_TEST_CONFIG);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setConfig(getDevTestConfig());

        const handleSync = () => {
            setConfig(getDevTestConfig());
        };

        window.addEventListener(EVENT_NAME, handleSync);
        window.addEventListener('storage', handleSync);
        return () => {
            window.removeEventListener(EVENT_NAME, handleSync);
            window.removeEventListener('storage', handleSync);
        };
    }, []);

    const updateConfig = useCallback((updates: Partial<DevTestConfig>) => {
        const updated = setDevTestConfig(updates);
        setConfig(updated);
    }, []);

    const resetConfig = useCallback(() => {
        const reset = resetDevTestConfig();
        setConfig(reset);
    }, []);

    return { config, updateConfig, resetConfig };
}