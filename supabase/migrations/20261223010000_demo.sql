-- Demo data: invented customers, addresses and prices. The same every time, with dates counted back from today.

create function start_demo() returns void language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  today date := public.business_today();
  job jsonb; n int := 1000; c uuid; l uuid; q uuid; made timestamptz;
  items constant jsonb := '[
    ["shingle",  "Shingles",     "Architectural shingles, installed",      "square",    46500],
    ["patch",    "Shingles",     "Replace damaged shingle",                "each",       3800],
    ["ridge",    "Shingles",     "Ridge cap shingles",                     "linear ft",   950],
    ["starter",  "Shingles",     "Starter strip",                          "linear ft",   325],
    ["tear1",    "Tear-off",     "Remove shingles, one layer",             "square",    12500],
    ["tear2",    "Tear-off",     "Remove shingles, extra layer",           "square",     6500],
    ["dump",     "Tear-off",     "Debris container, 20 yard",              "each",      52500],
    ["felt",     "Underlayment", "Synthetic underlayment",                 "square",     4200],
    ["ice",      "Underlayment", "Ice and water shield",                   "linear ft",   575],
    ["decking",  "Underlayment", "Replace roof decking, 4 x 8 sheet",      "sheet",      9800],
    ["step",     "Flashing",     "Step flashing",                          "linear ft",  1850],
    ["chimney",  "Flashing",     "Chimney flashing kit, installed",        "each",      68500],
    ["valley",   "Flashing",     "Valley flashing, metal",                 "linear ft",  1650],
    ["drip",     "Flashing",     "Drip edge",                              "linear ft",   425],
    ["boot",     "Flashing",     "Pipe boot, replace",                     "each",      14500],
    ["vent",     "Ventilation",  "Ridge vent",                             "linear ft",  1175],
    ["box",      "Ventilation",  "Box vent, installed",                    "each",      13500],
    ["gutter",   "Gutters",      "Seamless aluminum gutter, 5 inch",       "linear ft",  1295],
    ["spout",    "Gutters",      "Downspout",                              "linear ft",  1050],
    ["guard",    "Gutters",      "Gutter guard",                           "linear ft",   890],
    ["steep",    "Labor",        "Steep roof charge",                      "square",     5500],
    ["repair",   "Labor",        "Repair crew, two people",                "hour",      16500],
    ["seal",     "Labor",        "Reseal exposed nails and flashing",      "job",       22500],
    ["tarp",     "Labor",        "Emergency tarp",                         "job",       38500],
    ["callout",  "Labor",        "Roof inspection and written report",     "job",       17500]
  ]';
  -- "ago" is days before today. Lines are [item, quantity, note], or [null, quantity, note, description, unit].
  jobs constant jsonb := '[
    {"ago":88,"name":"Dana Whitcomb","phone":"+1 614-555-0104","email":"dana.whitcomb@example.com","address":"218 Larkhill Dr, Columbus, OH","service":"Replace two pipe boots","approved":true,
     "scope":"Remove two cracked pipe boots on the rear slope. Fit new boots and reseal the shingles around them.","assumptions":"The decking under both boots is sound.",
     "lines":[["boot",2,"Rear slope"],["seal",1,""]]},
    {"ago":81,"name":"Luis Ortega","phone":"+1 614-555-0117","email":"luis.ortega@example.com","address":"47 Quarry Bend, Grove City, OH","service":"Full roof replacement","approved":true,
     "scope":"Remove one layer of shingles. Fit new underlayment, ice and water shield at the eaves, architectural shingles and a ridge vent.","assumptions":"One existing layer. Any rotten decking is charged per sheet.",
     "lines":[["tear1",24,""],["felt",24,""],["ice",160,"Eaves"],["shingle",24,""],["starter",160,""],["ridge",46,""],["vent",40,""],["dump",1,""]]},
    {"ago":76,"name":"Priya Nair","phone":"+1 614-555-0121","email":"priya.nair@example.com","address":"903 Fennel Ct, Dublin, OH","service":"New gutters and downspouts","approved":true,
     "scope":"Replace the front and rear gutters and four downspouts.","assumptions":"The fascia boards are sound.",
     "lines":[["gutter",112,"Front and rear"],["spout",44,"Four downspouts"],["guard",112,""]]},
    {"ago":69,"name":"Tom Beckett","phone":"+1 614-555-0133","email":"tom.beckett@example.com","address":"1520 Old Mill Rd, Hilliard, OH","service":"Storm repair","approved":true,
     "scope":"Tarp the open area, then replace the missing shingles once the deck is dry.","assumptions":"Up to one sheet of decking is damaged.",
     "lines":[["tarp",1,"Same day"],["decking",1,""],["patch",18,"West slope"],["repair",3.5,""]]},
    {"ago":61,"name":"Grace Lindqvist","phone":"+1 614-555-0138","email":"grace.lindqvist@example.com","address":"66 Alder Pl, Westerville, OH","service":"Chimney flashing","approved":true,
     "scope":"Remove the old flashing around the chimney and fit a new kit.","assumptions":"The brickwork and mortar are sound.",
     "lines":[["chimney",1,""],["patch",6,"Around the chimney"],["seal",1,""]]},
    {"ago":54,"name":"Marcus Bell","phone":"+1 614-555-0146","email":"marcus.bell@example.com","address":"340 Tanager Way, Gahanna, OH","service":"Garage roof replacement","approved":true,
     "scope":"Replace the detached garage roof.","assumptions":"Two layers to remove.",
     "lines":[["tear1",6,""],["tear2",6,""],["felt",6,""],["shingle",6.5,"Includes waste"],["drip",84,""],["ridge",22,""]]},
    {"ago":46,"name":"Helen Okafor","phone":"+1 614-555-0152","email":"helen.okafor@example.com","address":"12 Brindle Ln, Worthington, OH","service":"Attic ventilation","approved":true,
     "scope":"Cut in and fit two box vents on the rear slope.","assumptions":"The attic is clear under both vent positions.",
     "lines":[["box",2,"Rear slope"],["repair",2,""]]},
    {"ago":38,"name":"Ray Castellano","phone":"+1 614-555-0159","email":"ray.castellano@example.com","address":"775 Hollis Ave, Columbus, OH","service":"Valley leak repair","approved":true,
     "scope":"Open the valley, replace the metal and relay the shingles either side.","assumptions":"The leak comes from the valley only.",
     "lines":[["valley",18,""],["ice",18,""],["patch",22,""],["repair",4,""]]},
    {"ago":30,"name":"Nora Feld","phone":"+1 614-555-0163","email":"nora.feld@example.com","address":"2209 Sycamore St, Bexley, OH","service":"Inspection before sale","approved":true,
     "scope":"Inspect the roof from the ladder and the attic. Send a written report with photos.","assumptions":"There is safe access to the attic.",
     "lines":[["callout",1,""]]},
    {"ago":23,"name":"Samir Haddad","phone":"+1 614-555-0168","email":"samir.haddad@example.com","address":"58 Pennant Cir, Reynoldsburg, OH","service":"Full roof replacement","approved":true,
     "scope":"Remove one layer of shingles and replace the whole roof, with new drip edge and ridge vent.","assumptions":"One existing layer. Any rotten decking is charged per sheet.",
     "lines":[["tear1",31,""],["felt",31,""],["ice",190,"Eaves"],["shingle",33,"Includes waste"],["drip",210,""],["starter",190,""],["ridge",58,""],["vent",52,""],["steep",31,""],["dump",2,""]]},
    {"ago":15,"name":"Joan Pruitt","phone":"+1 614-555-0174","email":"joan.pruitt@example.com","address":"401 Marlow Rd, Upper Arlington, OH","service":"Porch roof repair","approved":true,
     "scope":"Replace the lower course of shingles and the drip edge on the front porch.","assumptions":"The porch framing is sound.",
     "lines":[["patch",26,""],["drip",28,""],["starter",28,""],["repair",3,""]]},
    {"ago":9,"name":"Victor Amsel","phone":"+1 614-555-0179","email":"victor.amsel@example.com","address":"830 Thistle Run, Powell, OH","service":"Gutter guards","approved":true,
     "scope":"Clean the gutters and fit guards on the full run.","assumptions":"The existing gutters stay in place.",
     "lines":[["guard",146,""],["repair",2,"Cleaning"]]},
    {"ago":4,"name":"Beth Sandoval","phone":"+1 614-555-0185","email":"beth.sandoval@example.com","address":"19 Copperleaf Ct, New Albany, OH","service":"Skylight leak","approved":false,
     "scope":"Reflash the skylight and replace the shingles around it.","assumptions":"The skylight unit itself is not leaking.",
     "lines":[[null,1,"","Skylight flashing kit","each"],["patch",8,""],["repair",3,""]]},
    {"ago":2,"name":"Owen Marsh","phone":"+1 614-555-0188","email":"owen.marsh@example.com","address":"655 Drover Pass, Pickerington, OH","service":"Gutter replacement","approved":false,
     "scope":"Replace the rear gutter and one downspout.","assumptions":"",
     "lines":[["gutter",null,"Rear, length to confirm"],["spout",11,""]]},
    {"ago":0,"name":"Carol Dempsey","phone":"+1 614-555-0192","email":"carol.dempsey@example.com","address":"74 Ridgecrest Dr, Columbus, OH","service":"Flashing and shingle repair","approved":false,
     "scope":"Replace about 20 ft of step flashing where the roof meets the side wall. Replace two damaged shingles.","assumptions":"The siding can be lifted without damage.",
     "lines":[["step",20,"Side wall"],["patch",2,""],["steep",1,"Working area only"],["repair",2,""]]}
  ]';
