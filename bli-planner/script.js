"use strict";
/* BLI experiment planner.
   All state lives in `state`. A draft is autosaved to localStorage as a
   convenience only; Save/Open write and read a .json file. */

const ROWS = "ABCDEFGH".split("");
const COLS = Array.from({ length: 12 }, (_, i) => i + 1);
const WELLS_BY_COL = COLS.flatMap(c => ROWS.map(r => r + c));   // A1, B1 ... H12
const WELLS_BY_ROW = ROWS.flatMap(r => COLS.map(c => r + c));   // A1, A2 ... H12
const STORE_KEY = "bli-planner:v1";

/* Figure colors. Step types are told apart by fill; the plate maps are figures
   on white paper (like the exported sheet), so the fills do not change in dark mode. */
const STEP_TYPES = [
  { id: "baseline",       name: "Baseline",                abbr: "BL", fill: "#d4e5f5" },
  { id: "loading",        name: "Loading",                 abbr: "LD", fill: "#f9d7b4" },
  { id: "association",    name: "Association",             abbr: "AS", fill: "#cde8c1" },
  { id: "dissociation",   name: "Dissociation",            abbr: "DS", fill: "#e3daf3" },
  { id: "regeneration",   name: "Regeneration",            abbr: "RG", fill: "#f4c6c6" },
  { id: "neutralization", name: "Neutralization",          abbr: "NT", fill: "#f5e7a8" },
  { id: "activation",     name: "Activation",              abbr: "AC", fill: "#c6ebe8" },
  { id: "quench",         name: "Quench",                  abbr: "QN", fill: "#e6d4c1" },
  { id: "reference",      name: "Reference (buffer only)", abbr: "RF", fill: "#e2e5e8" },
  { id: "other",          name: "Other",                   abbr: "OT", fill: "#f3f3f3" },
];
const TYPE = Object.fromEntries(STEP_TYPES.map(t => [t.id, t]));
const SENSOR_FILLS = ["#cfe1f2", "#f8d3b0", "#d2e9c8", "#e2d8f1", "#f4e6a9", "#c9ebe8", "#f3cfd9", "#dcdcdc"];
const SENSORS = ["Ni-NTA", "HIS1K", "HIS2", "AHC", "AHC2", "AMC", "AHQ", "SA", "SAX", "SAX2", "SSA",
  "AR2G", "APS", "ProA", "ProG", "ProL", "FAB2G", "Anti-GST", "Anti-FLAG"];
const INK = "#20252d", MUTED = "#5f6b73", RULE = "#d6d2c4", ACCENT = "#bf5700";
const FONT = "'Helvetica Neue', Helvetica, Arial, sans-serif";

/* ---------- State ---------- */
const uid = () => Math.random().toString(36).slice(2, 9);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

function newDil(conc = "", unit = "nM", vol = "") { return { id: uid(), conc, unit, vol }; }
function newSample(kind, name = "", label = "") {
  const s = { id: uid(), kind, name, label };
  if (kind === "protein") Object.assign(s, { mode: "a280", a280: "", ext: "", extUnit: "abs01", mw: "", conc: "", concUnit: "uM", dils: [newDil()] });
  return s;
}
function defaultInclude() { return { samples: true, dilutions: true, plates: true, columns: true, steps: true, notes: true }; }
function newState() {
  return {
    version: 1, name: "", date: today(), operator: "", instrument: "", temp: "30", shake: "1000", wellVol: "200", notes: "",
    samples: [newSample("buffer", "Kinetics buffer", "KB"), newSample("protein")],
    plate: {}, tips: {}, steps: [], include: defaultInclude(),
  };
}

let state = loadDraft() || newState();

function loadDraft() {
  try { const raw = localStorage.getItem(STORE_KEY); return raw ? normalize(JSON.parse(raw)) : null; } catch { return null; }
}
let saveTimer = 0;
function saveDraft() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch { /* storage full or blocked: not needed to work */ } }, 300);
}
/* Accept a parsed object only if it looks like a saved setup, and fill any missing fields. */
function normalize(obj) {
  if (!obj || typeof obj !== "object" || !Array.isArray(obj.samples)) throw new Error("This file is not a BLI planner setup.");
  const base = newState();
  const s = { ...base, ...obj, include: { ...defaultInclude(), ...(obj.include || {}) } };
  s.samples = obj.samples.filter(x => x && x.id && (x.kind === "protein" || x.kind === "buffer")).map(x => {
    const fresh = newSample(x.kind);
    const out = { ...fresh, ...x };
    if (x.kind === "protein") out.dils = Array.isArray(x.dils) ? x.dils.filter(d => d && d.id) : [];
    return out;
  });
  s.plate = obj.plate && typeof obj.plate === "object" ? obj.plate : {};
  s.tips = obj.tips && typeof obj.tips === "object" ? obj.tips : {};
  s.steps = Array.isArray(obj.steps) ? obj.steps.filter(x => x && x.id) : [];
  for (const k of ["name", "date", "operator", "instrument", "temp", "shake", "wellVol", "notes"]) s[k] = s[k] == null ? "" : String(s[k]);
  return s;
}

/* ---------- Helpers ---------- */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
/* Parse a number field: null when blank, NaN when not a number. */
function num(v) { if (v === "" || v == null) return null; const n = Number(v); return Number.isFinite(n) ? n : NaN; }
function fmt(v, sig = 4) {
  if (v == null || !Number.isFinite(v)) return "—";
  if (v === 0) return "0";
  const a = Math.abs(v);
  if (a >= 1e5) return Math.round(v).toLocaleString("en-US");
  if (a < 1e-3) return v.toExponential(2);
  return String(Number(v.toPrecision(sig)));
}
const unitLabel = u => ({ nM: "nM", uM: "µM", mgml: "mg/mL" }[u] || u);
function sampleLabel(s) { return (s.label || "").trim() || (s.name || "").trim().slice(0, 6) || "?"; }
function sampleName(s) { return (s.name || "").trim() || (s.kind === "buffer" ? "Unnamed buffer" : "Unnamed sample"); }
const findSample = id => state.samples.find(s => s.id === id);
const wellVol = () => { const v = num(state.wellVol); return v > 0 ? v : null; };
const colOf = k => Number(k.slice(1)), rowOf = k => k[0];

/* ---------- Calculations ---------- */
/* Stock concentration of a protein sample: { uM, mgml, error, hint } */
function stockOf(s) {
  if (s.kind !== "protein") return {};
  const mw = num(s.mw);
  if (Number.isNaN(mw) || (mw !== null && mw <= 0)) return { error: "MW must be a positive number (kDa)." };
  if (s.mode === "direct") {
    const c = num(s.conc);
    if (c === null) return { hint: "Enter the stock concentration." };
    if (Number.isNaN(c) || c <= 0) return { error: "Stock concentration must be a positive number." };
    if (s.concUnit === "mgml") {
      if (mw === null) return { mgml: c, hint: "Enter MW to convert mg/mL to molarity." };
      return { mgml: c, uM: c / mw * 1000 };
    }
    const uM = s.concUnit === "nM" ? c / 1000 : c;
    return { uM, mgml: mw ? uM * mw / 1000 : null };
  }
  const a = num(s.a280), e = num(s.ext);
  if (a === null || e === null) return { hint: "Enter A280, extinction coefficient and MW." };
  if (Number.isNaN(a) || a <= 0) return { error: "A280 must be a positive number." };
  if (Number.isNaN(e) || e <= 0) return { error: "Extinction coefficient must be a positive number." };
  if (s.extUnit === "molar") {
    if (e < 100) return { error: "Molar ε is usually thousands of M⁻¹ cm⁻¹. Did you mean Abs 0.1%?" };
    const uM = a / e * 1e6;
    return { uM, mgml: mw ? uM * mw / 1000 : null };
  }
  if (e > 20) return { error: "Abs 0.1% is usually between 0.3 and 3. Did you mean a molar ε (M⁻¹ cm⁻¹)?" };
  const mgml = a / e;
  if (mw === null) return { mgml, hint: "Enter MW to get molarity." };
  return { mgml, uM: mgml / mw * 1000 };
}

