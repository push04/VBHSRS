/* Sign-in with the SAME Supabase accounts as the depot portal (public URL and anon key from ../depot/config.js; row-level security protects the data).
   The dashboard stays public. Signing in unlocks the live feed, which spends a small third-party quota, and later any internal records. */
const C = window.DEPOT_CONFIG || {};
const sb = C.SUPABASE_URL && C.SUPABASE_ANON_KEY && window.supabase ? window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY) : null;
export const auth = { available: !!sb, session: null, profile: null, listeners: [] };
const emit = () => auth.listeners.forEach(f => f(auth));
export const onAuth = f => { auth.listeners.push(f); };
export const token = () => (auth.session ? auth.session.access_token : null);
export const authHeaders = () => (token() ? { Authorization: 'Bearer ' + token() } : {});
export const canUseLive = () => !!(auth.session && auth.profile && auth.profile.approved);

async function load() {
  if (!sb) return;
  const { data } = await sb.auth.getSession(); auth.session = data.session; auth.profile = null;
  if (auth.session) {
    const r = await sb.from('profiles').select('full_name,role,approved').eq('id', auth.session.user.id).maybeSingle();
    auth.profile = r.data ? { ...r.data, email: auth.session.user.email } : { approved: false, role: 'staff', email: auth.session.user.email };
  }
  emit();
}
export async function signIn(email, pw) { if (!sb) throw new Error('Sign-in is not configured on this site.'); const { error } = await sb.auth.signInWithPassword({ email, password: pw }); if (error) throw error; await load(); }
export async function signOut() { if (sb) await sb.auth.signOut(); auth.session = null; auth.profile = null; emit(); }
export async function initAuth() { if (sb) { sb.auth.onAuthStateChange(() => { load().catch(() => {}); }); await load(); } else emit(); }
