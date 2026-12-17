/* Deal Hunter - Gallery-white editorial deal workspace */

const STORAGE_SAVED = "dh_saved_v1";
const STORAGE_HIDDEN = "dh_hidden_v1";
const STORAGE_VISITED = "dh_visited_v1";
const STORAGE_FILTERS = "dh_filters_v1";
const STORAGE_VOTES = "dh_votes_v1";
const STORAGE_REPORTS = "dh_reports_v1";
const STORAGE_PENDING_OPS = "dh_pending_ops_v1";
const STORAGE_SHARED_BUCKET = "dh_shared_bucket";
const STORAGE_SHARED_UPDATED_AT = "dh_shared_updated_at_v1";
const DEFAULT_SHARED_BUCKET = "dh_fb_1a90479c7650f5a4b10c65d2";

const VOTE_REASONS_DOWN = ["Not my style", "Bad price", "Wrong size", "Not a real deal", "Mute brand"];
const VOTE_REASONS_UP = ["Great price", "Love brand", "More like this"];
const REPORT_ISSUES = [
  "OOS in my size",
  "Wrong price",
  "Broken link",
  "Wrong fit / gender",
  "Bad image",
  "Scraper broken",
];
const REPORT_ISSUE_SLUGS = {
  oos: "OOS in my size",
  price: "Wrong price",
  link: "Broken link",
  fit: "Wrong fit / gender",
  image: "Bad image",
  scraper: "Scraper broken",
};

function extractBucketFromHash(hashStr) {
  const m = String(hashStr || "").match(/(?:^|[#&])bucket=([a-zA-Z0-9_-]{8,128})/);
  return m ? m[1] : null;
}

function resolveSharedStateUrl() {
  let bucket = DEFAULT_SHARED_BUCKET;
  try {
    const hash = typeof window !== "undefined" ? String(window.location.hash || "") : "";
    const fromHash = extractBucketFromHash(hash);
    if (fromHash) {
      localStorage.setItem(STORAGE_SHARED_BUCKET, fromHash);
      bucket = fromHash;
    } else {
      const stored = localStorage.getItem(STORAGE_SHARED_BUCKET);
      if (stored && /^[a-zA-Z0-9_-]{8,128}$/.test(stored)) {
        bucket = stored;
      }
    }
  } catch {}
  return `https://textdb.dev/api/data/${bucket}`;
}

const SHARED_STATE_URL = resolveSharedStateUrl();

const DEFAULT_FILTERS = {
  tab: "picks",
  search: "",
  dropsOnly: false,
  unseenOnly: false,
  savedOnly: false,
  category: "all",
  store: "all",
  minDiscount: 0,
  maxPrice: 0,
  sort: "match",
  rating: "all",
  verifiedMsrpOnly: false,
  hasCommunityOnly: false,
  giftableOnly: false,
  hideDownvoted: false,
  hideReported: false,
  showHidden: false,
  layout: "grid",
};

const state = {
  dealsData: null,
  healthData: null,
  deals: [],
  dealById: new Map(),
  filtered: [],
  saved: new Set(loadJson(STORAGE_SAVED, [])),
  hidden: new Set(loadJson(STORAGE_HIDDEN, [])),
  visited: new Set(loadJson(STORAGE_VISITED, [])),
  votes: loadSavedVotes(),
  reports: loadSavedReports(),
  expandedReasonIds: new Set(),
  expandedReportIds: new Set(),
  syncState: "idle",
  filters: loadSavedFilters(),
  drawerId: null,
  healthSortKey: "status",
  healthSortAsc: true,
  healthStatusFilter: "all",
};

let searchTimer = null;
let lastDrawerFocus = null;
let sharedWriteQueue = Promise.resolve();
let sharedPendingOpsCount = 0;
let pullInFlight = false;
let localUpdatedAt = loadUpdatedAt();
let pendingSyncOps = loadPendingOps();
const inFlightSyncOps = new Set();

function safeLocalStorageSet(key, val) {
  try {
    localStorage.setItem(key, val);
    return true;
  } catch {
    return false;
  }
}

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (Array.isArray(fallback)) {
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string" && x) : fallback;
    }
    return parsed && typeof parsed === "object" ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function loadPendingOps() {
  try {
    const raw = localStorage.getItem(STORAGE_PENDING_OPS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => x && typeof x === "object" && x.id) : [];
  } catch {
    return [];
  }
}

function persistPendingSyncOps() {
  safeLocalStorageSet(STORAGE_PENDING_OPS, JSON.stringify(pendingSyncOps));
}

function loadUpdatedAt() {
  try {
    const raw = localStorage.getItem(STORAGE_SHARED_UPDATED_AT);
    if (!raw) return 0;
    const num = Number(JSON.parse(raw));
    return Number.isFinite(num) && num > 0 ? num : 0;
  } catch {
    return 0;
  }
}

function persistLocalUpdatedAt(ts) {
  const num = Number(ts);
  if (!Number.isFinite(num) || num <= 0) return;
  localUpdatedAt = Math.max(localUpdatedAt, num);
  safeLocalStorageSet(STORAGE_SHARED_UPDATED_AT, JSON.stringify(localUpdatedAt));
}

function sanitizeVoteText(raw, maxLen = 140) {
  if (raw == null) return "";
  let s = String(raw)
    .replace(/<[^>]+>/g, " ")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "")
    .replace(/(?:\/usr\/local|\/Users|\/home|\/var\/folders|\/tmp|\/private\/tmp|C:\\Users)[^\s,;)"']*/gi, "")
    .replace(/\b(?:AIza[0-9A-Za-z_-]{20,}|gh[pousr]_[0-9A-Za-z]{20,}|sk-[0-9A-Za-z_-]{20,})\b/g, "")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "")
    .replace(/\s*\u2014\s*/g, " - ")
    .replace(/\s+\u2013\s+/g, " - ")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (maxLen && s.length > maxLen) {
    s = s.slice(0, maxLen).trim();
  }
  return s;
}

function normalizeVoteEntry(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const vote = raw.vote === "up" || raw.vote === "down" ? raw.vote : null;
  if (!vote) return null;
  const url = safeHref(raw.url);
  return {
    vote,
    reason: sanitizeVoteText(raw.reason, 48),
    note: sanitizeVoteText(raw.note, 200),
    title: sanitizeVoteText(raw.title, 140),
    store: sanitizeVoteText(raw.store, 40),
    brand: sanitizeVoteText(raw.brand, 40),
    category: sanitizeVoteText(raw.category, 40),
    price: raw.price != null && raw.price !== "" && Number.isFinite(Number(raw.price)) ? Number(raw.price) : null,
    list_price: raw.list_price != null && raw.list_price !== "" && Number.isFinite(Number(raw.list_price)) ? Number(raw.list_price) : null,
    discount_pct: raw.discount_pct != null && raw.discount_pct !== "" && Number.isFinite(Number(raw.discount_pct)) ? Number(raw.discount_pct) : null,
    url: url === "#" ? "" : url,
    at: typeof raw.at === "string" && raw.at.trim() ? raw.at.trim() : "",
  };
}

function normalizeVotesMap(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [id, rec] of Object.entries(raw)) {
    const cleanId = typeof id === "string" ? id.trim() : "";
    if (!cleanId) continue;
    const norm = normalizeVoteEntry(rec);
    if (norm) out[cleanId] = norm;
  }
  return out;
}

function loadSavedVotes() {
  return normalizeVotesMap(loadJson(STORAGE_VOTES, {}));
}

function persistVotes() {
  safeLocalStorageSet(STORAGE_VOTES, JSON.stringify(state.votes));
}

function normalizeSizesList(arr) {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const out = [];
  for (const item of arr) {
    const clean = sanitizeVoteText(item, 24);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= 20) break;
  }
  return out;
}

function normalizeReportEntry(raw, fallbackId = "") {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const note = sanitizeVoteText(raw.note, 400);
  const issue = sanitizeVoteText(raw.issue, 64) || (note ? "Other" : "");
  if (!issue) return null;
  const idRaw = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : String(fallbackId || "").trim();
  const url = safeHref(raw.url);
  return {
    id: idRaw.slice(0, 80),
    url: url === "#" ? "" : url,
    title: sanitizeVoteText(raw.title, 140),
    source: sanitizeVoteText(raw.source, 64),
    store: sanitizeVoteText(raw.store, 40),
    kind: typeof raw.kind === "string" ? raw.kind.trim().slice(0, 24) : "",
    price: raw.price != null && raw.price !== "" && Number.isFinite(Number(raw.price)) ? Number(raw.price) : null,
    list_price: raw.list_price != null && raw.list_price !== "" && Number.isFinite(Number(raw.list_price)) ? Number(raw.list_price) : null,
    available_sizes: normalizeSizesList(raw.available_sizes),
    issue,
    note,
    at: typeof raw.at === "string" && raw.at.trim() ? raw.at.trim() : "",
  };
}

function normalizeReportsMap(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [id, rec] of Object.entries(raw)) {
    const cleanId = typeof id === "string" ? id.trim() : "";
    if (!cleanId) continue;
    const norm = normalizeReportEntry(rec, cleanId);
    if (norm) out[cleanId] = norm;
  }
  return out;
}

function loadSavedReports() {
  return normalizeReportsMap(loadJson(STORAGE_REPORTS, {}));
}

function persistReports() {
  safeLocalStorageSet(STORAGE_REPORTS, JSON.stringify(state.reports));
}

function loadSavedFilters() {
  const saved = loadJson(STORAGE_FILTERS, {});
  return {
    ...DEFAULT_FILTERS,
    ...saved,
    // Always start search clear unless explicitly typed
    search: "",
  };
}

function persistSet(key, setObj) {
  safeLocalStorageSet(key, JSON.stringify(Array.from(setObj)));
}

function persistFilters() {
  const toSave = { ...state.filters, search: "" };
  safeLocalStorageSet(STORAGE_FILTERS, JSON.stringify(toSave));
}

