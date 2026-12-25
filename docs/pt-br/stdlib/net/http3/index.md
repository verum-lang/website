---
sidebar_position: 1
title: core.net.h3 — HTTP/3 + QPACK
description: "Implementação em Verum puro de HTTP/3 (RFC 9114) + QPACK (RFC 9204) + prioridades extensíveis (RFC 9218) — fachadas de cliente e servidor sobre o transporte core.net.quic."
locale: "pt-br"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "81a44d8a5e5e26ed"
slug: "/pt-br/docs/stdlib/net/http3"
---

# `core.net.h3` — HTTP/3 + QPACK {#core-net-h3-http-3-qpack}

Uma implementação em Verum puro de HTTP/3, compressão de cabeçalhos QPACK e do
esquema de prioridades extensíveis:

| Especificação | Título | Escopo |
|---------------|--------|--------|
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | Camada de quadros, SETTINGS, streams, requisições, respostas |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | Tabelas estática + dinâmica, estado do codificador e do decodificador |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | Cabeçalho `priority` / quadro `PRIORITY_UPDATE` |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Huffman table | Reutilizada pela codificação de strings QPACK |

`core.net.h3` fornece o codec de quadros RFC 9114, o codec QPACK RFC 9204,
as prioridades RFC 9218 e a máquina de estados do protocolo sobre
[`core.net.quic`](/pt-br/docs/stdlib/net/quic/). Ao lado dele, `core.net.http3`
exporta o runtime ao vivo em Verum puro `Http3Client` e `Http3Server` diretamente
sobre `core.net.quic.{QuicConnection, QuicListener, QuicStream}`, reutilizando
`core.net.h3.qpack` para compressão de cabeçalhos. A camada QUIC fornece os
streams; os quadros HTTP/3 fluem dentro deles, e o QPACK usa um par de streams
unidirecionais reservados por direção, conforme prescrito pela RFC.

## Mapa de módulos {#module-map}

