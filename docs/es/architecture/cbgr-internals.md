---
sidebar_position: 5
title: Aspectos internos de CBGR
description: "Documentación de Verum: Aspectos internos de CBGR."
locale: "es"
canonicalId: "architecture/cbgr-internals"
canonicalSha256: "57fbb3b370d8b80d"
slug: "/es/docs/architecture/cbgr-internals"
---

# Aspectos internos de CBGR {#cbgr-internals}

Esta página cubre la disposición en tiempo de ejecución, la secuencia de validación y los análisis de promoción en tiempo de compilación detrás de las referencias generacionales basadas en capacidades (CBGR). Para el modelo orientado al usuario, véase [Lenguaje → CBGR](/es/docs/language/cbgr).

## Inicio rápido {#quick-start}

Pasa un préstamo compartido gestionado (`&SlotCounter`) y un préstamo mutable (`&mut SlotCounter`) entre límites de función para observar directamente la semántica de referencias CBGR:

```verum
/// Managed CBGR reference (`&T`) and mutable borrow (`&mut T`) checked across function boundaries.
type SlotCounter is { value: Int };

fn read_count(c: &SlotCounter) -> Int {
    c.value
}

fn bump(c: &mut SlotCounter, delta: Int) {
    c.value = c.value + delta;
}

fn main() {
    let mut c = SlotCounter { value: 10 };
    bump(&mut c, 5);
    assert_eq(read_count(&c), 15);
    print(f"cbgr counter value={read_count(&c)}");
}
```

## Estructuras de datos {#data-structures}

### AllocationHeader {#allocationheader}

32 bytes, antepuestos inmediatamente antes de cada carga útil del montículo rastreada por CBGR, alineados a 32 bytes (**media línea de caché de 64 bytes** en x86_64 y aarch64). Tanto el intérprete de Nivel 0 como el tiempo de ejecución AOT de Nivel 1 comparten esta única disposición canónica, declarada en `core/mem/header.vr` y fijada por las constantes de desplazamiento `ALLOCATION_HEADER_*` en `crates/verum_common/src/layout.rs`.

```verum
// core/mem/header.vr
@repr(C, align(32))
public type AllocationHeader is {
    size: UInt32,            // Desplazamiento  0 (4 B) — tamaño de la carga útil en bytes (excluyendo la cabecera)
    alignment: UInt16,       // Desplazamiento  4 (2 B) — alineación solicitada por el usuario (validada ≤ 4096)
    base_offset: UInt16,     // Desplazamiento  6 (2 B) — dirección de cabecera − base de malloc (holgura inicial)
    generation: UInt32,      // Desplazamiento  8 (4 B) — contador de generación CBGR (atómico)
    epoch_and_caps: UInt32,  // Desplazamiento 12 (4 B) — empaquetado: época (16 bits bajos) + capacidades (16 bits altos)
    type_id: UInt32,         // Desplazamiento 16 (4 B) — identificador de tipo en tiempo de ejecución
    flags: UInt32,           // Desplazamiento 20 (4 B) — banderas de estado de asignación
    ref_count: UInt32,       // Desplazamiento 24 (4 B) — contador de referencias atómico (comienza en 1)
    total: UInt32,           // Desplazamiento 28 (4 B) — extensión completa de malloc (holgura inicial + 32 + tamaño de usuario)
};
```

`generation` (desplazamiento 8) y `epoch_and_caps` (desplazamiento 12) se encuentran adyacentes en un límite de 8 bytes para que `load_generation_epoch_combined()` pueda leer ambos en una única carga atómica `Acquire` de 64 bits en la ruta rápida. La desasignación y la revocación actualizan la cabecera con ordenamiento `Release`/`AcqRel` para garantizar la visibilidad del lector sin una barrera completa adicional.

### ThinRef\<T\> {#thinref}

16 bytes (cabe en dos registros de 64 bits). Se utiliza para tipos `T` con tamaño conocido en Nivel 0 (`&T`) y Nivel 1 (`&checked T`); Nivel 2 (`&unsafe T`) se reduce a un puntero sin procesar de 8 bytes.

```verum
// core/mem/thin_ref.vr
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,          // Desplazamiento  0 (8 B) — puntero a la carga útil del usuario (cabecera en ptr - 32)
    generation: UInt32,      // Desplazamiento  8 (4 B) — contador de generación esperado
    epoch_and_caps: UInt32,  // Desplazamiento 12 (4 B) — capacidades (bits 0–15) + época (bits 16–31)
};
```

### FatRef\<T\> {#fatref}

32 bytes (media línea de caché de 64 bytes). Se utiliza cuando `T` no tiene tamaño estático (porciones o `slices`, objetos de protocolo `dyn`) o para vistas de subporciones que transportan un desplazamiento en bytes desde la asignación base.

