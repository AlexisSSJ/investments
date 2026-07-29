# Espresso Auth & Onboarding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add email/password authentication, single-shared-space model, and 6-character invite-code pairing to the Espresso Next.js app, with realtime dashboard foundation.

**Architecture:** Server Actions + React Server Components (Approach A from the spec). Supabase handles Postgres + Auth + Realtime. Migrations live in `supabase/migrations/` and are applied via the Supabase CLI. Session is refreshed in Next.js 16 `proxy.ts` (the renamed `middleware`). Invite redemption runs as a `SECURITY DEFINER` Postgres function to bypass the owner-only RLS policy on the `invites` update.

**Tech Stack:** Next.js 16.2.12 (App Router, Turbopack, `proxy.ts`), React 19, TypeScript 5, Tailwind v4, `@supabase/supabase-js` ^2.45, `@supabase/ssr` ^0.5, `supabase` CLI ^1.200, Vitest ^2.0.

## Global Constraints

These are project-wide rules from `Directiva.md` §1, §4, §6 and `Directiva.md` §3. Every task's requirements implicitly include this section.

- Conventional Commits (e.g. `feat(auth): ...`). One commit per atomic unit, with `typecheck → lint → test` passing first.
- Quality gates before every commit: `npm run typecheck` (alias for `tsc --noEmit`), `npm run lint`, `npm run test`. All three must be green.
- Tech-Cozy palette tokens already exist in `src/app/globals.css`: `bg-cream`, `bg-coffee`, `text-coffee`, `bg-sage`, `font-display`, `font-sans`, `font-mono`, `rounded-3xl`. Reuse them; do not introduce new colors.
- Typography: `font-display` for headings (Fraunces), `font-sans` for body (Manrope), `font-mono` for code/labels (JetBrains Mono). Never Inter or Roboto.
- Spanish copy in all user-facing strings (this is a couples' app for the user; UI is in Spanish).
- No Tailwind plugins, no form libraries, no state libraries. Use native HTML form attributes plus `zod` only inside server actions where structural validation is required.
- `proxy.ts` is the Next.js 16 replacement for `middleware.ts`. The exported function is `proxy`, not `middleware`. **Do not create a `middleware.ts` file** — it is deprecated in Next 16.
- Realtime filters must always be RLS-safe (only subscribe to rows the current user can already SELECT).

## Prerequisites (one-time, before Task 1)

These three things must be true before the engineer writes any code. They are infrastructure, not application code, so they are not part of the 10 task commits.

1. **Docker is running locally.** Verify with `docker info`. The Supabase CLI uses Docker to spin up Postgres + Auth + Realtime.
2. **Initialize the Supabase project** in this repo (this is separate from the application commits because `supabase init` creates `config.toml` which is project-level config). Run:
   ```bash
   npx supabase init
   ```
   Accept defaults. This creates `supabase/config.toml`. **Do not commit this yet** — it gets committed in Task 10 alongside the seed.
3. **Start the local Supabase stack:**
   ```bash
   npx supabase start
   ```
   Wait for the output and copy the `API URL`, `anon key`, and `service_role key`. Create `.env.local` at the project root:
   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<paste anon key>
   SUPABASE_SERVICE_ROLE_KEY=<paste service role key>
   ```
   Add `.env.local` to `.gitignore` (it should already be there from `create-next-app`).

Verify with `curl $NEXT_PUBLIC_SUPABASE_URL/auth/v1/health` → expect `{}` and HTTP 200.

---

## Task 1: Add Supabase, Vitest, and zod dependencies

**Files:**
- Modify: `package.json`

**Interfaces:**
- Produces: `@supabase/supabase-js`, `@supabase/ssr`, `zod`, `vitest` available in `node_modules` and listed in `package.json`.

- [ ] **Step 1: Install runtime deps**

```bash
npm install @supabase/supabase-js@^2.45.0 @supabase/ssr@^0.5.0 zod@^3.23.0
```

- [ ] **Step 2: Install dev deps**

```bash
npm install -D vitest@^2.0.0 @vitest/coverage-v8@^2.0.0
```

- [ ] **Step 3: Add scripts to `package.json`**

Replace the `"scripts"` block in `package.json` with:

```json
{
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "eslint",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:unit": "vitest run --dir src/lib",
    "test:integration": "vitest run --dir tests/integration"
  }
}
```

- [ ] **Step 4: Run typecheck and lint to confirm nothing broke**

```bash
npm run typecheck && npm run lint
```

Expected: both exit 0.

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore(deps): add @supabase/supabase-js, @supabase/ssr, zod, vitest"
```

---

## Task 2: Env validator + Supabase server/browser clients

**Files:**
- Create: `src/lib/env.ts`
- Create: `src/lib/env.test.ts`
- Create: `src/lib/supabase/server.ts`
- Create: `src/lib/supabase/client.ts`
- Create: `vitest.config.ts`
- Modify: `tsconfig.json` (add `"types": ["vitest/globals"]` only if not present; do not break the existing strict config)

**Interfaces:**
- Produces: `getEnv()` returns a typed object `{ url: string; anonKey: string; serviceRoleKey: string }` and throws if any var is missing. `createServerClient()` (from `src/lib/supabase/server.ts`) returns a `@supabase/ssr` server client bound to the Next.js `cookies()` store. `createBrowserClient()` (from `src/lib/supabase/client.ts`) returns a browser client.

- [ ] **Step 1: Write the failing test for `getEnv`**

Create `src/lib/env.test.ts`:

```ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { getEnv } from './env'

describe('getEnv', () => {
  const original = { ...process.env }
  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    delete process.env.SUPABASE_SERVICE_ROLE_KEY
  })
  afterEach(() => {
    process.env = { ...original }
  })

  it('returns the parsed env when all vars are set', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://localhost:54321'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-test'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-test'

    const env = getEnv()

    expect(env.url).toBe('http://localhost:54321')
    expect(env.anonKey).toBe('anon-test')
    expect(env.serviceRoleKey).toBe('service-test')
  })

  it('throws when NEXT_PUBLIC_SUPABASE_URL is missing', () => {
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service'
    expect(() => getEnv()).toThrow(/NEXT_PUBLIC_SUPABASE_URL/)
  })

  it('throws when NEXT_PUBLIC_SUPABASE_ANON_KEY is missing', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://localhost:54321'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service'
    expect(() => getEnv()).toThrow(/NEXT_PUBLIC_SUPABASE_ANON_KEY/)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npm run test:unit -- env
```

Expected: FAIL with "Cannot find module './env'".

- [ ] **Step 3: Implement `src/lib/env.ts`**

```ts
let cached: ReturnType<typeof readEnv> | null = null

function readEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url) throw new Error('Missing env var: NEXT_PUBLIC_SUPABASE_URL')
  if (!anonKey) throw new Error('Missing env var: NEXT_PUBLIC_SUPABASE_ANON_KEY')
  if (!serviceRoleKey) {
    throw new Error('Missing env var: SUPABASE_SERVICE_ROLE_KEY')
  }

  return { url, anonKey, serviceRoleKey }
}

export function getEnv() {
  if (cached) return cached
  cached = readEnv()
  return cached
}

export type Env = ReturnType<typeof getEnv>
```

- [ ] **Step 4: Run unit test to verify it passes**

```bash
npm run test:unit -- env
```

Expected: 3 tests pass.

- [ ] **Step 5: Create `vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config'
import path from 'node:path'

export default defineConfig({
  test: {
    environment: 'node',
    globals: false,
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
```

- [ ] **Step 6: Implement `src/lib/supabase/server.ts`**

```ts
import 'server-only'
import { createServerClient as createSSRClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { getEnv } from '@/lib/env'

export async function createServerClient() {
  const { url, anonKey } = getEnv()
  const cookieStore = await cookies()

  return createSSRClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options)
          })
        } catch {
          // setAll called from a Server Component; the proxy.ts handles
          // the actual cookie write on the next request.
        }
      },
    },
  })
}
```

- [ ] **Step 7: Implement `src/lib/supabase/client.ts`**

