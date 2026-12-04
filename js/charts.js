/* Gráficos SVG sencillos (sin dependencias, funcionan sin conexión) */
(function () {
  'use strict';

  const H = 220;
  const PAD = { t: 14, r: 12, b: 26, l: 62 };

  function niceMax(v) {
    if (v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  }

  /** Escala con marcas redondas: devuelve {top, bottom, step} */
  function scale(up, down) {
    const span = Math.max(1, up + down);
    const step = Math.max(1, niceMax(span / 4));
    return { top: Math.max(step, Math.ceil(up / step) * step), bottom: -Math.ceil(down / step) * step, step: step };
  }

  function short(n) {
    const a = Math.abs(n);
    if (a >= 1e9) return U.fmt(n / 1e9, 1) + 'b';
    if (a >= 1e6) return U.fmt(n / 1e6, 1) + 'm';
    if (a >= 1e3) return U.fmt(n / 1e3, 1) + 'k';
    return U.fmt(n);
  }

  function labelStep(n, w) {
    const max = Math.max(2, Math.floor(w / 70));
    return Math.max(1, Math.ceil(n / max));
  }

  /** Rectángulo con las esquinas del extremo de datos redondeadas (4px) y anclado a la base */
  function bar(x, y0, y1, w, cls) {
    const up = y1 < y0;
    const h = Math.abs(y1 - y0);
    if (h < 0.5) return '';
    const r = Math.min(4, w / 2, h);
    const top = up ? y1 : y0;
    if (up) {
      return `<path class="${cls}" d="M${x},${y0} V${top + r} Q${x},${top} ${x + r},${top} H${x + w - r} Q${x + w},${top} ${x + w},${top + r} V${y0} Z"/>`;
    }
    const bot = y1;
    return `<path class="${cls}" d="M${x},${y0} V${bot - r} Q${x},${bot} ${x + r},${bot} H${x + w - r} Q${x + w},${bot} ${x + w},${bot - r} V${y0} Z"/>`;
  }

  function wireTooltip(box, svg, tipFn, n, x0, step) {
    const tip = box.querySelector('.chart-tip');
    const guide = svg.querySelector('.guide');
    const show = (ev) => {
      const rect = svg.getBoundingClientRect();
      const scale = svg.viewBox.baseVal.width / rect.width;
      const x = (ev.clientX - rect.left) * scale;
      const i = Math.floor((x - x0) / step);
      if (i < 0 || i >= n) { hide(); return; }
      guide.setAttribute('x', x0 + i * step);
      guide.setAttribute('width', step);
      guide.style.display = '';
      tip.innerHTML = tipFn(i);
      tip.hidden = false;
      const bx = box.getBoundingClientRect();
      let left = ev.clientX - bx.left + 14;
      if (left + tip.offsetWidth > bx.width) left = ev.clientX - bx.left - tip.offsetWidth - 14;
      tip.style.left = Math.max(0, left) + 'px';
      tip.style.top = Math.max(0, ev.clientY - bx.top - tip.offsetHeight - 10) + 'px';
    };
    const hide = () => { tip.hidden = true; guide.style.display = 'none'; };
    svg.addEventListener('pointermove', show);
    svg.addEventListener('pointerleave', hide);
  }

  function axes(w, sc, y) {
    let g = '';
    const ticks = [];
    for (let v = sc.bottom; v <= sc.top + sc.step / 2; v += sc.step) ticks.push(Math.abs(v) < 1e-9 ? 0 : v);
    for (const v of ticks) {
      g += `<line class="grid${v === 0 ? ' zero' : ''}" x1="${PAD.l}" x2="${w - PAD.r}" y1="${y(v)}" y2="${y(v)}"/>`;
      g += `<text class="ax" x="${PAD.l - 8}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
    }
    return g;
  }

  function xLabels(labels, x0, step, w) {
    const k = labelStep(labels.length, w - PAD.l - PAD.r);
    return labels.map((l, i) => (i % k === 0
      ? `<text class="ax" x="${x0 + i * step + step / 2}" y="${H - 6}" text-anchor="middle">${U.esc(l)}</text>` : '')).join('');
  }

  const Charts = {
    /**
     * Barras divergentes: ganado (hacia arriba) y perdido (hacia abajo) por periodo.
     * data: {labels, tips, up:[], down:[] (positivos)}
     */
    gainLoss(box, data) {
      const w = Math.max(300, box.clientWidth || 600);
      const n = data.labels.length;
      const sc = scale(Math.max(0, ...data.up), Math.max(0, ...data.down));
      const y = (v) => PAD.t + ((sc.top - v) / (sc.top - sc.bottom)) * (H - PAD.t - PAD.b);
      const step = (w - PAD.l - PAD.r) / n;
      const bw = Math.max(2, Math.min(28, step * 0.7));
      const x0 = PAD.l;
      let marks = '';
      for (let i = 0; i < n; i++) {
        const x = x0 + i * step + (step - bw) / 2;
        marks += bar(x, y(0), y(data.up[i]), bw, 's-gain');
        if (data.down[i]) marks += bar(x, y(0), y(-data.down[i]), bw, 's-loss');
      }
      box.innerHTML = `<svg viewBox="0 0 ${w} ${H}" class="chart" role="img" aria-label="Plata ganada y perdida por periodo">
        <rect class="guide" y="${PAD.t}" height="${H - PAD.t - PAD.b}" style="display:none"/>
        ${axes(w, sc, y)}${marks}${xLabels(data.labels, x0, step, w)}
        <rect x="${PAD.l}" y="0" width="${w - PAD.l - PAD.r}" height="${H}" fill="transparent"/></svg>
        <div class="chart-tip" hidden></div>`;
      wireTooltip(box, box.querySelector('svg'), (i) => `<b>${U.esc(data.tips[i])}</b>
        <div><i class="sw s-gain"></i>${U.esc(data.upName || 'Ganado')} <span>${U.fmt(data.up[i])}</span></div>
        <div><i class="sw s-loss"></i>${U.esc(data.downName || 'Perdido')} <span>${U.fmt(data.down[i])}</span></div>
        <div class="tnet">Neto <span>${U.fmtSigned(data.up[i] - data.down[i])}</span></div>`, n, x0, step);
    },

    /**
     * Líneas. data: {labels, tips, series:[{name, cls, values}], dots, aria}
     * Con «dots» se marca cada punto (valores por periodo); si no, solo el último (progreso acumulado).
     */
    lines(box, data) {
      const w = Math.max(300, box.clientWidth || 600);
      const n = data.labels.length;
      const sc = scale(Math.max(0, ...data.series.flatMap((s) => s.values)), 0);
      const y = (v) => PAD.t + ((sc.top - v) / sc.top) * (H - PAD.t - PAD.b);
      const step = (w - PAD.l - PAD.r) / n;
      const x0 = PAD.l;
      const cx = (i) => x0 + i * step + step / 2;
      let marks = '';
      for (const s of data.series) {
        const pts = s.values.map((v, i) => `${cx(i)},${y(v)}`).join(' ');
        marks += `<polyline class="ln ${s.cls}" points="${pts}"/>`;
        const last = s.values.length - 1;
        if (data.dots) {
          marks += s.values.map((v, i) => `<circle class="dot ${s.cls}" cx="${cx(i)}" cy="${y(v)}" r="${v ? 3.5 : 2}"/>`).join('');
        } else if (last >= 0) {
          marks += `<circle class="dot ${s.cls}" cx="${cx(last)}" cy="${y(s.values[last])}" r="4"/>`;
        }
      }
      box.innerHTML = `<svg viewBox="0 0 ${w} ${H}" class="chart" role="img" aria-label="${U.esc(data.aria || 'Evolución')}">
        <rect class="guide" y="${PAD.t}" height="${H - PAD.t - PAD.b}" style="display:none"/>
        ${axes(w, sc, y)}${marks}${xLabels(data.labels, x0, step, w)}
        <rect x="${PAD.l}" y="0" width="${w - PAD.l - PAD.r}" height="${H}" fill="transparent"/></svg>
        <div class="chart-tip" hidden></div>`;
      wireTooltip(box, box.querySelector('svg'), (i) => `<b>${U.esc(data.tips[i])}</b>` +
        data.series.map((s) => `<div><i class="sw ${s.cls}"></i>${U.esc(s.name)} <span>${U.fmt(s.values[i])}</span></div>`).join('') +
        (data.extra ? data.extra(i) : ''), n, x0, step);
    },
  };

  /**
   * Gráfico circular (anillo). items: [{name, value, color}], centro: {label, value}
   */
  Charts.donut = function (box, items, centro) {
    const size = 220, r = 80, sw = 30, c = 2 * Math.PI * r;
    const vals = items.filter((x) => x.value > 0);
    const tot = U.sum(vals, (x) => x.value);
    let off = 0, arcs = '';
    const gap = vals.length > 1 ? 2 : 0;
    for (const it of vals) {
      const len = (it.value / tot) * c;
      arcs += `<circle class="donut-arc" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${it.color}" stroke-width="${sw}"
        stroke-dasharray="${Math.max(0.5, len - gap)} ${c}" stroke-dashoffset="${-off}" transform="rotate(-90 ${size / 2} ${size / 2})">
        <title>${U.esc(it.name)}: ${U.fmt(it.value)} (${U.pct(it.value / tot, 1)})</title></circle>`;
      off += len;
    }
    box.innerHTML = `<svg viewBox="0 0 ${size} ${size}" class="donut" role="img" aria-label="Reparto">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--bg2)" stroke-width="${sw}"/>
      ${arcs}
      <text x="${size / 2}" y="${size / 2 - 6}" text-anchor="middle" class="donut-l">${U.esc(centro ? centro.label : '')}</text>
      <text x="${size / 2}" y="${size / 2 + 18}" text-anchor="middle" class="donut-v">${U.esc(centro ? centro.value : '')}</text>
    </svg>`;
  };

  window.Charts = Charts;
})();