```verum
// core/mem/fat_ref.vr
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,         // Desplazamiento  0 (8 B) — puntero a la carga útil del usuario
    generation: UInt32,        // Desplazamiento  8 (4 B) — contador de generación esperado
    epoch_and_caps: UInt32,    // Desplazamiento 12 (4 B) — capacidades (bits 0–15) + época (bits 16–31)
    metadata: Int,             // Desplazamiento 16 (8 B) — longitud de la porción o puntero a vtable dyn
    offset_from_base: UInt32,  // Desplazamiento 24 (4 B) — desplazamiento en bytes desde la asignación base (para subporciones)
    reserved: UInt32,          // Desplazamiento 28 (4 B) — formato de almacenamiento de porción (0 = ranuras de valor, 1/2/4/8 = enteros empaquetados, 0x84/0x88 = flotantes empaquetados)
};
```

## Secuencia de comprobación {#check-sequence}

Debido a que la carga útil del usuario comienza 32 bytes después de `AllocationHeader` (`HEADER_SIZE = 32`) y `generation` se encuentra en el desplazamiento `+8` dentro de la cabecera, `header.generation` reside en **`user_ptr - 24`** (`-32 + 8`).

```verum
// Comprobación conceptual en ruta rápida coincidente con core/mem/header.vr
unsafe fn validate_thin_ref<T>(r: ThinRef<T>) -> &unsafe T {
    let header = AllocationHeader.from_user_ptr(r.ptr as &unsafe Byte);
    if header.load_generation() != r.generation {
        panic("use-after-free detected: CBGR generation mismatch");
    }
    r.ptr
}
```

En x86_64, la ruta rápida de comprobación de generación se reduce a:

```asm
    mov    rax, [rdi]                 ; cargar r.ptr (carga útil de usuario, 32 bytes después de AllocationHeader)
    mov    ecx, [rax - 24]            ; cargar header.generation (desplazamiento +8 dentro de la cabecera de 32 bytes)
    cmp    ecx, [rdi + 8]             ; comparar contra r.generation
    jne    .uaf_handler
    ret
```

La ruta rápida de validación CBGR apunta a un **presupuesto de diseño `< 15 ns`** por desreferencia de Nivel 0 (y `0 ns` de sobrecarga de comprobación para Nivel 1 `&checked T` y Nivel 2 `&unsafe T` bajo AOT).

## Asignador {#allocator}

La capa de memoria de la biblioteca estándar (`core/mem/segment.vr`, `core/mem/size_class.vr`, `core/mem/allocator.vr`) sigue un diseño de montículo segmentado estilo Mimalloc:

- **Segmento** (`MemSegment`): región de memoria virtual de 32 MiB dividida en porciones de 64 KiB, confirmadas de forma diferida.
- **Página**: página slab de 64 KiB dentro de un segmento; cada página atiende una clase de tamaño.
- **Clases de tamaño** (`core/mem/size_class.vr`): 73 contenedores (`BIN_COUNT = 73`) espaciados a intervalos de ~12.5 % desde 8 bytes hasta 5 MiB, con el contenedor 73 manejando asignaciones directas enormes.
- **Montículo local por hilo** (`AllocatorLocalHeap`): caché local al hilo para asignación en ruta rápida sin bloqueos y vaciado de liberaciones remotas.

Al liberar un objeto:
1. Revoca atómicamente `header.generation` (incrementándolo y manejando el desbordamiento mediante avance de época).
2. Coordina el retiro mediante `core/mem/hazard.vr`:
   - `Heap<T>.drop` comprueba el predicado de ruta rápida `hazard_domain_active()` (`TABLE != 0`). Cuando ningún hilo ha publicado un puntero de riesgo, ejecuta directamente `@intrinsic("heap_slot_drop", self.ptr)` y `cbgr_dealloc`; cuando el dominio está activo, delega en `retire_cbgr_with_drop(ptr, drop_fn)`, que revoca primero la generación (`cbgr_invalidate`, `SeqCst`) y difiere tanto la destrucción de la carga útil como la desasignación física mientras alguna guarda activa `HazardGuard` / `ThinRefGuard<T>` proteja `ptr`.
   - `cbgr_dealloc` se enruta a través de `retire_cbgr_raw(ptr)`, que toma la ruta rápida directamente hacia `cbgr_deallocate` cuando ningún dominio de riesgo está activo, y en caso contrario revoca la generación (`cbgr_invalidate`) y difiere la desasignación física mientras `ptr` esté protegido.
   - Si la asignación de un `RetiredNode` falla por falta de memoria (OOM) mientras `ptr` está protegido, tanto `retire_cbgr_raw` como `retire_cbgr_with_drop` mantienen la asignación revocada y sin liberar en lugar de desenrollar desde `Drop` o liberar un bloque protegido.

El dominio de riesgo a nivel de proceso (`GLOBAL_HAZARD_DOMAIN` / `HazardDomain`) mantiene hasta `MAX_THREADS = 256` filas por hilo alineadas a línea de caché con `HAZARD_POINTERS_PER_THREAD = 8` ranuras atómicas de puntero cada una, además de una lista de retiro libre de bloqueos escaneada por lotes al alcanzar `RETIRED_THRESHOLD = 64` (o bajo demanda mediante `force_reclaim_all()` y `cleanup_thread_hazards()`). Un lector puede publicar explícitamente una asignación CBGR mediante `acquire_hazard`, volver a comprobar su origen y retener el `HazardGuard` `affine` (`ptr`, `is_protecting`, `release`, `release_in_place`, `Drop`) hasta el acceso final; un propietario que retira una asignación de la publicación compartida la pasa a `retire_hazard(ptr, size)`. Los lectores con guarda y el propietario que retira deben participar en este protocolo.

