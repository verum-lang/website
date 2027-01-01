---
sidebar_position: 2
title: Quadros HTTP/3 (RFC 9114 §7)
description: Layout de rede de cada tipo de quadro HTTP/3, regras de legalidade de stream, identificadores SETTINGS, prefixos de streams unidirecionais e semântica de GOAWAY.
status: partial
status_detail: "Codecs de quadros HTTP/3 e auxiliares de tipo de stream estão implementados em core.net.h3.{frame, settings} e possuem cobertura parcial de conformidade no interpretador em core-tests/net/h3/frame, core-tests/net/h3/settings e core-tests/net/h3; a paridade AOT nativa é acompanhada separadamente."
locale: "pt-br"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "9cb78422f01a5002"
slug: "/pt-br/docs/stdlib/net/http3/frames"
---

# Quadros HTTP/3 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Todo quadro HTTP/3 compartilha o formato de rede da RFC 9114 §7.1:

```text
HTTP/3 Frame Format {
    Type (i),              // inteiro de comprimento variável QUIC
    Length (i),            // inteiro de comprimento variável QUIC: comprimento em bytes do payload
    Frame Payload (..),
}
```

Os quadros trafegam em três categorias de streams QUIC:

- **Stream de controle** — stream unidirecional com prefixo de tipo de stream `0x00`, aberto uma vez por par; transporta `SETTINGS`, `CANCEL_PUSH`, `GOAWAY` e `MAX_PUSH_ID`.
- **Streams de requisição / resposta** — streams bidirecionais iniciados pelo cliente (IDs `4 * N`); transportam `DATA`, `HEADERS` e (do servidor para o cliente) `PUSH_PROMISE`.
- **Streams de push** — streams unidirecionais iniciados pelo servidor com prefixo de tipo de stream `0x01` seguido de `push_id`; transportam `HEADERS` e `DATA`.

Tipos de quadro desconhecidos em streams de requisição ou de controle são preservados como `H3Frame.ReservedFrame` e ignorados conforme a RFC 9114 §7.2.8 (incluindo tipos GREASE `0x1F * N + 0x21`).

## Início rápido {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.frame.{
    H3Frame, UniStreamType,
    encode_frame, decode_frame, encode_stream_type, decode_stream_type,
    SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE,
};

fn main() {
    // Prefixa um stream de controle com 0x00 seguido por um quadro SETTINGS.
    let mut wire: List<Byte> = List.new();
    encode_stream_type(&UniStreamType.ControlStream, &mut wire);

    let entries: List<(UInt64, UInt64)> = [
        (SETTING_QPACK_MAX_TABLE_CAPACITY, 4_u64),
        (SETTING_MAX_FIELD_SECTION_SIZE, 8_u64),
    ];
    let settings = H3Frame.SettingsFrame(entries);
    assert(settings.is_control_stream_legal());
    assert(!settings.is_request_stream_legal());
    encode_frame(&settings, &mut wire);

    // Decodifica o prefixo de stream unidirecional e, em seguida, o quadro SETTINGS.
    let (stream_kind, prefix_len) = decode_stream_type(wire.as_slice()).unwrap();
    assert(stream_kind is UniStreamType.ControlStream);

    let (decoded, end_pos) = decode_frame(wire.as_slice(), prefix_len).unwrap();
    assert_eq(end_pos, wire.len());
    assert(decoded.is_control_stream_legal());
    print(f"h3 control stream + settings ok: {wire.len()}B\n");
}
```

## Catálogo de quadros {#frame-catalogue}

| Tipo | Nome | Controle | Requisição | Semântica |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `DATA` | — | Sim | Fluxo de bytes do corpo |
| `0x01` | `HEADERS` | — | Sim | Seção de campos codificada em QPACK |
| `0x03` | `CANCEL_PUSH` | Sim | — | Rejeita um push do servidor (`push_id` varint) |
| `0x04` | `SETTINGS` | Sim | — | Lista de parâmetros de pares varint `(id, value)` |
| `0x05` | `PUSH_PROMISE` | — | Sim | Anúncio de push do servidor (`push_id` + cabeçalhos) |
| `0x07` | `GOAWAY` | Sim | — | Encerramento gracioso (`stream_id` ou `push_id`) |
| `0x0D` | `MAX_PUSH_ID` | Sim | — | Eleva o teto de IDs de push do servidor |
| outro | `ReservedFrame` | Sim | Sim | Quadro de extensão ou GREASE ignorado (RFC 9114 §7.2.8) |

`core.net.h3.frame` fornece `encode_frame(&H3Frame, &mut List<Byte>)` e `decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>` sobre `H3Frame` (`DataFrame`, `HeadersFrame`, `CancelPushFrame`, `SettingsFrame`, `PushPromiseFrame`, `GoawayFrame`, `MaxPushIdFrame`, `ReservedFrame`). Erros de decodificação relatam `H3FrameError` (`Truncated`, `VarintFailure` ou `InvalidValue(Text)`).

## Quadro `SETTINGS` (`0x04`, §7.2.4) {#settings-frame-0x04-7-2-4}

```text
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

