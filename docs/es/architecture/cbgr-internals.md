---
sidebar_position: 5
title: Aspectos internos de CBGR
description: "Documentación de Verum: Aspectos internos de CBGR."
locale: "es"
canonicalId: "architecture/cbgr-internals"
canonicalSha256: "5e62cc1a4033cb89"
slug: "/es/docs/architecture/cbgr-internals"
---

# Aspectos internos de CBGR {#cbgr-internals}

Esta página está dirigida a desarrolladores del compilador y a cualquier persona interesada en la mecánica interna. Para la perspectiva orientada al usuario, consulte [Lenguaje → CBGR](/es/docs/language/cbgr).

## Estructuras de datos {#data-structures}

### AllocationHeader {#allocationheader}

32 bytes, antepuestos a cada asignación rastreada por CBGR (referencias generacionales basadas en capacidades), alineados a 32 bytes (una línea de caché completa en x86_64 / aarch64).

```c
// stdlib/mem/header.vr, @repr(C, align(32))
type AllocationHeader is {
    uint32_t size;          //  4 B — tamaño de la carga útil
    uint32_t alignment;     //  4 B — alineación de la carga útil
    uint32_t generation;    //  4 B — contador CBGR, incrementado al liberar
    uint16_t epoch;         //  2 B — contador de seguridad contra desbordamiento
    uint16_t capabilities;  //  2 B — 8 indicadores de capacidad
    uint32_t type_id;       //  4 B — información de tipo en tiempo de ejecución
    uint32_t flags;         //  4 B — implementación de drop, fijado (pinned), etc.
    uint32_t reserved[2];   //  8 B — reservado para uso futuro
};
```

`generation` + `epoch` están dispuestos de modo que puedan cargarse en una única lectura atómica de 64 bits: `load_generation_epoch_combined()` hace exactamente eso en la ruta rápida con ordenamiento `Acquire`. La liberación utiliza `Release` sobre la misma palabra para garantizar la visibilidad del lector sin una barrera completa.

### ThinRef\<T\> {#thinref}

16 bytes. Se utiliza para `T` de tamaño conocido.

```c
type ThinRef is<T> {
    T*        ptr;
    uint32_t  generation;
    uint32_t  epoch_caps;  // 16 bits epoch + 16 bits capabilities
};
```

### FatRef\<T\> {#fatref}

32 bytes. Se utiliza cuando `T` no tiene tamaño estático (slices, `dyn`) o para referencias interiores que requieren un desplazamiento dentro de una asignación mayor.

```c
type FatRef is<T> {
    T*        ptr;                  // 8 B
    uint32_t  generation;           // 4 B
    uint32_t  epoch_caps;           // 4 B — epoch:16 | caps:16
    uint64_t  metadata;             // 8 B — longitud de slice, vtable de dyn, …
    uint32_t  offset;               // 4 B — distinto de cero para referencias interiores
    uint32_t  reserved;             // 4 B — alineación + espacio de crecimiento
};
```

## Secuencia de comprobación {#check-sequence}

```c
T* deref(ThinRef<T> r) {
    Header* h = (Header*)((uint8_t*)r.ptr - sizeof(Header));
    if (__builtin_expect(h->generation != r.generation, 0)) {
        handle_use_after_free(&r, h);
    }
    return r.ptr;
}
```

En x86_64 esto se compila a:

```
    mov    rax, [rdi]                 ; cargar puntero
    mov    ecx, [rax - 16]            ; cargar header.generation
    cmp    ecx, [rdi + 8]             ; comparar con ref.generation
    jne    .uaf_handler
    ret
```

Medido: 55 ciclos, ~13.8 ns en un M3 Max.

## Asignador {#allocator}

Basado en la arquitectura de segmentos de Mimalloc:

- **Segmento**: región virtual de 32 MiB, comprometida de forma diferida.
- **Página**: subdivisión de un segmento; cada página contiene una sola clase de tamaño.
- **Clase de tamaño**: 73 clases, espaciadas en intervalos del 12.5 %, desde 8 bytes hasta 4 MiB.
- **LocalHeap**: caché por hilo; ruta rápida sin bloqueos.
- **Lista de libres**: por página, invertida al llenar la página para mantener el orden LIFO y favorecer la localidad de caché.

