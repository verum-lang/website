---
sidebar_position: 2
title: "QUIC 프레임 (RFC 9000 §19)"
description: "core.net.quic.frame의 모든 QUIC 프레임 타입에 대한 바이트 단위 와이어 레이아웃 및 분류."
status: partial
status_detail: "core.net.quic.frame, core.net.quic.ack_ranges 및 core.net.quic.connection_sm.stream_assembler는 엄브렐러 core-tests/net/quic 스위트와 함께 부분적인 인터프리터 적합성 커버리지를 갖추고 있으며, 전체 페이로드 코덱 및 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "0572cceb6dfc0607"
slug: "/ko/docs/stdlib/net/quic/frames"
---

# QUIC 프레임 — RFC 9000 §19 {#quic-frames-rfc-9000-19}

모든 QUIC 패킷은 프레임의 시퀀스를 운반합니다. 프레임 코덱은 `core.net.quic.frame`에
위치하며 24개의 배리언트를 가진 단일 `QuicFrame` 합 타입을 노출합니다. 배리언트 개수가
RFC 타입 코드 개수와 다른 이유는, 일부 와이어 코드가 하나의 배리언트를 공유하고(`AckFrame`은
`0x02`/`0x03`, `StreamFrame`은 `0x08`–`0x0F`, `Datagram`은 `0x30`/`0x31`을 포괄함),
방향성 개념들은 별도의 배리언트로 분리되기 때문입니다(`MaxStreamsBidi`/`MaxStreamsUni`,
`StreamsBlockedBidi`/`StreamsBlockedUni`, `ConnectionCloseTransport`/`ConnectionCloseApplication`).

각 프레임은 다음과 같이 직렬화됩니다:

```text
Type (QUIC varint) || [frame-specific fields]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`, `decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>`,
그리고 `decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>`가
직렬화 및 파싱을 처리합니다. 디코딩 실패 시 `FrameError` (`Truncated`,
`InvalidType(UInt64)`, `InvalidValue(Text)` 또는 `VarintFailure`)를 반환합니다.

## 빠른 시작 {#quick-start}

순수 Verum으로 RFC 9000 `MAX_DATA` 프레임을 왕복 인코딩 및 디코딩합니다:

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

## 프레임 목록 {#frame-catalogue}

| 타입 | 이름 | Ack-eliciting | Probing | 명세 |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `PADDING` | — | 예 | RFC 9000 §19.1 |
| `0x01` | `PING` | 예 | — | RFC 9000 §19.2 |
| `0x02`/`0x03` | `ACK` / `ACK_ECN` | — | — | RFC 9000 §19.3 |
| `0x04` | `RESET_STREAM` | 예 | — | RFC 9000 §19.4 |
| `0x05` | `STOP_SENDING` | 예 | — | RFC 9000 §19.5 |
| `0x06` | `CRYPTO` | 예 | — | RFC 9000 §19.6 |
| `0x07` | `NEW_TOKEN` | 예 | — | RFC 9000 §19.7 |
| `0x08`–`0x0F` | `STREAM` (8가지 플래그 조합) | 예 | — | RFC 9000 §19.8 |
| `0x10` | `MAX_DATA` | 예 | — | RFC 9000 §19.9 |
| `0x11` | `MAX_STREAM_DATA` | 예 | — | RFC 9000 §19.10 |
| `0x12`/`0x13` | `MAX_STREAMS` (양방향/단방향) | 예 | — | RFC 9000 §19.11 |
| `0x14` | `DATA_BLOCKED` | 예 | — | RFC 9000 §19.12 |
| `0x15` | `STREAM_DATA_BLOCKED` | 예 | — | RFC 9000 §19.13 |
| `0x16`/`0x17` | `STREAMS_BLOCKED` (양방향/단방향) | 예 | — | RFC 9000 §19.14 |
| `0x18` | `NEW_CONNECTION_ID` | 예 | 예 | RFC 9000 §19.15 |
| `0x19` | `RETIRE_CONNECTION_ID` | 예 | — | RFC 9000 §19.16 |
| `0x1A` | `PATH_CHALLENGE` | 예 | 예 | RFC 9000 §19.17 |
| `0x1B` | `PATH_RESPONSE` | 예 | 예 | RFC 9000 §19.18 |
| `0x1C` | `CONNECTION_CLOSE` (전송) | — | — | RFC 9000 §19.19 |
| `0x1D` | `CONNECTION_CLOSE` (애플리케이션) | — | — | RFC 9000 §19.19 |
| `0x1E` | `HANDSHAKE_DONE` | 예 | — | RFC 9000 §19.20 |
| `0x30`/`0x31` | `DATAGRAM` (길이 미포함 / 길이 포함) | 예 | — | RFC 9221 |

