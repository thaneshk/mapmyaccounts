const DATA_URL = "data/accounts.json";
const THANESH_DATA_URL = "data/thanesh-accounts.json";
const ACCESS_KEY = "map-my-accounts-access";
const SHARED_PASSWORD = "letsgotoclub";
const APP_VERSION = "2026-12-10.10";
const SUPABASE_URL = "https://ltkqdlrdtyrrdtpctcpo.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_WrfVjpcVFc1rg2nc1pxC5Q_HAOL0_xx";
const DEFAULT_CENTER = [37.3294709, -121.8947723];
const DEFAULT_ZOOM = 14;
const palette = ["#178b7c", "#d76545", "#6b59b5", "#2377a8", "#b07515", "#c34267", "#477547", "#865337"];
const cloud = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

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
  templateDownload: document.querySelector("#template-download"),
  resetButton: document.querySelector("#reset-button"),
  resetThaneshButton: document.querySelector("#reset-thanesh-button"),
  fileInput: document.querySelector("#file-input"),
  status: document.querySelector("#status"),
  badge: document.querySelector("#dataset-badge"),
  sidebar: document.querySelector(".sidebar"),
  mobilePanelButton: document.querySelector("#mobile-panel-button"),
  profileActionButton: document.querySelector("#profile-action-button"),
  profileDialog: document.querySelector("#profile-dialog"),
  profileForm: document.querySelector("#profile-form"),
  profileName: document.querySelector("#profile-name"),
  profileNameField: document.querySelector("#profile-name-field"),
  profileEmail: document.querySelector("#profile-email"),
  profilePassword: document.querySelector("#profile-password"),
  profileSubmitButton: document.querySelector("#profile-submit-button"),
  profileModeButton: document.querySelector("#profile-mode-button"),
  profileDialogCopy: document.querySelector("#profile-dialog-copy"),
  profileFormError: document.querySelector("#profile-form-error"),
  profileDialogClose: document.querySelector("#profile-dialog-close"),
  profileCancelButton: document.querySelector("#profile-cancel-button"),
  plannerOpenButton: document.querySelector("#planner-open-button"),
  plannerCloseButton: document.querySelector("#planner-close-button"),
  plannerDrawer: document.querySelector("#planner-drawer"),
  plannerPrompt: document.querySelector("#planner-prompt"),
  plannerExample: document.querySelector("#planner-example"),
  plannerSubmit: document.querySelector("#planner-submit"),
  plannerStatus: document.querySelector("#planner-status"),
  plannerResult: document.querySelector("#planner-result"),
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
let thaneshData = [];
let activeData = [];
let parentAccountKeys = new Set();
let markerById = new Map();
let currentViewMode = "default";
let currentSession = null;
let currentProfile = null;
let profileAuthMode = "create";
const tripLayer = L.layerGroup().addTo(map);

function renderProfileState() {
  const signedIn = Boolean(currentSession && currentProfile);
  const name = currentProfile?.display_name || "Default workspace";
  elements.profileActionButton.textContent = signedIn ? "Sign Out" : "Sign Up / Sign In";
  elements.uploadButton.disabled = !signedIn;
  elements.uploadButton.title = signedIn
    ? `Upload a sheet for ${name}`
    : "Create or sign in to a profile before uploading a sheet";
  elements.templateDownload.classList.toggle("is-disabled", !signedIn);
  elements.templateDownload.setAttribute("aria-disabled", String(!signedIn));
  elements.templateDownload.title = signedIn
    ? "Download the Excel upload template"
    : "Create or sign in to a profile before downloading the template";
}

function openProfileDialog() {
  elements.profileForm.reset();
  elements.profileFormError.textContent = "";
  setProfileAuthMode("create");
  elements.profileDialog.showModal();
  window.setTimeout(() => elements.profileName.focus(), 0);
}

function closeProfileDialog() {
  elements.profileDialog.close();
}

