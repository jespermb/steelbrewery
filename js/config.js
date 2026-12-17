/*
 * Steel Brewery cloud settings.
 *
 * Leave these empty to run Steel Brewery fully offline (documents stay in this browser).
 * Fill them in to turn on sign-in (email code + Discord) and cloud sync.
 * See README.md → "Accounts and cloud sync" for the Supabase setup.
 *
 * The anon key is meant to be public: row-level security (supabase/migrations/)
 * keeps every user's documents private.
 */
window.SteelbinderConfig = {
  supabaseUrl: '', // e.g. 'https://abcdefghijkl.supabase.co'
  supabaseAnonKey: '', // Project Settings → API → anon public key
};
