---
sidebar_position: 21
title: Arquitectura de anillos de la biblioteca estándar
description: La arquitectura acíclica de dependencias en nueve anillos de core/ de Verum, los anillos cohesivos, los perfiles de tiempo de ejecución y el archivo precompilado .vbca.
locale: "es"
canonicalId: "architecture/stdlib-ring-architecture"
canonicalSha256: "fbbc4570f58539b7"
slug: "/es/docs/architecture/stdlib-ring-architecture"
---

# Arquitectura de anillos de la biblioteca estándar {#standard-library-ring-architecture}

La biblioteca estándar de Verum reside en un único árbol estructurado en capas —`core/`— regido por una ley de dependencias verificada mecánicamente en `core/rings.toml` y precompilado de forma anticipada en un archivo de bytecode incrustado (`runtime.vbca`) con un archivo auxiliar de metadatos cargado bajo demanda (`runtime.core_metadata`).

Cada módulo de `core/` pertenece a uno de **nueve anillos ordenados**, desde el vocabulario primitivo del lenguaje en el Anillo `0` hasta los clientes de integración con servicios remotos en el Anillo `5.5`. La ley rectora es sencilla:

> **Un módulo en el anillo `N` solo puede depender de anillos `< N`, o acíclicamente dentro del mismo anillo `N`. Nunca existen aristas ascendentes, y los ciclos intra-anillo están prohibidos fuera de los anillos cohesivos declarados explícitamente.**

```verum
// Los mount selectivos explícitos mantienen honestas las dependencias de anillos bajos:
// montar el submódulo definidor apunta al Anillo 0 en lugar de la fachada del Anillo 2.
mount core.collections.list.List;
mount core.base.maybe.Maybe;
mount core.base.result.Result;

public fn first_positive(values: &List<Int>) -> Maybe<Int> {
    let mut i = 0;
    while i < values.len() {
        if values[i] > 0 {
            return Maybe.Some(values[i]);
        }
        i += 1;
    }
    Maybe.None
}
```

---

## Inicio rápido {#quick-start}

Combina primitivas del Anillo 0 (`core.base`, `core.collections.list`,
`core.text.text`) desde el archivo precompilado `core/` en un único script
ejecutable (el Anillo 1 contiene la capa `platform` — `sys`, `mem`, `target`,
`sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` — y
el Anillo 2 proporciona los paraguas `core.collections` y `core.text`):

```verum
/// Ring 0 (`core.base`, `core.collections.list`, `core.text.text`) working together in one script.
mount core.collections.list.List;

fn join_csv(items: &List<Text>) -> Text {
    let mut out = Text.new();
    let mut i = 0;
    while i < items.len() {
        if i > 0 { out.push_str(","); }
        out.push_str(&items[i]);
        i = i + 1;
    }
    out
}

fn main() {
    let rings: List<Text> = ["base", "collections", "text"];
    let csv = join_csv(&rings);
    assert_eq(csv, "base,collections,text");
    print(f"stdlib-rings csv = {csv}");
}
```

## 1. Por qué una única biblioteca `core/` en capas {#single-layered-core}

### Modelo mental {#mental-model}

En lugar de dividir la biblioteca estándar en crates separados `core`, `alloc` y `std` —donde protocolos y adaptadores idénticos deben duplicarse a través de los límites entre crates—, Verum organiza toda la biblioteca como **un único cog unificado `core/`** compilado en `runtime.vbca`. Los subconjuntos de capacidades específicos de cada objetivo se seleccionan en tiempo de compilación mediante perfiles `@cfg(runtime = ...)` en lugar de intercambiar crates de biblioteca.

### Perfiles de tiempo de ejecución (`@cfg(runtime = ...)`) {#runtime-profiles-cfg-runtime}

