'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { getAdminDashboardData } from '@/app/actions/admin';
import { logoutAdmin } from '@/app/actions/adminAuth';
import {
    ShieldCheck, QrCode, Users, LogOut, Calendar, UserPlus,
    UserCheck, Shield, Cake, RefreshCw, AlertTriangle, CheckCircle2, FlaskConical
} from 'lucide-react';
import LoadingSpinner from '@/Components/LoadingSpinner';
import { DidacheGeometricIcon } from '@/Components/DidacheIcon';
import Footer from '@/Components/Footer';
import { useDevTestConfig } from '@/lib/testControls';

import { AdminProfile, MemberProfile, GuestProfile, SessionRecord, AttendanceRecord } from '@/types/admin';

import OverviewAnalytics from '@/Components/admin/OverviewAnalytics';
import MemberRoster from '@/Components/admin/MemberRoster';
import GuestManagement from '@/Components/admin/GuestManagement';
import QrGenerator from '@/Components/admin/QrGenerator';
import StaffDirectory from '@/Components/admin/StaffDirectory';
import BirthdayDirectory from '@/Components/admin/BirthdayDirectory';
import AddUserModal from '@/Components/admin/AddUserModal';

type AdminTab = 'overview' | 'roster' | 'guests' | 'sessions' | 'birthdays' | 'staff';

interface ConfirmationModalProps {
    isOpen: boolean;
    title?: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    isLoading?: boolean;
    onConfirm: () => void;
    onClose: () => void;
}

function ConfirmationModal({
                               isOpen,
                               title = 'Confirm Action',
                               message,
                               confirmText = 'Yes, Proceed',
                               cancelText = 'Cancel',
                               isLoading = false,
                               onConfirm,
                               onClose,
                           }: ConfirmationModalProps) {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-70 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="w-full max-w-sm rounded-3xl border border-slate-800 bg-slate-900 p-6 shadow-2xl space-y-4 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 mx-auto">
                    <AlertTriangle className="h-6 w-6" />
                </div>
                <div className="space-y-1">
                    <h3 className="text-sm font-bold text-white">{title}</h3>
                    <p className="text-xs text-slate-400 leading-relaxed">{message}</p>
                </div>
                <div className="flex gap-2 pt-2">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={isLoading}
                        className="flex-1 rounded-xl bg-slate-800 hover:bg-slate-700 py-2.5 text-xs font-semibold text-slate-300 transition cursor-pointer disabled:opacity-50"
                    >
                        {cancelText}
                    </button>
                    <button
                        type="button"
                        onClick={onConfirm}
                        disabled={isLoading}
                        className="flex-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 py-2.5 text-xs font-semibold text-white shadow transition cursor-pointer disabled:opacity-50"
                    >
                        {isLoading ? 'Processing...' : confirmText}
                    </button>
                </div>
            </div>
        </div>
    );
}