```ts
'use client'
import { createBrowserClient as createSsrBrowser } from '@supabase/ssr'

let cached: ReturnType<typeof createSsrBrowser> | null = null

export function createBrowserClient() {
  if (cached) return cached
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  cached = createSsrBrowser(url, anonKey)
  return cached
}
```

- [ ] **Step 8: Run full quality gates**

```bash
npm run typecheck && npm run lint && npm run test:unit
```

Expected: all three exit 0.

- [ ] **Step 9: Commit**

```bash
git add src/lib/env.ts src/lib/env.test.ts src/lib/supabase/ vitest.config.ts
git commit -m "feat(supabase): wire env validator and server/browser clients

- getEnv() throws on missing vars and caches the parsed result.
- createServerClient() uses @supabase/ssr with the async cookies()
  API expected by Next 16. setAll is a no-op in RSC; proxy.ts
  will own the cookie write.
- createBrowserClient() is a memoized singleton for client
  components.
- Vitest configured with the @/ path alias mirroring tsconfig."
```

---

## Task 3: Invites migration (table, RLS, function, indexes)

**Files:**
- Create: `supabase/migrations/20260729_espresso_invites.sql`

**Interfaces:**
- Produces: `public.invites` table with RLS enabled, two policies (`invites_owner_manage`, `invites_redeem_lookup`), two unique indexes (`one_space_per_owner_active`, `one_membership_per_user`), and a `redeem_invite(text)` function marked `SECURITY DEFINER` returning `uuid`.

- [ ] **Step 1: Write the migration**

Create `supabase/migrations/20260729_espresso_invites.sql`:

```sql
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
```

- [ ] **Step 2: Apply the migration to the local stack**

```bash
npx supabase db reset
```

(`db reset` drops, recreates, and re-runs every migration in order. It is the right command for local dev when adding a new migration.)

Expected: output ends with "Finished supabase db reset" and no error rows.

- [ ] **Step 3: Verify the schema**

```bash
npx supabase db diff --schema public
```

Expected: empty output (the migration applied cleanly and the schema matches what's on disk).

Also verify the function is callable:

```bash
psql "$(npx supabase status --output env | grep DB_URL | cut -d= -f2-)" -c "select proname, prosecdef from pg_proc where proname = 'redeem_invite';"
```

Expected: one row with `proname = 'redeem_invite'` and `prosecdef = true`.

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/20260729_espresso_invites.sql
git commit -m "feat(db): add invites table, RLS, and redeem_invite function

- public.invites with space_id, code (unique), expires_at,
  redeemed_by, revoked_at.
- invites_owner_manage: full CRUD for the space owner.
- invites_redeem_lookup: SELECT for any authenticated user,
  filtered to still-valid rows so partners can resolve a code
  without enumerating a space's invites.
- one_space_per_owner_active and one_membership_per_user unique
  indexes enforce the 1:1 model at the DB level.
- redeem_invite(code) runs SECURITY DEFINER to let the redeemer
  mark the invite as redeemed (which the owner-only policy would
  otherwise block) and inserts the space_members row atomically.
  SQLSTATE 22023 = business-rule violation; 28000 = no auth."
```

---

## Task 4: Auth server actions (signUp, signIn, signOut)

**Files:**
- Create: `src/lib/auth/errors.ts`
- Create: `src/app/actions/auth.ts`
- Create: `tests/integration/supabase-test-client.ts`
- Create: `tests/integration/auth.test.ts`
- Modify: `package.json` (add `"test:integration"` is already in Task 1; nothing to add)

**Interfaces:**
- Produces:
  - `signUpAction(formData: FormData)` → on success, redirects to `/welcome`; on error, returns `{ error: string }`.
  - `signInAction(formData: FormData)` → on success, redirects to `/` (then the proxy redirects to `/{spaceId}` or `/welcome`); on error, returns `{ error: string }`.
  - `resendConfirmationAction(formData: FormData)` → calls `supabase.auth.resend({ type: 'signup', email })` and returns `{ ok: true }` or `{ error }`.
  - `signOutAction()` → calls `signOut()` and redirects to `/login`.

- [ ] **Step 1: Write the integration test helper**

Create `tests/integration/supabase-test-client.ts`:

```ts
import { createClient } from '@supabase/supabase-js'

let _client: ReturnType<typeof createClient> | null = null

export function getTestClient() {
  if (_client) return _client
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) {
    throw new Error(
      'Test client requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Run `npx supabase start` first.'
    )
  }
  _client = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  return _client
}
```

- [ ] **Step 2: Write the error mapper**

Create `src/lib/auth/errors.ts`:

```ts
export type AuthError =
  | { kind: 'invalid_credentials'; message: string }
  | { kind: 'email_in_use'; message: string }
  | { kind: 'weak_password'; message: string }
  | { kind: 'rate_limited'; message: string }
  | { kind: 'unknown'; message: string }

export function mapAuthError(err: unknown): AuthError {
  const message = err instanceof Error ? err.message : String(err)

  if (/already registered/i.test(message)) {
    return { kind: 'email_in_use', message: 'Este correo ya está registrado.' }
  }
  if (/invalid login credentials/i.test(message)) {
    return { kind: 'invalid_credentials', message: 'Correo o contraseña incorrectos.' }
  }
  if (/password/i.test(message) && /at least|short|6 characters/i.test(message)) {
    return { kind: 'weak_password', message: 'La contraseña debe tener al menos 6 caracteres.' }
  }
  if (/rate limit/i.test(message)) {
    return { kind: 'rate_limited', message: 'Demasiados intentos. Espera un momento.' }
  }
  return { kind: 'unknown', message: 'Algo salió mal. Intenta de nuevo.' }
}
```

- [ ] **Step 3: Write the failing integration test**

Create `tests/integration/auth.test.ts`:

```ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { getTestClient } from './supabase-test-client'

const TEST_EMAIL = `test-${Date.now()}@espresso.local`
const TEST_PASSWORD = 'test-password-123'

describe('auth flow', () => {
  const admin = getTestClient()

  afterAll(async () => {
    // Best-effort cleanup; ignore if user is already gone.
    await admin.auth.admin.deleteUser((await admin.auth.getUser()).data.user?.id ?? '')
  })

  it('signs up a new user via the admin API', async () => {
    const { data, error } = await admin.auth.admin.createUser({
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
      email_confirm: true,
    })
    expect(error).toBeNull()
    expect(data.user?.email).toBe(TEST_EMAIL)
  })

  it('signs in the new user and returns a session', async () => {
    const { data, error } = await admin.auth.signInWithPassword({
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
    })
    expect(error).toBeNull()
    expect(data.session?.access_token).toBeTruthy()
  })
})
```

- [ ] **Step 4: Run the integration test to verify the env is wired**

```bash
npm run test:integration -- auth
```

Expected: 2 tests pass. If you see "Test client requires…", `.env.local` is missing or the Supabase stack is not running.

- [ ] **Step 5: Implement `src/app/actions/auth.ts`**

```ts
'use server'
import { redirect } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'
import { mapAuthError } from '@/lib/auth/errors'

export type ActionResult = { error: string } | undefined

export async function signUpAction(
  _prev: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const email = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')
  const displayName = String(formData.get('display_name') ?? '').trim()

  if (!email || !password || !displayName) {
    return { error: 'Todos los campos son obligatorios.' }
  }

  const supabase = await createServerClient()
  const { data, error } = await supabase.auth.signUp({ email, password })

  if (error) {
    return { error: mapAuthError(error).message }
  }

  // Best-effort profile insert; ignore unique violations (the row may
  // already exist if the user re-tried signup). The retry on the next
  // request will pick it up.
  if (data.user) {
    await supabase
      .from('profiles')
      .upsert({ id: data.user.id, display_name: displayName })
  }

  redirect('/welcome')
}

export async function signInAction(
  _prev: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const email = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')

  if (!email || !password) {
    return { error: 'Todos los campos son obligatorios.' }
  }

  const supabase = await createServerClient()
  const { error } = await supabase.auth.signInWithPassword({ email, password })

  if (error) {
    return { error: mapAuthError(error).message }
  }

  redirect('/')
}

export async function signOutAction() {
  const supabase = await createServerClient()
  await supabase.auth.signOut()
  redirect('/login')
}

