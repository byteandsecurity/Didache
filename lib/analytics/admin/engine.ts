import { MemberProfile, GuestProfile, AttendanceRecord } from '@/types/admin';

export interface GuestAttendanceRecord {
    id: string;
    guest_id: string;
    guest_name?: string;
    session_date: string;
    created_at?: string;
    [key: string]: unknown;
}

export interface DailyMetrics {
    date: string;
    status: 'Completed' | 'Ongoing' | 'Not Yet - No Data';
    totalMembers: number;
    present: number;
    absent: number;
    visitors: number;
    newMembers: number;
    firstTimers: number;
    totalInRoom: number;
    attendanceRate: number;
    absenceRate: number;
    visitorRate: number;
    newMemberRate: number;
    visitorConversion: number;
    firstTimerRate: number;
    comparisonVsLastSunday?: {
        attendanceDiff: number;
        attendancePercentDiff: number;
        visitorsDiff: number;
    };
    attendeesList: MemberProfile[];
    absenteesList: MemberProfile[];
    visitorsList: GuestAttendanceRecord[];
}

export interface MonthlyMetrics {
    monthKey: string;
    monthTitle: string;
    sundayCount: number;
    completedSundaysCount: number;
    dailyCards: DailyMetrics[];
    totalMembersStart: number;
    totalMembersEnd: number;
    averagePresent: number;
    averageAttendanceRate: number;
    averageVisitorsPerSunday: number;
    totalVisitorVisits: number;
    uniqueVisitors: number;
    totalNewMembers: number;
    monthlyGrowthRate: number;
    bestSundayByCount: { label: string; count: number };
    worstSundayByCount: { label: string; count: number };
    bestSundayByRate: { label: string; rate: number };
    worstSundayByRate: { label: string; rate: number };
    firstTimersCount: number;
    returningVisitorsCount: number;
    repeatVisitorsCount: number;
    repeatRate: number;
    visitorsCameTwice: number;
    visitorsCameThreePlus: number;
    visitorConversionMonth: number;
    retentionRate3PlusSundays: number;
    highlyConsistentCount: number;
    atRiskZeroAttendanceCount: number;
    slippingOneAttendanceCount: number;
    status: 'Ongoing' | 'Completed' | 'Not Yet - No Data';
    momComparison: {
        attendanceRateDiff: number;
        averagePresentDiff: number;
        visitorsDiff: number;
        newMembersDiff: number;
        verdict: string;
    };
}

export interface QuarterlyMetrics {
    quarterKey: string;
    quarterTitle: string;
    monthlyCards: MonthlyMetrics[];
    totalMembersStart: number;
    totalMembersEnd: number;
    quarterGrowthRate: number;
    averageAttendanceRateQuarter: number;
    averagePresentQuarter: number;
    totalVisitorVisitsQuarter: number;
    uniqueVisitorsQuarter: number;
    totalNewMembersQuarter: number;
    quarterVisitorConversion: number;
    repeatVisitorRateQuarter: number;
    bestMonthByRate: { label: string; rate: number };
    worstMonthByRate: { label: string; rate: number };
    bestSundayInQuarter: { label: string; count: number; rate: number };
    worstSundayInQuarter: { label: string; count: number; rate: number };
    retentionQuarter: number;
    status: 'Ongoing' | 'Completed' | 'Not Yet - No Data';
    qoqComparison: {
        membersDiffPercent: number;
        attendanceRateDiff: number;
        visitorsDiff: number;
        newMembersDiff: number;
        verdict: string;
    };
}

export interface YearlyMetrics {
    yearKey: string;
    yearTitle: string;
    quarterlyCards: QuarterlyMetrics[];
    membersStartOfYear: number;
    membersEndOfYear: number;
    yearlyGrowthRate: number;
    averageAttendanceRateYear: number;
    averagePresentYear: number;
    totalVisitorVisitsYear: number;
    uniqueVisitorsYear: number;
    totalNewMembersYear: number;
    yearlyVisitorConversion: number;
    repeatVisitorRateYear: number;
    bestQuarterByRate: { label: string; rate: number };
    worstQuarterByRate: { label: string; rate: number };
    bestSundayInYear: { label: string; count: number };
    bestMonthInYear: string;
    mostConsistentMembers: MemberProfile[];
    atRiskYearlyMembers: MemberProfile[];
    turnoverRate: number;
    yoyComparison: {
        attendanceRateDiff: number;
        growthDiff: number;
        visitorsDiff: number;
        newMembersDiff: number;
        verdict: string;
    };
}

