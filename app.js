/* سوق باب اليمن — منطق التطبيق 1.3-draft2
   بنّي مهيمن + أخضر في تدرّج واحد، خط Noto Kufi وحده، وحركة حقيقية.
   البيانات من الخادم الحي (شرائح، كتالوج، جملة، سياسات، مساعد) مع تخزين مؤقت
   يعمل دون إنترنت، وشاشات إتمام الطلب مع الدفع نقدًا أو بتحويل إلى محفظة. */
(function () {
  'use strict';

  var VERSION = '1.3-draft11';
  var WHATSAPP_NUMBER = '967773201030';   /* 773201030 مع مقدمة اليمن */
  var WHATSAPP_DISPLAY = '773201030';
  var DEFAULT_SERVER = 'https://souq-bab-al-yemen.onrender.com';

  /* أرقام المحافظ: تأتي من ردّ /api/orders (payment.wallets) وتُخزَّن على الجهاز.
     هذه القيم المبدئية هي نفس أرقام المحافظ المضبوطة في إعدادات المتجر،
     وتُستبدل تلقائيًا بأول ردّ من الخادم يحمل أرقامًا محدّثة. */
  var WALLET_SEED = [
    { id: 'jaib', name: 'محفظة جيب', number: '773201030', display: '773201030' },
    { id: 'onecash', name: 'ون كاش', number: '773201030', display: '773201030' }
  ];

  /* --------------------------- نصوص الهوية (from the approved deck) --------------------------- */
  var WELCOME = {
    title: 'أهلاً بك في باب اليمن',
    heart: '❤️',
    lines: [
      'سوق اليمنيين من زمان.. أصبح الآن بين يديك!',
      'تسوّق، اكتشف، وقارن بين المنتجات والعروض، واعثر على كل ما تحتاجه في مكان واحد.'
    ],
    tag: 'باب اليمن.. سوق يجمعنا.'
  };

  /* بنرات الخطة التسويقية — تُستخدم فقط إن لم تصل شرائح من الخادم ولا توجد نسخة مخزّنة */
  var FALLBACK_SLIDES = {
    top: [
      { id: 'f1', text: 'باب اليمن.. سوق اليمنيين من زمان', subtitle: 'أصالة السوق اليمني.. في عالم التسوق الإلكتروني.', link: null },
      { id: 'f2', text: 'كل ما تبحث عنه.. تجده هنا!', subtitle: 'اكتشف منتجات متنوعة من متاجر مختلفة.', link: null },
      { id: 'f3', text: 'سوقك أصبح أقرب إليك', subtitle: 'تصفح المنتجات واختر ما يناسبك.', link: null }
    ],
    middle: [
      { id: 'f4', text: 'لا تفوّت عروض السوق!', subtitle: 'اكتشف المنتجات والعروض المميزة.', link: null },
      { id: 'f5', text: 'افتح متجرك في باب اليمن', subtitle: 'واجعل منتجاتك أقرب إلى آلاف المتسوقين.', link: { type: 'page', value: 'merchants' } }
    ]
  };

  var T = {
    newArrivals: 'وصل حديثاً إلى السوق',
    bestSellers: 'الأكثر طلباً بين المتسوقين',
    deals: 'لقطة السوق',
    featured: 'اختيارات باب اليمن',
    stores: 'تجوّل بين متاجرنا',
    suggested: 'اخترنا لك',
    searchPh: 'ما الذي تبحث عنه اليوم؟',
    shopping: 'كل احتياجاتك في سوق واحد'
  };

  var ABOUT_TEXT = [
    'من عبق الأسواق اليمنية القديمة، استلهمنا اسم باب اليمن لنقدم تجربة تسوق إلكترونية تجمع بين أصالة الماضي وروح المستقبل.',
    'باب اليمن منصة إلكترونية تجمع المتاجر والمنتجات في مكان واحد، وتمنح المتسوقين فرصة اكتشاف خيارات متنوعة والوصول إلى احتياجاتهم بسهولة.',
    'نؤمن بأن التجارة تجمع الناس، وأن الأسواق تتطور مع الزمن، لكن روح السوق اليمني الأصيل تبقى حاضرة.'
  ];

  var MERCHANTS_TEXT = [
    'اعرض منتجاتك، افتح متجرك الإلكتروني، ووسّع دائرة وصولك إلى العملاء من خلال سوق يجمع البائعين والمشترين في مكان واحد.'
  ];

  /* ------------------------------ التخزين ------------------------------ */
  var bridge = (window.AndroidStore && typeof window.AndroidStore.getItem === 'function') ? window.AndroidStore : null;
  var Store = {
    get: function (k) {
      try {
        if (bridge) { var v = bridge.getItem(k); return (v === undefined || v === null || v === '') ? null : v; }
        return window.localStorage.getItem(k);
      } catch (e) { return null; }
    },
    set: function (k, v) { try { if (bridge) bridge.setItem(k, String(v)); else window.localStorage.setItem(k, String(v)); } catch (e) {} },
    remove: function (k) { try { if (bridge) bridge.removeItem(k); else window.localStorage.removeItem(k); } catch (e) {} }
  };
  var K = {
    catalog: 'sby.catalog.v2', cart: 'sby.cart.v2', orders: 'sby.orders.v2', server: 'sby.server.v1',
    wallet: 'sby.wallets.v1', welcome: 'sby.welcome.v1', gov: 'sby.gov.v1', notices: 'sby.notices.v1',
    favs: 'sby.favs.v1',
    annSeen: 'sby.annseen.v1',      /* الإعلانات وطلباتك كما رآها المستخدم آخر مرة */
    ordProbe: 'sby.ordprobe.v1'     /* وقت آخر فحص لحالات الطلبات (لئلا نتجاوز حدّ الخادم) */
  };

  /* ------------------------ عنوان الخادم ------------------------ */
  var serverInfo = null;

  function serverUrl() { return String(Store.get(K.server) || '').trim().replace(/\/+$/, ''); }
  /* مسارات الخادم تأتي نسبية مثل /gallery/honey-1.jpg — نحوّلها إلى عنوان كامل،
     وإلا فشلت الصور داخل file:// في WebView. */
  function absUrl(u) {
    var s = String(u === undefined || u === null ? '' : u).trim();
    if (!s) return '';
    if (/^(https?:|data:|file:)/i.test(s)) return s;
    if (s.charAt(0) === '/') return (serverUrl() || DEFAULT_SERVER) + s;
    return s;
  }
  function setServerUrl(v) {
    var s = String(v || '').trim().replace(/\/+$/, '');
    if (s && !/^https?:\/\//i.test(s)) s = 'https://' + s;
    if (s) Store.set(K.server, s); else Store.remove(K.server);
    if (window.SBYApi) SBYApi.configure({ baseUrl: s });
    serverInfo = null;
    return s;
  }
  if (window.SBYApi) SBYApi.configure({ baseUrl: serverUrl() || DEFAULT_SERVER });
  function hasServer() { return !!(window.SBYApi && SBYApi.isConfigured()); }

  /* ------------------------------ أدوات ------------------------------ */
  function esc(s) {
    return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) {
    var s = String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return '\u2066' + s + '\u2069 ر.ي';
  }
  /* أرقام عربية-هندية (٢٢٬٠٠٠) — تُستخدم في شريط السلّة السفلي فقط،
     أما بقية الأسعار فتبقى بصيغة money() المعتمدة كما هي. */
  var AR_D = '٠١٢٣٤٥٦٧٨٩';
  function arDigits(v) {
    var s = String(v === undefined || v === null ? '' : v), out = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      out += (c >= '0' && c <= '9') ? AR_D.charAt(Number(c)) : c;
    }
    return out;
  }
  function arNum(n) {
    var s = String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u066C');
    return arDigits(s);
  }
  function arMoney(n) { return '\u2066' + arNum(n) + '\u2069 ر.ي'; }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  function fmtDate(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso || '');
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear() + ' — ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function uid(p) { return p + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3); }
  function reduced() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }

  /* ---------------------- الشعار وصور المنتجات ---------------------- */
  function logoMark(cls) {
    return '<img class="' + (cls || 'mark') + '" src="img/logo.png" alt="سوق باب اليمن">';
  }

  var PH_CATS = { honey: 1, grocery: 1, perfume: 1, women: 1, men: 1, electronics: 1, home: 1, sweets: 1, kids: 1 };

  /* صورة المنتج: صورة الخادم إن وُجدت، وإلا صورة القسم المحزومة داخل التطبيق */
  function productImage(p) {
    var img = p && p.image ? String(p.image).trim() : '';
    if (img) return absUrl(img);
    if (p && p.images && p.images.length) return absUrl(p.images[0]);
    var cid = p && p.catId ? String(p.catId) : '';
    return 'img/ph/' + (PH_CATS[cid] ? cid : 'generic') + '.svg';
  }

  /* كل صور المنتج: الغلاف أولًا ثم بقية images[] بلا تكرار (وإن لم توجد، صورة القسم) */
  function imagesOf(p) {
    var out = [], seen = {};
    function push(u) {
      var a = absUrl(u);
      if (a && !seen[a]) { seen[a] = 1; out.push(a); }
    }
    if (p) {
      if (p.image) push(p.image);
      if (p.images && p.images.length) p.images.forEach(push);
    }
    if (!out.length) out.push(productImage(p));
    return out;
  }

  /* سطر الوصف المختصر: tagline من الخادم إن وُجد، وإلا أول جملة من الوصف */
  function taglineOf(p) {
    if (!p) return '';
    var t = p.tagline ? String(p.tagline).trim() : '';
    if (!t && p.intro) t = String(p.intro).trim();
    if (!t && p.desc) t = String(p.desc).trim().split(/[.،\n]/)[0];
    if (t.length > 90) t = t.slice(0, 88).replace(/\s+\S*$/, '') + '…';
    return t;
  }
  function imageStyle(p) { return ''; }

  /* ------------------------------ الحالة ------------------------------ */
  var SEED = window.SEED_CATALOG || { categories: [], products: [] };
  function loadJSON(k, fb) { var raw = Store.get(k); if (!raw) return fb; try { return JSON.parse(raw); } catch (e) { return fb; } }
  function loadCatalog() {
    var c = loadJSON(K.catalog, null);
    if (c && c.catalog && c.catalog.categories && c.catalog.products) return c.catalog;
    if (c && c.categories && c.products) return c;
    var s = clone(SEED); Store.set(K.catalog, JSON.stringify(s)); return s;
  }
  function saveCatalog() { Store.set(K.catalog, JSON.stringify(catalog)); }

  var catalog = loadCatalog();
  var cart = loadJSON(K.cart, {});
  if (!cart || typeof cart !== 'object') cart = {};
  var orders = loadJSON(K.orders, []);
  if (!Array.isArray(orders)) orders = [];

  var slides = (SBYApi.cachedSlides && SBYApi.cachedSlides()) || null;
  var wholesale = (SBYApi.cachedWholesale && SBYApi.cachedWholesale()) || { note: '', products: [] };
  var store = (SBYApi.cachedPolicies && SBYApi.cachedPolicies()) || null;
  var fees = (SBYApi.cachedFees && SBYApi.cachedFees()) || [];

  /* ---------------------- المتاجر (١.٣-draft7) ----------------------
     قائمة المتاجر النشطة من /api/merchants تُخزَّن على الجهاز كبقية البيانات.
     المنتج قد يحمل merchantId وحده أو كائن merchant مختصرًا. */
  var merchants = (SBYApi.cachedMerchants && SBYApi.cachedMerchants()) || [];
  if (!Array.isArray(merchants)) merchants = [];
  var merchantsAt = 0;
  var shopCache = {};
  var shopReq = null;

  var sortMode = 'default', detailQty = 1, lastPid = null, editId = null, adminQ = '', modalOk = null, taps = 0;
  var payMethod = 'cash_on_delivery';
  var subPick = '';
  var guideState = null;
  function saveCart() { Store.set(K.cart, JSON.stringify(cart)); }
  function saveOrders() { Store.set(K.orders, JSON.stringify(orders)); }

  function products() { return catalog.products || []; }
  function categories() { return catalog.categories || []; }
  function findProduct(id) { var l = products(); for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function findCategory(id) { var l = categories(); for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function findMerchant(id) {
    if (id === undefined || id === null || id === '') return null;
    for (var i = 0; i < merchants.length; i++) if (String(merchants[i].id) === String(id)) return merchants[i];
    return null;
  }
  /** متجر المنتج: كائن merchant المرفق أولًا، ثم البحث في القائمة. */
  function merchantOf(p) {
    if (!p) return null;
    if (p.merchant && (p.merchant.name || p.merchant.id)) return p.merchant;
    return p.merchantId ? findMerchant(p.merchantId) : null;
  }
  function merchantIdOf(m) { return m && m.id !== undefined && m.id !== null ? String(m.id) : ''; }
  function shopHref(m) { return '#/shop/' + encodeURIComponent(merchantIdOf(m)); }
  function isVerified(m) {
    if (!m) return false;
    var v = m.verified;
    return v === true || v === 1 || v === '1' || v === 'true';
  }
  /** شارة «موثّق» — تُرسم فقط للتاجر الموثّق. */
  function verifiedMark(m) {
    return isVerified(m) ? '<span class="vbadge">' + ICON.check + '<span>موثّق</span></span>' : '';
  }
  /** شعار المتجر: صورة إن وُجدت، وإلا أول حرف من الاسم في مربّع أنيق. */
  function shopLogo(m, cls) {
    var src = m && (m.logo || m.logoUrl || m.image || m.avatar || '');
    if (src) return '<img class="' + (cls || 'logo') + '" data-img src="' + esc(absUrl(src)) + '" alt="' + esc((m && m.name) || 'شعار المتجر') + '">';
    var initial = String((m && m.name) || 'م').trim().charAt(0) || 'م';
    return '<span class="' + (cls || 'logo') + ' ph">' + esc(initial) + '</span>';
  }
  /** يمنيّ ⇐ صيغة دولية للواتساب (9677xxxxxxxx). */
  function waNumber(phone) {
    var d = String(phone === undefined || phone === null ? '' : phone).replace(/[^0-9]/g, '');
    if (!d) return '';
    if (d.indexOf('00') === 0) d = d.slice(2);
    if (d.indexOf('967') === 0) return d;
    if (d.charAt(0) === '0') return '967' + d.slice(1);
    if (d.length === 9 && d.charAt(0) === '7') return '967' + d;
    return d;
  }
  function waChat(phone, text) {
    var n = waNumber(phone);
    return 'https://wa.me/' + (n || WHATSAPP_NUMBER) + (text ? '?text=' + encodeURIComponent(text) : '');
  }
  function catName(id) { var c = findCategory(id); return c ? c.name : 'غير مصنّف'; }
  function findOrder(no) { for (var i = 0; i < orders.length; i++) if (orders[i].no === no) return orders[i]; return null; }

  function wallets() {
    var c = loadJSON(K.wallet, null);
    if (c && Array.isArray(c.list) && c.list.length) return c.list;
    return WALLET_SEED;
  }

  /* ------------------------------ السلّة ------------------------------ */
  function wholesaleOf(p) {
    if (!p) return null;
    var wp = num(p.wholesalePrice), mq = num(p.wholesaleMinQty);
    if (wp > 0 && mq > 1) return { price: wp, min: mq, saving: Math.max(0, num(p.price) - wp) };
    return null;
  }
  function unitPrice(p, qty) {
    var w = wholesaleOf(p);
    return (w && qty >= w.min) ? w.price : num(p.price);
  }
  function cartLines() {
    var out = [];
    Object.keys(cart).forEach(function (id) {
      var q = num(cart[id]); if (q <= 0) return;
      var p = findProduct(id);
      if (p) out.push({ product: p, qty: q, unit: unitPrice(p, q), wholesale: !!wholesaleOf(p) && q >= wholesaleOf(p).min });
    });
    return out;
  }
  function cartCount() { var n = 0; Object.keys(cart).forEach(function (id) { n += num(cart[id]); }); return n; }
  function cartTotal() { var t = 0; cartLines().forEach(function (l) { t += l.unit * l.qty; }); return t; }

  function addToCart(id, qty) {
    if (!findProduct(id)) return;
    cart[id] = num(cart[id]) + num(qty || 1);
    saveCart(); render(); popCartBadge(); showToast('أُضيف إلى السلّة ✓');
  }
  function setQty(id, q) { if (q <= 0) delete cart[id]; else cart[id] = q; saveCart(); render(); }
  function removeFromCart(id) { delete cart[id]; saveCart(); render(); showToast('حُذف من السلّة'); }

  /* --------------------------- التنبيهات --------------------------- */
  var toastTimer = null;
  function showToast(msg) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg; t.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 1900);
  }
  function showModal(title, text, okLabel, onOk, opts) {
    opts = opts || {};
    var m = document.getElementById('modal');
    modalOk = onOk || null;
    m.innerHTML = '<div class="sheet fade"><h3>' + esc(title) + '</h3><p>' + text + '</p>' +
      '<div class="row"><button class="btn ghost" data-action="modal-cancel">إلغاء</button>' +
      '<button class="btn' + (opts.danger ? ' danger' : '') + '" data-action="modal-ok">' + esc(okLabel || 'تأكيد') + '</button></div></div>';
    m.hidden = false;
  }
  function closeModal() { var m = document.getElementById('modal'); m.hidden = true; m.innerHTML = ''; modalOk = null; }

  /* شارة السلّة: نبضة عند الإضافة */
  function popCartBadge() {
    var els = document.querySelectorAll('.tabbar .badge, .appbar .badge');
    for (var i = 0; i < els.length; i++) {
      els[i].classList.remove('pop');
      void els[i].offsetWidth;
      els[i].classList.add('pop');
    }
  }

  /* ---------------------------- الأيقونات ---------------------------- */
  var ICON = {
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>',
    off: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 2l20 20"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M5 12.9a10 10 0 0 1 4.2-2.5"/><path d="M15 10.4a10 10 0 0 1 4 2.5"/><circle cx="12" cy="20" r="1"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/></svg>',
    cart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.5a2 2 0 0 0 2-1.55L21 8H6"/><circle cx="9.5" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/></svg>',
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 10.5 12 3.5l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/></svg>',
    grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="4" y="4" width="7" height="7" rx="1.6"/><rect x="13" y="4" width="7" height="7" rx="1.6"/><rect x="4" y="13" width="7" height="7" rx="1.6"/><rect x="13" y="13" width="7" height="7" rx="1.6"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1.2" fill="currentColor" stroke="none"/><circle cx="4" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="4" cy="18" r="1.2" fill="currentColor" stroke="none"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="8.5" r="3.6"/><path d="M4.8 20c.9-3.6 3.7-5.4 7.2-5.4s6.3 1.8 7.2 5.4"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
    chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4l9.5-9.5a2.1 2.1 0 0 0-3-3L5 17v3z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V5h6v2M6.5 7l.8 12h9.4l.8-12"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 3 10.5 13.5"/><path d="M21 3l-6.8 18-3.7-7.5L3 9.8 21 3z"/></svg>',
    heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20.6 4.8 13.4a4.7 4.7 0 0 1 6.6-6.6l.6.6.6-.6a4.7 4.7 0 1 1 6.6 6.6z"/></svg>',
    heartOn: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20.9 4.5 13.4a4.9 4.9 0 0 1 6.9-6.9l.6.6.6-.6a4.9 4.9 0 1 1 6.9 6.9z"/></svg>',
    star: '<svg viewBox="0 0 24 24"><path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5 6.1 20.6l1.2-6.5L2.5 9.5l6.6-.9z"/></svg>',
    wa: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5.1-1.3A10 10 0 1 0 12 2zm0 2a8 8 0 1 1-4.1 14.9l-.4-.2-2.6.7.7-2.5-.2-.4A8 8 0 0 1 12 4zm-2.7 4.3c-.2 0-.5 0-.7.3-.3.3-.9.9-.9 2.1s.9 2.4 1 2.6c.1.2 1.8 2.9 4.4 3.9 2.1.8 2.6.7 3.1.6.5-.1 1.6-.7 1.8-1.3.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.6-.4l-1.6-.8c-.2-.1-.4-.1-.6.1l-.7.9c-.1.2-.3.2-.5.1-.2-.1-1-.4-1.9-1.2-.7-.6-1.2-1.4-1.3-1.6-.1-.2 0-.3.1-.4l.4-.5c.1-.2.1-.3.2-.5 0-.2 0-.3-.1-.5l-.7-1.7c-.2-.4-.4-.4-.6-.4z"/></svg>',
    share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.3 13.3l7.4 4.3M15.7 6.4 8.3 10.7"/></svg>'
  };

  /* ------------------------------ المفضلة (١.٣-draft6) ------------------------------
     القلب على كل بطاقة منتج وعلى صفحة المنتج. القائمة محفوظة على الجهاز
     (Store ⇒ localStorage في المتصفح، AndroidStore داخل الـWebView) فتبقى بعد
     إغلاق التطبيق وتعمل دون إنترنت. الأحدث أولًا. */
  var favs = loadJSON(K.favs, []);
  if (!Array.isArray(favs)) favs = [];
  function isFav(id) { return favs.indexOf(String(id)) >= 0; }
  function saveFavs() { Store.set(K.favs, JSON.stringify(favs)); }
  function toggleFav(id) {
    var key = String(id), i = favs.indexOf(key);
    if (i >= 0) { favs.splice(i, 1); saveFavs(); return false; }
    favs.unshift(key);
    saveFavs();
    return true;
  }
  function favProducts() {
    var out = [];
    for (var i = 0; i < favs.length; i++) {
      var p = findProduct(favs[i]);
      if (p) out.push(p);
    }
    return out;
  }
  function favBtn(p, cls) {
    var on = isFav(p.id);
    return '<button class="' + cls + (on ? ' on' : '') + '" data-action="fav" data-pid="' + esc(p.id) + '"' +
      ' aria-pressed="' + (on ? 'true' : 'false') + '"' +
      ' aria-label="' + (on ? 'أزل من المفضلة' : 'أضف إلى المفضلة') + '">' +
      (on ? ICON.heartOn : ICON.heart) + '</button>';
  }
  /* تحديث القلوب في المكان (بلا إعادة رسم) — تُستخدم في صفحة المنتج */
  function paintFav(id, on) {
    var ns = document.querySelectorAll('[data-action="fav"][data-pid="' + String(id).replace(/"/g, '') + '"]');
    for (var i = 0; i < ns.length; i++) {
      if (on) ns[i].classList.add('on'); else ns[i].classList.remove('on');
      ns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      ns[i].setAttribute('aria-label', on ? 'أزل من المفضلة' : 'أضف إلى المفضلة');
      ns[i].innerHTML = on ? ICON.heartOn : ICON.heart;
    }
  }
  /* ارتفاع الرأس الفعلي ⇒ متغيّر CSS تُثبَّت عليه شرائح التصفية */
  function syncAbVar() {
    var ab = document.getElementById('appbar');
    if (!ab) return;
    var hgt = ab.offsetHeight || 0;
    if (hgt) document.documentElement.style.setProperty('--ab-h', hgt + 'px');
  }
  window.addEventListener('resize', function () { syncAbVar(); });
  window.addEventListener('orientationchange', function () { setTimeout(syncAbVar, 120); });

  function stars(rating, reviews) {
    var r = num(rating), n = num(reviews);
    if (!r && !n) return '';                 /* لا أرقام وهمية */
    return '<span class="stars">' + ICON.star + '<b>' + (r ? r.toFixed(1) : '—') + '</b>' +
      (n ? '<span>· ' + n + '</span>' : '') + '</span>';
  }

  /* ----------------------------- التوجيه ----------------------------- */
  function parseHash() {
    var h = String(location.hash || '').replace(/^#\/?/, '');
    var parts = h.split('/');
    var r = { name: parts[0] || 'home', parts: parts, q: '' };
    if (!parts[0]) r.name = 'home';
    if (r.name === 'cat' || r.name === 'p' || r.name === 'shop') r.id = decodeURIComponent(parts[1] || '');
    if (r.name === 'search') r.q = decodeURIComponent(parts.slice(1).join('/') || '');
    if (r.name === 'confirm' || r.name === 'order') r.no = decodeURIComponent(parts[1] || '');
    if (r.name === 'admin') { r.tab = parts[1] || 'products'; r.item = parts[2] ? decodeURIComponent(parts[2]) : ''; }
    return r;
  }
  function go(hash) { location.hash = hash; }

  /* ----------------------------- المكوّنات ----------------------------- */
  function discountOf(p) {
    if (!p.oldPrice || num(p.oldPrice) <= num(p.price)) return 0;
    return Math.round((num(p.oldPrice) - num(p.price)) / num(p.oldPrice) * 100);
  }
  function isNew(p) { return num(p.reviews) < 13; }
  function badgeOf(p) {
    var d = discountOf(p);
    if (d) return '<span class="tag">-' + d + '%</span>';
    if (isNew(p)) return '<span class="tag new">جديد</span>';
    return '';
  }

  /* بطاقة الشبكة (١.٣-draft5): ثلاث في الصف ⇒ ١١٧dp للخلية.
     الاسم سطران، التقييم، السعر (والقديم مشطوبًا)، وزر «أضف» بارتفاع ٤٤.
     السطر التسويقي أُزيل من الخلية ويظهر في صفحة المنتج فقط. */
  /** صفّ المتجر في صفحة المنتج: يظهر فقط للمنتج المرتبط بمتجر. */
  function merchantRow(p) {
    var m = merchantOf(p);
    if (!m) return '';
    var id = merchantIdOf(m);
    var inner = shopLogo(m, 'logo sm') +
      '<span class="tx"><span class="nm">' + esc(m.name || 'متجر') + '</span>' + verifiedMark(m) +
      (m.city ? '<span class="city">' + esc(m.city) + '</span>' : '') + '</span>';
    if (!id) return '<div class="pmerchant">' + inner + '</div>';
    return '<a class="pmerchant" href="' + shopHref(m) + '">' + inner +
      '<span class="go">زيارة المتجر' + ICON.chev + '</span></a>';
  }
  /** وسم صغير في بطاقة الشبكة: يظهر فقط للمنتج المرتبط بمتجر. */
  function shopLabel(p) {
    var m = merchantOf(p);
    if (!m) return '';
    return isVerified(m)
      ? '<span class="shoplabel">' + ICON.check + '<span>متجر موثّق</span></span>'
      : '<span class="shoplabel plain">' + '<span>متجر</span></span>';
  }
  function productCard(p, i) {
    var d = discountOf(p);
    return '<a class="pcard anim" style="--i:' + Math.min(8, i || 0) + '" href="#/p/' + encodeURIComponent(p.id) + '" data-action="open-product" data-pid="' + esc(p.id) + '">' +
      '<div class="thumb loading"><img data-img src="' + esc(productImage(p)) + '" alt="' + esc(p.name) + '" loading="lazy">' + badgeOf(p) + favBtn(p, 'fav') + '</div>' +
      '<div class="body"><div class="nm">' + esc(p.name) + '</div>' +
      /* وسم المتجر: سطر صغير واحد، ويغيب تمامًا إن لم يكن المنتج مرتبطًا بمتجر */
      shopLabel(p) +
      stars(p.rating, p.reviews) +
      '<div class="price-row"><div class="pr"><b>' + money(p.price) + '</b>' + (d ? '<s>' + money(p.oldPrice) + '</s>' : '') + '</div>' +
      '<button class="add" data-action="add-cart" data-pid="' + esc(p.id) + '" aria-label="أضف إلى السلة">' +
      ICON.plus + '<span>أضف</span></button></div>' +
      '</div></a>';
  }

  /* ---------------- عناصر الرئيسية (الماكيت المعتمد أ) ---------------- */
  var homeFilter = 'all';
  var homeLimit = 24, catLimit = 24;
  var HOME_FIRST = 9;                       /* ٩ منتجات = ٣ صفوف كاملة في شبكة الـ٣ */

  function filterChips() {
    var chips = [['all', 'الكل'], ['best', 'الأكثر طلبًا'], ['deals', 'عروض'], ['new', 'وصل حديثًا'], ['cheap', 'حتى ١٠ آلاف']];
    return '<div class="fchips">' + chips.map(function (c) {
      return '<button class="fchip' + (homeFilter === c[0] ? ' on' : '') + '" data-action="home-filter" data-f="' + c[0] + '">' + esc(c[1]) + '</button>';
    }).join('') + '</div>';
  }

  function homeFilterTitle() {
    var m = { all: 'كل المنتجات', best: 'الأكثر طلبًا', deals: 'لقطة السوق', new: 'وصل حديثاً إلى السوق', cheap: 'حتى ١٠ آلاف' };
    return m[homeFilter] || m.all;
  }

  function homeProducts() {
    var l = products().slice();
    if (homeFilter === 'deals') l = l.filter(function (p) { return discountOf(p) > 0; });
    else if (homeFilter === 'new') l = l.filter(isNew);
    else if (homeFilter === 'cheap') l = l.filter(function (p) { return num(p.price) <= 10000; });
    else if (homeFilter === 'best') l = l.slice().sort(function (a, b) {
      return (num(b.reviews) - num(a.reviews)) || (num(b.rating) - num(a.rating));
    });
    if (!l.length) l = products().slice();
    return l;
  }

  function catsStrip() {
    var cs = categories();
    if (!cs.length) return '';
    return '<div class="cats-strip">' + cs.map(function (c, i) {
      var col = c.color || '#6B4226';
      return '<a class="cat-chip anim" style="--i:' + Math.min(9, i) + '" href="#/cat/' + encodeURIComponent(c.id) + '">' +
        '<span class="ic" style="background:' + esc(col) + '1F">' + esc(c.icon || '🛍') + '</span>' +
        '<span class="nm">' + esc(c.name) + '</span></a>';
    }).join('') + '</div>';
  }

  function trustStrip() {
    return '<div class="trust">' + ICON.check + '<span>الدفع عند الاستلام · التوصيل إلى ' + esc(currentGov()) + '</span></div>';
  }

  /* ---------------------- الأقسام: شبكة ثلاثة في صف ---------------------- */
  function catIdsOf(c) {
    var ids = [c.id];
    (c.subcategories || []).forEach(function (s) { ids.push(s.id); });
    categories().forEach(function (x) { if (x.parentId === c.id) ids.push(x.id); });
    return ids;
  }
  function countIn(c) {
    var n = num(c.productCount);
    if (n > 0) return n;
    var ids = catIdsOf(c);
    return products().filter(function (p) { return ids.indexOf(p.catId) >= 0; }).length;
  }
  function catGrid(cols) {
    var cs = categories();
    return '<div class="catgrid' + (cols === 4 ? ' four' : '') + '">' + cs.map(function (c, i) {
      var col = c.color || '#6B4226';
      return '<a class="catcard anim" style="--i:' + Math.min(9, i) + '" href="#/cat/' + encodeURIComponent(c.id) + '">' +
        '<span class="ic" style="background:' + esc(col) + '18;color:' + esc(col) + '">' + esc(c.icon || '🛍') + '</span>' +
        '<span class="nm">' + esc(c.name) + '</span>' +
        '<span class="ln">' + esc(c.why || '') + '</span>' +
        '<span class="ct">' + countIn(c) + ' منتج</span></a>';
    }).join('') + '</div>';
  }

  /* --------------- قسم «تجوّل بين متاجرنا»: شبكة أقسام بعنوان --------------- */
  function catSection() {
    var cs = categories();
    if (!cs.length) return '';
    /* أربع خلايا في الصف مسموحة فقط عندما تكون الأسماء والأسطر قصيرة */
    var four = cs.every(function (c) {
      return String(c.name || '').length <= 10 && String(c.why || '').length <= 20;
    });
    return '<div class="catsec" id="homeCat"><div class="catsec-head"><h2>تجوّل بين متاجرنا</h2>' +
      '<a class="more" href="#/categories">كل الأقسام ' + ICON.chev + '</a></div>' +
      catGrid(four ? 4 : 3) + '</div>';
  }

  /* ------------------ التوصيل المجاني حسب مبلغ السلّة ------------------ */
  /* المحافظة الافتراضية المعتمدة: صنعاء (المتجر مقرّه صنعاء) */
  var HOME_GOV = 'صنعاء';
  function currentGov() {
    var g = String(Store.get(K.gov) || '').trim();
    if (g) return g;
    return HOME_GOV;
  }
  function govInfo(name) {
    for (var i = 0; i < (fees || []).length; i++) if (fees[i].name === name) return fees[i];
    return null;
  }
  /* التوصيل على أساس مبلغ السلّة: fee و freeOver لكل محافظة من /api/delivery-fees */
  function freeDelivery() {
    var gov = govInfo(currentGov());
    var sub = cartTotal();
    var base = gov ? num(gov.fee) : null;
    var freeOver = gov ? num(gov.freeOver) : 0;
    var thr = freeOver > 0;
    var free = (base !== null) && ((thr && sub >= freeOver) || (!thr && base === 0));
    return {
      gov: currentGov(), count: cartCount(), sub: sub, base: base, freeOver: freeOver, hasThreshold: thr,
      free: free, fee: free ? 0 : base, remain: thr ? Math.max(0, freeOver - sub) : 0
    };
  }
  function feeText(fee) {
    if (fee === null || fee === undefined) return 'يُحدَّد عند التأكيد';
    return fee ? money(fee) : 'مجاني';
  }
  function freeBar() {
    var f = freeDelivery();
    if (!f.count) return '';
    if (f.free) {
      return '<div class="freebar on"><div class="row"><span>توصيل مجاني ✓</span><span>' +
        (f.hasThreshold ? 'طلبك ' + money(f.sub) + ' أو أكثر' : esc(f.gov)) + '</span></div>' +
        '<div class="bar"><i style="width:100%"></i></div></div>';
    }
    if (f.hasThreshold) {
      var pct = Math.min(100, Math.round(f.sub / f.freeOver * 100));
      return '<div class="freebar"><div class="row"><span>باقي ' + money(f.remain) + ' للتوصيل المجاني</span>' +
        '<span>' + money(f.sub) + ' من ' + money(f.freeOver) + '</span></div>' +
        '<div class="bar"><i style="width:' + pct + '%"></i></div></div>';
    }
    return '<div class="freebar on"><div class="row"><span>التوصيل ' + feeText(f.fee) + ' إلى ' + esc(f.gov) + '</span><span>' +
      money(f.sub) + '</span></div><div class="bar"><i style="width:100%"></i></div></div>';
  }

  function cartButton() {
    var n = cartCount();
    return '<a class="icon-btn" href="#/cart" aria-label="السلّة">' + ICON.cart + (n ? '<span class="badge">' + n + '</span>' : '') + '</a>';
  }

  function appbar(r) {
    if (r.name === 'home') {
      return '<div class="appbar-row"><div class="brand" data-longpress="admin">' + logoMark() +
        '<span class="brand-text"><b>سوق باب اليمن</b><span>سوق اليمنيين من زمان</span></span></div>' +
        '<div class="spacer"></div>' +
        '<a class="icon-btn" href="#/notices" data-action="notices-open" aria-label="الإشعارات">' + ICON.bell +
        (unreadNotices() ? '<i class="dot"></i>' : '') + '</a>' +
        '</div>' +
        '<form class="searchbar big" data-form="search"><span class="mic" aria-hidden="true">' + ICON.mic + '</span>' + ICON.search +
        '<input id="q" name="q" type="search" inputmode="search" placeholder="' + esc(T.searchPh) + '" value="' + esc(r.q || '') + '"></form>';
    }
    if (r.name === 'search') {
      return '<div class="appbar-row"><button class="icon-btn" data-action="back" aria-label="رجوع">' + ICON.back + '</button>' +
        '<form class="searchbar" style="margin:0;flex:1" data-form="search">' + ICON.search +
        '<input id="q" name="q" type="search" inputmode="search" placeholder="' + esc(T.searchPh) + '" value="' + esc(r.q || '') + '" data-live-search></form>' +
        cartButton() + '</div>';
    }
    var titles = {
      categories: 'أقسام السوق', cat: catName(r.id), p: 'تفاصيل المنتج', cart: 'السلّة', checkout: 'إتمام الطلب',
      orders: 'طلباتي', order: 'تفاصيل الطلب', 'order-status': 'حالة الطلب', account: 'حسابي', brand: 'هوية المتجر',
      wholesale: 'التجارة بالجملة', wallets: 'الدفع عبر المحافظ', policies: 'الخصوصية والارتجاع',
      about: 'من نحن', merchants: 'صفحة التجار', guide: 'مساعد السوق',
      shops: 'المتاجر', shop: 'المتجر', 'open-shop': 'افتح متجرك', notices: 'الإشعارات'
    };
    return '<div class="appbar-row"><button class="icon-btn" data-action="back" aria-label="رجوع">' + ICON.back + '</button>' +
      '<div class="appbar-title">' + esc(titles[r.name] || 'سوق باب اليمن') + '</div>' + cartButton() + '</div>';
  }

  function tabbar(r) {
    var show = ['home', 'categories', 'cat', 'search', 'p', 'cart', 'orders', 'order', 'account', 'brand', 'checkout', 'confirm', 'order-status', 'wholesale', 'wallets', 'policies', 'about', 'merchants', 'guide', 'shops', 'shop', 'open-shop', 'notices'].indexOf(r.name) >= 0;
    if (!show) return '';
    var active = 'home';
    if (r.name === 'categories' || r.name === 'cat') active = 'categories';
    else if (r.name === 'cart') active = 'cart';
    else if (r.name === 'account' || r.name === 'orders' || r.name === 'order' || r.name === 'order-status') active = 'account';
    else if (r.name === 'p' || r.name === 'search') active = '';
    var n = cartCount();
    function item(k, href, label, icon, badge) {
      return '<a href="' + href + '" class="' + (active === k ? 'on' : '') + '">' + icon + (badge ? '<span class="badge">' + badge + '</span>' : '') + '<span>' + label + '</span></a>';
    }
    return item('home', '#/home', 'الرئيسية', ICON.home) +
      item('categories', '#/categories', 'الأقسام', ICON.grid) +
      item('cart', '#/cart', 'السلّة', ICON.cart, n || '') +
      item('account', '#/account', 'حسابي', ICON.user);
  }

  function emptyState(icon, title, text, cta) {
    return '<div class="empty"><div class="ic">' + icon + '</div><b>' + esc(title) + '</b><p>' + esc(text) + '</p>' + (cta || '') + '</div>';
  }

  /* ----------------------------- الشرائح ----------------------------- */
  function slideList(placement) {
    var s = slides;
    if (!s) s = FALLBACK_SLIDES;
    var list = s[placement] || [];
    if (!list.length && s[placement === 'top' ? 'middle' : 'top']) list = [];
    return list;
  }

  function slideHref(sl) {
    var link = sl.link || (sl.linkType && sl.linkType !== 'none' ? { type: sl.linkType, value: sl.linkValue } : null);
    if (!link || !link.value) return '';
    if (link.type === 'category') return '#/cat/' + encodeURIComponent(link.value);
    if (link.type === 'product') return '#/p/' + encodeURIComponent(link.value);
    if (link.type === 'url') return link.value;
    if (link.type === 'page') return '#/' + link.value;
    return '';
  }

  function sliderBlock(placement) {
    var list = slideList(placement);
    if (!list.length) return '';
    var dots = list.length > 1
      ? '<div class="promo-dots" data-dots>' + list.map(function (_, i) {
          return '<i class="' + (i === 0 ? 'on' : '') + '"></i>';
        }).join('') + '</div>'
      : '';
    var inner = list.map(function (sl, i) {
      var href = slideHref(sl);
      var photo = sl.image ? '<img class="photo" src="' + esc(absUrl(sl.image)) + '" alt="">' : '';
      var txt = '<div class="slide-txt"><b>' + esc(sl.text || '') + '</b>' +
        (sl.subtitle ? '<span>' + esc(sl.subtitle) + '</span>' : '') +
        (href ? '<span class="go">تصفّح ' + ICON.chev + '</span>' : '') + '</div>';
      var attrs = ' class="slide anim" style="--i:' + i + '"';
      if (href && href.indexOf('#/') === 0) return '<a' + attrs + ' href="' + esc(href) + '"><div class="slide-art"></div>' + photo + txt + '</a>';
      if (href) return '<a' + attrs + ' href="' + esc(href) + '" target="_blank" rel="noopener"><div class="slide-art"></div>' + photo + txt + '</a>';
      return '<div' + attrs + '><div class="slide-art"></div>' + photo + txt + '</div>';
    }).join('');
    return '<div class="promo anim-slow" data-slider="' + placement + '">' +
      '<div class="promo-track" data-track>' + inner + '</div>' + dots + '</div>';
  }

  /* ------------------------ «الأكثر طلبًا» (١.٣-draft6) ------------------------
     الترتيب من إشارة حقيقية فقط، ولا رقم بيع مُختلَق:
     • الفحص الحيّ (٢٨ نوفمبر ٢٠٢٦): لا /api/catalog ولا /api/products يحمل حقل
       مبيعات (sold / soldCount / ordersCount)، و/api/best-sellers يعيد 404.
     • فإذًا الترتيب محلي: (التقييم × عدد التقييمات)، ثم التقييم الأعلى، ثم
       المراجعات الأكثر، ثم sortOrder، ثم المعرّف — كسر تعادل ثابت لا يتبدّل.
     • إن أضاف الخادم حقل مبيعات لاحقًا يُستخدم تلقائيًا (bestMode() يعلن أيّهما). */
  function soldOf(p) {
    var v = p.sold;
    if (v === undefined || v === null) v = p.soldCount;
    if (v === undefined || v === null) v = p.ordersCount;
    if (v === undefined || v === null || v === '') return null;
    var n = Number(v);
    return isFinite(n) ? n : null;
  }
  var bestModeNow = 'rating×reviews';
  function bestMode() { return bestModeNow; }
  function bestList(n) {
    var l = products().filter(function (p) { return num(p.stock) !== 0; });
    if (!l.length) return [];
    var apiSold = true;
    for (var i = 0; i < l.length; i++) { if (soldOf(l[i]) === null) { apiSold = false; break; } }
    bestModeNow = apiSold ? 'sold' : 'rating×reviews';
    l.sort(function (a, b) {
      if (apiSold) { var d = soldOf(b) - soldOf(a); if (d) return d; }
      else {
        var sa = num(a.rating) * num(a.reviews), sb = num(b.rating) * num(b.reviews);
        if (sb !== sa) return sb - sa;
      }
      if (num(b.rating) !== num(a.rating)) return num(b.rating) - num(a.rating);
      if (num(b.reviews) !== num(a.reviews)) return num(b.reviews) - num(a.reviews);
      var oa = num(a.sortOrder), ob = num(b.sortOrder);
      if (oa !== ob) return oa - ob;
      return String(a.id) < String(b.id) ? -1 : (String(a.id) > String(b.id) ? 1 : 0);
    });
    return l.slice(0, n || 10);
  }

  /* بطاقة الشريط الأفقي (المفضلة / الأكثر طلبًا) */
  function stripCard(p, i, rank) {
    return '<a class="scard anim" style="--i:' + Math.min(9, i || 0) + '" href="#/p/' + encodeURIComponent(p.id) + '" data-action="open-product" data-pid="' + esc(p.id) + '">' +
      '<div class="thumb loading"><img data-img src="' + esc(productImage(p)) + '" alt="' + esc(p.name) + '" loading="lazy">' +
      (rank ? '<span class="rank">' + rank + '</span>' : '') + favBtn(p, 'fav') + '</div>' +
      '<div class="body"><div class="nm">' + esc(p.name) + '</div>' +
      '<div class="pr"><b>' + money(p.price) + '</b></div>' +
      (num(p.rating) ? '<div class="rt">' + ICON.star + '<b>' + num(p.rating).toFixed(1) + '</b>' +
        (num(p.reviews) ? '<span>· ' + num(p.reviews) + '</span>' : '') + '</div>' : '') +
      '</div></a>';
  }

  function hStrip(title, list, opts) {
    if (!list.length) return '';
    opts = opts || {};
    return '<div class="hsec"' + (opts.id ? ' id="' + opts.id + '"' : '') + '>' +
      '<div class="hsec-head"><h2>' + esc(title) + '</h2>' +
      (opts.count ? '<span class="small muted">' + esc(opts.count) + '</span>' : '') + '</div>' +
      '<div class="hstrip" data-hstrip>' + list.map(function (p, i) { return stripCard(p, i, opts.rank ? i + 1 : 0); }).join('') +
      '</div></div>';
  }

  /* --------------------------- الرئيسية --------------------------- */
  /* ===================== تصميم «ب» — الرئيسية المعتمدة (٣٠ نوفمبر ٢٠٢٦) =====================
     الترتيب: بحث كبير في الشريط العلوي ← «عروض اليوم» ← الأقسام ٤ في الصف ←
     «يناسبك» صفوف بعمود واحد ← ثم أقسام السوق القديمة كما هي. لم يتغيّر أي مسار
     ولا أي طبقة برمجية: كل شيء يظل مبنيًّا على نفس الكتالوج والسلّة.
     -------------------------------------------------------------------------------------- */

  /* شريط «عروض اليوم»: منتجات عليها خصم حقيقي (oldPrice > price).
     إن لم يوجد أي خصم في الكتالوج نعرض أحدث أربعة منتجات (بلا وسم خصم). */
  function dealsList(n) {
    var l = products().filter(function (p) { return num(p.oldPrice) > num(p.price); });
    if (!l.length) {
      l = products().slice().sort(function (a, b) {
        var da = String(a.updatedAt || ''), db = String(b.updatedAt || '');
        if (da === db) return num(a.sortOrder) - num(b.sortOrder);
        return da < db ? 1 : -1;
      });
    }
    return l.slice(0, n || 10);
  }

  /* بطاقة عرض كبيرة (شريط أفقي) */
  function dealCard(p, i) {
    var d = discountOf(p), was = num(p.oldPrice), now = num(p.price);
    var off = (was > now && d) ? '<span class="off">-' + arDigits(d) + '٪</span>' : '';
    return '<a class="dcard anim" style="--i:' + Math.min(9, i || 0) + '" href="#/p/' + encodeURIComponent(p.id) + '" data-action="open-product" data-pid="' + esc(p.id) + '">' +
      '<div class="ph loading"><img data-img src="' + esc(productImage(p)) + '" alt="' + esc(p.name) + '" loading="lazy">' + off + '</div>' +
      '<div class="b"><div class="nm">' + esc(p.name) + '</div>' +
      '<div class="price"><b>' + money(now) + '</b>' + (was > now ? '<s>' + money(was) + '</s>' : '') + '</div>' +
      '</div></a>';
  }

  /* الأقسام: أربع خلايا في الصف، الأيقونة فوق الاسم */
  function catsGrid4() {
    var cs = categories();
    if (!cs.length) return '';
    return '<div class="cats4">' + cs.map(function (c, i) {
      var col = c.color || '#6B4226';
      return '<a class="cat4 anim" style="--i:' + Math.min(9, i) + '" href="#/cat/' + encodeURIComponent(c.id) + '">' +
        '<span class="ic" style="background:' + esc(col) + '1A;color:' + esc(col) + '">' + esc(c.icon || '🛍') + '</span>' +
        '<span class="nm">' + esc(c.name) + '</span></a>';
    }).join('') + '</div>';
  }

  /* صفّ «يناسبك»: الصورة ٩٢px في اليمين، والاسم وسطر التاجر والسعر، وزر + في اليسار */
  function fitRow(p, i) {
    var d = discountOf(p), m = merchantOf(p), meta;
    if (m && m.name) meta = esc(m.name) + (isVerified(m) ? ' · موثّق' : '') + (p.unit ? ' · ' + esc(p.unit) : '');
    else if (p.unit) meta = esc(p.unit);
    else meta = 'تاجر موثّق';
    var href = '#/p/' + encodeURIComponent(p.id);
    return '<div class="rowitem anim" style="--i:' + Math.min(9, i || 0) + '">' +
      '<a class="ph loading" href="' + href + '" data-action="open-product" data-pid="' + esc(p.id) + '" tabindex="-1" aria-hidden="true">' +
      '<img data-img src="' + esc(productImage(p)) + '" alt="' + esc(p.name) + '" loading="lazy"></a>' +
      '<a class="t" href="' + href + '" data-action="open-product" data-pid="' + esc(p.id) + '"><span class="nm">' + esc(p.name) + '</span>' +
      '<span class="meta">' + meta + '</span>' +
      '<span class="pline"><b>' + money(p.price) + '</b>' + (d ? '<s>' + money(p.oldPrice) + '</s>' : '') + '</span></a>' +
      '<button class="plus" data-action="add-cart" data-pid="' + esc(p.id) + '" aria-label="أضف إلى السلّة">' + ICON.plus + '</button>' +
      '</div>';
  }

  /* شريط السلّة الثابت فوق الشريط السفلي — الرئيسية والأقسام فقط،
     ويغيب تمامًا في شاشتي السلّة وإتمام الطلب. */
  function cartBar(r) {
    if (!(r.name === 'home' || r.name === 'categories' || r.name === 'cat')) return '';
    var n = cartCount(), t = cartTotal();
    return '<div class="cartbar"><div class="cartrow">' +
      '<div class="sum">سلّتك<b>' + arMoney(t) + '</b></div>' +
      '<a class="buy" href="#/cart">إتمام الطلب<span class="n">' + arDigits(n) + '</span></a>' +
      '</div></div>';
  }

  function viewHome() {
    var list = homeProducts();
    var h = '';

    /* ١ · «عروض اليوم» — شريط بطاقات كبيرة، خصومات حقيقية فقط */
    var deals = dealsList(10);
    if (deals.length) {
      h += '<div class="hsec sec-deals" id="homeDeals"><div class="hsec-head"><h2>عروض اليوم</h2>' +
        '<span class="small muted">أسعار مخفّضة اليوم</span></div>' +
        '<div class="hstrip" data-hstrip>' + deals.map(function (p, i) { return dealCard(p, i); }).join('') +
        '</div></div>';
    }

    /* ٢ · الأقسام — أربع في الصف، الأيقونة فوق الاسم */
    if (categories().length) {
      h += '<div class="sec-cats" id="homeCats"><div class="hsec-head"><h2>الأقسام</h2>' +
        '<a class="more" href="#/categories">كل الأقسام ' + ICON.chev + '</a></div>' + catsGrid4() + '</div>';
    }

    /* ٣ · شريط الثقة */
    h += trustStrip();

    /* ٤ · «يناسبك» — صفوف بعمود واحد (الصورة يمينًا، السعر كبير، وزر + يسارًا) */
    var fit = list.slice(0, homeLimit);
    h += '<div class="section sec-fit" id="homeFit"><div class="section-head"><h2>' +
      esc(homeFilter === 'all' ? 'يناسبك' : homeFilterTitle()) + '</h2>' +
      '<span class="small muted">' + arDigits(list.length) + ' منتجًا</span></div>' +
      filterChips() +
      '<div class="fitlist">' + fit.map(function (p, i) { return fitRow(p, i); }).join('') + '</div>' +
      (list.length > homeLimit ? '<button class="btn ghost" data-action="more-home" style="margin-top:6px">عرض المزيد من المنتجات (' + arDigits(list.length - homeLimit) + ')</button>' : '') +
      '</div>';

    /* ٥ · «المفضلة» — تظهر فقط إذا كانت القائمة غير فارغة، بلا أي مكان فارغ */
    var favList = favProducts();
    if (favList.length) {
      h += hStrip('المفضلة', favList, { id: 'favStrip', count: favList.length + ' في المفضلة' });
    }

    /* ٦ · «الأكثر طلبًا» — ترتيب حقيقي (تقييم × عدد التقييمات) */
    var best = bestList(10);
    window.SBY_BEST_MODE = bestMode();
    window.SBY_BEST_IDS = best.map(function (x) { return x.id; });
    h += hStrip('الأكثر طلبًا', best, { id: 'bestStrip', rank: true, count: 'ترتيب حسب تقييمات المشترين' });

    /* مساعد السوق */
    h += '<div class="section" style="padding-top:0"><a class="feature-card" href="#/guide">' +
      '<span class="ic honey">✨</span>' +
      '<span class="tx"><b>مساعد السوق</b><small>إيش تدور عليه اليوم؟ اسأل ونرشّح لك منتجات بأسعارها الحقيقية.</small></span>' +
      '<span class="chev">' + ICON.chev + '</span></a>';

    var wsCount = (wholesale.products || []).length;
    h += '<a class="feature-card" href="#/wholesale"><span class="ic">🏪</span>' +
      '<span class="tx"><b>التجارة بالجملة</b><small>' + (wsCount ? wsCount + ' منتجًا بأسعار جملة وحد أدنى للكمية' : 'أسعار أقل للمحلات وأصحاب المشاريع') + '</small></span>' +
      '<span class="chev">' + ICON.chev + '</span></a>';

    h += '<a class="feature-card" href="#/wallets"><span class="ic green">💳</span>' +
      '<span class="tx"><b>الدفع عبر المحافظ</b><small>حوّل على جيب أو ون كاش وأرسل مرجع التحويل.</small></span>' +
      '<span class="chev">' + ICON.chev + '</span></a>';

    h += '<button class="feature-card" data-action="wa-support"><span class="ic" style="background:rgba(31,168,85,.12);color:#1FA855">' + ICON.wa + '</span>' +
      '<span class="tx"><b>تواصل معنا على واتساب</b><small>رقم المتجر ' + WHATSAPP_DISPLAY + ' — حياك الله في سوقك!</small></span>' +
      '<span class="chev">' + ICON.chev + '</span></button>' +
      '<a class="feature-card" href="#/about"><span class="ic">📖</span><span class="tx"><b>من نحن</b><small>حكاية باب اليمن.. سوق اليمنيين من زمان</small></span><span class="chev">' + ICON.chev + '</span></a>' +
      '<a class="feature-card" href="#/shops"><span class="ic">🏬</span><span class="tx"><b>المتاجر</b><small>شوف المتاجر اليمنية اللي تبيع في باب اليمن</small></span><span class="chev">' + ICON.chev + '</span></a>' +
      '<a class="feature-card" href="#/open-shop"><span class="ic honey">🧺</span><span class="tx"><b>افتح متجرك</b><small>أرسل بيانات متجرك ونتواصل معك على واتساب</small></span><span class="chev">' + ICON.chev + '</span></a>' +
      '<a class="feature-card" href="#/merchants"><span class="ic">🧺</span><span class="tx"><b>صفحة التجار</b><small>تاجر أو صاحب مشروع؟ مكانك في باب اليمن!</small></span><span class="chev">' + ICON.chev + '</span></a>' +
      '<a class="feature-card" href="#/policies"><span class="ic">📄</span><span class="tx"><b>سياسة الخصوصية وسياسة الارتجاع</b><small>حقوقك وطريقة الإرجاع والتوصيل</small></span><span class="chev">' + ICON.chev + '</span></a></div>';

    h += '<div class="center small muted" id="homeFoot" style="padding:16px 24px 4px;line-height:1.9">' + esc(T.shopping) + '<br>' +
      'باب اليمن.. سوق اليمنيين من زمان<br><a href="https://wa.me/' + WHATSAPP_NUMBER + '" style="color:var(--green-deep);font-weight:700">واتساب ' + WHATSAPP_DISPLAY + '</a></div>';
    return h;
  }

  function viewCategories() {
    var cs = categories();
    if (!cs.length) return emptyState('🗂', 'لا توجد أقسام', 'لم تُضف أقسام بعد إلى المتجر.', '<a class="btn" href="#/home" style="max-width:220px;margin:0 auto">الرئيسية</a>');
    return '<div class="section" style="padding-top:12px"><div class="section-head"><h2>أقسام السوق</h2>' +
      '<span class="small muted">' + cs.length + ' قسمًا</span></div></div>' + catGrid() +
      '<div class="section"><div class="small muted center" style="line-height:1.9">' + esc(T.stores) + '</div></div>';
  }

  function viewCategory(id) {
    var c = findCategory(id);
    if (!c) return emptyState('🗂', 'القسم غير موجود', 'ربما حُذف من المتجر.', '<a class="btn" href="#/categories" style="max-width:230px;margin:0 auto">تصفّح الأقسام</a>');
    var parent = c.parentId ? findCategory(c.parentId) : null;
    var subs = (c.subcategories && c.subcategories.length) ? c.subcategories
      : (parent && parent.subcategories ? parent.subcategories : []);
    var ids = catIdsOf(c);
    var pick = (subPick && ids.indexOf(subPick) >= 0) ? subPick : '';
    var list = products().filter(function (p) { return ids.indexOf(p.catId) >= 0 && (!pick || p.catId === pick); });
    if (sortMode === 'low') list = list.slice().sort(function (a, b) { return num(a.price) - num(b.price); });
    if (sortMode === 'high') list = list.slice().sort(function (a, b) { return num(b.price) - num(a.price); });
    if (sortMode === 'rate') list = list.slice().sort(function (a, b) { return num(b.rating) - num(a.rating); });
    if (sortMode === 'deal') list = list.filter(function (p) { return discountOf(p) > 0; }).concat(list.filter(function (p) { return discountOf(p) === 0; }));

    /* الأزياء والجمال: عمود واحد بنسبة ٣:٤ */
    var single = (c.id === 'fashion' || c.id === 'beauty' || c.parentId === 'fashion' || c.parentId === 'beauty');

    var h = '<div class="hero-panel" style="margin-top:12px"><h1>' + esc(c.name) + '</h1>' +
      '<p>' + esc(c.why || 'منتجات مختارة من سوق باب اليمن.') + '</p>' +
      '<div class="tagline">' + countIn(c) + ' منتجًا في هذا القسم</div></div>';

    if (subs.length) {
      h += '<div class="subchips">' +
        '<button class="subchip' + (pick ? '' : ' on') + '" data-action="sub-pick" data-sub="">الكل <i>' + countIn(c) + '</i></button>' +
        subs.map(function (s) {
          return '<button class="subchip' + (pick === s.id ? ' on' : '') + '" data-action="sub-pick" data-sub="' + esc(s.id) + '">' +
            esc(s.name) + ' <i>' + countIn(s) + '</i></button>';
        }).join('') + '</div>';
    }

    h += '<div class="section" style="padding-top:' + (subs.length ? '0' : '10px') + '">';
    var shownCat = list.slice(0, catLimit);
    h += list.length ? '<div class="' + (single ? 'grid1' : 'grid2') + '">' + shownCat.map(function (p, i) { return productCard(p, i); }).join('') + '</div>' +
      (list.length > shownCat.length ? '<button class="btn ghost" data-action="more-cat" style="margin-top:10px">عرض المزيد (' + (list.length - shownCat.length) + ')</button>' : '')
      : emptyState('📦', 'القسم فارغ', 'لا منتجات في هذا القسم حاليًا، جرّب قسمًا آخر.',
        '<a class="btn ghost" href="#/categories" style="max-width:230px;margin:0 auto">تصفّح الأقسام</a>');
    h += '</div>';
    return h;
  }

  function searchMatches(q) {
    q = String(q || '').trim().toLowerCase();
    if (!q) return [];
    return products().filter(function (p) {
      return (p.name + ' ' + (p.desc || '') + ' ' + catName(p.catId)).toLowerCase().indexOf(q) >= 0;
    });
  }
  function viewSearch(q) {
    var list = searchMatches(q);
    var h = '<div class="section" style="padding-top:14px"><div class="small muted" style="margin-bottom:10px" id="searchCount">' +
      (q ? (list.length ? list.length + ' نتيجة عن «' + esc(q) + '»' : 'لا نتائج عن «' + esc(q) + '»') : 'اكتب اسم منتج للبحث') + '</div>' +
      '<div class="grid2" id="searchResults">' + list.map(function (p, i) { return productCard(p, i); }).join('') + '</div>';
    if (q && !list.length) {
      h += emptyState('🔍', 'لا يوجد منتج بهذا الاسم', 'جرّب كلمة أبسط مثل «عسل» أو «عباية».',
        '<div class="row wrap" style="justify-content:center">' + ['عسل', 'بن', 'عباية', 'بخور', 'سماعات', 'حلويات'].map(function (t) {
          return '<a class="btn sm ghost" href="#/search/' + encodeURIComponent(t) + '">' + t + '</a>';
        }).join('') + '</div>');
    }
    h += '</div>';
    return h;
  }

  /* ---------------------------- التوصيل ---------------------------- */
  function deliverySummary() {
    if (!fees || !fees.length) return 'التوصيل داخل صنعاء خلال ٢٤–٤٨ ساعة، وبقية المحافظات من ٣ إلى ٥ أيام عمل.';
    var min = 99, max = 0;
    fees.forEach(function (g) { var d = num(g.days); if (d > 0) { if (d < min) min = d; if (d > max) max = d; } });
    if (max === 0) return 'مدة التوصيل تُؤكد عند التواصل.';
    var d = govDays(currentGov());
    return (d ? 'التوصيل إلى ' + currentGov() + ' خلال ' + daysAr(d) : 'التوصيل إلى ' + currentGov()) +
      '، وبقية المحافظات من ' + min + ' إلى ' + max + ' أيام عمل.';
  }
  function daysAr(n) {
    n = num(n);
    if (!n) return '';
    if (n === 1) return 'يوم واحد';
    if (n === 2) return 'يومان';
    return n + ' أيام';
  }
  function govDays(name) {
    for (var i = 0; i < (fees || []).length; i++) if (fees[i].name === name) return num(fees[i].days);
    return 0;
  }

  /* --------------------------- صفحة المنتج --------------------------- */
  function viewProduct(id) {
    var p = findProduct(id);
    if (!p) return emptyState('😕', 'المنتج غير موجود', 'ربما حُذف من المتجر.', '<a class="btn" href="#/home" style="max-width:220px;margin:0 auto">الرئيسية</a>');
    var d = discountOf(p), inCart = num(cart[p.id]), w = wholesaleOf(p);
    var imgs = imagesOf(p), tl = taglineOf(p);
    var related = products().filter(function (x) { return x.catId === p.catId && x.id !== p.id; }).slice(0, 4);

    /* معرض صور قابل للسحب: نقاط + مصغّرات + عدّاد */
    var h = '<div class="gal" data-gal>' +
      '<div class="gal-track" data-gtrack>' + imgs.map(function (u, i) {
        return '<div class="gal-slide loading" data-action="gal-open" data-i="' + i + '"><img data-img src="' + esc(u) + '" alt="' + esc(p.name) + ' — صورة ' + (i + 1) + '"></div>';
      }).join('') + '</div>' +
      '<span class="gal-count" data-gcount dir="ltr">1 / ' + imgs.length + '</span>' +
      (imgs.length > 1 ? '<div class="gal-dots" data-gdots>' + imgs.map(function (_, i) {
        return '<i class="' + (i === 0 ? 'on' : '') + '"></i>';
      }).join('') + '</div>' : '') + badgeOf(p) + '</div>' +
      (imgs.length > 1 ? '<div class="gal-thumbs" data-gthumbs>' + imgs.map(function (u, i) {
        return '<button class="' + (i === 0 ? 'on' : '') + '" data-action="gal-thumb" data-i="' + i + '"><img src="' + esc(u) + '" alt=""></button>';
      }).join('') + '</div>' : '');

    h += '<div class="pdetail">' +
      '<div class="phead"><h1>' + esc(p.name) + '</h1>' + shareBtn(p) + favBtn(p, 'fav fav-lg') + '</div>' +
      merchantRow(p) +
      (tl ? '<div class="ptag">' + esc(tl) + '</div>' : '') +
      '<div class="row" style="gap:8px;flex-wrap:wrap">' + stars(p.rating, p.reviews) +
      '<span class="muted small">· ' + esc(catName(p.catId)) + '</span></div>' +
      '<div class="price-row"><b>' + money(p.price) + '</b>' +
      (d ? '<s>' + money(p.oldPrice) + '</s><span class="off">خصم ' + d + '%</span>' : '') + '</div>' +
      '<div class="pmeta">' + (p.unit ? '<span>' + esc(p.unit) + '</span>' : '') +
      '<span>' + (p.stock === 0 ? 'نفدت الكمية' : 'متوفر الآن') + '</span>' +
      (num(p.reviews) ? '<span>' + num(p.reviews) + ' تقييمًا</span>' : '') + '</div>' +
      '<div class="qty-row"><span class="lbl">الكمية</span><div class="stepper">' +
      '<button data-action="dq-dec" aria-label="تقليل">−</button><span>' + detailQty + '</span>' +
      '<button data-action="dq-inc" aria-label="زيادة">+</button></div></div>';

    if (w) {
      h += '<div class="ws-box"><div class="top"><b>سعر الجملة</b><span class="pill wholesale">وفّر ' + money(w.saving) + ' للقطعة</span></div>' +
        '<div class="pr"><b>' + money(w.price) + '</b> <small>للقطعة عند شراء ' + w.min + ' قطعة أو أكثر</small></div>' +
        '<small>الحد الأدنى للجملة: ' + w.min + ' قطعة — يُحسب السعر تلقائيًا في السلّة.</small>' +
        '<div class="row" style="margin-top:8px"><button class="btn sm ghost" data-action="add-wholesale" data-pid="' + esc(p.id) + '" data-qty="' + w.min + '">أضف ' + w.min + ' قطع بسعر الجملة</button></div></div>';
    }

    h += '<div class="pdesc">' + esc(p.desc || 'منتج من سوق باب اليمن.') + '</div>' +
      '<div class="pactions">' +
      '<button class="btn" data-action="add-detail" data-pid="' + esc(p.id) + '">إضافة للسلة · ' + money(num(p.price) * detailQty) + '</button>' +
      '<button class="btn outline-green" data-action="wa-product" data-pid="' + esc(p.id) + '">