---
title: "core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK"
description: "HTTP/2-Wire-Protokoll in reinem Verum (Frame-Schicht, SETTINGS, Stream-Zustandsautomat) und HPACK-Header-Komprimierung (statische/dynamische Tabellen, Huffman, Literalformen). Die Grundlage für jeden HTTP/2-Client, -Server oder -Proxy."
status: undocumented
locale: "de"
canonicalId: "stdlib/http2"
canonicalSha256: "b1d3c713bcadc0cb"
slug: "/de/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

Implementierung von HTTP/2 (RFC 7540) und seinem zugehörigen
Header-Komprimierungsformat HPACK (RFC 7541) in reinem Verum. `core.net.http2` liefert die
Wire-Level-Primitiven — Frame-Kodierung/-Dekodierung, HPACK-Encoder/-Decoder
und den Stream-Zustandsautomaten — aus denen ein Client, Server oder
transparenter Proxy zusammengesetzt wird.

## Spezifikationsabgleich {#spec-alignment}

| Spezifikation | Titel | Abdeckung |
|------|-------|----------|
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | Frame-Schicht, SETTINGS, Stream-FSM, GOAWAY, Fehlercodes |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | Statische Tabelle (§A), dynamische Tabelle, Huffman (§B), Integer-Codec (§5.1), Literalformen (§6.1–§6.3) |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2 (ersetzt 7540) | Alle Klarstellungen übernommen; Stream-Prioritätsbaum ist veraltet und nicht implementiert |

## Modulstruktur {#module-layout}

| Submodul | Zweck |
|-----------|---------|
| `core.net.http2` (mod) | `PREFACE` (24-Byte-Magic-Sequenz), flache Re-Exporte der unten stehenden öffentlichen API |
| `core.net.http2.error` | bereichsmarkierte Variante `Http2Error`, `ErrorCode` mit allen 14 Konstanten aus RFC §7 |
| `core.net.http2.frame` | `FrameHeader`, typisierter ADT `Frame`, `FrameType`, `FrameFlags`, Kodierung / `decode_payload` |
| `core.net.http2.settings` | `Settings`, `SettingId`, Standardwerte aus RFC §6.5.2, bereichsprüfendes `apply` |
| `core.net.http2.huffman` | Huffman-Kodierung gemäß RFC 7541 Anhang B und begrenzte Dekodierung mit der von HPACK und QPACK gemeinsam genutzten Tabelle |
| `core.net.http2.static_table` | Statische HPACK-Tabelle mit 61 Einträgen (RFC 7541 §A) |
| `core.net.http2.hpack` | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable`, `HpackError` |
| `core.net.http2.stream` | `StreamFsm`, `StreamState`, `StreamEvent`, `StreamTransitionError` |

## Verbindungspräambel {#connection-preface}

Jede HTTP/2-Verbindung beginnt damit, dass der Client exakt diese 24 Bytes
(RFC 7540 §3.5) unmittelbar nach Abschluss des per ALPN ausgehandelten
TLS-Handshakes überträgt:

```verum
mount core.net.http2.{PREFACE};

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
stream.write_all(&PREFACE).await?;

let mut got: [Byte; 24] = [0; 24];
read_exact(&mut stream, &mut got).await?;
if got != PREFACE {
    return Err(Http2Error.BadClientPreface);
}
```

Nach der Präambel sendet jeder Peer einen `SETTINGS`-Frame; SETTINGS sind nicht
optional und erscheinen vor jedem anderen Frame-Typ.

## Frame-Pipeline {#frame-pipeline}

```mermaid
flowchart LR
    R["9-Byte-Header lesen"] --> D["FrameHeader.decode"]
    D --> B{"Länge ≤ MAX_FRAME_SIZE?"}
    B -->|nein| G["GOAWAY + FRAME_SIZE_ERROR"]
    B -->|ja| P["Payload lesen"]
    P --> F["Frame.decode_payload"]
    F --> M["Nach Variante dispatchen"]
```

Eine minimale Schleife:

```verum
mount core.net.http2.{FrameHeader, Http2Frame, Settings, SettingId,
                      Http2Error, ErrorCode, connection_error};

