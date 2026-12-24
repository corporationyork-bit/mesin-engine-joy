import { Hono } from "hono";
import { createClient } from "@supabase/supabase-js";

type Bindings = {
  APP_NAME: string;
  SUPABASE_URL: string;
  SUPABASE_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  ASSETS: Fetcher;
};

const app = new Hono<{ Bindings: Bindings }>();

function getSupabase(env: Bindings, useServiceRole = false) {
  const key = useServiceRole && env.SUPABASE_SERVICE_ROLE_KEY
    ? env.SUPABASE_SERVICE_ROLE_KEY
    : env.SUPABASE_KEY;

  return createClient(env.SUPABASE_URL, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

function getBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  return token.length > 0 ? token : null;
}

// Health check untuk otomatisasi 24/7
app.get("/api/health", (c) => {
  return c.json({
    ok: true,
    app: c.env.APP_NAME,
    timestamp: new Date().toISOString(),
  });
});

// Endpoint terproteksi untuk ringkasan operasional (memerlukan JWT user di tim)
app.get("/api/items", async (c) => {
  try {
    const jwt = getBearerToken(c.req.header("Authorization"));
    if (!jwt) {
      return c.json({ ok: false, error: "Unauthorized" }, 401);
    }

    const supabase = getSupabase(c.env, false);
    const { data: userData, error: authErr } = await supabase.auth.getUser(jwt);
    if (authErr || !userData?.user) {
      return c.json({ ok: false, error: "Invalid token" }, 401);
    }

    const { data: member, error: teamErr } = await supabase
      .from("team")
      .select("id, role")
      .eq("id", userData.user.id)
      .maybeSingle();

    if (teamErr || !member) {
      return c.json({ ok: false, error: "Forbidden" }, 403);
    }

    const { data, error } = await supabase
      .from("products")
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

// Fallback ke aset statis di ./public
app.all("*", (c) => {
  return c.env.ASSETS.fetch(c.req.raw);
});

async function runScheduledAutomation(env: Bindings, scheduledTime: number) {
  const bucketSlot = Math.floor(scheduledTime / (15 * 60 * 1000));
  const eventKey = `worker:heartbeat:${bucketSlot}`;

  try {
    const supabase = getSupabase(env, true);
    const [{ count: qcCount }, { count: escCount }] = await Promise.all([
      supabase
        .from("submissions")
        .select("*", { count: "exact", head: true })
        .in("status", ["SUBMITTED", "IN_QC"]),
      supabase
        .from("escalations")
        .select("*", { count: "exact", head: true })
        .eq("resolved", false),
    ]);

    await supabase
      .from("activity_logs")
      .upsert(
        {
          action: `Auto 24/7 heartbeat (${env.APP_NAME}): QC=${qcCount ?? 0}, Eskalasi=${escCount ?? 0}`,
          event_key: eventKey,
        },
        { onConflict: "event_key", ignoreDuplicates: true },
      );
  } catch (err) {
    console.error("Scheduled automation error:", err);
  }
}

export default {
  fetch: app.fetch,
  scheduled(controller: ScheduledController, env: Bindings, ctx: ExecutionContext) {
    ctx.waitUntil(runScheduledAutomation(env, controller.scheduledTime));
  },
};
