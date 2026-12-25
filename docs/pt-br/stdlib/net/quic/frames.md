---
sidebar_position: 2
title: "Quadros QUIC (RFC 9000 §19)"
description: "Layout exato em bytes na transmissão e classificação de cada tipo de quadro QUIC em core.net.quic.frame."
locale: "pt-br"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "52b2e5475d33ba7b"
slug: "/pt-br/docs/stdlib/net/quic/frames"
---

# Quadros QUIC — RFC 9000 §19 {#quic-frames-rfc-9000-19}

Todo pacote QUIC transporta uma sequência de quadros. A camada de quadros
reside em `core.net.quic.frame` (`core/net/quic/frame.vr`) e expõe um único
tipo soma `QuicFrame` com 24 variantes. A contagem de variantes difere da
contagem de códigos de tipo da RFC porque alguns códigos de transmissão
compartilham uma variante (`AckFrame` cobre `0x02`/`0x03`, `StreamFrame`
cobre `0x08`–`0x0F`, `Datagram` cobre `0x30`/`0x31`), enquanto alguns
conceitos se dividem entre variantes (`MaxStreamsBidi` / `MaxStreamsUni`,
`StreamsBlockedBidi` / `StreamsBlockedUni`, `ConnectionCloseTransport` /
`ConnectionCloseApplication`). A última variante é `Datagram`, da RFC 9221.
Cada quadro é serializado como:

```
Type (varint QUIC) || [campos específicos do quadro]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`,
`decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>` e
`decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>` lidam com
a serialização e análise na transmissão; falhas de decodificação relatam
`FrameError` (`Truncated`, `InvalidType(UInt64)`, `InvalidValue(Text)` ou
`VarintFailure`).

## Catálogo de quadros {#frame-catalogue}

