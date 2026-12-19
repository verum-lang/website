---
sidebar_position: 2
title: "HTTP/3-Frames (RFC 9114 §7)"
description: "Bytegenaues Wire-Layout jedes HTTP/3-Frame-Typs auf Anfrage-, Antwort- und Steuerungs-Streams."
locale: "de"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "221f2015c3d103a5"
slug: "/de/docs/stdlib/net/http3/frames"
---

# HTTP/3-Frames — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Jeder HTTP/3-Frame besitzt die gemeinsame Form:

```
HTTP/3 Frame Format {
    Type (i),              ← QUIC-Varint
    Length (i),            ← QUIC-Varint: Byte-Anzahl der Payload
    Frame Payload (..),
}
```

Frames werden übertragen auf:

- **Control-Stream** — vom Server initiierter unidirektionaler Stream 0x03; SETTINGS,
  CANCEL_PUSH, GOAWAY, MAX_PUSH_ID.
- **Request- / Response-Streams** — bidirektionale Streams 0x00–0xFFFFFFFC;
  DATA, HEADERS, PUSH_PROMISE.
- **Push-Stream** — vom Server initiierter unidirektionaler Stream 0x01; HEADERS, DATA.

Sowohl Type als auch Length sind QUIC-Varints (§16). Unbekannte Frame-Typen auf
Request- oder Control-Streams MÜSSEN ignoriert werden (§7.2.8). GREASE-Frame-Typen
`0x1F × N + 0x21` aus RFC 8701 prüfen genau dieses Verhalten.

## Frame-Katalog {#frame-catalogue}

| Typ | Name | Control | Request | Semantik |
|----:|------|:-------:|:-------:|----------|
| 0x00 | `DATA` | — | ✓ | Body-Bytestream |
| 0x01 | `HEADERS` | — | ✓ | QPACK-kodierter Feldabschnitt |
| 0x03 | `CANCEL_PUSH` | ✓ | — | Server-Push ablehnen (`push_id`-Varint) |
| 0x04 | `SETTINGS` | ✓ | — | Parameterliste aus `(id, value)`-Varint-Paaren |
| 0x05 | `PUSH_PROMISE` | — | ✓ | Server-Push-Ankündigung (`push_id` + Header) |
| 0x07 | `GOAWAY` | ✓ | — | Geordnetes Herunterfahren (`stream_id` oder `push_id`) |
| 0x0D | `MAX_PUSH_ID` | ✓ | — | Push-Budget erhöhen (`max_push_id`) |
| beliebig | `ReservedFrame` | beide | beide | Durchreichen, .8 ignorieren |

## SETTINGS-Frame-Body (§7.2.4) {#settings-frame-body-7-2-4}

