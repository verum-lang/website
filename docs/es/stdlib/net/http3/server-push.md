---
sidebar_position: 5
title: "Server push en HTTP/3 (RFC 9114 §4.6 + §7.2.5)"
description: "Seguimiento de presupuesto con PushEmitter, emisión de PUSH_PROMISE, entramado de flujos push, MAX_PUSH_ID y CANCEL_PUSH."
status: partial
status_detail: "PushEmitter, PushReservation y los códecs de tramas push en core.net.h3.{push, frame} cuentan con cobertura parcial de pruebas de conformidad del intérprete en core-tests/net/h3/push y core-tests/net/h3/frame; la paridad AOT nativa se sigue por separado."
locale: "es"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "6dd26eb50482c0cd"
slug: "/es/docs/stdlib/net/http3/server-push"
---

# Server push en HTTP/3 — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

El server push en HTTP/3 es estrictamente opcional: un cliente anuncia un
presupuesto de push mediante `MAX_PUSH_ID`, el servidor reserva y anuncia un push
mediante `PUSH_PROMISE` en un flujo de solicitud existente, y el servidor entrega
la respuesta enviada en un flujo unidireccional de push dedicado (`0x01`).

## Inicio rápido {#quick-start}

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

fn main() {
    let mut emitter = PushEmitter.new();
    let headers: List<Byte> = [0xD1_u8]; // QPACK indexado :method GET

    // Antes de una concesión MAX_PUSH_ID del cliente, las reservas fallan con BudgetExhausted.
    assert(emitter.reserve(headers.clone()) is Result.Err(PushError.BudgetExhausted { .. }));

    // Conceder los IDs de push inclusivos 0..=1, reservar el ID 0 y codificar su trama PUSH_PROMISE.
    emitter.grant(1_u64);
    let reservation = emitter.reserve(headers.clone()).unwrap();
    assert_eq(reservation.id(), 0_u64);

    let promise = reservation.into_frame();
    let mut wire: List<Byte> = List.new();
    encode_frame(&promise, &mut wire);
    assert(wire.len() > 0);

    // Rastrear CANCEL_PUSH y los techos GOAWAY del cliente.
    emitter.mark_cancelled(1_u64);
    assert(emitter.is_cancelled(1_u64));
    emitter.mark_client_goneaway(1_u64);
    assert(emitter.reserve(headers) is Result.Err(PushError.ClientGoneAway));
    print(f"h3 push ok: {wire.len()}B\n");
}
```

## Ciclo de vida {#lifecycle}

```text
Cliente                   Servidor
-------                   --------
MAX_PUSH_ID(n) --------->                           // amplía el presupuesto inclusivo
                        <----- PUSH_PROMISE(id, H)  // anunciado en el flujo de solicitud
                        <----- flujo uni push (id)  // tipo 0x01 + push_id + HEADERS + DATA
[opcionalmente]
CANCEL_PUSH(id) -------->                           // rechaza push pendiente
                        <----- CANCEL_PUSH(id)      // servidor retrae el push
