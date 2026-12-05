import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Api, ProfileInput } from './types';
import type { BusyRange } from '../slots';
import { formatClock, toWesternDigits } from '../format';
import { attributesFromRating, monthRange, overallOf, pickTeamOfWeek, pointsOf } from '../stats';
import { canWithdraw, WITHDRAW_CLOSED_MSG } from '../matchAction';
import type {
  StaffMember,
  UserRole,
  Attributes,
  Fixture,
  LeaderKind,
  LeaderRow,
  Match,
  MatchDetail,
  MatchEvent,
  PlayerCard,
  PlayerStats,
  Position,
  Profile,
  RatingInput,
  RosterEntry,
  RosterStatus,
  Team,
  Tournament,
  TournamentDetail,
  TournamentTeam,
  Venue,
  Trial,
  ApplicationStatus,
  Post,
  ChatMessage,
  ChannelKind,
  ChatChannel,
  Wallet,
  MatchSuggestion,
  AppNotification,
  AdminMatchInput,
  PlayerTeam,
  TeamInvite,
  AccountDeletionRequest,
  Ad,
  AppSettings,
  CrashReport,
  FieldBlock,
  MatchMessage,
  Attendance,
} from '../types';
import { AD_TEMPLATE_ORDER, adError, adFromTemplate, liveAdsFor } from '../ads';
import { DELETION_GRACE_DAYS } from '../types';
import { canJoinAnotherTeam, MAX_TEAM_MEMBERS, nextCaptain, normalizePublicId, teamJoinError, teamNameError } from '../teams';

/**
 * وضع تجريبي: بيانات وهمية محفوظة على الجهاز، حتى يمكن تجربة التطبيق
 * كاملاً قبل ربطه بـ Supabase. رمز التحقق في هذا الوضع: 1234
 */

const KEY = 'balmalaab-demo-v7';

/** المتصفح يعطي رابط blob يموت بعد إعادة تحميل الصفحة — نحفظ الصورة نفسها (data URL) بالوضع التجريبي */
async function persistable(uri: string): Promise<string> {
  if (!uri.startsWith('blob:')) return uri;
  const blob = await (await fetch(uri)).blob();
  return await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('ما كدرنا نقرا الصورة'));
    r.readAsDataURL(blob);
  });
}
const ME = 'me';

interface StoredMatch {
  id: string;
  field_id: string;
  organizer_id: string;
  title: string | null;
  players_per_side: number;
  reserves: number;
  skill_level: Match['skill_level'];
  visibility: Match['visibility'];
  starts_at: string;
  ends_at: string;
  price: number;
  roster: { player_id: string; status: RosterStatus; team: Team | null; joined_at: string; team_id?: string | null; paid_by?: string | null; attendance?: Attendance | null }[];
  ratedBy: string[];
  score_a: number | null;
  score_b: number | null;
  events: MatchEvent[];
  mvpVotes: { voter_id: string; player_id: string }[];
  registration_opens_at?: string | null;
  discount_pct?: number;
  motm_player_id?: string | null;
  closed_at?: string | null;
  cancelled?: boolean;
}

interface StoredTournament extends Omit<Tournament, 'registered_teams'> {
  teams: TournamentTeam[];
  fixtures: Fixture[];
  stats: { player_id: string; goals: number; assists: number; yellow: number; red: number }[];
}

type StoredTrial = Omit<Trial, 'my_application'>;

interface StoredTeam {
  id: string;
  name: string;
  captain_id: string;
  created_at: string;
  members: { player_id: string; joined_at: string }[];
}

/** رقم اللاعب التجريبي: ثابت لكل لاعب */
const ME_PUBLIC_ID = '7310524';
const publicIdOf = (i: number) => String(2400100 + i * 7919);

interface DB {
  signedIn: boolean;
  /** رقم موبايل اللاعب (بدون تحقق) */
  myPhone?: string | null;
  profiles: Profile[];
  attributes: Record<string, Attributes>;
  venues: Venue[];
  matches: StoredMatch[];
  ratings: { match_id: string; rater_id: string; ratee_id: string; score: number }[];
  tournaments: StoredTournament[];
  trials: StoredTrial[];
  applications: { trial_id: string; status: ApplicationStatus; scout_note: string | null }[];
  trialAlert: boolean;
  suggestions: MatchSuggestion[];
  notifications: AppNotification[];
  teams: StoredTeam[];
  deletionRequests: AccountDeletionRequest[];
  ads: Ad[];
  settings?: AppSettings;
  /** دعوة الأصدقاء: referred_id ← منو دعاه */
  referrals?: { referred_id: string; referrer_id: string; created_at: string; qualified_at: string | null; rewarded_at: string | null }[];
  watching?: string[];
  favDays?: number[];
  crashes?: CrashReport[];
  matchMessages?: (MatchMessage & { match_id: string })[];
  blocks?: { id: string; field_id: string; starts_at: string; ends_at: string; reason: string | null }[];
  /** صاحب كل ملعب (بالوضع التجريبي: إنت صاحب ملاعب النخيل) */
  venueOwners?: Record<string, string>;
  teamInvites: { id: string; team_id: string; player_id: string; invited_by: string; status: 'pending' | 'accepted' | 'rejected'; created_at: string }[];
  posts: Post[];
  messages: ChatMessage[];
  wallet: Wallet;
}

const NAMES: [string, Position, number][] = [
  ['علي حسين', 'forward', 4.4],
  ['مصطفى كريم', 'midfielder', 3.9],
  ['حيدر عباس', 'goalkeeper', 4.1],
  ['محمد جاسم', 'defender', 3.5],
  ['سجاد فاضل', 'forward', 4.7],
  ['أحمد قاسم', 'midfielder', 3.2],
  ['حسن علاء', 'defender', 3.8],
  ['زيد ناصر', 'goalkeeper', 3.4],
  ['كرار مهدي', 'midfielder', 4.0],
  ['يوسف سلام', 'forward', 2.9],
  ['عمر خالد', 'defender', 3.6],
  ['باقر رعد', 'defender', 4.2],
  ['مرتضى نزار', 'midfielder', 4.3],
  ['منتظر صباح', 'forward', 3.7],
  ['أمير هشام', 'defender', 3.1],
  ['رضا فؤاد', 'midfielder', 3.5],
];

/** مولّد أرقام شبه عشوائية ثابت، حتى تكون البيانات التجريبية نفسها في كل مرة */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function at(daysFromNow: number, hour: number) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}

