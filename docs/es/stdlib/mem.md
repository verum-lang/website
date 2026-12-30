---
sidebar_position: 4
title: mem
description: Referencias generacionales basadas en capacidades — Heap, Shared, asignador, operaciones en crudo.
status: partial
status_detail: "La disposición CBGR ThinRef/FatRef, las máscaras de capacidades, las arenas generacionales, los punteros de riesgo, la recuperación por épocas y las clases de tamaño del asignador cuentan con cobertura partial en intérprete y nativo en core-tests/mem/*."
locale: "es"
canonicalId: "stdlib/mem"
canonicalSha256: "d59bc1d85e947cf5"
slug: "/es/docs/stdlib/mem"
---

# `core.mem` — Gestión de memoria {#core-mem-memory-management}

`core.mem` es la capa de gestión de memoria del **Anillo 1 (`platform`)** que implementa CBGR (referencias generacionales basadas en capacidades), la representación de referencias de tres niveles (`ThinRef`, `FatRef`), la atenuación de capacidades, la recuperación por épocas y punteros de riesgo, arenas incrementales generacionales y la pila del asignador al estilo Mimalloc (`Segment`, 73 clases de tamaño, `LocalHeap` local al hilo).

- **Ruta de importación:** `mount core.mem.{...};` (para reexportaciones en la raíz) o submódulos explícitos como `core.mem.hazard`, `core.mem.capability`, `core.mem.allocator` y `core.mem.arena`.
- **Cuándo usar `core.mem` frente a `core.base`:** El código de aplicación normalmente asigna mediante `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>` y referencias tipadas de [`core.base`](/es/docs/stdlib/base) (en `core.prelude`). Recurran a `core.mem` al escribir asignadores personalizados, arenas con ámbito, lectores protegidos por punteros de riesgo libres de bloqueos, lógica de atenuación de capacidades o diagnósticos en tiempo de ejecución.

## Cómo elegir una estrategia de asignación {#choosing-an-allocation-strategy}

| Necesidad | Tipo / Módulo | Ámbito y sobrecarga |
|---|---|---|
| Valor único propiedad del montículo (*heap*) | `Heap<T>` (`core.base` / preludio) | Propietario único, liberación determinista, rastreado por CBGR |
| Propiedad compartida entre tareas | `Shared<T>` / `Weak<T>` (`core.base` / preludio) | Conteo atómico de referencias + referencias débiles para romper ciclos |
| Asignaciones masivas por petición o trama liberadas juntas | `GenerationalArena` (`core.mem.arena`) | Asignación rápida por puntero creciente (*bump*) + `reset()` de toda la arena |
| Lecturas concurrentes libres de bloqueos con liberación diferida | `HazardPointer` / `EpochManager` (`core.mem.{hazard, epoch}`) | Recuperación segura libre de bloqueos sin bloqueos globales |
| Atenuación de permisos de lectura/escritura/delegación en punteros crudos | `CAP_*`, `delegate_capability` (`core.mem.capability`) | Comprobaciones explícitas mediante máscara de bits de capacidad |
| Asignación personalizada por *slabs* / clases de tamaño | `LocalHeap`, `Segment` (`core.mem.allocator`) | 73 clases de tamaño estilo Mimalloc para internos del entorno de ejecución |

## Inicio rápido {#quick-start}

```verum
mount core.mem.{
    GenerationalArena, ArenaConfig,
    CAP_OWNED, CAP_READ_ONLY, delegate_capability, validate_read, validate_write,
};

fn main() {
    let mut arena = GenerationalArena.with_config(ArenaConfig.default());
    let addr = arena.alloc(64);
    assert(addr != 0 && arena.contains_ptr(addr));

    let read_only = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(validate_read(read_only) && !validate_write(read_only));

    arena.reset();
    arena.destroy();
}
```

## Estado del módulo {#module-status}

Cada módulo fuente de `core.mem` lleva una declaración `@arch_module(..., lifecycle: Lifecycle.Definition)` junto con su cobertura de conformidad en `core-tests/mem/`. La tabla siguiente registra el ciclo de vida declarado de cada submódulo y la cobertura actual de conformidad en tiempo de ejecución en el Nivel 0 (`--interp`) y el Nivel 1 (`--aot`).

| Eje | Símbolos | Significado |
|---|---|---|
| **Nivel** | `--interp` ✓ / `--aot` ✓ | Ambos niveles ejercitan la superficie pública del módulo; `--interp` es obligatorio y `--aot` sigue la paridad nativa. |
| **Cobertura de pruebas** | full / partial / none | «Full» requiere conjuntos de pruebas unitarias, de propiedades, de integración y de regresión en `core-tests/<x>/<y>/`. |

### Estado por módulo de `core.mem` {#core-mem-per-module-status}

La tabla refleja el ciclo de vida de `@arch_module` declarado en cada archivo fuente más el estado de cobertura de pruebas en `core-tests/mem/`.

| Archivo | Ciclo de vida | Nivel | Pruebas | Notas |
|---|---|---|---|---|
| `capability.vr` | Definition | `--interp` ✓ · `--aot` pendiente | full | `core-tests/mem/capability/` — bits de capacidad, máscaras y leyes de atenuación |
| `header.vr` | Definition | `--interp` ✓ · `--aot` pendiente | full | `core-tests/mem/header/` — disposición de 32 bytes de `AllocationHeader` y accesores de generación y época |
| `size_class.vr` | Definition | `--interp` ✓ · `--aot` pendiente | full | `core-tests/mem/size_class/` — búsqueda de clase de tamaño, alineación y tamaño del encabezado de página |
| `thin_ref.vr` | Definition | `--interp` ✓ · `--aot` pendiente | full | `core-tests/mem/thin_ref/` — recorridos de campos del constructor, `.message()` y `.eq()` cubiertos bajo el intérprete |
| `fat_ref.vr` | Definition | `--interp` ✓ · `--aot` pendiente | full | `core-tests/mem/fat_ref/` — disposición de 32 bytes de referencia ancha y accesores de metadatos |
| `hazard.vr` | Definition | `--interp` ✓ · `--aot` pendiente | full | `core-tests/mem/hazard/` — `hazard_stats()`, `force_reclaim_all()` y `cleanup_thread_hazards()` en vivo pasan bajo el intérprete |
| `epoch.vr` | Definition | `--interp` ✓ · `--aot` pendiente | full | `core-tests/mem/epoch/` — la superficie de lectura y escritura está cubierta; el avance de época comparte la misma celda escalar y operaciones atómicas que `current_epoch` y el auxiliar de reinicio |
| `allocator.vr` | Definition | `--interp` ✓ · `--aot` pendiente | full | `core-tests/mem/allocator/` — formas estáticas y recorridos en vivo de `cbgr_alloc` mediante `Heap<T>` / `Shared<T>`; `realloc` entre límites, asignador contextual y barridos AOT completos siguen siendo parciales |
| `arena.vr` | Definition | parcial | full | `core-tests/mem/arena/` — constantes, constructores de `ArenaConfig` (`default`, `fixed`, `custom`), cargas de las variantes de `ArenaError` y ciclo de vida en vivo de crecimiento por bloques, instantáneas/restauración y reinicio |
| `segment.vr` | Definition | `--interp` ✓ · `--aot` pendiente | full | `core-tests/mem/segment/` — fragmentos de 32 MiB al estilo Mimalloc |
| `heap.vr` | Definition | `--interp` ✓ · `--aot` pendiente | full | `core-tests/mem/heap/` — ruta rápida local de hilo, `Heap.new` en vivo, variantes de `HeapError`, campos de `HeapStats`, conversión `From<SegmentError>` y claves de codificación de punteros basadas en entropía del SO (`init_encoding_keys`, `encoding_keys_are_seeded`) |
| `diagnostics.vr` | Definition | `--interp` ✓ · `--aot` pendiente | full | `core-tests/mem/diagnostics/` — superficie observadora de solo lectura |
| `cap_audit.vr` | Definition | `--interp` ✓ · `--aot` pendiente | full | `core-tests/mem/cap_audit/` — eventos de transición de capacidades |
| `cap_audit_ring.vr` | Definition | `--interp` ✓ · `--aot` pendiente | full | `core-tests/mem/cap_audit_ring/` — anillo SPMC libre de bloqueos |
| `mem_raw.vr` (en `core.intrinsics.runtime`) | Definition | `--interp` ✓ · `--aot` ✓ | full | `memcpy_addr`/`memmove_addr`/`memset_addr`/`memcmp_addr`/`strlen`/`strcmp` y primitivas crudas de lectura/escritura — véase `core-tests/intrinsics/` |
| `mod.vr` (raíz del módulo) | Definition | `--interp` ✓ · `--aot` pendiente | full | `core-tests/mem/mod/` — tipos de la raíz del módulo (`UseAfterFreeError`, `RevocationError`, `CbgrTier`), accesores de nivel de ejecución y reexportaciones generales (incluidas `init_encoding_keys` y `encoding_keys_are_seeded`) mediante `mount core.mem.{Name}` |

Los módulos pasan a `--interp` ✓ · `--aot` ✓ una vez que los conjuntos de pruebas unitarias, de propiedades, de integración y de regresión pasan en ambos niveles.

### Límites de cobertura {#coverage-boundaries}

Un control de iterador focalizado tiene resultados coincidentes entre el intérprete y el código nativo:

```verum
let mut s: Int = 0;
for x in xs.iter() { s = s + *x; }
```

Esto no establece cada ruta de adaptador de iterador o constructor. Los niveles
de referencia y las superficies de `Heap<T>`, arena y época cuentan con conjuntos
de pruebas de conformidad en el intérprete; la cobertura nativa debe establecerse
para la API específica que se utilice. Véase el conjunto de pruebas de conformidad
de cada módulo en `core-tests/mem/` para conocer su alcance exacto.

## Superficie de API archivo por archivo {#file-by-file-api-surface}

