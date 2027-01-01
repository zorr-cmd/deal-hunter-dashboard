/* Deal Hunter - Gallery-white editorial deal workspace */

const STORAGE_SAVED = "dh_saved_v1";
const STORAGE_SAVED_META = "dh_saved_meta_v1";
const STORAGE_HIDDEN = "dh_hidden_v1";
const STORAGE_VISITED = "dh_visited_v1";
const STORAGE_SEEN = "dh_seen_v1";
const STORAGE_FILTERS = "dh_filters_v1";
const STORAGE_VOTES = "dh_votes_v1";
const STORAGE_REPORTS = "dh_reports_v1";
const STORAGE_WATCHLIST = "dh_watchlist_v1";
const STORAGE_UNMUTED_BRANDS = "dh_unmuted_brands_v1";
const STORAGE_PENDING_OPS = "dh_pending_ops_v1";
const STORAGE_SHARED_BUCKET = "dh_shared_bucket";
const STORAGE_SHARED_UPDATED_AT = "dh_shared_updated_at_v1";
const DEFAULT_SHARED_BUCKET = "dh_fb_1a90479c7650f5a4b10c65d2";
const MAX_SAVED_META_ENTRIES = 120;
const MAX_WATCHLIST_ENTRIES = 100;
const MAX_SEEN_ENTRIES = 2500;
const SEEN_DWELL_MS = 900;
const LAST_DAY_MS = 24 * 60 * 60 * 1000;
const SEEN_SYNC_DEBOUNCE_MS = 2500;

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

const SEARCH_SYNONYMS = {
  skincare: ["skincare", "beauty", "serum", "moisturizer", "cream", "sunscreen", "cleanser", "toner", "retinol", "mask", "lotion", "spf", "hyaluron"],
  beauty: ["beauty", "skincare", "serum", "moisturizer", "cleanser", "cosmetics", "makeup"],
  headphones: ["headphones", "headphone", "audio", "earbuds", "earbud", "airpods", "earphones", "headset"],
  earbuds: ["earbuds", "earbud", "airpods", "headphones", "audio", "earphones"],
  airpods: ["airpods", "earbuds", "headphones"],
  jacket: ["jacket", "coat", "parka", "shell", "fleece", "anorak", "windbreaker", "pullover", "vest"],
  coat: ["coat", "jacket", "parka", "shell", "trench"],
  parka: ["parka", "jacket", "coat", "shell"],
  sneakers: ["sneakers", "sneaker", "shoes", "shoe", "runners", "runner", "trainers", "trainer", "running"],
  shoes: ["shoes", "shoe", "sneakers", "sneaker", "runners", "trainers", "boots", "loafers"],
  gift: ["gift", "gifts", "giftable", "present"],
  gifts: ["gifts", "gift", "giftable", "present"],
  lego: ["lego", "bricks", "building set"],
  coffee: ["coffee", "espresso", "grinder", "kettle", "beans", "brewer"],
  espresso: ["espresso", "coffee", "grinder"],
  dutch: ["dutch", "cast iron", "le creuset", "staub"],
  tv: ["tv", "oled", "qled", "television"],
  luggage: ["luggage", "suitcase", "carry-on", "carryon", "duffel", "backpack"],
  backpack: ["backpack", "pack", "rucksack", "daypack"],
};

const GIFT_AUDIENCE_ALIASES = {
  partner: "Partner",
  "family & home": "Family & Home",
  family: "Family & Home",
  home: "Family & Home",
  "tech & audio": "Tech & Audio",
  tech: "Tech & Audio",
  audio: "Tech & Audio",
  "gaming & lego": "Gaming & LEGO",
  gaming: "Gaming & LEGO",
  lego: "Gaming & LEGO",
  "style & travel": "Style & Travel",
  style: "Style & Travel",
  travel: "Style & Travel",
};

const GIFT_BUDGET_ALIASES = {
  all: "all",
  under_50: "under_50",
  "under-50": "under_50",
  "50_150": "50_150",
  "50-150": "50_150",
  "50_to_150": "50_150",
  over_150: "over_150",
  "over-150": "over_150",
  "150+": "over_150",
  splurge: "over_150",
};

const VALID_TABS = new Set(["picks", "trending", "staples", "all", "health"]);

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
  newOnly24h: false,
  dropsOnly: false,
  unseenOnly: false,
  savedOnly: false,
  savedFilter: "all",
  watchlistOnly: false,
  category: "all",
  store: "all",
  minDiscount: 0,
  maxPrice: 0,
  sort: "match",
  rating: "all",
  verifiedMsrpOnly: false,
  hasCommunityOnly: false,
  giftableOnly: false,
  giftAudience: "all",
  giftBudget: "all",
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
  dealByUrl: new Map(),
  searchIndexDeals: [],
  searchIndexLoaded: false,
  searchIndexLoading: false,
  searchIndexError: false,
  searchIndexTotal: 0,
  filtered: [],
  saved: new Set(loadJson(STORAGE_SAVED, [])),
  savedMeta: loadSavedMeta(),
  hidden: new Set(loadJson(STORAGE_HIDDEN, [])),
  visited: new Set(loadJson(STORAGE_VISITED, [])),
  seen: new Set(trimSeenArray(loadJson(STORAGE_SEEN, []))),
  unseenPassThroughIds: new Set(),
  lastUnseenViewKey: "",
  votes: loadSavedVotes(),
  reports: loadSavedReports(),
  watchlist: loadSavedWatchlist(),
  unmutedBrands: new Set(loadJson(STORAGE_UNMUTED_BRANDS, []).map((b) => String(b).toLowerCase().trim()).filter(Boolean)),
  expandedReasonIds: new Set(),
  expandedReportIds: new Set(),
  drawerReportOpen: false,
  kbdFocusId: null,
  syncState: "idle",
  filters: loadSavedFilters(),
  drawerId: null,
  healthSearch: "",
  healthSortKey: "status",
  healthSortAsc: true,
  healthStatusFilter: "all",
};

let searchTimer = null;
let searchIndexPromise = null;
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

function trimSeenArray(arr) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  const dedupe = new Set();
  for (let i = 0; i < arr.length; i += 1) {
    const v = typeof arr[i] === "string" ? arr[i].trim() : "";
    if (!v || v.length > 64) continue;
    if (dedupe.has(v)) {
      dedupe.delete(v);
    }
    dedupe.add(v);
  }
  for (const v of dedupe) out.push(v);
  return out.length > MAX_SEEN_ENTRIES ? out.slice(out.length - MAX_SEEN_ENTRIES) : out;
}

function trimSeenSetInPlace(seenSet) {
  if (!seenSet || seenSet.size <= MAX_SEEN_ENTRIES) return seenSet;
  let excess = seenSet.size - MAX_SEEN_ENTRIES;
  for (const k of seenSet) {
    if (excess <= 0) break;
    seenSet.delete(k);
    excess -= 1;
  }
  return seenSet;
}

