#!/usr/bin/env node
/**
 * El recorrido completo en un navegador de verdad.
 *
 * Lo que sólo se ve así: que el QR descargado DECODIFICA al valor esperado, que
 * cambiar el destino mueve el MISMO código impreso, que los estilos están
 * aplicados, y que la consola no escupe errores.
 *
 * Lo lanza `test-navegador.sh`, que levanta la aplicación, un proveedor que
 * completa el login y un proxy TLS —las cookies `Secure` no viajan por http, y
 * desactivarlas no probaría lo que se despliega—.
 */
import { chromium } from "@playwright/test";
import { createServer as createHttpServer, request as httpRequest } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import jsQR from "jsqr";
import { unzipSync } from "fflate";
import { PNG } from "pngjs";
import QRCode from "qrcode";

const BASE = process.env.BASE;
const PUERTO_APP = Number(process.env.PUERTO_APP);
const PUERTO_TLS = Number(process.env.PUERTO_TLS);
const PUERTO_IDP = Number(process.env.PUERTO_IDP);

let pasan = 0, fallan = 0;
const check = (nombre, real, esperado) => {
  const ok = JSON.stringify(real) === JSON.stringify(esperado);
  console.log(`  ${ok ? "✓" : "✗"} ${nombre}${ok ? "" : `  (esperaba ${JSON.stringify(esperado)}, dio ${JSON.stringify(real)})`}`);
  ok ? pasan++ : fallan++;
};

// ── El proveedor de mentira, que sí completa el inicio de sesión ─────
const codigos = new Map();
const idp = createHttpServer((req, res) => {
  const u = new URL(req.url, `http://127.0.0.1:${PUERTO_IDP}`);
  const json = (o) => res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(o));
  const emisor = `http://127.0.0.1:${PUERTO_IDP}/application/o/qr-forge`;
  if (u.pathname.endsWith("/.well-known/openid-configuration")) {
    return json({
      issuer: emisor,
      authorization_endpoint: `${emisor}/authorize`,
      token_endpoint: `${emisor}/token`,
      userinfo_endpoint: `${emisor}/userinfo`,
      end_session_endpoint: `${emisor}/logout`,
      jwks_uri: `${emisor}/jwks`,
    });
  }
  if (u.pathname.endsWith("/authorize")) {
    const codigo = randomUUID();
    codigos.set(codigo, true);
    const vuelta = new URL(u.searchParams.get("redirect_uri"));
    vuelta.searchParams.set("code", codigo);
    vuelta.searchParams.set("state", u.searchParams.get("state"));
    return res.writeHead(302, { Location: vuelta.toString() }).end();
  }
  if (u.pathname.endsWith("/token")) return json({ access_token: "de-pruebas", token_type: "Bearer" });
  if (u.pathname.endsWith("/userinfo")) {
    return json({ sub: "sub-navegador", email: "persona@example.invalid", name: "Persona" });
  }
  if (u.pathname.endsWith("/jwks")) return json({ keys: [] });
  // El cierre de sesión del proveedor: la aplicación manda aquí al salir, y sin
  // esto el recorrido acababa con un 404 en consola que no era del producto.
  if (u.pathname.endsWith("/logout")) {
    return res.writeHead(302, { Location: `https://127.0.0.1:${PUERTO_TLS}/` }).end();
  }
  res.writeHead(404).end();
});
await new Promise((listo) => idp.listen(PUERTO_IDP, "127.0.0.1", listo));

// ── El proxy TLS, para que las cookies Secure viajen ─────────────────
const proxy = createHttpsServer(
  { key: readFileSync(process.env.LLAVE), cert: readFileSync(process.env.CERT) },
  (req, res) => {
    // El destinatario de prueba también vive en este proxy. Chromium sigue
    // el 302 real hasta otro origen aunque el ensayo se ejecute sin Internet.
    if (req.headers.host === "example.com") {
      res.writeHead(200, { "Content-Type": "text/plain" }).end("Destino de prueba");
      return;
    }
    const salida = httpRequest(
      { host: "127.0.0.1", port: PUERTO_APP, path: req.url, method: req.method,
        headers: { ...req.headers, "x-forwarded-proto": "https" } },
      (respuesta) => {
        res.writeHead(respuesta.statusCode ?? 502, respuesta.headers);
        respuesta.pipe(res);
      }
    );
    salida.on("error", () => res.writeHead(502).end());
    req.pipe(salida);
  }
);
await new Promise((listo) => proxy.listen(PUERTO_TLS, "127.0.0.1", listo));