La desreferenciación comprobada mediante `ThinRef<T>.try_deref` y `deref_thin` publica un puntero de riesgo `SeqCst` antes de ejecutar la validación completa de generación y época en todos los niveles de ejecución (incluido AOT) y devuelve una guarda `affine` acotada al ámbito `ThinRefGuard<T>` (`Deref<Target = T>`, `as_ref`, `as_ptr`, `release` y `Drop`). Al descartar `ThinRefGuard<T>`, se invoca `HazardGuard.release_in_place()`, que limpia la ranura de riesgo (`SeqCst`) y ejecuta `force_reclaim_all()` siempre que `RETIRED_COUNT != 0`, de modo que la destrucción diferida de la carga útil y la liberación física se reclaman determinísticamente cuando se libera la última guarda protectora, mientras los préstamos derivados permanecen vinculados estáticamente al ámbito de la guarda.

## Desbordamiento de generación {#generation-wraparound}

Las generaciones son de 32 bits (`GEN_INITIAL = 1` hasta `GEN_MAX = 0xFFFF_FFFE`, reservando `0` para `GEN_UNALLOCATED`), lo que puede desbordarse tras ~4.29 mil millones de asignaciones en la misma ranura.

**Solución**: épocas de 16 bits (`UInt16`), almacenadas en los 16 bits inferiores de `AllocationHeader.epoch_and_caps` (desplazamiento 12) y reflejadas en los 16 bits superiores de `ThinRef.epoch_and_caps` / `FatRef.epoch_and_caps`. Cuando `AllocationHeader.increment_generation` alcanza `GEN_MAX`:

1. Incrementa atómicamente la época de 16 bits mediante un bucle CAS sobre `epoch_and_caps` (preservando la máscara de capacidades de los 16 bits superiores y entrando en pánico ante un desbordamiento de `UInt16` en `0xFFFF` en lugar de envolverse silenciosamente y crear alias ABA).
2. Restablece `generation` a `GEN_INITIAL` mediante CAS.
3. Notifica al gestor global de épocas (`core.mem.epoch.notify_generation_wraparound` en `core/mem/epoch.vr`).

Cualquier referencia obsoleta que porte la época anterior falla la validación en su siguiente desreferencia incluso si el contador de generación de 32 bits vuelve a alcanzar el mismo valor.

## Bits de capacidad {#capability-bits}

Los 8 bits bajos del campo `capabilities` de 16 bits (16 bits superiores de `AllocationHeader.epoch_and_caps`, 16 bits inferiores de `ThinRef.epoch_and_caps` / `FatRef.epoch_and_caps`) codifican un conjunto de capacidades de memoria monotónicamente atenuado (`MemCapability` en `core/mem/capability.vr`):

| Bit | Nombre | Significado |
|-----|--------|-------------|
| 0 | `CAP_READ` | lecturas permitidas (siempre activo en una referencia viva) |
| 1 | `CAP_WRITE` | escrituras permitidas |
| 2 | `CAP_EXECUTE` | el destino es invocable (punteros a función) |
| 3 | `CAP_DELEGATE` | la referencia puede crear subreferencias |
| 4 | `CAP_REVOKE` | el titular puede revocar copias pendientes |
| 5 | `CAP_BORROWED` | es un préstamo, no un propietario |
| 6 | `CAP_MUTABLE` | semántica `&mut` (acceso exclusivo) |
| 7 | `CAP_NO_ESCAPE` | indicio de optimización: no puede escapar de la función |

**Atenuación monotónica**: las capacidades solo pueden *eliminarse* a medida que una referencia se pasa de un lado a otro — una transformación `Database.readonly()` borra `CAP_WRITE` una vez y el resultado nunca puede recuperarla. El compilador hace cumplir esto en cada punto de conversión, y la atenuación de cabecera en tiempo de ejecución (`AllocationHeader.attenuate_capabilities`) aplica una máscara atómica `fetch_and` para que hilos concurrentes no puedan restaurar bits eliminados.

Un despacho protegido contra escritura comprueba el bit requerido:

```verum
assert(has_capability(caps, CAP_WRITE));
```

La comprobación se reduce a un único AND bit a bit y un salto condicional.

## Conjunto de análisis en tiempo de compilación {#compile-time-analysis-suite}

Las decisiones de nivel que permiten al compilador emitir `&checked T` en lugar del `&T` predeterminado de Nivel 0 provienen de una batería de análisis en `verum_cbgr`:

