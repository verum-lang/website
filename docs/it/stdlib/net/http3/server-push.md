---
sidebar_position: 5
title: Server push HTTP/3 (RFC 9114 §4.6 + §7.2.5)
description: Emissione di PUSH_PROMISE, ciclo di vita di push_id, budget MAX_PUSH_ID e CANCEL_PUSH.
locale: "it"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "c1b695626a431e12"
slug: "/it/docs/stdlib/net/http3/server-push"
---

# Server push HTTP/3 — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

Il server push consente a un'origine di inviare preventivamente le risposte
di cui il client avrà bisogno prima che questi le richieda. HTTP/3 delimita
esplicitamente il server push: i client attivano la funzionalità annunciando
un limite massimo `MAX_PUSH_ID`, il server annuncia un push con
`PUSH_PROMISE` su uno stream di richiesta esistente e consegna la risposta
in push su uno stream di push unidirezionale dedicato.

## Ciclo di vita {#lifecycle}

```
Client                    Server
──────                    ──────
MAX_PUSH_ID(n) ────────►                          ← aumenta il budget
                        ◄──── PUSH_PROMISE(id,H)   ← annuncia sullo stream di richiesta
                        ◄──── push stream (id)   ← apre uni (tipo 0x01)
                              [push_id][HEADERS][DATA...]
[opzionale]
CANCEL_PUSH(id) ───────►                          ← rifiuta il push pendente
                        ◄──── CANCEL_PUSH(id)    ← il server rifiuta
```

## PushEmitter (RFC 9114 §4.6) {#pushemitter-rfc-9114-4-6}

`core.net.h3.push` (riesportato da `core.net.h3.*`) fornisce `PushEmitter`,
`PushReservation`, `PushError` e `PUSH_STREAM_TYPE`.

`PushEmitter.new()` parte senza alcuna concessione del client. Chiamare
`reserve(headers)` prima di qualsiasi concessione restituisce
`PushError.BudgetExhausted { requested, limit }`. `grant(0)` consente una
singola prenotazione per il push ID `0`; limiti più alti includono l'ID
annunciato. Ripetere una concessione o passare un valore inferiore preserva
il limite massimo già ricevuto.

Una chiamata a `reserve(encoded_headers)` riuscita restituisce un
`PushReservation`:

- `id(&self) -> UInt64` restituisce il push ID allocato.
- `into_frame(self) -> H3Frame` restituisce un `H3Frame.PushPromiseFrame`
  contenente il push ID e gli header di richiesta codificati in QPACK
  forniti a `reserve`.

Passa il frame risultante a `core.net.h3.frame.encode_frame(&frame, &mut out)`
per serializzare il `PUSH_PROMISE` sullo stream di richiesta originario:

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

let mut emitter = PushEmitter.new();
emitter.grant(3_u64);

let headers: List<Byte> = [0xD1_u8]; // QPACK indicizzato :method GET
let reservation = emitter.reserve(headers)?;
let push_id = reservation.id();

let promise = reservation.into_frame();
let mut wire: List<Byte> = List.new();
encode_frame(&promise, &mut wire);
```

Quando un client annulla un push ID, registralo con
`mark_cancelled(push_id)` e verifica `is_cancelled(push_id)` prima di
aprire o scrivere sullo stream di push. `mark_client_goneaway(max_push_id)`
registra una soglia `GOAWAY` del client in modo che le prenotazioni
successive pari o superiori a `max_push_id` falliscano con
`PushError.ClientGoneAway`. `PushError` definisce inoltre
`AlreadyCancelled(UInt64)` per i chiamanti che applicano i controlli di
cancellazione a livello di integrazione.

`PushEmitter` gestisce localmente il budget di push-ID lato server,
l'insieme delle cancellazioni e il tetto `GOAWAY`; `H3Connection` accetta
frame `CANCEL_PUSH` e `MAX_PUSH_ID` sullo stream di controllo, mentre
l'apertura e la scrittura end-to-end degli stream unidirezionali di push
sono guidate dal chiamante o dal livello di integrazione del server.

## Frame PUSH_PROMISE (§7.2.5) {#pushpromise-frame-7-2-5}

```
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..)   ← sezione di campi QPACK
}
```

Emesso sullo *stream di richiesta* (non sullo stream di push). Il campo
`Push ID` identifica quale stream di push unidirezionale trasporta la
risposta. `Encoded Field Section` è la sezione di campi QPACK per gli
header della *richiesta* che il server sta simulando.

## Corpo dello stream unidirezionale di push (§4.6) {#push-uni-stream-body-4-6}

```
[varint 0x01]                   ← tipo di stream = Push Stream
[varint push_id]                ← corrisponde al PUSH_PROMISE
[HEADERS frame]                 ← stato della risposta + header della risposta
[DATA frame × N]                ← corpo della risposta
[opzionale TRAILERS]
```

`core.net.h3.push.PUSH_STREAM_TYPE` definisce il byte di tipo stream
`0x01_u8`. `core.net.h3.frame` fornisce anche `STREAM_TYPE_PUSH`,
`UniStreamType.PushStream(UInt64)`, `encode_stream_type` e
`decode_stream_type` per l'incapsulamento e il parsing del prefisso dello
stream unidirezionale.

## Frame MAX_PUSH_ID (§7.2.7) {#maxpushid-frame-7-2-7}

```
MAX_PUSH_ID Frame {
    Type (i) = 0x0D,
    Length (i),
    Max Push ID (i),
}
```

Un client alza il limite massimo inviando `H3Frame.MaxPushIdFrame(id)` sul
proprio stream di controllo. Il server può utilizzare push ID fino al
massimo annunciato incluso.

## Frame CANCEL_PUSH (§7.2.3) {#cancelpush-frame-7-2-3}

```
CANCEL_PUSH Frame {
    Type (i) = 0x03,
    Length (i),
    Push ID (i),
}
```

Entrambi i peer possono inviare `H3Frame.CancelPushFrame(push_id)`: il
client per rifiutare una promessa pendente, oppure il server per ritirarla
prima di aprire lo stream di push. Se il server ha già aperto lo stream, lo
reimposta con `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Configurazione {#configuration}

Un client lascia il server push disabilitato omettendo `MAX_PUSH_ID`. Un
server può ignorare un errore di prenotazione `PushError.BudgetExhausted` o
`PushError.ClientGoneAway` e continuare a servire la richiesta originale
senza eseguire push.

## Riferimenti {#references}

- `core/net/h3/push.vr`
- `vcs/specs/L2-standard/net/h3/push_emitter_typecheck.vr`
- `core/net/h3/frame.vr` — encoder per `PUSH_PROMISE` / `CANCEL_PUSH` /
  `MAX_PUSH_ID` e `UniStreamType`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr` — KAT esatto al byte
  per `PUSH_PROMISE` + `CANCEL_PUSH` + `MAX_PUSH_ID`
