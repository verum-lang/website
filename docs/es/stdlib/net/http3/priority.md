---
sidebar_position: 4
title: "Prioridad HTTP (RFC 9218)"
description: "Valor Priority de cabeceras estructuradas, tramas PRIORITY_UPDATE e integración con el planificador."
locale: "es"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "72733f257e60a329"
slug: "/es/docs/stdlib/net/http3/priority"
---

# Prioridad HTTP — RFC 9218 {#http-priority-rfc-9218}

El RFC 9218 define un esquema de prioridades compacto y transversal entre
versiones que sustituye al árbol de dependencias de flujos de HTTP/2. El mismo
esquema se aplica a HTTP/2 (RFC 9113 §5.3.2) y a HTTP/3 (este módulo).

## Prioridad tipada {#typed-priority}

`H3Priority.default()` devuelve urgencia 3 con entrega incremental
desactivada. `H3Priority.new(urgency, incremental)` acota la urgencia a 7, siendo
0 la prioridad más alta. Use `urgency()` e `is_incremental()` para leer los
valores.

## Cabecera Priority (§4) {#priority-header-4}

La forma en el cable es un diccionario de Campo Estructurado (*Structured
Field*) emitido en las cabeceras de solicitud o respuesta:

```
priority: u=3, i
priority: u=0               ← máxima urgencia, no incremental
priority: u=6, i=?0         ← explícitamente «no incremental»
```

Analizador:

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header};

let p = parse_header("u=0, i".as_bytes()).unwrap();
assert(p.urgency() == 0_u8);
assert(p.is_incremental());

let hdr_value = encode_header(&p);       // bytes de cabecera codificados
```

Reglas de tolerancia silenciosa (§4.2):

- Las claves desconocidas del diccionario se ignoran.
- `parse_header` rechaza las urgencias fuera de rango. `PrioritySlot` de Weft
  usa su valor por defecto cuando el análisis falla. Use `is_explicit()` para
  comprobar si se utilizó un valor analizado y `into_h3_priority()` para obtener
  dicho valor.
- Las claves ausentes recurren a los valores por defecto.

Véase [`priority_rfc9218`](#references).

## Trama PRIORITY_UPDATE (§7) {#priorityupdate-frame-7}

Los clientes y servidores pueden actualizar la prioridad de un flujo o empuje
pendiente en cualquier momento mediante una trama del flujo de control:

```
PRIORITY_UPDATE (flujos de solicitud) — tipo de trama 0xF0700
PRIORITY_UPDATE (ID de empuje)        — tipo de trama 0xF0701

Frame Payload {
    Prioritized Element ID (i),     ← stream_id o push_id
    Priority Field Value (..)       ← bytes de cabecera estructurada
}
```

Los tipos de trama son varints de tamaño GREASE (≥ 4 bytes en el cable) que
indican «extensión, puede estar ausente» .8.

ADT:

```verum
public type PriorityUpdate is {
    target: PriorityUpdateTarget,   // Request(stream_id) | Push(push_id)
    field_value: List<Byte>,        // valor bruto del campo Priority
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}

public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701;
```

## Interacción con SETTINGS {#settings-interaction}

Los servidores anuncian `SETTINGS_NO_RFC7540_PRIORITIES = 0x09` (valor 1) para
indicar que han desactivado el árbol heredado de dependencias de flujos de
HTTP/2 y dependen exclusivamente del RFC 9218. Los clientes PUEDEN omitir la
emisión de `HEADERS.stream_dependency` cuando este ajuste está activado.

## Integración con el planificador {#scheduler-integration}

La capa de prioridad es *únicamente de análisis*: NO implementa el ordenamiento
de envío. El planificador real reside en `core.net.h3.server` / `client`. Este
módulo entrega valores `H3Priority` tipados a la cola de envío, que los consume
mediante un comparador:

```
1. La menor urgencia se envía primero.
2. Dentro de la misma urgencia, lo no incremental se envía antes que lo incremental.
3. Dentro de la misma urgencia + incremental, round-robin.
```

## Referencias {#references}

- `core/net/h3/priority.vr`
- `vcs/specs/L2-standard/net/h3/priority_rfc9218.vr`
- `vcs/specs/L2-standard/net/h3/priority_typecheck.vr`