export default function AdminDashboard() {
    const router = useRouter();
    const { config: testConfig } = useDevTestConfig();

    const [activeTab, setActiveTab] = useState<AdminTab>(() => {
        if (typeof window !== 'undefined') {
            const savedTab = localStorage.getItem('didache_admin_active_tab') as AdminTab;
            if (savedTab) return savedTab;
        }
        return 'overview';
    });

    const handleTabChange = (tabId: AdminTab) => {
        setActiveTab(tabId);
        localStorage.setItem('didache_admin_active_tab', tabId);
    };

    const [adminProfile, setAdminProfile] = useState<AdminProfile | null>(null);
    const [members, setMembers] = useState<MemberProfile[]>([]);
    const [guests, setGuests] = useState<GuestProfile[]>([]);
    const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
    const [sessions, setSessions] = useState<SessionRecord[]>([]);
    const [adminList, setAdminList] = useState<AdminProfile[]>([]);
    const [loading, setLoading] = useState(true);

    const [actionMsg, setActionMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const [showAddModal, setShowAddModal] = useState(false);
    const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

    const fetchDashboardData = useCallback(async () => {
        const storedEmail = typeof window !== 'undefined' ? localStorage.getItem('didache_admin_email') : null;
        const payload = await getAdminDashboardData(storedEmail);

        if (!payload.authorized || !payload.adminProfile) {
            await logoutAdmin();
            localStorage.removeItem('didache_admin_email');
            router.replace('/auth/admin/login');
            router.refresh();
            return;
        }

        setAdminProfile(payload.adminProfile);
        setMembers(payload.members);
        setGuests(payload.guests);
        setAdminList(payload.adminList);
        setSessions(payload.sessions);
        setAttendance(payload.attendance);

        setLoading(false);
    }, [router]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void fetchDashboardData();
    }, [fetchDashboardData]);

    const handleDelayedRefresh = () => {
        setActionMsg({ type: 'success', text: 'Data successfully synchronized!' });
        setTimeout(() => {
            void fetchDashboardData();
            setActionMsg(null);
        }, 1500);
    };

    const executeLogout = async () => {
        setLogoutConfirmOpen(false);
        setLoading(true);
        await logoutAdmin();
        if (typeof window !== 'undefined') {
            localStorage.removeItem('didache_admin_name');
            localStorage.removeItem('didache_admin_role');
            localStorage.removeItem('didache_admin_email');
            localStorage.removeItem('didache_admin_active_tab');
            window.location.replace('/auth/admin/login');
            return;
        }
        router.replace('/auth/admin/login');
        router.refresh();
    };

    if (loading) {
        return <LoadingSpinner text="Loading Admin Console." icon={ShieldCheck} />;
    }

    const upgradeEligibleGuests = guests.filter(
        (g) => !g.is_converted_to_member && (g.attendance_count >= 3 || (g.total_visits || 0) >= 3)
    );

    return (
        <div className="min-h-screen flex flex-col justify-between p-3 sm:p-6 lg:p-12 max-w-7xl mx-auto overflow-x-hidden space-y-4">
            {actionMsg && (
                <div className={`p-3 rounded-2xl border text-xs flex items-center gap-2 shadow-lg animate-in fade-in duration-200 ${
                    actionMsg.type === 'success'
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                        : 'bg-red-500/10 border-red-500/20 text-red-300'
                }`}>
                    {actionMsg.type === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                    )}
                    <span className="font-semibold">{actionMsg.text}</span>
                </div>
            )}

            <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-slate-800/80">
                <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 shrink-0">
                        <DidacheGeometricIcon className="w-9 h-9" />
                    </div>
                    <div>
                        <div className="flex items-center gap-2 flex-wrap">
                            <h1 className="text-base sm:text-lg font-bold text-white">
                                {adminProfile?.first_name} {adminProfile?.last_name}
                            </h1>
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                                {adminProfile?.role}
                            </span>
                            <Link
                                href="/dev-testing"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/10 border border-amber-500/30 text-amber-300 hover:bg-amber-500/20 transition"
                                title="Open Centralized Testing Controls"
                            >
                                <FlaskConical className="w-3 h-3" />
                                <span>{testConfig.anyDayMode ? 'Any-Day ON' : 'Sunday Only'}</span>
                            </Link>
                        </div>
                        <p className="text-xs text-slate-400">RCCG Milk & Honey Sunday School Portal</p>
                    </div>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
                    <button
                        type="button"
                        onClick={() => void fetchDashboardData()}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300 hover:text-emerald-400 hover:border-slate-700 transition cursor-pointer"
                        title="Refresh Data"
                    >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Refresh Data</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setShowAddModal(true)}
                        className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white shadow-lg transition cursor-pointer"
                    >
                        <UserPlus className="h-3.5 w-3.5" />
                        <span>Add Member / Guest</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setLogoutConfirmOpen(true)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-400 hover:text-red-400 transition cursor-pointer"
                        title="Sign Out"
                    >
                        <LogOut className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Sign Out</span>
                    </button>
                </div>
            </header>

            <div className="relative my-2 border-b border-slate-800/80 pb-3">
                <nav className="flex items-center gap-2 overflow-x-auto scroll-smooth pb-1 text-xs font-semibold scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent">
                    {[
                        { id: 'overview', label: 'Overview Analytics', icon: Calendar },
                        { id: 'roster', label: `Member Roster (${members.length})`, icon: Users },
                        { id: 'guests', label: `Guest Management (${guests.length})`, icon: UserCheck, badge: upgradeEligibleGuests.length },
                        { id: 'sessions', label: 'Sunday QR Generator', icon: QrCode },
                        { id: 'birthdays', label: 'Birthdays', icon: Cake },
                        { id: 'staff', label: `Staff Directory (${adminList.length})`, icon: Shield }
                    ].map((tab) => {
                        const Icon = tab.icon;
                        const isActive = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => handleTabChange(tab.id as AdminTab)}
                                className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                                    isActive
                                        ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/20'
                                        : 'bg-slate-900/60 border border-slate-800 text-slate-400 hover:text-slate-200'
                                }`}
                            >
                                <Icon className="w-4 h-4 shrink-0" />
                                <span>{tab.label}</span>
                                {Boolean(tab.badge) && (
                                    <span className="font-extrabold text-amber-400 text-xs ml-0.5">
                                        ({tab.badge})
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </nav>
            </div>

            <main className="flex-1 mb-8">
                {activeTab === 'overview' && (
                    <OverviewAnalytics members={members} guests={guests} attendance={attendance} sessions={sessions} />
                )}
                {activeTab === 'roster' && (
                    <MemberRoster
                        members={members}
                        attendance={attendance}
                        sessions={sessions}
                        onRefresh={handleDelayedRefresh}
                    />
                )}
                {activeTab === 'guests' && (
                    <GuestManagement guests={guests} onRefresh={handleDelayedRefresh} />
                )}
                {activeTab === 'sessions' && (
                    <QrGenerator />
                )}
                {activeTab === 'birthdays' && (
                    <BirthdayDirectory members={members} />
                )}
                {activeTab === 'staff' && (
                    <StaffDirectory adminList={adminList} adminProfile={adminProfile} onRefresh={handleDelayedRefresh} />
                )}
            </main>

            <AddUserModal
                isOpen={showAddModal}
                onClose={() => setShowAddModal(false)}
                onSuccess={handleDelayedRefresh}
            />

            <ConfirmationModal
                isOpen={logoutConfirmOpen}
                title="Confirm Sign Out"
                message="Are you sure you want to log out of your administrative session?"
                confirmText="Yes, Sign Out"
                cancelText="Cancel"
                onConfirm={() => void executeLogout()}
                onClose={() => setLogoutConfirmOpen(false)}
            />

            <Footer />
        </div>
    );
}