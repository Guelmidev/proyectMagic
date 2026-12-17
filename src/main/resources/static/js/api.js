// ============================================================================
// CANJE · MTG — Cliente REST API (js/api.js)
// Gestiona X-Auth-Token en localStorage y todos los endpoints del backend
// ============================================================================

const AUTH_TOKEN_KEY = 'canje_mtg_auth_token';

const Api = (() => {
  const responseCache = new Map();
  const MAX_CACHE_ENTRIES = 80;
  let cacheGeneration = 0;

  function clearCache() {
    cacheGeneration++;
    responseCache.clear();
  }

  function getCacheTtlMs(path) {
    if (!path || typeof path !== 'string') return 0;
    if (
      path.includes('/random') ||
      path.includes('/sync/status') ||
      path.includes('/auth/me') ||
      path.startsWith('/api/cart') ||
      path.startsWith('/api/orders')
    ) {
      return 0;
    }
    // GET /api/cards/:id (60s)
    if (/^\/api\/cards\/[^/?]+$/.test(path)) {
      return 60000;
    }
    // GET /api/cards?... con parámetro q (30s)
    if (path.startsWith('/api/cards?')) {
      const qIdx = path.indexOf('?');
      const sp = new URLSearchParams(path.slice(qIdx + 1));
      if ((sp.get('q') || '').trim()) {
        return 30000;
      }
    }
    return 0;
  }

  function getCachedResponse(key) {
    const entry = responseCache.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      responseCache.delete(key);
      return undefined;
    }
    return entry.data;
  }

  function setCachedResponse(key, data, ttlMs) {
    if (ttlMs <= 0) return;
    if (responseCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = responseCache.keys().next().value;
      if (oldestKey !== undefined) responseCache.delete(oldestKey);
    }
    responseCache.set(key, {
      data,
      expiresAt: Date.now() + ttlMs
    });
  }

  function getToken() {
    try {
      return localStorage.getItem(AUTH_TOKEN_KEY) || '';
    } catch (e) {
      return '';
    }
  }

  function setToken(token) {
    try {
      if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
      else localStorage.removeItem(AUTH_TOKEN_KEY);
    } catch (e) {}
  }

  async function request(path, options = {}) {
    const method = String(options.method || 'GET').toUpperCase();
    const isMutation = method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';

    if (isMutation) {
      clearCache();
    }

    const token = getToken();
    const cacheTtlMs = !isMutation && method === 'GET' ? getCacheTtlMs(path) : 0;
    const cacheKey = cacheTtlMs > 0 ? `${token || 'guest'}::${path}` : '';

    if (cacheKey) {
      const cached = getCachedResponse(cacheKey);
      if (cached !== undefined) {
        return cached;
      }
    }

    const gen = cacheGeneration;

    const headers = Object.assign({ Accept: 'application/json' }, options.headers || {});
    if (token) {
      headers['X-Auth-Token'] = token;
    }

    let body = options.body;
    if (body !== undefined && body !== null && typeof body !== 'string') {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }

    const fetchOpts = {
      method,
      headers,
      body
    };
    if (options.signal) {
      fetchOpts.signal = options.signal;
    }

    const res = await fetch(path, fetchOpts);

    if (res.status === 204) {
      return null;
    }

    const contentType = res.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const payload = isJson ? await res.json().catch(() => null) : await res.text().catch(() => '');

    if (!res.ok) {
      const msg =
        (payload && typeof payload === 'object' && (payload.message || payload.error || payload.detail)) ||
        (typeof payload === 'string' && payload.trim()) ||
        `Error HTTP ${res.status}`;
      const err = new Error(msg);
      err.status = res.status;
      err.payload = payload;
      throw err;
    }

    if (cacheKey && gen === cacheGeneration) {
      setCachedResponse(cacheKey, payload, cacheTtlMs);
    }

    return payload;
  }

  function buildQuery(params) {
    const sp = new URLSearchParams();
    Object.entries(params || {}).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        sp.set(k, String(v));
      }
    });
    const qs = sp.toString();
    return qs ? `?${qs}` : '';
  }

  return {
    getToken,
    setToken,
    clearCache,

    // --- Auth ---
    auth: {
      config: () => request('/api/auth/config'),
      me: () => request('/api/auth/me'),
      login: async (emailOrHandle, password) => {
        const data = await request('/api/auth/login', {
          method: 'POST',
          body: { emailOrHandle, password }
        });
        if (data && data.token) setToken(data.token);
        return data;
      },
      googleLogin: async (credential) => {
        const data = await request('/api/auth/google', {
          method: 'POST',
          body: { credential }
        });
        if (data && data.token) setToken(data.token);
        return data;
      },
      register: async (handle, email, password) => {
        const data = await request('/api/auth/register', {
          method: 'POST',
          body: { handle, email, password }
        });
        if (data && data.token) setToken(data.token);
        return data;
      },
      changePassword: async (currentPassword, newPassword) => {
        const data = await request('/api/auth/change-password', {
          method: 'POST',
          body: { currentPassword, newPassword }
        });
        if (data && data.token) setToken(data.token);
        return data;
      },
      logout: async () => {
        try {
          await request('/api/auth/logout', { method: 'POST' });
        } finally {
          setToken('');
        }
      },
      forgotPassword: (email) =>
        request('/api/auth/forgot-password', {
          method: 'POST',
          body: { email }
        }),
      resetPassword: async (token, newPassword) => {
        const data = await request('/api/auth/reset-password', {
          method: 'POST',
          body: { token, newPassword }
        });
        if (data && data.token) setToken(data.token);
        return data;
      }
    },

    // --- Market & Live Scryfall ---
    cards: {
      list: ({ q, tag, sort, dir, limit, fallbackScryfall } = {}, opts = {}) =>
        request(`/api/cards${buildQuery({ q, tag, sort, dir, limit, fallbackScryfall })}`, opts),
      random: (limit = 16) =>
        request(`/api/cards/random${buildQuery({ limit })}`),
      feed: (mode = 'for_you', limit = 24, shuffle = false, offset = 0, opts = {}) =>
        request(`/api/cards/feed${buildQuery({ mode, limit, offset, shuffle })}`, opts),
      detail: (id) => request(`/api/cards/${encodeURIComponent(id)}`)
    },

    scryfall: {
      search: (q, opts = {}) => request(`/api/scryfall/search${buildQuery({ q })}`, opts),
      prints: (name, opts = {}) => request(`/api/scryfall/prints${buildQuery({ name })}`, opts),
      importCard: (cardDto) =>
        request('/api/scryfall/import', {
          method: 'POST',
          body: cardDto
        }),
      syncStatus: () => request('/api/scryfall/sync/status'),
      triggerSync: (force = false) =>
        request(`/api/scryfall/sync${buildQuery({ force })}`, {
          method: 'POST'
        })
    },

    // --- Decks ---
    decks: {
      list: () => request('/api/decks'),
      create: (name, format) =>
        request('/api/decks', {
          method: 'POST',
          body: { name, format }
        }),
      update: (id, name, format, coverImageUrl) => {
        const body = { name, format };
        if (coverImageUrl !== undefined) body.coverImageUrl = coverImageUrl;
        return request(`/api/decks/${encodeURIComponent(id)}`, {
          method: 'PUT',
          body
        });
      },
      remove: (id) =>
        request(`/api/decks/${encodeURIComponent(id)}`, {
          method: 'DELETE'
        }),
      updateCard: (id, cardId, delta) =>
        request(`/api/decks/${encodeURIComponent(id)}/cards`, {
          method: 'POST',
          body: { cardId, delta }
        }),
      updateCategory: (id, deckCardId, category) =>
        request(`/api/decks/${encodeURIComponent(id)}/cards/${encodeURIComponent(deckCardId)}/category`, {
          method: 'PATCH',
          body: { category }
        }),
      swapPrint: (id, deckCardId, cardDto) =>
        request(`/api/decks/${encodeURIComponent(id)}/cards/${encodeURIComponent(deckCardId)}/print`, {
          method: 'POST',
          body: cardDto
        }),
      importList: (id, deckList) =>
        request(`/api/decks/${encodeURIComponent(id)}/import`, {
          method: 'POST',
          body: { deckList }
        }),
      tokens: (id) => request(`/api/decks/${encodeURIComponent(id)}/tokens`),
      addMissingToInventory: (id) =>
        request(`/api/decks/${encodeURIComponent(id)}/add-missing-to-inventory`, {
          method: 'POST'
        }),
      importUrl: (url) =>
        request('/api/decks/import-url', {
          method: 'POST',
          body: { url }
        }),
      clone: (id) =>
        request(`/api/decks/${encodeURIComponent(id)}/clone`, {
          method: 'POST'
        }),
      optimizePrintings: (id) =>
        request(`/api/decks/${encodeURIComponent(id)}/optimize-printings`, {
          method: 'POST'
        }),
      combos: (id) => request(`/api/decks/${encodeURIComponent(id)}/combos`)
    },

    // --- Inventory & Wishlist ---
    inventory: {
      get: () => request('/api/inventory'),
      add: (cardId, quantity, conditionGrade, unitPrice = null) => {
        const parsedPrice =
          unitPrice !== null && unitPrice !== undefined && String(unitPrice).trim() !== '' && !Number.isNaN(Number(unitPrice))
            ? Number(unitPrice)
            : null;
        return request('/api/inventory', {
          method: 'POST',
          body: { cardId, quantity, conditionGrade, unitPrice: parsedPrice }
        });
      },
      updateQty: (itemId, quantity) =>
        request(`/api/inventory/${encodeURIComponent(itemId)}`, {
          method: 'PATCH',
          body: { quantity }
        }),
      remove: (itemId) =>
        request(`/api/inventory/${encodeURIComponent(itemId)}`, {
          method: 'DELETE'
        }),
      swapPrint: (itemId, chosenPrint) =>
        request(`/api/inventory/${encodeURIComponent(itemId)}/print`, {
          method: 'POST',
          body: chosenPrint
        }),
      exportCsv: async () => {
        const headers = { Accept: 'text/csv, text/plain, */*' };
        const token = getToken();
        if (token) {
          headers['X-Auth-Token'] = token;
        }
        const res = await fetch('/api/inventory/export.csv', {
          method: 'GET',
          headers
        });
        const text = await res.text().catch(() => '');
        if (!res.ok) {
          let msg = text.trim() || `Error HTTP ${res.status}`;
          let payload = null;
          try {
            payload = JSON.parse(text);
            if (payload && typeof payload === 'object' && (payload.message || payload.error || payload.detail)) {
              msg = payload.message || payload.error || payload.detail;
            }
          } catch (e) {}
          const err = new Error(msg);
          err.status = res.status;
          err.payload = payload;
          throw err;
        }
        return text;
      },
      importCsv: (csv) =>
        request('/api/inventory/import-csv', {
          method: 'POST',
          body: { csv }
        })
    },

    wishlist: {
      cards: () => request('/api/wishlist/cards'),
      toggle: (cardId) =>
        request(`/api/wishlist/${encodeURIComponent(cardId)}/toggle`, {
          method: 'POST'
        })
    },

    // --- Cart & Orders ---
    cart: {
      get: () => request('/api/cart'),
      clear: () => request('/api/cart', { method: 'DELETE' }),
      addItem: ({ cardId, seller, conditionGrade, unitPrice, quantity = 1 }) =>
        request('/api/cart/items', {
          method: 'POST',
          body: { cardId, seller, conditionGrade, unitPrice, quantity }
        }),
      updateItem: (itemId, delta) =>
        request(`/api/cart/items/${encodeURIComponent(itemId)}`, {
          method: 'PATCH',
          body: { delta }
        }),
      addMissingFromDeck: (deckId) =>
        request(`/api/cart/missing-from-deck/${encodeURIComponent(deckId)}`, {
          method: 'POST'
        }),
      checkout: () =>
        request('/api/cart/checkout', {
          method: 'POST'
        })
    },

    orders: {
      list: () => request('/api/orders')
    },

    // --- Trades ---
    trades: {
      workbench: (partner = '') => request(`/api/trades/workbench${buildQuery({ partner })}`),
      create: ({ partnerHandle, myCardIds, theirCardIds }) =>
        request('/api/trades', {
          method: 'POST',
          body: { partnerHandle, myCardIds, theirCardIds }
        }),
      updateStatus: (id, status) =>
        request(`/api/trades/${encodeURIComponent(id)}/status`, {
          method: 'PATCH',
          body: { status }
        })
    },

    // --- Social: Amigos, Ranking, Chat y Colecciones ---
    social: {
      overview: () => request('/api/social/overview'),
      searchUsers: (q = '') => request(`/api/social/users${buildQuery({ q })}`),
      sendRequest: (handleOrEmail) =>
        request('/api/social/requests', {
          method: 'POST',
          body: { handleOrEmail }
        }),
      acceptRequest: (friendshipId) =>
        request(`/api/social/requests/${encodeURIComponent(friendshipId)}/accept`, {
          method: 'POST'
        }),
      removeFriendship: (friendshipId) =>
        request(`/api/social/friendships/${encodeURIComponent(friendshipId)}`, {
          method: 'DELETE'
        }),
      getMessages: (friendId) => request(`/api/social/messages/${encodeURIComponent(friendId)}`),
      sendMessage: (friendId, content) =>
        request(`/api/social/messages/${encodeURIComponent(friendId)}`, {
          method: 'POST',
          body: { content }
        }),
      getUnreadMessages: () => request('/api/social/unread-messages'),
      markMessageRead: (messageId) =>
        request(`/api/social/messages/${encodeURIComponent(messageId)}/read`, {
          method: 'POST'
        }),
      markAllMessagesRead: () =>
        request('/api/social/messages/read-all', {
          method: 'POST'
        }),
      getFriendCollection: (friendId) =>
        request(`/api/social/friends/${encodeURIComponent(friendId)}/collection`),
      getFriendDecks: (friendId) =>
        request(`/api/social/friends/${encodeURIComponent(friendId)}/decks`)
    },

    // --- Noticias ---
    news: {
      list: () => request('/api/news'),
      create: ({ title, category, summary, content, pinned }) =>
        request('/api/news', {
          method: 'POST',
          body: { title, category, summary, content, pinned: Boolean(pinned) }
        }),
      update: (id, { title, category, summary, content, pinned }) =>
        request(`/api/news/${encodeURIComponent(id)}`, {
          method: 'PUT',
          body: { title, category, summary, content, pinned: Boolean(pinned) }
        }),
      togglePin: (id) =>
        request(`/api/news/${encodeURIComponent(id)}/pin`, {
          method: 'PATCH'
        }),
      remove: (id) =>
        request(`/api/news/${encodeURIComponent(id)}`, {
          method: 'DELETE'
        })
    },

    // --- Administración (solo Admin) ---
    admin: {
      overview: () => request('/api/admin/overview'),
      updateRole: (userId, role) =>
        request(`/api/admin/users/${encodeURIComponent(userId)}/role`, {
          method: 'PATCH',
          body: { role }
        }),
      updateStatus: (userId, active) =>
        request(`/api/admin/users/${encodeURIComponent(userId)}/status`, {
          method: 'PATCH',
          body: { active: Boolean(active) }
        }),
      resetPassword: (userId, newPassword) =>
        request(`/api/admin/users/${encodeURIComponent(userId)}/password`, {
          method: 'PATCH',
          body: { newPassword }
        })
    }
  };
})();
