---
sidebar_position: 1
title: Descripción general de la biblioteca estándar
description: "Una biblioteca estándar de Verum coherente: 53 módulos principales organizados en una jerarquía de dependencias de 9 anillos, índice rápido de tareas, tipos semánticos y disponibilidad en tiempo de ejecución."
locale: "es"
canonicalId: "stdlib/overview"
canonicalSha256: "314c0b33537e9c15"
slug: "/es/docs/stdlib/overview"
---

# Descripción general de la biblioteca estándar {#standard-library-overview}

Verum distribuye **una sola** biblioteca estándar — **`core`** — escrita en Verum y compilada en un archivo VBC precompilado integrado (`runtime.vbca`). **No existe separación entre `core` y `std`**: el vocabulario fundamental (`Maybe`, `Result`, `List`, `Text`), las interfaces directas del sistema operativo, la concurrencia estructurada, las redes, las bases de datos, la criptografía, las matemáticas en Verum puro (que sustituyen a `libm` de libc) y las primitivas de verificación residen en `core/`.

En lugar de dividir las bibliotecas en torno a una frontera de asignador, Verum organiza las capacidades mediante perfiles `@cfg(runtime = "...")` (`full`, `single_thread`, `no_async`, `no_heap`, `embedded` y `no_runtime` (`"none"`)) y carga los módulos de forma diferida desde `runtime.vbca` según su alcanzabilidad a partir de tu grafo `mount`.

## Inicio rápido {#quick-start}

```verum
mount core.time.Duration;

fn main() {
    // El vocabulario del lenguaje (Maybe, Result, List, Map, Set, Text, Heap, assert)
    // está disponible automáticamente a través de core.prelude; `print` es una primitiva del compilador.
    let mut tags: List<Text> = List.new();
    tags.push("systems".clone());
    tags.push("verified".clone());

    let budget = Duration.from_millis(25);
    print(f"Loaded {tags.len()} tags (budget: {budget.as_millis()} ms)");
}
```

## Quiero… — Índice rápido de tareas {#i-want-to-quick-task-index}

