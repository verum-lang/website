---
sidebar_position: 37
title: "core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK"
description: "HTTP/2-Wire-Protokoll in reinem Verum (Frame-Schicht, SETTINGS, Stream-Zustandsautomat) und HPACK-Header-Komprimierung (statische/dynamische Tabellen, Huffman, Literalformen). Die Grundlage für jeden HTTP/2-Client, -Server oder -Proxy."
status: partial
status_detail: "Interpreter-Konformitätstests bestehen in allen 8 Submodulen unter core-tests/net/http2: error, hpack, static_table und stream sind stable, während die Dachmodul-, frame-, settings- und huffman-Suiten über partial-Abdeckung verfügen; native AOT-Parität wird gesondert verfolgt."
locale: "de"
canonicalId: "stdlib/http2"
canonicalSha256: "d1b7a0953f3b7fb7"
slug: "/de/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

Implementierung von HTTP/2 (RFC 7540 / RFC 9113) und seinem zugehörigen
Header-Komprimierungsformat HPACK (RFC 7541) in reinem Verum, angesiedelt in
**Ring 5 — domain** in `core/rings.toml`. `core.net.http2` liefert die
Wire-Level-Primitiven — Frame-Kodierung/-Dekodierung, HPACK-Encoder/-Decoder,
SETTINGS-Validierung und den pro Stream geführten endlichen Zustandsautomaten —,
aus denen ein HTTP/2-Client, -Server oder transparenter Proxy zusammengesetzt
wird.

## Eine HTTP/2-Komponente wählen {#choosing-an-http2-component}

| Bedarf | Verwenden | Modul |
| --- | --- | --- |
| 9-Byte-Header und typisierte Frames parsen oder serialisieren (`DATA`, `HEADERS`, `SETTINGS`, `PING`, `GOAWAY`, `WINDOW_UPDATE`, `RST_STREAM`, `CONTINUATION`) | `FrameHeader`, `Http2Frame`, `FrameType`, `FrameFlags` | `core.net.http2.frame` |
| Verbindungsgrenzen aushandeln und RFC-§6.5.2-Grenzwerte validieren | `Settings`, `SettingId`, `apply` | `core.net.http2.settings` |
| Header-Blöcke mit statischen/dynamischen Tabellen komprimieren und dekomprimieren | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable` | `core.net.http2.hpack` |
| Stream-Lebenszyklusübergänge nach RFC §5.1 verfolgen und Stream-IDs zuweisen | `StreamFsm`, `StreamState`, `StreamEvent` | `core.net.http2.stream` |
| Gemeinsamer Huffman-Codec oder 61-Einträge umfassende statische Header-Tabelle (auch von QPACK wiederverwendet) | `huffman`, `static_table` | `core.net.http2.huffman` / `core.net.http2.static_table` |
| Netzwerkfunktionen höherer Ebene, QUIC/HTTP/3-Transport oder Service-Mesh-Kontrollebenen | [`core.net`](./net), [`core.net.quic` / HTTP/3](./quic-http3) oder [`core.mesh`](./mesh) | Verwandte Netzwerk- / Mesh-Module |

## Spezifikationsabgleich {#spec-alignment}

| Spezifikation | Titel | Abdeckung |
| --- | --- | --- |
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | Frame-Schicht, SETTINGS, Stream-FSM, GOAWAY, Fehlercodes |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | Statische Tabelle (§A), dynamische Tabelle, Huffman (§B), Integer-Codec (§5.1), Literalformen (§6.1–§6.3) |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2 (ersetzt 7540) | Klarstellungen fortgeführt; der veraltete Stream-Prioritätsbaum ist nicht implementiert |

## Modulstruktur {#module-layout}

| Submodul | Zweck |
| --- | --- |
| `core.net.http2` (`mod`) | `PREFACE` (24-Byte-Magic-Sequenz) und Re-Exporte der zentralen Framing-, SETTINGS-, HPACK-Encoder-/-Decoder-, Stream-FSM- und Fehlertypen (Submodule direkt einbinden für `StreamEvent`, `PriorityData`, Settings-Konstanten, `Http2DynamicTable`, `huffman` und `static_table`) |
| `core.net.http2.error` | bereichsmarkierte Variante `Http2Error`, `ErrorCode` mit allen 14 RFC-§7-Konstanten, `connection_error`, `stream_error` |
| `core.net.http2.frame` | `FrameHeader`, typisierter ADT `Http2Frame`, `FrameType`, `FrameFlags`, `PriorityData`, `encode` / `decode_payload` |
| `core.net.http2.settings` | `Settings`, `SettingId`, RFC-§6.5.2-Standardwerte, bereichsprüfendes `apply` |
| `core.net.http2.huffman` | Huffman-Kodierung gemäß RFC 7541 Anhang B und begrenzte Dekodierung, gemeinsam genutzt von HPACK und QPACK |
| `core.net.http2.static_table` | 61-Einträge umfassende statische HPACK-Tabelle (RFC 7541 §A) |
| `core.net.http2.hpack` | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable`, `HpackError` |
| `core.net.http2.stream` | `StreamFsm`, `StreamState`, `StreamEvent`, `StreamTransitionError`, Stream-ID-Allokatoren |