Liberación de un objeto:
1. Incrementa atómicamente `header.generation`.
2. Inserta la ranura en la lista de libres de la página.

Un lector puede publicar explícitamente una asignación CBGR mediante `acquire_hazard`, volver a comprobar su origen y retener el resguardo hasta el último acceso. Un propietario que retira la asignación de su publicación la pasa a `retire_hazard`. El escaneo a nivel de proceso mantiene viva una asignación retirada mientras algún resguardo proteja su dirección. Tanto los lectores resguardados como el propietario que retira deben participar en este protocolo.

El resguardo local de `ThinRef.try_deref` finaliza cuando el método retorna. Un propietario o un resguardo mantenido por separado debe cubrir los usos concurrentes posteriores del préstamo retornado.

## Desbordamiento generacional {#generation-wraparound}

Las generaciones son de 32 bits → desbordamiento a los 4.29 mil millones de asignaciones por objeto. A 1 ns por asignación, eso equivale a ~4.3 segundos por objeto: una preocupación real en bucles ajustados que asignan y liberan rápidamente.

**Solución**: épocas (*epochs*). Cada hilo avanza periódicamente un contador de época de 32 bits (cada 1 ms, o ante una señal). Las referencias llevan la época en el momento de su creación. Cuando el asignador da la vuelta a una generación, también avanza la época de la página; cualquier referencia con una época anterior falla la comprobación.

Con épocas de 32 bits que avanzan a 1 kHz por hilo, el desbordamiento es prácticamente infinito para cualquier carga de trabajo real.

## Bits de capacidad {#capability-bits}

Los 8 bits bajos del campo `capabilities` (y los 8 bits reflejados en `ThinRef.epoch_caps`) codifican un conjunto de capacidades de atenuación monótona:

| Bit | Nombre | Significado |
|-----|--------|-------------|
| 0 | `CAP_READ` | lecturas permitidas (siempre activo para una referencia viva) |
| 1 | `CAP_WRITE` | escrituras permitidas |
| 2 | `CAP_EXECUTE` | el destino es invocable (punteros a función) |
| 3 | `CAP_DELEGATE` | la referencia puede transferirse a otro contexto |
| 4 | `CAP_REVOKE` | el titular puede revocar las copias pendientes |
| 5 | `CAP_BORROWED` | es un préstamo, no un propietario |
| 6 | `CAP_MUTABLE` | semántica de `&mut` (acceso exclusivo) |
| 7 | `CAP_NO_ESCAPE` | indicación de optimización: no puede escapar de la función |

**Atenuación monótona**: las capacidades solo pueden *eliminarse* a medida que una referencia circula — una transformación `Database.readonly()` borra `CAP_WRITE` una vez y el resultado nunca puede recuperarla. El compilador hace cumplir esto en cada punto de conversión.

Un despacho de método para `Database.write(...)` emite una comprobación de capacidad:

```c
assert((r.capabilities & CAP_WRITE) != 0);
```

La comprobación consiste en una operación AND y un salto — ~1 ns, dominado por el predictor de saltos.

## Conjunto de análisis en tiempo de compilación {#compile-time-analysis-suite}

Las decisiones de nivel que permiten al compilador emitir `&checked T` o `&unsafe T` en lugar del `&T` de Nivel 0 provienen de una batería de análisis en `verum_cbgr`:

| Módulo | Función |
|--------|---------|
| `tier_analysis.rs`          | API unificada — compone los resultados siguientes en decisiones de nivel por referencia |
| `escape_analysis.rs`        | flujo de datos hacia adelante; cuatro estados: `NoEscape`, `MayEscape`, `Escapes`, `Unknown` |
| `escape_categories.rs`      | refina `Escapes` con datos de procedencia para decisiones SBGL |
| `ownership_analysis.rs`     | rastrea movimiento/préstamo/consumo por referencia |
| `concurrency_analysis.rs`   | detección de carreras de datos guiada por `Send`/`Sync` |
| `lifetime_analysis.rs`      | comprobación clásica de préstamos |
| `nll_analysis.rs`           | tiempos de vida no léxicos (inferencia de regiones de grano fino) |
| `polonius_analysis.rs`      | seguimiento de orígenes al estilo Polonius para casos difíciles |
| `dominance_analysis.rs`     | promoción basada en dominadores |
| `points_to_analysis.rs`     | grafo *points-to* al estilo Andersen |
| `smt_alias_verification.rs` | pruebas de alias respaldadas por SMT cuando los demás análisis no son concluyentes |

