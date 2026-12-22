import { createServerClient } from '@supabase/ssr'
import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { sharedCache } from '@/lib/shared-cache'
import { supabaseFetch } from '@/lib/supabase-fetch'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

export async function createClient() {
  const cookieStore = await cookies()

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Missing Supabase environment variables')
  }

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    global: { fetch: supabaseFetch },
    db: { retry: false },
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          )
        } catch {
          // The `setAll` method was called from a Server Component.
          // This can be ignored if you have middleware refreshing
          // user sessions.
        }
      },
    },
  })
}

export function createServiceClient() {
  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error('Missing Supabase service role environment variables')
  }

  return createSupabaseClient(supabaseUrl, supabaseServiceRoleKey, {
    global: { fetch: supabaseFetch },
    db: { retry: false },
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  })
}

// Anonymous client without cookies, for public reads in places that must not
// depend on the request (sitemap, cached pages). RLS sees the "anon" role.
export function createPublicClient() {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Missing Supabase environment variables')
  }

  return createSupabaseClient(supabaseUrl, supabaseAnonKey, {
    global: { fetch: supabaseFetch },
    db: { retry: false },
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

/**
 * A read whose result RLS decides. Every guest sees the same rows, so guests
 * (most visits, all crawlers) share one result per key for a minute; someone
 * signed in always reads through their own session. `load` must throw on a
 * query error, or the failure is what gets shared.
 */
export async function readAsVisitor<T>(key: string, load: (db: SupabaseClient) => Promise<T>): Promise<T> {
  const signedIn = (await cookies()).getAll().some((c) => c.name.startsWith('sb-') && c.name.includes('-auth-token'))
  if (signedIn) return load(await createClient())
  return sharedCache(`guest:${key}`, 60_000, () => load(createPublicClient()))
}
