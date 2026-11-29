/**
 * NS-BENCH: Neural Stimulator Benchmark Platform
 * Neo-Brutalist Client-Side Application Logic (adder-website & score-circuits design)
 */

let circuitsData = [];
let filteredData = [];
let compareList = [];
let currentFilter = 'all';
let currentSort = { field: 'year', dir: 'desc' };
let diffHighlightEnabled = false;

document.addEventListener('DOMContentLoaded', async () => {
  fetchGitHubStars();
  await loadCircuitsData();
  setupEventListeners();
  checkUrlParams();
  renderLeaderboard();
});

async function fetchGitHubStars() {
  try {
    const res = await fetch('https://api.github.com/repos/neural-stimulator/benchmark');
    if (!res.ok) return;
    const info = await res.json();
    const el = document.getElementById('github-star-count');
    if (el && typeof info.stargazers_count === 'number') {
      el.textContent = String(info.stargazers_count);
    }
  } catch (_) { }
}

async function loadCircuitsData() {
  try {
    const res = await fetch('data/neural_stimulators.json');
    circuitsData = await res.json();
    filteredData = [...circuitsData];
    updateStatsAndCounts();
  } catch (err) {
    console.error('Failed to load neural_stimulators.json:', err);
  }
}

function updateStatsAndCounts() {
  const total = circuitsData.length;
  const statTotal = document.getElementById('stat-total-circuits');
  if (statTotal) statTotal.textContent = total;

  // Archetype counts
  const counts = {
    all: total,
    ccs: 0,
    dvs: 0,
    hv_bcd: 0,
    vcs: 0,
    qcs: 0,
    modular: 0,
    closed_loop: 0
  };

  let highComp = 0;
  let inVivo = 0;

  circuitsData.forEach(c => {
    const arch = c.archetype ? c.archetype.id : 'ccs';
    if (counts[arch] !== undefined) counts[arch]++;

    const compNum = parseFloat((c.voltage_compliance || '').replace(/[^0-9\.]/g, ''));
    if (!isNaN(compNum) && compNum >= 10.0) highComp++;

    if ((c.validation_model || '').toLowerCase().includes('in-vivo')) inVivo++;
  });

  // Update hero stats
  const statHighComp = document.getElementById('stat-high-comp');
  if (statHighComp) statHighComp.textContent = `${highComp}+`;

  const statClosedLoop = document.getElementById('stat-closed-loop');
  if (statClosedLoop) statClosedLoop.textContent = counts.closed_loop;

  const statInVivo = document.getElementById('stat-in-vivo');
  if (statInVivo) statInVivo.textContent = `${inVivo}+`;

  // Update filter pill counts
  Object.keys(counts).forEach(key => {
    const el = document.getElementById(`count-${key}`);
    if (el) el.textContent = counts[key];
  });
}

