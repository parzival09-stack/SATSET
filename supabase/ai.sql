-- ============================================================
-- SATSET - jatah harian AI (jalankan sekali di SQL Editor Supabase)
-- ============================================================
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  count integer not null default 0,
  primary key (user_id, day)
);

-- RLS aktif tanpa policy: hanya fungsi server (service_role) yang boleh membaca/menulis
alter table public.ai_usage enable row level security;

-- Pakai satu jatah. Hasil: jumlah terpakai hari ini, atau -1 jika jatah habis.
create or replace function public.use_ai_quota(p_user uuid, p_limit integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_day date := (now() at time zone 'Asia/Jakarta')::date;
  v_count integer;
begin
  insert into public.ai_usage (user_id, day, count) values (p_user, v_day, 0)
    on conflict (user_id, day) do nothing;
  update public.ai_usage set count = count + 1
    where user_id = p_user and day = v_day and count < p_limit
    returning count into v_count;
  return coalesce(v_count, -1);
end;
$$;

-- Kembalikan satu jatah jika panggilan AI gagal
create or replace function public.refund_ai_quota(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.ai_usage set count = greatest(count - 1, 0)
    where user_id = p_user and day = (now() at time zone 'Asia/Jakarta')::date;
end;
$$;

revoke execute on function public.use_ai_quota(uuid, integer) from public, anon, authenticated;
revoke execute on function public.refund_ai_quota(uuid) from public, anon, authenticated;
grant execute on function public.use_ai_quota(uuid, integer) to service_role;
grant execute on function public.refund_ai_quota(uuid) to service_role;

grant usage on schema public to service_role;
grant select, insert, update on public.ai_usage to service_role;
grant select on public.profiles to service_role;