## Schnellstart {#quick-start}

Kodieren und dekodieren Sie einen HTTP/2-HPACK-Header-Block und überführen Sie den Zustandsautomaten eines Client-Streams von `Idle` nach `Closed`:

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder};
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

fn main() {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new(":method", "GET"));
    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);

    let mut dec = HpackDecoder.new();
    let decoded = dec.decode(block.as_slice()).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].name(), ":method");
    assert_eq(*decoded[0].value(), "GET");

    let mut fsm = StreamFsm.new(1);
    fsm.step(&StreamEvent.SendHeaders { end_stream: true }).unwrap();
    fsm.step(&StreamEvent.RecvHeaders { end_stream: true }).unwrap();
    assert_eq(fsm.state(), StreamState.Closed);
}
```

## Verbindungspräambel {#connection-preface}

Jede HTTP/2-Verbindung beginnt damit, dass der Client unmittelbar nach
Abschluss des per ALPN ausgehandelten TLS (`h2`) exakt diese 24 Bytes
(RFC 9113 §3.4) sendet:

```verum
mount core.net.http2.{PREFACE, Http2Error};
mount core.net.tcp.TcpStream;

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
// Auf TcpStream write_all_bytes(&PREFACE).await verwenden (TlsStream stellt async write_all bereit).
// Die Hilfsfunktion read_exact_24 liest 24 Bytes vom Transport und bildet I/O-Fehler auf Http2Error.IoFailure ab.
async fn exchange_preface(stream: &mut TcpStream) -> Result<(), Http2Error> {
    stream.write_all_bytes(&PREFACE[..]).await
        .map_err(|e| Http2Error.IoFailure(f"{e}"))?;
    let got: [Byte; 24] = read_exact_24(stream).await?;
    if got != PREFACE {
        return Result.Err(Http2Error.BadClientPreface);
    }
    Result.Ok(())
}
```

Nach der Präambel sendet jeder Peer einen `SETTINGS`-Frame; `SETTINGS`-Frames
sind verpflichtend und erscheinen vor jedem anderen Frame-Typ.

## Frame-Pipeline {#frame-pipeline}

```mermaid
flowchart LR
    R[Read 9-byte header] --> D[FrameHeader.decode]
    D --> B{"length <= MAX_FRAME_SIZE?"}
    B -->|no| G[GOAWAY + FRAME_SIZE_ERROR]
    B -->|yes| P[Read payload]
    P --> F[Http2Frame.decode_payload]
    F --> M[Dispatch by variant]
