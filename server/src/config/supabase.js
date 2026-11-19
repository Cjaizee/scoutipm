import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_KEY

const isValidSupabaseUrl =
  typeof url === 'string' &&
  url.startsWith('https://') &&
  !url.includes('[PROJECT-REF]')

export const supabase =
  isValidSupabaseUrl && key
    ? createClient(url, key)
    : null