'use client';

import React from 'react';
import { Layers, BarChart3 } from 'lucide-react';
import { QuarterlyMetrics } from '@/lib/analytics/admin/engine';

interface QuarterlyViewProps {
    q1Metrics?: QuarterlyMetrics;
    quarters?: QuarterlyMetrics[];
    yearLabel?: string;
    yearSubtitle?: string;
}

function SingleQuarterAccordion({
                                    quarterMetric,
                                    defaultOpen,
                                }: {
    quarterMetric: QuarterlyMetrics;
    defaultOpen: boolean;
}) {
    const isPending = quarterMetric.status === 'Not Yet - No Data';

    return (
        <details
            className="group rounded-3xl border border-slate-800 bg-slate-900/60 shadow-xl overflow-hidden"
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
                        {quarterMetric.status}
                    </span>
                    <div>
                        <h3 className="text-xl font-extrabold text-white">{quarterMetric.quarterTitle}</h3>
                        <p className="text-xs text-slate-400">
                            {quarterMetric.monthlyCards.map((m) => m.monthTitle).join(' • ')}
                        </p>
                    </div>
                </div>
                <span className="text-xs text-slate-400 group-open:rotate-180 transition-transform">
                    ▼ Click to collapse/expand
                </span>
            </summary>

            <div className="p-6 space-y-8 border-t border-slate-800">
                <div className="space-y-4">
                    <h4 className="text-sm font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                        <Layers className="w-4 h-4 text-emerald-400" /> Section A: Condensed Monthly Summary Cards
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {quarterMetric.monthlyCards.map((m) => (
                            <div
                                key={m.monthKey}
                                className="rounded-3xl border border-slate-800 bg-slate-950 p-6 space-y-4 shadow-xl"
                            >
                                <div className="flex justify-between items-center pb-2 border-b border-slate-800">
                                    <div>
                                        <h5 className="text-sm font-bold text-white">{m.monthTitle}</h5>
                                        <p className="text-[11px] text-slate-400">{m.sundayCount} Sunday(s)</p>
                                    </div>
                                    <span
                                        className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                                            m.status === 'Not Yet - No Data'
                                                ? 'bg-amber-500/20 text-amber-400'
                                                : 'bg-emerald-500/20 text-emerald-400'
                                        }`}
                                    >
                                        {m.status}
                                    </span>
                                </div>
                                <div className="space-y-2 text-xs text-slate-300">
                                    <div className="flex justify-between">
                                        <span>Avg Attendance Rate:</span>{' '}
                                        <strong className="text-emerald-400">{m.averageAttendanceRate}%</strong>
                                    </div>
                                    <div className="flex justify-between">
                                        <span>Avg Present:</span>{' '}
                                        <strong className="text-white">{m.averagePresent} members</strong>
                                    </div>
                                    <div className="flex justify-between">
                                        <span>Total Visitors:</span>{' '}
                                        <strong className="text-blue-400">
                                            {m.totalVisitorVisits} visits ({m.uniqueVisitors} unique)
                                        </strong>
                                    </div>
                                    <div className="flex justify-between">
                                        <span>New Members:</span>{' '}
                                        <strong className="text-white">{m.totalNewMembers}</strong>
                                    </div>
                                    <div className="flex justify-between">
                                        <span>Growth:</span>{' '}
                                        <strong className="text-emerald-400">+{m.monthlyGrowthRate}%</strong>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-6 sm:p-8 shadow-xl space-y-6">
                    <h4 className="text-lg font-bold text-emerald-400 uppercase tracking-wider border-b border-slate-800 pb-3 flex items-center gap-2">
                        <BarChart3 className="w-5 h-5" /> Section B: Comprehensive Quarterly Analytics &amp; Deep Dive
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                            <span className="text-slate-400">Quarter Growth Rate</span>
                            <div className="text-xl font-bold text-emerald-400 mt-1">
                                +{quarterMetric.quarterGrowthRate}%
                            </div>
                        </div>
                        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                            <span className="text-slate-400">Quarter Visitor Conversion</span>
                            <div className="text-xl font-bold text-amber-400 mt-1">
                                {quarterMetric.quarterVisitorConversion}%
                            </div>
                        </div>
                        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                            <span className="text-slate-400">Unique Visitors</span>
                            <div className="text-xl font-bold text-blue-400 mt-1">
                                {quarterMetric.uniqueVisitorsQuarter} people
                            </div>
                        </div>
                        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                            <span className="text-slate-400">Repeat Visitor Rate</span>
                            <div className="text-xl font-bold text-purple-400 mt-1">
                                {quarterMetric.repeatVisitorRateQuarter}%
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                        <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-2 text-xs text-slate-300">
                            <h5 className="font-bold text-white uppercase tracking-wider mb-2">
                                Service Performance Highlights
                            </h5>
                            <div className="flex justify-between">
                                <span>Best Sunday in Quarter:</span>{' '}
                                <strong className="text-white">
                                    {quarterMetric.bestSundayInQuarter.label} ({quarterMetric.bestSundayInQuarter.count}{' '}
                                    present)
                                </strong>
                            </div>
                            <div className="flex justify-between">
                                <span>Worst Sunday in Quarter:</span>{' '}
                                <strong className="text-white">
                                    {quarterMetric.worstSundayInQuarter.label} ({quarterMetric.worstSundayInQuarter.count}{' '}
                                    present)
                                </strong>
                            </div>
                            <div className="flex justify-between">
                                <span>Best Month by Rate:</span>{' '}
                                <strong className="text-emerald-400">
                                    {quarterMetric.bestMonthByRate.label} ({quarterMetric.bestMonthByRate.rate}%)
                                </strong>
                            </div>
                            <div className="flex justify-between">
                                <span>Quarterly Retention:</span>{' '}
                                <strong className="text-emerald-400">{quarterMetric.retentionQuarter}%</strong>
                            </div>
                        </div>
                        <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-2 text-xs text-slate-300">
                            <h5 className="font-bold text-white uppercase tracking-wider mb-2">Quarterly Verdict</h5>
                            <p className="text-slate-300 leading-relaxed">{quarterMetric.qoqComparison.verdict}</p>
                        </div>
                    </div>
                </div>
            </div>
        </details>
    );
}

export default function QuarterlyView({
                                          q1Metrics,
                                          quarters,
                                          yearLabel = 'Year 2026–2027 (Quarterly Rollups)',
                                          yearSubtitle = 'Fiscal Rollups & Quarterly Performance',
                                      }: QuarterlyViewProps) {
    const quarterList =
        quarters && quarters.length > 0 ? quarters : q1Metrics ? [q1Metrics] : [];

    const ongoingIdx = quarterList.findIndex((q) => q.status === 'Ongoing');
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

                <div className="p-6 space-y-6">
                    {quarterList.map((quarterMetric, index) => (
                        <SingleQuarterAccordion
                            key={quarterMetric.quarterKey}
                            quarterMetric={quarterMetric}
                            defaultOpen={index === defaultOpenIdx}
                        />
                    ))}
                </div>
            </details>
        </div>
    );
}