| Módulo | Rol |
|--------|-----|
| `tier_analysis.rs`          | API unificada — compone los resultados siguientes en decisiones de nivel por referencia |
| `escape_analysis.rs`        | flujo de datos hacia adelante; cuatro estados: `NoEscape`, `MayEscape`, `Escapes`, `Unknown` |
| `escape_categories.rs`      | refina `Escapes` con datos de procedencia para decisiones SBGL |
| `ownership_analysis.rs`     | rastrea movimiento/préstamo/consumo por referencia |
| `concurrency_analysis.rs`   | detección de carreras de datos guiada por `Send`/`Sync` |
| `lifetime_analysis.rs`      | comprobación clásica de préstamos |
| `nll_analysis.rs`           | tiempos de vida no léxicos (inferencia de regiones de grano fino) |
| `polonius_analysis.rs`      | seguimiento de origen estilo Polonius para casos difíciles |
| `dominance_analysis.rs`     | promoción basada en dominadores |
| `points_to_analysis.rs`     | grafo de apuntado estilo Andersen |
| `smt_alias_verification.rs` | pruebas de alias respaldadas por SMT cuando los demás análisis no son concluyentes |

La canalización recorre las referencias a través de cada análisis, produciendo un `TierAnalysisResult` que registra decisiones por `RefId` junto con estadísticas usadas para el informe de distribución de niveles del optimizador.

### Regla de promoción {#promotion-rule}

Solo las referencias clasificadas como `NoEscape` son elegibles para la promoción SBGL (respaldada en pila y sin generación). `MayEscape` y `Escapes` permanecen en Nivel 0. Cuando los análisis puramente sintácticos no son concluyentes, `smt_alias_verification.rs` consulta al solucionador SMT si dos referencias pueden ser alias — cualquier resultado por debajo de una prueba de no aliasing recae en Nivel 0.

## Presupuestos de latencia {#latency-budgets}

CBGR está diseñado en torno a presupuestos estrictos de latencia y memoria orientados al usuario:

| Operación | Presupuesto de diseño | Notas |
|-----------|-----------------------|-------|
| Comprobación de desreferencia Nivel 0 `&T` | `< 15 ns` | Única secuencia carga-comparación-salto contra `header.generation` en `[ptr - 24]` (o carga combinada de 64 bits de `generation` + `epoch_and_caps`). |
| Desreferencia Nivel 1 `&checked T` | `0 ns` de sobrecarga de comprobación | Carga directa tras la promoción por análisis de escape y dominancia en tiempo de compilación. |
| Desreferencia Nivel 2 `&unsafe T` | `0 ns` de sobrecarga de comprobación | Carga directa de puntero sin procesar de 8 bytes dentro de `unsafe`. |
| Sobrecarga de memoria | objetivo `< 5%` | `AllocationHeader` de 32 bytes (media línea de caché) + `ThinRef<T>` de 16 bytes. |
| Ruta rápida de asignación / liberación | Sin bloqueos por hilo | Atendida desde páginas de 64 KiB de `AllocatorLocalHeap` con incremento atómico de `generation` al liberar. |

## Códigos de operación de nivel en VBC {#vbc-tier-opcodes}

Cada nivel es una instrucción VBC distinta, de modo que la decisión de nivel es visible hasta el código de bytes — tanto el intérprete de Nivel 0 como la canalización de reducción AOT de Nivel 1 leen los mismos códigos de operación:

| Código de operación | Mnemónico | Significado |
|---------------------|-----------|-------------|
| 0x70 | `Ref`           | Préstamo inmutable de Nivel 0 |
| 0x71 | `RefMut`        | Préstamo mutable de Nivel 0 |
| 0x72 | `Deref`         | Desreferencia con validación CBGR |
| 0x73 | `DerefMut`      | Desreferencia mutable con validación |
| 0x74 | `ChkRef`        | Comprobación explícita de validación (guarda) |
| 0x75 | `RefChecked`    | Nivel 1 — probado seguro por el compilador, `0 ns` de sobrecarga de comprobación en AOT |
| 0x76 | `RefUnsafe`     | Nivel 2 — inseguro, `0 ns` de sobrecarga de comprobación en AOT |
| 0x77 | `DropRef`       | Liberación de una referencia (solo contabilidad) |
| 0x7A | `RefLocal`      | Referencia escalar tipada local a la pila (dirección `alloca` en AOT) |
| 0x7B | `RefObj`        | Referencia tipada a objeto en montículo (paso directo de puntero en AOT) |
| 0x7C | `RefCheckedMut` | Referencia mutable de Nivel 1 |
| 0x7D | `RefUnsafeMut`  | Referencia mutable de Nivel 2 |


### Comportamiento de los niveles entre modos de ejecución {#tier-behaviour-across-execution-modes}

| Modo                | Desreferencia Nivel 0 | Desreferencia Nivel 1 | Desreferencia Nivel 2 |
|---------------------|-----------------------|-----------------------|-----------------------|
| Intérprete Nivel 0  | comprobación completa | comprobación completa (seguridad primero) | comprobación completa (seguridad primero) |
| AOT Nivel 1 (LLVM, depuración)   | comprobación completa | carga directa | carga directa |
| AOT Nivel 1 (LLVM, lanzamiento) | comprobación completa, elidida donde el análisis de escape demuestra seguridad | carga directa | carga directa |

