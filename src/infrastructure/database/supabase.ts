import { createAdminClient } from "@supabase/server/core";
import { env } from "@/config/env.js";
import { Database } from "@/database.types.js";

// Server-only admin client. Never sign in users on this shared client.
export const supabase = createAdminClient<Database>({
  env: {
    url: env.SUPABASE_URL,
    secretKeys: { default: env.SUPABASE_SECRET_KEY },
  },
});
