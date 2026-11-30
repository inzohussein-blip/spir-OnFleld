-- =====================================================================
-- 0014: الانسحاب لحد 6 ساعات قبل المباراة (الشروط والأحكام، البند 4)
--   قائمة الانتظار تنسحب بأي وقت، والمنضم يكدر «يتراجع» خلال 10 دقايق من انضمامه.
-- =====================================================================

create or replace function leave_match(p_match_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_was  roster_status;
  v_next uuid;
  v_starts timestamptz;
  v_joined timestamptz;
begin
  perform 1 from matches where id = p_match_id for update;

  select status into v_was from match_players
   where match_id = p_match_id and player_id = auth.uid();
  if v_was is null or v_was not in ('joined', 'waitlist') then return; end if;

  -- الشروط والأحكام (البند 4): المنضم ينسحب لحد 6 ساعات قبل المباراة،
  -- أو خلال 10 دقايق من انضمامه (تراجع عن ضغطة غلط). قائمة الانتظار دائماً.
  if v_was = 'joined' then
    select starts_at into v_starts from matches where id = p_match_id;
    select joined_at into v_joined from match_players where match_id = p_match_id and player_id = auth.uid();
    if v_starts - now() < interval '6 hours' and v_joined < now() - interval '10 minutes' then
      raise exception 'الانسحاب متاح لحد 6 ساعات قبل المباراة بس — تواصل ويّا الإدارة إذا عندك ظرف';
    end if;
  end if;

  update match_players set status = 'left', team = null
   where match_id = p_match_id and player_id = auth.uid();

  if v_was = 'joined' then
    select player_id into v_next from match_players
     where match_id = p_match_id and status = 'waitlist'
     order by joined_at limit 1;

    if v_next is not null then
      update match_players set status = 'joined'
       where match_id = p_match_id and player_id = v_next;
      -- TODO: إرسال إشعار للاعب المُرقّى (Edge Function)
    else
      update matches set status = 'open' where id = p_match_id and status = 'full';
    end if;
  end if;
end $$;