```

Eine minimale Frame-Schleife (wobei `read_exact_9`, `read_exact_owned` und `send_settings_ack` Transport-Hilfsfunktionen sind, die I/O-Fehler auf `Http2Error.IoFailure` abbilden):

```verum
mount core.net.tcp.{TcpStream};
mount core.net.http2.{
    FrameHeader, Http2Frame, Settings, Http2Error, ErrorCode, connection_error,
};

async fn run_frame_loop(
    mut stream: TcpStream,
    mut settings: Settings,
) -> Result<(), Http2Error> {
    loop {
        let hdr_buf: [Byte; 9] = read_exact_9(&mut stream).await?;
        let header = FrameHeader.decode(&hdr_buf[..])?;

        if (header.length as UInt32) > settings.max_frame_size {
            return Result.Err(connection_error(
                ErrorCode.FRAME_SIZE_ERROR,
                &"over-limit",
            ));
        }
        let payload = read_exact_owned(&mut stream, header.length).await?;
        let frame = Http2Frame.decode_payload(&header, payload.as_slice())?;

        match frame {
            Http2Frame.SettingsFrame { ack, params } => {
                if !ack {
                    let mut i: Int = 0;
                    while i < params.len() {
                        let (id, value) = params[i];
                        settings.apply(id, value)?;
                        i = i + 1;
                    }
                    send_settings_ack(&mut stream).await?;
                }
            },
            Http2Frame.HeadersFrame { stream_id, block_fragment, end_stream, .. } => {
                // HPACK-Dekodierung + StreamFsm-Schritt + Anwendungs-Dispatch.
            },
            Http2Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // Flusskontroll-Verrechnung + Body-Zusammensetzung.
            },
            Http2Frame.GoAwayFrame { .. } => {
                return Result.Ok(());
            },
            _ => {
                // PING, WINDOW_UPDATE, RST_STREAM, PRIORITY, CONTINUATION, UnknownFrame
            },
        }
    }
}
```

## Frame-Typen (`Http2Frame`, RFC 9113 §6) {#frame-types-http2frame-rfc-9113-6}

| `Http2Frame`-Variante | `FrameType`-Wire-Byte | Zweck | Gültige Stream-ID |
| --- | --- | --- | --- |
| `DataFrame` | `0x0` | Anwendungs-Nutzdaten; flusskontrolliert | stream ≠ 0 |
| `HeadersFrame` | `0x1` | Anfrage-/Antwort-Header-Blockfragment | stream ≠ 0 |
| `PriorityFrame` | `0x2` | Hinweisende Priorität (veraltet in RFC 9113) | stream ≠ 0 |
| `RstStreamFrame` | `0x3` | Einzelnen Stream beenden | stream ≠ 0 |
| `SettingsFrame` | `0x4` | Verbindungsparameter oder ACK | stream = 0 |
| `PushPromiseFrame` | `0x5` | Server-Push-Reservierung | stream ≠ 0 |
| `PingFrame` | `0x6` | Keepalive / RTT-Probe (8 opake Bytes) | stream = 0 |
| `GoAwayFrame` | `0x7` | Geordnetes Herunterfahren der Verbindung | stream = 0 |
| `WindowUpdateFrame` | `0x8` | Flusskontroll-Gutschrift erhöhen | 0 oder Stream-ID |
| `ContinuationFrame` | `0x9` | Fortsetzungsfragment für `HEADERS` / `PUSH_PROMISE` | stream ≠ 0 |
| `UnknownFrame` | `> 0x9` | Unbekannter Erweiterungs-Frame, roh erhalten | jede gültige 31-Bit-ID |

Ein Frame, der mit falscher Stream-ID eintrifft, erscheint als
`Http2Error.ConnectionError` mit `ErrorCode.PROTOCOL_ERROR` — gemäß
RFC 9113 §5.1 ist `stream 0` für verbindungsweite Frames reserviert und kann
keine Anfrage- oder Antwortdaten tragen.
`Http2Frame.encode(&self, out: &mut List<Byte>) -> Result<(), Http2Error>` prüft Stream-IDs,
Nutzdatengrenzen und Prioritätsabhängigkeiten, bevor Bytes an `out` angehängt
werden.

## `SettingId` und `Settings` {#settingid-and-settings}

```verum
public type SettingId is {
    value: UInt16,
};