El intérprete valida intencionalmente *cada* desreferencia sin importar el nivel — es el ejecutor seguro por defecto. Nivel 1 y Nivel 2 proporcionan su beneficio de elisión de comprobación de `0 ns` bajo LLVM AOT de Nivel 1, donde la comprobación se demuestra estáticamente como innecesaria. La ejecución en producción utiliza estos dos niveles (intérprete VBC de Nivel 0 y LLVM AOT de Nivel 1, con MLIR AOT para kernels de GPU); existen puntos de entrada JIT experimentales en `verum_compiler` y `verum_codegen::mlir::jit` para desarrollo interactivo más que como un nivel de producción.

### Reducción a MLIR {#mlir-lowering}

El dialecto MLIR `verum` refleja las operaciones CBGR de VBC (`crates/verum_codegen/src/mlir/dialect/cbgr.rs`):

```
verum.cbgr_alloc         / verum.cbgr_realloc
verum.cbgr_check         / verum.cbgr_get_gen     / verum.cbgr_inc_gen
verum.cbgr_deref         / verum.cbgr_deref_unchecked
verum.cbgr_store         / verum.cbgr_drop
verum.cbgr_borrow_scope  / verum.cbgr_borrow_yield
verum.cbgr_promote       / verum.cbgr_demote      / verum.cbgr_escape_annotate
```

En la reducción a LLVM (`crates/verum_codegen/src/llvm/vbc_lowering.rs`), cada
`verum_vbc::types::CbgrTier` se asigna al `RefTier` correspondiente:

- `CbgrTier::Tier0` (`RefTier::Tier0`) — referencia gestionada; emite validación
  completa contra el contrato de cabecera de `core/mem`.
- `CbgrTier::Tier1` (`RefTier::Tier1`) — `&checked T` probado por el compilador;
  se reduce a una carga directa sin comprobación de generación.
- `CbgrTier::Tier2` (`RefTier::Tier2`) — `&unsafe T` probado por el programador;
  se reduce a una carga sin procesar sin comprobación.

## Hilos y concurrencia {#threads-and-concurrency}

CBGR está diseñado para operar sin bloqueos en la ruta rápida:

- El montículo local por hilo evita la contención.
- Las generaciones son cargas atómicas (no se necesitan barreras en TSO de x86_64).
- Los punteros de peligro (`core/mem/hazard.vr`) protegen a los lectores concurrentes frente a la recuperación prematura.

En arquitecturas de ordenamiento débil (aarch64), el ordenamiento `Acquire` en la desreferencia y `Release`/`AcqRel` en la liberación y revocación proporcionan la visibilidad requerida entre hilos.

## Parámetros de configuración de análisis {#analysis-configuration-knobs}

CBGR ofrece una superficie de configuración uniforme en cada pasada de análisis estático. **Cada puerta listada a continuación es respetada por el código consumidor** y fijada por una prueba unitaria dentro del módulo analizador correspondiente — el contrato orientado al usuario es «establece el campo, observa la diferencia».

Las configuraciones comparten una forma uniforme:

* Cada `*Config` porta valores predeterminados adecuados para producción.
* Donde la misma configuración tiene múltiples posturas (agresiva vs conservadora vs deshabilitada), los constructores de fábrica las exponen.
* Donde existe una estructura de resultado, esta refleja los booleanos de configuración mediante accesores `*()` para que los constructores de diagnósticos nunca necesiten volver a leer el estado interno del analizador.
* Los campos de umbral estilo `min_confidence` filtran cada clase de advertencia de manera idéntica (una pasada de filtro por detector, aplicada centralmente).
* Los campos de límite `max_*` con valor predeterminado `0` significan «ilimitado»; cualquier valor positivo acota el costo del análisis al precio de omitir potencialmente entradas en la cola truncada (documentado en línea en el código fuente del analizador).

### `LifetimeAnalysisConfig` {#lifetimeanalysisconfig}

| Campo                  | Predeterminado | Qué controla                                          |
|------------------------|----------------|-------------------------------------------------------|
| `infer_lifetimes`      | `true`         | Fase 1 (creación de tiempo de vida por referencia). Cuando es `false`, el analizador omite la Fase 1 por completo; las fases posteriores ven un mapa `ref_lifetimes` vacío. Usado por integradores que importan identificadores de tiempo de vida desde una IR previa. |
| `check_outlives`       | `true`         | Fase 4 (resolución de restricciones). Cuando es `false`, el vector de restricciones sigue exponiéndose (los invocadores que ejecutan su propio solucionador lo consumen), pero `violations` permanece vacío y `stats.constraints_solved == 0`. |
| `detailed_diagnostics` | `true`         | Expuesto mediante `LifetimeAnalysisResult.detailed_diagnostics()`. Los constructores de diagnósticos lo consultan para elegir entre representación detallada (detalle de rango / región / cadena) y compacta (resumen en una línea). |
| `max_iterations`       | `1000`         | Límite superior para el bucle de punto fijo de vivacidad. Evita que CFG patológicos consuman tiempo de análisis ilimitado. |

