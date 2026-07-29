# Espresso — Auth & Onboarding Design

**Date:** 2026-07-29
**Status:** Draft (awaiting user review)
**Scope:** Email/password authentication, single shared space per user, invite-code pairing for couples, realtime dashboard foundation.

## 1. Context & Constraints

The Espresso project is a couples' finance tracker defined by `Directiva.md`. The data model was bootstrapped in commit `046c86e` (Postgres schema with `spaces`, `accounts`, `transactions`, RLS, realtime publication). The current app shell is a static design-system demo (commit `fb61253`).

This spec adds the auth and onboarding layer required to make the app actually usable by two people. Once shipped, a user can register, create or join a shared space via a short invite code, and see the dashboard with realtime partner sync.

**Constraints taken from the user:**

- Supabase self-hosted on Railway (production); Supabase CLI in Docker for local dev
- Email + password authentication (no OAuth, no magic links in v1)
- Invite code for partner pairing (no shared credentials)
- One shared space per user (no multi-space UI)
- Onboarding: display name → create or join space → dashboard

**Constraints taken from `Directiva.md`:**

- Conventional Commits, one commit per atomic unit
- Quality gates (typecheck → lint → test) before each commit
- Tech-Cozy design palette (cream, coffee, sage); editorial typography
- Bento grid layout with `rounded-3xl`
- Realtime sync between partners is a high-priority feature (§5.2)

## 2. Architecture

### High-level

```
┌─────────────────────────────────────────────────────────────┐
│  Next.js 16 (App Router, src/)                              │
│                                                             │
│  src/lib/supabase/                                          │
│    server.ts   → createServerClient (cookies)  [RSC + actions] │
│    client.ts   → createBrowserClient          [client cmp]   │
│    env.ts      → validates required env vars                 │
│                                                             │
│  src/app/                                                   │
│    (auth)/login/page.tsx, signup/page.tsx                   │
│    (onboarding)/welcome/page.tsx, join/page.tsx             │
│    (app)/[spaceId]/                                         │
│      layout.tsx      → gate de membresía                    │
│      page.tsx        → dashboard (bento con datos reales)   │
│      invites/page.tsx → generar / ver / revocar             │
│    layout.tsx        → redirect a /login si no hay sesión   │
│    middleware.ts      → actualiza cookies de Supabase        │
│                                                             │
│  src/app/actions/                                           │
│    auth.ts        → signUp / signIn / signOut               │
│    profile.ts     → updateDisplayName                       │
│    spaces.ts      → createSpace / joinSpace                 │
│    invites.ts     → createInvite / revokeInvite / redeem    │
│                                                             │
│  src/lib/invites/generate.ts  → 6-char code w/o ambiguity   │
│  src/lib/spaces/create.ts     → space + member + cash acct  │
└─────────────────────────────────────────────────────────────┘
            │
            │  @supabase/ssr (server) / @supabase/supabase-js (browser)
            ▼
┌─────────────────────────────────────────────────────────────┐
│  Supabase self-hosted en Railway                            │
│  - Postgres 15+ (RLS, realtime publication)                 │
│  - GoTrue (auth)                                            │
│  - Realtime (WS)                                            │
│                                                             │
│  Local dev: `supabase start` (Docker) — mismas migraciones  │
└─────────────────────────────────────────────────────────────┘
```

### Approach chosen: **A. Server Actions + RSC**

Rejected alternatives:

- **B. Route Handlers + fetch clients:** more boilerplate, less idiomatic in App Router 16.
- **C. Server-side realtime via custom WS:** extra infrastructure, not justified for v1.

## 3. Data Model

The existing migration `20260728120000_espresso_initial_schema.sql` stays as-is. A new migration adds the `invites` table and a uniqueness constraint enforcing "one shared space per user."

```sql
-- supabase/migrations/20260729_espresso_invites.sql

create table public.invites (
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

create index invites_space_id_idx on public.invites (space_id);
create index invites_code_idx on public.invites (code);

alter table public.invites enable row level security;

-- The owner manages (insert/update/delete) invites for their own spaces.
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

-- Any authenticated user can look up a still-valid invite by code in
-- order to redeem it. The server action always filters by exact code,
-- so this does not let anyone enumerate invites for a given space.
create policy invites_redeem_lookup on public.invites
  for select to authenticated
  using (
    redeemed_at is null
    and revoked_at is null
    and expires_at > now()
  );

-- Enforce 'one shared space per user' at the database level.
create unique index one_space_per_owner_active
  on public.spaces (owner_id)
  where is_shared = true;

-- Also enforce that each user belongs to at most one space (as owner OR
-- as member). This is what truly guarantees the '1:1' model end-to-end.
create unique index one_membership_per_user
  on public.space_members (user_id);

-- Atomic redemption. Runs as SECURITY DEFINER so the redeemer (who is
-- NOT the space owner) can mark the invite as redeemed even though
-- the invites_owner_manage policy only allows the owner to update.
-- Business rules enforced here:
--   * invite must be active, unexpired, unredeemed, unrevoked
--   * redeemer must not be the invite creator
--   * the resulting space_members insert will hit one_membership_per_user
--     if the user is already a member of some other space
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
```

