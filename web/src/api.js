export const UNAUTHORIZED_EVENT = 'docket:unauthorized';

async function request(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && data.auth_required) {
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  }
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  health: () => request('/api/health'),
  authStatus: () => request('/api/auth/status'),
  login: (token) => request('/api/auth/login', { method: 'POST', body: JSON.stringify({ token }) }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),

  listProjects: (includeArchived = false) =>
    request(`/api/projects?include_archived=${includeArchived}`),
  getProject: (idOrKey) => request(`/api/projects/${encodeURIComponent(idOrKey)}`),
  createProject: (body) => request('/api/projects', { method: 'POST', body: JSON.stringify(body) }),
  updateProject: (id, body) =>
    request(`/api/projects/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(body) }),
  setProjectIcon: async (id, file) => {
    if (file.size > 1024 * 1024) throw new Error('Icon must be 1 MB or smaller');
    const dataUrl = await fileToDataUrl(file);
    return request(`/api/projects/${encodeURIComponent(id)}/icon`, {
      method: 'PUT',
      body: JSON.stringify({ filename: file.name, mime_type: file.type, data_base64: dataUrl }),
    });
  },
  clearProjectIcon: (id) =>
    request(`/api/projects/${encodeURIComponent(id)}/icon`, { method: 'DELETE' }),
  detectProjectIcon: (id) =>
    request(`/api/projects/${encodeURIComponent(id)}/icon/detect`, { method: 'POST' }),
  deleteProject: (id) => request(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  createSprint: (projectId, body) =>
    request(`/api/projects/${encodeURIComponent(projectId)}/sprints`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateSprint: (id, body) =>
    request(`/api/sprints/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteSprint: (id) => request(`/api/sprints/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  createItem: (projectId, body) =>
    request(`/api/projects/${encodeURIComponent(projectId)}/items`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getItem: (idOrKey) => request(`/api/items/${encodeURIComponent(idOrKey)}`),
  updateItem: (id, body) =>
    request(`/api/items/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteItem: (id) => request(`/api/items/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  reorderItems: (projectId, updates) =>
    request(`/api/projects/${encodeURIComponent(projectId)}/reorder`, {
      method: 'POST',
      body: JSON.stringify({ updates }),
    }),

  addComment: (itemId, body) =>
    request(`/api/items/${encodeURIComponent(itemId)}/comments`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  deleteComment: (commentId) =>
    request(`/api/comments/${encodeURIComponent(commentId)}`, { method: 'DELETE' }),

  uploadAttachment: async (itemId, file) => {
    const payload = await prepareImageForUpload(file);
    return request(`/api/items/${encodeURIComponent(itemId)}/attachments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  deleteAttachment: (attachmentId) =>
    request(`/api/attachments/${encodeURIComponent(attachmentId)}`, { method: 'DELETE' }),

  getBriefMarkdown: async (projectKey) => {
    const res = await fetch(`/api/projects/${encodeURIComponent(projectKey)}/brief.md`);
    if (!res.ok) throw new Error(`Failed to load brief (${res.status})`);
    return res.text();
  },
};

const SUPPORTED_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif']);

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

async function prepareImageForUpload(file) {
  if (!file) throw new Error('No file selected');
  const rawMime = (file.type || '').toLowerCase();
  const filename = file.name || `screenshot-${Date.now()}.png`;

  // Keep animated GIFs or already-compact supported images untouched
  if (rawMime === 'image/gif' || (SUPPORTED_MIMES.has(rawMime) && file.size <= 3 * 1024 * 1024)) {
    const dataUrl = await fileToDataUrl(file);
    return { filename, mime_type: rawMime, data_base64: dataUrl };
  }

  // Decode via Image + canvas to normalize huge camera photos / HEIC into crisp <= 2200px JPEG/PNG
  const objUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Browser could not decode this image format'));
      el.src = objUrl;
    });

    const maxDim = 2200;
    let { naturalWidth: w, naturalHeight: h } = img;
    if (w > maxDim || h > maxDim) {
      const scale = maxDim / Math.max(w, h);
      w = Math.round(w * scale);
      h = Math.round(h * scale);
    }

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);

    const outMime = rawMime === 'image/png' && file.size <= 6 * 1024 * 1024 ? 'image/png' : 'image/jpeg';
    const dataUrl = canvas.toDataURL(outMime, 0.88);
    const base = filename.replace(/\.[^.]+$/, '');
    const outName = `${base}${outMime === 'image/png' ? '.png' : '.jpg'}`;
    return { filename: outName, mime_type: outMime, data_base64: dataUrl };
  } catch {
    // Fallback if canvas decode fails but MIME is directly supported
    if (SUPPORTED_MIMES.has(rawMime)) {
      const dataUrl = await fileToDataUrl(file);
      return { filename, mime_type: rawMime, data_base64: dataUrl };
    }
    throw new Error('Unsupported image format. Please use PNG, JPEG, WebP, or GIF.');
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

export function subscribeEvents(onChange, onStatus) {
  let es;
  let retryTimer;
  let closed = false;

  function connect() {
    if (closed) return;
    es = new EventSource('/api/events');
    es.addEventListener('connected', () => onStatus?.(true));
    es.addEventListener('change', (ev) => {
      try {
        onChange?.(JSON.parse(ev.data));
      } catch {
        onChange?.({});
      }
    });
    es.onerror = () => {
      onStatus?.(false);
      es.close();
      if (!closed) {
        retryTimer = setTimeout(connect, 3000);
      }
    };
  }

  connect();
  return () => {
    closed = true;
    clearTimeout(retryTimer);
    es?.close();
  };
}

export async function copyToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
}
