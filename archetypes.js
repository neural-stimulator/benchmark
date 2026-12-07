/**
 * NS-BENCH — Archetypes Benchmarking & Figure of Merit (FoM) Interactive Charts
 * Visualizes silicon scatter plots and FoMs across the 7 foundational circuit archetypes.
 */

function renderPageMath(rootEl) {
  if (window.renderMathInElement && rootEl) {
    window.renderMathInElement(rootEl, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '$', right: '$', display: false }
      ],
      throwOnError: false
    });
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  fetchGitHubStars();
  renderPageMath(document.body);
  if (window.Chart && window.ChartZoom) {
    try { window.Chart.register(window.ChartZoom); } catch (_) { }
  }
  try {
    const res = await fetch('data/neural_stimulators.json?v=20261206c');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const circuits = await res.json();
    updateArchetypePageCounts(circuits);
    initArchetypeCharts(circuits);
  } catch (err) {
    console.error('Failed to load neural stimulator benchmark data:', err);
  }
});

window.addEventListener('load', () => {
  renderPageMath(document.body);
});

function updateArchetypePageCounts(circuits) {
  const total = circuits.length;
  const counts = { ccs: 0, dvs: 0, hv_bcd: 0, vcs: 0, qcs: 0, modular: 0, closed_loop: 0 };
  circuits.forEach(c => {
    const id = c.archetype ? c.archetype.id : 'ccs';
    if (counts[id] !== undefined) counts[id]++;
  });
  const pct = (n) => total > 0 ? ((n / total) * 100).toFixed(1) : '0.0';

  const heroTotal = document.getElementById('arch-hero-total');
  if (heroTotal) heroTotal.textContent = `${total} verified silicon & bio-interface implementations`;
  const tblTotal = document.getElementById('arch-table-total');
  if (tblTotal) tblTotal.textContent = `${total} Circuits Analyzed`;
  const landTitle = document.getElementById('arch-landscape-title');
  if (landTitle) landTitle.textContent = `The 7 Archetypes Silicon Landscape (${total} Circuits)`;
  const landSub = document.getElementById('arch-landscape-sub');
  if (landSub) {
    landSub.innerHTML = `Interactive 2D map comparing Compliance Voltage ($V_{\\text{comp}}$) against Active Channel Count across all ${total} circuits. Click any circuit point to view its grounded truth.`;
    renderPageMath(landSub);
  }
  const footerTotal = document.getElementById('arch-footer-total');
  if (footerTotal) footerTotal.textContent = total;
  renderPageMath(document.body);

  const jumpLabels = {
    ccs: '1. CCS',
    dvs: '2. DVS & Adiabatic',
    hv_bcd: '3. HV BCD & Stacked',
    vcs: '4. VCS & Voltage-Mode',
    qcs: '5. QCS Switched-Cap',
    modular: '6. High-Density Modular',
    closed_loop: '7. Closed-Loop & Artifact'
  };
  Object.keys(counts).forEach(k => {
    const n = counts[k];
    const jEl = document.getElementById(`jump-${k}`);
    if (jEl) jEl.textContent = `${jumpLabels[k]} (${n} Circuits • ${pct(n)}%)`;
    const tEl = document.getElementById(`tbl-view-${k}`);
    if (tEl) tEl.textContent = `View ${n}`;
    const cEl = document.getElementById(`card-count-${k}`);
    if (cEl) {
      cEl.textContent = k === 'closed_loop'
        ? `${n} Grounded Circuits (Dominant Paradigm)`
        : `${n} Grounded Circuits`;
    }
  });
}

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

// Utility parsers for grounded metrics
function parseCompliance(item) {
  const str = String(item.voltage_compliance || '').trim();
  if (!str || str === 'Not reported' || str === 'N/A' || str === '—') return null;
  const matches = [...str.matchAll(/([0-9]+(?:\.[0-9]+)?)\s*V\b/gi)];
  if (matches.length > 0) {
    const maxV = Math.max(...matches.map(m => parseFloat(m[1])));
    return maxV > 0 ? maxV : null;
  }
  const m = str.match(/([0-9]+(?:\.[0-9]+)?)/);
  const v = m ? parseFloat(m[1]) : null;
  return v && v > 0 ? v : null;
}

function parseCurrentUa(item) {
  const str = String(item.max_current || '').trim();
  if (!str || str === 'Not reported' || str === 'N/A' || str === '—') return null;
  const trailingUnitM = str.match(/\b(mA|µA|uA|nA|pA|A)\b/gi);
  const defaultUnit = trailingUnitM ? trailingUnitM[trailingUnitM.length - 1].toLowerCase() : 'ua';
  const matches = [...str.matchAll(/([0-9]+(?:\.[0-9]+)?)\s*(mA|µA|uA|nA|pA|A)?\b/gi)];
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
    if (ua > 0) vals.push(ua);
  }
  return vals.length > 0 ? Math.max(...vals) : null;
}

function parseChannels(item) {
  const str = String(item.num_channels || '1').trim();
  const m = str.match(/([0-9]+)/);
  const ch = m ? parseInt(m[1], 10) : 1;
  return ch > 0 ? ch : 1;
}

function parseEfficiency(item) {
  const str = String(item.efficiency || '');
  const m = str.match(/([0-9]+(?:\.[0-9]+)?)\s*%/);
  const val = m ? parseFloat(m[1]) : null;
  return val && val > 0 ? val : null;
}