implement SettingId {
    public const HEADER_TABLE_SIZE: UInt16      = 0x1;
    public const ENABLE_PUSH: UInt16            = 0x2;
    public const MAX_CONCURRENT_STREAMS: UInt16 = 0x3;
    public const INITIAL_WINDOW_SIZE: UInt16    = 0x4;
    public const MAX_FRAME_SIZE: UInt16         = 0x5;
    public const MAX_HEADER_LIST_SIZE: UInt16   = 0x6;
}
```

### Standardwerte und Grenzen {#default-values-and-bounds}

| Parameter | RFC-Standard | Durch `Settings.apply` erzwungene Grenzen |
| --- | --- | --- |
| `HEADER_TABLE_SIZE` | `4096` | Vorzeichenlos 32-Bit, keine feste Obergrenze |
| `ENABLE_PUSH` | `1` (`true`) | `0` oder `1` — jeder andere Wert liefert `PROTOCOL_ERROR` |
| `MAX_CONCURRENT_STREAMS` | `0xFFFFFFFF` (unbegrenzt) | `0` deaktiviert neue Streams (zulässig) |
| `INITIAL_WINDOW_SIZE` | `65535` | `<= 2³¹ − 1` (`0x7FFFFFFF`); Überlauf liefert `FLOW_CONTROL_ERROR` |
| `MAX_FRAME_SIZE` | `16384` | `16384` (`2¹⁴`) bis `16777215` (`2²⁴ − 1`); außerhalb liefert `PROTOCOL_ERROR` |
| `MAX_HEADER_LIST_SIZE` | `0xFFFFFFFF` (unbegrenzt) | Hinweisend — Peers dürfen dennoch größere Listen senden |

`Settings.apply(id, value)` führt diese Bereichsprüfungen durch und gibt bei
Verletzung `Http2Error.ConnectionError` zurück, sodass ein fehlerhafter Peer den
Verbindungszustand nicht stillschweigend korrumpieren kann. Unbekannte
`SettingId`-Werte werden gemäß RFC 9113 §6.5.2 ignoriert.

## HPACK (`core.net.http2.hpack`) {#hpack-core-net-http2-hpack}

HPACK kodiert eine Folge von Header-Feldern als Wire-Repräsentationen:

| Form | Präfix | Abschnitt RFC 7541 | Verwendung |
| --- | --- | --- | --- |
| Indiziertes Header-Feld | `0b1xxxxxxx` | §6.1 | Verweis auf Eintrag der statischen oder dynamischen Tabelle |
| Literal mit inkrementeller Indizierung | `0b01xxxxxx` | §6.2.1 | Ausgeben und in die dynamische Tabelle einfügen |
| Literal ohne Indizierung | `0b0000xxxx` | §6.2.2 | Ausgeben ohne Einfügen |
| Literal niemals indiziert | `0b0001xxxx` | §6.2.3 | Ausgeben; Proxys müssen die Never-Indexed-Kodierung bewahren (für Geheimnisse) |
| Aktualisierung der dynamischen Tabellengröße | `0b001xxxxx` | §6.3 | Dynamische Tabelle des Decoders verkleinern oder vergrößern |

### Encoder-/Decoder-Paar {#encoder-decoder-pair}

Halten Sie je Richtung einer Verbindung einen `HpackEncoder` und einen
`HpackDecoder`. Im folgenden Beispiel gelangt der erste Header in die dynamische
Tabelle, während der zweite die Never-Indexed-Repräsentation verwendet:

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder, HpackError};

fn encode_and_read() -> Result<List<HeaderField>, HpackError> {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new("x-key", "second"));

    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);
    enc.encode_never_indexed(&HeaderField.new("x-another", "third"), &mut block);

    let mut dec = HpackDecoder.new();
    dec.decode(block.as_slice())
}
```

