import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !anonKey) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Copy .env.example to .env.local and fill them in.')
}

const baseUrl = url.replace(/\/+$/, '')
let hasSession = false

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input
  return input instanceof URL ? input.href : input.url
}

// When a token refresh fails on a flaky network, supabase-js keeps the session but sends the anon key,
// so a signed-in user's request runs as `anon` and fails with "permission denied". Refuse it instead.
const guardedFetch: typeof fetch = (input, init) => {
  const href = requestUrl(input)
  if (hasSession && href.startsWith(baseUrl) && !href.startsWith(`${baseUrl}/auth/v1`)) {
    const authorization = new Headers(init?.headers).get('Authorization')
    if (!authorization || authorization === `Bearer ${anonKey}`) {
      const body = {
        code: 'SESSION_UNAVAILABLE',
        message: "We couldn't confirm you're signed in. Check your connection and try again in a moment.",
      }
      return Promise.resolve(new Response(JSON.stringify(body), { status: 401, headers: { 'Content-Type': 'application/json' } }))
    }
  }
  return fetch(input, init)
}

export const supabase = createClient<Database>(url, anonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
  global: { fetch: guardedFetch },
})

supabase.auth.onAuthStateChange((_event, session) => {
  hasSession = Boolean(session)
})
