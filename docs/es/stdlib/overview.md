---
sidebar_position: 1
title: Descripción general de la biblioteca estándar
description: "Documentación de Verum: Descripción general de la biblioteca estándar."
locale: "es"
canonicalId: "stdlib/overview"
canonicalSha256: "7d6498031071e8fe"
slug: "/es/docs/stdlib/overview"
---

# Descripción general de la biblioteca estándar {#standard-library-overview}

La biblioteca estándar de Verum — `core` — está escrita en Verum. Proporciona
tipos semánticamente honestos, primitivas de concurrencia, E/S, redes, matemáticas
y una biblioteca matemática en Verum puro (en reemplazo de `libm` de libc).

## Arquitectura en capas {#layered-architecture}

La organización en capas no es una mera descripción: son **datos, y se hacen cumplir**.
`core/rings.toml` declara a qué anillo pertenece cada módulo, y
`scripts/ci/check_core_rings.py` mide el grafo real de `mount`
frente a dicha declaración en cada PR.

Utiliza la verificación de anillos para validar una copia de trabajo:

```sh
python3 scripts/ci/check_core_rings.py
```

Un `mount` raíz se contabiliza como una dependencia sobre el conjunto completo de reexportaciones en
`core/mod.vr`. Utiliza declaraciones `mount` selectivas de módulos en los anillos inferiores cuando un `mount`
raíz introduciría una dependencia ascendente. Las declaraciones de anillos siguientes
definen la dirección permitida de las dependencias.

```
Anillo 5.5  integration-client  las mitades CLIENTE: sigstore, tuf, oidc,
                                spiffe.workload_api, clientes de revocación x509
Anillo 5    domain              net, security, database, storage, term, cli,
                                shell, mesh, redis, search, compress, money,
                                protobuf, architecture, theory_interop
Anillo 4    language-services   meta, cog, proof, verify, archive, script,
                                diagnostics
Anillo 3    runtime             async, runtime, concurrency, context, control,
                                tracing, metrics, signal, cache, action, eval
Anillo 2    data                collections, text, encoding, math, simd, logic,
                                io, time, sync, configuration, id
Anillo 1.5  byte-primitive      hash, mac, random, subtle,
                                security.{ecc, cipher, aead, kdf}
Anillo 1    platform            sys, mem, target  (cohesivo)
Anillo 0    primitive           base, types, intrinsics,
                                collections.{list, map, set}, text.text  (cohesivo)
```

**La regla:** un módulo en el anillo N depende únicamente de los anillos inferiores a N. Un anillo
marcado como *cohesivo* es una capa cuyos miembros son mutuamente dependientes por
diseño: `Maybe.ok_or → Result` y `Result.ok → Maybe` son conversiones
emparejadas; una operación atómica que bloquea ES una llamada al sistema (*syscall*), y la capa de llamadas al sistema
no puede inicializarse sin una operación atómica. Cortar cualquiera de las aristas duplicaría
uno de los lados sin aportar mejora alguna, por lo que se declara la cohesión y la verificación de
ciclos omite únicamente esos anillos.

**La ubicación sigue la medición, no la temática.** Dos consecuencias que el lector
notará:

* `List`, `Map`, `Set` y `Text` residen en el anillo 0, no junto a `collections`
  y `text`. Son el vocabulario del LENGUAJE: `base` los utiliza en
  384 lugares y `collections/list.vr` depende de `base`, una dependencia mutua
  genuina. El resto de `collections` (btree, deque, lru,
  bloom) y de `text` (regex, formatter) pertenece al anillo 2.
* Los resúmenes criptográficos (*digests*), MAC, entropía, operaciones en tiempo constante y los cifrados,
  AEAD, curvas y KDF residen en el anillo 1.5, por debajo de `security`. Son
  cómputo sobre bytes: un filtro de Bloom necesita un hash, no una dependencia
  de la pila criptográfica, y TLS no puede cifrar un paquete sin un AEAD.

Los submódulos pueden tener su propio anillo cuando el del padre no es adecuado para
ellos: `runtime.{thread, pool}` pertenecen al anillo 2 porque `async` SE CONSTRUYE SOBRE
ellos, mientras que `runtime.{spawn, supervisor}` pertenecen al anillo 3 porque se
construyen sobre `async`.

## Módulos de nivel superior {#top-level-modules}