| Tarea | Empieza aquí |
| --- | --- |
| Usar `Maybe`, `Result`, `Iterator`, `Heap`, `Shared`, `Cow`, `Cell`, reintentos, semver o globs | [`core.base`](/es/docs/stdlib/base) |
| Trabajar con `List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BinaryHeap`, cachés LRU o grafos | [`core.collections`](/es/docs/stdlib/collections) |
| Procesar `Text` UTF-8, formateo, expresiones regulares o números exactos `Decimal` / `BigInt` | [`core.text`](/es/docs/stdlib/text), [`core.text.numeric.decimal`](/es/docs/stdlib/decimal) |
| Leer o escribir archivos, manipular rutas, usar stdio o lanzar procesos hijo | [`core.io`](/es/docs/stdlib/io) |
| Medir `Duration`, `Instant` monotónico o `SystemTime` de reloj de pared | [`core.time`](/es/docs/stdlib/time) |
| Escribir concurrencia estructurada (`Future`, tareas, viveros, canales, `select`, temporizadores, generadores) | [`core.async`](/es/docs/stdlib/async) |
| Sincronizar hilos (`Atomic*`, `Mutex`, `RwLock`, `Once`, `Barrier`, `WaitGroup`) | [`core.sync`](/es/docs/stdlib/sync) |
| Configurar ejecutores, grupos de hilos, asignadores de pila/arena o árboles de supervisión OTP | [`core.runtime`](/es/docs/stdlib/runtime) |
| Inyectar servicios en tiempo de ejecución (`context`, `provide`, `using [...]`, ámbitos, proveedores) | [`core.context`](/es/docs/stdlib/context) |
| Construir un servidor HTTP/1.1, HTTP/2, HTTP/3, TLS, WebSocket o REST (Weft) | [`core.net`](/es/docs/stdlib/net), [`core.net.weft`](/es/docs/stdlib/net/weft/overview), [`core.net.http2`](/es/docs/stdlib/http2), [`QUIC y HTTP/3`](/es/docs/stdlib/quic-http3) |
| Analizar JSON, CBOR, MessagePack, Base64, Hex, DER, PEM, Protobuf o configuración TOML/YAML/INI | [`core.encoding`](/es/docs/stdlib/encoding), [`core.configuration`](/es/docs/stdlib/configuration), [`core.protobuf`](/es/docs/stdlib/protobuf) |
| Consultar SQLite (motor en Verum puro), PostgreSQL o MySQL con transacciones afines | [`core.database`](/es/docs/stdlib/database), [`postgres`](/es/docs/stdlib/database-postgres), [`mysql`](/es/docs/stdlib/database-mysql) |
| Conectarse a Redis, almacenamiento de objetos compatible con S3, cachés o MeiliSearch | [`core.redis`](/es/docs/stdlib/redis), [`core.storage`](/es/docs/stdlib/storage), [`core.cache`](/es/docs/stdlib/cache), [`core.search`](/es/docs/stdlib/search) |
| Comprimir datos (`gzip`, `zstd`, `brotli`, `lz4`) o leer/escribir archivos `tar` / `zip` | [`core.compress`](/es/docs/stdlib/compress), [`core.archive`](/es/docs/stdlib/archive) |
| Calcular hashes, MACs, valores aleatorios seguros o deterministas o comparaciones en tiempo constante | [`core.hash`](/es/docs/stdlib/hash), [`core.mac`](/es/docs/stdlib/mac), [`core.random`](/es/docs/stdlib/random), [`core.subtle`](/es/docs/stdlib/subtle) |
| Cifrar, firmar (Ed25519/RSA), verificar X.509/JWT/OIDC/TUF/Sigstore u obtener secretos | [`core.security`](/es/docs/stdlib/security), [`descripción general de seguridad`](/es/docs/stdlib/security/overview) |
| Crear herramientas CLI, canalizaciones de shell (`sh#"..."`) o interfaces interactivas de terminal | [`core.cli`](/es/docs/stdlib/cli), [`core.shell`](/es/docs/stdlib/shell), [`core.term`](/es/docs/stdlib/term) |
| Emitir trazas OpenTelemetry, métricas Prometheus, gestionar señales Unix o inspeccionar volcados de pánico | [`core.tracing`](/es/docs/stdlib/tracing), [`core.metrics`](/es/docs/stdlib/metrics), [`core.signal`](/es/docs/stdlib/signal), [`core.diagnostics`](/es/docs/stdlib/diagnostics) |
| Calcular álgebra lineal, diferenciación automática, tensores, SIMD portátil o aritmética monetaria ISO 4217 exacta | [`core.math`](/es/docs/stdlib/math), [`core.simd`](/es/docs/stdlib/simd), [`core.money`](/es/docs/stdlib/money) |
| Generar identificadores UUID/ULID/NanoID/Snowflake, incrustar scripts de Verum o inspeccionar cogs `.vbca` | [`core.id`](/es/docs/stdlib/id), [`core.script`](/es/docs/stdlib/script), [`core.cog`](/es/docs/stdlib/cog) |
| Escribir metaprogramas en tiempo de compilación, pruebas formales, APIs de verificación o comprobaciones ATS-V | [`core.meta`](/es/docs/stdlib/meta), [`core.proof`](/es/docs/stdlib/proof), [`core.verify`](/es/docs/stdlib/verify), [`core.architecture`](/es/docs/stdlib/architecture) |

## Módulos de nivel superior {#top-level-modules}

`core/` publica **53 módulos de nivel superior** (51 directorios de módulos más `core/diagnostics.vr` y `core/signal.vr`), agrupados a continuación en 12 dominios.

### 1. Vocabulario principal y memoria {#1-core-vocabulary-memory}

| Módulo | Propósito |
| --- | --- |
| [`core.base`](/es/docs/stdlib/base) | `Maybe`, `Result`, `Ordering`, `Iterator`, protocolos de operadores y capacidades, `Heap`, `Shared`, `Cow`, `Cell`/`RefCell`, `panic`/`assert`, `env`, `serde`, `semver`, `glob`, `retry` |
| [`core.collections`](/es/docs/stdlib/collections) | `List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BTreeSet`, `BinaryHeap`, `LruCache`, `BloomFilter`, `Graph` |
| [`core.text`](/es/docs/stdlib/text) | `Text` UTF-8, `Char`, `TextBuilder`, formateo, `Regex` en Verum puro, literales etiquetados, plegado de mayúsculas/minúsculas, numéricos exactos ([`Decimal`](/es/docs/stdlib/decimal), `BigInt`, `BigDecimal`, `Rational`, `modular`) |
| [`core.mem`](/es/docs/stdlib/mem) | Asignador CBGR, `AllocationHeader` de 32 bytes, `ThinRef`/`FatRef`, capacidades, épocas, punteros de riesgo, arenas |
| [`core.intrinsics`](/es/docs/stdlib/intrinsics) | Intrínsecos del compilador: aritmética, operaciones bit a bit, punto flotante, memoria, atómicos, SIMD, tiempo de ejecución y operaciones de bajo nivel específicas de arquitectura `@llvm_only` |

### 2. Sistema, E/S y tiempo {#2-system-i-o-time}