| Perfil | Selector `@cfg` | Configuración de runtime (`core.runtime`) | Capacidades y caso de uso objetivo |
|---|---|---|---|
| Completo | `@cfg(runtime = "full")` | `FullRuntime` | Ejecutor asíncrono con robo de trabajo (*work-stealing*), asignador de montón CBGR (referencias generacionales basadas en capacidades), hilos del sistema operativo, controlador nativo de E/S (`io_uring` / `kqueue` / `IOCP`) |
| Monohilo | `@cfg(runtime = "single_thread")` | `SingleThreadRuntime` | Bucle de eventos asíncrono monohilo para WASM y entornos con recursos restringidos |
| Sin asíncrono | `@cfg(runtime = "no_async")` | `SyncRuntime` | E/S bloqueante síncrona e hilos sin planificador asíncrono |
| Sin montón | `@cfg(runtime = "no_heap")` | `EmbeddedRuntime` | Asignadores de pila, arena y conjunto fijo (`core.runtime.stack_alloc`) sin montón dinámico |
| Embebido | `@cfg(runtime = "embedded")` | `EmbeddedRuntime` + `core.sys.embedded` + `core.sys.no_runtime` | Intrínsecos básicos mínimos, búferes circulares estáticos y manejador de pánico *bare-metal* para microcontroladores |
| Sin runtime | `@cfg(runtime = "none")` (también modo `no_runtime`) | `core.sys.no_runtime` | Resguardos síncronos (`block_on`, `spawn_sync`, `SyncChannel<T>`, `NoOpMutex<T>`) con arranque de runtime nulo |

Durante la precompilación predeterminada del archivo, `crates/verum_compiler/src/module_utils.rs` excluye los submódulos de archivo restringidos a runtimes reducidos (`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` — específicamente `core/sys/embedded.vr` y `core/sys/no_runtime.vr`) para que los resguardos de runtime reducido nunca colisionen con los tipos del runtime completo en `runtime.vbca`. Las compuertas de sistema operativo y arquitectura de destino (`@cfg(target_os = ...)`, `@cfg(target_arch = ...)`) permanecen en el grafo de módulos para que la compilación cruzada siempre vea todas las declaraciones de plataforma.

### Disciplina de preludio curado {#curated-prelude-discipline}

`core/mod.vr` impone una ley estricta de inclusión para `core.prelude`: **un nombre entra en el preludio únicamente si la gramática del lenguaje, el verificador de tipos o `@derive` exigen que esté en el ámbito en todas partes**.

- El preludio reexporta explícitamente submódulos seleccionados de `base` (`maybe`, `result`, `ordering`, `protocols`, `ops`, `error`, los protocolos principales de `iterator` y constructores de rango, `panic`, `memory`, `cell`, `primitives`, `coercion`), `Text`, los formateadores de depuración orientados al compilador (`text.format.{format_debug, format_debug_text}`) y `List`, `Map`, `Set` montados directamente desde sus submódulos definidores del Anillo `0` (`collections.{list,map,set}`).
- Las utilidades de dominio, primitivas de sincronización, funciones matemáticas y servicios estándar de `context` (`Database`, `Logger`, `Clock`, `FileSystem`) nunca se exportan de forma ambiental: el código los monta explícitamente, respetando el principio de dependencias explícitas de Verum.

---

## 2. La ley de dependencias de nueve anillos (`core/rings.toml`) {#nine-ring-dependency-law}

La estratificación de `core/` se declara como datos en `core/rings.toml`. Los anillos utilizan índices numéricos —incluidos índices fraccionarios (`0.5`, `1.5`, `5.5`)— porque la ley de dependencias solo compara el orden numérico (`ring(src) < ring(dst)`). Insertar una frontera semántica intermedia cuesta una sola sección TOML sin renumerar los anillos existentes.