`QuicFrame`은 세 가지 술어를 노출합니다: `is_ack_eliciting()` (`max_ack_delay` 내에 피어의 ACK 의무를 유발),
`is_probing()` (RFC 9000 §9.1에 따라 검증되지 않은 경로에서 전송 허용),
`is_flow_controlled()` (`StreamFrame`에 대해서만 `true`).

## 가변 길이 정수 인코딩 {#variable-length-integer-encoding}

RFC 9000에서 `(i)`로 표시된 모든 프레임 필드는 QUIC 가변 길이 정수(§16)입니다.
첫 번째 바이트의 상위 2비트가 인코딩된 바이트 너비를 결정합니다:

| 접두사 | 길이 | 값 범위 |
| :---: | :---: | --- |
| `00` | 1바이트 | `0 ..= 63` |
| `01` | 2바이트 | `0 ..= 16,383` |
| `10` | 4바이트 | `0 ..= 2³⁰ − 1` |
| `11` | 8바이트 | `0 ..= 2⁶² − 1` |

코덱은 `core.encoding.varint` (`quic_encode`, `quic_encode_into`, `quic_decode`)에 위치합니다:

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

## `STREAM` 프레임 타입 바이트 {#stream-frame-type-byte}

`STREAM` (§19.8)은 타입 바이트의 하위 비트에 세 개의 플래그 비트를 패킹합니다:

```text
Type = 0b00001OLF where
  O = OFF bit (offset field present)
  L = LEN bit (length field present)
  F = FIN bit (final frame on this stream)
```

`encode_frame`은 항상 `L`을 설정하고(한 패킷 내에서 프레임들을 안전하게 병합할 수 있도록),
`offset > 0`인 경우에만 `O`를 설정하며, `fin`에 따라 `F`를 설정합니다:

| 타입 | 조건 |
| :---: | --- |
| `0x0A` | `offset == 0`, `fin == false` |
| `0x0B` | `offset == 0`, `fin == true` |
| `0x0E` | `offset > 0`, `fin == false` |
| `0x0F` | `offset > 0`, `fin == true` |

와이어 형식 `0x08`, `0x09`, `0x0C`, `0x0D` (`LEN` 해제 — 프레임이 패킷 끝까지 이어짐)는
`decode_frame`에서 허용됩니다.

`core.net.quic.connection_sm.stream_assembler`에서 `assemble_stream_frames`(`AssemblyBudget.from_caps`와
짝을 이룸)는 인코딩된 전체 프레임 크기를 패킷 용량 및 혼잡 윈도우에서 차감하는 반면,
연결 흐름 제어 크레딧에서는 새로 방출된 애플리케이션 바이트만 차감합니다. 닫힌 스트림은
데이터 크레딧이 0이더라도 헤더가 들어갈 수 있으면 빈 `FIN` 프레임을 방출할 수 있습니다.

## `ACK` 프레임 레이아웃 {#ack-frame-layout}

```text
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       // length of first range
    ACK Range (..) ... ,       // (gap, range_length) pairs
    [ECN Counts (..)],         // three varints when Type == 0x03
}
```

범위는 패킷 번호 내림차순으로 정렬되며 `prev.smallest = curr.largest + gap + 2`를
만족합니다(§19.3.1). `AckRanges` (`core.net.quic.ack_ranges`)는 모든 `insert_pn` 호출에
걸쳐 겹치지 않고 엄격하게 감소하며 간격이 2 이상인 구간들을 유지합니다(`is_valid()`로 검사).

## `CONNECTION_CLOSE` {#connectionclose}

두 개의 서로 다른 타입 바이트가 전송 수준 종료와 애플리케이션 수준 종료를 구분합니다(RFC 9000 §19.19):

```text
Transport (0x1C):   type(i) || error_code(i) || frame_type(i) || reason_len(i) || reason_bytes
Application (0x1D): type(i) || error_code(i) || reason_len(i) || reason_bytes
```

두 배리언트 모두 ack-eliciting이 아닙니다(§13.2.1). `core.net.quic.error.TransportErrorCode`는
17개의 등록된 전송 오류 코드(`0x00`부터 `0x10`까지)와 TLS 알림을 전달하기 위한
`CRYPTO_ERROR_BASE = 0x0100`을 정의합니다.

## `DATAGRAM` (RFC 9221) {#datagram-rfc-9221}

```text
0x30: type || data                 (패킷의 나머지 부분 소비)
0x31: type || length(i) || data    (명시적 길이, 병합 안전)
```

피어의 지원 여부는 `max_datagram_frame_size` 전송 매개변수(`0x20`)를 통해 알립니다.

## 함께 보기 {#see-also}

- [`core.net.quic` 개요](/ko/docs/stdlib/net/quic/) — 모듈 맵 및 적합성 상태.
- [QUIC 패킷](/ko/docs/stdlib/net/quic/packets) — 인코딩된 프레임이 래핑되고 보호되는 방식.
- [QUIC 복구](/ko/docs/stdlib/net/quic/recovery) — `AckRanges` 및 ack-eliciting 프레임의 손실 탐지 처리.