Der Decoder gibt die Felder in Wire-Reihenfolge zurück. `name()` und `value()`
jedes Feldes leihen dessen Text aus. Ungültige Indizes erzeugen
`HpackError.InvalidIndex`.

### Größenanpassung der dynamischen Tabelle {#dynamic-table-sizing}

Die dynamische Tabelle startet bei `core.net.http2.settings.DEFAULT_HEADER_TABLE_SIZE = 4096` Bytes.
Der Aufruf von `decoder.set_max_table_size(size)` aktualisiert die zulässige
Obergrenze und verkleinert die Tabelle sofort, wenn `size` kleiner als das
aktuelle Tabellenlimit ist; das Vergrößern der aktiven Tabellengröße erfolgt,
wenn der Peer eine §6.3-Anweisung zur Aktualisierung der dynamischen
Tabellengröße in einem Header-Block sendet. Der Encoder plant eine
Größenänderung über `schedule_resize(new_max)` und sendet vor dem nächsten
kodierten Header-Block eine §6.3-Größenaktualisierung.

Jeder Eintrag belegt `name.len() + value.len() + 32` Bytes. Das Einfügen eines
Eintrags, der größer als die aktuelle Maximalgröße ist, leert die dynamische
Tabelle und gibt dennoch das dekodierte Header-Feld aus.

### Huffman-Codec (`core.net.http2.huffman`) {#huffman-codec-core-net-http2-huffman}

`core.net.http2.huffman` stellt die Huffman-Zeichenkettenkodierung nach RFC 7541 §5.2 / Anhang B sowie eine begrenzte Dekodierung bereit (gemeinsam genutzt mit QPACK in `core.net.h3`):

| Funktion / Typ | Signatur / Varianten | Semantik |
| --- | --- | --- |
| `encode` | `fn(input: &[Byte], out: &mut List<Byte>)` | Hängt eine mit EOS aufgefüllte Huffman-kodierte Zeichenkette an `out` an |
| `encoded_length` | `fn(input: &[Byte]) -> Int` | Exakte kodierte Bytelänge einschließlich abschließendem EOS-Präfix-Padding |
| `decode` | `fn(input: &[Byte], max_output: Int, out: &mut List<Byte>) -> Result<Int, DecodeError>` | Hängt bis zu `max_output` dekodierte Oktette an und gibt die Anzahl angehängter Bytes zurück; lässt `out` im Fehlerfall unverändert |
| `DecodeError` | `Invalid` \| `OutputTooLarge { limit: Int }` | Lehnt Nicht-EOS-Padding oder Padding mit `> 7` Bits, explizite EOS-Symbole sowie Ausgaben über `max_output` ab (`Display`, `Debug`, `PartialEq`, `Eq`) |

## Statische Tabelle (`core.net.http2.static_table`) {#static-table-core-net-http2-statictable}

`core.net.http2.static_table.entry(index)` gibt `Maybe<HpackStaticEntry>`
zurück. Die Indizes `1` bis `61` wählen die Einträge aus RFC 7541 Anhang A von
`:authority` bis `www-authenticate`; jeder andere Index liefert `Maybe.None`.
Sowohl `name()` als auch `value()` leihen statischen Text aus. Bei einer
kombinierten Abfrage mit `Http2DynamicTable.lookup` wählt Index `62` den
neuesten dynamischen Eintrag.