function parseArtifactMs(item) {
  const str = String(item.artifact_tolerance || '');
  if (!str || str.startsWith('N/A')) return null;
  const m = str.match(/([0-9]+(?:\.[0-9]+)?)\s*(ms|µs|us)\b/i);
  if (!m) return null;
  const val = parseFloat(m[1]);
  if (!val || val <= 0) return null;
  return m[2].toLowerCase() === 'ms' ? val : val / 1000.0;
}

function parsePowerMw(item) {
  const str = String(item.standby_power || '').trim();
  if (!str || str === 'Not reported' || str === 'N/A' || str === '—') return null;
  const m = str.match(/([0-9]+(?:\.[0-9]+)?)\s*(mW|µW|uW|nW|W)?\b/i);
  if (!m) return null;
  const val = parseFloat(m[1]);
  if (!val || val <= 0) return null;
  const s = (m[2] || str).toLowerCase();
  if (s.includes('nw')) return val / 1e6;
  if (s.includes('uw') || s.includes('µw')) return val / 1000.0;
  return val;
}

function parseAreaInfo(item) {
  const str = String(item.area_per_channel || '').trim();
  if (!str || str === 'Not reported' || str === 'N/A' || str === '—') return { perChMm2: null, isTotalDie: false };
  // Strip process-node prefix like "0.35 µm HV CMOS"
  const cleaned = str.replace(/\b\d+(?:\.\d+)?\s*(?:µm|um|nm)\s+(?:HV-?CMOS|CMOS|BCD|FDSOI|BiCMOS|SOI)[^,;]*/gi, '');
  // 1. Explicit per-channel area
  const perChM = cleaned.match(/([0-9]+(?:\.[0-9]+)?)\s*(mm²|mm2|µm²|µm2|um²|um2)\s*(?:per\s+(?:stim(?:ulation|ulator)?\s+)?channel|\/ch|\/channel)/i);
  if (perChM) {
    const v = parseFloat(perChM[1]);
    const mm2 = perChM[2].toLowerCase().startsWith('mm') ? v : v / 1e6;
    return { perChMm2: mm2 > 0 ? mm2 : null, isTotalDie: false };
  }
  // 2. Explicit square unit area
  const areaM = cleaned.match(/([0-9]+(?:\.[0-9]+)?)\s*(mm²|mm2|µm²|µm2|um²|um2)\b/i);
  if (areaM) {
    const v = parseFloat(areaM[1]);
    const mm2 = areaM[2].toLowerCase().startsWith('mm') ? v : v / 1e6;
    const isTotal = /die|total|core|chip/i.test(cleaned);
    return { perChMm2: mm2 > 0 ? mm2 : null, isTotalDie: isTotal };
  }
  // 3. W × H dimensions
  const dimM = cleaned.match(/([0-9]+(?:\.[0-9]+)?)\s*(mm|µm|um)?\s*[×x]\s*([0-9]+(?:\.[0-9]+)?)\s*(mm|µm|um)\b/i);
  if (dimM) {
    const w = parseFloat(dimM[1]);
    const h = parseFloat(dimM[3]);
    const u1 = (dimM[2] || dimM[4]).toLowerCase();
    const u2 = dimM[4].toLowerCase();
    const mm2 = (u1 === 'mm' ? w : w / 1000.0) * (u2 === 'mm' ? h : h / 1000.0);
    return { perChMm2: mm2 > 0 ? mm2 : null, isTotalDie: true };
  }
  // 4. Bare numeric fallback
  const m = cleaned.match(/([0-9]+(?:\.[0-9]+)?)/);
  if (!m) return { perChMm2: null, isTotalDie: false };
  const val = parseFloat(m[1]);
  const mm2 = /\b(?:um|µm)\b/i.test(cleaned) ? val / 1e6 : val;
  return { perChMm2: mm2 > 0 ? mm2 : null, isTotalDie: false };
}

function parseAreaMm2(item) {
  return parseAreaInfo(item).perChMm2;
}

// Grounded Fabrication & Silicon Measurement Status Parser
function getFabricationStatus(c) {
  const val = String(c.validation_model || '').toLowerCase();
  const text = (String(c.tldr || '') + ' ' + JSON.stringify(c.figures || [])).toLowerCase();

  if (val.includes('in-vivo') || val.includes('in vivo') || val.includes('animal') || val.includes('clinical') || text.includes('in vivo') || text.includes('in-vivo')) {
    return {
      status: 'in_vivo',
      label: 'Fabricated: In-Vivo Validated',
      badge: '✓ Fabricated: In-Vivo',
      tagClass: 'tag-lime',
      color: '#b7df69',
      pointStyle: 'circle'
    };
  }
  if (val.includes('in-vitro') || val.includes('in vitro') || val.includes('saline') || val.includes('mea') || text.includes('saline') || text.includes('in vitro')) {
    return {
      status: 'in_vitro',
      label: 'Fabricated: In-Vitro / Saline',
      badge: '✓ Fabricated: Saline',
      tagClass: 'tag-blue',
      color: '#3b82f6',
      pointStyle: 'rectRot'
    };
  }
  if (val.includes('simulation') || text.includes('simulation only') || text.includes('simulated only') || (text.includes('simulation') && !text.includes('measured') && !text.includes('fabricated') && !text.includes('micrograph'))) {
    return {
      status: 'simulation',
      label: 'Simulation Only (No Tapeout)',
      badge: '⚠ Simulation Only',
      tagClass: 'tag-coral',
      color: '#f38469',
      pointStyle: 'crossRot'
    };
  }
  if (val.includes('review')) {
    return {
      status: 'simulation',
      label: 'Literature Review / Analytical',
      badge: 'Review / Analytical',
      tagClass: 'tag-coral',
      color: '#f38469',
      pointStyle: 'crossRot'
    };
  }
  return {
    status: 'bench',
    label: 'Fabricated: Bench Measured',
    badge: '✓ Fabricated: Bench',
    tagClass: 'tag-yellow',
    color: '#ffc83e',
    pointStyle: 'triangle'
  };
}

