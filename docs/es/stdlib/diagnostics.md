---
sidebar_position: 3
title: core.diagnostics
description: "Paraguas de introspección en tiempo de ejecución de solo lectura: PanicReport, vistas de asignación CBGR, anillo de auditoría de capacidades, marcos de llamada e instantáneas de tareas asíncronas."
status: partial
status_detail: "core-tests/diagnostics cuenta con cobertura parcial de intérprete sobre PanicReport, la composición de Location y el formateo del contexto de pánico; los constructores en tiempo de ejecución de TaskInfo asíncrono y MemHeaderView siguen en seguimiento."
locale: "es"
canonicalId: "stdlib/diagnostics"
canonicalSha256: "4d9a0e270849fc1a"
slug: "/es/docs/stdlib/diagnostics"
---

# `core.diagnostics` {#core-diagnostics}

`core.diagnostics` es el paraguas de observabilidad orientado al usuario de Verum (Anillo 4, `language-services`, definido en `core/diagnostics.vr`). Compone superficies de introspección de solo lectura de tres capas inferiores en un único destino de importación estable y añade `PanicReport` para ensamblar volcados de pánico multicapa:

| Módulo de origen | Anillo | Superficie reexportada por `core.diagnostics` |
| --- | --- | --- |
| `core.base.panic` | 0 (`primitive`) | `PanicInfo`, `Location` |
| `core.mem.diagnostics` | 1 (`platform`) | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count`, `CallFrame`, `current_call_stack` |
| `core.mem.cap_audit` / `core.mem.cap_audit_ring` | 1 (`platform`) | `CapEvent`, `CapEventKind`, `CAP_AUDIT_RING_CAPACITY`, auxiliares `record_*`, funciones de confirmación/consulta/conmutación del anillo |
| `core.async.diagnostics` | 3 (`runtime`) | `TaskInfo`, `TaskLifecycleState` |

Importa mediante `mount` desde `core.diagnostics` en lugar de acceder a los módulos locales de cada capa para que el código de la aplicación y de los hooks de pánico permanezca aislado frente a cambios de disposición interna.

## Garantías de diseño {#design-guarantees}

- **Instantáneas de solo lectura.** Cada tipo de diagnóstico es una instantánea de metadatos pasada por valor. Ninguno expone estado mutable en tiempo de ejecución, continuaciones de tareas sin procesar, futuros ni punteros de carga útil `&unsafe T` que pudieran eludir CBGR o la cancelación asíncrona.
- **Seguridad entre hilos.** Los valores de instantánea no contienen referencias prestadas a una pila en pánico ni a un marco de ejecutor activo, por lo que los informes pueden cruzar límites de hilos y serializarse en registros de forma segura.
- **Coste en tiempo de ejecución opcional.** Las reexportaciones no cuestan nada cuando no se referencian, y el anillo de auditoría de capacidades comienza deshabilitado tras una compuerta atómica (`enable_cap_audit` / `disable_cap_audit`) para que la ruta crítica de CBGR conserve su presupuesto de validación inferior a 15 ns.

## Cómo elegir una primitiva de diagnóstico {#choosing-a-diagnostic-primitive}

| Necesidad | Primitiva | Notas |
| --- | --- | --- |
| Ensamblar un volcado en el sitio del pánico combinando contexto de hilo, tarea y CBGR | `PanicReport` (`PanicReport.from_info`, `format_panic_context`) | `Display` compacto de una sola línea para rutas OOM; volcado multisección para registros de fallos |
| Inspeccionar cabeceras de asignación CBGR o recuentos de asignaciones activas | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count` | Instantáneas de solo lectura por valor sin exponer punteros de carga útil `&unsafe` |
| Auditar comprobaciones de capacidades CBGR bajo demanda | `CapEvent`, `CapEventKind`, `enable_cap_audit` / `disable_cap_audit` | Deshabilitado de forma predeterminada tras una compuerta atómica para no afectar la ruta crítica de menos de 15 ns |
| Capturar marcos de llamada del más interno al más externo | `CallFrame`, `current_call_stack(skip)` | Pasa `1` para omitir el marco del hook de pánico o `0` para empezar en el sitio de captura |
| Tomar una instantánea de los metadatos de tareas del ejecutor asíncrono | `TaskInfo`, `TaskLifecycleState` | Instantánea de metadatos segura entre hilos sin tomar prestadas continuaciones activas |
| Contadores continuos de producción, histogramas o tramos distribuidos | [`core.metrics`](/es/docs/stdlib/metrics) / [`core.tracing`](/es/docs/stdlib/tracing) | Usa módulos de telemetría operativa en lugar de instantáneas de diagnóstico en el momento del fallo |

