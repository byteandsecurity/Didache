'use client';

import React from 'react';
import { Layers, BarChart3, Award, Users } from 'lucide-react';
import { MonthlyMetrics } from '@/lib/analytics/admin/engine';
import { isSundayDateStr } from '@/lib/sundayDates';
import { DailyCardItem } from './DailyView';

interface MonthlyViewProps {
    novemberMetrics?: MonthlyMetrics;
    months?: MonthlyMetrics[];
    yearLabel?: string;
    yearSubtitle?: string;
}

function SingleMonthAccordion({
                                  monthMetric,
                                  defaultOpen,
                              }: {
    monthMetric: MonthlyMetrics;
    defaultOpen: boolean;
}) {
    const sundayCards = monthMetric.dailyCards.filter((card) => isSundayDateStr(card.date));
    const isPending = monthMetric.status === 'Not Yet - No Data';

    return (
        <details
            className="group rounded-3xl border border-slate-800 bg-slate-950 shadow-xl overflow-hidden"
            open={defaultOpen}
        >
            <summary className="flex items-center justify-between p-6 cursor-pointer list-none bg-slate-900/80 hover:bg-slate-900 transition">
                <div className="flex items-center gap-3">
                    <span
                        className={`px-3 py-1 rounded-lg text-xs font-bold uppercase border ${
                            isPending
                                ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                                : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                        }`}
                    >
                        {monthMetric.status}
                    </span>
                    <div>
                        <h4 className="text-lg font-extrabold text-white">{monthMetric.monthTitle}</h4>
                        <p className="text-xs text-slate-400">{sundayCards.length} Sunday Services</p>
                    </div>
                </div>
                <span className="text-xs text-slate-400 group-open:rotate-180 transition-transform">
                    ▼ Click to collapse/expand
                </span>
            </summary>

            <div className="p-6 space-y-8 border-t border-slate-800">
                <div className="space-y-4">
                    <h5 className="text-sm font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                        <Layers className="w-4 h-4 text-emerald-400" /> Section A: Daily Sunday Cards
                    </h5>
                    {sundayCards.length > 0 ? (
                        sundayCards.map((card, idx, arr) => (
                            <DailyCardItem key={card.date} card={card} defaultOpen={idx === arr.length - 1} />
                        ))
                    ) : (
                        <p className="text-xs text-slate-400 bg-slate-900/60 border border-slate-800 rounded-2xl p-4">
                            Open period — no Sunday service records logged yet.
                        </p>
                    )}
                </div>

                <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-6 sm:p-8 space-y-6">
                    <h5 className="text-lg font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-2 border-b border-slate-800 pb-3">
                        <BarChart3 className="w-5 h-5" /> Section B: Monthly Analytics &amp; Visitor Deep Dive
                    </h5>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                            <span className="text-slate-400">Total Members (Start → End)</span>
                            <div className="text-xl font-bold text-white mt-1">
                                {monthMetric.totalMembersStart} → {monthMetric.totalMembersEnd}{' '}
                                <span className="text-emerald-400 text-xs font-normal">
                                    (+{monthMetric.monthlyGrowthRate}%)
                                </span>
                            </div>
                        </div>
                        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                            <span className="text-slate-400">Average Attendance Rate</span>
                            <div className="text-xl font-bold text-emerald-400 mt-1">
                                {monthMetric.averageAttendanceRate}%
                            </div>
                        </div>
                        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                            <span className="text-slate-400">Unique Visitors / Total Visits</span>
                            <div className="text-xl font-bold text-blue-400 mt-1">
                                {monthMetric.uniqueVisitors} Unique / {monthMetric.totalVisitorVisits} Visits
                            </div>
                        </div>
                        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                            <span className="text-slate-400">Repeat Visitor Rate</span>
                            <div className="text-xl font-bold text-emerald-400 mt-1">
                                {monthMetric.repeatRate}%{' '}
                                <span className="text-slate-400 text-xs">
                                    ({monthMetric.repeatVisitorsCount} visitors)
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                        <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                            <h6 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                                <Award className="w-4 h-4 text-emerald-400" /> Best &amp; Worst Services
                            </h6>
                            <div className="space-y-2 text-xs text-slate-300">
                                <div className="flex justify-between">
                                    <span>Best by Count:</span>{' '}
                                    <strong className="text-white">
                                        {monthMetric.bestSundayByCount.label} ({monthMetric.bestSundayByCount.count}{' '}
                                        present)
                                    </strong>
                                </div>
                                <div className="flex justify-between">
                                    <span>Worst by Count:</span>{' '}
                                    <strong className="text-white">
                                        {monthMetric.worstSundayByCount.label} ({monthMetric.worstSundayByCount.count}{' '}
                                        present)
                                    </strong>
                                </div>
                                <div className="flex justify-between">
                                    <span>Best by Rate:</span>{' '}
                                    <strong className="text-white">
                                        {monthMetric.bestSundayByRate.label} ({monthMetric.bestSundayByRate.rate}%)
                                    </strong>
                                </div>
                                <div className="flex justify-between">
                                    <span>Worst by Rate:</span>{' '}
                                    <strong className="text-white">
                                        {monthMetric.worstSundayByRate.label} ({monthMetric.worstSundayByRate.rate}%)
                                    </strong>
                                </div>
                            </div>
                        </div>

                        <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                            <h6 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                                <Users className="w-4 h-4 text-emerald-400" /> Member Consistency &amp; Pastoral Care
                            </h6>
                            <div className="space-y-2 text-xs text-slate-300">
                                <div className="flex justify-between">
                                    <span>Retention (Attended 3 or more Sundays):</span>{' '}
                                    <strong className="text-emerald-400">
                                        {monthMetric.retentionRate3PlusSundays}%
                                    </strong>
                                </div>
                                <div className="flex justify-between">
                                    <span>Highly Consistent (All Sundays):</span>{' '}
                                    <strong className="text-white">
                                        {monthMetric.highlyConsistentCount} members
                                    </strong>
                                </div>
                                <div className="flex justify-between">
                                    <span>At Risk (0 appearances):</span>{' '}
                                    <strong className="text-red-400">
                                        {monthMetric.atRiskZeroAttendanceCount} members
                                    </strong>
                                </div>
                                <div className="flex justify-between">
                                    <span>Slipping (1 appearance):</span>{' '}
                                    <strong className="text-amber-400">
                                        {monthMetric.slippingOneAttendanceCount} members
                                    </strong>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </details>
    );
}

