/* =====================================================================
   SHOP CONFIG: this is the only JavaScript file you edit for a new shop.
   (Also edit the Open Graph tags at the top of index.html.)
   ===================================================================== */
(function () {
  // Draws the built-in sample pictures. Real products use your uploaded photos.
  function sampleArt(label, from, to) {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="' + from + '"/><stop offset="1" stop-color="' + to + '"/>' +
      '</linearGradient></defs><rect width="600" height="600" fill="url(#g)"/>' +
      '<circle cx="300" cy="270" r="120" fill="#fff" opacity=".35"/>' +
      '<text x="300" y="470" font-family="system-ui,sans-serif" font-size="40" font-weight="700" ' +
      'text-anchor="middle" fill="#222">' + label + '</text></svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  window.SHOP_CONFIG = {
    // ---- Identity ----
    shopName: 'Ethnic Grace',
    tagline: 'Everyday style, delivered island-wide',
    logoUrl: 'logo.jpeg',              // empty = circle with the first letter of shopName
    themeColor: '#0f766e',    // hex colour; text colour adjusts automatically

    // ---- Money and orders ----
    currency: 'LKR',
    whatsappNumber: '94751155107', // CHANGE THIS: digits only, with country code

    // ---- Visit us ----
    address: 'Wattala, Colombo , Sri Lanka',
  //  googleMapsLink: 'https://maps.google.com/?q=Galle+Road+Colombo+03',
    openingHours: 'Mon - Sun: 9.00 AM - 7.00 PM',

    // ---- Social (leave '' to hide) ----
    socialLinks: {
      instagram: 'https://www.instagram.com/velmora.byaflah?fqnt=anU3dm53a3U0b24y',
      facebook: 'https://www.facebook.com/share/1GbyLeMsx6/',
      tiktok: ''
    },
    hashtags: '#SriLanka #ShopLocal',

    // ---- Category pills (custom categories from products are added automatically) ----
    defaultCategories: ['Best Sales', 'Offers', "Women's", "Men's"],

    // ---- Supabase (leave empty to run in demo mode) ----
    supabaseUrl: 'https://eroecwasstnwdbmjeniq.supabase.co',      // e.g. https://abcdxyz.supabase.co
    supabaseAnonKey: 'sb_publishable__d0mdu9Ij_cPEGIs2LRDKg_g9zZfqLK',  // the "publishable" key (sb_publishable_...) or legacy anon key.
                          // NEVER put a secret or service_role key here.

    // ---- Sample products (shown until Supabase is connected, or if it is unreachable) ----
    // Once your shop is live you can set this to [] so customers never see samples.
    fallbackProducts: [
      {
        id: 'demo-1', item_code: 'WM-101', name: 'Linen Button Blouse', category: "Women's",
        offer_label: 'Christmas Offer', price: 3450, original_price: 4500,
        description: 'Breathable linen blend with a relaxed fit. Easy to wear to work or out.',
        image_url: sampleArt('Linen Blouse', '#fde68a', '#fca5a5'),
        in_stock: true, created_at: '2026-12-20T10:00:00Z'
      },
      {
        id: 'demo-2', item_code: 'MN-201', name: 'Classic Oxford Shirt', category: "Men's",
        offer_label: 'Best Sale', price: 3900, original_price: null,
        description: 'Soft cotton oxford with a neat collar. Our most re-ordered shirt.',
        image_url: sampleArt('Oxford Shirt', '#bfdbfe', '#a5b4fc'),
        in_stock: true, created_at: '2026-12-18T10:00:00Z'
      },
      {
        id: 'demo-3', item_code: 'OF-301', name: 'Wrap Midi Dress', category: 'Offers',
        offer_label: '20% Off', price: 5200, original_price: 6500,
        description: 'Flattering wrap cut with side pockets and a soft, flowing skirt.',
        image_url: sampleArt('Midi Dress', '#fbcfe8', '#c4b5fd'),
        in_stock: true, created_at: '2026-12-15T10:00:00Z'
      },
      {
        id: 'demo-4', item_code: 'MN-202', name: 'Stretch Chino Trousers', category: "Men's",
        offer_label: '', price: 4750, original_price: null,
        description: 'Slim straight chinos with just enough stretch for all-day comfort.',
        image_url: sampleArt('Chino Trousers', '#d9f99d', '#99f6e4'),
        in_stock: false, created_at: '2026-12-10T10:00:00Z'
      }
    ]
  };
})();
