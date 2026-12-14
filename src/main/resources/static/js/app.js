// ============================================================================
// CANJE · MTG — Lógica de UI conectada a Spring Boot REST API (js/app.js)
// 2 temas (Tiza y Jade / Carbón y Salvia) · Visualización 100% carta 63:88
// ============================================================================

const THEME_STORAGE_KEY = 'canje_mtg_theme';
const THEMES = {
  tiza: 'Tiza y Jade',
  carbon: 'Carbón y Salvia'
};

const FORMAT_RULES = {
  Commander: { target: 100, maxCopies: 1 },
  Modern: { target: 60, maxCopies: 4 },
  Standard: { target: 60, maxCopies: 4 },
  Pioneer: { target: 60, maxCopies: 4 },
  Legacy: { target: 60, maxCopies: 4 },
  Pauper: { target: 60, maxCopies: 4 }
};

const SYNTAX_CHIPS = ['t:creature', 'cmc<=2', 'f:commander', 'e:mh3', 'is:foil'];

// --- Estado global ---
let activeModule = 'mercado';
let activeTheme = 'tiza';
let carouselTab = 'movers';
let searchQuery = '';
let searchDebounceTimer = null;
let marketSort = { key: 'price', dir: 'desc' };
let invSort = { key: 'total', dir: 'desc' };
let toastTimer = null;

let currentUser = {
  loggedIn: false,
  handle: '@usuario_mtg',
  email: '',
  reputation: '99.8%',
  shipmentsCount: 0
};

let allCatalogCards = [];
let marketCards = [];
let carouselCards = [];

let decks = [];
let activeDeckId = null;
let deckViewMode = 'list';
let currentHandPool = [];
let currentHandShown = [];
let mulliganCount = 0;

let inventoryData = {
  items: [],
  kpis: {
    totalValue: 0,
    totalCards: 0,
    uniqueCards: 0,
    topCardName: '—',
    topCardValue: 0,
    wishlistCount: 0
  },
  history: []
};

let ordersList = [];
let ordersHistoryOpen = false;

let cartData = {
  items: [],
  subtotal: 0,
  shippingCost: 0,
  total: 0,
  packageCount: 0,
  sellerCount: 0,
  totalUnits: 0
};

let tradeWorkbench = {
  partnerHandle: '@iker_mtg',
  myCards: [],
  theirCards: [],
  proposals: []
};
let selectedMyTradeIds = new Set();
let selectedTheirTradeIds = new Set();
let tradeSelectionInitialized = false;

let scryfallContext = 'market';
let scryfallResults = [];

// ============================================================================
// 0. UTILIDADES SEGURAS Y FORMATO
// ============================================================================
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatEur(val) {
  return '€' + Number(val || 0).toFixed(2).replace('.', ',');
}

function formatDateShort(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch (e) {
    return String(iso);
  }
}

function showToast(msg) {
  const box = document.getElementById('toast-box');
  if (!box) return;
  box.textContent = msg;
  box.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.add('hidden'), 2800);
}

function scryfallFallbackUrl(cardName, version = 'normal', setCode = '') {
  const safeVersion = version === 'small' ? 'small' : 'normal';
  const q = `exact=${encodeURIComponent(cardName || '')}&format=image&version=${safeVersion}` +
    (setCode ? `&set=${encodeURIComponent(String(setCode).toLowerCase())}` : '');
  return `https://api.scryfall.com/cards/named?${q}`;
}

function buildCardImageHtml(card, mode = 'normal') {
  const name = card?.name || 'Carta MTG';
  const setCode = card?.setCode || '';
  const primary = mode === 'small'
    ? (card?.imageSmallUrl || card?.imageNormalUrl || scryfallFallbackUrl(name, 'small', setCode))
    : (card?.imageNormalUrl || card?.imageSmallUrl || scryfallFallbackUrl(name, 'normal', setCode));
  const fallback = scryfallFallbackUrl(name, mode === 'small' ? 'small' : 'normal', '');

  return `<img src="${escapeHtml(primary)}" alt="${escapeHtml(name)}" loading="lazy" decoding="async" onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='${escapeHtml(fallback)}';}else{this.style.display='none';}" />`;
}

function renderManaBadges(manaArr) {
  if (!Array.isArray(manaArr) || !manaArr.length) return '';
  return `<div class="inline-flex items-center gap-0.5">${manaArr.map(m => {
    const cls = ['W', 'U', 'B', 'R', 'G'].includes(m) ? `mana-${m}` : 'mana-C';
    return `<span class="mana-pip ${cls}">${escapeHtml(m)}</span>`;
  }).join('')}</div>`;
}

// ============================================================================
// 1. GESTIÓN DE 2 TEMAS (TIZA Y JADE / CARBÓN Y SALVIA)
// ============================================================================
function setTheme(themeKey, silent = false) {
  if (!THEMES[themeKey]) themeKey = 'tiza';
  activeTheme = themeKey;
  document.documentElement.setAttribute('data-theme', themeKey);

  document.querySelectorAll('.theme-btn').forEach(btn => {
    const act = btn.getAttribute('data-theme-btn') === themeKey;
    btn.style.backgroundColor = act ? 'var(--accent)' : 'var(--bg)';
    btn.style.color = act ? 'var(--accent-ink)' : 'var(--ink)';
    btn.style.borderColor = act ? 'var(--accent)' : 'var(--border)';
  });

  try {
    localStorage.setItem(THEME_STORAGE_KEY, themeKey);
  } catch (e) {}

  if (activeModule === 'coleccion') renderPortfolioChart();
  if (!silent) showToast(`Tema aplicado: ${THEMES[themeKey]}`);
}

// ============================================================================
// 2. AUTENTICACIÓN (LOGIN, REGISTRO, PERFIL Y LOGOUT)
// ============================================================================
async function loadAuthSession() {
  try {
    const me = await Api.auth.me();
    if (me && me.loggedIn) {
      currentUser = {
        loggedIn: true,
        handle: me.handle || '@usuario_mtg',
        email: me.email || '',
        reputation: me.reputation || '99.8%',
        shipmentsCount: me.shipmentsCount ?? 0
      };
    } else {
      currentUser = { loggedIn: false, handle: '@invitado', email: '', reputation: '—', shipmentsCount: 0 };
    }
  } catch (e) {
    currentUser = { loggedIn: false, handle: '@invitado', email: '', reputation: '—', shipmentsCount: 0 };
  }
  renderAuthUI();
}

function renderAuthUI() {
  const label = document.getElementById('auth-header-label');
  const loggedBox = document.getElementById('sidebar-auth-logged');
  const guestBox = document.getElementById('sidebar-auth-guest');
  const handleEl = document.getElementById('sidebar-user-handle');
  const statsEl = document.getElementById('sidebar-user-stats');

  if (currentUser.loggedIn) {
    label.textContent = currentUser.handle;
    handleEl.textContent = currentUser.handle;
    const repLabel = typeof currentUser.reputation === 'number' ? `${currentUser.reputation.toFixed(1)}%` : (currentUser.reputation || '99.8%');
    statsEl.textContent = `${repLabel} · ${currentUser.shipmentsCount ?? 0} envíos`;
    loggedBox.classList.remove('hidden');
    guestBox.classList.add('hidden');
  } else {
    label.textContent = 'Iniciar sesión';
    loggedBox.classList.add('hidden');
    guestBox.classList.remove('hidden');
  }
}

function setAuthTab(tab) {
  const loginForm = document.getElementById('auth-login-form');
  const regForm = document.getElementById('auth-register-form');
  const errBox = document.getElementById('auth-error-msg');
  if (errBox) {
    errBox.textContent = '';
    errBox.classList.add('hidden');
  }

  loginForm.classList.toggle('hidden', tab !== 'login');
  regForm.classList.toggle('hidden', tab !== 'register');

  document.querySelectorAll('.authtab-btn').forEach(btn => {
    const act = btn.getAttribute('data-authtab') === tab;
    btn.style.backgroundColor = act ? 'var(--surface)' : 'transparent';
    btn.style.color = act ? 'var(--ink)' : 'var(--muted)';
    btn.style.border = act ? '1px solid var(--border)' : '1px solid transparent';
  });
}

function showAuthError(msg) {
  const errBox = document.getElementById('auth-error-msg');
  if (!errBox) return;
  errBox.textContent = msg;
  errBox.classList.remove('hidden');
}