function wellsUsing(sampleId, dilId) {
  return Object.values(state.plate).filter(w => w.sampleId === sampleId && (dilId === undefined || w.dilId === dilId)).length;
}
function targetUM(d) {
  const c = num(d.conc);
  if (c === null || Number.isNaN(c)) return c;
  return d.unit === "uM" ? c : c / 1000;
}
/* One dilution row: volumes to mix and any problems. */
function dilOf(s, d, stock) {
  const out = { stockUL: null, bufUL: null, mgml: null, wells: wellsUsing(s.id, d.id), msgs: [] };
  const t = targetUM(d), v = num(d.vol);
  if (Number.isNaN(t) || (t !== null && t <= 0)) out.msgs.push(["err", "Target concentration must be a positive number."]);
  if (Number.isNaN(v) || (v !== null && v <= 0)) out.msgs.push(["err", "Final volume must be a positive number (µL)."]);
  const mw = num(s.mw);
  if (t > 0 && mw > 0) out.mgml = t * mw / 1000;
  const vw = wellVol();
  if (vw && out.wells && v > 0 && v < out.wells * vw) out.msgs.push(["warn", `${out.wells} wells need ${fmt(out.wells * vw)} µL; this makes ${fmt(v)} µL.`, `Short: ${out.wells} wells need ${fmt(out.wells * vw)} µL`]);
  if (out.msgs.some(m => m[0] === "err") || !(t > 0) || !(v > 0) || !(stock.uM > 0)) return out;
  if (t > stock.uM) { out.msgs.push(["err", `Above the stock concentration (${fmt(stock.uM)} µM).`, "Above stock concentration"]); return out; }
  out.stockUL = t * v / stock.uM;
  out.bufUL = v - out.stockUL;
  if (out.stockUL < 0.5) out.msgs.push(["warn", "Less than 0.5 µL of stock: make an intermediate dilution first.", "< 0.5 µL stock: use an intermediate dilution"]);
  return out;
}
function dilLabel(d) { const c = num(d.conc); return c > 0 ? `${fmt(c)} ${unitLabel(d.unit)}` : ""; }

/* ---------- Experiment fields ---------- */
const expFields = { expName: "name", expDate: "date", expOperator: "operator", expInstrument: "instrument", expTemp: "temp", expShake: "shake", expWellVol: "wellVol", notes: "notes" };
function syncExpFields() {
  for (const [id, key] of Object.entries(expFields)) $(id).value = state[key] ?? "";
  document.querySelectorAll("[data-inc]").forEach(cb => { cb.checked = !!state.include[cb.dataset.inc]; });
}
for (const [id, key] of Object.entries(expFields)) {
  $(id).addEventListener("input", e => {
    state[key] = e.target.value;
    const v = num(e.target.value);
    const bad = (key === "wellVol" || key === "shake") && (Number.isNaN(v) || v < 0);
    e.target.setAttribute("aria-invalid", bad ? "true" : "false");
    if (key === "wellVol") updateDerived(); else changed();
  });
}
document.querySelectorAll("[data-inc]").forEach(cb => cb.addEventListener("change", () => { state.include[cb.dataset.inc] = cb.checked; changed(); }));

/* ---------- Samples ---------- */
const plusSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16M4 12h16" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';

function renderSamples() {
  const active = document.activeElement && document.activeElement.id;
  const host = $("samples");
  host.innerHTML = state.samples.map((s, i) => s.kind === "protein" ? proteinCard(s, i) : bufferCard(s, i)).join("") + `
    <div class="add-tile">
      <button type="button" class="add-big" data-act="add-protein" aria-label="Add sample">${plusSvg}</button>
      <div><strong>Add sample</strong><p>Protein, antibody or other analyte</p></div>
      <button type="button" class="small-btn" data-act="add-buffer">+ Add buffer or solution</button>
    </div>`;
  if (active && $(active)) $(active).focus();
  updateDerived();
}

function headHtml(s, i) {
  return `<div class="card-head">
      <span class="card-num" aria-hidden="true">${i + 1}</span>
      <div class="field"><label for="n-${s.id}">${s.kind === "buffer" ? "Buffer or solution" : "Sample name"}</label>
        <input type="text" id="n-${s.id}" data-f="name" value="${esc(s.name)}" placeholder="${s.kind === "buffer" ? "e.g. 1× kinetics buffer" : "e.g. RBD"}" autocomplete="off"></div>
      <div class="field"><label for="l-${s.id}">Plate label</label>
        <input type="text" id="l-${s.id}" data-f="label" value="${esc(s.label)}" maxlength="6" placeholder="${esc(sampleLabel({ ...s, label: "" }))}" autocomplete="off"></div>
      <button type="button" class="icon-btn danger" data-act="remove-sample" aria-label="Remove ${esc(sampleName(s))}" title="Remove">×</button>
    </div>`;
}
function bufferCard(s, i) {
  return `<article class="sample-card" data-sid="${s.id}">${headHtml(s, i)}<p class="card-foot" id="o-${s.id}"></p></article>`;
}
function proteinCard(s, i) {
  const a280 = s.mode !== "direct";
  const srcFields = a280 ? `
      <div class="conc-grid">
        <div class="field"><label for="a-${s.id}">A280 (1 cm)</label>
          <input type="number" id="a-${s.id}" data-f="a280" value="${esc(s.a280)}" step="any" min="0" inputmode="decimal"></div>
        <div class="field"><label for="e-${s.id}">Ext. coefficient</label>
          <div class="unit-pair"><input type="number" class="with-unit" id="e-${s.id}" data-f="ext" value="${esc(s.ext)}" step="any" min="0" inputmode="decimal">
          <label class="sr-only" for="eu-${s.id}">Extinction coefficient units</label>
          <select id="eu-${s.id}" data-f="extUnit">
            <option value="abs01"${s.extUnit !== "molar" ? " selected" : ""}>Abs 0.1%</option>
            <option value="molar"${s.extUnit === "molar" ? " selected" : ""}>M⁻¹ cm⁻¹</option>
          </select></div></div>
        <div class="field"><label for="m-${s.id}">MW (kDa)</label>
          <input type="number" id="m-${s.id}" data-f="mw" value="${esc(s.mw)}" step="any" min="0" inputmode="decimal"></div>
      </div>` : `
      <div class="conc-grid two">
        <div class="field"><label for="c-${s.id}">Stock concentration</label>
          <div class="unit-pair"><input type="number" class="with-unit" id="c-${s.id}" data-f="conc" value="${esc(s.conc)}" step="any" min="0" inputmode="decimal">
          <label class="sr-only" for="cu-${s.id}">Stock concentration units</label>
          <select id="cu-${s.id}" data-f="concUnit">
            ${["uM", "nM", "mgml"].map(u => `<option value="${u}"${s.concUnit === u ? " selected" : ""}>${unitLabel(u)}</option>`).join("")}
          </select></div></div>
        <div class="field"><label for="m-${s.id}">MW (kDa) <span class="kind-tag">optional</span></label>
          <input type="number" id="m-${s.id}" data-f="mw" value="${esc(s.mw)}" step="any" min="0" inputmode="decimal"></div>
      </div>`;
  const rows = s.dils.map(d => `
      <tr data-did="${d.id}" id="dr-${d.id}">
        <td class="conc-cell"><div class="unit-pair">
          <label class="sr-only" for="dc-${d.id}">Target concentration</label>
          <input type="number" class="with-unit" id="dc-${d.id}" data-f="conc" value="${esc(d.conc)}" step="any" min="0" inputmode="decimal">
          <label class="sr-only" for="du-${d.id}">Target concentration units</label>
          <select id="du-${d.id}" data-f="unit"><option value="nM"${d.unit !== "uM" ? " selected" : ""}>nM</option><option value="uM"${d.unit === "uM" ? " selected" : ""}>µM</option></select>
        </div></td>
        <td class="vol-cell"><label class="sr-only" for="dv-${d.id}">Final volume (µL)</label>
          <input type="number" id="dv-${d.id}" data-f="vol" value="${esc(d.vol)}" step="any" min="0" inputmode="decimal"></td>
        <td class="num" id="ds-${d.id}"></td><td class="num" id="db-${d.id}"></td><td class="num" id="dm-${d.id}"></td><td class="num" id="dw-${d.id}"></td>
        <td><button type="button" class="icon-btn" data-act="remove-dil" aria-label="Remove this concentration" title="Remove">×</button></td>
      </tr>
      <tr class="msg" id="dmsg-${d.id}" hidden><td colspan="7"></td></tr>`).join("");
  return `<article class="sample-card" data-sid="${s.id}">
    ${headHtml(s, i)}
    <fieldset class="seg"><legend class="sr-only">Concentration source for ${esc(sampleName(s))}</legend>
      <label><input type="radio" name="mode-${s.id}" id="ma-${s.id}" value="a280" data-f="mode"${a280 ? " checked" : ""}>From A280</label>
      <label><input type="radio" name="mode-${s.id}" id="md-${s.id}" value="direct" data-f="mode"${a280 ? "" : " checked"}>Known concentration</label>
    </fieldset>
    ${srcFields}
    <p class="stock-out" id="o-${s.id}" aria-live="polite"></p>
    <div class="table-scroll">
      <table class="dil-table">
        <thead><tr><th>Target</th><th>Final vol (µL)</th><th class="num">Stock (µL)</th><th class="num">Buffer (µL)</th><th class="num">Final (mg/mL)</th><th class="num">Wells</th><th><span class="sr-only">Remove</span></th></tr></thead>
        <tbody>${rows || `<tr><td colspan="7" class="muted">No concentrations yet.</td></tr>`}</tbody>
      </table>
    </div>
    <div class="btn-row">
      <button type="button" class="small-btn" data-act="add-dil">+ Add concentration</button>
      <button type="button" class="small-btn" data-act="toggle-series" aria-expanded="false" aria-controls="sf-${s.id}">Serial dilution…</button>
    </div>
    <div class="series-form" id="sf-${s.id}" hidden>
      <div class="field"><label for="st-${s.id}">Highest</label>
        <div class="unit-pair"><input type="number" class="with-unit" id="st-${s.id}" step="any" min="0" inputmode="decimal" placeholder="200">
        <label class="sr-only" for="stu-${s.id}">Units</label>
        <select id="stu-${s.id}"><option value="nM">nM</option><option value="uM">µM</option></select></div></div>
      <div class="field"><label for="sx-${s.id}">Fold</label><input type="number" id="sx-${s.id}" value="2" step="any" min="1" inputmode="decimal"></div>
      <div class="field"><label for="sn-${s.id}">Number</label><input type="number" id="sn-${s.id}" value="7" step="1" min="1" max="24" inputmode="numeric"></div>
      <div class="field"><label for="sv-${s.id}">Vol (µL)</label><input type="number" id="sv-${s.id}" step="any" min="0" inputmode="decimal" placeholder="${esc(state.wellVol || "200")}"></div>
      <button type="button" class="small-btn" data-act="make-series">Add</button>
      <p class="hint msg-err" id="se-${s.id}" style="grid-column: 1 / -1" hidden></p>
    </div>
    <p class="card-foot" id="t-${s.id}"></p>
  </article>`;
}

