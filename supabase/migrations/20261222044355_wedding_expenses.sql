create table public.wedding_expenses (
  id uuid primary key,
  candidate_id uuid unique references public.wedding_candidates(id) on delete set null,
  category text not null check (char_length(btrim(category)) between 1 and 50),
  name text not null check (char_length(btrim(name)) between 1 and 2000),
  total bigint check (total between 1 and 999999999999),
  payments jsonb not null default '[]'::jsonb check (
    jsonb_typeof(payments) = 'array' and jsonb_array_length(payments) <= 100
    and octet_length(payments::text) <= 50000
  ),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now()
);

alter table public.wedding_expenses enable row level security;
revoke all on public.wedding_expenses from public, anon, authenticated;
grant select, delete, insert(id, candidate_id, category, name, total, payments, version),
  update(category, name, total, payments, version) on public.wedding_expenses to authenticated;

create policy wedding_expense_read on public.wedding_expenses for select to authenticated
  using ((select public.is_member()));
create policy wedding_expense_add on public.wedding_expenses for insert to authenticated
  with check ((select public.is_member()));
create policy wedding_expense_edit on public.wedding_expenses for update to authenticated
  using ((select public.is_member())) with check ((select public.is_member()));
create policy wedding_expense_remove on public.wedding_expenses for delete to authenticated
  using ((select public.is_member()));
