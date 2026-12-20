-- Bulut eşitleme ve kullanıcı izolasyonu (BL-10, BL-11, ADR-021).
-- Uygulama: Supabase panelinde SQL Editor'e yapıştırıp çalıştırın veya `supabase db push`.
--
-- Tek tablo: her not/kategori bir satır; içerik `data` JSON'unda. Satır düzeyinde güvenlik (RLS)
-- her kullanıcıyı yalnız kendi satırlarına sınırlar. Silinen kayıt «tombstone» olarak kalır ve geri
-- getirilemez. Hesap silinince (auth.users) satırlar da silinir.

create sequence if not exists public.sync_seq;

create table if not exists public.sync_records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  entity text not null check (entity in ('category', 'note')),
  id text not null check (length(id) between 1 and 100),
  data jsonb check (data is null or octet_length(data::text) <= 40000),
  modified_at text not null
    check (modified_at ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$'),
  deleted boolean not null default false,
  server_seq bigint not null default nextval('public.sync_seq'),
  primary key (user_id, entity, id),
  check (deleted or data is not null)
);

create index if not exists sync_records_user_seq on public.sync_records (user_id, server_seq);

alter table public.sync_records enable row level security;

-- Yalnız okuma doğrudan; yazma yalnız sync_push fonksiyonuyla (kurallar tek yerde).
drop policy if exists "kendi kayitlarini okur" on public.sync_records;
create policy "kendi kayitlarini okur" on public.sync_records
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "kendi kaydini ekler" on public.sync_records;
create policy "kendi kaydini ekler" on public.sync_records
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "kendi kaydini gunceller" on public.sync_records;
create policy "kendi kaydini gunceller" on public.sync_records
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.sync_records from anon;
grant select on public.sync_records to authenticated;
revoke insert, update, delete on public.sync_records from authenticated;
grant usage on sequence public.sync_seq to authenticated;

-- Toplu gönderim: «son yazan kazanır», «silme kazanır ve geri alınmaz».
-- security definer: tabloya doğrudan yazma kapalıdır; kimlik her zaman auth.uid()'den alınır,
-- gövdedeki hiçbir kullanıcı kimliği kullanılmaz.
create or replace function public.sync_push(p_records jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_record jsonb;
  v_deleted boolean;
  v_count integer := 0;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if jsonb_typeof(p_records) <> 'array' or jsonb_array_length(p_records) > 500 then
    raise exception 'invalid_batch' using errcode = '22023';
  end if;

  for v_record in select value from jsonb_array_elements(p_records) loop
    v_deleted := coalesce((v_record ->> 'deleted')::boolean, false);
    insert into public.sync_records as s (user_id, entity, id, data, modified_at, deleted)
    values (
      v_user,
      v_record ->> 'entity',
      v_record ->> 'id',
      case when v_deleted then null else v_record -> 'data' end,
      v_record ->> 'modified_at',
      v_deleted
    )
    on conflict (user_id, entity, id) do update
      set data = excluded.data,
          modified_at = excluded.modified_at,
          deleted = excluded.deleted,
          server_seq = nextval('public.sync_seq')
      where not s.deleted
        and (excluded.deleted or excluded.modified_at > s.modified_at);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.sync_push(jsonb) from public, anon;
grant execute on function public.sync_push(jsonb) to authenticated;
