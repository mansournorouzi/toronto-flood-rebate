// Address that saves requests. It must answer {saved: true, lead_id} for the same lead_id.
const WEBHOOK_URL = "https://bxuherqopinojhpkfjjd.supabase.co/functions/v1/rebate-lead";

// City of Toronto Basement Flooding Protection Subsidy rules, checked December 30, 2026
const ITEMS_CONFIG = [
  { id: 'backwater', name: 'Backwater Valve & Alarm', desc: '80% up to $1,600 per device (max 2 devices). Requires City building permit & inspection.', capPerUnit: 1600, maxQty: 2, minCost: 1500, maxCost: 5500, step: 100, defaultCost: 2800, defaultEnabled: true, defaultQty: 1 },
  { id: 'sump', name: 'Sump Pump & High-Water Alarm', desc: '80% up to $2,250 (max 1 device). The City asks for photos of the pump and its outdoor discharge pipe. Sewage ejector pumps are not covered.', capPerUnit: 2250, maxQty: 1, minCost: 800, maxCost: 5000, step: 100, defaultCost: 2800, defaultEnabled: true, defaultQty: 1 },
  { id: 'battery', name: 'Sump Pump Battery Backup', desc: '80% up to $300 (max 1 device). The invoice must list it separately from the pump, even if it is built in.', capPerUnit: 300, maxQty: 1, minCost: 250, maxCost: 1500, step: 50, defaultCost: 500, defaultEnabled: true, defaultQty: 1 },
  { id: 'assessment', name: 'Home Plumbing Assessment', desc: '80% up to $500 (one-time). Your plumber fills in the City\'s assessment form.', capPerUnit: 500, maxQty: 1, minCost: 300, maxCost: 1000, step: 25, defaultCost: 600, defaultEnabled: false, defaultQty: 1 },
  { id: 'severance', name: 'Weeping Tile Severance & Capping', desc: '80% up to $400. Disconnects the foundation drain from the City sewer.', capPerUnit: 400, maxQty: 1, minCost: 300, maxCost: 2000, step: 50, defaultCost: 600, defaultEnabled: false, defaultQty: 1 }
];

const ELIGIBILITY_ITEMS = [
  { id: 'e1', title: 'Registered owner of a 1 to 4 unit Toronto home', sub: 'Single-family, duplex, triplex, or fourplex inside City of Toronto.' },
  { id: 'e2', title: 'Downspouts disconnected from City sewer', sub: 'Or property has a formal City exemption on file.' },
  { id: 'e3', title: 'Compliant front-yard paving / parking pad', sub: 'Front yard paved areas comply with City of Toronto Zoning By-law.' },
  { id: 'e4', title: 'No outstanding City taxes or debts', sub: 'You can\'t owe the City when it processes your application.' },
  { id: 'e5', title: 'Hiring a City-licensed Toronto contractor', sub: 'T94, T92 or T87 for any of the work. T85 for a sump pump or pipe severance only.' }
];

const state = { propertyType: 'single', items: {}, eligibility: {}, requestId: null };
ITEMS_CONFIG.forEach(item => {
  state.items[item.id] = { enabled: item.defaultEnabled, qty: item.defaultQty, unitCost: item.defaultCost };
});
ELIGIBILITY_ITEMS.forEach(e => { state.eligibility[e.id] = false; });

const CHART_LABELS = { backwater: ['Backwater', 'valve'], sump: ['Sump', 'pump'], battery: ['Battery', 'backup'], assessment: ['Plumbing', 'assessment'], severance: ['Weeping', 'tile'] };
let subsidyChart = null;
const el = id => document.getElementById(id);

function fmtCAD(n) { return '$' + Math.round(n).toLocaleString('en-CA'); }

// Where the visitor came from: site name only, kept for this visit
const cameFrom = (() => {
  try {
    const saved = sessionStorage.getItem('from');
    if (saved) return JSON.parse(saved);
    const utm = new URLSearchParams(location.search).get('utm_source');
    let host = '';
    try { host = document.referrer ? new URL(document.referrer).hostname : ''; } catch (e) {}
    const v = { referrer: (utm || (host === location.hostname ? '' : host) || 'direct').slice(0, 100), page: location.pathname.slice(0, 200) };
    sessionStorage.setItem('from', JSON.stringify(v));
    return v;
  } catch (e) { return { referrer: '', page: '' }; }
})();

