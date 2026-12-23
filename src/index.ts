import { Hono } from "hono";
import { createClient } from "@supabase/supabase-js";

type Bindings = {
  ASSETS: Fetcher;
  APP_NAME?: string;
  SUPABASE_URL: string;
  SUPABASE_KEY: string;
};

const app = new Hono<{ Bindings: Bindings }>();

app.get("/api/hello", (c) => {
  const name = c.env.APP_NAME ?? "joy-corporation";
  return c.json({ message: `Halo dari ${name}` });
});

app.get("/api/hello/:name", (c) => {
  const name = c.req.param("name");
  return c.json({ message: `Halo ${name}` });
});

app.get("/api/data", async (c) => {
  const supabase = createClient(c.env.SUPABASE_URL, c.env.SUPABASE_KEY);
  const { data, error } = await supabase.from("tabel_anda").select("*");
  if (error) return c.json({ error: error.message }, 500);
  return c.json(data);
});

app.all("*", (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