function shortHash32(str) {
  const s = String(str || "");
  let h1 = 0xdeadbeef ^ s.length;
  let h2 = 0x41c6ce57 ^ s.length;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(36)}${(h1 >>> 0).toString(36)}`.slice(0, 12);
}

function getDealSeenKey(deal) {
  if (!deal) return "";
  const normUrl = normalizeDealUrl(deal.url);
  if (normUrl) return `u:${shortHash32(normUrl)}`;
  return typeof deal.id === "string" ? deal.id.trim() : "";
}

function isDealScrolledSeen(deal) {
  if (!deal) return false;
  if (deal.id && state.seen.has(deal.id)) return true;
  const key = getDealSeenKey(deal);
  return Boolean(key && state.seen.has(key));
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

function normalizeDealUrl(u) {
  if (!u) return "";
  try {
    const parsed = new URL(String(u).trim());
    return `${parsed.hostname.toLowerCase().replace(/^www\./, "")}${parsed.pathname.replace(/\/+$/, "")}${parsed.search}`;
  } catch {
    return String(u).trim().toLowerCase();
  }
}

function normalizeFoldedText(raw) {
  return String(raw || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function normalizeVoteEntry(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const vote = raw.vote === "up" || raw.vote === "down" ? raw.vote : null;
  if (!vote) return null;
  const url = safeHref(raw.url);
  const rawCtx = typeof raw.context === "string" ? raw.context.trim().toLowerCase() : "";
  const context = ["for_you", "trending", "gifts", "staples"].includes(rawCtx) ? rawCtx : "";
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
    ...(context ? { context } : {}),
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

function normalizeSavedMetaEntry(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const title = sanitizeVoteText(raw.title, 160);
  const store = sanitizeVoteText(raw.store, 60);
  const url = safeHref(raw.url);
  const imageUrl = safeHref(raw.image_url);
  const rawPrice = raw.price != null && raw.price !== "" ? Number(raw.price) : null;
  const price = rawPrice != null && Number.isFinite(rawPrice) && rawPrice >= 0 ? Math.round(rawPrice * 100) / 100 : null;
  const rawOrig = raw.original_price != null && raw.original_price !== ""
    ? Number(raw.original_price)
    : (raw.list_price != null && raw.list_price !== "" ? Number(raw.list_price) : null);
  const originalPrice = rawOrig != null && Number.isFinite(rawOrig) && rawOrig > 0 ? Math.round(rawOrig * 100) / 100 : null;
  const rawPct = raw.pct_off != null && raw.pct_off !== ""
    ? Number(raw.pct_off)
    : (raw.discount_pct != null && raw.discount_pct !== "" ? Number(raw.discount_pct) : null);
  const pctOff = rawPct != null && Number.isFinite(rawPct) && rawPct > 0 ? Math.round(rawPct) : null;
  let savedAt = "";
  if (typeof raw.saved_at === "string") {
    savedAt = sanitizeVoteText(raw.saved_at, 40);
  } else if (typeof raw.saved_at === "number" && Number.isFinite(raw.saved_at) && raw.saved_at > 0) {
    savedAt = new Date(raw.saved_at).toISOString();
  }
  if (!title && url === "#") return null;
  return {
    title,
    store,
    price,
    ...(originalPrice != null ? { original_price: originalPrice } : {}),
    ...(pctOff != null ? { pct_off: pctOff } : {}),
    url: url === "#" ? "" : url,
    image_url: imageUrl === "#" ? "" : imageUrl,
    ...(typeof raw.giftable === "boolean" ? { giftable: raw.giftable } : {}),
    saved_at: savedAt,
  };
}

function normalizeSavedMetaMap(raw, activeSavedSet = null) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  const entries = [];
  for (const [id, rec] of Object.entries(raw)) {
    const cleanId = typeof id === "string" ? sanitizeVoteText(id, 80) : "";
    if (!cleanId) continue;
    if (activeSavedSet && !activeSavedSet.has(cleanId)) continue;
    const norm = normalizeSavedMetaEntry(rec);
    if (norm) entries.push([cleanId, norm]);
  }
  entries.sort((a, b) => {
    const ta = a[1].saved_at ? Date.parse(a[1].saved_at) || 0 : 0;
    const tb = b[1].saved_at ? Date.parse(b[1].saved_at) || 0 : 0;
    return tb - ta;
  });
  for (const [id, rec] of entries.slice(0, MAX_SAVED_META_ENTRIES)) {
    out[id] = rec;
  }
  return out;
}

function loadSavedMeta() {
  return normalizeSavedMetaMap(loadJson(STORAGE_SAVED_META, {}));
}

function persistSavedMeta() {
  safeLocalStorageSet(STORAGE_SAVED_META, JSON.stringify(state.savedMeta));
}

function buildSavedMetaEntry(deal, prev = null) {
  const url = safeHref(deal?.url || prev?.url || "");
  const img = safeHref(deal?.image_url || prev?.image_url || "");
  return {
    title: sanitizeVoteText(deal?.title || prev?.title || "", 160),
    store: sanitizeVoteText(deal?.store || deal?.source || prev?.store || "", 60),
    price: deal?.price != null && Number.isFinite(Number(deal.price)) ? Math.round(Number(deal.price) * 100) / 100 : (prev?.price ?? null),
    ...(deal?.list_price != null && Number.isFinite(Number(deal.list_price))
      ? { original_price: Math.round(Number(deal.list_price) * 100) / 100 }
      : (prev?.original_price != null ? { original_price: prev.original_price } : {})),
    ...(deal?.discount_pct != null && Number.isFinite(Number(deal.discount_pct)) && Number(deal.discount_pct) > 0
      ? { pct_off: Math.round(Number(deal.discount_pct)) }
      : (prev?.pct_off != null ? { pct_off: prev.pct_off } : {})),
    url: url === "#" ? "" : url,
    image_url: img === "#" ? "" : img,
    giftable: Boolean(deal?.giftable && !isGiftCardDeal(deal)),
    saved_at: new Date().toISOString(),
  };
}

function normalizeWatchlistEntry(raw, idx = 0) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const query = sanitizeVoteText(raw.query, 120);
  if (!query) return null;
  const rawId = typeof raw.id === "string" && raw.id.trim()
    ? sanitizeVoteText(raw.id, 80)
    : `wl_${idx}_${query.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 32)}`;
  const rawMax = raw.max_price != null && raw.max_price !== "" ? Number(raw.max_price) : null;
  const maxPrice = rawMax != null && Number.isFinite(rawMax) && rawMax > 0 ? Math.round(rawMax * 100) / 100 : null;
  let createdAt = "";
  if (typeof raw.created_at === "string") {
    createdAt = sanitizeVoteText(raw.created_at, 40);
  } else if (typeof raw.created_at === "number" && Number.isFinite(raw.created_at) && raw.created_at > 0) {
    createdAt = new Date(raw.created_at).toISOString();
  }
  return {
    id: rawId,
    query,
    max_price: maxPrice,
    created_at: createdAt || new Date().toISOString(),
  };
}

function normalizeWatchlistArray(arr) {
  if (!Array.isArray(arr)) return [];
  const seenIds = new Set();
  const seenQueries = new Set();
  const out = [];
  for (let i = 0; i < arr.length; i += 1) {
    const norm = normalizeWatchlistEntry(arr[i], i);
    if (!norm) continue;
    const qKey = norm.query.toLowerCase();
    if (seenIds.has(norm.id) || seenQueries.has(qKey)) continue;
    seenIds.add(norm.id);
    seenQueries.add(qKey);
    out.push(norm);
    if (out.length >= MAX_WATCHLIST_ENTRIES) break;
  }
  return out;
}

function loadSavedWatchlist() {
  try {
    const raw = localStorage.getItem(STORAGE_WATCHLIST);
    if (!raw) return [];
    return normalizeWatchlistArray(JSON.parse(raw));
  } catch {
    return [];
  }
}

function persistWatchlist() {
  safeLocalStorageSet(STORAGE_WATCHLIST, JSON.stringify(state.watchlist));
}

function persistUnmutedBrands() {
  safeLocalStorageSet(STORAGE_UNMUTED_BRANDS, JSON.stringify(Array.from(state.unmutedBrands)));
}

function loadSavedFilters() {
  const saved = loadJson(STORAGE_FILTERS, {});
  return {
    ...DEFAULT_FILTERS,
    ...saved,
    search: "",
    watchlistOnly: false,
  };
}

function persistSet(key, setObj) {
  safeLocalStorageSet(key, JSON.stringify(Array.from(setObj)));
}

function persistFilters() {
  const toSave = { ...state.filters, search: "", watchlistOnly: false };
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

function formatShortDate(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function getDealTimestamp(deal) {
  if (!deal) return 0;
  const p = deal.posted_at ? Date.parse(deal.posted_at) || 0 : 0;
  const f = deal.first_seen ? Date.parse(deal.first_seen) || 0 : 0;
  const d = deal.last_price_drop_at ? Date.parse(deal.last_price_drop_at) || 0 : 0;
  return Math.max(p, f, d);
}

function isDealNewLast24h(deal) {
  if (!deal) return false;
  const nowMs = Date.now();
  const firstSeenMs = deal.first_seen ? Date.parse(deal.first_seen) : NaN;
  if (Number.isFinite(firstSeenMs) && (nowMs - firstSeenMs) <= LAST_DAY_MS) {
    return true;
  }
  if (deal.is_new === true) {
    const genMs = state.dealsData?.generated_at ? Date.parse(state.dealsData.generated_at) : NaN;
    if (!Number.isFinite(genMs) || (nowMs - genMs) <= LAST_DAY_MS) {
      return true;
    }
  }
  return false;
}

function isDealRefreshedToday(deal) {
  if (!deal) return false;
  if (deal.is_new === true) return true;
  if (deal.price_drop_from != null && Number(deal.price_drop_from) > 0) return true;
  if (deal.price_drop_pct != null && Number(deal.price_drop_pct) > 0) return true;
  if (isDealObservedLow(deal)) return true;
  const hist = Array.isArray(deal.price_history) ? deal.price_history : [];
  const latestDate = hist.length ? String(hist[hist.length - 1]?.date || "").slice(0, 10) : "";
  const scanDate = String(state.dealsData?.date_pt || "").slice(0, 10);
  if (latestDate && scanDate && latestDate === scanDate) return true;
  return false;
}

function formatDealAge(deal, opts = {}) {
  if (!deal) return { label: "", stale: false, days: 0 };
  const { inDrawer = false } = opts;
  const ts = getDealTimestamp(deal);
  if (!ts) {
    if (deal.is_new) return { label: "Today", stale: false, days: 0 };
    if (deal.price_drop_from != null || (deal.price_drop_pct != null && deal.price_drop_pct > 0)) {
      return { label: "Price drop", stale: false, days: 0 };
    }
    return { label: "", stale: false, days: 0 };
  }
  const now = new Date();
  const then = new Date(ts);
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startThen = new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime();
  const diffDays = Math.max(0, Math.round((startToday - startThen) / 86400000));

  if (inDrawer && diffDays >= 7 && deal.first_seen) {
    return {
      label: `Tracked since ${formatShortDate(deal.first_seen)}`,
      stale: false,
      days: diffDays,
    };
  }

  if (diffDays === 0) return { label: "Today", stale: false, days: 0 };
  if (diffDays === 1) return { label: "Yesterday", stale: false, days: 1 };

  const hasDrop = deal.price_drop_from != null || (deal.price_drop_pct != null && deal.price_drop_pct > 0);
  if (deal.is_new) {
    return { label: "Today", stale: false, days: 0 };
  }
  if (hasDrop) {
    return { label: "Price drop", stale: false, days: 0 };
  }
  if (isDealRefreshedToday(deal)) {
    return { label: "Today", stale: false, days: 0 };
  }

  return {
    label: `${diffDays}d ago`,
    stale: diffDays >= 5,
    days: diffDays,
  };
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

function savedMetaEqual(a, b) {
  const aKeys = Object.keys(a || {});
  const bKeys = Object.keys(b || {});
  if (aKeys.length !== bKeys.length) return false;
  for (const k of aKeys) {
    const ma = a[k];
    const mb = b[k];
    if (!ma || !mb) return false;
    if (ma.title !== mb.title || ma.price !== mb.price || ma.saved_at !== mb.saved_at) return false;
  }
  return true;
}

function cloneSavedMeta(metaObj) {
  const out = {};
  for (const [k, v] of Object.entries(metaObj || {})) {
    if (v && typeof v === "object") out[k] = { ...v };
  }
  return out;
}

function watchlistEqual(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i].id !== b[i].id || a[i].query !== b[i].query || a[i].max_price !== b[i].max_price) return false;
  }
  return true;
}

function cloneWatchlist(arr) {
  return (arr || []).map((w) => ({ ...w }));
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

function applyPendingOps(savedSet, savedMetaMap, hiddenSet, votesMap, reportsMap, watchlistArr, unmutedSet, seenSet, ops) {
  for (const op of ops) {
    if (!op || !op.id) continue;
    if (op.field === "seen") {
      if (seenSet && Array.isArray(op.ids)) {
        for (const sid of op.ids) {
          if (typeof sid === "string" && sid.trim()) {
            const clean = sid.trim();
            if (seenSet.has(clean)) seenSet.delete(clean);
            seenSet.add(clean);
          }
        }
        trimSeenSetInPlace(seenSet);
      }
    } else if (op.field === "saved") {
      if (op.add) {
        savedSet.add(op.id);
        hiddenSet.delete(op.id);
        if (op.meta) {
          const normMeta = normalizeSavedMetaEntry(op.meta);
          if (normMeta) savedMetaMap[op.id] = normMeta;
        }
      } else {
        savedSet.delete(op.id);
        delete savedMetaMap[op.id];
      }
    } else if (op.field === "hidden") {
      if (op.add) {
        hiddenSet.add(op.id);
        savedSet.delete(op.id);
        delete savedMetaMap[op.id];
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
    } else if (op.field === "watchlist") {
      if (op.add && op.entry) {
        const norm = normalizeWatchlistEntry(op.entry);
        if (norm) {
          const qLower = norm.query.toLowerCase();
          const filtered = watchlistArr.filter((w) => w.id !== norm.id && w.query.toLowerCase() !== qLower);
          watchlistArr.length = 0;
          watchlistArr.push(norm, ...filtered.slice(0, MAX_WATCHLIST_ENTRIES - 1));
        }
      } else {
        const filtered = watchlistArr.filter((w) => w.id !== op.id);
        watchlistArr.length = 0;
        watchlistArr.push(...filtered);
      }
    } else if (op.field === "unmutedBrand") {
      const brandKey = String(op.brand || op.id || "").toLowerCase().trim();
      if (brandKey) {
        if (op.add) unmutedSet.add(brandKey);
        else unmutedSet.delete(brandKey);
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
      if (!txt) {
        return {
          _empty: true,
          _unparseable: false,
          saved: [],
          savedMeta: {},
          hidden: [],
          votes: {},
          reports: {},
          watchlist: [],
          unmutedBrands: [],
          seen: [],
          updated_at: 0,
        };
      }
      let data;
      try {
        data = JSON.parse(txt);
      } catch {
        return {
          _empty: true,
          _unparseable: true,
          saved: [],
          savedMeta: {},
          hidden: [],
          votes: {},
          reports: {},
          watchlist: [],
          unmutedBrands: [],
          seen: [],
          updated_at: 0,
        };
      }
      if (!data || typeof data !== "object" || Array.isArray(data)) {
        return {
          _empty: true,
          _unparseable: true,
          saved: [],
          savedMeta: {},
          hidden: [],
          votes: {},
          reports: {},
          watchlist: [],
          unmutedBrands: [],
          seen: [],
          updated_at: 0,
        };
      }
      if (Object.keys(data).length === 0) {
        return {
          _empty: true,
          _unparseable: false,
          saved: [],
          savedMeta: {},
          hidden: [],
          votes: {},
          reports: {},
          watchlist: [],
          unmutedBrands: [],
          seen: [],
          updated_at: 0,
        };
      }
      const savedArr = Array.isArray(data.saved) ? data.saved.filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim()) : [];
      const savedSet = new Set(savedArr);
      return {
        _empty: false,
        _unparseable: false,
        saved: savedArr,
        savedMeta: normalizeSavedMetaMap(data.savedMeta || data.saved_meta, savedSet),
        hidden: Array.isArray(data.hidden) ? data.hidden.filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim()) : [],
        votes: normalizeVotesMap(data.votes),
        reports: normalizeReportsMap(data.reports),
        watchlist: normalizeWatchlistArray(data.watchlist),
        unmutedBrands: Array.isArray(data.unmutedBrands)
          ? data.unmutedBrands.filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim().toLowerCase())
          : [],
        seen: trimSeenArray(data.seen),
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

async function pushSharedSnapshot(savedSet, savedMetaMap, hiddenSet, votesMap, reportsMap, watchlistArr, unmutedSet, seenSet, maxRetries = 2) {
  const ts = Date.now();
  const cappedMeta = normalizeSavedMetaMap(savedMetaMap, savedSet);
  const payload = JSON.stringify({
    saved: Array.from(savedSet),
    savedMeta: cappedMeta,
    hidden: Array.from(hiddenSet),
    votes: votesMap,
    reports: reportsMap || {},
    watchlist: normalizeWatchlistArray(watchlistArr),
    unmutedBrands: Array.from(unmutedSet || []),
    seen: trimSeenArray(Array.from(seenSet || [])),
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

function hasAnyLocalSyncedState() {
  return (
    state.saved.size > 0 ||
    Object.keys(state.savedMeta).length > 0 ||
    state.hidden.size > 0 ||
    Object.keys(state.votes).length > 0 ||
    Object.keys(state.reports).length > 0 ||
    state.watchlist.length > 0 ||
    state.unmutedBrands.size > 0 ||
    state.seen.size > 0
  );
}

function mergeSeenSets(remoteSeen, localSeen) {
  const merged = new Set();
  for (const k of remoteSeen || []) {
    if (typeof k === "string" && k.trim()) merged.add(k.trim());
  }
  for (const k of localSeen || []) {
    if (typeof k === "string" && k.trim()) {
      const clean = k.trim();
      if (merged.has(clean)) merged.delete(clean);
      merged.add(clean);
    }
  }
  return trimSeenSetInPlace(merged);
}

function applyMergedSnapshotToState(nextSaved, nextSavedMeta, nextHidden, nextVotes, nextReports, nextWatchlist, nextUnmuted, nextSeen) {
  const mergedSeen = mergeSeenSets(nextSeen, state.seen);
  const changed =
    !setsEqual(state.saved, nextSaved) ||
    !savedMetaEqual(state.savedMeta, nextSavedMeta) ||
    !setsEqual(state.hidden, nextHidden) ||
    !votesEqual(state.votes, nextVotes) ||
    !reportsEqual(state.reports, nextReports) ||
    !watchlistEqual(state.watchlist, nextWatchlist) ||
    !setsEqual(state.unmutedBrands, nextUnmuted) ||
    !setsEqual(state.seen, mergedSeen);

  state.saved = nextSaved;
  state.savedMeta = nextSavedMeta;
  state.hidden = nextHidden;
  state.votes = nextVotes;
  state.reports = nextReports;
  state.watchlist = nextWatchlist;
  state.unmutedBrands = nextUnmuted;
  state.seen = mergedSeen;

  persistSet(STORAGE_SAVED, state.saved);
  persistSavedMeta();
  persistSet(STORAGE_HIDDEN, state.hidden);
  persistVotes();
  persistReports();
  persistWatchlist();
  persistUnmutedBrands();
  persistSet(STORAGE_SEEN, state.seen);
  return changed;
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
        const hasLocalData = hasAnyLocalSyncedState();
        if (remote._empty && localUpdatedAt > 0) {
          setSyncState("offline");
          return;
        }
        if (remote._empty && pendingSyncOps.length === 0 && !hasLocalData) {
          setSyncState("synced");
          return;
        }

        const remoteSaved = remote._empty ? new Set(state.saved) : new Set(remote.saved);
        const remoteSavedMeta = remote._empty ? cloneSavedMeta(state.savedMeta) : cloneSavedMeta(remote.savedMeta);
        const remoteHidden = remote._empty ? new Set(state.hidden) : new Set(remote.hidden);
        const remoteVotes = remote._empty ? cloneVotes(state.votes) : cloneVotes(remote.votes);
        const remoteReports = remote._empty ? cloneReports(state.reports) : cloneReports(remote.reports);
        const remoteWatchlist = remote._empty ? cloneWatchlist(state.watchlist) : cloneWatchlist(remote.watchlist);
        const remoteUnmuted = remote._empty ? new Set(state.unmutedBrands) : new Set(remote.unmutedBrands);
        const remoteSeen = remote._empty ? new Set(state.seen) : mergeSeenSets(remote.seen, state.seen);
        const remoteUpdatedAt = Number(remote.updated_at) || 0;

        // Backfill missing savedMeta entries from local deals if saved locally or remotely
        for (const id of remoteSaved) {
          if (!remoteSavedMeta[id]) {
            const deal = state.dealById.get(id);
            if (deal) remoteSavedMeta[id] = buildSavedMetaEntry(deal);
          }
        }

        if (pendingSyncOps.length > 0) {
          const opsSnapshot = pendingSyncOps.slice();
          opsSnapshot.forEach((o) => inFlightSyncOps.add(o));
          try {
            applyPendingOps(remoteSaved, remoteSavedMeta, remoteHidden, remoteVotes, remoteReports, remoteWatchlist, remoteUnmuted, remoteSeen, opsSnapshot);
            await pushSharedSnapshot(remoteSaved, remoteSavedMeta, remoteHidden, remoteVotes, remoteReports, remoteWatchlist, remoteUnmuted, remoteSeen);
            const flushed = new Set(opsSnapshot);
            pendingSyncOps = pendingSyncOps.filter((x) => !flushed.has(x));
            persistPendingSyncOps();
          } finally {
            opsSnapshot.forEach((o) => inFlightSyncOps.delete(o));
          }
          const mergedSaved = new Set(remoteSaved);
          const mergedSavedMeta = cloneSavedMeta(remoteSavedMeta);
          const mergedHidden = new Set(remoteHidden);
          const mergedVotes = cloneVotes(remoteVotes);
          const mergedReports = cloneReports(remoteReports);
          const mergedWatchlist = cloneWatchlist(remoteWatchlist);
          const mergedUnmuted = new Set(remoteUnmuted);
          const mergedSeen = new Set(remoteSeen);
          if (pendingSyncOps.length > 0) {
            applyPendingOps(mergedSaved, mergedSavedMeta, mergedHidden, mergedVotes, mergedReports, mergedWatchlist, mergedUnmuted, mergedSeen, pendingSyncOps);
          }
          if (sharedPendingOpsCount > 0) return;
          const changed = applyMergedSnapshotToState(
            mergedSaved,
            mergedSavedMeta,
            mergedHidden,
            mergedVotes,
            mergedReports,
            mergedWatchlist,
            mergedUnmuted,
            mergedSeen
          );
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

        const remoteIsEmpty =
          remoteSaved.size === 0 &&
          remoteHidden.size === 0 &&
          Object.keys(remoteVotes).length === 0 &&
          Object.keys(remoteReports).length === 0 &&
          remoteWatchlist.length === 0 &&
          remoteUnmuted.size === 0 &&
          (remote.seen || []).length === 0;

        if (isInitial && remoteIsEmpty && remoteUpdatedAt === 0 && hasLocalData) {
          await pushSharedSnapshot(
            state.saved,
            state.savedMeta,
            state.hidden,
            state.votes,
            state.reports,
            state.watchlist,
            state.unmutedBrands,
            state.seen
          );
          setSyncState("synced");
          return;
        }

        if (remoteIsEmpty && hasLocalData && (remoteUpdatedAt === 0 || remoteUpdatedAt <= localUpdatedAt)) {
          setSyncState("synced");
          return;
        }

        if (sharedPendingOpsCount > 0 || pendingSyncOps.length > 0) return;
        if (remoteUpdatedAt > 0) {
          persistLocalUpdatedAt(remoteUpdatedAt);
        }
        const changed = applyMergedSnapshotToState(
          remoteSaved,
          remoteSavedMeta,
          remoteHidden,
          remoteVotes,
          remoteReports,
          remoteWatchlist,
          remoteUnmuted,
          remoteSeen
        );
        if (changed && (state.deals.length || state.filters.tab === "health")) {
          applyFilters();
          if (state.drawerId) {
            const deal = state.dealById.get(state.drawerId);
            if (deal) renderDrawer(deal);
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
  if (prev.id !== next.id || prev.field !== next.field) return false;
  if (next.field === "vote" || next.field === "report" || next.field === "watchlist" || next.field === "unmutedBrand") return true;
  if (next.add) return true;
  return prev.add === next.add;
}

function mutateSharedState(op) {
  const isSilentBgOp = op && op.field === "seen";
  const nextOp = { ...op, ts: Date.now() };
  if (isSilentBgOp && pendingSyncOps.length > 0) {
    const prev = pendingSyncOps[pendingSyncOps.length - 1];
    if (prev && prev.field === "seen" && !inFlightSyncOps.has(prev)) {
      nextOp.ids = trimSeenArray([...(prev.ids || []), ...(nextOp.ids || [])]);
      pendingSyncOps.pop();
    }
  } else {
    while (pendingSyncOps.length > 0 && canCoalesceOp(pendingSyncOps[pendingSyncOps.length - 1], nextOp)) {
      pendingSyncOps.pop();
    }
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
        if (!isSilentBgOp) showToast("Offline - saved locally, will sync");
        return;
      }

      if (!remote || remote._unparseable || (remote._empty && localUpdatedAt > 0)) {
        setSyncState("offline");
        if (!isSilentBgOp) showToast("Offline - saved locally, will sync");
        return;
      }

      const opsSnapshot = pendingSyncOps.slice();
      if (!opsSnapshot.length) return;
      opsSnapshot.forEach((o) => inFlightSyncOps.add(o));

      const nextSaved = remote._empty ? new Set(state.saved) : new Set(remote.saved);
      const nextSavedMeta = remote._empty ? cloneSavedMeta(state.savedMeta) : cloneSavedMeta(remote.savedMeta);
      const nextHidden = remote._empty ? new Set(state.hidden) : new Set(remote.hidden);
      const nextVotes = remote._empty ? cloneVotes(state.votes) : cloneVotes(remote.votes);
      const nextReports = remote._empty ? cloneReports(state.reports) : cloneReports(remote.reports);
      const nextWatchlist = remote._empty ? cloneWatchlist(state.watchlist) : cloneWatchlist(remote.watchlist);
      const nextUnmuted = remote._empty ? new Set(state.unmutedBrands) : new Set(remote.unmutedBrands);
      const nextSeen = remote._empty ? new Set(state.seen) : mergeSeenSets(remote.seen, state.seen);

      applyPendingOps(nextSaved, nextSavedMeta, nextHidden, nextVotes, nextReports, nextWatchlist, nextUnmuted, nextSeen, opsSnapshot);

      try {
        await pushSharedSnapshot(nextSaved, nextSavedMeta, nextHidden, nextVotes, nextReports, nextWatchlist, nextUnmuted, nextSeen);
        const flushed = new Set(opsSnapshot);
        pendingSyncOps = pendingSyncOps.filter((x) => !flushed.has(x));
        persistPendingSyncOps();

        const mergedSaved = new Set(nextSaved);
        const mergedSavedMeta = cloneSavedMeta(nextSavedMeta);
        const mergedHidden = new Set(nextHidden);
        const mergedVotes = cloneVotes(nextVotes);
        const mergedReports = cloneReports(nextReports);
        const mergedWatchlist = cloneWatchlist(nextWatchlist);
        const mergedUnmuted = new Set(nextUnmuted);
        const mergedSeen = new Set(nextSeen);
        if (pendingSyncOps.length > 0) {
          applyPendingOps(
            mergedSaved,
            mergedSavedMeta,
            mergedHidden,
            mergedVotes,
            mergedReports,
            mergedWatchlist,
            mergedUnmuted,
            mergedSeen,
            pendingSyncOps
          );
        }

        const changed = applyMergedSnapshotToState(
          mergedSaved,
          mergedSavedMeta,
          mergedHidden,
          mergedVotes,
          mergedReports,
          mergedWatchlist,
          mergedUnmuted,
          mergedSeen
        );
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
        if (!isSilentBgOp) showToast("Offline - saved locally, will sync");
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
// Smart Search + Lazy Full-Catalog Index + Watchlist Matching
// ---------------------------------------------------------------------------

function buildSearchHaystack(deal) {
  if (!deal) return "";
  if (deal._searchHaystack) return deal._searchHaystack;
  const sizesStr = Array.isArray(deal.available_sizes) ? deal.available_sizes.join(" ") : "";
  const wlStr = Array.isArray(deal.watchlist_matches) ? deal.watchlist_matches.join(" ") : "";
  const audStr = Array.isArray(deal.gift_audience) ? deal.gift_audience.join(" ") : (deal.gift_audience || "");
  const raw = [
    deal.title,
    deal.brand,
    deal.store,
    deal.source,
    deal.category,
    deal.reason,
    deal.trending_reason,
    deal.gift_for,
    audStr,
    deal.pack_summary,
    sizesStr,
    wlStr,
  ]
    .filter(Boolean)
    .join(" ");
  const folded = normalizeFoldedText(raw);
  deal._searchHaystack = folded;
  deal._searchSizesLower = Array.isArray(deal.available_sizes)
    ? deal.available_sizes.map((s) => normalizeFoldedText(s).trim()).filter(Boolean)
    : [];
  return folded;
}

function parseSearchQuery(raw) {
  const original = String(raw || "").trim();
  if (!original) {
    return {
      rawQuery: "",
      cleanWatchQuery: "",
      terms: [],
      exclude: [],
      minPrice: null,
      maxPrice: null,
      giftIntent: false,
      hasCriteria: false,
    };
  }

  let working = normalizeFoldedText(original);
  let minPrice = null;
  let maxPrice = null;

  // Range operator: "$50-$150" or "50-150"
  working = working.replace(/(?:^|\s)\$?(\d+(?:\.\d+)?)\s*[-–]\s*\$?(\d+(?:\.\d+)?)(?=\s|$)/g, (_, a, b) => {
    const n1 = Number(a);
    const n2 = Number(b);
    if (Number.isFinite(n1) && Number.isFinite(n2)) {
      minPrice = Math.min(n1, n2);
      maxPrice = Math.max(n1, n2);
    }
    return " ";
  });

  // Upper bound: "under $50", "under 50", "below 50", "<50", "<= 50", "max 50"
  working = working.replace(/(?:^|\s)(?:under|below|max)\s+\$?(\d+(?:\.\d+)?)(?=\s|$)/g, (_, a) => {
    const n = Number(a);
    if (Number.isFinite(n) && n > 0) maxPrice = n;
    return " ";
  });
  working = working.replace(/(?:^|\s)<=?\s*\$?(\d+(?:\.\d+)?)(?=\s|$)/g, (_, a) => {
    const n = Number(a);
    if (Number.isFinite(n) && n > 0) maxPrice = n;
    return " ";
  });

  // Lower bound: "over $100", "above 100", ">100", ">=100"
  working = working.replace(/(?:^|\s)(?:over|above|min)\s+\$?(\d+(?:\.\d+)?)(?=\s|$)/g, (_, a) => {
    const n = Number(a);
    if (Number.isFinite(n) && n >= 0) minPrice = n;
    return " ";
  });
  working = working.replace(/(?:^|\s)>=?\s*\$?(\d+(?:\.\d+)?)(?=\s|$)/g, (_, a) => {
    const n = Number(a);
    if (Number.isFinite(n) && n >= 0) minPrice = n;
    return " ";
  });

  const rawTokens = working.split(/\s+/).filter(Boolean);
  const terms = [];
  const exclude = [];
  const watchParts = [];
  const hasCardToken = rawTokens.includes("card") || rawTokens.includes("cards");
  let giftIntent = false;

  for (const tok of rawTokens) {
    if (tok.startsWith("-") && tok.length > 1) {
      exclude.push(tok.slice(1));
      continue;
    }
    if ((tok === "gift" || tok === "gifts") && !hasCardToken) {
      giftIntent = true;
      continue;
    }
    terms.push(tok);
    watchParts.push(tok);
  }

  return {
    rawQuery: original,
    cleanWatchQuery: watchParts.join(" ").trim() || original,
    terms,
    exclude,
    minPrice,
    maxPrice,
    giftIntent,
    hasCriteria: terms.length > 0 || exclude.length > 0 || minPrice != null || maxPrice != null || giftIntent,
  };
}

function tokenMatchesHaystack(deal, hay, token) {
  const candidates = SEARCH_SYNONYMS[token] || [token];
  const sizes = deal._searchSizesLower || [];
  for (const cand of candidates) {
    if (sizes.includes(cand)) return true;
    // Short size tokens ("s", "m", "l", "xs", "xl") need word boundaries so "m" doesn't match every word
    if (/^(?:xs|s|m|l|xl|xxl)$/i.test(cand) || cand.length === 1) {
      const re = new RegExp(`(?:^|[^a-z0-9])${cand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:$|[^a-z0-9])`);
      if (re.test(hay)) return true;
    } else if (/^\d+(?:\.\d+)?$/.test(cand)) {
      const re = new RegExp(`(?:^|[^0-9.])${cand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:$|[^0-9.])`);
      if (re.test(hay)) return true;
    } else if (hay.includes(cand)) {
      return true;
    }
  }
  return false;
}

function matchesParsedQuery(deal, parsed) {
  if (!parsed || !parsed.hasCriteria) return true;
  if (parsed.minPrice != null && (deal.price == null || deal.price < parsed.minPrice)) return false;
  if (parsed.maxPrice != null && (deal.price == null || deal.price > parsed.maxPrice)) return false;
  if (parsed.giftIntent) {
    const isRealGift = Boolean(deal.giftable) && !isGiftCardDeal(deal);
    const hay = buildSearchHaystack(deal);
    if (!isRealGift && !hay.includes("gift")) return false;
  }
  const hay = buildSearchHaystack(deal);
  for (const neg of parsed.exclude) {
    if (tokenMatchesHaystack(deal, hay, neg)) return false;
  }
  for (const tok of parsed.terms) {
    if (!tokenMatchesHaystack(deal, hay, tok)) return false;
  }
  return true;
}

function matchesWatchlistItem(deal, watchItem) {
  if (!deal || !watchItem || !watchItem.query) return false;
  if (watchItem.max_price != null && (deal.price == null || deal.price > watchItem.max_price)) {
    return false;
  }
  // Check server-computed watchlist_matches first, then client-side tokenized match
  if (Array.isArray(deal.watchlist_matches)) {
    const wq = normalizeFoldedText(watchItem.query).trim();
    if (deal.watchlist_matches.some((m) => normalizeFoldedText(m).trim() === wq)) {
      return true;
    }
  }
  const parsed = watchItem._parsed || (watchItem._parsed = parseSearchQuery(watchItem.query));
  return matchesParsedQuery(deal, parsed);
}

function getDealWatchlistMatch(deal) {
  if (!deal) return null;
  for (const w of state.watchlist) {
    if (matchesWatchlistItem(deal, w)) return w.query;
  }
  if (deal.is_watchlist_hit) {
    if (Array.isArray(deal.watchlist_matches) && deal.watchlist_matches.length > 0) {
      return deal.watchlist_matches[0];
    }
    return "Matched";
  }
  return null;
}

function getAllSearchableDeals() {
  if (!state.searchIndexLoaded || !state.searchIndexDeals.length) {
    return state.deals;
  }
  return state.deals.concat(state.searchIndexDeals);
}

function countWatchlistHits(watchItem) {
  const pool = getAllSearchableDeals();
  let n = 0;
  for (const d of pool) {
    if (state.hidden.has(d.id)) continue;
    if (matchesWatchlistItem(d, watchItem)) n += 1;
  }
  return n;
}

async function ensureSearchIndexLoaded() {
  if (state.searchIndexLoaded) return;
  if (searchIndexPromise) return searchIndexPromise;
  state.searchIndexLoading = true;
  state.searchIndexError = false;

  searchIndexPromise = (async () => {
    try {
      const res = await fetch(`data/search-index.json?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = await res.json();
      const rawDeals = Array.isArray(payload.deals) ? payload.deals : [];
      state.searchIndexTotal = Number(payload.total) || rawDeals.length;

      const extra = [];
      for (const raw of rawDeals) {
        if (!raw || !raw.id) continue;
        if (state.dealById.has(raw.id)) continue;
        const normUrl = normalizeDealUrl(raw.url);
        if (normUrl && state.dealByUrl.has(normUrl)) continue;
        const rec = {
          ...raw,
          kind: raw.kind || "catalog",
          _fromSearchIndex: true,
        };
        extra.push(rec);
        state.dealById.set(rec.id, rec);
        if (normUrl) state.dealByUrl.set(normUrl, rec);
      }

      state.searchIndexDeals = extra;
      state.searchIndexLoaded = true;
      state.searchIndexLoading = false;
      if (state.filters.search.trim() || state.filters.savedOnly || state.filters.tab === "all") {
        applyFilters();
      }
    } catch {
      state.searchIndexLoading = false;
      state.searchIndexError = true;
    }
  })();

  return searchIndexPromise;
}