| Módulo | Propósito |
| --- | --- |
| [`core.sys`](/es/docs/stdlib/sys) | Arranque del núcleo V-LLSI: llamadas al sistema directas del SO (Linux), `libSystem` (macOS), `kernel32`/`ntdll` (Windows), `IOEngine`, MMIO, interrupciones, `embedded`/`no_runtime` |
| [`core.io`](/es/docs/stdlib/io) | Protocolos `Read`/`Write`/`BufRead`, `File`, `Path`, operaciones del sistema de archivos, stdio, procesos hijo |
| [`core.time`](/es/docs/stdlib/time) | `Duration`, `Instant` monotónico, `SystemTime` de reloj de pared |
| [`core.signal`](/es/docs/stdlib/signal) | Suscripciones asíncronas a señales Unix (`linux` / `macos`) (`ctrl_c`, `terminate`, `signal_stream`, `SignalStream`) |

### 3. Concurrencia, tiempo de ejecución y contextos {#3-concurrency-runtime-contexts}

| Módulo | Propósito |
| --- | --- |
| [`core.sync`](/es/docs/stdlib/sync) | `Atomic*`, `Mutex`, `RwLock`, `Once`, `OnceLock`, `Condvar`, `Semaphore`, `Barrier`, `WaitGroup` |
| [`core.async`](/es/docs/stdlib/async) | `Future`, `Task`, viveros estructurados, canales, `select`, `join`, intervalos/temporizadores asíncronos, generadores, cancelación |
| [`core.runtime`](/es/docs/stdlib/runtime) | Perfiles modulares de tiempo de ejecución, ejecutor por robo de trabajo, hilos del SO y grupos de hilos, `ExecutionEnv`, estrategias de recuperación, árboles de supervisión OTP, asignadores de pila/arena |
| [`core.context`](/es/docs/stdlib/context) | Inyección de dependencias en tiempo de ejecución que respalda `context`, `provide` y `using [...]`: ámbitos, proveedores, errores de contexto, contratos de servicio estándar |

### 4. Redes y malla de servicios {#4-networking-service-mesh}

| Módulo | Propósito |
| --- | --- |
| [`core.net`](/es/docs/stdlib/net) | Direcciones IP/CIDR, DNS, sockets TCP/UDP/Unix, TLS 1.3, HTTP/1.1, [HTTP/2](/es/docs/stdlib/http2), [QUIC y HTTP/3](/es/docs/stdlib/quic-http3), WebSocket, [proxy](/es/docs/stdlib/proxy), marco de servidores [Weft](/es/docs/stdlib/net/weft/overview) |
| [`core.mesh`](/es/docs/stdlib/mesh) | Integración de malla de servicios sin proxy: cliente Envoy xDS v3 (ADS) y cliente/CRDs de Kubernetes Gateway API v1 |

### 5. Formatos de datos, compresión y configuración {#5-data-formats-compression-configuration}

| Módulo | Propósito |
| --- | --- |
| [`core.encoding`](/es/docs/stdlib/encoding) | JSON (RFC 8259), JSON Pointer, JCS, CBOR, MessagePack, Base64, Base32, Hex, PEM, DER, varint |
| [`core.protobuf`](/es/docs/stdlib/protobuf) | Códec de formato de cable Protocol Buffers y lector en flujo |
| [`core.compress`](/es/docs/stdlib/compress) | `Codec` unificado sobre gzip, deflate, zlib, brotli, zstd y lz4 |
| [`core.archive`](/es/docs/stdlib/archive) | Formatos de contenedor (`tar`/USTAR/PAX, `zip`, `ar`, `cpio`) componibles sobre `core.compress` |
| [`core.configuration`](/es/docs/stdlib/configuration) | Árbol universal `ConfigValue` entre fuentes TOML, YAML, JSON, INI y de entorno con conversión entre formatos y `LossPolicy` |

### 6. Bases de datos, caché y almacenamiento {#6-databases-caching-storage}

| Módulo | Propósito |
| --- | --- |
| [`core.database`](/es/docs/stdlib/database) | Marco cliente de BD Spindle: motor SQLite en Verum puro, adaptadores de [PostgreSQL](/es/docs/stdlib/database-postgres) y [MySQL](/es/docs/stdlib/database-mysql) con `Transaction` afín, copia de seguridad en línea, hooks, E/S BLOB, `LISTEN/NOTIFY` y `COPY` |
| [`core.redis`](/es/docs/stdlib/redis) | Cliente RESP3, comandos tipados, pub/sub, streams, transacciones y scripting en Lua |
| [`core.cache`](/es/docs/stdlib/cache) | Protocolo abstracto `CacheBackend` con adaptadores de memoria, Redis y multinivel |
| [`core.storage`](/es/docs/stdlib/storage) | Protocolo abstracto `ObjectStore` con `MemoryObjectStore` seguro para hilos y adaptador compatible con S3 (SigV4) |
| [`core.search`](/es/docs/stdlib/search) | Protocolo abstracto `SearchIndex` con álgebra de consultas facetadas, `MemorySearchIndex` seguro para hilos y adaptador de Meilisearch |
| [`core.money`](/es/docs/stdlib/money) | Descriptores `Currency` ISO 4217, aritmética `Money` exacta en unidades menores y reparto equitativo |

