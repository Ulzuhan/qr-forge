/**
 * Los códigos, y quién puede tocarlos.
 *
 * Un QR dinámico es un papel impreso que apunta a una URL que se puede cambiar
 * después. Eso es justo lo que lo hace útil y lo que lo hace delicado: quien
 * consiga editar el destino de un código ajeno redirige a donde quiera a todo el
 * que escanee un cartel que ya está pegado en la pared, y quien lo imprimió no
 * puede arreglarlo.
 *
 * Por eso el aislamiento entre cuentas es lo primero de esta suite.
 */
import { api, check, consulta, crear, resumen, sesion } from "./comun.mjs";

const a = sesion("usuario-a");
const b = sesion("usuario-b");

console.log("La puerta, por sus dos caras");
// Primero la que TIENE que abrirse: comprobar sólo los 401 no vale nada si la
// aplicación está devolviendo 401 a todo el mundo.
check("una sesión legítima lista", (await api("/api/qr", { cookie: a })).status, 200);
check("sin sesión, no", (await api("/api/qr")).status, 401);
check("ni se crea nada", (await crear(null)).status, 401);

console.log("\nUn código de A, visto desde B");
const creado = await crear(a, { title: "de A", destinationUrl: "https://ejemplo.example/de-a" });
check("A lo crea", creado.status, 201);
const id = creado.body.id;
check("y sale un identificador corto", typeof id === "string" && id.length > 0, true);

// 404 y no 403: ante quien va probando, no hay por qué confirmar que el código
// existe. Es la misma decisión que en los otros servicios de la casa.
check("B no lo lee", (await api(`/api/qr/${id}`, { cookie: b })).status, 404);
check("B no lo edita", (await api(`/api/qr/${id}`, { cookie: b, metodo: "PATCH", cuerpo: { destinationUrl: "https://malo.example" } })).status, 404);
check("B no ve sus estadísticas", (await api(`/api/qr/${id}/stats`, { cookie: b })).status, 404);
check("B no lo borra", (await api(`/api/qr/${id}`, { cookie: b, metodo: "DELETE" })).status, 404);
check("y sin sesión tampoco", (await api(`/api/qr/${id}`)).status, 401);

// Lo que importa de verdad: que después de todo eso siga apuntando a donde A dijo.
const despues = await api(`/api/qr/${id}`, { cookie: a });
check("el destino sigue siendo el de A", despues.body.qr.destinationUrl, "https://ejemplo.example/de-a");
check("y A sí puede cambiarlo", (await api(`/api/qr/${id}`, { cookie: a, metodo: "PATCH", cuerpo: { destinationUrl: "https://ejemplo.example/nuevo" } })).status, 200);
check("y el cambio se guarda", (await api(`/api/qr/${id}`, { cookie: a })).body.qr.destinationUrl, "https://ejemplo.example/nuevo");

console.log("\nLa redirección, que es pública");
for (const [tipo, opciones] of [
  ["HEAD", { metodo: "HEAD" }],
  ["precarga", { cabeceras: { "sec-purpose": "prefetch;anonymous-client-ip" } }],
  ["vista previa", { cabeceras: { "user-agent": "Slackbot-LinkExpanding 1.0" } }],
]) {
  const previa = await api(`/r/${id}`, opciones);
  check(`${tipo} sigue redirigiendo`, [previa.status, previa.location], [302, "https://ejemplo.example/nuevo"]);
}
const salto = await api(`/r/${id}`, {
  cabeceras: {
    "user-agent": "Mozilla/5.0 (iPhone; ejemplo-privado) Version/18.0 Safari/604.1",
    "cf-ipcountry": "ES", "cf-connecting-ip": "192.0.2.4", referer: "https://ejemplo.invalid/privado",
  },
});
check("redirige", salto.status, 302);
check("a donde toca", salto.location, "https://ejemplo.example/nuevo");
check("un slug inventado da 404", (await api("/r/noexiste")).status, 404);
// La cola es asíncrona. Esperar la visita conocida permite verificar también
// las solicitudes anteriores sin depender de una espera fija.
for (let i = 0; i < 80 && !Number(consulta("select count(*) from qr_scans where country='ES';")); i++) {
  await new Promise((ok) => setTimeout(ok, 25));
}
check("solo se registra la visita ordinaria", Number(consulta("select count(*) from qr_scans;")), 1);
check("solo persiste la familia del dispositivo y el navegador", consulta("select user_agent from qr_scans;"), "iPhone · Safari");
check("y no persiste la IP", consulta("select coalesce(ip, 'NULL') from qr_scans order by id desc limit 1;"), "NULL");
check("ni el referer", consulta("select coalesce(referer, 'NULL') from qr_scans order by id desc limit 1;"), "NULL");

