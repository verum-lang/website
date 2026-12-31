---
sidebar_position: 38
title: Stack QUIC, HTTP/3 e TLS 1.3
description: "Panoramica dello stack di trasporto in Verum puro QUIC v1 (RFC 9000/9001/9002), TLS 1.3 (RFC 8446) e HTTP/3 (RFC 9114) + QPACK (RFC 9204)."
status: partial
status_detail: "TLS 1.3 in Verum puro (incluse macchine a stati dell'handshake client/server e sessioni a stato tipizzato TlsClient/TlsServer), QUIC v1, codec su filo HTTP/3/QPACK e adattatori server HTTP/3 e TLS di Weft sono implementati in core.net.{tls13, quic, h3, http3, weft}; la conformità copre sottomoduli stable per costanti/codec su filo e copertura di runtime partial."
locale: "it"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "f456cd893a0f7a0b"
slug: "/it/docs/stdlib/quic-http3"
---

# Stack QUIC, HTTP/3 e TLS 1.3 {#quic-http-3-tls-1-3-stack}

Verum include uno stack di trasporto moderno completo in Verum puro al **Ring 5 — domain** (`core/rings.toml`), costruito sulle primitive crittografiche del Ring 1.5 (`core.security.{aead, cipher, ecc}`, `core.security.kdf.{hkdf, pbkdf2}`, `core.hash`, `core.mac`) e sui socket UDP/TCP V-LLSI senza librerie C esterne per TLS o QUIC.

## Scegliere un livello di trasporto {#choosing-a-transport-layer}

| Esigenza | Usa | Modulo |
| --- | --- | --- |
| Client o server HTTP/3 applicativo su QUIC v1 con compressione delle intestazioni QPACK | `Http3Client`, `Http3Server` | `core.net.http3` |
| Stream QUIC v1 grezzi multiplexati bidirezionali/unidirezionali su UDP | `QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig` | `core.net.quic` |
| Stream di byte TLS 1.3 cifrati su TCP | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `TlsConfig` | `core.net.tls` |
| Macchine a stati di protocollo sans-I/O deterministiche per event loop personalizzati, proxy o DST | `core.net.tls13.*`, `core.net.quic.{packet, frame, recovery}`, `core.net.h3.*` | Motori sans-I/O su filo |
| HTTP/2 su TCP+TLS o routing completo per server HTTP/1.1–3 con Weft | [`core.net.http2`](/it/docs/stdlib/http2) o [`core.net.weft`](/it/docs/stdlib/net/weft/overview) | Moduli fratelli HTTP |

## Stratificazione dei protocolli {#protocol-layering}

```mermaid
flowchart TB
    APP["Application / Weft Server (core.net.weft.{http3, h3})"]
    H3["HTTP/3 + QPACK (core.net.http3 runtime & core.net.h3 wire engine)"]
    QUIC["QUIC v1 Transport (core.net.quic: streams, packets, recovery, CC)"]
    TLS["TLS 1.3 Handshake & Key Schedule (core.net.tls13)"]
    UDP["UDP Transport (core.net.udp / core.net.quic.transport)"]
    SYS["V-LLSI Platform Syscalls (core.sys)"]

    APP --> H3
    H3 --> QUIC
    QUIC <--> TLS
    QUIC --> UDP
    UDP --> SYS
```

A differenza di TCP+TLS in cui TLS incornicia i record direttamente su un flusso di byte, QUIC trasporta i messaggi di handshake TLS 1.3 all'interno dei frame `CRYPTO` e utilizza il key schedule TLS 1.3 (`core.net.tls13.keyschedule`) per derivare le chiavi QUIC di protezione dei pacchetti e protezione degli header (`core.net.quic.crypto`).

## Avvio rapido: richiesta client HTTP/3 {#quick-start-http-3-client-request}

`core.net.http3.Http3Client` apre una connessione QUIC v1 (negoziando ALPN `"h3"`), stabilisce gli stream unidirezionali di controllo HTTP/3 e QPACK e invia richieste su stream QUIC bidirezionali:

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

Per stream QUIC multiplexati grezzi senza framing HTTP/3, connettersi con `core.net.quic.QuicConnection.connect(&peer, config)` e aprire gli stream con `conn.open_bidi_stream().await` o `conn.open_uni_stream().await`.

## Avvio rapido eseguibile {#quick-start}

È possibile esercitare localmente le primitive sans-I/O di configurazione QUIC, validazione dell'ID di connessione e impostazioni HTTP/3 senza aprire alcun socket:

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

