---
sidebar_position: 2
locale: "de"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "144379506a04d945"
slug: "/de/docs/stdlib/net/http3/frames"
title: "HTTP/3-Frames (RFC 9114 §7)"
description: "Byte-exaktes Wire-Layout jedes HTTP/3-Frame-Typs auf Anfrage-, Antwort- und Steuer-Streams."
---

# HTTP/3-Frames — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Jeder HTTP/3-Frame besitzt dieselbe Grundstruktur:

```
HTTP/3 Frame Format {
    Type (i),              ← QUIC varint
    Length (i),            ← QUIC varint: payload byte-count
    Frame Payload (..),
}
```

Frames werden auf folgenden Streams übertragen:

- **Steuer-Stream (Control Stream)** — unidirektionaler Stream mit
  Stream-Typ-Präfix `0x00`, der von jeder Seite genau einmal geöffnet wird;
  trägt `SETTINGS`, `CANCEL_PUSH`, `GOAWAY` und `MAX_PUSH_ID`.
- **Anfrage-/Antwort-Streams** — vom Client initiierte bidirektionale
  QUIC-Streams (Stream-IDs `4 × N`, bis `2⁶² − 4`); tragen `DATA`, `HEADERS`
  und (Server → Client) `PUSH_PROMISE`.
- **Push-Stream** — vom Server initiierter unidirektionaler Stream mit
  Stream-Typ-Präfix `0x01` gefolgt vom `push_id`-Varint; trägt `HEADERS` und
  `DATA`.

Sowohl Type als auch Length sind QUIC-Ganzzahlen variabler Länge
(RFC 9000 §16). Unbekannte Frame-Typen auf Anfrage- oder Steuer-Streams MÜSSEN
ignoriert werden (RFC 9114 §7.2.8). GREASE-Frame-Typen `0x1F × N + 0x21` aus
RFC 8701 prüfen genau diese Disziplin.

## Frame-Katalog {#frame-catalogue}

| Typ | Name | Steuerung | Anfrage | Semantik |
|----:|------|:---------:|:-------:|----------|
| 0x00 | `DATA` | — | ✓ | Body-Bytestrom |
| 0x01 | `HEADERS` | — | ✓ | QPACK-kodierte Feldsektion |
| 0x03 | `CANCEL_PUSH` | ✓ | — | Server-Push ablehnen (`push_id`-Varint) |
| 0x04 | `SETTINGS` | ✓ | — | Parameterliste aus `(id, value)`-Varint-Paaren |
| 0x05 | `PUSH_PROMISE` | — | ✓ | Ankündigung eines Server-Push (`push_id` + Header) |
| 0x07 | `GOAWAY` | ✓ | — | Geordnetes Herunterfahren (`stream_id` oder `push_id`) |
| 0x0D | `MAX_PUSH_ID` | ✓ | — | Push-Budget erhöhen (`max_push_id`) |
| beliebig | `ReservedFrame` | beide | beide | Durchreichen; gemäß RFC 9114 §7.2.8 ignoriert |

In `core.net.h3.frame` serialisieren und parsen `encode_frame(&H3Frame, &mut List<Byte>)`
und `decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>` den
Summentyp `H3Frame` (`DataFrame`, `HeadersFrame`, `CancelPushFrame`,
`SettingsFrame`, `PushPromiseFrame`, `GoawayFrame`, `MaxPushIdFrame`,
`ReservedFrame`). Dekodierfehler treten als `H3FrameError` auf (`Truncated`,
`VarintFailure` oder `InvalidValue(Text)`).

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

Registrierte Bezeichner (`core.net.h3.frame` und `core.net.h3.settings`):

| ID | Name | Standard | RFC |
|---:|------|---------:|-----|
| 0x01 | `QPACK_MAX_TABLE_CAPACITY` | 0 | RFC 9204 §5 |
| 0x06 | `MAX_FIELD_SECTION_SIZE` | Unspezifiziert | RFC 9114 §7.2.4.1 |
| 0x07 | `QPACK_BLOCKED_STREAMS` | 0 | RFC 9204 §5 |
| 0x08 | `ENABLE_CONNECT_PROTOCOL` | 0 (aus) | RFC 9220 |
| 0x33 | `H3_DATAGRAM` | 0 (aus) | RFC 9297 |