// ---------------------------------------------------------------------------
// Filtering & sorting
// ---------------------------------------------------------------------------

function isStapleDeal(deal) {
  return Boolean(deal && (deal.kind === "staple" || deal.match_type === "Recurring staple"));
}

function isTrendingDeal(deal) {
  return Boolean(deal && (deal.kind === "trending" || deal.is_trending === true));
}

function isGiftCardDeal(deal) {
  if (!deal) return false;
  if (deal.is_gift_card === true) return true;
  const title = String(deal.title || "");
  return /\b(?:gift\s*card|e-?gift\s*card|gift\s*certificate)\b/i.test(title);
}

function isRealGiftDeal(deal) {
  return Boolean(deal && deal.giftable && !isGiftCardDeal(deal));
}

function matchesGiftAudience(deal, audience) {
  if (!audience || audience === "all") return true;
  const raw = deal.gift_audience;
  if (Array.isArray(raw)) {
    return raw.some((a) => String(a || "").trim().toLowerCase() === audience.toLowerCase());
  }
  if (typeof raw === "string" && raw.trim()) {
    return raw.trim().toLowerCase() === audience.toLowerCase();
  }
  return false;
}

function matchesGiftBudget(deal, budget) {
  if (!budget || budget === "all") return true;
  const tier = String(deal.gift_budget_tier || "").trim().toLowerCase();
  const p = deal.price != null ? Number(deal.price) : null;
  if (budget === "under_50") {
    if (tier === "under_50") return true;
    if (tier) return false;
    return p != null && p < 50;
  }
  if (budget === "50_150") {
    if (tier === "50_to_150" || tier === "50_150") return true;
    if (tier) return false;
    return p != null && p >= 50 && p <= 150;
  }
  if (budget === "over_150") {
    if (tier === "splurge" || tier === "over_150") return true;
    if (tier) return false;
    return p != null && p > 150;
  }
  return true;
}

function dealsForTab(tab, includeSearchIndex = false) {
  if (tab === "trending") return state.deals.filter(isTrendingDeal);
  if (tab === "staples") return state.deals.filter(isStapleDeal);
  if (tab === "picks") return state.deals.filter((d) => d.kind === "pick" || d.kind === "staple");
  if (tab === "all" && includeSearchIndex) return getAllSearchableDeals();
  return state.deals;
}

function isSeenOrInteracted(deal) {
  return (
    isDealScrolledSeen(deal) ||
    state.visited.has(deal.id) ||
    state.saved.has(deal.id) ||
    state.hidden.has(deal.id) ||
    Boolean(state.votes[deal.id]) ||
    Boolean(state.reports[deal.id])
  );
}

function getUnseenViewKey(f = state.filters) {
  return [
    f.tab,
    f.newOnly24h ? "1" : "0",
    f.unseenOnly ? "1" : "0",
    f.savedOnly ? "1" : "0",
    f.savedFilter || "",
    f.dropsOnly ? "1" : "0",
    f.watchlistOnly ? "1" : "0",
    f.category || "",
    f.store || "",
    f.minDiscount || 0,
    f.maxPrice || 0,
    f.sort || "",
    f.rating || "",
    f.verifiedMsrpOnly ? "1" : "0",
    f.hasCommunityOnly ? "1" : "0",
    f.giftableOnly ? "1" : "0",
    f.giftAudience || "",
    f.giftBudget || "",
    (f.search || "").trim().toLowerCase(),
  ].join("|");
}

function resetUnseenPassThrough() {
  state.unseenPassThroughIds.clear();
  state.lastUnseenViewKey = getUnseenViewKey();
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
  // Do NOT increment Filters badge when only Trending's inline Gifts only toggle is active
  if (f.giftableOnly && f.tab !== "trending") n++;
  if (f.hideDownvoted) n++;
  if (f.hideReported) n++;
  if (f.showHidden) n++;
  return n;
}

function hasAnyActiveFilter() {
  const f = state.filters;
  return Boolean(
    f.search.trim() ||
    f.newOnly24h ||
    f.dropsOnly ||
    f.unseenOnly ||
    f.savedOnly ||
    f.watchlistOnly ||
    f.giftableOnly ||
    countActivePopoverFilters() > 0
  );
}

function filterDealsList(base, f, parsedQuery, opts = {}) {
  const { ignoreTabGiftControls = false } = opts;
  return base.filter((d) => {
    const hidden = state.hidden.has(d.id);
    if (hidden && !f.showHidden) return false;
    if (f.savedOnly && !state.saved.has(d.id)) return false;
    if (f.savedOnly && f.savedFilter === "gifts" && !isRealGiftDeal(d)) return false;
    if (f.watchlistOnly && !getDealWatchlistMatch(d)) return false;
    if (f.newOnly24h && !isDealNewLast24h(d)) return false;
    if (f.dropsOnly && !(d.price_drop_pct != null && d.price_drop_pct > 0)) return false;
    if (f.unseenOnly && isSeenOrInteracted(d) && !state.unseenPassThroughIds.has(d.id)) return false;
    if (f.category !== "all" && d.category !== f.category) return false;
    if (f.store !== "all" && d.store !== f.store) return false;
    if (Number(f.minDiscount) > 0 && (d.discount_pct == null || d.discount_pct < Number(f.minDiscount))) return false;
    if (Number(f.maxPrice) > 0 && (d.price == null || d.price > Number(f.maxPrice))) return false;
    if (f.verifiedMsrpOnly && !d.msrp_verified) return false;
    if (f.hasCommunityOnly && !(d.community && (d.community.count > 0 || (d.community.top_quotes || []).length > 0))) return false;

    if (!ignoreTabGiftControls && f.giftableOnly) {
      if (!isRealGiftDeal(d)) return false;
      if (f.tab === "trending" && !f.savedOnly) {
        if (!matchesGiftAudience(d, f.giftAudience)) return false;
        if (!matchesGiftBudget(d, f.giftBudget)) return false;
      }
    }

    const voteDir = state.votes[d.id]?.vote || null;
    const reportRec = state.reports[d.id] || null;
    if (f.rating === "up" && voteDir !== "up") return false;
    if (f.rating === "down" && voteDir !== "down") return false;
    if (f.rating === "reported" && !reportRec) return false;
    if (f.rating === "unrated" && voteDir !== null) return false;
    if (f.hideDownvoted && f.rating !== "down" && voteDir === "down") return false;
    if (f.hideReported && f.rating !== "reported" && reportRec) return false;

    if (parsedQuery && parsedQuery.hasCriteria && !matchesParsedQuery(d, parsedQuery)) {
      return false;
    }
    return true;
  });
}

function sortDealsList(list, f) {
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
      const at = getDealTimestamp(a) || (a.is_new ? 1 : 0);
      const bt = getDealTimestamp(b) || (b.is_new ? 1 : 0);
      if (bt !== at) return bt - at;
      const dropDiff = (b.price_drop_pct || 0) - (a.price_drop_pct || 0);
      if (dropDiff !== 0) return dropDiff;
    } else if (f.tab === "trending" && f.sort === "match") {
      const tsDiff = (b.trending_score || b.score || 0) - (a.trending_score || a.score || 0);
      if (tsDiff !== 0) return tsDiff;
      const uvDiff = (b.upvotes || 0) - (a.upvotes || 0);
      if (uvDiff !== 0) return uvDiff;
      const imgDiff = (b.image_url ? 1 : 0) - (a.image_url ? 1 : 0);
      if (imgDiff !== 0) return imgDiff;
      return (b.discount_pct || 0) - (a.discount_pct || 0);
    }

    const wlDiff = (getDealWatchlistMatch(b) ? 1 : 0) - (getDealWatchlistMatch(a) ? 1 : 0);
    if (wlDiff !== 0 && f.sort === "match") return wlDiff;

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
}

function computeCrossTabMatches(parsedQuery) {
  if (!parsedQuery || !parsedQuery.hasCriteria) return null;
  const f = { ...state.filters, savedOnly: false, watchlistOnly: false };
  const picks = filterDealsList(dealsForTab("picks"), f, parsedQuery, { ignoreTabGiftControls: true }).length;
  const trending = filterDealsList(dealsForTab("trending"), f, parsedQuery, { ignoreTabGiftControls: true }).length;
  const staples = filterDealsList(dealsForTab("staples"), f, parsedQuery, { ignoreTabGiftControls: true }).length;
  const all = filterDealsList(dealsForTab("all", true), f, parsedQuery, { ignoreTabGiftControls: true }).length;
  return { picks, trending, staples, all };
}

