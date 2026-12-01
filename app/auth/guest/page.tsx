'use client';

import React, { useState, useEffect, Suspense, useRef, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
    lookupGuestByPhone,
    checkNewVisitorDuplicate,
    checkGuestAttendanceForDate,
    completeReturningGuestCheckIn,
    registerAndCheckInNewGuest,
} from '@/app/actions/attendance';
import { Sparkles, Phone, MapPin, User, ArrowLeft, CheckCircle2, UserPlus, LogIn, AlertCircle, WifiOff } from 'lucide-react';
import { DidacheGeometricIcon } from '@/Components/DidacheIcon';
import LoadingSpinner from '@/Components/LoadingSpinner';
import GuestQrScanner from '@/Components/guest/GuestQrScanner';
import Footer from '@/Components/Footer';
import { recordGuestAttendance, syncOfflineQueue } from '@/lib/offlineSync';

function toDateKey(raw?: string | null): string {
    if (!raw) return new Date().toISOString().slice(0, 10);
    return raw.slice(0, 10);
}

function normalizePhoneNumber(phone: string): string {
    return phone.trim().replace(/[\s\-()]/g, '');
}

function createOfflineUuid(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
    });
}

export default function GuestCheckInPage() {
    return (
        <Suspense fallback={<LoadingSpinner text="Loading Visitor Gateway..." icon={DidacheGeometricIcon} />}>
            <GuestContent />
        </Suspense>
    );
}

