# Documentos-DIN

PWA para rellenar y generar el **DIN** (*INFORME DE VERTICALES*) de DIGI FTTH, tanto el de **celador** como el de **fusionador**. Funciona en el móvil (en obra, también sin cobertura) y en el ordenador de la oficina.

## Qué hace

- Genera un PDF A4 con el mismo diseño que la plantilla de DIGI (logo, cabecera, cajas de portal, riser con sus plantas, CTO´s y pie).
- El documento se adapta a los datos reales: cualquier número de portales/verticales (4 por hoja, como la plantilla) y de plantas. Si no caben, sigue en otra hoja.
- Cada CTO y cada CD (CDP en planta) tiene un color. Las puertas de cada planta se asignan a su caja y salen marcadas con ese color.
- En la planta donde se instala una CD o una CTO, el cuadro del riser lleva un check. En las CD se indica también el nº de fusiones.
- El nombre de cada planta se colorea con el color de su caja.
- Cada CTO tiene su ubicación (RITI, RITU, cuarto de contadores, registro…). El generador de plantas añade plantas bajo rasante (-1, -2…) para garaje o sótano.
- Un portal puede tener varias verticales: cada una es una columna con su nº de riser (R1, R2…) y sus CD. Cada CD indica a qué CTO va, y esa CTO aparece en CTO´s de su vertical aunque esté en otra.
- Campos propios de contactos (presidente, portero, administrador…) y notas.
- Catálogos: cajas CDP4, CDP8, HTTB001, HTTB002, MOD32, MOD48, RACKFTTH; riser 16/24/32/48 FO, RACKFTTH, A DEMANDA. Las CD se numeran CD1…CDX.
- DIN de celador: metros de riser por portal y módulo cliente del que depende.
- Vista previa en pantalla, descarga del PDF y "Compartir" (en móvil, para enviarlo por WhatsApp, correo, Drive…).

## Cómo se guardan los datos

No hay servidor: los DIN se guardan en el navegador de cada dispositivo. Para pasar un DIN del móvil a la oficina (o al revés) se usa **Exportar .json** y luego **Importar** en el otro equipo.

## Tecnología

- HTML, CSS y JavaScript sin dependencias de compilación.
- [jsPDF](https://github.com/parallax/jsPDF) (MIT) en `vendor/` para el PDF.
- Fuente Carlito (SIL OFL, métricamente igual a Calibri) en `fonts/` para las etiquetas de la plantilla.
- `js/din-render.js` dibuja el documento. El mismo código pinta el PDF y la vista previa en canvas.
- Service worker (`sw.js`) para uso sin conexión e instalación como app.

## Publicar en GitHub Pages

En el repositorio: **Settings → Pages → Build and deployment → Source: Deploy from a branch → `main` / `(root)`**. La app quedará en `https://idel-claud.github.io/Documentos-DIN/`.

## Probar en local

```sh
python3 -m http.server 8000
# y abrir http://localhost:8000
```

En la lista de DIN, "Cargar ejemplos" trae los dos DIN de ejemplo (CTO 222757-222758-222759 y CTO 274947).