// Una fila histórica conserva el texto que tenía en disco, sin enviarlo a la interfaz.
consulta("INSERT INTO qr_scans(qr_id, user_agent, country, scanned_at) SELECT id, 'Mozilla/5.0 (Android; ejemplo-privado) Chrome/121.7', 'XX', unixepoch()-20 FROM qr_codes;");
const datos = await api(`/api/qr/${id}/stats`, { cookie: a });
check("las visitas conservadas siguen sumando", datos.body.total, 2);
check("el país desconocido no suma países", [datos.body.countryCount, datos.body.countries.length], [1, 1]);
check("la API resume también el histórico", datos.body.recent.map((r) => [r.userAgent, r.country]), [["iPhone · Safari", "ES"], ["Android · Chrome", null]]);
check("ninguna cadena del navegador sale en la respuesta", JSON.stringify(datos.body).includes("ejemplo-privado"), false);
check("los registros históricos permanecen intactos", consulta("select count(*) from qr_scans where user_agent like '%ejemplo-privado%';"), "1");
check("B sigue sin ver el historial", (await api(`/api/qr/${id}/stats`, { cookie: b })).status, 404);

// Desactivar un código tiene que cortar la redirección de verdad: es el botón de
// emergencia de quien ya ha repartido el cartel.
await api(`/api/qr/${id}`, { cookie: a, metodo: "PATCH", cuerpo: { isActive: false } });
check("desactivado deja de redirigir", (await api(`/r/${id}`)).status, 410);
await api(`/api/qr/${id}`, { cookie: a, metodo: "PATCH", cuerpo: { isActive: true } });
check("y se puede volver a activar", (await api(`/r/${id}`)).status, 302);

console.log("\nDos pestañas que cambian el mismo cartel");
const ficha = `/api/qr/${id}`;
const original = await api(ficha, { cookie: a });
check("la versión de la ficha coincide con su ETag", original.etag, `"${original.body.qr.revision}"`);
await api(`/r/${id}`);
check("un escaneo conserva la versión", (await api(ficha, { cookie: a })).etag, original.etag);
const condicion = { "If-Match": original.etag };
const destinos = Array.from({ length: 8 }, (_, i) => `https://ejemplo.example/menu-${i}`);
const intentos = await Promise.all(destinos.map((destinationUrl) =>
  api(ficha, { cookie: a, metodo: "PATCH", cuerpo: { destinationUrl }, cabeceras: condicion }),
));
check("solo una edición se confirma", intentos.filter((r) => r.status === 200).length, 1);
check("las demás reciben un conflicto", intentos.filter((r) => r.status === 412).length, destinos.length - 1);
const aceptada = intentos.findIndex((r) => r.status === 200);
check("el QR impreso lleva al destino aceptado", (await api(`/r/${id}`)).location, destinos[aceptada]);
const actual = await api(ficha, { cookie: a });
check("la edición devuelve la nueva versión", intentos[aceptada]?.etag, actual.etag);
check("y la nueva versión cambia", actual.etag !== original.etag, true);
check("una ficha antigua no borra el cambio", (await api(ficha, { cookie: a, metodo: "DELETE", cabeceras: condicion })).status, 412);
check("una versión ajena sigue siendo privada", (await api(ficha, { cookie: b, metodo: "DELETE", cabeceras: condicion })).status, 404);
check("se puede editar otra vez con la versión actual", (await api(ficha, {
  cookie: a, metodo: "PATCH", cuerpo: { title: "Cartel actualizado" }, cabeceras: { "If-Match": actual.etag },
})).status, 200);

console.log("\nDestinos que no valen");
// El destino acaba en una cabecera `Location` que sigue el navegador de quien
// escanea. `javascript:` y `data:` ahí son otra cosa distinta a una dirección web.
for (const url of [
  "javascript:alert(1)",
  "data:text/html,<script>alert(1)</script>",
  "file:///etc/passwd",
  "ftp://x.example",
  "//malo.example",
  "",
  "no-es-una-url",
]) {
  check(`no acepta ${JSON.stringify(url.slice(0, 30))}`, (await crear(a, { destinationUrl: url })).status, 400);
}
check("pero una dirección normal sí", (await crear(a, { destinationUrl: "https://ejemplo.example/vale" })).status, 201);
// Una dirección de red local se acepta a propósito: la redirección la resuelve el
// navegador de quien escanea, no el servidor, así que no alcanza nada de aquí — y
// un QR para el NAS de casa es un uso legítimo de esta herramienta.
check("y una de la red local también", (await crear(a, { destinationUrl: "http://192.168.1.50" })).status, 201);

