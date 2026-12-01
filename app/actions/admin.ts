'use server';

import bcrypt from 'bcryptjs';
import { sql } from '@/lib/db';
import { getAdminSession } from '@/app/actions/adminAuth';
import type {
    AdminProfile,
    MemberProfile,
    GuestProfile,
    SessionRecord,
    AttendanceRecord,
} from '@/types/admin';

export interface AdminDashboardPayload {
    authorized: boolean;
    adminProfile: AdminProfile | null;
    members: MemberProfile[];
    guests: GuestProfile[];
    adminList: AdminProfile[];
    sessions: SessionRecord[];
    attendance: AttendanceRecord[];
}

export async function getAdminDashboardData(
    fallbackEmail?: string | null
): Promise<AdminDashboardPayload> {
    try {
        const cookieSession = await getAdminSession();
        const targetEmail = (cookieSession?.email || fallbackEmail || '').trim().toLowerCase();

        if (!targetEmail) {
            return {
                authorized: false,
                adminProfile: null,
                members: [],
                guests: [],
                adminList: [],
                sessions: [],
                attendance: [],
            };
        }

        const adminRows = await sql`
      SELECT id, email, first_name, last_name, phone_number, role, created_at
      FROM admin_profiles
      WHERE LOWER(email) = ${targetEmail}
      LIMIT 1
    `;

        if (adminRows.length === 0) {
            return {
                authorized: false,
                adminProfile: null,
                members: [],
                guests: [],
                adminList: [],
                sessions: [],
                attendance: [],
            };
        }

        const currentAdmin = adminRows[0] as AdminProfile;
        if (currentAdmin.role !== 'admin' && currentAdmin.role !== 'super_admin') {
            return {
                authorized: false,
                adminProfile: null,
                members: [],
                guests: [],
                adminList: [],
                sessions: [],
                attendance: [],
            };
        }

        const [memberData, guestData, staffData, attendanceData] = await Promise.all([
            sql`
        SELECT *
        FROM profiles
        WHERE COALESCE(is_deleted, FALSE) = FALSE
        ORDER BY first_name ASC
      `,
            sql`
        SELECT *
        FROM guest_profiles
        ORDER BY created_at DESC
      `,
            sql`
        SELECT id, email, first_name, last_name, phone_number, role, created_at
        FROM admin_profiles
        ORDER BY role DESC
      `,
            sql`
        SELECT *
        FROM attendance
      `,
        ]);

        let sessionData: SessionRecord[] = [];
        try {
            const rows = await sql`
        SELECT *
        FROM sessions
        ORDER BY session_date DESC
      `;
            sessionData = (rows as SessionRecord[]) || [];
        } catch {
            sessionData = [];
        }

        return {
            authorized: true,
            adminProfile: currentAdmin,
            members: (memberData as MemberProfile[]) || [],
            guests: (guestData as GuestProfile[]) || [],
            adminList: (staffData as AdminProfile[]) || [],
            sessions: sessionData,
            attendance: (attendanceData as AttendanceRecord[]) || [],
        };
    } catch (err) {
        console.error('Error loading admin dashboard data:', err);
        return {
            authorized: false,
            adminProfile: null,
            members: [],
            guests: [],
            adminList: [],
            sessions: [],
            attendance: [],
        };
    }
}

export interface ExecutiveAnalyticsPayload {
    members: MemberProfile[];
    attendance: AttendanceRecord[];
    guestAttendance: Array<{
        id: string;
        guest_id: string;
        guest_name: string;
        session_date: string;
        checked_in_at?: string;
    }>;
    guestProfiles: GuestProfile[];
}

export async function getExecutiveAnalyticsData(): Promise<ExecutiveAnalyticsPayload> {
    try {
        const [mRows, aRows, gaRows, gpRows] = await Promise.all([
            sql`
        SELECT *
        FROM profiles
        WHERE COALESCE(is_deleted, FALSE) = FALSE
      `,
            sql`
        SELECT *
        FROM attendance
      `,
            sql`
        SELECT *
        FROM guest_attendance
      `,
            sql`
        SELECT *
        FROM guest_profiles
      `,
        ]);

        return {
            members: (mRows as MemberProfile[]) || [],
            attendance: (aRows as AttendanceRecord[]) || [],
            guestAttendance:
                (gaRows as Array<{
                    id: string;
                    guest_id: string;
                    guest_name: string;
                    session_date: string;
                    checked_in_at?: string;
                }>) || [],
            guestProfiles: (gpRows as GuestProfile[]) || [],
        };
    } catch (err) {
        console.error('Error fetching executive analytics data:', err);
        return {
            members: [],
            attendance: [],
            guestAttendance: [],
            guestProfiles: [],
        };
    }
}

