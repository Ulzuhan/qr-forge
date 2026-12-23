# Contratos de QR-Forge

La implementación activa es React + Go. Estos contratos protegen las URL
impresas, la autorización y los datos persistentes; cualquier cambio observable
requiere documentación y una regresión.

## Ejecutar las suites

```bash
npm run build
npm run test:http
npm run test:backchannel
npm run test:navegador
npm run test:compatibilidad
```

Go es el destino por omisión. Los overrides `QRFORGE_TEST_LAUNCH` y
`QRFORGE_TEST_BUILD_STAMP` permiten probar un artefacto concreto, manteniendo
la comprobación de antigüedad. La compatibilidad usa la imagen histórica 0.5.0
por digest, no una segunda implementación en el código fuente.

## Lo que está congelado

**La URL impresa.** `QRFORGE_PUBLIC_URL` es el origen que va dentro del código,
y tiene que ser explícito: no se deriva de `Host`, de Docker ni de una VPN.
Un QR con una dirección que sólo funciona desde dentro no se puede corregir
después, porque está en papel. Sin la variable, el binario **no arranca**.

**El identificador es el slug.** `qr_codes.id` es a la vez la clave primaria y
lo que aparece en `/r/<slug>`. No se regenera al editar ni al migrar. Los
personalizados se normalizan como hoy (`[a-z0-9-]{1,40}`, minúsculas,
separadores colapsados, recorte a 40) y una colisión da **409**. Los aleatorios
son de 7 caracteres del alfabeto sin ambigüedades, con aleatoriedad
criptográfica: con un generador predecible, quien cree unos cuantos códigos
propios puede adivinar los que generen otros y contaminarles las analíticas.

**Lo que lee un rastreador.** `robots.txt` excluye `/r/`, `/api/` y `/new`, en
ese orden y byte a byte igual que 0.5.0. `/r/` es la que más importa: son las
redirecciones impresas, y cada una indexada es un escaneo atribuido a un
rastreador en vez de a una persona.

**El redirect es lo primero.** `/r/<slug>` responde 302 con `no-store`;
desconocido 404, estático 400, desactivado o caducado 410. El límite de 30
escaneos por minuto y slug+IP **limita el REGISTRO, nunca la redirección**: un
cartel en un evento, una oficina entera tras el mismo NAT, y el código «no va» —
y quien lo imprimió no puede arreglarlo. Y sin `no-store`, un 302 cacheado deja
el código clavado en el destino viejo, que es justo lo que un QR dinámico existe
para evitar, y encima deja de contar.

**Qué cuenta como escaneo.** Cada GET ordinario al enlace activo puede sumar
una visita. HEAD, precargas, vistas previas y rastreadores identificados reciben
el mismo 302 sin ocupar cuota ni entrar en la cola. Una petición automática sin
señales reconocibles puede contar. Las visitas repetidas también. El limitador de
escaneos usa una clave efímera calculada para cada combinación de slug e IP.

**Qué se conserva.** La cola acotada da prioridad al salto incluso al llenarse.
Al saturarse se registra únicamente el número de descartes desde el informe
anterior, una vez por minuto y al detener el servicio. Se omiten los informes vacíos.
Cada visita lleva la hora de entrada, el país conocido (dos letras mayúsculas,
excepto `XX`), y, cuando procede, la familia de dispositivo y navegador. Se
omiten IP, Referer y User-Agent completo. La escritura comprueba el identificador,
el propietario, la fecha de creación y el tipo dinámico en la misma sentencia.
Así, al reutilizar un slug en otra cuenta, una visita pendiente no pasa a ella.

La API aplica el mismo resumen a los agentes históricos sin reescribir las
filas ni recalcular el total. La retención sigue aplicándose a estos datos.
Los registros del proxy y las copias se administran aparte.

**Diseños.** Tras validar el esquema, el arranque crea `qr_designs` si falta.
Cada QR puede tener un diseño. La clave foránea a `qr_codes.id` usa borrado
en cascada. Guardar o restablecer solo escribe en `qr_designs`. La redirección
y el registro de visitas siguen siendo independientes del estilo.