/* Update computed numbers in place so typing never loses focus. */
function updateDerived() {
  for (const s of state.samples) {
    const out = $(`o-${s.id}`);
    if (!out) continue;
    if (s.kind === "buffer") {
      const n = wellsUsing(s.id), vw = wellVol();
      out.textContent = n ? `Used in ${n} well${n > 1 ? "s" : ""}${vw ? ` · ${fmt(n * vw)} µL at ${fmt(vw)} µL per well` : ""}` : "Not on the plate yet.";
      continue;
    }
    const st = stockOf(s);
    out.classList.toggle("error", !!st.error);
    if (st.error) out.textContent = st.error;
    else if (st.uM == null && st.mgml == null) out.textContent = st.hint || "";
    else out.innerHTML = `Stock: <strong>${fmt(st.mgml)} mg/mL</strong> · <strong>${fmt(st.uM)} µM</strong>${st.hint ? ` <span class="muted">(${esc(st.hint)})</span>` : ""}`;
    markInvalid(s, st);
    let total = 0, any = false;
    for (const d of s.dils) {
      const r = dilOf(s, d, st);
      $(`ds-${d.id}`).textContent = fmt(r.stockUL);
      $(`db-${d.id}`).textContent = fmt(r.bufUL);
      $(`dm-${d.id}`).textContent = fmt(r.mgml);
      $(`dw-${d.id}`).textContent = r.wells || "";
      if (r.stockUL != null) { total += r.stockUL; any = true; }
      const msg = $(`dmsg-${d.id}`);
      msg.hidden = !r.msgs.length;
      $(`dr-${d.id}`).classList.toggle("has-msg", r.msgs.length > 0);
      msg.firstElementChild.innerHTML = r.msgs.map(([k, t]) => `<span class="msg-${k}">${esc(t)}</span>`).join("<br>");
      $(`dc-${d.id}`).setAttribute("aria-invalid", r.msgs.some(m => m[0] === "err" && !/volume/.test(m[1])) ? "true" : "false");
    }
    $(`t-${s.id}`).textContent = any ? `Total stock needed: ${fmt(total)} µL` : "";
  }
  renderAssignOptions();
  samplePlate.refresh();
  changed();
}
function markInvalid(s, st) {
  for (const [pre, f] of [["a", "a280"], ["e", "ext"], ["m", "mw"], ["c", "conc"]]) {
    const el = $(`${pre}-${s.id}`);
    if (!el) continue;
    const v = num(s[f]);
    el.setAttribute("aria-invalid", (Number.isNaN(v) || (v !== null && v <= 0) || (st.error && /coefficient|ε|Abs/.test(st.error) && f === "ext")) ? "true" : "false");
  }
}

$("samples").addEventListener("input", onSampleField);
$("samples").addEventListener("change", onSampleField);
function onSampleField(e) {
  const el = e.target, f = el.dataset.f;
  if (!f) return;
  const s = findSample(el.closest("[data-sid]").dataset.sid);
  const row = el.closest("[data-did]");
  if (row) { const d = s.dils.find(x => x.id === row.dataset.did); d[f] = el.value; }
  else s[f] = el.value;
  if (f === "mode" && e.type === "change") { renderSamples(); return; }
  if (f === "name" || f === "label") {
    const lbl = $(`l-${s.id}`); if (lbl) lbl.placeholder = sampleLabel({ ...s, label: "" });
  }
  updateDerived();
}

$("samples").addEventListener("click", e => {
  const btn = e.target.closest("[data-act]");
  if (!btn) return;
  const act = btn.dataset.act;
  if (act === "add-protein" || act === "add-buffer") {
    const s = newSample(act === "add-protein" ? "protein" : "buffer");
    state.samples.push(s);
    renderSamples();
    $(`n-${s.id}`).focus();
    return;
  }
  const s = findSample(btn.closest("[data-sid]").dataset.sid);
  if (act === "remove-sample") {
    const n = wellsUsing(s.id);
    if (n && !confirm(`${sampleName(s)} is assigned to ${n} well${n > 1 ? "s" : ""}. Remove it and clear those wells?`)) return;
    for (const [k, w] of Object.entries(state.plate)) if (w.sampleId === s.id) delete state.plate[k];
    state.samples = state.samples.filter(x => x !== s);
    renderSamples();
  } else if (act === "add-dil") {
    const last = s.dils[s.dils.length - 1];
    const d = newDil("", last ? last.unit : "nM", last ? last.vol : "");
    s.dils.push(d);
    renderSamples();
    $(`dc-${d.id}`).focus();
  } else if (act === "remove-dil") {
    const did = btn.closest("[data-did]").dataset.did;
    const n = wellsUsing(s.id, did);
    if (n && !confirm(`This concentration is assigned to ${n} well${n > 1 ? "s" : ""}. Remove it? Those wells keep the sample but lose the concentration.`)) return;
    s.dils = s.dils.filter(d => d.id !== did);
    for (const w of Object.values(state.plate)) if (w.dilId === did) w.dilId = "";
    renderSamples();
  } else if (act === "toggle-series") {
    const form = $(`sf-${s.id}`);
    form.hidden = !form.hidden;
    btn.setAttribute("aria-expanded", String(!form.hidden));
    if (!form.hidden) $(`st-${s.id}`).focus();
  } else if (act === "make-series") {
    const top = num($(`st-${s.id}`).value), fold = num($(`sx-${s.id}`).value), n = num($(`sn-${s.id}`).value);
    const volRaw = $(`sv-${s.id}`).value || state.wellVol;
    const vol = num(volRaw), err = $(`se-${s.id}`);
    let msg = "";
    if (!(top > 0)) msg = "Enter the highest concentration.";
    else if (!(fold > 1)) msg = "Fold must be greater than 1.";
    else if (!(n >= 1 && n <= 24 && Number.isInteger(n))) msg = "Number must be a whole number from 1 to 24.";
    else if (!(vol > 0)) msg = "Enter a positive final volume.";
    err.hidden = !msg; err.textContent = msg;
    if (msg) return;
    const unit = $(`stu-${s.id}`).value;
    s.dils = s.dils.filter(d => d.conc !== "" || wellsUsing(s.id, d.id));
    for (let i = 0; i < n; i++) s.dils.push(newDil(String(Number((top / fold ** i).toPrecision(4))), unit, String(vol)));
    renderSamples();
  }
});

