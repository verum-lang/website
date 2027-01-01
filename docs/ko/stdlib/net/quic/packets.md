---
sidebar_position: 3
title: "QUIC 패킷 (RFC 9000 §17)"
description: "긴 헤더 및 짧은 헤더 패킷 레이아웃, 버전 협상, Retry, 패킷 번호 코딩 및 보호된 빌드/수신 파이프라인입니다."
status: partial
status_detail: "패킷 헤더 코덱, 병합(coalescing) 및 TX/RX/Retry 파이프라인은 core-tests/net/quic/packet 및 core-tests/net/quic/connection_sm/{tx, rx, coalesce, retry} 전반에서 부분적인 인터프리터 적합성 커버리지를 갖추고 있습니다. 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "40f566b52b8d963b"
slug: "/ko/docs/stdlib/net/quic/packets"
---

# QUIC 패킷 — RFC 9000 §17 {#quic-packets-rfc-9000-17}

평문 패킷 코덱은 `core.net.quic.packet`에 위치하며 `Packet` 합 타입(`Long(LongPacket)`, `Short(ShortHeader)`, `VersionNegotiation { .. }`)과 함께 `parse_long`, `parse_short`, `encode_packet_number_len`, `decode_packet_number`를 노출합니다(`LongHeader`, `LongBody`, `LongPacket`, `ShortHeader` 및 `Packet.VersionNegotiation`의 모든 필드는 `core.net.quic.packet`에 비공개입니다). AEAD 봉인과 헤더 보호를 결합한 보호된 TX, RX, 병합(coalescing) 및 Retry 파이프라인은 `core.net.quic.connection_sm.{tx, rx, coalesce, retry}`에 위치합니다.

## 빠른 시작 {#quick-start}

```verum
mount core.net.quic.version.{is_supported, is_greased};
mount core.net.quic.packet.{
    Packet, parse_long, encode_packet_number_len, decode_packet_number,
};

fn main() {
    // QUIC v1 지원 여부와 RFC 8701 GREASE 버전 감지를 확인합니다.
    assert(is_supported(0x00000001_u32));
    assert(is_greased(0x0A1A2A3A_u32));

    // largest_acked = 0x0001_0000이 주어졌을 때 패킷 번호 0x0001_0005를 잘라냅니다.
    let (truncated, pn_bytes) = encode_packet_number_len(65541_u64, Maybe.Some(65536_u64));
    let recovered = decode_packet_number(65536_u64, truncated, (pn_bytes as UInt32) * 8_u32);
    assert_eq(recovered, 65541_u64);

    // 평문 Initial 패킷(1바이트 PN, 4바이트 DCID, 빈 SCID/토큰)을 디코딩합니다.
    let raw: [Byte; 17] = [
        0xC0_u8,
        0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8,
        0x04_u8, 0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8,
        0x00_u8, 0x00_u8, 0x04_u8, 0x02_u8,
        0x01_u8, 0x02_u8, 0x03_u8,
    ];
    let packet = parse_long(&raw[..]).unwrap();
    assert(packet is Packet.Long(_));
    print(f"quic packet decode ok: pn={recovered}\n");
}
```

## 긴 헤더 패킷 (§17.2) {#long-header-packets-17-2}

```text
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    // form(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+--------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+--------------------+
| [Initial only]     |
|   Token Length (i) |
|   Token (..)       |
+--------------------+
| Length (i)         |  // PN 바이트 + 페이로드 + 16바이트 AEAD 태그
| Packet Number (1..4) |
| Payload (..)       |
+--------------------+
```

긴 타입 비트 `TT`는 `LongPacketType`을 선택합니다:

| 타입 비트 | 하위 타입 | 첫 번째 바이트 (헤더 보호 제거 후) |
| :---: | --- | --- |
| `00` | `Initial` | `0xC0 \| (pn_len - 1)` |
| `01` | `ZeroRtt` | `0xD0 \| (pn_len - 1)` |
| `10` | `Handshake` | `0xE0 \| (pn_len - 1)` |
| `11` | `Retry` | `0xF0` (패킷 번호 없음) |

