/* Apartado de islas: islas, parcelas y registro diario de cosechas */
(function () {
  'use strict';

  const FARM = (window.ALBION_DATA && window.ALBION_DATA.farm) || {};
  const MAX_NIVEL = 6;
  const MAX_PARCELAS = 16;
  /** Parcelas (cultivo + edificio) de una isla personal según su nivel; el usuario puede cambiarlo */
  const PARCELAS_NIVEL = { 1: 1, 2: 3, 3: 6, 4: 9, 5: 12, 6: 16 };

  const TIPOS = {
    vacia: { n: 'Vacía', short: '—' },
    cultivo: { n: 'Granja (cultivos)', short: 'Granja', farm: 'cultivo' },
    hierba: { n: 'Huerto de hierbas', short: 'Huerto', farm: 'hierba' },
    pasto: { n: 'Pasto (animales)', short: 'Pasto', farm: 'pasto' },
    criadero: { n: 'Criadero (monturas)', short: 'Criadero', farm: 'criadero' },
    edificio: { n: 'Edificio / otro', short: 'Edificio' },
  };

  function db() {
    const d = Store.data;
    d.islas = d.islas || [];
    d.islaDias = d.islaDias || [];
    d.ajustes.islaPrecios = d.ajustes.islaPrecios || {};
    return d;
  }
  function ico(name) { return `<img class="ico" src="img/${name}.png" alt="">`; }
  function farmName(id) { return FARM[id] ? FARM[id].n : id || '—'; }
  function isAnimal(id) { const f = FARM[id]; return !!f && (f.k === 'pasto' || f.k === 'criadero'); }

  /** Semillas/crías que se recuperan de media por cada una plantada */
  function expectedReturn(id, foco) {
    const f = FARM[id];
    if (!f) return 0;
    return f.c + (foco ? f.b : 0);
  }

  function canFeed(tipo) { return tipo === 'cultivo' || tipo === 'hierba'; }

  const CIUDADES = ['Bridgewatch', 'Fort Sterling', 'Lymhurst', 'Martlock', 'Thetford', 'Caerleon', 'Brecilien'];
  /** Color característico de cada ciudad (tarjeta de la isla en la vista general) */
  const CIUDAD_COLOR = [
    [/bridge/, 'bridgewatch'], [/sterling|forster/, 'fortsterling'], [/lym/, 'lymhurst'],
    [/martlock/, 'martlock'], [/thet|tetf/, 'thetford'], [/caerl/, 'caerleon'], [/breci/, 'brecilien'],
  ];
  function ciudadKey(c) {
    const n = (c || '').toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
    const hit = n && CIUDAD_COLOR.find(([re]) => re.test(n));
    return hit ? hit[1] : '';
  }
  /** Nombre automático: «Ciudad - Dueño» (solo si el usuario no ha escrito uno) */
  function autoNombre(ciudad, dueno) {
    return [ciudad, dueno].map((x) => (x || '').trim()).filter(Boolean).join(' - ');
  }
  /** Dueño a mostrar: en las islas propias, el nombre del usuario con «(tú)» */
  function duenoLabel(i) {
    if (i.propia) return ((Store.data.ajustes.usuario || '').trim() || 'Yo') + ' (tú)';
    return (i.dueno || '').trim();
  }
  function islaNombre(i) { return (i.nombre || '').trim() || autoNombre(i.ciudad, duenoLabel(i)) || 'Isla'; }
  function islaById(id) { return id ? db().islas.find((x) => x.id === id) : null; }
  function islaLabel(id) {
    if (!id) return 'Sin isla asignada';
    const i = islaById(id);
    if (!i) return 'Isla eliminada';
    const n = islaNombre(i);
    return n + (i.ciudad && !n.includes(i.ciudad) ? ' · ' + i.ciudad : '');
  }
  /** Precios recordados por isla (cada ciudad tiene su mercado). Si no hay, usa los antiguos generales. */
  function bucket(key, islaId) {
    const all = db().ajustes[key] = db().ajustes[key] || {};
    return all[islaId || '_'] = all[islaId || '_'] || {};
  }
  function precioItem(islaId, item) { return bucket('islaPreciosIsla', islaId)[item] || db().ajustes.islaPrecios[item] || {}; }
  function precioComida(islaId, prod) { return bucket('islaComidaIsla', islaId)[prod] || (db().ajustes.islaComida || {})[prod] || ''; }


  /** Dueños ya usados en otras islas + jugadores guardados */
  function duenosConocidos() {
    const set = new Set(db().islas.map((i) => (i.dueno || '').trim()).filter(Boolean));
    (Store.data.jugadores || []).forEach((p) => p.nombre && set.add(p.nombre));
    return [...set].sort((a, b) => a.localeCompare(b, 'es'));
  }

  function farmOptions(kind, sel) {
    const ids = Object.keys(FARM).filter((id) => !kind || FARM[id].k === kind)
      .sort((a, b) => FARM[a].t - FARM[b].t || FARM[a].n.localeCompare(FARM[b].n, 'es'));
    return `<option value="">— Elige —</option>` + ids.map((id) =>
      `<option value="${id}" ${sel === id ? 'selected' : ''}>T${FARM[id].t} · ${U.esc(FARM[id].n)}</option>`).join('');
  }

  /* ---------- Cálculos del registro diario ---------- */
  function lineCalc(l) {
    const sembrado = Number(l.sembrado) || 0;
    const devueltas = Number(l.devueltas) || 0;
    const perdidas = Math.max(0, sembrado - devueltas);
    const coste = perdidas * (Number(l.precioSemilla) || 0);
    const extras = U.sum(l.extras || [], (x) => (Number(x.cantidad) || 0) * (Number(x.precio) || 0));
    const ingreso = (l.alimento ? 0 : (Number(l.cosechado) || 0) * (Number(l.precioVenta) || 0)) + extras;
    return { sembrado, devueltas, perdidas, sobran: Math.max(0, devueltas - sembrado), coste, ingreso, extras };
  }

  /** Impuesto de venta del día. Los registros antiguos sin impuesto guardado usan la casilla Premium */
  function taxIsla(d) {
    return U.taxRate(d && d.impuesto ? d : U.taxDefault());
  }

  function dayCalc(d) {
    const ls = (d.lineas || []).map((l) => Object.assign({ animal: isAnimal(l.item) }, lineCalc(l)));
    const ingresos = U.sum(ls, (x) => x.ingreso);
    const semillas = U.sum(ls, (x) => x.coste);
    const otros = U.sum(d.otros || [], (x) => x.importe);
    const comida = U.sum(d.comida || [], (x) => (Number(x.cantidad) || 0) * (Number(x.precio) || 0));
    return {
      ingresos, semillas, otros, comida, impuestos: ingresos * taxIsla(d),
      neto: ingresos * (1 - taxIsla(d)) - semillas - comida - otros,
      semPerdidas: U.sum(ls.filter((x) => !x.animal), (x) => x.perdidas),
      criasPerdidas: U.sum(ls.filter((x) => x.animal), (x) => x.perdidas),
      alimento: U.sum((d.lineas || []).filter((l) => l.alimento), (l) => Number(l.cosechado) || 0),
    };
  }

  function when(d) { return new Date(`${d.fecha}T${d.hora || '12:00'}`); }

  /* ---------- Router ---------- */
  function render(el, parts) {
    db();
    if (parts[1] === 'isla') {
      const isla = parts[2] === 'nueva' ? null : db().islas.find((x) => x.id === parts[2]);
      if (parts[2] !== 'nueva' && !isla) { el.innerHTML = '<p class="empty">No existe esa isla.</p>'; return; }
      return renderIsla(el, isla);
    }
    if (parts[1] === 'dia') {
      const dia = parts[2] === 'nuevo' ? null : db().islaDias.find((x) => x.id === parts[2]);
      if (parts[2] !== 'nuevo' && !dia) { el.innerHTML = '<p class="empty">No existe ese registro.</p>'; return; }
      return renderDia(el, dia, parts[3]);
    }
    return renderMain(el);
  }

  /* ---------- Página principal ---------- */
  const PERIODOS = { '24h': 'Últimas 24 h', '7d': '7 días', '30d': '30 días', all: 'Desde siempre' };
  const PER_MS = { '24h': 24 * 3600e3, '7d': 7 * 86400e3, '30d': 30 * 86400e3 };

  function renderMain(el) {
    const per = renderMain.per || '30d';
    const desde = PER_MS[per] ? new Date(Date.now() - PER_MS[per]) : null;
    const islas = db().islas;
    const sinIsla = db().islaDias.some((d) => !islaById(d.islaId));
    let fIsla = renderMain.isla || '';
    if (fIsla && fIsla !== '_none' && !islaById(fIsla)) fIsla = renderMain.isla = '';
    const matchIsla = (d) => !fIsla || (fIsla === '_none' ? !islaById(d.islaId) : d.islaId === fIsla);
    const dias = db().islaDias.filter((d) => (!desde || when(d) >= desde) && matchIsla(d)).sort((a, b) => when(b) - when(a));
    const cs = dias.map(dayCalc);

    el.innerHTML = `
      <div class="page-head">
        <h1>Islas</h1>
        <div class="actions">
          <a class="btn" href="#/islas/isla/nueva">+ Nueva isla</a>
          <a class="btn primary" href="#/islas/dia/nuevo${fIsla && fIsla !== '_none' ? '/' + fIsla : ''}">+ Registrar cosecha del día</a>
        </div>
      </div>

      <section class="card">
        <div class="card-head"><h2>Resumen · ${PERIODOS[per]}</h2>
          <select id="f-isla" class="sel-isla"><option value="">Todas las islas</option>${islas.map((i) => `<option value="${i.id}" ${fIsla === i.id ? 'selected' : ''}>${U.esc(islaLabel(i.id))}</option>`).join('')}${sinIsla ? `<option value="_none" ${fIsla === '_none' ? 'selected' : ''}>Sin isla asignada</option>` : ''}</select>
          <div class="seg">${Object.entries(PERIODOS).map(([k, l]) => `<button type="button" data-per="${k}" class="${per === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        <div class="stats">
          <div class="stat"><span>${ico('plata')}Ingresos</span><b>${U.fmt(U.sum(cs, (c) => c.ingresos))}</b></div>
          <div class="stat"><span>${ico('plata')}Compra de semillas/crías</span><b>${U.fmt(U.sum(cs, (c) => c.semillas))}</b></div>
          <div class="stat"><span>${ico('plata')}Comida comprada</span><b>${U.fmt(U.sum(cs, (c) => c.comida))}</b></div>
          <div class="stat"><span>${ico('plata')}Otros gastos</span><b>${U.fmt(U.sum(cs, (c) => c.otros))}</b></div>
          <div class="stat"><span>${ico('plata')}Beneficio neto</span><b class="${U.sum(cs, (c) => c.neto) < 0 ? 'neg' : 'pos'}">${U.fmtSigned(U.sum(cs, (c) => c.neto))}</b></div>
        </div>
        <div class="stats stats-2nd">
          <div class="stat"><span>${ico('plata')}Impuestos de venta</span><b>${U.fmt(U.sum(cs, (c) => c.impuestos))}</b></div>
          <div class="stat"><span>Días registrados</span><b>${dias.length}</b></div>
          <div class="stat"><span>Semillas perdidas</span><b>${U.fmt(U.sum(cs, (c) => c.semPerdidas))}</b></div>
          <div class="stat"><span>Crías perdidas</span><b>${U.fmt(U.sum(cs, (c) => c.criasPerdidas))}</b></div>
          <div class="stat"><span>Beneficio medio por día</span><b>${dias.length ? U.fmtSigned(U.sum(cs, (c) => c.neto) / dias.length) : '—'}</b></div>
        </div>
        <h3>Ingresos y gastos por ${per === '24h' ? 'hora' : 'día'}</h3>
        <div class="legend"><span><i class="sw s-gain"></i>Ingresos</span><span><i class="sw s-loss"></i>Semillas, crías, comida, impuestos y otros gastos</span></div>
        <div class="chart-box" id="ch-islas"></div>
      </section>

      <h2>Mis islas (${islas.length})</h2>
      ${islas.length ? `<div class="isla-list">${islas.map(islaCard).join('')}</div>`
        : '<p class="empty">Aún no has añadido ninguna isla. Empieza con “+ Nueva isla”.</p>'}

      <h2>Registro diario</h2>
      ${dias.length ? `<div class="table-wrap"><table class="tbl hover">
        <thead><tr><th>Fecha</th><th>Isla</th><th>Productos</th><th class="r">Ingresos</th><th class="r">Semillas/crías</th><th class="r">Comida</th><th class="r">Impuestos</th><th class="r">Otros</th><th class="r">Neto</th><th class="r">Perdidas</th></tr></thead>
        <tbody>${dias.map((d, i) => `<tr data-go="#/islas/dia/${d.id}" tabindex="0">
          <td>${U.fmtDate(d.fecha)} <span class="muted small">${d.hora || ''}</span></td>
          <td>${U.esc(islaLabel(d.islaId))}</td>
          <td>${(d.lineas || []).slice(0, 4).map((l) => `<span class="chip">${U.esc(farmName(l.item))}</span>`).join('')}${(d.lineas || []).length > 4 ? `<span class="chip muted">+${d.lineas.length - 4}</span>` : ''}</td>
          <td class="r">${U.fmt(cs[i].ingresos)}</td><td class="r">${U.fmt(cs[i].semillas)}</td><td class="r">${U.fmt(cs[i].comida)}</td><td class="r">${U.fmt(cs[i].impuestos)}</td><td class="r">${U.fmt(cs[i].otros)}</td>
          <td class="r"><b class="${cs[i].neto < 0 ? 'neg' : 'pos'}">${U.fmtSigned(cs[i].neto)}</b></td>
          <td class="r">${cs[i].semPerdidas + cs[i].criasPerdidas ? `${U.fmt(cs[i].semPerdidas)} sem. · ${U.fmt(cs[i].criasPerdidas)} crías` : '—'}</td></tr>`).join('')}</tbody>
      </table></div>` : '<p class="empty">Todavía no hay días registrados en este periodo.</p>'}`;

    U.$$('[data-per]', el).forEach((b) => b.addEventListener('click', () => { renderMain.per = b.dataset.per; renderMain(el); }));
    U.$('#f-isla', el).addEventListener('change', (e) => { renderMain.isla = e.target.value; renderMain(el); });
    drawChart(el, per, dias);
    window.onresize = () => { if (U.$('#ch-islas')) drawChart(el, per, dias); };
  }

  function drawChart(el, per, dias) {
    const box = U.$('#ch-islas', el);
    const now = new Date();
    if (per === '24h') {
      const end = new Date(now); end.setMinutes(0, 0, 0);
      const labels = [], tips = [], up = [], down = [];
      const start = end.getTime() - 23 * 3600e3;
      for (let i = 0; i < 24; i++) {
        const h = new Date(start + i * 3600e3);
        const hh = String(h.getHours()).padStart(2, '0');
        labels.push(hh + 'h');
        tips.push(String(h.getDate()).padStart(2, '0') + '/' + String(h.getMonth() + 1).padStart(2, '0') + ' ' + hh + ':00');
        up.push(0); down.push(0);
      }
      for (const d of dias) {
        const i = Math.floor((when(d).getTime() - start) / 3600e3);
        if (i < 0 || i >= 24) continue;
        const c = dayCalc(d);
        up[i] += c.ingresos; down[i] += c.semillas + c.comida + c.impuestos + c.otros;
      }
      return Charts.gainLoss(box, { labels, tips, up, down, upName: 'Ingresos', downName: 'Gastos' });
    }
    let first;
    if (per === 'all') {
      const ts = dias.map((d) => when(d).getTime());
      first = new Date(ts.length ? Math.min(...ts) : now.getTime());
    } else {
      first = new Date(now.getTime() - ((per === '7d' ? 7 : 30) - 1) * 86400e3);
    }
    first = new Date(first.getFullYear(), first.getMonth(), first.getDate());
    const n = Math.max(1, Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - first) / 86400e3) + 1);
    const labels = [], tips = [], up = [], down = [];
    for (let i = 0; i < n; i++) {
      const s = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i);
      const dm = String(s.getDate()).padStart(2, '0') + '/' + String(s.getMonth() + 1).padStart(2, '0');
      labels.push(dm); tips.push(dm + '/' + s.getFullYear()); up.push(0); down.push(0);
    }
    for (const d of dias) {
      const t = when(d);
      const i = Math.floor((new Date(t.getFullYear(), t.getMonth(), t.getDate()) - first) / 86400e3);
      if (i < 0 || i >= n) continue;
      const c = dayCalc(d);
      up[i] += c.ingresos; down[i] += c.semillas + c.comida + c.impuestos + c.otros;
    }
    Charts.gainLoss(box, { labels, tips, up, down, upName: 'Ingresos', downName: 'Gastos' });
  }

  function islaCard(isla) {
    const counts = {};
    isla.parcelas.forEach((p) => { if (p.tipo !== 'vacia') counts[p.tipo] = (counts[p.tipo] || 0) + 1; });
    const ck = ciudadKey(isla.ciudad);
    const dueno = duenoLabel(isla);
    const sub = [isla.ciudad, dueno ? 'Dueño: ' + dueno : ''].filter(Boolean).join(' · ');
    return `<div class="isla-card card ${ck ? 'city city-' + ck : ''}" data-go="#/islas/isla/${isla.id}" tabindex="0" title="Editar isla">
      <div class="card-head"><h3 class="isla-name">${U.esc(islaNombre(isla))}</h3><span class="tag tag-nivel">Nivel ${isla.nivel}</span></div>
      ${sub ? `<p class="muted small isla-city">${U.esc(sub)}</p>` : ''}
      <div class="mini-grid">${isla.parcelas.map((p) => `<i class="pt-${p.tipo}" title="${U.esc(TIPOS[p.tipo].n)}${p.item ? ' · ' + U.esc(farmName(p.item)) : ''}"></i>`).join('')}</div>
      <p class="muted small">${isla.parcelas.length} parcelas · ${Object.entries(counts).map(([k, v]) => `${v} ${TIPOS[k].short.toLowerCase()}`).join(' · ') || 'sin usar'}</p>
      <div class="isla-actions"><a class="btn small primary" href="#/islas/dia/nuevo/${isla.id}">Registrar cosecha</a></div>
    </div>`;
  }

  /* ---------- Editor de isla y parcelas ---------- */
  function renderIsla(el, isla) {
    const isNew = !isla;
    const draft = isla ? JSON.parse(JSON.stringify(isla))
      : { id: U.uid(), nombre: '', ciudad: '', dueno: '', propia: false, nivel: MAX_NIVEL, parcelas: [] };
    if (isNew) for (let i = 0; i < MAX_PARCELAS; i++) draft.parcelas.push(newParcel());
    const sel = new Set();

    el.innerHTML = `
      <div class="page-head"><div><a href="#/islas" class="back">← Islas</a>
        <h1>${isNew ? 'Nueva isla' : U.esc(islaNombre(draft))}</h1></div></div>
      <form class="card form" id="f-isla" autocomplete="off">
        <div class="grid4">
          <label>Nombre <small>(vacío = «Ciudad - Dueño»)</small><input type="text" name="nombre" value="${U.esc(draft.nombre)}" placeholder="${U.esc(autoNombre(draft.ciudad, duenoLabel(draft)) || 'Ciudad - Dueño')}"></label>
          <label>Ciudad <small>(sus precios)</small><input type="text" name="ciudad" list="dl-ciudades" value="${U.esc(draft.ciudad || '')}" placeholder="p. ej. Martlock">
            <datalist id="dl-ciudades">${CIUDADES.map((c) => `<option value="${c}">`).join('')}</datalist></label>
          <label>Dueño<input type="text" name="dueno" list="dl-duenos" value="${U.esc(draft.propia ? duenoLabel(draft) : draft.dueno || '')}" placeholder="p. ej. un compañero" ${draft.propia ? 'disabled' : ''}>
            <datalist id="dl-duenos">${duenosConocidos().map((n) => `<option value="${U.esc(n)}">`).join('')}</datalist></label>
          <label class="chk isla-propia"><input type="checkbox" name="propia" ${draft.propia ? 'checked' : ''}> Es mi isla <small>(el dueño eres tú)</small></label>
          <label>Nivel de la isla<select name="nivel">${[1, 2, 3, 4, 5, 6].map((x) => `<option value="${x}" ${draft.nivel === x ? 'selected' : ''}>Nivel ${x}</option>`).join('')}</select></label>
          <label>Número de parcelas <small>(se pone solo según el nivel; puedes cambiarlo)</small>${U.numInput('nparcelas', draft.parcelas.length)}</label>
        </div>

        <h2>Parcelas</h2>
        <p class="hint">Haz clic en una o varias parcelas para seleccionarlas y configúralas abajo.</p>
        <div class="row sel-tools"><button type="button" class="btn small" id="sel-all">Seleccionar todas</button><button type="button" class="btn small" id="sel-none">Quitar selección</button><span class="muted small" id="sel-count"></span></div>
        <div class="parcel-grid" id="pgrid"></div>

        <div class="parcel-editor card" id="ped"></div>

        <div class="form-foot"><div></div>
          <div class="actions">${!isNew ? '<button type="button" class="btn danger" id="del">Eliminar isla</button>' : ''}
            <a class="btn" href="#/islas">Cancelar</a><button type="button" class="btn primary save">Guardar isla</button></div></div>
      </form>`;

    const form = U.$('#f-isla', el);
    const inDueno = U.$('[name=dueno]', form);
    const inPropia = U.$('[name=propia]', form);
    let duenoAjeno = draft.dueno || '';
    const syncNombre = () => {
      const dueno = inPropia.checked ? duenoLabel({ propia: true }) : inDueno.value;
      U.$('[name=nombre]', form).placeholder = autoNombre(U.$('[name=ciudad]', form).value, dueno) || 'Ciudad - Dueño';
    };
    inPropia.addEventListener('change', () => {
      const go = () => {
        if (inPropia.checked) { duenoAjeno = inDueno.value; inDueno.value = duenoLabel({ propia: true }); inDueno.disabled = true; }
        else { inDueno.value = duenoAjeno; inDueno.disabled = false; }
        syncNombre();
      };
      // Si aún no sabemos cómo te llamas, te lo preguntamos primero
      if (inPropia.checked && !(Store.data.ajustes.usuario || '').trim() && window.Bienvenida) Bienvenida.ask(go);
      else go();
    });
    U.$('[name=ciudad]', form).addEventListener('input', syncNombre);
    U.$('[name=dueno]', form).addEventListener('input', syncNombre);
    const grid = U.$('#pgrid', form);
    const ped = U.$('#ped', form);

    const drawGrid = () => {
      grid.innerHTML = draft.parcelas.map((p, i) => {
        return `<button type="button" class="parcel pt-${p.tipo} ${sel.has(i) ? 'sel' : ''}" data-i="${i}">
          <span class="p-num">${i + 1}</span>
          <span class="p-type">${TIPOS[p.tipo].short}</span>
          <span class="p-item">${p.item ? U.esc(farmName(p.item)) : ''}</span>
          ${p.item ? `<span class="p-qty">× ${U.fmt(p.cantidad)}${p.foco ? ' · foco' : ''}${p.alimento && canFeed(p.tipo) ? ' · alimento' : ''}</span>` : ''}
        </button>`;
      }).join('');
      U.$('#sel-count', form).textContent = sel.size ? `${sel.size} seleccionada(s)` : '';
      drawEditor();
    };

    const drawEditor = () => {
      if (!sel.size) { ped.innerHTML = '<p class="muted">Selecciona una parcela para configurarla.</p>'; return; }
      const first = draft.parcelas[[...sel][0]];
      const kind = TIPOS[first.tipo].farm;
      ped.innerHTML = `
        <h3>Configurar ${sel.size > 1 ? sel.size + ' parcelas' : 'parcela ' + ([...sel][0] + 1)}</h3>
        <div class="grid4">
          <label>Tipo de parcela<select name="p-tipo">${Object.entries(TIPOS).map(([k, t]) => `<option value="${k}" ${first.tipo === k ? 'selected' : ''}>${t.n}</option>`).join('')}</select></label>
          <label ${kind ? '' : 'hidden'}>Qué hay plantado / criando<select name="p-item">${farmOptions(kind, first.item)}</select></label>
          <label ${kind ? '' : 'hidden'}>Cantidad <small>(semillas o crías)</small>${U.numInput('p-cant', first.cantidad)}</label>
          <label class="chk" ${kind ? '' : 'hidden'}><input type="checkbox" name="p-foco" ${first.foco ? 'checked' : ''}> Uso foco al cosechar</label>
        </div>
        <div class="grid4" ${kind ? '' : 'hidden'}>
          <label class="span2">Nota${'<input type="text" name="p-nota" value="' + U.esc(first.nota || '') + '">'}</label>
        </div>
        ${canFeed(first.tipo) ? `<label class="chk"><input type="checkbox" name="p-alimento" ${first.alimento ? 'checked' : ''}> La cosecha es para alimentar a mis animales <small>(no se vende)</small></label>` : ''}
        ${first.item && FARM[first.item] ? `<p class="hint">${U.esc(farmName(first.item))}: se recupera de media un ${U.pct(expectedReturn(first.item, false), 0)} de ${isAnimal(first.item) ? 'crías' : 'semillas'} sin foco y un ${U.pct(expectedReturn(first.item, true), 0)} con foco ·
          produce: ${U.esc(FARM[first.item].pn)}.</p>` : ''}`;
    };

    const apply = (fn) => { sel.forEach((i) => fn(draft.parcelas[i])); drawGrid(); };

    grid.addEventListener('click', (e) => {
      const b = e.target.closest('.parcel');
      if (!b) return;
      const i = Number(b.dataset.i);
      sel.has(i) ? sel.delete(i) : sel.add(i);
      drawGrid();
    });
    U.$('#sel-all', form).addEventListener('click', () => { draft.parcelas.forEach((_, i) => sel.add(i)); drawGrid(); });
    U.$('#sel-none', form).addEventListener('click', () => { sel.clear(); drawGrid(); });

    ped.addEventListener('change', (e) => {
      const n = e.target.name;
      if (n === 'p-tipo') apply((p) => { if (p.tipo !== e.target.value) { p.tipo = e.target.value; p.item = ''; } });
      if (n === 'p-item') apply((p) => { p.item = e.target.value; });
      if (n === 'p-cant') apply((p) => { p.cantidad = U.parseNum(e.target.value); });
      if (n === 'p-foco') apply((p) => { p.foco = e.target.checked; });
      if (n === 'p-alimento') apply((p) => { p.alimento = e.target.checked; });
      if (n === 'p-nota') apply((p) => { p.nota = e.target.value; });
    });
    ped.addEventListener('click', (e) => {
    });

    U.$('[name=nivel]', form).addEventListener('change', (e) => {
      const inp = U.$('[name=nparcelas]', form);
      const n = PARCELAS_NIVEL[Number(e.target.value)];
      if (!n || Number(inp.value) === n) return;
      inp.value = n;
      inp.dispatchEvent(new Event('change', { bubbles: true }));
    });
    U.$('[name=nparcelas]', form).addEventListener('change', (e) => {
      const n = Math.max(1, Math.min(MAX_PARCELAS, Math.round(U.parseNum(e.target.value)) || 1));
      e.target.value = n;
      while (draft.parcelas.length < n) draft.parcelas.push(newParcel());
      if (draft.parcelas.length > n) {
        const extra = draft.parcelas.slice(n).filter((p) => p.tipo !== 'vacia').length;
        if (extra && !confirm(`Se quitarán ${extra} parcela(s) configuradas del final. ¿Continuar?`)) {
          e.target.value = draft.parcelas.length; return;
        }
        draft.parcelas.length = n;
      }
      sel.forEach((i) => { if (i >= n) sel.delete(i); });
      drawGrid();
    });

    U.onSave(form, () => {
      draft.nivel = Number(U.$('[name=nivel]', form).value);
      draft.ciudad = U.$('[name=ciudad]', form).value.trim();
      draft.propia = inPropia.checked;
      draft.dueno = draft.propia ? '' : inDueno.value.trim();
      // Si el nombre queda vacío se muestra «Ciudad - Dueño» (y se actualiza al cambiarlos)
      draft.nombre = U.$('[name=nombre]', form).value.trim();
      if (!draft.nombre && !autoNombre(draft.ciudad, duenoLabel(draft))) draft.nombre = 'Isla ' + (db().islas.length + (isNew ? 1 : 0));
      if (isNew) db().islas.push(draft);
      else Object.assign(isla, draft);
      Store.save();
      U.toast('Isla guardada', 'ok');
      location.hash = '#/islas';
    });
    const del = U.$('#del', form);
    if (del) del.addEventListener('click', () => {
      if (!confirm('¿Eliminar esta isla? Los registros diarios se conservan.')) return;
      db().islas = db().islas.filter((x) => x.id !== isla.id);
      Store.save();
      location.hash = '#/islas';
    });

    drawGrid();
  }

  function newParcel() {
    return { id: U.uid(), tipo: 'vacia', item: '', cantidad: 9, foco: false, alimento: false, nota: '' };
  }

  /* ---------- Registro diario ---------- */
  function prefillLines(islaId) {
    const by = {};
    for (const isla of db().islas.filter((i) => i.id === islaId)) {
      for (const p of isla.parcelas) {
        if (!FARM[p.item]) continue;
        const ali = !!p.alimento && canFeed(p.tipo);
        const k = p.item + (p.foco ? '|f' : '') + (ali ? '|a' : '');
        const l = by[k] || (by[k] = { item: p.item, foco: !!p.foco, alimento: ali, sembrado: 0, parcelas: [] });
        l.sembrado += Number(p.cantidad) || 0;
        l.parcelas.push(isla.id + ':' + p.id);
      }
    }
    return Object.values(by).map((l) => {
      const pr = precioItem(islaId, l.item);
      return Object.assign(l, {
        devueltas: Math.round(l.sembrado * Math.min(expectedReturn(l.item, l.foco), 99)),
        precioSemilla: pr.semilla || '', producto: FARM[l.item].pn, cosechado: '', precioVenta: pr.venta || '',
      });
    });
  }

  function lineHTML(l) {
    const f = FARM[l.item];
    const animal = isAnimal(l.item);
    const dlId = 'dlx-' + U.uid();
    return `<div class="dline" data-item="${U.esc(l.item || '')}" data-parcelas="${U.esc((l.parcelas || []).join(','))}" data-foco="${l.foco ? 1 : 0}">
      <div class="dline-head">
        <select name="item">${farmOptions(null, l.item)}</select>
        <span class="muted small exp">${f ? `Recuperación media: ${U.pct(expectedReturn(l.item, l.foco), 0)}${l.foco ? ' (con foco)' : ''}` : ''}</span>
        <label class="chk small-chk" ${animal ? 'hidden' : ''}><input type="checkbox" name="alimento" ${l.alimento && !animal ? 'checked' : ''}> Para alimentar animales</label>
        <button type="button" class="icon-btn del-line" title="Quitar">✕</button>
      </div>
      <div class="grid6">
        <label>${animal ? 'Crías puestas' : 'Semillas plantadas'}${U.numInput('sembrado', l.sembrado)}</label>
        <label>${animal ? 'Crías recuperadas' : 'Semillas recuperadas'}${U.numInput('devueltas', l.devueltas)}</label>
        <label>${animal ? 'Crías perdidas' : 'Semillas perdidas'}<output class="out perd">0</output></label>
        <label>${ico('plata')}Precio ${animal ? 'cría' : 'semilla'}${U.numInput('precioSemilla', l.precioSemilla)}</label>
        <label>Coste de reponer<output class="out coste">0</output></label>
        <label class="spacer"></label>
        <label class="span2">Producto obtenido<input type="text" name="producto" value="${U.esc(l.producto || '')}"></label>
        <label>Cantidad obtenida${U.numInput('cosechado', l.cosechado)}</label>
        <label ${l.alimento && !animal ? 'hidden' : ''}>${ico('plata')}Precio de venta${U.numInput('precioVenta', l.precioVenta)}</label>
        <label ${l.alimento && !animal ? 'hidden' : ''}>${animal ? 'Ingreso total' : 'Ingreso'} <small>(tras impuestos)</small><output class="out ing">0</output></label>
        <p class="hint feed-note span2" ${l.alimento && !animal ? '' : 'hidden'}>Se guarda para alimentar a los animales: no cuenta como ingreso.</p>
      </div>
      <div class="extras" ${animal ? '' : 'hidden'}>
        <h3>Otros productos de los animales <small>(leche, huevos, carne…)</small></h3>
        <datalist id="${dlId}">${((f && f.x) || []).map((n) => `<option value="${U.esc(n)}">`).join('')}</datalist>
        <div class="extra-rows">${(l.extras || []).map((x) => extraRow(x, dlId)).join('')}</div>
        <button type="button" class="btn small add-extra">+ Añadir producto</button>
      </div>
    </div>`;
  }

  function extraRow(x, dlId) {
    return `<div class="grid6 extra">
      <label class="span2">Producto<input type="text" name="xproducto" list="${dlId}" value="${U.esc(x.producto || '')}" placeholder="p. ej. Leche de vaca"></label>
      <label>Cantidad${U.numInput('xcantidad', x.cantidad)}</label>
      <label>${ico('plata')}Precio de venta${U.numInput('xprecio', x.precio)}</label>
      <label>Ingreso<span class="row"><output class="out xing">0</output><button type="button" class="icon-btn del-extra" title="Quitar">✕</button></span></label>
    </div>`;
  }

  /** Nombres de cultivos y hierbas que sirven de comida para los animales */
  function foodNames() {
    const set = new Set();
    Object.values(FARM).filter((f) => f.k === 'cultivo' || f.k === 'hierba').sort((a, b) => a.t - b.t)
      .forEach((f) => set.add(f.pn));
    return [...set];
  }

  function comidaRow(x) {
    return `<tr class="comida"><td><input type="text" name="cproducto" list="dl-comida" value="${U.esc(x.producto || '')}" placeholder="p. ej. Maíz"></td>
      <td>${U.numInput('ccantidad', x.cantidad, 'placeholder="0"')}</td>
      <td>${U.numInput('cprecio', x.precio, 'placeholder="0"')}</td>
      <td class="r"><output class="ccoste">0</output></td>
      <td><button type="button" class="icon-btn del-comida" title="Quitar">✕</button></td></tr>`;
  }

  function otroRow(x) {
    return `<tr class="otro"><td><input type="text" name="concepto" value="${U.esc(x.concepto || '')}" placeholder="p. ej. transporte"></td>
      <td>${U.numInput('importe', x.importe, 'placeholder="0"')}</td>
      <td><button type="button" class="icon-btn del-otro" title="Quitar">✕</button></td></tr>`;
  }

  function renderDia(el, dia, islaParam) {
    const isNew = !dia;
    const islas = db().islas;
    let islaId = dia ? (dia.islaId || '') : (islaById(islaParam) ? islaParam : '');
    if (isNew && !islaId && islas.length) islaId = islas[0].id;
    const v = dia || Object.assign({ fecha: U.today(), hora: U.nowTime(), lineas: prefillLines(islaId), comida: [], otros: [], notas: '' }, U.taxDefault());
    const islaOpts = islas.map((i) => `<option value="${i.id}" ${islaId === i.id ? 'selected' : ''}>${U.esc(islaLabel(i.id))}</option>`).join('')
      + (!islaId || !islaById(islaId) ? `<option value="${U.esc(islaId)}" selected>${U.esc(islaLabel(islaId))}</option>` : '');

    el.innerHTML = `
      <div class="page-head"><div><a href="#/islas" class="back">← Islas</a>
        <h1>${isNew ? 'Registrar cosecha del día' : 'Editar registro del ' + U.fmtDate(v.fecha)}</h1></div></div>
      <form class="card form" id="f-dia" autocomplete="off">
        <div class="grid4">
          <label>Isla <small>(los precios se recuerdan por isla)</small><select name="islaId">${islaOpts}</select></label>
          <label>Fecha y hora <small>(se rellena sola)</small><span class="row"><input type="date" name="fecha" value="${U.esc(v.fecha)}"><input type="time" name="hora" value="${U.esc(v.hora || '')}"></span></label>
          ${U.taxFields(v.impuesto ? v : Object.assign({}, v, U.taxDefault()))}
        </div>

        <h2>Cosechas y crías</h2>
        <p class="hint">${isNew ? 'Se rellena con las parcelas configuradas en la isla, agrupadas por semilla o cría (quita las que no hayas cosechado hoy). ' : ''}Las recuperadas vienen con la media esperada: cámbialas por lo que te haya dado el juego. Las perdidas son las que tienes que volver a comprar.</p>
        <div id="dlines">${v.lineas.map(lineHTML).join('')}</div>
        <button type="button" class="btn small" id="add-line">+ Añadir semilla o cría</button>

        <h2>Comida comprada para los animales</h2>
        <p class="hint">Cultivos o hierbas que has tenido que comprar además de lo cosechado en esta isla (o toda la comida, si no la cultivas tú). Cuenta como gasto del día.</p>
        <datalist id="dl-comida">${foodNames().map((n) => `<option value="${U.esc(n)}">`).join('')}</datalist>
        <table class="tbl edit" id="tb-comida"><thead><tr><th>Producto</th><th>Cantidad</th><th>Precio por unidad</th><th class="r">Coste</th><th></th></tr></thead>
          <tbody>${(v.comida || []).map(comidaRow).join('')}</tbody></table>
        <button type="button" class="btn small" id="add-comida">+ Añadir comida comprada</button>

        <h2>Otros gastos del día</h2>
        <table class="tbl edit" id="tb-otros"><thead><tr><th>Concepto</th><th>Importe</th><th></th></tr></thead>
          <tbody>${(v.otros || []).map(otroRow).join('')}</tbody></table>
        <button type="button" class="btn small" id="add-otro">+ Añadir gasto</button>

        <label>Notas<textarea name="notas" rows="2">${U.esc(v.notas || '')}</textarea></label>

        <div class="calc-box" id="dres"></div>
        <div class="form-foot"><div></div>
          <div class="actions">${!isNew ? '<button type="button" class="btn danger" id="del">Eliminar</button>' : ''}
            <a class="btn" href="#/islas">Cancelar</a><button type="button" class="btn primary save">Guardar</button></div></div>
      </form>`;

    const form = U.$('#f-dia', el);
    const lines = U.$('#dlines', form);

    const readExtras = (d) => U.$$('.extra', d).map((r) => ({
      producto: U.$('[name=xproducto]', r).value.trim(),
      cantidad: U.parseNum(U.$('[name=xcantidad]', r).value), precio: U.parseNum(U.$('[name=xprecio]', r).value),
    }));
    const readLines = () => U.$$('.dline', lines).map((d) => ({
      item: U.$('[name=item]', d).value,
      extras: isAnimal(U.$('[name=item]', d).value) ? readExtras(d).filter((x) => x.cantidad) : [],
      foco: d.dataset.foco === '1',
      alimento: !isAnimal(U.$('[name=item]', d).value) && U.$('[name=alimento]', d).checked,
      parcelas: d.dataset.parcelas ? d.dataset.parcelas.split(',') : [],
      sembrado: U.parseNum(U.$('[name=sembrado]', d).value),
      devueltas: U.parseNum(U.$('[name=devueltas]', d).value),
      precioSemilla: U.parseNum(U.$('[name=precioSemilla]', d).value),
      producto: U.$('[name=producto]', d).value.trim(),
      cosechado: U.parseNum(U.$('[name=cosechado]', d).value),
      precioVenta: U.parseNum(U.$('[name=precioVenta]', d).value),
    })).filter((l) => l.item);
    const readComida = () => U.$$('tr.comida', form).map((tr) => ({
      producto: U.$('[name=cproducto]', tr).value.trim(),
      cantidad: U.parseNum(U.$('[name=ccantidad]', tr).value), precio: U.parseNum(U.$('[name=cprecio]', tr).value),
    })).filter((x) => x.cantidad);
    const readOtros = () => U.$$('tr.otro', form).map((tr) => ({
      concepto: U.$('[name=concepto]', tr).value.trim(), importe: U.parseNum(U.$('[name=importe]', tr).value),
    })).filter((x) => x.importe);

    const refresh = () => {
      const tasa = U.taxRate(U.readTax(form));
      U.$$('.dline', lines).forEach((d) => {
        const c = lineCalc({
          sembrado: U.parseNum(U.$('[name=sembrado]', d).value), devueltas: U.parseNum(U.$('[name=devueltas]', d).value),
          precioSemilla: U.parseNum(U.$('[name=precioSemilla]', d).value),
          cosechado: U.parseNum(U.$('[name=cosechado]', d).value), precioVenta: U.parseNum(U.$('[name=precioVenta]', d).value),
          alimento: U.$('[name=alimento]', d).checked && !isAnimal(U.$('[name=item]', d).value),
          extras: isAnimal(U.$('[name=item]', d).value) ? readExtras(d) : [],
        });
        U.$$('.extra', d).forEach((r) => {
          U.$('.xing', r).textContent = U.fmt(U.parseNum(U.$('[name=xcantidad]', r).value) * U.parseNum(U.$('[name=xprecio]', r).value));
        });
        U.$('.perd', d).textContent = c.sobran ? `0 (sobran ${U.fmt(c.sobran)})` : U.fmt(c.perdidas);
        U.$('.coste', d).textContent = U.fmt(c.coste);
        U.$('.ing', d).textContent = U.fmt(c.ingreso * (1 - tasa));
        U.$('.ing', d).title = tasa ? `Bruto ${U.fmt(c.ingreso)} − impuestos ${U.fmt(c.ingreso * tasa)}` : '';
      });
      U.$$('tr.comida', form).forEach((tr) => {
        U.$('.ccoste', tr).textContent = U.fmt(U.parseNum(U.$('[name=ccantidad]', tr).value) * U.parseNum(U.$('[name=cprecio]', tr).value));
      });
      const c = dayCalc(Object.assign({ lineas: readLines(), comida: readComida(), otros: readOtros() }, U.readTax(form)));
      U.$('#dres', form).innerHTML = `
        <div><span>${ico('plata')}Ingresos</span><b>${U.fmt(c.ingresos)}</b></div>
        <div><span>${ico('plata')}Compra de semillas/crías</span><b class="neg">${U.fmt(c.semillas)}</b></div>
        <div><span>${ico('plata')}Impuestos de venta</span><b class="neg">${U.fmt(c.impuestos)}</b></div>
        <div><span>${ico('plata')}Comida comprada</span><b class="neg">${U.fmt(c.comida)}</b></div>
        <div><span>${ico('plata')}Otros gastos</span><b class="neg">${U.fmt(c.otros)}</b></div>
        <div class="hl"><span>${ico('plata')}Beneficio neto del día</span><b>${U.fmtSigned(c.neto)}</b></div>
        <div><span>Semillas perdidas</span><b>${U.fmt(c.semPerdidas)}</b></div>
        <div><span>Crías perdidas</span><b>${U.fmt(c.criasPerdidas)}</b></div>
        ${c.alimento ? `<div><span>Cosecha para alimentar animales</span><b>${U.fmt(c.alimento)}</b></div>` : ''}`;
    };

    form.addEventListener('input', refresh);
    form.addEventListener('change', (e) => {
      if (e.target.name === 'alimento') {
        const d = e.target.closest('.dline');
        const on = e.target.checked;
        U.$('[name=precioVenta]', d).closest('label').hidden = on;
        U.$('.ing', d).closest('label').hidden = on;
        U.$('.feed-note', d).hidden = !on;
      }
      if (e.target.name === 'islaId' && isNew) {
        location.hash = '#/islas/dia/nuevo/' + e.target.value;
        return;
      }
      if (e.target.name === 'item') {
        const d = e.target.closest('.dline');
        const id = e.target.value;
        const pr = precioItem(U.$('[name=islaId]', form).value, id);
        const fresh = document.createElement('div');
        fresh.innerHTML = lineHTML({
          item: id, foco: d.dataset.foco === '1', parcelas: [], alimento: U.$('[name=alimento]', d).checked,
          sembrado: U.$('[name=sembrado]', d).value, devueltas: U.$('[name=devueltas]', d).value,
          precioSemilla: pr.semilla || '', producto: FARM[id] ? FARM[id].pn : '', cosechado: '', precioVenta: pr.venta || '',
        });
        d.replaceWith(fresh.firstElementChild);
      }
      refresh();
    });
    form.addEventListener('click', (e) => {
      if (e.target.closest('.del-line')) { e.target.closest('.dline').remove(); refresh(); }
      if (e.target.closest('.del-extra')) { e.target.closest('.extra').remove(); refresh(); }
      if (e.target.closest('.add-extra')) {
        const d = e.target.closest('.dline');
        const f = FARM[U.$('[name=item]', d).value];
        const usados = readExtras(d).map((x) => x.producto);
        const producto = ((f && f.x) || []).find((n) => !usados.includes(n)) || '';
        const dl = U.$('datalist', d).id;
        U.$('.extra-rows', d).insertAdjacentHTML('beforeend',
          extraRow({ producto, precio: bucket('islaExtrasIsla', U.$('[name=islaId]', form).value)[producto] || '' }, dl));
        refresh();
      }
      if (e.target.closest('.del-otro')) { e.target.closest('tr').remove(); refresh(); }
      if (e.target.id === 'add-line') { lines.insertAdjacentHTML('beforeend', lineHTML({ sembrado: 9 })); refresh(); }
      if (e.target.closest('.del-comida')) { e.target.closest('tr').remove(); refresh(); }
      if (e.target.id === 'add-comida') {
        const prev = readComida().slice(-1)[0] || {};
        const producto = prev.producto || db().ajustes.islaComidaUltimo || '';
        const precio = precioComida(U.$('[name=islaId]', form).value, producto);
        U.$('#tb-comida tbody', form).insertAdjacentHTML('beforeend', comidaRow({ producto, precio }));
        refresh();
      }
      if (e.target.id === 'add-otro') { U.$('#tb-otros tbody', form).insertAdjacentHTML('beforeend', otroRow({})); refresh(); }
    });

    U.onSave(form, () => {
      const lineas = readLines();
      const otros = readOtros();
      const comida = readComida();
      if (!lineas.length && !otros.length && !comida.length) { alert('Añade al menos una semilla, cría o gasto.'); return; }
      const isla = U.$('[name=islaId]', form).value;
      const o = {
        islaId: isla,
        fecha: U.$('[name=fecha]', form).value || U.today(), hora: U.$('[name=hora]', form).value || '',
        lineas: lineas, comida: comida, otros: otros, notas: U.$('[name=notas]', form).value,
      };
      Object.assign(o, U.readTax(form));
      const cp = bucket('islaComidaIsla', isla);
      comida.forEach((x) => { if (x.producto && x.precio) cp[x.producto] = x.precio; });
      if (comida.length && comida[comida.length - 1].producto) db().ajustes.islaComidaUltimo = comida[comida.length - 1].producto;
      // recordar precios para la próxima vez
      for (const l of lineas) {
        const pi = bucket('islaPreciosIsla', isla);
        const pr = pi[l.item] = pi[l.item] || {};
        if (l.precioSemilla) pr.semilla = l.precioSemilla;
        if (l.precioVenta) pr.venta = l.precioVenta;
        const px = bucket('islaExtrasIsla', isla);
        (l.extras || []).forEach((x) => { if (x.producto && x.precio) px[x.producto] = x.precio; });
      }
      if (isNew) {
        db().islaDias.push(Object.assign({ id: U.uid(), creado: Date.now() }, o));
      } else {
        Object.assign(dia, o);
      }
      Store.save();
      U.toast('Registro guardado', 'ok');
      location.hash = '#/islas';
    });
    const del = U.$('#del', form);
    if (del) del.addEventListener('click', () => {
      if (!confirm('¿Eliminar este registro?')) return;
      db().islaDias = db().islaDias.filter((x) => x.id !== dia.id);
      Store.save();
      location.hash = '#/islas';
    });

    refresh();
  }

  window.Islas = { render: render, dayCalc: dayCalc, when: when, islaLabel: islaLabel };
})();
