'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { ArrowLeft, Search, ChevronLeft, ChevronRight, Sliders, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { getExecutiveAnalyticsData } from '@/app/actions/admin';
import LoadingSpinner from '@/Components/LoadingSpinner';
import { DidacheGeometricIcon } from '@/Components/DidacheIcon';
import {
    computeMonthlyMetrics,
    computeQuarterlyMetrics,
    computeYearlyMetrics,
    GuestAttendanceRecord,
    MonthlyMetrics,
    QuarterlyMetrics,
    YearlyMetrics,
} from '@/lib/analytics/admin/engine';
import { isSundayDateStr, toLocalDateKey } from '@/lib/sundayDates';
import { MemberProfile, GuestProfile, AttendanceRecord } from '@/types/admin';
import { useDevTestConfig } from '@/lib/testControls';

import DailyView from '@/Components/admin/analytics/DailyView';
import MonthlyView from '@/Components/admin/analytics/MonthlyView';
import QuarterlyView from '@/Components/admin/analytics/QuaterlyView';
import YearlyView from '@/Components/admin/analytics/YearlyView';

const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
];

interface GroupedYearMonths {
    yearKey: string;
    yearTitle: string;
    yearSubtitle: string;
    months: MonthlyMetrics[];
}

interface GroupedYearQuarters {
    yearKey: string;
    yearTitle: string;
    yearSubtitle: string;
    quarters: QuarterlyMetrics[];
}

function normalizeDateInput(raw: unknown): string | null {
    if (!raw) return null;
    if (raw instanceof Date) {
        if (Number.isNaN(raw.getTime())) return null;
        const y = raw.getFullYear();
        const m = String(raw.getMonth() + 1).padStart(2, '0');
        const d = String(raw.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }
    if (typeof raw === 'string') {
        const trimmed = raw.trim();
        return trimmed ? trimmed : null;
    }
    const strVal = String(raw).trim();
    return strVal ? strVal : null;
}

function formatMonthTitle(monthKey: string): string {
    const [yearStr, monthStr] = monthKey.split('-');
    const monthIdx = Number(monthStr) - 1;
    const monthName = MONTH_NAMES[monthIdx] || monthKey;
    return `${monthName} ${yearStr}`;
}

function getFiscalYearSpan(monthKey: string): {
    yearSpanKey: string;
    yearTitle: string;
    yearSubtitle: string;
} {
    const [yearStr, monthStr] = monthKey.split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);

    const startYear = month >= 9 ? year : year - 1;
    const endYear = startYear + 1;

    return {
        yearSpanKey: `${startYear}-${endYear}`,
        yearTitle: `Year ${startYear}–${endYear} (Redeem Session)`,
        yearSubtitle: `September ${startYear} – August ${endYear}`,
    };
}

function getQuarterInfo(monthKey: string): {
    quarterKey: string;
    quarterTitle: string;
    yearSpanKey: string;
    yearTitle: string;
    yearSubtitle: string;
} {
    const [yearStr, monthStr] = monthKey.split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);

    const { yearSpanKey, yearTitle, yearSubtitle } = getFiscalYearSpan(monthKey);
    const cycleStartYear = Number(yearSpanKey.split('-')[0]);
    const cycleEndYear = Number(yearSpanKey.split('-')[1]);

    if (month >= 9 && month <= 11) {
        return {
            quarterKey: `${yearSpanKey}-Q1`,
            quarterTitle: `Q1: Sept – Nov ${cycleStartYear}`,
            yearSpanKey,
            yearTitle,
            yearSubtitle,
        };
    }
    if (month === 12 || month <= 2) {
        return {
            quarterKey: `${yearSpanKey}-Q2`,
            quarterTitle: `Q2: Dec ${cycleStartYear} – Feb ${cycleEndYear}`,
            yearSpanKey,
            yearTitle,
            yearSubtitle,
        };
    }
    if (month >= 3 && month <= 5) {
        return {
            quarterKey: `${yearSpanKey}-Q3`,
            quarterTitle: `Q3: Mar – May ${cycleEndYear}`,
            yearSpanKey,
            yearTitle,
            yearSubtitle,
        };
    }
    return {
        quarterKey: `${yearSpanKey}-Q4`,
        quarterTitle: `Q4: Jun – Aug ${cycleEndYear}`,
        yearSpanKey,
        yearTitle,
        yearSubtitle,
    };
}

