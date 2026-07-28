-- Espresso — initial schema
-- Implements the hybrid data model from Directiva.md §3:
-- shared spaces with optional per-transaction privacy for couples.
--
-- Conventions:
--   * UUID primary keys generated via gen_random_uuid() (pgcrypto).
--   * Monetary values stored as numeric(14,2) for safe decimal arithmetic.
--   * updated_at columns maintained by the set_updated_at trigger.
--   * Row Level Security enabled on every domain table; realtime
--     publication added to enable partner sync (Directiva §5.2).

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- profiles — display info for authenticated users (auth.users is managed
-- by Supabase; this table only carries app-level data).
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- spaces — a budget container. is_shared controls whether the space is
-- collaborative (partner sync) or personal.
-- ---------------------------------------------------------------------------
create table if not exists public.spaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  is_shared boolean not null default false,
  owner_id uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists spaces_owner_id_idx on public.spaces (owner_id);

-- ---------------------------------------------------------------------------
-- space_members — junction for shared spaces. Each row grants a user
-- access to a space. A private space has a single row (the owner).
-- ---------------------------------------------------------------------------
create table if not exists public.space_members (
  space_id uuid not null references public.spaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (space_id, user_id)
);

create index if not exists space_members_user_id_idx
  on public.space_members (user_id);

-- ---------------------------------------------------------------------------
-- accounts — bank / cash / card accounts that belong to a space.
-- ---------------------------------------------------------------------------
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  name text not null,
  balance numeric(14, 2) not null default 0,
  currency char(3) not null default 'MXN',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists accounts_space_id_idx on public.accounts (space_id);

-- ---------------------------------------------------------------------------
-- transactions — every expense / income entry. is_private is honored
-- inside shared spaces to keep individual purchases hidden from the partner.
-- ---------------------------------------------------------------------------
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  amount numeric(14, 2) not null,
  category text not null,
  note text,
  is_private boolean not null default false,
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists transactions_account_id_idx
  on public.transactions (account_id);
create index if not exists transactions_created_at_idx
  on public.transactions (created_at desc);
create index if not exists transactions_category_idx
  on public.transactions (category);

-- ---------------------------------------------------------------------------
-- updated_at trigger — keeps freshness timestamps in sync.
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_spaces_updated_at on public.spaces;
create trigger trg_spaces_updated_at
  before update on public.spaces
  for each row execute function public.set_updated_at();

drop trigger if exists trg_accounts_updated_at on public.accounts;
create trigger trg_accounts_updated_at
  before update on public.accounts
  for each row execute function public.set_updated_at();

drop trigger if exists trg_transactions_updated_at on public.transactions;
create trigger trg_transactions_updated_at
  before update on public.transactions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security — privacy is a first-class concern (Directiva §3).
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.spaces enable row level security;
alter table public.space_members enable row level security;
alter table public.accounts enable row level security;
alter table public.transactions enable row level security;

drop policy if exists profiles_self_select on public.profiles;
create policy profiles_self_select on public.profiles
  for select using (auth.uid() = id);

drop policy if exists profiles_self_write on public.profiles;
create policy profiles_self_write on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists profiles_self_update on public.profiles;
create policy profiles_self_update on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists spaces_member_select on public.spaces;
create policy spaces_member_select on public.spaces
  for select using (
    exists (
      select 1 from public.space_members m
      where m.space_id = spaces.id and m.user_id = auth.uid()
    )
  );

drop policy if exists spaces_owner_write on public.spaces;
create policy spaces_owner_write on public.spaces
  for all using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists space_members_self_select on public.space_members;
create policy space_members_self_select on public.space_members
  for select using (user_id = auth.uid());

drop policy if exists space_members_owner_write on public.space_members;
create policy space_members_owner_write on public.space_members
  for all using (
    exists (
      select 1 from public.spaces s
      where s.id = space_members.space_id and s.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.spaces s
      where s.id = space_members.space_id and s.owner_id = auth.uid()
    )
  );

drop policy if exists accounts_member_select on public.accounts;
create policy accounts_member_select on public.accounts
  for select using (
    exists (
      select 1 from public.space_members m
      where m.space_id = accounts.space_id and m.user_id = auth.uid()
    )
  );

drop policy if exists accounts_member_write on public.accounts;
create policy accounts_member_write on public.accounts
  for all using (
    exists (
      select 1 from public.space_members m
      where m.space_id = accounts.space_id and m.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.space_members m
      where m.space_id = accounts.space_id and m.user_id = auth.uid()
    )
  );

-- Transactions: members of the space can read, BUT private rows are only
-- visible to their author. Writes are allowed by any space member, and the
-- is_private flag is honored at read time.
drop policy if exists transactions_member_select on public.transactions;
create policy transactions_member_select on public.transactions
  for select using (
    exists (
      select 1
      from public.accounts a
      join public.space_members m on m.space_id = a.space_id
      where a.id = transactions.account_id
        and m.user_id = auth.uid()
        and (transactions.is_private = false or transactions.created_by = auth.uid())
    )
  );

drop policy if exists transactions_member_write on public.transactions;
create policy transactions_member_write on public.transactions
  for all using (
    exists (
      select 1
      from public.accounts a
      join public.space_members m on m.space_id = a.space_id
      where a.id = transactions.account_id and m.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.accounts a
      join public.space_members m on m.space_id = a.space_id
      where a.id = transactions.account_id and m.user_id = auth.uid()
    )
    and created_by = auth.uid()
  );

-- ---------------------------------------------------------------------------
-- Realtime — partner sync (Directiva §5.2). The supabase_realtime
-- publication is created by Supabase; we only add our domain tables.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.spaces;
    alter publication supabase_realtime add table public.accounts;
    alter publication supabase_realtime add table public.transactions;
  end if;
end
$$;