| Archivo | Contenido |
|---|---|
| `allocator.vr` | Protocolo `Allocator`, `cbgr_alloc`/`cbgr_dealloc`/`cbgr_realloc`, `Layout`, `AllocError` |
| `header.vr` | `AllocationHeader` (metadatos CBGR de 32 bytes), alias `MemValidationError` / `ValidationError`, bits `FLAG_*` |
| `thin_ref.vr` | `ThinRef<T>` (16 bytes), `ThinRefGuard<T>`, `deref_thin` |
| `fat_ref.vr` | `FatRef<T>` (32 bytes) |
| `hazard.vr` | `HazardGuard`, `HazardDomain`, `GLOBAL_HAZARD_DOMAIN`, `HazardStats`, `acquire_hazard`, `retire_hazard`, `retire_cbgr_raw`, `retire_cbgr_with_drop`, `force_reclaim_all`, `cleanup_thread_hazards` |
| `epoch.vr` | `EpochManager` — seguimiento de épocas y retrollamadas de invalidación |
| `capability.vr` | `MemCapability` + bits `CAP_*`, ayudantes de contención/atenuación/delegación/revocación/validación, `pack_epoch_caps` / `unpack_epoch` / `unpack_caps` |
| `arena.vr` | `GenerationalArena`, `ArenaConfig`, `ArenaSnapshot`, `ArenaError` — arena incremental sobre bytes con crecimiento por bloques fijos e invalidación generacional en O(1) |
| `segment.vr` | `Segment` — regiones virtuales de 32 MiB, estilo mimalloc |
| `size_class.vr` | Tabla de 73 clases de tamaño (estilo Mimalloc); `size_to_bin` / `bin_to_size` / `aligned_size` |
| `heap.vr` | `LocalHeap` — asignación local de hilo; `init_encoding_keys` / `encoding_keys_are_seeded` para claves de codificación de punteros de lista libre |
| `diagnostics.vr` | Superficie observadora `MemHeaderView` de solo lectura; `live_allocations` |
| `cap_audit.vr` | Tipo de evento de transición de capacidades `CapEvent` |
| `cap_audit_ring.vr` | Búfer circular SPMC libre de bloqueos para `CapEvent`; `record_revoke` / `record_attenuate` / `record_ref_*` / `record_gen_bump` |
| `mem_raw.vr` (en `core.intrinsics.runtime`, no en `core.mem`) | `memcpy_addr`, `memmove_addr`, `memset_addr`, `memcmp_addr`, `strlen`, `strcmp` — todas toman direcciones |

---

## Referencias — tres niveles {#references-three-tiers}

### `ThinRef<T>` — 16 bytes {#thinref-16-bytes}

```verum
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,
    generation: UInt32,
    epoch_and_caps: UInt32,   // bits 0-15: indicadores de capacidad; bits 16-31: época
};
```

Se utiliza para `&T` cuando `T: Sized`. `generation` y `epoch_and_caps` se
fijan al crear la referencia; la comprobación CBGR los compara con el
`AllocationHeader` de la asignación durante la validación. La validación nativa
verifica la pertenencia a asignaciones activas bajo el bloqueo del segmento del
registro de asignaciones antes de leer la generación distinta de cero, la época
y la intersección de las capacidades de la instantánea con las actuales,
evitando fallos incluso después de que el asignador libere una página del SO. La
desreferenciación comprobada mediante `ThinRef<T>.try_deref(&self)` o
`deref_thin` devuelve una guarda `affine` acotada al ámbito `ThinRefGuard<T>`
que mantiene activa su ranura de riesgo publicada durante todas las lecturas
hasta ser descartada.

La referencia empaqueta **capacidades en la parte baja, época en la parte alta**:
`pack_epoch_caps` (`capability.vr`) es `((epoch as UInt32) << 16) | (caps as UInt32)`.
Léalas con `unpack_epoch` / `unpack_caps`, o con los accesores `.epoch()` /
`.capabilities()` en la referencia, en lugar de desplazar bits a mano.

### `FatRef<T>` — 32 bytes {#fatref-32-bytes}

```verum
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,        // borrado a Byte; el tipo de elemento permanece en `T`
    generation: UInt32,
    epoch_and_caps: UInt32,   // bits 0-15: capacidades; bits 16-31: época
    metadata: Int,            // longitud de porción, puntero vtable de protocolo dyn, etc.
    offset_from_base: UInt32, // distinto de cero para referencias interiores
    reserved: UInt32,         // formato de almacenamiento de la porción
};
```

Una instantánea de porción almacena su número de elementos y el desplazamiento en bytes respecto a la asignación original. Su formato de almacenamiento registra la separación en memoria entre elementos. Cero denota ranuras de valor de ocho bytes; 1, 2, 4 y 8 denotan enteros empaquetados, y `0x84` y `0x88` denotan flotantes empaquetados. Los metadatos de un objeto de protocolo contienen su puntero vtable. Las operaciones de porción aceptan `FatRef<[T]>`.

Para una asignación CBGR viva, el constructor inseguro `fat_ref_from_heap` lee la generación, la época y los derechos actuales del encabezado de asignación. Proporcione el número de elementos inicializados, los derechos solicitados y el formato de almacenamiento real. `slice_view` y `split_at` preservan esa identidad y calculan desplazamientos en bytes, incluso para porciones anidadas.

Pase el respaldo tipado original al acceder a un elemento. `read_element` copia un valor cuyo tipo implementa `Copy`. Los dos visitantes reciben una porción de un solo elemento, compartida para `with_element` y exclusiva para `with_element_mut`. En este ejemplo la escritura alcanza el índice 3 del respaldo original.

```verum
mount core.mem.UseAfterFreeError;
mount core.mem.fat_ref.{FatRef, read_element, slice_view, with_element_mut};

fn set_in_subslice(
    snapshot: &FatRef<[Byte]>, backing: &mut [Byte],
) -> Result<Byte, UseAfterFreeError> {
    let part = slice_view(snapshot, 2, 3)?;
    with_element_mut(&part, backing, 1, |cell: &mut [Byte]| { cell[0] = 42_u8; })?;
    read_element(&part, backing, 1)
}
```

La revocación también toma prestado el respaldo original. Con el derecho de revocación, `snapshot.revoke(backing)` invalida todas las copias y subporciones de esa generación. Una revocación repetida devuelve un error.

El portador físico tiene la disposición mostrada arriba. Una consulta de bytecode como `FatRef<[Int]>.size` necesita evidencia de disposición de destino para esta representación en C. Una imagen sin esa evidencia informa `unresolved declared type layout`.

### `AllocationHeader` — 32 bytes, alineado a caché {#allocationheader-32-bytes-cache-aligned}

```verum
@repr(C, align(32))
public type AllocationHeader is {
    size:           UInt32,   // desplazamiento  0 — bytes de carga útil, excluido el encabezado
    alignment:      UInt16,   // desplazamiento  4 — alineación solicitada (validada <= 4096)
    base_offset:    UInt16,   // desplazamiento  6 — dirección del encabezado - base de malloc
    generation:     UInt32,   // desplazamiento  8 — atómico; incrementado al liberar (HOT)
    epoch_and_caps: UInt32,   // desplazamiento 12 — atómico; época baja, capacidades altas
    type_id:        UInt32,   // desplazamiento 16
    flags:          UInt32,   // desplazamiento 20
    ref_count:      UInt32,   // desplazamiento 24 — atómico; una asignación empieza en 1
    total:          UInt32,   // desplazamiento 28 — holgura inicial + encabezado + carga útil
};
```

Exactamente 32 bytes, alineado a 32 bytes, y el orden de los campos ES el orden de
los bytes — `ALLOCATION_HEADER_EPOCH_OFFSET` (12) y `_CAPABILITIES_OFFSET` (14)
indexan directamente en `epoch_and_caps` del encabezado en un destino little-endian.
Esta representación del encabezado de asignación difiere de la instantánea de la
referencia. Lea los campos del encabezado mediante `load_epoch()` y
`load_capabilities()`; los auxiliares de empaquetado/desempaquetado de referencias
se aplican solo a instantáneas de `ThinRef` y `FatRef`.

Antepuesto a cada asignación rastreada por CBGR. El encabezado reside en la misma
línea de caché que el objeto (o adyacente a él), por lo que la comprobación CBGR
suele ser un acierto caliente en L1.

### Validación de referencias {#reference-validation}

El acceso seguro requiere que los metadatos de la asignación permanezcan vivos
durante toda la validación y el acceso a memoria posterior. Para una asignación
viva, la comprobación compara la generación distinta de cero y la época de la
referencia con el encabezado de asignación, y luego interseca las capacidades de
la referencia con las capacidades actuales del propietario. La lectura requiere
`Read`; la mutación también requiere `Write`. Una capacidad revocada no puede
recuperarse creando una referencia de campo a partir de una instantánea más antigua.

En AOT nativo de Nivel 1, la validación CBGR (`verum_cbgr_validate_ref`,
`verum_cbgr_check`, `verum_cbgr_check_write`, `verum_cbgr_check_fat`) y la
revocación (`verum_cbgr_invalidate`) verifican la pertenencia a asignaciones
activas bajo el bloqueo del segmento del registro de asignaciones antes de leer
los campos de generación, época o capacidades. Comprobar la pertenencia bajo el
bloqueo evita fallos en asignaciones no mapeadas o liberadas (incluidas páginas
grandes devueltas al SO) y elimina las condiciones de carrera TOCTOU por retiro
concurrente sin enmascaramiento de señales ni lecturas de encabezado sin
comprobar tras la validación. El intérprete comprueba igualmente su registro de
asignaciones antes de leer los encabezados de asignación puente.

El diseño en tiempo de ejecución apunta a una comprobación CBGR por debajo de
15 ns. Ese es un presupuesto de rendimiento, no una garantía para todos los
backends ni una prueba de seguridad de memoria.

---

## `Heap<T>` — asignación única con propietario {#heap-unique-owned-allocation}

`Heap<T>` y `Shared<T>` se declaran en `core.base.memory`, no en
`core.mem` — móntelos desde `core.base` (`mount core.base.{Heap, Shared};`).
Se documentan aquí porque su disposición es la terna CBGR
(`ptr`, `generation`, `epoch`) y toda operación sobre ellos pasa por
el asignador de `core.mem`.

