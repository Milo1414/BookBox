begin;

create table public.journal_trades (
  user_id uuid not null references auth.users (id) on delete cascade,
  id uuid not null,
  trade_date date not null check (trade_date between date '1000-01-01' and date '9999-12-31'),
  execution_time time without time zone,
  instrument text not null check (instrument in ('MNQ', 'NQ')),
  outcome text not null check (outcome in ('win', 'loss', 'be-win', 'be-loss')),
  pnl_usd numeric not null check (abs(pnl_usd) <= 999999999.99 and pnl_usd = round(pnl_usd, 2)),
  risk_usd numeric check (risk_usd between 0 and 999999999.99 and risk_usd = round(risk_usd, 2)),
  rr numeric check (rr between 0 and 99999.999 and rr = round(rr, 3)),
  htf text not null default '',
  ltf text not null default '',
  emotions text not null default '',
  entries text[] not null default '{}' check (array_position(entries, null) is null),
  dol text[] not null default '{}' check (array_position(dol, null) is null),
  rating text,
  checklist text[] not null default '{}' check (array_position(checklist, null) is null),
  screenshots jsonb not null default '[]',
  primary key (user_id, id)
);

create index journal_trades_owner_date_idx on public.journal_trades (user_id, trade_date desc, id desc);

create table public.journal_options (
  user_id uuid primary key references auth.users (id) on delete cascade,
  entries text[] not null default '{}' check (array_position(entries, null) is null),
  dol text[] not null default '{}' check (array_position(dol, null) is null),
  rating text[] not null default '{}' check (array_position(rating, null) is null)
);

alter table public.journal_trades enable row level security;
alter table public.journal_options enable row level security;

revoke all on public.journal_trades, public.journal_options from public, anon, authenticated, service_role;
grant select, insert, update on public.journal_trades, public.journal_options to authenticated;

create policy journal_trades_owner_read on public.journal_trades for select to authenticated
using (user_id = (select auth.uid()));
create policy journal_trades_owner_insert on public.journal_trades for insert to authenticated
with check (user_id = (select auth.uid()));
create policy journal_trades_owner_update on public.journal_trades for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy journal_options_owner_read on public.journal_options for select to authenticated
using (user_id = (select auth.uid()));
create policy journal_options_owner_insert on public.journal_options for insert to authenticated
with check (user_id = (select auth.uid()));
create policy journal_options_owner_update on public.journal_options for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

-- Merge on the locked row so an edit from a stale tab cannot discard a screenshot.
create function public.journal_preserve_screenshots()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  previous jsonb := '[]';
  expected_folder text := new.user_id::text || '/' || new.id::text;
begin
  if tg_op = 'UPDATE' then
    if new.id <> old.id then
      raise check_violation using message = 'Journal trade ID cannot change';
    end if;
    previous := old.screenshots;
  end if;

  if jsonb_typeof(new.screenshots) is distinct from 'array' then
    raise check_violation using message = 'Journal screenshots must be an array';
  end if;

  if exists (
    select 1 from jsonb_array_elements(new.screenshots) as image(item)
    where jsonb_typeof(item -> 'path') is distinct from 'string'
       or jsonb_typeof(item -> 'kind') is distinct from 'string'
       or btrim(item ->> 'kind') = ''
       or array_to_string(storage.foldername(item ->> 'path'), '/') is distinct from expected_folder
       or not coalesce(storage.filename(item ->> 'path') ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.]webp$', false)
  ) then
    raise check_violation using message = 'Invalid journal screenshot';
  end if;

  select coalesce(jsonb_agg(item order by position), '[]'::jsonb)
  into new.screenshots
  from (
    select distinct on (item ->> 'path') item, position
    from jsonb_array_elements(previous || new.screenshots) with ordinality as image(item, position)
    order by item ->> 'path', position
  ) as unique_images;

  return new;
end;
$$;

revoke execute on function public.journal_preserve_screenshots() from public, anon, authenticated, service_role;

create trigger journal_preserve_screenshots
before insert or update on public.journal_trades
for each row execute function public.journal_preserve_screenshots();

-- Keep additions made elsewhere when a user saves a list from a stale tab.
create function public.journal_preserve_options()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.entries := new.entries || array(
    select item from unnest(old.entries) as item where array_position(new.entries, item) is null
  );
  new.dol := new.dol || array(
    select item from unnest(old.dol) as item where array_position(new.dol, item) is null
  );
  new.rating := new.rating || array(
    select item from unnest(old.rating) as item where array_position(new.rating, item) is null
  );
  return new;
end;
$$;

revoke execute on function public.journal_preserve_options() from public, anon, authenticated, service_role;

create trigger journal_preserve_options
before update on public.journal_options
for each row execute function public.journal_preserve_options();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('journal-screenshots', 'journal-screenshots', false, 5242880, array['image/webp']);

create policy journal_screenshots_owner_insert on storage.objects for insert to authenticated
with check (
  bucket_id = 'journal-screenshots'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
  and cardinality(storage.foldername(name)) = 2
  and (storage.foldername(name))[2] ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
  and storage.filename(name) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.]webp$'
);

create policy journal_screenshots_owner_read on storage.objects for select to authenticated
using (
  bucket_id = 'journal-screenshots'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

-- Storage DELETE is only needed to clean up uploads that were never attached.
create policy journal_screenshots_owner_cleanup on storage.objects for delete to authenticated
using (
  bucket_id = 'journal-screenshots'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
  and not exists (
    select 1
    from public.journal_trades as trade
    where trade.user_id = (select auth.uid())
      and trade.id::text = (storage.foldername(objects.name))[2]
      and trade.screenshots @> jsonb_build_array(jsonb_build_object('path', objects.name))
  )
);

notify pgrst, 'reload schema';

commit;
