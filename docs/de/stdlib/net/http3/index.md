---
sidebar_position: 1
title: "core.net.h3 & core.net.http3 — HTTP/3 + QPACK"
description: "HTTP/3 (RFC 9114), QPACK (RFC 9204), erweiterbare Prioritäten (RFC 9218), Server-Push, Streaming und WebTransport über QUIC in reinem Verum."
status: partial
status_detail: "Interpreter-Konformitätstests bestehen über alle HTTP/3- und QPACK-Suiten hinweg: core.net.h3.error und core.net.http3.qpack sind stabil, und die Dachmodul-Suiten net/h3 und net/http3 sowie h3/{frame, settings, request, connection, client, server, streaming, webtransport, priority, push, qpack.*} und http3/{client, error, frame, server} verfügen über partielle Abdeckung; native AOT-Parität wird separat verfolgt."
locale: "de"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "82e50a29179bf2a3"
slug: "/de/docs/stdlib/net/http3"
---

# `core.net.h3` & `core.net.http3` — HTTP/3 + QPACK {#core-net-h3-core-net-http3-http-3-qpack}

Verums HTTP/3-Stack in reinem Verum (**Ring 5 — domain** in `core/rings.toml`)
implementiert HTTP/3, QPACK-Header-Kompression, erweiterbare Prioritäten,
Server-Push, Streaming-Antwort-Writer sowie WebTransport auf Basis von
[`core.net.quic`](/de/docs/stdlib/net/quic/).

## Eine HTTP/3-Schicht wählen {#choosing-an-http3-layer}

| Bedarf | Namensraum | Zentrale Typen & Einstiegspunkte |
| --- | --- | --- |
| Aktiver HTTP/3-Client oder -Server über QUIC-/UDP-Sockets | `core.net.http3` | `Http3Client`, `Http3Server`, `Http3Request`, `Http3Response`, `ALPN` |
| Sans-I/O-Zustandsautomat nach RFC 9114, eigene Transporte oder deterministische Tests | `core.net.h3` | `H3Connection`, `H3Frame`, `H3Settings`, `H3Request`, `H3Response`, `H3Server` |
| Zustandslose oder dynamische QPACK-Header-Kompression (RFC 9204) | `core.net.h3.qpack` / `core.net.http3.qpack` | `QpackSession`, `encode_field_section`, `decode_field_section`, `QpackEncoder`, `QpackDecoder` |
| Erweiterbare HTTP-Prioritäten (RFC 9218) und Weft-Scheduling | `core.net.h3.priority` / `core.net.weft.h3_priority` | `H3Priority`, `PriorityUpdate`, `parse_header`, `PrioritySlot` |
| Server-Push, gegendruckgesteuerte Streaming-Bodies oder WebTransport | `core.net.h3.{push, streaming, webtransport}` | `PushEmitter`, `H3StreamingResponse`, `WtSession`, `WebTransportHandler` |

## Schnellstart {#quick-start}

Konstruieren Sie eine `H3Response` mit wiederholten Headern, Trailern und einem expliziten `H3Settings`-Field-Section-Limit, ohne einen UDP-Socket zu öffnen:

```verum
mount core.net.h3.request.{H3Response};
mount core.net.h3.qpack.{QpackHeaderField};
mount core.net.h3.settings.{H3Settings};

fn example_response() -> H3Response {
    let mut response = H3Response.status(404_u16)
        .with_header("vary", "accept-encoding")
        .with_header("vary", "origin");
    let body: List<Byte> = [0_u8, 255_u8];
    response.body = body;
    response.trailers.push(QpackHeaderField { name: "server", value: "" });
    response
}

fn main() {
    let response = example_response();
    let settings = H3Settings.defaults().with_field_section_limit(16_384_u64).unwrap();
    assert_eq(response.status, 404_u16);
    assert_eq(response.trailers.len(), 1);
    assert_eq(settings.field_section_limit(), Maybe.Some(16_384_u64));
    print(f"h3 ok: status={response.status}, body={response.body.len()}B\n");
}
```

## Spezifikationsabgleich {#specification-alignment}