function applyFilters() {
  const f = state.filters;
  const viewKey = getUnseenViewKey(f);
  if (viewKey !== state.lastUnseenViewKey) {
    state.unseenPassThroughIds.clear();
    state.lastUnseenViewKey = viewKey;
  }
  const parsedQuery = parseSearchQuery(f.search);
  const includeSearchIndex = f.tab === "all" && parsedQuery.hasCriteria;
  const base = f.savedOnly ? getAllSearchableDeals() : dealsForTab(f.tab, includeSearchIndex);

  const list = filterDealsList(base, f, parsedQuery);
  sortDealsList(list, f);

  state.filtered = list;
  updateHeaderCounts();
  renderCurrentView(parsedQuery);
}

// ---------------------------------------------------------------------------
// Header counts & sync
// ---------------------------------------------------------------------------

function getSavedViewItems() {
  const active = [];
  const archived = [];
  const seenIds = new Set();
  const pool = getAllSearchableDeals();
  const poolById = new Map(pool.map((d) => [d.id, d]));

  for (const id of state.saved) {
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    const deal = poolById.get(id) || state.dealById.get(id);
    if (deal) {
      active.push(deal);
    } else if (state.savedMeta[id]) {
      archived.push({ id, ...state.savedMeta[id] });
    }
  }
  return { active, archived };
}

function updateHeaderCounts() {
  const isHealth = state.filters.tab === "health";
  document.body.classList.toggle("is-health-tab", isHealth);

  const searchInput = document.getElementById("search-input");
  if (searchInput) {
    const isNarrow = typeof window !== "undefined" && window.innerWidth <= 640;
    searchInput.placeholder = isHealth
      ? (isNarrow ? "Filter scrapers..." : "Filter scrapers or errors...")
      : (isNarrow ? "Search deals..." : 'Search deals, stores, or "lego <70"');
  }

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

  const activeBase = dealsForTab(isHealth ? "picks" : state.filters.tab).filter((d) => !state.hidden.has(d.id));
  const new24hN = activeBase.filter(isDealNewLast24h).length;
  const dropsN = activeBase.filter((d) => d.price_drop_pct != null && d.price_drop_pct > 0).length;
  const unseenN = activeBase.filter((d) => !isSeenOrInteracted(d)).length;
  const savedItems = getSavedViewItems();
  const savedN = savedItems.active.length + savedItems.archived.length;
  const hiddenN = state.deals.filter((d) => state.hidden.has(d.id)).length;
  const downvotedN = state.deals.filter((d) => state.votes[d.id]?.vote === "down").length;
  const reportedN = state.deals.filter((d) => Boolean(state.reports[d.id])).length;
  const popFilterN = countActivePopoverFilters();

  setCountBadge("new-24h-count", new24hN);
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
  const new24hBtn = document.getElementById("new-24h-btn");
  if (new24hBtn) new24hBtn.setAttribute("aria-pressed", String(Boolean(state.filters.newOnly24h)));
  const dropsBtn = document.getElementById("drops-only-btn");
  if (dropsBtn) dropsBtn.setAttribute("aria-pressed", String(Boolean(state.filters.dropsOnly)));
  const unseenBtn = document.getElementById("unseen-only-btn");
  if (unseenBtn) unseenBtn.setAttribute("aria-pressed", String(Boolean(state.filters.unseenOnly)));
  const savedBtn = document.getElementById("saved-btn");
  if (savedBtn) savedBtn.setAttribute("aria-pressed", String(Boolean(state.filters.savedOnly)));

  document.querySelectorAll("#tab-control .seg-item").forEach((btn) => {
    const active = !state.filters.savedOnly && btn.dataset.tab === state.filters.tab;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  });

  document.querySelectorAll("#layout-toggle .seg-item").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.layout === state.filters.layout);
  });

  // Gifts only inline toggle & Gift Finder sub-bar (Trending tab only)
  const giftCount = trendingPool.filter(isRealGiftDeal).length;
  const showGiftsBtn = state.filters.tab === "trending" && !state.filters.savedOnly && giftCount > 0;
  const giftsBtn = document.getElementById("gifts-only-btn");
  if (giftsBtn) {
    giftsBtn.classList.toggle("hidden", !showGiftsBtn);
    if (showGiftsBtn) {
      giftsBtn.textContent = `Gifts only (${giftCount})`;
      giftsBtn.classList.toggle("is-active", Boolean(state.filters.giftableOnly));
      giftsBtn.setAttribute("aria-pressed", String(Boolean(state.filters.giftableOnly)));
    }
  }

  const giftSubbar = document.getElementById("gift-subbar");
  if (giftSubbar) {
    const showSubbar = showGiftsBtn && Boolean(state.filters.giftableOnly);
    giftSubbar.classList.toggle("hidden", !showSubbar);
    if (showSubbar) {
      giftSubbar.querySelectorAll("#gift-audience-group .gift-pill").forEach((btn) => {
        const active = btn.dataset.audience === state.filters.giftAudience;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", String(active));
      });
      giftSubbar.querySelectorAll("#gift-budget-group .gift-pill").forEach((btn) => {
        const active = btn.dataset.budget === state.filters.giftBudget;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", String(active));
      });
    }
  }

  // Saved-view toggles
  const hasSavedGift = savedItems.active.some(isRealGiftDeal) || savedItems.archived.some((m) => Boolean(m.giftable));
  const savedGiftsToggle = document.getElementById("saved-gifts-toggle");
  if (savedGiftsToggle) {
    savedGiftsToggle.classList.toggle("hidden", !(state.filters.savedOnly && hasSavedGift));
    savedGiftsToggle.querySelectorAll(".seg-item").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.savedFilter === state.filters.savedFilter);
    });
  }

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

// ---------------------------------------------------------------------------
// Watchlist Bar (Saved view) & Saved Archived List
// ---------------------------------------------------------------------------

function isQueryInWatchlist(queryStr) {
  const clean = normalizeFoldedText(queryStr).trim();
  if (!clean) return false;
  return state.watchlist.some((w) => normalizeFoldedText(w.query).trim() === clean);
}