Identificadores registrados em `core.net.h3.frame` (os três primeiros são reexportados a partir de `core.net.h3`):

| ID | Constante | Padrão | RFC |
| ---: | --- | ---: | --- |
| `0x01` | `SETTING_QPACK_MAX_TABLE_CAPACITY` | `0` | RFC 9204 §5 |
| `0x06` | `SETTING_MAX_FIELD_SECTION_SIZE` | Não especificado | RFC 9114 §7.2.4.1 |
| `0x07` | `SETTING_QPACK_BLOCKED_STREAMS` | `0` | RFC 9204 §5 |
| `0x08` | `SETTING_ENABLE_CONNECT_PROTOCOL` | `0` (desligado) | RFC 9220 |
| `0x33` | `SETTING_H3_DATAGRAM` | `0` (desligado) | RFC 9297 |

`H3Settings.defaults()` omite `0x06`. Chame `with_field_section_limit(n)` para anunciar um limite finito do tamanho de cabeçalhos não comprimidos (incluindo `0`); valores acima de `2⁶² − 1` retornam `H3Error.SettingOutOfRange`. `field_section_limit()` retorna `Maybe.None` quando omitido e `Maybe.Some(n)` quando fornecido. Identificadores desconhecidos são preservados dentro de `H3Settings` (seu campo `extras` é privado) e podem ser inspecionados via `H3Settings.to_entries(&self)`.

Exemplo de quadro `SETTINGS` com `qpack_max_table_capacity = 4` e `max_field_section_size = 8`:

```text
[0x04]        // tipo SETTINGS
[0x04]        // comprimento = 4 bytes
[0x01 0x04]   // qpack_max_table_capacity = 4
[0x06 0x08]   // max_field_section_size = 8
```

## Legalidade de stream (§7.2) {#stream-legality-7-2}

| Quadro | Stream de controle | Stream de requisição | Stream de push |
| --- | :---: | :---: | :---: |
| `DATA` | Não | Sim | Sim |
| `HEADERS` | Não | Sim | Sim |
| `CANCEL_PUSH` | Sim | Não | Não |
| `SETTINGS` | Apenas primeiro quadro | Não | Não |
| `PUSH_PROMISE` | Não | Sim (servidor para cliente) | Não |
| `GOAWAY` | Sim | Não | Não |
| `MAX_PUSH_ID` | Sim | Não | Não |
| `ReservedFrame` | Sim | Sim | Sim |

`H3Frame` expõe `is_control_stream_legal(&self) -> Bool` e `is_request_stream_legal(&self) -> Bool`. Quadros mal posicionados produzem `H3Error.UnexpectedFrame { on_stream_kind, frame_type }`, e quadros `SETTINGS` duplicados produzem `H3Error.SettingsRepeat`; ambos mapeiam para o código de rede `H3ErrorCode.H3_FRAME_UNEXPECTED` (`0x0105`).

## Prefixos de streams unidirecionais (§6.2) {#unidirectional-stream-prefixes-6-2}

Cada par abre seu stream de controle com o prefixo varint `0x00` seguido imediatamente por `SETTINGS`:

```text
[0x00]                                // ControlStream
[0x04] [len] [entradas de settings...] // quadro SETTINGS
[quadros de controle subsequentes...]
```

`UniStreamType` (`encode_stream_type` / `decode_stream_type` em `core.net.h3.frame`) cobre:

- `0x00` — Stream de controle (`STREAM_TYPE_CONTROL`)
- `0x01` — Stream de push (`STREAM_TYPE_PUSH`, seguido de varint `push_id`)
- `0x02` — Stream de codificador QPACK
- `0x03` — Stream de decodificador QPACK

## `GOAWAY` (`0x07`) {#goaway-0x07}

Sinal de encerramento gracioso no stream de controle transportando um varint:

- **Servidor para cliente**: o último `stream_id` de requisição iniciado pelo cliente que o servidor processará.
- **Cliente para servidor**: o último `push_id` que o cliente aceitará.

Streams além desse limiar são rejeitados com `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Veja também {#see-also}

- [Visão geral de `core.net.h3`](/pt-br/docs/stdlib/net/http3/) — mapa de módulos e status de conformidade.
- [QPACK](/pt-br/docs/stdlib/net/http3/qpack) — codificação da seção de campos dentro de `HEADERS` e `PUSH_PROMISE`.
- [Server push](/pt-br/docs/stdlib/net/http3/server-push) — `PUSH_PROMISE`, `MAX_PUSH_ID` e `CANCEL_PUSH`.
