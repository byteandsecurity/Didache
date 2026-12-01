'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
    findMemberByPhoneOrWhatsApp,
    loginAndLogMemberAttendance,
    type MemberLoginProfile,
} from '@/app/actions/attendance';
import { Phone, ArrowRight, ArrowLeft, Sparkles, CheckCircle2, WifiOff } from 'lucide-react';
import { DidacheGeometricIcon } from '@/Components/DidacheIcon';
import LoadingSpinner from '@/Components/LoadingSpinner';
import Footer from '@/Components/Footer';
import { recordAttendance, syncOfflineQueue } from '@/lib/offlineSync';

const normalizePhoneNumber = (phone: string): string => {
    return phone.trim().replace(/[\s\-()]/g, '');
};

const toDateKey = (raw?: string | null): string => {
    if (!raw) return new Date().toISOString().slice(0, 10);
    return raw.slice(0, 10);
};

function MemberLoginForm() {
    const router = useRouter();
    const searchParams = useSearchParams();

    const rawDateParam = searchParams.get('date');

    const [phoneNumber, setPhoneNumber] = useState('');
    const [loading, setLoading] = useState(false);
    const [navigating, setNavigating] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [isOfflineMode, setIsOfflineMode] = useState<boolean>(
        typeof navigator !== 'undefined' ? !navigator.onLine : false
    );

    const [isCheckedIn, setIsCheckedIn] = useState(false);
    const [isDirectLoginSuccess, setIsDirectLoginSuccess] = useState(false);
    const [alreadyCheckedInToday, setAlreadyCheckedInToday] = useState(false);
    const [memberProfile, setMemberProfile] = useState<MemberLoginProfile | null>(null);
    const [totalVisits, setTotalVisits] = useState(1);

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
        if (rawDateParam && typeof window !== 'undefined') {
            localStorage.setItem('didache_qr_date', toDateKey(rawDateParam));
        }
    }, [rawDateParam]);

    const handlePhoneLogin = async (e: React.SyntheticEvent) => {
        e.preventDefault();
        setLoading(true);
        setErrorMsg(null);

        try {
            const cleanPhone = normalizePhoneNumber(phoneNumber);
            if (!cleanPhone) {
                setErrorMsg('Please enter your phone or WhatsApp number.');
                setLoading(false);
                return;
            }

            const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
            let profile: MemberLoginProfile | null = null;

            if (isOnline) {
                const lookup = await findMemberByPhoneOrWhatsApp(cleanPhone);

                if (!lookup.success) {
                    setErrorMsg(lookup.error || 'Could not verify profile. Please try again.');
                    setLoading(false);
                    return;
                }

                if (!lookup.profile) {
                    setErrorMsg(
                        'No profile found with this phone or WhatsApp number. Click "Register" below to create your account.'
                    );
                    setLoading(false);
                    return;
                }

                profile = lookup.profile;
            } else {
                const cachedId = typeof window !== 'undefined' ? localStorage.getItem('didache_member_id') : null;
                const cachedName = typeof window !== 'undefined' ? localStorage.getItem('didache_member_name') : null;
                const cachedPhone = typeof window !== 'undefined' ? localStorage.getItem('didache_member_phone') : null;

                if (cachedId && (!cachedPhone || normalizePhoneNumber(cachedPhone) === cleanPhone)) {
                    const nameParts = (cachedName || 'Member').trim().split(/\s+/);
                    profile = {
                        id: cachedId,
                        first_name: nameParts[0] || 'Member',
                        last_name: nameParts.slice(1).join(' ') || '',
                        phone_number: cleanPhone,
                    };
                } else {
                    setErrorMsg(
                        'You are offline and no matching cached profile was found on this device. Please connect to the internet or register.'
                    );
                    setLoading(false);
                    return;
                }
            }

            if (!profile) {
                setErrorMsg('Unable to verify profile. Please check your number and try again.');
                setLoading(false);
                return;
            }

            if (typeof window !== 'undefined') {
                localStorage.setItem('didache_member_id', profile.id);
                localStorage.setItem(
                    'didache_member_name',
                    `${profile.first_name} ${profile.last_name}`.trim()
                );
                localStorage.setItem('didache_member_phone', cleanPhone);
            }

            setPhoneNumber('');

            const storedDate = typeof window !== 'undefined' ? localStorage.getItem('didache_qr_date') : null;
            const activeScanDate = rawDateParam || storedDate;

            if (activeScanDate) {
                const normalizedDate = toDateKey(activeScanDate);

                if (isOnline) {
                    const attResult = await loginAndLogMemberAttendance(profile.id, normalizedDate);

                    if (!attResult.success) {
                        await recordAttendance(profile.id, undefined, normalizedDate);
                        setMemberProfile(profile);
                        setTotalVisits(1);
                        setAlreadyCheckedInToday(false);
                        setIsCheckedIn(true);
                        setLoading(false);
                        return;
                    }

                    setMemberProfile(profile);
                    setTotalVisits(attResult.totalVisits);
                    setAlreadyCheckedInToday(attResult.alreadyCheckedInToday);
                    setIsCheckedIn(true);
                    setLoading(false);
                    return;
                }

                await recordAttendance(profile.id, undefined, normalizedDate);
                setMemberProfile(profile);
                setTotalVisits(1);
                setAlreadyCheckedInToday(false);
                setIsCheckedIn(true);
                setLoading(false);
                return;
            }

            setMemberProfile(profile);
            setIsDirectLoginSuccess(true);
            setLoading(false);
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Login failed.';
            setErrorMsg(message);
            setLoading(false);
        }
    };

    const goToDashboard = () => {
        setNavigating(true);
        setIsCheckedIn(false);
        setIsDirectLoginSuccess(false);
        router.push('/member/dashboard');
    };

    if (navigating) {
        return <LoadingSpinner text="Opening your dashboard..." icon={DidacheGeometricIcon} />;
    }

    if (isCheckedIn && memberProfile) {
        return (
            <div className="rounded-3xl border border-emerald-500/30 bg-slate-900/80 p-6 sm:p-8 text-center space-y-4 shadow-2xl backdrop-blur-xl animate-in fade-in zoom-in duration-300 max-w-md mx-auto">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                    <CheckCircle2 className="h-6 w-6" />
                </div>

                <div className="space-y-1">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 uppercase tracking-wider">
                        <Sparkles className="w-3 h-3" />
                        {isOfflineMode
                            ? 'Saved Offline (Will Sync)'
                            : alreadyCheckedInToday
                                ? 'Already Checked In Today'
                                : 'Attendance Logged'}
                    </span>
                    <h2 className="text-xl font-bold text-white">Welcome back, {memberProfile.first_name}!</h2>
                    <p className="text-xs text-slate-300 leading-relaxed">
                        {isOfflineMode
                            ? 'Your attendance has been saved securely on your device and will sync automatically when online.'
                            : alreadyCheckedInToday
                                ? 'You have already checked into Sunday School for today’s session. God bless you!'
                                : 'You are successfully checked in for today’s Sunday School service. God bless you!'}
                    </p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400 flex items-center justify-between">
                    <span>Total Sunday Visits:</span>
                    <span className="font-extrabold text-emerald-400 text-sm">{totalVisits} Sunday(s)</span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                        type="button"
                        onClick={goToDashboard}
                        className="rounded-xl bg-emerald-600 hover:bg-emerald-500 py-2.5 text-xs font-semibold text-white shadow transition cursor-pointer"
                    >
                        Dashboard
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setIsCheckedIn(false);
                            router.push('/');
                        }}
                        className="rounded-xl bg-slate-800 hover:bg-slate-700 py-2.5 text-xs font-semibold text-slate-200 transition cursor-pointer"
                    >
                        Home
                    </button>
                </div>
            </div>
        );
    }

    if (isDirectLoginSuccess && memberProfile) {
        return (
            <div className="rounded-3xl border border-emerald-500/30 bg-slate-900/80 p-6 sm:p-8 text-center space-y-4 shadow-2xl backdrop-blur-xl animate-in fade-in zoom-in duration-300 max-w-md mx-auto">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                    <CheckCircle2 className="h-6 w-6" />
                </div>

                <div className="space-y-1">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 uppercase tracking-wider">
                        <Sparkles className="w-3 h-3" />
                        Login Successful
                    </span>
                    <h2 className="text-xl font-bold text-white">Welcome back, {memberProfile.first_name}!</h2>
                    <p className="text-xs text-slate-300 leading-relaxed">
                        You have accessed your member profile. To log your attendance, visit your dashboard and scan the hall QR code.
                    </p>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                        type="button"
                        onClick={goToDashboard}
                        className="rounded-xl bg-emerald-600 hover:bg-emerald-500 py-2.5 text-xs font-semibold text-white shadow transition cursor-pointer"
                    >
                        Dashboard
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setIsDirectLoginSuccess(false);
                            router.push('/');
                        }}
                        className="rounded-xl bg-slate-800 hover:bg-slate-700 py-2.5 text-xs font-semibold text-slate-200 transition cursor-pointer"
                    >
                        Home
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="relative rounded-3xl border border-slate-800 bg-slate-900/70 p-6 sm:p-8 shadow-2xl backdrop-blur-xl space-y-4">
            {isOfflineMode && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-300 flex items-center gap-2 font-medium">
                    <WifiOff className="w-4 h-4 shrink-0" />
                    <span>Offline Mode: Using cached login credentials and queueing check-ins.</span>
                </div>
            )}

            {errorMsg && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-400 flex items-center justify-between">
                    <span>{errorMsg}</span>
                    <button
                        type="button"
                        onClick={() => setErrorMsg(null)}
                        className="text-red-300 hover:text-white cursor-pointer"
                    >
                        ✕
                    </button>
                </div>
            )}

            <form onSubmit={(e) => void handlePhoneLogin(e)} className="space-y-4">
                <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Phone or WhatsApp Number
                    </label>
                    <div className="relative">
                        <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                        <input
                            type="tel"
                            required
                            value={phoneNumber}
                            onChange={(e) => setPhoneNumber(e.target.value)}
                            placeholder="08012345678"
                            className="w-full rounded-xl border border-slate-800 bg-slate-950/50 py-3.5 pl-10 pr-4 text-sm text-slate-100 focus:outline-none transition"
                        />
                    </div>
                </div>

                <button
                    type="submit"
                    disabled={loading}
                    className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3.5 text-sm font-semibold text-white shadow-lg shadow-emerald-600/25 hover:bg-emerald-500 active:scale-[0.98] disabled:opacity-50 transition-all cursor-pointer"
                >
                    {loading ? (
                        <span>Verifying Account...</span>
                    ) : (
                        <>
                            <span>Access Profile</span>
                            <ArrowRight className="w-4 h-4" />
                        </>
                    )}
                </button>

                <div className="pt-2 text-center">
                    <Link
                        href={rawDateParam ? `/auth/member/register?date=${encodeURIComponent(toDateKey(rawDateParam))}` : '/auth/member/register'}
                        className="text-xs text-emerald-400 hover:underline"
                    >
                        Don&apos;t have a profile yet? Register here
                    </Link>
                </div>
            </form>
        </div>
    );
}

export default function MemberLoginPage() {
    const router = useRouter();

    const handleBack = () => {
        if (typeof window !== 'undefined') {
            localStorage.removeItem('didache_qr_date');
        }
        router.push('/');
    };

    return (
        <div className="min-h-screen flex flex-col justify-between p-4 sm:p-6 lg:p-12 max-w-md mx-auto">
            <div>
                <button
                    type="button"
                    onClick={handleBack}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-emerald-400 mb-6 transition cursor-pointer"
                >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Go Back to Home</span>
                </button>

                <div className="space-y-6">
                    <div className="text-center space-y-2">
                        <div className="inline-flex items-center justify-center h-12 w-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 shadow-xl mb-1 backdrop-blur-md">
                            <DidacheGeometricIcon className="w-9 h-9" />
                        </div>
                        <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                            Member Check-In
                        </h1>
                        <p className="text-xs font-medium text-slate-400">
                            Milk & Honey • Sunday School Portal
                        </p>
                    </div>

                    <Suspense fallback={<LoadingSpinner text="Preparing member login..." icon={DidacheGeometricIcon} />}>
                        <MemberLoginForm />
                    </Suspense>
                </div>
            </div>

            <Footer />
        </div>
    );
}