function setProfileAuthMode(mode) {
  profileAuthMode = mode;
  const creating = mode === "create";
  elements.profileNameField.hidden = !creating;
  elements.profileName.required = creating;
  elements.profilePassword.autocomplete = creating ? "new-password" : "current-password";
  elements.profileSubmitButton.disabled = false;
  elements.profileSubmitButton.textContent = creating ? "Create profile" : "Sign in";
  elements.profileModeButton.textContent = creating
    ? "Already have a profile? Sign in"
    : "Need a profile? Create one";
  elements.profileDialogCopy.textContent = creating
    ? "Create a cloud profile so your account sheet follows you across devices."
    : "Sign in to load your saved account sheet.";
  elements.profileFormError.textContent = "";
  elements.profileFormError.classList.remove("success");
}

async function submitProfileAuth(name, email, password) {
  const cleanName = String(name).trim().replace(/\s+/g, " ");
  const cleanEmail = String(email).trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes("@")) throw new Error("Enter a valid work email address.");
  if (String(password).length < 8) throw new Error("Use at least 8 characters for your profile password.");
  if (profileAuthMode === "create" && !cleanName) throw new Error("Enter your name to create a profile.");
  const result = profileAuthMode === "create"
    ? await cloud.auth.signUp({
      email: cleanEmail,
      password,
      options: { data: { display_name: cleanName } },
    })
    : await cloud.auth.signInWithPassword({ email: cleanEmail, password });
  const { error } = result;
  if (error) throw error;
  if (!result.data.session) throw new Error("Your account was created, but email confirmation is still required.");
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

function accountKey(record) {
  return `${record.ad}|${record.account}|${record.address}`.toLowerCase();
}

function isParentAccount(record) {
  return parentAccountKeys.has(accountKey(record));
}

function markerIcon(record) {
  const parent = isParentAccount(record);
  return L.divIcon({
    className: "",
    html: parent
      ? `<div class="account-marker parent-account-marker" aria-label="Parent account"><span>★</span></div>`
      : `<div class="account-marker" style="background:${colorFor(record.ad)}"><span></span></div>`,
    iconSize: [28, 34],
    iconAnchor: [14, 32],
    popupAnchor: [0, -30],
  });
}

function popupHtml(record) {
  const parentBadge = isParentAccount(record) ? `<div class="parent-account-badge">★ Parent account</div>` : "";
  return `${parentBadge}<div class="popup-account">${escapeHtml(record.account)}</div>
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
  const query = normalizeLocationText(elements.search.value);
  const ad = elements.adFilter.value;
  return activeData.filter((record) => {
    const matchesAd = !ad || record.ad === ad;
    const location = locationFromAddress(record.address);
    const haystack = normalizeLocationText(`${record.account} ${record.address} ${record.ad} ${location.stateName}`);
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
    const marker = L.marker([record.lat, record.lng], { icon: markerIcon(record), title: record.account })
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
      const parent = isParentAccount(record);
      button.className = `account-card${parent ? " parent-account-card" : ""}`;
      button.innerHTML = `<strong>${parent ? '<span class="parent-star" aria-label="Parent account" title="Parent account">★</span>' : ""}${escapeHtml(record.account)}</strong><span>${escapeHtml(record.address)}</span><span class="ad-line">${escapeHtml(record.ad)}</span>`;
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

function applyDataset(records, label, viewMode = "fit") {
  activeData = records.map((record, index) => ({ ...record, id: index + 1 }));
  tripLayer.clearLayers();
  elements.plannerResult.hidden = true;
  elements.plannerResult.replaceChildren();
  elements.plannerStatus.textContent = "";
  currentViewMode = viewMode;
  populateAdFilter();
  elements.search.value = "";
  elements.adFilter.value = "";
  elements.badge.textContent = label;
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
      if (addressIndex < 0) throw new Error('The upload must include an "Address" column. Download the latest template and try again.');
      return rows
        .slice(headerRowIndex + 1)
        .filter((row) => row[adIndex] || row[accountIndex] || row[addressIndex])
        .map((row) => ({
          ad: String(row[adIndex]).trim(),
          account: String(row[accountIndex]).trim(),
          address: String(row[addressIndex]).trim(),
        }))
        .map((row, index) => {
          if (!row.ad || !row.account || !row.address) {
            throw new Error(`Row ${headerRowIndex + index + 2} is missing an AD, Account, or Address.`);
          }
          return row;
        });
    }
  }
  throw new Error('No sheet has the required "AD", "Account", and "Address" columns.');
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
  if (!currentSession || !currentProfile) throw new Error("Create or sign in to your profile before uploading a sheet.");
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const rows = rowsFromWorkbook(workbook);
  if (!rows.length) throw new Error("The file has no account rows.");
  const result = await locateImportedRows(rows);
  if (!result.located.length) throw new Error("No account locations could be mapped.");
  setStatus(`Saving ${result.located.length} accounts to ${currentProfile.display_name}'s profile…`);
  const accountRows = result.located.map(({ ad, account, address, lat, lng }) => ({ ad, account, address, lat, lng }));
  const { data: savedCount, error } = await cloud.rpc("replace_my_accounts", {
    account_rows: accountRows,
    source_file_name: file.name,
  });
  if (error) throw error;
  currentProfile.source_file = file.name;
  currentProfile.dataset_updated_at = new Date().toISOString();
  applyDataset(result.located, `${currentProfile.display_name} · ${file.name}`);
  const message = result.unresolved
    ? `Saved ${savedCount} accounts; ${result.unresolved} could not be located.`
    : `Saved all ${savedCount} accounts from ${file.name}.`;
  setStatus(message, Boolean(result.unresolved));
}

