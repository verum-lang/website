---
sidebar_position: 4
locale: "es"
title: "Prioridad HTTP (RFC 9218)"
description: "Valor de cabecera estructurada Priority, tramas PRIORITY_UPDATE e integración con el planificador."
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "d884a01e18ba6420"
slug: "/es/docs/stdlib/net/http3/priority"
---

# Prioridad HTTP — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 define un esquema de prioridades compacto y común entre versiones que
sustituye al árbol de dependencias de flujos de HTTP/2. El mismo esquema se
aplica a HTTP/2 (RFC 9113 §5.3.2) y HTTP/3 (`core.net.h3.priority`).

## Prioridad tipada {#typed-priority}

`DEFAULT_URGENCY` es `3_u8` y `MAX_URGENCY` es `7_u8`. `H3Priority.default()`
devuelve urgencia `3_u8` con entrega incremental desactivada (`false`).
`H3Priority.new(urgency, incremental)` acota cualquier urgencia superior a
`7_u8` a `7_u8`, siendo `0_u8` la máxima prioridad y `7_u8` el tráfico en
segundo plano. Usa `urgency()` e `is_incremental()` para leer los valores, y
`beats(&other)` para comparar dos prioridades (gana la urgencia menor; los
empates favorecen al tráfico no incremental).

## Cabecera Priority (§4) {#priority-header-4}

La forma en el cable es un diccionario de campo estructurado emitido en
cabeceras de petición o respuesta:

```
priority: u=3, i
priority: u=0               ← máxima urgencia, no incremental
priority: u=6, i=?0         ← explícitamente «no incremental»
```

Analizador y codificador:

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header};

fn roundtrip_priority() {
    let p = parse_header("u=0, i".as_bytes()).unwrap();
    assert(p.urgency() == 0_u8);
    assert(p.is_incremental());

    let hdr_value = encode_header(&p);       // bytes de cabecera codificados
    assert(parse_header(hdr_value.as_slice()).unwrap().urgency() == 0_u8);
}
```

Reglas de análisis en `core.net.h3.priority.parse_header`:

- Las claves `u` o `i` ausentes toman los valores predeterminados de RFC 9218
  (`urgency = 3_u8`, `incremental = false`).
- Los valores de urgencia de un solo dígito fuera de `0..=7` (`u=8`, `u=9`)
  devuelven `PriorityParseError.UrgencyOutOfRange(Int)`.
- El analizador implementa el subconjunto mínimo de RFC 9218 (`u=<digit>`, `i`,
  `i=?1`, `i=?0` y comas separadas por espacios); las claves de diccionario
  desconocidas o los tokens mal formados devuelven
  `PriorityParseError.Malformed`.
- `core.net.weft.h3_priority.PrioritySlot` de Weft (`extract(&req)` /
  `PrioritySlot.from_header_value(bytes)`) recurre a `PrioritySlot.default()`
  cuando falta la cabecera o falla `parse_header`. Usa `is_explicit()` para
  comprobar si se utilizó una cabecera analizada, `into_h3_priority()` para
  obtener el `H3Priority` y `before(&other)` para comparar ranuras.

Consulta [`priority_rfc9218`](#references).

## Trama PRIORITY_UPDATE (§7) {#priorityupdate-frame-7}

Los clientes y servidores pueden actualizar la prioridad de un flujo o push en
curso en cualquier momento mediante una trama en el flujo de control:

```
PRIORITY_UPDATE (flujos de petición) — tipo de trama 0xF0700
PRIORITY_UPDATE (ID de push)         — tipo de trama 0xF0701

Frame Payload {
    Prioritized Element ID (i),     ← stream_id o push_id
    Priority Field Value (..)       ← bytes de cabecera estructurada
}
```

Los tipos de trama son enteros QUIC de longitud variable de 4 bytes que indican
una trama de extensión que los pares pueden ignorar cuando no la admitan
(RFC 9114 §7.2.8).

Tipos y constantes en `core.net.h3.priority`:

```verum
public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,        // bytes sin procesar del valor del campo Priority
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}

public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;
```

## Interacción con SETTINGS {#settings-interaction}

RFC 9218 §5.1 define `SETTINGS_NO_RFC7540_PRIORITIES` (`0x09`, valor `1`) para
que los pares HTTP/2 indiquen que el árbol heredado de dependencias de flujos de
RFC 7540 queda desactivado en favor de RFC 9218. HTTP/3 carece de árbol de
dependencias de flujos de RFC 7540, por lo que `core.net.h3.frame` no define una
constante específica para `0x09`; cualquier entrada `0x09` anunciada por el par
pasa directamente a `H3Settings.extras`.

## Integración con el planificador {#scheduler-integration}

`core.net.h3.priority` es un códec de cable y un modelo de prioridad — no
realiza por sí mismo la planificación de la cola de envío. El orden se expresa
mediante `H3Priority.beats(&other)` (y se envuelve para los manejadores de Weft
en `PrioritySlot.before(&other)`):

```
1. La urgencia menor se envía primero.
2. Dentro de la misma urgencia, lo no incremental se envía antes que lo incremental.
3. Los empates con igual urgencia e indicador incremental quedan a cargo del planificador (p. ej., turno rotatorio).
```

`core.net.h3.server` y `core.net.h3.client` emiten actualmente las respuestas en
orden de finalización y no reordenan automáticamente los flujos salientes según
`H3Priority`; los planificadores y las capas de Weft consumen `H3Priority` /
`PrioritySlot` de forma explícita.

## Referencias {#references}

- `core/net/h3/priority.vr`
- `vcs/specs/L2-standard/net/h3/priority_rfc9218.vr`
- `vcs/specs/L2-standard/net/h3/priority_typecheck.vr`