function addWatchlistItem(rawQuery, rawMaxPrice = null) {
  const parsed = parseSearchQuery(rawQuery);
  const query = sanitizeVoteText(parsed.cleanWatchQuery || rawQuery, 120);
  if (!query) return;
  const maxPriceNum = rawMaxPrice != null && rawMaxPrice !== "" && Number.isFinite(Number(rawMaxPrice)) && Number(rawMaxPrice) > 0
    ? Math.round(Number(rawMaxPrice) * 100) / 100
    : (parsed.maxPrice != null && parsed.maxPrice > 0 ? parsed.maxPrice : null);

  const existing = state.watchlist.find((w) => w.query.toLowerCase() === query.toLowerCase());
  const entry = {
    id: existing?.id || `wl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    query,
    max_price: maxPriceNum,
    created_at: existing?.created_at || new Date().toISOString(),
  };
  state.watchlist = [entry, ...state.watchlist.filter((w) => w.query.toLowerCase() !== query.toLowerCase())].slice(0, MAX_WATCHLIST_ENTRIES);
  persistWatchlist();
  mutateSharedState({ field: "watchlist", id: entry.id, add: true, entry });
  ensureSearchIndexLoaded();
  const hitCount = countWatchlistHits(entry);
  showToast(hitCount > 0 ? `Watching "${query}" (${hitCount} hit${hitCount === 1 ? "" : "s"} today)` : `Watching "${query}"`);
  applyFilters();
}

function removeWatchlistItem(id) {
  if (!id) return;
  const target = state.watchlist.find((w) => w.id === id);
  state.watchlist = state.watchlist.filter((w) => w.id !== id);
  persistWatchlist();
  mutateSharedState({ field: "watchlist", id, add: false });
  if (target) showToast(`Removed watch: ${target.query}`);
  applyFilters();
}

function renderWatchlistBar() {
  const bar = document.getElementById("watchlist-bar");
  const pillsEl = document.getElementById("watchlist-pills");
  if (!bar || !pillsEl) return;

  if (!state.filters.savedOnly) {
    bar.classList.add("hidden");
    return;
  }
  bar.classList.remove("hidden");

  if (!state.watchlist.length) {
    pillsEl.classList.add("hidden");
    pillsEl.innerHTML = "";
    return;
  }

  pillsEl.classList.remove("hidden");
  pillsEl.innerHTML = state.watchlist
    .map((w) => {
      const hits = countWatchlistHits(w);
      const capHtml = w.max_price != null ? `<span class="watchlist-pill-cap">&le;$${esc(w.max_price)}</span>` : "";
      const countCls = hits > 0 ? "watchlist-pill-count" : "watchlist-pill-count is-zero";
      const countText = hits === 1 ? "1 hit" : `${hits} hits`;
      return `<div class="watchlist-pill ${hits > 0 ? "has-hits" : ""}">
        <button type="button" class="watchlist-pill-main" data-action="filter-watch" data-watch-id="${esc(w.id)}" title="Filter deals matching ${esc(w.query)}">
          <span>${esc(w.query)}</span>
          ${capHtml}
          <span class="${countCls}">${esc(countText)}</span>
        </button>
        <button type="button" class="watchlist-pill-remove" data-action="remove-watch" data-watch-id="${esc(w.id)}" aria-label="Remove watch ${esc(w.query)}" title="Remove watch">&times;</button>
      </div>`;
    })
    .join("");
}

function renderSavedArchivedSection() {
  const el = document.getElementById("saved-archived");
  if (!el) return;
  if (!state.filters.savedOnly) {
    el.classList.add("hidden");
    el.innerHTML = "";
    return;
  }
  const { archived } = getSavedViewItems();
  const visibleArchived = state.filters.savedFilter === "gifts"
    ? archived.filter((m) => Boolean(m.giftable))
    : archived;

  if (!visibleArchived.length) {
    el.classList.add("hidden");
    el.innerHTML = "";
    return;
  }

  el.classList.remove("hidden");
  const rowsHtml = visibleArchived
    .map((item) => {
      const href = safeHref(item.url);
      const initial = esc((item.store || "D").slice(0, 2).toUpperCase());
      const thumbHtml = item.image_url
        ? `<img src="${esc(safeHref(item.image_url))}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.classList.remove('hidden');" /><span class="list-thumb-empty hidden">${initial}</span>`
        : `<span class="list-thumb-empty">${initial}</span>`;
      const metaBits = [];
      if (item.store) metaBits.push(item.store);
      if (item.price != null) metaBits.push(fmtUsd(item.price));
      if (item.pct_off != null && item.pct_off > 0) metaBits.push(`${item.pct_off}% off`);
      const ago = timeAgo(item.saved_at);
      if (ago) metaBits.push(`Saved ${ago}`);

      const titleHtml = href !== "#"
        ? `<a class="saved-archived-title" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(item.title || href)}</a>`
        : `<span class="saved-archived-title">${esc(item.title || item.id)}</span>`;

      return `<li class="saved-archived-row">
        <div class="saved-archived-left">
          <div class="list-thumb">${thumbHtml}</div>
          <div class="saved-archived-info">
            ${titleHtml}
            ${metaBits.length ? `<div class="saved-archived-meta">${esc(metaBits.join(" · "))}</div>` : ""}
          </div>
        </div>
        <div class="saved-archived-actions">
          ${href !== "#" ? `<a class="text-btn" href="${esc(href)}" target="_blank" rel="noopener noreferrer">Open</a>` : ""}
          <button type="button" class="text-btn" data-action="unsave-archived" data-id="${esc(item.id)}">Remove</button>
        </div>
      </li>`;
    })
    .join("");

  el.innerHTML = `<h3 class="saved-archived-head">Ended or not in today's scan (${visibleArchived.length})</h3>
    <ul class="saved-archived-list">${rowsHtml}</ul>`;
}

// ---------------------------------------------------------------------------
// Feedback HTML builders (PRESERVES 1a17f17 free-text Report popover!)
// ---------------------------------------------------------------------------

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
        <button type="button" class="report-inline-btn is-submit" data-action="submit-report-note" data-id="${esc(dealId)}">Save note</button>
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
  const noteInput = `<div class="vote-note-row">
    <input type="text" class="vote-note-input" data-vote-note-id="${esc(dealId)}" maxlength="200" placeholder="Optional note (Enter to save)..." value="${esc(voteRec.note || "")}" aria-label="Optional rating note" />
  </div>`;
  return `<div class="vote-reasons-wrap">
    <div class="vote-reasons" role="group" aria-label="Rating reasons">${chips}</div>
    ${noteInput}
  </div>`;
}

// ---------------------------------------------------------------------------
// Rendering: Deals Feed (Grid & List)
// ---------------------------------------------------------------------------

function renderCurrentView(parsedQuery = null) {
  const dealsPanel = document.getElementById("deals-panel");
  const healthPanel = document.getElementById("health-panel");

  if (state.filters.tab === "health") {
    detachSeenObserver();
    dealsPanel.classList.add("hidden");
    healthPanel.classList.remove("hidden");
    renderHealthView();
    return;
  }

  healthPanel.classList.add("hidden");
  dealsPanel.classList.remove("hidden");
  renderDealsFeed(parsedQuery || parseSearchQuery(state.filters.search));
}

function formatScoreLabel(deal) {
  if (state.filters.tab === "trending") {
    const ts = deal.trending_score ?? deal.score;
    if (ts != null) return `${ts}/10`;
  }
  if (deal.kind === "staple" && deal.grade) {
    const g = String(deal.grade);
    const cap = g.charAt(0).toUpperCase() + g.slice(1);
    return deal.score != null ? `${cap} · ${deal.score}/10` : cap;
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

function formatShortGiftTag(deal) {
  if (!isRealGiftDeal(deal)) return "";
  if (Array.isArray(deal.gift_audience) && deal.gift_audience.length > 0) {
    return `Gift: ${deal.gift_audience[0]}`;
  }
  if (typeof deal.gift_audience === "string" && deal.gift_audience.trim()) {
    return `Gift: ${deal.gift_audience.trim()}`;
  }
  return "Giftable";
}

function isDealObservedLow(deal) {
  if (!deal) return false;
  if (deal.is_observed_low === true) return true;
  return Boolean(
    deal.observation_count >= 3 &&
    deal.observed_low != null &&
    deal.price != null &&
    deal.price <= deal.observed_low
  );
}

function buildPriorityPriceSignalHtml(deal) {
  if (isDealObservedLow(deal)) {
    return '<span class="meta-lowest">Lowest seen</span>';
  }
  if (deal.price_drop_pct != null && deal.price_drop_pct > 0) {
    if (deal.price_drop_from != null && deal.price != null && deal.price_drop_from - deal.price >= 5) {
      return `<span class="meta-drop">Dropped ${esc(fmtUsd(deal.price_drop_from - deal.price))}</span>`;
    }
    return `<span class="meta-drop">Price drop ${deal.price_drop_pct}%</span>`;
  }
  return "";
}

function buildMetaLineHtml(deal) {
  const parts = [];
  const onTrending = state.filters.tab === "trending";
  const wlMatch = getDealWatchlistMatch(deal);
  if (wlMatch) {
    parts.push(`<span class="meta-watchlist">Watchlist</span>`);
  }
  if (deal.store) parts.push(esc(deal.store));

  const age = formatDealAge(deal);
  if (age.label) {
    parts.push(age.stale ? `<span class="meta-age-stale">${esc(age.label)}</span>` : esc(age.label));
  }

  if (!onTrending && deal.category) parts.push(esc(deal.category));
  if (deal.upvotes != null && deal.upvotes > 0) {
    parts.push(`<span class="meta-votes">+${Number(deal.upvotes).toLocaleString()} votes</span>`);
  }
  const giftTag = formatShortGiftTag(deal);
  if (giftTag) {
    parts.push(esc(giftTag));
  }
  if (onTrending && deal.category) parts.push(esc(deal.category));
  if (deal.unit_price != null && deal.unit_label) {
    parts.push(esc(`${fmtUsd(deal.unit_price)}/${deal.unit_label}`));
  } else if (deal.pack_summary) {
    parts.push(esc(deal.pack_summary));
  }

  const priceSignal = buildPriorityPriceSignalHtml(deal);
  if (priceSignal) {
    parts.push(priceSignal);
  } else if (deal.community && deal.community.count > 0) {
    parts.push(`${deal.community.count} comment${deal.community.count === 1 ? "" : "s"}`);
  }

  return `<span class="card-meta-inner">${parts.map((p) => `<span class="meta-seg">${p}</span>`).join("")}</span>`;
}

function renderInlineBanner(parsedQuery, currentCount) {
  const banner = document.getElementById("inline-banner");
  if (!banner) return;

  // Case 1: Active search query -> show cross-tab jump & Watch "<query>"
  if (parsedQuery && parsedQuery.hasCriteria) {
    const cross = computeCrossTabMatches(parsedQuery);
    const f = state.filters;
    const tabLabels = { picks: "For you", trending: "Trending", staples: "Staples", all: "All" };
    const otherTabs = [];
    if (f.tab !== "trending" && cross.trending > 0) {
      otherTabs.push({ tab: "trending", label: "Trending", count: cross.trending });
    }
    if (f.tab !== "picks" && cross.picks > 0) {
      otherTabs.push({ tab: "picks", label: "For you", count: cross.picks });
    }
    if (f.tab !== "staples" && cross.staples > 0) {
      otherTabs.push({ tab: "staples", label: "Staples", count: cross.staples });
    }
    const showAllJump = (f.tab !== "all" || f.savedOnly) && cross.all > currentCount;
    const showWatchBtn = Boolean(parsedQuery.cleanWatchQuery && !isQueryInWatchlist(parsedQuery.cleanWatchQuery));

    if (!showAllJump && otherTabs.length === 0 && !state.searchIndexLoading && !(currentCount > 0 && showWatchBtn)) {
      banner.classList.add("hidden");
      banner.innerHTML = "";
      return;
    }
    // If on "all" tab with 0 results, #empty-state handles Watch button cleanly
    if (f.tab === "all" && !f.savedOnly && currentCount === 0 && !state.searchIndexLoading) {
      banner.classList.add("hidden");
      banner.innerHTML = "";
      return;
    }

    const summaryParts = [];
    if (f.savedOnly) {
      summaryParts.push(`<strong>${currentCount}</strong> in Saved`);
    } else {
      summaryParts.push(`<strong>${currentCount}</strong> in ${tabLabels[f.tab] || "tab"}`);
    }
    for (const ot of otherTabs) {
      summaryParts.push(`${ot.count} in ${ot.label}`);
    }
    if (showAllJump) {
      const catalogNote = state.searchIndexLoaded
        ? ` across ${(state.searchIndexTotal || getAllSearchableDeals().length).toLocaleString()} catalog`
        : "";
      summaryParts.push(`${cross.all} in All${catalogNote}`);
    }
    if (state.searchIndexLoading) {
      summaryParts.push("Searching full catalog...");
    }

    const btns = [];
    if (otherTabs.length > 0 && currentCount === 0 && otherTabs[0].count > 0) {
      btns.push(
        `<button type="button" class="inline-banner-btn" data-action="jump-tab" data-tab="${esc(otherTabs[0].tab)}">Show ${otherTabs[0].count} in ${esc(otherTabs[0].label)}</button>`
      );
    }
    if (showAllJump) {
      btns.push(
        `<button type="button" class="inline-banner-btn is-primary" data-action="jump-tab" data-tab="all">Show ${cross.all} in All</button>`
      );
    }
    if (showWatchBtn) {
      btns.push(
        `<button type="button" class="inline-banner-btn" data-action="watch-query">Watch &ldquo;${esc(parsedQuery.cleanWatchQuery)}&rdquo;</button>`
      );
    }

    banner.classList.remove("hidden");
    banner.innerHTML = `<span class="inline-banner-text">${summaryParts.join(" &middot; ")}</span>
      <div class="inline-banner-actions">${btns.join("")}</div>`;
    return;
  }

  // Case 2: On For You tab (no search) with Watchlist hits today
  if (state.filters.tab === "picks" && !state.filters.savedOnly) {
    const hits = state.deals.filter((d) => !state.hidden.has(d.id) && Boolean(getDealWatchlistMatch(d)));
    if (hits.length > 0) {
      banner.classList.remove("hidden");
      const active = Boolean(state.filters.watchlistOnly);
      banner.innerHTML = `<span class="inline-banner-text"><strong>${hits.length} Watchlist hit${hits.length === 1 ? "" : "s"} today</strong> across tracked keywords</span>
        <div class="inline-banner-actions">
          <button type="button" class="inline-banner-btn ${active ? "is-primary" : ""}" data-action="toggle-watchlist-only">${active ? "Show all picks" : "Show hits"}</button>
        </div>`;
      return;
    }
  }

  banner.classList.add("hidden");
  banner.innerHTML = "";
}

function renderDealsFeed(parsedQuery) {
  const grid = document.getElementById("cards-grid");
  const listEl = document.getElementById("deals-list");
  const emptyEl = document.getElementById("empty-state");
  const summaryEl = document.getElementById("result-summary");
  const updatedEl = document.getElementById("updated-at");
  const inlineReset = document.getElementById("inline-reset-btn");

  renderWatchlistBar();
  renderInlineBanner(parsedQuery, state.filtered.length);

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
    detachSeenObserver();
    grid.innerHTML = "";
    listEl.innerHTML = "";
    grid.classList.add("hidden");
    listEl.classList.add("hidden");

    const { archived } = getSavedViewItems();
    if (state.filters.savedOnly && archived.length > 0) {
      emptyEl.classList.add("hidden");
      renderSavedArchivedSection();
      return;
    }

    emptyEl.classList.remove("hidden");
    const emptyTitle = document.getElementById("empty-title");
    if (emptyTitle) {
      if (state.filters.savedOnly) {
        emptyTitle.textContent = state.watchlist.length > 0
          ? "No saved deals yet. Watchlist keywords above alert you on future scans."
          : "No saved deals yet. Tap the heart on any deal or add a Watchlist keyword above.";
      } else if (parsedQuery && parsedQuery.hasCriteria && state.searchIndexLoading) {
        emptyTitle.textContent = "Searching full catalog...";
      } else if (parsedQuery && parsedQuery.hasCriteria) {
        const totalSearched = state.searchIndexLoaded
          ? (state.searchIndexTotal || getAllSearchableDeals().length)
          : state.deals.length;
        emptyTitle.textContent = `0 matches across ${totalSearched.toLocaleString()} scraped deals today.`;
      } else if (state.filters.unseenOnly) {
        emptyTitle.textContent = "You've seen every deal in this view.";
      } else if (state.filters.newOnly24h) {
        emptyTitle.textContent = "No new finds from the last 24 hours in this view.";
      } else if (state.filters.tab === "staples" && !hasAnyActiveFilter()) {
        emptyTitle.textContent = "No recurring staple alerts surfaced in today's scan.";
      } else if (state.filters.tab === "trending" && !hasAnyActiveFilter()) {
        emptyTitle.textContent = "No trending deals surfaced in today's scan.";
      } else {
        emptyTitle.textContent = "No deals match these filters.";
      }
    }

    const emptyActions = document.getElementById("empty-actions");
    if (emptyActions) {
      const watchActionHtml = parsedQuery && parsedQuery.cleanWatchQuery && !isQueryInWatchlist(parsedQuery.cleanWatchQuery)
        ? `<button type="button" id="empty-watch-btn" class="inline-banner-btn is-primary" data-action="watch-query">Watch &ldquo;${esc(parsedQuery.cleanWatchQuery)}&rdquo;</button>`
        : "";
      emptyActions.innerHTML = `${watchActionHtml}<button type="button" id="empty-reset-btn" class="solid-btn">Reset filters</button>`;
    }

    renderSavedArchivedSection();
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

  renderSavedArchivedSection();
  attachSeenObserver();
}

function renderGridView(container) {
  const html = state.filtered
    .map((d) => {
      const saved = state.saved.has(d.id);
      const hidden = state.hidden.has(d.id);
      const visited = state.visited.has(d.id);
      const selected = state.drawerId === d.id;
      const kbdFocused = state.kbdFocusId === d.id;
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
        kbdFocused ? "is-kbd-focused" : "",
        isDown ? "is-downvoted" : "",
        reportRec ? "is-reported-item" : "",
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
        ? `<div class="report-status-line">
            <span class="report-status-text">Reported &middot; ${esc(reportRec.issue)}</span>
            <div class="report-status-actions">
              <button type="button" class="vote-why-btn" data-action="clear-report" data-id="${esc(d.id)}">Undo</button>
              <button type="button" class="vote-why-btn" data-action="hide" data-id="${esc(d.id)}">${hidden ? "Unhide" : "Hide"}</button>
            </div>
          </div>`
        : "";
      const reportPanelHtml = showReport
        ? `<div class="report-panel" data-report-panel="${esc(d.id)}">${buildReportPanelHtml(d.id, reportRec)}</div>`
        : "";

      return `<article class="${cls}" data-id="${esc(d.id)}" tabindex="0" role="button" aria-label="${esc(d.title)}">
        <div class="photo-frame">
          ${photoHtml}
          <div class="card-tools">
            <button type="button" class="tool-icon ${saved ? "is-saved" : ""}" data-action="save" data-id="${esc(d.id)}" aria-label="${saved ? "Remove from saved" : "Save deal"}" title="${saved ? "Saved" : "Save"}">${heartSvg(saved)}</button>
            <button type="button" class="tool-icon tool-icon-hide" data-action="hide" data-id="${esc(d.id)}" aria-label="${hidden ? "Unhide deal" : "Hide deal"}" title="${hidden ? "Unhide" : "Hide"}">${closeSvg()}</button>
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
          <div class="card-body-spacer"></div>
          <div class="card-footer">
            <div class="card-vote-row">
              <div class="vote-btn-group">
                <button type="button" class="vote-btn vote-up ${isUp ? "is-active" : ""}" data-action="vote-up" data-id="${esc(d.id)}" aria-pressed="${isUp}" aria-label="${isUp ? "Clear thumbs up" : "Thumbs up"}" title="Thumbs up">${thumbUpSvg(isUp)}</button>
                <button type="button" class="vote-btn vote-down ${isDown ? "is-active" : ""}" data-action="vote-down" data-id="${esc(d.id)}" aria-pressed="${isDown}" aria-label="${isDown ? "Clear thumbs down" : "Thumbs down"}" title="Thumbs down">${thumbDownSvg(isDown)}</button>
                <button type="button" class="report-btn ${reportRec ? "is-reported" : ""}" data-action="toggle-report" data-id="${esc(d.id)}" aria-expanded="${showReport}" aria-label="Report broken scraper or listing" title="Report broken listing">${flagSvg()}<span>Report</span></button>
              </div>
              <div class="vote-meta">${voteMetaHtml}</div>
              <div class="card-mobile-actions">
                <button type="button" class="vote-btn ${saved ? "is-saved" : ""}" data-action="save" data-id="${esc(d.id)}" aria-label="${saved ? "Remove from saved" : "Save deal"}" title="${saved ? "Saved" : "Save"}">${heartSvg(saved)}</button>
                <button type="button" class="vote-btn" data-action="hide" data-id="${esc(d.id)}" aria-label="${hidden ? "Unhide deal" : "Hide deal"}" title="${hidden ? "Unhide" : "Hide"}">${closeSvg()}</button>
              </div>
            </div>
            ${reportStatusHtml}
            ${reasonsHtml}
            ${reportPanelHtml}
          </div>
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
    <span>Score</span>
    <span></span>
  </div>`;

  const rows = state.filtered
    .map((d) => {
      const saved = state.saved.has(d.id);
      const hidden = state.hidden.has(d.id);
      const visited = state.visited.has(d.id);
      const selected = state.drawerId === d.id;
      const kbdFocused = state.kbdFocusId === d.id;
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
        kbdFocused ? "is-kbd-focused" : "",
        isDown ? "is-downvoted" : "",
        reportRec ? "is-reported-item" : "",
      ]
        .filter(Boolean)
        .join(" ");

      const initial = esc((d.store || "D").slice(0, 2).toUpperCase());
      const thumb = d.image_url
        ? `<img src="${esc(safeHref(d.image_url))}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.classList.remove('hidden');" /><span class="list-thumb-empty hidden">${initial}</span>`
        : `<span class="list-thumb-empty">${initial}</span>`;

      const priceStr = d.price != null ? (d.price === 0 ? "Free" : fmtUsd(d.price)) : "See deal";
      const subPriceParts = [];
      if (d.msrp_verified && d.list_price != null && d.list_price > d.price) {
        subPriceParts.push(`<span class="card-list-price">${esc(fmtUsd(d.list_price))}</span>`);
      }
      if (d.discount_pct != null && d.discount_pct > 0) {
        subPriceParts.push(`<span class="card-discount">${d.discount_pct}% off</span>`);
      }
      if (d.unit_price != null && d.unit_label) {
        subPriceParts.push(esc(`${fmtUsd(d.unit_price)}/${d.unit_label}`));
      } else if (d.pack_summary) {
        subPriceParts.push(esc(d.pack_summary));
      }

      const scoreStr = formatScoreLabel(d) || "-";

      const subParts = [];
      if (getDealWatchlistMatch(d)) {
        subParts.push(`<span class="meta-watchlist">Watchlist</span>`);
      }
      const age = formatDealAge(d);
      if (age.label) {
        subParts.push(age.stale ? `<span class="meta-age-stale">${esc(age.label)}</span>` : esc(age.label));
      }
      if (reportRec) {
        subParts.push(`<span class="list-report-status">Reported &middot; ${esc(reportRec.issue)}</span>`);
      }
      const priceSignal = buildPriorityPriceSignalHtml(d);
      if (priceSignal) subParts.push(priceSignal);
      if (d.upvotes != null && d.upvotes > 0) {
        subParts.push(`<span class="meta-votes">+${Number(d.upvotes).toLocaleString()} votes</span>`);
      }
      const giftTag = formatShortGiftTag(d);
      if (giftTag) subParts.push(esc(giftTag));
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
          ${subPriceParts.length ? `<div class="list-price-sub">${subPriceParts.join(" &middot; ")}</div>` : ""}
        </div>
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
// Detail Drawer + Interactive Price History SVG + Similar Deals + Lightbox
// ---------------------------------------------------------------------------

function openDrawer(id) {
  const deal = state.dealById.get(id);
  if (!deal) return;

  lastDrawerFocus = document.activeElement;
  if (state.drawerId !== id) {
    state.drawerReportOpen = false;
  }
  state.drawerId = id;
  markVisited(id);

  const drawer = document.getElementById("detail-drawer");
  const backdrop = document.getElementById("drawer-backdrop");
  drawer.classList.remove("hidden");
  backdrop.classList.remove("hidden");

  renderDrawer(deal);
  document.querySelectorAll(".card.is-selected, .list-row.is-selected").forEach((el) => el.classList.remove("is-selected"));
  const activeCard = document.querySelector(`[data-id="${CSS.escape(id)}"]`);
  if (activeCard) {
    activeCard.classList.add("is-selected", "is-visited");
  }
}

function closeDrawer() {
  state.drawerId = null;
  state.drawerReportOpen = false;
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

  const validPts = hist
    .map((p) => ({
      date: String(p.date || ""),
      price: Number(p.price),
      ts: p.date ? Date.parse(p.date) : NaN,
    }))
    .filter((p) => Number.isFinite(p.price));
  if (validPts.length < 2) return "";

  const prices = validPts.map((p) => p.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const span = max - min || 1;
  const w = 420;
  const h = 114;
  const padX = 12;
  const padY = 16;
  const plotW = w - padX * 2;
  const plotH = h - padY * 2;

  const validTs = validPts.map((p) => p.ts);
  const hasRealTimeScale = validTs.every((t) => Number.isFinite(t)) && Math.max(...validTs) > Math.min(...validTs);
  const minTs = hasRealTimeScale ? Math.min(...validTs) : 0;
  const spanTs = hasRealTimeScale ? (Math.max(...validTs) - minTs || 1) : 1;

  const coords = validPts.map((pt, i) => {
    const ratio = hasRealTimeScale ? (pt.ts - minTs) / spanTs : i / (validPts.length - 1);
    const x = padX + ratio * plotW;
    const y = padY + plotH - ((pt.price - min) / span) * plotH;
    return { x, y, date: pt.date, shortDate: formatShortDate(pt.date), price: pt.price };
  });

  const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const area = `${coords[0].x.toFixed(1)},${(h - padY).toFixed(1)} ${polyline} ${coords[coords.length - 1].x.toFixed(1)},${(h - padY).toFixed(1)}`;
  const dots = coords
    .map((c, i) => {
      const isLast = i === coords.length - 1;
      return `<g>
        <circle class="price-chart-dot" data-pt-idx="${i}" cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${isLast ? 4 : 3}" fill="${isLast ? "#0f766e" : "#ffffff"}" stroke="#0f766e" stroke-width="2" />
        <circle class="price-chart-hit" data-pt-idx="${i}" data-price="${esc(fmtUsd(c.price))}" data-date="${esc(c.shortDate || c.date)}" data-x="${c.x.toFixed(1)}" data-y="${c.y.toFixed(1)}" cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="11" fill="transparent" tabindex="0" role="button" aria-label="${esc(c.shortDate || c.date)}: ${esc(fmtUsd(c.price))}"><title>${esc(c.shortDate || c.date)}: ${esc(fmtUsd(c.price))}</title></circle>
      </g>`;
    })
    .join("");

  const last = coords[coords.length - 1];
  const firstLabel = coords[0].shortDate || validPts[0].date;
  const lastLabel = last.shortDate || validPts[validPts.length - 1].date;

  return `<div class="drawer-section">
    <h2>Price history</h2>
    <div class="price-chart-wrap" id="price-chart-wrap">
      <div class="price-chart-head">
        <span>Low ${esc(fmtUsd(min))} &middot; High ${esc(fmtUsd(max))} &middot; ${validPts.length} checks</span>
        <span class="price-chart-readout" id="price-chart-readout">Now ${esc(fmtUsd(last.price))} &middot; ${esc(lastLabel)}</span>
      </div>
      <svg class="price-chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Price history from ${esc(firstLabel)} to ${esc(lastLabel)}, range ${esc(fmtUsd(min))} to ${esc(fmtUsd(max))}">
        <line x1="${padX}" y1="${padY}" x2="${w - padX}" y2="${padY}" stroke="#e5e5e2" stroke-dasharray="3 3" />
        <line x1="${padX}" y1="${h - padY}" x2="${w - padX}" y2="${h - padY}" stroke="#e5e5e2" />
        <line id="price-chart-guide" x1="${last.x.toFixed(1)}" y1="${padY}" x2="${last.x.toFixed(1)}" y2="${h - padY}" stroke="#0f766e" stroke-opacity="0.25" stroke-dasharray="2 2" />
        <polygon points="${area}" fill="#0f766e" fill-opacity="0.08" />
        <polyline fill="none" stroke="#0f766e" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" points="${polyline}" />
        ${dots}
      </svg>
      <div class="price-chart-foot">
        <span>${esc(firstLabel)}</span>
        <span>${esc(lastLabel)}</span>
      </div>
    </div>
  </div>`;
}

function wireDrawerChart() {
  const wrap = document.getElementById("price-chart-wrap");
  const readout = document.getElementById("price-chart-readout");
  const guide = document.getElementById("price-chart-guide");
  if (!wrap || !readout) return;

  const hits = wrap.querySelectorAll(".price-chart-hit");
  const dots = wrap.querySelectorAll(".price-chart-dot");
  const selectHit = (hit) => {
    const idx = hit.dataset.ptIdx;
    const price = hit.dataset.price || "";
    const date = hit.dataset.date || "";
    readout.textContent = `${price} · ${date}`;
    if (guide && hit.dataset.x) {
      guide.setAttribute("x1", hit.dataset.x);
      guide.setAttribute("x2", hit.dataset.x);
    }
    dots.forEach((d) => {
      const active = d.dataset.ptIdx === idx;
      d.setAttribute("r", active ? "4.8" : "3");
      d.setAttribute("fill", active ? "#0f766e" : "#ffffff");
    });
  };

  hits.forEach((hit) => {
    hit.addEventListener("pointerenter", () => selectHit(hit));
    hit.addEventListener("focus", () => selectHit(hit));
    hit.addEventListener("click", (e) => {
      e.stopPropagation();
      selectHit(hit);
    });
  });
}

function findSimilarDeals(deal, limit = 3) {
  if (!deal) return [];
  const dealBrand = normalizeFoldedText(deal.brand || "").trim();
  const dealCat = deal.category || "";
  const titleWords = new Set(
    normalizeFoldedText(deal.title || "")
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !["with", "for", "and", "the", "from", "pack", "sale"].includes(w))
  );

  const scored = [];
  for (const cand of state.deals) {
    if (!cand || cand.id === deal.id || state.hidden.has(cand.id)) continue;
    let rel = 0;
    const candBrand = normalizeFoldedText(cand.brand || "").trim();
    if (dealBrand && candBrand && dealBrand === candBrand) rel += 4;
    if (dealCat && cand.category === dealCat) rel += 2;
    const candWords = normalizeFoldedText(cand.title || "")
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/);
    let overlap = 0;
    for (const w of candWords) {
      if (w.length >= 3 && titleWords.has(w)) overlap += 1;
    }
    rel += Math.min(overlap, 4) * 1.5;
    if (rel < 3) continue;
    scored.push({ cand, rel: rel + ((cand.score || 0) * 0.05) });
  }
  scored.sort((a, b) => b.rel - a.rel);
  return scored.slice(0, limit).map((x) => x.cand);
}

function buildSimilarDealsHtml(deal) {
  const sims = findSimilarDeals(deal, 3);
  if (!sims.length) return "";
  const rows = sims
    .map((s) => {
      const initial = esc((s.store || "D").slice(0, 2).toUpperCase());
      const thumb = s.image_url
        ? `<img src="${esc(safeHref(s.image_url))}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.classList.remove('hidden');" /><span class="list-thumb-empty hidden">${initial}</span>`
        : `<span class="list-thumb-empty">${initial}</span>`;
      const meta = [
        s.store,
        s.price != null ? fmtUsd(s.price) : null,
        s.discount_pct ? `${s.discount_pct}% off` : null,
      ]
        .filter(Boolean)
        .join(" · ");
      return `<li>
        <button type="button" class="drawer-similar-item" data-similar-id="${esc(s.id)}">
          <div class="list-thumb">${thumb}</div>
          <div class="drawer-similar-info">
            <div class="drawer-similar-title">${esc(s.title)}</div>
            <div class="drawer-similar-meta">${esc(meta)}</div>
          </div>
        </button>
      </li>`;
    })
    .join("");
  return `<div class="drawer-section">
    <h2>Similar deals</h2>
    <ul class="drawer-similar-list">${rows}</ul>
  </div>`;
}

function buildAltOffersHtml(deal) {
  const offers = Array.isArray(deal.alt_offers) ? deal.alt_offers.filter((o) => o && (o.store || o.url)) : [];
  if (!offers.length) return "";
  const rows = offers
    .map((o) => {
      const href = safeHref(o.url);
      const priceText = o.price != null ? fmtUsd(o.price) : "See deal";
      const label = `Also ${priceText} at ${o.store || "other store"}`;
      if (href === "#") {
        return `<li class="drawer-alt-offer"><span>${esc(label)}</span></li>`;
      }
      return `<li>
        <a class="drawer-alt-offer" href="${esc(href)}" target="_blank" rel="noopener noreferrer">
          <span>Also at ${esc(o.store || "store")}</span>
          <span class="drawer-alt-price">${esc(priceText)} &rarr;</span>
        </a>
      </li>`;
    })
    .join("");
  return `<div class="drawer-section">
    <h2>Other stores</h2>
    <ul class="drawer-alt-offers">${rows}</ul>
  </div>`;
}

function buildDrawerFeedbackHtml(deal) {
  const voteRec = state.votes[deal.id] || null;
  const isUp = voteRec?.vote === "up";
  const isDown = voteRec?.vote === "down";
  const reportRec = state.reports[deal.id] || null;
  const showReport = Boolean(state.drawerReportOpen);
  const reasonsHtml = voteRec ? buildReasonsStripHtml(deal.id, voteRec) : "";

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
    ${reportSectionHtml}
  </div>`;
}

