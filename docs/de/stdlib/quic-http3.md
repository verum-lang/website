---
sidebar_position: 38
title: "QUIC-, HTTP/3- & TLS-1.3-Stack"
description: "Überblick über Verums reinen Verum-Transportstack aus QUIC v1 (RFC 9000/9001/9002), TLS 1.3 (RFC 8446) sowie HTTP/3 (RFC 9114) + QPACK (RFC 9204)."
status: partial
status_detail: "TLS 1.3 in reinem Verum (einschließlich Client-/Server-Handshake-Zustandsmaschinen und Typzustandssitzungen TlsClient/TlsServer), QUIC v1, HTTP/3/QPACK-Wire-Codecs sowie Weft-HTTP/3- und TLS-Server-Adapter sind über core.net.{tls13, quic, h3, http3, weft} hinweg implementiert; die Konformität umfasst stabile Wire-Konstanten-/Codec-Submodule und eine partielle Laufzeitabdeckung."
locale: "de"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "f456cd893a0f7a0b"
slug: "/de/docs/stdlib/quic-http3"
---

# QUIC-, HTTP/3- & TLS-1.3-Stack {#quic-http-3-tls-1-3-stack}

Verum liefert einen vollständigen, modernen Transportstack in reinem Verum auf
**Ring 5 — domain** (`core/rings.toml`), aufgebaut auf kryptografischen
Primitiven aus Ring 1.5 (`core.security.{aead, cipher, ecc}`, `core.security.kdf.{hkdf, pbkdf2}`, `core.hash`,
`core.mac`) und V-LLSI-UDP/TCP-Sockets ohne externe C-TLS- oder
QUIC-Bibliotheken.

## Eine Transportschicht wählen {#choosing-a-transport-layer}

| Bedarf | Verwenden | Modul |
| --- | --- | --- |
| Anwendungs-HTTP/3-Client oder -Server über QUIC v1 mit QPACK-Header-Kompression | `Http3Client`, `Http3Server` | `core.net.http3` |
| Rohe gemultiplexte bidirektionale/unidirektionale QUIC-v1-Streams über UDP | `QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig` | `core.net.quic` |
| Verschlüsselte TLS-1.3-Bytestreams über TCP | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `TlsConfig` | `core.net.tls` |
| Deterministische Sans-I/O-Protokoll-Zustandsmaschinen für eigene Event-Loops, Proxys oder DST | `core.net.tls13.*`, `core.net.quic.{packet, frame, recovery}`, `core.net.h3.*` | Sans-I/O-Wire-Engines |
| HTTP/2 über TCP+TLS oder vollständiges Weft-HTTP/1.1–3-Server-Routing | [`core.net.http2`](/de/docs/stdlib/http2) oder [`core.net.weft`](/de/docs/stdlib/net/weft/overview) | Verwandte HTTP-Module |

## Protokollschichtung {#protocol-layering}

```mermaid
flowchart TB
    APP["Anwendung / Weft-Server (core.net.weft.{http3, h3})"]
    H3["HTTP/3 + QPACK (core.net.http3-Laufzeit & core.net.h3-Wire-Engine)"]
    QUIC["QUIC-v1-Transport (core.net.quic: Streams, Pakete, Recovery, CC)"]
    TLS["TLS-1.3-Handshake & Schlüsselplan (core.net.tls13)"]
    UDP["UDP-Transport (core.net.udp / core.net.quic.transport)"]
    SYS["V-LLSI-Plattform-Syscalls (core.sys)"]

    APP --> H3
    H3 --> QUIC
    QUIC <--> TLS
    QUIC --> UDP
    UDP --> SYS
```

Anders als bei TCP+TLS, wo TLS Records direkt über einen Byte-Stream rahmt,
transportiert QUIC TLS-1.3-Handshake-Nachrichten in `CRYPTO`-Frames und nutzt
den TLS-1.3-Schlüsselplan (`core.net.tls13.keyschedule`), um Schlüssel für
QUIC-Paketschutz und Header-Schutz abzuleiten (`core.net.quic.crypto`).

## Schnellstart: HTTP/3-Client-Anfrage {#quick-start-http-3-client-request}

`core.net.http3.Http3Client` öffnet eine QUIC-v1-Verbindung (mit Aushandlung
von ALPN `"h3"`), richtet den HTTP/3-Kontrollstream und die unidirektionalen
QPACK-Streams ein und sendet Anfragen über bidirektionale QUIC-Streams:

```verum
mount core.net.addr.{SocketAddr};
mount core.net.http.{Method};
mount core.net.http2.hpack.{HeaderField};
mount core.net.quic.{QuicConfig};
mount core.net.http3.{Http3Client, Http3Error};

async fn fetch_h3(peer: &SocketAddr) -> Result<Text, Http3Error> {
    let config = QuicConfig.client(&"example.com")
        .with_alpn(&["h3"]);

    let client = Http3Client.connect(peer, config).await?;
    let headers: List<HeaderField> = List.new();
    let resp = client.request(Method.Get, &"/health", &headers, b"").await?;
    let body = Text.from_utf8_lossy(resp.body.as_slice());
    client.close().await?;
    Result.Ok(body)
}
```

Für rohe gemultiplexte QUIC-Streams ohne HTTP/3-Framing verbinden Sie mit
`core.net.quic.QuicConnection.connect(&peer, config)` und öffnen Streams mit
`conn.open_bidi_stream().await` oder `conn.open_uni_stream().await`.

## Ausführbarer Schnellstart {#quick-start}

