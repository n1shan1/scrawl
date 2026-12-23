-- Job photos for a quote. They live in the database, so they are private to one visitor and go when the quote or demo goes.

create table quote_photo (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  quote_id uuid not null references quote on delete cascade,
  number int not null, -- "Photo 2" stays photo 2 when photo 1 is removed.
  width int not null check (width between 1 and 1600),
  height int not null check (height between 1 and 1600),
  size int not null check (size between 1 and 1500000),
  seen text[] not null default '{}' check (cardinality(seen) <= 12), -- What the photo shows.
  assumed text[] not null default '{}' check (cardinality(assumed) <= 12), -- What the draft guessed from it.
  created_at timestamptz not null default now(),
  unique (quote_id, number)
);
create index on quote_photo (owner_id);
create table quote_photo_file (
  photo_id uuid primary key references quote_photo on delete cascade,
  bytes bytea not null
);

alter table quote_line add column photo_id uuid references quote_photo on delete set null;
alter table quote_line add column seen text not null default '' check (length(seen) <= 200); -- What that photo shows, for this line.
create index on quote_line (photo_id);

alter table quote_photo enable row level security;
alter table quote_photo_file enable row level security;
create policy own on quote_photo for select to authenticated using (owner_id = (select auth.uid()));
create policy own on quote_photo_file for select to authenticated using (photo_id in (select id from public.quote_photo));
revoke all on quote_photo, quote_photo_file from anon, authenticated;
grant select on quote_photo, quote_photo_file to authenticated;

create function add_photo(p_quote uuid, p_bytes bytea, p_width int, p_height int)
returns table (id uuid, number int) language plpgsql security definer set search_path = ''
as $$
declare me uuid := auth.uid(); q public.quote; v_id uuid; v_number int;
begin
  if octet_length(p_bytes) > 1500000 then raise exception 'photo_too_big'; end if;
  perform pg_advisory_xact_lock(hashtext('add_photo')); -- Uploads at the same moment can't slip past the limits together.
  select * into q from public.quote x where x.id = p_quote and x.owner_id = me for update;
  if q.id is null then raise exception 'not_found'; end if;
  if q.status <> 'draft' then raise exception 'locked'; end if;
  if (select count(*) from public.quote_photo p where p.quote_id = q.id) >= 6 then raise exception 'photos_quote'; end if;
  if (select count(*) from public.quote_photo p where p.owner_id = me) >= 24 then raise exception 'photos_demo'; end if;
  -- 200 MB for all visitors. Supabase's free plan stops at 500 MB.
  if (select coalesce(sum(p.size), 0) from public.quote_photo p) + octet_length(p_bytes) > 200000000 then raise exception 'photos_full'; end if;
  insert into public.quote_photo (owner_id, quote_id, number, width, height, size)
  values (me, q.id, (select coalesce(max(p.number), 0) + 1 from public.quote_photo p where p.quote_id = q.id), p_width, p_height, octet_length(p_bytes))
  returning quote_photo.id, quote_photo.number into v_id, v_number;
  insert into public.quote_photo_file values (v_id, p_bytes);
  return query select v_id, v_number;
end $$;

create function delete_photo(p_id uuid) returns void language plpgsql security definer set search_path = ''
as $$
declare q public.quote;
begin
  select x.* into q from public.quote x join public.quote_photo p on p.quote_id = x.id where p.id = p_id and x.owner_id = auth.uid() for update of x;
  if q.id is null then return; end if; -- Already gone, or not theirs.
  if q.status <> 'draft' then raise exception 'locked'; end if;
  delete from public.quote_photo where id = p_id;
end $$;

-- As before, and saves what each photo shows and which photo supports a line.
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
  update public.quote_photo f set
    seen = array(select jsonb_array_elements_text(coalesce(x -> 'seen', '[]'))),
    assumed = array(select jsonb_array_elements_text(coalesce(x -> 'assumed', '[]')))
  from jsonb_array_elements(coalesce(p -> 'photos', '[]')) x
  where f.quote_id = q.id and f.id = (x ->> 'id')::uuid;

  delete from public.quote_line where quote_id = q.id;
  -- Name, unit and price come from the price list, never from the request. A photo must belong to this quote.
  insert into public.quote_line (owner_id, quote_id, position, price_item_id, description, note, unit, quantity, unit_price_cents, source, reason, photo_id, seen)
  select q.owner_id, q.id, x.n, i.id, coalesce(i.name, x.line ->> 'description'), x.line ->> 'note',
    coalesce(i.unit, x.line ->> 'unit'), (x.line ->> 'quantityHundredths')::int / 100.0, i.unit_price_cents,
    coalesce(x.line ->> 'source', ''), coalesce(x.line ->> 'reason', ''), f.id, case when f.id is null then '' else coalesce(x.line ->> 'seen', '') end
  from jsonb_array_elements(p -> 'lines') with ordinality x (line, n)
  left join public.price_item i on i.id = (x.line ->> 'priceItemId')::uuid
  left join public.quote_photo f on f.id = (x.line ->> 'photoId')::uuid and f.quote_id = q.id;

  perform public.recalculate(q.id);
  return q.version + 1;
end $$;

revoke execute on function add_photo(uuid, bytea, int, int), delete_photo(uuid) from public, anon, authenticated;
grant execute on function add_photo(uuid, bytea, int, int), delete_photo(uuid) to authenticated;
