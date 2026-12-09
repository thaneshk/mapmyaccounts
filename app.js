const DATA_URL = "data/accounts.json";
const STORAGE_KEY = "map-my-accounts-import-v1";
const PROFILES_KEY = "map-my-accounts-profiles-v1";
const ACTIVE_PROFILE_KEY = "map-my-accounts-active-profile-v1";
const ACCESS_KEY = "map-my-accounts-access";
const SHARED_PASSWORD = "letsgotoclub";
const APP_VERSION = "2026-12-09.1";
const DEFAULT_CENTER = [39.5, -98.35];
const DEFAULT_ZOOM = 3;
const palette = ["#178b7c", "#d76545", "#6b59b5", "#2377a8", "#b07515", "#c34267", "#477547", "#865337"];

const elements = {
  accessGate: document.querySelector("#access-gate"),
  accessForm: document.querySelector("#access-form"),
  accessPassword: document.querySelector("#access-password"),
  accessError: document.querySelector("#access-error"),
  appShell: document.querySelector(".app-shell"),
  search: document.querySelector("#search-input"),
  adFilter: document.querySelector("#ad-filter"),
  accountCount: document.querySelector("#account-count"),
  adCount: document.querySelector("#ad-count"),
  visibleCount: document.querySelector("#visible-count"),
  accountList: document.querySelector("#account-list"),
  uploadButton: document.querySelector("#upload-button"),
  resetButton: document.querySelector("#reset-button"),
  fileInput: document.querySelector("#file-input"),
  status: document.querySelector("#status"),
  badge: document.querySelector("#dataset-badge"),
  sidebar: document.querySelector(".sidebar"),
  mobilePanelButton: document.querySelector("#mobile-panel-button"),
  lockButton: document.querySelector("#lock-button"),
  profileAvatar: document.querySelector("#profile-avatar"),
  profileSelect: document.querySelector("#profile-select"),
  createProfileButton: document.querySelector("#create-profile-button"),
  profileDialog: document.querySelector("#profile-dialog"),
  profileForm: document.querySelector("#profile-form"),
  profileName: document.querySelector("#profile-name"),
  profileFormError: document.querySelector("#profile-form-error"),
  profileDialogClose: document.querySelector("#profile-dialog-close"),
  profileCancelButton: document.querySelector("#profile-cancel-button"),
};

function unlockApp() {
  sessionStorage.setItem(ACCESS_KEY, "granted");
  window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  document.body.classList.remove("is-locked");
  document.body.classList.add("is-unlocked");
  elements.appShell.removeAttribute("aria-hidden");
  requestAnimationFrame(() => {
    map.invalidateSize();
    applyMapView();
  });
  window.setTimeout(() => {
    map.invalidateSize();
    applyMapView();
  }, 120);
}

function lockApp() {
  sessionStorage.removeItem(ACCESS_KEY);
  window.location.reload();
}

const map = L.map("map", { zoomControl: false, worldCopyJump: true }).setView(DEFAULT_CENTER, DEFAULT_ZOOM);
L.control.zoom({ position: "bottomright" }).addTo(map);
L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
}).addTo(map);

const clusters = L.markerClusterGroup({
  showCoverageOnHover: false,
  maxClusterRadius: 42,
  spiderfyOnMaxZoom: true,
});
map.addLayer(clusters);

let defaultData = [];
let activeData = [];
let markerById = new Map();
let currentViewMode = "default";
let profiles = [];
let activeProfileId = "";

function profileInitials(name) {
  const parts = String(name || "Default").trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "D";
}

function activeProfile() {
  return profiles.find((profile) => profile.id === activeProfileId) || null;
}

function saveProfiles() {
  localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
  if (activeProfileId) localStorage.setItem(ACTIVE_PROFILE_KEY, activeProfileId);
  else localStorage.removeItem(ACTIVE_PROFILE_KEY);
}

function renderProfiles() {
  elements.profileSelect.replaceChildren(new Option("Default workspace", ""));
  profiles.forEach((profile) => elements.profileSelect.add(new Option(profile.name, profile.id)));
  elements.profileSelect.value = activeProfileId;
  const profile = activeProfile();
  elements.profileAvatar.textContent = profileInitials(profile?.name);
  elements.profileAvatar.title = profile ? profile.name : "Default workspace";
  elements.uploadButton.disabled = !profile;
  elements.uploadButton.title = profile ? `Upload a sheet for ${profile.name}` : "Create a profile before uploading a sheet";
}

