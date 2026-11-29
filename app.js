/**
 * Neural Stimulator Benchmark Platform
 * Interactive client-side application logic
 */

let circuitsData = [];
let filteredData = [];
let compareList = [];
let currentFilter = 'all';
let currentSort = { field: 'year', dir: 'desc' };

document.addEventListener('DOMContentLoaded', async () => {
  await loadCircuitsData();
  setupEventListeners();
  renderLeaderboard();
});

async function loadCircuitsData() {
  try {
    const res = await fetch('data/neural_stimulators.json');
    circuitsData = await res.json();
    filteredData = [...circuitsData];
    updateStats();
  } catch (err) {
    console.error('Failed to load neural_stimulators.json:', err);
  }
}

function updateStats() {
  const total = circuitsData.length;
  document.getElementById('stat-total-circuits').textContent = total;
  
  // High compliance count (> 10V)
  const highComp = circuitsData.filter(c => {
    const num = parseFloat(c.voltage_compliance.replace(/[^0-9\.]/g, ''));
    return !isNaN(num) && num >= 10.0;
  }).length;
  document.getElementById('stat-high-comp').textContent = highComp;

  // Closed loop count
  const closedLoop = circuitsData.filter(c => c.archetype.id === 'closed_loop').length;
  document.getElementById('stat-closed-loop').textContent = closedLoop;

  // In-vivo count
  const inVivo = circuitsData.filter(c => c.validation_model.includes('In-Vivo')).length;
  document.getElementById('stat-in-vivo').textContent = inVivo;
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
      applyFilters(document.getElementById('search-input').value.toLowerCase().trim());
    });
  });

  // Table header sorting
  document.querySelectorAll('.benchmark-table th.sortable').forEach(th => {
    th.addEventListener('click', () => {
      const field = th.getAttribute('data-sort');
      if (currentSort.field === field) {
        currentSort.dir = currentSort.dir === 'asc' ? 'desc' : 'asc';
      } else {
        currentSort.field = field;
        currentSort.dir = 'desc';
      }
      sortData();
      renderLeaderboard();
    });
  });

  // Compare clear button
  const clearBtn = document.getElementById('tray-clear-btn');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      compareList = [];
      updateCompareTray();
    });
  }

  // Open compare modal
  const openCompareBtn = document.getElementById('tray-compare-btn');
  if (openCompareBtn) {
    openCompareBtn.addEventListener('click', openCompareModal);
  }

  // Close modals
  document.querySelectorAll('.modal-close').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.modal-overlay').forEach(m => m.classList.remove('open'));
    });
  });
}

function applyFilters(query) {
  filteredData = circuitsData.filter(item => {
    const matchesArch = currentFilter === 'all' || item.archetype.id === currentFilter;
    const matchesQuery = !query || 
      item.title.toLowerCase().includes(query) ||
      item.authors.toLowerCase().includes(query) ||
      item.technology.toLowerCase().includes(query) ||
      item.publication.toLowerCase().includes(query) ||
      item.tldr.toLowerCase().includes(query);
    return matchesArch && matchesQuery;
  });

  sortData();
  renderLeaderboard();
}

function sortData() {
  const { field, dir } = currentSort;
  filteredData.sort((a, b) => {
    let valA = a[field];
    let valB = b[field];

    if (field === 'year') {
      valA = parseInt(valA) || 0;
      valB = parseInt(valB) || 0;
    } else if (field === 'voltage_compliance' || field === 'max_current') {
      valA = parseFloat(String(valA).replace(/[^0-9\.]/g, '')) || 0;
      valB = parseFloat(String(valB).replace(/[^0-9\.]/g, '')) || 0;
    } else {
      valA = String(valA).toLowerCase();
      valB = String(valB).toLowerCase();
    }

    if (valA < valB) return dir === 'asc' ? -1 : 1;
    if (valA > valB) return dir === 'asc' ? 1 : -1;
    return 0;
  });
}

