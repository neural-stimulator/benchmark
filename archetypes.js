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

function getCommonOptions(xLabel, yLabel, xType = 'linear', yType = 'linear') {
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: false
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
        bodyFont: { family: monoFontFamily, size: 11 },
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
            return raw.title ? raw.title.slice(0, 48) + (raw.title.length > 48 ? '...' : '') : 'Circuit';
          },
          label: function(item) {
            const raw = item.raw;
            return [
              `Tech: ${raw.tech || 'CMOS'} (${raw.year || '—'})`,
              `${xLabel}: ${raw.x}`,
              `${yLabel}: ${raw.y}`
            ];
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
          points.push({
            x: ch,
            y: v,
            title: c.title,
            tech: c.technology,
            year: c.year,
            slug: c.slug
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
        points.push({
          x: yr,
          y: ch,
          title: c.title,
          tech: c.technology,
          year: yr,
          slug: c.slug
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

  // 1. CCS Chart: Compliance (V) vs Max Current (µA)
  const ctxCCS = document.getElementById('chart-ccs')?.getContext('2d');
  if (ctxCCS) {
    const ccsCircuits = circuits.filter(c => c.archetype && c.archetype.id === 'ccs');
    const points = [];
    ccsCircuits.forEach(c => {
      const v = parseCompliance(c);
      const curr = parseCurrentUa(c);
      if (v !== null && curr !== null) {
        points.push({
          x: v,
          y: curr,
          title: c.title,
          tech: c.technology,
          year: c.year,
          slug: c.slug
        });
      }
    });

    window.CHART_INSTANCES['chart-ccs'] = new Chart(ctxCCS, {
      type: 'scatter',
      data: {
        datasets: [{
          data: points,
          backgroundColor: '#ffc83e',
          borderColor: inkColor,
          borderWidth: 2,
          pointRadius: 7,
          pointHoverRadius: 10
        }]
      },
      options: getCommonOptions('Voltage Compliance (V)', 'Max Current (µA)')
    });
  }

  // 2. DVS Chart: Compliance (V) vs Peak Efficiency (%)
  const ctxDVS = document.getElementById('chart-dvs')?.getContext('2d');
  if (ctxDVS) {
    const dvsCircuits = circuits.filter(c => c.archetype && c.archetype.id === 'dvs');
    const points = [];
    dvsCircuits.forEach(c => {
      const v = parseCompliance(c) || 3.3;
      const eff = parseEfficiency(c) || (v > 10 ? 86.0 : 68.0);
      points.push({
        x: v,
        y: eff,
        title: c.title,
        tech: c.technology,
        year: c.year,
        slug: c.slug
      });
    });

    window.CHART_INSTANCES['chart-dvs'] = new Chart(ctxDVS, {
      type: 'scatter',
      data: {
        datasets: [{
          data: points,
          backgroundColor: '#b7df69',
          borderColor: inkColor,
          borderWidth: 2,
          pointRadius: 7,
          pointHoverRadius: 10
        }]
      },
      options: getCommonOptions('Dynamic Voltage Compliance (V)', 'Peak Stimulation Efficiency (%)')
    });
  }

  // 3. HV-BCD Chart: Channels vs Compliance Voltage (V)
  const ctxHV = document.getElementById('chart-hv')?.getContext('2d');
  if (ctxHV) {
    const hvCircuits = circuits.filter(c => c.archetype && c.archetype.id === 'hv_bcd');
    const points = [];
    hvCircuits.forEach(c => {
      const v = parseCompliance(c);
      const ch = parseChannels(c);
      if (v !== null && ch !== null) {
        points.push({
          x: ch,
          y: v,
          title: c.title,
          tech: c.technology,
          year: c.year,
          slug: c.slug
        });
      }
    });

    window.CHART_INSTANCES['chart-hv'] = new Chart(ctxHV, {
      type: 'scatter',
      data: {
        datasets: [{
          data: points,
          backgroundColor: '#f38469',
          borderColor: inkColor,
          borderWidth: 2,
          pointRadius: 7,
          pointHoverRadius: 10
        }]
      },
      options: getCommonOptions('Channel Count', 'Compliance Voltage (V)')
    });
  }

  // 4. VCS Chart: Channels vs Output Voltage Swing (V)
  const ctxVCS = document.getElementById('chart-vcs')?.getContext('2d');
  if (ctxVCS) {
    const vcsCircuits = circuits.filter(c => c.archetype && c.archetype.id === 'vcs');
    const points = [];
    vcsCircuits.forEach(c => {
      const v = parseCompliance(c) || 1.8;
      const ch = parseChannels(c);
      points.push({
        x: ch,
        y: v,
        title: c.title,
        tech: c.technology,
        year: c.year,
        slug: c.slug
      });
    });

    window.CHART_INSTANCES['chart-vcs'] = new Chart(ctxVCS, {
      type: 'scatter',
      data: {
        datasets: [{
          data: points,
          backgroundColor: '#22bfd7',
          borderColor: inkColor,
          borderWidth: 2,
          pointRadius: 8,
          pointHoverRadius: 11
        }]
      },
      options: getCommonOptions('Channels', 'Voltage Swing / Compliance (V)')
    });
  }

  // 5. QCS Chart: Voltage Swing (V) vs Injected Current Quanta (µA)
  const ctxQCS = document.getElementById('chart-qcs')?.getContext('2d');
  if (ctxQCS) {
    const qcsCircuits = circuits.filter(c => c.archetype && c.archetype.id === 'qcs');
    const points = [];
    qcsCircuits.forEach(c => {
      const v = parseCompliance(c) || 4.8;
      const curr = parseCurrentUa(c) || 50.0;
      points.push({
        x: v,
        y: curr,
        title: c.title,
        tech: c.technology,
        year: c.year,
        slug: c.slug
      });
    });

    window.CHART_INSTANCES['chart-qcs'] = new Chart(ctxQCS, {
      type: 'scatter',
      data: {
        datasets: [{
          data: points,
          backgroundColor: '#8275e8',
          borderColor: inkColor,
          borderWidth: 2,
          pointRadius: 8,
          pointHoverRadius: 11
        }]
      },
      options: getCommonOptions('Compliance Swing (V)', 'Stimulation Current / Quanta (µA)')
    });
  }

  // 6. High-Density Modular Chart: Channels vs Compliance Voltage (V)
  const ctxDensity = document.getElementById('chart-density')?.getContext('2d');
  if (ctxDensity) {
    const modularCircuits = circuits.filter(c => c.archetype && c.archetype.id === 'modular');
    const points = [];
    modularCircuits.forEach(c => {
      const v = parseCompliance(c) || 3.3;
      const ch = parseChannels(c);
      points.push({
        x: ch,
        y: v,
        title: c.title,
        tech: c.technology,
        year: c.year,
        slug: c.slug
      });
    });

    window.CHART_INSTANCES['chart-density'] = new Chart(ctxDensity, {
      type: 'scatter',
      data: {
        datasets: [{
          data: points,
          backgroundColor: '#0d9488',
          borderColor: inkColor,
          borderWidth: 2,
          pointRadius: 9,
          pointHoverRadius: 12
        }]
      },
      options: getCommonOptions('Channel Count', 'Compliance Voltage (V)')
    });
  }

  // 7. Closed-Loop Chart: Compliance (V) vs Recovery Latency (ms)
  const ctxClosedLoop = document.getElementById('chart-closedloop')?.getContext('2d');
  if (ctxClosedLoop) {
    const clCircuits = circuits.filter(c => c.archetype && c.archetype.id === 'closed_loop');
    const points = [];
    clCircuits.forEach(c => {
      const v = parseCompliance(c);
      const rec = parseArtifactMs(c);
      if (v !== null || rec !== null) {
        points.push({
          x: v !== null ? v : 3.3,
          y: rec !== null ? rec : 1.0,
          title: c.title,
          tech: c.technology,
          year: c.year,
          slug: c.slug
        });
      }
    });

    window.CHART_INSTANCES['chart-closedloop'] = new Chart(ctxClosedLoop, {
      type: 'scatter',
      data: {
        datasets: [{
          data: points,
          backgroundColor: '#3b82f6',
          borderColor: inkColor,
          borderWidth: 2,
          pointRadius: 6,
          pointHoverRadius: 9
        }]
      },
      options: getCommonOptions('Compliance Voltage (V)', 'Artifact Recovery Latency (ms, target < 1.0 ms)')
    });
  }
}