function seed(): DB {
  const rand = rng(42);
  const profiles: Profile[] = NAMES.map(([full_name, preferred_position, skill_rating], i) => ({
    id: `p${i}`,
    full_name,
    city: i % 5 === 4 ? 'البصرة' : 'بغداد',
    preferred_position,
    skill_rating,
    reliability_score: 80 + Math.round(rand() * 20),
    matches_played: 0,
    public_id: publicIdOf(i),
  }));
  const attributes: Record<string, Attributes> = {};
  for (const p of profiles) {
    const base = attributesFromRating(p.skill_rating, p.preferred_position);
    const jitter = (n: number) => Math.max(20, Math.min(99, n + Math.round((rand() - 0.5) * 10)));
    attributes[p.id] = {
      pace: jitter(base.pace), shooting: jitter(base.shooting), passing: jitter(base.passing),
      dribbling: jitter(base.dribbling), defending: jitter(base.defending), physical: jitter(base.physical),
    };
  }

  const venues: Venue[] = [
    {
      id: 'v1', name: 'ملاعب النخيل', city: 'بغداد', address: 'المنصور، قرب ساحة الرواد', lat: 33.3128, lng: 44.3361, amenities: ['موقف سيارات', 'مشروبات', 'إنارة ليلية'], is_verified: true,
      fields: [
        { id: 'f1', venue_id: 'v1', name: 'ساحة 1', players_per_side: 5, surface: 'عشب صناعي', is_indoor: false, default_price: 40000, open_hour: 16, close_hour: 24 },
        { id: 'f2', venue_id: 'v1', name: 'ساحة 2', players_per_side: 7, surface: 'عشب صناعي', is_indoor: false, default_price: 60000, open_hour: 16, close_hour: 24 },
      ],
    },
    {
      id: 'v2', name: 'الصالة الذهبية', city: 'بغداد', address: 'الكرادة داخل', lat: 33.3036, lng: 44.4212, amenities: ['مغطاة', 'تبريد', 'غرف تبديل'], is_verified: true,
      fields: [{ id: 'f3', venue_id: 'v2', name: 'الصالة', players_per_side: 5, surface: 'باركيه', is_indoor: true, default_price: 50000, open_hour: 14, close_hour: 24 }],
    },
    {
      id: 'v4', name: 'ملعب الرافدين', city: 'بغداد', address: 'زيونة', lat: 33.3268, lng: 44.4497, amenities: ['ملعب كامل', 'مدرجات', 'إنارة ليلية'], is_verified: true,
      fields: [{ id: 'f5', venue_id: 'v4', name: 'الملعب الكبير', players_per_side: 11, surface: 'عشب طبيعي', is_indoor: false, default_price: 150000, open_hour: 15, close_hour: 23 }],
    },
    {
      id: 'v3', name: 'ملعب الشباب', city: 'البصرة', address: 'العشار', lat: 30.5258, lng: 47.8257, amenities: ['إنارة ليلية'], is_verified: false,
      fields: [{ id: 'f4', venue_id: 'v3', name: 'الملعب الرئيسي', players_per_side: 6, surface: 'عشب صناعي', is_indoor: false, default_price: 35000, open_hour: 17, close_hour: 23 }],
    },
  ];

  const roster = (ids: number[], team = false) =>
    ids.map((i, k) => ({ player_id: `p${i}`, status: 'joined' as RosterStatus, team: team ? ((k % 2 ? 'B' : 'A') as Team) : null, joined_at: at(-1, 10 + k) }));
  const base = { reserves: 2, ratedBy: [], score_a: null, score_b: null, events: [], mvpVotes: [] };

  const matches: StoredMatch[] = [
    { ...base, id: 'm1', field_id: 'f1', organizer_id: 'p0', title: 'خماسي الخميس', players_per_side: 5, skill_level: 'intermediate', visibility: 'public', starts_at: at(1, 21), ends_at: at(1, 22), price: 40000, roster: roster([0, 1, 2, 3, 4, 5, 6]) },
    { ...base, id: 'm2', field_id: 'f2', organizer_id: 'p4', title: 'سباعي الجمعة', players_per_side: 7, skill_level: 'open', visibility: 'public', starts_at: at(2, 20), ends_at: at(2, 22), price: 120000, roster: roster([4, 7, 8, 9, 10]) },
    { ...base, id: 'm3', field_id: 'f3', organizer_id: 'p2', title: 'صالة الليل', players_per_side: 5, skill_level: 'advanced', visibility: 'public', starts_at: at(0, 23), ends_at: at(1, 0), price: 50000, roster: roster([2, 1, 0, 8, 4, 6, 3, 10, 9]) },
    { ...base, id: 'm4', field_id: 'f5', organizer_id: 'p11', title: 'ملعب كامل — السبت', players_per_side: 11, skill_level: 'open', visibility: 'public', starts_at: at(3, 18), ends_at: at(3, 20), price: 300000, roster: roster([11, 12, 13, 14, 15, 0, 2, 5, 7, 9, 10, 3, 6, 8]) },
  ];

  // جدول الأسبوع القادم — حتى يكون لكل يوم في شريط الأيام مباريات
  const slots: [string, number, number][] = [['f1', 5, 40000], ['f3', 5, 50000], ['f2', 7, 60000], ['f4', 6, 35000]];
  for (let day = 0; day < 7; day++) {
    const count = 2 + (day % 2);
    for (let k = 0; k < count; k++) {
      const [field_id, perSide, price] = slots[(day + k) % slots.length];
      const hour = 18 + k * 2;
      if (day === 0 && hour <= new Date().getHours()) continue;
      const take = Math.min(perSide * 2, Math.floor(rand() * perSide * 2.2));
      const ids = Array.from({ length: 16 }, (_, i) => i).sort(() => rand() - 0.5).slice(0, take);
      matches.push({
        ...base, id: `w${day}-${k}`, field_id, organizer_id: `p${ids[0] ?? 0}`, title: null, players_per_side: perSide,
        skill_level: 'open', visibility: 'public', starts_at: at(day, hour), ends_at: at(day, hour + 1), price, roster: roster(ids),
        // مباراة بعد يومين يُفتح تسجيلها قبل موعدها بيوم — لتجربة العدّاد
        registration_opens_at: day === 2 && k === 0 ? at(1, hour) : null,
      });
    }
  }

  // مباريات منتهية بنتائج — تغذّي الإحصائيات والمتصدرين
  for (let k = 0; k < 6; k++) {
    const ids = Array.from({ length: 16 }, (_, i) => i).sort(() => rand() - 0.5).slice(0, 10);
    const r = roster(ids, true);
    const sa = Math.floor(rand() * 7);
    const sb = Math.floor(rand() * 7);
    const events: MatchEvent[] = [];
    const scorerFrom = (team: Team, n: number) => {
      const side = r.filter((x) => x.team === team).map((x) => x.player_id);
      const weighted = side.sort((a, b) => (profiles.find((p) => p.id === b)!.preferred_position === 'forward' ? 1 : 0) - (profiles.find((p) => p.id === a)!.preferred_position === 'forward' ? 1 : 0));
      for (let g = 0; g < n; g++) {
        const scorer = weighted[Math.floor(rand() * rand() * weighted.length)];
        events.push({ player_id: scorer, kind: 'goal' });
        const others = side.filter((x) => x !== scorer);
        if (rand() > 0.3) events.push({ player_id: others[Math.floor(rand() * others.length)], kind: 'assist' });
      }
    };
    scorerFrom('A', sa);
    scorerFrom('B', sb);
    const top = events.filter((e) => e.kind === 'goal').map((e) => e.player_id)[0] ?? r[0].player_id;
    matches.push({
      ...base, id: `h${k}`, field_id: k % 2 ? 'f1' : 'f3', organizer_id: r[0].player_id, title: `مباراة ${k + 1} من الشهر`, players_per_side: 5,
      skill_level: 'open', visibility: 'public', starts_at: at(-(k * 3 + 2), 21), ends_at: at(-(k * 3 + 2), 22), price: 40000, roster: r,
      score_a: sa, score_b: sb, events, mvpVotes: r.slice(0, 4).map((x) => ({ voter_id: x.player_id, player_id: top })),
    });
  }
  // مباراة منتهية شاركتَ فيها أنت ونظّمتها — لتجربة التقييم وتسجيل النتيجة
  matches.push({
    ...base, id: 'm0', field_id: 'f1', organizer_id: ME, title: 'مباراة الأمس', players_per_side: 3, reserves: 0, skill_level: 'open', visibility: 'private',
    starts_at: at(0, -3), ends_at: at(0, -2), price: 40000, roster: [...roster([0, 1, 3, 5, 9], true), { player_id: ME, status: 'joined', team: 'B', joined_at: at(-2, 9) }],
  });

  // ---------- البطولات ----------
  const teamNames = ['النسور', 'الصقور', 'الرافدين', 'دجلة', 'الفرات', 'النخيل', 'بابل', 'سومر'];
  const t1Teams: TournamentTeam[] = teamNames.map((name, i) => ({ id: `t1-${i}`, name, group_name: i < 4 ? 'أ' : 'ب', captain_id: `p${i}` }));
  const t1Fixtures: Fixture[] = [];
  let n = 0;
  for (const g of ['أ', 'ب']) {
    const ts = t1Teams.filter((t) => t.group_name === g);
    for (let i = 0; i < ts.length; i++)
      for (let j = i + 1; j < ts.length; j++) {
        const played = n < 8;
        t1Fixtures.push({
          id: `t1-f${n}`, stage: 'group', group_name: g, home_id: ts[i].id, away_id: ts[j].id,
          home_score: played ? Math.floor(rand() * 5) : null, away_score: played ? Math.floor(rand() * 5) : null,
          starts_at: at(played ? -10 + n : n - 6, 20),
        });
        n++;
      }
  }
  for (const [stage, count] of [['semi', 2], ['final', 1]] as const)
    for (let i = 0; i < count; i++)
      t1Fixtures.push({ id: `t1-${stage}${i}`, stage, group_name: null, home_id: null, away_id: null, home_score: null, away_score: null, starts_at: at(stage === 'semi' ? 8 : 12, 20) });

  const tournaments: StoredTournament[] = [
    {
      id: 't1', name: 'دوري بالملعب — الموسم الأول', venue_name: 'ملاعب النخيل', players_per_side: 5, team_count: 8,
      team_fee: 25000, player_fee: 2500, prize: 'كأس + 500,000 د.ع', status: 'ongoing', starts_on: at(-10, 20), format: 'مجموعتان ثم نصف النهائي',
      teams: t1Teams, fixtures: t1Fixtures,
      stats: [0, 4, 12, 13, 8, 1, 6, 11, 3].map((i, k) => ({ player_id: `p${i}`, goals: Math.max(0, 7 - k), assists: (k * 3) % 5, yellow: k % 3 === 0 ? 1 : 0, red: k === 6 ? 1 : 0 })),
    },
    {
      id: 't2', name: 'بطولة الملعب الكامل', venue_name: 'ملعب الرافدين', players_per_side: 11, team_count: 16,
      team_fee: 100000, player_fee: 5000, prize: 'كأس + ميداليات', status: 'registration', starts_on: at(14, 17), format: '4 مجموعات ثم إقصائي',
      teams: ['الأبطال', 'المستقبل', 'الأمل', 'الزوراء'].map((name, i) => ({ id: `t2-${i}`, name, group_name: null, captain_id: `p${i + 10}` })),
      fixtures: [], stats: [],
    },
  ];

  // ---------- اختبارات الأندية ----------
  const trials: StoredTrial[] = [
    {
      id: 'tr1', club_name: 'أكاديمية النجوم', title: 'اختبارات الناشئين 2026', verified_club: true, is_free: true,
      description: 'الأكاديمية تبحث عن مواهب بأعمار 14–18. الكشّافون يراجعون بطاقتك وإحصائياتك قبل الاختبار، وبعده تستلم النتيجة وملاحظات الكشّاف.',
      age_min: 14, age_max: 18, positions: ['forward', 'midfielder'], venue_name: 'ملعب الرافدين', trial_date: at(9, 16), status: 'open', applicants: 37,
    },
    {
      id: 'tr2', club_name: 'نادي الشباب الرياضي', title: 'اختبار حراس المرمى', verified_club: true, is_free: true,
      description: 'اختبار مخصص لحراس المرمى بأعمار 16–21 مع مدرب الحراس في النادي.',
      age_min: 16, age_max: 21, positions: ['goalkeeper'], venue_name: 'ملاعب النخيل', trial_date: at(16, 10), status: 'upcoming', applicants: 0,
    },
    {
      id: 'tr3', club_name: 'أكاديمية دجلة', title: 'اختبارات المدافعين', verified_club: false, is_free: false,
      description: 'اختبار لمراكز الدفاع. رسوم رمزية 5,000 د.ع تشمل التصوير وتقرير الأداء.',
      age_min: 15, age_max: 20, positions: ['defender'], venue_name: 'الصالة الذهبية', trial_date: at(-5, 17), status: 'closed', applicants: 52,
    },
  ];

  // ---------- المنشورات ----------
  const posts: Post[] = [
    { id: 'po1', category: 'full', title: 'صور وفيديوهات مباراة الملعب الكامل — ملعب الرافدين', body: 'لقطات من مباراة السبت الماضي على ملعب الرافدين: 4 أهداف، وحارس الفريق الأزرق كان نجم المباراة. شوف الصور واحفظ لقطاتك.', venue_name: 'ملعب الرافدين', cover_color: '#1E4FD8', media_count: 24, created_at: at(-1, 22) },
    { id: 'po2', category: 'full', title: 'ملخص الجولة الثالثة من دوري بالملعب', body: 'النسور تتصدر المجموعة أ بفارق الأهداف، والفرات يحسم صدارة المجموعة ب. الجولة القادمة الأسبوع الجاي.', venue_name: 'ملاعب النخيل', cover_color: '#163CA8', media_count: 12, created_at: at(-3, 21) },
    { id: 'po3', category: 'full', title: 'صور مباراة الجمعة — ملاعب النخيل', body: 'مباراة قوية انتهت 3-3. شكراً لكل اللاعبين على الروح الرياضية.', venue_name: 'ملاعب النخيل', cover_color: '#0F2E7A', media_count: 18, created_at: at(-6, 20) },
    { id: 'po4', category: 'small', title: 'أسرع هدف هذا الشهر بالخماسي ⚡', body: 'هدف بعد 9 ثواني من صافرة البداية في الصالة الذهبية — مقطع الفيديو بالمنشور.', venue_name: 'الصالة الذهبية', cover_color: '#E65100', media_count: 1, created_at: at(-2, 23) },
  ];

  // ---------- المحادثات ----------
  const msg = (id: string, channel: ChannelKind, sender: string, body: string, ago: number, isAdmin = false): ChatMessage => {
    const p = profiles.find((x) => x.id === sender);
    return { id, channel, sender_id: sender, sender_name: isAdmin ? 'إدارة بالملعب' : p?.full_name ?? 'لاعب', is_admin: isAdmin, body, created_at: new Date(Date.now() - ago * 60000).toISOString() };
  };
  const messages: ChatMessage[] = [
    msg('c1', 'general', 'p0', 'شباب منو جاي خماسي الخميس؟ باقي 3 لاعبين', 180),
    msg('c2', 'general', 'p4', 'آني جاي إن شاء الله 💪', 170),
    msg('c3', 'general', 'p12', 'شنو أخبار البطولة؟ متى القرعة؟', 40),
    msg('c4', 'announcements', 'admin', 'شباب هذه هي مبارياتكم: تابعوا جدول دوري بالملعب من قسم البطولات، والقرعة الجاية يوم السبت.', 60 * 20, true),
    msg('c5', 'announcements', 'admin', 'تم فتح التسجيل لبطولة الملعب الكامل — عدد الفرق محدود.', 60 * 2, true),
    msg('c6', 'support', 'admin', 'أهلاً بك! هنا تكدر تتواصل مع الإدارة مباشرة لأي استفسار أو مشكلة.', 60 * 24 * 2, true),
  ];

  const wallet: Wallet = {
    balance: 7500,
    transactions: [
      { id: 'w1', kind: 'reward', amount: 5000, note: 'مكافأة رجل المباراة', created_at: at(-4, 22) },
      { id: 'w2', kind: 'topup', amount: 10000, note: 'شحن رصيد', created_at: at(-8, 12) },
      { id: 'w3', kind: 'payment', amount: -7500, note: 'حصتك من حجز ملاعب النخيل', created_at: at(-8, 20) },
    ],
  };

  const notifications: AppNotification[] = [
    { id: 'n1', kind: 'general', title: 'هلا بيك ببالملعب 👋', body: 'اختار يوم من الشريط وانضم لمباراة بضغطة وحدة.', match_id: null, read: false, created_at: new Date().toISOString() },
  ];
  // فريق تجريبي: قائده مصطفى كريم، ودزّ لك طلب انضمام
  const teams: StoredTeam[] = [
    { id: 'tm1', name: 'شباب المنصور', captain_id: 'p1', created_at: at(-20, 18), members: [1, 0, 4, 8].map((i, k) => ({ player_id: `p${i}`, joined_at: at(-20 + k, 18) })) },
  ];
  const teamInvites: DB['teamInvites'] = [{ id: 'ti1', team_id: 'tm1', player_id: ME, invited_by: 'p1', status: 'pending', created_at: at(-1, 20) }];
  return {
    signedIn: false, profiles, attributes, venues, matches, ratings: [], tournaments, trials, applications: [], trialAlert: false, posts, messages, wallet,
    suggestions: [], notifications, teams, teamInvites, ads: seedAds(),
    // طلب حذف تجريبي حتى تبين صفحة لوحة التحكم
    deletionRequests: [{ id: 'dr1', player_id: 'p9', player_name: NAMES[9][0], public_id: publicIdOf(9), requested_at: at(-26, 12), due_at: at(-26 + DELETION_GRACE_DAYS, 12), status: 'pending' }],
  };
}