async fn run_frame_loop(
    mut stream: TcpStream,
    mut settings: Settings,
) -> Result<(), Http2Error> {
    loop {
        let mut hdr_buf: [Byte; 9] = [0; 9];
        read_exact(&mut stream, &mut hdr_buf).await?;
        let header = FrameHeader.decode(&hdr_buf)?;

        if (header.length as UInt32) > settings.max_frame_size {
            return Err(connection_error(
                ErrorCode.FRAME_SIZE_ERROR, &"over-limit".into(),
            ));
        }
        let payload = read_exact_owned(&mut stream, header.length).await?;
        let frame = Frame.decode_payload(&header, &payload)?;

        match frame {
            Frame.SettingsFrame { ack, params } => {
                if !ack {
                    for (id, value) in params.iter() {
                        settings.apply(*id, *value)?;
                    }
                    send_settings_ack(&mut stream).await?;
                }
            }
            Frame.HeadersFrame { stream_id, block_fragment, end_stream, .. } => {
                // HPACK-Dekodierung + Stream-FSM-Schritt + Anwendungs-Dispatch.
            }
            Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // Flow-Control-Verrechnung + Body-Zusammensetzung.
            }
            Frame.GoAwayFrame { .. } => { return Ok(()); }
            _ => { /* PING, WINDOW_UPDATE, RST_STREAM werden vom Verbindungstreiber behandelt */ }
        }
    }
}
```

## Frame-Typen (RFC 7540 §6) {#frame-types-rfc-7540-6}

| Typ | Hex | Zweck | Gültige Stream-ID |
|------|-----|---------|-----------------|
| `DataFrame` | 0x0 | Anwendungsdaten; flussgesteuert | stream ≠ 0 |
| `HeadersFrame` | 0x1 | Request-/Response-Header-Block | stream ≠ 0 |
| `PriorityFrame` | 0x2 | Empfohlene Priorität (veraltet in 9113) | stream ≠ 0 |
| `RstStreamFrame` | 0x3 | Einzelnen Stream beenden | stream ≠ 0 |
| `SettingsFrame` | 0x4 | Verbindungsparameter / ACK | stream = 0 |
| `PushPromiseFrame` | 0x5 | Server-Push-Reservierung | stream ≠ 0 |
| `PingFrame` | 0x6 | Keepalive / RTT-Messung | stream = 0 |
| `GoAwayFrame` | 0x7 | Geordnetes Herunterfahren der Verbindung | stream = 0 |
| `WindowUpdateFrame` | 0x8 | Flow-Control-Guthaben | 0 oder Stream-ID |
| `ContinuationFrame` | 0x9 | Fortsetzung von HEADERS / PUSH_PROMISE | stream ≠ 0 |

Ein Frame mit falscher Stream-ID führt zu einem `Http2Error.ConnectionError`
mit `ErrorCode.PROTOCOL_ERROR` — .1, `stream 0` ist für
verbindungsbezogene Frames reserviert und darf keine Request-/Response-Daten tragen.

## `SettingId` und `Settings` {#settingid-and-settings}

```verum
public type SettingId is { value: UInt16 };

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

| Parameter | RFC-Standardwert | Grenzen |
|-----------|-------------|--------|
| HEADER_TABLE_SIZE | 4096 | vorzeichenlos 32-Bit, keine feste Obergrenze |
| ENABLE_PUSH | 1 (true) | 0 oder 1 — jeder andere Wert ist `PROTOCOL_ERROR` |
| MAX_CONCURRENT_STREAMS | unbegrenzt | 0 deaktiviert neue Streams (zulässig) |
| INITIAL_WINDOW_SIZE | 65535 | ≤ 2³¹ − 1; Überlauf ist `FLOW_CONTROL_ERROR` |
| MAX_FRAME_SIZE | 16384 | 2¹⁴ … 2²⁴ − 1; außerhalb des Bereichs ist `PROTOCOL_ERROR` |
| MAX_HEADER_LIST_SIZE | unbegrenzt | unverbindlich — Peers dürfen dennoch überschreiten |

`Settings.apply(id, value)` führt diese Bereichsprüfungen durch und gibt bei einem
Verstoß einen `Http2Error.ConnectionError` zurück, sodass ein fehlerhafter Peer den
Verbindungszustand nicht unbemerkt korrumpieren kann. Unbekannte `SettingId`-Werte
werden ignoriert (§6.5.2, MUST).

## HPACK {#hpack}

HPACK kodiert eine Folge von Header-Feldern als *Darstellungen*:

