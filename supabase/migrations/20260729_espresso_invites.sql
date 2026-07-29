-- Espresso — invites migration
-- Adds the invite-code system and the 1:1 membership constraint.
-- Depends on the initial schema (profiles, spaces, space_members,
-- accounts, transactions) created in
-- 20260728120000_espresso_initial_schema.sql.

create table if not exists public.invites (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  code text not null unique,
  created_by uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  redeemed_by uuid references auth.users(id),
  redeemed_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists invites_space_id_idx on public.invites (space_id);
create index if not exists invites_code_idx on public.invites (code);

alter table public.invites enable row level security;

drop policy if exists invites_owner_manage on public.invites;
create policy invites_owner_manage on public.invites
  for all to authenticated
  using (
    exists (
      select 1 from public.spaces s
      where s.id = invites.space_id and s.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.spaces s
      where s.id = invites.space_id and s.owner_id = auth.uid()
    )
  );

drop policy if exists invites_redeem_lookup on public.invites;
create policy invites_redeem_lookup on public.invites
  for select to authenticated
  using (
    redeemed_at is null
    and revoked_at is null
    and expires_at > now()
  );

create unique index if not exists one_space_per_owner_active
  on public.spaces (owner_id)
  where is_shared = true;

create unique index if not exists one_membership_per_user
  on public.space_members (user_id);

create or replace function public.redeem_invite(p_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invite public.invites%rowtype;
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  select * into v_invite
  from public.invites
  where code = p_code
    and redeemed_at is null
    and revoked_at is null
    and expires_at > now()
  for update;

  if not found then
    raise exception 'invalid or expired invite' using errcode = '22023';
  end if;

  if v_invite.created_by = v_user_id then
    raise exception 'cannot redeem your own invite' using errcode = '22023';
  end if;

  update public.invites
  set redeemed_by = v_user_id, redeemed_at = now()
  where id = v_invite.id;

  insert into public.space_members (space_id, user_id, role)
  values (v_invite.space_id, v_user_id, 'member');

  return v_invite.space_id;
end;
$$;

grant execute on function public.redeem_invite(text) to authenticated;