### `NllConfig` {#nllconfig}

| Campo                  | Predeterminado | Qué controla                                          |
|------------------------|----------------|-------------------------------------------------------|
| `two_phase_borrows`    | `true`         | Expuesto mediante `NllAnalysisResult.two_phase_borrows_enabled()`. Los constructores de diagnósticos lo consultan al explicar el rechazo de un préstamo en una fase — cuando es `false`, el mensaje puede sugerir habilitar dos fases como solución; cuando es `true`, el rechazo es estructural. |
| `polonius_mode`        | `false`        | Expuesto mediante `NllAnalysisResult.polonius_mode()`. Etiqueta el resultado para su consumo posterior por el seguimiento de origen de Polonius. |
| `max_iterations`       | `1000`         | Límite superior tanto para el bucle de punto fijo de vivacidad como para el del solucionador de restricciones. |
| `detailed_diagnostics` | `true`         | Expuesto mediante `NllAnalysisResult.detailed_diagnostics()` para representación detallada frente a compacta. |

### `OwnershipAnalysisConfig` {#ownershipanalysisconfig}

| Campo                | Predeterminado  | Qué controla                                       |
|----------------------|-----------------|----------------------------------------------------|
| `track_stack`        | `false`         | Cuando es `false`, las asignaciones `AllocationKind::Stack` se descartan del análisis (el tiempo de vida de la pila es estructural, no de estilo montículo). |
| `track_temporaries`  | `false`         | Mismo comportamiento que `track_stack` para `AllocationKind::Temporary` (asignaciones de resultados de expresiones). Los integradores que necesiten rastrearlas las habilitan explícitamente. |
| `detect_leaks`       | `true`          | Pasada de detección de fugas. Cuando es `false`, la lista de advertencias de fuga queda vacía sin importar el estado del análisis. |
| `min_confidence`     | `0.5`           | Filtra toda clase de advertencia (doble liberación, uso tras liberación, fuga) cuya `confidence` esté por debajo del umbral. |
| `max_blocks`         | `0` (ilimitado) | Limita el recorrido de bloques del CFG en `extract_allocation_sites`. Compromiso: costo de análisis acotado al precio de omitir potencialmente asignaciones en la cola truncada. |

### `PoloniusConfig` {#poloniusconfig}

| Campo                  | Predeterminado | Qué controla                                          |
|------------------------|----------------|-------------------------------------------------------|
| `max_iterations`       | `1000`         | Límite superior para el bucle de punto fijo estilo Datalog en `compute_output_facts`. |
| `location_sensitive`   | `true`         | Expuesto mediante `PoloniusAnalysisResult.is_location_sensitive()`. Los constructores de diagnósticos lo consultan al explicar el rechazo de un préstamo — cuando es `false`, el mensaje puede sugerir habilitar el análisis sensible a la ubicación como solución; cuando es `true`, el rechazo es estructural. |
| `check_moves`          | `true`         | Expuesto mediante `PoloniusAnalysisResult.check_moves_enabled()`. Los consumidores posteriores que envuelven el analizador con integración de `MoveTracker` comprueban esta bandera antes de consultar el rastreador — `false` suprime la clase de error de movimiento de la superficie de diagnóstico. |

### `EscapeAnalysisConfig` {#escapeanalysisconfig}

| Campo                    | Predeterminado | Qué controla                                          |
|--------------------------|----------------|-------------------------------------------------------|
| `enable_interprocedural` | `true`         | Análisis de escape entre funciones. Deshabilitarlo recurre a resultados conservadores por función. |
| `max_iterations`         | `100`          | Límite superior para el bucle de punto fijo interprocedimental. |

### `AbstractionConfig` (abstracción de predicados sensible al camino) {#abstractionconfig-path-sensitive-predicate-abstraction}

| Campo                  | Predeterminado | Qué controla                                          |
|------------------------|----------------|-------------------------------------------------------|
| `max_abstraction_level`| `4`            | Limita el nivel de abstracción solicitado por `abstract_predicate`. Más alto → más agresivo (menos preciso). |
| `path_threshold`       | `50`           | `merge_similar_paths` omite trabajo cuando el recuento de caminos está por debajo de este valor. |
| Puerta de equivalencia SMT | `true`         | Habilita la comprobación de equivalencia de predicados respaldada por SMT. Cuando es `false`, el fusionador devuelve la respuesta conservadora «no demostrablemente equivalente» sin invocar la capa SMT (el contador de estadísticas igualmente se incrementa). |
| `use_subsumption`      | `true`         | Controla simétricamente las comprobaciones de subsunción de predicados respaldadas por SMT. Expuesto mediante `subsumption_enabled()`. |
| `use_widening`         | `true`         | Interruptor principal sobre `abstract_level3`. Cuando es `false`, el nivel 3 recae en nivel 2 (sin ensanchamiento) — preserva precisión a costa de una convergencia más lenta en bucles profundamente anidados. Expuesto mediante `widening_enabled()`. |
| `widening_threshold`   | `3`            | Cuando el ensanchamiento está habilitado: ensancha tras este número de iteraciones sobre el mismo hash de predicado. |
| `max_cache_size`       | `10000`        | Limita las cachés de abstracción / equivalencia / subsunción para acotar el crecimiento de memoria en ejecuciones largas. |
| `incremental_merging`  | `true`         | Expuesto mediante `incremental_merging_enabled()`. Los enumeradores externos que producen listas de caminos lo consultan para decidir si pliegan los caminos en el fusionador conforme se producen (incremental) o acumulan la lista completa y fusionan una vez al final. |