La pantalla `/{id}/design` usa `GET /api/qr/{id}/design` con sesión del titular.
Devuelve `qr`, `style` (puede ser nulo) y `revision`. El `ETag` incluye la
revisión del contenido y el estilo actual. En la misma ruta, `PUT` requiere
origen válido e `If-Match` (428 si falta, 412 si hay cambios). La comprobación
de titular y revisión ocurre en la transacción de escritura. Se acepta
`{"style": …}` o `{"reset": true}` hasta 192 KiB. El servidor valida colores,
formas, texto y ancho del logo y vuelve a codificar el PNG de hasta 160 × 160.
El listado solo indica si hay diseño mediante `hasDesign`.

**Los datos.** `/data/qrforge.db` conserva las cuatro tablas originales con sus
columnas e índices. Las fechas se guardan en **segundos Unix** en disco —lo que dejó escrito Drizzle y lo que da
por hecho `strftime(…, 'unixepoch')`—, ISO en JSON y milisegundos en la entrada.
Una base que ya existe **no se reinicializa jamás**: se valida y, si le falta algo
que se usa, se rechaza nombrando la tabla y la columna y nada de su contenido.
WAL, `foreign_keys=ON`, `busy_timeout=5000` y `synchronous=NORMAL` van en el DSN
para valer en cada conexión, y se comprueban después: `foreign_keys` apagado no
falla, simplemente deja de borrar en cascada.

**La identidad, que NO es la de SecretDrop.** La cookie `qrforge_session` lleva
un token aleatorio de 32 bytes en hex y la base guarda su **SHA-256**, nunca el
token. `users.id` es la identidad interna y `users.oidc_sub` la relación estable
con el proveedor: cambiar de correo no convierte a alguien en otra persona.
Revocar es **borrar filas**, no anotar una marca en un fichero. TTL de 12 h,
configurable entre 1 y 24. Cookies `Secure` por defecto y apagables a mano con
`QRFORGE_INSECURE_COOKIES=1`, **nunca condicionadas a que exista `NODE_ENV`**.
La cookie de estado OIDC va URL-encoded: su valor es JSON y `{`, `"` y `,` no son
bytes válidos de cookie.

**El aislamiento.** Un QR ajeno responde igual que uno inexistente —404, o la
pantalla de no encontrado— en ver, editar, borrar y estadísticas.

**El apagado es ordenado y cabe en el plazo del contenedor.** Al recibir la
señal: se cierra el HTTP y se **espera** a que termine —y si el plazo se agota
con conexiones abiertas, se cierran a la fuerza antes de seguir, porque una
respuesta truncada es mala y una consulta contra una base cerrada es peor—, se
paran los trabajos de fondo, se drena la cola de escaneos y sólo entonces se
cierra SQLite.

El presupuesto se reparte en cuatro y **todo lleva plazo**: 5 s de cierre HTTP,
1 s de espera a los manejadores si hubo que forzar, 1 s de espera a los trabajos
de fondo y 1 s de drenaje — ocho en el peor caso, dentro de los 10 s de
`stop_grace_period` que declara el compose. Con los 15 + 5 anteriores el
contenedor mataba el proceso a mitad del drenaje, que es justo lo que el drenaje
evita.

Tres detalles que no son de estilo:

- **`Close` no espera a los manejadores.** Cierra las conexiones y vuelve con el
  manejador todavía dentro, todavía consultando SQLite. Después de forzar se
  cuenta y se espera a los que quedan.
- **La escritura de analítica cuelga del contexto del consumidor**, no de
  `Background`. Con uno desligado, una escritura arrancada justo antes de la
  parada seguía cinco segundos por su cuenta, fuera del presupuesto.
- **La espera de los trabajos de fondo tiene plazo.** Sin él, uno que ignore la
  cancelación deja el apagado esperando hasta el SIGKILL del contenedor.

El plazo del drenaje es **global**, no por escaneo: con uno por escritura, una
cola de doscientos tardaría doscientas veces más que el presupuesto.

Y el resultado se cuenta de verdad: escritos, fallidos y pendientes son tres
números distintos. Un error de escritura descartado con `_ =` hacía que el
registro dijera «3 escaneos escritos» con cero filas en la base.

**Lecturas y salud.** El panel y las escrituras comparten una conexión.
`/r/` consulta el estado confirmado en otra conexión al mismo WAL, abierta
con `mode=ro` y `query_only=1`. `/api/health` consulta ambas con un plazo
conjunto de dos segundos. Los informes usan una tercera conexión de solo
lectura, con el mismo WAL y un máximo de una consulta simultánea. La ruta
de salud queda independiente de la cola de informes. `qrforge verificar`
ejecuta las comprobaciones completas de integridad y claves externas
durante el mantenimiento.

