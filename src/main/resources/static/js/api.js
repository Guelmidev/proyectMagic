// ============================================================================
// CANJE · MTG — Cliente REST API (js/api.js)
// Gestiona X-Auth-Token en localStorage y todos los endpoints del backend
// ============================================================================

const AUTH_TOKEN_KEY = 'canje_mtg_auth_token';

const Api = (() => {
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
    const headers = Object.assign({ Accept: 'application/json' }, options.headers || {});
    const token = getToken();
    if (token) {
      headers['X-Auth-Token'] = token;
    }

    let body = options.body;
    if (body !== undefined && body !== null && typeof body !== 'string') {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }

    const res = await fetch(path, {
      method: options.method || 'GET',
      headers,
      body
    });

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

    // --- Auth ---
    auth: {
      me: () => request('/api/auth/me'),
      login: async (emailOrHandle, password) => {
        const data = await request('/api/auth/login', {
          method: 'POST',
          body: { emailOrHandle, password }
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
      logout: async () => {
        try {
          await request('/api/auth/logout', { method: 'POST' });
        } finally {
          setToken('');
        }
      }
    },

    // --- Market & Live Scryfall ---
    cards: {
      list: ({ q, tag, sort, dir, limit, fallbackScryfall } = {}) =>
        request(`/api/cards${buildQuery({ q, tag, sort, dir, limit, fallbackScryfall })}`),
      random: (limit = 16) =>
        request(`/api/cards/random${buildQuery({ limit })}`),
      detail: (id) => request(`/api/cards/${encodeURIComponent(id)}`)
    },

    scryfall: {
      search: (q) => request(`/api/scryfall/search${buildQuery({ q })}`),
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
      update: (id, name, format) =>
        request(`/api/decks/${encodeURIComponent(id)}`, {
          method: 'PUT',
          body: { name, format }
        }),
      remove: (id) =>
        request(`/api/decks/${encodeURIComponent(id)}`, {
          method: 'DELETE'
        }),
      updateCard: (id, cardId, delta) =>
        request(`/api/decks/${encodeURIComponent(id)}/cards`, {
          method: 'POST',
          body: { cardId, delta }
        }),
      importList: (id, deckList) =>
        request(`/api/decks/${encodeURIComponent(id)}/import`, {
          method: 'POST',
          body: { deckList }
        })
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
          throw new Error(text.trim() || `Error HTTP ${res.status}`);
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
      optimize: () =>
        request('/api/cart/optimize', {
          method: 'POST'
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
      workbench: () => request('/api/trades/workbench'),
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
    }
  };
})();
