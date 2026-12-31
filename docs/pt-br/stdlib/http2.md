---
sidebar_position: 37
title: "core.net.http2 — HTTP/2 RFC 7540 + HPACK RFC 7541"
description: "Protocolo de transporte HTTP/2 em Verum puro (camada de quadros, SETTINGS, máquina de estados de streams) e compressão de cabeçalhos HPACK (tabelas estática/dinâmica, Huffman, formas literais). A base para qualquer cliente, servidor ou proxy HTTP/2."
status: partial
status_detail: "Os testes de conformidade no interpretador passam em todos os 8 submódulos em core-tests/net/http2: error, hpack, static_table e stream são stable, enquanto as suítes agregadora, frame, settings e huffman possuem cobertura partial; a paridade AOT nativa é rastreada separadamente."
locale: "pt-br"
canonicalId: "stdlib/http2"
canonicalSha256: "d1b7a0953f3b7fb7"
slug: "/pt-br/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

Implementação em Verum puro de HTTP/2 (RFC 7540 / RFC 9113) e seu formato irmão de compressão de cabeçalhos HPACK (RFC 7541), posicionada no **Ring 5 — domain** em `core/rings.toml`. `core.net.http2` fornece as primitivas de nível de transmissão — codificação/decodificação de quadros, codificador/decodificador HPACK, validação de SETTINGS e a máquina de estados finita por stream — a partir das quais um cliente, servidor ou proxy transparente HTTP/2 é montado.

## Escolhendo um componente HTTP/2 {#choosing-an-http2-component}

| Necessidade | Use | Módulo |
| --- | --- | --- |
| Analisar ou serializar cabeçalhos de 9 bytes e quadros tipados (`DATA`, `HEADERS`, `SETTINGS`, `PING`, `GOAWAY`, `WINDOW_UPDATE`, `RST_STREAM`, `CONTINUATION`) | `FrameHeader`, `Http2Frame`, `FrameType`, `FrameFlags` | `core.net.http2.frame` |
| Negociar limites de conexão e validar os limites da RFC §6.5.2 | `Settings`, `SettingId`, `apply` | `core.net.http2.settings` |
| Comprimir e descomprimir blocos de cabeçalhos com tabelas estática/dinâmica | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable` | `core.net.http2.hpack` |
| Rastrear transições do ciclo de vida de streams da RFC §5.1 e alocar IDs de stream | `StreamFsm`, `StreamState`, `StreamEvent` | `core.net.http2.stream` |
| Codec Huffman compartilhado ou tabela estática de cabeçalhos de 61 entradas (também reutilizados pelo QPACK) | `huffman`, `static_table` | `core.net.http2.huffman` / `core.net.http2.static_table` |
| Rede de mais alto nível, transporte QUIC/HTTP/3 ou planos de controle de malha de serviços | [`core.net`](./net), [`core.net.quic` / HTTP/3](./quic-http3) ou [`core.mesh`](./mesh) | Módulos irmãos de rede / mesh |

## Alinhamento com especificações {#spec-alignment}

| Especificação | Título | Cobertura |
| --- | --- | --- |
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | Camada de quadros, SETTINGS, FSM de stream, GOAWAY, códigos de erro |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | Tabela estática (§A), tabela dinâmica, Huffman (§B), codec de inteiros (§5.1), formas literais (§6.1–§6.3) |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2 (substitui a 7540) | Esclarecimentos incorporados; a árvore de prioridade de streams obsoleta não é implementada |

## Estrutura de módulos {#module-layout}

| Submódulo | Finalidade |
| --- | --- |
| `core.net.http2` (`mod`) | `PREFACE` (mágico de 24 bytes) e reexportações dos tipos principais de enquadramento, SETTINGS, codificador/decodificador HPACK, FSM de stream e erro (monte os submódulos diretamente para `StreamEvent`, `PriorityData`, constantes de settings, `Http2DynamicTable`, `huffman` e `static_table`) |
| `core.net.http2.error` | Variante com tag de escopo `Http2Error`, `ErrorCode` com todas as 14 constantes da RFC §7, `connection_error`, `stream_error` |
| `core.net.http2.frame` | `FrameHeader`, ADT tipado `Http2Frame`, `FrameType`, `FrameFlags`, `PriorityData`, `encode` / `decode_payload` |
| `core.net.http2.settings` | `Settings`, `SettingId`, padrões da RFC §6.5.2, `apply` com verificação de limites |
| `core.net.http2.huffman` | Codificação Huffman e decodificação limitada do Apêndice B da RFC 7541 compartilhadas por HPACK e QPACK |
| `core.net.http2.static_table` | Tabela estática HPACK de 61 entradas (RFC 7541 §A) |
| `core.net.http2.hpack` | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable`, `HpackError` |
| `core.net.http2.stream` | `StreamFsm`, `StreamState`, `StreamEvent`, `StreamTransitionError`, alocadores de ID de stream |

