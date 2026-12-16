/* Deal Hunter - Gallery-white editorial deal workspace */

const STORAGE_SAVED = "dh_saved_v1";
const STORAGE_HIDDEN = "dh_hidden_v1";
const STORAGE_VISITED = "dh_visited_v1";
const STORAGE_FILTERS = "dh_filters_v1";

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
  verifiedMsrpOnly: false,
  hasCommunityOnly: false,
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
  filters: loadSavedFilters(),
  drawerId: null,
  healthSortKey: "status",
  healthSortAsc: true,
  healthStatusFilter: "all",
};

let searchTimer = null;
let lastDrawerFocus = null;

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
  try {
    localStorage.setItem(key, JSON.stringify(Array.from(setObj)));
  } catch {}
}

function persistFilters() {
  try {
    const toSave = { ...state.filters, search: "" };
    localStorage.setItem(STORAGE_FILTERS, JSON.stringify(toSave));
  } catch {}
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

// ---------------------------------------------------------------------------
// Filtering & sorting
// ---------------------------------------------------------------------------

function isStapleDeal(deal) {
  return deal && (deal.kind === "staple" || deal.match_type === "Recurring staple");
}

function dealsForTab(tab) {
  if (tab === "staples") return state.deals.filter(isStapleDeal);
  if (tab === "picks") return state.deals.filter((d) => d.kind === "pick" || d.kind === "staple");
  return state.deals;
}

function isSeenOrInteracted(deal) {
  return state.visited.has(deal.id) || state.saved.has(deal.id) || state.hidden.has(deal.id);
}

function countActivePopoverFilters() {
  const f = state.filters;
  let n = 0;
  if (f.category !== "all") n++;
  if (f.store !== "all") n++;
  if (Number(f.minDiscount) > 0) n++;
  if (Number(f.maxPrice) > 0) n++;
  if (f.verifiedMsrpOnly) n++;
  if (f.hasCommunityOnly) n++;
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

    if (q) {
      const hay = `${d.title || ""} ${d.brand || ""} ${d.store || ""} ${d.source || ""} ${d.category || ""} ${d.reason || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  // Sort
  const kindRank = { staple: 0, pick: 1, catalog: 2 };
  list.sort((a, b) => {
    if (f.sort === "discount") {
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
    }

    // Default / tie-breaker: higher score first -> photo cards first within same tier -> staples -> price drop -> discount
    const scoreDiff = (b.score || 0) - (a.score || 0);
    if (scoreDiff !== 0) return scoreDiff;
    const imgDiff = (b.image_url ? 1 : 0) - (a.image_url ? 1 : 0);
    if (imgDiff !== 0) return imgDiff;
    if (kindRank[a.kind] !== kindRank[b.kind]) return kindRank[a.kind] - kindRank[b.kind];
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
  const staplesCount = visiblePool.filter(isStapleDeal).length;
  const allCount = visiblePool.length;

  setText("tab-count-picks", picksCount > 0 ? String(picksCount) : "");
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
  const popFilterN = countActivePopoverFilters();

  setCountBadge("drops-count", dropsN);
  setCountBadge("unseen-count", unseenN);
  setCountBadge("saved-count", savedN);
  setCountBadge("filters-count", popFilterN);
  setText("hidden-count", String(hiddenN));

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
  if (deal.kind === "staple" && deal.grade) {
    const g = String(deal.grade);
    return g.charAt(0).toUpperCase() + g.slice(1);
  }
  if (deal.score != null) return `${deal.score}/10`;
  return "";
}

function buildMetaLineHtml(deal) {
  const parts = [];
  if (deal.store) parts.push(esc(deal.store));
  if (deal.category) parts.push(esc(deal.category));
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

      const cls = [
        "card",
        saved ? "has-saved" : "",
        hidden ? "is-hidden-item" : "",
        visited ? "is-visited" : "",
        selected ? "is-selected" : "",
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
      const reasonHtml = d.reason ? `<p class="card-reason">${esc(d.reason)}</p>` : "";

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
          ${reasonHtml}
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

      const cls = [
        "list-row",
        hidden ? "is-hidden-item" : "",
        visited ? "is-visited" : "",
        selected ? "is-selected" : "",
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

      return `<div class="${cls}" data-id="${esc(d.id)}" role="button" tabindex="0">
        <div class="list-thumb">${thumb}</div>
        <div class="list-main">
          <div class="list-title">${esc(d.title)}</div>
          <div class="list-sub">${esc(d.reason || d.category || "")}</div>
        </div>
        <div class="list-store">${esc(d.store || d.source || "")}</div>
        <div class="list-pricing">
          <div class="list-price-cur">${esc(priceStr)}</div>
          ${subPriceParts.length ? `<div class="list-price-sub">${subPriceParts.join(" ")}</div>` : ""}
        </div>
        <div class="list-unit">${esc(unitStr)}</div>
        <div class="list-score">${esc(scoreStr)}</div>
        <div class="list-actions">
          <button type="button" class="tool-icon ${saved ? "is-saved" : ""}" data-action="save" data-id="${esc(d.id)}" aria-label="${saved ? "Remove from saved" : "Save deal"}">${heartSvg(saved)}</button>
          <button type="button" class="tool-icon" data-action="hide" data-id="${esc(d.id)}" aria-label="${hidden ? "Unhide deal" : "Hide deal"}">${closeSvg()}</button>
        </div>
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
  if (deal.score != null) detailFacts.push({ k: "Conviction", v: `${deal.score}/10` });
  if (deal.category) detailFacts.push({ k: "Category", v: deal.category });
  if (deal.store) detailFacts.push({ k: "Store", v: deal.store });
  if (deal.source && deal.source !== deal.store) detailFacts.push({ k: "Source", v: deal.source });
  if (deal.brand) detailFacts.push({ k: "Brand", v: deal.brand });
  if (deal.posted_at) {
    const ago = timeAgo(deal.posted_at);
    if (ago) detailFacts.push({ k: "Posted", v: ago });
  }
  if (Array.isArray(deal.available_sizes) && deal.available_sizes.length > 0) {
    detailFacts.push({ k: "Available sizes", v: deal.available_sizes.join(", ") });
  }

  const renderFacts = (items) =>
    `<ul class="facts-list">${items
      .map((it) => `<li><span class="fact-k">${esc(it.k)}</span><span class="fact-v">${esc(it.v)}</span></li>`)
      .join("")}</ul>`;

  // Why it matched section
  const whyHtml = `
    <div class="drawer-section">
      <h2>Why it matched</h2>
      ${deal.reason ? `<p class="drawer-prose">${esc(deal.reason)}</p>` : ""}
      ${detailFacts.length ? `<div style="margin-top:${deal.reason ? "14px" : "0"}">${renderFacts(detailFacts)}</div>` : ""}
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
    <div class="drawer-section">
      <h2>Pricing breakdown</h2>
      ${renderFacts(pricingFacts)}
    </div>
    ${buildPriceHistoryChartHtml(deal)}
    ${whyHtml}
    ${communityHtml}
    <p class="drawer-kbd-hint">Use left and right arrow keys to step through deals, Esc to close.</p>
  `;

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

function renderHealthView() {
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
          return `<tr>
            <td><strong>${esc(r.name)}</strong></td>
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
  if (state.saved.has(id)) {
    state.saved.delete(id);
    showToast("Removed from saved");
  } else {
    state.saved.add(id);
    state.hidden.delete(id);
    showToast("Saved");
  }
  persistSet(STORAGE_SAVED, state.saved);
  persistSet(STORAGE_HIDDEN, state.hidden);
  applyFilters();
  if (state.drawerId === id) updateDrawerHeaderButtons();
}

function toggleHide(id) {
  if (!id) return;
  if (state.hidden.has(id)) {
    state.hidden.delete(id);
    showToast("Restored deal");
  } else {
    state.hidden.add(id);
    state.saved.delete(id);
    showToast("Deal hidden");
    if (state.drawerId === id && !state.filters.showHidden) {
      closeDrawer();
    }
  }
  persistSet(STORAGE_HIDDEN, state.hidden);
  persistSet(STORAGE_SAVED, state.saved);
  applyFilters();
  if (state.drawerId === id) updateDrawerHeaderButtons();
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
  setCheck("filter-verified-msrp", f.verifiedMsrpOnly);
  setCheck("filter-community", f.hasCommunityOnly);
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

function setTab(tab) {
  if (!["picks", "staples", "all", "health"].includes(tab)) return;
  state.filters.tab = tab;
  if (tab === "health") {
    state.filters.savedOnly = false;
    closeDrawer();
    if (window.location.hash !== "#health") {
      history.replaceState(null, "", "#health");
    }
  } else if (window.location.hash === "#health") {
    history.replaceState(null, "", window.location.pathname + window.location.search);
  }
  persistFilters();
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
  document.getElementById("filter-show-hidden").addEventListener("change", (e) => {
    state.filters.showHidden = e.target.checked;
    persistFilters();
    applyFilters();
  });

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
      if (actionBtn.dataset.action === "save") toggleSave(id);
      else if (actionBtn.dataset.action === "hide") toggleHide(id);
      return;
    }
    const itemEl = e.target.closest("[data-id]");
    if (itemEl) {
      openDrawer(itemEl.dataset.id);
    }
  };
  const handleFeedKey = (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    if (e.target.closest("button[data-action]")) return;
    const itemEl = e.target.closest("[data-id]");
    if (itemEl) {
      e.preventDefault();
      openDrawer(itemEl.dataset.id);
    }
  };

  const cardsGrid = document.getElementById("cards-grid");
  const dealsList = document.getElementById("deals-list");
  cardsGrid.addEventListener("click", handleFeedClick);
  cardsGrid.addEventListener("keydown", handleFeedKey);
  dealsList.addEventListener("click", handleFeedClick);
  dealsList.addEventListener("keydown", handleFeedKey);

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
      }
    }
  });

  // Hash navigation (#health)
  window.addEventListener("hashchange", () => {
    if (window.location.hash === "#health" && state.filters.tab !== "health") {
      setTab("health");
    }
  });
}

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------

async function init() {
  wireEvents();
  if (window.location.hash === "#health") {
    state.filters.tab = "health";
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