```mermaid
flowchart BT
    R0["Anillo 0 · primitive (cohesivo)<br/>base, types, intrinsics, collections.{list,map,set,slice}, text.{text,char,binary64}"]
    R05["Anillo 0.5 · contract<br/>context.random, base.serde"]
    R1["Anillo 1 · platform (cohesivo)<br/>sys, mem, target, sync.atomic, intrinsics.lowlevel, simd, net.addr, base.env"]
    R15["Anillo 1.5 · byte-primitive<br/>hash, mac, random, subtle, security.{ecc,cipher,aead,kdf.hkdf,kdf.pbkdf2}"]
    R2["Anillo 2 · data<br/>collections, text, encoding, math, simd.bytes, logic, io, time, sync, net.url, sys.interrupt, configuration, id, ..."]
    R3["Anillo 3 · runtime<br/>async, concurrency, runtime, context, control, tracing, metrics, signal, sys.signal, cache, action, eval, ..."]
    R4["Anillo 4 · language-services<br/>meta, cog, proof, verify, archive, script, diagnostics"]
    R5["Anillo 5 · domain<br/>database, net, security, term, shell, cli, mesh, storage, redis, protobuf, search, compress, money, ..."]
    R55["Anillo 5.5 · integration-client<br/>security.{sigstore,tuf,oidc,secrets,transparency_log,spiffe.workload_api,x509.{crl,ocsp,verifier}}, mesh.{xds.client,k8s}"]

    R05 --> R0
    R1 --> R05
    R15 --> R1
    R2 --> R15
    R3 --> R2
    R4 --> R3
    R5 --> R4
    R55 --> R5
```

### Catálogo completo de anillos {#complete-ring-roster}

Todos los módulos y anulaciones de submódulos de la biblioteca estándar declarados en `core/rings.toml`:

| Anillo | Nombre | Cohesivo | Módulos declarados (`core/rings.toml`) | Rol arquitectónico |
|---|---|---|---|---|
| `0` | `primitive` | Sí (`inherited_budget = 40`) | `base`, `types`, `intrinsics`, `collections.list`, `collections.map`, `collections.set`, `collections.slice`, `text.text`, `text.char`, `text.binary64` | Vocabulario del lenguaje nombrado por la gramática, el verificador de tipos, `@derive` y el preludio |
| `0.5` | `contract` | No | `context.random`, `base.serde` | Contratos puros de protocolo y `context` que dependen únicamente del Anillo `0`, sin implementación de plataforma ni de E/S |
| `1` | `platform` | Sí | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` | Frontera de hardware, metadatos de destino, primitivas SIMD, llamadas al sistema (*syscalls*), asignador CBGR, ordenamiento de memoria, entorno de proceso y valores de dirección |
| `1.5` | `byte-primitive` | No | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.hkdf`, `security.kdf.pbkdf2`, `security.cipher`, `security.aead` | Cómputo puro sobre bytes: resúmenes, MAC con clave, entropía, operaciones en tiempo constante, curvas elípticas, KDF, cifradores y AEAD |
| `2` | `data` | No | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` | Contenedores, formateo, serialización, matemática algebraica, auxiliares SIMD a nivel de bytes, análisis de URL, auxiliares de interrupción, E/S síncrona, relojes de pared y monótonos, bloqueos y algoritmos sobre valores |
| `3` | `runtime` | No | `async`, `concurrency`, `runtime`, `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.distributed`, `math.random_vec`, `math.stack_model`, `theory_interop.coord`, `runtime.thread`, `runtime.pool` | Servicios de ejecución: ejecutores asíncronos, tareas, canales, supervisión estructurada, ámbitos de inyección de dependencias del sistema de contextos, vigilancia de señales, observabilidad y matemática respaldada por runtime |
| `4` | `language-services` | No | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` | Metaprogramación en tiempo de compilación, manifiestos y firma de paquetes, puentes al núcleo de pruebas, APIs de verificación, scripting embebido y diagnósticos |
| `5` | `domain` | No | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.frameworks`, `math.foundations`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` | Subsistemas completos de aplicación: clientes SQLite/Postgres/MySQL, redes HTTP/TLS/QUIC, seguridad X.509/políticas, TUI, DSL de CLI/shell y adaptadores |
| `5.5` | `integration-client` | No | `security.spiffe.workload_api`, `security.x509.crl_client`, `security.x509.ocsp_client`, `security.x509.verifier`, `security.sigstore`, `security.tuf`, `security.oidc`, `security.transparency_log`, `security.secrets`, `mesh.xds.client`, `mesh.k8s` | Clientes de integración que realizan llamadas de red y se sitúan estrictamente por encima de `net` (Anillo `5`) |