| Módulo | Propósito |
|--------|-----------|
| [`base`](/es/docs/stdlib/base) | `Maybe`, `Result`, `Iterator`, protocolos de operadores, pánico (*panic*), entorno |
| [`collections`](/es/docs/stdlib/collections) | `List`, `Map`, `Set`, `Deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet` |
| [`text`](/es/docs/stdlib/text) | `Text`, `Char`, formateo, expresiones regulares, literales etiquetados |
| [`mem`](/es/docs/stdlib/mem) | asignador CBGR, `Heap`, `Shared`, primitivas de referencia |
| [`intrinsics`](/es/docs/stdlib/intrinsics) | intrínsecos del compilador (SIMD, atómicos, memoria, CPU) |
| [`hash`](/es/docs/stdlib/hash) | resúmenes agrupados por GARANTÍA: `checksum` / `fast` / `crypto` / `legacy` |
| [`mac`](/es/docs/stdlib/mac) | autenticación con clave — HMAC, Poly1305 |
| [`random`](/es/docs/stdlib/random) | `secure` (CSPRNG de la plataforma) frente a `deterministic` (reproducible) |
| [`subtle`](/es/docs/stdlib/subtle) | comparación en tiempo constante, puesta a cero (*zeroization*) que sobrevive a la optimización |
| [`id`](/es/docs/stdlib/id) | identificadores únicos — UUID, ULID, NanoID, Snowflake |
| [`io`](/es/docs/stdlib/io) | archivos, rutas, stdio, procesos, protocolos `Read`/`Write` |
| [`time`](/es/docs/stdlib/time) | `Duration`, `Instant`, `SystemTime`, temporizadores |
| [`sys`](/es/docs/stdlib/sys) | arranque del núcleo V-LLSI (llamadas al sistema directas) |
| [`term`](/es/docs/stdlib/term) | marco TUI de 7 capas |
| [`async`](/es/docs/stdlib/async) | `Future`, `Task`, `Channel`, ejecutores, generadores |
| [`sync`](/es/docs/stdlib/sync) | atómicos, mutex, rwlock, condvar, barreras |
| [`runtime`](/es/docs/stdlib/runtime) | configuraciones de tiempo de ejecución, árboles de supervisión |
| [`net`](/es/docs/stdlib/net) | TCP, UDP, HTTP, TLS, DNS |
| [`math`](/es/docs/stdlib/math) | matemáticas en Verum puro (reemplazo de libm), álgebra lineal, autodiff, tensores, redes neuronales |
| [`simd`](/es/docs/stdlib/simd) | tipos y operaciones SIMD portables |
| [`meta`](/es/docs/stdlib/meta) | programación en tiempo de compilación (tokens, AST, quote, reflexión) |
| [`proof`](/es/docs/stdlib/proof) | código portador de pruebas (*proof-carrying code*), protocolo de reflexión |
| [`theory_interop`](/es/docs/stdlib/theory-interop) | Registro de teorías, traducción, auditoría de coherencia, protocolo de intercambio JSON-RPC |
| [`context`](/es/docs/stdlib/context) | ámbito (*scope*), proveedores, capas de contexto |
| [`security`](/es/docs/stdlib/security) | etiquetas de seguridad, regiones |
| [`database`](/es/docs/stdlib/database) | SQLite («loom» — reimplementación en Verum puro), adaptadores Postgres, MySQL; `Transaction` afín, respaldo en línea, hooks, pragmas tipados, E/S de BLOB, `LISTEN/NOTIFY`, COPY |
| [`action`](/es/docs/stdlib/action) | dualidad AC/OC — articulaciones, ejecuciones, primitivas ε, mónadas, lúdica |
| [`architecture`](/es/docs/stdlib/architecture) | sistema de tipos arquitectónicos ATS-V — tipos canónicos, antipatrones, MTAC |
| [`archive`](/es/docs/stdlib/archive) | tar / zip / ar / cpio bajo un mismo funtor de empaquetado; se compone con `compress` |
| [`cache`](/es/docs/stdlib/cache) | protocolo `CacheBackend` + adaptadores (Redis actualmente) |
| [`cli`](/es/docs/stdlib/cli) | protocolos de argumentos tipados, `AppBuilder`, analizador combinador, códigos sysexits |
| [`cog`](/es/docs/stdlib/cog) | análisis de manifiestos, lectura de `.vbca`, firma Ed25519, resolución de dependencias |
| [`compress`](/es/docs/stdlib/compress) | un `Codec` sobre gzip / deflate / zlib / brotli / zstd / lz4 |
| [`concurrency`](/es/docs/stdlib/concurrency) | procesos de cálculo π y tipos de sesión |
| [`configuration`](/es/docs/stdlib/configuration) | analizar / validar / convertir / combinar entre TOML, YAML, JSON, INI, env |
| [`control`](/es/docs/stdlib/control) | continuaciones delimitadas — `shift` / `reset` |
| [`encoding`](/es/docs/stdlib/encoding) | JSON, CBOR, MessagePack, Base64, hex, PEM, JCS, varint, DER |
| [`eval`](/es/docs/stdlib/eval) | álgebra de términos *call-by-push-value* |
| [`logic`](/es/docs/stdlib/logic) | lógica modal (Kripke) y lineal — la metateoría detrás de los tipos de sesión |
| [`mesh`](/es/docs/stdlib/mesh) | malla de servicios — Envoy xDS, Kubernetes Gateway API |
| [`metrics`](/es/docs/stdlib/metrics) | contadores / medidores (*gauges*) / histogramas sin bloqueos, formato de texto Prometheus |
| [`money`](/es/docs/stdlib/money) | unidades menores ISO 4217, aritmética correcta por moneda, reparto equitativo |
| [`protobuf`](/es/docs/stdlib/protobuf) | formato de cable canónico de Protocol Buffers, lector en flujo (*streaming*) |
| [`redis`](/es/docs/stdlib/redis) | cliente RESP3, comandos, pub/sub, flujos (*streams*), transacciones, scripting |
| [`script`](/es/docs/stdlib/script) | un programa anfitrión compila y ejecuta scripts Verum en proceso |
| [`search`](/es/docs/stdlib/search) | protocolo `SearchIndex` + adaptadores (MeiliSearch actualmente) |
| [`shell`](/es/docs/stdlib/shell) | literales `sh#"…"`, tuberías tipadas, DSLs de comandos Git / Docker |
| [`storage`](/es/docs/stdlib/storage) | protocolo `ObjectStore` + adaptadores (compatible con S3 actualmente) |
| [`tracing`](/es/docs/stdlib/tracing) | tramos (*spans*), muestreadores, procesadores, exportadores, W3C Trace Context |
| [`types`](/es/docs/stdlib/types) | *kinds* polimórficos, QTT, 2LTT — el vocabulario sobre el que se construye el verificador |
| [`verify`](/es/docs/stdlib/verify) | verificación como API de primera clase para el código de usuario |


