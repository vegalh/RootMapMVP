-- Ask RootMap's daily limit (PRD.md F5, DESIGN.md "Table public.suggestion_requests").
-- One row per request: a hashed visitor (SHA-256 of the network address and a salt the Vercel function keeps) and a
-- time. No question, child or answer is stored. Rows older than 2 days are removed on every call.
-- RLS is on with no policies: nobody reads or writes the table through the API. The only way in is
-- take_suggestion_slot(), which the Vercel function calls with the publishable key before each model call.

create table public.suggestion_requests (
  id bigint generated always as identity primary key,
  visitor text not null check (visitor ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
create index suggestion_requests_visitor_time on public.suggestion_requests (visitor, created_at);

alter table public.suggestion_requests enable row level security;
revoke all on public.suggestion_requests from public, anon, authenticated;

-- True and one more row when the visitor has fewer than 20 requests since midnight UTC; false otherwise.
create or replace function public.take_suggestion_slot(p_visitor text)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  used integer;
begin
  if p_visitor is null or p_visitor !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid visitor' using errcode = '22023';
  end if;
  delete from public.suggestion_requests where created_at < now() - interval '2 days';
  -- One visitor's calls are counted one at a time, so two at once can't both take the 20th slot.
  perform pg_advisory_xact_lock(hashtext('suggestion:' || p_visitor));
  select count(*) into used from public.suggestion_requests
    where visitor = p_visitor and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc';
  if used >= 20 then
    return false;
  end if;
  insert into public.suggestion_requests (visitor) values (p_visitor);
  return true;
end;
$$;

revoke all on function public.take_suggestion_slot(text) from public;
grant execute on function public.take_suggestion_slot(text) to anon, authenticated;