```

## `PushEmitter` (`core.net.h3.push`) {#pushemitter-core-net-h3-push}

`core.net.h3.push` (reexportado por `core.net.h3`) proporciona `PushEmitter`,
`PushReservation`, `PushError` y `PUSH_STREAM_TYPE` (`0x01_u8`).

### Resumen de API {#api-summary}

| Símbolo | Firma / Rol | Comportamiento |
|---|---|---|
| `PUSH_STREAM_TYPE` | `UInt8 = 0x01_u8` | Byte de prefijo de flujo de push unidireccional (RFC 9114 §6.2.2; `Byte` es un alias de `UInt8`). |
| `PushEmitter.new()` | `() -> PushEmitter` | Crea un emisor sin presupuesto de push hasta que se llama a `grant(...)`. |
| `emitter.grant(max_id)` | `(&mut self, UInt64)` | Eleva el techo inclusivo `MAX_PUSH_ID` (nunca reduce una concesión existente). |
| `emitter.reserve(headers)` | `(&mut self, List<Byte>) -> Result<PushReservation, PushError>` | Asigna el siguiente ID de push dentro del presupuesto o devuelve `BudgetExhausted` / `ClientGoneAway`. |
| `emitter.mark_cancelled(id)` / `is_cancelled(id)` | `(&mut self, UInt64)` / `(&self, UInt64) -> Bool` | Rastrea tramas `CANCEL_PUSH` antes de abrir flujos de push. |
| `emitter.mark_client_goneaway(max_id)` | `(&mut self, UInt64)` | Limita futuras reservas al límite de ID de push de `GOAWAY` del par. |
| `reservation.id()` / `into_frame()` | `(&self) -> UInt64` / `(self) -> H3Frame` | Lee el ID de push reservado o lo convierte en `H3Frame.PushPromiseFrame`. |

- `PushEmitter.new()` comienza sin concesión del cliente; llamar a `reserve(headers)` antes de una concesión devuelve `PushError.BudgetExhausted { requested, limit }`.
- `grant(max_id)` fija un techo inclusivo (`grant(0_u64)` permite el ID de push `0`). Las concesiones menores o duplicadas preservan el límite máximo recibido.
- `reserve(encoded_headers)` devuelve `Result<PushReservation, PushError>`, exponiendo `id(&self) -> UInt64` e `into_frame(self) -> H3Frame` (produciendo `H3Frame.PushPromiseFrame`; véase [Inicio rápido](#quick-start)).
- Registre cancelaciones del cliente con `mark_cancelled(push_id)` y compruebe con `is_cancelled(push_id)` antes de abrir un flujo push.
- Registre límites `GOAWAY` del cliente con `mark_client_goneaway(max_push_id)` para que las reservas posteriores en o por encima de `max_push_id` devuelvan `PushError.ClientGoneAway`. `PushError.AlreadyCancelled(UInt64)` está disponible para aplicar la cancelación en la capa de integración.
- `PushEmitter` rastrea presupuestos de push, cancelaciones y techos `GOAWAY` localmente; `H3Connection.on_control_frame` actualmente acepta `MAX_PUSH_ID` y `CANCEL_PUSH` como operaciones nulas (*no-ops*) sin actualizar el estado de push, por lo que conectar `PushEmitter` y abrir/escribir flujos unidireccionales de push de extremo a extremo corresponde a la capa de integración del servidor.

## Entramado en el cable {#wire-framing}

### `PUSH_PROMISE` (`0x05`, §7.2.5) {#pushpromise-0x05-7-2-5}

```text
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..),   // cabeceras de solicitud simuladas codificadas con QPACK
}
```

### Flujo unidireccional push (§4.6) {#push-unidirectional-stream-4-6}

```text
[varint 0x01]                     // STREAM_TYPE_PUSH / PUSH_STREAM_TYPE
[varint push_id]                  // coincide con PUSH_PROMISE
[trama HEADERS]                   // estado y cabeceras de la respuesta enviada
[trama DATA * N]                  // cuerpo de la respuesta enviada
[HEADERS finales opcionales]
```

`core.net.h3.frame` proporciona `STREAM_TYPE_PUSH`,
`UniStreamType.PushStream(UInt64)`, `encode_stream_type` y
`decode_stream_type`.

### `MAX_PUSH_ID` (`0x0D`) y `CANCEL_PUSH` (`0x03`) {#maxpushid-0x0d-and-cancelpush-0x03}

- **`H3Frame.MaxPushIdFrame(id)`**: enviado por el cliente en su flujo de control para permitir IDs de push hasta `id` inclusive. Omitir `MAX_PUSH_ID` deja el server push desactivado.
- **`H3Frame.CancelPushFrame(push_id)`**: enviado por cualquiera de los pares para cancelar un push pendiente. Si el servidor ya ha abierto el flujo push, reinicia ese flujo con `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Véase también {#see-also}

- [Visión general de `core.net.h3`](/es/docs/stdlib/net/http3/) — mapa de módulos y estado de conformidad.
- [Tramas de HTTP/3](/es/docs/stdlib/net/http3/frames) — tipos de flujo de control y flujo unidireccional.
- [QPACK](/es/docs/stdlib/net/http3/qpack) — codificación de cabeceras de solicitud simuladas para `PUSH_PROMISE`.
