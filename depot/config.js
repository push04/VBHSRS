/* Supabase connection.  Fill in the two values from:
   Supabase dashboard > Project Settings > API
   - URL            e.g. https://abcdefghijkl.supabase.co
   - anon public key (safe to ship in the browser; row-level security in schema.sql protects the data)
   NEVER put the "service_role" key here.

   Leave both empty to run in DEMO MODE (synthetic data, stored only in this browser). */
window.DEPOT_CONFIG = {
  SUPABASE_URL: 'https://fzzvobcxtxkfjymrbytf.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_F0rxQv0JjsubJ3732hBfNA_laiZ74zZ',
  ORG: 'Rajendra Nagar Coaching Complex, Patna',
  DIV: 'Danapur Division, East Central Railways',
  // Free Open-Meteo weather (no key). Rajendra Nagar Terminal, Patna.
  LAT: 25.5941, LON: 85.1376
};
