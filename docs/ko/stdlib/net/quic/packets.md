---
sidebar_position: 3
title: "QUIC 패킷 (RFC 9000 §17)"
description: "긴 헤더 및 짧은 헤더 패킷 레이아웃, 버전 협상, Retry 및 파싱/빌드 파이프라인."
locale: "ko"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "edebf42889a2bdb9"
slug: "/ko/docs/stdlib/net/quic/packets"
---

# QUIC 패킷 — RFC 9000 §17 {#quic-packets-rfc-9000-17}

평문 패킷 계층은 `core.net.quic.packet`입니다. 이 모듈은 세 가지 배리언트 —
`Long(LongPacket)`, `Short(ShortHeader)`,
`VersionNegotiation { dcid, scid, versions }` — 를 가진 `Packet` 합 타입과
평문 헤더 및 패킷 번호 코덱(`parse_long`, `parse_short`, `encode_packet_number_len`,
`decode_packet_number`)을 노출합니다. AEAD 봉인과 헤더 보호를 결합하는 보호된
빌드, 수신, 병합(coalescing) 및 Retry 파이프라인은
`core.net.quic.connection_sm.{tx, rx, coalesce, retry}`에 위치합니다.

## 긴 헤더 패킷 (§17.2) {#long-header-packets-17-2}

```
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    ← 첫 번째 바이트: long(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+-------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+-------------------+
| [Initial only]     |
|   Token Length (i) |
|   Token (..)       |
+-------------------+
| Length (i)         |  ← PN 바이트 + 페이로드 + 16바이트 AEAD 태그 포함
| Packet Number (1..4) |
| Payload (..)         |
+-------------------+
```

긴 헤더 타입 비트 `TT`는 하위 타입(`LongPacketType`)을 선택합니다:

| 타입 비트 | 하위 타입 | 첫 번째 바이트 (HP 제거 후) |
|:---------:|---------|----------------------|
| `00` | Initial | `0xC0 \| pn_len−1` |
| `01` | 0-RTT | `0xD0 \| pn_len−1` |
| `10` | Handshake | `0xE0 \| pn_len−1` |
| `11` | Retry | `0xF0` (PN 없음) |

예약 비트 `RR`은 헤더 보호 제거 후 반드시 0이어야 합니다(MUST). 1로 설정되어 있으면
수신자는 반드시 `TransportErrorCode.PROTOCOL_VIOLATION`으로 연결을 종료해야 합니다(MUST).

### Initial 패킷 (§17.2.2) {#initial-packet-17-2-2}

Initial 패킷은 핸드셰이크의 첫 번째 `CRYPTO` 프레임(`ClientHello` / `ServerHello`)과
ACK를 운반합니다. Token 필드는 (Retry 이후의) 서버 Retry 토큰이나 (재개된 연결의)
`NEW_TOKEN` 토큰을 반향하며, 그 외에는 비어 있습니다.

빈 토큰과 최소 DCID를 가진 Initial 패킷의 와이어 레이아웃:

```
0xC0                                       ← 첫 번째 바이트, pn_len=1
0x00 0x00 0x00 0x01                        ← VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   ← 4바이트 DCID
0x00                                       ← 빈 SCID
0x00                                       ← 빈 토큰 길이
0x04                                       ← Length = 4 (pn 1바이트 + 페이로드 3바이트)
0x02                                       ← packet_number = 2
0x01 0x02 0x03                             ← 페이로드
```

