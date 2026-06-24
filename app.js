// ── State ────────────────────────────────────────────────
let loadId = 0;
let charts = {};

// ── Load management ──────────────────────────────────────

function renderFields(row, type) {
  const f = row.querySelector('.load-fields');
  if (type === 'point') {
    f.innerHTML = `
      <div class="field"><label>Magnitude P (kN)</label><input type="number" value="10" min="0" step="0.5" class="lmag"></div>
      <div class="field"><label>Position a (m)</label><input type="number" value="3" min="0" step="0.1" class="lpos"></div>
      <div></div>`;
  } else if (type === 'udl') {
    f.innerHTML = `
      <div class="field"><label>Intensity w (kN/m)</label><input type="number" value="5" min="0" step="0.5" class="lmag"></div>
      <div class="field"><label>Start (m)</label><input type="number" value="0" min="0" step="0.1" class="lstart"></div>
      <div class="field"><label>End (m)</label><input type="number" value="6" min="0" step="0.1" class="lend"></div>`;
  } else if (type === 'moment') {
    f.innerHTML = `
      <div class="field"><label>Magnitude M (kN·m) <span style="font-size:11px;color:var(--text-secondary)">(+ = clockwise)</span></label><input type="number" value="10" step="0.5" class="lmag"></div>
      <div class="field"><label>Position a (m)</label><input type="number" value="3" min="0" step="0.1" class="lpos"></div>
      <div></div>`;
  }
}

function addLoad(type) {
  const id = loadId++;
  const container = document.getElementById('loads-container');
  const row = document.createElement('div');
  row.className = 'load-row';
  row.id = 'load-' + id;
  row.innerHTML = `
    <div class="field" style="margin:0">
      <label>Type</label>
      <select onchange="renderFields(document.getElementById('load-${id}'), this.value)">
        <option value="point"  ${type === 'point'  ? 'selected' : ''}>Point load</option>
        <option value="udl"    ${type === 'udl'    ? 'selected' : ''}>UDL</option>
        <option value="moment" ${type === 'moment' ? 'selected' : ''}>Moment</option>
      </select>
    </div>
    <div class="load-fields" style="display:contents"></div>
    <button class="btn-remove" onclick="removeLoad(${id})" aria-label="Remove load">×</button>`;
  container.appendChild(row);
  renderFields(row, type);
}

function removeLoad(id) {
  const el = document.getElementById('load-' + id);
  if (el) el.remove();
}

function getLoads() {
  return Array.from(document.querySelectorAll('.load-row')).map(row => {
    const type = row.querySelector('select').value;
    if (type === 'point') {
      return {
        type,
        P: parseFloat(row.querySelector('.lmag').value) || 0,
        a: parseFloat(row.querySelector('.lpos').value) || 0,
      };
    } else if (type === 'udl') {
      return {
        type,
        w: parseFloat(row.querySelector('.lmag').value) || 0,
        a: parseFloat(row.querySelector('.lstart').value) || 0,
        b: parseFloat(row.querySelector('.lend').value) || 0,
      };
    } else if (type === 'moment') {
      return {
        type,
        M: parseFloat(row.querySelector('.lmag').value) || 0,
        a: parseFloat(row.querySelector('.lpos').value) || 0,
      };
    }
  });
}

// ── Engineering calculations ──────────────────────────────

function getSupportConfig() {
  return {
    aPos:  parseFloat(document.getElementById('support-a-pos').value) || 0,
    bPos:  parseFloat(document.getElementById('support-b-pos').value) || 6,
    aType: document.getElementById('support-a-type').value,
    bType: document.getElementById('support-b-type').value,
  };
}

function calcReactions(L, loads) {
  const { aPos, bPos } = getSupportConfig();
  const span = bPos - aPos;

  let sumMoments = 0; // moments about support A
  let totalLoad  = 0;

  for (const ld of loads) {
    if (ld.type === 'point') {
      sumMoments += ld.P * (ld.a - aPos);
      totalLoad  += ld.P;
    } else if (ld.type === 'udl') {
      const length   = ld.b - ld.a;
      const centroid = (ld.a + ld.b) / 2;
      sumMoments += ld.w * length * (centroid - aPos);
      totalLoad  += ld.w * length;
    } else if (ld.type === 'moment') {
      // Concentrated moment contributes directly to moment equilibrium
      sumMoments += ld.M;
    }
  }

  const RB = sumMoments / span;
  const RA = totalLoad - RB;
  return { RA, RB };
}