| Responsabilidade | Módulo | Tipos principais |
|------------------|--------|------------------|
| Camada de quadros (DATA / HEADERS / SETTINGS / CANCEL_PUSH / …) | `core.net.h3.frame` | `H3Frame`, `H3FrameError` |
| Configurações | `core.net.h3.settings` | `H3Settings`, `H3SettingsId` |
| Requisições / respostas | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method` |
| Fachada de cliente | `core.net.h3.client` | `H3Client`, `ClientOptions`, `H3ClientError` |
| Fachada de servidor | `core.net.h3.server` | `H3Server`, `ServerOptions`, `H3Handler`, `H3ServerError` |
| Driver de conexão | `core.net.h3.connection` | `H3Connection`, `new_client`, `new_server`, `on_bidi_stream` |
| Prioridade (RFC 9218) | `core.net.h3.priority` | `Priority`, `Urgency`, `Incremental` |
| Codificador QPACK | `core.net.h3.qpack.encoder` | `encode_field_section` |
| Decodificador QPACK | `core.net.h3.qpack.decoder` | `decode_field_section`, `QpackHeaderField` |
| Tabela estática QPACK (99 entradas) | `core.net.h3.qpack.static_table` | `STATIC_TABLE_SIZE`, `get`, `find` |
| Tabela dinâmica QPACK | `core.net.h3.qpack.dynamic_table` | `DynamicTable`, capacidade + remoção (*eviction*) |
| Huffman (RFC 7541 App B) | `core.net.h3.qpack.huffman` | `encode`, `decode`, tabela canônica |
| Erros | `core.net.h3.error` | `H3Error`, `H3ErrorCode` |
| Cliente de runtime QUIC ao vivo | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| Servidor de runtime QUIC ao vivo | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| Enquadramento HTTP/3 & QPACK em runtime | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `QpackEncoder`, `QpackDecoder`, `Http3Error` |

## Dados de requisição e resposta {#request-and-response-data}

`H3Request.get(authority, path)` e `H3Request.post(authority, path, body)`
constroem requisições. Chame `with_header(name, value)` para acrescentar um campo. Um
`H3Response` retornado expõe seu status, cabeçalhos ordenados, bytes do corpo e trailers.
Cada `QpackHeaderField` possui os campos públicos `name` e `value`. Nomes repetidos
mantêm sua ordem de inserção.

`H3Request.body_bytes()` toma emprestado o payload. Consumir uma requisição com
`into_parts()` produz seu método, esquema, autoridade, alvo da requisição, campos
comuns e corpo, nessa ordem. O Weft divide o alvo no primeiro `?`.
Os alvos `/cogs` e `/cogs?` produzem uma consulta ausente e uma consulta vazia,
respectivamente. A autoridade HTTP/3 fornece o valor de `host`. Outros campos de
cabeçalho repetidos mantêm sua ordem. O método de extensão `TRACE` mapeia para
`Method.Trace`, e um método não suportado retorna `WeftError.MethodNotAllowed`.

Para fornecer campos repetidos em uma resposta, acrescente cada valor a um `Headers`
e passe-o para `Response.with_headers(headers)`. A conversão do Weft preserva
o status, os campos ordenados e o corpo. No macOS, o compilador nativo recusa uma
conversão que lê um array empacotado através de fluxo de controle; o interpretador
executa a mesma conversão.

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

`H3Connection.send_response(stream_id, &response)` enfileira um quadro HEADERS
com `:status` primeiro, um quadro DATA para um corpo não vazio e um segundo quadro
HEADERS para trailers não vazios. A escrita enfileirada carrega FIN. Para recuperar os
bytes codificados do stream, chame `drain_outbound()`.

Chame `into_parts()` em cada `StreamWrite` de saída para obter seu ID de stream,
bytes e flag FIN. Um par pode receber o quadro um byte por vez.
`take_request()` e `take_response(stream_id)` entregam mensagens concluídas
uma única vez, após FIN. Respostas informativas mantêm o stream aberto para a resposta
final. Os campos de trailer de uma resposta permanecem separados dos seus cabeçalhos
iniciais. DATA antes dos cabeçalhos iniciais e FIN dentro de um quadro parcial
são erros. Esses caminhos de envio e recebimento executam no interpretador; no
macOS, a compilação nativa para no array de trabalho de tamanho fixo do decodificador Huffman.

## Configurações de conexão e transporte {#connection-settings-and-transport}

`H3Settings.defaults()` deixa o limite de tamanho da seção de campos não especificado.
Use `with_field_section_limit(maximum)` para anunciar um limite finito,
incluindo zero. Passe as configurações resultantes para `ClientOptions.with_settings`
ou `ServerOptions.with_settings`. A conexão as escreve no seu primeiro
quadro do stream de controle. Consulte [Quadros HTTP/3](/pt-br/docs/stdlib/net/http3/frames).

O driver de conexão HTTP/3 aceita bytes de stream QUIC e enfileira escritas de
saída. O cliente de alto nível resolve um par e constrói o estado HTTP/3.
Sua leitura de transporte retorna um lote vazio e sua escrita descarta o lote,
portanto uma requisição por meio dessa fachada não recebe uma resposta de rede.
`H3Server.bind` abre um endpoint UDP e retorna um erro de bind para um endereço
inválido ou uma porta ocupada. Passe a porta zero para solicitar uma porta disponível,
leia o endereço vinculado com `local_addr()` e libere-o com `close().await`.
Cada requisição concluída recebe uma invocação do manipulador. O servidor lê o corpo a partir do stream QUIC autenticado e envia os cabeçalhos e o corpo da resposta nesse mesmo stream. O listener libera seu soquete quando a tarefa proprietária é cancelada.

Ambos os construtores de cliente exigem uma URL HTTPS com um host. Eles usam a porta 443 quando a autoridade omite uma porta e preservam portas explícitas na autoridade HTTP. Um literal IPv6 entre colchetes é analisado localmente. Informações de usuário e o caminho da requisição são excluídos da autoridade. O construtor retomado rejeita early data maior que a cota do tíquete antes de resolver o par.

O cliente de alto nível expõe `get(path)`, `post(path, content_type, body)`
e `send(&request)`. O servidor aceita uma closure com `run(handler)` ou
uma implementação de `H3Handler.serve(&self, req)` com `run_with(handler)`.

## QPACK {#qpack}

O [QPACK](./qpack.md) codifica campos de cabeçalho HTTP usando uma tabela estática de 99 entradas,
strings literais e uma tabela dinâmica opcional. O codificador envia alterações da tabela
em um stream separado. Uma seção de campos pode chegar antes de uma entrada de que precisa.

### Uma sessão, ambas as direções {#one-session-both-directions}

Use `core.net.h3.qpack.QpackSession` quando você gerencia ambos os streams de controle.
O primeiro argumento de `new` limita a tabela do codificador e o segundo limita
a tabela do decodificador. Com ambas as capacidades definidas como zero, `encode_field_section`
e `decode_field_section` funcionam sem nenhum tráfego no stream de controle.

Para referências dinâmicas, defina a capacidade do codificador e chame `encode_stream`
e `decode_stream` com o ID do stream e o limite de streams bloqueados. Troque
atualizações do codificador e retornos do decodificador em ordem. Quando a decodificação retornar
`QpackProgress.Blocked`, mantenha o bloco original e tente novamente após processar
atualizações do codificador. O chamador escalona novas tentativas e cancelamento.

### Cobertura de testes de resposta conhecida {#known-answer-test-coverage}

| Teste | Arquivo |
|-------|---------|
| Tabela estática — 99 entradas + rejeição fora do intervalo | `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr` |
| Ida e volta Huffman (RFC 7541 §C.4 + estresse de 256 bytes) | `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr` |
| Ida e volta codificador/decodificador (4 variantes de representação) | `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr` |

## Prioridades {#priorities}

`core.net.h3.priority` analisa o cabeçalho `priority` (RFC 9218
§4) e o quadro `PRIORITY_UPDATE` (§6). Prioridades carregam dois
parâmetros:

- `u` — **urgência**, inteiro de 0–7 (0 é a mais alta), padrão 3.
- `i` — **incremental**, booleano, padrão `false`. Quando `true`, o
  servidor pode intercalar blocos DATA de múltiplas requisições
  concorrentes com a mesma urgência.

```verum
// O tipo é `H3Priority`, e `urgency` / `incremental` são CAMPOS,
// não métodos acessores. Não há tipo `Urgency` — urgência é um
// `UInt8` em 0..7 (0 = mais alta, padrão 3) conforme RFC 9218 §4.1.
mount core.net.h3.priority.{H3Priority, parse_header};