La tubería recorre las referencias a través de cada análisis y produce un `TierAnalysisResult` que registra las decisiones por `RefId`, junto con estadísticas utilizadas en el informe de distribución de niveles del optimizador.

### Regla de promoción {#promotion-rule}

Solo las referencias clasificadas como `NoEscape` son elegibles para la promoción SBGL (almacenadas en pila sin generación). `MayEscape` y `Escapes` permanecen en el Nivel 0. Cuando los análisis puramente sintácticos no son concluyentes, `smt_alias_verification.rs` consulta al solucionador SMT si dos referencias pueden ser alias — las pruebas distintas de «no» también retroceden al Nivel 0.

Tasa de promoción típica en código idiomático: entre el 60 y el 95 % de las ocurrencias de `&T` alcanzan el Nivel 1.

## Cifras de rendimiento (M3 Max) {#performance-numbers-m3-max}

| Operación | Ciclos | Nanosegundos |
|-----------|--------|--------------|
| Desreferenciación sin comprobación | 2 | 0.5 |
| Desreferenciación `&checked T` | 2 | 0.5 |
| Desreferenciación `&T` (encabezado en caché) | 55 | 13.8 |
| Desreferenciación `&T` (encabezado fuera de caché) | 220 | 55 |
| Asignación (clase de tamaño en caché) | 40 | 10 |
| Liberación + gen++ | 80 | 20 |
| Reasignación (in situ) | 60 | 15 |
| Reasignación (con desplazamiento) | depende | – |

## Códigos de operación de nivel en VBC {#vbc-tier-opcodes}

Cada nivel es una instrucción VBC (Verum Bytecode) distinta, de modo que la decisión de nivel resulta visible hasta el nivel del bytecode: el intérprete y la tubería de reducción AOT leen el mismo código de operación.

| Código de operación | Mnemónico | Significado |
|---------------------|-----------|-------------|
| 0x70 | `Ref`         | préstamo inmutable de Nivel 0 |
| 0x71 | `RefMut`      | préstamo mutable de Nivel 0 |
| 0x72 | `Deref`       | desreferenciación con validación CBGR |
| 0x73 | `DerefMut`    | desreferenciación mutable con validación |
| 0x74 | `ChkRef`      | comprobación explícita de validación (resguardo) |
| 0x75 | `RefChecked`  | Nivel 1 — seguridad probada por el compilador, desreferenciación en 0 ns |
| 0x76 | `RefUnsafe`   | Nivel 2 — inseguro, desreferenciación en 0 ns |
| 0x77 | `DropRef`     | liberar una referencia (solo contabilidad) |

### Comportamiento de los niveles según el modo de ejecución {#tier-behaviour-across-execution-modes}

| Modo                | Desreferenciación Nivel 0 | Desreferenciación Nivel 1 | Desreferenciación Nivel 2 |
|---------------------|---------------------------|---------------------------|---------------------------|
| Intérprete          | comprobación completa     | comprobación completa (seguridad ante todo) | comprobación completa (seguridad ante todo) |
| AOT (LLVM, debug)   | comprobación completa     | carga directa             | carga directa             |
| AOT (LLVM, release) | comprobación completa, elidida donde el análisis de escape prueba seguridad | carga directa | carga directa |

El intérprete valida intencionalmente *toda* desreferenciación sin importar el nivel: es el ejecutor seguro por defecto. Los niveles 1 y 2 ofrecen su beneficio de 0 ns bajo AOT, donde la comprobación se elimina estáticamente mediante prueba. Verum no incluye un nivel JIT: la tubería AOT reduce VBC mediante LLVM (para CPU) y MLIR (para GPU), y el intérprete gestiona todas las rutas de ejecución no AOT. Se evaluó un nivel especulativo base/JIT y se descartó porque no compensaba su coste dado lo rápido que ya es el intérprete y la eficacia con la que la tubería AOT elide las comprobaciones por niveles.

### Reducción a MLIR {#mlir-lowering}

El dialecto `verum.cbgr` refleja los códigos de operación VBC:

```
verum.cbgr.borrow        / verum.cbgr.borrow_mut
verum.cbgr.deref         / verum.cbgr.deref_mut
verum.cbgr.store
verum.cbgr.drop
```

La estrategia de reducción es una de las siguientes:

- `CbgrValidated` — Nivel 0; emite una llamada a la función de validación de `stdlib/mem`.
- `DirectLoad` — Nivel 1; se reduce directamente a `llvm.load`.
- `UncheckedLoad` — Nivel 2; se reduce a `llvm.load` sin decoraciones de metadatos.

## Hilos y concurrencia {#threads-and-concurrency}

CBGR está diseñado para no tener bloqueos en la ruta rápida:

- El montículo local por hilo evita la contención.
- Las generaciones son lecturas atómicas (sin barreras necesarias en x86_64 TSO).
- Los punteros de riesgo (*hazard pointers*) reemplazan la recuperación basada en épocas para lograr una seguridad de grano más fino.

En arquitecturas con ordenamiento débil de memoria (aarch64), una barrera *acquire* al desreferenciar y una barrera *release* al liberar proporcionan el ordenamiento necesario.

## Parámetros de configuración de análisis {#analysis-configuration-knobs}

CBGR ofrece una superficie de configuración uniforme en todas las pasadas de análisis estático. **Todo indicador enumerado a continuación es respetado por el código consumidor** y fijado por una prueba unitaria dentro del módulo analizador correspondiente — el contrato de cara al usuario es «establezca el campo, observe la diferencia».

Las configuraciones comparten una forma uniforme:

* Cada `*Config` incluye valores por defecto aptos para producción.
* Cuando una misma configuración tiene múltiples posturas (agresiva frente a conservadora frente a desactivada), constructores de fábrica las exponen.
* Cuando existe una estructura de resultado, esta refleja los booleanos de configuración mediante accesores `*()`, de modo que los constructores de diagnósticos nunca necesiten volver a leer el estado interno del analizador.
* Los campos de umbral al estilo `min_confidence` filtran todas las clases de advertencia de manera idéntica (una sola pasada de filtro por detector, aplicada de forma centralizada).
* Los campos de límite `max_*` con valor por defecto `0` significan «ilimitado»; cualquier valor positivo acota el coste del análisis a costa de poder omitir entradas en la cola truncada (documentado en línea en el código fuente del analizador).

### `LifetimeAnalysisConfig` {#lifetimeanalysisconfig}

| Campo                  | Por defecto | Qué controla                                           |
|------------------------|-------------|--------------------------------------------------------|
| `infer_lifetimes`      | `true`      | Fase 1 (creación de tiempos de vida por referencia). Cuando es `false`, el analizador omite la Fase 1 por completo; las fases posteriores ven un mapa `ref_lifetimes` vacío. Lo utilizan integradores que importan identificadores de tiempo de vida desde una IR previa. |
| `check_outlives`       | `true`      | Fase 4 (resolución de restricciones). Cuando es `false`, el vector de restricciones sigue exponiéndose (quienes ejecutan su propio solucionador lo consumen), pero `violations` permanece vacío y `stats.constraints_solved == 0`. |
| `detailed_diagnostics` | `true`      | Expuesto mediante `LifetimeAnalysisResult.detailed_diagnostics()`. Los constructores de diagnósticos lo consultan para elegir entre representación detallada (span / región / cadena) y compacta (resumen en una línea). |
| `max_iterations`       | `1000`      | Límite superior para el bucle de punto fijo de vitalidad. Evita que CFG patológicos consuman tiempo de análisis ilimitado. |

### `NllConfig` {#nllconfig}

| Campo                  | Por defecto | Qué controla                                           |
|------------------------|-------------|--------------------------------------------------------|
| `two_phase_borrows`    | `true`      | Expuesto mediante `NllAnalysisResult.two_phase_borrows_enabled()`. Los constructores de diagnósticos lo consultan al explicar el rechazo de un préstamo de una sola fase — cuando es `false`, el mensaje puede sugerir activar los préstamos en dos fases como solución; cuando es `true`, el rechazo es estructural. |
| `polonius_mode`        | `false`     | Expuesto mediante `NllAnalysisResult.polonius_mode()`. Etiqueta el resultado para su consumo posterior por el seguimiento de orígenes de Polonius. |
| `max_iterations`       | `1000`      | Límite superior tanto para el bucle de punto fijo de vitalidad como para el del solucionador de restricciones. |
| `detailed_diagnostics` | `true`      | Expuesto mediante `NllAnalysisResult.detailed_diagnostics()` para elegir entre representación detallada y compacta. |

