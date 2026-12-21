---
sidebar_position: 1
title: core.net.h3 — HTTP/3 + QPACK
description: "Reine Verum-Implementierung von HTTP/3 (RFC 9114) + QPACK (RFC 9204) + erweiterbaren Prioritäten (RFC 9218) — Client- und Server-Fassaden über dem Transport core.net.quic."
locale: "de"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "81a44d8a5e5e26ed"
slug: "/de/docs/stdlib/net/http3"
---

# `core.net.h3` — HTTP/3 + QPACK {#core-net-h3-http-3-qpack}

Eine reine Verum-Implementierung von HTTP/3, QPACK-Header-Kompression und
dem erweiterbaren Priorisierungsschema:

| Spec | Titel | Umfang |
|------|-------|--------|
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | Frame-Schicht, SETTINGS, Streams, Anfragen, Antworten |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | Statische + dynamische Tabellen, Encoder- und Decoder-Zustand |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | `priority`-Header / `PRIORITY_UPDATE`-Frame |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Huffman-Tabelle | Wiederverwendet für QPACK-String-Kodierung |

`core.net.h3` stellt den RFC-9114-Frame-Codec, den RFC-9204-QPACK-Codec,
RFC-9218-Prioritäten und den Protokoll-Zustandsautomaten auf Basis von
[`core.net.quic`](/de/docs/stdlib/net/quic/) bereit. Daneben exportiert
`core.net.http3` die aktive Laufzeit `Http3Client` und `Http3Server` in reinem
Verum direkt über `core.net.quic.{QuicConnection, QuicListener, QuicStream}`
und nutzt `core.net.h3.qpack` für die Header-Kompression weiter. Die
QUIC-Schicht stellt die Streams bereit; HTTP/3-Frames fließen darin, und QPACK
verwendet pro Richtung ein Paar reservierter unidirektionaler Streams gemäß
RFC.

## Modulübersicht {#module-map}

| Bereich | Modul | Zentrale Typen |
|---------|-------|----------------|
| Frame-Schicht (DATA / HEADERS / SETTINGS / CANCEL_PUSH / …) | `core.net.h3.frame` | `H3Frame`, `H3FrameError` |
| Einstellungen | `core.net.h3.settings` | `H3Settings`, `H3SettingsId` |
| Anfragen / Antworten | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method` |
| Client-Fassade | `core.net.h3.client` | `H3Client`, `ClientOptions`, `H3ClientError` |
| Server-Fassade | `core.net.h3.server` | `H3Server`, `ServerOptions`, `H3Handler`, `H3ServerError` |
| Verbindungs-Treiber | `core.net.h3.connection` | `H3Connection`, `new_client`, `new_server`, `on_bidi_stream` |
| Priorität (RFC 9218) | `core.net.h3.priority` | `Priority`, `Urgency`, `Incremental` |
| QPACK-Encoder | `core.net.h3.qpack.encoder` | `encode_field_section` |
| QPACK-Decoder | `core.net.h3.qpack.decoder` | `decode_field_section`, `QpackHeaderField` |
| Statische QPACK-Tabelle (99 Einträge) | `core.net.h3.qpack.static_table` | `STATIC_TABLE_SIZE`, `get`, `find` |
| Dynamische QPACK-Tabelle | `core.net.h3.qpack.dynamic_table` | `DynamicTable`, Kapazität + Verdrängung |
| Huffman (RFC 7541 App B) | `core.net.h3.qpack.huffman` | `encode`, `decode`, kanonische Tabelle |
| Fehler | `core.net.h3.error` | `H3Error`, `H3ErrorCode` |
| Aktiver QUIC-Laufzeit-Client | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| Aktiver QUIC-Laufzeit-Server | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| Laufzeit-HTTP/3-Framing & QPACK | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `QpackEncoder`, `QpackDecoder`, `Http3Error` |

## Anfrage- und Antwortdaten {#request-and-response-data}

`H3Request.get(authority, path)` und `H3Request.post(authority, path, body)`
erzeugen Anfragen. Rufen Sie `with_header(name, value)` auf, um ein Feld anzufügen. Eine zurückgegebene
`H3Response` legt Status, geordnete Header, Body-Bytes und Trailer offen.
Jedes `QpackHeaderField` hat öffentliche Felder `name` und `value`. Wiederholte Namen
behalten ihre Einfügereihenfolge bei.

`H3Request.body_bytes()` entleiht die Nutzlast. Das Konsumieren einer Anfrage mit
`into_parts()` liefert Methode, Schema, Authority, Request-Target, reguläre
Felder und Body in dieser Reihenfolge. Weft teilt das Target am ersten `?`.
Die Targets `/cogs` und `/cogs?` erzeugen eine fehlende bzw. eine leere Query.
Die HTTP/3-Authority liefert den `host`-Wert. Andere wiederholte
Header-Felder behalten ihre Reihenfolge. Die Erweiterungsmethode `TRACE` wird auf
`Method.Trace` abgebildet, und eine nicht unterstützte Methode gibt `WeftError.MethodNotAllowed` zurück.

Um wiederholte Felder in einer Antwort anzugeben, fügen Sie jeden Wert an ein `Headers` an
und übergeben Sie es an `Response.with_headers(headers)`. Die Weft-Konvertierung bewahrt
Status, geordnete Felder und Body. Unter macOS lehnt der native Compiler eine
Konvertierung ab, die ein gepacktes Array über Kontrollfluss hinweg liest; der
Interpreter führt dieselbe Konvertierung aus.

```verum
mount core.net.h3.request.H3Response;
mount core.net.h3.qpack.QpackHeaderField;