async function loadCloudWorkspace() {
  const { data: sessionData, error: sessionError } = await cloud.auth.getSession();
  if (sessionError) throw sessionError;
  currentSession = sessionData.session;
  currentProfile = null;

  if (!currentSession) {
    renderProfileState();
    applyDataset(defaultData, "Adobe HQ · Default", "default");
    setStatus("Showing Adobe HQ. Create a profile to download the template and upload your own account locations.");
    return;
  }

  const fallbackName = String(
    currentSession.user.user_metadata?.display_name
      || currentSession.user.email?.split("@")[0]
      || "Account owner",
  ).trim();
  const { data: profile, error: profileError } = await cloud
    .from("profiles")
    .upsert({ id: currentSession.user.id, display_name: fallbackName }, { onConflict: "id" })
    .select()
    .single();
  if (profileError) throw profileError;
  currentProfile = profile;
  renderProfileState();

  const { data: accounts, error: accountsError } = await cloud
    .from("accounts")
    .select("ad, account, address, lat, lng")
    .order("id", { ascending: true });
  if (accountsError) throw accountsError;

  if (accounts.length) {
    applyDataset(accounts, `${profile.display_name} · ${profile.source_file || "Cloud dataset"}`);
    setStatus(`Welcome back, ${profile.display_name}. Your cloud account sheet is loaded.`);
  } else {
    applyDataset(defaultData, `${profile.display_name} · Adobe HQ`, "default");
    setStatus(`${profile.display_name} is signed in. Download the template, add account locations, and upload it here.`);
  }
}

const CITY_COORDINATES = {
  "Atlanta": [33.749, -84.388],
  "Boston": [42.3601, -71.0589],
  "Chicago": [41.8781, -87.6298],
  "Dallas": [32.7767, -96.797],
  "Denver": [39.7392, -104.9903],
  "Houston": [29.7604, -95.3698],
  "Las Vegas": [36.1699, -115.1398],
  "Los Angeles": [34.0522, -118.2437],
  "Miami": [25.7617, -80.1918],
  "New York": [40.7128, -74.006],
  "Orlando": [28.5383, -81.3792],
  "Phoenix": [33.4484, -112.074],
  "San Francisco": [37.7749, -122.4194],
  "San Jose": [37.3382, -121.8863],
  "Seattle": [47.6062, -122.3321],
  "Washington DC": [38.9072, -77.0369],
};

