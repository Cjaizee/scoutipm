import { createClient } from '@supabase/supabase-js'

// Uses the SERVICE ROLE key — bypasses RLS for server-side storage operations.
// ⚠️  Never expose SUPABASE_SERVICE_KEY to the client/frontend.
export const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
)