// `parse_header` é uma função LIVRE e recebe o VALOR bruto do cabeçalho como
// bytes, não um Text — não existe `H3Priority.parse`.
let p = parse_header(&"u=1, i".as_bytes())
    .unwrap_or(H3Priority.default());
let _ = (p.urgency, p.incremental);        // UInt8, Bool
```

Prioridades são dicas — o escalonador no lado do servidor as usa para ordenar
quadros DATA de saída, mas não é obrigado a obedecer (conforme §5).

## Contratos de refinamento {#refinement-contracts}

Invariantes do H3 (a maior parte do H3 é manipulação em nível de byte, mas a tabela
dinâmica do QPACK carrega um):

| Invariante | Módulo |
|------------|--------|
| Tamanho da tabela dinâmica ≤ capacidade negociada | `qpack.dynamic_table` |
| Árvore de Huffman de quadros HEADERS bem-formada (RFC 7541 Apêndice B) | `qpack.huffman` |
| ID de stream de controle < 4 (reservado) | `connection` |

## Páginas de aprofundamento {#deep-dive-pages}

- [Quadros (RFC 9114 §7)](/pt-br/docs/stdlib/net/http3/frames) — todos os 7 tipos de quadro exatos em bytes,
  legalidade controle-vs-requisição, identificadores SETTINGS.
- [QPACK (RFC 9204)](/pt-br/docs/stdlib/net/http3/qpack) — tabela estática + dinâmica, codec de inteiros
  com prefixo, Huffman, instruções de stream de codificador / decodificador, seções de campos.
- [Prioridade (RFC 9218)](/pt-br/docs/stdlib/net/http3/priority) — H3Priority, quadros PRIORITY_UPDATE,
  análise de Structured-Header.
- [Server push (§4.6 + §7.2.5)](/pt-br/docs/stdlib/net/http3/server-push) — PushEmitter,
  ciclo de vida de push_id, MAX_PUSH_ID / CANCEL_PUSH.

## Status {#status}

`core.net.h3` e `core.net.http3` fornecem o codec de quadros HTTP/3 em Verum puro,
primitivas QPACK de tabela estática e dinâmica, análise de prioridades RFC 9218,
emissor de server push e fachadas de cliente/servidor. A cobertura de conformidade
em `net/h3` e `net/http3` é parcial, com cobertura de interpretador
para as suítes de quadros, QPACK, prioridade e push, além de verificações AOT
nativas direcionadas (tipos de quadro, varints, DATA, GOAWAY, SETTINGS e
prefixos de stream de controle). Sessões QPACK com tabela dinâmica exigem
escalonamento explícito do chamador para streams bloqueados, e a compilação nativa no macOS esbarra
nas limitações de abaixamento de arrays empacotados e arrays de trabalho Huffman observadas acima.
Consulte `core-tests/INVENTORY.md` para as linhas de conformidade por submódulo.

## Veja também {#see-also}

- [`core.net.quic`](/pt-br/docs/stdlib/net/quic/) — o transporte sobre o qual o HTTP/3 opera.
- [`core.net.tls13`](/pt-br/docs/stdlib/net/tls/) — handshake TLS 1.3 consumido pelo QUIC.
- [`core.net.weft`](/pt-br/docs/stdlib/net/weft/overview) — middleware (disjuntores,
  novas tentativas, limitadores de taxa) que fica acima do H3 no lado do servidor.
