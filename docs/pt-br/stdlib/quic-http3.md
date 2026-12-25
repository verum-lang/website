---
title: QUIC e HTTP/3 — redirecionamento
description: Ponteiro para as seções de documentação dedicadas de QUIC v1 (RFC 9000/9001/9002), TLS 1.3 e HTTP/3 (RFC 9114) + QPACK (RFC 9204) em Verum puro.
status: partial
locale: "pt-br"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "5d6701f2c1c46126"
slug: "/pt-br/docs/stdlib/quic-http3"
---

# QUIC e HTTP/3 {#quic-and-http-3}

A documentação da pilha de QUIC v1 (RFC 9000, RFC 9001, RFC 9002),
TLS 1.3 e HTTP/3 (RFC 9114) + QPACK (RFC 9204) em Verum puro fica em seções
de referência dedicadas que espelham a organização de módulos de `core.net.*`:

- **[`core.net.quic`](/pt-br/docs/stdlib/net/quic)** — transporte QUIC v1 (RFC
  9000 / 9001 / 9002), com páginas dedicadas para
  [quadros](/pt-br/docs/stdlib/net/quic/frames),
  [pacotes](/pt-br/docs/stdlib/net/quic/packets),
  [criptografia](/pt-br/docs/stdlib/net/quic/crypto),
  [parâmetros de transporte](/pt-br/docs/stdlib/net/quic/transport-params) e
  [recuperação](/pt-br/docs/stdlib/net/quic/recovery).
- **[`core.net.h3`](/pt-br/docs/stdlib/net/http3)** — HTTP/3 (RFC 9114) e
  QPACK (RFC 9204) em camadas sobre QUIC, com páginas dedicadas para
  [quadros](/pt-br/docs/stdlib/net/http3/frames),
  [QPACK](/pt-br/docs/stdlib/net/http3/qpack),
  [prioridade](/pt-br/docs/stdlib/net/http3/priority) e
  [server push](/pt-br/docs/stdlib/net/http3/server-push).
- **[`core.net.tls13`](/pt-br/docs/stdlib/net/tls)** — handshake TLS 1.3
  transportado dentro de quadros `CRYPTO` do QUIC, com páginas dedicadas para a
  [máquina de estados de handshake](/pt-br/docs/stdlib/net/tls/handshake),
  [catálogo de extensões](/pt-br/docs/stdlib/net/tls/extensions),
  [cronograma de chaves](/pt-br/docs/stdlib/net/tls/keyschedule) e
  [camada de registro](/pt-br/docs/stdlib/net/tls/record-layer).

## Visão geral da arquitetura {#architecture-overview}

O transporte, proteção de pacotes, detecção de perdas e controle de
congestionamento (NewReno, CUBIC, BBR), o handshake TLS 1.3 e os codecs
HTTP/3 + QPACK são implementados em Verum puro sem shims de bibliotecas C
externas para QUIC. Os pontos de entrada ativos em tempo de execução em Verum
puro são exportados por `core.net.quic` (`QuicConnection`, `QuicListener`,
`QuicStream`, `QuicConfig`) e `core.net.http3` (`Http3Client`, `Http3Server`,
`Http3Request`, `Http3Response`, `QpackEncoder`, `QpackDecoder`), junto às
fachadas de protocolo tipadas em `core.net.quic.api` (`QuicClient`,
`QuicServer`) e `core.net.h3.{client, server}` (`H3Client`, `H3Server`).

## Exemplos do livro de receitas {#cookbook-examples}

Para exemplos executáveis de cliente e servidor, consulte:

- [`quic-client`](/pt-br/docs/cookbook/quic-client)
- [`quic-server`](/pt-br/docs/cookbook/quic-server)
- [`h3-client`](/pt-br/docs/cookbook/h3-client)
- [`h3-server`](/pt-br/docs/cookbook/h3-server)

## Status de conformidade {#conformance-status}

O status de conformidade por módulo e as limitações conhecidas são acompanhados
nas páginas individuais de [`core.net.quic`](/pt-br/docs/stdlib/net/quic),
[`core.net.h3`](/pt-br/docs/stdlib/net/http3) e
[`core.net.tls13`](/pt-br/docs/stdlib/net/tls) e em
`core-tests/INVENTORY.md`.