| Spec | Titel | Umfang |
| --- | --- | --- |
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | Frame-Codec, `SETTINGS`, unidirektionale Kontroll-/Push-Streams, Anfragen, Antworten, Server-Push |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | 99-Einträge-Statiktabelle, dynamische Tabelle, präfigierte Ganzzahlen, Encoder-/Decoder-Streams, Field Sections |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | `priority`-Header, `PRIORITY_UPDATE`-Frames, `H3Priority`-Sortierung |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Huffman-Tabelle | Gemeinsamer kanonischer Huffman-Codec für HPACK und QPACK |

## `core.net.h3` vs. `core.net.http3` {#core-net-h3-vs-core-net-http3}

Der HTTP/3-Stack ist in zwei kooperierende Namensräume aufgeteilt, die eine gemeinsame Quelle für Wire-Konstanten und Fehlercodes teilen:

- **`core.net.h3`** ist die **Sans-I/O-Protokoll-Engine**: RFC-9114-Wire-Frames
  (`H3Frame`), `H3Settings`, der Zustandsautomat `H3Connection`,
  `H3Request`/`H3Response`, vollständige QPACK-Codecs (`static_table`,
  `dynamic_table`, `integer`, `huffman`, `instructions`, `encoder`, `decoder`,
  `session`), RFC-9218-Prioritäten (`H3Priority`), Server-Push (`PushEmitter`),
  gegendruckgesteuertes Streaming (`H3DataSink`/`H3StreamingResponse`),
  WebTransport-Sitzungsprimitive (`WtSession`) sowie typisierte Protokollfassaden
  (`H3Client`/`H3Server`).
- **`core.net.http3`** ist die **aktive QUIC-Laufzeitschicht** direkt über
  `core.net.h3` und `core.net.quic.{QuicConnection, QuicListener, QuicStream}`:
  Ihr Dachmodul re-exportiert `Http3Client`, `Http3Server`, `ALPN = "h3"`,
  `Http3Error`, `Http3ErrorCode`, `H3FrameType`, `Http3Frame` sowie die Adapter
  `QpackEncoder`/`QpackDecoder`, die `HeaderField`-Werte aus HTTP/2 annehmen
  (während `Http3Response` in `core.net.http3.client` und
  `Http3Request`/`Http3RequestHandle` in `core.net.http3.server` liegen). Ihr
  Fehlercode-Typ wird direkt über
  `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;` vereinheitlicht,
  und `core.net.http3.frame` bezieht seine RFC-9114-Frame-Typ-Konstanten
  (`FT_*`) und `SETTINGS`-Konstanten (`SETTING_*`) direkt aus
  `core.net.h3.frame`.

Verwenden Sie `core.net.http3.{Http3Client, Http3Server}`, um echte
QUIC-Netzwerkverbindungen zu öffnen. Verwenden Sie `core.net.h3.*` direkt,
wenn Sie einen eigenen Transport antreiben, deterministisch testen oder
HTTP/3- und QPACK-Codecs in Proxys und Frameworks wie
`core.net.weft.h3` (`WeftH3Config`, `WeftH3Server<H>`,
`WeftH3RequestHandler<H>`) und `core.net.weft.http3` (`WeftQuicConfig`,
`Http3WeftServer<H>`) einbetten.

## Modulkarte {#module-map}

