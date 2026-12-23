import { Hono } from "hono";
import { createClient } from "@supabase/supabase-js";

type Bindings = {
  APP_NAME: string;
  SUPABASE_URL: string;
  SUPABASE_KEY: string;
  ASSETS: Fetcher;
};

const app = new Hono<{ Bindings: Bindings }>();

function getSupabase(env: Bindings) {
  return createClient(env.SUPABASE_URL, env.SUPABASE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

// Health check
app.get("/api/health", (c) => {
  return c.json({
    ok: true,
    app: c.env.APP_NAME,
    timestamp: new Date().toISOString(),
  });
});

// Contoh route ambil data dari Supabase (ganti "nama_tabel" sesuai tabel kamu)
app.get("/api/items", async (c) => {
  try {
    const supabase = getSupabase(c.env);
    const { data, error } = await supabase
      .from("nama_tabel")
      .select("*")
      .limit(20);

    if (error) {
      return c.json({ ok: false, error: error.message }, 500);
    }

    return c.json({ ok: true, data });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return c.json({ ok: false, error: message }, 500);
  }
});

// Fallback ke file statis di folder ./public
app.all("*", (c) => {
  return c.env.ASSETS.fetch(c.req.raw);
});

export default app;
