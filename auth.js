// ═══════════════════════════════════════════════════════════
//  auth.js  —  Authentication helpers
//  ► Edit this file for auth logic changes only
//  Requires: config.js
// ═══════════════════════════════════════════════════════════
const Auth = {

    async getSession() {
        const { data: { session } } = await db.auth.getSession();
        return session;
    },

    async getProfile(userId) {
        // maybeSingle: a missing profile row (e.g. first login before the
        // profile sync has run) must not crash the dashboard.
        const { data, error } = await db.from('profiles').select('*').eq('id', userId).maybeSingle();
        if (error) { console.warn('getProfile:', error.message); return null; }
        return data;
    },

    // Syncs full_name from Supabase auth user_metadata → profiles table on every login
    // This ensures admin dashboard always sees the latest display name
    async syncProfile(session) {
        const metaName = session.user?.user_metadata?.full_name;
        const patch = { id: session.user.id, email: session.user.email };
        if (metaName) patch.full_name = metaName;
        const { error } = await db.from('profiles').upsert(patch, { onConflict: 'id' });
        if (error) console.warn('syncProfile:', error.message);
    },

    // Use for regular user pages (form, dashboard)
    async requireAuth(redirectTo = 'index.html') {
        const session = await this.getSession();
        if (!session) { window.location.href = redirectTo; return null; }
        await this.syncProfile(session);
        return session;
    },

    // Use for admin-only pages
    async requireAdmin() {
        const { data: { session } } = await db.auth.getSession();
        if (!session) { window.location.href = 'index.html'; return null; }
        await this.syncProfile(session);
        const { data: profile, error } = await db.from('profiles')
            .select('*').eq('id', session.user.id).maybeSingle();
        if (error || profile?.role !== 'admin') {
            window.location.href = 'dashboard.html';
            return null;
        }
        return { session, profile };
    },

    async logout() {
        await db.auth.signOut();
        window.location.href = 'index.html';
    }
};