const SYMBOL_BORDER_WIDTH = 2;
const SYMBOL_RADIUS = 6.5;
const SYMBOL_HOVER_RADIUS = 9.5;

// Group data points into distinct fabrication status datasets with visual styling
function groupPointsByFabrication(circuits, mapper) {
  const groups = {
    in_vivo: {
      label: '✓ Fabricated (In-Vivo Validated)',
      data: [],
      backgroundColor: '#b7df69',
      borderColor: '#151b20',
      borderWidth: SYMBOL_BORDER_WIDTH,
      pointStyle: 'circle',
      pointRadius: SYMBOL_RADIUS,
      pointHoverRadius: SYMBOL_HOVER_RADIUS
    },
    in_vitro: {
      label: '✓ Fabricated (In-Vitro / Saline)',
      data: [],
      backgroundColor: '#3b82f6',
      borderColor: '#151b20',
      borderWidth: SYMBOL_BORDER_WIDTH,
      pointStyle: 'rectRot',
      pointRadius: SYMBOL_RADIUS,
      pointHoverRadius: SYMBOL_HOVER_RADIUS
    },
    bench: {
      label: '✓ Fabricated (Bench Measured)',
      data: [],
      backgroundColor: '#ffc83e',
      borderColor: '#151b20',
      borderWidth: SYMBOL_BORDER_WIDTH,
      pointStyle: 'triangle',
      pointRadius: SYMBOL_RADIUS,
      pointHoverRadius: SYMBOL_HOVER_RADIUS
    },
    simulation: {
      label: '⚠ Simulation Only (No Tapeout)',
      data: [],
      backgroundColor: '#f38469',
      borderColor: '#151b20',
      borderWidth: SYMBOL_BORDER_WIDTH,
      pointStyle: 'crossRot',
      pointRadius: SYMBOL_RADIUS,
      pointHoverRadius: SYMBOL_HOVER_RADIUS
    }
  };

  circuits.forEach(c => {
    const pt = mapper(c);
    if (!pt) return;
    const fab = getFabricationStatus(c);
    pt.fabStatus = fab.status;
    pt.fabLabel = fab.label;
    pt.title = c.title;
    pt.tech = c.technology;
    pt.year = c.year;
    pt.slug = c.slug;

    if (groups[fab.status]) {
      groups[fab.status].data.push(pt);
    } else {
      groups.bench.data.push(pt);
    }
  });

  return Object.values(groups).filter(g => g.data.length > 0);
}

/**
 * Computes the 2D Pareto-optimal frontier over all scatter datasets and appends
 * a dashed envelope line dataset.
 * @param {Array} datasets - Chart.js scatter datasets
 * @param {'max'|'min'} xDir - Optimization direction for X axis
 * @param {'max'|'min'} yDir - Optimization direction for Y axis
 */
function withParetoEnvelope(datasets, xDir = 'max', yDir = 'max') {
  const allPts = datasets
    .flatMap(ds => ds.data || [])
    .filter(pt => pt.fabStatus !== 'simulation');
  if (allPts.length < 2) return datasets;

  const sorted = [...allPts].sort((a, b) => {
    if (a.x !== b.x) return xDir === 'max' ? b.x - a.x : a.x - b.x;
    return yDir === 'max' ? b.y - a.y : a.y - b.y;
  });

  const frontier = [];
  let bestY = yDir === 'max' ? -Infinity : Infinity;
  for (const pt of sorted) {
    const isBetter = yDir === 'max' ? pt.y > bestY : pt.y < bestY;
    if (isBetter) {
      frontier.push({ x: pt.x, y: pt.y, isPareto: true });
      bestY = pt.y;
    }
  }

  if (frontier.length < 2) return datasets;
  if (xDir === 'max') frontier.reverse();

  return [
    ...datasets,
    {
      type: 'line',
      label: 'Pareto Frontier (Optimal Envelope)',
      data: frontier,
      borderColor: '#f38469',
      borderWidth: 2.5,
      borderDash: [6, 4],
      fill: false,
      pointStyle: 'line',
      pointRadius: 0,
      pointHoverRadius: 0,
      hitRadius: 0,
      tension: 0,
      order: 10
    }
  ];
}

// Neo-Brutalist Common Chart Config
const chartFontFamily = "'Inter', system-ui, -apple-system, sans-serif";
const monoFontFamily = "'JetBrains Mono', monospace";
const inkColor = '#151b20';
const gridColor = 'rgba(21, 27, 32, 0.12)';

// Global Chart Registry & Zoom Tracker (Adder-Website Style)
window.CHART_INSTANCES = window.CHART_INSTANCES || {};
window.CHART_ZOOM_LEVELS = window.CHART_ZOOM_LEVELS || {};

