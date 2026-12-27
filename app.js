/* Storefront logic. Shared helpers are exposed as window.Shop for admin.html.
   You should not need to edit this file for a new shop (use config.js). */
(function () {
  'use strict';

  const cfg = window.SHOP_CONFIG || {};
  const SUPABASE_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
  const $ = (id) => document.getElementById(id);

  /* ---------------------------------------------------------------- helpers */
  const isConfigured = () =>
    /^https?:\/\/\S+$/.test((cfg.supabaseUrl || '').trim()) && !!(cfg.supabaseAnonKey || '').trim();

  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Accept only web links, inline images and relative paths (blocks "javascript:" etc.)
  function safeUrl(u) {
    const s = String(u || '').trim();
    if (!s) return '';
    if (/^data:image\//i.test(s)) return s;
    try {
      const url = new URL(s, location.href);
      return /^(https?|file):$/.test(url.protocol) ? url.href : '';
    } catch (e) { return ''; }
  }

  // A link that can be sent to someone else (used inside WhatsApp messages)
  function publicUrl(u) {
    const s = safeUrl(u);
    return /^https?:/i.test(s) ? s : '';
  }

  const money = (n) => `${cfg.currency || ''} ${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}`.trim();

  const discount = (p) => (p.original_price && p.original_price > p.price)
    ? Math.round((1 - p.price / p.original_price) * 100) : 0;

  // All photos of a product. Old products that only have image_url still work.
  function photoList(p) {
    const list = (Array.isArray(p.image_urls) ? p.image_urls : []).filter((u) => typeof u === 'string' && u.trim());
    return list.length ? list : (p.image_url ? [p.image_url] : []);
  }

  function normalize(p) {
    const images = photoList(p);
    return {
      id: String(p.id),
      item_code: p.item_code || '',
      name: p.name || 'Unnamed item',
      category: p.category || '',
      offer_label: p.offer_label || '',
      price: Number(p.price) || 0,
      original_price: p.original_price == null || p.original_price === '' ? null : Number(p.original_price),
      description: p.description || '',
      image_url: images[0] || '', // main photo: WhatsApp, cart and sharing use this
      image_urls: images,
      in_stock: p.in_stock !== false,
      created_at: p.created_at || ''
    };
  }

  const shopLink = (p) => {
    const url = new URL('./', location.href);
    url.searchParams.set('item', p.item_code || p.id);
    return url.href;
  };

  function caption(p) {
    const off = discount(p);
    return [
      p.offer_label ? `🎉 ${p.offer_label.toUpperCase()} 🎉` : '✨ NEW IN ✨',
      '',
      `🛍️ ${p.name}${p.item_code ? ` (${p.item_code})` : ''}`,
      p.description,
      '',
      off ? `💰 Now ${money(p.price)}  (was ${money(p.original_price)}, ${off}% OFF)` : `💰 ${money(p.price)}`,
      p.in_stock ? '✅ In stock' : '⏳ Currently out of stock',
      '',
      `🔗 Order here: ${shopLink(p)}`,
      `🏬 ${cfg.shopName}`,
      '',
      cfg.hashtags || ''
    ].filter((line, i, all) => line !== '' || all[i - 1] !== '').join('\n').trim();
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;opacity:0';
      (document.querySelector('dialog[open]') || document.body).appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      ta.remove();
      return ok;
    }
  }

  async function imageFile(p) {
    const res = await fetch(safeUrl(p.image_url));
    if (!res.ok) throw new Error('Image not available');
    const blob = await res.blob();
    const ext = (blob.type.split(';')[0].split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace('svg+xml', 'svg');
    const base = (p.item_code || p.name).replace(/[^\w-]+/g, '-').slice(0, 40) || 'product';
    return new File([blob], `${base}.${ext}`, { type: blob.type });
  }

  async function downloadImage(p) {
    if (!safeUrl(p.image_url)) { toast('This product has no photo'); return false; }
    try {
      const file = await imageFile(p);
      const href = URL.createObjectURL(file);
      const a = Object.assign(document.createElement('a'), { href, download: file.name });
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(href), 4000);
      return true;
    } catch (e) {
      window.open(safeUrl(p.image_url), '_blank', 'noopener');
      return false;
    }
  }

  let toastTimer;
  function toast(message) {
    let el = document.querySelector('.toast');
    if (!el) {
      el = Object.assign(document.createElement('div'), { className: 'toast' });
      el.setAttribute('role', 'status');
    }
    // An open <dialog> sits above everything else, so the toast must live inside it
    (document.querySelector('dialog[open]') || document.body).appendChild(el);
    el.textContent = message;
    requestAnimationFrame(() => el.classList.add('show'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  // Sets the theme colour and picks black or white text, whichever reads better
  function applyTheme() {
    let hex = String(cfg.themeColor || '').trim().replace('#', '');
    if (hex.length === 3) hex = hex.replace(/./g, '$&$&');
    if (!/^[0-9a-f]{6}$/i.test(hex)) hex = '0f766e';
    const [r, g, b] = [0, 2, 4].map((i) => {
      const c = parseInt(hex.substr(i, 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const onTheme = 1.05 / (lum + 0.05) >= (lum + 0.05) / 0.05 ? '#ffffff' : '#000000';
    document.documentElement.style.setProperty('--theme', '#' + hex);
    document.documentElement.style.setProperty('--on-theme', onTheme);
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = Object.assign(document.createElement('meta'), { name: 'theme-color' });
      document.head.appendChild(meta);
    }
    meta.content = '#' + hex;
  }

  let libPromise;
  function loadSupabase() {
    if (window.supabase) return Promise.resolve(window.supabase);
    if (!libPromise) {
      libPromise = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        const fail = () => { libPromise = null; s.remove(); reject(new Error('Could not load Supabase')); };
        const timer = setTimeout(fail, 8000);
        s.src = SUPABASE_CDN;
        s.onload = () => { clearTimeout(timer); resolve(window.supabase); };
        s.onerror = () => { clearTimeout(timer); fail(); };
        document.head.appendChild(s);
      });
    }
    return libPromise;
  }

  window.Shop = {
    cfg, isConfigured, esc, safeUrl, money, discount, normalize, caption,
    copyText, downloadImage, toast, applyTheme, loadSupabase
  };

  applyTheme();
  if (!$('grid')) return; // admin.html only needs the helpers above

  /* ------------------------------------------------------------- storefront */
  const state = { products: [], category: 'All', query: '', sort: 'new', cart: [] };
  const slug = String(cfg.shopName || 'shop').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const CART_KEY = `cart:${slug}`;
  const CUSTOMER_KEY = `customer:${slug}`;
  const findProduct = (id) => state.products.find((p) => p.id === id);

  const store = {
    get(key, fallback) {
      try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode: cart lasts until reload */ }
    }
  };

  function openWhatsApp(text) {
    const number = String(cfg.whatsappNumber || '').replace(/\D/g, '');
    const a = Object.assign(document.createElement('a'), {
      href: `https://wa.me/${number}?text=${encodeURIComponent(text)}`,
      target: '_blank',
      rel: 'noopener'
    });
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  // Footer icons, inline so nothing extra is downloaded (artwork: Simple Icons, CC0)
  const SOCIAL_ICONS = {
    Instagram: 'M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077',
    Facebook: 'M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z',
    TikTok: 'M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z'
  };
  const socialIcon = (label) =>
    `<span class="s-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="${SOCIAL_ICONS[label]}"/></svg></span>`;

  function renderShopInfo() {
    const name = cfg.shopName || 'Shop';
    $('shopName').textContent = name;
    $('tagline').textContent = cfg.tagline || '';

    const logo = $('logo');
    const initial = Array.from(name.trim())[0].toUpperCase();
    logo.textContent = initial;
    if (safeUrl(cfg.logoUrl)) {
      const img = new Image();
      img.alt = `${name} logo`;
      img.onload = () => {
        logo.replaceChildren(img);
        const small = document.querySelector('.f-logo');
        if (small) small.replaceChildren(img.cloneNode());
      };
      img.src = safeUrl(cfg.logoUrl);
    }

    const social = cfg.socialLinks || {};
    const links = [['Instagram', social.instagram], ['Facebook', social.facebook], ['TikTok', social.tiktok]]
      .filter(([, url]) => publicUrl(url))
      .map(([label, url]) => `<a href="${esc(publicUrl(url))}" target="_blank" rel="noopener">${socialIcon(label)}${label}</a>`)
      .join('');

    const icon = (paths) =>
      `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
    const line = (paths, text) => (text ? `<p class="f-line">${icon(paths)}<span>${esc(text)}</span></p>` : '');
    const maps = publicUrl(cfg.googleMapsLink);
    const number = String(cfg.whatsappNumber || '').replace(/\D/g, '');
    const chat = number && `https://wa.me/${number}?text=${encodeURIComponent(`Hello ${name}! I have a question.`)}`;

    const visit = cfg.address || cfg.openingHours || maps ? `
      <div class="f-col">
        <h3>Visit us</h3>
        ${line('<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>', cfg.address)}
        ${line('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', cfg.openingHours)}
        ${maps ? `<a class="f-map" href="${esc(maps)}" target="_blank" rel="noopener">Get directions →</a>` : ''}
      </div>` : '';

    $('footer').innerHTML = `
      <div class="f-grid">
        <div class="f-col">
          <div class="f-logo">${esc(initial)}</div>
          <h2>${esc(name)}</h2>
          ${cfg.tagline ? `<p class="f-tag">${esc(cfg.tagline)}</p>` : ''}
          ${chat ? `<a class="f-wa" href="${esc(chat)}" target="_blank" rel="noopener">${icon('<path d="M21 11.5a8.4 8.4 0 0 1-12.6 7.3L3 21l2.2-5.4A8.4 8.4 0 1 1 21 11.5Z"/>')}Chat on WhatsApp</a>` : ''}
        </div>
        ${visit}
        ${links ? `<div class="f-col"><h3>Follow us</h3><div class="socials">${links}</div></div>` : ''}
      </div>
      <p class="f-copy">© ${new Date().getFullYear()} ${esc(name)}. All rights reserved.</p>`;
  }

  /* ---- catalogue ---- */
  function categories() {
    const seen = new Map();
    ['All', ...(cfg.defaultCategories || []), ...state.products.map((p) => p.category)].forEach((c) => {
      const label = String(c || '').trim();
      if (label && !seen.has(label.toLowerCase())) seen.set(label.toLowerCase(), label);
    });
    return [...seen.values()];
  }

  function inCategory(p, category) {
    if (category === 'All') return true;
    const want = category.toLowerCase();
    if (p.category.trim().toLowerCase() === want) return true;
    // "Offers" and "Best Sales" also collect matching items from other categories
    if (want === 'offers') return discount(p) > 0 || /offer|off\b|sale price/i.test(p.offer_label);
    if (want === 'best sales') return /best/i.test(p.offer_label);
    return false;
  }

  function visibleProducts() {
    const words = state.query.toLowerCase().split(/\s+/).filter(Boolean);
    const list = state.products.filter((p) => {
      if (!inCategory(p, state.category)) return false;
      const hay = `${p.name} ${p.item_code} ${p.category} ${p.offer_label} ${p.description}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
    const newest = (a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0);
    if (state.sort === 'low') return list.sort((a, b) => a.price - b.price || newest(a, b));
    if (state.sort === 'high') return list.sort((a, b) => b.price - a.price || newest(a, b));
    return list.sort(newest);
  }

  function renderPills() {
    $('pills').innerHTML = categories().map((c) =>
      `<button class="pill" data-cat="${esc(c)}" aria-pressed="${c === state.category}">${esc(c)}</button>`).join('');
  }

  function photo(p, lazy) {
    const src = safeUrl(p.image_url);
    return src
      ? `<img src="${esc(src)}" alt="${esc(p.name)}" width="600" height="600" decoding="async"${lazy ? ' loading="lazy"' : ''}>`
      : `<div class="noimg" aria-hidden="true">${esc(Array.from(p.name)[0])}</div>`;
  }

  /* ---- photo slider (used by the cards and the gallery) ---- */
  const photosOf = (p) => p.image_urls.map(safeUrl).filter(Boolean);
  const position = (track) => Math.round(track.scrollLeft / (track.clientWidth || 1));

  // Extra photos are downloaded only when the customer gets close to them
  function hydrate(track, i) {
    [i - 1, i, i + 1].forEach((n) => {
      const img = track.children[n] && track.children[n].querySelector('img[data-src]');
      if (img) { img.src = img.dataset.src; img.removeAttribute('data-src'); }
    });
  }

  function showCount(track, i) {
    const total = track.children.length;
    if (track.id === 'gTrack') {
      viewIndex = i;
      $('gCount').textContent = `${i + 1} / ${total}`;
      [...$('gThumbs').children].forEach((t, n) => t.setAttribute('aria-current', n === i));
      const thumb = $('gThumbs').children[i];
      if (thumb) $('gThumbs').scrollLeft = thumb.offsetLeft - ($('gThumbs').clientWidth - thumb.clientWidth) / 2;
      return;
    }
    const badge = track.parentElement.querySelector('.shots');
    if (badge) badge.textContent = `${i + 1}/${total}`;
  }

  function showPhoto(track, i, instant) {
    hydrate(track, i);
    if (i !== position(track)) track.dataset.target = i;
    track.scrollTo({ left: i * track.clientWidth, behavior: instant ? 'instant' : 'auto' });
    showCount(track, i);
  }

  function stepPhoto(track, delta) {
    const total = track.children.length;
    const from = track.dataset.target ? Number(track.dataset.target) : position(track);
    showPhoto(track, (from + delta + total) % total);
  }

  function onPhotoScroll(e) {
    const track = e.target;
    if (!track.classList || !track.classList.contains('track') || !track.clientWidth) return;
    const i = position(track);
    if (track.dataset.target) {
      if (Number(track.dataset.target) !== i) return; // still gliding to the chosen photo
      delete track.dataset.target;
    }
    hydrate(track, i);
    showCount(track, i);
  }

  // A finger or mouse on the photo takes over from any arrow animation
  function releaseTarget(e) {
    const track = e.target.closest('.track');
    if (track) delete track.dataset.target;
  }

  const arrows = `
    <button class="nav prev" data-act="prev" aria-label="Previous photo">‹</button>
    <button class="nav next" data-act="next" aria-label="Next photo">›</button>`;

  function cardPhotos(p) {
    const shots = photosOf(p);
    if (!shots.length) return photo(p, true);
    const total = shots.length;
    const slides = shots.map((src, i) => `
      <button class="slide" data-act="view" data-i="${i}"${i ? ' tabindex="-1"' : ''} aria-label="View photo ${i + 1} of ${total}: ${esc(p.name)}">
        <img ${i ? `data-src="${esc(src)}" alt=""` : `src="${esc(src)}" alt="${esc(p.name)}" loading="lazy"`} width="600" height="600" decoding="async">
      </button>`).join('');
    return `<div class="track">${slides}</div>${total > 1 ? `${arrows}<span class="badge shots">1/${total}</span>` : ''}`;
  }

  /* ---- full-screen gallery ---- */
  let viewing = null; // id of the product open in the gallery
  let viewIndex = 0;  // photo showing now (a closed dialog can no longer be measured)

  function openGallery(p, start) {
    const shots = photosOf(p);
    viewing = p.id;
    $('gallery').classList.toggle('single', shots.length < 2);
    $('gName').textContent = p.name;
    $('gTrack').innerHTML = shots.map((src, i) => `
      <div class="slide"><img data-src="${esc(src)}" alt="${esc(p.name)}, photo ${i + 1}" decoding="async"></div>`).join('');
    $('gThumbs').innerHTML = shots.length > 1 ? shots.map((src, i) => `
      <button data-i="${i}" aria-label="Show photo ${i + 1}"><img src="${esc(src)}" alt="" loading="lazy" decoding="async"></button>`).join('') : '';
    delete $('gTrack').dataset.target;
    $('gallery').showModal();
    document.body.classList.add('locked');
    showPhoto($('gTrack'), start, true);
  }

  // Leave the card showing the photo the customer was last looking at
  function onGalleryClose() {
    document.body.classList.remove('locked');
    const card = [...$('grid').querySelectorAll('.card')].find((c) => c.dataset.id === viewing);
    const track = card && card.querySelector('.track');
    if (track) showPhoto(track, viewIndex, true);
  }

  function bindPhotoEvents() {
    $('grid').addEventListener('scroll', onPhotoScroll, { capture: true, passive: true });
    $('gTrack').addEventListener('scroll', onPhotoScroll, { passive: true });
    ['pointerdown', 'wheel'].forEach((type) => {
      $('grid').addEventListener(type, releaseTarget, { passive: true });
      $('gallery').addEventListener(type, releaseTarget, { passive: true });
    });
    // Start loading the second photo as soon as a finger or mouse reaches the first
    $('grid').addEventListener('pointerover', (e) => {
      const box = e.target.closest('.photo');
      const track = box && box.querySelector('.track');
      if (track) hydrate(track, position(track));
    });
    $('gallery').addEventListener('click', (e) => {
      const thumb = e.target.closest('#gThumbs [data-i]');
      if (thumb) showPhoto($('gTrack'), Number(thumb.dataset.i));
      const arrow = e.target.closest('[data-act]');
      if (arrow) stepPhoto($('gTrack'), arrow.dataset.act === 'next' ? 1 : -1);
    });
    $('gallery').addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      stepPhoto($('gTrack'), e.key === 'ArrowRight' ? 1 : -1);
    });
    $('gClose').addEventListener('click', () => $('gallery').close());
    $('gallery').addEventListener('close', onGalleryClose);
  }

  function cardHtml(p) {
    const off = discount(p);
    const disabled = p.in_stock ? '' : ' disabled';
    return `
      <article class="card${p.in_stock ? '' : ' sold'}" data-id="${esc(p.id)}">
        <div class="photo">
          ${cardPhotos(p)}
          ${p.offer_label ? `<span class="badge offer">${esc(p.offer_label)}</span>` : ''}
          ${off > 0 ? `<span class="badge pct">-${off}%</span>` : ''}
          <span class="badge stock${p.in_stock ? '' : ' out'}">${p.in_stock ? 'In Stock' : 'Out of Stock'}</span>
        </div>
        <div class="body">
          <h2 class="name">${esc(p.name)}</h2>
          ${p.item_code ? `<p class="code">Code: ${esc(p.item_code)}</p>` : ''}
          ${p.description ? `<p class="desc">${esc(p.description)}</p>` : ''}
          <div class="prices">
            <span class="price">${esc(money(p.price))}</span>
            ${off > 0 || (p.original_price > p.price) ? `<s class="was">${esc(money(p.original_price))}</s>` : ''}
          </div>
          <div class="actions">
            <button class="btn btn-wa" data-act="order"${disabled}>Order on WhatsApp</button>
            <button class="btn btn-add" data-act="add"${disabled}>Add to Cart</button>
            <button class="btn btn-ghost" data-act="share" aria-label="Share ${esc(p.name)}" title="Share">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>
            </button>
          </div>
        </div>
      </article>`;
  }

  function renderGrid() {
    const list = visibleProducts();
    $('grid').innerHTML = list.length
      ? list.map(cardHtml).join('')
      : `<p class="empty">${state.products.length ? 'No products match your search.' : 'New products are coming soon.'}</p>`;
  }

  /* ---- single-item order ---- */
  function orderMessage(p) {
    const photoLink = publicUrl(p.image_url);
    return [
      `Hello ${cfg.shopName}! I would like to order:`,
      '',
      `*${p.name}*`,
      p.item_code && `Item Code: ${p.item_code}`,
      p.offer_label && `Offer: ${p.offer_label}`,
      `Price: ${money(p.price)}`,
      photoLink && `Photo: ${photoLink}`
    ].filter((line) => line !== false && line !== undefined).join('\n');
  }

  /* ---- cart ---- */
  function saveCart() {
    store.set(CART_KEY, state.cart);
    renderCart();
  }

  function addToCart(p) {
    const line = state.cart.find((i) => i.id === p.id);
    if (line) line.qty = Math.min(line.qty + 1, 99);
    else state.cart.push({ id: p.id, qty: 1, item: p });
    saveCart();
    toast(`Added: ${p.name}`);
  }

  // Cart lines keep a copy of the product; refresh it so prices are never stale
  function syncCart() {
    const before = state.cart.length;
    state.cart = state.cart.filter((line) => findProduct(line.id));
    state.cart.forEach((line) => { line.item = findProduct(line.id); });
    if (state.cart.length < before) toast('Some cart items are no longer available');
    store.set(CART_KEY, state.cart);
  }

  const orderable = () => state.cart.filter((l) => l.item.in_stock);
  const cartTotal = () => orderable().reduce((sum, l) => sum + l.item.price * l.qty, 0);

  function renderCart() {
    const count = state.cart.reduce((n, l) => n + l.qty, 0);
    $('count').textContent = count;
    $('count').hidden = !count;
    $('cartBtn').setAttribute('aria-label', `Open cart, ${count} items`);
    $('total').textContent = money(cartTotal());
    $('sendOrder').disabled = !orderable().length;
    $('fields').hidden = !state.cart.length;
    $('cartItems').innerHTML = state.cart.length
      ? state.cart.map(({ id, qty, item }) => `
        <div class="item" data-id="${esc(id)}">
          ${photo(item, false)}
          <div class="item-main">
            <p class="item-name">${esc(item.name)}</p>
            <p class="item-sub">${item.item_code ? `${esc(item.item_code)} · ` : ''}${esc(money(item.price))} × ${qty} = <b>${esc(money(item.price * qty))}</b></p>
            ${item.in_stock ? '' : '<p class="warn">Out of stock: not included in the order</p>'}
            <div class="qty">
              <button data-qty="-1" aria-label="Decrease quantity">−</button>
              <span>${qty}</span>
              <button data-qty="1" aria-label="Increase quantity">+</button>
              <button class="remove" data-remove>Remove</button>
            </div>
          </div>
        </div>`).join('')
      : '<p class="empty">Your cart is empty.</p>';
  }

  function cartMessage() {
    const lines = [`Hello ${cfg.shopName}! I would like to place this order:`, ''];
    orderable().forEach(({ qty, item }, i) => {
      lines.push(`${i + 1}. *${item.name}*${item.item_code ? ` (${item.item_code})` : ''}`);
      if (item.offer_label) lines.push(`   Offer: ${item.offer_label}`);
      lines.push(`   Qty: ${qty} × ${money(item.price)} = ${money(item.price * qty)}`);
      if (publicUrl(item.image_url)) lines.push(`   Photo: ${publicUrl(item.image_url)}`);
      lines.push('');
    });
    lines.push(`*Total: ${money(cartTotal())}*`);
    const name = $('custName').value.trim();
    const address = $('custAddr').value.trim();
    if (name || address) lines.push('');
    if (name) lines.push(`Name: ${name}`);
    if (address) lines.push(`Delivery Address: ${address}`);
    return lines.join('\n');
  }

  function setCartOpen(open) {
    document.body.classList.toggle('cart-open', open);
    document.body.classList.toggle('locked', open);
    if (open) setTimeout(() => $('closeCart').focus(), 50);
    else $('cartBtn').focus();
  }

  /* ---- sharing ---- */
  let sharing = null;

  function openShare(p) {
    const share = sharing = { product: p, file: null };
    const text = caption(p);
    $('shareText').value = text;
    $('nativeShare').hidden = !navigator.share;
    $('savePhoto').hidden = !safeUrl(p.image_url);
    $('shareDialog').showModal();
    copyText(text).then((ok) => { if (ok) toast('Caption copied! Paste it on Instagram or Facebook'); });
    // Fetch the photo now, so "Share…" can attach it the moment it is tapped
    if (navigator.canShare && safeUrl(p.image_url)) {
      imageFile(p).then((file) => { share.file = file; }).catch(() => {});
    }
  }

  async function nativeShare() {
    const { file } = sharing;
    const data = { text: $('shareText').value };
    if (file && /jpe?g|png|webp/.test(file.type) && navigator.canShare({ files: [file] })) data.files = [file];
    try {
      await navigator.share(data);
    } catch (e) {
      if (e.name !== 'AbortError') toast('Sharing not available. Use Copy caption');
    }
  }

  /* ---- events ---- */
  function bindEvents() {
    $('search').addEventListener('input', (e) => { state.query = e.target.value; renderGrid(); });
    $('sort').addEventListener('change', (e) => { state.sort = e.target.value; renderGrid(); });

    $('pills').addEventListener('click', (e) => {
      const pill = e.target.closest('.pill');
      if (!pill) return;
      state.category = pill.dataset.cat;
      $('pills').querySelectorAll('.pill').forEach((b) => b.setAttribute('aria-pressed', b === pill));
      renderGrid();
    });

    $('grid').addEventListener('click', (e) => {
      const button = e.target.closest('[data-act]');
      if (!button) return;
      const p = findProduct(button.closest('.card').dataset.id);
      if (!p) return;
      if (button.dataset.act === 'order') openWhatsApp(orderMessage(p));
      if (button.dataset.act === 'add') addToCart(p);
      if (button.dataset.act === 'share') openShare(p);
      if (button.dataset.act === 'view') openGallery(p, Number(button.dataset.i));
      if (button.dataset.act === 'prev' || button.dataset.act === 'next') {
        stepPhoto(button.closest('.photo').querySelector('.track'), button.dataset.act === 'next' ? 1 : -1);
      }
    });
    bindPhotoEvents();

    $('cartBtn').addEventListener('click', () => setCartOpen(true));
    $('closeCart').addEventListener('click', () => setCartOpen(false));
    $('overlay').addEventListener('click', () => setCartOpen(false));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.body.classList.contains('cart-open')) setCartOpen(false);
    });

    $('cartItems').addEventListener('click', (e) => {
      const row = e.target.closest('.item');
      if (!row) return;
      const line = state.cart.find((l) => l.id === row.dataset.id);
      const step = e.target.closest('[data-qty]');
      if (step) line.qty = Math.min(line.qty + Number(step.dataset.qty), 99);
      if (e.target.closest('[data-remove]')) line.qty = 0;
      state.cart = state.cart.filter((l) => l.qty > 0);
      saveCart();
    });

    const saveCustomer = () => store.set(CUSTOMER_KEY, { name: $('custName').value, address: $('custAddr').value });
    $('custName').addEventListener('input', saveCustomer);
    $('custAddr').addEventListener('input', saveCustomer);
    $('sendOrder').addEventListener('click', () => openWhatsApp(cartMessage()));

    $('nativeShare').addEventListener('click', nativeShare);
    $('copyCaption').addEventListener('click', async () =>
      toast(await copyText($('shareText').value) ? 'Caption copied' : 'Press and hold the text to copy'));
    $('copyLink').addEventListener('click', async () =>
      toast(await copyText(shopLink(sharing.product)) ? 'Link copied' : 'Could not copy the link'));
    $('savePhoto').addEventListener('click', async () => {
      if (await downloadImage(sharing.product)) toast('Photo downloaded');
    });
    $('closeShare').addEventListener('click', () => $('shareDialog').close());

    // Keep the cart in step across browser tabs
    window.addEventListener('storage', (e) => {
      if (e.key !== CART_KEY) return;
      state.cart = store.get(CART_KEY, []);
      renderCart();
    });
  }

  /* ---- data ---- */
  async function loadData() {
    const fallback = () => (cfg.fallbackProducts || []).map(normalize);
    if (!isConfigured()) return { products: fallback(), live: false, failed: false };
    try {
      const lib = await loadSupabase();
      const sb = lib.createClient(cfg.supabaseUrl.trim(), cfg.supabaseAnonKey.trim(),
        { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'shop-public' } });

      // The banner loads on its own so it can never delay the products
      sb.from('store_settings').select('banner_text,banner_active').eq('id', 1).maybeSingle()
        .then(({ data }) => {
          if (data && data.banner_active && data.banner_text) {
            $('banner').textContent = data.banner_text;
            $('banner').hidden = false;
          }
        });

      const { data, error } = await sb.from('products').select('*')
        .order('created_at', { ascending: false })
        .abortSignal(AbortSignal.timeout ? AbortSignal.timeout(9000) : new AbortController().signal);
      if (error) throw error;
      return { products: data.map(normalize), live: true, failed: false };
    } catch (err) {
      console.warn('Using fallback products:', err.message || err);
      return { products: fallback(), live: false, failed: true };
    }
  }

  function showSharedItem() {
    const wanted = (new URLSearchParams(location.search).get('item') || '').trim().toLowerCase();
    if (!wanted) return;
    const p = state.products.find((x) => x.id.toLowerCase() === wanted || x.item_code.toLowerCase() === wanted);
    if (!p) { toast('Sorry, that item is no longer available'); return; }
    const card = [...$('grid').querySelectorAll('.card')].find((c) => c.dataset.id === p.id);
    card.classList.add('highlight');
    requestAnimationFrame(() => card.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    setTimeout(() => card.classList.remove('highlight'), 6000);
  }

  async function init() {
    renderShopInfo();
    const saved = store.get(CART_KEY, []);
    state.cart = Array.isArray(saved) ? saved.filter((l) => l && l.item && l.qty > 0) : [];
    const customer = store.get(CUSTOMER_KEY, {});
    $('custName').value = customer.name || '';
    $('custAddr').value = customer.address || '';
    bindEvents();
    renderPills();
    renderCart();

    const { products, failed } = await loadData();
    state.products = products;
    if (failed) {
      $('notice').textContent = 'We could not load the latest products. Please refresh, or message us on WhatsApp.';
      $('notice').hidden = false;
    } else {
      syncCart(); // never drop cart items just because the network failed
    }
    renderPills();
    renderGrid();
    renderCart();
    showSharedItem();
  }

  init();
})();