function calcDiagrams(L, loads, RA) {
  const { aPos } = getSupportConfig();
  const n = 400;
  const xs = [], V = [], M = [];

  for (let i = 0; i <= n; i++) {
    const x = (i / n) * L;
    let shear  = 0;
    let moment = 0;

    // Reaction A contributes once we pass its position
    if (x >= aPos) {
      shear  += RA;
      moment += RA * (x - aPos);
    }

    for (const ld of loads) {
      if (ld.type === 'point') {
        if (x > ld.a) {
          shear  -= ld.P;
          moment -= ld.P * (x - ld.a);
        }
      } else if (ld.type === 'udl') {
        if (x > ld.a) {
          const end    = Math.min(ld.b, x);
          const length = end - ld.a;
          shear  -= ld.w * length;
          moment -= ld.w * length * (x - (ld.a + end) / 2);
        }
      } else if (ld.type === 'moment') {
        // Concentrated moment causes a jump in the BMD, no effect on shear
        if (x > ld.a) {
          moment -= ld.M;
        }
      }
    }

    xs.push(+x.toFixed(3));
    V.push(+shear.toFixed(4));
    M.push(+moment.toFixed(4));
  }

  return { xs, V, M };
}

// ── SVG beam diagram ──────────────────────────────────────

function drawBeam(L, loads, RA, RB) {
  const { aPos, bPos, aType, bType } = getSupportConfig();
  const W = 700, H = 130, pad = 80;
  const bw = W - 2 * pad;
  const bY = 65;
  const toX = x => pad + (x / L) * bw;

  const ax = toX(aPos);
  const bx = toX(bPos);

  let html = '';

  // Beam body
  html += `<rect x="${pad}" y="${bY - 10}" width="${bw}" height="20" rx="3" fill="#B4B2A9"/>`;

  // Support A
  if (aType === 'pin') {
    html += `<polygon points="${ax},${bY+10} ${ax-14},${bY+30} ${ax+14},${bY+30}" fill="#185FA5"/>`;
    html += `<line x1="${ax-22}" y1="${bY+30}" x2="${ax+22}" y2="${bY+30}" stroke="#185FA5" stroke-width="2.5"/>`;
  } else {
    // Fixed support — draw a wall
    html += `<rect x="${ax-6}" y="${bY-14}" width="6" height="28" fill="#185FA5"/>`;
    html += `<line x1="${ax-12}" y1="${bY-14}" x2="${ax-6}" y2="${bY-8}"  stroke="#185FA5" stroke-width="2"/>`;
    html += `<line x1="${ax-12}" y1="${bY-6}"  x2="${ax-6}" y2="${bY}"    stroke="#185FA5" stroke-width="2"/>`;
    html += `<line x1="${ax-12}" y1="${bY+2}"  x2="${ax-6}" y2="${bY+8}"  stroke="#185FA5" stroke-width="2"/>`;
    html += `<line x1="${ax-12}" y1="${bY+10}" x2="${ax-6}" y2="${bY+14}" stroke="#185FA5" stroke-width="2"/>`;
  }

  // Support B
  if (bType === 'roller') {
    html += `<circle cx="${bx}" cy="${bY+16}" r="12" fill="none" stroke="#185FA5" stroke-width="2"/>`;
    html += `<line x1="${bx-22}" y1="${bY+30}" x2="${bx+22}" y2="${bY+30}" stroke="#185FA5" stroke-width="2.5"/>`;
  } else {
    // Pin
    html += `<polygon points="${bx},${bY+10} ${bx-14},${bY+30} ${bx+14},${bY+30}" fill="#185FA5"/>`;
    html += `<line x1="${bx-22}" y1="${bY+30}" x2="${bx+22}" y2="${bY+30}" stroke="#185FA5" stroke-width="2.5"/>`;
  }

  // Loads
  for (const ld of loads) {
    if (ld.type === 'point') {
      const px = toX(ld.a);
      html += `<line x1="${px}" y1="${bY-45}" x2="${px}" y2="${bY-12}" stroke="#D85A30" stroke-width="2.5"/>`;
      html += `<polygon points="${px},${bY-12} ${px-6},${bY-28} ${px+6},${bY-28}" fill="#D85A30"/>`;
      html += `<text x="${px}" y="${bY-50}" font-size="12" text-anchor="middle" font-family="system-ui,sans-serif" fill="#993C1D">${ld.P} kN</text>`;

    } else if (ld.type === 'udl') {
      const x1 = toX(ld.a), x2 = toX(ld.b);
      for (let xi = x1; xi <= x2 + 1; xi += 22) {
        const xc = Math.min(xi, x2);
        html += `<line x1="${xc}" y1="${bY-35}" x2="${xc}" y2="${bY-12}" stroke="#D85A30" stroke-width="1.5"/>`;
        html += `<polygon points="${xc},${bY-12} ${xc-4},${bY-22} ${xc+4},${bY-22}" fill="#D85A30"/>`;
      }
      html += `<line x1="${x1}" y1="${bY-35}" x2="${x2}" y2="${bY-35}" stroke="#D85A30" stroke-width="1.5"/>`;
      html += `<text x="${(x1+x2)/2}" y="${bY-40}" font-size="12" text-anchor="middle" font-family="system-ui,sans-serif" fill="#993C1D">${ld.w} kN/m</text>`;

    } else if (ld.type === 'moment') {
      // Curved arrow for concentrated moment
      const mx = toX(ld.a);
      const r  = 16;
      const sign = ld.M >= 0 ? 1 : -1; // clockwise vs counter-clockwise
      if (sign >= 0) {
        html += `<path d="M ${mx+r},${bY-10} A ${r},${r} 0 1,0 ${mx-r},${bY-10}" fill="none" stroke="#7B3FA0" stroke-width="2.5"/>`;
        html += `<polygon points="${mx-r},${bY-10} ${mx-r-6},${bY-18} ${mx-r+6},${bY-18}" fill="#7B3FA0"/>`;
      } else {
        html += `<path d="M ${mx-r},${bY-10} A ${r},${r} 0 1,1 ${mx+r},${bY-10}" fill="none" stroke="#7B3FA0" stroke-width="2.5"/>`;
        html += `<polygon points="${mx+r},${bY-10} ${mx+r-6},${bY-18} ${mx+r+6},${bY-18}" fill="#7B3FA0"/>`;
      }
      html += `<text x="${mx}" y="${bY-52}" font-size="12" text-anchor="middle" font-family="system-ui,sans-serif" fill="#7B3FA0">${Math.abs(ld.M)} kN·m</text>`;
    }
  }

  // Reaction labels
  html += `<text x="${ax}" y="${H-4}" font-size="12" text-anchor="middle" font-family="system-ui,sans-serif" fill="#185FA5">RA = ${RA.toFixed(1)} kN</text>`;
  html += `<text x="${bx}" y="${H-4}" font-size="12" text-anchor="middle" font-family="system-ui,sans-serif" fill="#185FA5">RB = ${RB.toFixed(1)} kN</text>`;
  html += `<text x="${W/2}" y="${H-4}" font-size="11" text-anchor="middle" font-family="system-ui,sans-serif" fill="#888780">L = ${L} m</text>`;

  document.getElementById('beam-diagram').innerHTML = html;
}