```verum
Heap.new(value) -> Heap<T>                      // entra en pánico en OOM
Heap.new_default() -> Heap<T>                   // T: Default
Heap.new_zeroed() -> Heap<T>
Heap.try_new(value) -> Result<Heap<T>, AllocError>
Heap.from_raw(ptr: &unsafe mut T) -> Heap<T>    // unsafe
```

### Propiedad {#ownership}

`Heap<T>` tiene un propietario afín. Un argumento por valor transfiere esa
propiedad. Tomar prestado con `&Heap<T>` o `&mut Heap<T>` deja la propiedad en
manos del invocador. Un enlace inferido como `let item = Heap.new(value)` conlleva
el mismo contrato de propiedad que un enlace tipado explícitamente.

`into_raw` transfiere la asignación al invocador. Para reclamarla, pase ese
mismo puntero exactamente una vez a `Heap.from_raw` con su tipo de elemento
original.

Un heap puede poseer una función o una clausura. Su signatura almacenada incluye
los tipos de parámetro y retorno, los contextos requeridos y si la función puede
suspenderse. Una operación que espera una signatura diferente falla antes de que
se libere la retrollamada almacenada. Una clausura mantiene vivos sus valores
capturados hasta que su último propietario la libera.

Una `List<Heap<T>>` posee cada asignación insertada en ella. Pasar un valor de
heap con nombre a `push` transfiere la responsabilidad de liberar esa asignación,
incluso cuando la función que la envía retorna antes de que se lea la lista.

### Introspección {#introspection}

```verum
h.as_ref() -> &T                   h.as_mut() -> &mut T
h.into_inner() -> T                h.into_raw() -> &unsafe mut T
h.leak() -> &mut T                 // fuga; devuelve ref mut con tiempo de vida estático
h.generation() -> UInt32
h.epoch() -> UInt16
h.capabilities() -> UInt16
h.is_valid() -> Bool
h.is_allocated() / h.is_freed() -> Bool
h.header_generation() / h.header_epoch() / h.header_size()
h.current_epoch() -> UInt16        // la época del encabezado, no la de la referencia
```

### Implementa {#implements}

`Deref`, `DerefMut`, `Drop`, `Clone` (si `T: Clone`),
`Debug`, `Display` (ambos si `T` lo es), `Eq`, `Ord`, `Hash`,
`Default` (si `T: Default`).

