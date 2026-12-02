'use client';

import React, { useState, useMemo } from 'react';
import {
    Search,
    Eye,
    Trash2,
    X,
    Calendar,
    Filter,
    Users,
    RefreshCw,
    ChevronLeft,
    ChevronRight,
    UserCheck,
    RotateCcw,
    AlertTriangle,
    CheckCircle2,
} from 'lucide-react';
import {
    updateMemberProfile,
    softDeleteMember,
    restoreMemberProfile,
    adminManualMemberCheckIn,
} from '@/app/actions/admin';
import { MemberProfile, AttendanceRecord, SessionRecord } from '@/types/admin';

const ALLOW_ANYDAY_ROSTER_TESTING = true;

const MONTHS_LIST = [
    { value: '01', label: 'January' },
    { value: '02', label: 'February' },
    { value: '03', label: 'March' },
    { value: '04', label: 'April' },
    { value: '05', label: 'May' },
    { value: '06', label: 'June' },
    { value: '07', label: 'July' },
    { value: '08', label: 'August' },
    { value: '09', label: 'September' },
    { value: '10', label: 'October' },
    { value: '11', label: 'November' },
    { value: '12', label: 'December' },
];

interface MemberRosterProps {
    members?: MemberProfile[];
    attendance?: AttendanceRecord[];
    sessions?: SessionRecord[];
    onRefresh?: () => void;
}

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

function getMemberField(member: MemberProfile, keys: string[]): string {
    const rec = member as unknown as Record<string, unknown>;
    for (const key of keys) {
        const val = rec[key];
        if (typeof val === 'string' && val.trim().length > 0) {
            return val.trim();
        }
    }
    return '';
}

function parseDobParts(rawDob: unknown): { month: string; day: string; year: string } {
    if (!rawDob) return { month: '', day: '', year: '' };
    const str = String(rawDob).trim();

    // Matches YYYY-MM-DD
    const fullMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (fullMatch) {
        return { year: fullMatch[1], month: fullMatch[2], day: fullMatch[3] };
    }

    // Matches MM-DD (year omitted)
    const monthDayMatch = str.match(/^(\d{2})-(\d{2})$/);
    if (monthDayMatch) {
        return { year: '', month: monthDayMatch[1], day: monthDayMatch[2] };
    }

    return { month: '', day: '', year: '' };
}

function buildDobValue(month: string, day: string, year: string): string | undefined {
    const cleanMonth = month.padStart(2, '0');
    const cleanDay = day.padStart(2, '0');
    const cleanYear = year.replace(/\D/g, '').slice(0, 4);

    if (!month && !day && !cleanYear) return undefined;
    if (cleanYear.length === 4 && month && day) {
        return `${cleanYear}-${cleanMonth}-${cleanDay}`;
    }
    if (month && day) {
        return `${cleanMonth}-${cleanDay}`;
    }
    if (cleanYear.length === 4) {
        return `${cleanYear}`;
    }
    return undefined;
}

function formatDobDisplay(rawDob: unknown): string {
    if (!rawDob) return 'Nil';
    const str = String(rawDob).trim();
    if (!str) return 'Nil';

    const fullMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (fullMatch) {
        const mLabel = MONTHS_LIST.find((m) => m.value === fullMatch[2])?.label || fullMatch[2];
        return `${mLabel} ${Number(fullMatch[3])}, ${fullMatch[1]}`;
    }

    const monthDayMatch = str.match(/^(\d{2})-(\d{2})$/);
    if (monthDayMatch) {
        const mLabel = MONTHS_LIST.find((m) => m.value === monthDayMatch[1])?.label || monthDayMatch[1];
        return `${mLabel} ${Number(monthDayMatch[2])} (Year not set)`;
    }

    return str;
}