### `OwnershipAnalysisConfig` {#ownershipanalysisconfig}

| Campo                | Por defecto     | Qué controla                                       |
|----------------------|-----------------|-----------------------------------------------------|
| `track_stack`        | `false`         | Cuando es `false`, las asignaciones `AllocationKind::Stack` se descartan del análisis (el tiempo de vida en pila es estructural, no de estilo montículo). |
| `track_temporaries`  | `false`         | Misma forma que `track_stack` para `AllocationKind::Temporary` (asignaciones de resultados de expresión). Los integradores que necesiten rastrearlas lo activan explícitamente. |
| `detect_leaks`       | `true`          | Pasada de detección de fugas. Cuando es `false`, la lista de advertencias de fugas queda vacía sin importar el estado del análisis. |
| `min_confidence`     | `0.5`           | Filtra todas las clases de advertencia (doble liberación, uso tras liberación, fuga) cuya `confidence` esté por debajo del umbral. |
| `max_blocks`         | `0` (ilimitado) | Acota el recorrido de bloques del CFG en `extract_allocation_sites`. Compromiso: coste de análisis acotado a cambio de poder omitir asignaciones en la cola truncada. |

### `PoloniusConfig` {#poloniusconfig}

| Campo                  | Por defecto | Qué controla                                           |
|------------------------|-------------|--------------------------------------------------------|
| `max_iterations`       | `1000`      | Límite superior para el bucle de punto fijo al estilo Datalog en `compute_output_facts`. |
| `location_sensitive`   | `true`      | Expuesto mediante `PoloniusAnalysisResult.is_location_sensitive()`. Los constructores de diagnósticos lo consultan al explicar el rechazo de un préstamo — cuando es `false`, el mensaje puede sugerir activar el análisis sensible a la ubicación como solución; cuando es `true`, el rechazo es estructural. |
| `check_moves`          | `true`      | Expuesto mediante `PoloniusAnalysisResult.check_moves_enabled()`. Los consumidores posteriores que envuelven el analizador con integración de `MoveTracker` comprueban este indicador antes de consultar el rastreador — `false` suprime la clase de errores de movimiento de la superficie de diagnóstico. |

### `EscapeAnalysisConfig` {#escapeanalysisconfig}

| Campo                    | Por defecto | Qué controla                                           |
|--------------------------|-------------|--------------------------------------------------------|
| `enable_interprocedural` | `true`      | Análisis de escape interprocedural. Desactivarlo recurre a resultados conservadores por función. |
| `max_iterations`         | `100`       | Límite superior para el bucle de punto fijo interprocedural. |

### `AbstractionConfig` (abstracción de predicados sensible al camino) {#abstractionconfig-path-sensitive-predicate-abstraction}

| Campo                  | Por defecto | Qué controla                                           |
|------------------------|-------------|--------------------------------------------------------|
| `max_abstraction_level`| `4`         | Limita el nivel de abstracción solicitado por `abstract_predicate`. Mayor → más agresivo (menos preciso). |
| `path_threshold`       | `50`        | `merge_similar_paths` omite el trabajo cuando el recuento de caminos está por debajo de este valor. |
| `use_smt_equivalence`  | `true`      | Controla `check_equivalence_smt`. Cuando es `false`, el método devuelve la respuesta conservadora «no demostrablemente equivalente» sin invocar la capa SMT (el contador de estadísticas sigue incrementándose). Expuesto mediante `smt_equivalence_enabled()`. |
| `use_subsumption`      | `true`      | Controla `check_subsumption_smt` de forma simétrica. Expuesto mediante `subsumption_enabled()`. |
| `use_widening`         | `true`      | Interruptor principal sobre `abstract_level3`. Cuando es `false`, el nivel 3 retrocede al nivel 2 (sin ensanchamiento) — preserva la precisión a costa de una convergencia más lenta en bucles profundamente anidados. Expuesto mediante `widening_enabled()`. |
| `widening_threshold`   | `3`         | Cuando el ensanchamiento está activado: ensanchar tras este número de iteraciones sobre el mismo hash de predicado. |
| `max_cache_size`       | `10000`     | Acota las cachés de abstracción / equivalencia / subsunción para limitar el crecimiento de memoria en ejecuciones largas. |
| `incremental_merging`  | `true`      | Expuesto mediante `incremental_merging_enabled()`. Los enumeradores externos que producen listas de caminos lo consultan para decidir si pliegan los caminos en el fusionador conforme se producen (incremental) o acumulan la lista completa y fusionan una sola vez al final. |

