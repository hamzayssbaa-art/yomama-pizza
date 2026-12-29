const WORDS = {
  ar: {
    dir: 'rtl', langBtn: 'English', kitchen: 'المطبخ', login: 'دخول الطاقم', email: 'البريد', password: 'كلمة السر',
    go: 'ادخل', queue: 'الطابور', menu: 'القائمة', brand: 'العلامة', stats: 'المبيعات', plan: 'الخطة',
    empty: 'لا طلبات في الطابور.', next: 'انقل إلى', cancel: 'ألغِ الطلب', save: 'احفظ', preview: 'معاينة حية',
    nameEn: 'الاسم بالإنجليزية', nameAr: 'الاسم بالعربية', lang: 'اللغة الافتراضية', colors: 'الألوان',
    mama: 'ماما المحل', currency: 'العملة', sales: 'المبيعات', orders: 'الطلبات', customers: 'الزبائن',
    logout: 'خروج', price: 'السعر', stock: 'متوفر', free: 'مجاني', pro: 'احترافي', upgrade: 'بدّل الخطة (تجريبي)',
    mock: 'الفوترة هنا تجريبية. لا يُخصم مال.', limit: 'طلبات هذا الشهر', staffN: 'حسابات الطاقم',
    guest: 'ضيف', pickup: 'استلام', delivery: 'توصيل', note: 'ملاحظة', loadFail: 'تعذّر التحميل',
    statuses: { new: 'جديد', preparing: 'قيد التحضير', baking: 'في الفرن', ready: 'جاهز', delivered: 'تم التوصيل', cancelled: 'ملغى' },
    flow: ['new', 'preparing', 'baking', 'ready', 'delivered']
  },
  en: {
    dir: 'ltr', langBtn: 'عربي', kitchen: 'Kitchen', login: 'Staff sign in', email: 'Email', password: 'Password',
    go: 'Sign in', queue: 'Queue', menu: 'Menu', brand: 'Brand', stats: 'Sales', plan: 'Plan',
    empty: 'Nothing in the queue.', next: 'Move to', cancel: 'Cancel order', save: 'Save', preview: 'Live preview',
    nameEn: 'English name', nameAr: 'Arabic name', lang: 'Default language', colors: 'Colors',
    mama: 'Shop mama', currency: 'Currency', sales: 'Sales', orders: 'Orders', customers: 'Customers',
    logout: 'Sign out', price: 'Price', stock: 'In stock', free: 'Free', pro: 'Pro', upgrade: 'Switch plan (mock)',
    mock: 'Billing here is mock. No money is taken.', limit: 'Orders this month', staffN: 'Staff accounts',
    guest: 'Guest', pickup: 'Pickup', delivery: 'Delivery', note: 'Note', loadFail: 'Could not load',
    statuses: { new: 'New', preparing: 'Preparing', baking: 'Baking', ready: 'Ready', delivered: 'Delivered', cancelled: 'Cancelled' },
    flow: ['new', 'preparing', 'baking', 'ready', 'delivered']
  }
};

let lang = localStorage.adminLang === 'en' ? 'en' : 'ar';
let tab = 'queue';
let me = null;
let tenant = null;
let overview = null;
let menu = [];
const $ = (id) => document.getElementById(id);
const t = () => WORDS[lang];
const money = (v) => {
  try { return new Intl.NumberFormat(lang === 'ar' ? 'ar' : 'en', { style: 'currency', currency: tenant?.currency || 'USD' }).format(v); }
  catch { return `${v} ${tenant?.currency || ''}`; }
};

function applyChrome() {
  document.documentElement.lang = lang;
  document.documentElement.dir = t().dir;
  $('lng').textContent = t().langBtn;
  $('out').textContent = t().logout;
  $('brand').textContent = tenant ? (lang === 'ar' ? tenant.nameAr : tenant.nameEn) : t().kitchen;
  if (tenant) {
    const r = document.documentElement;
    r.style.setProperty('--main', tenant.colors.main);
    r.style.setProperty('--deep', tenant.colors.deep);
    r.style.setProperty('--pop', tenant.colors.pop);
  }
}

async function api(path, opt = {}) {
  const res = await fetch(path, { credentials: 'include', headers: { 'Content-Type': 'application/json', ...(opt.headers || {}) }, ...opt });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || t().loadFail);
  return data;
}