const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
];

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function toLocalDateKeyFromDate(d: Date): string {
    if (Number.isNaN(d.getTime())) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function toDateKey(raw: unknown): string {
    if (!raw) return '';
    if (raw instanceof Date) {
        return toLocalDateKeyFromDate(raw);
    }
    if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (!trimmed) return '';
        const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (match) {
            const y = Number(match[1]);
            const m = Number(match[2]);
            const d = Number(match[3]);
            if (y >= 1900 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
                return `${match[1]}-${match[2]}-${match[3]}`;
            }
        }
        const parsed = new Date(trimmed);
        if (!Number.isNaN(parsed.getTime())) {
            return toLocalDateKeyFromDate(parsed);
        }
    }
    return '';
}

function getAttendanceDateKey(record: AttendanceRecord | GuestAttendanceRecord): string {
    const rec = record as Record<string, unknown>;
    return toDateKey(rec.session_date ?? rec.date ?? rec.checked_in_at ?? rec.attended_at ?? rec.created_at);
}

function getMemberIdFromRecord(record: AttendanceRecord): string {
    const rec = record as Record<string, unknown>;
    const candidate = record.user_id ?? record.profile_id ?? rec.member_id ?? rec.id ?? '';
    return String(candidate).trim();
}

function getMemberIds(member: MemberProfile): string[] {
    const rec = member as unknown as Record<string, unknown>;
    const ids = new Set<string>();
    if (member.id) ids.add(String(member.id).trim());
    if (rec.user_id) ids.add(String(rec.user_id).trim());
    if (rec.profile_id) ids.add(String(rec.profile_id).trim());
    if (rec.member_id) ids.add(String(rec.member_id).trim());
    return Array.from(ids).filter(Boolean);
}

function isMemberPresentForSet(member: MemberProfile, presentIds: Set<string>): boolean {
    return getMemberIds(member).some((id) => presentIds.has(id));
}

export function formatDateLabel(dateStr: string): string {
    const key = toDateKey(dateStr);
    if (!key) return dateStr || 'Unknown Date';
    const [y, m, d] = key.split('-').map(Number);
    if (!y || !m || !d || m < 1 || m > 12 || d < 1 || d > 31) return key;
    const localDate = new Date(y, m - 1, d);
    const dayIdx = localDate.getDay();
    const monthName = MONTH_NAMES[m - 1];
    return `${WEEKDAY_NAMES[dayIdx]}, ${monthName.slice(0, 3)} ${d}, ${y}`;
}

export function formatMonthTitle(monthKey: string): string {
    const match = monthKey.trim().match(/^(\d{4})-(\d{2})$/);
    if (!match) return monthKey || 'Unknown Month';
    const year = Number(match[1]);
    const monthIdx = Number(match[2]) - 1;
    if (!year || Number.isNaN(monthIdx) || monthIdx < 0 || monthIdx > 11) {
        return monthKey;
    }
    return `${MONTH_NAMES[monthIdx]} ${year}`;
}