### `PromotionConfig` {#promotionconfig}

| Campo                  | Por defecto | Qué controla                                           |
|------------------------|-------------|--------------------------------------------------------|
| `enable_promotion`     | `true`      | Interruptor principal. Cuando es `false`, toda referencia cae a `KeepManagedConservative` sin importar el análisis. |
| `extra_conservative`   | `false`     | Añade las comprobaciones de seguridad de cruce async/await y rutas de excepción al veredicto de promoción. `aggressive()` lo desactiva; `conservative()` lo activa. |
| `allow_heap_promotion` | `false`     | Cuando es `false` (por defecto), una referencia con `is_stack_allocated == false` retrocede a `KeepManagedConservative` incluso cuando el análisis de dominancia + escape la aprueba. Es el valor por defecto seguro — las promociones arraigadas en el montículo requieren análisis adicionales de vitalidad que el analizador no ha producido para esa referencia. `PromotionConfig::aggressive()` lo cambia a `true`. |
| `confidence_threshold` | `0.95`      | Reservado para la futura ruta de decisión etiquetada por confianza. Actualmente informativo. |

Constructores de conveniencia:

| Constructor      | Efecto |
|------------------|--------|
| `default()`      | Activado con el valor por defecto seguro para el montículo (sin promoción en montículo). |
| `aggressive()`   | Activado, permite promoción en montículo, umbral de confianza más bajo (0.80). |
| `conservative()` | Activado con `extra_conservative` establecido y un umbral de confianza estricto (0.99). |
| `disabled()`     | Interruptor principal desactivado — toda referencia permanece gestionada. |

### `ConcurrencyAnalysisConfig` {#concurrencyanalysisconfig}

| Campo                | Por defecto     | Qué controla                                          |
|----------------------|-----------------|-------------------------------------------------------|
| `detect_data_races`  | `true`          | Pasada de detección de carreras de datos. `false` devuelve una lista vacía de advertencias de carreras de datos. |
| `detect_deadlocks`   | `true`          | Detección de ciclos de bloqueos. `false` devuelve una lista vacía de advertencias de interbloqueos. |
| `check_thread_safety`| `true`          | Escaneo de superficie Send/Sync. |
| `min_confidence`     | `0.5`           | Filtra toda advertencia cuya `confidence` esté por debajo del umbral. |
| `max_accesses`       | `0` (ilimitado) | Acota la lista de accesos a memoria del analizador. Una vez alcanzado el límite, `extract_accesses` retorna anticipadamente. |

### `EnhancedContextConfig` (análisis sensible al contexto) {#enhancedcontextconfig-context-sensitive-analysis}

| Campo             | Por defecto | Qué controla                                        |
|-------------------|-------------|-----------------------------------------------------|
| `flow_sensitive`  | `false`     | Expuesto mediante `ContextSensitiveAnalyzer.flow_sensitive_enabled()`. Los análisis posteriores que mantienen estado por flujo lo consultan para decidir si instalar u omitir el mapa de estado de flujo. |
| `adaptive_depth`  | `false`     | Cuando es `true`, `with_config` instala un `AdaptiveDepthPolicy::new(default_depth, max_depth)` para que la ranura dependiente entre en juego. Expuesto mediante `adaptive_depth_enabled()`. |
| `compression`     | `false`     | Cuando es `true`, `with_config` instala un nuevo `ContextCompressor` si no hay ninguno configurado; los compresores personalizados preexistentes se preservan. Expuesto mediante `compression_enabled()`. |
| `default_depth`   | `3`         | Profundidad de análisis por defecto utilizada cuando `adaptive_depth == false`. Expuesto mediante `default_depth()`. |
| `max_depth`       | `10`        | Límite superior estricto sobre la profundidad de contexto (comprobación de seguridad). Expuesto mediante `max_depth()`. |