function GuestContent() {
    const [mode, setMode] = useState<'returning' | 'new'>('returning');

    const [phoneNumber, setPhoneNumber] = useState('');
    const [fullName, setFullName] = useState('');
    const [gender, setGender] = useState('Male');
    const [homeAddress, setHomeAddress] = useState('');

    const [submitting, setSubmitting] = useState(false);
    const [isCheckedIn, setIsCheckedIn] = useState(false);
    const [alreadyCheckedInToday, setAlreadyCheckedInToday] = useState(false);
    const [guestNameConfirmed, setGuestNameConfirmed] = useState('');
    const [visitCount, setVisitCount] = useState(1);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [showScannerModal, setShowScannerModal] = useState(false);
    const [isOfflineMode, setIsOfflineMode] = useState<boolean>(
        typeof navigator !== 'undefined' ? !navigator.onLine : false
    );

    const currentModeRef = useRef<'returning' | 'new'>('returning');
    const phoneRef = useRef('');
    const nameRef = useRef('');
    const genderRef = useRef('Male');
    const addressRef = useRef('');

    useEffect(() => { currentModeRef.current = mode; }, [mode]);
    useEffect(() => { phoneRef.current = phoneNumber; }, [phoneNumber]);
    useEffect(() => { nameRef.current = fullName; }, [fullName]);
    useEffect(() => { genderRef.current = gender; }, [gender]);
    useEffect(() => { addressRef.current = homeAddress; }, [homeAddress]);

    const router = useRouter();
    const searchParams = useSearchParams();
    const rawDateParam = searchParams.get('date');

    useEffect(() => {
        const handleOnlineStatus = () => {
            const offline = !navigator.onLine;
            setIsOfflineMode(offline);
            if (!offline) {
                void syncOfflineQueue();
            }
        };

        window.addEventListener('online', handleOnlineStatus);
        window.addEventListener('offline', handleOnlineStatus);
        return () => {
            window.removeEventListener('online', handleOnlineStatus);
            window.removeEventListener('offline', handleOnlineStatus);
        };
    }, []);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const savedPhone = localStorage.getItem('didache_guest_draft_phone');
        const savedName = localStorage.getItem('didache_guest_draft_name');
        const savedGender = localStorage.getItem('didache_guest_draft_gender');
        const savedAddress = localStorage.getItem('didache_guest_draft_address');

        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (savedPhone) setPhoneNumber(savedPhone);
        if (savedName) setFullName(savedName);
        if (savedGender) setGender(savedGender);
        if (savedAddress) setHomeAddress(savedAddress);
    }, []);

    useEffect(() => {
        if (rawDateParam && typeof window !== 'undefined') {
            localStorage.setItem('didache_qr_date', toDateKey(rawDateParam));
        }
    }, [rawDateParam]);

    const handlePhoneChange = (val: string) => {
        setPhoneNumber(val);
        if (typeof window !== 'undefined') {
            localStorage.setItem('didache_guest_draft_phone', val);
        }
    };

    const handleNameChange = (val: string) => {
        setFullName(val);
        if (typeof window !== 'undefined') {
            localStorage.setItem('didache_guest_draft_name', val);
        }
    };

    const handleGenderChange = (val: string) => {
        setGender(val);
        if (typeof window !== 'undefined') {
            localStorage.setItem('didache_guest_draft_gender', val);
        }
    };

    const handleAddressChange = (val: string) => {
        setHomeAddress(val);
        if (typeof window !== 'undefined') {
            localStorage.setItem('didache_guest_draft_address', val);
        }
    };

    const handleBack = () => {
        if (typeof window !== 'undefined' && window.history.length > 1) {
            router.back();
        } else {
            router.push('/');
        }
    };

    const handleFinishCheckIn = () => {
        if (typeof window !== 'undefined') {
            localStorage.removeItem('didache_guest_session');
            localStorage.removeItem('didache_guest_checked_date');
            localStorage.removeItem('didache_qr_date');
            localStorage.removeItem('didache_guest_draft_phone');
            localStorage.removeItem('didache_guest_draft_name');
            localStorage.removeItem('didache_guest_draft_gender');
            localStorage.removeItem('didache_guest_draft_address');
        }
        setIsCheckedIn(false);
        setAlreadyCheckedInToday(false);
        setPhoneNumber('');
        setFullName('');
        setHomeAddress('');
        setErrorMsg(null);
        router.push('/');
    };

    const executeCheckIn = useCallback(async (overrideDate?: string) => {
        setSubmitting(true);
        setErrorMsg(null);

        const targetMode = currentModeRef.current;
        const cleanPhone = normalizePhoneNumber(phoneRef.current);
        const storedDate = typeof window !== 'undefined' ? localStorage.getItem('didache_qr_date') : null;
        const activeDate = overrideDate || rawDateParam || storedDate;
        const todayDateStr = toDateKey(activeDate);

        const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

        if (!isOnline) {
            const offlineGuestId = createOfflineUuid();
            const guestName =
                targetMode === 'returning'
                    ? (typeof window !== 'undefined' && localStorage.getItem('didache_guest_name')) || 'Returning Visitor'
                    : nameRef.current.trim() || 'New Visitor';

            await recordGuestAttendance(offlineGuestId, todayDateStr);

            setGuestNameConfirmed(guestName);
            setVisitCount(1);
            setAlreadyCheckedInToday(false);
            setIsCheckedIn(true);
            setSubmitting(false);
            return;
        }

        if (targetMode === 'returning') {
            const res = await completeReturningGuestCheckIn(cleanPhone, todayDateStr);
            if (!res.success || !res.guestName) {
                setErrorMsg(res.error || 'Visitor record not found online.');
                setSubmitting(false);
                return;
            }

            setGuestNameConfirmed(res.guestName);
            setVisitCount(res.visitCount || 1);
            setAlreadyCheckedInToday(Boolean(res.alreadyCheckedInToday));
            setIsCheckedIn(true);
        } else {
            const res = await registerAndCheckInNewGuest({
                fullName: nameRef.current.trim(),
                phoneNumber: cleanPhone,
                gender: genderRef.current,
                homeAddress: addressRef.current.trim() || null,
                sessionDate: todayDateStr,
            });

            if (!res.success || !res.guestName) {
                setErrorMsg(res.error || 'Could not register visitor.');
                setSubmitting(false);
                return;
            }

            setGuestNameConfirmed(res.guestName);
            setVisitCount(res.visitCount || 1);
            setAlreadyCheckedInToday(false);
            setIsCheckedIn(true);
        }

        setSubmitting(false);
    }, [rawDateParam]);

    const handleReturningCheckIn = async (e: React.SyntheticEvent) => {
        e.preventDefault();
        setSubmitting(true);
        setErrorMsg(null);

        const cleanPhone = normalizePhoneNumber(phoneNumber);
        if (!cleanPhone) {
            setErrorMsg('Please enter your phone number.');
            setSubmitting(false);
            return;
        }

        const storedDate = typeof window !== 'undefined' ? localStorage.getItem('didache_qr_date') : null;
        const activeDate = rawDateParam || storedDate;
        const todayDateStr = toDateKey(activeDate);
        const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

        if (!isOnline) {
            if (typeof window !== 'undefined') {
                localStorage.setItem('didache_guest_name', 'Returning Guest');
            }
            await executeCheckIn(todayDateStr);
            return;
        }

        const lookup = await lookupGuestByPhone(cleanPhone);
        if (!lookup.success) {
            setErrorMsg(lookup.error || 'Could not verify visitor record. Please try again.');
            setSubmitting(false);
            return;
        }

        if (!lookup.guest) {
            setErrorMsg('No account found for this phone number. Please click "First-Time Visitor" to register.');
            setSubmitting(false);
            return;
        }

        if (typeof window !== 'undefined') {
            localStorage.setItem('didache_guest_name', lookup.guest.full_name);
        }

        const alreadyForActiveDate = activeDate
            ? await checkGuestAttendanceForDate(lookup.guest.id, toDateKey(activeDate))
            : Boolean(lookup.alreadyCheckedInToday);

        if (alreadyForActiveDate) {
            setGuestNameConfirmed(lookup.guest.full_name);
            setVisitCount(lookup.guest.attendance_count || 1);
            setAlreadyCheckedInToday(true);
            setIsCheckedIn(true);
            setSubmitting(false);
            return;
        }

        setSubmitting(false);

        if (!activeDate) {
            setShowScannerModal(true);
        } else {
            await executeCheckIn(todayDateStr);
        }
    };

    const handleNewVisitorSubmit = async (e: React.SyntheticEvent) => {
        e.preventDefault();
        setSubmitting(true);
        setErrorMsg(null);

        const cleanPhone = normalizePhoneNumber(phoneNumber);
        const cleanName = fullName.trim();

        if (!cleanPhone || !cleanName) {
            setErrorMsg('Please fill in your phone number and full name.');
            setSubmitting(false);
            return;
        }

        const storedDate = typeof window !== 'undefined' ? localStorage.getItem('didache_qr_date') : null;
        const activeDate = rawDateParam || storedDate;
        const todayDateStr = toDateKey(activeDate);
        const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

        if (!isOnline) {
            await executeCheckIn(todayDateStr);
            return;
        }

        const dupCheck = await checkNewVisitorDuplicate(cleanPhone, todayDateStr);
        if (dupCheck.existingGuest) {
            if (dupCheck.alreadyCheckedInToday) {
                setGuestNameConfirmed(dupCheck.existingGuest.full_name);
                setVisitCount(dupCheck.existingGuest.attendance_count || 1);
                setAlreadyCheckedInToday(true);
                setIsCheckedIn(true);
                setSubmitting(false);
                return;
            }

            setErrorMsg(
                `You already have an account as "${dupCheck.existingGuest.full_name}". Click "Returning Visitor" above and enter your phone number to sign in.`
            );
            setSubmitting(false);
            return;
        }

        setSubmitting(false);

        if (!activeDate) {
            setShowScannerModal(true);
        } else {
            await executeCheckIn(todayDateStr);
        }
    };

    const handleScanSuccess = async (scannedDate: string) => {
        setShowScannerModal(false);
        const normalized = toDateKey(scannedDate);
        if (typeof window !== 'undefined') {
            localStorage.setItem('didache_qr_date', normalized);
        }
        await executeCheckIn(normalized);
    };

    return (
        <div className="min-h-screen flex flex-col justify-between p-4 sm:p-6 lg:p-12 max-w-xl mx-auto">
            <header className="flex items-center justify-between pb-6 border-b border-slate-800/80">
                <button
                    onClick={handleBack}
                    className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition cursor-pointer"
                >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back to Home</span>
                </button>
                <div className="text-right flex items-center gap-2">
                    {isOfflineMode && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 text-[9px] font-bold">
                            <WifiOff className="w-3 h-3" /> Offline
                        </span>
                    )}
                    <div>
                        <span className="text-[10px] uppercase font-semibold text-amber-400 tracking-wider">
                            Visitor Portal
                        </span>
                        <p className="text-xs text-slate-400">RCCG Milk & Honey</p>
                    </div>
                </div>
            </header>

            <main className="my-8">
                {submitting ? (
                    <LoadingSpinner
                        text={mode === 'returning' ? 'Verifying visitor record...' : 'Checking visitor status...'}
                        icon={DidacheGeometricIcon}
                    />
                ) : isCheckedIn ? (
                    <div className="rounded-3xl border border-emerald-500/30 bg-slate-900/80 p-8 text-center space-y-6 shadow-2xl backdrop-blur-xl animate-in fade-in zoom-in duration-300">
                        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                            <CheckCircle2 className="h-8 w-8" />
                        </div>

                        <div className="space-y-2">
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 uppercase tracking-wider">
                                <Sparkles className="w-3.5 h-3.5" />
                                {isOfflineMode ? 'Saved Offline (Will Sync)' : alreadyCheckedInToday ? 'Already Checked In Today' : 'Check-In Confirmed'}
                            </span>
                            <h2 className="text-2xl font-bold text-white">Welcome, {guestNameConfirmed}!</h2>
                            <p className="text-xs text-slate-300 max-w-md mx-auto leading-relaxed">
                                {isOfflineMode
                                    ? 'Your visitor check-in has been saved securely on your device and will sync automatically when reconnected.'
                                    : alreadyCheckedInToday
                                        ? 'You have already checked in for today’s Sunday service! God bless you as you worship with us.'
                                        : 'Thank you for worshipping with us today at RCCG Milk & Honey Sunday School. We are blessed to have you!'}
                            </p>
                        </div>

                        <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 text-xs text-slate-400 flex items-center justify-between">
                            <span>Total Sunday Visits:</span>
                            <span className="font-extrabold text-amber-400 text-sm">{visitCount} {visitCount === 1 ? 'Sunday' : 'Sundays'}</span>
                        </div>

                        <button
                            onClick={handleFinishCheckIn}
                            className="w-full rounded-xl bg-slate-800 hover:bg-slate-700 py-3 text-xs font-semibold text-slate-200 transition cursor-pointer"
                        >
                            Done / Return Home
                        </button>
                    </div>
                ) : (
                    <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-6 sm:p-8 shadow-xl backdrop-blur-xl space-y-6">
                        {isOfflineMode && (
                            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-300 flex items-center gap-2 font-medium">
                                <WifiOff className="w-4 h-4 shrink-0" />
                                <span>Offline Mode: Guest check-ins will be queued locally and synced automatically.</span>
                            </div>
                        )}

                        <div className="flex rounded-2xl bg-slate-950 p-1.5 border border-slate-800">
                            <button
                                onClick={() => { setMode('returning'); setErrorMsg(null); }}
                                className={`flex-1 flex items-center justify-center gap-2 py-2 text-xs font-semibold rounded-xl transition cursor-pointer ${
                                    mode === 'returning' ? 'bg-amber-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
                                }`}
                            >
                                <LogIn className="w-3.5 h-3.5" />
                                <span>Returning Visitor</span>
                            </button>
                            <button
                                onClick={() => { setMode('new'); setErrorMsg(null); }}
                                className={`flex-1 flex items-center justify-center gap-2 py-2 text-xs font-semibold rounded-xl transition cursor-pointer ${
                                    mode === 'new' ? 'bg-amber-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
                                }`}
                            >
                                <UserPlus className="w-3.5 h-3.5" />
                                <span>First-Time Visitor</span>
                            </button>
                        </div>

                        {errorMsg && (
                            <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                                <AlertCircle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
                                <span>{errorMsg}</span>
                            </div>
                        )}

                        {mode === 'returning' ? (
                            <form onSubmit={(e) => void handleReturningCheckIn(e)} className="space-y-4">
                                <div className="space-y-1">
                                    <h1 className="text-lg font-bold text-white">Returning Visitor Check-In</h1>
                                    <p className="text-xs text-slate-400">
                                        Have you visited us before? Enter your phone number to check in instantly.
                                    </p>
                                </div>

                                <div>
                                    <label className="block text-[11px] font-medium text-slate-400 mb-1">Phone Number *</label>
                                    <div className="relative">
                                        <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-500">
                                            <Phone className="w-4 h-4" />
                                        </span>
                                        <input
                                            type="tel"
                                            value={phoneNumber}
                                            onChange={(e) => handlePhoneChange(e.target.value)}
                                            placeholder="08012345678"
                                            required
                                            className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-3 py-2.5 text-xs text-slate-100 focus:outline-none"
                                        />
                                    </div>
                                </div>

                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="w-full rounded-xl bg-amber-600 hover:bg-amber-500 py-3 text-xs font-semibold text-white shadow-lg shadow-amber-600/20 transition cursor-pointer"
                                >
                                    {submitting ? 'Checking in...' : 'Quick Visitor Check-In'}
                                </button>
                            </form>
                        ) : (
                            <form onSubmit={(e) => void handleNewVisitorSubmit(e)} className="space-y-4">
                                <div className="space-y-1">
                                    <h1 className="text-lg font-bold text-white">First-Time Visitor Registration</h1>
                                    <p className="text-xs text-slate-400">
                                        Welcome! Please fill in your details once so we can record your attendance.
                                    </p>
                                </div>

                                <div>
                                    <label className="block text-[11px] font-medium text-slate-400 mb-1">Phone Number *</label>
                                    <div className="relative">
                                        <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-500">
                                            <Phone className="w-4 h-4" />
                                        </span>
                                        <input
                                            type="tel"
                                            value={phoneNumber}
                                            onChange={(e) => handlePhoneChange(e.target.value)}
                                            placeholder="08012345678"
                                            required
                                            className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-3 py-2.5 text-xs text-slate-100 focus:outline-none"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-[11px] font-medium text-slate-400 mb-1">Full Name *</label>
                                    <div className="relative">
                                        <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-500">
                                            <User className="w-4 h-4" />
                                        </span>
                                        <input
                                            type="text"
                                            value={fullName}
                                            onChange={(e) => handleNameChange(e.target.value)}
                                            placeholder="e.g. Samuel Adebayo"
                                            required
                                            className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-3 py-2.5 text-xs text-slate-100 focus:outline-none"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-[11px] font-medium text-slate-400 mb-1">Gender *</label>
                                    <select
                                        value={gender}
                                        onChange={(e) => handleGenderChange(e.target.value)}
                                        className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-xs text-slate-100 focus:outline-none cursor-pointer"
                                    >
                                        <option value="Male">Male</option>
                                        <option value="Female">Female</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-[11px] font-medium text-slate-400 mb-1">Residential Address (Optional)</label>
                                    <div className="relative">
                                        <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-500">
                                            <MapPin className="w-4 h-4" />
                                        </span>
                                        <input
                                            type="text"
                                            value={homeAddress}
                                            onChange={(e) => handleAddressChange(e.target.value)}
                                            placeholder="e.g. 12 Ikeja Way, Lagos"
                                            className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-3 py-2.5 text-xs text-slate-100 focus:outline-none"
                                        />
                                    </div>
                                </div>

                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="w-full rounded-xl bg-amber-600 hover:bg-amber-500 py-3 text-xs font-semibold text-white shadow-lg shadow-amber-600/20 transition cursor-pointer"
                                >
                                    {submitting ? 'Checking in...' : 'Complete First-Time Check-In'}
                                </button>
                            </form>
                        )}
                    </div>
                )}
            </main>

            <GuestQrScanner
                isOpen={showScannerModal}
                onClose={() => setShowScannerModal(false)}
                onSuccess={(dateStr) => void handleScanSuccess(dateStr)}
            />

            <Footer />
        </div>
    );
}