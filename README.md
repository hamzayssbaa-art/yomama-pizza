# Yo Mama Pizza

A free pizza-making game in one HTML file, in Arabic and English, plus a white-label SaaS so a restaurant can run the same seven-step builder as its own shop.

The original game stays at the repository root for GitHub Pages. The multi-tenant system lives in [`saas/`](saas/).

---

## English

### The game (GitHub Pages)

Seven steps, seven stars: slap it, stretch it, sauce it, stack it, slide it, slice it, serve it.

- Plain HTML, CSS and JavaScript. No libraries, no server, no accounts.
- Saved data stays in the player's browser.
- "Challenge a friend" makes a link with the recipe and the seven step scores. Scores in a link can be edited, so they are for fun only.

This is a free game. No payment is taken and no real pizza is made or delivered.

GitHub Pages keeps serving `index.html` from `main`. Adding `saas/` does not change that static build.

### The SaaS

Any restaurant can get a branded storefront on the same pizza builder. The API keeps tenants apart: menu, orders, customers and the leaderboard are always queried with that shop's id.

**Stack:** Node.js, TypeScript, Express, SQLite (`node:sqlite`). One process, one file database, no native addons. Easy to run on a laptop and later swap SQLite for Postgres if you need it.

**What is included**

- Tenants with branding (names, colors, fonts, default language, mama, currency, slug, optional custom domain)
- Menu: dough, sizes, sauces, toppings, bake, prices, availability
- Guest checkout and a kitchen queue: `new → preparing → baking → ready → delivered`, or `cancelled`
- Staff accounts: `owner`, `staff`, plus a platform `superadmin`
- Admin dashboard, mobile-first, Arabic RTL and English: live brand preview, menu, queue, sales, mock plans
- Payments: mock by default. A Stripe **test-mode** adapter sits behind `PAYMENTS=stripe` and refuses live keys
- Plans: Free (40 orders / month, 2 staff) and Pro (custom domain, higher limits). Billing is mock
- Two seeded shops with different brands and menus: `yo-mama` and `dar-zitoun`

### Run locally

Need Node.js 22 or newer (24 is fine).

```bash
npm install
npm start
```

Then open:

- Landing: http://127.0.0.1:3000
- Yo Mama Pizza: http://127.0.0.1:3000/s/yo-mama
- Dar Zitoun: http://127.0.0.1:3000/s/dar-zitoun
- Kitchen admin: http://127.0.0.1:3000/admin
- Platform: http://127.0.0.1:3000/platform

Demo logins (change them before any real use):

| Role | Email | Password |
| --- | --- | --- |
| Yo Mama owner | `owner@yomama.demo` | `pizza123` |
| Yo Mama staff | `staff@yomama.demo` | `pizza123` |
| Dar Zitoun owner | `owner@zitoun.demo` | `pizza123` |
| Platform admin | `admin@platform.demo` | `admin123` |

```bash
npm test
```

### Environment

Copy `saas/.env.example` if you want. The process reads:

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `HOST` | `0.0.0.0` | Bind address |
| `JWT_SECRET` | `dev-only-change-me` | Session signing key |
| `DATA_DIR` | `./data` | Folder for `saas.db` |
| `PAYMENTS` | `mock` | `mock` or `stripe` |
| `STRIPE_SECRET_KEY` | empty | Must start with `sk_test_` |
| `TENANT_BASE_DOMAIN` | `localhost` | Subdomain shops: `yo-mama.localhost` |

### Add a tenant

1. Sign in at `/platform` as the platform admin.
2. Create a shop with a slug, names, owner email and password.
3. The new shop gets the default menu. The owner signs in at `/admin` to set branding and prices.
4. Customers open `/s/<slug>` or `https://<slug>.your-domain`.

You can also `POST /api/platform/tenants` with a super-admin session.

### Deploy

This repository is **not** deployed by the SaaS work. For a later production host:

1. Set a strong `JWT_SECRET`.
2. Put the SQLite file on a persistent disk, or plan a Postgres port.
3. Terminate HTTPS in front of Node.
4. Point each shop slug or custom domain at the same app.
5. Keep GitHub Pages on the root `index.html` if you still want the free game online.

Left for production: real card payments, email or SMS receipts, password reset, hosted database backups, and a real domain map.

---

## العربية

### اللعبة (GitHub Pages)

سبع خطوات وسبع نجوم: اضربها، مدّها، ادهنها، زيّنها، أدخلها الفرن، قطّعها، قدّمها.

- ملف HTML وCSS وجافاسكربت فقط. بلا مكتبات وبلا خادم وبلا حسابات.
- البيانات تبقى في متصفح اللاعب.
- «تحدَّ صديقًا» يصنع رابطًا فيه الوصفة ونقاط الخطوات السبع. يمكن تعديل النقاط في الرابط، فهي للمتعة فقط.

هذه لعبة مجانية. لا يُدفع أي مال، ولا تُصنع أو تُوصَّل بيتزا حقيقية.

