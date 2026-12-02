/* Utilidades generales: formato, parseo de números, almacenamiento y DOM */
(function () {
  'use strict';

  const STORAGE_KEY = 'ttp-albion-v1';

  const U = {
    uid() {
      return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    },

    esc(s) {
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    },

    fmt(n, dec) {
      if (n == null || n === '' || isNaN(n)) return '—';
      return Number(n).toLocaleString('es-ES', {
        maximumFractionDigits: dec == null ? 0 : dec,
        minimumFractionDigits: 0,
      });
    },

    fmtSigned(n) {
      if (n == null || isNaN(n)) return '—';
      return (n > 0 ? '+' : '') + U.fmt(n);
    },

    pct(n, dec) {
      if (n == null || !isFinite(n)) return '—';
      return U.fmt(n * 100, dec == null ? 1 : dec) + ' %';
    },

    /**
     * Convierte texto a número aceptando formatos habituales:
     * "1.234.567", "1,5", "1.5", "250k", "1,2m", "3kk", "2b"
     */
    parseNum(str) {
      if (typeof str === 'number') return str;
      let s = String(str == null ? '' : str).trim().toLowerCase().replace(/\s+/g, '');
      if (!s) return 0;
      let mult = 1;
      const m = s.match(/(kk|k|m|b)$/);
      if (m) {
        mult = { k: 1e3, kk: 1e6, m: 1e6, b: 1e9 }[m[1]];
        s = s.slice(0, -m[1].length);
      }
      const hasDot = s.includes('.');
      const hasComma = s.includes(',');
      if (hasDot && hasComma) {
        s = s.replace(/\./g, '').replace(',', '.');
      } else if (hasComma) {
        s = /^-?\d{1,3}(,\d{3})+$/.test(s) && mult === 1 ? s.replace(/,/g, '') : s.replace(',', '.');
      } else if (hasDot) {
        if (/^-?\d{1,3}(\.\d{3})+$/.test(s) && mult === 1) s = s.replace(/\./g, '');
      }
      const n = parseFloat(s);
      return isNaN(n) ? 0 : n * mult;
    },

    today() {
      const d = new Date();
      const off = d.getTimezoneOffset();
      return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
    },

    fmtDate(iso) {
      if (!iso) return '—';
      const [y, m, d] = iso.split('-');
      return `${d}/${m}/${y}`;
    },

    sum(arr, fn) {
      return arr.reduce((a, x) => a + (Number(fn ? fn(x) : x) || 0), 0);
    },

    $(sel, root) { return (root || document).querySelector(sel); },
    $$(sel, root) { return Array.from((root || document).querySelectorAll(sel)); },

    toast(msg, kind) {
      let box = document.getElementById('toasts');
      if (!box) {
        box = document.createElement('div');
        box.id = 'toasts';
        document.body.appendChild(box);
      }
      const el = document.createElement('div');
      el.className = 'toast ' + (kind || '');
      el.textContent = msg;
      box.appendChild(el);
      setTimeout(() => el.classList.add('out'), 2600);
      setTimeout(() => el.remove(), 3100);
    },

    numInput(name, value, attrs) {
      const v = value == null || value === '' ? '' : value;
      return `<input type="text" inputmode="decimal" class="num" name="${name}" value="${U.esc(v)}" ${attrs || ''}>`;
    },

    /**
     * Guarda un formulario solo con el botón "Guardar" (.save): la tecla Enter
     * dentro de un campo nunca envía el formulario.
     */
    onSave(form, fn) {
      form.addEventListener('submit', (e) => e.preventDefault());
      form.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.preventDefault();
      });
      U.$$('.save', form).forEach((b) => b.addEventListener('click', fn));
    },

    /**
     * Impuesto de venta del mercado: 4 % con premium, 8 % sin premium, y +2,5 % de tasa
     * de publicación si se vende con orden de venta. Los registros antiguos (sin campo
     * "impuesto") se tratan como importes ya netos (0 %).
     */
    taxRate(o) {
      if (!o) return 0;
      const base = { premium: 0.04, normal: 0.08 }[o.impuesto];
      if (base == null) return 0;
      return base + (o.orden ? 0.025 : 0);
    },
    /** Valor por defecto para registros nuevos, según la casilla "Premium" de la barra superior */
    taxDefault() {
      return { impuesto: Store.data.ajustes.premium ? 'premium' : 'normal', orden: false };
    },
    /** Campos del formulario: impuesto (select) y orden de venta (casilla) */
    taxFields(o) {
      const imp = o && o.impuesto ? o.impuesto : 'ninguno';
      return `<label>Impuesto de venta
          <select name="impuesto">
            <option value="premium" ${imp === 'premium' ? 'selected' : ''}>Con premium (4 %)</option>
            <option value="normal" ${imp === 'normal' ? 'selected' : ''}>Sin premium (8 %)</option>
            <option value="ninguno" ${imp === 'ninguno' ? 'selected' : ''}>Ya descontado (0 %)</option>
          </select></label>
        <label class="chk"><input type="checkbox" name="orden" ${o && o.orden ? 'checked' : ''}> Vendido con orden de venta <small>(+2,5 %)</small></label>`;
    },
    readTax(form) {
      const imp = form.querySelector('[name=impuesto]').value;
      return { impuesto: imp, orden: imp !== 'ninguno' && form.querySelector('[name=orden]').checked };
    },

    nowTime() {
      const d = new Date();
      return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    },

    tierLabel(t, e) {
      return 'T' + t + (e ? '.' + e : '');
    },

    download(filename, text) {
      const blob = new Blob([text], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    },
  };

  /* ---------- Almacenamiento ---------- */
  function emptyDB() {
    return {
      version: 1,
      operaciones: [],
      actividades: [],
      jugadores: [],
      inventario: [],
      islas: [],
      islaDias: [],
      ajustes: {},
    };
  }

  const Store = {
    data: emptyDB(),
    available: true,

    load() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) Store.data = Object.assign(emptyDB(), JSON.parse(raw));
      } catch (err) {
        Store.available = false;
        console.error('No se pudieron cargar los datos', err);
      }
      return Store.data;
    },

    save() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(Store.data));
      } catch (err) {
        Store.available = false;
        U.toast('No se pudo guardar en el navegador. Exporta una copia de seguridad.', 'error');
        console.error(err);
      }
    },

    replace(obj) {
      if (!obj || typeof obj !== 'object' || !Array.isArray(obj.operaciones) || !Array.isArray(obj.actividades)) {
        throw new Error('El archivo no tiene el formato esperado');
      }
      Store.data = Object.assign(emptyDB(), obj);
      Store.save();
    },

    reset() {
      Store.data = emptyDB();
      Store.save();
    },
  };

  window.U = U;
  window.Store = Store;
})();
