---
sidebar_position: 38
title: "Pila de QUIC, HTTP/3 y TLS 1.3"
description: "Visión general de la pila de transporte en Verum puro para QUIC v1 (RFC 9000/9001/9002), TLS 1.3 (RFC 8446) y HTTP/3 (RFC 9114) + QPACK (RFC 9204)."
status: partial
status_detail: "TLS 1.3 en Verum puro (incluidas las máquinas de estados de apretón de manos cliente/servidor y las sesiones TlsClient/TlsServer con estado tipado), QUIC v1, los códecs de red HTTP/3/QPACK y los adaptadores de servidor HTTP/3 y TLS de Weft están implementados en core.net.{tls13, quic, h3, http3, weft}; la conformidad abarca submódulos estables de constantes/códecs de red y cobertura parcial en tiempo de ejecución."
locale: "es"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "f456cd893a0f7a0b"
slug: "/es/docs/stdlib/quic-http3"
---

# Pila de QUIC, HTTP/3 y TLS 1.3 {#quic-http-3-tls-1-3-stack}

Verum incluye una pila de transporte moderna y completa en Verum puro en el **Anillo 5 — domain** (`core/rings.toml`), construida sobre primitivas criptográficas del Anillo 1.5 (`core.security.{aead, cipher, ecc}`, `core.security.kdf.{hkdf, pbkdf2}`, `core.hash`, `core.mac`) y sockets UDP/TCP V-LLSI sin bibliotecas externas en C para TLS ni QUIC.

## Cómo elegir una capa de transporte {#choosing-a-transport-layer}

| Necesidad | Usar | Módulo |
| --- | --- | --- |
| Cliente o servidor HTTP/3 de aplicación sobre QUIC v1 con compresión de cabeceras QPACK | `Http3Client`, `Http3Server` | `core.net.http3` |
| Flujos QUIC v1 multiplexados bidireccionales/unidireccionales sin procesar sobre UDP | `QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig` | `core.net.quic` |
| Flujos de bytes TLS 1.3 cifrados sobre TCP | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `TlsConfig` | `core.net.tls` |
| Máquinas de estados de protocolo sans-I/O deterministas para bucles de eventos personalizados, proxies o DST | `core.net.tls13.*`, `core.net.quic.{packet, frame, recovery}`, `core.net.h3.*` | Motores de red sans-I/O |
| HTTP/2 sobre TCP+TLS o enrutamiento completo de servidor Weft para HTTP/1.1–3 | [`core.net.http2`](/es/docs/stdlib/http2) o [`core.net.weft`](/es/docs/stdlib/net/weft/overview) | Módulos HTTP hermanos |

## Capas de protocolo {#protocol-layering}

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

A diferencia de TCP+TLS donde TLS enmarca registros directamente sobre un flujo de bytes, QUIC transporta los mensajes del handshake TLS 1.3 dentro de tramas `CRYPTO` y utiliza el esquema de claves de TLS 1.3 (`core.net.tls13.keyschedule`) para derivar las claves de protección de paquetes y de protección de cabeceras de QUIC (`core.net.quic.crypto`).

## Inicio rápido: petición de cliente HTTP/3 {#quick-start-http-3-client-request}

`core.net.http3.Http3Client` abre una conexión QUIC v1 (negociando ALPN `"h3"`), establece los flujos unidireccionales de control HTTP/3 y QPACK y envía peticiones sobre flujos bidireccionales QUIC:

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

Para flujos QUIC multiplexados sin procesar sin entramado HTTP/3, conéctese con `core.net.quic.QuicConnection.connect(&peer, config)` y abra flujos con `conn.open_bidi_stream().await` o `conn.open_uni_stream().await`.

## Inicio rápido ejecutable {#quick-start}

Puede ejercitar localmente las primitivas sans-I/O de configuración QUIC, validación de identificadores de conexión y ajustes HTTP/3 sin abrir un socket:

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

## Secciones de referencia {#reference-sections}

Cada capa de protocolo dispone de una referencia multipágina dedicada que refleja el árbol de módulos `core.net.*`:

| Capa | Módulo(s) | Sección de referencia | Subpáginas |
| --- | --- | --- | --- |
| **TLS 1.3** | `core.net.tls13` (y envoltorio de flujo `core.net.tls`) | [`core.net.tls13`](/es/docs/stdlib/net/tls/) | [Handshake](/es/docs/stdlib/net/tls/handshake), [Extensiones](/es/docs/stdlib/net/tls/extensions), [Esquema de claves](/es/docs/stdlib/net/tls/keyschedule), [Capa de registro](/es/docs/stdlib/net/tls/record-layer) |
| **QUIC v1** | `core.net.quic` | [`core.net.quic`](/es/docs/stdlib/net/quic/) | [Tramas](/es/docs/stdlib/net/quic/frames), [Paquetes](/es/docs/stdlib/net/quic/packets), [Cripto](/es/docs/stdlib/net/quic/crypto), [Parámetros de transporte](/es/docs/stdlib/net/quic/transport-params), [Recuperación](/es/docs/stdlib/net/quic/recovery) |
| **HTTP/3 y QPACK** | `core.net.h3` y `core.net.http3` | [`core.net.h3` / `core.net.http3`](/es/docs/stdlib/net/http3/) | [Tramas](/es/docs/stdlib/net/http3/frames), [QPACK](/es/docs/stdlib/net/http3/qpack), [Prioridad](/es/docs/stdlib/net/http3/priority), [Push del servidor](/es/docs/stdlib/net/http3/server-push) |

## Entorno de ejecución de alto nivel frente a motores de protocolo sans-I/O {#high-level-runtime-vs-sans-i-o-protocol-engines}

| Capa | API de ejecución asíncrona de alto nivel | Motor de red y máquina de estados sans-I/O |
| --- | --- | --- |
| **TLS 1.3** | `core.net.tls.{TlsStream, TlsConnector, TlsAcceptor, TlsConfig}` | `core.net.tls13.{record, keyschedule, handshake, session}` |
| **QUIC v1** | `core.net.quic.{QuicConnection, QuicListener, QuicStream, QuicConfig}` | `core.net.quic.{packet, frame, crypto, recovery, stream_sm, connection_sm, api, transport}` |
| **HTTP/3** | `core.net.http3.{Http3Client, Http3Server}` | `core.net.h3.{connection, frame, settings, priority, push, streaming, webtransport, qpack, client, server}` |

Elija las APIs de ejecución de alto nivel al escribir aplicaciones de red. Utilice directamente los motores de protocolo sans-I/O al integrarlos en bucles de eventos personalizados, redactar pruebas de simulación deterministas o construir proxies y analizadores de protocolos.

## Ejemplos de recetas {#cookbook-examples}

- [`quic-client`](/es/docs/cookbook/quic-client) — abrir una conexión QUIC v1 e intercambiar datos de flujo bidireccionales.
- [`quic-server`](/es/docs/cookbook/quic-server) — enlazar un `QuicListener` y aceptar flujos multiplexados.
- [`h3-client`](/es/docs/cookbook/h3-client) — emitir peticiones HTTP/3 sobre QUIC.
- [`h3-server`](/es/docs/cookbook/h3-server) — servir respuestas HTTP/3 con `Http3Server`.

## Estado {#status}

| Capa / módulo | Estado | Suite de conformidad |
| --- | --- | --- |
| `core.net.tls` | **partial** | [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| `core.net.tls13` | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) — registros, esquema de claves, apretones de manos `ClientSm` / `ServerSm` y sesiones `TlsClient` / `TlsServer` con estado tipado |
| `core.net.quic` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.h3` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3` | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.weft.{h3, tls}` | **partial** | [core-tests/net/weft/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/h3) y [core-tests/net/weft/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/tls) — `WeftH3Config` / `WeftH3RequestHandler` y `TlsHttp1Runner` |

## Véase también {#see-also}

- [`core.net`](/es/docs/stdlib/net) — visión general de redes, TCP, UDP, DNS, HTTP/1.1 y envoltorio de flujos TLS.
- [`core.net.http2`](/es/docs/stdlib/http2) — entramado HTTP/2 y HPACK sobre TCP+TLS.
- [`core.net.weft`](/es/docs/stdlib/net/weft/overview) — framework de servidor HTTP con integración HTTP/1.1, HTTP/2 y HTTP/3.
