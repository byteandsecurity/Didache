'use server';
import { sql } from '@/lib/db';

export interface MemberLookupProfile {
    id: string;
    first_name: string;
    last_name: string;
    phone_number?: string | null;
    role?: string | null;
}

export async function getMemberForCheckIn(memberId: string): Promise<MemberLookupProfile | null> {
    try {
        const rows = await sql`
      SELECT id, first_name, last_name, phone_number, role
      FROM profiles
      WHERE id = ${memberId}::uuid
        AND COALESCE(is_deleted, FALSE) = FALSE
      LIMIT 1
    `;
        return (rows[0] as MemberLookupProfile) || null;
    } catch (err) {
        console.error('Error fetching member profile:', err);
        return null;
    }
}

export async function checkSessionClosed(dateParam: string): Promise<{ isClosed: boolean; sessionId?: string }> {
    try {
        const rows = await sql`
      SELECT id, is_active
      FROM sessions
      WHERE session_date = ${dateParam}::date
      LIMIT 1
    `;
        if (rows.length === 0) return { isClosed: false };
        return {
            isClosed: rows[0].is_active === false,
            sessionId: rows[0].id as string,
        };
    } catch {
        // If no sessions table exists yet, treat session as open
        return { isClosed: false };
    }
}

export async function hasMemberCheckedIn(
    userId: string,
    dateParam: string,
    sessionId?: string
): Promise<boolean> {
    try {
        if (sessionId) {
            const bySession = await sql`
        SELECT id
        FROM attendance
        WHERE user_id = ${userId}::uuid
          AND session_id = ${sessionId}::uuid
        LIMIT 1
      `;
            if (bySession.length > 0) return true;
        }

        const byDate = await sql`
      SELECT id
      FROM attendance
      WHERE user_id = ${userId}::uuid
        AND session_date = ${dateParam}::date
      LIMIT 1
    `;
        return byDate.length > 0;
    } catch (err) {
        console.error('Error checking existing attendance:', err);
        return false;
    }
}

export async function ensureActiveSession(dateParam: string): Promise<{
    sessionId?: string;
    isClosed: boolean;
}> {
    try {
        const rows = await sql`
      INSERT INTO sessions (session_date, title, is_active)
      VALUES (${dateParam}::date, ${`Service Session (${dateParam})`}, TRUE)
      ON CONFLICT (session_date)
      DO UPDATE SET session_date = EXCLUDED.session_date
      RETURNING id, is_active
    `;
        if (rows.length === 0) return { isClosed: false };
        return {
            sessionId: rows[0].id as string,
            isClosed: rows[0].is_active === false,
        };
    } catch {
        // Fallback when sessions table isn't created yet
        return { isClosed: false };
    }
}

export async function logMemberAttendanceOnline(
    userId: string,
    dateParam: string,
    sessionId?: string
): Promise<{ success: boolean; alreadyCheckedIn: boolean; error?: string }> {
    try {
        const already = await hasMemberCheckedIn(userId, dateParam, sessionId);
        if (already) {
            return { success: true, alreadyCheckedIn: true };
        }

        if (sessionId) {
            await sql`
        INSERT INTO attendance (user_id, session_id, session_date)
        VALUES (${userId}::uuid, ${sessionId}::uuid, ${dateParam}::date)
        ON CONFLICT (user_id, session_date) DO NOTHING
      `;
        } else {
            await sql`
        INSERT INTO attendance (user_id, session_date)
        VALUES (${userId}::uuid, ${dateParam}::date)
        ON CONFLICT (user_id, session_date) DO NOTHING
      `;
        }

        return { success: true, alreadyCheckedIn: false };
    } catch (err) {
        console.error('Error logging member attendance:', err);
        return { success: false, alreadyCheckedIn: false, error: 'Failed to record attendance.' };
    }
}

export interface GuestProfileRecord {
    id: string;
    full_name: string;
    phone_number: string;
    gender?: string | null;
    home_address?: string | null;
    attendance_count: number;
    is_converted_to_member?: boolean;
}

