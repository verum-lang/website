---
sidebar_position: 2
title: "HTTP/3-Frames (RFC 9114 §7)"
description: "Wire-Layout jedes HTTP/3-Frame-Typs, Stream-Zulässigkeitsregeln, SETTINGS-Bezeichner, Präfixe unidirektionaler Streams und GOAWAY-Semantik."
status: partial
status_detail: "HTTP/3-Frame-Codecs und Stream-Typ-Helfer sind in core.net.h3.{frame, settings} implementiert und verfügen über partielle Interpreter-Konformitätsabdeckung in core-tests/net/h3/frame, core-tests/net/h3/settings und core-tests/net/h3; native AOT-Parität wird separat verfolgt."
locale: "de"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "9cb78422f01a5002"
slug: "/de/docs/stdlib/net/http3/frames"
---

# HTTP/3-Frames — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Jeder HTTP/3-Frame teilt sich das Wire-Format nach RFC 9114 §7.1:

```text
HTTP/3 Frame Format {
    Type (i),              // QUIC-Ganzzahl variabler Länge
    Length (i),            // QUIC-Ganzzahl variabler Länge: Byte-Länge der Nutzdaten
    Frame Payload (..),
}
```

Frames werden auf drei QUIC-Stream-Kategorien übertragen:

- **Control-Stream** — unidirektionaler Stream mit Stream-Typ-Präfix `0x00`,
  einmalig pro Peer geöffnet; trägt `SETTINGS`, `CANCEL_PUSH`, `GOAWAY` und
  `MAX_PUSH_ID`.
- **Request- / Response-Streams** — vom Client initiierte bidirektionale
  Streams (IDs `4 * N`); tragen `DATA`, `HEADERS` und (Server an Client)
  `PUSH_PROMISE`.
- **Push-Streams** — vom Server initiierte unidirektionale Streams mit
  Stream-Typ-Präfix `0x01` gefolgt von `push_id`; tragen `HEADERS` und `DATA`.

Unbekannte Frame-Typen auf Request- oder Control-Streams bleiben als
`H3Frame.ReservedFrame` erhalten und werden gemäß RFC 9114 §7.2.8 ignoriert
(einschließlich GREASE-Typen `0x1F * N + 0x21`).

## Schnellstart {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.frame.{
    H3Frame, UniStreamType,
    encode_frame, decode_frame, encode_stream_type, decode_stream_type,
    SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE,
};

fn main() {
    // Control-Stream mit 0x00 gefolgt von einem SETTINGS-Frame einleiten.
    let mut wire: List<Byte> = List.new();
    encode_stream_type(&UniStreamType.ControlStream, &mut wire);

    let entries: List<(UInt64, UInt64)> = [
        (SETTING_QPACK_MAX_TABLE_CAPACITY, 4_u64),
        (SETTING_MAX_FIELD_SECTION_SIZE, 8_u64),
    ];
    let settings = H3Frame.SettingsFrame(entries);
    assert(settings.is_control_stream_legal());
    assert(!settings.is_request_stream_legal());
    encode_frame(&settings, &mut wire);

    // Das Präfix des unidirektionalen Streams und anschließend den SETTINGS-Frame dekodieren.
    let (stream_kind, prefix_len) = decode_stream_type(wire.as_slice()).unwrap();
    assert(stream_kind is UniStreamType.ControlStream);

    let (decoded, end_pos) = decode_frame(wire.as_slice(), prefix_len).unwrap();
    assert_eq(end_pos, wire.len());
    assert(decoded.is_control_stream_legal());
    print(f"h3 control stream + settings ok: {wire.len()}B\n");
}
```

## Frame-Katalog {#frame-catalogue}

| Typ | Name | Control | Request | Semantik |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `DATA` | — | Ja | Byte-Strom des Körpers |
| `0x01` | `HEADERS` | — | Ja | QPACK-kodierter Header-Abschnitt |
| `0x03` | `CANCEL_PUSH` | Ja | — | Server-Push ablehnen (`push_id`-Varint) |
| `0x04` | `SETTINGS` | Ja | — | Parameterliste aus `(id, value)`-Varint-Paaren |
| `0x05` | `PUSH_PROMISE` | — | Ja | Server-Push-Ankündigung (`push_id` + Header) |
| `0x07` | `GOAWAY` | Ja | — | Geordnetes Herunterfahren (`stream_id` oder `push_id`) |
| `0x0D` | `MAX_PUSH_ID` | Ja | — | Obergrenze für Server-Push-IDs anheben |
| Sonstiges | `ReservedFrame` | Ja | Ja | Ignorierter Erweiterungs- oder GREASE-Frame (RFC 9114 §7.2.8) |

`core.net.h3.frame` stellt `encode_frame(&H3Frame, &mut List<Byte>)` und
`decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>` über
`H3Frame` bereit (`DataFrame`, `HeadersFrame`, `CancelPushFrame`,
`SettingsFrame`, `PushPromiseFrame`, `GoawayFrame`, `MaxPushIdFrame`,
`ReservedFrame`). Dekodierfehler melden `H3FrameError` (`Truncated`,
`VarintFailure` oder `InvalidValue(Text)`).

## `SETTINGS`-Frame (`0x04`, §7.2.4) {#settings-frame-0x04-7-2-4}

```text
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