function computeTotals() {
  const eligibleProp = state.propertyType !== 'ineligible';
  let totalCost = 0;
  let totalSubsidy = 0;
  const breakdown = [];
  ITEMS_CONFIG.forEach(cfg => {
    const st = state.items[cfg.id];
    if (!st.enabled) return;
    const itemTotal = st.unitCost * st.qty;
    const subsidy = eligibleProp ? Math.min(itemTotal * 0.8, cfg.capPerUnit * st.qty) : 0;
    totalCost += itemTotal;
    totalSubsidy += subsidy;
    breakdown.push({
      id: cfg.id,
      label: cfg.maxQty > 1 && st.qty > 1 ? `${cfg.name} (×${st.qty})` : cfg.name,
      qty: st.qty,
      cost: itemTotal,
      subsidy: Math.round(subsidy),
      net: Math.round(Math.max(0, itemTotal - subsidy))
    });
  });
  totalSubsidy = Math.min(totalSubsidy, 6650);
  return {
    totalCost, totalSubsidy, breakdown, eligibleProp,
    totalNet: Math.max(0, totalCost - totalSubsidy),
    pct: totalCost > 0 ? Math.round((totalSubsidy / totalCost) * 100) : 0
  };
}

function renderPropertyButtons() {
  document.querySelectorAll('.prop-btn').forEach(btn => {
    const active = btn.dataset.prop === state.propertyType;
    btn.setAttribute('aria-pressed', active);
    btn.className = 'prop-btn px-3.5 py-2.5 rounded-xl border text-left text-sm font-semibold transition-all ' + (
      active ? 'border-emerald-600 bg-emerald-50/70 text-navy-900 ring-2 ring-emerald-500/20'
             : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300');
  });
  el('ineligible-banner').classList.toggle('hidden', state.propertyType !== 'ineligible');
}

function keepFocus(container, draw) {
  const a = document.activeElement;
  const key = container.contains(a) && [...a.attributes].filter(x => x.name.startsWith('data-')).map(x => `[${x.name}="${x.value}"]`).join('');
  draw();
  if (key) { const next = container.querySelector(key); if (next) next.focus({ preventScroll: true }); }
}

function renderItems() { keepFocus(el('items-container'), drawItems); }

function drawItems() {
  const container = el('items-container');
  container.innerHTML = '';
  ITEMS_CONFIG.forEach(cfg => {
    const st = state.items[cfg.id];
    const eligibleProp = state.propertyType !== 'ineligible';
    const itemTotal = st.unitCost * st.qty;
    const itemSubsidy = eligibleProp ? Math.min(itemTotal * 0.8, cfg.capPerUnit * st.qty) : 0;
    const card = document.createElement('div');
    card.className = 'rounded-xl border p-4 transition-all ' + (
      st.enabled ? 'border-emerald-500/60 bg-emerald-50/25' : 'border-slate-200 bg-white hover:border-slate-300');
    card.innerHTML = `
      <div class="flex items-start justify-between gap-3">
        <label class="flex items-start gap-3 cursor-pointer flex-1">
          <input type="checkbox" data-toggle="${cfg.id}" ${st.enabled ? 'checked' : ''} class="mt-1 w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500" />
          <div>
            <div class="font-bold text-sm text-navy-900">${cfg.name}</div>
            <div class="text-xs text-slate-500 mt-0.5">${cfg.desc}</div>
          </div>
        </label>
        <div class="text-right shrink-0">
          <span data-badge="${cfg.id}" class="inline-block text-xs font-bold px-2 py-0.5 rounded-md ${st.enabled && eligibleProp ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}">
            ${st.enabled ? (eligibleProp ? '−' + fmtCAD(itemSubsidy) : '$0 rebate') : 'Max ' + fmtCAD(cfg.capPerUnit * cfg.maxQty)}
          </span>
        </div>
      </div>
      ${st.enabled ? `
      <div class="mt-4 pt-3.5 border-t border-slate-200/80 space-y-3">
        ${cfg.maxQty > 1 ? `
        <div class="flex items-center justify-between text-xs">
          <span class="font-semibold text-slate-700">Number of valves (max 2):</span>
          <div class="inline-flex rounded-lg border border-slate-200 bg-white overflow-hidden">
            <button type="button" data-qty-id="${cfg.id}" data-qty="1" class="px-3 py-1 font-semibold ${st.qty === 1 ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-50'}">1 valve</button>
            <button type="button" data-qty-id="${cfg.id}" data-qty="2" class="px-3 py-1 font-semibold ${st.qty === 2 ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-50'}">2 valves</button>
          </div>
        </div>` : ''}
        <div>
          <div class="flex items-center justify-between text-xs mb-1.5">
            <span class="font-semibold text-slate-700">Estimated cost${cfg.maxQty > 1 ? ' (per valve)' : ''}</span>
            <div class="flex items-center gap-1.5">
              <span class="text-slate-400">$</span>
              <input type="number" inputmode="numeric" aria-label="${cfg.name}, estimated cost in dollars" data-num="${cfg.id}" min="${cfg.minCost}" max="${cfg.maxCost}" step="${cfg.step}" value="${st.unitCost}" class="w-20 px-2 py-1 text-right font-bold text-navy-900 bg-white border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            </div>
          </div>
          <input type="range" aria-label="${cfg.name}, cost slider" data-range="${cfg.id}" min="${cfg.minCost}" max="${cfg.maxCost}" step="${cfg.step}" value="${st.unitCost}" class="w-full h-1.5 bg-slate-200 rounded-lg cursor-pointer" />
          <div class="flex justify-between text-xs text-slate-500 mt-1">
            <span>${fmtCAD(cfg.minCost)}</span>
            <span>You pay: <strong data-net="${cfg.id}" class="text-slate-700">${fmtCAD(Math.max(0, itemTotal - itemSubsidy))}</strong></span>
            <span>${fmtCAD(cfg.maxCost)}</span>
          </div>
        </div>
      </div>` : ''}`;
    container.appendChild(card);
  });
}

function updateSummaryAndChart() {
  const res = computeTotals();
  el('out-subsidy').textContent = fmtCAD(res.totalSubsidy);
  el('out-total').textContent = fmtCAD(res.totalCost);
  el('out-net').textContent = fmtCAD(res.totalNet);
  el('rebate-pct-badge').textContent = res.eligibleProp ? `${res.pct}% covered` : 'Not eligible';

  const formSum = el('form-attached-summary');
  if (res.breakdown.length === 0) {
    formSum.textContent = 'No work selected in the calculator. You can still send a request.';
  } else {
    formSum.innerHTML = `<strong>Items:</strong> ${res.breakdown.map(b => b.label).join(', ')}<br/><strong>Cost:</strong> ${fmtCAD(res.totalCost)}, <strong>subsidy:</strong> ${fmtCAD(res.totalSubsidy)}, <strong>you pay:</strong> ${fmtCAD(res.totalNet)}`;
  }

  // The numbers above work without the chart library, so a blocked or slow one breaks nothing
  if (typeof Chart === 'undefined') return;
  const labels = res.breakdown.length ? res.breakdown.map(b => CHART_LABELS[b.id]) : ['No items selected'];
  const subsidyData = res.breakdown.length ? res.breakdown.map(b => b.subsidy) : [0];
  const netData = res.breakdown.length ? res.breakdown.map(b => b.net) : [0];
  if (subsidyChart) {
    subsidyChart.data.labels = labels;
    subsidyChart.data.datasets[0].data = subsidyData;
    subsidyChart.data.datasets[1].data = netData;
    subsidyChart.update();
    return;
  }
  subsidyChart = new Chart(el('subsidyChart').getContext('2d'), {
    type: 'bar',
    data: { labels, datasets: [
      { label: 'City pays', data: subsidyData, backgroundColor: '#059669', borderRadius: 4 },
      { label: 'You pay', data: netData, backgroundColor: '#94A3B8', borderRadius: 4 }
    ] },
    options: {
      indexAxis: 'y', responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11, family: 'Inter' } } },
        tooltip: { callbacks: { label: c => `${c.dataset.label}: $${Number(c.raw).toLocaleString('en-CA')}` } }
      },
      scales: {
        x: { stacked: true, ticks: { maxTicksLimit: 5, callback: v => '$' + Number(v).toLocaleString('en-CA'), font: { size: 10 } }, grid: { color: '#F1F5F9' } },
        y: { stacked: true, ticks: { font: { size: 11 } }, grid: { display: false } }
      }
    }
  });
}