`H3Settings.defaults()` lässt Bezeichner `0x06` aus. Um eine endliche maximale
unkomprimierte Feldsektionsgröße anzukündigen, rufen Sie
`with_field_section_limit(n)` auf. Null wird explizit kodiert. Werte oberhalb
von `2⁶² − 1` (`QUIC_VARINT_MAX`) geben `H3Error.SettingOutOfRange` zurück, da
sie nicht in eine QUIC-Ganzzahl variabler Länge passen.
`field_section_limit()` liefert `Maybe.None`, wenn die Gegenseite die
Einstellung ausgelassen hat, und `Maybe.Some(n)`, wenn sie einen Wert geliefert
hat. Unbekannte Bezeichner bleiben in `H3Settings.extras` erhalten.
Siehe [RFC 9114 §4.2.2](https://www.rfc-editor.org/rfc/rfc9114#section-4.2.2).

Byte-exakter `SETTINGS`-Frame mit `qpack_max_table_capacity=4`,
`max_field_section_size=8`:

```
[0x04]        ← SETTINGS type
[0x04]        ← length = 4
[0x01 0x04]   ← qpack_max_table_capacity = 4
[0x06 0x08]   ← max_field_section_size = 8
```

Siehe [`frame_encode_kat`](#references) und
[`settings_codepoints`](#references).

## Frame-Zulässigkeit (§7.2) {#frame-legality-7-2}

| Frame | Auf Steuerung | Auf Anfrage | Auf Push |
|-------|:---:|:---:|:---:|
| `DATA` | ✗ | ✓ | ✓ |
| `HEADERS` | ✗ | ✓ | ✓ |
| `CANCEL_PUSH` | ✓ | ✗ | ✗ |
| `SETTINGS` | nur als erster | ✗ | ✗ |
| `PUSH_PROMISE` | ✗ | ✓ (Server → Client) | ✗ |
| `GOAWAY` | ✓ | ✗ | ✗ |
| `MAX_PUSH_ID` | ✓ | ✗ | ✗ |
| `ReservedFrame` | ✓ | ✓ | ✓ |

Der Typ `H3Frame` stellt zwei Prädikatmethoden bereit:

```verum
implement H3Frame {
    public fn is_control_stream_legal(&self) -> Bool;
    public fn is_request_stream_legal(&self) -> Bool;
}
```

Ein unzulässiger Frame auf dem falschen Stream erzeugt
`H3Error.UnexpectedFrame { on_stream_kind, frame_type }` (und ein doppelter
`SETTINGS`-Frame erzeugt `H3Error.SettingsRepeat`); beide werden auf den
Wire-Anwendungscode `H3ErrorCode.H3_FRAME_UNEXPECTED` (`0x0105`) abgebildet.

## Verbindungsaufbau {#connection-establishment}

Jede Seite öffnet ihren Steuer-Stream, indem sie das Stream-Typ-Präfix (Varint
`0x00` für Steuerung) schreibt, unmittelbar gefolgt von einem `SETTINGS`-Frame:

```
[0x00]                                ← control stream type (varint)
[0x04] [len] [settings entries...]    ← SETTINGS frame
[further control frames...]
```

Weitere unidirektionale Stream-Typen (`UniStreamType`, kodiert/dekodiert durch
`encode_stream_type` und `decode_stream_type`):

- **Push-Stream** — Typ `0x01` (gefolgt vom `push_id`-Varint, serverinitiiert)
- **QPACK-Encoder-Stream** — Typ `0x02`
- **QPACK-Decoder-Stream** — Typ `0x03`

Jeder Endpunkt erzeugt seine eigenen unidirektionalen Steuer-, Encoder- und
Decoder-Streams. Siehe [QPACK](./qpack).

## Server-Push-Ablauf {#server-push-flow}

Der Client erlaubt Push durch Ankündigung von `MAX_PUSH_ID`; der Server sendet
ein `PUSH_PROMISE` auf einem Anfrage-Stream, das auf die `push_id` einer
gepushten Ressource verweist, und öffnet anschließend einen unidirektionalen
Push-Stream mit Antwort-Headern und -Body.

Wire-Layout von `PUSH_PROMISE`:

```
[0x05]                          ← type
[length]                        ← varint: push_id_len + encoded_headers_len
[push_id]                       ← varint
[encoded_headers ...]           ← QPACK field section
```

Flusssteuerung:

- `CANCEL_PUSH(push_id)` — beide Seiten können einen ausstehenden Push ablehnen.
- `MAX_PUSH_ID(id)` — der Client erhöht das Push-Kontingent des Servers.

Siehe [Server-Push](./server-push).

## GOAWAY {#goaway}

Signal für geordnetes Herunterfahren auf dem Steuer-Stream. Die Nutzlast ist ein
einzelnes Varint:

- **Vom Server:** die letzte vom Client initiierte Anfrage-`stream_id`, die der
  Server noch verarbeitet.
- **Vom Client:** die letzte `push_id`, die der Client noch akzeptiert.

Weitere Streams oberhalb dieses Bezeichners werden mit
`H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`) abgewiesen.

## Referenzen {#references}

- `core/net/h3/frame.vr`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/h3/frame_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/frame_type_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/settings_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/frame_qpack_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/h3_error_variants.vr`