begin
  if me is null then raise exception 'not_found'; end if;
  perform pg_advisory_xact_lock(hashtext(me::text));
  if exists (select 1 from public.price_item where owner_id = me) then return; end if;

  -- A microsecond apart, so the list keeps the order above.
  insert into public.price_item (owner_id, category, name, unit, unit_price_cents, created_at)
  select me, i ->> 1, i ->> 2, i ->> 3, (i ->> 4)::int, now() + o * interval '1 microsecond'
  from jsonb_array_elements(items) with ordinality x (i, o);

  for job in select * from jsonb_array_elements(jobs) loop
    n := n + 1;
    made := least(now(), (today - (job ->> 'ago')::int + time '19:40') at time zone 'America/New_York');
    insert into public.customer (owner_id, name, phone, email, address, contact_consent, created_at)
    values (me, job ->> 'name', job ->> 'phone', job ->> 'email', job ->> 'address', true, made) returning id into c;
    insert into public.lead (owner_id, customer_id, service, status, created_at)
    values (me, c, job ->> 'service', case when (job ->> 'approved')::boolean then 'quoted' else 'contacted' end, made) returning id into l;
    insert into public.quote (owner_id, lead_id, number, status, scope, assumptions, valid_until, created_at, updated_at, approved_at)
    values (me, l, n, case when (job ->> 'approved')::boolean then 'approved' else 'draft' end, job ->> 'scope', job ->> 'assumptions',
      today - (job ->> 'ago')::int + 30, made, made, case when (job ->> 'approved')::boolean then made end) returning id into q;
    insert into public.quote_line (owner_id, quote_id, position, price_item_id, description, note, unit, quantity, unit_price_cents)
    select me, q, x.o, p.id, coalesce(p.name, x.v ->> 3), x.v ->> 2, coalesce(p.unit, x.v ->> 4), (x.v ->> 1)::numeric, p.unit_price_cents
    from jsonb_array_elements(job -> 'lines') with ordinality x (v, o)
    left join lateral (select i ->> 2 as name from jsonb_array_elements(items) i where i ->> 0 = x.v ->> 0) k on true
    left join public.price_item p on p.owner_id = me and p.name = k.name;
    perform public.recalculate(q);
    insert into public.activity (owner_id, quote_id, action, created_at) values (me, q, 'created', made);
    if (job ->> 'approved')::boolean then
      insert into public.activity (owner_id, quote_id, action, total_cents, created_at)
      select me, q, 'approved', total_cents, made from public.quote where id = q;
    end if;
  end loop;
end $$;

create function reset_demo() returns void language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.customer where owner_id = auth.uid(); -- Removes leads, quotes, lines and activity too.
  delete from public.price_item where owner_id = auth.uid();
  perform public.start_demo();
end $$;

-- Each demo lasts a day. Deleting the visitor deletes everything they made.
create function clear_old_demos() returns void language sql security definer set search_path = ''
as $$ delete from auth.users where is_anonymous and created_at < now() - interval '24 hours' $$;

revoke execute on function start_demo(), reset_demo(), clear_old_demos() from public, anon, authenticated;
grant execute on function start_demo(), reset_demo() to authenticated;
grant execute on function clear_old_demos() to service_role;

create extension if not exists pg_cron;
select cron.schedule('clear-old-demos', '17 * * * *', 'select public.clear_old_demos()');