function esc(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeHref(url) {
  const s = String(url ?? "").replace(/[\u0000-\u001F\u007F]+/g, "").trim();
  return /^https?:\/\/[^/\s]/i.test(s) ? s : "#";
}

function fmtUsd(val) {
  if (val == null || val === "") return "";
  const n = Number(val);
  if (!Number.isFinite(n)) return "";
  const abs = Math.abs(n).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return n < 0 ? `-$${abs}` : `$${abs}`;
}

function fmtDuration(sec) {
  if (sec == null || !Number.isFinite(Number(sec))) return "-";
  const s = Math.round(Number(sec));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r > 0 ? `${m}m ${r}s` : `${m}m`;
}

function fmtMs(ms) {
  if (ms == null || !Number.isFinite(Number(ms)) || Number(ms) <= 0) return "-";
  return fmtDuration(Number(ms) / 1000);
}

function timeAgo(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const sec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (sec < 60) return "just now";
  const mins = Math.floor(sec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function showToast(msg) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add("hidden"), 2200);
}

function heartSvg(filled) {
  return filled
    ? '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 17.2 8.7 16C4.2 11.9 1.5 9.4 1.5 6.3 1.5 3.8 3.5 2 5.9 2c1.4 0 2.8.7 3.7 1.8.9-1.1 2.3-1.8 3.7-1.8 2.4 0 4.4 1.8 4.4 4.3 0 3.1-2.7 5.6-7.2 9.7L10 17.2Z"/></svg>'
    : '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M10 16.5 8.8 15.4C4.6 11.6 2 9.2 2 6.3 2 4.1 3.8 2.5 5.9 2.5c1.3 0 2.6.6 3.5 1.7h1.2c.9-1.1 2.2-1.7 3.5-1.7 2.1 0 3.9 1.6 3.9 3.8 0 2.9-2.6 5.3-6.8 9.1L10 16.5Z"/></svg>';
}

function closeSvg() {
  return '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M5.5 5.5 14.5 14.5M14.5 5.5 5.5 14.5"/></svg>';
}

function thumbUpSvg(filled) {
  return filled
    ? '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M2 10.5A1.5 1.5 0 0 1 3.5 9h2v8h-2A1.5 1.5 0 0 1 2 15.5v-5ZM7 9l2.9-5.8A1.2 1.2 0 0 1 11 2.5c1.1 0 1.9 1 1.7 2.1L12.1 8h4.2a1.7 1.7 0 0 1 1.7 2l-1 5.3a2 2 0 0 1-2 1.7H7V9Z"/></svg>'
    : '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 9.5V17H3.8A1.3 1.3 0 0 1 2.5 15.7v-4.9a1.3 1.3 0 0 1 1.3-1.3h2.7Zm0 0 2.8-5.7a1.1 1.1 0 0 1 1-.6c1 0 1.7.9 1.5 1.9L11.2 8.5h4.7a1.5 1.5 0 0 1 1.5 1.8l-.9 4.9a1.8 1.8 0 0 1-1.8 1.8H6.5"/></svg>';
}

function thumbDownSvg(filled) {
  return filled
    ? '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M2 4.5A1.5 1.5 0 0 1 3.5 3h2v8h-2A1.5 1.5 0 0 1 2 9.5v-5ZM7 11l2.9 5.8a1.2 1.2 0 0 0 1.1.7c1.1 0 1.9-1 1.7-2.1L12.1 12h4.2a1.7 1.7 0 0 0 1.7-2l-1-5.3A2 2 0 0 0 15 3H7v8Z"/></svg>'
    : '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 10.5V3H3.8a1.3 1.3 0 0 0-1.3 1.3v4.9a1.3 1.3 0 0 0 1.3 1.3h2.7Zm0 0 2.8 5.7a1.1 1.1 0 0 0 1 .6c1 0 1.7-.9 1.5-1.9l-.6-3.4h4.7a1.5 1.5 0 0 0 1.5-1.8l-.9-4.9A1.8 1.8 0 0 0 14.7 3H6.5"/></svg>';
}

function flagSvg() {
  return '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 17.5V3.5m0 0h9a.8.8 0 0 1 .65 1.27l-1.55 2.13a.8.8 0 0 0 0 .94l1.55 2.13a.8.8 0 0 1-.65 1.27h-9"/></svg>';
}

// ---------------------------------------------------------------------------
// Cross-device cloud sync (textdb.dev: GET-before-POST merge + offline queue)
// ---------------------------------------------------------------------------

function setsEqual(a, b) {
  if (a.size !== b.size) return false;
  for (const v of a) {
    if (!b.has(v)) return false;
  }
  return true;
}

function votesEqual(a, b) {
  const aKeys = Object.keys(a || {});
  const bKeys = Object.keys(b || {});
  if (aKeys.length !== bKeys.length) return false;
  for (const k of aKeys) {
    const va = a[k];
    const vb = b[k];
    if (!va || !vb) return false;
    if (va.vote !== vb.vote || va.reason !== vb.reason || va.note !== vb.note || va.at !== vb.at) {
      return false;
    }
  }
  return true;
}

function cloneVotes(votesObj) {
  const out = {};
  for (const [k, v] of Object.entries(votesObj || {})) {
    if (v && typeof v === "object") out[k] = { ...v };
  }
  return out;
}

function reportsEqual(a, b) {
  const aKeys = Object.keys(a || {});
  const bKeys = Object.keys(b || {});
  if (aKeys.length !== bKeys.length) return false;
  for (const k of aKeys) {
    const ra = a[k];
    const rb = b[k];
    if (!ra || !rb) return false;
    if (ra.issue !== rb.issue || ra.note !== rb.note || ra.at !== rb.at) {
      return false;
    }
  }
  return true;
}

function cloneReports(reportsObj) {
  const out = {};
  for (const [k, v] of Object.entries(reportsObj || {})) {
    if (v && typeof v === "object") {
      out[k] = {
        ...v,
        available_sizes: Array.isArray(v.available_sizes) ? v.available_sizes.slice() : [],
      };
    }
  }
  return out;
}

function applyPendingOps(savedSet, hiddenSet, votesMap, reportsMap, ops) {
  for (const op of ops) {
    if (!op || !op.id) continue;
    if (op.field === "saved") {
      if (op.add) {
        savedSet.add(op.id);
        hiddenSet.delete(op.id);
      } else {
        savedSet.delete(op.id);
      }
    } else if (op.field === "hidden") {
      if (op.add) {
        hiddenSet.add(op.id);
        savedSet.delete(op.id);
      } else {
        hiddenSet.delete(op.id);
      }
    } else if (op.field === "vote") {
      if (op.entry) {
        const norm = normalizeVoteEntry(op.entry);
        if (norm) votesMap[op.id] = norm;
      } else {
        delete votesMap[op.id];
      }
    } else if (op.field === "report") {
      if (op.entry) {
        const norm = normalizeReportEntry(op.entry, op.id);
        if (norm) reportsMap[op.id] = norm;
      } else {
        delete reportsMap[op.id];
      }
    }
  }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const opts = controller ? { ...options, signal: controller.signal } : options;
    return await fetch(url, opts);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function fetchRemoteSharedState(maxRetries = 1) {
  let lastErr = null;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const res = await fetchWithTimeout(`${SHARED_STATE_URL}?t=${Date.now()}`, { cache: "no-store" }, 8000);
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status}`);
        err.status = res.status;
        throw err;
      }
      const txt = (await res.text()).trim();
      if (!txt) return { _empty: true, _unparseable: false, saved: [], hidden: [], votes: {}, reports: {}, updated_at: 0 };
      let data;
      try {
        data = JSON.parse(txt);
      } catch {
        return { _empty: true, _unparseable: true, saved: [], hidden: [], votes: {}, reports: {}, updated_at: 0 };
      }
      if (!data || typeof data !== "object" || Array.isArray(data)) {
        return { _empty: true, _unparseable: true, saved: [], hidden: [], votes: {}, reports: {}, updated_at: 0 };
      }
      if (Object.keys(data).length === 0) {
        return { _empty: true, _unparseable: false, saved: [], hidden: [], votes: {}, reports: {}, updated_at: 0 };
      }
      return {
        _empty: false,
        _unparseable: false,
        saved: Array.isArray(data.saved) ? data.saved.filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim()) : [],
        hidden: Array.isArray(data.hidden) ? data.hidden.filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim()) : [],
        votes: normalizeVotesMap(data.votes),
        reports: normalizeReportsMap(data.reports),
        updated_at: Number(data.updated_at) || 0,
      };
    } catch (err) {
      lastErr = err;
      const isNonRetryable4xx =
        err && typeof err.status === "number" && err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429;
      if (attempt < maxRetries && !isNonRetryable4xx) {
        await new Promise((r) => setTimeout(r, 250));
        continue;
      }
      throw err;
    }
  }
  throw lastErr || new Error("Failed to fetch shared state");
}

async function pushSharedSnapshot(savedSet, hiddenSet, votesMap, reportsMap, maxRetries = 2) {
  const ts = Date.now();
  const payload = JSON.stringify({
    saved: Array.from(savedSet),
    hidden: Array.from(hiddenSet),
    votes: votesMap,
    reports: reportsMap || {},
    updated_at: ts,
  });
  let lastErr = null;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const res = await fetchWithTimeout(
        SHARED_STATE_URL,
        {
          method: "POST",
          headers: { "Content-Type": "text/plain" },
          body: payload,
        },
        8000
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      persistLocalUpdatedAt(ts);
      return;
    } catch (err) {
      lastErr = err;
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 200 * (attempt + 1)));
      }
    }
  }
  throw lastErr || new Error("Failed to sync shared state");
}

function setSyncState(nextState) {
  state.syncState = nextState;
  updateFeedbackStatusUi();
}

function pullSharedState(isInitial = false) {
  if (sharedPendingOpsCount > 0 || pullInFlight) return Promise.resolve();
  pullInFlight = true;
  if (pendingSyncOps.length > 0) setSyncState("syncing");
  sharedWriteQueue = sharedWriteQueue
    .then(async () => {
      if (sharedPendingOpsCount > 0) return;
      try {
        const remote = await fetchRemoteSharedState();
        if (sharedPendingOpsCount > 0) return;
        if (!remote || remote._unparseable) {
          setSyncState("offline");
          return;
        }
        const hasLocalData =
          state.saved.size > 0 ||
          state.hidden.size > 0 ||
          Object.keys(state.votes).length > 0 ||
          Object.keys(state.reports).length > 0;
        if (remote._empty && localUpdatedAt > 0) {
          // Transient empty 200 OK after prior sync: fail closed and keep local intact
          setSyncState("offline");
          return;
        }
        if (remote._empty && pendingSyncOps.length === 0 && !hasLocalData) {
          setSyncState("synced");
          return;
        }

        const remoteSaved = remote._empty ? new Set(state.saved) : new Set(remote.saved);
        const remoteHidden = remote._empty ? new Set(state.hidden) : new Set(remote.hidden);
        const remoteVotes = remote._empty ? cloneVotes(state.votes) : cloneVotes(remote.votes);
        const remoteReports = remote._empty ? cloneReports(state.reports) : cloneReports(remote.reports);
        const remoteUpdatedAt = Number(remote.updated_at) || 0;

        if (pendingSyncOps.length > 0) {
          const opsSnapshot = pendingSyncOps.slice();
          opsSnapshot.forEach((o) => inFlightSyncOps.add(o));
          try {
            applyPendingOps(remoteSaved, remoteHidden, remoteVotes, remoteReports, opsSnapshot);
            await pushSharedSnapshot(remoteSaved, remoteHidden, remoteVotes, remoteReports);
            const flushed = new Set(opsSnapshot);
            pendingSyncOps = pendingSyncOps.filter((x) => !flushed.has(x));
            persistPendingSyncOps();
          } finally {
            opsSnapshot.forEach((o) => inFlightSyncOps.delete(o));
          }
          const mergedSaved = new Set(remoteSaved);
          const mergedHidden = new Set(remoteHidden);
          const mergedVotes = cloneVotes(remoteVotes);
          const mergedReports = cloneReports(remoteReports);
          if (pendingSyncOps.length > 0) {
            applyPendingOps(mergedSaved, mergedHidden, mergedVotes, mergedReports, pendingSyncOps);
          }
          if (sharedPendingOpsCount > 0) return;
          const changed =
            !setsEqual(state.saved, mergedSaved) ||
            !setsEqual(state.hidden, mergedHidden) ||
            !votesEqual(state.votes, mergedVotes) ||
            !reportsEqual(state.reports, mergedReports);
          state.saved = mergedSaved;
          state.hidden = mergedHidden;
          state.votes = mergedVotes;
          state.reports = mergedReports;
          persistSet(STORAGE_SAVED, state.saved);
          persistSet(STORAGE_HIDDEN, state.hidden);
          persistVotes();
          persistReports();
          setSyncState("synced");
          if (changed && (state.deals.length || state.filters.tab === "health")) {
            applyFilters();
            if (state.drawerId) {
              const deal = state.dealById.get(state.drawerId);
              if (deal) renderDrawer(deal);
            }
          }
          return;
        }

        // Brand-new empty bucket: seed cleanly from existing local state
        if (
          isInitial &&
          remoteSaved.size === 0 &&
          remoteHidden.size === 0 &&
          Object.keys(remoteVotes).length === 0 &&
          Object.keys(remoteReports).length === 0 &&
          remoteUpdatedAt === 0 &&
          hasLocalData
        ) {
          await pushSharedSnapshot(state.saved, state.hidden, state.votes, state.reports);
          setSyncState("synced");
          return;
        }

        // Never wipe non-empty local state on an empty/stale remote response
        if (
          remoteSaved.size === 0 &&
          remoteHidden.size === 0 &&
          Object.keys(remoteVotes).length === 0 &&
          Object.keys(remoteReports).length === 0 &&
          hasLocalData &&
          (remoteUpdatedAt === 0 || remoteUpdatedAt <= localUpdatedAt)
        ) {
          setSyncState("synced");
          return;
        }

        if (sharedPendingOpsCount > 0 || pendingSyncOps.length > 0) return;
        if (remoteUpdatedAt > 0) {
          persistLocalUpdatedAt(remoteUpdatedAt);
        }
        const changed =
          !setsEqual(state.saved, remoteSaved) ||
          !setsEqual(state.hidden, remoteHidden) ||
          !votesEqual(state.votes, remoteVotes) ||
          !reportsEqual(state.reports, remoteReports);
        if (changed) {
          state.saved = remoteSaved;
          state.hidden = remoteHidden;
          state.votes = remoteVotes;
          state.reports = remoteReports;
          persistSet(STORAGE_SAVED, state.saved);
          persistSet(STORAGE_HIDDEN, state.hidden);
          persistVotes();
          persistReports();
          if (state.deals.length || state.filters.tab === "health") {
            applyFilters();
            if (state.drawerId) {
              const deal = state.dealById.get(state.drawerId);
              if (deal) renderDrawer(deal);
            }
          }
        }
        setSyncState("synced");
      } catch {
        setSyncState("offline");
      }
    })
    .finally(() => {
      pullInFlight = false;
    });
  return sharedWriteQueue;
}

function canCoalesceOp(prev, next) {
  if (!prev || !next || inFlightSyncOps.has(prev)) return false;
  if (prev.id !== next.id) return false;
  if (prev.field === "vote" && next.field === "vote") return true;
  if (prev.field === "report" && next.field === "report") return true;
  if (prev.field === "vote" || next.field === "vote" || prev.field === "report" || next.field === "report") return false;
  if (next.add) return true;
  return prev.field === next.field && prev.add === next.add;
}

function mutateSharedState(op) {
  const nextOp = { ...op, ts: Date.now() };
  while (pendingSyncOps.length > 0 && canCoalesceOp(pendingSyncOps[pendingSyncOps.length - 1], nextOp)) {
    pendingSyncOps.pop();
  }
  pendingSyncOps.push(nextOp);
  persistPendingSyncOps();
  sharedPendingOpsCount += 1;
  setSyncState("syncing");

  sharedWriteQueue = sharedWriteQueue
    .then(async () => {
      if (!pendingSyncOps.includes(nextOp)) {
        return;
      }
      let remote;
      try {
        remote = await fetchRemoteSharedState();
      } catch {
        setSyncState("offline");
        showToast("Offline - saved locally, will sync");
        return;
      }

      if (!remote || remote._unparseable || (remote._empty && localUpdatedAt > 0)) {
        setSyncState("offline");
        showToast("Offline - saved locally, will sync");
        return;
      }

      const opsSnapshot = pendingSyncOps.slice();
      if (!opsSnapshot.length) return;
      opsSnapshot.forEach((o) => inFlightSyncOps.add(o));

      const nextSaved = remote._empty ? new Set(state.saved) : new Set(remote.saved);
      const nextHidden = remote._empty ? new Set(state.hidden) : new Set(remote.hidden);
      const nextVotes = remote._empty ? cloneVotes(state.votes) : cloneVotes(remote.votes);
      const nextReports = remote._empty ? cloneReports(state.reports) : cloneReports(remote.reports);
      applyPendingOps(nextSaved, nextHidden, nextVotes, nextReports, opsSnapshot);

      try {
        await pushSharedSnapshot(nextSaved, nextHidden, nextVotes, nextReports);
        const flushed = new Set(opsSnapshot);
        pendingSyncOps = pendingSyncOps.filter((x) => !flushed.has(x));
        persistPendingSyncOps();

        const mergedSaved = new Set(nextSaved);
        const mergedHidden = new Set(nextHidden);
        const mergedVotes = cloneVotes(nextVotes);
        const mergedReports = cloneReports(nextReports);
        if (pendingSyncOps.length > 0) {
          applyPendingOps(mergedSaved, mergedHidden, mergedVotes, mergedReports, pendingSyncOps);
        }

        const changed =
          !setsEqual(state.saved, mergedSaved) ||
          !setsEqual(state.hidden, mergedHidden) ||
          !votesEqual(state.votes, mergedVotes) ||
          !reportsEqual(state.reports, mergedReports);
        state.saved = mergedSaved;
        state.hidden = mergedHidden;
        state.votes = mergedVotes;
        state.reports = mergedReports;
        persistSet(STORAGE_SAVED, state.saved);
        persistSet(STORAGE_HIDDEN, state.hidden);
        persistVotes();
        persistReports();
        setSyncState("synced");
        if (changed) {
          applyFilters();
          if (state.drawerId) {
            const deal = state.dealById.get(state.drawerId);
            if (deal) renderDrawer(deal);
          }
        } else {
          updateHeaderCounts();
        }
      } catch {
        setSyncState("offline");
        showToast("Offline - saved locally, will sync");
      } finally {
        opsSnapshot.forEach((o) => inFlightSyncOps.delete(o));
      }
    })
    .finally(() => {
      sharedPendingOpsCount = Math.max(0, sharedPendingOpsCount - 1);
    });
  return sharedWriteQueue;
}

// ---------------------------------------------------------------------------
// Filtering & sorting
// ---------------------------------------------------------------------------

function isStapleDeal(deal) {
  return deal && (deal.kind === "staple" || deal.match_type === "Recurring staple");
}

function isTrendingDeal(deal) {
  return Boolean(deal && (deal.kind === "trending" || deal.is_trending === true));
}

function dealsForTab(tab) {
  if (tab === "trending") return state.deals.filter(isTrendingDeal);
  if (tab === "staples") return state.deals.filter(isStapleDeal);
  if (tab === "picks") return state.deals.filter((d) => d.kind === "pick" || d.kind === "staple");
  return state.deals;
}

function isSeenOrInteracted(deal) {
  return (
    state.visited.has(deal.id) ||
    state.saved.has(deal.id) ||
    state.hidden.has(deal.id) ||
    Boolean(state.votes[deal.id]) ||
    Boolean(state.reports[deal.id])
  );
}

function countActivePopoverFilters() {
  const f = state.filters;
  let n = 0;
  if (f.category !== "all") n++;
  if (f.store !== "all") n++;
  if (Number(f.minDiscount) > 0) n++;
  if (Number(f.maxPrice) > 0) n++;
  if (f.rating && f.rating !== "all") n++;
  if (f.verifiedMsrpOnly) n++;
  if (f.hasCommunityOnly) n++;
  if (f.giftableOnly) n++;
  if (f.hideDownvoted) n++;
  if (f.hideReported) n++;
  if (f.showHidden) n++;
  return n;
}

function hasAnyActiveFilter() {
  const f = state.filters;
  return Boolean(
    f.search.trim() ||
    f.dropsOnly ||
    f.unseenOnly ||
    f.savedOnly ||
    f.giftableOnly ||
    countActivePopoverFilters() > 0
  );
}

function applyFilters() {
  const f = state.filters;
  const base = f.savedOnly ? state.deals : dealsForTab(f.tab);
  const q = f.search.trim().toLowerCase();

  let list = base.filter((d) => {
    const hidden = state.hidden.has(d.id);
    if (hidden && !f.showHidden) return false;
    if (f.savedOnly && !state.saved.has(d.id)) return false;
    if (f.dropsOnly && !(d.price_drop_pct != null && d.price_drop_pct > 0)) return false;
    if (f.unseenOnly && isSeenOrInteracted(d)) return false;
    if (f.category !== "all" && d.category !== f.category) return false;
    if (f.store !== "all" && d.store !== f.store) return false;
    if (Number(f.minDiscount) > 0 && (d.discount_pct == null || d.discount_pct < Number(f.minDiscount))) return false;
    if (Number(f.maxPrice) > 0 && (d.price == null || d.price > Number(f.maxPrice))) return false;
    if (f.verifiedMsrpOnly && !d.msrp_verified) return false;
    if (f.hasCommunityOnly && !(d.community && (d.community.count > 0 || (d.community.top_quotes || []).length > 0))) return false;
    if (f.giftableOnly && !d.giftable) return false;
    const voteDir = state.votes[d.id]?.vote || null;
    const reportRec = state.reports[d.id] || null;
    if (f.rating === "up" && voteDir !== "up") return false;
    if (f.rating === "down" && voteDir !== "down") return false;
    if (f.rating === "reported" && !reportRec) return false;
    if (f.rating === "unrated" && voteDir !== null) return false;
    if (f.hideDownvoted && f.rating !== "down" && voteDir === "down") return false;
    if (f.hideReported && f.rating !== "reported" && reportRec) return false;

    if (q) {
      const hay = `${d.title || ""} ${d.brand || ""} ${d.store || ""} ${d.source || ""} ${d.category || ""} ${d.reason || ""} ${d.trending_reason || ""} ${d.gift_for || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  // Sort
  const kindRank = { staple: 0, pick: 1, trending: 2, catalog: 3 };
  list.sort((a, b) => {
    if (f.sort === "upvotes") {
      const uvDiff = (b.upvotes || 0) - (a.upvotes || 0);
      if (uvDiff !== 0) return uvDiff;
      const tsDiff = (b.trending_score || b.score || 0) - (a.trending_score || a.score || 0);
      if (tsDiff !== 0) return tsDiff;
    } else if (f.sort === "discount") {
      const diff = (b.discount_pct || 0) - (a.discount_pct || 0);
      if (diff !== 0) return diff;
    } else if (f.sort === "price_asc") {
      const ap = a.price != null ? a.price : Infinity;
      const bp = b.price != null ? b.price : Infinity;
      if (ap !== bp) return ap - bp;
    } else if (f.sort === "unit_asc") {
      const au = a.unit_price != null ? a.unit_price : Infinity;
      const bu = b.unit_price != null ? b.unit_price : Infinity;
      if (au !== bu) return au - bu;
    } else if (f.sort === "newest") {
      const at = a.posted_at ? Date.parse(a.posted_at) || 0 : (a.is_new ? 1 : 0);
      const bt = b.posted_at ? Date.parse(b.posted_at) || 0 : (b.is_new ? 1 : 0);
      if (bt !== at) return bt - at;
    } else if (f.tab === "trending" && f.sort === "match") {
      const tsDiff = (b.trending_score || b.score || 0) - (a.trending_score || a.score || 0);
      if (tsDiff !== 0) return tsDiff;
      const uvDiff = (b.upvotes || 0) - (a.upvotes || 0);
      if (uvDiff !== 0) return uvDiff;
      const imgDiff = (b.image_url ? 1 : 0) - (a.image_url ? 1 : 0);
      if (imgDiff !== 0) return imgDiff;
      return (b.discount_pct || 0) - (a.discount_pct || 0);
    }

    // Default / tie-breaker: higher score first -> photo cards first within same tier -> staples -> price drop -> discount
    const scoreDiff = (b.score || 0) - (a.score || 0);
    if (scoreDiff !== 0) return scoreDiff;
    const imgDiff = (b.image_url ? 1 : 0) - (a.image_url ? 1 : 0);
    if (imgDiff !== 0) return imgDiff;
    const ra = kindRank[a.kind] ?? 9;
    const rb = kindRank[b.kind] ?? 9;
    if (ra !== rb) return ra - rb;
    const dropDiff = (b.price_drop_pct || 0) - (a.price_drop_pct || 0);
    if (dropDiff !== 0) return dropDiff;
    return (b.discount_pct || 0) - (a.discount_pct || 0);
  });

  state.filtered = list;
  updateHeaderCounts();
  renderCurrentView();
}

// ---------------------------------------------------------------------------
// Header counts & sync
// ---------------------------------------------------------------------------

function updateHeaderCounts() {
  const visiblePool = state.deals.filter((d) => !state.hidden.has(d.id));
  const picksCount = visiblePool.filter((d) => d.kind === "pick" || d.kind === "staple").length;
  const trendingPool = visiblePool.filter(isTrendingDeal);
  const trendingCount = trendingPool.length;
  const staplesCount = visiblePool.filter(isStapleDeal).length;
  const allCount = visiblePool.length;

  setText("tab-count-picks", picksCount > 0 ? String(picksCount) : "");
  setText("tab-count-trending", trendingCount > 0 ? String(trendingCount) : "");
  setText("tab-count-staples", staplesCount > 0 ? String(staplesCount) : "");
  setText("tab-count-all", allCount > 0 ? String(allCount) : "");

  if (state.healthData && state.healthData.summary) {
    const s = state.healthData.summary;
    setText("tab-count-health", s.sources_total > 0 ? `${s.sources_healthy}/${s.sources_total}` : "");
  }

  const activeBase = dealsForTab(state.filters.tab === "health" ? "picks" : state.filters.tab).filter(
    (d) => !state.hidden.has(d.id)
  );
  const dropsN = activeBase.filter((d) => d.price_drop_pct != null && d.price_drop_pct > 0).length;
  const unseenN = activeBase.filter((d) => !isSeenOrInteracted(d)).length;
  const savedN = state.deals.filter((d) => state.saved.has(d.id)).length;
  const hiddenN = state.deals.filter((d) => state.hidden.has(d.id)).length;
  const downvotedN = state.deals.filter((d) => state.votes[d.id]?.vote === "down").length;
  const reportedN = state.deals.filter((d) => Boolean(state.reports[d.id])).length;
  const popFilterN = countActivePopoverFilters();

  setCountBadge("drops-count", dropsN);
  setCountBadge("unseen-count", unseenN);
  setCountBadge("saved-count", savedN);
  setCountBadge("filters-count", popFilterN);
  setText("hidden-count", String(hiddenN));
  setText("downvoted-count", String(downvotedN));
  setText("reported-count", String(reportedN));
  updateFeedbackStatusUi();

  const filtersBtn = document.getElementById("filters-btn");
  if (filtersBtn) filtersBtn.classList.toggle("has-active", popFilterN > 0);
  const dropsBtn = document.getElementById("drops-only-btn");
  if (dropsBtn) dropsBtn.setAttribute("aria-pressed", String(Boolean(state.filters.dropsOnly)));
  const unseenBtn = document.getElementById("unseen-only-btn");
  if (unseenBtn) unseenBtn.setAttribute("aria-pressed", String(Boolean(state.filters.unseenOnly)));
  const savedBtn = document.getElementById("saved-btn");
  if (savedBtn) savedBtn.setAttribute("aria-pressed", String(Boolean(state.filters.savedOnly)));

  // Active tab state
  document.querySelectorAll("#tab-control .seg-item").forEach((btn) => {
    const active = btn.dataset.tab === state.filters.tab;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  });

  // Layout state
  document.querySelectorAll("#layout-toggle .seg-item").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.layout === state.filters.layout);
  });

  // Gifts only inline toggle (Trending tab only)
  const giftsBtn = document.getElementById("gifts-only-btn");
  if (giftsBtn) {
    const giftCount = trendingPool.filter((d) => Boolean(d.giftable)).length;
    const showGiftsBtn = state.filters.tab === "trending" && !state.filters.savedOnly && giftCount > 0;
    giftsBtn.classList.toggle("hidden", !showGiftsBtn);
    if (showGiftsBtn) {
      giftsBtn.textContent = `Gifts only (${giftCount})`;
      giftsBtn.classList.toggle("is-active", Boolean(state.filters.giftableOnly));
      giftsBtn.setAttribute("aria-pressed", String(Boolean(state.filters.giftableOnly)));
    }
  }

  // Copy saved links button
  const copySavedBtn = document.getElementById("copy-saved-btn");
  if (copySavedBtn) {
    copySavedBtn.classList.toggle("hidden", !(state.filters.savedOnly && savedN > 0));
  }
}

