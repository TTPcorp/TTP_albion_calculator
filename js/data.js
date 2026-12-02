/* Acceso a los datos del juego (window.ALBION_DATA) y selector de objetos reutilizable */
(function () {
  'use strict';

  const RAW = window.ALBION_DATA || { families: {}, items: {}, categories: {}, subcategories: {} };
  const I = RAW.items;
  const F = RAW.families;

  // índice familia -> tier -> encantamiento -> id
  const famIndex = {};
  for (const id in I) {
    const it = I[id];
    const f = (famIndex[it.f] = famIndex[it.f] || {});
    const t = (f[it.t] = f[it.t] || {});
    if (t[it.e] == null || id.length < t[it.e].length) t[it.e] = id;
  }

  // etiquetas únicas para la lista de familias (datalist)
  const labelToFam = {};
  const famToLabel = {};
  const sortedFams = Object.keys(F)
    .filter((f) => famIndex[f])
    .sort((a, b) => F[a].n.localeCompare(F[b].n, 'es'));
  const seen = {};
  for (const f of sortedFams) seen[F[f].n] = (seen[F[f].n] || 0) + 1;
  for (const f of sortedFams) {
    let label = F[f].n;
    if (seen[label] > 1) {
      const sub = RAW.subcategories[F[f].s] || F[f].s || '';
      label = `${label} (${sub})`;
      if (labelToFam[label]) label = `${F[f].n} (${f})`;
    }
    labelToFam[label] = f;
    famToLabel[f] = label;
  }

  const REFINED = new Set(['refinedresources']);

  const D = {
    raw: RAW,
    item(id) { return I[id]; },
    family(f) { return F[f]; },
    families: sortedFams,
    famLabel(f) { return famToLabel[f] || (F[f] && F[f].n) || f; },
    famFromLabel(label) { return labelToFam[label] || null; },

    tiers(f) {
      return famIndex[f] ? Object.keys(famIndex[f]).map(Number).sort((a, b) => a - b) : [];
    },
    enchants(f, t) {
      return famIndex[f] && famIndex[f][t] ? Object.keys(famIndex[f][t]).map(Number).sort((a, b) => a - b) : [];
    },
    variantId(f, t, e) {
      return famIndex[f] && famIndex[f][t] ? famIndex[f][t][e] || null : null;
    },

    isRefined(id) {
      const it = I[id];
      return !!(it && F[it.f] && REFINED.has(F[it.f].s));
    },
    isRefiningFamily(f) {
      return !!(F[f] && REFINED.has(F[f].s));
    },

    itemName(id) {
      const it = I[id];
      return it ? it.n : id;
    },

    categoryName(c) { return RAW.categories[c] || c; },
    subcategoryName(s) { return RAW.subcategories[s] || s; },

    /** Valor de objeto (item value) usado por el juego para calcular la nutrición/tasa de estación */
    itemValue(id, depth) {
      const it = I[id];
      if (!it) return 0;
      if (it.v != null) return it.v;
      if ((depth || 0) > 8 || !it.r || !it.r.length) return 0;
      const rc = it.r[0];
      let v = 0;
      for (const [rid, count] of rc.r) v += count * D.itemValue(rid, (depth || 0) + 1);
      return v / (rc.n || 1);
    },

    /** Lista de familias para un desplegable de categoría */
    craftableByCategory() {
      const out = {};
      for (const f of sortedFams) {
        if (!F[f].k) continue;
        const c = F[f].c;
        (out[c] = out[c] || []).push(f);
      }
      return out;
    },
  };

  /* ---------- Selector de objetos (familia + tier + encantamiento) ---------- */
  let datalistBuilt = {};
  function ensureDatalist(id, filter) {
    if (datalistBuilt[id]) return;
    const dl = document.createElement('datalist');
    dl.id = id;
    dl.innerHTML = sortedFams
      .filter((f) => !filter || filter(F[f], f))
      .map((f) => `<option value="${U.esc(famToLabel[f])}"></option>`)
      .join('');
    document.body.appendChild(dl);
    datalistBuilt[id] = true;
  }

  const Picker = {
    /**
     * HTML de un selector. value = {fam, t, e, nombre}
     * opts.list: 'all' | 'resources' | 'craftable'
     */
    html(value, opts) {
      opts = opts || {};
      const listId = 'dl-' + (opts.list || 'all');
      ensureDatalist(listId, {
        all: null,
        resources: (fam) => fam.c === 'crafting' || fam.c === 'artefacts' || fam.c === 'materials',
        craftable: (fam) => !!fam.k,
      }[opts.list || 'all']);
      value = value || {};
      const label = value.fam ? D.famLabel(value.fam) : value.nombre || '';
      return `<div class="picker" data-picker>
        <input type="text" class="pk-name" list="${listId}" placeholder="${U.esc(opts.placeholder || 'Busca un objeto…')}" value="${U.esc(label)}">
        <select class="pk-tier">${Picker.tierOptions(value.fam, value.t)}</select>
        <select class="pk-ench">${Picker.enchOptions(value.fam, value.t, value.e)}</select>
      </div>`;
    },

    tierOptions(fam, t) {
      const tiers = fam ? D.tiers(fam) : [1, 2, 3, 4, 5, 6, 7, 8];
      if (t == null || !tiers.includes(Number(t))) t = tiers.includes(4) ? 4 : tiers[0];
      return tiers.map((x) => `<option value="${x}" ${Number(t) === x ? 'selected' : ''}>T${x}</option>`).join('');
    },

    enchOptions(fam, t, e) {
      let ench = fam ? D.enchants(fam, t) : [0, 1, 2, 3, 4];
      if (!ench.length) ench = [0];
      if (e == null || !ench.includes(Number(e))) e = ench[0];
      return ench.map((x) => `<option value="${x}" ${Number(e) === x ? 'selected' : ''}>.${x}</option>`).join('');
    },

    /** Conecta los eventos de todos los selectores dentro de root */
    bind(root, onChange) {
      U.$$('[data-picker]', root).forEach((pk) => {
        if (pk.dataset.bound) return;
        pk.dataset.bound = '1';
        const name = U.$('.pk-name', pk);
        const tier = U.$('.pk-tier', pk);
        const ench = U.$('.pk-ench', pk);
        name.addEventListener('change', () => {
          const fam = D.famFromLabel(name.value);
          const curT = Number(tier.value);
          tier.innerHTML = Picker.tierOptions(fam, curT);
          ench.innerHTML = Picker.enchOptions(fam, Number(tier.value), Number(ench.value));
          onChange && onChange(pk);
        });
        tier.addEventListener('change', () => {
          const fam = D.famFromLabel(name.value);
          ench.innerHTML = Picker.enchOptions(fam, Number(tier.value), Number(ench.value));
          onChange && onChange(pk);
        });
        ench.addEventListener('change', () => onChange && onChange(pk));
      });
    },

    read(pk) {
      const name = U.$('.pk-name', pk).value.trim();
      const fam = D.famFromLabel(name);
      const t = Number(U.$('.pk-tier', pk).value);
      const e = Number(U.$('.pk-ench', pk).value);
      return { fam: fam, nombre: fam ? D.family(fam).n : name, t: t, e: e, id: fam ? D.variantId(fam, t, e) : null };
    },
  };

  /** Nombre legible para una línea guardada {fam, nombre, t, e} */
  D.lineName = function (l) {
    const id = l.fam ? D.variantId(l.fam, l.t, l.e) : null;
    const base = id ? D.itemName(id) : l.nombre || '(sin nombre)';
    return base;
  };
  D.lineKey = function (l) {
    return (l.fam || l.nombre || '') + '|' + l.t + '|' + l.e;
  };

  window.D = D;
  window.Picker = Picker;
})();