export function computeDailyMetrics(
    dateStr: string,
    members: MemberProfile[],
    attendance: AttendanceRecord[],
    guestAttendance: GuestAttendanceRecord[],
    _guestProfiles: GuestProfile[],
    previousSundayDaily?: DailyMetrics,
    referenceDateKey = ''
): DailyMetrics {
    const cleanDate = toDateKey(dateStr);
    const hasRef = /^\d{4}-\d{2}-\d{2}$/.test(referenceDateKey);
    const isFuture = hasRef && cleanDate > referenceDateKey;
    const isToday = hasRef && cleanDate === referenceDateKey;

    const presentMemberIds = new Set<string>(
        attendance
            .filter((a) => getAttendanceDateKey(a) === cleanDate)
            .map((a) => getMemberIdFromRecord(a))
            .filter(Boolean)
    );

    const activeMembers = members.filter((m) => {
        if (m.is_deleted) return false;
        if (isMemberPresentForSet(m, presentMemberIds)) return true;
        const createdKey = toDateKey(m.created_at);
        return !createdKey || !cleanDate || createdKey <= cleanDate;
    });

    const totalMembers = activeMembers.length;
    const attendeesList = activeMembers.filter((m) => isMemberPresentForSet(m, presentMemberIds));
    const absenteesList = activeMembers.filter((m) => !isMemberPresentForSet(m, presentMemberIds));
    const present = attendeesList.length;

    const todayGuestAtt = guestAttendance.filter((g) => getAttendanceDateKey(g) === cleanDate);
    const visitors = todayGuestAtt.length;

    if (isFuture) {
        return {
            date: cleanDate || dateStr,
            status: 'Not Yet - No Data',
            totalMembers,
            present: 0,
            absent: totalMembers,
            visitors: 0,
            newMembers: 0,
            firstTimers: 0,
            totalInRoom: 0,
            attendanceRate: 0,
            absenceRate: totalMembers > 0 ? 100 : 0,
            visitorRate: 0,
            newMemberRate: 0,
            visitorConversion: 0,
            firstTimerRate: 0,
            attendeesList: [],
            absenteesList: activeMembers,
            visitorsList: [],
        };
    }

    const status = isToday && present === 0 && visitors === 0 ? 'Ongoing' : 'Completed';
    const absent = Math.max(0, totalMembers - present);
    const newMembers = activeMembers.filter((m) => cleanDate && toDateKey(m.created_at) === cleanDate).length;

    const firstTimers = todayGuestAtt.filter((g) => {
        const allVisitsForGuest = guestAttendance.filter((ga) => String(ga.guest_id) === String(g.guest_id));
        const earliestVisit = allVisitsForGuest.reduce(
            (earliest, curr) => {
                const currKey = getAttendanceDateKey(curr);
                return currKey && (!earliest || currKey < earliest) ? currKey : earliest;
            },
            ''
        );
        return earliestVisit === cleanDate;
    }).length;

    const totalInRoom = present + visitors;
    const attendanceRate = totalMembers > 0 ? Number(((present / totalMembers) * 100).toFixed(1)) : 0;
    const absenceRate = totalMembers > 0 ? Number(((absent / totalMembers) * 100).toFixed(1)) : 0;
    const visitorRate = totalInRoom > 0 ? Number(((visitors / totalInRoom) * 100).toFixed(1)) : 0;
    const newMemberRate = totalMembers > 0 ? Number(((newMembers / totalMembers) * 100).toFixed(1)) : 0;
    const visitorConversion = visitors > 0 ? Number(((newMembers / visitors) * 100).toFixed(1)) : 0;
    const firstTimerRate = visitors > 0 ? Number(((firstTimers / visitors) * 100).toFixed(1)) : 0;

    let comparisonVsLastSunday = undefined;
    if (previousSundayDaily && previousSundayDaily.status === 'Completed') {
        comparisonVsLastSunday = {
            attendanceDiff: present - previousSundayDaily.present,
            attendancePercentDiff: Number((attendanceRate - previousSundayDaily.attendanceRate).toFixed(1)),
            visitorsDiff: visitors - previousSundayDaily.visitors,
        };
    }

    return {
        date: cleanDate || dateStr,
        status,
        totalMembers,
        present,
        absent,
        visitors,
        newMembers,
        firstTimers,
        totalInRoom,
        attendanceRate,
        absenceRate,
        visitorRate,
        newMemberRate,
        visitorConversion,
        firstTimerRate,
        comparisonVsLastSunday,
        attendeesList,
        absenteesList,
        visitorsList: todayGuestAtt,
    };
}