function setText(id, txt) {
  const el = document.getElementById(id);
  if (el) el.textContent = txt;
}

function setCountBadge(id, num) {
  const el = document.getElementById(id);
  if (!el) return;
  if (num > 0) {
    el.textContent = String(num);
    el.classList.remove("hidden");
  } else {
    el.textContent = "";
    el.classList.add("hidden");
  }
}

function updateFeedbackStatusUi() {
  const btn = document.getElementById("feedback-status-btn");
  if (!btn) return;
  let upN = 0;
  let downN = 0;
  for (const rec of Object.values(state.votes)) {
    if (rec?.vote === "up") upN++;
    else if (rec?.vote === "down") downN++;
  }
  const reportedN = Object.keys(state.reports).length;
  const hasFeedback = upN > 0 || downN > 0 || reportedN > 0;
  if (!hasFeedback && state.syncState !== "syncing" && state.syncState !== "offline") {
    btn.classList.add("hidden");
    return;
  }

  const parts = [];
  if (upN > 0) parts.push(`${upN} up`);
  if (downN > 0) parts.push(`${downN} down`);
  if (reportedN > 0) parts.push(`${reportedN} reported`);
  if (state.syncState === "syncing") parts.push("Syncing...");
  else if (state.syncState === "offline") parts.push("Offline");
  else if (hasFeedback && state.syncState === "synced") parts.push("Synced");

  btn.textContent = parts.join(" · ");
  btn.classList.remove("hidden");
  btn.classList.toggle(
    "is-active",
    state.filters.rating === "up" || state.filters.rating === "down" || state.filters.rating === "reported"
  );
}

function buildReportPanelHtml(dealId, reportRec) {
  const hidden = state.hidden.has(dealId);
  const chips = REPORT_ISSUES.map((issue) => {
    const selected = reportRec?.issue === issue;
    return `<button type="button" class="reason-chip ${selected ? "is-selected is-report" : ""}" data-action="report-issue" data-id="${esc(dealId)}" data-issue="${esc(issue)}" aria-pressed="${selected}">${esc(issue)}</button>`;
  }).join("");

  const existingActions = reportRec
    ? `<button type="button" class="report-inline-btn ${hidden ? "is-active" : ""}" data-action="hide" data-id="${esc(dealId)}" aria-pressed="${hidden}">${hidden ? "Hidden" : "Hide"}</button>
       <button type="button" class="report-inline-btn is-clear" data-action="clear-report" data-id="${esc(dealId)}">Clear</button>`
    : "";

  const controls = `<div class="report-controls">
      <input type="text" class="report-note-input" data-report-note-id="${esc(dealId)}" maxlength="400" placeholder="Describe what's wrong (Enter to save)..." value="${esc(reportRec?.note || "")}" aria-label="Describe what is wrong with this listing" />
      <div class="report-controls-actions">
        <button type="button" class="report-inline-btn is-submit" data-action="submit-report-note" data-id="${esc(dealId)}">Save</button>
        ${existingActions}
      </div>
    </div>`;

  return `<div class="report-chips" role="group" aria-label="Report scraper or listing issue">${chips}</div>${controls}`;
}

function formatInStockSizes(sizes, maxCount = 4) {
  if (!Array.isArray(sizes) || sizes.length === 0) return "";
  const clean = sizes.map((s) => String(s ?? "").trim()).filter(Boolean);
  if (!clean.length) return "";
  if (maxCount && clean.length > maxCount) {
    return `In stock: ${clean.slice(0, maxCount).join(", ")} +${clean.length - maxCount}`;
  }
  return `In stock: ${clean.join(", ")}`;
}

function buildReasonsStripHtml(dealId, voteRec) {
  if (!voteRec || (voteRec.vote !== "up" && voteRec.vote !== "down")) return "";
  const reasons = voteRec.vote === "up" ? VOTE_REASONS_UP : VOTE_REASONS_DOWN;
  const dirCls = voteRec.vote === "up" ? "is-up" : "is-down";
  const chips = reasons
    .map((r) => {
      const selected = voteRec.reason === r;
      return `<button type="button" class="reason-chip ${selected ? `is-selected ${dirCls}` : ""}" data-action="vote-reason" data-id="${esc(dealId)}" data-reason="${esc(r)}" aria-pressed="${selected}">${esc(r)}</button>`;
    })
    .join("");
  return `<div class="vote-reasons" role="group" aria-label="Rating reasons">${chips}</div>`;
}

// ---------------------------------------------------------------------------
// Rendering: Deals Feed (Grid & List)
// ---------------------------------------------------------------------------

function renderCurrentView() {
  const dealsPanel = document.getElementById("deals-panel");
  const healthPanel = document.getElementById("health-panel");

  if (state.filters.tab === "health") {
    dealsPanel.classList.add("hidden");
    healthPanel.classList.remove("hidden");
    renderHealthView();
    return;
  }

  healthPanel.classList.add("hidden");
  dealsPanel.classList.remove("hidden");
  renderDealsFeed();
}

function formatScoreLabel(deal) {
  if (state.filters.tab === "trending") {
    const ts = deal.trending_score ?? deal.score;
    if (ts != null) return `${ts}/10`;
  }
  if (deal.kind === "staple" && deal.grade) {
    const g = String(deal.grade);
    return g.charAt(0).toUpperCase() + g.slice(1);
  }
  if (deal.score != null) return `${deal.score}/10`;
  if (deal.trending_score != null) return `${deal.trending_score}/10`;
  return "";
}

function getDisplayReason(deal) {
  if (!deal) return "";
  if (state.filters.tab === "trending") {
    return deal.trending_reason || deal.reason || "";
  }
  return deal.reason || deal.trending_reason || "";
}

function buildMetaLineHtml(deal) {
  const parts = [];
  const onTrending = state.filters.tab === "trending";
  if (deal.store) parts.push(esc(deal.store));
  if (!onTrending && deal.category) parts.push(esc(deal.category));
  if (deal.upvotes != null && deal.upvotes > 0) {
    parts.push(`<span class="meta-votes">+${Number(deal.upvotes).toLocaleString()} votes</span>`);
  }
  if (deal.giftable) {
    parts.push(esc(deal.gift_for ? `Gift · ${deal.gift_for}` : "Giftable"));
  }
  if (onTrending && deal.category) parts.push(esc(deal.category));
  if (deal.unit_price != null && deal.unit_label) {
    parts.push(esc(`${fmtUsd(deal.unit_price)}/${deal.unit_label}`));
  } else if (deal.pack_summary) {
    parts.push(esc(deal.pack_summary));
  }
  if (deal.price_drop_pct != null && deal.price_drop_pct > 0) {
    parts.push(`<span class="meta-drop">Price drop ${deal.price_drop_pct}%</span>`);
  } else if (deal.community && deal.community.count > 0) {
    parts.push(`${deal.community.count} comment${deal.community.count === 1 ? "" : "s"}`);
  }
  return parts.join(" &middot; ");
}