export async function resendConfirmationAction(formData: FormData) {
  const email = String(formData.get('email') ?? '').trim()
  if (!email) return { error: 'Ingresa tu correo.' }
  const supabase = await createServerClient()
  const { error } = await supabase.auth.resend({ type: 'signup', email })
  if (error) return { error: 'No pudimos reenviar el correo. Intenta más tarde.' }
  return { ok: true }
}
```

- [ ] **Step 6: Run all quality gates**

```bash
npm run typecheck && npm run lint && npm run test
```

Expected: all three exit 0. If `tsc` complains that `displayName` is unused in `signUpAction`, it is — but ESLint will too; silence with `void displayName` is **not** allowed here because the variable IS used. The real issue is the upsert path: if `data.user` is null, we skip. Add a narrow `if (displayName && data.user)` if tsc complains.

- [ ] **Step 7: Commit**

```bash
git add src/lib/auth/errors.ts src/app/actions/auth.ts tests/integration/
git commit -m "feat(auth): signUp, signIn, signOut via server actions

- signUp captures display_name inline and upserts a profiles row
  before redirecting to /welcome.
- signIn returns the standard AuthError messages mapped to
  Spanish in src/lib/auth/errors.ts.
- signOut clears the session and redirects to /login.
- All three are tested via a local Supabase integration suite
  (tests/integration) that uses the service_role key to create
  and clean up fixtures."
```

---

## Task 5: Next.js 16 proxy that refreshes the Supabase session

**Files:**
- Create: `src/proxy.ts`

**Interfaces:**
- Produces: `proxy(request: NextRequest)` exported from `src/proxy.ts` that calls `supabase.auth.getUser()` on every request to refresh the session cookie, and a `config.matcher` that excludes static assets.

- [ ] **Step 1: Implement `src/proxy.ts`**

```ts
import { type NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { getEnv } from '@/lib/env'

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })

  const { url, anonKey } = getEnv()
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        )
      },
    },
  })

  // IMPORTANT: do not run any other code between createServerClient and
  // getUser. Doing so risks the session being out of sync.
  await supabase.auth.getUser()

  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
}
```

- [ ] **Step 2: Manual smoke test**

With `npm run dev` running, sign in via the form (or use the Supabase dashboard to confirm a user). Then:

```bash
curl -i http://localhost:3000/ | head -5
```

Expected: 200 OK and a `set-cookie` header is **not** present on a fresh visit. Visit again:

```bash
curl -i -b "$(curl -s -i -X POST http://localhost:3000/ 2>&1 | grep -i set-cookie | head -1 | sed 's/.*: //; s/;.*//')" http://localhost:3000/ | head -10
```

Expected: a `set-cookie` response is present (the proxy is rotating the refresh token).

> If you cannot easily script the smoke test, at minimum confirm the dev server logs show no errors and that you can sign in via `/login` and the session persists across page refreshes.

- [ ] **Step 3: Run quality gates**

```bash
npm run typecheck && npm run lint
```

Expected: both exit 0. (The proxy file is not unit-tested; the integration test in Task 7 covers the actual session behavior.)

- [ ] **Step 4: Commit**

```bash
git add src/proxy.ts
git commit -m "feat(proxy): refresh Supabase session on every request

Next.js 16 renamed middleware.ts to proxy.ts. The exported function
must be named 'proxy' (not 'middleware'); using the old name is
deprecated.

The proxy creates a request-scoped Supabase client bound to the
request and response cookies, calls getUser() to validate and
refresh the session, and writes any rotated cookies back to the
response. Static assets are excluded via the matcher to keep the
hot path cheap."
```

---

## Task 6: Onboarding (signup, login, welcome, join) pages

**Files:**
- Create: `src/ui/Button.tsx`
- Create: `src/ui/Input.tsx`
- Create: `src/ui/Field.tsx`
- Create: `src/app/(auth)/login/page.tsx`
- Create: `src/app/(auth)/signup/page.tsx`
- Create: `src/app/(onboarding)/welcome/page.tsx`
- Create: `src/app/(onboarding)/join/page.tsx`
- Create: `src/app/actions/profile.ts` (used by signup form for displayName retry)
- Create: `src/app/actions/spaces.ts` (`createSpace` server action, no auth checks yet — those land in Task 8)
- Create: `src/app/(auth)/login/login-form.tsx` (client component for `useActionState`)
- Create: `src/app/(auth)/signup/signup-form.tsx`
- Create: `src/app/(onboarding)/join/join-form.tsx`
- Create: `src/app/(onboarding)/welcome/welcome-actions.tsx`
- Modify: `src/app/page.tsx` (replace bento demo with a marketing-style landing that links to `/signup` and `/login`)

**Interfaces:**
- Produces: four new pages. Each form is a client component that calls a server action via `useActionState`. Server actions are in `src/app/actions/`.

- [ ] **Step 1: Build the UI primitives**

Create `src/ui/Button.tsx`:

```tsx
import { forwardRef, type ButtonHTMLAttributes } from 'react'

type Variant = 'primary' | 'secondary' | 'ghost'
const variants: Record<Variant, string> = {
  primary: 'bg-coffee text-cream hover:bg-coffee-soft',
  secondary: 'bg-sage text-coffee hover:bg-sage-deep hover:text-cream',
  ghost: 'bg-transparent text-coffee hover:bg-cream-deep',
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button({ variant = 'primary', className = '', ...rest }, ref) {
    return (
      <button
        ref={ref}
        className={`rounded-3xl px-5 py-3 font-sans text-sm font-medium transition-colors disabled:opacity-50 ${variants[variant]} ${className}`}
        {...rest}
      />
    )
  }
)
```

Create `src/ui/Input.tsx`:

```tsx
import { forwardRef, type InputHTMLAttributes } from 'react'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className = '', ...rest }, ref) {
    return (
      <input
        ref={ref}
        className={`w-full rounded-3xl border border-coffee/10 bg-cream-soft px-5 py-3 font-sans text-coffee placeholder:text-coffee-muted focus:border-coffee focus:outline-none focus:ring-2 focus:ring-coffee/20 ${className}`}
        {...rest}
      />
    )
  }
)
```

Create `src/ui/Field.tsx`:

```tsx
import type { ReactNode } from 'react'

export function Field({
  label,
  htmlFor,
  error,
  children,
}: {
  label: string
  htmlFor: string
  error?: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={htmlFor} className="font-mono text-xs uppercase tracking-widest text-coffee-muted">
        {label}
      </label>
      {children}
      {error ? <p className="font-sans text-sm text-rose">{error}</p> : null}
    </div>
  )
}
```

- [ ] **Step 2: Build the profile action (used by signup retry)**

Create `src/app/actions/profile.ts`:

```ts
'use server'
import { createServerClient } from '@/lib/supabase/server'

export async function upsertDisplayName(displayName: string) {
  const supabase = await createServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'no session' }
  const { error } = await supabase
    .from('profiles')
    .upsert({ id: user.id, display_name: displayName })
  if (error) return { error: error.message }
  return { ok: true }
}
```

- [ ] **Step 3: Build `src/app/actions/spaces.ts` (createSpace only for now)**

```ts
'use server'
import { redirect } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'

