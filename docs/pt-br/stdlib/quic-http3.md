---
sidebar_position: 38
title: Pilha QUIC, HTTP/3 e TLS 1.3
description: "Visão geral da pilha de transporte QUIC v1 (RFC 9000/9001/9002), TLS 1.3 (RFC 8446) e HTTP/3 (RFC 9114) + QPACK (RFC 9204) em Verum puro."
status: partial
status_detail: "TLS 1.3 em Verum puro (incluindo máquinas de estados de handshake cliente/servidor e sessões de estado tipado TlsClient/TlsServer), QUIC v1, codecs de rede HTTP/3/QPACK e adaptadores de servidor HTTP/3 e TLS do Weft estão implementados em core.net.{tls13, quic, h3, http3, weft}; a conformidade abrange submódulos stable de constantes de rede/codecs e cobertura partial em tempo de execução."
locale: "pt-br"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "f456cd893a0f7a0b"
slug: "/pt-br/docs/stdlib/quic-http3"
---

# Pilha QUIC, HTTP/3 e TLS 1.3 {#quic-http-3-tls-1-3-stack}

Verum inclui uma pilha completa de transporte moderno em Verum puro no **Ring 5 — domain** (`core/rings.toml`), construída sobre primitivas criptográficas do Ring 1.5 (`core.security.{aead, cipher, ecc}`, `core.security.kdf.{hkdf, pbkdf2}`, `core.hash`, `core.mac`) e sockets UDP/TCP V-LLSI sem bibliotecas C externas de TLS ou QUIC.

## Escolhendo uma camada de transporte {#choosing-a-transport-layer}

| Necessidade | Use | Módulo |
| --- | --- | --- |
| Cliente ou servidor HTTP/3 de aplicação sobre QUIC v1 com compressão de cabeçalhos QPACK | `Http3Client`, `Http3Server` | `core.net.http3` |
| Fluxos QUIC v1 brutos multiplexados bidirecionais/unidirecionais sobre UDP | `QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig` | `core.net.quic` |
| Fluxos de bytes TLS 1.3 criptografados sobre TCP | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `TlsConfig` | `core.net.tls` |
| Máquinas de estados de protocolo sans-I/O determinísticas para laços de eventos personalizados, proxies ou DST | `core.net.tls13.*`, `core.net.quic.{packet, frame, recovery}`, `core.net.h3.*` | Motores de rede sans-I/O |
| HTTP/2 sobre TCP+TLS ou roteamento completo de servidor HTTP/1.1–3 do Weft | [`core.net.http2`](/pt-br/docs/stdlib/http2) ou [`core.net.weft`](/pt-br/docs/stdlib/net/weft/overview) | Módulos irmãos de HTTP |

## Camadas de protocolo {#protocol-layering}

```mermaid
flowchart TB
    APP["Aplicação / Servidor Weft (core.net.weft.{http3, h3})"]
    H3["HTTP/3 + QPACK (runtime core.net.http3 e motor de rede core.net.h3)"]
    QUIC["Transporte QUIC v1 (core.net.quic: fluxos, pacotes, recuperação, CC)"]
    TLS["Handshake e Cronograma de Chaves TLS 1.3 (core.net.tls13)"]
    UDP["Transporte UDP (core.net.udp / core.net.quic.transport)"]
    SYS["Chamadas de Sistema da Plataforma V-LLSI (core.sys)"]

    APP --> H3
    H3 --> QUIC
    QUIC <--> TLS
    QUIC --> UDP
    UDP --> SYS
```

Diferentemente de TCP+TLS, em que o TLS enquadra registros diretamente sobre um fluxo de bytes, o QUIC transporta mensagens de handshake TLS 1.3 dentro de quadros `CRYPTO` e usa o cronograma de chaves do TLS 1.3 (`core.net.tls13.keyschedule`) para derivar chaves de proteção de pacotes e proteção de cabeçalhos do QUIC (`core.net.quic.crypto`).

## Início rápido: requisição de cliente HTTP/3 {#quick-start-http-3-client-request}

`core.net.http3.Http3Client` abre uma conexão QUIC v1 (negociando ALPN `"h3"`), estabelece os fluxos unidirecionais de controle HTTP/3 e QPACK e envia requisições sobre fluxos QUIC bidirecionais:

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

Para fluxos QUIC multiplexados brutos sem enquadramento HTTP/3, conecte-se com `core.net.quic.QuicConnection.connect(&peer, config)` e abra fluxos com `conn.open_bidi_stream().await` ou `conn.open_uni_stream().await`.

## Início rápido executável {#quick-start}

Você pode exercitar localmente as primitivas sans-I/O de configuração QUIC, validação de ID de conexão e configurações HTTP/3 sem abrir um socket:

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

