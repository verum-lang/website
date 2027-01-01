---
sidebar_position: 1
title: "core.net.h3 & core.net.http3 — HTTP/3 + QPACK"
description: "HTTP/3 (RFC 9114), QPACK (RFC 9204), prioridades extensíveis (RFC 9218), server push, streaming e WebTransport sobre QUIC em Verum puro."
status: partial
status_detail: "Os testes de conformidade no interpretador passam em todas as suítes de HTTP/3 e QPACK: core.net.h3.error e core.net.http3.qpack são estáveis, e as suítes agregadoras net/h3 e net/http3, além de h3/{frame, settings, request, connection, client, server, streaming, webtransport, priority, push, qpack.*} e http3/{client, error, frame, server}, possuem cobertura parcial; a paridade AOT nativa é acompanhada separadamente."
locale: "pt-br"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "82e50a29179bf2a3"
slug: "/pt-br/docs/stdlib/net/http3"
---

# `core.net.h3` & `core.net.http3` — HTTP/3 + QPACK {#core-net-h3-core-net-http3-http-3-qpack}

A pilha HTTP/3 em Verum puro do Verum (**Anel 5 — domain** em `core/rings.toml`)
implementa HTTP/3, compressão de cabeçalhos QPACK, prioridades extensíveis,
server push, escritores de resposta em streaming e WebTransport sobre
[`core.net.quic`](/pt-br/docs/stdlib/net/quic/).

## Escolhendo uma camada HTTP/3 {#choosing-an-http3-layer}

| Necessidade | Namespace | Principais tipos e pontos de entrada |
| --- | --- | --- |
| Cliente ou servidor HTTP/3 ao vivo sobre sockets QUIC/UDP | `core.net.http3` | `Http3Client`, `Http3Server`, `Http3Request`, `Http3Response`, `ALPN` |
| Máquina de estados RFC 9114 sans-I/O, transportes personalizados ou testes determinísticos | `core.net.h3` | `H3Connection`, `H3Frame`, `H3Settings`, `H3Request`, `H3Response`, `H3Server` |
| Compressão de cabeçalhos QPACK sem estado ou dinâmica (RFC 9204) | `core.net.h3.qpack` / `core.net.http3.qpack` | `QpackSession`, `encode_field_section`, `decode_field_section`, `QpackEncoder`, `QpackDecoder` |
| Prioridades HTTP extensíveis (RFC 9218) e escalonamento no Weft | `core.net.h3.priority` / `core.net.weft.h3_priority` | `H3Priority`, `PriorityUpdate`, `parse_header`, `PrioritySlot` |
| Server push, corpos em streaming com contrapressão ou WebTransport | `core.net.h3.{push, streaming, webtransport}` | `PushEmitter`, `H3StreamingResponse`, `WtSession`, `WebTransportHandler` |

## Início rápido {#quick-start}

Construa uma `H3Response` com cabeçalhos repetidos, trailers e um limite explícito de seção de campos em `H3Settings` sem abrir um socket UDP:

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

## Alinhamento com especificações {#specification-alignment}

| Especificação | Título | Escopo |
| --- | --- | --- |
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | Codec de quadros, `SETTINGS`, streams unidirecionais de controle/push, requisições, respostas, server push |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | Tabela estática de 99 entradas, tabela dinâmica, inteiros prefixados, streams de codificador/decodificador, seções de campos |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | Cabeçalho `priority`, quadros `PRIORITY_UPDATE`, ordenação `H3Priority` |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Huffman table | Codec canônico compartilhado de Huffman para HPACK e QPACK |

## `core.net.h3` vs `core.net.http3` {#core-net-h3-vs-core-net-http3}

A pilha HTTP/3 é dividida em dois namespaces cooperantes que compartilham uma única fonte de verdade de constantes wire e códigos de erro:

- **`core.net.h3`** é o **motor de protocolo sans-I/O**: quadros wire RFC 9114
  (`H3Frame`), `H3Settings`, máquina de estados `H3Connection`,
  `H3Request`/`H3Response`, codecs QPACK completos (`static_table`,
  `dynamic_table`, `integer`, `huffman`, `instructions`, `encoder`, `decoder`,
  `session`), prioridades RFC 9218 (`H3Priority`), server push (`PushEmitter`),
  streaming com contrapressão (`H3DataSink`/`H3StreamingResponse`), primitivas
  de sessão WebTransport (`WtSession`) e fachadas tipadas de protocolo
  (`H3Client`/`H3Server`).