Registrierte Bezeichner in `core.net.h3.frame` (die ersten drei werden aus `core.net.h3` re-exportiert):

| ID | Konstante | Standard | RFC |
| ---: | --- | ---: | --- |
| `0x01` | `SETTING_QPACK_MAX_TABLE_CAPACITY` | `0` | RFC 9204 §5 |
| `0x06` | `SETTING_MAX_FIELD_SECTION_SIZE` | Unspezifiziert | RFC 9114 §7.2.4.1 |
| `0x07` | `SETTING_QPACK_BLOCKED_STREAMS` | `0` | RFC 9204 §5 |
| `0x08` | `SETTING_ENABLE_CONNECT_PROTOCOL` | `0` (aus) | RFC 9220 |
| `0x33` | `SETTING_H3_DATAGRAM` | `0` (aus) | RFC 9297 |

`H3Settings.defaults()` lässt `0x06` aus. Rufen Sie
`with_field_section_limit(n)` auf, um ein endliches Limit für die
unkomprimierte Headergröße anzukündigen (einschließlich `0`); Werte über
`2⁶² − 1` geben `H3Error.SettingOutOfRange` zurück. `field_section_limit()`
gibt `Maybe.None` zurück, wenn weggelassen, und `Maybe.Some(n)`, wenn
angegeben. Unbekannte Bezeichner bleiben innerhalb von `H3Settings` erhalten
(das Feld `extras` ist privat) und können über `H3Settings.to_entries(&self)`
inspiziert werden.

Beispiel eines `SETTINGS`-Frames mit `qpack_max_table_capacity = 4` und
`max_field_section_size = 8`:

```text
[0x04]        // SETTINGS-Typ
[0x04]        // Länge = 4 Bytes
[0x01 0x04]   // qpack_max_table_capacity = 4
[0x06 0x08]   // max_field_section_size = 8
```

## Stream-Zulässigkeit (§7.2) {#stream-legality-7-2}

| Frame | Control-Stream | Request-Stream | Push-Stream |
| --- | :---: | :---: | :---: |
| `DATA` | Nein | Ja | Ja |
| `HEADERS` | Nein | Ja | Ja |
| `CANCEL_PUSH` | Ja | Nein | Nein |
| `SETTINGS` | Nur erster Frame | Nein | Nein |
| `PUSH_PROMISE` | Nein | Ja (Server an Client) | Nein |
| `GOAWAY` | Ja | Nein | Nein |
| `MAX_PUSH_ID` | Ja | Nein | Nein |
| `ReservedFrame` | Ja | Ja | Ja |

`H3Frame` stellt `is_control_stream_legal(&self) -> Bool` und
`is_request_stream_legal(&self) -> Bool` bereit. Fehlplatzierte Frames
erzeugen `H3Error.UnexpectedFrame { on_stream_kind, frame_type }`, und
doppelte `SETTINGS`-Frames erzeugen `H3Error.SettingsRepeat`; beide werden auf
den Wire-Code `H3ErrorCode.H3_FRAME_UNEXPECTED` (`0x0105`) abgebildet.

## Präfixe unidirektionaler Streams (§6.2) {#unidirectional-stream-prefixes-6-2}

Jeder Peer öffnet seinen Control-Stream mit dem Varint-Präfix `0x00`, direkt
gefolgt von `SETTINGS`:

```text
[0x00]                                // ControlStream
[0x04] [len] [settings entries...]    // SETTINGS-Frame
[subsequent control frames...]
```

`UniStreamType` (`encode_stream_type` / `decode_stream_type` in
`core.net.h3.frame`) deckt ab:

- `0x00` — Control-Stream (`STREAM_TYPE_CONTROL`)
- `0x01` — Push-Stream (`STREAM_TYPE_PUSH`, gefolgt vom `push_id`-Varint)
- `0x02` — QPACK-Encoder-Stream
- `0x03` — QPACK-Decoder-Stream

## `GOAWAY` (`0x07`) {#goaway-0x07}

Signal zum geordneten Herunterfahren auf dem Control-Stream mit einem Varint:

- **Server an Client**: die letzte vom Client initiierte
  Request-`stream_id`, die der Server noch verarbeitet.
- **Client an Server**: die letzte `push_id`, die der Client noch akzeptiert.

Streams jenseits dieser Schwelle werden mit `H3ErrorCode.H3_REQUEST_CANCELLED`
(`0x010C`) abgewiesen.

## Siehe auch {#see-also}

- [`core.net.h3` Überblick](/de/docs/stdlib/net/http3/) — Modulübersicht und Konformitätsstatus.
- [QPACK](/de/docs/stdlib/net/http3/qpack) — Kodierung des Header-Abschnitts in `HEADERS` und `PUSH_PROMISE`.
- [Server Push](/de/docs/stdlib/net/http3/server-push) — `PUSH_PROMISE`, `MAX_PUSH_ID` und `CANCEL_PUSH`.