function renderDealsFeed() {
  const grid = document.getElementById("cards-grid");
  const listEl = document.getElementById("deals-list");
  const emptyEl = document.getElementById("empty-state");
  const summaryEl = document.getElementById("result-summary");
  const updatedEl = document.getElementById("updated-at");
  const inlineReset = document.getElementById("inline-reset-btn");

  const count = state.filtered.length;
  const tabLabel = state.filters.savedOnly
    ? "saved deals"
    : state.filters.tab === "trending"
      ? (state.filters.giftableOnly ? "giftable deals" : "trending deals")
      : state.filters.tab === "staples"
        ? "staple alerts"
        : state.filters.tab === "picks"
          ? "curated picks"
          : "deals";

  summaryEl.textContent = `${count.toLocaleString()} ${count === 1 ? tabLabel.replace(/s$/, "") : tabLabel}`;
  if (state.dealsData && state.dealsData.date_pt) {
    updatedEl.textContent = `Updated ${state.dealsData.date_pt}`;
  }
  inlineReset.classList.toggle("hidden", !hasAnyActiveFilter());

  if (count === 0) {
    grid.innerHTML = "";
    listEl.innerHTML = "";
    grid.classList.add("hidden");
    listEl.classList.add("hidden");
    emptyEl.classList.remove("hidden");
    const emptyTitle = document.getElementById("empty-title");
    if (emptyTitle) {
      emptyTitle.textContent = state.filters.tab === "staples" && !hasAnyActiveFilter()
        ? "No recurring staple alerts surfaced in today's scan."
        : state.filters.tab === "trending" && !hasAnyActiveFilter()
          ? "No trending deals surfaced in today's scan."
          : "No deals match these filters.";
    }
    return;
  }

  emptyEl.classList.add("hidden");

  if (state.filters.layout === "list") {
    grid.classList.add("hidden");
    listEl.classList.remove("hidden");
    renderListView(listEl);
  } else {
    listEl.classList.add("hidden");
    grid.classList.remove("hidden");
    renderGridView(grid);
  }
}

function renderGridView(container) {
  const html = state.filtered
    .map((d) => {
      const saved = state.saved.has(d.id);
      const hidden = state.hidden.has(d.id);
      const visited = state.visited.has(d.id);
      const selected = state.drawerId === d.id;
      const voteRec = state.votes[d.id] || null;
      const isUp = voteRec?.vote === "up";
      const isDown = voteRec?.vote === "down";
      const showReasons = Boolean(voteRec && state.expandedReasonIds.has(d.id));
      const reportRec = state.reports[d.id] || null;
      const showReport = state.expandedReportIds.has(d.id);

      const cls = [
        "card",
        saved ? "has-saved" : "",
        hidden ? "is-hidden-item" : "",
        visited ? "is-visited" : "",
        selected ? "is-selected" : "",
        isDown ? "is-downvoted" : "",
      ]
        .filter(Boolean)
        .join(" ");

      const photoHtml = d.image_url
        ? `<img src="${esc(safeHref(d.image_url))}" alt="${esc(d.title)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.classList.remove('hidden');" />
           <div class="photo-fallback hidden"><span class="photo-fallback-store">${esc(d.store || "Deal")}</span><span class="photo-fallback-cat">${esc(d.category || "")}</span></div>`
        : `<div class="photo-fallback"><span class="photo-fallback-store">${esc(d.store || "Deal")}</span><span class="photo-fallback-cat">${esc(d.category || "")}</span></div>`;

      const priceStr = d.price != null ? (d.price === 0 ? "Free" : fmtUsd(d.price)) : "See deal";
      const listPriceHtml = d.msrp_verified && d.list_price != null && d.list_price > d.price
        ? `<span class="card-list-price">${esc(fmtUsd(d.list_price))}</span>`
        : "";
      const discountHtml = d.discount_pct != null && d.discount_pct > 0
        ? `<span class="card-discount">${d.discount_pct}% off</span>`
        : "";
      const scoreStr = formatScoreLabel(d);
      const scoreHtml = scoreStr ? `<span class="card-score">${esc(scoreStr)}</span>` : "";
      const sizesStr = formatInStockSizes(d.available_sizes, 4);
      const sizesHtml = sizesStr ? `<div class="card-sizes">${esc(sizesStr)}</div>` : "";
      const reasonText = getDisplayReason(d);
      const reasonHtml = reasonText ? `<p class="card-reason">${esc(reasonText)}</p>` : "";

      let voteMetaHtml = "";
      if (voteRec) {
        const statusText = voteRec.reason || (isUp ? "Liked" : "Downvoted");
        const statusCls = isUp ? "is-up" : "is-down";
        const toggleLabel = showReasons ? "Done" : "Why?";
        voteMetaHtml = `<span class="vote-status-label ${statusCls}">${esc(statusText)}</span>
          <button type="button" class="vote-why-btn" data-action="toggle-reasons" data-id="${esc(d.id)}">${toggleLabel}</button>`;
      }

      const reasonsHtml = showReasons ? buildReasonsStripHtml(d.id, voteRec) : "";
      const reportStatusHtml = reportRec
        ? `<div class="report-status-line"><span class="report-status-text">Reported &middot; ${esc(reportRec.issue)}</span></div>`
        : "";
      const reportPanelHtml = showReport
        ? `<div class="report-panel" data-report-panel="${esc(d.id)}">${buildReportPanelHtml(d.id, reportRec)}</div>`
        : "";

      return `<article class="${cls}" data-id="${esc(d.id)}" tabindex="0" role="button" aria-label="${esc(d.title)}">
        <div class="photo-frame">
          ${photoHtml}
          <div class="card-tools">
            <button type="button" class="tool-icon ${saved ? "is-saved" : ""}" data-action="save" data-id="${esc(d.id)}" aria-label="${saved ? "Remove from saved" : "Save deal"}" title="${saved ? "Saved" : "Save"}">${heartSvg(saved)}</button>
            <button type="button" class="tool-icon" data-action="hide" data-id="${esc(d.id)}" aria-label="${hidden ? "Unhide deal" : "Hide deal"}" title="${hidden ? "Unhide" : "Hide"}">${closeSvg()}</button>
          </div>
        </div>
        <div class="card-info">
          <div class="card-price-row">
            <div class="card-price-group">
              <span class="card-price">${esc(priceStr)}</span>
              ${listPriceHtml}
              ${discountHtml}
            </div>
            ${scoreHtml}
          </div>
          <h2 class="card-title">${esc(d.title)}</h2>
          <div class="card-meta">${buildMetaLineHtml(d)}</div>
          ${sizesHtml}
          ${reasonHtml}
          <div class="card-vote-row">
            <div class="vote-btn-group">
              <button type="button" class="vote-btn vote-up ${isUp ? "is-active" : ""}" data-action="vote-up" data-id="${esc(d.id)}" aria-pressed="${isUp}" aria-label="${isUp ? "Clear thumbs up" : "Thumbs up"}" title="Thumbs up">${thumbUpSvg(isUp)}</button>
              <button type="button" class="vote-btn vote-down ${isDown ? "is-active" : ""}" data-action="vote-down" data-id="${esc(d.id)}" aria-pressed="${isDown}" aria-label="${isDown ? "Clear thumbs down" : "Thumbs down"}" title="Thumbs down">${thumbDownSvg(isDown)}</button>
              <button type="button" class="report-btn ${reportRec ? "is-reported" : ""}" data-action="toggle-report" data-id="${esc(d.id)}" aria-expanded="${showReport}" aria-label="Report broken scraper or listing" title="Report broken listing">${flagSvg()}<span>Report</span></button>
            </div>
            <div class="vote-meta">${voteMetaHtml}</div>
          </div>
          ${reportStatusHtml}
          ${reasonsHtml}
          ${reportPanelHtml}
        </div>
      </article>`;
    })
    .join("");

  container.innerHTML = html;
}

function renderListView(container) {
  const header = `<div class="list-header" role="row">
    <span>Item</span>
    <span>Title &amp; rationale</span>
    <span>Store</span>
    <span>Price &amp; savings</span>
    <span>Unit</span>
    <span>Score</span>
    <span></span>
  </div>`;

  const rows = state.filtered
    .map((d) => {
      const saved = state.saved.has(d.id);
      const hidden = state.hidden.has(d.id);
      const visited = state.visited.has(d.id);
      const selected = state.drawerId === d.id;
      const voteRec = state.votes[d.id] || null;
      const isUp = voteRec?.vote === "up";
      const isDown = voteRec?.vote === "down";
      const reportRec = state.reports[d.id] || null;
      const showReport = state.expandedReportIds.has(d.id);

      const cls = [
        "list-row",
        hidden ? "is-hidden-item" : "",
        visited ? "is-visited" : "",
        selected ? "is-selected" : "",
        isDown ? "is-downvoted" : "",
      ]
        .filter(Boolean)
        .join(" ");

      const initial = esc((d.store || "D").slice(0, 2).toUpperCase());
      const thumb = d.image_url
        ? `<img src="${esc(safeHref(d.image_url))}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove();" />`
        : `<span class="list-thumb-empty">${initial}</span>`;

      const priceStr = d.price != null ? (d.price === 0 ? "Free" : fmtUsd(d.price)) : "See deal";
      const subPriceParts = [];
      if (d.msrp_verified && d.list_price != null && d.list_price > d.price) {
        subPriceParts.push(`<span class="card-list-price">${esc(fmtUsd(d.list_price))}</span>`);
      }
      if (d.discount_pct != null && d.discount_pct > 0) {
        subPriceParts.push(`<span class="card-discount">${d.discount_pct}% off</span>`);
      }
      if (d.price_drop_pct != null && d.price_drop_pct > 0) {
        subPriceParts.push(`<span class="meta-drop">-${d.price_drop_pct}% drop</span>`);
      }

      const unitStr = d.unit_price != null && d.unit_label
        ? `${fmtUsd(d.unit_price)}/${d.unit_label}`
        : (d.pack_summary || "-");
      const scoreStr = formatScoreLabel(d) || "-";

      const subParts = [];
      if (reportRec) {
        subParts.push(`<span class="list-report-status">Reported &middot; ${esc(reportRec.issue)}</span>`);
      }
      if (d.upvotes != null && d.upvotes > 0) {
        subParts.push(`<span class="meta-votes">+${Number(d.upvotes).toLocaleString()} votes</span>`);
      }
      if (d.giftable) {
        subParts.push(esc(d.gift_for ? `Gift · ${d.gift_for}` : "Giftable"));
      }
      const sizesStr = formatInStockSizes(d.available_sizes, 4);
      if (sizesStr) subParts.push(esc(sizesStr));
      const reasonText = getDisplayReason(d);
      if (reasonText || d.category) subParts.push(esc(reasonText || d.category || ""));

      const reportPanelHtml = showReport
        ? `<div class="report-panel" data-report-panel="${esc(d.id)}">${buildReportPanelHtml(d.id, reportRec)}</div>`
        : "";

      return `<div class="${cls}" data-id="${esc(d.id)}" role="button" tabindex="0">
        <div class="list-thumb">${thumb}</div>
        <div class="list-main">
          <div class="list-title">${esc(d.title)}</div>
          <div class="list-sub">${subParts.join(" &middot; ")}</div>
        </div>
        <div class="list-store">${esc(d.store || d.source || "")}</div>
        <div class="list-pricing">
          <div class="list-price-cur">${esc(priceStr)}</div>
          ${subPriceParts.length ? `<div class="list-price-sub">${subPriceParts.join(" ")}</div>` : ""}
        </div>
        <div class="list-unit">${esc(unitStr)}</div>
        <div class="list-score">${esc(scoreStr)}</div>
        <div class="list-actions">
          <button type="button" class="tool-icon ${isUp ? "is-vote-up" : ""}" data-action="vote-up" data-id="${esc(d.id)}" aria-pressed="${isUp}" aria-label="${isUp ? "Clear thumbs up" : "Thumbs up"}" title="Thumbs up">${thumbUpSvg(isUp)}</button>
          <button type="button" class="tool-icon ${isDown ? "is-vote-down" : ""}" data-action="vote-down" data-id="${esc(d.id)}" aria-pressed="${isDown}" aria-label="${isDown ? "Clear thumbs down" : "Thumbs down"}" title="Thumbs down">${thumbDownSvg(isDown)}</button>
          <button type="button" class="report-btn ${reportRec ? "is-reported" : ""}" data-action="toggle-report" data-id="${esc(d.id)}" aria-expanded="${showReport}" aria-label="Report broken scraper or listing" title="Report broken listing">${flagSvg()}<span>Report</span></button>
          <button type="button" class="tool-icon ${saved ? "is-saved" : ""}" data-action="save" data-id="${esc(d.id)}" aria-label="${saved ? "Remove from saved" : "Save deal"}" title="${saved ? "Saved" : "Save"}">${heartSvg(saved)}</button>
          <button type="button" class="tool-icon" data-action="hide" data-id="${esc(d.id)}" aria-label="${hidden ? "Unhide deal" : "Hide deal"}" title="${hidden ? "Unhide" : "Hide"}">${closeSvg()}</button>
        </div>
        ${reportPanelHtml}
      </div>`;
    })
    .join("");

  container.innerHTML = header + rows;
}

// ---------------------------------------------------------------------------
// Detail Drawer + Price History SVG + Lightbox
// ---------------------------------------------------------------------------

function openDrawer(id) {
  const deal = state.dealById.get(id);
  if (!deal) return;

  lastDrawerFocus = document.activeElement;
  state.drawerId = id;
  markVisited(id);

  const drawer = document.getElementById("detail-drawer");
  const backdrop = document.getElementById("drawer-backdrop");
  drawer.classList.remove("hidden");
  backdrop.classList.remove("hidden");

  renderDrawer(deal);
  // Update selection ring without full re-render
  document.querySelectorAll(".card.is-selected, .list-row.is-selected").forEach((el) => el.classList.remove("is-selected"));
  const activeCard = document.querySelector(`[data-id="${CSS.escape(id)}"]`);
  if (activeCard) {
    activeCard.classList.add("is-selected", "is-visited");
  }
}

function closeDrawer() {
  state.drawerId = null;
  document.getElementById("detail-drawer").classList.add("hidden");
  document.getElementById("drawer-backdrop").classList.add("hidden");
  document.querySelectorAll(".card.is-selected, .list-row.is-selected").forEach((el) => el.classList.remove("is-selected"));
  if (lastDrawerFocus && typeof lastDrawerFocus.focus === "function") {
    try {
      lastDrawerFocus.focus();
    } catch {}
  }
}

function stepDrawer(delta) {
  if (!state.drawerId || !state.filtered.length) return;
  const idx = state.filtered.findIndex((d) => d.id === state.drawerId);
  if (idx < 0) return;
  const nextIdx = idx + delta;
  if (nextIdx < 0 || nextIdx >= state.filtered.length) return;
  openDrawer(state.filtered[nextIdx].id);
}

