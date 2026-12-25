---
sidebar_position: 5
title: "QUIC 전송 매개변수 (RFC 9000 §18)"
description: "와이어 레이아웃, 전체 매개변수 목록, V9 경계 정리 및 인코딩/디코딩 규칙."
locale: "ko"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "811f0058c02de8df"
slug: "/ko/docs/stdlib/net/quic/transport-params"
---

# QUIC 전송 매개변수 — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

전송 매개변수는 TLS 1.3 `quic_transport_parameters` 확장(ID 57) 내부에서
교환됩니다. 각 매개변수의 구조는 다음과 같습니다:

```
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     ← 값의 바이트 길이
    Parameter Value (..),
}
```

스칼라 매개변수는 값 영역 안에 QUIC 가변 길이 정수(varint)로 값을 인코딩하고,
플래그 매개변수는 길이가 0인 값을 가지며, 복합 매개변수(`preferred_address`)는
하위 구조체를 담습니다.

새 연결은 로컬 수신 제한을 즉시 적용합니다. 원격 송신 크레딧은 0에서 시작합니다.
피어의 전송 매개변수를 인증한 후 `QuicConnectionSm<Handshaking>`에서
`install_peer_parameters(params)`를 호출하여 피어의 초기 바이트 및 스트림 제한을
설치합니다. 이 메서드는 `Result<(), QuicError>`를 반환하며, 중복 호출이나 경계
검사에 실패한 매개변수 집합을 거부합니다.

## 매개변수 목록 {#parameter-catalogue}

| ID | 이름 | 타입 | 기본값 | 전달자 |
|----:|------|------|--------|--------|
| 0x00 | `original_destination_connection_id` | CID (≤ 20 bytes) | 없음 | 서버 전용 |
| 0x01 | `max_idle_timeout` | varint ms | 0 (비활성) | 양쪽 모두 |
| 0x02 | `stateless_reset_token` | 16 bytes | 없음 | 서버 전용 |
| 0x03 | `max_udp_payload_size` | varint | 65527 | 양쪽 모두 (≥ 1200) |
| 0x04 | `initial_max_data` | varint | 0 | 양쪽 모두 |
| 0x05 | `initial_max_stream_data_bidi_local` | varint | 0 | 양쪽 모두 |
| 0x06 | `initial_max_stream_data_bidi_remote` | varint | 0 | 양쪽 모두 |
| 0x07 | `initial_max_stream_data_uni` | varint | 0 | 양쪽 모두 |
| 0x08 | `initial_max_streams_bidi` | varint | 0 | 양쪽 모두 (≤ 2⁶⁰) |
| 0x09 | `initial_max_streams_uni` | varint | 0 | 양쪽 모두 (≤ 2⁶⁰) |
| 0x0A | `ack_delay_exponent` | varint u8 | 3 | 양쪽 모두 (≤ 20) |
| 0x0B | `max_ack_delay` | varint ms | 25 | 양쪽 모두 (< 16384) |
| 0x0C | `disable_active_migration` | flag | 없음 | 양쪽 모두 |
| 0x0D | `preferred_address` | struct | 없음 | 서버 전용 |
| 0x0E | `active_connection_id_limit` | varint | 2 | 양쪽 모두 (≥ 2) |
| 0x0F | `initial_source_connection_id` | CID | 필수 | 양쪽 모두 |
| 0x10 | `retry_source_connection_id` | CID | 없음 | Retry 이후 서버 전용 |
| 0x20 | `max_datagram_frame_size` | varint | 없음 | 양쪽 모두 (RFC 9221) |
| 0x2AB2 | `grease_quic_bit` | flag | 없음 | 양쪽 모두 (RFC 9287) |

해당 타입은 `core.net.quic.transport_params.TransportParams`입니다:

```verum
public type TransportParams is {
    original_destination_connection_id: Maybe<ConnectionId>,
    max_idle_timeout_ms:                 UInt64,
    stateless_reset_token:               Maybe<[Byte; 16]>,
    max_udp_payload_size:                UInt64,
    initial_max_data:                    UInt64,
    initial_max_stream_data_bidi_local:  UInt64,
    initial_max_stream_data_bidi_remote: UInt64,
    initial_max_stream_data_uni:         UInt64,
    initial_max_streams_bidi:            UInt64,
    initial_max_streams_uni:             UInt64,
    ack_delay_exponent:                  UInt8,
    max_ack_delay_ms:                    UInt64,
    disable_active_migration:            Bool,
    preferred_address:                   Maybe<PreferredAddress>,
    active_connection_id_limit:          UInt64,
    initial_source_connection_id:        Maybe<ConnectionId>,
    retry_source_connection_id:          Maybe<ConnectionId>,
    max_datagram_frame_size:             Maybe<UInt64>,
    grease_quic_bit:                     Bool,
};
```

`TransportParams.defaults()`는 RFC 9000 §18.2 기본값을 반환합니다. 레코드
필드는 `core.net.quic` 범위로 제한되어 있으며, 외부 호출자는 `defaults()`,
`client_defaults()`, `server_defaults()` 또는 `decode(...)`를 통해 값을
생성합니다.