function renderEligibility() { keepFocus(el('elig-list'), drawEligibility); }

function drawEligibility() {
  const list = el('elig-list');
  list.innerHTML = '';
  let n = 0;
  ELIGIBILITY_ITEMS.forEach(item => {
    const on = !!state.eligibility[item.id];
    if (on) n++;
    const lbl = document.createElement('label');
    lbl.className = 'flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ' + (on ? 'border-emerald-500/60 bg-emerald-50/40' : 'border-slate-200 hover:border-slate-300');
    lbl.innerHTML = `
      <input type="checkbox" data-elig="${item.id}" ${on ? 'checked' : ''} class="mt-0.5 w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500" />
      <div>
        <div class="text-sm font-bold text-navy-900">${item.title}</div>
        <div class="text-xs text-slate-500 mt-0.5">${item.sub}</div>
      </div>`;
    list.appendChild(lbl);
  });
  const badge = el('elig-badge');
  badge.textContent = `${n} of ${ELIGIBILITY_ITEMS.length} confirmed`;
  badge.className = 'inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-bold shrink-0 ' + (
    n === ELIGIBILITY_ITEMS.length ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700');
}

function validatePostal(raw) {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, '');
  const validCanada = /^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(cleaned);
  return { cleaned, validCanada, isToronto: validCanada && cleaned.startsWith('M') };
}