Sie können die Sans-I/O-QUIC-Konfiguration, die Verbindungs-ID-Validierung und die HTTP/3-Einstellungsprimitive lokal ausprobieren, ohne einen Socket zu öffnen:

```verum
mount core.net.h3.settings.{H3Settings};
mount core.net.quic.{QuicConfig};
mount core.net.quic.connection_id.{ConnectionId};

fn main() {
    let _cfg = QuicConfig.client(&"example.com").with_alpn(&["h3"]);
    let cid = ConnectionId.from_bytes(b"h3-demo").unwrap();
    let settings = H3Settings.defaults().with_field_section_limit(16_384_u64).unwrap();
    assert_eq(cid.len(), 7);
    assert_eq(settings.field_section_limit(), Maybe.Some(16_384_u64));
    print(f"quic-http3 overview ok: cid={cid.len()}B\n");
}
```

## Referenzabschnitte {#reference-sections}

Jede Protokollschicht besitzt einen eigenen mehrseitigen Referenzabschnitt, der
den Modulbaum `core.net.*` widerspiegelt:

| Schicht | Modul(e) | Referenzabschnitt | Unterseiten |
| --- | --- | --- | --- |
| **TLS 1.3** | `core.net.tls13` (und Stream-Wrapper `core.net.tls`) | [`core.net.tls13`](/de/docs/stdlib/net/tls/) | [Handshake](/de/docs/stdlib/net/tls/handshake), [Erweiterungen](/de/docs/stdlib/net/tls/extensions), [Schlüsselplan](/de/docs/stdlib/net/tls/keyschedule), [Record-Schicht](/de/docs/stdlib/net/tls/record-layer) |
| **QUIC v1** | `core.net.quic` | [`core.net.quic`](/de/docs/stdlib/net/quic/) | [Frames](/de/docs/stdlib/net/quic/frames), [Pakete](/de/docs/stdlib/net/quic/packets), [Kryptografie](/de/docs/stdlib/net/quic/crypto), [Transportparameter](/de/docs/stdlib/net/quic/transport-params), [Wiederherstellung](/de/docs/stdlib/net/quic/recovery) |
| **HTTP/3 & QPACK** | `core.net.h3` & `core.net.http3` | [`core.net.h3` / `core.net.http3`](/de/docs/stdlib/net/http3/) | [Frames](/de/docs/stdlib/net/http3/frames), [QPACK](/de/docs/stdlib/net/http3/qpack), [Priorität](/de/docs/stdlib/net/http3/priority), [Server Push](/de/docs/stdlib/net/http3/server-push) |

## High-Level-Laufzeit vs. Sans-I/O-Protokoll-Engines {#high-level-runtime-vs-sans-i-o-protocol-engines}

| Schicht | Asynchrone High-Level-Laufzeit-API | Sans-I/O-Wire- & Zustandsmaschinen-Engine |
| --- | --- | --- |
| **TLS 1.3** | `core.net.tls.{TlsStream, TlsConnector, TlsAcceptor, TlsConfig}` | `core.net.tls13.{record, keyschedule, handshake, session}` |
| **QUIC v1** | `core.net.quic.{QuicConnection, QuicListener, QuicStream, QuicConfig}` | `core.net.quic.{packet, frame, crypto, recovery, stream_sm, connection_sm, api, transport}` |
| **HTTP/3** | `core.net.http3.{Http3Client, Http3Server}` | `core.net.h3.{connection, frame, settings, priority, push, streaming, webtransport, qpack, client, server}` |

Wählen Sie die High-Level-Laufzeit-APIs, wenn Sie Netzwerkanwendungen
schreiben. Nutzen Sie die Sans-I/O-Protokoll-Engines direkt, wenn Sie in eigene
Event-Loops einbetten, deterministische Simulationstests schreiben oder Proxys
sowie Protokollanalysatoren bauen.

## Kochbuch-Beispiele {#cookbook-examples}

- [`quic-client`](/de/docs/cookbook/quic-client) — eine QUIC-v1-Verbindung öffnen und bidirektionale Stream-Daten austauschen.
- [`quic-server`](/de/docs/cookbook/quic-server) — einen `QuicListener` binden und gemultiplexte Streams annehmen.
- [`h3-client`](/de/docs/cookbook/h3-client) — HTTP/3-Anfragen über QUIC absetzen.
- [`h3-server`](/de/docs/cookbook/h3-server) — HTTP/3-Antworten mit `Http3Server` ausliefern.

## Status {#status}

| Schicht / Modul | Status | Konformitätssuite |
| --- | --- | --- |
| `core.net.tls` | **partial** | [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| `core.net.tls13` | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) — Records, Schlüsselplan, `ClientSm`- / `ServerSm`-Handshakes und Typzustandssitzungen `TlsClient` / `TlsServer` |
| `core.net.quic` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.h3` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3` | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.weft.{h3, tls}` | **partial** | [core-tests/net/weft/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/h3) und [core-tests/net/weft/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/tls) — `WeftH3Config` / `WeftH3RequestHandler` und `TlsHttp1Runner` |

## Siehe auch {#see-also}

- [`core.net`](/de/docs/stdlib/net) — Netzwerkübersicht, TCP, UDP, DNS, HTTP/1.1 und TLS-Stream-Wrapper.
- [`core.net.http2`](/de/docs/stdlib/http2) — HTTP/2-Framing und HPACK über TCP+TLS.
- [`core.net.weft`](/de/docs/stdlib/net/weft/overview) — HTTP-Server-Framework mit Integration für HTTP/1.1, HTTP/2 und HTTP/3.