## Inicio rápido {#quick-start}

Construye un `PanicReport` a partir de un `PanicInfo`, añade cualquier contexto de hilo, tarea, CBGR o pila de llamadas disponible y formatéalo como una entrada de registro compacta de una sola línea (`Display`) o como un volcado multisección (`format_panic_context`):

```verum
mount core.diagnostics.{PanicReport, PanicInfo, Location};

fn main() {
    let info = PanicInfo {
        message: "index out of bounds".clone(),
        location: Maybe.Some(Location.new("src/buffer.vr".clone(), 42, 13)),
    };

    let report = PanicReport.from_info(info)
        .with_thread_name("worker-3".clone());

    // Resumen de una sola línea mediante Display:
    // [FATAL] panic[msg=index out of bounds,thread=worker-3]
    print(f"[FATAL] {report}");

    // Volcado sangrado multisección:
    print(report.format_panic_context());
}
```

## `PanicReport` {#panicreport}

`PanicReport` es el registro de composición del paraguas para volcados en el sitio del pánico. Solo `info` es obligatorio; cada uno de los demás campos refleja un contexto que puede existir o no en el sitio del pánico (código síncrono frente a tarea del ejecutor frente a violación de puntero CBGR).

```verum
public type PanicReport is {
    public info: PanicInfo,
    public task: Maybe<TaskInfo>,
    public header: Maybe<MemHeaderView>,
    public call_stack: List<CallFrame>,
    public thread_name: Text,
};
```

| Campo | Significado |
| --- | --- |
| `info` | Siempre presente. Mensaje de pánico y `Location` de origen opcional. |
| `task` | Instantánea de tarea asíncrona cuando el pánico ocurrió dentro de una tarea impulsada por el ejecutor con diagnósticos de tarea disponibles. |
| `header` | Instantánea de asignación CBGR cuando una operación de puntero (uso después de liberación, violación de capacidad) desencadenó el pánico y tuvo acceso al `AllocationHeader`. |
| `call_stack` | Marcos de llamada en orden del más interno al más externo (coincidiendo con `current_call_stack`). Vacío cuando el recorrido de marcos no está disponible o se omite. |
| `thread_name` | Etiqueta del hilo del SO cuando está establecida. Un `Text` vacío se trata como sin nombre. |

### Constructores, constructores fluidos y predicados {#constructors-builders-and-predicates}

```verum
implement PanicReport {
    public fn from_info(info: PanicInfo) -> PanicReport;

    public fn with_task(mut self, task: TaskInfo) -> PanicReport;
    public fn with_header(mut self, header: MemHeaderView) -> PanicReport;
    public fn with_call_stack(mut self, frames: List<CallFrame>) -> PanicReport;
    public fn with_thread_name(mut self, name: Text) -> PanicReport;

    public fn has_task(&self) -> Bool;
    public fn has_header(&self) -> Bool;
    public fn has_thread_name(&self) -> Bool;
    public fn has_call_stack(&self) -> Bool;

    public fn format_panic_context(&self) -> Text;
}
```

- `from_info(info)` crea un informe mínimo donde `task` y `header` son `Maybe.None`, `call_stack` está vacío y `thread_name` está vacío (`has_*()` devuelven todos `false`).
- `with_thread_name("")` hace que `has_thread_name()` siga devolviendo `false`.
- `with_call_stack(current_call_stack(1))` omite el propio marco del hook de pánico; pasa `0` para empezar en la llamada de captura.

### Protocolos de formateo {#formatting-protocols}