La tabla enlaza los módulos de la biblioteca con sus referencias de API. `core/target`
contiene artefactos de compilación en lugar de un módulo de biblioteca.

## Tipos semánticamente honestos — la hoja de referencia {#semantic-honest-types-the-cheat-sheet}

| Usa esto | No esto (en otros lenguajes) |
|----------|------------------------------|
| `List<T>` | `Vec<T>`, `vector<T>`, `ArrayList<T>` |
| `Text` | `String`, `str` |
| `Map<K,V>` | `HashMap<K,V>`, `dict`, `std.map` |
| `Set<T>` | `HashSet<T>`, `set<T>` |
| `BTreeMap<K,V>` | `TreeMap<K,V>`, `std.map` |
| `Heap<T>` | `Box<T>`, `unique_ptr<T>` |
| `Shared<T>` | `Arc<T>`, `Rc<T>`, `shared_ptr<T>` (con conteo atómico de referencias; rastreado por CBGR) |
| `Cow<T>` | `Cow<T>` (préstamo *clone-on-write*, con propiedad al mutar) |
| `Maybe<T>` | `Option<T>` |
| `Result<T, E>` | `Result<T, E>`, `expected<T, E>` |
| `Deque<T>` | `VecDeque<T>`, `deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>`, `priority_queue<T>` |

## Convenciones de nomenclatura {#naming-conventions}

- Tipos: `UpperCamelCase` (`List`, `MutexGuard`).
- Protocolos: `UpperCamelCase`, de estilo verbal (`Clone`, `Display`, `Iterator`).
- Funciones: `snake_case`.
- Constantes: `UPPER_SNAKE_CASE`.
- Módulos: `lower_snake_case`.

## Tiempo de ejecución y dependencias externas {#zero-ffi}

El código fuente de la stdlib está escrito en Verum, pero sus intrínsecos aún necesitan
implementaciones de intérprete o nativas. Los programas AOT generados deben usar
llamadas al sistema directas en Linux/FreeBSD, libSystem en macOS y kernel32/ntdll en
Windows. Algunas rutas emitidas en tiempo de ejecución aún infringen ese límite de sin libc (*zero-libc*).
La CLI del anfitrión y el intérprete pueden utilizar libc y otras bibliotecas base del
sistema, pero deben ejecutarse en un sistema operativo compatible limpio sin dependencias
de terceros instaladas por separado. Escribir una API en Verum no
demuestra por sí mismo las dependencias de ninguno de los dos artefactos.