fn example_response() -> H3Response {
    let mut response = H3Response.status(404_u16)
        .with_header("vary", "accept-encoding")
        .with_header("vary", "origin");
    let body: List<Byte> = [0_u8, 255_u8];
    response.body = body;
    response.trailers.push(QpackHeaderField { name: "server", value: "" });
    response
}
```

`H3Connection.send_response(stream_id, &response)` reiht einen HEADERS-Frame
mit `:status` an erster Stelle, einen DATA-Frame für einen nichtleeren Body und einen zweiten HEADERS-Frame
für nichtleere Trailer in die Warteschlange ein. Der eingereihte Schreibvorgang trägt FIN. Um die
kodierten Stream-Bytes abzurufen, rufen Sie `drain_outbound()` auf.

Rufen Sie `into_parts()` auf jedem ausgehenden `StreamWrite` auf, um Stream-ID,
Bytes und FIN-Flag zu übernehmen. Ein Peer kann den Frame Byte für Byte empfangen.
`take_request()` und `take_response(stream_id)` liefern abgeschlossene Nachrichten
einmalig nach FIN aus. Informative Antworten lassen den Stream für die endgültige
Antwort offen. Die Trailer-Felder einer Antwort bleiben von ihren initialen
Headern getrennt. DATA vor den initialen Headern und FIN innerhalb eines unvollständigen Frames
sind Fehler. Diese Sende- und Empfangspfade werden im Interpreter ausgeführt;
unter macOS bricht die native Kompilierung beim Arbeitsarray fester Größe
des Huffman-Decoders ab.

## Verbindungseinstellungen und Transport {#connection-settings-and-transport}

`H3Settings.defaults()` lässt das Limit für die Feldabschnittsgröße unspezifiziert.
Verwenden Sie `with_field_section_limit(maximum)`, um ein endliches Limit anzukündigen,
einschließlich Null. Übergeben Sie die resultierenden Einstellungen an `ClientOptions.with_settings`
oder `ServerOptions.with_settings`. Die Verbindung schreibt sie in ihren ersten
Control-Stream-Frame. Siehe [HTTP/3-Frames](/de/docs/stdlib/net/http3/frames).

Der HTTP/3-Verbindungstreiber nimmt QUIC-Stream-Bytes entgegen und reiht ausgehende
Schreibvorgänge ein. Der High-Level-Client löst einen Peer auf und baut den HTTP/3-Zustand auf.
Sein Transport-Lesevorgang gibt einen leeren Batch zurück und sein Schreibvorgang verwirft den Batch,
sodass eine Anfrage über diese Fassade keine Netzwerkantwort empfängt.
`H3Server.bind` öffnet einen UDP-Endpunkt und gibt bei einer ungültigen
Adresse oder einem belegten Port einen Bind-Fehler zurück. Übergeben Sie Port Null, um einen verfügbaren Port anzufordern,
lesen Sie die gebundene Adresse mit `local_addr()` aus und geben Sie ihn mit `close().await` frei.
Jede abgeschlossene Anfrage löst einen Handler-Aufruf aus. Der Server liest den Body aus dem authentifizierten QUIC-Stream und sendet Antwort-Header und Body auf demselben Stream. Der Listener gibt seinen Socket frei, wenn sein besitzender Task abgebrochen wird.

Beide Client-Konstruktoren erfordern eine HTTPS-URL mit Host. Sie verwenden Port 443, wenn die Authority keinen Port angibt, und bewahren explizite Ports in der HTTP-Authority. Ein geklammertes IPv6-Literal wird lokal geparst. Benutzerinformationen und der Anfragepfad werden aus der Authority ausgeschlossen. Der wiederaufgenommene Konstruktor lehnt Early Data, die größer als das Kontingent des Tickets sind, noch vor der Namensauflösung des Peers ab.

Der High-Level-Client bietet `get(path)`, `post(path, content_type, body)`
und `send(&request)`. Der Server akzeptiert eine Closure mit `run(handler)` oder
eine Implementierung von `H3Handler.serve(&self, req)` mit `run_with(handler)`.

## QPACK {#qpack}

[QPACK](./qpack.md) kodiert HTTP-Header-Felder mithilfe einer statischen Tabelle mit 99 Einträgen,
Literal-Strings und einer optionalen dynamischen Tabelle. Der Encoder sendet Tabellenänderungen
über einen separaten Stream. Ein Feldabschnitt kann eintreffen, bevor ein benötigter Eintrag vorliegt.

### Eine Sitzung, beide Richtungen {#one-session-both-directions}

Verwenden Sie `core.net.h3.qpack.QpackSession`, wenn Sie beide Control-Streams verwalten.
Das erste Argument von `new` begrenzt die Encoder-Tabelle und das zweite begrenzt
die Decoder-Tabelle. Sind beide Kapazitäten auf Null gesetzt, arbeiten `encode_field_section`
und `decode_field_section` ohne jeglichen Control-Stream-Verkehr.

Für dynamische Referenzen setzen Sie die Encoder-Kapazität und rufen `encode_stream`
und `decode_stream` mit der Stream-ID und dem Limit für blockierte Streams auf. Tauschen Sie
Encoder-Updates und Decoder-Rückmeldungen geordnet aus. Wenn das Dekodieren
`QpackProgress.Blocked` zurückgibt, behalten Sie den ursprünglichen Block und versuchen Sie es nach der Verarbeitung
von Encoder-Updates erneut. Der Aufrufer plant Wiederholungsversuche und Abbrüche ein.

### Known-Answer-Testabdeckung {#known-answer-test-coverage}

| Test | Datei |
|------|-------|
| Statische Tabelle — 99 Einträge + Ablehnung außerhalb des Bereichs | `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr` |
| Huffman-Round-Trip (RFC 7541 §C.4 + 256-Byte-Stresstest) | `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr` |
| Encoder/Decoder-Round-Trip (4 Darstellungsvarianten) | `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr` |

## Prioritäten {#priorities}

`core.net.h3.priority` parst den `priority`-Header (RFC 9218
§4) und den `PRIORITY_UPDATE`-Frame (§6). Prioritäten tragen zwei
Parameter:

- `u` — **Urgency** (Dringlichkeit), Ganzzahl 0–7 (0 ist am höchsten), Standard 3.
- `i` — **Incremental**, Boolean, Standard `false`. Bei `true` kann der
  Server DATA-Chunks mehrerer gleichzeitiger Anfragen derselben Dringlichkeit
  verschachteln.

```verum
// Der Typ ist `H3Priority`, und `urgency` / `incremental` sind FELDER,
// keine Zugriffsmethoden. Es gibt keinen Typ `Urgency` — Dringlichkeit ist ein
// `UInt8` in 0..7 (0 = am höchsten, Standard 3) gemäß RFC 9218 §4.1.
mount core.net.h3.priority.{H3Priority, parse_header};

