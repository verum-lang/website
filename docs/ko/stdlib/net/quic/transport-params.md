---
sidebar_position: 5
title: "QUIC 전송 매개변수 (RFC 9000 §18)"
description: "와이어 레이아웃, 전체 RFC 9000 전송 매개변수 카탈로그, 경계 검증 및 인코딩/디코딩 API."
status: partial
status_detail: "core.net.quic.transport_params의 전송 매개변수 인코딩, 디코딩 및 RFC 9000 §18.2 경계 검사는 core-tests/net/quic/transport_params에서 부분적인 인터프리터 적합성 커버리지를 갖추고 있습니다. 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "49cce540e516fc05"
slug: "/ko/docs/stdlib/net/quic/transport-params"
---

# QUIC 전송 매개변수 — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

전송 매개변수는 TLS 1.3 `quic_transport_parameters` 확장(ID `57`) 내부에서
교환됩니다. 각 매개변수는 `(id, length, value)` 세 쌍으로 인코딩됩니다:

```text
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     // value의 바이트 길이
    Parameter Value (..),
}
```

스칼라 매개변수는 값 영역 내부에 QUIC varint를 담고, 플래그 매개변수는
길이가 0인 값을 담으며, `preferred_address`는 복합 바이너리 레코드를 담습니다.

연결은 로컬 수신 제한을 즉시 적용하는 반면 원격 송신 크레딧은 0에서 시작합니다.
피어의 전송 매개변수를 인증한 후 `QuicConnectionSm<Handshake>`에서
`install_peer_parameters(params)`를 호출하여 초기 바이트 및 스트림 제한을
설치하십시오. 중복 호출이나 유효하지 않은 경계는 `Result.Err(QuicError)`를
반환합니다.

## 빠른 시작 {#quick-start}

RFC 9000 클라이언트 기본 전송 매개변수를 검증하고 와이어 인코딩 및 디코딩으로 왕복 변환합니다:

```verum
mount core.net.quic.transport_params.{TransportParams, encode, decode};

fn main() {
    let params = TransportParams.client_defaults();
    assert(params.bounds_ok());
    let mut wire: List<Byte> = [];
    encode(&params, &mut wire);
    let decoded = decode(wire.as_slice()).unwrap();
    assert(decoded.bounds_ok());
    print(f"quic transport_params ok: {wire.len()} bytes\n");
}
```

## 매개변수 카탈로그 {#parameter-catalogue}

| ID | 이름 | 와이어 타입 | 기본값 | 전달자 |
| ---: | --- | --- | --- | --- |
| `0x00` | `original_destination_connection_id` | CID (≤ 20 B) | 부재 | 서버 전용 |
| `0x01` | `max_idle_timeout` | varint ms | `0` (비활성화) | 양측 |
| `0x02` | `stateless_reset_token` | 16바이트 | 부재 | 서버 전용 |
| `0x03` | `max_udp_payload_size` | varint | `65527` | 양측 (≥ `1200`) |
| `0x04` | `initial_max_data` | varint | `0` | 양측 |
| `0x05` | `initial_max_stream_data_bidi_local` | varint | `0` | 양측 |
| `0x06` | `initial_max_stream_data_bidi_remote` | varint | `0` | 양측 |
| `0x07` | `initial_max_stream_data_uni` | varint | `0` | 양측 |
| `0x08` | `initial_max_streams_bidi` | varint | `0` | 양측 (≤ `2⁶⁰`) |
| `0x09` | `initial_max_streams_uni` | varint | `0` | 양측 (≤ `2⁶⁰`) |
| `0x0A` | `ack_delay_exponent` | varint `UInt8` | `3` | 양측 (≤ `20`) |
| `0x0B` | `max_ack_delay` | varint ms | `25` | 양측 (`< 16384`) |
| `0x0C` | `disable_active_migration` | 플래그 | 부재 | 양측 |
| `0x0D` | `preferred_address` | 복합 레코드 | 부재 | 서버 전용 |
| `0x0E` | `active_connection_id_limit` | varint | `2` | 양측 (≥ `2`) |
| `0x0F` | `initial_source_connection_id` | CID | 필수 | 양측 |
| `0x10` | `retry_source_connection_id` | CID | 부재 | Retry 이후 서버 전용 |
| `0x20` | `max_datagram_frame_size` | varint | 부재 | 양측 (RFC 9221) |
| `0x2AB2` | `grease_quic_bit` | 플래그 | 부재 | 양측 (RFC 9287) |