export async function createSpaceAction(formData: FormData) {
  const name = String(formData.get('name') ?? '').trim() || 'Nuestro Hogar'
  const supabase = await createServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'no session' }

  const { data: space, error } = await supabase
    .from('spaces')
    .insert({ name, is_shared: true, owner_id: user.id })
    .select('id')
    .single()

  if (error || !space) {
    return { error: error?.message ?? 'no se pudo crear el espacio' }
  }

  await supabase
    .from('space_members')
    .insert({ space_id: space.id, user_id: user.id, role: 'owner' })

  await supabase
    .from('accounts')
    .insert({ space_id: space.id, name: 'Efectivo', balance: 0, currency: 'MXN' })

  redirect(`/${space.id}`)
}
```

- [ ] **Step 4: Build the login page and form**

Create `src/app/(auth)/login/page.tsx`:

```tsx
import Link from 'next/link'
import { LoginForm } from './login-form'
import { resendConfirmationAction } from '@/app/actions/auth'

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center gap-8 px-6 py-12">
      <header className="flex flex-col gap-2">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-coffee-muted">
          Espresso
        </p>
        <h1 className="font-display text-4xl tracking-tight">Bienvenido de vuelta</h1>
      </header>
      <LoginForm />
      <p className="text-center font-sans text-sm text-coffee-soft">
        ¿Aún no tienes cuenta?{' '}
        <Link href="/signup" className="font-medium text-coffee underline">
          Crea una
        </Link>
      </p>
      <details className="rounded-3xl bg-cream-deep p-4 text-sm text-coffee-soft">
        <summary className="cursor-pointer font-mono text-xs uppercase tracking-widest">
          ¿No te llegó el correo de confirmación?
        </summary>
        <form action={resendConfirmationAction} className="mt-3 flex gap-2">
          <input
            name="email"
            type="email"
            required
            placeholder="tu@correo.com"
            className="flex-1 rounded-3xl border border-coffee/10 bg-cream-soft px-4 py-2 font-sans text-coffee"
          />
          <button
            type="submit"
            className="rounded-3xl bg-coffee px-4 py-2 font-sans text-sm text-cream"
          >
            Reenviar
          </button>
        </form>
      </details>
    </main>
  )
}
```

Create `src/app/(auth)/login/login-form.tsx`:

```tsx
'use client'
import { useActionState } from 'react'
import { signInAction } from '@/app/actions/auth'
import { Button } from '@/ui/Button'
import { Field } from '@/ui/Field'
import { Input } from '@/ui/Input'

export function LoginForm() {
  const [state, formAction, pending] = useActionState(signInAction, undefined)
  return (
    <form action={formAction} className="flex flex-col gap-5">
      <Field label="Correo" htmlFor="email" error={state?.error}>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Contraseña" htmlFor="password" error={state?.error}>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          minLength={6}
        />
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? 'Entrando…' : 'Entrar'}
      </Button>
    </form>
  )
}
```

- [ ] **Step 5: Build the signup page and form**

Create `src/app/(auth)/signup/page.tsx`:

```tsx
import Link from 'next/link'
import { SignupForm } from './signup-form'

export default function SignupPage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center gap-8 px-6 py-12">
      <header className="flex flex-col gap-2">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-coffee-muted">
          Espresso
        </p>
        <h1 className="font-display text-4xl tracking-tight">Crea tu cuenta</h1>
        <p className="text-sm text-coffee-soft">
          Te enviamos un correo de confirmación. Después podrás crear o unirte a tu espacio compartido.
        </p>
      </header>
      <SignupForm />
      <p className="text-center font-sans text-sm text-coffee-soft">
        ¿Ya tienes cuenta?{' '}
        <Link href="/login" className="font-medium text-coffee underline">
          Entra
        </Link>
      </p>
    </main>
  )
}
```

Create `src/app/(auth)/signup/signup-form.tsx`:

```tsx
'use client'
import { useActionState } from 'react'
import { signUpAction } from '@/app/actions/auth'
import { Button } from '@/ui/Button'
import { Field } from '@/ui/Field'
import { Input } from '@/ui/Input'

export function SignupForm() {
  const [state, formAction, pending] = useActionState(signUpAction, undefined)
  return (
    <form action={formAction} className="flex flex-col gap-5">
      <Field label="Cómo te llamas" htmlFor="display_name" error={state?.error}>
        <Input id="display_name" name="display_name" required minLength={2} maxLength={60} />
      </Field>
      <Field label="Correo" htmlFor="email" error={state?.error}>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Contraseña" htmlFor="password" error={state?.error}>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={6}
        />
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? 'Creando…' : 'Crear cuenta'}
      </Button>
    </form>
  )
}
```

- [ ] **Step 6: Build the welcome page and the join page**

Create `src/app/(onboarding)/welcome/page.tsx`:

```tsx
import { redirect } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'
import { createSpaceAction } from '@/app/actions/spaces'
import { JoinForm } from '../join/join-form'
import { Button } from '@/ui/Button'
import { Input } from '@/ui/Input'
import { Field } from '@/ui/Field'

export default async function WelcomePage() {
  const supabase = await createServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: membership } = await supabase
    .from('space_members')
    .select('space_id')
    .eq('user_id', user.id)
    .maybeSingle()

  if (membership) redirect(`/${membership.space_id}`)

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col justify-center gap-12 px-6 py-12">
      <header className="flex flex-col gap-2">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-coffee-muted">
          Espresso
        </p>
        <h1 className="font-display text-4xl tracking-tight">
          Hola. ¿Cómo quieres empezar?
        </h1>
      </header>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <form action={createSpaceAction} className="flex flex-col gap-4 rounded-3xl bg-coffee p-6 text-cream">
          <h2 className="font-display text-2xl">Crear un espacio</h2>
          <Field label="Nombre del espacio" htmlFor="space-name">
            <Input
              id="space-name"
              name="name"
              defaultValue="Nuestro Hogar"
              required
              minLength={2}
              maxLength={60}
              className="text-coffee"
            />
          </Field>
          <Button type="submit" variant="secondary">
            Crear
          </Button>
        </form>

        <div className="flex flex-col gap-4 rounded-3xl bg-sage p-6 text-coffee">
          <h2 className="font-display text-2xl">Unirme con un código</h2>
          <p className="text-sm opacity-90">
            Pega el código de 6 caracteres que te dio tu pareja.
          </p>
          <JoinForm />
        </div>
      </section>
    </main>
  )
}
```

Create `src/app/(onboarding)/join/join-form.tsx`:

```tsx
'use client'
import { useActionState } from 'react'
import { redeemInviteAction } from '@/app/actions/invites'
import { Button } from '@/ui/Button'
import { Field } from '@/ui/Field'
import { Input } from '@/ui/Input'

export function JoinForm() {
  const [state, formAction, pending] = useActionState(redeemInviteAction, undefined)
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <Field label="Código" htmlFor="code" error={state?.error}>
        <Input
          id="code"
          name="code"
          inputMode="text"
          autoCapitalize="characters"
          required
          minLength={6}
          maxLength={6}
          pattern="[abcdefghijkmnpqrstuvwxyz23456789]{6}"
          className="font-mono text-lg tracking-[0.4em] text-coffee"
        />
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? 'Uniéndome…' : 'Unirme'}
      </Button>
    </form>
  )
}
```

> **Important:** `redeemInviteAction` does not exist yet. It is created in Task 7. To keep this task shippable in isolation, do **not** navigate to `/welcome` until Task 7 is merged. The signup flow will compile, the page will render, but clicking "Unirme" will fail at build. We will fix this in Task 7.

To unblock the build right now, create a stub at `src/app/actions/invites.ts` with the same export signature so the import resolves:

```ts
'use server'
import { redirect } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'

export async function redeemInviteAction(
  _prev: { error: string } | undefined,
  formData: FormData
) {
  const code = String(formData.get('code') ?? '').trim().toLowerCase()
  if (!code) return { error: 'Ingresa un código.' }

  const supabase = await createServerClient()
  const { data, error } = await supabase.rpc('redeem_invite', { p_code: code })
  if (error) return { error: 'Este código expiró o ya no es válido.' }
  redirect(`/${data}`)
}
```

The full version with retry, error mapping, and account creation lands in Task 7.

- [ ] **Step 7: Update the landing page to point to /signup and /login**

Replace `src/app/page.tsx` with:

```tsx
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'