function copyTextSafe(text, onDone) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(onDone).catch(() => fallbackCopy(text, onDone));
  } else fallbackCopy(text, onDone);
}
function fallbackCopy(text, onDone) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) {}
  document.body.removeChild(ta);
  if (ok) onDone();
}

document.querySelectorAll('.prop-btn').forEach(btn => btn.addEventListener('click', () => {
  state.propertyType = btn.dataset.prop;
  renderPropertyButtons(); renderItems(); updateSummaryAndChart();
}));

el('btn-max-bundle').addEventListener('click', () => {
  state.propertyType = 'single';
  ITEMS_CONFIG.forEach(cfg => {
    const st = state.items[cfg.id];
    st.enabled = true;
    st.qty = cfg.maxQty;
    // Use a price high enough to reach each item's limit, so the total really is $6,650
    st.unitCost = Math.max(cfg.defaultCost, Math.ceil(cfg.capPerUnit / 0.8 / cfg.step) * cfg.step);
  });
  renderPropertyButtons(); renderItems(); updateSummaryAndChart();
});

el('items-container').addEventListener('change', e => {
  const id = e.target.dataset.toggle;
  if (!id) return;
  state.items[id].enabled = e.target.checked;
  renderItems(); updateSummaryAndChart();
});
el('items-container').addEventListener('click', e => {
  const id = e.target.dataset.qtyId;
  if (!id) return;
  state.items[id].qty = Number(e.target.dataset.qty);
  renderItems(); updateSummaryAndChart();
});
el('items-container').addEventListener('input', e => {
  const id = e.target.dataset.range || e.target.dataset.num;
  if (!id) return;
  const cfg = ITEMS_CONFIG.find(c => c.id === id);
  let val = Number(e.target.value);
  if (isNaN(val) || val < 0) val = 0;
  const st = state.items[id];
  st.unitCost = val;
  // Keep the slider and the number in step without redrawing the card
  const rangeEl = document.querySelector(`input[data-range="${id}"]`);
  const numEl = document.querySelector(`input[data-num="${id}"]`);
  if (rangeEl && e.target !== rangeEl) rangeEl.value = Math.min(cfg.maxCost, Math.max(cfg.minCost, val));
  if (numEl && e.target !== numEl) numEl.value = val;
  const total = st.unitCost * st.qty;
  const subsidy = state.propertyType !== 'ineligible' ? Math.min(total * 0.8, cfg.capPerUnit * st.qty) : 0;
  if (state.propertyType !== 'ineligible') document.querySelector(`[data-badge="${id}"]`).textContent = '−' + fmtCAD(subsidy);
  document.querySelector(`[data-net="${id}"]`).textContent = fmtCAD(Math.max(0, total - subsidy));
  updateSummaryAndChart();
});
el('elig-list').addEventListener('change', e => {
  const id = e.target.dataset.elig;
  if (id) { state.eligibility[id] = e.target.checked; renderEligibility(); }
});

el('btn-copy-summary').addEventListener('click', () => {
  const res = computeTotals();
  copyTextSafe([
    'Toronto 2026 Basement Flooding Subsidy Estimate',
    `Total project cost: ${fmtCAD(res.totalCost)}`,
    `Estimated City subsidy: ${fmtCAD(res.totalSubsidy)}`,
    `Your cost after subsidy: ${fmtCAD(res.totalNet)}`,
    'Items: ' + (res.breakdown.map(b => `${b.label} (${fmtCAD(b.cost)}, City pays ${fmtCAD(b.subsidy)})`).join('; ') || 'None'),
    'From https://torontohomerebates.ca (independent, not the City)'
  ].join('\n'), () => {
    el('copy-toast').classList.remove('hidden');
    setTimeout(() => el('copy-toast').classList.add('hidden'), 2500);
  });
});

el('f-need').addEventListener('change', e => el('need-note').classList.toggle('hidden', e.target.value !== 'waterproofing'));