## Stream-Zustandsautomat (`core.net.http2.stream`) {#stream-state-machine-core-net-http2-stream}

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ReservedLocal: send PUSH_PROMISE
    Idle --> ReservedRemote: recv PUSH_PROMISE
    Idle --> Open: send/recv HEADERS (no END_STREAM)
    Idle --> HalfClosedLocal: send HEADERS + END_STREAM
    Idle --> HalfClosedRemote: recv HEADERS + END_STREAM
    ReservedLocal --> HalfClosedRemote: send HEADERS
    ReservedRemote --> HalfClosedLocal: recv HEADERS
    Open --> HalfClosedLocal: send END_STREAM
    Open --> HalfClosedRemote: recv END_STREAM
    HalfClosedLocal --> Closed: recv END_STREAM or RST_STREAM
    HalfClosedRemote --> Closed: send END_STREAM or RST_STREAM
    Open --> Closed: RST_STREAM
    ReservedLocal --> Closed: RST_STREAM
    ReservedRemote --> Closed: RST_STREAM
    Closed --> [*]
```

```verum
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState, StreamTransitionError};

fn drive_client_stream() -> Result<(), StreamTransitionError> {
    let mut fsm = StreamFsm.new(3);  // Client-Streams sind ungerade
    let send_hdrs = StreamEvent.SendHeaders { end_stream: false };
    let send_data = StreamEvent.SendData { end_stream: true };
    let recv_hdrs = StreamEvent.RecvHeaders { end_stream: true };

    fsm.step(&send_hdrs)?;  // Idle -> Open
    fsm.step(&send_data)?;  // Open -> HalfClosedLocal
    fsm.step(&recv_hdrs)?;  // HalfClosedLocal -> Closed
    assert_eq(fsm.state(), StreamState.Closed);
    Result.Ok(())
}
```

Ungültige Übergänge werden als `StreamTransitionError.InvalidTransition { state, event }`
gemeldet; der Verbindungstreiber übersetzt diese je nach Schweregrad entweder in
ein Stream-bezogenes `RST_STREAM` mit `PROTOCOL_ERROR` oder in ein
verbindungsweites `GOAWAY` (RFC 9113 §5.4).

### Stream-ID-Vergabe {#stream-id-allocation}

| Rolle | Parität | Helfer |
| --- | --- | --- |
| Vom Client initiiert | Ungerade | `next_client_stream_id(current) -> Maybe<UInt32>` |
| Server-Push | Gerade | `next_server_stream_id(current) -> Maybe<UInt32>` |

Beide geben `Maybe.None` zurück, sobald der 31-Bit-ID-Raum (`0x7FFFFFFF`)
erschöpft ist — der Treiber MUSS dann `GOAWAY` senden und die Verbindung
schließen (RFC 9113 §5.1.1).

## Fehlermodell (`core.net.http2.error`) {#error-model-core-net-http2-error}

```verum
public type Http2Error is
    | ConnectionError { public code: ErrorCode, public reason: Text }
    | StreamError { public stream_id: UInt32, public code: ErrorCode, public reason: Text }
    | NeedMore
    | BadClientPreface
    | MalformedFrame(Text)
    | HpackError(Text)
    | FrameSizeExceeded { public size: Int, public limit: Int }
    | IoFailure(Text)
    | ExcessiveRstStream;
