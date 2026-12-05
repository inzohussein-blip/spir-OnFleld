# تشغيل قاعدة بيانات «احجزلي بالملعب» على VPS عن طريق Coolify

الفكرة: نشغّل **Supabase نفسه** على سيرفرك عن طريق Coolify.
بهالطريقة كود التطبيق ما يتغير أبداً: نبدّل بس الرابط والمفتاح.

---

## المتطلبات

| الشي | الحد الأدنى | الأفضل |
|---|---|---|
| الذاكرة (RAM) | 4 غيغا | 8 غيغا |
| المعالج | 2 نواة | 4 أنوية |
| القرص | 40 غيغا | 80 غيغا SSD |
| دومين | لازم (مثلاً `api.ehjezly.com`) | |

Supabase يتكوّن من حوالي 10 حاويات: قاعدة البيانات، الدخول، الـ API، الصور، التحديث المباشر، الدوال، واللوحة.
بأقل من 4 غيغا رام يكون بطيء أو يوقف.

---

## الخطوات

### 1) الدومين
بلوحة الدومين، سوّ سجل **A** يأشّر على IP السيرفر، مثلاً `api.ehjezly.com`.

### 2) تنصيب Supabase من Coolify
1. بلوحة Coolify: **Projects ← New ← + New Resource ← Services**، ودوّر على **Supabase**.
2. بإعدادات الخدمة حط الدومين بمكان **Supabase Kong** (هذا رابط الـ API)، مثلاً `https://api.ehjezly.com`.
3. اضغط **Deploy** وانتظر لحد ما كل الحاويات تصير **Running (healthy)**.
4. من تبويب **Environment Variables** للخدمة انسخ:
   - `SERVICE_SUPABASEANON_KEY` ← هذا **anon key** للتطبيق.
   - `SERVICE_PASSWORD_ADMIN` و `SERVICE_USER_ADMIN` ← حتى تدخل لوحة Supabase (Studio).
   - ⚠️ `SERVICE_SUPABASESERVICE_KEY` مفتاح **سري**، لا تحطه بالتطبيق أبداً.

### 3) الجداول
1. افتح لوحة Supabase (Studio) من رابط الخدمة، وروح **SQL Editor**.
2. الصق محتوى [`supabase/setup.sql`](../supabase/setup.sql) كامل واضغط **Run**.
3. إذا طلعت رسالة عن `pg_cron`: صورة Supabase بـ Coolify بيها pg_cron. فعّله بـ `create extension pg_cron;` وأعد تشغيل الملف.

### 4) تسجيل الدخول (Google)
بالنسخة الذاتية الإعدادات تنحط بـ **Environment Variables** للخدمة بـ Coolify، مو من اللوحة:
- `GOTRUE_EXTERNAL_GOOGLE_ENABLED=true`
- `GOTRUE_EXTERNAL_GOOGLE_CLIENT_ID` و `GOTRUE_EXTERNAL_GOOGLE_SECRET` ← من Google Cloud.
- `GOTRUE_EXTERNAL_GOOGLE_REDIRECT_URI=https://api.ehjezly.com/auth/v1/callback`
- `ADDITIONAL_REDIRECT_URLS=balmalaab://auth,https://app.ehjezly.com/**`
- `API_EXTERNAL_URL` بنفس دومين الـ API، و `SITE_URL` رابط الموقع.

تفاصيل Google Cloud موجودة بـ [`cloudflare-pages.md`](cloudflare-pages.md). بعدها **Redeploy** للخدمة.

### 5) الربط بالتطبيق
بمستودع GitHub: **Settings ← Secrets and variables ← Actions**:

| الاسم | القيمة |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | `https://api.ehjezly.com` (دومينك) |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | قيمة `SERVICE_SUPABASEANON_KEY` |

ابنِ نسخة جديدة، وسجّل دخول، وشغّل [`supabase/seed_template.sql`](../supabase/seed_template.sql) حتى تصير مدير وتضيف أول ملعب.

---

## مسؤوليات السيرفر (مهمة)

- **نسخ احتياطي يومي:** Coolify ← خدمة Supabase ← **Backups**. فعّل نسخ قاعدة البيانات اليومي، ويفضّل لمكان خارجي مثل S3 أو Cloudflare R2.
- **التحديثات:** حدّث Coolify وخدمة Supabase كل فترة، لأن بيها تصليحات أمنية.
- **المراقبة:** إذا السيرفر وقف، التطبيق يوقف. Coolify يكدر يبلّغك (Notifications ← Telegram أو Email).
- **الجدار الناري:** خلي بس المنافذ 22 و 80 و 443 مفتوحة. لا تفتح منفذ قاعدة البيانات 5432 للعالم.