function applyActiveProfile(announce = true) {
  const profile = activeProfile();
  renderProfiles();
  if (!profile) {
    applyDataset(defaultData, "Researched HQ dataset", false, "default");
    if (announce) setStatus("Create or choose a profile to upload your own account sheet.");
    return;
  }
  if (Array.isArray(profile.dataset) && profile.dataset.length) {
    applyDataset(profile.dataset, `${profile.name} · ${profile.fileName || "Imported dataset"}`);
    if (announce) setStatus(`Showing ${profile.name}'s uploaded account sheet.`);
  } else {
    applyDataset(defaultData, `${profile.name} · Default dataset`, false, "default");
    if (announce) setStatus(`${profile.name} is using the default account sheet.`);
  }
}

function openProfileDialog() {
  elements.profileForm.reset();
  elements.profileFormError.textContent = "";
  elements.profileDialog.showModal();
  window.setTimeout(() => elements.profileName.focus(), 0);
}

function closeProfileDialog() {
  elements.profileDialog.close();
}

function createProfile(name) {
  const cleanName = String(name).trim().replace(/\s+/g, " ");
  if (!cleanName) throw new Error("Enter your name to create a profile.");
  if (profiles.some((profile) => profile.name.toLowerCase() === cleanName.toLowerCase())) {
    throw new Error("A profile with that name already exists on this browser.");
  }
  const profile = {
    id: `profile-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: cleanName,
    createdAt: new Date().toISOString(),
  };
  profiles.push(profile);
  activeProfileId = profile.id;
  saveProfiles();
  applyActiveProfile(false);
  setStatus(`${profile.name}'s profile is ready. Upload an Excel or CSV file to replace the default sheet.`);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function colorFor(value) {
  let hash = 0;
  for (const character of value) hash = (hash * 31 + character.charCodeAt(0)) | 0;
  return palette[Math.abs(hash) % palette.length];
}

function markerIcon(ad) {
  return L.divIcon({
    className: "",
    html: `<div class="account-marker" style="background:${colorFor(ad)}"><span></span></div>`,
    iconSize: [28, 34],
    iconAnchor: [14, 32],
    popupAnchor: [0, -30],
  });
}

function popupHtml(record) {
  return `<div class="popup-account">${escapeHtml(record.account)}</div>
    <div class="popup-address">${escapeHtml(record.address)}</div>
    <div class="popup-ad">AD · ${escapeHtml(record.ad)}</div>`;
}

function setStatus(message, isError = false) {
  elements.status.textContent = message;
  elements.status.classList.toggle("error", isError);
}

function populateAdFilter() {
  const previous = elements.adFilter.value;
  const ads = [...new Set(activeData.map((record) => record.ad).filter(Boolean))].sort();
  elements.adFilter.replaceChildren(new Option("All account directors", ""));
  ads.forEach((ad) => elements.adFilter.add(new Option(ad, ad)));
  if (ads.includes(previous)) elements.adFilter.value = previous;
  elements.accountCount.textContent = activeData.length;
  elements.adCount.textContent = ads.length;
}

function filteredData() {
  const query = elements.search.value.trim().toLowerCase();
  const ad = elements.adFilter.value;
  return activeData.filter((record) => {
    const matchesAd = !ad || record.ad === ad;
    const haystack = `${record.account} ${record.address} ${record.ad}`.toLowerCase();
    return matchesAd && (!query || haystack.includes(query));
  });
}

function focusRecord(record) {
  const marker = markerById.get(record.id);
  if (!marker) return;
  clusters.zoomToShowLayer(marker, () => {
    map.setView(marker.getLatLng(), Math.max(map.getZoom(), 10), { animate: true });
    marker.openPopup();
  });
  if (window.innerWidth <= 820) toggleMobilePanel(false);
}

function render(adjustView = false) {
  const records = filteredData();
  clusters.clearLayers();
  markerById = new Map();

  records.forEach((record) => {
    if (!Number.isFinite(record.lat) || !Number.isFinite(record.lng)) return;
    const marker = L.marker([record.lat, record.lng], { icon: markerIcon(record.ad), title: record.account })
      .bindPopup(popupHtml(record));
    markerById.set(record.id, marker);
    clusters.addLayer(marker);
  });

  elements.accountList.replaceChildren();
  if (!records.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No accounts match these filters.";
    elements.accountList.append(empty);
  } else {
    const fragment = document.createDocumentFragment();
    records.forEach((record) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "account-card";
      button.innerHTML = `<strong>${escapeHtml(record.account)}</strong><span>${escapeHtml(record.address)}</span><span class="ad-line">${escapeHtml(record.ad)}</span>`;
      button.addEventListener("click", () => focusRecord(record));
      fragment.append(button);
    });
    elements.accountList.append(fragment);
  }
  elements.visibleCount.textContent = `${records.length} shown`;
  if (adjustView) updateViewForFilteredRecords(records);
}

function fitRecords(records, maxZoom = 7) {
  const located = records.filter((record) => Number.isFinite(record.lat) && Number.isFinite(record.lng));
  if (!located.length) return;
  if (located.length === 1) {
    map.setView([located[0].lat, located[0].lng], maxZoom, { animate: true });
    return;
  }
  const bounds = L.latLngBounds(located.map((record) => [record.lat, record.lng]));
  map.fitBounds(bounds, { padding: [58, 58], maxZoom });
}