### `PromotionConfig` {#promotionconfig}

| Campo                  | Predeterminado | Qué controla                                          |
|------------------------|----------------|-------------------------------------------------------|
| `enable_promotion`     | `true`         | Interruptor principal. Cuando es `false`, toda referencia cae en `KeepManagedConservative` sin importar el análisis. |
| `extra_conservative`   | `false`        | Añade las comprobaciones de seguridad de cruce async/await + ruta de excepción al veredicto de promoción. `aggressive()` lo desactiva; `conservative()` lo activa. |
| `allow_heap_promotion` | `false`        | Cuando es `false` (predeterminado), una referencia con `is_stack_allocated == false` recae en `KeepManagedConservative` incluso cuando el análisis de dominancia + escape lo aprueba. El valor predeterminado seguro — las promociones con raíz en montículo requieren un análisis de vivacidad adicional que el analizador no ha producido para esa referencia. `PromotionConfig::aggressive()` lo cambia a `true`. |
| `confidence_threshold` | `0.95`         | Umbral de confianza informativo registrado en la configuración de promoción. |

Constructores de conveniencia:

| Constructor      | Efecto |
|------------------|--------|
| `default()`      | Habilitado con el valor predeterminado seguro de montículo (sin promoción en montículo). |
| `aggressive()`   | Habilitado, permite promoción en montículo, umbral de confianza más bajo (0.80). |
| `conservative()` | Habilitado con `extra_conservative` activo y un umbral de confianza estricto (0.99). |
| `disabled()`     | Interruptor principal apagado — toda referencia permanece gestionada. |

### `ConcurrencyAnalysisConfig` {#concurrencyanalysisconfig}

| Campo                | Predeterminado  | Qué controla                                         |
|----------------------|-----------------|------------------------------------------------------|
| `detect_data_races`  | `true`          | Pasada de detección de carreras. `false` devuelve una lista vacía de advertencias de carreras de datos. |
| `detect_deadlocks`   | `true`          | Detección de ciclos de bloqueo. `false` devuelve una lista vacía de advertencias de interbloqueo. |
| `check_thread_safety`| `true`          | Escaneo de superficie Send/Sync. |
| `min_confidence`     | `0.5`           | Filtra toda advertencia cuya `confidence` esté por debajo del umbral. |
| `max_accesses`       | `0` (ilimitado) | Limita la lista de accesos a memoria del analizador. Una vez alcanzado el límite, `extract_accesses` retorna anticipadamente. |

### `EnhancedContextConfig` (análisis sensible al contexto) {#enhancedcontextconfig-context-sensitive-analysis}

| Campo             | Predeterminado | Qué controla                                       |
|-------------------|----------------|----------------------------------------------------|
| `flow_sensitive`  | `false`        | Expuesto mediante `ContextSensitiveAnalyzer.flow_sensitive_enabled()`. Los análisis posteriores que mantienen estado por flujo lo consultan para decidir si instalar u omitir el mapa de estado de flujo. |
| `adaptive_depth`  | `false`        | Cuando es `true`, `with_config` instala un `AdaptiveDepthPolicy::new(default_depth, max_depth)` para que la ranura dependiente entre en juego. Expuesto mediante `adaptive_depth_enabled()`. |
| `compression`     | `false`        | Cuando es `true`, `with_config` instala un `ContextCompressor` nuevo si no hay ninguno configurado; los compresores personalizados preexistentes se conservan. Expuesto mediante `compression_enabled()`. |
| `default_depth`   | `3`            | Profundidad de análisis predeterminada cuando `adaptive_depth == false`. Expuesto mediante `default_depth()`. |
| `max_depth`       | `10`           | Límite superior estricto de profundidad de contexto (comprobación de seguridad). Expuesto mediante `max_depth()`. |

El constructor de conveniencia `EnhancedContextConfig::all_enabled()` cambia los tres booleanos a `true` y mantiene los valores predeterminados de profundidad (`3` / `10`). Invocar `with_config(EnhancedContextConfig::all_enabled())` sobre un `ContextSensitiveAnalyzer::new()` recién creado produce la misma forma efectiva que el constructor `with_all_enhancements()` — `depth_policy` + compresor se instalan automáticamente.

### `ParallelConfig` (análisis paralelo sensible al contexto) {#parallelconfig-context-sensitive-parallel-analysis}