```

### `ErrorCode`-Konstanten (RFC 9113 §7) {#errorcode-constants-rfc-9113-7}

| Hex | Konstante | Bedeutung |
| --- | --- | --- |
| `0x00` | `NO_ERROR` | Sauberes Herunterfahren |
| `0x01` | `PROTOCOL_ERROR` | Allgemeine Protokollverletzung |
| `0x02` | `INTERNAL_ERROR` | Interner Fehler des Peers |
| `0x03` | `FLOW_CONTROL_ERROR` | Fensterbuchhaltung inkonsistent |
| `0x04` | `SETTINGS_TIMEOUT` | `SETTINGS`-ACK dauerte zu lange |
| `0x05` | `STREAM_CLOSED` | Frame auf einem geschlossenen Stream empfangen |
| `0x06` | `FRAME_SIZE_ERROR` | Frame überschritt `MAX_FRAME_SIZE` |
| `0x07` | `REFUSED_STREAM` | Server verweigerte die Verarbeitung des Streams — sicher wiederholbar |
| `0x08` | `CANCEL` | Anfrage wird nicht mehr benötigt |
| `0x09` | `COMPRESSION_ERROR` | HPACK-Zustand beschädigt — fatal für die Verbindung |
| `0x0A` | `CONNECT_ERROR` | `CONNECT`-Tunnel fehlgeschlagen |
| `0x0B` | `ENHANCE_YOUR_CALM` | Zulassungskontrolle — Last reduzieren (auch gepaart mit `ExcessiveRstStream`) |
| `0x0C` | `INADEQUATE_SECURITY` | TLS-Parameter zu schwach |
| `0x0D` | `HTTP_1_1_REQUIRED` | Peer kann für diese Anfrage kein HTTP/2 sprechen |

`connection_error(code, reason)` und `stream_error(stream_id, code, reason)`
konstruieren `ConnectionError`- und `StreamError`-Werte, indem sie den rohen
`UInt32`-Code in `ErrorCode.new` einwickeln und `reason` klonen.

## Flusskontrolle {#flow-control}

`DEFAULT_INITIAL_WINDOW_SIZE` (`65535`) begrenzt, wie viele `DATA`-Bytes jeder
Peer senden darf, bevor er ein `WINDOW_UPDATE` erhält. Jeder `DATA`-Frame
verringert sowohl das Stream- als auch das Verbindungsfenster; ein negatives
Fenster ist ein `FLOW_CONTROL_ERROR`. Die Wire-Schicht verfolgt und validiert
die Frame-Primitiven; BDP-gesteuertes Fenster-Auto-Tuning und
Stream-Scheduling liegen in der Verbindungstreiber-Schicht (etwa
`core.net.weft.http2`).

## Bekannte Einschränkungen {#known-limitations}

- Der Prioritätsabhängigkeitsbaum nach RFC 7540 §5.3 ist nicht implementiert (in RFC 9113 zugunsten erweiterbarer Prioritäten als veraltet markiert).
- Automatisches BDP-Fenster-Auto-Tuning und vollständiges Verbindungs-Multiplexing liegen oberhalb dieses Wire-Schicht-Moduls.
- Die ALPN-Aushandlung (`h2`) wird von `core.net.tls` übernommen und an den HTTP/2-Treiber übergeben.

## Status {#status}

| Submodul | Status | Konformitätssuite |
| --- | --- | --- |
| `core.net.http2` (Dachmodul) | **partial** | [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| `core.net.http2.error` | **stable** | [core-tests/net/http2/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/error) |
| `core.net.http2.hpack` | **stable** | [core-tests/net/http2/hpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/hpack) |
| `core.net.http2.static_table` | **stable** | [core-tests/net/http2/static_table](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/static_table) |
| `core.net.http2.stream` | **stable** | [core-tests/net/http2/stream](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/stream) |
| `core.net.http2.frame` | **partial** | [core-tests/net/http2/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/frame) |
| `core.net.http2.settings` | **partial** | [core-tests/net/http2/settings](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/settings) |
| `core.net.http2.huffman` | **partial** | [core-tests/net/http2/huffman](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/huffman) |

## Siehe auch {#see-also}

- [`core.net.http3` / `core.net.h3`](/de/docs/stdlib/net/http3/) — HTTP/3 + QPACK, die Huffman-Tabelle und das Modell der statischen Tabelle gemeinsam nutzen.
- [`core.net.tls13`](/de/docs/stdlib/net/tls/) — TLS-1.3-Handshake, der den `h2`-ALPN-Bezeichner aushandelt.
- [`core.net.weft`](/de/docs/stdlib/net/weft/overview) — HTTP-Server-Framework mit Integration von HTTP/2-Verbindungen.
- [`core.compress`](/de/docs/stdlib/compress) — Nutzdatenkomprimierung liegt oberhalb des HTTP/2-Framings, nicht innerhalb von HPACK.