export default function MonthlyView({
                                        novemberMetrics,
                                        months,
                                        yearLabel = 'Year 2026–2027 (Redeem Session)',
                                        yearSubtitle = 'September 2026 – August 2027',
                                    }: MonthlyViewProps) {
    const monthList = months && months.length > 0 ? months : novemberMetrics ? [novemberMetrics] : [];

    const ongoingIdx = monthList.findIndex((m) => m.status === 'Ongoing');
    const defaultOpenIdx = ongoingIdx !== -1 ? ongoingIdx : 0;

    return (
        <div className="space-y-6">
            <details
                className="group rounded-3xl border border-slate-800 bg-slate-900/60 shadow-xl overflow-hidden"
                open
            >
                <summary className="flex items-center justify-between p-6 cursor-pointer list-none bg-slate-900/80 hover:bg-slate-900 transition border-b border-slate-800">
                    <div className="flex items-center gap-3">
                        <span className="px-3 py-1 rounded-lg bg-emerald-500/10 text-emerald-400 text-xs font-bold uppercase border border-emerald-500/20">
                            Active Session
                        </span>
                        <div>
                            <h2 className="text-lg font-extrabold text-white">{yearLabel}</h2>
                            <p className="text-xs text-slate-400">{yearSubtitle}</p>
                        </div>
                    </div>
                    <span className="text-xs text-slate-400 group-open:rotate-180 transition-transform">
                        ▼ Click to collapse/expand
                    </span>
                </summary>

                <div className="p-6 space-y-4">
                    {monthList.map((monthMetric, index) => (
                        <SingleMonthAccordion
                            key={monthMetric.monthKey}
                            monthMetric={monthMetric}
                            defaultOpen={index === defaultOpenIdx}
                        />
                    ))}
                </div>
            </details>
        </div>
    );
}