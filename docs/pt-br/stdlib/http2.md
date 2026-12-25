---
title: "core.net.http2 — HTTP/2 RFC 7540 + HPACK RFC 7541"
description: "Protocolo de transporte HTTP/2 em Verum puro (camada de quadros, SETTINGS, máquina de estados de streams) e compressão de cabeçalhos HPACK (tabelas estática/dinâmica, Huffman, formas literais). A base para qualquer cliente, servidor ou proxy HTTP/2."
status: partial
locale: "pt-br"
canonicalId: "stdlib/http2"
canonicalSha256: "b6fd890d41203a47"
slug: "/pt-br/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

Implementação em Verum puro de HTTP/2 (RFC 7540) e do formato irmão
de compressão de cabeçalhos HPACK (RFC 7541). `core.net.http2` fornece as
primitivas em nível de rede — codificação / decodificação de quadros,
codificador / decodificador HPACK, máquina de estados de stream — a partir
das quais um cliente, servidor ou proxy transparente é montado.

## Alinhamento com especificações {#spec-alignment}

| Especificação | Título | Cobertura |
|---|---|---|
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | Camada de quadros, SETTINGS, FSM de stream, GOAWAY, códigos de erro |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | Tabela estática (§A), tabela dinâmica, Huffman (§B), codec de inteiros (§5.1), formas literais (§6.1–§6.3) |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2 (substitui a 7540) | Todos os esclarecimentos incorporados; a árvore de prioridade de streams é obsoleta e não é implementada |

## Estrutura de módulos {#module-layout}

| Submódulo | Finalidade |
|---|---|
| `core.net.http2` (mod) | `PREFACE` (mágico de 24 bytes), reexportações diretas da superfície pública abaixo |
| `core.net.http2.error` | Variante com tag de escopo `Http2Error`, `ErrorCode` com todas as 14 constantes da RFC §7 |
| `core.net.http2.frame` | `FrameHeader`, ADT tipado `Frame`, `FrameType`, `FrameFlags`, codificação / `decode_payload` |
| `core.net.http2.settings` | `Settings`, `SettingId`, padrões da RFC §6.5.2, `apply` com verificação de limites |
| `core.net.http2.huffman` | Codificação Huffman e decodificação limitada do Apêndice B da RFC 7541 com a tabela compartilhada por HPACK e QPACK |
| `core.net.http2.static_table` | Tabela estática HPACK de 61 entradas (RFC 7541 §A) |
| `core.net.http2.hpack` | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable`, `HpackError` |
| `core.net.http2.stream` | `StreamFsm`, `StreamState`, `StreamEvent`, `StreamTransitionError` |

## Prefácio de conexão {#connection-preface}

Toda conexão HTTP/2 começa com o cliente transmitindo exatamente estes
24 bytes (RFC 7540 §3.5) imediatamente após a conclusão do TLS negociado
via ALPN:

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

Após o prefácio, cada par envia um quadro `SETTINGS`; quadros SETTINGS não
são opcionais e aparecem antes de qualquer outro tipo de quadro.

## Pipeline de quadros {#frame-pipeline}

```mermaid
flowchart LR
    R["Ler cabeçalho de 9 bytes"] --> D[FrameHeader.decode]
    D --> B{"length ≤ MAX_FRAME_SIZE?"}
    B -->|não| G[GOAWAY + FRAME_SIZE_ERROR]
    B -->|sim| P["Ler payload"]
    P --> F[Frame.decode_payload]
    F --> M["despachar por variante"]
```

Um laço mínimo:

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
                // Decodificação HPACK + passo da FSM de stream + despacho da aplicação.
            }
            Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // Contabilização de controle de fluxo + montagem do corpo.
            }
            Frame.GoAwayFrame { .. } => { return Ok(()); }
            _ => { /* PING, WINDOW_UPDATE, RST_STREAM tratados pelo driver de conexão */ }
        }
    }
}
```

## Tipos de quadros (RFC 7540 §6) {#frame-types-rfc-7540-6}

| Tipo | Hex | Finalidade | ID de stream válido |
|---|---|---|---|
| `DataFrame` | 0x0 | Dados de aplicação; controlado por fluxo | stream ≠ 0 |
| `HeadersFrame` | 0x1 | Bloco de cabeçalho de requisição / resposta | stream ≠ 0 |
| `PriorityFrame` | 0x2 | Prioridade consultiva (obsoleta na 9113) | stream ≠ 0 |
| `RstStreamFrame` | 0x3 | Encerra um único stream | stream ≠ 0 |
| `SettingsFrame` | 0x4 | Parâmetros de conexão / ACK | stream = 0 |
| `PushPromiseFrame` | 0x5 | Reserva de server-push | stream ≠ 0 |
| `PingFrame` | 0x6 | Keepalive / sonda de RTT | stream = 0 |
| `GoAwayFrame` | 0x7 | Encerramento gracioso da conexão | stream = 0 |
| `WindowUpdateFrame` | 0x8 | Crédito de controle de fluxo | 0 ou ID de stream |
| `ContinuationFrame` | 0x9 | Continuação de HEADERS / PUSH_PROMISE | stream ≠ 0 |

