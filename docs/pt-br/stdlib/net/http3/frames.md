---
sidebar_position: 2
title: Quadros HTTP/3 (RFC 9114 §7)
description: Layout exato em bytes na rede de cada tipo de quadro HTTP/3 em streams de requisição, resposta e controle.
locale: "pt-br"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "144379506a04d945"
slug: "/pt-br/docs/stdlib/net/http3/frames"
---

# Quadros HTTP/3 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Todo quadro HTTP/3 tem o formato comum:

```
HTTP/3 Frame Format {
    Type (i),              ← varint QUIC
    Length (i),            ← varint QUIC: contagem de bytes do payload
    Frame Payload (..),
}
```

Os quadros são transportados em:

- **Stream de controle** — stream unidirecional com prefixo de tipo de stream `0x00`
  aberto uma vez por cada par; transporta `SETTINGS`, `CANCEL_PUSH`, `GOAWAY` e
  `MAX_PUSH_ID`.
- **Streams de requisição / resposta** — streams QUIC bidirecionais iniciados pelo cliente
  (IDs de stream `4 × N`, até `2⁶² − 4`); transportam `DATA`, `HEADERS` e
  (servidor → cliente) `PUSH_PROMISE`.
- **Stream de push** — stream unidirecional iniciado pelo servidor com prefixo de tipo
  de stream `0x01` seguido pelo varint `push_id`; transporta `HEADERS` e `DATA`.

Tanto Type quanto Length são inteiros de comprimento variável QUIC (RFC 9000 §16). Tipos de
quadro desconhecidos em streams de requisição ou controle DEVEM ser ignorados (RFC 9114 §7.2.8).
Tipos de quadro GREASE `0x1F × N + 0x21` da RFC 8701 exercitam essa disciplina.

## Catálogo de quadros {#frame-catalogue}

| Tipo | Nome | Controle | Requisição | Semântica |
|-----:|------|:--------:|:----------:|-----------|
| 0x00 | `DATA` | — | ✓ | Fluxo de bytes do corpo |
| 0x01 | `HEADERS` | — | ✓ | Seção de campos codificada em QPACK |
| 0x03 | `CANCEL_PUSH` | ✓ | — | Rejeita um push do servidor (varint `push_id`) |
| 0x04 | `SETTINGS` | ✓ | — | Lista de parâmetros em pares varint `(id, value)` |
| 0x05 | `PUSH_PROMISE` | — | ✓ | Anúncio de push do servidor (`push_id` + cabeçalhos) |
| 0x07 | `GOAWAY` | ✓ | — | Encerramento gracioso (`stream_id` ou `push_id`) |
| 0x0D | `MAX_PUSH_ID` | ✓ | — | Eleva o orçamento de push (`max_push_id`) |
| qualquer | `ReservedFrame` | ambos | ambos | Repasse direto; ignorado conforme RFC 9114 §7.2.8 |

Em `core.net.h3.frame`, `encode_frame(&H3Frame, &mut List<Byte>)` e
`decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>` serializam
e analisam o tipo soma `H3Frame` (`DataFrame`, `HeadersFrame`,
`CancelPushFrame`, `SettingsFrame`, `PushPromiseFrame`, `GoawayFrame`,
`MaxPushIdFrame`, `ReservedFrame`). Erros de decodificação surgem como `H3FrameError`
(`Truncated`, `VarintFailure` ou `InvalidValue(Text)`).

## Corpo do quadro SETTINGS (§7.2.4) {#settings-frame-body-7-2-4}