function loginView(err = '') {
  $('out').hidden = true;
  $('main').innerHTML = `<h2>${t().login}</h2>${err ? `<p class="err">${err}</p>` : ''}
    <form id="f">
      <label for="email">${t().email}</label><input id="email" type="email" dir="ltr" value="owner@yomama.demo" autocomplete="username">
      <label for="password">${t().password}</label><input id="password" type="password" dir="ltr" value="pizza123" autocomplete="current-password">
      <p class="muted">yo-mama: owner@yomama.demo · dar-zitoun: owner@zitoun.demo · pizza123</p>
      <button class="big" type="submit">${t().go}</button>
    </form>`;
  $('f').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const data = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: $('email').value, password: $('password').value }) });
      me = data.user; tenant = data.tenant;
      if (me.role === 'superadmin' && !tenant) { location.href = '/platform'; return; }
      if (!localStorage.adminLang && tenant?.defaultLang) lang = tenant.defaultLang;
      applyChrome();
      await refresh();
    } catch (ex) { loginView(ex.message); }
  };
}

async function refresh() {
  overview = await api('/api/admin/overview');
  tenant = overview.tenant;
  const m = await api('/api/admin/menu');
  menu = m.menu;
  applyChrome();
  $('out').hidden = false;
  draw();
}

function tabs() {
  return `<nav class="tabs">${['queue', 'menu', 'brand', 'stats'].map((k) => `<button data-tab="${k}" ${tab === k ? 'aria-current="page"' : ''}>${t()[k]}</button>`).join('')}</nav>`;
}

function draw() {
  if (tab === 'queue') return drawQueue();
  if (tab === 'menu') return drawMenu();
  if (tab === 'brand') return drawBrand();
  drawStats();
}

function drawQueue() {
  const q = overview.queue || [];
  $('main').innerHTML = `<h2>${t().queue}</h2>${tabs()}${q.length ? q.map(ticket).join('') : `<p>${t().empty}</p>`}`;
}

function ticket(o) {
  const i = t().flow.indexOf(o.status);
  const nxt = i >= 0 && i < t().flow.length - 1 ? t().flow[i + 1] : null;
  const pizza = o.pizza || {};
  const nameOf = (kind, key) => {
    const item = menu.find((i) => i.kind === kind && i.key === key);
    if (!item) return key;
    return lang === 'ar' ? item.nameAr : item.nameEn;
  };
  const recipe = [nameOf('size', pizza.size), nameOf('dough', pizza.dough), nameOf('sauce', pizza.sauce), ...(pizza.tops || []).map((k) => nameOf('topping', k))].filter(Boolean).join(' · ');
  return `<div class="ticket">
    <b>${t().guest}: ${esc(o.guestName)}</b> · #${o.number}<br>
    <span class="st">${t().statuses[o.status]}</span> <span class="muted">${o.how === 'pickup' ? t().pickup : t().delivery} · ${money(o.price)}</span>
    <p class="muted">${esc(recipe)}</p>
    ${o.note ? `<p class="err">${t().note}: ${esc(o.note)}</p>` : ''}
    <div class="row">
      ${nxt ? `<button class="big" data-move="${o.id}" data-st="${nxt}">${t().next} ${t().statuses[nxt]}</button>` : ''}
      ${o.status !== 'delivered' ? `<button data-move="${o.id}" data-st="cancelled">${t().cancel}</button>` : ''}
    </div>
  </div>`;
}

function drawMenu() {
  $('main').innerHTML = `<h2>${t().menu}</h2>${tabs()}
    <table><thead><tr><th>${t().menu}</th><th>${t().price}</th><th>${t().stock}</th></tr></thead>
    <tbody>${menu.map((item, i) => `<tr>
      <td>${esc(lang === 'ar' ? item.nameAr : item.nameEn)}<div class="muted">${item.kind}</div></td>
      <td><input data-price="${i}" inputmode="decimal" dir="ltr" value="${item.price}"></td>
      <td><input data-stock="${i}" type="checkbox" ${item.available ? 'checked' : ''}></td>
    </tr>`).join('')}</tbody></table>
    <p><button class="big" id="saveMenu">${t().save}</button></p>`;
}