El constructor de conveniencia `EnhancedContextConfig::all_enabled()` cambia los tres booleanos a `true` y mantiene los valores por defecto de profundidad (`3` / `10`). Llamar a `with_config(EnhancedContextConfig::all_enabled())` sobre un `ContextSensitiveAnalyzer::new()` recién creado produce ahora la misma forma efectiva que el constructor específico `with_all_enhancements()` — `depth_policy` y el compresor se instalan automáticamente.

### `ParallelConfig` (análisis paralelo sensible al contexto) {#parallelconfig-context-sensitive-parallel-analysis}

| Campo            | Por defecto          | Qué controla                                           |
|------------------|----------------------|--------------------------------------------------------|
| `threshold`      | `10`                 | `should_parallelize` devuelve `true` solo cuando el tamaño de entrada alcanza este valor. Por debajo del umbral, `analyze_parallel` se ejecuta secuencialmente. |
| `max_threads`    | `0` (valor por defecto de rayon) | Cuando es `> 0`, `analyze_parallel` instala un `rayon::ThreadPool` específico limitado a ese número de trabajadores durante la llamada. Si falla la creación del grupo, se recurre al grupo global. |
| `work_stealing`  | `true`               | Postura documentada. El planificador subyacente de Rayon siempre utiliza robo de trabajo (*work-stealing*); el accesor `work_stealing_enabled()` existe para diagnósticos que muestran la postura declarada. |

### `ValueTrackingConfig` (seguimiento de valores concretos para refinamiento de escape) {#valuetrackingconfig-concrete-value-tracking-for-escape-refinement}

| Campo                          | Por defecto | Qué controla                                       |
|--------------------------------|-------------|----------------------------------------------------|
| `enable_constant_propagation`  | `true`      | Escrituras de valores concretos en `propagate_constant`, la ruta rápida de constantes dentro de `propagate_binop` y la ruta de fusión hacia concreto en `propagate_phi`. Cuando es `false`, no se registra estado concreto; el plegado de constantes posterior no ve nada. |
| `enable_range_analysis`        | `true`      | Rama de refinamiento de rangos dentro de `propagate_binop`. Cuando es `false`, el cálculo de rangos se omite por completo. |
| `enable_symbolic_execution`    | `true`      | Escrituras espejo simbólicas en `propagate_constant`, `propagate_binop` y `propagate_phi`. Cuando es `false`, no se construye ningún `SymbolicValue`. |
| `max_iterations`               | `100`       | Límite de iteraciones de la lista de trabajo en `track_concrete_values_with_config`. Acota el coste del análisis en CFG patológicos; una vez superado, la propagación se detiene con los estados de bloque registrados hasta ese momento (resultado parcial de mejor esfuerzo). |

Las tres compuertas de dominio son independientes — desactivar el seguimiento de constantes mantiene activos el seguimiento simbólico y el de rangos (y viceversa), de modo que los invocadores pueden construir un perfil preciso de coste/precisión por análisis. La configuración se pasa al construir un `ValuePropagator` o al dirigir el analizador de escape mejorado; ambos respetan la misma forma de `ValueTrackingConfig` y propagan las compuertas uniformemente a través de su lista de trabajo.

### `DiagnosticsConfig` {#diagnosticsconfig}

| Campo                  | Por defecto | Qué controla                                        |
|------------------------|-------------|-----------------------------------------------------|
| `file_name`            | `<source>`  | Nombre de archivo fuente del span utilizado en los diagnósticos generados. |
| `include_tier_reasons` | `true`      | Adjunta la razón de Nivel 0 (tipo de escape, estado de dominancia, etc.) como una nota. |
| `confidence_threshold` | `0.7`       | Suprime advertencias cuya confianza esté por debajo del umbral. |
| `include_help`         | `true`      | Adjunta la sugerencia canónica de corrección. |
| `include_doc_urls`     | `true`      | Adjunta la URL `verum-lang.org/errors/<code>`. |

### Pruebas de conexión (prueba de efecto) {#wire-up-tests-proof-of-effect}

Cada compuerta enumerada arriba tiene una prueba unitaria correspondiente dentro de su módulo analizador que verifica el efecto documentado del campo:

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
- **[Niveles de ejecución](/es/docs/architecture/runtime-tiers)** — CBGR entre intérprete y AOT.