| Form | Präfix | §    | Verwendung |
|------|--------|------|-----|
| Indiziertes Header-Feld | `0b1xxxxxxx` | 6.1   | Eintrag der statischen/dynamischen Tabelle referenzieren |
| Literal mit inkrementeller Indizierung | `0b01xxxxxx` | 6.2.1 | Ausgeben + in dynamische Tabelle einfügen |
| Literal ohne Indizierung | `0b0000xxxx` | 6.2.2 | Ausgeben ohne Einfügen |
| Literal niemals indiziert | `0b0001xxxx` | 6.2.3 | Ausgeben; Proxys müssen „never-indexed“ weiterleiten |
| Aktualisierung der dynamischen Tabellengröße | `0b001xxxxx` | 6.3 | Dynamische Tabelle des Decoders verkleinern / vergrößern |

### Encoder-/Decoder-Paar {#encoder-decoder-pair}

Halten Sie für jede Richtung einer Verbindung einen Encoder und einen Decoder bereit. Hier gelangt das erste Literal in die dynamische Tabelle. Das zweite verwendet die niemals indizierte Darstellung.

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

Der Decoder gibt die Felder in Wire-Reihenfolge zurück. `name()` und `value()` jedes Felds leihen den jeweiligen Text aus. Ungültige Indizes erzeugen `HpackError.InvalidIndex`.

### Größenanpassung der dynamischen Tabelle {#dynamic-table-sizing}

Die dynamische Tabelle beginnt bei `DEFAULT_HEADER_TABLE_SIZE = 4096` Bytes.
Wenn die SETTINGS des Peers ein anderes `HEADER_TABLE_SIZE` ankündigen, passt der
Decoder die Größe sofort an (§6.3). Der Encoder kann über `schedule_resize(new_max)`
eine Größenänderung vormerken — der nächste `encode`-Aufruf sendet vor dem
Header-Block eine §6.3-Aktualisierungsdarstellung.

Jeder Eintrag belegt die Byte-Längen seines Namens und Werts zuzüglich 32 Bytes.
Eine Einfügung, die größer als das Maximum ist, leert die dynamische Tabelle. Das
übergroße Feld erscheint dennoch in der dekodierten Header-Liste.

## Statische Tabelle (RFC 7541 §A) {#static-table-rfc-7541-a}

`core.net.http2.static_table.entry(index)` gibt `Maybe<HpackStaticEntry>` zurück.
Die Indizes 1 bis 61 wählen Einträge von `:authority` bis
`www-authenticate` aus. Jeder andere Index liefert `Maybe.None`. Sowohl `name()` als auch
`value()` leihen statischen Text aus. Bei einer kombinierten Suche mit `Http2DynamicTable.lookup`
wählt Index 62 den neuesten dynamischen Eintrag.

## Stream-Zustandsautomat (RFC 7540 §5.1) {#stream-state-machine-rfc-7540-5-1}

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ReservedLocal: PUSH_PROMISE senden
    Idle --> ReservedRemote: PUSH_PROMISE empfangen
    Idle --> Open: HEADERS senden/empfangen (ohne END_STREAM)
    Idle --> HalfClosedLocal: HEADERS + END_STREAM senden
    Idle --> HalfClosedRemote: HEADERS + END_STREAM empfangen
    ReservedLocal --> HalfClosedRemote: HEADERS senden
    ReservedRemote --> HalfClosedLocal: HEADERS empfangen
    Open --> HalfClosedLocal: END_STREAM senden
    Open --> HalfClosedRemote: END_STREAM empfangen
    HalfClosedLocal --> Closed: END_STREAM oder RST_STREAM empfangen
    HalfClosedRemote --> Closed: END_STREAM oder RST_STREAM senden
    Open --> Closed: RST_STREAM
    ReservedLocal --> Closed: RST_STREAM
    ReservedRemote --> Closed: RST_STREAM
    Closed --> [*]
```

```verum
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

let mut fsm = StreamFsm.new(3);  // Client-Streams sind ungerade
fsm.step(&StreamEvent.SendHeaders { end_stream: false })?;  // Idle → Open
fsm.step(&StreamEvent.SendData { end_stream: true })?;       // Open → HalfClosedLocal
fsm.step(&StreamEvent.RecvHeaders { end_stream: true })?;    // HalfClosedLocal → Closed
assert_eq(fsm.state(), StreamState.Closed);
```

Ungültige Übergänge erscheinen als `StreamTransitionError.InvalidTransition
{ state, event }`; der Verbindungstreiber übersetzt diese je nach Schweregrad
entweder in ein streambezogenes `RST_STREAM` mit `PROTOCOL_ERROR` oder ein
verbindungsweites `GOAWAY` (§5.4.1 vs. §5.4.2).

### Vergabe von Stream-IDs {#stream-id-allocation}

| Rolle | Parität | Hilfsfunktion |
|------|--------|--------|
| Vom Client initiiert | Ungerade | `next_client_stream_id(current) -> Maybe<UInt32>` |
| Server-Push | Gerade | `next_server_stream_id(current) -> Maybe<UInt32>` |

Beide geben `None` zurück, sobald der 31-Bit-ID-Raum (`0x7FFFFFFF`)
erschöpft ist — der Treiber MUSS dann `GOAWAY` senden und die Verbindung
schließen (RFC 7540 §5.1.1).

## Fehlermodell {#error-model}

```verum
public type Http2Error is
    | ConnectionError { code: ErrorCode, reason: Text }
    | StreamError { stream_id: UInt32, code: ErrorCode, reason: Text }
    | NeedMore
    | BadClientPreface
    | MalformedFrame(Text)
    | HpackError(Text)
    | FrameSizeExceeded { size: Int, limit: Int };
