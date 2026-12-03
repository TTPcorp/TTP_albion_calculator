/* Inicio: resumen general de beneficios de todos los apartados */
(function () {
  'use strict';

  const PERIODOS = { '24h': 'Últimas 24 h', '7d': '7 días', '30d': '30 días', all: 'Desde siempre' };
  const PER_MS = { '24h': 24 * 3600e3, '7d': 7 * 86400e3, '30d': 30 * 86400e3 };
  const SECC = {
    facturas: { n: 'Facturas', cls: 'sec-fact', href: '#/facturas' },
    actividades: { n: 'Actividades', cls: 'sec-act', href: '#/actividades' },
    islas: { n: 'Islas', cls: 'sec-isla', href: '#/islas' },
  };

  function ico(name) { return `<img class="ico" src="img/${name}.png" alt="">`; }
  function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function sign(n) { return n > 0 ? 'pos' : n < 0 ? 'neg' : ''; }
  /** Las facturas solo tienen fecha: cuentan a mediodía de ese día */
  function fechaDia(f) { return new Date(`${f || U.today()}T12:00`); }

  /** Reúne todos los movimientos con beneficio, de los tres apartados */
  function eventos() {
    const d = Store.data;
    const out = [];
    for (const op of d.operaciones || []) {
      if (!op.venta) continue;
      const c = Facturas.calc(op);
      out.push({ sec: 'facturas', t: fechaDia(op.venta.fecha), neto: c.beneficio, c, go: '#/facturas/' + op.id,
        titulo: Facturas.opTitle(op), sub: 'Factura cerrada', solodia: true });
    }
    for (const a of d.actividades || []) {
      const c = Actividades.calc(a);
      out.push({ sec: 'actividades', t: Actividades.when(a), neto: c.neto, c, go: '#/actividades/' + a.id,
        titulo: Actividades.describe(a), sub: c.muerte ? 'Muerte' : (c.negra ? 'Zona negra' : 'Actividad') });
    }
    for (const di of d.islaDias || []) {
      const c = Islas.dayCalc(di);
      out.push({ sec: 'islas', t: Islas.when(di), neto: c.neto, c, go: '#/islas/dia/' + di.id,
        titulo: Islas.islaLabel(di.islaId), sub: 'Cosecha del día' });
    }
    return out;
  }

  function buckets(per, evs) {
    const now = new Date();
    const out = [];
    const dm = (s) => String(s.getDate()).padStart(2, '0') + '/' + String(s.getMonth() + 1).padStart(2, '0');
    if (per === '24h') {
      const end = new Date(now); end.setMinutes(0, 0, 0);
      for (let i = 23; i >= 0; i--) {
        const s = new Date(end.getTime() - i * 3600e3);
        const hh = String(s.getHours()).padStart(2, '0');
        out.push({ s, e: new Date(s.getTime() + 3600e3), label: hh + 'h', tip: dm(s) + ' ' + hh + ':00' });
      }
      return out;
    }
    const day0 = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate());
    let first;
    if (PER_MS[per]) first = day0(new Date(now.getTime() - PER_MS[per] + 86400e3));
    else {
      const ts = evs.map((e) => e.t.getTime());
      first = day0(new Date(ts.length ? Math.min(...ts) : now.getTime()));
    }
    const days = Math.round((day0(now) - first) / 86400e3) + 1;
    if (days <= 62) {
      for (let i = 0; i < days; i++) {
        const s = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i);
        out.push({ s, e: new Date(s.getFullYear(), s.getMonth(), s.getDate() + 1), label: dm(s), tip: dm(s) + '/' + s.getFullYear() });
      }
    } else {
      for (let s = new Date(first.getFullYear(), first.getMonth(), 1); s <= now; s = new Date(s.getFullYear(), s.getMonth() + 1, 1)) {
        const mm = String(s.getMonth() + 1).padStart(2, '0');
        out.push({ s, e: new Date(s.getFullYear(), s.getMonth() + 1, 1), label: mm + '/' + String(s.getFullYear()).slice(2), tip: mm + '/' + s.getFullYear() });
      }
    }
    return out;
  }

  function secCard(key, neto, rows, extra) {
    const s = SECC[key];
    return `<section class="card home-sec ${s.cls}" data-go="${s.href}" tabindex="0" title="Ir a ${s.n}">
      <div class="home-sec-head"><h2>${s.n}</h2><span class="home-go">Ver →</span></div>
      <div class="home-sec-net"><span>Beneficio</span><b class="${sign(neto)}">${U.fmtSigned(neto)}</b></div>
      <dl class="home-kv">${rows.map(([k, v, cls]) => `<div><dt>${k}</dt><dd class="${cls || ''}">${v}</dd></div>`).join('')}</dl>
      ${extra || ''}
    </section>`;
  }

  function render(el) {
    const per = render.per || '30d';
    const desde = PER_MS[per] ? new Date(Date.now() - PER_MS[per]) : null;
    const todos = eventos();
    // las facturas (solo fecha) entran si su día cae dentro del periodo
    const enPeriodo = (e) => !desde || (e.solodia ? e.t >= new Date(desde.getFullYear(), desde.getMonth(), desde.getDate(), 12) || e.t.toDateString() === new Date().toDateString() : e.t >= desde);
    const evs = todos.filter(enPeriodo);
    const by = (k) => evs.filter((e) => e.sec === k);
    const tot = (list) => U.sum(list, (e) => e.neto);
    const F = by('facturas'), A = by('actividades'), I = by('islas');
    const nF = tot(F), nA = tot(A), nI = tot(I), total = nF + nA + nI;
    const user = (Store.data.ajustes.usuario || '').trim();

    // Facturas abiertas (sin venta) y valor del inventario: no dependen del periodo
    const abiertas = (Store.data.operaciones || []).filter((o) => !o.venta);
    const invertidoAbierto = U.sum(abiertas, (o) => Facturas.calc(o).costeTotal);

    const muertes = A.filter((e) => e.c.muerte).length;
    const mejor = evs.slice().sort((a, b) => b.neto - a.neto)[0];
    const reciente = todos.slice().sort((a, b) => b.t - a.t).slice(0, 8);

    // reparto del total entre apartados (solo lo positivo, para la barra)
    const pos = [['facturas', nF], ['actividades', nA], ['islas', nI]].filter(([, v]) => v > 0);
    const sumPos = U.sum(pos, ([, v]) => v);

    el.innerHTML = `
      <div class="page-head home-head">
        <div><p class="home-kicker">Resumen general</p>
          <h1>${user ? `Hola, <span class="gold">${U.esc(user)}</span>` : 'TTP Albion Tools'}</h1></div>
        <div class="seg">${Object.entries(PERIODOS).map(([k, l]) => `<button type="button" data-per="${k}" class="${per === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      </div>

      <section class="card home-hero">
        <div class="home-total">
          <span>${ico('plata')}Beneficio total · ${PERIODOS[per].toLowerCase()}</span>
          <b class="${sign(total)}">${U.fmtSigned(total)}</b>
          <small class="muted">${evs.length} registro${evs.length === 1 ? '' : 's'} con resultado en este periodo</small>
        </div>
        <div class="home-split">
          ${sumPos ? `<div class="home-bar">${pos.map(([k, v]) => `<i class="${SECC[k].cls}" style="flex:${v}" title="${SECC[k].n}: ${U.fmt(v)}"></i>`).join('')}</div>` : '<div class="home-bar empty-bar"></div>'}
          <div class="home-legend">${['facturas', 'actividades', 'islas'].map((k) => {
            const v = { facturas: nF, actividades: nA, islas: nI }[k];
            return `<a href="${SECC[k].href}" class="${SECC[k].cls}"><i></i>${SECC[k].n}<b class="${sign(v)}">${U.fmtSigned(v)}</b></a>`;
          }).join('')}</div>
        </div>
      </section>

      <div class="home-grid">
        ${secCard('facturas', nF, [
          ['Operaciones cerradas', U.fmt(F.length)],
          ['Invertido', U.fmt(U.sum(F, (e) => e.c.costeTotal))],
          ['Vendido (neto)', U.fmt(U.sum(F, (e) => e.c.ventas))],
          ['Rentabilidad media', (() => { const inv = U.sum(F, (e) => e.c.costeTotal); return inv ? U.pct(nF / inv) : '—'; })(), sign(nF)],
        ], abiertas.length ? `<p class="home-note">${abiertas.length} factura${abiertas.length === 1 ? '' : 's'} sin vender · ${U.fmt(invertidoAbierto)} invertidos</p>` : '')}
        ${secCard('actividades', nA, [
          ['Actividades', U.fmt(A.length)],
          ['Plata ganada', U.fmt(U.sum(A, (e) => e.c.mia))],
          ['Perdido en muertes', U.fmt(U.sum(A, (e) => e.c.perdida)) + (muertes ? ` <span class="muted">(${muertes} ☠)</span>` : ''), muertes ? 'neg' : ''],
          [`${ico('fama')}Fama`, U.fmt(U.sum(A, (e) => e.c.fama))],
        ])}
        ${secCard('islas', nI, [
          ['Días registrados', U.fmt(I.length)],
          ['Ingresos', U.fmt(U.sum(I, (e) => e.c.ingresos))],
          ['Gastos', U.fmt(U.sum(I, (e) => e.c.semillas + e.c.comida + e.c.otros + e.c.impuestos))],
          ['Media por día', I.length ? U.fmtSigned(nI / I.length) : '—', sign(nI)],
        ])}
      </div>

      <section class="card">
        <div class="card-head"><h2>Ganancias y pérdidas · todos los apartados</h2></div>
        <div class="legend"><span><i class="sw s-gain"></i>Resultados positivos</span><span><i class="sw s-loss"></i>Resultados negativos</span></div>
        <div class="chart-box" id="ch-home"></div>
      </section>

      <div class="two-col">
        <section class="card">
          <h2>Actividad reciente</h2>
          ${reciente.length ? `<ul class="home-feed">${reciente.map((e) => `<li data-go="${e.go}" tabindex="0">
            <i class="dot-sec ${SECC[e.sec].cls}"></i>
            <div><b>${U.esc(e.titulo)}</b><span class="muted small">${SECC[e.sec].n} · ${U.esc(e.sub)} · ${U.fmtDate(iso(e.t))}</span></div>
            <b class="${sign(e.neto)}">${U.fmtSigned(e.neto)}</b></li>`).join('')}</ul>`
          : '<p class="empty">Aún no hay nada registrado. Empieza por una factura, una actividad o tu isla.</p>'}
        </section>
        <section class="card">
          <h2>Destacado del periodo</h2>
          ${mejor && mejor.neto > 0 ? `<div class="home-best" data-go="${mejor.go}" tabindex="0">
              <span class="muted small">Mejor resultado</span>
              <b>${U.esc(mejor.titulo)}</b>
              <span class="pos big">${U.fmtSigned(mejor.neto)}</span>
              <span class="muted small">${SECC[mejor.sec].n} · ${U.fmtDate(iso(mejor.t))}</span>
            </div>` : '<p class="muted">Todavía no hay resultados positivos en este periodo.</p>'}
          <div class="actions home-quick">
            <a class="btn" href="#/facturas/nueva">+ Factura de compra</a>
            <a class="btn" href="#/actividades/nueva">+ Actividad</a>
            <a class="btn" href="#/islas/dia/nuevo">+ Cosecha del día</a>
          </div>
        </section>
      </div>`;

    U.$$('[data-per]', el).forEach((b) => b.addEventListener('click', () => { render.per = b.dataset.per; render(el); }));
    const draw = () => {
      const box = U.$('#ch-home', el);
      if (!box) return;
      const bs = buckets(per, evs);
      const up = bs.map(() => 0), down = bs.map(() => 0);
      for (const e of evs) {
        const i = bs.findIndex((b) => e.t >= b.s && e.t < b.e);
        if (i < 0) continue;
        if (e.neto >= 0) up[i] += e.neto; else down[i] -= e.neto;
      }
      Charts.gainLoss(box, { labels: bs.map((b) => b.label), tips: bs.map((b) => b.tip), up, down, upName: 'Positivo', downName: 'Negativo' });
    };
    draw();
    window.onresize = draw;
  }

  window.Inicio = { render };
})();