export default function MemberRoster({ members = [], attendance = [], sessions = [], onRefresh }: MemberRosterProps) {
    const [searchQuery, setSearchQuery] = useState('');
    const [memberSortBy, setMemberSortBy] = useState<'first_name' | 'last_name' | 'gender'>('first_name');
    const [memberGenderFilter, setMemberGenderFilter] = useState<'all' | 'Male' | 'Female'>('all');

    const [pageSize, setPageSize] = useState<number>(5);
    const [currentPage, setCurrentPage] = useState<number>(1);

    const [showTrashBin, setShowTrashBin] = useState<boolean>(false);

    const [actionMsg, setActionMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const [memberToDelete, setMemberToDelete] = useState<MemberProfile | null>(null);
    const [editConfirmModalOpen, setEditConfirmModalOpen] = useState<boolean>(false);

    const getTodayISO = () => {
        const today = new Date();
        const y = today.getFullYear();
        const m = String(today.getMonth() + 1).padStart(2, '0');
        const d = String(today.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    };

    const todayISO = getTodayISO();

    const currentYearMonth = useMemo(() => {
        const now = new Date();
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, '0');
        return `${y}-${m}`;
    }, []);

    const [selectedRosterMonth, setSelectedRosterMonth] = useState<string>(currentYearMonth);

    const [selectedMember, setSelectedMember] = useState<MemberProfile | null>(null);
    const [isEditingMember, setIsEditingMember] = useState(false);
    const [editFirstName, setEditFirstName] = useState('');
    const [editLastName, setEditLastName] = useState('');
    const [editEmail, setEditEmail] = useState('');
    const [editPhone, setEditPhone] = useState('');
    const [editWhatsapp, setEditWhatsapp] = useState('');
    const [editAddress, setEditAddress] = useState('');
    const [editGender, setEditGender] = useState('Male');
    const [editMaritalStatus, setEditMaritalStatus] = useState('Single');
    const [editDobMonth, setEditDobMonth] = useState('');
    const [editDobDay, setEditDobDay] = useState('');
    const [editDobYear, setEditDobYear] = useState('');
    const [editOccupationType, setEditOccupationType] = useState('');
    const [editOccupationDetail, setEditOccupationDetail] = useState('');
    const [isSavingEdit, setIsSavingEdit] = useState(false);

    const [manualCheckInDate, setManualCheckInDate] = useState<string>(todayISO);
    const [manualCheckInMsg, setManualCheckInMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const openMemberModal = (member: MemberProfile, startEditing = false) => {
        const existingWhatsapp = getMemberField(member, ['whatsapp_number', 'whatsappNumber', 'whatsapp']);
        const existingOccupationType = getMemberField(member, ['occupation_type', 'occupationType', 'occupation']);
        const existingOccupationDetail = getMemberField(member, ['occupation_detail', 'occupationDetail']);
        const existingMaritalStatus = getMemberField(member, ['marital_status', 'maritalStatus']) || 'Single';
        const dobParts = parseDobParts(member.dob);

        setSelectedMember(member);
        setEditFirstName(member.first_name || '');
        setEditLastName(member.last_name || '');
        setEditEmail(member.email || '');
        setEditPhone(member.phone_number || '');
        setEditWhatsapp(existingWhatsapp || member.phone_number || '');
        setEditAddress(member.home_address || '');
        setEditGender(member.gender || 'Male');
        setEditMaritalStatus(existingMaritalStatus);
        setEditDobMonth(dobParts.month);
        setEditDobDay(dobParts.day);
        setEditDobYear(dobParts.year);
        setEditOccupationType(existingOccupationType);
        setEditOccupationDetail(existingOccupationDetail);
        setIsEditingMember(startEditing);
        setManualCheckInMsg(null);
    };

    const availableMonths = useMemo(() => {
        const list = [];
        const startDate = new Date(2026, 8, 1);
        const endDate = new Date();
        endDate.setMonth(endDate.getMonth() + 12);

        const currentIter = new Date(endDate.getFullYear(), endDate.getMonth(), 1);

        while (currentIter >= startDate) {
            const y = currentIter.getFullYear();
            const m = String(currentIter.getMonth() + 1).padStart(2, '0');
            const value = `${y}-${m}`;
            const label = currentIter.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
            const isCurrent = value === currentYearMonth;
            list.push({ value, label: isCurrent ? `${label} (Current)` : label });
            currentIter.setMonth(currentIter.getMonth() - 1);
        }
        return list;
    }, [currentYearMonth]);

    const columnsInSelectedMonth = useMemo(() => {
        const [yearStr, monthStr] = selectedRosterMonth.split('-');
        const year = parseInt(yearStr, 10);
        const month = parseInt(monthStr, 10) - 1;
        const columnDates: Date[] = [];

        if (ALLOW_ANYDAY_ROSTER_TESTING) {
            const daysInMonth = new Date(year, month + 1, 0).getDate();
            for (let day = 1; day <= daysInMonth; day++) {
                columnDates.push(new Date(year, month, day));
            }
        } else {
            const d = new Date(year, month, 1);
            while (d.getDay() !== 0) d.setDate(d.getDate() + 1);
            while (d.getMonth() === month) {
                columnDates.push(new Date(d));
                d.setDate(d.getDate() + 7);
            }
        }
        return columnDates;
    }, [selectedRosterMonth]);

    const normalizeDateStr = (rawDate: unknown): string => {
        if (!rawDate) return '';
        if (typeof rawDate === 'string') return rawDate.slice(0, 10);
        if (rawDate instanceof Date) {
            const y = rawDate.getFullYear();
            const m = String(rawDate.getMonth() + 1).padStart(2, '0');
            const d = String(rawDate.getDate()).padStart(2, '0');
            return `${y}-${m}-${d}`;
        }
        return '';
    };

    const parseLocalDateKey = (dateKey: string): Date => {
        const [y, m, d] = dateKey.slice(0, 10).split('-').map(Number);
        if (!y || !m || !d) return new Date(dateKey);
        return new Date(y, m - 1, d);
    };

    const checkIsPresent = (memberId: string, targetDateObj: Date) => {
        const targetStr = normalizeDateStr(targetDateObj);
        return attendance.some((att: AttendanceRecord) => {
            const matchesUser = att.user_id === memberId || att.profile_id === memberId;
            if (!matchesUser) return false;
            const attSessionDate = normalizeDateStr(att.session_date);
            const attCheckedInAt = normalizeDateStr(att.checked_in_at);
            const sessionObj = sessions?.find((s: SessionRecord) => s.id === att.session_id);
            const sessionDate = normalizeDateStr(sessionObj?.session_date);
            return (
                attSessionDate === targetStr ||
                attCheckedInAt === targetStr ||
                sessionDate === targetStr
            );
        });
    };

    const handleSaveMemberEditRequest = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!selectedMember) return;
        setEditConfirmModalOpen(true);
    };

    const executeSaveMemberEdit = async () => {
        if (!selectedMember) return;
        setIsSavingEdit(true);
        setEditConfirmModalOpen(false);

        const formattedDob = buildDobValue(editDobMonth, editDobDay, editDobYear);
        const cleanWhatsapp = editWhatsapp.trim() || editPhone.trim() || undefined;
        const cleanOccupationType = editOccupationType.trim() || undefined;
        const cleanOccupationDetail = editOccupationDetail.trim() || undefined;

        const res = await updateMemberProfile({
            id: selectedMember.id,
            firstName: editFirstName.trim(),
            lastName: editLastName.trim(),
            email: editEmail.trim() || null,
            phoneNumber: editPhone.trim(),
            whatsappNumber: cleanWhatsapp,
            homeAddress: editAddress.trim(),
            gender: editGender,
            maritalStatus: editMaritalStatus,
            dob: formattedDob,
            occupationType: cleanOccupationType,
            occupationDetail: cleanOccupationDetail,
            // Snake-case fallbacks in case the server action reads snake_case keys directly
            whatsapp_number: cleanWhatsapp,
            occupation_type: cleanOccupationType,
            occupation_detail: cleanOccupationDetail,
            marital_status: editMaritalStatus,
            home_address: editAddress.trim(),
            phone_number: editPhone.trim(),
            first_name: editFirstName.trim(),
            last_name: editLastName.trim(),
        } as Parameters<typeof updateMemberProfile>[0]);

        setIsSavingEdit(false);
        if (res.success) {
            setIsEditingMember(false);
            setSelectedMember(null);
            setActionMsg({ type: 'success', text: `Successfully updated member profile for ${editFirstName} ${editLastName}!` });
            if (onRefresh) onRefresh();
        } else {
            setActionMsg({ type: 'error', text: res.error || 'Failed to update profile.' });
        }
        setTimeout(() => setActionMsg(null), 3000);
    };

    const confirmMoveToTrash = async () => {
        if (!memberToDelete) return;

        const res = await softDeleteMember(memberToDelete.id);
        if (res.success) {
            setActionMsg({ type: 'success', text: `Successfully moved ${memberToDelete.first_name} ${memberToDelete.last_name} to trash bin.` });
            setMemberToDelete(null);
            setSelectedMember(null);
            if (onRefresh) onRefresh();
        } else {
            setActionMsg({ type: 'error', text: res.error || 'Failed to move member to trash.' });
            setMemberToDelete(null);
        }
        setTimeout(() => setActionMsg(null), 3000);
    };

    const handleRestoreMember = async (memberId: string) => {
        const res = await restoreMemberProfile(memberId);
        if (res.success) {
            setActionMsg({ type: 'success', text: 'Member profile successfully restored from trash.' });
            if (onRefresh) onRefresh();
        } else {
            setActionMsg({ type: 'error', text: res.error || 'Failed to restore member.' });
        }
        setTimeout(() => setActionMsg(null), 3000);
    };

    const handleAdminManualCheckIn = async (memberToSign?: MemberProfile) => {
        const targetMember = memberToSign || selectedMember;
        if (!targetMember) return;
        setManualCheckInMsg(null);

        if (manualCheckInDate > todayISO) {
            setManualCheckInMsg({ type: 'error', text: 'Cannot check in for future dates.' });
            return;
        }

        const alreadyIn = checkIsPresent(targetMember.id, parseLocalDateKey(manualCheckInDate));
        if (alreadyIn) {
            setManualCheckInMsg({ type: 'error', text: `${targetMember.first_name} is already checked in for ${manualCheckInDate}.` });
            return;
        }

        const res = await adminManualMemberCheckIn(targetMember.id, manualCheckInDate);

        if (!res.success) {
            setManualCheckInMsg({ type: 'error', text: res.error || 'Sign-in failed.' });
        } else {
            setManualCheckInMsg({ type: 'success', text: `Successfully signed in ${targetMember.first_name} for ${manualCheckInDate}!` });
            setActionMsg({ type: 'success', text: `Successfully signed in ${targetMember.first_name} for ${manualCheckInDate}!` });
            if (onRefresh) onRefresh();
            setTimeout(() => {
                setManualCheckInMsg(null);
                setActionMsg(null);
            }, 3500);
        }
    };

    const activeMembers = useMemo(() => members.filter((m: MemberProfile) => !m.is_deleted), [members]);
    const deletedMembers = useMemo(() => members.filter((m: MemberProfile) => m.is_deleted), [members]);

    const filteredMembers = useMemo(() => {
        return activeMembers
            .filter((m: MemberProfile) => {
                const whatsappVal = getMemberField(m, ['whatsapp_number', 'whatsappNumber', 'whatsapp']);
                const matchesQuery =
                    `${m.first_name} ${m.last_name}`.toLowerCase().includes(searchQuery.toLowerCase()) ||
                    (m.phone_number?.includes(searchQuery) ?? false) ||
                    whatsappVal.includes(searchQuery);
                const matchesGender = memberGenderFilter === 'all' || m.gender === memberGenderFilter;
                return matchesQuery && matchesGender;
            })
            .sort((a: MemberProfile, b: MemberProfile) => {
                if (memberSortBy === 'last_name') return a.last_name.localeCompare(b.last_name);
                if (memberSortBy === 'gender') return (a.gender || '').localeCompare(b.gender || '');
                return a.first_name.localeCompare(b.first_name);
            });
    }, [activeMembers, searchQuery, memberGenderFilter, memberSortBy]);

    const totalPages = Math.ceil(filteredMembers.length / pageSize) || 1;
    const paginatedMembers = useMemo(() => {
        const start = (currentPage - 1) * pageSize;
        return filteredMembers.slice(start, start + pageSize);
    }, [filteredMembers, currentPage, pageSize]);

    return (
        <div className="space-y-4">
            {actionMsg && (
                <div className={`p-3 rounded-2xl border text-xs flex items-center gap-2 shadow-lg animate-in fade-in duration-200 ${
                    actionMsg.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-red-500/10 border-red-500/20 text-red-300'
                }`}>
                    {actionMsg.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
                    <span className="font-semibold">{actionMsg.text}</span>
                </div>
            )}

            <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-2.5 text-[10px] text-slate-300">
                <div className="flex items-center justify-between pb-1 border-b border-slate-800/50">
                    <span className="font-semibold text-white flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-emerald-400" /> Attendance Status Legend
                    </span>
                    {ALLOW_ANYDAY_ROSTER_TESTING && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[8px] font-bold">
                            Testing Mode Active
                        </span>
                    )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 pt-1.5">
                    <div className="flex items-center gap-1"><span className="w-3.5 h-3.5 rounded bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-[9px]">✓</span> <span>Present</span></div>
                    <div className="flex items-center gap-1"><span className="w-3.5 h-3.5 rounded bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold text-[9px]">○</span> <span>Ongoing Today</span></div>
                    <div className="flex items-center gap-1"><span className="w-3.5 h-3.5 rounded bg-red-500/20 text-red-400 flex items-center justify-center font-bold text-[9px]">✕</span> <span>Absent</span></div>
                    <div className="flex items-center gap-1"><span className="w-3.5 h-3.5 rounded bg-slate-800 text-slate-400 flex items-center justify-center font-bold text-[9px]">○</span> <span>Pending</span></div>
                    <div className="flex items-center gap-1"><span className="w-3.5 h-3.5 rounded bg-slate-950 text-slate-600 flex items-center justify-center font-bold text-[9px]">-</span> <span>No Service</span></div>
                </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-4 text-xs text-slate-400 space-y-3">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-slate-800/60">
                    <div className="space-y-0.5">
                        <p className="flex items-center gap-1.5 font-bold text-white text-sm">
                            <Users className="w-4 h-4 text-emerald-400" /> Member Roster Matrix
                        </p>
                        <p className="text-[11px] text-slate-400">Manage member records and view attendance histories.</p>
                    </div>
                    {onRefresh && (
                        <button
                            onClick={onRefresh}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 px-3.5 py-2 text-xs font-semibold text-emerald-400 transition shadow cursor-pointer"
                        >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Refresh Roster</span>
                        </button>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-50">
                        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-emerald-400 pointer-events-none" />
                        <input
                            type="text"
                            placeholder="Search by name, phone, WhatsApp..."
                            value={searchQuery}
                            onChange={(e) => {
                                setSearchQuery(e.target.value);
                                setCurrentPage(1);
                            }}
                            className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-8 pr-3 py-2.5 text-xs text-emerald-300 font-semibold focus:outline-none"
                        />
                    </div>

                    <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5">
                        <Calendar className="w-3.5 h-3.5 text-white" />
                        <select
                            value={selectedRosterMonth}
                            onChange={(e) => setSelectedRosterMonth(e.target.value)}
                            className="bg-transparent text-xs text-emerald-300 font-semibold focus:outline-none cursor-pointer"
                        >
                            {availableMonths.map((m) => (
                                <option key={m.value} value={m.value} className="bg-slate-950 text-white">
                                    {m.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5">
                        <select
                            value={memberSortBy}
                            onChange={(e) => setMemberSortBy(e.target.value as 'first_name' | 'last_name' | 'gender')}
                            className="bg-transparent text-xs text-slate-200 font-semibold focus:outline-none cursor-pointer"
                        >
                            <option value="first_name" className="bg-slate-950 text-white">Sort: First Name</option>
                            <option value="last_name" className="bg-slate-950 text-white">Sort: Last Name</option>
                            <option value="gender" className="bg-slate-950 text-white">Sort: Gender</option>
                        </select>
                    </div>

                    <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5">
                        <Filter className="w-3.5 h-3.5 text-amber-400" />
                        <select
                            value={memberGenderFilter}
                            onChange={(e) => {
                                setMemberGenderFilter(e.target.value as 'all' | 'Male' | 'Female');
                                setCurrentPage(1);
                            }}
                            className="bg-transparent text-xs text-amber-300 font-semibold focus:outline-none cursor-pointer"
                        >
                            <option value="all" className="bg-slate-950 text-white">All Genders</option>
                            <option value="Male" className="bg-slate-950 text-blue-400">Male Only</option>
                            <option value="Female" className="bg-slate-950 text-pink-400">Female Only</option>
                        </select>
                    </div>
                </div>
            </div>

            <div className="hidden sm:block rounded-3xl border border-slate-800 bg-slate-900/60 shadow-xl overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                        <thead>
                        <tr className="border-b border-slate-800 bg-slate-950/60 text-slate-400 uppercase text-[10px]">
                            <th className="py-3.5 px-4 font-semibold">Member Name</th>
                            <th className="py-3.5 px-4 font-semibold">Gender</th>
                            <th className="py-3.5 px-4 font-semibold">Phone / WhatsApp</th>
                            {columnsInSelectedMonth.map((d, idx) => (
                                <th key={idx} className="py-3.5 px-2 font-semibold text-center min-w-11">
                                    {d.getDate()}
                                    <div className="text-[9px] text-slate-500 font-normal">{d.toLocaleDateString(undefined, { month: 'short' })}</div>
                                </th>
                            ))}
                            <th className="py-3.5 px-4 font-semibold text-right min-w-28">Actions</th>
                        </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/60 text-slate-300">
                        {paginatedMembers.map((m: MemberProfile) => {
                            const memberCreatedDate = new Date(m.created_at || '2026-09-01');
                            const whatsappNum = getMemberField(m, ['whatsapp_number', 'whatsappNumber', 'whatsapp']);

                            return (
                                <tr key={m.id} className="hover:bg-slate-800/30 transition">
                                    <td className="py-3 px-4 font-semibold text-white">{m.first_name} {m.last_name}</td>
                                    <td className="py-3 px-4">
                                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${m.gender === 'Female' ? 'bg-pink-500/10 text-pink-400' : 'bg-blue-500/10 text-blue-400'}`}>
                                            {m.gender || 'Male'}
                                        </span>
                                    </td>
                                    <td className="py-3 px-4 text-slate-400">
                                        <div>{m.phone_number || 'Nil'}</div>
                                        {whatsappNum && whatsappNum !== m.phone_number && (
                                            <div className="text-[10px] text-emerald-400/90">WA: {whatsappNum}</div>
                                        )}
                                    </td>

                                    {columnsInSelectedMonth.map((dateObj, sIdx) => {
                                        const dateStr = normalizeDateStr(dateObj);
                                        const isToday = dateStr === todayISO;
                                        const isFuture = dateObj > new Date() && !isToday;
                                        const isBeforeJoined = dateObj < new Date(memberCreatedDate.getFullYear(), memberCreatedDate.getMonth(), memberCreatedDate.getDate());

                                        if (isBeforeJoined) {
                                            return (
                                                <td key={sIdx} className="py-3 px-2 text-center">
                                                    <span className="text-slate-600 font-bold" title="Before account creation">-</span>
                                                </td>
                                            );
                                        }

                                        const memberCheckedIn = checkIsPresent(m.id, dateObj);

                                        return (
                                            <td key={sIdx} className="py-3 px-2 text-center">
                                                {memberCheckedIn ? (
                                                    <span className="inline-flex items-center justify-center h-6 w-6 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-bold" title={`Present on ${dateStr}`}>✓</span>
                                                ) : isToday ? (
                                                    <span className="inline-flex items-center justify-center h-6 w-6 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 font-bold" title="Ongoing Today">○</span>
                                                ) : isFuture ? (
                                                    <span className="inline-flex items-center justify-center h-6 w-6 rounded-full bg-slate-800 text-slate-500 font-bold" title="Pending">○</span>
                                                ) : (
                                                    <span className="inline-flex items-center justify-center h-6 w-6 rounded-lg bg-red-500/20 text-red-400 border border-red-500/30 font-bold" title="Absent">✕</span>
                                                )}
                                            </td>
                                        );
                                    })}

                                    <td className="py-3 px-4 text-right">
                                        <div className="flex flex-col items-end gap-1.5">
                                            <button
                                                onClick={() => openMemberModal(m, false)}
                                                className="inline-flex items-center gap-1 text-[11px] text-emerald-400 hover:text-emerald-300 font-semibold cursor-pointer"
                                            >
                                                <Eye className="w-3.5 h-3.5" /> Overview
                                            </button>
                                            <button
                                                onClick={() => {
                                                    setSelectedMember(m);
                                                    setIsEditingMember(false);
                                                    setManualCheckInMsg(null);
                                                }}
                                                className="inline-flex items-center gap-1 text-[11px] text-amber-400 hover:text-amber-300 font-semibold cursor-pointer"
                                            >
                                                <UserCheck className="w-3.5 h-3.5" /> Sign In
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                        </tbody>
                    </table>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 border-t border-slate-800 bg-slate-950/40 text-xs text-slate-400">
                    <div className="flex items-center gap-2">
                        <span>Show</span>
                        <select
                            value={pageSize}
                            onChange={(e) => {
                                setPageSize(Number(e.target.value));
                                setCurrentPage(1);
                            }}
                            className="rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-white focus:outline-none cursor-pointer"
                        >
                            <option value={5}>5 per page</option>
                            <option value={10}>10 per page</option>
                            <option value={20}>20 per page</option>
                        </select>
                        <span>members ({filteredMembers.length} total)</span>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                            disabled={currentPage === 1}
                            className="p-1.5 rounded-lg border border-slate-800 bg-slate-900 disabled:opacity-40 hover:bg-slate-800 text-white transition cursor-pointer"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="text-white font-medium">Page {currentPage} of {totalPages}</span>
                        <button
                            onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                            disabled={currentPage === totalPages}
                            className="p-1.5 rounded-lg border border-slate-800 bg-slate-900 disabled:opacity-40 hover:bg-slate-800 text-white transition cursor-pointer"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            </div>

            {/* Trash Bin Section */}
            <div className="pt-2">
                <button
                    onClick={() => setShowTrashBin(!showTrashBin)}
                    className="inline-flex items-center gap-2 text-xs font-semibold text-slate-400 hover:text-white transition cursor-pointer"
                >
                    <Trash2 className="w-3.5 h-3.5 text-red-400" />
                    <span>{showTrashBin ? 'Hide Deleted Members Trash Bin' : 'View Deleted Members Trash Bin'} ({deletedMembers.length})</span>
                </button>

                {showTrashBin && (
                    <div className="mt-3 rounded-2xl border border-red-500/20 bg-slate-900/40 p-4 space-y-3">
                        <p className="text-xs text-slate-400">Members removed in the last 30 days can be restored below:</p>
                        {deletedMembers.length > 0 ? (
                            <div className="space-y-2">
                                {deletedMembers.map((dm: MemberProfile) => (
                                    <div key={dm.id} className="flex items-center justify-between p-2.5 rounded-xl border border-slate-800 bg-slate-950 text-xs">
                                        <div>
                                            <span className="font-bold text-white">{dm.first_name} {dm.last_name}</span>
                                            <span className="text-slate-500 text-[11px] ml-2">({dm.phone_number})</span>
                                        </div>
                                        <button
                                            onClick={() => void handleRestoreMember(dm.id)}
                                            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px] transition cursor-pointer"
                                        >
                                            <RotateCcw className="w-3 h-3" /> Restore
                                        </button>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="text-xs text-slate-500">Trash bin is currently empty.</p>
                        )}
                    </div>
                )}
            </div>

            <ConfirmationModal
                isOpen={memberToDelete !== null}
                title="Move to Trash Bin"
                message={memberToDelete ? `Are you sure you want to delete ${memberToDelete.first_name} ${memberToDelete.last_name}? You can restore them anytime from the Trash Bin.` : ""}
                confirmText="Yes, Move to Trash"
                cancelText="Cancel"
                onConfirm={() => void confirmMoveToTrash()}
                onClose={() => setMemberToDelete(null)}
            />

            <ConfirmationModal
                isOpen={editConfirmModalOpen}
                title="Confirm Profile Update"
                message={`Are you sure you want to save changes for ${editFirstName} ${editLastName}?`}
                confirmText="Yes, Save Changes"
                cancelText="Review"
                isLoading={isSavingEdit}
                onConfirm={() => void executeSaveMemberEdit()}
                onClose={() => setEditConfirmModalOpen(false)}
            />

            {selectedMember && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 overflow-y-auto">
                    <div className="w-full max-w-lg rounded-3xl border border-slate-800 bg-slate-900 p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                            <h3 className="text-sm font-bold text-white flex items-center gap-2">
                                <Users className="w-4 h-4 text-emerald-400" />
                                {isEditingMember ? `Editing: ${selectedMember.first_name} ${selectedMember.last_name}` : `Member Profile: ${selectedMember.first_name} ${selectedMember.last_name}`}
                            </h3>
                            <button onClick={() => setSelectedMember(null)} className="text-slate-400 hover:text-white cursor-pointer">
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {manualCheckInMsg && (
                            <div className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                                manualCheckInMsg.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-red-500/10 border-red-500/20 text-red-300'
                            }`}>
                                {manualCheckInMsg.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
                                <span>{manualCheckInMsg.text}</span>
                            </div>
                        )}

                        {!isEditingMember ? (
                            <div className="space-y-4 text-xs text-slate-300">
                                <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4 space-y-2">
                                    <div className="flex justify-between py-1 border-b border-slate-800/60"><span className="text-slate-400">Full Name</span><span className="font-semibold text-white">{selectedMember.first_name} {selectedMember.last_name}</span></div>
                                    <div className="flex justify-between py-1 border-b border-slate-800/60"><span className="text-slate-400">Phone Number</span><span className="font-semibold text-white">{selectedMember.phone_number || 'Nil'}</span></div>
                                    <div className="flex justify-between py-1 border-b border-slate-800/60"><span className="text-slate-400">WhatsApp Number</span><span className="font-semibold text-white">{getMemberField(selectedMember, ['whatsapp_number', 'whatsappNumber', 'whatsapp']) || selectedMember.phone_number || 'Nil'}</span></div>
                                    <div className="flex justify-between py-1 border-b border-slate-800/60"><span className="text-slate-400">Email Address</span><span className="font-semibold text-white">{selectedMember.email || 'Nil'}</span></div>
                                    <div className="flex justify-between py-1 border-b border-slate-800/60"><span className="text-slate-400">Gender</span><span className="font-semibold text-white">{selectedMember.gender || 'Male'}</span></div>
                                    <div className="flex justify-between py-1 border-b border-slate-800/60"><span className="text-slate-400">Date of Birth</span><span className="font-semibold text-white">{formatDobDisplay(selectedMember.dob)}</span></div>
                                    <div className="flex justify-between py-1 border-b border-slate-800/60"><span className="text-slate-400">Marital Status</span><span className="font-semibold text-white">{getMemberField(selectedMember, ['marital_status', 'maritalStatus']) || 'Single'}</span></div>
                                    <div className="flex justify-between py-1 border-b border-slate-800/60"><span className="text-slate-400">Occupation Type</span><span className="font-semibold text-white">{getMemberField(selectedMember, ['occupation_type', 'occupationType', 'occupation']) || 'Nil'}</span></div>
                                    <div className="flex justify-between py-1 border-b border-slate-800/60"><span className="text-slate-400">Occupation Detail</span><span className="font-semibold text-white">{getMemberField(selectedMember, ['occupation_detail', 'occupationDetail']) || 'Nil'}</span></div>
                                    <div className="flex justify-between py-1 border-b border-slate-800/60"><span className="text-slate-400">Residential Address</span><span className="font-semibold text-white">{selectedMember.home_address || 'Nil'}</span></div>
                                    <div className="flex justify-between py-1"><span className="text-slate-400">Member Since</span><span className="font-semibold text-white">{selectedMember.created_at ? new Date(selectedMember.created_at).toLocaleDateString() : 'N/A'}</span></div>
                                </div>

                                <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-3 space-y-2">
                                    <label className="block text-[11px] font-bold text-emerald-400">Manual Attendance Sign-In</label>
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="date"
                                            value={manualCheckInDate}
                                            max={todayISO}
                                            onChange={(e) => setManualCheckInDate(e.target.value)}
                                            className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white font-semibold focus:outline-none flex-1 [&::-webkit-calendar-picker-indicator]:filter [&::-webkit-calendar-picker-indicator]:invert"
                                        />
                                        <button
                                            onClick={() => void handleAdminManualCheckIn()}
                                            className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white shadow transition cursor-pointer"
                                        >
                                            Sign In
                                        </button>
                                    </div>
                                </div>

                                <div className="flex gap-2 pt-2">
                                    <button
                                        onClick={() => openMemberModal(selectedMember, true)}
                                        className="flex-1 rounded-xl bg-slate-800 hover:bg-slate-700 py-2.5 font-semibold text-emerald-400 transition cursor-pointer"
                                    >
                                        Edit Profile
                                    </button>
                                    <button
                                        onClick={() => setMemberToDelete(selectedMember)}
                                        className="rounded-xl bg-red-500/10 hover:bg-red-500/20 px-4 py-2.5 font-semibold text-red-400 transition cursor-pointer"
                                    >
                                        Move to Trash
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <form onSubmit={handleSaveMemberEditRequest} className="space-y-3 text-xs">
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-[10px] text-slate-400 mb-1">First Name *</label>
                                        <input type="text" value={editFirstName} onChange={(e) => setEditFirstName(e.target.value)} required className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-white focus:outline-none" />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] text-slate-400 mb-1">Last Name *</label>
                                        <input type="text" value={editLastName} onChange={(e) => setEditLastName(e.target.value)} required className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-white focus:outline-none" />
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-[10px] text-slate-400 mb-1">Phone Number *</label>
                                        <input type="tel" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} required className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-white focus:outline-none" />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] text-slate-400 mb-1">WhatsApp Number</label>
                                        <input type="tel" value={editWhatsapp} onChange={(e) => setEditWhatsapp(e.target.value)} placeholder="Defaults to phone number" className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-white focus:outline-none" />
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-[10px] text-slate-400 mb-1">Email Address</label>
                                        <input type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-white focus:outline-none" />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] text-slate-400 mb-1">Gender *</label>
                                        <select value={editGender} onChange={(e) => setEditGender(e.target.value)} className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-emerald-400 font-semibold focus:outline-none cursor-pointer">
                                            <option value="Male">Male</option>
                                            <option value="Female">Female</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-[10px] text-slate-400 mb-1">Marital Status</label>
                                        <select value={editMaritalStatus} onChange={(e) => setEditMaritalStatus(e.target.value)} className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-white font-semibold focus:outline-none cursor-pointer">
                                            <option value="Single">Single</option>
                                            <option value="Married">Married</option>
                                            <option value="Other">Other</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-[10px] text-slate-400 mb-1">Residential Address</label>
                                        <input type="text" value={editAddress} onChange={(e) => setEditAddress(e.target.value)} className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-white focus:outline-none" />
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-[10px] text-slate-400 mb-1">Occupation Type</label>
                                        <input
                                            type="text"
                                            value={editOccupationType}
                                            onChange={(e) => setEditOccupationType(e.target.value)}
                                            placeholder="e.g. Employed, Business, Student"
                                            className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-white focus:outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] text-slate-400 mb-1">Occupation Detail</label>
                                        <input
                                            type="text"
                                            value={editOccupationDetail}
                                            onChange={(e) => setEditOccupationDetail(e.target.value)}
                                            placeholder="Role, industry, or school"
                                            className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-white focus:outline-none"
                                        />
                                    </div>
                                </div>

                                {/* Date of Birth: Month & Day with Optional Birth Year */}
                                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3 space-y-2">
                                    <div className="flex items-center justify-between">
                                        <label className="block text-[10px] font-semibold text-slate-300">Date of Birth</label>
                                        <span className="text-[10px] text-slate-500">Birth year is optional</span>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2">
                                        <div>
                                            <label className="block text-[10px] text-slate-400 mb-1">Month</label>
                                            <select
                                                value={editDobMonth}
                                                onChange={(e) => setEditDobMonth(e.target.value)}
                                                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-2.5 py-2 text-white focus:outline-none cursor-pointer"
                                            >
                                                <option value="">Month</option>
                                                {MONTHS_LIST.map((m) => (
                                                    <option key={m.value} value={m.value}>
                                                        {m.label}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-[10px] text-slate-400 mb-1">Day</label>
                                            <select
                                                value={editDobDay}
                                                onChange={(e) => setEditDobDay(e.target.value)}
                                                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-2.5 py-2 text-white focus:outline-none cursor-pointer"
                                            >
                                                <option value="">Day</option>
                                                {Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0')).map((d) => (
                                                    <option key={d} value={d}>
                                                        {Number(d)}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-[10px] text-slate-400 mb-1">Year (Optional)</label>
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                maxLength={4}
                                                value={editDobYear}
                                                onChange={(e) => setEditDobYear(e.target.value.replace(/\D/g, '').slice(0, 4))}
                                                placeholder="Optional (e.g. 1995)"
                                                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-2.5 py-2 text-white focus:outline-none"
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div className="flex gap-2 pt-2">
                                    <button
                                        type="button"
                                        onClick={() => setIsEditingMember(false)}
                                        className="flex-1 rounded-xl bg-slate-800 hover:bg-slate-700 py-2.5 font-semibold text-slate-300 cursor-pointer"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        className="flex-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 py-2.5 font-semibold text-white shadow cursor-pointer"
                                    >
                                        Save Changes
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}