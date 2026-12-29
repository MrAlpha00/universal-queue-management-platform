-- ============================================================================
-- TokenFlow - READ-ONLY diagnostic: where is pgcrypto installed?
-- ============================================================================
-- Run this in the Supabase SQL Editor (Dashboard > SQL Editor > New query).
-- Every statement below is a SELECT; nothing is created, altered or deleted.
--
-- Purpose: booking confirmation fails with
--   "function gen_random_bytes(integer) does not exist"
-- The SECURITY DEFINER booking functions run with
--   SET search_path = public, pg_temp
-- so pgcrypto only resolves if it lives in `public` (or pg_temp/pg_catalog).
-- On Supabase, pgcrypto normally lives in the `extensions` schema, which is
-- invisible to those functions - hence the failure. Migration
-- 0010_fix_pgcrypto_schema.sql fixes this by schema-qualifying the calls as
-- extensions.gen_random_bytes(...) / extensions.digest(...). It also guards
-- itself: if the queries below show a different schema, adjust `extensions.`
-- in 0010 to the schema shown here before applying it.
--
-- Expected (healthy Supabase) results:
--   Query 1: one row, extension_schema = extensions
--   Query 2: gen_random_bytes + digest rows under schema `extensions`
--   Query 3: the four booking functions with search_path = public, pg_temp
--   Query 4: returns a row (no error) once pgcrypto is reachable as shown
-- ============================================================================

-- Query 1: which schema is the pgcrypto extension installed in?
select
    e.extname,
    n.nspname as extension_schema
from pg_extension e
join pg_namespace n
    on n.oid = e.extnamespace
where e.extname = 'pgcrypto';

-- Query 2: where do gen_random_bytes(integer) and digest(bytea/text, text) live?
-- (empty result = pgcrypto is genuinely missing, not just invisible)
select
    n.nspname as schema,
    p.proname as function_name,
    pg_get_function_identity_arguments(p.oid) as arguments
from pg_proc p
join pg_namespace n
    on n.oid = p.pronamespace
where p.proname in ('gen_random_bytes', 'digest')
order by n.nspname, p.proname, arguments;

-- Query 3: current search_path locked onto each affected function
-- (confirms why unqualified pgcrypto calls fail inside them)
select
    n.nspname as schema,
    p.proname as function_name,
    p.proconfig as function_config
from pg_proc p
join pg_namespace n
    on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    '_insert_booking_internal',
    'verify_qr',
    'reissue_qr',
    'reissue_qr_for_staff'
  )
order by p.proname;

-- Query 4: live probe of the qualified calls used by migration 0010.
-- Errors with "schema extensions does not exist" / "function ... does not
-- exist" if pgcrypto is somewhere else (or missing entirely) - that error
-- is expected diagnostic output, it changes nothing.
select
    encode(extensions.gen_random_bytes(24), 'hex') is not null as gen_random_bytes_ok,
    encode(extensions.digest('tokenflow-pgcrypto-check', 'sha256'), 'hex') is not null as digest_ok;
