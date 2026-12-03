/* Arranque, navegación y gestión de datos (exportar / importar) */
(function () {
  'use strict';

  Store.load();

  function renderDatos(el) {
    const d = Store.data;
    const meta = D.raw;
    el.innerHTML = `
      <div class="page-head"><h1>Datos y copia de seguridad</h1></div>
      <section class="card">
        <h2>Calendario de beneficios y pérdidas</h2>
        <div id="cal"></div>
      </section>
      <section class="card">
        <h2>Tus datos</h2>
        <p>Todo se guarda en este navegador. Exporta una copia de vez en cuando o para pasarla a otro ordenador.</p>
        <div class="stats">
          <div class="stat"><span>Operaciones</span><b>${d.operaciones.length}</b></div>
          <div class="stat"><span>Actividades</span><b>${d.actividades.length}</b></div>
          <div class="stat"><span>Jugadores</span><b>${d.jugadores.length}</b></div>
        </div>
        ${Store.available ? '' : '<p class="neg">El navegador no permite guardar datos (modo privado o almacenamiento bloqueado). Exporta antes de cerrar.</p>'}
        <div class="actions">
          <button class="btn primary" id="exp">Exportar copia (.json)</button>
          <label class="btn">Importar copia…<input type="file" id="imp" accept=".json,application/json" hidden></label>
          <button class="btn danger" id="rst">Borrar todos los datos</button>
        </div>
      </section>
      <section class="card">
        <h2>Datos del juego</h2>
        <p>Recetas, tiers, encantamientos y nombres en español extraídos del volcado del cliente del juego
          (<a href="https://github.com/ao-data/ao-bin-dumps" target="_blank" rel="noopener">ao-data/ao-bin-dumps</a>),
          generados el <b>${U.fmtDate(meta.generated)}</b> · ${U.fmt(Object.keys(meta.items).length)} variantes de objetos.</p>
        <p class="hint">Para actualizarlos tras un parche: <code>python3 tools/build_data.py</code></p>
      </section>`;

    Calendario.mount(U.$('#cal', el));
    U.$('#exp', el).addEventListener('click', () => {
      U.download(`albion-facturas-${U.today()}.json`, JSON.stringify(Store.data, null, 2));
    });
    U.$('#imp', el).addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const rd = new FileReader();
      rd.onload = () => {
        try {
          const obj = JSON.parse(rd.result);
          if (!confirm('Esto sustituirá todos los datos actuales por los del archivo. ¿Continuar?')) return;
          Store.replace(obj);
          paintUser();
          U.toast('Copia importada', 'ok');
          route();
        } catch (err) {
          alert('No se pudo importar: ' + err.message);
        }
      };
      rd.readAsText(file);
    });
    U.$('#rst', el).addEventListener('click', () => {
      if (!confirm('¿Seguro que quieres borrar TODAS las facturas, actividades y jugadores?')) return;
      if (!confirm('Esta acción no se puede deshacer. ¿Borrar definitivamente?')) return;
      Store.reset();
      route();
      paintUser();
      Bienvenida.ask();
    });
  }

  const ROUTES = {
    inicio: (el) => Inicio.render(el),
    facturas: (el, p) => Facturas.render(el, p),
    actividades: (el, p) => Actividades.render(el, p),
    jugadores: (el, p) => Actividades.render(el, p),
    calculadora: (el) => Calculadora.render(el),
    islas: (el, parts) => Islas.render(el, parts),
    datos: (el) => renderDatos(el),
    fortuna: (el) => Fortuna.render(el),
  };

  function route() {
    const parts = (location.hash.replace(/^#\/?/, '') || 'inicio').split('/').filter(Boolean);
    const key = ROUTES[parts[0]] ? parts[0] : 'inicio';
    const main = document.getElementById('main');
    U.$$('nav a[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === (key === 'jugadores' ? 'actividades' : key)));
    try {
      ROUTES[key](main, parts.length ? parts : [key]);
    } catch (err) {
      console.error(err);
      main.innerHTML = `<p class="neg">Error al mostrar esta página: ${U.esc(err.message)}</p>`;
    }
    window.scrollTo(0, 0);
  }

  // filas clicables (facturas y actividades)
  document.addEventListener('click', (e) => {
    const row = e.target.closest('[data-go]');
    if (row && !e.target.closest('a,button,input,select,label')) location.hash = row.dataset.go;
  });
  document.addEventListener('keydown', (e) => {
    const row = e.target.closest && e.target.closest('[data-go]');
    if (row && e.key === 'Enter' && e.target === row) location.hash = row.dataset.go;
  });

  /* ---------- Bienvenida: pide el nombre del usuario ---------- */
  const Bienvenida = {
    ask(onDone) {
      if (document.querySelector('.modal-back')) return;
      const actual = (Store.data.ajustes.usuario || '').trim();
      const back = document.createElement('div');
      back.className = 'modal-back';
      back.innerHTML = `
        <form class="modal" role="dialog" aria-modal="true" aria-labelledby="m-tit" autocomplete="off">
          <img class="modal-logo" src="img/brand/logo.svg" alt="">
          <p class="modal-kicker">TTP</p>
          <h2 id="m-tit">${actual ? 'Tu nombre' : 'Te damos la bienvenida a <b>TTP Albion Manager</b>'}</h2>
          <p>${actual ? 'Cambia el nombre con el que te mostramos en la web.'
            : 'Tus facturas, actividades e islas en un solo sitio. ¿Cómo te llamas?'}</p>
          <label>Tu nombre<input type="text" name="usuario" maxlength="40" value="${U.esc(actual)}" placeholder="p. ej. el nombre de tu personaje" required></label>
          <div class="actions">${actual ? '<button type="button" class="btn" data-x>Cancelar</button>' : ''}
            <button type="submit" class="btn primary">${actual ? 'Guardar' : 'Empezar'}</button></div>
        </form>`;
      document.body.appendChild(back);
      const form = back.querySelector('form');
      const input = form.querySelector('input');
      setTimeout(() => input.focus(), 30);
      const close = () => back.remove();
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = input.value.trim();
        if (!name) { input.focus(); return; }
        Store.data.ajustes.usuario = name;
        Store.save();
        close();
        paintUser();
        U.toast(actual ? 'Nombre guardado' : `¡Hola, ${name}!`, 'ok');
        if (onDone) onDone(); else route();
      });
      const x = form.querySelector('[data-x]');
      if (x) {
        x.addEventListener('click', close);
        back.addEventListener('click', (e) => { if (e.target === back) close(); });
        back.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
      }
    },
  };
  window.Bienvenida = Bienvenida;

  const gu = document.getElementById('g-user');
  function paintUser() {
    const n = (Store.data.ajustes.usuario || '').trim();
    gu.hidden = !n;
    gu.innerHTML = n ? `Hola, <b>${U.esc(n)}</b>` : '';
  }
  gu.addEventListener('click', () => Bienvenida.ask());
  paintUser();

  const gp = document.getElementById('g-premium');
  gp.checked = !!Store.data.ajustes.premium;
  gp.addEventListener('change', () => {
    Store.data.ajustes.premium = gp.checked;
    Store.save();
    U.toast(gp.checked ? 'Premium activado: impuesto de venta 4 %' : 'Premium desactivado: impuesto de venta 8 %', 'ok');
  });
  window.addEventListener('hashchange', route);
  if (!window.ALBION_DATA) {
    document.getElementById('main').innerHTML = '<p class="neg">No se han encontrado los datos del juego (data/items-data.js).</p>';
  } else {
    route();
    try { Resumen.registrarFortuna(); } catch (err) { console.error(err); }
    if (!(Store.data.ajustes.usuario || '').trim()) Bienvenida.ask();
  }
})();
