---
sidebar_position: 5
title: "Server push HTTP/3 (RFC 9114 §4.6 + §7.2.5)"
description: "Tracciamento del budget PushEmitter, emissione di PUSH_PROMISE, framing dello stream di push, MAX_PUSH_ID e CANCEL_PUSH."
status: partial
status_detail: "PushEmitter, PushReservation e i codec dei frame di push in core.net.h3.{push, frame} dispongono di copertura parziale di conformità nell'interprete in core-tests/net/h3/push e core-tests/net/h3/frame; la parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "6dd26eb50482c0cd"
slug: "/it/docs/stdlib/net/http3/server-push"
---

# Server push HTTP/3 — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

Il server push HTTP/3 è rigorosamente opt-in: un client annuncia un budget di push tramite `MAX_PUSH_ID`, il server prenota e annuncia un push tramite `PUSH_PROMISE` su uno stream di richiesta esistente e consegna la risposta in push su uno stream di push unidirezionale dedicato (`0x01`).

## Avvio rapido {#quick-start}

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

fn main() {
    let mut emitter = PushEmitter.new();
    let headers: List<Byte> = [0xD1_u8]; // :method GET indicizzato QPACK

    // Prima di una concessione MAX_PUSH_ID del client, le prenotazioni falliscono con BudgetExhausted.
    assert(emitter.reserve(headers.clone()) is Result.Err(PushError.BudgetExhausted { .. }));

    // Concedi gli ID di push inclusivi 0..=1, prenota l'ID 0 e codifica il relativo frame PUSH_PROMISE.
    emitter.grant(1_u64);
    let reservation = emitter.reserve(headers.clone()).unwrap();
    assert_eq(reservation.id(), 0_u64);

    let promise = reservation.into_frame();
    let mut wire: List<Byte> = List.new();
    encode_frame(&promise, &mut wire);
    assert(wire.len() > 0);

    // Traccia CANCEL_PUSH e i tetti GOAWAY del client.
    emitter.mark_cancelled(1_u64);
    assert(emitter.is_cancelled(1_u64));
    emitter.mark_client_goneaway(1_u64);
    assert(emitter.reserve(headers) is Result.Err(PushError.ClientGoneAway));
    print(f"h3 push ok: {wire.len()}B\n");
}
```

## Ciclo di vita {#lifecycle}

```text
Client                    Server
------                    ------
MAX_PUSH_ID(n) --------->                           // aumenta il budget inclusivo
                        <----- PUSH_PROMISE(id, H)  // annunciato sullo stream di richiesta
                        <----- push uni-stream (id) // tipo 0x01 + push_id + HEADERS + DATA
[opzionale]
CANCEL_PUSH(id) -------->                           // rifiuta un push pendente
                        <----- CANCEL_PUSH(id)      // il server ritira il push