function updateDrawerHeaderButtons() {
  if (!state.drawerId) return;
  const saved = state.saved.has(state.drawerId);
  const hidden = state.hidden.has(state.drawerId);

  const saveBtn = document.getElementById("drawer-save");
  const hideBtn = document.getElementById("drawer-hide");
  if (saveBtn) {
    saveBtn.textContent = saved ? "Saved" : "Save";
    saveBtn.setAttribute("aria-pressed", String(saved));
  }
  if (hideBtn) {
    hideBtn.textContent = hidden ? "Hidden" : "Hide";
    hideBtn.setAttribute("aria-pressed", String(hidden));
  }

  const idx = state.filtered.findIndex((d) => d.id === state.drawerId);
  const posEl = document.getElementById("drawer-pos");
  const prevBtn = document.getElementById("drawer-prev");
  const nextBtn = document.getElementById("drawer-next");
  if (idx >= 0) {
    posEl.textContent = `${idx + 1} of ${state.filtered.length}`;
    prevBtn.disabled = idx === 0;
    nextBtn.disabled = idx >= state.filtered.length - 1;
  } else {
    posEl.textContent = "";
    prevBtn.disabled = true;
    nextBtn.disabled = true;
  }
}

function buildPriceHistoryChartHtml(deal) {
  const hist = Array.isArray(deal.price_history) ? deal.price_history : [];
  if (hist.length < 2) return "";

  const prices = hist.map((p) => Number(p.price)).filter((n) => Number.isFinite(n));
  if (prices.length < 2) return "";

  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const span = max - min || 1;
  const w = 420;
  const h = 110;
  const padX = 12;
  const padY = 14;
  const plotW = w - padX * 2;
  const plotH = h - padY * 2;

  const coords = hist.map((pt, i) => {
    const x = padX + (i / (hist.length - 1)) * plotW;
    const y = padY + plotH - ((pt.price - min) / span) * plotH;
    return { x, y, date: pt.date, price: pt.price };
  });

  const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const area = `${coords[0].x.toFixed(1)},${(h - padY).toFixed(1)} ${polyline} ${coords[coords.length - 1].x.toFixed(1)},${(h - padY).toFixed(1)}`;
  const dots = coords
    .map(
      (c, i) =>
        `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${i === coords.length - 1 ? 4 : 3}" fill="${i === coords.length - 1 ? "#0f766e" : "#ffffff"}" stroke="#0f766e" stroke-width="2"><title>${esc(c.date)}: ${esc(fmtUsd(c.price))}</title></circle>`
    )
    .join("");

  const firstDate = hist[0].date;
  const lastDate = hist[hist.length - 1].date;

  return `<div class="drawer-section">
    <h2>Price history</h2>
    <div class="price-chart-wrap">
      <div class="price-chart-head">
        <span>Low ${esc(fmtUsd(min))} · High ${esc(fmtUsd(max))}</span>
        <span>${hist.length} observations</span>
      </div>
      <svg class="price-chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Price history from ${esc(firstDate)} to ${esc(lastDate)}, range ${esc(fmtUsd(min))} to ${esc(fmtUsd(max))}">
        <line x1="${padX}" y1="${padY}" x2="${w - padX}" y2="${padY}" stroke="#e5e5e2" stroke-dasharray="3 3" />
        <line x1="${padX}" y1="${h - padY}" x2="${w - padX}" y2="${h - padY}" stroke="#e5e5e2" />
        <polygon points="${area}" fill="#0f766e" fill-opacity="0.08" />
        <polyline fill="none" stroke="#0f766e" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" points="${polyline}" />
        ${dots}
      </svg>
      <div class="price-chart-foot">
        <span>${esc(firstDate)}</span>
        <span>${esc(lastDate)}</span>
      </div>
    </div>
  </div>`;
}

function buildDrawerFeedbackHtml(deal) {
  const voteRec = state.votes[deal.id] || null;
  const isUp = voteRec?.vote === "up";
  const isDown = voteRec?.vote === "down";
  const reportRec = state.reports[deal.id] || null;
  const showReport = state.expandedReportIds.has(deal.id);
  const reasonsHtml = voteRec ? buildReasonsStripHtml(deal.id, voteRec) : "";
  const noteHtml = voteRec
    ? `<input type="text" id="drawer-vote-note" class="drawer-vote-note" maxlength="200" placeholder="Optional note, e.g. prefer regular fit..." value="${esc(voteRec.note || "")}" aria-label="Optional rating note" />`
    : "";

  let reportSectionHtml = "";
  if (showReport) {
    const statusBanner = reportRec
      ? `<div class="drawer-report-status">Reported &middot; ${esc(reportRec.issue)}</div>`
      : "";
    reportSectionHtml = `<div class="drawer-report-panel" id="drawer-report-panel">${statusBanner}${buildReportPanelHtml(deal.id, reportRec)}</div>`;
  } else if (reportRec) {
    const noteSuffix = reportRec.note ? ` - ${esc(reportRec.note)}` : "";
    reportSectionHtml = `<div class="drawer-report-status">Reported &middot; ${esc(reportRec.issue)}${noteSuffix}</div>`;
  }

  return `<div class="drawer-feedback-bar" id="drawer-feedback-bar">
    <div class="drawer-feedback-top">
      <span class="drawer-feedback-label">Rate this deal for future scans</span>
      <div class="drawer-vote-actions">
        <button type="button" id="drawer-vote-up" class="drawer-vote-btn vote-up" aria-pressed="${isUp}">${thumbUpSvg(isUp)}<span>Thumbs up</span></button>
        <button type="button" id="drawer-vote-down" class="drawer-vote-btn vote-down" aria-pressed="${isDown}">${thumbDownSvg(isDown)}<span>Thumbs down</span></button>
        <button type="button" id="drawer-report-btn" class="drawer-vote-btn vote-report ${reportRec ? "is-reported" : ""}" aria-expanded="${showReport}">${flagSvg()}<span>Report</span></button>
      </div>
    </div>
    ${reasonsHtml}
    ${noteHtml}
    ${reportSectionHtml}
  </div>`;
}

function wireDrawerFeedback(deal) {
  const bar = document.getElementById("drawer-feedback-bar");
  if (!bar) return;

  const upBtn = document.getElementById("drawer-vote-up");
  if (upBtn) {
    upBtn.addEventListener("click", () => setDealVote(deal.id, "up"));
  }
  const downBtn = document.getElementById("drawer-vote-down");
  if (downBtn) {
    downBtn.addEventListener("click", () => setDealVote(deal.id, "down"));
  }
  const reportBtn = document.getElementById("drawer-report-btn");
  if (reportBtn) {
    reportBtn.addEventListener("click", () => toggleReportPanel(deal.id));
  }

  bar.addEventListener("click", (e) => {
    const actionBtn = e.target.closest("button[data-action]");
    if (!actionBtn) return;
    e.stopPropagation();
    const act = actionBtn.dataset.action;
    if (act === "vote-reason") {
      setDealVoteReason(deal.id, actionBtn.dataset.reason || "");
    } else if (act === "report-issue") {
      setDealReport(deal.id, actionBtn.dataset.issue || "");
    } else if (act === "submit-report-note") {
      const inp = bar.querySelector(".report-note-input");
      setDealReportNote(deal.id, inp ? inp.value : "");
    } else if (act === "clear-report") {
      clearDealReport(deal.id);
    } else if (act === "hide") {
      toggleHide(deal.id);
    }
  });

  const noteInput = document.getElementById("drawer-vote-note");
  if (noteInput) {
    const commitNote = () => setDealVoteNote(deal.id, noteInput.value);
    noteInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        commitNote();
        noteInput.blur();
      }
    });
    noteInput.addEventListener("blur", commitNote);
  }

  const reportNoteInput = bar.querySelector(".report-note-input");
  if (reportNoteInput) {
    const commitReportNote = () => setDealReportNote(deal.id, reportNoteInput.value);
    reportNoteInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        commitReportNote();
        reportNoteInput.blur();
      }
    });
    reportNoteInput.addEventListener("blur", (e) => {
      if (e.relatedTarget && bar.contains(e.relatedTarget)) return;
      commitReportNote();
    });
  }
}

function refreshDrawerFeedback(deal) {
  const existing = document.getElementById("drawer-feedback-bar");
  if (!existing || !deal) return;
  const tpl = document.createElement("template");
  tpl.innerHTML = buildDrawerFeedbackHtml(deal).trim();
  const nextEl = tpl.content.firstElementChild;
  if (nextEl) {
    existing.replaceWith(nextEl);
    wireDrawerFeedback(deal);
  }
}

function renderDrawer(deal) {
  updateDrawerHeaderButtons();
  const body = document.getElementById("drawer-body");
  const href = safeHref(deal.url);

  const photoHtml = deal.image_url
    ? `<div class="drawer-photo">
         <img id="drawer-main-img" src="${esc(safeHref(deal.image_url))}" alt="${esc(deal.title)}" referrerpolicy="no-referrer" />
       </div>`
    : `<div class="drawer-photo">
         <div class="photo-fallback">
           <span class="photo-fallback-store">${esc(deal.store || "Deal")}</span>
           <span class="photo-fallback-cat">${esc(deal.category || "")}</span>
         </div>
       </div>`;

  const priceStr = deal.price != null ? (deal.price === 0 ? "Free" : fmtUsd(deal.price)) : "See deal";
  const listPriceHtml = deal.msrp_verified && deal.list_price != null && deal.list_price > deal.price
    ? `<span class="drawer-list-price">${esc(fmtUsd(deal.list_price))}</span>`
    : "";
  const discountHtml = deal.discount_pct != null && deal.discount_pct > 0
    ? `<span class="drawer-discount">${deal.discount_pct}% off</span>`
    : "";

  const dropNote = deal.price_drop_pct != null && deal.price_drop_from != null
    ? `<p class="drawer-drop-note">Price dropped ${deal.price_drop_pct}% from ${esc(fmtUsd(deal.price_drop_from))}</p>`
    : "";

  const couponBtn = deal.coupon_code
    ? `<button type="button" class="drawer-secondary-btn" id="drawer-copy-code" data-code="${esc(deal.coupon_code)}">Copy code: ${esc(deal.coupon_code)}</button>`
    : "";

  // Pricing & unit facts
  const pricingFacts = [];
  pricingFacts.push({ k: "Current price", v: priceStr });
  if (deal.list_price != null && deal.price != null && deal.list_price > deal.price) {
    const savedAmt = deal.list_price - deal.price;
    pricingFacts.push({
      k: deal.msrp_verified ? "Verified list price" : "Reference price",
      v: fmtUsd(deal.list_price),
    });
    pricingFacts.push({
      k: "Savings",
      v: `${fmtUsd(savedAmt)}${deal.discount_pct ? ` (${deal.discount_pct}% off)` : ""}`,
    });
  }
  if (deal.unit_price != null && deal.unit_label) {
    pricingFacts.push({
      k: "Unit price",
      v: `${fmtUsd(deal.unit_price)}/${deal.unit_label}${deal.pack_summary ? ` (${deal.pack_summary})` : ""}`,
    });
  } else if (deal.pack_summary) {
    pricingFacts.push({ k: "Pack size", v: deal.pack_summary });
  }
  if (deal.observation_count >= 2 && deal.observed_low != null && deal.observed_high != null) {
    pricingFacts.push({
      k: "Observed range",
      v: `${fmtUsd(deal.observed_low)} - ${fmtUsd(deal.observed_high)}`,
    });
  }

  // Match & details facts
  const detailFacts = [];
  if (deal.match_type) detailFacts.push({ k: "Signal", v: deal.match_type });
  if (state.filters.tab === "trending" && deal.trending_score != null) {
    detailFacts.push({ k: "Trending", v: `${deal.trending_score}/10` });
  } else if (deal.score != null) {
    detailFacts.push({ k: "Conviction", v: `${deal.score}/10` });
  } else if (deal.trending_score != null) {
    detailFacts.push({ k: "Trending", v: `${deal.trending_score}/10` });
  }
  if (deal.upvotes != null && deal.upvotes > 0) {
    detailFacts.push({ k: "Upvotes", v: `+${Number(deal.upvotes).toLocaleString()}` });
  }
  if (deal.giftable) {
    detailFacts.push({ k: "Gift idea", v: deal.gift_for || "Yes" });
  }
  if (deal.category) detailFacts.push({ k: "Category", v: deal.category });
  if (deal.store) detailFacts.push({ k: "Store", v: deal.store });
  if (deal.source && deal.source !== deal.store) detailFacts.push({ k: "Source", v: deal.source });
  if (deal.brand) detailFacts.push({ k: "Brand", v: deal.brand });
  if (deal.posted_at) {
    const ago = timeAgo(deal.posted_at);
    if (ago) detailFacts.push({ k: "Posted", v: ago });
  }
  if (Array.isArray(deal.available_sizes) && deal.available_sizes.length > 0) {
    const cleanSizes = deal.available_sizes.map((s) => String(s ?? "").trim()).filter(Boolean);
    if (cleanSizes.length > 0) {
      detailFacts.push({ k: "In stock", v: cleanSizes.join(", ") });
    }
  }

  const renderFacts = (items) =>
    `<ul class="facts-list">${items
      .map((it) => `<li><span class="fact-k">${esc(it.k)}</span><span class="fact-v">${esc(it.v)}</span></li>`)
      .join("")}</ul>`;

  // Why it matched section
  const drawerReason = getDisplayReason(deal);
  const whyHeading = state.filters.tab === "trending" && deal.trending_reason
    ? "Why it's trending"
    : "Why it matched";
  const whyHtml = `
    <div class="drawer-section">
      <h2>${esc(whyHeading)}</h2>
      ${drawerReason ? `<p class="drawer-prose">${esc(drawerReason)}</p>` : ""}
      ${detailFacts.length ? `<div style="margin-top:${drawerReason ? "14px" : "0"}">${renderFacts(detailFacts)}</div>` : ""}
    </div>`;

  // Community section
  let communityHtml = "";
  if (deal.community && ((deal.community.top_quotes || []).length > 0 || deal.community.count > 0)) {
    const c = deal.community;
    const summaryParts = [];
    if (c.count > 0) summaryParts.push(`${c.count} comment${c.count === 1 ? "" : "s"}`);
    if (c.post_score != null) summaryParts.push(`${c.post_score} post score`);
    const quotes = (c.top_quotes || [])
      .map(
        (q) => `<li class="quote-item">
          <p class="quote-body">&ldquo;${esc(q.body)}&rdquo;</p>
          ${q.score ? `<div class="quote-score">+${Number(q.score)} votes</div>` : ""}
        </li>`
      )
      .join("");
    communityHtml = `<div class="drawer-section">
      <h2>Community signal</h2>
      ${summaryParts.length ? `<p class="drawer-prose">${esc(summaryParts.join(" · "))}</p>` : ""}
      ${quotes ? `<ul class="quotes-list">${quotes}</ul>` : ""}
    </div>`;
  }

  body.innerHTML = `
    ${photoHtml}
    <h2 class="drawer-title">${esc(deal.title)}</h2>
    <div class="drawer-price-line">
      <span class="drawer-price">${esc(priceStr)}</span>
      ${listPriceHtml}
      ${discountHtml}
    </div>
    ${dropNote}
    <div class="drawer-cta-row">
      <a class="drawer-primary-link" id="drawer-visit-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">View at ${esc(deal.store || "store")} &rarr;</a>
      ${couponBtn}
    </div>
    ${buildDrawerFeedbackHtml(deal)}
    <div class="drawer-section">
      <h2>Pricing breakdown</h2>
      ${renderFacts(pricingFacts)}
    </div>
    ${buildPriceHistoryChartHtml(deal)}
    ${whyHtml}
    ${communityHtml}
    <p class="drawer-kbd-hint">Shortcuts: Left/Right to step, U thumbs up, D thumbs down, R report, S save, Esc to close.</p>
  `;

  wireDrawerFeedback(deal);

  // Wire image lightbox click
  const img = document.getElementById("drawer-main-img");
  if (img) {
    img.addEventListener("click", () => openLightbox(deal.image_url, deal.title));
  }

  // Wire copy code button
  const codeBtn = document.getElementById("drawer-copy-code");
  if (codeBtn) {
    codeBtn.addEventListener("click", () => {
      const code = codeBtn.dataset.code || "";
      copyToClipboard(code, `Copied code: ${code}`);
    });
  }

  // Wire visit link
  const visitLink = document.getElementById("drawer-visit-link");
  if (visitLink) {
    visitLink.addEventListener("click", () => markVisited(deal.id));
  }
}

