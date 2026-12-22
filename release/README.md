# QR Forge: release, vuelta atrás de imagen y carril del CD

Cada candidata se prueba contra la release que tendrá el host del CD de KaiCorp
cuando llegue a ella: la release anterior publicada, resuelta sola.

1. **Release anterior.** `scripts/rollback-baseline.py` toma el tag `v0.x.y` más
   alto (0.7.0 o posterior) que no sea más nuevo que `package.json` ni sea el
   commit bajo prueba. El host promueve las releases de una en una y en orden, así
   que esa es la que corre. Antes de construir nada se verifican la ejecución
   verde de `docker.yml` de ese tag/commit exacto y su atestación firmada (fuente,
   ejecución, intento, digest y runner de GitHub). Un `release/rollback.json`
   revisado (versión, digest, fuente, ejecución, intento y contrato
   `qrforge-sqlite-v1`) sigue mandando si hay que fijar un par a mano.
2. **Etiquetas.** La candidata declara `org.opencontainers.image.version` (de
   `package.json`), `io.kaicorp.qr-forge.store-contract`,
   `io.kaicorp.qr-forge.data-action` e `io.kaicorp.qr-forge.rollback-image` con el
   digest exacto de esa release anterior. El motor del CD solo despliega sin
   supervisión si esa etiqueta es la imagen que está corriendo.
3. **Ensayo de vuelta atrás, en amd64 y arm64.** En cada runner nativo,
   `scripts/test-rollback-imagen.sh` alterna un único escritor sobre la MISMA base
   SQLite sintética: release anterior → candidata → release anterior. Conserva
   escrituras de la candidata, destinos de QR impresos, propietarios, payloads y
   revocaciones. Las dos arquitecturas tienen que haber probado la misma release
   anterior.
4. **Carril del CD.** `release/deploy.json` es `{"deploy": "auto"}` o
   `{"deploy": "manual", "reason": "..."}`. El CI rechaza `auto` si una etiqueta de
   contrato cambia respecto a la release anterior, o si desde su fuente cambió
   `cmd/qrforge/main.go` o algo de `internal/store/` (esquema, almacén y arranque;
   los `_test.go` no cuentan). Esos cambios necesitan revisión de migración, copia
   y vuelta atrás, y un corte supervisado.
5. **Publicación.** La autorización es el tag estable: `v` + la versión de
   `package.json`, desde `Ulzuhan/qr-forge`, tras el CI funcional de ese commit
   exacto. El CI construye un índice OCI multiarquitectura (amd64 y arm64) con
   SBOM y procedencia, verifica cada blob y pasa Trivy (HIGH/CRITICAL con arreglo)
   antes de cualquier escritura en GHCR. El publicador copia esos mismos bytes sin
   reconstruir a una etiqueta candidata única, firma y verifica
   digest/fuente/tag/workflow/ejecución, y solo entonces los promueve a las
   etiquetas de release. Una versión ya existente con otro digest se rechaza. PR,
   main y dispatch solo verifican; no publican.

La regresión histórica contra Node 0.5.0 sigue aparte (`test:compatibilidad`).

## Adición de la biblioteca

La acción `ensure-library-v1` permite añadir `qr_folders`, `qr_library`
y el índice `qr_library_folder_idx` desde 0.10.0 por el carril manual.
El ensayo exige el SQL exacto de los tres objetos y conserva todos los
objetos anteriores, incluida la tabla `qr_designs` de 0.10.0. Cuando la
imagen anterior ya trae la biblioteca completa se exige igualdad total.
Un esquema parcial o modificado bloquea la publicación.

Antes del cambio se guarda el diseño de un QR de prueba. Tras arrancar la
candidata se comprueban ese diseño y los datos iniciales, se añaden una
carpeta, un favorito y etiquetas y se verifica su copia con la API de SQLite.
La imagen anterior debe poder seguir usando la base, con los datos y las
revisiones de biblioteca intactos para la siguiente actualización.

## Datos

La base contiene usuarios, sesiones, códigos y escaneos; slugs e identidades se
conservan y las fechas siguen en segundos Unix. Los diseños personalizados y sus logos reducidos se guardan en la tabla
adicional `qr_designs` dentro de la misma base. PNG, SVG y PDF se generan en
el navegador. La versión anterior ignora los diseños al volver atrás. WAL/SHM
son compañeros de SQLite. Una copia usa la API de backup, nunca sólo copiar el
`.db` mientras WAL está activo. Se comprueban integridad y claves foráneas.
También requiere revisión cualquier dato persistente fuera de SQLite.

La restauración se ensaya **aparte**, en un destino nuevo y sin aplicación. La
prueba demuestra que una copia antigua pierde QRs/escrituras posteriores y
reactiva una sesión revocada después de la copia. Por eso la vuelta atrás de
imagen siempre usa la base actual: nunca restaura datos automáticamente.

Si un candidato altera datos que la imagen anterior no puede leer, falla el
retorno y queda bloqueado para intervención manual. Una restauración requiere
elegir explícitamente el punto temporal, reconciliar escrituras y revocaciones,
parar el escritor y revisar todos los archivos asociados. No se autoriza por un
healthcheck fallido. Estas pruebas no leen ni acreditan datos productivos.

Publicar no despliega: el CD del host decide según su ficha, esta etiqueta de
vuelta atrás y `release/deploy.json`.
