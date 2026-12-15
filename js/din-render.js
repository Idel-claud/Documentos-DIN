/*
 * Dibujo del DIN ("INFORME DE VERTICALES") con el diseño de la plantilla DIGI.
 *
 * El mismo código dibuja en PDF (jsPDF) y en <canvas> (vista previa), a través
 * de un "pintor" con unas pocas operaciones. Todas las medidas están en puntos
 * (A4 = 595.32 x 841.92) y con el origen arriba a la izquierda, como la plantilla.
 */
(function (global) {
  'use strict';

  const PAGE_W = 595.32;
  const PAGE_H = 841.92;

  // Colores medidos sobre la plantilla original.
  const C = {
    label: '#376092',   // títulos y etiquetas
    under: '#666666',   // subrayados "_____"
    fill: '#DCE6F2',    // relleno de cajas de portal y cuadros del riser
    border: '#385D8A',  // borde de cajas de portal y cuadros
    line: '#4A7EBB',    // riser y líneas horizontales
    field: '#000000',   // borde y texto de los campos
    check: '#1E7B34',   // check de planta con CD/CTO
  };

  // Paleta de "rotulador" para asociar pisos a cada CTO / CD.
  const PALETA = [
    '#FFE94D', // amarillo
    '#4DD8F0', // cian
    '#F27FE6', // rosa
    '#8EEA6E', // verde
    '#FFB04D', // naranja
    '#B79CFF', // violeta
    '#FF8A8A', // rojo
    '#7FB2FF', // azul
    '#C9A66B', // marrón
    '#B0B0B0', // gris
  ];

  // ---------------------------------------------------------------- utilidades

  function txt(v) { return v == null ? '' : String(v).trim(); }

  function fechaES(iso) {
    const v = txt(iso);
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : v;
  }

  /** Cuenta puertas de un texto tipo "1-2", "A,B,C,D", "A-D", "1º A". Aproximado. */
  function contarPuertas(texto) {
    const t = txt(texto);
    if (!t) return 0;
    let n = 0;
    for (const parte of t.split(/[,;/]+/)) {
      const p = parte.trim();
      if (!p) continue;
      const r = /^(\d+)\s*-\s*(\d+)$/.exec(p);
      const rl = /^([A-Za-z])\s*-\s*([A-Za-z])$/.exec(p);
      const num = /^[A-Za-z ]*?(\d+)$/.exec(p); // "LOCALES 3"
      if (r) n += Math.abs(+r[2] - +r[1]) + 1;
      else if (rl) n += Math.abs(rl[2].toUpperCase().charCodeAt(0) - rl[1].toUpperCase().charCodeAt(0)) + 1;
      else if (num && /[A-Za-z]{3,}/.test(p)) n += +num[1];
      else n += 1;
    }
    return n;
  }

  function uisPortal(portal) {
    let n = 0;
    for (const pl of portal.plantas || []) for (const s of pl.puertas || []) n += contarPuertas(s.texto);
    return n;
  }

  // ------------------------------------------------------------------ maqueta

  /**
   * Prepara las páginas: grupos de 4 portales por página y, si hay más plantas
   * de las que caben, varias hojas por grupo (las plantas altas primero).
   */
  function maquetar(din, lineasCab = 0) {
    const portales = (din.portales || []).length ? din.portales : [{ nombre: '', plantas: [] }];
    const grupos = [];
    for (let i = 0; i < portales.length; i += 4) grupos.push(portales.slice(i, i + 4));

    const conMetros = portales.some((p) => txt(p.metros));
    // Hueco entre NOMBRE y las cajas de portal: caben 2 líneas sin desplazar nada.
    const desplCab = Math.max(0, lineasCab - 2) * 9.5;
    const desplPortal = conMetros ? 13 : 0;
    const top = 249.5 + desplCab + desplPortal;     // inicio de la zona de plantas
    const bottom = 706;                               // fin (antes de "CTO´s")
    const avail = bottom - top;
    const PITCH = 57;                                 // paso de la plantilla
    const PITCH_MIN = 38;

    const paginas = [];
    for (const grupo of grupos) {
      const F = Math.max(1, ...grupo.map((p) => (p.plantas || []).length));
      const maxFilas = Math.floor(avail / PITCH_MIN);
      const hojas = Math.max(1, Math.ceil(F / maxFilas));
      const filas = Math.max(Math.ceil(F / hojas), Math.min(8, Math.floor(avail / PITCH)));
      const pitch = Math.min(PITCH, avail / filas);
      const total = hojas * filas;
      for (let h = 0; h < hojas; h++) {
        paginas.push({ grupo, hoja: h, hojas, filas, pitch, total, top, desplCab, desplPortal, conMetros, ultima: h === hojas - 1 });
      }
    }
    return { paginas };
  }

  function lineasNotas(din) {
    const out = [];
    const contactos = (din.contactos || []).filter((c) => txt(c.rol) || txt(c.nombre) || txt(c.telefono));
    if (contactos.length) {
      const partes = contactos.map((c) => [txt(c.rol), txt(c.nombre), txt(c.telefono)].filter(Boolean).join(' '));
      out.push({ etiqueta: 'CONTACTOS:', texto: partes.join('  ·  ') });
    }
    if (txt(din.notas)) out.push({ etiqueta: 'NOTAS:', texto: txt(din.notas) });
    return out;
  }

  // ------------------------------------------------------------------- dibujo

  /**
   * Dibuja el DIN completo con el pintor indicado.
   * pintor: { nuevaPagina(), imagen(nombre,x,y,w,h), rect(x,y,w,h,o), linea(x1,y1,x2,y2,o),
   *           texto(s,x,y,o), ancho(s,size,bold) }
   */
  function dibujar(din, p) {
    const cajas = din.cajas || [];
    const cajaPorId = new Map(cajas.map((c) => [c.id, c]));

    // Reparte las líneas de contactos/notas a lo ancho de la cabecera.
    const anchoNotas = 520 - 56.6;
    const lineas = [];
    for (const l of lineasNotas(din)) {
      const wEt = p.ancho(l.etiqueta + ' ', 7.5, true, true);
      const trozos = partir(p, l.texto, anchoNotas - wEt, 7.5);
      trozos.forEach((t, i) => lineas.push({ etiqueta: i === 0 ? l.etiqueta : '', texto: t, wEt }));
    }
    const lineasCab = lineas.slice(0, 8);
    const resto = lineas.slice(8);
    const { paginas } = maquetar(din, lineasCab.length);

    paginas.forEach((pg, idx) => {
      if (idx > 0) p.nuevaPagina();
      cabecera(p, din, pg, idx, paginas.length + (resto.length ? 1 : 0), lineasCab);
      // La plantilla siempre tiene 4 columnas: las que sobran se dejan en blanco.
      for (let i = 0; i < 4; i++) columna(p, din, pg.grupo[i] || { id: null, nombre: '', plantas: [] }, i, pg, cajaPorId, cajas);
      p.imagen('pie', 0, PAGE_H - 94.5, PAGE_W, 99.03);
    });

    if (resto.length) {
      p.nuevaPagina();
      cabecera(p, din, { conMetros: false, desplCab: 0 }, paginas.length, paginas.length + 1, []);
      let y = 160;
      p.texto('CONTACTOS Y NOTAS (continuación)', 56.6, y, { size: 9, bold: true, color: C.label, cal: true });
      y += 16;
      for (const l of resto) {
        if (l.etiqueta) p.texto(l.etiqueta, 56.6, y, { size: 7.5, bold: true, color: C.label, cal: true });
        p.texto(l.texto, 56.6 + l.wEt, y, { size: 7.5 });
        y += 9.5;
        if (y > 730) break;
      }
      p.imagen('pie', 0, PAGE_H - 94.5, PAGE_W, 99.03);
    }
  }

  function partir(p, texto, ancho, size) {
    const out = [];
    for (const parrafo of String(texto).split(/\n/)) {
      let linea = '';
      for (const palabra of parrafo.split(/\s+/)) {
        const prueba = linea ? linea + ' ' + palabra : palabra;
        if (p.ancho(prueba, size, false) <= ancho || !linea) linea = prueba;
        else { out.push(linea); linea = palabra; }
      }
      out.push(linea);
    }
    return out;
  }

  /** Texto encajado en una caja: reduce el tamaño hasta que cabe. */
  function textoCaja(p, s, x, y, w, h, o = {}) {
    s = txt(s);
    if (!s) return;
    let size = o.size || 10;
    const min = 4;
    while (size > min && p.ancho(s, size, o.bold) > w - 3) size -= 0.25;
    const base = y + h / 2 + size * 0.35;
    p.texto(s, x + 1.5, base, { size, bold: o.bold, color: o.color || C.field });
  }

  function campo(p, x, y, w, h) {
    p.rect(x, y, w, h, { stroke: C.field, lw: 0.6 });
  }

  function subrayado(p, x, y, w) {
    p.linea(x, y, x + w, y, { color: C.under, lw: 0.5 });
  }

  function cabecera(p, din, pg, idx, totalHojas, lineasCab) {
    p.imagen('cabecera', 0, -6, PAGE_W, 98.9);

    p.texto('INFORME DE VERTICALES', 56.6, 83, { size: 11, bold: true, color: C.label, cal: true });
    const tipo = txt(din.tipo) === 'celador' ? 'DIN CELADOR' : 'DIN FUSIONADOR';
    p.texto(tipo, 56.6 + p.ancho('INFORME DE VERTICALES', 11, true, true) + 8, 83, { size: 7.5, bold: true, color: C.under, cal: true });

    p.texto('FECHA:', 432.4, 83, { size: 6.5, bold: true, color: C.label, cal: true });
    subrayado(p, 458.2, 84, 51.6);
    campo(p, 458.5, 70, 51, 13.5);
    textoCaja(p, fechaES(din.fecha), 458.5, 70, 51, 13.5, { size: 8 });
    if (totalHojas > 1) {
      p.texto(`Hoja ${idx + 1} de ${totalHojas}`, 509.5, 94, { size: 6.5, color: C.under, cal: true, align: 'right' });
    }

    // EQUIPO / GPON / LOCALIDAD
    const yb = 109.5;
    p.texto('EQUIPO:', 56.6, yb, { size: 10, color: C.label, cal: true });
    subrayado(p, 97.7, yb + 1, 38.4);
    campo(p, 95.4, 98.6, 40, 12);
    textoCaja(p, din.equipo, 95.4, 98.6, 40, 12, { size: 8 });

    p.texto('GPON:', 146, yb, { size: 10, color: C.label, cal: true });
    subrayado(p, 178.3, yb + 1, 43.9);
    campo(p, 177, 98.6, 45, 12);
    textoCaja(p, din.gpon, 177, 98.6, 45, 12, { size: 8 });

    p.texto('LOCALIDAD:', 232.2, yb, { size: 10, color: C.label, cal: true });
    subrayado(p, 289, yb + 1, 87.6);
    campo(p, 288.5, 98.6, 88.5, 12);
    textoCaja(p, din.localidad, 288.5, 98.6, 88.5, 12, { size: 10 });

    // NOMBRE (+ MÓDULO en el DIN de celador)
    const yn = 129;
    p.texto('NOMBRE:', 56.6, yn, { size: 10, color: C.label, cal: true });
    subrayado(p, 103.3, yn + 1, 273.8);
    campo(p, 104.5, 117, 268, 13);
    textoCaja(p, din.nombre, 104.5, 117, 268, 13, { size: 10 });
    if (txt(din.modulo)) {
      p.texto('MÓDULO:', 385, yn, { size: 10, color: C.label, cal: true });
      campo(p, 432, 117, 78, 13);
      textoCaja(p, din.modulo, 432, 117, 78, 13, { size: 9 });
    }

    // Contactos y notas en el hueco libre bajo NOMBRE.
    let y = 146;
    for (const l of lineasCab) {
      if (l.etiqueta) p.texto(l.etiqueta, 56.6, y, { size: 7.5, bold: true, color: C.label, cal: true });
      p.texto(l.texto, 56.6 + l.wEt, y, { size: 7.5 });
      y += 9.5;
    }
  }

  function colX(i) { return 40.4 + i * 121.2; }

  function columna(p, din, portal, i, pg, cajaPorId, cajas) {
    const L = colX(i);
    const dc = pg.desplCab;

    // ---- caja del portal
    const bx = L + 25, by = 165.5 + dc, bw = 90.4, bh = pg.conMetros ? 60 : 47;
    p.rect(bx, by, bw, bh, { fill: C.fill, stroke: C.border, lw: 0.9 });
    const filasPortal = [
      ['PORTAL:', portal.nombre, 10],
      ['UIS:', txt(portal.uis) || (uisPortal(portal) || ''), 10],
      ['RISER:', [txt(portal.vertical) ? `R${txt(portal.vertical)}` : '', txt(portal.riser)].filter(Boolean).join(' · '), 7.5],
    ];
    if (pg.conMetros) filasPortal.push(['M. RISER:', txt(portal.metros) ? `${txt(portal.metros)} m` : '', 7.5]);
    filasPortal.forEach(([et, val, size], k) => {
      const yy = by + 13 + k * 13.2;
      p.texto(et, L + 30, yy, { size: 7.5, color: C.label, cal: true });
      const fx = L + 30 + p.ancho(et, 7.5, false, true) + 1, fw = bx + bw - 3 - fx;
      campo(p, fx, yy - 9.5, fw, 12);
      textoCaja(p, val, fx, yy - 9.5, fw, 12, { size });
    });

    // ---- cabecera de columna
    const top = pg.top;
    const hy = top - 21.5; // baseline "No. CDP"
    p.texto('No. CDP', L + 23.4, hy, { size: 7.5, color: C.label, cal: true });
    p.texto('TIPO CDP', L + 23.4, hy + 10, { size: 7.5, color: C.label, cal: true });
    p.texto('PLANTA', L + 62.8, hy, { size: 7.5, color: C.label, cal: true });
    p.texto('PUERTAS', L + 62.8, hy + 10, { size: 7.5, color: C.label, cal: true });
    p.linea(L + 57.5, hy - 7, L + 57.5, hy + 11, { color: C.line, lw: 0.6 });
    p.linea(L + 21, top - 2, L + 55, top - 2, { color: C.line, lw: 0.6 });
    p.linea(L + 60, top - 2, L + 117, top - 2, { color: C.line, lw: 0.6 });

    // ---- plantas
    const s = pg.pitch / 57;
    const bxH = Math.min(14.4, 14.4 * Math.max(s, 0.72));
    const sq = 15.7 * Math.max(s, 0.68);
    const riserX = L + 57.5;
    const plantas = portal.plantas || [];
    const offset = pg.total - plantas.length; // alineadas abajo (bajo con bajo)
    const yFin = pg.ultima ? 723 : 712;
    p.linea(riserX, top - 2, riserX, yFin, { color: C.line, lw: 0.8 });

    const leftX = L + 2.6, leftW = 50.5, rightX = L + 63, rightW = 51.5;

    for (let f = 0; f < pg.filas; f++) {
      const g = pg.hoja * pg.filas + f;           // fila global
      const planta = plantas[g - offset];
      const y0 = top + 9 * s + f * pg.pitch;       // centro de la fila PLANTA
      const yS = y0 + 18.3 * s;                    // centro del cuadro del riser
      const yP = y0 + 37.3 * s;                    // centro de la fila PUERTAS
      const yL = y0 + 46.5 * s;                    // línea horizontal

      // Cajas (CTO/CD) instaladas en esta planta.
      const aqui = planta ? cajas.filter((c) => c.portalId === portal.id && c.plantaId && c.plantaId === planta.id) : [];

      // fila PLANTA: No. CDP | PLANTA
      campo(p, leftX, y0 - bxH / 2, leftW, bxH);
      campo(p, rightX, y0 - bxH / 2, rightW, bxH);
      // En la planta de una CTO se indica dónde está (RITI, RITU, cuarto de contadores…).
      if (aqui.length) marcados(p, aqui.map((c) => ({ t: (c.clase === 'CTO' && txt(c.ubicacion)) || c.codigo, color: c.color })), leftX, y0 - bxH / 2, leftW, bxH, 9 * Math.max(s, 0.8));
      if (planta) {
        // El nombre de la planta lleva el color de la caja que la cubre (o de la instalada en ella si no hay puertas).
        const seg = (planta.puertas || []).find((x) => txt(x.texto) && cajaPorId.get(x.cajaId));
        const color = seg ? cajaPorId.get(seg.cajaId).color : aqui.length ? aqui[0].color : null;
        marcados(p, [{ t: planta.nombre, color }], rightX, y0 - bxH / 2, rightW, bxH, 11 * Math.max(s, 0.8));
      }

      // cuadro del riser
      p.rect(riserX - sq / 2, yS - sq / 2, sq, sq, { fill: C.fill, stroke: C.border, lw: 0.6 });
      // Check en las plantas donde se instala una CD o una CTO.
      if (aqui.length) {
        const k = sq * 0.5;
        p.linea(riserX - k * 0.55, yS + k * 0.02, riserX - k * 0.12, yS + k * 0.45, { color: C.check, lw: 1.4 });
        p.linea(riserX - k * 0.12, yS + k * 0.45, riserX + k * 0.6, yS - k * 0.5, { color: C.check, lw: 1.4 });
      }
      if (aqui.length) {
        const fus = aqui.filter((c) => c.clase === 'CD' && txt(c.fusiones)).map((c) => `${txt(c.fusiones)} FUS.`);
        if (fus.length) p.texto(fus.join(' / '), riserX - sq / 2 - 3, yS + 2.5, { size: 7, bold: true, color: C.label, cal: true, align: 'right' });
      }

      // fila PUERTAS: TIPO CDP | PUERTAS
      campo(p, leftX, yP - bxH / 2, leftW, bxH);
      campo(p, rightX, yP - bxH / 2, rightW, bxH);
      if (aqui.length) marcados(p, aqui.map((c) => ({ t: c.tipo, color: c.color })), leftX, yP - bxH / 2, leftW, bxH, 9 * Math.max(s, 0.8));
      if (planta) {
        const segs = (planta.puertas || []).filter((x) => txt(x.texto)).map((x) => {
          const c = cajaPorId.get(x.cajaId);
          return { t: x.texto, color: c ? c.color : null };
        });
        marcados(p, segs, rightX, yP - bxH / 2, rightW, bxH, 11 * Math.max(s, 0.8));
      }
      p.linea(L + 21, yL, L + 117, yL, { color: C.line, lw: 0.6 });
    }

    // ---- pie de columna: CTO´s (solo en la última hoja del grupo)
    if (pg.ultima) {
      p.texto('CTO´s', L + 13, 719, { size: 7.5, color: C.label, cal: true });
      // CTO´s de esta vertical: las instaladas en ella y aquellas de las que cuelgan sus CD.
      const ctos = [];
      if (portal.id) {
        for (const c of cajas) if (c.clase === 'CTO' && c.portalId === portal.id) ctos.push(c);
        for (const cd of cajas) {
          if (cd.clase !== 'CD' || cd.portalId !== portal.id || !cd.ctoId) continue;
          const c = cajaPorId.get(cd.ctoId);
          if (c && !ctos.includes(c)) ctos.push(c);
        }
      }
      campo(p, leftX, 723.5, leftW, 13);
      campo(p, rightX, 723.5, rightW, 13);
      if (ctos.length) {
        const sinPlanta = ctos.find((c) => !c.plantaId && c.portalId === portal.id);
        const pie = sinPlanta ? [txt(sinPlanta.tipo) || 'CTO', txt(sinPlanta.ubicacion)].filter(Boolean).join(' · ') : 'CTO';
        textoCaja(p, pie, leftX, 723.5, leftW, 13, { size: 9 });
        marcados(p, ctos.map((c) => ({ t: c.codigo, color: c.color })), rightX, 723.5, rightW, 13, 10);
      }
    } else {
      p.texto('continúa en la hoja siguiente', L + 60, 724, { size: 6, color: C.under, cal: true, align: 'center' });
    }
  }

  /** Textos seguidos, cada uno resaltado con el color de su caja. */
  function marcados(p, segs, x, y, w, h, size) {
    segs = segs.filter((sg) => txt(sg.t));
    if (!segs.length) return;
    const sep = ' / ';
    const medir = (sz) => segs.reduce((a, sg, k) => a + p.ancho(txt(sg.t), sz, false) + (k ? p.ancho(sep, sz, false) : 0), 0);
    while (size > 4 && medir(size) > w - 3) size -= 0.25;
    let cx = x + 1.5;
    const base = y + h / 2 + size * 0.35;
    segs.forEach((sg, k) => {
      if (k) { p.texto(sep, cx, base, { size }); cx += p.ancho(sep, size, false); }
      const t = txt(sg.t);
      const tw = p.ancho(t, size, false);
      if (sg.color) {
        const hh = size * 0.95;
        p.rect(cx - 1.2, base - size * 0.78, tw + 2.4, hh, { fill: sg.color, radius: hh / 2, alpha: 0.75 });
      }
      p.texto(t, cx, base, { size });
      cx += tw;
    });
  }

  // ---------------------------------------------------------------- pintores

  /** Pintor sobre jsPDF. imagenes: { cabecera: dataURL, pie: dataURL } */
  function pintorPDF(doc, imagenes) {
    const rgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
    const font = (size, bold, cal) => { doc.setFont(cal ? 'Carlito' : 'helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); };
    return {
      nuevaPagina() { doc.addPage('a4', 'portrait'); },
      imagen(nombre, x, y, w, h) { doc.addImage(imagenes[nombre], 'JPEG', x, y, w, h, nombre, 'FAST'); },
      rect(x, y, w, h, o = {}) {
        const alpha = o.alpha != null && o.alpha < 1;
        if (alpha) { doc.saveGraphicsState(); doc.setGState(new doc.GState({ opacity: o.alpha })); }
        if (o.fill) doc.setFillColor(...rgb(o.fill));
        if (o.stroke) { doc.setDrawColor(...rgb(o.stroke)); doc.setLineWidth(o.lw || 0.5); }
        const style = o.fill && o.stroke ? 'FD' : o.fill ? 'F' : 'S';
        if (o.radius) doc.roundedRect(x, y, w, h, o.radius, o.radius, style);
        else doc.rect(x, y, w, h, style);
        if (alpha) doc.restoreGraphicsState();
      },
      linea(x1, y1, x2, y2, o = {}) {
        doc.setDrawColor(...rgb(o.color || '#000000'));
        doc.setLineWidth(o.lw || 0.5);
        doc.line(x1, y1, x2, y2);
      },
      texto(s, x, y, o = {}) {
        font(o.size || 10, o.bold, o.cal);
        doc.setTextColor(...rgb(o.color || '#000000'));
        doc.text(String(s), x, y, { align: o.align || 'left', baseline: 'alphabetic' });
      },
      ancho(s, size, bold, cal) { font(size, bold, cal); return doc.getTextWidth(String(s)); },
    };
  }

  /**
   * Pintor sobre canvas (vista previa). Mide con jsPDF para que la maqueta sea
   * idéntica a la del PDF. paginas: función que devuelve un canvas nuevo por hoja.
   */
  function pintorCanvas(nuevaHoja, imagenes, escala, medidor) {
    let ctx = null;
    const empezar = () => {
      const cv = nuevaHoja();
      cv.width = Math.round(PAGE_W * escala);
      cv.height = Math.round(PAGE_H * escala);
      ctx = cv.getContext('2d');
      ctx.setTransform(escala, 0, 0, escala, 0, 0);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, PAGE_W, PAGE_H);
    };
    empezar();
    return {
      nuevaPagina: empezar,
      imagen(nombre, x, y, w, h) { if (imagenes[nombre]) ctx.drawImage(imagenes[nombre], x, y, w, h); },
      rect(x, y, w, h, o = {}) {
        ctx.save();
        if (o.alpha != null) ctx.globalAlpha = o.alpha;
        ctx.beginPath();
        if (o.radius && ctx.roundRect) ctx.roundRect(x, y, w, h, o.radius); else ctx.rect(x, y, w, h);
        if (o.fill) { ctx.fillStyle = o.fill; ctx.fill(); }
        if (o.stroke) { ctx.strokeStyle = o.stroke; ctx.lineWidth = o.lw || 0.5; ctx.stroke(); }
        ctx.restore();
      },
      linea(x1, y1, x2, y2, o = {}) {
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
        ctx.strokeStyle = o.color || '#000'; ctx.lineWidth = o.lw || 0.5; ctx.stroke();
      },
      texto(s, x, y, o = {}) {
        ctx.font = `${o.bold ? 'bold ' : ''}${o.size || 10}px ${o.cal ? 'Carlito, Calibri' : 'Helvetica, Arial'}, sans-serif`;
        ctx.fillStyle = o.color || '#000';
        ctx.textAlign = o.align || 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(String(s), x, y);
      },
      ancho: medidor,
    };
  }

  global.DinRender = { dibujar, maquetar, pintorPDF, pintorCanvas, PALETA, contarPuertas, uisPortal, fechaES, PAGE_W, PAGE_H };
})(typeof window !== 'undefined' ? window : globalThis);
