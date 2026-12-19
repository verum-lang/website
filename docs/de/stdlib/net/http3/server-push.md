---
sidebar_position: 5
title: "HTTP/3-Server-Push (RFC 9114 §4.6 + §7.2.5)"
description: "PUSH_PROMISE-Ausgabe, push_id-Lebenszyklus, MAX_PUSH_ID-Budget und CANCEL_PUSH."
locale: "de"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "dbebc3c33830ba5c"
slug: "/de/docs/stdlib/net/http3/server-push"
---

# HTTP/3-Server-Push — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

Server-Push ermöglicht es dem Ursprungsserver, Ressourcen präventiv zu senden,
die der Client benötigen wird, bevor dieser sie anfordert. Im Gegensatz zum
HTTP/2-Push (der in der Praxis eingestellt wurde) ist der HTTP/3-Push klar
abgegrenzt: Clients stimmen explizit über `MAX_PUSH_ID` zu, der Server kündigt
über `PUSH_PROMISE` an und öffnet einen unidirektionalen Push-Stream pro
Ressource.

## Lebenszyklus {#lifecycle}

```
Client                    Server
──────                    ──────
MAX_PUSH_ID(n) ────────►                          ← erhöht das Budget
                        ◄──── PUSH_PROMISE(id,H)   ← Ankündigung auf Request-Stream
                        ◄──── Push-Stream id=1   ← Uni-Stream öffnen (Typ 0x01)
                              [push_id][HEADERS][DATA...]
[optional]
CANCEL_PUSH(id) ───────►                          ← ausstehenden Push ablehnen
                        ◄──── CANCEL_PUSH(id)    ← Server zieht zurück
```

## PushEmitter (RFC 9114 §4.6) {#pushemitter-rfc-9114-4-6}

`PushEmitter.new()` startet ohne eine Zusage des Clients. `reserve(headers)`
gibt `PushError.BudgetExhausted` zurück, bis die Gegenstelle eine maximale
Push-ID bekannt gibt. `grant(0)` erlaubt genau eine Reservierung für die ID 0.
Höhere Limits schließen die angekündigte ID mit ein. Das Wiederholen einer
Zusage oder die Übergabe eines niedrigeren Werts behält das höchste empfangene
Limit bei.

Eine erfolgreiche Reservierung legt ihre ID über `id()` offen. Übergeben Sie das
Ergebnis von `into_frame()` an `encode_frame`, um ein `PUSH_PROMISE` auf dem
Request-Stream zu schreiben. Der Frame trägt dieselbe ID sowie die an `reserve`
übergebenen QPACK-Header-Bytes. Der Interpreter kodiert diese Frames. Unter
macOS kann ein nativer Aufruf von `encode_frame` das Programm mit Exit-Code 1
beenden, einschließlich bei einem ein Byte großen DATA-Frame.

Wenn ein Client eine ID abbricht, übergeben Sie diese an `mark_cancelled(id)`
und prüfen Sie `is_cancelled(id)`, bevor weitere Daten gesendet werden.
`mark_client_goneaway(cap)` weist nachfolgende Reservierungen ab `cap`
aufwärts zurück.

## PUSH_PROMISE-Frame (§7.2.5) {#pushpromise-frame-7-2-5}

```
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..)   ← QPACK-Feldabschnitt
}
```

Wird auf dem *Request-Stream* gesendet (nicht auf dem Push-Stream). Die `Push ID`
gibt an, welcher nachfolgende unidirektionale Push-Stream die Antwort trägt.
`Encoded Field Section` ist die QPACK-Wire-Darstellung für die
*Anfrage*-Header, die der Server simuliert.

## Push-Uni-Stream-Nutzdaten (§4.6) {#push-uni-stream-body-4-6}

```
[varint 0x01]                   ← Stream-Typ = Push-Stream
[varint push_id]                ← stimmt mit PUSH_PROMISE überein
[HEADERS-Frame]                 ← Antwortstatus + Antwort-Header
[DATA-Frame × N]                ← Antwortrumpf
[optionales TRAILERS]
```

## MAX_PUSH_ID-Frame (§7.2.7) {#maxpushid-frame-7-2-7}

```
MAX_PUSH_ID Frame {
    Type (i) = 0x0D,
    Length (i),
    Max Push ID (i),
}
```

Ein Client erhöht die Obergrenze durch das Senden von `MAX_PUSH_ID`. Der Server
darf IDs bis einschließlich des angekündigten Maximums verwenden.

## CANCEL_PUSH-Frame (§7.2.3) {#cancelpush-frame-7-2-3}

```
CANCEL_PUSH Frame {
    Type (i) = 0x03,
    Length (i),
    Push ID (i),
}
```

Beide Gegenstellen dürfen ihn senden: der Client, um eine ausstehende Zusage
abzulehnen; der Server, um eine Zusage zurückzuziehen, bevor der Push-Stream
geöffnet wird. Hat der Server den Stream bereits geöffnet, setzt er ihn mit
`H3_REQUEST_CANCELLED` zurück.

## Konfiguration {#configuration}

Ein Client kann Server-Push deaktiviert lassen, indem er auf `MAX_PUSH_ID`
verzichtet. Ein Server kann eine abgelehnte Reservierung überspringen und die
ursprüngliche Anfrage weiter bedienen.

## Referenzen {#references}

- `core/net/h3/push.vr`
- `vcs/specs/L2-standard/net/h3/push_emitter_typecheck.vr`
- `core/net/h3/frame.vr` — `PUSH_PROMISE`- / `CANCEL_PUSH`- / `MAX_PUSH_ID`-Encoder
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr` — byte-exaktes `PUSH_PROMISE`
  + `CANCEL_PUSH` + `MAX_PUSH_ID`
