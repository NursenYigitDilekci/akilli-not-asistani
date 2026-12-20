/**
 * Hesap silme Edge Function giriş noktası (Deno; BL-09, ADR-020).
 * SUPABASE_URL, SUPABASE_ANON_KEY ve SUPABASE_SERVICE_ROLE_KEY Supabase tarafından otomatik sağlanır.
 * Service role anahtarı yalnız bu sunucu ortamında kullanılır; hiçbir zaman istemciye gitmez.
 */
import { createSupabaseUserLookup } from '../_shared/auth.ts';
import { createAdminUserDeleter, createDeleteAccountHandler } from './handler.ts';

function requireEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) {
    throw new Error(`Eksik ortam değişkeni: ${name}`);
  }
  return value;
}

const supabaseUrl = requireEnv('SUPABASE_URL');

Deno.serve(
  createDeleteAccountHandler({
    getUser: createSupabaseUserLookup({ supabaseUrl, anonKey: requireEnv('SUPABASE_ANON_KEY') }),
    deleteUser: createAdminUserDeleter({
      supabaseUrl,
      serviceRoleKey: requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
    }),
    log: (event) => console.log(JSON.stringify(event)),
  }),
);