export function computeMonthlyMetrics(
    monthKey: string,
    monthTitle: string,
    sundayDates: string[],
    members: MemberProfile[],
    attendance: AttendanceRecord[],
    guestAttendance: GuestAttendanceRecord[],
    guestProfiles: GuestProfile[],
    previousMonth?: MonthlyMetrics,
    referenceDateKey = ''
): MonthlyMetrics {
    const validDates = (sundayDates || [])
        .map((d) => toDateKey(d))
        .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));

    const dailyCards: DailyMetrics[] = validDates.map((dateStr, idx, arr) => {
        const prev = idx > 0
            ? computeDailyMetrics(arr[idx - 1], members, attendance, guestAttendance, guestProfiles, undefined, referenceDateKey)
            : undefined;
        return computeDailyMetrics(dateStr, members, attendance, guestAttendance, guestProfiles, prev, referenceDateKey);
    });

    const completedCards = dailyCards.filter((c) => c.status === 'Completed' || c.status === 'Ongoing');
    const sundayCount = validDates.length;
    const completedSundaysCount = completedCards.length;

    const currentMonthKey = referenceDateKey.slice(0, 7);
    const status = !currentMonthKey
        ? 'Completed'
        : monthKey === currentMonthKey
            ? 'Ongoing'
            : monthKey > currentMonthKey
                ? 'Not Yet - No Data'
                : 'Completed';

    const nonDeletedMembers = members.filter((m) => !m.is_deleted);
    const totalMembersStart = nonDeletedMembers.filter((m) => {
        const createdMonth = toDateKey(m.created_at).slice(0, 7);
        return Boolean(createdMonth) && createdMonth < monthKey;
    }).length;
    const totalMembersEnd = nonDeletedMembers.filter((m) => {
        const createdMonth = toDateKey(m.created_at).slice(0, 7);
        return !createdMonth || createdMonth <= monthKey;
    }).length;
    const monthlyGrowthRate = totalMembersStart > 0
        ? Number((((totalMembersEnd - totalMembersStart) / totalMembersStart) * 100).toFixed(1))
        : 0;

    const averagePresent = completedSundaysCount > 0
        ? Number((completedCards.reduce((acc, c) => acc + c.present, 0) / completedSundaysCount).toFixed(1))
        : 0;
    const averageAttendanceRate = completedSundaysCount > 0
        ? Number((completedCards.reduce((acc, c) => acc + c.attendanceRate, 0) / completedSundaysCount).toFixed(1))
        : 0;

    const monthGuestAtt = guestAttendance.filter((g) => getAttendanceDateKey(g).slice(0, 7) === monthKey);
    const totalVisitorVisits = monthGuestAtt.length;
    const uniqueVisitors = new Set(monthGuestAtt.map((g) => g.guest_id).filter(Boolean)).size;
    const averageVisitorsPerSunday = completedSundaysCount > 0
        ? Number((totalVisitorVisits / completedSundaysCount).toFixed(1))
        : 0;

    const visitCountsMap: Record<string, number> = {};
    monthGuestAtt.forEach((g) => {
        const gid = String(g.guest_id || '');
        if (!gid) return;
        visitCountsMap[gid] = (visitCountsMap[gid] || 0) + 1;
    });

    const visitorsCameTwice = Object.values(visitCountsMap).filter((count) => count === 2).length;
    const visitorsCameThreePlus = Object.values(visitCountsMap).filter((count) => count >= 3).length;
    const repeatVisitorsCount = visitorsCameTwice + visitorsCameThreePlus;
    const repeatRate = uniqueVisitors > 0 ? Number(((repeatVisitorsCount / uniqueVisitors) * 100).toFixed(1)) : 0;

    const totalNewMembers = nonDeletedMembers.filter((m) => toDateKey(m.created_at).slice(0, 7) === monthKey).length;
    const visitorConversionMonth = uniqueVisitors > 0 ? Number(((totalNewMembers / uniqueVisitors) * 100).toFixed(1)) : 0;

    const firstTimersCount = monthGuestAtt.filter((g) => {
        const allVisits = guestAttendance.filter((ga) => String(ga.guest_id) === String(g.guest_id));
        const earliest = allVisits.reduce(
            (min, curr) => {
                const currKey = getAttendanceDateKey(curr);
                return currKey && (!min || currKey < min) ? currKey : min;
            },
            ''
        );
        return earliest.slice(0, 7) === monthKey;
    }).length;
    const returningVisitorsCount = Math.max(0, uniqueVisitors - firstTimersCount);

    let bestSundayByCount = { label: 'None', count: 0 };
    let worstSundayByCount = { label: 'None', count: 0 };
    let bestSundayByRate = { label: 'None', rate: 0 };
    let worstSundayByRate = { label: 'None', rate: 0 };

    if (completedCards.length > 0) {
        bestSundayByCount = { label: formatDateLabel(completedCards[0].date), count: completedCards[0].present };
        worstSundayByCount = { label: formatDateLabel(completedCards[0].date), count: completedCards[0].present };
        bestSundayByRate = { label: formatDateLabel(completedCards[0].date), rate: completedCards[0].attendanceRate };
        worstSundayByRate = { label: formatDateLabel(completedCards[0].date), rate: completedCards[0].attendanceRate };

        completedCards.forEach((c) => {
            if (c.present > bestSundayByCount.count) bestSundayByCount = { label: formatDateLabel(c.date), count: c.present };
            if (c.present < worstSundayByCount.count) worstSundayByCount = { label: formatDateLabel(c.date), count: c.present };
            if (c.attendanceRate > bestSundayByRate.rate) bestSundayByRate = { label: formatDateLabel(c.date), rate: c.attendanceRate };
            if (c.attendanceRate < worstSundayByRate.rate) worstSundayByRate = { label: formatDateLabel(c.date), rate: c.attendanceRate };
        });
    }

    const memberAttendanceCounts: Record<string, number> = {};
    nonDeletedMembers.forEach((m) => {
        memberAttendanceCounts[m.id] = 0;
    });

    attendance.forEach((a) => {
        const aMonth = getAttendanceDateKey(a).slice(0, 7);
        const recordId = getMemberIdFromRecord(a);
        if (aMonth !== monthKey || !recordId) return;

        const matchedMember = nonDeletedMembers.find((m) => getMemberIds(m).includes(recordId));
        if (matchedMember) {
            memberAttendanceCounts[matchedMember.id] = (memberAttendanceCounts[matchedMember.id] || 0) + 1;
        }
    });

    const attendanceValues = Object.values(memberAttendanceCounts);
    const highlyConsistentCount = attendanceValues.filter((count) => count >= sundayCount && sundayCount > 0).length;
    const retentionCount = attendanceValues.filter((count) => count >= 3).length;
    const retentionRate3PlusSundays = nonDeletedMembers.length > 0
        ? Number(((retentionCount / nonDeletedMembers.length) * 100).toFixed(1))
        : 0;
    const atRiskZeroAttendanceCount = attendanceValues.filter((count) => count === 0).length;
    const slippingOneAttendanceCount = attendanceValues.filter((count) => count === 1).length;

    let momComparison = {
        attendanceRateDiff: 0,
        averagePresentDiff: 0,
        visitorsDiff: 0,
        newMembersDiff: 0,
        verdict: 'First month recorded.',
    };
    if (previousMonth) {
        const rateDiff = Number((averageAttendanceRate - previousMonth.averageAttendanceRate).toFixed(1));
        momComparison = {
            attendanceRateDiff: rateDiff,
            averagePresentDiff: Number((averagePresent - previousMonth.averagePresent).toFixed(1)),
            visitorsDiff: uniqueVisitors - previousMonth.uniqueVisitors,
            newMembersDiff: totalNewMembers - previousMonth.totalNewMembers,
            verdict: rateDiff >= 0
                ? `Better than last month by +${rateDiff}% attendance rate`
                : `Lower than last month by ${Math.abs(rateDiff)}%`,
        };
    }

    return {
        monthKey,
        monthTitle,
        sundayCount,
        completedSundaysCount,
        dailyCards,
        totalMembersStart,
        totalMembersEnd,
        averagePresent,
        averageAttendanceRate,
        averageVisitorsPerSunday,
        totalVisitorVisits,
        uniqueVisitors,
        totalNewMembers,
        monthlyGrowthRate,
        bestSundayByCount,
        worstSundayByCount,
        bestSundayByRate,
        worstSundayByRate,
        firstTimersCount,
        returningVisitorsCount,
        repeatVisitorsCount,
        repeatRate,
        visitorsCameTwice,
        visitorsCameThreePlus,
        visitorConversionMonth,
        retentionRate3PlusSundays,
        highlyConsistentCount,
        atRiskZeroAttendanceCount,
        slippingOneAttendanceCount,
        status,
        momComparison,
    };
}