/* ---------- Plate component (sample plate and biosensor tray) ---------- */
function createPlate(host, { describe, onSelect, onDelete, noun }) {
  const sel = new Set();
  let anchor = "A1", focusKey = "A1", drag = null;
  let html = `<button type="button" class="hdr" data-all tabindex="-1" aria-label="Select all ${noun}s">⋰</button>`;
  html += COLS.map(c => `<button type="button" class="hdr" data-col="${c}" tabindex="-1" aria-label="Select column ${c}">${c}</button>`).join("");
  for (const r of ROWS) {
    html += `<button type="button" class="hdr row-hdr" data-row="${r}" tabindex="-1" aria-label="Select row ${r}">${r}</button>`;
    html += COLS.map(c => `<button type="button" class="well" data-k="${r}${c}" tabindex="${r + c === "A1" ? 0 : -1}" aria-pressed="false"></button>`).join("");
  }
  host.innerHTML = html;
  const wells = Object.fromEntries([...host.querySelectorAll(".well")].map(b => [b.dataset.k, b]));

  function rect(a, b) {
    const r0 = Math.min(ROWS.indexOf(rowOf(a)), ROWS.indexOf(rowOf(b))), r1 = Math.max(ROWS.indexOf(rowOf(a)), ROWS.indexOf(rowOf(b)));
    const c0 = Math.min(colOf(a), colOf(b)), c1 = Math.max(colOf(a), colOf(b));
    return WELLS_BY_COL.filter(k => { const r = ROWS.indexOf(rowOf(k)), c = colOf(k); return r >= r0 && r <= r1 && c >= c0 && c <= c1; });
  }
  function paint() {
    for (const [k, b] of Object.entries(wells)) { const on = sel.has(k); b.classList.toggle("sel", on); b.setAttribute("aria-pressed", String(on)); }
    onSelect(sel.size);
  }
  function setSel(keys, keep) { if (!keep) sel.clear(); keys.forEach(k => sel.add(k)); paint(); }
  function focusWell(k) { wells[focusKey].tabIndex = -1; focusKey = k; wells[k].tabIndex = 0; wells[k].focus(); }

  host.addEventListener("pointerdown", e => {
    const w = e.target.closest(".well");
    if (!w || e.button !== 0) return;
    e.preventDefault();
    const k = w.dataset.k, add = e.metaKey || e.ctrlKey;
    focusWell(k);
    if (e.shiftKey) { setSel(rect(anchor, k), add); return; }
    if (add && sel.has(k)) { sel.delete(k); anchor = k; paint(); return; }
    anchor = k;
    drag = { start: k, base: add ? new Set(sel) : new Set() };
    applyDrag(k);
    try { host.setPointerCapture(e.pointerId); } catch { /* synthetic or finished pointer */ }
  });
  function applyDrag(k) { sel.clear(); drag.base.forEach(x => sel.add(x)); rect(drag.start, k).forEach(x => sel.add(x)); paint(); }
  host.addEventListener("pointermove", e => {
    if (!drag) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const w = el && el.closest(".well");
    if (w && host.contains(w)) applyDrag(w.dataset.k);
  });
  const end = () => { drag = null; };
  host.addEventListener("pointerup", end);
  host.addEventListener("pointercancel", end);

  host.addEventListener("click", e => {
    const h = e.target.closest(".hdr");
    if (!h) return;
    const add = e.metaKey || e.ctrlKey || e.shiftKey;
    if (h.hasAttribute("data-all")) { sel.size === 96 ? setSel([], false) : setSel(WELLS_BY_COL, false); return; }
    const keys = h.dataset.col ? ROWS.map(r => r + h.dataset.col) : COLS.map(c => h.dataset.row + c);
    setSel(keys, add);
    anchor = keys[0];
  });

  host.addEventListener("keydown", e => {
    const w = e.target.closest(".well");
    if (!w) return;
    const k = w.dataset.k;
    let r = ROWS.indexOf(rowOf(k)), c = colOf(k);
    const moves = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (moves[e.key]) {
      e.preventDefault();
      r = Math.min(7, Math.max(0, r + moves[e.key][0])); c = Math.min(12, Math.max(1, c + moves[e.key][1]));
      const next = ROWS[r] + c;
      focusWell(next);
      if (e.shiftKey) setSel(rect(anchor, next), false); else anchor = next;
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      sel.has(k) ? sel.delete(k) : sel.add(k);
      anchor = k; paint();
    } else if (e.key === "Escape") {
      setSel([], false);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault(); onDelete();
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "a") {
      e.preventDefault(); setSel(WELLS_BY_COL, false);
    }
  });

  return {
    sel,
    clearSel() { setSel([], false); },
    refresh() {
      for (const [k, b] of Object.entries(wells)) {
        const d = describe(k);
        b.style.background = d.fill || "";
        b.classList.toggle("filled", !!d.fill);
        b.classList.toggle("ref", !!d.hatch);
        b.innerHTML = (d.lines || []).map((t, i) => `<span class="l${i + 1}">${esc(t)}</span>`).join("");
        b.setAttribute("aria-label", `${k}${d.title ? ", " + d.title : ", empty"}`);
        b.title = `${k}${d.title ? ": " + d.title : ""}`;
      }
    },
  };
}

/* What a sample plate well shows. */
function describeWell(k) {
  const w = state.plate[k];
  if (!w) return {};
  const t = TYPE[w.type] || TYPE.other, s = findSample(w.sampleId);
  const d = s && s.dils ? s.dils.find(x => x.id === w.dilId) : null;
  const c = d ? num(d.conc) : null, conc = c > 0 ? `${Number(c.toPrecision(3))}${unitLabel(d.unit)}` : "";
  const lines = [t.abbr];
  if (s) lines.push(sampleLabel(s));
  if (conc) lines.push(conc);
  return { fill: t.fill, lines, title: [t.name, s && sampleName(s), d && dilLabel(d)].filter(Boolean).join(", ") };
}
/* Biosensors are colored by type, in order of first use down the tray. */
function sensorColors() {
  const map = {};
  for (const k of WELLS_BY_COL) { const t = state.tips[k]; if (t && !(t.sensor in map)) map[t.sensor] = SENSOR_FILLS[Object.keys(map).length % SENSOR_FILLS.length]; }
  return map;
}
function describeTip(k) {
  const t = state.tips[k];
  if (!t) return {};
  const ref = t.role === "reference";
  return { fill: sensorColors()[t.sensor], hatch: ref, lines: ref ? [t.sensor, "Ref"] : [t.sensor], title: `${t.sensor}${ref ? ", reference sensor" : ""}` };
}