function drawBrand() {
  const p = tenant;
  $('main').innerHTML = `<h2>${t().brand}</h2>${tabs()}
    <label>${t().nameEn}</label><input id="nameEn" dir="ltr" value="${esc(p.nameEn)}">
    <label>${t().nameAr}</label><input id="nameAr" dir="rtl" value="${esc(p.nameAr)}">
    <label>${t().lang}</label><select id="defaultLang"><option value="ar" ${p.defaultLang === 'ar' ? 'selected' : ''}>العربية</option><option value="en" ${p.defaultLang === 'en' ? 'selected' : ''}>English</option></select>
    <h3>${t().colors}</h3>
    <div class="sw">
      <input id="colorMain" type="color" value="${p.colors.main}">
      <input id="colorDeep" type="color" value="${p.colors.deep}">
      <input id="colorPop" type="color" value="${p.colors.pop}">
    </div>
    <label>${t().mama}</label>
    <select id="mama">${['dee', 'rosa', 'lupe', 'zohra', 'yuki'].map((m) => `<option ${p.mama === m ? 'selected' : ''}>${m}</option>`).join('')}</select>
    <label>${t().currency}</label><input id="currency" dir="ltr" value="${esc(p.currency)}">
    <p><button class="big" id="saveBrand">${t().save}</button></p>
    <h3>${t().preview}</h3>
    <div class="preview"><iframe id="pv" title="${t().preview}" src="/s/${p.slug}"></iframe></div>`;
  const live = () => {
    const r = document.documentElement;
    r.style.setProperty('--main', $('colorMain').value);
    r.style.setProperty('--deep', $('colorDeep').value);
    r.style.setProperty('--pop', $('colorPop').value);
    $('brand').textContent = lang === 'ar' ? $('nameAr').value : $('nameEn').value;
  };
  ['nameEn', 'nameAr', 'colorMain', 'colorDeep', 'colorPop'].forEach((id) => $(id).addEventListener('input', live));
}

function drawStats() {
  const s = overview.stats;
  const u = overview.usage;
  const plan = overview.plan;
  $('main').innerHTML = `<h2>${t().stats}</h2>${tabs()}
    <div class="fig">
      <div><b>${money(s.sales)}</b>${t().sales}</div>
      <div><b>${s.orders}</b>${t().orders}</div>
      <div><b>${s.customers}</b>${t().customers}</div>
      <div><b>${u.ordersThisMonth}${plan.ordersPerMonth ? ' / ' + plan.ordersPerMonth : ''}</b>${t().limit}</div>
    </div>
    <div class="card">
      <h3>${t().plan}: ${lang === 'ar' ? plan.nameAr : plan.nameEn}</h3>
      <p class="muted">${t().staffN}: ${u.staff} / ${plan.staff}</p>
      <p class="muted">${t().mock}</p>
      <button id="planBtn">${t().upgrade}: ${tenant.plan === 'pro' ? t().free : t().pro}</button>
    </div>`;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

document.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'lng') { lang = lang === 'ar' ? 'en' : 'ar'; localStorage.adminLang = lang; applyChrome(); me ? draw() : loginView(); return; }
  if (b.id === 'out') { await api('/api/auth/logout', { method: 'POST' }); me = null; tenant = null; loginView(); applyChrome(); return; }
  if (b.dataset.tab) { tab = b.dataset.tab; draw(); return; }
  if (b.dataset.move) {
    await api('/api/admin/orders/' + b.dataset.move, { method: 'PATCH', body: JSON.stringify({ status: b.dataset.st }) });
    await refresh();
    return;
  }
  if (b.id === 'saveMenu') {
    const items = menu.map((item, i) => ({
      kind: item.kind, key: item.key, price: Number(document.querySelector(`[data-price="${i}"]`).value),
      available: document.querySelector(`[data-stock="${i}"]`).checked, nameEn: item.nameEn, nameAr: item.nameAr
    }));
    await api('/api/admin/menu', { method: 'PATCH', body: JSON.stringify({ items }) });
    await refresh();
    tab = 'menu'; draw();
    return;
  }
  if (b.id === 'saveBrand') {
    await api('/api/admin/branding', {
      method: 'PATCH',
      body: JSON.stringify({
        nameEn: $('nameEn').value, nameAr: $('nameAr').value, defaultLang: $('defaultLang').value,
        colorMain: $('colorMain').value, colorDeep: $('colorDeep').value, colorPop: $('colorPop').value,
        mama: $('mama').value, currency: $('currency').value
      })
    });
    await refresh();
    tab = 'brand'; draw();
    return;
  }
  if (b.id === 'planBtn') {
    await api('/api/admin/plan', { method: 'POST', body: JSON.stringify({ plan: tenant.plan === 'pro' ? 'free' : 'pro' }) });
    await refresh();
    tab = 'stats'; draw();
  }
});

$('lng').onclick = null;
applyChrome();
api('/api/auth/me').then(async (data) => {
  me = data.user; tenant = data.tenant;
  if (me.role === 'superadmin' && !tenant) { location.href = '/platform'; return; }
  if (!localStorage.adminLang && tenant?.defaultLang) lang = tenant.defaultLang;
  await refresh();
}).catch(() => loginView());

setInterval(() => { if (me && tab === 'queue') refresh().catch(() => {}); }, 8000);