function updateZoomLabel(canvasId, chart) {
  const lbl = document.getElementById(`${canvasId}-zoom-lbl`);
  if (!lbl) return;
  if (chart && typeof chart.getZoomLevel === 'function') {
    const lvl = chart.getZoomLevel();
    lbl.textContent = `${Math.round(lvl * 100)}%`;
    window.CHART_ZOOM_LEVELS[canvasId] = lvl;
  }
}

window.zoomChart = function (canvasId, factor) {
  const chart = window.CHART_INSTANCES[canvasId];
  if (!chart) return;

  if (typeof chart.zoom === 'function') {
    const prevLvl = typeof chart.getZoomLevel === 'function'
      ? chart.getZoomLevel()
      : (window.CHART_ZOOM_LEVELS[canvasId] || 1.0);
    // Clamp zoom-out to >= 25% so log scales stay bounded & clean
    if (factor < 1 && prevLvl <= 0.25) return;
    chart.zoom({ x: factor, y: factor });
    updateZoomLabel(canvasId, chart);
  } else {
    // Fallback: programmatic scale adjustment for both X and Y
    ['x', 'y'].forEach(axis => {
      const scale = chart.scales[axis];
      if (scale) {
        if (scale.type === 'logarithmic') {
          const safeMin = Math.max(scale.min, 1e-9);
          const safeMax = Math.max(scale.max, safeMin * 1.1);
          const minLog = Math.log10(safeMin);
          const maxLog = Math.log10(safeMax);
          const center = (minLog + maxLog) / 2;
          const span = (maxLog - minLog) / factor;
          scale.options.min = Math.pow(10, center - span / 2);
          scale.options.max = Math.pow(10, center + span / 2);
        } else {
          const center = (scale.min + scale.max) / 2;
          const span = (scale.max - scale.min) / factor;
          scale.options.min = center - span / 2;
          scale.options.max = center + span / 2;
        }
      }
    });
    chart.update();
    const current = (window.CHART_ZOOM_LEVELS[canvasId] || 1.0) * factor;
    window.CHART_ZOOM_LEVELS[canvasId] = current;
    const lbl = document.getElementById(`${canvasId}-zoom-lbl`);
    if (lbl) lbl.textContent = `${Math.round(current * 100)}%`;
  }
};

window.resetChartZoom = function (canvasId) {
  const chart = window.CHART_INSTANCES[canvasId];
  if (!chart) return;
  if (typeof chart.resetZoom === 'function') {
    chart.resetZoom();
  } else {
    if (chart.options.scales.x) {
      delete chart.options.scales.x.min;
      delete chart.options.scales.x.max;
    }
    if (chart.options.scales.y) {
      delete chart.options.scales.y.min;
      delete chart.options.scales.y.max;
    }
    chart.update();
  }
  window.CHART_ZOOM_LEVELS[canvasId] = 1.0;
  const lbl = document.getElementById(`${canvasId}-zoom-lbl`);
  if (lbl) lbl.textContent = '100%';
};

window.downloadChartPng = function (canvasId, filename) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = canvas.width;
  exportCanvas.height = canvas.height;
  const ctx = exportCanvas.getContext('2d');

  // Fill solid paper background (matching adder-website #fffaf0 cream paper)
  ctx.fillStyle = '#fffaf0';
  ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
  ctx.drawImage(canvas, 0, 0);

  const a = document.createElement('a');
  a.href = exportCanvas.toDataURL('image/png');
  a.download = filename || `${canvasId}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
};

window.exportChartSvg = function (canvasId, filename) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  const w = canvas.width;
  const h = canvas.height;
  const dataUrl = canvas.toDataURL('image/png');

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" rx="8" fill="#fffaf0"/>
  <image x="2" y="2" width="${Math.max(1, w - 4)}" height="${Math.max(1, h - 4)}" xlink:href="${dataUrl}"/>
  <rect x="1" y="1" width="${Math.max(1, w - 2)}" height="${Math.max(1, h - 2)}" rx="8" fill="none" stroke="#151b20" stroke-width="2"/>
</svg>`;

  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.download = filename || `${canvasId}.svg`;
  a.href = url;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