// ── Chart.js diagrams ─────────────────────────────────────

function isDarkMode() {
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function makeChart(id, xs, data, color) {
  if (charts[id]) charts[id].destroy();

  const gridColor = isDarkMode() ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)';
  const tickColor = isDarkMode() ? '#9a9a94' : '#6b6b67';

  charts[id] = new Chart(document.getElementById(id), {
    type: 'line',
    data: {
      labels: xs,
      datasets: [
        {
          data,
          borderColor: color,
          borderWidth: 2,
          pointRadius: 0,
          fill: true,
          backgroundColor: color + '20',
          tension: 0.1,
        },
        {
          data: Array(xs.length).fill(0),
          borderColor: gridColor,
          borderWidth: 1,
          pointRadius: 0,
          fill: false,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: ctx => ctx.parsed.y.toFixed(3) } },
      },
      scales: {
        x: {
          ticks: {
            maxTicksLimit: 9,
            color: tickColor,
            callback: (v, i) => xs[i] !== undefined ? Number(xs[i]).toFixed(1) : '',
          },
          grid: { color: gridColor },
        },
        y: {
          ticks: { color: tickColor, callback: v => v.toFixed(1) },
          grid: { color: gridColor },
        },
      },
    },
  });
}

// ── Validation ────────────────────────────────────────────