- **`format_panic_context(&self) -> Text`** genera un volcado multisección que comienza con `PanicReport at panic site:`, con secciones sangradas con dos espacios en orden: `panic`, `at` (cuando `info.location()` es `Some`), `thread`, `task` (mediante `TaskInfo.format_panic_context`), `header` (mediante `MemHeaderView.format_panic_context`) y `call stack` (`#0`, `#1`, …). Dado que construye un `Text` propio, los manejadores de pánico en rutas de agotamiento de memoria (OOM) deberían preferir `Display` o los formateadores de componentes individuales.
- **`Display`** emite una única línea apta para registros: `panic[msg=<msg>,thread=<name>,task=<id>,alloc_gen=<gen>]`, omitiendo cualquier segmento opcional ausente.
- **`Debug`** emite un volcado estructurado multilínea delegando en la implementación `Debug` de cada componente presente.

## Identidad del pánico (`PanicInfo` y `Location`) {#panic-identity-panicinfo-and-location}

Reexportado desde `core.base.panic`:

```verum
public type Location is {
    public file: Text,
    public line: Int,
    public column: Int,
};

public type PanicInfo is {
    public message: Text,
    public location: Maybe<Location>,
};
```

| Tipo / Método | Firma / Comportamiento |
| --- | --- |
| `Location.new` | `fn new(file: Text, line: Int, column: Int) -> Location` |
| `Location` (`Display`, `Debug`) | Formatea como `file:line:column`. |
| `PanicInfo.new` | `fn new(message: Text, location: Maybe<Location>) -> PanicInfo` |
| `PanicInfo.message` | `fn message(&self) -> &Text` |
| `PanicInfo.location` | `fn location(&self) -> Maybe<&Location>` |
| `PanicInfo` (`Debug`) | Formatea como `PanicInfo { message: ..., at file:line:column }` (omitiendo `at` cuando `location` es `Maybe.None`). |

## Introspección de asignaciones CBGR (`MemHeaderView`) {#cbgr-allocation-introspection-memheaderview}

Reexportado desde `core.mem.diagnostics`, `MemHeaderView` captura una instantánea consistente con ordenamiento Acquire de un `AllocationHeader` CBGR de 32 bytes sin exponer ningún puntero sin procesar a los datos de usuario.

```verum
public type MemHeaderView is {
    public generation: UInt32,
    public epoch: UInt16,
    public capabilities: UInt16,
    public size: UInt32,
    public alignment: UInt32,
    public type_id: UInt32,
    public flags: UInt32,
    public ref_count: UInt32,
};
```

| Elemento | Firma / Comportamiento |
| --- | --- |
| `MemHeaderView.from_header` | `fn from_header(header: &AllocationHeader) -> MemHeaderView` — carga `generation`/`epoch` mediante ruta rápida Acquire y captura instantáneas de capacidades, campos de disposición, indicadores y contador de referencias. |
| `MemHeaderView.from_user_ptr` | `unsafe fn from_user_ptr(ptr: &unsafe Byte) -> MemHeaderView` — retrocede `HEADER_SIZE` (32 bytes) desde un puntero de usuario gestionado por CBGR. |
| `header_view_of` | `unsafe fn header_view_of(ptr: &unsafe Byte) -> Maybe<MemHeaderView>` — devuelve `Maybe.None` para un puntero nulo; de lo contrario captura la instantánea de la cabecera que respalda a `ptr`. Punto de entrada recomendado para hooks de pánico. |
| `generation(&self)` / `flags(&self)` | Descriptores de acceso que devuelven `UInt32`. |
| `can_read(&self)` / `can_write(&self)` / `can_mutate(&self)` / `can_revoke(&self)` | Predicados de bits de capacidad (`CAP_READ`, `CAP_WRITE`, `CAP_MUTABLE`, `CAP_REVOKE`). |
| `total_bytes(&self)` | `HEADER_SIZE + self.size as Int` (cabecera más bytes de carga útil). |
| `format_panic_context(&self)` | Bloque de cabecera CBGR sangrado con dos espacios para volcados de pánico. |
| `Display` / `Debug` | `alloc[gen=...,epoch=...,size=...,cap=0x...,refs=...]` en una línea (`Display`) y desglose de campos multilínea (`Debug`). |
| `live_allocations()` | `fn live_allocations() -> List<MemHeaderView>` — límite de enumeración de formato estable. |
| `live_allocation_count()` | `fn live_allocation_count() -> Int` — límite de contador de asignaciones vivas de formato estable. |

