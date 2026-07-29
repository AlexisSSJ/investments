-- Espresso seed. Idempotent. Creates a demo space and a default
-- 'Efectivo' account. Does NOT create auth users — those come
-- from signups.

do $$
declare
  v_owner uuid;
  v_space_id uuid;
begin
  -- Skip if any shared space already exists.
  if exists (select 1 from public.spaces where is_shared = true) then
    return;
  end if;

  -- Use the first auth user as the owner, if any.
  select id into v_owner from auth.users order by created_at asc limit 1;
  if v_owner is null then
    return;
  end if;

  insert into public.spaces (name, is_shared, owner_id)
  values ('Nuestro Hogar', true, v_owner)
  returning id into v_space_id;

  insert into public.space_members (space_id, user_id, role)
  values (v_space_id, v_owner, 'owner');

  insert into public.accounts (space_id, name, balance, currency)
  values (v_space_id, 'Efectivo', 0, 'MXN');
end
$$;
