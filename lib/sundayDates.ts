const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
];

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function toLocalDateKey(raw?: unknown): string {
    if (!raw) {
        const now = new Date();
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, '0');
        const d = String(now.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    if (raw instanceof Date) {
        if (Number.isNaN(raw.getTime())) return '';
        const y = raw.getFullYear();
        const m = String(raw.getMonth() + 1).padStart(2, '0');
        const d = String(raw.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    if (typeof raw === 'string') {
        const trimmed = raw.trim();
        const isoMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})$/);
        if (isoMatch) return isoMatch[1];

        const prefixMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
        if (prefixMatch) return prefixMatch[1];

        const parsed = new Date(trimmed);
        if (!Number.isNaN(parsed.getTime())) {
            const y = parsed.getFullYear();
            const m = String(parsed.getMonth() + 1).padStart(2, '0');
            const d = String(parsed.getDate()).padStart(2, '0');
            return `${y}-${m}-${d}`;
        }
    }

    return '';
}

export function isSundayDateStr(dateStr: string): boolean {
    const key = toLocalDateKey(dateStr);
    const [y, m, d] = key.split('-').map(Number);
    if (!y || !m || !d) return false;
    return new Date(y, m - 1, d).getDay() === 0;
}

export function formatSundayDateLabel(dateStr: string): string {
    const key = toLocalDateKey(dateStr);
    const [y, m, d] = key.split('-').map(Number);
    if (!y || !m || !d) return dateStr;
    const dayIdx = new Date(y, m - 1, d).getDay();
    const monthName = MONTH_NAMES[m - 1] ?? String(m).padStart(2, '0');
    return `${WEEKDAY_NAMES[dayIdx] ?? 'Sun'}, ${monthName.slice(0, 3)} ${d}, ${y}`;
}