### 7. Criptografía, seguridad e identidad {#7-cryptography-security-identity}

| Módulo | Propósito |
| --- | --- |
| [`core.hash`](/es/docs/stdlib/hash) | Resúmenes agrupados por garantía: `checksum` (CRC-32/32C), `fast` (XXH64/MurmurHash3/FNV), `crypto` (SHA-2, SHA-3/SHAKE, BLAKE3), `legacy` (SHA-1) |
| [`core.mac`](/es/docs/stdlib/mac) | Autenticación de mensajes con clave: HMAC-SHA-1/256/384/512 y Poly1305 con verificación en tiempo constante |
| [`core.random`](/es/docs/stdlib/random) | `secure` (CSPRNG de la plataforma) frente a `deterministic` (PRNG reproducible y distribuciones) |
| [`core.subtle`](/es/docs/stdlib/subtle) | Comparación en tiempo constante y puesta a cero resistente a optimizaciones |
| [`core.id`](/es/docs/stdlib/id) | Identificadores únicos: UUID, ULID, NanoID, Snowflake |
| [`core.security`](/es/docs/stdlib/security) | Suite de seguridad consolidada ([descripción general](/es/docs/stdlib/security/overview)): KDFs (HKDF, PBKDF2), cifrados simétricos (AES, ChaCha20), AEADs (AES-GCM, ChaCha20-Poly1305), ECC (Ed25519, X25519, P-256, ECVRF, BLS12-381), RSA, HPKE, poscuántico (ML-KEM, ML-DSA, SLH-DSA/SPHINCS+), ZK (Halo2, STARK), X.509/PKI, JWT/COSE/OTP/WebAuthn/OIDC, TUF/Sigstore/SLSA/registros de transparencia, identidad de carga de trabajo SPIFFE, gestores de secretos (Vault, AWS, GCP), etiquetas de flujo de información, regiones de memoria y capacidades en tiempo de ejecución |

### 8. Observabilidad y diagnósticos {#8-observability-diagnostics}

| Módulo | Propósito |
| --- | --- |
| [`core.tracing`](/es/docs/stdlib/tracing) | `TraceId`/`SpanId` compatibles con OpenTelemetry, `Span`, muestreadores, procesadores, exportadores y propagación W3C Trace Context |
| [`core.metrics`](/es/docs/stdlib/metrics) | `Counter`, `UpDownCounter`, `Gauge`, `Histogram` sin bloqueos, `Registry` de cardinalidad acotada, medidores EWMA y formato de texto de Prometheus |
| [`core.diagnostics`](/es/docs/stdlib/diagnostics) | Paraguas de introspección en tiempo de ejecución de solo lectura: `PanicReport`, `MemHeaderView`, `CallFrame`, anillo de auditoría de capacidades CBGR (`CapEvent`) y `TaskInfo` asíncrono |

### 9. CLI, shell e interfaz de terminal {#9-cli-shell-terminal-ui}

| Módulo | Propósito |
| --- | --- |
| [`core.cli`](/es/docs/stdlib/cli) | Análisis declarativo de argv, argumentos con tipos de refinamiento, `AppBuilder`, ayuda adaptativa, completado de shell y páginas man, códigos `sysexits` |
| [`core.shell`](/es/docs/stdlib/shell) | Literales etiquetados `sh#"..."`, escape seguro, canalizaciones en flujo tipadas, DSLs de comandos Git y Docker, manejo protegido de señales |
| [`core.term`](/es/docs/stdlib/term) | Marco TUI de 7 capas: E/S sin procesar (`termios`/`wincon`), eventos, estilos, renderizado por celdas, motor de diseño, widgets, aplicaciones con arquitectura Elm |

### 10. Matemáticas y cómputo vectorial {#10-math-vector-compute}

| Módulo | Propósito |
| --- | --- |
| [`core.math`](/es/docs/stdlib/math) | Matemáticas en Verum puro (reemplazo de `libm`), funciones elementales y especiales, álgebra lineal, diferenciación automática, EDOs, optimización, tensores, redes neuronales, teoría de tipos HoTT/cúbica y marcos formales |
| [`core.simd`](/es/docs/stdlib/simd) | Tipos y operaciones SIMD portátiles: `Vec<T, N>`, `Mask<N>`, gather/scatter, reducciones, permutaciones |

