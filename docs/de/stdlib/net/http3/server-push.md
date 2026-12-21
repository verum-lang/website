---
sidebar_position: 5
title: "HTTP/3-Server-Push (RFC 9114 §4.6 + §7.2.5)"
description: "PUSH_PROMISE-Ausgabe, push_id-Lebenszyklus, MAX_PUSH_ID-Budget und CANCEL_PUSH."
locale: "de"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "c1b695626a431e12"
slug: "/de/docs/stdlib/net/http3/server-push"
---

# HTTP/3-Server-Push — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

Server-Push ermöglicht es dem Ursprungsserver, Antworten proaktiv zu senden,
die der Client benötigt, bevor er sie anfordert. HTTP/3 grenzt Server-Push
explizit ein: Clients stimmen per `MAX_PUSH_ID`-Obergrenze zu, der Server
kündigt einen Push per `PUSH_PROMISE` auf einem bestehenden Anfragestream an
und liefert die gepushte Antwort auf einem eigenen unidirektionalen
Push-Stream aus.

## Lebenszyklus {#lifecycle}

```
Client                    Server
──────                    ──────
MAX_PUSH_ID(n) ────────►                          ← erhöht das Budget
                        ◄──── PUSH_PROMISE(id,H)   ← Ankündigung auf Anfragestream
                        ◄──── Push-Stream (id)   ← öffnet Uni-Stream (Typ 0x01)
                              [push_id][HEADERS][DATA...]
[optional]
CANCEL_PUSH(id) ───────►                          ← lehnt ausstehenden Push ab
                        ◄──── CANCEL_PUSH(id)    ← Server zieht zurück
```

## PushEmitter (RFC 9114 §4.6) {#pushemitter-rfc-9114-4-6}

`core.net.h3.push` (re-exportiert über `core.net.h3.*`) stellt `PushEmitter`,
`PushReservation`, `PushError` und `PUSH_STREAM_TYPE` bereit.

`PushEmitter.new()` startet ohne Freigabe des Clients. Ein Aufruf von
`reserve(headers)` vor einer Freigabe liefert
`PushError.BudgetExhausted { requested, limit }`. `grant(0)` erlaubt genau eine
Reservierung für Push-ID `0`; höhere Grenzen schließen die angekündigte ID ein.
Wiederholte Freigaben oder niedrigere Werte behalten das bisher höchste
empfangene Limit bei.

Ein erfolgreicher Aufruf von `reserve(encoded_headers)` liefert eine
`PushReservation`:

- `id(&self) -> UInt64` gibt die zugewiesene Push-ID zurück.
- `into_frame(self) -> H3Frame` liefert einen `H3Frame.PushPromiseFrame` mit
  der Push-ID und den an `reserve` übergebenen QPACK-kodierten Anfrage-Headern.

Übergeben Sie den erzeugten Frame an
`core.net.h3.frame.encode_frame(&frame, &mut out)`, um das `PUSH_PROMISE` auf
dem ursprünglichen Anfragestream zu serialisieren:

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

Wenn ein Client eine Push-ID abbricht, vermerken Sie sie mit
`mark_cancelled(push_id)` und prüfen Sie `is_cancelled(push_id)`, bevor der
Push-Stream geöffnet oder beschrieben wird. `mark_client_goneaway(max_push_id)`
speichert eine Client-`GOAWAY`-Grenze, sodass weitere Reservierungen ab
`max_push_id` mit `PushError.ClientGoneAway` fehlschlagen. `PushError`
definiert außerdem `AlreadyCancelled(UInt64)` für Aufrufer, die
Abbruchprüfungen in der Integrationsschicht erzwingen.

`PushEmitter` verwaltet das serverseitige Push-ID-Budget, die Abbruchmenge und
die `GOAWAY`-Obergrenze lokal; `H3Connection` akzeptiert `CANCEL_PUSH`- und
`MAX_PUSH_ID`-Frames auf dem Kontrollstream, während das Öffnen und Beschreiben
unidirektionaler Push-Streams durchgängig vom Aufrufer bzw. der
Server-Integrationsschicht gesteuert wird.

## PUSH_PROMISE-Frame (§7.2.5) {#pushpromise-frame-7-2-5}

```
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..)   ← QPACK-Feldabschnitt
}
```

Wird auf dem *Anfragestream* (nicht auf dem Push-Stream) gesendet. Die
`Push ID` bestimmt, welcher unidirektionale Push-Stream die Antwort trägt.
`Encoded Field Section` ist der QPACK-Feldabschnitt für die *Anfrage*-Header,
die der Server simuliert.

## Push-Uni-Stream-Nutzdaten (§4.6) {#push-uni-stream-body-4-6}

```
[varint 0x01]                   ← Stream-Typ = Push-Stream
[varint push_id]                ← entspricht dem PUSH_PROMISE
[HEADERS-Frame]                 ← Antwortstatus + Antwort-Header
[DATA-Frame × N]                ← Antwort-Body
[optionale TRAILERS]
```

`core.net.h3.push.PUSH_STREAM_TYPE` definiert das Stream-Typ-Byte `0x01_u8`.
`core.net.h3.frame` stellt darüber hinaus `STREAM_TYPE_PUSH`,
`UniStreamType.PushStream(UInt64)`, `encode_stream_type` und
`decode_stream_type` zum Kodieren und Dekodieren des unidirektionalen
Stream-Präfixes bereit.

## MAX_PUSH_ID-Frame (§7.2.7) {#maxpushid-frame-7-2-7}

```
MAX_PUSH_ID Frame {
    Type (i) = 0x0D,
    Length (i),
    Max Push ID (i),
}
```

Ein Client erhöht die Obergrenze durch Senden von `H3Frame.MaxPushIdFrame(id)`
auf seinem Kontrollstream. Der Server darf Push-IDs bis einschließlich des
angekündigten Maximums verwenden.

## CANCEL_PUSH-Frame (§7.2.3) {#cancelpush-frame-7-2-3}

```
CANCEL_PUSH Frame {
    Type (i) = 0x03,
    Length (i),
    Push ID (i),
}
```

Beide Kommunikationspartner können `H3Frame.CancelPushFrame(push_id)` senden:
der Client, um eine ausstehende Zusage abzulehnen, oder der Server, um sie vor
dem Öffnen des Push-Streams zurückzuziehen. Hat der Server den Stream bereits
geöffnet, setzt er ihn mit `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`)
zurück.

## Konfiguration {#configuration}

Ein Client lässt Server-Push deaktiviert, indem er `MAX_PUSH_ID` weglässt. Ein
Server kann einen Reservierungsfehler wie `PushError.BudgetExhausted` oder
`PushError.ClientGoneAway` ignorieren und die ursprüngliche Anfrage ohne Push
weiterbearbeiten.

## Referenzen {#references}

- `core/net/h3/push.vr`
- `vcs/specs/L2-standard/net/h3/push_emitter_typecheck.vr`
- `core/net/h3/frame.vr` — `PUSH_PROMISE`- / `CANCEL_PUSH`- / `MAX_PUSH_ID`-
  und `UniStreamType`-Encoder
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr` — bytegenauer KAT für
  `PUSH_PROMISE` + `CANCEL_PUSH` + `MAX_PUSH_ID`