export function computeQuarterlyMetrics(
    quarterKey: string,
    quarterTitle: string,
    monthKeys: { key: string; title: string; sundays: string[] }[],
    members: MemberProfile[],
    attendance: AttendanceRecord[],
    guestAttendance: GuestAttendanceRecord[],
    guestProfiles: GuestProfile[],
    previousQuarter?: QuarterlyMetrics,
    referenceDateKey = ''
): QuarterlyMetrics {
    const monthlyCards: MonthlyMetrics[] = monthKeys.map((m, idx, arr) => {
        const prevMonth = idx > 0
            ? computeMonthlyMetrics(arr[idx - 1].key, arr[idx - 1].title, arr[idx - 1].sundays, members, attendance, guestAttendance, guestProfiles, undefined, referenceDateKey)
            : undefined;
        return computeMonthlyMetrics(m.key, m.title, m.sundays, members, attendance, guestAttendance, guestProfiles, prevMonth, referenceDateKey);
    });

    const status = monthlyCards.some((m) => m.status === 'Ongoing')
        ? 'Ongoing'
        : monthlyCards.every((m) => m.status === 'Not Yet - No Data')
            ? 'Not Yet - No Data'
            : 'Completed';

    const totalMembersStart = monthlyCards[0]?.totalMembersStart || 0;
    const totalMembersEnd = monthlyCards[monthlyCards.length - 1]?.totalMembersEnd || totalMembersStart;
    const quarterGrowthRate = totalMembersStart > 0
        ? Number((((totalMembersEnd - totalMembersStart) / totalMembersStart) * 100).toFixed(1))
        : 0;

    const averageAttendanceRateQuarter = monthlyCards.length > 0
        ? Number((monthlyCards.reduce((acc, m) => acc + m.averageAttendanceRate, 0) / monthlyCards.length).toFixed(1))
        : 0;
    const averagePresentQuarter = monthlyCards.length > 0
        ? Number((monthlyCards.reduce((acc, m) => acc + m.averagePresent, 0) / monthlyCards.length).toFixed(1))
        : 0;

    const totalVisitorVisitsQuarter = monthlyCards.reduce((acc, m) => acc + m.totalVisitorVisits, 0);
    const quarterGuestAtt = guestAttendance.filter((g) => {
        const qMonth = getAttendanceDateKey(g).slice(0, 7);
        return monthKeys.some((mk) => mk.key === qMonth);
    });
    const uniqueVisitorsQuarter = new Set(quarterGuestAtt.map((g) => g.guest_id).filter(Boolean)).size;
    const totalNewMembersQuarter = monthlyCards.reduce((acc, m) => acc + m.totalNewMembers, 0);
    const quarterVisitorConversion = uniqueVisitorsQuarter > 0
        ? Number(((totalNewMembersQuarter / uniqueVisitorsQuarter) * 100).toFixed(1))
        : 0;

    const qGuestCounts: Record<string, number> = {};
    quarterGuestAtt.forEach((g) => {
        const gid = String(g.guest_id || '');
        if (!gid) return;
        qGuestCounts[gid] = (qGuestCounts[gid] || 0) + 1;
    });
    const repeatGuestsQuarterCount = Object.values(qGuestCounts).filter((count) => count >= 2).length;
    const repeatVisitorRateQuarter = uniqueVisitorsQuarter > 0
        ? Number(((repeatGuestsQuarterCount / uniqueVisitorsQuarter) * 100).toFixed(1))
        : 0;

    let bestMonthByRate = { label: 'None', rate: 0 };
    let worstMonthByRate = { label: 'None', rate: 0 };
    if (monthlyCards.length > 0) {
        bestMonthByRate = { label: monthlyCards[0].monthTitle, rate: monthlyCards[0].averageAttendanceRate };
        worstMonthByRate = { label: monthlyCards[0].monthTitle, rate: monthlyCards[0].averageAttendanceRate };
        monthlyCards.forEach((m) => {
            if (m.averageAttendanceRate > bestMonthByRate.rate) bestMonthByRate = { label: m.monthTitle, rate: m.averageAttendanceRate };
            if (m.averageAttendanceRate < worstMonthByRate.rate) worstMonthByRate = { label: m.monthTitle, rate: m.averageAttendanceRate };
        });
    }

    const activeQuarterSundays = monthlyCards.flatMap((m) =>
        m.dailyCards.filter((d) => d.status === 'Completed' || d.status === 'Ongoing')
    );

    let bestSundayInQuarter = { label: 'None', count: 0, rate: 0 };
    let worstSundayInQuarter = { label: 'None', count: 0, rate: 0 };
    if (activeQuarterSundays.length > 0) {
        bestSundayInQuarter = {
            label: formatDateLabel(activeQuarterSundays[0].date),
            count: activeQuarterSundays[0].present,
            rate: activeQuarterSundays[0].attendanceRate,
        };
        worstSundayInQuarter = {
            label: formatDateLabel(activeQuarterSundays[0].date),
            count: activeQuarterSundays[0].present,
            rate: activeQuarterSundays[0].attendanceRate,
        };
        activeQuarterSundays.forEach((d) => {
            if (d.present > bestSundayInQuarter.count) bestSundayInQuarter = { label: formatDateLabel(d.date), count: d.present, rate: d.attendanceRate };
            if (d.present < worstSundayInQuarter.count) worstSundayInQuarter = { label: formatDateLabel(d.date), count: d.present, rate: d.attendanceRate };
        });
    }

    const activeMembersList = members.filter((m) => !m.is_deleted);
    const avgRetentionQuarter = activeMembersList.length > 0
        ? Number((monthlyCards.reduce((acc, m) => acc + m.retentionRate3PlusSundays, 0) / (monthlyCards.length || 1)).toFixed(1))
        : 0;

    let qoqComparison = {
        membersDiffPercent: 0,
        attendanceRateDiff: 0,
        visitorsDiff: 0,
        newMembersDiff: 0,
        verdict: 'First quarter.',
    };
    if (previousQuarter) {
        const rateDiff = Number((averageAttendanceRateQuarter - previousQuarter.averageAttendanceRateQuarter).toFixed(1));
        qoqComparison = {
            membersDiffPercent: Number((quarterGrowthRate - previousQuarter.quarterGrowthRate).toFixed(1)),
            attendanceRateDiff: rateDiff,
            visitorsDiff: uniqueVisitorsQuarter - previousQuarter.uniqueVisitorsQuarter,
            newMembersDiff: totalNewMembersQuarter - previousQuarter.totalNewMembersQuarter,
            verdict: rateDiff >= 0 ? `Better than last quarter by +${rateDiff}% attendance rate` : 'Lower than last quarter',
        };
    }

    return {
        quarterKey,
        quarterTitle,
        monthlyCards,
        totalMembersStart,
        totalMembersEnd,
        quarterGrowthRate,
        averageAttendanceRateQuarter,
        averagePresentQuarter,
        totalVisitorVisitsQuarter,
        uniqueVisitorsQuarter,
        totalNewMembersQuarter,
        quarterVisitorConversion,
        repeatVisitorRateQuarter,
        bestMonthByRate,
        worstMonthByRate,
        bestSundayInQuarter,
        worstSundayInQuarter,
        retentionQuarter: avgRetentionQuarter,
        status,
        qoqComparison,
    };
}