**Una base ajena no se adopta.** El arranque distingue tres casos: vacía de
verdad —se crea el esquema—, con las tablas de QR-Forge —se valida—, y con
tablas de otra cosa —se rechaza sin tocarla—.

## Informes privados de escaneos

- La vista `/reports/scans` requiere sesión y lleva `noindex` y `no-store`.
  `GET /api/analytics` limita las dos ventanas a la cuenta autenticada.
  El navegador envía `X-QR-Owner` con la cuenta esperada en la consulta y
  en la comprobación `HEAD` previa a cada descarga. Un cambio de cuenta
  invalida el informe. El servidor resuelve siempre el titular por sesión.
- `days=7|30|90` selecciona días UTC completos hasta ayer. Por defecto
  son 30 días. `days=1` selecciona el día en curso. `from` y `to` admiten
  fechas ISO inclusivas sin combinar con `days`, hasta 365 días. El límite
  inferior de selección es un año antes del primer día de retención.
  El periodo anterior termina la víspera y tiene la misma duración.
- Una transacción de lectura toma los códigos y las visitas de ambas
  ventanas, respetando el corte de conservación configurado y el instante
  de consulta. SQLite usa segundos Unix. El JSON usa índices de día UTC
  desde 1970, título, ID, tipo, campaña actual, recuentos por día y
  distribuciones agregadas por periodo. No incluye destinos, payloads,
  descripciones ni visitas individuales. Las categorías de clientes
  antiguos se calculan al leerlos. Los países se validan antes de agregarlos.
- La campaña vigente determina a qué grupo se atribuye el histórico
  de un código en ambas ventanas. Se conservan los datos originales.
  Un día sin registros en toda la cuenta se muestra como desconocido.
  Para un QR ya creado se admite cero cuando hay actividad en otro QR
  de la cuenta. Los estáticos quedan sin seguimiento. Los días fuera de
  conservación y anteriores a la creación tienen estados propios.
  El primer día retenido si está cortado, y hoy, son parciales. Solo se
  comparan periodos completos. El divisor de la media son los días con datos.
- El CSV incluye todas las páginas del filtro. Conserva las fechas UTC,
  nombres localizados, totales, cobertura, intervalos y días de retención.
  Distingue el cero numérico de la celda vacía para cifras desconocidas.
  Los campos de texto se entrecomillan y se neutralizan los prefijos
  de fórmula. La descarga local se cancela si no se confirma la sesión.
- Los cambios internos de selección, campaña, búsqueda y página usan el
  fragmento de URL. La lectura de informes deja intacto el contrato de
  estadísticas individuales, las redirecciones impresas y la escritura
  de visitas. No añade tablas, índices ni migraciones.

## Lo que cambia a propósito, y por qué

Tres correcciones. Ninguna es un cambio de forma: las tres son casos en los que
0.5.0 decía una cosa y hacía otra.

**1. Las estadísticas tenían dos verdades.** La API filtraba los últimos 30 días
y la página consultaba el histórico entero; después el gráfico hacía
`slice(-30)`, que son los últimos 30 días **con actividad**, no los últimos 30
días, y los rótulos de los extremos mostraban un rango distinto del dibujado.
El promedio dividía el total histórico entre los días con actividad, que no es
el promedio de nada.

Las estadísticas se leen en una única transacción. `total` es el histórico
retenido. La serie abarca desde el inicio de hace 29 días hasta el final de hoy
en UTC. `dailySince` y `dailyDays` determinan las fechas, los días sin visitas
y el divisor del promedio. `countryCount` indica el número de países conocidos
en todo el histórico y `countries` muestra hasta diez, ordenados por recuento
y código. `recent` mantiene las veinte visitas más recientes.

**2. El aviso de cierre de sesión.** `exp` sólo se validaba si venía y era
numérico, así que un token **sin** `exp` pasaba; un aviso con `sid` y sin `sub`
respondía 200 sin hacer nada; y el JTI se marcaba **antes** de borrar las
sesiones. Ahora `exp` es obligatorio y finito, un aviso sólo con `sid` se
**rechaza** —estas sesiones no guardan el `sid` del proveedor, y decirle que sí
es peor que decirle que no, porque deja de reintentar— y el JTI se marca sólo
**después** de que la revocación haya salido bien.