تبقى GitHub Pages تقدّم `index.html` من الفرع `main`. مجلد `saas/` لا يغيّر ذلك البناء الثابت.

### نظام المتاجر

أي مطعم يحصل على واجهة طلب بعلامته، على صانع البيتزا نفسه ذي الخطوات السبع. الواجهة البرمجية تفصل المستأجرين: القائمة والطلبات والزبائن ولوحة المتصدرين تُقرأ دائمًا بمعرّف ذلك المحل.

**التقنية:** Node.js وTypeScript وExpress وSQLite عبر `node:sqlite`. عملية واحدة وملف قاعدة واحد، بلا إضافات أصلية. التشغيل محليًا بسيط، ويمكن لاحقًا الانتقال إلى Postgres عند الحاجة.

**ما يشمله النظام**

- مستأجرون بعلامة: الاسمان، الألوان، الخطوط، اللغة الافتراضية، ماما المحل، العملة، المعرّف، ونطاق خاص اختياري
- القائمة: العجين والأحجام والصلصات والإضافات والخبز والأسعار والتوفر
- طلب الضيف وطابور المطبخ: `جديد ← قيد التحضير ← في الفرن ← جاهز ← تم التوصيل`، أو `ملغى`
- حسابات: `owner` و`staff` ومشرف المنصة `superadmin`
- لوحة إدارة للجوال، بالعربية من اليمين وبالإنجليزية: معاينة حية للعلامة، القائمة، الطابور، المبيعات، والخطط التجريبية
- الدفع وهمي افتراضيًا. محوّل Stripe لوضع التجربة فقط خلف `PAYMENTS=stripe` ويرفض المفاتيح الحقيقية
- خطط: مجاني (40 طلبًا في الشهر، حسابان للطاقم) واحترافي. الفوترة تجريبية
- محلان تجريبيان بعلامتين وقائمتين مختلفتين: `yo-mama` و`dar-zitoun`

### التشغيل محليًا

يلزم Node.js 22 أو أحدث.

```bash
npm install
npm start
```

ثم افتح:

- الصفحة الأولى: http://127.0.0.1:3000
- بيتزا يو ماما: http://127.0.0.1:3000/s/yo-mama
- دار الزيتون: http://127.0.0.1:3000/s/dar-zitoun
- لوحة المطبخ: http://127.0.0.1:3000/admin
- المنصة: http://127.0.0.1:3000/platform

حسابات التجربة (غيّرها قبل أي استعمال حقيقي):

| الدور | البريد | كلمة السر |
| --- | --- | --- |
| مالك يو ماما | `owner@yomama.demo` | `pizza123` |
| طاقم يو ماما | `staff@yomama.demo` | `pizza123` |
| مالك دار الزيتون | `owner@zitoun.demo` | `pizza123` |
| مشرف المنصة | `admin@platform.demo` | `admin123` |

```bash
npm test
```

### متغيرات البيئة

انسخ `saas/.env.example` إن شئت. العملية تقرأ:

| المتغير | الافتراضي | المعنى |
| --- | --- | --- |
| `PORT` | `3000` | منفذ HTTP |
| `HOST` | `0.0.0.0` | عنوان الربط |
| `JWT_SECRET` | `dev-only-change-me` | مفتاح توقيع الجلسة |
| `DATA_DIR` | `./data` | مجلد ملف `saas.db` |
| `PAYMENTS` | `mock` | `mock` أو `stripe` |
| `STRIPE_SECRET_KEY` | فارغ | يجب أن يبدأ بـ `sk_test_` |
| `TENANT_BASE_DOMAIN` | `localhost` | محلات النطاق الفرعي مثل `yo-mama.localhost` |

### إضافة مستأجر

1. ادخل إلى `/platform` بحساب مشرف المنصة.
2. أنشئ محلًا بمعرّف واسمين وبريد المالك وكلمة سره.
3. يحصل المحل على القائمة الافتراضية. يدخل المالك إلى `/admin` ليضبط العلامة والأسعار.
4. يفتح الزبائن `/s/<slug>` أو `https://<slug>.your-domain`.

يمكن أيضًا `POST /api/platform/tenants` بجلسة مشرف المنصة.

### النشر

عمل نظام المتاجر هذا **لا ينشر** شيئًا. لاستضافة لاحقة:

1. ضع `JWT_SECRET` قويًا.
2. احفظ ملف SQLite على قرص دائم، أو خطط للنقل إلى Postgres.
3. أنهِ HTTPS أمام Node.
4. وجّه معرّف كل محل أو نطاقه الخاص إلى التطبيق نفسه.
5. أبقِ GitHub Pages على `index.html` في الجذر إن أردت بقاء اللعبة المجانية على الإنترنت.

ما يبقى للإنتاج: دفع بطاقات حقيقي، إيصالات بالبريد أو الرسائل، استعادة كلمة السر، نسخ احتياطي لقاعدة مستضافة، وخريطة نطاقات حقيقية.
