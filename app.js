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
      '<button class="btn outline-green" data-action="wa-product" data-pid="' + esc(p.id) + '">' + ICON.wa + ' اطلب على واتساب</button>' +
      '<button class="btn ghost" data-action="share-product" data-pid="' + esc(p.id) + '">' + ICON.share + ' مشاركة المنتج</button>' +
      '</div>' +
      '<div class="fact-row"><span class="fi">🚚</span><div><b>التوصيل</b><small>' + esc(deliverySummary()) + '</small></div></div>' +
      '<div class="fact-row"><span class="fi">💳</span><div><b>طرق الدفع</b><small>عند الاستلام نقدًا، أو تحويل إلى محفظة جيب أو ون كاش مع مرجع التحويل.</small></div></div>' +
      '<div class="fact-row"><span class="fi">↩️</span><div><b>الاستبدال والإرجاع</b><small>خلال ٣ أيام من الاستلام إذا وصل تالفًا أو مخالفًا للوصف.</small></div></div>' +
      (inCart ? '<div class="note green" style="margin-bottom:12px"><b>في سلّتك</b>لديك ' + inCart + ' قطعة من هذا المنتج.</div>' : '') +
      '</div>';

    if (related.length) {
      h += '<div class="section"><div class="section-head"><h2>منتجات مشابهة</h2></div><div class="grid2">' +
        related.map(function (x, i) { return productCard(x, i); }).join('') + '</div></div>';
    }

    h += '<div class="section" style="padding-top:0"><div class="section-head"><h2>قيّم المنتج</h2></div>' +
      '<form class="form" style="padding:0" data-form="review" data-pid="' + esc(p.id) + '">' +
      '<div class="field"><label>رقم الطلب <span class="req">*</span></label><input name="orderNo" dir="ltr" placeholder="SBY-1001"></div>' +
      '<div class="field"><label>رقم الهاتف <span class="req">*</span></label><input name="phone" type="tel" inputmode="tel" dir="ltr" placeholder="77xxxxxxx"></div>' +
      '<div class="field"><label>التقييم <span class="req">*</span></label><select name="rating">' +
      '<option value="5">★★★★★ ممتاز</option><option value="4">★★★★ جيد جدًا</option><option value="3">★★★ جيد</option><option value="2">★★ مقبول</option><option value="1">★ ضعيف</option>' +
      '</select></div>' +
      '<div class="field"><label>ملاحظتك</label><textarea name="text" maxlength="500" placeholder="كيف كانت تجربتك مع المنتج؟"></textarea></div>' +
      '<button class="btn ghost" type="submit">أرسل التقييم</button></form></div>';
    return h;
  }

  /* ------------------------------ السلّة ------------------------------ */
  function viewCart() {
    var lines = cartLines();
    if (!lines.length) {
      return emptyState('🛒', 'سلّتك فارغة', 'أضف منتجات من الأقسام أو من عروض اليوم.',
        '<a class="btn" href="#/home" style="max-width:230px;margin:0 auto">تصفّح السوق</a>');
    }
    var f = freeDelivery(), sub = cartTotal();
    var h = '<div class="section" style="padding-top:12px">' + freeBar();
    h += lines.map(function (l, i) {
      var p = l.product, w = wholesaleOf(p);
      var hint = '';
      if (w) {
        hint = l.wholesale
          ? '<span class="pill wholesale">سعر الجملة مطبَّق</span>'
          : '<span class="pill gold">أضف ' + (w.min - l.qty) + ' للجملة · ' + money(w.price) + '</span>';
      }
      return '<div class="cart-item anim" style="--i:' + Math.min(8, i) + '"><img data-img src="' + esc(productImage(p)) + '" alt="">' +
        '<div class="ci-body"><div class="nm">' + esc(p.name) + '</div>' +
        '<div class="small muted">' + money(l.unit) + ' × ' + l.qty + (l.unit < num(p.price) ? ' · جملة' : '') + '</div>' +
        hint +
        '<div class="row" style="justify-content:space-between"><div class="stepper">' +
        '<button data-action="dec" data-pid="' + esc(p.id) + '">−</button><span>' + l.qty + '</span>' +
        '<button data-action="inc" data-pid="' + esc(p.id) + '">+</button></div>' +
        '<div class="pr">' + money(l.unit * l.qty) + '</div></div></div>' +
        '<button class="rm" data-action="rm" data-pid="' + esc(p.id) + '">حذف</button></div>';
    }).join('');
    h += '<div class="summary"><div><span>المجموع الفرعي</span><b>' + money(sub) + '</b></div>' +
      '<div><span>التوصيل إلى ' + esc(currentGov()) + '</span><b data-delivery="' + (f.fee === null ? '' : f.fee) + '">' + feeText(f.fee) + '</b></div>' +
      '<div class="total"><span>الإجمالي</span><b>' + money(sub + f.fee) + '</b></div></div>' +
      '<a class="btn" href="#/checkout" style="margin-bottom:10px">إتمام الطلب</a>' +
      '<a class="btn ghost" href="#/home">متابعة التسوّق</a></div>';
    return h;
  }

  var CITIES = ['صنعاء', 'عدن', 'تعز', 'الحديدة', 'حضرموت (المكلا)', 'إب', 'أبين', 'لحج', 'شبوه', 'المهرة', 'الضالع', 'البيضاء', 'ذمار', 'حجة', 'صعدة', 'عمران', 'المحويت', 'ريمة', 'مأرب', 'الجوف', 'سقطرى'];
  function govList() {
    if (fees && fees.length) return fees.map(function (g) { return g.name; });
    return CITIES;
  }

  function walletRows(compact) {
    var list = wallets();
    if (!list.length) {
      return '<div class="note brown" style="margin:8px 0 0"><b>أرقام المحافظ</b>لم تصل أرقام المحافظ بعد — اطلبها من المتجر على واتساب ' + WHATSAPP_DISPLAY + '.</div>';
    }
    return list.map(function (w) {
      var no = w.display || String(w.number || '').replace(/^967/, '');
      return '<div class="wallet-card">' +
        '<span class="brand-ic">' + (w.id === 'jaib' ? '🟢' : '🔵') + '</span>' +
        '<span class="tx"><b>' + esc(w.name || '') + '</b><span class="no">' + esc(no) + '</span></span>' +
        (compact ? '' : '<button class="copy" data-action="copy-wallet" data-wallet="' + esc(no) + '">نسخ</button>') +
        '</div>';
    }).join('');
  }

  function deliveryNoteHtml() {
    return '<b>التوصيل والدفع</b>' + esc(deliverySummary()) + ' اختر طريقة الدفع، وسنؤكد الطلب معك على واتساب ' + WHATSAPP_DISPLAY + '.';
  }

  function viewCheckout() {
    var lines = cartLines();
    if (!lines.length) return emptyState('🛒', 'لا يمكن إتمام الطلب', 'سلّتك فارغة، أضف منتجات أولًا.', '<a class="btn" href="#/home" style="max-width:230px;margin:0 auto">تصفّح السوق</a>');
    var isWallet = payMethod === 'wallet';
    var f = freeDelivery(), sub = cartTotal();
    var h = '<form class="form" data-form="checkout" novalidate>' + freeBar() +
      '<div class="note green" id="co-delivery" style="margin-top:0">' + deliveryNoteHtml() + '</div>' +
      '<div class="field"><label>الاسم الكامل <span class="req">*</span></label><input name="name" id="co-name" autocomplete="name" placeholder="مثال: طارق عبدالله"><div class="errmsg">اكتب الاسم (٣ أحرف على الأقل)</div></div>' +
      '<div class="field"><label>رقم الهاتف / واتساب <span class="req">*</span></label><input name="phone" id="co-phone" type="tel" inputmode="tel" placeholder="مثال: 77xxxxxxx"><div class="errmsg">أدخل رقم هاتف صحيح</div></div>' +
      '<div class="field"><label>المحافظة <span class="req">*</span></label><select name="city" id="co-city"><option value="">اختر المحافظة</option>' +
      govList().map(function (c) { return '<option value="' + esc(c) + '"' + (c === currentGov() ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select><div class="errmsg">اختر المحافظة</div>' +
      '<div class="hint" id="co-days">' + (govDays(currentGov()) ? 'التوصيل المتوقع إلى ' + esc(currentGov()) + ': ' + daysAr(govDays(currentGov())) + '.' : 'مدة التوصيل تظهر بعد اختيار المحافظة.') + '</div></div>' +
      '<div class="field"><label>المنطقة / الحي</label><input name="area" id="co-area" placeholder="مثال: حدة، السنينة"></div>' +
      '<div class="field"><label>العنوان بالتفصيل <span class="req">*</span></label><textarea name="address" id="co-address" placeholder="اسم الشارع، أقرب علامة مميزة…"></textarea><div class="errmsg">اكتب عنوانًا واضحًا</div></div>' +
      '<div class="field"><label>ملاحظات (اختياري)</label><textarea name="notes" id="co-notes" placeholder="وقت مناسب للاتصال، تعليمات التوصيل…"></textarea></div>' +
      '<div class="field"><label>طريقة الدفع <span class="req">*</span></label>' +
      '<button type="button" class="radio-card ' + (isWallet ? '' : 'on') + '" data-action="pay-method" data-method="cash_on_delivery">' +
      '<span class="dot"></span><span class="txt">الدفع عند الاستلام<small>نقدًا للمندوب عند التسليم</small></span></button>' +
      '<button type="button" class="radio-card ' + (isWallet ? 'on' : '') + '" data-action="pay-method" data-method="wallet">' +
      '<span class="dot"></span><span class="txt">تحويل إلى محفظة<small>جيب أو ون كاش — مع مرجع التحويل</small></span></button></div>';

    if (isWallet) {
      h += '<div class="field"><label>حوّل المبلغ إلى أحد الأرقام</label>' + walletRows(false) +
        '<div class="hint">حوّل مبلغ الطلب، ثم اكتب رقم عملية التحويل (المرجع) كما ظهر في رسالة المحفظة.</div></div>' +
        '<div class="field"><label>مرجع التحويل <span class="req">*</span></label>' +
        '<input name="transferRef" id="co-ref" dir="ltr" inputmode="numeric" placeholder="رقم عملية التحويل"><div class="errmsg">اكتب مرجع التحويل (٣ أحرف على الأقل)</div></div>';
    }

    h += '<div class="summary">' + lines.map(function (l) {
      return '<div><span>' + esc(l.product.name) + ' × ' + l.qty + (l.wholesale ? ' (جملة)' : '') + '</span><b>' + money(l.unit * l.qty) + '</b></div>';
    }).join('') +
      '<div><span>التوصيل إلى ' + esc(currentGov()) + '</span><b data-delivery="' + (f.fee === null ? '' : f.fee) + '">' + feeText(f.fee) + '</b></div>' +
      '<div><span>مدة التوصيل</span><span class="muted" id="co-sum-days">' + (govDays(currentGov()) ? govDays(currentGov()) + ' أيام عمل' : 'تُحدَّد بالمحافظة') + '</span></div>' +
      '<div class="total"><span>الإجمالي</span><b>' + money(sub + f.fee) + '</b></div></div>' +
      '<button class="btn gold" type="submit" style="height:54px">تأكيد الطلب</button>' +
      '<div class="small muted center" style="margin:10px 0 4px;line-height:1.8">سيُسجَّل الطلب في المتجر ويظهر رقمه في صفحة التأكيد، ويمكنك إرساله على واتساب ' + WHATSAPP_DISPLAY + '.</div></form>';
    return h;
  }

  function validateCheckout(form) {
    var ok = true;
    function mark(n, good) {
      var el = form.querySelector('[name="' + n + '"]'); if (!el) return;
      var f = el.closest('.field');
      if (f) { if (good) f.classList.remove('err'); else { f.classList.add('err'); ok = false; } }
    }
    mark('name', form.querySelector('[name="name"]').value.trim().length >= 3);
    var phone = form.querySelector('[name="phone"]').value.replace(/[^0-9]/g, '');
    mark('phone', phone.length >= 7 && phone.length <= 15);
    mark('city', !!form.querySelector('[name="city"]').value);
    mark('address', form.querySelector('[name="address"]').value.trim().length >= 5);
    if (payMethod === 'wallet') {
      var ref = form.querySelector('[name="transferRef"]');
      mark('transferRef', !!(ref && ref.value.trim().length >= 3));
    }
    return ok;
  }

  function submitCheckout(form) {
    if (!validateCheckout(form)) {
      showToast('راجع الحقول المطلوبة');
      var first = form.querySelector('.field.err'); if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    var lines = cartLines();
    if (!lines.length) { showToast('السلّة فارغة'); return; }
    var refEl = form.querySelector('[name="transferRef"]');
    var order = {
      no: nextOrderNo(), clientRef: uid('c'), at: new Date().toISOString(),
      items: lines.map(function (l) {
        return { id: l.product.id, productId: l.product.id, name: l.product.name, unit: l.product.unit || '', price: l.unit, qty: l.qty, wholesale: l.wholesale };
      }),
      subtotal: cartTotal(), total: cartTotal(),
      paymentMethod: payMethod,
      transferRef: payMethod === 'wallet' ? (refEl ? refEl.value.trim() : '') : '',
      status: 'جديد', sync: 'local',
      customer: {
        name: form.querySelector('[name="name"]').value.trim(),
        phone: form.querySelector('[name="phone"]').value.trim(),
        city: form.querySelector('[name="city"]').value,
        area: form.querySelector('[name="area"]').value.trim(),
        address: form.querySelector('[name="address"]').value.trim(),
        notes: form.querySelector('[name="notes"]').value.trim()
      }
    };

    Store.set(K.gov, order.customer.city || '');
    if (!hasServer()) { order.sync = 'queued'; finishOrder(order); return; }

    var btn = form.querySelector('button[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'جارٍ إرسال الطلب…'; }
    SBYApi.createOrder(order).then(function (res) {
      if (res && res.online) { finishOrder(res.order); return; }
      if (btn) { btn.disabled = false; btn.textContent = 'تأكيد الطلب'; }
      /* رفض واضح من الخادم (بيانات ناقصة) — نعرض السبب ونبقي السلّة */
      if (res && res.status >= 400 && res.status < 500) {
        showToast((res.error) || 'راجع بيانات الطلب');
        return;
      }
      /* انقطاع شبكة: الطلب يُحفظ في الطابور ويُرسل لاحقًا بنفس clientRef */
      order.sync = 'queued';
      setNet(false);
      finishOrder(order);
    }).catch(function () {
      order.sync = 'queued';
      finishOrder(order);
    });
  }

  function finishOrder(order) {
    orders = orders.filter(function (o) { return o.no !== order.no || o.clientRef === order.clientRef; });
    orders.unshift(order); saveOrders();
    cart = {}; saveCart();
    if (order.wallets && order.wallets.length) Store.set(K.wallet, JSON.stringify({ at: Date.now(), list: order.wallets }));
    go('#/confirm/' + encodeURIComponent(order.no));
  }

  function nextOrderNo() {
    var max = 1000;
    orders.forEach(function (o) { var m = /SBY-(\d+)/.exec(String(o.no || '')); if (m) max = Math.max(max, parseInt(m[1], 10)); });
    return 'SBY-' + (max + 1);
  }

  function viewConfirm(no) {
    var o = findOrder(no);
    if (!o) return emptyState('🧾', 'لم نجد هذا الطلب', 'جرّب فتح «طلباتي».', '<a class="btn" href="#/orders" style="max-width:230px;margin:0 auto">طلباتي</a>');
    var synced = !!o.serverNo;
    var isWallet = o.paymentMethod === 'wallet';
    var h = '<div class="success"><div class="tick">✓</div><h1>تم تسجيل طلبك</h1>' +
      '<p>' + (synced
        ? 'وصل طلبك إلى المتجر، وسنؤكده على واتساب أو الهاتف لتحديد التوصيل.'
        : 'احتفظنا بالطلب في جهازك. أرسل الملخص على واتساب ليصلك التأكيد من فريق سوق باب اليمن.') + '</p>' +
      '<div class="order-num">' + esc(o.no) + '</div><div class="small muted">' + fmtDate(o.at) + '</div>' +
      (synced ? '' : '<div class="offline-line">لم يتصل التطبيق بالخادم — سنؤكد طلبك على واتساب.</div>') +
      '</div>';

    h += '<div class="section" style="padding-top:6px"><div class="order-card">' +
      '<div class="order-top"><span class="order-no">' + esc(o.no) + '</span><span class="chip' + (synced ? ' done' : '') + '">' + esc(o.status || 'بانتظار التأكيد') + '</span></div>' +
      '<div class="order-meta">' + esc(o.customer.name) + ' · ' + esc(o.customer.phone) + '<br>' +
      esc(o.customer.city) + (o.customer.area ? ' — ' + esc(o.customer.area) : '') + '<br>' + esc(o.customer.address) + '</div>' +
      '<div class="order-lines">' + o.items.map(function (it) {
        return '<div class="order-line"><span class="nm">' + esc(it.name) + ' × ' + it.qty + '</span><span>' + money(it.price * it.qty) + '</span></div>';
      }).join('') + '</div>' +
      '<div class="order-line" style="margin-top:6px"><span>طريقة الدفع</span><span>' + esc(o.paymentLabel || (isWallet ? 'تحويل إلى محفظة' : 'الدفع عند الاستلام')) + '</span></div>' +
      (o.transferRef ? '<div class="order-line"><span>مرجع التحويل</span><span dir="ltr">' + esc(o.transferRef) + '</span></div>' : '') +
      (o.deliveryDays ? '<div class="order-line"><span>مدة التوصيل</span><span>' + o.deliveryDays + ' أيام عمل</span></div>' : '') +
      '<div class="order-line" style="font-weight:700;border-top:1px dashed var(--line);margin-top:6px;padding-top:9px"><span>الإجمالي</span><span>' + money(o.total) + '</span></div></div>';

    if (isWallet) {
      h += '<div class="order-card"><b style="font-size:13px">حوّل المبلغ إلى أحد المحافظ</b>' + walletRows(false) +
        '<div class="small muted" style="margin-top:6px;line-height:1.8">' +
        (o.paymentInstructions ? esc(o.paymentInstructions) : 'أرسل مرجع التحويل على واتساب وسنؤكد الدفع بعد وصول التحويل.') + '</div></div>';
    }

    h += '<div class="timeline">' +
      '<div class="step on"><span class="dot">1</span><div class="txt"><b>تم إنشاء الطلب</b><small>' + (synced ? 'سُجّل في المتجر برقم ' : 'حُفظ في جهازك برقم ') + esc(o.no) + '</small></div></div>' +
      '<div class="step"><span class="dot">2</span><div class="txt"><b>التأكيد على واتساب</b><small>أرسل الملخص ليؤكده فريق المتجر ويتفق على التوصيل</small></div></div>' +
      '<div class="step"><span class="dot">3</span><div class="txt"><b>' + (isWallet ? 'تأكيد التحويل والتوصيل' : 'التوصيل والدفع نقدًا') + '</b><small>' + (isWallet ? 'بعد وصول التحويل يبدأ تجهيز الطلب' : 'يصلك المندوب، وتدفع عند الاستلام') + '</small></div></div></div>' +
      '<button class="btn wa" data-action="wa-order" data-no="' + esc(o.no) + '">' + ICON.wa + ' إرسال الطلب على واتساب</button>' +
      '<div style="height:10px"></div><a class="btn ghost" href="#/order-status">تتبّع حالة الطلب</a>' +
      '<div style="height:10px"></div><a class="btn ghost" href="#/home">متابعة التسوّق</a></div>';
    return h;
  }

  function viewOrders() {
    if (!orders.length) {
      return emptyState('🧾', 'لا توجد طلبات بعد', 'طلباتك ستظهر هنا بعد إتمام أول عملية شراء.',
        '<a class="btn" href="#/home" style="max-width:230px;margin:0 auto">ابدأ التسوّق</a>');
    }
    return '<div class="section" style="padding-top:14px">' + orders.map(function (o, i) {
      var isWallet = o.paymentMethod === 'wallet';
      return '<div class="order-card anim" style="--i:' + i + '"><div class="order-top"><span class="order-no">' + esc(o.no) + '</span>' +
        '<span class="chip' + (o.statusCode === 'delivered' ? ' done' : '') + '">' + esc(o.status || 'جديد') + '</span></div>' +
        '<div class="order-meta">' + fmtDate(o.at) + ' · ' + o.items.length + ' منتج</div>' +
        '<div class="order-lines">' + o.items.slice(0, 3).map(function (it) {
          return '<div class="order-line"><span class="nm">' + esc(it.name) + ' × ' + it.qty + '</span><span>' + money(it.price * it.qty) + '</span></div>';
        }).join('') + (o.items.length > 3 ? '<div class="order-line muted">و' + (o.items.length - 3) + ' منتج آخر…</div>' : '') + '</div>' +
        '<div class="order-line" style="margin-top:6px"><span>الدفع</span><span>' + esc(o.paymentLabel || (isWallet ? 'تحويل إلى محفظة' : 'عند الاستلام')) + (o.paymentStatusLabel ? ' · ' + esc(o.paymentStatusLabel) : '') + '</span></div>' +
        '<div class="order-line"><span>التوصيل</span><span>' + (o.deliveryDays ? o.deliveryDays + ' أيام عمل' : 'يُحدَّد عند التأكيد') + '</span></div>' +
        '<div class="order-line" style="font-weight:700;margin-top:6px"><span>الإجمالي</span><span>' + money(o.total) + '</span></div>' +
        '<div class="row" style="margin-top:10px"><a class="btn sm ghost" href="#/order/' + encodeURIComponent(o.no) + '">التفاصيل</a>' +
        '<button class="btn sm wa" data-action="wa-order" data-no="' + esc(o.no) + '">' + ICON.wa + ' واتساب</button></div></div>';
    }).join('') + '</div>';
  }

  function viewOrder(no) {
    var o = findOrder(no);
    if (!o) return emptyState('🧾', 'لم نجد هذا الطلب', 'جرّب فتح «طلباتي».', '<a class="btn" href="#/orders" style="max-width:230px;margin:0 auto">طلباتي</a>');
    var isWallet = o.paymentMethod === 'wallet';
    var h = '<div class="section" style="padding-top:14px"><div class="order-card">' +
      '<div class="order-top"><span class="order-no">' + esc(o.no) + '</span><span class="chip">' + esc(o.status || 'جديد') + '</span></div>' +
      '<div class="order-meta">' + fmtDate(o.at) + '</div><div class="order-lines">' +
      o.items.map(function (it) {
        return '<div class="order-line"><span class="nm">' + esc(it.name) + (it.unit ? ' (' + esc(it.unit) + ')' : '') + ' × ' + it.qty + '</span><span>' + money(it.price * it.qty) + '</span></div>';
      }).join('') +
      '<div class="order-line" style="font-weight:700;border-top:1px dashed var(--line);margin-top:6px;padding-top:9px"><span>الإجمالي</span><span>' + money(o.total) + '</span></div></div></div>' +
      '<div class="order-card"><b style="font-size:13px">بيانات التوصيل</b><div class="order-meta" style="margin-top:8px">' +
      esc(o.customer.name) + '<br>' + esc(o.customer.phone) + '<br>' +
      esc(o.customer.city) + (o.customer.area ? ' — ' + esc(o.customer.area) : '') + '<br>' + esc(o.customer.address) +
      (o.customer.notes ? '<br>ملاحظات: ' + esc(o.customer.notes) : '') + '</div>' +
      '<div class="order-line" style="margin-top:8px"><span>طريقة الدفع</span><span>' + esc(o.paymentLabel || (isWallet ? 'تحويل إلى محفظة' : 'الدفع عند الاستلام')) + '</span></div>' +
      (o.transferRef ? '<div class="order-line"><span>مرجع التحويل</span><span dir="ltr">' + esc(o.transferRef) + '</span></div>' : '') +
      (o.paymentStatusLabel ? '<div class="order-line"><span>حالة الدفع</span><span>' + esc(o.paymentStatusLabel) + '</span></div>' : '') +
      '<div class="order-line"><span>مدة التوصيل</span><span>' + (o.deliveryDays ? o.deliveryDays + ' أيام عمل' : 'يُحدَّد عند التأكيد') + '</span></div></div>' +
      '<button class="btn wa" data-action="wa-order" data-no="' + esc(o.no) + '">' + ICON.wa + ' إرسال / إعادة إرسال على واتساب</button></div>';
    return h;
  }

  /* --------------------- حالة الطلب من الخادم (تتبّع) --------------------- */
  var ORDER_STEPS = ['new', 'confirmed', 'preparing', 'shipped', 'delivered'];
  var ORDER_STEP_LABELS = { new: 'جديد', confirmed: 'مؤكَّد', preparing: 'قيد التحضير', shipped: 'في الطريق', delivered: 'تم التسليم', cancelled: 'ملغى' };
  var statusResult = null;

  function viewOrderStatus() {
    var h = '<div class="section" style="padding-top:14px">';
    if (!hasServer()) {
      h += '<div class="note" style="margin-top:0"><b>الخادم غير مضبوط</b>تتبّع الحالة يحتاج عنوان الخادم، ويُضبط من لوحة الإدارة › الخادم.</div>';
    } else {
      h += '<div class="note green" style="margin-top:0"><b>حالة طلبك</b>اكتب رقم الطلب الذي وصلك (مثل SBY-1001) ورقم الهاتف نفسه الذي استخدمته في الطلب.</div>';
    }
    h += '<form class="form" data-form="order-status" novalidate>' +
      '<div class="field"><label>رقم الطلب <span class="req">*</span></label>' +
      '<input name="no" id="st-no" dir="ltr" inputmode="text" placeholder="SBY-1001" value="' + esc((statusResult && statusResult.no) || '') + '"><div class="errmsg">اكتب رقم الطلب</div></div>' +
      '<div class="field"><label>رقم الهاتف <span class="req">*</span></label>' +
      '<input name="phone" id="st-phone" type="tel" inputmode="tel" dir="ltr" placeholder="77xxxxxxx"><div class="errmsg">اكتب رقم الهاتف</div></div>' +
      '<button class="btn gold" type="submit" style="height:50px"' + (hasServer() ? '' : ' disabled') + '>اعرض الحالة</button></form>' +
      '<div id="statusResult"></div><div style="height:24px"></div></div>';
    return h;
  }

  function renderStatus() {
    var box = document.getElementById('statusResult');
    if (!box) return;
    if (!statusResult) { box.innerHTML = ''; return; }
    if (statusResult.loading) {
      box.innerHTML = '<div class="note" style="margin-top:14px">جارٍ السؤال عن حالة الطلب…</div>';
      return;
    }
    if (!statusResult.ok) {
      box.innerHTML = '<div class="note" style="margin-top:14px">' + esc(statusResult.message || 'لم نجد الطلب') + '</div>';
      return;
    }
    var o = statusResult.order;
    var p = statusResult.payment || {};
    var st = String(o.status || 'new');
    var label = o.statusLabel || ORDER_STEP_LABELS[st] || st;
    var idx = ORDER_STEPS.indexOf(st);
    var items = (o.items || []).map(function (it) {
      return '<div class="order-line"><span class="nm">' + esc(it.name) + (it.unit ? ' (' + esc(it.unit) + ')' : '') + ' × ' + it.qty + '</span><span>' + money(num(it.lineTotal !== undefined ? it.lineTotal : it.price * it.qty)) + '</span></div>';
    }).join('');

    var steps = '';
    if (st !== 'cancelled') {
      steps = '<div class="timeline">' + ORDER_STEPS.map(function (code, i) {
        var on = idx >= 0 && i <= idx;
        return '<div class="step' + (on ? ' on' : '') + '"><span class="dot">' + (i + 1) + '</span>' +
          '<div class="txt"><b>' + esc(ORDER_STEP_LABELS[code]) + '</b>' +
          (code === st ? '<small>الحالة الحالية لطلبك</small>' : '') + '</div></div>';
      }).join('') + '</div>';
    }

    box.innerHTML = '<div class="order-card" style="margin-top:14px">' +
      '<div class="order-top"><span class="order-no">' + esc(o.no) + '</span>' +
      '<span class="chip' + (st === 'delivered' ? ' done' : '') + '">' + esc(label) + '</span></div>' +
      '<div class="order-meta">' + fmtDate(o.createdAt) + '<br>' +
      esc((o.customer && o.customer.name) || '') + ' · ' + esc((o.customer && o.customer.phone) || '') + '<br>' +
      esc((o.customer && (o.customer.governorate || o.customer.city)) || '') + '</div>' +
      '<div class="order-lines">' + items + '</div>' +
      '<div class="order-line" style="margin-top:6px"><span>التوصيل</span><span>' + (num(o.deliveryFee) ? money(o.deliveryFee) : 'يُتفق عليه') + '</span></div>' +
      (o.deliveryDays ? '<div class="order-line"><span>مدة التوصيل</span><span>' + o.deliveryDays + ' أيام عمل</span></div>' : '') +
      '<div class="order-line"><span>طريقة الدفع</span><span>' + esc(p.methodLabel || o.paymentMethodLabel || 'الدفع عند الاستلام') + (p.statusLabel ? ' · ' + esc(p.statusLabel) : '') + '</span></div>' +
      '<div class="order-line" style="font-weight:700;border-top:1px dashed var(--line);margin-top:6px;padding-top:9px"><span>الإجمالي</span><span>' + money(o.total) + '</span></div></div>' +
      steps +
      '<div class="small muted center" style="margin-top:4px">الحالة تُحدَّث من إدارة المتجر مباشرة.</div>';
  }

  function lookupStatus(form) {
    var noEl = form.querySelector('[name="no"]'), phEl = form.querySelector('[name="phone"]');
    var no = (noEl.value || '').trim().toUpperCase();
    var phone = (phEl.value || '').trim();
    var fNo = noEl.closest('.field'), fPh = phEl.closest('.field');
    fNo.classList.toggle('err', no.length < 5);
    fPh.classList.toggle('err', phone.replace(/[^0-9]/g, '').length < 7);
    if (fNo.classList.contains('err') || fPh.classList.contains('err')) { showToast('راجع رقم الطلب والهاتف'); return; }
    if (!hasServer()) { statusResult = { ok: false, message: 'لم يُضبط عنوان الخادم بعد — اضبطه من لوحة الإدارة › الخادم.' }; renderStatus(); return; }

    statusResult = { loading: true, no: no };
    renderStatus();
    SBYApi.lookupOrder(no, phone).then(function (res) {
      if (res.ok) statusResult = { ok: true, order: res.order, payment: res.payment, no: no };
      else statusResult = { ok: false, message: res.message, no: no };
      renderStatus();
    }).catch(function () {
      statusResult = { ok: false, message: 'تعذّر الاتصال بالخادم — تحقّق من الإنترنت.', no: no };
      renderStatus();
    });
  }

  /* ---------------------------- الإشعارات (١.٣-draft9) ----------------------------
     شاشة واحدة في #/notices تجمع ثلاثة أقسام:
     ١ · «إعلانات السوق» من /api/announcements — المنشور فقط، الأحدث أولًا.
     ٢ · «تحديثات طلباتك» — لكل طلب محفوظ على الجهاز حالته الحقيقية من
         /api/orders/status (بلا هاتف)، وتُخزَّن آخر حالة معروفة لكل طلب.
     ٣ · «تخفيضات على ما يهمّك» — منتج في السلّة أو في المفضلة سعره أقل من oldPrice.
     كل شيء يبدأ من المحفوظ على الجهاز: الشاشة تظهر فورًا ثم تُحدَّث في مكانها،
     وإن تعذّرت الشبكة بقي المعروض مع سطر عربي قصير — بلا دوران ولا تعطّل. */
  var annState = null;
  var ordState = {};
  var noticesBusy = false;
  var annSeen = loadJSON(K.annSeen, {});
  if (!annSeen || typeof annSeen !== 'object') annSeen = {};
  if (!annSeen.orders || typeof annSeen.orders !== 'object') annSeen.orders = {};

  function saveAnnSeen() { Store.set(K.annSeen, JSON.stringify(annSeen)); }

  function notices() {
    if (!annState) {
      var c = (window.SBYApi && SBYApi.cachedAnnouncements) ? SBYApi.cachedAnnouncements() : { list: [], version: '', updatedAt: '', at: 0 };
      annState = { list: c.list || [], version: c.version || '', updatedAt: c.updatedAt || '', at: c.at || 0, stale: false, message: '', loading: false };
    }
    return annState;
  }

  /* أحدث ١٠ طلبات محفوظة — حدّ الخادم ٣٠ طلبًا لكل ١٠ دقائق لكل IP */
  function savedOrders() {
    var list = [];
    for (var i = 0; i < orders.length && list.length < 10; i++) if (orders[i] && orders[i].no) list.push(orders[i]);
    return list;
  }

  function statusOf(no) {
    var s = ordState[no];
    if (s && (s.status || s.statusLabel)) return s;
    return (window.SBYApi && SBYApi.cachedOrderStatus)
      ? SBYApi.cachedOrderStatus(no)
      : { status: '', statusLabel: '', at: 0 };
  }

  /* شارة «جديد» على الجرس: نسخة إعلانات لم تُقرأ، أو حالة طلب تغيّرت منذ آخر فتح */
  function unreadNotices() {
    var a = notices();
    if (a.version && a.version !== String(annSeen.version || '')) return 1;
    var list = savedOrders();
    for (var i = 0; i < list.length; i++) {
      var st = statusOf(list[i].no);
      if (st && st.status && st.status !== annSeen.orders[list[i].no]) return 1;
    }
    return 0;
  }

  function markNoticesSeen() {
    var a = notices();
    if (a.version) annSeen.version = a.version;
    var list = savedOrders();
    for (var i = 0; i < list.length; i++) {
      var st = statusOf(list[i].no);
      if (st && st.status) annSeen.orders[list[i].no] = st.status;
    }
    saveAnnSeen();
  }

  function repaintAppbar() {
    var ab = document.getElementById('appbar');
    if (!ab) return;
    ab.innerHTML = appbar(parseHash());
    syncAbVar();
  }

  /* تخفيضات تهمّ المستخدم: منتج في السلّة أو المفضلة سعره الحالي أقل من سعره القديم */
  function priceDrops() {
    var seen = {}, out = [], ids = Object.keys(cart || {}).concat(favs || []);
    for (var i = 0; i < ids.length; i++) {
      var id = String(ids[i]);
      if (seen[id]) continue;
      seen[id] = 1;
      var p = findProduct(id);
      if (p && num(p.price) > 0 && num(p.oldPrice) > num(p.price)) out.push(p);
    }
    return out;
  }

  /* ------------------------- رسم شاشة الإشعارات ------------------------- */
  function annCard(a) {
    var img = a.imageUrl ? '<img class="nv-img" data-img src="' + esc(absUrl(a.imageUrl)) + '" alt="">' : '';
    return '<article class="nv-card">' + img + '<div class="nv-body">' +
      '<b>' + esc(a.title || 'إعلان') + '</b>' +
      (a.body ? '<p>' + esc(a.body) + '</p>' : '') +
      (a.createdAt ? '<time>' + esc(fmtDate(a.createdAt)) + '</time>' : '') +
      '</div></article>';
  }

  function orderUpdateRow(o) {
    var st = statusOf(o.no);
    var label = (st && st.statusLabel) ? st.statusLabel : ((st && st.status) ? (ORDER_STEP_LABELS[st.status] || '') : '');
    var note = label ? '' : (o.status ? 'آخر حالة محفوظة: ' + o.status : 'سنتحقّق من الحالة عند عودة الشبكة.');
    return '<a class="nv-row" href="#/order/' + encodeURIComponent(o.no) + '">' +
      '<span class="nv-ic">🧾</span>' +
      '<span class="nv-tx"><b>طلبك ' + esc(o.no) + ': ' + esc(label || 'قيد المتابعة') + '</b>' +
      (note ? '<small>' + esc(note) + '</small>' : (st && st.at ? '<small>آخر تحقّق ' + esc(fmtDate(st.at)) + '</small>' : '')) +
      '</span><span class="chev">' + ICON.chev + '</span></a>';
  }

  function dropRow(p) {
    return '<a class="nv-row" href="#/p/' + encodeURIComponent(p.id) + '">' +
      '<span class="nv-ic">🏷️</span>' +
      '<span class="nv-tx"><b>نزل سعر ' + esc(p.name) + ' إلى ' + money(p.price) + '</b>' +
      '<small>كان ' + money(p.oldPrice) + ' — توفير ' + money(num(p.oldPrice) - num(p.price)) + '</small></span>' +
      '<span class="chev">' + ICON.chev + '</span></a>';
  }

  function noticesBody() {
    var a = notices();
    var list = savedOrders();
    var drops = priceDrops();
    var h = '';

    if (!hasServer()) {
      h += '<div class="nv-note">لم يُضبط عنوان الخادم — نعرض ما هو محفوظ على جهازك فقط.</div>';
    } else if (!isOnline() || a.stale) {
      h += '<div class="nv-note">تعذّر تحديث البيانات الآن — نعرض آخر نسخة محفوظة على جهازك.</div>';
    } else if (a.loading) {
      h += '<div class="nv-note">جارٍ التحديث…</div>';
    }

    if (!a.list.length && !list.length && !drops.length) {
      return h + emptyState('🔔', 'لا إشعارات جديدة', 'ستجد هنا إعلانات السوق وتحديثات طلباتك وتخفيضات منتجات سلّتك ومفضلتك.');
    }

    h += '<div class="nv-sec"><div class="nv-head"><h2>إعلانات السوق</h2>' +
      (a.list.length ? '<span class="small muted">' + a.list.length + '</span>' : '') + '</div>' +
      (a.list.length ? a.list.map(annCard).join('') : '<div class="nv-empty">لا إعلانات منشورة الآن.</div>') + '</div>';

    h += '<div class="nv-sec"><div class="nv-head"><h2>تحديثات طلباتك</h2>' +
      (list.length ? '<span class="small muted">' + list.length + '</span>' : '') + '</div>' +
      (list.length ? list.map(orderUpdateRow).join('') : '<div class="nv-empty">لا توجد طلبات محفوظة على جهازك بعد.</div>') + '</div>';

    h += '<div class="nv-sec"><div class="nv-head"><h2>تخفيضات على ما يهمّك</h2>' +
      (drops.length ? '<span class="small muted">' + drops.length + '</span>' : '') + '</div>' +
      (drops.length ? drops.map(dropRow).join('') : '<div class="nv-empty">لا تخفيضات على منتجات سلّتك أو مفضلتك الآن.</div>') + '</div>';

    return h;
  }

  function viewNotices() {
    return '<div class="section nv" style="padding-top:12px"><div id="nbody">' + noticesBody() + '</div></div>';
  }

  function paintNotices() {
    var box = document.getElementById('nbody');
    if (!box) return;
    box.innerHTML = noticesBody();
    wireImages();
  }

  /* عند فتح الشاشة: نعرض المحفوظ فورًا، نعلّمها مقروءة، ثم نحدّث من الخادم في المكان */
  function startNotices() {
    notices();
    markNoticesSeen();
    paintNotices();
    repaintAppbar();
    refreshNotices();
  }

  function refreshNotices() {
    if (noticesBusy) return;
    var a = notices();
    if (!hasServer() || !isOnline()) { a.stale = true; paintNotices(); return; }
    noticesBusy = true;
    a.loading = true;
    paintNotices();

    var jobs = [SBYApi.getAnnouncements().then(function (res) {
      a.loading = false;
      a.list = (res && res.list) || []; a.version = (res && res.version) || '';
      a.updatedAt = (res && res.updatedAt) || ''; a.at = (res && res.at) || 0;
      a.stale = !(res && res.ok); a.message = (res && res.message) || '';
      return res;
    }).catch(function () { a.loading = false; a.stale = true; return null; })];

    savedOrders().forEach(function (o) {
      var known = statusOf(o.no);
      ordState[o.no] = { status: known.status, statusLabel: known.statusLabel, at: known.at, loading: true };
      jobs.push(SBYApi.orderStatus(o.no).then(function (st) {
        if (st && (st.status || st.statusLabel)) ordState[o.no] = { status: st.status, statusLabel: st.statusLabel, at: Date.now(), loading: false };
        else ordState[o.no] = { status: known.status, statusLabel: known.statusLabel, at: known.at, loading: false };
        return st;
      }).catch(function () { return null; }));
    });

    Promise.all(jobs).then(function () {
      noticesBusy = false;
      if (parseHash().name === 'notices') { markNoticesSeen(); paintNotices(); repaintAppbar(); }
    });
  }

  /* تحديث هادئ عند بدء التشغيل: يمنح شارة الجرس معناها قبل فتح الشاشة */
  function refreshAnnouncementsQuiet() {
    if (!hasServer() || !isOnline()) return;
    SBYApi.getAnnouncements().then(function (res) {
      if (!res || !res.ok) return;
      var a = notices();
      a.list = res.list || []; a.version = res.version || ''; a.updatedAt = res.updatedAt || '';
      a.at = res.at || 0; a.stale = false; a.message = '';
      var name = parseHash().name;
      if (name === 'home' || name === 'notices') { repaintAppbar(); if (name === 'notices') paintNotices(); }
    }).catch(function () {});
  }

  /* فحص حالات الطلبات في الخلفية، مرة كل ١٠ دقائق كحد أقصى (حدّ الخادم ٣٠/١٠ دقائق) */
  function probeOrderStatuses() {
    var list = savedOrders();
    if (!list.length || !hasServer() || !isOnline()) return;
    var at = num(Store.get(K.ordProbe));
    if (at && Date.now() - at < 10 * 60 * 1000) return;
    Store.set(K.ordProbe, String(Date.now()));
    Promise.all(list.map(function (o) {
      return SBYApi.orderStatus(o.no).then(function (st) {
        if (st && (st.status || st.statusLabel)) ordState[o.no] = { status: st.status, statusLabel: st.statusLabel, at: Date.now(), loading: false };
        return st;
      }).catch(function () { return null; });
    })).then(function () {
      var name = parseHash().name;
      if (name === 'home' || name === 'notices') { repaintAppbar(); if (name === 'notices') paintNotices(); }
    });
  }

  /* --------------------- حالة الشبكة والطلبات المعلّقة --------------------- */
  var netOk = (typeof navigator.onLine === 'boolean') ? navigator.onLine : true;
  function setNet(ok) {
    netOk = !!ok;
    paintOffline();
  }
  function paintOffline() {
    var el = document.getElementById('offline');
    if (!el) return;
    el.hidden = netOk;
    if (!netOk) el.innerHTML = ICON.off + '<span>غير متصل — تتصفّح نسخة محفوظة، والطلبات تُحفظ وتُرسل عند عودة الشبكة.</span>';
  }
  function isOnline() {
    if (typeof navigator.onLine === 'boolean' && !navigator.onLine) return false;
    return netOk;
  }
  function pendingOrders() {
    return orders.filter(function (o) { return o.sync !== 'synced'; });
  }
  /* إعادة إرسال الطلبات المعلّقة بـclientRef نفسه — فلا يتكرّر طلب أبدًا */
  function flushQueue() {
    if (!hasServer() || !isOnline()) return Promise.resolve(0);
    var q = pendingOrders();
    if (!q.length) return Promise.resolve(0);
    var done = 0;
    return q.reduce(function (chain, o) {
      return chain.then(function () {
        if (o.sync === 'synced') return;
        return SBYApi.createOrder(o).then(function (res) {
          if (res && res.online) { done++; saveOrders(); }
        });
      });
    }, Promise.resolve()).then(function () {
      if (done) { saveOrders(); showToast('أُرسل ' + done + ' طلبًا معلّقًا ✓'); render(); }
      return done;
    });
  }

  /* --------------------------- حسابي (١.٣-draft8) ---------------------------
     «صورة المستخدم» في الشريط السفلي تفتح هذه الصفحة، وفيها خمسة مداخل فقط:
     طلباتي · حالة الطلب · سياسة الاسترجاع · من نحن · صفحة التجار.
     لا إعدادات ولا مشاركة ولا تقييم ولا مساعدة هنا. */
  function viewAccount() {
    function row(href, icon, name, small) {
      return '<a class="cat-list-row" href="' + href + '">' +
        '<span class="ic" style="background:var(--surface-alt)">' + icon + '</span>' +
        '<span class="nm">' + name + (small ? '<small>' + small + '</small>' : '') + '</span>' +
        '<span class="chev">' + ICON.chev + '</span></a>';
    }
    return '<div class="section" style="padding-top:16px">' +
      row('#/orders', '🧾', 'طلباتي', 'كل طلباتك وتفاصيلها') +
      row('#/order-status', '📦', 'حالة الطلب', 'تتبّع طلبك برقمه وهاتفك') +
      row('#/policies', '📄', 'سياسة الاسترجاع', 'الاستبدال والاسترجاع') +
      row('#/about', '📖', 'من نحن', 'حكاية سوق باب اليمن') +
      row('#/merchants', '🧺', 'صفحة التجار', 'تاجر أو صاحب مشروع؟ مكانك هنا') +
      '</div>';
  }

  /* ------------------------------ الجملة ------------------------------ */
  function viewWholesale() {
    var list = (wholesale.products || []);
    var h = '<div class="hero-panel"><h1>التجارة بالجملة</h1>' +
      '<p>' + esc(wholesale.note || 'أسعار الجملة تُطبَّق عند بلوغ الحد الأدنى للكمية لكل منتج.') + '</p>' +
      '<div class="tagline">' + list.length + ' منتجًا بأسعار جملة</div></div>';
    if (!list.length) {
      h += emptyState('🏪', 'لا توجد أسعار جملة الآن', 'سيُضاف قسم الجملة قريبًا. تصفّح السوق في هذه الأثناء.',
        '<a class="btn" href="#/home" style="max-width:230px;margin:0 auto">الرئيسية</a>');
      return h;
    }
    h += '<div class="section" style="padding-top:0">' + list.map(function (w, i) {
      var min = num(w.wholesaleMinQty) || 1;
      return '<div class="ws-row anim" style="--i:' + i + '">' +
        '<img data-img src="' + esc(productImage(w)) + '" alt="">' +
        '<div class="tx"><div class="nm">' + esc(w.name) + '</div>' +
        (w.unit ? '<div class="unit">' + esc(w.unit) + '</div>' : '') +
        '<div class="prices"><b>' + money(w.wholesalePrice) + '</b><s>' + money(w.price) + '</s>' +
        '<span class="pill gold">-' + num(w.savingPercent) + '%</span></div>' +
        '<span class="min">الحد الأدنى ' + min + ' قطعة</span></div>' +
        '<button class="add" data-action="ws-add" data-pid="' + esc(w.id) + '" data-qty="' + min + '" aria-label="أضف للسلّة">' + ICON.plus + '</button></div>';
    }).join('') + '</div>';
    return h;
  }

  /* ------------------------------ المحافظ ------------------------------ */
  function viewWallets() {
    var h = '<div class="hero-panel"><h1>الدفع عبر المحافظ</h1>' +
      '<p>حوّل مبلغ الطلب إلى محفظة جيب أو ون كاش، ثم أرسل رقم عملية التحويل (المرجع) مع طلبك.</p>' +
      '<div class="tagline">سوقك اليمني.. الآن في جوالك</div></div>';
    h += '<div class="section" style="padding-top:0"><div class="section-head"><h2>أرقام المحافظ</h2><span class="small muted">' + WHATSAPP_DISPLAY + '</span></div>' +
      walletRows(false);
    h += '<div class="note brown"><b>كيف أدفع بالمحفظة؟</b>١) اختر منتجاتك وأكمل الطلب. ٢) في صفحة إتمام الطلب اختر «تحويل إلى محفظة». ٣) حوّل المبلغ إلى أحد الرقمين أعلاه. ٤) اكتب مرجع التحويل ثم أكّد الطلب. ٥) نؤكد الدفع بعد وصول التحويل.</div>' +
      '<div class="row" style="margin-top:8px"><a class="btn" href="#/cart">أكمل الطلب</a></div>' +
      '<button class="btn wa" data-action="wa-support" style="margin-top:10px">' + ICON.wa + ' استفسر على واتساب</button>' +
      '<div class="small muted center" style="margin-top:12px;line-height:1.9">أرقام المحافظ تأتي من إعدادات المتجر، وتُحدَّث تلقائيًا من ردّ الخادم عند أي طلب بالمحفظة.</div></div>';
    return h;
  }

  /* ------------------------------ السياسات ------------------------------ */
  function viewPolicies() {
    var p = (store && store.policies) || {};
    function block(title, text, fallback) {
      return '<div class="policy-block anim"><h3><span class="dot"></span>' + title + '</h3><p>' +
        esc(text || fallback) + '</p></div>';
    }
    var h = '<div class="hero-panel"><h1>سياسة الخصوصية وسياسة الارتجاع</h1>' +
      '<p>وضوح من البداية — هذا ما نلتزم به تجاهك.</p></div>';
    h += block('سياسة الخصوصية', p.privacy, 'نحفظ في طلبك الاسم ورقم الهاتف والعنوان فقط لتوصيل الطلب، ولا نشاركها مع أي طرف آخر إلا شركة التوصيل. لا نطلب بيانات بطاقات بنكية، والدفع عند الاستلام أو بتحويل إلى محفظة.');
    h += block('سياسة الارتجاع والاستبدال', p.returns, 'يمكنك طلب استبدال أو إرجاع أي منتج وصل تالفًا أو مخالفًا للوصف خلال ٣ أيام من الاستلام، بشرط أن يكون المنتج بحالته الأصلية.');
    h += block('التوصيل', p.delivery, deliverySummary());
    h += '<div class="section" style="padding-top:0"><button class="btn wa" data-action="wa-support">' + ICON.wa + ' للاستفسار: واتساب ' + WHATSAPP_DISPLAY + '</button></div>';
    return h;
  }

  function viewAbout() {
    return '<div class="hero-panel"><h1>باب اليمن.. سوق اليمنيين من زمان</h1>' +
      '<p>من عبق الأسواق اليمنية القديمة.. إلى شاشة هاتفك.</p><div class="tagline">سوق يجمع كل شيء</div></div>' +
      '<div class="policy-block">' + ABOUT_TEXT.map(function (t) { return '<p style="margin-bottom:10px">' + esc(t) + '</p>'; }).join('') +
      '<p style="font-weight:700;color:var(--green-deep)">باب اليمن.. سوق اليمنيين من زمان.</p></div>' +
      '<div class="section" style="padding-top:0"><a class="btn ghost" href="#/merchants">صفحة التجار</a>' +
      '<div style="height:10px"></div><button class="btn wa" data-action="wa-support">' + ICON.wa + ' تواصل معنا</button></div>';
  }

  /* ====================== المتاجر (١.٣-draft7) ======================
     شاشة «المتاجر»: بطاقات المتاجر النشطة (شعار، اسم، مدينة، شارة توثيق،
     عدد المنتجات) — وتفتح شاشة المتجر بغلافه ونبذته وزر واتساب ومنتجاته
     في نفس شبكة الثلاثة. القائمة الفارغة تبقى هادئة وتدعو لفتح متجر. */
  function viewShops() {
    var l = merchants.slice();
    var h = '<div class="hero-panel"><h1>المتاجر</h1>' +
      '<p>متاجر يمنية تبيع داخل سوق باب اليمن — افتح المتجر، شوف منتجاته، وتواصل معه مباشرة.</p>' +
      '<div class="tagline">' + (l.length ? l.length + ' متجرًا في السوق' : 'سوق من متاجر يمنية') + '</div></div>';

    /* رأس الشاشة: مدخل «افتح متجرك» — ظاهر في الحالتين */
    h += '<div class="section" style="padding-top:0;padding-bottom:0"><div class="shop-cta">' +
      '<div class="tx"><b>عندك متجر؟</b><small>افتح متجرك في باب اليمن وابدأ تعرض منتجاتك.</small></div>' +
      '<a class="btn sm" href="#/open-shop">افتح متجرك</a></div></div>';

    if (!l.length) {
      return h + emptyState('🏪', 'ما فيه متاجر معروضة بعد',
        'أول متجر في السوق يمكن يكون متجرك: افتح متجرك ونجهّزه لك بالصور والأسعار، وبعدها يظهر هنا للمتسوقين.',
        '<a class="btn" href="#/open-shop" style="max-width:250px;margin:0 auto 8px">افتح متجرك</a>' +
        '<a class="btn ghost" href="#/home" style="max-width:250px;margin:0 auto">تصفّح المنتجات</a>');
    }

    h += '<div class="shops-list">' + l.map(function (m, i) {
      var n = num(m.productCount);
      if (!n && Array.isArray(m.products)) n = m.products.length;
      return '<a class="shop-card anim" style="--i:' + Math.min(8, i) + '" href="' + shopHref(m) + '">' +
        shopLogo(m, 'logo') +
        '<span class="tx"><span class="nm">' + esc(m.name || 'متجر') + verifiedMark(m) + '</span>' +
        '<span class="meta">' + (m.city ? esc(m.city) + ' · ' : '') + (n ? n + ' منتجًا' : 'منتجات قريبًا') + '</span></span>' +
        '<span class="chev">' + ICON.chev + '</span></a>';
    }).join('') + '</div>';
    return h;
  }

  /** يجلب بطاقة المتجر ومنتجاته مرة واحدة ويرسم عند الوصول (بلا وميض). */
  function loadShop(id) {
    if (!id) return;
    var rec = shopCache[id];
    if (rec && (rec.loading || (rec.at && Date.now() - rec.at < 60000))) return;
    var seed = rec || { merchant: findMerchant(id), products: [] };
    if (!hasServer()) {
      shopCache[id] = { at: Date.now(), loading: false, error: '', merchant: seed.merchant, products: productsOfMerchant(id) };
      return;
    }
    shopCache[id] = { loading: true, merchant: seed.merchant, products: seed.products || [] };
    render();          /* أظهر حالة التحميل فورًا */
    SBYApi.getMerchant(id).then(function (res) {
      if (!res || !res.merchant) console.debug && console.debug('sby: shop ' + id + ' غير متاح');
      shopCache[id] = {
        at: Date.now(), loading: false,
        error: (res && res.error) || '',
        merchant: (res && res.merchant) || seed.merchant,
        products: (res && res.products && res.products.length) ? res.products : productsOfMerchant(id)
      };
      var r = parseHash();
      if (r.name === 'shop' && r.id === id) render();
    });
  }
  function productsOfMerchant(id) {
    return products().filter(function (p) { return String(p.merchantId || '') === String(id); });
  }

  function viewShop(id) {
    var rec = shopCache[id] || {};
    var m = rec.merchant || findMerchant(id);
    if (rec.error && !m) {
      return emptyState('🏪', 'لم نجد هذا المتجر', 'يمكن أن يكون أُغلق أو تغيّر رابطه. جرّب قائمة المتاجر.',
        '<a class="btn" href="#/shops" style="max-width:230px;margin:0 auto">كل المتاجر</a>');
    }
    if (!m) {
      return '<div class="section" style="padding-top:16px"><div class="card" style="padding:18px;text-align:center">' +
        '<div class="small muted">نجيب بطاقة المتجر…</div></div></div>';
    }
    var list = (rec.products && rec.products.length) ? rec.products : productsOfMerchant(merchantIdOf(m));
    var cover = m.cover || m.coverImage || m.banner || '';
    var about = m.about || m.description || m.desc || '';
    var phone = m.phone || m.whatsapp || m.whatsApp || '';
    var n = num(m.productCount) || list.length;

    var h = '<div class="shop-hero">' +
      (cover ? '<div class="cover"><img data-img src="' + esc(absUrl(cover)) + '" alt=""></div>' : '<div class="cover grad"></div>') +
      '<div class="shop-id">' + shopLogo(m, 'logo lg') +
      '<div class="tx"><h1>' + esc(m.name || 'متجر') + '</h1>' +
      '<div class="row" style="gap:6px;flex-wrap:wrap">' + verifiedMark(m) +
      (m.city ? '<span class="small muted">' + esc(m.city) + '</span>' : '') +
      '<span class="small muted">· ' + n + ' منتجًا</span></div></div></div></div>';

    h += '<div class="section" style="padding-top:14px">' +
      (about ? '<div class="shop-about">' + esc(about) + '</div>' : '') +
      (phone ? '<a class="btn wa" href="' + esc(waChat(phone, 'السلام عليكم، وصلتكم من تطبيق سوق باب اليمن — استفسار عن منتجات متجر ' + (m.name || ''))) + '" target="_blank" rel="noopener">' + ICON.wa + ' واتساب المتجر · ' + esc(phone) + '</a>' : '') +
      '<div class="section-head" style="margin-top:16px"><h2>منتجات المتجر</h2><span class="small muted">' + list.length + ' منتجًا</span></div>' +
      (list.length
        ? '<div class="grid2">' + list.map(function (p, i) { return productCard(p, i); }).join('') + '</div>'
        : '<div class="note brown"><b>لا منتجات معروضة الآن</b>المتجر يجهّز منتجاته — راسله على واتساب إن أردت شيئًا محددًا.</div>') +
      '</div>';
    return h;
  }

  /* ------------------------ «افتح متجرك» ------------------------ */
  function viewOpenShop() {
    if (shopReq && shopReq.done) return merchantSuccess();
    var err = (shopReq && shopReq.notice) || '';
    var h = '<div class="hero-panel"><h1>افتح متجرك في باب اليمن</h1>' +
      '<p>عبّي البيانات ونرسلها للفريق. نتواصل معك على واتساب لتحديد سعر العرض ونسبة العمولة، ثم نجهّز متجرك بالصور والأسعار.</p>' +
      '<div class="tagline">متجرك يستحق أن يكون هنا</div></div>';

    if (err) h += '<div class="section" style="padding-top:0;padding-bottom:0"><div class="note ' + (err.kind === 'limit' ? 'green' : 'brown') + '"><b>' + esc(err.title) + '</b>' + esc(err.text) + '</div></div>';

    h += '<div class="section" style="padding-top:0"><form class="form" id="openShopForm" data-form="merchant-request" novalidate>' +
      fieldHtml('name', 'اسم المتجر', true, '<input name="name" maxlength="60" autocomplete="organization" placeholder="مثال: عسل اليمن">') +
      fieldHtml('phone', 'رقم واتساب', true, '<input name="phone" type="tel" inputmode="tel" dir="ltr" maxlength="17" autocomplete="tel" placeholder="77xxxxxxx">', 'نفس الرقم اللي نتواصل به معك على واتساب.') +
      fieldHtml('city', 'المدينة', true, '<input name="city" maxlength="40" autocomplete="address-level2" placeholder="صنعاء">') +
      fieldHtml('sells', 'إيش تبيع؟', true, '<input name="sells" maxlength="140" placeholder="عسل، بن، بخور، ملابس...">') +
      fieldHtml('note', 'ملاحظة (اختياري)', false, '<textarea name="note" maxlength="400" placeholder="أي شيء تحب نعرفه عن متجرك"></textarea>') +
      '<button class="btn" type="submit">أرسل الطلب</button>' +
      '<div class="small muted center" style="padding:10px 2px 0;line-height:1.8">بعد الإرسال نتواصل معك على واتساب لتحديد السعر ونسبة العمولة قبل ما يظهر متجرك.</div>' +
      '</form></div>';
    return h;
  }

  function fieldHtml(name, label, req, control, hint) {
    return '<div class="field" data-f="' + name + '"><label>' + esc(label) + (req ? ' <span class="req">*</span>' : '') + '</label>' +
      control + (hint ? '<div class="hint">' + esc(hint) + '</div>' : '') + '<div class="errmsg"></div></div>';
  }

  function merchantSuccess() {
    var b = (shopReq && shopReq.sent) || {};
    var text = 'السلام عليكم، أرسلت طلب فتح متجر في سوق باب اليمن.' +
      '\nاسم المتجر: ' + (b.name || '') +
      '\nرقم الواتساب: ' + (b.phone || '') +
      '\nالمدينة: ' + (b.city || '') +
      '\nإيش أبيع: ' + (b.sells || '') +
      (b.note ? '\nملاحظة: ' + b.note : '');
    return '<div class="ok-wrap">' +
      '<div class="ok-ic">' + ICON.check + '</div>' +
      '<h1>وصلنا طلبك</h1>' +
      '<p>سجّلنا طلب فتح متجر <b>' + esc(b.name || '') + '</b>' + (b.city ? ' في ' + esc(b.city) : '') + '.</p>' +
      '<div class="note green" style="text-align:start"><b>الخطوة الجاية</b>نتواصل معك على واتساب ' + esc(b.phone || '') + ' لنتفق على سعر العرض ونسبة العمولة، وبعدها نجهّز متجرك بالصور والأسعار ويظهر هنا للمتسوقين.</div>' +
      '<a class="btn wa" href="' + esc(waChat(WHATSAPP_NUMBER, text)) + '" target="_blank" rel="noopener">' + ICON.wa + ' أرسل التفاصيل على واتساب</a>' +
      '<div style="height:10px"></div>' +
      '<a class="btn ghost" href="#/shops">شوف المتاجر</a>' +
      '<div style="height:10px"></div>' +
      '<a class="btn ghost" href="#/home">رجوع للسوق</a>' +
      '</div>';
  }

  function submitMerchantRequest(form) {
    var body = {
      name: (form.querySelector('[name="name"]').value || '').trim(),
      phone: (form.querySelector('[name="phone"]').value || '').trim(),
      city: (form.querySelector('[name="city"]').value || '').trim(),
      sells: (form.querySelector('[name="sells"]').value || '').trim(),
      note: (form.querySelector('[name="note"]').value || '').trim()
    };
    var errs = {};
    if (body.name.length < 2) errs.name = 'اكتب اسم المتجر';
    var digits = waNumber(body.phone);
    if (!/^9677\d{8}$/.test(digits)) errs.phone = 'رقم واتساب يمني: 773201030 أو 0773201030 أو +967773201030';
    if (body.city.length < 2) errs.city = 'اكتب المدينة';
    if (body.sells.length < 2) errs.sells = 'اكتب إيش تبيع';
    if (!showFieldErrors(form, errs)) { showToast('راجع الحقول المطلوبة'); return; }
    if (!hasServer()) { showToast('الإرسال يحتاج اتصالًا بالإنترنت'); return; }
    if (body.note.length > 400) body.note = body.note.slice(0, 400);

    var btn = form.querySelector('button[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'جارٍ الإرسال…'; }
    SBYApi.createMerchantRequest(body).then(function (res) {
      if (btn) { btn.disabled = false; btn.textContent = 'أرسل الطلب'; }
      if (res && res.status === 201) {
        shopReq = { done: true, sent: body };
        render();
        window.scrollTo(0, 0);
        showToast('وصلنا طلبك ✓');
        return;
      }
      if (res && res.status === 429) {
        shopReq = shopReq || {};
        shopReq.notice = { kind: 'limit', title: 'وصلتنا طلبات كثيرة من نفس الجهاز', text: 'خلّنا نراجعها أولًا. جرّب الإرسال بعد ساعة، أو راسلنا على واتساب ' + WHATSAPP_DISPLAY + ' ونكمّل معك من هناك.' };
        render(); window.scrollTo(0, 0);
        return;
      }
      if (res && res.status === 422) {
        var e = (res.data && res.data.errors) || [];
        var map = {};
        e.forEach(function (msg) {
          var f = fieldFromApiError(msg);
          if (f && !map[f]) map[f] = msg;
        });
        showFieldErrors(document.getElementById('openShopForm'), map);
        showToast((e[0] || 'راجع البيانات') + '');
        return;
      }
      showToast((res && res.message) || 'تعذّر إرسال الطلب — جرّب مرة أخرى');
    });
  }

  function fieldFromApiError(msg) {
    var s = String(msg || '');
    if (/الاسم|اسم المتجر/.test(s)) return 'name';
    if (/المدينة|مدينة/.test(s)) return 'city';
    if (/تبيع|ماذا/.test(s)) return 'sells';
    if (/ملاحظة/.test(s)) return 'note';
    if (/رقم|هاتف|جوال|واتساب/.test(s)) return 'phone';
    return '';
  }

  /** يرسم رسائل الحقول ويعيد false إن وجد خطأً. */
  function showFieldErrors(form, errs) {
    if (!form) return true;
    var any = false;
    Array.prototype.forEach.call(form.querySelectorAll('.field'), function (fd) {
      var key = fd.getAttribute('data-f');
      var box = fd.querySelector('.errmsg');
      var msg = errs && errs[key];
      if (msg) { fd.classList.add('err'); if (box) box.textContent = msg; any = true; }
      else { fd.classList.remove('err'); if (box) box.textContent = ''; }
    });
    return !any;
  }

  function viewMerchants() {
    return '<div class="hero-panel"><h1>تاجر أو صاحب مشروع؟<br>مكانك في باب اليمن!</h1>' +
      '<p>' + esc(MERCHANTS_TEXT[0]) + '</p><div class="tagline">متجرك يستحق أن يكون هنا</div></div>' +
      '<div class="policy-block"><h3><span class="dot"></span>لماذا باب اليمن؟</h3>' +
      '<p>سوق يجمع البائعين والمشترين في مكان واحد، وواجهة عربية تُقرأ بسهولة من أول نظرة.</p></div>' +
      '<div class="policy-block"><h3><span class="dot"></span>كيف أبدأ؟</h3>' +
      '<p>راسلنا على واتساب ' + WHATSAPP_DISPLAY + ' ونرتّب لك عرض منتجاتك: نضيف صورك وأسعارك وبياناتك، ثم تظهر منتجاتك للمتسوقين.</p></div>' +
      '<div class="section" style="padding-top:0"><a class="btn" href="#/open-shop">' + ICON.plus + ' افتح متجرك الآن</a>' +
      '<div style="height:10px"></div><a class="btn wa" href="' + esc(waChat(WHATSAPP_NUMBER, 'السلام عليكم، أريد فتح متجر في سوق باب اليمن.')) + '" target="_blank" rel="noopener">' + ICON.wa + ' تواصل معنا</a>' +
      '<div style="height:10px"></div><a class="btn ghost" href="#/shops">المتاجر</a></div>';
  }

  /* --------------------------- مساعد السوق --------------------------- */
  var GUIDE_CHIPS = [
    'أبحث عن هدية للوالد',
    'عسل أو بن يمني',
    'بخور وعطور',
    'شي بأقل من ١٠ آلاف',
    'احتياجات البيت',
    'أجهزة وإلكترونيات'
  ];

  function viewGuide() {
    var h = '<div class="guide-wrap">' +
      '<div class="guide-intro"><b>مساعد السوق</b><p>إيش تدور عليه اليوم؟ اكتب طلبك أو اختر سؤالًا جاهزًا، ونعرض لك منتجات مناسبة بأسعارها الحقيقية.</p></div>' +
      '<div class="chips">' + GUIDE_CHIPS.map(function (q) {
        return '<button class="chip-btn" data-action="guide-chip" data-q="' + esc(q) + '">' + esc(q) + '</button>';
      }).join('') + '</div>' +
      '<form class="guide-form" data-form="guide"><div class="box">' +
      '<textarea name="q" id="guide-q" maxlength="300" placeholder="مثال: أبي عطر بخور هدية.. وكم يوصل؟">' + esc((guideState && guideState.question) || '') + '</textarea>' +
      '<button type="submit" aria-label="اسأل المساعد">' + ICON.send + '</button></div></form>' +
      '<div class="guide-answer" id="guideAnswer">' + guideAnswerHtml() + '</div>' +
      '</div>';
    return h;
  }

  function guideAnswerHtml() {
    if (!guideState) return '';
    if (guideState.loading) {
      return '<div class="guide-fallback">المساعد يراجع السوق الآن…</div>';
    }
    if (!guideState.ok) {
      return '<div class="guide-fallback">المساعد مشغول حاليًا ولا يستطيع الرد الآن. ما مشكلة — تصفّح الأقسام أو ابحث بالكلمة، وإذا احتجت مساعدة راسلنا على واتساب ' + WHATSAPP_DISPLAY + '.<div style="margin-top:10px"><a class="btn ghost sm" href="#/categories">تصفّح الأقسام</a></div></div>';
    }
    var a = guideState.answer || {};
    var list = Array.isArray(a.products) ? a.products : [];
    var h = '<div class="intro">' + esc(a.intro || 'هذه أقرب خيارات في السوق لطلبك.') + '</div>';
    if (list.length) {
      h += list.map(function (p, i) {
        var reasons = (p.reasons || []).map(function (r) { return '<i>' + esc(r) + '</i>'; }).join('');
        return '<div class="guide-prod anim" style="--i:' + i + '">' +
          '<img data-img src="' + esc(absUrl(p.image) || productImage({ catId: p.category, name: p.name })) + '" alt="">' +
          '<div class="tx"><div class="nm">' + esc(p.name) + '</div>' +
          (p.unit ? '<div class="small muted">' + esc(p.unit) + '</div>' : '') +
          '<div class="rs">' + reasons + '</div>' +
          '<div class="row" style="margin-top:6px;gap:10px"><span class="pr">' + money(p.price) + '</span>' +
          '<a class="btn sm ghost" href="#/p/' + encodeURIComponent(p.id) + '">التفاصيل</a></div></div></div>';
      }).join('');
    } else {
      h += '<div class="guide-fallback">لم أجد منتجًا مطابقًا تمامًا. جرّب كلمة أبسط مثل «عسل» أو «بخور».</div>';
    }
    if (a.delivery && (a.delivery.days || a.delivery.note)) {
      h += '<div class="guide-note">' + (a.delivery.days ? 'التوصيل حوالي ' + a.delivery.days + ' أيام عمل.' : esc(a.delivery.note || '')) + '</div>';
    }
    if (a.fees && a.fees.note) h += '<div class="guide-note">' + esc(a.fees.note) + '</div>';
    h += '<div class="guide-note">الأسعار بالريال اليمني وتُحدَّث من المتجر.</div>';
    return h;
  }

  function askGuide(question) {
    var q = String(question || '').trim();
    if (!q) { showToast('اكتب سؤالك أولًا'); return; }
    if (!hasServer()) {
      guideState = { ok: false, question: q };
      renderGuide();
      return;
    }
    guideState = { loading: true, question: q };
    renderGuide();
    SBYApi.askGuide(q).then(function (res) {
      guideState = { ok: !!res.ok, answer: res.answer, question: q, message: res.message };
      renderGuide();
    }).catch(function () {
      guideState = { ok: false, question: q };
      renderGuide();
    });
  }
  function renderGuide() {
    var box = document.getElementById('guideAnswer');
    if (!box) { render(); return; }
    box.innerHTML = guideAnswerHtml();
    wireImages();
  }

  /* --------------------------- هوية المتجر --------------------------- */
  var PALETTE = [
    { c: '#6B4226', n: 'بنّي القهوة', u: 'المهيمن — التدرّج والأزرار' },
    { c: '#3F7D5A', n: 'أخضر المرعى', u: 'شريك التدرّج والضغط' },
    { c: '#D9A03C', n: 'عسلي', u: 'تمييز فقط' },
    { c: '#FBF6EF', n: 'كريمي', u: 'خلفية الصفحات' },
    { c: '#2B1F17', n: 'حبري', u: 'النصوص' },
    { c: '#7A6A5F', n: 'رمادي دافئ', u: 'نص ثانوي' }
  ];

  function viewBrand() {
    var cs = categories();
    var h = '<div class="brand-hero"><div class="lock">' + logoMark() +
      '<div class="wm">سوق باب اليمن</div><div class="tg">سوق اليمنيين من زمان</div></div></div>';
    h += '<div class="brand-block"><h3>الشعار</h3><p class="sub">الشعار المعتمد: بوابة السوق اليمني بالزمردي والكريمي ولمسات ذهبية، وعليه العبارة «سوق اليمنيين من زمان».</p>' +
      '<ul class="rule-list"><li>البوابة = «باب اليمن»، رمز السوق اليمني القديم.</li>' +
      '<li>الكريمي = البيت الذي يصل إليه الطلب والضيافة اليمنية.</li>' +
      '<li>الذهبي = حدّ البوابة ولمسة الدفء.</li>' +
      '<li>أُنتجت منه الأيقونة لكل الكثافات (٤٨–١٩٢) والأيقونة التكيّفية.</li></ul></div>';
    h += '<div class="brand-block"><h3>الألوان</h3><p class="sub">بنّي القهوة مهيمن في تدرّج مع أخضر المرعى، والعسلي للتمييز فقط، والبطاقات بيضاء بين المساحات الملوّنة.</p>' +
      '<div class="palette">' + PALETTE.map(function (p) {
        return '<div class="sw"><i style="background:' + p.c + '"></i><b>' + esc(p.n) + '</b><small>' + esc(p.c) + '</small></div>';
      }).join('') + '</div></div>';
    h += '<div class="brand-block"><h3>الخط</h3><p class="sub">خط واحد فقط: Noto Kufi Arabic في كل الشاشات — العناوين والأسعار عريضة، والنصوص عادية.</p>' +
      '<div style="font-size:20px;font-weight:700">سوق باب اليمن · عسل سدر حضرموتي</div>' +
      '<div style="font-size:14px;font-weight:400;line-height:1.9;margin-top:6px">عسل سدر طبيعي من مناطق حضرموت، كثيف ورائحته قوية، يُعبأ يدويًا في برطمان زجاجي محكم.</div></div>';
    h += '<div class="brand-block"><h3>أقسام السوق (' + cs.length + ')</h3>' +
      cs.map(function (c) {
        return '<div class="cat-reason"><span class="ic" style="background:' + esc(c.color || '#6B4226') + '18;color:' + esc(c.color || '#6B4226') + '">' + esc(c.icon || '🛍') + '</span>' +
          '<div><b>' + esc(c.name) + '</b><small>' + esc(c.why || '') + '</small></div></div>';
      }).join('') + '</div>';
    return h;
  }

  /* ----------------------------- الإدارة ----------------------------- */
  var SWATCHES = ['#6B4226', '#7C5233', '#3F7D5A', '#2E5E44', '#D9A03C', '#B5812A', '#A8552F', '#5C6B8A', '#6B2B4A', '#2C4A6E'];

  function viewAdmin(r) {
    var tab = r.tab || 'products';
    var h = '<div class="admin-head"><button class="icon-btn" data-action="back">' + ICON.back + '</button>' +
      '<b style="flex:1">إدارة المتجر</b><span class="small" style="opacity:.7">' + (hasServer() ? 'خادم' : 'محلي') + '</span></div>' +
      '<div class="admin-tabs"><a href="#/admin/products" class="' + (tab === 'products' ? 'on' : '') + '">المنتجات (' + products().length + ')</a>' +
      '<a href="#/admin/cats" class="' + (tab === 'cats' ? 'on' : '') + '">الأقسام (' + categories().length + ')</a>' +
      '<a href="#/admin/backup" class="' + (tab === 'backup' ? 'on' : '') + '">نسخ احتياطي</a>' +
      '<a href="#/admin/server" class="' + (tab === 'server' ? 'on' : '') + '">الخادم</a>' +
      '<a href="#/brand">الهوية</a><a href="#/home">المتجر</a></div>';
    if (tab === 'product') return h + viewAdminProductForm(r.item);
    if (tab === 'cats') return h + viewAdminCats();
    if (tab === 'backup') return h + viewAdminBackup();
    if (tab === 'server') return h + viewAdminServer();
    return h + viewAdminProducts();
  }

  function viewAdminServer() {
    var cur = serverUrl();
    var info = serverInfo;
    var stateText = info
      ? (info.ok ? 'متصل ✓ — الكتالوج ' + info.products + ' منتجًا · نسخة ' + info.version : 'تعذّر الاتصال: ' + info.message)
      : (cur ? 'لم يُختبر بعد' : 'يعمل على العنوان الافتراضي: ' + DEFAULT_SERVER);
    return '<div class="section" style="padding-top:12px">' +
      '<div class="note" style="margin-top:0"><b>عنوان الخادم</b>العنوان الافتراضي هو خادم المتجر الحالي. اترك الحقل فارغًا لاستخدامه، أو اكتب عنوانًا آخر.' +
      ' لا حاجة لبناء نسخة جديدة من التطبيق.</div>' +
      '<form class="form" data-form="server" novalidate>' +
      '<div class="field"><label>عنوان الخادم (URL)</label>' +
      '<input name="serverUrl" id="srv-url" dir="ltr" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" ' +
      'placeholder="' + esc(DEFAULT_SERVER) + '" value="' + esc(cur) + '">' +
      '<div class="hint">الافتراضي: ' + esc(DEFAULT_SERVER) + '</div></div>' +
      '<div class="row"><button class="btn" type="submit" style="flex:1">حفظ</button>' +
      '<button class="btn ghost" type="button" data-action="server-suggest" style="flex:1">استخدم الافتراضي</button></div>' +
      '<div style="height:10px"></div>' +
      '<div class="row"><button class="btn ghost" type="button" data-action="server-test" style="flex:1">اختبار الاتصال</button>' +
      '<button class="btn ghost" type="button" data-action="server-clear" style="flex:1">إفراغ</button></div></form>' +
      '<div class="note green" id="serverStatus" style="margin-top:14px">' + esc(stateText) + '</div>' +
      '<div class="small muted" style="line-height:2">' +
      '• الكتالوج من <span dir="ltr">GET /api/catalog</span> بعد فحص <span dir="ltr">/api/catalog/meta</span> بـETag.<br>' +
      '• الشرائح من <span dir="ltr">GET /api/slides</span> (موضعان: أعلى ووسط).<br>' +
      '• الجملة من <span dir="ltr">GET /api/wholesale</span>، والسياسات من <span dir="ltr">GET /api/policies</span>.<br>' +
      '• الطلبات إلى <span dir="ltr">POST /api/orders</span> مع طريقة الدفع ومرجع التحويل.<br>' +
      '• المساعد من <span dir="ltr">POST /api/guide/ask</span>.<br>' +
      '• إن تعذّر الاتصال يرجع التطبيق لآخر نسخة مخزّنة على الجهاز.</div>' +
      '<div class="small muted center" style="padding:14px 0 26px">الإعداد يُحفظ على هذا الجهاز فقط</div></div>';
  }

  function setServerStatus(text) {
    var el = document.getElementById('serverStatus');
    if (el) el.textContent = text;
  }

  function testServer() {
    var input = document.getElementById('srv-url');
    var url = input ? input.value.trim() : serverUrl();
    var prev = serverUrl();
    if (!url) url = DEFAULT_SERVER;
    setServerStatus('جارٍ الاختبار…');
    setServerUrl(url);
    SBYApi.health().then(function (res) {
      if (!res.ok) {
        setServerUrl(prev);
        setServerStatus('تعذّر الاتصال: ' + res.message);
        return;
      }
      SBYApi.getCatalog({ force: true }).then(function (cat) {
        if (cat && cat.catalog) {
          setServerStatus('متصل ✓ — ' + res.ms + ' مللي ثانية · ' + (cat.catalog.products || []).length + ' منتجًا و' + (cat.catalog.categories || []).length + ' أقسام');
        } else {
          setServerStatus('اتصل بالخادم ✓ لكن الكتالوج غير متاح: ' + ((cat && cat.error) || 'ردّ غير مفهوم'));
        }
        setServerUrl(prev);
      });
    });
  }

  function adminRow(p) {
    return '<div class="admin-row"><img data-img src="' + esc(productImage(p)) + '" alt="">' +
      '<div class="nm">' + esc(p.name) + '<small>' + esc(catName(p.catId)) + ' · ' + money(p.price) + (discountOf(p) ? ' · عرض' : '') + '</small></div>' +
      '<button class="mini" data-action="admin-edit" data-pid="' + esc(p.id) + '">' + ICON.edit + '</button>' +
      '<button class="mini del" data-action="admin-del" data-pid="' + esc(p.id) + '">' + ICON.trash + '</button></div>';
  }

  function viewAdminProducts() {
    var q = adminQ.toLowerCase();
    var list = products().filter(function (p) { return !q || (p.name + ' ' + catName(p.catId)).toLowerCase().indexOf(q) >= 0; });
    var h = '<div class="section" style="padding-top:12px">' +
      '<button class="btn" data-action="admin-new" style="margin-bottom:12px">' + ICON.plus + ' إضافة منتج جديد</button>' +
      '<div class="searchbar" style="background:#fff;border:1.5px solid var(--line);margin-bottom:12px">' + ICON.search +
      '<input id="adminq" placeholder="فلترة المنتجات" value="' + esc(adminQ) + '"></div>' +
      '<div id="adminList">' + list.map(adminRow).join('') + '</div>';
    if (!list.length) h += emptyState('🔎', 'لا منتجات مطابقة', 'جرّب كلمة أخرى في الفلترة.');
    h += '<div class="small muted center" style="padding:14px 0 26px">التغييرات تُحفظ على هذا الجهاز فقط</div></div>';
    return h;
  }

  function viewAdminProductForm(id) {
    var p = id && id !== 'new' ? findProduct(id) : null;
    editId = p ? p.id : null;
    var cs = categories();
    var h = '<form class="form" data-form="product">' +
      '<div class="field"><label>اسم المنتج <span class="req">*</span></label><input name="name" value="' + esc(p ? p.name : '') + '" placeholder="مثال: عسل سدر حضرموتي"><div class="errmsg">اكتب اسم المنتج</div></div>' +
      '<div class="field"><label>القسم <span class="req">*</span></label><select name="catId">' +
      cs.map(function (c) { return '<option value="' + esc(c.id) + '"' + (p && p.catId === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') +
      '</select><div class="errmsg">اختر قسمًا</div></div>' +
      '<div class="row"><div class="field" style="flex:1"><label>السعر (ر.ي) <span class="req">*</span></label>' +
      '<input name="price" type="number" inputmode="numeric" min="0" step="1" value="' + (p ? p.price : '') + '" placeholder="0"><div class="errmsg">سعر غير صحيح</div></div>' +
      '<div class="field" style="flex:1"><label>السعر قبل الخصم</label><input name="oldPrice" type="number" inputmode="numeric" min="0" step="1" value="' + (p && p.oldPrice ? p.oldPrice : '') + '" placeholder="اختياري"></div></div>' +
      '<div class="row"><div class="field" style="flex:1"><label>التقييم (٠–٥)</label><input name="rating" type="number" inputmode="decimal" min="0" max="5" step="0.1" value="' + (p ? (p.rating || '') : '') + '"></div>' +
      '<div class="field" style="flex:1"><label>عدد التقييمات</label><input name="reviews" type="number" inputmode="numeric" min="0" step="1" value="' + (p && p.reviews ? p.reviews : '') + '"></div></div>' +
      '<div class="field"><label>الوحدة / الحجم</label><input name="unit" value="' + esc(p ? (p.unit || '') : '') + '" placeholder="مثال: ٥٠٠ جرام"></div>' +
      '<div class="field"><label>الوصف</label><textarea name="desc" placeholder="وصف مختصر للمنتج">' + esc(p ? (p.desc || '') : '') + '</textarea></div>' +
      '<div class="field"><label>لون صورة المنتج المؤقتة</label><div class="swatches">' +
      SWATCHES.map(function (c) { return '<button type="button" class="swatch ' + (p && p.color === c ? 'on' : '') + '" style="background:' + c + '" data-action="pick-color" data-color="' + c + '"></button>'; }).join('') +
      '</div><input type="hidden" name="color" value="' + esc(p ? (p.color || SWATCHES[0]) : SWATCHES[0]) + '"><div class="hint">تُستخدم صورة القسم المحزومة إن لم توجد صورة.</div></div>' +
      '<label class="check"><input type="checkbox" name="featured"' + (p && p.featured ? ' checked' : '') + '> إظهار في «اختيارات باب اليمن»</label>' +
      '<label class="check"><input type="checkbox" name="deal"' + (p && p.deal ? ' checked' : '') + '> إظهار في «لقطة السوق»</label>' +
      '<button class="btn" type="submit" style="margin-top:6px">' + (p ? 'حفظ التعديلات' : 'إضافة المنتج') + '</button>' +
      '<div style="height:10px"></div><a class="btn ghost" href="#/admin/products">إلغاء</a></form>';
    return h;
  }

  function saveProduct(form) {
    function v(n) { var el = form.querySelector('[name="' + n + '"]'); return el ? el.value : ''; }
    var name = v('name').trim(), price = num(v('price')), ok = true;
    function mark(fn, good) {
      var el = form.querySelector('[name="' + fn + '"]'); if (!el) return;
      var f = el.closest('.field');
      if (f) { if (good) f.classList.remove('err'); else { f.classList.add('err'); ok = false; } }
    }
    mark('name', name.length >= 2); mark('price', price > 0);
    if (!ok) { showToast('راجع اسم المنتج والسعر'); return; }
    var data = {
      name: name, catId: v('catId'), price: price, oldPrice: num(v('oldPrice')),
      rating: Math.max(0, Math.min(5, num(v('rating')))), reviews: num(v('reviews')),
      unit: v('unit').trim(), desc: v('desc').trim(), color: v('color') || SWATCHES[0],
      featured: !!form.querySelector('[name="featured"]').checked,
      deal: !!form.querySelector('[name="deal"]').checked
    };
    if (data.oldPrice && data.oldPrice <= data.price) data.oldPrice = 0;
    if (editId) { var p = findProduct(editId); if (p) for (var k in data) p[k] = data[k]; }
    else { data.id = uid('p'); catalog.products.unshift(data); }
    saveCatalog(); editId = null; adminQ = '';
    go('#/admin/products'); render(); showToast('تم الحفظ ✓');
  }

  function viewAdminCats() {
    var h = '<div class="section" style="padding-top:12px">' +
      '<form class="card" data-form="category" style="padding:13px;margin-bottom:14px">' +
      '<div class="field"><label>قسم جديد</label><input name="name" placeholder="اسم القسم بالعربية"><div class="errmsg">اكتب اسم القسم</div></div>' +
      '<div class="row"><div class="field" style="flex:1;margin-bottom:0"><label>الرمز</label><input name="icon" value="🛍" maxlength="4"></div>' +
      '<div class="field" style="flex:1;margin-bottom:0"><label>اللون</label><div class="swatches">' +
      SWATCHES.slice(0, 5).map(function (c, i) { return '<button type="button" class="swatch ' + (i === 0 ? 'on' : '') + '" style="background:' + c + '" data-action="pick-cat-color" data-color="' + c + '"></button>'; }).join('') +
      '</div><input type="hidden" name="color" value="' + SWATCHES[0] + '"></div></div>' +
      '<button class="btn sm" type="submit" style="margin-top:10px">إضافة القسم</button></form>' +
      categories().map(function (c) {
        var n = products().filter(function (p) { return p.catId === c.id; }).length;
        return '<div class="admin-row"><div class="mini" style="background:' + esc(c.color || '#6B4226') + '18;font-size:18px">' + esc(c.icon || '🛍') + '</div>' +
          '<div class="nm">' + esc(c.name) + '<small>' + n + ' منتج</small></div>' +
          '<button class="mini del" data-action="admin-cat-del" data-cid="' + esc(c.id) + '">' + ICON.trash + '</button></div>';
      }).join('') +
      '<div class="small muted center" style="padding:14px 0 26px">لا يمكن حذف قسم يحتوي على منتجات</div></div>';
    return h;
  }

  function saveCategory(form) {
    var name = form.querySelector('[name="name"]').value.trim();
    if (name.length < 2) { form.querySelector('.field').classList.add('err'); showToast('اكتب اسم القسم'); return; }
    catalog.categories.push({
      id: uid('c'), name: name,
      icon: form.querySelector('[name="icon"]').value.trim() || '🛍',
      color: form.querySelector('[name="color"]').value || SWATCHES[0],
      why: ''
    });
    saveCatalog(); go('#/admin/cats'); render(); showToast('تمت إضافة القسم ✓');
  }

  function viewAdminBackup() {
    return '<div class="section" style="padding-top:12px">' +
      '<div class="note" style="margin-top:0"><b>نسخة احتياطية</b>انسخ النص واحفظه في ملاحظة، أو الصقه هنا لاستعادة المنتجات والطلبات على جهاز آخر.</div>' +
      '<div class="field"><label>بيانات المتجر (JSON)</label><textarea id="backupText" style="min-height:150px;font-size:11px;direction:ltr;text-align:left"></textarea></div>' +
      '<div class="row"><button class="btn ghost" data-action="backup-export">تصدير</button><button class="btn" data-action="backup-import">استيراد</button></div>' +
      '<div style="height:10px"></div><button class="btn danger" data-action="backup-reset">استعادة الكتالوج الأولي</button>' +
      '<div class="small muted center" style="padding:14px 0 26px">الاستعادة تُرجع الكتالوج المحزوم في التطبيق</div></div>';
  }

  /* ----------------------------- واتساب ----------------------------- */
  function payLabelOf(o) {
    if (o.paymentLabel) return o.paymentLabel;
    return o.paymentMethod === 'wallet' ? 'تحويل إلى محفظة' : 'الدفع عند الاستلام';
  }
  function whatsappText(o) {
    var L = [];
    L.push('*طلب جديد — سوق باب اليمن*');
    L.push('رقم الطلب: ' + o.no);
    L.push('التاريخ: ' + fmtDate(o.at));
    L.push('');
    L.push('*بيانات العميل*');
    L.push('الاسم: ' + o.customer.name);
    L.push('الهاتف: ' + o.customer.phone);
    L.push('المحافظة: ' + o.customer.city + (o.customer.area ? ' — ' + o.customer.area : ''));
    L.push('العنوان: ' + o.customer.address);
    if (o.customer.notes) L.push('ملاحظات: ' + o.customer.notes);
    L.push('');
    L.push('*المنتجات*');
    o.items.forEach(function (it) {
      L.push('• ' + it.name + (it.unit ? ' (' + it.unit + ')' : '') + ' × ' + it.qty + ' = ' + money(it.price * it.qty) + (it.wholesale ? ' [جملة]' : ''));
    });
    L.push('');
    L.push('الإجمالي: ' + money(o.total));
    L.push('طريقة الدفع: ' + payLabelOf(o));
    if (o.paymentMethod === 'wallet') L.push('مرجع التحويل: ' + (o.transferRef || 'لم يُذكر'));
    if (o.deliveryDays) L.push('مدة التوصيل: ' + o.deliveryDays + ' أيام عمل');
    return L.join('\n');
  }
  function openWhatsApp(text) {
    var url = 'https://wa.me/' + WHATSAPP_NUMBER + '?text=' + encodeURIComponent(text);
    try {
      if (window.AndroidApp && typeof window.AndroidApp.openUrl === 'function') window.AndroidApp.openUrl(url);
      else window.open(url, '_blank');
    } catch (e) { showToast('تعذّر فتح واتساب'); }
  }
  function sendOrderOnWhatsApp(no) { var o = findOrder(no); if (o) openWhatsApp(whatsappText(o)); }

  /* ------------------------------ معرض المنتج ------------------------------ */
  var galCleanup = null;
  function unmountGallery() {
    if (galCleanup) { try { galCleanup(); } catch (e) {} galCleanup = null; }
  }
  function mountGallery() {
    unmountGallery();
    var root = document.querySelector('[data-gal]');
    if (!root) return;
    var track = root.querySelector('[data-gtrack]');
    if (!track) return;
    var dots = root.querySelector('[data-gdots]');
    var cnt = root.querySelector('[data-gcount]');
    function index() {
      var w = track.clientWidth || 1;
      return Math.min(track.children.length - 1, Math.round(Math.abs(track.scrollLeft) / w));
    }
    function paint() {
      var i = index(), n = track.children.length;
      if (dots) for (var k = 0; k < dots.children.length; k++) dots.children[k].className = (k === i ? 'on' : '');
      if (cnt) cnt.textContent = (i + 1) + ' / ' + n;
      var th = document.querySelectorAll('[data-gthumbs] button');
      for (var j = 0; j < th.length; j++) th[j].className = (j === i ? 'on' : '');
    }
    function onScroll() { paint(); }
    track.addEventListener('scroll', onScroll, { passive: true });
    galCleanup = function () { track.removeEventListener('scroll', onScroll); };
    paint();
  }
  function galleryTo(i) {
    var track = document.querySelector('[data-gtrack]');
    if (!track) return;
    var slide = track.children[i];
    if (!slide) return;
    var quietMode = reduced();
    try {
      if (quietMode) track.scrollLeft = -i * (track.clientWidth || 1);
      else slide.scrollIntoView({ inline: 'start', block: 'nearest', behavior: 'smooth' });
    } catch (e) { track.scrollLeft = -i * (track.clientWidth || 1); }
    var dots = document.querySelectorAll('[data-gdots] i');
    for (var k = 0; k < dots.length; k++) dots[k].className = (k === i ? 'on' : '');
    var th = document.querySelectorAll('[data-gthumbs] button');
    for (var j = 0; j < th.length; j++) th[j].className = (j === i ? 'on' : '');
    var cnt = document.querySelector('[data-gcount]');
    if (cnt) cnt.textContent = (i + 1) + ' / ' + track.children.length;
  }

  /* ------------------- طلب منتج واحد على واتساب (رسالة عربية) ------------------- */
  function orderOnWhatsApp(pid) {
    var p = findProduct(pid);
    if (!p) return;
    var qty = detailQty || 1;
    var L = [];
    L.push('مرحبًا سوق باب اليمن');
    L.push('أرغب في طلب هذا المنتج:');
    L.push('• ' + p.name + (p.unit ? ' (' + p.unit + ')' : '') + ' × ' + qty);
    L.push('السعر: ' + money(num(p.price) * qty));
    L.push((serverUrl() || DEFAULT_SERVER) + '/#/p/' + encodeURIComponent(p.id));
    openWhatsApp(L.join('\n'));
  }

    /* ------------------- مشاركة المنتج + عارض الصور (١.٣-draft11) ------------------- */
  var shareText = '';
  var lbImgs = [], lbIndex = 0;
  function productLink(p) {
    return (serverUrl() || DEFAULT_SERVER) + '/#/p/' + encodeURIComponent(p.id);
  }
  function shareBtn(p) {
    return '<button class="fav-lg share-lg" data-action="share-product" data-pid="' + esc(p.id) + '" aria-label="مشاركة المنتج">' + ICON.share + '</button>';
  }
  function shareProduct(pid) {
    var p = findProduct(pid);
    if (!p) return;
    var d = discountOf(p), link = productLink(p);
    var priceLine = money(p.price) + (d ? ' بدلاً من ' + money(p.oldPrice) : '');
    shareText = p.name + '\nالسعر: ' + priceLine + '\n' + link;
    if (navigator.share) {
      try {
        var pr = navigator.share({ title: p.name, text: p.name + ' — ' + priceLine, url: link });
        if (pr && pr.catch) pr.catch(function () {});
        return;
      } catch (e) {}
    }
    /* بديل على الأجهزة التي لا تدعم المشاركة الأصلية: نسخ الرابط أو واتساب */
    var m = document.getElementById('modal');
    if (!m) { openShareWhatsApp(); return; }
    m.innerHTML = '<div class="sheet fade share-sheet"><h3>مشاركة المنتج</h3>' +
      '<p class="small muted">' + esc(p.name) + ' — ' + esc(priceLine) + '</p>' +
      '<div class="sh-link" dir="ltr">' + esc(link) + '</div>' +
      '<div class="row"><button class="btn ghost" data-action="share-copy">نسخ الرابط</button>' +
      '<button class="btn wa" data-action="share-wa">' + ICON.wa + ' مشاركة على واتساب</button></div>' +
      '<button class="btn ghost" data-action="modal-cancel" style="margin-top:8px">إغلاق</button></div>';
    m.hidden = false;
  }
  function copyShareText() {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(shareText);
      else {
        var ta = document.createElement('textarea'); ta.value = shareText; document.body.appendChild(ta); ta.select();
        document.execCommand('copy'); document.body.removeChild(ta);
      }
      showToast('تم نسخ رابط المنتج ✓');
    } catch (e) { showToast('تعذّر النسخ'); }
    closeModal();
  }
  function openShareWhatsApp() {
    closeModal();
    var url = 'https://wa.me/?text=' + encodeURIComponent(shareText);
    try {
      if (window.AndroidApp && typeof window.AndroidApp.openUrl === 'function') window.AndroidApp.openUrl(url);
      else window.open(url, '_blank');
    } catch (e) { showToast('تعذّر فتح واتساب'); }
  }
  function lbEnsure() {
    var el = document.getElementById('lightbox');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'lightbox'; el.className = 'lb'; el.hidden = true;
    el.innerHTML = '<button class="lb-x" data-action="lb-close" aria-label="إغلاق">✕</button>' +
      '<button class="lb-nav prev" data-action="lb-step" data-d="-1" aria-label="السابق">' + ICON.chev + '</button>' +
      '<img class="lb-img" alt="">' +
      '<button class="lb-nav next" data-action="lb-step" data-d="1" aria-label="التالي">' + ICON.chev + '</button>' +
      '<span class="lb-count" dir="ltr"></span>';
    document.body.appendChild(el);
    el.addEventListener('click', function (e) { if (e.target === el) closeLightbox(); });
    return el;
  }
  function openLightbox(i) {
    var imgs = document.querySelectorAll('[data-gal] .gal-slide img');
    lbImgs = [];
    for (var k = 0; k < imgs.length; k++) lbImgs.push(imgs[k].currentSrc || imgs[k].src);
    if (!lbImgs.length) return;
    lbIndex = Math.max(0, Math.min(lbImgs.length - 1, i || 0));
    lbEnsure().hidden = false;
    document.body.classList.add('lb-open');
    lbPaint();
  }
  function lbPaint() {
    var el = document.getElementById('lightbox');
    if (!el || el.hidden) return;
    var img = el.querySelector('.lb-img'); img.src = lbImgs[lbIndex]; img.alt = '';
    el.querySelector('.lb-count').textContent = (lbIndex + 1) + ' / ' + lbImgs.length;
    el.querySelector('.lb-nav.prev').style.visibility = lbIndex > 0 ? 'visible' : 'hidden';
    el.querySelector('.lb-nav.next').style.visibility = lbIndex < lbImgs.length - 1 ? 'visible' : 'hidden';
  }
  function stepLightbox(d) {
    if (!lbImgs.length) return;
    lbIndex = Math.max(0, Math.min(lbImgs.length - 1, lbIndex + d));
    lbPaint();
  }
  function closeLightbox() {
    var el = document.getElementById('lightbox');
    if (!el) return;
    el.hidden = true;
    try { document.body.classList.remove('lb-open'); } catch (e) {}
    lbImgs = [];
  }

/* -------------------------- الرسم والتفويض -------------------------- */
  function wireImages() {
    var imgs = document.querySelectorAll('img[data-img]');
    for (var i = 0; i < imgs.length; i++) {
      (function (img) {
        var box = img.parentNode;
        function done() { img.classList.add('ready'); if (box && box.classList) box.classList.remove('loading'); }
        if (img.complete && img.naturalWidth) { done(); return; }
        img.addEventListener('load', done);
        img.addEventListener('error', function () {
          if (box && box.classList) box.classList.remove('loading');
          img.style.opacity = '1';
        });
      })(imgs[i]);
    }
  }

  /* ---- أسماء البطاقات: سطران كاملان بلا قصّ حرف ولا كسر كلمة (١.٣-draft5b) ----
     عرض الاسم في البطاقة ثلاثية الأعمدة ~١٠٣px، وبخط ١٢sp يحتاج السطران 41px
     (line-height 1.6). الاسم الأطول من سطرين عند ١٢sp يُقاس هنا قياسًا فعليًا
     (نسخة مخفية بنفس العرض والخط، بلا قصّ) ثم يُنزل خطّه إلى ١١٫٥sp فيدخل
     كاملًا في سطرين — بدل «…» في وسط كلمة. */
  function countTextLines(node) {
    var r = document.createRange();
    r.selectNodeContents(node);
    var rects = r.getClientRects(), tops = {}, n = 0;
    for (var i = 0; i < rects.length; i++) {
      if (rects[i].width <= 0) continue;
      var t = Math.round(rects[i].top);
      if (!tops[t]) { tops[t] = 1; n++; }
    }
    return n;
  }

  function fitCardNames() {
    var names = document.querySelectorAll('#view .pcard .nm, #view .scard .nm');
    if (!names.length) return;
    var probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;' +
      'white-space:normal;word-break:normal;overflow-wrap:normal;';
    document.body.appendChild(probe);
    for (var i = 0; i < names.length; i++) {
      var el = names[i];
      if (el.getAttribute('data-fit')) continue;
      var cs = getComputedStyle(el), w = el.getBoundingClientRect().width;
      if (!w) continue;
      probe.style.width = w + 'px';
      probe.style.fontFamily = cs.fontFamily;
      probe.style.fontWeight = cs.fontWeight;
      probe.style.letterSpacing = cs.letterSpacing;
      probe.style.lineHeight = cs.lineHeight;
      probe.style.fontSize = cs.fontSize;
      probe.textContent = el.textContent;
      if (countTextLines(probe) > 2) {
        el.className += ' nmS';
        el.setAttribute('data-fit', '11.5');
      } else {
        el.setAttribute('data-fit', '12');
      }
    }
    probe.parentNode.removeChild(probe);
  }

  function render() {
    var r = parseHash();
    if (r.name === 'p' && r.id !== lastPid) { detailQty = 1; lastPid = r.id; }
    detailQty = detailQty || 1;

    var ab = document.getElementById('appbar');
    ab.className = 'appbar' + (r.name === 'home' ? '' : ' compact');
    ab.innerHTML = appbar(r);
    syncAbVar();

    var view = '';
    switch (r.name) {
      case 'home': view = viewHome(); break;
      case 'categories': view = viewCategories(); break;
      case 'cat': view = viewCategory(r.id); break;
      case 'search': view = viewSearch(r.q); break;
      case 'p': view = viewProduct(r.id); break;
      case 'cart': view = viewCart(); break;
      case 'checkout': view = viewCheckout(); break;
      case 'confirm': view = viewConfirm(r.no); break;
      case 'orders': view = viewOrders(); break;
      case 'order': view = viewOrder(r.no); break;
      case 'order-status': view = viewOrderStatus(); break;
      case 'notices': view = viewNotices(); break;
      case 'account': view = viewAccount(); break;
      case 'brand': view = viewBrand(); break;
      case 'wholesale': view = viewWholesale(); break;
      case 'wallets': view = viewWallets(); break;
      case 'policies': view = viewPolicies(); break;
      case 'about': view = viewAbout(); break;
      case 'merchants': view = viewMerchants(); break;
      case 'shops': view = viewShops(); break;
      case 'shop': view = viewShop(r.id); break;
      case 'open-shop': view = viewOpenShop(); break;
      case 'guide': view = viewGuide(); break;
      case 'admin': view = viewAdmin(r); break;
      default: view = viewHome();
    }
    if (r.name !== 'p') closeLightbox();
    document.getElementById('view').innerHTML = view;
    document.getElementById('tabbar').innerHTML = tabbar(r);
    wireImages();
    fitCardNames();
    paintOffline();
    if (r.name === 'home') startSliders(); else stopSliders();
    if (r.name === 'p') mountGallery(); else unmountGallery();
    if (r.name === 'order-status') renderStatus();
    if (r.name === 'notices') startNotices();
    if (r.name === 'shop') {
      var sc = shopCache[r.id];
      if (!sc || (!sc.loading && !sc.at)) setTimeout(function () { loadShop(r.id); }, 0);
    }
    /* نجاح طلب فتح المتجر شاشة نهائية للمرة الواحدة — العودة للنموذج تبدأ نظيفة */
    if (r.name !== 'open-shop' && shopReq && shopReq.done) shopReq = null;
    if (r.name === 'admin') {
      var onTab = document.querySelector('.admin-tabs a.on');
      if (onTab && onTab.scrollIntoView) { try { onTab.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) {} }
    }
    if (r.name !== 'p') window.scrollTo(0, 0);
  }

  /* --------------------------- الشرائح: تشغيل ---------------------------
     موضعان في الرئيسية (أعلى البحث/تحته ووسط الأقسام)، كل واحد يدور بين
     شرائحه تلقائيًا كل ٥٫٤ ثانية، بنقاط دلالة تُخفى إن كانت شريحة واحدة،
     وبانوراما خفيفة (parallax) عند السحب. تُحترم إرادة تقليل الحركة. */
  var sliderTimers = [], sliderCleanups = [];

  function stopSliders() {
    sliderTimers.forEach(function (t) { clearInterval(t); });
    sliderTimers = [];
    sliderCleanups.forEach(function (fn) { try { fn(); } catch (e) {} });
    sliderCleanups = [];
  }

  function startSliders() {
    stopSliders();
    var promos = document.querySelectorAll('[data-slider]');
    for (var p = 0; p < promos.length; p++) mountSlider(promos[p]);
  }

  function mountSlider(root) {
    var track = root.querySelector('[data-track]');
    var dots = root.querySelector('[data-dots]');
    if (!track) return;
    var count = track.children.length;
    if (!count) return;
    var quiet = reduced();
    var index = 0, held = false;

    function paint() {
      if (!dots) return;
      for (var i = 0; i < dots.children.length; i++) dots.children[i].className = (i === index ? 'on' : '');
    }
    function goTo(i) {
      index = ((i % count) + count) % count;
      var w = track.clientWidth || 1;
      var left = -index * w;
      try {
        if (quiet) track.scrollLeft = left;
        else track.scrollTo({ left: left, behavior: 'smooth' });
      } catch (e) { track.scrollLeft = left; }
      paint();
    }
    function onScroll() {
      var w = track.clientWidth || 1;
      var idx = Math.round(Math.abs(track.scrollLeft) / w);
      if (idx >= 0 && idx < count && idx !== index) { index = idx; paint(); }
      if (!quiet) parallax();
      else clearParallax();
    }
    function parallax() {
      var tr = track.getBoundingClientRect();
      var arts = track.querySelectorAll('.slide-art, img.photo');
      for (var i = 0; i < arts.length; i++) {
        var slide = arts[i].parentNode;
        var r = slide.getBoundingClientRect();
        var off = (r.left + r.width / 2 - (tr.left + tr.width / 2)) / (tr.width || 1);
        if (off > 1.2 || off < -1.2) continue;
        arts[i].style.transform = 'translateX(' + (off * 10).toFixed(2) + '%) scale(1.06)';
      }
    }
    function clearParallax() {
      var arts = track.querySelectorAll('.slide-art, img.photo');
      for (var i = 0; i < arts.length; i++) arts[i].style.transform = '';
    }
    function onTouchStart() { held = true; }
    function onTouchEnd() { setTimeout(function () { held = false; }, 1200); }

    track.addEventListener('scroll', onScroll, { passive: true });
    track.addEventListener('touchstart', onTouchStart, { passive: true });
    track.addEventListener('touchend', onTouchEnd, { passive: true });
    track.addEventListener('mouseenter', onTouchStart);
    track.addEventListener('mouseleave', onTouchEnd);
    sliderCleanups.push(function () {
      track.removeEventListener('scroll', onScroll);
      track.removeEventListener('touchstart', onTouchStart);
      track.removeEventListener('touchend', onTouchEnd);
      track.removeEventListener('mouseenter', onTouchStart);
      track.removeEventListener('mouseleave', onTouchEnd);
    });

    paint();
    if (count > 1) {
      sliderTimers.push(setInterval(function () { if (!held) goTo(index + 1); }, 5400));
    }
    setTimeout(function () { try { parallax(); } catch (e) {} }, 60);
  }

  /* ------------------------------ الأحداث ------------------------------ */
  document.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!el) return;
    var a = el.getAttribute('data-action'), pid = el.getAttribute('data-pid'), cid = el.getAttribute('data-cid'), no = el.getAttribute('data-no');
    switch (a) {
      case 'back': e.preventDefault(); if (history.length > 1) history.back(); else go('#/home'); return;
      case 'open-product': e.preventDefault(); e.stopPropagation(); go('#/p/' + encodeURIComponent(pid)); return;
      case 'share-product': e.preventDefault(); shareProduct(pid); return;
      case 'share-copy': e.preventDefault(); copyShareText(); return;
      case 'share-wa': e.preventDefault(); openShareWhatsApp(); return;
      case 'gal-open': e.preventDefault(); openLightbox(num(el.getAttribute('data-i')) || 0); return;
      case 'lb-close': e.preventDefault(); closeLightbox(); return;
      case 'lb-step': e.preventDefault(); stepLightbox(num(el.getAttribute('data-d')) || 0); return;
      case 'add-cart': {
        e.preventDefault(); e.stopPropagation();
        /* الحفاظ على موضع التمرير: الإضافة من صفّ في وسط الرئيسية
           لا يجب أن تُرجع المستخدم إلى أعلى الصفحة. */
        var keepAddY = window.scrollY || window.pageYOffset || 0;
        addToCart(pid, 1);
        window.scrollTo(0, keepAddY);
        return;
      }
      case 'fav': {
        e.preventDefault(); e.stopPropagation();
        var favOn = toggleFav(pid);
        if (parseHash().name === 'p') {          /* صفحة المنتج: تحديث في المكان (المعرض لا يُعاد) */
          paintFav(pid, favOn);
          showToast(favOn ? 'أُضيف إلى المفضلة' : 'أُزيل من المفضلة');
          return;
        }
        var keepY = window.scrollY || window.pageYOffset || 0;
        render();
        window.scrollTo(0, keepY);                /* لا تقفز الشاشة عند الحفظ */
        showToast(favOn ? 'أُضيف إلى المفضلة' : 'أُزيل من المفضلة');
        return;
      }
      case 'ws-add': e.preventDefault(); e.stopPropagation(); addToCart(pid, num(el.getAttribute('data-qty')) || 1); return;
      case 'add-detail': addToCart(pid, detailQty); detailQty = 1; return;
      case 'dq-inc': detailQty = Math.min(99, detailQty + 1); render(); return;
      case 'dq-dec': detailQty = Math.max(1, detailQty - 1); render(); return;
      case 'inc': setQty(pid, num(cart[pid]) + 1); return;
      case 'dec': setQty(pid, num(cart[pid]) - 1); return;
      case 'rm': removeFromCart(pid); return;
      case 'sort': sortMode = el.getAttribute('data-sort'); render(); return;
      case 'wa-order': sendOrderOnWhatsApp(no); return;
      case 'home-filter': homeFilter = el.getAttribute('data-f') || 'all'; homeLimit = 24; render(); return;
      case 'more-home': homeLimit += 24; render(); return;
      case 'more-cat': catLimit += 24; render(); return;
      case 'sub-pick': subPick = el.getAttribute('data-sub') || ''; catLimit = 24; render(); return;
      case 'notices-open': e.preventDefault(); go('#/notices'); return;
      case 'wa-product': orderOnWhatsApp(pid); return;
      case 'add-wholesale': addToCart(pid, num(el.getAttribute('data-qty')) || 1); return;
      case 'gal-thumb': { var gi = num(el.getAttribute('data-i')); galleryTo(gi); return; }
      case 'wa-support': openWhatsApp('مرحبًا، أحتاج مساعدة بخصوص تطبيق سوق باب اليمن.'); return;
      case 'wa-merchant': openWhatsApp('مرحبًا، أريد فتح متجر في سوق باب اليمن وعرض منتجاتي.'); return;
      case 'pay-method': payMethod = el.getAttribute('data-method') || 'cash_on_delivery'; render(); return;
      case 'copy-wallet': {
        var txt = el.getAttribute('data-wallet') || '';
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt);
          else {
            var ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select();
            document.execCommand('copy'); document.body.removeChild(ta);
          }
          showToast('تم نسخ الرقم');
        } catch (err) { showToast('انسخ الرقم يدويًا: ' + txt); }
        return;
      }
      case 'guide-chip': askGuide(el.getAttribute('data-q')); return;
      case 'modal-ok': { var fn = modalOk; closeModal(); if (fn) fn(); return; }
      case 'modal-cancel': closeModal(); return;
      case 'version-tap':
        taps++;
        if (taps >= 7) { taps = 0; go('#/admin/products'); showToast('لوحة الإدارة'); }
        return;
      case 'admin-new': editId = null; go('#/admin/product/new'); return;
      case 'admin-edit': editId = pid; go('#/admin/product/' + encodeURIComponent(pid)); return;
      case 'admin-del': {
        var pp = findProduct(pid);
        showModal('حذف المنتج', 'سيُحذف «' + esc(pp ? pp.name : '') + '» من المتجر. هل تريد المتابعة؟', 'حذف', function () {
          catalog.products = catalog.products.filter(function (x) { return x.id !== pid; });
          delete cart[pid]; saveCart(); saveCatalog(); render(); showToast('حُذف المنتج');
        }, { danger: true });
        return;
      }
      case 'admin-cat-del': {
        var used = products().filter(function (x) { return x.catId === cid; }).length;
        if (used) { showToast('لا يمكن حذف قسم فيه ' + used + ' منتج'); return; }
        showModal('حذف القسم', 'سيُحذف القسم من المتجر.', 'حذف', function () {
          catalog.categories = catalog.categories.filter(function (x) { return x.id !== cid; });
          saveCatalog(); render(); showToast('حُذف القسم');
        }, { danger: true });
        return;
      }
      case 'pick-color': case 'pick-cat-color': {
        var f = el.closest('form');
        f.querySelector('[name="color"]').value = el.getAttribute('data-color');
        Array.prototype.forEach.call(f.querySelectorAll('.swatch'), function (s) { s.classList.remove('on'); });
        el.classList.add('on');
        return;
      }
      case 'server-suggest': {
        var inp = document.getElementById('srv-url');
        if (inp) { inp.value = DEFAULT_SERVER; inp.focus(); }
        showToast('العنوان الافتراضي جاهز — اضغط حفظ');
        return;
      }
      case 'server-test': testServer(); return;
      case 'server-clear':
        showModal('إفراغ عنوان الخادم', 'سيعمل التطبيق على العنوان الافتراضي لخادم المتجر.', 'إفراغ', function () {
          setServerUrl(''); syncAll(true); render(); showToast('أُفرغ العنوان');
        }, { danger: true });
        return;
      case 'backup-export': {
        var payload = { app: 'souq-bab-al-yemen', version: 3, exportedAt: new Date().toISOString(), catalog: catalog, orders: orders };
        var ta = document.getElementById('backupText'); ta.value = JSON.stringify(payload); ta.focus(); ta.select();
        showToast('تم إنشاء النسخة — انسخ النص');
        return;
      }
      case 'backup-import': {
        var txt = (document.getElementById('backupText').value || '').trim();
        if (!txt) { showToast('الصق النص أولًا'); return; }
        showModal('استيراد', 'سيُستبدل المتجر والطلبات الحالية بالبيانات الملصقة.', 'استيراد', function () {
          try {
            var d = JSON.parse(txt);
            if (d.catalog && d.catalog.categories && d.catalog.products) { catalog = d.catalog; saveCatalog(); }
            if (Array.isArray(d.orders)) { orders = d.orders; saveOrders(); }
            render(); showToast('تم الاستيراد ✓');
          } catch (err) { showToast('النص غير صالح'); }
        });
        return;
      }
      case 'backup-reset':
        showModal('استعادة الكتالوج الأولي', 'سيُستبدل الكتالوج بالمنتجات المحزومة في التطبيق. الطلبات لن تُحذف.', 'استعادة', function () {
          catalog = clone(SEED); saveCatalog(); cart = {}; saveCart(); render(); showToast('تمت الاستعادة');
        }, { danger: true });
        return;
    }
  });

  document.addEventListener('submit', function (e) {
    var f = e.target, kind = f.getAttribute('data-form');
    if (!kind) return;
    e.preventDefault();
    if (kind === 'search') { go('#/search/' + encodeURIComponent(f.querySelector('input[name="q"]').value.trim())); return; }
    if (kind === 'checkout') { submitCheckout(f); return; }
    if (kind === 'order-status') { lookupStatus(f); return; }
    if (kind === 'guide') { askGuide(f.querySelector('[name="q"]').value); return; }
    if (kind === 'review') { submitReview(f); return; }
    if (kind === 'merchant-request') { submitMerchantRequest(f); return; }
    if (kind === 'server') {
      var url = setServerUrl(f.querySelector('[name="serverUrl"]').value);
      render();
      syncAll(true);
      showToast(url ? 'حُفظ عنوان الخادم ✓' : 'يعمل التطبيق على العنوان الافتراضي');
      return;
    }
    if (kind === 'product') { saveProduct(f); return; }
    if (kind === 'category') { saveCategory(f); return; }
  });

  function submitReview(form) {
    var pid = form.getAttribute('data-pid');
    var body = {
      orderNo: form.querySelector('[name="orderNo"]').value.trim(),
      phone: form.querySelector('[name="phone"]').value.trim(),
      productId: pid,
      rating: num(form.querySelector('[name="rating"]').value),
      text: form.querySelector('[name="text"]').value.trim()
    };
    if (!hasServer()) { showToast('التقييم يحتاج اتصالًا بالخادم'); return; }
    if (body.orderNo.length < 3 || body.phone.replace(/[^0-9]/g, '').length < 7) { showToast('اكتب رقم الطلب والهاتف'); return; }
    var btn = form.querySelector('button[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'جارٍ الإرسال…'; }
    SBYApi.postReview(body).then(function (res) {
      if (btn) { btn.disabled = false; btn.textContent = 'أرسل التقييم'; }
      showToast(res.ok ? 'شكرًا لتقييمك ✓' : (res.message || 'تعذّر إرسال التقييم'));
      if (res.ok) { form.reset(); syncAll(true); }
    });
  }

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t && t.id === 'co-city') {
      var box = document.getElementById('co-days');
      var d = govDays(t.value);
      if (box) box.textContent = d ? ('التوصيل المتوقع إلى ' + t.value + ': ' + daysAr(d) + '.') : 'مدة التوصيل تُؤكد عند التواصل.';
      Store.set(K.gov, t.value || '');
      var sd = document.getElementById('co-sum-days');
      if (sd) sd.textContent = d ? daysAr(d) : 'تُحدَّد بالمحافظة';
      var dl = document.querySelectorAll('[data-delivery]');
      var ff = freeDelivery();
      for (var q = 0; q < dl.length; q++) { dl[q].setAttribute('data-delivery', ff.fee === null ? '' : String(ff.fee)); dl[q].textContent = feeText(ff.fee); }
      return;
    }
  });

  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'q' && t.hasAttribute('data-live-search')) {
      var q = t.value.trim(), box = document.getElementById('searchResults'), cnt = document.getElementById('searchCount');
      if (!box) return;
      var list = searchMatches(q);
      box.innerHTML = list.length ? list.map(function (p, i) { return productCard(p, i); }).join('')
        : '<div style="grid-column:1/-1">' + emptyState('🔍', 'لا يوجد منتج بهذا الاسم', 'جرّب كلمة أبسط مثل «عسل» أو «عباية».') + '</div>';
      if (cnt) cnt.textContent = q ? (list.length ? list.length + ' نتيجة عن «' + q + '»' : 'لا نتائج عن «' + q + '»') : 'اكتب اسم منتج للبحث';
      wireImages();
      try { history.replaceState(null, '', '#/search/' + encodeURIComponent(q)); } catch (err) {}
      return;
    }
    if (t.id === 'adminq') {
      adminQ = t.value;
      var q2 = adminQ.toLowerCase(), box2 = document.getElementById('adminList');
      var l2 = products().filter(function (p) { return !q2 || (p.name + ' ' + catName(p.catId)).toLowerCase().indexOf(q2) >= 0; });
      if (box2) { box2.innerHTML = l2.map(adminRow).join(''); wireImages(); }
      return;
    }
  });

  var lpTimer = null;
  function lpStart(e) {
    var el = e.target.closest && e.target.closest('[data-longpress]');
    if (!el) return;
    if (lpTimer) clearTimeout(lpTimer);
    lpTimer = setTimeout(function () { lpTimer = null; go('#/admin/products'); showToast('لوحة الإدارة'); }, 1100);
  }
  function lpCancel() { if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; } }
  document.addEventListener('touchstart', lpStart, { passive: true });
  document.addEventListener('touchend', lpCancel);
  document.addEventListener('touchmove', lpCancel, { passive: true });
  document.addEventListener('touchcancel', lpCancel);
  document.addEventListener('mousedown', lpStart);
  document.addEventListener('mouseup', lpCancel);

  window.addEventListener('hashchange', function () {
    if (!location.hash) { location.replace('#/home'); return; }
    render();
  });

  /* ------------------------ مزامنة البيانات من الخادم ------------------------ */
  var syncing = false;
  function syncAll(force) {
    if (!hasServer() || syncing) return Promise.resolve(null);
    syncing = true;
    return Promise.all([
      SBYApi.getCatalog({ force: !!force }).then(function (res) {
        if (res && res.catalog && res.source === 'network') {
          var sv = num(res.catalog.version), lv = num(catalog.version);
          if (force || !lv || !sv || sv >= lv) { catalog = res.catalog; saveCatalog(); }
        }
        serverInfo = { at: Date.now(), ok: !!(res && res.catalog), products: (catalog.products || []).length, version: num(catalog.version), message: (res && res.error) || '' };
        return res;
      }),
      SBYApi.getSlides().then(function (res) { if (res && res.slides) slides = res.slides; return res; }),
      SBYApi.getWholesale().then(function (res) { if (res && res.data) wholesale = res.data; return res; }),
      SBYApi.getPolicies().then(function (res) { if (res && res.store) store = res.store; return res; }),
      SBYApi.getFees().then(function (res) { if (res && res.list && res.list.length) fees = res.list; return res; }),
      SBYApi.getMerchants().then(function (res) {
        if (res && res.list) { merchants = res.list; merchantsAt = Date.now(); }
        return res;
      })
    ]).then(function () {
      syncing = false;
      var noteEl = document.getElementById('co-delivery');
      if (noteEl) noteEl.innerHTML = deliveryNoteHtml();
      var name = parseHash().name;
      var safe = ['home', 'categories', 'cat', 'search', 'p', 'cart', 'wholesale', 'wallets', 'policies', 'about', 'merchants', 'shops', 'shop'];
      if (safe.indexOf(name) >= 0) render();
      return true;
    }).catch(function () { syncing = false; setNet(false); return null; });
  }

  /* --------------------------- نافذة الترحيب --------------------------- */
  function showWelcome() {
    var seen = Store.get(K.welcome);
    if (seen) return;
    var box = document.getElementById('welcome');
    if (!box) return;
    box.innerHTML = '<div class="card-w">' +
      '<div class="top"></div>' +
      logoMark('') +
      '<h2>' + esc(WELCOME.title) + ' ' + WELCOME.heart + '</h2>' +
      WELCOME.lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') +
      '<div class="tag">' + esc(WELCOME.tag) + '</div>' +
      '<button class="btn" data-action="welcome-close" type="button">ابدأ التسوّق</button>' +
      '</div>';
    box.hidden = false;
    box.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-action="welcome-close"], .welcome') : null;
      if (!t) return;
      Store.set(K.welcome, String(Date.now()));
      box.hidden = true;
      box.innerHTML = '';
    });
  }

  /* ---------------------------- بدء التشغيل ---------------------------- */
  function boot() {
    var sm = document.getElementById('splashMark');
    if (sm) sm.innerHTML = logoMark('mark');
    if (!location.hash) { try { history.replaceState(null, '', '#/home'); } catch (e) { location.hash = '#/home'; } }

    document.getElementById('view').innerHTML = '<div class="section" style="padding-top:16px"><div class="grid2">' +
      new Array(5).join().split(',').map(function () {
        return '<div class="skeleton"><div class="sk skcard"></div><div class="sk sk-line"></div><div class="sk sk-line w60"></div></div>';
      }).join('') + '</div></div>';

    setTimeout(function () {
      render();
      syncAll(false);
      setTimeout(function () {
        var sp = document.getElementById('splash');
        if (sp) { sp.classList.add('hide'); setTimeout(function () { if (sp.parentNode) sp.parentNode.removeChild(sp); }, 500); }
        showWelcome();
      }, 420);
    }, 360);
  }
  window.addEventListener('online', function () { setNet(true); flushQueue(); });
  window.addEventListener('offline', function () { setNet(false); });
  boot();
  setTimeout(function () { flushQueue(); }, 2600);
  /* ١.٣-draft9: الإعلانات وحالات الطلبات في الخلفية — الشارة تعمل قبل فتح الشاشة */
  setTimeout(function () { refreshAnnouncementsQuiet(); }, 1200);
  setTimeout(function () { probeOrderStatuses(); }, 2200);

  /* واجهة الاختبار الآلي */
  window.__souq = {
    go: go,
    reset: function () {
      Store.remove(K.catalog); Store.remove(K.cart); Store.remove(K.orders);
      Store.remove(K.welcome); Store.remove(K.wallet);
      location.reload();
    },
    addToCart: addToCart,
    sync: function () { return syncAll(true); },
    flush: function () { return flushQueue(); },
    pending: function () { return pendingOrders().length; },
    ask: askGuide,
    notices: function () {
      var a = notices();
      return {
        version: a.version, count: a.list.length, stale: !!a.stale, loading: !!a.loading,
        unread: unreadNotices(), seenVersion: annSeen.version || '',
        orders: savedOrders().map(function (o) { return o.no; }),
        statuses: savedOrders().map(function (o) { var s = statusOf(o.no); return { no: o.no, status: s.status, label: s.statusLabel }; }),
        drops: priceDrops().map(function (p) { return { id: p.id, name: p.name, price: p.price, oldPrice: p.oldPrice }; })
      };
    },
    state: function () {
      return {
        version: VERSION,
        products: products().length,
        categories: categories().length,
        slides: slides,
        wholesale: (wholesale.products || []).length,
        wholesaleIds: (wholesale.products || []).map(function (p) { return p.id; }),
        policies: store ? Object.keys(store.policies || {}) : [],
        fees: fees.length,
        cart: cart,
        orders: orders.length,
        payMethod: payMethod
      };
    }
  };
})();