function openLightbox(url, caption) {
  const src = safeHref(url);
  if (src === "#") return;
  const lb = document.getElementById("lightbox");
  const img = document.getElementById("lightbox-img");
  const cap = document.getElementById("lightbox-caption");
  img.src = src;
  img.alt = caption || "";
  cap.textContent = caption || "";
  lb.classList.remove("hidden");
}

function closeLightbox() {
  const lb = document.getElementById("lightbox");
  lb.classList.add("hidden");
  const img = document.getElementById("lightbox-img");
  if (img) img.removeAttribute("src");
}

// ---------------------------------------------------------------------------
// Health View
// ---------------------------------------------------------------------------

function buildSparklineSvg(series) {
  const pts = (series || []).map((s) => (s && s.deals != null ? Number(s.deals) : null)).filter((v) => v != null);
  const w = 96;
  const h = 22;
  if (pts.length < 2) {
    return `<svg class="spark-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><line x1="2" y1="${h / 2}" x2="${w - 2}" y2="${h / 2}" stroke="#cfcfca" stroke-dasharray="2 2"/></svg>`;
  }
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = max - min || 1;
  const coords = pts.map((v, i) => {
    const x = 3 + (i / (pts.length - 1)) * (w - 6);
    const y = h - 3 - ((v - min) / span) * (h - 6);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const lastVal = pts[pts.length - 1];
  const lastCoords = coords[coords.length - 1].split(",");
  const stroke = lastVal === 0 ? "#b91c1c" : "#0f766e";
  return `<svg class="spark-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="14-day deal counts from ${min} to ${max}">
    <polyline fill="none" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" points="${coords.join(" ")}" />
    <circle cx="${lastCoords[0]}" cy="${lastCoords[1]}" r="2.5" fill="${stroke}" />
  </svg>`;
}

function groupReportsBySource(reportsMap) {
  const buckets = new Map();
  for (const [id, raw] of Object.entries(reportsMap || {})) {
    if (!raw || typeof raw !== "object") continue;
    const rec = { ...raw, id: raw.id || id };
    const src = rec.source || rec.store || "Unknown source";
    if (!buckets.has(src)) buckets.set(src, []);
    buckets.get(src).push(rec);
  }
  const groups = [];
  for (const [source, entries] of buckets.entries()) {
    entries.sort((a, b) => {
      const ta = a.at ? Date.parse(a.at) || 0 : 0;
      const tb = b.at ? Date.parse(b.at) || 0 : 0;
      if (tb !== ta) return tb - ta;
      return String(a.id).localeCompare(String(b.id));
    });
    groups.push({ source, entries });
  }
  groups.sort((a, b) => {
    const diff = b.entries.length - a.entries.length;
    return diff !== 0 ? diff : a.source.localeCompare(b.source);
  });
  return groups;
}

function countReportsForScraper(scraperName, reportsMap) {
  const needle = String(scraperName || "").trim().toLowerCase();
  if (!needle) return 0;
  let count = 0;
  for (const rep of Object.values(reportsMap || {})) {
    if (!rep || typeof rep !== "object") continue;
    const src = String(rep.source || "").trim().toLowerCase();
    const store = String(rep.store || "").trim().toLowerCase();
    if (src && src === needle) {
      count += 1;
    } else if (!src && store && (store === needle || needle.startsWith(`${store} `))) {
      count += 1;
    }
  }
  return count;
}

function formatReportsPlainText(groups) {
  const total = groups.reduce((acc, g) => acc + g.entries.length, 0);
  const lines = [`Deal Hunter Reported Issues (${total})`];
  for (const g of groups) {
    lines.push("");
    lines.push(`${g.source} (${g.entries.length})`);
    for (const rep of g.entries) {
      const pricePart = rep.price != null ? ` (${fmtUsd(rep.price)})` : "";
      const notePart = rep.note ? ` - ${rep.note}` : "";
      const urlPart = rep.url ? ` ${rep.url}` : "";
      lines.push(`- [${rep.issue}] ${rep.title || rep.id}${pricePart}${notePart}${urlPart}`);
    }
  }
  return lines.join("\n");
}

function renderHealthReports() {
  const container = document.getElementById("health-reports");
  if (!container) return;
  const groups = groupReportsBySource(state.reports);
  const total = groups.reduce((acc, g) => acc + g.entries.length, 0);
  if (total === 0) {
    container.classList.add("hidden");
    container.innerHTML = "";
    return;
  }

  container.classList.remove("hidden");
  container.classList.add("health-reports-panel");

  const groupsHtml = groups
    .map((g) => {
      const itemsHtml = g.entries
        .map((rep) => {
          const href = safeHref(rep.url);
          const titleHtml = href !== "#"
            ? `<a class="health-report-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(rep.title || rep.id)}</a>`
            : `<span class="health-report-link">${esc(rep.title || rep.id)}</span>`;
          const metaBits = [];
          if (rep.price != null) metaBits.push(fmtUsd(rep.price));
          const sizesStr = formatInStockSizes(rep.available_sizes, 4);
          if (sizesStr) metaBits.push(sizesStr);
          const ago = timeAgo(rep.at);
          if (ago) metaBits.push(ago);
          const metaHtml = metaBits.length
            ? `<span class="health-report-meta">${esc(metaBits.join(" · "))}</span>`
            : "";
          const noteHtml = rep.note ? `<span class="health-report-note">${esc(rep.note)}</span>` : "";

          return `<li class="health-report-item">
            <div class="health-report-main">
              <span class="health-report-issue">${esc(rep.issue)}</span>
              ${titleHtml}
              ${noteHtml}
              ${metaHtml}
            </div>
            <button type="button" class="text-btn" data-action="clear-report" data-id="${esc(rep.id)}">Clear</button>
          </li>`;
        })
        .join("");

      return `<div class="health-report-group">
        <div class="health-report-group-head">${esc(g.source)} (${g.entries.length})</div>
        <ul class="health-report-list">${itemsHtml}</ul>
      </div>`;
    })
    .join("");

  container.innerHTML = `
    <div class="health-section-head">
      <h3>Reported issues (${total})</h3>
      <button type="button" id="copy-reports-btn" class="control-btn">Copy all reports</button>
    </div>
    <div class="health-reports-groups">${groupsHtml}</div>
  `;
}

function renderHealthView() {
  renderHealthReports();
  const data = state.healthData;
  const updatedEl = document.getElementById("health-updated");
  const summaryEl = document.getElementById("health-summary");
  const tbody = document.getElementById("health-tbody");
  const pipeBody = document.getElementById("pipeline-tbody");

  if (!data) {
    summaryEl.innerHTML = "";
    tbody.innerHTML = '<tr><td colspan="8">No health metrics available yet.</td></tr>';
    pipeBody.innerHTML = "";
    return;
  }

  updatedEl.textContent = data.date_pt ? `Updated ${data.date_pt}` : "";
  const s = data.summary || {};

  summaryEl.innerHTML = `
    <div class="health-stat">
      <div class="health-stat-label">Sources healthy</div>
      <div class="health-stat-val">${s.sources_healthy ?? 0} / ${s.sources_total ?? 0}</div>
    </div>
    <div class="health-stat">
      <div class="health-stat-label">Deals scraped</div>
      <div class="health-stat-val">${(s.last_deals_scraped ?? 0).toLocaleString()}</div>
    </div>
    <div class="health-stat">
      <div class="health-stat-label">Curated matches</div>
      <div class="health-stat-val">${(s.last_deals_matched ?? 0).toLocaleString()}</div>
    </div>
    <div class="health-stat">
      <div class="health-stat-label">Last scan time</div>
      <div class="health-stat-val">${esc(fmtDuration(s.last_duration_sec))}</div>
    </div>
  `;

  // Filter & sort scrapers
  let rows = Array.isArray(data.scrapers) ? data.scrapers.slice() : [];
  if (state.healthStatusFilter !== "all") {
    rows = rows.filter((r) => r.status === state.healthStatusFilter);
  }

  const statusOrder = { error: 0, warn: 1, healthy: 2, disabled: 3 };
  const key = state.healthSortKey;
  const dir = state.healthSortAsc ? 1 : -1;

  rows.sort((a, b) => {
    if (key === "name") return a.name.localeCompare(b.name) * dir;
    if (key === "status") {
      const diff = (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9);
      if (diff !== 0) return diff * dir;
      return (b.current_deals || 0) - (a.current_deals || 0);
    }
    const av = a[key] != null ? Number(a[key]) : -Infinity;
    const bv = b[key] != null ? Number(b[key]) : -Infinity;
    return (av - bv) * dir;
  });

  document.querySelectorAll("#health-table .th-sort").forEach((btn) => {
    btn.classList.toggle("is-sorted", btn.dataset.sort === key);
  });

  const statusLabels = {
    healthy: "Healthy",
    warn: "Warn",
    error: "Error",
    disabled: "Disabled",
  };

  tbody.innerHTML = rows.length
    ? rows
        .map((r) => {
          const stCls = `status-${r.status || "healthy"}`;
          const deltaStr = r.delta_pct != null
            ? `<span class="${r.delta_pct >= 0 ? "delta-pos" : "delta-neg"}">${r.delta_pct > 0 ? "+" : ""}${r.delta_pct}%</span>`
            : "-";
          const note = r.last_error || (r.silent_days > 0 ? `${r.silent_days}d quiet` : "");
          const repCount = countReportsForScraper(r.name, state.reports);
          const repBadge = repCount > 0
            ? `<span class="health-report-count">${repCount} report${repCount === 1 ? "" : "s"}</span>`
            : "";
          return `<tr>
            <td><strong>${esc(r.name)}</strong>${repBadge}</td>
            <td><span class="status-cell ${stCls}">${esc(statusLabels[r.status] || r.status)}</span></td>
            <td class="num">${(r.current_deals ?? 0).toLocaleString()}</td>
            <td class="num">${r.median_7d != null ? r.median_7d.toLocaleString() : "-"}</td>
            <td class="num">${deltaStr}</td>
            <td>${buildSparklineSvg(r.series_14d)}</td>
            <td class="num">${esc(fmtMs(r.last_ms))}</td>
            <td class="health-note">${esc(note)}</td>
          </tr>`;
        })
        .join("")
    : '<tr><td colspan="8">No sources match this status filter.</td></tr>';

  // Recent scan log (newest first)
  const pipeRows = Array.isArray(data.pipeline_14d) ? data.pipeline_14d.slice().reverse() : [];
  pipeBody.innerHTML = pipeRows
    .map(
      (p) => `<tr>
        <td>${esc(p.date)}</td>
        <td class="num">${p.healthy_scrapers}/${p.total_scrapers}</td>
        <td class="num">${(p.scraped ?? 0).toLocaleString()}</td>
        <td class="num">${(p.matched ?? 0).toLocaleString()}</td>
        <td class="num">${esc(fmtDuration(p.duration_sec))}</td>
        <td class="num">${p.api_errors ?? 0}</td>
      </tr>`
    )
    .join("");
}

// ---------------------------------------------------------------------------
// Mutations (Save, Hide, Visited)
// ---------------------------------------------------------------------------

function toggleSave(id) {
  if (!id) return;
  let added = false;
  if (state.saved.has(id)) {
    state.saved.delete(id);
    showToast("Removed from saved");
  } else {
    state.saved.add(id);
    state.hidden.delete(id);
    added = true;
    showToast("Saved");
  }
  persistSet(STORAGE_SAVED, state.saved);
  persistSet(STORAGE_HIDDEN, state.hidden);
  mutateSharedState({ field: "saved", id, add: added });
  applyFilters();
  if (state.drawerId === id) {
    updateDrawerHeaderButtons();
    const deal = state.dealById.get(id);
    if (deal) refreshDrawerFeedback(deal);
  }
}

function toggleHide(id) {
  if (!id) return;
  let added = false;
  if (state.hidden.has(id)) {
    state.hidden.delete(id);
    showToast("Restored deal");
  } else {
    state.hidden.add(id);
    state.saved.delete(id);
    added = true;
    showToast("Deal hidden");
    if (state.drawerId === id && !state.filters.showHidden) {
      closeDrawer();
    }
  }
  persistSet(STORAGE_HIDDEN, state.hidden);
  persistSet(STORAGE_SAVED, state.saved);
  mutateSharedState({ field: "hidden", id, add: added });
  applyFilters();
  if (state.drawerId === id) {
    updateDrawerHeaderButtons();
    const deal = state.dealById.get(id);
    if (deal) refreshDrawerFeedback(deal);
  }
}

function buildVoteEntry(deal, vote, prev = null, overrides = {}) {
  const sameDir = prev && prev.vote === vote;
  const reason = overrides.reason !== undefined
    ? sanitizeVoteText(overrides.reason, 48)
    : (sameDir ? sanitizeVoteText(prev.reason, 48) : "");
  const note = overrides.note !== undefined
    ? sanitizeVoteText(overrides.note, 200)
    : (sameDir ? sanitizeVoteText(prev.note, 200) : "");
  const url = safeHref(deal?.url || prev?.url || "");
  return {
    vote,
    reason,
    note,
    title: sanitizeVoteText(deal?.title || prev?.title || "", 140),
    store: sanitizeVoteText(deal?.store || prev?.store || "", 40),
    brand: sanitizeVoteText(deal?.brand || prev?.brand || "", 40),
    category: sanitizeVoteText(deal?.category || prev?.category || "", 40),
    price: deal?.price != null && Number.isFinite(Number(deal.price)) ? Number(deal.price) : (prev?.price ?? null),
    list_price: deal?.list_price != null && Number.isFinite(Number(deal.list_price)) ? Number(deal.list_price) : (prev?.list_price ?? null),
    discount_pct: deal?.discount_pct != null && Number.isFinite(Number(deal.discount_pct)) ? Number(deal.discount_pct) : (prev?.discount_pct ?? null),
    url: url === "#" ? "" : url,
    at: new Date().toISOString(),
  };
}

function setDealVote(id, direction, opts = {}) {
  if (!id || (direction !== "up" && direction !== "down")) return;
  const { toggle = true, expandReasons = true, toastMsg = null } = opts;
  const deal = state.dealById.get(id) || null;
  const prev = state.votes[id] || null;

  if (toggle && prev && prev.vote === direction) {
    delete state.votes[id];
    state.expandedReasonIds.delete(id);
    persistVotes();
    mutateSharedState({ field: "vote", id, entry: null });
    showToast(toastMsg || "Rating cleared");
  } else {
    const entry = buildVoteEntry(deal, direction, prev);
    state.votes[id] = entry;
    if (expandReasons) state.expandedReasonIds.add(id);
    persistVotes();
    mutateSharedState({ field: "vote", id, entry });
    showToast(toastMsg || (direction === "up" ? "Thumbs up saved" : "Thumbs down saved"));
  }

  applyFilters();
  if (state.drawerId === id && deal) {
    refreshDrawerFeedback(deal);
  }
}

function setDealVoteReason(id, reason) {
  if (!id) return;
  const prev = state.votes[id];
  if (!prev) return;
  const deal = state.dealById.get(id) || null;
  const cleanReason = sanitizeVoteText(reason, 48);
  const nextReason = prev.reason === cleanReason ? "" : cleanReason;
  const entry = buildVoteEntry(deal, prev.vote, prev, { reason: nextReason });
  state.votes[id] = entry;
  persistVotes();
  mutateSharedState({ field: "vote", id, entry });

  if (!nextReason) {
    showToast("Reason cleared");
  } else if (nextReason.toLowerCase() === "mute brand" && entry.brand) {
    showToast(`Muted brand: ${entry.brand}`);
  } else {
    showToast(`Tagged: ${nextReason}`);
  }

  applyFilters();
  if (state.drawerId === id && deal) {
    refreshDrawerFeedback(deal);
  }
}

function setDealVoteNote(id, rawNote) {
  if (!id) return;
  const prev = state.votes[id];
  if (!prev) return;
  const cleanNote = sanitizeVoteText(rawNote, 200);
  if (cleanNote === (prev.note || "")) return;
  const deal = state.dealById.get(id) || null;
  const entry = buildVoteEntry(deal, prev.vote, prev, { note: cleanNote });
  state.votes[id] = entry;
  persistVotes();
  mutateSharedState({ field: "vote", id, entry });
  showToast(cleanNote ? "Note saved" : "Note cleared");
  updateHeaderCounts();
}

function toggleReasonStrip(id) {
  if (!id || !state.votes[id]) return;
  if (state.expandedReasonIds.has(id)) {
    state.expandedReasonIds.delete(id);
  } else {
    state.expandedReasonIds.add(id);
  }
  renderDealsFeed();
}

function buildReportEntry(deal, issue, prev = null, overrides = {}) {
  const note = overrides.note !== undefined
    ? sanitizeVoteText(overrides.note, 400)
    : sanitizeVoteText(prev?.note || "", 400);
  const cleanIssue = sanitizeVoteText(issue || prev?.issue || (note ? "Other" : ""), 64);
  const url = safeHref(deal?.url || prev?.url || "");
  const sizes = Array.isArray(deal?.available_sizes)
    ? normalizeSizesList(deal.available_sizes)
    : normalizeSizesList(prev?.available_sizes);
  return {
    id: String(deal?.id || prev?.id || "").trim().slice(0, 80),
    url: url === "#" ? "" : url,
    title: sanitizeVoteText(deal?.title || prev?.title || "", 140),
    source: sanitizeVoteText(deal?.source || prev?.source || deal?.store || prev?.store || "", 64),
    store: sanitizeVoteText(deal?.store || prev?.store || "", 40),
    kind: typeof (deal?.kind || prev?.kind) === "string" ? String(deal?.kind || prev?.kind).trim().slice(0, 24) : "",
    price: deal?.price != null && Number.isFinite(Number(deal.price)) ? Number(deal.price) : (prev?.price ?? null),
    list_price: deal?.list_price != null && Number.isFinite(Number(deal.list_price)) ? Number(deal.list_price) : (prev?.list_price ?? null),
    available_sizes: sizes,
    issue: cleanIssue,
    note,
    at: new Date().toISOString(),
  };
}

function getDraftReportNote(id) {
  if (!id || typeof document === "undefined") return null;
  const inputs = document.querySelectorAll(".report-note-input");
  for (const inp of inputs) {
    if (inp.dataset && inp.dataset.reportNoteId === id) {
      const val = String(inp.value || "").trim();
      if (val) return val;
    }
  }
  return null;
}

function toggleReportPanel(id) {
  if (!id) return;
  if (state.expandedReportIds.has(id)) {
    state.expandedReportIds.delete(id);
  } else {
    state.expandedReportIds.add(id);
  }
  if (state.filters.tab !== "health") {
    renderDealsFeed();
  }
  if (state.drawerId === id) {
    const deal = state.dealById.get(id);
    if (deal) refreshDrawerFeedback(deal);
  }
}

function setDealReport(id, issue, opts = {}) {
  if (!id) return;
  const cleanIssue = sanitizeVoteText(issue, 64);
  if (!cleanIssue) return;
  const { toastMsg = null, expand = true } = opts;
  const deal = state.dealById.get(id) || null;
  const prev = state.reports[id] || null;
  const draftNote = opts.note !== undefined ? opts.note : getDraftReportNote(id);
  const overrides = draftNote != null ? { note: draftNote } : {};
  const entry = buildReportEntry(deal || { id }, cleanIssue, prev, overrides);
  if (!entry.id) entry.id = id;
  state.reports[id] = entry;
  if (expand) state.expandedReportIds.add(id);
  persistReports();
  mutateSharedState({ field: "report", id, entry });
  showToast(toastMsg || `Reported: ${cleanIssue}`);
  applyFilters();
  if (state.drawerId === id && deal) {
    refreshDrawerFeedback(deal);
  }
}

function setDealReportNote(id, rawNote) {
  if (!id) return;
  const prev = state.reports[id] || null;
  const cleanNote = sanitizeVoteText(rawNote, 400);
  if (!prev) {
    if (!cleanNote) return;
    const deal = state.dealById.get(id) || null;
    const entry = buildReportEntry(deal || { id }, "Other", null, { note: cleanNote });
    if (!entry.id) entry.id = id;
    state.reports[id] = entry;
    state.expandedReportIds.add(id);
    persistReports();
    mutateSharedState({ field: "report", id, entry });
    showToast("Report saved");
    applyFilters();
    if (state.drawerId === id && deal) {
      refreshDrawerFeedback(deal);
    }
    return;
  }
  if (cleanNote === (prev.note || "")) return;
  const deal = state.dealById.get(id) || null;
  const entry = buildReportEntry(deal || { id }, prev.issue || "Other", prev, { note: cleanNote });
  if (!entry.id) entry.id = id;
  state.reports[id] = entry;
  persistReports();
  mutateSharedState({ field: "report", id, entry });
  showToast(cleanNote ? "Report note saved" : "Report note cleared");
  updateHeaderCounts();
  if (state.drawerId === id && deal) {
    refreshDrawerFeedback(deal);
  }
  if (state.filters.tab === "health") {
    renderHealthView();
  }
}

function clearDealReport(id) {
  if (!id || !state.reports[id]) return;
  delete state.reports[id];
  state.expandedReportIds.delete(id);
  persistReports();
  mutateSharedState({ field: "report", id, entry: null });
  showToast("Report cleared");
  applyFilters();
  if (state.drawerId === id) {
    const deal = state.dealById.get(id);
    if (deal) refreshDrawerFeedback(deal);
  }
}

function markVisited(id) {
  if (!id || state.visited.has(id)) return;
  state.visited.add(id);
  persistSet(STORAGE_VISITED, state.visited);
  updateHeaderCounts();
}

function copyToClipboard(text, successMsg) {
  if (!text) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(
      () => showToast(successMsg),
      () => fallbackCopy(text, successMsg)
    );
  } else {
    fallbackCopy(text, successMsg);
  }
}

function fallbackCopy(text, successMsg) {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand("copy");
    showToast(successMsg);
  } catch {
    showToast("Could not copy");
  }
  ta.remove();
}