Consulta el [estado de sin libc en AOT y requisito de compatibilidad del anfitrión](/es/docs/architecture/no-libc-architecture)
y los [requisitos de compilación cruzada](/es/docs/tooling/build-system#cross-compilation).
Las herramientas de compilación del compilador, las dependencias de despliegue del anfitrión, las entradas de enlace AOT y
las bibliotecas externas solicitadas explícitamente deben contabilizarse por separado.

## `core` frente a `std` — el límite del asignador {#core-vs-std-the-allocator-boundary}

La biblioteca estándar se divide en dos en la **línea del asignador**:

- **`core`** (este es el `cog` *raíz*) **carece de asignador**. No tiene
  `Heap<T>`, ni `Shared<T>`, ni `List<T>` dinámico, ni `Text`
  respaldado en el montículo. Todo reside en la pila o en almacenamiento estático. `core`
  es la biblioteca que puedes enlazar en un destino *bare-metal* con un presupuesto
  de imagen de 16 KiB.
- **`std`** (también escrito `core.*` en importaciones) es todo lo demás:
  el asignador CBGR (referencias generacionales basadas en capacidades), `List`, `Map`, `Set`, `Text`, tiempo de ejecución asíncrono, E/S,
  red, TUI, tensores. `std` depende de `core`; `core` no depende de
  nada más que de los intrínsecos del compilador.

| Característica | En `core` | En `std` |
|----------------|-----------|----------|
| Primitivos (`Int`, `Float`, …) | ✓ | — |
| `Maybe<T>`, `Result<T, E>`, `Ordering` | ✓ | — |
| `Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Drop`, `Send`, `Sync`, `Sized` | ✓ | — |
| Protocolos de operadores (`Add`, `Sub`, …, `Try`) | ✓ | — |
| `MaybeUninit<T>`, `@intrinsic("...")` | ✓ | — |
| Manejo de pánico (basado en aborto) | ✓ | — |
| `Heap<T>`, `Shared<T>`, `Weak<T>` | — | ✓ |
| `List<T>`, `Text`, `Map<K,V>`, `Set<T>` | — | ✓ |
| Tiempo de ejecución asíncrono, canales, temporizadores | — | ✓ |
| E/S, red, TLS, DNS | — | ✓ |
| `math`, `simd`, `tensor`, `gpu` | — | ✓ |

Los destinos embebidos y `no_heap` se compilan automáticamente solo con `core`;
intentar hacer `mount` de un módulo exclusivo de `std` dispara un
error en tiempo de compilación que nombra la incompatibilidad de perfil en lugar de
producir un error de enlace críptico.

## Disponibilidad específica por nivel {#tier-specific-availability}

Algunas características de la stdlib requieren un tiempo de ejecución que las soporte:

| Tipo de tiempo de ejecución | Asíncrono | Montículo | Hilos |
|-----------------------------|-----------|-----------|-------|
| `full` | ✓ | ✓ | ✓ |
| `single_thread` | ✓ | ✓ | 1 |
| `no_async` | compilado a síncrono | ✓ | opcional |
| `embedded` | no | solo pila | 1 |
| `no_runtime` | *stubs* | no | 1 |

Configura mediante `verum.toml`:

```toml
[runtime]
kind = "full"
```

## Exploración de la stdlib {#browsing-the-stdlib}

```bash
$ verum doc --open core                # generar + abrir documentación
$ verum doc --format json              # salida legible por máquina
$ verum doc --search "Iterator"        # NO IMPLEMENTADO — ver nota abajo
$ verum api --signature "fn map"       # NO IMPLEMENTADO — ver nota abajo
```

:::warning{title="`verum api` no existe"}
Verificado: `verum api --help` responde `error: unrecognized
subcommand`, y `verum doc --search` responde `error: unexpected
argument '--search' found`. No existe búsqueda
de ningún tipo. `verum doc` genera documentación — `--open`,
`--format`, `--no-deps`, `--document-private-items` — y es lo más cercano
que se distribuye.
:::

El código fuente reside en `core/`.

## Sistema de insignias de estado de la stdlib {#stdlib-status-badge-system}

El panel de estado de un módulo resume su cobertura de conformidad. Lee el
estado junto con los detalles de API y de backend, así como las limitaciones conocidas.
Un resultado del intérprete no demuestra paridad nativa, y un constructor
exitoso no demuestra corrección de limpieza o de ciclo de vida.

### Palabras clave de estado {#status-keywords}

La [convención de estado](/es/docs/stdlib/status-convention#status-keywords)
define cada etiqueta. `unaudited` significa que no se ha publicado ninguna evaluación de conformidad
para la superficie; el inventario de conformidad denomina esto `undocumented`.
`unverified` significa que no se afirma ningún resultado aprobatorio ni fallido.

### Detalles de cobertura {#coverage-details}

Un panel puede describir las API cubiertas y enumerar limitaciones específicas por
área. El cuerpo del módulo y la auditoría de conformidad enlazada proporcionan el alcance
de reproducción y ejecución. Las tablas de módulos distinguen entre declaraciones de ciclo de vida,
cobertura de backend y la presencia de un conjunto de pruebas; esos son hechos separados.

### Actualización de estado {#updating-status}

Un cambio de cobertura necesita evidencia en la auditoría de conformidad del módulo, seguida
por el inventario y esta referencia. Una etiqueta por sí sola no establece un nuevo
comportamiento. Consulta el [procedimiento de actualización](/es/docs/stdlib/status-convention#update-procedure).