## Pilas de llamadas (`CallFrame` y `current_call_stack`) {#call-stacks-callframe-and-currentcallstack}

Reexportado desde `core.mem.diagnostics`, `CallFrame` representa un marco por valor en una pila de llamadas ordenada del más interno al más externo:

```verum
public type CallFrame is {
    public function: Text,
    public file: Text,
    public line: Int,
    public column: Int,
    public instruction_pointer: UInt64,
};
```

| Elemento | Firma / Comportamiento |
| --- | --- |
| `CallFrame.from_ip` | `fn from_ip(ip: UInt64) -> CallFrame` — construye un marco sin simbolizar a partir de una dirección de retorno sin procesar o un desplazamiento de instrucción VBC (`0` está reservado como centinela de ausencia de marco). |
| `CallFrame.new` | `fn new(function: Text, file: Text, line: Int, column: Int, instruction_pointer: UInt64) -> CallFrame` — construye un marco simbolizado. |
| `is_symbolicated(&self)` | Devuelve `true` cuando `function` no está vacío. |
| `Display` / `Debug` | `Display` formatea `function (file:line:column)` cuando está simbolizado, o `<unsymbolicated 0xIP>` en caso contrario. |
| `current_call_stack(skip)` | `fn current_call_stack(skip: Int) -> List<CallFrame>` — captura marcos en orden del más interno al más externo, omitiendo los `skip` marcos superiores. |

:::note{title="Funciones de límite en espera de productores en tiempo de ejecución"}
`live_allocations()`, `live_allocation_count()` y `current_call_stack(skip)` son límites de API de formato estable cuyos hooks del lado del productor en tiempo de ejecución aún no están conectados. Hasta que lleguen el índice global auxiliar de asignaciones y los recorredores de marcos VBC de Nivel 0 / DWARF de Nivel 1, `live_allocations()` y `current_call_stack(_)` devuelven una `List` vacía y `live_allocation_count()` devuelve `0`. Por tanto, un resultado vacío significa que el productor está inactivo, no que existan cero asignaciones o marcos.
:::

## Anillo de auditoría de capacidades CBGR (`CapEvent` y `CapEventKind`) {#cbgr-capability-audit-ring-capevent-and-capeventkind}

Mientras `MemHeaderView` captura el estado actual de una asignación, el anillo de auditoría de capacidades registra un historial acotado de transiciones de estado CBGR confirmadas para depuración forense de errores de uso después de liberación, doble revocación, reducción de capacidades y conteo de referencias.

### `CapEventKind` {#capeventkind}

```verum
public type CapEventKind is
    | Revoke
    | Attenuate
    | RefIncr
    | RefDecr
    | GenBump
    | EpochAdvance;
```

Implementa `Display` (nombres en snake_case: `revoke`, `attenuate`, `ref_incr`, `ref_decr`, `gen_bump`, `epoch_advance`), `Debug`, `PartialEq` y `Eq`.

| Variante | Transición registrada |
| --- | --- |
| `Revoke` | CAS `try_revoke` exitoso (generación incrementada; las carreras fallidas no emiten nada). |
| `Attenuate` | Reducción monótona de capacidades mediante `attenuate_capabilities`. |
| `RefIncr` | Incremento del contador de referencias en ruta lenta (los préstamos `&checked` no modifican `ref_count`). |
| `RefDecr` | Decremento del contador de referencias. |
| `GenBump` | `increment_generation` explícito al reutilizar un segmento. |
| `EpochAdvance` | Avance de época global por desbordamiento cíclico de generación (`ptr_id == 0`; el delta de época se transporta en los campos `capabilities_before` / `capabilities_after`). |

### `CapEvent` {#capevent}