```
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

Identificadores registrados (`core.net.h3.frame` e `core.net.h3.settings`):

| ID | Nome | Padrão | RFC |
|---:|------|-------:|-----|
| 0x01 | `QPACK_MAX_TABLE_CAPACITY` | 0 | RFC 9204 §5 |
| 0x06 | `MAX_FIELD_SECTION_SIZE` | Não especificado | RFC 9114 §7.2.4.1 |
| 0x07 | `QPACK_BLOCKED_STREAMS` | 0 | RFC 9204 §5 |
| 0x08 | `ENABLE_CONNECT_PROTOCOL` | 0 (desligado) | RFC 9220 |
| 0x33 | `H3_DATAGRAM` | 0 (desligado) | RFC 9297 |

`H3Settings.defaults()` omite o identificador `0x06`. Para anunciar um tamanho
máximo finito de seção de campos não comprimida, chame `with_field_section_limit(n)`.
Zero é codificado explicitamente. Valores acima de `2⁶² − 1` (`QUIC_VARINT_MAX`) retornam
`H3Error.SettingOutOfRange` porque não cabem em um inteiro de comprimento variável
QUIC. `field_section_limit()` retorna `Maybe.None` quando o par omitiu
a configuração e `Maybe.Some(n)` quando forneceu um valor. Identificadores desconhecidos
são preservados em `H3Settings.extras`.
Consulte a [RFC 9114 §4.2.2](https://www.rfc-editor.org/rfc/rfc9114#section-4.2.2).

`SETTINGS` exato em bytes com `qpack_max_table_capacity=4`,
`max_field_section_size=8`:

```
[0x04]        ← tipo SETTINGS
[0x04]        ← comprimento = 4
[0x01 0x04]   ← qpack_max_table_capacity = 4
[0x06 0x08]   ← max_field_section_size = 8
```

Consulte [`frame_encode_kat`](#references) e
[`settings_codepoints`](#references).

## Legalidade de quadros (§7.2) {#frame-legality-7-2}

| Quadro | No controle | Na requisição | No push |
|--------|:-----------:|:-------------:|:-------:|
| `DATA` | ✗ | ✓ | ✓ |
| `HEADERS` | ✗ | ✓ | ✓ |
| `CANCEL_PUSH` | ✓ | ✗ | ✗ |
| `SETTINGS` | somente primeiro | ✗ | ✗ |
| `PUSH_PROMISE` | ✗ | ✓ (servidor → cliente) | ✗ |
| `GOAWAY` | ✓ | ✗ | ✗ |
| `MAX_PUSH_ID` | ✓ | ✗ | ✗ |
| `ReservedFrame` | ✓ | ✓ | ✓ |

O tipo `H3Frame` expõe dois métodos predicados:

```verum
implement H3Frame {
    public fn is_control_stream_legal(&self) -> Bool;
    public fn is_request_stream_legal(&self) -> Bool;
}
```

Um quadro ilegal no stream errado produz
`H3Error.UnexpectedFrame { on_stream_kind, frame_type }` (e um quadro
`SETTINGS` duplicado produz `H3Error.SettingsRepeat`); ambos mapeiam para o código de
aplicação na rede `H3ErrorCode.H3_FRAME_UNEXPECTED` (`0x0105`).

## Estabelecimento de conexão {#connection-establishment}

Cada par abre seu stream de controle escrevendo o prefixo de tipo de stream (varint
`0x00` para controle), seguido imediatamente por um quadro `SETTINGS`:

```
[0x00]                                ← tipo de stream de controle (varint)
[0x04] [len] [settings entries...]    ← quadro SETTINGS
[further control frames...]
```

Outros tipos de stream unidirecional (`UniStreamType`, codificados/decodificados por
`encode_stream_type` e `decode_stream_type`):

- **Stream de push** — tipo `0x01` (seguido pelo varint `push_id`, iniciado pelo servidor)
- **Stream de codificador QPACK** — tipo `0x02`
- **Stream de decodificador QPACK** — tipo `0x03`

Cada endpoint emite seus próprios streams unidirecionais de controle, codificador e decodificador.
Consulte [QPACK](./qpack).

## Fluxo de server push {#server-push-flow}

O cliente permite push anunciando `MAX_PUSH_ID`; o servidor envia um
`PUSH_PROMISE` em um stream de requisição referenciando o `push_id` de um recurso enviado por push e,
em seguida, abre um stream unidirecional de push transportando os cabeçalhos e o corpo da resposta.

Layout na rede de `PUSH_PROMISE`:

```
[0x05]                          ← tipo
[length]                        ← varint: push_id_len + encoded_headers_len
[push_id]                       ← varint
[encoded_headers ...]           ← seção de campos QPACK
```

Controle de fluxo:

- `CANCEL_PUSH(push_id)` — qualquer um dos lados rejeita um push pendente.
- `MAX_PUSH_ID(id)` — o cliente aumenta a cota de push do servidor.

Consulte [server push](./server-push).

## GOAWAY {#goaway}

Sinal de encerramento gracioso no stream de controle. O payload é um único
varint:

- **Do servidor:** o último `stream_id` de requisição iniciada pelo cliente que o servidor
  processará.
- **Do cliente:** o último `push_id` que o cliente aceitará.

Streams posteriores acima desse identificador são rejeitados com
`H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Referências {#references}

- `core/net/h3/frame.vr`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/h3/frame_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/frame_type_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/settings_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/frame_qpack_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/h3_error_variants.vr`