| Bereich | Modul | Zentrale Typen & Funktionen |
| --- | --- | --- |
| Frame-Codec | `core.net.h3.frame` | `H3Frame`, `H3FrameError`, `UniStreamType`, `encode_frame`, `decode_frame` |
| Einstellungen | `core.net.h3.settings` | `H3Settings`, `defaults`, `with_field_section_limit`, `from_entries`, `to_entries` |
| Anfragen / Antworten | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method`, `parse_request_from_fields`, `parse_response_from_fields` |
| Verbindungs-Zustandsautomat | `core.net.h3.connection` | `H3Connection`, `H3Role`, `H3Phase`, `StreamWrite`, `new_client`, `new_server`, `on_bidi_stream`, `on_uni_stream` |
| Priorität (RFC 9218) | `core.net.h3.priority` | `H3Priority`, `PriorityUpdate`, `PriorityUpdateTarget`, `PriorityParseError`, `parse_header`, `encode_header` |
| Server-Push (RFC 9114 §4.6) | `core.net.h3.push` | `PushEmitter`, `PushReservation`, `PushError`, `PUSH_STREAM_TYPE` |
| Streaming-Bodies | `core.net.h3.streaming` | `H3DataSink`, `H3DataDrain`, `H3StreamWriter`, `H3StreamingResponse`, `BytesWriter`, `CallbackWriter` |
| WebTransport | `core.net.h3.webtransport` | `SessionId`, `WtConnectRequest`, `WtSession`, `WtBidirectional`, `WtUnidirectional`, `WebTransportHandler` |
| QPACK-Encoder / -Decoder | `core.net.h3.qpack.{encoder, decoder}` | `encode_field_section`, `decode_field_section`, `QpackHeaderField` |
| QPACK-Sitzung | `core.net.h3.qpack.session` | `QpackSession`, `QpackProgress` |
| QPACK-Tabellen | `core.net.h3.qpack.{static_table, dynamic_table}` | `STATIC_TABLE_SIZE` (`99`), `get`, `find`, `DynamicTable`, `DynEntry` |
| QPACK-Wire-Primitive | `core.net.h3.qpack.{instructions, integer, huffman}` | Encoder-/Decoder-Stream-Instruktionen, präfigierte Ganzzahlen gemäß RFC 9204 §4.1.1, Huffman gemäß RFC 7541 §B |
| Protokollfassaden | `core.net.h3.{client, server}` | `H3Client`, `ClientOptions`, `H3Server`, `ServerOptions`, `H3Handler` |
| Fehler | `core.net.h3.error` | `H3Error`, `H3ErrorCode` (`H3_NO_ERROR` .. `H3_VERSION_FALLBACK`, QPACK-Codes `0x0200`–`0x0202`) |
| Aktiver QUIC-Laufzeit-Client | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| Aktiver QUIC-Laufzeit-Server | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| Laufzeit-Adapter | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `H3_SETTINGS_*` (bezogen aus `core.net.h3.frame`), `QpackEncoder`, `QpackDecoder`, `Http3Error`, `Http3ErrorCode` (Re-Export von `core.net.h3.error.H3ErrorCode`) |

## Anfrage- und Antwortdaten {#request-and-response-data}

`H3Request.get(authority, path)` und `H3Request.post(authority, path, body)`
konstruieren Anfragen, und `.with_header(name, value)` hängt Felder in
Einfügereihenfolge an. Jedes `QpackHeaderField` legt die öffentlichen Felder
`name` und `value` offen. `H3Request.body_bytes()` entleiht die Nutzlast, und
`into_parts()` zerlegt die Anfrage konsumierend in
`(method, scheme, authority, target, headers, body)`.

`H3Connection.send_response(stream_id, &response)` stellt einen mit `:status`
beginnenden `HEADERS`-Frame, für nichtleere Nutzlasten einen `DATA`-Frame sowie
für nichtleere Trailer einen abschließenden `HEADERS`-Frame mit gesetztem `FIN`
in die Warteschlange. Rufen Sie `drain_outbound()` und `StreamWrite.into_parts()`
auf, um `(stream_id, bytes, fin)` auszulesen. Gegenstellen können Bytes
inkrementell liefern; `take_request()` und `take_response(stream_id)` geben
abgeschlossene Nachrichten einmalig nach `FIN` zurück. Informative
`1xx`-Antworten halten den Stream für die endgültige Antwort offen, während
`DATA` vor dem initialen `HEADERS` oder `FIN` mitten im Frame Protokollfehler
zurückgeben.

Bei der Überbrückung zu Weft (`core.net.weft.h3_conversion`) werden Ziele am
ersten `?` geteilt (wodurch fehlende Query `/cogs` von leerer Query `/cogs?`
unterschieden wird), `authority` auf `host` abgebildet, wiederholte Header in
Reihenfolge bewahrt, `TRACE` auf `Method.Trace` abgebildet und unbekannte
Methoden mit `WeftError.MethodNotAllowed` beantwortet.

:::note{title="Hinweis zum nativen macOS-Compiler"}
Die HTTP/3-Antwortkonvertierung und die QPACK-Huffman-Dekodierpfade laufen im
Interpreter; die native macOS-AOT-Kompilierung lehnt derzeit das
Arbeitsarray fester Größe des Huffman-Decoders sowie Lesezugriffe auf gepackte
Arrays über Kontrollflussgrenzen hinweg in der Weft-Konvertierung ab.
:::

## Vereinheitlichte Fehlercodes und Wire-Konstanten {#unified-error-codes-and-wire-constants}

`core.net.http3` verwendet die Protokolldefinitionen in `core.net.h3` direkt
wieder, statt Wire-Tabellen zu duplizieren:

- **`core.net.http3.error`**: vereinheitlicht Fehlercodes über
  `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;`, sodass
  `Http3ErrorCode` und `H3ErrorCode` der identische Typ sind und alle
  Konstanten aus RFC 9114 §8.1 (`0x0100`–`0x0110`) sowie RFC 9204 §6
  (`0x0200`–`0x0202`) zusammen mit `Display`, `Debug`, `PartialEq` und `Eq`
  tragen.
- **`core.net.http3.frame`**: bindet die RFC-9114-Frame-Typ-Konstanten
  (`FT_DATA`, `FT_HEADERS`, `FT_CANCEL_PUSH`, `FT_SETTINGS`, `FT_PUSH_PROMISE`,
  `FT_GOAWAY`, `FT_MAX_PUSH_ID`) aus `core.net.h3.frame` für
  `H3FrameType.to_u64` ein und legt `H3_SETTINGS_QPACK_MAX_TABLE_CAPACITY`,
  `H3_SETTINGS_MAX_FIELD_SECTION_SIZE` sowie
  `H3_SETTINGS_QPACK_BLOCKED_STREAMS` direkt als Aliase auf
  `core.net.h3.frame.{SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE, SETTING_QPACK_BLOCKED_STREAMS}`
  an.

## Verbindungseinstellungen und Transportfassaden {#connection-settings-and-transport-facades}

- `H3Settings.defaults()` lässt `MAX_FIELD_SECTION_SIZE` (`0x06`) weg; rufen
  Sie `with_field_section_limit(max)` auf, um ein explizites Limit
  anzukündigen (einschließlich `0`). Übergeben Sie die Einstellungen an
  `ClientOptions.with_settings` oder `ServerOptions.with_settings`.
- In `core.net.h3` öffnet `H3Server.bind` einen echten UDP-Endpunkt (`port 0`
  weist einen ephemeren Port zu, abrufbar über `local_addr()`, freigegeben über
  `close().await`) und leitet jede abgeschlossene Anfrage an ein Closure (`run`)
  oder `H3Handler.serve` (`run_with`) weiter. Für Weft-Anwendungen umschließt
  `core.net.weft.h3` `H3Server` mit `WeftH3Config` (`server`,
  `with_max_concurrent_requests`, `with_alpn`, `with_idle_timeout`),
  `WeftH3Server<H>` (`bind`, `shutdown_token`, `shutdown`, `serve`) und
  `WeftH3RequestHandler<H>` (Implementierung von `H3Handler`). Im Gegensatz dazu
  verdrahtet `core.net.h3.client.H3Client` derzeit ein Stub-Transport-Lese-/Schreibpaar —
  verwenden Sie **`core.net.http3.Http3Client`** für aktive QUIC-Client-E/A über
  UDP.
- `H3Client.connect` und `H3Client.connect_resumed` (`core.net.h3.client`)
  validieren HTTPS-URLs mit Host (Standardport `443`, Unterstützung
  geklammerter IPv6-Literale, Entfernen von Userinfo und Pfad aus
  `:authority`), und `connect_resumed` lehnt wiederaufgenommene Early Data
  oberhalb des Limits des Session-Tickets vor der Peer-Auflösung ab.
  `Http3Client.connect(peer: &SocketAddr, config: QuicConfig)` verbindet sich
  direkt mit einer aufgelösten `SocketAddr`.

## QPACK (`core.net.h3.qpack` & `core.net.http3.qpack`) {#qpack-core-net-h3-qpack-core-net-http3-qpack}

[QPACK](/de/docs/stdlib/net/http3/qpack) komprimiert Header mithilfe einer
99-Einträge-Statiktabelle, Literal-/Huffman-Strings und einer optionalen
dynamischen Tabelle, die über dedizierte unidirektionale Encoder- und
Decoder-Streams synchronisiert wird.

- Für zustandsloses, rein statisches Framing verwenden Sie
  `encode_field_section` / `decode_field_section` (oder `QpackSession.new(0, 0)`).
- Für dynamische Tabellenkompression konstruieren Sie
  `QpackSession.new(encoder_cap, decoder_cap)` (oder
  `core.net.http3.qpack.{QpackEncoder, QpackDecoder}`) und tauschen
  Encoder-Aktualisierungen sowie Decoder-Quittungen in Reihenfolge aus. Liefert
  die Dekodierung `QpackProgress.Blocked`, behalten Sie den Header-Block zurück
  und wiederholen den Versuch nach Anwendung weiterer Encoder-Stream-Bytes.

## Prioritäten (`core.net.h3.priority`) {#priorities-core-net-h3-priority}

`H3Priority` modelliert RFC-9218-Dringlichkeit (`0..=7`, `0` am höchsten,
Standard `3`) und inkrementelle Auslieferung (`Bool`, Standard `false`). Seine
Felder sind privat; lesen Sie sie über `urgency(&self) -> UInt8` und
`is_incremental(&self) -> Bool` aus und vergleichen Sie die Prioritätsreihenfolge
mit `beats(&self, other: &H3Priority) -> Bool`:

```verum
mount core.net.h3.priority.{H3Priority, parse_header};