| Tipo | Nome | Solicita ACK | Sondagem | Módulo | KAT |
|-----:|------|:---:|:---:|--------|-----|
| 0x00 | `PADDING` | — | ✓ | §19.1 | [`misc_frames_kat`](#references) |
| 0x01 | `PING` | ✓ | — | §19.2 | [`misc_frames_kat`](#references) |
| 0x02/03 | `ACK` / `ACK_ECN` | — | — | §19.3 | [`ack_frame_encode_kat`](#references), [`ack_frame_large_values_kat`](#references) |
| 0x04 | `RESET_STREAM` | ✓ | — | §19.4 | [`misc_frames_kat`](#references) |
| 0x05 | `STOP_SENDING` | ✓ | — | §19.5 | [`misc_frames_kat`](#references) |
| 0x06 | `CRYPTO` | ✓ | — | §19.6 | [`crypto_stream_frame_encode_kat`](#references) |
| 0x07 | `NEW_TOKEN` | ✓ | — | §19.7 | [`misc_frames_kat`](#references), [`new_token_datagram_surface`](#references) |
| 0x08–0x0F | `STREAM` (8 combinações de sinalizadores) | ✓ | — | §19.8 | [`crypto_stream_frame_encode_kat`](#references), [`stream_frame_large_varint_kat`](#references) |
| 0x10 | `MAX_DATA` | ✓ | — | §19.9 | [`flow_control_frames_kat`](#references) |
| 0x11 | `MAX_STREAM_DATA` | ✓ | — | §19.10 | [`flow_control_frames_kat`](#references) |
| 0x12/13 | `MAX_STREAMS` (bidi/uni) | ✓ | — | §19.11 | [`flow_control_frames_kat`](#references) |
| 0x14 | `DATA_BLOCKED` | ✓ | — | §19.12 | [`flow_control_frames_kat`](#references) |
| 0x15 | `STREAM_DATA_BLOCKED` | ✓ | — | §19.13 | [`flow_control_frames_kat`](#references) |
| 0x16/17 | `STREAMS_BLOCKED` (bidi/uni) | ✓ | — | §19.14 | [`flow_control_frames_kat`](#references) |
| 0x18 | `NEW_CONNECTION_ID` | ✓ | ✓ | §19.15 | [`new_retire_cid_frame_kat`](#references) |
| 0x19 | `RETIRE_CONNECTION_ID` | ✓ | — | §19.16 | [`new_retire_cid_frame_kat`](#references) |
| 0x1A | `PATH_CHALLENGE` | ✓ | ✓ | §19.17 | [`misc_frames_kat`](#references) |
| 0x1B | `PATH_RESPONSE` | ✓ | ✓ | §19.18 | [`misc_frames_kat`](#references) |
| 0x1C | `CONNECTION_CLOSE` (transporte) | — | — | §19.19 | [`connection_close_datagram_kat`](#references) |
| 0x1D | `CONNECTION_CLOSE` (aplicação) | — | — | §19.20 | [`connection_close_datagram_kat`](#references) |
| 0x1E | `HANDSHAKE_DONE` | ✓ | — | §19.21 | [`misc_frames_kat`](#references) |
| 0x30/31 | `DATAGRAM` (sem comp. / com comp.) | ✓ | — | RFC 9221 | [`connection_close_datagram_kat`](#references) |

A coluna "Solicita ACK" determina se o par deve enviar um ACK dentro de
`max_ack_delay`. "Sondagem" marca os quadros que PODEM trafegar em um caminho
que ainda não foi validado (RFC 9000 §9.1). `QuicFrame` expõe três predicados
públicos em `core/net/quic/frame.vr`: `is_ack_eliciting()`, `is_probing()` e
`is_flow_controlled()` (`true` apenas para `StreamFrame`).

## Codificação de inteiros de comprimento variável {#variable-length-integer-encoding}

Todo campo de quadro marcado com `(i)` na RFC 9000 é um varint QUIC (§16). Os
2 bits superiores do primeiro byte codificam o comprimento total:

| Prefixo | Comprimento | Intervalo de valores |
|:-------:|:-----------:|----------------------|
| `00` | 1 byte | 0 ..= 63 |
| `01` | 2 bytes | 0 ..= 16,383 |
| `10` | 4 bytes | 0 ..= 2³⁰ − 1 |
| `11` | 8 bytes | 0 ..= 2⁶² − 1 |

A primitiva reside em `core.encoding.varint` como `quic_encode`,
`quic_encode_into` e `quic_decode`. Todos os exemplos resolvidos da RFC 9000
§A.1 são cobertos em [`varint_examples_errors_kat`](#references):

```verum
mount core.collections.List;
mount core.encoding.varint.{quic_decode};

// RFC 9000 §A.1: 0x25 → 37
let b1: List<Byte> = [0x25_u8];
let (v1, _) = quic_decode(b1.as_slice(), 0).unwrap();
assert(v1 == 37_u64);

// 0x7b 0xbd → 15_293
let b2: List<Byte> = [0x7B_u8, 0xBD_u8];
let (v2, _) = quic_decode(b2.as_slice(), 0).unwrap();
assert(v2 == 15_293_u64);

// 0xc2 0x19 0x7c 0x5e 0xff 0x14 0xe8 0x8c → 151_288_809_941_952_652
let b8: List<Byte> = [
    0xC2_u8, 0x19_u8, 0x7C_u8, 0x5E_u8,
    0xFF_u8, 0x14_u8, 0xE8_u8, 0x8C_u8,
];
let (v8, _) = quic_decode(b8.as_slice(), 0).unwrap();
assert(v8 == 151_288_809_941_952_652_u64);
```

## Byte de tipo do quadro STREAM {#stream-frame-type-byte}

`STREAM` (§19.8) codifica três bits de sinalização no próprio byte de tipo:

```
Type = 0b00001OLF   onde
  O = bit OFF (campo de deslocamento presente)
  L = bit LEN (campo de comprimento presente)
  F = bit FIN (quadro final neste fluxo)
```

`core.net.quic.frame.encode_frame` sempre define `L`, define `O` se e somente
se `offset > 0` e define `F` conforme o campo `fin` do quadro. Os valores
resultantes do byte de tipo são:

| Tipo | Condição |
|:----:|----------|
| 0x0A | offset = 0, fin = false |
| 0x0B | offset = 0, fin = true |
| 0x0E | offset > 0, fin = false |
| 0x0F | offset > 0, fin = true |

Os valores `0x08`, `0x09`, `0x0C` e `0x0D` são válidos na transmissão (bit `LEN`
zerado — comprimento derivado do pacote envolvente) e são aceitos por
`decode_frame`. `encode_frame` emite apenas as formas com `L` definido para que
múltiplos quadros possam ser coalescidos dentro de um único pacote.

Em `core.net.quic.connection_sm.stream_assembler`, `assemble_stream_frames`
(em conjunto com `AssemblyBudget.from_caps`) contabiliza o quadro codificado
completo em relação ao espaço do pacote e à janela de congestionamento. Apenas
bytes de aplicação recém-emitidos consomem crédito de controle de fluxo da
conexão. Um fluxo fechado pode emitir um `FIN` vazio quando seu cabeçalho
couber, mesmo com crédito de dados zero. Novos quadros começam no próximo
deslocamento não enviado, e o cursor retornado seleciona o fluxo após o último
que emitiu um quadro.

## Layout do quadro ACK {#ack-frame-layout}

```
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       ← comprimento do primeiro intervalo
    ACK Range (..) ... ,       ← pares (gap, range_length)
    [ECN Counts (..)],         ← três varints quando Type = 0x03
}
```

Os intervalos são armazenados em ordem decrescente de PN. A lacuna entre o
intervalo `i` e o intervalo `i + 1` satisfaz
`prev.smallest = curr.largest + gap + 2` (§19.3.1). O sufixo `ECN Counts` está
presente se e somente se Type = `0x03` e carrega três varints para os
contadores ECT(0), ECT(1) e CE.

`AckRanges` (`core.net.quic.ack_ranges`) envolve `List<AckRange>` de modo que
toda chamada a `insert_pn` preserva intervalos não sobrepostos, estritamente
decrescentes e com lacuna ≥ 2 (verificados em tempo de execução via
`is_valid()`, com a ordenação por pares, o caso unitário e as etapas de
coalescência adjacente verificados formalmente por `verum verify` em
`v3_ackranges_theorem.vr`).

## CONNECTION_CLOSE {#connectionclose}

Dois bytes de tipo distintos codificam erros em nível de transporte versus
nível de aplicação (§19.19 / §19.20):

```
Transport (0x1C):   type(i) | error_code(i) | frame_type(i) | reason_len(i) | reason_bytes
Application (0x1D): type(i) | error_code(i) | reason_len(i) | reason_bytes
```

O campo `frame_type` nas variantes de transporte identifica o quadro de origem
que disparou o erro (`0` = genérico). Nenhuma das variantes solicita ACK
(§13.2.1) — o par NÃO DEVE enviar ACK para um `CONNECTION_CLOSE`.
`core.net.quic.error.TransportErrorCode` cataloga os 17 erros de transporte
registrados (`0x00` a `0x10`) mais `CRYPTO_ERROR_BASE = 0x0100` usado para
repasse de alertas TLS.

## DATAGRAM (RFC 9221) {#datagram-rfc-9221}

Dois bytes de tipo distinguem datagramas sem comprimento de datagramas
prefixados por comprimento:

```
0x30: type | data (consome o restante do pacote)
0x31: type | length(i) | data
```

Use a forma com comprimento (`with_length: true`) quando o datagrama não for o
último quadro do pacote; a forma sem comprimento é mais leve, mas deve ser
terminal. `max_datagram_frame_size` (parâmetro de transporte `0x20`) anuncia o
suporte do par.

## Referências {#references}

Arquivos de referência KAT e de especificação:

- `vcs/specs/L2-standard/net/quic/ack_frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/ack_frame_large_values_kat.vr`
- `vcs/specs/L2-standard/net/quic/crypto_stream_frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/stream_frame_large_varint_kat.vr`
- `vcs/specs/L2-standard/net/quic/flow_control_frames_kat.vr`
- `vcs/specs/L2-standard/net/quic/misc_frames_kat.vr`
- `vcs/specs/L2-standard/net/quic/new_retire_cid_frame_kat.vr`
- `vcs/specs/L2-standard/net/quic/connection_close_datagram_kat.vr`
- `vcs/specs/L2-standard/net/quic/new_token_datagram_surface.vr`
- `vcs/specs/L2-standard/net/quic/varint_kat.vr`
- `vcs/specs/L2-standard/net/quic/varint_examples_errors_kat.vr`
- `vcs/specs/L2-standard/net/quic/frame_type_codepoints.vr`