Lo que NO se promete: los JTI viven en memoria, y un reinicio los olvida. Con
las sesiones ya borradas, repetir un aviso no reabre nada; lo que se pierde es
la detección del repetido, no la revocación.

**3. Errores de interfaz.** Copiar al portapapeles se deniega en más sitios de
los que parece, y la miniatura no manejaba el rechazo. Los estados de error se
ven, y hay una alternativa para coger el enlace a mano.

Y una diferencia menor, del port: un cuerpo JSON **válido pero que no es un
objeto** —`null`, `[]`, `"texto"`— se rechaza con 400. La primera versión en Go
lo dejaba pasar y un PATCH respondía 200 sin cambiar nada; Node ya daba 400.

## Interfaz y enlaces impresos

La portada, el panel, las fichas y el editor comparten el idioma de la
cabecera (en, es, fr y de). Cambiarlo conserva el formulario. La comparación
de destinos del editor no envía un PATCH hasta la confirmación. Editar solo
los metadatos omite el destino o el contenido estático en el PATCH. Sustituir la
imagen estática requiere una acción explícita y genera otra impresión.

**Edición simultánea.** La API privada añade `revision` a la ficha, el listado y el
QR incluido en las estadísticas. `GET /api/qr/{id}` incluye esa revisión entre
comillas en `ETag`. El panel envía `If-Match` al modificar o borrar el código. La
comprobación de propietario y versión se hace en la misma transacción que la
escritura. Si el código ha cambiado se devuelve `412`. Una cuenta ajena recibe
`404`. Un PATCH condicional correcto devuelve la revisión nueva en el cuerpo y en
`ETag` para poder volver a editar. Las visitas no cambian la revisión. El cálculo
incluye los valores editables para distinguir cambios dentro del mismo segundo.
Los clientes anteriores pueden seguir escribiendo sin la cabecera y en ese caso
prevalece la última escritura.

Los errores HTML de `/r/` se sirven sin JavaScript. Admiten `lang` explícito y,
en su ausencia, usan `Accept-Language` con inglés como alternativa. Las respuestas
de éxito mantienen el destino, el estado 302 y `Cache-Control: no-store`.
Se comprueba en `mensajes_test.go` y en el recorrido de navegador que decodifica
la descarga, cancela y confirma el cambio y vuelve a probar el enlace impreso.

## Biblioteca y campañas (11.3)

Todas las rutas exigen sesión, limitan los datos al propietario y devuelven
`Cache-Control: no-store`. Para escribir se verifica el origen. El cliente envía
`X-QR-Owner` con el identificador leído en la biblioteca. Si la sesión cambió
de cuenta se devuelve `403`. La autorización siempre se obtiene de la sesión.

- `GET /api/library` devuelve `{owner,folders,qrs}` en una única lectura
  coherente. Cada QR añade `library:{folderId,favorite,tags,revision}` al
  formato existente con `scanCount` y `hasDesign`. Se conserva `GET /api/qr`.
  La revisión de biblioteca es independiente de la del QR. Cambia al editar
  contenido, diseño u organización. Recibir escaneos no invalida la selección.
- `GET /api/library/folders` entrega `{owner,folders,library}`. El parámetro
  opcional `qr` solicita la organización del código propio que se está editando.
  `POST /api/library/folders` crea con `{label,color}`. Máximo de 250 carpetas,
  nombres únicos por cuenta de hasta 40 caracteres y color `#RRGGBB`.
  `PUT` con esos mismos campos y `DELETE` en `/api/library/folders/{id}`
  requieren `If-Match` con la revisión de la carpeta entre comillas. Se
  devuelve `428` si falta y `412` si cambió. Borrar la carpeta deja sus QR sin
  carpeta y conserva etiquetas, favoritos, diseños y escaneos.
- `POST /api/qr` admite `library:{folderId,tags}` y opcionalmente
  `copyDesign:{id,revision}`. La revisión es la de la biblioteca del origen.
  Duplicar valida propietario, revisión y cuota en la transacción que crea el
  código y copia el estilo. Requiere un identificador nuevo generado por el
  servidor. No se copian visitas ni favoritos. `PATCH /api/qr/{id}` admite
  `library:{folderId,tags,revision}` junto al `If-Match` del QR. Omitir el
  objeto conserva la organización. Dentro del objeto son obligatorios tanto
  `folderId` (cadena vacía para quitar la carpeta) como `tags` (lista vacía
  para quitar todas las etiquetas). Se conservan los favoritos.

