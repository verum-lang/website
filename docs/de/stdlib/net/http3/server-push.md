---
sidebar_position: 5
title: "HTTP/3-Server-Push (RFC 9114 §4.6 + §7.2.5)"
description: "PushEmitter-Budgetverfolgung, PUSH_PROMISE-Ausgabe, Push-Stream-Framing, MAX_PUSH_ID und CANCEL_PUSH."
status: partial
status_detail: "PushEmitter, PushReservation und Push-Frame-Codecs in core.net.h3.{push, frame} verfügen über partielle Interpreter-Konformitätsabdeckung in core-tests/net/h3/push und core-tests/net/h3/frame; native AOT-Parität wird separat verfolgt."
locale: "de"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "6dd26eb50482c0cd"
slug: "/de/docs/stdlib/net/http3/server-push"
---

# HTTP/3-Server-Push — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

HTTP/3-Server-Push ist strikt opt-in: Ein Client kündigt ein Push-Budget über
`MAX_PUSH_ID` an, der Server reserviert und meldet einen Push über
`PUSH_PROMISE` auf einem bestehenden Anfragestream an, und der Server liefert
die gepushte Antwort auf einem eigenen unidirektionalen Push-Stream (`0x01`)
aus.

## Schnellstart {#quick-start}

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

fn main() {
    let mut emitter = PushEmitter.new();
    let headers: List<Byte> = [0xD1_u8]; // QPACK-indiziertes :method GET

    // Vor einer Client-Zustimmung per MAX_PUSH_ID schlagen Reservierungen mit BudgetExhausted fehl.
    assert(emitter.reserve(headers.clone()) is Result.Err(PushError.BudgetExhausted { .. }));

    // Die Push-IDs 0..=1 (inklusiv) freigeben, ID 0 reservieren und den zugehörigen PUSH_PROMISE-Frame kodieren.
    emitter.grant(1_u64);
    let reservation = emitter.reserve(headers.clone()).unwrap();
    assert_eq(reservation.id(), 0_u64);

    let promise = reservation.into_frame();
    let mut wire: List<Byte> = List.new();
    encode_frame(&promise, &mut wire);
    assert(wire.len() > 0);

    // CANCEL_PUSH und Client-GOAWAY-Obergrenzen nachverfolgen.
    emitter.mark_cancelled(1_u64);
    assert(emitter.is_cancelled(1_u64));
    emitter.mark_client_goneaway(1_u64);
    assert(emitter.reserve(headers) is Result.Err(PushError.ClientGoneAway));
    print(f"h3 push ok: {wire.len()}B\n");
}
```

## Lebenszyklus {#lifecycle}

```text
Client                    Server
------                    ------
MAX_PUSH_ID(n) --------->                           // erhöht inklusives Budget
                        <----- PUSH_PROMISE(id, H)  // auf Anfragestream angekündigt
                        <----- push uni-stream (id) // Typ 0x01 + push_id + HEADERS + DATA
[optional]
CANCEL_PUSH(id) -------->                           // ausstehenden Push ablehnen
                        <----- CANCEL_PUSH(id)      // Server zieht Push zurück