const samplePlate = createPlate($("samplePlate"), {
  noun: "well", describe: describeWell,
  onSelect: n => {
    $("plateSelCount").textContent = n ? `${n} well${n > 1 ? "s" : ""} selected` : "No wells selected";
    $("pAssign").disabled = !n; $("pClear").disabled = !n;
    $("pAssign").textContent = n ? `Assign to ${n} well${n > 1 ? "s" : ""}` : "Assign";
  },
  onDelete: () => clearSelected("plate"),
});
const tipPlate = createPlate($("tipPlate"), {
  noun: "tip", describe: describeTip,
  onSelect: n => {
    $("tipSelCount").textContent = n ? `${n} tip${n > 1 ? "s" : ""} selected` : "No tips selected";
    $("tAssign").disabled = !n; $("tClear").disabled = !n;
    $("tAssign").textContent = n ? `Assign to ${n} tip${n > 1 ? "s" : ""}` : "Assign";
  },
  onDelete: () => clearSelected("tips"),
});

function showMsg(el, text, kind = "") {
  el.className = `status assign-msg ${kind}`;
  el.textContent = text;
}

/* ---------- Sample plate assignment ---------- */
$("pType").innerHTML = STEP_TYPES.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join("");
function renderAssignOptions() {
  const ps = $("pSample"), prev = ps.value;
  ps.innerHTML = `<option value="">— None —</option>` + state.samples.map(s => `<option value="${s.id}">${esc(sampleName(s))} (${esc(sampleLabel(s))})</option>`).join("");
  if ([...ps.options].some(o => o.value === prev)) ps.value = prev;
  renderConcOptions();
}
function renderConcOptions() {
  const pc = $("pConc"), prev = pc.value, s = findSample($("pSample").value);
  const dils = s && s.dils ? s.dils.filter(d => targetUM(d) > 0) : [];
  pc.disabled = !dils.length;
  pc.innerHTML = `<option value="">${dils.length ? "— None —" : "Not needed"}</option>`
    + (dils.length > 1 ? `<option value="series">Series, high to low down the selection</option>` : "")
    + dils.map(d => `<option value="${d.id}">${esc(dilLabel(d))}</option>`).join("");
  if ([...pc.options].some(o => o.value === prev)) pc.value = prev;
}
$("pSample").addEventListener("change", renderConcOptions);
$("pType").addEventListener("change", () => {
  /* Suggest a sample that fits the step: buffers for buffer steps, proteins otherwise. */
  const type = $("pType").value, cur = findSample($("pSample").value);
  const wantBuffer = ["baseline", "dissociation", "reference"].includes(type);
  if (!cur || (cur.kind === "buffer") !== wantBuffer) {
    const pick = state.samples.find(s => (s.kind === "buffer") === wantBuffer);
    if (pick) { $("pSample").value = pick.id; renderConcOptions(); }
  }
});

$("pAssign").addEventListener("click", () => {
  const keys = WELLS_BY_COL.filter(k => samplePlate.sel.has(k));
  if (!keys.length) return;
  const type = $("pType").value, sampleId = $("pSample").value, conc = $("pConc").value;
  const s = findSample(sampleId);
  let note = "";
  if (conc === "series") {
    const dils = s.dils.filter(d => targetUM(d) > 0).sort((a, b) => targetUM(b) - targetUM(a));
    keys.slice(0, dils.length).forEach((k, i) => { state.plate[k] = { type, sampleId, dilId: dils[i].id }; });
    if (keys.length > dils.length) note = ` ${keys.length - dils.length} extra well${keys.length - dils.length > 1 ? "s were" : " was"} left unchanged.`;
    else if (keys.length < dils.length) note = ` Only the top ${keys.length} of ${dils.length} concentrations fit.`;
  } else {
    keys.forEach(k => { state.plate[k] = { type, sampleId, dilId: conc }; });
  }
  showMsg($("pMsg"), `Assigned ${Math.min(keys.length, conc === "series" ? s.dils.length : keys.length)} well(s) as ${TYPE[type].name}${s ? `, ${sampleName(s)}` : ""}.${note}`, note ? "warning" : "success");
  samplePlate.clearSel();
  updateDerived();
});
function clearSelected(which) {
  const plate = which === "plate" ? samplePlate : tipPlate;
  const n = [...plate.sel].filter(k => state[which][k]).length;
  plate.sel.forEach(k => delete state[which][k]);
  showMsg($(which === "plate" ? "pMsg" : "tMsg"), n ? `Cleared ${n} ${which === "plate" ? "well" : "tip"}${n > 1 ? "s" : ""}.` : "Nothing to clear in the selection.");
  if (which === "plate") updateDerived(); else { tipPlate.refresh(); changed(); }
}
$("pClear").addEventListener("click", () => clearSelected("plate"));
$("pNone").addEventListener("click", () => samplePlate.clearSel());

/* ---------- Biosensor tray assignment ---------- */
$("sensorList").innerHTML = SENSORS.map(s => `<option value="${s}">`).join("");
$("tAssign").addEventListener("click", () => {
  const sensor = $("tSensor").value.trim();
  if (!sensor) { showMsg($("tMsg"), "Enter a biosensor type first.", "error"); $("tSensor").focus(); return; }
  const role = $("tRole").value, keys = [...tipPlate.sel];
  keys.forEach(k => { state.tips[k] = { sensor: sensor.slice(0, 10), role }; });
  showMsg($("tMsg"), `Assigned ${keys.length} tip${keys.length > 1 ? "s" : ""} as ${sensor}${role === "reference" ? " (reference)" : ""}.`, "success");
  tipPlate.clearSel();
  tipPlate.refresh();
  changed();
});
$("tClear").addEventListener("click", () => clearSelected("tips"));
$("tNone").addEventListener("click", () => tipPlate.clearSel());

function renderLegends() {
  const used = new Map();
  for (const w of Object.values(state.plate)) used.set(w.type, (used.get(w.type) || 0) + 1);
  $("sampleLegend").innerHTML = STEP_TYPES.filter(t => used.has(t.id))
    .map(t => `<span><i style="background:${t.fill}"></i>${esc(t.name)} · ${used.get(t.id)}</span>`).join("") || `<span class="muted">No wells assigned yet.</span>`;
  const colors = sensorColors(), counts = {};
  let refs = 0;
  for (const t of Object.values(state.tips)) { counts[t.sensor] = (counts[t.sensor] || 0) + 1; if (t.role === "reference") refs++; }
  $("tipLegend").innerHTML = Object.keys(colors).map(s => `<span><i style="background:${colors[s]}"></i>${esc(s)} · ${counts[s]}</span>`).join("")
    + (refs ? `<span><i class="ref"></i>Reference · ${refs}</span>` : "") || `<span class="muted">No tips assigned yet.</span>`;
}