La implementación declarada `Heap<T>.clone()` asigna un nuevo `Heap` que
contiene el resultado de `T.clone()`. La nueva asignación no hace que ese
resultado sea recursivamente independiente: las referencias anidadas y los
manejadores `Shared` conservan la compartición especificada por sus propios
contratos de clonación. Véase [profundidad de copia](/es/docs/language/memory-model#copy-depth);
`T: Clone` por sí solo no promete una instantánea profundamente aislada ni soporte
en todos los backends.

El intérprete rechaza una llamada explícita a `Heap.clone()` sobre su
asignación CBGR nativa con un diagnóstico de disposición del portador; las
asignaciones CBGR nativas no admiten `Heap.clone()` en el intérprete.
[Comprobaciones de portador del intérprete](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/method_dispatch.rs).

---

## `Shared<T>` — conteo atómico de referencias {#shared-atomically-ref-counted}

Cada llamada exitosa a `Shared.new(value)` crea una asignación independiente.
Clonar un manejador añade un propietario fuerte de la misma asignación. Si `s`
comienza como el único propietario, `s.ptr_eq(&copy)` devuelve `true` para
`let copy = s.clone();`. El conteo fuerte sube de uno a dos y vuelve a uno cuando
`copy` sale de alcance.

Un módulo que declara su propio `Shared<T>` puede importar el tipo estándar con
`mount core.base.memory.Shared as SharedAllocation;`. En ese módulo,
`SharedAllocation.new(37)` llama al constructor estándar y `Shared.new(36)`
llama al constructor declarado localmente.

```verum
Shared.new(value) -> Shared<T>
Shared.try_new(value) -> Result<Shared<T>, AllocError>
Shared.new_default() -> Shared<T>               // T: Default

s.clone() -> Shared<T>              // incrementa el conteo de referencias
s.downgrade() -> Weak<T>            // no incrementa el conteo fuerte
s.strong_count() -> Int
s.weak_count() -> Int
s.is_unique() -> Bool               // strong == 1; no dice NADA sobre weak
s.get_mut() -> Maybe<&mut T>        // Some cuando strong == 1 Y weak == 0
s.make_unique() -> &mut T           // copia al escribir; T: Clone
s.try_unwrap() -> Result<T, Shared<T>>          // Ok cuando es único
s.ptr_eq(&other) -> Bool            // misma asignación, no mismo valor
s.borrow() -> &T                    s.borrow_mut() -> &mut T
s.generation() -> UInt32            s.epoch() -> UInt16
```

Las dos condiciones difieren: tras una única llamada a `downgrade()`,
`is_unique()` sigue siendo `true` (el conteo fuerte continúa siendo 1) mientras
que `get_mut()` devuelve `Maybe.None` porque existe un observador débil.

`Weak<T>` porta la misma terna y no mantiene vivo el valor:

```verum
Weak.from(&shared) -> Weak<T>
w.upgrade() -> Maybe<Shared<T>>     // Some mientras el destino esté vivo
w.is_alive() -> Bool
w.strong_count() -> Int             w.weak_count() -> Int
```

Copiar un manejador débil incrementa `weak_count()` en uno. Soltar esa copia
libera a un observador. La asignación permanece disponible para otros observadores
después de que caiga el último propietario fuerte, y `upgrade()` devuelve entonces `Maybe.None`.

---

## Protocolo `Allocator` {#allocator-protocol}

```verum
type Allocator is protocol {
    fn alloc(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    fn alloc_zeroed(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    unsafe fn dealloc(&self, ptr: &unsafe Byte) -> Result<(), AllocError>;
    unsafe fn realloc(&self, ptr: &unsafe Byte, old_size: Int, new_size: Int,
               align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
};
```

Dos aspectos de esa signatura son fundamentales:

* el protocolo recibe **`size` y `align` por separado**, no un `Layout` —
  `Layout` es un tipo auxiliar utilizado por el código de contenedores, no parte
  de este protocolo;
* `alloc` devuelve una **terna** `(ptr, generation, epoch)`, no un puntero
  desnudo. Esos son los componentes de puntero, generación y época
  necesarios para construir un `ThinRef` validado directamente a partir de la
  respuesta del asignador en lugar de volver a leer el encabezado.

`GlobalAllocator` es la implementación predeterminada; reenvía a
`cbgr_alloc` y compañía más abajo.

### `Layout` {#layout}

```verum
type Layout is {
    public size_:  Int,   // bytes
    public align_: Int,   // bytes (potencia de 2)
};

implement Layout {
    fn new<T>() -> Layout                                   // T.size, T.alignment
    fn from_size_align(size: Int, align: Int) -> Layout     // entra en pánico con entrada inválida
    fn try_from_size_align(size: Int, align: Int)
        -> Result<Layout, AllocError>                        // falible
    fn from_size(size: Int) -> Layout                       // alineación natural
    fn size(&self) -> Int
    fn align(&self) -> Int
    fn repeat(&self, n: Int) -> Layout                      // disposición de [T; N]
    fn try_repeat(&self, n: Int) -> Result<Layout, AllocError>
    fn extend(&self, other: Layout) -> Layout               // disposición secuencial
    fn try_extend(&self, other: Layout) -> Result<Layout, AllocError>
}
```

`from_size_align` entra en pánico ante una alineación inválida (no positiva o que
no sea potencia de 2) o un tamaño negativo — use `try_from_size_align` en
cualquier frontera de confianza (FFI, entrada deserializada).

### `AllocError` {#allocerror}

```verum
type AllocError is
    | OutOfMemory        { public requested: Int }
    | InvalidSize        { public size: Int }
    | InvalidAlignment   { public alignment: Int }
    | MmapFailed         { public code: Int }
    | MunmapFailed       { public code: Int }
    | PageExhausted
    | InvalidPointer
    | CapacityOverflow   { public requested: Int }
    | UnsupportedOs      { public op: Text }
    | AllocationTooLarge { public requested: Int, public max_size: Int }
    ;

e.message() -> Text          // legible por humanos
```

Implementa `Display` (enruta mediante `.message()`), `Debug` y `Eq`
(por variante; las variantes con carga útil comparan sus cargas útiles).

### Asignador predeterminado — `cbgr_alloc` {#default-allocator-cbgralloc}

```verum
fn cbgr_alloc(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
fn cbgr_alloc_zeroed(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
unsafe fn cbgr_dealloc(ptr: &unsafe Byte) -> Result<(), AllocError>
unsafe fn cbgr_realloc(ptr: &unsafe Byte, old_size: Int, new_size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
```

La liberación y el redimensionamiento sin procesar requieren un alcance `unsafe`.
El invocador posee exclusivamente el bloque vivo, proporciona su tamaño original al
redimensionar y finaliza todos los usos de la dirección anterior en caso de éxito.
Un redimensionamiento fallido deja disponible la asignación original. `cbgr_dealloc`
lee el tamaño desde el encabezado de asignación.

### Asignador con alcance de contexto {#context-scoped-allocator}

Una función declara `using [AllocationContext]` para usar el asignador de un invocador. Vincule la instancia con `provide AllocationContext = AllocationProvider.new(&allocator as &dyn Allocator);`. Un alcance anidado puede suministrar su propia instancia. Salir de ese alcance restaura el proveedor envolvente.

`alloc`, `alloc_zeroed` y `realloc` devuelven un puntero en crudo escribible, la generación de asignación y la época. Devuelva el puntero al mismo asignador. Para un `MemStackAllocator`, `reset()` deja los bytes reservados disponibles para su reutilización y `shutdown()` libera el bloque de respaldo. Termine de usar cualquier puntero pendiente primero. La arena tiene un único propietario. Soltarla libera el bloque de respaldo.

```verum
mount core.base.result.Result;
mount core.intrinsics.runtime.mem_raw.{load_byte, store_byte};
mount core.mem.allocator.{AllocationContext, AllocationProvider, Allocator, AllocError, GlobalAllocator};

fn write_byte() -> Result<Int, AllocError> using [AllocationContext] {
    let (ptr, _, _) = AllocationContext.alloc_zeroed(8, 8)?;
    store_byte(ptr as Int, 73);
    let value = load_byte(ptr as Int);
    unsafe { AllocationContext.dealloc(ptr) }?;
    Result.Ok(value)
}

fn with_global_allocator() -> Result<Int, AllocError> {
    let global: GlobalAllocator = GlobalAllocator;
    provide AllocationContext = AllocationProvider.new(&global as &dyn Allocator);
    write_byte()
}
```

Las escrituras crudas de ancho fijo (`store_byte`, `store_i32`, `store_i64` y `*ptr = value` directo) rastrean de forma nativa los permisos de escritura de ranuras locales tanto en el Nivel 1 AOT como en el Nivel 0, rechazando escrituras mediante punteros derivados de préstamos de solo lectura mientras preservan los permisos de escritura de asignaciones retenidas a través de `retain_copy`.

### Estadísticas de montículo de losas {#slab-heap-statistics}

`AllocatorLocalHeap.new(thread_id)` crea un montículo explícito (junto con
`TieredAllocator`, `SimpleAllocator` y `MemStackAllocator`). Su instantánea
`stats() -> AllocStats` cuenta asignaciones exitosas, desasignaciones,
mapeos grandes directos, bytes acumulados solicitados y páginas de losas mapeadas
actualmente. El `mapped_slab_pages()` de ámbito de proceso cuenta los mapeos de
losas en todos estos montículos. Una página vacía puede permanecer mapeada para
su reutilización. Llame a `release_empty_pages()` sobre el propietario para
recolectar ranuras devueltas y desmapear páginas vacías. El resultado exitoso
indica el número de páginas liberadas.

Para un bloque vivo obtenido directamente de `cbgr_alloc` o `cbgr_realloc`, la función insegura `get_header_from_ptr` lee su encabezado CBGR en línea.

---

## Alineación {#alignment}

```verum
fn align_up(value: Int, align: Int) -> Int      // core.mem.allocator
fn align_down(value: Int, align: Int) -> Int    // core.mem.allocator
fn aligned_size(size: Int, align: Int) -> Int   // core.mem.size_class
```

No existe `is_aligned(value, align)` — compruébelo como
`align_down(value, align) == value`. Los predicados a nivel de puntero residen en
`core.intrinsics.memory` (`ptr_is_aligned`, `ptr_is_aligned_to`).

---

## Punteros de riesgo {#hazard-pointers}

Un lector llama a `acquire_hazard(ptr)`, vuelve a comprobar la fuente compartida que suministró el puntero y mantiene vivo el `HazardGuard` devuelto durante todo el acceso. Cada hilo puede mantener ocho guardias. Soltar un guardia libera su ranura para reutilización inmediata, en cualquier orden. El método consumidor `guard.release()` finaliza la protección explícitamente, y `guard.release_in_place()` limpia la publicación de forma idempotente (utilizado por los destructores de envoltorios como `ThinRefGuard<T>`).

El hilo propietario retira la asignación de la publicación compartida antes de llamar exactamente una vez a `unsafe { retire_hazard(ptr, size); }`. Pase un bloque obtenido de `core.mem.allocator.cbgr_alloc` o del intrínseco de bajo nivel `core.intrinsics.runtime.cbgr.cbgr_allocate` y su tamaño positivo original. Un barrido libera el almacenamiento CBGR subyacente después de que se haya soltado el último guardia que protege la dirección. `force_reclaim_all()` explora retiros pendientes de todos los hilos. `cleanup_thread_hazards()` libera el registro del hilo invocador. Los guardias que permanecen vivos continúan protegiendo sus asignaciones.

La desreferenciación comprobada mediante `ThinRef<T>.try_deref(&self) -> Result<ThinRefGuard<T>, UseAfterFreeError>` o `deref_thin<T>(thin: &ThinRef<T>) -> Result<ThinRefGuard<T>, UseAfterFreeError>` devuelve una guarda `affine` acotada al ámbito `ThinRefGuard<T>` (que implementa `Deref<Target = T>`, `as_ref`, `as_ptr`, `release` y `Drop`). Tras rechazar punteros nulos y la ausencia de capacidad de lectura, `try_deref` publica un puntero de riesgo con ordenamiento `SeqCst` antes de ejecutar la validación completa de generación y época en todos los niveles de ejecución incluido AOT (sin atajos que solo comprueben nulidad), y conserva la ranura de riesgo publicada dentro de `ThinRefGuard<T>` durante todas las lecturas hasta descartar la guarda. Los préstamos derivados mediante `*guard` o `guard.as_ref()` quedan vinculados estáticamente al ámbito de la guarda (`E312` rechaza préstamos que escapen). `Heap<T>.drop` y `cbgr_dealloc` coordinan el retiro mediante `core.mem.hazard`: la generación se revoca de inmediato mientras la destrucción de la carga útil y la desasignación física se difieren hasta que se liberen todas las guardas de riesgo activas, reclamándose de forma determinista al descartarse la última guarda protectora.

### API de dominio de riesgo, guardia y retiro CBGR {#hazard-domain-guard-and-cbgr-retirement-api}

`HazardGuard`, `HazardStats`, `acquire_hazard`, `retire_hazard`, `hazard_stats` y `force_reclaim_all` se reexportan en `core.mem`. Importe `HazardDomain`, `GLOBAL_HAZARD_DOMAIN`, `hazard_domain_active`, `retire_cbgr_raw`, `retire_cbgr_with_drop`, `cleanup_thread_hazards` y las constantes de ajuste directamente desde `core.mem.hazard`.

```verum
// Manejador de dominio de riesgo global del proceso (importar desde core.mem.hazard)
public type HazardDomain is {};
public const GLOBAL_HAZARD_DOMAIN: HazardDomain = HazardDomain {};

implement HazardDomain {
    public fn advance_epoch(&self) -> Int;   // fetch-add AcqRel; devuelve la época anterior
    public fn current_epoch(&self) -> Int;   // carga Acquire
}

// Comprobación rápida: true en cuanto algún hilo haya publicado un puntero de riesgo
public fn hazard_domain_active() -> Bool;

// Guardia afín de publicación en una sola ranura
public type affine HazardGuard is { ... };

implement HazardGuard {
    public fn ptr(&self) -> &unsafe Byte;
    public fn is_protecting(&self, ptr: &unsafe Byte) -> Bool;
    public fn release(self);
    public fn release_in_place(&mut self);   // idempotente; dispara reclamación si hay retiros pendientes
}

// Adquisición, retiro, reclamación y limpieza por hilo
public fn acquire_hazard(ptr: &unsafe Byte) -> HazardGuard;
public unsafe fn retire_hazard(ptr: &unsafe Byte, size: Int);
public unsafe fn retire_cbgr_raw(ptr: &unsafe Byte);
public unsafe fn retire_cbgr_with_drop(ptr: &unsafe mut Byte, drop_fn: async fn(&unsafe mut Byte));
public fn force_reclaim_all();
public fn cleanup_thread_hazards();
```

| Función | Comportamiento |
|---|---|
| `retire_hazard(ptr, size)` | Invalida la generación CBGR y encola `ptr` (obtenido de `cbgr_alloc` o `core.intrinsics.runtime.cbgr.cbgr_allocate`) para un `cbgr_deallocate` diferido; dispara `force_reclaim_all()` al alcanzar `RETIRED_THRESHOLD`. Entra en pánico si `ptr` es nulo o `size <= 0`. |
| `retire_cbgr_raw(ptr)` | Utilizado por `cbgr_dealloc`. Toma ruta rápida directa hacia `cbgr_deallocate` cuando ningún dominio de riesgo está activo; en caso contrario revoca la generación (`SeqCst`) y libera de inmediato si está desprotegido, o encola si algún `HazardGuard` activo protege `ptr`. |
| `retire_cbgr_with_drop(ptr, drop_fn)` | Utilizado por `Heap<T>.drop`. Revoca primero la generación (`SeqCst`), luego ejecuta `drop_fn(ptr)` y `cbgr_deallocate` de inmediato si está desprotegido, o difiere tanto la destrucción de la carga útil como la desasignación hasta que se suelte el último guardia protector. |
| `GLOBAL_HAZARD_DOMAIN.advance_epoch()` / `current_epoch()` | Avanza o lee atómicamente el contador de épocas del dominio de riesgo (`AcqRel` / `Acquire`). |

### Observabilidad — `HazardStats` {#observability-hazardstats}

```verum
type HazardStats is {
    protected_count: Int,    // direcciones protegidas no nulas distintas en todos los hilos
    retired_count:   Int,    // retiros pendientes en todos los hilos
    thread_count:    Int,    // hilos registrados
};

fn hazard_stats() -> HazardStats;

implement HazardStats {
    fn needs_reclaim(&self) -> Bool {
        self.retired_count >= RETIRED_THRESHOLD
    }
    fn estimated_retired_bytes(&self, avg_size: Int) -> Int {
        self.retired_count * avg_size
    }
}
```

### Constantes {#constants}

```verum
const HAZARD_POINTERS_PER_THREAD: Int = 8;      // número de ranuras por hilo
const RETIRED_THRESHOLD:          Int = 64;     // amortiza el costo de barrido
const MAX_THREADS:                Int = 256;    // límite global
```

---

## Gestor de épocas {#epoch-manager}

Un único gestor global, accesible a través de la variable estática `GLOBAL_EPOCH`
en lugar de mediante un constructor `global()`:

```verum
static mut GLOBAL_EPOCH: EpochManager;

implement EpochManager {
    fn current_epoch(&self) -> UInt64;
    fn increment_epoch(&mut self) -> UInt64;
    fn wraparound_count(&self) -> Int;
    fn register_callback(&mut self, callback: EpochCallback) -> Int;
    fn unregister_callback(&mut self, id: Int) -> Bool;
    fn register_revocation_callback(&mut self, cb: RevocationCallback) -> Int;
    fn unregister_revocation_callback(&mut self, id: Int) -> Bool;
}

// Envoltorios a nivel de módulo sobre la misma variable estática — prefiera estos.
fn current_epoch() -> UInt64
fn wraparound_count() -> Int
fn register_epoch_callback(callback: EpochCallback) -> Int
fn unregister_epoch_callback(id: Int) -> Bool
fn register_revocation_callback(callback: RevocationCallback) -> Int
fn unregister_revocation_callback(id: Int) -> Bool

type EpochCallback is fn(UInt64);
type RevocationCallback is fn(&unsafe Byte, UInt32, UInt32, UInt16);
```

Los contadores globales de época y desbordamiento circular se leen del mismo gestor que registra los cambios de generación. Un avance actualiza los contadores antes de invocar las retrollamadas registradas. El gestor toma una instantánea de su lista de retrollamadas bajo el bloqueo y libera el bloqueo antes de invocarlas. Eliminar una retrollamada impide que se una a instantáneas posteriores.

`MemHeaderView.from_header(&header)` captura los indicadores de asignación cuando se crea la instantánea. Llamar a `flags()` sobre esa instantánea devuelve el valor capturado después de cambios posteriores en el encabezado.

La coincidencia de épocas es una parte independiente de la validación de instantáneas.
El asignador puente del intérprete y el asignador CBGR nativo usan un emisor de
generación acotado: la asignación rechaza el agotamiento en lugar de dar la vuelta,
y retirar una asignación establece su generación en cero. Una solicitud explícita
de generación usa el mismo emisor y provoca un fallo en tiempo de ejecución cuando
se agota; no revoca asignaciones existentes. Estas reglas no hacen que los metadatos
liberados sean seguros para acceder.

Para el gestor de épocas de la biblioteca estándar:

* el contador es **`UInt64`**, pero solo sus 16 bits bajos llegan a una
  referencia — esa es la mitad `EPOCH_MAX: UInt16 = 0xFFFF` de
  `epoch_and_caps`;
* avanza cuando algo llama a `increment_epoch()`, no con un temporizador.
  `DEFAULT_SYNC_INTERVAL = 1000` es un conteo de **comprobaciones** entre
  recargas en el `EpochCache` por hilo, no milisegundos.

```verum
type EpochCache is { cached_epoch: UInt64, checks_since_sync: Int,
                     sync_interval: Int };

fn get_thread_epoch_cache() -> &mut EpochCache;
fn cached_epoch() -> UInt64;
fn invalidate_epoch_cache();

// Controles deterministas de época exclusivos para pruebas
fn reset_for_tests();
fn increment_epoch_for_tests() -> UInt64;
```

---

## Capacidades {#capabilities}

`core.mem.capability` (reexportado por completo en `core.mem`) define el retículo monótono de capacidades transportado en los 16 bits bajos de cada `ThinRef` y `FatRef`. Las capacidades solo pueden atenuarse (estrecharse): una vez eliminado, un derecho no puede restaurarse sin crear una nueva referencia desde un propietario con mayor privilegio.

```verum
// Los indicadores de bits en crudo, uno por capacidad.
const CAP_READ:      UInt16 = 1 << 0;
const CAP_WRITE:     UInt16 = 1 << 1;
const CAP_EXECUTE:   UInt16 = 1 << 2;
const CAP_DELEGATE:  UInt16 = 1 << 3;
const CAP_REVOKE:    UInt16 = 1 << 4;
const CAP_BORROWED:  UInt16 = 1 << 5;
const CAP_MUTABLE:   UInt16 = 1 << 6;
const CAP_NO_ESCAPE: UInt16 = 1 << 7;
const CAP_ALL:       UInt16 = 0x00FF;   // bits 8..15 sin asignar

// Combinaciones con nombre, definidas en términos de los bits anteriores.
const CAP_READ_ONLY:     UInt16 = CAP_READ;
const CAP_READ_WRITE:    UInt16 = CAP_READ | CAP_WRITE;
const CAP_OWNED:         UInt16 = CAP_READ | CAP_WRITE | CAP_DELEGATE
                                | CAP_REVOKE | CAP_MUTABLE;
const CAP_BORROW_SHARED: UInt16 = CAP_READ | CAP_BORROWED;
const CAP_BORROW_MUT:    UInt16 = CAP_READ | CAP_WRITE | CAP_BORROWED
                                | CAP_MUTABLE;
const CAP_EXECUTABLE:    UInt16 = CAP_READ | CAP_EXECUTE;

// Envoltorio con seguridad de tipos sobre los ocho bits de capacidad de memoria.
public type MemCapability is
    | Read | Write | Execute | Delegate
    | Revoke | Borrowed | Mutable | NoEscape
    ;

implement MemCapability {
    public fn to_bit(&self) -> UInt16;
    public fn is_present(&self, flags: UInt16) -> Bool;
}
```

### Ayudantes de capacidad (`core.mem.capability`) {#capability-helpers-core-mem-capability}

Todas las funciones auxiliares siguientes se reexportan desde `core.mem`:

| Categoría | Función | Semántica |
|---|---|---|
| **Contención** | `has_capability(flags: UInt16, cap: UInt16) -> Bool` | `true` cuando `(flags & cap) != 0`. |
| **Contención** | `has_all_capabilities(flags: UInt16, required: UInt16) -> Bool` | `true` cuando cada bit en `required` está presente en `flags`. |
| **Atenuación** | `attenuate(flags: UInt16, mask: UInt16) -> UInt16` | Conserva solo los bits en `flags & mask` (estrechamiento monótono). |
| **Atenuación** | `remove_capability(flags: UInt16, to_remove: UInt16) -> UInt16` | Limpia los bits especificados (`flags & !to_remove`). |
| **Predicados** | `can_delegate(flags: UInt16) -> Bool` | Comprueba `CAP_DELEGATE`. |
| **Predicados** | `can_revoke(flags: UInt16) -> Bool` | Comprueba `CAP_REVOKE`. |
| **Predicados** | `is_borrowed(flags: UInt16) -> Bool` | Comprueba `CAP_BORROWED`. |
| **Predicados** | `can_mutate(flags: UInt16) -> Bool` | Requiere **ambos** `CAP_MUTABLE` y `CAP_WRITE`. |
| **Predicados** | `can_execute(flags: UInt16) -> Bool` | Comprueba `CAP_EXECUTE`. |
| **Delegación** | `delegate_capability(parent_caps: UInt16, requested: UInt16) -> Maybe<UInt16>` | Devuelve `Maybe.Some(requested)` si y solo si `can_delegate(parent_caps)` y `has_all_capabilities(parent_caps, requested)`; en caso contrario `Maybe.None`. |
| **Revocación** | `revoke_capability(caps: UInt16, to_revoke: UInt16) -> Maybe<UInt16>` | Devuelve `Maybe.Some(caps & !to_revoke)` si y solo si `can_revoke(caps)`; en caso contrario `Maybe.None`. |
| **Preajustes** | `owned_capabilities() -> UInt16` | Devuelve `CAP_OWNED`. |
| **Preajustes** | `shared_borrow_capabilities() -> UInt16` | Devuelve `CAP_BORROW_SHARED`. |
| **Preajustes** | `mutable_borrow_capabilities() -> UInt16` | Devuelve `CAP_BORROW_MUT`. |
| **Validación** | `validate_read(flags: UInt16) -> Bool` | Requiere `CAP_READ`. |
| **Validación** | `validate_write(flags: UInt16) -> Bool` | Requiere tanto `CAP_WRITE` como `CAP_MUTABLE`. |
| **Validación** | `validate_execute(flags: UInt16) -> Bool` | Requiere `CAP_EXECUTE`. |
| **Empaquetado** | `pack_epoch_caps(epoch: UInt16, capabilities: UInt16) -> UInt32` | Empaqueta la época en los bits 16..31 y las capacidades en los bits 0..15. |
| **Empaquetado** | `unpack_epoch(epoch_and_caps: UInt32) -> UInt16` | Extrae la época de los 16 bits superiores de una palabra de referencia. |
| **Empaquetado** | `unpack_caps(epoch_and_caps: UInt32) -> UInt16` | Extrae las capacidades de los 16 bits inferiores de una palabra de referencia. |

```verum
mount core.mem.{
    MemCapability, CAP_OWNED, CAP_READ_ONLY, CAP_WRITE,
    delegate_capability, revoke_capability, pack_epoch_caps, unpack_epoch, unpack_caps,
};

fn main() {
    let sub = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(MemCapability.Read.is_present(sub));
    assert(!MemCapability.Write.is_present(sub));
    assert(delegate_capability(sub, CAP_READ_ONLY).is_none()); // sin CAP_DELEGATE

    let ro_owner = revoke_capability(CAP_OWNED, CAP_WRITE).unwrap();
    let packed = pack_epoch_caps(7_u16, ro_owner);
    assert_eq(unpack_epoch(packed), 7_u16);
    assert_eq(unpack_caps(packed), ro_owner);
}
```

Incrustadas en los 16 bits **bajos** del campo `epoch_and_caps` de las
referencias — `unpack_caps` es `(epoch_and_caps & 0xFFFF) as UInt16`.
`Database with [Read]` compila a una referencia con solo `CAP_READ`
activado; los intentos de llamar a un método de escritura chocan con una
comprobación en tiempo de compilación contra el conjunto de capacidades requerido
por el método.

---

## `GenerationalArena` {#generationalarena}

Una **arena incremental sobre bytes**, no un mapa de ranuras: no es genérica,
devuelve direcciones en crudo (`Int`) en lugar de manejadores tipados y no existen
`ArenaHandle`, `insert`, `get` ni `remove`. Nada se libera de forma individual —
`reset()` libera los bloques retirados, reutiliza el búfer activo e incrementa un
único contador de generación compartido para invalidar de golpe toda referencia
pendiente hacia la arena.

```verum
type GenerationalArena is { ... };

GenerationalArena.new(capacity: Int) -> GenerationalArena
GenerationalArena.with_config(config: ArenaConfig) -> GenerationalArena

a.alloc(size: Int) -> Int                        // dirección; 0 en caso de fallo
a.alloc_aligned(size: Int, alignment: Int) -> Int // sin crecimiento automático en esta ruta
a.reset()                     // libera bloques retirados, reutiliza el búfer activo e incrementa la generación
a.destroy()                   // libera todos los bloques y marca la arena como destruida

a.generation() -> Int         a.used() -> Int        a.capacity() -> Int
a.remaining() -> Int          a.alloc_count() -> Int a.reset_count() -> Int
a.is_destroyed() -> Bool      a.contains_ptr(ptr: Int) -> Bool

// Guarda y revierte una posición incremental entre bloques dentro de una generación.
type ArenaSnapshot is { ... };
a.snapshot() -> ArenaSnapshot
a.restore(snap: ArenaSnapshot) -> Bool     // false si está obsoleta o si intervino reset()
```

### Crecimiento por bloques fijos {#chunked-pinning-growth}

`GenerationalArena.new(capacity)` crea una arena de tamaño fijo mediante
`ArenaConfig.fixed(capacity)`. Cuando se construye con un `ArenaConfig`
extensible (como `ArenaConfig.default()` o
`ArenaConfig.custom(initial, max, growth)`), `alloc(size)` emplea
**crecimiento por bloques fijos** (*chunked pinning growth*): cuando el bloque
activo no puede satisfacer una solicitud, la arena asigna un bloque nuevo
inicializado a cero y fija el bloque anterior en su lugar en vez de reubicar o
liberar la memoria previa. Por consiguiente, los punteros en crudo existentes y
los manejadores internos `ArenaRegion` permanecen válidos en sus direcciones
exactas a través del crecimiento hasta que se reviertan mediante `restore()`,
se invaliden mediante `reset()` o se liberen mediante `destroy()`.

- `alloc(size)` crece hasta `config.max_capacity` sumando todos los bloques
  activos y retirados; establecer `max_capacity == 0` en `ArenaConfig.custom`
  selecciona **crecimiento sin límite** (limitado únicamente por la asignación
  del SO y los límites enteros).
- `alloc_aligned(size, alignment)` **no** dispara el crecimiento automático —
  devuelve `0` cuando la asignación alineada supera la capacidad del bloque
  activo (o cuando `alignment` no es positivo o no es potencia de dos). Dimensione
  previamente la capacidad inicial cuando las asignaciones requieran una
  alineación superior a `ARENA_ALIGNMENT`.
- `used()` y `capacity()` informan los totales en **todos los bloques vivos**
  (el bloque activo más los bloques retirados fijos).
- `remaining()` informa los bytes restantes del **bloque activo** antes del
  crecimiento (`active_capacity - active_used`).
- `contains_ptr(ptr)` comprueba la contención de la dirección tanto en el bloque
  activo como en todos los bloques retirados fijos (solo comprobación de
  dirección; no valida la generación).

### Instantáneas, reinicio y destrucción {#snapshots-reset-and-teardown}

`snapshot()` captura la posición de la arena entre bloques (bytes totales usados,
índice del bloque activo, desplazamiento dentro del bloque activo, contador de
asignaciones, generación y revisión de rebobinado). `restore(snap)` rebobina a
través de límites de bloques cuando la arena creció después de la instantánea:
libera el bloque activo y cualquier bloque retirado más reciente, restablece el
bloque de la instantánea como activo y retrocede su puntero incremental y
`alloc_count`. `restore` devuelve `false` si la instantánea está obsoleta
(arena distinta, `reset()` o `destroy()` intermedios, o una instantánea de una
rama de rebobinado descartada).

`restore` rebobina **sin** incrementar la generación, por lo que las referencias
en crudo al intervalo revertido pasan a ser inválidas por dirección (y los
bloques liberados se desmapean) sin provocar un fallo en la comprobación de
generación CBGR; los manejadores internos `ArenaRegion` también registran
revisiones de rebobinado para que las asignaciones descartadas nunca revivan.
`reset()` es la operación que avanza la generación para que CBGR detecte
referencias obsoletas: libera todos los bloques retirados, pone a cero su
contabilidad, reinicia a `0` el puntero incremental y `alloc_count` del búfer
activo manteniéndolo mapeado para su reutilización, e incrementa `generation` y
`reset_count`.

`GenerationalArena` no tiene implementación de `Drop`: llame explícitamente a
`destroy()` para liberar tanto los bloques retirados como el búfer activo y
marcar la arena como destruida (`is_destroyed() == true`).

`GenerationalArena` **no** implementa `Allocator` — para instalar un asignador
incremental en un alcance, utilice `MemStackAllocator` (véase
[el asignador con alcance de contexto](#context-scoped-allocator)).

Las arenas son la elección idiomática para:
- Árboles AST (tiempos de vida del analizador sintáctico)
- Objetos de motor de videojuegos (con alcance de fotograma)
- Datos con alcance de solicitud (tareas de servidor web)

### Configuración — `ArenaConfig` {#configuration-arenaconfig}

```verum
type ArenaConfig is {
    initial_capacity: Int,    // bytes
    max_capacity:     Int,    // bytes; 0 = crecimiento sin límite
    growth_factor:    Int,    // porcentaje; 200 = duplicar al crecer
};
```

| Constructor | Inicial / máx. / crecimiento |
|---|---|
| `ArenaConfig.default()` | 64 KiB / 256 MiB / 200% (2×) |
| `ArenaConfig.fixed(capacity: Int)` | `capacity` / `capacity` / 100% (sin crecimiento) |
| `ArenaConfig.custom(initial, max, growth)` | bytes explícitos; `max == 0` permite crecimiento sin límite |

### Errores — `ArenaError` {#errors-arenaerror}

```verum
type ArenaError is
    | OutOfMemory       { requested: Int, available: Int }
    | ExceedsMaxCapacity { requested: Int, max: Int }
    | InvalidAlignment   { alignment: Int }
    | AlreadyDestroyed
    ;

e.message() -> Text                  // formateador legible por humanos
```

Implementa `Display` (enruta mediante `.message()`), `Debug` (representa la
variante y las llaves de carga útil), `PartialEq` y `Eq`.

### Constantes {#constants-1}

```verum
const DEFAULT_ARENA_CAPACITY: Int = 65_536;       // 64 KiB
const MAX_ARENA_CAPACITY:     Int = 268_435_456;  // 256 MiB
const DEFAULT_GROWTH_FACTOR:  Int = 200;          // 200% = doble
const ARENA_ALIGNMENT:        Int = 8;            // palabra de 64 bits
const ARENA_GEN_INITIAL:      Int = 1;            // coincide con GEN_INITIAL de CBGR
```

---

## Asignador de segmentos (interno) {#segment-allocator-internal}

```verum
// Constantes de particionamiento
const SEGMENT_SIZE:           Int = 32 * 1024 * 1024;   // 32 MiB
const SLICE_SIZE:             Int = 64 * 1024;          // 64 KiB
const SLICES_PER_SEGMENT:     Int = 512;                // 32 MiB ÷ 64 KiB
const SEGMENT_ALIGN:          Int = SEGMENT_SIZE;
const SMALL_PAGE_SIZE:        Int = SLICE_SIZE;
const MEDIUM_PAGE_SIZE:       Int = 8 * SLICE_SIZE;     // 512 KiB
const LARGE_PAGE_THRESHOLD:   Int = MEDIUM_PAGE_SIZE;

// Bytes de estado de porción
const SLICE_FREE:             UInt8 = 0;
const SLICE_USED:             UInt8 = 1;
const SLICE_SPAN_START:       UInt8 = 2;
const SLICE_SPAN_CONTINUE:    UInt8 = 3;

// Clases de segmento
const SEGMENT_NORMAL:         UInt8 = 0;
const SEGMENT_HUGE:           UInt8 = 1;

type Segment is MemSegment;             // alias
type SegmentError is
    | MmapFailed   { code: Int }
    | MunmapFailed { code: Int }
    | OutOfMemory
    | UnsupportedOs { op: Text }
    ;

fn segment_alloc(thread_id: UInt64) -> Result<&mut MemSegment, SegmentError>;
fn segment_free(seg: &mut MemSegment);
fn segment_abandon(seg: &mut MemSegment);
fn ptr_to_segment(ptr: &unsafe Byte) -> &MemSegment;
fn get_segment_stats() -> SegmentStats;   // junto con SliceInfo por porción
```

Las asignaciones se agrupan en `BIN_COUNT` (73) clases de tamaño espaciadas a
intervalos de ~12.5% (`SIZE_CLASSES`, `BIN_HUGE`, `BIN_FULL`, `QUEUE_COUNT`,
`SMALL_SIZE_MAX`, `MEDIUM_SIZE_MAX`, `LARGE_SIZE_MAX`,
`HUGE_SIZE_THRESHOLD`, `PageKind`, `SizeClassStats` y los auxiliares
`size_to_bin`, `bin_to_size`, `slices_for_bin`, `page_size_for_bin`,
`blocks_per_page`, `aligned_size`, `is_small_size`, `is_medium_size`,
`is_large_size`, `is_huge_size`, `page_kind_for_bin`, `optimal_bin`,
`fragmentation_percent` en `size_class.vr`). Los objetos pequeños provienen de
segmentos locales al hilo mediante `segment_alloc`; las asignaciones medianas /
grandes se contabilizan por separado.

---

## `LocalHeap` {#localheap}

```verum
type LocalHeap is { ... };

// Ciclo de vida
init_thread_heap() -> Result<(), HeapError>
shutdown_thread_heap()
unsafe fn get_heap() -> Result<&mut LocalHeap, HeapError>;

// Claves de codificación de punteros de lista libre (reexportadas desde `core.mem`)
init_encoding_keys()
encoding_keys_are_seeded() -> Bool

// Asignación (Nivel 0: mediante `cbgr_alloc` de CBGR en lugar de directamente)
heap_alloc(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_alloc_zeroed(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_free(ptr: &unsafe Byte) -> Result<(), HeapError>
heap_free_validated(ptr: &unsafe Byte, gen: UInt32, epoch: UInt16)
    -> Result<(), HeapError>

// Observabilidad
get_heap_stats() -> HeapStats
```

`heap_alloc` devuelve `(ptr, generation, epoch)`. Para una asignación de losa, la generación es la generación base de la página más su contador de ranuras. Una asignación enorme dedicada toma ambos valores del encabezado del segmento. Pase la generación y época guardadas a `heap_free_validated`. Cada operación de montículo toma prestado el montículo del hilo actual durante la llamada. Un invocador que tome una referencia mutable con `get_heap` debe liberarla antes de la siguiente operación de montículo o el apagado. La primera asignación obtiene del SO el ID del hilo actual. Un ID no disponible produce `ThreadIdUnavailable`. Leer estadísticas deja intacto un montículo sin inicializar.

`init_encoding_keys()` inicializa la clave de codificación de punteros del montículo del proceso (`ENCODE_KEY`) desde la fuente de entropía del SO mediante `core.sys.common.random_bytes`, con un reintento acotado de 2 intentos para obtener una clave no nula e instalación mediante comparación e intercambio atómico (`AcqRel`/`Acquire`). La llamada es idempotente y cada página de losa inicializada conserva su clave seleccionada, por lo que reintentar la fuente de entropía no puede invalidar enlaces existentes de la lista libre. `encoding_keys_are_seeded() -> Bool` es un predicado de estado de 1 bit que informa si la clave de codificación de punteros del montículo del proceso ya ha sido inicializada sin revelar ningún bit de la clave. Ambas funciones se reexportan desde `core.mem`.

### `HeapStats` {#heapstats}

```verum
type HeapStats is {
    alloc_count:     UInt64,
    dealloc_count:   UInt64,
    bytes_allocated: UInt64,
    bytes_freed:     UInt64,
    live_count:      UInt64,
    live_bytes:      UInt64,
    pages_in_use:    UInt32,
    segments_owned:  UInt32,
};

HeapStats.new() -> HeapStats   // todos los campos en cero — inicializador de arranque
```

### Errores — `HeapError` {#errors-heaperror}

```verum
type HeapError is
    | OutOfMemory
    | PageExhausted
    | ThreadIdUnavailable
    | InvalidPointer
    | InvalidSize        { size: Int }
    | InvalidAlignment   { alignment: Int }
    | SegmentError       { inner: SegmentError }    // From<SegmentError>
    | UseAfterFree
    ;
```

| | |
|---|---|
| `e.message() -> Text` | legible por humanos |
| `HeapError.from(seg_err: SegmentError) -> HeapError` | impl de `From` |

Implementa `Display` (enruta mediante `.message()`), `Debug` y `Eq`
(por variante; las variantes con carga útil comparan sus cargas útiles).

### Constantes {#constants-2}

```verum
const DIRECT_LOOKUP_SIZE:        Int    = 129;   // wsize 0..128 (ruta rápida libre de bloqueos)
const PAGE_HEADER_SIZE:          Int    = 128;   // declarado en size_class.vr,
                                                 // donde lo usa blocks_per_page

const PAGE_FLAG_IN_FULL_QUEUE:   UInt16 = 0x0001;
const PAGE_FLAG_HAS_ALIGNED:     UInt16 = 0x0002;
const PAGE_FLAG_ZERO_INIT:       UInt16 = 0x0004;
```

Cada hilo posee su montículo. Una liberación entre hilos añade el bloque devuelto a la lista atómica de su página propietaria.

Cada página de losas reserva 128 bytes (`PAGE_HEADER_SIZE`) para su
`HeapPageHeader`. Su almacenamiento contiguo de bloques va seguido de un byte de
generación por bloque. `blocks_per_page(bin)` tiene en cuenta ambas regiones. Una
página de 64 KiB aloja 7,267 bloques de ocho bytes.

`PageQueue.peek()` devuelve la dirección mapeada de la página frontal. Los métodos inseguros `push_front`, `push_back` y `remove` requieren una cola de propiedad exclusiva. Una página enlazada debe permanecer mapeada en la misma dirección hasta su eliminación. Eliminar una página que pertenece a otra cola devuelve `false` y preserva ambas colas.

---

## Tipos de error de CBGR {#cbgr-error-types}

La superficie de validación de referencias devuelve dos tipos de error: el registro `UseAfterFreeError` y el tipo suma de 4 variantes `RevocationError`.

### `UseAfterFreeError` — tipo registro {#useafterfreeerror-record-type}

```verum
public type UseAfterFreeError is {
    expected_gen:   UInt32,
    expected_epoch: UInt16,
    actual:         Maybe<(UInt32, UInt16)>,
    type_name:      Text,
    description:    Text,
};

implement UseAfterFreeError {
    public fn new(
        expected_gen: UInt32, actual_gen: UInt32,
        expected_epoch: UInt16, actual_epoch: UInt16,
        type_name: Text,
    ) -> UseAfterFreeError;
    public fn null_pointer(type_name: Text) -> UseAfterFreeError;
    public fn capability_violation(capability: Text, type_name: Text) -> UseAfterFreeError;

    public fn expected_snapshot(&self) -> (UInt32, UInt16);
    public fn actual_snapshot(&self) -> Maybe<(UInt32, UInt16)>;
    public fn type_name(&self) -> &Text;
    public fn message(&self) -> Text;
}
```

`expected_snapshot()` devuelve la generación y la época almacenadas en la referencia.
`actual_snapshot()` devuelve `Maybe.Some((generation, epoch))` cuando la comprobación
observó ambos valores. Una referencia nula, un rechazo de capacidad, una discrepancia
de propietario o una comprobación de asignación que solo devolvió un booleano portan
`Maybe.None`. `type_name()` identifica el tipo de valor. `message()` describe el rechazo.
Implementa `Display`, `Debug`, `PartialEq` y `Eq`.

```verum
mount core.base.memory.Heap;
mount core.mem.capability.CAP_READ;
mount core.mem.thin_ref.thin_ref_from_heap;

fn set_value(slot: &mut Int) { *slot = 53; }

fn main() {
    let (mut owner, snapshot) = unsafe { thin_ref_from_heap(Heap.new(41), CAP_READ) };
    let err = snapshot.try_with_mut(&mut owner, set_value).unwrap_err();
    assert(err.actual_snapshot().is_none());
    assert(err.message().contains(&"write"));
    assert(*owner.as_ref() == 41);
}
```

Use `UseAfterFreeError.new(expected_gen, actual_gen, expected_epoch, actual_epoch, type_name)`
cuando ambos valores observados estén disponibles. `null_pointer(type_name)` y
`capability_violation(capability, type_name)` construyen los diagnósticos
correspondientes. `Display` y `Debug` incluyen el mensaje.

### `RevocationError` — suma de 4 variantes {#revocationerror-4-variant-sum}

```verum
public type RevocationError is
    | NullPointer          { type_name: Text }
    | CapabilityViolation  { type_name: Text }
    | AlreadyRevoked       { type_name: Text }
    | Internal             { type_name: Text, reason: Text }
    ;

implement RevocationError {
    public fn null_pointer(type_name: Text) -> RevocationError;
    public fn capability_violation(type_name: Text) -> RevocationError;
    public fn already_revoked(type_name: Text) -> RevocationError;
    public fn internal_error(type_name: Text, reason: Text) -> RevocationError;
    public fn message(&self) -> Text;
}
```

Implementa `Display`, `Debug`, `PartialEq` y `Eq`.

---

## Anillo de auditoría de capacidades {#capability-audit-ring}

El sistema CBGR registra cada transición de estado de capacidad como un
`CapEvent` y lo confirma en un anillo libre de bloqueos de un solo productor /
múltiples consumidores (`cap_audit_ring.vr`). Los observadores — manejadores post-mortem
de pánico, monitores en tiempo de ejecución e interfaces de depuración — leen
los eventos recientes mediante `recent(n)`.

### `CapEventKind` — etiqueta de 6 variantes {#capeventkind-6-variant-tag}

```verum
type CapEventKind is
    | Revoke         // capacidad revocada (p. ej., escritura→lectura)
    | Attenuate      // capacidad restringida (subconjunto retenido)
    | RefIncr        // incremento del conteo de referencias
    | RefDecr        // decremento del conteo de referencias
    | GenBump        // campo de generación incrementado (ruta de liberación)
    | EpochAdvance   // incremento de época para seguridad frente a desbordamiento circular
    ;
```

### `CapEvent` — registro de 8 campos {#capevent-8-field-record}

```verum
type CapEvent is {
    kind:                CapEventKind,
    seq:                 UInt64,    // asignado por el anillo al confirmar; 0 = sin confirmar
    ptr_id:              UInt64,    // dirección del puntero de usuario CBGR, como id estable
    generation_before:   UInt32,
    generation_after:    UInt32,    // igual cuando el evento no la incrementa
    capabilities_before: UInt16,
    capabilities_after:  UInt16,    // igual cuando el evento no modifica capacidades
    timestamp_ns:        UInt64,    // reloj monotónico; 0 cuando no es compatible
};
```

El último campo es una **marca de tiempo**, no una época — el anillo registra cuándo
ocurrió una transición, y la época no forma parte del evento.

| | |
|---|---|
| `CapEvent.new(kind, ptr_id, gen_before, gen_after, caps_before, caps_after, timestamp_ns) -> CapEvent` | devuelve seq=0 |
| `event.bumped_generation() -> Bool` | true para Revoke + GenBump |


`bumped_generation()` está **guiado por la clase**, no por la diferencia:
devuelve `true` si y solo si la clase es `Revoke` o `GenBump`, independientemente
de si los valores de generación antes/después llegan a diferir. Esta semántica
basada en la intención coincide con el contrato del comentario de documentación y
está fijada en el conjunto de pruebas de auditoría.

### API del anillo {#ring-api}

```verum
const CAP_AUDIT_RING_CAPACITY: Int = 256;       // potencia de 2 para módulo eficiente

is_enabled() -> Bool
enable()                                         // idempotente
disable()
count() -> UInt64                                // última secuencia reservada desde el reinicio
recent(n: Int) -> List<CapEvent>                 // acotado por min(n, ocupación del anillo)

// Cada escritor recibe solo los campos que su propia clase puede cambiar, y cada
// uno devuelve la secuencia de confirmación (0 cuando el anillo está deshabilitado).
record_revoke(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
              caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_attenuate(ptr_id: UInt64, generation: UInt32,
                 caps_before: UInt16, caps_after: UInt16,
                 timestamp_ns: UInt64) -> UInt64
record_ref_incr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_ref_decr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_gen_bump(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
                caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16,
                     timestamp_ns: UInt64) -> UInt64   // global; ptr_id = 0

commit(event: CapEvent) -> UInt64                // la cola compartida de los escritores
```

`count()` devuelve la última secuencia reservada. Un escritor todavía puede estar publicando ese evento cuando se lee el contador. Deshabilitar el registro preserva el contador y las entradas existentes.

`recent(n)` examina como máximo 256 ranuras y devuelve los eventos en orden ascendente de secuencia. Una solicitud no positiva devuelve una lista vacía. Un lector toma una ranura mientras copia su carga útil y omite una ranura ocupada o sobrescrita. Cada evento devuelto es una instantánea independiente, por lo que las confirmaciones posteriores y un reinicio de pruebas preservan el contenido ya devuelto.

En la raíz paraguas `core.mem`, los auxiliares de anillo sin prefijo se
reexportan como `commit_cap_event`, `recent_cap_events`, `cap_event_count`,
`enable_cap_audit`, `disable_cap_audit` y `cap_audit_is_enabled`.

---

## Diagnósticos de solo lectura {#read-only-diagnostics}

`core.mem.diagnostics` es la superficie de introspección — sin operaciones mutadoras.
La utilizan manejadores post-mortem de pánico, monitores en tiempo de ejecución e
integraciones con depuradores.

### `MemHeaderView` — instantánea de un encabezado de asignación {#memheaderview-snapshot-of-an-allocation-header}

```verum
type MemHeaderView is {
    generation:   UInt32,
    epoch:        UInt16,   // 16 bits bajos de epoch_and_caps del encabezado
    capabilities: UInt16,   // 16 bits altos de la misma palabra
    size:         UInt32,
    alignment:    UInt32,
    type_id:      UInt32,
    flags:        UInt32,
    ref_count:    UInt32,
};

MemHeaderView.from_header(header: &AllocationHeader) -> MemHeaderView
```

### `CallFrame` — entrada de traza de pila {#callframe-stack-trace-entry}

```verum
type CallFrame is {
    function:            Text,   // vacío cuando falló la simbolización
    file:                Text,   // vacío cuando faltó el mapa de origen
    line:                Int,    // indexado desde 1; 0 = desconocido
    column:              Int,    // indexado desde 1; 0 = desconocido
    instruction_pointer: UInt64, // 0 es el centinela de «sin marco»
};

implement CallFrame {
    fn from_ip(ip: UInt64) -> CallFrame;   // marco sin simbolizar
}
```

### Funciones {#functions}

```verum
header_view_of(header: &AllocationHeader) -> MemHeaderView
live_allocations() -> List<MemHeaderView>
live_allocation_count() -> Int
current_call_stack(skip: Int) -> List<CallFrame>
```

El cableado del lado del productor (escribir instantáneas `MemHeaderView` desde el
asignador en cada `cbgr_alloc`, poblar la pila de llamadas desde la información de
depuración de VBC) pertenece al asignador CBGR y al depurador del intérprete —
estos se prueban por separado.

---

## Operaciones de memoria en crudo {#raw-memory-operations}

Existen dos familias y no son intercambiables.

`core.intrinsics.memory` — toma referencias y se rebaja al intrínseco de LLVM
del mismo nombre:

```verum
fn memcpy(dst: &mut Byte, src: &Byte, count: USize)
fn memmove(dst: &mut Byte, src: &Byte, count: USize)   // seguro ante solapamiento
fn memset(dst: &mut Byte, val: Byte, count: USize)
fn memcmp(a: &Byte, b: &Byte, count: USize) -> Int
```

`core.intrinsics.runtime.mem_raw` — toma **direcciones**, con un respaldo en el
intérprete escrito en Verum, para código que mantiene una dirección en crudo en
lugar de una referencia:

```verum
fn memcpy_addr(dst: Int, src: Int, n: Int) -> Int
fn memmove_addr(dst: Int, src: Int, n: Int) -> Int      // seguro ante solapamiento
fn memset_addr(dst: Int, value: Int, n: Int) -> Int
fn memcmp_addr(a: Int, b: Int, n: Int) -> Int
fn strlen(s: Int) -> Int                                // terminado en NUL
fn strcmp(a: Int, b: Int) -> Int
```

Ambas omiten CBGR. Úselas únicamente en implementaciones de asignadores, fronteras
FFI o cuando pueda demostrar la seguridad por otros medios.

Cuando las operaciones de palabra sin procesar de 8 bytes (`ptr_read`, `ptr_write`)
acceden a un puntero exportado desde `List<Int>.as_ptr()` / `as_mut_ptr()` o desde un
almacenamiento de ranuras de valor de `Deque<Int>`, el entorno de ejecución rastrea el
rango exportado en el Nivel 0 y el Nivel 1 (preservando la codificación y decodificación
de ranuras de valor de Verum y revocando las proyecciones antes de liberar el respaldo),
sin alterar la semántica de palabra máquina simple para la memoria `cbgr_alloc` sin
procesar, `List<Byte>` empaquetado o búferes externos.

`core.base.memory.zero(&mut first, count)` requiere un alcance `unsafe`. El
invocador suministra una asignación escribible de forma exclusiva que cubre
`count` valores consecutivos y garantiza que los bytes en cero constituyen una
representación válida de cada valor. El conteo debe ser no negativo y el conteo
total de bytes debe caber en `Int`. La operación sobrescribe los valores anteriores
sin ejecutar sus destructores.

---

## Constantes {#constants-3}

```verum
// Disposición e indicadores de AllocationHeader (core.mem.header)
const HEADER_SIZE:     Int    = 32;
const HEADER_ALIGN:    Int    = 32;
const GEN_INITIAL:     UInt32 = 1;
const GEN_MAX:         UInt32 = 0xFFFF_FFFE;
const GEN_UNALLOCATED: UInt32 = 0;

// Constantes de bits de AllocationFlags
const FLAG_PINNED:      UInt32 = 1 << 0;
const FLAG_LEAKED:      UInt32 = 1 << 1;
const FLAG_SHARED:      UInt32 = 1 << 2;
const FLAG_WEAK:        UInt32 = 1 << 3;
const FLAG_CAPABILITY:  UInt32 = 1 << 4;
const FLAG_ARENA:       UInt32 = 1 << 5;
const FLAG_NUMA_PINNED: UInt32 = 1 << 6;
const FLAG_LARGE:       UInt32 = 1 << 7;
const FLAG_BORROWED:    UInt32 = 1 << 8;

const EPOCH_MAX:       UInt16 = 0xFFFF;       // core.mem.epoch
const DEFAULT_SYNC_INTERVAL: Int = 1000;      // período de resincronización de caché de época

const SSO_CAPACITY:    Int = 23;              // core.text — capacidad en línea
const PAGE_SIZE:       Int = 65536;           // core.mem.allocator — 64 KiB,
                                              // es decir, 16 páginas del SO de 4 KiB
```

`PAGE_SIZE` aquí es la página del **asignador**, no la página del SO; la de
4096 bytes es `core.sys.common.PAGE_SIZE` (un `USize`).

---

## Errores {#errors}

Los tres tipos de error se declaran una vez cada uno, arriba: `UseAfterFreeError`
y `RevocationError` en [Tipos de error de CBGR](#cbgr-error-types),
`AllocError` en [el protocolo `Allocator`](#allocerror).

Ante una violación de CBGR, el tiempo de ejecución:
1. Construye un `UseAfterFreeError` con el contexto de diagnóstico completo.
2. Invoca el manejador de pánico instalado (predeterminado: abortar con traza de pila).

---

## Niveles de ejecución de CBGR {#cbgr-execution-tiers}

El selector propio de `core.mem` es `CbgrTier` — cuatro variantes, no dos, y
no existe `ExecutionMode` ni `current_mode()`:

```verum
type CbgrTier is
    | Interpreter    // validación completa
    | BaselineJit
    | OptimizingJit
    | Aot            // validación mínima
    ;

fn get_execution_tier() -> CbgrTier;
fn set_execution_tier(tier: CbgrTier);
```

Las sondas en tiempo de ejecución residen en `core.intrinsics.runtime.tier`:

```verum
fn is_interpreted() -> Bool    // true solo bajo el intérprete VBC
fn get_tier() -> UInt8         // 0 = VBC, 1 = JIT base,
                               // 2 = JIT optimizador, 3 = AOT
```

Bajo AOT ambas son constantes en tiempo de compilación. El nivel afecta a cómo se
produce la comprobación CBGR, no a si se ejecuta:

- **Intérprete**: comprobación por software en cada desreferencia, mediante los
  códigos de operación `Deref` / `DerefMut` de VBC — la ruta segura por defecto,
  porque el intérprete valida cada referencia con independencia del nivel CBGR
  estático de la referencia.
- **AOT**: cada nivel CBGR se rebaja a una secuencia de código distinta en LLVM IR.
  Las referencias de Nivel 0 emiten el patrón cargar-comparar-ramificar; las
  referencias de Nivel 1 demostradas seguras mediante análisis de escape se
  eliden a una carga directa (0 ns); las referencias `&unsafe T` de Nivel 2
  compilan a una carga directa sin comprobación.

No hay ningún nivel JIT intermedio; un programa Verum se ejecuta o bien en el
intérprete o bien como código nativo compilado con AOT. `CbgrTier.BaselineJit`,
`CbgrTier.OptimizingJit` y el `1` / `2` de `get_tier` son nombres reservados que
ni se seleccionan ni se devuelven — trate un nivel distinto de cero como
«compilado», no como «compilado con JIT».

---

## Véase también {#cross-references}

- **[Lenguaje → modelo de memoria](/es/docs/language/memory-model)** — la explicación a nivel de usuario.
- **[Lenguaje → referencias](/es/docs/language/references)** — `&T` / `&checked T` / `&unsafe T`.
- **[Lenguaje → CBGR](/es/docs/language/cbgr)** — modelo conceptual.
- **[Arquitectura → aspectos internos de CBGR](/es/docs/architecture/cbgr-internals)** — estructuras de datos + algoritmos.
- **[intrinsics](/es/docs/stdlib/intrinsics)** — `ptr_read`, `ptr_write`, `volatile_load/store`.
- **[sys](/es/docs/stdlib/sys)** — `os_alloc` / `os_free` a nivel del SO bajo el asignador de segmentos.