// ---------------------------------------------------------------------------
// Popover & Controls wiring
// ---------------------------------------------------------------------------

function closePopover() {
  const pop = document.getElementById("filters-popover");
  const btn = document.getElementById("filters-btn");
  if (pop) pop.classList.add("hidden");
  if (btn) btn.setAttribute("aria-expanded", "false");
}

function syncFilterControlsFromState() {
  const f = state.filters;
  const setVal = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.value = String(v);
  };
  const setCheck = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.checked = Boolean(v);
  };

  setVal("search-input", f.search);
  setVal("category-select", f.category);
  setVal("store-select", f.store);
  setVal("min-discount-select", f.minDiscount);
  setVal("max-price-select", f.maxPrice);
  setVal("sort-select", f.sort);
  setVal("rating-select", f.rating || "all");
  setCheck("filter-verified-msrp", f.verifiedMsrpOnly);
  setCheck("filter-community", f.hasCommunityOnly);
  setCheck("filter-giftable", f.giftableOnly);
  setCheck("filter-hide-downvoted", f.hideDownvoted);
  setCheck("filter-hide-reported", f.hideReported);
  setCheck("filter-show-hidden", f.showHidden);
}

function populateSelectOptions() {
  const catSel = document.getElementById("category-select");
  const storeSel = document.getElementById("store-select");
  if (!catSel || !storeSel || !state.dealsData) return;

  const cats = Array.isArray(state.dealsData.categories) ? state.dealsData.categories : [];
  catSel.innerHTML =
    '<option value="all">All categories</option>' +
    cats.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");

  const stores = Array.isArray(state.dealsData.sources) ? state.dealsData.sources : [];
  storeSel.innerHTML =
    '<option value="all">All stores</option>' +
    stores.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join("");

  // Reset stored filter if category/store disappeared in new scan
  if (state.filters.category !== "all" && !cats.includes(state.filters.category)) {
    state.filters.category = "all";
  }
  if (state.filters.store !== "all" && !stores.includes(state.filters.store)) {
    state.filters.store = "all";
  }
  syncFilterControlsFromState();
}

function resetFilters() {
  const keepTab = state.filters.tab === "health" ? "picks" : state.filters.tab;
  const keepLayout = state.filters.layout;
  state.filters = {
    ...DEFAULT_FILTERS,
    tab: keepTab,
    layout: keepLayout,
  };
  persistFilters();
  syncFilterControlsFromState();
  applyFilters();
}

const VALID_TABS = new Set(["picks", "trending", "staples", "all", "health"]);

