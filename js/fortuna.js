/* Fortuna: patrimonio total por tipo de activo, actualizado automáticamente */
(function () {
  'use strict';

  const R = () => window.Resumen;
  const GRUPOS = [
    { n: 'Líquida', color: '#d6ac4f', keys: ['liquida'] },
    { n: 'Invertida', color: '#6ea8e0', keys: ['invertida', 'recursos', 'ordenes'] },
    { n: 'En bienes', color: '#b58be0', keys: ['objetos', 'monturas', 'oro', 'casas', 'otros'] },
  ];

  function render(el) {
    const f = R().fortuna();
    if (!f) return renderVacio(el);
    R().registrarFortuna();
    const A = R().ACTIVOS;
    const pct = (v) => (f.total > 0 ? U.pct(v / f.total, 1) : '—');
    const grupos = GRUPOS.map((g) => ({ ...g, value: U.sum(g.keys, (k) => f.v[k]) }));
    const hist = Store.data.fortunaHist || {};
    const hk = Object.keys(hist).sort();
    const desde = f.cfg.desde ? new Date(f.cfg.desde) : null;

    el.innerHTML = `
      <div class="page-head">
        <div><p class="home-kicker">Patrimonio</p><h1>Fortuna</h1></div>
        <div class="actions"><button class="btn primary" id="edit">Editar datos</button></div>
      </div>

      <section class="card home-hero fort-hero">
        <div class="home-total">
          <span><img class="ico" src="img/plata.png" alt="">Fortuna total</span>
          <b class="gold">${U.fmt(f.total)}</b>
          <small class="muted">Datos puestos a mano el ${desde ? U.fmtDate(R().iso(desde)) + ' a las ' + String(desde.getHours()).padStart(2, '0') + ':' + String(desde.getMinutes()).padStart(2, '0') : '—'} · desde entonces se actualiza sola</small>
        </div>
        <div class="home-split">
          <div class="home-bar">${grupos.filter((g) => g.value > 0).map((g) => `<i style="flex:${g.value};--sec:${g.color}" title="${g.n}: ${U.fmt(g.value)}"></i>`).join('') || ''}</div>
          <div class="home-legend">${grupos.map((g) => `<span style="--sec:${g.color}"><i></i>${g.n}<b>${U.fmt(g.value)}</b><small class="muted">${pct(g.value)}</small></span>`).join('')}</div>
        </div>
      </section>

      <div class="fort-grid">
        <section class="card">
          <h2>Reparto por tipo de activo</h2>
          <div class="fort-donut"><div id="ch-donut"></div>
            <table class="tbl fort-tbl"><tbody>
              ${A.map((a) => `<tr class="${f.v[a.k] ? '' : 'zero'}">
                <td><i class="sw" style="background:${a.color}"></i>${a.n}${a.auto ? ' <span class="tag tag-auto" title="Se calcula solo">auto</span>' : ''}<div class="muted small">${a.desc}</div></td>
                <td class="r"><b>${U.fmt(f.v[a.k])}</b><div class="muted small">${pct(f.v[a.k])}</div></td></tr>`).join('')}
            </tbody></table></div>
        </section>
        <section class="card">
          <h2>Líquida, invertida y en bienes</h2>
          <div id="ch-grupos"></div>
          <dl class="home-kv fort-kv">${grupos.map((g) => `<div><dt><i class="sw" style="background:${g.color}"></i>${g.n}</dt><dd>${U.fmt(g.value)} <span class="muted">${pct(g.value)}</span></dd></div>`).join('')}</dl>
        </section>
      </div>

      <section class="card">
        <h2>Evolución de la fortuna</h2>
        ${hk.length > 1 ? '<div class="chart-box" id="ch-evol"></div>' : '<p class="muted">La web guarda tu fortuna cada día que la abres. En cuanto haya dos días, aquí verás su evolución.</p>'}
      </section>

      <section class="card">
        <h2>Movimientos automáticos de plata líquida</h2>
        <p class="hint">Desde que pusiste los datos: comprar resta plata (pasa a invertida), vender, las actividades y las cosechas suman o restan.</p>
        ${f.movs.length ? `<ul class="home-feed">${f.movs.slice(0, 15).map((m) => `<li data-go="${m.go}" tabindex="0">
            <i class="dot-sec" style="--sec:${m.v >= 0 ? 'var(--pos)' : 'var(--neg)'}"></i>
            <div><b>${U.esc(m.n)}</b><span class="muted small">${U.fmtDate(R().iso(new Date(m.t)))}</span></div>
            <b class="${R().sign(m.v)}">${U.fmtSigned(m.v)}</b></li>`).join('')}</ul>`
          : '<p class="muted">Todavía no hay movimientos desde la última vez que editaste los datos.</p>'}
      </section>`;

    U.$('#edit', el).addEventListener('click', () => editar(() => render(el)));
    Charts.donut(U.$('#ch-donut', el), A.map((a) => ({ name: a.n, value: f.v[a.k], color: a.color })), { label: 'Total', value: short(f.total) });
    Charts.donut(U.$('#ch-grupos', el), grupos, { label: 'Líquida', value: f.total > 0 ? U.pct(grupos[0].value / f.total, 0) : '—' });
    const draw = () => {
      const box = U.$('#ch-evol', el);
      if (!box) return;
      const labels = hk.map((k) => k.slice(8, 10) + '/' + k.slice(5, 7));
      Charts.lines(box, { labels, tips: hk.map((k) => U.fmtDate(k)),
        series: [{ name: 'Fortuna', cls: 's-fort', values: hk.map((k) => hist[k]) }] });
    };
    draw();
    window.onresize = draw;
  }

  function short(n) {
    const a = Math.abs(n);
    if (a >= 1e9) return U.fmt(n / 1e9, 2) + 'b';
    if (a >= 1e6) return U.fmt(n / 1e6, 1) + 'm';
    if (a >= 1e3) return U.fmt(n / 1e3, 0) + 'k';
    return U.fmt(n);
  }

  function renderVacio(el) {
    el.innerHTML = `
      <div class="page-head"><div><p class="home-kicker">Patrimonio</p><h1>Fortuna</h1></div></div>
      <section class="card fort-empty">
        <img src="img/brand/logo.svg" alt="" width="72" height="72">
        <h2>Pendiente de añadir datos</h2>
        <p>Para calcular tu fortuna necesitamos saber de dónde partes: tu plata líquida y lo que tienes en objetos, monturas, oro, órdenes de mercado o propiedades.
          A partir de ahí se actualiza sola: cuando creas una factura de compra, esa plata pasa de líquida a invertida; al venderla, vuelve a líquida con el beneficio; y las actividades y cosechas suman o restan.</p>
        <button class="btn primary" id="add">Añadir datos manualmente</button>
      </section>`;
    U.$('#add', el).addEventListener('click', () => editar(() => render(el)));
  }

  /** Ventana para poner o modificar los datos en cualquier momento */
  function editar(done) {
    const f = R().fortuna();
    const m = (Store.data.fortuna && Store.data.fortuna.manual) || {};
    const val = (x) => (x ? U.fmt(x) : '');
    const campo = (name, label, help, v) => `<label>${label}${help ? ` <small>${help}</small>` : ''}${U.numInput(name, val(v), 'placeholder="0"')}</label>`;
    R().modal(`
      <form autocomplete="off">
        <h2>${f ? 'Editar datos de la fortuna' : 'Añadir datos de la fortuna'}</h2>
        <p>Pon los valores de hoy. Puedes cambiarlos cuando quieras; la plata líquida seguirá actualizándose sola desde ese momento.</p>
        <div class="grid2 modal-grid">
          ${campo('liquida', 'Plata líquida', '(lo que tienes ahora)', f ? Math.round(f.v.liquida) : '')}
          ${campo('objetos', 'Equipo y objetos', '', m.objetos)}
          ${campo('monturas', 'Monturas', '', m.monturas)}
          ${campo('ordenes', 'Órdenes de mercado', '', m.ordenes)}
          ${campo('oroCantidad', 'Oro', '(cantidad)', m.oroCantidad)}
          ${campo('oroPrecio', 'Precio del oro', '(plata por 1 oro)', m.oroPrecio)}
          ${campo('casas', 'Islas, casas y edificios', '', m.casas)}
          ${campo('otros', 'Otros', '', m.otros)}
        </div>
        <p class="hint">Se calculan solas y no hace falta ponerlas: plata invertida en facturas sin vender${f ? ` (${U.fmt(f.v.invertida)})` : ''} y recursos del inventario${f ? ` (${U.fmt(f.v.recursos)})` : ''}.</p>
        <div class="actions"><button type="button" class="btn" data-x>Cancelar</button><button type="submit" class="btn primary">Guardar</button></div>
      </form>`, (box, close) => {
      const form = box.querySelector('form');
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const g = (n) => U.parseNum(form.querySelector(`[name=${n}]`).value) || 0;
        Store.data.fortuna = {
          liquida: g('liquida'), desde: Date.now(),
          manual: { objetos: g('objetos'), monturas: g('monturas'), ordenes: g('ordenes'), oroCantidad: g('oroCantidad'), oroPrecio: g('oroPrecio'), casas: g('casas'), otros: g('otros') },
        };
        Store.save();
        R().registrarFortuna();
        close();
        U.toast('Datos de la fortuna guardados', 'ok');
        done();
      });
    }, { cls: 'wide' });
  }

  window.Fortuna = { render, editar };
})();
