/* Calendario con el historial de beneficios y pérdidas de cada día (apartado Datos) */
(function () {
  'use strict';

  const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const DIAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  const state = { y: null, m: null, sel: null };

  function short(n) {
    const a = Math.abs(n), s = n < 0 ? '−' : '+';
    if (a >= 1e9) return s + U.fmt(a / 1e9, 1) + 'b';
    if (a >= 1e6) return s + U.fmt(a / 1e6, 1) + 'm';
    if (a >= 1e3) return s + U.fmt(a / 1e3, 0) + 'k';
    return s + U.fmt(a);
  }

  function mount(box) {
    const R = window.Resumen;
    const dias = R.porDia();
    const hoy = new Date();
    if (state.y == null) { state.y = hoy.getFullYear(); state.m = hoy.getMonth(); }
    const first = new Date(state.y, state.m, 1);
    const nDias = new Date(state.y, state.m + 1, 0).getDate();
    const lead = (first.getDay() + 6) % 7;
    const keys = [];
    for (let i = 1; i <= nDias; i++) keys.push(R.iso(new Date(state.y, state.m, i)));
    const delMes = keys.map((k) => dias[k]).filter(Boolean);
    const totMes = U.sum(delMes, (d) => d.total);
    const maxAbs = Math.max(1, ...delMes.map((d) => Math.abs(d.total)));
    const posD = delMes.filter((d) => d.total > 0).length, negD = delMes.filter((d) => d.total < 0).length;
    const best = keys.filter((k) => dias[k]).sort((a, b) => dias[b].total - dias[a].total)[0];
    const sel = state.sel && dias[state.sel] ? state.sel : null;
    const hk = R.iso(hoy);

    box.innerHTML = `
      <div class="cal-head">
        <button type="button" class="btn small" data-nav="-1" aria-label="Mes anterior">‹</button>
        <h3 class="cal-title">${MESES[state.m]} ${state.y}</h3>
        <button type="button" class="btn small" data-nav="1" aria-label="Mes siguiente">›</button>
        <button type="button" class="btn small" data-nav="0">Hoy</button>
        <div class="cal-sum">Mes: <b class="${R.sign(totMes)}">${U.fmtSigned(totMes)}</b>
          <span class="muted">· ${posD} día${posD === 1 ? '' : 's'} en positivo · ${negD} en negativo${best && dias[best].total > 0 ? ` · mejor día ${U.fmtDate(best)} (${U.fmtSigned(dias[best].total)})` : ''}</span></div>
      </div>
      <div class="cal-grid">
        ${DIAS.map((d) => `<div class="cal-dow">${d}</div>`).join('')}
        ${'<div class="cal-cell blank"></div>'.repeat(lead)}
        ${keys.map((k, i) => {
          const d = dias[k];
          const a = d ? Math.min(1, Math.abs(d.total) / maxAbs) : 0;
          const col = d ? (d.total >= 0 ? 'var(--pos)' : 'var(--neg)') : 'transparent';
          return `<button type="button" class="cal-cell ${d ? 'has' : ''} ${k === hk ? 'today' : ''} ${k === sel ? 'sel' : ''}"
            data-day="${k}" ${d ? '' : 'disabled'} style="--c:${col};--a:${Math.round(12 + a * 50)}%"
            title="${U.fmtDate(k)}${d ? ': ' + U.fmtSigned(d.total) : ''}">
            <span class="cal-n">${i + 1}</span>${d ? `<b class="${R.sign(d.total)}">${short(d.total)}</b><span class="cal-dots">${['facturas', 'actividades', 'islas'].filter((s) => d.evs.some((e) => e.sec === s)).map((s) => `<i class="${R.SECC[s].cls}"></i>`).join('')}</span>` : ''}
          </button>`;
        }).join('')}
      </div>
      <div class="cal-legend muted small"><span><i class="sec-fact"></i>Facturas</span><span><i class="sec-act"></i>Actividades</span><span><i class="sec-isla"></i>Islas</span><span>Cuanto más intenso el color, mayor el resultado del día.</span></div>
      ${sel ? `<div class="cal-detail">
        <h3>${U.fmtDate(sel)} · <span class="${R.sign(dias[sel].total)}">${U.fmtSigned(dias[sel].total)}</span></h3>
        <ul class="home-feed">${dias[sel].evs.sort((a, b) => a.t - b.t).map((e) => `<li data-go="${e.go}" tabindex="0">
          <i class="dot-sec ${R.SECC[e.sec].cls}"></i>
          <div><b>${U.esc(e.titulo)}</b><span class="muted small">${R.SECC[e.sec].n} · ${U.esc(e.sub)}${e.solodia ? '' : ' · ' + String(e.t.getHours()).padStart(2, '0') + ':' + String(e.t.getMinutes()).padStart(2, '0')}</span></div>
          <b class="${R.sign(e.neto)}">${U.fmtSigned(e.neto)}</b></li>`).join('')}</ul></div>`
        : '<p class="hint cal-hint">Haz clic en un día con registros para ver su detalle.</p>'}`;

    U.$$('[data-nav]', box).forEach((b) => b.addEventListener('click', () => {
      const n = Number(b.dataset.nav);
      if (!n) { state.y = hoy.getFullYear(); state.m = hoy.getMonth(); }
      else { const d = new Date(state.y, state.m + n, 1); state.y = d.getFullYear(); state.m = d.getMonth(); }
      state.sel = null;
      mount(box);
    }));
    U.$$('[data-day]', box).forEach((b) => b.addEventListener('click', () => { state.sel = state.sel === b.dataset.day ? null : b.dataset.day; mount(box); }));
  }

  window.Calendario = { mount };
})();