export function computeYearlyMetrics(
    yearKey: string,
    yearTitle: string,
    quarters: QuarterlyMetrics[],
    members: MemberProfile[],
    attendance: AttendanceRecord[],
    guestAttendance: GuestAttendanceRecord[],
    previousYear?: YearlyMetrics
): YearlyMetrics {
    const activeMembersList = members.filter((m) => !m.is_deleted);
    const membersStartOfYear = quarters[0]?.totalMembersStart || activeMembersList.length;
    const membersEndOfYear = activeMembersList.length;
    const yearlyGrowthRate = membersStartOfYear > 0
        ? Number((((membersEndOfYear - membersStartOfYear) / membersStartOfYear) * 100).toFixed(1))
        : 0;

    const averageAttendanceRateYear = quarters.length > 0
        ? Number((quarters.reduce((acc, q) => acc + q.averageAttendanceRateQuarter, 0) / quarters.length).toFixed(1))
        : 0;
    const averagePresentYear = quarters.length > 0
        ? Number((quarters.reduce((acc, q) => acc + q.averagePresentQuarter, 0) / quarters.length).toFixed(1))
        : 0;

    const totalVisitorVisitsYear = quarters.reduce((acc, q) => acc + q.totalVisitorVisitsQuarter, 0);
    const uniqueVisitorsYear = new Set(guestAttendance.map((g) => g.guest_id).filter(Boolean)).size;
    const totalNewMembersYear = quarters.reduce((acc, q) => acc + q.totalNewMembersQuarter, 0);
    const yearlyVisitorConversion = uniqueVisitorsYear > 0
        ? Number(((totalNewMembersYear / uniqueVisitorsYear) * 100).toFixed(1))
        : 0;

    const yearlyGuestCounts: Record<string, number> = {};
    guestAttendance.forEach((g) => {
        const gid = String(g.guest_id || '');
        if (!gid) return;
        yearlyGuestCounts[gid] = (yearlyGuestCounts[gid] || 0) + 1;
    });
    const repeatGuestsYearCount = Object.values(yearlyGuestCounts).filter((count) => count >= 3).length;
    const repeatVisitorRateYear = uniqueVisitorsYear > 0
        ? Number(((repeatGuestsYearCount / uniqueVisitorsYear) * 100).toFixed(1))
        : 0;

    let bestQuarterByRate = { label: 'None', rate: 0 };
    let worstQuarterByRate = { label: 'None', rate: 0 };
    if (quarters.length > 0) {
        bestQuarterByRate = { label: quarters[0].quarterTitle, rate: quarters[0].averageAttendanceRateQuarter };
        worstQuarterByRate = { label: quarters[0].quarterTitle, rate: quarters[0].averageAttendanceRateQuarter };
        quarters.forEach((q) => {
            if (q.averageAttendanceRateQuarter > bestQuarterByRate.rate) bestQuarterByRate = { label: q.quarterTitle, rate: q.averageAttendanceRateQuarter };
            if (q.averageAttendanceRateQuarter < worstQuarterByRate.rate) worstQuarterByRate = { label: q.quarterTitle, rate: q.averageAttendanceRateQuarter };
        });
    }

    let bestSundayInYear = { label: 'None', count: 0 };
    let bestMonthByAttendance = { label: 'None', attendance: 0 };
    quarters.forEach((q) => {
        q.monthlyCards.forEach((m) => {
            if (m.averagePresent > bestMonthByAttendance.attendance) bestMonthByAttendance = { label: m.monthTitle, attendance: m.averagePresent };
            m.dailyCards.forEach((d) => {
                if ((d.status === 'Completed' || d.status === 'Ongoing') && d.present > bestSundayInYear.count) {
                    bestSundayInYear = { label: formatDateLabel(d.date), count: d.present };
                }
            });
        });
    });

    const totalSundaysInYear = quarters.reduce(
        (acc, q) => acc + q.monthlyCards.reduce((mAcc, m) => mAcc + m.completedSundaysCount, 0),
        0
    );
    const memberYearlyAttendanceMap: Record<string, number> = {};
    activeMembersList.forEach((m) => {
        memberYearlyAttendanceMap[m.id] = 0;
    });
    attendance.forEach((a) => {
        const recordId = getMemberIdFromRecord(a);
        if (!recordId) return;
        const matchedMember = activeMembersList.find((m) => getMemberIds(m).includes(recordId));
        if (matchedMember) {
            memberYearlyAttendanceMap[matchedMember.id] = (memberYearlyAttendanceMap[matchedMember.id] || 0) + 1;
        }
    });

    const mostConsistentMembers = activeMembersList.filter(
        (m) => totalSundaysInYear > 0 && memberYearlyAttendanceMap[m.id] / totalSundaysInYear >= 0.9
    );
    const atRiskYearlyMembers = activeMembersList.filter(
        (m) => totalSundaysInYear > 0 && memberYearlyAttendanceMap[m.id] / totalSundaysInYear < 0.3
    );
    const turnoverRate = membersStartOfYear > 0
        ? Number(((members.filter((m) => m.is_deleted).length / membersStartOfYear) * 100).toFixed(1))
        : 0;

    let yoyComparison = {
        attendanceRateDiff: 0,
        growthDiff: 0,
        visitorsDiff: 0,
        newMembersDiff: 0,
        verdict: 'First year.',
    };
    if (previousYear) {
        const rateDiff = Number((averageAttendanceRateYear - previousYear.averageAttendanceRateYear).toFixed(1));
        yoyComparison = {
            attendanceRateDiff: rateDiff,
            growthDiff: Number((yearlyGrowthRate - previousYear.yearlyGrowthRate).toFixed(1)),
            visitorsDiff: uniqueVisitorsYear - previousYear.uniqueVisitorsYear,
            newMembersDiff: totalNewMembersYear - previousYear.totalNewMembersYear,
            verdict: rateDiff >= 0
                ? `This year is Better than last year overall (+${rateDiff}% attendance)`
                : 'Lower than last year',
        };
    }

    return {
        yearKey,
        yearTitle,
        quarterlyCards: quarters,
        membersStartOfYear,
        membersEndOfYear,
        yearlyGrowthRate,
        averageAttendanceRateYear,
        averagePresentYear,
        totalVisitorVisitsYear,
        uniqueVisitorsYear,
        totalNewMembersYear,
        yearlyVisitorConversion,
        repeatVisitorRateYear,
        bestQuarterByRate,
        worstQuarterByRate,
        bestSundayInYear,
        bestMonthInYear: bestMonthByAttendance.label,
        mostConsistentMembers,
        atRiskYearlyMembers,
        turnoverRate,
        yoyComparison,
    };
}