import { createClient } from "@supabase/supabase-js";

export interface Env {
  ASSETS: Fetcher;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  FOUNDER_API_KEY?: string;
  WEBHOOK_SECRET?: string;
}

const fmtTime = (iso: string): string => {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "baru saja";
  if (m < 60) return `${m} menit lalu`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} jam lalu`;
  return `${Math.floor(h / 24)} hari lalu`;
};

const isFounder = (request: Request, env: Env): boolean => {
  const role = request.headers.get("x-user-role")?.toLowerCase();
  if (role !== "founder") return false;
  if (!env.FOUNDER_API_KEY) return false;
  return request.headers.get("x-founder-key") === env.FOUNDER_API_KEY;
};

const getSupabase = (env: Env, useServiceRole = false) => {
  const key =
    useServiceRole && env.SUPABASE_SERVICE_ROLE_KEY
      ? env.SUPABASE_SERVICE_ROLE_KEY
      : env.SUPABASE_ANON_KEY;
  return createClient(env.SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
};

const computeDiscountedPrice = (marketPrice: number, discountPct = 2): number => {
  const clamped = Math.min(3, Math.max(1, discountPct));
  return Math.round(marketPrice * (1 - clamped / 100));
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // --- Health check ---
    if (url.pathname === "/api/health") {
      return Response.json({
        ok: true,
        service: "joy-karya-mandiri",
        supabaseConfigured: Boolean(env.SUPABASE_URL && env.SUPABASE_ANON_KEY),
        founderLockConfigured: Boolean(env.FOUNDER_API_KEY),
      });
    }

    // --- Dashboard API ---
    if (url.pathname === "/api/dashboard") {
      if (request.method !== "GET") {
        return Response.json({ error: "Method not allowed" }, { status: 405 });
      }
      if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
        return Response.json({ error: "Supabase env missing" }, { status: 500 });
      }

      const supabase = getSupabase(env, Boolean(env.SUPABASE_SERVICE_ROLE_KEY));

      const [p, tv, ta, es, ql] = await Promise.all([
        supabase.from("products").select("*").order("created_at", { ascending: false }),
        supabase
          .from("transactions")
          .select("amount, direction, status")
          .eq("status", "verified"),
        supabase
          .from("transactions")
          .select("*, products(name)")
          .order("created_at", { ascending: false })
          .limit(20),
        supabase
          .from("escalations")
          .select("*")
          .eq("resolved", false)
          .order("created_at", { ascending: false }),
        supabase
          .from("qc_logs")
          .select("*, products(name)")
          .order("created_at", { ascending: false })
          .limit(15),
      ]);

      if (p.error || tv.error || ta.error || es.error || ql.error) {
        return Response.json(
          {
            error: "DB read failed",
            details: [p.error, tv.error, ta.error, es.error, ql.error],
          },
          { status: 500 }
        );
      }

      const saldo = (tv.data || []).reduce((sum: number, t: any) => {
        const amt = Number(t.amount) || 0;
        return t.direction === "out" ? sum - amt : sum + amt;
      }, 0);

      const produkLive = (p.data || []).filter((x: any) => x.status === "live").length;
      const qcTerkini = (p.data || [])
        .filter((x: any) => x.qc_score != null)
        .map((x: any) => ({
          name: x.name,
          score: x.qc_score,
          status: x.qc_status,
        }));

      const keuangan = (ta.data || []).map((t: any) => ({
        id: t.id,
        product: t.products?.name || "Unknown",
        amount: Number(t.amount),
        direction: t.direction || "in",
        requires_founder_approval: Boolean(t.requires_founder_approval),
        method: t.method,
        status: t.status,
        time: fmtTime(t.created_at),
      }));

      return Response.json({
        saldo,
        produkLive,
        butuhKeputusan: (es.data || []).length,
        eskalasi: es.data || [],
        qc: qcTerkini,
        qcLogs: ql.data || [],
        keuangan,
        products: p.data || [],
      });
    }

    // --- Pricing otomatis (1-3% di bawah pasar) ---
    if (url.pathname === "/api/pricing/calc" && request.method === "POST") {
      let body: { market_price?: number; discount_pct?: number };
      try {
        body = await request.json();
      } catch {
        return Response.json({ error: "Invalid JSON body" }, { status: 400 });
      }
      const marketPrice = Number(body.market_price);
      if (!marketPrice || marketPrice <= 0) {
        return Response.json({ error: "market_price must be > 0" }, { status: 400 });
      }
      const discountPct = Number(body.discount_pct ?? 2);
      return Response.json({
        market_price: marketPrice,
        discount_pct: Math.min(3, Math.max(1, discountPct)),
        target_price: computeDiscountedPrice(marketPrice, discountPct),
      });
    }

    // --- Webhook pemasukan / payout (Gumroad, Lynk.id, manual Founder) ---
    if (url.pathname === "/api/webhooks/finance" && request.method === "POST") {
      if (env.WEBHOOK_SECRET) {
        const sig = request.headers.get("x-webhook-secret");
        if (sig !== env.WEBHOOK_SECRET) {
          return Response.json({ error: "Unauthorized webhook" }, { status: 401 });
        }
      }

      let payload: any;
      try {
        payload = await request.json();
      } catch {
        return Response.json({ error: "Invalid JSON body" }, { status: 400 });
      }

      const amount = Number(payload.amount);
      if (!amount || amount <= 0) {
        return Response.json({ error: "Invalid amount" }, { status: 400 });
      }

      const supabase = getSupabase(env, true);
      const row = {
        product_id: payload.product_id || null,
        amount,
        direction: "in",
        method: payload.method || "webhook",
        status: payload.verified ? "verified" : "pending",
        external_ref: payload.external_ref || null,
      };

      const { data, error } = await supabase
        .from("transactions")
        .upsert(row, { onConflict: "external_ref" })
        .select()
        .single();

      if (error) {
        return Response.json({ error: error.message }, { status: 500 });
      }
      return Response.json({ ok: true, transaction: data });
    }

    // --- Pengajuan pengeluaran (HARD LOCK: wajib persetujuan Founder) ---
    if (url.pathname === "/api/expenses/request" && request.method === "POST") {
      let payload: any;
      try {
        payload = await request.json();
      } catch {
        return Response.json({ error: "Invalid JSON body" }, { status: 400 });
      }

      const amount = Number(payload.amount);
      if (!amount || amount <= 0) {
        return Response.json({ error: "Invalid expense amount" }, { status: 400 });
      }

      const supabase = getSupabase(env, true);
      const { data: tx, error: txErr } = await supabase
        .from("transactions")
        .insert({
          product_id: payload.product_id || null,
          amount,
          direction: "out",
          method: payload.method || "expense_request",
          status: "pending_founder_approval",
          requires_founder_approval: true,
        })
        .select()
        .single();

      if (txErr) {
        return Response.json({ error: txErr.message }, { status: 500 });
      }

      await supabase.from("escalations").insert({
        title: `Approval Pengeluaran: Rp ${amount.toLocaleString("id-ID")}`,
        reason: payload.reason || "Pengajuan biaya operasional / produksi",
        resolved: false,
        requires_founder_approval: true,
        expense_amount: amount,
      });

      return Response.json({ ok: true, transaction: tx }, { status: 202 });
    }

    // --- Aksi Founder: resolve eskalasi / approve pengeluaran ---
    if (url.pathname.startsWith("/api/escalations/") && url.pathname.endsWith("/resolve")) {
      if (request.method !== "POST") {
        return Response.json({ error: "Method not allowed" }, { status: 405 });
      }
      if (!isFounder(request, env)) {
        return Response.json({ error: "Forbidden: founder only" }, { status: 403 });
      }

      const id = url.pathname.split("/")[3];
      if (!id) {
        return Response.json({ error: "Missing escalation id" }, { status: 400 });
      }

      let action = "";
      let transactionId: string | undefined;
      try {
        const body = (await request.json()) as { action?: string; transaction_id?: string };
        action = (body.action || "").trim().toLowerCase();
        transactionId = body.transaction_id;
      } catch {
        return Response.json({ error: "Invalid JSON body" }, { status: 400 });
      }

      if (!action) {
        return Response.json({ error: "Missing action" }, { status: 400 });
      }

      const supabase = getSupabase(env, true);
      const { error } = await supabase
        .from("escalations")
        .update({
          resolved: true,
          resolution_action: action,
          resolved_at: new Date().toISOString(),
        })
        .eq("id", id);

      if (error) {
        return Response.json({ error: error.message }, { status: 500 });
      }

      if (transactionId) {
        const nextStatus = action === "approve" ? "verified" : "rejected";
        await supabase
          .from("transactions")
          .update({
            status: nextStatus,
            approved_by: action === "approve" ? "founder" : null,
            approved_at: action === "approve" ? new Date().toISOString() : null,
          })
          .eq("id", transactionId);
      }

      return Response.json({ ok: true, id, action });
    }

    // --- Asset Vault: signed URL untuk Buka / Unduh ---
    if (url.pathname.startsWith("/api/assets/") && url.pathname.endsWith("/url")) {
      if (request.method !== "GET") {
        return Response.json({ error: "Method not allowed" }, { status: 405 });
      }
      const id = url.pathname.split("/")[3];
      const supabase = getSupabase(env, true);

      const { data: asset, error } = await supabase
        .from("products")
        .select("id, asset_bucket, asset_path, file_deleted")
        .eq("id", id)
        .single();

      if (error || !asset || asset.file_deleted || !asset.asset_path) {
        return Response.json({ error: "Asset file not available" }, { status: 404 });
      }

      const bucket = asset.asset_bucket || "assets";
      const { data: signed, error: signErr } = await supabase.storage
        .from(bucket)
        .createSignedUrl(asset.asset_path, 300);

      if (signErr || !signed?.signedUrl) {
        return Response.json({ error: "Failed to sign URL" }, { status: 500 });
      }

      return Response.json({ ok: true, url: signed.signedUrl, expires_in: 300 });
    }

    // --- Aksi Founder: hapus file fisik aset (metadata/riwayat tetap disimpan) ---
    if (url.pathname.startsWith("/api/assets/")) {
      if (request.method !== "DELETE") {
        return Response.json({ error: "Method not allowed" }, { status: 405 });
      }
      if (!isFounder(request, env)) {
        return Response.json({ error: "Forbidden: founder only" }, { status: 403 });
      }

      const id = url.pathname.split("/")[3];
      if (!id) {
        return Response.json({ error: "Missing asset id" }, { status: 400 });
      }

      const supabase = getSupabase(env, true);

      const { data: asset, error: readErr } = await supabase
        .from("products")
        .select("id, asset_bucket, asset_path")
        .eq("id", id)
        .single();

      if (readErr || !asset) {
        return Response.json({ error: "Asset not found" }, { status: 404 });
      }

      const bucket = asset.asset_bucket || "assets";
      if (asset.asset_path) {
        const { error: storageErr } = await supabase.storage.from(bucket).remove([asset.asset_path]);
        if (storageErr) {
          return Response.json(
            { error: "Storage delete failed", details: storageErr.message },
            { status: 500 }
          );
        }
      }

      const { error: updateErr } = await supabase
        .from("products")
        .update({
          asset_path: null,
          file_deleted: true,
          storage_deleted_at: new Date().toISOString(),
        })
        .eq("id", id);

      if (updateErr) {
        return Response.json({ error: "DB update failed", details: updateErr.message }, { status: 500 });
      }

      return Response.json({ ok: true, id, file_deleted: true });
    }

    // --- Serve dashboard statis dari /public ---
    return env.ASSETS.fetch(request);
  },
};