export async function lookupGuestByPhone(phoneNumber: string): Promise<{
    success: boolean;
    guest?: GuestProfileRecord | null;
    alreadyCheckedInToday?: boolean;
    error?: string;
}> {
    try {
        const cleanPhone = phoneNumber.trim().replace(/[\s\-()]/g, '');
        const todayDateStr = new Date().toISOString().split('T')[0];

        const rows = await sql`
      SELECT id, full_name, phone_number, gender, home_address, attendance_count, is_converted_to_member
      FROM guest_profiles
      WHERE phone_number = ${cleanPhone}
      LIMIT 1
    `;

        if (rows.length === 0) {
            return { success: true, guest: null, alreadyCheckedInToday: false };
        }

        const guest = rows[0] as GuestProfileRecord;

        const existingAtt = await sql`
      SELECT id
      FROM guest_attendance
      WHERE guest_id = ${guest.id}::uuid
        AND session_date = ${todayDateStr}::date
      LIMIT 1
    `;

        return {
            success: true,
            guest,
            alreadyCheckedInToday: existingAtt.length > 0,
        };
    } catch (err) {
        console.error('Error looking up guest:', err);
        return { success: false, error: 'Could not verify visitor record. Please try again.' };
    }
}

export async function checkNewVisitorDuplicate(phoneNumber: string, sessionDate: string): Promise<{
    success: boolean;
    existingGuest?: GuestProfileRecord | null;
    alreadyCheckedInToday?: boolean;
    error?: string;
}> {
    try {
        const cleanPhone = phoneNumber.trim().replace(/[\s\-()]/g, '');

        const rows = await sql`
      SELECT id, full_name, phone_number, gender, home_address, attendance_count, is_converted_to_member
      FROM guest_profiles
      WHERE phone_number = ${cleanPhone}
      LIMIT 1
    `;

        if (rows.length === 0) {
            return { success: true, existingGuest: null, alreadyCheckedInToday: false };
        }

        const guest = rows[0] as GuestProfileRecord;

        const existingAtt = await sql`
      SELECT id
      FROM guest_attendance
      WHERE guest_id = ${guest.id}::uuid
        AND session_date = ${sessionDate}::date
      LIMIT 1
    `;

        return {
            success: true,
            existingGuest: guest,
            alreadyCheckedInToday: existingAtt.length > 0,
        };
    } catch (err) {
        console.error('Error checking duplicate visitor:', err);
        return { success: false, error: 'Could not verify visitor status. Please try again.' };
    }
}

export async function checkGuestAttendanceForDate(guestId: string, sessionDate: string): Promise<boolean> {
    try {
        const rows = await sql`
      SELECT id
      FROM guest_attendance
      WHERE guest_id = ${guestId}::uuid
        AND session_date = ${sessionDate}::date
      LIMIT 1
    `;
        return rows.length > 0;
    } catch (err) {
        console.error('Error checking guest attendance:', err);
        return false;
    }
}

export async function completeReturningGuestCheckIn(
    phoneNumber: string,
    sessionDate: string
): Promise<{
    success: boolean;
    guestName?: string;
    visitCount?: number;
    alreadyCheckedInToday?: boolean;
    error?: string;
}> {
    try {
        const cleanPhone = phoneNumber.trim().replace(/[\s\-()]/g, '');

        const rows = await sql`
      SELECT id, full_name, attendance_count
      FROM guest_profiles
      WHERE phone_number = ${cleanPhone}
      LIMIT 1
    `;

        if (rows.length === 0) {
            return { success: false, error: 'Visitor record not found online.' };
        }

        const guest = rows[0];

        const existingAtt = await sql`
      SELECT id
      FROM guest_attendance
      WHERE guest_id = ${guest.id}::uuid
        AND session_date = ${sessionDate}::date
      LIMIT 1
    `;

        if (existingAtt.length > 0) {
            return {
                success: true,
                guestName: guest.full_name as string,
                visitCount: (guest.attendance_count as number) || 1,
                alreadyCheckedInToday: true,
            };
        }

        const newCount = ((guest.attendance_count as number) || 0) + 1;

        await sql`
      UPDATE guest_profiles
      SET attendance_count = ${newCount},
          last_attended_at = NOW()
      WHERE id = ${guest.id}::uuid
    `;

        await sql`
      INSERT INTO guest_attendance (guest_id, guest_name, session_date)
      VALUES (${guest.id}::uuid, ${guest.full_name}, ${sessionDate}::date)
      ON CONFLICT (guest_id, session_date) DO NOTHING
    `;

        return {
            success: true,
            guestName: guest.full_name as string,
            visitCount: newCount,
            alreadyCheckedInToday: false,
        };
    } catch (err) {
        console.error('Error completing returning guest check-in:', err);
        return { success: false, error: 'Failed to record visitor attendance.' };
    }
}