### 11. Metaprogramación, herramientas y verificación {#11-metaprogramming-tooling-verification}

| Módulo | Propósito |
| --- | --- |
| [`core.meta`](/es/docs/stdlib/meta) | Programación en tiempo de compilación: `TokenStream`, reflexión del AST, `TypeInfo`, `BuildAssets`, `quote { ... }`, `@derive` |
| [`core.cog`](/es/docs/stdlib/cog) | Herramientas de paquetes: `CogManifest` tipado, lector de archivos `.vbca`, sobres de firma Ed25519, resolvedor de dependencias |
| [`core.script`](/es/docs/stdlib/script) | Scripting integrado: compila y ejecuta scripts de Verum dentro del proceso sobre el intérprete VBC |
| [`core.proof`](/es/docs/stdlib/proof) | Código portador de pruebas, puente al núcleo, protocolo de reflexión y bloques básicos de tácticas |
| [`core.verify`](/es/docs/stdlib/verify) | API de verificación de primera clase: niveles de verificación, intentos de prueba, certificados, comprobaciones de coherencia |
| [`core.architecture`](/es/docs/stdlib/architecture) | Sistema de Tipos Arquitectónicos (ATS-V): vocabulario `@arch_module` (`Foundation`, `MsfsStratum`, `Lifecycle`), tipos canónicos, catálogo de antipatrones, MTAC |

### 12. Semántica formal y fundamentos de teoría de tipos {#12-formal-semantics-type-theory-foundations}

| Módulo | Propósito |
| --- | --- |
| [`core.types`](/es/docs/stdlib/types) | Géneros polimórficos, teoría de tipos cuantitativa (QTT) y teoría de tipos de dos niveles (2LTT) |
| [`core.logic`](/es/docs/stdlib/logic) | Núcleos de lógica modal (Kripke), lógica lineal y lógica de separación |
| [`core.concurrency`](/es/docs/stdlib/concurrency) | Modelos tipados de concurrencia: procesos del cálculo π y tipos de sesión |
| [`core.control`](/es/docs/stdlib/control) | Continuaciones delimitadas (`shift` / `reset`) |
| [`core.eval`](/es/docs/stdlib/eval) | Álgebra de términos *call-by-push-value* (CBPV) |
| [`core.action`](/es/docs/stdlib/action) | Dualidad áctica/óntica: articulaciones, ejecuciones, primitivas ε, mónadas computacionales, diseños de lúdica, coherencia de calibre |
| [`core.theory_interop`](/es/docs/stdlib/theory-interop) | Registro de teorías, traducción mediante extensión de Kan, auditoría de coherencia de descenso y protocolo de intercambio JSON-RPC |

:::info{title="Acerca de core.prelude y core/target"}
- **`core.prelude`** se define en línea dentro de `core/mod.vr` y se importa automáticamente en cada módulo de Verum (salvo que se suprima con `@no_implicit_prelude`). Sigue una **ley estricta de inclusión del lenguaje**: solo reexporta lo que exigen la gramática, el verificador de tipos y `@derive(...)` (`Maybe`, `Result`, `Ordering`, protocolos/operadores/errores fundamentales, el modelo `Iterator` y constructores de rangos, auxiliares `panic`/`assert`, `Heap`/`Shared`/`Cow`/`Cell`/`RefCell`, métodos primitivos, coerciones, `Text`, `format_debug`/`format_debug_text` y `List`/`Map`/`Set` directamente desde sus módulos definitorios del Anillo 0). `print` es una primitiva integrada del compilador en lugar de una reexportación del preludio, y bibliotecas como `io`, `sync`, `time`, `math` y los servicios estándar de `context` siempre se importan explícitamente.
- **`target`** está asignado al Anillo 1 en `core/rings.toml` para los descriptores de destino de plataforma, mientras que el directorio en disco `core/target/` contiene artefactos locales de compilación y auditoría y no es un módulo publicado de nivel superior de la biblioteca estándar.
:::

## Arquitectura en capas {#layered-architecture}

La jerarquía de dependencias de la biblioteca estándar es **datos declarativos, aplicados en cada pull request**. `core/rings.toml` asigna cada módulo (y submódulo refinado) a uno de **9 anillos** (`0`, `0.5`, `1`, `1.5`, `2`, `3`, `4`, `5`, `5.5`), y `scripts/ci/check_core_rings.py` verifica el grafo real de `mount` frente a él:

```sh
python3 scripts/ci/check_core_rings.py
```

Un montaje en la raíz (`mount core.*;`) cuenta como una dependencia sobre toda la superficie reexportada en `core/mod.vr`. Los anillos inferiores utilizan montajes selectivos hacia los módulos definitorios para no crear nunca aristas ascendentes.

