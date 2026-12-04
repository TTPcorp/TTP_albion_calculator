/* Calculadora de recursos para refinado y crafteo */
(function () {
  'use strict';

  const DEFAULTS = {
    base: 18,        // bonus de producción base en una ciudad real
    ciudad: false,   // ciudad con bonus para ese recurso / objeto
    bonusRef: 40,    // bonus de ciudad para refinado
    bonusCraft: 15,  // bonus de ciudad para crafteo
    foco: false,
    bonusFoco: 59,
    extra: 0,        // eventos, bonus diario, etc.
    manual: false,
    manualRef: 15.2,
    manualCraft: 15.2,
    expandir: false,
    tasaRef: 0,      // plata por 100 de nutrición en la estación de refinado
    tasaCraft: 0,    // plata por 100 de nutrición en la estación de crafteo
    // Especialización (Tablero del destino): no cambia el retorno, baja el coste de foco
    specMaestria: 0, // nivel de la maestría del árbol (0-100)
    specObjeto: 0,   // nivel de especialización del objeto que fabricas (0-100)
    specOtros: 0,    // suma de niveles de los demás specs del mismo árbol
    specOtrosArt: 0, // ídem, de los specs de objetos de artefacto (cuentan la mitad)
  };

  /** Puntos de eficiencia de foco por nivel (Tablero del destino, 2026) */
  const FCE = { maestria: 30, objeto: 250, otros: 30, otrosArt: 15 };
  const FOCO_DIA = 10000; // foco que recarga la cuenta Premium cada día

  function settings() {
    const a = Store.data.ajustes;
    a.calc = Object.assign({}, DEFAULTS, a.calc || {});
    a.calcRows = a.calcRows || [{ fam: 'METALBAR', t: 4, e: 0, qty: 100, rc: 0 }];
    a.calcPrecios = a.calcPrecios || {};
    return a;
  }

  /** Tasa de retorno de recursos: RRR = 1 − 1 / (1 + bonus de producción) */
  function rrr(cfg, refine) {
    if (cfg.manual) return Math.min(Math.max((refine ? cfg.manualRef : cfg.manualCraft) / 100, 0), 0.99);
    const bonus = Number(cfg.base) + (cfg.ciudad ? Number(refine ? cfg.bonusRef : cfg.bonusCraft) : 0) +
      (cfg.foco ? Number(cfg.bonusFoco) : 0) + Number(cfg.extra || 0);
    return 1 - 1 / (1 + bonus / 100);
  }

  /** Eficiencia de foco por la especialización y factor de coste: cada 10.000 puntos el foco cuesta la mitad */
  function spec(cfg) {
    const lvl = (x, max) => Math.min(Math.max(Number(x) || 0, 0), max);
    const puntos = lvl(cfg.specMaestria, 100) * FCE.maestria + lvl(cfg.specObjeto, 100) * FCE.objeto +
      lvl(cfg.specOtros, 1e5) * FCE.otros + lvl(cfg.specOtrosArt, 1e5) * FCE.otrosArt;
    return { puntos, factor: Math.pow(0.5, puntos / 10000) };
  }

  function explode(id, qty, recipeIdx, cfg, useRRR, acc, fees, depth) {
    const it = D.item(id);
    if (!it || !it.r || !it.r.length) { acc[id] = (acc[id] || 0) + qty; return; }
    const rc = it.r[recipeIdx || 0] || it.r[0];
    const refine = D.isRefined(id);
    const r = useRRR ? rrr(cfg, refine) : 0;
    const batches = qty / (rc.n || 1);
    if (fees) fees.v += D.itemValue(id) * qty * 0.1125 * (Number(refine ? cfg.tasaRef : cfg.tasaCraft) || 0) / 100;
    for (const [rid, count, noret] of rc.r) {
      const need = batches * count * (noret ? 1 : 1 - r);
      const sub = D.item(rid);
      if (cfg.expandir && D.isRefined(rid) && sub && sub.r && depth < 12) {
        explode(rid, need, 0, cfg, useRRR, acc, fees, depth + 1);
      } else {
        acc[rid] = (acc[rid] || 0) + need;
      }
    }
  }

  function compute(a) {
    const cfg = a.calc;
    const base = {}, real = {}, fees = { v: 0 };
    const products = [];
    const sp = spec(cfg);
    for (const row of a.calcRows) {
      const id = D.variantId(row.fam, row.t, row.e);
      if (!id || !(row.qty > 0)) continue;
      const it = D.item(id);
      const rc = it && it.r ? it.r[row.rc || 0] || it.r[0] : null;
      const focoBase = rc && rc.f ? rc.f * row.qty / (rc.n || 1) : 0;
      products.push({ id, qty: row.qty, focoBase, foco: focoBase * sp.factor });
      explode(id, row.qty, row.rc, cfg, false, base, null, 0);
      explode(id, row.qty, row.rc, cfg, true, real, fees, 0);
    }
    const rows = Object.keys(base).map((id) => {
      const it = D.item(id) || {};
      return { id, t: it.t || 0, e: it.e || 0, fam: it.f, nombre: D.itemName(id), base: base[id], real: real[id] || 0 };
    }).sort((x, y) => x.t - y.t || x.e - y.e || x.nombre.localeCompare(y.nombre, 'es'));
    return { rows, fees: fees.v, products, spec: sp };
  }

  /* ---------- Vista ---------- */
  function render(el) {
    const a = settings();
    const cfg = a.calc;
    el.innerHTML = `
      <div class="page-head"><h1>Calculadora de recursos</h1></div>
      <div class="calc-layout">
        <section class="card">
          <h2>¿Qué quieres refinar o craftear?</h2>
          <table class="tbl edit" id="c-rows">
            <thead><tr><th>Objeto · tier · encantamiento</th><th>Cantidad</th><th>Receta</th><th></th></tr></thead>
            <tbody></tbody>
          </table>
          <button class="btn small" id="c-add">+ Añadir objeto</button>
        </section>

        <section class="card settings" id="c-set">
          <h2>Tasa de retorno (RRR)</h2>
          <label class="chk"><input type="checkbox" name="manual" ${cfg.manual ? 'checked' : ''}> Introducir la tasa de retorno a mano</label>
          <div class="auto-rrr" ${cfg.manual ? 'hidden' : ''}>
            <div class="grid2">
              <label>Bonus de producción base (%)${U.numInput('base', cfg.base)}</label>
              <label>Bonus extra (eventos, diario…) (%)${U.numInput('extra', cfg.extra)}</label>
            </div>
            <label class="chk"><input type="checkbox" name="ciudad" ${cfg.ciudad ? 'checked' : ''}> Ciudad con bonus para este recurso / objeto</label>
            <div class="grid2 sub-opts">
              <label>Bonus ciudad refinado (%)${U.numInput('bonusRef', cfg.bonusRef)}</label>
              <label>Bonus ciudad crafteo (%)${U.numInput('bonusCraft', cfg.bonusCraft)}</label>
            </div>
            <label class="chk"><input type="checkbox" name="foco" ${cfg.foco ? 'checked' : ''}> Usar foco</label>
            <div class="grid2 sub-opts"><label>Bonus del foco (%)${U.numInput('bonusFoco', cfg.bonusFoco)}</label></div>
          </div>
          <div class="grid2 man-rrr" ${cfg.manual ? '' : 'hidden'}>
            <label>RRR refinado (%)${U.numInput('manualRef', cfg.manualRef)}</label>
            <label>RRR crafteo (%)${U.numInput('manualCraft', cfg.manualCraft)}</label>
          </div>
          <div class="calc-box" id="c-rrr"></div>

          <h2>Especialización (spec)</h2>
          <p class="hint">La especialización <b>no cambia la tasa de retorno</b>: baja el coste de foco. Cada 10.000 puntos de eficiencia de foco, el foco cuesta la mitad.</p>
          <div class="grid2">
            <label>Maestría del árbol <small>(nivel 0-100 · 30 pts/nivel)</small>${U.numInput('specMaestria', cfg.specMaestria)}</label>
            <label>Spec del objeto <small>(nivel 0-100 · 250 pts/nivel)</small>${U.numInput('specObjeto', cfg.specObjeto)}</label>
            <label>Otros specs del árbol <small>(suma de niveles · 30 pts/nivel)</small>${U.numInput('specOtros', cfg.specOtros)}</label>
            <label>Otros specs de artefacto <small>(suma de niveles · 15 pts/nivel)</small>${U.numInput('specOtrosArt', cfg.specOtrosArt)}</label>
          </div>
          <div class="calc-box" id="c-spec"></div>

          <h2>Opciones</h2>
          <label class="chk"><input type="checkbox" name="expandir" ${cfg.expandir ? 'checked' : ''}> Desglosar los recursos para la escalada</label>
          <div class="grid2">
            <label>Tasa estación refinado <small>(plata / 100 nutrición)</small>${U.numInput('tasaRef', cfg.tasaRef)}</label>
            <label>Tasa estación crafteo <small>(plata / 100 nutrición)</small>${U.numInput('tasaCraft', cfg.tasaCraft)}</label>
          </div>
          <p class="hint">Valores de referencia (2026): ciudad real sin bonus 15,3 %, con foco 43,5 %.
            Crafteo en la ciudad con bonus para ese objeto 24,8 %, con foco 47,9 %. Refinado en la ciudad con bonus 36,7 %, con foco 53,9 %.
            Comprueba siempre el valor que muestra el juego en la estación.</p>
        </section>
      </div>

      <section class="card" id="c-out"></section>`;

    const tbody = U.$('#c-rows tbody', el);
    const drawRows = () => {
      tbody.innerHTML = a.calcRows.map((r, i) => rowHTML(r, i)).join('');
      Picker.bind(tbody, onRowChange);
    };
    const onRowChange = () => { readRows(); drawRecipeSelects(); Store.save(); update(); };

    function rowHTML(r, i) {
      return `<tr class="crow" data-i="${i}">
        <td>${Picker.html({ fam: r.fam, t: r.t, e: r.e }, { list: 'craftable', placeholder: 'Busca un recurso u objeto…' })}</td>
        <td>${U.numInput('qty', r.qty)}</td>
        <td><select name="rc"></select></td>
        <td><button class="icon-btn del-row" title="Quitar">✕</button></td></tr>`;
    }

    function readRows() {
      a.calcRows = U.$$('tr.crow', tbody).map((tr) => {
        const p = Picker.read(U.$('[data-picker]', tr));
        return { fam: p.fam, t: p.t, e: p.e, qty: U.parseNum(U.$('[name=qty]', tr).value), rc: Number(U.$('[name=rc]', tr).value) || 0 };
      });
    }

    function drawRecipeSelects() {
      U.$$('tr.crow', tbody).forEach((tr, i) => {
        const r = a.calcRows[i];
        const it = D.item(D.variantId(r.fam, r.t, r.e));
        const sel = U.$('[name=rc]', tr);
        const recs = it && it.r ? it.r : [];
        sel.innerHTML = recs.length ? recs.map((rc, k) => `<option value="${k}" ${r.rc === k ? 'selected' : ''}>${k === 0 ? 'Principal' : 'Alternativa ' + k}: ${
          U.esc(rc.r.map(([rid, c]) => `${U.fmt(c, 2)}× ${D.itemName(rid)}`).join(' + '))}${rc.n > 1 ? ` → ${rc.n} uds.` : ''}</option>`).join('')
          : '<option>— Sin receta —</option>';
        sel.disabled = recs.length < 2;
        if (r.rc >= recs.length) r.rc = 0;
      });
    }

    tbody.addEventListener('input', (e) => { if (e.target.name === 'qty') { readRows(); Store.save(); update(); } });
    tbody.addEventListener('change', (e) => { if (e.target.name === 'rc') { readRows(); Store.save(); update(); } });
    tbody.addEventListener('click', (e) => {
      const b = e.target.closest('.del-row');
      if (!b) return;
      a.calcRows.splice(Number(b.closest('tr').dataset.i), 1);
      Store.save(); drawRows(); drawRecipeSelects(); update();
    });
    U.$('#c-add', el).addEventListener('click', () => {
      readRows();
      const last = a.calcRows[a.calcRows.length - 1];
      a.calcRows.push({ fam: last ? last.fam : 'METALBAR', t: last ? last.t : 4, e: 0, qty: 1, rc: 0 });
      Store.save(); drawRows(); drawRecipeSelects(); update();
    });

    const setBox = U.$('#c-set', el);
    const readSettings = () => {
      for (const k of Object.keys(DEFAULTS)) {
        const inp = U.$(`[name=${k}]`, setBox);
        if (!inp) continue;
        cfg[k] = inp.type === 'checkbox' ? inp.checked : U.parseNum(inp.value);
      }
      U.$('.auto-rrr', setBox).hidden = cfg.manual;
      U.$('.man-rrr', setBox).hidden = !cfg.manual;
      Store.save(); update();
    };
    setBox.addEventListener('input', readSettings);
    setBox.addEventListener('change', readSettings);

    function update() {
      U.$('#c-rrr', el).innerHTML = `<div><span>RRR refinado</span><b>${U.pct(rrr(cfg, true))}</b></div>
        <div><span>RRR crafteo</span><b>${U.pct(rrr(cfg, false))}</b></div>`;
      const sp = spec(cfg);
      U.$('#c-spec', el).innerHTML = `<div><span>Eficiencia de foco</span><b>${U.fmt(sp.puntos)} pts</b></div>
        <div><span>Coste de foco</span><b>${U.pct(sp.factor)} <small class="muted">(${sp.factor < 1 ? U.fmt(1 / sp.factor, 2) + '× menos' : 'sin reducción'})</small></b></div>`;
      drawOutput(U.$('#c-out', el), a);
    }

    drawRows();
    drawRecipeSelects();
    update();
  }

  function drawOutput(out, a) {
    const res = compute(a);
    if (!res.rows.length) {
      out.innerHTML = '<h2>Resultado</h2><p class="empty">Añade un objeto con receta y una cantidad.</p>';
      return;
    }
    const prices = a.calcPrecios;
    let html = `<div class="card-head"><h2>Recursos necesarios</h2>
      <button class="btn primary small" id="c-inv">Crear factura de compra con esta lista</button></div>
      <p class="muted small">Para: ${res.products.map((p) => `<b>${U.fmt(p.qty)}× ${U.esc(D.itemName(p.id))} ${U.tierLabel(D.item(p.id).t, D.item(p.id).e)}</b>`).join(', ')}</p>
      <div class="table-wrap"><table class="tbl" id="c-res">
      <thead><tr><th>Nivel</th><th>Recurso</th><th class="r">Por receta</th><th class="r">Con retorno (estimado)</th><th class="r">Precio unit.</th><th class="r">Coste</th></tr></thead><tbody>`;
    let curT = null, total = 0;
    for (const r of res.rows) {
      if (r.t !== curT) { curT = r.t; html += `<tr class="group"><td colspan="6">Tier ${r.t}</td></tr>`; }
      const need = Math.ceil(r.real - 1e-9);
      const pr = prices[r.id];
      const cost = pr ? need * pr : 0;
      total += cost;
      html += `<tr><td>${U.tierLabel(r.t, r.e)}</td><td>${U.esc(r.nombre)}</td>
        <td class="r">${U.fmt(r.base, 2)}</td><td class="r"><b>${U.fmt(need)}</b> <span class="muted small">(${U.fmt(r.real, 1)})</span></td>
        <td class="r">${U.numInput('p-' + r.id, pr ? String(pr).replace('.', ',') : '', `data-id="${r.id}" placeholder="—"`)}</td>
        <td class="r cost">${cost ? U.fmt(cost) : '—'}</td></tr>`;
    }
    html += `</tbody><tfoot>
      <tr><td colspan="5" class="r">Coste de recursos</td><td class="r"><b id="c-total">${U.fmt(total)}</b></td></tr>
      ${res.fees ? `<tr><td colspan="5" class="r">Tasa de estación (estimación)</td><td class="r">${U.fmt(res.fees)}</td></tr>
      <tr><td colspan="5" class="r">Total</td><td class="r"><b id="c-total2">${U.fmt(total + res.fees)}</b></td></tr>` : ''}
      </tfoot></table></div>
      ${focoHTML(res, a.calc)}
      <p class="hint">“Con retorno” descuenta la media de recursos devueltos (RRR) y se redondea hacia arriba. Los artefactos y objetos especiales no se devuelven.
        La tasa de estación se calcula como valor del objeto × 0,1125 × tasa / 100.</p>`;
    out.innerHTML = html;

    U.$$('#c-res input', out).forEach((inp) => inp.addEventListener('input', () => {
      const v = U.parseNum(inp.value);
      if (v > 0) prices[inp.dataset.id] = v; else delete prices[inp.dataset.id];
      Store.save();
      // recalcular totales sin redibujar (para no perder el foco)
      let tot = 0;
      U.$$('#c-res tbody tr:not(.group)', out).forEach((tr) => {
        const i = U.$('input', tr);
        const r = res.rows.find((x) => x.id === i.dataset.id);
        const c = Math.ceil(r.real - 1e-9) * (prices[r.id] || 0);
        U.$('.cost', tr).textContent = c ? U.fmt(c) : '—';
        tot += c;
      });
      U.$('#c-total', out).textContent = U.fmt(tot);
      const t2 = U.$('#c-total2', out);
      if (t2) t2.textContent = U.fmt(tot + res.fees);
    }));

    U.$('#c-inv', out).addEventListener('click', () => {
      Facturas.prefill = res.rows.map((r) => ({
        fam: r.fam, nombre: r.fam && D.family(r.fam) ? D.family(r.fam).n : r.nombre, t: r.t, e: r.e,
        cantidad: Math.ceil(r.real - 1e-9), precio: prices[r.id] || 0,
      }));
      Facturas.prefillTipo = a.calcRows.every((r) => D.isRefiningFamily(r.fam)) ? 'refinado' : 'crafteo';
      location.hash = '#/facturas/nueva';
    });
  }

  /** Foco que gastarías con tu especialización en los objetos de la lista */
  function focoHTML(res, cfg) {
    const ps = res.products.filter((p) => p.focoBase > 0);
    if (!ps.length) return '';
    const tot = U.sum(ps, (p) => p.foco), totBase = U.sum(ps, (p) => p.focoBase);
    return `<h3>Foco necesario ${cfg.foco ? '' : '<small class="muted">(si usas foco)</small>'}</h3>
      <div class="table-wrap"><table class="tbl">
      <thead><tr><th>Objeto</th><th class="r">Sin spec</th><th class="r">Con tu spec</th></tr></thead>
      <tbody>${ps.map((p) => `<tr><td>${U.fmt(p.qty)}× ${U.esc(D.itemName(p.id))} ${U.tierLabel(D.item(p.id).t, D.item(p.id).e)}</td>
        <td class="r">${U.fmt(p.focoBase)}</td><td class="r"><b>${U.fmt(Math.ceil(p.foco))}</b></td></tr>`).join('')}</tbody>
      ${ps.length > 1 ? `<tfoot><tr><td class="r">Total</td><td class="r">${U.fmt(totBase)}</td><td class="r"><b>${U.fmt(Math.ceil(tot))}</b></td></tr></tfoot>` : ''}
      </table></div>
      <p class="hint">Con tu spec (${U.fmt(res.spec.puntos)} puntos de eficiencia) son unos <b>${U.fmt(tot / FOCO_DIA, 1)} días</b> de foco Premium (${U.fmt(FOCO_DIA)} al día).
        Solo cuenta el foco de los objetos de la lista, no el del refinado intermedio si desglosas la escalada. El juego redondea el foco de cada fabricación.</p>`;
  }

  window.Calculadora = { render: render, rrr: rrr, compute: compute, spec: spec };
})();