function wireDrawerFeedback(deal) {
  const bar = document.getElementById("drawer-feedback-bar");
  if (!bar) return;

  const upBtn = document.getElementById("drawer-vote-up");
  if (upBtn) upBtn.addEventListener("click", () => setDealVote(deal.id, "up"));

  const downBtn = document.getElementById("drawer-vote-down");
  if (downBtn) downBtn.addEventListener("click", () => setDealVote(deal.id, "down"));

  const reportBtn = document.getElementById("drawer-report-btn");
  if (reportBtn) {
    reportBtn.addEventListener("click", () => {
      state.drawerReportOpen = !state.drawerReportOpen;
      refreshDrawerFeedback(deal);
    });
  }

  bar.addEventListener("click", (e) => {
    const actionBtn = e.target.closest("button[data-action]");
    if (!actionBtn) return;
    e.stopPropagation();
    const act = actionBtn.dataset.action;
    if (act === "vote-reason") {
      setDealVoteReason(deal.id, actionBtn.dataset.reason || "");
    } else if (act === "report-issue") {
      setDealReport(deal.id, actionBtn.dataset.issue || "", { fromDrawer: true });
    } else if (act === "submit-report-note") {
      const inp = bar.querySelector(".report-note-input");
      setDealReportNote(deal.id, inp ? inp.value : "", { fromDrawer: true, collapse: true });
    } else if (act === "clear-report") {
      clearDealReport(deal.id);
    } else if (act === "hide") {
      toggleHide(deal.id);
    }
  });

  const noteInput = bar.querySelector(".vote-note-input");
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
    reportNoteInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        setDealReportNote(deal.id, reportNoteInput.value, { fromDrawer: true, collapse: true });
        reportNoteInput.blur();
      }
    });
    reportNoteInput.addEventListener("blur", (e) => {
      if (e.relatedTarget && bar.contains(e.relatedTarget)) return;
      setDealReportNote(deal.id, reportNoteInput.value, { fromDrawer: true });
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
  const lowNote = isDealObservedLow(deal)
    ? `<p class="drawer-low-note">At observed low (${deal.observation_count} price checks)</p>`
    : "";

  const couponBtn = deal.coupon_code
    ? `<button type="button" class="drawer-secondary-btn" id="drawer-copy-code" data-code="${esc(deal.coupon_code)}">Copy code: ${esc(deal.coupon_code)}</button>`
    : "";
  const copyLinkBtn = href !== "#"
    ? `<button type="button" class="drawer-secondary-btn" id="drawer-copy-link">Copy link</button>`
    : "";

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

  const detailFacts = [];
  const wlMatch = getDealWatchlistMatch(deal);
  if (wlMatch) detailFacts.push({ k: "Watchlist", v: wlMatch });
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
  if (isRealGiftDeal(deal)) {
    const giftAud = Array.isArray(deal.gift_audience) ? deal.gift_audience.join(", ") : deal.gift_audience;
    detailFacts.push({ k: "Gift idea", v: giftAud || deal.gift_for || "Yes" });
  }
  if (deal.category) detailFacts.push({ k: "Category", v: deal.category });
  if (deal.store) detailFacts.push({ k: "Store", v: deal.store });
  if (deal.source && deal.source !== deal.store) detailFacts.push({ k: "Source", v: deal.source });
  if (deal.brand) detailFacts.push({ k: "Brand", v: deal.brand });
  const age = formatDealAge(deal, { inDrawer: true });
  if (age.label) {
    detailFacts.push({ k: "First seen", v: age.label });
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
    ${lowNote}
    <div class="drawer-cta-row">
      <a class="drawer-primary-link" id="drawer-visit-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">View at ${esc(deal.store || "store")} &rarr;</a>
      ${copyLinkBtn}
      ${couponBtn}
    </div>
    ${buildDrawerFeedbackHtml(deal)}
    ${buildAltOffersHtml(deal)}
    <div class="drawer-section">
      <h2>Pricing breakdown</h2>
      ${renderFacts(pricingFacts)}
    </div>
    ${buildPriceHistoryChartHtml(deal)}
    ${whyHtml}
    ${communityHtml}
    ${buildSimilarDealsHtml(deal)}
    <p class="drawer-kbd-hint">Shortcuts: Left/Right to step, U thumbs up, D thumbs down, R report, S save, Esc to close.</p>
  `;

  wireDrawerFeedback(deal);
  wireDrawerChart();

  const img = document.getElementById("drawer-main-img");
  if (img) {
    img.addEventListener("click", () => openLightbox(deal.image_url, deal.title));
  }

  const copyLinkEl = document.getElementById("drawer-copy-link");
  if (copyLinkEl) {
    copyLinkEl.addEventListener("click", () => {
      copyToClipboard(href, "Copied deal link");
    });
  }

  const codeBtn = document.getElementById("drawer-copy-code");
  if (codeBtn) {
    codeBtn.addEventListener("click", () => {
      const code = codeBtn.dataset.code || "";
      copyToClipboard(code, `Copied code: ${code}`);
    });
  }

  const visitLink = document.getElementById("drawer-visit-link");
  if (visitLink) {
    visitLink.addEventListener("click", () => markVisited(deal.id));
  }

  body.querySelectorAll("[data-similar-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const simId = btn.dataset.similarId;
      if (simId) openDrawer(simId);
    });
  });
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
// Health View + Muted Brands Unmute + Mac-Offline Separation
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

function isMacOfflineScraper(row) {
  if (!row || row.status !== "error") return false;
  if (row.error_type === "mac_offline" || row.mac_offline === true) return true;
  const err = String(row.last_error || "");
  return /mac\s*use\b.*\bunavailable|mac\s*chrome.*unavailable|mac\s*offline|mac-only|chrome_needs_allow|skipped.*mac/i.test(err);
}

function effectiveHealthStatus(row) {
  if (!row) return "healthy";
  if (isMacOfflineScraper(row)) return "mac_offline";
  return row.status || "healthy";
}

function getActiveMutedBrands() {
  const brandStats = new Map();
  for (const rec of Object.values(state.votes || {})) {
    if (!rec || !rec.brand) continue;
    const key = String(rec.brand).toLowerCase().trim();
    if (!key) continue;
    if (!brandStats.has(key)) brandStats.set(key, { up: 0, down: 0, explicit: false, label: rec.brand });
    const st = brandStats.get(key);
    if (rec.vote === "up") st.up += 1;
    else if (rec.vote === "down") {
      st.down += 1;
      if (String(rec.reason || "").toLowerCase() === "mute brand") st.explicit = true;
    }
  }

  const muted = new Map();
  for (const b of Array.isArray(state.healthData?.muted_brands) ? state.healthData.muted_brands : []) {
    const key = String(b || "").toLowerCase().trim();
    if (key && !state.unmutedBrands.has(key)) {
      muted.set(key, String(b).trim());
    }
  }
  for (const [key, st] of brandStats.entries()) {
    if (state.unmutedBrands.has(key)) continue;
    if (st.explicit || (st.down >= 2 && st.up === 0)) {
      if (!muted.has(key)) muted.set(key, st.label);
    }
  }
  return Array.from(muted.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, label]) => ({ key, label }));
}

function unmuteBrand(brandKey) {
  const key = String(brandKey || "").toLowerCase().trim();
  if (!key) return;
  state.unmutedBrands.add(key);
  persistUnmutedBrands();

  // Also clear explicit "Mute brand" tag on any local votes for that brand
  let changedVote = false;
  for (const [id, rec] of Object.entries(state.votes)) {
    if (!rec || !rec.brand) continue;
    if (rec.brand.toLowerCase().trim() === key && String(rec.reason || "").toLowerCase() === "mute brand") {
      const next = { ...rec, reason: "", at: new Date().toISOString() };
      state.votes[id] = next;
      mutateSharedState({ field: "vote", id, entry: next });
      changedVote = true;
    }
  }
  if (changedVote) persistVotes();

  mutateSharedState({ field: "unmutedBrand", id: key, brand: key, add: true });
  showToast(`Unmuted brand: ${key}`);
  renderHealthView();
}

function renderHealthMutedBrands() {
  const el = document.getElementById("health-muted-brands");
  if (!el) return;
  const muted = getActiveMutedBrands();
  if (!muted.length) {
    el.classList.add("hidden");
    el.innerHTML = "";
    return;
  }
  el.classList.remove("hidden");
  el.classList.add("health-muted-panel");
  const pills = muted
    .map(
      (b) => `<span class="muted-brand-pill">
        <span>${esc(b.label)}</span>
        <button type="button" class="muted-unmute-btn" data-action="unmute-brand" data-brand="${esc(b.key)}">Unmute</button>
      </span>`
    )
    .join("");
  el.innerHTML = `<div class="health-section-head">
      <h3>Muted brands (${muted.length})</h3>
    </div>
    <div class="muted-brand-list">${pills}</div>`;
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
  renderHealthMutedBrands();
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
  const allScrapers = Array.isArray(data.scrapers) ? data.scrapers : [];
  const macOfflineCount = allScrapers.filter(isMacOfflineScraper).length;
  const cloudtopErrCount = allScrapers.filter((r) => r.status === "error" && !isMacOfflineScraper(r)).length;
  const errSub = macOfflineCount > 0 || cloudtopErrCount > 0
    ? `<div class="health-stat-sub">${cloudtopErrCount} Cloudtop error${cloudtopErrCount === 1 ? "" : "s"} &middot; ${macOfflineCount} Mac offline</div>`
    : "";

  summaryEl.innerHTML = `
    <div class="health-stat">
      <div class="health-stat-label">Sources healthy</div>
      <div class="health-stat-val">${s.sources_healthy ?? 0} / ${s.sources_total ?? 0}</div>
      ${errSub}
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

  let rows = allScrapers.slice();
  if (state.healthStatusFilter === "cloudtop_error") {
    rows = rows.filter((r) => effectiveHealthStatus(r) === "error");
  } else if (state.healthStatusFilter === "mac_offline") {
    rows = rows.filter((r) => effectiveHealthStatus(r) === "mac_offline");
  } else if (state.healthStatusFilter !== "all") {
    rows = rows.filter((r) => r.status === state.healthStatusFilter);
  }

  const hQuery = normalizeFoldedText(state.healthSearch || "").trim();
  if (hQuery) {
    rows = rows.filter((r) => {
      const hay = normalizeFoldedText(`${r.name || ""} ${r.last_error || ""} ${effectiveHealthStatus(r)}`);
      return hay.includes(hQuery);
    });
  }

  const statusOrder = { error: 0, mac_offline: 1, warn: 2, healthy: 3, disabled: 4 };
  const key = state.healthSortKey;
  const dir = state.healthSortAsc ? 1 : -1;

  rows.sort((a, b) => {
    if (key === "name") return a.name.localeCompare(b.name) * dir;
    if (key === "status") {
      const sa = effectiveHealthStatus(a);
      const sb = effectiveHealthStatus(b);
      const diff = (statusOrder[sa] ?? 9) - (statusOrder[sb] ?? 9);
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
    mac_offline: "Mac offline",
    disabled: "Disabled",
  };

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="8">No sources match this filter. <button type="button" class="inline-banner-btn" id="health-reset-filter-btn" style="margin-left:8px;">Reset filter</button></td></tr>`;
  } else {
    const htmlParts = [];
    let lastGroup = null;
    const showGroups = state.healthSortKey === "status" && state.healthStatusFilter === "all" && !hQuery;
    const groupNames = {
      error: "Cloudtop errors",
      mac_offline: "Mac offline (skipped on Cloudtop-only run)",
      warn: "Warnings / quiet sources",
      healthy: "Healthy sources",
      disabled: "Disabled",
    };

    for (const r of rows) {
      const effStatus = effectiveHealthStatus(r);
      if (showGroups && effStatus !== lastGroup) {
        lastGroup = effStatus;
        htmlParts.push(`<tr class="health-group-divider"><td colspan="8">${esc(groupNames[effStatus] || effStatus)}</td></tr>`);
      }
      const stCls = effStatus === "mac_offline" ? "status-mac-offline" : `status-${r.status || "healthy"}`;
      const deltaStr = r.delta_pct != null
        ? `<span class="${r.delta_pct >= 0 ? "delta-pos" : "delta-neg"}">${r.delta_pct > 0 ? "+" : ""}${r.delta_pct}%</span>`
        : "-";
      const note = r.last_error || (r.silent_days > 0 ? `${r.silent_days}d quiet` : "");
      const repCount = countReportsForScraper(r.name, state.reports);
      const repBadge = repCount > 0
        ? `<span class="health-report-count">${repCount} report${repCount === 1 ? "" : "s"}</span>`
        : "";
      const mobileNote = note ? `<div class="health-mobile-note">${esc(note)}</div>` : "";
      htmlParts.push(`<tr>
        <td><strong>${esc(r.name)}</strong>${repBadge}${mobileNote}</td>
        <td><span class="status-cell ${stCls}">${esc(statusLabels[effStatus] || effStatus)}</span></td>
        <td class="num">${(r.current_deals ?? 0).toLocaleString()}</td>
        <td class="num">${r.median_7d != null ? r.median_7d.toLocaleString() : "-"}</td>
        <td class="num">${deltaStr}</td>
        <td>${buildSparklineSvg(r.series_14d)}</td>
        <td class="num">${esc(fmtMs(r.last_ms))}</td>
        <td class="health-note">${esc(note)}</td>
      </tr>`);
    }
    tbody.innerHTML = htmlParts.join("");
  }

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
// Mutations (Save, Hide, Visited, Votes, Reports)
// ---------------------------------------------------------------------------

function toggleSave(id) {
  if (!id) return;
  let added = false;
  let meta = null;
  if (state.saved.has(id)) {
    state.saved.delete(id);
    delete state.savedMeta[id];
    showToast("Removed from saved");
  } else {
    state.saved.add(id);
    state.hidden.delete(id);
    added = true;
    const deal = state.dealById.get(id);
    if (deal) {
      meta = buildSavedMetaEntry(deal, state.savedMeta[id]);
      state.savedMeta[id] = meta;
    }
    state.savedMeta = normalizeSavedMetaMap(state.savedMeta, state.saved);
    showToast("Saved");
  }
  if (state.filters.unseenOnly) state.unseenPassThroughIds.add(id);
  persistSet(STORAGE_SAVED, state.saved);
  persistSavedMeta();
  persistSet(STORAGE_HIDDEN, state.hidden);
  mutateSharedState({ field: "saved", id, add: added, ...(meta ? { meta } : {}) });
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
    delete state.savedMeta[id];
    added = true;
    showToast("Deal hidden");
    if (state.drawerId === id && !state.filters.showHidden) {
      closeDrawer();
    }
  }
  persistSet(STORAGE_HIDDEN, state.hidden);
  persistSet(STORAGE_SAVED, state.saved);
  persistSavedMeta();
  mutateSharedState({ field: "hidden", id, add: added });
  applyFilters();
  if (state.drawerId === id) {
    updateDrawerHeaderButtons();
    const deal = state.dealById.get(id);
    if (deal) refreshDrawerFeedback(deal);
  }
}

function getCurrentVoteContext() {
  if (state.filters.tab === "trending") {
    return state.filters.giftableOnly ? "gifts" : "trending";
  }
  if (state.filters.tab === "staples") return "staples";
  return "for_you";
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
    context: prev?.context || getCurrentVoteContext(),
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

  if (state.filters.unseenOnly) state.unseenPassThroughIds.add(id);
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
    state.unmutedBrands.delete(entry.brand.toLowerCase().trim());
    persistUnmutedBrands();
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
  renderDealsFeed(parseSearchQuery(state.filters.search));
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

function getDraftReportNote(id, fromDrawer = false) {
  if (!id || typeof document === "undefined") return null;
  const scope = fromDrawer ? document.getElementById("drawer-feedback-bar") : document;
  if (!scope) return null;
  const inputs = scope.querySelectorAll(".report-note-input");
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
    renderDealsFeed(parseSearchQuery(state.filters.search));
  }
}

function setDealReport(id, issue, opts = {}) {
  if (!id) return;
  const cleanIssue = sanitizeVoteText(issue, 64);
  if (!cleanIssue) return;
  const { toastMsg = null, expand = true, fromDrawer = false } = opts;
  const deal = state.dealById.get(id) || null;
  const prev = state.reports[id] || null;
  const draftNote = opts.note !== undefined ? opts.note : getDraftReportNote(id, fromDrawer);
  const overrides = draftNote != null ? { note: draftNote } : {};
  const entry = buildReportEntry(deal || { id }, cleanIssue, prev, overrides);
  if (!entry.id) entry.id = id;
  state.reports[id] = entry;
  if (expand && !fromDrawer) state.expandedReportIds.add(id);
  if (fromDrawer) state.drawerReportOpen = true;
  if (state.filters.unseenOnly) state.unseenPassThroughIds.add(id);
  persistReports();
  mutateSharedState({ field: "report", id, entry });
  showToast(toastMsg || `Reported: ${cleanIssue}`);
  applyFilters();
  if (state.drawerId === id && deal) {
    refreshDrawerFeedback(deal);
  }
}

function setDealReportNote(id, rawNote, opts = {}) {
  if (!id) return;
  const { fromDrawer = false, collapse = false } = opts;
  const prev = state.reports[id] || null;
  const cleanNote = sanitizeVoteText(rawNote, 400);
  if (!prev) {
    if (!cleanNote) {
      if (collapse) {
        if (fromDrawer) {
          state.drawerReportOpen = false;
          const d = state.dealById.get(id);
          if (d) refreshDrawerFeedback(d);
        } else {
          state.expandedReportIds.delete(id);
          applyFilters();
        }
      }
      return;
    }
    const deal = state.dealById.get(id) || null;
    const entry = buildReportEntry(deal || { id }, "Other", null, { note: cleanNote });
    if (!entry.id) entry.id = id;
    state.reports[id] = entry;
    if (collapse) {
      if (fromDrawer) state.drawerReportOpen = false;
      else state.expandedReportIds.delete(id);
    } else {
      if (!fromDrawer) state.expandedReportIds.add(id);
      if (fromDrawer) state.drawerReportOpen = true;
    }
    persistReports();
    mutateSharedState({ field: "report", id, entry });
    showToast("Report saved");
    applyFilters();
    if (state.drawerId === id && deal) {
      refreshDrawerFeedback(deal);
    }
    return;
  }
  if (cleanNote === (prev.note || "")) {
    if (collapse) {
      if (fromDrawer) {
        state.drawerReportOpen = false;
        const d = state.dealById.get(id);
        if (d) refreshDrawerFeedback(d);
      } else {
        state.expandedReportIds.delete(id);
        applyFilters();
      }
    }
    return;
  }
  const deal = state.dealById.get(id) || null;
  const entry = buildReportEntry(deal || { id }, prev.issue || "Other", prev, { note: cleanNote });
  if (!entry.id) entry.id = id;
  state.reports[id] = entry;
  if (collapse) {
    if (fromDrawer) state.drawerReportOpen = false;
    else state.expandedReportIds.delete(id);
  }
  persistReports();
  mutateSharedState({ field: "report", id, entry });
  showToast(cleanNote ? "Report note saved" : "Report note cleared");
  if (collapse && !fromDrawer) {
    applyFilters();
  } else {
    updateHeaderCounts();
  }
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
  if (state.drawerId === id) state.drawerReportOpen = false;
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
  if (!id) return;
  const deal = findDealById(id);
  if (deal) markDealsScrolledSeen([id], { fromCurrentView: true });
  if (state.visited.has(id)) return;
  state.visited.add(id);
  persistSet(STORAGE_VISITED, state.visited);
  updateHeaderCounts();
}

// ---------------------------------------------------------------------------
// Scroll-past & viewport dwell "Seen" tracker (powers "Not seen" filter)
// ---------------------------------------------------------------------------

let seenObserver = null;
let seenScrollRaf = null;
let seenSyncTimer = null;
let feedObservedScrollStart = 0;
const seenDwellTimers = new Map();
const seenViewportEnteredAt = new Map();
const pendingSeenBatch = new Set();

function findDealById(id) {
  if (!id) return null;
  const direct = state.dealById.get(id);
  if (direct) return direct;
  if (state.searchIndexLoaded && state.searchIndexDeals.length > 0) {
    for (let i = 0; i < state.searchIndexDeals.length; i += 1) {
      if (state.searchIndexDeals[i].id === id) return state.searchIndexDeals[i];
    }
  }
  return null;
}

function getHeaderBottom() {
  const header = document.getElementById("site-header");
  if (!header) return 60;
  const r = header.getBoundingClientRect();
  return Math.max(0, r.bottom);
}

function updateUnseenBadgeOnly() {
  const isHealth = state.filters.tab === "health";
  const activeBase = dealsForTab(isHealth ? "picks" : state.filters.tab).filter((d) => !state.hidden.has(d.id));
  const unseenN = activeBase.filter((d) => !isSeenOrInteracted(d)).length;
  setCountBadge("unseen-count", unseenN);
}

function flushSeenSync() {
  if (seenSyncTimer) {
    clearTimeout(seenSyncTimer);
    seenSyncTimer = null;
  }
  if (pendingSeenBatch.size === 0) return;
  const ids = Array.from(pendingSeenBatch);
  pendingSeenBatch.clear();
  mutateSharedState({ field: "seen", id: "seen_batch", ids });
}

function scheduleSeenSync() {
  if (seenSyncTimer) return;
  seenSyncTimer = setTimeout(() => {
    seenSyncTimer = null;
    flushSeenSync();
  }, SEEN_SYNC_DEBOUNCE_MS);
}

function markDealsScrolledSeen(ids, { fromCurrentView = true } = {}) {
  if (!Array.isArray(ids) || ids.length === 0) return false;
  let addedAny = false;
  for (let i = 0; i < ids.length; i += 1) {
    const id = ids[i];
    if (!id) continue;
    const deal = findDealById(id);
    const key = deal ? getDealSeenKey(deal) : id;
    if (!key) continue;
    const alreadySeen = state.seen.has(key) || (deal && state.seen.has(deal.id));
    if (alreadySeen) continue;
    state.seen.add(key);
    pendingSeenBatch.add(key);
    if (fromCurrentView && state.filters.unseenOnly) {
      state.unseenPassThroughIds.add(id);
    }
    addedAny = true;
  }
  if (!addedAny) return false;
  trimSeenSetInPlace(state.seen);
  persistSet(STORAGE_SEEN, state.seen);
  updateUnseenBadgeOnly();
  scheduleSeenSync();
  return true;
}

function clearSeenDwellTimers() {
  for (const timerId of seenDwellTimers.values()) {
    clearTimeout(timerId);
  }
  seenDwellTimers.clear();
  seenViewportEnteredAt.clear();
}

function detachSeenObserver() {
  if (seenObserver) {
    seenObserver.disconnect();
    seenObserver = null;
  }
  clearSeenDwellTimers();
}

function getActiveFeedContainer() {
  if (state.filters.tab === "health" || state.filters.savedOnly) return null;
  return state.filters.layout === "list"
    ? document.getElementById("deals-list")
    : document.getElementById("cards-grid");
}

function sweepScrolledPastDeals({ includeVisibleDwelledMs = 0 } = {}) {
  const container = getActiveFeedContainer();
  if (!container || container.classList.contains("hidden")) return;
  const headerBottom = getHeaderBottom();
  const scrollThreshold = headerBottom + 16;
  const hasScrolledDown = typeof window !== "undefined" && window.scrollY > feedObservedScrollStart + 20;
  const now = Date.now();
  const passedIds = [];

  const nodes = container.querySelectorAll("[data-id]");
  for (let i = 0; i < nodes.length; i += 1) {
    const el = nodes[i];
    const id = el.dataset.id;
    if (!id) continue;
    const rect = el.getBoundingClientRect();
    if (rect.height === 0) continue;

    // 1. Card scrolled completely above the sticky header -> scrolled past!
    if (rect.bottom <= scrollThreshold) {
      if (hasScrolledDown || seenViewportEnteredAt.has(id)) {
        passedIds.push(id);
      }
      continue;
    }

    // 2. Optional flush of cards currently visible on screen (e.g. on tab switch/hide)
    if (includeVisibleDwelledMs > 0 && rect.top < window.innerHeight && rect.bottom > headerBottom) {
      const enteredAt = seenViewportEnteredAt.get(id);
      if (enteredAt && now - enteredAt >= includeVisibleDwelledMs) {
        passedIds.push(id);
      }
    }

    // DOM is top-to-bottom; once below viewport we can stop scanning.
    if (rect.top > window.innerHeight + 40) break;
  }

  if (passedIds.length > 0) {
    markDealsScrolledSeen(passedIds, { fromCurrentView: true });
  }
}

function attachSeenObserver() {
  detachSeenObserver();
  const container = getActiveFeedContainer();
  if (!container || container.classList.contains("hidden")) return;
  if (typeof IntersectionObserver === "undefined") return;

  feedObservedScrollStart = typeof window !== "undefined" ? window.scrollY : 0;
  const nodes = container.querySelectorAll("[data-id]");
  if (!nodes.length) return;

  seenObserver = new IntersectionObserver(
    (entries) => {
      if (document.hidden || state.filters.tab === "health" || state.filters.savedOnly) return;
      const headerBottom = getHeaderBottom();
      const scrollThreshold = headerBottom + 16;
      const scrolledPastBatch = [];

      for (let i = 0; i < entries.length; i += 1) {
        const entry = entries[i];
        const id = entry.target && entry.target.dataset ? entry.target.dataset.id : "";
        if (!id) continue;

        if (entry.isIntersecting && entry.intersectionRatio >= 0.35) {
          if (!seenViewportEnteredAt.has(id)) {
            seenViewportEnteredAt.set(id, Date.now());
          }
          const deal = findDealById(id);
          if (deal && !isDealScrolledSeen(deal) && !seenDwellTimers.has(id)) {
            const tid = setTimeout(() => {
              seenDwellTimers.delete(id);
              if (document.hidden || state.filters.tab === "health" || state.filters.savedOnly) return;
              markDealsScrolledSeen([id], { fromCurrentView: true });
            }, SEEN_DWELL_MS);
            seenDwellTimers.set(id, tid);
          }
        } else {
          const existingTimer = seenDwellTimers.get(id);
          if (existingTimer) {
            clearTimeout(existingTimer);
            seenDwellTimers.delete(id);
          }
          if (
            !entry.isIntersecting &&
            entry.boundingClientRect &&
            entry.boundingClientRect.height > 0 &&
            entry.boundingClientRect.bottom <= scrollThreshold &&
            (seenViewportEnteredAt.has(id) || window.scrollY > feedObservedScrollStart + 20)
          ) {
            scrolledPastBatch.push(id);
          }
        }
      }

      if (scrolledPastBatch.length > 0) {
        markDealsScrolledSeen(scrolledPastBatch, { fromCurrentView: true });
      }
    },
    { threshold: [0, 0.35] }
  );

  for (let i = 0; i < nodes.length; i += 1) {
    seenObserver.observe(nodes[i]);
  }
}

function handleFeedScrollForSeen() {
  if (seenScrollRaf !== null) return;
  seenScrollRaf = requestAnimationFrame(() => {
    seenScrollRaf = null;
    if (document.hidden || state.filters.tab === "health" || state.filters.savedOnly) return;
    sweepScrolledPastDeals();
  });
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
// Popover, Navigation & Controls wiring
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

  setVal("search-input", f.tab === "health" ? state.healthSearch : f.search);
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

function setTab(tab) {
  if (!VALID_TABS.has(tab)) return;
  const prevTab = state.filters.tab;
  state.filters.tab = tab;
  if (prevTab === "trending" && tab !== "trending" && state.filters.giftableOnly) {
    state.filters.giftableOnly = false;
    state.filters.giftAudience = "all";
    state.filters.giftBudget = "all";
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

function moveKbdFocus(delta) {
  if (!state.filtered.length || state.filters.tab === "health") return;
  const curIdx = state.kbdFocusId ? state.filtered.findIndex((d) => d.id === state.kbdFocusId) : -1;
  const nextIdx = curIdx < 0
    ? (delta > 0 ? 0 : state.filtered.length - 1)
    : Math.max(0, Math.min(state.filtered.length - 1, curIdx + delta));
  const targetDeal = state.filtered[nextIdx];
  if (!targetDeal) return;
  state.kbdFocusId = targetDeal.id;
  document.querySelectorAll(".is-kbd-focused").forEach((el) => el.classList.remove("is-kbd-focused"));
  const el = document.querySelector(`[data-id="${CSS.escape(targetDeal.id)}"]`);
  if (el) {
    el.classList.add("is-kbd-focused");
    el.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
}

function wireEvents() {
  // Search input (lazy-loads search-index.json on focus or first keystroke)
  const searchEl = document.getElementById("search-input");
  searchEl.addEventListener("focus", () => {
    if (state.filters.tab !== "health") ensureSearchIndexLoaded();
  });
  searchEl.addEventListener("input", () => {
    if (state.filters.tab !== "health") ensureSearchIndexLoaded();
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      if (state.filters.tab === "health") {
        state.healthSearch = searchEl.value;
        renderHealthView();
      } else {
        state.filters.search = searchEl.value;
        applyFilters();
      }
    }, 100);
  });
  searchEl.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (searchEl.value.trim()) {
        searchEl.value = "";
        if (state.filters.tab === "health") {
          state.healthSearch = "";
          renderHealthView();
        } else {
          state.filters.search = "";
          applyFilters();
        }
      } else {
        searchEl.blur();
      }
    }
  });

  // Tabs
  document.getElementById("tab-control").addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-item[data-tab]");
    if (!btn) return;
    sweepScrolledPastDeals({ includeVisibleDwelledMs: 350 });
    resetUnseenPassThrough();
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
      renderDealsFeed(parseSearchQuery(state.filters.search));
    }
  });

  // Quick toggles
  document.getElementById("new-24h-btn").addEventListener("click", () => {
    state.filters.newOnly24h = !state.filters.newOnly24h;
    if (state.filters.tab === "health") state.filters.tab = "picks";
    persistFilters();
    applyFilters();
  });

  document.getElementById("drops-only-btn").addEventListener("click", () => {
    state.filters.dropsOnly = !state.filters.dropsOnly;
    if (state.filters.tab === "health") state.filters.tab = "picks";
    persistFilters();
    applyFilters();
  });

  document.getElementById("unseen-only-btn").addEventListener("click", () => {
    sweepScrolledPastDeals({ includeVisibleDwelledMs: 350 });
    state.filters.unseenOnly = !state.filters.unseenOnly;
    if (state.filters.tab === "health") state.filters.tab = "picks";
    resetUnseenPassThrough();
    persistFilters();
    applyFilters();
    if (state.filters.unseenOnly && typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  });

  document.getElementById("saved-btn").addEventListener("click", () => {
    state.filters.savedOnly = !state.filters.savedOnly;
    if (state.filters.tab === "health") state.filters.tab = "picks";
    if (state.filters.savedOnly) ensureSearchIndexLoaded();
    persistFilters();
    applyFilters();
  });

  // Saved gifts toggle
  const savedGiftsToggle = document.getElementById("saved-gifts-toggle");
  if (savedGiftsToggle) {
    savedGiftsToggle.addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-item[data-saved-filter]");
      if (!btn) return;
      state.filters.savedFilter = btn.dataset.savedFilter || "all";
      persistFilters();
      applyFilters();
    });
  }

  // Gift Finder Sub-Bar pills
  const giftSubbar = document.getElementById("gift-subbar");
  if (giftSubbar) {
    giftSubbar.addEventListener("click", (e) => {
      const audBtn = e.target.closest("[data-audience]");
      if (audBtn) {
        state.filters.giftAudience = audBtn.dataset.audience || "all";
        persistFilters();
        applyFilters();
        return;
      }
      const budBtn = e.target.closest("[data-budget]");
      if (budBtn) {
        state.filters.giftBudget = budBtn.dataset.budget || "all";
        persistFilters();
        applyFilters();
      }
    });
  }

  // Watchlist form & pills
  const wlForm = document.getElementById("watchlist-form");
  if (wlForm) {
    wlForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const qInput = document.getElementById("watchlist-query-input");
      const pInput = document.getElementById("watchlist-price-input");
      const qVal = qInput ? qInput.value.trim() : "";
      if (!qVal) {
        if (qInput) qInput.focus();
        return;
      }
      const pVal = pInput && pInput.value.trim() ? Number(pInput.value) : null;
      addWatchlistItem(qVal, pVal);
      if (qInput) qInput.value = "";
      if (pInput) pInput.value = "";
    });
  }

  const wlPills = document.getElementById("watchlist-pills");
  if (wlPills) {
    wlPills.addEventListener("click", (e) => {
      const rmBtn = e.target.closest("button[data-action='remove-watch']");
      if (rmBtn) {
        e.stopPropagation();
        removeWatchlistItem(rmBtn.dataset.watchId);
        return;
      }
      const filterBtn = e.target.closest("button[data-action='filter-watch']");
      if (filterBtn) {
        const w = state.watchlist.find((x) => x.id === filterBtn.dataset.watchId);
        if (!w) return;
        const q = w.max_price != null ? `${w.query} <=${w.max_price}` : w.query;
        state.filters.savedOnly = false;
        state.filters.tab = "all";
        state.filters.search = q;
        searchEl.value = q;
        ensureSearchIndexLoaded();
        persistFilters();
        syncFilterControlsFromState();
        applyFilters();
      }
    });
  }

  // Inline banner actions (cross-tab jump, Watch "<query>", Watchlist hits filter)
  const inlineBanner = document.getElementById("inline-banner");
  if (inlineBanner) {
    inlineBanner.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-action]");
      if (!btn) return;
      const act = btn.dataset.action;
      if (act === "jump-tab") {
        const targetTab = btn.dataset.tab;
        state.filters.savedOnly = false;
        if (targetTab === "all") ensureSearchIndexLoaded();
        setTab(targetTab);
      } else if (act === "watch-query") {
        const parsed = parseSearchQuery(state.filters.search);
        addWatchlistItem(parsed.cleanWatchQuery || state.filters.search, parsed.maxPrice);
      } else if (act === "toggle-watchlist-only") {
        state.filters.watchlistOnly = !state.filters.watchlistOnly;
        applyFilters();
      }
    });
  }

  // Empty state delegated actions (Watch "<query>" or Reset filters)
  const emptyActions = document.getElementById("empty-actions");
  if (emptyActions) {
    emptyActions.addEventListener("click", (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;
      if (btn.id === "empty-reset-btn") {
        resetFilters();
      } else if (btn.dataset.action === "watch-query") {
        const parsed = parseSearchQuery(state.filters.search);
        addWatchlistItem(parsed.cleanWatchQuery || state.filters.search, parsed.maxPrice);
      }
    });
  }

  // Saved archived remove action
  const savedArchived = document.getElementById("saved-archived");
  if (savedArchived) {
    savedArchived.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-action='unsave-archived']");
      if (!btn) return;
      toggleSave(btn.dataset.id);
    });
  }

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
      if (!state.filters.giftableOnly) {
        state.filters.giftAudience = "all";
        state.filters.giftBudget = "all";
      }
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

  // Copy shortlist (clean store + % off formatted lines)
  document.getElementById("copy-saved-btn").addEventListener("click", () => {
    const { active, archived } = getSavedViewItems();
    const giftsOnly = state.filters.savedFilter === "gifts";
    const items = [];
    for (const d of active) {
      if (giftsOnly && !isRealGiftDeal(d)) continue;
      items.push({
        title: d.title,
        price: d.price,
        pctOff: d.discount_pct,
        store: d.store || d.source || "",
        url: safeHref(d.url),
      });
    }
    for (const m of archived) {
      if (giftsOnly && !m.giftable) continue;
      items.push({
        title: m.title,
        price: m.price,
        pctOff: m.pct_off,
        store: m.store || "",
        url: safeHref(m.url),
      });
    }
    if (!items.length) return;
    const lines = items.map((it) => {
      const pricePart = it.price != null ? fmtUsd(it.price) : "See deal";
      const metaBits = [];
      if (it.pctOff != null && it.pctOff > 0) metaBits.push(`${it.pctOff}% off`);
      if (it.store) metaBits.push(it.store);
      const metaSuffix = metaBits.length ? ` (${metaBits.join(", ")})` : "";
      const urlPart = it.url && it.url !== "#" ? ` ${it.url}` : "";
      return `- ${it.title} - ${pricePart}${metaSuffix}${urlPart}`;
    });
    copyToClipboard(lines.join("\n"), `Copied ${items.length} deal${items.length === 1 ? "" : "s"}`);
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
        setDealReportNote(id, inp ? inp.value : "", { collapse: true });
      } else if (act === "clear-report") clearDealReport(id);
      return;
    }
    if (e.target.closest(".report-panel, .vote-reasons-wrap, input, textarea, select")) {
      e.stopPropagation();
      return;
    }
    const itemEl = e.target.closest("[data-id]");
    if (itemEl) {
      openDrawer(itemEl.dataset.id);
    }
  };
  const handleFeedKey = (e) => {
    const reportInput = e.target.closest(".report-note-input");
    if (reportInput) {
      if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        setDealReportNote(reportInput.dataset.reportNoteId || "", reportInput.value, { collapse: true });
        reportInput.blur();
      }
      return;
    }
    const voteInput = e.target.closest(".vote-note-input");
    if (voteInput) {
      if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        setDealVoteNote(voteInput.dataset.voteNoteId || "", voteInput.value);
        voteInput.blur();
      }
      return;
    }
    if (e.key !== "Enter" && e.key !== " ") return;
    if (e.target.closest("button[data-action], .report-panel, .vote-reasons-wrap, input, textarea, select")) return;
    const itemEl = e.target.closest("[data-id]");
    if (itemEl) {
      e.preventDefault();
      openDrawer(itemEl.dataset.id);
    }
  };
  const handleFeedFocusOut = (e) => {
    const reportInput = e.target.closest(".report-note-input");
    if (reportInput) {
      const panel = reportInput.closest(".report-panel");
      if (panel && e.relatedTarget && panel.contains(e.relatedTarget)) return;
      setDealReportNote(reportInput.dataset.reportNoteId || "", reportInput.value);
      return;
    }
    const voteInput = e.target.closest(".vote-note-input");
    if (voteInput) {
      setDealVoteNote(voteInput.dataset.voteNoteId || "", voteInput.value);
    }
  };

  const cardsGrid = document.getElementById("cards-grid");
  const dealsList = document.getElementById("deals-list");
  cardsGrid.addEventListener("click", handleFeedClick);
  cardsGrid.addEventListener("keydown", handleFeedKey);
  cardsGrid.addEventListener("focusout", handleFeedFocusOut);
  dealsList.addEventListener("click", handleFeedClick);
  dealsList.addEventListener("keydown", handleFeedKey);
  dealsList.addEventListener("focusout", handleFeedFocusOut);

  // Health tab reported issues & muted brands actions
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

  const healthMutedEl = document.getElementById("health-muted-brands");
  if (healthMutedEl) {
    healthMutedEl.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-action='unmute-brand']");
      if (btn) {
        unmuteBrand(btn.dataset.brand);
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
  document.getElementById("health-tbody").addEventListener("click", (e) => {
    const resetBtn = e.target.closest("#health-reset-filter-btn");
    if (!resetBtn) return;
    state.healthSearch = "";
    state.healthStatusFilter = "all";
    const statusSel = document.getElementById("health-status-filter");
    if (statusSel) statusSel.value = "all";
    if (state.filters.tab === "health") searchEl.value = "";
    renderHealthView();
  });
  window.addEventListener("resize", updateHeaderCounts);

  // Keyboard shortcuts (drawer + feed-level j/k/Enter/u/d/s/r)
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
        const deal = state.dealById.get(state.drawerId);
        if (deal) {
          state.drawerReportOpen = !state.drawerReportOpen;
          refreshDrawerFeedback(deal);
        }
      } else if (e.key === "s" || e.key === "S") {
        e.preventDefault();
        toggleSave(state.drawerId);
      }
      return;
    }

    // Feed-level keyboard triage
    if (state.filters.tab !== "health") {
      if (e.key === "j" || e.key === "ArrowDown") {
        e.preventDefault();
        moveKbdFocus(1);
      } else if (e.key === "k" || e.key === "ArrowUp") {
        e.preventDefault();
        moveKbdFocus(-1);
      } else if (e.key === "Enter" && state.kbdFocusId && !document.activeElement?.closest("[data-id]")) {
        e.preventDefault();
        openDrawer(state.kbdFocusId);
      } else if (state.kbdFocusId) {
        if (e.key === "u" || e.key === "U") {
          e.preventDefault();
          setDealVote(state.kbdFocusId, "up");
        } else if (e.key === "d" || e.key === "D") {
          e.preventDefault();
          setDealVote(state.kbdFocusId, "down");
        } else if (e.key === "s" || e.key === "S") {
          e.preventDefault();
          toggleSave(state.kbdFocusId);
        } else if (e.key === "r" || e.key === "R") {
          e.preventDefault();
          toggleReportPanel(state.kbdFocusId);
        }
      }
    }
  });

  // Track scrolled-past deals for "Not seen" + flush on hide/unload
  window.addEventListener("scroll", handleFeedScrollForSeen, { passive: true });
  window.addEventListener("pagehide", () => {
    sweepScrolledPastDeals({ includeVisibleDwelledMs: 350 });
    flushSeenSync();
  });

  // Cross-device sync on focus / tab return / reconnect
  window.addEventListener("focus", () => pullSharedState(false));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      sweepScrolledPastDeals({ includeVisibleDwelledMs: 350 });
      flushSeenSync();
    } else if (document.visibilityState === "visible") {
      pullSharedState(false);
    }
  });
  window.addEventListener("online", () => pullSharedState(false));

  // Hash navigation (#health, #tab=trending&gifts=1&audience=partner&budget=50-150, #q=..., #vote=..., #report=...)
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
      applyHashTabNavigation(tabLink);
    }
  });
}

// ---------------------------------------------------------------------------
// Email deep-link tab, search, vote & report handlers
// ---------------------------------------------------------------------------

function parseHashTab(hashStr) {
  const raw = String(hashStr || "").replace(/^#/, "").replace(/&amp;/gi, "&");
  if (!raw) return null;
  if (raw.toLowerCase() === "health") return { tab: "health", gifts: null, audience: null, budget: null, q: null };
  const lower = raw.toLowerCase();
  if (!lower.includes("tab=") && !lower.includes("q=")) return null;
  const params = new URLSearchParams(raw);
  const tabRaw = String(params.get("tab") || "").trim().toLowerCase();
  const tab = VALID_TABS.has(tabRaw) ? tabRaw : (params.has("q") ? "all" : null);
  if (!tab) return null;
  const giftsParam = params.get("gifts");
  let gifts = null;
  if (giftsParam === "1" || giftsParam === "true") gifts = true;
  else if (giftsParam === "0" || giftsParam === "false") gifts = false;

  const audRaw = String(params.get("audience") || "").trim().toLowerCase();
  const audience = GIFT_AUDIENCE_ALIASES[audRaw] || null;
  const budRaw = String(params.get("budget") || "").trim().toLowerCase();
  const budget = GIFT_BUDGET_ALIASES[budRaw] || null;
  const q = params.has("q") ? String(params.get("q") || "").trim() : null;

  return { tab, gifts, audience, budget, q };
}

function applyHashTabNavigation(tabLink) {
  if (!tabLink) return;
  state.filters.savedOnly = false;
  if (tabLink.gifts !== null) state.filters.giftableOnly = tabLink.gifts;
  if (tabLink.audience) state.filters.giftAudience = tabLink.audience;
  if (tabLink.budget) state.filters.giftBudget = tabLink.budget;
  if (tabLink.q !== null) {
    if (tabLink.tab === "health") {
      state.healthSearch = tabLink.q;
    } else {
      state.filters.search = tabLink.q;
      if (tabLink.q) ensureSearchIndexLoaded();
    }
  }
  if (state.filters.tab !== tabLink.tab) {
    state.filters.tab = tabLink.tab;
    if (tabLink.tab === "health") closeDrawer();
  }
  persistFilters();
  syncFilterControlsFromState();
  applyFilters();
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

async function resolveDealByIdWithSearchFallback(id) {
  const direct = state.dealById.get(id);
  if (direct) return direct;
  await ensureSearchIndexLoaded();
  return state.dealById.get(id) || null;
}

async function applyHashReportDeepLink(reportLink) {
  if (!reportLink) return;
  const deal = await resolveDealByIdWithSearchFallback(reportLink.id);
  if (deal) {
    if (state.filters.tab === "health") {
      state.filters.tab = deal.kind === "trending" ? "trending" : (deal.kind === "catalog" ? "all" : "picks");
      persistFilters();
    }
    state.drawerReportOpen = true;
    if (reportLink.issue) {
      setDealReport(deal.id, reportLink.issue, {
        expand: false,
        fromDrawer: true,
        toastMsg: `Reported: ${reportLink.issue}`,
      });
    } else {
      applyFilters();
    }
    openDrawer(deal.id);
    state.drawerReportOpen = true;
    refreshDrawerFeedback(deal);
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

async function applyHashVoteDeepLink(voteLink) {
  if (!voteLink) return;
  const deal = await resolveDealByIdWithSearchFallback(voteLink.id);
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
    if (pendingHashTab.gifts !== null) state.filters.giftableOnly = pendingHashTab.gifts;
    if (pendingHashTab.audience) state.filters.giftAudience = pendingHashTab.audience;
    if (pendingHashTab.budget) state.filters.giftBudget = pendingHashTab.budget;
    if (pendingHashTab.q !== null) {
      state.filters.search = pendingHashTab.q;
      if (pendingHashTab.q) ensureSearchIndexLoaded();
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
    state.dealByUrl = new Map();
    for (const d of state.deals) {
      const nu = normalizeDealUrl(d.url);
      if (nu && !state.dealByUrl.has(nu)) state.dealByUrl.set(nu, d);
    }

    if (healthRes && healthRes.ok) {
      state.healthData = await healthRes.json();
    }

    if (state.filters.tab === "picks" && !state.deals.some((d) => d.kind === "pick" || d.kind === "staple") && state.deals.length > 0) {
      state.filters.tab = "all";
    }

    populateSelectOptions();
    applyFilters();

    await pullSharedState(true);
    if (pendingHashReport) {
      await applyHashReportDeepLink(pendingHashReport);
    } else if (pendingHashVote) {
      await applyHashVoteDeepLink(pendingHashVote);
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
