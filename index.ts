import { Hono } from 'hono';

type Env = { Bindings: { SUPABASE_URL: string; SUPABASE_ANON_KEY: string } };

const app = new Hono<Env>();

// Layani dashboard dark matte dari /public
app.get('/', (c) => c.redirect('/index.html'));

// Health check — memastikan worker hidup
app.get('/api/health', (c) =>
  c.json({ ok: true, service: 'JOY CORPORATION', stage: 'repo-foundation' })
);

// --- Route berikutnya (tahap 2, saat Supabase sudah tersambung) ---
// app.route('/api/qc',      qcRoutes)
// app.route('/api/finance', financeRoutes)
// app.route('/api/catalog', catalogRoutes)
// app.route('/api/founder', founderRoutes)

export default app;