function openAuthModal(defaultTab = 'login') {
  const modal = document.getElementById('auth-modal');
  const formView = document.getElementById('auth-form-view');
  const profileView = document.getElementById('auth-profile-view');
  const title = document.getElementById('auth-modal-title');

  if (currentUser.loggedIn) {
    title.textContent = 'Mi cuenta · CANJE · MTG';
    document.getElementById('auth-profile-handle').textContent = currentUser.handle;
    document.getElementById('auth-profile-email').textContent = currentUser.email;
    const repLabel = typeof currentUser.reputation === 'number' ? `${currentUser.reputation.toFixed(1)}%` : (currentUser.reputation || '99.8%');
    document.getElementById('auth-profile-stats').textContent =
      `Reputación ${repLabel} · ${currentUser.shipmentsCount ?? 0} envíos completados`;
    formView.classList.add('hidden');
    profileView.classList.remove('hidden');
  } else {
    title.textContent = 'Cuenta · CANJE · MTG';
    formView.classList.remove('hidden');
    profileView.classList.add('hidden');
    setAuthTab(defaultTab);
  }

  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeAuthModal() {
  const modal = document.getElementById('auth-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

async function submitLogin() {
  const emailOrHandle = document.getElementById('login-identity-input').value.trim();
  const password = document.getElementById('login-pass-input').value;
  if (!emailOrHandle || !password) {
    showAuthError('Completa usuario/correo y contraseña.');
    return;
  }

  try {
    const res = await Api.auth.login(emailOrHandle, password);
    currentUser = {
      loggedIn: true,
      handle: res.handle,
      email: res.email,
      reputation: res.reputation || '99.8%',
      shipmentsCount: res.shipmentsCount ?? 0
    };
    renderAuthUI();
    closeAuthModal();
    showToast(`Sesión iniciada como ${currentUser.handle}`);
    await refreshUserScopedData();
  } catch (err) {
    showAuthError(err.message || 'Credenciales incorrectas.');
  }
}

async function submitRegister() {
  let handle = document.getElementById('reg-handle-input').value.trim();
  const email = document.getElementById('reg-email-input').value.trim();
  const password = document.getElementById('reg-pass-input').value;

  if (!handle || !email || !password) {
    showAuthError('Completa todos los campos para registrarte.');
    return;
  }
  if (!handle.startsWith('@')) handle = '@' + handle;

  try {
    const res = await Api.auth.register(handle, email, password);
    currentUser = {
      loggedIn: true,
      handle: res.handle,
      email: res.email,
      reputation: res.reputation || '100%',
      shipmentsCount: res.shipmentsCount ?? 0
    };
    renderAuthUI();
    closeAuthModal();
    showToast(`Cuenta creada: ${currentUser.handle}`);
    await refreshUserScopedData();
  } catch (err) {
    showAuthError(err.message || 'No se pudo crear la cuenta.');
  }
}

async function logoutUser() {
  try {
    await Api.auth.logout();
  } catch (e) {}
  currentUser = { loggedIn: false, handle: '@invitado', email: '', reputation: '—', shipmentsCount: 0 };
  renderAuthUI();
  closeAuthModal();
  showToast('Sesión cerrada. Modo invitado activo.');
  await refreshUserScopedData();
}

async function refreshUserScopedData() {
  tradeSelectionInitialized = false;
  await Promise.all([
    loadInventory(),
    loadCart(),
    loadDecks(),
    loadOrders()
  ]);
  if (activeModule === 'intercambios') {
    await loadTradeWorkbench();
  }
}

// ============================================================================
// 3. NAVEGACIÓN ENTRE MÓDULOS
// ============================================================================
async function switchModule(mod) {
  activeModule = mod;
  document.querySelectorAll('.module-section').forEach(s => s.classList.add('hidden'));
  const view = document.getElementById(`view-${mod}`);
  if (view) view.classList.remove('hidden');

  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-nav') === mod);
  });

  if (mod === 'mercado') {
    renderSyntaxChips();
    await Promise.all([loadCarousel(), loadMarketTable()]);
  } else if (mod === 'mazos') {
    await loadDecks();
  } else if (mod === 'intercambios') {
    if (!decks.length) await loadDecks();
    await loadTradeWorkbench();
  } else if (mod === 'coleccion') {
    await Promise.all([loadInventory(), loadOrders()]);
    renderPortfolioChart();
  }
}

// ============================================================================
// 4. MÓDULO 1 — MERCADO (CARRUSEL 63:88 + TABLA + INSPECTOR + FICHA)
// ============================================================================
async function loadAllCatalogCards() {
  try {
    const list = await Api.cards.list();
    allCatalogCards = Array.isArray(list) ? list : [];
    populateCatalogSelects();
  } catch (e) {
    console.error('Error cargando catálogo completo:', e);
  }
}

function populateCatalogSelects() {
  const optionsHtml = allCatalogCards.map(c =>
    `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)} [${escapeHtml(c.setCode)}] · ${formatEur(c.priceEur)}</option>`
  ).join('');

  const deckSel = document.getElementById('deck-quick-add-select');
  if (deckSel) deckSel.innerHTML = optionsHtml;

  const invSel = document.getElementById('inv-add-card-select');
  if (invSel) invSel.innerHTML = optionsHtml;
}

function renderSyntaxChips() {
  const row = document.getElementById('syntax-chips-row');
  if (!row) return;
  const activeTokens = searchQuery.toLowerCase().split(/\s+/).filter(Boolean);
  const label = '<span class="mono-num text-[10px] uppercase text-mut mr-1">Filtros rápidos (combinables):</span>';
  row.innerHTML = label + SYNTAX_CHIPS.map(tok => {
    const isAct = activeTokens.includes(tok.toLowerCase());
    return `<button onclick="toggleSyntaxFilter('${tok}')" class="px-2 py-0.5 rounded-[4px] mono-num text-[11px] border cursor-pointer" style="background-color:${isAct ? 'var(--accent)' : 'var(--bg)'}; color:${isAct ? 'var(--accent-ink)' : 'var(--ink)'}; border-color:${isAct ? 'var(--accent)' : 'var(--border)'};">${tok}</button>`;
  }).join('');
}

function toggleSyntaxFilter(token) {
  const parts = searchQuery.trim().split(/\s+/).filter(Boolean);
  const idx = parts.findIndex(p => p.toLowerCase() === token.toLowerCase());
  if (idx >= 0) parts.splice(idx, 1);
  else parts.push(token);
  searchQuery = parts.join(' ');
  document.getElementById('market-search-input').value = searchQuery;
  renderSyntaxChips();
  loadMarketTable();
}

function handleMarketSearch(val) {
  searchQuery = val;
  renderSyntaxChips();
  clearTimeout(searchDebounceTimer);
  searchDebounceTimer = setTimeout(() => {
    loadMarketTable();
  }, 200);
}

function clearSearchInput() {
  searchQuery = '';
  document.getElementById('market-search-input').value = '';
  renderSyntaxChips();
  loadMarketTable();
}

function setCarouselTab(tab) {
  carouselTab = tab;
  loadCarousel();
}

async function loadCarousel() {
  document.querySelectorAll('.ctab-btn').forEach(btn => {
    const act = btn.getAttribute('data-ctab') === carouselTab;
    btn.style.backgroundColor = act ? 'var(--accent-soft)' : 'transparent';
    btn.style.color = act ? 'var(--accent)' : 'var(--muted)';
    btn.style.fontWeight = act ? '600' : '400';
  });

  try {
    const list = await Api.cards.list({ tag: carouselTab });
    carouselCards = (Array.isArray(list) ? list : []).slice(0, 8);
  } catch (e) {
    carouselCards = [];
  }
  renderCarousel();
}

function renderCarousel() {
  const strip = document.getElementById('carousel-strip');
  if (!strip) return;
  strip.scrollLeft = 0;

  if (!carouselCards.length) {
    strip.innerHTML = `<div class="py-6 text-xs text-mut">No hay cartas destacadas en esta categoría.</div>`;
    document.getElementById('carousel-counter').textContent = '00 / 00';
    return;
  }

  strip.innerHTML = carouselCards.map(c => {
    const trend = Number(c.trend7d || 0);
    const trendStr = (trend >= 0 ? '+' : '') + trend.toFixed(1) + '%';
    const trendCol = trend >= 0 ? 'var(--pos)' : 'var(--neg)';
    return `
      <article onmouseenter="inspectMarketCard(${Number(c.id)})" class="carousel-item bg-main border border-ui rounded-[6px] overflow-hidden flex flex-col">
        <div class="px-2.5 py-1.5 bg-surf border-b border-ui flex items-center justify-between gap-1">
          <span class="mono-num text-[10px] font-bold text-main">[${escapeHtml(c.setCode)}] · ${escapeHtml(c.conditionGrade || 'NM')}</span>
          <span class="mono-num text-[10px] font-bold px-1.5 py-0.5 rounded-[3px] solid-badge" style="color:${trendCol}">${trendStr}</span>
        </div>

        <div class="p-2 bg-main cursor-pointer" onclick="openCardDetailModal(${Number(c.id)})">
          <div class="mtg-card-frame">${buildCardImageHtml(c, 'normal')}</div>
        </div>

        <div class="p-2.5 bg-surf border-t border-ui flex-1 flex flex-col justify-between gap-2">
          <div>
            <div class="flex items-start justify-between gap-1.5">
              <button onclick="openCardDetailModal(${Number(c.id)})" class="text-left text-xs font-bold text-main hover:text-[var(--accent)] truncate cursor-pointer">${escapeHtml(c.name)}</button>
              ${renderManaBadges(c.mana)}
            </div>
            <div class="mono-num text-[10px] text-mut truncate mt-0.5">${escapeHtml(c.typeLine || '')}</div>
          </div>
          <div class="flex items-center justify-between pt-1.5 border-t border-ui">
            <span class="mono-num text-xs font-bold text-main">${formatEur(c.priceEur)}</span>
            <button onclick="addToCart(${Number(c.id)})" class="px-2 py-1 rounded-[4px] btn-acc mono-num text-[10px] font-semibold cursor-pointer">+ Cesta</button>
          </div>
        </div>
      </article>
    `;
  }).join('');

  updateCarouselCounter();
}

function updateCarouselCounter() {
  const strip = document.getElementById('carousel-strip');
  const total = carouselCards.length;
  if (!strip || !total) return;
  const step = 218;
  const idx = Math.min(total, Math.max(1, Math.round(strip.scrollLeft / step) + 1));
  document.getElementById('carousel-counter').textContent =
    `${String(idx).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
}

function scrollCarousel(dir) {
  const strip = document.getElementById('carousel-strip');
  if (!strip) return;
  strip.scrollBy({ left: dir * 218, behavior: 'smooth' });
}

function sortMarketBy(key) {
  if (marketSort.key === key) {
    marketSort.dir = marketSort.dir === 'asc' ? 'desc' : 'asc';
  } else {
    marketSort = { key, dir: (key === 'price' || key === 'trend') ? 'desc' : 'asc' };
  }
  loadMarketTable();
}

async function loadMarketTable() {
  document.querySelectorAll('[data-msort]').forEach(el => {
    const k = el.getAttribute('data-msort');
    el.textContent = marketSort.key === k ? (marketSort.dir === 'asc' ? '↑' : '↓') : '';
  });

  try {
    const list = await Api.cards.list({
      q: searchQuery.trim(),
      sort: marketSort.key,
      dir: marketSort.dir
    });
    marketCards = Array.isArray(list) ? list : [];
  } catch (e) {
    marketCards = [];
    showToast('Error al cargar el catálogo del mercado.');
  }

  renderMarketTable();
}

function renderMarketTable() {
  document.getElementById('market-count-label').textContent = `${marketCards.length} resultados`;
  const tbody = document.getElementById('market-table-body');

  if (!marketCards.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" class="py-8 text-center text-xs text-mut space-y-2">
          <div>No hay resultados locales para "${escapeHtml(searchQuery)}".</div>
          ${searchQuery.trim() ? `<button onclick="openScryfallModal('market', '${escapeHtml(searchQuery.trim())}')" class="mt-2 px-3 py-1 rounded-[4px] btn-acc mono-num text-[11px] font-semibold cursor-pointer">Buscar "${escapeHtml(searchQuery.trim())}" en Scryfall</button>` : ''}
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = marketCards.map(c => {
    const trend = Number(c.trend7d || 0);
    const trendStr = (trend >= 0 ? '+' : '') + trend.toFixed(1) + '%';
    const trendCol = trend >= 0 ? 'var(--pos)' : 'var(--neg)';
    return `
      <tr onmouseenter="inspectMarketCard(${Number(c.id)})" class="hover:bg-[var(--surface-2)]/60">
        <td class="py-2 px-3.5">
          <div class="flex items-center gap-2.5">
            <div class="mtg-thumb-frame cursor-pointer" onclick="openCardDetailModal(${Number(c.id)})">
              ${buildCardImageHtml(c, 'small')}
            </div>
            <div class="min-w-0">
              <button onclick="openCardDetailModal(${Number(c.id)})" class="text-xs font-semibold text-main hover:text-[var(--accent)] text-left block truncate cursor-pointer">
                ${escapeHtml(c.name)} ${c.foil ? '<span class="mono-num text-[9px] px-1 py-0.2 rounded-[3px] bg-acc-soft ml-1">FOIL</span>' : ''}
              </button>
              <div class="mono-num text-[10px] text-mut truncate">${escapeHtml(c.typeLine || '')} · ${escapeHtml(c.seller || 'MadridSingles')}</div>
            </div>
          </div>
        </td>
        <td class="py-2 px-3 mono-num text-xs text-mut">[${escapeHtml(c.setCode)}]</td>
        <td class="py-2 px-3">${renderManaBadges(c.mana)}</td>
        <td class="py-2 px-3 mono-num text-xs text-main">${escapeHtml(c.conditionGrade || 'NM')}</td>
        <td class="py-2 px-3 mono-num text-xs text-right font-semibold" style="color:${trendCol}">${trendStr}</td>
        <td class="py-2 px-3 mono-num text-xs text-right font-bold text-main">${formatEur(c.priceEur)}</td>
        <td class="py-2 px-3.5 text-right">
          <button onclick="addToCart(${Number(c.id)})" class="px-2.5 py-1 rounded-[4px] btn-acc mono-num text-[11px] font-semibold cursor-pointer">+ Cesta</button>
        </td>
      </tr>
    `;
  }).join('');

  inspectMarketCard(marketCards[0].id);
}

function findCardById(cardId) {
  return (
    marketCards.find(c => String(c.id) === String(cardId)) ||
    carouselCards.find(c => String(c.id) === String(cardId)) ||
    allCatalogCards.find(c => String(c.id) === String(cardId)) ||
    null
  );
}

function inspectMarketCard(cardId) {
  const c = findCardById(cardId);
  if (!c) return;
  document.getElementById('market-insp-set').textContent = `[${c.setCode || '---'}]`;
  document.getElementById('market-insp-img').innerHTML = buildCardImageHtml(c, 'normal');
  document.getElementById('market-insp-name').textContent = c.name || '—';
  document.getElementById('market-insp-mana').innerHTML = renderManaBadges(c.mana);
  document.getElementById('market-insp-type').textContent = c.typeLine || '—';
  document.getElementById('market-insp-oracle').textContent = c.oracleText || 'Sin texto de reglas.';
  document.getElementById('market-insp-price').textContent = formatEur(c.priceEur);
  document.getElementById('market-insp-seller').textContent = c.seller || 'MadridSingles';
  document.getElementById('market-insp-cart-btn').onclick = () => addToCart(c.id);
  document.getElementById('market-insp-deck-btn').onclick = () => addCardToActiveDeck(c.id);
  document.getElementById('market-insp-detail-btn').onclick = () => openCardDetailModal(c.id);
}

async function openCardDetailModal(cardId) {
  const modal = document.getElementById('card-detail-modal');
  const title = document.getElementById('detail-modal-title');
  const body = document.getElementById('detail-modal-body');

  title.textContent = 'Cargando ficha...';
  body.innerHTML = `<div class="py-10 text-center text-xs text-mut">Cargando datos de carta...</div>`;
  modal.classList.remove('hidden');
  modal.classList.add('flex');

  try {
    const detail = await Api.cards.detail(cardId);
    const c = detail.card;
    const inWish = Boolean(detail.inWishlist);
    const offers = Array.isArray(detail.offers) ? detail.offers : [];
    const cardFormats = Array.isArray(c.formats) ? c.formats.map(f => String(f).toLowerCase()) : [];
    const formatsAll = ['standard', 'pioneer', 'modern', 'commander', 'legacy'];

    title.textContent = `${c.name} [${c.setCode}]`;
    body.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-4">
        <div class="mtg-card-frame">${buildCardImageHtml(c, 'normal')}</div>
        <div class="space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h2 class="text-base font-bold text-main">${escapeHtml(c.name)}</h2>
              <div class="mono-num text-xs text-mut">${escapeHtml(c.typeLine || '')} · ${escapeHtml(c.rarity || '')}</div>
            </div>
            ${renderManaBadges(c.mana)}
          </div>
          <p class="text-xs text-main p-2.5 rounded-[4px] bg-main border border-ui leading-relaxed">${escapeHtml(c.oracleText || 'Sin texto de reglas.')}</p>

          <div>
            <div class="mono-num text-[10px] uppercase font-bold text-mut mb-1.5">Legalidad por formato</div>
            <div class="flex flex-wrap gap-1.5">
              ${formatsAll.map(f => {
                const leg = cardFormats.includes(f);
                return `<span class="mono-num text-[10px] px-2 py-0.5 rounded-[3px] border border-ui uppercase" style="background-color:${leg ? 'var(--accent-soft)' : 'var(--bg)'}; color:${leg ? 'var(--accent)' : 'var(--muted)'};">${f}: ${leg ? 'Legal' : 'No'}</span>`;
              }).join('')}
            </div>
          </div>

          <div>
            <div class="mono-num text-[10px] uppercase font-bold text-mut mb-1.5">Ofertas verificadas</div>
            <div class="divide-y divide-[var(--border)] border border-ui rounded-[4px]">
              ${offers.map(o => `
                <div class="px-2.5 py-1.5 flex items-center justify-between text-xs bg-main">
                  <span class="font-medium text-main">${escapeHtml(o.seller)} <span class="mono-num text-[10px] text-mut">(${escapeHtml(o.conditionGrade || 'NM')})</span></span>
                  <div class="flex items-center gap-2">
                    <span class="mono-num font-bold text-main">${formatEur(o.priceEur)}</span>
                    <button onclick="addToCart(${Number(c.id)}, { seller: '${escapeHtml(o.seller)}', conditionGrade: '${escapeHtml(o.conditionGrade || 'NM')}', unitPrice: ${Number(o.priceEur)} })" class="px-2 py-0.5 rounded-[3px] btn-acc mono-num text-[10px] cursor-pointer">+ Cesta</button>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="flex flex-wrap gap-2 pt-1">
            <button onclick="addCardToActiveDeck(${Number(c.id)})" class="px-3 py-1.5 rounded-[4px] bg-alt border border-ui hover:border-[var(--accent)] mono-num text-xs font-medium text-main cursor-pointer">+ Añadir al mazo activo</button>
            <button onclick="toggleWishlist(${Number(c.id)})" class="px-3 py-1.5 rounded-[4px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-xs font-medium text-main cursor-pointer">${inWish ? '★ En Deseados' : '☆ Añadir a Deseados'}</button>
          </div>
        </div>
      </div>
    `;
  } catch (err) {
    body.innerHTML = `<div class="py-8 text-center text-xs" style="color:var(--neg);">Error al cargar ficha: ${escapeHtml(err.message)}</div>`;
  }
}

function closeCardDetailModal() {
  const modal = document.getElementById('card-detail-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

async function toggleWishlist(cardId) {
  try {
    const res = await Api.wishlist.toggle(cardId);
    showToast(res.inWishlist ? 'Añadida a tu lista de deseados.' : 'Quitada de tu lista de deseados.');
    if (res.wishlistCount !== undefined) {
      inventoryData.kpis.wishlistCount = res.wishlistCount;
      const wishEl = document.getElementById('kpi-wish-count');
      if (wishEl) wishEl.textContent = String(res.wishlistCount);
    }
    await openCardDetailModal(cardId);
  } catch (err) {
    showToast(err.message || 'No se pudo actualizar Deseados.');
  }
}

// ============================================================================
// 5. BUSCADOR EN VIVO SCRYFALL (IMPORTACIÓN A H2)
// ============================================================================
function openScryfallModal(context = 'market', initialQuery = '') {
  scryfallContext = context;
  const labels = { market: 'Catálogo', deck: 'Añadir a Mazo', inventory: 'Añadir a Colección' };
  document.getElementById('scryfall-context-badge').textContent = labels[context] || 'Catálogo';

  const input = document.getElementById('scryfall-search-input');
  input.value = (initialQuery || '').trim();

  const modal = document.getElementById('scryfall-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  input.focus();

  if (input.value) {
    runScryfallSearch();
  }
}

function closeScryfallModal() {
  const modal = document.getElementById('scryfall-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

async function runScryfallSearch() {
  const q = document.getElementById('scryfall-search-input').value.trim();
  const container = document.getElementById('scryfall-results-container');
  const btn = document.getElementById('scryfall-search-btn');

  if (!q) {
    showToast('Escribe una carta o consulta para buscar en Scryfall.');
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Buscando...';
  container.innerHTML = `<div class="py-10 text-center mono-num text-xs text-mut">Consultando Scryfall API en vivo...</div>`;

  try {
    const results = await Api.scryfall.search(q);
    scryfallResults = Array.isArray(results) ? results : [];

    if (!scryfallResults.length) {
      container.innerHTML = `<div class="py-10 text-center text-xs text-mut">Sin resultados en Scryfall para "${escapeHtml(q)}".</div>`;
      return;
    }

    container.innerHTML = `
      <div class="scryfall-results-grid">
        ${scryfallResults.map((c, idx) => `
          <div class="bg-main border border-ui rounded-[6px] overflow-hidden flex flex-col">
            <div class="px-2 py-1 bg-surf border-b border-ui flex items-center justify-between mono-num text-[10px]">
              <span class="font-bold text-main">[${escapeHtml(c.setCode || 'MTG')}]</span>
              <span class="font-bold text-acc">${formatEur(c.priceEur)}</span>
            </div>
            <div class="p-2 bg-main">
              <div class="mtg-card-frame">${buildCardImageHtml(c, 'normal')}</div>
            </div>
            <div class="p-2 bg-surf border-t border-ui flex-1 flex flex-col justify-between gap-2">
              <div>
                <div class="text-xs font-bold text-main truncate" title="${escapeHtml(c.name)}">${escapeHtml(c.name)}</div>
                <div class="mono-num text-[10px] text-mut truncate">${escapeHtml(c.typeLine || '')}</div>
              </div>
              <div class="space-y-1">
                ${scryfallContext === 'deck' ? `
                  <button onclick="importScryfallCard(${idx}, 'deck')" class="w-full py-1 rounded-[4px] btn-acc mono-num text-[10px] font-semibold cursor-pointer">+ Importar al mazo</button>
                ` : scryfallContext === 'inventory' ? `
                  <button onclick="importScryfallCard(${idx}, 'inventory')" class="w-full py-1 rounded-[4px] btn-acc mono-num text-[10px] font-semibold cursor-pointer">+ Importar a colección</button>
                ` : `
                  <button onclick="importScryfallCard(${idx}, 'catalog')" class="w-full py-1 rounded-[4px] btn-acc mono-num text-[10px] font-semibold cursor-pointer">+ Importar al catálogo</button>
                `}
                <div class="grid grid-cols-2 gap-1">
                  <button onclick="importScryfallCard(${idx}, 'cart')" class="py-1 rounded-[4px] bg-alt border border-ui hover:border-[var(--accent)] mono-num text-[10px] text-main cursor-pointer">+ Cesta</button>
                  <button onclick="importScryfallCard(${idx}, '${scryfallContext === 'deck' ? 'inventory' : 'deck'}')" class="py-1 rounded-[4px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-[10px] text-main cursor-pointer">${scryfallContext === 'deck' ? '+ Col.' : '+ Mazo'}</button>
                </div>
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  } catch (err) {
    container.innerHTML = `<div class="py-10 text-center text-xs" style="color:var(--neg);">Error al consultar Scryfall: ${escapeHtml(err.message)}</div>`;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Buscar';
  }
}

async function importScryfallCard(idx, targetAction = 'catalog') {
  const cardDto = scryfallResults[idx];
  if (!cardDto) return;

  try {
    const saved = await Api.scryfall.importCard(cardDto);
    await loadAllCatalogCards();
    if (activeModule === 'mercado') await loadMarketTable();

    if (targetAction === 'deck') {
      await addCardToActiveDeck(saved.id);
      closeScryfallModal();
    } else if (targetAction === 'inventory') {
      const cond = document.getElementById('inv-add-cond')?.value || 'NM';
      const qty = Math.max(1, parseInt(document.getElementById('inv-add-qty')?.value, 10) || 1);
      inventoryData = await Api.inventory.add(saved.id, qty, cond);
      renderInventoryModule();
      showToast(`Importada y añadida a Mi Colección: ${saved.name}`);
      closeScryfallModal();
    } else if (targetAction === 'cart') {
      await addToCart(saved.id, {
        seller: saved.seller || 'MadridSingles',
        conditionGrade: saved.conditionGrade || 'NM',
        unitPrice: saved.priceEur
      });
    } else {
      showToast(`Importada al catálogo local: ${saved.name} [${saved.setCode}]`);
    }
  } catch (err) {
    showToast(err.message || 'No se pudo importar la carta.');
  }
}

// ============================================================================
// 6. MÓDULO 2 — MAZOS (MULTIMAZO + FORMATO + FALTANTES + SIMULADOR)
// ============================================================================
async function loadDecks() {
  try {
    const list = await Api.decks.list();
    decks = Array.isArray(list) ? list : [];
    if (!decks.some(d => String(d.id) === String(activeDeckId))) {
      activeDeckId = decks[0]?.id ?? null;
    }
  } catch (e) {
    decks = [];
    showToast('Error al cargar mazos.');
  }
  renderDeckModule();
}

function getActiveDeck() {
  return decks.find(d => String(d.id) === String(activeDeckId)) || decks[0] || null;
}

function getDeckMissingCardNames() {
  const missing = new Set();
  const deck = getActiveDeck();
  if (!deck) return missing;
  (deck.groups || []).forEach(g => (g.cards || []).forEach(c => {
    if ((c.ownedQty ?? 0) < (c.quantity ?? 0)) {
      missing.add((c.name || '').toLowerCase());
    }
  }));
  return missing;
}

function selectDeck(deckId) {
  activeDeckId = deckId;
  renderDeckModule();
  if (activeModule === 'intercambios') renderTradeWorkbench();
}

async function changeActiveDeckFormat(newFormat) {
  const deck = getActiveDeck();
  if (!deck) return;
  try {
    const updated = await Api.decks.update(deck.id, deck.name, newFormat);
    replaceDeckInState(updated);
    renderDeckModule();
    showToast(`Formato de "${updated.name}" cambiado a ${updated.format}.`);
  } catch (err) {
    showToast(err.message || 'No se pudo cambiar el formato.');
  }
}

function replaceDeckInState(updatedDeck) {
  if (!updatedDeck) return;
  const idx = decks.findIndex(d => String(d.id) === String(updatedDeck.id));
  if (idx >= 0) decks[idx] = updatedDeck;
  else decks.push(updatedDeck);
}

function openNewDeckModal() {
  document.getElementById('new-deck-name').value = '';
  document.getElementById('new-deck-format').value = 'Commander';
  const modal = document.getElementById('new-deck-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  document.getElementById('new-deck-name').focus();
}

function closeNewDeckModal() {
  const modal = document.getElementById('new-deck-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

async function createNewDeck() {
  const name = document.getElementById('new-deck-name').value.trim();
  const format = document.getElementById('new-deck-format').value;
  if (!name) {
    showToast('Escribe un nombre para el nuevo mazo.');
    return;
  }

  try {
    const created = await Api.decks.create(name, format);
    decks.push(created);
    activeDeckId = created.id;
    closeNewDeckModal();
    renderDeckModule();
    showToast(`Mazo "${created.name}" (${created.format}) creado.`);
  } catch (err) {
    showToast(err.message || 'No se pudo crear el mazo.');
  }
}

async function deleteActiveDeck() {
  if (decks.length <= 1) {
    showToast('Debes mantener al menos un mazo.');
    return;
  }
  const deck = getActiveDeck();
  if (!deck) return;

  try {
    await Api.decks.remove(deck.id);
    decks = decks.filter(d => String(d.id) !== String(deck.id));
    activeDeckId = decks[0]?.id ?? null;
    renderDeckModule();
    showToast(`Mazo "${deck.name}" eliminado.`);
  } catch (err) {
    showToast(err.message || 'No se pudo eliminar el mazo.');
  }
}

function quickAddCardToActiveDeck() {
  const sel = document.getElementById('deck-quick-add-select');
  if (sel && sel.value) addCardToActiveDeck(Number(sel.value));
}

function setDeckViewMode(mode) {
  deckViewMode = mode;
  renderDeckModule();
}

async function changeDeckCardQty(cardId, delta) {
  const deck = getActiveDeck();
  if (!deck) return;
  try {
    const updated = await Api.decks.updateCard(deck.id, cardId, delta);
    replaceDeckInState(updated);
    renderDeckModule();
  } catch (err) {
    showToast(err.message || 'No se pudo actualizar la carta en el mazo.');
  }
}

async function addCardToActiveDeck(cardId) {
  if (!decks.length) await loadDecks();
  const deck = getActiveDeck();
  if (!deck) {
    showToast('Crea un mazo primero.');
    return;
  }
  try {
    const updated = await Api.decks.updateCard(deck.id, cardId, 1);
    replaceDeckInState(updated);
    showToast(`Carta añadida a "${updated.name}" (${updated.format}).`);
    if (activeModule === 'mazos') renderDeckModule();
  } catch (err) {
    showToast(err.message || 'No se pudo añadir al mazo.');
  }
}

function renderDeckModule() {
  const deck = getActiveDeck();
  const deckSel = document.getElementById('deck-selector');
  if (!deckSel) return;

  if (!deck) {
    deckSel.innerHTML = '';
    document.getElementById('deck-title-line').textContent = 'Sin mazos disponibles';
    document.getElementById('deck-cards-container').innerHTML =
      `<div class="bg-surf border border-ui rounded-[6px] p-8 text-center text-xs text-mut">Crea un nuevo mazo para empezar.</div>`;
    return;
  }

  deckSel.innerHTML = decks.map(d =>
    `<option value="${escapeHtml(d.id)}" ${String(d.id) === String(deck.id) ? 'selected' : ''}>${escapeHtml(d.name)} (${escapeHtml(d.format)})</option>`
  ).join('');
  document.getElementById('deck-format-select').value = deck.format;
  document.getElementById('deck-format-badge').textContent = (deck.format || 'Commander').toUpperCase();
  document.getElementById('delete-deck-btn').disabled = decks.length <= 1;

  document.querySelectorAll('.dview-btn').forEach(btn => {
    const act = btn.getAttribute('data-dview') === deckViewMode;
    btn.style.backgroundColor = act ? 'var(--surface)' : 'transparent';
    btn.style.color = act ? 'var(--ink)' : 'var(--muted)';
    btn.style.border = act ? '1px solid var(--border)' : '1px solid transparent';
  });

  const groups = deck.groups || [];
  const allCards = groups.flatMap((g, gIdx) => (g.cards || []).map((c, cIdx) => ({ ...c, gIdx, cIdx })));
  const totalCards = allCards.reduce((a, c) => a + Number(c.quantity || 0), 0);
  const totalValue = allCards.reduce((a, c) => a + Number(c.priceEur || 0) * Number(c.quantity || 0), 0);
  const targetSize = FORMAT_RULES[deck.format]?.target || 60;

  let missingCopiesTotal = 0;
  let missingCostTotal = 0;
  let ownedCopiesTotal = 0;
  allCards.forEach(c => {
    const qty = Number(c.quantity || 0);
    const owned = Math.min(qty, Number(c.ownedQty || 0));
    const miss = Math.max(0, qty - owned);
    ownedCopiesTotal += owned;
    missingCopiesTotal += miss;
    missingCostTotal += miss * Number(c.priceEur || 0);
  });

  const pipCounts = { W: 0, U: 0, B: 0, R: 0, G: 0 };
  const colorNames = { W: 'Blanco', U: 'Azul', B: 'Negro', R: 'Rojo', G: 'Verde' };
  allCards.forEach(c => (c.mana || []).forEach(m => {
    if (pipCounts[m] !== undefined) pipCounts[m] += Number(c.quantity || 0);
  }));
  const activeColors = Object.entries(pipCounts).filter(([, v]) => v > 0);
  const totalPips = Math.max(1, activeColors.reduce((a, [, v]) => a + v, 0));

  document.getElementById('deck-color-pips').innerHTML = activeColors.length
    ? activeColors.map(([k]) => `<span class="mana-pip mana-${k}">${k}</span>`).join('')
    : '<span class="mana-pip mana-C">C</span>';

  document.getElementById('deck-color-bars').innerHTML = activeColors.length
    ? activeColors.map(([k, v]) => {
        const pct = Math.round((v / totalPips) * 100);
        return `
          <div class="flex items-center gap-2">
            <span class="mana-pip mana-${k}">${k}</span>
            <span class="w-14 text-mut">${colorNames[k]}</span>
            <div class="flex-1 h-2 bg-alt rounded-[2px] overflow-hidden"><div class="h-full btn-acc" style="width:${pct}%"></div></div>
            <span class="mono-num text-[11px] font-semibold text-main w-9 text-right">${pct}%</span>
          </div>
        `;
      }).join('')
    : '<div class="text-xs text-mut">Añade cartas con símbolos de color para ver la distribución.</div>';

  document.getElementById('deck-title-line').textContent =
    `${deck.name} · ${deck.format} · ${totalCards}/${targetSize} cartas · ${formatEur(totalValue)}`;
  document.getElementById('deck-owned-summary').textContent =
    `${ownedCopiesTotal}/${totalCards} en colección · ${missingCopiesTotal} faltan`;

  const missingBtn = document.getElementById('deck-missing-btn');
  missingBtn.textContent = missingCopiesTotal > 0
    ? `+ Comprar faltantes (${missingCopiesTotal} · ${formatEur(missingCostTotal)})`
    : '✓ Todas en tu colección';

  const buckets = { '0': 0, '1': 0, '2': 0, '3': 0, '4': 0, '5': 0, '6+': 0 };
  allCards.forEach(c => {
    if ((c.typeLine || '').toLowerCase().includes('land')) return;
    const cmc = Number(c.cmc || 0);
    const k = cmc >= 6 ? '6+' : String(Math.floor(cmc));
    buckets[k] = (buckets[k] || 0) + Number(c.quantity || 0);
  });
  const maxVal = Math.max(1, ...Object.values(buckets));
  document.getElementById('mana-curve-bars').innerHTML = Object.entries(buckets).map(([cmc, count]) => {
    const hPct = Math.round((count / maxVal) * 100);
    return `
      <div class="flex-1 flex flex-col items-center justify-end h-full gap-1">
        <span class="mono-num text-[11px] font-semibold text-main">${count}</span>
        <div class="w-full max-w-[26px] rounded-t-[3px] btn-acc" style="height:${Math.max(4, hPct)}%"></div>
        <span class="mono-num text-[10px] text-mut border-t border-ui w-full text-center pt-1">${cmc}</span>
      </div>
    `;
  }).join('');

  const container = document.getElementById('deck-cards-container');
  if (!allCards.length) {
    container.innerHTML = `<div class="bg-surf border border-ui rounded-[6px] p-8 text-center text-xs text-mut">Este mazo aún no tiene cartas. Usa <strong>+ Añadir</strong> o <strong>+ Scryfall</strong> para empezar.</div>`;
    return;
  }

  if (deckViewMode === 'list') {
    container.innerHTML = `<div class="deck-columns-grid">${groups.map((grp, gIdx) => {
      const grpCards = grp.cards || [];
      const grpCount = grpCards.reduce((a, c) => a + Number(c.quantity || 0), 0);
      return `
        <div class="bg-surf border border-ui rounded-[6px] p-3 space-y-2">
          <div class="text-xs font-bold text-main border-b border-ui pb-1.5 flex items-center justify-between">
            <span>${escapeHtml(grp.title)}</span>
            <span class="mono-num text-[11px] text-mut">${grpCount}</span>
          </div>
          <div class="divide-y divide-[var(--border)]">
            ${grpCards.length ? grpCards.map((c, cIdx) => {
              const ownedQty = Number(c.ownedQty || 0);
              const missingQty = Math.max(0, Number(c.quantity || 0) - ownedQty);
              return `
                <div onmouseenter="previewDeckCardByIdx(${gIdx}, ${cIdx})" onclick="previewDeckCardByIdx(${gIdx}, ${cIdx})" class="py-1.5 px-1 flex items-center justify-between gap-2 hover:bg-[var(--surface-2)] rounded-[3px] cursor-pointer">
                  <div class="min-w-0 flex items-center gap-2">
                    <div class="mtg-thumb-frame">
                      ${buildCardImageHtml(c, 'small')}
                    </div>
                    <div class="min-w-0">
                      <div class="flex items-center gap-1.5">
                        <span class="mono-num text-xs font-bold text-acc">${c.quantity}x</span>
                        <span class="text-xs font-medium text-main truncate">${escapeHtml(c.name)}</span>
                      </div>
                      <span class="mono-num text-[9px] font-semibold" style="color:${missingQty === 0 ? 'var(--pos)' : 'var(--neg)'}">
                        ${missingQty === 0 ? `✓ Tienes ${ownedQty}` : `• Faltan ${missingQty} (tienes ${ownedQty})`}
                      </span>
                    </div>
                  </div>
                  <div class="flex items-center gap-1 shrink-0">
                    ${renderManaBadges(c.mana)}
                    <button onclick="event.stopPropagation(); changeDeckCardQty(${Number(c.cardId)}, -1)" class="w-4 h-4 rounded-[3px] bg-main border border-ui mono-num text-[10px] leading-none cursor-pointer">−</button>
                    <button onclick="event.stopPropagation(); changeDeckCardQty(${Number(c.cardId)}, 1)" class="w-4 h-4 rounded-[3px] bg-main border border-ui mono-num text-[10px] leading-none cursor-pointer">+</button>
                  </div>
                </div>
              `;
            }).join('') : `<div class="py-3 text-center text-[11px] text-mut">Sin cartas</div>`}
          </div>
        </div>
      `;
    }).join('')}</div>`;
  } else {
    container.innerHTML = `<div class="deck-spoiler-grid">${allCards.map(c => {
      const ownedQty = Number(c.ownedQty || 0);
      const missingQty = Math.max(0, Number(c.quantity || 0) - ownedQty);
      return `
        <div onmouseenter="previewDeckCardByIdx(${c.gIdx}, ${c.cIdx})" class="bg-surf border border-ui rounded-[5px] overflow-hidden flex flex-col">
          <div class="px-2 py-1 border-b border-ui flex items-center justify-between bg-surf">
            <span class="mono-num text-[10px] font-bold text-acc">${c.quantity}x [${escapeHtml(c.setCode)}]</span>
            <span class="mono-num text-[9px] font-bold px-1 rounded-[3px] solid-badge" style="color:${missingQty === 0 ? 'var(--pos)' : 'var(--neg)'}">
              ${missingQty === 0 ? 'EN COL.' : `FALTA ${missingQty}`}
            </span>
          </div>
          <div class="p-2 bg-main">
            <div class="mtg-card-frame">${buildCardImageHtml(c, 'normal')}</div>
          </div>
          <div class="px-2 py-1.5 bg-surf border-t border-ui flex items-center justify-between gap-1">
            <span class="text-[11px] font-semibold text-main truncate">${escapeHtml(c.name)}</span>
            <div class="flex items-center gap-1 shrink-0">
              <button onclick="changeDeckCardQty(${Number(c.cardId)}, -1)" class="w-4 h-4 rounded-[3px] bg-main border border-ui mono-num text-[10px] cursor-pointer">−</button>
              <button onclick="changeDeckCardQty(${Number(c.cardId)}, 1)" class="w-4 h-4 rounded-[3px] bg-main border border-ui mono-num text-[10px] cursor-pointer">+</button>
            </div>
          </div>
        </div>
      `;
    }).join('')}</div>`;
  }

  if (allCards[0]) previewDeckCardByIdx(allCards[0].gIdx, allCards[0].cIdx);
}

function previewDeckCardByIdx(gIdx, cIdx) {
  const deck = getActiveDeck();
  const c = deck?.groups?.[gIdx]?.cards?.[cIdx];
  if (!c) return;
  document.getElementById('deck-inspector-img-wrap').innerHTML = buildCardImageHtml(c, 'normal');
  document.getElementById('deck-preview-set').textContent = `[${c.setCode || '---'}]`;
  document.getElementById('deck-preview-name').textContent = c.name || '—';
  document.getElementById('deck-preview-mana').innerHTML = renderManaBadges(c.mana);
  document.getElementById('deck-preview-type').textContent = c.typeLine || '—';
  document.getElementById('deck-preview-text').textContent = c.oracleText || 'Sin texto de reglas.';
}

async function addMissingDeckCardsToCart() {
  const deck = getActiveDeck();
  if (!deck) return;
  try {
    const res = await Api.cart.addMissingFromDeck(deck.id);
    if (res.cart) {
      cartData = res.cart;
      renderCart();
    }
    if (!res.addedCopies) {
      showToast(`Ya tienes todas las cartas de "${deck.name}" en tu colección.`);
      return;
    }
    showToast(`Añadidas ${res.addedCopies} copias faltantes de "${deck.name}" a la cesta.`);
    openCartDrawer(true);
  } catch (err) {
    showToast(err.message || 'No se pudieron añadir las cartas faltantes.');
  }
}

// --- Simulador de Mano Inicial (cliente) ---
function toggleHandSimulator(forceState) {
  const panel = document.getElementById('hand-sim-panel');
  const show = typeof forceState === 'boolean' ? forceState : panel.classList.contains('hidden');
  panel.classList.toggle('hidden', !show);
  if (show) drawOpeningHand(7);
}

function buildShuffledDeckPool() {
  const pool = [];
  const deck = getActiveDeck();
  if (!deck) return pool;
  (deck.groups || []).forEach(grp => (grp.cards || []).forEach(c => {
    const qty = Number(c.quantity || 0);
    for (let i = 0; i < qty; i++) pool.push(c);
  }));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}

function drawOpeningHand(size = 7) {
  mulliganCount = 0;
  currentHandPool = buildShuffledDeckPool();
  currentHandShown = currentHandPool.splice(0, Math.min(size, currentHandPool.length));
  renderHandSim();
}

function doMulligan() {
  mulliganCount++;
  const nextSize = Math.max(1, 7 - mulliganCount);
  currentHandPool = buildShuffledDeckPool();
  currentHandShown = currentHandPool.splice(0, Math.min(nextSize, currentHandPool.length));
  renderHandSim();
}

function drawNextFromPool() {
  if (!currentHandPool.length) {
    showToast('No quedan más cartas en la biblioteca.');
    return;
  }
  currentHandShown.push(currentHandPool.shift());
  renderHandSim();
}

function renderHandSim() {
  document.getElementById('hand-sim-status').textContent =
    `${currentHandShown.length} cartas · Mulligan ${mulliganCount}`;
  document.getElementById('hand-sim-cards').innerHTML = currentHandShown.map(c => `
    <div class="space-y-1">
      <div class="mtg-card-frame">${buildCardImageHtml(c, 'normal')}</div>
      <div class="mono-num text-[10px] text-main truncate text-center">${escapeHtml(c.name)}</div>
    </div>
  `).join('');
}

// ============================================================================
// 7. MÓDULO 3 — INTERCAMBIOS (WORKBENCH + HISTORIAL DE PROPUESTAS)
// ============================================================================
async function loadTradeWorkbench() {
  try {
    const data = await Api.trades.workbench();
    tradeWorkbench = {
      partnerHandle: data?.partnerHandle || '@iker_mtg',
      myCards: Array.isArray(data?.myCards) ? data.myCards : [],
      theirCards: Array.isArray(data?.theirCards) ? data.theirCards : [],
      proposals: Array.isArray(data?.proposals) ? data.proposals : []
    };

    if (!tradeSelectionInitialized) {
      selectedMyTradeIds = new Set(tradeWorkbench.myCards.slice(0, 2).map(c => String(c.cardId)));
      selectedTheirTradeIds = new Set(tradeWorkbench.theirCards.slice(0, 1).map(c => String(c.cardId)));
      tradeSelectionInitialized = true;
    }
  } catch (e) {
    showToast('Error al cargar mesa de intercambios.');
  }
  renderTradeWorkbench();
}

function toggleTradeCard(side, cardId) {
  const key = String(cardId);
  const set = side === 'my' ? selectedMyTradeIds : selectedTheirTradeIds;
  if (set.has(key)) set.delete(key);
  else set.add(key);
  renderTradeWorkbench();
}

function renderTradeWorkbench() {
  const partner = tradeWorkbench.partnerHandle || '@iker_mtg';
  document.getElementById('trade-partner-title').textContent = partner;
  document.getElementById('trade-partner-offer').textContent = partner;
  document.getElementById('trade-partner-folder').textContent = partner;

  const missingSet = getDeckMissingCardNames();
  const mySelected = tradeWorkbench.myCards.filter(c => selectedMyTradeIds.has(String(c.cardId)));
  const theirSelected = tradeWorkbench.theirCards.filter(c => selectedTheirTradeIds.has(String(c.cardId)));

  const mySum = mySelected.reduce((a, b) => a + Number(b.priceEur || 0), 0);
  const theirSum = theirSelected.reduce((a, b) => a + Number(b.priceEur || 0), 0);
  const total = Math.max(0.01, mySum + theirSum);
  const diff = mySum - theirSum;

  document.getElementById('trade-my-total').textContent = formatEur(mySum);
  document.getElementById('trade-their-total').textContent = formatEur(theirSum);
  document.getElementById('trade-my-count').textContent = `${mySelected.length} activas`;
  document.getElementById('trade-their-count').textContent = `${theirSelected.length} activas`;
  document.getElementById('trade-bar-my').style.width = `${(mySum / total) * 100}%`;
  document.getElementById('trade-bar-their').style.width = `${(theirSum / total) * 100}%`;

  const diffBadge = document.getElementById('trade-diff-badge');
  diffBadge.textContent = `Diferencia: ${diff >= 0 ? '+' : ''}${formatEur(diff)}`;
  diffBadge.style.color = Math.abs(diff) <= 5 ? 'var(--pos)' : 'var(--neg)';

  const renderRow = (list, side) => {
    if (!list.length) {
      return `<div class="p-6 text-center text-xs text-mut">No hay cartas disponibles en esta carpeta.</div>`;
    }
    const selSet = side === 'my' ? selectedMyTradeIds : selectedTheirTradeIds;
    return list.map(c => {
      const checked = selSet.has(String(c.cardId));
      const needed = side === 'their' && missingSet.has((c.name || '').toLowerCase());
      return `
        <label class="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-[var(--surface-2)]/60 cursor-pointer">
          <div class="flex items-center gap-2.5 min-w-0">
            <input type="checkbox" ${checked ? 'checked' : ''} onchange="toggleTradeCard('${side}', ${Number(c.cardId)})" class="w-4 h-4 accent-[var(--accent)] cursor-pointer" />
            <div class="mtg-thumb-frame">${buildCardImageHtml(c, 'small')}</div>
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="text-xs font-semibold text-main truncate">${escapeHtml(c.name)}</span>
                ${needed ? '<span class="mono-num text-[9px] font-bold px-1.5 py-0.5 rounded-[3px] bg-acc-soft">Te falta en mazo</span>' : ''}
              </div>
              <div class="mono-num text-[10px] text-mut">[${escapeHtml(c.setCode)}] · ${escapeHtml(c.conditionGrade || 'NM')}</div>
            </div>
          </div>
          <span class="mono-num text-xs font-bold text-main shrink-0">${formatEur(c.priceEur)}</span>
        </label>
      `;
    }).join('');
  };

  document.getElementById('trade-my-list').innerHTML = renderRow(tradeWorkbench.myCards, 'my');
  document.getElementById('trade-their-list').innerHTML = renderRow(tradeWorkbench.theirCards, 'their');

  renderTradeProposals();
}

function renderTradeProposals() {
  const proposals = tradeWorkbench.proposals || [];
  document.getElementById('trade-proposals-count').textContent =
    `${proposals.length} ${proposals.length === 1 ? 'propuesta' : 'propuestas'}`;

  const listEl = document.getElementById('trade-proposals-list');
  if (!proposals.length) {
    listEl.innerHTML = `<div class="p-6 text-center text-xs text-mut">Aún no has enviado ninguna propuesta de intercambio.</div>`;
    return;
  }

  listEl.innerHTML = proposals.map(p => {
    const status = String(p.status || 'PENDIENTE').toUpperCase();
    const statusCls = status === 'ACEPTADO'
      ? 'status-aceptado'
      : (status === 'RECHAZADO' ? 'status-rechazado' : 'status-pendiente');
    return `
      <div class="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-surf">
        <div class="space-y-0.5 min-w-0">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="mono-num text-xs font-bold text-main">#${escapeHtml(p.id)} · ${escapeHtml(p.partnerHandle)}</span>
            <span class="status-badge ${statusCls}">${escapeHtml(status)}</span>
            <span class="mono-num text-[10px] text-mut">${formatDateShort(p.createdAt)}</span>
          </div>
          <div class="mono-num text-[11px] text-mut">
            Tu oferta: <strong class="text-main">${p.myItemsCount ?? 0} cartas (${formatEur(p.myTotal)})</strong>
            · Suya: <strong class="text-main">${p.theirItemsCount ?? 0} cartas (${formatEur(p.theirTotal)})</strong>
          </div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          ${status !== 'ACEPTADO' ? `<button onclick="updateTradeStatus(${Number(p.id)}, 'ACEPTADO')" class="px-2.5 py-1 rounded-[4px] btn-acc mono-num text-[10px] font-semibold cursor-pointer">Aceptar</button>` : ''}
          ${status !== 'RECHAZADO' ? `<button onclick="updateTradeStatus(${Number(p.id)}, 'RECHAZADO')" class="px-2.5 py-1 rounded-[4px] bg-main border border-ui hover:border-[var(--neg)] mono-num text-[10px] text-mut hover:text-[var(--neg)] cursor-pointer">Rechazar</button>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

async function proposeTrade() {
  const myCardIds = Array.from(selectedMyTradeIds).map(Number);
  const theirCardIds = Array.from(selectedTheirTradeIds).map(Number);
  if (!myCardIds.length || !theirCardIds.length) {
    showToast('Selecciona al menos una carta en cada lado para proponer el trueque.');
    return;
  }

  try {
    await Api.trades.create({
      partnerHandle: tradeWorkbench.partnerHandle,
      myCardIds,
      theirCardIds
    });
    showToast(`Propuesta enviada a ${tradeWorkbench.partnerHandle}.`);
    await loadTradeWorkbench();
  } catch (err) {
    showToast(err.message || 'No se pudo enviar la propuesta.');
  }
}

async function updateTradeStatus(proposalId, status) {
  try {
    await Api.trades.updateStatus(proposalId, status);
    showToast(`Propuesta #${proposalId} marcada como ${status}.`);
    await loadTradeWorkbench();
  } catch (err) {
    showToast(err.message || 'No se pudo actualizar el estado.');
  }
}

// ============================================================================
// 8. MÓDULO 4 — MI COLECCIÓN (KPIS + GRÁFICO + INVENTARIO + PEDIDOS)
// ============================================================================
async function loadInventory() {
  try {
    const data = await Api.inventory.get();
    inventoryData = {
      items: Array.isArray(data?.items) ? data.items : [],
      kpis: data?.kpis || {
        totalValue: 0, totalCards: 0, uniqueCards: 0, topCardName: '—', topCardValue: 0, wishlistCount: 0
      },
      history: Array.isArray(data?.history) ? data.history : []
    };
  } catch (e) {
    console.error('Error cargando inventario:', e);
  }
  renderInventoryModule();
}

function renderInventoryModule() {
  updatePortfolioKpis();
  renderInventoryTable();
  if (activeModule === 'coleccion') renderPortfolioChart();
}

function updatePortfolioKpis() {
  const k = inventoryData.kpis || {};
  document.getElementById('sidebar-portfolio-val').textContent = formatEur(k.totalValue);
  document.getElementById('kpi-total-val').textContent = formatEur(k.totalValue);
  document.getElementById('kpi-total-cards').textContent = String(k.totalCards ?? 0);
  document.getElementById('kpi-unique-cards').textContent = `${k.uniqueCards ?? 0} únicas`;
  document.getElementById('kpi-top-card').textContent = k.topCardName || '—';
  document.getElementById('kpi-top-val').textContent = formatEur(k.topCardValue);
  document.getElementById('kpi-wish-count').textContent = String(k.wishlistCount ?? 0);
}

function sortInventoryBy(key) {
  if (invSort.key === key) {
    invSort.dir = invSort.dir === 'asc' ? 'desc' : 'asc';
  } else {
    invSort = { key, dir: (key === 'unitPrice' || key === 'total' || key === 'quantity') ? 'desc' : 'asc' };
  }
  renderInventoryTable();
}

async function addCardToInventory() {
  const cardId = Number(document.getElementById('inv-add-card-select').value);
  const qtyInput = document.getElementById('inv-add-qty');
  const qty = Math.max(1, parseInt(qtyInput.value, 10) || 1);
  const cond = document.getElementById('inv-add-cond').value || 'NM';
  if (!cardId) return;

  try {
    inventoryData = await Api.inventory.add(cardId, qty, cond);
    qtyInput.value = 1;
    renderInventoryModule();
    if (decks.length) await loadDecks();
    showToast(`Añadidas ${qty}x cartas (${cond}) a Mi Colección.`);
  } catch (err) {
    showToast(err.message || 'No se pudo añadir a la colección.');
  }
}

async function stepInventoryQty(itemId, nextQty) {
  try {
    if (nextQty <= 0) {
      inventoryData = await Api.inventory.remove(itemId);
      showToast('Carta eliminada de Mi Colección.');
    } else {
      inventoryData = await Api.inventory.updateQty(itemId, Math.min(999, nextQty));
    }
    renderInventoryModule();
    if (decks.length) await loadDecks();
  } catch (err) {
    showToast(err.message || 'No se pudo actualizar la cantidad.');
  }
}

function setInventoryQty(itemId, rawVal) {
  const val = parseInt(rawVal, 10);
  stepInventoryQty(itemId, isNaN(val) ? 0 : val);
}

function renderInventoryTable() {
  document.querySelectorAll('[data-isort]').forEach(el => {
    const k = el.getAttribute('data-isort');
    el.textContent = invSort.key === k ? (invSort.dir === 'asc' ? '↑' : '↓') : '';
  });

  const rFilter = document.getElementById('inv-rarity-filter')?.value || 'ALL';
  const tFilter = (document.getElementById('inv-text-filter')?.value || '').trim().toLowerCase();

  const rows = (inventoryData.items || []).filter(i => {
    if (rFilter !== 'ALL' && i.rarity !== rFilter) return false;
    if (tFilter && !(i.name || '').toLowerCase().includes(tFilter) && !(i.setCode || '').toLowerCase().includes(tFilter)) {
      return false;
    }
    return true;
  }).sort((a, b) => {
    const dir = invSort.dir === 'asc' ? 1 : -1;
    const va = invSort.key === 'total' ? Number(a.quantity) * Number(a.unitPrice) : a[invSort.key];
    const vb = invSort.key === 'total' ? Number(b.quantity) * Number(b.unitPrice) : b[invSort.key];
    if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
    return String(va ?? '').localeCompare(String(vb ?? '')) * dir;
  });

  const tbody = document.getElementById('inventory-table-body');
  if (!tbody) return;

  tbody.innerHTML = rows.length ? rows.map(i => `
    <tr class="hover:bg-[var(--surface-2)]/50">
      <td class="py-2 px-3.5">
        <div class="inline-flex items-center gap-1">
          <button onclick="stepInventoryQty(${Number(i.id)}, ${Number(i.quantity) - 1})" class="w-5 h-5 rounded-[3px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-xs leading-none cursor-pointer">−</button>
          <input type="number" min="0" max="999" value="${Number(i.quantity)}" onchange="setInventoryQty(${Number(i.id)}, this.value)" class="w-11 h-6 px-1 rounded-[3px] bg-surf border border-ui focus:border-[var(--accent)] focus:outline-none mono-num text-xs font-bold text-main text-center" />
          <button onclick="stepInventoryQty(${Number(i.id)}, ${Number(i.quantity) + 1})" class="w-5 h-5 rounded-[3px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-xs leading-none cursor-pointer">+</button>
        </div>
      </td>
      <td class="py-2 px-3">
        <div class="flex items-center gap-2.5">
          <div class="mtg-thumb-frame cursor-pointer" onclick="openCardDetailModal(${Number(i.cardId)})">${buildCardImageHtml(i, 'small')}</div>
          <button onclick="openCardDetailModal(${Number(i.cardId)})" class="text-xs font-semibold text-main hover:text-[var(--accent)] text-left cursor-pointer">${escapeHtml(i.name)}</button>
        </div>
      </td>
      <td class="py-2 px-3 mono-num text-xs text-mut">[${escapeHtml(i.setCode)}]</td>
      <td class="py-2 px-3 mono-num text-xs text-mut">${escapeHtml(i.rarity || '—')}</td>
      <td class="py-2 px-3 mono-num text-xs text-main">${escapeHtml(i.conditionGrade || 'NM')}</td>
      <td class="py-2 px-3 mono-num text-xs text-right text-mut">${formatEur(i.unitPrice)}</td>
      <td class="py-2 px-3.5 mono-num text-xs text-right font-bold text-main">${formatEur(Number(i.quantity) * Number(i.unitPrice))}</td>
      <td class="py-2 px-3 text-right">
        <button onclick="stepInventoryQty(${Number(i.id)}, 0)" class="mono-num text-[11px] text-mut hover:text-[var(--neg)] cursor-pointer">Quitar</button>
      </td>
    </tr>
  `).join('') : `<tr><td colspan="8" class="py-6 text-center text-xs text-mut">No hay cartas en tu colección con ese filtro.</td></tr>`;
}

// --- Gráfico SVG 1:1 controlado por ResizeObserver ---
function renderPortfolioChart() {
  const wrap = document.getElementById('portfolio-chart-wrap');
  const svg = document.getElementById('portfolio-svg');
  if (!wrap || !svg) return;

  const W = Math.max(300, Math.round(wrap.clientWidth || 640));
  const H = 170;
  const padL = 16, padR = 16, padT = 18, padB = 26;

  let pts = (inventoryData.history || []).map(h => ({
    date: h.label,
    val: Number(h.totalValue || 0)
  }));

  if (pts.length < 2) {
    const cur = Math.max(10, Number(inventoryData.kpis?.totalValue || 0));
    pts = [
      { date: 'Hace 30d', val: +(cur * 0.92).toFixed(2) },
      { date: 'Hace 15d', val: +(cur * 0.96).toFixed(2) },
      { date: 'Hoy', val: +cur.toFixed(2) }
    ];
  }

  const minV = Math.min(...pts.map(p => p.val)) * 0.96;
  const maxV = Math.max(...pts.map(p => p.val)) * 1.03;
  const coords = pts.map((p, i) => {
    const x = padL + (i / Math.max(1, pts.length - 1)) * (W - padL - padR);
    const y = padT + (1 - (p.val - minV) / Math.max(1, maxV - minV)) * (H - padT - padB);
    return { ...p, x, y };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${H - padB} L ${coords[0].x.toFixed(1)} ${H - padB} Z`;

  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = `
    <line x1="${padL}" y1="${padT}" x2="${W - padR}" y2="${padT}" stroke="var(--border)" stroke-width="1" />
    <line x1="${padL}" y1="${(padT + H - padB) / 2}" x2="${W - padR}" y2="${(padT + H - padB) / 2}" stroke="var(--border)" stroke-width="1" stroke-dasharray="3 3" />
    <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="var(--border)" stroke-width="1" />
    <path d="${areaPath}" fill="var(--accent)" fill-opacity="0.10" />
    <path d="${linePath}" fill="none" stroke="var(--accent)" stroke-width="2" />
    ${coords.map((c, i) => `
      <text x="${c.x.toFixed(1)}" y="${H - 8}" text-anchor="${i === 0 ? 'start' : (i === coords.length - 1 ? 'end' : 'middle')}" fill="var(--muted)" font-size="10" font-family="IBM Plex Mono, monospace">${escapeHtml(c.date)}</text>
      <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4.5" fill="var(--accent)" stroke="var(--surface)" stroke-width="1.5" style="cursor:pointer"
        onmouseenter="showChartTooltip(${c.x.toFixed(1)}, ${c.y.toFixed(1)}, '${escapeHtml(c.date)}', ${c.val})"
        onclick="showChartTooltip(${c.x.toFixed(1)}, ${c.y.toFixed(1)}, '${escapeHtml(c.date)}', ${c.val})"
        onmouseleave="hideChartTooltip()" />
    `).join('')}
  `;
}

function showChartTooltip(x, y, date, val) {
  const tip = document.getElementById('chart-tooltip');
  const wrap = document.getElementById('portfolio-chart-wrap');
  tip.textContent = `${date} · ${formatEur(val)}`;
  tip.classList.remove('hidden');
  const left = Math.min(Math.max(8, x - 48), (wrap.clientWidth || 320) - 130);
  tip.style.left = `${left}px`;
  tip.style.top = `${Math.max(4, y - 34)}px`;
}

function hideChartTooltip() {
  const tip = document.getElementById('chart-tooltip');
  if (tip) tip.classList.add('hidden');
}

// --- Historial de Pedidos ---
async function loadOrders() {
  try {
    const list = await Api.orders.list();
    ordersList = Array.isArray(list) ? list : [];
  } catch (e) {
    ordersList = [];
  }
  renderOrdersHistory();
}

function toggleOrdersHistory() {
  ordersHistoryOpen = !ordersHistoryOpen;
  const panel = document.getElementById('orders-history-panel');
  const label = document.getElementById('orders-toggle-label');
  panel.classList.toggle('hidden', !ordersHistoryOpen);
  label.textContent = ordersHistoryOpen ? 'Ocultar ▴' : 'Mostrar ▾';
}

function renderOrdersHistory() {
  const badge = document.getElementById('orders-count-badge');
  const panel = document.getElementById('orders-history-panel');
  if (!badge || !panel) return;

  badge.textContent = `${ordersList.length} ${ordersList.length === 1 ? 'pedido' : 'pedidos'}`;
  if (!ordersList.length) {
    panel.innerHTML = `<div class="p-6 text-center text-xs text-mut">Todavía no has completado ningún pedido.</div>`;
    return;
  }

  panel.innerHTML = ordersList.map(o => `
    <div class="p-3.5 space-y-2 bg-surf">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="mono-num text-xs font-bold text-main">Pedido #${escapeHtml(o.id)}</span>
          <span class="status-badge status-completado">${escapeHtml(o.status || 'COMPLETADO')}</span>
          <span class="mono-num text-[10px] text-mut">${formatDateShort(o.createdAt)} · ${o.packageCount ?? 1} paq.</span>
        </div>
        <div class="mono-num text-xs font-bold text-acc">
          ${formatEur(o.total)} <span class="text-[10px] font-normal text-mut">(envío ${formatEur(o.shippingCost)})</span>
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        ${(o.items || []).map(it => `
          <div class="px-2.5 py-1.5 rounded-[4px] bg-main border border-ui flex items-center justify-between gap-2 text-xs">
            <span class="truncate"><strong class="mono-num text-acc">${it.quantity}x</strong> ${escapeHtml(it.cardName)} <span class="mono-num text-[10px] text-mut">[${escapeHtml(it.setCode)}] · ${escapeHtml(it.seller)}</span></span>
            <span class="mono-num text-[11px] font-semibold text-main shrink-0">${formatEur(it.unitPrice)}</span>
          </div>
        `).join('')}
      </div>
    </div>
  `).join('');
}

// ============================================================================
// 9. CESTA DE COMPRA AGRUPADA POR VENDEDOR → TRASPASO A MI COLECCIÓN
// ============================================================================
function openCartDrawer(show) {
  const d = document.getElementById('cart-drawer');
  d.classList.toggle('hidden', !show);
  d.classList.toggle('flex', show);
}

async function loadCart() {
  try {
    const data = await Api.cart.get();
    if (data) cartData = data;
  } catch (e) {
    console.error('Error cargando cesta:', e);
  }
  renderCart();
}

async function addToCart(cardId, opts = {}) {
  const card = findCardById(cardId);
  const payload = {
    cardId: Number(cardId),
    seller: opts.seller || card?.seller || 'MadridSingles',
    conditionGrade: opts.conditionGrade || card?.conditionGrade || 'NM',
    unitPrice: typeof opts.unitPrice === 'number' ? opts.unitPrice : Number(card?.priceEur || 0),
    quantity: opts.quantity || 1
  };

  try {
    cartData = await Api.cart.addItem(payload);
    renderCart();
    showToast(`Añadida: ${card?.name || 'Carta'} (${formatEur(payload.unitPrice)} · ${payload.seller})`);
  } catch (err) {
    showToast(err.message || 'No se pudo añadir a la cesta.');
  }
}

async function updateCartQty(itemId, delta) {
  try {
    cartData = await Api.cart.updateItem(itemId, delta);
    renderCart();
  } catch (err) {
    showToast(err.message || 'No se pudo actualizar la cesta.');
  }
}

async function optimizeCartSellers() {
  if (!cartData.items || !cartData.items.length) return;
  try {
    cartData = await Api.cart.optimize();
    renderCart();
    showToast('Cesta optimizada: todo agrupado en 1 envío con MadridSingles.');
  } catch (err) {
    showToast(err.message || 'No se pudo optimizar la cesta.');
  }
}

function renderCart() {
  const items = cartData.items || [];
  const totalUnits = cartData.totalUnits ?? items.reduce((a, b) => a + Number(b.quantity || 0), 0);
  document.getElementById('header-cart-count').textContent = String(totalUnits);

  const grouped = {};
  items.forEach(item => {
    const seller = item.seller || 'MadridSingles';
    if (!grouped[seller]) grouped[seller] = [];
    grouped[seller].push(item);
  });

  const sellerNames = Object.keys(grouped);
  const sellerCount = cartData.sellerCount ?? sellerNames.length;
  document.getElementById('cart-sellers-summary').textContent =
    `${sellerCount} ${sellerCount === 1 ? 'vendedor' : 'vendedores'} · ${totalUnits} cartas`;

  const container = document.getElementById('cart-items-container');
  if (!items.length) {
    container.innerHTML = `<div class="py-12 text-center text-xs text-mut">Tu cesta está vacía.</div>`;
  } else {
    container.innerHTML = sellerNames.map(seller => `
      <div class="border border-ui rounded-[5px] overflow-hidden bg-main">
        <div class="px-2.5 py-1.5 bg-alt border-b border-ui flex items-center justify-between mono-num text-[10px]">
          <span class="font-bold text-main">${escapeHtml(seller)}</span>
          <span class="text-mut">Envío €2,50</span>
        </div>
        <div class="divide-y divide-[var(--border)]">
          ${grouped[seller].map(item => `
            <div class="p-2.5 flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="text-xs font-semibold text-main truncate">${escapeHtml(item.name)}</div>
                <div class="mono-num text-[10px] text-mut">[${escapeHtml(item.setCode)}] · ${escapeHtml(item.conditionGrade || 'NM')} · ${formatEur(item.unitPrice)}</div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <button onclick="updateCartQty(${Number(item.id)}, -1)" class="w-5 h-5 rounded-[3px] bg-surf border border-ui mono-num text-xs cursor-pointer">−</button>
                <span class="mono-num text-xs font-bold text-main w-5 text-center">${Number(item.quantity)}</span>
                <button onclick="updateCartQty(${Number(item.id)}, 1)" class="w-5 h-5 rounded-[3px] bg-surf border border-ui mono-num text-xs cursor-pointer">+</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `).join('');
  }

  document.getElementById('cart-subtotal').textContent = formatEur(cartData.subtotal);
  document.getElementById('cart-pkg-count').textContent = String(cartData.packageCount ?? sellerNames.length);
  document.getElementById('cart-shipping').textContent = formatEur(cartData.shippingCost);
  document.getElementById('cart-total').textContent = formatEur(cartData.total);
}

async function checkoutOrder() {
  if (!cartData.items || !cartData.items.length) {
    showToast('Añade alguna carta antes de tramitar.');
    return;
  }

  try {
    const res = await Api.cart.checkout();
    if (res.cart) {
      cartData = res.cart;
      renderCart();
    }
    await Promise.all([loadInventory(), loadOrders()]);
    if (decks.length) await loadDecks();
    openCartDrawer(false);
    showToast(res.message || `Pedido #${res.orderId} completado: cartas añadidas a Mi Colección.`);
  } catch (err) {
    showToast(err.message || 'Error al tramitar el pedido.');
  }
}

// ============================================================================
// 10. INICIALIZACIÓN Y EVENTOS GLOBALES
// ============================================================================
document.addEventListener('DOMContentLoaded', async () => {
  let savedTheme = 'tiza';
  try {
    const t = localStorage.getItem(THEME_STORAGE_KEY);
    if (t && THEMES[t]) savedTheme = t;
  } catch (e) {}

  setTheme(savedTheme, true);

  // Cargar datos iniciales desde el backend
  await loadAuthSession();
  await Promise.all([
    loadAllCatalogCards(),
    loadInventory(),
    loadCart()
  ]);
  await switchModule('mercado');

  const strip = document.getElementById('carousel-strip');
  let scrollRaf = null;
  if (strip) {
    strip.addEventListener('scroll', () => {
      if (scrollRaf) cancelAnimationFrame(scrollRaf);
      scrollRaf = requestAnimationFrame(updateCarouselCounter);
    });
  }

  const chartWrap = document.getElementById('portfolio-chart-wrap');
  if (typeof ResizeObserver !== 'undefined' && chartWrap) {
    new ResizeObserver(() => {
      if (activeModule === 'coleccion') renderPortfolioChart();
    }).observe(chartWrap);
  }

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#portfolio-chart-wrap')) hideChartTooltip();
  });

  document.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    const inField = tag === 'input' || tag === 'textarea' || tag === 'select';

    if (e.key === 'Escape') {
      const authModal = document.getElementById('auth-modal');
      const deckModal = document.getElementById('new-deck-modal');
      const detailModal = document.getElementById('card-detail-modal');
      const scryfallModal = document.getElementById('scryfall-modal');
      const drawer = document.getElementById('cart-drawer');
      if (!authModal.classList.contains('hidden')) closeAuthModal();
      else if (!deckModal.classList.contains('hidden')) closeNewDeckModal();
      else if (!detailModal.classList.contains('hidden')) closeCardDetailModal();
      else if (!scryfallModal.classList.contains('hidden')) closeScryfallModal();
      else if (!drawer.classList.contains('hidden')) openCartDrawer(false);
      else if (searchQuery) clearSearchInput();
      return;
    }

    if (inField) return;
    if (e.key === '/') {
      e.preventDefault();
      switchModule('mercado');
      document.getElementById('market-search-input').focus();
    } else if (e.key === '1') switchModule('mercado');
    else if (e.key === '2') switchModule('mazos');
    else if (e.key === '3') switchModule('intercambios');
    else if (e.key === '4') switchModule('coleccion');
  });
});