```
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

Registrierte Bezeichner:

| ID | Name | Standard | RFC |
|---:|------|---------:|-----|
| 0x01 | `QPACK_MAX_TABLE_CAPACITY` | 0 | RFC 9204 §5 |
| 0x06 | `MAX_FIELD_SECTION_SIZE` | Unspezifiziert | RFC 9114 §7.2.4.1 |
| 0x07 | `QPACK_BLOCKED_STREAMS` | 0 | RFC 9204 §5 |
| 0x08 | `ENABLE_CONNECT_PROTOCOL` | 0 (aus) | RFC 9220 |
| 0x33 | `H3_DATAGRAM` | 0 (aus) | RFC 9297 |

`H3Settings.defaults()` lässt Bezeichner 0x06 weg. Um eine endliche
maximale unkomprimierte Feldabschnittsgröße anzukündigen, rufen Sie `with_field_section_limit(n)` auf.
Null wird explizit kodiert. Werte über 2⁶² − 1 geben
`H3Error.SettingOutOfRange` zurück, da sie nicht in einen QUIC-Varint-Integer passen.
`field_section_limit()` gibt `Maybe.None` zurück, wenn der Peer die Einstellung weggelassen hat,
und `Maybe.Some(n)`, wenn er einen Wert angegeben hat.
[RFC 9114 §4.2.2](https://www.rfc-editor.org/rfc/rfc9114#section-4.2.2)

Bytegenaues SETTINGS mit `qpack_max_table_capacity=4`,
`max_field_section_size=8`:

```
[0x04]        ← SETTINGS-Typ
[0x04]        ← Länge = 4
[0x01 0x04]   ← qpack_max_table_capacity = 4
[0x06 0x08]   ← max_field_section_size = 8
```

Siehe [`frame_encode_kat`](#references) und
[`settings_codepoints`](#references).

## Frame-Zulässigkeit (§7.2) {#frame-legality-7-2}

| Frame | Auf Control | Auf Request | Auf Push |
|-------|:---:|:---:|:---:|
| DATA | ✗ | ✓ | ✓ |
| HEADERS | ✗ | ✓ | ✓ |
| CANCEL_PUSH | ✓ | ✗ | ✗ |
| SETTINGS | nur zuerst | ✗ | ✗ |
| PUSH_PROMISE | ✗ | ✓ (Client → Server) | ✗ |
| GOAWAY | ✓ | ✗ | ✗ |
| MAX_PUSH_ID | ✓ | ✗ | ✗ |
| ReservedFrame | ✓ | ✓ | ✓ |

Der ADT trägt dies in zwei Prädikatsmethoden:

```verum
implement H3Frame {
    public fn is_control_stream_legal(&self) -> Bool;
    public fn is_request_stream_legal(&self) -> Bool;
}
```

Ein unzulässiger Frame auf dem falschen Stream löst `H3Error.FRAME_UNEXPECTED` aus.

## Verbindungsaufbau {#connection-establishment}

Das erste Byte auf dem Control-Stream muss das Stream-Typ-Präfix sein
(Varint `0x00` für Control), unmittelbar gefolgt von einem SETTINGS-Frame:

```
[0x00]                                ← Control-Stream-Typ (Varint)
[0x04] [len] [settings entries...]    ← SETTINGS-Frame
[weitere Control-Frames...]
```

Weitere vom Server initiierte unidirektionale Streams:

- **QPACK-Encoder-Stream** — Typ `0x02`
- **QPACK-Decoder-Stream** — Typ `0x03`

Der Client sendet seine eigenen Encoder- / Decoder-Streams entsprechend den Rollen.
Siehe [QPACK](./qpack).

## Server-Push-Ablauf {#server-push-flow}

Der Client erlaubt Push, indem er `MAX_PUSH_ID` ankündigt; der Server öffnet einen
PUSH_PROMISE auf einem Request-Stream mit Bezug auf eine `push_id` der gepushten Ressource;
der Server öffnet anschließend einen Push-Unidirektional-Stream, der die
Antwort-Header und den Body trägt.

PUSH_PROMISE auf der Leitung:

```
[0x05]                          ← Typ
[length]                        ← Varint: push_id_len + encoded_headers_len
[push_id]                       ← Varint
[encoded_headers ...]           ← QPACK-Feldabschnitt
```

Flusssteuerung:

- `CANCEL_PUSH(push_id)` — jede Seite lehnt einen ausstehenden Push ab.
- `MAX_PUSH_ID(id)` — der Client erhöht das Push-Kontingent des Servers.

Siehe [Server-Push](./server-push).

## GOAWAY {#goaway}

Signal zum geordneten Herunterfahren auf dem Control-Stream. Die Nutzlast ist ein einzelner
Varint:

- **Vom Server:** die letzte `stream_id`, die der Server noch verarbeitet.
- **Vom Client:** die letzte `push_id`, die der Client noch akzeptiert.

Weitere Streams oberhalb dieser ID müssen mit
`H3_REQUEST_CANCELLED` zurückgesetzt werden.

## Referenzen {#references}

- `core/net/h3/frame.vr`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/h3/frame_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/frame_type_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/settings_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/frame_qpack_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/h3_error_variants.vr`