function setupEventListeners() {
  // Search bar
  const searchInput = document.getElementById('search-input');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      const q = e.target.value.toLowerCase().trim();
      applyFilters(q);
    });
  }

  // Archetype pills
  const pills = document.querySelectorAll('.pill-btn');
  pills.forEach(pill => {
    pill.addEventListener('click', () => {
      pills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      currentFilter = pill.getAttribute('data-archetype');
      const q = searchInput ? searchInput.value.toLowerCase().trim() : '';
      applyFilters(q);
    });
  });

  // Table header sorting
  document.querySelectorAll('.neo-table th.sortable').forEach(th => {
    th.addEventListener('click', () => {
      const field = th.getAttribute('data-sort');
      if (currentSort.field === field) {
        currentSort.dir = currentSort.dir === 'asc' ? 'desc' : 'asc';
      } else {
        currentSort.field = field;
        currentSort.dir = 'desc';
      }
      sortData();
      updateSortHeaderClasses();
      renderLeaderboard();
    });
  });

  // Keyboard shortcut: 'C' to open compare modal
  document.addEventListener('keydown', (e) => {
    if (e.key === 'c' || e.key === 'C') {
      if (!['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
        if (compareList.length > 0) {
          openCompareModal();
        }
      }
    } else if (e.key === 'Escape') {
      closeAllModals();
    }
  });

  // Compare buttons
  const openCompareBtn = document.getElementById('open-compare-btn');
  if (openCompareBtn) openCompareBtn.addEventListener('click', openCompareModal);

  const drawerOpenBtn = document.getElementById('drawer-open-btn');
  if (drawerOpenBtn) drawerOpenBtn.addEventListener('click', openCompareModal);

  const drawerClearBtn = document.getElementById('drawer-clear-btn');
  if (drawerClearBtn) drawerClearBtn.addEventListener('click', clearCompareList);

  const compareCloseBtn = document.getElementById('compare-close-btn');
  if (compareCloseBtn) compareCloseBtn.addEventListener('click', () => {
    document.getElementById('compare-modal').classList.remove('active');
  });

  const detailCloseBtn = document.getElementById('detail-close-btn');
  if (detailCloseBtn) detailCloseBtn.addEventListener('click', () => {
    document.getElementById('detail-modal').classList.remove('active');
  });

  // Highlight differences toggle
  const diffToggleBtn = document.getElementById('diff-toggle-btn');
  if (diffToggleBtn) {
    diffToggleBtn.addEventListener('click', () => {
      diffHighlightEnabled = !diffHighlightEnabled;
      diffToggleBtn.style.background = diffHighlightEnabled ? 'var(--yellow)' : 'var(--lime)';
      diffToggleBtn.textContent = diffHighlightEnabled ? 'Differences Highlighted' : 'Highlight Differences';
      renderCompareMatrix();
    });
  }

  // Close modals on overlay click
  ['compare-modal', 'detail-modal'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('click', (e) => {
        if (e.target === el) el.classList.remove('active');
      });
    }
  });

  // Nav link for comparator
  const tabCompare = document.getElementById('tab-open-compare');
  if (tabCompare) {
    tabCompare.addEventListener('click', (e) => {
      e.preventDefault();
      openCompareModal();
    });
  }
}

function checkUrlParams() {
  try {
    const params = new URLSearchParams(window.location.search);
    const arch = params.get('archetype');
    if (arch) {
      currentFilter = arch;
      document.querySelectorAll('.pill-btn').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-archetype') === arch);
      });
      applyFilters(document.getElementById('search-input')?.value.toLowerCase().trim() || '');
    }

    const comp = params.get('compare');
    if (comp) {
      const slugs = comp.split(',');
      slugs.forEach(s => {
        const item = circuitsData.find(c => c.slug === s);
        if (item && !compareList.some(x => x.slug === item.slug) && compareList.length < 4) {
          compareList.push(item);
        }
      });
      updateCompareDrawer();
      if (compareList.length > 0) {
        openCompareModal();
      }
    }
  } catch (e) {}
}

function applyFilters(query) {
  filteredData = circuitsData.filter(c => {
    const matchesArchetype = currentFilter === 'all' || (c.archetype && (c.archetype.id === currentFilter || (currentFilter === 'modular' && c.archetype.id === 'high_density')));
    const titleMatch = (c.title || '').toLowerCase().includes(query);
    const authMatch = (c.authors || '').toLowerCase().includes(query);
    const techMatch = (c.technology || '').toLowerCase().includes(query);
    const pubMatch = (c.publication || '').toLowerCase().includes(query);
    const archMatch = (c.archetype ? c.archetype.name : '').toLowerCase().includes(query);
    const valMatch = (c.validation_model || '').toLowerCase().includes(query);
    const areaMatch = (c.area_per_channel || '').toLowerCase().includes(query);
    const supplyMatch = getSupplyVoltageDisplay(c).toLowerCase().includes(query);
    const fabMatch = (getFabricationBadge(c)).toLowerCase().includes(query);
    const matchesSearch = !query || titleMatch || authMatch || techMatch || pubMatch || archMatch || valMatch || areaMatch || supplyMatch || fabMatch;
    return matchesArchetype && matchesSearch;
  });

  sortData();
  renderLeaderboard();

  const countBadge = document.getElementById('table-count-badge');
  if (countBadge) {
    countBadge.textContent = `Showing ${filteredData.length} Circuits`;
  }
}

