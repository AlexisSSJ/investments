-- Espresso — grant table/sequence access to standard Supabase roles.
-- Both earlier migrations create tables with RLS enabled but no GRANTs.
-- The Supabase cloud default for `auto_expose_new_tables` is now
-- "not exposed", so tables created in this repo need explicit GRANTs
-- for the service_role, anon, and authenticated roles to be queryable
-- from server code, RSC reads, and integration tests.
--
-- This migration grants on all EXISTING tables/sequences and sets the
-- default privilege for FUTURE tables/sequences created in the public
-- schema. RLS still applies for non-service_role callers.

grant usage on schema public to service_role, anon, authenticated;

grant select, insert, update, delete
  on all tables in schema public
  to service_role, anon, authenticated;

grant usage, select
  on all sequences in schema public
  to service_role, anon, authenticated;

alter default privileges in schema public
  grant select, insert, update, delete on tables
  to service_role, anon, authenticated;

alter default privileges in schema public
  grant usage, select on sequences
  to service_role, anon, authenticated;