:::tip{title="La ubicación sigue la garantía, no la temática"}
Los nombres de directorio reflejan temáticas orientadas al usuario, mientras que la ubicación en anillos refleja **garantías de dependencia**. Por ejemplo, `security.cipher`, `security.aead`, `security.ecc` y `security.kdf.{hkdf,pbkdf2}` viven bajo `core/security/` porque son algoritmos criptográficos, pero se ubican en el Anillo `1.5` para que TLS y QUIC en `net` (Anillo `5`) puedan cifrar paquetes sin crear un ciclo `net <-> security`. A la inversa, `security.x509.crl_client` y `ocsp_client` realizan viajes de ida y vuelta HTTP y se sitúan en el Anillo `5.5` por encima de `net`, mientras que el análisis de certificados sin conexión permanece en el Anillo `5`.
:::

---

## 3. Anillos cohesivos, `inherited_budget` y excepciones declaradas {#cohesive-rings-and-enforcement}

### Verificación mecánica en CI {#mechanical-enforcement-in-ci}

`scripts/ci/check_core_rings.py` (invocado mediante `make check-rings`) analiza cada sentencia `mount` en `core/**/*.vr` y hace cumplir cuatro invariantes:

```bash
# Hacer cumplir la ley de anillos (salida distinta de cero ante cualquier módulo sin ubicar, arista ascendente, ciclo o exceso de presupuesto)
python3 scripts/ci/check_core_rings.py

# Imprimir el censo completo de dependencias entre módulos
python3 scripts/ci/check_core_rings.py --census
```

1. **Completitud**: todo archivo `.vr` bajo `core/` debe resolverse a un anillo mediante el prefijo declarado más largo en `core/rings.toml`. Añadir un nuevo módulo de nivel superior sin asignarle anillo hace fallar la compuerta.
2. **Prohibición de aristas ascendentes**: cualquier `mount` desde un anillo `rs` hacia un anillo `rd` con `rd > rs` falla salvo que figure explícitamente en `[exceptions]`.
3. **Aciclicidad intra-anillo**: las aristas entre dos módulos distintos del *mismo* anillo (`text -> collections`, `io -> time`) constituyen una estructura lateral válida, pero cualquier ciclo entre dos unidades ubicadas por separado en un anillo no cohesivo hace fallar la compuerta.
4. **Visibilidad total de `mount`**:
   - **Los montajes raíz (`mount core.*;` / `mount core.{...};`)** se expanden exactamente a los submódulos definidores reexportados por `core/mod.vr`, evitando que una reexportación raíz introduzca de contrabando una arista ascendente en cientos de archivos.
   - **Los montajes relativos `super.`** se resuelven contra el sistema de archivos de modo que los ascensos entre módulos (como `mount super.super.mem.allocator.{...};`) se verifican de forma idéntica a los montajes absolutos.
   - **La coincidencia de rutas sensible a mayúsculas y minúsculas** garantiza que macOS y Linux calculen exactamente las mismas aristas de módulos cuando un nombre de símbolo difiere únicamente en capitalización respecto al nombre del archivo (p. ej., `collections.List` frente a `collections/list.vr`).

### Por qué los anillos `0` y `1` son cohesivos {#why-ring-0-and-ring-1-are-cohesive}

Un anillo establece `cohesive = true` únicamente cuando sus miembros son mutuamente dependientes por necesidad matemática o de sistemas, de tal modo que cortar el ciclo obligaría a una duplicación artificial de código:

- **Anillo `0` (`primitive`)**: `Maybe.ok_or` convierte a `Result` mientras que `Result.ok` convierte de vuelta a `Maybe`; `base` e `intrinsics` dependen mutuamente entre sí; `base` usa `List`, `Map`, `Set` y `Text` en firmas esenciales mientras `collections.list` depende de `base.{coercion,memory,ordering}`.
- **Anillo `1` (`platform`)**: las operaciones atómicas bloqueantes en `sync.atomic` invocan llamadas al sistema futex del SO en `sys.{linux,darwin,windows}.thread`, mientras que `sys.windows.winsock2` requiere `AtomicInt` para proteger la inicialización de Winsock; `intrinsics.lowlevel` lee `sys.linux.auxv` para sondear capacidades de CPU mientras `sys` se apoya en intrínsecos de bajo nivel; `mem` invoca directamente llamadas al sistema de memoria virtual de `sys`.