let cache: DB | null = null;
async function db(): Promise<DB> {
  if (cache) return cache;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    cache = raw ? (JSON.parse(raw) as DB) : seed();
  } catch {
    cache = seed();
  }
  // بيانات محفوظة من نسخة أقدم بدون إعلانات: نضيف الستة
  if (!cache.ads) cache.ads = seedAds();
  cache.settings ??= { motm_reward: 10000, referral_reward: 5000, referral_needed: 3 };
  // صديقين دعيتهم: واحد لعب أول مباراة، والثاني بعده
  cache.referrals ??= [
    { referred_id: 'p3', referrer_id: ME, created_at: new Date(Date.now() - 6 * 86400000).toISOString(), qualified_at: new Date(Date.now() - 2 * 86400000).toISOString(), rewarded_at: null },
    { referred_id: 'p7', referrer_id: ME, created_at: new Date(Date.now() - 3 * 86400000).toISOString(), qualified_at: null, rewarded_at: null },
  ];
  cache.watching ??= [];
  cache.favDays ??= [];
  cache.crashes ??= [];
  cache.matchMessages ??= [];
  cache.blocks ??= [];
  cache.venueOwners ??= { v1: ME };
  return cache;
}
/** الإعلانات الستة (من القوالب) بالبيانات التجريبية */
function seedAds(): Ad[] {
  const created = new Date().toISOString();
  return AD_TEMPLATE_ORDER.map((t, i) => ({ ...adFromTemplate(t), id: `ad-${i + 1}`, created_at: created }));
}

async function save() {
  try {
    if (cache) await AsyncStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* التخزين غير متاح — نكمل من الذاكرة */
  }
}

const teamCount = (d: DB, playerId: string) => d.teams.filter((t) => t.members.some((m) => m.player_id === playerId)).length;

function teamView(d: DB, t: StoredTeam): PlayerTeam {
  const prof = (id: string) => d.profiles.find((p) => p.id === id);
  const members = [...t.members]
    .sort((a, b) => (a.player_id === t.captain_id ? -1 : b.player_id === t.captain_id ? 1 : a.joined_at.localeCompare(b.joined_at)))
    .flatMap((m) => {
      const p = prof(m.player_id);
      return p ? [{ player_id: p.id, full_name: p.full_name, avatar_url: p.avatar_url ?? null, preferred_position: p.preferred_position, role: m.player_id === t.captain_id ? ('captain' as const) : ('member' as const) }] : [];
    });
  const pending = t.captain_id === ME
    ? d.teamInvites.filter((i) => i.team_id === t.id && i.status === 'pending').map((i) => ({ invite_id: i.id, player_id: i.player_id, full_name: prof(i.player_id)?.full_name ?? 'لاعب' }))
    : [];
  return { id: t.id, name: t.name, captain_id: t.captain_id, created_at: t.created_at, members, pending, is_captain: t.captain_id === ME };
}