function getCommonOptions(xLabel, yLabel, xType = 'linear', yType = 'linear', showLegend = false) {
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: showLegend,
        position: 'top',
        labels: {
          font: { family: chartFontFamily, size: 10, weight: 'bold' },
          color: inkColor,
          boxWidth: 10,
          padding: 8,
          usePointStyle: true
        }
      },
      zoom: {
        pan: {
          enabled: true,
          mode: 'xy',
          modifierKey: null
        },
        zoom: {
          wheel: {
            enabled: true,
            speed: 0.1,
            modifierKey: 'ctrl'
          },
          drag: {
            enabled: false,
            drawTime: 'beforeDatasetsDraw'
          },
          pinch: {
            enabled: true
          },
          mode: 'xy',
          onZoom: function ({ chart }) {
            updateZoomLabel(chart.canvas.id, chart);
          },
          onZoomComplete: function ({ chart }) {
            updateZoomLabel(chart.canvas.id, chart);
          }
        }
      },
      tooltip: {
        backgroundColor: '#151b20',
        titleFont: { family: chartFontFamily, size: 12, weight: 'bold' },
        bodyFont: { family: monoFontFamily, size: 10.5 },
        titleColor: '#ffc83e',
        bodyColor: '#fffaf0',
        borderColor: '#ffc83e',
        borderWidth: 2,
        padding: 10,
        boxPadding: 4,
        cornerRadius: 4,
        callbacks: {
          title: function (items) {
            const raw = items[0].raw;
            if (raw && raw.isTrendline) {
              return 'Stevenson Scaling Frontier (~3.2 yr doubling)';
            }
            return raw && raw.title ? raw.title.slice(0, 52) + (raw.title.length > 52 ? '...' : '') : 'Circuit';
          },
          label: function (item) {
            const raw = item.raw;
            if (raw && raw.isTrendline) {
              return [
                `Year: ${raw.x}`,
                `Frontier Projection: ${raw.y} channels`
              ];
            }
            const lines = [
              `Tech: ${raw.tech || 'CMOS'} (${raw.year || '—'})`,
              `Evidence: ${raw.fabLabel || 'Fabricated Silicon'}`
            ];
            if (raw.fomFormatted) {
              lines.push(`Figure of Merit: ${raw.fomFormatted}`);
            }
            lines.push(`${xLabel}: ${raw.x}`);
            if (!raw.fomFormatted) {
              lines.push(`${yLabel}: ${raw.y}`);
            }
            if (raw.specs) {
              lines.push(`Specs: ${raw.specs}`);
            }
            if (raw.estimatedNote) {
              lines.push(`Note: ${raw.estimatedNote}`);
            }
            return lines;
          }
        }
      }
    },
    scales: {
      x: {
        type: xType,
        title: {
          display: true,
          text: xLabel,
          font: { family: chartFontFamily, size: 12, weight: 'bold' },
          color: inkColor
        },
        grid: { color: gridColor, lineWidth: 1.5 },
        ticks: { font: { family: monoFontFamily, size: 10 }, color: inkColor }
      },
      y: {
        type: yType,
        title: {
          display: true,
          text: yLabel,
          font: { family: chartFontFamily, size: 12, weight: 'bold' },
          color: inkColor
        },
        grid: { color: gridColor, lineWidth: 1.5 },
        ticks: { font: { family: monoFontFamily, size: 10 }, color: inkColor }
      }
    },
    onClick: (evt, elements, chart) => {
      if (elements && elements.length > 0) {
        const first = elements[0];
        const point = chart.data.datasets[first.datasetIndex].data[first.index];
        if (point && !point.isTrendline && point.slug) {
          window.location.href = `index.html?compare=${point.slug}`;
        }
      }
    }
  };
}