## Início rápido {#quick-start}

Codifique e decodifique um bloco de cabeçalhos HTTP/2 HPACK e avance uma máquina de estados de stream cliente de `Idle` até `Closed`:

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder};
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

fn main() {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new(":method", "GET"));
    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);

    let mut dec = HpackDecoder.new();
    let decoded = dec.decode(block.as_slice()).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].name(), ":method");
    assert_eq(*decoded[0].value(), "GET");

    let mut fsm = StreamFsm.new(1);
    fsm.step(&StreamEvent.SendHeaders { end_stream: true }).unwrap();
    fsm.step(&StreamEvent.RecvHeaders { end_stream: true }).unwrap();
    assert_eq(fsm.state(), StreamState.Closed);
}
```

## Prefácio de conexão {#connection-preface}

Toda conexão HTTP/2 começa com o cliente transmitindo exatamente estes 24 bytes (RFC 9113 §3.4) imediatamente após o término do TLS negociado por ALPN (`h2`):

```verum
mount core.net.http2.{PREFACE, Http2Error};
mount core.net.tcp.TcpStream;

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
// Em TcpStream use write_all_bytes(&PREFACE).await (TlsStream expõe async write_all).
// O auxiliar read_exact_24 lê 24 bytes do transporte e mapeia erros de E/S para Http2Error.IoFailure.
async fn exchange_preface(stream: &mut TcpStream) -> Result<(), Http2Error> {
    stream.write_all_bytes(&PREFACE[..]).await
        .map_err(|e| Http2Error.IoFailure(f"{e}"))?;
    let got: [Byte; 24] = read_exact_24(stream).await?;
    if got != PREFACE {
        return Result.Err(Http2Error.BadClientPreface);
    }
    Result.Ok(())
}
```

Após o prefácio, cada par envia um quadro `SETTINGS`; quadros `SETTINGS` são obrigatórios e aparecem antes de qualquer outro tipo de quadro.

## Pipeline de quadros {#frame-pipeline}

```mermaid
flowchart LR
    R[Ler cabeçalho de 9 bytes] --> D[FrameHeader.decode]
    D --> B{"length <= MAX_FRAME_SIZE?"}
    B -->|não| G[GOAWAY + FRAME_SIZE_ERROR]
    B -->|sim| P[Ler carga útil]
    P --> F[Http2Frame.decode_payload]
    F --> M[Despachar por variante]
```

Um laço de quadros mínimo (onde `read_exact_9`, `read_exact_owned` e `send_settings_ack` são auxiliares de transporte que mapeiam erros de E/S para `Http2Error.IoFailure`):

```verum
mount core.net.tcp.{TcpStream};
mount core.net.http2.{
    FrameHeader, Http2Frame, Settings, Http2Error, ErrorCode, connection_error,
};