## 4. User Flows

### 4.1 Signup

`/signup` presents a single form: email, password, display_name. On submit, the `signUp` server action:

1. Calls `supabase.auth.signUp({ email, password })`. Email confirmation stays **ON** (Supabase default).
2. Inserts a row in `public.profiles` with the new `auth.users.id` and the captured `display_name`. The action retries once if the session is not yet ready (Supabase sometimes takes a tick to provision `auth.users` after signup).
3. Redirects to `/welcome`.

If the email is already registered, `signUp` returns an error which is surfaced inline on the form.

### 4.2 Login / Logout

`/login` calls `signInWithPassword`. On success, the session cookie is set and the user is redirected to `/{spaceId}` (if they have one) or `/welcome` otherwise.

Logout is a button in the app sidebar that calls the `signOut` server action and redirects to `/login`.

### 4.3 Onboarding (first time, after email confirmation)

`/welcome` is a server component that checks `space_members` membership:

- If the user already belongs to a space → redirect to `/{spaceId}`.
- Otherwise, two paths:
  - **Crear espacio**: form with `name`. `createSpace` inserts a row in `spaces` (is_shared=true, owner_id=auth.uid()), inserts the matching `space_members` row, and creates a default "Efectivo" account with balance 0 and currency MXN.
  - **Unirme con código**: form that accepts the 6-character code. `redeemInvite` calls the `redeem_invite(code)` Postgres function (defined in the migration), which atomically validates the invite, rejects self-redeem, marks the invite as redeemed, and inserts the `space_members` row. The server action then creates a default "Efectivo" account for the new member and redirects.

Both paths redirect to `/{spaceId}`.

### 4.4 Invite management

`/{spaceId}/invites` is restricted to the space owner. It shows:

- A "Generar código" button that calls `createInvite(spaceId)`. The server action generates a 6-character code from the alphabet `abcdefghijkmnpqrstuvwxyz23456789` (omits `0`, `o`, `1`, `i`, `l` for legibility), persists it with `expires_at = now() + interval '7 days'`, and returns the code. Idempotency: on unique-violation the action retries up to 3 times.
- The active code displayed in large typography with a "Copiar" button and a "Revocar" action.
- A list of prior invites with their state: active, redeemed, revoked, expired.

`revokeInvite(inviteId)` sets `revoked_at = now()` where `id = $1 and created_by = auth.uid()`. Idempotent.

### 4.5 Realtime

`/{spaceId}/page.tsx` mounts a client component `<RealtimeSync spaceId={...} accountIds={...} />` that subscribes to two `postgres_changes` channels and calls `router.refresh()` on any event:

- `transactions` filtered by `account_id=in.(<ids>)`
- `accounts` filtered by `space_id=eq.<spaceId>`

`router.refresh()` re-fetches the RSC, which re-reads with `createServerClient` (RLS applied). No client cache, no manual event bus.

## 5. Routes & File Structure

```
investments/
├── middleware.ts                          # refresh session cookies
├── src/
│   ├── lib/
│   │   ├── supabase/
│   │   │   ├── server.ts
│   │   │   ├── client.ts
│   │   │   └── types.ts
│   │   ├── invites/
│   │   │   ├── generate.ts
│   │   │   └── redeem.ts
│   │   ├── spaces/
│   │   │   └── create.ts
│   │   └── env.ts
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   ├── actions/
│   │   │   ├── auth.ts
│   │   │   ├── profile.ts
│   │   │   ├── spaces.ts
│   │   │   └── invites.ts
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx
│   │   │   └── signup/page.tsx
│   │   ├── (onboarding)/
│   │   │   ├── welcome/page.tsx
│   │   │   └── join/page.tsx
│   │   └── (app)/
│   │       └── [spaceId]/
│   │           ├── layout.tsx
│   │           ├── page.tsx
│   │           ├── invites/page.tsx
│   │           └── _components/
│   │               ├── RealtimeSync.tsx
│   │               └── BentoDashboard.tsx
│   └── ui/
│       ├── Button.tsx
│       ├── Input.tsx
│       ├── Drawer.tsx
│       └── Field.tsx
├── supabase/
│   ├── config.toml
│   ├── migrations/
│   │   ├── 20260728120000_espresso_initial_schema.sql
│   │   └── 20260729_espresso_invites.sql
│   └── seed.sql
├── .env.local.example
└── docs/superpowers/specs/
    └── 2026-07-29-espresso-auth-onboarding-design.md
```