| Anillo | Nombre de capa | Miembros (`core/rings.toml`) |
| --- | --- | --- |
| **0** | `primitive` *(cohesivo)* | `base`, `types`, `intrinsics`, `collections.{list, map, set, slice}`, `text.{text, char, binary64}` |
| **0.5** | `contract` | `context.random`, `base.serde` |
| **1** | `platform` *(cohesivo)* | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` |
| **1.5** | `byte-primitive` | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.{hkdf, pbkdf2}`, `security.cipher`, `security.aead` |
| **2** | `data` | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.{semver, semver_constraint, glob, string_distance, data, log, retry, coinductive}` |
| **3** | `runtime` | `async`, `concurrency`, `runtime` (incluidos `runtime.thread`, `runtime.pool`), `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.{distributed, random_vec, stack_model}`, `theory_interop.coord` |
| **4** | `language-services` | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` |
| **5** | `domain` | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.{frameworks, foundations}`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` |
| **5.5** | `integration-client` | `security.spiffe.workload_api`, `security.x509.{crl_client, ocsp_client, verifier}`, `security.{sigstore, tuf, oidc, transparency_log, secrets}`, `mesh.xds.client`, `mesh.k8s` |

**La ley de los anillos:** un módulo del anillo *N* solo puede depender de anillos estrictamente inferiores a *N*. Dos anillos están marcados como *cohesivos* porque las dependencias mutuas en su interior son intrínsecas y no accidentales: en el Anillo 0, `Maybe` ↔ `Result` y `base` ↔ `intrinsics` / `collections.list` forman un único vocabulario indivisible del lenguaje; en el Anillo 1, `sync.atomic` respaldado por futex llama a `sys` mientras la inicialización de `sys` utiliza atómicos, y `intrinsics.lowlevel` lee las tablas de características de CPU de `sys` mientras `sys` se construye sobre intrínsecos.

**La ubicación sigue las aristas de dependencia reales, no la temática:**

- **Vocabulario del lenguaje en el Anillo 0:** `collections.{list, map, set, slice}` y `text.{text, char, binary64}` se ubican en el Anillo 0 porque `base` y el preludio dependen directamente de ellos, mientras el resto de `collections` (árboles B, deques, cachés LRU, filtros Bloom) y `text` (expresiones regulares, formateadores) permanecen en el Anillo 2.
- **Contratos sin dependencias en el Anillo 0.5:** `context.random` y `base.serde` declaran protocolos y firmas `context` únicamente sobre tipos del Anillo 0, lo que permite que los módulos matemáticos y de codificación del Anillo 2 los referencien sin depender hacia arriba de servicios del Anillo 3.
- **Frontera de plataforma en el Anillo 1:** `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd` portable, `net.addr` a nivel de valor y `base.env` forman la frontera del SO y del hardware; `simd.bytes` para escaneo de bytes de nivel superior, `net.url` y `sys.interrupt` se sitúan en el Anillo 2, y `sys.signal` se sitúa en el Anillo 3.
- **Primitivas de bytes en el Anillo 1.5:** resúmenes, MACs, entropía, operaciones en tiempo constante, curvas, KDFs (`hkdf`, `pbkdf2`), cifrados y AEADs se ubican por debajo del Anillo 2 y del Anillo 5 para que `collections`, `encoding`, `cog` y TLS/QUIC nunca dependan hacia arriba de toda la pila de `security`.
- **Servicios de tiempo de ejecución en el Anillo 3:** `runtime.thread`, `runtime.pool`, `signal` y `sys.signal` se ubican en el Anillo 3 junto con `async` y `runtime`, mientras las mitades cliente con red (`sigstore`, `tuf`, `oidc`, `secrets`, clientes de revocación `x509`, `spiffe.workload_api`, `mesh.xds.client`, `mesh.k8s`) se ubican en el Anillo 5.5 por encima de `net`.

Para consultar la ley completa de los anillos, las excepciones declaradas y las reglas de aplicación en CI, consulta la [arquitectura de anillos de la biblioteca estándar](/es/docs/architecture/stdlib-ring-architecture).

## Tipos semánticamente honestos — guía rápida {#semantic-honest-types-the-cheat-sheet}

| Usa esto | No esto (en otros lenguajes) |
| --- | --- |
| `List<T>` | `Vec<T>`, `vector<T>`, `ArrayList<T>` |
| `Text` | `String`, `str` |
| `Map<K, V>` | `HashMap<K, V>`, `dict`, `std::map` |
| `Set<T>` | `HashSet<T>`, `set<T>` |
| `BTreeMap<K, V>` | `TreeMap<K, V>`, `std::map` |
| `Heap<T>` | `Box<T>`, `unique_ptr<T>` |
| `Shared<T>` | `Arc<T>`, `Rc<T>`, `shared_ptr<T>` (con conteo de referencias atómico; rastreado por CBGR) |
| `Cow<T>` | `Cow<T>` (préstamo *clone-on-write*, propio al mutar) |
| `Maybe<T>` | `Option<T>` |
| `Result<T, E>` | `Result<T, E>`, `expected<T, E>` |
| `Deque<T>` | `VecDeque<T>`, `deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>`, `priority_queue<T>` |