```

### `ErrorCode`-Konstanten (RFC 7540 §7) {#errorcode-constants-rfc-7540-7}

| Hex | Name | Bedeutung |
|-----|------|---------|
| 0x00 | `NO_ERROR` | Sauberes Beenden |
| 0x01 | `PROTOCOL_ERROR` | Allgemeiner Spezifikationsverstoß |
| 0x02 | `INTERNAL_ERROR` | Interner Fehler des Peers |
| 0x03 | `FLOW_CONTROL_ERROR` | Fensterverrechnung inkonsistent |
| 0x04 | `SETTINGS_TIMEOUT` | SETTINGS ACK hat zu lange gedauert |
| 0x05 | `STREAM_CLOSED` | Frames auf einem geschlossenen Stream empfangen |
| 0x06 | `FRAME_SIZE_ERROR` | Frame hat MAX_FRAME_SIZE überschritten |
| 0x07 | `REFUSED_STREAM` | Server hat Verarbeitung des Streams abgelehnt — Wiederholung sicher |
| 0x08 | `CANCEL` | Request wird nicht mehr benötigt |
| 0x09 | `COMPRESSION_ERROR` | HPACK-Zustand beschädigt — verbindungsfatal |
| 0x0A | `CONNECT_ERROR` | Tunnel der CONNECT-Methode fehlgeschlagen |
| 0x0B | `ENHANCE_YOUR_CALM` | Zugangskontrolle — Drosselung erforderlich |
| 0x0C | `INADEQUATE_SECURITY` | TLS-Parameter zu schwach |
| 0x0D | `HTTP_1_1_REQUIRED` | Peer kann für diesen Request kein HTTP/2 sprechen |

`connection_error(code, reason)` und `stream_error(stream_id, code, reason)`
sind die kanonischen Konstruktoren; sie kapseln den rohen u32-Code in
`ErrorCode.new` und klonen den Begründungstext.

## Flusskontrolle {#flow-control}

`INITIAL_WINDOW_SIZE` (Standard 65535) begrenzt, wie viele DATA-Bytes jeder Peer
senden darf, bevor er ein `WINDOW_UPDATE` erhält. Jeder DATA-Frame
verringert sowohl das Stream-Fenster als auch das Verbindungsfenster; ein
Fenster, das negativ würde, ist ein `FLOW_CONTROL_ERROR`. Die Frame-Schicht
verwaltet die rohen Guthaben-Ganzzahlen; höherstufige Orchestrierung
(BDP-gesteuertes Auto-Tuning, Priorisierung pro Stream) liegt oberhalb dieses
Moduls und wird typischerweise in der weft-Middleware-Schicht implementiert.

## Zurückgestellt {#deferred}

- Vollständiger Prioritätsbaum nach RFC 7540 §5.3 (in RFC 9113 zugunsten des
  von HTTP/3 verwendeten erweiterbaren Prioritätsschemas veraltet).
- Automatisches BDP-basiertes Fenster-Auto-Tuning (gehört in den Verbindungstreiber,
  nicht in die Wire-Schicht).
- ALPN-Aushandlungsanbindung — `core.net.tls` stellt das ausgewählte ALPN bereit.

## Siehe auch {#see-also}

- [`stdlib/net/http3`](/de/docs/stdlib/net/http3/) — HTTP/3 + QPACK; teilt
  die Layout-Philosophie der statischen Tabelle.
- [`stdlib/net/tls`](/de/docs/stdlib/net/tls/) — TLS-1.3-Handshake, der den
  ALPN-Bezeichner `h2` überträgt.
- [`stdlib/compress`](/de/docs/stdlib/compress) — optionale Bodies im Stil von
  `permessage-deflate` sitzen oberhalb von HPACK, nicht darin.
