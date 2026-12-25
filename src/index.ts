import { Hono } from "hono";
import { createClient } from "@supabase/supabase-js";
import {
  createProductCoverSvg,
  createProductPdf,
  generateDailyProducts,
  productSlug,
} from "./services/product-generator";

type Bindings = {
  APP_NAME: string;
  SUPABASE_URL: string;
  SUPABASE_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  GEMINI_API_KEY?: string;
  ASSETS: Fetcher;
};

const HEARTBEAT_CRON = "*/15 * * * *";
const PRODUCTION_CRON = "0 2 * * *";
const PRODUCTION_BUCKET = "production-drafts";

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

async function runDailyProduction(env: Bindings, scheduledTime: number) {
  if (!env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY secret is not configured.");
  }
  if (!env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY secret is not configured.");
  }

  const supabase = getSupabase(env, true);
  const runDate = new Date(scheduledTime).toISOString().slice(0, 10);
  const { error: claimError } = await supabase
    .from("production_runs")
    .insert({ run_date: runDate, status: "running" });

  if (claimError?.code === "23505") {
    console.log(`Daily production already started for ${runDate}.`);
    return;
  }
  if (claimError) throw claimError;

  let generatedCount = 0;
  try {
    const { data: founder, error: founderError } = await supabase
      .from("team")
      .select("id")
      .eq("role", "founder")
      .limit(1)
      .maybeSingle();
    if (founderError) throw founderError;
    if (!founder?.id) throw new Error("No founder account found in the team table.");

    const products = await generateDailyProducts(env.GEMINI_API_KEY, runDate);
    for (const [index, product] of products.entries()) {
      const prefix = `${runDate}/${index + 1}-${productSlug(product.title)}`;
      const pdfPath = `${prefix}.pdf`;
      const coverPath = `${prefix}.svg`;
      const uploadedPaths: string[] = [];

      try {
        const pdfBytes = createProductPdf(product);
        const pdfBlob = new Blob([pdfBytes.buffer.slice(
          pdfBytes.byteOffset,
          pdfBytes.byteOffset + pdfBytes.byteLength,
        ) as ArrayBuffer], { type: "application/pdf" });
        const { error: pdfError } = await supabase.storage
          .from(PRODUCTION_BUCKET)
          .upload(pdfPath, pdfBlob, { contentType: "application/pdf", upsert: false });
        if (pdfError) throw pdfError;
        uploadedPaths.push(pdfPath);

        const coverSvg = createProductCoverSvg(product);
        const { error: coverError } = await supabase.storage
          .from(PRODUCTION_BUCKET)
          .upload(coverPath, new Blob([coverSvg], { type: "image/svg+xml" }), {
            contentType: "image/svg+xml",
            upsert: false,
          });
        if (coverError) throw coverError;
        uploadedPaths.push(coverPath);

        const { error: submissionError } = await supabase.from("submissions").insert({
          creator_id: founder.id,
          title: product.title,
          description: product.description,
          product_type: product.product_type,
          pdf_url: `${PRODUCTION_BUCKET}/${pdfPath}`,
          cover_url: `${PRODUCTION_BUCKET}/${coverPath}`,
          status: "SUBMITTED",
          qc_score: null,
          qc_data: {
            source: "gemini-daily-production",
            generated_at: new Date(scheduledTime).toISOString(),
            releaseReady: false,
            sections: product.sections.length,
          },
        });
        if (submissionError) throw submissionError;
        generatedCount += 1;
      } catch (error) {
        if (uploadedPaths.length) {
          const { error: cleanupError } = await supabase.storage
            .from(PRODUCTION_BUCKET)
            .remove(uploadedPaths);
          if (cleanupError) console.error("Production file cleanup failed:", cleanupError);
        }
        throw error;
      }
    }

    const { error: updateError } = await supabase
      .from("production_runs")
      .update({
        status: "completed",
        generated_count: generatedCount,
        completed_at: new Date().toISOString(),
      })
      .eq("run_date", runDate);
    if (updateError) throw updateError;

    const { error: logError } = await supabase.from("activity_logs").upsert(
      {
        action: `Produksi Gemini selesai: ${generatedCount} draft menunggu QC (${runDate})`,
        event_key: `worker:production:${runDate}`,
      },
      { onConflict: "event_key" },
    );
    if (logError) console.error("Production success log failed:", logError);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown production error";
    console.error("Daily production failed:", error);
    const { error: updateError } = await supabase
      .from("production_runs")
      .update({
        status: "failed",
        generated_count: generatedCount,
        error: message.slice(0, 1000),
        completed_at: new Date().toISOString(),
      })
      .eq("run_date", runDate);
    if (updateError) console.error("Could not mark production run failed:", updateError);

    const { error: logError } = await supabase.from("activity_logs").upsert(
      {
        action: `Produksi Gemini gagal setelah ${generatedCount}/3 draft (${runDate}): ${message.slice(0, 300)}`,
        event_key: `worker:production:${runDate}`,
      },
      { onConflict: "event_key" },
    );
    if (logError) console.error("Production failure log failed:", logError);
  }
}

export default {
  fetch: app.fetch,
  scheduled(controller: ScheduledController, env: Bindings, ctx: ExecutionContext) {
    if (controller.cron === HEARTBEAT_CRON) {
      ctx.waitUntil(runScheduledAutomation(env, controller.scheduledTime));
    }
    if (controller.cron === PRODUCTION_CRON) {
      ctx.waitUntil(runDailyProduction(env, controller.scheduledTime));
    }
  },
};
