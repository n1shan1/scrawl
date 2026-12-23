-- Notes, where each line came from, open questions, and limits on AI use.

alter table quote add column notes text not null default '' check (length(notes) <= 4000);
alter table quote add column questions text[] not null default '{}' check (cardinality(questions) <= 12);
alter table quote_line add column source text not null default '' check (length(source) <= 300);
alter table quote_line add column reason text not null default '' check (length(reason) <= 200);

create or replace function save_quote(p_id uuid, p_version int, p jsonb) returns int language plpgsql security definer set search_path = ''
as $$
declare q public.quote := public.lock_draft(p_id, p_version); v_lead public.lead;
begin
  if jsonb_array_length(p -> 'lines') > 60 then raise exception 'too_many'; end if;
  if exists (
    select 1 from jsonb_array_elements(p -> 'lines') x
    where x ->> 'priceItemId' is not null and not exists (
      select 1 from public.price_item i where i.id = (x ->> 'priceItemId')::uuid and i.owner_id = q.owner_id
    )
  ) then raise exception 'bad_item'; end if;

  update public.lead set service = p ->> 'service' where id = q.lead_id returning * into v_lead;
  update public.customer set name = p ->> 'customerName', phone = p ->> 'phone', email = p ->> 'email', address = p ->> 'address'
  where id = v_lead.customer_id;
  update public.quote set scope = p ->> 'scope', assumptions = p ->> 'assumptions', valid_until = (p ->> 'validUntil')::date,
    tax_bp = (p ->> 'taxBp')::int, notes = coalesce(p ->> 'notes', ''),
    questions = array(select jsonb_array_elements_text(coalesce(p -> 'questions', '[]'))),
    version = version + 1, updated_at = now()
  where id = q.id;

  delete from public.quote_line where quote_id = q.id;
  -- Name, unit and price come from the price list, never from the request.
  insert into public.quote_line (owner_id, quote_id, position, price_item_id, description, note, unit, quantity, unit_price_cents, source, reason)
  select q.owner_id, q.id, x.n, i.id, coalesce(i.name, x.line ->> 'description'), x.line ->> 'note',
    coalesce(i.unit, x.line ->> 'unit'), (x.line ->> 'quantityHundredths')::int / 100.0, i.unit_price_cents,
    coalesce(x.line ->> 'source', ''), coalesce(x.line ->> 'reason', '')
  from jsonb_array_elements(p -> 'lines') with ordinality x (line, n)
  left join public.price_item i on i.id = (x.line ->> 'priceItemId')::uuid;

  perform public.recalculate(q.id);
  return q.version + 1;
end $$;

-- As before, and open questions must be dealt with first.
create or replace function approve_quote(p_id uuid, p_version int, p_total bigint) returns void language plpgsql security definer set search_path = ''
as $$
declare q public.quote := public.lock_draft(p_id, p_version);
begin
  if q.total_cents <> p_total then raise exception 'total_changed'; end if;
  if q.valid_until < public.business_today() then raise exception 'expired'; end if;
  if cardinality(q.questions) > 0 or not exists (
    select 1 from public.lead l join public.customer c on c.id = l.customer_id where l.id = q.lead_id and btrim(c.name) <> ''
  ) or not exists (select 1 from public.quote_line where quote_id = q.id)
    or exists (select 1 from public.quote_line where quote_id = q.id and total_cents is null)
  then raise exception 'incomplete'; end if;
  update public.quote set status = 'approved', approved_at = now(), updated_at = now(), version = version + 1 where id = q.id;
  update public.lead set status = 'quoted' where id = q.lead_id;
  insert into public.activity (owner_id, quote_id, action, total_cents) values (q.owner_id, q.id, 'approved', q.total_cents);
end $$;

-- One row per AI request. Rows outlive the demo, so deleting a demo can't free up the budget.
create table ai_use (
  id bigint generated always as identity primary key,
  owner_id uuid references auth.users on delete set null,
  cost_micros bigint not null check (cost_micros >= 0), -- Millionths of a US dollar.
  created_at timestamptz not null default now()
);
create index on ai_use (created_at);
create index on ai_use (owner_id);
alter table ai_use enable row level security;
revoke all on ai_use from anon, authenticated;

-- Sets aside the most a request could cost before it is sent. Returns its ID, or which limit was reached.
create function begin_ai_use(p_owner uuid, p_reserve bigint, p_owner_limit int, p_day_limit int, p_month_cap bigint)
returns table (id bigint, refused text) language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('ai_use')); -- Requests at the same moment can't slip past together.
  if (select count(*) from public.ai_use u where u.owner_id = p_owner) >= p_owner_limit then
    return query select null::bigint, 'owner';
  elsif (select count(*) from public.ai_use u where u.created_at > now() - interval '1 day') >= p_day_limit then
    return query select null::bigint, 'day';
  elsif (select coalesce(sum(u.cost_micros), 0) from public.ai_use u where u.created_at >= date_trunc('month', now())) + p_reserve > p_month_cap then
    return query select null::bigint, 'month';
  else
    return query insert into public.ai_use as u (owner_id, cost_micros) values (p_owner, p_reserve) returning u.id, null::text;
  end if;
end $$;

-- Swaps the amount set aside for the real cost.
create function finish_ai_use(p_id bigint, p_cost bigint) returns void language sql security definer set search_path = ''
as $$ update public.ai_use set cost_micros = p_cost where id = p_id $$;

revoke execute on function begin_ai_use(uuid, bigint, int, int, bigint), finish_ai_use(bigint, bigint) from public, anon, authenticated;
grant execute on function begin_ai_use(uuid, bigint, int, int, bigint), finish_ai_use(bigint, bigint) to service_role;

-- The demo gains a quote that has only rough notes.
alter function start_demo() rename to add_demo_quotes;
revoke execute on function add_demo_quotes() from authenticated;

create function start_demo() returns void language plpgsql security definer set search_path = ''
as $$
declare me uuid := auth.uid(); c uuid; l uuid; q uuid;
begin
  if me is null then raise exception 'not_found'; end if;
  perform pg_advisory_xact_lock(hashtext(me::text));
  if exists (select 1 from public.price_item where owner_id = me) then return; end if;
  perform public.add_demo_quotes();
  insert into public.customer (owner_id, name, phone, email, address, contact_consent)
  values (me, 'Ellen Voss', '+1 614-555-0196', 'ellen.voss@example.com', '1180 Wicklow Rd, Columbus, OH', true) returning id into c;
  insert into public.lead (owner_id, customer_id, service, status) values (me, c, 'Leak by the side wall', 'contacted') returning id into l;
  insert into public.quote (owner_id, lead_id, number, valid_until, notes)
  values (me, l, 1016, public.business_today() + 30, 'replace flashing, about 20 ft, two damaged shingles, steep roof') returning id into q;
  insert into public.activity (owner_id, quote_id, action) values (me, q, 'created');
end $$;
revoke execute on function start_demo() from public, anon;
grant execute on function start_demo() to authenticated;
