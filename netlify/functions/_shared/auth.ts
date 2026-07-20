import type { HandlerEvent } from '@netlify/functions'
import { createClient } from '@supabase/supabase-js'
import { FunctionError } from './functionError'

const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL

const supabasePublishableKey =
  process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!supabaseUrl || !supabasePublishableKey) {
  throw new Error('SUPABASE_URLまたはSUPABASE_PUBLISHABLE_KEYが設定されていません。')
}

const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
})

export const requireUserId = async (event: HandlerEvent): Promise<string> => {
  const authorization = event.headers.authorization ?? event.headers.Authorization

  if (!authorization) {
    throw new FunctionError('UNAUTHORIZED')
  }

  const [scheme, accessToken, extraValue] = authorization.trim().split(/\s+/)

  if (scheme?.toLowerCase() !== 'bearer' || !accessToken || extraValue) {
    throw new FunctionError('UNAUTHORIZED')
  }

  const { data, error } = await supabase.auth.getUser(accessToken)

  if (error || !data.user) {
    throw new FunctionError('UNAUTHORIZED')
  }

  return data.user.id
}