function renderLeaderboard() {
  const tbody = document.getElementById('circuits-tbody');
  if (!tbody) return;
  tbody.innerHTML = '';

  if (filteredData.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" style="text-align: center; padding: 2rem; color: var(--text-dim);">No matching circuit benchmarks found.</td></tr>`;
    return;
  }

  filteredData.forEach(c => {
    const isCompared = compareList.some(item => item.slug === c.slug);
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>
        <button class="btn-neo btn-sm ${isCompared ? 'btn-primary' : ''}" onclick="toggleCompare('${c.slug}')">
          ${isCompared ? '✓ Added' : '+ Compare'}
        </button>
      </td>
      <td class="circuit-title-cell">
        <a class="circuit-title" onclick="openDetailModal('${c.slug}')">${escapeHtml(c.title)}</a>
        <span class="circuit-meta">${escapeHtml(c.publication)} (${c.year}) &bull; ${escapeHtml(c.authors.split(',')[0])} et al.</span>
      </td>
      <td>
        <span class="badge-tag" style="background: ${c.archetype.color}22; color: ${c.archetype.color}; border: 1px solid ${c.archetype.color}44;">
          ${escapeHtml(c.archetype.badge)}
        </span>
      </td>
      <td style="font-family: var(--font-mono); font-size: 0.8rem;">${escapeHtml(c.technology)}</td>
      <td style="font-family: var(--font-mono); font-weight: 700; color: ${c.voltage_compliance !== 'N/A' ? 'var(--accent-cyan)' : 'var(--text-dim)'};">
        ${escapeHtml(c.voltage_compliance)}
      </td>
      <td style="font-family: var(--font-mono); font-weight: 600;">${escapeHtml(c.max_current)}</td>
      <td style="font-family: var(--font-mono); color: var(--accent-emerald);">${escapeHtml(c.efficiency)}</td>
      <td>
        <span class="badge-tag" style="background: rgba(255,255,255,0.06); color: var(--text-muted);">
          ${escapeHtml(c.validation_model)}
        </span>
      </td>
      <td>
        <button class="btn-neo btn-sm" onclick="openDetailModal('${c.slug}')">Details &rarr;</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function toggleCompare(slug) {
  const existingIdx = compareList.findIndex(c => c.slug === slug);
  if (existingIdx >= 0) {
    compareList.splice(existingIdx, 1);
  } else {
    if (compareList.length >= 4) {
      alert('You can compare at most 4 circuits simultaneously.');
      return;
    }
    const circuit = circuitsData.find(c => c.slug === slug);
    if (circuit) compareList.push(circuit);
  }
  updateCompareTray();
  renderLeaderboard();
}

function updateCompareTray() {
  const tray = document.getElementById('compare-tray');
  const chipsContainer = document.getElementById('tray-chips');
  const countBadge = document.getElementById('tray-count');
  
  if (!tray || !chipsContainer) return;

  if (compareList.length === 0) {
    tray.classList.remove('visible');
    return;
  }

  tray.classList.add('visible');
  if (countBadge) countBadge.textContent = compareList.length;

  chipsContainer.innerHTML = compareList.map(c => `
    <div class="tray-chip">
      <span style="max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(c.title)}</span>
      <span class="chip-remove" onclick="toggleCompare('${c.slug}')">&times;</span>
    </div>
  `).join('');
}

function openCompareModal() {
  if (compareList.length === 0) return;
  const modal = document.getElementById('compare-modal');
  const content = document.getElementById('compare-modal-content');
  if (!modal || !content) return;

  let headerHtml = compareList.map(c => `
    <th style="min-width: 200px;">
      <div style="font-weight: 700; color: var(--text-main); margin-bottom: 0.3rem;">${escapeHtml(c.title)}</div>
      <div style="font-size: 0.75rem; color: var(--text-muted);">${escapeHtml(c.publication)} (${c.year})</div>
      <span class="badge-tag" style="margin-top: 0.4rem; background: ${c.archetype.color}22; color: ${c.archetype.color};">
        ${escapeHtml(c.archetype.badge)}
      </span>
    </th>
  `).join('');

  const specs = [
    { label: 'Primary Archetype', key: c => c.archetype.name },
    { label: 'Technology Node', key: c => c.technology },
    { label: 'Voltage Compliance', key: c => c.voltage_compliance },
    { label: 'Supply Voltage', key: c => c.supply_voltage },
    { label: 'Maximum Current', key: c => c.max_current },
    { label: 'Energy / Conversion Efficiency', key: c => c.efficiency },
    { label: 'Channels', key: c => c.num_channels },
    { label: 'Charge Balancing', key: c => c.charge_balancing },
    { label: 'Area per Channel', key: c => c.area_per_channel },
    { label: 'Standby / Quiescent Power', key: c => c.standby_power },
    { label: 'Artifact Tolerance', key: c => c.artifact_tolerance },
    { label: 'Biological Validation', key: c => c.validation_model }
  ];

  let rowsHtml = specs.map(s => `
    <tr>
      <td style="font-weight: 600; color: var(--text-muted); background: var(--bg-card); width: 220px;">${s.label}</td>
      ${compareList.map(c => `<td style="font-family: var(--font-mono);">${escapeHtml(s.key(c))}</td>`).join('')}
    </tr>
  `).join('');

  content.innerHTML = `
    <h2 style="font-size: 1.5rem; font-weight: 800; margin-bottom: 1.5rem; color: var(--text-main);">
      Architecture & Specification Comparison
    </h2>
    <div style="overflow-x: auto;">
      <table class="benchmark-table" style="width: 100%;">
        <thead>
          <tr>
            <th style="background: var(--bg-card);">Specification</th>
            ${headerHtml}
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    </div>
  `;

  modal.classList.add('open');
}

function openDetailModal(slug) {
  const circuit = circuitsData.find(c => c.slug === slug);
  if (!circuit) return;

  const modal = document.getElementById('detail-modal');
  const body = document.getElementById('detail-modal-body');
  if (!modal || !body) return;

  const figsHtml = circuit.figures && circuit.figures.length > 0 ? `
    <h3 style="font-size: 1.1rem; font-weight: 700; margin: 1.5rem 0 0.75rem; color: var(--text-main);">Schematic & Visual Evidence</h3>
    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 1rem;">
      ${circuit.figures.slice(0, 3).map(f => `
        <div style="background: var(--bg-card); border: 1px solid var(--border-color); border-radius: var(--radius-sm); padding: 0.75rem;">
          <img src="../${f.file}" alt="${escapeHtml(f.caption)}" style="max-width: 100%; height: auto; border-radius: 4px; display: block; margin-bottom: 0.5rem;" onerror="this.style.display='none';">
          <div style="font-size: 0.75rem; color: var(--text-muted); line-height: 1.4;">${escapeHtml(f.caption)}</div>
        </div>
      `).join('')}
    </div>
  ` : '';

  body.innerHTML = `
    <div style="margin-bottom: 1.5rem;">
      <span class="badge-tag" style="background: ${circuit.archetype.color}22; color: ${circuit.archetype.color}; margin-bottom: 0.5rem;">
        ${escapeHtml(circuit.archetype.name)}
      </span>
      <h2 style="font-size: 1.4rem; font-weight: 800; margin-bottom: 0.5rem; color: var(--text-main);">${escapeHtml(circuit.title)}</h2>
      <div style="font-size: 0.85rem; color: var(--text-muted);">
        ${escapeHtml(circuit.authors)} &bull; <strong>${escapeHtml(circuit.publication)}</strong> (${circuit.year})
      </div>
      ${circuit.doi ? `<div style="font-size: 0.8rem; margin-top: 0.25rem;"><a href="https://doi.org/${circuit.doi}" target="_blank" style="color: var(--accent-cyan); text-decoration: underline;">DOI: ${circuit.doi}</a></div>` : ''}
    </div>

    <div style="background: var(--bg-card); border-left: 4px solid var(--accent-primary); border-radius: 4px; padding: 1rem; margin-bottom: 1.5rem;">
      <div style="font-size: 0.75rem; font-weight: 700; text-transform: uppercase; color: var(--accent-primary); margin-bottom: 0.25rem;">TL;DR Summary</div>
      <div style="font-size: 0.9rem; color: var(--text-main); line-height: 1.6;">${escapeHtml(circuit.tldr)}</div>
    </div>

    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 0.75rem; margin-bottom: 1.5rem;">
      <div class="stat-card" style="padding: 0.75rem;">
        <div class="stat-label">Technology</div>
        <div style="font-family: var(--font-mono); font-size: 0.95rem; font-weight: 700;">${escapeHtml(circuit.technology)}</div>
      </div>
      <div class="stat-card" style="padding: 0.75rem;">
        <div class="stat-label">Voltage Compliance</div>
        <div style="font-family: var(--font-mono); font-size: 0.95rem; font-weight: 700; color: var(--accent-cyan);">${escapeHtml(circuit.voltage_compliance)}</div>
      </div>
      <div class="stat-card" style="padding: 0.75rem;">
        <div class="stat-label">Max Current</div>
        <div style="font-family: var(--font-mono); font-size: 0.95rem; font-weight: 700;">${escapeHtml(circuit.max_current)}</div>
      </div>
      <div class="stat-card" style="padding: 0.75rem;">
        <div class="stat-label">Efficiency</div>
        <div style="font-family: var(--font-mono); font-size: 0.95rem; font-weight: 700; color: var(--accent-emerald);">${escapeHtml(circuit.efficiency)}</div>
      </div>
      <div class="stat-card" style="padding: 0.75rem;">
        <div class="stat-label">Charge Balancing</div>
        <div style="font-family: var(--font-mono); font-size: 0.95rem; font-weight: 700;">${escapeHtml(circuit.charge_balancing)}</div>
      </div>
      <div class="stat-card" style="padding: 0.75rem;">
        <div class="stat-label">Biological Model</div>
        <div style="font-family: var(--font-mono); font-size: 0.95rem; font-weight: 700;">${escapeHtml(circuit.validation_model)}</div>
      </div>
    </div>

    ${figsHtml}
  `;

  modal.classList.add('open');
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