- **`core.net.http3`** é a **camada de runtime QUIC ao vivo** construída
  diretamente sobre `core.net.h3` e
  `core.net.quic.{QuicConnection, QuicListener, QuicStream}`: seu módulo
  guarda-chuva reexporta `Http3Client`, `Http3Server`, `ALPN = "h3"`,
  `Http3Error`, `Http3ErrorCode`, `H3FrameType`, `Http3Frame` e adaptadores
  `QpackEncoder`/`QpackDecoder` que aceitam valores `HeaderField` do HTTP/2
  (enquanto `Http3Response` reside em `core.net.http3.client` e
  `Http3Request`/`Http3RequestHandle` residem em `core.net.http3.server`).
  Seu tipo de código de erro é diretamente unificado como
  `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;`,
  e `core.net.http3.frame` obtém suas constantes de tipo de quadro (`FT_*`) e
  `SETTINGS` (`SETTING_*`) da RFC 9114 diretamente de `core.net.h3.frame`.

Use `core.net.http3.{Http3Client, Http3Server}` ao abrir conexões de rede QUIC
reais. Use `core.net.h3.*` diretamente ao conduzir um transporte personalizado,
testar deterministicamente ou embutir codecs HTTP/3 e QPACK dentro de proxies e
frameworks como `core.net.weft.h3` (`WeftH3Config`, `WeftH3Server<H>`,
`WeftH3RequestHandler<H>`) e `core.net.weft.http3` (`WeftQuicConfig`,
`Http3WeftServer<H>`).

## Mapa de módulos {#module-map}

