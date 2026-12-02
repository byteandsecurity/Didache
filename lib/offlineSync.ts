import {
    syncOfflineAttendanceBatch,
    syncOfflineGuestAttendanceBatch,
    syncPendingCheckInQueue,
    OfflineAttendancePayload,
    OfflineGuestAttendancePayload,
} from '@/app/actions/attendance';

export interface PendingCheckIn {
    user_id: string;
    session_id?: string;
    session_date?: string;
    checked_in_at: string;
}

interface StoredOfflineAttendance extends OfflineAttendancePayload {
    synced?: boolean;
}

interface StoredOfflineGuestAttendance extends OfflineGuestAttendancePayload {
    synced?: boolean;
}

const MEMBER_ATTENDANCE_KEY = 'didache_offline_attendance';
const GUEST_ATTENDANCE_KEY = 'didache_offline_guest_attendance';
const QUEUE_KEY = 'didache_offline_queue';

function getLocalDateKey(date = new Date()): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

async function registerBackgroundSync(tag: string) {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    try {
        const registration = await navigator.serviceWorker.ready;
        if ('sync' in registration) {
            await (
                registration as ServiceWorkerRegistration & {
                    sync: { register: (syncTag: string) => Promise<void> };
                }
            ).sync.register(tag);
        }
    } catch (err) {
        console.warn(`Background sync registration skipped for ${tag}:`, err);
    }
}

// 1. Record member check-in locally and flush immediately if online
export async function recordAttendance(userId: string, _sessionId?: string, sessionDate?: string) {
    try {
        if (typeof window === 'undefined') {
            return { success: false, offline: true };
        }

        const offlineQueue: StoredOfflineAttendance[] = JSON.parse(
            localStorage.getItem(MEMBER_ATTENDANCE_KEY) || '[]'
        );

        const newRecord: StoredOfflineAttendance = {
            user_id: userId,
            session_date: (sessionDate || getLocalDateKey()).slice(0, 10),
            checked_in_at: new Date().toISOString(),
            synced: false,
        };

        offlineQueue.push(newRecord);
        localStorage.setItem(MEMBER_ATTENDANCE_KEY, JSON.stringify(offlineQueue));

        await registerBackgroundSync('sync-attendance');

        if (navigator.onLine) {
            await syncOfflineAttendance();
        }

        return { success: true, offline: !navigator.onLine };
    } catch (err) {
        console.error('Failed to record attendance offline:', err);
        return { success: false, offline: true };
    }
}

// 2. Record guest check-in locally and flush immediately if online
export async function recordGuestAttendance(guestId: string, sessionDate: string) {
    try {
        if (typeof window === 'undefined') {
            return { success: false, offline: true };
        }

        const offlineQueue: StoredOfflineGuestAttendance[] = JSON.parse(
            localStorage.getItem(GUEST_ATTENDANCE_KEY) || '[]'
        );

        const newRecord: StoredOfflineGuestAttendance = {
            guest_id: guestId,
            session_date: (sessionDate || getLocalDateKey()).slice(0, 10),
            checked_in_at: new Date().toISOString(),
            synced: false,
        };

        offlineQueue.push(newRecord);
        localStorage.setItem(GUEST_ATTENDANCE_KEY, JSON.stringify(offlineQueue));

        await registerBackgroundSync('sync-guest-attendance');

        if (navigator.onLine) {
            await syncOfflineGuestAttendance();
        }

        return { success: true, offline: !navigator.onLine };
    } catch (err) {
        console.error('Failed to record guest attendance offline:', err);
        return { success: false, offline: true };
    }
}

// 3. Save to localStorage check-in queue
export function saveToOfflineQueue(record: PendingCheckIn) {
    try {
        if (typeof window === 'undefined') return;
        const existing: PendingCheckIn[] = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
        const recordDate = (record.session_date || record.checked_in_at || '').slice(0, 10);
        const filtered = existing.filter((item) => {
            const itemDate = (item.session_date || item.checked_in_at || '').slice(0, 10);
            return !(item.user_id === record.user_id && itemDate === recordDate);
        });
        filtered.push({
            ...record,
            session_date: recordDate,
        });
        localStorage.setItem(QUEUE_KEY, JSON.stringify(filtered));
    } catch (e) {
        console.error('Failed to save offline check-in queue:', e);
    }
}

export async function syncOfflineAttendance() {
    if (typeof window === 'undefined' || !navigator.onLine) return;

    try {
        const queue: StoredOfflineAttendance[] = JSON.parse(
            localStorage.getItem(MEMBER_ATTENDANCE_KEY) || '[]'
        );
        const unsynced = queue.filter((item) => !item.synced);
        if (unsynced.length === 0) return;

        const res = await syncOfflineAttendanceBatch(
            unsynced.map(({ user_id, session_date, checked_in_at }) => ({
                user_id,
                session_date,
                checked_in_at,
            }))
        );

        if (res.success) {
            localStorage.removeItem(MEMBER_ATTENDANCE_KEY);
        }
    } catch (err) {
        console.error('Error syncing offline member attendance:', err);
    }
}

export async function syncOfflineGuestAttendance() {
    if (typeof window === 'undefined' || !navigator.onLine) return;

    try {
        const queue: StoredOfflineGuestAttendance[] = JSON.parse(
            localStorage.getItem(GUEST_ATTENDANCE_KEY) || '[]'
        );
        const unsynced = queue.filter((item) => !item.synced);
        if (unsynced.length === 0) return;

        const res = await syncOfflineGuestAttendanceBatch(
            unsynced.map(({ guest_id, session_date, checked_in_at }) => ({
                guest_id,
                session_date,
                checked_in_at,
            }))
        );

        if (res.success) {
            localStorage.removeItem(GUEST_ATTENDANCE_KEY);
        }
    } catch (err) {
        console.error('Error syncing offline guest attendance:', err);
    }
}

// 4. Sync pending queue to Neon when back online
export async function syncOfflineQueue() {
    if (typeof window === 'undefined' || !navigator.onLine) return;

    await Promise.all([syncOfflineAttendance(), syncOfflineGuestAttendance()]);

    try {
        const queue: PendingCheckIn[] = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
        if (queue.length === 0) return;

        const normalizedQueue = queue.map((item) => ({
            user_id: item.user_id,
            session_date: (item.session_date || item.checked_in_at || '').slice(0, 10),
            checked_in_at: item.checked_in_at,
        }));

        const res = await syncPendingCheckInQueue(normalizedQueue);

        if (res.success) {
            localStorage.removeItem(QUEUE_KEY);
            console.log('Successfully synced offline attendance records to Neon!');
        }
    } catch (err) {
        console.error('Error syncing offline queue:', err);
    }
}