export interface CreateStaffInput {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    role: 'admin' | 'super_admin';
}

export async function createAdminStaff(
    input: CreateStaffInput
): Promise<{ success: boolean; error?: string }> {
    try {
        const cleanEmail = input.email.trim().toLowerCase();
        const existing = await sql`
      SELECT id FROM admin_profiles WHERE LOWER(email) = ${cleanEmail} LIMIT 1
    `;
        if (existing.length > 0) {
            return { success: false, error: `An administrator with the email "${input.email}" is already registered!` };
        }

        const passwordHash = await bcrypt.hash(input.password, 10);

        await sql`
      INSERT INTO admin_profiles (
        first_name,
        last_name,
        email,
        password_hash,
        role
      )
      VALUES (
        ${input.firstName.trim()},
        ${input.lastName.trim()},
        ${cleanEmail},
        ${passwordHash},
        ${input.role}
      )
    `;

        return { success: true };
    } catch (err) {
        console.error('Error creating admin staff:', err);
        return { success: false, error: 'Failed to create administrator account.' };
    }
}

export interface UpdateStaffInput {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    role?: 'admin' | 'super_admin';
}

export async function updateAdminStaff(
    input: UpdateStaffInput
): Promise<{ success: boolean; error?: string }> {
    try {
        const cleanEmail = input.email.trim().toLowerCase();

        if (input.role) {
            await sql`
        UPDATE admin_profiles
        SET
          first_name = ${input.firstName.trim()},
          last_name = ${input.lastName.trim()},
          email = ${cleanEmail},
          role = ${input.role}
        WHERE id = ${input.id}::uuid
      `;
        } else {
            await sql`
        UPDATE admin_profiles
        SET
          first_name = ${input.firstName.trim()},
          last_name = ${input.lastName.trim()},
          email = ${cleanEmail}
        WHERE id = ${input.id}::uuid
      `;
        }

        return { success: true };
    } catch (err) {
        console.error('Error updating admin staff:', err);
        return { success: false, error: 'Failed to update administrator profile.' };
    }
}

export async function deleteAdminStaff(
    id: string
): Promise<{ success: boolean; error?: string }> {
    try {
        await sql`
      DELETE FROM admin_profiles
      WHERE id = ${id}::uuid
    `;
        return { success: true };
    } catch (err) {
        console.error('Error deleting admin staff:', err);
        return { success: false, error: 'Failed to remove administrator.' };
    }
}

export interface UpdateMemberProfileInput {
    id: string;
    firstName: string;
    lastName: string;
    email?: string | null;
    phoneNumber: string;
    whatsappNumber: string;
    homeAddress: string;
    gender: string;
    maritalStatus: string;
    dob?: string;
    occupationType?: string;
    occupationDetail?: string;
}

export async function updateMemberProfile(
    input: UpdateMemberProfileInput
): Promise<{ success: boolean; error?: string }> {
    try {
        await sql`
      UPDATE profiles
      SET
        first_name = ${input.firstName.trim()},
        last_name = ${input.lastName.trim()},
        email = ${input.email ? input.email.trim() : null},
        phone_number = ${input.phoneNumber.trim()},
        whatsapp_number = ${input.whatsappNumber.trim()},
        home_address = ${input.homeAddress.trim()},
        gender = ${input.gender},
        marital_status = ${input.maritalStatus},
        dob = ${input.dob ? input.dob : null},
        occupation_type = ${input.occupationType ?? null},
        occupation_detail = ${input.occupationDetail ?? null}
      WHERE id = ${input.id}::uuid
    `;
        return { success: true };
    } catch (err) {
        console.error('Error updating member profile:', err);
        return { success: false, error: 'Failed to update member profile.' };
    }
}