```

## `PushEmitter` (`core.net.h3.push`) {#pushemitter-core-net-h3-push}

`core.net.h3.push` (re-exportiert von `core.net.h3`) stellt `PushEmitter`,
`PushReservation`, `PushError` und `PUSH_STREAM_TYPE` (`0x01_u8`) bereit.

### API-Übersicht {#api-summary}

| Symbol | Signatur / Rolle | Verhalten |
|---|---|---|
| `PUSH_STREAM_TYPE` | `UInt8 = 0x01_u8` | Präfix-Byte für unidirektionale Push-Streams (RFC 9114 §6.2.2; `Byte` ist ein Alias für `UInt8`). |
| `PushEmitter.new()` | `() -> PushEmitter` | Erzeugt einen Emitter ohne Push-Budget, bis `grant(...)` aufgerufen wird. |
| `emitter.grant(max_id)` | `(&mut self, UInt64)` | Hebt die inklusive `MAX_PUSH_ID`-Obergrenze an (senkt niemals eine bestehende Zustimmung). |
| `emitter.reserve(headers)` | `(&mut self, List<Byte>) -> Result<PushReservation, PushError>` | Reserviert die nächste Push-ID innerhalb des Budgets oder liefert `BudgetExhausted` / `ClientGoneAway`. |
| `emitter.mark_cancelled(id)` / `is_cancelled(id)` | `(&mut self, UInt64)` / `(&self, UInt64) -> Bool` | Verfolgt `CANCEL_PUSH`-Frames vor dem Öffnen von Push-Streams. |
| `emitter.mark_client_goneaway(max_id)` | `(&mut self, UInt64)` | Begrenzt künftige Reservierungen auf das `GOAWAY`-Push-ID-Limit des Peers. |
| `reservation.id()` / `into_frame()` | `(&self) -> UInt64` / `(self) -> H3Frame` | Liest die reservierte Push-ID oder wandelt in `H3Frame.PushPromiseFrame` um. |

- `PushEmitter.new()` startet ohne Client-Zustimmung; der Aufruf von `reserve(headers)` vor einer Zustimmung liefert `PushError.BudgetExhausted { requested, limit }`.
- `grant(max_id)` setzt eine inklusive Obergrenze (`grant(0_u64)` erlaubt Push-ID `0`). Niedrigere oder doppelte Zustimmungen bewahren das höchste empfangene Limit.
- `reserve(encoded_headers)` gibt `Result<PushReservation, PushError>` zurück und stellt `id(&self) -> UInt64` sowie `into_frame(self) -> H3Frame` bereit (erzeugt `H3Frame.PushPromiseFrame`; siehe [Schnellstart](#quick-start)).
- Zeichnen Sie Client-Abbrüche mit `mark_cancelled(push_id)` auf und prüfen Sie mit `is_cancelled(push_id)`, bevor Sie einen Push-Stream öffnen.
- Zeichnen Sie Client-`GOAWAY`-Grenzen mit `mark_client_goneaway(max_push_id)` auf, sodass nachfolgende Reservierungen bei oder oberhalb von `max_push_id` `PushError.ClientGoneAway` liefern. `PushError.AlreadyCancelled(UInt64)` steht zur Abbruchdurchsetzung in der Integrationsschicht bereit.
- `PushEmitter` verfolgt Push-Budgets, Abbrüche und `GOAWAY`-Obergrenzen lokal; `H3Connection.on_control_frame` akzeptiert `MAX_PUSH_ID` und `CANCEL_PUSH` derzeit als No-ops, ohne den Push-Zustand zu aktualisieren, sodass die Anbindung von `PushEmitter` sowie das Öffnen und Beschreiben unidirektionaler Push-Streams Ende-zu-Ende von der Server-Integrationsschicht übernommen werden.

## Wire-Framing {#wire-framing}

### `PUSH_PROMISE` (`0x05`, §7.2.5) {#pushpromise-0x05-7-2-5}

```text
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..),   // QPACK-kodierte simulierte Anfrage-Header
}
```

### Unidirektionaler Push-Stream (§4.6) {#push-unidirectional-stream-4-6}

```text
[varint 0x01]                     // STREAM_TYPE_PUSH / PUSH_STREAM_TYPE
[varint push_id]                  // passt zu PUSH_PROMISE
[HEADERS frame]                   // gepushter Antwortstatus + Header
[DATA frame * N]                  // gepushter Antwort-Body
[optionale abschließende HEADERS]
```

`core.net.h3.frame` stellt `STREAM_TYPE_PUSH`, `UniStreamType.PushStream(UInt64)`,
`encode_stream_type` und `decode_stream_type` bereit.

### `MAX_PUSH_ID` (`0x0D`) und `CANCEL_PUSH` (`0x03`) {#maxpushid-0x0d-and-cancelpush-0x03}

- **`H3Frame.MaxPushIdFrame(id)`**: wird vom Client auf seinem Control-Stream gesendet, um Push-IDs bis einschließlich `id` zu erlauben. Das Auslassen von `MAX_PUSH_ID` belässt Server-Push deaktiviert.
- **`H3Frame.CancelPushFrame(push_id)`**: wird von einer der beiden Gegenstellen gesendet, um einen ausstehenden Push abzubrechen. Hat der Server den Push-Stream bereits geöffnet, setzt er diesen Stream mit `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`) zurück.

## Siehe auch {#see-also}

- [`core.net.h3` Übersicht](/de/docs/stdlib/net/http3/) — Modulübersicht und Konformitätsstatus.
- [HTTP/3-Frames](/de/docs/stdlib/net/http3/frames) — Control-Stream- und unidirektionale Streamtypen.
- [QPACK](/de/docs/stdlib/net/http3/qpack) — Kodierung simulierter Anfrage-Header für `PUSH_PROMISE`.
