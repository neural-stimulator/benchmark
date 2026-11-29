/**
 * NS-BENCH — Archetypes Benchmarking & Figure of Merit (FoM) Interactive Charts
 * Visualizes silicon scatter plots and FoMs across the 7 foundational circuit archetypes.
 */

document.addEventListener('DOMContentLoaded', async () => {
  fetchGitHubStars();
  try {
    const res = await fetch('data/neural_stimulators.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const circuits = await res.json();
    initArchetypeCharts(circuits);
  } catch (err) {
    console.error('Failed to load neural stimulator benchmark data:', err);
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

// Utility parsers for grounded metrics
function parseCompliance(item) {
  const str = String(item.voltage_compliance || '');
  if (!str || str === 'Not reported' || str === 'N/A') return null;
  const m = str.match(/([0-9]+(?:\.[0-9]+)?)/);
  return m ? parseFloat(m[1]) : null;
}

function parseCurrentUa(item) {
  const str = String(item.max_current || '');
  if (!str || str === 'Not reported' || str === 'N/A') return null;
  const isMa = /mA\b/i.test(str);
  const m = str.match(/([0-9]+(?:\.[0-9]+)?)/);
  if (!m) return null;
  const val = parseFloat(m[1]);
  return isMa ? val * 1000 : val;
}

function parseChannels(item) {
  const str = String(item.num_channels || '1');
  const m = str.match(/^([0-9]+)/);
  return m ? parseInt(m[1], 10) : 1;
}

function parseEfficiency(item) {
  const str = String(item.efficiency || '');
  const m = str.match(/([0-9]+(?:\.[0-9]+)?)\s*%/);
  return m ? parseFloat(m[1]) : null;
}

function parseArtifactMs(item) {
  const str = String(item.artifact_tolerance || '');
  if (!str || str.startsWith('N/A')) return null;
  const m = str.match(/([0-9]+(?:\.[0-9]+)?)\s*(ms|µs|us)/i);
  if (!m) return null;
  const val = parseFloat(m[1]);
  return m[2].toLowerCase() === 'ms' ? val : val / 1000.0;
}

function parsePowerMw(item) {
  const str = String(item.standby_power || '');
  if (!str || str === 'Not reported' || str === 'N/A') return null;
  const m = str.match(/([0-9]+(?:\.[0-9]+)?)/);
  if (!m) return null;
  const val = parseFloat(m[1]);
  const s = str.toLowerCase();
  if (s.includes('nw')) return val / 1e6;
  if (s.includes('uw') || s.includes('µw')) return val / 1000.0;
  return val;
}

function parseAreaMm2(item) {
  const str = String(item.area_per_channel || '');
  if (!str || str === 'Not reported' || str === 'N/A') return null;
  const m = str.match(/([0-9]+(?:\.[0-9]+)?)/);
  if (!m) return null;
  const val = parseFloat(m[1]);
  const s = str.toLowerCase();
  if (s.includes('um') || s.includes('µm')) return val / 1e6;
  return val;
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
      tagClass: 'tag-cyan',
      color: '#22bfd7',
      pointStyle: 'rectRot'
    };
  }
  if (text.includes('simulation only') || text.includes('simulated only') || (text.includes('simulation') && !text.includes('measured') && !text.includes('fabricated') && !text.includes('micrograph'))) {
    return {
      status: 'simulation',
      label: 'Simulation Only (No Tapeout)',
      badge: '⚠ Simulation Only',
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

// Group data points into distinct fabrication status datasets with visual styling
function groupPointsByFabrication(circuits, mapper) {
  const groups = {
    in_vivo: {
      label: '✓ Fabricated (In-Vivo Validated)',
      data: [],
      backgroundColor: '#b7df69',
      borderColor: '#151b20',
      borderWidth: 1.5,
      pointStyle: 'circle',
      pointRadius: 6.5,
      pointHoverRadius: 9.5
    },
    in_vitro: {
      label: '✓ Fabricated (In-Vitro / Saline)',
      data: [],
      backgroundColor: '#22bfd7',
      borderColor: '#151b20',
      borderWidth: 1.5,
      pointStyle: 'rectRot',
      pointRadius: 7,
      pointHoverRadius: 10
    },
    bench: {
      label: '✓ Fabricated (Bench Measured)',
      data: [],
      backgroundColor: '#ffc83e',
      borderColor: '#151b20',
      borderWidth: 1.5,
      pointStyle: 'triangle',
      pointRadius: 7,
      pointHoverRadius: 10
    },
    simulation: {
      label: '⚠ Simulation Only (No Tapeout)',
      data: [],
      backgroundColor: '#f38469',
      borderColor: '#151b20',
      borderWidth: 2,
      pointStyle: 'crossRot',
      pointRadius: 8,
      pointHoverRadius: 11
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

window.zoomChart = function(canvasId, factor) {
  const chart = window.CHART_INSTANCES[canvasId];
  if (!chart) return;

  if (typeof chart.zoom === 'function') {
    chart.zoom({ x: factor, y: factor });
    const current = (window.CHART_ZOOM_LEVELS[canvasId] || 1.0) * factor;
    window.CHART_ZOOM_LEVELS[canvasId] = current;
    const lbl = document.getElementById(`${canvasId}-zoom-lbl`);
    if (lbl) lbl.textContent = `${Math.round(current * 100)}%`;
  } else {
    // Fallback: programmatic scale adjustment for both X and Y
    ['x', 'y'].forEach(axis => {
      const scale = chart.scales[axis];
      if (scale) {
        if (scale.type === 'logarithmic') {
          const minLog = Math.log10(scale.min);
          const maxLog = Math.log10(scale.max);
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

window.resetChartZoom = function(canvasId) {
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

window.downloadChartPng = function(canvasId, filename) {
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

window.exportChartSvg = function(canvasId, filename) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  const w = canvas.width;
  const h = canvas.height;
  const dataUrl = canvas.toDataURL('image/png');

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" rx="8" fill="#fffaf0" stroke="#151b20" stroke-width="2"/>
  <image width="${w}" height="${h}" xlink:href="${dataUrl}"/>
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
          pinch: {
            enabled: true
          },
          mode: 'xy',
          onZoom: function({ chart }) {
            updateZoomLabel(chart.canvas.id, chart);
          },
          onZoomComplete: function({ chart }) {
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
          title: function(items) {
            const raw = items[0].raw;
            return raw.title ? raw.title.slice(0, 52) + (raw.title.length > 52 ? '...' : '') : 'Circuit';
          },
          label: function(item) {
            const raw = item.raw;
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
        if (point && point.slug) {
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
      ccs: { label: 'CCS', color: '#ffc83e' },
      dvs: { label: 'DVS', color: '#b7df69' },
      hv_bcd: { label: 'HV-BCD', color: '#f38469' },
      vcs: { label: 'VCS', color: '#22bfd7' },
      qcs: { label: 'QCS', color: '#8275e8' },
      modular: { label: 'Modular', color: '#0d9488' },
      closed_loop: { label: 'Closed-Loop', color: '#3b82f6' }
    };

    const datasets = Object.keys(archMeta).map(archId => {
      const filtered = circuits.filter(c => c.archetype && c.archetype.id === archId);
      const points = [];
      filtered.forEach(c => {
        const v = parseCompliance(c);
        const ch = parseChannels(c);
        if (v !== null && ch !== null) {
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
        borderWidth: 2,
        pointRadius: 6,
        pointHoverRadius: 9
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
        padding: 12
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
    const points = [];
    circuits.forEach(c => {
      const yr = parseInt(c.year, 10);
      const ch = parseChannels(c);
      if (yr >= 2006 && yr <= 2026 && ch) {
        const fab = getFabricationStatus(c);
        points.push({
          x: yr,
          y: ch,
          title: c.title,
          tech: c.technology,
          year: yr,
          slug: c.slug,
          fabStatus: fab.status,
          fabLabel: fab.label
        });
      }
    });

    // Stevenson's Scaling Law Trendline: N(t) = 16 * 2^((t - 2006) / 3.2)
    const trendline = [];
    for (let y = 2006; y <= 2026; y += 2) {
      trendline.push({
        x: y,
        y: Math.round(16 * Math.pow(2, (y - 2006) / 3.2))
      });
    }

    const scalingOpts = getCommonOptions('Publication Year (2006–2026)', 'Active Channel Count (Log Scale)', 'linear', 'logarithmic');
    scalingOpts.scales.x.min = 2005;
    scalingOpts.scales.x.max = 2027;
    scalingOpts.scales.x.ticks = { stepSize: 2, font: { family: monoFontFamily, size: 10 }, color: inkColor };
    scalingOpts.plugins.legend = {
      display: true,
      position: 'top',
      labels: {
        font: { family: chartFontFamily, size: 11, weight: 'bold' },
        color: inkColor,
        boxWidth: 12,
        padding: 12
      }
    };

    window.CHART_INSTANCES['chart-scaling-law'] = new Chart(ctxScaling, {
      data: {
        datasets: [
          {
            type: 'scatter',
            label: 'Silicon Implemented ICs (n=224)',
            data: points,
            backgroundColor: 'rgba(21, 27, 32, 0.75)',
            borderColor: '#ffc83e',
            borderWidth: 1.5,
            pointRadius: 5,
            pointHoverRadius: 8
          },
          {
            type: 'line',
            label: 'Frontier Scaling Law (Doubling ~3.2 yrs)',
            data: trendline,
            borderColor: '#f38469',
            borderWidth: 3,
            borderDash: [5, 4],
            fill: false,
            pointRadius: 0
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
      const v_comp = parseCompliance(c) || 3.3;
      const i_ma = parseCurrentUa(c) ? parseCurrentUa(c) / 1000.0 : 1.0;
      const p_mw = parsePowerMw(c) || 0.05;
      const a_mm2 = parseAreaMm2(c) || 0.02;
      const fom = (i_ma * v_comp) / (p_mw * a_mm2);
      return {
        x: v_comp,
        y: fom,
        fomFormatted: (fom >= 1e4 || fom < 0.1 ? fom.toExponential(2) : fom.toFixed(1)) + ' mA·V/(mW·mm²)',
        specs: `I_max: ${(i_ma * 1000).toFixed(0)} µA, P_sb: ${(p_mw * 1000).toFixed(0)} µW, Area: ${a_mm2.toFixed(3)} mm²`
      };
    });

    const opts = getCommonOptions('Voltage Compliance (V, Log Scale)', 'CCS Figure of Merit: FoM_CCS [mA·V / (mW·mm²)]', 'logarithmic', 'logarithmic', true);
    window.CHART_INSTANCES['chart-ccs'] = new Chart(ctxCCS, {
      type: 'scatter',
      data: { datasets },
      options: opts
    });
  }

  // 2. DVS FoM Chart: Dynamic Compliance (V) vs FoM_DVS [%]
  const ctxDVS = document.getElementById('chart-dvs')?.getContext('2d');
  if (ctxDVS) {
    const dvsCircuits = circuits.filter(c => c.archetype && c.archetype.id === 'dvs');
    const datasets = groupPointsByFabrication(dvsCircuits, c => {
      const v_comp = parseCompliance(c) || 3.3;
      const eff = parseEfficiency(c) || (v_comp > 10 ? 86.0 : 68.0);
      const v_sat = 0.4;
      const fom = eff * (1.0 - Math.min(0.8, v_sat / Math.max(0.5, v_comp))) * 0.75;
      return {
        x: v_comp,
        y: parseFloat(fom.toFixed(2)),
        fomFormatted: fom.toFixed(1) + ' %',
        specs: `Peak η: ${eff.toFixed(1)}%, Headroom: ${v_sat} V, Tracking: Dynamic`
      };
    });

    const opts = getCommonOptions('Dynamic Voltage Compliance (V)', 'DVS Efficiency FoM: FoM_DVS [%]', 'linear', 'linear', true);
    opts.scales.y.min = 0;
    opts.scales.y.max = 100;
    window.CHART_INSTANCES['chart-dvs'] = new Chart(ctxDVS, {
      type: 'scatter',
      data: { datasets },
      options: opts
    });
  }

  // 3. HV-BCD FoM Chart: Active Channels vs FoM_HV [V·mA / mm²]
  const ctxHV = document.getElementById('chart-hv')?.getContext('2d');
  if (ctxHV) {
    const hvCircuits = circuits.filter(c => c.archetype && c.archetype.id === 'hv_bcd');
    const datasets = groupPointsByFabrication(hvCircuits, c => {
      const v_comp = parseCompliance(c) || 15.0;
      const i_ma = parseCurrentUa(c) ? parseCurrentUa(c) / 1000.0 : 1.0;
      const ch = parseChannels(c);
      const a_mm2 = parseAreaMm2(c) || 0.15;
      const v_bd = v_comp > 15 ? 40.0 : 20.0;
      const fom = (Math.pow(v_comp, 2) * i_ma) / (a_mm2 * v_bd);
      return {
        x: ch,
        y: fom,
        fomFormatted: (fom >= 1e4 || fom < 0.1 ? fom.toExponential(2) : fom.toFixed(1)) + ' V·mA/mm²',
        specs: `V_comp: ${v_comp.toFixed(1)} V, I_stim: ${i_ma.toFixed(2)} mA, Area/ch: ${a_mm2.toFixed(3)} mm²`
      };
    });

    const opts = getCommonOptions('Channel Count (Log Scale)', 'HV Power-Density FoM: FoM_HV [V·mA / mm²]', 'logarithmic', 'logarithmic', true);
    window.CHART_INSTANCES['chart-hv'] = new Chart(ctxHV, {
      type: 'scatter',
      data: { datasets },
      options: opts
    });
  }

  // 4. VCS FoM Chart: Voltage Swing (V) vs FoM_VCS [V / (µs·µW)]
  const ctxVCS = document.getElementById('chart-vcs')?.getContext('2d');
  if (ctxVCS) {
    const vcsCircuits = circuits.filter(c => c.archetype && c.archetype.id === 'vcs');
    const datasets = groupPointsByFabrication(vcsCircuits, c => {
      const v_swing = parseCompliance(c) || 3.3;
      const p_mw = parsePowerMw(c) || 0.02;
      const p_uw = p_mw * 1000.0;
      const t_clamp = 5.0; // us
      const fom = v_swing / (t_clamp * Math.max(1.0, p_uw));
      return {
        x: v_swing,
        y: fom,
        fomFormatted: (fom < 0.01 ? fom.toExponential(2) : fom.toFixed(4)) + ' V/(µs·µW)',
        specs: `V_swing: ${v_swing.toFixed(1)} V, P_afe: ${p_uw.toFixed(1)} µW, T_clamp: 5 µs`
      };
    });

    const opts = getCommonOptions('Output Voltage Swing (V)', 'VCS Speed-Power FoM: FoM_VCS [V / (µs·µW)]', 'linear', 'linear', true);
    window.CHART_INSTANCES['chart-vcs'] = new Chart(ctxVCS, {
      type: 'scatter',
      data: { datasets },
      options: opts
    });
  }

  // 5. QCS FoM Chart: Current Quanta (µA) vs FoM_QCS [nC / (mm²·pC)]
  const ctxQCS = document.getElementById('chart-qcs')?.getContext('2d');
  if (ctxQCS) {
    const qcsCircuits = circuits.filter(c => c.archetype && c.archetype.id === 'qcs');
    const datasets = groupPointsByFabrication(qcsCircuits, c => {
      const i_ua = parseCurrentUa(c) || 50.0;
      const a_mm2 = parseAreaMm2(c) || 0.01;
      const q_nc = i_ua * 0.1;
      const q_err_pc = 2.0;
      const fom = q_nc / (a_mm2 * q_err_pc);
      return {
        x: i_ua,
        y: fom,
        fomFormatted: (fom >= 1e4 ? fom.toExponential(2) : fom.toFixed(1)) + ' nC/(mm²·pC)',
        specs: `Quanta: ${i_ua.toFixed(1)} µA, Q_packet: ${q_nc.toFixed(2)} nC, Cap Area: ${a_mm2.toFixed(3)} mm²`
      };
    });

    const opts = getCommonOptions('Injected Current / Quanta (µA)', 'QCS Quantization FoM: FoM_QCS [nC / (mm²·pC)]', 'linear', 'logarithmic', true);
    window.CHART_INSTANCES['chart-qcs'] = new Chart(ctxQCS, {
      type: 'scatter',
      data: { datasets },
      options: opts
    });
  }

  // 6. High-Density Modular FoM Chart: Channels vs FoM_Modular [ch·mA / (mm²·°C)]
  const ctxDensity = document.getElementById('chart-density')?.getContext('2d');
  if (ctxDensity) {
    const modularCircuits = circuits.filter(c => c.archetype && c.archetype.id === 'modular');
    const datasets = groupPointsByFabrication(modularCircuits, c => {
      const ch = parseChannels(c);
      const i_ma = parseCurrentUa(c) ? parseCurrentUa(c) / 1000.0 : 0.5;
      const a_mm2 = parseAreaMm2(c) || 0.05;
      const dt = 0.8; // deg C
      const fom = (ch * i_ma) / (a_mm2 * ch * dt);
      return {
        x: ch,
        y: parseFloat(fom.toFixed(2)),
        fomFormatted: fom.toFixed(2) + ' ch·mA/(mm²·°C)',
        specs: `Channels: ${ch}, I_ch: ${(i_ma * 1000).toFixed(0)} µA, Area/ch: ${a_mm2.toFixed(3)} mm²`
      };
    });

    const opts = getCommonOptions('Channel Count', 'Modular Thermal-Density FoM: FoM_Modular [ch·mA / (mm²·°C)]', 'linear', 'linear', true);
    window.CHART_INSTANCES['chart-density'] = new Chart(ctxDensity, {
      type: 'scatter',
      data: { datasets },
      options: opts
    });
  }

  // 7. Closed-Loop FoM Chart: Artifact Recovery Latency vs FoM_CL [dB² / (ms·µW)]
  const ctxClosedLoop = document.getElementById('chart-closedloop')?.getContext('2d');
  if (ctxClosedLoop) {
    const clCircuits = circuits.filter(c => c.archetype && c.archetype.id === 'closed_loop');
    const datasets = groupPointsByFabrication(clCircuits, c => {
      const t_rec = parseArtifactMs(c) || 1.0;
      const p_mw = parsePowerMw(c) || 0.04;
      const p_afe_uw = p_mw * 1000.0 * 0.3;
      const anr = 75.0;
      const dr_stim = 60.0;
      const nef = 3.2;
      const fom = (anr * dr_stim * 1000.0) / (Math.max(0.05, t_rec) * Math.pow(nef, 2) * Math.max(1.0, p_afe_uw));
      return {
        x: t_rec,
        y: fom,
        fomFormatted: (fom >= 1e4 || fom < 0.1 ? fom.toExponential(2) : fom.toFixed(1)) + ' dB²/(ms·µW)',
        specs: `T_rec: ${t_rec.toFixed(2)} ms, P_afe: ${p_afe_uw.toFixed(1)} µW, ANR: ${anr} dB`
      };
    });

    const opts = getCommonOptions('Artifact Recovery Latency (ms, target < 1.0 ms)', 'Closed-Loop FoM: FoM_CL [dB² / (ms·µW)]', 'logarithmic', 'logarithmic', true);
    window.CHART_INSTANCES['chart-closedloop'] = new Chart(ctxClosedLoop, {
      type: 'scatter',
      data: { datasets },
      options: opts
    });
  }
}
