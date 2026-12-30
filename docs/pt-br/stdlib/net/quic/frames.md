---
sidebar_position: 2
title: "Quadros QUIC (RFC 9000 §19)"
description: "Layout exato em bytes na transmissão e classificação de cada tipo de quadro QUIC em core.net.quic.frame."
status: partial
status_detail: "core.net.quic.frame, core.net.quic.ack_ranges e core.net.quic.connection_sm.stream_assembler possuem cobertura parcial de conformidade no interpretador junto à suíte guarda-chuva core-tests/net/quic; o codec completo de payload e a paridade com AOT nativo permanecem acompanhados separadamente."
locale: "pt-br"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "0572cceb6dfc0607"
slug: "/pt-br/docs/stdlib/net/quic/frames"
---

# Quadros QUIC — RFC 9000 §19 {#quic-frames-rfc-9000-19}

Todo pacote QUIC transporta uma sequência de quadros. O codec de quadros reside em `core.net.quic.frame` e expõe um único tipo soma `QuicFrame` com 24 variantes. A contagem de variantes difere da contagem de códigos de tipo da RFC porque vários códigos de transmissão compartilham uma variante (`AckFrame` cobre `0x02`/`0x03`, `StreamFrame` cobre `0x08`–`0x0F`, `Datagram` cobre `0x30`/`0x31`), enquanto conceitos direcionais se dividem em variantes distintas (`MaxStreamsBidi`/`MaxStreamsUni`, `StreamsBlockedBidi`/`StreamsBlockedUni`, `ConnectionCloseTransport`/`ConnectionCloseApplication`).

Cada quadro é serializado como:

```text
Type (QUIC varint) || [frame-specific fields]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`, `decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>` e `decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>` lidam com serialização e análise. Falhas de decodificação retornam `FrameError` (`Truncated`, `InvalidType(UInt64)`, `InvalidValue(Text)` ou `VarintFailure`).

## Início rápido {#quick-start}

Codifique e decodifique um quadro `MAX_DATA` da RFC 9000 em ida e volta em Verum puro:

```verum
mount core.net.quic.frame.{QuicFrame, encode_frame, decode_frame};

fn main() {
    let f = QuicFrame.MaxData(1_048_576_u64);
    let mut wire: List<Byte> = [];
    encode_frame(&f, &mut wire);
    let (decoded, next_pos) = decode_frame(wire.as_slice(), 0).unwrap();
    assert_eq(next_pos, wire.len());
    match decoded {
        QuicFrame.MaxData(limit) => assert_eq(limit, 1_048_576_u64),
        _ => panic("expected MaxData frame"),
    }
    print(f"quic frame ok: {wire.len()} bytes\n");
}
```

## Catálogo de quadros {#frame-catalogue}

| Tipo | Nome | Solicita ACK | Sondagem | Especificação |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `PADDING` | — | Sim | RFC 9000 §19.1 |
| `0x01` | `PING` | Sim | — | RFC 9000 §19.2 |
| `0x02`/`0x03` | `ACK` / `ACK_ECN` | — | — | RFC 9000 §19.3 |
| `0x04` | `RESET_STREAM` | Sim | — | RFC 9000 §19.4 |
| `0x05` | `STOP_SENDING` | Sim | — | RFC 9000 §19.5 |
| `0x06` | `CRYPTO` | Sim | — | RFC 9000 §19.6 |
| `0x07` | `NEW_TOKEN` | Sim | — | RFC 9000 §19.7 |
| `0x08`–`0x0F` | `STREAM` (8 combinações de flags) | Sim | — | RFC 9000 §19.8 |
| `0x10` | `MAX_DATA` | Sim | — | RFC 9000 §19.9 |
| `0x11` | `MAX_STREAM_DATA` | Sim | — | RFC 9000 §19.10 |
| `0x12`/`0x13` | `MAX_STREAMS` (bidi/uni) | Sim | — | RFC 9000 §19.11 |
| `0x14` | `DATA_BLOCKED` | Sim | — | RFC 9000 §19.12 |
| `0x15` | `STREAM_DATA_BLOCKED` | Sim | — | RFC 9000 §19.13 |
| `0x16`/`0x17` | `STREAMS_BLOCKED` (bidi/uni) | Sim | — | RFC 9000 §19.14 |
| `0x18` | `NEW_CONNECTION_ID` | Sim | Sim | RFC 9000 §19.15 |
| `0x19` | `RETIRE_CONNECTION_ID` | Sim | — | RFC 9000 §19.16 |
| `0x1A` | `PATH_CHALLENGE` | Sim | Sim | RFC 9000 §19.17 |
| `0x1B` | `PATH_RESPONSE` | Sim | Sim | RFC 9000 §19.18 |
| `0x1C` | `CONNECTION_CLOSE` (transporte) | — | — | RFC 9000 §19.19 |
| `0x1D` | `CONNECTION_CLOSE` (aplicação) | — | — | RFC 9000 §19.19 |
| `0x1E` | `HANDSHAKE_DONE` | Sim | — | RFC 9000 §19.20 |
| `0x30`/`0x31` | `DATAGRAM` (sem comp. / com comp.) | Sim | — | RFC 9221 |

`QuicFrame` expõe três predicados: `is_ack_eliciting()` (impõe obrigação de ACK do par dentro de `max_ack_delay`), `is_probing()` (permite transmissão em caminhos não validados conforme a RFC 9000 §9.1) e `is_flow_controlled()` (`true` apenas para `StreamFrame`).