export default function ExecutiveAnalyticsDashboard() {
    const router = useRouter();
    const { config: testConfig, updateConfig } = useDevTestConfig();

    const [loading, setLoading] = useState<boolean>(true);
    const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
    const [activeTab, setActiveTab] = useState<'daily' | 'monthly' | 'quarterly' | 'yearly'>('monthly');
    const [todayStr, setTodayStr] = useState<string | null>(null);

    const [searchQuery, setSearchQuery] = useState<string>('');
    const [currentPage, setCurrentPage] = useState<number>(1);
    const [pageSize, setPageSize] = useState<number>(5);

    const [members, setMembers] = useState<MemberProfile[]>([]);
    const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
    const [guestAttendance, setGuestAttendance] = useState<GuestAttendanceRecord[]>([]);
    const [guestProfiles, setGuestProfiles] = useState<GuestProfile[]>([]);

    const loadAnalyticsData = useCallback(async (isManualRefresh = false) => {
        if (isManualRefresh) {
            setIsRefreshing(true);
        } else {
            setLoading(true);
        }

        try {
            const data = await getExecutiveAnalyticsData();
            setTodayStr(toLocalDateKey());
            setMembers(data.members);
            setAttendance(data.attendance);
            setGuestAttendance(data.guestAttendance as GuestAttendanceRecord[]);
            setGuestProfiles(data.guestProfiles);
        } finally {
            setLoading(false);
            setIsRefreshing(false);
        }
    }, []);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setTodayStr(toLocalDateKey());
        void loadAnalyticsData(false);
    }, [loadAnalyticsData]);

    const analyticsBundle = useMemo(() => {
        if (!todayStr) {
            return {
                latestSundayCards: [],
                groupedMonthlyYears: [] as GroupedYearMonths[],
                groupedQuarterlyYears: [] as GroupedYearQuarters[],
                yearlyList: [] as YearlyMetrics[],
            };
        }

        const currentMonthKey = todayStr.slice(0, 7);
        const sundaysByMonth = new Map<string, Set<string>>();

        const addSundayDate = (rawDate: unknown) => {
            const safeInput = normalizeDateInput(rawDate);
            if (!safeInput) return;
            const key = toLocalDateKey(safeInput);
            if (!isSundayDateStr(key)) return;
            const monthKey = key.slice(0, 7);
            if (!sundaysByMonth.has(monthKey)) {
                sundaysByMonth.set(monthKey, new Set<string>());
            }
            sundaysByMonth.get(monthKey)!.add(key);
        };

        for (const rec of attendance) {
            addSundayDate(rec.session_date);
        }
        for (const rec of guestAttendance) {
            addSundayDate(rec.session_date);
        }

        if (!sundaysByMonth.has(currentMonthKey)) {
            sundaysByMonth.set(currentMonthKey, new Set<string>());
        }

        const sortedMonthKeys = Array.from(sundaysByMonth.keys()).sort();

        const monthlyMap = new Map<string, MonthlyMetrics>();
        const monthsByYearMap = new Map<string, GroupedYearMonths>();

        for (const monthKey of sortedMonthKeys) {
            const sundays = Array.from(sundaysByMonth.get(monthKey)!).sort();
            const isOpenMonth = monthKey === currentMonthKey && sundays.length === 0;
            const title = isOpenMonth
                ? `${formatMonthTitle(monthKey)} (Open)`
                : formatMonthTitle(monthKey);

            const metric = computeMonthlyMetrics(
                monthKey,
                title,
                sundays,
                members,
                attendance,
                guestAttendance,
                guestProfiles
            );
            monthlyMap.set(monthKey, metric);

            const fy = getFiscalYearSpan(monthKey);
            if (!monthsByYearMap.has(fy.yearSpanKey)) {
                monthsByYearMap.set(fy.yearSpanKey, {
                    yearKey: fy.yearSpanKey,
                    yearTitle: fy.yearTitle,
                    yearSubtitle: fy.yearSubtitle,
                    months: [],
                });
            }
            monthsByYearMap.get(fy.yearSpanKey)!.months.push(metric);
        }

        const groupedMonthlyYears: GroupedYearMonths[] = Array.from(monthsByYearMap.values())
            .reverse()
            .map((yr) => ({
                ...yr,
                months: [...yr.months].reverse(),
            }));

        const quarterGroups = new Map<
            string,
            {
                quarterKey: string;
                quarterTitle: string;
                yearSpanKey: string;
                yearTitle: string;
                yearSubtitle: string;
                months: { key: string; title: string; sundays: string[] }[];
            }
        >();

        for (const monthKey of sortedMonthKeys) {
            const qInfo = getQuarterInfo(monthKey);
            if (!quarterGroups.has(qInfo.quarterKey)) {
                quarterGroups.set(qInfo.quarterKey, {
                    ...qInfo,
                    months: [],
                });
            }
            const sundays = Array.from(sundaysByMonth.get(monthKey)!).sort();
            quarterGroups.get(qInfo.quarterKey)!.months.push({
                key: monthKey,
                title: formatMonthTitle(monthKey),
                sundays,
            });
        }

        const quartersByYearMap = new Map<string, GroupedYearQuarters>();

        for (const group of quarterGroups.values()) {
            const hasRecordedSundays = group.months.some((m) => m.sundays.length > 0);
            const title = hasRecordedSundays ? group.quarterTitle : `${group.quarterTitle} (Open)`;

            const qMetrics = computeQuarterlyMetrics(
                group.quarterKey,
                title,
                group.months,
                members,
                attendance,
                guestAttendance,
                guestProfiles
            );

            if (!quartersByYearMap.has(group.yearSpanKey)) {
                quartersByYearMap.set(group.yearSpanKey, {
                    yearKey: group.yearSpanKey,
                    yearTitle: group.yearTitle,
                    yearSubtitle: group.yearSubtitle,
                    quarters: [],
                });
            }
            quartersByYearMap.get(group.yearSpanKey)!.quarters.push(qMetrics);
        }

        const groupedQuarterlyYears: GroupedYearQuarters[] = Array.from(quartersByYearMap.values())
            .reverse()
            .map((yr) => ({
                ...yr,
                quarters: [...yr.quarters].reverse(),
            }));

        const yearlyList: YearlyMetrics[] = groupedQuarterlyYears.map((yr) =>
            computeYearlyMetrics(
                yr.yearKey,
                `${yr.yearTitle} — Sept to Aug`,
                [...yr.quarters].reverse(),
                members,
                attendance,
                guestAttendance
            )
        );

        const allRecordedSundays = Array.from(
            new Set(
                Array.from(sundaysByMonth.values()).flatMap((s) => Array.from(s))
            )
        )
            .filter((d) => d <= todayStr)
            .sort();

        const latestSunday = allRecordedSundays[allRecordedSundays.length - 1] || null;
        const latestSundayCards = latestSunday
            ? (monthlyMap.get(latestSunday.slice(0, 7))?.dailyCards.filter((c) => c.date === latestSunday) || [])
            : [];

        return {
            latestSundayCards,
            groupedMonthlyYears,
            groupedQuarterlyYears,
            yearlyList,
        };
    }, [todayStr, members, attendance, guestAttendance, guestProfiles]);

    if (loading || !todayStr) {
        return <LoadingSpinner text="Loading Executive Analytics Engine..." icon={DidacheGeometricIcon} />;
    }

    const queryLower = searchQuery.trim().toLowerCase();

    const filteredMonthlyYears = analyticsBundle.groupedMonthlyYears
        .map((yr) => {
            if (!queryLower) return yr;
            const yearMatches = yr.yearTitle.toLowerCase().includes(queryLower);
            const matchingMonths = yr.months.filter((m) =>
                m.monthTitle.toLowerCase().includes(queryLower)
            );
            if (yearMatches) return yr;
            if (matchingMonths.length > 0) return { ...yr, months: matchingMonths };
            return null;
        })
        .filter((yr): yr is GroupedYearMonths => yr !== null);

    const filteredQuarterlyYears = analyticsBundle.groupedQuarterlyYears
        .map((yr) => {
            if (!queryLower) return yr;
            const yearMatches = yr.yearTitle.toLowerCase().includes(queryLower);
            const matchingQuarters = yr.quarters.filter(
                (q) =>
                    q.quarterTitle.toLowerCase().includes(queryLower) ||
                    q.monthlyCards.some((m) => m.monthTitle.toLowerCase().includes(queryLower))
            );
            if (yearMatches) return yr;
            if (matchingQuarters.length > 0) return { ...yr, quarters: matchingQuarters };
            return null;
        })
        .filter((yr): yr is GroupedYearQuarters => yr !== null);

    const filteredYearly = analyticsBundle.yearlyList.filter((y) => {
        if (!queryLower) return true;
        return y.yearTitle.toLowerCase().includes(queryLower);
    });

    const paginate = <T,>(items: T[]): T[] => {
        const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
        const safePage = Math.min(currentPage, totalPages);
        const start = (safePage - 1) * pageSize;
        return items.slice(start, start + pageSize);
    };

    return (
        <div className="min-h-screen bg-slate-950 p-4 sm:p-6 lg:p-10 text-slate-100">
            <div className="max-w-7xl mx-auto space-y-6">
                <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-4 sm:p-6 shadow-xl space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <button
                            type="button"
                            onClick={() => router.push('/admin/dashboard')}
                            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-300 hover:text-white bg-slate-950 px-3.5 py-2 rounded-xl border border-slate-800 transition cursor-pointer"
                        >
                            <ArrowLeft className="w-4 h-4 text-emerald-400" />
                            <span>Back to Admin Dashboard</span>
                        </button>

                        <div className="flex flex-wrap items-center gap-2.5">
                            <button
                                type="button"
                                onClick={() => void loadAnalyticsData(true)}
                                disabled={isRefreshing}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700/70 px-3.5 py-2 text-xs font-semibold text-emerald-400 transition shadow cursor-pointer disabled:opacity-50"
                                title="Refresh all analytics views"
                            >
                                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                                <span>{isRefreshing ? 'Refreshing...' : 'Refresh Analytics'}</span>
                            </button>

                            <div className="flex items-center gap-2.5 bg-slate-950 border border-slate-800 px-3.5 py-1.5 rounded-xl">
                                <SlidersHorizontal className="w-4 h-4 text-emerald-400" />
                                <span className="text-xs font-semibold text-slate-300">Any-Day Check-In:</span>
                                <button
                                    type="button"
                                    onClick={() => updateConfig({ anyDayMode: !testConfig.anyDayMode })}
                                    className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                                        testConfig.anyDayMode
                                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                    }`}
                                >
                                    {testConfig.anyDayMode ? 'Enabled' : 'Disabled'}
                                </button>
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-2 border-t border-slate-800/70">
                        <div>
                            <span className="text-[11px] uppercase font-bold text-emerald-400 tracking-wider">Executive Analytics Suite</span>
                            <h1 className="text-2xl sm:text-3xl font-extrabold text-white mt-0.5">Multi-Tier Intelligence Engine</h1>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 bg-slate-950 p-1.5 rounded-2xl border border-slate-800 self-start lg:self-auto">
                            {(['daily', 'monthly', 'quarterly', 'yearly'] as const).map((tab) => (
                                <button
                                    key={tab}
                                    type="button"
                                    onClick={() => {
                                        setActiveTab(tab);
                                        setCurrentPage(1);
                                    }}
                                    className={`px-4 py-2 rounded-xl text-xs font-semibold capitalize transition cursor-pointer ${
                                        activeTab === tab ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'
                                    }`}
                                >
                                    {tab}
                                </button>
                            ))}
                        </div>
                    </div>

                    {activeTab !== 'daily' && (
                        <div className="relative max-w-md pt-1">
                            <Search className="absolute left-3.5 top-3.5 w-4 h-4 text-emerald-400 pointer-events-none" />
                            <input
                                type="text"
                                placeholder="Search by year, quarter, or month..."
                                value={searchQuery}
                                onChange={(e) => {
                                    setSearchQuery(e.target.value);
                                    setCurrentPage(1);
                                }}
                                className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-10 pr-4 py-2.5 text-xs text-emerald-300 font-semibold placeholder-slate-500 focus:outline-none focus:border-emerald-500/50"
                            />
                        </div>
                    )}
                </div>

                {activeTab === 'daily' && <DailyView dailyCards={analyticsBundle.latestSundayCards} />}

                {activeTab === 'monthly' && (
                    <div className="space-y-6">
                        {paginate(filteredMonthlyYears).map((yearGroup) => (
                            <MonthlyView
                                key={yearGroup.yearKey}
                                months={yearGroup.months}
                                yearLabel={yearGroup.yearTitle}
                                yearSubtitle={yearGroup.yearSubtitle}
                            />
                        ))}
                        <PaginationBar
                            currentPage={currentPage}
                            pageSize={pageSize}
                            totalItems={filteredMonthlyYears.length}
                            onPageChange={setCurrentPage}
                            onPageSizeChange={(s) => {
                                setPageSize(s);
                                setCurrentPage(1);
                            }}
                        />
                    </div>
                )}

                {activeTab === 'quarterly' && (
                    <div className="space-y-6">
                        {paginate(filteredQuarterlyYears).map((yearGroup) => (
                            <QuarterlyView
                                key={yearGroup.yearKey}
                                quarters={yearGroup.quarters}
                                yearLabel={yearGroup.yearTitle}
                                yearSubtitle={yearGroup.yearSubtitle}
                            />
                        ))}
                        <PaginationBar
                            currentPage={currentPage}
                            pageSize={pageSize}
                            totalItems={filteredQuarterlyYears.length}
                            onPageChange={setCurrentPage}
                            onPageSizeChange={(s) => {
                                setPageSize(s);
                                setCurrentPage(1);
                            }}
                        />
                    </div>
                )}

                {activeTab === 'yearly' && (
                    <div className="space-y-6">
                        {paginate(filteredYearly).map((yearMetric) => (
                            <YearlyView key={yearMetric.yearKey} yearlyMetrics={yearMetric} />
                        ))}
                        <PaginationBar
                            currentPage={currentPage}
                            pageSize={pageSize}
                            totalItems={filteredYearly.length}
                            onPageChange={setCurrentPage}
                            onPageSizeChange={(s) => {
                                setPageSize(s);
                                setCurrentPage(1);
                            }}
                        />
                    </div>
                )}
            </div>
        </div>
    );
}

function PaginationBar({
                           currentPage,
                           pageSize,
                           totalItems,
                           onPageChange,
                           onPageSizeChange,
                       }: {
    currentPage: number;
    pageSize: number;
    totalItems: number;
    onPageChange: (p: number) => void;
    onPageSizeChange: (s: number) => void;
}) {
    const totalPages = Math.ceil(totalItems / pageSize) || 1;
    const displayPage = Math.min(currentPage, totalPages);

    return (
        <div className="flex flex-col sm:flex-row items-center justify-between bg-slate-900/60 border border-slate-800 px-5 py-4 rounded-2xl text-xs text-slate-400 gap-4">
            <div className="flex items-center gap-3">
                <span>
                    Showing page <strong className="text-white">{displayPage}</strong> of <strong className="text-white">{totalPages}</strong>
                </span>
                <div className="flex items-center gap-2 border-l border-slate-800 pl-3">
                    <Sliders className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Per page:</span>
                    <select
                        value={pageSize}
                        onChange={(e) => onPageSizeChange(Number(e.target.value))}
                        className="rounded-xl border border-slate-800 bg-slate-950 px-2.5 py-1 text-xs text-white focus:outline-none cursor-pointer"
                    >
                        <option value={5}>5</option>
                        <option value={10}>10</option>
                        <option value={20}>20</option>
                    </select>
                </div>
            </div>

            <div className="flex items-center gap-2">
                <button
                    type="button"
                    onClick={() => onPageChange(Math.max(1, displayPage - 1))}
                    disabled={displayPage === 1}
                    className="p-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-300 hover:text-white disabled:opacity-40 transition cursor-pointer"
                >
                    <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                    type="button"
                    onClick={() => onPageChange(Math.min(totalPages, displayPage + 1))}
                    disabled={displayPage === totalPages}
                    className="p-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-300 hover:text-white disabled:opacity-40 transition cursor-pointer"
                >
                    <ChevronRight className="w-4 h-4" />
                </button>
            </div>
        </div>
    );
}