export async function registerAndCheckInNewGuest(payload: {
    fullName: string;
    phoneNumber: string;
    gender: string;
    homeAddress?: string | null;
    sessionDate: string;
}): Promise<{
    success: boolean;
    guestName?: string;
    visitCount?: number;
    error?: string;
}> {
    try {
        const cleanPhone = payload.phoneNumber.trim().replace(/[\s\-()]/g, '');
        const cleanName = payload.fullName.trim();
        const cleanAddress = payload.homeAddress?.trim() || null;

        const inserted = await sql`
      INSERT INTO guest_profiles (
        full_name,
        phone_number,
        gender,
        home_address,
        attendance_count,
        first_attended_at,
        last_attended_at
      )
      VALUES (
        ${cleanName},
        ${cleanPhone},
        ${payload.gender},
        ${cleanAddress},
        1,
        NOW(),
        NOW()
      )
      RETURNING id, full_name, attendance_count
    `;

        if (inserted.length === 0) {
            return { success: false, error: 'Server error while creating visitor profile.' };
        }

        const newGuest = inserted[0];

        await sql`
      INSERT INTO guest_attendance (guest_id, guest_name, session_date)
      VALUES (${newGuest.id}::uuid, ${newGuest.full_name}, ${payload.sessionDate}::date)
      ON CONFLICT (guest_id, session_date) DO NOTHING
    `;

        return {
            success: true,
            guestName: newGuest.full_name as string,
            visitCount: 1,
        };
    } catch (err) {
        console.error('Error registering new guest:', err);
        return { success: false, error: 'Could not register visitor. Phone number may already exist.' };
    }
}

export interface MemberLoginProfile {
    id: string;
    first_name: string;
    last_name: string;
    phone_number: string;
    whatsapp_number?: string | null;
}

export async function findMemberByPhoneOrWhatsApp(
    phoneInput: string
): Promise<{ success: boolean; profile?: MemberLoginProfile | null; error?: string }> {
    try {
        const cleanPhone = phoneInput.trim().replace(/[\s\-()]/g, '');

        const rows = await sql`
      SELECT id, first_name, last_name, phone_number, whatsapp_number
      FROM profiles
      WHERE (phone_number = ${cleanPhone} OR whatsapp_number = ${cleanPhone})
        AND COALESCE(is_deleted, FALSE) = FALSE
      LIMIT 1
    `;

        if (rows.length === 0) {
            return { success: true, profile: null };
        }

        return { success: true, profile: rows[0] as MemberLoginProfile };
    } catch (err) {
        console.error('Error finding member by phone/WhatsApp:', err);
        return { success: false, error: 'Could not verify profile. Please try again.' };
    }
}

export async function loginAndLogMemberAttendance(
    userId: string,
    sessionDate: string
): Promise<{
    success: boolean;
    alreadyCheckedInToday: boolean;
    totalVisits: number;
    error?: string;
}> {
    try {
        const existing = await sql`
      SELECT id
      FROM attendance
      WHERE user_id = ${userId}::uuid
        AND session_date = ${sessionDate}::date
      LIMIT 1
    `;

        let alreadyCheckedInToday = false;

        if (existing.length > 0) {
            alreadyCheckedInToday = true;
        } else {
            await sql`
        INSERT INTO attendance (user_id, session_date, checked_in_at)
        VALUES (${userId}::uuid, ${sessionDate}::date, NOW())
        ON CONFLICT (user_id, session_date) DO NOTHING
      `;
        }

        const countRows = await sql`
      SELECT COUNT(*)::int AS total
      FROM attendance
      WHERE user_id = ${userId}::uuid
    `;

        const totalVisits = (countRows[0]?.total as number) || 1;

        return {
            success: true,
            alreadyCheckedInToday,
            totalVisits,
        };
    } catch (err) {
        console.error('Error logging member attendance on login:', err);
        return {
            success: false,
            alreadyCheckedInToday: false,
            totalVisits: 1,
            error: 'Failed to record attendance.',
        };
    }
}

export interface RegisterMemberInput {
    firstName: string;
    lastName: string;
    gender: string;
    maritalStatus: string;
    phoneNumber: string;
    whatsappNumber?: string | null;
    email?: string | null;
    dob?: string | null;
    occupationType: string;
    occupationDetail?: string | null;
    homeAddress?: string | null;
    sessionDate?: string | null;
}