## Codificação de inteiros de comprimento variável {#variable-length-integer-encoding}

Todo campo de quadro marcado com `(i)` na RFC 9000 é um inteiro de comprimento variável QUIC (§16). Os dois bits superiores do primeiro byte selecionam a largura em bytes codificada:

| Prefixo | Comprimento | Faixa de valores |
| :---: | :---: | --- |
| `00` | 1 byte | `0 ..= 63` |
| `01` | 2 bytes | `0 ..= 16,383` |
| `10` | 4 bytes | `0 ..= 2³⁰ − 1` |
| `11` | 8 bytes | `0 ..= 2⁶² − 1` |

O codec reside em `core.encoding.varint` (`quic_encode`, `quic_encode_into`, `quic_decode`):

```verum
mount core.collections.List;
mount core.encoding.varint.{quic_decode};

fn decode_rfc9000_varints() {
    // RFC 9000 §A.1: 0x25 -> 37
    let b1: List<Byte> = [0x25_u8];
    let (v1, _) = quic_decode(b1.as_slice(), 0).unwrap();
    assert_eq(v1, 37_u64);

    // 0x7b 0xbd -> 15_293
    let b2: List<Byte> = [0x7B_u8, 0xBD_u8];
    let (v2, _) = quic_decode(b2.as_slice(), 0).unwrap();
    assert_eq(v2, 15_293_u64);

    // 0xc2 0x19 0x7c 0x5e 0xff 0x14 0xe8 0x8c -> 151_288_809_941_952_652
    let b8: List<Byte> = [
        0xC2_u8, 0x19_u8, 0x7C_u8, 0x5E_u8,
        0xFF_u8, 0x14_u8, 0xE8_u8, 0x8C_u8,
    ];
    let (v8, _) = quic_decode(b8.as_slice(), 0).unwrap();
    assert_eq(v8, 151_288_809_941_952_652_u64);
}
```

## Byte de tipo do quadro `STREAM` {#stream-frame-type-byte}

`STREAM` (§19.8) empacota três bits de flag nos bits inferiores do byte de tipo:

```text
Type = 0b00001OLF where
  O = OFF bit (offset field present)
  L = LEN bit (length field present)
  F = FIN bit (final frame on this stream)
```

`encode_frame` sempre define `L` (para que quadros possam ser coalescidos com segurança em um pacote), define `O` se e somente se `offset > 0` e define `F` conforme `fin`:

| Tipo | Condição |
| :---: | --- |
| `0x0A` | `offset == 0`, `fin == false` |
| `0x0B` | `offset == 0`, `fin == true` |
| `0x0E` | `offset > 0`, `fin == false` |
| `0x0F` | `offset > 0`, `fin == true` |

As formas de transmissão `0x08`, `0x09`, `0x0C` e `0x0D` (`LEN` zerado — o quadro estende-se até o final do pacote) são aceitas por `decode_frame`.

Em `core.net.quic.connection_sm.stream_assembler`, `assemble_stream_frames` (pareado com `AssemblyBudget.from_caps`) debita o tamanho total do quadro codificado da capacidade do pacote e da janela de congestionamento, enquanto debita apenas os bytes de aplicação recém-emitidos do crédito de controle de fluxo da conexão. Um stream fechado pode emitir um quadro `FIN` vazio quando seu cabeçalho couber, mesmo com crédito de dados zero.

## Layout do quadro `ACK` {#ack-frame-layout}

```text
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       // comprimento do primeiro intervalo
    ACK Range (..) ... ,       // pares (gap, range_length)
    [ECN Counts (..)],         // três varints quando Type == 0x03
}
```

Os intervalos são ordenados em ordem decrescente de número de pacote com `prev.smallest = curr.largest + gap + 2` (§19.3.1). `AckRanges` (`core.net.quic.ack_ranges`) mantém intervalos disjuntos e estritamente decrescentes com gap ≥ 2 em cada chamada `insert_pn` (verificado via `is_valid()`).

## `CONNECTION_CLOSE` {#connectionclose}

Dois bytes de tipo distintos distinguem fechamentos em nível de transporte e em nível de aplicação (RFC 9000 §19.19):

```text
Transport (0x1C):   type(i) || error_code(i) || frame_type(i) || reason_len(i) || reason_bytes
Application (0x1D): type(i) || error_code(i) || reason_len(i) || reason_bytes
```

Nenhuma variante solicita ACK (§13.2.1). `core.net.quic.error.TransportErrorCode` define os 17 códigos de erro de transporte registrados (`0x00` a `0x10`) além de `CRYPTO_ERROR_BASE = 0x0100` para repassar alertas TLS.

## `DATAGRAM` (RFC 9221) {#datagram-rfc-9221}

```text
0x30: type || data                 (consome o restante do pacote)
0x31: type || length(i) || data    (comprimento explícito, seguro para coalescer)
```

O suporte do par é anunciado por meio do parâmetro de transporte `max_datagram_frame_size` (`0x20`).

## Veja também {#see-also}

- [Visão geral de `core.net.quic`](/pt-br/docs/stdlib/net/quic/) — mapa de módulos e status de conformidade.
- [Pacotes QUIC](/pt-br/docs/stdlib/net/quic/packets) — como quadros codificados são encapsulados e protegidos.
- [Recuperação QUIC](/pt-br/docs/stdlib/net/quic/recovery) — `AckRanges` e tratamento de detecção de perdas para quadros que solicitam ACK.