| Responsabilidade | Módulo | Tipos e funções principais |
| --- | --- | --- |
| Codec de quadros | `core.net.h3.frame` | `H3Frame`, `H3FrameError`, `UniStreamType`, `encode_frame`, `decode_frame` |
| Configurações | `core.net.h3.settings` | `H3Settings`, `defaults`, `with_field_section_limit`, `from_entries`, `to_entries` |
| Requisições / respostas | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method`, `parse_request_from_fields`, `parse_response_from_fields` |
| Máquina de estados de conexão | `core.net.h3.connection` | `H3Connection`, `H3Role`, `H3Phase`, `StreamWrite`, `new_client`, `new_server`, `on_bidi_stream`, `on_uni_stream` |
| Prioridade (RFC 9218) | `core.net.h3.priority` | `H3Priority`, `PriorityUpdate`, `PriorityUpdateTarget`, `PriorityParseError`, `parse_header`, `encode_header` |
| Server push (RFC 9114 §4.6) | `core.net.h3.push` | `PushEmitter`, `PushReservation`, `PushError`, `PUSH_STREAM_TYPE` |
| Corpos em streaming | `core.net.h3.streaming` | `H3DataSink`, `H3DataDrain`, `H3StreamWriter`, `H3StreamingResponse`, `BytesWriter`, `CallbackWriter` |
| WebTransport | `core.net.h3.webtransport` | `SessionId`, `WtConnectRequest`, `WtSession`, `WtBidirectional`, `WtUnidirectional`, `WebTransportHandler` |
| Codificador / decodificador QPACK | `core.net.h3.qpack.{encoder, decoder}` | `encode_field_section`, `decode_field_section`, `QpackHeaderField` |
| Sessão QPACK | `core.net.h3.qpack.session` | `QpackSession`, `QpackProgress` |
| Tabelas QPACK | `core.net.h3.qpack.{static_table, dynamic_table}` | `STATIC_TABLE_SIZE` (`99`), `get`, `find`, `DynamicTable`, `DynEntry` |
| Primitivas wire QPACK | `core.net.h3.qpack.{instructions, integer, huffman}` | Instruções de stream do codificador/decodificador, inteiros prefixados RFC 9204 §4.1.1, Huffman RFC 7541 §B |
| Fachadas de protocolo | `core.net.h3.{client, server}` | `H3Client`, `ClientOptions`, `H3Server`, `ServerOptions`, `H3Handler` |
| Erros | `core.net.h3.error` | `H3Error`, `H3ErrorCode` (`H3_NO_ERROR` .. `H3_VERSION_FALLBACK`, códigos QPACK `0x0200`–`0x0202`) |
| Cliente de runtime QUIC ao vivo | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| Servidor de runtime QUIC ao vivo | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| Adaptadores de runtime | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `H3_SETTINGS_*` (obtidos de `core.net.h3.frame`), `QpackEncoder`, `QpackDecoder`, `Http3Error`, `Http3ErrorCode` (reexportação de `core.net.h3.error.H3ErrorCode`) |

## Dados de requisição e resposta {#request-and-response-data}

`H3Request.get(authority, path)` e `H3Request.post(authority, path, body)`
constroem requisições, e `.with_header(name, value)` anexa campos na ordem de
inserção. Cada `QpackHeaderField` expõe os campos públicos `name` e `value`.
`H3Request.body_bytes()` toma emprestada a carga útil, e `into_parts()` consome
a requisição em `(method, scheme, authority, target, headers, body)`.

`H3Connection.send_response(stream_id, &response)` enfileira um quadro
`HEADERS` iniciando com `:status`, um quadro `DATA` para cargas úteis não
vazias e um quadro `HEADERS` final para trailers não vazios com `FIN` definido.
Chame `drain_outbound()` e `StreamWrite.into_parts()` para extrair
`(stream_id, bytes, fin)`. Pares podem entregar bytes incrementalmente;
`take_request()` e `take_response(stream_id)` retornam mensagens concluídas uma
única vez após `FIN`. Respostas informativas `1xx` mantêm o stream aberto para
a resposta final, enquanto `DATA` antes do `HEADERS` inicial ou `FIN` no meio de
um quadro retornam erros de protocolo.

Ao fazer a ponte para o Weft (`core.net.weft.h3_conversion`), destinos dividem
no primeiro `?` (distinguindo consulta ausente `/cogs` de consulta vazia
`/cogs?`), autoridade mapeia para `host`, cabeçalhos repetidos preservam a
ordem, `TRACE` mapeia para `Method.Trace` e métodos não reconhecidos retornam
`WeftError.MethodNotAllowed`.

:::note{title="Nota do compilador nativo no macOS"}
Os caminhos de conversão de resposta HTTP/3 e decodificação Huffman QPACK
executam no interpretador; a compilação AOT nativa no macOS atualmente rejeita o
arranjo de trabalho de tamanho fixo do decodificador Huffman e leituras de
arranjos empacotados entre fluxos de controle na conversão do Weft.
:::

## Códigos de erro e constantes wire unificados {#unified-error-codes-and-wire-constants}

`core.net.http3` reutiliza diretamente as definições de protocolo em
`core.net.h3` em vez de duplicar tabelas wire:

- **`core.net.http3.error`**: unifica códigos de erro via `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;`, de modo que `Http3ErrorCode` e `H3ErrorCode` são o mesmo tipo idêntico, portando todas as constantes da RFC 9114 §8.1 (`0x0100`–`0x0110`) e da RFC 9204 §6 (`0x0200`–`0x0202`), além de `Display`, `Debug`, `PartialEq` e `Eq`.
- **`core.net.http3.frame`**: monta as constantes de tipo de quadro da RFC 9114 (`FT_DATA`, `FT_HEADERS`, `FT_CANCEL_PUSH`, `FT_SETTINGS`, `FT_PUSH_PROMISE`, `FT_GOAWAY`, `FT_MAX_PUSH_ID`) a partir de `core.net.h3.frame` para `H3FrameType.to_u64` e define apelidos de `H3_SETTINGS_QPACK_MAX_TABLE_CAPACITY`, `H3_SETTINGS_MAX_FIELD_SECTION_SIZE` e `H3_SETTINGS_QPACK_BLOCKED_STREAMS` diretamente para `core.net.h3.frame.{SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE, SETTING_QPACK_BLOCKED_STREAMS}`.

## Configurações de conexão e fachadas de transporte {#connection-settings-and-transport-facades}

- `H3Settings.defaults()` omite `MAX_FIELD_SECTION_SIZE` (`0x06`); chame
  `with_field_section_limit(max)` para anunciar um limite explícito (incluindo
  `0`). Passe as configurações para `ClientOptions.with_settings` ou
  `ServerOptions.with_settings`.
- Em `core.net.h3`, `H3Server.bind` abre um endpoint UDP real (`port 0`
  atribui uma porta efêmera, inspecionada via `local_addr()`, liberada via
  `close().await`), despachando cada requisição concluída para uma closure
  (`run`) ou `H3Handler.serve` (`run_with`). Para aplicações Weft, `core.net.weft.h3`
  envolve `H3Server` com `WeftH3Config` (`server`, `with_max_concurrent_requests`,
  `with_alpn`, `with_idle_timeout`), `WeftH3Server<H>` (`bind`, `shutdown_token`,
  `shutdown`, `serve`) e `WeftH3RequestHandler<H>` (que implementa `H3Handler`).
  Em contraste, `core.net.h3.client.H3Client` atualmente conecta um par stub de
  leitura/escrita de transporte — use **`core.net.http3.Http3Client`** para E/S
  de cliente QUIC ao vivo sobre UDP.
- `H3Client.connect` e `H3Client.connect_resumed` (`core.net.h3.client`)
  validam URLs HTTPS com um host (padrão porta `443`, tratando literais IPv6
  entre colchetes, removendo userinfo e caminho de `:authority`), e
  `connect_resumed` rejeita early data retomados que excedam a permissão do
  tíquete de sessão antes da resolução do par.
  `Http3Client.connect(peer: &SocketAddr, config: QuicConfig)` conecta-se
  diretamente a um `SocketAddr` resolvido.

## QPACK (`core.net.h3.qpack` & `core.net.http3.qpack`) {#qpack-core-net-h3-qpack-core-net-http3-qpack}

[QPACK](/pt-br/docs/stdlib/net/http3/qpack) comprime cabeçalhos usando uma
tabela estática de 99 entradas, strings literais/Huffman e uma tabela dinâmica
opcional sincronizada por meio de streams unidirecionais dedicados de
codificador e decodificador.

- Para enquadramento sem estado somente estático, use `encode_field_section` /
  `decode_field_section` (ou `QpackSession.new(0, 0)`).
- Para compressão com tabela dinâmica, construa
  `QpackSession.new(encoder_cap, decoder_cap)` (ou
  `core.net.http3.qpack.{QpackEncoder, QpackDecoder}`) e troque atualizações do
  codificador e confirmações do decodificador em ordem. Quando a decodificação
  retornar `QpackProgress.Blocked`, retenha o bloco de cabeçalho e tente
  novamente após aplicar bytes adicionais do stream do codificador.

## Prioridades (`core.net.h3.priority`) {#priorities-core-net-h3-priority}

`H3Priority` modela urgência RFC 9218 (`0..=7`, `0` maior urgência, padrão `3`)
e entrega incremental (`Bool`, padrão `false`). Seus campos são privados; leia-os
por meio de `urgency(&self) -> UInt8`, `is_incremental(&self) -> Bool` e compare
a ordem de prioridade com `beats(&self, other: &H3Priority) -> Bool`:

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

`H3Priority` é consultivo; escalonadores e o
`core.net.weft.h3_priority.PrioritySlot` do Weft o consomem explicitamente.

## Invariantes de protocolo {#protocol-invariants}

| Invariante | Módulo |
| --- | --- |
| A ocupação em bytes da tabela dinâmica nunca excede a capacidade negociada; entradas referenciadas não são removidas | `core.net.h3.qpack.dynamic_table` |
| O decodificador canônico de Huffman do Apêndice B da RFC 7541 rejeita símbolos EOS e preenchimento inválido | `core.net.h3.qpack.huffman` |
| Tipos de stream unidirecionais de controle, push e QPACK são validados antes do despacho de quadros | `core.net.h3.{frame, connection}` |

## Páginas de aprofundamento {#deep-dive-pages}

- [Quadros (RFC 9114 §7)](/pt-br/docs/stdlib/net/http3/frames) — todas as variantes de quadros, prefixos de tipo de stream, regras de legalidade, IDs de `SETTINGS`, `GOAWAY`.
- [QPACK (RFC 9204)](/pt-br/docs/stdlib/net/http3/qpack) — inteiros prefixados, tabelas estática/dinâmica, instruções de stream do codificador/decodificador, codec Huffman, API de sessão.
- [Prioridade (RFC 9218)](/pt-br/docs/stdlib/net/http3/priority) — `H3Priority`, `PriorityUpdate`, análise de Structured-Header e `PrioritySlot` do Weft.
- [Server push (RFC 9114 §4.6)](/pt-br/docs/stdlib/net/http3/server-push) — `PushEmitter`, `PushReservation`, `MAX_PUSH_ID` e `CANCEL_PUSH`.

## Status {#status}

| Submódulo | Status | Suíte de conformidade |
| --- | --- | --- |
| `core.net.h3` (guarda-chuva) | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.h3.error` | **stable** | [core-tests/net/h3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3/error) |
| `core.net.http3` (guarda-chuva) | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.h3.{frame, settings, request, connection, client, server, streaming, webtransport, priority, push}` & `core.net.h3.qpack.*` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3.error` | **partial** | [core-tests/net/http3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/error) |

## Veja também {#see-also}

- [`core.net.quic`](/pt-br/docs/stdlib/net/quic/) — transporte QUIC v1 que conduz os streams HTTP/3.
- [`core.net.tls13`](/pt-br/docs/stdlib/net/tls/) — handshake TLS 1.3 negociando ALPN `"h3"`.
- [`core.net.http2`](/pt-br/docs/stdlib/http2) — HTTP/2 + HPACK compartilhando o livro de códigos Huffman.
- [`core.net.weft`](/pt-br/docs/stdlib/net/weft/overview) — framework de servidor HTTP integrando handlers e prioridades HTTP/3.