const US_STATE_NAMES = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California",
  CO: "Colorado", CT: "Connecticut", DE: "Delaware", FL: "Florida", GA: "Georgia",
  HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa",
  KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland",
  MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri",
  MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey",
  NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio",
  OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina",
  SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont",
  VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
  DC: "District of Columbia",
};
const US_STATE_ABBREVIATIONS = Object.fromEntries(
  Object.entries(US_STATE_NAMES).map(([abbreviation, name]) => [normalizeLocationText(name), abbreviation]),
);

function milesBetween(first, second) {
  const toRadians = (value) => value * Math.PI / 180;
  const [lat1, lng1] = first;
  const [lat2, lng2] = second;
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2;
  return 3958.8 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeLocationText(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\bst\.?\s+/g, "st ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function locationFromAddress(address) {
  const parts = String(address).split(",").map((part) => part.trim()).filter(Boolean);
  let stateIndex = -1;
  let stateAbbr = "";
  parts.some((part, index) => {
    const stateText = part.replace(/\s+\d{5}(?:-\d{4})?$/, "").trim();
    const abbreviation = stateText.toUpperCase();
    if (US_STATE_NAMES[abbreviation]) {
      stateIndex = index;
      stateAbbr = abbreviation;
      return true;
    }
    const fullNameMatch = US_STATE_ABBREVIATIONS[normalizeLocationText(stateText)];
    if (fullNameMatch) {
      stateIndex = index;
      stateAbbr = fullNameMatch;
      return true;
    }
    return false;
  });
  const city = stateIndex > 0 ? parts[stateIndex - 1] : (parts.length >= 3 ? parts[parts.length - 2] : "");
  return { city, stateAbbr, stateName: US_STATE_NAMES[stateAbbr] || "" };
}

function destinationCatalog() {
  const cities = new Map(Object.entries(CITY_COORDINATES).map(([name, coordinates]) => [
    normalizeLocationText(name),
    { name, coordinates, aliases: [name], scope: "city", stateAbbr: "" },
  ]));
  const dynamicCities = new Map();
  const states = new Map();
  activeData.forEach((record) => {
    const { city, stateAbbr, stateName } = locationFromAddress(record.address);
    if (!city || !Number.isFinite(record.lat) || !Number.isFinite(record.lng)) return;
    const cityKey = `${normalizeLocationText(city)}|${stateAbbr}`;
    if (!dynamicCities.has(cityKey)) dynamicCities.set(cityKey, { name: city, stateAbbr, stateName, points: [] });
    dynamicCities.get(cityKey).points.push([record.lat, record.lng]);
    if (stateAbbr) {
      if (!states.has(stateAbbr)) states.set(stateAbbr, { name: stateName, stateAbbr, points: [] });
      states.get(stateAbbr).points.push([record.lat, record.lng]);
    }
  });
  dynamicCities.forEach(({ name, stateAbbr, stateName, points }) => {
    const coordinates = points.reduce((sum, point) => [sum[0] + point[0], sum[1] + point[1]], [0, 0])
      .map((value) => value / points.length);
    const baseKey = normalizeLocationText(name);
    const aliases = [name];
    if (stateAbbr) aliases.push(`${name} ${stateAbbr}`, `${name} ${stateName}`);
    const existing = cities.get(baseKey);
    if (existing) {
      existing.aliases = [...new Set([...existing.aliases, ...aliases])];
      existing.stateAbbr ||= stateAbbr;
      return;
    }
    cities.set(`${baseKey}|${stateAbbr}`, { name, coordinates, aliases, scope: "city", stateAbbr });
  });
  const stateDestinations = [...states.values()].map(({ name, stateAbbr, points }) => ({
    name,
    stateAbbr,
    scope: "state",
    aliases: [name, stateAbbr],
    coordinates: points.reduce((sum, point) => [sum[0] + point[0], sum[1] + point[1]], [0, 0])
      .map((value) => value / points.length),
  }));
  return [...cities.values(), ...stateDestinations];
}

function findDestinations(prompt) {
  const query = normalizeLocationText(prompt);
  const paddedQuery = ` ${query} `;
  const matches = destinationCatalog()
    .map((destination) => {
      const aliasMatches = destination.aliases
        .map((alias) => normalizeLocationText(alias))
        .map((alias) => ({ alias, index: paddedQuery.indexOf(` ${alias} `) }))
        .filter(({ index }) => index >= 0)
        .sort((a, b) => a.index - b.index || b.alias.length - a.alias.length);
      return aliasMatches.length ? { ...destination, index: aliasMatches[0].index } : null;
    })
    .filter(Boolean);
  const matchedCityStates = new Set(matches.filter(({ scope }) => scope === "city").map(({ stateAbbr }) => stateAbbr).filter(Boolean));
  return matches
    .filter(({ scope, stateAbbr }) => scope !== "state" || !matchedCityStates.has(stateAbbr))
    .sort((a, b) => a.index - b.index);
}

function nearestNeighbor(records, origin) {
  const remaining = [...records];
  const ordered = [];
  let cursor = origin;
  while (remaining.length) {
    remaining.sort((a, b) => milesBetween(cursor, [a.lat, a.lng]) - milesBetween(cursor, [b.lat, b.lng]));
    const next = remaining.shift();
    ordered.push(next);
    cursor = [next.lat, next.lng];
  }
  return ordered;
}

function createTravelPlan(prompt) {
  const destinations = findDestinations(prompt);
  if (!destinations.length) {
    throw new Error("Name at least one city or state, such as St. Louis, Missouri, Miami, or Florida.");
  }
  const assigned = new Set();
  const groups = destinations.map((destination) => {
    const nearby = activeData.filter((record) => {
      if (assigned.has(record.id) || !Number.isFinite(record.lat) || !Number.isFinite(record.lng)) return false;
      if (destination.scope === "state") {
        return locationFromAddress(record.address).stateAbbr === destination.stateAbbr;
      }
      return milesBetween(destination.coordinates, [record.lat, record.lng]) <= 100;
    });
    const accounts = nearestNeighbor(nearby, destination.coordinates);
    accounts.forEach((record) => assigned.add(record.id));
    return { ...destination, accounts };
  });
  return { prompt, groups, stops: groups.flatMap((group) => group.accounts) };
}

function showTripOnMap(stops) {
  tripLayer.clearLayers();
  if (!stops.length) return;
  const points = stops.map((record) => [record.lat, record.lng]);
  if (points.length > 1) {
    L.polyline(points, { color: "#183247", weight: 4, opacity: 0.72, dashArray: "8 8" }).addTo(tripLayer);
  }
  stops.forEach((record, index) => {
    const icon = L.divIcon({
      className: "",
      html: `<div class="trip-stop-marker">${index + 1}</div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });
    L.marker([record.lat, record.lng], { icon, title: `Stop ${index + 1}: ${record.account}` })
      .bindPopup(popupHtml(record))
      .addTo(tripLayer);
  });
  const bounds = L.latLngBounds(points);
  map.fitBounds(bounds, { padding: [70, 70], maxZoom: points.length === 1 ? 12 : 8 });
}

function renderTravelPlan(plan) {
  const sections = plan.groups.map((group, dayIndex) => {
    const visits = group.accounts.length
      ? `<ol>${group.accounts.map((record) => `<li><strong>${escapeHtml(record.account)}</strong>${escapeHtml(record.address)}<br>AD · ${escapeHtml(record.ad)}</li>`).join("")}</ol>`
      : `<p class="no-visits">No uploaded accounts were found ${group.scope === "state" ? "in" : "within 100 miles of"} ${escapeHtml(group.name)}.</p>`;
    return `<section><h3>Day ${dayIndex + 1} · ${escapeHtml(group.name)}</h3>${visits}</section>`;
  }).join("");
  elements.plannerResult.innerHTML = `${sections}<section id="planner-ai-section" hidden><h3>AI-recommended schedule</h3><div class="planner-ai-copy" id="planner-ai-copy"></div></section>`;
  elements.plannerResult.hidden = false;
}

async function addAiSchedule(plan) {
  if (!currentSession || !plan.stops.length) return false;
  const accountContext = plan.groups.map((group, dayIndex) => ({
    day: dayIndex + 1,
    city: group.name,
    visits: group.accounts.map(({ account, address, ad }) => ({ account, address, ad })),
  }));
  const { data, error } = await cloud.functions.invoke("plan-trip", {
    body: { prompt: plan.prompt, itinerary: accountContext },
  });
  if (error) throw error;
  const text = typeof data?.plan === "string" ? data.plan.trim() : "";
  if (!text) return false;
  const section = document.querySelector("#planner-ai-section");
  const copy = document.querySelector("#planner-ai-copy");
  copy.textContent = text;
  section.hidden = false;
  return true;
}

function togglePlanner(force) {
  const open = typeof force === "boolean" ? force : !elements.plannerDrawer.classList.contains("is-open");
  elements.plannerDrawer.classList.toggle("is-open", open);
  elements.plannerDrawer.setAttribute("aria-hidden", String(!open));
  if (open) window.setTimeout(() => elements.plannerPrompt.focus(), 120);
}

async function buildTravelPlan() {
  const prompt = elements.plannerPrompt.value.trim();
  if (!prompt) {
    elements.plannerStatus.textContent = "Tell me which city or cities you are visiting.";
    elements.plannerStatus.classList.add("error");
    return;
  }
  elements.plannerSubmit.disabled = true;
  elements.plannerStatus.classList.remove("error");
  elements.plannerStatus.textContent = "Matching your mapped accounts to the trip…";
  try {
    const plan = createTravelPlan(prompt);
    renderTravelPlan(plan);
    showTripOnMap(plan.stops);
    if (!plan.stops.length) {
      elements.plannerStatus.textContent = "The route is ready, but none of your mapped accounts are near those cities.";
      return;
    }
    elements.plannerStatus.textContent = "The local route is ready. Asking AI to turn it into a practical schedule…";
    try {
      const enhanced = await addAiSchedule(plan);
      elements.plannerStatus.textContent = enhanced
        ? `Planned ${plan.stops.length} account visit${plan.stops.length === 1 ? "" : "s"}. Confirm meeting times and live traffic before travelling.`
        : `Planned ${plan.stops.length} account visit${plan.stops.length === 1 ? "" : "s"} locally.`;
    } catch (aiError) {
      console.warn("AI schedule unavailable; keeping the local plan.", aiError);
      elements.plannerStatus.textContent = "Your local route is ready. AI wording was unavailable, so the account plan above is the fallback.";
    }
  } catch (error) {
    elements.plannerStatus.textContent = error.message || "The trip could not be planned.";
    elements.plannerStatus.classList.add("error");
  } finally {
    elements.plannerSubmit.disabled = false;
  }
}

function toggleMobilePanel(force) {
  const open = typeof force === "boolean" ? force : !elements.sidebar.classList.contains("is-open");
  elements.sidebar.classList.toggle("is-open", open);
  elements.mobilePanelButton.setAttribute("aria-expanded", String(open));
  elements.mobilePanelButton.textContent = open ? "Hide accounts" : "Show accounts";
}

elements.search.addEventListener("input", () => render(true));
elements.adFilter.addEventListener("change", () => render(true));
elements.templateDownload.addEventListener("click", (event) => {
  if (currentSession && currentProfile) return;
  event.preventDefault();
  setStatus("Create or sign in to a profile before downloading the upload template.", true);
  openProfileDialog();
});
elements.uploadButton.addEventListener("click", () => {
  if (!currentSession || !currentProfile) {
    setStatus("Create or sign in to your profile before uploading your account sheet.", true);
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
elements.resetButton.addEventListener("click", async () => {
  elements.resetButton.disabled = true;
  try {
    if (currentSession && currentProfile) {
      const { error } = await cloud.rpc("replace_my_accounts", {
        account_rows: [],
        source_file_name: "",
      });
      if (error) throw error;
      currentProfile.source_file = null;
      currentProfile.dataset_updated_at = null;
      applyDataset(defaultData, `${currentProfile.display_name} · Adobe HQ`, "default");
      setStatus(`${currentProfile.display_name} is back on the Adobe HQ default.`);
    } else {
      applyDataset(defaultData, "Adobe HQ · Default", "default");
      setStatus("Showing Adobe HQ, the default location.");
    }
  } catch (error) {
    console.error(error);
    setStatus(error.message || "The cloud dataset could not be reset.", true);
  } finally {
    elements.resetButton.disabled = false;
  }
});
elements.resetThaneshButton.addEventListener("click", async () => {
  elements.resetThaneshButton.disabled = true;
  try {
    if (currentSession && currentProfile) {
      const accountRows = thaneshData.map(({ ad, account, address, lat, lng }) => ({ ad, account, address, lat, lng }));
      const { error } = await cloud.rpc("replace_my_accounts", {
        account_rows: accountRows,
        source_file_name: "Thanesh's Account List",
      });
      if (error) throw error;
      currentProfile.source_file = "Thanesh's Account List";
      currentProfile.dataset_updated_at = new Date().toISOString();
      applyDataset(thaneshData, `${currentProfile.display_name} · Thanesh's Account List`);
      setStatus(`Loaded and saved all ${thaneshData.length} accounts from Thanesh's Account List.`);
    } else {
      applyDataset(thaneshData, "Thanesh's Account List");
      setStatus(`Showing all ${thaneshData.length} accounts from Thanesh's Account List.`);
    }
  } catch (error) {
    console.error(error);
    setStatus(error.message || "Thanesh's Account List could not be loaded.", true);
  } finally {
    elements.resetThaneshButton.disabled = false;
  }
});
elements.profileActionButton.addEventListener("click", async () => {
  if (!currentSession) {
    openProfileDialog();
    return;
  }
  elements.profileActionButton.disabled = true;
  try {
    const { error } = await cloud.auth.signOut();
    if (error) throw error;
    await loadCloudWorkspace();
  } catch (error) {
    console.error(error);
    setStatus(error.message || "Could not sign out.", true);
  } finally {
    elements.profileActionButton.disabled = false;
  }
});
elements.profileDialogClose.addEventListener("click", closeProfileDialog);
elements.profileCancelButton.addEventListener("click", closeProfileDialog);
elements.profileDialog.addEventListener("click", (event) => {
  if (event.target === elements.profileDialog) closeProfileDialog();
});
elements.profileModeButton.addEventListener("click", () => {
  setProfileAuthMode(profileAuthMode === "create" ? "signin" : "create");
  window.setTimeout(() => (profileAuthMode === "create" ? elements.profileName : elements.profileEmail).focus(), 0);
});
elements.profileForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  elements.profileSubmitButton.disabled = true;
  elements.profileFormError.classList.remove("success");
  try {
    await submitProfileAuth(elements.profileName.value, elements.profileEmail.value, elements.profilePassword.value);
    closeProfileDialog();
    await loadCloudWorkspace();
  } catch (error) {
    elements.profileFormError.textContent = error.message;
    elements.profileSubmitButton.disabled = false;
  }
});
elements.mobilePanelButton.addEventListener("click", () => toggleMobilePanel());
elements.plannerOpenButton.addEventListener("click", () => togglePlanner(true));
elements.plannerCloseButton.addEventListener("click", () => togglePlanner(false));
elements.plannerExample.addEventListener("click", () => {
  elements.plannerPrompt.value = "I am travelling to St. Louis, Missouri. What should my travel plan be?";
  elements.plannerPrompt.focus();
});
elements.plannerSubmit.addEventListener("click", buildTravelPlan);
elements.plannerPrompt.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") buildTravelPlan();
});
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
    const [defaultResponse, thaneshResponse] = await Promise.all([fetch(DATA_URL), fetch(THANESH_DATA_URL)]);
    if (!defaultResponse.ok || !thaneshResponse.ok) throw new Error("Could not load the account datasets.");
    [defaultData, thaneshData] = await Promise.all([defaultResponse.json(), thaneshResponse.json()]);
    parentAccountKeys = new Set(thaneshData.slice(0, 57).map(accountKey));
    await loadCloudWorkspace();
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