console.log("\nCuerpos que no se entienden");
// Cuatro de cinco daban 500. Y exigir `application/json` es lo que corta el CSRF
// entre los servicios de este dominio: son el mismo sitio para el navegador, así
// que la cookie viaja, y sólo `text/plain`, `multipart` y los formularios salen
// sin que el navegador pregunte antes.
for (const [ruta, metodo] of [["/api/qr", "POST"], [`/api/qr/${id}`, "PATCH"]]) {
  for (const [que, cuerpo, tipo] of [
    ["a medias", "{no-es-json", "application/json"],
    ["vacío", "", "application/json"],
    ["el texto null", "null", "application/json"],
    ["una lista", "[1,2]", "application/json"],
    ["texto suelto", "hola", "text/plain"],
    ["un formulario", "title=x", "application/x-www-form-urlencoded"],
  ]) {
    check(`${metodo} con un cuerpo ${que} da 400, no 500`, (await api(ruta, { cookie: a, metodo, cuerpo, tipo })).status, 400);
  }
}
check(
  "y con el juego de caracteres detrás sigue valiendo",
  (await api("/api/qr", {
    cookie: a,
    metodo: "POST",
    tipo: "application/json; charset=utf-8",
    cuerpo: { title: "con charset", type: "dynamic", destinationUrl: "https://ejemplo.example/c" },
  })).status,
  201
);

console.log("\nMutaciones hostiles y carreras");
for (const [campo, valor] of [["isActive", "false"], ["expiresAt", "no-fecha"], ["description", { objeto: true }], ["campaign", "x".repeat(201)], ["destinationUrl", 123]]) {
  check(`PATCH rechaza ${campo} mal tipado`, (await api(`/api/qr/${id}`, { cookie: a, metodo: "PATCH", cuerpo: { [campo]: valor } })).status, 400);
}
for (const [ruta, metodo, cuerpo] of [["/api/qr", "POST", { title: "csrf", type: "dynamic", destinationUrl: "https://example.test" }], [`/api/qr/${id}`, "PATCH", { title: "csrf" }], [`/api/qr/${id}`, "DELETE", undefined], ["/api/auth/logout", "POST", undefined]]) {
  check(`${metodo} ${ruta} rechaza un origen hermano`, (await api(ruta, { cookie: a, metodo, cuerpo, cabeceras: { origin: "https://hermano.example", "sec-fetch-site": "same-site" } })).status, 403);
}
check("un JSON mayor de 64 KiB se corta", (await crear(a, { description: "x".repeat(70 * 1024) })).status, 413);
const carreraSlug = await Promise.all([crear(a, { customSlug: "colision" }), crear(a, { customSlug: "colision" })]);
check("una colisión concurrente es 201/409", carreraSlug.map((r) => r.status).sort((x, y) => x - y), [201, 409]);

console.log("\nLos topes");
check("sin título no hay código", (await crear(a, { title: "" })).status, 400);
check("un título kilométrico se rechaza", (await crear(a, { title: "x".repeat(200) })).status, 400);
check("y un tipo inventado también", (await crear(a, { type: "loquesea" })).status, 400);
let cuota = null;
for (let i = 0; i < 25; i++) {
  cuota = await crear(a, { title: `cuota-${i}` });
  if (cuota.status === 507) break;
}
check("la cuota por cuenta corta el crecimiento", cuota?.status, 507);

console.log("\nLo que lee un rastreador");
// Cuerpo exacto y no «contiene»: lo lee alguien de fuera, y el día del cambio
// de implementación no puede variar lo que ve. `/r/` es la exclusión que más
// importa: son las redirecciones impresas, y cada una indexada es un escaneo
// atribuido a un rastreador en vez de a una persona. El port llegó a perderla
// junto con `/new`.
const robots = await fetch(`${process.env.BASE}/robots.txt`);
check("robots.txt responde", robots.status, 200);
const cuerpoRobots = await robots.text();
check("  con las tres exclusiones y en el mismo orden",
  cuerpoRobots.startsWith("User-Agent: *\nAllow: /\nDisallow: /r/\nDisallow: /api/\nDisallow: /new\n\n"), true);
check("  y anuncia el sitemap", /\nSitemap: \S+\/sitemap\.xml\n$/.test(cuerpoRobots), true);

resumen();