function sortData() {
  const { field, dir } = currentSort;
  const factor = dir === 'asc' ? 1 : -1;

  filteredData.sort((a, b) => {
    let va = a[field] || '';
    let vb = b[field] || '';

    if (field === 'archetype') {
      va = a.archetype ? a.archetype.name : '';
      vb = b.archetype ? b.archetype.name : '';
    } else if (field === 'voltage') {
      va = parseFloat((a.voltage_compliance || '0').replace(/[^0-9\.]/g, '')) || 0;
      vb = parseFloat((b.voltage_compliance || '0').replace(/[^0-9\.]/g, '')) || 0;
      return (va - vb) * factor;
    } else if (field === 'year') {
      va = parseInt(a.year, 10) || 0;
      vb = parseInt(b.year, 10) || 0;
      return (va - vb) * factor;
    } else if (field === 'channels') {
      va = parseInt((a.num_channels || a.channels || '0').replace(/[^0-9]/g, ''), 10) || 0;
      vb = parseInt((b.num_channels || b.channels || '0').replace(/[^0-9]/g, ''), 10) || 0;
      return (va - vb) * factor;
    } else if (field === 'chip_area') {
      va = parseAreaMm2(a);
      vb = parseAreaMm2(b);
      return (va - vb) * factor;
    } else if (field === 'supply_count') {
      va = getSupplyVoltageSummary(a).count;
      vb = getSupplyVoltageSummary(b).count;
      return (va - vb) * factor;
    } else if (field === 'supply_rails') {
      va = getSupplyVoltageSummary(a).count;
      vb = getSupplyVoltageSummary(b).count;
      return (va - vb) * factor;
    } else if (field === 'residual') {
      va = parseResidualForSort(getResidualChargeAfterBalancing(a));
      vb = parseResidualForSort(getResidualChargeAfterBalancing(b));
      return (va - vb) * factor;
    }

    return va.toString().localeCompare(vb.toString()) * factor;
  });
}

function updateSortHeaderClasses() {
  document.querySelectorAll('.neo-table th.sortable').forEach(th => {
    th.classList.remove('sorted-asc', 'sorted-desc');
    if (th.getAttribute('data-sort') === currentSort.field) {
      th.classList.add(currentSort.dir === 'asc' ? 'sorted-asc' : 'sorted-desc');
    }
  });
}

function getArchetypeBadgeClass(archId) {
  switch (archId) {
    case 'ccs': return 'tag-yellow';
    case 'dvs': return 'tag-lime';
    case 'hv_bcd': return 'tag-coral';
    case 'vcs': return 'tag-cyan';
    case 'qcs': return 'tag-purple';
    case 'modular':
    case 'high_density': return 'tag-teal';
    case 'closed_loop': return 'tag-blue';
    default: return 'tag-yellow';
  }
}

function renderLeaderboard() {
  const tbody = document.getElementById('table-body');
  if (!tbody) return;

  tbody.innerHTML = '';

  if (filteredData.length === 0) {
    tbody.innerHTML = `<tr><td colspan="13" style="text-align:center; padding: 32px; color: var(--ink-muted); font-weight:700;">No circuits matching your search criteria.</td></tr>`;
    return;
  }

  filteredData.forEach(c => {
    const tr = document.createElement('tr');
    const isCompared = compareList.some(item => item.slug === c.slug);
    if (isCompared) tr.classList.add('row-selected');

    const archId = c.archetype ? c.archetype.id : 'ccs';
    const archName = c.archetype ? c.archetype.name : 'CCS';
    const tagClass = getArchetypeBadgeClass(archId);

    tr.innerHTML = `
      <td style="text-align: center;" onclick="event.stopPropagation();">
        <input type="checkbox" class="compare-checkbox" ${isCompared ? 'checked' : ''} data-slug="${c.slug}" title="Add to comparison">
      </td>
      <td class="mono col-meta" style="font-weight: 700;">${c.year || '—'}</td>
      <td class="col-meta">
        <div class="circuit-title">${escapeHtml(c.title || c.slug)}</div>
        <div class="circuit-authors">${escapeHtml((c.authors || '').slice(0, 55))} &bull; <em>${escapeHtml(c.publication || '')}</em></div>
      </td>
      <td class="col-meta">
        <span class="tag-neo ${tagClass}">${archName}</span>
      </td>
      <td class="mono col-tech">${escapeHtml(c.technology || 'CMOS')}</td>
      <td class="mono col-tech">${escapeHtml(c.area_per_channel || '—')}</td>
      <td class="mono col-electrical">${getSupplyVoltageSummary(c).count || '—'}</td>
      <td class="mono col-electrical">${escapeHtml(getSupplyVoltageDisplay(c))}</td>
      <td class="mono col-electrical" style="font-weight: 700; color: ${parseFloat(c.voltage_compliance) > 10 ? 'var(--coral)' : 'inherit'};">
        ${escapeHtml(c.voltage_compliance || '—')}
      </td>
      <td class="mono col-electrical">${escapeHtml(c.max_current || c.current_range || '—')}</td>
      <td class="mono col-electrical">${renderResidualLeaderboardCell(c)}</td>
      <td class="mono col-integration">${escapeHtml(c.num_channels || c.channels || '1')}</td>
      <td class="col-validation">
        ${getFabricationBadge(c)}
      </td>
    `;

    // Click row to view details
    tr.addEventListener('click', () => openCircuitDetail(c));

    // Checkbox toggle
    const chk = tr.querySelector('.compare-checkbox');
    chk.addEventListener('change', (e) => {
      e.stopPropagation();
      toggleCompareItem(c, chk.checked);
    });

    tbody.appendChild(tr);
  });
}