// ── Decodificar de verdad lo descargado ─────────────────────────────
// La zona blanca debe seguir presente al imprimir sobre un fondo de color.
// En la rejilla de píxeles el borde puede redondearse hacia abajo.
function margenImprimible(ruta, esperado) {
  const { data, width, height } = PNG.sync.read(readFileSync(ruta));
  if (width !== 1024 || height !== width) return false;
  const modulos = QRCode.create(esperado, { errorCorrectionLevel: "M" }).modules.size;
  const margen = Math.floor((width * 4) / (modulos + 8));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x >= margen && x < width - margen && y >= margen && y < height - margen) continue;
      const p = 4 * (y * width + x);
      if (data[p] !== 255 || data[p+1] !== 255 || data[p+2] !== 255 || data[p+3] !== 255) return false;
    }
  }
  return true;
}

function decodificarPng(ruta) {
  const png = PNG.sync.read(readFileSync(ruta));
  const leido = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
  return leido?.data ?? null;
}

// Una máscara alternativa conserva el texto y puede cambiar cada módulo.
// Comprobamos la matriz contra las máscaras válidas y además leemos el SVG
// rasterizado por el propio navegador.
async function svgDiceLoMismo(pagina, ruta, esperado) {
  const svg = readFileSync(ruta, "utf8");
  const matriz = QRCode.create(esperado, { errorCorrectionLevel: "M" });
  const lado = Number(svg.match(/viewBox="0 0 (\d+) \d+"/)?.[1]);
  const margin = (lado - matriz.modules.size) / 2;
  if (![4, 6].includes(margin)) return false;
  let igual = false;
  for (let maskPattern = 0; maskPattern < 8; maskPattern++) {
    const referencia = await QRCode.toString(esperado, { type: "svg", width: 1024, margin, maskPattern });
    if (svg === referencia) { igual = true; break; }
  }
  if (!igual) return false;
  const base64 = await pagina.evaluate(async (uri) => {
    const img = new Image();
    img.src = uri;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 824;
    canvas.getContext("2d").drawImage(img, 0, 0, 824, 824);
    return canvas.toDataURL().split(",")[1];
  }, "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64"));
  const png = PNG.sync.read(Buffer.from(base64, "base64"));
  return jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data === esperado;
}

const navegador = await chromium.launch({
  args: [`--host-resolver-rules=MAP example.com 127.0.0.1:${PUERTO_TLS}`],
});
const nuevoContexto = (extra = {}) => navegador.newContext({ ignoreHTTPSErrors: true, ...extra });