const fieldOf = (d: DB, fieldId: string) => {
  for (const v of d.venues) for (const f of v.fields) if (f.id === fieldId) return { venue: v, field: f };
  return null;
};

function toMatch(d: DB, m: StoredMatch): Match {
  const loc = fieldOf(d, m.field_id);
  const mine = m.roster.find((r) => r.player_id === ME && (r.status === 'joined' || r.status === 'waitlist'));
  const joined = m.roster.filter((r) => r.status === 'joined').length;
  const max = m.players_per_side * 2;
  const ended = new Date(m.ends_at) < new Date();
  return {
    id: m.id, booking_id: null, organizer_id: m.organizer_id, title: m.title, players_per_side: m.players_per_side, max_players: max,
    reserves: m.reserves, skill_level: m.skill_level, visibility: m.visibility,
    status: m.cancelled ? 'cancelled' : ended ? 'finished' : joined >= max ? 'full' : 'open',
    starts_at: m.starts_at, ends_at: m.ends_at, cost_per_player: Math.ceil(m.price / max / 250) * 250,
    venue_name: loc?.venue.name ?? null, field_name: loc?.field.name ?? null, joined_count: joined,
    registration_opens_at: m.registration_opens_at ?? null, venue_address: loc?.venue.address ?? null, my_status: mine?.status ?? null,
    venue_id: loc?.venue.id ?? null, venue_photo: loc?.venue.photo_url ?? null, venue_city: loc?.venue.city ?? null,
    discount_pct: m.discount_pct ?? 0, motm_player_id: m.motm_player_id ?? null,
    motm_name: m.motm_player_id ? d.profiles.find((p) => p.id === m.motm_player_id)?.full_name ?? null : null,
    closed_at: m.closed_at ?? null,
    attended_count: m.roster.filter((r) => r.attendance === 'attended').length,
    no_show_count: m.roster.filter((r) => r.attendance === 'no_show').length,
  };
}

/** سعر اللاعب بعد الخصم */
const priceAfter = (d: DB, m: StoredMatch) => {
  const c = toMatch(d, m).cost_per_player ?? 0;
  return Math.round((c * (100 - (m.discount_pct ?? 0))) / 100);
};

function notifyMe(d: DB, kind: AppNotification['kind'], title: string, body: string, matchId: string | null = null) {
  d.notifications.push({ id: `n${Date.now()}${Math.floor(Math.random() * 1000)}`, kind, title, body, match_id: matchId, read: false, created_at: new Date().toISOString() });
}

function statsOf(d: DB, playerId: string, range?: { from: Date; to: Date }): PlayerStats {
  const s: PlayerStats = { matches: 0, wins: 0, draws: 0, losses: 0, goals: 0, assists: 0, mvps: 0, yellow: 0, red: 0 };
  for (const m of d.matches) {
    if (m.score_a == null || m.score_b == null) continue;
    if (range && (new Date(m.starts_at) < range.from || new Date(m.starts_at) >= range.to)) continue;
    const r = m.roster.find((x) => x.player_id === playerId && x.status === 'joined');
    if (!r) continue;
    s.matches++;
    if (r.team) {
      const mine = r.team === 'A' ? m.score_a : m.score_b;
      const theirs = r.team === 'A' ? m.score_b : m.score_a;
      if (mine > theirs) s.wins++;
      else if (mine < theirs) s.losses++;
      else s.draws++;
    }
    s.goals += m.events.filter((e) => e.player_id === playerId && e.kind === 'goal').length;
    s.assists += m.events.filter((e) => e.player_id === playerId && e.kind === 'assist').length;
    s.yellow += m.events.filter((e) => e.player_id === playerId && e.kind === 'yellow').length;
    s.red += m.events.filter((e) => e.player_id === playerId && e.kind === 'red').length;
    const votes = new Map<string, number>();
    for (const v of m.mvpVotes) votes.set(v.player_id, (votes.get(v.player_id) ?? 0) + 1);
    const best = [...votes.entries()].sort((a, b) => b[1] - a[1])[0];
    if (best && best[0] === playerId) s.mvps++;
  }
  return s;
}

function cardOf(d: DB, p: Profile): PlayerCard {
  const attributes = d.attributes[p.id] ?? attributesFromRating(p.skill_rating, p.preferred_position);
  const stats = statsOf(d, p.id);
  return { profile: { ...p, matches_played: stats.matches }, attributes, overall: overallOf(attributes, p.preferred_position), stats };
}

const delay = () => new Promise((r) => setTimeout(r, 120));