fn inspect_priority() {
    let p = parse_header("u=1, i".as_bytes())
        .unwrap_or(H3Priority.default());

    assert_eq(p.urgency(), 1_u8);
    assert(p.is_incremental());
    assert(p.beats(&H3Priority.default()));
}
```

`H3Priority` ist beratend; Scheduler und Wefts
`core.net.weft.h3_priority.PrioritySlot` werten es explizit aus.

## Protokollinvarianten {#protocol-invariants}

| Invariante | Modul |
| --- | --- |
| Die Byte-Belegung der dynamischen Tabelle überschreitet niemals die ausgehandelte Kapazität; referenzierte Einträge werden nicht verdrängt | `core.net.h3.qpack.dynamic_table` |
| Der kanonische Huffman-Decoder gemäß RFC 7541 Anhang B lehnt EOS-Symbole und ungültiges Padding ab | `core.net.h3.qpack.huffman` |
| Kontroll-, Push- und QPACK-unidirektionale Stream-Typen werden vor dem Frame-Dispatch validiert | `core.net.h3.{frame, connection}` |

## Vertiefungsseiten {#deep-dive-pages}

- [Frames (RFC 9114 §7)](/de/docs/stdlib/net/http3/frames) — alle Frame-Varianten, Stream-Typ-Präfixe, Zulässigkeitsregeln, `SETTINGS`-IDs, `GOAWAY`.
- [QPACK (RFC 9204)](/de/docs/stdlib/net/http3/qpack) — präfigierte Ganzzahlen, statische/dynamische Tabellen, Encoder-/Decoder-Stream-Instruktionen, Huffman-Codec, Session-API.
- [Priorität (RFC 9218)](/de/docs/stdlib/net/http3/priority) — `H3Priority`, `PriorityUpdate`, Structured-Header-Parsing und Weft-`PrioritySlot`.
- [Server-Push (RFC 9114 §4.6)](/de/docs/stdlib/net/http3/server-push) — `PushEmitter`, `PushReservation`, `MAX_PUSH_ID` und `CANCEL_PUSH`.

## Status {#status}

| Submodul | Status | Konformitätssuite |
| --- | --- | --- |
| `core.net.h3` (Dachmodul) | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.h3.error` | **stable** | [core-tests/net/h3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3/error) |
| `core.net.http3` (Dachmodul) | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.h3.{frame, settings, request, connection, client, server, streaming, webtransport, priority, push}` & `core.net.h3.qpack.*` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3.error` | **partial** | [core-tests/net/http3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/error) |

## Siehe auch {#see-also}

- [`core.net.quic`](/de/docs/stdlib/net/quic/) — QUIC-v1-Transport, der HTTP/3-Streams trägt.
- [`core.net.tls13`](/de/docs/stdlib/net/tls/) — TLS-1.3-Handshake zur Aushandlung von ALPN `"h3"`.
- [`core.net.http2`](/de/docs/stdlib/http2) — HTTP/2 + HPACK mit gemeinsamer Huffman-Kodierungstabelle.
- [`core.net.weft`](/de/docs/stdlib/net/weft/overview) — HTTP-Server-Framework mit Integration von HTTP/3-Handlern und -Prioritäten.
