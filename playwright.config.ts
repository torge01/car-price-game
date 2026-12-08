import { execSync } from "node:child_process";
import { defineConfig } from "@playwright/test";
import { assertLocalSupabase } from "./tests/helpers/localGuard";

const PORT = 3100;

/** Local Supabase URL + service-role key: from env, else from `supabase status` (never committed). */
function supabaseEnv(): Record<string, string> {
  let url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  let key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    const out = execSync("npx supabase status -o env", { stdio: ["ignore", "pipe", "ignore"] }).toString();
    const get = (name: string) => out.match(new RegExp(`^${name}="?(.*?)"?$`, "m"))?.[1];
    url = url ?? get("API_URL");
    key = key ?? get("SERVICE_ROLE_KEY");
  }
  if (!url || !key) throw new Error("Local Supabase is not running (`npx supabase start`) and no env vars are set.");
  assertLocalSupabase(url);
  return { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key };
}

// Needs the local Supabase seeded with a live day for today: `npx supabase db reset`.
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  use: { baseURL: `http://localhost:${PORT}` },
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: supabaseEnv(),
  },
});