### Acciones de grupo

`POST /api/library/batch` acepta JSON de hasta 192 KiB con `op`, `apply` e
`items`, de 1 a 1.000 pares únicos `{id,revision}` de biblioteca. La selección
se fija de forma explícita. El navegador divide selecciones mayores por
bloques y remite únicamente los elegibles del resumen. Con `apply:false` se
anticipa el efecto. Con `apply:true` se vuelve a comprobar cada fila en la
misma transacción que la escritura. Un fallo de almacenamiento revierte la
petición completa. No se reenvían escrituras sin confirmar.

- `move` y `assign` requieren `value` (carpeta o campaña). Para quitar la
  asignación se envía literalmente `""`. `tag` añade `tags` sin duplicados,
  hasta 12 etiquetas de 24 caracteres cada una. `star` y `unstar` gestionan
  favoritos. `pause` y `resume` solo afectan a dinámicos sin caducar.
- `download` y `assets` son de lectura con `apply:false`. `assets` admite
  hasta 24 referencias y añade el estilo cuando lo hay. La descarga en
  grupo comprueba de nuevo las revisiones al finalizar y excluye los SVG
  que no reproducen el valor esperado en ambos lectores locales.
- `results` conserva el orden con `{id,result}`. Los estados son `ok`,
  `already`, `fixed`, `renewFirst`, `changed`, `notFound`, `invalid` y
  `unreadable`. La interfaz distingue además una respuesta perdida (`unknown`)
  de un bloque que nunca salió (`pending`). No hay borrado colectivo.

Las nuevas tablas `qr_folders` y `qr_library` son aditivas. El arranque no
reescribe códigos, estilos ni registros de visitas existentes. Para volver a
v0.10.0 se detiene primero el escritor. Se conserva la misma base completa,
incluidas las tablas que la versión anterior ignora.

## Estudio, importación y etiquetas (11.5)

`GET /studio/codes` exige sesión, usa la cabecera común y devuelve
`noindex` y `no-store`. Admite `tab=create|import|print`. La biblioteca
entrega al estudio los identificadores y revisiones seleccionados mediante
una referencia aleatoria de pestaña que caduca a los cinco minutos. Una
selección ausente, caducada o que cambió de propietario requiere elegir de
nuevo. La URL de traspaso omite el contenido, los títulos y los destinos.

Los formatos estáticos `contact`, `event` y `location` se añaden a
`staticKind`. Los payloads son vCard 3.0, VCALENDAR con un VEVENT en UTC
y `geo:lat,lon`. Los registros usan CRLF, líneas de 75 bytes como máximo
y escapes de texto. Los eventos aceptan inicio y fin con precisión de
minutos. Duplicar crea un UID nuevo. Editar solo metadatos conserva el
payload original. Se mantienen los límites anteriores de los cuatro
formatos clásicos en `/api/qr`.

`POST /api/library/import` exige la sesión, el mismo origen y `X-QR-Owner`.
Recibe JSON con `campaign`, `single` e `items`. Cada elemento contiene
`id`, `kind`, `title` y `payload`. Solo se crean estáticos de hasta
1.200 bytes. El navegador envía bloques de 8 filas y la API admite de 1 a
16. Con `single:true` se admite una única fila con título libre. Para CSV,
el alias se valida como título de hasta 60 caracteres. La comparación de
títulos de la cuenta usa normalización NFKC y minúsculas. El límite de
cuenta y el de creación por usuario e IP se comparten con el editor.
El CSV original, su nombre y los campos sin asignar se quedan en la pestaña.

- `results` conserva el orden con `id`, `result` y, al guardar, `revision`
  de biblioteca. Los resultados posibles son `saved`, `invalid`, `exists`,
  `conflict`, `rate` y `quota`. `retryAfter` expresa segundos y se acompaña
  de `Retry-After` cuando actúa el límite temporal.
- La clave de cada alta es el propio identificador estático. Tras `b-` se
  codifican en hexadecimal 4 bytes de referencia de lote, 1 byte de posición
  de registro (1 a 250) y 11 bytes aleatorios. Para un alta individual se
  reservan los primeros cinco bytes a cero. Esas posiciones excluyen la
  cabecera y las líneas vacías. El servidor nunca modifica un QR existente
  al importar. Una repetición idéntica del mismo propietario devuelve su
  revisión actual antes de descontar cuota. Un contenido diferente para la
  misma clave se rechaza. Un error de almacenamiento revierte el bloque.
