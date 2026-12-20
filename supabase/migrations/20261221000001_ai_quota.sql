-- Kalıcı hız sınırı ve günlük kota (BL-14, ADR-020).
-- Uygulama: Supabase panelinde SQL Editor'e yapıştırıp çalıştırın veya `supabase db push`.
-- Etkinleştirme: process-note fonksiyonunda QUOTA_STORE=db secret'ı.
-- Bu tabloya istemciler erişemez: RLS açık, politika yok. Yalnız sunucu (service role) kullanır.

create table if not exists public.ai_quota (
  user_id uuid not null references auth.users (id) on delete cascade,
  bucket text not null check (bucket in ('minute', 'day')),
  window_start timestamptz not null,
  used integer not null default 0 check (used >= 0),
  primary key (user_id, bucket)
);

alter table public.ai_quota enable row level security;

-- Sabit pencereli sayaç: dakika ve gün (UTC). Hak varsa ikisini de bir artırır.
-- Dönüş: 'ok' | 'rate_limited' | 'daily_quota'. Tek transaction; satırlar kilitlenir.
create or replace function public.consume_ai_quota(
  p_user_id uuid,
  p_minute_limit integer,
  p_day_limit integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_minute timestamptz := date_trunc('minute', now());
  v_day timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
  v_day_used integer;
  v_minute_used integer;
begin
  insert into public.ai_quota as q (user_id, bucket, window_start, used)
  values (p_user_id, 'day', v_day, 0)
  on conflict (user_id, bucket) do update
    set window_start = excluded.window_start, used = 0
    where q.window_start < excluded.window_start;

  insert into public.ai_quota as q (user_id, bucket, window_start, used)
  values (p_user_id, 'minute', v_minute, 0)
  on conflict (user_id, bucket) do update
    set window_start = excluded.window_start, used = 0
    where q.window_start < excluded.window_start;

  select used into v_day_used from public.ai_quota
    where user_id = p_user_id and bucket = 'day' for update;
  if v_day_used >= p_day_limit then
    return 'daily_quota';
  end if;

  select used into v_minute_used from public.ai_quota
    where user_id = p_user_id and bucket = 'minute' for update;
  if v_minute_used >= p_minute_limit then
    return 'rate_limited';
  end if;

  update public.ai_quota set used = used + 1 where user_id = p_user_id;
  return 'ok';
end;
$$;

revoke all on function public.consume_ai_quota(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_ai_quota(uuid, integer, integer) to service_role;