export const demoApi: Api = {
  isDemo: true,
  async currentUserId() {
    return (await db()).signedIn ? ME : null;
  },
  async signInWithGoogle() {
    await delay();
    (await db()).signedIn = true;
    await save();
  },
  async getMyPhone() {
    return (await db()).myPhone ?? null;
  },
  async sendOtp(phone) {
    await delay();
    if (toWesternDigits(phone).replace(/\D/g, '').length < 10) throw new Error('رقم الهاتف مو صحيح');
  },
  async verifyOtp(_phone, code) {
    await delay();
    if (toWesternDigits(code).trim() !== '1234') throw new Error('رمز التحقق مو صحيح (في الوضع التجريبي الرمز هو 1234)');
    (await db()).signedIn = true;
    await save();
  },
  async signOut() {
    (await db()).signedIn = false;
    await save();
  },
  async getMyProfile() {
    const d = await db();
    const p = d.profiles.find((x) => x.id === ME);
    return p ? { ...p, matches_played: statsOf(d, ME).matches } : null;
  },
  async saveProfile(input: ProfileInput) {
    const d = await db();
    const { phone, ...profile } = input;
    if (phone !== undefined) d.myPhone = phone;
    const existing = d.profiles.find((p) => p.id === ME);
    if (existing) Object.assign(existing, profile);
    else d.profiles.push({ id: ME, ...profile, skill_rating: 3, reliability_score: 100, matches_played: 0, public_id: ME_PUBLIC_ID });
    await save();
  },
  async listVenues() {
    await delay();
    return (await db()).venues;
  },
  async getVenue(id) {
    return (await db()).venues.find((v) => v.id === id) ?? null;
  },
  async getBusy(fieldId, day): Promise<BusyRange[]> {
    const d = await db();
    const start = new Date(day);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    return [...d.matches, ...(d.blocks ?? [])]
      .filter((m) => m.field_id === fieldId && new Date(m.starts_at) < end && new Date(m.ends_at) > start)
      .map((m) => ({ starts_at: m.starts_at, ends_at: m.ends_at }));
  },
  async createMatch() {
    throw new Error('إنشاء المباريات صار من لوحة التحكم فقط — تكدر تقترح مباراة من «حسابي»');
  },
  async listOpenMatches() {
    await delay();
    const d = await db();
    return d.matches
      .filter((m) => m.visibility === 'public' && !m.cancelled && new Date(m.ends_at) > new Date())
      .map((m) => toMatch(d, m))
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  },
  async listMyMatches() {
    const d = await db();
    return d.matches
      .filter((m) => m.roster.some((r) => r.player_id === ME && (r.status === 'joined' || r.status === 'waitlist')))
      .map((m) => toMatch(d, m))
      .sort((a, b) => b.starts_at.localeCompare(a.starts_at));
  },
  async getMatch(id): Promise<MatchDetail | null> {
    const d = await db();
    const m = d.matches.find((x) => x.id === id);
    if (!m) return null;
    const roster: RosterEntry[] = m.roster
      .filter((r) => r.status === 'joined' || r.status === 'waitlist')
      .map((r) => {
        const profile = d.profiles.find((p) => p.id === r.player_id)!;
        return { ...r, position: profile?.preferred_position ?? null, profile };
      })
      .filter((r) => r.profile);
    return { ...toMatch(d, m), roster, score_a: m.score_a, score_b: m.score_b, events: m.events };
  },
  async joinMatch(id) {
    const d = await db();
    const m = d.matches.find((x) => x.id === id);
    if (!m) throw new Error('المباراة مو موجودة');
    if (!d.profiles.some((p) => p.id === ME)) throw new Error('كمّل ملفك الشخصي بالأول');
    const mine = m.roster.find((r) => r.player_id === ME);
    if (mine && (mine.status === 'joined' || mine.status === 'waitlist')) return mine.status;
    if (m.registration_opens_at && new Date(m.registration_opens_at) > new Date()) throw new Error('التسجيل لم يُفتح بعد لهذه المباراة');
    const joined = m.roster.filter((r) => r.status === 'joined').length;
    const status: RosterStatus = joined < m.players_per_side * 2 ? 'joined' : 'waitlist';
    if (mine) Object.assign(mine, { status, team: null, joined_at: new Date().toISOString() });
    else m.roster.push({ player_id: ME, status, team: null, joined_at: new Date().toISOString() });
    await save();
    return status;
  },
  async leaveMatch(id) {
    const d = await db();
    const m = d.matches.find((x) => x.id === id);
    const mine = m?.roster.find((r) => r.player_id === ME);
    if (!m || !mine || (mine.status !== 'joined' && mine.status !== 'waitlist')) return;
    if (!canWithdraw(m.starts_at, mine.status, mine.joined_at, Date.now())) throw new Error(WITHDRAW_CLOSED_MSG);
    const was = mine.status;
    mine.status = 'left';
    mine.team = null;
    if (was === 'joined') {
      const next = m.roster.filter((r) => r.status === 'waitlist').sort((a, b) => a.joined_at.localeCompare(b.joined_at))[0];
      if (next) {
        next.status = 'joined';
        if (next.player_id === ME) {
          d.notifications.push({ id: `n${Date.now()}`, kind: 'promoted', title: 'دخلت المباراة 🎉', body: 'انسحب لاعب وصار إلك مكان بالمباراة.', match_id: m.id, read: false, created_at: new Date().toISOString() });
        }
      }
    }
    await save();
  },
  async saveTeams(id, assignments) {
    const m = (await db()).matches.find((x) => x.id === id);
    if (!m) return;
    for (const r of m.roster) r.team = assignments[r.player_id] ?? null;
    await save();
  },
  async submitRatings(matchId, ratings: RatingInput[], mvpId) {
    const d = await db();
    const m = d.matches.find((x) => x.id === matchId);
    if (!m) throw new Error('المباراة مو موجودة');
    if (m.ratedBy.includes(ME)) throw new Error('قيّمت هاي المباراة قبل');
    for (const r of ratings) {
      const score = (r.skill * 2 + r.teamwork + r.sportsmanship) / 4;
      d.ratings.push({ match_id: matchId, rater_id: ME, ratee_id: r.ratee_id, score });
      const p = d.profiles.find((x) => x.id === r.ratee_id);
      if (p) {
        const all = d.ratings.filter((x) => x.ratee_id === p.id).map((x) => x.score);
        p.skill_rating = Math.round(((p.skill_rating * 5 + all.reduce((a, b) => a + b, 0)) / (5 + all.length)) * 100) / 100;
      }
    }
    if (mvpId) m.mvpVotes.push({ voter_id: ME, player_id: mvpId });
    m.ratedBy.push(ME);
    await save();
  },
  async submitResult(matchId, input) {
    const d = await db();
    const m = d.matches.find((x) => x.id === matchId);
    if (!m) throw new Error('المباراة مو موجودة');
    if (m.organizer_id !== ME) throw new Error('فقط منظّم المباراة يسجّل النتيجة');
    const goals = (t: Team) => input.events.filter((e) => e.kind === 'goal' && m.roster.find((r) => r.player_id === e.player_id)?.team === t).length;
    if (goals('A') > input.score_a || goals('B') > input.score_b) throw new Error('عدد الهدّافين أكبر من نتيجة الفريق');
    m.score_a = input.score_a;
    m.score_b = input.score_b;
    m.events = input.events;
    await save();
  },

  async getPlayerCard(playerId) {
    const d = await db();
    const p = d.profiles.find((x) => x.id === playerId);
    return p ? cardOf(d, p) : null;
  },
  async getLeaderboard(kind: LeaderKind, limit = 10): Promise<LeaderRow[]> {
    const d = await db();
    const rows = d.profiles.map((p) => {
      const s = statsOf(d, p.id);
      const value = kind === 'goals' ? s.goals : kind === 'assists' ? s.assists : kind === 'mvps' ? s.mvps : p.skill_rating;
      return { profile: p, value };
    });
    return rows.filter((r) => r.value > 0).sort((a, b) => b.value - a.value).slice(0, limit);
  },
  async getTeamOfWeek() {
    const d = await db();
    return pickTeamOfWeek(d.profiles.filter((p) => p.id !== ME).map((p) => cardOf(d, p)));
  },
  async getRankings(monthOffset) {
    const d = await db();
    const range = monthRange(monthOffset);
    return d.profiles
      .map((p) => {
        const stats = statsOf(d, p.id, range);
        const attributes = d.attributes[p.id] ?? attributesFromRating(p.skill_rating, p.preferred_position);
        return { profile: p, stats, points: pointsOf(stats), overall: overallOf(attributes, p.preferred_position) };
      })
      .filter((r) => r.stats.matches > 0)
      .sort((a, b) => b.points - a.points || b.overall - a.overall);
  },
  async getPlayerOfMonth() {
    const d = await db();
    const cards = d.profiles.map((p) => cardOf(d, p));
    const score = (c: PlayerCard) => c.stats.goals * 3 + c.stats.assists * 2 + c.stats.mvps * 4 + c.stats.wins;
    return cards.sort((a, b) => score(b) - score(a))[0] ?? null;
  },

  async listTournaments() {
    await delay();
    const d = await db();
    return d.tournaments.map(({ teams, fixtures: _f, stats: _s, ...t }) => ({ ...t, registered_teams: teams.length }));
  },
  async getTournament(id): Promise<TournamentDetail | null> {
    const d = await db();
    const t = d.tournaments.find((x) => x.id === id);
    if (!t) return null;
    const { stats, ...rest } = t;
    const player_stats = stats
      .map((g) => ({ profile: d.profiles.find((p) => p.id === g.player_id)!, goals: g.goals, assists: g.assists, yellow: g.yellow, red: g.red }))
      .filter((r) => r.profile);
    const scorers = player_stats.filter((r) => r.goals > 0).map((r) => ({ profile: r.profile, value: r.goals })).sort((a, b) => b.value - a.value);
    return { ...rest, registered_teams: t.teams.length, scorers, player_stats };
  },
  async registerTeam(tournamentId, teamName) {
    const d = await db();
    const t = d.tournaments.find((x) => x.id === tournamentId);
    if (!t) throw new Error('البطولة مو موجودة');
    if (t.status !== 'registration') throw new Error('التسجيل مغلق لهذه البطولة');
    if (t.teams.length >= t.team_count) throw new Error('اكتمل عدد الفرق');
    if (t.teams.some((x) => x.captain_id === ME)) throw new Error('سجّلت فريقاً في هذه البطولة مسبقاً');
    if (teamName.trim().length < 2) throw new Error('اكتب اسم الفريق');
    t.teams.push({ id: `${t.id}-${Date.now()}`, name: teamName.trim(), group_name: null, captain_id: ME });
    await save();
  },

  async listTrials() {
    await delay();
    const d = await db();
    return d.trials.map((t) => ({ ...t, my_application: d.applications.find((a) => a.trial_id === t.id) ?? null }));
  },
  async getTrial(id) {
    const d = await db();
    const t = d.trials.find((x) => x.id === id);
    return t ? { ...t, my_application: d.applications.find((a) => a.trial_id === t.id) ?? null } : null;
  },
  async applyToTrial(id) {
    const d = await db();
    const t = d.trials.find((x) => x.id === id);
    if (!t) throw new Error('الاختبار مو موجود');
    if (t.status !== 'open') throw new Error('التقديم غير متاح لهذا الاختبار');
    if (d.applications.some((a) => a.trial_id === id)) throw new Error('قدّمت على هذا الاختبار مسبقاً');
    d.applications.push({ trial_id: id, status: 'pending', scout_note: null });
    t.applicants++;
    await save();
  },
  async getTrialAlert() {
    return (await db()).trialAlert;
  },
  async setTrialAlert(on) {
    (await db()).trialAlert = on;
    await save();
  },

  async listPosts(category) {
    await delay();
    return (await db()).posts.filter((p) => p.category === category).sort((a, b) => b.created_at.localeCompare(a.created_at));
  },
  async getPost(id) {
    return (await db()).posts.find((p) => p.id === id) ?? null;
  },

  async listChannels(): Promise<ChatChannel[]> {
    const d = await db();
    const last = (k: ChannelKind) => {
      const m = d.messages.filter((x) => x.channel === k).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
      return m ? { sender_name: m.sender_name, body: m.body, created_at: m.created_at } : null;
    };
    return [
      { id: 'announcements', title: 'التبليغات', subtitle: 'إعلانات رسمية من الإدارة', last_message: last('announcements'), important: true, can_post: false },
      { id: 'support', title: 'محادثة الإدارة', subtitle: 'تواصل خاص ومباشر مع الإدارة', last_message: last('support'), important: false, can_post: true },
    ];
  },
  async listMessages(channel) {
    const d = await db();
    return d.messages.filter((m) => m.channel === channel && (channel !== 'support' || m.sender_id === ME || m.is_admin)).sort((a, b) => a.created_at.localeCompare(b.created_at));
  },
  async sendMessage(channel, body) {
    const d = await db();
    if (channel === 'announcements') throw new Error('التبليغات للإدارة فقط');
    const text = body.trim();
    if (!text) return;
    const me = d.profiles.find((p) => p.id === ME);
    d.messages.push({ id: `c${Date.now()}`, channel, sender_id: ME, sender_name: me?.full_name ?? 'أنا', is_admin: false, body: text.slice(0, 1000), created_at: new Date().toISOString() });
    await save();
  },

  // ---------- فريقي ----------
  async findPlayerByPublicId(code) {
    const id = normalizePublicId(code);
    if (!id) return null;
    await delay();
    return (await db()).profiles.find((p) => p.public_id === id) ?? null;
  },
  async listMyTeams() {
    const d = await db();
    return d.teams.filter((t) => t.members.some((m) => m.player_id === ME)).map((t) => teamView(d, t));
  },
  async getTeam(id) {
    const d = await db();
    const t = d.teams.find((x) => x.id === id && x.members.some((m) => m.player_id === ME));
    return t ? teamView(d, t) : null;
  },
  async createTeam(name) {
    const d = await db();
    const err = teamNameError(name);
    if (err) throw new Error(err);
    if (!d.profiles.some((p) => p.id === ME)) throw new Error('كمّل ملفك الشخصي بالأول');
    if (!canJoinAnotherTeam(teamCount(d, ME))) throw new Error('وصلت الحد: تكدر تكون بـ 5 فرق بس');
    const id = `tm${Date.now()}`;
    d.teams.push({ id, name: name.trim(), captain_id: ME, created_at: new Date().toISOString(), members: [{ player_id: ME, joined_at: new Date().toISOString() }] });
    await save();
    return id;
  },
  async inviteToTeam(teamId, playerId) {
    const d = await db();
    const t = d.teams.find((x) => x.id === teamId);
    if (!t) throw new Error('الفريق مو موجود');
    if (t.captain_id !== ME) throw new Error('بس قائد الفريق يكدر يضيف لاعبين');
    if (playerId === ME) throw new Error('إنت بالفريق من قبل');
    if (t.members.some((m) => m.player_id === playerId)) throw new Error('اللاعب بالفريق من قبل');
    if (d.teamInvites.some((i) => i.team_id === teamId && i.player_id === playerId && i.status === 'pending')) throw new Error('دزّيت له طلب من قبل، بانتظار موافقته');
    if (t.members.length >= MAX_TEAM_MEMBERS) throw new Error('الفريق مكتمل (22 لاعب)');
    if (!canJoinAnotherTeam(teamCount(d, playerId))) throw new Error('اللاعب وصل الحد: 5 فرق');
    d.teamInvites.push({ id: `ti${Date.now()}`, team_id: teamId, player_id: playerId, invited_by: ME, status: 'pending', created_at: new Date().toISOString() });
    await save();
  },
  async listTeamInvites() {
    const d = await db();
    return d.teamInvites
      .filter((i) => i.player_id === ME && i.status === 'pending')
      .flatMap((i): TeamInvite[] => {
        const t = d.teams.find((x) => x.id === i.team_id);
        if (!t) return [];
        const captain = d.profiles.find((p) => p.id === t.captain_id);
        return [{ id: i.id, team_id: t.id, team_name: t.name, captain_name: captain?.full_name ?? '', members_count: t.members.length, created_at: i.created_at }];
      });
  },
  async respondTeamInvite(inviteId, accept) {
    const d = await db();
    const inv = d.teamInvites.find((i) => i.id === inviteId && i.player_id === ME && i.status === 'pending');
    if (!inv) throw new Error('الطلب مو موجود');
    if (accept) {
      if (!canJoinAnotherTeam(teamCount(d, ME))) throw new Error('وصلت الحد: تكدر تكون بـ 5 فرق بس. اطلع من فريق أول');
      const t = d.teams.find((x) => x.id === inv.team_id);
      if (!t) throw new Error('الفريق مو موجود');
      if (!t.members.some((m) => m.player_id === ME)) t.members.push({ player_id: ME, joined_at: new Date().toISOString() });
    }
    inv.status = accept ? 'accepted' : 'rejected';
    await save();
  },
  async leaveTeam(teamId) {
    const d = await db();
    const t = d.teams.find((x) => x.id === teamId);
    if (!t || !t.members.some((m) => m.player_id === ME)) return;
    const next = nextCaptain(t.members, ME);
    t.members = t.members.filter((m) => m.player_id !== ME);
    if (t.captain_id === ME) {
      if (next) t.captain_id = next;
      else d.teams = d.teams.filter((x) => x.id !== teamId);
    }
    await save();
  },
  async removeTeamMember(teamId, playerId) {
    const d = await db();
    const t = d.teams.find((x) => x.id === teamId);
    if (!t || t.captain_id !== ME) throw new Error('بس قائد الفريق يكدر يشيل لاعبين');
    if (playerId === ME) throw new Error('استعمل «اطلع من الفريق»');
    t.members = t.members.filter((m) => m.player_id !== playerId);
    for (const i of d.teamInvites) if (i.team_id === teamId && i.player_id === playerId && i.status === 'pending') i.status = 'rejected';
    await save();
  },
  async joinMatchWithTeam(matchId, teamId) {
    const d = await db();
    const t = d.teams.find((x) => x.id === teamId);
    if (!t || t.captain_id !== ME) throw new Error('بس قائد الفريق يكدر يدخّل الفريق');
    const m = d.matches.find((x) => x.id === matchId);
    if (!m) throw new Error('المباراة مو موجودة');
    if (new Date(m.starts_at) < new Date()) throw new Error('ما تكدر تنضم لهاي المباراة');
    if (m.registration_opens_at && new Date(m.registration_opens_at) > new Date()) throw new Error('التسجيل لم يُفتح بعد لهذه المباراة');
    const joined = m.roster.filter((r) => r.status === 'joined');
    const toAdd = t.members.filter((mb) => !joined.some((r) => r.player_id === mb.player_id));
    const err = teamJoinError(m.players_per_side * 2 - joined.length, toAdd.length);
    if (err) throw new Error(err);
    const now = new Date().toISOString();
    for (const mb of toAdd) {
      const r = m.roster.find((x) => x.player_id === mb.player_id);
      if (r) Object.assign(r, { status: 'joined', team: null, joined_at: now, team_id: teamId, paid_by: ME });
      else m.roster.push({ player_id: mb.player_id, status: 'joined', team: null, joined_at: now, team_id: teamId, paid_by: ME });
    }
    await save();
    return toAdd.length;
  },
  async suggestTeamMatch(teamId, input) {
    const d = await db();
    const t = d.teams.find((x) => x.id === teamId);
    if (!t || t.captain_id !== ME) throw new Error('بس قائد الفريق يكدر يطلب مباراة للفريق');
    if (!input.venue_id && !input.venue_text?.trim()) throw new Error('اختار ملعب أو اكتب اسمه');
    if (t.members.length > input.players_per_side * 2) throw new Error(`حجم المباراة أصغر من فريقك (${t.members.length} لاعب)`);
    const me = d.profiles.find((p) => p.id === ME);
    const venue = d.venues.find((v) => v.id === input.venue_id);
    d.suggestions.unshift({
      ...input, id: `s${Date.now()}`, player_id: ME, player_name: me?.full_name ?? 'لاعب', venue_name: venue?.name ?? input.venue_text,
      status: 'pending', created_at: new Date().toISOString(), team_id: t.id, team_name: t.name, team_size: t.members.length,
    });
    await save();
  },

  async getWallet() {
    return (await db()).wallet;
  },
  async listPlayers(query) {
    const q = query.trim();
    return (await db()).profiles.filter((p) => p.id !== ME && (!q || p.full_name.includes(q))).sort((a, b) => b.skill_rating - a.skill_rating);
  },
  async requestAccountDeletion() {
    const d = await db();
    const me = d.profiles.find((p) => p.id === ME);
    if (!me) throw new Error('كمّل ملفك الشخصي بالأول');
    if (!d.deletionRequests.some((r) => r.player_id === ME && r.status === 'pending')) {
      const now = new Date();
      const due = new Date(now);
      due.setDate(due.getDate() + DELETION_GRACE_DAYS);
      d.deletionRequests.unshift({ id: `dr${Date.now()}`, player_id: ME, player_name: me.full_name, public_id: me.public_id ?? null, requested_at: now.toISOString(), due_at: due.toISOString(), status: 'pending' });
    }
    d.signedIn = false;
    await save();
  },
  async cancelMyDeletionRequest() {
    const d = await db();
    const r = d.deletionRequests.find((x) => x.player_id === ME && x.status === 'pending');
    if (!r) return false;
    r.status = 'cancelled';
    await save();
    return true;
  },
  async adminListDeletionRequests() {
    return [...(await db()).deletionRequests].sort((a, b) => a.due_at.localeCompare(b.due_at));
  },
  async adminCompleteDeletion(requestId) {
    const d = await db();
    const r = d.deletionRequests.find((x) => x.id === requestId && x.status === 'pending');
    if (!r) throw new Error('الطلب مو موجود أو انلغى');
    const p = d.profiles.find((x) => x.id === r.player_id);
    if (p) Object.assign(p, { full_name: 'حساب محذوف', city: null, avatar_url: null });
    for (const m of d.matches) {
      if (new Date(m.starts_at) > new Date()) for (const x of m.roster) if (x.player_id === r.player_id && (x.status === 'joined' || x.status === 'waitlist')) x.status = 'left';
    }
    for (const t of d.teams) t.members = t.members.filter((mb) => mb.player_id !== r.player_id);
    d.teams = d.teams.filter((t) => t.members.length > 0);
    r.status = 'done';
    await save();
  },

  async uploadAvatar(localUri) {
    const d = await db();
    const me = d.profiles.find((p) => p.id === ME);
    if (!me) throw new Error('كمّل ملفك الشخصي بالأول');
    me.avatar_url = await persistable(localUri);
    await save();
    return me.avatar_url;
  },

  async suggestMatch(input) {
    const d = await db();
    const me = d.profiles.find((p) => p.id === ME);
    if (!input.venue_id && !input.venue_text?.trim()) throw new Error('اختار ملعب أو اكتب اسمه');
    const venue = d.venues.find((v) => v.id === input.venue_id);
    d.suggestions.unshift({
      ...input, id: `s${Date.now()}`, player_id: ME, player_name: me?.full_name ?? 'لاعب', venue_name: venue?.name ?? input.venue_text,
      status: 'pending', created_at: new Date().toISOString(),
    });
    await save();
  },
  async listMySuggestions() {
    return (await db()).suggestions.filter((x) => x.player_id === ME);
  },

  async listNotifications() {
    return [...(await db()).notifications].sort((a, b) => b.created_at.localeCompare(a.created_at));
  },
  async markNotificationsRead() {
    const d = await db();
    for (const n of d.notifications) n.read = true;
    await save();
  },
  async savePushToken() {
    /* الوضع التجريبي: لا يوجد خادم إشعارات */
  },

  // ---------- لوحة التحكم (في الوضع التجريبي مفتوحة للتجربة) ----------
  async isAdmin() {
    return true;
  },
  async myRole(): Promise<UserRole> {
    return 'admin';
  },
  async setRegistrationAlert() {
    /* الوضع التجريبي: التنبيه محلي بالهاتف */
  },
  async staffListMatches() {
    const d = await db();
    const from = Date.now() - 24 * 3600_000;
    return d.matches
      .filter((m) => new Date(m.starts_at).getTime() >= from)
      .map((m) => toMatch(d, m))
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  },
  async staffCancelMatch(matchId, reason) {
    const d = await db();
    const m = d.matches.find((x) => x.id === matchId);
    if (!m) throw new Error('المباراة مو موجودة');
    if (m.closed_at) throw new Error('المباراة مسكّرة، ما تنلغي');
    if (m.cancelled) return;
    m.cancelled = true;
    if (m.roster.some((r) => r.player_id === ME && (r.status === 'joined' || r.status === 'waitlist'))) {
      notifyMe(d, 'cancelled', 'انلغت المباراة ❌', reason?.trim() || 'الإدارة لغت المباراة. تكدر تنضم لمباراة ثانية من الرئيسية.', m.id);
    }
    await save();
  },
  async adminListStaff(): Promise<StaffMember[]> {
    const d = await db();
    return d.profiles.filter((p) => p.role === 'staff').map((p) => ({ id: p.id, full_name: p.full_name, public_id: p.public_id ?? null, avatar_url: p.avatar_url ?? null }));
  },
  async adminSetStaff(publicId, on) {
    const d = await db();
    const p = d.profiles.find((x) => x.public_id === normalizePublicId(publicId));
    if (!p) throw new Error('ماكو لاعب بهذا الرقم');
    if (p.id === ME) throw new Error('هذا الحساب مدير');
    p.role = on ? 'staff' : 'player';
    await save();
    return p.full_name;
  },
  async adminCreateMatch(input: AdminMatchInput) {
    const d = await db();
    const loc = fieldOf(d, input.field_id);
    if (!loc) throw new Error('الملعب مو موجود');
    const starts = new Date(input.starts_at);
    if (starts.getTime() < Date.now()) throw new Error('الموعد لازم يكون بالمستقبل');
    const ends = new Date(starts);
    ends.setHours(ends.getHours() + input.hours);
    const clash = d.matches.some((m) => m.field_id === input.field_id && new Date(m.starts_at) < ends && new Date(m.ends_at) > starts);
    if (clash) throw new Error('هذا الوقت محجوز بنفس الملعب');
    const id = `a${Date.now()}`;
    d.matches.push({
      id, field_id: input.field_id, organizer_id: ME, title: input.title || null, players_per_side: input.players_per_side, reserves: 2,
      skill_level: input.skill_level, visibility: input.visibility, starts_at: starts.toISOString(), ends_at: ends.toISOString(),
      price: loc.field.default_price * input.hours, roster: [], ratedBy: [], score_a: null, score_b: null, events: [], mvpVotes: [],
      registration_opens_at: input.registration_opens_at,
    });
    if (input.suggestion_id) {
      const sg = d.suggestions.find((x) => x.id === input.suggestion_id);
      if (sg) {
        sg.status = 'scheduled';
        const team = sg.team_id ? d.teams.find((x) => x.id === sg.team_id) : null;
        const created = d.matches.find((x) => x.id === id);
        if (team && created) {
          const now = new Date().toISOString();
          for (const mb of team.members.slice(0, created.players_per_side * 2)) {
            created.roster.push({ player_id: mb.player_id, status: 'joined', team: null, joined_at: now, team_id: team.id, paid_by: team.captain_id });
          }
          if (team.members.some((mb) => mb.player_id === ME) && sg.player_id !== ME) {
            d.notifications.push({ id: `n${Date.now()}t`, kind: 'match_created', title: 'مباراة لفريقك ⚽', body: 'الإدارة نزّلت المباراة اللي طلبها قائد فريقك، وانضفت لها.', match_id: id, read: false, created_at: now });
          }
        }
        if (sg.player_id === ME) {
          d.notifications.push({ id: `n${Date.now()}`, kind: 'match_created', title: 'اقتراحك صار مباراة ⚽', body: `الإدارة نزّلت مباراة بـ${loc.venue.name}. انضم قبل ما يكتمل العدد!`, match_id: id, read: false, created_at: new Date().toISOString() });
        }
      }
    }
    // أيامي المفضلة: إشعار بالمباراة الجديدة
    if (d.favDays?.includes(starts.getDay())) notifyMe(d, 'fav_day', 'مباراة جديدة بيومك المفضل ⚽', `${loc.venue.name} — ${formatClock(starts.toISOString())}`, id);
    await save();
    return id;
  },
  async adminListSuggestions() {
    return (await db()).suggestions;
  },
  async adminSetSuggestionStatus(id, status) {
    const d = await db();
    const sg = d.suggestions.find((x) => x.id === id);
    if (sg) sg.status = status;
    await save();
  },
  async adminUploadVenuePhoto(venueId, localUri) {
    const d = await db();
    const v = d.venues.find((x) => x.id === venueId);
    if (!v) throw new Error('الملعب مو موجود');
    v.photo_url = await persistable(localUri);
    await save();
    return v.photo_url;
  },
  async adminSetVenueLocation(venueId, lat, lng) {
    const d = await db();
    const v = d.venues.find((x) => x.id === venueId);
    if (!v) throw new Error('الملعب مو موجود');
    v.lat = lat;
    v.lng = lng;
    await save();
  },

  async listAds() {
    const d = await db();
    const me = d.profiles.find((x) => x.id === ME);
    return liveAdsFor(d.ads, me?.city ?? null);
  },
  async adminListAds() {
    return [...(await db()).ads].sort((a, b) => a.sort - b.sort || a.created_at.localeCompare(b.created_at));
  },
  async adminSaveAd(input) {
    const err = adError(input);
    if (err) throw new Error(err);
    const d = await db();
    const { id, ...rest } = input;
    const existing = id ? d.ads.find((a) => a.id === id) : undefined;
    let saved: Ad;
    if (existing) {
      Object.assign(existing, rest);
      saved = existing;
    } else {
      saved = { ...rest, id: `ad-${Date.now()}`, created_at: new Date().toISOString() };
      d.ads.push(saved);
    }
    await save();
    return { ...saved };
  },
  async adminDeleteAd(id) {
    const d = await db();
    d.ads = d.ads.filter((a) => a.id !== id);
    await save();
  },
  async adminUploadAdImage(localUri) {
    return persistable(localUri);
  },

  // ---------- المكافآت ----------
  async getSettings() {
    return { ...(await db()).settings! };
  },
  async adminSaveSettings(st) {
    const d = await db();
    if (st.referral_needed < 1 || st.motm_reward < 0 || st.referral_reward < 0) throw new Error('الأرقام لازم تكون موجبة');
    d.settings = { ...st };
    await save();
  },
  async getReferrals() {
    const d = await db();
    const name = (id: string) => d.profiles.find((p) => p.id === id)?.full_name ?? 'لاعب';
    const mine = d.referrals!.filter((r) => r.referrer_id === ME);
    const by = d.referrals!.find((r) => r.referred_id === ME);
    return {
      code: ME_PUBLIC_ID,
      friends: mine.map((r) => ({ name: name(r.referred_id), status: r.rewarded_at ? 'rewarded' : r.qualified_at ? 'played' : 'joined', created_at: r.created_at }) as const),
      referred_by: by ? name(by.referrer_id) : null,
      can_claim: !by,
    };
  },
  async claimReferral(code) {
    const d = await db();
    const id = normalizePublicId(code);
    const p = d.profiles.find((x) => x.public_id === id);
    if (!p) throw new Error('ماكو لاعب بهذا الرقم');
    if (p.id === ME) throw new Error('ما تكدر تدعو نفسك 🙂');
    if (d.referrals!.some((r) => r.referred_id === ME)) throw new Error('سجّلت رقم صديق من قبل');
    if (d.referrals!.some((r) => r.referred_id === p.id && r.referrer_id === ME)) throw new Error('هذا الصديق إنت دعيته');
    d.referrals!.push({ referred_id: ME, referrer_id: p.id, created_at: new Date().toISOString(), qualified_at: null, rewarded_at: null });
    await save();
    return p.full_name;
  },
  async adminSetMatchDiscount(matchId, pct) {
    const d = await db();
    const m = d.matches.find((x) => x.id === matchId);
    if (!m) throw new Error('المباراة مو موجودة');
    if (pct < 0 || pct > 90) throw new Error('الخصم من 0 لـ 90%');
    m.discount_pct = pct;
    await save();
  },

  // ---------- بعد المباراة ----------
  async getMotmVotes(matchId) {
    const m = (await db()).matches.find((x) => x.id === matchId);
    const votes = new Map<string, number>();
    for (const v of m?.mvpVotes ?? []) votes.set(v.player_id, (votes.get(v.player_id) ?? 0) + 1);
    return [...votes.entries()].map(([player_id, n]) => ({ player_id, votes: n })).sort((a, b) => b.votes - a.votes);
  },
  async closeMatch(matchId, input) {
    const d = await db();
    const m = d.matches.find((x) => x.id === matchId);
    if (!m) throw new Error('المباراة مو موجودة');
    if (new Date(m.starts_at) > new Date()) throw new Error('المباراة بعد ما بدت');
    if (m.closed_at) throw new Error('المباراة مسكّرة من قبل');
    const st = d.settings!;
    const venue = toMatch(d, m).venue_name ?? 'المباراة';
    const price = priceAfter(d, m);
    let charged = 0;
    for (const r of m.roster) {
      if (r.status !== 'joined') continue;
      r.attendance = input.attendance[r.player_id] === 'no_show' ? 'no_show' : 'attended';
      if (r.attendance === 'no_show' && price > 0) {
        charged++;
        const payer = r.paid_by ?? r.player_id;
        if (payer === ME) {
          d.wallet.transactions.unshift({ id: `w${Date.now()}${charged}`, kind: 'payment', amount: -price, note: `غياب عن مباراة ${venue}`, created_at: new Date().toISOString() });
          d.wallet.balance -= price;
          notifyMe(d, 'no_show', 'انخصم مبلغ غياب', `${price} د.ع — ${venue}`, m.id);
        }
      }
    }
    let motmReward = 0;
    if (input.motm_player_id) {
      const r = m.roster.find((x) => x.player_id === input.motm_player_id);
      if (!r || r.attendance !== 'attended') throw new Error('رجل المباراة لازم يكون من الحاضرين');
      m.motm_player_id = input.motm_player_id;
      motmReward = st.motm_reward;
      if (input.motm_player_id === ME) {
        if (motmReward > 0) {
          d.wallet.transactions.unshift({ id: `w${Date.now()}m`, kind: 'reward', amount: motmReward, note: `رجل المباراة 🏅 ${venue}`, created_at: new Date().toISOString() });
          d.wallet.balance += motmReward;
        }
        notifyMe(d, 'motm', 'إنت رجل المباراة 🏅', motmReward ? `${motmReward} د.ع انضافت لمحفظتك` : venue, m.id);
      }
    }
    // دعوة الأصدقاء
    for (const rf of d.referrals!) {
      if (!rf.qualified_at && m.roster.some((r) => r.player_id === rf.referred_id && r.attendance === 'attended')) rf.qualified_at = new Date().toISOString();
    }
    const pending = d.referrals!.filter((r) => r.referrer_id === ME && r.qualified_at && !r.rewarded_at).sort((a, b) => a.qualified_at!.localeCompare(b.qualified_at!));
    while (pending.length >= st.referral_needed) {
      for (const r of pending.splice(0, st.referral_needed)) r.rewarded_at = new Date().toISOString();
      if (st.referral_reward > 0) {
        d.wallet.transactions.unshift({ id: `w${Date.now()}r${pending.length}`, kind: 'reward', amount: st.referral_reward, note: 'دعوة أصدقاء 🎁', created_at: new Date().toISOString() });
        d.wallet.balance += st.referral_reward;
      }
      notifyMe(d, 'referral', 'مكافأة دعوة الأصدقاء 🎁', `${st.referral_reward} د.ع انضافت لمحفظتك`);
    }
    m.closed_at = new Date().toISOString();
    await save();
    return { charged, motm_reward: motmReward };
  },

  // ---------- التنبيهات ----------
  async watchMatch(matchId, on) {
    const d = await db();
    d.watching = d.watching!.filter((x) => x !== matchId);
    if (on) d.watching.push(matchId);
    await save();
  },
  async isWatching(matchId) {
    return (await db()).watching!.includes(matchId);
  },
  async getFavDays() {
    return [...(await db()).favDays!];
  },
  async setFavDays(days) {
    const d = await db();
    d.favDays = [...new Set(days)].filter((x) => x >= 0 && x <= 6).sort();
    await save();
  },

  // ---------- محادثة المباراة ----------
  async listMatchMessages(matchId) {
    const d = await db();
    return d.matchMessages!.filter((x) => x.match_id === matchId).sort((a, b) => a.created_at.localeCompare(b.created_at));
  },
  async sendMatchMessage(matchId, body) {
    const d = await db();
    const m = d.matches.find((x) => x.id === matchId);
    if (!m) throw new Error('المباراة مو موجودة');
    if (!m.roster.some((r) => r.player_id === ME && r.status === 'joined') && m.organizer_id !== ME) throw new Error('المحادثة للاعبين المنضمين بس');
    const text = body.trim().slice(0, 1000);
    if (!text) return;
    const me = d.profiles.find((p) => p.id === ME);
    d.matchMessages!.push({ id: `mm${Date.now()}`, match_id: matchId, sender_id: ME, sender_name: me?.full_name ?? 'أنا', body: text, created_at: new Date().toISOString() });
    await save();
  },

  // ---------- الأعطال ----------
  async reportCrash(input) {
    const d = await db();
    const me = d.profiles.find((p) => p.id === ME);
    d.crashes!.unshift({ ...input, id: `cr${Date.now()}`, user_name: me?.full_name ?? null, created_at: new Date().toISOString() });
    d.crashes = d.crashes!.slice(0, 200);
    await save();
  },
  async adminListCrashes() {
    return [...(await db()).crashes!];
  },
  async adminClearCrashes() {
    const d = await db();
    d.crashes = [];
    await save();
  },

  // ---------- الأرباح وأصحاب الملاعب ----------
  async adminListMatches(fromIso, toIso) {
    const d = await db();
    return d.matches.filter((m) => m.starts_at >= fromIso && m.starts_at < toIso).map((m) => toMatch(d, m)).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  },
  async listOwnedVenues() {
    const d = await db();
    // بالوضع التجريبي إنت مدير، فتشوف كل الملاعب
    return d.venues;
  },
  async ownerListMatches(fromIso, toIso) {
    const d = await db();
    const mine = new Set(d.venues.map((v) => v.id));
    return d.matches
      .filter((m) => m.starts_at >= fromIso && m.starts_at < toIso && mine.has(fieldOf(d, m.field_id)?.venue.id ?? ''))
      .map((m) => toMatch(d, m))
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  },
  async listBlocks(venueIds) {
    const d = await db();
    const out: FieldBlock[] = [];
    for (const b of d.blocks!) {
      const loc = fieldOf(d, b.field_id);
      if (!loc || !venueIds.includes(loc.venue.id) || new Date(b.ends_at) < new Date()) continue;
      out.push({ ...b, field_name: loc.field.name, venue_name: loc.venue.name });
    }
    return out.sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  },
  async addBlock(fieldId, startsIso, endsIso, reason) {
    const d = await db();
    if (!fieldOf(d, fieldId)) throw new Error('الساحة مو موجودة');
    if (endsIso <= startsIso) throw new Error('وقت النهاية لازم بعد البداية');
    const clash = d.matches.some((m) => m.field_id === fieldId && m.starts_at < endsIso && m.ends_at > startsIso);
    if (clash) throw new Error('أكو مباراة بهذا الوقت — ما ينحجب');
    d.blocks!.push({ id: `b${Date.now()}`, field_id: fieldId, starts_at: startsIso, ends_at: endsIso, reason: reason?.trim() || null });
    await save();
  },
  async removeBlock(id) {
    const d = await db();
    d.blocks = d.blocks!.filter((b) => b.id !== id);
    await save();
  },
  async adminSetVenueOwner(venueId, publicId) {
    const d = await db();
    const p = d.profiles.find((x) => x.public_id === normalizePublicId(publicId));
    if (!p) throw new Error('ماكو لاعب بهذا الرقم');
    d.venueOwners![venueId] = p.id;
    await save();
    return p.full_name;
  },
};