## Convenciones de nomenclatura {#naming-conventions}

- **Tipos:** `UpperCamelCase` (`List`, `MutexGuard`, `PanicReport`).
- **Protocolos:** `UpperCamelCase`, con forma de verbo o capacidad (`Clone`, `Display`, `Iterator`, `Read`).
- **Funciones y métodos:** `snake_case`.
- **Constantes:** `UPPER_SNAKE_CASE`.
- **Módulos:** `lower_snake_case`.

## Tiempo de ejecución y dependencias externas {#zero-ffi}

La biblioteca estándar está escrita en Verum, y sus intrínsecos de VBC se reducen a manejadores del intérprete (Nivel 0) o código nativo del destino (Nivel 1). Los programas AOT generados apuntan a interfaces directas del sistema operativo sin dependencia de libc fuera de la ABI documentada de `libSystem` en macOS: llamadas al sistema directas en Linux y FreeBSD, `libSystem.B.dylib` en macOS y `kernel32.dll` + `ntdll.dll` en Windows. Algunas rutas emitidas en tiempo de ejecución aún presentan incumplimientos registrados de esa frontera. La CLI anfitriona y el intérprete pueden enlazar bibliotecas base del SO manteniendo su autosuficiencia en un sistema compatible limpio sin instalaciones adicionales de terceros.