function getFabricationBadge(c) {
  const val = String(c.validation_model || '').toLowerCase();
  const text = (String(c.tldr || '') + ' ' + JSON.stringify(c.figures || [])).toLowerCase();

  if (val.includes('in-vivo') || val.includes('in vivo') || val.includes('animal') || val.includes('clinical') || text.includes('in vivo') || text.includes('in-vivo')) {
    return `<span class="tag-neo tag-lime" style="font-size: 0.72rem;" title="Fabricated silicon characterized in animal or human in-vivo biological models">✓ Fabricated: In-Vivo</span>`;
  }
  if (val.includes('in-vitro') || val.includes('in vitro') || val.includes('saline') || val.includes('mea') || text.includes('saline') || text.includes('in vitro')) {
    return `<span class="tag-neo tag-cyan" style="font-size: 0.72rem;" title="Fabricated silicon characterized in saline load, PBS bath, or MEA">✓ Fabricated: Saline</span>`;
  }
  if (text.includes('simulation only') || text.includes('simulated only') || (text.includes('simulation') && !text.includes('measured') && !text.includes('fabricated') && !text.includes('micrograph'))) {
    return `<span class="tag-neo tag-coral" style="font-size: 0.72rem;" title="Circuit design study or simulation results without silicon fabrication">⚠ Simulation Only</span>`;
  }
  return `<span class="tag-neo tag-yellow" style="font-size: 0.72rem;" title="Fabricated silicon tested with electronic dummy load / oscilloscope">✓ Fabricated: Bench</span>`;
}

function getResidualChargeAfterBalancing(c) {
  // Prefer residual charge error (nC/pC); fall back to residual DC current error (nA).
  return c.residual_charge_after_charge_balancing || c.residual_dc_current_error_after_charge_balancing || '—';
}

function parseResidualForSort(v) {
  const s = String(v || '').trim();
  if (!s || s === '—' || s === 'Not reported' || s === 'N/A') return Number.POSITIVE_INFINITY;
  const m = s.match(/([0-9]+(?:\.[0-9]+)?)/);
  return m ? parseFloat(m[1]) : Number.POSITIVE_INFINITY;
}

function renderResidualLeaderboardCell(c) {
  const value = getResidualChargeAfterBalancing(c);
  const confidence = getMetricConfidence(value, 'residual');
  const dotColor = confidence.level === 'verified'
    ? 'var(--lime)'
    : (confidence.level === 'inferred' ? 'var(--cyan)' : 'var(--coral)');
  const text = value && value !== 'N/A' ? value : 'Not reported';
  return `
    <span style="display:inline-flex; align-items:center; gap:6px;">
      <span style="display:inline-block; width:8px; height:8px; border-radius:50%; border:1px solid var(--ink); background:${dotColor};"></span>
      <span>${escapeHtml(text)}</span>
    </span>
  `;
}

function parseAreaMm2(c) {
  const s = String(c.area_per_channel || '').trim();
  if (!s || s === 'Not reported' || s === 'N/A') return Number.POSITIVE_INFINITY;
  const m = s.match(/([0-9]+(?:\.[0-9]+)?)/);
  if (!m) return Number.POSITIVE_INFINITY;
  const val = parseFloat(m[1]);
  const sl = s.toLowerCase();
  if (sl.includes('um2') || sl.includes('µm2') || sl.includes('um²') || sl.includes('µm²')) {
    return val / 1e6;
  }
  return val;
}

function getSupplyVoltageSummary(c) {
  const raw = String(c.supply_voltage || '').trim();
  if (!raw || raw.toLowerCase() === 'not reported' || raw === '—') {
    return { count: 0, raw: 'Not reported' };
  }
  const tokens = raw.match(/[±\+\-]?\s*\d+(?:\.\d+)?\s*V/gi) || [];
  let count = tokens.length;
  if (count === 0) {
    count = (raw.includes('/') || raw.includes(' and ') || raw.includes(',')) ? 2 : 1;
  }
  return { count, raw };
}