| Campo            | Predeterminado | Qué controla                                          |
|------------------|----------------|-------------------------------------------------------|
| `threshold`      | `10`           | `should_parallelize` devuelve `true` solo cuando el tamaño de entrada alcanza este valor. Por debajo del umbral, `analyze_parallel` se ejecuta secuencialmente. |
| `max_threads`    | `0` (predeterminado de rayon) | Cuando es `> 0`, `analyze_parallel` instala un `rayon::ThreadPool` específico limitado a ese número de trabajadores durante la llamada. Los fallos al construir el grupo recurren al grupo global. |
| `work_stealing`  | `true`         | Postura documentada. El planificador subyacente de Rayon siempre realiza robo de trabajo; el accesor `work_stealing_enabled()` existe para diagnósticos que exponen la postura declarada. |

### `ValueTrackingConfig` (seguimiento de valores concretos para refinamiento de escape) {#valuetrackingconfig-concrete-value-tracking-for-escape-refinement}

| Campo                          | Predeterminado | Qué controla                                      |
|--------------------------------|----------------|---------------------------------------------------|
| `enable_constant_propagation`  | `true`         | Escrituras de valores concretos en `propagate_constant`, la ruta rápida de constantes dentro de `propagate_binop` y la ruta de fusión a concreto en `propagate_phi`. Cuando es `false`, no se registra estado concreto; el plegado de constantes posterior no ve nada. |
| `enable_range_analysis`        | `true`         | Rama de refinamiento de rango dentro de `propagate_binop`. Cuando es `false`, el cálculo de rango se omite por completo. |
| `enable_symbolic_execution`    | `true`         | Escrituras espejo simbólicas en `propagate_constant`, `propagate_binop` y `propagate_phi`. Cuando es `false`, no se construye ningún `SymbolicValue`. |
| `max_iterations`               | `100`          | Límite de iteraciones de la lista de trabajo en `track_concrete_values_with_config`. Acota el costo del análisis en CFG patológicos; una vez excedido, la propagación se detiene con los estados de bloque registrados hasta ese momento (resultado parcial de mejor esfuerzo). |

Las tres puertas de dominio son independientes — excluir el seguimiento de constantes mantiene activos el seguimiento simbólico y el de rangos (y viceversa) para que los invocadores puedan construir un perfil preciso de costo / precisión por análisis. La configuración se pasa al construir un `ValuePropagator` o al conducir el analizador de escape mejorado; ambos respetan la misma forma de `ValueTrackingConfig` y propagan las puertas uniformemente a través de su lista de trabajo.

### `DiagnosticsConfig` {#diagnosticsconfig}

| Campo                  | Predeterminado | Qué controla                                       |
|------------------------|----------------|----------------------------------------------------|
| `file_name`            | `<source>`     | Nombre de archivo fuente de rango usado en los diagnósticos renderizados. |
| `include_tier_reasons` | `true`         | Adjuntar el motivo de Nivel 0 (tipo de escape, estado de dominancia, etc.) como nota. |
| `confidence_threshold` | `0.7`          | Suprimir advertencias cuya confianza esté por debajo del umbral. |
| `include_help`         | `true`         | Adjuntar la sugerencia canónica de corrección automática. |
| `include_doc_urls`     | `true`         | Adjuntar la URL `verum-lang.org/errors/<code>`. |

### Pruebas de conexión (prueba de efecto) {#wire-up-tests-proof-of-effect}

Cada puerta listada arriba tiene una prueba unitaria correspondiente dentro de su módulo analizador que afirma el efecto documentado del campo:

| Módulo                 | Pruebas de conexión                                              |
|------------------------|------------------------------------------------------------------|
| `lifetime_analysis`    | `infer_lifetimes_false_skips_phase_1`, `check_outlives_false_returns_empty_violation_list`, `detailed_diagnostics_flows_to_result` |
| `nll_analysis`         | `nll_config_flows_to_result` (tabla de verdad de 8 celdas sobre los tres booleanos) |
| `ownership_analysis`   | `min_confidence_filters_low_confidence_warnings`, `max_blocks_caps_extraction_walk` |
| `concurrency_analysis` | `min_confidence_filters_low_confidence_warnings`, `max_accesses_caps_extraction` |
| `polonius_analysis`    | `polonius_config_flows_to_result` (tabla de verdad de 4 celdas sobre los dos booleanos) |
| `predicate_abstraction`| `config_accessors_mirror_construction_values` (tabla de verdad de 16 celdas sobre los cuatro booleanos, en `tests/predicate_abstraction_integration_tests.rs`) |
| `context_enhancements` | `enhanced_context_config_drives_dependencies`, `parallel_config_max_threads_round_trips_through_accessor` |
| `promotion_decision`   | `allow_heap_promotion_default_vs_aggressive`                     |

Ejecute el inventario localmente con:

```bash
cargo test -p verum_cbgr --lib analysis
```

## Véase también {#see-also}

- **[Stdlib → mem](/es/docs/stdlib/mem)** — API orientada al usuario.
- **[Lenguaje → CBGR](/es/docs/language/cbgr)** — modelo del programador.
- **[Niveles de ejecución](/es/docs/architecture/runtime-tiers)** — CBGR entre intérprete / AOT.