La verificación de ciclos omite *únicamente* los anillos marcados explícitamente con `cohesive = true`. Todos los demás anillos (`0.5`, `1.5`, `2`, `3`, `4`, `5`, `5.5`) imponen un orden estricto de grafo acíclico dirigido (DAG) entre sus unidades ubicadas.

### Resolución por prefijo más largo y anulaciones estrictas de submódulos {#longest-prefix-resolution-narrow-submodule-overrides}

El anillo de un archivo se resuelve mediante el **prefijo declarado más largo** en `core/rings.toml`. Esto permite que un único directorio orientado al usuario abarque varios anillos con limpieza:

- **Anulaciones descendentes**: `collections.{list,map,set,slice}` y `text.{text,char,binary64}` descienden al Anillo `0` mientras los contenedores especializados (`deque`, `btree`, `bloom`) y las expresiones regulares o el formateo permanecen en el Anillo `2`; `sync.atomic` y `net.addr` descienden al Anillo `1` mientras los mutexes quedan en el Anillo `2` y la resolución DNS (`net.resolve`) permanece en el Anillo `5`; `net.url` desciende al Anillo `2`.
- **Anulaciones ascendentes**: `base.serde` sube al Anillo `0.5` (protocolos de serialización no utilizados por el Anillo `0`), `base.env` sube al Anillo `1` (consultas al entorno del SO), `simd.bytes`, `sys.interrupt` y los algoritmos sobre valores (`base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive`) suben al Anillo `2`, y `sys.signal` sube al Anillo `3` junto con `signal`.

Dado que la resolución por prefijo ve los módulos fachada en su propio anillo, los archivos del Anillo `0` deben importar los submódulos definidores (`mount core.collections.list.List;`) en lugar de la fachada del Anillo `2` (`mount core.collections.List;`), lo que introduciría una dependencia ascendente.

### El trinquete `inherited_budget` del anillo `0` {#the-ring-0-inheritedbudget-ratchet}

La herencia por prefijo más largo implica que un archivo nuevo creado dentro de `core/base/` o `core/intrinsics/` entra silenciosamente en el Anillo `0` salvo que reciba una anulación explícita. Para evitar la hinchazón de los cimientos sin exigir entradas repetitivas para cada archivo primitivo, `[ring.0]` declara:

```toml
[ring.0]
name = "primitive"
cohesive = true
inherited_budget = 40
```

`check_core_rings.py` contabiliza cada módulo que recae en el Anillo `0` únicamente por heredar un prefijo padre (excluyendo las entradas listadas explícitamente en `ring.0.modules`). El conteo puede bajar libremente (y el verificador sugiere reducir el presupuesto para consolidar las rebajas); superar `inherited_budget` hace fallar CI y exige ubicar el archivo nuevo en su anillo real o justificar un incremento de presupuesto en `core/rings.toml`.

### Excepciones declaradas (`[exceptions]`) {#declared-exceptions-exceptions}

Cuando mover una arista en cualquiera de los dos sentidos degradaría la arquitectura, `core/rings.toml` permite una entrada de alcance acotado bajo `[exceptions]`. Toda excepción se **imprime de forma destacada en cada ejecución del verificador** (nunca oculta) y debe documentar tanto por qué las alternativas son peores como qué cambio arquitectónico la retirará:

| Excepción declarada | Motivo | Ruta de retiro |
|---|---|---|
| `base.memory -> mem` | Las comprobaciones de referencias CBGR en el Anillo `0` necesitan `AllocationHeader`, `HEADER_SIZE` y `cbgr_alloc`/`cbgr_dealloc`, mientras que `mem` depende de llamadas al sistema `mmap` del SO en el Anillo `1`. | Separar `mem/header.vr` sin llamadas al sistema hacia el Anillo `0` y vincular la asignación directamente mediante intrínsecos CBGR (o separar la validación pura de referencias de los auxiliares de asignación). |
| `random.deterministic -> math.constants` | El muestreo normal de Box-Muller en el Anillo `1.5` requiere `PI`; subir `random.deterministic` rompe `math.{tensor,simple}` del Anillo `2`, mientras que bajar `math.constants` ensancha el Anillo `1` por un único consumidor. | Extraer los muestreadores trascendentes o proveer una constante autocontenida si el Anillo `1.5` llega a restringirse solo a PRNG uniformes. |
| `random.deterministic -> math.elementary` | Las distribuciones trascendentes (`normal_01`, `exponential`, `gamma`) requieren las funciones escalares `sqrt`, `log`, `cos`, `sin`, `exp`, `abs` y `floor`. | Emparejada con `math.constants` arriba. |

---

## 4. Archivo precompilado (`.vbca` v1.2) y metadatos (`VRMETA2` v51) {#precompiled-archive-and-metadata}

Compilar los 53 módulos de nivel superior de `core/` desde el código fuente en cada `verum check` o `verum build` añadiría una latencia prohibitiva de arranque en frío. En su lugar, Verum precompila `core/` una sola vez al construir la cadena de herramientas mediante el binario independiente `verum_stdlib_precompiler` (`crates/verum_stdlib_precompiler/src/main.rs`) e incrusta las salidas verificadas directamente en el binario del compilador.

### Canalización de compilación y política estricta de publicación {#build-pipeline-strict-publication-policy}

`verum_stdlib_precompiler` carece deliberadamente de archivo incrustado (rompiendo el ciclo huevo-gallina del arranque). Ejecutándose sobre una pila de trabajador ordinaria del SO bajo `verum_common::memory_budget::BudgetedAllocator`, `precompile_stdlib` (`crates/verum_compiler/src/precompile.rs`) ejecuta cinco etapas atómicas:

1. **Instantánea de fuentes y verificación de solicitud**: toma una instantánea de `core/` en un directorio de preparación aislado para que ediciones concurrentes en el espacio de trabajo no corrompan la compilación.
2. **Compilación VBC (Verum Bytecode) inicial**: ejecuta `CompilationPipeline::compile_core` sobre los 53 módulos de nivel superior (más el `prelude` en línea), utilizando una caché persistente opcional `.vbcm` por módulo indexada por resumen del compilador, destino, modo de validación y AST del módulo. Cualquier error de compilación aborta la publicación (`!result.errors.is_empty()` hace fallar la generación).
3. **Relectura del archivo y generación de auxiliares**: relee y valida el archivo `runtime.vbca` preparado y luego emite `runtime.core_metadata` (`VRMETA2\0` v51) y `runtime.symbol_graph` (índice preexplorado de funciones y símbolos para búsquedas rápidas diferidas en el archivo).
4. **Firma de recibo y publicación atómica**: registra un resumen de contenido BLAKE3 en el recibo de compilación, renombra atómicamente todas las salidas preparadas a su ubicación definitiva y verifica el archivo publicado frente al recibo.
5. **Incrustación en el compilador**: `crates/verum_compiler/build.rs` incrusta `runtime.vbca`, `runtime.core_metadata` y `runtime.symbol_graph` en el segmento de datos de solo lectura (`.rodata`) del ejecutable `verum`.

