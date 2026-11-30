/*!
 * sby-api.js — وصلة تطبيق سوق باب اليمن بخادم المتجر (Render + Postgres).
 * الإصدار 1.3 · بلا أي مكتبات · يعمل داخل WebView أندرويد 7+ وفي المتصفح.
 *
 * القاعدة الذهبية: هذا الملف لا يُعطّل التطبيق أبدًا.
 *   • بلا شبكة أو خادم متوقف ⇒ يرجع التطبيق لآخر نسخة مخزّنة على الجهاز،
 *     وإن لم توجد نسخة يعمل بالكتالوج المحزوم ثم يُرسل الطلب على واتساب.
 *   • لا دالة ترمي خطأً غير مُعالَج، ولا وعد يُرفض بلا سبب مفهوم.
 *
 * ما يوفّره (1.3):
 *   getCatalog(etag) — الكتالوج مع فحص النسخة عبر /api/catalog/meta (ETag).
 *   getSlides()      — شرائح العرض: { top: [], middle: [] } مع تخزين مؤقت.
 *   getWholesale()   — أسعار الجملة والحد الأدنى للكمية.
 *   getPolicies()    — سياسة الخصوصية والارتجاع والتوصيل + بيانات المتجر.
 *   getFees()        — المحافظات ورسوم التوصيل وأيامه.
 *   askGuide(q)      — مساعد التسوّق POST /api/guide/ask.
 *   createOrder()    — إرسال الطلب (نقدًا أو محفظة + مرجع التحويل).
 *   lookupOrder()    — حالة طلب برقمه وهاتفه.
 *   health()         — فحص سريع للاتصال (شاشة إعدادات الخادم).
 */
