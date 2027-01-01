---
sidebar_position: 4
locale: "es"
title: "Prioridad HTTP (RFC 9218)"
description: "Valores tipados H3Priority, análisis de la cabecera estructurada Priority, tramas PRIORITY_UPDATE y ordenación en el planificador."
status: partial
status_detail: "El análisis y la codificación de prioridades RFC 9218 y los tipos PRIORITY_UPDATE en core.net.h3.priority cuentan con cobertura parcial de pruebas de conformidad del intérprete en core-tests/net/h3/priority; la paridad AOT nativa se sigue por separado."
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "e77e15417c15a2ac"
slug: "/es/docs/stdlib/net/http3/priority"
---

# Prioridad HTTP — RFC 9218 {#http-priority-rfc-9218}

La RFC 9218 define un esquema de priorización HTTP entre versiones que sustituye al obsoleto árbol de dependencias de HTTP/2. `core.net.h3.priority` proporciona el analizador de cable, el codificador, el modelo tipado `H3Priority` y las estructuras de datos de la trama `PRIORITY_UPDATE`.

## Inicio rápido {#quick-start}

```verum
mount core.net.h3.priority.{
    H3Priority, PriorityUpdate, PriorityUpdateTarget,
    parse_header, encode_header,
};

fn main() {
    // Analizar una cabecera Priority de campo estructurado y compararla con el valor predeterminado del RFC (u=3, i=false).
    let urgent = parse_header("u=0, i".as_bytes()).unwrap();
    assert_eq(urgent.urgency(), 0_u8);
    assert(urgent.is_incremental());
    assert(urgent.beats(&H3Priority.default()));

    // La codificación canónica en el cable realiza el recorrido de ida y vuelta sin pérdidas.
    let wire = encode_header(&urgent);
    let reparsed = parse_header(wire.as_slice()).unwrap();
    assert_eq(reparsed.urgency(), 0_u8);

    // Una urgencia fuera de rango se acota a MAX_URGENCY (7); PRIORITY_UPDATE incrusta los bytes de la cabecera.
    let bg = H3Priority.new(99_u8, false);
    assert_eq(bg.urgency(), 7_u8);
    let upd = PriorityUpdate.with_priority(PriorityUpdateTarget.RequestStream(4_u64), &urgent);
    assert_eq(upd.priority().unwrap().urgency(), 0_u8);
    print(f"h3 priority ok: wire={wire.len()}B\n");
}
```

## `H3Priority` {#h3priority}

`DEFAULT_URGENCY` es `3_u8` y `MAX_URGENCY` es `7_u8`.

- `H3Priority.default()` devuelve urgencia `3_u8` con entrega incremental `false`.
- `H3Priority.new(urgency: UInt8, incremental: Bool)` acota `urgency > 7_u8` a `7_u8` (`0_u8` es la urgencia máxima; `7_u8` es segundo plano).
- `p.urgency() -> UInt8` y `p.is_incremental() -> Bool` leen los campos privados.
- `p.beats(&other) -> Bool` define el orden de preferencia del planificador: gana la urgencia menor; a igual urgencia, no incremental (`false`) vence a incremental (`true`).

### Resumen de API {#api-summary}

| Símbolo | Firma / Rol | Comportamiento |
|---|---|---|
| `H3Priority.default()` | `() -> H3Priority` | Devuelve la urgencia predeterminada de la RFC 9218 `3_u8`, `incremental = false`. |
| `H3Priority.new(u, inc)` | `(UInt8, Bool) -> H3Priority` | Acota la urgencia por encima de `7_u8` (`MAX_URGENCY`) a `7_u8`. |
| `p.urgency()` / `p.is_incremental()` | `(&self) -> UInt8` / `Bool` | Descriptores de acceso de solo lectura sobre los campos privados de prioridad. |
| `p.beats(&other)` | `(&self, &H3Priority) -> Bool` | Preferencia estricta del planificador (`u` menor primero y luego no incremental). |
| `parse_header(bytes)` | `(&[Byte]) -> Result<H3Priority, PriorityParseError>` | Analiza el diccionario de campo estructurado de la RFC 9218 (`u=0..7`, `i`, `i=?0/?1`). |
| `encode_header(&p)` | `(&H3Priority) -> List<Byte>` | Codifica los bytes canónicos del valor de cabecera `Priority` (`u=<d>`, más `, i` cuando es incremental). |
| `PriorityUpdate.with_priority(target, &p)` | `(PriorityUpdateTarget, &H3Priority) -> PriorityUpdate` | Construye una carga útil `PRIORITY_UPDATE` dirigida a un flujo de solicitud o ID de push. |
| `update.priority()` | `(&self) -> Result<H3Priority, PriorityParseError>` | Decodifica el `field_value` incrustado de vuelta a `H3Priority`. |

