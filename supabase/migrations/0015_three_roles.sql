-- =====================================================================
-- 0015: ثلاث فئات صلاحيات
--   1) اللاعب: يحجز (ينضم/ينسحب) ويقترح مباراة بس.
--   2) الموظف (staff): مراقبة الحجوزات — يشوف كل المباريات واللاعبين،
--      يسجّل الحضور ويسكّر المباراة ويسجّل النتيجة. ما ينشئ ولا يلغي ولا يغيّر الأسعار.
--   3) المدير (admin): لوحة التحكم كاملة — إنشاء وإلغاء المباريات، الخصومات، الموظفين، كلشي.
-- =====================================================================

drop policy if exists "matches_admin_write" on matches;
create policy "matches_admin_write" on matches for all using (is_admin()) with check (is_admin());

create or replace function admin_create_match(
  p_field_id uuid,
  p_starts_at timestamptz,
  p_hours int,
  p_players_per_side int,
  p_skill_level skill_level default 'open',
  p_visibility match_visibility default 'public',
  p_title text default null,
  p_registration_opens_at timestamptz default null,
  p_suggestion_id uuid default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_field   fields%rowtype;
  v_ends    timestamptz := p_starts_at + make_interval(hours => p_hours);
  v_booking uuid;
  v_match   uuid;
  v_price   int;
  v_player  uuid;
begin
  if not is_admin() then raise exception 'هذه العملية للإدارة فقط'; end if;
  if p_hours not between 1 and 4 then raise exception 'مدة غير صالحة'; end if;
  if p_starts_at < now() then raise exception 'الموعد لازم يكون بالمستقبل'; end if;
  if p_registration_opens_at is not null and p_registration_opens_at > p_starts_at then
    raise exception 'موعد فتح التسجيل لازم يكون قبل المباراة';
  end if;

  select * into v_field from fields where id = p_field_id and is_active;
  if not found then raise exception 'الملعب غير متاح'; end if;
  v_price := v_field.default_price * p_hours;

  begin
    insert into bookings (field_id, booked_by, during, status, price)
    values (p_field_id, auth.uid(), tstzrange(p_starts_at, v_ends), 'confirmed', v_price)
    returning id into v_booking;
  exception when exclusion_violation then
    raise exception 'هذا الوقت محجوز بنفس الملعب';
  end;

  insert into matches (booking_id, organizer_id, title, players_per_side, skill_level, visibility,
                       starts_at, ends_at, cost_per_player, registration_opens_at)
  values (v_booking, auth.uid(), p_title, p_players_per_side, p_skill_level, p_visibility,
          p_starts_at, v_ends, ceil(v_price::numeric / (p_players_per_side * 2) / 250) * 250, p_registration_opens_at)
  returning id into v_match;

  if p_suggestion_id is not null then
    update match_suggestions set status = 'scheduled', match_id = v_match
     where id = p_suggestion_id
     returning player_id into v_player;
    if v_player is not null then
      insert into notifications (user_id, kind, title, body, match_id)
      values (v_player, 'match_created', 'اقتراحك صار مباراة ⚽', 'الإدارة نزّلت المباراة اللي اقترحتها. انضم قبل ما يكتمل العدد!', v_match);
    end if;
  end if;

  return v_match;
end $$;

create or replace function admin_set_match_discount(p_match uuid, p_pct int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'هذه العملية للإدارة فقط'; end if;
  if p_pct < 0 or p_pct > 90 then raise exception 'الخصم من 0 لـ 90%%'; end if;
  update matches set discount_pct = p_pct where id = p_match;
end $$;

create or replace function staff_cancel_match(p_match uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_m matches;
begin
  if not is_admin() then raise exception 'هذه العملية للإدارة فقط'; end if;
  select * into v_m from matches where id = p_match for update;
  if v_m.id is null then raise exception 'المباراة مو موجودة'; end if;
  if v_m.status = 'cancelled' then return; end if;
  if v_m.closed_at is not null then raise exception 'المباراة مسكّرة، ما تنلغي'; end if;
  update matches set status = 'cancelled' where id = p_match;
  -- نفك حجز الساحة حتى تنحجز لغيرها
  update bookings set status = 'cancelled' where id = v_m.booking_id;
  insert into notifications (user_id, kind, title, body, match_id)
  select mp.player_id, 'cancelled', 'انلغت المباراة ❌',
         coalesce(nullif(trim(p_reason), ''), 'الإدارة لغت المباراة. تكدر تنضم لمباراة ثانية من الرئيسية.'), p_match
    from match_players mp where mp.match_id = p_match and mp.status in ('joined', 'waitlist');
end $$;

-- ---------- المحادثة العامة انلغت ----------
-- ما ينكتب بيها ولا تنقرا؛ تبقى التبليغات (من الإدارة) ومحادثة الإدارة الخاصة
drop policy if exists "chat_read" on chat_messages;
create policy "chat_read" on chat_messages for select using (
  auth.uid() is not null and (
    channel = 'announcements'
    or thread_owner = auth.uid()
    or is_admin()));
drop policy if exists "chat_insert" on chat_messages;
create policy "chat_insert" on chat_messages for insert with check (
  sender_id = auth.uid() and (
    (channel = 'announcements' and is_admin())
    or (channel = 'support' and (thread_owner = auth.uid() or is_admin()))));