```verum
public type TransportParams is {
    pub(in core.net.quic) original_destination_connection_id: Maybe<ConnectionId>,
    pub(in core.net.quic) max_idle_timeout_ms:                 UInt64,
    pub(in core.net.quic) stateless_reset_token:               Maybe<[Byte; 16]>,
    pub(in core.net.quic) max_udp_payload_size:                UInt64,
    pub(in core.net.quic) initial_max_data:                    UInt64,
    pub(in core.net.quic) initial_max_stream_data_bidi_local:  UInt64,
    pub(in core.net.quic) initial_max_stream_data_bidi_remote: UInt64,
    pub(in core.net.quic) initial_max_stream_data_uni:         UInt64,
    pub(in core.net.quic) initial_max_streams_bidi:            UInt64,
    pub(in core.net.quic) initial_max_streams_uni:             UInt64,
    pub(in core.net.quic) ack_delay_exponent:                  UInt8,
    pub(in core.net.quic) max_ack_delay_ms:                    UInt64,
    pub(in core.net.quic) disable_active_migration:            Bool,
    pub(in core.net.quic) preferred_address:                   Maybe<PreferredAddress>,
    pub(in core.net.quic) active_connection_id_limit:          UInt64,
    pub(in core.net.quic) initial_source_connection_id:        Maybe<ConnectionId>,
    pub(in core.net.quic) retry_source_connection_id:          Maybe<ConnectionId>,
    pub(in core.net.quic) max_datagram_frame_size:             Maybe<UInt64>,
    pub(in core.net.quic) grease_quic_bit:                     Bool,
};
```

필드는 `core.net.quic` 스코프에 속합니다. 외부 호출자는 `defaults()`,
`client_defaults()`, `server_defaults()`, 또는 `decode(...)`를 통해 인스턴스를
생성합니다.

## RFC 9000 §18.2 경계 검증 {#rfc-9000-18-2-bounds-validation}

`TransportParams.bounds_ok(&self) -> Bool`은 모든 규범적 제한을 검증합니다:

```text
initial_max_streams_bidi   <= 2^60   (MAX_STREAMS_LIMIT)
initial_max_streams_uni    <= 2^60
ack_delay_exponent         <= 20     (MAX_ACK_DELAY_EXPONENT)
max_ack_delay_ms           <  16384  (최대 허용 값: 16383 ms)
active_connection_id_limit >= 2      (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size       >= 1200   (MIN_MAX_UDP_PAYLOAD_SIZE)
```

`decode`는 `Result.Ok(params)`를 반환하기 전에 `bounds_ok()`를 확인하고
엄격한 와이어 위생을 강제합니다:

- 중복된 매개변수 ID(알 수 없는 ID 포함)는 `TpError.InvalidValue`로 거부되며, 알 수 없는 ID가 한 번 나타나는 경우는 RFC 9000 §18.1에 따라 무시됩니다.
- 버퍼 끝을 넘어서는 선언된 길이는 `TpError.Truncated`를 반환합니다.
- 잘못된 형식의 varint는 `TpError.VarintFailure`를 반환하며, varint 값 내부에 유효하지 않은 고정/플래그 길이나 후행 바이트가 있는 경우 `TpError.InvalidLength`를 반환합니다.

## 와이어 인코딩 예제 {#wire-encoding-examples}

스칼라 매개변수는 세 개의 varint(`id`, `length`, `value`)로 인코딩됩니다:

```text
0x01 0x01 0x00           // max_idle_timeout = 0
0x03 0x02 0x44 0xB0      // max_udp_payload_size = 1200 (0x4000 | 0x04B0)
0x04 0x01 0x05           // initial_max_data = 5
```

플래그 매개변수는 0 길이 바이트로 인코딩됩니다:

```text
0x0C 0x00                // disable_active_migration
0x6A 0xB2 0x00           // grease_quic_bit (2바이트 varint로 표현된 ID 0x2AB2)
```

### `PreferredAddress` (`0x0D`) {#preferredaddress-0x0d}

```verum
public type PreferredAddress is {
    ipv4_addr: [Byte; 4],
    ipv4_port: UInt16,
    ipv6_addr: [Byte; 16],
    ipv6_port: UInt16,
    connection_id: ConnectionId,
    stateless_reset_token: [Byte; 16],
};
```

모두 0인 IPv4 또는 IPv6 주소는 해당 주소 패밀리가 제공되지 않음을 나타냅니다.

## 인코딩 / 디코딩 예제 {#encode-decode-example}

```verum
mount core.collections.list.{List};
mount core.net.quic.api.{QuicClientOptions};
mount core.net.quic.transport_params.{encode, decode, TpError};

fn roundtrip_params() -> Result<(), TpError> {
    let opts = QuicClientOptions.default();
    let mut wire: List<Byte> = [];
    encode(opts.transport_params(), &mut wire);
    let parsed = decode(wire.as_slice())?;
    assert(parsed.bounds_ok());
    Result.Ok(())
}
```

## 함께 보기 {#see-also}

- [`core.net.quic` 개요](/ko/docs/stdlib/net/quic/) — 모듈 맵 및 상태.
- [TLS 1.3 확장](/ko/docs/stdlib/net/tls/extensions) — 인코딩된 전송 매개변수를 운반하는 확장 ID `57`.