RFC 9000 §17.2에 따라 예약 비트 `RR`은 헤더 보호 제거 후 반드시 `0`이어야 합니다(0이 아닌 비트 시 `TransportErrorCode.PROTOCOL_VIOLATION`; HP 제거 후 예약 비트 및 고정 비트 검증은 아직 `packet.vr` / `rx.vr`에서 자동으로 강제되지 않습니다).

### Initial, Handshake 및 0-RTT (§17.2.2–§17.2.4) {#initial-handshake-and-0-rtt-17-2-2-17-2-4}

Initial 패킷은 초기 `CRYPTO` 및 `ACK` 프레임과 선택적 Retry 또는 `NEW_TOKEN` 토큰을 전달합니다. 4바이트 DCID와 빈 토큰을 가진 Initial 패킷의 평문 레이아웃 예제:

```text
0xC0                                       // 첫 번째 바이트, pn_len = 1
0x00 0x00 0x00 0x01                        // VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   // 4바이트 DCID
0x00                                       // 빈 SCID
0x00                                       // 빈 토큰 길이
0x04                                       // Length = 4 (1 PN + 3 페이로드)
0x02                                       // packet_number = 2
0x01 0x02 0x03                             // 페이로드
```

Handshake 및 0-RTT 패킷은 Token 필드만 제외하고 동일한 헤더 레이아웃을 사용하며, 타입 비트와 암호화 키만 다릅니다.

### Retry (§17.2.5) {#retry-17-2-5}

QUIC v1 Retry 패킷은 서버가 선택한 소스 CID, 불투명 Retry 토큰, 그리고 RFC 9001 §5.8 고정 키와 논스로 계산된 16바이트 `AEAD_AES_128_GCM` 무결성 태그(`core.net.quic.crypto.retry`)를 전달합니다:

```text
0xF0..0xFF                                 // 첫 번째 바이트, type = 11 (Retry)
0x00 0x00 0x00 0x01                        // VERSION_1
[DCID length + DCID]
[SCID length + SCID]
[Retry Token (가변)]
[Integrity Tag (16바이트)]
```

서버에서는 `core.net.quic.connection_sm.retry.build_server_retry`를, 클라이언트에서는 `accept_retry`를 사용하십시오. `accept_retry`는 태그를 검증하고 서버의 Retry SCID로부터 새로운 Initial 키를 파생합니다([RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)).

### 버전 협상 (§17.2.1) {#version-negotiation-17-2-1}

`Version == 0x00000000`(`VERSION_NEGOTIATION`)일 때 `parse_long`은 4바이트 지원 버전 목록을 담은 Version Negotiation 패킷을 디코딩합니다. `core.net.quic.version`은 `VERSION_1`(`0x00000001`), `VERSION_2`(`0x6B3343CF`, RFC 9369) 및 `VERSION_NEGOTIATION`(`0x00000000`)을 정의합니다. `is_supported(v)`는 `VERSION_1`을 수락하고, `is_greased(v)`는 `0x?A?A?A?A` 형태의 RFC 8701 GREASE 값과 일치합니다.

## 짧은 헤더 패킷 (§17.3) {#short-header-packets-17-3}

1-RTT 패킷은 와이어에서 DCID 길이를 생략합니다(로컬 CID 길이로부터 이미 알고 있음):

```text
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    // form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len 바이트)     |
| Packet Number (1..4 바이트)           |
| Payload (..)                          |
```

- 비트 7 (`form`) = `0`; 비트 6 (`fixed`) = `1` (GREASE 비트가 협상되지 않는 한 필수).
- 비트 5 (`spin`) = RFC 9000 §17.4 지연 시간 스핀 비트.
- 비트 4–3 (`reserved`) = 헤더 보호 제거 후 반드시 `0`이어야 함.
- 비트 2 (`key_phase`) = RFC 9001 §6 키 순환마다 토글됨.
- 비트 1–0 (`pn_len - 1`) = 1, 2, 3 또는 4 PN 바이트.