// `parse_header` ist eine FREIE Funktion und erwartet den rohen Header-WERT als
// Bytes, nicht als Text — es gibt kein `H3Priority.parse`.
let p = parse_header(&"u=1, i".as_bytes())
    .unwrap_or(H3Priority.default());
let _ = (p.urgency, p.incremental);        // UInt8, Bool
```

Prioritäten sind Hinweise — der serverseitige Scheduler nutzt sie zur Sortierung
ausgehender DATA-Frames, ist aber nicht verpflichtet, ihnen zu folgen (gemäß §5).

## Verfeinerungsverträge {#refinement-contracts}

H3-Invarianten (der Großteil von H3 ist Byte-Verarbeitung, aber die dynamische QPACK-Tabelle
trägt eine):

| Invariante | Modul |
|------------|-------|
| Größe der dynamischen Tabelle ≤ ausgehandelte Kapazität | `qpack.dynamic_table` |
| Huffman-Baum des HEADERS-Frames wohlgeformt (RFC 7541 Anhang B) | `qpack.huffman` |
| Control-Stream-ID < 4 (reserviert) | `connection` |

## Vertiefende Seiten {#deep-dive-pages}

- [Frames (RFC 9114 §7)](/de/docs/stdlib/net/http3/frames) — alle 7 Frame-Typen bytegenau,
  Control-vs-Request-Zulässigkeit, SETTINGS-Bezeichner.
- [QPACK (RFC 9204)](/de/docs/stdlib/net/http3/qpack) — statische + dynamische Tabelle, Prefixed-Integer-Codec,
  Huffman, Encoder- / Decoder-Stream-Instruktionen, Feldabschnitte.
- [Priorität (RFC 9218)](/de/docs/stdlib/net/http3/priority) — `H3Priority`, `PRIORITY_UPDATE`-Frames,
  Structured-Header-Parsing.
- [Server-Push (§4.6 + §7.2.5)](/de/docs/stdlib/net/http3/server-push) — `PushEmitter`,
  `push_id`-Lebenszyklus, `MAX_PUSH_ID` / `CANCEL_PUSH`.

## Status {#status}

`core.net.h3` und `core.net.http3` stellen den HTTP/3-Frame-Codec in reinem
Verum, QPACK-Primitive für statische und dynamische Tabellen, RFC-9218-Prioritäts-Parsing,
den Server-Push-Emitter sowie Client- und Server-Fassaden bereit. Die
Konformitätsabdeckung über `net/h3` und `net/http3` hinweg ist partiell und
umfasst Interpreter-Abdeckung für die Frame-, QPACK-, Prioritäts- und
Push-Suites neben gezielten nativen AOT-Prüfungen (Frame-Typen, Varints,
DATA, GOAWAY, SETTINGS und Control-Stream-Präfixe). QPACK-Sitzungen mit
dynamischer Tabelle erfordern eine explizite Planung durch den Aufrufer für
blockierte Streams, und die native Kompilierung unter macOS stößt auf die oben
genannten Lowering-Einschränkungen bei gepackten Arrays und dem
Huffman-Arbeitsarray. Konsultieren Sie `core-tests/INVENTORY.md` für die
Konformitätszeilen pro Submodul.

## Siehe auch {#see-also}

- [`core.net.quic`](/de/docs/stdlib/net/quic/) — der Transport, auf dem HTTP/3 aufbaut.
- [`core.net.tls13`](/de/docs/stdlib/net/tls/) — TLS-1.3-Handshake, den QUIC nutzt.
- [`core.net.weft`](/de/docs/stdlib/net/weft/overview) — Middleware (Circuit Breaker,
  Retries, Rate Limiter), die auf Serverseite über H3 liegt.