/* ---------- Assay steps ---------- */
function renderSteps() {
  const body = $("stepsBody");
  body.innerHTML = state.steps.map((st, i) => `
    <tr data-step="${st.id}">
      <td>${i + 1}</td>
      <td><label class="sr-only" for="sty-${st.id}">Step ${i + 1} type</label>
        <select id="sty-${st.id}" data-sf="type">${STEP_TYPES.filter(t => t.id !== "reference").map(t => `<option value="${t.id}"${t.id === st.type ? " selected" : ""}>${esc(t.name)}</option>`).join("")}</select></td>
      <td><label class="sr-only" for="sco-${st.id}">Step ${i + 1} plate column</label>
        <select id="sco-${st.id}" data-sf="col"><option value="">—</option>${COLS.map(c => `<option value="${c}"${String(c) === String(st.col) ? " selected" : ""}>${c}</option>`).join("")}</select></td>
      <td><label class="sr-only" for="sti-${st.id}">Step ${i + 1} time in seconds</label>
        <input type="number" id="sti-${st.id}" data-sf="time" value="${esc(st.time)}" min="0" step="1" inputmode="numeric"></td>
      <td><label class="sr-only" for="ssh-${st.id}">Step ${i + 1} shake speed in rpm</label>
        <input type="number" id="ssh-${st.id}" data-sf="shake" value="${esc(st.shake)}" min="0" step="1" inputmode="numeric"></td>
      <td><button type="button" class="icon-btn" data-sact="remove" aria-label="Remove step ${i + 1}" title="Remove">×</button></td>
    </tr>`).join("") || `<tr><td colspan="6" class="muted">No steps yet. Add steps one by one or fill a typical kinetics run.</td></tr>`;
  updateStepTotal();
}
function updateStepTotal() {
  let total = 0, bad = false;
  for (const st of state.steps) {
    const t = num(st.time);
    if (Number.isNaN(t) || t < 0) bad = true; else if (t) total += t;
    const el = $(`sti-${st.id}`); if (el) el.setAttribute("aria-invalid", Number.isNaN(t) || t < 0 ? "true" : "false");
  }
  $("stepsTotal").textContent = state.steps.length ? (bad ? "Times must be zero or more seconds." : `Total time per run: ${formatTime(total)}`) : "";
}
const formatTime = s => s >= 60 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${Math.round(s % 60)} s` : ""}` : `${s} s`;
function newStep(type = "baseline", time = "60", col = "") { return { id: uid(), type, col, time, shake: state.shake || "1000" }; }
$("stepsBody").addEventListener("input", onStepField);
$("stepsBody").addEventListener("change", onStepField);
function onStepField(e) {
  const f = e.target.dataset.sf; if (!f) return;
  const st = state.steps.find(x => x.id === e.target.closest("[data-step]").dataset.step);
  st[f] = e.target.value;
  updateStepTotal(); changed();
}
$("stepsBody").addEventListener("click", e => {
  const b = e.target.closest("[data-sact]"); if (!b) return;
  state.steps = state.steps.filter(x => x.id !== b.closest("[data-step]").dataset.step);
  renderSteps(); changed();
});
$("addStep").addEventListener("click", () => { state.steps.push(newStep()); renderSteps(); changed(); const last = state.steps[state.steps.length - 1]; $(`sty-${last.id}`).focus(); });
$("presetSteps").addEventListener("click", () => {
  if (state.steps.length && !confirm("Replace the current steps with a typical kinetics run?")) return;
  const colFor = (...types) => { for (const t of types) { const k = WELLS_BY_COL.find(k => state.plate[k] && state.plate[k].type === t); if (k) return String(colOf(k)); } return ""; };
  const bl = colFor("baseline", "dissociation");
  state.steps = [
    newStep("baseline", "60", bl),
    newStep("loading", "300", colFor("loading")),
    newStep("baseline", "60", bl),
    newStep("association", "300", colFor("association")),
    newStep("dissociation", "600", colFor("dissociation", "baseline")),
  ];
  renderSteps(); changed();
});

/* ---------- Summary sheet (SVG) ---------- */
const mctx = document.createElement("canvas").getContext("2d");
function textW(str, size, weight = 400) { mctx.font = `${weight} ${size}px ${FONT}`; return mctx.measureText(str).width; }
function fit(str, size, weight, maxW) {
  str = String(str ?? "");
  if (textW(str, size, weight) <= maxW) return str;
  while (str.length > 1 && textW(str + "…", size, weight) > maxW) str = str.slice(0, -1);
  return str + "…";
}
function wrap(str, size, maxW) {
  const lines = [];
  for (const para of String(str).split(/\n/)) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const test = line ? line + " " + word : word;
      if (textW(test, size) > maxW && line) { lines.push(line); line = word; } else line = test;
    }
    lines.push(line);
  }
  return lines;
}
const T = (x, y, str, o = {}) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${o.size || 13}"${o.weight ? ` font-weight="${o.weight}"` : ""} fill="${o.fill || INK}"${o.anchor ? ` text-anchor="${o.anchor}"` : ""}>${esc(str)}</text>`;

function svgTable(x, y, cols, rows, opts = {}) {
  const rh = 22, size = 12.5;
  let out = "", cx = x;
  const totalW = cols.reduce((a, c) => a + c.w, 0);
  for (const c of cols) {
    const tx = c.align === "right" ? cx + c.w - 6 : cx + 6;
    out += T(tx, y + 14, fit(c.h, 11.5, 600, c.w - 10), { size: 11.5, weight: 600, fill: MUTED, anchor: c.align === "right" ? "end" : null });
    cx += c.w;
  }
  out += `<line x1="${x}" y1="${y + 21}" x2="${x + totalW}" y2="${y + 21}" stroke="${INK}" stroke-width="1"/>`;
  let yy = y + 22;
  rows.forEach(row => {
    cx = x;
    const cells = row.cells || row;
    cols.forEach((c, i) => {
      const val = cells[i] ?? "";
      const tx = c.align === "right" ? cx + c.w - 6 : cx + 6;
      out += T(tx, yy + 15, fit(val, size, c.bold ? 600 : 400, c.w - 10), { size, weight: c.bold ? 600 : null, fill: row.fills && row.fills[i] || INK, anchor: c.align === "right" ? "end" : null });
      cx += c.w;
    });
    yy += rh;
    out += `<line x1="${x}" y1="${yy}" x2="${x + totalW}" y2="${yy}" stroke="${RULE}" stroke-width="1"/>`;
  });
  return { svg: out, h: yy - y };
}

function plateSvg(x0, y0, title, shape, describe, legend) {
  const P = 36, H = 20, R = 16;
  let out = T(x0, y0 + 14, title, { size: 15, weight: 700 });
  const gy = y0 + 26;
  out += `<rect x="${x0 + H - 6}" y="${gy + H - 6}" width="${12 * P + 12}" height="${8 * P + 12}" rx="10" fill="none" stroke="#9aa5ad" stroke-width="1.2"/>`;
  COLS.forEach(c => { out += T(x0 + H + (c - 1) * P + P / 2, gy + 12, String(c), { size: 11, fill: MUTED, anchor: "middle", weight: 600 }); });
  ROWS.forEach((r, i) => { out += T(x0 + 6, gy + H + i * P + P / 2 + 4, r, { size: 11, fill: MUTED, anchor: "middle", weight: 600 }); });
  for (const k of WELLS_BY_ROW) {
    const cx = x0 + H + (colOf(k) - 1) * P + P / 2, cy = gy + H + ROWS.indexOf(rowOf(k)) * P + P / 2;
    const d = describe(k);
    const fill = d.fill || "#ffffff", stroke = d.fill ? "#5f6b73" : "#b7c0c7";
    out += shape === "round"
      ? `<circle cx="${cx}" cy="${cy}" r="${R}" fill="${fill}" stroke="${stroke}" stroke-width="1"/>`
      : `<rect x="${cx - R}" y="${cy - R}" width="${2 * R}" height="${2 * R}" rx="3" fill="${fill}" stroke="${stroke}" stroke-width="1"/>`;
    if (d.hatch) out += `<rect x="${cx - R}" y="${cy - R}" width="${2 * R}" height="${2 * R}" rx="3" fill="url(#hatch)"/>`;
    /* Shrink each line to fit the well: round wells are narrower near the top and bottom. */
    const lines = d.lines || [], sizes = [8.5, 7.5, 7.5], gap = 8.6;
    const startY = cy - (lines.length - 1) * gap / 2 + 3;
    lines.forEach((t, i) => {
      const yy = startY + i * gap, dy = Math.max(Math.abs(yy - 3 - cy), Math.abs(yy - cy)) ;
      const room = shape === "round" ? 2 * Math.sqrt(Math.max(0, R * R - dy * dy)) - 3 : 2 * R - 4;
      const weight = i ? 500 : 700, size = Math.max(5.5, Math.min(sizes[i], sizes[i] * room / textW(t, sizes[i], weight)));
      out += T(cx, yy, fit(t, size, weight, room), { size: +size.toFixed(2), weight, anchor: "middle" });
    });
  }
  let ly = gy + H + 8 * P + 26, lx = x0;
  const maxX = x0 + H + 12 * P;
  for (const item of legend) {
    const label = item.label, w = 22 + textW(label, 11.5) + 18;
    if (lx + w > maxX && lx > x0) { lx = x0; ly += 20; }
    out += shape === "round" && !item.hatch
      ? `<circle cx="${lx + 7}" cy="${ly - 4}" r="7" fill="${item.fill}" stroke="#5f6b73"/>`
      : `<rect x="${lx}" y="${ly - 11}" width="14" height="14" rx="3" fill="${item.fill}" stroke="#5f6b73"/>${item.hatch ? `<rect x="${lx}" y="${ly - 11}" width="14" height="14" rx="3" fill="url(#hatch)"/>` : ""}`;
    out += T(lx + 20, ly, label, { size: 11.5 });
    lx += w;
  }
  return { svg: out, h: ly - y0 + 8, w: H + 12 * P };
}