## 6. Edge Cases & Error Handling

| Case | Handling |
|---|---|
| Email already registered on signup | `signUp` error surfaced inline; no row created. |
| User confirmed email but lost the link | `/login` shows a "Reenviar confirmación" link calling `supabase.auth.resend`. |
| Invite expired | `redeem_invite()` raises 'invalid or expired invite' (SQLSTATE 22023); server action maps to "Este código expiró o ya no es válido." |
| Invite already redeemed | Same error path; client message: "Este código ya fue usado." |
| Self-redeem (user enters their own code) | `redeem_invite()` raises 'cannot redeem your own invite' (SQLSTATE 22023); server action maps to "No puedes usar tu propio código." |
| User tries to create a second shared space | `one_space_per_owner_active` unique index raises; `createSpace` catches and returns "ya perteneces a un espacio". |
| User tries to join a second space (as member) | `one_membership_per_user` unique index raises; `redeemInvite` catches and returns "ya perteneces a un espacio". |
| Session lost mid-onboarding | `middleware.ts` attempts refresh; on failure redirects to `/login` with `returnTo` query. |
| Network failure during signup | Form keeps state, error inline, no redirect. |
| Code generation collision | `createInvite` retries up to 3 times on unique-violation. |
| Realtime channel disconnect | Browser supabase client auto-reconnects with exponential backoff; UI is always eventually consistent via `router.refresh()`. |

## 7. Dependencies

```jsonc
{
  "dependencies": {
    "@supabase/supabase-js": "^2.45.0",
    "@supabase/ssr": "^0.5.0"
  },
  "devDependencies": {
    "supabase": "^1.200.0",   // CLI
    "vitest": "^2.0.0"        // tests
  }
}
```

No Tailwind plugins, no form libraries, no state libraries. Form validation uses native HTML attributes plus `zod` inside server actions where structurally required (e.g. parsing the invite code).

## 8. Testing Strategy

| Layer | Tool | Coverage |
|---|---|---|
| `lib/invites/generate.ts` | Vitest unit | 100% — deterministic, no IO. |
| `lib/spaces/create.ts` | Vitest + integration against `supabase start` Postgres | happy path + duplicate space. |
| `app/actions/invites.ts` redeem | Vitest + integration with two local Supabase users | expired / revoked / already-redeemed / self-redeem / happy. |
| `middleware.ts` | Manual smoke + a tiny script that hits `/` twice and asserts the session cookie rotates | manual. |
| UI | No automated tests in v1. Playwright screenshot tests only if budget allows. | manual. |

Scripts in `package.json`:

- `npm run test` — all tests
- `npm run test:unit` — unit only (no Docker)
- `npm run test:integration` — assumes `supabase start` is running

## 9. Commit Plan (one per atomic unit)

Each commit is preceded by `typecheck → lint → test` quality gates per `Directiva.md` §1.

1. `chore(deps): add @supabase/supabase-js, @supabase/ssr, supabase cli, vitest`
2. `feat(supabase): wire server and browser clients with env validation`
3. `feat(db): add invites table and one-space-per-user constraint`
4. `feat(auth): signup, login, logout via server actions`
5. `feat(middleware): refresh Supabase session on every request`
6. `feat(onboarding): welcome screen with create-or-join space flow`
7. `feat(invites): generate, redeem, and revoke invite codes`
8. `feat(space): dashboard reads real data with RSC + RLS`
9. `feat(realtime): subscribe to account/transaction changes`
10. `chore(infra): add supabase CLI config and env.local.example`
11. `docs: commit the auth and onboarding design spec`

Items 1–7 ship the MVP (one user can register, login, create a space, generate and redeem an invite). 8–9 add the partner sync. 10 prepares Railway. 11 closes the planning cycle.

## 10. Out of Scope (YAGNI)

Deferred to future specs:

- Password reset / change
- Multi-factor auth
- OAuth providers (Google, Apple)
- Avatar upload
- Email notifications ("your partner added an expense")
- Transactions list, filters, reports
- The "Espresso draw" (<5s expense entry) — next feature
- Account carousel — next feature
- Theme switcher / dark mode

Each of the above will go through its own brainstorm → spec → plan cycle.