```

## `PushEmitter` (`core.net.h3.push`) {#pushemitter-core-net-h3-push}

`core.net.h3.push` (riesportato da `core.net.h3`) fornisce `PushEmitter`, `PushReservation`, `PushError` e `PUSH_STREAM_TYPE` (`0x01_u8`).

### Riepilogo API {#api-summary}

| Simbolo | Firma / Ruolo | Comportamento |
|---|---|---|
| `PUSH_STREAM_TYPE` | `UInt8 = 0x01_u8` | Byte di prefisso dello stream di push unidirezionale (RFC 9114 §6.2.2; `Byte` è un alias di `UInt8`). |
| `PushEmitter.new()` | `() -> PushEmitter` | Crea un emettitore senza budget di push finché non viene chiamato `grant(...)`. |
| `emitter.grant(max_id)` | `(&mut self, UInt64)` | Innalza il tetto inclusivo `MAX_PUSH_ID` (non abbassa mai una concessione esistente). |
| `emitter.reserve(headers)` | `(&mut self, List<Byte>) -> Result<PushReservation, PushError>` | Alloca il successivo ID push entro il budget oppure restituisce `BudgetExhausted` / `ClientGoneAway`. |
| `emitter.mark_cancelled(id)` / `is_cancelled(id)` | `(&mut self, UInt64)` / `(&self, UInt64) -> Bool` | Traccia i frame `CANCEL_PUSH` prima di aprire gli stream di push. |
| `emitter.mark_client_goneaway(max_id)` | `(&mut self, UInt64)` | Limita le prenotazioni future al limite dell'ID push del `GOAWAY` del peer. |
| `reservation.id()` / `into_frame()` | `(&self) -> UInt64` / `(self) -> H3Frame` | Legge l'ID push prenotato o converte in `H3Frame.PushPromiseFrame`. |

- `PushEmitter.new()` inizia senza alcuna concessione del client; chiamare `reserve(headers)` prima di una concessione restituisce `PushError.BudgetExhausted { requested, limit }`.
- `grant(max_id)` imposta un tetto inclusivo (`grant(0_u64)` consente l'ID di push `0`). Concessioni inferiori o duplicate preservano il limite più alto ricevuto.
- `reserve(encoded_headers)` restituisce `Result<PushReservation, PushError>`, esponendo `id(&self) -> UInt64` e `into_frame(self) -> H3Frame` (che produce `H3Frame.PushPromiseFrame`; vedi [Avvio rapido](#quick-start)).
- Registra le cancellazioni del client con `mark_cancelled(push_id)` e verifica con `is_cancelled(push_id)` prima di aprire uno stream di push.
- Registra i limiti `GOAWAY` del client con `mark_client_goneaway(max_push_id)` così le prenotazioni successive pari o superiori a `max_push_id` restituiscono `PushError.ClientGoneAway`. `PushError.AlreadyCancelled(UInt64)` è disponibile per l'applicazione della cancellazione a livello di integrazione.
- `PushEmitter` traccia localmente budget di push, cancellazioni e tetti `GOAWAY`; `H3Connection.on_control_frame` accetta attualmente `MAX_PUSH_ID` e `CANCEL_PUSH` come no-op senza aggiornare lo stato di push, quindi il collegamento di `PushEmitter` e l'apertura/scrittura end-to-end degli stream di push unidirezionali sono gestiti dal livello di integrazione del server.

## Framing wire {#wire-framing}

### `PUSH_PROMISE` (`0x05`, §7.2.5) {#pushpromise-0x05-7-2-5}

```text
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..),   // intestazioni simulate della richiesta codificate QPACK
}
```

### Stream unidirezionale di push (§4.6) {#push-unidirectional-stream-4-6}

```text
[varint 0x01]                     // STREAM_TYPE_PUSH / PUSH_STREAM_TYPE
[varint push_id]                  // corrisponde a PUSH_PROMISE
[frame HEADERS]                   // stato e intestazioni della risposta in push
[frame DATA * N]                  // corpo della risposta in push
[HEADERS finali opzionali]
```

`core.net.h3.frame` fornisce `STREAM_TYPE_PUSH`, `UniStreamType.PushStream(UInt64)`, `encode_stream_type` e `decode_stream_type`.

### `MAX_PUSH_ID` (`0x0D`) e `CANCEL_PUSH` (`0x03`) {#maxpushid-0x0d-and-cancelpush-0x03}

- **`H3Frame.MaxPushIdFrame(id)`**: inviato dal client sul proprio stream di controllo per consentire ID di push fino a `id` incluso. Omettere `MAX_PUSH_ID` lascia il server push disabilitato.
- **`H3Frame.CancelPushFrame(push_id)`**: inviato da uno dei due peer per annullare un push pendente. Se il server ha già aperto lo stream di push, reimposta tale stream con `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Vedi anche {#see-also}

- [`core.net.h3` panoramica](/it/docs/stdlib/net/http3/) — mappa dei moduli e stato di conformità.
- [Frame HTTP/3](/it/docs/stdlib/net/http3/frames) — stream di controllo e tipi di stream unidirezionali.
- [QPACK](/it/docs/stdlib/net/http3/qpack) — codifica delle intestazioni simulate di richiesta per `PUSH_PROMISE`.