async fn run_frame_loop(
    mut stream: TcpStream,
    mut settings: Settings,
) -> Result<(), Http2Error> {
    loop {
        let hdr_buf: [Byte; 9] = read_exact_9(&mut stream).await?;
        let header = FrameHeader.decode(&hdr_buf[..])?;

        if (header.length as UInt32) > settings.max_frame_size {
            return Result.Err(connection_error(
                ErrorCode.FRAME_SIZE_ERROR,
                &"over-limit",
            ));
        }
        let payload = read_exact_owned(&mut stream, header.length).await?;
        let frame = Http2Frame.decode_payload(&header, payload.as_slice())?;

        match frame {
            Http2Frame.SettingsFrame { ack, params } => {
                if !ack {
                    let mut i: Int = 0;
                    while i < params.len() {
                        let (id, value) = params[i];
                        settings.apply(id, value)?;
                        i = i + 1;
                    }
                    send_settings_ack(&mut stream).await?;
                }
            },
            Http2Frame.HeadersFrame { stream_id, block_fragment, end_stream, .. } => {
                // Decodificação HPACK + passo StreamFsm + despacho da aplicação.
            },
            Http2Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // Contabilização de controle de fluxo + montagem do corpo.
            },
            Http2Frame.GoAwayFrame { .. } => {
                return Result.Ok(());
            },
            _ => {
                // PING, WINDOW_UPDATE, RST_STREAM, PRIORITY, CONTINUATION, UnknownFrame
            },
        }
    }
}
```

## Tipos de quadro (`Http2Frame`, RFC 9113 §6) {#frame-types-http2frame-rfc-9113-6}

| Variante de `Http2Frame` | Byte de transmissão `FrameType` | Finalidade | ID de stream válido |
| --- | --- | --- | --- |
| `DataFrame` | `0x0` | Carga útil da aplicação; sujeita a controle de fluxo | stream ≠ 0 |
| `HeadersFrame` | `0x1` | Fragmento de bloco de cabeçalhos de requisição / resposta | stream ≠ 0 |
| `PriorityFrame` | `0x2` | Prioridade consultiva (obsoleta na RFC 9113) | stream ≠ 0 |
| `RstStreamFrame` | `0x3` | Encerra um único stream | stream ≠ 0 |
| `SettingsFrame` | `0x4` | Parâmetros de conexão ou ACK | stream = 0 |
| `PushPromiseFrame` | `0x5` | Reserva de server-push | stream ≠ 0 |
| `PingFrame` | `0x6` | Keepalive / sonda de RTT (8 bytes opacos) | stream = 0 |
| `GoAwayFrame` | `0x7` | Encerramento gracioso da conexão | stream = 0 |
| `WindowUpdateFrame` | `0x8` | Incremento de crédito de controle de fluxo | 0 ou ID de stream |
| `ContinuationFrame` | `0x9` | Fragmento de continuação de `HEADERS` / `PUSH_PROMISE` | stream ≠ 0 |
| `UnknownFrame` | `> 0x9` | Quadro de extensão não reconhecido preservado em forma bruta | qualquer ID de 31 bits válido |

Um quadro que chega em um ID de stream incorreto aparece como `Http2Error.ConnectionError` com `ErrorCode.PROTOCOL_ERROR` — conforme a RFC 9113 §5.1, `stream 0` é reservado para quadros de escopo de conexão e não pode transportar dados de requisição ou resposta. `Http2Frame.encode(&self, out: &mut List<Byte>) -> Result<(), Http2Error>` valida IDs de stream, limites de carga útil e dependências de prioridade antes de acrescentar quaisquer bytes a `out`.

## `SettingId` e `Settings` {#settingid-and-settings}

```verum
public type SettingId is {
    value: UInt16,
};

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

| Parâmetro | Padrão RFC | Limites impostos por `Settings.apply` |
| --- | --- | --- |
| `HEADER_TABLE_SIZE` | `4096` | 32 bits sem sinal, sem limite superior rígido |
| `ENABLE_PUSH` | `1` (`true`) | `0` ou `1` — qualquer outro valor retorna `PROTOCOL_ERROR` |
| `MAX_CONCURRENT_STREAMS` | `0xFFFFFFFF` (ilimitado) | `0` desabilita novos streams (válido) |
| `INITIAL_WINDOW_SIZE` | `65535` | `<= 2³¹ − 1` (`0x7FFFFFFF`); estouro retorna `FLOW_CONTROL_ERROR` |
| `MAX_FRAME_SIZE` | `16384` | `16384` (`2¹⁴`) a `16777215` (`2²⁴ − 1`); fora do intervalo retorna `PROTOCOL_ERROR` |
| `MAX_HEADER_LIST_SIZE` | `0xFFFFFFFF` (ilimitado) | Consultivo — pares ainda podem enviar listas maiores |