### Disposición en binario: `runtime.vbca` (VBCA v1.2) y `runtime.core_metadata` (`VRMETA2\0` v51) {#wire-layout-runtime-vbca-vbca-v1-2-runtime-coremetadata-vrmeta2-0-v51}

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.vbca — Archivo VBC v1.2 (crates/verum_vbc/src/archive.rs)       │
├─────────────────────────────────────────────────────────────────────────┤
│ CABECERA (32 bytes)                                                     │
│   magic: "VBCA" (4B) | version: 1.2 (2B+2B) | flags: ArchiveFlags (4B)  │
│   module_count (4B)  | index_offset (8B)    | index_size (8B)           │
├─────────────────────────────────────────────────────────────────────────┤
│ TRAMAS DE MÓDULO Y PÁGINAS COMPARTIDAS (ArchiveFlags::SHARED_BASE)      │
│   FRAME    (tag 0): VbcModule base independiente comprimido con zstd    │
│   PAGE     (tag 1): anchor_id + tabla filas + parches zstd + BLAKE3(32B)│
│                     (VBCA 1.2 añade predictor delta reversible de 8B)   │
│   FOLLOWER (tag 2): índice de página propietaria de 4B (no recursivo)   │
├─────────────────────────────────────────────────────────────────────────┤
│ ÍNDICE (en index_offset)                                                │
│   Por módulo: nombre, data_offset, data_size, content_hash, índices dep │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.core_metadata — VRMETA2\0 v51 (core_metadata_index.rs)          │
├─────────────────────────────────────────────────────────────────────────┤
│ CABECERA (64 bytes, copia cero en .rodata)                              │
│   magic: "VRMETA2\0" (8B) | version: 51 (4B LE) | flags: 0 (4B)         │
│   content_hash: [u8; 32] (legible en O(1) sin decodificar)              │
│   dir_offset (8B) | dir_comp_len (4B) | dir_uncomp_len (4B)             │
├─────────────────────────────────────────────────────────────────────────┤
│ DIRECTORIO COMPACTO (MetadataDirectory zstd, decodificado < 2 ms)       │
│   TOC de fragmentos (desplazamiento, longitudes, BLAKE3) + índices      │
│   + marcadores coerción + ctors variantes + consts públicas + contextos │
├─────────────────────────────────────────────────────────────────────────┤
│ FRAGMENTOS POR MÓDULO (tramas ModuleMetadataShard contiguas en zstd)    │
│   Verificados con BLAKE3, descompresión acotada, caché sin bloqueos     │
└─────────────────────────────────────────────────────────────────────────┘
```

Propiedades clave de eficiencia de ambos formatos:

- **Páginas compartidas de VBCA v1.2 (`crates/verum_vbc/src/archive/compact.rs`)**: múltiples módulos serializados de la biblioteca estándar comparten grandes tramos de conjuntos de constantes, descriptores de tipos y tablas correlacionadas `(FunctionId, StringId)`. Una trama `PAGE` toma prestados rangos de bytes sin cambios desde una única trama ancla `FRAME` normal (las referencias nunca son recursivas), verifica la integridad mediante una huella BLAKE3 final de 32 bytes y aplica un predictor delta reversible con paso de 8 bytes sobre largas secuencias literales correlacionadas sin necesidad de analizar tablas VBC. Una `PageCache` segura para hilos por archivo almacena en caché las bases y páginas decodificadas para que recorrer el archivo nunca descomprima dos veces la misma página.
- **Esquema `VRMETA2\0` v51 cargado bajo demanda (`crates/verum_types/src/core_metadata_index.rs`, `crates/verum_compiler/src/embedded_stdlib_metadata.rs`)**: al arrancar, abre el archivo auxiliar incrustado sin copias desde `.rodata`, lee el `content_hash` de 32 bytes en tiempo constante y decodifica **únicamente** `MetadataDirectory` (presupuesto inferior a 2 ms, cero fragmentos de módulo materializados). La verificación de tipos decodifica tramas individuales `ModuleMetadataShard` bajo demanda —verificando el resumen BLAKE3 de cada fragmento y acotando la salida zstd (techo de 32 MiB por fragmento y 16 MiB para el directorio)—, eliminando el análisis redundante de `core/` en cada invocación del compilador.

---

## 5. Límites de subárboles de plataforma y tiempo de ejecución {#platform-and-runtime-boundaries}

Las interfaces de sistema operativo específicas de plataforma, los intrínsecos `@llvm_only` específicos de arquitectura y los resguardos de runtime reducido quedan aislados tras compuertas de módulo `@cfg` explícitas para que los anillos superiores portables nunca filtren dependencias específicas de SO:

| Subárbol | Compuerta `@cfg` | Responsabilidad de frontera |
|---|---|---|
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Vigilancia asíncrona de señales perteneciente al proceso respaldada por `core.sys.{linux,darwin}.signal_watch` |
| `core.sys.linux` | `@cfg(target_os = "linux")` | ABI de kernel directa mediante `syscall` / `svc #0`, `io_uring`, `epoll`, `inotify`, `auxv`, futex |
| `core.sys.darwin` | `@cfg(target_os = "macos")` | ABI soportada de `libSystem.B.dylib`, `kqueue`, `errno` de Darwin, hilos Mach / `ulock` |
| `core.sys.windows` | `@cfg(target_os = "windows")` | `kernel32.dll` + `ntdll.dll` + Winsock2, IOCP, primitivas de sincronización de Windows |
| `core.sys.embedded` | `@cfg(runtime = "embedded")` | Asignador de pila *bare-metal*, búfer circular estático, manejador de pánico abortar/detener |
| `core.sys.no_runtime` | `@cfg(runtime = "none")` y `@cfg(runtime = "embedded")` | Resguardos síncronos sin runtime (`block_on`, `spawn_sync`, `SyncChannel<T>`, `NoOpMutex<T>`) |
| `core.intrinsics.lowlevel.x86_64` | `@cfg(target_arch = "x86_64")` | SSE / AVX / AVX-512, CPUID, MSR, E/S por puertos, registros privilegiados (`@llvm_only`) |
| `core.intrinsics.lowlevel.aarch64` | `@cfg(target_arch = "aarch64")` | NEON / SVE, registros de sistema, barreras de memoria, operaciones de caché (`@llvm_only`) |
| `core.term.raw.termios` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Modo de terminal sin procesar POSIX `termios` (`[Byte; 72]` Darwin LP64 / `[Byte; 36]` Linux `TCGETS`) |
| `core.term.raw.wincon` | `@cfg(target_os = "windows")` | Modos de entrada/salida de la API de consola de Windows y esperas sobre manejadores |
| `core.runtime.task_queue` | `@cfg(any(runtime = "full", runtime = "single_thread"))` | Colas compartidas de tareas locales / con robo de trabajo para ejecutores asíncronos |

