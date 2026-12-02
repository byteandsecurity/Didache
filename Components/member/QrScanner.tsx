'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Camera, X, CheckCircle2 } from 'lucide-react';
import {
    hasMemberCheckedIn,
    checkSessionClosed,
    logMemberAttendanceOnline,
} from '@/app/actions/attendance';
import { verifyUserLocation } from '@/lib/geofence';
import { recordAttendance } from '@/lib/offlineSync';
import { useDevTestConfig } from '@/lib/testControls';

interface QrScannerProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    bypassGeofence?: boolean;
    anyDayMode?: boolean;
}

function isSundayDateStr(dateStr: string): boolean {
    const [y, m, d] = dateStr.split('-').map(Number);
    if (!y || !m || !d) return false;
    return new Date(y, m - 1, d).getDay() === 0;
}

export default function QrScanner({
                                      isOpen,
                                      onClose,
                                      onSuccess,
                                      bypassGeofence: propBypassGeofence,
                                      anyDayMode: propAnyDayMode,
                                  }: QrScannerProps) {
    const { config } = useDevTestConfig();
    const bypassGeofence = propBypassGeofence ?? config.bypassGeofence;
    const anyDayMode = propAnyDayMode ?? config.anyDayMode;

    const [scannerStatus, setScannerStatus] = useState<string | null>(null);
    const [isSuccessState, setIsSuccessState] = useState<boolean>(false);
    const [successMessage, setSuccessMessage] = useState<string>('');

    const videoRef = useRef<HTMLVideoElement | null>(null);
    const mediaStreamRef = useRef<MediaStream | null>(null);
    const scanIntervalRef = useRef<NodeJS.Timeout | null>(null);
    const processingScanRef = useRef<boolean>(false);

    const stopCamera = useCallback(() => {
        if (scanIntervalRef.current) {
            clearInterval(scanIntervalRef.current);
            scanIntervalRef.current = null;
        }
        if (mediaStreamRef.current) {
            mediaStreamRef.current.getTracks().forEach((track: MediaStreamTrack) => track.stop());
            mediaStreamRef.current = null;
        }
    }, []);

    const processScannedDate = useCallback(async (rawValue: string) => {
        if (processingScanRef.current) return;
        processingScanRef.current = true;

        const memberId = localStorage.getItem('didache_member_id');

        if (!memberId) {
            setSuccessMessage('Error: No active member session found. Please log in again.');
            setIsSuccessState(true);
            processingScanRef.current = false;
            return;
        }

        let scannedDateStr: string | null = null;
        let expiryTimestamp: number | null = null;

        try {
            const urlObj = new URL(rawValue);
            scannedDateStr = urlObj.searchParams.get('date');
            const expiresParam = urlObj.searchParams.get('expires');
            if (expiresParam) expiryTimestamp = parseInt(expiresParam, 10);
        } catch {
            try {
                const parsedJson = JSON.parse(rawValue);
                scannedDateStr = parsedJson.date || null;
                if (parsedJson.expires) expiryTimestamp = parseInt(parsedJson.expires, 10);
            } catch {
                if (rawValue.match(/^\d{4}-\d{2}-\d{2}$/)) {
                    scannedDateStr = rawValue;
                }
            }
        }

        if (!scannedDateStr) {
            setSuccessMessage('Error: Invalid QR code format.');
            setIsSuccessState(true);
            processingScanRef.current = false;
            return;
        }

        if (!anyDayMode && !isSundayDateStr(scannedDateStr)) {
            setSuccessMessage('Sunday-Only Preview: This QR code date is not a Sunday.');
            setIsSuccessState(true);
            processingScanRef.current = false;
            return;
        }

        const isExpired = Boolean(expiryTimestamp && !isNaN(expiryTimestamp) && Date.now() > expiryTimestamp);

        try {
            if (navigator.onLine) {
                const sessionInfo = await checkSessionClosed(scannedDateStr);

                const alreadyChecked = await hasMemberCheckedIn(
                    memberId,
                    scannedDateStr,
                    sessionInfo.sessionId
                );

                if (alreadyChecked) {
                    setSuccessMessage(
                        isExpired
                            ? "ℹ️ This QR code has expired—but good news, you're already checked in for today's service!"
                            : 'ℹ️ You have already checked in for this session!'
                    );
                    setIsSuccessState(true);
                    processingScanRef.current = false;
                    return;
                }

                if (isExpired) {
                    setSuccessMessage(
                        '⏳ This QR code has expired. Please ask the teacher to generate a new QR code so you can check in.'
                    );
                    setIsSuccessState(true);
                    processingScanRef.current = false;
                    return;
                }

                if (!bypassGeofence) {
                    setScannerStatus('Verifying location...');
                    const geoCheck = await verifyUserLocation();
                    if (!geoCheck.allowed) {
                        setSuccessMessage(`❌ ${geoCheck.message || 'You are outside the check-in radius.'}`);
                        setIsSuccessState(true);
                        processingScanRef.current = false;
                        return;
                    }
                }

                setScannerStatus(`QR Code detected for ${scannedDateStr}! Recording attendance...`);

                const logResult = await logMemberAttendanceOnline(
                    memberId,
                    scannedDateStr,
                    sessionInfo.sessionId
                );

                if (logResult.success) {
                    setSuccessMessage(
                        logResult.alreadyCheckedIn
                            ? 'ℹ️ You have already checked in for this session!'
                            : 'Attendance successfully recorded! God bless you!'
                    );
                    setIsSuccessState(true);
                    setTimeout(() => {
                        onClose();
                        onSuccess();
                        processingScanRef.current = false;
                    }, 1200);
                    return;
                }
            }

            const result = await recordAttendance(memberId, undefined, scannedDateStr);
            if (result.success) {
                setSuccessMessage(
                    result.offline
                        ? '💾 Saved offline. Will sync when online!'
                        : 'Attendance successfully recorded! God bless you!'
                );
                setIsSuccessState(true);
                setTimeout(() => {
                    onClose();
                    onSuccess();
                    processingScanRef.current = false;
                }, 1200);
                return;
            }

            setSuccessMessage('Error recording attendance.');
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Failed to record attendance.';
            setSuccessMessage(`Error: ${msg}`);
        }

        setIsSuccessState(true);
        processingScanRef.current = false;
    }, [anyDayMode, bypassGeofence, onClose, onSuccess]);

    const startCamera = useCallback(async () => {
        setScannerStatus('Starting camera...');
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { exact: 'environment' } }
            }).catch(() => {
                return navigator.mediaDevices.getUserMedia({ video: true });
            });

            mediaStreamRef.current = stream;

            if (videoRef.current) {
                videoRef.current.srcObject = stream;
                videoRef.current.setAttribute('playsInline', 'true');
                await videoRef.current.play();
            }

            setScannerStatus(
                anyDayMode
                    ? 'Camera active! Point at QR code (any-day mode).'
                    : 'Camera active! Point at Sunday QR code.'
            );

            if ('BarcodeDetector' in window) {
                // @ts-expect-error - BarcodeDetector is supported in modern mobile Chrome/Android browsers
                const barcodeDetector = new BarcodeDetector({ formats: ['qr_code'] });

                scanIntervalRef.current = setInterval(() => {
                    void (async () => {
                        if (!videoRef.current || videoRef.current.readyState !== videoRef.current.HAVE_ENOUGH_DATA) return;
                        try {
                            const barcodes = await barcodeDetector.detect(videoRef.current);
                            if (barcodes.length > 0) {
                                const rawValue = barcodes[0].rawValue;
                                if (rawValue) {
                                    stopCamera();
                                    await processScannedDate(rawValue);
                                }
                            }
                        } catch {
                            // Suppress frame processing noise
                        }
                    })();
                }, 500);
            } else {
                setScannerStatus('Live camera scanning active.');
            }
        } catch (err) {
            console.error('Camera error:', err);
            setScannerStatus('Camera access blocked or unavailable on this device.');
        }
    }, [anyDayMode, stopCamera, processScannedDate]);

    useEffect(() => {
        if (isOpen) {
            setIsSuccessState(false);
            processingScanRef.current = false;
            void startCamera();
        } else {
            stopCamera();
        }
        return () => {
            stopCamera();
        };
    }, [isOpen, startCamera, stopCamera]);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
            <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900 p-6 shadow-2xl space-y-4 text-center">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <Camera className="w-4 h-4 text-emerald-400" />{' '}
                        {anyDayMode ? 'QR Scanner (Any-Day Test)' : 'Sunday QR Scanner'}
                    </h3>
                    <button
                        type="button"
                        onClick={onClose}
                        className="text-slate-400 hover:text-white transition cursor-pointer"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {isSuccessState ? (
                    <div className="py-8 space-y-3 flex flex-col items-center justify-center animate-in fade-in zoom-in duration-200">
                        <CheckCircle2 className="w-14 h-14 text-emerald-400 animate-bounce" />
                        <p className="text-sm font-bold text-white px-4">{successMessage}</p>
                    </div>
                ) : (
                    <>
                        <div className="relative aspect-square w-full rounded-2xl bg-black overflow-hidden border border-slate-800 flex items-center justify-center">
                            <video ref={videoRef} className="absolute inset-0 h-full w-full object-cover" />
                            <div className="absolute inset-0 border-2 border-emerald-500/40 rounded-2xl m-8 pointer-events-none animate-pulse flex items-center justify-center">
                                <div className="w-32 h-32 border border-dashed border-emerald-400/60 rounded-xl" />
                            </div>
                        </div>

                        <p className="text-xs text-slate-300 font-medium">{scannerStatus}</p>
                    </>
                )}
            </div>
        </div>
    );
}