[`initial_handshake_parse_kat`](#references)는 이 정확한 레이아웃과 함께
4바이트 토큰(`"tokn"`) 배리언트 및 잘린 토큰 거부를 테스트합니다.

### Handshake 및 0-RTT (§17.2.3 / §17.2.4) {#handshake-and-0-rtt-17-2-3-17-2-4}

Token 필드가 없다는 점을 제외하면 Initial과 동일하며, 타입 비트만 변경됩니다.
Handshake 패킷은 `handshake_secret`에서 파생된 핸드셰이크 단계 AEAD 키로
암호화되며, 0-RTT는 재개(resumption) 중에 파생된 초기 데이터(early-data) 키를 사용합니다.

### Retry (§17.2.5) {#retry-17-2-5}

QUIC v1 Retry는 서버가 선택한 소스 연결 ID, 토큰 및 16바이트 무결성 태그를
운반합니다. 대상 ID는 클라이언트의 Initial 패킷에 있던 소스 ID를 반향합니다.

```
0xF0–0xFF                                  ← 첫 번째 바이트, type=11 (Retry)
0x00 0x00 0x00 0x01                        ← VERSION_1
[DCID length + DCID]
[SCID length + SCID]
[Retry Token (가변)]
[Integrity Tag (16바이트 고정)]
```

태그는 RFC 9001 §5.8의 고정 키와 논스를 사용하는 `AEAD_AES_128_GCM`입니다
(`core.net.quic.crypto.retry`):

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

AAD는 길이가 접두사로 붙은 원본 대상 ID와 그 뒤에 이어지는 태그 앞의 수신된
모든 Retry 바이트입니다. 서버 Retry를 생성하려면 버전, 원본 대상 ID, 클라이언트
소스 ID, 서버 Retry 소스 ID 및 토큰을 `core.net.quic.connection_sm.retry`의
`build_server_retry`에 전달하십시오. 클라이언트 측에서는 `accept_retry`가 무결성
태그를 검증하고, 서버의 Retry 소스 ID를 HKDF 입력 키 재료로 사용하여 다음 Initial
패킷 보호 키를 파생합니다.
[RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)

### 버전 협상 (§17.2.1) {#version-negotiation-17-2-1}

특수한 첫 번째 바이트 형식 — Version 필드 = `0x00000000`(`VERSION_NEGOTIATION`)은
타입 비트와 무관하게 VN 분기를 선택합니다. 본문은 4바이트 지원 버전들의 목록입니다:

```
[first byte: 임의]
0x00 0x00 0x00 0x00                        ← version = 0 → VN 센티널
[DCID length + DCID]
[SCID length + SCID]
[Supported Versions: 각 4바이트, N ≥ 1]
```

`parse_long`은 `version == 0`을 관측하면 VN 파싱으로 디스패치합니다.
`core.net.quic.version`은 `VERSION_1`(`0x00000001`), `VERSION_2`
(`0x6B3343CF`, RFC 9369) 및 `VERSION_NEGOTIATION`(`0x00000000`)을 정의합니다.
`is_supported(v)`는 현재 `VERSION_1`을 수락하며, `VERSION_2`는 버전 협상 파싱을
위해 정의되어 있습니다. `is_greased(v)`는 `0x?A?A?A?A` 패턴(각 바이트의 하위
니블이 `0xA` — 예: `0xAABAAAAA`)과 일치하는 RFC 8701 GREASE 버전을 인식합니다.
[`version_greased_predicate`](#references) 및 [`retry_vn_parse_kat`](#references)를
참조하십시오.

## 짧은 헤더 패킷 (§17.3) {#short-header-packets-17-3}

1-RTT 패킷은 DCID 길이가 *와이어에 실리지 않는* 컴팩트 헤더를 사용합니다 —
수신자는 CID 발급 컨텍스트로부터 해당 길이를 알고 있습니다.

```
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    ← form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len bytes)      |
| Packet Number (1..4 bytes)            |
| Payload (..)                           |
```

비트 의미론:

- **비트 7 (form)** = 짧은 헤더의 경우 0.
- **비트 6 (fixed)** = 1; GREASE 협상 없이 0으로 수신되면 수신자는 반드시
  `TransportErrorCode.PROTOCOL_VIOLATION`으로 연결을 종료해야 합니다(MUST).
- **비트 5 (spin)** — RFC 9000 §17.4 지연 스핀 비트; 선택적 수동 RTT 신호.
- **비트 4-3 (reserved)** — HP 제거 후 반드시 0이어야 합니다(MUST).
- **비트 2 (key phase)** — RFC 9001 §6 키 업데이트 신호(매 회전마다 토글됨).
- **비트 1-0 (pn_len-1)** — `00`→1B, `01`→2B, `10`→3B, `11`→4B.

헤더 보호는 비트 0–4(하위 5비트)와 PN 바이트를 마스킹하며, 비트 5–7
(spin / fixed / form)은 관측 가능한 상태로 남습니다. [`short_header_fields`](#references)
및 [`short_header_parse_roundtrip`](#references)를 참조하십시오.

## 패킷 번호 인코딩 (§17.1) {#packet-number-encoding-17-1}

패킷 번호는 전체 62비트 값이지만, 와이어 형식은 플래그 비트에 따라 1–4바이트로
잘립니다(truncated).
`encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)`는
잘린 형태가 모호하지 않게 유지되는 최소 너비를 선택합니다:

```
range_of_interest = 2 × (pn - largest_acked)
pn_nbits = ceil(log2(range_of_interest))
pn_len = (pn_nbits + 7) / 8
```

디코더는 표준 윈도우 복구 알고리즘(RFC 9000 §A.3)을 사용하여
`decode_packet_number(largest_pn, truncated_pn, pn_nbits)`로 이를 역변환합니다.
[`pn_encoding_kat`](#references)를 참조하십시오.

## 빌드 파이프라인 {#build-pipeline}

```
frames: List<QuicFrame>
  → 각각에 대해 encode_frame (→ 페이로드 바이트)
  → 헤더 빌드 (첫 번째 바이트 | 버전 | CID들 | [토큰] | 길이 | pn)
  → AEAD-seal(aead_key, nonce = iv XOR pn, aad = 헤더, 페이로드)
  → sample = wire[pn_offset+4..pn_offset+20]에서 HP 마스크 적용
  → 와이어 데이터그램
```

`core.net.quic.connection_sm.tx`의 패킷 빌더는 대여된 입력을 받습니다.
`LongPacketInput.new`는 긴 패킷 타입, 버전, 대상 및 소스 연결 ID, 토큰, 패킷 번호,
최대 확인 응답 번호(largest acknowledged number), 프레임 및 방향 키(`QuicSpaceKeys`)를
받습니다. `ShortPacketInput.new`는 대상 ID, 스핀 비트, 키 페이즈, 패킷 번호, 최대
확인 응답 번호, 프레임 및 방향 키를 받습니다. 입력을 `build_long_packet` 또는
`build_short_packet`에 전달하십시오. 예를 들어, 1바이트 패킷 번호와 1바이트
`PING`에는 PN 필드 오프셋 이후 4바이트 지점에서 시작하는 16바이트 헤더 보호 샘플을
확보할 수 있도록 2개의 `PADDING` 바이트가 필요합니다. 패킷 번호는 2⁶² 미만이어야 하며
(`TxError.InvalidPacketNumber`), `LongPacketType.Retry`는 Retry 패킷이 자체
무결성 태그 형식을 사용하므로 `TxError.InvalidLongPacketType`으로 거부됩니다.

[`build_long_packet_integration_kat`](#references)는 RFC 9001 §A.1 초기 키로 전체
파이프라인을 구동하고 HP 적용 이후의 구조적 불변식(form/fixed 비트, 버전 빅 엔디언,
DCID 보존, AEAD 확장 경계)을 단언합니다. [`build_short_packet_integration_kat`](#references)는
이에 대응하는 1-RTT 테스트입니다.

패킷을 병합(coalesce)하려면 `core.net.quic.connection_sm.coalesce`를 사용하십시오.
`CoalescedPacket.initial`, `.zero_rtt`, `.handshake` 또는 `.one_rtt` 값들의 리스트를
`CoalescePlan.new(version, dcid, scid, packets, pad_to)`에 전달하고 `assemble(&plan)`을
호출하십시오. 각 패킷의 번호 공간에 대해 패킷 번호, 최대 확인 응답 번호 및 방향 키를
제공하십시오. 짧은 헤더 패킷은 최대 한 번만, 그리고 데이터그램의 맨 끝에만 나타날 수
있습니다(`CoalesceError.MultipleShortHeaders` / `CoalesceError.ShortHeaderNotLast`).

`pad_to`는 바이트 단위의 최소 데이터그램 크기를 설정합니다(`MAX_PLPMTU`로 제한됨).
마지막 패킷은 인증된 페이로드 내부에 추가적인 `PADDING` 프레임을 운반합니다. 긴 패킷의
Length에는 해당 패딩이 포함되며, Length 인코딩 경계를 넘으면 데이터그램이 요청된
최솟값보다 약간 더 커질 수 있습니다. 빈 플랜은 `pad_to`가 0일 때 빈 데이터그램을
생성하고, `pad_to`가 0이 아닐 때는 `CoalesceError.InvalidDatagramSize`를 반환합니다.

`core.net.quic.connection_sm.rx`에서 `parse_long_packet`과 `parse_short_packet`은
`Result<InboundPacket, RxError>`를 반환합니다.
`InboundPacket.consumed()`는(`VersionNegotiation`을 포함한) 모든 배리언트에 걸쳐
패킷 내 와이어 바이트 수를 반환합니다. `InboundPacket.Long(packet)` 또는
`InboundPacket.Short(packet)`와 매칭하면 `InboundLongPacket` 또는
`InboundShortPacket`을 얻으며, 이들의 `packet_number()`는 복원된 번호를 반환하고
`payload()`는 인증된 프레임 바이트를 대여합니다. AEAD 태그 실패는
`RxError.AeadFailure`를 반환합니다.

## 참고 자료 {#references}

- `vcs/specs/L2-standard/net/quic/initial_handshake_parse_kat.vr`
- `vcs/specs/L2-standard/net/quic/retry_vn_parse_kat.vr`
- `vcs/specs/L2-standard/net/quic/short_header_fields.vr`
- `vcs/specs/L2-standard/net/quic/short_header_parse_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/long_packet_type_bits.vr`
- `vcs/specs/L2-standard/net/quic/pn_encoding_kat.vr`
- `vcs/specs/L2-standard/net/quic/build_long_packet_integration_kat.vr`
- `vcs/specs/L2-standard/net/quic/build_short_packet_integration_kat.vr`
- `vcs/specs/L2-standard/net/quic/version_greased_predicate.vr`
- `vcs/specs/L2-standard/net/quic/version_negotiation_parse.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_retry_integrity_kat.vr`