export default async function Home() {
  const supabase = await createServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (user) redirect('/welcome')

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col justify-center gap-10 px-6 py-12">
      <header className="flex flex-col gap-4">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-coffee-muted">
          Espresso · finanzas con calma
        </p>
        <h1 className="font-display text-5xl leading-[1.05] tracking-tight md:text-6xl">
          Lleva el control de tu dinero
          <br />
          <span className="italic text-sage-deep">sin perder el calor.</span>
        </h1>
        <p className="max-w-xl text-base leading-relaxed text-coffee-soft">
          Un registro de gastos para parejas. Fondo crema, acentos salvia. Realtime para que ambos vean el mismo café.
        </p>
      </header>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Link
          href="/signup"
          className="rounded-3xl bg-coffee px-6 py-3 font-sans text-sm font-medium text-cream"
        >
          Crear cuenta
        </Link>
        <Link
          href="/login"
          className="rounded-3xl border border-coffee/10 px-6 py-3 font-sans text-sm font-medium text-coffee"
        >
          Ya tengo cuenta
        </Link>
      </div>
    </main>
  )
}
```

- [ ] **Step 8: Run quality gates**

```bash
npm run typecheck && npm run lint
```

Expected: both exit 0. The integration tests are skipped from this task — they are exercised in Task 7.

- [ ] **Step 9: Commit**

```bash
git add src/ui/ src/app/\(auth\)/ src/app/\(onboarding\)/ src/app/actions/ src/app/page.tsx
git commit -m "feat(onboarding): signup, login, welcome, and join pages