export async function softDeleteMember(
    memberId: string
): Promise<{ success: boolean; error?: string }> {
    try {
        await sql`
      UPDATE profiles
      SET is_deleted = TRUE, deleted_at = NOW()
      WHERE id = ${memberId}::uuid
    `;
        return { success: true };
    } catch (err) {
        console.error('Error moving member to trash:', err);
        return { success: false, error: 'Failed to move member to trash.' };
    }
}

export async function restoreMemberProfile(
    memberId: string
): Promise<{ success: boolean; error?: string }> {
    try {
        await sql`
      UPDATE profiles
      SET is_deleted = FALSE, deleted_at = NULL
      WHERE id = ${memberId}::uuid
    `;
        return { success: true };
    } catch (err) {
        console.error('Error restoring member profile:', err);
        return { success: false, error: 'Failed to restore member profile.' };
    }
}

export async function adminManualMemberCheckIn(
    memberId: string,
    sessionDate: string
): Promise<{ success: boolean; alreadyCheckedIn?: boolean; error?: string }> {
    try {
        const existing = await sql`
      SELECT id FROM attendance
      WHERE user_id = ${memberId}::uuid
        AND session_date = ${sessionDate}::date
      LIMIT 1
    `;
        if (existing.length > 0) {
            return { success: false, alreadyCheckedIn: true, error: 'Member is already checked in for this date.' };
        }

        await sql`
      INSERT INTO attendance (user_id, session_date, checked_in_at)
      VALUES (${memberId}::uuid, ${sessionDate}::date, NOW())
    `;

        return { success: true };
    } catch (err) {
        console.error('Error in admin manual check-in:', err);
        return { success: false, error: 'Failed to record manual check-in.' };
    }
}

export interface GuestAttendanceLogItem {
    session_date: string;
    checked_in_at: string;
}

export async function getGuestVisitHistory(
    guestId: string
): Promise<GuestAttendanceLogItem[]> {
    try {
        const rows = await sql`
      SELECT session_date::text AS session_date, checked_in_at::text AS checked_in_at
      FROM guest_attendance
      WHERE guest_id = ${guestId}::uuid
      ORDER BY session_date DESC
    `;
        return rows.map((r) => ({
            session_date: String(r.session_date ?? ''),
            checked_in_at: String(r.checked_in_at ?? ''),
        }));
    } catch (err) {
        console.error('Error fetching guest visit history:', err);
        return [];
    }
}

export interface UpgradeGuestInput {
    guestId: string;
    fullName: string;
    phoneNumber: string | null;
    gender: string;
}

export async function upgradeGuestToMember(
    input: UpgradeGuestInput
): Promise<{ success: boolean; error?: string }> {
    try {
        const nameParts = input.fullName.trim().split(/\s+/);
        const firstName = nameParts[0] || input.fullName.trim();
        const lastName = nameParts.slice(1).join(' ') || 'Member';

        await sql`
      INSERT INTO profiles (
        first_name,
        last_name,
        phone_number,
        gender,
        role
      )
      VALUES (
        ${firstName},
        ${lastName},
        ${input.phoneNumber ?? ''},
        ${input.gender || 'Male'},
        'member'
      )
    `;

        await sql`
      UPDATE guest_profiles
      SET is_converted_to_member = TRUE
      WHERE id = ${input.guestId}::uuid
    `;

        return { success: true };
    } catch (err) {
        console.error('Error upgrading guest to member:', err);
        return { success: false, error: 'Failed to upgrade guest to member.' };
    }
}

export async function demoteGuestFromMember(
    guestId: string
): Promise<{ success: boolean; error?: string }> {
    try {
        await sql`
      UPDATE guest_profiles
      SET is_converted_to_member = FALSE
      WHERE id = ${guestId}::uuid
    `;
        return { success: true };
    } catch (err) {
        console.error('Error demoting guest:', err);
        return { success: false, error: 'Failed to move guest back to active roster.' };
    }
}

export interface UpdateGuestProfileInput {
    id: string;
    fullName: string;
    phoneNumber: string;
    gender: string;
    firstAttendedAt?: string;
}

