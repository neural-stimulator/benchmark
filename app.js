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
  sortData();
  updateSortHeaderClasses();
  renderLeaderboard();
  renderFomTrendChart();
  const countBadge = document.getElementById('table-count-badge');
  if (countBadge) {
    countBadge.textContent = `Showing ${filteredData.length} Circuits`;
  }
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
    const res = await fetch('data/neural_stimulators.json?v=20261206c');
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

  const heroHi = document.getElementById('hero-total-highlight');
  if (heroHi) heroHi.textContent = `${total} Circuits Across 7 Archetypes`;

  const heroDesc = document.getElementById('hero-desc-count');
  if (heroDesc) heroDesc.textContent = `${total} silicon & bio-interface neural stimulator designs`;

  const footerCount = document.getElementById('footer-circuit-count');
  if (footerCount) footerCount.textContent = total;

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

    const compNum = parseComplianceV(c);
    if (compNum !== null && compNum >= 10.0) highComp++;

    if ((c.validation_model || '').toLowerCase().includes('in-vivo')) inVivo++;
  });

  // Update hero stats
  const statHighComp = document.getElementById('stat-high-comp');
  if (statHighComp) statHighComp.textContent = `${highComp}+`;

  const statClosedLoop = document.getElementById('stat-closed-loop');
  if (statClosedLoop) statClosedLoop.textContent = counts.closed_loop;

  const statInVivo = document.getElementById('stat-in-vivo');
  if (statInVivo) statInVivo.textContent = `${inVivo}+`;

  // Update filter pill counts (support both canonical IDs and legacy aliases)
  Object.keys(counts).forEach(key => {
    const el = document.getElementById(`count-${key}`);
    if (el) el.textContent = counts[key];
  });
  const hvAlias = document.getElementById('count-hv');
  if (hvAlias) hvAlias.textContent = counts.hv_bcd;
  const clAlias = document.getElementById('count-closedloop');
  if (clAlias) clAlias.textContent = counts.closed_loop;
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
    } else if (window.location.hash === '#comparator') {
      openCompareModal();
    }
  } catch (e) { }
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
  renderFomTrendChart();

  const countBadge = document.getElementById('table-count-badge');
  if (countBadge) {
    countBadge.textContent = `Showing ${filteredData.length} Circuits`;
  }
}

function parseComplianceV(c) {
  const s = String(c.voltage_compliance || '').trim();
  if (!s || s === 'Not reported' || s === 'N/A' || s === '—') return null;
  const matches = [...s.matchAll(/([0-9]+(?:\.[0-9]+)?)\s*V\b/gi)];
  if (matches.length > 0) {
    return Math.max(...matches.map(m => parseFloat(m[1])));
  }
  const numM = s.match(/([0-9]+(?:\.[0-9]+)?)/);
  return numM ? parseFloat(numM[1]) : null;
}

function parseMaxSupplyV(c) {
  const s = String(c.supply_voltage || '').trim();
  if (!s || s === 'Not reported' || s === 'N/A' || s === '—') return null;
  const matches = [...s.matchAll(/([0-9]+(?:\.[0-9]+)?)\s*V\b/gi)];
  if (matches.length > 0) {
    return Math.max(...matches.map(m => parseFloat(m[1])));
  }
  return null;
}

function parseCurrentUaForSort(c) {
  const s = String(c.max_current || c.current_range || '').trim();
  if (!s || s === 'Not reported' || s === 'N/A' || s === '—') return null;
  // Parse all current tokens with explicit units; fallback trailing unit if omitted in ranges like "0 to 735 µA"
  const trailingUnitM = s.match(/\b(mA|µA|uA|nA|pA|A)\b/gi);
  const defaultUnit = trailingUnitM ? trailingUnitM[trailingUnitM.length - 1].toLowerCase() : 'ua';
  const matches = [...s.matchAll(/([0-9]+(?:\.[0-9]+)?)\s*(mA|µA|uA|nA|pA|A)?\b/gi)];
  const vals = [];
  for (const m of matches) {
    const val = parseFloat(m[1]);
    if (isNaN(val)) continue;
    const u = (m[2] || defaultUnit).toLowerCase();
    let ua = val;
    if (u === 'a') ua = val * 1e6;
    else if (u === 'ma') ua = val * 1e3;
    else if (u === 'na') ua = val / 1e3;
    else if (u === 'pa') ua = val / 1e6;
    vals.push(ua);
  }
  return vals.length > 0 ? Math.max(...vals) : null;
}