function showError(msg) {
  const el = document.getElementById('error-msg');
  el.textContent = msg;
  el.style.display = 'block';
  setTimeout(() => (el.style.display = 'none'), 4000);
}

function validateInputs(L, loads, aPos, bPos) {
  if (!L || L <= 0)      return 'Enter a valid span length.';
  if (loads.length === 0) return 'Add at least one load.';
  if (aPos >= bPos)       return 'Support A must be to the left of Support B.';
  if (bPos > L)           return 'Support B position cannot exceed span length.';

  for (const ld of loads) {
    if (ld.type === 'point' && (ld.a < 0 || ld.a > L))
      return `Point load position must be between 0 and ${L} m.`;
    if (ld.type === 'udl' && ld.a >= ld.b)
      return 'UDL start must be less than end.';
    if (ld.type === 'moment' && (ld.a < 0 || ld.a > L))
      return `Moment position must be between 0 and ${L} m.`;
  }
  return null;
}

// ── Main analyze function ─────────────────────────────────

function analyze() {
  const L          = parseFloat(document.getElementById('span').value);
  const b          = parseFloat(document.getElementById('bwidth').value) / 1000;
  const d          = parseFloat(document.getElementById('depth').value) / 1000;
  const sigmaAllow = parseFloat(document.getElementById('sigma').value);
  const loads      = getLoads();
  const { aPos, bPos } = getSupportConfig();

  const error = validateInputs(L, loads, aPos, bPos);
  if (error) return showError(error);

  // Reactions
  const { RA, RB } = calcReactions(L, loads);

  // Diagrams
  const { xs, V, M } = calcDiagrams(L, loads, RA);
  const Vmax = Math.max(...V.map(Math.abs));
  const Mmax = Math.max(...M.map(Math.abs));

  // Bending stress: σ = Mc / I
  const I     = (b * Math.pow(d, 3)) / 12;  // second moment of area (m⁴)
  const c     = d / 2;                        // distance to extreme fibre (m)
  const sigma = (Mmax * 1000 * c) / I / 1e6; // MPa

  // Update metric cards
  document.getElementById('ra').textContent   = RA.toFixed(2);
  document.getElementById('rb').textContent   = RB.toFixed(2);
  document.getElementById('vmax').textContent = Vmax.toFixed(2);
  document.getElementById('mmax').textContent = Mmax.toFixed(2);

  // Stress check
  const pass = sigma <= sigmaAllow;
  document.getElementById('stress-result').innerHTML = `
    <span class="badge ${pass ? 'badge-pass' : 'badge-fail'}">${pass ? '✓ Pass' : '✗ Fail'}</span>
    <span>Bending stress <strong>${sigma.toFixed(2)} MPa</strong> ${pass ? '≤' : '>'} allowable <strong>${sigmaAllow} MPa</strong> — beam is <strong>${pass ? 'adequate' : 'overstressed'}</strong></span>`;

  // Render visuals
  drawBeam(L, loads, RA, RB);
  makeChart('sfd', xs, V, '#185FA5');
  makeChart('bmd', xs, M, '#0F6E56');

  document.getElementById('results').classList.add('visible');
}

// ── Init ──────────────────────────────────────────────────
addLoad('point');
addLoad('udl');