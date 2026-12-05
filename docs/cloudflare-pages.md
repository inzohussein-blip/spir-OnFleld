# استضافة نسخة الويب على Cloudflare Pages + الدخول بحساب Google

## الحجم: يناسب Cloudflare بسهولة ✅
| | نسختنا | حد Cloudflare Pages (المجاني) |
|---|---|---|
| حجم البناء | تقريباً 8 ميغا | ما محدود بالحجم الكلي |
| عدد الملفات | تقريباً 110 | 20,000 |
| أكبر ملف | تقريباً 1.3 ميغا | 25 ميغا |
| البناءات | — | 500 بالشهر |

مجاني، ويشتغل ويّا المستودع **الخاص**، ويا دومين خاص وشهادة SSL.

---

## 1) ربط المستودع بـ Cloudflare (مرة وحدة)

> **إذا فتحتلك شاشة Workers** («Set up your application»): Build command `npm run build:web`، Deploy command `npx wrangler deploy`، وبـ Advanced settings: Path `apps/mobile` والمتغيرات تحت **Build variables**. ملف `apps/mobile/wrangler.jsonc` يكمّل الباقي. الخطوات تحت لشاشة Pages.

1. ادخل [dash.cloudflare.com](https://dash.cloudflare.com) ← **Workers & Pages ← Create ← Pages ← Connect to Git**.
2. اختار المستودع `spir-OnFleld`، والفرع `claude/nifty-goodall-e5gfnl` (الفرع الرئيسي).
3. **Build settings:**

| الحقل | القيمة |
|---|---|
| Framework preset | `None` |
| Root directory | `apps/mobile` |
| Build command | `npm run build:web` |
| Build output directory | `dist` |

4. **Environment variables** (بنفس الصفحة):

| الاسم | القيمة |
|---|---|
| `NODE_VERSION` | `22` |
| `EXPO_PUBLIC_SUPABASE_URL` | رابط مشروع Supabase |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | مفتاح anon / publishable |

5. **Save and Deploy**. بعد دقيقتين يطلع الرابط، مثلاً `https://spir-onfleld.pages.dev`.
6. **الدومين الخاص** (اختياري): **Custom domains ← Set up a custom domain**، مثلاً `app.ehjezly.com`.

ملاحظات:
- كل دمج على الفرع الرئيسي ينشر تلقائياً.
- **ما نحط `EXPO_BASE_URL`** هنا، لأن الموقع على جذر الدومين. هذا المتغير خاص بـ GitHub Pages.
- البناء يعرف إنه على Cloudflare من المتغير `CF_PAGES` اللي يحطه Cloudflare تلقائياً. فما ينسوّى ملف `404.html`، وكل الروابط الداخلية تفتح التطبيق.
- ملف `public/_headers` يخلي ملفات البناء تنحفظ بالمتصفح سنة كاملة (أسماؤها بيها بصمة)، والصفحة نفسها دائماً جديدة.
- صفحة الخصوصية لـ Google Play تصير: `https://<دومينك>/privacy.html`.

---

## 2) الدخول بحساب Google

التطبيق صار يدخل **بحساب Google بس**، وبعدها اللاعب يكتب **رقم موبايله بدون تحقق**.
- الرقم ينحفظ بجدول خاص (`player_contacts`): يشوفه اللاعب نفسه والموظفين والإدارة، وما يظهر للاعبين الثانيين.
- ماكو رسائل SMS، فماكو كلفة.

### أ) Google Cloud (مرة وحدة)
1. [console.cloud.google.com](https://console.cloud.google.com) ← مشروع جديد (مثلاً `ehjezly`).
2. **APIs & Services ← OAuth consent screen**:
   - النوع External.
   - اسم التطبيق «احجزلي بالملعب».
   - إيميل الدعم.
   - رابط الخصوصية `https://<دومينك>/privacy.html`.
3. **Credentials ← Create credentials ← OAuth client ID**:
   - النوع **Web application**.
   - **Authorized redirect URIs:** `https://<مشروعك>.supabase.co/auth/v1/callback`. إذا Supabase على سيرفرك بـ Coolify، استعمل دومينك مثل `https://api.ehjezly.com/auth/v1/callback`.
4. انسخ **Client ID** و **Client secret**.

### ب) Supabase
1. **Authentication ← Sign In / Providers ← Google**: فعّله، والصق Client ID و Client secret.
   - Supabase الذاتي بـ Coolify يستعمل متغيرات بدل هالشاشة: `GOTRUE_EXTERNAL_GOOGLE_ENABLED=true` و `GOTRUE_EXTERNAL_GOOGLE_CLIENT_ID` و `GOTRUE_EXTERNAL_GOOGLE_SECRET` و `GOTRUE_EXTERNAL_GOOGLE_REDIRECT_URI`.
2. **Authentication ← URL Configuration**:
   - **Site URL:** رابط موقعك، مثلاً `https://app.ehjezly.com`.
   - **Redirect URLs:** ضيف كل هذني:
     - `balmalaab://auth` ← لتطبيق الأندرويد.
     - `https://app.ehjezly.com/**` ← لنسخة الويب على Cloudflare.
     - `https://*.pages.dev/**` ← لروابط المعاينة.
     - `https://inzohussein-blip.github.io/spir-OnFleld/**` ← إذا بقيت نسخة GitHub Pages.
3. **Authentication ← Sign In / Providers ← Phone**: اتركه **مطفي**، لأن ما نحتاج رسائل SMS.
4. شغّل ملف `supabase/migrations/0016_google_login_phone.sql`. أو إذا قاعدة البيانات جديدة، شغّل `supabase/setup.sql` كامل لأن 0016 داخله.

بعدها ابنِ نسخة جديدة من التطبيق، وزر **«الدخول بحساب Google»** يشتغل على الهاتف والويب.