`Settings.apply(id, value)` executa essas verificações de limites e retorna `Http2Error.ConnectionError` em caso de violação, de modo que um par malcomportado não possa corromper silenciosamente o estado da conexão. Valores desconhecidos de `SettingId` são ignorados conforme a RFC 9113 §6.5.2.

## HPACK (`core.net.http2.hpack`) {#hpack-core-net-http2-hpack}

O HPACK codifica uma sequência de campos de cabeçalho como representações de transmissão:

| Forma | Prefixo | Seção RFC 7541 | Uso |
| --- | --- | --- | --- |
| Campo de cabeçalho indexado | `0b1xxxxxxx` | §6.1 | Referencia uma entrada da tabela estática ou dinâmica |
| Literal com indexação incremental | `0b01xxxxxx` | §6.2.1 | Emite e insere na tabela dinâmica |
| Literal sem indexação | `0b0000xxxx` | §6.2.2 | Emite sem inserir |
| Literal nunca indexado | `0b0001xxxx` | §6.2.3 | Emite; proxies devem preservar a codificação nunca indexada (para segredos) |
| Atualização de tamanho da tabela dinâmica | `0b001xxxxx` | §6.3 | Encolhe ou aumenta a tabela dinâmica do decodificador |

### Par codificador / decodificador {#encoder-decoder-pair}

Mantenha um `HpackEncoder` e um `HpackDecoder` por direção de uma conexão. No exemplo abaixo, o primeiro cabeçalho entra na tabela dinâmica enquanto o segundo usa a representação nunca indexada:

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

O decodificador retorna os campos na ordem de transmissão. `name()` e `value()` de cada campo emprestam seu texto. Índices inválidos produzem `HpackError.InvalidIndex`.

### Dimensionamento da tabela dinâmica {#dynamic-table-sizing}

A tabela dinâmica começa em `core.net.http2.settings.DEFAULT_HEADER_TABLE_SIZE = 4096` bytes. Chamar `decoder.set_max_table_size(size)` atualiza o teto permitido e encolhe imediatamente a tabela quando `size` é menor que o limite atual da tabela; o aumento do tamanho ativo da tabela ocorre quando o par emite uma instrução de atualização de tamanho da tabela dinâmica §6.3 em um bloco de cabeçalhos. O codificador agenda um redimensionamento via `schedule_resize(new_max)`, emitindo uma atualização de tamanho §6.3 antes do próximo bloco de cabeçalhos codificado.

Cada entrada custa `name.len() + value.len() + 32` bytes. Inserir uma entrada maior que o tamanho máximo atual limpa a tabela dinâmica enquanto ainda emite o campo de cabeçalho decodificado.

### Codec Huffman (`core.net.http2.huffman`) {#huffman-codec-core-net-http2-huffman}

`core.net.http2.huffman` expõe a codificação de strings Huffman e a decodificação limitada da RFC 7541 §5.2 / Apêndice B (compartilhadas com o QPACK de `core.net.h3`):

| Função / Tipo | Assinatura / Variantes | Semântica |
| --- | --- | --- |
| `encode` | `fn(input: &[Byte], out: &mut List<Byte>)` | Acrescenta uma string codificada em Huffman com preenchimento EOS a `out` |
| `encoded_length` | `fn(input: &[Byte]) -> Int` | Comprimento exato em bytes codificados incluindo o preenchimento final de prefixo EOS |
| `decode` | `fn(input: &[Byte], max_output: Int, out: &mut List<Byte>) -> Result<Int, DecodeError>` | Acrescenta até `max_output` octetos decodificados e retorna os bytes acrescentados; mantém `out` inalterado em caso de erro |
| `DecodeError` | `Invalid` \| `OutputTooLarge { limit: Int }` | Rejeita preenchimento não-EOS ou `> 7` bits, símbolos EOS explícitos e saídas que excedam `max_output` (`Display`, `Debug`, `PartialEq`, `Eq`) |

