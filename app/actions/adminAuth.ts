'use server';

import { sql } from '@/lib/db';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';

export async function loginAdmin(email: string, password: string) {
    try {
        const cleanEmail = email.trim().toLowerCase();

        const rows = await sql`
      SELECT id, email, password_hash, first_name, last_name, phone_number, role
      FROM admin_profiles
      WHERE LOWER(email) = ${cleanEmail}
      LIMIT 1
    `;

        if (rows.length === 0) {
            return { success: false, error: 'Invalid email or password.' };
        }

        const admin = rows[0];

        if (!admin.password_hash) {
            return { success: false, error: 'Account password not configured. Contact Super Admin.' };
        }

        const isMatch = await bcrypt.compare(password, admin.password_hash);

        if (!isMatch) {
            return { success: false, error: 'Invalid email or password.' };
        }

        // Set an HTTP-only session cookie so /admin routes know the user is authenticated
        const sessionPayload = JSON.stringify({
            id: admin.id,
            email: admin.email,
            first_name: admin.first_name,
            last_name: admin.last_name,
            role: admin.role,
        });

        const cookieStore = await cookies();
        cookieStore.set('didache_admin_session', sessionPayload, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            path: '/',
            maxAge: 60 * 60 * 24 * 7, // 7 days
        });

        return {
            success: true,
            admin: {
                id: admin.id,
                email: admin.email,
                first_name: admin.first_name,
                last_name: admin.last_name,
                role: admin.role,
            },
        };
    } catch (error) {
        console.error('Admin login error:', error);
        return { success: false, error: 'Database connection error during login.' };
    }
}

export async function logoutAdmin() {
    const cookieStore = await cookies();
    cookieStore.delete('didache_admin_session');
    return { success: true };
}

export async function getAdminSession() {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get('didache_admin_session');
    if (!sessionCookie?.value) return null;

    try {
        return JSON.parse(sessionCookie.value);
    } catch {
        return null;
    }
}