function fitAll() {
  fitRecords(activeData, 5);
}

function updateViewForFilteredRecords(records) {
  const hasFilter = elements.search.value.trim() || elements.adFilter.value;
  if (hasFilter) {
    fitRecords(records, 7);
  } else {
    applyMapView();
  }
}

function applyMapView() {
  if (currentViewMode === "default") {
    map.setView(DEFAULT_CENTER, DEFAULT_ZOOM, { animate: false });
  } else {
    fitAll();
  }
}

function applyDataset(records, label, persist = false, viewMode = "fit") {
  activeData = records.map((record, index) => ({ ...record, id: index + 1 }));
  currentViewMode = viewMode;
  populateAdFilter();
  elements.search.value = "";
  elements.adFilter.value = "";
  elements.badge.textContent = label;
  if (persist) {
    const profile = activeProfile();
    if (profile) {
      profile.dataset = activeData;
      profile.updatedAt = new Date().toISOString();
      saveProfiles();
    }
  }
  render();
  applyMapView();
}

function normalizeKey(value) {
  return String(value ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function rowsFromWorkbook(workbook) {
  for (const sheetName of workbook.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, defval: "" });
    const headerRowIndex = rows.slice(0, 20).findIndex((row) => {
      const headers = row.map(normalizeKey);
      return headers.some((value) => ["ad", "account director"].includes(value))
        && headers.some((value) => ["account", "account name"].includes(value));
    });
    if (headerRowIndex >= 0) {
      const headers = rows[headerRowIndex].map(normalizeKey);
      const adIndex = headers.findIndex((value) => ["ad", "account director"].includes(value));
      const accountIndex = headers.findIndex((value) => ["account", "account name"].includes(value));
      const addressIndex = headers.findIndex((value) => ["address", "hq address", "headquarters address"].includes(value));
      return rows
        .slice(headerRowIndex + 1)
        .filter((row) => row[adIndex] && row[accountIndex])
        .map((row) => ({
          ad: String(row[adIndex]).trim(),
          account: String(row[accountIndex]).trim(),
          address: addressIndex >= 0 ? String(row[addressIndex]).trim() : "",
        }));
    }
  }
  throw new Error('No sheet has both "AD" and "Account" columns.');
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function queryGeocoder(query) {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  url.searchParams.set("q", query);
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`Location lookup failed (${response.status}).`);
  const [result] = await response.json();
  return result ? { lat: Number(result.lat), lng: Number(result.lon), displayName: result.display_name } : null;
}

async function locateImportedRows(rows) {
  const byAccount = new Map(defaultData.map((record) => [normalizeKey(record.account), record]));
  const cache = new Map();
  const located = [];
  let unresolved = 0;

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    setStatus(`Locating ${index + 1} of ${rows.length}: ${row.account}`);
    const known = byAccount.get(normalizeKey(row.account));
    if (known && (!row.address || normalizeKey(row.address) === normalizeKey(known.address))) {
      located.push({ ...row, address: row.address || known.address, lat: known.lat, lng: known.lng });
      continue;
    }

    const lookupText = row.address || row.account;
    if (!cache.has(normalizeKey(lookupText))) {
      const parts = lookupText.split(",").map((part) => part.trim()).filter(Boolean);
      const queries = [...new Set([lookupText, parts.slice(-3).join(", "), parts.slice(-2).join(", ")].filter(Boolean))];
      let match = null;
      for (const query of queries) {
        match = await queryGeocoder(query);
        await wait(1100);
        if (match) break;
      }
      cache.set(normalizeKey(lookupText), match);
    }

    const match = cache.get(normalizeKey(lookupText));
    if (match) {
      located.push({ ...row, address: row.address || match.displayName, lat: match.lat, lng: match.lng });
    } else {
      unresolved += 1;
    }
  }
  return { located, unresolved };
}

async function importFile(file) {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const rows = rowsFromWorkbook(workbook);
  if (!rows.length) throw new Error("The file has no account rows.");
  const result = await locateImportedRows(rows);
  if (!result.located.length) throw new Error("No account locations could be mapped.");
  const profile = activeProfile();
  if (!profile) throw new Error("Create or choose a profile before uploading a sheet.");
  profile.fileName = file.name;
  applyDataset(result.located, `${profile.name} · ${file.name}`, true);
  const message = result.unresolved
    ? `Mapped ${result.located.length} accounts; ${result.unresolved} could not be located.`
    : `Mapped all ${result.located.length} accounts from ${file.name}.`;
  setStatus(message, Boolean(result.unresolved));
}