## 경계 정리 (V9) {#bounds-theorem-v9}

`core.net.quic.transport_params.TransportParams.bounds_ok()`는 모든 유효한
매개변수 집합이 반드시 충족해야 하는 §18.2 제약을 적용합니다:

```
initial_max_streams_bidi     ≤ 2^60    (MAX_STREAMS_LIMIT)
initial_max_streams_uni      ≤ 2^60
ack_delay_exponent           ≤ 20      (MAX_ACK_DELAY_EXPONENT)
max_ack_delay                < 16384 ms
active_connection_id_limit   ≥ 2       (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size         ≥ 1200    (MIN_MAX_UDP_PAYLOAD_SIZE)
```

공개 디코더는 `TransportParams`를 반환하기 전에 이러한 경계를 검사합니다.
허용되는 최대 확인 응답 지연(acknowledgment delay)은 16383밀리초입니다.

디코딩은 알 수 없는 ID를 포함한 중복 매개변수 ID를 거부합니다. 단일 알 수
없는 매개변수는 건너뜁니다. 선언된 길이가 사용 가능한 바이트 수를 초과하면
디코딩은 `TpError.Truncated`를 반환합니다. 잘못된 varint는
`TpError.VarintFailure`를 반환하고, 잘못된 고정 길이 또는 플래그 길이(또는
varint 값 내부의 후행 바이트)는 `TpError.InvalidLength`를 반환하며, 유효하지
않은 수치나 중복 ID는 `TpError.InvalidValue`를 반환합니다.

## 와이어 인코딩 {#wire-encoding}

각 스칼라 매개변수는 id, length, value의 세 중첩 varint로 구성됩니다.
`max_idle_timeout=0 ms`, `max_udp_payload_size=1200 B`, `initial_max_data=5`를
가진 최소 서버 매개변수 블록의 바이트 단위 예시는 다음과 같습니다:

```
0x01 0x01 0x00                ← max_idle_timeout = 0
0x03 0x02 0x44 0xB0           ← max_udp_payload_size = 1200
0x04 0x01 0x05                ← initial_max_data = 5
```

1200바이트의 `max_udp_payload_size`는 2바이트 varint로 확장됩니다: 상위 2비트
`01`(14비트 접두사) + 14비트 값 0x4B0 → 와이어 바이트 `0x44 0xB0`(0x4000 |
0x04B0).

빈 본문 매개변수(`disable_active_migration`, `grease_quic_bit`)는 `[id_varint,
0x00]`을 출력합니다:

```
0x0C 0x00                     ← disable_active_migration 존재
0x6A 0xB2 0x00                ← grease_quic_bit (id 0x2AB2 → 2바이트 varint)
```

그리스(grease) 처리된 `grease_quic_bit` ID(0x2AB2)는 2바이트 QUIC varint로
인코딩됩니다: 상위 2비트 `01`(14비트 접두사)과 값 0x2AB2의 조합 → 와이어
바이트 `0x6A 0xB2`. [`transport_params_encode_kat`](#references) 및
[`rfc9000_transport_params_roundtrip`](#references)를 참고하십시오.

## 선호 주소 {#preferred-address}

마이그레이션 힌트를 전달하는 서버 전용 매개변수 0x0D입니다:

```
PreferredAddress {
    ipv4_addr: [Byte; 4],
    ipv4_port: UInt16,
    ipv6_addr: [Byte; 16],
    ipv6_port: UInt16,
    connection_id: ConnectionId,            ← 길이 바이트 + CID 바이트
    stateless_reset_token: [Byte; 16],
}
```

IPv4 또는 IPv6 중 하나가 모두 0이면 "제공되지 않음"을 의미합니다. CID 길이는
단일 바이트이며 그 뒤에 CID 바이트가 이어집니다.
[`preferred_address_roundtrip`](#references)를 참고하십시오.

## API {#api}

`TransportParams.defaults()`는 생략된 매개변수에 대한 RFC 기본값을 생성합니다.
`TransportParams.client_defaults()`와 `TransportParams.server_defaults()`는
연결 및 스트림별 윈도우를 포함하여 엔드포인트 빌더가 사용하는 로컬 알림 값을
생성합니다. `encode(params: &TransportParams, out: &mut List<Byte>)`는 두
프로필 중 하나 또는 옵션의 `transport_params()` 메서드가 반환하는 대여(borrow)를
받습니다. `decode(buf: &[Byte])`는 `Result<TransportParams, TpError>`를 반환합니다.

```verum
mount core.collections.list.{List};
mount core.net.quic.api.{QuicClientOptions};
mount core.net.quic.transport_params.{encode, decode};

fn main() {
    let opts = QuicClientOptions.default();
    let mut wire: List<Byte> = [];
    encode(opts.transport_params(), &mut wire);
    let parsed = decode(wire.as_slice()).unwrap();
    assert(parsed.bounds_ok());
}
```

## 참고 자료 {#references}

- `vcs/specs/L2-standard/net/quic/transport_params_defaults.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_bounds.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_optionals_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/rfc9000_transport_params_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/preferred_address_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr`