## Sezioni di riferimento {#reference-sections}

Ogni strato di protocollo dispone di una sezione di riferimento multipagina dedicata che rispecchia l'albero dei moduli `core.net.*`:

| Livello | Modulo/i | Sezione di riferimento | Sottopagine |
| --- | --- | --- | --- |
| **TLS 1.3** | `core.net.tls13` (e wrapper di stream `core.net.tls`) | [`core.net.tls13`](/it/docs/stdlib/net/tls/) | [Handshake](/it/docs/stdlib/net/tls/handshake), [Estensioni](/it/docs/stdlib/net/tls/extensions), [Key schedule](/it/docs/stdlib/net/tls/keyschedule), [Livello record](/it/docs/stdlib/net/tls/record-layer) |
| **QUIC v1** | `core.net.quic` | [`core.net.quic`](/it/docs/stdlib/net/quic/) | [Frame](/it/docs/stdlib/net/quic/frames), [Pacchetti](/it/docs/stdlib/net/quic/packets), [Crittografia](/it/docs/stdlib/net/quic/crypto), [Parametri di trasporto](/it/docs/stdlib/net/quic/transport-params), [Ripristino](/it/docs/stdlib/net/quic/recovery) |
| **HTTP/3 & QPACK** | `core.net.h3` e `core.net.http3` | [`core.net.h3` / `core.net.http3`](/it/docs/stdlib/net/http3/) | [Frame](/it/docs/stdlib/net/http3/frames), [QPACK](/it/docs/stdlib/net/http3/qpack), [Priorità](/it/docs/stdlib/net/http3/priority), [Server push](/it/docs/stdlib/net/http3/server-push) |

## Runtime ad alto livello vs motori di protocollo sans-I/O {#high-level-runtime-vs-sans-i-o-protocol-engines}

| Livello | API di runtime asincrono ad alto livello | Motore sans-I/O su filo e macchine a stati |
| --- | --- | --- |
| **TLS 1.3** | `core.net.tls.{TlsStream, TlsConnector, TlsAcceptor, TlsConfig}` | `core.net.tls13.{record, keyschedule, handshake, session}` |
| **QUIC v1** | `core.net.quic.{QuicConnection, QuicListener, QuicStream, QuicConfig}` | `core.net.quic.{packet, frame, crypto, recovery, stream_sm, connection_sm, api, transport}` |
| **HTTP/3** | `core.net.http3.{Http3Client, Http3Server}` | `core.net.h3.{connection, frame, settings, priority, push, streaming, webtransport, qpack, client, server}` |

Scegliere le API di runtime ad alto livello quando si scrivono applicazioni di rete. Usare direttamente i motori di protocollo sans-I/O quando si integra in event loop personalizzati, si scrivono test di simulazione deterministici oppure si costruiscono proxy e analizzatori di protocollo.

## Esempi del cookbook {#cookbook-examples}

- [`quic-client`](/it/docs/cookbook/quic-client) — apertura di una connessione QUIC v1 e scambio di dati su stream bidirezionali.
- [`quic-server`](/it/docs/cookbook/quic-server) — binding di un `QuicListener` e accettazione di stream multiplexati.
- [`h3-client`](/it/docs/cookbook/h3-client) — invio di richieste HTTP/3 su QUIC.
- [`h3-server`](/it/docs/cookbook/h3-server) — erogazione di risposte HTTP/3 con `Http3Server`.

## Stato {#status}

| Livello / modulo | Stato | Suite di conformità |
| --- | --- | --- |
| `core.net.tls` | **partial** | [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| `core.net.tls13` | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) — record, key schedule, handshake `ClientSm` / `ServerSm` e sessioni a stato tipizzato `TlsClient` / `TlsServer` |
| `core.net.quic` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.h3` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3` | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.weft.{h3, tls}` | **partial** | [core-tests/net/weft/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/h3) e [core-tests/net/weft/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/tls) — `WeftH3Config` / `WeftH3RequestHandler` e `TlsHttp1Runner` |

## Vedere anche {#see-also}

- [`core.net`](/it/docs/stdlib/net) — panoramica della rete, TCP, UDP, DNS, HTTP/1.1 e wrapper di stream TLS.
- [`core.net.http2`](/it/docs/stdlib/http2) — framing HTTP/2 e HPACK su TCP+TLS.
- [`core.net.weft`](/it/docs/stdlib/net/weft/overview) — framework server HTTP con integrazione HTTP/1.1, HTTP/2 e HTTP/3.