Las fachadas portables se sitúan directamente por encima de estos subárboles con compuerta para que los llamadores seleccionen capacidades de hardware o SO mediante una única API uniforme:

```verum
// Patrón utilizado en core/intrinsics/lowlevel/mod.vr y core/term/raw/mod.vr:
// los subárboles de plataforma tienen compuerta @cfg, mientras que los puntos de entrada portables despachan con limpieza.
@cfg(target_arch = "x86_64")
public module x86_64;

@cfg(target_arch = "aarch64")
public module aarch64;

public fn preferred_simd_bits() -> Int {
    @cfg(target_arch = "x86_64") {
        return 256;
    }
    128
}
```

Obsérvese que `core.runtime.stack_alloc` (asignadores de pila, arena y conjunto fijo) deliberadamente **no** tiene compuerta `@cfg`: sus asignadores de búfer fijo no conllevan dependencias del SO y siguen siendo igualmente utilizables en ámbitos de latencia determinista bajo el perfil de runtime `full`, así como en destinos `no_heap` y `embedded`.

---

## Véase también {#see-also}

- [Descripción general de la biblioteca estándar](/es/docs/stdlib/overview) — directorio de módulos orientado al usuario, hoja de referencia de tipos semánticos y convenciones de nomenclatura.
- [Convención de estado de módulos de stdlib](/es/docs/stdlib/status-convention) — etiquetas de conformidad (`complete`, `stable`, `partial`, `regression-only`, `undocumented`, `unverified`) y reglas de evidencia de auditoría.
- [Contratos de intrínsecos, copia de valores y ABI](/es/docs/architecture/intrinsic-and-abi-contracts) — despacho de intrínsecos VBC, referencias devueltas, copia de valores, búferes de bytes FFI y reducción específica por *target triple*.
- [Arquitectura sin libc](/es/docs/architecture/no-libc-architecture) — fronteras estrictas de plataforma para binarios AOT generados e inspección de artefactos.
- [Bytecode VBC](/es/docs/architecture/vbc-bytecode) — familias de códigos de operación VBC y codificación de instrucciones.
- [Sistema de módulos](/es/docs/architecture/module-system) — resolución de `mount`, modificadores de visibilidad y estructura de cogs.