function parseChannelsForSort(c) {
  const s = String(c.num_channels || c.channels || '1').trim();
  const m = s.match(/([0-9]+)/);
  return m ? parseInt(m[1], 10) : 1;
}

function parseValidationRank(c) {
  const val = String(c.validation_model || '').toLowerCase();
  const text = (String(c.tldr || '') + ' ' + JSON.stringify(c.figures || [])).toLowerCase();
  if (val.includes('in-vivo') || val.includes('in vivo') || val.includes('animal') || val.includes('clinical') || text.includes('in vivo') || text.includes('in-vivo')) return 4;
  if (val.includes('in-vitro') || val.includes('in vitro') || val.includes('saline') || val.includes('mea') || text.includes('saline') || text.includes('in vitro')) return 3;
  if (val.includes('simulation') || val.includes('review') || text.includes('simulation only') || text.includes('simulated only') || (text.includes('simulation') && !text.includes('measured') && !text.includes('fabricated') && !text.includes('micrograph'))) return 1;
  return 2;
}

function sortNumericMissingLast(va, vb, factor) {
  const aMissing = va === null || va === undefined || !Number.isFinite(va);
  const bMissing = vb === null || vb === undefined || !Number.isFinite(vb);
  if (aMissing && bMissing) return 0;
  if (aMissing) return 1;
  if (bMissing) return -1;
  return (va - vb) * factor;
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
      return sortNumericMissingLast(parseComplianceV(a), parseComplianceV(b), factor);
    } else if (field === 'current') {
      return sortNumericMissingLast(parseCurrentUaForSort(a), parseCurrentUaForSort(b), factor);
    } else if (field === 'year') {
      va = parseInt(a.year, 10) || 0;
      vb = parseInt(b.year, 10) || 0;
      return (va - vb) * factor;
    } else if (field === 'channels') {
      return (parseChannelsForSort(a) - parseChannelsForSort(b)) * factor;
    } else if (field === 'chip_area') {
      return sortNumericMissingLast(parseAreaMm2(a), parseAreaMm2(b), factor);
    } else if (field === 'supply_count') {
      return sortNumericMissingLast(parseMaxSupplyV(a), parseMaxSupplyV(b), factor);
    } else if (field === 'supply_rails') {
      va = getSupplyVoltageSummary(a).count;
      vb = getSupplyVoltageSummary(b).count;
      return sortNumericMissingLast(va === 0 ? null : va, vb === 0 ? null : vb, factor);
    } else if (field === 'residual') {
      return sortNumericMissingLast(parseResidualForSort(getResidualChargeAfterBalancing(a)), parseResidualForSort(getResidualChargeAfterBalancing(b)), factor);
    } else if (field === 'validation') {
      return (parseValidationRank(a) - parseValidationRank(b)) * factor;
    } else if (field === 'fom') {
      return sortNumericMissingLast(computeUnifiedFom(a).score, computeUnifiedFom(b).score, factor);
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

function getArchetypeTitleClass(archId) {
  switch (archId) {
    case 'ccs': return 'title-arch-ccs';
    case 'dvs': return 'title-arch-dvs';
    case 'hv_bcd': return 'title-arch-hv';
    case 'vcs': return 'title-arch-vcs';
    case 'qcs': return 'title-arch-qcs';
    case 'modular':
    case 'high_density': return 'title-arch-modular';
    case 'closed_loop': return 'title-arch-closedloop';
    default: return 'title-arch-ccs';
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
    const titleArchClass = getArchetypeTitleClass(archId);

    tr.innerHTML = `
      <td style="text-align: center;" onclick="event.stopPropagation();">
        <input type="checkbox" class="compare-checkbox" ${isCompared ? 'checked' : ''} data-slug="${c.slug}" title="Add to comparison">
      </td>
      <td class="mono col-meta" style="font-weight: 700;">${c.year || '—'}</td>
      <td class="col-meta">
        <div class="circuit-title ${titleArchClass}" title="Archetype: ${escapeHtml(archName)}">${escapeHtml(c.title || c.slug)}</div>
        <div class="circuit-authors">${escapeHtml((c.authors || '').slice(0, 55))} &bull; <em>${escapeHtml(c.publication || '')}</em></div>
      </td>
      <td class="mono col-tech">${escapeHtml(c.technology || 'CMOS')}</td>
      <td class="mono col-tech">${escapeHtml(c.area_per_channel || '—')}</td>
      <td class="mono col-electrical">${getSupplyVoltageSummary(c).count || '—'}</td>
      <td class="mono col-electrical">${escapeHtml(getSupplyVoltageDisplay(c))}</td>
      <td class="mono col-electrical" style="font-weight: 700; color: ${(parseComplianceV(c) || 0) > 10 ? 'var(--coral)' : 'inherit'};">
        ${escapeHtml(c.voltage_compliance || '—')}
      </td>
      <td class="mono col-electrical">${escapeHtml(c.max_current || c.current_range || '—')}</td>
      <td class="mono col-electrical">${renderResidualLeaderboardCell(c)}</td>
      <td class="mono col-integration">${escapeHtml(c.num_channels || c.channels || '1')}</td>
      <td class="col-validation">
        ${getFabricationBadge(c)}
      </td>
      <td class="mono col-validation">${renderUnifiedFomCell(c)}</td>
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
  if (val.includes('simulation') || text.includes('simulation only') || text.includes('simulated only') || (text.includes('simulation') && !text.includes('measured') && !text.includes('fabricated') && !text.includes('micrograph'))) {
    return `<span class="tag-neo tag-coral" style="font-size: 0.72rem;" title="Circuit design study or simulation results without silicon fabrication">⚠ Simulation Only</span>`;
  }
  if (val.includes('review')) {
    return `<span class="tag-neo tag-coral" style="font-size: 0.72rem;" title="Review or comparative analytical survey paper">Review / Survey</span>`;
  }
  return `<span class="tag-neo tag-yellow" style="font-size: 0.72rem;" title="Fabricated silicon tested with electronic dummy load / oscilloscope">✓ Fabricated: Bench</span>`;
}

function parseEfficiencyFrac(c) {
  const s = String(c.efficiency || '').trim();
  if (!s || /not reported|n\/a|none/i.test(s)) return null;
  const m = s.match(/([0-9]+(?:\.[0-9]+)?)\s*%/);
  if (!m) return null;
  const v = parseFloat(m[1]) / 100.0;
  return (v >= 0.01 && v <= 1.0) ? v : null;
}

function parseResidualRatio(c) {
  const dc = String(c.residual_dc_current_error_after_charge_balancing || '');
  const qc = String(c.residual_charge_after_charge_balancing || '');
  for (const s of [dc, qc]) {
    if (!s || /not reported|n\/a|none/i.test(s)) continue;
    const m = s.match(/([0-9]+(?:\.[0-9]+)?)\s*%/);
    if (m) {
      const r = parseFloat(m[1]) / 100.0;
      if (r > 0 && r < 1.0) return r;
    }
  }
  const mcUa = parseCurrentUaForSort(c);
  if (mcUa && mcUa > 0 && dc && !/not reported|n\/a|none/i.test(dc)) {
    const m = dc.match(/([0-9]+(?:\.[0-9]+)?)\s*(mA|µA|uA|nA|pA)/i);
    if (m) {
      const u = m[2].toLowerCase();
      const scaleUa = u === 'ma' ? 1e3 : (u === 'na' ? 1e-3 : (u === 'pa' ? 1e-6 : 1.0));
      const idcUa = parseFloat(m[1]) * scaleUa;
      if (idcUa > 0 && idcUa < mcUa) return idcUa / mcUa;
    }
  }
  return null;
}

function parseRecoveryMs(c) {
  const s = String(c.artifact_tolerance || '');
  if (!s || /not reported|n\/a|none/i.test(s)) return null;
  const m = s.match(/([0-9]+(?:\.[0-9]+)?)\s*(ms|µs|us|ns|s)\b/i);
  if (!m) return null;
  const u = m[2].toLowerCase();
  const scaleMs = u === 's' ? 1e3 : (u === 'ms' ? 1.0 : (u === 'ns' ? 1e-6 : 1e-3));
  const v = parseFloat(m[1]) * scaleMs;
  return v > 0 ? v : null;
}

function computeUnifiedFom(c) {
  const eff = parseEfficiencyFrac(c);
  const area = parseAreaMm2(c);
  const nCh = parseChannelsForSort(c) || 1;
  if (!eff || !area || area <= 0) return { score: null, tier: null };
  const fomEd = (1.0 / eff) * (area / 0.05) / nCh;
  const res = parseResidualRatio(c);
  if (!res) return { score: fomEd, tier: 'ED' };
  const fomSds = fomEd * res;
  const tRec = parseRecoveryMs(c);
  if (!tRec) return { score: fomSds, tier: 'SDS' };
  return { score: fomSds * (tRec / 1.0), tier: 'NS' };
}

function renderUnifiedFomCell(c) {
  const res = computeUnifiedFom(c);
  if (res.score === null) return '<span style="color:var(--ink-muted);">—</span>';
  const valStr = res.score < 0.01 ? res.score.toExponential(1) : res.score.toFixed(2);
  const badgeColor = res.tier === 'NS' ? 'tag-lime' : (res.tier === 'SDS' ? 'tag-cyan' : 'tag-yellow');
  return `<span title="Lower is better (tier: ${res.tier})">${valStr}</span> <span class="tag-neo ${badgeColor}" style="font-size:0.62rem; padding:1px 4px;">${res.tier}</span>`;
}

function getNsBenchArchColor(archId) {
  switch (archId) {
    case 'ccs': return '#ffc83e';
    case 'dvs': return '#b7df69';
    case 'hv_bcd': return '#f38469';
    case 'vcs': return '#3b82f6';
    case 'qcs': return '#8275e8';
    case 'modular':
    case 'high_density': return '#a855f7';
    case 'closed_loop': return '#2563eb';
    default: return '#ffc83e';
  }
}

function renderFomTrendChart() {
  const el = document.getElementById('fom-trend-chart');
  const statsEl = document.getElementById('fom-trend-stats');
  if (!el) return;
  const pts = [];
  circuitsData.forEach(c => {
    const y = parseInt(c.year, 10);
    const f = computeUnifiedFom(c);
    if (y >= 2005 && f.score !== null && f.score > 0) {
      pts.push({ y, score: f.score, tier: f.tier, arch: c.archetype ? c.archetype.id : 'ccs' });
    }
  });
  if (statsEl) statsEl.textContent = `${pts.length} FoM-scored | ${circuitsData.length} total circuits`;
  if (pts.length > 0) {
    const W = 460, H = 165, padL = 46, padR = 12, padT = 12, padB = 24;
    const minY = 2005, maxY = 2026;
    const logs = pts.map(p => Math.log10(p.score));
    const minL = Math.floor(Math.min(...logs)) - 0.3;
    const maxL = Math.ceil(Math.max(...logs)) + 0.3;
    const xOf = y => padL + ((y - minY) / (maxY - minY)) * (W - padL - padR);
    const yOf = l => padT + ((maxL - l) / (maxL - minL)) * (H - padT - padB);

    let svg = `<svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block;">`;
    for (let l = Math.ceil(minL); l <= Math.floor(maxL); l += 2) {
      const yy = yOf(l);
      svg += `<line x1="${padL}" y1="${yy}" x2="${W - padR}" y2="${yy}" stroke="#e2e8f0" stroke-dasharray="3,3"/>`;
      svg += `<text x="${padL - 5}" y="${yy + 3}" text-anchor="end" font-size="8.5" fill="#151b20">1e${l}</text>`;
    }
    for (let y = 2005; y <= 2025; y += 5) {
      svg += `<text x="${xOf(y)}" y="${H - 7}" text-anchor="middle" font-size="8.5" fill="#151b20">${y}</text>`;
    }
    pts.forEach(p => {
      const cx = xOf(p.y).toFixed(1), cy = yOf(Math.log10(p.score)).toFixed(1);
      svg += `<circle cx="${cx}" cy="${cy}" r="3.2" fill="${getNsBenchArchColor(p.arch)}" fill-opacity="0.82" stroke="#151b20" stroke-width="0.6"/>`;
    });
    svg += `</svg>`;
    el.innerHTML = svg;
  }
  renderTechScalingChart();
  renderEffCompChart();
  renderChAreaChart();
}

function renderTechScalingChart() {
  const el = document.getElementById('tech-scaling-chart');
  if (!el) return;
  const eras = [
    { label: '2005-10', min: 2005, max: 2010 },
    { label: '2011-15', min: 2011, max: 2015 },
    { label: '2016-20', min: 2016, max: 2020 },
    { label: '2021-26', min: 2021, max: 2026 }
  ];
  const cats = [
    { key: 'disc', label: 'Discrete', color: '#94a3b8' },
    { key: 'mat', label: '>=350nm', color: '#ffc83e' },
    { key: 'std', label: '90-180nm', color: '#3b82f6' },
    { key: 'adv', label: '<=65nm', color: '#b7df69' },
    { key: 'hv', label: 'HV BCD', color: '#f38469' }
  ];
  const counts = eras.map(() => ({ disc: 0, mat: 0, std: 0, adv: 0, hv: 0, tot: 0 }));
  circuitsData.forEach(c => {
    const y = parseInt(c.year, 10);
    const ei = eras.findIndex(er => y >= er.min && y <= er.max);
    if (ei < 0) return;
    const s = String(c.technology || '').toLowerCase();
    let k = 'mat';
    if (/discrete|pcb|fpga|board/.test(s)) k = 'disc';
    else if (/bcd|hv|high-voltage|dmos|ldmos|soi/.test(s)) k = 'hv';
    else if (/22\s*nm|28\s*nm|40\s*nm|45\s*nm|55\s*nm|65\s*nm/.test(s)) k = 'adv';
    else if (/90\s*nm|130\s*nm|180\s*nm|0\.13|0\.18/.test(s)) k = 'std';
    counts[ei][k] += 1;
    counts[ei].tot += 1;
  });

  const W = 460, H = 165, padL = 36, padR = 12, padT = 16, padB = 26;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  let svg = `<svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block;">`;
  eras.forEach((er, i) => {
    const bw = 48, cx = padL + (i + 0.5) * (plotW / eras.length), x0 = cx - bw / 2;
    let yCur = padT + plotH;
    const tot = Math.max(counts[i].tot, 1);
    cats.forEach(cat => {
      const pct = (counts[i][cat.key] / tot) * 100;
      const bh = (pct / 100) * plotH;
      if (bh > 0.5) {
        yCur -= bh;
        svg += `<rect x="${x0}" y="${yCur.toFixed(1)}" width="${bw}" height="${bh.toFixed(1)}" fill="${cat.color}" stroke="#151b20" stroke-width="0.7"/>`;
        if (pct >= 12) {
          svg += `<text x="${cx}" y="${(yCur + bh / 2 + 3).toFixed(1)}" text-anchor="middle" font-size="8" font-weight="bold" fill="#151b20">${pct.toFixed(0)}%</text>`;
        }
      }
    });
    svg += `<text x="${cx}" y="${padT - 4}" text-anchor="middle" font-size="7.5" fill="#5a6672">n=${counts[i].tot}</text>`;
    svg += `<text x="${cx}" y="${H - 8}" text-anchor="middle" font-size="8.5" fill="#151b20">${er.label}</text>`;
  });
  svg += `</svg>`;
  el.innerHTML = svg;
}

function renderEffCompChart() {
  const el = document.getElementById('eff-comp-chart');
  if (!el) return;
  const pts = [];
  circuitsData.forEach(c => {
    const eff = parseEfficiencyFrac(c);
    const vc = parseComplianceV(c);
    if (eff && vc && vc >= 0.5 && vc <= 120) {
      pts.push({ vc, eff: eff * 100, arch: c.archetype ? c.archetype.id : 'ccs' });
    }
  });
  const W = 460, H = 165, padL = 38, padR = 12, padT = 12, padB = 24;
  const xOf = v => padL + ((Math.log10(v) - Math.log10(0.5)) / (Math.log10(120) - Math.log10(0.5))) * (W - padL - padR);
  const yOf = e => padT + ((100 - e) / 100) * (H - padT - padB);
  let svg = `<svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block;">`;
  [25, 50, 75, 100].forEach(e => {
    const yy = yOf(e);
    svg += `<line x1="${padL}" y1="${yy}" x2="${W - padR}" y2="${yy}" stroke="#e2e8f0" stroke-dasharray="3,3"/>`;
    svg += `<text x="${padL - 5}" y="${yy + 3}" text-anchor="end" font-size="8.5" fill="#151b20">${e}%</text>`;
  });
  [1, 3, 10, 30, 100].forEach(v => {
    svg += `<text x="${xOf(v).toFixed(1)}" y="${H - 7}" text-anchor="middle" font-size="8.5" fill="#151b20">${v}V</text>`;
  });
  pts.forEach(p => {
    svg += `<circle cx="${xOf(p.vc).toFixed(1)}" cy="${yOf(p.eff).toFixed(1)}" r="3.2" fill="${getNsBenchArchColor(p.arch)}" fill-opacity="0.82" stroke="#151b20" stroke-width="0.6"/>`;
  });
  svg += `</svg>`;
  el.innerHTML = svg;
}

function renderChAreaChart() {
  const el = document.getElementById('ch-area-chart');
  if (!el) return;
  const pts = [];
  circuitsData.forEach(c => {
    const n = parseChannelsForSort(c);
    const a = parseAreaMm2(c);
    if (n >= 1 && a && a >= 1e-4 && a <= 100) {
      pts.push({ a, n, arch: c.archetype ? c.archetype.id : 'ccs' });
    }
  });
  const W = 460, H = 165, padL = 38, padR = 12, padT = 12, padB = 24;
  const xOf = a => padL + ((Math.log10(a) + 4) / 6) * (W - padL - padR);
  const yOf = n => padT + ((3.2 - Math.log10(n)) / 3.2) * (H - padT - padB);
  let svg = `<svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block;">`;
  [1, 10, 100, 1000].forEach(n => {
    const yy = yOf(n);
    svg += `<line x1="${padL}" y1="${yy}" x2="${W - padR}" y2="${yy}" stroke="#e2e8f0" stroke-dasharray="3,3"/>`;
    svg += `<text x="${padL - 5}" y="${yy + 3}" text-anchor="end" font-size="8.5" fill="#151b20">${n}</text>`;
  });
  const xRef = xOf(0.05).toFixed(1);
  svg += `<line x1="${xRef}" y1="${padT}" x2="${xRef}" y2="${H - padB}" stroke="#8275e8" stroke-dasharray="4,3" stroke-width="1.2"/>`;
  [1e-3, 0.05, 1, 10].forEach(a => {
    svg += `<text x="${xOf(a).toFixed(1)}" y="${H - 7}" text-anchor="middle" font-size="8.5" fill="#151b20">${a}</text>`;
  });
  pts.forEach(p => {
    svg += `<circle cx="${xOf(p.a).toFixed(1)}" cy="${yOf(p.n).toFixed(1)}" r="3.0" fill="${getNsBenchArchColor(p.arch)}" fill-opacity="0.82" stroke="#151b20" stroke-width="0.6"/>`;
  });
  svg += `</svg>`;
  el.innerHTML = svg;
}

function getResidualChargeAfterBalancing(c) {
  // Prefer residual charge error (nC/pC); fall back to residual DC current error (nA).
  return c.residual_charge_after_charge_balancing || c.residual_dc_current_error_after_charge_balancing || '—';
}

function parseResidualForSort(v) {
  const s = String(v || '').trim();
  if (!s || s === '—' || s === 'Not reported' || s === 'N/A') return null;
  const m = s.match(/([0-9]+(?:\.[0-9]+)?)\s*(pC|nC|µC|uC|mC|pA|nA|µA|uA|mV|%)?/i);
  if (!m) return null;
  const val = parseFloat(m[1]);
  const unit = (m[2] || '').toLowerCase();
  if (unit === 'pc') return val * 1e-3; // nC-equivalent
  if (unit === 'nc') return val;
  if (unit === 'µc' || unit === 'uc') return val * 1e3;
  if (unit === 'mc') return val * 1e6;
  if (unit === 'pa') return val * 1e-3; // nA-equivalent
  if (unit === 'na') return val;
  if (unit === 'µa' || unit === 'ua') return val * 1e3;
  return val;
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
  if (!s || s === 'Not reported' || s === 'N/A') return null;
  // Strip process-node prefix like "0.35 µm HV CMOS"
  const cleaned = s.replace(/\b\d+(?:\.\d+)?\s*(?:µm|um|nm)\s+(?:HV-?CMOS|CMOS|BCD|FDSOI|BiCMOS|SOI)[^,;]*/gi, '');
  // 1. Prefer explicit per-channel area
  const perChM = cleaned.match(/([0-9]+(?:\.[0-9]+)?)\s*(mm²|mm2|µm²|µm2|um²|um2)\s*(?:per\s+(?:stim(?:ulation|ulator)?\s+)?channel|\/ch|\/channel)/i);
  if (perChM) {
    const val = parseFloat(perChM[1]);
    return perChM[2].toLowerCase().includes('m²') || perChM[2].toLowerCase().includes('m2')
      ? (perChM[2].toLowerCase().startsWith('mm') ? val : val / 1e6)
      : val;
  }
  // 2. Explicit area with square units (avoid false-positive 'um' substring in 'summary'/'columns')
  const areaM = cleaned.match(/([0-9]+(?:\.[0-9]+)?)\s*(mm²|mm2|µm²|µm2|um²|um2)\b/i);
  if (areaM) {
    const val = parseFloat(areaM[1]);
    return areaM[2].toLowerCase().startsWith('mm') ? val : val / 1e6;
  }
  // 3. W × H dimensions
  const dimM = cleaned.match(/([0-9]+(?:\.[0-9]+)?)\s*(mm|µm|um)?\s*[×x]\s*([0-9]+(?:\.[0-9]+)?)\s*(mm|µm|um)\b/i);
  if (dimM) {
    const w = parseFloat(dimM[1]);
    const h = parseFloat(dimM[3]);
    const u1 = (dimM[2] || dimM[4]).toLowerCase();
    const u2 = dimM[4].toLowerCase();
    const wMm = u1 === 'mm' ? w : w / 1000.0;
    const hMm = u2 === 'mm' ? h : h / 1000.0;
    return wMm * hMm;
  }
  // 4. Bare number fallback
  const m = cleaned.match(/([0-9]+(?:\.[0-9]+)?)/);
  if (!m) return null;
  const val = parseFloat(m[1]);
  return /\b(?:um|µm)\b/i.test(cleaned) ? val / 1e6 : val;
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
    if (/(?:^|[\s(<>≤≥±~])[±+\-]?\d+(?:\.\d+)?\s*V\b/i.test(v)) {
      return { level: 'verified', label: 'verified' };
    }
    if (hasNum || low.includes('bounded by supply')) {
      return { level: 'inferred', label: 'inferred' };
    }
    return { level: 'strict', label: 'strict-withheld' };
  }

  if (kind === 'current') {
    if (/(?:^|[\s(<>≤≥±~])\d+(?:\.\d+)?\s*(?:mA|µA|uA|nA|pA|A)\b/.test(v)) {
      return { level: 'verified', label: 'verified' };
    }
    if (hasNum) {
      return { level: 'inferred', label: 'inferred' };
    }
    return { level: 'strict', label: 'strict-withheld' };
  }

  if (kind === 'area') {
    if (/(?:^|[\s(<>≤≥±~])\d+(?:\.\d+)?\s*(?:mm2|mm²|µm2|µm²|um2|um²)\b/i.test(v) || /\d\s*(?:mm|µm|um)?\s*[×x]\s*\d/i.test(v)) {
      return { level: 'verified', label: 'verified' };
    }
    if (hasNum) {
      return { level: 'inferred', label: 'inferred' };
    }
    return { level: 'strict', label: 'strict-withheld' };
  }

  if (kind === 'residual') {
    if (/(?:^|[\s(<>≤≥±])\d+(?:\.\d+)?\s*(?:nA|pA|µA|uA|A|pC|nC|µC|uC|mV|%)\b/i.test(v) || /%/.test(v)) {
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

window.removeCompareSlug = function (slug) {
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

  if (window.renderMathInElement) {
    window.renderMathInElement(tbody, {
      delimiters: [{ left: '$$', right: '$$', display: true }, { left: '$', right: '$', display: false }],
      throwOnError: false
    });
  }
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
            <div class="digest-text">${renderMarkdown(sd.problem)}</div>
          </div>
        ` : ''}
        ${sd.method ? `
          <div class="digest-block block-method">
            <div class="digest-block-header">
              <span class="tag-neo tag-cyan" style="font-size:0.75rem;">Method</span>
              <span style="font-size:0.72rem; font-weight:700; color:var(--ink-muted);">Silicon &amp; Electrode Architecture</span>
            </div>
            <div class="digest-text">${renderMarkdown(sd.method)}</div>
          </div>
        ` : ''}
        ${sd.result ? `
          <div class="digest-block block-result">
            <div class="digest-block-header">
              <span class="tag-neo tag-lime" style="font-size:0.75rem;">Main Result</span>
              <span style="font-size:0.72rem; font-weight:700; color:var(--ink-muted);">Silicon Benchmarks &amp; Validation</span>
            </div>
            <div class="digest-text">${renderMarkdown(sd.result)}</div>
          </div>
        ` : ''}
        ${sd.significance ? `
          <div class="digest-block block-significance">
            <div class="digest-block-header">
              <span class="tag-neo tag-yellow" style="font-size:0.75rem;">Significance</span>
              <span style="font-size:0.72rem; font-weight:700; color:var(--ink-muted);">Prosthetic Translation &amp; Impact</span>
            </div>
            <div class="digest-text">${renderMarkdown(sd.significance)}</div>
          </div>
        ` : ''}
      </div>
    `;
  } else {
    digestHtml = `
      <div class="structured-digest-grid">
        <div class="digest-block block-method">
          <div class="digest-block-header">
            <span class="tag-neo tag-blue" style="font-size:0.75rem;">Summary</span>
            <span style="font-size:0.72rem; font-weight:700; color:var(--ink-muted);">Analytical Digest</span>
          </div>
          <div class="digest-text">${renderMarkdown(c.tldr || 'No analytical summary available.')}</div>
        </div>
      </div>
    `;
  }

  const validDoi = c.doi && /^10\.\d{4,9}\/\S+$/.test(String(c.doi).trim()) ? String(c.doi).trim() : '';

  body.innerHTML = `
    <div style="font-size:0.85rem; color:var(--ink-muted); margin-bottom:12px;">
      <strong>Authors:</strong> ${escapeHtml(c.authors || '—')}<br>
      <strong>Publication:</strong> ${escapeHtml(c.publication || '—')} (${c.year})
      ${validDoi ? ` &bull; <strong>DOI:</strong> <a href="https://doi.org/${encodeURI(validDoi)}" target="_blank" rel="noopener noreferrer" style="color:var(--blue); font-weight:700;">${escapeHtml(validDoi)}</a>` : ''}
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

  if (window.renderMathInElement) {
    window.renderMathInElement(body, {
      delimiters: [{ left: '$$', right: '$$', display: true }, { left: '$', right: '$', display: false }],
      throwOnError: false
    });
  }

  modal.classList.add('active');
}

window.toggleCompareItemFromDetail = function (slug) {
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
  // Protect LaTeX $...$ and $$...$$ spans before markdown bold/italic formatting
  const mathTokens = [];
  let masked = String(str).replace(/\$\$[\s\S]*?\$\$|\$[^\$]+?\$/g, (m) => {
    const idx = mathTokens.length;
    mathTokens.push(m);
    return `@@MATH_${idx}@@`;
  });
  let s = escapeHtml(masked);
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(?<!\*)\*(?!\s)([^*\n]+?)(?<!\s)\*(?!\*)/g, '<em>$1</em>');

  // Group consecutive bullet lines into <ul><li>...</li></ul> and preserve line breaks
  const lines = s.split(/\r?\n/);
  const out = [];
  let inList = false;
  for (const line of lines) {
    const bulletMatch = line.match(/^\s*(?:[-*]|&bull;|•)\s+(.*)$/);
    if (bulletMatch) {
      if (!inList) {
        out.push('<ul class="md-list">');
        inList = true;
      }
      out.push(`<li>${bulletMatch[1]}</li>`);
    } else {
      if (inList) {
        out.push('</ul>');
        inList = false;
      }
      if (line.trim() !== '') {
        out.push(`<span class="md-line">${line}</span>`);
      }
    }
  }
  if (inList) out.push('</ul>');

  s = out.join('');
  s = s.replace(/@@MATH_(\d+)@@/g, (_, idx) => escapeHtml(mathTokens[Number(idx)]));
  return s;
}