try {
  const contexto = await nuevoContexto();
  await contexto.grantPermissions(["clipboard-read", "clipboard-write"], { origin: BASE });
  const pagina = await contexto.newPage();
  const consola = [], fallidas = [];
  pagina.on("console", (m) => { if (m.type() === "error") consola.push(m.text().slice(0, 160)); });
  // Un 404 se ve en consola sin decir de qué: se anota la URL, que es lo que
  // permite arreglarlo en vez de mirar un mensaje genérico.
  pagina.on("response", (r) => {
    if (r.status() >= 400 && !r.url().includes("/r/")) consola.push(`${r.status()} ${new URL(r.url()).pathname}`);
  });
  pagina.on("pageerror", (e) => consola.push(String(e).slice(0, 160)));
  pagina.on("requestfailed", (r) => fallidas.push(`${r.url().slice(0, 80)} ${r.failure()?.errorText}`));

  console.log("Sin sesión");
  const portada = await pagina.goto(`${BASE}/`, { waitUntil: "networkidle" });
  check("la portada responde", portada.status(), 200);
  check("  con CSP y su nonce", /nonce-/.test(portada.headers()["content-security-policy"] ?? ""), true);
  check("  y ofrece entrar", await pagina.getByRole("link", { name: /sign in/i }).count() > 0, true);
  check("  el alta usa Account en el idioma actual", await pagina.locator(".access .link-quiet").getAttribute("href"),
    "https://account.kaicorplabs.com/registro?lang=en");
  // Los estilos, preguntándole al navegador qué aplicó: que el CSS responda 200
  // no distingue Tailwind procesado de su fuente sin generar.
  const borde = await pagina.locator("footer").evaluate((e) => getComputedStyle(e).borderTopWidth);
  check("  con los estilos aplicados", borde, "1px");
  check("  y el pie enlaza a los otros servicios",
    await pagina.locator('footer a[href="https://link.kaicorplabs.com"]').count() > 0, true);
  check("  TripPanel incluido, en el selector",
    await pagina.locator('#kc-app-switcher a[href="https://trippanel.kaicorplabs.com/?lang=en"]').count(), 1);
  check("  y en el pie",
    await pagina.locator('footer a[href="https://trippanel.kaicorplabs.com"]').count(), 1);
  const logo = await pagina.locator("footer img").first().evaluate((e) => e.naturalWidth);
  check("  y el logo carga", logo > 0, true);

  console.log("\nEntrar de verdad, pasando por el proveedor");
  await pagina.goto(`${BASE}/api/auth/login?next=%2F`, { waitUntil: "networkidle" });
  check("vuelve a la aplicación", pagina.url().startsWith(`${BASE}/`), true);
  const galletas = await contexto.cookies();
  const sesion = galletas.find((c) => c.name === "qrforge_session");
  check("la cookie de sesión existe", Boolean(sesion), true);
  check("  es Secure", sesion?.secure, true);
  check("  es HttpOnly", sesion?.httpOnly, true);
  check("  es SameSite=Lax", sesion?.sameSite, "Lax");

  console.log("\nCrear un QR dinámico");
  await pagina.goto(`${BASE}/new`, { waitUntil: "networkidle" });
  const destino = `https://example.com/uno-${randomUUID().slice(0, 8)}`;
  await pagina.getByLabel(/title/i).first().fill("Cartel de prueba");
  const campoUrl = pagina.locator('input[type="url"], input[name="destinationUrl"]').first();
  await campoUrl.fill(destino);
  // Se espera la RESPUESTA de la creación y después la navegación: encadenar
  // sólo la navegación deja la prueba a merced de cuándo llegue el 201.
  const [creado] = await Promise.all([
    pagina.waitForResponse((r) => r.url().endsWith("/api/qr") && r.request().method() === "POST",
      { timeout: 20_000 }),
    pagina.getByRole("button", { name: /create qr/i }).click(),
  ]);
  check("la API acepta la creación", creado.status(), 201);
  // Ojo con el patrón: `/new` también encaja en «un segmento de slug», así que
  // esperar sólo eso resolvía sin haber navegado y el resto de la prueba miraba
  // el formulario creyendo que era la ficha.
  try {
    await pagina.waitForURL((u) => /^\/[a-z0-9-]{1,40}$/.test(new URL(u).pathname) &&
      new URL(u).pathname !== "/new", { timeout: 15_000 });
  } catch (e) {
    console.log("   [diag] url:", pagina.url());
    console.log("   [diag] consola:", JSON.stringify([...new Set(consola)]).slice(0, 400));
    console.log("   [diag] main:", (await pagina.locator("main").innerText()).slice(0, 200).replace(/\n+/g, " | "));
    throw e;
  }
  const slug = new URL(pagina.url()).pathname.slice(1);
  check("el QR se crea y abre su ficha", /^[a-z0-9-]{1,40}$/.test(slug), true);

  console.log("\nEl QR descargado dice lo que debe");
  const corta = `${BASE}/r/${slug}`;
  // La ficha carga el diseño aparte. El evento load y las estadísticas
  // pueden adelantarse al dibujo. Antes de recargar, cambiar la revisión
  // o salir, esperamos al QR real y seguimos contando todos los fallos de red.
  const esperarClasico = () => pagina.locator(".preview-paper .paper svg").waitFor({ state: "visible", timeout: 15_000 });
  await esperarClasico();
  // La ficha pide sus datos a la API, así que hay que esperar a que termine de
  // pintarse: pulsar antes encuentra un «Loading…» y ningún botón.
  await pagina.getByRole("button", { name: /png/i }).first().waitFor({ timeout: 20_000 });
  for (const formato of ["png", "svg"]) {
    const descarga = await Promise.all([
      pagina.waitForEvent("download", { timeout: 20_000 }),
      pagina.getByRole("button", { name: new RegExp(formato, "i") }).first().click(),
    ]).then(([d]) => d);
    const ruta = await descarga.path();
    if (formato === "png") {
      check("el PNG decodifica a la URL corta", decodificarPng(ruta), corta);
      check("el PNG conserva cuatro módulos blancos a cada lado", margenImprimible(ruta, corta), true);
    } else {
      check("y el SVG codifica lo mismo", await svgDiceLoMismo(pagina, ruta, corta), true);
    }
  }

  console.log("\nEscanear sin sesión, y cambiar el destino");
  const anonimo = await nuevoContexto();
  const previas = [
    { method: "HEAD" },
    { headers: { "Sec-Purpose": "prefetch" } },
    { headers: { "User-Agent": "Slackbot-LinkExpanding 1.0" } },
  ];
  for (const options of previas) {
    const previa = await anonimo.request.fetch(corta, { ...options, maxRedirects: 0 });
    check("la comprobación automática conserva la redirección", [previa.status(), previa.headers().location], [302, destino]);
  }
  const visitante = await anonimo.newPage();
  const salto = await visitante.goto(corta, { waitUntil: "domcontentloaded" });
  check("el QR impreso lleva al destino", salto.url(), destino);
  check("  y no hizo falta sesión", (await anonimo.cookies()).length, 0);

  const nuevoDestino = `https://example.com/dos-${randomUUID().slice(0, 8)}`;
  await pagina.goto(`${BASE}/${slug}/edit`, { waitUntil: "networkidle" });
  const campoEdicion = pagina.locator('input[type="url"], input[name="destinationUrl"]').first();
  await campoEdicion.waitFor({ timeout: 20_000 });
  const antigua = await contexto.newPage();
  await antigua.goto(`${BASE}/${slug}/edit`);
  const borrador = antigua.locator("#title");
  await borrador.fill("Un borrador local");
  await campoEdicion.fill(nuevoDestino);
  const dialogo = pagina.getByRole("dialog");
  const revisar = pagina.getByRole("button", {name:"Review the change"});
  await revisar.click();
  check("confirmación y borrado tienen títulos accesibles distintos",
    await pagina.locator("dialog").evaluateAll((ds) => {
      const ids = ds.map((d) => d.getAttribute("aria-labelledby"));
      return ids.length === 2 && new Set(ids).size === 2 && ds.every((d, i) => d.contains(document.getElementById(ids[i])));
    }), true);
  check("compara los dos destinos",await dialogo.locator("code").allTextContents(),[destino,nuevoDestino]);
  await pagina.keyboard.press("Escape");
  check("cancelar mantiene el borrador",await campoEdicion.inputValue(),nuevoDestino);
  check("revisar no guarda", (await (await contexto.request.get(BASE+"/api/qr/"+slug)).json()).qr.destinationUrl, destino);
  await revisar.click();
  // Guardar vuelve a la ficha mediante navegación completa. La respuesta del
  // PATCH llega antes: hay que esperar también a que termine esa navegación
  // para no cancelarla al refrescar las estadísticas después.
  const [guardado] = await Promise.all([
    pagina.waitForResponse((r) => r.url().includes(`/api/qr/${slug}`) && r.request().method() === "PATCH",
      { timeout: 20_000 }),
    dialogo.getByRole("button",{name:"Confirm change"}).click(),
  ]);
  check("la edición se guarda", guardado.status(), 200);
  await pagina.waitForURL(`${BASE}/${slug}`, { waitUntil: "load", timeout: 20_000 });
  await esperarClasico();
  check("guardar vuelve a la ficha", new URL(pagina.url()).pathname, `/${slug}`);
  check("el editor envía la versión revisada", Boolean((await guardado.request().allHeaders())["if-match"]), true);
  const [conflicto] = await Promise.all([
    antigua.waitForResponse((r) => r.request().method() === "PATCH"),
    antigua.locator('.editor button[type="submit"]').click(),
  ]);
  check("se detecta la pestaña antigua", conflicto.status(), 412);
  await antigua.locator(".editor-actions [role=alert]").waitFor();
  check("el borrador sigue disponible", await borrador.inputValue(), "Un borrador local");
  check("la ficha vigente se abre aparte",
    await antigua.locator('.editor-actions a[target="_blank"]').getAttribute("href"), `/${slug}/edit`);
  await antigua.close();
  const otroSalto = await visitante.goto(corta, { waitUntil: "domcontentloaded" });
  // Esto es la promesa entera del producto: el papel no cambia, el destino sí.
  check("el MISMO código ya lleva al destino nuevo", otroSalto.url(), nuevoDestino);
  await anonimo.close();

  console.log("\nLas estadísticas cuentan lo que pasó");
  await pagina.reload({ waitUntil: "networkidle" });
  await pagina.waitForFunction(() => document.body.innerText.includes("Total scans"), null, { timeout: 15_000 });
  const total = await pagina.locator("text=Total scans").locator("xpath=..").innerText();
  check("los dos escaneos están contados", /\b2\b/.test(total), true);

  const serie = pagina.getByRole("slider", { name: /Scans by day/ });
  check("la serie contiene treinta fechas", await pagina.locator(".scan-col").count(), 30);
  await serie.press("Home");
  check("el teclado alcanza el primer día", await serie.inputValue(), "0");
  await serie.press("End");
  check("y el último", await serie.inputValue(), "29");
  check("el lector recibe el valor visible", (await serie.getAttribute("aria-valuetext")).includes(
    await pagina.locator(".scan-selected strong").textContent()), true);
  await pagina.locator(".scan-info summary").click();
  check("la ficha explica el límite de registro", (await pagina.locator(".scan-info").innerText()).includes("30 visits"), true);
  check("la URL impresa permanece tras editar", await pagina.locator(".copy-value").inputValue(), corta);

  console.log("\nDiseño visual de un código ya impreso");
  await esperarClasico();
  await pagina.locator(`a[href="/${slug}/design"]`).click();
  await pagina.locator(".ink input:not([type=color])").first().fill("#114433");
  async function guardarEstilo() {
    const [res] = await Promise.all([
      pagina.waitForResponse(r => r.request().method() === "PUT" && r.url().endsWith("/design")),
      pagina.locator(".save-style").click(),
    ]);
    check("se guarda el diseño", res.status(), 200);
    await pagina.locator(".save-style:disabled").waitFor();
    return res.json();
  }
  check("se aplica el color", (await guardarEstilo()).style.a, "#114433");
  await pagina.locator(".return a").click();
  await pagina.locator(".preview-paper img").waitFor();
  const [pngConEstilo] = await Promise.all([
    pagina.waitForEvent("download", { timeout: 20_000 }),
    pagina.getByRole("button", { name: /png/i }).first().click(),
  ]);
  check("el PNG personalizado conserva la URL", decodificarPng(await pngConEstilo.path()), corta);
  await pagina.locator(`a[href="/${slug}/design"]`).click();
  await pagina.locator(".extra button").last().click();
  check("el estilo clásico elimina la personalización", (await guardarEstilo()).style ?? null, null);
  await pagina.locator(".return a").click();
  await pagina.locator(".scan-selected strong").waitFor();
  await esperarClasico();
  const despues = await pagina.locator("text=Total scans").locator("xpath=..").innerText();
  check("diseñar, leer y descargar no añaden escaneos", /\b2\b/.test(despues), true);
  check("la URL se conserva al restablecer el diseño", await pagina.locator(".copy-value").inputValue(), corta);

  console.log("\nInforme y CSV de la cuenta con sesión HTTPS");
  await pagina.locator("a[data-report]").click();
  await pagina.locator("#report .specific").waitFor();
  check("la ficha enlaza al informe del mismo QR", new URLSearchParams(new URL(pagina.url()).hash.slice(1)).get("focus"), "q:" + slug);
  // La prueba también puede cruzar medianoche. Abarca ayer y hoy UTC.
  const hoy = Math.floor(Date.now() / 86400000);
  const dia = n => new Date(n * 86400000).toISOString().slice(0, 10);
  await pagina.locator(".date-toggle").click();
  await pagina.locator("[data-to]").fill(dia(hoy));
  await pagina.locator("[data-from]").fill(dia(hoy - 1));
  await pagina.locator("dialog [data-apply]").click();
  await pagina.locator('.graph[aria-valuemax="2"]').waitFor();
  check("la analítica incluye las dos visitas", await pagina.locator(".metric:first-child strong").textContent(), "2");
  check("una ventana parcial no indica una variación", await pagina.locator(".metric .delta").count(), 0);
  await pagina.locator(".export-btn").click();
  const [csv] = await Promise.all([
    pagina.waitForEvent("download"),
    pagina.locator("dialog [data-apply]").click(),
  ]);
  const informe = readFileSync(await csv.path(), "utf8");
  check("CSV UTF-8 con el QR y sin su destino", informe.startsWith("\ufeff") && informe.includes('"' + slug + '"') && !informe.includes("https://"), true);
  check("consultar y descargar no suma escaneos", (await (await contexto.request.get(BASE+"/api/qr/"+slug+"/stats")).json()).total, 2);
  await pagina.locator(".code-buttons a").click();
  await pagina.locator(".scan-selected strong").waitFor();
  await esperarClasico();

  console.log("\nReactivar un QR caducado");
  const vencer = await contexto.request.patch(`${BASE}/api/qr/${slug}`, {
    data: { expiresAt: "2000-01-01T00:00:00Z" }, headers: { Origin: BASE },
  });
  check("se prepara la caducidad", vencer.status(), 200);
  await pagina.reload({ waitUntil: "networkidle" });
  await pagina.getByRole("link", { name: "Change expiry" }).click();
  await pagina.waitForFunction(() => document.activeElement?.id === "expiresAt", null, { timeout: 5_000 });
  const fecha = pagina.locator("#expiresAt");
  check("la fecha recibe el foco con su etiqueta visible", await fecha.evaluate((input) => {
    const label = input.labels[0].getBoundingClientRect();
    return label.top >= 0 && input.getBoundingClientRect().bottom <= innerHeight;
  }), true);
  await fecha.fill("");
  await pagina.locator('.editor button[type="submit"]').click();
  await pagina.waitForURL(`${BASE}/${slug}`, { waitUntil: "load" });
  await esperarClasico();
  const renovado = await contexto.request.head(corta, { maxRedirects: 0 });
  check("el mismo papel vuelve a estar operativo", [renovado.status(), renovado.headers().location], [302, nuevoDestino]);

  console.log("\nDesactivar y salir");
  await pagina.getByRole("button", { name: /disable|desactivar/i }).first().click();
  await pagina.waitForTimeout(1500);
  const apagado = await nuevoContexto();
  const tras = await apagado.newPage().then((p) => p.goto(corta, { waitUntil: "domcontentloaded" }));
  check("un QR desactivado ya no redirige", tras.status(), 410);
  await apagado.close();

  await pagina.goto(`${BASE}/`, { waitUntil: "networkidle" });
  console.log("\nBiblioteca, duplicado y descarga en grupo");
  const original = pagina.locator(`[data-row="${slug}"]`);
  await pagina.locator('[data-status="paused"]').click();
  await original.locator(".star").click();
  await original.locator('.star[aria-pressed="true"]').waitFor();
  await pagina.locator('[data-scope="fav"]').click();
  await original.locator(".name").click();
  await pagina.locator(".detail [data-cmd=duplicate]").click();
  await pagina.locator("input[name=title]").fill("Second sign");
  await pagina.locator("[data-save]").click();
  await pagina.locator("dialog.detail").waitFor();
  const biblioteca = await (await contexto.request.get(BASE + "/api/library")).json();
  const fuente = biblioteca.qrs.find(q => q.id === slug);
  const copia = biblioteca.qrs.find(q => q.title === "Second sign");
  check("la organización conserva destino, estado y escaneos",
    [fuente.destinationUrl, fuente.isActive, fuente.library.favorite, fuente.scanCount],
    [nuevoDestino, false, true, 2]);
  check("la copia usa otra URL y empieza sin visitas",
    [copia.id !== slug, copia.destinationUrl, copia.library.favorite, copia.scanCount],
    [true, nuevoDestino, false, 0]);
  await pagina.keyboard.press("Escape");
  await pagina.locator("dialog").waitFor({ state: "hidden" });
  await pagina.locator('[data-scope="all"]').click();
  await pagina.locator('[data-status=""]').click();
  await pagina.locator(`[data-row="${copia.id}"]`).waitFor();
  await pagina.locator(".sel-info input").click();
  await pagina.locator("[data-batch=download]:visible").click();
  check("el resumen identifica los dos QR", await pagina.locator("[data-eligible]").innerText(), "2");
  const [archivo] = await Promise.all([
    pagina.waitForEvent("download", { timeout: 30_000 }),
    pagina.locator("[data-apply]").click(),
  ]);
  const svg = unzipSync(readFileSync(await archivo.path()));
  check("el ZIP incluye un SVG por identificador", Object.keys(svg).sort(),
    [`qr-${slug}.svg`, `qr-${copia.id}.svg`].sort());
  await pagina.locator("[data-done]").click();
  const trasZip = await (await contexto.request.get(BASE + "/api/library")).json();
  check("descargar conserva las visitas", trasZip.qrs.find(q => q.id === slug).scanCount, 2);

  await pagina.getByRole("button", { name: /account/i }).first().click();
  await pagina.getByRole("menuitem", { name: /sign out/i }).click();
  await pagina.waitForTimeout(1500);
  check("la sesión se retira",
    (await contexto.cookies()).some((c) => c.name === "qrforge_session" && c.value), false);

  console.log("\nLa intención de LinkUp, a través del login");
  const conIntencion = await nuevoContexto();
  const p2 = await conIntencion.newPage();
  const enlace = `${BASE}/new?url=${encodeURIComponent("https://link.example/abc")}&title=Desde+LinkUp&from=linkup`;
  await p2.goto(enlace, { waitUntil: "networkidle" });
  check("acaba en el formulario tras pasar por el proveedor", new URL(p2.url()).pathname, "/new");
  check("  con la URL puesta",
    await p2.locator('input[value="https://link.example/abc"]').count() > 0, true);
  check("  y el título", await p2.locator('input[value="Desde LinkUp"]').count() > 0, true);
  // El idioma y el selector no deben desmontar el editor ni perder la intención.
  await p2.locator("#title").fill("Cartel · QR");
  for (const [lang, titulo] of [["es", "Crear un código QR"], ["fr", "Créer un QR code"],
      ["de", "QR-Code erstellen"], ["en", "Create a QR code"]]) {
    await p2.locator(".kn-languages summary").click();
    await p2.locator(`.kn-languages a[lang="${lang}"]`).click();
    check(`  idioma ${lang}`, await p2.locator("html").getAttribute("lang"), lang);
    check("  se traduce la pantalla", await p2.locator("main h1").textContent(), titulo);
    check("  se conserva el título", await p2.locator("#title").inputValue(), "Cartel · QR");
  }
  await p2.locator(".kn-trigger").click();
  await p2.keyboard.press("Escape");
  check("el selector conserva el enlace", await p2.locator("#staticUrl").inputValue(), "https://link.example/abc");
  await p2.locator("form button[type=submit]").click();
  await p2.waitForURL(u => u.pathname !== "/new");
  const rutaEstatica = new URL(p2.url()).pathname;
  await p2.goto(BASE + rutaEstatica + "/edit");
  await p2.locator("#title").waitFor();
  check("un estático no permite redirección", await p2.locator("#destinationUrl").count(), 0);
  check("el contenido impreso queda bloqueado", await p2.locator("#staticUrl").count(), 0);
  await p2.locator("#title").fill("Cartel actualizado");
  await p2.getByRole("button", {name:"Save changes"}).click();
  await p2.waitForURL(BASE + rutaEstatica);
  const guardadoEstatico = await (await conIntencion.request.get(BASE + "/api/qr" + rutaEstatica)).json();
  check("editar el título conserva el QR estático", [guardadoEstatico.qr.title, guardadoEstatico.qr.staticPayload],
    ["Cartel actualizado", "https://link.example/abc"]);
  console.log("\nEstudio de QR y etiquetas");
  const leer = async () => (await (await conIntencion.request.get(BASE + "/api/library")).json()).qrs;
  const originales = await leer();
  await p2.goto(BASE + "/?lang=es");
  await p2.locator("[data-workshop]").click();
  await p2.locator("[data-studio=create]").click();
  await p2.locator('[name=privateTitle]').waitFor();
  check("el estudio abre sin guardar un ejemplo", await p2.locator('[data-action=save-qr]').isDisabled(), true);
  await p2.goto(BASE + "/studio/codes?lang=es&type=contact&example=sample");
  await p2.locator("[name=privateTitle]").fill("Contacto del estudio");
  await p2.locator("[data-action=save-qr]").click();
  await p2.locator(".saved-link").waitFor();
  const contacto = (await leer()).find(q => q.title === "Contacto del estudio");
  check("guarda una sola tarjeta de contacto", contacto?.staticPayload.startsWith("BEGIN:VCARD\r\n"), true);
  await p2.locator(".saved-link").click();
  await p2.locator("[data-cmd=labels]").click();
  await p2.locator(".paper [data-code]").first().waitFor();
  check("el detalle envía solo su QR", await p2.locator(".paper [data-code]").count(), 1);
  check("la URL omite el identificador del QR", p2.url().includes(contacto.id), false);
  await p2.goto(BASE + "/studio/codes?tab=import&example=batch&lang=de&kc_theme=dark");
  await p2.locator("[data-action=import]").waitFor();
  check("reconoce los tres problemas del ejemplo", await p2.locator(".review-row.problem").count(), 3);
  check("la revisión no crea registros", (await leer()).length, originales.length + 1);
  await p2.locator("[data-action=import]").click();
  await p2.locator("[data-action=print-batch]").click();
  await p2.locator(".paper [data-code]").first().waitFor();
  check("solo siete filas listas llegan a la hoja", await p2.locator(".paper [data-code]").count(), 7);
  for (const [accion, prefijo] of [["pdf", "%PDF"], ["zip", "PK"]]) {
    const [archivo] = await Promise.all([
      p2.waitForEvent("download"),
      p2.locator(`[data-action=${accion}]`).click(),
    ]);
    check(`descarga real de ${accion}`, readFileSync(await archivo.path()).subarray(0, prefijo.length).toString(), prefijo);
  }
  const finales = await leer();
  check("solo las filas confirmadas y el contacto", finales.length, originales.length + 8);
  check("no cambian los originales ni sus escaneos",
    originales.map(q => finales.find(item => item.id === q.id)), originales);
  await conIntencion.close();

  console.log("\nMóvil");
  const movil = await nuevoContexto({ viewport: { width: 390, height: 844 } });
  const p3 = await movil.newPage();
  await p3.goto(`${BASE}/`, { waitUntil: "networkidle" });
  const desborda = await p3.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  check("la portada no desborda a 390px", desborda, false);
  await movil.close();

  console.log("\nLo que la consola no dijo");
  check("sin errores de consola", [...new Set(consola)], []);
  check("sin peticiones fallidas", [...new Set(fallidas)], []);
} finally {
  await navegador.close();
  idp.close();
  proxy.close();
}

console.log(`\n${pasan} pasan, ${fallan} fallan`);
process.exit(fallan === 0 ? 0 : 1);