## Cabecera `Priority` (§4) {#priority-header-4}

La cabecera en el cable es un diccionario de campo estructurado:

```text
priority: u=3, i
priority: u=0               // urgencia máxima, no incremental
priority: u=6, i=?0         // explícitamente no incremental
```

Utilice `parse_header` y `encode_header` para realizar la conversión de ida y vuelta de los valores de cabecera (véase [Inicio rápido](#quick-start)).

### Reglas de análisis (`parse_header`) {#parsing-rules-parseheader}

- Las claves `u` o `i` omitidas toman por defecto `urgency = 3_u8` e `incremental = false`.
- Los valores de urgencia de un solo dígito fuera de `0..=7` (`u=8`, `u=9`) devuelven `PriorityParseError.UrgencyOutOfRange(Int)`.
- Admite el subconjunto compacto de RFC 9218 (`u=<digit>`, `i`, `i=?1`, `i=?0`, separadores por coma/espacio); las claves desconocidas o tokens malformados devuelven `PriorityParseError.Malformed`.
- `core.net.weft.h3_priority` de Weft expone la función libre `extract(&req)` junto con `PrioritySlot.from_header_value(bytes)`, recurriendo a `PrioritySlot.default()` siempre que la cabecera falte o falle su análisis, con `is_explicit()`, `into_h3_priority()` y `before(&other)`.

## Trama `PRIORITY_UPDATE` (§7) {#priorityupdate-frame-7}

Los clientes y servidores pueden reprioritizar un flujo o envío activo en el flujo de control mediante los tipos de trama de extensión de RFC 9218 `0xF0700` (flujos de solicitud) y `0xF0701` (IDs de envío *push*):

```verum
public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;

public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}
```

HTTP/3 no tiene un árbol de dependencias de RFC 7540, por lo que `core.net.h3.frame` no reserva una constante dedicada para `SETTINGS_NO_RFC7540_PRIORITIES` (`0x09`) de HTTP/2; cualquier entrada `0x09` suministrada por el par se conserva dentro de `H3Settings` (observable mediante `to_entries(&self)`; el campo subyacente `extras` es privado).

## Integración con el planificador {#scheduler-integration}

`core.net.h3.priority` modela y analiza las señales de prioridad sin reordenar por sí mismo la cola de envío. `core.net.h3.server` y `core.net.h3.client` emiten actualmente las respuestas en orden de finalización; los planificadores y el middleware de Weft consumen `H3Priority.beats(&other)` o `PrioritySlot.before(&other)` explícitamente:

1. La menor urgencia transmite primero.
2. Dentro de la misma urgencia, los flujos no incrementales transmiten antes que los flujos incrementales.
3. Los empates entre igual urgencia e indicador incremental se resuelven mediante la política del planificador del llamador (por ejemplo, *round-robin*).

## Véase también {#see-also}

- [Descripción general de `core.net.h3`](/es/docs/stdlib/net/http3/) — mapa de módulos y estado de conformidad.
- [Tramas HTTP/3](/es/docs/stdlib/net/http3/frames) — tramas de extensión del flujo de control.
- [`core.net.weft`](/es/docs/stdlib/net/weft/overview) — integración de `core.net.weft.h3_priority.PrioritySlot`.
