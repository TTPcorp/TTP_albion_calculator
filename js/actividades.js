/* Apartado de actividades PvE / PvP y gestión de jugadores */
(function () {
  'use strict';

  // kind: 'mazmorra' (fama, credi-fama, plata del suelo, plata de botín, nivel)
  //       bolsas: true → además, bolsas de plata (se reparten como el botín)
  //       'farmeo'   (botín total repartido)
  //       'pvp'      (botín total repartido)
  const TIPOS = [
    { id: 'grupal', label: 'Mazmorra grupal', grupo: 'PvE', kind: 'mazmorra', bolsas: true },
    { id: 'estatica', label: 'Mazmorra estática', grupo: 'PvE', kind: 'mazmorra' },
    { id: 'azul', label: 'Cofre azul (Caminos)', grupo: 'PvE', kind: 'mazmorra', bolsas: true },
    { id: 'dorada', label: 'Cofre dorado (Caminos)', grupo: 'PvE', kind: 'mazmorra', bolsas: true },
    { id: 'farmeo', label: 'Farmeo', grupo: 'PvE', kind: 'farmeo' },
    { id: 'corruptas', label: 'Corruptas', grupo: 'PvP', kind: 'pvp' },
    { id: 'hellgates', label: 'Hellgates', grupo: 'PvP', kind: 'pvp' },
    { id: 'caminos', label: 'Caminos', grupo: 'PvP', kind: 'pvp' },
    { id: 'faccion', label: 'Facción', grupo: 'PvP', kind: 'pvp' },
    { id: 'bajadas', label: 'Bajadas', grupo: 'PvP', kind: 'pvp' },
    { id: 'roaming', label: 'Roaming', grupo: 'PvP', kind: 'pvp' },
    { id: 'zvz', label: 'ZvZ', grupo: 'PvP', kind: 'pvp' },
    { id: 'dragones', label: 'Dragones', grupo: 'PvP', kind: 'pvp', zona: true },
    { id: 'gank', label: 'Gank', grupo: 'PvP', kind: 'pvp' },
    { id: 'openworld', label: 'Open world', grupo: 'PvP', kind: 'pvp' },
    { id: 'mists1', label: 'Mists 1v1', grupo: 'PvP', kind: 'pvp', solo: true },
    { id: 'mists2', label: 'Mists 2v2', grupo: 'PvP', kind: 'pvp', companeros: 1 },
  ];
  const TBY = Object.fromEntries(TIPOS.map((t) => [t.id, t]));
  const ZONAS = { negra: 'Zona negra', naranja: 'Zona naranja' };

  /** ¿Se hizo en zona negra? En Dragones lo indica el selector de zona; en el resto, la casilla */
  function isNegra(a) {
    const t = TBY[a.tipo] || {};
    return t.zona ? a.zona === 'negra' : !!a.zonaNegra;
  }

  function ico(name) {
    return `<img class="ico" src="img/${name}.png" alt="">`;
  }

  function db() { return Store.data; }
  function player(id) { return db().jugadores.find((p) => p.id === id); }
  function playerName(id) { const p = player(id); return p ? p.nombre : '(desconocido)'; }

  /** Reparto: siempre cuento yo + los compañeros elegidos. Con «noDividir» el botín es todo para mí */
  function calc(a) {
    const t = TBY[a.tipo] || {};
    const gremio = t.solo || t.companeros ? 0 : Math.max(0, Math.round(Number(a.gremio) || 0));
    const n = 1 + (a.participantes || []).length + gremio;
    const divide = !a.noDividir;
    const d = divide ? n : 1;
    const perdida = a.muerte ? Number(a.plataPerdida) || 0 : 0;
    let r;
    if (t.kind === 'mazmorra') {
      const botin = Number(a.plataBotin) || 0;
      const suelo = Number(a.plataSuelo) || 0;
      const bolsas = t.bolsas ? Number(a.plataBolsas) || 0 : 0; // las bolsas se reparten igual que el botín
      const botinPP = botin / d, bolsasPP = bolsas / d;
      const porPersona = botinPP + bolsasPP;
      r = { n, total: botin + bolsas + suelo, botinPP, bolsas, bolsasPP, suelo, porPersona, mia: porPersona + suelo,
        fama: Number(a.fama) || 0, crefi: Number(a.crefiFama) || 0 };
    } else {
      const botin = Number(a.botin) || 0;
      r = { n, total: botin, botinPP: botin / d, bolsas: 0, bolsasPP: 0, suelo: 0, porPersona: botin / d, mia: botin / d, fama: 0, crefi: 0 };
    }
    r.divide = divide;
    r.gremio = gremio;
    r.perdida = perdida;
    r.muerte = !!a.muerte;
    r.negra = isNegra(a);
    r.poderio = r.negra ? Number(a.poderio) || 0 : 0;
    r.valor = r.negra ? Number(a.puntosValor) || 0 : 0;
    r.neto = r.mia - perdida;
    return r;
  }

  /** ¿Botín sin vender? Solo en grupales y cofres de los Caminos; las antiguas cuentan como vendidas */
  function sinVender(a) {
    return !!((TBY[a.tipo] || {}).bolsas && a.botinPendiente);
  }

  /** Lo que cada jugador tiene por cobrar del botín sin vender, sumando todas las actividades.
      { yo, gremio, jugadores: { id: { v, n } }, acts: [actividades sin vender] } */
  function porCobrar() {
    const out = { yo: 0, gremio: 0, total: 0, jugadores: {}, acts: [] };
    for (const a of db().actividades) {
      if (!sinVender(a)) continue;
      const c = calc(a);
      const botin = Number(a.plataBotin) || 0;
      if (!botin) continue;
      out.acts.push(a);
      out.total += botin;
      out.yo += c.botinPP;
      if (!c.divide) continue; // sin dividir, todo el botín es mío
      out.gremio += c.botinPP * c.gremio;
      for (const pid of a.participantes || []) {
        const j = (out.jugadores[pid] = out.jugadores[pid] || { v: 0, n: 0 });
        j.v += c.botinPP; j.n++;
      }
    }
    out.acts.sort((x, y) => when(y) - when(x));
    return out;
  }

  /** Momento de la actividad (fecha + hora; las antiguas sin hora usan la hora en que se crearon) */
  function when(a) {
    let hora = a.hora;
    if (!hora && a.creado) {
      const d = new Date(a.creado);
      hora = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    }
    return new Date(`${a.fecha || U.today()}T${hora || '12:00'}`);
  }

  const PERIODOS = { '24h': 'Últimas 24 h', '7d': '7 días', '30d': '30 días', all: 'Desde siempre' };

  function periodStart(per) {
    const now = Date.now();
    if (per === '24h') return new Date(now - 24 * 3600e3);
    if (per === '7d') return new Date(now - 7 * 86400e3);
    if (per === '30d') return new Date(now - 30 * 86400e3);
    return null;
  }

  function dayStart(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function dm(d) { return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); }

  /** Periodos del eje X según el filtro elegido */
  function buckets(per, list) {
    const now = new Date();
    const out = [];
    if (per === '24h') {
      const end = new Date(now); end.setMinutes(0, 0, 0);
      for (let i = 23; i >= 0; i--) {
        const s = new Date(end.getTime() - i * 3600e3);
        out.push({ s: s, e: new Date(s.getTime() + 3600e3), label: String(s.getHours()).padStart(2, '0') + 'h',
          tip: dm(s) + ' ' + String(s.getHours()).padStart(2, '0') + ':00' });
      }
      return out;
    }
    let first;
    if (per === '7d' || per === '30d') {
      first = dayStart(new Date(now.getTime() - ((per === '7d' ? 7 : 30) - 1) * 86400e3));
    } else {
      const ts = list.map((a) => when(a).getTime());
      first = dayStart(new Date(ts.length ? Math.min(...ts) : now.getTime()));
    }
    const days = Math.round((dayStart(now) - first) / 86400e3) + 1;
    if (days <= 60) {
      for (let i = 0; i < days; i++) {
        const s = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i);
        out.push({ s: s, e: new Date(s.getFullYear(), s.getMonth(), s.getDate() + 1), label: dm(s), tip: dm(s) + '/' + s.getFullYear() });
      }
    } else if (days <= 400) {
      const s0 = new Date(first); s0.setDate(s0.getDate() - ((s0.getDay() + 6) % 7)); // lunes
      for (let s = s0; s <= now; s = new Date(s.getFullYear(), s.getMonth(), s.getDate() + 7)) {
        out.push({ s: s, e: new Date(s.getFullYear(), s.getMonth(), s.getDate() + 7), label: dm(s), tip: 'Semana del ' + dm(s) + '/' + s.getFullYear() });
      }
    } else {
      for (let s = new Date(first.getFullYear(), first.getMonth(), 1); s <= now; s = new Date(s.getFullYear(), s.getMonth() + 1, 1)) {
        const mm = String(s.getMonth() + 1).padStart(2, '0');
        out.push({ s: s, e: new Date(s.getFullYear(), s.getMonth() + 1, 1), label: mm + '/' + String(s.getFullYear()).slice(2), tip: mm + '/' + s.getFullYear() });
      }
    }
    return out;
  }

  function drawCharts(el, list) {
    const per = renderList.f.periodo;
    const bs = buckets(per, list);
    const up = bs.map(() => 0), down = bs.map(() => 0), fama = bs.map(() => 0), credi = bs.map(() => 0);
    for (const a of list) {
      const t = when(a);
      const i = bs.findIndex((b) => t >= b.s && t < b.e);
      if (i < 0) continue;
      const c = calc(a);
      up[i] += c.mia; down[i] += c.perdida; fama[i] += c.fama; credi[i] += c.crefi;
    }
    const labels = bs.map((b) => b.label), tips = bs.map((b) => b.tip);
    Charts.gainLoss(U.$('#ch-money', el), { labels, tips, up, down });
    // fama ganada en cada periodo (no acumulada), para ver qué días se ha ganado más o menos
    Charts.lines(U.$('#ch-fame', el), {
      labels, tips, dots: true, aria: 'Fama ganada por periodo',
      series: [{ name: 'Fama ganada', cls: 's-fame', values: fama }, { name: 'Credi-fama ganada', cls: 's-credi', values: credi }],
    });
  }

  function render(el, parts) {
    if (parts[0] === 'jugadores') return renderPlayers(el);
    const id = parts[1];
    if (!id) return renderList(el);
    if (id === 'nueva') return renderEditor(el, null);
    const a = db().actividades.find((x) => x.id === id);
    if (!a) { el.innerHTML = '<p class="empty">No existe esa actividad.</p>'; return; }
    return renderEditor(el, a);
  }

  function tipoOptions(sel, withAll) {
    const groups = {};
    TIPOS.forEach((t) => (groups[t.grupo] = groups[t.grupo] || []).push(t));
    return (withAll ? `<option value="">Todas las actividades</option>` : '') +
      Object.entries(groups).map(([g, ts]) => `<optgroup label="${g}">${ts.map((t) =>
        `<option value="${t.id}" ${sel === t.id ? 'selected' : ''}>${t.label}</option>`).join('')}</optgroup>`).join('') +
      (withAll ? `<option value="@pve" ${sel === '@pve' ? 'selected' : ''}>— Todo PvE —</option><option value="@pvp" ${sel === '@pvp' ? 'selected' : ''}>— Todo PvP —</option>` : '');
  }

  function describe(a) {
    const t = TBY[a.tipo] || {};
    const bits = [];
    if (t.kind === 'mazmorra' && a.nivel) bits.push(U.tierLabel(a.nivel, a.nivelEnc));
    if (t.zona && a.zona) bits.push(ZONAS[a.zona]);
    else if (a.zonaNegra) bits.push('Zona negra');
    return bits.join(' · ');
  }

  /* ---------- Listado ---------- */
  function renderList(el) {
    const f = renderList.f || (renderList.f = { tipo: '', jugador: '', periodo: '30d' });
    if (!f.periodo) f.periodo = '30d';
    const desde = periodStart(f.periodo);
    const list = db().actividades.filter((a) => {
      const t = TBY[a.tipo] || {};
      if (f.tipo === '@pve' && t.grupo !== 'PvE') return false;
      if (f.tipo === '@pvp' && t.grupo !== 'PvP') return false;
      if (f.tipo && f.tipo[0] !== '@' && a.tipo !== f.tipo) return false;
      if (f.jugador && !(a.participantes || []).includes(f.jugador)) return false;
      if (desde && when(a) < desde) return false;
      return true;
    }).sort((x, y) => when(y) - when(x) || y.creado - x.creado);
    const cs = list.map(calc);

    el.innerHTML = `
      <div class="page-head">
        <h1>Actividades PvE y PvP</h1>
        <div class="actions"><a class="btn" href="#/jugadores">Jugadores (${db().jugadores.length})</a>
          <a class="btn primary" href="#/actividades/nueva">+ Nueva actividad</a></div>
      </div>
      <div class="filters card">
        <label>Tipo<select id="f-tipo">${tipoOptions(f.tipo, true)}</select></label>
        <label>Con<select id="f-jug"><option value="">Cualquiera</option>${db().jugadores.slice().sort(byName).map((p) =>
          `<option value="${p.id}" ${f.jugador === p.id ? 'selected' : ''}>${U.esc(p.nombre)}</option>`).join('')}</select></label>
        <div class="seg" role="group" aria-label="Periodo">${Object.entries(PERIODOS).map(([k, l]) =>
          `<button type="button" data-per="${k}" class="${f.periodo === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      </div>

      <section class="card">
        <h2>Estadísticas · ${PERIODOS[f.periodo]}</h2>
        <div class="stats">
          <div class="stat"><span>Actividades</span><b>${list.length}</b></div>
          <div class="stat"><span>${ico('plata')}Plata ganada</span><b>${U.fmt(U.sum(cs, (c) => c.mia))}</b></div>
          <div class="stat"><span>${ico('plata')}Plata perdida</span><b>${U.fmt(U.sum(cs, (c) => c.perdida))}</b></div>
          <div class="stat"><span>${ico('plata')}Balance neto</span><b class="${U.sum(cs, (c) => c.neto) < 0 ? 'neg' : 'pos'}">${U.fmtSigned(U.sum(cs, (c) => c.neto))}</b></div>
          <div class="stat"><span>Muertes</span><b>${cs.filter((c) => c.muerte).length}</b></div>
        </div>
        <div class="stats stats-4">
          <div class="stat"><span>${ico('fama')}Fama</span><b>${U.fmt(U.sum(cs, (c) => c.fama))}</b></div>
          <div class="stat"><span>${ico('credifama')}Credi-fama</span><b>${U.fmt(U.sum(cs, (c) => c.crefi))}</b></div>
          <div class="stat"><span>${ico('poderio')}Poderío</span><b>${U.fmt(U.sum(cs, (c) => c.poderio))}</b></div>
          <div class="stat"><span>${ico('valor')}Puntos de valor</span><b>${U.fmt(U.sum(cs, (c) => c.valor))}</b></div>
        </div>
        <div class="charts">
          <div>
            <h3>Plata ganada y perdida</h3>
            <div class="legend"><span><i class="sw s-gain"></i>Ganada (mi parte)</span><span><i class="sw s-loss"></i>Perdida en muertes</span></div>
            <div class="chart-box" id="ch-money"></div>
          </div>
          <div>
            <h3>Fama ganada</h3>
            <div class="legend"><span><i class="sw s-fame"></i>Fama</span><span><i class="sw s-credi"></i>Credi-fama</span></div>
            <div class="chart-box" id="ch-fame"></div>
          </div>
        </div>
      </section>
      ${pendHTML()}
      ${list.length ? `<div class="table-wrap"><table class="tbl hover">
        <thead><tr><th>Fecha</th><th>Actividad</th><th>Detalle</th><th>Con</th><th class="r">Botín total</th><th class="r">Por persona</th><th class="r">${ico('plata')}Mi parte</th><th class="r">Perdido</th><th class="r">${ico('fama')}Fama</th></tr></thead>
        <tbody>${list.map((a, i) => `<tr data-go="#/actividades/${a.id}" tabindex="0">
          <td>${U.fmtDate(a.fecha)}${a.hora ? ` <span class="muted small">${a.hora}</span>` : ''}</td>
          <td><span class="tag tag-${(TBY[a.tipo] || {}).grupo === 'PvP' ? 'pvp' : 'pve'}">${U.esc((TBY[a.tipo] || {}).label || a.tipo)}</span></td>
          <td>${U.esc(describe(a))}${sinVender(a) ? ' <span class="tag tag-pend" title="El botín aún no se ha vendido">Sin vender</span>' : ''}</td>
          <td class="who">${cs[i].gremio ? `<span class="chip chip-gremio">Gremio · ${cs[i].gremio}</span>` : ''}${(a.participantes || []).map((p) => `<span class="chip">${U.esc(playerName(p))}</span>`).join('') || (cs[i].gremio ? '' : '<span class="muted">Solo</span>')}</td>
          <td class="r">${U.fmt(cs[i].total)}</td>
          <td class="r">${cs[i].divide ? U.fmt(cs[i].porPersona) : '<span class="muted" title="El botín no se ha dividido">Sin dividir</span>'}</td>
          <td class="r"><b>${U.fmt(cs[i].mia)}</b></td>
          <td class="r">${cs[i].muerte ? `<span class="neg" title="Muerte">☠ ${U.fmt(cs[i].perdida)}</span>` : '—'}</td>
          <td class="r">${cs[i].fama ? U.fmt(cs[i].fama) : '—'}</td></tr>`).join('')}</tbody>
      </table></div>` : '<p class="empty">No hay actividades con estos filtros.</p>'}`;

    const upd = () => {
      f.tipo = U.$('#f-tipo', el).value; f.jugador = U.$('#f-jug', el).value;
      renderList(el);
    };
    ['#f-tipo', '#f-jug'].forEach((s) => U.$(s, el).addEventListener('change', upd));
    U.$$('[data-per]', el).forEach((b) => b.addEventListener('click', () => { f.periodo = b.dataset.per; renderList(el); }));
    U.$$('[data-vendido]', el).forEach((b) => b.addEventListener('click', () => {
      const ids = b.dataset.vendido === '@all' ? porCobrar().acts.map((a) => a.id) : [b.dataset.vendido];
      if (ids.length > 1 && !confirm(`¿Marcar el botín de las ${ids.length} actividades como vendido? Se borrará todo lo que hay por cobrar.`)) return;
      for (const a of db().actividades) if (ids.includes(a.id)) delete a.botinPendiente;
      Store.save();
      U.toast(ids.length > 1 ? 'Todo el botín marcado como vendido' : 'Botín marcado como vendido', 'ok');
      renderList(el);
    }));
    drawCharts(el, list);
    window.onresize = () => { if (U.$('#ch-money')) drawCharts(el, list); };
  }

  /** Tarjeta con lo que cada uno tiene por cobrar del botín que aún no se ha vendido */
  function pendHTML() {
    const pc = porCobrar();
    if (!pc.acts.length) return '';
    const filas = Object.entries(pc.jugadores).map(([id, j]) => ({ n: playerName(id), v: j.v, k: j.n }))
      .sort((x, y) => y.v - x.v || x.n.localeCompare(y.n, 'es'));
    return `<section class="card pend">
      <div class="card-head"><h2>${ico('plata')}Botín sin vender · por cobrar</h2>
        <button class="btn small" data-vendido="@all">Marcar todo como vendido</button></div>
      <p class="hint">Suma la parte del botín de cada uno en las grupales y cofres de los Caminos marcados como «sin vender». Cuando lo vendáis, márcalos como vendidos.</p>
      <div class="pend-grid">
        <table class="tbl">
          <thead><tr><th>Jugador</th><th class="r">Actividades</th><th class="r">Por cobrar</th></tr></thead>
          <tbody>${filas.map((f) => `<tr><td>${U.esc(f.n)}</td><td class="r">${f.k}</td><td class="r"><b>${U.fmt(f.v)}</b></td></tr>`).join('')}
            ${pc.gremio ? `<tr><td><span class="chip chip-gremio">Gremio</span></td><td class="r">—</td><td class="r"><b>${U.fmt(pc.gremio)}</b></td></tr>` : ''}
            <tr class="muted"><td>Tu parte</td><td class="r">${pc.acts.length}</td><td class="r">${U.fmt(pc.yo)}</td></tr></tbody>
          <tfoot><tr><td>Botín total sin vender</td><td></td><td class="r"><b>${U.fmt(pc.total)}</b></td></tr></tfoot>
        </table>
        <ul class="pend-acts">${pc.acts.map((a) => `<li>
          <a href="#/actividades/${a.id}"><b>${U.esc((TBY[a.tipo] || {}).label)}</b>
            <span class="muted small">${U.fmtDate(a.fecha)} · ${U.fmt(a.plataBotin)} · ${(a.participantes || []).map(playerName).map(U.esc).join(', ') || 'solo'}</span></a>
          <button class="btn small" data-vendido="${a.id}">Vendido</button></li>`).join('')}</ul>
      </div>
    </section>`;
  }

  function byName(a, b) { return a.nombre.localeCompare(b.nombre, 'es'); }

  /* ---------- Editor ---------- */
  function renderEditor(el, a) {
    const isNew = !a;
    const v = a ? Object.assign({}, a) : { tipo: 'grupal', fecha: U.today(), hora: U.nowTime(), participantes: [], nivel: 6, nivelEnc: 0, zona: 'negra', zonaNegra: false };
    let selected = new Set(v.participantes || []);

    el.innerHTML = `
      <div class="page-head"><div><a href="#/actividades" class="back">← Actividades</a>
        <h1>${isNew ? 'Nueva actividad' : 'Editar actividad'}</h1></div></div>
      <form class="card form" id="f-act" autocomplete="off">
        <div class="grid3">
          <label>Actividad<select name="tipo">${tipoOptions(v.tipo)}</select></label>
          <label>Fecha y hora <small>(se rellena sola)</small><span class="row"><input type="date" name="fecha" value="${U.esc(v.fecha)}"><input type="time" name="hora" value="${U.esc(v.hora || '')}"></span></label>
          <label class="k-mazmorra">Nivel
            <span class="row"><select name="nivel">${[1, 2, 3, 4, 5, 6, 7, 8].map((x) => `<option value="${x}" ${Number(v.nivel) === x ? 'selected' : ''}>T${x}</option>`).join('')}</select>
            <select name="nivelEnc">${[0, 1, 2, 3, 4].map((x) => `<option value="${x}" ${Number(v.nivelEnc || 0) === x ? 'selected' : ''}>.${x}</option>`).join('')}</select></span></label>
          <label class="k-zona">Zona<select name="zona">${Object.entries(ZONAS).map(([k, l]) => `<option value="${k}" ${v.zona === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        </div>

        <div class="grid4">
          <label class="chk k-negrachk"><input type="checkbox" name="zonaNegra" ${v.zonaNegra ? 'checked' : ''}> Hecha en zona negra</label>
          <label class="k-negra">${ico('poderio')}Poderío${U.numInput('poderio', v.poderio)}</label>
          <label class="k-negra">${ico('valor')}Puntos de valor${U.numInput('puntosValor', v.puntosValor)}</label>
        </div>

        <div class="grid4 k-mazmorra">
          <label>${ico('fama')}Fama${U.numInput('fama', v.fama)}</label>
          <label>${ico('credifama')}Credi-fama${U.numInput('crefiFama', v.crefiFama)}</label>
          <label>${ico('plata')}Plata del suelo <small>(solo mía)</small>${U.numInput('plataSuelo', v.plataSuelo)}</label>
          <label>${ico('plata')}Plata de botín <small>(se reparte)</small>${U.numInput('plataBotin', v.plataBotin)}</label>
        </div>
        <div class="grid4 k-bolsas">
          <label>${ico('plata')}Bolsas de plata <small>(se reparten si divides el botín)</small>${U.numInput('plataBolsas', v.plataBolsas)}</label>
          <label class="chk span3"><input type="checkbox" name="vendido" ${v.botinPendiente ? '' : 'checked'}> Botín ya vendido
            <small>(si no, la parte de botín de cada compañero se suma a lo que tiene por cobrar)</small></label>
        </div>
        <div class="grid4 k-botin">
          <label>${ico('plata')}Botín total${U.numInput('botin', v.botin)}</label>
        </div>

        <div class="death">
          <label class="chk"><input type="checkbox" name="muerte" ${v.muerte ? 'checked' : ''}> He muerto en esta actividad</label>
          <label class="k-muerte">${ico('plata')}Plata perdida${U.numInput('plataPerdida', v.plataPerdida, 'placeholder="Valor del equipo / botín perdido"')}</label>
        </div>

        <div class="k-party">
          <h2>Con quién</h2>
          <p class="hint" id="party-hint"></p>
          <div class="players" id="pl"></div>
          <div class="gremio-row k-gremio">
            <label class="chk"><input type="checkbox" name="conGremio" ${v.gremio ? 'checked' : ''}> Con un gremio</label>
            <label class="k-gremio-n">Personas del gremio <small>(sin contarte a ti ni a los jugadores marcados)</small>${U.numInput('gremio', v.gremio || '', 'placeholder="p. ej. 20"')}</label>
          </div>
          <label class="chk k-dividir"><input type="checkbox" name="dividir" ${v.noDividir ? '' : 'checked'}> Dividir el botín entre los participantes <small>(si lo desmarcas, todo el botín cuenta como tuyo)</small></label>
          <div class="row add-player"><input type="text" id="np" placeholder="Nombre de un jugador nuevo"><button type="button" class="btn small" id="np-add">+ Añadir jugador</button></div>
        </div>

        <div class="calc-box" id="res"></div>

        <label>Notas<textarea name="notas" rows="2">${U.esc(v.notas || '')}</textarea></label>
        <div class="form-foot"><div></div>
          <div class="actions">${!isNew ? '<button type="button" class="btn danger" id="del">Eliminar</button>' : ''}
            <a class="btn" href="#/actividades">Cancelar</a><button class="btn primary save" type="button">Guardar</button></div></div>
      </form>`;

    const form = U.$('#f-act', el);

    const drawPlayers = () => {
      const list = db().jugadores.slice().sort(byName);
      U.$('#pl', form).innerHTML = list.length ? list.map((p) =>
        `<label class="pchip ${selected.has(p.id) ? 'on' : ''}"><input type="checkbox" value="${p.id}" ${selected.has(p.id) ? 'checked' : ''}>${U.esc(p.nombre)}</label>`).join('')
        : '<span class="muted">Aún no hay jugadores. Añade el primero abajo.</span>';
    };

    const read = () => {
      const fd = new FormData(form);
      const o = {
        tipo: fd.get('tipo'), fecha: fd.get('fecha') || U.today(), hora: fd.get('hora') || '',
        muerte: !!fd.get('muerte'),
        participantes: Array.from(selected), notas: fd.get('notas') || '',
      };
      if (fd.get('conGremio')) { const g = Math.round(U.parseNum(fd.get('gremio'))); if (g > 0) o.gremio = g; }
      if (!fd.get('dividir') && (o.participantes.length || o.gremio)) o.noDividir = true;
      const t = TBY[o.tipo];
      if (t.solo) o.participantes = [];
      if (!t.zona) o.zonaNegra = !!fd.get('zonaNegra');
      if (t.kind === 'mazmorra') {
        o.nivel = Number(fd.get('nivel')); o.nivelEnc = Number(fd.get('nivelEnc'));
        o.fama = U.parseNum(fd.get('fama')); o.crefiFama = U.parseNum(fd.get('crefiFama'));
        o.plataSuelo = U.parseNum(fd.get('plataSuelo')); o.plataBotin = U.parseNum(fd.get('plataBotin'));
        if (t.bolsas) {
          o.plataBolsas = U.parseNum(fd.get('plataBolsas'));
          if (!fd.get('vendido')) o.botinPendiente = true;
        }
      } else {
        o.botin = U.parseNum(fd.get('botin'));
      }
      if (t.zona) o.zona = fd.get('zona');
      if (o.muerte) o.plataPerdida = U.parseNum(fd.get('plataPerdida'));
      if (isNegra(o)) { o.poderio = U.parseNum(fd.get('poderio')); o.puntosValor = U.parseNum(fd.get('puntosValor')); }
      return o;
    };

    const refresh = () => {
      const tipo = U.$('[name=tipo]', form).value;
      const t = TBY[tipo];
      U.$$('.k-mazmorra', form).forEach((x) => (x.hidden = t.kind !== 'mazmorra'));
      U.$$('.k-botin', form).forEach((x) => (x.hidden = t.kind === 'mazmorra'));
      U.$$('.k-bolsas', form).forEach((x) => (x.hidden = !t.bolsas));
      U.$$('.k-zona', form).forEach((x) => (x.hidden = !t.zona));
      U.$('.k-muerte', form).hidden = !U.$('[name=muerte]', form).checked;
      U.$('.k-negrachk', form).hidden = !!t.zona;
      const o = read();
      U.$$('.k-negra', form).forEach((x) => (x.hidden = !isNegra(o)));
      U.$('.k-party', form).hidden = !!t.solo;
      const conGremio = U.$('[name=conGremio]', form).checked;
      U.$('.k-gremio', form).hidden = !!t.companeros;
      U.$('.k-gremio-n', form).hidden = !conGremio;
      U.$('.k-dividir', form).hidden = !selected.size && !(conGremio && U.parseNum(U.$('[name=gremio]', form).value) > 0);
      U.$('#party-hint', form).textContent = t.companeros
        ? `Elige a tu compañero (${t.companeros}).`
        : 'Tú cuentas siempre en el reparto. Marca a los compañeros que han participado o, si vas con un gremio, indica cuántas personas sois.';
      const c = calc(o);
      const extra = c.negra ? `<div><span>${ico('poderio')}Poderío</span><b>${U.fmt(c.poderio)}</b></div>
           <div><span>${ico('valor')}Puntos de valor</span><b>${U.fmt(c.valor)}</b></div>` : '';
      const loss = c.muerte ? `<div><span>− Plata perdida</span><b class="neg">${U.fmt(c.perdida)}</b></div>
           <div class="hl"><span>Mi balance neto</span><b>${U.fmtSigned(c.neto)}</b></div>` : '';
      const pend = sinVender(o) && c.divide && c.n > 1 && c.botinPP
        ? `<div class="hl"><span>Por cobrar cada compañero</span><b>${U.fmt(c.botinPP)}</b></div>` : '';
      U.$('#res', form).innerHTML = t.kind === 'mazmorra'
        ? `<div><span>Participantes</span><b>${c.n}</b></div>
           <div><span>${c.divide ? 'Botín ÷ ' + c.n : 'Botín (sin dividir)'}</span><b>${U.fmt(c.botinPP)}</b></div>
           ${t.bolsas ? `<div><span>+ ${c.divide ? 'Bolsas de plata ÷ ' + c.n : 'Bolsas de plata (sin dividir)'}</span><b>${U.fmt(c.bolsasPP)}</b></div>` : ''}
           <div><span>+ Plata del suelo</span><b>${U.fmt(c.suelo)}</b></div>
           <div class="hl"><span>${ico('plata')}Mi plata total</span><b>${U.fmt(c.mia)}</b></div>${pend}${loss}${extra}`
        : `<div><span>Participantes</span><b>${c.n}</b></div>
           <div><span>Botín total</span><b>${U.fmt(c.total)}</b></div>
           <div class="hl"><span>${ico('plata')}${c.divide ? 'Parte por persona' : 'Mi parte (sin dividir)'}</span><b>${U.fmt(c.porPersona)}</b></div>${loss}${extra}`;
    };

    form.addEventListener('input', refresh);
    form.addEventListener('change', (e) => {
      if (e.target.matches('#pl input[type=checkbox]')) {
        e.target.checked ? selected.add(e.target.value) : selected.delete(e.target.value);
        e.target.closest('.pchip').classList.toggle('on', e.target.checked);
      }
      refresh();
    });
    const addPlayer = () => {
      const inp = U.$('#np', form);
      const p = ensurePlayer(inp.value);
      if (!p) return;
      selected.add(p.id);
      inp.value = '';
      drawPlayers(); refresh();
    };
    U.$('#np-add', form).addEventListener('click', addPlayer);
    U.$('#np', form).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addPlayer(); } });

    U.onSave(form, () => {
      const o = read();
      const tt = TBY[o.tipo];
      if (tt.companeros && o.participantes.length !== tt.companeros) {
        alert(`En ${tt.label} tienes que elegir ${tt.companeros === 1 ? 'a tu compañero' : tt.companeros + ' compañeros'} (has marcado ${o.participantes.length}).`);
        return;
      }
      if (isNew) {
        a = Object.assign({ id: U.uid(), creado: Date.now() }, o);
        db().actividades.push(a);
      } else {
        // conservar solo los campos del tipo actual
        Object.keys(a).forEach((k) => { if (!['id', 'creado'].includes(k)) delete a[k]; });
        Object.assign(a, o);
      }
      Store.save();
      U.toast('Actividad guardada', 'ok');
      location.hash = '#/actividades';
    });
    const del = U.$('#del', form);
    if (del) del.addEventListener('click', () => {
      if (!confirm('¿Eliminar esta actividad?')) return;
      db().actividades = db().actividades.filter((x) => x.id !== a.id);
      Store.save();
      location.hash = '#/actividades';
    });

    drawPlayers();
    refresh();
  }

  function ensurePlayer(name) {
    name = String(name || '').trim();
    if (!name) return null;
    let p = db().jugadores.find((x) => x.nombre.toLowerCase() === name.toLowerCase());
    if (!p) {
      p = { id: U.uid(), nombre: name };
      db().jugadores.push(p);
      Store.save();
    }
    return p;
  }

  /* ---------- Jugadores ---------- */
  function renderPlayers(el) {
    const stats = {};
    for (const a of db().actividades) {
      const c = calc(a);
      for (const pid of a.participantes || []) {
        const s = (stats[pid] = stats[pid] || { n: 0, plata: 0, ultima: '' });
        s.n++; s.plata += c.porPersona;
        if ((a.fecha || '') > s.ultima) s.ultima = a.fecha;
      }
    }
    const pc = porCobrar().jugadores;
    const list = db().jugadores.slice().sort((a, b) => ((stats[b.id] || {}).n || 0) - ((stats[a.id] || {}).n || 0) || byName(a, b));
    el.innerHTML = `
      <div class="page-head"><div><a href="#/actividades" class="back">← Actividades</a><h1>Jugadores</h1></div></div>
      <div class="card">
        <div class="row add-player"><input type="text" id="np" placeholder="Nombre del jugador"><button class="btn primary small" id="np-add">+ Añadir</button></div>
        ${list.length ? `<table class="tbl">
          <thead><tr><th>Jugador</th><th class="r">Actividades juntos</th><th class="r">Plata que se ha llevado</th><th class="r">Por cobrar <small class="muted">(botín sin vender)</small></th><th>Última</th><th></th></tr></thead>
          <tbody>${list.map((p) => {
            const s = stats[p.id] || { n: 0, plata: 0, ultima: '' };
            return `<tr><td><input type="text" class="pname" data-id="${p.id}" value="${U.esc(p.nombre)}"></td>
              <td class="r">${s.n}</td><td class="r">${U.fmt(s.plata)}</td><td class="r">${pc[p.id] ? `<b>${U.fmt(pc[p.id].v)}</b>` : '—'}</td><td>${U.fmtDate(s.ultima)}</td>
              <td class="r"><button class="btn small" data-filter="${p.id}">Ver actividades</button>
                <button class="icon-btn" data-del="${p.id}" title="Eliminar">✕</button></td></tr>`;
          }).join('')}</tbody></table>` : '<p class="empty">Todavía no hay jugadores.</p>'}
      </div>`;

    const add = () => { if (ensurePlayer(U.$('#np', el).value)) renderPlayers(el); };
    U.$('#np-add', el).addEventListener('click', add);
    U.$('#np', el).addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
    U.$$('.pname', el).forEach((inp) => inp.addEventListener('change', () => {
      const p = player(inp.dataset.id);
      const nn = inp.value.trim();
      if (!nn) { inp.value = p.nombre; return; }
      p.nombre = nn; Store.save(); U.toast('Nombre actualizado', 'ok');
    }));
    U.$$('[data-del]', el).forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.del;
      const n = (stats[id] || {}).n || 0;
      if (n) { alert(`No se puede eliminar: aparece en ${n} actividad(es). Puedes renombrarlo.`); return; }
      if (!confirm('¿Eliminar este jugador?')) return;
      db().jugadores = db().jugadores.filter((p) => p.id !== id);
      Store.save(); renderPlayers(el);
    }));
    U.$$('[data-filter]', el).forEach((b) => b.addEventListener('click', () => {
      renderList.f = { tipo: '', jugador: b.dataset.filter, periodo: 'all' };
      location.hash = '#/actividades';
    }));
  }

  window.Actividades = { render: render, calc: calc, when: when, porCobrar: porCobrar, describe: (a) => (TBY[a.tipo] || {}).label || a.tipo, TIPOS: TIPOS };
})();