## Tabela estática (`core.net.http2.static_table`) {#static-table-core-net-http2-statictable}

`core.net.http2.static_table.entry(index)` retorna `Maybe<HpackStaticEntry>`. Índices de `1` a `61` selecionam entradas do Apêndice A da RFC 7541, de `:authority` até `www-authenticate`; qualquer outro índice produz `Maybe.None`. Tanto `name()` quanto `value()` emprestam texto estático. Em uma busca combinada com `Http2DynamicTable.lookup`, o índice `62` seleciona a entrada dinâmica mais recente.

## Máquina de estados de stream (`core.net.http2.stream`) {#stream-state-machine-core-net-http2-stream}

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ReservedLocal: send PUSH_PROMISE
    Idle --> ReservedRemote: recv PUSH_PROMISE
    Idle --> Open: send/recv HEADERS (no END_STREAM)
    Idle --> HalfClosedLocal: send HEADERS + END_STREAM
    Idle --> HalfClosedRemote: recv HEADERS + END_STREAM
    ReservedLocal --> HalfClosedRemote: send HEADERS
    ReservedRemote --> HalfClosedLocal: recv HEADERS
    Open --> HalfClosedLocal: send END_STREAM
    Open --> HalfClosedRemote: recv END_STREAM
    HalfClosedLocal --> Closed: recv END_STREAM or RST_STREAM
    HalfClosedRemote --> Closed: send END_STREAM or RST_STREAM
    Open --> Closed: RST_STREAM
    ReservedLocal --> Closed: RST_STREAM
    ReservedRemote --> Closed: RST_STREAM
    Closed --> [*]
```

```verum
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState, StreamTransitionError};

fn drive_client_stream() -> Result<(), StreamTransitionError> {
    let mut fsm = StreamFsm.new(3);  // streams de cliente são ímpares
    let send_hdrs = StreamEvent.SendHeaders { end_stream: false };
    let send_data = StreamEvent.SendData { end_stream: true };
    let recv_hdrs = StreamEvent.RecvHeaders { end_stream: true };

    fsm.step(&send_hdrs)?;  // Idle -> Open
    fsm.step(&send_data)?;  // Open -> HalfClosedLocal
    fsm.step(&recv_hdrs)?;  // HalfClosedLocal -> Closed
    assert_eq(fsm.state(), StreamState.Closed);
    Result.Ok(())
}
```

Transições inválidas aparecem como `StreamTransitionError.InvalidTransition { state, event }`; o driver de conexão traduz esses casos em um `RST_STREAM` em nível de stream com `PROTOCOL_ERROR` ou em um `GOAWAY` em nível de conexão, dependendo da gravidade (RFC 9113 §5.4).

### Alocação de IDs de stream {#stream-id-allocation}

| Papel | Paridade | Auxiliar |
| --- | --- | --- |
| Iniciado pelo cliente | Ímpar | `next_client_stream_id(current) -> Maybe<UInt32>` |
| Server push | Par | `next_server_stream_id(current) -> Maybe<UInt32>` |

Ambos retornam `Maybe.None` quando o espaço de IDs de 31 bits (`0x7FFFFFFF`) se esgota — o driver DEVE então enviar `GOAWAY` e fechar a conexão (RFC 9113 §5.1.1).

## Modelo de erro (`core.net.http2.error`) {#error-model-core-net-http2-error}

```verum
public type Http2Error is
    | ConnectionError { public code: ErrorCode, public reason: Text }
    | StreamError { public stream_id: UInt32, public code: ErrorCode, public reason: Text }
    | NeedMore
    | BadClientPreface
    | MalformedFrame(Text)
    | HpackError(Text)
    | FrameSizeExceeded { public size: Int, public limit: Int }
    | IoFailure(Text)
    | ExcessiveRstStream;