Consulta la [arquitectura AOT sin libc](/es/docs/architecture/no-libc-architecture) y los [requisitos de compilación cruzada](/es/docs/tooling/build-system#cross-compilation) para conocer el contrato completo de fronteras.

## Disponibilidad en tiempo de ejecución y advertencias de plataforma {#tier-specific-availability}

Los **53 módulos de nivel superior** compilan sin errores en el archivo `runtime.vbca` integrado. La disponibilidad de submódulos concretos en tiempo de ejecución depende de las compuertas de SO y arquitectura de destino, de los perfiles de tiempo de ejecución y de la cobertura actual de enlaces en tiempo de ejecución.

### Perfiles de tiempo de ejecución (`@cfg(runtime = "...")`) {#runtime-profiles-cfg-runtime}

La biblioteca estándar está organizada en torno a seis perfiles de tiempo de ejecución:

| Perfil | Ejecutor asíncrono | Heap | Hilos | Destino típico |
| --- | --- | --- | --- | --- |
| `full` | Robo de trabajo | Asignador del sistema | Hilos del SO | Servidores, CLIs, aplicaciones de escritorio |
| `single_thread` | Cooperativo | Asignador del sistema | Un solo hilo | WASM, anfitriones de un núcleo |
| `no_async` | Ninguno (E/S bloqueante) | Asignador del sistema | Hilos del SO | Herramientas por lotes síncronas |
| `no_heap` | Cooperativo | Pila / arenas fijas | Un solo hilo | Tiempo real, crítico para la seguridad |
| `embedded` | Ninguno | Pila / arenas fijas | Un solo hilo | Microcontroladores, *bare metal* |
| `no_runtime` (`"none"`) | Resguardos (*stubs*) | Ninguno | Un solo hilo | Independiente / sin entorno de ejecución del SO |

:::note{title="Comportamiento actual de selección de perfiles"}
La generación predeterminada del archivo `runtime.vbca` excluye los módulos `embedded` y `none` (`no_runtime`) (`core/sys/embedded.vr` y `core/sys/no_runtime.vr`) mientras compila juntos los perfiles restantes. La selección de perfiles personalizados `@cfg(runtime = "...")` desde `verum.toml` o mediante opciones de la CLI aún no está conectada en `verum build`; consulta [perfiles de tiempo de ejecución](/es/docs/architecture/runtime-tiers#axis-3-runtime-profiles) para más detalles.
:::

### Subárboles condicionados por plataforma (`@cfg`) {#platform-gated-cfg-subtrees}

| Subárbol | Compuerta | Notas |
| --- | --- | --- |
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Solo flujos de señales Unix. |
| `core.sys.{linux, darwin, windows}` | `@cfg(target_os = "...")` | Enlaces específicos del SO para llamadas al sistema / ABI. |
| `core.sys.{embedded, no_runtime}` | `@cfg(runtime = "embedded")` / `@cfg(runtime = "none")` | Asignador en pila independiente y resguardos sin entorno de ejecución. |
| `core.intrinsics.lowlevel.{x86_64, aarch64}` | `@cfg(target_arch = "...")` | Intrínsecos específicos de arquitectura; los elementos `@llvm_only` requieren Nivel 1 AOT. |
| `core.term.raw.{termios, wincon}` | `@cfg(any(target_os = "linux", target_os = "macos"))` / `@cfg(target_os = "windows")` | Motores de terminal sin procesar por plataforma. |

### Implementaciones de dominio en Verum puro y reducciones parciales pendientes {#pure-verum-domain-implementations-and-remaining-partial-lowerings}

Entre las implementaciones de dominio en Verum puro compiladas directamente en `runtime.vbca` se incluyen:

- **`core.security`**: emparejamientos y firmas de umbral BLS12-381, ML-KEM (FIPS 203), ML-DSA (FIPS 204), SLH-DSA / SPHINCS+ (FIPS 205), Halo2 + KZG10, STARK + FRI, SPIFFE Workload API (gRPC/HTTP/2 sobre sockets de dominio Unix) y clientes de secretos, todo en Verum puro.
- **`core.net`**: pilas de transporte QUIC (`core.net.quic`) y HTTP/3 (`core.net.h3`, `core.net.http3`), tramado, QPACK y capas de registro/handshake TLS 1.3 en Verum puro.
- **`core.mesh`**: cliente Envoy xDS v3 ADS (`core.mesh.xds.client` sobre `core.net.http2` + `core.protobuf.wire`) y cliente REST de Kubernetes / Gateway API v1 (`core.mesh.k8s` sobre `core.net.http1_client` + `core.net.tls` + `core.encoding.json`) en Verum puro.

Reducciones parciales pendientes en tiempo de ejecución:

| Módulo | Subárbol parcial | Estado actual |
| --- | --- | --- |
| [`core.math`](/es/docs/stdlib/math) | [`core.math.cubical`](/es/docs/reference/meta-functions#empty-face-glue) | En la cara vacía, `@builtin_glue_empty` guarda el valor base global y `@builtin_unglue` lo devuelve. La construcción en una cara no vacía no está disponible. |
| [`core.net`](/es/docs/stdlib/net) | `core.net.quic.transport.batch_io` | Los intrínsecos opcionales de ruta rápida para UDP por lotes del SO (`sendmmsg`/`recvmmsg`) siguen siendo parciales; la E/S QUIC estándar de datagrama único se ejecuta en Verum puro. |

Consulta la [convención de estados](/es/docs/stdlib/status-convention) y el panel de estado de cada módulo antes de depender de una ruta de motor concreta.

## Exploración de la biblioteca estándar {#browsing-the-stdlib}

```bash
verum doc --open                   # genera y abre la documentación HTML del proyecto actual
verum doc --format json            # salida legible por máquina
```

:::warning{title="Opciones compatibles de verum doc"}
`verum doc` documenta el proyecto actual (`verum.toml` + `src/`) a partir de comentarios de documentación, no acepta ningún argumento posicional de módulo y admite `--open`, `--format`, `--no-deps` y `--document-private-items`. No existe ningún subcomando `verum api` ni ninguna opción `--search` en `verum doc`. El código fuente de la biblioteca estándar reside en `core/`.
:::

## Sistema de insignias de estado de la biblioteca estándar {#stdlib-status-badge-system}

El panel de estado de un módulo resume su cobertura de conformidad. Lee el estado junto con los detalles de la API y del motor y las limitaciones conocidas. Un resultado en el intérprete no establece paridad nativa, y un constructor exitoso no garantiza corrección en la limpieza ni en el ciclo de vida.

### Palabras clave de estado {#status-keywords}

La [convención de estados](/es/docs/stdlib/status-convention#status-keywords) define cada etiqueta. `unaudited` significa que no se ha publicado ninguna evaluación de conformidad para la superficie; el inventario de conformidad la denomina `undocumented`. `unverified` significa que no se afirma ningún resultado aprobatorio ni fallido.

### Detalles de cobertura {#coverage-details}

Un panel puede describir las APIs cubiertas y enumerar limitaciones específicas por área. El cuerpo del módulo y la auditoría de conformidad enlazada proporcionan el alcance de reproducción y ejecución. Las tablas de módulos distinguen las declaraciones de ciclo de vida, la cobertura del motor y la presencia de un conjunto de pruebas; son hechos separados.

### Actualización del estado {#updating-status}

Un cambio de cobertura requiere evidencia en la auditoría de conformidad del módulo, seguida del inventario y de esta referencia. Una etiqueta por sí sola no establece un comportamiento nuevo. Consulta el [procedimiento de actualización](/es/docs/stdlib/status-convention#update-procedure).