Um quadro no ID de stream errado surge como `Http2Error.ConnectionError`
com `ErrorCode.PROTOCOL_ERROR` — .1, `stream 0` é reservado
para quadros com escopo de conexão e não pode transportar dados de requisição/resposta.

## `SettingId` e `Settings` {#settingid-and-settings}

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

### Valores padrão e limites {#default-values-and-bounds}

| Parâmetro | Padrão RFC | Limites |
|---|---|---|
| HEADER_TABLE_SIZE | 4096 | inteiro sem sinal de 32 bits, sem limite superior rígido |
| ENABLE_PUSH | 1 (verdadeiro) | 0 ou 1 — qualquer outro valor é `PROTOCOL_ERROR` |
| MAX_CONCURRENT_STREAMS | ilimitado | 0 desabilita novos streams (válido) |
| INITIAL_WINDOW_SIZE | 65535 | ≤ 2³¹ − 1; estouro é `FLOW_CONTROL_ERROR` |
| MAX_FRAME_SIZE | 16384 | 2¹⁴ … 2²⁴ − 1; fora da faixa é `PROTOCOL_ERROR` |
| MAX_HEADER_LIST_SIZE | ilimitado | consultivo — pares ainda podem exceder |

`Settings.apply(id, value)` executa essas verificações de limites e retorna
um `Http2Error.ConnectionError` em caso de violação, de modo que um par mal
comportado não possa corromper silenciosamente o estado da conexão. `SettingId`s
desconhecidos são ignorados (§6.5.2, MUST).

## HPACK {#hpack}

O HPACK codifica uma sequência de campos de cabeçalho como *representações*:

| Forma | Prefixo | § | Uso |
|---|---|---|---|
| Campo de cabeçalho indexado | `0b1xxxxxxx` | 6.1 | Referencia uma entrada da tabela estática/dinâmica |
| Literal com indexação incremental | `0b01xxxxxx` | 6.2.1 | Emite + insere na tabela dinâmica |
| Literal sem indexação | `0b0000xxxx` | 6.2.2 | Emite sem inserir |
| Literal nunca indexado | `0b0001xxxx` | 6.2.3 | Emite; proxies devem encaminhar como nunca indexado |
| Atualização de tamanho da tabela dinâmica | `0b001xxxxx` | 6.3 | Reduz / expande a tabela dinâmica do decodificador |

### Par codificador / decodificador {#encoder-decoder-pair}

Mantenha um codificador e um decodificador para cada direção de uma conexão. Aqui o primeiro literal entra na tabela dinâmica. O segundo usa a representação nunca indexada.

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

O decodificador retorna os campos na ordem de rede. Os métodos `name()` e `value()` de cada campo emprestam seu texto. Índices inválidos produzem `HpackError.InvalidIndex`.

### Dimensionamento da tabela dinâmica {#dynamic-table-sizing}

A tabela dinâmica começa em `DEFAULT_HEADER_TABLE_SIZE = 4096` bytes.
Quando o quadro SETTINGS do par anuncia um `HEADER_TABLE_SIZE` diferente,
o decodificador redimensiona imediatamente (§6.3). O codificador pode agendar
um redimensionamento via `schedule_resize(new_max)` — a próxima chamada `encode`
emite uma representação de atualização §6.3 antes do bloco de cabeçalhos.

Cada entrada custa os comprimentos em bytes do seu nome e valor mais 32 bytes.
Uma inserção maior que o máximo limpa a tabela dinâmica. O campo
superdimensionado ainda aparece na lista de cabeçalhos decodificados.

## Tabela estática (RFC 7541 §A) {#static-table-rfc-7541-a}

`core.net.http2.static_table.entry(index)` retorna `Maybe<HpackStaticEntry>`.
Índices de 1 a 61 selecionam entradas de `:authority` até
`www-authenticate`. Qualquer outro índice produz `Maybe.None`. Tanto `name()`
quanto `value()` emprestam texto estático. Em uma busca combinada com
`Http2DynamicTable.lookup`, o índice 62 seleciona a entrada dinâmica mais recente.

## Máquina de estados de stream (RFC 7540 §5.1) {#stream-state-machine-rfc-7540-5-1}

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ReservedLocal: enviar PUSH_PROMISE
    Idle --> ReservedRemote: receber PUSH_PROMISE
    Idle --> Open: enviar/receber HEADERS (sem END_STREAM)
    Idle --> HalfClosedLocal: enviar HEADERS + END_STREAM
    Idle --> HalfClosedRemote: receber HEADERS + END_STREAM
    ReservedLocal --> HalfClosedRemote: enviar HEADERS
    ReservedRemote --> HalfClosedLocal: receber HEADERS
    Open --> HalfClosedLocal: enviar END_STREAM
    Open --> HalfClosedRemote: receber END_STREAM
    HalfClosedLocal --> Closed: receber END_STREAM ou RST_STREAM
    HalfClosedRemote --> Closed: enviar END_STREAM ou RST_STREAM
    Open --> Closed: RST_STREAM
    ReservedLocal --> Closed: RST_STREAM
    ReservedRemote --> Closed: RST_STREAM
    Closed --> [*]
