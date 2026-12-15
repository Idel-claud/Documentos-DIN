/* Generación del PDF y de la vista previa a partir de un DIN. */
(function (global) {
  'use strict';

  const R = global.DinRender;
  const RUTAS = { cabecera: 'assets/cabecera-digi.jpg', pie: 'assets/pie-digi.jpg' };
  const FUENTES = { normal: 'fonts/Carlito-Regular.ttf', bold: 'fonts/Carlito-Bold.ttf' };
  let cacheFuentes = null;
  let cacheDataURL = null;
  let cacheImg = null;

  async function dataURLs() {
    if (cacheDataURL) return cacheDataURL;
    const out = {};
    for (const [k, ruta] of Object.entries(RUTAS)) {
      const blob = await (await fetch(ruta)).blob();
      out[k] = await new Promise((ok, ko) => {
        const fr = new FileReader();
        fr.onload = () => ok(fr.result);
        fr.onerror = ko;
        fr.readAsDataURL(blob);
      });
    }
    cacheDataURL = out;
    return out;
  }

  async function imagenes() {
    if (cacheImg) return cacheImg;
    const urls = await dataURLs();
    const out = {};
    await Promise.all(Object.entries(urls).map(([k, u]) => new Promise((ok) => {
      const im = new Image();
      im.onload = () => ok();
      im.onerror = () => ok();
      im.src = u;
      out[k] = im;
    })));
    cacheImg = out;
    return out;
  }

  async function fuentes() {
    if (cacheFuentes) return cacheFuentes;
    const out = {};
    for (const [estilo, ruta] of Object.entries(FUENTES)) {
      const buf = new Uint8Array(await (await fetch(ruta)).arrayBuffer());
      let bin = '';
      for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
      out[estilo] = { b64: btoa(bin), buf: buf.buffer };
      // Misma fuente para la vista previa en canvas.
      if (global.FontFace && document.fonts) {
        try {
          const ff = new FontFace('Carlito', buf.buffer, { weight: estilo === 'bold' ? '700' : '400' });
          document.fonts.add(await ff.load());
        } catch (e) { /* se usará Calibri/Arial */ }
      }
    }
    cacheFuentes = out;
    return out;
  }

  async function nuevoDoc() {
    const { jsPDF } = global.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait', compress: true });
    const f = await fuentes();
    for (const estilo of ['normal', 'bold']) {
      const nombre = `Carlito-${estilo}.ttf`;
      doc.addFileToVFS(nombre, f[estilo].b64);
      doc.addFont(nombre, 'Carlito', estilo);
    }
    return doc;
  }

  function nombreArchivo(din) {
    const limpio = (s) => String(s || '').trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '_');
    const ctos = (din.cajas || []).filter((c) => c.clase === 'CTO').map((c) => c.codigo).filter(Boolean);
    const partes = ['DIN', din.tipo === 'celador' ? 'CELADOR' : 'FUSIONADOR'];
    if (ctos.length) partes.push('CTO_' + ctos.join('-'));
    if (din.nombre) partes.push(din.nombre);
    return limpio(partes.join(' ')).slice(0, 120) + '.pdf';
  }

  async function generarPDF(din) {
    const doc = await nuevoDoc();
    doc.setProperties({ title: 'INFORME DE VERTICALES - ' + (din.nombre || ''), creator: 'Documentos DIN' });
    R.dibujar(din, R.pintorPDF(doc, await dataURLs()));
    return doc;
  }

  /** Dibuja la vista previa en contenedor (un canvas por hoja). */
  async function vistaPrevia(din, contenedor, ancho) {
    const imgs = await imagenes();
    const medidor = await nuevoDoc();
    const pintorMedida = R.pintorPDF(medidor, {});
    contenedor.innerHTML = '';
    const dpr = Math.min(global.devicePixelRatio || 1, 2);
    const escala = (ancho / R.PAGE_W) * dpr;
    const p = R.pintorCanvas(() => {
      const cv = document.createElement('canvas');
      cv.className = 'hoja';
      contenedor.appendChild(cv);
      return cv;
    }, imgs, escala, pintorMedida.ancho);
    R.dibujar(din, p);
  }

  global.DinPDF = { generarPDF, vistaPrevia, nombreArchivo };
})(window);