function setTab(tab) {
  if (!VALID_TABS.has(tab)) return;
  const prevTab = state.filters.tab;
  state.filters.tab = tab;
  if (prevTab === "trending" && tab !== "trending" && state.filters.giftableOnly) {
    state.filters.giftableOnly = false;
  }
  if (tab === "health") {
    state.filters.savedOnly = false;
    closeDrawer();
    if (window.location.hash !== "#health") {
      history.replaceState(null, "", "#health");
    }
  } else if (window.location.hash === "#health" || /(?:^|[#&])tab=/i.test(window.location.hash)) {
    const bucket = extractBucketFromHash(window.location.hash);
    cleanVoteHash(bucket);
  }
  persistFilters();
  syncFilterControlsFromState();
  applyFilters();
}

function wireEvents() {
  // Search input
  const searchEl = document.getElementById("search-input");
  searchEl.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.filters.search = searchEl.value;
      if (state.filters.tab === "health") setTab("all");
      else applyFilters();
    }, 120);
  });

  // Tabs
  document.getElementById("tab-control").addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-item[data-tab]");
    if (!btn) return;
    state.filters.savedOnly = false;
    setTab(btn.dataset.tab);
  });

  // Layout toggle
  document.getElementById("layout-toggle").addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-item[data-layout]");
    if (!btn) return;
    state.filters.layout = btn.dataset.layout;
    persistFilters();
    if (state.filters.tab === "health") setTab("picks");
    else {
      updateHeaderCounts();
      renderDealsFeed();
    }
  });

  // Quick toggles
  document.getElementById("drops-only-btn").addEventListener("click", () => {
    state.filters.dropsOnly = !state.filters.dropsOnly;
    if (state.filters.tab === "health") state.filters.tab = "picks";
    persistFilters();
    applyFilters();
  });

  document.getElementById("unseen-only-btn").addEventListener("click", () => {
    state.filters.unseenOnly = !state.filters.unseenOnly;
    if (state.filters.tab === "health") state.filters.tab = "picks";
    persistFilters();
    applyFilters();
  });

  document.getElementById("saved-btn").addEventListener("click", () => {
    state.filters.savedOnly = !state.filters.savedOnly;
    if (state.filters.tab === "health") state.filters.tab = "picks";
    persistFilters();
    applyFilters();
  });

  // Filters popover
  const filtersBtn = document.getElementById("filters-btn");
  const popover = document.getElementById("filters-popover");
  filtersBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const isHidden = popover.classList.contains("hidden");
    popover.classList.toggle("hidden", !isHidden);
    filtersBtn.setAttribute("aria-expanded", String(isHidden));
  });
  popover.addEventListener("click", (e) => e.stopPropagation());
  document.addEventListener("click", closePopover);
  document.getElementById("close-filters-btn").addEventListener("click", closePopover);

  // Popover controls
  document.getElementById("category-select").addEventListener("change", (e) => {
    state.filters.category = e.target.value;
    persistFilters();
    applyFilters();
  });
  document.getElementById("store-select").addEventListener("change", (e) => {
    state.filters.store = e.target.value;
    persistFilters();
    applyFilters();
  });
  document.getElementById("min-discount-select").addEventListener("change", (e) => {
    state.filters.minDiscount = Number(e.target.value) || 0;
    persistFilters();
    applyFilters();
  });
  document.getElementById("max-price-select").addEventListener("change", (e) => {
    state.filters.maxPrice = Number(e.target.value) || 0;
    persistFilters();
    applyFilters();
  });
  document.getElementById("sort-select").addEventListener("change", (e) => {
    state.filters.sort = e.target.value;
    persistFilters();
    applyFilters();
  });
  document.getElementById("rating-select").addEventListener("change", (e) => {
    state.filters.rating = e.target.value;
    persistFilters();
    applyFilters();
  });
  document.getElementById("filter-verified-msrp").addEventListener("change", (e) => {
    state.filters.verifiedMsrpOnly = e.target.checked;
    persistFilters();
    applyFilters();
  });
  document.getElementById("filter-community").addEventListener("change", (e) => {
    state.filters.hasCommunityOnly = e.target.checked;
    persistFilters();
    applyFilters();
  });
  document.getElementById("filter-giftable").addEventListener("change", (e) => {
    state.filters.giftableOnly = e.target.checked;
    persistFilters();
    applyFilters();
  });
  document.getElementById("filter-hide-downvoted").addEventListener("change", (e) => {
    state.filters.hideDownvoted = e.target.checked;
    persistFilters();
    applyFilters();
  });
  document.getElementById("filter-hide-reported").addEventListener("change", (e) => {
    state.filters.hideReported = e.target.checked;
    persistFilters();
    applyFilters();
  });
  document.getElementById("filter-show-hidden").addEventListener("change", (e) => {
    state.filters.showHidden = e.target.checked;
    persistFilters();
    applyFilters();
  });

  // Inline Gifts only toggle (Trending tab)
  const giftsOnlyBtn = document.getElementById("gifts-only-btn");
  if (giftsOnlyBtn) {
    giftsOnlyBtn.addEventListener("click", () => {
      state.filters.giftableOnly = !state.filters.giftableOnly;
      persistFilters();
      syncFilterControlsFromState();
      applyFilters();
    });
  }

  // Compact feedback summary/status quick filter
  const fbStatusBtn = document.getElementById("feedback-status-btn");
  if (fbStatusBtn) {
    fbStatusBtn.addEventListener("click", () => {
      const upN = Object.values(state.votes).filter((v) => v?.vote === "up").length;
      const downN = Object.values(state.votes).filter((v) => v?.vote === "down").length;
      const repN = Object.keys(state.reports).length;
      const cycle = [];
      if (upN > 0) cycle.push("up");
      if (downN > 0) cycle.push("down");
      if (repN > 0) cycle.push("reported");
      if (!cycle.length) {
        pullSharedState(false);
        return;
      }
      const curIdx = cycle.indexOf(state.filters.rating);
      state.filters.rating = curIdx >= 0 && curIdx < cycle.length - 1
        ? cycle[curIdx + 1]
        : (curIdx === cycle.length - 1 ? "all" : cycle[0]);
      if (state.filters.tab === "health") state.filters.tab = "all";
      persistFilters();
      syncFilterControlsFromState();
      applyFilters();
    });
  }

  document.getElementById("reset-filters-btn").addEventListener("click", () => {
    resetFilters();
    closePopover();
  });
  document.getElementById("inline-reset-btn").addEventListener("click", resetFilters);
  document.getElementById("empty-reset-btn").addEventListener("click", resetFilters);

  // Copy saved links
  document.getElementById("copy-saved-btn").addEventListener("click", () => {
    const savedDeals = state.deals.filter((d) => state.saved.has(d.id));
    if (!savedDeals.length) return;
    const lines = savedDeals.map((d) => `${d.title} (${d.price != null ? fmtUsd(d.price) : "See deal"}) - ${d.url}`);
    copyToClipboard(lines.join("\n"), `Copied ${savedDeals.length} saved link${savedDeals.length === 1 ? "" : "s"}`);
  });

  // Delegated card & list clicks
  const handleFeedClick = (e) => {
    const actionBtn = e.target.closest("button[data-action]");
    if (actionBtn) {
      e.stopPropagation();
      const id = actionBtn.dataset.id;
      const act = actionBtn.dataset.action;
      if (act === "save") toggleSave(id);
      else if (act === "hide") toggleHide(id);
      else if (act === "vote-up") setDealVote(id, "up");
      else if (act === "vote-down") setDealVote(id, "down");
      else if (act === "vote-reason") setDealVoteReason(id, actionBtn.dataset.reason || "");
      else if (act === "toggle-reasons") toggleReasonStrip(id);
      else if (act === "toggle-report") toggleReportPanel(id);
      else if (act === "report-issue") setDealReport(id, actionBtn.dataset.issue || "");
      else if (act === "submit-report-note") {
        const panel = actionBtn.closest(".report-panel");
        const inp = panel ? panel.querySelector(".report-note-input") : null;
        setDealReportNote(id, inp ? inp.value : "");
      }
      else if (act === "clear-report") clearDealReport(id);
      return;
    }
    if (e.target.closest(".report-panel, input, textarea, select")) {
      e.stopPropagation();
      return;
    }
    const itemEl = e.target.closest("[data-id]");
    if (itemEl) {
      openDrawer(itemEl.dataset.id);
    }
  };
  const handleFeedKey = (e) => {
    const noteInput = e.target.closest(".report-note-input");
    if (noteInput) {
      if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        setDealReportNote(noteInput.dataset.reportNoteId || "", noteInput.value);
        noteInput.blur();
      }
      return;
    }
    if (e.key !== "Enter" && e.key !== " ") return;
    if (e.target.closest("button[data-action], .report-panel, input, textarea, select")) return;
    const itemEl = e.target.closest("[data-id]");
    if (itemEl) {
      e.preventDefault();
      openDrawer(itemEl.dataset.id);
    }
  };
  const handleFeedFocusOut = (e) => {
    const noteInput = e.target.closest(".report-note-input");
    if (!noteInput) return;
    const panel = noteInput.closest(".report-panel");
    if (panel && e.relatedTarget && panel.contains(e.relatedTarget)) return;
    setDealReportNote(noteInput.dataset.reportNoteId || "", noteInput.value);
  };

  const cardsGrid = document.getElementById("cards-grid");
  const dealsList = document.getElementById("deals-list");
  cardsGrid.addEventListener("click", handleFeedClick);
  cardsGrid.addEventListener("keydown", handleFeedKey);
  cardsGrid.addEventListener("focusout", handleFeedFocusOut);
  dealsList.addEventListener("click", handleFeedClick);
  dealsList.addEventListener("keydown", handleFeedKey);
  dealsList.addEventListener("focusout", handleFeedFocusOut);

  // Health tab reported issues actions
  const healthReportsEl = document.getElementById("health-reports");
  if (healthReportsEl) {
    healthReportsEl.addEventListener("click", (e) => {
      const copyBtn = e.target.closest("#copy-reports-btn");
      if (copyBtn) {
        const groups = groupReportsBySource(state.reports);
        const total = groups.reduce((acc, g) => acc + g.entries.length, 0);
        if (total > 0) {
          copyToClipboard(formatReportsPlainText(groups), `Copied ${total} report${total === 1 ? "" : "s"}`);
        }
        return;
      }
      const clearBtn = e.target.closest("button[data-action='clear-report']");
      if (clearBtn) {
        clearDealReport(clearBtn.dataset.id);
      }
    });
  }

  // Drawer controls
  document.getElementById("drawer-close").addEventListener("click", closeDrawer);
  document.getElementById("drawer-backdrop").addEventListener("click", closeDrawer);
  document.getElementById("drawer-prev").addEventListener("click", () => stepDrawer(-1));
  document.getElementById("drawer-next").addEventListener("click", () => stepDrawer(1));
  document.getElementById("drawer-save").addEventListener("click", () => toggleSave(state.drawerId));
  document.getElementById("drawer-hide").addEventListener("click", () => toggleHide(state.drawerId));

  // Lightbox controls
  document.getElementById("lightbox-close").addEventListener("click", closeLightbox);
  document.getElementById("lightbox").addEventListener("click", (e) => {
    if (e.target.id === "lightbox" || e.target.classList.contains("lightbox-stage")) {
      closeLightbox();
    }
  });

  // Health table sorting & status filter
  document.getElementById("health-table").addEventListener("click", (e) => {
    const btn = e.target.closest(".th-sort");
    if (!btn) return;
    const key = btn.dataset.sort;
    if (state.healthSortKey === key) {
      state.healthSortAsc = !state.healthSortAsc;
    } else {
      state.healthSortKey = key;
      state.healthSortAsc = key === "name" || key === "status";
    }
    renderHealthView();
  });
  document.getElementById("health-status-filter").addEventListener("change", (e) => {
    state.healthStatusFilter = e.target.value;
    renderHealthView();
  });

  // Keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    const inField = ["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement?.tagName);
    if (e.key === "Escape") {
      if (!document.getElementById("lightbox").classList.contains("hidden")) {
        closeLightbox();
      } else if (state.drawerId) {
        closeDrawer();
      } else {
        closePopover();
      }
      return;
    }
    if (inField) return;
    if (e.key === "/") {
      e.preventDefault();
      searchEl.focus();
      return;
    }
    if (state.drawerId) {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        stepDrawer(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        stepDrawer(1);
      } else if (e.key === "u" || e.key === "U") {
        e.preventDefault();
        setDealVote(state.drawerId, "up");
      } else if (e.key === "d" || e.key === "D") {
        e.preventDefault();
        setDealVote(state.drawerId, "down");
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        toggleReportPanel(state.drawerId);
      } else if (e.key === "s" || e.key === "S") {
        e.preventDefault();
        toggleSave(state.drawerId);
      }
    }
  });

  // Cross-device sync on focus / tab return / reconnect
  window.addEventListener("focus", () => pullSharedState(false));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") pullSharedState(false);
  });
  window.addEventListener("online", () => pullSharedState(false));

  // Hash navigation (#health, #tab=trending[&gifts=1], #vote=up|down&id=..., and #report=1|oos&id=...)
  window.addEventListener("hashchange", () => {
    const reportLink = parseHashReport(window.location.hash);
    if (reportLink) {
      applyHashReportDeepLink(reportLink);
      return;
    }
    const voteLink = parseHashVote(window.location.hash);
    if (voteLink) {
      applyHashVoteDeepLink(voteLink);
      return;
    }
    const tabLink = parseHashTab(window.location.hash);
    if (tabLink) {
      state.filters.savedOnly = false;
      if (tabLink.gifts !== null) {
        state.filters.giftableOnly = tabLink.gifts;
        syncFilterControlsFromState();
      }
      if (state.filters.tab !== tabLink.tab) {
        state.filters.tab = tabLink.tab;
        if (tabLink.tab === "health") closeDrawer();
      }
      persistFilters();
      applyFilters();
    }
  });
}

// ---------------------------------------------------------------------------
// Email deep-link tab, vote & report handlers
// ---------------------------------------------------------------------------

function parseHashTab(hashStr) {
  const raw = String(hashStr || "").replace(/^#/, "").replace(/&amp;/gi, "&");
  if (!raw) return null;
  if (raw.toLowerCase() === "health") return { tab: "health", gifts: null };
  if (!raw.toLowerCase().includes("tab=")) return null;
  const params = new URLSearchParams(raw);
  const tab = String(params.get("tab") || "").trim().toLowerCase();
  if (!VALID_TABS.has(tab)) return null;
  const giftsParam = params.get("gifts");
  let gifts = null;
  if (giftsParam === "1" || giftsParam === "true") gifts = true;
  else if (giftsParam === "0" || giftsParam === "false") gifts = false;
  return { tab, gifts };
}

function parseHashReport(hashStr) {
  const raw = String(hashStr || "").replace(/^#/, "").replace(/&amp;/gi, "&");
  if (!raw || !raw.includes("report=")) return null;
  const params = new URLSearchParams(raw);
  const rep = String(params.get("report") || "").trim();
  const id = params.get("id");
  if (!rep || !id || !/^[a-zA-Z0-9_-]{3,80}$/.test(id)) {
    return null;
  }
  const repLower = rep.toLowerCase();
  let issue = null;
  if (repLower === "1" || repLower === "true") {
    issue = null;
  } else if (REPORT_ISSUE_SLUGS[repLower]) {
    issue = REPORT_ISSUE_SLUGS[repLower];
  } else {
    const exact = REPORT_ISSUES.find((x) => x.toLowerCase() === repLower);
    if (!exact) return null;
    issue = exact;
  }
  const bucket = extractBucketFromHash(hashStr);
  return { id, issue, bucket };
}

function applyHashReportDeepLink(reportLink) {
  if (!reportLink) return;
  const deal = state.dealById.get(reportLink.id);
  if (deal) {
    if (state.filters.tab === "health") {
      state.filters.tab = deal.kind === "trending" ? "trending" : (deal.kind === "catalog" ? "all" : "picks");
      persistFilters();
    }
    state.expandedReportIds.add(deal.id);
    if (reportLink.issue) {
      setDealReport(deal.id, reportLink.issue, {
        expand: true,
        toastMsg: `Reported: ${reportLink.issue}`,
      });
    } else {
      applyFilters();
    }
    openDrawer(deal.id);
  } else {
    showToast("Deal not in current scan");
  }
  cleanVoteHash(reportLink.bucket);
}

function parseHashVote(hashStr) {
  const raw = String(hashStr || "").replace(/^#/, "").replace(/&amp;/gi, "&");
  if (!raw || !raw.includes("vote=")) return null;
  const params = new URLSearchParams(raw);
  const vote = params.get("vote");
  const id = params.get("id");
  if ((vote !== "up" && vote !== "down") || !id || !/^[a-zA-Z0-9_-]{3,80}$/.test(id)) {
    return null;
  }
  const bucket = extractBucketFromHash(hashStr);
  return { vote, id, bucket };
}

function cleanVoteHash(preserveBucket = null) {
  try {
    const cleanUrl = preserveBucket
      ? `${window.location.pathname}${window.location.search}#bucket=${encodeURIComponent(preserveBucket)}`
      : `${window.location.pathname}${window.location.search}`;
    history.replaceState(null, "", cleanUrl);
  } catch {}
}

function applyHashVoteDeepLink(voteLink) {
  if (!voteLink) return;
  const deal = state.dealById.get(voteLink.id);
  if (deal) {
    if (state.filters.tab === "health") {
      state.filters.tab = deal.kind === "trending" ? "trending" : (deal.kind === "catalog" ? "all" : "picks");
      persistFilters();
    }
    const toastMsg = voteLink.vote === "up"
      ? "Thumbs up saved - future scans will learn from this"
      : "Thumbs down saved - click a reason below if you want";
    setDealVote(deal.id, voteLink.vote, { toggle: false, expandReasons: true, toastMsg });
    openDrawer(deal.id);
  } else {
    showToast("Deal not in current scan");
  }
  cleanVoteHash(voteLink.bucket);
}

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------

async function init() {
  const pendingHashVote = parseHashVote(window.location.hash);
  const pendingHashReport = parseHashReport(window.location.hash);
  const pendingHashTab = parseHashTab(window.location.hash);
  wireEvents();
  if (!VALID_TABS.has(state.filters.tab)) {
    state.filters.tab = "picks";
  }
  if (pendingHashTab) {
    state.filters.tab = pendingHashTab.tab;
    state.filters.savedOnly = false;
    if (pendingHashTab.gifts !== null) {
      state.filters.giftableOnly = pendingHashTab.gifts;
    }
  }

  const ts = Date.now();
  try {
    const [dealsRes, healthRes] = await Promise.all([
      fetch(`data/deals.json?t=${ts}`, { cache: "no-store" }),
      fetch(`data/health.json?t=${ts}`, { cache: "no-store" }).catch(() => null),
    ]);

    if (!dealsRes.ok) throw new Error(`HTTP ${dealsRes.status}`);
    state.dealsData = await dealsRes.json();
    state.deals = Array.isArray(state.dealsData.deals) ? state.dealsData.deals : [];
    state.dealById = new Map(state.deals.map((d) => [d.id, d]));

    if (healthRes && healthRes.ok) {
      state.healthData = await healthRes.json();
    }

    // If default tab is picks but there are 0 picks and >0 catalog deals, fall back cleanly to all
    if (state.filters.tab === "picks" && !state.deals.some((d) => d.kind === "pick" || d.kind === "staple") && state.deals.length > 0) {
      state.filters.tab = "all";
    }

    populateSelectOptions();
    applyFilters();

    await pullSharedState(true);
    if (pendingHashReport) {
      applyHashReportDeepLink(pendingHashReport);
    } else if (pendingHashVote) {
      applyHashVoteDeepLink(pendingHashVote);
    }
  } catch (err) {
    const summaryEl = document.getElementById("result-summary");
    if (summaryEl) summaryEl.textContent = "Unable to load deal data.";
    const emptyEl = document.getElementById("empty-state");
    const emptyTitle = document.getElementById("empty-title");
    if (emptyTitle) emptyTitle.textContent = "Could not load data/deals.json. Run a scan or serve over HTTP.";
    if (emptyEl) emptyEl.classList.remove("hidden");
  }
}

document.addEventListener("DOMContentLoaded", init);
