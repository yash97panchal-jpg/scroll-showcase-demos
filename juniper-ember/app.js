import { items, tables, options, customPrice } from '/data.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = $('#main');
const money = n => '₹' + n.toLocaleString('en-IN');
const esc = s => String(s).replace(/[&<>"']/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[x]));
const img = (name, alt, extra = 'loading="lazy" decoding="async"') => `<img src="/assets/${name}.jpg" alt="${esc(alt)}" ${extra}>`;
const prefersReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Curated Lucide icon paths (consistent 24x24 stroke-width 1.6)
const icons = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  cupSoda: '<path d="m6 8 1.75 12.28a2 2 0 0 0 2 1.72h4.54a2 2 0 0 0 2-1.72L18 8"/><path d="M5 8h14"/><path d="M7 15a6.47 6.47 0 0 1 5 0 6.47 6.47 0 0 0 5 0"/><path d="m12 8 1-6h2"/>',
  thermometer: '<path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z"/><path d="M12 10v6"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/>',
  armchair: '<path d="M19 9V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v3"/><path d="M3 16a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-9a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0z"/><path d="M5 18v2"/><path d="M19 18v2"/>',
  arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  compass: '<circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>'
};
const svg = (name, size = 20) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || ''}</svg>`;

// Bag state
let bag = [];
try {
  bag = JSON.parse(localStorage.getItem('je-bag') || '[]');
  if (!Array.isArray(bag)) bag = [];
} catch {}
bag = bag.filter(x => x && typeof x.key === 'string' && typeof x.name === 'string' && Number.isInteger(x.qty) && x.qty > 0 && x.qty <= 20 && Number.isFinite(x.price));

function saveBag() {
  try { localStorage.setItem('je-bag', JSON.stringify(bag)); } catch {}
  $('#bag-count').textContent = bag.reduce((s, x) => s + x.qty, 0);
}
saveBag();

// Theme state
let theme;
try { theme = localStorage.getItem('je-theme'); } catch {}
document.documentElement.dataset.theme = theme === 'day' ? 'day' : 'night';

function updateTheme() {
  const isNight = document.documentElement.dataset.theme === 'night';
  $('#theme-icon').innerHTML = isNight ? icons.sun : icons.moon;
  $('#theme').setAttribute('aria-label', isNight ? 'Switch to day theme' : 'Switch to night theme');
}
updateTheme();
$('#theme').onclick = () => {
  const next = document.documentElement.dataset.theme === 'night' ? 'day' : 'night';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('je-theme', next); } catch {}
  updateTheme();
};

// Mobile nav
$('#nav-toggle').onclick = () => {
  const open = $('#navigation').classList.toggle('open');
  $('#nav-toggle').setAttribute('aria-expanded', String(open));
};

const path = location.pathname.replace(/\/$/, '') || '/';
$$('nav a').forEach(a => {
  if (a.getAttribute('href') === path) a.classList.add('current');
});

let toastTimer;
function toast(text) {
  const el = $('#toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3600);
}

function add(x) {
  const existing = bag.find(i => i.key === x.key);
  if (existing) {
    if (existing.qty >= 20) { toast('Quantity limit reached (20 max)'); return; }
    existing.qty++;
  } else {
    bag.push({ ...x, qty: 1 });
  }
  saveBag();
  toast(`${x.name} added to bag`);
}

const field = (label, name, type = 'text', extra = '') => `
  <div class="field">
    <label for="${name}">${label}</label>
    <input id="${name}" name="${name}" type="${type}" ${extra}>
  </div>`;

const pageHero = (kicker, title, desc) => `
  <section class="page-hero">
    <div class="wrap">
      <div class="chapter-label">${kicker}</div>
      <h1>${title}</h1>
      <p>${desc}</p>
    </div>
  </section>`;

const dishCard = x => `
  <article class="dish-item tilt-3d reveal">
    <div class="dish-photo">${img(x.img, x.name)}</div>
    <div class="dish-head">
      <h3>${x.name}</h3>
      <span class="dish-price">${money(x.price)}</span>
    </div>
    <p class="dish-desc">${x.desc}</p>
    <div class="diet-row">
      <span class="veg-dot" role="img" aria-label="Vegetarian"></span>
      <span>Vegetarian</span>
      ${x.jain ? '<span class="diet-tag">Jain</span>' : ''}
      ${x.swami ? '<span class="diet-tag">Swaminarayan</span>' : ''}
    </div>
    <div class="dish-foot">
      <span class="allergen-note">Allergens: ${x.allergens}</span>
      <button class="btn btn-outline btn-sm" type="button" data-add="${x.id}">Add to bag</button>
    </div>
  </article>`;

const referralField = (id = 'heard-from') => `
  <div class="field span2">
    <label for="${id}">How did you hear about us?</label>
    <select id="${id}" name="${id}">
      <option value="">Select an option</option>
      <option value="google">Google Search / Maps</option>
      <option value="instagram">Instagram</option>
      <option value="friend">Friend or family</option>
      <option value="ai">AI tool (ChatGPT, Claude, Perplexity)</option>
      <option value="walk-in">Walked by</option>
    </select>
  </div>`;

/* ==========================================================================
   HOME — Zero Duplicate Photos, Clean Spacing, No Stats Strip,
   Separate 3D Table Booking Page CTA & Dedicated Garba Night Showcase
   ========================================================================== */
function home() {
  const marqueeItems = [
    'Wood-Fired Sourdough',
    'Small-Batch Specialty Coffee',
    'Courtyard Garden & Indoor Seating',
    'Jain & Swaminarayan Selections',
    'Bespoke Coffee & Pizza Bar'
  ];

  root.innerHTML = `
    <aside class="chapter-rail" aria-label="Page chapters">
      ${[
        ['scene-hero', 'Intro'],
        ['scene-story', 'Rituals'],
        ['scene-menu', 'Menu'],
        ['scene-oven', 'Oven'],
        ['scene-lab', 'Experiences'],
        ['scene-voices', 'Voices']
      ].map(([id, label], idx) => `<button type="button" class="rail-dot ${idx === 0 ? 'active' : ''}" data-scroll-to="${id}"><span>${label}</span><i></i></button>`).join('')}
    </aside>

    <!-- SCENE 01: Full-Bleed Hero (hero.jpg) -->
    <section class="cine-hero" id="scene-hero">
      <div class="cine-hero-media">
        <img id="hero-parallax-img" src="/assets/hero.jpg" alt="Juniper & Ember café interior in Ahmedabad" fetchpriority="high" decoding="async">
      </div>
      <div class="cine-hero-scrim" aria-hidden="true"></div>
      <div class="cine-hero-inner">
        <div class="wrap cine-hero-grid">
          <div>
            <div class="chapter-label" style="color:#efd099">Ahmedabad — Specialty Café &amp; Kitchen</div>
            <h1>Wood-Fired.<br><em>Small-Batch.</em></h1>
          </div>
          <div class="hero-card tilt-3d">
            <p>Slow-fermented sourdough, single-origin espresso, and unhurried dining across our sunlit interior and courtyard garden.</p>
            <div class="actions">
              <a class="btn btn-primary" href="/reserve">${svg('armchair', 18)} Reserve a Table</a>
              <a class="btn btn-ghost-light" href="/menu">View the Menu</a>
            </div>
            <div class="hero-card-meta">
              <span>Daily, 9:00 AM – 11:00 PM</span>
              <span>Prahlad Nagar</span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Marquee -->
    <div class="marquee-band" aria-hidden="true">
      <div class="marquee-track">
        ${[...marqueeItems, ...marqueeItems].map(t => `<span>${t}</span>`).join('')}
      </div>
    </div>

    <!-- SCENE 02: Sticky 3D Rotating Story (beans.jpg, dough.jpg, interior.jpg) -->
    <section class="section wrap" id="scene-story" aria-label="A day at Juniper & Ember">
      <div class="scroll-story">
        <div class="story-sticky-stage">
          <div class="story-3d-frame" id="story-3d-frame">
            <img class="story-frame-img active" data-frame="0" src="/assets/beans.jpg" alt="Freshly roasted coffee beans" loading="lazy">
            <img class="story-frame-img" data-frame="1" src="/assets/dough.jpg" alt="Hand-stretched sourdough dough" loading="lazy">
            <img class="story-frame-img" data-frame="2" src="/assets/interior.jpg" alt="Warm evening pendant lights inside the café" loading="lazy">
            <div class="story-frame-caption">
              <span id="story-frame-label">Morning roast</span>
              <span>Juniper &amp; Ember</span>
            </div>
          </div>
        </div>

        <div class="story-beats">
          <article class="story-beat active" data-beat="0" data-label="The Roastery" data-ry="-5deg" data-rx="2deg">
            <div class="chapter-label">Chapter 01</div>
            <h2>The morning roastery.</h2>
            <p>Single-origin espresso dialled in before the street wakes, paired with oat or organic dairy milk for a calm, restorative start to the day.</p>
            <div class="beat-meta"><span>Single-origin espresso</span><span>House-made syrups</span></div>
          </article>

          <article class="story-beat" data-beat="1" data-label="The Sourdough Bench" data-ry="5deg" data-rx="2deg">
            <div class="chapter-label">Chapter 02</div>
            <h2>The sourdough bench.</h2>
            <p>Every base is hand-stretched after a slow fermentation and blistered at high heat with San Marzano-style tomato and basil, including Jain and Swaminarayan preparations.</p>
            <div class="beat-meta"><span>Hand-stretched dough</span><span>Jain tomato-basil</span></div>
          </article>

          <article class="story-beat" data-beat="2" data-label="The Evening Room" data-ry="-4deg" data-rx="-2deg">
            <div class="chapter-label">Chapter 03</div>
            <h2>The evening dining room.</h2>
            <p>As dusk settles over Ahmedabad, warm pendant lighting transforms the room. Explore our window booths, communal tables, and courtyard garden seating.</p>
            <div class="actions" style="margin-top:8px">
              <a class="text-link" href="/reserve">Explore our seating ${svg('arrowRight', 16)}</a>
            </div>
          </article>
        </div>
      </div>
    </section>

    <!-- SCENE 03: Signature Dishes (UNIQUE photos: iced.jpg, pizza.jpg, jain-pizza.jpg) -->
    <section class="section surface-band" id="scene-menu">
      <div class="wrap">
        <div class="section-head reveal">
          <div>
            <div class="chapter-label">From the menu</div>
            <h2>Signature favourites.</h2>
          </div>
          <div>
            <p style="margin-bottom:12px">Every dish has its own unique photography and clear dietary labelling.</p>
            <a class="text-link" href="/menu">View all dishes ${svg('arrowRight', 16)}</a>
          </div>
        </div>
        <div class="dish-grid">
          ${[items[0], items[2], items[6]].map(dishCard).join('')}
        </div>
      </div>
    </section>

    <!-- SCENE 04: Wood-Fired Oven Interlude (UNIQUE photo: oven-hero.jpg) -->
    <section class="parallax-interlude" id="scene-oven">
      <img id="interlude-img" src="/assets/oven-hero.jpg" alt="Artisan wood-fired brick pizza oven with glowing embers" loading="lazy">
      <div class="parallax-scrim" aria-hidden="true"></div>
      <div class="wrap">
        <div class="parallax-content reveal">
          <div class="chapter-label" style="color:#efd099">Wood-fired craft</div>
          <h2>Baked over ember. Served warm.</h2>
          <p>Step inside our sunlit dining room or courtyard garden and reserve the exact table that suits your evening.</p>
          <div class="actions">
            <a class="btn btn-primary" href="/reserve">${svg('armchair', 18)} Reserve a Table</a>
            <a class="btn btn-ghost-light" href="/story">Our Story</a>
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 05: Interactive Lab (Curated Lucide Icons) -->
    <section class="section surface-band" id="scene-lab">
      <div class="wrap">
        <div class="section-head reveal">
          <div>
            <div class="chapter-label">Guest Experiences</div>
            <h2>Tailor your visit.</h2>
          </div>
          <p>Curate a bespoke beverage, preview warm-weather offers, or join the journal.</p>
        </div>
        <div class="feature-ledger">
          <article class="feature-cell tilt-3d reveal">
            <div class="feature-icon-wrap">${svg('cupSoda', 24)}</div>
            <h3>Bespoke Coffee &amp; Pizza Bar</h3>
            <p>Select espresso style, milk pairing, crust, Jain sauce, and seasonal toppings with transparent live pricing.</p>
            <a class="text-link" href="/experiences#builder">Curate your order ${svg('arrowRight', 15)}</a>
          </article>
          <article class="feature-cell tilt-3d reveal">
            <div class="feature-icon-wrap">${svg('thermometer', 24)}</div>
            <h3>Summer Heat Index</h3>
            <p>Preview at <strong id="home-deg" style="color:var(--amber)">36°C</strong> — <strong id="home-offer" style="color:var(--amber)">15% off</strong> chilled beverages</p>
            <input type="range" id="home-heat" min="20" max="45" value="36" aria-label="Sample Ahmedabad temperature">
            <a class="text-link" href="/experiences#heat">View chilled drinks ${svg('arrowRight', 15)}</a>
          </article>
          <article class="feature-cell tilt-3d reveal">
            <div class="feature-icon-wrap">${svg('gift', 24)}</div>
            <h3>Patron Club &amp; Gift Certificates</h3>
            <p>Register for seasonal tastings or request a gift certificate concept for a thoughtful gesture.</p>
            <a class="text-link" href="/rewards">Explore Patron Club ${svg('arrowRight', 15)}</a>
          </article>
        </div>
      </div>
    </section>

    <!-- SCENE 07: Voices & AEO FAQ -->
    <section class="section wrap" id="scene-voices">
      <div class="section-head reveal">
        <div>
          <div class="chapter-label">Guest Reflections</div>
          <h2>A neighbourhood table.</h2>
        </div>
        <p>Illustrative notes demonstrating how guest impressions appear at launch.</p>
      </div>
      <div class="quote-grid reveal">
        <article class="quote-card tilt-3d">
          <div class="quote-stars">★★★★★</div>
          <blockquote>“The courtyard seating view made reserving a quiet evening table effortless.”</blockquote>
          <small>Sample guest note</small>
        </article>
        <article class="quote-card tilt-3d">
          <div class="quote-stars">★★★★★</div>
          <blockquote>“A refined late-night collection — crisp sourdough well past midnight.”</blockquote>
          <small>Sample guest note</small>
        </article>
        <article class="quote-card tilt-3d">
          <div class="quote-stars">★★★★★</div>
          <blockquote>“Balanced espresso, warm timber interiors, and remarkably bright citrus cold brew.”</blockquote>
          <small>Sample guest note</small>
        </article>
      </div>

      <div style="margin-top:64px">
        <div class="chapter-label">Good to know</div>
        <h2 style="margin-bottom:20px">Frequently asked.</h2>
        <div class="faq-list">
          <details class="faq-item">
            <summary>How do I book a specific table?</summary>
            <p>Visit our Reservations page to explore our indoor dining room and courtyard garden, inspect seating arrangements, and reserve your preferred table.</p>
          </details>
          <details class="faq-item">
            <summary>Do you offer Jain and Swaminarayan options?</summary>
            <p>Yes — the Jain Garden Pizza, Ember Iced Latte, Juniper Flat White, Greenhouse Bowl, and Citrus Cold Brew are all tagged Jain &amp; Swaminarayan friendly.</p>
          </details>
          <details class="faq-item">
            <summary>Is this a live ordering venue?</summary>
            <p>No — Juniper &amp; Ember is a client-concept demonstration site. Sample menus, prices, and hours are shown, and no real payments are collected.</p>
          </details>
        </div>
      </div>
    </section>

    <section class="section forest-band">
      <div class="wrap closing-cta reveal">
        <div>
          <div class="chapter-label" style="color:#efd099">Reserve</div>
          <h2>Your corner in the garden is waiting.</h2>
        </div>
        <div>
          <p style="margin-bottom:22px">Explore our dining room and courtyard garden to reserve your preferred table.</p>
          <div class="actions">
            <a class="btn btn-primary" href="/reserve">${svg('armchair', 18)} Reserve a Table</a>
            <a class="btn btn-ghost-light" href="/visit#reviews">Share Feedback</a>
          </div>
        </div>
      </div>
    </section>
  `;

  const heatRange = $('#home-heat');
  if (heatRange) {
    const sync = () => {
      const t = Number(heatRange.value);
      $('#home-deg').textContent = `${t}°C`;
      $('#home-offer').textContent = t >= 40 ? '20% off' : t >= 35 ? '15% off' : t >= 30 ? '10% off' : 'No offer';
    };
    heatRange.oninput = sync;
    sync();
  }

  $$('.rail-dot').forEach(dot => {
    dot.onclick = () => {
      const target = document.getElementById(dot.dataset.scrollTo);
      if (target) target.scrollIntoView({ behavior: 'smooth' });
    };
  });

  initScrollStory();
  initChapterRail();
  initTiltCards();
}

/* ==========================================================================
   MENU (Every single dish uses its own unique photo!)
   ========================================================================== */
function menu() {
  root.innerHTML = pageHero('Made to order', 'Our menu.', 'Every dish features its own photograph. Filter by category, dietary preference, or mood.') + `
    <section class="wrap section-tight">
      <div class="filterbar" id="cats" aria-label="Menu categories">
        ${['All', 'Coffee', 'Kitchen', 'Desserts'].map(x => `<button type="button" class="filter ${x === 'All' ? 'active' : ''}" data-cat="${x}">${x}</button>`).join('')}
        <input type="search" id="search" class="search-input" placeholder="Search dishes..." aria-label="Search dishes">
      </div>
      <div class="filterbar" style="padding-top:4px">
        <label class="option"><input type="checkbox" id="jain"> Jain</label>
        <label class="option"><input type="checkbox" id="swami"> Swaminarayan</label>
        <label class="option">
          <span>Mood</span>
          <select id="mood" style="border:0;background:transparent;padding:0;min-height:auto;font-weight:600">
            <option value="">Any</option><option>Focus</option><option>Refresh</option><option>Comfort</option><option>Indulge</option>
          </select>
        </label>
      </div>
      <p class="notice">Dietary labels reflect sample recipes. Verify ingredients and cross-contact with kitchen staff before ordering.</p>
      <div class="dish-grid" id="menu-grid" style="margin-top:28px"></div>
      <p id="menu-count" style="margin-top:20px;font-size:0.88rem"></p>
    </section>
  `;

  let cat = 'All';
  function draw() {
    const q = $('#search').value.toLowerCase().trim();
    const m = $('#mood').value;
    const results = items.filter(x =>
      (cat === 'All' || x.cat === cat) &&
      (!$('#jain').checked || x.jain) &&
      (!$('#swami').checked || x.swami) &&
      (!m || x.mood === m) &&
      (!q || (x.name + ' ' + x.desc).toLowerCase().includes(q))
    );
    $('#menu-grid').innerHTML = results.map(dishCard).join('') || '<div class="empty" style="grid-column:1/-1">No dishes match your filters.</div>';
    $('#menu-count').textContent = `${results.length} ${results.length === 1 ? 'dish' : 'dishes'} shown`;
    initReveal();
    initTiltCards();
  }
  $('#cats').onclick = e => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    cat = b.dataset.cat;
    $$('[data-cat]').forEach(x => x.classList.toggle('active', x === b));
    draw();
  };
  ['search', 'jain', 'swami', 'mood'].forEach(id => $('#' + id).addEventListener(id === 'search' ? 'input' : 'change', draw));
  draw();
}

function today() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function api(url, body) {
  return fetch(url, body === undefined
    ? { headers: { Accept: 'application/json' } }
    : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
  ).then(async r => {
    const j = await r.json();
    if (!r.ok) throw Error(j.error || 'Request unavailable');
    return j;
  });
}

/* ==========================================================================
   RESERVE — Dedicated Interactive 3D Café & Garden Diorama Page
   Shows designed 3D tables, exact chairs, land plot, garden lawn, stepping
   stones, trees, glass windows, espresso bar & interactive orbit camera!
   ========================================================================== */
function buildChairs(count, w, h, round) {
  const chairs = [];
  const cx = w / 2, cy = h / 2;
  if (round) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 - Math.PI / 2;
      const rx = w / 2 + 12, ry = h / 2 + 12;
      chairs.push(`<span class="chair3d" style="left:${(cx + Math.cos(a) * rx - 7.5).toFixed(1)}px;top:${(cy + Math.sin(a) * ry - 7.5).toFixed(1)}px"></span>`);
    }
    return chairs.join('');
  }
  const topBottom = Math.ceil(count / 2);
  for (let i = 0; i < topBottom; i++) {
    const x = ((i + 0.5) / topBottom) * w - 7.5;
    chairs.push(`<span class="chair3d" style="left:${x.toFixed(1)}px;top:-19px"></span>`);
    if (chairs.length < count) {
      chairs.push(`<span class="chair3d" style="left:${x.toFixed(1)}px;bottom:-19px"></span>`);
    }
  }
  return chairs.join('');
}

// 3D World coordinates inside Three.js café & courtyard diorama
const tableLayout = [
  { id: 'T1', seats: 2, zone: 'Window', wx: -5.6, wz: -3.2, tw: 1.15, td: 1.15, round: true },
  { id: 'T2', seats: 2, zone: 'Window', wx: -2.6, wz: -3.2, tw: 1.15, td: 1.15, round: true },
  { id: 'T3', seats: 4, zone: 'Window', wx: 0.6, wz: -3.2, tw: 1.9, td: 1.25, round: false },
  { id: 'T6', seats: 6, zone: 'Communal', wx: -4.6, wz: -0.2, tw: 2.8, td: 1.35, round: false },
  { id: 'T7', seats: 6, zone: 'Communal', wx: 0.2, wz: -0.2, tw: 2.8, td: 1.35, round: false },
  { id: 'T8', seats: 8, zone: 'Communal', wx: -2.4, wz: 2.0, tw: 3.6, td: 1.3, round: false },
  { id: 'T9', seats: 2, zone: 'Bar', wx: 1.7, wz: 2.5, tw: 1.15, td: 1.15, round: true },
  { id: 'T4', seats: 4, zone: 'Garden', wx: 5.5, wz: -2.0, tw: 1.55, td: 1.55, round: true },
  { id: 'T5', seats: 4, zone: 'Garden', wx: 5.5, wz: 2.1, tw: 1.55, td: 1.55, round: true }
];

function reserve() {
  root.innerHTML = pageHero('Reservations', 'Reserve your table.', 'Explore our dining room and courtyard garden, zoom in on any table, and select the ideal seat for your visit.') + `
    <section class="wrap section-tight">
      <div class="status-bar">
        <span>Availability for selected slot</span>
        <strong id="live-status" aria-live="polite">Checking availability…</strong>
      </div>

      <div class="grid-two">
        <div>
          <div class="scene3d-shell">
            <div class="scene3d-toolbar">
              <div class="scene3d-presets">
                <button type="button" class="cam-btn active" data-cam="overview">Overview</button>
                <button type="button" class="cam-btn" data-cam="interior">Interior</button>
                <button type="button" class="cam-btn" data-cam="garden">Garden Courtyard</button>
                <button type="button" class="cam-btn" data-cam="top">Top-Down Plan</button>
              </div>
            </div>

            <div class="webgl-stage" id="webgl-stage" aria-label="Interactive café and courtyard garden seating view">
              <div class="zoom-badge" id="zoom-badge">Viewing: Full Café &amp; Garden Overview</div>
              <div class="webgl-canvas-host" id="webgl-host"></div>
              <div class="labels3d-layer" id="labels3d-layer"></div>
              <div class="zoom-controls" aria-label="Zoom controls">
                <button type="button" class="zoom-btn" id="zoom-in" aria-label="Zoom in">+</button>
                <button type="button" class="zoom-btn" id="zoom-out" aria-label="Zoom out">−</button>
              </div>
            </div>

            <div class="seat-strip" aria-label="Quick table selector">
              ${tableLayout.map(t => `<button type="button" class="seat-pill" data-pill="${t.id}">${t.id} — ${t.zone} (${t.seats})</button>`).join('')}
            </div>

            <div class="scene3d-hint">
              <span>${svg('compass', 14)} Drag to orbit 360° · Scroll or use +/− to zoom · Click any table to zoom in</span>
              <div class="legend" style="margin:0">
                <span><i class="dot"></i>Available</span>
                <span><i class="dot red"></i>Unavailable or too small</span>
              </div>
            </div>
          </div>
          <p class="form-note">Explore our indoor oak dining room, glass window frontage, brick wood-fired oven, espresso bar, and courtyard garden lawn.</p>
        </div>

        <form class="panel" id="reservation">
          <h3>Booking details</h3>
          <div class="form-grid" style="margin:14px 0">
            ${field('Date', 'date', 'date', `required min="${today()}" value="${today()}"`)}
            <div class="field">
              <label for="time">Time (90-min visit)</label>
              <select id="time">${['09:00', '11:00', '13:00', '15:00', '17:00', '19:00', '21:00'].map(t => `<option>${t}</option>`).join('')}</select>
            </div>
            <div class="field span2">
              <label for="guests">Party size</label>
              <select id="guests">${[2, 3, 4, 5, 6, 7, 8].map(n => `<option>${n}</option>`).join('')}</select>
            </div>
          </div>
          <div id="selection" class="notice">Select an available table above to continue.</div>
          <div class="form-grid">
            ${field('Name', 'name', 'text', 'required maxlength="80" autocomplete="name"')}
            ${field('Phone', 'phone', 'tel', 'required maxlength="16" pattern="[+0-9 ()-]{8,16}"')}
            ${field('Email', 'email', 'email', 'maxlength="120"')}
            <div class="field">
              <label for="occasion">Occasion</label>
              <select id="occasion"><option>Casual visit</option><option>Group gathering</option><option>Birthday</option><option>Work meetup</option></select>
            </div>
            ${referralField('reserve-heard')}
            <div class="field span2">
              <label for="notes">Special requests</label>
              <textarea id="notes" maxlength="300" placeholder="Dietary preferences or seating notes"></textarea>
            </div>
          </div>
          <p class="form-note">Demo bookings save to the connected database only. Use fictional contact info; no real venue booking is sent.</p>
          <button class="btn btn-primary" style="margin-top:18px;width:100%" type="submit">Reserve selected table</button>
          <div id="reserve-result" role="status"></div>
        </form>
      </div>
    </section>
  `;

  let selected = '', occupied = [], req = 0, loaded = false, demoMode = false;
  let sceneApi = null;
  const zoomBadge = $('#zoom-badge');

  function getDisabledSet() {
    const guests = Number($('#guests').value);
    const set = new Set();
    tables.forEach(t => {
      if ((!loaded && !demoMode) || occupied.includes(t[0]) || guests > t[1]) set.add(t[0]);
    });
    return set;
  }

  function draw() {
    const guests = Number($('#guests').value);
    const disabledSet = getDisabledSet();
    if (selected && disabledSet.has(selected)) selected = '';
    $$('[data-pill]').forEach(btn => {
      const id = btn.dataset.pill;
      btn.disabled = disabledSet.has(id);
      btn.classList.toggle('selected', selected === id);
    });
    if (sceneApi) sceneApi.updateStates(selected, disabledSet);
    const info = tables.find(x => x[0] === selected);
    $('#selection').textContent = selected && info
      ? `Selected ${info[0]} — ${info[2]} (${info[1]} seats) for ${guests} guests`
      : 'Select an available table above to continue.';
  }

  function pickTable(id) {
    const disabledSet = getDisabledSet();
    if (disabledSet.has(id)) return;
    selected = id;
    draw();
    const info = tables.find(x => x[0] === id);
    if (sceneApi) sceneApi.focusTable(id);
    if (zoomBadge && info) zoomBadge.textContent = `Zoomed: ${info[0]} — ${info[2]} (${info[1]} seats)`;
    toast(`Zoomed to ${id} — ${info ? info[2] : ''}`);
  }

  const presetLabels = {
    overview: 'Viewing: Full Café & Garden Overview',
    interior: 'Zoomed: Indoor Oak Dining & Wood-Fired Oven',
    garden: 'Zoomed: Courtyard Garden & Pergola Lawn',
    top: 'Viewing: Top-Down Architectural Floor Plan'
  };

  // Load real Three.js 3D Café & Garden Scene
  import('/cafe3d.js').then(mod => {
    try {
      sceneApi = mod.mountCafe3D($('#webgl-host'), $('#labels3d-layer'), tableLayout, { onSelect: pickTable });
      sceneApi.updateStates(selected, getDisabledSet());
    } catch (err) {
      $('#webgl-host').innerHTML = `<div class="empty" style="padding:120px 24px;color:#e6dfd1">Interactive room view is unavailable in this browser — please select your table below.</div>`;
    }
  }).catch(() => {
    $('#webgl-host').innerHTML = `<div class="empty" style="padding:120px 24px;color:#e6dfd1">Interactive room view could not load — please select your table below.</div>`;
  });

  $$('[data-cam]').forEach(btn => {
    btn.onclick = () => {
      $$('[data-cam]').forEach(b => b.classList.toggle('active', b === btn));
      const key = btn.dataset.cam;
      if (sceneApi) sceneApi.setPreset(key);
      if (zoomBadge) zoomBadge.textContent = presetLabels[key] || presetLabels.overview;
    };
  });
  $('#zoom-in').onclick = () => { if (sceneApi) sceneApi.zoomBy(-2.5); };
  $('#zoom-out').onclick = () => { if (sceneApi) sceneApi.zoomBy(2.5); };
  $$('[data-pill]').forEach(btn => { btn.onclick = () => pickTable(btn.dataset.pill); });

  async function refresh() {
    const n = ++req;
    loaded = false;
    draw();
    $('#live-status').textContent = 'Checking availability…';
    try {
      const j = await api(`/api/availability?date=${encodeURIComponent($('#date').value)}&time=${encodeURIComponent($('#time').value)}`);
      if (n !== req) return;
      occupied = j.occupied;
      loaded = true;
      demoMode = false;
      $('#live-status').textContent = occupied.length === tables.length ? 'Fully booked' : occupied.length >= 5 ? `Limited — ${tables.length - occupied.length} available` : `${tables.length - occupied.length} tables available`;
      draw();
    } catch {
      if (n === req) {
        demoMode = true;
        occupied = ['T2'];
        $('#live-status').textContent = 'Preview mode — 8 tables selectable';
        draw();
      }
    }
  }
  ['date', 'time'].forEach(id => $('#' + id).onchange = () => { selected = ''; refresh(); });
  $('#guests').onchange = draw;
  refresh();

  $('#reservation').onsubmit = async e => {
    e.preventDefault();
    if (!selected) { toast('Select an available table first'); return; }
    if (demoMode) {
      const ref = 'JE-' + Math.random().toString(36).slice(2, 7).toUpperCase();
      $('#reserve-result').innerHTML = `<div class="notice">Preview reservation confirmed for <strong>${esc(selected)}</strong>. Reference: <strong>${ref}</strong> (database not connected yet).</div>`;
      toast(`Preview booking confirmed: ${ref}`);
      return;
    }
    const btn = e.submitter;
    btn.disabled = true;
    try {
      const j = await api('/api/book', {
        table: selected, date: $('#date').value, time: $('#time').value,
        guests: Number($('#guests').value), name: $('#name').value,
        phone: $('#phone').value, email: $('#email').value,
        occasion: $('#occasion').value, notes: $('#notes').value
      });
      $('#reserve-result').innerHTML = `<div class="notice">Demo reservation saved. Reference: <strong>${esc(j.id)}</strong></div>`;
      selected = '';
      refresh();
      toast('Reservation saved');
    } catch (err) {
      toast(err.message);
      refresh();
    } finally {
      btn.disabled = false;
    }
  };
}

/* ==========================================================================
   EXPERIENCES (unique citrus-brew.jpg, garba-box.jpg, coffee.jpg)
   ========================================================================== */
function experiences() {
  root.innerHTML = pageHero('Experiences', 'A little extra craft.', 'Customize your coffee or sourdough pizza, and preview chilled beverage offers.') + `
    <section class="wrap section-tight" id="builder">
      <div class="section-head">
        <div><div class="chapter-label">The custom bar</div><h2>Your recipe, your rules.</h2></div>
        <p>Price updates live as you adjust style, milk, crust, or toppings.</p>
      </div>
      <div class="filterbar" style="padding-top:0">
        <button type="button" class="filter active" data-build="coffee">Coffee</button>
        <button type="button" class="filter" data-build="pizza">Pizza</button>
      </div>
      <div class="panel builder tilt-3d" id="build"></div>
    </section>

    <section class="section surface-band" id="heat">
      <div class="wrap split">
        <div>
          <div class="chapter-label">Heat meter</div>
          <h2>When Ahmedabad heats up, chill out.</h2>
          <p style="margin-top:12px">Slide the temperature to preview chilled-drink offers.</p>
          <div class="panel" style="margin-top:20px">
            <label for="heat-range" style="font-weight:600;font-size:0.9rem">Sample temperature: <strong id="degrees" style="color:var(--amber)">36°C</strong></label>
            <input type="range" id="heat-range" min="20" max="45" value="36">
            <div class="total-line"><span>Cold-drink offer</span><span id="heat-value"></span></div>
            <p class="form-note" style="margin:0 0 16px">Illustrative calculator only; no live weather feed or checkout discounts applied.</p>
            <a class="btn btn-outline btn-sm" href="/menu">Browse cold drinks</a>
          </div>
        </div>
        <div class="split-media">${img('iced-trio', 'Three chilled specialty beverages on marble counter')}</div>
      </div>
    </section>

    <section class="section alt-band">
      <div class="wrap split">
        <div class="split-copy">
          <div class="chapter-label">Group Seating</div>
          <h2>Communal dining tables.</h2>
          <p>Our long timber tables welcome parties of six to eight guests. Explore our dining room and courtyard garden to reserve your preferred table.</p>
          <a class="btn btn-primary" href="/reserve">${svg('armchair', 18)} Reserve a Table</a>
        </div>
        <div class="split-media">${img('coffee', 'Café table prepared for friends')}</div>
      </div>
    </section>
  `;

  let type = 'coffee';
  function render() {
    const o = options[type];
    $('#build').innerHTML = `
      <div class="builder-media">${img(o.img, o.name)}</div>
      <div>
        <h3 style="margin-bottom:14px">${o.name}</h3>
        ${o.groups.map((g, i) => `
          <fieldset>
            <legend>${g[0]}</legend>
            <div class="choice-row">
              ${g[1].map((v, k) => `<label class="option"><input type="${i === 2 ? 'checkbox' : 'radio'}" name="g${i}" value="${v}" ${i !== 2 && k === 0 ? 'checked' : ''}>${v}</label>`).join('')}
            </div>
          </fieldset>`).join('')}
        <div class="total-line"><span>Custom total</span><span id="build-price"></span></div>
        <button type="button" class="btn btn-primary" id="add-custom">Add custom order</button>
        <p class="form-note">Ask staff about allergens and cross-contact.</p>
      </div>
    `;
    const choices = () => [$('[name=g0]:checked').value, $('[name=g1]:checked').value, $$('[name=g2]:checked').map(x => x.value)];
    const update = () => { $('#build-price').textContent = money(customPrice(type, choices())); };
    $('#build').onchange = update;
    update();
    $('#add-custom').onclick = () => {
      const c = choices();
      add({ key: `custom:${type}:${JSON.stringify(c)}`, id: 'custom', type, choices: c, name: o.name, price: customPrice(type, c), desc: c.flat().join(', ') });
    };
  }
  $$('[data-build]').forEach(b => b.onclick = () => {
    type = b.dataset.build;
    $$('[data-build]').forEach(x => x.classList.toggle('active', x === b));
    render();
  });
  render();

  function heat() {
    const t = Number($('#heat-range').value);
    $('#degrees').textContent = `${t}°C`;
    $('#heat-value').textContent = t >= 40 ? '20% off' : t >= 35 ? '15% off' : t >= 30 ? '10% off' : 'No offer';
  }
  $('#heat-range').oninput = heat;
  heat();
  initTiltCards();
}

/* ==========================================================================
   STORY (Unique photos: beans, kitchen, dough, oven-hero, salad, pasta, dessert)
   ========================================================================== */
function story() {
  root.innerHTML = pageHero('Our story', 'Made slowly. Shared warmly.', 'Juniper & Ember celebrates unhurried craft, roasted coffee, and neighbourhood tables.') + `
    <section class="wrap section-tight">
      <div class="split">
        <div class="split-media">${img('story-roaster', 'Slow pour-over V60 glass coffee carafe with brass kettle')}</div>
        <div class="split-copy">
          <div class="chapter-label">Philosophy</div>
          <h2>Little rituals, lasting warmth.</h2>
          <p>A good café acts like a pause button. Our concept pairs specialty espresso with thoughtful vegetarian cooking inspired by the everyday addas of Ahmedabad.</p>
        </div>
      </div>
    </section>
    <section class="section surface-band">
      <div class="wrap">
        <div class="section-head"><div><div class="chapter-label">Bench to table</div><h2>The sourdough ritual.</h2></div><p>Three deliberate stages behind our blistered crust.</p></div>
        ${[
          ['kitchen', '01 · Prepare', 'Fresh basil, ripe tomatoes, and slow-fermented dough prepped every morning.'],
          ['story-dough', '02 · Shape', 'Stretched by hand with a bright tomato-basil base — also available Jain-style.'],
          ['story-table', '03 · Gather & share', 'Served warm across our sunlit indoor dining room and evening courtyard garden.']
        ].map(x => `<div class="story-step reveal"><div class="story-step-media">${img(x[0], x[1])}</div><div><div class="chapter-label">${x[1]}</div><h2>${x[2]}</h2></div></div>`).join('')}
      </div>
    </section>
    <section class="wrap section">
      <div class="section-head"><div><div class="chapter-label">From the kitchen</div><h2>Plates in focus.</h2></div></div>
      <div class="gallery reveal">
        <div class="gallery-item">${img('pasta', 'Fresh basil pesto pasta')}</div>
        <div class="gallery-item">${img('salad', 'Seasonal greenhouse bowl')}</div>
        <div class="gallery-item">${img('dessert', 'Vanilla bean sundae')}</div>
      </div>
    </section>
  `;
}

function visit() {
  root.innerHTML = pageHero('Come over', 'Stay a while.', 'Ahmedabad is our concept setting. Exact address and phone details will be added upon confirmation.') + `
    <section class="wrap section-tight">
      <div class="grid-two">
        <div class="panel"><h3>Find us</h3><p style="margin:10px 0">Prahlad Nagar / Satellite area, Ahmedabad, Gujarat (illustrative location).</p><p style="margin-bottom:18px">Sample hours: Daily, 9:00 AM – 11:00 PM</p><a class="btn btn-outline" href="https://www.google.com/maps/search/?api=1&query=Prahlad+Nagar+Ahmedabad" target="_blank" rel="noopener noreferrer">Open area map</a><div class="notice">Exact street address and phone number are awaiting client confirmation.</div></div>
        <div class="panel" id="connect"><h3>Get in touch</h3><p style="margin:10px 0 18px">Official WhatsApp, Instagram, and Facebook handles will link here once supplied.</p><div class="actions"><button type="button" class="btn btn-outline" data-contact="WhatsApp">WhatsApp</button><button type="button" class="btn btn-outline" data-contact="Instagram">Instagram</button><button type="button" class="btn btn-outline" data-contact="Facebook">Facebook</button></div></div>
      </div>
    </section>
    <section id="reviews" class="section surface-band">
      <div class="wrap grid-two">
        <div><div class="chapter-label">Your experience</div><h2>Tell us how it felt.</h2><p style="margin-top:14px">Feedback is held for moderation before public display.</p></div>
        <form class="panel" id="review-form"><h3>Leave a review</h3><div class="form-grid" style="margin-top:14px">${field('Display name', 'name', 'text', 'required maxlength="70"')}<div class="field"><label for="rating">Rating</label><select id="rating">${[5, 4, 3, 2, 1].map(n => `<option>${n}</option>`).join('')}</select></div>${referralField('review-heard')}<div class="field span2"><label for="review">Your review</label><textarea id="review" required maxlength="600"></textarea></div></div><button class="btn btn-primary" style="margin-top:16px" type="submit">Submit feedback</button></form>
      </div>
    </section>
  `;
  $$('[data-contact]').forEach(b => b.onclick = () => toast(`${b.dataset.contact} link has not been configured yet.`));
  wireForm('#review-form', '/api/review', () => ({ name: $('#name').value, rating: Number($('#rating').value), review: $('#review').value }));
}

function rewards() {
  root.innerHTML = pageHero('Coffee club', 'Good things come back.', 'Join our rewards interest list or request a gift card concept.') + `
    <section class="wrap section-tight grid-two">
      <div class="panel"><div class="chapter-label">Rewards</div><h3>Become a regular.</h3><p style="margin:8px 0 18px">Register interest in our upcoming loyalty programme.</p><form id="join">${field('Email address', 'email', 'email', 'required maxlength="120"')}<label class="option" style="margin:14px 0;width:100%"><input type="checkbox" required> I agree to receive café updates once launched.</label><button class="btn btn-primary" type="submit">Join the list</button></form></div>
      <div class="panel"><div class="chapter-label">Gift cards</div><h3>Share a warm moment.</h3><p style="margin:8px 0 18px">Demo request only — no payments collected.</p><form id="gift">${field('Email address', 'gift-email', 'email', 'required maxlength="120"')}<div class="field" style="margin:14px 0"><label for="amount">Gift value</label><select id="amount"><option value="500">₹500</option><option value="1000">₹1,000</option><option value="2000">₹2,000</option></select></div><button class="btn btn-outline" type="submit">Request gift card</button></form></div>
    </section>
  `;
  wireForm('#join', '/api/loyalty', () => ({ email: $('#email').value, consent: true }));
  wireForm('#gift', '/api/gift', () => ({ email: $('#gift-email').value, amount: Number($('#amount').value) }));
}

function wireForm(selector, url, data) {
  $(selector).onsubmit = async e => {
    e.preventDefault();
    const b = e.submitter;
    b.disabled = true;
    try {
      const j = await api(url, data());
      toast(`Saved successfully${j.id ? ' · ' + j.id : ''}`);
      e.target.reset();
    } catch (err) { toast(err.message); }
    finally { b.disabled = false; }
  };
}

function checkout() {
  root.innerHTML = pageHero('Takeaway', 'Your bag.', 'Review your selections and choose a collection time.') + `
    <section class="wrap section-tight grid-two">
      <div class="panel"><h3>Order summary</h3><div id="cart"></div><div class="total-line"><span>Subtotal</span><span id="total"></span></div><a class="btn btn-outline btn-sm" href="/menu">Continue exploring</a></div>
      <form class="panel" id="order"><h3>Collection details</h3><div class="form-grid" style="margin-top:14px">${field('Name', 'name', 'text', 'required maxlength="80"')}${field('Phone', 'phone', 'tel', 'required pattern="[+0-9 ()-]{8,16}" maxlength="16"')}${field('Collection date', 'pickup', 'date', `required value="${today()}" min="${today()}"`)}<div class="field"><label for="pickup-time">Collection time</label><select id="pickup-time">${['09:00', '11:00', '13:00', '15:00', '17:00', '19:00', '21:00'].map(x => `<option>${x}</option>`).join('')}</select></div></div><fieldset style="border:0;padding:0;margin:18px 0"><legend style="font-size:0.84rem;font-weight:600;margin-bottom:8px">Payment preference</legend><div class="choice-row" style="margin:0"><label class="option"><input name="payment" type="radio" value="pickup" checked> Pay at pickup (demo)</label><label class="option"><input name="payment" type="radio" value="upi"> UPI (pending)</label><label class="option"><input name="payment" type="radio" value="card"> Card (pending)</label></div></fieldset><div class="notice">Demonstration checkout: no payment credentials collected and no food prepared.</div><button class="btn btn-primary" style="width:100%" type="submit">Place demo order</button><div id="order-result" role="status"></div></form>
    </section>
  `;
  function render() {
    const total = bag.reduce((n, x) => n + x.qty * x.price, 0);
    $('#cart').innerHTML = bag.length ? bag.map((x, i) => `<div class="cart-row"><div><h3>${esc(x.name)}</h3><p style="font-size:0.85rem">${esc(x.desc || '')}</p><small>${money(x.price)} each</small></div><div class="qty"><button type="button" data-qty="${i}" data-delta="-1" aria-label="Decrease">−</button><span>${x.qty}</span><button type="button" data-qty="${i}" data-delta="1" aria-label="Increase">+</button></div><strong>${money(x.qty * x.price)}</strong></div>`).join('') : '<div class="empty">Your bag is empty. Add something from the menu.</div>';
    $('#total').textContent = money(total);
    $('#order button').disabled = !bag.length;
    saveBag();
  }
  $('#cart').onclick = e => {
    const b = e.target.closest('[data-qty]');
    if (!b) return;
    const i = Number(b.dataset.qty);
    bag[i].qty = Math.min(20, bag[i].qty + Number(b.dataset.delta));
    if (bag[i].qty < 1) bag.splice(i, 1);
    render();
  };
  render();
  $('#order').onsubmit = async e => {
    e.preventDefault();
    if (!bag.length) return;
    const btn = e.submitter;
    btn.disabled = true;
    try {
      const j = await api('/api/order', { name: $('#name').value, phone: $('#phone').value, date: $('#pickup').value, time: $('#pickup-time').value, payment: $('[name=payment]:checked').value, items: bag.map(({ id, qty, type, choices }) => ({ id, qty, type, choices })) });
      $('#order-result').innerHTML = `<div class="notice">Demo order saved: <strong>${esc(j.id)}</strong> · Total: ${money(j.total)} (Not paid)</div>`;
      bag = []; render(); toast('Order saved');
    } catch (err) { toast(err.message); btn.disabled = false; }
  };
}

function privacy() {
  root.innerHTML = pageHero('Privacy', 'Your information.', 'This is a client-in-development concept, not an operating café.') + `<section class="wrap section-tight"><div class="panel"><h3>Demonstration data</h3><p>Please use fictional contact information. Demo orders, reservations, reviews, and loyalty or gift requests save to the configured database. Payment details are never collected.</p></div></section>`;
}

/* ==========================================================================
   Motion, 3D Tilt, Story Crossfade, Chapter Rail & Subtle Ambient Canvas
   ========================================================================== */
function initTiltCards() {
  if (prefersReduced()) return;
  $$('.tilt-3d').forEach(card => {
    if (card.dataset.tiltBound) return;
    card.dataset.tiltBound = '1';
    card.addEventListener('pointermove', e => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      card.style.setProperty('--rx', `${((0.5 - py) * 6).toFixed(2)}deg`);
      card.style.setProperty('--ry', `${((px - 0.5) * 7).toFixed(2)}deg`);
      card.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
      card.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
    });
    card.addEventListener('pointerleave', () => {
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
    });
  });
}

function initReveal() {
  const els = $$('.reveal:not(.visible)');
  if (!els.length) return;
  if (!('IntersectionObserver' in window) || prefersReduced()) {
    els.forEach(el => el.classList.add('visible'));
    return;
  }
  const ob = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('visible'); ob.unobserve(e.target); }
    });
  }, { threshold: 0.1 });
  els.forEach(el => ob.observe(el));
}

function initScrollStory() {
  const beats = $$('.story-beat');
  const frames = $$('.story-frame-img');
  const frameBox = $('#story-3d-frame');
  const label = $('#story-frame-label');
  if (!beats.length || !frames.length || !('IntersectionObserver' in window)) return;
  const ob = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const idx = entry.target.dataset.beat;
      beats.forEach(b => b.classList.toggle('active', b === entry.target));
      frames.forEach(f => f.classList.toggle('active', f.dataset.frame === idx));
      if (label) label.textContent = entry.target.dataset.label || '';
      if (frameBox && !prefersReduced()) {
        frameBox.style.setProperty('--story-ry', entry.target.dataset.ry || '0deg');
        frameBox.style.setProperty('--story-rx', entry.target.dataset.rx || '0deg');
      }
    });
  }, { rootMargin: '-32% 0px -38% 0px', threshold: 0 });
  beats.forEach(b => ob.observe(b));
}

function initChapterRail() {
  const dots = $$('.rail-dot');
  if (!dots.length || !('IntersectionObserver' in window)) return;
  const sections = dots.map(d => document.getElementById(d.dataset.scrollTo)).filter(Boolean);
  const ob = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      dots.forEach(d => d.classList.toggle('active', d.dataset.scrollTo === entry.target.id));
    });
  }, { rootMargin: '-40% 0px -45% 0px', threshold: 0 });
  sections.forEach(s => ob.observe(s));
}

(function initEmberCanvas() {
  if (prefersReduced()) return;
  const canvas = $('#ember-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, mx = 0, my = 0;
  const resize = () => { w = canvas.width = window.innerWidth; h = canvas.height = window.innerHeight; };
  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', e => { mx = (e.clientX / w - 0.5) * 18; my = (e.clientY / h - 0.5) * 14; }, { passive: true });
  const particles = Array.from({ length: 26 }, () => ({
    x: Math.random(), y: Math.random(), r: 0.9 + Math.random() * 1.6,
    vy: 0.00014 + Math.random() * 0.00028, vx: (Math.random() - 0.5) * 0.0001,
    z: 0.4 + Math.random() * 0.8, a: 0.14 + Math.random() * 0.28
  }));
  function tick() {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = document.documentElement.dataset.theme === 'night' ? '#e3a854' : '#b85932';
    for (const p of particles) {
      p.y -= p.vy; p.x += p.vx;
      if (p.y < -0.05) { p.y = 1.05; p.x = Math.random(); }
      if (p.x < -0.05) p.x = 1.05; if (p.x > 1.05) p.x = -0.05;
      ctx.globalAlpha = p.a;
      ctx.beginPath();
      ctx.arc(p.x * w + mx * p.z, p.y * h + my * p.z, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    requestAnimationFrame(tick);
  }
  tick();
})();

const progressEl = $('#scroll-progress');
let ticking = false;
function updateScrollFX() {
  ticking = false;
  const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  if (progressEl) progressEl.style.transform = `scaleX(${Math.min(1, Math.max(0, window.scrollY / max)).toFixed(4)})`;
  if (prefersReduced()) return;

  const heroImg = $('#hero-parallax-img');
  if (heroImg && window.scrollY < window.innerHeight * 1.2) {
    heroImg.style.setProperty('--hero-y', `${(window.scrollY * 0.2).toFixed(1)}px`);
  }
  const interlude = $('#scene-oven');
  const interludeImg = $('#interlude-img');
  if (interlude && interludeImg) {
    const r = interlude.getBoundingClientRect();
    if (r.top < window.innerHeight && r.bottom > 0) {
      const p = (window.innerHeight - r.top) / (window.innerHeight + r.height);
      interludeImg.style.setProperty('--para-y', `${((p - 0.5) * 100).toFixed(1)}px`);
    }
  }
}

window.addEventListener('scroll', () => {
  if (!ticking) { ticking = true; requestAnimationFrame(updateScrollFX); }
}, { passive: true });

window.addEventListener('pointermove', e => {
  if (prefersReduced()) return;
  const heroImg = $('#hero-parallax-img');
  if (!heroImg) return;
  heroImg.style.setProperty('--hero-mx', `${(((e.clientX / window.innerWidth) - 0.5) * -14).toFixed(1)}px`);
}, { passive: true });

({ '/': home, '/menu': menu, '/reserve': reserve, '/experiences': experiences, '/story': story, '/visit': visit, '/rewards': rewards, '/checkout': checkout, '/privacy': privacy }[path] || home)();

initReveal();
initTiltCards();
updateScrollFX();

root.addEventListener('click', e => {
  const b = e.target.closest('[data-add]');
  if (!b) return;
  const x = items.find(i => i.id === b.dataset.add);
  if (x) add({ key: x.id, id: x.id, name: x.name, price: x.price });
});
