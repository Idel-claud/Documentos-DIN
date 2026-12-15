/* Documentos DIN: interfaz (lista, editor, vista previa) y guardado local. */
(function () {
  'use strict';

  const R = window.DinRender;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Math.random().toString(36).slice(2, 10);
  const hoy = () => new Date().toISOString().slice(0, 10);

  const TIPOS_CAJA = ['CDP4', 'CDP8', 'HTTB001', 'HTTB002', 'MOD32', 'MOD48', 'RACKFTTH'];
  const RISERS = ['16 FO', '24 FO', '32 FO', '48 FO', 'RACKFTTH', 'A DEMANDA'];
  const ROLES = ['Presidente', 'Administrador', 'Portero', 'Conserje', 'Vecino'];
  const UBICACIONES = ['RITI', 'RITU', 'CUARTO CONTADORES', 'REGISTRO', 'GARAJE', 'FACHADA'];

  // ------------------------------------------------------------- almacenamiento

  const CLAVE = 'din:documentos';
  const Almacen = {
    todos() {
      try { return JSON.parse(localStorage.getItem(CLAVE)) || []; } catch { return []; }
    },
    guardarTodos(l) { localStorage.setItem(CLAVE, JSON.stringify(l)); },
    obtener(id) { return this.todos().find((d) => d.id === id); },
    guardar(din) {
      din.actualizado = new Date().toISOString();
      const l = this.todos();
      const i = l.findIndex((d) => d.id === din.id);
      if (i >= 0) l[i] = din; else l.unshift(din);
      this.guardarTodos(l);
    },
    borrar(id) { this.guardarTodos(this.todos().filter((d) => d.id !== id)); },
  };

  function nuevoDin() {
    const pid = uid();
    return {
      id: uid(), tipo: 'fusionador', fecha: hoy(), equipo: '', gpon: '', localidad: '', nombre: '', modulo: '',
      contactos: [{ rol: 'Presidente', nombre: '', telefono: '' }], notas: '',
      cajas: [{ id: uid(), clase: 'CTO', codigo: '', tipo: 'HTTB001', color: R.PALETA[0], portalId: pid, plantaId: '', fusiones: '' }],
      portales: [{ id: pid, nombre: '1', vertical: '', uis: '', riser: 'A DEMANDA', metros: '', plantas: [] }],
    };
  }

  function normalizar(d) {
    const base = nuevoDin();
    const din = Object.assign({}, base, d);
    din.id = d.id || uid();
    din.contactos = d.contactos || [];
    din.cajas = (d.cajas || []).map((c) => Object.assign({ id: uid(), clase: 'CTO', codigo: '', tipo: '', color: R.PALETA[0], portalId: '', plantaId: '', fusiones: '', ctoId: '', ubicacion: '' }, c));
    din.portales = (d.portales || []).map((p) => Object.assign({ id: uid(), nombre: '', vertical: '', uis: '', riser: '', metros: '' }, p, {
      plantas: (p.plantas || []).map((pl) => Object.assign({ id: uid(), nombre: '' }, pl, {
        puertas: (pl.puertas || []).map((s) => Object.assign({ texto: '', cajaId: '' }, s)),
      })),
    }));
    return din;
  }

  // -------------------------------------------------------------------- estado

  let din = null;
  let tab = 'datos';
  let tGuardar = null;

  function guardarPronto() {
    $('#estado').textContent = 'Guardando…';
    clearTimeout(tGuardar);
    tGuardar = setTimeout(() => {
      Almacen.guardar(din);
      $('#estado').textContent = 'Guardado';
    }, 400);
  }

  function obtenerRuta(obj, ruta) {
    return ruta.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
  }
  function fijarRuta(obj, ruta, valor) {
    const ks = ruta.split('.');
    const ult = ks.pop();
    const o = ks.reduce((a, k) => a[k], obj);
    o[ult] = valor;
  }

  // -------------------------------------------------------------------- vistas

  function mostrarLista() {
    din = null;
    $('#vista-editor').hidden = true;
    $('#vista-lista').hidden = false;
    $('#btn-volver').hidden = true;
    $('#titulo').textContent = 'Documentos DIN';
    $('#estado').textContent = '';
    pintarLista();
    if (location.hash) history.replaceState(null, '', location.pathname);
  }

  function pintarLista() {
    const q = $('#buscar').value.trim().toLowerCase();
    const docs = Almacen.todos().filter((d) => !q || JSON.stringify([d.nombre, d.gpon, d.localidad, (d.cajas || []).map((c) => c.codigo)]).toLowerCase().includes(q));
    $('#lista').innerHTML = docs.length ? docs.map((d) => {
      const ctos = (d.cajas || []).filter((c) => c.clase === 'CTO').map((c) => c.codigo).filter(Boolean).join(', ');
      return `<li>
        <button class="item" data-abrir="${esc(d.id)}">
          <b>${esc(d.nombre || '(sin nombre)')}</b>
          <span>${esc([d.localidad, d.gpon].filter(Boolean).join(' · '))}</span>
          <span>${ctos ? 'CTO ' + esc(ctos) + ' · ' : ''}${esc(d.tipo === 'celador' ? 'Celador' : 'Fusionador')} · ${esc(R.fechaES(d.fecha))}</span>
        </button>
        <div class="mini">
          <button data-duplicar="${esc(d.id)}">Duplicar</button>
          <button data-borrar="${esc(d.id)}" class="peligro">Borrar</button>
        </div>
      </li>`;
    }).join('') : '<li class="vacio">No hay DIN guardados todavía.</li>';
  }

  function abrir(id) {
    const d = Almacen.obtener(id);
    if (!d) return mostrarLista();
    din = normalizar(d);
    $('#vista-lista').hidden = true;
    $('#vista-editor').hidden = false;
    $('#btn-volver').hidden = false;
    $('#estado').textContent = '';
    location.hash = 'din=' + encodeURIComponent(id);
    cambiarTab(tab);
  }

  function cambiarTab(t) {
    tab = t;
    $$('.pestanas button').forEach((b) => b.classList.toggle('activa', b.dataset.tab === t));
    $$('.tab').forEach((s) => { s.hidden = s.id !== 'tab-' + t; });
    actualizarTitulo();
    pintarTab();
    window.scrollTo(0, 0);
  }

  function actualizarTitulo() {
    $('#titulo').textContent = din.nombre || 'DIN sin nombre';
  }

  function pintarTab() {
    if (tab === 'datos') pintarDatos();
    else if (tab === 'cajas') pintarCajas();
    else if (tab === 'portales') pintarPortales();
    else pintarVista();
  }

  const campo = (etq, ruta, extra = '') =>
    `<label>${etq}<input data-bind="${ruta}" value="${esc(obtenerRuta(din, ruta))}" ${extra}></label>`;

  function datalists() {
    return `<datalist id="dl-tipos">${TIPOS_CAJA.map((t) => `<option value="${t}">`).join('')}</datalist>
      <datalist id="dl-riser">${RISERS.map((t) => `<option value="${t}">`).join('')}</datalist>
      <datalist id="dl-ubic">${UBICACIONES.map((t) => `<option value="${t}">`).join('')}</datalist>
      <datalist id="dl-roles">${ROLES.map((t) => `<option value="${t}">`).join('')}</datalist>`;
  }

  function pintarDatos() {
    const celador = din.tipo === 'celador';
    $('#tab-datos').innerHTML = `${datalists()}
      <div class="tarjeta">
        <div class="segmentado">
          <label><input type="radio" name="tipo" data-bind="tipo" value="fusionador" ${!celador ? 'checked' : ''}> DIN fusionador</label>
          <label><input type="radio" name="tipo" data-bind="tipo" value="celador" ${celador ? 'checked' : ''}> DIN celador</label>
        </div>
        <div class="rejilla">
          ${campo('Fecha', 'fecha', 'type="date"')}
          ${campo('Equipo', 'equipo', 'placeholder="FM22" autocapitalize="characters"')}
          ${campo('GPON', 'gpon', 'placeholder="TORROXY10.1" autocapitalize="characters"')}
          ${campo('Localidad', 'localidad', 'autocapitalize="characters"')}
        </div>
        ${campo('Nombre / dirección de la finca', 'nombre', 'autocapitalize="characters"')}
        ${campo('Módulo cliente del que depende' + (celador ? '' : ' (DIN celador)'), 'modulo')}
      </div>
      <div class="tarjeta">
        <h3>Contactos</h3>
        ${din.contactos.map((c, i) => `<div class="fila contacto">
          <input data-bind="contactos.${i}.rol" value="${esc(c.rol)}" placeholder="Rol" list="dl-roles">
          <input data-bind="contactos.${i}.nombre" value="${esc(c.nombre)}" placeholder="Nombre">
          <input data-bind="contactos.${i}.telefono" value="${esc(c.telefono)}" placeholder="Teléfono / código" type="tel">
          <button class="icono peligro" data-accion="quitar-contacto" data-i="${i}" aria-label="Quitar contacto">✕</button>
        </div>`).join('')}
        <button data-accion="nuevo-contacto">+ Contacto</button>
      </div>
      <div class="tarjeta">
        <h3>Notas</h3>
        <textarea data-bind="notas" rows="4" placeholder="Acceso, llaves, horario, incidencias…">${esc(din.notas)}</textarea>
      </div>`;
  }

  /** "Portal 4" o "Portal 4 · Riser 2" si el portal tiene varias verticales. */
  function nombreVertical(p) {
    return `Portal ${p.nombre || '?'}${p.vertical ? ' · Riser ' + p.vertical : ''}`;
  }

  function opcionesPlantas(portalId, sel) {
    const p = din.portales.find((x) => x.id === portalId);
    const ops = [`<option value="">— Sin planta (al pie, CTO´s)</option>`];
    if (p) for (const pl of p.plantas) ops.push(`<option value="${esc(pl.id)}" ${pl.id === sel ? 'selected' : ''}>Planta ${esc(pl.nombre || '?')}</option>`);
    return ops.join('');
  }

  function pintarCajas() {
    const fus = din.tipo !== 'celador';
    $('#tab-cajas').innerHTML = `${datalists()}
      <p class="ayuda">Cada CTO o CD lleva un color. En <b>Portales</b>, asigna las puertas de cada planta a su caja y se marcarán con ese color en el DIN.</p>
      ${din.cajas.map((c, i) => `<div class="tarjeta caja" style="--color:${esc(c.color)}">
        <div class="fila">
          <select data-bind="cajas.${i}.clase" data-repinta>
            <option ${c.clase === 'CTO' ? 'selected' : ''}>CTO</option>
            <option ${c.clase === 'CD' ? 'selected' : ''}>CD</option>
          </select>
          <input data-bind="cajas.${i}.codigo" value="${esc(c.codigo)}" placeholder="${c.clase === 'CTO' ? 'Nº CTO (ej. 222757)' : 'CD1'}" autocapitalize="characters">
          <input data-bind="cajas.${i}.tipo" value="${esc(c.tipo)}" placeholder="Tipo" list="dl-tipos" autocapitalize="characters">
        </div>
        <div class="paleta">${R.PALETA.map((col) => `<button class="chip ${col === c.color ? 'sel' : ''}" style="background:${col}" data-accion="color" data-i="${i}" data-color="${col}" aria-label="Color ${col}"></button>`).join('')}</div>
        <div class="rejilla">
          <label>Portal<select data-bind="cajas.${i}.portalId" data-repinta>
            <option value="">—</option>
            ${din.portales.map((p) => `<option value="${esc(p.id)}" ${p.id === c.portalId ? 'selected' : ''}>${esc(nombreVertical(p))}</option>`).join('')}
          </select></label>
          <label>Planta donde se instala<select data-bind="cajas.${i}.plantaId">${opcionesPlantas(c.portalId, c.plantaId)}</select></label>
          ${c.clase === 'CTO' ? `<label>Ubicación<input data-bind="cajas.${i}.ubicacion" value="${esc(c.ubicacion)}" list="dl-ubic" placeholder="RITI, RITU, cuarto de contadores…" autocapitalize="characters"></label>` : ''}
          ${c.clase === 'CD' ? `<label>Va a la CTO<select data-bind="cajas.${i}.ctoId">
            <option value="">—</option>
            ${din.cajas.filter((x) => x.clase === 'CTO').map((x) => `<option value="${esc(x.id)}" ${x.id === c.ctoId ? 'selected' : ''}>CTO ${esc(x.codigo || '?')}</option>`).join('')}
          </select></label>` : ''}
          ${c.clase === 'CD' ? `<label>Nº de fusiones${fus ? '' : ' (fusionador)'}<input data-bind="cajas.${i}.fusiones" value="${esc(c.fusiones)}" type="number" min="0" inputmode="numeric"></label>` : ''}
        </div>
        <div class="acciones derecha">
          <span class="ayuda">${puertasDe(c.id)}</span>
          <button class="peligro" data-accion="quitar-caja" data-i="${i}">Quitar</button>
        </div>
      </div>`).join('')}
      <div class="acciones">
        <button data-accion="nueva-cto">+ CTO</button>
        <button data-accion="nueva-cd">+ CD (CDP en planta)</button>
      </div>`;
  }

  function puertasDe(cajaId) {
    let n = 0, pl = 0;
    for (const p of din.portales) for (const x of p.plantas) {
      const s = x.puertas.filter((s) => s.cajaId === cajaId);
      if (s.length) pl++;
      for (const t of s) n += R.contarPuertas(t.texto);
    }
    return n ? `Cubre ${n} UIs en ${pl} planta${pl === 1 ? '' : 's'}` : 'Sin puertas asignadas';
  }

  function selectorCaja(ruta, sel) {
    const c = din.cajas.find((x) => x.id === sel);
    return `<select data-bind="${ruta}" data-repinta class="sel-caja" style="--color:${c ? esc(c.color) : 'transparent'}">
      <option value="">Sin caja</option>
      ${din.cajas.map((x) => `<option value="${esc(x.id)}" ${x.id === sel ? 'selected' : ''}>${esc(x.clase)} ${esc(x.codigo || '?')}</option>`).join('')}
    </select>`;
  }

  function pintarPortales() {
    $('#tab-portales').innerHTML = `${datalists()}
      ${din.portales.map((p, i) => `<div class="tarjeta portal">
        <div class="rejilla">
          ${campo('Portal', `portales.${i}.nombre`)}
          <label>Nº de riser <small>(si el portal tiene varias verticales)</small><input data-bind="portales.${i}.vertical" value="${esc(p.vertical)}" inputmode="numeric" placeholder="1, 2, 3…"></label>
          <label>UIS<input data-bind="portales.${i}.uis" value="${esc(p.uis)}" placeholder="auto: ${R.uisPortal(p)}" inputmode="numeric"></label>
          <label>Riser<input data-bind="portales.${i}.riser" value="${esc(p.riser)}" list="dl-riser" autocapitalize="characters"></label>
          <label>Metros de riser${din.tipo === 'celador' ? '' : ' (celador)'}<input data-bind="portales.${i}.metros" value="${esc(p.metros)}" inputmode="decimal"></label>
        </div>
        <h3>Plantas <small>(de arriba a abajo)</small></h3>
        <button data-accion="planta-arriba" data-p="${i}">+ Planta arriba</button>
        ${p.plantas.map((pl, j) => `<div class="planta">
          <div class="fila">
            <input class="nombre-planta" data-bind="portales.${i}.plantas.${j}.nombre" value="${esc(pl.nombre)}" placeholder="Planta" autocapitalize="characters">
            <button class="icono" data-accion="subir" data-p="${i}" data-j="${j}" aria-label="Subir">↑</button>
            <button class="icono" data-accion="bajar" data-p="${i}" data-j="${j}" aria-label="Bajar">↓</button>
            <button class="icono peligro" data-accion="quitar-planta" data-p="${i}" data-j="${j}" aria-label="Quitar planta">✕</button>
          </div>
          ${pl.puertas.map((s, k) => `<div class="fila tramo">
            <input data-bind="portales.${i}.plantas.${j}.puertas.${k}.texto" value="${esc(s.texto)}" placeholder="Puertas (1-2, A,B,C…)" autocapitalize="characters">
            ${selectorCaja(`portales.${i}.plantas.${j}.puertas.${k}.cajaId`, s.cajaId)}
            <button class="icono peligro" data-accion="quitar-tramo" data-p="${i}" data-j="${j}" data-k="${k}" aria-label="Quitar puertas">✕</button>
          </div>`).join('')}
          <button class="enlace" data-accion="nuevo-tramo" data-p="${i}" data-j="${j}">+ puertas de otra caja</button>
        </div>`).join('')}
        <button data-accion="planta-abajo" data-p="${i}">+ Planta abajo</button>
        <div class="acciones derecha">
          <button data-accion="generar-plantas" data-p="${i}">Generar plantas…</button>
          <button data-accion="otra-vertical" data-p="${i}">+ Otra vertical en este portal</button>
          <button data-accion="duplicar-portal" data-p="${i}">Duplicar portal</button>
          <button class="peligro" data-accion="quitar-portal" data-p="${i}">Quitar portal</button>
        </div>
      </div>`).join('')}
      <button class="primario" data-accion="nuevo-portal">+ Portal / vertical</button>`;
  }

  function avisos() {
    const out = [];
    const sinCaja = [];
    for (const p of din.portales) for (const pl of p.plantas) for (const s of pl.puertas) if (s.texto && !s.cajaId) sinCaja.push(`P${p.nombre} ${pl.nombre}`);
    if (sinCaja.length) out.push(`Puertas sin CTO/CD (no saldrán coloreadas): ${sinCaja.slice(0, 8).join(', ')}${sinCaja.length > 8 ? '…' : ''}`);
    if (din.tipo !== 'celador') {
      const cds = din.cajas.filter((c) => c.clase === 'CD' && (c.fusiones === '' || c.fusiones == null));
      if (cds.length) out.push(`Falta el nº de fusiones en: ${cds.map((c) => c.codigo || 'CD').join(', ')}`);
    }
    const sinUbic = din.cajas.filter((c) => !c.portalId);
    const sinCto = din.cajas.filter((c) => c.clase === 'CD' && !c.ctoId);
    if (sinCto.length && din.cajas.some((c) => c.clase === 'CTO')) out.push(`CD sin CTO asignada: ${sinCto.map((c) => c.codigo || 'CD').join(', ')}`);
    if (sinUbic.length) out.push(`Cajas sin portal: ${sinUbic.map((c) => `${c.clase} ${c.codigo || '?'}`).join(', ')}`);
    if (!din.nombre) out.push('Falta el nombre / dirección de la finca.');
    return out;
  }

  async function pintarVista() {
    $('#btn-compartir').hidden = !(navigator.canShare && navigator.canShare({ files: [new File([''], 'a.pdf', { type: 'application/pdf' })] }));
    const av = avisos();
    $('#avisos').innerHTML = av.map((a) => `<p>⚠ ${esc(a)}</p>`).join('');
    const cont = $('#preview');
    const ancho = Math.min(cont.clientWidth || 800, 900);
    await DinPDF.vistaPrevia(din, cont, ancho);
  }

  // ------------------------------------------------------------------ acciones

  function siguienteCD() {
    const nums = din.cajas.filter((c) => c.clase === 'CD').map((c) => parseInt(String(c.codigo).replace(/\D/g, ''), 10) || 0);
    return 'CD' + ((nums.length ? Math.max(...nums) : 0) + 1);
  }

  function colorLibre() {
    const usados = new Set(din.cajas.map((c) => c.color));
    return R.PALETA.find((c) => !usados.has(c)) || R.PALETA[din.cajas.length % R.PALETA.length];
  }

  const acciones = {
    'nuevo-contacto': () => din.contactos.push({ rol: '', nombre: '', telefono: '' }),
    'quitar-contacto': (d) => din.contactos.splice(+d.i, 1),
    'nueva-cto': () => din.cajas.push({ id: uid(), clase: 'CTO', codigo: '', tipo: 'HTTB001', color: colorLibre(), portalId: din.portales[0]?.id || '', plantaId: '', fusiones: '', ubicacion: 'RITI' }),
    'nueva-cd': () => din.cajas.push({ id: uid(), clase: 'CD', codigo: siguienteCD(), tipo: 'CDP8', color: colorLibre(), portalId: din.portales[0]?.id || '', plantaId: '', fusiones: '', ctoId: (din.cajas.find((c) => c.clase === 'CTO') || {}).id || '' }),
    'quitar-caja': (d) => {
      const c = din.cajas[+d.i];
      if (!confirm(`¿Quitar ${c.clase} ${c.codigo || ''}? Sus puertas quedarán sin caja.`)) return false;
      din.cajas.splice(+d.i, 1);
      for (const p of din.portales) for (const pl of p.plantas) for (const s of pl.puertas) if (s.cajaId === c.id) s.cajaId = '';
      din.cajas.forEach((x) => { if (x.ctoId === c.id) x.ctoId = ''; });
    },
    color: (d) => { din.cajas[+d.i].color = d.color; },
    'nuevo-portal': () => {
      const ult = din.portales[din.portales.length - 1];
      const n = parseInt(ult?.nombre, 10);
      din.portales.push({ id: uid(), nombre: isNaN(n) ? '' : String(n + 1), uis: '', riser: ult?.riser || '', metros: '', plantas: [] });
    },
    'otra-vertical': (d) => {
      const p = din.portales[+d.p];
      const hermanas = din.portales.filter((x) => x.nombre === p.nombre);
      if (!p.vertical) p.vertical = '1';
      const max = Math.max(...hermanas.map((x) => parseInt(x.vertical, 10) || 1));
      const ult = din.portales.indexOf(hermanas[hermanas.length - 1]);
      din.portales.splice(ult + 1, 0, {
        id: uid(), nombre: p.nombre, vertical: String(max + 1), uis: '', riser: p.riser, metros: '',
        plantas: p.plantas.map((pl) => ({ id: uid(), nombre: pl.nombre, puertas: [{ texto: '', cajaId: '' }] })),
      });
    },
    'duplicar-portal': (d) => {
      const p = din.portales[+d.p];
      const copia = JSON.parse(JSON.stringify(p));
      copia.id = uid();
      const n = parseInt(p.nombre, 10);
      copia.nombre = isNaN(n) ? p.nombre + ' (copia)' : String(n + 1);
      copia.plantas.forEach((pl) => { pl.id = uid(); pl.puertas.forEach((s) => { s.cajaId = ''; }); });
      din.portales.splice(+d.p + 1, 0, copia);
    },
    'quitar-portal': (d) => {
      const p = din.portales[+d.p];
      if (!confirm(`¿Quitar el portal ${p.nombre} y sus plantas?`)) return false;
      din.portales.splice(+d.p, 1);
      din.cajas.forEach((c) => { if (c.portalId === p.id) { c.portalId = ''; c.plantaId = ''; } });
    },
    'planta-arriba': (d) => din.portales[+d.p].plantas.unshift({ id: uid(), nombre: '', puertas: [{ texto: '', cajaId: cajaPorDefecto(din.portales[+d.p]) }] }),
    'planta-abajo': (d) => din.portales[+d.p].plantas.push({ id: uid(), nombre: '', puertas: [{ texto: '', cajaId: cajaPorDefecto(din.portales[+d.p]) }] }),
    'quitar-planta': (d) => {
      const pl = din.portales[+d.p].plantas.splice(+d.j, 1)[0];
      din.cajas.forEach((c) => { if (c.plantaId === pl.id) c.plantaId = ''; });
    },
    subir: (d) => mover(din.portales[+d.p].plantas, +d.j, -1),
    bajar: (d) => mover(din.portales[+d.p].plantas, +d.j, 1),
    'nuevo-tramo': (d) => din.portales[+d.p].plantas[+d.j].puertas.push({ texto: '', cajaId: '' }),
    'quitar-tramo': (d) => din.portales[+d.p].plantas[+d.j].puertas.splice(+d.k, 1),
    'generar-plantas': (d) => { generarPlantas(+d.p); return false; },
  };

  function cajaPorDefecto(portal) {
    const enPortal = din.cajas.find((c) => c.portalId === portal.id);
    return (enPortal || din.cajas[0] || {}).id || '';
  }

  function mover(arr, i, d) {
    const j = i + d;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }

  function generarPlantas(pi) {
    const p = din.portales[pi];
    const dlg = $('#dlg-plantas');
    const f = dlg.querySelector('form');
    f.caja.innerHTML = `<option value="">Sin caja</option>` + din.cajas.map((c) => `<option value="${esc(c.id)}">${esc(c.clase)} ${esc(c.codigo || '?')}</option>`).join('');
    f.caja.value = cajaPorDefecto(p);
    dlg.onclose = () => {
      if (dlg.returnValue !== 'ok') return;
      if (p.plantas.length && !confirm('Se sustituirán las plantas actuales de este portal. ¿Seguir?')) return;
      const n = Math.max(0, Math.min(60, parseInt(f.n.value, 10) || 0));
      const caja = f.caja.value;
      const pl = [];
      const mk = (nombre, puertas) => ({ id: uid(), nombre, puertas: [{ texto: puertas, cajaId: puertas ? caja : '' }] });
      if (f.atico.value.trim()) pl.push(mk(f.atico.value.trim().toUpperCase(), f.puertas.value.trim().toUpperCase()));
      for (let k = n; k >= 1; k--) pl.push(mk(f.formato.value === 'ord' ? `${k}º` : String(k), f.puertas.value.trim().toUpperCase()));
      if (f.baja.value.trim()) pl.push(mk(f.baja.value.trim().toUpperCase(), f.puertasBaja.value.trim().toUpperCase()));
      const sot = Math.max(0, Math.min(6, parseInt(f.sotanos.value, 10) || 0));
      for (let k = 1; k <= sot; k++) pl.push({ id: uid(), nombre: `-${k}`, puertas: [{ texto: '', cajaId: '' }] });
      din.cajas.forEach((c) => { if (p.plantas.some((x) => x.id === c.plantaId)) c.plantaId = ''; });
      p.plantas = pl;
      guardarPronto();
      pintarTab();
    };
    dlg.showModal();
  }

  // ------------------------------------------------------------------- eventos

  document.addEventListener('input', (e) => {
    const el = e.target;
    if (!din || !el.dataset || !el.dataset.bind) return;
    if (el.type === 'radio' && !el.checked) return;
    fijarRuta(din, el.dataset.bind, el.value);
    if (el.dataset.bind === 'nombre') actualizarTitulo();
    guardarPronto();
  });

  document.addEventListener('change', (e) => {
    const el = e.target;
    if (!din || !el.dataset) return;
    if (el.dataset.bind === 'tipo' || el.hasAttribute('data-repinta')) {
      if (el.dataset.bind.endsWith('.portalId')) {
        const c = obtenerRuta(din, el.dataset.bind.replace(/\.portalId$/, ''));
        c.plantaId = '';
      }
      pintarTab();
    }
  });

  document.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.tab) return cambiarTab(d.tab);
    if (d.accion && din) {
      e.preventDefault();
      const r = acciones[d.accion](d);
      if (r !== false) { guardarPronto(); pintarTab(); }
      return;
    }
    if (d.abrir) return abrir(d.abrir);
    if (d.duplicar) {
      const o = normalizar(JSON.parse(JSON.stringify(Almacen.obtener(d.duplicar))));
      o.id = uid(); o.nombre = (o.nombre || '') + ' (copia)'; o.fecha = hoy();
      Almacen.guardar(o);
      return pintarLista();
    }
    if (d.borrar) {
      const o = Almacen.obtener(d.borrar);
      if (confirm(`¿Borrar el DIN "${o?.nombre || ''}" de este dispositivo? No se puede deshacer.`)) { Almacen.borrar(d.borrar); pintarLista(); }
      return;
    }
    if (d.ejemplo) {
      const o = normalizar(await (await fetch(d.ejemplo)).json());
      o.id = uid();
      Almacen.guardar(o);
      return abrir(o.id);
    }
  });

  $('#btn-nuevo').onclick = () => { const d = nuevoDin(); Almacen.guardar(d); tab = 'datos'; abrir(d.id); };
  $('#btn-volver').onclick = () => { if (din) Almacen.guardar(din); mostrarLista(); };
  $('#buscar').oninput = pintarLista;

  $('#input-importar').onchange = async (e) => {
    let n = 0;
    for (const f of e.target.files) {
      try {
        const datos = JSON.parse(await f.text());
        for (const d of Array.isArray(datos) ? datos : [datos]) {
          const o = normalizar(d);
          const existe = Almacen.obtener(o.id);
          if (existe && !confirm(`Ya existe "${existe.nombre}". ¿Sustituirlo por el importado?`)) o.id = uid();
          Almacen.guardar(o);
          n++;
        }
      } catch (err) {
        alert(`No se pudo leer ${f.name}: ${err.message}`);
      }
    }
    e.target.value = '';
    pintarLista();
    if (n) $('#estado').textContent = `${n} importado${n === 1 ? '' : 's'}`;
  };

  function descargar(blob, nombre) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }

  $('#btn-pdf').onclick = async () => {
    Almacen.guardar(din);
    const doc = await DinPDF.generarPDF(din);
    descargar(doc.output('blob'), DinPDF.nombreArchivo(din));
  };

  $('#btn-compartir').onclick = async () => {
    Almacen.guardar(din);
    const doc = await DinPDF.generarPDF(din);
    const file = new File([doc.output('blob')], DinPDF.nombreArchivo(din), { type: 'application/pdf' });
    try { await navigator.share({ files: [file], title: 'DIN ' + (din.nombre || '') }); } catch { /* cancelado */ }
  };

  $('#btn-exportar').onclick = () => {
    Almacen.guardar(din);
    const blob = new Blob([JSON.stringify(din, null, 1)], { type: 'application/json' });
    descargar(blob, DinPDF.nombreArchivo(din).replace(/\.pdf$/, '.json'));
  };

  window.addEventListener('resize', () => { if (din && tab === 'vista') pintarVista(); });

  // ------------------------------------------------------------------- arranque

  const m = /din=([^&]+)/.exec(location.hash);
  if (m && Almacen.obtener(decodeURIComponent(m[1]))) abrir(decodeURIComponent(m[1]));
  else mostrarLista();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  // Para pruebas automáticas.
  window.DinApp = { Almacen, normalizar, abrir, cambiarTab };
})();