```

```verum
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

let mut fsm = StreamFsm.new(3);  // streams de cliente são ímpares
fsm.step(&StreamEvent.SendHeaders { end_stream: false })?;  // Idle → Open
fsm.step(&StreamEvent.SendData { end_stream: true })?;       // Open → HalfClosedLocal
fsm.step(&StreamEvent.RecvHeaders { end_stream: true })?;    // HalfClosedLocal → Closed
assert_eq(fsm.state(), StreamState.Closed);
```

Transições inválidas surgem como `StreamTransitionError.InvalidTransition
{ state, event }`; o driver de conexão traduz esses erros para um
`RST_STREAM` em nível de stream com `PROTOCOL_ERROR` ou para um `GOAWAY` em
nível de conexão, dependendo da gravidade (§5.4.1 vs §5.4.2).

### Alocação de ID de stream {#stream-id-allocation}

| Papel | Paridade | Auxiliar |
|---|---|---|
| Iniciado pelo cliente | Ímpar | `next_client_stream_id(current) -> Maybe<UInt32>` |
| Server push | Par | `next_server_stream_id(current) -> Maybe<UInt32>` |

Ambos retornam `None` assim que o espaço de IDs de 31 bits (`0x7FFFFFFF`) se
esgota — o driver DEVE então enviar `GOAWAY` e fechar a
conexão (RFC 7540 §5.1.1).

## Modelo de erros {#error-model}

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

### Constantes de `ErrorCode` (RFC 7540 §7) {#errorcode-constants-rfc-7540-7}

| Hex | Nome | Significado |
|---|---|---|
| 0x00 | `NO_ERROR` | Encerramento limpo |
| 0x01 | `PROTOCOL_ERROR` | Violação genérica da especificação |
| 0x02 | `INTERNAL_ERROR` | Erro interno do par |
| 0x03 | `FLOW_CONTROL_ERROR` | Contabilização de janela inconsistente |
| 0x04 | `SETTINGS_TIMEOUT` | SETTINGS ACK demorou demais |
| 0x05 | `STREAM_CLOSED` | Quadros recebidos em um stream fechado |
| 0x06 | `FRAME_SIZE_ERROR` | Quadro excedeu MAX_FRAME_SIZE |
| 0x07 | `REFUSED_STREAM` | Servidor recusou processar o stream — seguro tentar novamente |
| 0x08 | `CANCEL` | Requisição não é mais necessária |
| 0x09 | `COMPRESSION_ERROR` | Estado HPACK corrompido — fatal para a conexão |
| 0x0A | `CONNECT_ERROR` | Túnel do método CONNECT falhou |
| 0x0B | `ENHANCE_YOUR_CALM` | Controle de admissão — reduza o ritmo |
| 0x0C | `INADEQUATE_SECURITY` | Parâmetros TLS fracos demais |
| 0x0D | `HTTP_1_1_REQUIRED` | O par não pode falar HTTP/2 nesta requisição |

`connection_error(code, reason)` e `stream_error(stream_id, code, reason)`
são os construtores canônicos; eles encapsulam o código u32 bruto em
`ErrorCode.new` e clonam o texto da razão.

## Controle de fluxo {#flow-control}

`INITIAL_WINDOW_SIZE` (padrão 65535) limita quanto de DATA cada par
pode transmitir antes de receber um `WINDOW_UPDATE`. Cada quadro DATA
decrementa tanto a janela em nível de stream quanto a janela em nível de conexão;
uma janela que ficaria negativa é um `FLOW_CONTROL_ERROR`. A camada de quadros
rastreia os inteiros brutos de crédito; a orquestração de nível superior
(ajuste automático guiado por BDP, priorização por stream) fica acima deste
módulo e normalmente é implementada na camada de middleware weft.

## Adiados {#deferred}

- Árvore de prioridade completa da RFC 7540 §5.3 (obsoleta na RFC 9113 em favor
  do esquema de prioridades extensíveis usado pelo HTTP/3).
- Ajuste automático de janela baseado em BDP (reside no driver de
  conexão, não na camada de rede).
- Integração de negociação ALPN — `core.net.tls` expõe o ALPN selecionado.

## Veja também {#see-also}

- [`stdlib/net/http3`](/pt-br/docs/stdlib/net/http3/) — HTTP/3 + QPACK; compartilha
  a filosofia de layout da tabela estática.
- [`stdlib/net/tls`](/pt-br/docs/stdlib/net/tls/) — handshake TLS 1.3 que
  transporta o identificador ALPN `h2`.
- [`stdlib/compress`](/pt-br/docs/stdlib/compress) — corpos opcionais no estilo
  `permessage-deflate` ficam acima do HPACK, não dentro dele.