function toggleMobilePanel(force) {
  const open = typeof force === "boolean" ? force : !elements.sidebar.classList.contains("is-open");
  elements.sidebar.classList.toggle("is-open", open);
  elements.mobilePanelButton.setAttribute("aria-expanded", String(open));
  elements.mobilePanelButton.textContent = open ? "Hide accounts" : "Show accounts";
}

elements.search.addEventListener("input", () => render(true));
elements.adFilter.addEventListener("change", () => render(true));
elements.uploadButton.addEventListener("click", () => {
  if (!activeProfile()) {
    setStatus("Create a profile before uploading your account sheet.", true);
    openProfileDialog();
    return;
  }
  elements.fileInput.click();
});
elements.fileInput.addEventListener("change", async () => {
  const [file] = elements.fileInput.files;
  if (!file) return;
  elements.uploadButton.disabled = true;
  try {
    await importFile(file);
  } catch (error) {
    console.error(error);
    setStatus(error.message || "The file could not be imported.", true);
  } finally {
    elements.uploadButton.disabled = false;
    elements.fileInput.value = "";
  }
});
elements.resetButton.addEventListener("click", () => {
  const profile = activeProfile();
  if (profile) {
    delete profile.dataset;
    delete profile.fileName;
    delete profile.updatedAt;
    saveProfiles();
    applyActiveProfile(false);
    setStatus(`${profile.name} is back on the default account sheet.`);
  } else {
    applyDataset(defaultData, "Researched HQ dataset", false, "default");
    setStatus("Showing the default researched headquarters dataset.");
  }
});
elements.profileSelect.addEventListener("change", () => {
  activeProfileId = elements.profileSelect.value;
  saveProfiles();
  applyActiveProfile();
});
elements.createProfileButton.addEventListener("click", openProfileDialog);
elements.profileDialogClose.addEventListener("click", closeProfileDialog);
elements.profileCancelButton.addEventListener("click", closeProfileDialog);
elements.profileDialog.addEventListener("click", (event) => {
  if (event.target === elements.profileDialog) closeProfileDialog();
});
elements.profileForm.addEventListener("submit", (event) => {
  event.preventDefault();
  try {
    createProfile(elements.profileName.value);
    closeProfileDialog();
  } catch (error) {
    elements.profileFormError.textContent = error.message;
  }
});
elements.mobilePanelButton.addEventListener("click", () => toggleMobilePanel());
elements.lockButton.addEventListener("click", lockApp);
elements.accessForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (elements.accessPassword.value === SHARED_PASSWORD) {
    elements.accessError.textContent = "";
    unlockApp();
  } else {
    elements.accessError.textContent = "That password is not correct.";
    elements.accessPassword.select();
  }
});

if (sessionStorage.getItem(ACCESS_KEY) === "granted") {
  document.body.classList.remove("is-locked");
  document.body.classList.add("is-unlocked");
} else {
  elements.appShell.setAttribute("aria-hidden", "true");
}

async function initialize() {
  try {
    const response = await fetch(DATA_URL);
    if (!response.ok) throw new Error("Could not load the account dataset.");
    defaultData = await response.json();
    try {
      const savedProfiles = JSON.parse(localStorage.getItem(PROFILES_KEY) || "[]");
      profiles = Array.isArray(savedProfiles) ? savedProfiles : [];
    } catch {
      localStorage.removeItem(PROFILES_KEY);
      profiles = [];
    }

    const legacyDataset = localStorage.getItem(STORAGE_KEY);
    if (legacyDataset && !profiles.length) {
      try {
        profiles.push({
          id: `profile-${Date.now()}-legacy`,
          name: "My saved data",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          fileName: "Previous import",
          dataset: JSON.parse(legacyDataset),
        });
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        localStorage.removeItem(STORAGE_KEY);
      }
    }

    const savedActiveId = localStorage.getItem(ACTIVE_PROFILE_KEY) || "";
    activeProfileId = profiles.some((profile) => profile.id === savedActiveId)
      ? savedActiveId
      : (profiles[0]?.id || "");
    saveProfiles();
    applyActiveProfile(false);
    const profile = activeProfile();
    setStatus(profile
      ? `Welcome back, ${profile.name}. ${profile.dataset ? "Your uploaded sheet is loaded." : "The default sheet is loaded."}`
      : "Showing the default dataset. Create a profile to upload your own sheet.");
  } catch (error) {
    console.error(error);
    setStatus(error.message || "The map could not be loaded.", true);
  }
}

async function checkForUpdate() {
  try {
    const response = await fetch(`version.json?t=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) return;
    const latest = await response.json();
    if (latest.version && latest.version !== APP_VERSION) {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set("version", latest.version);
      window.location.replace(nextUrl.toString());
    }
  } catch {
    // Stay on the current version when the network is temporarily unavailable.
  }
}

window.setInterval(checkForUpdate, 60000);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") checkForUpdate();
});

initialize();