el('f-postal').addEventListener('input', e => {
  const fb = el('postal-feedback');
  const v = e.target.value.trim();
  if (v.length < 3) { fb.classList.add('hidden'); return; }
  const { validCanada, isToronto } = validatePostal(v);
  if (isToronto) {
    fb.textContent = 'This is a Toronto postal code.';
    fb.className = 'mt-1 text-xs text-emerald-700 font-medium';
  } else if (validCanada) {
    fb.textContent = 'This is outside Toronto, so the City of Toronto subsidy does not apply.';
    fb.className = 'mt-1 text-xs text-amber-700 font-medium';
  } else {
    fb.textContent = 'Enter a full postal code, like M4K 1N2.';
    fb.className = 'mt-1 text-xs text-slate-500';
  }
});

function showFormError(text, field) {
  el('form-error').textContent = text;
  el('form-error').classList.remove('hidden');
  if (field) el(field).focus();
}
function showSaved(email, ref) {
  el('done-email').textContent = email;
  el('done-ref').textContent = ref;
  el('quote-form').classList.add('hidden');
  el('form-done').classList.remove('hidden');
  el('form-done').focus();
}

// Resolves only when the receiver says it saved this exact request
async function sendRequest(payload) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 20000);
  try {
    const resp = await fetch(WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      signal: stop.signal
    });
    const answer = await resp.json();
    if (!resp.ok || answer.saved !== true || answer.lead_id !== payload.lead_id) throw new Error('not saved');
  } finally { clearTimeout(timer); }
}

el('quote-form').addEventListener('submit', async e => {
  e.preventDefault();
  el('form-error').classList.add('hidden');
  const name = el('f-name').value.trim();
  const email = el('f-email').value.trim();
  const phone = el('f-phone').value.trim();
  const { cleaned: postal, validCanada, isToronto } = validatePostal(el('f-postal').value);

  if (!name) return showFormError('Please enter your name.', 'f-name');
  if (!validCanada) return showFormError('Please enter a full postal code, like M4K 1N2.', 'f-postal');
  if (!isToronto) return showFormError('That postal code is outside Toronto. This page covers only the City of Toronto program, so your request was not sent.', 'f-postal');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return showFormError('Please check your email address.', 'f-email');
  if (phone && phone.replace(/\D/g, '').length < 10) return showFormError('Please check your phone number, or leave it empty.', 'f-phone');
  if (!el('f-consent').checked) return showFormError('Please tick the box so I can contact you about this request.', 'f-consent');

  const totals = computeTotals();
  const eligConfirmed = Object.values(state.eligibility).filter(Boolean).length;
  // Kept for a second try, so the same request is never saved twice
  state.requestId = state.requestId || 'TO-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();

  const payload = {
    lead_id: state.requestId,
    submitted_at: new Date().toISOString(),
    source: 'toronto_flood_subsidy_calculator_2026',
    website: el('f-website').value,
    came_from: cameFrom,
    contact: { name, phone, email, postal_code: postal, is_toronto_m_prefix: isToronto, consent: true },
    property: { type: state.propertyType, basement_status: 'not_asked', eligibility_score: `${eligConfirmed}/${ELIGIBILITY_ITEMS.length}` },
    project: {
      need: el('f-need').value,
      timeline: el('f-timeline').value,
      notes: el('f-notes').value.trim(),
      estimated_total_cad: totals.totalCost,
      estimated_subsidy_cad: Math.round(totals.totalSubsidy),
      estimated_net_cad: Math.round(totals.totalNet),
      items: totals.breakdown
    }
  };

  const btn = el('submit-btn');
  btn.disabled = true;
  btn.textContent = 'Sending...';
  try {
    await sendRequest(payload);
    showSaved(email, payload.lead_id);
    if (typeof gtag === 'function') gtag('event', 'request_saved', { need: payload.project.need, came_from: cameFrom.referrer });
    el('quote-form').reset();
    state.requestId = null;
  } catch (err) {
    showFormError('Something went wrong, and I can\'t confirm that your request was saved. What you typed is still here, so please try again in a few minutes.');
  }
  btn.disabled = false;
  btn.textContent = 'Send my request';
});

renderPropertyButtons();
renderItems();
updateSummaryAndChart();
renderEligibility();
// The chart library loads after the page, so draw the chart once it is ready
window.addEventListener('load', () => {
  if (typeof Chart === 'undefined') el('chart-box').parentElement.classList.add('hidden');
  updateSummaryAndChart();
});