```

### Constantes de `ErrorCode` (RFC 9113 §7) {#errorcode-constants-rfc-9113-7}

| Hex | Constante | Significado |
| --- | --- | --- |
| `0x00` | `NO_ERROR` | Encerramento limpo |
| `0x01` | `PROTOCOL_ERROR` | Violação genérica de protocolo |
| `0x02` | `INTERNAL_ERROR` | Erro interno do par |
| `0x03` | `FLOW_CONTROL_ERROR` | Contabilização de janela inconsistente |
| `0x04` | `SETTINGS_TIMEOUT` | ACK de `SETTINGS` demorou demais |
| `0x05` | `STREAM_CLOSED` | Quadro recebido em um stream fechado |
| `0x06` | `FRAME_SIZE_ERROR` | Quadro excedeu `MAX_FRAME_SIZE` |
| `0x07` | `REFUSED_STREAM` | Servidor recusou processar o stream — seguro tentar novamente |
| `0x08` | `CANCEL` | Requisição não é mais necessária |
| `0x09` | `COMPRESSION_ERROR` | Estado HPACK corrompido — fatal para a conexão |
| `0x0A` | `CONNECT_ERROR` | Túnel `CONNECT` falhou |
| `0x0B` | `ENHANCE_YOUR_CALM` | Controle de admissão — reduza a taxa (também pareado com `ExcessiveRstStream`) |
| `0x0C` | `INADEQUATE_SECURITY` | Parâmetros TLS fracos demais |
| `0x0D` | `HTTP_1_1_REQUIRED` | O par não consegue falar HTTP/2 nesta requisição |

`connection_error(code, reason)` e `stream_error(stream_id, code, reason)` constroem valores `ConnectionError` e `StreamError` envolvendo o código bruto `UInt32` em `ErrorCode.new` e clonando `reason`.

## Controle de fluxo {#flow-control}

`DEFAULT_INITIAL_WINDOW_SIZE` (`65535`) limita quanto `DATA` cada par pode transmitir antes de receber um `WINDOW_UPDATE`. Cada quadro `DATA` decrementa tanto a janela do stream quanto a da conexão; uma janela negativa é um `FLOW_CONTROL_ERROR`. A camada de transmissão rastreia e valida as primitivas de quadro; o ajuste automático de janela orientado por BDP e o escalonamento por stream pertencem à camada do driver de conexão (como `core.net.weft.http2`).

## Limitações conhecidas {#known-limitations}

- A árvore de dependência de prioridade da RFC 7540 §5.3 não é implementada (obsoleta na RFC 9113 em favor de prioridades extensíveis).
- Ajuste automático de janela BDP e multiplexação completa de conexões residem acima deste módulo de camada de transmissão.
- A negociação ALPN (`h2`) é tratada por `core.net.tls` e repassada para o driver HTTP/2.

## Status {#status}

| Submódulo | Status | Suíte de conformidade |
| --- | --- | --- |
| `core.net.http2` (agregador) | **partial** | [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| `core.net.http2.error` | **stable** | [core-tests/net/http2/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/error) |
| `core.net.http2.hpack` | **stable** | [core-tests/net/http2/hpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/hpack) |
| `core.net.http2.static_table` | **stable** | [core-tests/net/http2/static_table](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/static_table) |
| `core.net.http2.stream` | **stable** | [core-tests/net/http2/stream](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/stream) |
| `core.net.http2.frame` | **partial** | [core-tests/net/http2/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/frame) |
| `core.net.http2.settings` | **partial** | [core-tests/net/http2/settings](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/settings) |
| `core.net.http2.huffman` | **partial** | [core-tests/net/http2/huffman](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/huffman) |

## Veja também {#see-also}

- [`core.net.http3` / `core.net.h3`](/pt-br/docs/stdlib/net/http3/) — HTTP/3 + QPACK compartilhando a tabela Huffman e o modelo de tabela estática.
- [`core.net.tls13`](/pt-br/docs/stdlib/net/tls/) — handshake TLS 1.3 que negocia o identificador ALPN `h2`.
- [`core.net.weft`](/pt-br/docs/stdlib/net/weft/overview) — framework de servidor HTTP que integra conexões HTTP/2.
- [`core.compress`](/pt-br/docs/stdlib/compress) — a compressão de carga útil fica acima do enquadramento HTTP/2, e não dentro do HPACK.