/* Wells grouped by column, then by consecutive runs of the same step and sample. */
function columnGroups() {
  const rows = [];
  for (const c of COLS) {
    let run = null;
    for (const r of ROWS) {
      const k = r + c, w = state.plate[k];
      const key = w ? `${w.type}|${w.sampleId}` : null;
      if (run && run.key === key) { run.end = r; run.wells.push(w); continue; }
      if (run && run.key) rows.push(run);
      run = { key, col: c, start: r, end: r, wells: w ? [w] : [] };
    }
    if (run && run.key) rows.push(run);
  }
  return rows.map(g => {
    const w = g.wells[0], s = findSample(w.sampleId);
    const concs = g.wells.map(x => { const d = s && s.dils ? s.dils.find(y => y.id === x.dilId) : null; return d ? dilLabel(d) : ""; }).filter(Boolean);
    const unit = concs.length && concs.every(t => t.endsWith(concs[0].split(" ")[1])) ? concs[0].split(" ")[1] : "";
    const concText = !concs.length ? "" : concs.length === 1 ? concs[0] : unit ? concs.map(t => t.split(" ")[0]).join(", ") + " " + unit : concs.join(", ");
    return [String(g.col), g.start === g.end ? `${g.start}${g.col}` : `${g.start}–${g.end}`, TYPE[w.type].name, s ? sampleName(s) : "—", concText];
  });
}

let lastSheet = null;
function buildSheet() {
  const W = 1000, M = 36, inner = W - 2 * M, inc = state.include;
  let y = M, out = "";
  const breaks = [];
  const section = title => { breaks.push(y - 14); out += T(M, y + 14, title, { size: 15, weight: 700 }); y += 24; };

  out += T(M, y + 22, state.name.trim() || "Untitled BLI experiment", { size: 24, weight: 700 });
  y += 34;
  const vw = wellVol();
  const meta = [state.date && `Date ${state.date}`, state.operator && `Operator ${state.operator}`, state.instrument, num(state.temp) != null && `${state.temp} °C`,
    num(state.shake) > 0 && `${state.shake} rpm`, vw && `${fmt(vw)} µL per well`].filter(Boolean).join("   ·   ");
  if (meta) { out += T(M, y + 12, fit(meta, 12.5, 400, inner), { size: 12.5, fill: MUTED }); y += 20; }
  out += `<rect x="${M}" y="${y + 4}" width="${inner}" height="3" fill="${ACCENT}"/>`;
  y += 26;

  const proteins = state.samples.filter(s => s.kind === "protein");
  if (inc.samples && state.samples.length) {
    section("Samples");
    const rows = state.samples.map(s => {
      if (s.kind === "buffer") return [sampleName(s), sampleLabel(s), "Buffer", "", "", "", "", "", String(wellsUsing(s.id) || "")];
      const st = stockOf(s), a = s.mode !== "direct";
      const total = s.dils.reduce((acc, d) => { const r = dilOf(s, d, st); return r.stockUL != null ? acc + r.stockUL : acc; }, 0);
      return { cells: [sampleName(s), sampleLabel(s), a ? "A280" : "Known", a ? s.a280 : "", a && s.ext ? `${s.ext} ${s.extUnit === "molar" ? "M⁻¹cm⁻¹" : "(Abs 0.1%)"}` : "", s.mw, st.error ? "error" : fmt(st.mgml), st.error ? "" : fmt(st.uM), total ? fmt(total) : "", String(wellsUsing(s.id) || "")],
        fills: st.error ? { 6: "#a3261b" } : null };
    });
    const t = svgTable(M, y, [
      { h: "Sample", w: 190, bold: true }, { h: "Label", w: 60 }, { h: "Source", w: 66 }, { h: "A280", w: 60, align: "right" },
      { h: "Ext. coeff.", w: 126, align: "right" }, { h: "MW (kDa)", w: 76, align: "right" }, { h: "Stock (mg/mL)", w: 100, align: "right" },
      { h: "Stock (µM)", w: 86, align: "right" }, { h: "Stock used (µL)", w: 108, align: "right" }, { h: "Wells", w: inner - 872, align: "right" }], rows);
    out += t.svg; y += t.h + 28;
  }

  const dilRows = [];
  for (const s of proteins) {
    const st = stockOf(s);
    for (const d of s.dils) {
      if (!(targetUM(d) > 0)) continue;
      const r = dilOf(s, d, st);
      dilRows.push({ cells: [sampleName(s), dilLabel(d), d.vol, fmt(r.stockUL), fmt(r.bufUL), fmt(r.mgml), String(r.wells || ""), r.msgs.map(m => m[2] || m[1]).join("; ")],
        fills: { 7: r.msgs.some(m => m[0] === "err") ? "#a3261b" : "#8a5300" } });
    }
  }
  if (inc.dilutions && dilRows.length) {
    section("Dilutions (each made from stock)");
    const t = svgTable(M, y, [
      { h: "Sample", w: 200, bold: true }, { h: "Target", w: 90, align: "right" }, { h: "Final vol (µL)", w: 100, align: "right" },
      { h: "Stock (µL)", w: 90, align: "right" }, { h: "Buffer (µL)", w: 90, align: "right" }, { h: "Final (mg/mL)", w: 100, align: "right" },
      { h: "Wells", w: 56, align: "right" }, { h: "Note", w: inner - 726 }], dilRows);
    out += t.svg; y += t.h + 28;
  }

  if (inc.plates) {
    breaks.push(y - 14);
    const typeCount = new Map();
    for (const w of Object.values(state.plate)) typeCount.set(w.type, (typeCount.get(w.type) || 0) + 1);
    const pl = plateSvg(M, y, "Sample plate", "round", describeWell,
      STEP_TYPES.filter(t => typeCount.has(t.id)).map(t => ({ fill: t.fill, label: `${t.abbr}  ${t.name}` })));
    const colors = sensorColors();
    const tipLegend = Object.entries(colors).map(([s, f]) => ({ fill: f, label: s }));
    if (Object.values(state.tips).some(t => t.role === "reference")) tipLegend.push({ fill: "#ffffff", hatch: true, label: "Reference sensor" });
    const tp = plateSvg(M + inner - pl.w, y, "Biosensor tray", "square", describeTip, tipLegend);
    out += pl.svg + tp.svg;
    y += Math.max(pl.h, tp.h) + 26;
  }

  const groups = columnGroups();
  if (inc.columns && groups.length) {
    section("Sample plate by column");
    const t = svgTable(M, y, [{ h: "Column", w: 70, bold: true }, { h: "Wells", w: 80 }, { h: "Step", w: 170 }, { h: "Sample", w: 220 }, { h: "Concentration", w: inner - 540 }], groups);
    out += t.svg; y += t.h + 28;
  }

  if (inc.steps && state.steps.length) {
    section("Assay steps");
    let total = 0;
    const rows = state.steps.map((st, i) => { const t = num(st.time); if (t > 0) total += t; return [String(i + 1), TYPE[st.type] ? TYPE[st.type].name : st.type, st.col ? `Column ${st.col}` : "", st.time, st.shake]; });
    const t = svgTable(M, y, [{ h: "#", w: 40 }, { h: "Step", w: 200, bold: true }, { h: "Plate column", w: 140 }, { h: "Time (s)", w: 100, align: "right" }, { h: "Shake (rpm)", w: 110, align: "right" }], rows);
    out += t.svg; y += t.h + 18;
    out += T(M, y, `Total time per run: ${formatTime(total)}`, { size: 12.5, fill: MUTED });
    y += 28;
  }

  if (inc.notes && state.notes.trim()) {
    section("Notes");
    for (const line of wrap(state.notes.trim(), 13, inner)) { out += T(M, y + 13, line, { size: 13 }); y += 19; }
    y += 14;
  }
  y += M - 14;
  const H = Math.ceil(y);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${FONT.replace(/"/g, "'")}">
<defs><pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1.4" height="5" fill="#20252d" fill-opacity="0.35"/></pattern></defs>
<rect width="${W}" height="${H}" fill="#ffffff"/>
${out}</svg>`;
  lastSheet = { svg, W, H, breaks: breaks.filter(b => b > 0) };
  return lastSheet;
}

let previewTimer = 0;
function changed() {
  renderLegends();
  saveDraft();
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => { $("preview").innerHTML = buildSheet().svg; }, 120);
}

/* ---------- Export ---------- */
function fileBase() { return (state.name.trim() || "bli-experiment").replace(/[^\w.-]+/g, "_").slice(0, 80); }
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportMsg(text, kind = "") { const el = $("exportMsg"); el.hidden = !text; el.className = `status ${kind}`; el.textContent = text; }

function renderCanvas(scale) {
  const sheet = buildSheet();
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([sheet.svg], { type: "image/svg+xml;charset=utf-8" }));
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(sheet.W * scale); canvas.height = Math.round(sheet.H * scale);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve({ canvas, sheet });
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("The browser could not draw the summary.")); };
    img.src = url;
  });
}
const toBlob = (canvas, type, q) => new Promise(res => canvas.toBlob(res, type, q));

$("exSvg").addEventListener("click", () => {
  downloadBlob(new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${buildSheet().svg}`], { type: "image/svg+xml;charset=utf-8" }), `${fileBase()}.svg`);
  exportMsg("");
});
$("exPng").addEventListener("click", async () => {
  try {
    const { canvas } = await renderCanvas(300 / 96);
    const bytes = new Uint8Array(await (await toBlob(canvas, "image/png")).arrayBuffer());
    downloadBlob(new Blob([addPngDpi(bytes, 300)], { type: "image/png" }), `${fileBase()}.png`);
    exportMsg("");
  } catch (err) { exportMsg(err.message, "error"); }
});
$("exJpg").addEventListener("click", async () => {
  try {
    const { canvas } = await renderCanvas(300 / 96);
    downloadBlob(await toBlob(canvas, "image/jpeg", 0.92), `${fileBase()}.jpg`);
    exportMsg("");
  } catch (err) { exportMsg(err.message, "error"); }
});
$("exPdf").addEventListener("click", async () => {
  try {
    const scale = 3;
    const { canvas, sheet } = await renderCanvas(scale);
    /* US Letter landscape; the sheet is scaled to the page width and split between sections. */
    const PW = 792, PH = 612, PM = 30, k = (PW - 2 * PM) / sheet.W, pageUnits = (PH - 2 * PM) / k;
    const pages = [];
    let top = 0;
    while (top < sheet.H - 1) {
      let bottom = Math.min(sheet.H, top + pageUnits);
      if (bottom < sheet.H) {
        const cut = sheet.breaks.filter(b => b > top + 40 && b <= bottom).pop();
        if (cut) bottom = cut;
      }
      const slice = document.createElement("canvas");
      slice.width = canvas.width; slice.height = Math.round((bottom - top) * scale);
      const ctx = slice.getContext("2d");
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, slice.width, slice.height);
      ctx.drawImage(canvas, 0, Math.round(top * scale), canvas.width, slice.height, 0, 0, slice.width, slice.height);
      const jpeg = new Uint8Array(await (await toBlob(slice, "image/jpeg", 0.92)).arrayBuffer());
      pages.push({ jpeg, pxW: slice.width, pxH: slice.height, w: sheet.W * k, h: (bottom - top) * k });
      top = bottom;
    }
    downloadBlob(new Blob([makePdf(pages, PW, PH, PM)], { type: "application/pdf" }), `${fileBase()}.pdf`);
    exportMsg("");
  } catch (err) { exportMsg(err.message, "error"); }
});

