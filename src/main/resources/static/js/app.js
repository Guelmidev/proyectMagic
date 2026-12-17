// ============================================================================
// CANJE · MTG — Lógica de UI conectada a Spring Boot REST API (js/app.js)
// 2 temas (Tiza y Jade / Carbón y Salvia) · Visualización 100% carta 63:88
// ============================================================================

const THEME_STORAGE_KEY = 'canje_mtg_theme';
const PREFS_STORAGE_KEY = 'canje_mtg_prefs_v1';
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

const SYNTAX_CHIPS = ['c:w', 'c:u', 'c:b', 'c:r', 'c:g', 't:creature', 'cmc<=2', 'f:commander', 'e:mh3', 'is:foil'];

const MODULE_LABELS = {
  mercado: 'Explorador',
  mazos: 'Mazos',
  intercambios: 'Intercambios',
  coleccion: 'Mi Colección',
  amigos: 'Amigos',
  noticias: 'Noticias',
  notificaciones: 'Notificaciones',
  admin: 'Admin'
};

const PROTECTED_MODULES = new Set(['mazos', 'intercambios', 'coleccion', 'amigos', 'notificaciones']);

// --- Estado global ---
let activeModule = 'mercado';
let activeTheme = 'tiza';
let carouselTab = 'random';
let searchQuery = '';
let searchDebounceTimer = null;
let marketSort = { key: 'price', dir: 'desc' };
let marketUserSorted = false;
let marketViewMode = 'table';
let marketFeedMode = 'popular';
let marketFeedOffset = 0;
let marketFeedHasMore = true;
let marketFeedLoadingMore = false;
const MARKET_FEED_PAGE_SIZE = 24;
const MARKET_FEED_HINTS = {
  for_you: 'Basado en tus mazos, deseados e interés de la comunidad',
  popular: 'Cartas más jugadas por la comunidad (EDHREC)',
  random: 'Muestra aleatoria de cartas jugables en H2',
  movers: 'Mayores subidas de precio en los últimos 7 días',
  bargains: 'Cartas populares y jugables por €5,00 o menos'
};
let recentSearches = [];
let lastSyncedHash = '';
let invSort = { key: 'total', dir: 'desc' };
let invAnalyticsFilter = { color: null, rarity: null, set: null };
let toastTimer = null;
let activeInspectedCardId = null;
let activeDeckPreviewCard = null;
let lastHoverKey = '';
let cardPageOriginModule = 'mercado';
let cardPageOriginScrollY = 0;
let activeCardPageId = null;
let lastCardPageKey = null;
let cardPageSeq = 0;
let inventoryLoadError = false;
let cartInitialLoaded = false;
let lastCartCount = 0;
let confirmModalResolver = null;
let marketSearchAbort = null;
const liveSearchAborts = { deck: null, inv: null };
const liveSearchActiveIndex = { deck: -1, inv: -1 };
let cmdPaletteAbort = null;
let cmdPaletteDebounceTimer = null;
let cmdPaletteSeq = 0;
let cmdPaletteItems = [];
let cmdPaletteActiveIndex = -1;
let tradeOnlyMissing = false;

let currentUser = {
  loggedIn: false,
  handle: '@invitado',
  email: '',
  reputation: '—',
  shipmentsCount: 0,
  role: 'GUEST'
};
let pendingPostLoginModule = null;
let marketBootLoaded = false;
let newsArticles = [];
let adminOverview = null;
const knownCardsByKey = new Map();

let allCatalogCards = [];
let tickerCards = [];
let marketRandomSample = [];
let marketCards = [];
let carouselCards = [];
const transientCardsByKey = new Map();
let marketSearchSeq = 0;

let deckSearchDebounceTimer = null;
let deckSearchSeq = 0;
let invSearchDebounceTimer = null;
let invSearchSeq = 0;
let invSelectedCardKey = '';

let syncPollTimer = null;
let lastSyncStatus = null;

let decks = [];
let activeDeckId = null;
let deckViewMode = 'spoiler';
let deckGroupBy = 'category';
let deckHubOpen = true;
let editDeckModalId = null;
let currentHandPool = [];
let currentHandShown = [];
let mulliganCount = 0;
let mulliganSelectingBottom = false;
let mulliganBottomTarget = 0;
let selectedBottomIndices = new Set();

let collectionTab = 'inventory';
let inventoryViewMode = 'grid';
let wishlistCards = [];

let inventoryData = {
  items: [],
  kpis: {
    totalValue: 0,
    totalCost: 0,
    totalProfitLoss: 0,
    totalProfitLossPct: 0,
    totalCards: 0,
    uniqueCards: 0,
    topCardName: '—',
    topCardValue: 0,
    wishlistCount: 0
  },
  history: [],
  analytics: {
    byColor: [],
    byRarity: [],
    bySet: []
  }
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
  partnerHandle: '',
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

function formatSignedEur(val) {
  const n = Number(val || 0);
  const sign = n >= 0 ? '+' : '-';
  return `${sign}${formatEur(Math.abs(n))}`;
}

function formatSignedPct(val) {
  const n = Number(val || 0);
  const sign = n >= 0 ? '+' : '-';
  return `${sign}${Math.abs(n).toFixed(1)}%`;
}

function formatCountEs(val) {
  return Number(val || 0).toLocaleString('es-ES');
}

function getCardKey(card) {
  if (!card) return '';
  if (card.id !== null && card.id !== undefined && String(card.id).trim() !== '') {
    return String(card.id);
  }
  if (card.scryfallId) {
    return `tmp:${card.scryfallId}`;
  }
  return `tmp:${String(card.name || '').toLowerCase()}|${String(card.setCode || '').toLowerCase()}|${card.foil ? '1' : '0'}`;
}

function registerTransientCard(card) {
  if (!card) return '';
  const key = getCardKey(card);
  if (card.id === null || card.id === undefined) {
    transientCardsByKey.set(key, card);
  } else {
    if (knownCardsByKey.size > 500) {
      const oldest = knownCardsByKey.keys().next().value;
      if (oldest !== undefined) knownCardsByKey.delete(oldest);
    }
    knownCardsByKey.set(String(card.id), card);
  }
  return key;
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

function showToast(msg, type = 'info') {
  const box = document.getElementById('toast-box');
  if (!box) return;
  const msgEl = document.getElementById('toast-msg');
  if (msgEl) msgEl.textContent = msg;
  else box.textContent = msg;

  const validType = (type === 'success' || type === 'error') ? type : 'info';
  box.classList.remove('toast-info', 'toast-success', 'toast-error', 'hidden');
  box.classList.add(`toast-${validType}`);

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => hideToast(), 3200);
}

function hideToast() {
  const box = document.getElementById('toast-box');
  if (box) box.classList.add('hidden');
  clearTimeout(toastTimer);
}

// --- Gestión accesible de foco y overlays (modales + drawer) ---
const OVERLAY_IDS_PRIORITY = [
  'confirm-modal',
  'cmd-palette-modal',
  'deck-print-modal',
  'edit-deck-modal',
  'auth-modal',
  'new-deck-modal',
  'import-deck-modal',
  'import-csv-modal',
  'card-detail-modal',
  'scryfall-modal',
  'cart-drawer'
];

function isOverlayOpen(el) {
  if (!el) return false;
  if (el.id === 'cart-drawer') return el.classList.contains('is-open');
  return !el.classList.contains('hidden');
}

function getActiveOverlayElement() {
  for (const id of OVERLAY_IDS_PRIORITY) {
    const el = document.getElementById(id);
    if (isOverlayOpen(el)) return el;
  }
  return null;
}

function isAnyOverlayOpen() {
  return Boolean(getActiveOverlayElement());
}

function getFocusableElements(container) {
  if (!container) return [];
  const selector = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  return Array.from(container.querySelectorAll(selector)).filter(el => {
    return el.offsetParent !== null && getComputedStyle(el).visibility !== 'hidden';
  });
}

function openOverlayFocus(el, wasOpen, preferredEl = null) {
  if (!el) return;
  if (!wasOpen) {
    const active = document.activeElement;
    if (active && active !== document.body && !el.contains(active)) {
      el._prevFocus = active;
    }
  }
  requestAnimationFrame(() => {
    if (!isOverlayOpen(el)) return;
    if (preferredEl && typeof preferredEl.focus === 'function' && preferredEl.offsetParent !== null) {
      preferredEl.focus();
      return;
    }
    const focusables = getFocusableElements(el);
    if (focusables.length) {
      focusables[0].focus();
    } else {
      el.setAttribute('tabindex', '-1');
      el.focus();
    }
  });
}

function closeOverlayFocus(el) {
  if (!el) return;
  const prev = el._prevFocus;
  el._prevFocus = null;
  if (prev && typeof prev.focus === 'function' && document.contains(prev)) {
    requestAnimationFrame(() => {
      try { prev.focus(); } catch (e) {}
    });
  }
}

// --- Modal de confirmación accesible (reemplaza window.confirm) ---
function openConfirmModal({ title = 'Confirmar acción', message = '', confirmLabel = 'Confirmar', danger = false } = {}) {
  const modal = document.getElementById('confirm-modal');
  if (!modal) return Promise.resolve(false);

  if (confirmModalResolver) {
    const prev = confirmModalResolver;
    confirmModalResolver = null;
    prev(false);
  }

  const wasOpen = isOverlayOpen(modal);
  const titleEl = document.getElementById('confirm-modal-title');
  const msgEl = document.getElementById('confirm-modal-message');
  const okBtn = document.getElementById('confirm-modal-ok-btn');
  const cancelBtn = document.getElementById('confirm-modal-cancel-btn');

  if (titleEl) titleEl.textContent = title;
  if (msgEl) msgEl.textContent = message;
  if (okBtn) {
    okBtn.textContent = confirmLabel;
    if (danger) {
      okBtn.style.backgroundColor = 'var(--neg)';
      okBtn.style.borderColor = 'var(--neg)';
      okBtn.style.color = 'var(--neg-ink)';
    } else {
      okBtn.style.backgroundColor = '';
      okBtn.style.borderColor = '';
      okBtn.style.color = '';
    }
  }

  modal.classList.remove('hidden');
  modal.classList.add('flex');
  openOverlayFocus(modal, wasOpen, cancelBtn || okBtn);

  return new Promise(resolve => {
    confirmModalResolver = resolve;
  });
}

function resolveConfirmModal(result) {
  const modal = document.getElementById('confirm-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    closeOverlayFocus(modal);
  }
  if (confirmModalResolver) {
    const fn = confirmModalResolver;
    confirmModalResolver = null;
    fn(Boolean(result));
  }
}

// --- Helpers de Skeleton y Error recuperable (UI-03) ---
function renderErrorState(message, retryAction) {
  return `
    <div class="py-8 px-4 text-center space-y-2.5">
      <div class="mono-num text-xs font-semibold" style="color:var(--neg);">${escapeHtml(message)}</div>
      ${retryAction ? `<button type="button" data-action="${escapeHtml(retryAction)}" class="px-3 py-1.5 rounded-[4px] bg-surf border border-ui hover:border-[var(--accent)] mono-num text-[11px] font-semibold text-main cursor-pointer">↻ Reintentar</button>` : ''}
    </div>
  `;
}

function renderCarouselSkeleton(count = 6) {
  return Array.from({ length: count }).map(() => `
    <div class="carousel-item bg-main border border-ui rounded-[6px] overflow-hidden flex flex-col">
      <div class="px-2.5 py-2 bg-surf border-b border-ui flex items-center justify-between gap-2">
        <div class="skeleton skeleton-shimmer h-3 w-20"></div>
        <div class="skeleton skeleton-shimmer h-3 w-12"></div>
      </div>
      <div class="p-2 bg-main">
        <div class="mtg-card-frame skeleton skeleton-shimmer"></div>
      </div>
      <div class="p-2.5 bg-surf border-t border-ui space-y-2">
        <div class="skeleton skeleton-shimmer h-3.5 w-3/4"></div>
        <div class="skeleton skeleton-shimmer h-2.5 w-1/2"></div>
        <div class="flex items-center justify-between pt-1.5 border-t border-ui">
          <div class="skeleton skeleton-shimmer h-4 w-14"></div>
          <div class="skeleton skeleton-shimmer h-6 w-16"></div>
        </div>
      </div>
    </div>
  `).join('');
}

function renderMarketTableSkeleton(rows = 8) {
  return Array.from({ length: rows }).map(() => `
    <tr>
      <td class="py-2 px-3.5">
        <div class="flex items-center gap-2.5">
          <div class="mtg-thumb-frame skeleton skeleton-shimmer"></div>
          <div class="space-y-1.5 flex-1">
            <div class="skeleton skeleton-shimmer h-3 w-36"></div>
            <div class="skeleton skeleton-shimmer h-2.5 w-24"></div>
          </div>
        </div>
      </td>
      <td class="py-2 px-3"><div class="skeleton skeleton-shimmer h-3 w-10"></div></td>
      <td class="py-2 px-3"><div class="skeleton skeleton-shimmer h-4 w-12"></div></td>
      <td class="py-2 px-3"><div class="skeleton skeleton-shimmer h-3 w-8"></div></td>
      <td class="py-2 px-3"><div class="skeleton skeleton-shimmer h-3 w-12 ml-auto"></div></td>
      <td class="py-2 px-3"><div class="skeleton skeleton-shimmer h-3.5 w-14 ml-auto"></div></td>
      <td class="py-2 px-3.5"><div class="skeleton skeleton-shimmer h-6 w-16 ml-auto"></div></td>
    </tr>
  `).join('');
}

function renderMarketGridSkeleton(count = 8) {
  return Array.from({ length: count }).map(() => `
    <div class="bg-surf border border-ui rounded-[6px] overflow-hidden flex flex-col">
      <div class="px-2 py-1.5 bg-surf border-b border-ui flex items-center justify-between">
        <div class="skeleton skeleton-shimmer h-3 w-14"></div>
        <div class="skeleton skeleton-shimmer h-3 w-10"></div>
      </div>
      <div class="p-2 bg-main">
        <div class="mtg-card-frame skeleton skeleton-shimmer"></div>
      </div>
      <div class="p-2 bg-surf border-t border-ui space-y-2">
        <div class="skeleton skeleton-shimmer h-3 w-3/4"></div>
        <div class="flex items-center justify-between pt-1 border-t border-ui">
          <div class="skeleton skeleton-shimmer h-3.5 w-12"></div>
          <div class="skeleton skeleton-shimmer h-6 w-14"></div>
        </div>
      </div>
    </div>
  `).join('');
}

function renderCardPageSkeleton() {
  return `
    <div class="card-page-grid">
      <div class="space-y-3">
        <div class="mtg-card-frame skeleton skeleton-shimmer"></div>
        <div class="flex gap-1.5">
          <div class="skeleton skeleton-shimmer h-5 w-14"></div>
          <div class="skeleton skeleton-shimmer h-5 w-16"></div>
          <div class="skeleton skeleton-shimmer h-5 w-10"></div>
        </div>
      </div>
      <div class="space-y-4">
        <div class="space-y-2 pb-4 border-b border-ui">
          <div class="skeleton skeleton-shimmer h-6 w-2/3"></div>
          <div class="skeleton skeleton-shimmer h-3.5 w-1/3"></div>
          <div class="skeleton skeleton-shimmer h-7 w-40 mt-2"></div>
        </div>
        <div class="skeleton skeleton-shimmer h-24 w-full"></div>
        <div class="flex flex-wrap gap-2">
          <div class="skeleton skeleton-shimmer h-9 w-32"></div>
          <div class="skeleton skeleton-shimmer h-9 w-32"></div>
          <div class="skeleton skeleton-shimmer h-9 w-36"></div>
        </div>
        <div class="skeleton skeleton-shimmer h-32 w-full"></div>
      </div>
    </div>
  `;
}

function renderScryfallSkeleton(count = 8) {
  return `
    <div class="scryfall-results-grid">
      ${Array.from({ length: count }).map(() => `
        <div class="bg-main border border-ui rounded-[6px] overflow-hidden flex flex-col">
          <div class="px-2 py-1.5 bg-surf border-b border-ui flex items-center justify-between">
            <div class="skeleton skeleton-shimmer h-3 w-10"></div>
            <div class="skeleton skeleton-shimmer h-3 w-12"></div>
          </div>
          <div class="p-2 bg-main">
            <div class="mtg-card-frame skeleton skeleton-shimmer"></div>
          </div>
          <div class="p-2 bg-surf border-t border-ui space-y-2">
            <div class="skeleton skeleton-shimmer h-3 w-3/4"></div>
            <div class="skeleton skeleton-shimmer h-6 w-full"></div>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

function scryfallFallbackUrl(cardName, version = 'normal', setCode = '') {
  const safeVersion = version === 'small' ? 'small' : 'normal';
  const q = `exact=${encodeURIComponent(cardName || '')}&format=image&version=${safeVersion}` +
    (setCode ? `&set=${encodeURIComponent(String(setCode).toLowerCase())}` : '');
  return `https://api.scryfall.com/cards/named?${q}`;
}

function buildCardImageHtml(card, mode = 'normal', options = {}) {
  const name = card?.name || 'Carta MTG';
  const setCode = card?.setCode || '';
  const primary = mode === 'small'
    ? (card?.imageSmallUrl || card?.imageNormalUrl || scryfallFallbackUrl(name, 'small', setCode))
    : (card?.imageNormalUrl || card?.imageSmallUrl || scryfallFallbackUrl(name, 'normal', setCode));
  const fallback = scryfallFallbackUrl(name, mode === 'small' ? 'small' : 'normal', '');
  const loadingAttr = options.eager ? 'eager' : 'lazy';
  const priorityAttr = options.priority ? ` fetchpriority="${escapeHtml(options.priority)}"` : '';

  if (options.progressive && mode !== 'small' && card?.imageSmallUrl && card.imageSmallUrl !== primary) {
    return `<img class="mtg-img-lqip" src="${escapeHtml(card.imageSmallUrl)}" alt="" aria-hidden="true" loading="eager" decoding="async" /><img class="mtg-img-hi" src="${escapeHtml(primary)}" data-fallback="${escapeHtml(fallback)}" alt="${escapeHtml(name)}" loading="${loadingAttr}" decoding="async"${priorityAttr} />`;
  }

  return `<img src="${escapeHtml(primary)}" data-fallback="${escapeHtml(fallback)}" alt="${escapeHtml(name)}" loading="${loadingAttr}" decoding="async"${priorityAttr} />`;
}

const MANA_BG_MAP = {
  W: '#F8F4DE',
  U: '#CDE4F5',
  B: '#D1C8D6',
  R: '#F5CFC3',
  G: '#C8E6CE',
  C: '#E2E5E7',
  '2': '#E2E5E7'
};

function renderSingleManaPip(rawToken) {
  const token = String(rawToken || '').trim().toUpperCase();
  if (!token) return '';

  if (token === 'T') return '<span class="mana-pip mana-T" title="Girar">↻</span>';
  if (token === 'Q') return '<span class="mana-pip mana-Q" title="Enderezar">↺</span>';
  if (token === 'S') return '<span class="mana-pip mana-S" title="Maná nevado">❄</span>';
  if (token === 'E') return '<span class="mana-pip mana-E" title="Energía">⚡</span>';
  if (token === 'P') return '<span class="mana-pip mana-C mana-phyrexian" title="Maná pirexiano">Φ</span>';

  if (token.includes('/')) {
    const parts = token.split('/').map(s => s.trim()).filter(Boolean);
    if (parts.length === 2) {
      const [a, b] = parts;
      if (b === 'P' || a === 'P') {
        const col = b === 'P' ? a : b;
        const cls = ['W', 'U', 'B', 'R', 'G'].includes(col) ? `mana-${col}` : 'mana-C';
        return `<span class="mana-pip ${cls} mana-phyrexian" title="Maná pirexiano ${escapeHtml(token)}">Φ</span>`;
      }
      const c1 = MANA_BG_MAP[a] || '#E2E5E7';
      const c2 = MANA_BG_MAP[b] || '#E2E5E7';
      return `<span class="mana-pip mana-hybrid" style="--mana-c1:${c1};--mana-c2:${c2};" title="Híbrido ${escapeHtml(token)}">${escapeHtml(a)}/${escapeHtml(b)}</span>`;
    }
  }

  if (['W', 'U', 'B', 'R', 'G'].includes(token)) {
    return `<span class="mana-pip mana-${token}">${token}</span>`;
  }
  const wideCls = token.length >= 2 ? ' mana-wide' : '';
  return `<span class="mana-pip mana-C${wideCls}">${escapeHtml(token)}</span>`;
}

function formatOracleText(raw) {
  if (!raw || !String(raw).trim()) {
    return escapeHtml('Sin texto de reglas.');
  }
  const escaped = escapeHtml(raw);
  return escaped
    .replace(/\r?\n/g, '<br>')
    .replace(/\{([A-Z0-9/]+)\}/gi, (_, sym) => renderSingleManaPip(sym));
}

function isBasicLand(card) {
  const typeLine = String(card?.typeLine || '').toLowerCase();
  if (typeLine.includes('basic land')) return true;
  const name = String(card?.name || '').trim().toLowerCase();
  return [
    'plains', 'island', 'swamp', 'mountain', 'forest', 'wastes',
    'snow-covered plains', 'snow-covered island', 'snow-covered swamp',
    'snow-covered mountain', 'snow-covered forest'
  ].includes(name);
}

async function withButtonLock(btn, loadingText, fn) {
  if (!btn) return await fn();
  if (btn.disabled) return;
  const prevText = btn.textContent;
  btn.disabled = true;
  if (loadingText) btn.textContent = loadingText;
  try {
    return await fn();
  } finally {
    btn.disabled = false;
    btn.textContent = prevText;
  }
}

function renderManaBadges(manaArr) {
  if (!Array.isArray(manaArr) || !manaArr.length) return '';
  return `<div class="inline-flex items-center gap-0.5">${manaArr.map(m => renderSingleManaPip(m)).join('')}</div>`;
}

// --- Preferencias en localStorage, portapapeles y utilidades de dominio ---
function loadUserPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return;
    const prefs = JSON.parse(raw);
    if (!prefs || typeof prefs !== 'object') return;
    if (prefs.deckViewMode === 'list' || prefs.deckViewMode === 'spoiler' || prefs.deckViewMode === 'tokens') deckViewMode = prefs.deckViewMode;
    if (['category', 'type', 'cmc', 'color', 'price'].includes(prefs.deckGroupBy)) deckGroupBy = prefs.deckGroupBy;
    if (prefs.inventoryViewMode === 'grid' || prefs.inventoryViewMode === 'table') inventoryViewMode = prefs.inventoryViewMode;
    if (prefs.marketViewMode === 'table' || prefs.marketViewMode === 'grid') marketViewMode = prefs.marketViewMode;
    if (['for_you', 'popular', 'random', 'movers', 'bargains'].includes(prefs.marketFeedMode)) {
      marketFeedMode = prefs.marketFeedMode;
    }
    if (prefs.activeDeckId !== undefined && prefs.activeDeckId !== null) activeDeckId = prefs.activeDeckId;
    if (prefs.invSort && typeof prefs.invSort === 'object' && prefs.invSort.key) {
      invSort = {
        key: String(prefs.invSort.key),
        dir: prefs.invSort.dir === 'asc' ? 'asc' : 'desc'
      };
    }
    if (Array.isArray(prefs.recentSearches)) {
      recentSearches = prefs.recentSearches
        .map(s => String(s || '').trim())
        .filter(Boolean)
        .slice(0, 6);
    }
  } catch (e) {}
}

function saveUserPrefs() {
  try {
    const payload = {
      deckViewMode,
      deckGroupBy,
      inventoryViewMode,
      marketViewMode,
      marketFeedMode,
      activeDeckId,
      invSort,
      recentSearches: recentSearches.slice(0, 6)
    };
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(payload));
  } catch (e) {}
}

function recordRecentSearch(query) {
  const q = String(query || '').trim();
  if (q.length < 2) return;
  const lower = q.toLowerCase();
  recentSearches = [q, ...recentSearches.filter(item => item.toLowerCase() !== lower)].slice(0, 6);
  saveUserPrefs();
}

function clearRecentSearches() {
  recentSearches = [];
  saveUserPrefs();
  renderRecentSearchChips(false);
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
}

function getOwnedQtyForCard(card) {
  if (!card) return 0;
  const items = inventoryData.items || [];
  if (!items.length) return 0;
  const idStr = card.id != null ? String(card.id) : (card.cardId != null ? String(card.cardId) : '');
  const nameLower = String(card.name || '').trim().toLowerCase();
  let sum = 0;
  items.forEach(it => {
    const sameId = idStr && it.cardId != null && String(it.cardId) === idStr;
    const sameName = !sameId && nameLower && String(it.name || '').trim().toLowerCase() === nameLower;
    if (sameId || sameName) {
      sum += Number(it.quantity || 0);
    }
  });
  return sum;
}

function getCardDeckUsageMap() {
  const byId = new Map();
  const byName = new Map();
  (decks || []).forEach(deck => {
    const deckName = deck.name || `Mazo #${deck.id}`;
    const seenIds = new Set();
    const seenNames = new Set();
    (deck.groups || []).forEach(g => (g.cards || []).forEach(c => {
      if (Number(c.quantity || 0) <= 0) return;
      if (c.cardId != null) {
        const k = String(c.cardId);
        if (!seenIds.has(k)) {
          seenIds.add(k);
          if (!byId.has(k)) byId.set(k, []);
          byId.get(k).push(deckName);
        }
      }
      const n = String(c.name || '').trim().toLowerCase();
      if (n && !seenNames.has(n)) {
        seenNames.add(n);
        if (!byName.has(n)) byName.set(n, []);
        byName.get(n).push(deckName);
      }
    }));
  });
  return {
    getDecksForCard(card) {
      if (!card) return [];
      const idKey = card.cardId != null ? String(card.cardId) : (card.id != null ? String(card.id) : '');
      if (idKey && byId.has(idKey)) return byId.get(idKey);
      const nameKey = String(card.name || '').trim().toLowerCase();
      if (nameKey && byName.has(nameKey)) return byName.get(nameKey);
      return [];
    }
  };
}

// --- Probabilidad hipergeométrica exacta en espacio logarítmico ---
function logFactorial(n) {
  let sum = 0;
  for (let i = 2; i <= n; i++) sum += Math.log(i);
  return sum;
}

function logChoose(n, k) {
  if (k < 0 || k > n) return -Infinity;
  if (k === 0 || k === n) return 0;
  return logFactorial(n) - logFactorial(k) - logFactorial(n - k);
}

function hypergeomAtLeast(N, K, n, k) {
  N = Math.floor(Number(N) || 0);
  K = Math.floor(Number(K) || 0);
  n = Math.floor(Number(n) || 0);
  k = Math.floor(Number(k) || 0);
  if (N <= 0) return 0;
  if (k <= 0) return 1;
  if (K < k || n < k) return 0;
  if (n >= N) return K >= k ? 1 : 0;
  const maxX = Math.min(K, n);
  const minX = Math.max(k, n - (N - K));
  if (minX > maxX) return 0;
  const denom = logChoose(N, n);
  let prob = 0;
  for (let x = minX; x <= maxX; x++) {
    const lp = logChoose(K, x) + logChoose(N - K, n - x) - denom;
    prob += Math.exp(lp);
  }
  return Math.max(0, Math.min(1, prob));
}

function formatPctEs(prob) {
  return `${(Number(prob || 0) * 100).toFixed(1).replace('.', ',')}%`;
}

// --- Hash Router ligero con protección anti-bucle ---
function syncHashUrl(hash, replace = false) {
  const normalized = hash.startsWith('#') ? hash : `#${hash}`;
  if (window.location.hash === normalized) {
    lastSyncedHash = normalized;
    return;
  }
  lastSyncedHash = normalized;
  try {
    if (replace && history.replaceState) {
      history.replaceState(null, '', normalized);
    } else {
      window.location.hash = normalized;
    }
  } catch (e) {}
}

async function applyHashRoute(rawHash) {
  const hash = (rawHash || window.location.hash || '#mercado').trim();
  if (!hash || hash === '#') {
    await switchModule('mercado', { skipHash: false });
    return;
  }
  lastSyncedHash = hash;

  const clean = hash.replace(/^#/, '');
  const [pathPart, queryPart] = clean.split('?');
  const segments = (pathPart || 'mercado').split('/').filter(Boolean);
  const root = (segments[0] || 'mercado').toLowerCase();
  const param = segments[1] ? decodeURIComponent(segments[1]) : '';

  if (root === 'carta' && param) {
    await openCardPage(param, { skipHash: true });
    return;
  }
  if (root === 'mazos') {
    if (param) {
      activeDeckId = param;
      deckHubOpen = false;
      saveUserPrefs();
    } else {
      deckHubOpen = true;
    }
    await switchModule('mazos', { skipHash: true });
    return;
  }
  if (root === 'intercambios') {
    await switchModule('intercambios', { skipHash: true });
    return;
  }
  if (root === 'coleccion') {
    collectionTab = param.toLowerCase() === 'deseados' ? 'wishlist' : 'inventory';
    await switchModule('coleccion', { skipHash: true });
    return;
  }
  if (root === 'amigos') {
    await switchModule('amigos', { skipHash: true });
    if (!currentUser.loggedIn) return;
    if (param) {
      await openFriendCollection(param, { skipHash: true });
    } else {
      closeFriendCollection({ skipHash: true });
    }
    return;
  }

  if (root === 'notificaciones') {
    await switchModule('notificaciones', { skipHash: true });
    return;
  }
  if (root === 'noticias') {
    await switchModule('noticias', { skipHash: true });
    return;
  }
  if (root === 'admin') {
    await switchModule('admin', { skipHash: true });
    return;
  }

  if (root === 'reset-password') {
    await switchModule('mercado', { skipHash: true });
    if (!currentUser.loggedIn) {
      openAuthModal('reset');
      const tokInput = document.getElementById('reset-token-input');
      if (tokInput && param) tokInput.value = decodeURIComponent(param);
    }
    return;
  }

  // Por defecto: #mercado o #mercado?q=...
  const sp = new URLSearchParams(queryPart || '');
  const qVal = sp.get('q') || '';
  searchQuery = qVal;
  const input = document.getElementById('market-search-input');
  if (input) input.value = qVal;
  updateMarketSearchClearBtn();
  await switchModule('mercado', { skipHash: true });
}

// ============================================================================
// 1. GESTIÓN DE 2 TEMAS (TIZA Y JADE / CARBÓN Y SALVIA)
// ============================================================================
function getSystemTheme() {
  try {
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'carbon';
    }
  } catch (e) {}
  return 'tiza';
}

function toggleTheme() {
  setTheme(activeTheme === 'carbon' ? 'tiza' : 'carbon', true);
}

function setTheme(themeKey, silent = true, opts = {}) {
  const persist = opts.persist !== false;
  if (!THEMES[themeKey]) themeKey = getSystemTheme();
  activeTheme = themeKey;
  document.documentElement.setAttribute('data-theme', themeKey);

  const sunIcon = document.getElementById('theme-icon-sun');
  const moonIcon = document.getElementById('theme-icon-moon');
  if (sunIcon && moonIcon) {
    sunIcon.classList.toggle('hidden', themeKey !== 'carbon');
    moonIcon.classList.toggle('hidden', themeKey === 'carbon');
  }
  const toggleBtn = document.getElementById('theme-toggle-btn');
  if (toggleBtn) {
    toggleBtn.title = themeKey === 'carbon' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro';
    toggleBtn.setAttribute('aria-label', toggleBtn.title);
  }

  document.querySelectorAll('.theme-btn').forEach(btn => {
    const act = btn.getAttribute('data-theme-btn') === themeKey;
    btn.classList.toggle('is-active', act);
    btn.setAttribute('aria-pressed', act ? 'true' : 'false');
  });

  if (persist) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, themeKey);
    } catch (e) {}
  }

  if (activeModule === 'coleccion') renderPortfolioChart();
}

// ============================================================================
// 2. AUTENTICACIÓN (LOGIN, REGISTRO, PERFIL, ROLES Y LOGOUT)
// ============================================================================
function isAdminUser() {
  return Boolean(currentUser.loggedIn && String(currentUser.role || '').toUpperCase() === 'ADMIN');
}

function requireLoggedIn(reasonMsg = 'Inicia sesión o crea una cuenta para usar esta función.', targetModule = null) {
  if (currentUser.loggedIn) return true;
  pendingPostLoginModule = targetModule;
  showToast(reasonMsg, 'info');
  openAuthModal('login');
  return false;
}

function clearUserScopedState() {
  decks = [];
  activeDeckId = null;
  inventoryData = { items: [], kpis: { totalCards: 0, totalValue: 0, uniqueCards: 0, wishlistCount: 0 }, history: [], analytics: null };
  wishlistCards = [];
  cartData = { items: [], total: 0 };
  cartInitialLoaded = false;
  lastCartCount = 0;
  ordersList = [];
  tradeWorkbench = null;
  selectedMyTradeIds.clear();
  selectedTheirTradeIds.clear();
  tradeSelectionInitialized = false;
  if (typeof resetSocialViewState === 'function') {
    resetSocialViewState();
  }
  const cartCountEl = document.getElementById('header-cart-count');
  if (cartCountEl) cartCountEl.textContent = '0';
  const sidebarVal = document.getElementById('sidebar-portfolio-val');
  if (sidebarVal) sidebarVal.textContent = '€0,00';
  const mobileVal = document.getElementById('mobile-portfolio-val');
  if (mobileVal) mobileVal.textContent = '€0,00';
  const friendsBadge = document.getElementById('nav-friends-badge');
  if (friendsBadge) {
    friendsBadge.textContent = '0';
    friendsBadge.classList.add('hidden');
  }
}

async function loadAuthSession() {
  try {
    const me = await Api.auth.me();
    if (me && me.loggedIn) {
      currentUser = {
        loggedIn: true,
        handle: me.handle || '@usuario',
        email: me.email || '',
        reputation: me.reputation ?? 100.0,
        shipmentsCount: me.shipmentsCount ?? 0,
        role: me.role || 'USER'
      };
    } else {
      Api.setToken('');
      currentUser = { loggedIn: false, handle: '@invitado', email: '', reputation: '—', shipmentsCount: 0, role: 'GUEST' };
    }
  } catch (e) {
    currentUser = { loggedIn: false, handle: '@invitado', email: '', reputation: '—', shipmentsCount: 0, role: 'GUEST' };
  }
  renderAuthUI();
}

function renderAuthUI() {
  const label = document.getElementById('auth-header-label');
  const loggedBox = document.getElementById('sidebar-auth-logged');
  const guestBox = document.getElementById('sidebar-auth-guest');
  const handleEl = document.getElementById('sidebar-user-handle');
  const statsEl = document.getElementById('sidebar-user-stats');
  const adminBadge = document.getElementById('sidebar-admin-badge');
  const navAdminBtn = document.getElementById('nav-admin-btn');
  const newsAdminBtn = document.getElementById('news-admin-create-btn');
  const isAdmin = isAdminUser();

  if (currentUser.loggedIn) {
    label.textContent = isAdmin ? `${currentUser.handle} · ADMIN` : currentUser.handle;
    handleEl.textContent = currentUser.handle;
    const count = Number(currentUser.shipmentsCount ?? 0);
    const repLabel = count > 0
      ? `${typeof currentUser.reputation === 'number' ? currentUser.reputation.toFixed(1) + '%' : (currentUser.reputation || '100%')} · ${count} ${count === 1 ? 'intercambio' : 'intercambios'}`
      : 'Nuevo · 0 intercambios';
    statsEl.textContent = repLabel;
    const ddHandle = document.getElementById('user-dd-handle');
    const ddRep = document.getElementById('user-dd-rep');
    if (ddHandle) ddHandle.textContent = currentUser.handle;
    if (ddRep) ddRep.textContent = repLabel;
    loggedBox.classList.remove('hidden');
    guestBox.classList.add('hidden');
  } else {
    label.textContent = 'Iniciar sesión';
    loggedBox.classList.add('hidden');
    guestBox.classList.remove('hidden');
  }

  if (adminBadge) adminBadge.classList.toggle('hidden', !isAdmin);
  if (navAdminBtn) navAdminBtn.classList.toggle('hidden', !isAdmin);
  if (newsAdminBtn) newsAdminBtn.classList.toggle('hidden', !isAdmin);
}

function openUserMenuOrAuth(event) {
  if (event) event.stopPropagation();
  if (currentUser && currentUser.loggedIn) {
    const dd = document.getElementById('user-profile-dropdown');
    const btn = document.getElementById('auth-header-btn');
    if (!dd) return;
    const isHidden = dd.classList.contains('hidden');
    dd.classList.toggle('hidden', !isHidden);
    if (btn) btn.setAttribute('aria-expanded', isHidden ? 'true' : 'false');
  } else {
    openAuthModal('login');
  }
}

function closeUserProfileDropdown() {
  const dd = document.getElementById('user-profile-dropdown');
  const btn = document.getElementById('auth-header-btn');
  if (dd) dd.classList.add('hidden');
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

function toggleSettingsPasswordForm() {
  const form = document.getElementById('settings-password-form');
  if (!form) return;
  form.classList.toggle('hidden');
  if (!form.classList.contains('hidden')) {
    document.getElementById('settings-current-pw')?.focus();
  }
}

document.addEventListener('click', (e) => {
  const dd = document.getElementById('user-profile-dropdown');
  const btn = document.getElementById('auth-header-btn');
  if (dd && !dd.classList.contains('hidden') && !dd.contains(e.target) && (!btn || !btn.contains(e.target))) {
    closeUserProfileDropdown();
  }
});

function openUserSettingsModal() {
  const modal = document.getElementById('user-settings-modal');
  if (!modal) return;
  const sub = document.getElementById('user-settings-subtitle');
  const handleEl = document.getElementById('settings-profile-handle');
  const roleEl = document.getElementById('settings-profile-role');
  const emailEl = document.getElementById('settings-profile-email');
  const statsEl = document.getElementById('settings-profile-stats');
  const tickerToggle = document.getElementById('settings-ticker-toggle');

  if (sub) sub.textContent = currentUser.handle || '@usuario';
  if (handleEl) handleEl.textContent = currentUser.handle || '@usuario';
  if (roleEl) roleEl.textContent = isAdminUser() ? 'ADMIN' : 'USUARIO';
  if (emailEl) emailEl.textContent = currentUser.email || 'Sin correo asociado';
  if (statsEl) {
    const count = Number(currentUser.shipmentsCount ?? 0);
    statsEl.textContent = count > 0
      ? `Reputación: ${typeof currentUser.reputation === 'number' ? currentUser.reputation.toFixed(1) + '%' : (currentUser.reputation || '100%')} · ${count} ${count === 1 ? 'intercambio' : 'intercambios'}`
      : 'Nuevo · 0 intercambios';
  }
  if (tickerToggle) {
    tickerToggle.checked = localStorage.getItem('canje_mtg_hide_ticker') !== '1';
  }
  const form = document.getElementById('settings-password-form');
  if (form) {
    form.reset();
    form.classList.add('hidden');
  }

  modal.classList.remove('hidden');
  modal.classList.add('flex');
  openOverlayFocus(modal);
}

function closeUserSettingsModal() {
  const modal = document.getElementById('user-settings-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  closeOverlayFocus(modal);
}

function toggleMarketTickerPref(show) {
  try {
    localStorage.setItem('canje_mtg_hide_ticker', show ? '0' : '1');
  } catch (e) {}
  const bar = document.getElementById('market-ticker-bar');
  if (bar) bar.classList.toggle('hidden', !show);
}

function clearLocalPrintsCache() {
  if (typeof cardPrintsCache !== 'undefined' && cardPrintsCache && typeof cardPrintsCache.clear === 'function') {
    cardPrintsCache.clear();
  }
  showToast('Caché local de ediciones limpiada.', 'success');
}

async function submitUserSettingsPassword(event) {
  event.preventDefault();
  const cur = document.getElementById('settings-current-pw')?.value || '';
  const nw = document.getElementById('settings-new-pw')?.value || '';
  const cf = document.getElementById('settings-confirm-pw')?.value || '';
  if (nw.length < 6) {
    showToast('La nueva contraseña debe tener al menos 6 caracteres.', 'error');
    return;
  }
  if (nw !== cf) {
    showToast('Las contraseñas nuevas no coinciden.', 'error');
    return;
  }
  try {
    const res = await Api.auth.changePassword(cur, nw);
    if (res && res.token) {
      Api.setToken(res.token);
    }
    const form = document.getElementById('settings-password-form');
    if (form) form.reset();
    showToast('Contraseña actualizada correctamente.', 'success');
  } catch (err) {
    showToast(err.message || 'No se pudo cambiar la contraseña.', 'error');
  }
}

(function applyInitialTickerPref() {
  try {
    if (localStorage.getItem('canje_mtg_hide_ticker') === '1') {
      const bar = document.getElementById('market-ticker-bar');
      if (bar) bar.classList.add('hidden');
    }
  } catch (e) {}
})();

let googleAuthConfig = { loaded: false, enabled: false, clientId: '' };
let googleGsiInitialized = false;

async function ensureGoogleSignInRendered() {
  const section = document.getElementById('auth-google-section');
  const container = document.getElementById('google-signin-btn');
  if (!section || !container) return;

  if (!googleAuthConfig.loaded) {
    try {
      const cfg = await Api.auth.config();
      googleAuthConfig = {
        loaded: true,
        enabled: Boolean(cfg?.googleEnabled && cfg?.googleClientId),
        clientId: String(cfg?.googleClientId || '')
      };
    } catch (e) {
      googleAuthConfig = { loaded: true, enabled: false, clientId: '' };
    }
  }

  section.classList.remove('hidden');

  if (!googleAuthConfig.enabled) {
    container.innerHTML = `
      <button type="button" id="google-fallback-btn" class="w-full h-10 px-3 rounded-[4px] bg-main border border-ui hover:border-[var(--accent)] flex items-center justify-center gap-2.5 text-xs font-semibold text-main cursor-pointer transition-colors">
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64z"/>
          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z"/>
          <path fill="#FBBC05" d="M5.28 14.29A7.22 7.22 0 0 1 4.9 12c0-.79.14-1.56.38-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1z"/>
          <path fill="#EA4335" d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1c.95-2.84 3.6-4.95 6.72-4.95z"/>
        </svg>
        <span>Continuar con Google</span>
      </button>
    `;
    const fbBtn = document.getElementById('google-fallback-btn');
    if (fbBtn) {
      fbBtn.onclick = () => {
        showAuthError('El inicio de sesión con Google requiere configurar GOOGLE_CLIENT_ID en application-local.properties o variables de entorno.');
      };
    }
    return;
  }

  const renderBtn = () => {
    if (!window.google || !window.google.accounts || !window.google.accounts.id) {
      return false;
    }
    if (!googleGsiInitialized) {
      window.google.accounts.id.initialize({
        client_id: googleAuthConfig.clientId,
        callback: handleGoogleCredentialResponse
      });
      googleGsiInitialized = true;
    }
    container.innerHTML = '';
    const isDark = document.documentElement.getAttribute('data-theme') === 'carbon';
    window.google.accounts.id.renderButton(container, {
      theme: isDark ? 'filled_black' : 'outline',
      size: 'large',
      width: 312,
      text: 'continue_with',
      shape: 'rectangular',
      locale: 'es'
    });
    return true;
  };

  if (!renderBtn()) {
    let attempts = 0;
    const timer = setInterval(() => {
      attempts++;
      if (renderBtn() || attempts >= 20) {
        clearInterval(timer);
      }
    }, 250);
  }
}

async function handleGoogleCredentialResponse(response) {
  const credential = response?.credential;
  if (!credential) {
    showAuthError('Google no devolvió una credencial válida.');
    return;
  }
  try {
    const res = await Api.auth.googleLogin(credential);
    currentUser = {
      loggedIn: true,
      handle: res.handle,
      email: res.email,
      reputation: res.reputation ?? 100.0,
      shipmentsCount: res.shipmentsCount ?? 0,
      role: res.role || 'USER'
    };
    renderAuthUI();
    closeAuthModal();
    showToast(`Sesión iniciada con Google como ${currentUser.handle}`, 'success');
    await refreshUserScopedData();
    if (pendingPostLoginModule) {
      const nextMod = pendingPostLoginModule;
      pendingPostLoginModule = null;
      await switchModule(nextMod);
    }
  } catch (err) {
    showAuthError(err.message || 'No se pudo iniciar sesión con Google.');
  }
}

function setAuthTab(tab) {
  const loginForm = document.getElementById('auth-login-form');
  const regForm = document.getElementById('auth-register-form');
  const forgotForm = document.getElementById('auth-forgot-form');
  const resetForm = document.getElementById('auth-reset-form');
  const googleSection = document.getElementById('auth-google-section');
  const errBox = document.getElementById('auth-error-msg');
  if (errBox) {
    errBox.textContent = '';
    errBox.classList.add('hidden');
  }

  if (loginForm) loginForm.classList.toggle('hidden', tab !== 'login');
  if (regForm) regForm.classList.toggle('hidden', tab !== 'register');
  if (forgotForm) forgotForm.classList.toggle('hidden', tab !== 'forgot');
  if (resetForm) resetForm.classList.toggle('hidden', tab !== 'reset');
  if (googleSection) {
    if (tab === 'login' || tab === 'register') {
      ensureGoogleSignInRendered();
    } else {
      googleSection.classList.add('hidden');
    }
  }

  document.querySelectorAll('.authtab-btn').forEach(btn => {
    const act = btn.getAttribute('data-authtab') === tab;
    btn.classList.toggle('is-active', act);
    btn.setAttribute('aria-pressed', act ? 'true' : 'false');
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
  const wasOpen = isOverlayOpen(modal);

  if (currentUser.loggedIn) {
    title.textContent = 'Mi cuenta · CANJE · MTG';
    document.getElementById('auth-profile-handle').textContent = currentUser.handle;
    document.getElementById('auth-profile-email').textContent = currentUser.email;
    const roleEl = document.getElementById('auth-profile-role');
    if (roleEl) roleEl.textContent = isAdminUser() ? 'ADMIN' : 'USER';
    const repLabel = typeof currentUser.reputation === 'number' ? `${currentUser.reputation.toFixed(1)}%` : (currentUser.reputation || '100%');
    document.getElementById('auth-profile-stats').textContent =
      `Reputación ${repLabel} · ${currentUser.shipmentsCount ?? 0} intercambios completados`;
    formView.classList.add('hidden');
    profileView.classList.remove('hidden');
    const cpMsg = document.getElementById('change-pass-msg');
    if (cpMsg) {
      cpMsg.textContent = '';
      cpMsg.classList.add('hidden');
    }
    const cpForm = document.getElementById('auth-change-pass-form');
    if (cpForm) cpForm.reset();
  } else {
    title.textContent = 'Cuenta · CANJE · MTG';
    formView.classList.remove('hidden');
    profileView.classList.add('hidden');
    setAuthTab(defaultTab);
  }

  modal.classList.remove('hidden');
  modal.classList.add('flex');
  const preferred = currentUser.loggedIn
    ? null
    : document.getElementById(defaultTab === 'register' ? 'reg-handle-input' : 'login-identity-input');
  openOverlayFocus(modal, wasOpen, preferred);
}

function closeAuthModal() {
  const modal = document.getElementById('auth-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  closeOverlayFocus(modal);
}

async function submitForgotPassword() {
  const email = (document.getElementById('forgot-email-input')?.value || '').trim();
  if (!email) {
    showAuthError('Introduce el correo electrónico de tu cuenta.');
    return;
  }
  const btn = document.getElementById('forgot-submit-btn');
  await withButtonLock(btn, 'Enviando...', async () => {
    try {
      const res = await Api.auth.forgotPassword(email);
      showToast(res?.message || 'Si existe una cuenta con ese correo, te enviamos instrucciones.', 'success');
      setAuthTab('reset');
    } catch (err) {
      showAuthError(err.message || 'No se pudo solicitar la recuperación.');
    }
  });
}

async function submitResetPassword() {
  const token = (document.getElementById('reset-token-input')?.value || '').trim();
  const newPassword = document.getElementById('reset-pass-input')?.value || '';
  const confirmPassword = document.getElementById('reset-pass-confirm-input')?.value || '';
  if (!token || newPassword.length < 6) {
    showAuthError('Introduce el código y una nueva contraseña de al menos 6 caracteres.');
    return;
  }
  if (confirmPassword && newPassword !== confirmPassword) {
    showAuthError('Las contraseñas nuevas no coinciden.');
    return;
  }
  const btn = document.getElementById('reset-submit-btn');
  await withButtonLock(btn, 'Guardando...', async () => {
    try {
      const res = await Api.auth.resetPassword(token, newPassword);
      currentUser = {
        loggedIn: true,
        handle: res.handle,
        email: res.email,
        reputation: res.reputation ?? 100.0,
        shipmentsCount: res.shipmentsCount ?? 0,
        role: res.role || 'USER'
      };
      document.getElementById('reset-token-input').value = '';
      document.getElementById('reset-pass-input').value = '';
      const confirmEl = document.getElementById('reset-pass-confirm-input');
      if (confirmEl) confirmEl.value = '';
      renderAuthUI();
      closeAuthModal();
      await refreshUserScopedData();
      showToast(`Contraseña actualizada · Sesión iniciada como ${res.handle}`, 'success');
      if (window.location.hash.startsWith('#reset-password')) {
        syncHashUrl('#mercado', true);
      }
    } catch (err) {
      showAuthError(err.message || 'No se pudo restablecer la contraseña.');
    }
  });
}

async function submitLogin() {
  const emailOrHandle = document.getElementById('login-identity-input').value.trim();
  const password = document.getElementById('login-pass-input').value;
  if (!emailOrHandle || !password) {
    showAuthError('Completa usuario/correo y contraseña.');
    return;
  }

  const btn = document.getElementById('login-submit-btn');
  await withButtonLock(btn, 'Entrando...', async () => {
    try {
      const res = await Api.auth.login(emailOrHandle, password);
      currentUser = {
        loggedIn: true,
        handle: res.handle,
        email: res.email,
        reputation: res.reputation ?? 100.0,
        shipmentsCount: res.shipmentsCount ?? 0,
        role: res.role || 'USER'
      };
      document.getElementById('login-pass-input').value = '';
      renderAuthUI();
      closeAuthModal();
      showToast(`Sesión iniciada como ${currentUser.handle}`, 'success');
      await refreshUserScopedData();
      if (pendingPostLoginModule) {
        const nextMod = pendingPostLoginModule;
        pendingPostLoginModule = null;
        await switchModule(nextMod);
      }
    } catch (err) {
      showAuthError(err.message || 'Credenciales incorrectas.');
    }
  });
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

  const btn = document.getElementById('register-submit-btn');
  await withButtonLock(btn, 'Creando cuenta...', async () => {
    try {
      const res = await Api.auth.register(handle, email, password);
      currentUser = {
        loggedIn: true,
        handle: res.handle,
        email: res.email,
        reputation: res.reputation ?? 100.0,
        shipmentsCount: res.shipmentsCount ?? 0,
        role: res.role || 'USER'
      };
      document.getElementById('reg-pass-input').value = '';
      renderAuthUI();
      closeAuthModal();
      showToast(`Cuenta creada: ${currentUser.handle}`, 'success');
      await refreshUserScopedData();
      if (pendingPostLoginModule) {
        const nextMod = pendingPostLoginModule;
        pendingPostLoginModule = null;
        await switchModule(nextMod);
      }
    } catch (err) {
      showAuthError(err.message || 'No se pudo crear la cuenta.');
    }
  });
}

async function submitChangePassword() {
  const curInput = document.getElementById('cur-pass-input');
  const newInput = document.getElementById('new-pass-input');
  const confirmInput = document.getElementById('confirm-pass-input');
  const msgBox = document.getElementById('change-pass-msg');
  const btn = document.getElementById('change-pass-submit-btn');

  const showCpMsg = (text, isErr) => {
    if (!msgBox) return;
    msgBox.textContent = text;
    msgBox.style.color = isErr ? 'var(--neg)' : 'var(--pos)';
    msgBox.classList.remove('hidden');
  };

  const currentPassword = curInput?.value || '';
  const newPassword = newInput?.value || '';
  const confirmPassword = confirmInput?.value || '';

  if (!currentPassword || newPassword.length < 6) {
    showCpMsg('La nueva contraseña debe tener al menos 6 caracteres.', true);
    return;
  }
  if (newPassword !== confirmPassword) {
    showCpMsg('Las contraseñas nuevas no coinciden.', true);
    return;
  }

  await withButtonLock(btn, 'Actualizando...', async () => {
    try {
      await Api.auth.changePassword(currentPassword, newPassword);
      if (curInput) curInput.value = '';
      if (newInput) newInput.value = '';
      if (confirmInput) confirmInput.value = '';
      showCpMsg('Contraseña actualizada correctamente.', false);
      showToast('Contraseña actualizada.', 'success');
    } catch (err) {
      showCpMsg(err.message || 'No se pudo cambiar la contraseña.', true);
    }
  });
}

async function logoutUser() {
  try {
    await Api.auth.logout();
  } catch (e) {}
  currentUser = { loggedIn: false, handle: '@invitado', email: '', reputation: '—', shipmentsCount: 0, role: 'GUEST' };
  pendingPostLoginModule = null;
  adminOverview = null;
  disconnectSocialWebSocket();
  clearInventoryDebounceTimers();
  resetNotificationsStore();
  clearUserScopedState();
  renderAuthUI();
  closeAuthModal();
  showToast('Sesión cerrada. Modo invitado activo.');
  if (PROTECTED_MODULES.has(activeModule) || activeModule === 'admin') {
    await switchModule('mercado', { replaceHash: true });
  } else if (activeModule === 'mercado') {
    await Promise.all([loadCarousel(), loadMarketTable()]);
  }
}

async function refreshUserScopedData() {
  tradeSelectionInitialized = false;
  invAnalyticsFilter = { color: null, rarity: null, set: null };
  resetSocialViewState();
  if (!currentUser.loggedIn) {
    disconnectSocialWebSocket();
    clearUserScopedState();
    return;
  }
  connectSocialWebSocket();
  await Promise.all([
    loadInventory(),
    loadCart(),
    loadDecks(),
    loadOrders(),
    loadSocialOverview()
  ]);
  if (activeModule === 'intercambios') {
    await loadTradeWorkbench();
  } else if (activeModule === 'admin' && isAdminUser()) {
    await loadAdminPanel();
  }
}

// ============================================================================
// 3. NAVEGACIÓN ENTRE MÓDULOS
// ============================================================================
async function switchModule(mod, opts = {}) {
  if (PROTECTED_MODULES.has(mod) && !currentUser.loggedIn) {
    pendingPostLoginModule = mod;
    showToast(`Inicia sesión o regístrate para acceder a ${MODULE_LABELS[mod] || mod}.`, 'info');
    openAuthModal('login');
    if (!marketBootLoaded || (activeModule !== 'mercado' && activeModule !== 'noticias')) {
      await switchModule('mercado', { replaceHash: true });
    }
    return;
  }

  if (mod === 'admin' && !isAdminUser()) {
    showToast('Acceso restringido solo a administradores.', 'error');
    if (!marketBootLoaded || activeModule !== 'mercado') {
      await switchModule('mercado', { replaceHash: true });
    }
    return;
  }

  closeUserProfileDropdown();
  closeDeckMoreMenu();
  closeUserSettingsModal();
  closeImportUrlDeckModal();
  closeDeckCombosModal();

  if (opts.resetRoot) {
    if (mod === 'mazos') {
      deckHubOpen = true;
      const handPanel = document.getElementById('hand-simulator-panel');
      if (handPanel) handPanel.classList.add('hidden');
    } else if (mod === 'amigos') {
      activeFriendCollection = null;
      const fcView = document.getElementById('friend-collection-view');
      const mainView = document.getElementById('social-main-view');
      if (fcView) fcView.classList.add('hidden');
      if (mainView) mainView.classList.remove('hidden');
    }
  }

  activeModule = mod;
  activeCardPageId = null;
  document.querySelectorAll('.module-section').forEach(s => s.classList.add('hidden'));
  const view = document.getElementById(`view-${mod}`);
  if (view) view.classList.remove('hidden');

  document.querySelectorAll('.nav-btn').forEach(btn => {
    const isAct = btn.getAttribute('data-nav') === mod;
    btn.classList.toggle('active', isAct);
    if (isAct) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
  const notifBellBtn = document.getElementById('notif-bell-btn');
  if (notifBellBtn) notifBellBtn.classList.toggle('is-active', mod === 'notificaciones');

  if (!opts.skipHash) {
    if (mod === 'mercado') {
      const q = searchQuery.trim();
      syncHashUrl(q ? `#mercado?q=${encodeURIComponent(q)}` : '#mercado', Boolean(opts.replaceHash));
    } else if (mod === 'mazos') {
      syncHashUrl(!deckHubOpen && activeDeckId ? `#mazos/${encodeURIComponent(activeDeckId)}` : '#mazos', Boolean(opts.replaceHash));
    } else if (mod === 'intercambios') {
      syncHashUrl('#intercambios', Boolean(opts.replaceHash));
    } else if (mod === 'coleccion') {
      syncHashUrl(collectionTab === 'wishlist' ? '#coleccion/deseados' : '#coleccion', Boolean(opts.replaceHash));
    } else if (mod === 'amigos') {
      syncHashUrl(activeFriendCollection ? `#amigos/${encodeURIComponent(activeFriendCollection.user.userId)}` : '#amigos', Boolean(opts.replaceHash));
    } else if (mod === 'noticias') {
      syncHashUrl('#noticias', Boolean(opts.replaceHash));
    } else if (mod === 'admin') {
      syncHashUrl('#admin', Boolean(opts.replaceHash));
    }
  }

  if (mod === 'mercado') {
    marketBootLoaded = true;
    renderSyntaxChips();
    await Promise.all([loadCarousel(), loadMarketTable()]);
  } else if (mod === 'mazos') {
    await loadDecks();
  } else if (mod === 'intercambios') {
    if (!decks.length) await loadDecks();
    await loadTradeWorkbench();
  } else if (mod === 'coleccion') {
    await Promise.all([
      loadInventory(),
      loadOrders(),
      decks.length ? Promise.resolve() : loadDecks()
    ]);
    setCollectionTab(collectionTab, false, { skipHash: true });
    renderPortfolioChart();
  } else if (mod === 'amigos') {
    await loadSocialOverview();
  } else if (mod === 'noticias') {
    await loadNewsFeed();
  } else if (mod === 'notificaciones') {
    await loadSocialOverview();
    renderNotificationsView();
  } else if (mod === 'admin') {
    await loadAdminPanel();
  }
}

// ============================================================================
// 4. MÓDULO 1 — MERCADO (CARRUSEL 63:88 + TABLA + INSPECTOR + FICHA)
// ============================================================================
async function loadAllCatalogCards() {
  try {
    const list = await Api.cards.list({ limit: 60 });
    allCatalogCards = Array.isArray(list) ? list : [];
  } catch (e) {
    console.error('Error cargando catálogo completo:', e);
  }
}

async function loadMarketTicker() {
  try {
    const list = await Api.cards.random(18);
    tickerCards = Array.isArray(list) && list.length ? list : allCatalogCards.slice(0, 18);
  } catch (e) {
    tickerCards = allCatalogCards.slice(0, 18);
  }
  renderMarketTicker();
}

function renderMarketTicker() {
  const track = document.getElementById('market-ticker-track');
  if (!track) return;

  if (!tickerCards.length) {
    track.innerHTML = `<span class="px-3 mono-num text-[11px] text-mut">Sin cotizaciones disponibles en el catálogo H2.</span>`;
    return;
  }

  const buildItems = (isDuplicate) => tickerCards.map(c => {
    const cardKey = registerTransientCard(c);
    const trend = Number(c.trend7d || 0);
    const isUp = trend >= 0;
    const cls = isUp ? 'market-ticker-up' : 'market-ticker-down';
    const arrow = isUp ? '▲' : '▼';
    const deltaStr = `${isUp ? '+' : ''}${trend.toFixed(1)}%`;
    return `
      <button type="button"${isDuplicate ? ' tabindex="-1"' : ''} data-action="open-card-page" data-card-id="${escapeHtml(cardKey)}" class="market-ticker-item">
        <span class="market-ticker-name">${escapeHtml(c.name)}</span>
        <span class="market-ticker-set">[${escapeHtml(c.setCode || 'MTG')}]</span>
        <span class="market-ticker-price ${cls}">${formatEur(c.priceEur)}</span>
        <span class="market-ticker-delta ${cls}">${arrow} ${deltaStr}</span>
      </button>
    `;
  }).join('');

  // Duplicar los ítems para bucle infinito continuo sin saltos (grupo duplicado fuera del orden Tab)
  track.innerHTML = `<div class="market-ticker-group">${buildItems(false)}</div><div class="market-ticker-group" aria-hidden="true">${buildItems(true)}</div>`;
}

function updateMarketSearchClearBtn() {
  const btn = document.getElementById('market-search-clear-btn');
  const input = document.getElementById('market-search-input');
  if (!btn) return;
  const hasText = Boolean((input ? input.value : searchQuery).trim());
  btn.classList.toggle('hidden', !hasText);
}

function renderRecentSearchChips(show = true) {
  const row = document.getElementById('market-recent-searches');
  if (!row) return;
  const input = document.getElementById('market-search-input');
  const hasText = Boolean((input ? input.value : searchQuery).trim());
  if (!show || hasText || !recentSearches.length) {
    row.classList.add('hidden');
    row.innerHTML = '';
    return;
  }
  row.innerHTML =
    '<span class="mono-num text-[10px] uppercase text-mut mr-1">Recientes:</span>' +
    recentSearches.map(q =>
      `<button type="button" data-action="apply-recent-search" data-query="${escapeHtml(q)}" class="px-2 py-0.5 rounded-[4px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-[10px] text-main cursor-pointer">${escapeHtml(q)}</button>`
    ).join('') +
    '<button type="button" data-action="clear-recent-searches" class="px-1.5 py-0.5 rounded-[4px] bg-transparent border border-transparent hover:border-ui mono-num text-[10px] text-mut hover:text-main cursor-pointer ml-1">Limpiar historial</button>';
  row.classList.remove('hidden');
}

function setMarketViewMode(mode) {
  marketViewMode = mode === 'grid' ? 'grid' : 'table';
  saveUserPrefs();
  renderMarketTable();
}

function setMarketFeedMode(mode) {
  const valid = ['for_you', 'popular', 'random', 'movers', 'bargains'];
  marketFeedMode = valid.includes(mode) ? mode : 'for_you';
  saveUserPrefs();
  if (searchQuery.trim()) {
    searchQuery = '';
    const input = document.getElementById('market-search-input');
    if (input) input.value = '';
    updateMarketSearchClearBtn();
    renderSyntaxChips();
    syncHashUrl('#mercado', true);
  }
  loadMarketTable(true, false);
}

function handleMarketSortSelect(val) {
  const [key, dir] = String(val || 'price:desc').split(':');
  if (!key) return;
  marketSort = { key, dir: dir === 'asc' ? 'asc' : 'desc' };
  marketUserSorted = true;
  loadMarketTable(false);
}

async function reshuffleMarket() {
  carouselTab = 'random';
  await Promise.all([loadMarketTicker(), loadCarousel()]);
  showToast('Ticker y carrusel actualizados con cartas aleatorias.');
}

async function reshuffleCatalog() {
  if (searchQuery.trim()) {
    searchQuery = '';
    const input = document.getElementById('market-search-input');
    if (input) input.value = '';
    updateMarketSearchClearBtn();
    renderSyntaxChips();
  }
  await loadMarketTable(true, true);
  showToast('Muestra del catálogo rotada con nuevas cartas de H2.', 'info');
}

async function refreshMarket() {
  await Promise.all([loadMarketTicker(), loadCarousel(), loadMarketTable(true)]);
}

function renderSyntaxChips() {
  const row = document.getElementById('syntax-chips-row');
  if (!row) return;
  const activeTokens = searchQuery.toLowerCase().split(/\s+/).filter(Boolean);
  const label = '<span class="mono-num text-[10px] uppercase text-mut mr-1">Filtros rápidos (combinables):</span>';
  row.innerHTML = label + SYNTAX_CHIPS.map(tok => {
    const isAct = activeTokens.includes(tok.toLowerCase());
    return `<button type="button" data-action="toggle-syntax" data-token="${escapeHtml(tok)}" aria-pressed="${isAct ? 'true' : 'false'}" class="syntax-chip-btn${isAct ? ' is-active' : ''} px-2 py-0.5 rounded-[4px] mono-num text-[11px] border cursor-pointer">${escapeHtml(tok)}</button>`;
  }).join('');
}

function toggleSyntaxFilter(token) {
  const parts = searchQuery.trim().split(/\s+/).filter(Boolean);
  const idx = parts.findIndex(p => p.toLowerCase() === token.toLowerCase());
  if (idx >= 0) parts.splice(idx, 1);
  else parts.push(token);
  searchQuery = parts.join(' ');
  const input = document.getElementById('market-search-input');
  if (input) input.value = searchQuery;
  updateMarketSearchClearBtn();
  renderRecentSearchChips(false);
  renderSyntaxChips();
  if (activeModule === 'mercado') {
    const q = searchQuery.trim();
    syncHashUrl(q ? `#mercado?q=${encodeURIComponent(q)}` : '#mercado', true);
  }
  loadMarketTable();
}

function handleMarketSearch(val) {
  searchQuery = val;
  updateMarketSearchClearBtn();
  renderRecentSearchChips(false);
  renderSyntaxChips();
  clearTimeout(searchDebounceTimer);
  searchDebounceTimer = setTimeout(() => {
    const q = searchQuery.trim();
    if (activeModule === 'mercado') {
      syncHashUrl(q ? `#mercado?q=${encodeURIComponent(q)}` : '#mercado', true);
    }
    if (q) recordRecentSearch(q);
    loadMarketTable();
  }, 220);
}

function clearSearchInput() {
  searchQuery = '';
  const input = document.getElementById('market-search-input');
  if (input) input.value = '';
  updateMarketSearchClearBtn();
  renderSyntaxChips();
  if (activeModule === 'mercado') {
    syncHashUrl('#mercado', true);
  }
  loadMarketTable();
}

function setCarouselTab(tab) {
  carouselTab = tab;
  loadCarousel();
}

async function loadCarousel() {
  document.querySelectorAll('.ctab-btn').forEach(btn => {
    const act = btn.getAttribute('data-ctab') === carouselTab;
    btn.classList.toggle('is-active', act);
    btn.setAttribute('aria-pressed', act ? 'true' : 'false');
  });

  const strip = document.getElementById('carousel-strip');
  if (strip) {
    strip.innerHTML = renderCarouselSkeleton(6);
  }

  try {
    if (carouselTab === 'random') {
      const list = await Api.cards.random(12);
      carouselCards = (Array.isArray(list) ? list : []).slice(0, 12);
    } else {
      const list = await Api.cards.list({ tag: carouselTab });
      carouselCards = (Array.isArray(list) ? list : []).slice(0, 8);
    }
  } catch (e) {
    carouselCards = [];
    if (strip) {
      strip.innerHTML = `<div class="w-full">${renderErrorState('No se pudieron cargar los destacados del mercado.', 'retry-carousel')}</div>`;
    }
    const counter = document.getElementById('carousel-counter');
    if (counter) counter.textContent = '00 / 00';
    return;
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

  strip.innerHTML = carouselCards.map((c, idx) => {
    const trend = Number(c.trend7d || 0);
    const trendStr = (trend >= 0 ? '+' : '') + trend.toFixed(1) + '%';
    const trendCol = trend >= 0 ? 'var(--pos)' : 'var(--neg)';
    const ownedQty = getOwnedQtyForCard(c);
    const imgOpts = idx < 6
      ? { eager: true, priority: idx < 3 ? 'high' : undefined }
      : {};
    return `
      <article data-hover-action="inspect-market" data-card-id="${Number(c.id)}" class="carousel-item bg-main border border-ui rounded-[6px] overflow-hidden flex flex-col">
        <div class="px-2.5 py-1.5 bg-surf border-b border-ui flex items-center justify-between gap-1">
          <span class="mono-num text-[10px] font-bold text-main">[${escapeHtml(c.setCode)}] · ${escapeHtml(c.conditionGrade || 'NM')}</span>
          <div class="flex items-center gap-1">
            ${ownedQty > 0 ? `<span class="mono-num text-[9px] font-semibold px-1 py-0.5 rounded-[3px] bg-acc-soft">Tienes ${ownedQty}</span>` : ''}
            <span class="mono-num text-[10px] font-bold px-1.5 py-0.5 rounded-[3px] solid-badge" style="color:${trendCol}">${trendStr}</span>
          </div>
        </div>

        <div class="p-2 bg-main cursor-pointer" data-action="open-card-page" data-card-id="${Number(c.id)}">
          <div class="mtg-card-frame">${buildCardImageHtml(c, 'normal', imgOpts)}</div>
        </div>

        <div class="p-2.5 bg-surf border-t border-ui flex-1 flex flex-col justify-between gap-2">
          <div>
            <div class="flex items-start justify-between gap-1.5">
              <button data-action="open-card-page" data-card-id="${Number(c.id)}" class="text-left text-xs font-bold text-main hover:text-[var(--accent)] truncate cursor-pointer">${escapeHtml(c.name)}</button>
              ${renderManaBadges(c.mana)}
            </div>
            <div class="mono-num text-[10px] text-mut truncate mt-0.5">${escapeHtml(c.typeLine || '')}</div>
          </div>
          <div class="flex items-center justify-between pt-1.5 border-t border-ui">
            <span class="mono-num text-xs font-bold text-main">${formatEur(c.priceEur)}</span>
            <button data-action="add-cart" data-card-id="${Number(c.id)}" class="px-2 py-1 rounded-[4px] btn-acc mono-num text-[10px] font-semibold cursor-pointer">+ Bandeja</button>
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
  if (marketUserSorted && marketSort.key === key) {
    marketSort.dir = marketSort.dir === 'asc' ? 'desc' : 'asc';
  } else {
    marketSort = { key, dir: (key === 'price' || key === 'trend') ? 'desc' : 'asc' };
  }
  marketUserSorted = true;
  loadMarketTable(false);
}

function sortMarketCardsLocal(list) {
  const dir = marketSort.dir === 'asc' ? 1 : -1;
  const key = marketSort.key;
  return [...list].sort((a, b) => {
    if (key === 'price') return (Number(a.priceEur || 0) - Number(b.priceEur || 0)) * dir;
    if (key === 'trend') return (Number(a.trend7d || 0) - Number(b.trend7d || 0)) * dir;
    if (key === 'cmc') return (Number(a.cmc || 0) - Number(b.cmc || 0)) * dir;
    if (key === 'set') return String(a.setCode || '').localeCompare(String(b.setCode || '')) * dir;
    if (key === 'cond') return String(a.conditionGrade || '').localeCompare(String(b.conditionGrade || '')) * dir;
    return String(a.name || '').localeCompare(String(b.name || '')) * dir;
  });
}

async function loadMarketTable(forceFreshRandom = true, shuffleFeed = false) {
  const trimmed = searchQuery.trim();
  if (!trimmed && forceFreshRandom) {
    marketUserSorted = false;
  }
  const feedTabsWrap = document.getElementById('market-feed-tabs');
  if (feedTabsWrap) {
    feedTabsWrap.classList.toggle('opacity-60', Boolean(trimmed));
  }
  document.querySelectorAll('.mfeed-btn').forEach(btn => {
    const act = !trimmed && btn.getAttribute('data-mfeed') === marketFeedMode;
    btn.classList.toggle('is-active', act);
    btn.setAttribute('aria-pressed', act ? 'true' : 'false');
  });
  const feedHint = document.getElementById('market-feed-hint');
  if (feedHint) {
    feedHint.textContent = trimmed
      ? `Resultados de búsqueda para "${trimmed}"`
      : (MARKET_FEED_HINTS[marketFeedMode] || '');
  }
  const showSortIndicators = marketUserSorted || Boolean(trimmed);
  document.querySelectorAll('[data-msort]').forEach(el => {
    const k = el.getAttribute('data-msort');
    el.textContent = showSortIndicators && marketSort.key === k ? (marketSort.dir === 'asc' ? '↑' : '↓') : '';
  });
  document.querySelectorAll('[data-msort-th]').forEach(th => {
    const k = th.getAttribute('data-msort-th');
    if (showSortIndicators && marketSort.key === k) {
      th.setAttribute('aria-sort', marketSort.dir === 'asc' ? 'ascending' : 'descending');
    } else {
      th.setAttribute('aria-sort', 'none');
    }
  });

  const seq = ++marketSearchSeq;
  const reshuffleBtn = document.getElementById('market-reshuffle-btn');
  if (reshuffleBtn) {
    reshuffleBtn.classList.toggle('hidden', Boolean(trimmed));
  }
  const sortSelect = document.getElementById('market-sort-select');
  if (sortSelect) {
    const val = `${marketSort.key}:${marketSort.dir}`;
    if (Array.from(sortSelect.options).some(o => o.value === val)) {
      sortSelect.value = val;
    }
  }

  const willFetch = Boolean(trimmed) || forceFreshRandom || !marketRandomSample.length;
  const tbody = document.getElementById('market-table-body');
  const gridBody = document.getElementById('market-grid-body');
  const tableWrap = document.getElementById('market-table-wrap');
  const gridWrap = document.getElementById('market-grid-wrap');
  const countLabel = document.getElementById('market-count-label');

  document.querySelectorAll('.mview-btn').forEach(btn => {
    const act = btn.getAttribute('data-mview') === marketViewMode;
    btn.classList.toggle('is-active', act);
    btn.setAttribute('aria-pressed', act ? 'true' : 'false');
  });
  if (tableWrap) tableWrap.classList.toggle('hidden', marketViewMode !== 'table');
  if (gridWrap) gridWrap.classList.toggle('hidden', marketViewMode !== 'grid');

  if (willFetch) {
    if (countLabel) countLabel.textContent = 'Buscando...';
    if (marketViewMode === 'grid') {
      if (gridBody) gridBody.innerHTML = renderMarketGridSkeleton(8);
    } else if (tbody) {
      tbody.innerHTML = renderMarketTableSkeleton(8);
    }
  }

  if (marketSearchAbort) {
    marketSearchAbort.abort();
    marketSearchAbort = null;
  }

  try {
    if (!trimmed) {
      if (forceFreshRandom || !marketRandomSample.length) {
        marketFeedOffset = 0;
        marketFeedHasMore = true;
        marketSearchAbort = new AbortController();
        const feedList = await Api.cards.feed(marketFeedMode, MARKET_FEED_PAGE_SIZE, shuffleFeed, 0, {
          signal: marketSearchAbort.signal
        });
        if (seq !== marketSearchSeq) return;
        marketRandomSample = Array.isArray(feedList) ? feedList : [];
        marketFeedOffset = marketRandomSample.length;
        marketFeedHasMore = marketRandomSample.length >= MARKET_FEED_PAGE_SIZE;
      }
      marketCards = sortMarketCardsLocal(marketRandomSample);
    } else {
      marketFeedHasMore = false;
      marketSearchAbort = new AbortController();
      const list = await Api.cards.list({
        q: trimmed,
        sort: marketSort.key,
        dir: marketSort.dir,
        limit: 60,
        fallbackScryfall: true
      }, { signal: marketSearchAbort.signal });
      if (seq !== marketSearchSeq) return;
      marketCards = Array.isArray(list) ? list : [];
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    if (seq !== marketSearchSeq) return;
    marketCards = [];
    if (countLabel) countLabel.textContent = 'Error';
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="7">${renderErrorState('Error al cargar el catálogo del mercado.', 'retry-market')}</td></tr>`;
    }
    if (gridBody) {
      gridBody.innerHTML = `<div class="col-span-full">${renderErrorState('Error al cargar el catálogo del mercado.', 'retry-market')}</div>`;
    }
    showToast('Error al cargar el catálogo de cartas.', 'error');
    return;
  }

  renderMarketTable();
}

function updateMarketLoadMoreUI() {
  const wrap = document.getElementById('market-load-more-wrap');
  const btn = document.getElementById('market-load-more-btn');
  if (!wrap || !btn) return;
  const trimmed = searchQuery.trim();
  const visible = !trimmed && marketCards.length > 0 && marketFeedHasMore;
  wrap.classList.toggle('hidden', !visible);
  btn.disabled = marketFeedLoadingMore;
  btn.textContent = marketFeedLoadingMore ? 'Cargando...' : 'Ver más';
}

async function loadMoreMarketCards() {
  if (marketFeedLoadingMore || searchQuery.trim() || !marketFeedHasMore) return;
  const seq = marketSearchSeq;
  const modeAtStart = marketFeedMode;
  const loadMoreBtn = document.getElementById('market-load-more-btn');
  if (loadMoreBtn && document.activeElement === loadMoreBtn) {
    loadMoreBtn.blur();
  }
  marketFeedLoadingMore = true;
  updateMarketLoadMoreUI();
  try {
    const nextBatch = await Api.cards.feed(
      modeAtStart,
      MARKET_FEED_PAGE_SIZE,
      modeAtStart === 'random',
      marketFeedOffset
    );
    if (seq !== marketSearchSeq || modeAtStart !== marketFeedMode || searchQuery.trim()) return;
    const list = Array.isArray(nextBatch) ? nextBatch : [];
    const seen = new Set(marketRandomSample.map(c => String(c.id)));
    const fresh = list.filter(c => !seen.has(String(c.id)));
    if (fresh.length) {
      const savedScrollY = window.scrollY || window.pageYOffset || 0;
      marketRandomSample = [...marketRandomSample, ...fresh];
      marketCards = sortMarketCardsLocal(marketRandomSample);
      marketFeedOffset += list.length;
      marketFeedHasMore = list.length >= MARKET_FEED_PAGE_SIZE && marketFeedOffset < 600;
      renderMarketTable();
      window.scrollTo({ top: savedScrollY, behavior: 'instant' });
      requestAnimationFrame(() => window.scrollTo({ top: savedScrollY, behavior: 'instant' }));
    } else {
      marketFeedHasMore = false;
      showToast('No hay más cartas nuevas en esta categoría.', 'info');
    }
  } catch (e) {
    if (seq !== marketSearchSeq || modeAtStart !== marketFeedMode || searchQuery.trim()) return;
    showToast('No se pudieron cargar más cartas.', 'error');
  } finally {
    marketFeedLoadingMore = false;
    updateMarketLoadMoreUI();
  }
}

function renderMarketTable() {
  document.getElementById('market-count-label').textContent = `${marketCards.length} resultados`;
  const tbody = document.getElementById('market-table-body');
  const gridBody = document.getElementById('market-grid-body');
  const tableWrap = document.getElementById('market-table-wrap');
  const gridWrap = document.getElementById('market-grid-wrap');

  document.querySelectorAll('.mview-btn').forEach(btn => {
    const act = btn.getAttribute('data-mview') === marketViewMode;
    btn.classList.toggle('is-active', act);
    btn.setAttribute('aria-pressed', act ? 'true' : 'false');
  });
  if (tableWrap) tableWrap.classList.toggle('hidden', marketViewMode !== 'table');
  if (gridWrap) gridWrap.classList.toggle('hidden', marketViewMode !== 'grid');

  if (!marketCards.length) {
    updateMarketLoadMoreUI();
    const trimmed = searchQuery.trim();
    const emptyContent = `
      <div class="py-8 px-4 text-center text-xs text-mut space-y-3">
        <div>${trimmed ? `No hay resultados locales para "${escapeHtml(trimmed)}".` : 'No hay cartas disponibles en la muestra actual del catálogo.'}</div>
        <div class="flex flex-wrap items-center justify-center gap-2">
          ${trimmed ? `
            <button type="button" data-action="clear-market-search" class="px-3 py-1.5 rounded-[4px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-[11px] font-semibold text-main cursor-pointer">Limpiar filtros</button>
            <button type="button" data-action="open-scryfall-market" data-query="${escapeHtml(trimmed)}" class="px-3 py-1.5 rounded-[4px] btn-acc mono-num text-[11px] font-semibold cursor-pointer">Buscar "${escapeHtml(trimmed)}" en Scryfall</button>
          ` : `
            <button type="button" data-action="reshuffle-catalog" class="px-3 py-1.5 rounded-[4px] btn-acc mono-num text-[11px] font-semibold cursor-pointer">↻ Cargar muestra</button>
          `}
        </div>
      </div>
    `;
    if (tbody) tbody.innerHTML = `<tr><td colspan="7">${emptyContent}</td></tr>`;
    if (gridBody) gridBody.innerHTML = `<div class="col-span-full">${emptyContent}</div>`;
    return;
  }

  if (tbody) {
    tbody.innerHTML = marketCards.map(c => {
      const cardKey = registerTransientCard(c);
      const isTransient = c.id === null || c.id === undefined;
      const trend = Number(c.trend7d || 0);
      const trendStr = (trend >= 0 ? '+' : '') + trend.toFixed(1) + '%';
      const trendCol = trend >= 0 ? 'var(--pos)' : 'var(--neg)';
      const isActive = String(activeInspectedCardId) === String(cardKey);
      const ownedQty = getOwnedQtyForCard(c);
      return `
        <tr data-market-card-id="${escapeHtml(cardKey)}" data-hover-action="inspect-market" data-card-id="${escapeHtml(cardKey)}" class="hover:bg-[var(--surface-2)]/60 ${isActive ? 'row-active' : ''}">
          <td class="py-2 px-3.5">
            <div class="flex items-center gap-2.5">
              <div class="mtg-thumb-frame cursor-pointer" data-action="open-card-page" data-card-id="${escapeHtml(cardKey)}">
                ${buildCardImageHtml(c, 'small')}
              </div>
              <div class="min-w-0">
                <button data-action="open-card-page" data-card-id="${escapeHtml(cardKey)}" class="text-xs font-semibold text-main hover:text-[var(--accent)] text-left block truncate cursor-pointer">
                  ${escapeHtml(c.name)} ${c.foil ? '<span class="mono-num text-[9px] px-1 py-[1px] rounded-[3px] bg-acc-soft ml-1">FOIL</span>' : ''}${isTransient ? '<span class="mono-num text-[9px] px-1 py-[1px] rounded-[3px] solid-badge ml-1">SCRYFALL</span>' : ''}${ownedQty > 0 ? `<span class="mono-num text-[9px] font-semibold px-1 py-[1px] rounded-[3px] bg-acc-soft ml-1">Tienes ${ownedQty}</span>` : ''}
                </button>
                <div class="mono-num text-[10px] text-mut truncate">${escapeHtml(c.typeLine || '')}${c.rarity ? ` · ${escapeHtml(c.rarity)}` : ''}</div>
              </div>
            </div>
          </td>
          <td class="py-2 px-3 mono-num text-xs text-mut">[${escapeHtml(c.setCode)}]</td>
          <td class="py-2 px-3">${renderManaBadges(c.mana)}</td>
          <td class="py-2 px-3 mono-num text-xs text-main">${escapeHtml(c.conditionGrade || 'NM')}</td>
          <td class="py-2 px-3 mono-num text-xs text-right font-semibold" style="color:${trendCol}">${trendStr}</td>
          <td class="py-2 px-3 mono-num text-xs text-right font-bold text-main">${formatEur(c.priceEur)}</td>
          <td class="py-2 px-3.5 text-right">
            <button data-action="add-cart" data-card-id="${escapeHtml(cardKey)}" class="px-2.5 py-1 rounded-[4px] btn-acc mono-num text-[11px] font-semibold cursor-pointer">+ Bandeja</button>
          </td>
        </tr>
      `;
    }).join('');
  }

  if (gridBody) {
    gridBody.innerHTML = marketCards.map((c, idx) => {
      const cardKey = registerTransientCard(c);
      const isTransient = c.id === null || c.id === undefined;
      const trend = Number(c.trend7d || 0);
      const trendStr = (trend >= 0 ? '+' : '') + trend.toFixed(1) + '%';
      const trendCol = trend >= 0 ? 'var(--pos)' : 'var(--neg)';
      const ownedQty = getOwnedQtyForCard(c);
      const imgOpts = idx < 6 ? { eager: true } : {};
      return `
        <article data-hover-action="inspect-market" data-card-id="${escapeHtml(cardKey)}" class="bg-surf border border-ui hover:border-[var(--accent)] rounded-[6px] overflow-hidden flex flex-col transition-colors">
          <div class="px-2 py-1 bg-surf border-b border-ui flex items-center justify-between gap-1 mono-num text-[10px]">
            <span class="font-bold text-main truncate">[${escapeHtml(c.setCode || 'MTG')}] · ${escapeHtml(c.conditionGrade || 'NM')}</span>
            <span class="font-bold shrink-0" style="color:${trendCol}">${trendStr}</span>
          </div>
          <div class="p-2 bg-main cursor-pointer" data-action="open-card-page" data-card-id="${escapeHtml(cardKey)}">
            <div class="mtg-card-frame">${buildCardImageHtml(c, 'normal', imgOpts)}</div>
          </div>
          <div class="p-2 bg-surf border-t border-ui flex-1 flex flex-col justify-between gap-1.5">
            <div>
              <div class="flex items-start justify-between gap-1">
                <button data-action="open-card-page" data-card-id="${escapeHtml(cardKey)}" class="text-left text-[11px] font-semibold text-main hover:text-[var(--accent)] truncate cursor-pointer" title="${escapeHtml(c.name)}">${escapeHtml(c.name)}</button>
                ${renderManaBadges(c.mana)}
              </div>
              <div class="flex flex-wrap items-center gap-1 mt-0.5">
                ${ownedQty > 0 ? `<span class="mono-num text-[9px] font-semibold px-1 rounded-[3px] bg-acc-soft">Tienes ${ownedQty}</span>` : ''}
                ${c.foil ? '<span class="mono-num text-[9px] px-1 rounded-[3px] bg-acc-soft">FOIL</span>' : ''}
                ${isTransient ? '<span class="mono-num text-[9px] px-1 rounded-[3px] solid-badge">SCRYFALL</span>' : ''}
              </div>
            </div>
            <div class="flex items-center justify-between pt-1 border-t border-ui">
              <span class="mono-num text-xs font-bold text-main">${formatEur(c.priceEur)}</span>
              <button data-action="add-cart" data-card-id="${escapeHtml(cardKey)}" class="px-2 py-1 rounded-[4px] btn-acc mono-num text-[10px] font-semibold cursor-pointer">+ Bandeja</button>
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  inspectMarketCard(getCardKey(marketCards[0]));
  updateMarketLoadMoreUI();
}

function findCardByKey(cardKey) {
  const key = String(cardKey ?? '');
  if (!key) return null;
  if (transientCardsByKey.has(key)) return transientCardsByKey.get(key);
  if (knownCardsByKey.has(key)) return knownCardsByKey.get(key);
  return (
    marketCards.find(c => getCardKey(c) === key || String(c.id) === key) ||
    carouselCards.find(c => getCardKey(c) === key || String(c.id) === key) ||
    tickerCards.find(c => getCardKey(c) === key || String(c.id) === key) ||
    wishlistCards.find(c => getCardKey(c) === key || String(c.id) === key) ||
    allCatalogCards.find(c => getCardKey(c) === key || String(c.id) === key) ||
    null
  );
}

async function ensurePersistedCard(cardOrKey) {
  if (cardOrKey && typeof cardOrKey === 'object') {
    if (cardOrKey.id !== null && cardOrKey.id !== undefined) {
      return { id: Number(cardOrKey.id), card: cardOrKey };
    }
    const oldKey = getCardKey(cardOrKey);
    const saved = await Api.scryfall.importCard(cardOrKey);
    promoteTransientCard(oldKey, saved);
    return { id: Number(saved.id), card: saved };
  }

  const key = String(cardOrKey ?? '').trim();
  if (!key) throw new Error('Carta no seleccionada.');

  if (!key.startsWith('tmp:')) {
    const numId = Number(key);
    if (!Number.isNaN(numId) && numId > 0) {
      return { id: numId, card: findCardByKey(key) };
    }
  }

  const dto = transientCardsByKey.get(key) || findCardByKey(key);
  if (!dto) throw new Error('Carta no encontrada.');
  if (dto.id !== null && dto.id !== undefined) {
    return { id: Number(dto.id), card: dto };
  }

  const saved = await Api.scryfall.importCard(dto);
  promoteTransientCard(key, saved);
  return { id: Number(saved.id), card: saved };
}

function promoteTransientCard(oldKey, savedCard) {
  if (!savedCard || savedCard.id == null) return;
  transientCardsByKey.delete(oldKey);

  const mIdx = marketCards.findIndex(c => getCardKey(c) === oldKey);
  if (mIdx >= 0) {
    marketCards[mIdx] = savedCard;
  }
  if (!allCatalogCards.some(c => String(c.id) === String(savedCard.id))) {
    allCatalogCards.unshift(savedCard);
  }
  if (activeInspectedCardId === oldKey) {
    activeInspectedCardId = String(savedCard.id);
  }
  if (activeModule === 'mercado' && mIdx >= 0) {
    renderMarketTable();
    inspectMarketCard(String(savedCard.id));
  }
}

function inspectMarketCard(cardKey) {
  const c = findCardByKey(cardKey);
  if (!c) return;
  activeInspectedCardId = getCardKey(c);

  const imgWrap = document.getElementById('market-insp-img');
  if (imgWrap) {
    imgWrap.classList.remove('img-fallback-active');
    delete imgWrap.dataset.cardFallbackName;
  }

  document.querySelectorAll('#market-table-body tr[data-market-card-id]').forEach(row => {
    row.classList.toggle('row-active', row.getAttribute('data-market-card-id') === activeInspectedCardId);
  });

  document.getElementById('market-insp-set').textContent = `[${c.setCode || '---'}]`;
  if (imgWrap) imgWrap.innerHTML = buildCardImageHtml(c, 'normal', { eager: true, priority: 'high', progressive: true });
  document.getElementById('market-insp-name').textContent = c.name || '—';
  document.getElementById('market-insp-mana').innerHTML = renderManaBadges(c.mana);
  document.getElementById('market-insp-type').textContent = c.typeLine || '—';
  document.getElementById('market-insp-oracle').innerHTML = formatOracleText(c.oracleText);
  document.getElementById('market-insp-price').textContent = formatEur(c.priceEur);
  document.getElementById('market-insp-seller').textContent = `${c.rarity || 'Carta'} · ${c.conditionGrade || 'NM'}`;

  const cartBtn = document.getElementById('market-insp-cart-btn');
  const deckBtn = document.getElementById('market-insp-deck-btn');
  const detailBtn = document.getElementById('market-insp-detail-btn');
  if (cartBtn) cartBtn.dataset.cardId = activeInspectedCardId;
  if (deckBtn) deckBtn.dataset.cardId = activeInspectedCardId;
  if (detailBtn) detailBtn.dataset.cardId = activeInspectedCardId;
}

async function openCardDetailModal(cardKey) {
  const modal = document.getElementById('card-detail-modal');
  const title = document.getElementById('detail-modal-title');
  const body = document.getElementById('detail-modal-body');
  const wasOpen = isOverlayOpen(modal);

  title.textContent = 'Cargando ficha...';
  body.innerHTML = `<div class="py-10 text-center text-xs text-mut">Cargando datos de carta...</div>`;
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  openOverlayFocus(modal, wasOpen);

  try {
    const { id: cardId } = await ensurePersistedCard(cardKey);
    const detail = await Api.cards.detail(cardId);
    const c = detail.card;
    registerTransientCard(c);
    const inWish = Boolean(detail.inWishlist);
    const basePrice = Number(c.priceEur || 0);
    const gradeRows = [
      { cond: 'NM', label: 'Near Mint (NM)', price: basePrice },
      { cond: 'EX', label: 'Excellent (EX)', price: Number((basePrice * 0.9).toFixed(2)) },
      { cond: 'GD', label: 'Good (GD)', price: Number((basePrice * 0.78).toFixed(2)) }
    ];
    const ownedInCol = getOwnedQtyForCard(c);
    const cardFormats = Array.isArray(c.formats) ? c.formats.map(f => String(f).toLowerCase()) : [];
    const formatsAll = ['standard', 'pioneer', 'modern', 'commander', 'legacy', 'pauper'];

    title.textContent = `${c.name} [${c.setCode}]`;
    body.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-4">
        <div class="mtg-card-frame">${buildCardImageHtml(c, 'normal', { eager: true, priority: 'high', progressive: true })}</div>
        <div class="space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h2 class="text-base font-bold text-main">${escapeHtml(c.name)}</h2>
              <div class="mono-num text-xs text-mut">${escapeHtml(c.typeLine || '')} · ${escapeHtml(c.rarity || '')}</div>
            </div>
            ${renderManaBadges(c.mana)}
          </div>
          <p class="oracle-text text-xs text-main p-2.5 rounded-[4px] bg-main border border-ui leading-relaxed">${formatOracleText(c.oracleText)}</p>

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
            <div class="flex items-center justify-between mb-1.5">
              <span class="mono-num text-[10px] uppercase font-bold text-mut">Valoración por estado · Añadir a Bandeja</span>
              <span class="mono-num text-[10px] text-acc font-semibold">${ownedInCol > 0 ? `Tienes ${ownedInCol} en colección` : '0 en tu colección'}</span>
            </div>
            <div class="divide-y divide-[var(--border)] border border-ui rounded-[4px]">
              ${gradeRows.map(g => `
                <div class="px-2.5 py-1.5 flex items-center justify-between text-xs bg-main">
                  <span class="font-medium text-main">${escapeHtml(g.label)}</span>
                  <div class="flex items-center gap-2">
                    <span class="mono-num font-bold text-main">${formatEur(g.price)}</span>
                    <button
                      data-action="add-cart-offer"
                      data-card-id="${Number(c.id)}"
                      data-cond="${escapeHtml(g.cond)}"
                      data-price="${Number(g.price || 0)}"
                      class="px-2 py-0.5 rounded-[3px] btn-acc mono-num text-[10px] cursor-pointer"
                    >+ Bandeja</button>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="flex flex-wrap gap-2 pt-1">
            <button type="button" data-action="add-deck" data-card-id="${Number(c.id)}" class="px-3 py-1.5 rounded-[4px] bg-alt border border-ui hover:border-[var(--accent)] mono-num text-xs font-medium text-main cursor-pointer">+ Añadir al mazo activo</button>
            <button type="button" data-action="add-inv-quick" data-card-id="${Number(c.id)}" data-cond="${escapeHtml(c.conditionGrade || 'NM')}" class="px-3 py-1.5 rounded-[4px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-xs font-medium text-main cursor-pointer">+ Añadir a colección</button>
            <button type="button" data-action="toggle-wishlist" data-card-id="${Number(c.id)}" data-from="modal" class="px-3 py-1.5 rounded-[4px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-xs font-medium text-main cursor-pointer">${inWish ? '★ En Deseados' : '☆ Añadir a Deseados'}</button>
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
  closeOverlayFocus(modal);
}

async function openCardPage(cardIdOrKey, opts = {}) {
  const view = document.getElementById('view-carta');
  const body = document.getElementById('card-page-body');
  const breadcrumb = document.getElementById('card-page-breadcrumb');
  const backBtn = document.getElementById('card-page-back-btn');
  if (!view || !body) return;

  if (activeModule !== 'carta') {
    cardPageOriginModule = MODULE_LABELS[activeModule] ? activeModule : 'mercado';
    cardPageOriginScrollY = window.scrollY || 0;
  }
  const originLabel = MODULE_LABELS[cardPageOriginModule] || 'Explorador';
  lastCardPageKey = cardIdOrKey;

  if (backBtn) {
    backBtn.textContent = `← Volver a ${originLabel}`;
  }

  document.querySelectorAll('.module-section').forEach(s => s.classList.add('hidden'));
  view.classList.remove('hidden');
  activeModule = 'carta';

  document.querySelectorAll('.nav-btn').forEach(btn => {
    const isAct = btn.getAttribute('data-nav') === cardPageOriginModule;
    btn.classList.toggle('active', isAct);
    if (isAct) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });

  if (!opts.preserveScroll) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (breadcrumb) breadcrumb.textContent = `${originLabel} / Cargando...`;
    body.innerHTML = renderCardPageSkeleton();
  }

  const seq = ++cardPageSeq;

  try {
    const { id: cardId } = await ensurePersistedCard(cardIdOrKey);
    const detail = await Api.cards.detail(cardId);
    if (seq !== cardPageSeq) return;

    const c = detail.card;
    registerTransientCard(c);
    const inWish = Boolean(detail.inWishlist);
    const basePrice = Number(c.priceEur || 0);
    const gradeRows = [
      { cond: 'NM', label: 'Near Mint (NM)', price: basePrice },
      { cond: 'EX', label: 'Excellent (EX)', price: Number((basePrice * 0.9).toFixed(2)) },
      { cond: 'GD', label: 'Good (GD)', price: Number((basePrice * 0.78).toFixed(2)) }
    ];
    const ownedInCol = getOwnedQtyForCard(c);
    const cardFormats = Array.isArray(c.formats) ? c.formats.map(f => String(f).toLowerCase()) : [];
    const formatsAll = ['standard', 'pioneer', 'modern', 'commander', 'legacy', 'pauper'];

    activeCardPageId = Number(c.id);
    if (breadcrumb) {
      breadcrumb.textContent = `${originLabel} / ${c.name || 'Carta'}`;
    }
    const wasTransientKey = String(cardIdOrKey || '').startsWith('tmp:');
    if (!opts.skipHash || wasTransientKey) {
      syncHashUrl(`#carta/${encodeURIComponent(c.id)}`, wasTransientKey);
    }

    const trend = Number(c.trend7d || 0);
    const isUp = trend >= 0;
    const trendCol = isUp ? 'var(--pos)' : 'var(--neg)';
    const trendArrow = isUp ? '▲' : '▼';
    const trendStr = `${isUp ? '+' : ''}${trend.toFixed(1)}%`;

    body.innerHTML = `
      <div class="card-page-grid">
        <div class="card-page-media space-y-3">
          <div class="mtg-card-frame">${buildCardImageHtml(c, 'normal', { eager: true, priority: 'high', progressive: true })}</div>
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="mono-num text-[10px] font-bold px-2 py-0.5 rounded-[4px] solid-badge">[${escapeHtml(c.setCode || 'MTG')}]</span>
            ${c.rarity ? `<span class="mono-num text-[10px] font-semibold px-2 py-0.5 rounded-[4px] solid-badge text-mut">${escapeHtml(c.rarity)}</span>` : ''}
            <span class="mono-num text-[10px] font-semibold px-2 py-0.5 rounded-[4px] solid-badge">${escapeHtml(c.conditionGrade || 'NM')}</span>
            ${c.foil ? '<span class="mono-num text-[10px] font-bold px-2 py-0.5 rounded-[4px] bg-acc-soft uppercase">FOIL</span>' : ''}
          </div>
        </div>

        <div class="space-y-5 min-w-0">
          <div class="space-y-2 pb-4 border-b border-ui">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="min-w-0">
                <h1 class="text-xl font-bold text-main leading-tight">${escapeHtml(c.name)}</h1>
                <div class="mono-num text-xs text-mut mt-1">${escapeHtml(c.typeLine || '—')}</div>
              </div>
              <div class="shrink-0 pt-0.5">${renderManaBadges(c.mana)}</div>
            </div>

            <div class="flex flex-wrap items-center gap-2.5 pt-2">
              <span class="mono-num text-2xl font-bold text-main">${formatEur(c.priceEur)}</span>
              <span class="mono-num text-xs font-bold px-2 py-0.5 rounded-[4px] solid-badge" style="color:${trendCol}">${trendArrow} ${trendStr} · 7D</span>
              <span class="mono-num text-[11px] px-2 py-0.5 rounded-[4px] ${ownedInCol > 0 ? 'bg-acc-soft font-semibold' : 'solid-badge text-mut'}">${ownedInCol > 0 ? `En tu colección: ${ownedInCol}` : 'No está en tu colección'}</span>
            </div>
          </div>

          <div class="p-3.5 rounded-[5px] bg-main border border-ui space-y-1.5">
            <div class="mono-num text-[10px] uppercase font-bold text-mut">Texto de reglas</div>
            <p class="oracle-text text-xs sm:text-[13px] text-main leading-relaxed">${formatOracleText(c.oracleText)}</p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button type="button" data-action="add-cart" data-card-id="${Number(c.id)}" class="px-3.5 py-2 rounded-[4px] btn-acc mono-num text-xs font-semibold cursor-pointer">+ Añadir a Bandeja</button>
            <button type="button" data-action="add-deck" data-card-id="${Number(c.id)}" class="px-3.5 py-2 rounded-[4px] bg-alt border border-ui hover:border-[var(--accent)] mono-num text-xs font-medium text-main cursor-pointer">+ Añadir al mazo</button>
            <button type="button" data-action="add-inv-quick" data-card-id="${Number(c.id)}" data-cond="${escapeHtml(c.conditionGrade || 'NM')}" class="px-3.5 py-2 rounded-[4px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-xs font-medium text-main cursor-pointer">+ Añadir a colección</button>
            <button type="button" data-action="toggle-wishlist" data-card-id="${Number(c.id)}" data-from="card-page" class="px-3.5 py-2 rounded-[4px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-xs font-medium text-main cursor-pointer">${inWish ? '★ En Deseados' : '☆ Añadir a Deseados'}</button>
          </div>

          <div class="space-y-2">
            <div class="mono-num text-[10px] uppercase font-bold text-mut">Legalidad por formato</div>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
              ${formatsAll.map(f => {
                const leg = cardFormats.includes(f);
                return `
                  <div class="px-2.5 py-1.5 rounded-[4px] border border-ui flex items-center justify-between mono-num text-[11px] uppercase" style="background-color:${leg ? 'var(--accent-soft)' : 'var(--bg)'}; color:${leg ? 'var(--accent)' : 'var(--muted)'};">
                    <span class="font-semibold">${f}</span>
                    <span>${leg ? 'Legal' : 'No'}</span>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <span class="mono-num text-[10px] uppercase font-bold text-mut">Referencia de Valor por Estado de Conservación</span>
              <span class="mono-num text-[10px] text-mut">Cotización EUR</span>
            </div>
            <div class="border border-ui rounded-[5px] overflow-hidden">
              <div class="table-scroll-wrap">
                <table class="data-table text-left" style="min-width: 400px;">
                  <thead>
                    <tr class="border-b border-ui bg-alt mono-num text-[10px] uppercase text-mut">
                      <th class="py-2 px-3 font-semibold">Estado</th>
                      <th class="py-2 px-3 font-semibold text-right">Valor Ref.</th>
                      <th class="py-2 px-3 font-semibold text-right">Bandeja</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-[var(--border)] bg-main">
                    ${gradeRows.map(g => `
                      <tr class="hover:bg-[var(--surface-2)]/60">
                        <td class="py-2 px-3 text-xs font-medium text-main">${escapeHtml(g.label)}</td>
                        <td class="py-2 px-3 mono-num text-xs font-bold text-main text-right">${formatEur(g.price)}</td>
                        <td class="py-2 px-3 text-right">
                          <button
                            type="button"
                            data-action="add-cart-offer"
                            data-card-id="${Number(c.id)}"
                            data-cond="${escapeHtml(g.cond)}"
                            data-price="${Number(g.price || 0)}"
                            class="px-2.5 py-1 rounded-[4px] btn-acc mono-num text-[10px] font-semibold cursor-pointer"
                          >+ Bandeja</button>
                        </td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div id="card-prints-section" class="mt-5 pt-4 border-t border-ui space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <span class="mono-num text-[10px] uppercase font-bold text-mut">Otras ediciones y artes disponibles</span>
          <span id="card-prints-count" class="mono-num text-[10px] text-mut">Buscando ediciones en Scryfall...</span>
        </div>
        <div id="card-prints-grid" class="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5"></div>
      </div>
    `;
    loadCardPrintsSection(c, seq);
  } catch (err) {
    if (seq !== cardPageSeq) return;
    if (breadcrumb) breadcrumb.textContent = `${originLabel} / Error`;
    body.innerHTML = renderErrorState(`Error al cargar la ficha de carta: ${err.message || 'Error desconocido'}`, 'retry-card-page');
  }
}

const cardPrintsCache = new Map();
let activeCardPrintsList = [];

async function loadCardPrintsSection(card, expectedSeq) {
  const grid = document.getElementById('card-prints-grid');
  const countEl = document.getElementById('card-prints-count');
  if (!grid || !card || !card.name) return;

  const key = card.name.trim().toLowerCase();
  const renderPrints = (prints) => {
    if (expectedSeq !== cardPageSeq) return;
    activeCardPrintsList = prints;
    if (!prints.length) {
      if (countEl) countEl.textContent = 'Sin otras ediciones';
      grid.innerHTML = '<div class="col-span-full mono-num text-[11px] text-mut py-2">Solo se encontró esta edición en papel.</div>';
      return;
    }
    if (countEl) countEl.textContent = `${prints.length} ${prints.length === 1 ? 'edición' : 'ediciones'}`;
    grid.innerHTML = prints.map((p, idx) => {
      const sameScry = card.scryfallId && p.scryfallId && String(card.scryfallId) === String(p.scryfallId);
      const sameImg = card.imageNormalUrl && p.imageNormalUrl && card.imageNormalUrl === p.imageNormalUrl;
      const isCurrent = Boolean(sameScry || sameImg);
      const imgHtml = p.imageSmallUrl || p.imageNormalUrl
        ? `<img src="${escapeHtml(p.imageSmallUrl || p.imageNormalUrl)}" alt="${escapeHtml(p.name)} [${escapeHtml(p.setCode)}]" loading="lazy" class="w-full h-full object-cover" />`
        : `<div class="w-full h-full flex items-center justify-center mono-num text-[10px] text-mut">${escapeHtml(p.setCode || 'MTG')}</div>`;
      return `
        <button
          type="button"
          data-action="select-card-print"
          data-print-idx="${idx}"
          aria-pressed="${isCurrent ? 'true' : 'false'}"
          title="Ver edición [${escapeHtml(p.setCode || 'MTG')}] · ${formatEur(p.priceEur)}"
          class="text-left p-1.5 rounded-[5px] border ${isCurrent ? 'border-[var(--accent)] bg-acc-soft' : 'border-ui bg-main hover:border-[var(--accent)]'} flex flex-col gap-1.5 transition cursor-pointer"
        >
          <div class="mtg-card-frame">${imgHtml}</div>
          <div class="flex items-center justify-between gap-1">
            <span class="mono-num text-[10px] font-bold ${isCurrent ? 'text-acc' : 'text-main'}">[${escapeHtml(p.setCode || 'MTG')}]</span>
            <span class="mono-num text-[10px] font-semibold text-main">${formatEur(p.priceEur)}</span>
          </div>
          <div class="mono-num text-[9px] text-mut truncate">${isCurrent ? 'Edición actual' : escapeHtml(p.rarity || '')}</div>
        </button>
      `;
    }).join('');
  };

  if (cardPrintsCache.has(key)) {
    renderPrints(cardPrintsCache.get(key));
    return;
  }

  try {
    const prints = await Api.scryfall.prints(card.name);
    const list = Array.isArray(prints) ? prints : [];
    cardPrintsCache.set(key, list);
    renderPrints(list);
  } catch (e) {
    if (expectedSeq !== cardPageSeq) return;
    if (countEl) countEl.textContent = 'No disponible';
    grid.innerHTML = '<div class="col-span-full mono-num text-[11px] text-mut py-2">No se pudieron consultar otras ediciones en Scryfall.</div>';
  }
}

async function selectCardPrint(idx) {
  const chosen = activeCardPrintsList[idx];
  if (!chosen) return;
  try {
    const imported = chosen.id ? chosen : await Api.scryfall.importCard(chosen);
    if (imported && imported.id) {
      await openCardPage(imported.id, { preserveScroll: true });
      showToast(`Edición cambiada a [${imported.setCode || chosen.setCode}].`, 'success');
    }
  } catch (err) {
    showToast(err.message || 'No se pudo cargar esa edición.', 'error');
  }
}

function closeCardPage() {
  const targetMod = MODULE_LABELS[cardPageOriginModule] ? cardPageOriginModule : 'mercado';
  const cardView = document.getElementById('view-carta');
  const targetView = document.getElementById(`view-${targetMod}`);
  if (cardView) cardView.classList.add('hidden');
  if (targetView) targetView.classList.remove('hidden');
  activeModule = targetMod;
  activeCardPageId = null;

  document.querySelectorAll('.nav-btn').forEach(btn => {
    const isAct = btn.getAttribute('data-nav') === targetMod;
    btn.classList.toggle('active', isAct);
    if (isAct) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });

  if (targetMod === 'coleccion') {
    renderPortfolioChart();
  }
  if (targetMod === 'mercado') {
    const q = searchQuery.trim();
    syncHashUrl(q ? `#mercado?q=${encodeURIComponent(q)}` : '#mercado', false);
  } else if (targetMod === 'mazos') {
    syncHashUrl(!deckHubOpen && activeDeckId ? `#mazos/${encodeURIComponent(activeDeckId)}` : '#mazos', false);
  } else if (targetMod === 'intercambios') {
    syncHashUrl('#intercambios', false);
  } else if (targetMod === 'coleccion') {
    syncHashUrl(collectionTab === 'wishlist' ? '#coleccion/deseados' : '#coleccion', false);
  } else if (targetMod === 'amigos') {
    syncHashUrl(activeFriendCollection && activeFriendCollection.user ? `#amigos/${encodeURIComponent(activeFriendCollection.user.userId)}` : '#amigos', false);
  }
  window.scrollTo(0, cardPageOriginScrollY);
}

async function quickAddCardToInventory(cardIdOrKey, conditionGrade = 'NM') {
  if (!requireLoggedIn('Inicia sesión para añadir cartas a tu colección.')) return;
  try {
    const { id: cardId, card } = await ensurePersistedCard(cardIdOrKey);
    const cond = conditionGrade || card?.conditionGrade || 'NM';
    inventoryData = normalizeInventoryResponse(await Api.inventory.add(cardId, 1, cond));
    renderInventoryModule();
    if (decks.length) await loadDecks();
    showToast(`Añadida 1x ${card?.name || 'carta'} (${cond}) a Mi Colección.`, 'success');
  } catch (err) {
    showToast(err.message || 'No se pudo añadir a Mi Colección.', 'error');
  }
}

async function toggleWishlist(cardId, from = 'modal') {
  if (!requireLoggedIn('Inicia sesión para gestionar tu lista de deseados.')) return;
  try {
    const res = await Api.wishlist.toggle(cardId);
    showToast(res.inWishlist ? 'Añadida a tu lista de deseados.' : 'Quitada de tu lista de deseados.', 'success');
    if (res.wishlistCount !== undefined) {
      inventoryData.kpis.wishlistCount = res.wishlistCount;
      const wishEl = document.getElementById('kpi-wish-count');
      if (wishEl) wishEl.textContent = String(res.wishlistCount);
      const tabWishEl = document.getElementById('coltab-wish-count');
      if (tabWishEl) tabWishEl.textContent = String(res.wishlistCount);
    }
    if (from === 'modal') {
      await openCardDetailModal(cardId);
    }
    const cardPageEl = document.getElementById('view-carta');
    const isCardPageOpenForCard = cardPageEl && !cardPageEl.classList.contains('hidden') &&
      (from === 'card-page' || (activeCardPageId !== null && String(activeCardPageId) === String(cardId)));
    if (isCardPageOpenForCard) {
      await openCardPage(cardId, { preserveScroll: true });
    }
    if (activeModule === 'coleccion' && collectionTab === 'wishlist') {
      await loadWishlistCards();
    }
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
  const wasOpen = isOverlayOpen(modal);
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  openOverlayFocus(modal, wasOpen, input);

  if (input.value) {
    runScryfallSearch();
  }
}

function closeScryfallModal() {
  const modal = document.getElementById('scryfall-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  closeOverlayFocus(modal);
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
  container.innerHTML = renderScryfallSkeleton(8);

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
                  <button data-action="import-scryfall" data-idx="${idx}" data-target="deck" class="w-full py-1 rounded-[4px] btn-acc mono-num text-[10px] font-semibold cursor-pointer">+ Importar al mazo</button>
                ` : scryfallContext === 'inventory' ? `
                  <button data-action="import-scryfall" data-idx="${idx}" data-target="inventory" class="w-full py-1 rounded-[4px] btn-acc mono-num text-[10px] font-semibold cursor-pointer">+ Importar a colección</button>
                ` : `
                  <button data-action="import-scryfall" data-idx="${idx}" data-target="catalog" class="w-full py-1 rounded-[4px] btn-acc mono-num text-[10px] font-semibold cursor-pointer">+ Importar al catálogo</button>
                `}
                <div class="grid grid-cols-2 gap-1">
                  <button data-action="import-scryfall" data-idx="${idx}" data-target="cart" class="py-1 rounded-[4px] bg-alt border border-ui hover:border-[var(--accent)] mono-num text-[10px] text-main cursor-pointer">+ Bandeja</button>
                  <button data-action="import-scryfall" data-idx="${idx}" data-target="${scryfallContext === 'deck' ? 'inventory' : 'deck'}" class="py-1 rounded-[4px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-[10px] text-main cursor-pointer">${scryfallContext === 'deck' ? '+ Col.' : '+ Mazo'}</button>
                </div>
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  } catch (err) {
    container.innerHTML = renderErrorState(`Error al consultar Scryfall: ${err.message || 'Error de red'}`, 'retry-scryfall');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Buscar';
  }
}

async function importScryfallCard(idx, targetAction = 'catalog') {
  const cardDto = scryfallResults[idx];
  if (!cardDto) return;
  if (!requireLoggedIn('Inicia sesión o regístrate para importar cartas de Scryfall.')) return;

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
      const rawPrice = document.getElementById('inv-add-price')?.value?.trim() || '';
      const unitPrice = rawPrice !== '' && !Number.isNaN(Number(rawPrice)) && Number(rawPrice) >= 0 ? Number(rawPrice) : null;
      inventoryData = normalizeInventoryResponse(await Api.inventory.add(saved.id, qty, cond, unitPrice));
      renderInventoryModule();
      showToast(`Importada y añadida a Mi Colección: ${saved.name}`, 'success');
      closeScryfallModal();
    } else if (targetAction === 'cart') {
      await addToCart(saved.id, {
        seller: 'Colección',
        conditionGrade: saved.conditionGrade || 'NM',
        unitPrice: saved.priceEur
      });
    } else {
      showToast(`Importada al catálogo local: ${saved.name} [${saved.setCode}]`, 'success');
    }
  } catch (err) {
    showToast(err.message || 'No se pudo importar la carta.', 'error');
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
  if (typeof toggleHandSimulator === 'function') toggleHandSimulator(false);
  currentHandPool = [];
  currentHandShown = [];
  activeDeckId = deckId;
  deckHubOpen = false;
  saveUserPrefs();
  if (activeModule === 'mazos') {
    syncHashUrl(`#mazos/${encodeURIComponent(deckId)}`, false);
  }
  renderDeckModule();
  if (activeModule === 'intercambios') renderTradeWorkbench();
}

function showDecksHub() {
  if (typeof toggleHandSimulator === 'function') toggleHandSimulator(false);
  currentHandPool = [];
  currentHandShown = [];
  deckHubOpen = true;
  if (activeModule === 'mazos') {
    syncHashUrl('#mazos', false);
  }
  renderDeckModule();
}

function isSafeHttpUrl(url) {
  const raw = String(url || '').trim();
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch (e) {
    return false;
  }
}

function resolveDeckCoverInfo(deck) {
  if (!deck) return { url: '', label: 'Sin portada' };
  if (deck.coverImageUrl && isSafeHttpUrl(deck.coverImageUrl)) {
    return { url: deck.coverImageUrl.trim(), label: 'Portada personalizada' };
  }
  const all = flattenDeckCards(deck);
  if (!all.length) return { url: '', label: 'Mazo vacío' };

  const cmd = all.find(c => String(c.category || c.groupTitle || '').toLowerCase() === 'commander' && (c.imageNormalUrl || c.imageSmallUrl));
  if (cmd) {
    return { url: cmd.imageNormalUrl || cmd.imageSmallUrl, label: `Comandante · ${cmd.name}` };
  }

  const withImg = all.filter(c => c.imageNormalUrl || c.imageSmallUrl);
  if (!withImg.length) return { url: '', label: 'Sin imagen' };

  const nonLands = withImg.filter(c => !String(c.typeLine || '').toLowerCase().includes('land'));
  const pool = nonLands.length ? nonLands : withImg;
  const seed = Math.abs(Number(deck.id || 1) * 2654435761) % pool.length;
  const picked = pool[seed] || pool[0];
  return { url: picked.imageNormalUrl || picked.imageSmallUrl, label: picked.name };
}

function renderDecksHub() {
  const grid = document.getElementById('decks-hub-grid');
  const countEl = document.getElementById('decks-hub-count');
  if (!grid) return;
  if (countEl) countEl.textContent = `${decks.length} ${decks.length === 1 ? 'mazo' : 'mazos'}`;

  const cardsHtml = decks.map(d => {
    const all = flattenDeckCards(d);
    const totalCards = all.reduce((s, c) => s + Number(c.quantity || 0), 0);
    const targetSize = d.format === 'Commander' ? 100 : 60;
    const totalVal = all.reduce((s, c) => s + Number(c.priceEur || 0) * Number(c.quantity || 0), 0);
    const ownedCopies = all.reduce((s, c) => s + Math.min(Number(c.quantity || 0), Number(c.ownedQty || 0)), 0);

    const colorSet = new Set();
    all.forEach(c => {
      (c.mana || []).forEach(sym => {
        const up = String(sym).toUpperCase();
        ['W', 'U', 'B', 'R', 'G'].forEach(col => { if (up.includes(col)) colorSet.add(col); });
      });
    });
    const colorPips = ['W', 'U', 'B', 'R', 'G']
      .filter(c => colorSet.has(c))
      .map(c => `<span class="mana-pip mana-${c}">${c}</span>`)
      .join('');

    const cover = resolveDeckCoverInfo(d);
    const coverHtml = cover.url
      ? `<img src="${escapeHtml(cover.url)}" alt="${escapeHtml(d.name)}" loading="lazy" />`
      : `<div class="w-full h-full flex items-center justify-center mono-num text-xs text-mut">${escapeHtml(d.format || 'MTG')}</div>`;

    return `
      <article class="deck-box-card flex flex-col">
        <div data-action="open-deck-box" data-deck-id="${escapeHtml(d.id)}" class="deck-box-cover cursor-pointer">
          ${coverHtml}
          <div class="deck-box-cover-overlay"></div>
          <div class="absolute top-2 left-2 right-2 flex items-center justify-between gap-1.5">
            <span class="mono-num text-[10px] font-bold uppercase px-2 py-0.5 rounded-[4px] bg-black/70 text-white border border-white/15">${escapeHtml(d.format || 'Commander')}</span>
            <div class="flex items-center gap-0.5">${colorPips}</div>
          </div>
          <div class="absolute bottom-2 left-2.5 right-2.5">
            <h2 class="text-sm font-bold text-white leading-tight truncate drop-shadow">${escapeHtml(d.name)}</h2>
            <div class="mono-num text-[10px] text-white/80 truncate">${escapeHtml(cover.label)}</div>
          </div>
        </div>
        <div class="p-3 space-y-2.5 flex-1 flex flex-col justify-between bg-surf">
          <div class="flex items-center justify-between mono-num text-[11px]">
            <span class="text-main font-semibold">${totalCards}/${targetSize} cartas</span>
            <span class="font-bold text-acc">${formatEur(totalVal)}</span>
          </div>
          <div class="flex items-center justify-between mono-num text-[10px] text-mut">
            <span>${ownedCopies}/${totalCards} en colección</span>
            <span>${totalCards < targetSize ? `Incompleto (${totalCards}/${targetSize})` : (totalCards - ownedCopies === 0 && totalCards > 0 ? '✓ Completo' : `Faltan ${Math.max(0, totalCards - ownedCopies)} en colección`)}</span>
          </div>
          <div class="pt-2 border-t border-ui flex items-center justify-between gap-1.5">
            <button type="button" data-action="open-deck-box" data-deck-id="${escapeHtml(d.id)}" class="flex-1 py-1.5 rounded-[4px] btn-acc mono-num text-[11px] font-semibold cursor-pointer">Abrir mazo</button>
            <button type="button" data-action="open-edit-deck-modal" data-deck-id="${escapeHtml(d.id)}" title="Editar nombre, formato y portada" class="px-2.5 py-1.5 rounded-[4px] bg-alt border border-ui hover:border-[var(--accent)] mono-num text-[11px] text-main cursor-pointer">✎</button>
            ${decks.length > 1 ? `<button type="button" data-action="delete-deck-box" data-deck-id="${escapeHtml(d.id)}" title="Eliminar mazo" class="px-2.5 py-1.5 rounded-[4px] bg-main border border-ui hover:border-[var(--neg)] mono-num text-[11px] text-mut hover:text-[var(--neg)] cursor-pointer">×</button>` : ''}
          </div>
        </div>
      </article>
    `;
  }).join('');

  const addBox = `
    <button type="button" onclick="openNewDeckModal()" class="deck-box-card min-h-[230px] border-dashed flex flex-col items-center justify-center gap-2 p-6 text-center hover:bg-alt cursor-pointer">
      <span class="w-10 h-10 rounded-full bg-acc-soft text-acc flex items-center justify-center text-xl font-bold">+</span>
      <span class="text-xs font-bold text-main">Crear nuevo mazo</span>
      <span class="mono-num text-[10px] text-mut">Commander, Modern, Standard, Pioneer, Legacy o Pauper</span>
    </button>
  `;

  grid.innerHTML = cardsHtml + addBox;
}

function openEditDeckModal(deckId) {
  const targetId = deckId || activeDeckId;
  const deck = decks.find(d => String(d.id) === String(targetId)) || getActiveDeck();
  const modal = document.getElementById('edit-deck-modal');
  if (!deck || !modal) return;

  editDeckModalId = deck.id;
  document.getElementById('edit-deck-name-input').value = deck.name || '';
  document.getElementById('edit-deck-format-select').value = deck.format || 'Commander';
  document.getElementById('edit-deck-cover-input').value = deck.coverImageUrl || '';
  updateEditDeckCoverPreview(deck.coverImageUrl || '', deck);

  const picker = document.getElementById('edit-deck-cover-picker');
  if (picker) {
    const cardsWithImg = flattenDeckCards(deck).filter(c => c.imageNormalUrl || c.imageSmallUrl);
    if (!cardsWithImg.length) {
      picker.innerHTML = '<div class="col-span-full py-3 text-center mono-num text-[10px] text-mut">Añade cartas al mazo para elegir su arte como portada.</div>';
    } else {
      picker.innerHTML = cardsWithImg.slice(0, 60).map(c => {
        const img = c.imageNormalUrl || c.imageSmallUrl;
        const thumb = c.imageSmallUrl || c.imageNormalUrl;
        return `
          <button type="button" data-action="pick-edit-deck-cover" data-cover-url="${escapeHtml(img)}" title="Usar arte de ${escapeHtml(c.name)}" class="p-1 rounded-[4px] border border-ui hover:border-[var(--accent)] bg-surf cursor-pointer flex flex-col gap-1">
            <div class="mtg-card-frame"><img src="${escapeHtml(thumb)}" alt="${escapeHtml(c.name)}" loading="lazy" class="w-full h-full object-cover" /></div>
            <span class="mono-num text-[9px] text-main truncate w-full text-left">${escapeHtml(c.name)}</span>
          </button>
        `;
      }).join('');
    }
  }

  const wasClosed = modal.classList.contains('hidden');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  if (wasClosed) openOverlayFocus(modal);
}

function updateEditDeckCoverPreview(rawUrl, deckOverride) {
  const preview = document.getElementById('edit-deck-cover-preview');
  if (!preview) return;
  const deck = deckOverride || decks.find(d => String(d.id) === String(editDeckModalId));
  const trimmed = String(rawUrl || '').trim();
  const hasValidCustom = trimmed && isSafeHttpUrl(trimmed);
  if (trimmed && !hasValidCustom) {
    preview.innerHTML = '<div class="w-full h-full flex items-center justify-center mono-num text-[11px] px-3 text-center" style="color:var(--neg);">URL no válida: usa http:// o https://</div>';
    return;
  }
  const effectiveUrl = hasValidCustom ? trimmed : (deck ? resolveDeckCoverInfo({ ...deck, coverImageUrl: null }).url : '');
  preview.innerHTML = effectiveUrl
    ? `<img src="${escapeHtml(effectiveUrl)}" alt="Vista previa de portada" /><div class="deck-box-cover-overlay"></div><span class="absolute bottom-1.5 left-2 mono-num text-[10px] text-white/90">${hasValidCustom ? 'Portada personalizada' : 'Portada automática'}</span>`
    : '<div class="w-full h-full flex items-center justify-center mono-num text-[11px] text-mut">Sin imagen de portada</div>';
}

function closeEditDeckModal() {
  const modal = document.getElementById('edit-deck-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  editDeckModalId = null;
  closeOverlayFocus(modal);
}

async function submitEditDeck() {
  const deck = decks.find(d => String(d.id) === String(editDeckModalId));
  if (!deck) return;
  const name = (document.getElementById('edit-deck-name-input')?.value || '').trim();
  const format = document.getElementById('edit-deck-format-select')?.value || deck.format;
  const coverUrl = (document.getElementById('edit-deck-cover-input')?.value || '').trim();
  if (!name) {
    showToast('El nombre del mazo no puede estar vacío.', 'error');
    return;
  }
  if (coverUrl && !isSafeHttpUrl(coverUrl)) {
    showToast('La URL de portada debe empezar por http:// o https://', 'error');
    return;
  }
  try {
    const updated = await Api.decks.update(deck.id, name, format, coverUrl);
    replaceDeckInState(updated);
    closeEditDeckModal();
    renderDeckModule();
    showToast(`Mazo "${updated.name}" actualizado.`, 'success');
  } catch (err) {
    showToast(err.message || 'No se pudo actualizar el mazo.', 'error');
  }
}

function startDeckInlineRename() {
  const deck = getActiveDeck();
  if (!deck) return;
  const titleEl = document.getElementById('deck-title-line');
  const btnEl = document.getElementById('deck-rename-btn');
  const formEl = document.getElementById('deck-rename-form');
  const inputEl = document.getElementById('deck-rename-input');
  if (!formEl || !inputEl) return;
  if (titleEl) titleEl.classList.add('hidden');
  if (btnEl) btnEl.classList.add('hidden');
  formEl.classList.remove('hidden');
  inputEl.value = deck.name || '';
  inputEl.focus();
  inputEl.select();
}

function cancelDeckInlineRename() {
  const titleEl = document.getElementById('deck-title-line');
  const btnEl = document.getElementById('deck-rename-btn');
  const formEl = document.getElementById('deck-rename-form');
  if (formEl) formEl.classList.add('hidden');
  if (titleEl) titleEl.classList.remove('hidden');
  if (btnEl) btnEl.classList.remove('hidden');
}

async function saveDeckInlineRename() {
  const deck = getActiveDeck();
  const inputEl = document.getElementById('deck-rename-input');
  if (!deck || !inputEl) return;
  const newName = inputEl.value.trim();
  if (!newName) {
    showToast('El nombre del mazo no puede estar vacío.', 'error');
    inputEl.focus();
    return;
  }
  if (newName === deck.name) {
    cancelDeckInlineRename();
    return;
  }
  try {
    const updated = await Api.decks.update(deck.id, newName, deck.format);
    replaceDeckInState(updated);
    cancelDeckInlineRename();
    renderDeckModule();
    showToast(`Mazo renombrado a "${updated.name}".`, 'success');
  } catch (err) {
    showToast(err.message || 'No se pudo renombrar el mazo.', 'error');
  }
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
  const nameInput = document.getElementById('new-deck-name');
  nameInput.value = '';
  document.getElementById('new-deck-format').value = 'Commander';
  const modal = document.getElementById('new-deck-modal');
  const wasOpen = isOverlayOpen(modal);
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  openOverlayFocus(modal, wasOpen, nameInput);
}

function closeNewDeckModal() {
  const modal = document.getElementById('new-deck-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  closeOverlayFocus(modal);
}

async function createNewDeck() {
  const name = document.getElementById('new-deck-name').value.trim();
  const format = document.getElementById('new-deck-format').value;
  if (!name) {
    showToast('Escribe un nombre para el nuevo mazo.');
    return;
  }

  const btn = document.getElementById('create-deck-submit-btn');
  await withButtonLock(btn, 'Creando...', async () => {
    try {
      const created = await Api.decks.create(name, format);
      decks.push(created);
      activeDeckId = created.id;
      deckHubOpen = false;
      saveUserPrefs();
      syncHashUrl(`#mazos/${encodeURIComponent(created.id)}`, false);
      closeNewDeckModal();
      renderDeckModule();
      showToast(`Mazo "${created.name}" (${created.format}) creado.`, 'success');
    } catch (err) {
      showToast(err.message || 'No se pudo crear el mazo.', 'error');
    }
  });
}

async function deleteActiveDeck(targetDeckId) {
  if (decks.length <= 1) {
    showToast('Debes mantener al menos un mazo.');
    return;
  }
  const deck = targetDeckId !== undefined && targetDeckId !== null
    ? decks.find(d => String(d.id) === String(targetDeckId))
    : getActiveDeck();
  if (!deck) return;

  const confirmed = await openConfirmModal({
    title: 'Eliminar mazo',
    message: `¿Eliminar el mazo "${deck.name}"? Esta acción no se puede deshacer.`,
    confirmLabel: 'Eliminar',
    danger: true
  });
  if (!confirmed) return;

  try {
    await Api.decks.remove(deck.id);
    decks = decks.filter(d => String(d.id) !== String(deck.id));
    if (String(activeDeckId) === String(deck.id) || !decks.some(d => String(d.id) === String(activeDeckId))) {
      activeDeckId = decks[0]?.id ?? null;
    }
    saveUserPrefs();
    if (activeModule === 'mazos') {
      syncHashUrl(!deckHubOpen && activeDeckId ? `#mazos/${encodeURIComponent(activeDeckId)}` : '#mazos', true);
    }
    renderDeckModule();
    showToast(`Mazo "${deck.name}" eliminado.`, 'success');
  } catch (err) {
    showToast(err.message || 'No se pudo eliminar el mazo.', 'error');
  }
}

function closeAllLiveSearchDropdowns() {
  let closedAny = false;
  document.querySelectorAll('.live-search-dropdown').forEach(el => {
    if (!el.classList.contains('hidden')) closedAny = true;
    el.classList.add('hidden');
  });
  const deckInp = document.getElementById('deck-card-search-input');
  const invInp = document.getElementById('inv-card-search-input');
  if (deckInp) {
    deckInp.setAttribute('aria-expanded', 'false');
    deckInp.removeAttribute('aria-activedescendant');
  }
  if (invInp) {
    invInp.setAttribute('aria-expanded', 'false');
    invInp.removeAttribute('aria-activedescendant');
  }
  liveSearchActiveIndex.deck = -1;
  liveSearchActiveIndex.inv = -1;
  return closedAny;
}

function isAnyLiveSearchDropdownOpen() {
  return Array.from(document.querySelectorAll('.live-search-dropdown')).some(el => !el.classList.contains('hidden'));
}

function renderLiveSearchDropdown(container, cards, actionName, kind) {
  if (!container) return;
  const inputEl = document.getElementById(kind === 'deck' ? 'deck-card-search-input' : 'inv-card-search-input');
  liveSearchActiveIndex[kind] = -1;
  if (inputEl) {
    inputEl.setAttribute('aria-expanded', 'true');
    inputEl.removeAttribute('aria-activedescendant');
  }

  if (!Array.isArray(cards) || !cards.length) {
    container.innerHTML = `<div class="px-3 py-2.5 text-center mono-num text-[11px] text-mut">Sin resultados</div>`;
    container.classList.remove('hidden');
    return;
  }

  container.innerHTML = cards.map((c, idx) => {
    const cardKey = registerTransientCard(c);
    const optId = `${kind}-live-opt-${idx}`;
    return `
      <button id="${optId}" type="button" role="option" aria-selected="false" data-action="${escapeHtml(actionName)}" data-card-key="${escapeHtml(cardKey)}" class="live-search-item">
        <div class="flex items-center gap-2 min-w-0">
          <div class="live-search-thumb">${buildCardImageHtml(c, 'small')}</div>
          <div class="min-w-0">
            <div class="text-xs font-semibold text-main truncate">${escapeHtml(c.name)}</div>
            <div class="mono-num text-[10px] text-mut truncate">[${escapeHtml(c.setCode || 'MTG')}]${c.id == null ? ' · Scryfall' : ''}</div>
          </div>
        </div>
        <span class="mono-num text-[11px] font-bold text-acc shrink-0">${formatEur(c.priceEur)}</span>
      </button>
    `;
  }).join('');
  container.classList.remove('hidden');
}

function handleLiveSearchKeydown(e, kind) {
  const resultsEl = document.getElementById(kind === 'deck' ? 'deck-card-search-results' : 'inv-card-search-results');
  const inputEl = document.getElementById(kind === 'deck' ? 'deck-card-search-input' : 'inv-card-search-input');
  if (!resultsEl || resultsEl.classList.contains('hidden')) return;

  const options = Array.from(resultsEl.querySelectorAll('.live-search-item[role="option"]'));
  if (!options.length) return;

  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const delta = e.key === 'ArrowDown' ? 1 : -1;
    let next = liveSearchActiveIndex[kind] + delta;
    if (next < 0) next = options.length - 1;
    if (next >= options.length) next = 0;
    liveSearchActiveIndex[kind] = next;
    options.forEach((opt, i) => {
      const sel = i === next;
      opt.classList.toggle('is-selected', sel);
      opt.setAttribute('aria-selected', sel ? 'true' : 'false');
    });
    const activeOpt = options[next];
    if (activeOpt) {
      if (inputEl) inputEl.setAttribute('aria-activedescendant', activeOpt.id);
      activeOpt.scrollIntoView({ block: 'nearest' });
    }
  } else if (e.key === 'Enter') {
    const idx = liveSearchActiveIndex[kind] >= 0 ? liveSearchActiveIndex[kind] : 0;
    const chosen = options[idx];
    if (chosen) {
      e.preventDefault();
      const key = chosen.dataset.cardKey || '';
      if (kind === 'deck') pickDeckAutocompleteCard(key);
      else pickInvAutocompleteCard(key);
    }
  }
}

function handleDeckCardSearchInput(rawVal) {
  const q = String(rawVal || '').trim();
  const resultsEl = document.getElementById('deck-card-search-results');
  const inputEl = document.getElementById('deck-card-search-input');
  clearTimeout(deckSearchDebounceTimer);
  if (liveSearchAborts.deck) {
    liveSearchAborts.deck.abort();
    liveSearchAborts.deck = null;
  }

  if (q.length < 2) {
    if (resultsEl) {
      resultsEl.innerHTML = '';
      resultsEl.classList.add('hidden');
    }
    if (inputEl) inputEl.setAttribute('aria-expanded', 'false');
    return;
  }

  deckSearchDebounceTimer = setTimeout(async () => {
    const seq = ++deckSearchSeq;
    if (resultsEl) {
      resultsEl.innerHTML = `<div class="px-3 py-2 text-center mono-num text-[10px] text-mut">Buscando...</div>`;
      resultsEl.classList.remove('hidden');
    }
    try {
      liveSearchAborts.deck = new AbortController();
      const list = await Api.cards.list({ q, limit: 10, fallbackScryfall: true }, { signal: liveSearchAborts.deck.signal });
      if (seq !== deckSearchSeq) return;
      renderLiveSearchDropdown(resultsEl, Array.isArray(list) ? list : [], 'deck-autocomplete-pick', 'deck');
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      if (seq !== deckSearchSeq) return;
      if (resultsEl) {
        resultsEl.innerHTML = `<div class="px-3 py-2 text-center mono-num text-[10px]" style="color:var(--neg);">Error al buscar cartas</div>`;
        resultsEl.classList.remove('hidden');
      }
    }
  }, 220);
}

async function pickDeckAutocompleteCard(cardKey) {
  const input = document.getElementById('deck-card-search-input');
  closeAllLiveSearchDropdowns();
  if (input) input.value = '';
  if (!cardKey) return;
  await addCardToActiveDeck(cardKey);
}

function handleInvCardSearchInput(rawVal) {
  invSelectedCardKey = '';
  const hiddenEl = document.getElementById('inv-selected-card-key');
  if (hiddenEl) hiddenEl.value = '';

  const q = String(rawVal || '').trim();
  const resultsEl = document.getElementById('inv-card-search-results');
  const inputEl = document.getElementById('inv-card-search-input');
  clearTimeout(invSearchDebounceTimer);
  if (liveSearchAborts.inv) {
    liveSearchAborts.inv.abort();
    liveSearchAborts.inv = null;
  }

  if (q.length < 2) {
    if (resultsEl) {
      resultsEl.innerHTML = '';
      resultsEl.classList.add('hidden');
    }
    if (inputEl) inputEl.setAttribute('aria-expanded', 'false');
    return;
  }

  invSearchDebounceTimer = setTimeout(async () => {
    const seq = ++invSearchSeq;
    if (resultsEl) {
      resultsEl.innerHTML = `<div class="px-3 py-2 text-center mono-num text-[10px] text-mut">Buscando...</div>`;
      resultsEl.classList.remove('hidden');
    }
    try {
      liveSearchAborts.inv = new AbortController();
      const list = await Api.cards.list({ q, limit: 10, fallbackScryfall: true }, { signal: liveSearchAborts.inv.signal });
      if (seq !== invSearchSeq) return;
      renderLiveSearchDropdown(resultsEl, Array.isArray(list) ? list : [], 'inv-autocomplete-pick', 'inv');
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      if (seq !== invSearchSeq) return;
      if (resultsEl) {
        resultsEl.innerHTML = `<div class="px-3 py-2 text-center mono-num text-[10px]" style="color:var(--neg);">Error al buscar cartas</div>`;
        resultsEl.classList.remove('hidden');
      }
    }
  }, 220);
}

function pickInvAutocompleteCard(cardKey) {
  const card = findCardByKey(cardKey);
  const input = document.getElementById('inv-card-search-input');
  const hiddenEl = document.getElementById('inv-selected-card-key');

  invSelectedCardKey = cardKey || '';
  if (hiddenEl) hiddenEl.value = invSelectedCardKey;
  if (input && card) {
    input.value = `${card.name} [${card.setCode || 'MTG'}]`;
  }
  closeAllLiveSearchDropdowns();
}

function flattenDeckCards(deck) {
  if (!deck || !Array.isArray(deck.groups)) return [];
  const out = [];
  deck.groups.forEach((grp, gIdx) => {
    (grp.cards || []).forEach((c, cIdx) => {
      out.push({ ...c, groupTitle: grp.title, gIdx, cIdx });
    });
  });
  return out;
}

const deckTokensCache = new Map();
let deckTokensSeq = 0;

function getDeckTokensCacheKey(deck) {
  const ids = flattenDeckCards(deck).map(c => `${c.cardId}:${c.quantity}`).sort().join(',');
  return `${deck.id}|${ids}`;
}

function setDeckViewMode(mode) {
  deckViewMode = ['list', 'spoiler', 'tokens'].includes(mode) ? mode : 'list';
  saveUserPrefs();
  renderDeckModule();
}

function setDeckGroupBy(mode) {
  deckGroupBy = ['category', 'type', 'cmc', 'color', 'price'].includes(mode) ? mode : 'category';
  saveUserPrefs();
  renderDeckModule();
}

function buildDisplayDeckGroups(deck, allCards) {
  if (deckGroupBy === 'category') {
    const map = new Map();
    allCards.forEach(c => {
      const cat = (c.category || c.groupTitle || 'Otros').trim();
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat).push(c);
    });
    const weight = (k) => {
      const low = k.toLowerCase();
      if (low === 'commander') return 0;
      if (low === 'tierras' || low === 'lands' || low === 'land') return 90;
      return 10;
    };
    return Array.from(map.entries())
      .sort((a, b) => (weight(a[0]) - weight(b[0])) || a[0].localeCompare(b[0], 'es'))
      .map(([title, cards]) => ({ title, cards }));
  }

  if (deckGroupBy === 'type') {
    const order = ['Commander', 'Criaturas', 'Planeswalkers', 'Instantáneos', 'Conjuros', 'Artefactos', 'Encantamientos', 'Tierras', 'Otros'];
    const map = new Map();
    allCards.forEach(c => {
      const catLow = String(c.category || '').toLowerCase();
      const tl = String(c.typeLine || '').toLowerCase();
      let bucket = 'Otros';
      if (catLow === 'commander') bucket = 'Commander';
      else if (tl.includes('land')) bucket = 'Tierras';
      else if (tl.includes('creature')) bucket = 'Criaturas';
      else if (tl.includes('planeswalker')) bucket = 'Planeswalkers';
      else if (tl.includes('instant')) bucket = 'Instantáneos';
      else if (tl.includes('sorcery')) bucket = 'Conjuros';
      else if (tl.includes('artifact')) bucket = 'Artefactos';
      else if (tl.includes('enchantment')) bucket = 'Encantamientos';
      if (!map.has(bucket)) map.set(bucket, []);
      map.get(bucket).push(c);
    });
    return order.filter(k => map.has(k)).map(title => ({ title, cards: map.get(title) }));
  }

  if (deckGroupBy === 'cmc') {
    const order = ['Commander', 'CMC 0', 'CMC 1', 'CMC 2', 'CMC 3', 'CMC 4', 'CMC 5', 'CMC 6+', 'Tierras'];
    const map = new Map();
    allCards.forEach(c => {
      const catLow = String(c.category || '').toLowerCase();
      const tl = String(c.typeLine || '').toLowerCase();
      let bucket;
      if (catLow === 'commander') bucket = 'Commander';
      else if (tl.includes('land')) bucket = 'Tierras';
      else {
        const cmc = Math.floor(Number(c.cmc || 0));
        bucket = cmc >= 6 ? 'CMC 6+' : `CMC ${Math.max(0, cmc)}`;
      }
      if (!map.has(bucket)) map.set(bucket, []);
      map.get(bucket).push(c);
    });
    return order.filter(k => map.has(k)).map(title => ({ title, cards: map.get(title) }));
  }

  if (deckGroupBy === 'color') {
    const order = ['Commander', 'Blanco (W)', 'Azul (U)', 'Negro (B)', 'Rojo (R)', 'Verde (G)', 'Multicolor', 'Incoloro', 'Tierras'];
    const labels = { W: 'Blanco (W)', U: 'Azul (U)', B: 'Negro (B)', R: 'Rojo (R)', G: 'Verde (G)' };
    const map = new Map();
    allCards.forEach(c => {
      const catLow = String(c.category || '').toLowerCase();
      const tl = String(c.typeLine || '').toLowerCase();
      let bucket;
      if (catLow === 'commander') bucket = 'Commander';
      else if (tl.includes('land')) bucket = 'Tierras';
      else {
        const found = new Set();
        (c.mana || []).forEach(sym => {
          const s = String(sym).toUpperCase();
          ['W', 'U', 'B', 'R', 'G'].forEach(col => { if (s.includes(col)) found.add(col); });
        });
        if (found.size === 0) bucket = 'Incoloro';
        else if (found.size > 1) bucket = 'Multicolor';
        else bucket = labels[Array.from(found)[0]];
      }
      if (!map.has(bucket)) map.set(bucket, []);
      map.get(bucket).push(c);
    });
    return order.filter(k => map.has(k)).map(title => ({ title, cards: map.get(title) }));
  }

  // price
  const order = ['Commander', '€20+', '€5 – €20', '€1 – €5', '< €1'];
  const map = new Map();
  allCards.forEach(c => {
    const catLow = String(c.category || '').toLowerCase();
    const p = Number(c.priceEur || 0);
    let bucket;
    if (catLow === 'commander') bucket = 'Commander';
    else if (p >= 20) bucket = '€20+';
    else if (p >= 5) bucket = '€5 – €20';
    else if (p >= 1) bucket = '€1 – €5';
    else bucket = '< €1';
    if (!map.has(bucket)) map.set(bucket, []);
    map.get(bucket).push(c);
  });
  return order.filter(k => map.has(k)).map(title => ({ title, cards: map.get(title) }));
}

async function handleDeckInspectorCategoryChange(value) {
  const customWrap = document.getElementById('deck-insp-custom-cat-wrap');
  const customInput = document.getElementById('deck-insp-custom-cat-input');
  if (value === '__custom__') {
    if (customWrap) customWrap.classList.remove('hidden');
    if (customInput) {
      customInput.value = '';
      customInput.focus();
    }
    return;
  }
  if (customWrap) customWrap.classList.add('hidden');
  await applyDeckCardCategory(value);
}

async function saveDeckInspectorCustomCategory() {
  const input = document.getElementById('deck-insp-custom-cat-input');
  const val = (input?.value || '').trim();
  if (!val) {
    showToast('Escribe un nombre para la categoría.', 'error');
    return;
  }
  const wrap = document.getElementById('deck-insp-custom-cat-wrap');
  if (wrap) wrap.classList.add('hidden');
  await applyDeckCardCategory(val);
}

async function applyDeckCardCategory(category) {
  const deck = getActiveDeck();
  if (!deck || !activeDeckPreviewCard || !activeDeckPreviewCard.deckCardId) return;
  const targetCardId = activeDeckPreviewCard.cardId;
  try {
    const updated = await Api.decks.updateCategory(deck.id, activeDeckPreviewCard.deckCardId, category);
    replaceDeckInState(updated);
    renderDeckModule();
    const refreshed = flattenDeckCards(getActiveDeck()).find(c => String(c.cardId) === String(targetCardId));
    if (refreshed) previewDeckCardObject(refreshed);
    showToast(`Categoría actualizada a "${category}".`, 'success');
  } catch (err) {
    showToast(err.message || 'No se pudo cambiar la categoría.', 'error');
  }
}

let deckPrintModalContext = null;
let deckPrintModalPrints = [];
let deckPrintModalSeq = 0;

async function openDeckPrintModal(deckCardId, cardName) {
  const deck = getActiveDeck();
  const modal = document.getElementById('deck-print-modal');
  const body = document.getElementById('deck-print-modal-body');
  const subtitle = document.getElementById('deck-print-modal-subtitle');
  if (!deck || !modal || !body || !deckCardId || !cardName) return;

  const seq = ++deckPrintModalSeq;
  const currentCard = flattenDeckCards(deck).find(c => String(c.deckCardId) === String(deckCardId));
  deckPrintModalContext = { deckId: deck.id, deckCardId, cardName, currentCard };
  if (subtitle) subtitle.textContent = `${cardName} · actual [${currentCard?.setCode || '---'}]`;

  const wasClosed = modal.classList.contains('hidden');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  if (wasClosed) openOverlayFocus(modal);

  body.innerHTML = `<div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">${renderMarketGridSkeleton(8)}</div>`;

  try {
    const key = cardName.trim().toLowerCase();
    let prints = cardPrintsCache.get(key);
    if (!prints) {
      const fetched = await Api.scryfall.prints(cardName);
      if (seq !== deckPrintModalSeq || !deckPrintModalContext) return;
      prints = Array.isArray(fetched) ? fetched : [];
      cardPrintsCache.set(key, prints);
    }
    if (seq !== deckPrintModalSeq || !deckPrintModalContext) return;
    deckPrintModalPrints = prints;
    if (!prints.length) {
      body.innerHTML = '<div class="py-8 text-center text-xs text-mut">No se encontraron otras ediciones en papel en Scryfall.</div>';
      return;
    }
    body.innerHTML = `
      <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
        ${prints.map((p, idx) => {
          const isCurrent = currentCard && (
            (currentCard.imageNormalUrl && p.imageNormalUrl && currentCard.imageNormalUrl === p.imageNormalUrl) ||
            (currentCard.setCode && p.setCode && currentCard.setCode.toUpperCase() === p.setCode.toUpperCase() && !currentCard.imageNormalUrl)
          );
          const imgHtml = p.imageSmallUrl || p.imageNormalUrl
            ? `<img src="${escapeHtml(p.imageSmallUrl || p.imageNormalUrl)}" alt="${escapeHtml(p.name)} [${escapeHtml(p.setCode)}]" loading="lazy" class="w-full h-full object-cover" />`
            : `<div class="w-full h-full flex items-center justify-center mono-num text-[10px] text-mut">${escapeHtml(p.setCode || 'MTG')}</div>`;
          return `
            <button
              type="button"
              data-action="apply-deck-print"
              data-print-idx="${idx}"
              class="text-left p-2 rounded-[5px] border ${isCurrent ? 'border-[var(--accent)] bg-acc-soft' : 'border-ui bg-main hover:border-[var(--accent)]'} flex flex-col gap-1.5 cursor-pointer"
            >
              <div class="mtg-card-frame">${imgHtml}</div>
              <div class="flex items-center justify-between gap-1">
                <span class="mono-num text-[11px] font-bold ${isCurrent ? 'text-acc' : 'text-main'}">[${escapeHtml(p.setCode || 'MTG')}]</span>
                <span class="mono-num text-[11px] font-bold text-main">${formatEur(p.priceEur)}</span>
              </div>
              <div class="mono-num text-[10px] text-mut truncate">${isCurrent ? '✓ Edición actual' : escapeHtml(p.rarity || '')}</div>
            </button>
          `;
        }).join('')}
      </div>
    `;
  } catch (err) {
    if (seq !== deckPrintModalSeq || !deckPrintModalContext) return;
    body.innerHTML = `<div class="py-8 text-center text-xs" style="color:var(--neg);">Error al cargar ediciones: ${escapeHtml(err.message || 'Error')}</div>`;
  }
}

function closeDeckPrintModal() {
  const modal = document.getElementById('deck-print-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  deckPrintModalContext = null;
  closeOverlayFocus(modal);
}

async function openInventoryPrintModal(itemId, cardName) {
  const modal = document.getElementById('deck-print-modal');
  const body = document.getElementById('deck-print-modal-body');
  const subtitle = document.getElementById('deck-print-modal-subtitle');
  if (!modal || !body || !itemId || !cardName) return;

  const seq = ++deckPrintModalSeq;
  const currentCard = (inventoryData.items || []).find(i => String(i.id) === String(itemId));
  deckPrintModalContext = { mode: 'inventory', itemId, cardName, currentCard };
  if (subtitle) subtitle.textContent = `${cardName} · actual [${currentCard?.setCode || '---'}] (Mi Colección)`;

  const wasClosed = modal.classList.contains('hidden');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  if (wasClosed) openOverlayFocus(modal);

  body.innerHTML = `<div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">${renderMarketGridSkeleton(8)}</div>`;

  try {
    const key = cardName.trim().toLowerCase();
    let prints = cardPrintsCache.get(key);
    if (!prints) {
      const fetched = await Api.scryfall.prints(cardName);
      if (seq !== deckPrintModalSeq || !deckPrintModalContext) return;
      prints = Array.isArray(fetched) ? fetched : [];
      cardPrintsCache.set(key, prints);
    }
    if (seq !== deckPrintModalSeq || !deckPrintModalContext) return;
    deckPrintModalPrints = prints;
    if (!prints.length) {
      body.innerHTML = '<div class="py-8 text-center text-xs text-mut">No se encontraron otras ediciones en papel en Scryfall.</div>';
      return;
    }
    body.innerHTML = `
      <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
        ${prints.map((p, idx) => {
          const isCurrent = currentCard && (
            (currentCard.imageNormalUrl && p.imageNormalUrl && currentCard.imageNormalUrl === p.imageNormalUrl) ||
            (currentCard.setCode && p.setCode && currentCard.setCode.toUpperCase() === p.setCode.toUpperCase() && !currentCard.imageNormalUrl)
          );
          const imgHtml = p.imageSmallUrl || p.imageNormalUrl
            ? `<img src="${escapeHtml(p.imageSmallUrl || p.imageNormalUrl)}" alt="${escapeHtml(p.name)} [${escapeHtml(p.setCode)}]" loading="lazy" class="w-full h-full object-cover" />`
            : `<div class="w-full h-full flex items-center justify-center mono-num text-[10px] text-mut">${escapeHtml(p.setCode || 'MTG')}</div>`;
          return `
            <button
              type="button"
              data-action="apply-deck-print"
              data-print-idx="${idx}"
              class="text-left p-2 rounded-[5px] border ${isCurrent ? 'border-[var(--accent)] bg-acc-soft' : 'border-ui bg-main hover:border-[var(--accent)]'} flex flex-col gap-1.5 cursor-pointer"
            >
              <div class="mtg-card-frame">${imgHtml}</div>
              <div class="flex items-center justify-between gap-1">
                <span class="mono-num text-[11px] font-bold ${isCurrent ? 'text-acc' : 'text-main'}">[${escapeHtml(p.setCode || 'MTG')}]</span>
                <span class="mono-num text-[11px] font-bold text-main">${formatEur(p.priceEur)}</span>
              </div>
              <div class="mono-num text-[10px] text-mut truncate">${isCurrent ? '✓ Edición actual' : escapeHtml(p.rarity || '')}</div>
            </button>
          `;
        }).join('')}
      </div>
    `;
  } catch (err) {
    if (seq !== deckPrintModalSeq || !deckPrintModalContext) return;
    body.innerHTML = `<div class="py-8 text-center text-xs" style="color:var(--neg);">Error al cargar ediciones: ${escapeHtml(err.message || 'Error')}</div>`;
  }
}

async function applyDeckPrintSelection(idx) {
  const chosen = deckPrintModalPrints[idx];
  const ctx = deckPrintModalContext;
  if (!chosen || !ctx) return;
  try {
    if (ctx.mode === 'inventory') {
      inventoryData = await Api.inventory.swapPrint(ctx.itemId, chosen);
      closeDeckPrintModal();
      renderInventoryModule();
      showToast(`Edición en Mi Colección actualizada a [${chosen.setCode}] (${formatEur(chosen.priceEur)}).`, 'success');
      return;
    }
    const updated = await Api.decks.swapPrint(ctx.deckId, ctx.deckCardId, chosen);
    replaceDeckInState(updated);
    closeDeckPrintModal();
    renderDeckModule();
    const refreshed = flattenDeckCards(getActiveDeck()).find(c => String(c.deckCardId) === String(ctx.deckCardId) || c.name.toLowerCase() === ctx.cardName.toLowerCase());
    if (refreshed) previewDeckCardObject(refreshed);
    showToast(`Edición actualizada a [${chosen.setCode}] (${formatEur(chosen.priceEur)}).`, 'success');
  } catch (err) {
    showToast(err.message || 'No se pudo cambiar la edición.', 'error');
  }
}

async function renderDeckTokensView(deck, container) {
  const cacheKey = getDeckTokensCacheKey(deck);
  const seq = ++deckTokensSeq;

  const paintTokens = (tokens) => {
    if (!tokens.length) {
      container.innerHTML = `
        <div class="bg-surf border border-ui rounded-[6px] p-8 text-center space-y-2">
          <div class="text-xs font-semibold text-main">Este mazo no genera tokens ni emblemas</div>
          <div class="mono-num text-[11px] text-mut">Ninguna de las cartas actuales en <strong>${escapeHtml(deck.name)}</strong> tiene tokens asociados en Scryfall.</div>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="bg-surf border border-ui rounded-[6px] p-3.5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-ui pb-2">
          <span class="mono-num text-xs font-bold uppercase text-main">Tokens y Emblemas del Mazo</span>
          <span class="mono-num text-[11px] px-2 py-0.5 rounded-[4px] bg-acc-soft font-semibold">${tokens.length} ${tokens.length === 1 ? 'token' : 'tokens'}</span>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          ${tokens.map(tok => {
            const pt = tok.power && tok.toughness ? `${tok.power}/${tok.toughness}` : '';
            const creators = Array.isArray(tok.createdBy) ? tok.createdBy : [];
            const imgHtml = tok.imageNormalUrl || tok.imageSmallUrl
              ? `<img src="${escapeHtml(tok.imageNormalUrl || tok.imageSmallUrl)}" alt="${escapeHtml(tok.name)}" loading="lazy" class="w-full h-full object-cover" />`
              : `<div class="w-full h-full flex items-center justify-center p-2 text-center mono-num text-[10px] text-mut">${escapeHtml(tok.name)}</div>`;
            return `
              <article class="bg-main border border-ui rounded-[6px] p-2 flex flex-col gap-2">
                <div class="mtg-card-frame">${imgHtml}</div>
                <div class="space-y-1 flex-1 flex flex-col justify-between">
                  <div>
                    <div class="flex items-center justify-between gap-1">
                      <span class="text-xs font-bold text-main truncate" title="${escapeHtml(tok.name)}">${escapeHtml(tok.name)}</span>
                      ${pt ? `<span class="mono-num text-[10px] font-bold px-1.5 py-0.5 rounded-[3px] solid-badge shrink-0">${escapeHtml(pt)}</span>` : ''}
                    </div>
                    <div class="mono-num text-[10px] text-mut truncate" title="${escapeHtml(tok.typeLine || '')}">${escapeHtml(tok.typeLine || 'Token')}</div>
                    ${tok.oracleText ? `<p class="text-[10px] text-main/90 leading-snug mt-1 line-clamp-3">${formatOracleText(tok.oracleText)}</p>` : ''}
                  </div>
                  ${creators.length ? `
                    <div class="pt-1.5 border-t border-ui mono-num text-[10px] text-mut">
                      <span class="uppercase font-semibold text-[9px] block">Generado por:</span>
                      <span class="text-main">${creators.map(n => escapeHtml(n)).join(', ')}</span>
                    </div>
                  ` : ''}
                </div>
              </article>
            `;
          }).join('')}
        </div>
      </div>
    `;
  };

  if (deckTokensCache.has(cacheKey)) {
    paintTokens(deckTokensCache.get(cacheKey));
    return;
  }

  container.innerHTML = `
    <div class="bg-surf border border-ui rounded-[6px] p-4 space-y-3">
      <div class="flex items-center justify-between border-b border-ui pb-2">
        <span class="mono-num text-xs font-bold uppercase text-main">Tokens y Emblemas del Mazo</span>
        <span class="mono-num text-[11px] text-mut">Consultando Scryfall...</span>
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">${renderMarketGridSkeleton(4)}</div>
    </div>
  `;

  try {
    const tokens = await Api.decks.tokens(deck.id);
    if (seq !== deckTokensSeq || deckViewMode !== 'tokens') return;
    const list = Array.isArray(tokens) ? tokens : [];
    deckTokensCache.set(cacheKey, list);
    paintTokens(list);
  } catch (err) {
    if (seq !== deckTokensSeq || deckViewMode !== 'tokens') return;
    container.innerHTML = `<div class="bg-surf border border-ui rounded-[6px] p-4">${renderErrorState('No se pudieron cargar los tokens del mazo desde Scryfall.', 'retry-deck-tokens')}</div>`;
  }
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

async function addCardToActiveDeck(cardKey) {
  if (!requireLoggedIn('Inicia sesión para añadir cartas a tus mazos.')) return;
  if (!decks.length) await loadDecks();
  const deck = getActiveDeck();
  if (!deck) {
    showToast('Crea un mazo primero.');
    return;
  }
  try {
    const { id: cardId } = await ensurePersistedCard(cardKey);
    const updated = await Api.decks.updateCard(deck.id, cardId, 1);
    replaceDeckInState(updated);
    showToast(`Carta añadida a "${updated.name}" (${updated.format}).`);
    if (activeModule === 'mazos') renderDeckModule();
  } catch (err) {
    showToast(err.message || 'No se pudo añadir al mazo.');
  }
}

function evaluateDeckCardRules(card, deckFormat) {
  const rule = FORMAT_RULES[deckFormat] || { target: 60, maxCopies: 4 };
  const qty = Number(card?.quantity || 0);
  const copyViolation = !isBasicLand(card) && qty > rule.maxCopies;
  const formats = Array.isArray(card?.formats) ? card.formats.map(f => String(f).toLowerCase()) : [];
  const formatKey = String(deckFormat || '').toLowerCase();
  const illegalFormat = formats.length > 0 && formatKey && !formats.includes(formatKey);
  return { copyViolation, illegalFormat, maxCopies: rule.maxCopies };
}

function renderDeckModule() {
  const hubView = document.getElementById('decks-hub-view');
  const editorView = document.getElementById('deck-editor-view');

  renderDecksHub();

  if (hubView && editorView) {
    hubView.classList.toggle('hidden', !deckHubOpen);
    editorView.classList.toggle('hidden', deckHubOpen);
  }
  if (deckHubOpen) {
    return;
  }

  const deck = getActiveDeck();
  if (!deck) {
    document.getElementById('deck-title-line').textContent = 'Sin mazos disponibles';
    const valStrip = document.getElementById('deck-validation-strip');
    if (valStrip) valStrip.innerHTML = '';
    document.getElementById('deck-cards-container').innerHTML =
      `<div class="bg-surf border border-ui rounded-[6px] p-8 text-center text-xs text-mut">Crea un nuevo mazo para empezar.</div>`;
    return;
  }

  document.getElementById('deck-format-select').value = deck.format;
  document.getElementById('deck-format-badge').textContent = (deck.format || 'Commander').toUpperCase();
  document.getElementById('delete-deck-btn').disabled = decks.length <= 1;

  document.querySelectorAll('.dview-btn').forEach(btn => {
    const act = btn.getAttribute('data-dview') === deckViewMode;
    btn.classList.toggle('is-active', act);
    btn.setAttribute('aria-pressed', act ? 'true' : 'false');
  });

  const groups = deck.groups || [];
  const allCards = groups.flatMap((g, gIdx) => (g.cards || []).map((c, cIdx) => ({ ...c, gIdx, cIdx })));
  const totalCards = allCards.reduce((a, c) => a + Number(c.quantity || 0), 0);
  const totalValue = allCards.reduce((a, c) => a + Number(c.priceEur || 0) * Number(c.quantity || 0), 0);
  const rule = FORMAT_RULES[deck.format] || { target: 60, maxCopies: 4 };
  const targetSize = rule.target;

  // Validación real de reglas y legalidad
  const sizeValid = deck.format === 'Commander' ? totalCards === targetSize : totalCards >= targetSize;
  let copyViolationCount = 0;
  let illegalCount = 0;
  allCards.forEach(c => {
    const check = evaluateDeckCardRules(c, deck.format);
    if (check.copyViolation) copyViolationCount++;
    if (check.illegalFormat) illegalCount++;
  });

  const valStrip = document.getElementById('deck-validation-strip');
  if (valStrip) {
    const sizeCls = sizeValid ? 'validation-pill-ok' : 'validation-pill-warn';
    const copyCls = copyViolationCount === 0 ? 'validation-pill-ok' : 'validation-pill-err';
    const legalCls = !sizeValid
      ? 'validation-pill-warn'
      : (illegalCount === 0 ? 'validation-pill-ok' : 'validation-pill-err');
    const legalText = !sizeValid
      ? `• Legalidad pendiente (${totalCards}/${targetSize})`
      : (illegalCount === 0 ? `✓ Legal en ${escapeHtml(deck.format)}` : `⚠ ${illegalCount} ilegales en ${escapeHtml(deck.format)}`);
    valStrip.innerHTML = `
      <span class="validation-pill ${sizeCls}">${sizeValid ? '✓' : '•'} ${totalCards}/${targetSize} cartas</span>
      <span class="validation-pill ${copyCls}">${copyViolationCount === 0 ? `✓ Máx. ${rule.maxCopies} copias` : `⚠ ${copyViolationCount} exceso de copias (máx. ${rule.maxCopies})`}</span>
      <span class="validation-pill ${legalCls}">${legalText}</span>
    `;
  }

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

  document.getElementById('deck-title-line').textContent = deck.name || 'Mazo sin nombre';
  const deckValBadge = document.getElementById('deck-value-badge');
  if (deckValBadge) deckValBadge.textContent = formatEur(totalValue);
  document.getElementById('deck-owned-summary').textContent =
    `${ownedCopiesTotal}/${totalCards} en colección · ${missingCopiesTotal} faltan`;

  const missingBtn = document.getElementById('deck-missing-btn');
  missingBtn.textContent = missingCopiesTotal > 0
    ? `+ Faltantes a Bandeja (${missingCopiesTotal} · ${formatEur(missingCostTotal)})`
    : '✓ Todas en tu colección';
  const missingInvBtn = document.getElementById('deck-add-missing-inv-btn');
  if (missingInvBtn) {
    missingInvBtn.classList.toggle('hidden', missingCopiesTotal === 0);
    missingInvBtn.textContent = `+ ${missingCopiesTotal} faltantes a colección`;
  }

  const buckets = { '0': 0, '1': 0, '2': 0, '3': 0, '4': 0, '5': 0, '6+': 0 };
  let landsCount = 0;
  let spellsCount = 0;
  let cmcWeightedSum = 0;
  const typeCounts = {
    Criaturas: 0,
    Instantáneos: 0,
    Conjuros: 0,
    Artefactos: 0,
    Encantamientos: 0,
    Planeswalkers: 0,
    Tierras: 0
  };
  allCards.forEach(c => {
    const qty = Number(c.quantity || 0);
    const tl = String(c.typeLine || '').toLowerCase();
    if (tl.includes('land')) {
      landsCount += qty;
      typeCounts.Tierras += qty;
      return;
    }
    spellsCount += qty;
    const cmc = Number(c.cmc || 0);
    cmcWeightedSum += cmc * qty;
    const k = cmc >= 6 ? '6+' : String(Math.floor(cmc));
    buckets[k] = (buckets[k] || 0) + qty;
    if (tl.includes('creature')) typeCounts.Criaturas += qty;
    else if (tl.includes('instant')) typeCounts.Instantáneos += qty;
    else if (tl.includes('sorcery')) typeCounts.Conjuros += qty;
    else if (tl.includes('planeswalker')) typeCounts.Planeswalkers += qty;
    else if (tl.includes('artifact')) typeCounts.Artefactos += qty;
    else if (tl.includes('enchantment')) typeCounts.Encantamientos += qty;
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

  // Panel de Composición del mazo + Calculadora Hipergeométrica (IMP-02)
  const avgCmc = spellsCount > 0 ? (cmcWeightedSum / spellsCount).toFixed(2) : '0.00';
  const avgCmcEl = document.getElementById('deck-avg-cmc');
  if (avgCmcEl) avgCmcEl.textContent = `CMC medio: ${avgCmc}`;
  const landsRatioEl = document.getElementById('deck-lands-ratio');
  if (landsRatioEl) {
    const refLands = deck.format === 'Commander' ? 'ref. 35–38' : 'ref. 22–26';
    landsRatioEl.textContent = `Tierras: ${landsCount} (${refLands}) · Hechizos: ${spellsCount}`;
  }
  const typeBreakEl = document.getElementById('deck-type-breakdown');
  if (typeBreakEl) {
    const entries = Object.entries(typeCounts).filter(([, v]) => v > 0);
    typeBreakEl.innerHTML = entries.length
      ? entries.map(([label, cnt]) =>
          `<span class="mono-num text-[10px] px-2 py-0.5 rounded-[4px] bg-main border border-ui text-main">${escapeHtml(label)}: <strong class="text-acc">${cnt}</strong></span>`
        ).join('')
      : '<span class="mono-num text-[10px] text-mut">Sin cartas clasificadas</span>';
  }
  renderHypergeomWidget(totalCards);

  const container = document.getElementById('deck-cards-container');
  if (!allCards.length) {
    container.innerHTML = `<div class="bg-surf border border-ui rounded-[6px] p-8 text-center text-xs text-mut">Este mazo aún no tiene cartas. Usa el buscador de cartas, <strong>+ Scryfall</strong> o <strong>Importar lista</strong> para empezar.</div>`;
    resetDeckInspector();
    return;
  }

  const groupBySel = document.getElementById('deck-group-by-select');
  if (groupBySel) {
    groupBySel.value = deckGroupBy;
    groupBySel.classList.toggle('hidden', deckViewMode === 'tokens');
  }

  if (deckViewMode === 'tokens') {
    renderDeckTokensView(deck, container);
    if (allCards[0]) previewDeckCardObject(allCards[0]);
    return;
  }

  const displayGroups = buildDisplayDeckGroups(deck, allCards);

  if (deckViewMode === 'list') {
    container.innerHTML = `<div class="deck-columns-grid">${displayGroups.map(grp => {
      const grpCards = grp.cards || [];
      const grpCount = grpCards.reduce((a, c) => a + Number(c.quantity || 0), 0);
      const isCmd = String(grp.title || '').toLowerCase() === 'commander';
      return `
        <div class="bg-surf border ${isCmd ? 'border-[var(--accent)]' : 'border-ui'} rounded-[6px] p-3 space-y-2">
          <div class="text-xs font-bold ${isCmd ? 'text-acc' : 'text-main'} border-b border-ui pb-1.5 flex items-center justify-between">
            <span>${isCmd ? '★ ' : ''}${escapeHtml(grp.title)}</span>
            <span class="mono-num text-[11px] text-mut">${grpCount}</span>
          </div>
          <div class="divide-y divide-[var(--border)]">
            ${grpCards.length ? grpCards.map(c => {
              const ownedQty = Number(c.ownedQty || 0);
              const missingQty = Math.max(0, Number(c.quantity || 0) - ownedQty);
              const check = evaluateDeckCardRules(c, deck.format);
              const invalid = check.copyViolation || check.illegalFormat;
              return `
                <div data-hover-action="preview-deck" data-action="preview-deck" data-card-id="${Number(c.cardId)}" data-gidx="${c.gIdx}" data-cidx="${c.cIdx}" class="py-1.5 px-1.5 flex items-center justify-between gap-2 hover:bg-[var(--surface-2)] rounded-[3px] cursor-pointer ${invalid ? 'border-l-2 border-[var(--neg)] bg-[var(--surface-2)]/40' : ''}">
                  <div class="min-w-0 flex items-center gap-2">
                    <div class="mtg-thumb-frame">
                      ${buildCardImageHtml(c, 'small')}
                    </div>
                    <div class="min-w-0">
                      <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="mono-num text-xs font-bold text-acc">${c.quantity}x</span>
                        <span class="text-xs font-medium text-main truncate">${escapeHtml(c.name)}</span>
                        <button type="button" data-action="open-deck-print-modal" data-deck-card-id="${Number(c.deckCardId)}" data-card-name="${escapeHtml(c.name)}" title="Cambiar edición/arte (${formatEur(c.priceEur)})" class="mono-num text-[9px] font-semibold px-1 py-[1px] rounded-[3px] bg-main border border-ui hover:border-[var(--accent)] text-mut hover:text-acc cursor-pointer">[${escapeHtml(c.setCode)}]</button>
                        ${check.illegalFormat ? `<span class="mono-num text-[9px] font-bold px-1 py-[1px] rounded-[3px] border border-[var(--neg)]" style="color:var(--neg)">Ilegal en ${escapeHtml(deck.format)}</span>` : ''}
                        ${check.copyViolation ? `<span class="mono-num text-[9px] font-bold px-1 py-[1px] rounded-[3px] border border-[var(--neg)]" style="color:var(--neg)">Máx. ${check.maxCopies}</span>` : ''}
                      </div>
                      <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="mono-num text-[9px] font-semibold" style="color:${missingQty === 0 ? 'var(--pos)' : 'var(--neg)'}">
                          ${missingQty === 0 ? `✓ Tienes ${ownedQty}` : `• Faltan ${missingQty} (tienes ${ownedQty})`} · ${formatEur(c.priceEur)}
                        </span>
                        ${missingQty > 0 ? `<button type="button" data-action="add-inv-quick" data-card-id="${Number(c.cardId)}" data-cond="NM" title="Añadir 1 copia de ${escapeHtml(c.name)} a Mi Colección" class="mono-num text-[9px] font-bold px-1.5 py-[1px] rounded-[3px] bg-acc-soft text-acc hover:underline cursor-pointer">+ Tengo</button>` : ''}
                      </div>
                    </div>
                  </div>
                  <div class="flex items-center gap-1 shrink-0">
                    ${renderManaBadges(c.mana)}
                    <button type="button" data-action="deck-qty" data-card-id="${Number(c.cardId)}" data-delta="-1" aria-label="Restar 1 copia de ${escapeHtml(c.name)}" class="qty-btn rounded-[3px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-[11px] cursor-pointer">−</button>
                    <button type="button" data-action="deck-qty" data-card-id="${Number(c.cardId)}" data-delta="1" aria-label="Sumar 1 copia de ${escapeHtml(c.name)}" class="qty-btn rounded-[3px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-[11px] cursor-pointer">+</button>
                  </div>
                </div>
              `;
            }).join('') : `<div class="py-3 text-center text-[11px] text-mut">Sin cartas</div>`}
          </div>
        </div>
      `;
    }).join('')}</div>`;
  } else {
    container.innerHTML = `<div class="space-y-4">${displayGroups.map(grp => {
      const grpCards = grp.cards || [];
      const grpCount = grpCards.reduce((a, c) => a + Number(c.quantity || 0), 0);
      const isCmd = String(grp.title || '').toLowerCase() === 'commander';
      return `
        <div class="space-y-2">
          <div class="flex items-center justify-between border-b border-ui pb-1">
            <span class="mono-num text-xs font-bold uppercase ${isCmd ? 'text-acc' : 'text-main'}">${isCmd ? '★ ' : ''}${escapeHtml(grp.title)}</span>
            <span class="mono-num text-[11px] text-mut">${grpCount}</span>
          </div>
          <div class="deck-spoiler-grid">${grpCards.map(c => {
            const ownedQty = Number(c.ownedQty || 0);
            const missingQty = Math.max(0, Number(c.quantity || 0) - ownedQty);
            const check = evaluateDeckCardRules(c, deck.format);
            const invalid = check.copyViolation || check.illegalFormat;
            return `
              <div data-hover-action="preview-deck" data-action="preview-deck" data-card-id="${Number(c.cardId)}" data-gidx="${c.gIdx}" data-cidx="${c.cIdx}" class="bg-surf border border-ui rounded-[5px] overflow-hidden flex flex-col cursor-pointer ${invalid ? 'deck-card-invalid' : ''}">
                <div class="px-2 py-1 border-b border-ui flex items-center justify-between bg-surf gap-1">
                  <button type="button" data-action="open-deck-print-modal" data-deck-card-id="${Number(c.deckCardId)}" data-card-name="${escapeHtml(c.name)}" title="Cambiar edición/arte" class="mono-num text-[10px] font-bold text-acc hover:underline cursor-pointer">${c.quantity}x [${escapeHtml(c.setCode)}]</button>
                  ${missingQty === 0
                    ? `<span class="mono-num text-[9px] font-bold px-1 rounded-[3px] solid-badge" style="color:var(--pos)">EN COL.</span>`
                    : `<button type="button" data-action="add-inv-quick" data-card-id="${Number(c.cardId)}" data-cond="NM" title="Añadir 1 copia a Mi Colección" class="mono-num text-[9px] font-bold px-1.5 rounded-[3px] bg-acc-soft text-acc hover:underline cursor-pointer">+ Tengo (${missingQty})</button>`}
                </div>
                ${invalid ? `
                  <div class="px-2 py-0.5 bg-alt border-b border-ui flex flex-wrap gap-1">
                    ${check.illegalFormat ? `<span class="mono-num text-[9px] font-bold" style="color:var(--neg)">Ilegal en ${escapeHtml(deck.format)}</span>` : ''}
                    ${check.copyViolation ? `<span class="mono-num text-[9px] font-bold" style="color:var(--neg)">Máx. ${check.maxCopies}</span>` : ''}
                  </div>
                ` : ''}
                <div class="p-2 bg-main">
                  <div class="mtg-card-frame">${buildCardImageHtml(c, 'normal')}</div>
                </div>
                <div class="px-2 py-1.5 bg-surf border-t border-ui flex items-center justify-between gap-1">
                  <span class="text-[11px] font-semibold text-main truncate">${escapeHtml(c.name)}</span>
                  <div class="flex items-center gap-1 shrink-0">
                    <button type="button" data-action="deck-qty" data-card-id="${Number(c.cardId)}" data-delta="-1" aria-label="Restar 1 copia de ${escapeHtml(c.name)}" class="qty-btn rounded-[3px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-[11px] cursor-pointer">−</button>
                    <button type="button" data-action="deck-qty" data-card-id="${Number(c.cardId)}" data-delta="1" aria-label="Sumar 1 copia de ${escapeHtml(c.name)}" class="qty-btn rounded-[3px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-[11px] cursor-pointer">+</button>
                  </div>
                </div>
              </div>
            `;
          }).join('')}</div>
        </div>
      `;
    }).join('')}</div>`;
  }

  const stillThere = activeDeckPreviewCard
    ? allCards.find(c =>
        (activeDeckPreviewCard.deckCardId && String(c.deckCardId) === String(activeDeckPreviewCard.deckCardId)) ||
        String(c.cardId) === String(activeDeckPreviewCard.cardId)
      )
    : null;
  if (stillThere) {
    previewDeckCardObject(stillThere);
  } else if (allCards[0]) {
    previewDeckCardByIdx(allCards[0].gIdx, allCards[0].cIdx);
  } else {
    resetDeckInspector();
  }
}

function getActiveDeckTotalCards() {
  const deck = getActiveDeck();
  if (!deck) return 0;
  return (deck.groups || []).reduce(
    (sum, g) => sum + (g.cards || []).reduce((a, c) => a + Number(c.quantity || 0), 0),
    0
  );
}

function renderHypergeomWidget(knownTotal) {
  const N = typeof knownTotal === 'number' ? knownTotal : getActiveDeckTotalCards();
  const nEl = document.getElementById('hyper-deck-n');
  const kCopiesEl = document.getElementById('hyper-k-copies');
  const nDrawnEl = document.getElementById('hyper-n-drawn');
  const kWantedEl = document.getElementById('hyper-k-wanted');
  const resEl = document.getElementById('hyper-result-pct');
  if (nEl) nEl.textContent = `N = ${N} cartas`;
  const K = parseInt(kCopiesEl?.value, 10) || 0;
  const n = parseInt(nDrawnEl?.value, 10) || 7;
  const k = parseInt(kWantedEl?.value, 10) || 1;
  const prob = hypergeomAtLeast(N, K, n, k);
  if (resEl) resEl.textContent = formatPctEs(prob);

  document.querySelectorAll('.hyper-preset-btn').forEach(btn => {
    const act = Number(btn.dataset.drawn) === n;
    btn.classList.toggle('is-active', act);
  });
}

function resetDeckInspector() {
  activeDeckPreviewCard = null;
  const imgWrap = document.getElementById('deck-inspector-img-wrap');
  if (imgWrap) {
    imgWrap.classList.remove('img-fallback-active');
    delete imgWrap.dataset.cardFallbackName;
    imgWrap.innerHTML = '<div class="w-full h-full flex items-center justify-center p-4 text-center mono-num text-[11px] text-mut">Selecciona o añade una carta para verla aquí</div>';
  }
  const setEl = document.getElementById('deck-preview-set');
  if (setEl) setEl.textContent = '[---]';
  const nameEl = document.getElementById('deck-preview-name');
  if (nameEl) nameEl.textContent = 'Sin carta seleccionada';
  const manaEl = document.getElementById('deck-preview-mana');
  if (manaEl) manaEl.innerHTML = '';
  const typeEl = document.getElementById('deck-preview-type');
  if (typeEl) typeEl.textContent = '—';
  const textEl = document.getElementById('deck-preview-text');
  if (textEl) textEl.textContent = '';
  const probEl = document.getElementById('deck-preview-prob');
  if (probEl) probEl.textContent = 'Mano inicial (7): — · Turno 4 (10): —';
  ['deck-insp-dec-btn', 'deck-insp-inc-btn', 'deck-insp-cart-btn', 'deck-insp-detail-btn', 'deck-insp-inv-btn'].forEach(id => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.disabled = true;
      btn.dataset.cardId = '';
    }
  });
  const catSel = document.getElementById('deck-insp-category-select');
  if (catSel) catSel.disabled = true;
  const customWrap = document.getElementById('deck-insp-custom-cat-wrap');
  if (customWrap) customWrap.classList.add('hidden');
  const printBtn = document.getElementById('deck-insp-print-btn');
  if (printBtn) {
    printBtn.disabled = true;
    printBtn.dataset.deckCardId = '';
    printBtn.dataset.cardName = '';
  }
}

function previewDeckCardObject(c) {
  if (!c) {
    resetDeckInspector();
    return;
  }
  activeDeckPreviewCard = c;
  const imgWrap = document.getElementById('deck-inspector-img-wrap');
  if (imgWrap) {
    imgWrap.classList.remove('img-fallback-active');
    delete imgWrap.dataset.cardFallbackName;
    imgWrap.innerHTML = buildCardImageHtml(c, 'normal', { eager: true, priority: 'high', progressive: true });
  }
  document.getElementById('deck-preview-set').textContent = `[${c.setCode || '---'}]`;
  const catSel = document.getElementById('deck-insp-category-select');
  const customWrap = document.getElementById('deck-insp-custom-cat-wrap');
  if (customWrap) customWrap.classList.add('hidden');
  if (catSel) {
    const hasDeckCard = Boolean(c.deckCardId);
    catSel.disabled = !hasDeckCard;
    if (hasDeckCard) {
      const catVal = (c.category || c.groupTitle || 'Criaturas').trim();
      const hasOption = Array.from(catSel.options).some(o => o.value === catVal);
      if (!hasOption && catVal) {
        const opt = document.createElement('option');
        opt.value = catVal;
        opt.textContent = catVal;
        catSel.insertBefore(opt, catSel.querySelector('option[value="__custom__"]'));
      }
      catSel.value = catVal;
    }
  }
  const printBtn = document.getElementById('deck-insp-print-btn');
  if (printBtn) {
    const canSwap = Boolean(c.deckCardId && c.name);
    printBtn.disabled = !canSwap;
    printBtn.dataset.deckCardId = canSwap ? String(c.deckCardId) : '';
    printBtn.dataset.cardName = canSwap ? String(c.name) : '';
  }
  document.getElementById('deck-preview-name').textContent = c.name || '—';
  document.getElementById('deck-preview-mana').innerHTML = renderManaBadges(c.mana);
  document.getElementById('deck-preview-type').textContent = c.typeLine || '—';
  document.getElementById('deck-preview-text').innerHTML = formatOracleText(c.oracleText);

  const N = getActiveDeckTotalCards();
  const K = Number(c.quantity || 1);
  const p7 = hypergeomAtLeast(N, K, 7, 1);
  const p10 = hypergeomAtLeast(N, K, 10, 1);
  const probEl = document.getElementById('deck-preview-prob');
  if (probEl) {
    probEl.textContent = `Mano inicial (7): ${formatPctEs(p7)} · Turno 4 (10): ${formatPctEs(p10)}`;
  }

  const cid = c.cardId ?? c.id ?? '';
  ['deck-insp-dec-btn', 'deck-insp-inc-btn', 'deck-insp-cart-btn', 'deck-insp-detail-btn', 'deck-insp-inv-btn'].forEach(id => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.disabled = !cid;
      btn.dataset.cardId = cid ? String(cid) : '';
    }
  });
}

function previewDeckCardByIdx(gIdx, cIdx) {
  const deck = getActiveDeck();
  const c = deck?.groups?.[gIdx]?.cards?.[cIdx];
  previewDeckCardObject(c);
}

// --- Exportar e Importar listas de mazo (MTGO / Arena) ---
async function exportActiveDeckList() {
  const deck = getActiveDeck();
  if (!deck) {
    showToast('No hay ningún mazo activo para exportar.');
    return;
  }
  const lines = [];
  (deck.groups || []).forEach(g => (g.cards || []).forEach(c => {
    const qty = Number(c.quantity || 1);
    const setPart = c.setCode ? ` [${c.setCode}]` : '';
    lines.push(`${qty} ${c.name}${setPart}`);
  }));
  if (!lines.length) {
    showToast('El mazo está vacío.');
    return;
  }
  const text = lines.join('\n');
  try {
    await copyTextToClipboard(text);
    showToast(`Lista de "${deck.name}" copiada (${lines.length} líneas).`, 'success');
  } catch (e) {
    showToast('No se pudo copiar al portapapeles.', 'error');
  }
}

function openImportDeckModal() {
  const deck = getActiveDeck();
  if (!deck) {
    showToast('Crea o selecciona un mazo primero.');
    return;
  }
  const ta = document.getElementById('import-deck-textarea');
  const resBox = document.getElementById('import-deck-result');
  if (ta) ta.value = '';
  if (resBox) {
    resBox.classList.add('hidden');
    resBox.innerHTML = '';
  }
  const modal = document.getElementById('import-deck-modal');
  const wasOpen = isOverlayOpen(modal);
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  openOverlayFocus(modal, wasOpen, ta);
}

function closeImportDeckModal() {
  const modal = document.getElementById('import-deck-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  closeOverlayFocus(modal);
}

async function submitImportDeckList() {
  const deck = getActiveDeck();
  if (!deck) return;
  const ta = document.getElementById('import-deck-textarea');
  const resBox = document.getElementById('import-deck-result');
  const text = (ta?.value || '').trim();
  if (!text) {
    showToast('Pega al menos una línea de carta para importar.');
    return;
  }

  const btn = document.getElementById('import-deck-submit-btn');
  await withButtonLock(btn, 'Importando...', async () => {
    try {
      const res = await Api.decks.importList(deck.id, text);
      if (res && res.deck) {
        replaceDeckInState(res.deck);
      }
      await Promise.all([loadDecks(), loadAllCatalogCards()]);

      const importedCount = res?.importedRows ?? res?.importedCount ?? res?.addedCount ?? res?.imported ?? 0;
      const notFound = Array.isArray(res?.notFound) ? res.notFound
        : (Array.isArray(res?.unmatched) ? res.unmatched
        : (Array.isArray(res?.missingCards) ? res.missingCards : []));

      if (notFound.length && resBox) {
        resBox.innerHTML = `
          <div style="color:var(--pos)">✓ Importadas: <strong>${Number(importedCount)}</strong> cartas.</div>
          <div style="color:var(--neg)">No encontradas (${notFound.length}): ${notFound.map(n => escapeHtml(n)).join(', ')}</div>
        `;
        resBox.classList.remove('hidden');
        showToast(`Importadas ${importedCount} cartas (${notFound.length} no encontradas).`);
      } else {
        closeImportDeckModal();
        showToast(`Lista importada en "${deck.name}": ${importedCount} cartas añadidas.`);
      }
    } catch (err) {
      if (resBox) {
        resBox.innerHTML = `<div style="color:var(--neg)">${escapeHtml(err.message || 'Error al importar la lista.')}</div>`;
        resBox.classList.remove('hidden');
      }
      showToast(err.message || 'No se pudo importar la lista.');
    }
  });
}

async function addMissingDeckCardsToInventory() {
  const deck = getActiveDeck();
  if (!deck) return;
  const allCards = flattenDeckCards(deck);
  const missingTotal = allCards.reduce((sum, c) => sum + Math.max(0, Number(c.quantity || 0) - Number(c.ownedQty || 0)), 0);
  if (missingTotal <= 0) {
    showToast('Ya tienes todas las cartas de este mazo en tu colección.', 'info');
    return;
  }
  const confirmed = await openConfirmModal({
    title: 'Añadir faltantes a Mi Colección',
    message: `Se añadirán ${missingTotal} copias faltantes de "${deck.name}" a Mi Colección (estado NM). ¿Continuar?`,
    confirmLabel: `Añadir ${missingTotal} cartas`,
    danger: false
  });
  if (!confirmed) return;

  try {
    const updated = await Api.decks.addMissingToInventory(deck.id);
    replaceDeckInState(updated);
    renderDeckModule();
    await loadInventory();
    showToast(`Añadidas ${missingTotal} cartas faltantes a Mi Colección.`, 'success');
  } catch (err) {
    showToast(err.message || 'No se pudieron añadir las cartas faltantes a Mi Colección.', 'error');
  }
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
    showToast(`Añadidas ${res.addedCopies} copias faltantes de "${deck.name}" a la Bandeja.`);
    openCartDrawer(true);
  } catch (err) {
    showToast(err.message || 'No se pudieron añadir las cartas faltantes.');
  }
}

// --- Simulador de Mano Inicial (Mulligan de Londres real + métricas) ---
function toggleHandSimulator(forceState) {
  const panel = document.getElementById('hand-sim-panel');
  const btn = document.getElementById('hand-sim-toggle-btn');
  const show = typeof forceState === 'boolean' ? forceState : panel.classList.contains('hidden');
  panel.classList.toggle('hidden', !show);
  if (btn) btn.setAttribute('aria-expanded', show ? 'true' : 'false');
  if (show) drawOpeningHand(7);
}

function buildShuffledDeckPool() {
  const pool = [];
  const deck = getActiveDeck();
  if (!deck) return pool;
  (deck.groups || []).forEach(grp => (grp.cards || []).forEach(c => {
    const isCommander = deck.format === 'Commander' && (
      String(c.category || '').toLowerCase() === 'commander' ||
      String(grp.title || '').toLowerCase() === 'commander'
    );
    if (isCommander) return;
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
  mulliganSelectingBottom = false;
  mulliganBottomTarget = 0;
  selectedBottomIndices.clear();
  currentHandPool = buildShuffledDeckPool();
  currentHandShown = currentHandPool.splice(0, Math.min(size, currentHandPool.length));
  renderHandSim();
}

function doMulligan() {
  mulliganCount++;
  currentHandPool = buildShuffledDeckPool();
  currentHandShown = currentHandPool.splice(0, Math.min(7, currentHandPool.length));
  selectedBottomIndices.clear();
  mulliganBottomTarget = Math.min(mulliganCount, currentHandShown.length);
  mulliganSelectingBottom = mulliganBottomTarget > 0;
  renderHandSim();
}

function toggleHandCardBottom(idx) {
  if (!mulliganSelectingBottom) return;
  if (selectedBottomIndices.has(idx)) {
    selectedBottomIndices.delete(idx);
  } else {
    if (selectedBottomIndices.size >= mulliganBottomTarget) {
      showToast(`Ya has seleccionado ${mulliganBottomTarget} carta(s) para enviar al fondo.`);
      return;
    }
    selectedBottomIndices.add(idx);
  }
  renderHandSim();
}

function confirmMulliganBottom() {
  if (!mulliganSelectingBottom) return;
  if (selectedBottomIndices.size !== mulliganBottomTarget) {
    showToast(`Selecciona exactamente ${mulliganBottomTarget} carta(s) para enviar al fondo.`);
    return;
  }
  const toBottom = [];
  const kept = [];
  currentHandShown.forEach((c, idx) => {
    if (selectedBottomIndices.has(idx)) toBottom.push(c);
    else kept.push(c);
  });
  currentHandPool.push(...toBottom);
  currentHandShown = kept;
  mulliganSelectingBottom = false;
  mulliganBottomTarget = 0;
  selectedBottomIndices.clear();
  renderHandSim();
  showToast(`Enviadas ${toBottom.length} carta(s) al fondo de la biblioteca.`);
}

function drawNextFromPool() {
  if (mulliganSelectingBottom) {
    showToast('Confirma primero las cartas que van al fondo (Mulligan de Londres).');
    return;
  }
  if (!currentHandPool.length) {
    showToast('No quedan más cartas en la biblioteca.');
    return;
  }
  currentHandShown.push(currentHandPool.shift());
  renderHandSim();
}

function renderHandSim() {
  const statusEl = document.getElementById('hand-sim-status');
  const metricsEl = document.getElementById('hand-sim-metrics');
  const hintEl = document.getElementById('hand-sim-mulligan-hint');
  const confirmBtn = document.getElementById('hand-sim-confirm-bottom-btn');
  const drawBtn = document.getElementById('hand-sim-draw-btn');

  let lands = 0;
  let spells = 0;
  let cmcSum = 0;
  currentHandShown.forEach(c => {
    if ((c.typeLine || '').toLowerCase().includes('land')) {
      lands++;
    } else {
      spells++;
      cmcSum += Number(c.cmc || 0);
    }
  });
  const avgCmc = spells > 0 ? (cmcSum / spells).toFixed(1) : '0.0';

  if (statusEl) {
    statusEl.textContent = `${currentHandShown.length} cartas · Mulligan ${mulliganCount} · Biblioteca: ${currentHandPool.length}`;
  }
  if (metricsEl) {
    metricsEl.textContent = `Tierras: ${lands} · Hechizos: ${spells} · CMC medio: ${avgCmc}`;
  }

  if (drawBtn) {
    drawBtn.disabled = currentHandPool.length === 0 || mulliganSelectingBottom;
    drawBtn.classList.toggle('opacity-50', drawBtn.disabled);
    drawBtn.classList.toggle('cursor-not-allowed', drawBtn.disabled);
  }
  if (confirmBtn) {
    confirmBtn.classList.toggle('hidden', !mulliganSelectingBottom);
    confirmBtn.textContent = `Confirmar al fondo (${selectedBottomIndices.size}/${mulliganBottomTarget})`;
    confirmBtn.disabled = selectedBottomIndices.size !== mulliganBottomTarget;
  }
  if (drawBtn) {
    drawBtn.disabled = mulliganSelectingBottom;
  }
  if (hintEl) {
    if (mulliganSelectingBottom) {
      hintEl.textContent = `Mulligan de Londres: haz clic en ${mulliganBottomTarget} carta(s) para enviarlas al fondo de la biblioteca (${selectedBottomIndices.size}/${mulliganBottomTarget}).`;
      hintEl.classList.remove('hidden');
    } else {
      hintEl.classList.add('hidden');
    }
  }

  document.getElementById('hand-sim-cards').innerHTML = currentHandShown.map((c, idx) => {
    const isBottom = mulliganSelectingBottom && selectedBottomIndices.has(idx);
    return `
      <div
        data-hover-action="preview-hand"
        data-action="hand-card-click"
        data-hand-idx="${idx}"
        class="hand-card-wrap space-y-1 ${mulliganSelectingBottom ? 'hand-card-selectable' : 'cursor-pointer'} ${isBottom ? 'hand-card-bottom-selected' : ''}"
      >
        ${isBottom ? '<span class="hand-bottom-badge">Al fondo</span>' : ''}
        <div class="mtg-card-frame">${buildCardImageHtml(c, 'normal')}</div>
        <div class="mono-num text-[10px] text-main truncate text-center">${escapeHtml(c.name)}</div>
      </div>
    `;
  }).join('');
}

// ============================================================================
// 7. MÓDULO 3 — INTERCAMBIOS (WORKBENCH + HISTORIAL DE PROPUESTAS)
// ============================================================================
async function loadTradeWorkbench(requestedPartner) {
  try {
    const partnerArg = requestedPartner !== undefined
      ? requestedPartner
      : (tradeWorkbench?.partnerHandle || '');
    const data = await Api.trades.workbench(partnerArg);
    const prevPartner = tradeWorkbench?.partnerHandle;
    tradeWorkbench = {
      partnerHandle: data?.partnerHandle || '',
      availablePartners: Array.isArray(data?.availablePartners) ? data.availablePartners : [],
      myCards: Array.isArray(data?.myCards) ? data.myCards : [],
      theirCards: Array.isArray(data?.theirCards) ? data.theirCards : [],
      proposals: Array.isArray(data?.proposals) ? data.proposals : []
    };

    if (!tradeSelectionInitialized || (requestedPartner !== undefined && prevPartner !== tradeWorkbench.partnerHandle)) {
      selectedMyTradeIds = new Set(tradeWorkbench.myCards.slice(0, 2).map(c => String(c.cardId)));
      selectedTheirTradeIds = new Set(tradeWorkbench.theirCards.slice(0, 1).map(c => String(c.cardId)));
      tradeSelectionInitialized = true;
    }

    // Sincronizar propuestas de intercambio recibidas pendientes en el centro de notificaciones
    (tradeWorkbench.proposals || []).forEach(p => {
      if (String(p.status || '').toUpperCase() === 'PENDING' && p.initiatedByMe === false) {
        const nid = `trade-pending-${p.id}`;
        if (!notificationsStore.some(n => n.id === nid)) {
          notificationsStore.unshift({
            id: nid,
            category: 'trade',
            title: `Propuesta de intercambio recibida (${p.code || '#' + p.id})`,
            body: `${p.partnerHandle || 'Un amigo'} te ha propuesto un intercambio.`,
            read: false,
            createdAt: p.createdAt || new Date().toISOString()
          });
        }
      }
    });
    updateNotificationsBellBadge();
  } catch (e) {
    showToast('Error al cargar mesa de intercambios.');
  }
  renderTradeWorkbench();
}

async function changeTradePartner(partnerHandle) {
  await loadTradeWorkbench(partnerHandle);
}

function toggleTradeCard(side, cardId) {
  const key = String(cardId);
  const set = side === 'my' ? selectedMyTradeIds : selectedTheirTradeIds;
  if (set.has(key)) set.delete(key);
  else set.add(key);
  renderTradeWorkbench();
}

function clearTradeSide(side) {
  if (side === 'my') selectedMyTradeIds.clear();
  else selectedTheirTradeIds.clear();
  renderTradeWorkbench();
}

function toggleTradeOnlyMissing() {
  tradeOnlyMissing = !tradeOnlyMissing;
  renderTradeWorkbench();
}

function autoBalanceMyTradeOffer() {
  const theirSelected = (tradeWorkbench.theirCards || []).filter(c => selectedTheirTradeIds.has(String(c.cardId)));
  if (!theirSelected.length) {
    showToast('Selecciona primero al menos una carta en la carpeta del compañero.', 'info');
    return;
  }
  const target = theirSelected.reduce((sum, c) => sum + Number(c.priceEur || 0), 0);
  const candidates = (tradeWorkbench.myCards || []).filter(c => Number(c.priceEur || 0) > 0);
  if (!candidates.length) {
    showToast('No tienes cartas valoradas disponibles para equilibrar la oferta.', 'info');
    return;
  }

  const deckUsage = getCardDeckUsageMap();
  const scored = candidates.map(c => ({
    card: c,
    id: String(c.cardId),
    price: Number(c.priceEur || 0),
    inDeck: deckUsage.getDecksForCard(c).length > 0
  }));

  // Priorizar cartas que NO estén en mazos y luego por precio descendente
  scored.sort((a, b) => {
    if (a.inDeck !== b.inDeck) return a.inDeck ? 1 : -1;
    return b.price - a.price;
  });

  // Fase 1: Greedy
  const chosen = [];
  const chosenSet = new Set();
  let sum = 0;
  for (const item of scored) {
    const nextSum = sum + item.price;
    if (Math.abs(nextSum - target) < Math.abs(sum - target) || (chosen.length === 0 && nextSum <= target * 1.35)) {
      chosen.push(item);
      chosenSet.add(item.id);
      sum = nextSum;
    }
  }
  if (!chosen.length) {
    // Elegir la carta individual más cercana al objetivo
    let best = scored[0];
    let bestDiff = Math.abs(best.price - target);
    for (const item of scored) {
      const d = Math.abs(item.price - target);
      if (d < bestDiff) {
        best = item;
        bestDiff = d;
      }
    }
    chosen.push(best);
    chosenSet.add(best.id);
    sum = best.price;
  }

  // Fase 2: Refinamiento 1-swap
  let improved = true;
  let guard = 0;
  while (improved && guard < 12) {
    improved = false;
    guard++;
    const curDiff = Math.abs(sum - target);
    for (let i = 0; i < chosen.length; i++) {
      const outItem = chosen[i];
      for (const inItem of scored) {
        if (chosenSet.has(inItem.id)) continue;
        const candSum = sum - outItem.price + inItem.price;
        const candDiff = Math.abs(candSum - target);
        if (candDiff + 0.001 < curDiff) {
          chosenSet.delete(outItem.id);
          chosenSet.add(inItem.id);
          chosen[i] = inItem;
          sum = candSum;
          improved = true;
          break;
        }
      }
      if (improved) break;
    }
  }

  selectedMyTradeIds = chosenSet;
  renderTradeWorkbench();
  const finalDiff = sum - target;
  showToast(
    `Oferta equilibrada (${chosen.length} cartas · ${formatEur(sum)} · dif. ${formatSignedEur(finalDiff)}).`,
    'success'
  );
}

function selectMissingPartnerTradeCards() {
  const missingSet = getDeckMissingCardNames();
  const matching = (tradeWorkbench.theirCards || []).filter(c =>
    missingSet.has((c.name || '').toLowerCase())
  );
  if (!matching.length) {
    showToast('No hay cartas faltantes de tu mazo activo en la carpeta del compañero.');
    return;
  }
  matching.forEach(c => selectedTheirTradeIds.add(String(c.cardId)));
  renderTradeWorkbench();
  showToast(`Seleccionadas ${matching.length} carta(s) faltantes de tu mazo activo.`, 'success');
}

let tradeSubTab = 'workbench';
const selectedMyTradeQty = new Map();
const selectedTheirTradeQty = new Map();

function setTradeSubTab(tab) {
  tradeSubTab = tab === 'ledger' ? 'ledger' : 'workbench';
  document.querySelectorAll('.trade-subtab-btn').forEach(btn => {
    const act = btn.getAttribute('data-ttab') === tradeSubTab;
    btn.classList.toggle('is-active', act);
    btn.setAttribute('aria-selected', act ? 'true' : 'false');
  });
  const wbPanel = document.getElementById('trade-workbench-panel');
  const ledgerPanel = document.getElementById('trade-ledger-panel');
  if (wbPanel) wbPanel.classList.toggle('hidden', tradeSubTab !== 'workbench');
  if (ledgerPanel) ledgerPanel.classList.toggle('hidden', tradeSubTab !== 'ledger');
  if (tradeSubTab === 'ledger') {
    renderTradeProposals();
  }
}

function getTradeCardQty(side, cardId, maxQty = 1) {
  const map = side === 'my' ? selectedMyTradeQty : selectedTheirTradeQty;
  const raw = map.get(String(cardId)) ?? 1;
  return Math.max(1, Math.min(Math.max(1, Number(maxQty || 1)), Number(raw || 1)));
}

function setTradeCardQty(side, cardId, qty, maxQty = 1) {
  const map = side === 'my' ? selectedMyTradeQty : selectedTheirTradeQty;
  const clamped = Math.max(1, Math.min(Math.max(1, Number(maxQty || 1)), parseInt(qty, 10) || 1));
  map.set(String(cardId), clamped);
  renderTradeWorkbench();
}

function renderTradeWorkbench() {
  const partner = (tradeWorkbench.partnerHandle || '').trim();
  const hasPartner = Boolean(partner);
  document.getElementById('trade-partner-title').textContent = hasPartner ? partner : 'ningún amigo aún';
  document.getElementById('trade-partner-offer').textContent = hasPartner ? partner : 'amigo';
  document.getElementById('trade-partner-folder').textContent = hasPartner ? partner : 'tu amigo';

  const proposeBtn = document.getElementById('propose-trade-btn');
  const autoBalBtn = document.getElementById('auto-balance-trade-btn');
  const hasAnyCards = (selectedMyTradeIds && selectedMyTradeIds.size > 0) || (selectedTheirTradeIds && selectedTheirTradeIds.size > 0);
  if (proposeBtn) {
    proposeBtn.disabled = !hasPartner || !hasAnyCards;
    proposeBtn.classList.toggle('opacity-50', proposeBtn.disabled);
    proposeBtn.classList.toggle('cursor-not-allowed', proposeBtn.disabled);
  }
  if (autoBalBtn) autoBalBtn.disabled = !hasPartner;

  const partnerSelect = document.getElementById('trade-partner-select');
  if (partnerSelect) {
    const partners = Array.isArray(tradeWorkbench.availablePartners) ? tradeWorkbench.availablePartners : [];
    if (partners.length > 0) {
      const list = partners.includes(partner) ? partners : [partner, ...partners];
      partnerSelect.innerHTML = list.map(h =>
        `<option value="${escapeHtml(h)}" ${h === partner ? 'selected' : ''}>${escapeHtml(h)}</option>`
      ).join('');
      partnerSelect.classList.remove('hidden');
    } else {
      partnerSelect.classList.add('hidden');
    }
  }

  const theirFilterInput = document.getElementById('trade-their-filter');
  if (theirFilterInput) {
    theirFilterInput.placeholder = `Filtrar carpeta de ${partner}...`;
  }

  const onlyMissingBtn = document.getElementById('trade-only-missing-btn');
  if (onlyMissingBtn) {
    onlyMissingBtn.classList.toggle('is-active', tradeOnlyMissing);
    onlyMissingBtn.setAttribute('aria-pressed', tradeOnlyMissing ? 'true' : 'false');
  }

  const missingSet = getDeckMissingCardNames();
  const mySelected = tradeWorkbench.myCards.filter(c => selectedMyTradeIds.has(String(c.cardId)));
  const theirSelected = tradeWorkbench.theirCards.filter(c => selectedTheirTradeIds.has(String(c.cardId)));

  const mySum = mySelected.reduce((a, b) => a + Number(b.priceEur || 0) * getTradeCardQty('my', b.cardId, b.availableQty), 0);
  const theirSum = theirSelected.reduce((a, b) => a + Number(b.priceEur || 0) * getTradeCardQty('their', b.cardId, b.availableQty), 0);
  const myTotalQty = mySelected.reduce((a, b) => a + getTradeCardQty('my', b.cardId, b.availableQty), 0);
  const theirTotalQty = theirSelected.reduce((a, b) => a + getTradeCardQty('their', b.cardId, b.availableQty), 0);
  const total = Math.max(0.01, mySum + theirSum);
  const diff = mySum - theirSum;
  const maxSide = Math.max(mySum, theirSum);
  const diffPct = maxSide > 0 ? (Math.abs(diff) / maxSide) * 100 : 0;

  document.getElementById('trade-my-total').textContent = formatEur(mySum);
  document.getElementById('trade-their-total').textContent = formatEur(theirSum);
  document.getElementById('trade-my-count').textContent = `${myTotalQty} ${myTotalQty === 1 ? 'copia' : 'copias'}`;
  document.getElementById('trade-their-count').textContent = `${theirTotalQty} ${theirTotalQty === 1 ? 'copia' : 'copias'}`;
  document.getElementById('trade-bar-my').style.width = `${(mySum / total) * 100}%`;
  document.getElementById('trade-bar-their').style.width = `${(theirSum / total) * 100}%`;

  const diffBadge = document.getElementById('trade-diff-badge');
  let stateLabel = 'Equilibrado';
  let stateColor = 'var(--pos)';
  if (Math.abs(diff) > 15 || diffPct > 20) {
    stateLabel = 'Desequilibrado';
    stateColor = 'var(--neg)';
  } else if (Math.abs(diff) > 5 || diffPct > 10) {
    stateLabel = 'Desfase moderado';
    stateColor = 'var(--warn)';
  }
  diffBadge.textContent = `Diferencia: ${formatSignedEur(diff)} (${diffPct.toFixed(0)}%) · ${stateLabel}`;
  diffBadge.style.color = stateColor;

  const renderChips = (list, side, elId) => {
    const el = document.getElementById(elId);
    if (!el) return;
    if (!list.length) {
      el.classList.add('hidden');
      el.innerHTML = '';
      return;
    }
    el.innerHTML = list.map(c => {
      const q = getTradeCardQty(side, c.cardId, c.availableQty);
      return `
      <span class="trade-sel-chip inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] bg-surf border border-ui mono-num text-[10px] text-main">
        <span class="truncate max-w-[140px]">${q > 1 ? `${q}x ` : ''}${escapeHtml(c.name)}</span>
        <button type="button" data-action="remove-trade-chip" data-side="${side}" data-card-id="${Number(c.cardId)}" aria-label="Quitar ${escapeHtml(c.name)}" class="text-mut hover:text-[var(--neg)] cursor-pointer leading-none">×</button>
      </span>
    `;
    }).join('');
    el.classList.remove('hidden');
  };
  renderChips(mySelected, 'my', 'trade-my-selected-chips');
  renderChips(theirSelected, 'their', 'trade-their-selected-chips');

  const myFilter = (document.getElementById('trade-my-filter')?.value || '').trim().toLowerCase();
  const theirFilter = (theirFilterInput?.value || '').trim().toLowerCase();

  const filterList = (list, query, onlyMissing) => {
    return list.filter(c => {
      if (onlyMissing && !missingSet.has((c.name || '').toLowerCase())) return false;
      if (!query) return true;
      return (c.name || '').toLowerCase().includes(query) ||
        (c.setCode || '').toLowerCase().includes(query);
    });
  };

  const renderRow = (list, side) => {
    if (!list.length) {
      if (side === 'their' && !hasPartner) {
        return `<div class="p-6 text-center space-y-2.5">
          <div class="text-xs text-mut">Aún no tienes amigos añadidos para intercambiar cartas.</div>
          <button type="button" onclick="switchModule('amigos')" class="px-3 py-1.5 rounded-[4px] btn-acc mono-num text-[11px] font-semibold cursor-pointer">Ir a 5. Amigos</button>
        </div>`;
      }
      if (side === 'my' && !tradeWorkbench.myCards.length) {
        return `<div class="p-6 text-center text-xs text-mut">Tu colección está vacía. Añade cartas desde el Explorador o Mi Colección para ofrecerlas.</div>`;
      }
      return `<div class="p-6 text-center text-xs text-mut">No hay cartas que coincidan en esta carpeta.</div>`;
    }
    const selSet = side === 'my' ? selectedMyTradeIds : selectedTheirTradeIds;
    return list.map(c => {
      const checked = selSet.has(String(c.cardId));
      const avail = Math.max(1, Number(c.availableQty || 1));
      const qty = getTradeCardQty(side, c.cardId, avail);
      const needed = side === 'their' && missingSet.has((c.name || '').toLowerCase());
      const checkboxId = `trade-cb-${side}-${Number(c.cardId)}`;
      const qtySelector = (checked && avail > 1)
        ? `<input type="number" min="1" max="${avail}" value="${qty}" data-change-action="trade-qty" data-side="${side}" data-card-id="${Number(c.cardId)}" data-max-qty="${avail}" aria-label="Cantidad a cambiar" class="w-12 h-6 px-1 rounded-[3px] bg-main border border-[var(--accent)] mono-num text-[11px] text-main text-center" />`
        : '';
      return `
        <div class="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-[var(--surface-2)]/60">
          <div class="flex items-center gap-2.5 min-w-0 flex-1">
            <input id="${checkboxId}" type="checkbox" ${checked ? 'checked' : ''} data-change-action="toggle-trade" data-side="${side}" data-card-id="${Number(c.cardId)}" class="w-4 h-4 accent-[var(--accent)] cursor-pointer shrink-0" />
            <div class="mtg-thumb-frame cursor-pointer" title="Ver ficha de carta" data-action="open-detail" data-card-id="${Number(c.cardId)}">${buildCardImageHtml(c, 'small')}</div>
            <label for="${checkboxId}" class="min-w-0 flex-1 cursor-pointer">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="text-xs font-semibold text-main truncate">${escapeHtml(c.name)}</span>
                ${avail > 1 ? `<span class="mono-num text-[9px] px-1 py-0.5 rounded-[3px] solid-badge">x${avail} disp.</span>` : ''}
                ${needed ? '<span class="mono-num text-[9px] font-bold px-1.5 py-0.5 rounded-[3px] bg-acc-soft">Te falta en mazo</span>' : ''}
              </div>
              <div class="mono-num text-[10px] text-mut">[${escapeHtml(c.setCode)}] · ${escapeHtml(c.conditionGrade || 'NM')}</div>
            </label>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            ${qtySelector}
            <button data-action="open-detail" data-card-id="${Number(c.cardId)}" class="px-2 py-0.5 rounded-[3px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-[10px] text-mut hover:text-main cursor-pointer">Ficha</button>
            <span class="mono-num text-xs font-bold text-main">${formatEur(Number(c.priceEur || 0) * (checked ? qty : 1))}</span>
          </div>
        </div>
      `;
    }).join('');
  };

  document.getElementById('trade-my-list').innerHTML = renderRow(filterList(tradeWorkbench.myCards, myFilter, false), 'my');
  document.getElementById('trade-their-list').innerHTML = renderRow(filterList(tradeWorkbench.theirCards, theirFilter, tradeOnlyMissing), 'their');

  renderTradeProposals();
}

function formatTradeCode(id) {
  return `#TR-${String(Number(id || 0)).padStart(4, '0')}`;
}

function getViewerTradeSides(p) {
  const isReceived = String(p.direction || 'SENT').toUpperCase() === 'RECEIVED';
  const counterpart = isReceived ? (p.proposerHandle || '@amigo') : (p.partnerHandle || '@amigo');
  const myItems = Array.isArray(p.myCardItems) && p.myCardItems.length
    ? p.myCardItems
    : (Array.isArray(p.myCardNames) ? p.myCardNames.map(name => ({ name, quantity: 1, setCode: '', conditionGrade: 'NM', priceEur: 0 })) : []);
  const theirItems = Array.isArray(p.theirCardItems) && p.theirCardItems.length
    ? p.theirCardItems
    : (Array.isArray(p.theirCardNames) ? p.theirCardNames.map(name => ({ name, quantity: 1, setCode: '', conditionGrade: 'NM', priceEur: 0 })) : []);

  // Siempre orientado desde el usuario actual: "gave" = lo que tú entregaste, "received" = lo que tú recibiste
  const gaveItems = isReceived ? theirItems : myItems;
  const receivedItems = isReceived ? myItems : theirItems;
  const gaveTotal = isReceived ? Number(p.theirTotal || 0) : Number(p.myTotal || 0);
  const receivedTotal = isReceived ? Number(p.myTotal || 0) : Number(p.theirTotal || 0);
  const gaveCount = isReceived ? Number(p.theirItemsCount || gaveItems.length) : Number(p.myItemsCount || gaveItems.length);
  const receivedCount = isReceived ? Number(p.myItemsCount || receivedItems.length) : Number(p.theirItemsCount || receivedItems.length);
  return { isReceived, counterpart, gaveItems, receivedItems, gaveTotal, receivedTotal, gaveCount, receivedCount };
}

function copyTradeSummaryToClipboard(proposalId) {
  const p = (tradeWorkbench.proposals || []).find(item => Number(item.id) === Number(proposalId));
  if (!p) return;
  const { counterpart, gaveItems, receivedItems, gaveTotal, receivedTotal } = getViewerTradeSides(p);
  const status = String(p.status || 'PENDIENTE').toUpperCase();
  const statusTxt = status === 'ACEPTADO' ? 'Completado' : (status === 'RECHAZADO' ? 'Rechazado' : 'Pendiente');
  const fmtItems = (items) => items.map(it =>
    `  - ${it.quantity || 1}x ${it.name}${it.setCode ? ` [${it.setCode}]` : ''} (${it.conditionGrade || 'NM'}) · ${formatEur(Number(it.priceEur || 0) * Number(it.quantity || 1))}`
  ).join('\n');
  const lines = [
    `CANJE · MTG — Intercambio ${formatTradeCode(p.id)} (${statusTxt})`,
    `Con: ${counterpart} · Fecha: ${formatDateShort(p.resolvedAt || p.createdAt)}`,
    `Entregaste (${formatEur(gaveTotal)}):`,
    fmtItems(gaveItems),
    `Recibiste (${formatEur(receivedTotal)}):`,
    fmtItems(receivedItems)
  ];
  if (p.note) lines.push(`Nota: ${p.note}`);
  const text = lines.join('\n');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text)
      .then(() => showToast(`Resumen ${formatTradeCode(p.id)} copiado al portapapeles.`, 'success'))
      .catch(() => showToast('No se pudo copiar al portapapeles.', 'error'));
  } else {
    showToast('Copiado no soportado en este navegador.', 'info');
  }
}

function exportTradeLedgerCsv() {
  const proposals = tradeWorkbench.proposals || [];
  if (!proposals.length) {
    showToast('No hay intercambios para exportar.', 'info');
    return;
  }
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const header = ['codigo', 'fecha', 'fecha_cierre', 'estado', 'amigo', 'entregaste_cartas', 'entregaste_eur', 'recibiste_cartas', 'recibiste_eur', 'nota'];
  const rows = proposals.map(p => {
    const { counterpart, gaveItems, receivedItems, gaveTotal, receivedTotal } = getViewerTradeSides(p);
    const fmt = (arr) => arr.map(i => `${i.quantity || 1}x ${i.name}${i.setCode ? ` [${i.setCode}]` : ''}`).join(' | ');
    return [
      formatTradeCode(p.id),
      p.createdAt || '',
      p.resolvedAt || '',
      p.status || '',
      counterpart,
      fmt(gaveItems),
      gaveTotal.toFixed(2),
      fmt(receivedItems),
      receivedTotal.toFixed(2),
      p.note || ''
    ].map(esc).join(',');
  });
  const blob = new Blob([[header.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `registro-intercambios-canje-mtg.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('Registro de intercambios exportado en CSV.', 'success');
}

function renderTradeProposals() {
  const proposals = tradeWorkbench.proposals || [];

  // Actualizar badge y KPIs globales del Registro de Intercambios
  const tabBadge = document.getElementById('trade-ledger-tab-badge');
  if (tabBadge) tabBadge.textContent = String(proposals.length);

  const completed = proposals.filter(p => String(p.status || '').toUpperCase() === 'ACEPTADO');
  const pending = proposals.filter(p => String(p.status || '').toUpperCase() === 'PENDIENTE');
  let totalCardsExchanged = 0;
  let totalVolumeEur = 0;
  const partnerCounts = new Map();
  completed.forEach(p => {
    const side = getViewerTradeSides(p);
    totalCardsExchanged += side.gaveCount + side.receivedCount;
    totalVolumeEur += (side.gaveTotal + side.receivedTotal) / 2;
    partnerCounts.set(side.counterpart, (partnerCounts.get(side.counterpart) || 0) + 1);
  });
  const topPartners = Array.from(partnerCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([h, c]) => `${h} (${c})`)
    .join(', ');

  const kpiComp = document.getElementById('trade-kpi-completed');
  const kpiPend = document.getElementById('trade-kpi-pending');
  const kpiCards = document.getElementById('trade-kpi-cards');
  const kpiVol = document.getElementById('trade-kpi-volume');
  const kpiPartners = document.getElementById('trade-kpi-partners');
  if (kpiComp) kpiComp.textContent = String(completed.length);
  if (kpiPend) kpiPend.textContent = `${pending.length} ${pending.length === 1 ? 'pendiente' : 'pendientes'}`;
  if (kpiCards) kpiCards.textContent = String(totalCardsExchanged);
  if (kpiVol) kpiVol.textContent = `Volumen ref. ${formatEur(totalVolumeEur)}`;
  if (kpiPartners) kpiPartners.textContent = topPartners || '—';

  // Poblar filtro de amigos dinámicamente conservando selección
  const partnerFilterEl = document.getElementById('trade-ledger-partner-filter');
  if (partnerFilterEl) {
    const currentVal = partnerFilterEl.value || 'ALL';
    const uniquePartners = Array.from(new Set(proposals.map(p => getViewerTradeSides(p).counterpart)))
      .sort((a, b) => a.localeCompare(b));
    partnerFilterEl.innerHTML = `<option value="ALL">Amigo: Todos</option>` +
      uniquePartners.map(h => `<option value="${escapeHtml(h)}" ${h === currentVal ? 'selected' : ''}>${escapeHtml(h)}</option>`).join('');
  }

  // Aplicar filtros
  const query = (document.getElementById('trade-ledger-search')?.value || '').trim().toLowerCase();
  const statusFilter = document.getElementById('trade-ledger-status-filter')?.value || 'ALL';
  const partnerFilter = partnerFilterEl?.value || 'ALL';

  const filtered = proposals.filter(p => {
    const status = String(p.status || 'PENDIENTE').toUpperCase();
    if (statusFilter !== 'ALL' && status !== statusFilter) return false;
    const side = getViewerTradeSides(p);
    if (partnerFilter !== 'ALL' && side.counterpart.toLowerCase() !== partnerFilter.toLowerCase()) return false;
    if (query) {
      const code = formatTradeCode(p.id).toLowerCase();
      const allNames = [...side.gaveItems, ...side.receivedItems].map(i => `${i.name} ${i.setCode || ''}`).join(' ').toLowerCase();
      const note = String(p.note || '').toLowerCase();
      if (!code.includes(query) && !side.counterpart.toLowerCase().includes(query) && !allNames.includes(query) && !note.includes(query)) {
        return false;
      }
    }
    return true;
  });

  const countEl = document.getElementById('trade-proposals-count');
  if (countEl) {
    countEl.textContent = `${filtered.length} de ${proposals.length} ${proposals.length === 1 ? 'registro' : 'registros'}`;
  }

  const listEl = document.getElementById('trade-proposals-list');
  if (!listEl) return;
  if (!filtered.length) {
    listEl.innerHTML = `<div class="bg-surf border border-ui rounded-[6px] p-8 text-center text-xs text-mut">${proposals.length ? 'Ningún intercambio coincide con los filtros activos.' : 'Aún no tienes intercambios registrados. Propón un cambio en la Mesa de Cambio para empezar tu historial.'}</div>`;
    return;
  }

  const renderSideList = (items) => {
    if (!items.length) return '<div class="text-[11px] text-mut py-2">Sin cartas</div>';
    return items.map(it => {
      const qty = Math.max(1, Number(it.quantity || 1));
      const lineTotal = Number(it.priceEur || 0) * qty;
      return `
        <div class="flex items-center justify-between gap-2 py-1.5 border-b border-ui last:border-b-0">
          <div class="flex items-center gap-2 min-w-0">
            ${it.imageSmallUrl ? `<div class="mtg-thumb-frame cursor-pointer" data-action="open-detail" data-card-id="${Number(it.cardId || 0)}">${buildCardImageHtml(it, 'small')}</div>` : ''}
            <div class="min-w-0">
              <div class="text-xs font-semibold text-main truncate">${qty > 1 ? `<span class="text-acc mono-num">${qty}x</span> ` : ''}${escapeHtml(it.name)}</div>
              <div class="mono-num text-[10px] text-mut">${it.setCode ? `[${escapeHtml(it.setCode)}] · ` : ''}${escapeHtml(it.conditionGrade || 'NM')}</div>
            </div>
          </div>
          <span class="mono-num text-xs font-semibold text-main shrink-0">${formatEur(lineTotal)}</span>
        </div>
      `;
    }).join('');
  };

  listEl.innerHTML = filtered.map(p => {
    const status = String(p.status || 'PENDIENTE').toUpperCase();
    const statusLabel = status === 'ACEPTADO' ? 'COMPLETADO' : status;
    const statusCls = status === 'ACEPTADO'
      ? 'status-aceptado'
      : (status === 'RECHAZADO' ? 'status-rechazado' : 'status-pendiente');
    const { isReceived, counterpart, gaveItems, receivedItems, gaveTotal, receivedTotal, gaveCount, receivedCount } = getViewerTradeSides(p);
    const dirBadge = isReceived
      ? '<span class="mono-num text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-[3px] bg-acc-soft text-acc">Recibida</span>'
      : '<span class="mono-num text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-[3px] bg-alt border border-ui text-mut">Enviada</span>';
    const dateLine = p.resolvedAt
      ? `Cerrado: ${formatDateShort(p.resolvedAt)}`
      : `Creado: ${formatDateShort(p.createdAt)}`;

    return `
      <article class="bg-surf border border-ui rounded-[6px] overflow-hidden">
        <div class="px-4 py-2.5 bg-alt border-b border-ui flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="mono-num text-xs font-bold text-main">${formatTradeCode(p.id)}</span>
            <span class="text-xs font-semibold text-acc">${escapeHtml(counterpart)}</span>
            ${dirBadge}
            <span class="status-badge ${statusCls}">${escapeHtml(statusLabel)}</span>
            <span class="mono-num text-[10px] text-mut">${dateLine}</span>
          </div>
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="mono-num text-[11px] font-semibold px-2 py-0.5 rounded-[4px] solid-badge">${formatEur(gaveTotal)} ⇄ ${formatEur(receivedTotal)}</span>
            <button type="button" data-action="copy-trade-summary" data-proposal-id="${Number(p.id)}" class="px-2 py-1 rounded-[4px] bg-surf border border-ui hover:border-[var(--accent)] mono-num text-[10px] font-medium text-main cursor-pointer">Copiar resumen</button>
            ${p.canAccept ? `<button data-action="trade-status" data-proposal-id="${Number(p.id)}" data-status="ACEPTADO" class="px-2.5 py-1 rounded-[4px] btn-acc mono-num text-[10px] font-semibold cursor-pointer">Aceptar e intercambiar</button>` : ''}
            ${p.canReject ? `<button data-action="trade-status" data-proposal-id="${Number(p.id)}" data-status="RECHAZADO" class="px-2.5 py-1 rounded-[4px] bg-main border border-ui hover:border-[var(--neg)] mono-num text-[10px] text-mut hover:text-[var(--neg)] cursor-pointer">${isReceived ? 'Rechazar' : 'Cancelar'}</button>` : ''}
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--border)]">
          <div class="p-3.5 space-y-1.5">
            <div class="flex items-center justify-between mono-num text-[10px] font-bold uppercase">
              <span style="color:var(--neg);">↑ ${String(p.status || '').toUpperCase() === 'PENDING' ? 'Ofreces' : 'Entregaste'} (${gaveCount})</span>
              <span class="text-main">${formatEur(gaveTotal)}</span>
            </div>
            <div>${renderSideList(gaveItems)}</div>
          </div>
          <div class="p-3.5 space-y-1.5">
            <div class="flex items-center justify-between mono-num text-[10px] font-bold uppercase">
              <span style="color:var(--pos);">↓ ${String(p.status || '').toUpperCase() === 'PENDING' ? 'Pides' : 'Recibiste'} (${receivedCount})</span>
              <span class="text-main">${formatEur(receivedTotal)}</span>
            </div>
            <div>${renderSideList(receivedItems)}</div>
          </div>
        </div>

        ${p.note ? `<div class="px-4 py-2 bg-main border-t border-ui mono-num text-[11px] text-mut"><strong class="text-main">Nota:</strong> ${escapeHtml(p.note)}</div>` : ''}
      </article>
    `;
  }).join('');
}

async function proposeTrade() {
  const myCardIds = Array.from(selectedMyTradeIds).map(Number);
  const theirCardIds = Array.from(selectedTheirTradeIds).map(Number);
  if (!myCardIds.length || !theirCardIds.length) {
    showToast('Selecciona al menos una carta en cada lado para proponer el intercambio.');
    return;
  }
  const myItems = myCardIds.map(id => {
    const card = tradeWorkbench.myCards.find(c => Number(c.cardId) === id);
    return { cardId: id, quantity: getTradeCardQty('my', id, card?.availableQty || 1) };
  });
  const theirItems = theirCardIds.map(id => {
    const card = tradeWorkbench.theirCards.find(c => Number(c.cardId) === id);
    return { cardId: id, quantity: getTradeCardQty('their', id, card?.availableQty || 1) };
  });
  const noteInput = document.getElementById('trade-note-input');
  const note = (noteInput?.value || '').trim();

  const btn = document.getElementById('propose-trade-btn');
  await withButtonLock(btn, 'Enviando...', async () => {
    try {
      await Api.trades.create({
        partnerHandle: tradeWorkbench.partnerHandle,
        myCardIds,
        theirCardIds,
        myItems,
        theirItems,
        note: note || null
      });
      if (noteInput) noteInput.value = '';
      selectedMyTradeIds.clear();
      selectedTheirTradeIds.clear();
      selectedMyTradeQty.clear();
      selectedTheirTradeQty.clear();
      showToast(`Propuesta enviada a ${tradeWorkbench.partnerHandle}.`, 'success');
      await loadTradeWorkbench();
      setTradeSubTab('ledger');
    } catch (err) {
      showToast(err.message || 'No se pudo enviar la propuesta.', 'error');
    }
  });
}

async function updateTradeStatus(proposalId, status) {
  try {
    await Api.trades.updateStatus(proposalId, status);
    showToast(status === 'ACEPTADO'
      ? `Intercambio #${proposalId} aceptado · Cartas transferidas entre colecciones.`
      : `Propuesta #${proposalId} marcada como ${status}.`);
    await loadTradeWorkbench();
    if (status === 'ACEPTADO' && typeof loadInventory === 'function') {
      loadInventory().catch(() => {});
    }
  } catch (err) {
    showToast(err.message || 'No se pudo actualizar el estado.');
  }
}

// ============================================================================
// 8. MÓDULO 4 — MI COLECCIÓN (KPIS + GRÁFICO + INVENTARIO + PEDIDOS)
// ============================================================================
function normalizeInventoryResponse(data) {
  return {
    items: Array.isArray(data?.items) ? data.items : [],
    kpis: data?.kpis || {
      totalValue: 0,
      totalCost: 0,
      totalProfitLoss: 0,
      totalProfitLossPct: 0,
      totalCards: 0,
      uniqueCards: 0,
      topCardName: '—',
      topCardValue: 0,
      wishlistCount: 0
    },
    history: Array.isArray(data?.history) ? data.history : [],
    analytics: {
      byColor: Array.isArray(data?.analytics?.byColor) ? data.analytics.byColor : [],
      byRarity: Array.isArray(data?.analytics?.byRarity) ? data.analytics.byRarity : [],
      bySet: Array.isArray(data?.analytics?.bySet) ? data.analytics.bySet : []
    }
  };
}

async function loadInventory() {
  inventoryLoadError = false;
  try {
    const data = await Api.inventory.get();
    inventoryData = normalizeInventoryResponse(data);
  } catch (e) {
    console.error('Error cargando inventario:', e);
    inventoryLoadError = true;
    showToast('Error al cargar tu colección.', 'error');
  }
  renderInventoryModule();
}

function renderInventoryModule() {
  updatePortfolioKpis();
  renderPortfolioAnalytics();
  renderInventoryTable();
  if (activeModule === 'coleccion') renderPortfolioChart();
  if (activeModule === 'mercado') {
    if (marketCards.length) renderMarketTable();
    if (carouselCards.length) renderCarousel();
  }
}

function updatePortfolioKpis() {
  const k = inventoryData.kpis || {};
  const totalVal = Number(k.totalValue ?? 0);
  const totalCost = k.totalCost != null ? Number(k.totalCost) : totalVal;
  const totalPnl = k.totalProfitLoss != null ? Number(k.totalProfitLoss) : (totalVal - totalCost);
  const pnlPct = k.totalProfitLossPct != null
    ? Number(k.totalProfitLossPct)
    : (k.profitLossPct != null
      ? Number(k.profitLossPct)
      : (totalCost > 0 ? (totalPnl / totalCost) * 100 : 0));

  document.getElementById('sidebar-portfolio-val').textContent = formatEur(totalVal);
  const mobVal = document.getElementById('mobile-portfolio-val');
  if (mobVal) mobVal.textContent = formatEur(totalVal);
  document.getElementById('kpi-total-val').textContent = formatEur(totalVal);

  const pnlEl = document.getElementById('kpi-pnl-summary');
  if (pnlEl) {
    pnlEl.textContent = `Coste ${formatEur(totalCost)} · ${formatSignedEur(totalPnl)} (${formatSignedPct(pnlPct)})`;
    pnlEl.style.color = totalPnl >= 0 ? 'var(--pos)' : 'var(--neg)';
    pnlEl.title = pnlEl.textContent;
  }

  document.getElementById('kpi-total-cards').textContent = String(k.totalCards ?? 0);
  document.getElementById('kpi-unique-cards').textContent = `${k.uniqueCards ?? 0} únicas`;
  document.getElementById('kpi-top-card').textContent = k.topCardName || '—';
  document.getElementById('kpi-top-val').textContent = formatEur(k.topCardValue);
  document.getElementById('kpi-wish-count').textContent = String(k.wishlistCount ?? 0);
  const tabWish = document.getElementById('coltab-wish-count');
  if (tabWish) tabWish.textContent = String(k.wishlistCount ?? 0);
}

function normalizeAnalyticsBucket(b) {
  const key = String(b?.key ?? b?.code ?? b?.label ?? '').trim();
  const label = String(b?.label ?? b?.name ?? key).trim();
  const value = Number(b?.value ?? b?.totalValue ?? b?.amount ?? 0);
  const pct = Number(b?.percent ?? b?.percentage ?? b?.pct ?? b?.sharePct ?? 0);
  return { key, label, value, pct };
}

function toggleInvAnalyticsFilter(dim, val) {
  if (!dim) return;
  const normVal = String(val || '').trim();
  if (!normVal) return;
  if (invAnalyticsFilter[dim] && invAnalyticsFilter[dim].toLowerCase() === normVal.toLowerCase()) {
    invAnalyticsFilter[dim] = null;
  } else {
    invAnalyticsFilter[dim] = normVal;
    if (dim === 'rarity') {
      const rSel = document.getElementById('inv-rarity-filter');
      if (rSel && rSel.value !== 'ALL') rSel.value = 'ALL';
    }
  }
  renderPortfolioAnalytics();
  renderInventoryTable();
}

function renderPortfolioAnalytics() {
  const analytics = inventoryData.analytics || {};
  const colorEl = document.getElementById('analytics-by-color');
  const rarityEl = document.getElementById('analytics-by-rarity');
  const setEl = document.getElementById('analytics-by-set');
  if (!colorEl && !rarityEl && !setEl) return;

  const colorLabels = {
    W: 'Blanco',
    U: 'Azul',
    B: 'Negro',
    R: 'Rojo',
    G: 'Verde',
    C: 'Incoloro'
  };

  const renderBarRow = (leftHtml, value, pct, dim, filterVal) => {
    const safePct = Math.max(0, Math.min(100, Number(pct || 0)));
    const barW = safePct > 0 ? Math.max(2, safePct) : 0;
    const isAct = Boolean(invAnalyticsFilter[dim] && invAnalyticsFilter[dim].toLowerCase() === String(filterVal || '').toLowerCase());
    return `
      <button type="button" data-action="toggle-inv-analytics-filter" data-dim="${escapeHtml(dim)}" data-val="${escapeHtml(filterVal)}" aria-pressed="${isAct ? 'true' : 'false'}" class="analytics-filter-btn${isAct ? ' is-active' : ''} space-y-1">
        <div class="flex items-center justify-between gap-2 text-[11px]">
          <div class="flex items-center gap-1.5 min-w-0">${leftHtml}</div>
          <div class="mono-num text-[10px] shrink-0 flex items-center gap-1.5">
            <span class="font-semibold text-main">${formatEur(value)}</span>
            <span class="text-mut w-9 text-right">${safePct.toFixed(1)}%</span>
          </div>
        </div>
        <div class="h-1.5 w-full bg-alt rounded-[2px] overflow-hidden">
          <div class="h-full rounded-[2px]" style="width:${barW}%;background-color:var(--accent);"></div>
        </div>
      </button>
    `;
  };

  if (colorEl) {
    const colorBuckets = (Array.isArray(analytics.byColor) ? analytics.byColor : []).map(normalizeAnalyticsBucket);
    colorEl.innerHTML = colorBuckets.length
      ? colorBuckets.map(b => {
          const code = b.key.toUpperCase();
          const pip = ['W', 'U', 'B', 'R', 'G', 'C'].includes(code) ? code : 'C';
          const label = b.label && b.label.toUpperCase() !== pip ? b.label : (colorLabels[pip] || b.label || pip);
          return renderBarRow(
            `<span class="mana-pip mana-${pip}">${escapeHtml(pip)}</span><span class="text-main font-medium truncate">${escapeHtml(label)}</span>`,
            b.value,
            b.pct,
            'color',
            pip
          );
        }).join('')
      : `<div class="py-4 text-center mono-num text-[11px] text-mut">Sin datos de color</div>`;
  }

  if (rarityEl) {
    const rarityBuckets = (Array.isArray(analytics.byRarity) ? analytics.byRarity : []).map(normalizeAnalyticsBucket);
    rarityEl.innerHTML = rarityBuckets.length
      ? rarityBuckets.map(b => {
          const val = b.label || b.key || '—';
          return renderBarRow(
            `<span class="text-main font-medium truncate">${escapeHtml(val)}</span>`,
            b.value,
            b.pct,
            'rarity',
            val
          );
        }).join('')
      : `<div class="py-4 text-center mono-num text-[11px] text-mut">Sin datos de rareza</div>`;
  }

  if (setEl) {
    const setBuckets = (Array.isArray(analytics.bySet) ? analytics.bySet : []).map(normalizeAnalyticsBucket);
    setEl.innerHTML = setBuckets.length
      ? setBuckets.map(b => {
          const rawCode = (b.key || b.label || 'MTG').toUpperCase().replace(/^\[|\]$/g, '');
          const badge = `[${rawCode}]`;
          return renderBarRow(
            `<span class="mono-num text-[10px] font-bold text-acc shrink-0">${escapeHtml(badge)}</span>`,
            b.value,
            b.pct,
            'set',
            rawCode
          );
        }).join('')
      : `<div class="py-4 text-center mono-num text-[11px] text-mut">Sin ediciones registradas</div>`;
  }
}

function setCollectionTab(tab, shouldScroll = false, opts = {}) {
  collectionTab = tab === 'wishlist' ? 'wishlist' : 'inventory';
  const invPane = document.getElementById('collection-inventory-pane');
  const wishPane = document.getElementById('collection-wishlist-pane');
  const subtitle = document.getElementById('coltab-subtitle');

  if (invPane) invPane.classList.toggle('hidden', collectionTab !== 'inventory');
  if (wishPane) wishPane.classList.toggle('hidden', collectionTab !== 'wishlist');
  if (subtitle) {
    subtitle.textContent = collectionTab === 'wishlist'
      ? 'Cartas en seguimiento · Vista completa 63:88'
      : 'Gestión completa de copias';
  }

  document.querySelectorAll('.coltab-btn').forEach(btn => {
    const act = btn.getAttribute('data-coltab') === collectionTab;
    btn.classList.toggle('is-active', act);
    btn.setAttribute('aria-pressed', act ? 'true' : 'false');
  });

  if (!opts.skipHash && activeModule === 'coleccion') {
    syncHashUrl(collectionTab === 'wishlist' ? '#coleccion/deseados' : '#coleccion', false);
  }

  if (collectionTab === 'wishlist') {
    loadWishlistCards();
    if (shouldScroll && wishPane) {
      wishPane.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }
}

async function loadWishlistCards() {
  const container = document.getElementById('wishlist-grid-container');
  if (container) {
    container.innerHTML = `<div class="py-10 text-center mono-num text-xs text-mut">Cargando lista de deseados...</div>`;
  }
  try {
    const list = await Api.wishlist.cards();
    wishlistCards = Array.isArray(list) ? list : [];
    inventoryData.kpis.wishlistCount = wishlistCards.length;
    const wishEl = document.getElementById('kpi-wish-count');
    if (wishEl) wishEl.textContent = String(wishlistCards.length);
    const tabWish = document.getElementById('coltab-wish-count');
    if (tabWish) tabWish.textContent = String(wishlistCards.length);
  } catch (e) {
    wishlistCards = [];
    showToast('Error al cargar la lista de deseados.');
  }
  renderWishlistGrid();
}

function renderWishlistGrid() {
  const container = document.getElementById('wishlist-grid-container');
  if (!container) return;

  if (!wishlistCards.length) {
    container.innerHTML = `
      <div class="py-10 text-center space-y-3">
        <div class="space-y-1">
          <div class="text-xs font-semibold text-main">Tu lista de deseados está vacía.</div>
          <div class="mono-num text-[11px] text-mut">Abre la ficha de cualquier carta en el Explorador y pulsa <strong>☆ Añadir a Deseados</strong>.</div>
        </div>
        <button type="button" data-action="go-market" class="px-3 py-1.5 rounded-[4px] btn-acc mono-num text-[11px] font-semibold cursor-pointer">Ir al Explorador</button>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="deck-spoiler-grid">
      ${wishlistCards.map(c => `
        <article class="bg-surf border border-ui hover:border-[var(--accent)] rounded-[5px] overflow-hidden flex flex-col transition-colors">
          <div class="px-2 py-1 bg-surf border-b border-ui flex items-center justify-between gap-1 mono-num text-[10px]">
            <span class="font-bold text-acc">[${escapeHtml(c.setCode || 'MTG')}]</span>
            <span class="font-bold text-main">${formatEur(c.priceEur)}</span>
          </div>
          <div class="p-2 bg-main cursor-pointer" data-action="open-detail" data-card-id="${Number(c.id)}">
            <div class="mtg-card-frame">${buildCardImageHtml(c, 'normal')}</div>
          </div>
          <div class="px-2 py-1.5 bg-surf border-t border-ui flex-1 flex flex-col justify-between gap-1.5">
            <button data-action="open-detail" data-card-id="${Number(c.id)}" class="w-full text-left text-[11px] font-semibold text-main hover:text-[var(--accent)] truncate cursor-pointer" title="${escapeHtml(c.name)}">${escapeHtml(c.name)}</button>
            <div class="flex items-center justify-between gap-1 pt-1 border-t border-ui">
              <button data-action="add-cart" data-card-id="${Number(c.id)}" class="flex-1 py-1 rounded-[3px] btn-acc mono-num text-[10px] font-semibold cursor-pointer">+ Bandeja</button>
              <button type="button" data-action="toggle-wishlist" data-card-id="${Number(c.id)}" data-from="wishlist" title="Quitar de deseados" aria-label="Quitar ${escapeHtml(c.name)} de deseados" class="qty-btn rounded-[3px] bg-main border border-ui hover:border-[var(--neg)] mono-num text-[11px] text-mut hover:text-[var(--neg)] cursor-pointer">×</button>
            </div>
          </div>
        </article>
      `).join('')}
    </div>
  `;
}

function sortInventoryBy(key) {
  if (invSort.key === key) {
    invSort.dir = invSort.dir === 'asc' ? 'desc' : 'asc';
  } else {
    invSort = { key, dir: (key === 'unitPrice' || key === 'total' || key === 'quantity') ? 'desc' : 'asc' };
  }
  saveUserPrefs();
  renderInventoryTable();
}

function handleInventorySortSelect(val) {
  const [key, dir] = String(val || 'total:desc').split(':');
  if (!key) return;
  invSort = { key, dir: dir === 'asc' ? 'asc' : 'desc' };
  saveUserPrefs();
  renderInventoryTable();
}

async function addCardToInventory() {
  const hiddenEl = document.getElementById('inv-selected-card-key');
  const searchInput = document.getElementById('inv-card-search-input');
  const selectedKey = invSelectedCardKey || hiddenEl?.value || '';
  const qtyInput = document.getElementById('inv-add-qty');
  const qty = Math.max(1, parseInt(qtyInput.value, 10) || 1);
  const cond = document.getElementById('inv-add-cond').value || 'NM';
  const priceInput = document.getElementById('inv-add-price');
  const rawPrice = priceInput ? priceInput.value.trim() : '';
  const unitPrice = rawPrice !== '' && !Number.isNaN(Number(rawPrice)) && Number(rawPrice) >= 0
    ? Number(rawPrice)
    : null;

  if (!selectedKey) {
    showToast('Busca y selecciona una carta primero.');
    if (searchInput) searchInput.focus();
    return;
  }

  try {
    const { id: cardId, card } = await ensurePersistedCard(selectedKey);
    const updated = await Api.inventory.add(cardId, qty, cond, unitPrice);
    inventoryData = normalizeInventoryResponse(updated);
    invSelectedCardKey = '';
    if (hiddenEl) hiddenEl.value = '';
    if (searchInput) searchInput.value = '';
    qtyInput.value = 1;
    if (priceInput) priceInput.value = '';
    renderInventoryModule();
    if (decks.length) await loadDecks();
    showToast(`Añadidas ${qty}x ${card?.name || 'cartas'} (${cond}) a Mi Colección.`);
  } catch (err) {
    showToast(err.message || 'No se pudo añadir a la colección.');
  }
}

const INV_QTY_DEBOUNCE_MS = 900;
const INV_REORDER_DEBOUNCE_MS = 1250;
const inventoryDebounceTimers = new Map();
const inventoryPendingTargets = new Map();
let inventoryReorderTimer = null;
let inventoryInFlightSaves = 0;

function clearInventoryDebounceTimers() {
  inventoryDebounceTimers.forEach(t => clearTimeout(t));
  inventoryDebounceTimers.clear();
  inventoryPendingTargets.clear();
  if (inventoryReorderTimer) {
    clearTimeout(inventoryReorderTimer);
    inventoryReorderTimer = null;
  }
}

function scheduleInventoryReorder() {
  if (inventoryReorderTimer) {
    clearTimeout(inventoryReorderTimer);
  }
  inventoryReorderTimer = setTimeout(async () => {
    inventoryReorderTimer = null;
    if (inventoryDebounceTimers.size > 0 || inventoryInFlightSaves > 0) {
      scheduleInventoryReorder();
      return;
    }
    renderInventoryModule();
    if (decks.length) await loadDecks();
  }, INV_REORDER_DEBOUNCE_MS);
}

function applyPendingInventoryOptimisticOverrides(data) {
  if (!data || !Array.isArray(data.items) || inventoryPendingTargets.size === 0) return data;
  data.items.forEach(it => {
    const pendingQty = inventoryPendingTargets.get(Number(it.id));
    if (pendingQty !== undefined) {
      const marketPrice = Number(it.marketPrice ?? it.currentPrice ?? it.unitPrice ?? 0);
      const costPrice = Number(it.unitPrice ?? it.costBasis ?? marketPrice);
      const marketTotal = pendingQty * marketPrice;
      const costTotal = pendingQty * costPrice;
      const profitLoss = marketTotal - costTotal;
      it.quantity = pendingQty;
      it.marketTotal = marketTotal;
      it.costTotal = costTotal;
      it.profitLoss = profitLoss;
      it.profitLossPct = costTotal > 0 ? (profitLoss / costTotal) * 100 : 0;
    }
  });
  return data;
}

function updateInventoryDomOptimistically(item, targetQty) {
  const itemId = Number(item.id);
  const marketPrice = Number(item.marketPrice ?? item.currentPrice ?? item.unitPrice ?? 0);
  const costPrice = Number(item.unitPrice ?? item.costBasis ?? marketPrice);
  const marketTotal = targetQty * marketPrice;
  const costTotal = targetQty * costPrice;
  const profitLoss = marketTotal - costTotal;

  item.quantity = targetQty;
  item.marketTotal = marketTotal;
  item.costTotal = costTotal;
  item.profitLoss = profitLoss;
  item.profitLossPct = costTotal > 0 ? (profitLoss / costTotal) * 100 : 0;

  document.querySelectorAll(`[data-inv-qty-num="${itemId}"]`).forEach(el => {
    el.textContent = String(targetQty);
  });
  document.querySelectorAll(`input[data-change-action="inv-set"][data-item-id="${itemId}"]`).forEach(inp => {
    inp.value = String(targetQty);
  });
  document.querySelectorAll(`[data-inv-total-display="${itemId}"]`).forEach(el => {
    el.textContent = formatEur(marketTotal);
  });
}

async function stepInventoryQty(itemId, nextQty, cardName = '', delta = null) {
  const numId = Number(itemId);
  const items = Array.isArray(inventoryData?.items) ? inventoryData.items : [];
  const item = items.find(i => Number(i.id) === numId);

  let targetQty;
  if (delta !== null && delta !== undefined && !Number.isNaN(Number(delta)) && Number(delta) !== 0) {
    const current = item ? Number(item.quantity || 0) : Math.max(0, Number(nextQty || 0) - Number(delta));
    targetQty = current + Number(delta);
  } else {
    targetQty = Number(nextQty);
  }

  try {
    if (targetQty <= 0) {
      if (inventoryDebounceTimers.has(numId)) {
        clearTimeout(inventoryDebounceTimers.get(numId));
        inventoryDebounceTimers.delete(numId);
      }
      inventoryPendingTargets.delete(numId);
      const label = cardName ? `"${cardName}"` : 'esta carta';
      const confirmed = await openConfirmModal({
        title: 'Quitar de colección',
        message: `¿Quitar ${label} de tu colección?`,
        confirmLabel: 'Quitar',
        danger: true
      });
      if (!confirmed) {
        renderInventoryTable();
        return;
      }
      inventoryData = applyPendingInventoryOptimisticOverrides(
        normalizeInventoryResponse(await Api.inventory.remove(numId))
      );
      showToast('Carta eliminada de Mi Colección.', 'success');
      if (inventoryDebounceTimers.size === 0) {
        renderInventoryModule();
      }
      if (decks.length) await loadDecks();
      return;
    }

    const clamped = Math.min(999, Math.max(1, targetQty));
    inventoryPendingTargets.set(numId, clamped);
    if (item) {
      updateInventoryDomOptimistically(item, clamped);
    }

    // Reiniciar el temporizador global de reordenado cada vez que se toca cualquier carta
    scheduleInventoryReorder();

    if (inventoryDebounceTimers.has(numId)) {
      clearTimeout(inventoryDebounceTimers.get(numId));
    }

    const timer = setTimeout(async () => {
      inventoryDebounceTimers.delete(numId);
      const finalQty = inventoryPendingTargets.get(numId) ?? clamped;
      inventoryPendingTargets.delete(numId);
      inventoryInFlightSaves++;
      try {
        const fresh = normalizeInventoryResponse(await Api.inventory.updateQty(numId, finalQty));
        inventoryData = applyPendingInventoryOptimisticOverrides(fresh);
      } catch (err) {
        showToast(err.message || 'No se pudo actualizar la cantidad.', 'error');
        if (inventoryDebounceTimers.size === 0 && inventoryInFlightSaves <= 1) {
          await loadInventory();
        }
      } finally {
        inventoryInFlightSaves = Math.max(0, inventoryInFlightSaves - 1);
      }
    }, INV_QTY_DEBOUNCE_MS);
    inventoryDebounceTimers.set(numId, timer);
  } catch (err) {
    showToast(err.message || 'No se pudo actualizar la cantidad.', 'error');
  }
}

function setInventoryQty(itemId, rawVal, cardName = '') {
  const val = parseInt(rawVal, 10);
  stepInventoryQty(itemId, isNaN(val) ? 0 : val, cardName);
}

function setInventoryViewMode(mode) {
  inventoryViewMode = mode === 'table' ? 'table' : 'grid';
  saveUserPrefs();
  renderInventoryTable();
}

function computeInventoryItemMetrics(i) {
  const qty = Number(i?.quantity || 0);
  const marketPrice = Number(i?.marketPrice ?? i?.currentPrice ?? i?.unitPrice ?? 0);
  const costPrice = Number(i?.unitPrice ?? i?.costBasis ?? marketPrice);
  const marketTotal = i?.marketTotal != null ? Number(i.marketTotal) : (qty * marketPrice);
  const costTotal = i?.costTotal != null ? Number(i.costTotal) : (qty * costPrice);
  const profitLoss = i?.profitLoss != null ? Number(i.profitLoss) : (marketTotal - costTotal);
  const profitLossPct = i?.profitLossPct != null
    ? Number(i.profitLossPct)
    : (costTotal > 0 ? (profitLoss / costTotal) * 100 : 0);
  return { qty, marketPrice, costPrice, marketTotal, costTotal, profitLoss, profitLossPct };
}

function renderInventoryTable() {
  document.querySelectorAll('.iview-btn').forEach(btn => {
    const act = btn.getAttribute('data-iview') === inventoryViewMode;
    btn.classList.toggle('is-active', act);
    btn.setAttribute('aria-pressed', act ? 'true' : 'false');
  });

  const gridWrap = document.getElementById('inventory-grid-wrap');
  const tableWrap = document.getElementById('inventory-table-wrap');
  if (gridWrap) gridWrap.classList.toggle('hidden', inventoryViewMode !== 'grid');
  if (tableWrap) tableWrap.classList.toggle('hidden', inventoryViewMode !== 'table');

  document.querySelectorAll('[data-isort]').forEach(el => {
    const k = el.getAttribute('data-isort');
    el.textContent = invSort.key === k ? (invSort.dir === 'asc' ? '↑' : '↓') : '';
  });
  document.querySelectorAll('[data-isort-th]').forEach(th => {
    const k = th.getAttribute('data-isort-th');
    if (invSort.key === k) {
      th.setAttribute('aria-sort', invSort.dir === 'asc' ? 'ascending' : 'descending');
    } else {
      th.setAttribute('aria-sort', 'none');
    }
  });

  const sortSelect = document.getElementById('inv-sort-select');
  if (sortSelect) {
    const sortVal = `${invSort.key}:${invSort.dir}`;
    if (Array.from(sortSelect.options).some(o => o.value === sortVal)) {
      sortSelect.value = sortVal;
    }
  }

  const gridBody = document.getElementById('inventory-grid-body');
  const tbody = document.getElementById('inventory-table-body');

  if (inventoryLoadError) {
    if (gridBody) gridBody.innerHTML = `<div class="col-span-full">${renderErrorState('No se pudo cargar tu colección.', 'retry-inventory')}</div>`;
    if (tbody) tbody.innerHTML = `<tr><td colspan="8">${renderErrorState('No se pudo cargar tu colección.', 'retry-inventory')}</td></tr>`;
    return;
  }

  const rFilter = document.getElementById('inv-rarity-filter')?.value || 'ALL';
  const condFilter = document.getElementById('inv-cond-filter')?.value || 'ALL';
  const pnlFilter = document.getElementById('inv-pnl-filter')?.value || 'ALL';
  const tFilter = (document.getElementById('inv-text-filter')?.value || '').trim().toLowerCase();
  const totalItemsInCollection = (inventoryData.items || []).length;

  // Renderizar barra de filtros activos de cross-filtering
  const activeBar = document.getElementById('inv-active-filters-bar');
  if (activeBar) {
    const chips = [];
    if (invAnalyticsFilter.color) {
      chips.push(`<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-acc-soft mono-num text-[10px] font-semibold">Color: ${escapeHtml(invAnalyticsFilter.color)} <button type="button" data-action="toggle-inv-analytics-filter" data-dim="color" data-val="${escapeHtml(invAnalyticsFilter.color)}" aria-label="Quitar filtro de color" class="cursor-pointer leading-none">×</button></span>`);
    }
    if (invAnalyticsFilter.rarity) {
      chips.push(`<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-acc-soft mono-num text-[10px] font-semibold">Rareza: ${escapeHtml(invAnalyticsFilter.rarity)} <button type="button" data-action="toggle-inv-analytics-filter" data-dim="rarity" data-val="${escapeHtml(invAnalyticsFilter.rarity)}" aria-label="Quitar filtro de rareza" class="cursor-pointer leading-none">×</button></span>`);
    }
    if (invAnalyticsFilter.set) {
      chips.push(`<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-acc-soft mono-num text-[10px] font-semibold">Edición: [${escapeHtml(invAnalyticsFilter.set)}] <button type="button" data-action="toggle-inv-analytics-filter" data-dim="set" data-val="${escapeHtml(invAnalyticsFilter.set)}" aria-label="Quitar filtro de edición" class="cursor-pointer leading-none">×</button></span>`);
    }
    if (chips.length) {
      activeBar.innerHTML = `<span class="mono-num text-[10px] uppercase text-mut mr-1">Filtros activos:</span>${chips.join('')}<button type="button" data-action="clear-inv-filters" class="ml-auto mono-num text-[10px] text-mut hover:text-main underline cursor-pointer">Limpiar todos</button>`;
      activeBar.classList.remove('hidden');
    } else {
      activeBar.innerHTML = '';
      activeBar.classList.add('hidden');
    }
  }

  const getItemColors = (item) => {
    const colors = new Set();
    if (Array.isArray(item.colors) && item.colors.length) {
      item.colors.forEach(col => {
        const up = String(col || '').toUpperCase();
        if (['W', 'U', 'B', 'R', 'G', 'C'].includes(up)) colors.add(up);
      });
    } else {
      const cardRef = findCardByKey(item.cardId);
      const mana = Array.isArray(item.mana) ? item.mana : (Array.isArray(cardRef?.mana) ? cardRef.mana : []);
      mana.forEach(tok => {
        const up = String(tok || '').toUpperCase();
        ['W', 'U', 'B', 'R', 'G'].forEach(col => {
          if (up.includes(col)) colors.add(col);
        });
      });
    }
    if (!colors.size) colors.add('C');
    return colors;
  };

  const deckUsage = getCardDeckUsageMap();

  const rows = (inventoryData.items || []).filter(i => {
    if (rFilter !== 'ALL' && i.rarity !== rFilter) return false;
    if (condFilter !== 'ALL' && String(i.conditionGrade || 'NM').toUpperCase() !== condFilter) return false;
    if (invAnalyticsFilter.rarity && String(i.rarity || '').toLowerCase() !== invAnalyticsFilter.rarity.toLowerCase()) return false;
    if (invAnalyticsFilter.set && String(i.setCode || '').toUpperCase() !== invAnalyticsFilter.set.toUpperCase()) return false;
    if (invAnalyticsFilter.color && !getItemColors(i).has(invAnalyticsFilter.color.toUpperCase())) return false;
    if (pnlFilter !== 'ALL') {
      const m = computeInventoryItemMetrics(i);
      if (pnlFilter === 'GAIN' && m.profitLoss <= 0.009) return false;
      if (pnlFilter === 'LOSS' && m.profitLoss >= -0.009) return false;
    }
    if (tFilter && !(i.name || '').toLowerCase().includes(tFilter) && !(i.setCode || '').toLowerCase().includes(tFilter)) {
      return false;
    }
    return true;
  }).sort((a, b) => {
    const dir = invSort.dir === 'asc' ? 1 : -1;
    const ma = computeInventoryItemMetrics(a);
    const mb = computeInventoryItemMetrics(b);
    const va = invSort.key === 'total' ? ma.marketTotal : (invSort.key === 'unitPrice' ? ma.marketPrice : a[invSort.key]);
    const vb = invSort.key === 'total' ? mb.marketTotal : (invSort.key === 'unitPrice' ? mb.marketPrice : b[invSort.key]);
    if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
    return String(va ?? '').localeCompare(String(vb ?? '')) * dir;
  });

  const emptyInvHtml = totalItemsInCollection === 0
    ? `
      <div class="py-10 px-4 text-center space-y-3">
        <div class="text-xs text-mut">Tu colección aún no tiene cartas registradas.</div>
        <div class="flex flex-wrap items-center justify-center gap-2">
          <button type="button" data-action="go-market" class="px-3 py-1.5 rounded-[4px] btn-acc mono-num text-[11px] font-semibold cursor-pointer">Ir al Explorador</button>
          <button type="button" data-action="open-import-csv" class="px-3 py-1.5 rounded-[4px] bg-surf border border-ui hover:border-[var(--accent)] mono-num text-[11px] font-semibold text-main cursor-pointer">Importar CSV</button>
        </div>
      </div>
    `
    : `
      <div class="py-8 px-4 text-center space-y-2.5">
        <div class="text-xs text-mut">No hay cartas en tu colección con ese filtro.</div>
        <button type="button" data-action="clear-inv-filters" class="px-3 py-1.5 rounded-[4px] bg-surf border border-ui hover:border-[var(--accent)] mono-num text-[11px] font-semibold text-main cursor-pointer">Limpiar filtros</button>
      </div>
    `;

  if (gridBody) {
    gridBody.innerHTML = rows.length ? rows.map(i => {
      const m = computeInventoryItemMetrics(i);
      const hasPnl = Math.abs(m.profitLoss) >= 0.01;
      const pnlColor = m.profitLoss >= 0 ? 'var(--pos)' : 'var(--neg)';
      const line2Left = hasPnl
        ? `<span class="mono-num text-[10px] font-semibold truncate" style="color:${pnlColor}" title="Coste ${escapeHtml(formatEur(m.costTotal))} · ${escapeHtml(formatSignedPct(m.profitLossPct))}">${formatSignedEur(m.profitLoss)}</span>`
        : `<span class="mono-num text-[10px] text-mut truncate">${formatEur(m.marketPrice)}/u</span>`;
      const usedInDecks = deckUsage.getDecksForCard(i);
      const deckBadgeHtml = usedInDecks.length
        ? `<span class="mono-num text-[9px] font-semibold px-1 py-[1px] rounded-[3px] bg-acc-soft shrink-0" title="En: ${escapeHtml(usedInDecks.join(', '))}">En ${usedInDecks.length} ${usedInDecks.length === 1 ? 'mazo' : 'mazos'}</span>`
        : '';
      return `
        <article class="bg-surf border border-ui hover:border-[var(--accent)] rounded-[5px] overflow-hidden flex flex-col transition-colors">
          <div class="px-2 py-1 bg-surf border-b border-ui flex items-center justify-between gap-1 mono-num text-[10px]">
            <button type="button" data-action="open-inv-print-modal" data-item-id="${Number(i.id)}" data-card-name="${escapeHtml(i.name)}" title="Cambiar edición / colección" class="font-bold text-acc hover:underline truncate cursor-pointer"><span data-inv-qty-num="${Number(i.id)}">${m.qty}</span>x [${escapeHtml(i.setCode || 'MTG')}] ✎</button>
            <div class="flex items-center gap-1 shrink-0">
              ${deckBadgeHtml}
              <span class="px-1 rounded-[3px] solid-badge text-[9px] font-semibold text-mut shrink-0">${escapeHtml(i.conditionGrade || 'NM')}</span>
            </div>
          </div>
          <div class="p-2 bg-main cursor-pointer" data-action="open-detail" data-card-id="${Number(i.cardId)}">
            <div class="mtg-card-frame">${buildCardImageHtml(i, 'normal')}</div>
          </div>
          <div class="px-2 py-1.5 bg-surf border-t border-ui flex-1 flex flex-col justify-between gap-1.5">
            <div class="flex items-center justify-between gap-1">
              <button data-action="open-detail" data-card-id="${Number(i.cardId)}" class="text-left text-[11px] font-semibold text-main hover:text-[var(--accent)] truncate cursor-pointer" title="${escapeHtml(i.name)}">${escapeHtml(i.name)}</button>
              <span data-inv-total-display="${Number(i.id)}" class="mono-num text-[11px] font-bold text-main shrink-0">${formatEur(m.marketTotal)}</span>
            </div>
            <div class="inv-card-footer flex items-center justify-between gap-1 pt-1 border-t border-ui">
              ${line2Left}
              <div class="inline-flex items-center gap-1 shrink-0">
                <button type="button" data-action="inv-step" data-item-id="${Number(i.id)}" data-delta="-1" data-next-qty="${m.qty - 1}" data-card-name="${escapeHtml(i.name)}" title="Restar 1" aria-label="Restar 1 copia de ${escapeHtml(i.name)}" class="qty-btn rounded-[3px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-[11px] cursor-pointer">−</button>
                <button type="button" data-action="inv-step" data-item-id="${Number(i.id)}" data-delta="1" data-next-qty="${m.qty + 1}" data-card-name="${escapeHtml(i.name)}" title="Sumar 1" aria-label="Sumar 1 copia de ${escapeHtml(i.name)}" class="qty-btn rounded-[3px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-[11px] cursor-pointer">+</button>
                <button type="button" data-action="inv-step" data-item-id="${Number(i.id)}" data-next-qty="0" data-card-name="${escapeHtml(i.name)}" title="Quitar de colección" aria-label="Quitar ${escapeHtml(i.name)} de colección" class="qty-btn ml-1.5 rounded-[3px] bg-main border border-ui hover:border-[var(--neg)] mono-num text-[11px] text-mut hover:text-[var(--neg)] cursor-pointer">×</button>
              </div>
            </div>
          </div>
        </article>
      `;
    }).join('') : `<div class="col-span-full">${emptyInvHtml}</div>`;
  }

  if (!tbody) return;

  tbody.innerHTML = rows.length ? rows.map(i => {
    const m = computeInventoryItemMetrics(i);
    const hasPnl = Math.abs(m.profitLoss) >= 0.01;
    const pnlColor = m.profitLoss >= 0 ? 'var(--pos)' : 'var(--neg)';
    const usedInDecks = deckUsage.getDecksForCard(i);
    const deckBadgeHtml = usedInDecks.length
      ? `<span class="mono-num text-[9px] font-semibold px-1.5 py-[1px] rounded-[3px] bg-acc-soft ml-1.5" title="En: ${escapeHtml(usedInDecks.join(', '))}">En ${usedInDecks.length} ${usedInDecks.length === 1 ? 'mazo' : 'mazos'}</span>`
      : '';
    return `
      <tr class="hover:bg-[var(--surface-2)]/50">
        <td class="py-2 px-3.5">
          <div class="inline-flex items-center gap-1">
            <button type="button" data-action="inv-step" data-item-id="${Number(i.id)}" data-delta="-1" data-next-qty="${m.qty - 1}" data-card-name="${escapeHtml(i.name)}" aria-label="Restar 1 copia de ${escapeHtml(i.name)}" class="qty-btn rounded-[3px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-xs cursor-pointer">−</button>
            <input type="number" min="0" max="999" value="${m.qty}" data-change-action="inv-set" data-item-id="${Number(i.id)}" data-card-name="${escapeHtml(i.name)}" class="w-11 h-7 px-1 rounded-[3px] bg-surf border border-ui focus:border-[var(--accent)] mono-num text-xs font-bold text-main text-center" />
            <button type="button" data-action="inv-step" data-item-id="${Number(i.id)}" data-delta="1" data-next-qty="${m.qty + 1}" data-card-name="${escapeHtml(i.name)}" aria-label="Sumar 1 copia de ${escapeHtml(i.name)}" class="qty-btn rounded-[3px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-xs cursor-pointer">+</button>
          </div>
        </td>
        <td class="py-2 px-3">
          <div class="flex items-center gap-2.5">
            <div class="mtg-thumb-frame cursor-pointer" data-action="open-detail" data-card-id="${Number(i.cardId)}">${buildCardImageHtml(i, 'small')}</div>
            <button data-action="open-detail" data-card-id="${Number(i.cardId)}" class="text-xs font-semibold text-main hover:text-[var(--accent)] text-left cursor-pointer">${escapeHtml(i.name)}${deckBadgeHtml}</button>
          </div>
        </td>
        <td class="py-2 px-3 mono-num text-xs">
          <button type="button" data-action="open-inv-print-modal" data-item-id="${Number(i.id)}" data-card-name="${escapeHtml(i.name)}" title="Cambiar edición / colección" class="px-1.5 py-0.5 rounded-[3px] bg-main border border-ui hover:border-[var(--accent)] text-mut hover:text-main cursor-pointer">[${escapeHtml(i.setCode)}] ✎</button>
        </td>
        <td class="py-2 px-3 mono-num text-xs text-mut">${escapeHtml(i.rarity || '—')}</td>
        <td class="py-2 px-3 mono-num text-xs text-main">${escapeHtml(i.conditionGrade || 'NM')}</td>
        <td class="py-2 px-3 mono-num text-xs text-right text-mut" title="Coste unitario: ${escapeHtml(formatEur(m.costPrice))}">${formatEur(m.marketPrice)}</td>
        <td class="py-2 px-3.5 mono-num text-xs text-right">
          <div class="font-bold text-main">${formatEur(m.marketTotal)}</div>
          ${hasPnl ? `<div class="text-[10px] font-semibold" style="color:${pnlColor}">${formatSignedEur(m.profitLoss)} (${formatSignedPct(m.profitLossPct)})</div>` : ''}
        </td>
        <td class="py-2 px-3 text-right">
          <button data-action="inv-step" data-item-id="${Number(i.id)}" data-next-qty="0" data-card-name="${escapeHtml(i.name)}" class="mono-num text-[11px] text-mut hover:text-[var(--neg)] cursor-pointer">Quitar</button>
        </td>
      </tr>
    `;
  }).join('') : `<tr><td colspan="8">${emptyInvHtml}</td></tr>`;
}

// --- Exportar / Importar Colección CSV ---
async function exportInventoryCsv(btn) {
  await withButtonLock(btn, 'Exportando...', async () => {
    try {
      const csvText = await Api.inventory.exportCsv();
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'canje-mtg-coleccion.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('Colección exportada como canje-mtg-coleccion.csv.');
    } catch (err) {
      showToast(err.message || 'No se pudo exportar la colección CSV.');
    }
  });
}

function openImportCsvModal() {
  const fileInput = document.getElementById('import-csv-file');
  const ta = document.getElementById('import-csv-textarea');
  const resBox = document.getElementById('import-csv-result');
  if (fileInput) fileInput.value = '';
  if (ta) ta.value = '';
  if (resBox) {
    resBox.classList.add('hidden');
    resBox.innerHTML = '';
  }
  const modal = document.getElementById('import-csv-modal');
  if (modal) {
    const wasOpen = isOverlayOpen(modal);
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    openOverlayFocus(modal, wasOpen, ta);
  }
}

function closeImportCsvModal() {
  const modal = document.getElementById('import-csv-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    closeOverlayFocus(modal);
  }
}

function handleImportCsvFileChange(inputEl) {
  const file = inputEl?.files?.[0];
  if (!file) return;
  const ta = document.getElementById('import-csv-textarea');
  const reader = new FileReader();
  reader.onload = (ev) => {
    if (ta) ta.value = String(ev.target?.result || '');
  };
  reader.onerror = () => {
    showToast('No se pudo leer el archivo CSV seleccionado.');
  };
  reader.readAsText(file, 'utf-8');
}

async function submitImportCsv() {
  const ta = document.getElementById('import-csv-textarea');
  const resBox = document.getElementById('import-csv-result');
  const csv = (ta?.value || '').trim();
  if (!csv) {
    showToast('Selecciona un archivo o pega contenido CSV para importar.');
    return;
  }

  const btn = document.getElementById('import-csv-submit-btn');
  await withButtonLock(btn, 'Importando...', async () => {
    try {
      const res = await Api.inventory.importCsv(csv);
      if (res && res.inventory) {
        inventoryData = normalizeInventoryResponse(res.inventory);
      } else if (res && Array.isArray(res.items)) {
        inventoryData = normalizeInventoryResponse(res);
      } else {
        await loadInventory();
      }
      renderInventoryModule();
      if (decks.length) await loadDecks();

      const importedCount = res?.importedRows ?? res?.importedCount ?? res?.addedCount ?? res?.imported ?? 0;
      const notFound = Array.isArray(res?.notFound) ? res.notFound
        : (Array.isArray(res?.unmatched) ? res.unmatched
        : (Array.isArray(res?.missingCards) ? res.missingCards : []));

      closeImportCsvModal();
      if (notFound.length) {
        showToast(`Importadas ${importedCount} líneas CSV (${notFound.length} no encontradas: ${notFound.slice(0, 3).join(', ')}${notFound.length > 3 ? '...' : ''}).`);
      } else {
        showToast(`Importación CSV completada: ${importedCount} líneas añadidas a Mi Colección.`);
      }
    } catch (err) {
      if (resBox) {
        resBox.innerHTML = `<div style="color:var(--neg)">${escapeHtml(err.message || 'Error al importar el CSV.')}</div>`;
        resBox.classList.remove('hidden');
      }
      showToast(err.message || 'No se pudo importar el CSV.');
    }
  });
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
      <circle class="portfolio-dot" cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4.5" fill="var(--accent)" stroke="var(--surface)" stroke-width="1.5" style="cursor:pointer"
        data-chart-x="${c.x.toFixed(1)}"
        data-chart-y="${c.y.toFixed(1)}"
        data-chart-date="${escapeHtml(c.date)}"
        data-chart-val="${Number(c.val || 0)}" />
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
  const btn = document.getElementById('orders-history-toggle-btn');
  panel.classList.toggle('hidden', !ordersHistoryOpen);
  label.textContent = ordersHistoryOpen ? 'Ocultar ▴' : 'Mostrar ▾';
  if (btn) btn.setAttribute('aria-expanded', ordersHistoryOpen ? 'true' : 'false');
}

function renderOrdersHistory() {
  const badge = document.getElementById('orders-count-badge');
  const panel = document.getElementById('orders-history-panel');
  if (!badge || !panel) return;

  badge.textContent = `${ordersList.length} ${ordersList.length === 1 ? 'lote' : 'lotes'}`;
  if (!ordersList.length) {
    panel.innerHTML = `<div class="p-6 text-center text-xs text-mut">Todavía no has guardado ningún lote desde la Bandeja de Colección.</div>`;
    return;
  }

  panel.innerHTML = ordersList.map(o => `
    <div class="p-3.5 space-y-2 bg-surf">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="mono-num text-xs font-bold text-main">Lote #${escapeHtml(o.id)}</span>
          <span class="status-badge status-completado">GUARDADO</span>
          <span class="mono-num text-[10px] text-mut">${formatDateShort(o.createdAt)}</span>
        </div>
        <div class="mono-num text-xs font-bold text-acc">
          Ref. ${formatEur(o.subtotal ?? o.total)}
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        ${(o.items || []).map(it => `
          <div class="px-2.5 py-1.5 rounded-[4px] bg-main border border-ui flex items-center justify-between gap-2 text-xs">
            <span class="truncate"><strong class="mono-num text-acc">${it.quantity}x</strong> ${escapeHtml(it.cardName)} <span class="mono-num text-[10px] text-mut">[${escapeHtml(it.setCode)}]</span></span>
            <span class="mono-num text-[11px] font-semibold text-main shrink-0">${formatEur(it.unitPrice)}</span>
          </div>
        `).join('')}
      </div>
    </div>
  `).join('');
}

// ============================================================================
// 9. BANDEJA DE COLECCIÓN (AÑADIR EN LOTE) → TRASPASO A MI COLECCIÓN
// ============================================================================
function openCartDrawer(show) {
  if (show && !requireLoggedIn('Inicia sesión o regístrate para usar la Bandeja de Colección.')) return;
  const d = document.getElementById('cart-drawer');
  const cartBtn = document.getElementById('header-cart-btn');
  if (!d) return;
  const open = Boolean(show);
  const wasOpen = d.classList.contains('is-open');
  d.classList.toggle('is-open', open);
  d.setAttribute('aria-hidden', open ? 'false' : 'true');
  if (cartBtn) cartBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (open) {
    openOverlayFocus(d, wasOpen);
  } else if (wasOpen) {
    closeOverlayFocus(d);
  }
}

async function loadCart() {
  try {
    const data = await Api.cart.get();
    if (data) cartData = data;
  } catch (e) {
    console.error('Error cargando cesta:', e);
  }
  renderCart();
  cartInitialLoaded = true;
}

function triggerCartAddFeedback(btnEl, { pulseHeader = true } = {}) {
  if (btnEl && btnEl instanceof HTMLElement) {
    if (!btnEl.dataset.origCartLabel) {
      btnEl.dataset.origCartLabel = btnEl.innerHTML;
    }
    if (!btnEl.style.minWidth && btnEl.offsetWidth > 0) {
      btnEl.style.minWidth = `${btnEl.offsetWidth}px`;
    }
    btnEl.classList.add('cart-add-btn-anim');
    btnEl.classList.remove('is-added-sweep');
    void btnEl.offsetWidth;
    btnEl.classList.add('is-added-sweep');
    btnEl.textContent = '✓ Añadido';

    if (btnEl._cartSweepTimer) {
      clearTimeout(btnEl._cartSweepTimer);
    }
    btnEl._cartSweepTimer = setTimeout(() => {
      btnEl.classList.remove('is-added-sweep');
      if (btnEl.dataset.origCartLabel) {
        btnEl.innerHTML = btnEl.dataset.origCartLabel;
      }
      btnEl._cartSweepTimer = null;
    }, 1050);
  }

  if (pulseHeader) {
    const cartHeaderBtn = document.getElementById('header-cart-btn');
    if (cartHeaderBtn) {
      cartHeaderBtn.classList.remove('cart-badge-pulse');
      void cartHeaderBtn.offsetWidth;
      cartHeaderBtn.classList.add('cart-badge-pulse');
    }
  }
}

function resetCartAddFeedback(btnEl) {
  if (btnEl && btnEl instanceof HTMLElement) {
    if (btnEl._cartSweepTimer) {
      clearTimeout(btnEl._cartSweepTimer);
      btnEl._cartSweepTimer = null;
    }
    btnEl.classList.remove('is-added-sweep');
    if (btnEl.dataset.origCartLabel) {
      btnEl.innerHTML = btnEl.dataset.origCartLabel;
    }
  }
}

async function addToCart(cardKey, opts = {}) {
  if (!requireLoggedIn('Inicia sesión o regístrate para añadir cartas a la Bandeja.')) return;
  const triggerBtn = opts.triggerBtn || null;
  // Feedback visual inmediato en el botón pulsado (sin esperar latencia de red)
  triggerCartAddFeedback(triggerBtn, { pulseHeader: false });
  try {
    const { id: cardId, card } = await ensurePersistedCard(cardKey);
    const payload = {
      cardId: Number(cardId),
      seller: opts.seller || 'Colección',
      conditionGrade: opts.conditionGrade || card?.conditionGrade || 'NM',
      unitPrice: typeof opts.unitPrice === 'number' ? opts.unitPrice : Number(card?.priceEur || 0),
      quantity: opts.quantity || 1
    };

    cartData = await Api.cart.addItem(payload);
    renderCart();
    triggerCartAddFeedback(null, { pulseHeader: true });
    showToast(`Añadida a Bandeja: ${card?.name || 'Carta'} (${formatEur(payload.unitPrice)})`, 'success');
  } catch (err) {
    resetCartAddFeedback(triggerBtn);
    showToast(err.message || 'No se pudo añadir a la bandeja.', 'error');
  }
}

async function updateCartQty(itemId, delta) {
  try {
    cartData = await Api.cart.updateItem(itemId, delta);
    renderCart();
  } catch (err) {
    showToast(err.message || 'No se pudo actualizar la Bandeja.', 'error');
  }
}

async function clearCartAll() {
  if (!cartData.items || !cartData.items.length) return;
  if (!confirm('¿Vaciar toda la bandeja de colección?')) return;
  try {
    cartData = await Api.cart.clear();
    renderCart();
    showToast('Bandeja vaciada.', 'success');
  } catch (err) {
    showToast(err.message || 'No se pudo vaciar la Bandeja.', 'error');
  }
}

function renderCart() {
  const items = cartData.items || [];
  const totalUnits = cartData.totalUnits ?? items.reduce((a, b) => a + Number(b.quantity || 0), 0);
  const badgeEl = document.getElementById('header-cart-count');
  if (badgeEl) {
    badgeEl.textContent = String(totalUnits);
    if (cartInitialLoaded && totalUnits !== lastCartCount) {
      badgeEl.classList.remove('badge-pop');
      void badgeEl.offsetWidth;
      badgeEl.classList.add('badge-pop');
    }
  }
  const fabCountEl = document.getElementById('mobile-floating-tray-count');
  if (fabCountEl) {
    fabCountEl.textContent = String(totalUnits);
  }
  const clearBtn = document.getElementById('cart-clear-btn');
  if (clearBtn) {
    clearBtn.classList.toggle('hidden', items.length === 0);
  }
  lastCartCount = totalUnits;

  const summaryEl = document.getElementById('cart-sellers-summary');
  if (summaryEl) {
    summaryEl.textContent = `${items.length} ${items.length === 1 ? 'carta distinta' : 'cartas distintas'} · ${totalUnits} ${totalUnits === 1 ? 'copia' : 'copias'}`;
  }

  const container = document.getElementById('cart-items-container');
  if (!items.length) {
    container.innerHTML = `
      <div class="py-12 px-4 text-center space-y-3">
        <div class="text-xs text-mut">Tu bandeja está vacía. Añade cartas desde el Explorador o Mazos para guardarlas en lote en Mi Colección.</div>
        <button type="button" data-action="go-market-from-cart" class="px-3 py-1.5 rounded-[4px] btn-acc mono-num text-[11px] font-semibold cursor-pointer">Ir al Explorador</button>
      </div>
    `;
  } else {
    container.innerHTML = `
      <div class="border border-ui rounded-[5px] overflow-hidden bg-main divide-y divide-[var(--border)]">
        ${items.map(item => {
          const cardForImg = findCardByKey(item.cardId) || item;
          const lineSubtotal = Number(item.unitPrice || 0) * Number(item.quantity || 0);
          return `
            <div class="p-2.5 flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0">
                <div class="mtg-thumb-frame">${buildCardImageHtml(cardForImg, 'small')}</div>
                <div class="min-w-0">
                  <div class="text-xs font-semibold text-main truncate">${escapeHtml(item.name)}</div>
                  <div class="mono-num text-[10px] text-mut">[${escapeHtml(item.setCode)}] · ${escapeHtml(item.conditionGrade || 'NM')} · Ref. ${formatEur(item.unitPrice)}/u</div>
                  <div class="mono-num text-[11px] font-bold text-acc">${formatEur(lineSubtotal)}</div>
                </div>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button type="button" data-action="cart-qty" data-item-id="${Number(item.id)}" data-delta="-1" aria-label="Restar 1 copia de ${escapeHtml(item.name)}" class="qty-btn rounded-[3px] bg-surf border border-ui hover:border-[var(--accent)] mono-num text-xs cursor-pointer">−</button>
                <span class="mono-num text-xs font-bold text-main w-5 text-center">${Number(item.quantity)}</span>
                <button type="button" data-action="cart-qty" data-item-id="${Number(item.id)}" data-delta="1" aria-label="Sumar 1 copia de ${escapeHtml(item.name)}" class="qty-btn rounded-[3px] bg-surf border border-ui hover:border-[var(--accent)] mono-num text-xs cursor-pointer">+</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  const estimatedMarketValue = cartData.subtotal ?? items.reduce((acc, it) => acc + Number(it.unitPrice || 0) * Number(it.quantity || 0), 0);
  const pkgEl = document.getElementById('cart-pkg-count');
  const totEl = document.getElementById('cart-total');
  if (pkgEl) pkgEl.textContent = String(totalUnits);
  if (totEl) totEl.textContent = formatEur(estimatedMarketValue);
}

async function checkoutOrder() {
  if (!cartData.items || !cartData.items.length) {
    showToast('Añade alguna carta a la bandeja antes de guardar.');
    return;
  }

  const btn = document.getElementById('checkout-btn');
  await withButtonLock(btn, 'Guardando en colección...', async () => {
    try {
      const res = await Api.cart.checkout();
      if (res.cart) {
        cartData = res.cart;
        renderCart();
      }
      await Promise.all([loadInventory(), loadOrders()]);
      if (decks.length) await loadDecks();
      openCartDrawer(false);
      showToast(`Lote #${res.orderId || ''} guardado: cartas añadidas a Mi Colección.`.trim(), 'success');
    } catch (err) {
      showToast(err.message || 'Error al guardar el lote en Mi Colección.', 'error');
    }
  });
}

// ============================================================================
// 9B. ESTADO DE SINCRONIZACIÓN SCRYFALL BULK → H2 (SIDEBAR + MÓVIL COMPACTO)
// ============================================================================
function renderSyncStatus(data) {
  const dotEls = document.querySelectorAll('[data-sync-dot]');
  const textEls = document.querySelectorAll('[data-sync-text]');
  const btnEls = document.querySelectorAll('[data-action="trigger-bulk-sync"]');
  if (!textEls.length && !dotEls.length) return;

  const status = String(data?.status || 'IDLE').toUpperCase();
  const dbCount = data?.totalInDb ?? data?.totalCardsInDb ?? data?.totalCards ?? data?.cardCount ?? data?.catalogCount ?? allCatalogCards.length ?? 0;
  const progressCount = data?.processedCards ?? data?.importedCount ?? data?.syncedCount ?? data?.processedCount ?? data?.imported ?? data?.synced ?? dbCount;

  dotEls.forEach(dotEl => {
    dotEl.classList.remove('sync-dot-syncing', 'sync-dot-ok', 'sync-dot-err');
    if (status === 'SYNCING') dotEl.classList.add('sync-dot-syncing');
    else if (status === 'ERROR' || status === 'FAILED') dotEl.classList.add('sync-dot-err');
    else dotEl.classList.add('sync-dot-ok');
  });

  const fullLabel = status === 'SYNCING'
    ? `Sincronizando Scryfall... (${formatCountEs(progressCount)})`
    : `Catálogo H2: ${formatCountEs(dbCount)} cartas`;
  const compactLabel = status === 'SYNCING'
    ? `Sinc... (${formatCountEs(progressCount)})`
    : `H2: ${formatCountEs(dbCount)}`;
  const tooltipTitle = (status === 'ERROR' || status === 'FAILED')
    ? (data?.lastError || data?.message || data?.error || 'Error en última sincronización')
    : fullLabel;

  textEls.forEach(el => {
    const isCompact = el.dataset.syncCompact === 'true';
    el.textContent = isCompact ? compactLabel : fullLabel;
    el.title = tooltipTitle;
  });

  btnEls.forEach(btnEl => {
    const isCompact = btnEl.dataset.syncCompact === 'true';
    if (status === 'SYNCING') {
      btnEl.disabled = true;
      btnEl.textContent = isCompact ? 'Sinc...' : 'Sincronizando...';
    } else {
      btnEl.disabled = false;
      btnEl.textContent = isCompact ? '↻ Sinc.' : '↻ Sincronizar';
    }
  });
}

async function checkSyncStatus() {
  clearTimeout(syncPollTimer);
  syncPollTimer = null;

  try {
    const data = await Api.scryfall.syncStatus();
    renderSyncStatus(data);

    const status = String(data?.status || 'IDLE').toUpperCase();
    const prevStatus = lastSyncStatus;
    lastSyncStatus = status;

    if (status === 'SYNCING') {
      syncPollTimer = setTimeout(() => checkSyncStatus(), 3000);
    } else if (prevStatus === 'SYNCING') {
      await Promise.all([refreshMarket(), loadAllCatalogCards()]);
      const dbCount = data?.totalInDb ?? data?.totalCardsInDb ?? data?.totalCards ?? data?.cardCount ?? 0;
      if (status === 'ERROR' || status === 'FAILED') {
        showToast(data?.lastError || data?.message || 'Error al sincronizar catálogo Scryfall.', 'error');
      } else {
        showToast(`Catálogo H2 sincronizado: ${formatCountEs(dbCount)} cartas.`, 'success');
      }
    }
  } catch (e) {
    // Endpoint opcional o temporalmente no disponible: mantener pill discreta
    renderSyncStatus({ status: 'IDLE', totalInDb: allCatalogCards.length });
  }
}

async function triggerBulkSync() {
  if (!isAdminUser()) {
    showToast('Solo los administradores pueden lanzar la sincronización manual.', 'info');
    return;
  }
  const btnEls = document.querySelectorAll('[data-action="trigger-bulk-sync"]');
  try {
    btnEls.forEach(b => {
      b.disabled = true;
      b.textContent = b.dataset.syncCompact === 'true' ? 'Sinc...' : 'Iniciando...';
    });
    const res = await Api.scryfall.triggerSync(true);
    if (res && typeof res === 'object') {
      renderSyncStatus(res);
    }
    showToast('Sincronización Scryfall → H2 iniciada.', 'info');
    lastSyncStatus = 'SYNCING';
    await checkSyncStatus();
  } catch (err) {
    btnEls.forEach(b => {
      b.disabled = false;
      b.textContent = b.dataset.syncCompact === 'true' ? '↻ Sinc.' : '↻ Sincronizar';
    });
    showToast(err.message || 'No se pudo iniciar la sincronización.', 'error');
  }
}

// ============================================================================
// 9C. PALETA DE COMANDOS (Ctrl+K / Cmd+K)
// ============================================================================
function buildCommandPaletteBaseItems(query) {
  const q = String(query || '').trim().toLowerCase();
  const actions = [
    { id: 'nav-mercado', group: 'Acciones', label: 'Ir a 1. Explorador', hint: 'Módulo', run: () => switchModule('mercado') },
    { id: 'nav-mazos', group: 'Acciones', label: 'Ir a 2. Mazos', hint: 'Módulo', run: () => switchModule('mazos') },
    { id: 'nav-intercambios', group: 'Acciones', label: 'Ir a 3. Intercambios', hint: 'Módulo', run: () => switchModule('intercambios') },
    { id: 'nav-coleccion', group: 'Acciones', label: 'Ir a 4. Mi Colección', hint: 'Módulo', run: () => switchModule('coleccion') },
    { id: 'nav-amigos', group: 'Acciones', label: 'Ir a 5. Amigos', hint: 'Módulo', run: () => switchModule('amigos') },
    { id: 'nav-noticias', group: 'Acciones', label: 'Ir a 6. Noticias', hint: 'Módulo', run: () => switchModule('noticias') },
    ...(isAdminUser()
      ? [{ id: 'nav-admin', group: 'Acciones', label: 'Ir a 7. Panel de Admin', hint: 'Admin', run: () => switchModule('admin') }]
      : []),
    {
      id: 'toggle-theme',
      group: 'Acciones',
      label: `Cambiar tema a ${activeTheme === 'tiza' ? 'Carbón y Salvia' : 'Tiza y Jade'}`,
      hint: 'Tema',
      run: () => setTheme(activeTheme === 'tiza' ? 'carbon' : 'tiza')
    },
    { id: 'open-cart', group: 'Acciones', label: 'Abrir Bandeja de Colección', hint: 'Bandeja', run: () => openCartDrawer(true) },
    { id: 'sync-h2', group: 'Acciones', label: 'Sincronizar catálogo H2 (Scryfall)', hint: 'H2', run: () => triggerBulkSync() },
    { id: 'new-deck', group: 'Acciones', label: 'Crear nuevo mazo', hint: 'Mazos', run: () => { if (requireLoggedIn('Inicia sesión para crear un mazo.', 'mazos')) { switchModule('mazos'); openNewDeckModal(); } } },
    { id: 'open-scryfall', group: 'Acciones', label: 'Buscar en Scryfall API', hint: 'Scryfall', run: () => openScryfallModal('market', q) }
  ];

  const deckItems = (decks || []).map(d => ({
    id: `deck-${d.id}`,
    group: 'Mazos',
    label: d.name || `Mazo #${d.id}`,
    hint: d.format || 'Mazo',
    run: () => {
      activeDeckId = d.id;
      deckHubOpen = false;
      saveUserPrefs();
      switchModule('mazos');
    }
  }));

  const localCardsPool = [];
  const seen = new Set();
  [...marketCards, ...allCatalogCards, ...tickerCards].forEach(c => {
    if (!c) return;
    const k = getCardKey(c);
    if (seen.has(k)) return;
    seen.add(k);
    localCardsPool.push(c);
  });

  const filterByQuery = (it) => !q || `${it.label} ${it.hint} ${it.group}`.toLowerCase().includes(q);
  const filteredActions = actions.filter(filterByQuery);
  const filteredDecks = deckItems.filter(filterByQuery);
  const filteredCards = localCardsPool
    .filter(c => !q || (c.name || '').toLowerCase().includes(q) || (c.setCode || '').toLowerCase().includes(q))
    .slice(0, q ? 8 : 5)
    .map(c => {
      const k = registerTransientCard(c);
      return {
        id: `card-${k}`,
        group: 'Cartas',
        label: c.name || 'Carta',
        hint: `[${c.setCode || 'MTG'}] · ${formatEur(c.priceEur)}`,
        run: () => openCardPage(k)
      };
    });

  return [...filteredActions, ...filteredDecks, ...filteredCards];
}

function renderCommandPaletteList(items, isLoadingRemote = false) {
  const listEl = document.getElementById('cmd-palette-list');
  const inputEl = document.getElementById('cmd-palette-input');
  if (!listEl) return;

  cmdPaletteItems = items;
  cmdPaletteActiveIndex = items.length ? 0 : -1;

  if (!items.length && !isLoadingRemote) {
    listEl.innerHTML = `<div class="py-8 text-center mono-num text-xs text-mut">Sin coincidencias. Pulsa Esc para cerrar.</div>`;
    if (inputEl) inputEl.removeAttribute('aria-activedescendant');
    return;
  }

  let html = '';
  let lastGroup = '';
  items.forEach((it, idx) => {
    if (it.group !== lastGroup) {
      lastGroup = it.group;
      html += `<div class="px-2 pt-2 pb-1 mono-num text-[10px] font-bold uppercase text-mut">${escapeHtml(it.group)}</div>`;
    }
    const sel = idx === cmdPaletteActiveIndex;
    const optId = `cmd-opt-${idx}`;
    html += `
      <button id="${optId}" type="button" role="option" aria-selected="${sel ? 'true' : 'false'}" data-action="cmd-palette-exec" data-cmd-idx="${idx}" class="cmd-palette-item${sel ? ' is-selected' : ''}">
        <span class="text-xs font-medium text-main truncate">${escapeHtml(it.label)}</span>
        <span class="mono-num text-[10px] text-mut shrink-0">${escapeHtml(it.hint || '')}</span>
      </button>
    `;
  });

  if (isLoadingRemote) {
    html += `<div class="px-2 py-2 mono-num text-[10px] text-mut text-center">Buscando más cartas en el catálogo...</div>`;
  }

  listEl.innerHTML = html;
  if (inputEl) {
    if (cmdPaletteActiveIndex >= 0) inputEl.setAttribute('aria-activedescendant', `cmd-opt-${cmdPaletteActiveIndex}`);
    else inputEl.removeAttribute('aria-activedescendant');
  }
}

function updateCommandPaletteSelection(nextIdx) {
  const listEl = document.getElementById('cmd-palette-list');
  const inputEl = document.getElementById('cmd-palette-input');
  if (!listEl || !cmdPaletteItems.length) return;
  const total = cmdPaletteItems.length;
  cmdPaletteActiveIndex = ((nextIdx % total) + total) % total;
  const opts = Array.from(listEl.querySelectorAll('.cmd-palette-item[role="option"]'));
  opts.forEach((el, i) => {
    const sel = i === cmdPaletteActiveIndex;
    el.classList.toggle('is-selected', sel);
    el.setAttribute('aria-selected', sel ? 'true' : 'false');
  });
  const activeEl = opts[cmdPaletteActiveIndex];
  if (activeEl) {
    if (inputEl) inputEl.setAttribute('aria-activedescendant', activeEl.id);
    activeEl.scrollIntoView({ block: 'nearest' });
  }
}

function executeCommandPaletteItem(idx) {
  const item = cmdPaletteItems[idx];
  if (!item || typeof item.run !== 'function') return;
  closeCommandPalette();
  item.run();
}

function openCommandPalette() {
  const modal = document.getElementById('cmd-palette-modal');
  const input = document.getElementById('cmd-palette-input');
  if (!modal || !input) return;
  const wasOpen = isOverlayOpen(modal);
  input.value = '';
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  renderCommandPaletteList(buildCommandPaletteBaseItems(''), false);
  openOverlayFocus(modal, wasOpen, input);
}

function closeCommandPalette() {
  const modal = document.getElementById('cmd-palette-modal');
  if (cmdPaletteAbort) {
    cmdPaletteAbort.abort();
    cmdPaletteAbort = null;
  }
  clearTimeout(cmdPaletteDebounceTimer);
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  closeOverlayFocus(modal);
}

function handleCommandPaletteInput(rawVal) {
  const q = String(rawVal || '').trim();
  clearTimeout(cmdPaletteDebounceTimer);
  if (cmdPaletteAbort) {
    cmdPaletteAbort.abort();
    cmdPaletteAbort = null;
  }

  const baseItems = buildCommandPaletteBaseItems(q);
  if (q.length < 2) {
    renderCommandPaletteList(baseItems, false);
    return;
  }

  renderCommandPaletteList(baseItems, true);
  cmdPaletteDebounceTimer = setTimeout(async () => {
    const seq = ++cmdPaletteSeq;
    try {
      cmdPaletteAbort = new AbortController();
      const remote = await Api.cards.list({ q, limit: 8, fallbackScryfall: true }, { signal: cmdPaletteAbort.signal });
      if (seq !== cmdPaletteSeq) return;
      const modal = document.getElementById('cmd-palette-modal');
      if (!isOverlayOpen(modal)) return;

      const existingIds = new Set(baseItems.map(i => i.id));
      const extraCards = (Array.isArray(remote) ? remote : [])
        .map(c => {
          const k = registerTransientCard(c);
          return {
            id: `card-${k}`,
            group: 'Cartas',
            label: c.name || 'Carta',
            hint: `[${c.setCode || 'MTG'}] · ${formatEur(c.priceEur)}`,
            run: () => openCardPage(k)
          };
        })
        .filter(item => !existingIds.has(item.id));
      renderCommandPaletteList([...baseItems, ...extraCards], false);
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      if (seq !== cmdPaletteSeq) return;
      renderCommandPaletteList(baseItems, false);
    }
  }, 200);
}

// ============================================================================
// 10. INICIALIZACIÓN Y EVENTOS GLOBALES
// ============================================================================
document.addEventListener('DOMContentLoaded', async () => {
  loadUserPrefs();

  let savedTheme = null;
  try {
    const t = localStorage.getItem(THEME_STORAGE_KEY);
    if (t && THEMES[t]) savedTheme = t;
  } catch (e) {}

  if (savedTheme) {
    setTheme(savedTheme, true, { persist: true });
  } else {
    setTheme(getSystemTheme(), true, { persist: false });
  }

  try {
    const mq = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
    if (mq && typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', (ev) => {
        try {
          const manual = localStorage.getItem(THEME_STORAGE_KEY);
          if (manual && THEMES[manual]) return;
        } catch (e) {}
        setTheme(ev.matches ? 'carbon' : 'tiza', true, { persist: false });
      });
    }
  } catch (e) {}
  updateMarketSearchClearBtn();

  // Listeners del modal de confirmación accesible
  const confirmModalEl = document.getElementById('confirm-modal');
  const confirmOkBtn = document.getElementById('confirm-modal-ok-btn');
  const confirmCancelBtn = document.getElementById('confirm-modal-cancel-btn');
  const confirmCloseBtn = document.getElementById('confirm-modal-close-btn');
  if (confirmModalEl) {
    confirmModalEl.addEventListener('click', (e) => {
      if (e.target === confirmModalEl) resolveConfirmModal(false);
    });
  }
  if (confirmOkBtn) confirmOkBtn.addEventListener('click', () => resolveConfirmModal(true));
  if (confirmCancelBtn) confirmCancelBtn.addEventListener('click', () => resolveConfirmModal(false));
  if (confirmCloseBtn) confirmCloseBtn.addEventListener('click', () => resolveConfirmModal(false));

  // Cargar datos iniciales desde el backend
  await loadAuthSession();
  const bootTasks = [
    loadAllCatalogCards(),
    loadMarketTicker()
  ];
  if (currentUser.loggedIn) {
    bootTasks.push(loadInventory(), loadCart());
  } else {
    clearUserScopedState();
  }
  await Promise.all(bootTasks);

  if (window.location.hash && window.location.hash !== '#') {
    await applyHashRoute(window.location.hash);
  } else {
    await switchModule('mercado', { replaceHash: true });
  }
  checkSyncStatus();

  window.addEventListener('hashchange', () => {
    if (window.location.hash === lastSyncedHash) return;
    applyHashRoute(window.location.hash);
  });

  // Búsquedas recientes en foco del buscador de Mercado
  const marketSearchInput = document.getElementById('market-search-input');
  if (marketSearchInput) {
    marketSearchInput.addEventListener('focus', () => renderRecentSearchChips(true));
  }

  // Renombrado inline de mazo (Enter guarda, Escape cancela)
  const deckRenameInput = document.getElementById('deck-rename-input');
  if (deckRenameInput) {
    deckRenameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        saveDeckInlineRename();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        cancelDeckInlineRename();
      }
    });
  }

  // Categoría personalizada del inspector de mazos: Enter guarda, Escape cierra
  const deckCustomCatInput = document.getElementById('deck-insp-custom-cat-input');
  if (deckCustomCatInput) {
    deckCustomCatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        saveDeckInspectorCustomCategory();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        const wrap = document.getElementById('deck-insp-custom-cat-wrap');
        if (wrap) wrap.classList.add('hidden');
        deckCustomCatInput.value = '';
        const sel = document.getElementById('deck-insp-category-select');
        if (sel && activeDeckPreviewCard) {
          sel.value = activeDeckPreviewCard.category || activeDeckPreviewCard.groupTitle || 'Other';
        }
      }
    });
  }

  // Paleta de comandos: input + teclado
  const cmdInput = document.getElementById('cmd-palette-input');
  if (cmdInput) {
    cmdInput.addEventListener('input', (e) => handleCommandPaletteInput(e.target.value));
    cmdInput.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        updateCommandPaletteSelection(cmdPaletteActiveIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        updateCommandPaletteSelection(cmdPaletteActiveIndex - 1);
      } else if (e.key === 'Enter') {
        if (cmdPaletteActiveIndex >= 0 && cmdPaletteItems[cmdPaletteActiveIndex]) {
          e.preventDefault();
          executeCommandPaletteItem(cmdPaletteActiveIndex);
        }
      }
    });
  }

  // Buscadores en vivo con autocompletado + teclado (Mazos y Mi Colección)
  const deckSearchInput = document.getElementById('deck-card-search-input');
  if (deckSearchInput) {
    deckSearchInput.addEventListener('input', (e) => handleDeckCardSearchInput(e.target.value));
    deckSearchInput.addEventListener('keydown', (e) => handleLiveSearchKeydown(e, 'deck'));
  }
  const invSearchInput = document.getElementById('inv-card-search-input');
  if (invSearchInput) {
    invSearchInput.addEventListener('input', (e) => handleInvCardSearchInput(e.target.value));
    invSearchInput.addEventListener('keydown', (e) => handleLiveSearchKeydown(e, 'inv'));
  }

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

  // Transición suave cuando termina de cargar la imagen progresiva de alta resolución
  document.addEventListener('load', (e) => {
    const target = e.target;
    if (!target || target.tagName !== 'IMG') return;
    if (target.classList.contains('mtg-img-hi')) {
      target.classList.add('is-loaded');
    }
  }, true);

  // Fallback seguro de imágenes (captura eventos de error sin inline JS)
  document.addEventListener('error', (e) => {
    const target = e.target;
    if (!target || target.tagName !== 'IMG' || !target.dataset.fallback) return;
    if (!target.dataset.fb) {
      target.dataset.fb = '1';
      target.src = target.dataset.fallback;
    } else {
      target.style.display = 'none';
      const frame = target.closest('.mtg-card-frame, .mtg-thumb-frame, .live-search-thumb');
      if (frame) {
        frame.classList.add('img-fallback-active');
        frame.dataset.cardFallbackName = target.alt || 'Carta MTG';
      }
    }
  }, true);

  // Delegación global de clics (sin interpolación JS inline)
  document.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'import-csv-modal') {
      if (e.target.dataset.bd === '1') closeImportCsvModal();
      return;
    }
    if (!e.target.closest('#portfolio-chart-wrap')) hideChartTooltip();
    if (!e.target.closest('.live-search-wrap')) closeAllLiveSearchDropdowns();
    if (!e.target.closest('#market-search-input') && !e.target.closest('#market-recent-searches')) {
      renderRecentSearchChips(false);
    }

    const dot = e.target.closest('.portfolio-dot');
    if (dot) {
      showChartTooltip(
        Number(dot.dataset.chartX),
        Number(dot.dataset.chartY),
        dot.dataset.chartDate || '',
        Number(dot.dataset.chartVal || 0)
      );
      return;
    }

    const actionEl = e.target.closest('[data-action]');
    if (!actionEl) return;

    const action = actionEl.dataset.action;
    if (action === 'open-cmd-palette') {
      openCommandPalette();
    } else if (action === 'cmd-palette-exec') {
      executeCommandPaletteItem(Number(actionEl.dataset.cmdIdx));
    } else if (action === 'set-market-view') {
      setMarketViewMode(actionEl.dataset.mview || 'table');
    } else if (action === 'set-market-feed') {
      setMarketFeedMode(actionEl.dataset.mfeed || 'for_you');
    } else if (action === 'load-more-market') {
      loadMoreMarketCards();
    } else if (action === 'apply-recent-search') {
      const q = actionEl.dataset.query || '';
      searchQuery = q;
      const inp = document.getElementById('market-search-input');
      if (inp) inp.value = q;
      updateMarketSearchClearBtn();
      renderRecentSearchChips(false);
      renderSyntaxChips();
      syncHashUrl(q ? `#mercado?q=${encodeURIComponent(q)}` : '#mercado', true);
      loadMarketTable();
    } else if (action === 'clear-recent-searches') {
      clearRecentSearches();
    } else if (action === 'copy-card-link') {
      const url = activeCardPageId
        ? `${window.location.origin}${window.location.pathname}#carta/${encodeURIComponent(activeCardPageId)}`
        : window.location.href;
      copyTextToClipboard(url)
        .then(() => showToast('Enlace de carta copiado al portapapeles.', 'success'))
        .catch(() => showToast('No se pudo copiar el enlace.', 'error'));
    } else if (action === 'copy-deck-link') {
      const deck = getActiveDeck();
      const url = deck
        ? `${window.location.origin}${window.location.pathname}#mazos/${encodeURIComponent(deck.id)}`
        : window.location.href;
      copyTextToClipboard(url)
        .then(() => showToast('Enlace del mazo copiado al portapapeles.', 'success'))
        .catch(() => showToast('No se pudo copiar el enlace.', 'error'));
    } else if (action === 'start-deck-rename') {
      startDeckInlineRename();
    } else if (action === 'save-deck-rename') {
      saveDeckInlineRename();
    } else if (action === 'cancel-deck-rename') {
      cancelDeckInlineRename();
    } else if (action === 'hyper-preset') {
      const drawn = Number(actionEl.dataset.drawn || 7);
      const nInput = document.getElementById('hyper-n-drawn');
      if (nInput) nInput.value = String(drawn);
      renderHypergeomWidget();
    } else if (action === 'auto-balance-trade') {
      autoBalanceMyTradeOffer();
    } else if (action === 'clear-trade-side') {
      clearTradeSide(actionEl.dataset.side || 'my');
    } else if (action === 'toggle-trade-only-missing') {
      toggleTradeOnlyMissing();
    } else if (action === 'remove-trade-chip') {
      toggleTradeCard(actionEl.dataset.side || 'my', Number(actionEl.dataset.cardId));
    } else if (action === 'toggle-inv-analytics-filter') {
      toggleInvAnalyticsFilter(actionEl.dataset.dim || '', actionEl.dataset.val || '');
    } else if (action === 'toggle-syntax') {
      toggleSyntaxFilter(actionEl.dataset.token || '');
    } else if (action === 'open-detail') {
      if (actionEl.dataset.cardId) openCardDetailModal(actionEl.dataset.cardId);
    } else if (action === 'open-card-page') {
      if (actionEl.dataset.cardId) openCardPage(actionEl.dataset.cardId);
    } else if (action === 'close-card-page') {
      closeCardPage();
    } else if (action === 'add-inv-quick') {
      if (actionEl.dataset.cardId) {
        quickAddCardToInventory(actionEl.dataset.cardId, actionEl.dataset.cond || 'NM');
      }
    } else if (action === 'add-cart') {
      if (actionEl.dataset.cardId) addToCart(actionEl.dataset.cardId, { triggerBtn: actionEl });
    } else if (action === 'add-cart-offer') {
      addToCart(actionEl.dataset.cardId, {
        seller: 'Colección',
        conditionGrade: actionEl.dataset.cond || 'NM',
        unitPrice: Number(actionEl.dataset.price || 0),
        triggerBtn: actionEl
      });
    } else if (action === 'add-deck') {
      if (actionEl.dataset.cardId) addCardToActiveDeck(actionEl.dataset.cardId);
    } else if (action === 'deck-autocomplete-pick') {
      pickDeckAutocompleteCard(actionEl.dataset.cardKey || '');
    } else if (action === 'inv-autocomplete-pick') {
      pickInvAutocompleteCard(actionEl.dataset.cardKey || '');
    } else if (action === 'trigger-bulk-sync') {
      triggerBulkSync();
    } else if (action === 'reshuffle-market') {
      reshuffleMarket();
    } else if (action === 'reshuffle-catalog') {
      reshuffleCatalog();
    } else if (action === 'clear-market-search') {
      clearSearchInput();
    } else if (action === 'retry-market') {
      loadMarketTable(true);
    } else if (action === 'retry-deck-tokens') {
      const activeDeck = getActiveDeck();
      if (activeDeck) {
        deckTokensCache.delete(getDeckTokensCacheKey(activeDeck));
        renderDeckModule();
      }
    } else if (action === 'retry-carousel') {
      loadCarousel();
    } else if (action === 'retry-card-page') {
      if (lastCardPageKey) openCardPage(lastCardPageKey);
    } else if (action === 'select-card-print') {
      selectCardPrint(Number(actionEl.dataset.printIdx));
    } else if (action === 'open-deck-print-modal') {
      openDeckPrintModal(actionEl.dataset.deckCardId, actionEl.dataset.cardName);
    } else if (action === 'open-inv-print-modal') {
      openInventoryPrintModal(actionEl.dataset.itemId, actionEl.dataset.cardName);
    } else if (action === 'apply-deck-print') {
      applyDeckPrintSelection(Number(actionEl.dataset.printIdx));
    } else if (action === 'save-deck-custom-cat') {
      saveDeckInspectorCustomCategory();
    } else if (action === 'show-decks-hub') {
      showDecksHub();
    } else if (action === 'open-deck-box') {
      if (actionEl.dataset.deckId) selectDeck(actionEl.dataset.deckId);
    } else if (action === 'open-edit-deck-modal') {
      openEditDeckModal(actionEl.dataset.deckId || activeDeckId);
    } else if (action === 'delete-deck-box') {
      if (actionEl.dataset.deckId) {
        deleteActiveDeck(actionEl.dataset.deckId);
      }
    } else if (action === 'pick-edit-deck-cover') {
      const inp = document.getElementById('edit-deck-cover-input');
      if (inp) {
        inp.value = actionEl.dataset.coverUrl || '';
        updateEditDeckCoverPreview(inp.value);
      }
    } else if (action === 'clear-edit-deck-cover') {
      const inp = document.getElementById('edit-deck-cover-input');
      if (inp) {
        inp.value = '';
        updateEditDeckCoverPreview('');
      }
    } else if (action === 'set-social-tab') {
      setSocialTab(actionEl.dataset.stab || 'ranking');
    } else if (action === 'send-friend-req') {
      if (actionEl.dataset.handle) sendFriendRequestTo(actionEl.dataset.handle);
    } else if (action === 'accept-friend-req') {
      if (actionEl.dataset.friendshipId) acceptFriendRequest(actionEl.dataset.friendshipId);
    } else if (action === 'remove-friendship') {
      if (actionEl.dataset.friendshipId) removeFriendshipById(actionEl.dataset.friendshipId, actionEl.dataset.confirmLabel || 'eliminar');
    } else if (action === 'open-friend-collection') {
      if (actionEl.dataset.friendId) {
        openFriendCollection(actionEl.dataset.friendId, { initialTab: actionEl.dataset.initialTab || 'collection' });
      }
    } else if (action === 'close-friend-collection') {
      closeFriendCollection();
    } else if (action === 'set-friend-profile-tab') {
      setFriendProfileTab(actionEl.dataset.fptab || 'collection');
    } else if (action === 'open-friend-deck') {
      if (actionEl.dataset.deckId) openFriendDeck(actionEl.dataset.deckId);
    } else if (action === 'close-friend-deck') {
      closeFriendDeck();
    } else if (action === 'set-friend-deck-view') {
      setFriendDeckView(actionEl.dataset.fdview || 'list');
    } else if (action === 'open-friend-chat') {
      if (actionEl.dataset.friendId) openSocialChat(actionEl.dataset.friendId);
    } else if (action === 'set-fcol-view') {
      setFriendCollectionView(actionEl.dataset.fview || 'grid');
    } else if (action === 'reset-fcol-filters') {
      resetFriendCollectionFilters();
    } else if (action === 'retry-scryfall') {
      runScryfallSearch();
    } else if (action === 'retry-inventory') {
      loadInventory();
    } else if (action === 'go-market') {
      switchModule('mercado');
    } else if (action === 'go-market-from-cart') {
      openCartDrawer(false);
      switchModule('mercado');
    } else if (action === 'clear-inv-filters') {
      invAnalyticsFilter = { color: null, rarity: null, set: null };
      const rSel = document.getElementById('inv-rarity-filter');
      const cSel = document.getElementById('inv-cond-filter');
      const pSel = document.getElementById('inv-pnl-filter');
      const tInp = document.getElementById('inv-text-filter');
      if (rSel) rSel.value = 'ALL';
      if (cSel) cSel.value = 'ALL';
      if (pSel) pSel.value = 'ALL';
      if (tInp) tInp.value = '';
      renderPortfolioAnalytics();
      renderInventoryTable();
    } else if (action === 'set-inv-view') {
      setInventoryViewMode(actionEl.dataset.iview || 'grid');
    } else if (action === 'export-inv-csv') {
      exportInventoryCsv(actionEl);
    } else if (action === 'open-import-csv') {
      openImportCsvModal();
    } else if (action === 'close-import-csv') {
      closeImportCsvModal();
    } else if (action === 'submit-import-csv') {
      submitImportCsv();
    } else if (action === 'toggle-wishlist') {
      toggleWishlist(Number(actionEl.dataset.cardId), actionEl.dataset.from || 'modal');
    } else if (action === 'open-scryfall-market') {
      openScryfallModal('market', actionEl.dataset.query || '');
    } else if (action === 'import-scryfall') {
      importScryfallCard(Number(actionEl.dataset.idx), actionEl.dataset.target || 'catalog');
    } else if (action === 'deck-qty') {
      e.stopPropagation();
      changeDeckCardQty(Number(actionEl.dataset.cardId), Number(actionEl.dataset.delta));
    } else if (action === 'preview-deck') {
      const gIdx = Number(actionEl.dataset.gidx);
      const cIdx = Number(actionEl.dataset.cidx);
      if (window.innerWidth <= 1024) {
        const deck = getActiveDeck();
        const card = deck?.groups?.[gIdx]?.cards?.[cIdx];
        const cardId = actionEl.dataset.cardId || card?.cardId || card?.id;
        if (cardId) openCardDetailModal(cardId);
      } else {
        previewDeckCardByIdx(gIdx, cIdx);
      }
    } else if (action === 'hand-card-click') {
      const idx = Number(actionEl.dataset.handIdx);
      if (mulliganSelectingBottom) {
        toggleHandCardBottom(idx);
      } else if (currentHandShown[idx]) {
        if (window.innerWidth <= 1024) {
          const cardId = currentHandShown[idx].cardId || currentHandShown[idx].id;
          if (cardId) openCardDetailModal(cardId);
        } else {
          previewDeckCardObject(currentHandShown[idx]);
        }
      }
    } else if (action === 'trade-status') {
      updateTradeStatus(Number(actionEl.dataset.proposalId), actionEl.dataset.status || 'PENDIENTE');
    } else if (action === 'inv-step') {
      stepInventoryQty(
        Number(actionEl.dataset.itemId),
        Number(actionEl.dataset.nextQty),
        actionEl.dataset.cardName || '',
        actionEl.dataset.delta !== undefined ? Number(actionEl.dataset.delta) : null
      );
    } else if (action === 'set-trade-subtab') {
      setTradeSubTab(actionEl.dataset.ttab || 'workbench');
    } else if (action === 'open-trade-ledger') {
      switchModule('intercambios').then(() => setTradeSubTab('ledger'));
    } else if (action === 'open-friend-trades') {
      const h = actionEl.dataset.friendHandle || '';
      switchModule('intercambios').then(() => {
        setTradeSubTab('ledger');
        const sel = document.getElementById('trade-ledger-partner-filter');
        if (sel && h) {
          sel.value = h;
          renderTradeProposals();
        }
      });
    } else if (action === 'copy-trade-summary') {
      if (actionEl.dataset.proposalId) copyTradeSummaryToClipboard(Number(actionEl.dataset.proposalId));
    } else if (action === 'export-trades-csv') {
      exportTradeLedgerCsv();
    } else if (action === 'open-notif-trade') {
      if (actionEl.dataset.notifId) markNotificationRead(actionEl.dataset.notifId);
      switchModule('intercambios').then(() => setTradeSubTab('ledger'));
    } else if (action === 'set-notif-filter') {
      setNotificationFilter(actionEl.dataset.nfilter || 'all');
    } else if (action === 'mark-all-notifs-read') {
      markAllNotificationsRead();
    } else if (action === 'mark-notif-read') {
      if (actionEl.dataset.notifId) markNotificationRead(actionEl.dataset.notifId);
    } else if (action === 'open-notif-chat') {
      if (actionEl.dataset.notifId) markNotificationRead(actionEl.dataset.notifId);
      if (actionEl.dataset.friendId) {
        switchModule('amigos').then(() => openSocialChat(Number(actionEl.dataset.friendId)));
      }
    } else if (action === 'notif-accept-friend') {
      if (actionEl.dataset.notifId) markNotificationRead(actionEl.dataset.notifId);
      if (actionEl.dataset.friendshipId) {
        acceptFriendRequest(actionEl.dataset.friendshipId).then(() => renderNotificationsView());
      }
    } else if (action === 'notif-reject-friend') {
      if (actionEl.dataset.notifId) markNotificationRead(actionEl.dataset.notifId);
      if (actionEl.dataset.friendshipId) {
        removeFriendshipById(actionEl.dataset.friendshipId, 'rechazar').then(() => renderNotificationsView());
      }
    } else if (action === 'cart-qty') {
      updateCartQty(Number(actionEl.dataset.itemId), Number(actionEl.dataset.delta));
    } else if (action === 'admin-toggle-role') {
      toggleAdminUserRole(Number(actionEl.dataset.userId), actionEl.dataset.nextRole || 'USER', actionEl.dataset.handle || '');
    } else if (action === 'admin-reset-pass') {
      promptAdminResetPassword(Number(actionEl.dataset.userId), actionEl.dataset.handle || '');
    } else if (action === 'admin-toggle-status') {
      toggleAdminUserStatus(Number(actionEl.dataset.userId), actionEl.dataset.nextActive === 'true', actionEl.dataset.handle || '');
    }
  });

  // Delegación global de cambios (checkboxes e inputs numéricos)
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-change-action]');
    if (!el) return;
    const action = el.dataset.changeAction;
    if (action === 'toggle-trade') {
      toggleTradeCard(el.dataset.side || 'my', Number(el.dataset.cardId));
    } else if (action === 'trade-qty') {
      setTradeCardQty(el.dataset.side || 'my', Number(el.dataset.cardId), el.value, Number(el.dataset.maxQty || 1));
    } else if (action === 'inv-set') {
      setInventoryQty(Number(el.dataset.itemId), el.value, el.dataset.cardName || '');
    } else if (action === 'import-csv-file') {
      handleImportCsvFileChange(el);
    }
  });

  // Delegación global de hover para inspectores 63:88 y puntos del gráfico
  let hoverInspectTimer = null;
  document.addEventListener('mouseover', (e) => {
    const dot = e.target.closest('.portfolio-dot');
    if (dot) {
      showChartTooltip(
        Number(dot.dataset.chartX),
        Number(dot.dataset.chartY),
        dot.dataset.chartDate || '',
        Number(dot.dataset.chartVal || 0)
      );
      return;
    }

    const hoverEl = e.target.closest('[data-hover-action]');
    if (!hoverEl) {
      clearTimeout(hoverInspectTimer);
      lastHoverKey = '';
      return;
    }
    const hAction = hoverEl.dataset.hoverAction;
    if (hAction === 'inspect-market') {
      const cardKey = hoverEl.dataset.cardId || '';
      const key = `market:${cardKey}`;
      if (cardKey && key !== lastHoverKey) {
        lastHoverKey = key;
        clearTimeout(hoverInspectTimer);
        hoverInspectTimer = setTimeout(() => inspectMarketCard(cardKey), 45);
      }
    } else if (hAction === 'preview-deck') {
      const gidx = Number(hoverEl.dataset.gidx);
      const cidx = Number(hoverEl.dataset.cidx);
      const key = `deck:${gidx}:${cidx}`;
      if (key !== lastHoverKey) {
        lastHoverKey = key;
        clearTimeout(hoverInspectTimer);
        hoverInspectTimer = setTimeout(() => previewDeckCardByIdx(gidx, cidx), 45);
      }
    } else if (hAction === 'preview-hand') {
      const idx = Number(hoverEl.dataset.handIdx);
      const key = `hand:${idx}`;
      if (key !== lastHoverKey && currentHandShown[idx]) {
        lastHoverKey = key;
        clearTimeout(hoverInspectTimer);
        hoverInspectTimer = setTimeout(() => {
          if (currentHandShown[idx]) previewDeckCardObject(currentHandShown[idx]);
        }, 45);
      }
    }
  });

  const portfolioSvg = document.getElementById('portfolio-svg');
  if (portfolioSvg) {
    portfolioSvg.addEventListener('mouseout', (e) => {
      if (e.target.closest('.portfolio-dot')) hideChartTooltip();
    });
  }

  document.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    const inField = tag === 'input' || tag === 'textarea' || tag === 'select';

    // Atajo global Ctrl+K / Cmd+K para Paleta de Comandos (bloqueado si hay otro modal abierto o escribiendo en otro campo)
    if ((e.ctrlKey || e.metaKey) && !e.altKey && String(e.key || '').toLowerCase() === 'k') {
      const cmdModal = document.getElementById('cmd-palette-modal');
      const cmdIsOpen = cmdModal && !cmdModal.classList.contains('hidden');
      if (cmdIsOpen) {
        e.preventDefault();
        closeCommandPalette();
        return;
      }
      if (inField || isAnyOverlayOpen()) return;
      e.preventDefault();
      openCommandPalette();
      return;
    }

    // Trampa de foco ligera dentro del overlay activo (modales o drawer)
    if (e.key === 'Tab') {
      const activeOverlay = getActiveOverlayElement();
      if (activeOverlay) {
        const focusables = getFocusableElements(activeOverlay);
        if (focusables.length) {
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey) {
            if (document.activeElement === first || !activeOverlay.contains(document.activeElement)) {
              e.preventDefault();
              last.focus();
            }
          } else if (document.activeElement === last || !activeOverlay.contains(document.activeElement)) {
            e.preventDefault();
            first.focus();
          }
        } else {
          e.preventDefault();
        }
      }
      return;
    }

    if (e.key === 'Escape') {
      if (isAnyLiveSearchDropdownOpen()) {
        closeAllLiveSearchDropdowns();
        return;
      }
      const confirmModal = document.getElementById('confirm-modal');
      const cmdModal = document.getElementById('cmd-palette-modal');
      const userSettingsModal = document.getElementById('user-settings-modal');
      const importUrlModal = document.getElementById('import-url-deck-modal');
      const deckCombosModal = document.getElementById('deck-combos-modal');
      const userDropdown = document.getElementById('user-profile-dropdown');
      const deckMoreMenu = document.getElementById('deck-more-menu');
      const deckPrintModal = document.getElementById('deck-print-modal');
      const editDeckModal = document.getElementById('edit-deck-modal');
      const authModal = document.getElementById('auth-modal');
      const deckModal = document.getElementById('new-deck-modal');
      const importModal = document.getElementById('import-deck-modal');
      const importCsvModal = document.getElementById('import-csv-modal');
      const detailModal = document.getElementById('card-detail-modal');
      const scryfallModal = document.getElementById('scryfall-modal');
      const drawer = document.getElementById('cart-drawer');
      const cardPageView = document.getElementById('view-carta');
      if (confirmModal && !confirmModal.classList.contains('hidden')) resolveConfirmModal(false);
      else if (userDropdown && !userDropdown.classList.contains('hidden')) closeUserProfileDropdown();
      else if (deckMoreMenu && !deckMoreMenu.classList.contains('hidden')) closeDeckMoreMenu();
      else if (userSettingsModal && !userSettingsModal.classList.contains('hidden')) closeUserSettingsModal();
      else if (importUrlModal && !importUrlModal.classList.contains('hidden')) closeImportUrlDeckModal();
      else if (deckCombosModal && !deckCombosModal.classList.contains('hidden')) closeDeckCombosModal();
      else if (cmdModal && !cmdModal.classList.contains('hidden')) closeCommandPalette();
      else if (deckPrintModal && !deckPrintModal.classList.contains('hidden')) closeDeckPrintModal();
      else if (editDeckModal && !editDeckModal.classList.contains('hidden')) closeEditDeckModal();
      else if (authModal && !authModal.classList.contains('hidden')) closeAuthModal();
      else if (deckModal && !deckModal.classList.contains('hidden')) closeNewDeckModal();
      else if (importModal && !importModal.classList.contains('hidden')) closeImportDeckModal();
      else if (importCsvModal && !importCsvModal.classList.contains('hidden')) closeImportCsvModal();
      else if (detailModal && !detailModal.classList.contains('hidden')) closeCardDetailModal();
      else if (scryfallModal && !scryfallModal.classList.contains('hidden')) closeScryfallModal();
      else if (drawer && drawer.classList.contains('is-open')) openCartDrawer(false);
      else if (cardPageView && !cardPageView.classList.contains('hidden')) closeCardPage();
      else if (searchQuery) clearSearchInput();
      return;
    }

    if (inField || isAnyOverlayOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '/') {
      e.preventDefault();
      switchModule('mercado', { resetRoot: true });
      document.getElementById('market-search-input').focus();
    } else if (e.key === '1') switchModule('mercado', { resetRoot: true });
    else if (e.key === '2') switchModule('mazos', { resetRoot: true });
    else if (e.key === '3') switchModule('intercambios', { resetRoot: true });
    else if (e.key === '4') switchModule('coleccion', { resetRoot: true });
    else if (e.key === '5') switchModule('amigos', { resetRoot: true });
    else if (e.key === '6') switchModule('noticias', { resetRoot: true });
    else if (e.key === '7' && isAdminUser()) switchModule('admin', { resetRoot: true });
  });
});

// ============================================================================
// MÓDULO 5 — AMIGOS, RANKING DE COLECCIONES, CHAT Y COLECCIONES DE AMIGOS
// ============================================================================
let socialOverview = { friends: [], incomingRequests: [], outgoingRequests: [], ranking: [] };
let socialTab = 'ranking';
let activeChatFriendId = null;
let activeFriendCollection = null;
let friendCollectionViewMode = 'grid';
let activeFriendDecks = [];
let activeFriendDecksLoadedForId = null;
let friendProfileTab = 'collection';
let activeFriendDeckId = null;
let friendDeckViewMode = 'list';
let socialSearchTimer = null;
let socialChatSeq = 0;
let socialWs = null;
let socialWsReconnectTimer = null;
let socialWsHeartbeatTimer = null;
let socialWsPongTimer = null;
let socialWsFallbackChatTimer = null;
let socialWsFallbackNotifTimer = null;
let socialWsReconnectDelay = 1500;
let socialWsState = 'disconnected'; // 'connected' | 'reconnecting' | 'disconnected'
let socialWsHasConnectedOnce = false;
let onlineFriendIds = new Set();
let typingFriendTimers = new Map();
let unreadChatByFriend = new Map();
let activeChatMessages = [];
let lastTypingSentAt = 0;
let stopTypingTimer = null;

function stopSocialFallbackPolling() {
  if (socialWsFallbackChatTimer) {
    clearInterval(socialWsFallbackChatTimer);
    socialWsFallbackChatTimer = null;
  }
  if (socialWsFallbackNotifTimer) {
    clearInterval(socialWsFallbackNotifTimer);
    socialWsFallbackNotifTimer = null;
  }
}

function startSocialFallbackPolling() {
  if (!currentUser.loggedIn || !Api.getToken()) return;
  if (!socialWsFallbackChatTimer) {
    socialWsFallbackChatTimer = setInterval(() => {
      if (socialWs && socialWs.readyState === WebSocket.OPEN) {
        stopSocialFallbackPolling();
        return;
      }
      if (!currentUser.loggedIn || document.hidden) return;
      if (activeModule === 'amigos' && activeChatFriendId && !activeFriendCollection) {
        refreshActiveChatSilently();
      }
    }, 5000);
  }
  if (!socialWsFallbackNotifTimer) {
    socialWsFallbackNotifTimer = setInterval(() => {
      if (socialWs && socialWs.readyState === WebSocket.OPEN) {
        stopSocialFallbackPolling();
        return;
      }
      if (!currentUser.loggedIn || document.hidden) return;
      loadSocialOverview();
    }, 15000);
  }
}

async function refreshActiveChatSilently() {
  if (!currentUser.loggedIn || !activeChatFriendId) return;
  const fid = Number(activeChatFriendId);
  try {
    const msgs = await Api.social.getMessages(fid);
    if (String(activeChatFriendId) !== String(fid) || !Array.isArray(msgs)) return;
    const prevLastId = activeChatMessages.length ? activeChatMessages[activeChatMessages.length - 1].id : null;
    const nextLastId = msgs.length ? msgs[msgs.length - 1].id : null;
    if (msgs.length !== activeChatMessages.length || prevLastId !== nextLastId) {
      activeChatMessages = msgs;
      renderSocialChatMessages(activeChatMessages);
    }
  } catch (e) {
    // ignore silent poll errors
  }
}

async function syncRealtimeAfterReconnect() {
  if (!currentUser.loggedIn || !Api.getToken()) return;
  await loadSocialOverview();
  if (activeModule === 'amigos' && activeChatFriendId && !activeFriendCollection) {
    await refreshActiveChatSilently();
  }
  if (activeModule === 'intercambios') {
    await loadTradeWorkbench();
  }
}

function disconnectSocialWebSocket() {
  clearTimeout(socialWsReconnectTimer);
  clearInterval(socialWsHeartbeatTimer);
  clearTimeout(socialWsPongTimer);
  clearTimeout(stopTypingTimer);
  stopSocialFallbackPolling();
  socialWsReconnectTimer = null;
  socialWsHeartbeatTimer = null;
  socialWsPongTimer = null;
  socialWsReconnectDelay = 1500;
  socialWsState = 'disconnected';
  socialWsHasConnectedOnce = false;
  onlineFriendIds.clear();
  typingFriendTimers.forEach(t => clearTimeout(t));
  typingFriendTimers.clear();
  unreadChatByFriend.clear();
  activeChatMessages = [];
  if (socialWs) {
    try {
      socialWs.onclose = null;
      socialWs.onerror = null;
      socialWs.onmessage = null;
      socialWs.close();
    } catch (e) {}
    socialWs = null;
  }
}

function connectSocialWebSocket() {
  if (!currentUser.loggedIn) return;
  const token = Api.getToken();
  if (!token) return;
  if (socialWs && (socialWs.readyState === WebSocket.OPEN || socialWs.readyState === WebSocket.CONNECTING)) {
    return;
  }

  socialWsState = 'reconnecting';
  updateActiveChatHeaderStatus();

  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${proto}//${window.location.host}/ws/social?token=${encodeURIComponent(token)}`;
  try {
    const ws = new WebSocket(wsUrl);
    socialWs = ws;

    ws.onopen = () => {
      if (socialWs !== ws) return;
      const wasReconnect = socialWsHasConnectedOnce;
      socialWsHasConnectedOnce = true;
      socialWsReconnectDelay = 1500;
      socialWsState = 'connected';
      stopSocialFallbackPolling();
      updateActiveChatHeaderStatus();

      clearInterval(socialWsHeartbeatTimer);
      clearTimeout(socialWsPongTimer);
      socialWsHeartbeatTimer = setInterval(() => {
        if (ws.readyState !== WebSocket.OPEN) return;
        try {
          ws.send(JSON.stringify({ type: 'ping' }));
          clearTimeout(socialWsPongTimer);
          socialWsPongTimer = setTimeout(() => {
            // Conexión zombi detectada (sin pong en 6s): forzar reconexión limpia
            if (socialWs === ws) {
              try { ws.close(); } catch (e) {}
            }
          }, 6000);
        } catch (e) {
          try { ws.close(); } catch (err) {}
        }
      }, 15000);

      if (wasReconnect) {
        syncRealtimeAfterReconnect();
      }
    };

    ws.onmessage = (event) => {
      let data = null;
      try { data = JSON.parse(event.data); } catch (e) { return; }
      if (!data || !data.type) return;

      if (data.type === 'pong') {
        clearTimeout(socialWsPongTimer);
        socialWsPongTimer = null;
        return;
      }

      if (data.type === 'presence_snapshot') {
        onlineFriendIds = new Set((data.onlineUserIds || []).map(String));
        renderSocialOverview();
        updateActiveChatHeaderStatus();
      } else if (data.type === 'presence') {
        const uid = String(data.userId);
        if (data.online) onlineFriendIds.add(uid);
        else onlineFriendIds.delete(uid);
        renderSocialOverview();
        updateActiveChatHeaderStatus();
      } else if (data.type === 'typing') {
        const fid = String(data.fromUserId);
        const existing = typingFriendTimers.get(fid);
        if (existing) clearTimeout(existing);
        if (data.typing) {
          typingFriendTimers.set(fid, setTimeout(() => {
            typingFriendTimers.delete(fid);
            updateActiveChatHeaderStatus();
          }, 3500));
        } else {
          typingFriendTimers.delete(fid);
        }
        updateActiveChatHeaderStatus();
      } else if (data.type === 'chat_message' && data.message) {
        const msg = data.message;
        const senderKey = String(msg.senderId);
        const existingTyping = typingFriendTimers.get(senderKey);
        if (existingTyping) {
          clearTimeout(existingTyping);
          typingFriendTimers.delete(senderKey);
        }
        if (activeModule === 'amigos' && String(activeChatFriendId) === senderKey && !activeFriendCollection) {
          if (!activeChatMessages.some(m => String(m.id) === String(msg.id))) {
            activeChatMessages.push(msg);
            renderSocialChatMessages(activeChatMessages);
          }
          if (msg.id) {
            Api.social.markMessageRead(msg.id).catch(() => {});
          }
          updateActiveChatHeaderStatus();
        } else {
          unreadChatByFriend.set(senderKey, (unreadChatByFriend.get(senderKey) || 0) + 1);
          addLiveNotification({
            id: `msg-${msg.id || Date.now()}`,
            category: 'message',
            messageId: msg.id ? Number(msg.id) : null,
            title: `Nuevo mensaje de ${msg.senderHandle}`,
            body: msg.content || '',
            friendId: Number(msg.senderId),
            createdAt: msg.createdAt || new Date().toISOString()
          });
          updateFriendsNavBadge();
          renderSocialOverview();
          showToast(`Nuevo mensaje de ${msg.senderHandle}`, 'info');
        }
      } else if (data.type === 'social_update') {
        if (data.event === 'friend_request' && data.friendshipId) {
          const fromHandle = data.fromHandle || 'Un jugador';
          addLiveNotification({
            id: `req-${data.friendshipId}`,
            category: 'friend',
            subType: 'request',
            title: `Solicitud de amistad de ${fromHandle}`,
            body: `${fromHandle} quiere conectar contigo para compartir colección, mazos y cambios.`,
            friendshipId: Number(data.friendshipId),
            friendId: data.fromUserId ? Number(data.fromUserId) : null,
            createdAt: new Date().toISOString()
          });
          showToast(`Solicitud de amistad de ${fromHandle}`, 'info');
        } else if (data.event === 'friend_accepted') {
          const fromHandle = data.fromHandle ? `${data.fromHandle} aceptó tu solicitud` : 'Solicitud de amistad aceptada';
          addLiveNotification({
            id: `accepted-${data.friendshipId || Date.now()}`,
            category: 'friend',
            subType: 'accepted',
            title: fromHandle,
            body: 'Ya podéis ver vuestras colecciones, mazos, chatear e intercambiar cartas.',
            createdAt: new Date().toISOString()
          });
          showToast(fromHandle, 'success');
        }
        loadSocialOverview();
      } else if (data.type === 'trade_update') {
        const actor = data.actorHandle || 'Un amigo';
        const status = String(data.status || 'PENDIENTE').toUpperCase();
        const pid = data.proposalId ? `#TR-${String(data.proposalId).padStart(4, '0')}` : '';
        let title = `Actualización de intercambio ${pid}`.trim();
        let body = data.summary || '';
        if (data.event === 'trade_created') {
          title = `Nueva propuesta de cambio de ${actor} ${pid}`.trim();
          body = body || 'Revisa las cartas propuestas y acepta o rechaza en Intercambios.';
          showToast(`Propuesta de cambio recibida de ${actor}`, 'info');
        } else if (status === 'ACEPTADO') {
          title = `${actor} aceptó el intercambio ${pid}`.trim();
          body = body || 'Las cartas se han transferido entre vuestras colecciones y quedaron registradas.';
          showToast(`Intercambio ${pid} completado con ${actor}`, 'success');
          loadInventory();
        } else if (status === 'RECHAZADO') {
          title = `${actor} rechazó el intercambio ${pid}`.trim();
          body = body || 'La propuesta ha quedado archivada en tu Registro de Intercambios.';
          showToast(`Intercambio ${pid} rechazado por ${actor}`, 'info');
        }
        addLiveNotification({
          id: `trade-${data.proposalId || Date.now()}-${status}`,
          category: 'trade',
          proposalId: data.proposalId ? Number(data.proposalId) : null,
          title,
          body,
          createdAt: new Date().toISOString()
        });
        if (activeModule === 'intercambios') {
          loadTradeWorkbench();
        }
      }
    };

    ws.onclose = () => {
      clearInterval(socialWsHeartbeatTimer);
      clearTimeout(socialWsPongTimer);
      socialWsHeartbeatTimer = null;
      socialWsPongTimer = null;
      if (socialWs === ws) socialWs = null;
      if (currentUser.loggedIn && Api.getToken()) {
        socialWsState = 'reconnecting';
        updateActiveChatHeaderStatus();
        startSocialFallbackPolling();
        clearTimeout(socialWsReconnectTimer);
        socialWsReconnectTimer = setTimeout(() => {
          socialWsReconnectDelay = Math.min(20000, Math.round(socialWsReconnectDelay * 1.6));
          connectSocialWebSocket();
        }, socialWsReconnectDelay);
      } else {
        socialWsState = 'disconnected';
      }
    };

    ws.onerror = () => {
      try { ws.close(); } catch (e) {}
    };
  } catch (e) {
    socialWsState = 'reconnecting';
    startSocialFallbackPolling();
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden || !currentUser.loggedIn || !Api.getToken()) return;
  if (!socialWs || socialWs.readyState !== WebSocket.OPEN) {
    socialWsReconnectDelay = 1500;
    connectSocialWebSocket();
    syncRealtimeAfterReconnect();
  } else {
    // Ping inmediato al volver a la pestaña para comprobar si el socket sigue vivo
    try {
      socialWs.send(JSON.stringify({ type: 'ping' }));
      clearTimeout(socialWsPongTimer);
      socialWsPongTimer = setTimeout(() => {
        if (socialWs) {
          try { socialWs.close(); } catch (e) {}
        }
      }, 4500);
    } catch (e) {
      connectSocialWebSocket();
    }
    syncRealtimeAfterReconnect();
  }
});

window.addEventListener('online', () => {
  if (!currentUser.loggedIn || !Api.getToken()) return;
  socialWsReconnectDelay = 1500;
  connectSocialWebSocket();
  syncRealtimeAfterReconnect();
});

function sendTypingSignal(isTyping) {
  if (!socialWs || socialWs.readyState !== WebSocket.OPEN || !activeChatFriendId) return;
  try {
    socialWs.send(JSON.stringify({
      type: 'typing',
      toUserId: Number(activeChatFriendId),
      typing: Boolean(isTyping)
    }));
  } catch (e) {}
}

function handleSocialChatInputTyping() {
  if (!activeChatFriendId) return;
  const now = Date.now();
  if (now - lastTypingSentAt > 1500) {
    lastTypingSentAt = now;
    sendTypingSignal(true);
  }
  clearTimeout(stopTypingTimer);
  stopTypingTimer = setTimeout(() => {
    sendTypingSignal(false);
  }, 2000);
}

function updateActiveChatHeaderStatus() {
  const statusEl = document.getElementById('social-chat-live-status');
  if (!statusEl || !activeChatFriendId) return;
  const fid = String(activeChatFriendId);
  const connBadge = socialWsState === 'connected'
    ? '<span class="ml-2 mono-num text-[10px] text-mut" title="Conexión en tiempo real activa">· En vivo</span>'
    : '<span class="ml-2 mono-num text-[10px] text-mut" title="Actualización automática activa">· Auto</span>';
  if (typingFriendTimers.has(fid)) {
    statusEl.innerHTML = `<span class="text-acc font-semibold">escribiendo...</span>${connBadge}`;
  } else if (onlineFriendIds.has(fid)) {
    statusEl.innerHTML = `<span style="color:var(--pos);">● En línea</span>${connBadge}`;
  } else {
    statusEl.innerHTML = `<span class="text-mut">○ Desconectado</span>${connBadge}`;
  }
}

function resetSocialViewState() {
  socialChatSeq++;
  activeChatFriendId = null;
  activeFriendCollection = null;
  activeFriendDecks = [];
  activeFriendDecksLoadedForId = null;
  friendProfileTab = 'collection';
  activeFriendDeckId = null;
  const header = document.getElementById('social-chat-header');
  const box = document.getElementById('social-chat-messages');
  const input = document.getElementById('social-chat-input');
  const sendBtn = document.getElementById('social-chat-send-btn');
  if (header) {
    header.innerHTML = '<span class="mono-num text-xs font-bold text-main">Selecciona un amigo para chatear</span>';
  }
  if (box) {
    box.innerHTML = '<div class="py-12 text-center text-xs text-mut">Elige un amigo de la lista para ver la conversación o enviar un mensaje.</div>';
  }
  if (input) {
    input.value = '';
    input.disabled = true;
  }
  if (sendBtn) {
    sendBtn.disabled = true;
  }
  closeFriendCollection({ skipHash: true });
}

function updateFriendsNavBadge() {
  const badge = document.getElementById('nav-friends-badge');
  let unreadTotal = 0;
  unreadChatByFriend.forEach(v => { unreadTotal += Number(v || 0); });
  const count = (socialOverview.incomingRequests || []).length + unreadTotal;
  if (badge) {
    badge.textContent = String(count);
    badge.classList.toggle('hidden', count === 0);
  }
  updateNotificationsBellBadge();
}

async function loadSocialOverview() {
  try {
    const [data, unreadMsgs] = await Promise.all([
      Api.social.overview(),
      Api.social.getUnreadMessages().catch(() => [])
    ]);
    socialOverview = {
      friends: Array.isArray(data?.friends) ? data.friends : [],
      incomingRequests: Array.isArray(data?.incomingRequests) ? data.incomingRequests : [],
      outgoingRequests: Array.isArray(data?.outgoingRequests) ? data.outgoingRequests : [],
      ranking: Array.isArray(data?.ranking) ? data.ranking : []
    };
    syncNotificationsFromOverview(Array.isArray(unreadMsgs) ? unreadMsgs : []);
    updateFriendsNavBadge();
    renderSocialOverview();
    if (activeModule === 'notificaciones') {
      renderNotificationsView();
    }
  } catch (err) {
    showToast(err.message || 'No se pudo cargar la sección de Amigos.', 'error');
  }
}

function setSocialTab(tab) {
  socialTab = tab === 'friends' ? 'friends' : 'ranking';
  document.querySelectorAll('.social-tab-btn').forEach(btn => {
    const act = btn.getAttribute('data-stab') === socialTab;
    btn.classList.toggle('is-active', act);
    btn.setAttribute('aria-pressed', act ? 'true' : 'false');
  });
  const rankPanel = document.getElementById('social-ranking-panel');
  const chatPanel = document.getElementById('social-friends-chat-panel');
  if (rankPanel) rankPanel.classList.toggle('hidden', socialTab !== 'ranking');
  if (chatPanel) chatPanel.classList.toggle('hidden', socialTab !== 'friends');
}

function renderSocialOverview() {
  setSocialTab(socialTab);

  // Solicitudes pendientes (recibidas + enviadas)
  const reqPanel = document.getElementById('social-requests-panel');
  const reqList = document.getElementById('social-requests-list');
  const reqCount = document.getElementById('social-requests-count');
  const incoming = socialOverview.incomingRequests || [];
  const outgoing = socialOverview.outgoingRequests || [];
  const totalReqs = incoming.length + outgoing.length;
  if (reqPanel && reqList) {
    reqPanel.classList.toggle('hidden', totalReqs === 0);
    if (reqCount) reqCount.textContent = `${totalReqs} pendiente${totalReqs === 1 ? '' : 's'}`;
    reqList.innerHTML = [
      ...incoming.map(u => `
        <div class="p-2.5 rounded-[5px] bg-main border border-ui flex flex-wrap items-center justify-between gap-2">
          <div>
            <span class="text-xs font-bold text-main">${escapeHtml(u.handle)}</span>
            <span class="mono-num text-[10px] text-mut ml-2">quiere ser tu amigo · Rep. ${Number(u.reputation || 99).toFixed(1)}% · Acepta para ver su colección</span>
          </div>
          <div class="flex items-center gap-1.5">
            <button type="button" data-action="accept-friend-req" data-friendship-id="${Number(u.friendshipId)}" class="px-2.5 py-1 rounded-[4px] btn-acc mono-num text-[11px] font-semibold cursor-pointer">Aceptar</button>
            <button type="button" data-action="remove-friendship" data-friendship-id="${Number(u.friendshipId)}" data-confirm-label="rechazar" class="px-2.5 py-1 rounded-[4px] bg-surf border border-ui hover:border-[var(--neg)] mono-num text-[11px] text-mut hover:text-[var(--neg)] cursor-pointer">Rechazar</button>
          </div>
        </div>
      `),
      ...outgoing.map(u => `
        <div class="p-2.5 rounded-[5px] bg-main border border-ui flex flex-wrap items-center justify-between gap-2">
          <div>
            <span class="text-xs font-semibold text-main">${escapeHtml(u.handle)}</span>
            <span class="mono-num text-[10px] text-mut ml-2">solicitud enviada (pendiente de aceptar)</span>
          </div>
          <button type="button" data-action="remove-friendship" data-friendship-id="${Number(u.friendshipId)}" data-confirm-label="cancelar" class="px-2.5 py-1 rounded-[4px] bg-surf border border-ui hover:border-[var(--neg)] mono-num text-[10px] text-mut hover:text-[var(--neg)] cursor-pointer">Cancelar</button>
        </div>
      `)
    ].join('');
  }

  // Ranking de Colecciones
  const rankList = document.getElementById('social-ranking-list');
  if (rankList) {
    const ranking = socialOverview.ranking || [];
    if (!ranking.length) {
      rankList.innerHTML = '<div class="p-8 text-center text-xs text-mut">Aún no hay datos para el ranking.</div>';
    } else {
      const medals = ['🥇', '🥈', '🥉'];
      rankList.innerHTML = ranking.map((u, idx) => {
        const rankBadge = idx < 3 ? medals[idx] : `#${idx + 1}`;
        return `
          <div class="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-[var(--surface-2)]/60 transition ${u.isMe ? 'bg-acc-soft/40' : ''}">
            <div data-action="open-friend-collection" data-friend-id="${Number(u.userId)}" class="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
              <span class="mono-num text-base font-bold w-8 text-center shrink-0">${rankBadge}</span>
              <div class="min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="text-sm font-bold text-main">${escapeHtml(u.handle)}</span>
                  ${u.isMe ? '<span class="mono-num text-[10px] font-bold px-1.5 py-0.5 rounded-[3px] bg-acc-soft text-acc">TÚ</span>' : ''}
                  <span class="mono-num text-[10px] text-mut">Rep. ${Number(u.reputation || 99).toFixed(1)}%</span>
                </div>
                <div class="mono-num text-[11px] text-mut">
                  ${u.totalCopies} copias (${u.uniqueCards} únicas) · ${u.decksCount} ${u.decksCount === 1 ? 'mazo' : 'mazos'}
                </div>
              </div>
            </div>
            <div class="flex items-center gap-2.5 shrink-0">
              <div class="text-right">
                <div class="mono-num text-sm font-bold text-acc">${formatEur(u.collectionValueEur)}</div>
                <div class="mono-num text-[9px] uppercase text-mut">Valor colección</div>
              </div>
              <button type="button" data-action="open-friend-collection" data-friend-id="${Number(u.userId)}" data-initial-tab="collection" class="px-2.5 py-1.5 rounded-[4px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-[11px] font-semibold text-main cursor-pointer">Colección</button>
              <button type="button" data-action="open-friend-collection" data-friend-id="${Number(u.userId)}" data-initial-tab="decks" class="px-2.5 py-1.5 rounded-[4px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-[11px] font-semibold text-acc cursor-pointer">Mazos (${Number(u.decksCount || 0)})</button>
              ${!u.isMe
                ? `<button type="button" data-action="open-friend-chat" data-friend-id="${Number(u.userId)}" class="w-[74px] py-1.5 rounded-[4px] bg-alt border border-ui hover:border-[var(--accent)] mono-num text-[11px] text-main cursor-pointer text-center">💬 Chat</button>`
                : `<span class="w-[74px] hidden sm:inline-block" aria-hidden="true"></span>`}
            </div>
          </div>
        `;
      }).join('');
    }
  }

  // Lista de Amigos (panel Chat)
  const friendsList = document.getElementById('social-friends-list');
  const friendsCount = document.getElementById('social-friends-count');
  const friends = socialOverview.friends || [];
  if (friendsCount) friendsCount.textContent = String(friends.length);
  if (friendsList) {
    if (!friends.length) {
      friendsList.innerHTML = '<div class="p-6 text-center text-xs text-mut">Todavía no tienes amigos añadidos. Busca un @handle arriba para enviar una solicitud.</div>';
    } else {
      friendsList.innerHTML = friends.map(f => {
        const fid = String(f.userId);
        const isSel = String(activeChatFriendId) === fid;
        const isOnline = onlineFriendIds.has(fid);
        const unread = unreadChatByFriend.get(fid) || 0;
        const onlineDot = isOnline
          ? '<span title="En línea" class="inline-block w-2 h-2 rounded-full shrink-0" style="background:var(--pos);"></span>'
          : '<span title="Desconectado" class="inline-block w-2 h-2 rounded-full shrink-0 bg-[var(--border)]"></span>';
        const unreadPill = unread > 0
          ? `<span class="mono-num text-[9px] font-bold px-1.5 py-0.5 rounded-full btn-acc">${unread}</span>`
          : '';
        return `
          <div class="p-3 flex items-center justify-between gap-2 ${isSel ? 'bg-acc-soft' : 'hover:bg-[var(--surface-2)]/60'}">
            <button type="button" data-action="open-friend-chat" data-friend-id="${Number(f.userId)}" class="text-left min-w-0 flex-1 cursor-pointer">
              <div class="flex items-center gap-1.5">
                ${onlineDot}
                <span class="text-xs font-bold ${isSel ? 'text-acc' : 'text-main'} truncate">${escapeHtml(f.handle)}</span>
                ${unreadPill}
              </div>
              <div class="mono-num text-[10px] text-mut">${formatEur(f.collectionValueEur)} · ${f.totalCopies} copias</div>
            </button>
            ${isSel ? `<button type="button" onclick="resetSocialViewState(); renderSocialOverview();" title="Cerrar chat" aria-label="Cerrar chat con ${escapeHtml(f.handle)}" class="px-1.5 py-1 rounded-[4px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-[10px] text-mut hover:text-main cursor-pointer shrink-0">×</button>` : ''}
          </div>
        `;
      }).join('');
    }
  }
}

function handleSocialUserSearch(rawVal) {
  clearTimeout(socialSearchTimer);
  const box = document.getElementById('social-search-results');
  const q = String(rawVal || '').trim();
  if (!q) {
    if (box) {
      box.innerHTML = '';
      box.classList.add('hidden');
    }
    return;
  }
  socialSearchTimer = setTimeout(async () => {
    try {
      const users = await Api.social.searchUsers(q);
      if (!box) return;
      if (!users || !users.length) {
        box.innerHTML = '<div class="p-2 rounded-[4px] bg-main border border-ui mono-num text-[11px] text-mut">No se encontraron usuarios con ese handle o correo.</div>';
        box.classList.remove('hidden');
        return;
      }
      box.innerHTML = users.map(u => {
        let actionHtml = `<button type="button" data-action="send-friend-req" data-handle="${escapeHtml(u.handle)}" class="px-2.5 py-1 rounded-[4px] btn-acc mono-num text-[10px] font-semibold cursor-pointer">+ Enviar solicitud</button>`;
        if (u.relationStatus === 'ACCEPTED') {
          actionHtml = `<button type="button" data-action="open-friend-collection" data-friend-id="${Number(u.userId)}" class="px-2.5 py-1 rounded-[4px] bg-alt border border-ui mono-num text-[10px] text-acc font-semibold cursor-pointer">✓ Amigos · Ver colección</button>`;
        } else if (u.relationStatus === 'PENDING_OUT') {
          actionHtml = `<span class="mono-num text-[10px] text-mut px-2">Solicitud enviada</span>`;
        } else if (u.relationStatus === 'PENDING_IN') {
          actionHtml = `<button type="button" data-action="accept-friend-req" data-friendship-id="${Number(u.friendshipId)}" class="px-2.5 py-1 rounded-[4px] btn-acc mono-num text-[10px] font-semibold cursor-pointer">Aceptar solicitud</button>`;
        }
        const metaText = u.relationStatus === 'ACCEPTED'
          ? `${formatEur(u.collectionValueEur)} · ${u.totalCopies} copias · ${u.decksCount} mazos`
          : `Rep. ${Number(u.reputation || 99).toFixed(1)}% · Colección privada hasta aceptar amistad`;
        return `
          <div class="p-2 rounded-[4px] bg-main border border-ui flex items-center justify-between gap-2">
            <div>
              <span class="text-xs font-bold text-main">${escapeHtml(u.handle)}</span>
              <span class="mono-num text-[10px] text-mut ml-2">${metaText}</span>
            </div>
            ${actionHtml}
          </div>
        `;
      }).join('');
      box.classList.remove('hidden');
    } catch (e) {
      // ignore transient search errors
    }
  }, 200);
}

async function submitFriendRequestFromInput() {
  const input = document.getElementById('social-user-search-input');
  const val = (input?.value || '').trim();
  if (!val) {
    showToast('Escribe un @handle o correo para enviar la solicitud.', 'error');
    return;
  }
  await sendFriendRequestTo(val);
}

async function sendFriendRequestTo(handleOrEmail) {
  try {
    const data = await Api.social.sendRequest(handleOrEmail);
    socialOverview = data;
    updateFriendsNavBadge();
    renderSocialOverview();
    const input = document.getElementById('social-user-search-input');
    const box = document.getElementById('social-search-results');
    if (input) input.value = '';
    if (box) { box.innerHTML = ''; box.classList.add('hidden'); }
    showToast(`Solicitud enviada a ${handleOrEmail}.`, 'success');
  } catch (err) {
    showToast(err.message || 'No se pudo enviar la solicitud.', 'error');
  }
}

async function acceptFriendRequest(friendshipId) {
  try {
    const data = await Api.social.acceptRequest(friendshipId);
    socialOverview = data;
    updateFriendsNavBadge();
    renderSocialOverview();
    showToast('¡Solicitud de amistad aceptada!', 'success');
  } catch (err) {
    showToast(err.message || 'No se pudo aceptar la solicitud.', 'error');
  }
}

async function removeFriendshipById(friendshipId, modeLabel = 'eliminar') {
  const confirmed = await openConfirmModal({
    title: modeLabel === 'eliminar' ? 'Eliminar amigo' : 'Confirmar acción',
    message: modeLabel === 'eliminar'
      ? '¿Quieres eliminar a este usuario de tu lista de amigos?'
      : `¿Seguro que quieres ${modeLabel} esta solicitud de amistad?`,
    confirmLabel: modeLabel === 'eliminar' ? 'Eliminar' : 'Confirmar',
    danger: true
  });
  if (!confirmed) return;
  const removedFriend = (socialOverview.friends || []).find(f => String(f.friendshipId) === String(friendshipId));
  try {
    const data = await Api.social.removeFriendship(friendshipId);
    socialOverview = data;
    if (
      removedFriend &&
      (String(activeChatFriendId) === String(removedFriend.userId) ||
        (activeFriendCollection && String(activeFriendCollection.user?.userId) === String(removedFriend.userId)))
    ) {
      resetSocialViewState();
      if (activeModule === 'amigos') {
        syncHashUrl('#amigos', true);
      }
    }
    updateFriendsNavBadge();
    renderSocialOverview();
    showToast('Lista de amigos actualizada.', 'info');
  } catch (err) {
    showToast(err.message || 'No se pudo actualizar la amistad.', 'error');
  }
}

async function openSocialChat(friendId) {
  const seq = ++socialChatSeq;
  activeChatFriendId = friendId;
  unreadChatByFriend.delete(String(friendId));
  markFriendMessageNotificationsRead(friendId);
  updateFriendsNavBadge();
  closeFriendCollection({ skipHash: true });
  setSocialTab('friends');
  renderSocialOverview();

  const friend = (socialOverview.friends || []).find(f => String(f.userId) === String(friendId));
  const header = document.getElementById('social-chat-header');
  const box = document.getElementById('social-chat-messages');
  const input = document.getElementById('social-chat-input');
  const sendBtn = document.getElementById('social-chat-send-btn');

  if (header && friend) {
    header.innerHTML = `
      <div class="min-w-0">
        <div class="flex items-center gap-2">
          <span class="text-xs font-bold text-main truncate">${escapeHtml(friend.handle)}</span>
          <span id="social-chat-live-status" class="mono-num text-[10px]"></span>
        </div>
        <span class="mono-num text-[10px] text-mut">Colección: ${formatEur(friend.collectionValueEur)}</span>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <button type="button" onclick="openFriendChat(${Number(friend.userId)})" title="Actualizar mensajes" aria-label="Actualizar mensajes" class="px-2 py-1 rounded-[4px] bg-surf border border-ui hover:border-[var(--accent)] mono-num text-[10px] text-mut hover:text-main cursor-pointer">↻</button>
        <button type="button" data-action="open-friend-collection" data-friend-id="${Number(friend.userId)}" data-initial-tab="collection" class="px-2.5 py-1 rounded-[4px] bg-surf border border-ui hover:border-[var(--accent)] mono-num text-[10px] font-semibold text-main cursor-pointer">Colección</button>
        <button type="button" data-action="open-friend-collection" data-friend-id="${Number(friend.userId)}" data-initial-tab="decks" class="px-2.5 py-1 rounded-[4px] bg-surf border border-ui hover:border-[var(--accent)] mono-num text-[10px] font-semibold text-acc cursor-pointer">Mazos</button>
        <button type="button" data-action="remove-friendship" data-friendship-id="${Number(friend.friendshipId)}" data-confirm-label="eliminar a ${escapeHtml(friend.handle)} de tus amigos" title="Eliminar amigo" aria-label="Eliminar amigo ${escapeHtml(friend.handle)}" class="px-2 py-1 rounded-[4px] bg-surf border border-ui hover:border-[var(--neg)] mono-num text-[10px] text-mut hover:text-[var(--neg)] cursor-pointer">Eliminar</button>
      </div>
    `;
    updateActiveChatHeaderStatus();
  }
  if (input) {
    input.disabled = false;
    input.oninput = handleSocialChatInputTyping;
    input.focus();
  }
  if (sendBtn) sendBtn.disabled = false;
  if (box) box.innerHTML = '<div class="py-8 text-center mono-num text-[11px] text-mut">Cargando mensajes...</div>';

  try {
    const msgs = await Api.social.getMessages(friendId);
    if (seq !== socialChatSeq || String(activeChatFriendId) !== String(friendId)) return;
    activeChatMessages = Array.isArray(msgs) ? msgs : [];
    renderSocialChatMessages(activeChatMessages);
  } catch (err) {
    if (seq !== socialChatSeq || String(activeChatFriendId) !== String(friendId)) return;
    if (box) box.innerHTML = `<div class="py-8 text-center text-xs" style="color:var(--neg);">${escapeHtml(err.message || 'No se pudo cargar el chat')}</div>`;
  }
}

function renderSocialChatMessages(msgs) {
  const box = document.getElementById('social-chat-messages');
  if (!box) return;
  if (!msgs.length) {
    box.innerHTML = '<div class="py-12 text-center text-xs text-mut">Aún no hay mensajes. ¡Empieza la conversación!</div>';
    return;
  }
  let lastDateKey = '';
  box.innerHTML = msgs.map(m => {
    const dObj = m.createdAt ? new Date(m.createdAt) : null;
    const dateKey = dObj ? dObj.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    let sepHtml = '';
    if (dateKey && dateKey !== lastDateKey) {
      lastDateKey = dateKey;
      sepHtml = `<div class="flex items-center justify-center my-2"><span class="mono-num text-[10px] text-mut px-2.5 py-0.5 rounded-full bg-surf border border-ui">${escapeHtml(dateKey)}</span></div>`;
    }
    const dt = dObj ? dObj.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : '';
    return `
      ${sepHtml}
      <div class="flex flex-col ${m.mine ? 'items-end' : 'items-start'}">
        <div class="chat-bubble ${m.mine ? 'chat-bubble-mine' : 'chat-bubble-theirs'}">
          <div>${escapeHtml(m.content)}</div>
        </div>
        <span class="mono-num text-[9px] text-mut mt-0.5 px-1">${escapeHtml(m.senderHandle)} · ${dt}</span>
      </div>
    `;
  }).join('');
  box.scrollTop = box.scrollHeight;
}

async function sendSocialChatMessage() {
  if (!activeChatFriendId) return;
  const input = document.getElementById('social-chat-input');
  const sendBtn = document.getElementById('social-chat-send-btn');
  const content = (input?.value || '').trim();
  if (!content) return;
  const friendIdAtSend = activeChatFriendId;
  await withButtonLock(sendBtn, 'Enviando...', async () => {
    try {
      clearTimeout(stopTypingTimer);
      sendTypingSignal(false);
      const saved = await Api.social.sendMessage(friendIdAtSend, content);
      if (input) input.value = '';
      if (String(activeChatFriendId) === String(friendIdAtSend)) {
        if (saved && saved.id) {
          if (!activeChatMessages.some(m => String(m.id) === String(saved.id))) {
            activeChatMessages.push(saved);
          }
          renderSocialChatMessages(activeChatMessages);
        } else {
          const msgs = await Api.social.getMessages(friendIdAtSend);
          activeChatMessages = Array.isArray(msgs) ? msgs : [];
          renderSocialChatMessages(activeChatMessages);
        }
      }
    } catch (err) {
      showToast(err.message || 'No se pudo enviar el mensaje.', 'error');
    }
  });
  if (!activeChatFriendId && sendBtn) {
    sendBtn.disabled = true;
  }
}

async function openFriendCollection(friendId, opts = {}) {
  const mainView = document.getElementById('social-main-view');
  const colView = document.getElementById('friend-collection-view');
  if (!mainView || !colView) return;

  try {
    const res = await Api.social.getFriendCollection(friendId);
    activeFriendCollection = res;
    activeFriendDecks = [];
    activeFriendDecksLoadedForId = null;
    activeFriendDeckId = null;
    mainView.classList.add('hidden');
    colView.classList.remove('hidden');

    const u = res.user;
    document.getElementById('fcol-user-handle').textContent = u.isMe ? `${u.handle} (Tu perfil)` : u.handle;
    document.getElementById('fcol-user-stats').textContent = `${formatEur(u.collectionValueEur)} · ${u.totalCopies} copias (${u.uniqueCards} únicas) · ${u.decksCount} ${u.decksCount === 1 ? 'mazo' : 'mazos'}`;
    const decksTabBtn = document.getElementById('fcol-decks-tab-btn');
    if (decksTabBtn) {
      decksTabBtn.textContent = `Mazos (${Number(u.decksCount || 0)})`;
    }
    const tradeBtn = document.getElementById('fcol-trade-ledger-btn');
    if (tradeBtn) {
      tradeBtn.classList.toggle('hidden', Boolean(u.isMe));
      tradeBtn.dataset.friendHandle = String(u.handle || '');
    }
    const chatBtn = document.getElementById('fcol-chat-btn');
    if (chatBtn) {
      chatBtn.classList.toggle('hidden', Boolean(u.isMe));
      chatBtn.dataset.friendId = String(u.userId);
    }

    if (!opts.skipHash && activeModule === 'amigos') {
      syncHashUrl(`#amigos/${encodeURIComponent(u.userId)}`, false);
    }
    await setFriendProfileTab(opts.initialTab === 'decks' ? 'decks' : 'collection');
  } catch (err) {
    showToast(err.message || 'No se pudo abrir el perfil de este usuario.', 'error');
  }
}

function closeFriendCollection(opts = {}) {
  activeFriendCollection = null;
  activeFriendDecks = [];
  activeFriendDecksLoadedForId = null;
  activeFriendDeckId = null;
  friendProfileTab = 'collection';
  const mainView = document.getElementById('social-main-view');
  const colView = document.getElementById('friend-collection-view');
  if (mainView) mainView.classList.remove('hidden');
  if (colView) colView.classList.add('hidden');
  if (!opts.skipHash && activeModule === 'amigos') {
    syncHashUrl('#amigos', false);
  }
}

async function setFriendProfileTab(tab) {
  friendProfileTab = tab === 'decks' ? 'decks' : 'collection';
  document.querySelectorAll('.fcol-profile-tab').forEach(btn => {
    const act = btn.getAttribute('data-fptab') === friendProfileTab;
    btn.classList.toggle('is-active', act);
    btn.setAttribute('aria-selected', act ? 'true' : 'false');
  });

  const viewToggle = document.getElementById('fcol-view-toggle');
  const colFilters = document.getElementById('fcol-collection-filters');
  const gridWrap = document.getElementById('fcol-grid-wrap');
  const tableWrap = document.getElementById('fcol-table-wrap');
  const decksSection = document.getElementById('fcol-decks-section');

  const isDecks = friendProfileTab === 'decks';
  if (viewToggle) viewToggle.classList.toggle('hidden', isDecks);
  if (colFilters) colFilters.classList.toggle('hidden', isDecks);
  if (decksSection) decksSection.classList.toggle('hidden', !isDecks);

  if (!isDecks) {
    renderFriendCollectionItems();
    return;
  }

  if (gridWrap) gridWrap.classList.add('hidden');
  if (tableWrap) tableWrap.classList.add('hidden');

  const uid = activeFriendCollection?.user?.userId;
  if (!uid) return;

  if (activeFriendDecksLoadedForId !== String(uid)) {
    const hub = document.getElementById('fcol-decks-hub');
    const detail = document.getElementById('fcol-deck-detail');
    if (detail) detail.classList.add('hidden');
    if (hub) {
      hub.classList.remove('hidden');
      hub.innerHTML = '<div class="col-span-full bg-surf border border-ui rounded-[6px] py-10 text-center mono-num text-xs text-mut">Cargando mazos...</div>';
    }
    try {
      const res = await Api.social.getFriendDecks(uid);
      if (String(activeFriendCollection?.user?.userId) !== String(uid)) return;
      activeFriendDecks = Array.isArray(res?.decks) ? res.decks : [];
      activeFriendDecksLoadedForId = String(uid);
      const decksTabBtn = document.getElementById('fcol-decks-tab-btn');
      if (decksTabBtn) {
        decksTabBtn.textContent = `Mazos (${activeFriendDecks.length})`;
      }
    } catch (err) {
      showToast(err.message || 'No se pudieron cargar los mazos de este amigo.', 'error');
      if (hub) {
        hub.innerHTML = '<div class="col-span-full bg-surf border border-ui rounded-[6px] py-10 text-center text-xs text-mut">No se pudieron cargar los mazos.</div>';
      }
      return;
    }
  }

  renderFriendDecksSection();
}

function openFriendDeck(deckId) {
  activeFriendDeckId = String(deckId);
  const searchEl = document.getElementById('fdeck-search-input');
  if (searchEl) searchEl.value = '';
  renderFriendDecksSection();
}

function closeFriendDeck() {
  activeFriendDeckId = null;
  renderFriendDecksSection();
}

function setFriendDeckView(mode) {
  friendDeckViewMode = mode === 'visual' ? 'visual' : 'list';
  document.querySelectorAll('.fdeck-view-btn').forEach(btn => {
    const act = btn.getAttribute('data-fdview') === friendDeckViewMode;
    btn.classList.toggle('is-active', act);
    btn.setAttribute('aria-pressed', act ? 'true' : 'false');
  });
  renderFriendDeckDetail();
}

function renderFriendDecksSection() {
  const hub = document.getElementById('fcol-decks-hub');
  const detail = document.getElementById('fcol-deck-detail');
  if (!hub || !detail) return;

  if (activeFriendDeckId !== null) {
    hub.classList.add('hidden');
    detail.classList.remove('hidden');
    renderFriendDeckDetail();
    return;
  }

  detail.classList.add('hidden');
  hub.classList.remove('hidden');

  if (!activeFriendDecks.length) {
    hub.innerHTML = '<div class="col-span-full bg-surf border border-ui rounded-[6px] py-10 text-center text-xs text-mut">Este jugador todavía no tiene mazos guardados.</div>';
    return;
  }

  hub.innerHTML = activeFriendDecks.map(d => {
    const all = flattenDeckCards(d);
    const totalCards = all.reduce((s, c) => s + Number(c.quantity || 0), 0);
    const targetSize = d.format === 'Commander' ? 100 : 60;
    const totalVal = all.reduce((s, c) => s + Number(c.priceEur || 0) * Number(c.quantity || 0), 0);
    const ownedCopies = all.reduce((s, c) => s + Math.min(Number(c.quantity || 0), Number(c.ownedQty || 0)), 0);

    const colorSet = new Set();
    all.forEach(c => {
      (c.mana || []).forEach(sym => {
        const up = String(sym).toUpperCase();
        ['W', 'U', 'B', 'R', 'G'].forEach(col => { if (up.includes(col)) colorSet.add(col); });
      });
    });
    const colorPips = ['W', 'U', 'B', 'R', 'G']
      .filter(c => colorSet.has(c))
      .map(c => `<span class="mana-pip mana-${c}">${c}</span>`)
      .join('');

    const cover = resolveDeckCoverInfo(d);
    const coverHtml = cover.url
      ? `<img src="${escapeHtml(cover.url)}" alt="${escapeHtml(d.name)}" loading="lazy" />`
      : `<div class="w-full h-full flex items-center justify-center mono-num text-xs text-mut">${escapeHtml(d.format || 'MTG')}</div>`;

    return `
      <article class="deck-box-card flex flex-col">
        <div data-action="open-friend-deck" data-deck-id="${escapeHtml(d.id)}" class="deck-box-cover cursor-pointer">
          ${coverHtml}
          <div class="deck-box-cover-overlay"></div>
          <div class="absolute top-2 left-2 right-2 flex items-center justify-between gap-1.5">
            <span class="mono-num text-[10px] font-bold uppercase px-2 py-0.5 rounded-[4px] bg-black/70 text-white border border-white/15">${escapeHtml(d.format || 'Commander')}</span>
            <div class="flex items-center gap-0.5">${colorPips}</div>
          </div>
          <div class="absolute bottom-2 left-2.5 right-2.5">
            <h3 class="text-sm font-bold text-white leading-tight truncate drop-shadow">${escapeHtml(d.name)}</h3>
            <div class="mono-num text-[10px] text-white/80 truncate">${escapeHtml(cover.label)}</div>
          </div>
        </div>
        <div class="p-3 space-y-2.5 flex-1 flex flex-col justify-between bg-surf">
          <div class="flex items-center justify-between mono-num text-[11px]">
            <span class="text-main font-semibold">${totalCards}/${targetSize} cartas</span>
            <span class="font-bold text-acc">${formatEur(totalVal)}</span>
          </div>
          <div class="flex items-center justify-between mono-num text-[10px] text-mut">
            <span>${ownedCopies}/${totalCards} en su colección</span>
            <span>${totalCards < targetSize ? `Incompleto (${totalCards}/${targetSize})` : (totalCards - ownedCopies === 0 && totalCards > 0 ? '✓ Completo' : `Faltan ${Math.max(0, totalCards - ownedCopies)} en colección`)}</span>
          </div>
          <div class="pt-2 border-t border-ui">
            <button type="button" data-action="open-friend-deck" data-deck-id="${escapeHtml(d.id)}" class="w-full py-1.5 rounded-[4px] btn-acc mono-num text-[11px] font-semibold cursor-pointer">Inspeccionar mazo</button>
          </div>
        </div>
      </article>
    `;
  }).join('');
}

function renderFriendDeckDetail() {
  const deck = activeFriendDecks.find(d => String(d.id) === String(activeFriendDeckId));
  const container = document.getElementById('fcol-deck-cards-container');
  if (!deck || !container) {
    closeFriendDeck();
    return;
  }

  document.querySelectorAll('.fdeck-view-btn').forEach(btn => {
    const act = btn.getAttribute('data-fdview') === friendDeckViewMode;
    btn.classList.toggle('is-active', act);
    btn.setAttribute('aria-pressed', act ? 'true' : 'false');
  });

  const groups = Array.isArray(deck.groups) ? deck.groups : [];
  const allCards = flattenDeckCards(deck);
  const totalCards = allCards.reduce((s, c) => s + Number(c.quantity || 0), 0);
  const targetSize = deck.format === 'Commander' ? 100 : 60;
  const totalVal = allCards.reduce((s, c) => s + Number(c.priceEur || 0) * Number(c.quantity || 0), 0);
  const ownedCopies = allCards.reduce((s, c) => s + Math.min(Number(c.quantity || 0), Number(c.ownedQty || 0)), 0);

  const colorSet = new Set();
  allCards.forEach(c => {
    (c.mana || []).forEach(sym => {
      const up = String(sym).toUpperCase();
      ['W', 'U', 'B', 'R', 'G'].forEach(col => { if (up.includes(col)) colorSet.add(col); });
    });
  });
  const colorPipsHtml = ['W', 'U', 'B', 'R', 'G']
    .filter(c => colorSet.has(c))
    .map(c => `<span class="mana-pip mana-${c}">${c}</span>`)
    .join('') || '<span class="mana-pip mana-C">C</span>';

  const titleEl = document.getElementById('fdeck-title');
  const formatEl = document.getElementById('fdeck-format-badge');
  const pipsEl = document.getElementById('fdeck-color-pips');
  const metaEl = document.getElementById('fdeck-meta');
  if (titleEl) titleEl.textContent = deck.name || 'Mazo sin nombre';
  if (formatEl) formatEl.textContent = (deck.format || 'Commander').toUpperCase();
  if (pipsEl) pipsEl.innerHTML = colorPipsHtml;
  if (metaEl) metaEl.textContent = `${totalCards}/${targetSize} cartas · ${formatEur(totalVal)} · ${ownedCopies}/${totalCards} en su colección`;

  const q = (document.getElementById('fdeck-search-input')?.value || '').trim().toLowerCase();

  const filteredGroups = groups
    .map(g => {
      const cards = (g.cards || []).filter(c => {
        if (!q) return true;
        const hay = `${c.name || ''} ${c.setCode || ''} ${c.typeLine || ''} ${g.title || ''}`.toLowerCase();
        return hay.includes(q);
      });
      return { title: g.title || 'Cartas', cards };
    })
    .filter(g => g.cards.length > 0);

  if (!filteredGroups.length) {
    container.innerHTML = `<div class="bg-surf border border-ui rounded-[6px] py-10 text-center text-xs text-mut">${q ? 'No hay cartas en este mazo que coincidan con la búsqueda.' : 'Este mazo todavía no tiene cartas.'}</div>`;
    return;
  }

  if (friendDeckViewMode === 'visual') {
    container.innerHTML = filteredGroups.map(g => {
      const groupCopies = g.cards.reduce((s, c) => s + Number(c.quantity || 0), 0);
      const cardsHtml = g.cards.map(c => {
        const qty = Number(c.quantity || 1);
        const unitPrice = Number(c.priceEur || 0);
        const subtotal = unitPrice * qty;
        const hasOwned = Number(c.ownedQty || 0) >= qty;
        return `
          <article class="bg-main border border-ui rounded-[6px] overflow-hidden flex flex-col">
            <div class="px-2 py-1 bg-surf border-b border-ui flex items-center justify-between gap-1">
              <span class="mono-num text-[10px] font-bold text-acc">${qty}x [${escapeHtml(c.setCode || 'MTG')}]</span>
              <span class="mono-num text-[9px] ${hasOwned ? 'text-[var(--pos)] font-semibold' : 'text-mut'}">${hasOwned ? '✓ En col.' : `${Number(c.ownedQty || 0)}/${qty}`}</span>
            </div>
            <div data-action="open-card-page" data-card-id="${Number(c.cardId)}" class="p-2 cursor-pointer">
              <div class="mtg-card-frame">${buildCardImageHtml(c, 'normal')}</div>
            </div>
            <div class="px-2.5 py-2 bg-surf border-t border-ui space-y-1">
              <div data-action="open-card-page" data-card-id="${Number(c.cardId)}" class="text-xs font-semibold text-main truncate cursor-pointer hover:underline">${escapeHtml(c.name)}</div>
              <div class="flex items-center justify-between mono-num text-[10px]">
                <span class="text-mut">${formatEur(unitPrice)}/u</span>
                <span class="font-bold text-main">${formatEur(subtotal)}</span>
              </div>
            </div>
          </article>
        `;
      }).join('');

      return `
        <section class="bg-surf border border-ui rounded-[6px] p-3.5 space-y-2.5">
          <div class="flex items-center justify-between border-b border-ui pb-2">
            <h4 class="mono-num text-xs font-bold uppercase tracking-wide text-main">${escapeHtml(g.title)}</h4>
            <span class="mono-num text-[11px] text-mut">${groupCopies} ${groupCopies === 1 ? 'carta' : 'cartas'}</span>
          </div>
          <div class="market-cards-grid">${cardsHtml}</div>
        </section>
      `;
    }).join('');
    return;
  }

  // Modo Lista (solo lectura)
  container.innerHTML = filteredGroups.map(g => {
    const groupCopies = g.cards.reduce((s, c) => s + Number(c.quantity || 0), 0);
    const groupValue = g.cards.reduce((s, c) => s + Number(c.priceEur || 0) * Number(c.quantity || 0), 0);
    const rowsHtml = g.cards.map(c => {
      const qty = Number(c.quantity || 1);
      const unitPrice = Number(c.priceEur || 0);
      const subtotal = unitPrice * qty;
      const manaHtml = typeof renderManaBadges === 'function' ? renderManaBadges(c.mana || []) : '';
      return `
        <tr class="hover:bg-[var(--surface-2)]/60">
          <td class="py-2 px-3 mono-num text-xs font-bold text-acc w-12">${qty}x</td>
          <td class="py-2 px-3">
            <div data-action="open-card-page" data-card-id="${Number(c.cardId)}" class="flex items-center gap-2 cursor-pointer">
              <div class="mtg-thumb-frame">${buildCardImageHtml(c, 'small')}</div>
              <div class="min-w-0">
                <div class="text-xs font-semibold text-main truncate hover:underline">${escapeHtml(c.name)}</div>
                <div class="text-[10px] text-mut truncate">${escapeHtml(c.typeLine || '')}</div>
              </div>
            </div>
          </td>
          <td class="py-2 px-3 mono-num text-xs text-mut">[${escapeHtml(c.setCode || 'MTG')}]</td>
          <td class="py-2 px-3"><div class="flex items-center gap-0.5">${manaHtml}</div></td>
          <td class="py-2 px-3 mono-num text-xs text-mut text-right">${formatEur(unitPrice)}</td>
          <td class="py-2 px-3.5 mono-num text-xs font-bold text-main text-right">${formatEur(subtotal)}</td>
        </tr>
      `;
    }).join('');

    return `
      <section class="bg-surf border border-ui rounded-[6px] overflow-hidden">
        <div class="px-3.5 py-2 bg-alt border-b border-ui flex items-center justify-between">
          <h4 class="mono-num text-xs font-bold uppercase tracking-wide text-main">${escapeHtml(g.title)} <span class="text-mut font-normal">(${groupCopies})</span></h4>
          <span class="mono-num text-[11px] font-semibold text-acc">${formatEur(groupValue)}</span>
        </div>
        <div class="table-scroll-wrap">
          <table class="data-table text-left">
            <thead>
              <tr class="border-b border-ui mono-num text-[10px] uppercase text-mut">
                <th class="py-1.5 px-3 font-semibold">Cant.</th>
                <th class="py-1.5 px-3 font-semibold">Carta</th>
                <th class="py-1.5 px-3 font-semibold">Edición</th>
                <th class="py-1.5 px-3 font-semibold">Maná</th>
                <th class="py-1.5 px-3 font-semibold text-right">Precio</th>
                <th class="py-1.5 px-3.5 font-semibold text-right">Total</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[var(--border)]">${rowsHtml}</tbody>
          </table>
        </div>
      </section>
    `;
  }).join('');
}

function setFriendCollectionView(mode) {
  friendCollectionViewMode = mode === 'table' ? 'table' : 'grid';
  document.querySelectorAll('.fcol-view-btn').forEach(btn => {
    const act = btn.getAttribute('data-fview') === friendCollectionViewMode;
    btn.classList.toggle('is-active', act);
    btn.setAttribute('aria-pressed', act ? 'true' : 'false');
  });
  renderFriendCollectionItems();
}

function resetFriendCollectionFilters() {
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  setVal('fcol-search-input', '');
  setVal('fcol-price-filter', 'ALL');
  setVal('fcol-deck-filter', 'ALL');
  setVal('fcol-rarity-filter', 'ALL');
  setVal('fcol-sort-select', 'total:desc');
  renderFriendCollectionItems();
}

function renderFriendCollectionItems() {
  if (!activeFriendCollection) return;
  const rawItems = Array.isArray(activeFriendCollection.items) ? activeFriendCollection.items : [];
  const q = (document.getElementById('fcol-search-input')?.value || '').trim().toLowerCase();
  const priceF = document.getElementById('fcol-price-filter')?.value || 'ALL';
  const deckF = document.getElementById('fcol-deck-filter')?.value || 'ALL';
  const rarityF = document.getElementById('fcol-rarity-filter')?.value || 'ALL';
  const sortVal = document.getElementById('fcol-sort-select')?.value || 'total:desc';

  let filtered = rawItems.filter(it => {
    if (q) {
      const hay = `${it.name || ''} ${it.setCode || ''} ${it.typeLine || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    const p = Number(it.unitPriceEur || 0);
    if (priceF === '20PLUS' && p < 20) return false;
    if (priceF === '5TO20' && (p < 5 || p >= 20)) return false;
    if (priceF === '1TO5' && (p < 1 || p >= 5)) return false;
    if (priceF === 'UNDER1' && p >= 1) return false;

    const dCount = Number(it.deckCount || 0);
    if (deckF === 'IN_DECKS' && dCount === 0) return false;
    if (deckF === 'FREE' && dCount > 0) return false;

    if (rarityF !== 'ALL' && String(it.rarity || '') !== rarityF) return false;
    return true;
  });

  const [sortKey, sortDir] = sortVal.split(':');
  const mult = sortDir === 'asc' ? 1 : -1;
  filtered.sort((a, b) => {
    if (sortKey === 'name') return mult * String(a.name || '').localeCompare(String(b.name || ''), 'es');
    if (sortKey === 'price') return mult * (Number(a.unitPriceEur || 0) - Number(b.unitPriceEur || 0));
    if (sortKey === 'qty') return mult * (Number(a.quantity || 0) - Number(b.quantity || 0));
    if (sortKey === 'decks') return mult * (Number(a.deckCount || 0) - Number(b.deckCount || 0));
    return mult * (Number(a.totalValueEur || 0) - Number(b.totalValueEur || 0));
  });

  const countEl = document.getElementById('fcol-count-label');
  if (countEl) countEl.textContent = `${filtered.length} de ${rawItems.length} cartas`;

  const gridWrap = document.getElementById('fcol-grid-wrap');
  const tableWrap = document.getElementById('fcol-table-wrap');
  const gridBody = document.getElementById('fcol-grid-body');
  const tableBody = document.getElementById('fcol-table-body');
  if (gridWrap) gridWrap.classList.toggle('hidden', friendCollectionViewMode !== 'grid');
  if (tableWrap) tableWrap.classList.toggle('hidden', friendCollectionViewMode !== 'table');

  if (!filtered.length) {
    const empty = '<div class="col-span-full py-8 text-center text-xs text-mut">No hay cartas que coincidan con los filtros actuales.</div>';
    if (gridBody) gridBody.innerHTML = empty;
    if (tableBody) tableBody.innerHTML = `<tr><td colspan="7">${empty}</td></tr>`;
    return;
  }

  if (friendCollectionViewMode === 'grid' && gridBody) {
    gridBody.innerHTML = filtered.map(it => {
      const decks = Array.isArray(it.usedInDecks) ? it.usedInDecks : [];
      const deckBadge = decks.length
        ? `<span title="En mazos: ${escapeHtml(decks.join(', '))}" class="mono-num text-[9px] font-bold px-1.5 py-0.5 rounded-[3px] bg-acc-soft text-acc">En ${decks.length} ${decks.length === 1 ? 'mazo' : 'mazos'}</span>`
        : `<span class="mono-num text-[9px] text-mut">Libre</span>`;
      return `
        <article class="bg-main border border-ui rounded-[6px] overflow-hidden flex flex-col">
          <div class="px-2 py-1 bg-surf border-b border-ui flex items-center justify-between gap-1">
            <span class="mono-num text-[10px] font-bold text-acc">${it.quantity}x [${escapeHtml(it.setCode)}]</span>
            ${deckBadge}
          </div>
          <div data-action="open-card-page" data-card-id="${Number(it.cardId)}" class="p-2 cursor-pointer">
            <div class="mtg-card-frame">${buildCardImageHtml(it, 'normal')}</div>
          </div>
          <div class="px-2.5 py-2 bg-surf border-t border-ui space-y-1">
            <div data-action="open-card-page" data-card-id="${Number(it.cardId)}" class="text-xs font-semibold text-main truncate cursor-pointer hover:underline">${escapeHtml(it.name)}</div>
            <div class="flex items-center justify-between mono-num text-[10px]">
              <span class="text-mut">${escapeHtml(it.conditionGrade)} · ${formatEur(it.unitPriceEur)}/u</span>
              <span class="font-bold text-main">${formatEur(it.totalValueEur)}</span>
            </div>
          </div>
        </article>
      `;
    }).join('');
  } else if (tableBody) {
    tableBody.innerHTML = filtered.map(it => {
      const decks = Array.isArray(it.usedInDecks) ? it.usedInDecks : [];
      const deckCell = decks.length
        ? `<span title="${escapeHtml(decks.join(', '))}" class="mono-num text-[10px] font-semibold px-1.5 py-0.5 rounded-[3px] bg-acc-soft text-acc">En ${decks.length}: ${escapeHtml(decks.slice(0, 2).join(', '))}${decks.length > 2 ? '…' : ''}</span>`
        : '<span class="mono-num text-[10px] text-mut">Libre</span>';
      return `
        <tr class="hover:bg-[var(--surface-2)]/60">
          <td class="py-2 px-3.5">
            <div data-action="open-card-page" data-card-id="${Number(it.cardId)}" class="flex items-center gap-2 cursor-pointer">
              <div class="mtg-thumb-frame">${buildCardImageHtml(it, 'small')}</div>
              <span class="text-xs font-semibold text-main hover:underline">${escapeHtml(it.name)}</span>
            </div>
          </td>
          <td class="py-2 px-3 mono-num text-xs text-mut">[${escapeHtml(it.setCode)}]</td>
          <td class="py-2 px-3 mono-num text-xs text-mut">${escapeHtml(it.conditionGrade)}</td>
          <td class="py-2 px-3 mono-num text-xs font-bold text-acc text-right">${it.quantity}x</td>
          <td class="py-2 px-3 mono-num text-xs text-mut text-right">${formatEur(it.unitPriceEur)}</td>
          <td class="py-2 px-3 mono-num text-xs font-bold text-main text-right">${formatEur(it.totalValueEur)}</td>
          <td class="py-2 px-3.5">${deckCell}</td>
        </tr>
      `;
    }).join('');
  }
}


// ============================================================================
// 11. MÓDULO 6 — NOTICIAS / NEWS (PÚBLICO)
// ============================================================================
function formatNewsDate(rawIso) {
  if (!rawIso) return 'Reciente';
  const dt = new Date(rawIso);
  if (Number.isNaN(dt.getTime())) return String(rawIso).slice(0, 10);
  return dt.toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatNewsParagraphs(rawText) {
  const escaped = escapeHtml(rawText || '');
  return escaped.replace(/\r?\n/g, '<br>');
}

async function loadNewsFeed() {
  const container = document.getElementById('news-feed-list');
  if (!container) return;
  try {
    const list = await Api.news.list();
    newsArticles = Array.isArray(list) ? list : [];
    renderNewsFeed();
  } catch (err) {
    container.innerHTML = `<div class="col-span-full bg-surf border border-ui rounded-[6px] p-6 text-center mono-num text-xs" style="color:var(--neg);">${escapeHtml(err.message || 'No se pudieron cargar las noticias.')}</div>`;
  }
}

function renderNewsFeed() {
  const container = document.getElementById('news-feed-list');
  const countBadge = document.getElementById('news-count-badge');
  if (countBadge) {
    countBadge.textContent = `${newsArticles.length} ${newsArticles.length === 1 ? 'artículo' : 'artículos'}`;
  }
  if (!container) return;

  if (!newsArticles.length) {
    container.innerHTML = `
      <div class="col-span-full bg-surf border border-ui rounded-[6px] p-8 text-center space-y-2">
        <div class="text-sm font-bold text-main">Todavía no hay noticias publicadas</div>
        <p class="mono-num text-xs text-mut">Los administradores pueden publicar anuncios y novedades desde el Panel de Admin.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = newsArticles.map((art, idx) => {
    const isFeatured = Boolean(art.pinned) || idx === 0;
    const spanCls = isFeatured && art.pinned ? 'lg:col-span-2' : '';
    return `
      <article class="bg-surf border border-ui rounded-[6px] overflow-hidden flex flex-col ${spanCls}">
        <div class="px-4 py-2.5 bg-alt border-b border-ui flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-1.5">
            ${art.pinned ? '<span class="mono-num text-[10px] font-bold px-1.5 py-0.5 rounded-[3px] btn-acc uppercase">Fijada</span>' : ''}
            <span class="mono-num text-[10px] font-bold px-1.5 py-0.5 rounded-[3px] bg-acc-soft uppercase">${escapeHtml(art.category || 'Anuncio')}</span>
          </div>
          <div class="mono-num text-[10px] text-mut">
            Por <strong class="text-main">${escapeHtml(art.authorHandle || '@admin')}</strong> · ${escapeHtml(formatNewsDate(art.createdAt))}
          </div>
        </div>
        <div class="p-4 space-y-2.5 flex-1">
          <h2 class="text-base font-bold text-main leading-snug">${escapeHtml(art.title)}</h2>
          ${art.summary ? `<p class="text-xs font-medium text-acc leading-relaxed">${escapeHtml(art.summary)}</p>` : ''}
          <div class="text-xs text-main leading-relaxed pt-2 border-t border-ui">${formatNewsParagraphs(art.content)}</div>
        </div>
      </article>
    `;
  }).join('');
}

// ============================================================================
// 12. MÓDULO 7 — PANEL DE ADMINISTRACIÓN (SOLO ADMIN)
// ============================================================================
async function loadAdminPanel() {
  if (!isAdminUser()) {
    showToast('Se requieren permisos de administrador.', 'error');
    await switchModule('mercado', { replaceHash: true });
    return;
  }
  try {
    const [overview, newsList] = await Promise.all([
      Api.admin.overview(),
      Api.news.list()
    ]);
    adminOverview = overview;
    newsArticles = Array.isArray(newsList) ? newsList : [];
    renderAdminStats();
    renderAdminUsersTable();
    renderAdminNewsList();
  } catch (err) {
    showToast(err.message || 'No se pudo cargar el panel de administración.', 'error');
  }
}

function renderAdminStats() {
  const grid = document.getElementById('admin-stats-grid');
  if (!grid || !adminOverview || !adminOverview.stats) return;
  const s = adminOverview.stats;
  const kpis = [
    { label: 'Usuarios', val: s.totalUsers },
    { label: 'Admins', val: s.adminCount, accent: true },
    { label: 'Bloqueados', val: s.blockedCount, danger: s.blockedCount > 0 },
    { label: 'Cartas H2', val: s.totalCards },
    { label: 'Mazos', val: s.totalDecks },
    { label: 'Lotes', val: s.totalOrders },
    { label: 'Noticias', val: s.totalNews }
  ];
  grid.innerHTML = kpis.map(k => `
    <div class="bg-surf border border-ui rounded-[6px] p-3 space-y-0.5">
      <div class="mono-num text-[10px] uppercase text-mut">${escapeHtml(k.label)}</div>
      <div class="mono-num text-lg font-bold ${k.accent ? 'text-acc' : 'text-main'}" ${k.danger ? 'style="color:var(--neg);"' : ''}>${Number(k.val || 0).toLocaleString('es-ES')}</div>
    </div>
  `).join('');
}

function renderAdminUsersTable() {
  const tbody = document.getElementById('admin-users-tbody');
  if (!tbody) return;
  const users = Array.isArray(adminOverview?.users) ? adminOverview.users : [];
  const q = (document.getElementById('admin-user-search')?.value || '').trim().toLowerCase();

  const filtered = q
    ? users.filter(u =>
        String(u.handle || '').toLowerCase().includes(q) ||
        String(u.email || '').toLowerCase().includes(q) ||
        String(u.role || '').toLowerCase().includes(q)
      )
    : users;

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="py-6 px-4 text-center mono-num text-xs text-mut">No hay usuarios que coincidan con el filtro.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(u => {
    const isAdmin = String(u.role || '').toUpperCase() === 'ADMIN';
    const isActive = Boolean(u.active);
    const isSelf = Boolean(u.currentUser);
    const nextRole = isAdmin ? 'USER' : 'ADMIN';
    const roleBtnLabel = isAdmin ? 'Quitar Admin' : 'Hacer Admin';
    const statusBtnLabel = isActive ? 'Bloquear' : 'Desbloquear';

    return `
      <tr class="hover:bg-[var(--bg)] transition-colors">
        <td class="py-2.5 px-3.5">
          <div class="flex items-center gap-1.5">
            <span class="text-xs font-bold text-main">${escapeHtml(u.handle)}</span>
            ${isSelf ? '<span class="mono-num text-[9px] px-1 py-0.5 rounded-[3px] solid-badge text-mut">TÚ</span>' : ''}
          </div>
        </td>
        <td class="py-2.5 px-3 mono-num text-xs text-mut">${escapeHtml(u.email)}</td>
        <td class="py-2.5 px-3">
          <span class="mono-num text-[10px] font-bold px-1.5 py-0.5 rounded-[3px] ${isAdmin ? 'bg-acc-soft' : 'solid-badge text-mut'} uppercase">${escapeHtml(u.role || 'USER')}</span>
        </td>
        <td class="py-2.5 px-3">
          <span class="mono-num text-[10px] font-semibold px-1.5 py-0.5 rounded-[3px] border border-ui" style="color:${isActive ? 'var(--pos)' : 'var(--neg)'};">${isActive ? 'Activo' : 'Bloqueado'}</span>
        </td>
        <td class="py-2.5 px-3 mono-num text-xs text-right text-main">${Number(u.decksCount || 0)}</td>
        <td class="py-2.5 px-3.5 text-right">
          <div class="inline-flex flex-wrap justify-end items-center gap-1.5">
            <button
              type="button"
              data-action="admin-toggle-role"
              data-user-id="${Number(u.id)}"
              data-next-role="${nextRole}"
              data-handle="${escapeHtml(u.handle)}"
              ${isSelf && isAdmin ? 'disabled title="No puedes quitarte Admin a ti mismo"' : ''}
              class="px-2 py-1 rounded-[4px] ${isAdmin ? 'bg-main border border-ui text-main' : 'btn-acc'} mono-num text-[10px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >${roleBtnLabel}</button>
            <button
              type="button"
              data-action="admin-reset-pass"
              data-user-id="${Number(u.id)}"
              data-handle="${escapeHtml(u.handle)}"
              ${isSelf ? 'disabled title="Cambia tu propia contraseña desde Mi cuenta"' : ''}
              class="px-2 py-1 rounded-[4px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-[10px] font-medium text-main cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >Reset clave</button>
            <button
              type="button"
              data-action="admin-toggle-status"
              data-user-id="${Number(u.id)}"
              data-next-active="${!isActive}"
              data-handle="${escapeHtml(u.handle)}"
              ${isSelf ? 'disabled title="No puedes bloquear tu propia cuenta"' : ''}
              class="px-2 py-1 rounded-[4px] bg-main border border-ui hover:border-[var(--neg)] mono-num text-[10px] font-medium text-main cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >${statusBtnLabel}</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

async function toggleAdminUserRole(userId, nextRole, handle) {
  const actionText = nextRole === 'ADMIN'
    ? `¿Ascender a ${handle} a Administrador? Tendrá acceso al Panel de Admin.`
    : `¿Quitar el rol de Administrador a ${handle}?`;
  const ok = await openConfirmModal({
    title: 'Cambiar rol de usuario',
    message: actionText,
    confirmLabel: nextRole === 'ADMIN' ? 'Hacer Admin' : 'Quitar Admin',
    danger: nextRole !== 'ADMIN'
  });
  if (!ok) return;
  try {
    await Api.admin.updateRole(userId, nextRole);
    showToast(`Rol de ${handle} actualizado a ${nextRole}.`, 'success');
    await loadAdminPanel();
  } catch (err) {
    showToast(err.message || 'No se pudo cambiar el rol.', 'error');
  }
}

async function toggleAdminUserStatus(userId, nextActive, handle) {
  const actionText = nextActive
    ? `¿Desbloquear la cuenta de ${handle}?`
    : `¿Bloquear la cuenta de ${handle}? Se cerrará su sesión inmediatamente.`;
  const ok = await openConfirmModal({
    title: nextActive ? 'Desbloquear cuenta' : 'Bloquear cuenta',
    message: actionText,
    confirmLabel: nextActive ? 'Desbloquear' : 'Bloquear',
    danger: !nextActive
  });
  if (!ok) return;
  try {
    await Api.admin.updateStatus(userId, nextActive);
    showToast(nextActive ? `Cuenta ${handle} desbloqueada.` : `Cuenta ${handle} bloqueada.`, 'success');
    await loadAdminPanel();
  } catch (err) {
    showToast(err.message || 'No se pudo actualizar el estado.', 'error');
  }
}

async function promptAdminResetPassword(userId, handle) {
  const newPass = window.prompt(`Introduce una nueva contraseña temporal para ${handle} (mínimo 6 caracteres):`);
  if (newPass === null) return;
  if (newPass.length < 6) {
    showToast('La contraseña debe tener al menos 6 caracteres.', 'error');
    return;
  }
  try {
    await Api.admin.resetPassword(userId, newPass);
    showToast(`Contraseña de ${handle} restablecida. Su sesión anterior ha sido cerrada.`, 'success');
  } catch (err) {
    showToast(err.message || 'No se pudo restablecer la contraseña.', 'error');
  }
}

async function submitAdminNews() {
  const titleEl = document.getElementById('admin-news-title');
  const catEl = document.getElementById('admin-news-category');
  const sumEl = document.getElementById('admin-news-summary');
  const contentEl = document.getElementById('admin-news-content');
  const pinnedEl = document.getElementById('admin-news-pinned');
  const btn = document.getElementById('admin-news-submit-btn');

  const title = (titleEl?.value || '').trim();
  const category = (catEl?.value || 'Anuncio').trim();
  const summary = (sumEl?.value || '').trim();
  const content = (contentEl?.value || '').trim();
  const pinned = Boolean(pinnedEl?.checked);

  if (title.length < 3 || content.length < 5) {
    showToast('Completa el título y el contenido de la noticia.', 'error');
    return;
  }

  await withButtonLock(btn, 'Publicando...', async () => {
    try {
      await Api.news.create({ title, category, summary, content, pinned });
      if (titleEl) titleEl.value = '';
      if (sumEl) sumEl.value = '';
      if (contentEl) contentEl.value = '';
      if (pinnedEl) pinnedEl.checked = false;
      showToast('Noticia publicada en 6. Noticias.', 'success');
      await loadAdminPanel();
    } catch (err) {
      showToast(err.message || 'No se pudo publicar la noticia.', 'error');
    }
  });
}

function renderAdminNewsList() {
  const listEl = document.getElementById('admin-news-list');
  const countEl = document.getElementById('admin-news-count');
  if (countEl) {
    countEl.textContent = `${newsArticles.length} ${newsArticles.length === 1 ? 'artículo' : 'artículos'}`;
  }
  if (!listEl) return;

  if (!newsArticles.length) {
    listEl.innerHTML = `<div class="p-6 text-center mono-num text-xs text-mut">No hay noticias publicadas todavía.</div>`;
    return;
  }

  listEl.innerHTML = newsArticles.map(art => `
    <div class="p-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3 hover:bg-[var(--bg)] transition-colors">
      <div class="min-w-0 space-y-1">
        <div class="flex flex-wrap items-center gap-1.5">
          ${art.pinned ? '<span class="mono-num text-[9px] font-bold px-1.5 py-0.5 rounded-[3px] btn-acc uppercase">Fijada</span>' : ''}
          <span class="mono-num text-[9px] font-bold px-1.5 py-0.5 rounded-[3px] bg-acc-soft uppercase">${escapeHtml(art.category || 'Anuncio')}</span>
          <span class="mono-num text-[10px] text-mut">${escapeHtml(art.authorHandle || '@admin')} · ${escapeHtml(formatNewsDate(art.createdAt))}</span>
        </div>
        <div class="text-xs font-bold text-main">${escapeHtml(art.title)}</div>
        <p class="text-[11px] text-mut line-clamp-2">${escapeHtml(art.summary || art.content || '')}</p>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <button type="button" onclick="toggleAdminNewsPin(${Number(art.id)})" class="px-2 py-1 rounded-[4px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-[10px] font-medium text-main cursor-pointer">
          ${art.pinned ? 'Desfijar' : 'Fijar'}
        </button>
        <button type="button" onclick="deleteAdminNews(${Number(art.id)})" class="px-2 py-1 rounded-[4px] bg-main border border-ui hover:border-[var(--neg)] mono-num text-[10px] font-medium cursor-pointer" style="color:var(--neg);">
          Eliminar
        </button>
      </div>
    </div>
  `).join('');
}

async function toggleAdminNewsPin(id) {
  try {
    await Api.news.togglePin(id);
    showToast('Estado de fijado actualizado.', 'success');
    await loadAdminPanel();
  } catch (err) {
    showToast(err.message || 'No se pudo actualizar la noticia.', 'error');
  }
}

async function deleteAdminNews(id) {
  const ok = await openConfirmModal({
    title: 'Eliminar noticia',
    message: '¿Seguro que quieres eliminar esta noticia?',
    confirmLabel: 'Eliminar',
    danger: true
  });
  if (!ok) return;
  try {
    await Api.news.remove(id);
    showToast('Noticia eliminada.', 'success');
    await loadAdminPanel();
  } catch (err) {
    showToast(err.message || 'No se pudo eliminar la noticia.', 'error');
  }
}

// ============================================================================
// 13. CENTRO DE NOTIFICACIONES (CAMPANITA + VISTA DEDICADA)
// ============================================================================
let notificationsStore = [];
let notificationFilter = 'all';

function resetNotificationsStore() {
  notificationsStore = [];
  notificationFilter = 'all';
  updateNotificationsBellBadge();
}

function syncNotificationsFromOverview(unreadMessages = null) {
  const incoming = Array.isArray(socialOverview?.incomingRequests) ? socialOverview.incomingRequests : [];
  const activeReqIds = new Set(incoming.map(r => `req-${r.friendshipId}`));

  // Eliminar solicitudes ya resueltas de notificaciones pendientes
  notificationsStore = notificationsStore.filter(n => n.subType !== 'request' || activeReqIds.has(n.id));

  incoming.forEach(req => {
    const id = `req-${req.friendshipId}`;
    if (!notificationsStore.some(n => n.id === id)) {
      notificationsStore.unshift({
        id,
        category: 'friend',
        subType: 'request',
        title: `Solicitud de amistad de ${req.handle}`,
        body: `${req.handle} quiere conectar contigo para compartir colección, mazos y chat.`,
        friendshipId: Number(req.friendshipId),
        friendId: Number(req.userId),
        read: false,
        createdAt: new Date().toISOString()
      });
    }
  });

  if (Array.isArray(unreadMessages)) {
    unreadChatByFriend.clear();
    const unreadMsgIds = new Set();
    unreadMessages.forEach(msg => {
      if (!msg || !msg.id) return;
      const id = `msg-${msg.id}`;
      unreadMsgIds.add(id);
      const senderKey = String(msg.senderId);
      unreadChatByFriend.set(senderKey, (unreadChatByFriend.get(senderKey) || 0) + 1);
      if (!notificationsStore.some(n => n.id === id)) {
        notificationsStore.push({
          id,
          category: 'message',
          messageId: Number(msg.id),
          title: `Nuevo mensaje de ${msg.senderHandle}`,
          body: msg.content || '',
          friendId: Number(msg.senderId),
          read: false,
          createdAt: msg.createdAt || new Date().toISOString()
        });
      }
    });
    notificationsStore.forEach(n => {
      if (n.category === 'message' && n.messageId && !unreadMsgIds.has(n.id)) {
        n.read = true;
      }
    });
    notificationsStore.sort((a, b) => {
      if (a.read !== b.read) return a.read ? 1 : -1;
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
  }

  updateNotificationsBellBadge();
}

function addLiveNotification(item) {
  if (!item || !item.id) return;
  if (notificationsStore.some(n => n.id === item.id)) return;
  notificationsStore.unshift({
    read: false,
    createdAt: new Date().toISOString(),
    ...item
  });
  if (notificationsStore.length > 60) {
    notificationsStore = notificationsStore.slice(0, 60);
  }
  updateNotificationsBellBadge();
  if (activeModule === 'notificaciones') {
    renderNotificationsView();
  }
}

function markFriendMessageNotificationsRead(friendId) {
  let changed = false;
  notificationsStore.forEach(n => {
    if (n.category === 'message' && String(n.friendId) === String(friendId) && !n.read) {
      n.read = true;
      changed = true;
    }
  });
  if (changed) {
    updateNotificationsBellBadge();
    if (activeModule === 'notificaciones') renderNotificationsView();
  }
}

function updateNotificationsBellBadge() {
  const badge = document.getElementById('notif-bell-badge');
  if (!badge) return;
  if (!currentUser.loggedIn) {
    badge.textContent = '0';
    badge.classList.add('hidden');
    return;
  }
  const unreadCount = notificationsStore.filter(n => !n.read).length;
  badge.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
  badge.classList.toggle('hidden', unreadCount === 0);
}

function setNotificationFilter(filter) {
  notificationFilter = ['unread', 'friend', 'message', 'trade'].includes(filter) ? filter : 'all';
  document.querySelectorAll('.notif-filter-btn').forEach(btn => {
    const act = btn.getAttribute('data-nfilter') === notificationFilter;
    btn.classList.toggle('is-active', act);
    btn.setAttribute('aria-pressed', act ? 'true' : 'false');
  });
  renderNotificationsView();
}

function markNotificationRead(id) {
  const target = notificationsStore.find(n => String(n.id) === String(id));
  if (target && !target.read) {
    target.read = true;
    if (target.category === 'message') {
      if (target.messageId) {
        Api.social.markMessageRead(target.messageId).catch(() => {});
      }
      if (target.friendId) {
        const fid = String(target.friendId);
        const next = Math.max(0, (unreadChatByFriend.get(fid) || 0) - 1);
        if (next === 0) unreadChatByFriend.delete(fid);
        else unreadChatByFriend.set(fid, next);
      }
    }
    updateFriendsNavBadge();
    updateNotificationsBellBadge();
    renderNotificationsView();
  }
}

function markAllNotificationsRead() {
  notificationsStore.forEach(n => { n.read = true; });
  unreadChatByFriend.clear();
  Api.social.markAllMessagesRead().catch(() => {});
  updateFriendsNavBadge();
  updateNotificationsBellBadge();
  renderNotificationsView();
  showToast('Todas las notificaciones marcadas como leídas.', 'success');
}

function renderNotificationsView() {
  const listEl = document.getElementById('notifications-list');
  const summaryEl = document.getElementById('notifications-summary');
  if (!listEl) return;

  const unreadTotal = notificationsStore.filter(n => !n.read).length;
  if (summaryEl) {
    summaryEl.textContent = unreadTotal === 0
      ? `Al día · ${notificationsStore.length} ${notificationsStore.length === 1 ? 'notificación' : 'notificaciones'} totales`
      : `${unreadTotal} sin leer · ${notificationsStore.length} totales`;
  }

  const filtered = notificationsStore.filter(n => {
    if (notificationFilter === 'unread') return !n.read;
    if (notificationFilter === 'friend') return n.category === 'friend';
    if (notificationFilter === 'message') return n.category === 'message';
    if (notificationFilter === 'trade') return n.category === 'trade';
    return true;
  });

  if (!filtered.length) {
    listEl.innerHTML = '<div class="bg-surf border border-ui rounded-[6px] p-8 text-center text-xs text-mut">No tienes notificaciones en esta categoría.</div>';
    return;
  }

  listEl.innerHTML = filtered.map(n => {
    const isUnread = !n.read;
    const catBadge = n.category === 'message'
      ? '<span class="mono-num text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-[3px] bg-acc-soft text-acc">Mensaje</span>'
      : (n.category === 'trade'
        ? '<span class="mono-num text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-[3px] solid-badge text-acc">Intercambio</span>'
        : '<span class="mono-num text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-[3px] bg-alt border border-ui text-main">Amistad</span>');
    const stateDot = isUnread
      ? '<span class="inline-block w-2 h-2 rounded-full shrink-0" style="background:var(--accent);" title="No leída"></span>'
      : '<span class="inline-block w-2 h-2 rounded-full shrink-0 bg-[var(--border)]" title="Leída"></span>';

    let actionsHtml = '';
    if (n.subType === 'request' && n.friendshipId) {
      actionsHtml = `
        <button type="button" data-action="notif-accept-friend" data-notif-id="${escapeHtml(n.id)}" data-friendship-id="${Number(n.friendshipId)}" class="px-2.5 py-1 rounded-[4px] btn-acc mono-num text-[10px] font-semibold cursor-pointer">Aceptar</button>
        <button type="button" data-action="notif-reject-friend" data-notif-id="${escapeHtml(n.id)}" data-friendship-id="${Number(n.friendshipId)}" class="px-2.5 py-1 rounded-[4px] bg-main border border-ui hover:border-[var(--neg)] mono-num text-[10px] text-mut hover:text-[var(--neg)] cursor-pointer">Rechazar</button>
      `;
    } else if (n.category === 'message' && n.friendId) {
      actionsHtml = `
        <button type="button" data-action="open-notif-chat" data-notif-id="${escapeHtml(n.id)}" data-friend-id="${Number(n.friendId)}" class="px-2.5 py-1 rounded-[4px] btn-acc mono-num text-[10px] font-semibold cursor-pointer">Abrir chat</button>
      `;
    } else if (n.category === 'trade') {
      actionsHtml = `
        <button type="button" data-action="open-notif-trade" data-notif-id="${escapeHtml(n.id)}" class="px-2.5 py-1 rounded-[4px] btn-acc mono-num text-[10px] font-semibold cursor-pointer">Ver intercambio</button>
      `;
    } else if (n.category === 'friend') {
      actionsHtml = `
        <button type="button" onclick="switchModule('amigos')" class="px-2.5 py-1 rounded-[4px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-[10px] font-semibold text-main cursor-pointer">Ir a Amigos</button>
      `;
    }

    const markBtn = isUnread
      ? `<button type="button" data-action="mark-notif-read" data-notif-id="${escapeHtml(n.id)}" class="px-2 py-1 rounded-[4px] bg-main border border-ui hover:border-[var(--accent)] mono-num text-[10px] text-mut hover:text-main cursor-pointer">Marcar leída</button>`
      : '<span class="mono-num text-[10px] text-mut">Leída</span>';

    return `
      <article class="bg-surf border border-ui rounded-[6px] p-3.5 flex flex-wrap items-center justify-between gap-3 ${isUnread ? 'border-l-4' : 'opacity-75'}" style="${isUnread ? 'border-left-color:var(--accent);' : ''}">
        <div class="space-y-1 min-w-0 flex-1">
          <div class="flex items-center gap-2 flex-wrap">
            ${stateDot}
            ${catBadge}
            <span class="text-xs ${isUnread ? 'font-bold text-main' : 'font-medium text-mut'}">${escapeHtml(n.title)}</span>
            <span class="mono-num text-[10px] text-mut">${formatDateShort(n.createdAt)}</span>
          </div>
          ${n.body ? `<p class="text-xs text-mut truncate">${escapeHtml(n.body)}</p>` : ''}
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          ${actionsHtml}
          ${markBtn}
        </div>
      </article>
    `;
  }).join('');
}

// ============================================================================
// 13B. IMPORTAR MAZO POR URL, MENÚ "MÁS", COMBOS Y VERSIONES MÁS BARATAS
// ============================================================================
function toggleDeckMoreMenu(event) {
  if (event) event.stopPropagation();
  const menu = document.getElementById('deck-more-menu');
  if (!menu) return;
  menu.classList.toggle('hidden');
}

function closeDeckMoreMenu() {
  const menu = document.getElementById('deck-more-menu');
  if (menu) menu.classList.add('hidden');
}

document.addEventListener('click', (e) => {
  const menu = document.getElementById('deck-more-menu');
  const btn = document.getElementById('deck-more-menu-btn');
  if (menu && !menu.classList.contains('hidden') && !menu.contains(e.target) && (!btn || !btn.contains(e.target))) {
    menu.classList.add('hidden');
  }
});

function openImportUrlDeckModal() {
  const modal = document.getElementById('import-url-deck-modal');
  const input = document.getElementById('import-url-deck-input');
  const status = document.getElementById('import-url-deck-status');
  if (!modal) return;
  if (input) input.value = '';
  if (status) {
    status.textContent = '';
    status.classList.add('hidden');
  }
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  openOverlayFocus(modal);
  if (input) setTimeout(() => input.focus(), 50);
}

function closeImportUrlDeckModal() {
  const modal = document.getElementById('import-url-deck-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  closeOverlayFocus(modal);
}

async function submitImportUrlDeck(event) {
  event.preventDefault();
  const input = document.getElementById('import-url-deck-input');
  const status = document.getElementById('import-url-deck-status');
  const submitBtn = document.getElementById('import-url-deck-submit');
  const url = input ? input.value.trim() : '';
  if (!url) return;

  if (submitBtn) submitBtn.disabled = true;
  if (status) {
    status.textContent = 'Descargando mazo e importando cartas... (puede tardar unos segundos)';
    status.classList.remove('hidden');
  }
  try {
    const res = await Api.decks.importUrl(url);
    if (res && res.deck) {
      decks.unshift(res.deck);
      activeDeckId = res.deck.id;
      closeImportUrlDeckModal();
      switchModule('mazos');
      openDeckEditor(res.deck.id);
      const nf = Array.isArray(res.notFound) ? res.notFound.length : 0;
      showToast(`Mazo "${res.deck.name}" importado (${res.importedCount} cartas${nf ? `, ${nf} no encontradas` : ''}).`, 'success');
    }
  } catch (err) {
    if (status) {
      status.textContent = err.message || 'Error al importar el mazo desde URL.';
      status.classList.remove('hidden');
    }
    showToast(err.message || 'No se pudo importar el mazo desde URL.', 'error');
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
}

async function optimizeActiveDeckPrintings() {
  const deck = getActiveDeck();
  if (!deck) return;
  showToast('Buscando ediciones más baratas en Scryfall...', 'info');
  try {
    const res = await Api.decks.optimizePrintings(deck.id);
    if (res && res.deck) {
      replaceDeckInState(res.deck);
      renderDeckModule();
      const saved = Number(res.savedEur || 0);
      if (res.swappedCount > 0) {
        showToast(`Optimizado: ${res.swappedCount} cartas cambiadas a su edición más barata (ahorro aprox. ${formatEur(saved)}).`, 'success');
      } else {
        showToast('Tu mazo ya utiliza las ediciones más económicas disponibles.', 'info');
      }
    }
  } catch (err) {
    showToast(err.message || 'No se pudieron optimizar las ediciones.', 'error');
  }
}

async function cloneActiveDeck() {
  const deck = getActiveDeck();
  if (!deck) return;
  try {
    const cloned = await Api.decks.clone(deck.id);
    if (cloned) {
      decks.unshift(cloned);
      activeDeckId = cloned.id;
      openDeckEditor(cloned.id);
      showToast(`Mazo clonado como "${cloned.name}".`, 'success');
    }
  } catch (err) {
    showToast(err.message || 'No se pudo clonar el mazo.', 'error');
  }
}

function exportActiveDeckTxt() {
  const deck = getActiveDeck();
  if (!deck) return;
  const cards = flattenDeckCards(deck);
  if (!cards.length) {
    showToast('El mazo no tiene cartas para exportar.', 'info');
    return;
  }
  const lines = cards.map(c => `${c.quantity || 1} ${c.name} (${(c.setCode || '').toUpperCase()})`);
  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${(deck.name || 'mazo').replace(/[^a-z0-9_-]+/gi, '_')}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(`Mazo exportado (${cards.length} líneas).`, 'success');
}

async function openDeckCombosModal() {
  const deck = getActiveDeck();
  const modal = document.getElementById('deck-combos-modal');
  const body = document.getElementById('deck-combos-body');
  const subtitle = document.getElementById('deck-combos-subtitle');
  if (!deck || !modal || !body) return;

  if (subtitle) subtitle.textContent = `${deck.name} · consultando Commander Spellbook...`;
  body.innerHTML = '<div class="py-10 text-center mono-num text-xs text-mut">Buscando combos incluidos y casi completos...</div>';
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  openOverlayFocus(modal);

  try {
    const data = await Api.decks.combos(deck.id);
    const included = Array.isArray(data?.included) ? data.included : [];
    const almost = Array.isArray(data?.almostIncluded) ? data.almostIncluded : [];
    if (subtitle) {
      subtitle.textContent = `${deck.name} · ${included.length} combos incluidos · ${almost.length} casi incluidos`;
    }
    if (!included.length && !almost.length) {
      body.innerHTML = '<div class="py-10 text-center text-xs text-mut">No se han detectado combos registrados en Commander Spellbook para las cartas actuales de este mazo.</div>';
      return;
    }

    const renderComboCard = (combo, isAlmost) => `
      <div class="p-3 rounded-[5px] bg-main border border-ui space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1">
            ${(combo.cards || []).map(c => {
              const isMissing = (combo.missingCards || []).includes(c);
              return `<span class="mono-num text-[11px] px-1.5 py-0.5 rounded-[3px] ${isMissing ? 'bg-surf border border-[var(--neg)] text-[var(--neg)]' : 'bg-acc-soft text-main font-semibold'}">${escapeHtml(c)}${isMissing ? ' (falta)' : ''}</span>`;
            }).join('<span class="text-mut text-[10px]">+</span>')}
          </div>
          <a href="${escapeHtml(combo.url || 'https://commanderspellbook.com/')}" target="_blank" rel="noopener noreferrer" class="mono-num text-[10px] text-acc hover:underline shrink-0">Ver en Spellbook ↗</a>
        </div>
        ${(combo.produces && combo.produces.length) ? `<div class="mono-num text-[11px] text-acc font-semibold">Resultado: ${escapeHtml(combo.produces.join(' · '))}</div>` : ''}
        ${combo.prerequisites ? `<div class="text-[11px] text-mut"><strong>Requisitos:</strong> ${escapeHtml(combo.prerequisites)}</div>` : ''}
        ${combo.steps ? `<div class="text-[11px] text-main whitespace-pre-line leading-relaxed">${escapeHtml(combo.steps)}</div>` : ''}
      </div>
    `;

    let html = '';
    if (included.length) {
      html += `
        <div class="space-y-2">
          <div class="mono-num text-[11px] font-bold uppercase text-acc">Combos incluidos en el mazo (${included.length})</div>
          ${included.map(c => renderComboCard(c, false)).join('')}
        </div>
      `;
    }
    if (almost.length) {
      html += `
        <div class="space-y-2 pt-2 border-t border-ui">
          <div class="mono-num text-[11px] font-bold uppercase text-mut">Casi incluidos · falta 1 carta (${almost.length})</div>
          ${almost.map(c => renderComboCard(c, true)).join('')}
        </div>
      `;
    }
    body.innerHTML = html;
  } catch (err) {
    body.innerHTML = `<div class="py-8 text-center text-xs" style="color:var(--neg);">Error al consultar combos: ${escapeHtml(err.message || 'Error')}</div>`;
  }
}

function closeDeckCombosModal() {
  const modal = document.getElementById('deck-combos-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  closeOverlayFocus(modal);
}

// ============================================================================
// 14. SERVICE WORKER (CACHÉ PERSISTENTE DE IMÁGENES SCRYFALL)
// ============================================================================
if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
