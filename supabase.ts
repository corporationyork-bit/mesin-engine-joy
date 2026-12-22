import { createClient } from '@supabase/supabase-js';

/**
 * Placeholder — DIISI DI TAHAP 2 (fokus Supabase).
 * Sekarang hanya menyiapkan client agar repo sudah "siap".
 */
export function getSupabase(env: { SUPABASE_URL: string; SUPABASE_ANON_KEY: string }) {
  return createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    auth: { persistSession: false },
  });
}