## Seções de referência {#reference-sections}

Cada camada de protocolo tem uma referência dedicada em múltiplas páginas espelhando a árvore de módulos `core.net.*`:

| Camada | Módulo(s) | Seção de referência | Subpáginas |
| --- | --- | --- | --- |
| **TLS 1.3** | `core.net.tls13` (e invólucro de fluxo `core.net.tls`) | [`core.net.tls13`](/pt-br/docs/stdlib/net/tls/) | [Handshake](/pt-br/docs/stdlib/net/tls/handshake), [Extensões](/pt-br/docs/stdlib/net/tls/extensions), [Cronograma de chaves](/pt-br/docs/stdlib/net/tls/keyschedule), [Camada de registro](/pt-br/docs/stdlib/net/tls/record-layer) |
| **QUIC v1** | `core.net.quic` | [`core.net.quic`](/pt-br/docs/stdlib/net/quic/) | [Quadros](/pt-br/docs/stdlib/net/quic/frames), [Pacotes](/pt-br/docs/stdlib/net/quic/packets), [Criptografia](/pt-br/docs/stdlib/net/quic/crypto), [Parâmetros de transporte](/pt-br/docs/stdlib/net/quic/transport-params), [Recuperação](/pt-br/docs/stdlib/net/quic/recovery) |
| **HTTP/3 e QPACK** | `core.net.h3` e `core.net.http3` | [`core.net.h3` / `core.net.http3`](/pt-br/docs/stdlib/net/http3/) | [Quadros](/pt-br/docs/stdlib/net/http3/frames), [QPACK](/pt-br/docs/stdlib/net/http3/qpack), [Prioridade](/pt-br/docs/stdlib/net/http3/priority), [Server push](/pt-br/docs/stdlib/net/http3/server-push) |

## Runtime de alto nível vs motores de protocolo sans-I/O {#high-level-runtime-vs-sans-i-o-protocol-engines}

| Camada | API de runtime assíncrono de alto nível | Motor de rede e máquina de estados sans-I/O |
| --- | --- | --- |
| **TLS 1.3** | `core.net.tls.{TlsStream, TlsConnector, TlsAcceptor, TlsConfig}` | `core.net.tls13.{record, keyschedule, handshake, session}` |
| **QUIC v1** | `core.net.quic.{QuicConnection, QuicListener, QuicStream, QuicConfig}` | `core.net.quic.{packet, frame, crypto, recovery, stream_sm, connection_sm, api, transport}` |
| **HTTP/3** | `core.net.http3.{Http3Client, Http3Server}` | `core.net.h3.{connection, frame, settings, priority, push, streaming, webtransport, qpack, client, server}` |

Escolha as APIs de runtime de alto nível ao escrever aplicações de rede. Use os motores de protocolo sans-I/O diretamente ao incorporar em laços de eventos personalizados, escrever testes de simulação determinísticos ou construir proxies e analisadores de protocolo.

## Exemplos do cookbook {#cookbook-examples}

- [`quic-client`](/pt-br/docs/cookbook/quic-client) — abrindo uma conexão QUIC v1 e trocando dados de fluxo bidirecional.
- [`quic-server`](/pt-br/docs/cookbook/quic-server) — vinculando um `QuicListener` e aceitando fluxos multiplexados.
- [`h3-client`](/pt-br/docs/cookbook/h3-client) — emitindo requisições HTTP/3 sobre QUIC.
- [`h3-server`](/pt-br/docs/cookbook/h3-server) — servindo respostas HTTP/3 com `Http3Server`.

## Status {#status}

| Camada / módulo | Status | Suíte de conformidade |
| --- | --- | --- |
| `core.net.tls` | **partial** | [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| `core.net.tls13` | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) — registros, cronograma de chaves, handshakes `ClientSm` / `ServerSm` e sessões de estado tipado `TlsClient` / `TlsServer` |
| `core.net.quic` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.h3` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3` | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.weft.{h3, tls}` | **partial** | [core-tests/net/weft/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/h3) e [core-tests/net/weft/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/tls) — `WeftH3Config` / `WeftH3RequestHandler` e `TlsHttp1Runner` |

## Veja também {#see-also}

- [`core.net`](/pt-br/docs/stdlib/net) — visão geral de redes, TCP, UDP, DNS, HTTP/1.1 e invólucro de fluxo TLS.
- [`core.net.http2`](/pt-br/docs/stdlib/http2) — enquadramento HTTP/2 e HPACK sobre TCP+TLS.
- [`core.net.weft`](/pt-br/docs/stdlib/net/weft/overview) — framework de servidor HTTP com integração HTTP/1.1, HTTP/2 e HTTP/3.