export async function updateGuestProfile(
    input: UpdateGuestProfileInput
): Promise<{ success: boolean; error?: string }> {
    try {
        if (input.firstAttendedAt) {
            const isoDate = new Date(input.firstAttendedAt).toISOString();
            await sql`
        UPDATE guest_profiles
        SET
          full_name = ${input.fullName.trim()},
          phone_number = ${input.phoneNumber.trim()},
          gender = ${input.gender},
          first_attended_at = ${isoDate}::timestamptz
        WHERE id = ${input.id}::uuid
      `;
        } else {
            await sql`
        UPDATE guest_profiles
        SET
          full_name = ${input.fullName.trim()},
          phone_number = ${input.phoneNumber.trim()},
          gender = ${input.gender}
        WHERE id = ${input.id}::uuid
      `;
        }
        return { success: true };
    } catch (err) {
        console.error('Error updating guest profile:', err);
        return { success: false, error: 'Failed to update guest record.' };
    }
}

export async function adminManualGuestCheckIn(
    guestId: string,
    sessionDate: string,
    currentCount: number
): Promise<{ success: boolean; alreadySignedIn?: boolean; error?: string }> {
    try {
        const existing = await sql`
      SELECT id FROM guest_attendance
      WHERE guest_id = ${guestId}::uuid
        AND session_date = ${sessionDate}::date
      LIMIT 1
    `;
        if (existing.length > 0) {
            return {
                success: false,
                alreadySignedIn: true,
                error: `Guest is already signed in for ${sessionDate}.`,
            };
        }

        await sql`
      INSERT INTO guest_attendance (guest_id, session_date, checked_in_at)
      VALUES (${guestId}::uuid, ${sessionDate}::date, NOW())
    `;

        const nextCount = (currentCount || 0) + 1;
        await sql`
      UPDATE guest_profiles
      SET attendance_count = ${nextCount}, last_attended_at = NOW()
      WHERE id = ${guestId}::uuid
    `;

        return { success: true };
    } catch (err) {
        console.error('Error signing in guest:', err);
        return { success: false, error: 'Failed to sign in guest.' };
    }
}

export async function deleteGuestProfiles(
    ids: string[]
): Promise<{ success: boolean; error?: string }> {
    try {
        if (!ids.length) return { success: true };
        await sql`
      DELETE FROM guest_profiles
      WHERE id = ANY(${ids}::uuid[])
    `;
        return { success: true };
    } catch (err) {
        console.error('Error deleting guest profiles:', err);
        return { success: false, error: 'Failed to delete guest records.' };
    }
}

export interface CreateManualMemberInput {
    firstName: string;
    lastName: string;
    email?: string | null;
    phoneNumber: string;
    gender: 'Male' | 'Female';
    dob?: string | null;
    maritalStatus?: string;
    occupationType?: string | null;
    occupationDetail?: string | null;
    homeAddress?: string | null;
}

export async function createManualMember(
    input: CreateManualMemberInput
): Promise<{ success: boolean; error?: string }> {
    try {
        await sql`
      INSERT INTO profiles (
        first_name,
        last_name,
        email,
        phone_number,
        gender,
        dob,
        marital_status,
        occupation_type,
        occupation_detail,
        home_address,
        role
      )
      VALUES (
        ${input.firstName.trim()},
        ${input.lastName.trim()},
        ${input.email ? input.email.trim() : null},
        ${input.phoneNumber.trim()},
        ${input.gender},
        ${input.dob ? input.dob : null},
        ${input.maritalStatus || 'Single'},
        ${input.occupationType ? input.occupationType.trim() : null},
        ${input.occupationDetail ? input.occupationDetail.trim() : null},
        ${input.homeAddress ? input.homeAddress.trim() : null},
        'member'
      )
    `;
        return { success: true };
    } catch (err) {
        console.error('Error creating manual member:', err);
        return { success: false, error: 'Failed to create member record.' };
    }
}

export interface CreateManualGuestInput {
    fullName: string;
    phoneNumber: string;
    gender: 'Male' | 'Female';
    homeAddress?: string | null;
}

export async function createManualGuest(
    input: CreateManualGuestInput
): Promise<{ success: boolean; error?: string }> {
    try {
        await sql`
      INSERT INTO guest_profiles (
        full_name,
        phone_number,
        gender,
        home_address,
        attendance_count
      )
      VALUES (
        ${input.fullName.trim()},
        ${input.phoneNumber.trim()},
        ${input.gender},
        ${input.homeAddress ? input.homeAddress.trim() : null},
        0
      )
    `;
        return { success: true };
    } catch (err) {
        console.error('Error creating manual guest:', err);
        return { success: false, error: 'Failed to create guest record.' };
    }
}