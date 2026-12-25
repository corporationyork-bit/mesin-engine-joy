alter table public.transactions
  add column if not exists buyer_email text,
  add column if not exists payment_reference text,
  add column if not exists order_reference text,
  add column if not exists proof_url text,
  add column if not exists verified_at timestamptz;

create or replace function public.validate_pending_transaction()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  product_price numeric;
begin
  if new.status <> 'pending' then
    raise exception 'New transactions must be pending';
  end if;
  if new.method not in ('mandiri', 'paypal') then
    raise exception 'Unsupported payment method';
  end if;
  if new.buyer_email is null or new.buyer_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'A valid buyer email is required';
  end if;
  if new.method = 'mandiri' and new.proof_url is null then
    raise exception 'Transfer proof is required';
  end if;
  if new.method = 'paypal' and (new.payment_reference is null or btrim(new.payment_reference) = '') then
    raise exception 'PayPal reference is required';
  end if;

  select price into product_price
  from public.products
  where id = new.product_id and status = 'live';

  if not found then
    raise exception 'Product is not available for sale';
  end if;
  if new.amount is distinct from product_price then
    raise exception 'Transaction amount does not match product price';
  end if;
  return new;
end;
$$;

drop trigger if exists validate_pending_transaction on public.transactions;
create trigger validate_pending_transaction
before insert on public.transactions
for each row execute function public.validate_pending_transaction();

create or replace function public.set_transaction_order_reference()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.order_reference is null or btrim(new.order_reference) = '' then
    new.order_reference := 'JOY-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 10));
  end if;
  if new.status = 'verified' and new.verified_at is null then
    new.verified_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists set_transaction_order_reference on public.transactions;
create trigger set_transaction_order_reference
before insert or update on public.transactions
for each row execute function public.set_transaction_order_reference();

insert into storage.buckets (id, name, public)
values ('proofs', 'proofs', false)
on conflict (id) do update set public = false;

alter table public.transactions enable row level security;

drop policy if exists "Public can create pending transactions" on public.transactions;
create policy "Public can create pending transactions"
on public.transactions
for insert
to anon, authenticated
with check (
  status = 'pending'
  and amount > 0
);

drop policy if exists "Team can read transactions" on public.transactions;
create policy "Team can read transactions"
on public.transactions
for select
to authenticated
using (exists (select 1 from public.team where team.id = auth.uid()));

drop policy if exists "Team can verify transactions" on public.transactions;
create policy "Team can verify transactions"
on public.transactions
for update
to authenticated
using (exists (select 1 from public.team where team.id = auth.uid()))
with check (exists (select 1 from public.team where team.id = auth.uid()));

drop policy if exists "Public proof upload" on storage.objects;
create policy "Public proof upload"
on storage.objects
for insert
to anon, authenticated
with check (bucket_id = 'proofs');

drop policy if exists "Team can read private proofs" on storage.objects;
create policy "Team can read private proofs"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'proofs'
  and exists (select 1 from public.team where team.id = auth.uid())
);