export async function registerMemberProfile(input: RegisterMemberInput): Promise<{
    success: boolean;
    profileId?: string;
    totalVisits?: number;
    duplicateMessage?: string;
    error?: string;
}> {
    try {
        const cleanPhone = input.phoneNumber.trim().replace(/[\s\-()]/g, '');
        const cleanWhatsapp = input.whatsappNumber?.trim()
            ? input.whatsappNumber.trim().replace(/[\s\-()]/g, '')
            : cleanPhone;
        const cleanEmail = input.email && input.email.trim() !== '' ? input.email.trim().toLowerCase() : null;

        const existingRows = await sql`
      SELECT id, first_name, last_name, phone_number, whatsapp_number, email
      FROM profiles
      WHERE COALESCE(is_deleted, FALSE) = FALSE
        AND (
          phone_number = ${cleanPhone}
          OR whatsapp_number = ${cleanPhone}
          OR phone_number = ${cleanWhatsapp}
          OR whatsapp_number = ${cleanWhatsapp}
          OR (${cleanEmail}::text IS NOT NULL AND LOWER(email) = ${cleanEmail}::text)
        )
      LIMIT 1
    `;

        if (existingRows.length > 0) {
            const existing = existingRows[0];
            if (cleanEmail && existing.email && String(existing.email).toLowerCase() === cleanEmail) {
                return {
                    success: false,
                    duplicateMessage: `An account with email ${cleanEmail} already exists. Please sign in!`,
                };
            }
            return {
                success: false,
                duplicateMessage: `An account with this phone/WhatsApp number already exists for ${existing.first_name} ${existing.last_name}. Please sign in instead!`,
            };
        }

        const inserted = await sql`
      INSERT INTO profiles (
        first_name,
        last_name,
        gender,
        marital_status,
        phone_number,
        whatsapp_number,
        email,
        date_of_birth,
        occupation_type,
        occupation_detail,
        home_address
      )
      VALUES (
        ${input.firstName.trim()},
        ${input.lastName.trim()},
        ${input.gender},
        ${input.maritalStatus},
        ${cleanPhone},
        ${cleanWhatsapp},
        ${cleanEmail},
        ${input.dob || null},
        ${input.occupationType},
        ${input.occupationDetail?.trim() || null},
        ${input.homeAddress?.trim() || null}
      )
      RETURNING id
    `;

        if (inserted.length === 0) {
            return { success: false, error: 'Problem creating profile.' };
        }

        const newProfileId = inserted[0].id as string;
        let totalVisits = 0;

        if (input.sessionDate) {
            await sql`
        INSERT INTO attendance (user_id, session_date, checked_in_at)
        VALUES (${newProfileId}::uuid, ${input.sessionDate}::date, NOW())
        ON CONFLICT (user_id, session_date) DO NOTHING
      `;

            const countRows = await sql`
        SELECT COUNT(*)::int AS total
        FROM attendance
        WHERE user_id = ${newProfileId}::uuid
      `;
            totalVisits = (countRows[0]?.total as number) || 1;
        }

        return {
            success: true,
            profileId: newProfileId,
            totalVisits,
        };
    } catch (err) {
        console.error('Error registering member profile:', err);
        return { success: false, error: 'Could not complete registration.' };
    }
}

export interface MemberDashboardProfile {
    id: string;
    first_name: string;
    last_name: string;
    gender?: string | null;
    marital_status?: string | null;
    whatsapp_number?: string | null;
    phone_number?: string | null;
    email?: string | null;
    home_address?: string | null;
    occupation_type?: string | null;
    occupation_detail?: string | null;
    created_at?: string | null;
}

export interface MemberAttendanceItem {
    id: string;
    user_id: string;
    session_date: string;
    checked_in_at?: string;
}

export async function getMemberDashboardData(memberId: string): Promise<{
    success: boolean;
    profile: MemberDashboardProfile | null;
    attendance: MemberAttendanceItem[];
}> {
    try {
        const profileRows = await sql`
            SELECT
                id,
                first_name,
                last_name,
                gender,
                marital_status,
                whatsapp_number,
                phone_number,
                email,
                home_address,
                occupation_type,
                occupation_detail,
                created_at
            FROM profiles
            WHERE id = ${memberId}::uuid
        AND COALESCE(is_deleted, FALSE) = FALSE
      LIMIT 1
        `;

        if (profileRows.length === 0) {
            return { success: false, profile: null, attendance: [] };
        }

        const attendanceRows = await sql`
            SELECT id, user_id, session_date::text AS session_date, checked_in_at::text AS checked_in_at
            FROM attendance
            WHERE user_id = ${memberId}::uuid
            ORDER BY session_date DESC
        `;

        const attendance: MemberAttendanceItem[] = (attendanceRows || []).map((row) => ({
            id: String(row.id),
            user_id: String(row.user_id),
            session_date: String(row.session_date),
            checked_in_at: row.checked_in_at ? String(row.checked_in_at) : undefined,
        }));

        return {
            success: true,
            profile: profileRows[0] as MemberDashboardProfile,
            attendance,
        };
    } catch (err) {
        console.error('Error loading member dashboard data:', err);
        return { success: false, profile: null, attendance: [] };
    }
}