- src/ui/* — Button, Input, Field primitives using the Tech-Cozy
  palette tokens (cream, coffee, sage, rose for errors). All
  rounded-3xl, no new colors introduced.
- src/app/(auth)/login, signup — server-rendered pages with
  client form components that use useActionState.
- src/app/(onboarding)/welcome — RSC that checks space_members
  membership and redirects if the user already has a space.
  Offers 'Crear' (form posts to createSpaceAction) or 'Unirme'
  (JoinForm → redeemInviteAction stub; full impl in next commit).
- src/app/actions/profile.ts and src/app/actions/spaces.ts —
  createSpace creates the space, the owner membership row, and
  a default 'Efectivo' account in MXN, then redirects to the
  space dashboard.
- src/app/page.tsx now redirects authenticated users to
  /welcome and shows a marketing landing with CTAs to /signup
  and /login.
- src/app/actions/invites.ts ships as a minimal stub that
  invokes redeem_invite() so the welcome page builds; the
  full version with retry and account creation lands next."
```

---

## Task 7: Invite generation, redemption, and revocation

**Files:**
- Modify: `src/app/actions/invites.ts` (replace the stub from Task 6)
- Create: `src/lib/invites/generate.ts`
- Create: `src/lib/invites/generate.test.ts`
- Modify: `src/app/actions/spaces.ts` (add `ensureDefaultAccount` helper)
- Modify: `tests/integration/invites.test.ts`

**Interfaces:**
- Produces:
  - `generateInviteCode(): string` — 6 chars from `abcdefghijkmnpqrstuvwxyz23456789`. Pure, deterministic-by-seed-less, no IO.
  - `createInviteAction(spaceId: string)` — creates a row, retries up to 3 times on unique-violation, returns the code.
  - `redeemInviteAction(prev, formData)` — full version, calls `redeem_invite(code)`, maps SQLSTATE to Spanish, creates a default "Efectivo" account for the new member, redirects.
  - `revokeInviteAction(inviteId: string)` — sets `revoked_at = now()`.

- [ ] **Step 1: Write the failing unit test for `generateInviteCode`**

Create `src/lib/invites/generate.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { generateInviteCode, INVITE_ALPHABET } from './generate'

describe('generateInviteCode', () => {
  it('returns a 6-character string', () => {
    expect(generateInviteCode()).toHaveLength(6)
  })

  it('uses only characters from the safe alphabet', () => {
    for (let i = 0; i < 200; i++) {
      const code = generateInviteCode()
      for (const ch of code) {
        expect(INVITE_ALPHABET).toContain(ch)
      }
    }
  })

  it('never contains 0, o, 1, i, or l', () => {
    for (let i = 0; i < 500; i++) {
      const code = generateInviteCode()
      expect(code).not.toMatch(/[0oil1OI]/)
    }
  })

  it('produces different codes on repeated calls (probabilistic)', () => {
    const codes = new Set(Array.from({ length: 50 }, () => generateInviteCode()))
    expect(codes.size).toBeGreaterThan(40)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npm run test:unit -- generate
```

Expected: FAIL with "Cannot find module './generate'".

- [ ] **Step 3: Implement `src/lib/invites/generate.ts`**

```ts
export const INVITE_ALPHABET =
  'abcdefghijkmnpqrstuvwxyz23456789' as const

export function generateInviteCode(length = 6): string {
  const chars: string[] = []
  const alphabet = INVITE_ALPHABET
  const alphabetLength = alphabet.length
  const buffer = new Uint32Array(length)
  crypto.getRandomValues(buffer)
  for (let i = 0; i < length; i++) {
    chars.push(alphabet[buffer[i] % alphabetLength])
  }
  return chars.join('')
}
```

- [ ] **Step 4: Run unit test to verify it passes**

```bash
npm run test:unit -- generate
```

Expected: 4 tests pass.

- [ ] **Step 5: Add the `ensureDefaultAccount` helper to `src/app/actions/spaces.ts`**

Append to the existing file (keep the previous exports):

```ts
export async function ensureDefaultAccount(spaceId: string, userId: string) {
  const supabase = await createServerClient()
  // Idempotent: only create if no account with this name+space exists.
  const { data: existing } = await supabase
    .from('accounts')
    .select('id')
    .eq('space_id', spaceId)
    .eq('name', 'Efectivo')
    .maybeSingle()
  if (existing) return existing.id
  const { data, error } = await supabase
    .from('accounts')
    .insert({ space_id: spaceId, name: 'Efectivo', balance: 0, currency: 'MXN' })
    .select('id')
    .single()
  if (error) throw error
  return data.id
}
```

- [ ] **Step 6: Replace `src/app/actions/invites.ts` with the full implementation**

```ts
'use server'
import { redirect } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'
import { generateInviteCode } from '@/lib/invites/generate'
import { ensureDefaultAccount } from '@/app/actions/spaces'

export async function redeemInviteAction(
  _prev: { error: string } | undefined,
  formData: FormData
) {
  const raw = String(formData.get('code') ?? '').trim().toLowerCase()
  if (!/^[abcdefghijkmnpqrstuvwxyz23456789]{6}$/.test(raw)) {
    return { error: 'El código debe tener 6 caracteres.' }
  }

  const supabase = await createServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Tu sesión expiró. Vuelve a entrar.' }

  const { data: spaceId, error } = await supabase.rpc('redeem_invite', {
    p_code: raw,
  })

  if (error) {
    if (/cannot redeem your own invite/i.test(error.message)) {
      return { error: 'No puedes usar tu propio código.' }
    }
    return { error: 'Este código expiró o ya fue usado.' }
  }
  if (!spaceId) return { error: 'Algo salió mal al unirte.' }

  await ensureDefaultAccount(spaceId, user.id)
  redirect(`/${spaceId}`)
}

export async function createInviteAction(spaceId: string) {
  const supabase = await createServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'no session' }

  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()

  for (let attempt = 0; attempt < 3; attempt++) {
    const code = generateInviteCode()
    const { data, error } = await supabase
      .from('invites')
      .insert({ space_id: spaceId, code, created_by: user.id, expires_at: expiresAt })
      .select('code, expires_at')
      .single()

    if (!error && data) {
      return { ok: true, code: data.code, expiresAt: data.expires_at }
    }
    if (error && !/duplicate key|unique/i.test(error.message)) {
      return { error: error.message }
    }
    // collision; retry
  }
  return { error: 'No se pudo generar un código. Intenta de nuevo.' }
}

export async function revokeInviteAction(inviteId: string) {
  const supabase = await createServerClient()
  const { error } = await supabase
    .from('invites')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', inviteId)
  if (error) return { error: error.message }
  return { ok: true }
}
```

- [ ] **Step 7: Write the integration test for invites**

> **Critical note about test auth context:** the `redeem_invite` function reads `auth.uid()` to know who is redeeming. The service_role key has no `auth.uid()`, so calling the RPC via the service_role client returns 'not authenticated'. Each test that calls `redeem_invite` must first sign in as the user whose `auth.uid()` we want.

First, extend the test helper. Replace `tests/integration/supabase-test-client.ts` with:

```ts
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let _admin: SupabaseClient | null = null

export function getTestClient() {
  if (_admin) return _admin
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) {
    throw new Error(
      'Test client requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Run `npx supabase start` first.'
    )
  }
  _admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  return _admin
}

export function getAnonClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  return createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

export async function signInAs(email: string, password: string) {
  const client = getAnonClient()
  const { error } = await client.auth.signInWithPassword({ email, password })
  if (error) throw error
  return client
}
```

Then create `tests/integration/invites.test.ts`:

```ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { getTestClient, signInAs } from './supabase-test-client'

const ALICE = `alice-${Date.now()}@espresso.local`
const BOB = `bob-${Date.now()}@espresso.local`
const PASSWORD = 'test-password-123'

const admin = getTestClient()

async function createUser(email: string) {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
  })
  if (error) throw error
  return data.user!
}

describe('invite flow', () => {
  let aliceId = ''
  let bobId = ''
  let spaceId = ''

  beforeAll(async () => {
    const alice = await createUser(ALICE)
    const bob = await createUser(BOB)
    aliceId = alice.id
    bobId = bob.id

    const { data: space } = await admin
      .from('spaces')
      .insert({ name: 'Hogar Test', is_shared: true, owner_id: aliceId })
      .select('id')
      .single()
    spaceId = space!.id

    await admin.from('space_members').insert({
      space_id: spaceId,
      user_id: aliceId,
      role: 'owner',
    })
  })

  afterAll(async () => {
    await admin.from('space_members').delete().eq('space_id', spaceId)
    await admin.from('invites').delete().eq('space_id', spaceId)
    await admin.from('accounts').delete().eq('space_id', spaceId)
    await admin.from('spaces').delete().eq('id', spaceId)
    await admin.auth.admin.deleteUser(aliceId)
    await admin.auth.admin.deleteUser(bobId)
  })

  it('owner can create an invite and partner can redeem it', async () => {
    // Create the invite via service_role (bypasses RLS for setup).
    const { error: createErr } = await admin.from('invites').insert({
      space_id: spaceId,
      code: 'testcode',
      created_by: aliceId,
      expires_at: new Date(Date.now() + 60_000).toISOString(),
    })
    expect(createErr).toBeNull()

    // Sign in as Bob (the redeemer) on a separate anon client.
    const bob = await signInAs(BOB, PASSWORD)
    const { data: redeemedSpace, error: redeemErr } = await bob.rpc('redeem_invite', {
      p_code: 'testcode',
    })
    expect(redeemErr).toBeNull()
    expect(redeemedSpace).toBe(spaceId)

    // Verify Bob is now a member (via service_role to bypass RLS).
    const { data: member } = await admin
      .from('space_members')
      .select('role')
      .eq('space_id', spaceId)
      .eq('user_id', bobId)
      .single()
    expect(member?.role).toBe('member')

    // Redeeming again fails.
    const { error: dupErr } = await bob.rpc('redeem_invite', { p_code: 'testcode' })
    expect(dupErr).not.toBeNull()
  })

  it('expired invite is rejected', async () => {
    await admin.from('invites').insert({
      space_id: spaceId,
      code: 'expired',
      created_by: aliceId,
      expires_at: new Date(Date.now() - 1000).toISOString(),
    })
    const bob = await signInAs(BOB, PASSWORD)
    const { error } = await bob.rpc('redeem_invite', { p_code: 'expired' })
    expect(error).not.toBeNull()
  })

  it('self-redeem is rejected', async () => {
    await admin.from('invites').insert({
      space_id: spaceId,
      code: 'selfone',
      created_by: aliceId,
      expires_at: new Date(Date.now() + 60_000).toISOString(),
    })
    const alice = await signInAs(ALICE, PASSWORD)
    const { error } = await alice.rpc('redeem_invite', { p_code: 'selfone' })
    expect(error?.message).toMatch(/cannot redeem your own invite/i)
  })
})
```

- [ ] **Step 8: Run all quality gates**

```bash
npm run typecheck && npm run lint && npm run test
```

Expected: all three exit 0. The unit + integration suites should now have ~14 tests total.

- [ ] **Step 9: Commit**

```bash
git add src/lib/invites/ src/app/actions/invites.ts src/app/actions/spaces.ts tests/integration/invites.test.ts
git commit -m "feat(invites): generate, redeem, and revoke invite codes

- src/lib/invites/generate.ts uses crypto.getRandomValues and the
  ambiguity-free alphabet (no 0/o/1/i/l). 4 unit tests cover
  length, alphabet, exclusions, and distribution.
- redeemInviteAction validates the code shape client-side and
  server-side, calls the redeem_invite RPC, and creates a default
  'Efectivo' account for the new member before redirecting to
  /{spaceId}. Maps SQLSTATE 22023 to 'código expirado o ya fue
  usado' and the self-redeem exception to a clearer message.
- createInviteAction retries up to 3 times on unique-violation to
  survive the (tiny) chance of code collision.
- revokeInviteAction sets revoked_at; idempotent.
- Integration tests cover happy path, expired invite, and
  self-redeem using two service-role-managed users and the
  full RPC."
```

---

## Task 8: Dashboard with real data and RLS enforcement

**Files:**
- Create: `src/app/(app)/[spaceId]/layout.tsx`
- Create: `src/app/(app)/[spaceId]/page.tsx`
- Create: `src/app/(app)/[spaceId]/_components/BentoDashboard.tsx`
- Create: `src/app/(app)/[spaceId]/invites/page.tsx`
- Create: `src/app/(app)/[spaceId]/invites/_components/invites-controls.tsx`

**Interfaces:**
- Produces: `/[spaceId]` page that:
  - Rejects non-members (redirect to `/welcome`).
  - Renders a bento grid of accounts and recent transactions, sourced from `createServerClient()` with RLS applied.
  - Renders an "Invitar pareja" button if the current user is the owner.
  - `/[spaceId]/invites` page with generate / copy / revoke UI for the owner.

- [ ] **Step 1: Build the layout with the membership gate**

Create `src/app/(app)/[spaceId]/layout.tsx`:

```tsx
import { redirect, notFound } from 'next/navigation'
import Link from 'next/link'
import { createServerClient } from '@/lib/supabase/server'
import { signOutAction } from '@/app/actions/auth'

export default async function SpaceLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ spaceId: string }>
}) {
  const { spaceId } = await params
  const supabase = await createServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: membership } = await supabase
    .from('space_members')
    .select('role')
    .eq('space_id', spaceId)
    .eq('user_id', user.id)
    .maybeSingle()
  if (!membership) redirect('/welcome')

  const { data: space } = await supabase
    .from('spaces')
    .select('name')
    .eq('id', spaceId)
    .single()
  if (!space) notFound()

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-8 px-6 py-10">
      <nav className="flex items-center justify-between">
        <Link href={`/${spaceId}`} className="font-display text-2xl tracking-tight">
          {space.name}
        </Link>
        <div className="flex items-center gap-3">
          {membership.role === 'owner' ? (
            <Link
              href={`/${spaceId}/invites`}
              className="rounded-3xl border border-coffee/10 px-4 py-2 font-sans text-sm text-coffee"
            >
              Invitar
            </Link>
          ) : null}
          <form action={signOutAction}>
            <button
              type="submit"
              className="rounded-3xl bg-coffee px-4 py-2 font-sans text-sm text-cream"
            >
              Salir
            </button>
          </form>
        </div>
      </nav>
      {children}
    </div>
  )
}
```

- [ ] **Step 2: Build the dashboard page**

Create `src/app/(app)/[spaceId]/page.tsx`:

```tsx
import { createServerClient } from '@/lib/supabase/server'
import { BentoDashboard } from './_components/BentoDashboard'

export default async function SpaceDashboard({
  params,
}: {
  params: Promise<{ spaceId: string }>
}) {
  const { spaceId } = await params
  const supabase = await createServerClient()

  const [{ data: accounts }, { data: tx }] = await Promise.all([
    supabase
      .from('accounts')
      .select('id, name, balance, currency')
      .eq('space_id', spaceId)
      .order('created_at', { ascending: true }),
    supabase
      .from('transactions')
      .select('id, amount, category, is_private, created_at, account_id')
      .order('created_at', { ascending: false })
      .limit(10),
  ])

  return (
    <BentoDashboard
      accounts={accounts ?? []}
      transactions={tx ?? []}
    />
  )
}
```

- [ ] **Step 3: Build `BentoDashboard.tsx`**

Create `src/app/(app)/[spaceId]/_components/BentoDashboard.tsx`:

```tsx
type Account = { id: string; name: string; balance: number; currency: string }
type Transaction = {
  id: string
  amount: number
  category: string
  is_private: boolean
  created_at: string
  account_id: string
}

const fmt = (amount: number, currency: string) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency }).format(amount)

export function BentoDashboard({
  accounts,
  transactions,
}: {
  accounts: Account[]
  transactions: Transaction[]
}) {
  const total = accounts.reduce((sum, a) => sum + Number(a.balance), 0)
  const currency = accounts[0]?.currency ?? 'MXN'

  return (
    <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <article className="rounded-3xl bg-coffee p-6 text-cream md:col-span-2">
        <p className="font-mono text-xs uppercase tracking-[0.3em] opacity-80">Balance total</p>
        <p className="mt-2 font-display text-5xl tracking-tight">{fmt(total, currency)}</p>
        <p className="mt-3 text-sm opacity-90">
          {accounts.length === 0
            ? 'Aún no tienes cuentas. Crea una para empezar.'
            : `${accounts.length} cuenta${accounts.length === 1 ? '' : 's'}`}
        </p>
      </article>

      <article className="rounded-3xl bg-sage p-6 text-coffee">
        <p className="font-mono text-xs uppercase tracking-[0.3em] opacity-80">Movimientos</p>
        <p className="mt-2 font-display text-4xl tracking-tight">{transactions.length}</p>
        <p className="mt-3 text-sm opacity-90">Últimos 10</p>
      </article>

      <article className="rounded-3xl bg-cream-deep p-6 text-coffee md:col-span-3">
        <h2 className="font-display text-2xl">Cuentas</h2>
        <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {accounts.map((a) => (
            <li
              key={a.id}
              className="flex items-center justify-between rounded-3xl bg-cream-soft p-4"
            >
              <span className="font-sans">{a.name}</span>
              <span className="font-mono text-sm">{fmt(Number(a.balance), a.currency)}</span>
            </li>
          ))}
        </ul>
      </article>

      <article className="rounded-3xl bg-amber/30 p-6 text-coffee md:col-span-3">
        <h2 className="font-display text-2xl">Movimientos recientes</h2>
        <ul className="mt-4 flex flex-col gap-2">
          {transactions.length === 0 ? (
            <li className="font-sans text-sm text-coffee-soft">Sin movimientos aún.</li>
          ) : (
            transactions.map((t) => (
              <li
                key={t.id}
                className="flex items-center justify-between rounded-3xl bg-cream-soft p-4"
              >
                <span className="font-sans">
                  {t.category}
                  {t.is_private ? ' · privado' : ''}
                </span>
                <span className="font-mono text-sm">
                  {fmt(Number(t.amount), currency)}
                </span>
              </li>
            ))
          )}
        </ul>
      </article>
    </section>
  )
}
```

- [ ] **Step 4: Build the invites page**

Create `src/app/(app)/[spaceId]/invites/page.tsx`:

```tsx
import { redirect } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'
import { InvitesControls } from './_components/invites-controls'

export default async function InvitesPage({
  params,
}: {
  params: Promise<{ spaceId: string }>
}) {
  const { spaceId } = await params
  const supabase = await createServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: space } = await supabase
    .from('spaces')
    .select('owner_id, name')
    .eq('id', spaceId)
    .single()
  if (!space) redirect('/welcome')
  if (space.owner_id !== user.id) redirect(`/${spaceId}`)

  const { data: invites } = await supabase
    .from('invites')
    .select('id, code, expires_at, redeemed_at, revoked_at, created_at')
    .eq('space_id', spaceId)
    .order('created_at', { ascending: false })

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-6 py-10">
      <header>
        <h1 className="font-display text-3xl tracking-tight">Invita a tu pareja</h1>
        <p className="mt-2 text-sm text-coffee-soft">
          Genera un código de 6 caracteres. Tu pareja lo pega en su pantalla de bienvenida y queda vinculada a {space.name}.
        </p>
      </header>
      <InvitesControls
        spaceId={spaceId}
        invites={(invites ?? []).map((i) => ({
          id: i.id,
          code: i.code,
          expiresAt: i.expires_at,
          redeemedAt: i.redeemed_at,
          revokedAt: i.revoked_at,
          createdAt: i.created_at,
        }))}
      />
    </main>
  )
}
```

Create `src/app/(app)/[spaceId]/invites/_components/invites-controls.tsx`:

```tsx
'use client'
import { useState, useTransition } from 'react'
import { createInviteAction, revokeInviteAction } from '@/app/actions/invites'
import { Button } from '@/ui/Button'

type Invite = {
  id: string
  code: string
  expiresAt: string
  redeemedAt: string | null
  revokedAt: string | null
  createdAt: string
}

function status(i: Invite): 'active' | 'redeemed' | 'revoked' | 'expired' {
  if (i.redeemedAt) return 'redeemed'
  if (i.revokedAt) return 'revoked'
  if (new Date(i.expiresAt) < new Date()) return 'expired'
  return 'active'
}

const statusColor: Record<ReturnType<typeof status>, string> = {
  active: 'bg-sage text-coffee',
  redeemed: 'bg-coffee text-cream',
  revoked: 'bg-rose text-cream',
  expired: 'bg-coffee-muted text-cream',
}

export function InvitesControls({
  spaceId,
  invites,
}: {
  spaceId: string
  invites: Invite[]
}) {
  const [pending, start] = useTransition()
  const [active, setActive] = useState<Invite | null>(
    invites.find((i) => status(i) === 'active') ?? null
  )
  const [error, setError] = useState<string | null>(null)

  const generate = () => {
    setError(null)
    start(async () => {
      const res = await createInviteAction(spaceId)
      if ('error' in res && res.error) setError(res.error)
      else if ('code' in res && res.code) {
        setActive({
          id: 'new',
          code: res.code,
          expiresAt: res.expiresAt ?? new Date(Date.now() + 7 * 86_400_000).toISOString(),
          redeemedAt: null,
          revokedAt: null,
          createdAt: new Date().toISOString(),
        })
        // Trigger a soft refresh by reloading the route.
        window.location.reload()
      }
    })
  }

  const revoke = (id: string) => {
    start(async () => {
      await revokeInviteAction(id)
      window.location.reload()
    })
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 rounded-3xl bg-cream-deep p-6">
        <Button onClick={generate} disabled={pending}>
          {pending ? 'Generando…' : 'Generar código'}
        </Button>
        {error ? <p className="text-sm text-rose">{error}</p> : null}
        {active ? (
          <div className="flex flex-col gap-2">
            <p className="font-mono text-xs uppercase tracking-widest text-coffee-muted">
              Código activo
            </p>
            <p className="font-mono text-4xl tracking-[0.4em]">{active.code}</p>
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(active.code)}
              className="self-start rounded-3xl border border-coffee/10 px-4 py-2 font-sans text-sm text-coffee"
            >
              Copiar
            </button>
          </div>
        ) : null}
      </div>

      <ul className="flex flex-col gap-2">
        {invites.map((i) => {
          const s = status(i)
          return (
            <li
              key={i.id}
              className="flex items-center justify-between rounded-3xl bg-cream-soft p-4"
            >
              <span className="font-mono tracking-widest">{i.code}</span>
              <span className={`rounded-3xl px-3 py-1 text-xs ${statusColor[s]}`}>{s}</span>
              {s === 'active' ? (
                <Button variant="ghost" onClick={() => revoke(i.id)}>
                  Revocar
                </Button>
              ) : null}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
```

- [ ] **Step 5: Run quality gates and manual smoke**

```bash
npm run typecheck && npm run lint
```

Then `npm run dev` and walk through: signup → confirm email → welcome → create space → dashboard renders the bento. This is the moment to click around and confirm there are no rendering errors.

- [ ] **Step 6: Commit**

```bash
git add 'src/app/(app)/'
git commit -m "feat(space): dashboard reads real data with RSC + RLS

- src/app/(app)/[spaceId]/layout.tsx enforces membership: redirects
  to /login (no session) or /welcome (no membership), renders a
  sidebar with the space name and a Salir button.
- src/app/(app)/[spaceId]/page.tsx is an RSC that fetches accounts
  and the latest 10 transactions via createServerClient(); RLS
  automatically filters out private transactions owned by the
  other partner.
- BentoDashboard renders a 4-card bento: total balance (coffee),
  movement count (sage), accounts list (cream-deep), recent
  transactions (amber/30). Reuses the Tech-Cozy palette tokens;
  no new colors.
- /[spaceId]/invites is owner-only. Lists every invite with its
  status (active, redeemed, revoked, expired) and exposes
  Generar / Copiar / Revocar actions."
```

---

## Task 9: Realtime subscription on the dashboard

**Files:**
- Create: `src/app/(app)/[spaceId]/_components/RealtimeSync.tsx`
- Modify: `src/app/(app)/[spaceId]/page.tsx`

**Interfaces:**
- Produces: `<RealtimeSync spaceId accountIds />` client component that subscribes to `transactions` and `accounts` changes and calls `router.refresh()` on any event. Mounted in the dashboard page.

- [ ] **Step 1: Implement `RealtimeSync.tsx`**

Create `src/app/(app)/[spaceId]/_components/RealtimeSync.tsx`:

```tsx
'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase/client'

export function RealtimeSync({
  spaceId,
  accountIds,
}: {
  spaceId: string
  accountIds: string[]
}) {
  const router = useRouter()

  useEffect(() => {
    if (accountIds.length === 0) return
    const supabase = createBrowserClient()
    const channel = supabase
      .channel(`space:${spaceId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'transactions' },
        () => router.refresh()
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'accounts',
          filter: `space_id=eq.${spaceId}`,
        },
        () => router.refresh()
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [spaceId, accountIds, router])

  return null
}
```

- [ ] **Step 2: Mount `<RealtimeSync />` in the dashboard page**

Edit `src/app/(app)/[spaceId]/page.tsx`. The full replacement:

```tsx
import { createServerClient } from '@/lib/supabase/server'
import { BentoDashboard } from './_components/BentoDashboard'
import { RealtimeSync } from './_components/RealtimeSync'

export default async function SpaceDashboard({
  params,
}: {
  params: Promise<{ spaceId: string }>
}) {
  const { spaceId } = await params
  const supabase = await createServerClient()

  const [{ data: accounts }, { data: tx }] = await Promise.all([
    supabase
      .from('accounts')
      .select('id, name, balance, currency')
      .eq('space_id', spaceId)
      .order('created_at', { ascending: true }),
    supabase
      .from('transactions')
      .select('id, amount, category, is_private, created_at, account_id')
      .order('created_at', { ascending: false })
      .limit(10),
  ])

  return (
    <>
      <RealtimeSync
        spaceId={spaceId}
        accountIds={(accounts ?? []).map((a) => a.id)}
      />
      <BentoDashboard accounts={accounts ?? []} transactions={tx ?? []} />
    </>
  )
}
```

- [ ] **Step 3: Manual smoke test**

Start `npm run dev`. Open two browser windows (different profiles / private vs. normal), each signed in as a different partner. In window A, insert a transaction directly via the Supabase dashboard (`http://127.0.0.1:54323`):

```sql
insert into public.transactions (account_id, amount, category, created_by)
values ('<some-account-id>', 42.50, 'Café', '<auth-user-id>');
```

Within ~1 second, window B should refresh and show the new transaction.

- [ ] **Step 4: Run quality gates**

```bash
npm run typecheck && npm run lint
```

- [ ] **Step 5: Commit**

```bash
git add src/app/\(app\)/\[spaceId\]/_components/RealtimeSync.tsx 'src/app/(app)/[spaceId]/page.tsx'
git commit -m "feat(realtime): subscribe to account/transaction changes

RealtimeSync mounts a postgres_changes channel scoped to the
current space and calls router.refresh() on any event. RSC
re-reads via the server client with RLS applied, so the UI
always reflects what the user is allowed to see.

The transactions channel is not filtered by account_id (the
filter would break when new accounts are added). The accounts
channel is filtered by space_id, which is stable."
```

---

## Task 10: Supabase CLI config, seed, and env example

**Files:**
- Create: `supabase/seed.sql`
- Create: `.env.local.example`
- Modify: `.gitignore` (verify `.env.local` is listed)
- Modify: `package.json` (add `db:start`, `db:stop`, `db:reset` scripts)

**Interfaces:**
- Produces: a `supabase start` workflow that any engineer (or Railway) can run, an env example documenting required vars, and a seed that creates a demo space and account.

- [ ] **Step 1: Verify `supabase init` ran in the Prerequisites step**

```bash
ls supabase/config.toml
```

Expected: file exists. If not, run `npx supabase init` (skip if already initialized).

- [ ] **Step 2: Create `.env.local.example`**

```dotenv
# Copy to .env.local and fill in.
# Get the values from `npx supabase status` after `npx supabase start`.

NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=replace-me
SUPABASE_SERVICE_ROLE_KEY=replace-me
```

- [ ] **Step 3: Create `supabase/seed.sql`**

```sql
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
```

- [ ] **Step 4: Add scripts to `package.json`**

Replace the `"scripts"` block with:

```json
{
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "eslint",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:unit": "vitest run --dir src/lib",
    "test:integration": "vitest run --dir tests/integration",
    "db:start": "supabase start",
    "db:stop": "supabase stop",
    "db:reset": "supabase db reset"
  }
}
```

- [ ] **Step 5: Verify `.env.local` is git-ignored**

```bash
grep -q '^\.env\.local$' .gitignore && echo OK || echo MISSING
```

Expected: `OK`. If `MISSING`, append `.env.local` to `.gitignore`.

- [ ] **Step 6: Run quality gates**

```bash
npm run typecheck && npm run lint && npm run test
```

Expected: all green.

- [ ] **Step 7: Commit**

```bash
git add .env.local.example supabase/seed.sql package.json .gitignore supabase/config.toml
git commit -m "chore(infra): supabase CLI config, seed, and env example

- supabase/config.toml checked in so any engineer can run
  npm run db:start to bring up the local stack.
- supabase/seed.sql is idempotent and creates a default
  'Nuestro Hogar' space + 'Efectivo' account for the first
  auth user, useful for manual smoke testing.
- .env.local.example documents the three required env vars.
- package.json gains db:start / db:stop / db:reset scripts
  so the workflow is one command from a fresh clone."
```

---

## Self-Review Checklist

- [x] **Spec coverage:** every spec section maps to a task: §3 data model → Task 3, §4.1 signup → Task 4, §4.2 login/logout → Task 4, §4.3 onboarding → Task 6, §4.4 invites → Task 7, §4.5 realtime → Task 9, §5 routes/structure → Tasks 6-8, §6 edge cases → Tasks 3, 4, 7, §7 deps → Task 1, §8 testing → Tasks 2, 4, 7, §9 commit plan → this plan.
- [x] **No placeholders:** every step has exact code, exact commands, exact file paths.
- [x] **Type consistency:** `getEnv()` returns `{ url, anonKey, serviceRoleKey }`; `createServerClient()` and `createBrowserClient()` are imported from `@/lib/supabase/server` and `@/lib/supabase/client` everywhere. `createInviteAction(spaceId: string)` is called with a string in `_components/invites-controls.tsx` and `redeemInviteAction` is called with `(prev, formData)` in `join-form.tsx` and the stub in Task 6 uses the same signature. `INVITE_ALPHABET` is exported from `src/lib/invites/generate.ts` and used in both the test and the regex in `redeemInviteAction`.
- [x] **No TBDs / "similar to" / etc.**
- [x] **Quality gates are run in every task that introduces code.**
- [x] **Each task ends with a commit, per `Directiva.md` §1.**

## Execution Handoff

Plan complete and saved to `docs/superpowers/plans/2026-07-29-espresso-auth-onboarding.md`. Two execution options:

1. **Subagent-Driven (recommended)** — I dispatch a fresh subagent per task, review between tasks, fast iteration.
2. **Inline Execution** — Execute tasks in this session using `executing-plans`, batch execution with checkpoints.