헤더 보호는 첫 번째 바이트의 하위 5비트와 PN 바이트를 마스킹하여 `form`, `fixed`, `spin` 비트만 관찰 가능한 상태로 남깁니다.

## 패킷 번호 인코딩 (§17.1) {#packet-number-encoding-17-1}

패킷 번호는 와이어 상에서 1–4바이트로 잘린 62비트 정수입니다. `encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)`는 가장 짧은 모호하지 않은 인코딩을 선택합니다:

```text
range_of_interest = 2 * (pn - largest_acked)
pn_nbits = floor(log2(range_of_interest)) + 1   // RFC 9000 §A.2
pn_len   = (pn_nbits + 7) / 8
```

`decode_packet_number(largest_pn, truncated_pn, pn_nbits)`는 RFC 9000 §A.3에 따라 전체 패킷 번호를 복원합니다.

## 보호된 TX, 병합 및 RX 파이프라인 {#protected-tx-coalescing-and-rx-pipelines}

```text
frames: List<QuicFrame>
  -> 각각에 대해 encode_frame
  -> 평문 헤더 빌드 (첫 번째 바이트, 버전, CID, [토큰], 길이, PN)
  -> AEAD seal(key, nonce = iv XOR pn, aad = header, payload)
  -> sample = wire[pn_offset + 4 .. pn_offset + 20]에서 헤더 보호 마스크 적용
  -> 와이어 데이터그램
```

- **TX (`core.net.quic.connection_sm.tx`)**: `LongPacketInput.new`와 `ShortPacketInput.new`는 CID, 프레임 및 방향성 `QuicSpaceKeys`를 대여한 뒤 `build_long_packet` 또는 `build_short_packet`에 전달합니다. 짧은 페이로드(예: 1바이트 PN + 1바이트 `PING`)는 `encode_frames`에 의해 최소 `4 - pn_len`바이트까지 자동으로 패딩되므로 `PADDING`을 수동으로 추가하지 않아도 16바이트 헤더 보호 샘플을 확보할 수 있습니다. `2⁶²` 이상의 패킷 번호는 `TxError.InvalidPacketNumber`로 실패하며, `LongPacketType.Retry`를 전달하면 `TxError.InvalidLongPacketType`을 반환합니다.
- **병합 (`core.net.quic.connection_sm.coalesce`)**: `CoalescedPacket.{initial, zero_rtt, handshake, one_rtt}` 항목을 `CoalescePlan.new(version, dcid, scid, packets, pad_to)`에 전달하고 `assemble(&plan)`을 호출하십시오. 짧은 헤더 패킷은 최대 하나만 나타날 수 있으며 반드시 마지막에만 위치해야 합니다(`CoalesceError.MultipleShortHeaders` / `CoalesceError.ShortHeaderNotLast`). `pad_to`는 마지막 패킷의 인증된 페이로드 내부에 `PADDING`을 추가하여 최대 `MAX_PLPMTU`까지의 최소 데이터그램 길이를 설정합니다(0이 아닌 `pad_to`를 가진 빈 플랜은 `CoalesceError.InvalidDatagramSize`를 반환합니다).
- **RX (`core.net.quic.connection_sm.rx`)**: `parse_long_packet`과 `parse_short_packet`은 `Result<InboundPacket, RxError>`를 반환합니다. `InboundPacket.consumed()`는 모든 배리언트에 걸쳐 소비된 와이어 바이트 수를 보고하며, `InboundLongPacket`과 `InboundShortPacket`은 `packet_number()`와 `payload()`를 노출합니다. 태그 검증 실패는 `RxError.AeadFailure`를 반환합니다.

## 함께 보기 {#see-also}

- [`core.net.quic` 개요](/ko/docs/stdlib/net/quic/) — 모듈 맵 및 적합성 상태.
- [QUIC 프레임](/ko/docs/stdlib/net/quic/frames) — 페이로드 프레임 인코딩.
- [QUIC 암호화](/ko/docs/stdlib/net/quic/crypto) — AEAD 키, 헤더 보호 및 Retry 태그.