export interface UpdateMemberProfileInput {
    memberId: string;
    firstName: string;
    lastName: string;
    gender: string;
    maritalStatus: string;
    whatsappNumber: string;
    phoneNumber: string;
    email: string | null;
    homeAddress: string;
    occupationType: string;
    occupationDetail: string;
}

export async function updateMemberDashboardProfile(
    input: UpdateMemberProfileInput
): Promise<{ success: boolean; error?: string }> {
    try {
        await sql`
      UPDATE profiles
      SET
        first_name = ${input.firstName},
        last_name = ${input.lastName},
        gender = ${input.gender},
        marital_status = ${input.maritalStatus},
        whatsapp_number = ${input.whatsappNumber},
        phone_number = ${input.phoneNumber},
        email = ${input.email},
        home_address = ${input.homeAddress},
        occupation_type = ${input.occupationType},
        occupation_detail = ${input.occupationDetail}
      WHERE id = ${input.memberId}::uuid
        AND COALESCE(is_deleted, FALSE) = FALSE
    `;

        return { success: true };
    } catch (err) {
        console.error('Error updating member profile:', err);
        return { success: false, error: 'Failed to update profile in database.' };
    }
}

export interface OfflineAttendancePayload {
    user_id: string;
    session_date: string;
    checked_in_at: string;
}

export interface OfflineGuestAttendancePayload {
    guest_id: string;
    guest_name?: string;
    session_date: string;
    checked_in_at: string;
}

export interface PendingCheckInPayload {
    user_id: string;
    session_date?: string;
    checked_in_at: string;
}

export async function syncOfflineAttendanceBatch(
    records: OfflineAttendancePayload[]
): Promise<{ success: boolean; error?: string }> {
    try {
        if (!records.length) return { success: true };

        for (const item of records) {
            const sessionDate = (item.session_date || item.checked_in_at || '').slice(0, 10);
            if (!item.user_id || !sessionDate) continue;

            await sql`
                INSERT INTO attendance (user_id, session_date, checked_in_at)
                VALUES (
                    ${item.user_id}::uuid,
                    ${sessionDate}::date,
                    ${item.checked_in_at}::timestamptz
                )
                ON CONFLICT (user_id, session_date) DO NOTHING
            `;
        }

        return { success: true };
    } catch (err) {
        console.error('Error syncing offline member attendance to Neon:', err);
        return { success: false, error: 'Failed to sync offline member attendance.' };
    }
}

export async function syncOfflineGuestAttendanceBatch(
    records: OfflineGuestAttendancePayload[]
): Promise<{ success: boolean; error?: string }> {
    try {
        if (!records.length) return { success: true };

        for (const item of records) {
            const sessionDate = (item.session_date || item.checked_in_at || '').slice(0, 10);
            if (!item.guest_id || !sessionDate) continue;

            let guestName = item.guest_name?.trim();
            if (!guestName) {
                const rows = await sql`
                    SELECT full_name
                    FROM guest_profiles
                    WHERE id = ${item.guest_id}::uuid
                    LIMIT 1
                `;
                guestName = rows[0]?.full_name || 'Guest';
            }

            await sql`
                INSERT INTO guest_attendance (guest_id, guest_name, session_date, checked_in_at)
                VALUES (
                           ${item.guest_id}::uuid,
                           ${guestName},
                           ${sessionDate}::date,
                           ${item.checked_in_at}::timestamptz
                       )
                    ON CONFLICT (guest_id, session_date) DO NOTHING
            `;
        }

        return { success: true };
    } catch (err) {
        console.error('Error syncing offline guest attendance to Neon:', err);
        return { success: false, error: 'Failed to sync offline guest attendance.' };
    }
}

export async function syncPendingCheckInQueue(
    records: PendingCheckInPayload[]
): Promise<{ success: boolean; error?: string }> {
    try {
        if (!records.length) return { success: true };

        for (const item of records) {
            const sessionDate = (item.session_date || item.checked_in_at || '').slice(0, 10);
            if (!item.user_id || !sessionDate) continue;

            await sql`
                INSERT INTO attendance (user_id, session_date, checked_in_at)
                VALUES (
                           ${item.user_id}::uuid,
                           ${sessionDate}::date,
                           ${item.checked_in_at}::timestamptz
                       )
                    ON CONFLICT (user_id, session_date) DO NOTHING
            `;
        }

        return { success: true };
    } catch (err) {
        console.error('Error syncing pending check-in queue to Neon:', err);
        return { success: false, error: 'Failed to sync pending check-ins.' };
    }
}