function getSupplyVoltageDisplay(c) {
  const info = getSupplyVoltageSummary(c);
  if (info.count === 0) return 'Not reported';
  const railWord = info.count === 1 ? 'rail' : 'rails';
  return `${info.count} ${railWord} (${info.raw})`;
}

function getMetricConfidence(rawValue, kind) {
  const v = String(rawValue || '').trim();
  if (!v || v === 'Not reported' || v === 'N/A' || v === '—') {
    return { level: 'strict', label: 'strict-withheld' };
  }

  const low = v.toLowerCase();
  const hasNum = /[0-9]/.test(v);

  if (kind === 'supply' || kind === 'compliance') {
    if (/(?:^|[\s(])[±+\-]?\d+(?:\.\d+)?\s*V\b/i.test(v)) {
      return { level: 'verified', label: 'verified' };
    }
    if (hasNum || low.includes('bounded by supply')) {
      return { level: 'inferred', label: 'inferred' };
    }
    return { level: 'strict', label: 'strict-withheld' };
  }

  if (kind === 'current') {
    if (/(?:^|[\s(])\d+(?:\.\d+)?\s*(?:mA|µA|uA|nA|pA|A)\b/.test(v)) {
      return { level: 'verified', label: 'verified' };
    }
    if (hasNum) {
      return { level: 'inferred', label: 'inferred' };
    }
    return { level: 'strict', label: 'strict-withheld' };
  }

  if (kind === 'area') {
    if (/(?:^|[\s(])\d+(?:\.\d+)?\s*(?:mm2|mm²|µm2|µm²|um2|um²)\b/i.test(v) || /mm\s*[×x]\s*\d/i.test(v)) {
      return { level: 'verified', label: 'verified' };
    }
    if (hasNum) {
      return { level: 'inferred', label: 'inferred' };
    }
    return { level: 'strict', label: 'strict-withheld' };
  }

  if (kind === 'residual') {
    if (/(?:^|[\s(])\d+(?:\.\d+)?\s*(?:nA|pA|µA|uA|A|pC|nC|µC|uC)\b/i.test(v)) {
      return { level: 'verified', label: 'verified' };
    }
    if (hasNum) {
      return { level: 'inferred', label: 'inferred' };
    }
    return { level: 'strict', label: 'strict-withheld' };
  }

  return { level: 'inferred', label: 'inferred' };
}

function renderConfidenceBadge(level) {
  if (level === 'verified') {
    return `<span class="tag-neo tag-lime" style="font-size:0.68rem; padding:1px 6px; margin-left:6px;">verified</span>`;
  }
  if (level === 'inferred') {
    return `<span class="tag-neo tag-cyan" style="font-size:0.68rem; padding:1px 6px; margin-left:6px;">inferred</span>`;
  }
  return `<span class="tag-neo tag-coral" style="font-size:0.68rem; padding:1px 6px; margin-left:6px;">strict-withheld</span>`;
}

function renderMetricWithConfidence(value, kind) {
  const confidence = getMetricConfidence(value, kind);
  const show = value && value !== 'N/A' ? value : 'Not reported';
  return `${escapeHtml(show)} ${renderConfidenceBadge(confidence.level)}`;
}

function toggleCompareItem(circuit, isChecked) {
  if (isChecked) {
    if (compareList.length >= 4) {
      alert('You can compare at most 4 circuits simultaneously.');
      renderLeaderboard();
      return;
    }
    if (!compareList.some(item => item.slug === circuit.slug)) {
      compareList.push(circuit);
    }
  } else {
    compareList = compareList.filter(item => item.slug !== circuit.slug);
  }
  updateCompareDrawer();
  renderLeaderboard();
}

function updateCompareDrawer() {
  const drawer = document.getElementById('compare-drawer');
  const countBadge = document.getElementById('compare-count-badge');
  const drawerCount = document.getElementById('drawer-count');
  const chipsContainer = document.getElementById('compare-drawer-chips');

  const count = compareList.length;
  if (countBadge) countBadge.textContent = count;
  if (drawerCount) drawerCount.textContent = count;

  if (count > 0) {
    drawer.classList.add('visible');
  } else {
    drawer.classList.remove('visible');
  }

  if (chipsContainer) {
    chipsContainer.innerHTML = compareList.map(c => `
      <div class="drawer-chip">
        <span>${escapeHtml((c.title || c.slug).slice(0, 18))}...</span>
        <span class="drawer-chip-remove" onclick="removeCompareSlug('${c.slug}')">&times;</span>
      </div>
    `).join('');
  }
}

window.removeCompareSlug = function(slug) {
  compareList = compareList.filter(c => c.slug !== slug);
  updateCompareDrawer();
  renderLeaderboard();
  renderCompareMatrix();
};

function clearCompareList() {
  compareList = [];
  updateCompareDrawer();
  renderLeaderboard();
  document.getElementById('compare-modal').classList.remove('active');
}

function openCompareModal() {
  if (compareList.length === 0) {
    // Select top 3 as initial default if empty (like adder-website)
    compareList = filteredData.slice(0, 3);
    updateCompareDrawer();
    renderLeaderboard();
  }
  renderCompareMatrix();
  document.getElementById('compare-modal').classList.add('active');
}

function renderCompareMatrix() {
  const thead = document.getElementById('compare-matrix-head');
  const tbody = document.getElementById('compare-matrix-body');
  if (!thead || !tbody) return;

  if (compareList.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 30px;">Select at least one circuit to compare.</td></tr>`;
    return;
  }

  // Header row
  thead.innerHTML = `
    <tr>
      <th class="param-col">Specification / Metric</th>
      ${compareList.map(c => `
        <th style="min-width: 220px;">
          <div style="display:flex; justify-content:space-between; align-items:flex-start;">
            <div style="font-size:0.9rem; font-weight:800; line-height:1.2;">${escapeHtml(c.title)}</div>
            <button onclick="removeCompareSlug('${c.slug}')" style="background:none; border:none; color:var(--coral); font-weight:900; font-size:1.1rem; cursor:pointer;" title="Remove">&times;</button>
          </div>
          <div style="font-size:0.75rem; color:var(--ink-muted); margin-top:4px;">${escapeHtml((c.authors || '').slice(0, 35))} &bull; ${c.year}</div>
        </th>
      `).join('')}
    </tr>
  `;

  // Specs rows
  const rows = [
    { label: 'Circuit Archetype', key: 'archetype', fn: c => c.archetype ? c.archetype.name : 'CCS' },
    { label: 'Technology / Process Node', key: 'technology', fn: c => c.technology || 'CMOS' },
    { label: 'Supply Voltage', key: 'supply_voltage', fn: c => renderMetricWithConfidence(getSupplyVoltageDisplay(c), 'supply') },
    { label: 'Voltage Compliance Range', key: 'voltage_compliance', fn: c => renderMetricWithConfidence(c.voltage_compliance || 'Not reported', 'compliance') },
    { label: 'Maximum Current / Step', key: 'current_range', fn: c => renderMetricWithConfidence(c.max_current || c.current_range || 'Not reported', 'current') },
    { label: 'Channels / Integration', key: 'channels', fn: c => c.num_channels || c.channels || '1' },
    { label: 'Power Consumption', key: 'standby_power', fn: c => c.standby_power || '—' },
    { label: 'Die / Channel Area', key: 'area_per_channel', fn: c => renderMetricWithConfidence(c.area_per_channel || 'Not reported', 'area') },
    { label: 'Power Efficiency', key: 'efficiency', fn: c => c.efficiency || '—' },
    { label: 'Charge Balancing Strategy', key: 'charge_balancing', fn: c => c.charge_balancing || 'Passive' },
    { label: 'Residual Charge After Balancing', key: 'residual_charge_after_charge_balancing', fn: c => renderMetricWithConfidence(getResidualChargeAfterBalancing(c), 'residual') },
    { label: 'Artifact Recovery & Blanking', key: 'artifact_recovery', fn: c => c.artifact_tolerance || '—' },
    { label: 'Fabrication & Validation', key: 'validation_model', fn: c => `${getFabricationBadge(c)} <span style="font-size:0.8rem; margin-left:6px;">(${escapeHtml(c.validation_model || 'Bench')})</span>` },
    { label: 'Publication Venue', key: 'publication', fn: c => c.publication || '—' },
    { 
      label: 'Key Innovation & Highlights', 
      key: 'tldr', 
      fn: c => {
        const sd = c.structured_digest || {};
        if (sd.method || sd.result) {
          return `
            <div style="font-size:0.82rem; line-height:1.5;">
              ${sd.method ? `<div style="margin-bottom:6px;"><span class="tag-neo tag-cyan" style="font-size:0.68rem; padding:1px 5px;">Method</span> ${renderMarkdown(sd.method)}</div>` : ''}
              ${sd.result ? `<div><span class="tag-neo tag-lime" style="font-size:0.68rem; padding:1px 5px;">Results</span> ${renderMarkdown(sd.result)}</div>` : ''}
            </div>
          `;
        }
        return `<div style="font-size:0.82rem; line-height:1.5;">${renderMarkdown(c.tldr)}</div>`;
      }
    }
  ];

  tbody.innerHTML = rows.map(r => {
    const vals = compareList.map(c => r.fn(c));
    const isDifferent = new Set(vals).size > 1;
    const diffClass = (diffHighlightEnabled && isDifferent) ? 'diff-highlight' : '';

    return `
      <tr>
        <th class="param-col">${r.label}</th>
        ${vals.map(v => `<td class="${diffClass}">${v}</td>`).join('')}
      </tr>
    `;
  }).join('');
}

function openCircuitDetail(c) {
  const modal = document.getElementById('detail-modal');
  const title = document.getElementById('detail-title');
  const badge = document.getElementById('detail-archetype-badge');
  const body = document.getElementById('detail-body');

  title.textContent = c.title;
  const archId = c.archetype ? c.archetype.id : 'ccs';
  badge.className = `tag-neo ${getArchetypeBadgeClass(archId)}`;
  badge.textContent = c.archetype ? c.archetype.name : 'CCS';

  const sd = c.structured_digest || {};
  let digestHtml = '';

  if (sd.problem || sd.method || sd.result || sd.significance) {
    digestHtml = `
      <div class="structured-digest-grid">
        ${sd.problem ? `
          <div class="digest-block block-problem">
            <div class="digest-block-header">
              <span class="tag-neo tag-coral" style="font-size:0.75rem;">Problem</span>
              <span style="font-size:0.72rem; font-weight:700; color:var(--ink-muted);">Clinical &amp; Scaling Bottleneck</span>
            </div>
            <p class="digest-text">${renderMarkdown(sd.problem)}</p>
          </div>
        ` : ''}
        ${sd.method ? `
          <div class="digest-block block-method">
            <div class="digest-block-header">
              <span class="tag-neo tag-cyan" style="font-size:0.75rem;">Method</span>
              <span style="font-size:0.72rem; font-weight:700; color:var(--ink-muted);">Silicon &amp; Electrode Architecture</span>
            </div>
            <p class="digest-text">${renderMarkdown(sd.method)}</p>
          </div>
        ` : ''}
        ${sd.result ? `
          <div class="digest-block block-result">
            <div class="digest-block-header">
              <span class="tag-neo tag-lime" style="font-size:0.75rem;">Main Result</span>
              <span style="font-size:0.72rem; font-weight:700; color:var(--ink-muted);">Silicon Benchmarks &amp; Validation</span>
            </div>
            <p class="digest-text">${renderMarkdown(sd.result)}</p>
          </div>
        ` : ''}
        ${sd.significance ? `
          <div class="digest-block block-significance">
            <div class="digest-block-header">
              <span class="tag-neo tag-yellow" style="font-size:0.75rem;">Significance</span>
              <span style="font-size:0.72rem; font-weight:700; color:var(--ink-muted);">Prosthetic Translation &amp; Impact</span>
            </div>
            <p class="digest-text">${renderMarkdown(sd.significance)}</p>
          </div>
        ` : ''}
      </div>
    `;
  } else {
    digestHtml = `
      <div style="background:var(--white); padding:16px; border:var(--border-ink); border-radius:var(--radius-sm); box-shadow:var(--hard-shadow-sm); margin-top:14px;">
        <p class="digest-text">${renderMarkdown(c.tldr || 'No analytical summary available.')}</p>
      </div>
    `;
  }

  body.innerHTML = `
    <div style="font-size:0.85rem; color:var(--ink-muted); margin-bottom:12px;">
      <strong>Authors:</strong> ${escapeHtml(c.authors || '—')}<br>
      <strong>Publication:</strong> ${escapeHtml(c.publication || '—')} (${c.year}) &bull; 
      ${c.doi ? `<strong>DOI:</strong> <a href="https://doi.org/${c.doi}" target="_blank" rel="noopener noreferrer" style="color:var(--blue); font-weight:700;">${c.doi}</a>` : ''}
    </div>

    <div class="detail-grid-metrics">
      <div class="detail-metric-card">
        <div class="label">Process Node</div>
        <div class="value">${escapeHtml(c.technology || 'CMOS')}</div>
      </div>
      <div class="detail-metric-card">
        <div class="label">Voltage Compliance</div>
        <div class="value" style="color: var(--coral);">${escapeHtml(c.voltage_compliance || '—')}</div>
      </div>
      <div class="detail-metric-card">
        <div class="label">Max Current</div>
        <div class="value">${escapeHtml(c.max_current || c.current_range || '—')}</div>
      </div>
      <div class="detail-metric-card">
        <div class="label">Channels</div>
        <div class="value">${escapeHtml(c.num_channels || c.channels || '1')}</div>
      </div>
    </div>

    <div style="margin-top:20px;">
      <h4 style="font-size:0.95rem; font-weight:800; text-transform:uppercase; margin-bottom:4px;">Grounded Circuit Digest</h4>
      ${digestHtml}
    </div>

    <div style="margin-top:16px;">
      <h4 style="font-size:0.95rem; font-weight:800; text-transform:uppercase; margin-bottom:6px;">Hardware Specifications</h4>
      <div style="font-size:0.90rem; line-height:1.6; color:var(--ink-light); background:var(--white); padding:14px; border:var(--border-ink); border-radius:var(--radius-sm); box-shadow:var(--hard-shadow-sm); display:grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 8px 16px;">
        <div><strong>Supply Voltage:</strong> ${renderMetricWithConfidence(getSupplyVoltageDisplay(c), 'supply')}</div>
        <div><strong>Power Dissipation:</strong> ${escapeHtml(c.standby_power || 'Not reported')}</div>
        <div><strong>Die / Channel Area:</strong> ${renderMetricWithConfidence(c.area_per_channel || 'Not reported', 'area')}</div>
        <div><strong>Power Efficiency:</strong> ${escapeHtml(c.efficiency || 'Not reported')}</div>
        <div><strong>Charge Balancing:</strong> ${escapeHtml(c.charge_balancing || 'Passive shorting')}</div>
        <div><strong>Residual Charge After Balancing:</strong> ${renderMetricWithConfidence(getResidualChargeAfterBalancing(c), 'residual')}</div>
        <div><strong>Voltage Compliance:</strong> ${renderMetricWithConfidence(c.voltage_compliance || 'Not reported', 'compliance')}</div>
        <div><strong>Max Current:</strong> ${renderMetricWithConfidence(c.max_current || c.current_range || 'Not reported', 'current')}</div>
        <div><strong>Artifact Suppression:</strong> ${escapeHtml(c.artifact_tolerance || 'N/A (Stimulator Only)')}</div>
        <div><strong>Fabrication &amp; Validation:</strong> ${getFabricationBadge(c)} <span style="font-size:0.8rem; margin-left:4px;">(${escapeHtml(c.validation_model || 'Bench testing')})</span></div>
      </div>
    </div>

    <div style="margin-top:20px; display:flex; gap:10px;">
      <button class="btn-neo btn-yellow" onclick="toggleCompareItemFromDetail('${c.slug}')">
        &#9878; ${compareList.some(x => x.slug === c.slug) ? 'Remove from Compare' : 'Add to Compare'}
      </button>
      <a class="btn-neo btn-cyan" href="https://github.com/neural-stimulator/benchmark/tree/main" target="_blank" rel="noopener noreferrer">
        View Grounded Truth Repository
      </a>
    </div>
  `;

  modal.classList.add('active');
}

window.toggleCompareItemFromDetail = function(slug) {
  const item = circuitsData.find(x => x.slug === slug);
  if (!item) return;
  const isCurrentlyIn = compareList.some(x => x.slug === slug);
  toggleCompareItem(item, !isCurrentlyIn);
  openCircuitDetail(item);
};

function closeAllModals() {
  document.getElementById('compare-modal').classList.remove('active');
  document.getElementById('detail-modal').classList.remove('active');
}

function escapeHtml(str) {
  if (!str) return '';
  return str.toString()
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function renderMarkdown(str) {
  if (!str) return '';
  let s = escapeHtml(str);
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  s = s.replace(/^- (.*)$/gm, '&bull; $1');
  return s;
}
