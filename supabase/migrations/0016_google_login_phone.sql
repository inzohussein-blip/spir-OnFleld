-- =====================================================================
-- 0016: الدخول بحساب Google + رقم الموبايل بدون تحقق
--   الرقم بجدول خاص (مو بـ profiles لأن الملفات الشخصية عامة):
--   يكتبه ويقراه صاحبه، ويقراه الموظفين والإدارة حتى يتواصلون ويّا اللاعب.
-- =====================================================================

create table if not exists player_contacts (
  player_id  uuid primary key references profiles(id) on delete cascade,
  phone      text not null check (phone ~ '^07[3-9][0-9]{8}$'),
  updated_at timestamptz not null default now()
);
alter table player_contacts enable row level security;

drop policy if exists "contacts_own" on player_contacts;
create policy "contacts_own" on player_contacts for all
  using (player_id = auth.uid()) with check (player_id = auth.uid());
drop policy if exists "contacts_staff_read" on player_contacts;
create policy "contacts_staff_read" on player_contacts for select using (is_staff());

grant select, insert, update, delete on player_contacts to authenticated;

-- الاسم من حساب Google عند أول دخول (بدل «لاعب جديد»)
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name)
  values (new.id, coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), nullif(new.raw_user_meta_data->>'name', ''), 'لاعب جديد'))
  on conflict (id) do nothing;
  return new;
end $$;