(function (global) {
  'use strict';

  var DEFAULTS = {
    baseUrl: '',              // يُضبط من إعدادات التطبيق — فارغ = بلا خادم
    timeoutMs: 12000,
    catalogKey: 'sby.catalog.v2',
    metaKey: 'sby.meta.v1',
    slidesKey: 'sby.slides.v2',
    wholesaleKey: 'sby.wholesale.v1',
    policiesKey: 'sby.policies.v1',
    feesKey: 'sby.fees.v1',
    deviceKey: 'sby.device.v1',
    storeKey: 'sby.store.v1',
    merchantsKey: 'sby.merchants.v1',  /* 1.3-draft7: قائمة المتاجر */
    annKey: 'sby.announcements.v1',    /* 1.3-draft9: إعلانات السوق */
    statusKey: 'sby.orderstatus.v1'    /* 1.3-draft9: آخر حالة معروفة لكل طلب */
  };

  var config = {};
  for (var k in DEFAULTS) if (Object.prototype.hasOwnProperty.call(DEFAULTS, k)) config[k] = DEFAULTS[k];

  /* ------------------------- التخزين (نفس جسر التطبيق) ------------------------- */
  var bridge = (global.AndroidStore && typeof global.AndroidStore.getItem === 'function') ? global.AndroidStore : null;

  var Store = {
    get: function (key) {
      try {
        if (bridge) { var v = bridge.getItem(key); return (v === undefined || v === null || v === '') ? null : v; }
        return global.localStorage.getItem(key);
      } catch (e) { return null; }
    },
    set: function (key, value) {
      try { if (bridge) bridge.setItem(key, String(value)); else global.localStorage.setItem(key, String(value)); } catch (e) {}
    },
    remove: function (key) {
      try { if (bridge) bridge.removeItem(key); else global.localStorage.removeItem(key); } catch (e) {}
    }
  };

  function readJSON(key, fallback) {
    var raw = Store.get(key);
    if (!raw) return fallback;
    try { return JSON.parse(raw); } catch (e) { return fallback; }
  }
  function writeJSON(key, value) { Store.set(key, JSON.stringify(value)); }

  /* ------------------------------ أدوات ------------------------------ */
  var MSG_NETWORK = 'تعذّر الاتصال بالخادم — تحقّق من الإنترنت.';
  var MSG_UNCONFIGURED = 'لم يُضبط عنوان الخادم بعد — اضبطه من لوحة الإدارة › الخادم.';

  function cleanBase(url) {
    var s = String(url || '').trim().replace(/\/+$/, '');
    if (!s) return '';
    if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
    return s;
  }
  function base() { return cleanBase(config.baseUrl); }
  function isConfigured() { return !!base(); }

  function uid(prefix) {
    return (prefix || 'c') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  /** معرّف جهاز ثابت — يُستخدم لتقييد استهلاك مساعد التسوّق. */
  function deviceId() {
    var v = Store.get(config.deviceKey);
    if (!v) { v = uid('d'); Store.set(config.deviceKey, v); }
    return v;
  }

  /**
   * طلب HTTP واحد. لا يرفض الوعد أبدًا.
   * @returns {Promise<{ok:boolean,status:number,data:object|null,kind:string,message:string,etag:string}>}
   */
  function request(method, path, body, opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      if (!isConfigured()) {
        return resolve({ ok: false, status: 0, data: null, kind: 'unconfigured', message: MSG_UNCONFIGURED, etag: '' });
      }

      var xhr = new global.XMLHttpRequest();
      var done = false;

      function finish(result) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(result);
      }

      var timer = setTimeout(function () {
        try { xhr.abort(); } catch (e) {}
        finish({ ok: false, status: 0, data: null, kind: 'timeout', message: MSG_NETWORK, etag: '' });
      }, opts.timeoutMs || config.timeoutMs);

      try {
        xhr.open(method, base() + path, true);
        xhr.setRequestHeader('Accept', 'application/json');
        if (opts.headers) for (var h in opts.headers) if (Object.prototype.hasOwnProperty.call(opts.headers, h)) xhr.setRequestHeader(h, opts.headers[h]);
        if (body !== undefined) xhr.setRequestHeader('Content-Type', 'application/json; charset=utf-8');
        xhr.onreadystatechange = function () {
          if (xhr.readyState !== 4) return;
          var etag = '';
          try {
            /* الخادم الحي لا يعرّض ETag عبر CORS (لا Access-Control-Expose-Headers)،
               وقراءته من أصل آخر يسجّل «Refused to get unsafe header» في وحدة التحكّم.
               نقرأه فقط للردود من الأصل نفسه، وإلا فالنسخة تأتي من الجسم (meta.etag). */
            var sameOrigin = false;
            try { sameOrigin = (new URL(xhr.responseURL || '', location.href).origin === location.origin); } catch (e2) { sameOrigin = false; }
            if (sameOrigin) etag = xhr.getResponseHeader('ETag') || '';
          } catch (e) {}
          if (xhr.status === 304) return finish({ ok: true, status: 304, data: null, kind: 'notmodified', message: '', etag: etag });
          var data = null;
          try { data = xhr.responseText ? JSON.parse(xhr.responseText) : null; } catch (e) { data = null; }
          if (xhr.status >= 200 && xhr.status < 300) {
            finish({ ok: true, status: xhr.status, data: data || {}, kind: 'ok', message: '', etag: etag });
          } else {
            var msg = (data && (data.error || (data.errors && data.errors[0]))) || MSG_NETWORK;
            finish({ ok: false, status: xhr.status, data: data, kind: xhr.status ? 'http' : 'network', message: msg, etag: etag });
          }
        };
        xhr.onerror = function () { finish({ ok: false, status: 0, data: null, kind: 'network', message: MSG_NETWORK, etag: '' }); };
        xhr.ontimeout = function () { finish({ ok: false, status: 0, data: null, kind: 'timeout', message: MSG_NETWORK, etag: '' }); };
        xhr.send(body === undefined ? null : JSON.stringify(body));
      } catch (e) {
        finish({ ok: false, status: 0, data: null, kind: 'network', message: MSG_NETWORK, etag: '' });
      }
    });
  }

  /* ------------------------------ الكتالوج ------------------------------ */
  /**
   * يجلب الكتالوج. يبدأ بفحص /api/catalog/meta بـETag:
   *   • 304 ⇒ الكتالوج المخزّن ما زال صحيحًا (لا ننزّل شيئًا).
   *   • نسخة جديدة ⇒ ننزّل /api/catalog ونخزّنه.
   *   • فشل الشبكة ⇒ نرجع المخزّن (أو المحزوم في التطبيق).
   */
  function getCatalog(opts) {
    opts = opts || {};
    var cached = readJSON(config.catalogKey, null);
    var cachedCat = cached && cached.catalog ? cached.catalog : null;
    var cachedEtag = (cached && cached.etag) || '';

    var headers = {};
    if (cachedEtag && !opts.force) headers['If-None-Match'] = cachedEtag;

    return request('GET', '/api/catalog/meta', undefined, { headers: headers }).then(function (metaRes) {
      if (metaRes.status === 304) {
        return { catalog: cachedCat, source: 'cache', unchanged: true, error: '' };
      }
      if (metaRes.ok && metaRes.data && metaRes.data.meta && cachedCat && cachedEtag &&
          metaRes.data.meta.etag && metaRes.data.meta.etag === cachedEtag && !opts.force) {
        return { catalog: cachedCat, source: 'cache', unchanged: true, error: '' };
      }
      return request('GET', '/api/catalog').then(function (res) {
        var cat = res.ok && res.data && res.data.catalog;
        if (!cat || !cat.categories || !cat.products) {
          return {
            catalog: cachedCat,
            source: cachedCat ? 'cache' : 'none',
            unchanged: false,
            error: res.ok ? 'ردّ غير مفهوم من الخادم' : res.message
          };
        }
        var etag = (metaRes.ok && metaRes.data && metaRes.data.meta && metaRes.data.meta.etag) || res.etag || '';
        writeJSON(config.catalogKey, { at: Date.now(), etag: etag, catalog: cat });
        return { catalog: cat, source: 'network', unchanged: false, error: '', etag: etag };
      });
    });
  }

  function cachedCatalog() {
    var c = readJSON(config.catalogKey, null);
    return c && c.catalog ? c.catalog : null;
  }

  /* --------------------------- شرائح العرض --------------------------- */
  /** @returns {Promise<{slides:{top:Array,middle:Array}, source:string, error:string}>} */
  function getSlides() {
    return request('GET', '/api/slides').then(function (res) {
      var d = res.ok && res.data;
      if (d && (Array.isArray(d.top) || Array.isArray(d.middle) || Array.isArray(d.items))) {
        var top = Array.isArray(d.top) ? d.top : [];
        var middle = Array.isArray(d.middle) ? d.middle : [];
        if (!top.length && !middle.length && Array.isArray(d.items)) {
          d.items.forEach(function (s) { (s.placement === 'middle' ? middle : top).push(s); });
        }
        var clean = { top: top.slice().sort(bySort), middle: middle.slice().sort(bySort) };
        writeJSON(config.slidesKey, { at: Date.now(), slides: clean });
        return { slides: clean, source: 'network', error: '' };
      }
      var cached = readJSON(config.slidesKey, null);
      if (cached && cached.slides) return { slides: cached.slides, source: 'cache', error: res.message || '' };
      return { slides: null, source: 'none', error: res.ok ? 'ردّ غير مفهوم من الخادم' : res.message };
    });
  }
  function bySort(a, b) { return (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0); }
  function cachedSlides() {
    var c = readJSON(config.slidesKey, null);
    return c && c.slides ? c.slides : null;
  }

  /* ------------------------------ الجملة ------------------------------ */
  function getWholesale() {
    return request('GET', '/api/wholesale').then(function (res) {
      var d = res.ok && res.data;
      if (d && d.ok && Array.isArray(d.products)) {
        var clean = { note: d.note || '', products: d.products };
        writeJSON(config.wholesaleKey, { at: Date.now(), data: clean });
        return { data: clean, source: 'network', error: '' };
      }
      var cached = readJSON(config.wholesaleKey, null);
      if (cached && cached.data) return { data: cached.data, source: 'cache', error: res.message || '' };
      return { data: { note: '', products: [] }, source: 'none', error: res.ok ? '' : res.message };
    });
  }
  function cachedWholesale() {
    var c = readJSON(config.wholesaleKey, null);
    return c && c.data ? c.data : { note: '', products: [] };
  }

  /* ------------------------ السياسات وبيانات المتجر ------------------------ */
  function getPolicies() {
    return request('GET', '/api/policies').then(function (res) {
      var d = res.ok && res.data;
      if (d && d.ok) {
        var store = {
          brand: d.brand || {},
          policies: d.policies || {},
          paymentMethods: d.paymentMethods || [],
          currency: d.currency || 'YER'
        };
        writeJSON(config.policiesKey, { at: Date.now(), store: store });
        return { store: store, source: 'network', error: '' };
      }
      var cached = readJSON(config.policiesKey, null);
      if (cached && cached.store) return { store: cached.store, source: 'cache', error: res.message || '' };
      return { store: null, source: 'none', error: res.ok ? '' : res.message };
    });
  }
  function cachedPolicies() {
    var c = readJSON(config.policiesKey, null);
    return c && c.store ? c.store : null;
  }

  /* --------------------------- رسوم وأيام التوصيل --------------------------- */
  function getFees() {
    return request('GET', '/api/delivery-fees').then(function (res) {
      var d = res.ok && res.data;
      if (d && d.ok && Array.isArray(d.governorates)) {
        writeJSON(config.feesKey, { at: Date.now(), list: d.governorates });
        return { list: d.governorates, source: 'network', error: '' };
      }
      var cached = readJSON(config.feesKey, null);
      if (cached && cached.list) return { list: cached.list, source: 'cache', error: res.message || '' };
      return { list: [], source: 'none', error: res.ok ? '' : res.message };
    });
  }
  function cachedFees() {
    var c = readJSON(config.feesKey, null);
    return c && c.list ? c.list : [];
  }

  /* ------------------------------ المتاجر ------------------------------
     GET /api/merchants        → { ok, count, merchants:[{id,name,city,verified,productCount,...}] }
     GET /api/merchants/:id    → بطاقة المتجر + منتجاته
     POST /api/merchant-requests → { name, phone, city, sells, note? } · 201 / 422 / 429
     كلها لا ترمي أبدًا: الفشل يعود كـ{ error } وتُستخدم النسخة المخزّنة إن وُجدت. */
  function merchantListOf(d) {
    var l = (d && (d.merchants || d.shops || d.list)) || [];
    return Array.isArray(l) ? l : [];
  }

  function getMerchants() {
    return request('GET', '/api/merchants').then(function (res) {
      var d = res.ok && res.data;
      if (d && Array.isArray(d.merchants)) {
        writeJSON(config.merchantsKey, { at: Date.now(), list: d.merchants });
        return { list: d.merchants, source: 'network', error: '' };
      }
      var cached = readJSON(config.merchantsKey, null);
      if (cached && cached.list) return { list: cached.list, source: 'cache', error: res.message || '' };
      return { list: [], source: 'none', error: res.ok ? '' : res.message };
    });
  }

  function cachedMerchants() {
    var c = readJSON(config.merchantsKey, null);
    return c && c.list ? c.list : [];
  }

  function getMerchant(id) {
    var mid = String(id || '');
    if (!mid) return Promise.resolve({ merchant: null, products: [], source: 'none', error: '' });
    return request('GET', '/api/merchants/' + encodeURIComponent(mid)).then(function (res) {
      var d = res.ok && res.data;
      var m = d && (d.merchant || d.shop || (d.id ? d : null));
      if (m && (m.id || m.name)) {
        var list = (d.products || d.items || m.products || []);
        return { merchant: m, products: Array.isArray(list) ? list : [], source: 'network', error: '' };
      }
      return { merchant: null, products: [], source: 'none', error: res.ok ? 'لم نجد هذا المتجر.' : (res.message || '') };
    });
  }

  function createMerchantRequest(body) {
    return request('POST', '/api/merchant-requests', body, { timeoutMs: 20000 });
  }

  /* ------------------------- مساعد التسوّق (AI) ------------------------- */
  /**
   * @returns {Promise<{ok:boolean, answer:object|null, source:string, message:string}>}
   */
  function askGuide(question) {
    var q = String(question || '').trim();
    if (!q) return Promise.resolve({ ok: false, answer: null, source: '', message: 'اكتب سؤالك أولًا.' });
    return request('POST', '/api/guide/ask', { question: q, deviceId: deviceId() }, { timeoutMs: 22000 })
      .then(function (res) {
        if (res.ok && res.data && res.data.ok && res.data.answer) {
          return { ok: true, answer: res.data.answer, source: res.data.source || '', message: '', limits: res.data.limits || null };
        }
        return { ok: false, answer: null, source: '', message: res.message || 'تعذّر الوصول إلى المساعد الآن.', status: res.status };
      });
  }

  /* ------------------------------ الطلبات ------------------------------ */
  /** يحوّل طلب التطبيق إلى شكل الـAPI (city → governorate، id → productId). */
  function toApiOrder(order) {
    var c = order.customer || {};
    var method = order.paymentMethod || 'cash_on_delivery';
    return {
      customer: {
        name: c.name || '',
        phone: c.phone || '',
        governorate: c.governorate || c.city || '',
        area: c.area || '',
        address: c.address || '',
        notes: c.notes || ''
      },
      items: (order.items || []).map(function (it) {
        var line = { productId: it.productId || it.id, qty: Number(it.qty) || 1 };
        /* سطر الجملة صريح: الخادم لا يبدّل السعر تلقائيًا */
        if (it.wholesale) line.wholesale = true;
        return line;
      }),
      paymentMethod: method,
      transferRef: method === 'wallet' ? (order.transferRef || '') : '',
      clientRef: order.clientRef || uid('c'),
      source: 'app'
    };
  }

  /** يدمج ردّ الخادم في الطلب المحلي: الرقم والأسعار والإجمالي والتوصيل والدفع. */
  function applyServerResult(order, data) {
    var o = data && data.order;
    if (!o) return order;
    order.no = o.no;
    order.serverNo = o.no;
    order.status = o.statusLabel || order.status || 'جديد';
    order.statusCode = o.status;
    order.sync = 'synced';
    order.subtotal = o.subtotal;
    order.deliveryFee = o.deliveryFee;
    order.deliveryKnown = o.deliveryKnown !== false;
    order.total = o.total;
    order.at = o.createdAt || order.at;
    order.hasWholesale = !!o.hasWholesale;
    if (o.deliveryDays !== undefined && data.delivery) order.deliveryDays = data.delivery.days || o.deliveryDays;
    if (data.delivery) {
      order.deliveryDays = Number(data.delivery.days) || 0;
      order.deliveryNote = data.delivery.note || '';
      order.deliveryWaived = !!data.delivery.waived;
    }
    if (data.payment) {
      order.paymentMethod = data.payment.method || order.paymentMethod;
      order.paymentLabel = data.payment.methodLabel || '';
      order.paymentStatus = data.payment.status || 'unpaid';
      order.paymentStatusLabel = data.payment.statusLabel || '';
      order.wallets = Array.isArray(data.payment.wallets) ? data.payment.wallets : [];
      order.paymentInstructions = data.payment.instructions || '';
      if (order.wallets.length) writeJSON('sby.wallets.v1', { at: Date.now(), list: order.wallets });
    }
    if (Array.isArray(o.items) && o.items.length === (order.items || []).length) {
      order.items.forEach(function (it, i) {
        var s = o.items[i];
        it.price = s.price;            // السعر المعتمد هو سعر الخادم
        it.name = s.name || it.name;
        it.unit = s.unit || it.unit;
        it.lineTotal = s.lineTotal;
        if (s.wholesale !== undefined) it.wholesale = !!s.wholesale;
      });
    }
    if (data && data.whatsapp && data.whatsapp.url) order.whatsappUrl = data.whatsapp.url;
    return order;
  }

  /**
   * يرسل الطلب. لا يرفض أبدًا.
   * @returns {Promise<{online:boolean, order:object, no:string, duplicate:boolean, error:string, errors:Array}>}
   */
  function createOrder(order) {
    return request('POST', '/api/orders', toApiOrder(order)).then(function (res) {
      if (res.ok) {
        var applied = applyServerResult(order, res.data || {});
        return {
          online: true,
          order: applied,
          no: applied.no,
          duplicate: !!(res.data && res.data.duplicate),
          error: '',
          errors: []
        };
      }
      order.sync = 'offline';
      order.syncError = res.message;
      return {
        online: false,
        order: order,
        no: order.no,
        duplicate: false,
        error: res.message,
        status: res.status,
        errors: (res.data && res.data.errors) || []
      };
    });
  }

  /* ------------------------------ حالة الطلب ------------------------------ */
  function lookupOrder(no, phone) {
    var n = String(no || '').trim();
    var p = String(phone || '').trim();
    if (!n || !p) return Promise.resolve({ ok: false, order: null, kind: 'invalid', message: 'اكتب رقم الطلب ورقم الهاتف.' });
    return request('GET', '/api/orders/' + encodeURIComponent(n) + '?phone=' + encodeURIComponent(p))
      .then(function (res) {
        if (res.ok && res.data && res.data.order) {
          return { ok: true, order: res.data.order, payment: res.data.payment || null, kind: 'ok', message: '' };
        }
        return {
          ok: false,
          order: null,
          kind: res.status === 404 ? 'notfound' : res.kind,
          message: res.status === 404 ? 'لم نجد طلبًا بهذا الرقم والهاتف.' : res.message
        };
      });
  }

  /* ------------------------------ التقييمات ------------------------------ */
  function getReviews(productId, limit) {
    return request('GET', '/api/products/' + encodeURIComponent(productId) + '/reviews' + (limit ? '?limit=' + limit : ''))
      .then(function (res) {
        if (res.ok && res.data) return { ok: true, reviews: res.data.reviews || [], summary: res.data.summary || null, message: '' };
        return { ok: false, reviews: [], summary: null, message: res.message };
      });
  }

  function postReview(body) {
    return request('POST', '/api/reviews', body).then(function (res) {
      if (res.ok) return { ok: true, message: res.data && res.data.message ? res.data.message : 'شكرًا لتقييمك.', data: res.data };
      return { ok: false, message: res.message || 'تعذّر إرسال التقييم.' };
    });
  }

  /* ------------------------------ الصحة ------------------------------ */
  function health() {
    var t0 = Date.now();
    return request('GET', '/api/health', undefined, { timeoutMs: 8000 }).then(function (res) {
      return {
        ok: res.ok,
        ms: Date.now() - t0,
        features: (res.data && res.data.features) || {},
        message: res.ok ? '' : res.message
      };
    });
  }

  /* ------------------ الإعلانات وتحديثات الطلبات (١.٣-draft9) ------------------
     /api/announcements — الإعلانات المنشورة فقط، الأحدث أولًا، ولكل نسخة مفتاح
                          version يتغيّر مع كل تعديل (يُستخدم لشارة «جديد»).
     /api/orders/status — حالة طلب برقمه وحدها (بلا هاتف)، محدودة ٣٠ طلبًا لكل
                          ١٠ دقائق لكل IP، فالتطبيق يطلبها باقتصاد (١٠ طلبات كحد أقصى).
     كلاهما: مهلة ١٢ ثانية، محاولة إعادة واحدة عند فشل الشبكة أو انتهاء المهلة،
     ولا يرمي استثناءً أبدًا؛ عند الفشل نرجع آخر نسخة محفوظة على الجهاز. */
  var RETRY_KINDS = ['network', 'timeout'];

  function annListOf(raw) {
    var list = [];
    for (var i = 0; i < raw.length; i++) {
      var a = raw[i];
      if (!a) continue;
      var pub = a.published;
      if (!(pub === undefined || pub === true || pub === 1 || pub === '1' || pub === 'true')) continue;
      list.push({
        id: a.id, title: String(a.title || ''), body: String(a.body || ''),
        imageUrl: String(a.imageUrl || ''), pinned: !!a.pinned,
        createdAt: String(a.createdAt || a.updatedAt || ''), updatedAt: String(a.updatedAt || '')
      });
    }
    list.sort(function (x, y) {
      var px = x.pinned ? 1 : 0, py = y.pinned ? 1 : 0;
      if (px !== py) return py - px;                 /* المثبّت أولًا ثم الأحدث */
      return String(y.createdAt).localeCompare(String(x.createdAt));
    });
    return list;
  }

  function cachedAnnouncements() {
    var c = readJSON(config.annKey, null);
    if (!c || !Array.isArray(c.list)) return { at: 0, version: '', updatedAt: '', list: [] };
    return {
      at: Number(c.at) || 0, version: String(c.version || ''),
      updatedAt: String(c.updatedAt || ''), list: c.list
    };
  }

  /**
   * يجلب الإعلانات. لا يرفض أبدًا.
   * @returns {Promise<{ok:boolean, version:string, updatedAt:string, list:Array, at:number, stale:boolean, message:string}>}
   */
  function getAnnouncements(opts) {
    opts = opts || {};
    var timeoutMs = opts.timeoutMs || 12000;
    var cached = cachedAnnouncements();

    function attempt(n) {
      return request('GET', '/api/announcements', undefined, { timeoutMs: timeoutMs }).then(function (res) {
        if (res.ok && res.data && Array.isArray(res.data.announcements)) {
          var list = annListOf(res.data.announcements);
          var out = {
            ok: true, version: String(res.data.version || ''), updatedAt: String(res.data.updatedAt || ''),
            list: list, at: Date.now(), stale: false, message: ''
          };
          writeJSON(config.annKey, { at: out.at, version: out.version, updatedAt: out.updatedAt, list: list });
          return out;
        }
        if (n < 1 && RETRY_KINDS.indexOf(res.kind) >= 0) return attempt(n + 1);
        return {
          ok: false, version: cached.version, updatedAt: cached.updatedAt, list: cached.list,
          at: cached.at, stale: true, message: res.message || MSG_NETWORK
        };
      });
    }
    return attempt(0);
  }

  function cachedOrderStatus(number) {
    var all = readJSON(config.statusKey, null) || {};
    var v = all[String(number || '').trim()];
    if (!v || typeof v !== 'object') return { number: String(number || ''), status: '', statusLabel: '', updatedAt: '', at: 0 };
    return {
      number: String(v.number || number || ''), status: String(v.status || ''),
      statusLabel: String(v.statusLabel || ''), updatedAt: String(v.updatedAt || ''), at: Number(v.at) || 0
    };
  }

  function saveOrderStatus(st) {
    var all = readJSON(config.statusKey, null) || {};
    all[st.number] = { number: st.number, status: st.status, statusLabel: st.statusLabel, updatedAt: st.updatedAt, at: Date.now() };
    var keys = Object.keys(all);
    if (keys.length > 20) {                            /* آخر ٢٠ طلبًا فقط */
      keys.sort(function (a, b) { return (Number(all[a].at) || 0) - (Number(all[b].at) || 0); });
      while (keys.length > 20) delete all[keys.shift()];
    }
    writeJSON(config.statusKey, all);
  }

  /**
   * حالة طلب برقمه. يقبل شكل الخادم الحي {ok, order:{…}} والشكل المسطّح {ok, number, status, statusLabel}.
   * لا يرفض أبدًا.
   * @returns {Promise<{ok:boolean, kind:string, number:string, status:string, statusLabel:string, updatedAt:string, itemCount:number, totalQty:number, message:string}>}
   */
  function orderStatus(number, opts) {
    opts = opts || {};
    var no = String(number || '').trim();
    if (!no) return Promise.resolve({ ok: false, kind: 'invalid', number: '', status: '', statusLabel: '', updatedAt: '', itemCount: 0, totalQty: 0, message: 'رقم الطلب مطلوب.' });
    var timeoutMs = opts.timeoutMs || 12000;
    var cached = cachedOrderStatus(no);

    function attempt(n) {
      return request('GET', '/api/orders/status?number=' + encodeURIComponent(no), undefined, { timeoutMs: timeoutMs }).then(function (res) {
        var d = res.data || {};
        var o = (d.order && typeof d.order === 'object') ? d.order : d;
        if (res.ok && (o.status || o.statusLabel)) {
          var st = {
            ok: true, kind: 'ok', number: String(o.number || d.number || no),
            status: String(o.status || ''), statusLabel: String(o.statusLabel || ''),
            updatedAt: String(o.updatedAt || o.statusChangedAt || ''),
            itemCount: Number(o.itemCount) || 0, totalQty: Number(o.totalQty) || 0, message: ''
          };
          saveOrderStatus(st);
          return st;
        }
        if (res.status === 404) {
          return {
            ok: false, kind: 'notfound', number: no, status: '', statusLabel: '', updatedAt: '',
            itemCount: 0, totalQty: 0,
            message: (d && d.error) || 'لم نجد طلبًا بهذا الرقم'
          };
        }
        if (n < 1 && RETRY_KINDS.indexOf(res.kind) >= 0) return attempt(n + 1);
        return {
          ok: false, kind: res.kind || 'http', number: no,
          status: cached.status, statusLabel: cached.statusLabel, updatedAt: cached.updatedAt,
          itemCount: 0, totalQty: 0, message: res.message || MSG_NETWORK
        };
      });
    }
    return attempt(0);
  }

  function configure(opts) {
    for (var key in opts) if (Object.prototype.hasOwnProperty.call(opts, key)) config[key] = opts[key];
    return config;
  }

  global.SBYApi = {
    version: '1.3.1',
    configure: configure,
    config: config,
    baseUrl: base,
    isConfigured: isConfigured,
    uid: uid,
    deviceId: deviceId,
    getCatalog: getCatalog,
    cachedCatalog: cachedCatalog,
    getSlides: getSlides,
    cachedSlides: cachedSlides,
    getWholesale: getWholesale,
    cachedWholesale: cachedWholesale,
    getPolicies: getPolicies,
    cachedPolicies: cachedPolicies,
    getFees: getFees,
    cachedFees: cachedFees,
    getMerchants: getMerchants,
    cachedMerchants: cachedMerchants,
    getMerchant: getMerchant,
    createMerchantRequest: createMerchantRequest,
    askGuide: askGuide,
    toApiOrder: toApiOrder,
    createOrder: createOrder,
    lookupOrder: lookupOrder,
    getAnnouncements: getAnnouncements,
    cachedAnnouncements: cachedAnnouncements,
    orderStatus: orderStatus,
    cachedOrderStatus: cachedOrderStatus,
    getReviews: getReviews,
    postReview: postReview,
    health: health
  };
})(typeof window !== 'undefined' ? window : this);