- La pausa se aplica entre bloques. Las claves pendientes se mantienen en
  memoria mientras permanece abierta la pestaña. Recargar conserva los QR
  guardados. Volver a elegir el archivo crea otro lote y compara los alias
  con los títulos actuales.
- Las hojas y los ZIP usan `download` con `apply:false` para validar
  propietario y revisiones antes y después de generar el archivo. La
  impresión nativa valida la selección antes del diálogo. Los QR dinámicos
  conservan la URL impresa `/r/{id}`. Leerla para componer la imagen no
  visita el enlace. Los rótulos y `index.csv` usan referencias neutras.
  El contenido de la propia imagen es legible para quien la reciba.

Se conservan el esquema SQLite y las marcas de tiempo Unix en segundos.
En una vuelta atrás se detiene primero el escritor activo. La versión
anterior conserva el payload de los nuevos estáticos y los enlaces históricos.
La edición de los nuevos formatos requiere volver a la versión actual.

## Enlaces de LinkUp y continuidad (11.6)

- Solo se reconoce el origen que configura el operador. El alias ocupa un
  único segmento de 2 a 64 caracteres alfanuméricos, guiones o guiones bajos.
  `from=linkup` por sí solo nunca decide dónde abrir el panel de gestión.
- El editor propone imprimir el enlace corto. Si se elige un QR dinámico, se
  imprime `/r/{id}` y se añade un salto. LinkUp decide si abre el destino.
  Un escaneo y un clic pueden corresponder a la misma visita.
- Ninguna previsualización del editor consulta el destino. La gestión abre
  la biblioteca autenticada de LinkUp. El título es opcional y viaja en la
  URL inicial si se comparte. Al cargar el formulario se retiran los parámetros
  del traspaso y los atributos de precarga.
- El panel y el formulario envían la cuenta inicial en `X-QR-Owner` para
  detectar cambios de sesión incluso si no se cargan las carpetas. La
  autorización sigue dependiendo de la sesión. El panel descarta su copia
  anterior al detectar el cambio.
- Las descargas individuales sin diseño conservan el contenido y la corrección
  M. El navegador comprueba cómo se leen el PNG de 1024 px y el SVG a varias
  escalas. Si mejora la lectura, usa otra máscara estándar o amplía el margen
  blanco de cuatro a seis módulos. Los lotes conservan el orden y verifican
  también los códigos cortos. Si falla un trabajador, la verificación se
  repite en el navegador con el mismo criterio.
- Sin migración de SQLite. El retorno a la versión anterior conserva la base
  vigente, incluidos los escaneos añadidos tras la actualización.

## Cobertura activa

- Suites HTTP de códigos e intención y cierre de sesión con proveedor sintético firmante.
- Go: datos, concurrencia, apagado, validación de destinos/intenciones/slugs, SafeNext y discovery OIDC con caché y errores.
- React cubre la navegación, la URL impresa, el intervalo UTC, la caducidad y los datos de WiFi y correo. El navegador prueba tanto el binario como la imagen.
- Compatibilidad Node 0.5.0 → Go → Node: 25 comprobaciones sobre la misma base sintética.

Las antiguas pruebas unitarias de Node se retiraron con su implementación;
los casos relevantes viven en Go y en las funciones que utiliza React, no en
copias de código muerto. Las pruebas sintéticas no acreditan por sí solas un
smoke autenticado en producción. Véase [DEPLOYMENT.md](DEPLOYMENT.md).

### Medición de informes y enlaces impresos

El índice por código y segundo selecciona solo los identificadores de la
ventana. El lector consulta sus filas en orden de almacenamiento y agrupa en
memoria por día UTC y periodo. La fecha de corte puede dividir un mismo día.
El resultado pertenece a una única instantánea. No se guardan clasificaciones
entre consultas.

Para medir una importación desordenada en una base temporal, ejecutar
`QRFORGE_REPORT_VOLUME=1 go test -v -count=1 -run TestReportVolume ./internal/httpapi`.
El ensayo comprueba cinco informes completos de 500.000 visitas mientras lee
cien enlaces por HTTP local. Muestra los cinco tiempos y el percentil 95 de
las redirecciones. No sigue el destino externo.
