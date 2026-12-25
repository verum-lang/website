---
sidebar_position: 2
title: "QUIC 프레임 (RFC 9000 §19)"
description: "core.net.quic.frame의 모든 QUIC 프레임 타입에 대한 바이트 단위 와이어 레이아웃 및 분류."
locale: "ko"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "52b2e5475d33ba7b"
slug: "/ko/docs/stdlib/net/quic/frames"
---

# QUIC 프레임 — RFC 9000 §19 {#quic-frames-rfc-9000-19}

모든 QUIC 패킷은 프레임의 시퀀스를 운반합니다. 프레임 계층은
`core.net.quic.frame` (`core/net/quic/frame.vr`)에 위치하며, 24개의 배리언트를
가진 단일 `QuicFrame` 합 타입을 노출합니다. 배리언트 개수가 RFC 타입 코드 개수와
다른 이유는, 일부 와이어 코드가 하나의 배리언트를 공유하고(`AckFrame`은
`0x02`/`0x03`, `StreamFrame`은 `0x08`–`0x0F`, `Datagram`은 `0x30`/`0x31`을
포괄함), 일부 개념은 여러 배리언트로 분할되기 때문입니다(`MaxStreamsBidi` /
`MaxStreamsUni`, `StreamsBlockedBidi` / `StreamsBlockedUni`,
`ConnectionCloseTransport` / `ConnectionCloseApplication`). 마지막 배리언트는
RFC 9221의 `Datagram`입니다. 각 프레임은 다음과 같이 직렬화됩니다:

```
Type (QUIC varint) || [frame-specific fields]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`,
`decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>` 및
`decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>`가
와이어 직렬화 및 파싱을 처리하며, 디코딩 실패 시 `FrameError`
(`Truncated`, `InvalidType(UInt64)`, `InvalidValue(Text)` 또는
`VarintFailure`)를 보고합니다.

## 프레임 목록 {#frame-catalogue}

