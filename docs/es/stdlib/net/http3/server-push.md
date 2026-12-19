---
sidebar_position: 5
title: Server push en HTTP/3 (RFC 9114 §4.6 + §7.2.5)
description: Emisión de PUSH_PROMISE, ciclo de vida de push_id, presupuesto de MAX_PUSH_ID y CANCEL_PUSH.
locale: "es"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "dbebc3c33830ba5c"
slug: "/es/docs/stdlib/net/http3/server-push"
---

# Server push en HTTP/3 — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

Server push permite que el origen envíe preventivamente recursos que el
cliente necesitará antes de que los solicite. A diferencia de HTTP/2 push (que
fue retirado en la práctica), HTTP/3 push está bien acotado: los clientes se
adhieren explícitamente mediante `MAX_PUSH_ID`, el servidor anuncia con
`PUSH_PROMISE` y el servidor abre un flujo unidireccional de envío (push
uni-stream) por recurso.

## Ciclo de vida {#lifecycle}

```
Cliente                   Servidor
───────                   ────────
MAX_PUSH_ID(n) ────────►                          ← aumenta el presupuesto
                        ◄──── PUSH_PROMISE(id,H)  ← anuncia en el flujo de petición
                        ◄──── push stream id=1    ← abre uni (tipo 0x01)
                              [push_id][HEADERS][DATA...]
[opcionalmente]
CANCEL_PUSH(id) ───────►                          ← rechaza un push pendiente
                        ◄──── CANCEL_PUSH(id)     ← el servidor declina
```

## PushEmitter (RFC 9114 §4.6) {#pushemitter-rfc-9114-4-6}

`PushEmitter.new()` comienza sin una concesión del cliente. `reserve(headers)`
devuelve `PushError.BudgetExhausted` hasta que el par anuncie un ID de push
máximo. `grant(0)` permite exactamente una reserva, para el ID 0. Límites más
altos incluyen el ID anunciado. Repetir una concesión o pasar un valor menor
conserva el límite más alto recibido.

Una reserva exitosa expone su ID mediante `id()`. Pase el resultado de
`into_frame()` a `encode_frame` para escribir un PUSH_PROMISE en el flujo de
petición. La trama transporta el mismo ID y los bytes de cabecera QPACK
suministrados a `reserve`. El intérprete codifica estas tramas. En macOS, una
llamada nativa a `encode_frame` puede terminar el programa con código de salida
1, incluso para una trama DATA de un byte.

Cuando un cliente cancela un ID, páselo a `mark_cancelled(id)` y consulte
`is_cancelled(id)` antes de enviar más datos. `mark_client_goneaway(cap)`
rechaza reservas posteriores iguales o superiores a `cap`.

## Trama PUSH_PROMISE (§7.2.5) {#pushpromise-frame-7-2-5}

```
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..)   ← sección de campos QPACK
}
```

Se emite en el *flujo de petición* (no en el flujo de envío push). El `Push ID`
identifica qué flujo unidireccional de envío posterior transporta la respuesta.
`Encoded Field Section` es la representación en el cable QPACK de las cabeceras
de *petición* que el servidor está simulando.

## Cuerpo del flujo unidireccional de envío (push) (§4.6) {#push-uni-stream-body-4-6}

```
[varint 0x01]                   ← tipo de flujo = Push Stream
[varint push_id]                ← coincide con el PUSH_PROMISE
[HEADERS frame]                 ← estado de respuesta + cabeceras de respuesta
[DATA frame × N]                ← cuerpo de la respuesta
[TRAILERS opcional]
```

## Trama MAX_PUSH_ID (§7.2.7) {#maxpushid-frame-7-2-7}

```
MAX_PUSH_ID Frame {
    Type (i) = 0x0D,
    Length (i),
    Max Push ID (i),
}
```

Un cliente eleva el techo enviando MAX_PUSH_ID. El servidor puede usar ID hasta
el máximo anunciado inclusive.

## Trama CANCEL_PUSH (§7.2.3) {#cancelpush-frame-7-2-3}

```
CANCEL_PUSH Frame {
    Type (i) = 0x03,
    Length (i),
    Push ID (i),
}
```

Cualquiera de los pares puede enviarla: el cliente para rechazar una promesa
pendiente; el servidor para retractarse de una antes de abrir el flujo de envío
push. Si el servidor ya abrió el flujo, lo reinicia con `H3_REQUEST_CANCELLED`.

## Configuración {#configuration}

Un cliente puede dejar server push deshabilitado omitiendo MAX_PUSH_ID. Un
servidor puede omitir una reserva denegada y continuar atendiendo la petición
original.

## Referencias {#references}

- `core/net/h3/push.vr`
- `vcs/specs/L2-standard/net/h3/push_emitter_typecheck.vr`
- `core/net/h3/frame.vr` — codificadores de PUSH_PROMISE / CANCEL_PUSH /
  MAX_PUSH_ID
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr` — PUSH_PROMISE
  + CANCEL_PUSH + MAX_PUSH_ID exacto a nivel de bytes
