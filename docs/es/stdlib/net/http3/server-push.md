---
sidebar_position: 5
title: Server push en HTTP/3 (RFC 9114 §4.6 + §7.2.5)
description: Emisión de PUSH_PROMISE, ciclo de vida de push_id, presupuesto de MAX_PUSH_ID y CANCEL_PUSH.
locale: "es"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "c1b695626a431e12"
slug: "/es/docs/stdlib/net/http3/server-push"
---

# Server push en HTTP/3 — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

El server push permite al origen enviar de forma anticipada respuestas que el
cliente necesitará antes de que las solicite. HTTP/3 acota el server push de
manera explícita: el cliente opta por habilitarlo anunciando un límite
`MAX_PUSH_ID`, el servidor anuncia el envío mediante `PUSH_PROMISE` en un flujo
de solicitud existente y entrega la respuesta en un flujo unidireccional de
push dedicado.

## Ciclo de vida {#lifecycle}

```
Cliente                   Servidor
───────                   ────────
MAX_PUSH_ID(n) ────────►                          ← amplía el presupuesto
                        ◄──── PUSH_PROMISE(id,H)   ← anuncia en el flujo de solicitud
                        ◄──── flujo push (id)    ← abre uni (tipo 0x01)
                              [push_id][HEADERS][DATA...]
[opcionalmente]
CANCEL_PUSH(id) ───────►                          ← rechaza un push pendiente
                        ◄──── CANCEL_PUSH(id)    ← el servidor lo retira
```

## PushEmitter (RFC 9114 §4.6) {#pushemitter-rfc-9114-4-6}

`core.net.h3.push` (reexportado por `core.net.h3.*`) proporciona `PushEmitter`,
`PushReservation`, `PushError` y `PUSH_STREAM_TYPE`.

`PushEmitter.new()` comienza sin concesión del cliente. Invocar
`reserve(headers)` antes de recibir una concesión devuelve
`PushError.BudgetExhausted { requested, limit }`. `grant(0)` permite una única
reserva para el ID de push `0`; los límites superiores incluyen el ID
anunciado. Repetir una concesión o pasar un valor inferior conserva el límite
más alto ya recibido.

Una llamada exitosa a `reserve(encoded_headers)` devuelve un `PushReservation`:

- `id(&self) -> UInt64` devuelve el ID de push asignado.
- `into_frame(self) -> H3Frame` devuelve un `H3Frame.PushPromiseFrame` con el
  ID de push y las cabeceras de solicitud codificadas con QPACK suministradas
  a `reserve`.

Pase la trama resultante a `core.net.h3.frame.encode_frame(&frame, &mut out)`
para serializar `PUSH_PROMISE` en el flujo de solicitud de origen:

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

let mut emitter = PushEmitter.new();
emitter.grant(3_u64);

let headers: List<Byte> = [0xD1_u8]; // QPACK indexed :method GET
let reservation = emitter.reserve(headers)?;
let push_id = reservation.id();

let promise = reservation.into_frame();
let mut wire: List<Byte> = List.new();
encode_frame(&promise, &mut wire);
```

Cuando un cliente cancela un ID de push, regístrelo con
`mark_cancelled(push_id)` y consulte `is_cancelled(push_id)` antes de abrir o
escribir en el flujo de push. `mark_client_goneaway(max_push_id)` registra un
umbral `GOAWAY` del cliente para que las reservas posteriores en `max_push_id`
o por encima fallen con `PushError.ClientGoneAway`. `PushError` también define
`AlreadyCancelled(UInt64)` para quienes apliquen comprobaciones de cancelación
en la capa de integración.

`PushEmitter` gestiona localmente el presupuesto de ID de push del lado del
servidor, el conjunto de cancelaciones y el techo `GOAWAY`; `H3Connection`
acepta tramas `CANCEL_PUSH` y `MAX_PUSH_ID` en el flujo de control, mientras
que la apertura y escritura completa de los flujos unidireccionales de push
recae en el invocador o la capa de integración del servidor.

## Trama PUSH_PROMISE (§7.2.5) {#pushpromise-frame-7-2-5}

```
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..)   ← sección de campos QPACK
}
```

Se emite en el *flujo de solicitud* (no en el flujo de push). `Push ID`
identifica qué flujo unidireccional de push transporta la respuesta.
`Encoded Field Section` es la sección de campos QPACK correspondiente a las
cabeceras de *solicitud* que simula el servidor.

## Cuerpo del flujo unidireccional de push (§4.6) {#push-uni-stream-body-4-6}

```
[varint 0x01]                   ← tipo de flujo = Push Stream
[varint push_id]                ← coincide con PUSH_PROMISE
[trama HEADERS]                 ← estado y cabeceras de respuesta
[trama DATA × N]                ← cuerpo de la respuesta
[TRAILERS opcionales]
```

`core.net.h3.push.PUSH_STREAM_TYPE` define el byte de tipo de flujo `0x01_u8`.
`core.net.h3.frame` también proporciona `STREAM_TYPE_PUSH`,
`UniStreamType.PushStream(UInt64)`, `encode_stream_type` y
`decode_stream_type` para codificar y decodificar el prefijo de flujo
unidireccional.

## Trama MAX_PUSH_ID (§7.2.7) {#maxpushid-frame-7-2-7}

```
MAX_PUSH_ID Frame {
    Type (i) = 0x0D,
    Length (i),
    Max Push ID (i),
}
```

El cliente eleva el techo enviando `H3Frame.MaxPushIdFrame(id)` por su flujo
de control. El servidor puede usar ID de push hasta el máximo anunciado
inclusive.

## Trama CANCEL_PUSH (§7.2.3) {#cancelpush-frame-7-2-3}

```
CANCEL_PUSH Frame {
    Type (i) = 0x03,
    Length (i),
    Push ID (i),
}
```

Cualquiera de los extremos puede enviar `H3Frame.CancelPushFrame(push_id)`: el
cliente para rechazar una promesa pendiente, o el servidor para retirarla antes
de abrir el flujo de push. Si el servidor ya abrió el flujo, lo reinicia con
`H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Configuración {#configuration}

El cliente mantiene deshabilitado el server push omitiendo `MAX_PUSH_ID`. El
servidor puede ignorar un error de reserva `PushError.BudgetExhausted` o
`PushError.ClientGoneAway` y seguir atendiendo la solicitud original sin push.

## Referencias {#references}

- `core/net/h3/push.vr`
- `vcs/specs/L2-standard/net/h3/push_emitter_typecheck.vr`
- `core/net/h3/frame.vr` — codificadores de `PUSH_PROMISE` / `CANCEL_PUSH` /
  `MAX_PUSH_ID` y `UniStreamType`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr` — KAT exacto por byte de
  `PUSH_PROMISE` + `CANCEL_PUSH` + `MAX_PUSH_ID`