| 타입 | 이름 | Ack-eliciting | Probing | 모듈 | KAT |
|-----:|------|:---:|:---:|--------|-----|
| 0x00 | `PADDING` | — | ✓ | §19.1 | [`misc_frames_kat`](#references) |
| 0x01 | `PING` | ✓ | — | §19.2 | [`misc_frames_kat`](#references) |
| 0x02/03 | `ACK` / `ACK_ECN` | — | — | §19.3 | [`ack_frame_encode_kat`](#references), [`ack_frame_large_values_kat`](#references) |
| 0x04 | `RESET_STREAM` | ✓ | — | §19.4 | [`misc_frames_kat`](#references) |
| 0x05 | `STOP_SENDING` | ✓ | — | §19.5 | [`misc_frames_kat`](#references) |
| 0x06 | `CRYPTO` | ✓ | — | §19.6 | [`crypto_stream_frame_encode_kat`](#references) |
| 0x07 | `NEW_TOKEN` | ✓ | — | §19.7 | [`misc_frames_kat`](#references), [`new_token_datagram_surface`](#references) |
| 0x08–0x0F | `STREAM` (8가지 플래그 조합) | ✓ | — | §19.8 | [`crypto_stream_frame_encode_kat`](#references), [`stream_frame_large_varint_kat`](#references) |
| 0x10 | `MAX_DATA` | ✓ | — | §19.9 | [`flow_control_frames_kat`](#references) |
| 0x11 | `MAX_STREAM_DATA` | ✓ | — | §19.10 | [`flow_control_frames_kat`](#references) |
| 0x12/13 | `MAX_STREAMS` (양방향/단방향) | ✓ | — | §19.11 | [`flow_control_frames_kat`](#references) |
| 0x14 | `DATA_BLOCKED` | ✓ | — | §19.12 | [`flow_control_frames_kat`](#references) |
| 0x15 | `STREAM_DATA_BLOCKED` | ✓ | — | §19.13 | [`flow_control_frames_kat`](#references) |
| 0x16/17 | `STREAMS_BLOCKED` (양방향/단방향) | ✓ | — | §19.14 | [`flow_control_frames_kat`](#references) |
| 0x18 | `NEW_CONNECTION_ID` | ✓ | ✓ | §19.15 | [`new_retire_cid_frame_kat`](#references) |
| 0x19 | `RETIRE_CONNECTION_ID` | ✓ | — | §19.16 | [`new_retire_cid_frame_kat`](#references) |
| 0x1A | `PATH_CHALLENGE` | ✓ | ✓ | §19.17 | [`misc_frames_kat`](#references) |
| 0x1B | `PATH_RESPONSE` | ✓ | ✓ | §19.18 | [`misc_frames_kat`](#references) |
| 0x1C | `CONNECTION_CLOSE` (전송) | — | — | §19.19 | [`connection_close_datagram_kat`](#references) |
| 0x1D | `CONNECTION_CLOSE` (애플리케이션) | — | — | §19.20 | [`connection_close_datagram_kat`](#references) |
| 0x1E | `HANDSHAKE_DONE` | ✓ | — | §19.21 | [`misc_frames_kat`](#references) |
| 0x30/31 | `DATAGRAM` (길이 미포함 / 길이 포함) | ✓ | — | RFC 9221 | [`connection_close_datagram_kat`](#references) |

"Ack-eliciting" 열은 피어가 `max_ack_delay` 이내에 ACK를 보내야 하는지 여부를
결정합니다. "Probing"은 아직 검증되지 않은 경로로 전송할 수 있는(MAY) 프레임을
표시합니다(RFC 9000 §9.1). `QuicFrame`은 `core/net/quic/frame.vr`에서 세 개의
공개 술어(predicate)를 노출합니다: `is_ack_eliciting()`, `is_probing()` 및
`is_flow_controlled()` (`StreamFrame`에 대해서만 `true`).

## 가변 길이 정수 인코딩 {#variable-length-integer-encoding}

RFC 9000에서 `(i)`로 표시된 모든 프레임 필드는 QUIC varint(§16)입니다.
첫 번째 바이트의 상위 2비트가 전체 길이를 인코딩합니다:

| 접두사 | 길이 | 값 범위 |
|:------:|:------:|-------------|
| `00` | 1바이트 | 0 ..= 63 |
| `01` | 2바이트 | 0 ..= 16,383 |
| `10` | 4바이트 | 0 ..= 2³⁰ − 1 |
| `11` | 8바이트 | 0 ..= 2⁶² − 1 |

이 프리미티브는 `core.encoding.varint`에 `quic_encode`, `quic_encode_into` 및
`quic_decode`로 정의되어 있습니다. RFC 9000 §A.1의 모든 동작 예제는
[`varint_examples_errors_kat`](#references)에서 다루어집니다:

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

## STREAM 프레임 타입 바이트 {#stream-frame-type-byte}

`STREAM`(§19.8)은 타입 바이트 자체에 세 개의 플래그 비트를 인코딩합니다:

```
Type = 0b00001OLF   where
  O = OFF bit (오프셋 필드 존재)
  L = LEN bit (길이 필드 존재)
  F = FIN bit (이 스트림의 마지막 프레임)
```

`core.net.quic.frame.encode_frame`은 항상 `L`을 설정하고, `offset > 0`일 때만
`O`를 설정하며, 프레임의 `fin` 필드에 따라 `F`를 설정합니다. 그 결과 생성되는
타입 바이트 값은 다음과 같습니다:

| 타입 | 조건 |
|:----:|-----------|
| 0x0A | offset = 0, fin = false |
| 0x0B | offset = 0, fin = true |
| 0x0E | offset > 0, fin = false |
| 0x0F | offset > 0, fin = true |

`0x08`, `0x09`, `0x0C`, `0x0D` 값도 와이어상에서 유효하며(`LEN` 비트가 꺼져 있어
포함하는 패킷으로부터 길이를 추론함) `decode_frame`에서 수락됩니다.
`encode_frame`은 여러 프레임을 하나의 패킷 안에 병합(coalesce)할 수 있도록
`L`이 설정된 형태만 생성합니다.

`core.net.quic.connection_sm.stream_assembler`에서 `assemble_stream_frames`는
(`AssemblyBudget.from_caps`와 함께 사용하여) 패킷 공간과 혼잡 윈도우에 대해
완전히 인코딩된 프레임을 계산합니다. 새로 방출되는 애플리케이션 바이트만 연결
흐름 제어 크레딧을 소비합니다. 닫힌 스트림은 데이터 크레딧이 0이더라도 헤더가
들어갈 수 있으면 빈 `FIN`을 방출할 수 있습니다. 새 프레임은 전송되지 않은 다음
오프셋에서 시작하며, 반환된 커서는 마지막으로 프레임을 방출한 스트림 다음의
스트림을 선택합니다.

## ACK 프레임 레이아웃 {#ack-frame-layout}

```
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       ← 첫 번째 범위의 길이
    ACK Range (..) ... ,       ← (gap, range_length) 쌍
    [ECN Counts (..)],         ← type = 0x03일 때 3개의 varint
}
```

범위는 내림차순 PN 순서로 저장됩니다. 범위 `i`와 범위 `i + 1` 사이의 간격은
`prev.smallest = curr.largest + gap + 2`를 만족합니다(§19.3.1). `ECN Counts`
트레일러는 Type = `0x03`일 때만 존재하며 ECT(0), ECT(1), CE 카운터에 대한 세 개의
varint를 운반합니다.

`AckRanges`(`core.net.quic.ack_ranges`)는 `List<AckRange>`를 감싸서 모든
`insert_pn` 호출이 gap ≥ 2인 비중복, 엄격한 내림차순 구간을 유지하도록
보장합니다(런타임에는 `is_valid()`로 검사하며, 쌍별 순서 지정, 단일 원소 및
인접 병합 단계는 `v3_ackranges_theorem.vr`에서 `verum verify`로 형식 검증됩니다).

## CONNECTION_CLOSE {#connectionclose}

두 개의 서로 다른 타입 바이트가 전송 계층 오류와 애플리케이션 계층 오류를 구분하여
인코딩합니다(§19.19 / §19.20):

```
Transport (0x1C):   type(i) | error_code(i) | frame_type(i) | reason_len(i) | reason_bytes
Application (0x1D): type(i) | error_code(i) | reason_len(i) | reason_bytes
```

전송 배리언트의 `frame_type` 필드는 오류를 유발한 원본 프레임을 식별합니다
(`0` = 일반). 두 배리언트 모두 ack-eliciting이 아닙니다(§13.2.1) — 피어는
`CONNECTION_CLOSE`에 대해 ACK를 보내서는 안 됩니다(MUST NOT).
`core.net.quic.error.TransportErrorCode`는 등록된 17개의 전송 오류(`0x00`부터
`0x10`까지)와 TLS Alert 릴레이에 사용되는 `CRYPTO_ERROR_BASE = 0x0100`을 목록화합니다.

## DATAGRAM (RFC 9221) {#datagram-rfc-9221}

두 개의 타입 바이트가 길이 미포함 데이터그램과 길이 접두사 데이터그램을 구분합니다:

```
0x30: type | data (패킷의 나머지 부분 소비)
0x31: type | length(i) | data
```

데이터그램이 패킷의 마지막 프레임이 아닐 때는 길이 포함 형태(`with_length: true`)를
사용하십시오. 길이 미포함 형태는 더 가볍지만 반드시 마지막 프레임이어야 합니다.
`max_datagram_frame_size`(전송 파라미터 `0x20`)가 피어의 지원 여부를 알립니다.

## 참고 자료 {#references}

참조 KAT 및 명세 파일:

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