```verum
public type CapEvent is {
    public kind: CapEventKind,
    public seq: UInt64,
    public ptr_id: UInt64,
    public generation_before: UInt32,
    public generation_after: UInt32,
    public capabilities_before: UInt16,
    public capabilities_after: UInt16,
    public timestamp_ns: UInt64,
};
```

| Método | Firma / Comportamiento |
| --- | --- |
| `CapEvent.new` | `fn new(kind, ptr_id, generation_before, generation_after, capabilities_before, capabilities_after, timestamp_ns) -> CapEvent` — construye un evento sin confirmar (`seq == 0`). |
| `sequence(&self)` | Devuelve el número de secuencia monótono asignado por el anillo (`0` antes de confirmar). |
| `is_committed(&self)` | Devuelve `self.seq != 0`. |
| `bumped_generation(&self)` | Devuelve `true` para `CapEventKind.Revoke` y `CapEventKind.GenBump`. |
| `modified_capabilities(&self)` | Devuelve `true` para `CapEventKind.Revoke` y `CapEventKind.Attenuate`. |
| `cleared_capabilities(&self)` | Devuelve `self.capabilities_before & !self.capabilities_after`. |
| `format_panic_context(&self)` | Bloque de evento de auditoría sangrado con dos espacios para volcados de pánico. |
| `Display` / `Debug` | `cap_event[seq=...,kind=...,ptr=0x...,gen=...->...,cap=0x...->0x...]` en una línea (`Display`) y volcado multilínea (`Debug`). |

### Controles, registradores y lectores del búfer en anillo {#ring-buffer-controls-recorders-and-readers}

Reexportados bajo nombres estables desde `core.mem.cap_audit_ring`:

| Elemento | Firma | Función |
| --- | --- | --- |
| `CAP_AUDIT_RING_CAPACITY` | `const CAP_AUDIT_RING_CAPACITY: Int = 256` | Capacidad fija en potencia de dos de ranuras del anillo global de auditoría. |
| `enable_cap_audit` | `fn enable_cap_audit()` | Almacena con ordenamiento Release el indicador de registro en tiempo de ejecución como habilitado (idempotente). |
| `disable_cap_audit` | `fn disable_cap_audit()` | Deshabilita nuevas confirmaciones; los eventos ya confirmados siguen siendo legibles. |
| `cap_audit_is_enabled` | `fn cap_audit_is_enabled() -> Bool` | Comprobación relajada en ruta crítica para saber si el registro está activo. |
| `commit_cap_event` | `fn commit_cap_event(event: CapEvent) -> UInt64` | Devuelve `0` cuando está deshabilitado; de lo contrario reserva un número de secuencia monótono, lo publica en el anillo de ranuras sin bloqueos y devuelve la secuencia asignada. |
| `recent_cap_events` | `fn recent_cap_events(n: Int) -> List<CapEvent>` | Toma una instantánea de hasta `n` (limitado a `CAP_AUDIT_RING_CAPACITY`) eventos confirmados más recientes en orden ascendente de `seq`, omitiendo las ranuras actualmente ocupadas o sobrescritas. |
| `cap_event_count` | `fn cap_event_count() -> UInt64` | Devuelve el número de secuencia más alto reservado desde el inicio del proceso. |
| `record_revoke` | `fn record_revoke(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Registra una transición `CapEventKind.Revoke`. |
| `record_attenuate` | `fn record_attenuate(ptr_id: UInt64, generation: UInt32, capabilities_before: UInt16, capabilities_after: UInt16, timestamp_ns: UInt64) -> UInt64` | Registra una transición `CapEventKind.Attenuate`. |
| `record_ref_incr` | `fn record_ref_incr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Registra una transición `CapEventKind.RefIncr`. |
| `record_ref_decr` | `fn record_ref_decr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Registra una transición `CapEventKind.RefDecr`. |
| `record_gen_bump` | `fn record_gen_bump(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Registra una transición `CapEventKind.GenBump`. |
| `record_epoch_advance` | `fn record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16, timestamp_ns: UInt64) -> UInt64` | Registra una transición global `CapEventKind.EpochAdvance`. |

```verum
mount core.diagnostics.{
    enable_cap_audit, disable_cap_audit,
    record_attenuate, recent_cap_events,
};
mount core.mem.capability.{CAP_READ, CAP_WRITE};

fn inspect_recent_capability_events() {
    enable_cap_audit();

    let _seq = record_attenuate(
        0x1000,
        1,
        CAP_READ | CAP_WRITE,
        CAP_READ,
        0,
    );

    let events = recent_cap_events(16);
    for event in events {
        print(f"{event}");
    }

    disable_cap_audit();
}
```

## Introspección de tareas asíncronas (`TaskInfo` y `TaskLifecycleState`) {#async-task-introspection-taskinfo-and-tasklifecyclestate}

Reexportados desde `core.async.diagnostics`, estos tipos proporcionan una proyección con borrado de tipo del estado de tarea del ejecutor adecuada para tablas de tareas heterogéneas e informes de pánico.

### `TaskLifecycleState` {#tasklifecyclestate}

```verum
public type TaskLifecycleState is
    | Pending
    | Running
    | Parked
    | Completed
    | Cancelled
    | Failed;
```

Implementa `Display` (en minúsculas: `pending`, `running`, `parked`, `completed`, `cancelled`, `failed`), `Debug`, `PartialEq` y `Eq`. `Completed`, `Cancelled` y `Failed` son estados terminales.

### `TaskInfo` {#taskinfo}

Los cinco campos de `TaskInfo` son privados; construya valores mediante `TaskInfo.new` y lea los campos a través de los descriptores de acceso públicos siguientes:

```verum
public type TaskInfo is {
    id: TaskId,
    state: TaskLifecycleState,
    name: Text,
    poll_count: Int,
    last_error: Text,
};
```

| Método | Firma / Comportamiento |
| --- | --- |
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` |
| `id(&self)` | Devuelve `&TaskId` (llama a `.as_int()` para obtener el identificador numérico de la tarea). |
| `state(&self)` | Devuelve `&TaskLifecycleState` — el estado actual del ciclo de vida de la tarea. |
| `name(&self)` | Devuelve `&Text` — el nombre de diagnóstico de la tarea (vacío cuando no tiene nombre). |
| `poll_count(&self)` | Devuelve `Int` — total de sondeos completados por la tarea hasta el momento. |
| `last_error(&self)` | Devuelve `&Text` — última descripción de fallo registrada (vacía cuando no hay ninguna). |
| `is_terminal(&self)` | Devuelve `true` para `Completed`, `Cancelled` o `Failed`; `false` para `Pending`, `Running` o `Parked`. |
| `format_panic_context(&self)` | Bloque de tarea asíncrona sangrado con dos espacios (incluye `last_error` cuando no está vacío). |
| `Display` / `Debug` | `task[id=...,state=...,polls=...,name=...]` en una línea (`Display`) y volcado estructurado multilínea (`Debug`). |

## Estado de conformidad {#conformance-status}

| Módulo | Estado | Conjunto de conformidad |
| --- | --- | --- |
| `core/diagnostics.vr` | **partial** | [core-tests/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/diagnostics) — cubre `PanicReport.from_info`, `with_thread_name`, predicados `has_*`, `format_panic_context`, `Display`/`Debug` y la composición de `Location` en el intérprete. Quedan abiertas las rutas de integración de `with_task`, `with_header` y `with_call_stack` en vivo, las pruebas del paraguas de auditoría de capacidades y la paridad AOT nativa. |

Consulta la [convención de estado](/es/docs/stdlib/status-convention) para ver las definiciones de las etiquetas.

## Documentación relacionada {#related-documentation}

- [`core.mem`](/es/docs/stdlib/mem) — asignador CBGR, `AllocationHeader` y máscaras de capacidad.
- [`core.async`](/es/docs/stdlib/async) — tareas, ejecutores, guarderías y cancelación.
- [`core.tracing`](/es/docs/stdlib/tracing) — trazado distribuido compatible con OpenTelemetry.
- [`core.metrics`](/es/docs/stdlib/metrics) — contadores, medidores e histogramas compatibles con Prometheus.
- [Diagnósticos de fallos](/es/docs/tooling/diagnostics) — informes de fallos a nivel de la cadena de herramientas y `verum diagnose`.