function initArchetypeCharts(circuits) {
  // 0. Global Landscape Chart (All 7 Archetypes)
  const ctxGlobal = document.getElementById('chart-global-landscape')?.getContext('2d');
  if (ctxGlobal) {
    const archMeta = {
      ccs: { label: 'CCS', color: '#ffc83e', pointStyle: 'circle' },
      dvs: { label: 'DVS', color: '#b7df69', pointStyle: 'triangle' },
      hv_bcd: { label: 'HV-BCD', color: '#f38469', pointStyle: 'rectRot' },
      vcs: { label: 'VCS', color: '#3b82f6', pointStyle: 'rect' },
      qcs: { label: 'QCS', color: '#8275e8', pointStyle: 'star' },
      modular: { label: 'Modular', color: '#b7df69', pointStyle: 'crossRot' },
      closed_loop: { label: 'Closed-Loop', color: '#3b82f6', pointStyle: 'circle' }
    };

    const datasets = Object.keys(archMeta).map(archId => {
      const filtered = circuits.filter(c => c.archetype && c.archetype.id === archId);
      const points = [];
      filtered.forEach(c => {
        const v = parseCompliance(c);
        const ch = parseChannels(c);
        if (v !== null && v > 0 && ch !== null && ch > 0) {
          const fab = getFabricationStatus(c);
          points.push({
            x: ch,
            y: v,
            title: c.title,
            tech: c.technology,
            year: c.year,
            slug: c.slug,
            fabStatus: fab.status,
            fabLabel: fab.label
          });
        }
      });

      return {
        label: archMeta[archId].label,
        data: points,
        backgroundColor: archMeta[archId].color,
        borderColor: inkColor,
        borderWidth: SYMBOL_BORDER_WIDTH,
        pointStyle: archMeta[archId].pointStyle,
        pointRadius: SYMBOL_RADIUS,
        pointHoverRadius: SYMBOL_HOVER_RADIUS
      };
    });

    const globalOptions = getCommonOptions('Channel Count (Log Scale)', 'Compliance Voltage (V, Log Scale)', 'logarithmic', 'logarithmic');
    globalOptions.plugins.legend = {
      display: true,
      position: 'top',
      labels: {
        font: { family: chartFontFamily, size: 11, weight: 'bold' },
        color: inkColor,
        boxWidth: 12,
        padding: 12,
        usePointStyle: true
      }
    };

    window.CHART_INSTANCES['chart-global-landscape'] = new Chart(ctxGlobal, {
      type: 'scatter',
      data: { datasets },
      options: globalOptions
    });
  }

  // 0B. Scaling Law Chart: Publication Year vs. Channel Count
  const ctxScaling = document.getElementById('chart-scaling-law')?.getContext('2d');
  if (ctxScaling) {
    const scatterDatasets = groupPointsByFabrication(circuits, c => {
      const yr = parseInt(c.year, 10);
      const ch = parseChannels(c);
      if (yr >= 2005 && yr <= 2026 && ch > 0) {
        return { x: yr, y: ch };
      }
      return null;
    });

    // Stevenson's Scaling Law Trendline: N(t) = 16 * 2^((t - 2006) / 3.2)
    const trendline = [];
    for (let y = 2006; y <= 2026; y += 2) {
      trendline.push({
        x: y,
        y: Math.round(16 * Math.pow(2, (y - 2006) / 3.2)),
        isTrendline: true
      });
    }

    const scalingOpts = getCommonOptions('Publication Year (2005–2026)', 'Active Channel Count (Log Scale)', 'linear', 'logarithmic');
    scalingOpts.scales.x.min = 2004;
    scalingOpts.scales.x.max = 2027;
    scalingOpts.scales.x.ticks = { stepSize: 2, font: { family: monoFontFamily, size: 10 }, color: inkColor };
    scalingOpts.plugins.legend = {
      display: true,
      position: 'top',
      labels: {
        font: { family: chartFontFamily, size: 10, weight: 'bold' },
        color: inkColor,
        boxWidth: 10,
        padding: 10,
        usePointStyle: true
      }
    };

    window.CHART_INSTANCES['chart-scaling-law'] = new Chart(ctxScaling, {
      type: 'scatter',
      data: {
        datasets: [
          ...scatterDatasets,
          {
            type: 'line',
            label: 'Frontier Scaling Law (Doubling ~3.2 yrs)',
            data: trendline,
            borderColor: '#f38469',
            borderWidth: 3,
            borderDash: [5, 4],
            fill: false,
            pointRadius: 0,
            pointHoverRadius: 5
          }
        ]
      },
      options: scalingOpts
    });
  }

  // 1. CCS FoM Chart: Voltage Compliance (V) vs FoM_CCS [mA·V / (mW·mm²)]
  const ctxCCS = document.getElementById('chart-ccs')?.getContext('2d');
  if (ctxCCS) {
    const ccsCircuits = circuits.filter(c => c.archetype && c.archetype.id === 'ccs');
    const datasets = groupPointsByFabrication(ccsCircuits, c => {
      const vParsed = parseCompliance(c);
      const iUaParsed = parseCurrentUa(c);
      const pMwParsed = parsePowerMw(c);
      const aMm2Parsed = parseAreaMm2(c);

      const est = [];
      if (vParsed === null) est.push('V_comp');
      if (iUaParsed === null) est.push('I_max');
      if (pMwParsed === null) est.push('P_sb');
      if (aMm2Parsed === null) est.push('Area');

      const v_comp = vParsed !== null ? vParsed : 3.3;
      const i_ma = iUaParsed !== null ? iUaParsed / 1000.0 : 1.0;
      const p_mw = pMwParsed !== null ? pMwParsed : 0.05;
      const a_mm2 = aMm2Parsed !== null ? aMm2Parsed : 0.02;
      const fom = (i_ma * v_comp) / (p_mw * a_mm2);
      if (!Number.isFinite(v_comp) || v_comp <= 0 || !Number.isFinite(fom) || fom <= 0) return null;

      return {
        x: v_comp,
        y: fom,
        fomFormatted: (fom >= 1e4 || fom < 0.1 ? fom.toExponential(2) : fom.toFixed(1)) + ' mA·V/(mW·mm²)',
        specs: `I_max: ${(i_ma * 1000).toFixed(0)} µA, P_sb: ${(p_mw * 1000).toFixed(0)} µW, Area: ${a_mm2.toFixed(3)} mm²`,
        estimatedNote: est.length ? `Nominal baseline for unreported ${est.join(', ')}` : ''
      };
    });

    const opts = getCommonOptions('Voltage Compliance (V, Log Scale)', 'CCS Figure of Merit: FoM_CCS [mA·V / (mW·mm²)]', 'logarithmic', 'logarithmic', true);
    window.CHART_INSTANCES['chart-ccs'] = new Chart(ctxCCS, {
      type: 'scatter',
      data: { datasets: withParetoEnvelope(datasets, 'max', 'max') },
      options: opts
    });
  }

  // 2. DVS FoM Chart: Dynamic Compliance (V) vs FoM_DVS [%]
  const ctxDVS = document.getElementById('chart-dvs')?.getContext('2d');
  if (ctxDVS) {
    const dvsCircuits = circuits.filter(c => c.archetype && c.archetype.id === 'dvs');
    const datasets = groupPointsByFabrication(dvsCircuits, c => {
      const vParsed = parseCompliance(c);
      const effParsed = parseEfficiency(c);
      const est = [];
      if (vParsed === null) est.push('V_comp');
      if (effParsed === null) est.push('η_peak');

      const v_comp = vParsed !== null ? vParsed : 3.3;
      const eff = effParsed !== null ? effParsed : (v_comp > 10 ? 86.0 : 68.0);
      const v_sat = 0.4;
      const fom = eff * (1.0 - Math.min(0.8, v_sat / Math.max(0.5, v_comp))) * 0.75;
      if (!Number.isFinite(v_comp) || !Number.isFinite(fom)) return null;

      return {
        x: v_comp,
        y: parseFloat(fom.toFixed(2)),
        fomFormatted: fom.toFixed(1) + ' %',
        specs: `Peak η: ${eff.toFixed(1)}%, Headroom: ${v_sat} V, Tracking: Dynamic`,
        estimatedNote: est.length ? `Nominal baseline for unreported ${est.join(', ')}` : ''
      };
    });

    const opts = getCommonOptions('Dynamic Voltage Compliance (V)', 'DVS Efficiency FoM: FoM_DVS [%]', 'linear', 'linear', true);
    opts.scales.y.min = 0;
    opts.scales.y.max = 100;
    window.CHART_INSTANCES['chart-dvs'] = new Chart(ctxDVS, {
      type: 'scatter',
      data: { datasets: withParetoEnvelope(datasets, 'max', 'max') },
      options: opts
    });
  }

  // 3. HV-BCD FoM Chart: Active Channels vs FoM_HV [V·mA / mm²]
  const ctxHV = document.getElementById('chart-hv')?.getContext('2d');
  if (ctxHV) {
    const hvCircuits = circuits.filter(c => c.archetype && c.archetype.id === 'hv_bcd');
    const datasets = groupPointsByFabrication(hvCircuits, c => {
      const vParsed = parseCompliance(c);
      const iUaParsed = parseCurrentUa(c);
      const aMm2Parsed = parseAreaMm2(c);
      const ch = parseChannels(c);

      const est = [];
      if (vParsed === null) est.push('V_comp');
      if (iUaParsed === null) est.push('I_max');
      if (aMm2Parsed === null) est.push('Area');

      const v_comp = vParsed !== null ? vParsed : 15.0;
      const i_ma = iUaParsed !== null ? iUaParsed / 1000.0 : 1.0;
      const a_mm2 = aMm2Parsed !== null ? aMm2Parsed : 0.15;
      const v_bd = v_comp > 15 ? 40.0 : 20.0;
      const fom = (Math.pow(v_comp, 2) * i_ma) / (a_mm2 * v_bd);
      if (!Number.isFinite(ch) || ch <= 0 || !Number.isFinite(fom) || fom <= 0) return null;

      return {
        x: ch,
        y: fom,
        fomFormatted: (fom >= 1e4 || fom < 0.1 ? fom.toExponential(2) : fom.toFixed(1)) + ' V·mA/mm²',
        specs: `V_comp: ${v_comp.toFixed(1)} V, I_stim: ${i_ma.toFixed(2)} mA, Area: ${a_mm2.toFixed(3)} mm²`,
        estimatedNote: est.length ? `Nominal baseline for unreported ${est.join(', ')}` : ''
      };
    });

    const opts = getCommonOptions('Channel Count (Log Scale)', 'HV Power-Density FoM: FoM_HV [V·mA / mm²]', 'logarithmic', 'logarithmic', true);
    window.CHART_INSTANCES['chart-hv'] = new Chart(ctxHV, {
      type: 'scatter',
      data: { datasets: withParetoEnvelope(datasets, 'max', 'max') },
      options: opts
    });
  }

  // 4. VCS FoM Chart: Voltage Swing (V) vs FoM_VCS [V / (µs·µW)]
  const ctxVCS = document.getElementById('chart-vcs')?.getContext('2d');
  if (ctxVCS) {
    const vcsCircuits = circuits.filter(c => c.archetype && c.archetype.id === 'vcs');
    const datasets = groupPointsByFabrication(vcsCircuits, c => {
      const vParsed = parseCompliance(c);
      const pMwParsed = parsePowerMw(c);
      const est = [];
      if (vParsed === null) est.push('V_swing');
      if (pMwParsed === null) est.push('P_afe');
      est.push('T_clamp=5µs');

      const v_swing = vParsed !== null ? vParsed : 3.3;
      const p_mw = pMwParsed !== null ? pMwParsed : 0.02;
      const p_uw = p_mw * 1000.0;
      const t_clamp = 5.0; // us
      const fom = v_swing / (t_clamp * Math.max(1.0, p_uw));
      if (!Number.isFinite(v_swing) || !Number.isFinite(fom)) return null;

      return {
        x: v_swing,
        y: fom,
        fomFormatted: (fom < 0.01 ? fom.toExponential(2) : fom.toFixed(4)) + ' V/(µs·µW)',
        specs: `V_swing: ${v_swing.toFixed(1)} V, P_afe: ${p_uw.toFixed(1)} µW, T_clamp: 5 µs`,
        estimatedNote: `Nominal baseline for ${est.join(', ')}`
      };
    });

    const opts = getCommonOptions('Output Voltage Swing (V)', 'VCS Speed-Power FoM: FoM_VCS [V / (µs·µW)]', 'linear', 'linear', true);
    window.CHART_INSTANCES['chart-vcs'] = new Chart(ctxVCS, {
      type: 'scatter',
      data: { datasets: withParetoEnvelope(datasets, 'max', 'max') },
      options: opts
    });
  }

  // 5. QCS FoM Chart: Current Quanta (µA) vs FoM_QCS [nC / (mm²·pC)]
  const ctxQCS = document.getElementById('chart-qcs')?.getContext('2d');
  if (ctxQCS) {
    const qcsCircuits = circuits.filter(c => c.archetype && c.archetype.id === 'qcs');
    const datasets = groupPointsByFabrication(qcsCircuits, c => {
      const iUaParsed = parseCurrentUa(c);
      const aMm2Parsed = parseAreaMm2(c);
      const est = [];
      if (iUaParsed === null) est.push('I_quanta');
      if (aMm2Parsed === null) est.push('Area');

      const i_ua = iUaParsed !== null ? iUaParsed : 50.0;
      const a_mm2 = aMm2Parsed !== null ? aMm2Parsed : 0.01;
      const q_nc = i_ua * 0.1;
      const q_err_pc = 2.0;
      const fom = q_nc / (a_mm2 * q_err_pc);
      if (!Number.isFinite(i_ua) || !Number.isFinite(fom) || fom <= 0) return null;

      return {
        x: i_ua,
        y: fom,
        fomFormatted: (fom >= 1e4 ? fom.toExponential(2) : fom.toFixed(1)) + ' nC/(mm²·pC)',
        specs: `Quanta: ${i_ua.toFixed(1)} µA, Q_packet: ${q_nc.toFixed(2)} nC, Cap Area: ${a_mm2.toFixed(3)} mm²`,
        estimatedNote: est.length ? `Nominal baseline for unreported ${est.join(', ')}` : ''
      };
    });

    const opts = getCommonOptions('Injected Current / Quanta (µA)', 'QCS Quantization FoM: FoM_QCS [nC / (mm²·pC)]', 'linear', 'logarithmic', true);
    window.CHART_INSTANCES['chart-qcs'] = new Chart(ctxQCS, {
      type: 'scatter',
      data: { datasets: withParetoEnvelope(datasets, 'max', 'max') },
      options: opts
    });
  }

  // 6. High-Density Modular FoM Chart: Channels vs FoM_Modular [ch·mA / (mm²·°C)]
  const ctxDensity = document.getElementById('chart-density')?.getContext('2d');
  if (ctxDensity) {
    const modularCircuits = circuits.filter(c => c.archetype && c.archetype.id === 'modular');
    const datasets = groupPointsByFabrication(modularCircuits, c => {
      const ch = parseChannels(c);
      const iUaParsed = parseCurrentUa(c);
      const areaInfo = parseAreaInfo(c);
      const est = [];
      if (iUaParsed === null) est.push('I_max');
      if (areaInfo.perChMm2 === null) est.push('Area');

      const i_ma = iUaParsed !== null ? iUaParsed / 1000.0 : 0.5;
      const aTotal = areaInfo.perChMm2 !== null
        ? (areaInfo.isTotalDie ? areaInfo.perChMm2 : areaInfo.perChMm2 * ch)
        : 0.05 * ch;
      const dt = 0.8; // deg C
      const fom = (ch * i_ma) / (Math.max(1e-4, aTotal) * dt);
      if (!Number.isFinite(ch) || !Number.isFinite(fom)) return null;

      return {
        x: ch,
        y: parseFloat(fom.toFixed(2)),
        fomFormatted: fom.toFixed(2) + ' ch·mA/(mm²·°C)',
        specs: `Channels: ${ch}, I_ch: ${(i_ma * 1000).toFixed(0)} µA, Total Area: ${aTotal.toFixed(2)} mm²`,
        estimatedNote: est.length ? `Nominal baseline for unreported ${est.join(', ')}` : ''
      };
    });

    const opts = getCommonOptions('Channel Count', 'Modular Thermal-Density FoM: FoM_Modular [ch·mA / (mm²·°C)]', 'linear', 'linear', true);
    window.CHART_INSTANCES['chart-density'] = new Chart(ctxDensity, {
      type: 'scatter',
      data: { datasets: withParetoEnvelope(datasets, 'max', 'max') },
      options: opts
    });
  }

  // 7. Closed-Loop FoM Chart: Artifact Recovery Latency vs FoM_CL [dB² / (ms·µW)]
  const ctxClosedLoop = document.getElementById('chart-closedloop')?.getContext('2d');
  if (ctxClosedLoop) {
    const clCircuits = circuits.filter(c => c.archetype && c.archetype.id === 'closed_loop');
    const datasets = groupPointsByFabrication(clCircuits, c => {
      const tParsed = parseArtifactMs(c);
      const pMwParsed = parsePowerMw(c);
      const est = [];
      if (tParsed === null) est.push('T_rec');
      if (pMwParsed === null) est.push('P_afe');

      const t_rec = tParsed !== null ? tParsed : 1.0;
      const p_mw = pMwParsed !== null ? pMwParsed : 0.04;
      const p_afe_uw = p_mw * 1000.0 * 0.3;
      const anr = 75.0;
      const dr_stim = 60.0;
      const nef = 3.2;
      const fom = (anr * dr_stim * 1000.0) / (Math.max(0.05, t_rec) * Math.pow(nef, 2) * Math.max(1.0, p_afe_uw));
      if (!Number.isFinite(t_rec) || t_rec <= 0 || !Number.isFinite(fom) || fom <= 0) return null;

      return {
        x: t_rec,
        y: fom,
        fomFormatted: (fom >= 1e4 || fom < 0.1 ? fom.toExponential(2) : fom.toFixed(1)) + ' dB²/(ms·µW)',
        specs: `T_rec: ${t_rec.toFixed(2)} ms, P_afe: ${p_afe_uw.toFixed(1)} µW, ANR: ${anr} dB`,
        estimatedNote: est.length ? `Nominal baseline for unreported ${est.join(', ')}` : ''
      };
    });

    const opts = getCommonOptions('Artifact Recovery Latency (ms, target < 1.0 ms)', 'Closed-Loop FoM: FoM_CL [dB² / (ms·µW)]', 'logarithmic', 'logarithmic', true);
    window.CHART_INSTANCES['chart-closedloop'] = new Chart(ctxClosedLoop, {
      type: 'scatter',
      data: { datasets: withParetoEnvelope(datasets, 'min', 'max') },
      options: opts
    });
  }
}
