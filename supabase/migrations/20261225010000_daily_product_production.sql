create table if not exists public.production_runs (
  run_date date primary key,
  status text not null check (status in ('running', 'completed', 'failed')),
  generated_count integer not null default 0 check (generated_count >= 0),
  error text,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

alter table public.production_runs enable row level security;
grant all on public.production_runs to service_role;

insert into storage.buckets (id, name, public)
values ('production-drafts', 'production-drafts', false)
on conflict (id) do update set public = false;

drop policy if exists "Team can read production drafts" on storage.objects;
create policy "Team can read production drafts"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'production-drafts'
  and exists (select 1 from public.team where team.id = auth.uid())
);