/* Minimal PDF writer: one JPEG image per page. */
function makePdf(pages, PW, PH, PM) {
  const enc = s => { const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i) & 255; return a; };
  const parts = [], offsets = [];
  let len = 0;
  const push = u8 => { parts.push(u8); len += u8.length; };
  const obj = (n, dict, stream) => {
    offsets[n] = len;
    push(enc(`${n} 0 obj\n${dict}\n`));
    if (stream) { push(enc("stream\n")); push(stream); push(enc("\nendstream\n")); }
    push(enc("endobj\n"));
  };
  push(enc("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n"));
  const n = pages.length, pageIds = pages.map((_, i) => 3 + i * 3);
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, `<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(" ")}] /Count ${n} >>`);
  pages.forEach((p, i) => {
    const id = pageIds[i];
    const content = enc(`q ${p.w.toFixed(2)} 0 0 ${p.h.toFixed(2)} ${PM} ${(PH - PM - p.h).toFixed(2)} cm /Im0 Do Q`);
    obj(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`);
    obj(id + 1, `<< /Type /XObject /Subtype /Image /Width ${p.pxW} /Height ${p.pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>`, p.jpeg);
    obj(id + 2, `<< /Length ${content.length} >>`, content);
  });
  const total = 3 + n * 3, xref = len;
  let x = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let i = 1; i < total; i++) x += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  x += `trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  push(enc(x));
  return new Blob(parts, { type: "application/pdf" });
}

/* Write a pHYs chunk so the PNG opens at 300 dpi. */
function addPngDpi(png, dpi) {
  const ppm = Math.round(dpi / 0.0254);
  const chunk = new Uint8Array(21), v = new DataView(chunk.buffer);
  v.setUint32(0, 9); chunk.set([112, 72, 89, 115], 4); v.setUint32(8, ppm); v.setUint32(12, ppm); chunk[16] = 1;
  v.setUint32(17, crc32(chunk.subarray(4, 17)));
  const at = 33; // after signature (8) and IHDR (25)
  const out = new Uint8Array(png.length + 21);
  out.set(png.subarray(0, at), 0); out.set(chunk, at); out.set(png.subarray(at), at + 21);
  return out;
}
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
  return (c ^ 0xffffffff) >>> 0;
}

$("copyTable").addEventListener("click", async () => {
  const lines = [["Sample", "Stock (µM)", "Target", "Final vol (µL)", "Stock (µL)", "Buffer (µL)", "Final (mg/mL)", "Wells"].join("\t")];
  for (const s of state.samples.filter(x => x.kind === "protein")) {
    const st = stockOf(s);
    for (const d of s.dils) {
      if (!(targetUM(d) > 0)) continue;
      const r = dilOf(s, d, st);
      lines.push([sampleName(s), fmt(st.uM), dilLabel(d), d.vol, fmt(r.stockUL), fmt(r.bufUL), fmt(r.mgml), r.wells || ""].join("\t"));
    }
  }
  if (lines.length < 2) { exportMsg("No dilutions to copy yet.", "warning"); return; }
  try { await navigator.clipboard.writeText(lines.join("\n")); exportMsg("Dilution table copied. Paste it into a spreadsheet or notebook.", "success"); }
  catch { exportMsg("The browser blocked clipboard access. Use the SVG or PNG export instead.", "error"); }
});

/* ---------- Save / open / new ---------- */
$("saveJson").addEventListener("click", () => {
  downloadBlob(new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }), `${fileBase()}.json`);
});
$("openJson").addEventListener("click", () => $("jsonFile").click());
$("jsonFile").addEventListener("change", async e => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  const msg = $("fileMsg");
  try {
    state = normalize(JSON.parse(await file.text()));
    msg.hidden = true;
    renderAll();
  } catch (err) {
    msg.hidden = false;
    msg.textContent = `Could not open ${file.name}: ${err instanceof SyntaxError ? "the file is not valid JSON." : err.message}`;
  }
});
$("newExp").addEventListener("click", () => {
  if (!confirm("Start a new experiment? This clears the current setup from this page. Save it first if you need it.")) return;
  state = newState();
  renderAll();
});

function renderAll() {
  syncExpFields();
  samplePlate.clearSel(); tipPlate.clearSel();
  showMsg($("pMsg"), ""); showMsg($("tMsg"), "");
  renderSamples();
  renderSteps();
  tipPlate.refresh();
}
renderAll();
