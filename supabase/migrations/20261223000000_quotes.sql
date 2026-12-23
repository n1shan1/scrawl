-- Quotes for one roofing company. Each demo visitor is an anonymous user with a private copy of the data.
-- The database works out every price and total. The app can only send items and quantities.

create table customer (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  name text not null default '' check (length(name) <= 120),
  phone text not null default '' check (length(phone) <= 40),
  email text not null default '' check (length(email) <= 200),
  address text not null default '' check (length(address) <= 300),
  contact_consent boolean not null default false,
  created_at timestamptz not null default now()
);

create table lead (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  customer_id uuid not null references customer on delete cascade,
  source text not null default 'manual',
  service text not null default '' check (length(service) <= 120),
  urgency text not null default 'normal' check (urgency in ('normal', 'urgent')),
  status text not null default 'new' check (status in ('new', 'contacted', 'booked', 'quoted', 'won', 'lost')),
  created_at timestamptz not null default now(),
  first_reply_at timestamptz
);

create table price_item (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  category text not null check (length(category) between 1 and 40),
  name text not null check (length(btrim(name)) between 1 and 120),
  unit text not null check (unit in ('each', 'linear ft', 'sq ft', 'square', 'sheet', 'hour', 'day', 'job')),
  unit_price_cents int not null check (unit_price_cents between 1 and 10000000),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index price_item_name on price_item (owner_id, lower(btrim(name))) where active;

create table quote (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  lead_id uuid not null unique references lead on delete cascade,
  number int not null,
  status text not null default 'draft' check (status in ('draft', 'approved')),
  scope text not null default '' check (length(scope) <= 2000),
  assumptions text not null default '' check (length(assumptions) <= 2000),
  valid_until date not null,
  tax_bp int not null default 0 check (tax_bp between 0 and 2500), -- 7.5% is 750.
  subtotal_cents bigint not null default 0,
  tax_cents bigint not null default 0,
  total_cents bigint not null default 0,
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  approved_at timestamptz,
  unique (owner_id, number)
);

create table quote_line (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  quote_id uuid not null references quote on delete cascade,
  position int not null,
  price_item_id uuid references price_item, -- Empty means the line needs a price.
  description text not null check (length(description) <= 120),
  note text not null default '' check (length(note) <= 200),
  unit text not null,
  quantity numeric(8, 2) check (quantity > 0), -- Empty means the line needs a quantity.
  unit_price_cents int,
  total_cents bigint generated always as (round(quantity * unit_price_cents)::bigint) stored,
  check ((price_item_id is null) = (unit_price_cents is null)),
  unique (quote_id, position)
);
create index on quote_line (price_item_id);

create table activity (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users on delete cascade,
  quote_id uuid not null references quote on delete cascade,
  action text not null,
  actor text not null default 'owner',
  total_cents bigint,
  created_at timestamptz not null default now()
);
create index on activity (quote_id);

-- Access: people read their own rows. Quotes change only through the functions below.
alter table customer enable row level security;
alter table lead enable row level security;
alter table price_item enable row level security;
alter table quote enable row level security;
alter table quote_line enable row level security;
alter table activity enable row level security;

create policy own on customer for select to authenticated using (owner_id = (select auth.uid()));
create policy own on lead for select to authenticated using (owner_id = (select auth.uid()));
create policy own on quote for select to authenticated using (owner_id = (select auth.uid()));
create policy own on quote_line for select to authenticated using (owner_id = (select auth.uid()));
create policy own on activity for select to authenticated using (owner_id = (select auth.uid()));
create policy own on price_item for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

revoke all on customer, lead, price_item, quote, quote_line, activity from anon, authenticated;
grant select on customer, lead, price_item, quote, quote_line, activity to authenticated;
grant insert (category, name, unit, unit_price_cents) on price_item to authenticated;
-- The unit is fixed: changing it would change what existing quantities mean.
grant update (category, name, unit_price_cents, active) on price_item to authenticated;

create function business_today() returns date language sql stable set search_path = ''
as $$ select (now() at time zone 'America/New_York')::date $$;

create function recalculate(p_quote uuid) returns void language sql set search_path = ''
as $$
  update public.quote q set subtotal_cents = t.subtotal, tax_cents = t.tax, total_cents = t.subtotal + t.tax
  from (
    select s.subtotal, round(s.subtotal * q2.tax_bp / 10000.0)::bigint as tax
    from public.quote q2, lateral (
      select coalesce(sum(l.total_cents), 0)::bigint as subtotal from public.quote_line l where l.quote_id = q2.id
    ) s where q2.id = p_quote
  ) t
  where q.id = p_quote;
$$;

-- Draft quotes follow the price list. Approved quotes keep the prices they were approved with.
create function follow_price_list() returns trigger language plpgsql security definer set search_path = ''
as $$
declare q uuid;
begin
  for q in
    select distinct l.quote_id from public.quote_line l join public.quote on quote.id = l.quote_id
    where l.price_item_id = new.id and quote.status = 'draft'
  loop
    perform 1 from public.quote where id = q and status = 'draft' for update;
    if found then
      update public.quote_line set description = new.name, unit_price_cents = new.unit_price_cents
      where quote_id = q and price_item_id = new.id;
      perform public.recalculate(q);
    end if;
  end loop;
  return null;
end $$;
create trigger follow_price_list after update of name, unit_price_cents on price_item
  for each row when (old.name is distinct from new.name or old.unit_price_cents is distinct from new.unit_price_cents)
  execute function follow_price_list();

create function limit_price_items() returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if (select count(*) from public.price_item where owner_id = new.owner_id) >= 300 then raise exception 'too_many'; end if;
  return new;
end $$;
create trigger limit_price_items before insert on price_item for each row execute function limit_price_items();

create function create_quote() returns uuid language plpgsql security definer set search_path = ''
as $$
declare me uuid := auth.uid(); c uuid; l uuid; q uuid;
begin
  if me is null then raise exception 'not_found'; end if;
  perform pg_advisory_xact_lock(hashtext(me::text)); -- Two at once must not share a number.
  if (select count(*) from public.quote where owner_id = me) >= 200 then raise exception 'too_many'; end if;
  insert into public.customer (owner_id) values (me) returning id into c;
  insert into public.lead (owner_id, customer_id) values (me, c) returning id into l;
  insert into public.quote (owner_id, lead_id, number, valid_until)
  values (me, l, (select coalesce(max(number), 1000) + 1 from public.quote where owner_id = me), public.business_today() + 30)
  returning id into q;
  insert into public.activity (owner_id, quote_id, action) values (me, q, 'created');
  return q;
end $$;

-- Returns the caller's quote, locked, or explains why it cannot be changed.
create function lock_draft(p_id uuid, p_version int) returns public.quote language plpgsql set search_path = ''
as $$
declare q public.quote;
begin
  select * into q from public.quote where id = p_id and owner_id = auth.uid() for update;
  if q.id is null then raise exception 'not_found'; end if;
  if q.status <> 'draft' then raise exception 'locked'; end if;
  if q.version <> p_version then raise exception 'conflict'; end if;
  return q;
end $$;

create function save_quote(p_id uuid, p_version int, p jsonb) returns int language plpgsql security definer set search_path = ''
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
    tax_bp = (p ->> 'taxBp')::int, version = version + 1, updated_at = now()
  where id = q.id;

  delete from public.quote_line where quote_id = q.id;
  -- Name, unit and price come from the price list, never from the request.
  insert into public.quote_line (owner_id, quote_id, position, price_item_id, description, note, unit, quantity, unit_price_cents)
  select q.owner_id, q.id, x.n, i.id, coalesce(i.name, x.line ->> 'description'), x.line ->> 'note',
    coalesce(i.unit, x.line ->> 'unit'), (x.line ->> 'quantityHundredths')::int / 100.0, i.unit_price_cents
  from jsonb_array_elements(p -> 'lines') with ordinality x (line, n)
  left join public.price_item i on i.id = (x.line ->> 'priceItemId')::uuid;

  perform public.recalculate(q.id);
  return q.version + 1;
end $$;

-- p_total is the total on the owner's screen. If it is out of date, nothing is approved.
create function approve_quote(p_id uuid, p_version int, p_total bigint) returns void language plpgsql security definer set search_path = ''
as $$
declare q public.quote := public.lock_draft(p_id, p_version);
begin
  if q.total_cents <> p_total then raise exception 'total_changed'; end if;
  if q.valid_until < public.business_today() then raise exception 'expired'; end if;
  if not exists (
    select 1 from public.lead l join public.customer c on c.id = l.customer_id where l.id = q.lead_id and btrim(c.name) <> ''
  ) or not exists (select 1 from public.quote_line where quote_id = q.id)
    or exists (select 1 from public.quote_line where quote_id = q.id and total_cents is null)
  then raise exception 'incomplete'; end if;
  update public.quote set status = 'approved', approved_at = now(), updated_at = now(), version = version + 1 where id = q.id;
  update public.lead set status = 'quoted' where id = q.lead_id;
  insert into public.activity (owner_id, quote_id, action, total_cents) values (q.owner_id, q.id, 'approved', q.total_cents);
end $$;

create function reopen_quote(p_id uuid) returns void language plpgsql security definer set search_path = ''
as $$
declare q public.quote;
begin
  select * into q from public.quote where id = p_id and owner_id = auth.uid() for update;
  if q.id is null then raise exception 'not_found'; end if;
  if q.status <> 'approved' then return; end if;
  update public.quote set status = 'draft', approved_at = null, updated_at = now(), version = version + 1 where id = q.id;
  update public.quote_line l set description = i.name, unit_price_cents = i.unit_price_cents
  from public.price_item i where l.quote_id = q.id and i.id = l.price_item_id;
  perform public.recalculate(q.id);
  update public.lead set status = 'contacted' where id = q.lead_id;
  insert into public.activity (owner_id, quote_id, action, total_cents) values (q.owner_id, q.id, 'reopened', q.total_cents);
end $$;

create function delete_quote(p_id uuid) returns void language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.customer c using public.lead l, public.quote q
  where q.id = p_id and q.owner_id = auth.uid() and q.status = 'draft' and l.id = q.lead_id and c.id = l.customer_id;
  if not found then raise exception 'locked'; end if;
end $$;

-- How many demos one visitor has started. The address is hashed before it gets here.
create table demo_start (client text not null, created_at timestamptz not null default now());
create index on demo_start (client, created_at);
alter table demo_start enable row level security;
revoke all on demo_start from anon, authenticated;

create function allow_demo_start(p_client text, p_limit int) returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext(p_client));
  delete from public.demo_start where created_at < now() - interval '1 day';
  if (select count(*) from public.demo_start where client = p_client and created_at > now() - interval '1 hour') >= p_limit
  then return false; end if;
  insert into public.demo_start (client) values (p_client);
  return true;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function create_quote(), save_quote(uuid, int, jsonb), approve_quote(uuid, int, bigint),
  reopen_quote(uuid), delete_quote(uuid) to authenticated;
grant execute on function allow_demo_start(text, int) to service_role;
