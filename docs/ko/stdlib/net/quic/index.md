---
sidebar_position: 1
title: "core.net.quic — QUIC v1 전송 계층"
description: "타입 지정 연결 단계, 취소 인식 UDP 펌프 및 교체 가능한 혼잡 제어를 갖춘 RFC 9000, RFC 9001, RFC 9002의 순수 Verum 구현."
status: partial
status_detail: "버전, 연결 ID 및 오류 모듈은 인터프리터에서 stable 상태입니다. 엄브렐러 QUIC 스위트와 ack_ranges, connection, frame, packet, stream, transport_params, recovery, recovery.{rtt, cc.{new_reno, cubic, bbr}}, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream} 및 connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx}는 partial 커버리지를 갖추고 있으며, connection_sm.aead는 여전히 미검증(unverified) 상태입니다."
locale: "ko"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "bb1af4708729d5b1"
slug: "/ko/docs/stdlib/net/quic"
---

# `core.net.quic` — QUIC v1 전송 계층 {#core-net-quic-quic-v1-transport}

`core.net.quic`은 외부 C QUIC 라이브러리 의존성 없이 구축된 Verum의 순수 Verum QUIC 버전 1 전송 스택(`core/rings.toml`의 **Ring 5 — domain**)입니다. 고수준 비동기 런타임 파사드(`QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig`)와 모듈형 sans-I/O 프로토콜 엔진(`packet`, `frame`, `crypto`, `recovery`, `stream_sm`, `connection_sm`, `transport`)을 결합합니다.

## QUIC 계층 선택 {#choosing-a-quic-layer}

| 요구 사항 | 모듈 | 주요 타입 및 진입점 |
| --- | --- | --- |
| 고수준 비동기 QUIC 클라이언트/서버 연결 및 스트림 | `core.net.quic`, `core.net.quic.api` | `QuicConfig`, `QuicConnection`, `QuicListener`, `QuicStream`, `QuicClient`, `QuicServer` |
| sans-I/O 패킷 파싱, 24개 배리언트 프레임 코덱 및 전송 매개변수 | `core.net.quic.{packet, frame, transport_params, version, connection_id}` | `Packet`, `QuicFrame`, `TransportParams`, `VERSION_1`, `ConnectionId` |
| 타입 지정 연결 상태 머신, 스트림 조립 및 UDP 펌프 | `core.net.quic.{connection_sm, stream_sm, transport}` | `HandshakeDriver`, `SendStream`, `RecvStream`, `ConnectionPump`, `SimNetwork` |
| 손실 탐지, RTT 추정, 페이싱 및 혼잡 제어 | `core.net.quic.{recovery, recovery.cc, pacer}` | `LossDetection`, `RttEstimator`, `NewReno`, `Cubic`, `Bbr`, `Pacer` |
| 패킷 보호, 헤더 보호, 키 갱신 및 Retry/주소 토큰 | `core.net.quic.{crypto, key_update, address_token, stateless_reset}` | `KeyUpdateSm`, `AddressTokenKey`, `StatelessResetKey` |
| 경로 검증, DPLPMTUD, QUIC-LB CID 및 다중 경로 스케줄링 | `core.net.quic.{path, path_mtu, lb_cid, multipath}` | `PathManager`, `PmtuTracker`, `CidGenerator`, `WeightedScheduler` |

## 빠른 시작 {#quick-start}

UDP 소켓을 열지 않고 QUIC 버전 협상 상수를 검증하며 와이어 안전(wire-safe) `ConnectionId`를 생성합니다:

```verum
mount core.net.quic.version.{VERSION_1, is_supported, is_greased};
mount core.net.quic.connection_id.{ConnectionId};

fn main() {
    assert(is_supported(VERSION_1));
    assert(!is_greased(VERSION_1));
    let cid = ConnectionId.from_bytes(b"verum-cid").unwrap();
    assert_eq(cid.len(), 9);
    print(f"quic ok: v1={VERSION_1}, cid_len={cid.len()}\n");
}
```

## 명세 준수 {#specification-alignment}

| 명세 | 제목 | 범위 |
| --- | --- | --- |
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | 패킷 프레이밍, 스트림, 흐름 제어, 경로 검증, CID 순환, 유휴 타임아웃 |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Initial / Handshake / 1-RTT 패킷 보호, 헤더 보호, 키 갱신 |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | ACK 유발 패킷 회계, RTT 추정기, PTO, NewReno, 페이서(pacer) |
| [RFC 9221](https://datatracker.ietf.org/doc/html/rfc9221) | Unreliable Datagram Extension to QUIC | `DATAGRAM` 프레임 (`0x30`/`0x31`) 및 `max_datagram_frame_size` |
| [RFC 9438](https://datatracker.ietf.org/doc/html/rfc9438) | CUBIC for Fast Long-Distance Networks | `Cubic` 혼잡 제어기 |
| [RFC 8899](https://datatracker.ietf.org/doc/html/rfc8899) | Packetization Layer Path MTU Discovery | `PmtuTracker` DPLPMTUD 상태 머신 |
| [RFC 9000 §15](https://datatracker.ietf.org/doc/html/rfc9000#section-15) | 버전 상수 및 GREASE (RFC 9369 `VERSION_2`, RFC 8701 포함) | `version` 상수 및 GREASE 처리 |

## 모듈 구성 {#module-map}

| 관심사 | 모듈 | 주요 타입 및 함수 |
| --- | --- | --- |
| 런타임 핸들 | `core.net.quic` 및 `core.net.quic.{connection, stream}` | `QuicConfig` (루트), `QuicConnection`, `QuicListener`, `QuicStream`, `ConnectionEvent`, `StreamDirection` |
| 오류 | `core.net.quic.error` | `QuicError`, `TransportErrorCode`, `ApplicationErrorCode` |
| 버전 관리 | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `VERSION_NEGOTIATION`, `is_supported`, `is_greased` |
| 연결 ID | `core.net.quic.connection_id` | `ConnectionId`, `MAX_CID_LEN`, `CidError` |
| CID 풀 | `core.net.quic.cid_pool` | `CidPool`, `CidEntry`, `CidIssuer`, `CidPoolError` |
| 로드 밸런서 CID | `core.net.quic.lb_cid` | `LbCidProfile`, `LbConfig`, `CidGenerator`, `CidDecoder`, `LbCidError` (QUIC-LB 라우팅) |
| 패킷 계층 | `core.net.quic.packet` | `Packet`, `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| 프레임 코덱 | `core.net.quic.frame` | `QuicFrame` (24개 배리언트), `decode_frame`, `encode_frame`, `decode_all_frames` |
| ACK 범위 | `core.net.quic.ack_ranges` | `AckRanges` (비중첩, 엄격 내림차순, 간격 ≥ 2) |
| 전송 매개변수 | `core.net.quic.transport_params` | `TransportParams`, `PreferredAddress`, `encode`, `decode`, `bounds_ok` |
| 암호화 | `core.net.quic.crypto` 및 `core.net.quic.connection_sm.{keys, aead}` | Initial 비밀/키, 헤더 보호, Retry 태그 (`crypto`); Handshake/1-RTT 키 파생 및 `QuicSpaceKeys` AEAD (`connection_sm.{keys, aead}`) |
| 경로 검증 | `core.net.quic.path` | `PathManager`, `PATH_CHALLENGE`/`PATH_RESPONSE`, 증폭 방지(anti-amplification) |
| 경로 MTU 탐색 | `core.net.quic.path_mtu` | `PmtuTracker`, `PmtuState`, `BASE_PLPMTU`, `ETHERNET_PLPMTU`, `MAX_PLPMTU` |
| 다중 경로 스케줄링 | `core.net.quic.multipath` | `PathSet`, `PathId`, `PerPathState`, `MultipathScheduler`, `WeightedScheduler`, `LowestRttScheduler` |
| 스트림 상태 머신 | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| 연결 상태 머신 | `core.net.quic.connection_sm` | 타입 지정 단계(`Initial` → `Handshake` → `OneRtt` → `Closing` / `Draining`), `handshake_driver.HandshakeDriver`, `dispatch.CryptoChunk`, `tx`, `rx`, `coalesce`, `retry` |
| 상태 비저장 리셋 | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet`, `build_stateless_reset`, `try_match_stateless_reset` |
| 손실 및 복구 | `core.net.quic.recovery` | `LossDetection`, `RttEstimator`, `PnSpace`, `PnSpaceKind` |
| 혼잡 제어 | `core.net.quic.recovery.cc` | `CongestionCtrl` 프로토콜 + 재내보내기된 `NewReno`, `Cubic`, `Bbr` (`cc.{new_reno, cubic, bbr}`) |
| 키 갱신 (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, `KeyUpdateError`, `confidentiality_limit`, `integrity_limit` |
| 페이서 (RFC 9002 §7.7) | `core.net.quic.pacer` | 토큰 버킷 `Pacer`, `PacerDecision` |
| 유휴 타이머 (RFC 9000 §10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker`, `TickResult`, `IdleTimeoutError` |
| 주소 토큰 (RFC 9000 §8.1.3) | `core.net.quic.address_token` | `AddressTokenKey`, `QuicTokenKind`, `TokenPlaintext`, `issue`, `verify` |
| 전송 / UDP 펌프 | `core.net.quic.transport` | `UdpTransport`, `RealUdpTransport`, `SimNetwork`, `ConnectionPump`, `ServerListener`, `batch_io` |
| 고수준 파사드 | `core.net.quic.api` | `QuicClient`, `QuicServer`, `QuicClientOptions`, `QuicApiStream`, `QuicSendStream`, `QuicRecvStream` |
| 관측 가능성 | `core.net.quic.{stats, stats_prometheus}` | `QuicStats`, `EndpointStats`, `render_connection`, `render_endpoint` |

`WeightedScheduler.next_path(&paths)`는 `Maybe<PathId>`를 반환하며, 적격 경로 중 이전 선택 횟수 대 가중치 비율이 가장 낮은 경로를 선택합니다(동률은 경로 순서 따름). 회수된 경로나 가중치가 0인 경로는 건너뛰며, 적격 집합이 비어 있으면 `Maybe.None`을 반환합니다.

## 아키텍처 {#architecture}

각 연결은 분리된 태스크 대신 단일 취소 인식 `ConnectionPump.run` `loop` + `select`(취소, `sleep_until`, `UdpRecvFuture`를 다중화) 내부에서 TX 패킷 조립 및 페이싱, RX 패킷 복호화 및 프레임 디스패치, 손실 탐지/PTO 타이머를 구동합니다:

```text
┌─────────────────────── QuicConnectionSm<OneRtt> ───────────────────────────┐
│                                                                             │
│                    ┌─────────────────────┐                                  │
│                    │ loss-detection timer │<─── PTO / OnAck callbacks       │
│                    └──────────┬──────────┘                                  │
│                               v                                             │
│    app writes ──> ┌─────────────────┐   pacing   ┌───────────────┐          │
│                   │  TX: pump       │──────────> │ UdpTransport  │          │
│                   │  - coalesce     │            │ .send(dgram)  │          │
│                   │  - header prot. │            └───────────────┘          │
│                   │  - AEAD seal    │                                       │
│                   │  - build_packet │            ┌───────────────┐          │
│                   └─────────────────┘            │ UdpTransport  │          │
│                                                  │ .recv()       │          │
│                    ┌─────────────────┐           └───────┬───────┘          │
│    app reads <───  │  RX: pump       │<─── datagram ─────┘                  │
│                    │  - header open  │                                      │
│                    │  - AEAD open    │                                      │
│                    │  - frame decode │                                      │
│                    │  - SM dispatch  │                                      │
│                    └────────┬────────┘                                      │
│                             v                                               │
│          Connection SM (typed) ──> stream FC ──> {MAX_DATA, MAX_STREAM_DATA}│
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

세 가지 설계 원칙이 모든 계층을 형성합니다:

1. **검사된 프로토콜 불변식** — 생성자와 상태 전이는 ACK 범위 서로소성(`AckRanges`), 증폭 방지 상한(경로 검증 전 `sent <= 3 * received`), 활성 CID 상한(`CidPool`), NewReno 최소 혼잡 윈도우(`2 * MAX_DATAGRAM_SIZE`), RFC 9000 §18.2 전송 매개변수 경계를 강제합니다.
2. **타입 지정 단계 전이** — `QuicConnectionSm<S>`는 이전 상태를 소비하면서 `Initial`, `Handshake`, `OneRtt`, `Closing`, `Draining`으로 전진하므로 핸드셰이크 완료 전에는 1-RTT 프레임을 방출할 수 없습니다.
3. **단일 루프 취소** — `ConnectionPump.run`은 `CancellationToken`으로 보호되는 하나의 `select` 루프에서 TX, RX 및 복구 타이머를 협력적으로 구동하므로 종료 시 세 가지 모두가 깔끔하게 함께 중지됩니다.

### 스트림 재조립 및 CID 순환 {#stream-reassembly-and-cid-rotation}

- `RecvStream.read()`는 스트림이 최종 크기에 도달했는지 여부를 나타내는 플래그와 함께 다음 읽지 않은 바이트부터 시작하는 연속 접두사를 반환합니다. 빈틈(gap)이 있으면 이후 청크는 버퍼링된 상태로 남으며, 겹치거나 반복되는 조각은 각 바이트를 한 번만 전달합니다.
- `CidPool.on_new_connection_id(...)`는 제안된 회수를 반영한 뒤 활성 CID 상한을 검증하여, 수락 시 회수할 시퀀스를 반환하고 거부 시에는 활성 ID와 회수 워터마크를 변경하지 않은 채 유지합니다.

## 프로토콜 불변식 {#protocol-invariants}

모듈 트리 전반에서 강제되는 주요 RFC 9000 / 9001 / 9002 불변식:

| 불변식 | 강제 위치 |
| --- | --- |
| `VERSION_1`, `VERSION_2`, `VERSION_NEGOTIATION`은 상호 구별됨; GREASE 버전은 `0x?A?A?A?A`와 일치 | `core.net.quic.version` |
| `ConnectionId` 길이는 엄격히 `0..=20`바이트 이내 | `core.net.quic.connection_id` |
| `AckRanges`는 비중첩, 엄격 내림차순, 간격 ≥ 2 유지 | `core.net.quic.ack_ranges` |
| 공간별 패킷 번호 할당은 엄격 단조 증가 (`next_pn > largest_acked_sent`) | `core.net.quic.recovery.pn_space` |
| NewReno 혼잡 윈도우는 `2 * MAX_DATAGRAM_SIZE` 이상 유지 (RFC 9002 §7.2) | `core.net.quic.recovery.cc.new_reno` |
| 활성 피어 CID 개수는 `active_connection_id_limit`을 초과하지 않음 | `core.net.quic.cid_pool` |
| 검증 전 서버 출력은 증폭 방지 조건(`sent <= 3 * received`)을 충족 | `core.net.quic.path` |
| 전송 매개변수는 모든 RFC 9000 §18.2 경계(`TransportParams.bounds_ok()`)를 충족 | `core.net.quic.transport_params` |
| 유휴 타임아웃 마감 시간은 RFC 9000 §10.1에 따라 단조 증가 | `core.net.quic.idle_timeout` |

## 고수준 클라이언트/서버 API 및 UDP 전송 {#high-level-client-server-api-and-udp-transport}

애플리케이션 코드를 위해 `core.net.quic`은 `QuicConfig`, `QuicConnection`, `QuicListener` 및 `QuicStream`을 내보냅니다:

```verum
mount core.net.addr.{SocketAddr};
mount core.net.quic.{QuicConfig, QuicConnection, QuicError, ApplicationErrorCode};

async fn quic_echo(peer: &SocketAddr) -> Result<List<Byte>, QuicError> {
    let config = QuicConfig.client(&"example.com")
        .with_alpn(&["echo"])
        .with_initial_max_data(1_048_576_u64);

    let conn = QuicConnection.connect(peer, config).await?;
    let stream = conn.open_bidi_stream().await?;
    stream.write_all(b"ping").await?;
    stream.finish().await?;

    let mut buf: [Byte; 64] = [0; 64];
    let n = stream.read(&mut buf[..]).await?;
    conn.close(ApplicationErrorCode.new(0_u64), &"done").await?;
    Result.Ok(List.from_slice(&buf[..n]))
}
```

`core.net.quic.api`는 엔드포인트 옵션 빌더(`QuicClientOptions`, `QuicServerOptions`)와 스트림 ID를 보존하는 분할된 스트림 반쪽(`QuicApiStream.into_halves()` -> `(QuicSendStream, QuicRecvStream)`)을 추가로 제공합니다. 옵션 빌더는 `transport_params()`(클라이언트 연결 윈도우 1 MiB, 서버 연결 윈도우 10 MiB)를 노출합니다. 참고로 `core.net.quic.api`의 `QuicClient.connect`와 `QuicServer.bind`는 현재 `Result.Err(...)`를 반환하는 미연결 스텁입니다(`core.net.quic.{QuicConnection, QuicListener}` 또는 `connection_sm` + `RealUdpTransport` / `ServerListener`를 사용하십시오).

전송 계층에서:

- `RealUdpTransport.bind`는 UDP 주소를 바인딩하며(포트 `0`에 바인딩하면 `local_addr()`이 할당된 임시 포트를 반환), 완성된 데이터그램(`bytes()`, `peer_address()`, `ecn()`)을 전달하고, `max_datagram_size()`를 초과하는 데이터그램은 `TransportError.TooLarge`로 거부하며, `close()` 시 포트를 해제합니다. `core.net.quic.transport.batch_io`는 배치 UDP 인터페이스(`RealBatchUdp`, `BatchCapabilities`)를 정의하지만, Linux `recvmmsg`/`sendmmsg` 커널 훅은 현재 연결되어 있지 않아 단일 데이터그램 I/O로 폴백합니다.
- `ServerListener.bind`는 `receive_one().await`와 `accept().await`를 통해 하나의 UDP 소켓을 수신 연결 전반에 다중화하여, 원래 DCID나 서버가 선택한 SCID 중 하나로 주소 지정된 재전송 클라이언트 Initial을 라우팅합니다.
- `SimNetwork`는 시뮬레이션 테스트를 위해 패킷 손실을 구성할 수 있는 결정론적 인메모리 데이터그램 네트워크를 제공합니다(`with_reorder_rate_bp`는 `SimNetwork`에 저장되지만 재정렬 및 지연 시간 시뮬레이션은 아직 `SimUdpTransport`에 적용되지 않았습니다).

:::note{title="동적 TLS 자격 증명에 대한 인터프리터 참고 사항"}
`ServerListener`에서 마지막 서버 세션을 해제할 때 UDP 포트가 해제된 후 박싱된 TLS 자격 증명에서 소멸 오류가 보고될 수 있습니다.
:::

## `connection_sm`으로 내려가기 {#dropping-down-to-connectionsm}

사용자 정의 데이터그램 계층이나 `SimNetwork`와 QUIC을 통합할 때는 `core.net.quic.connection_sm`을 사용하십시오. `QuicConnectionSm<S>`는 소비적 전이(`promote_to_handshake`, `promote_to_app`, `close`, `recv_peer_close`)를 통해 진행됩니다. `core.net.quic.connection_sm.handshake_driver.HandshakeDriver`는 `receive_crypto_chunk(CryptoChunk.new(space, offset, bytes))`를 통해 TLS 조각을 수집하고(`CryptoChunk`는 `core.net.quic.connection_sm.dispatch`에 위치함) `completion()`을 통해 검증된 완료 상태를 노출합니다.

| 이벤트 루프 단계 | 진입점 |
| --- | --- |
| 인바운드 패킷 파싱 | `parse_long_packet` / `parse_short_packet` (`core.net.quic.connection_sm.rx`) |
| 아웃바운드 프레임 비우기 | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| 핸드셰이크 완료 확인 | `HandshakeDriver.handshake_complete() -> Bool`, 이후 `promote_to_app` |
| 경로 타이머 진행 | `path_control.on_timer(pm, now) -> TimerOutcome` |

## 혼잡 제어 {#congestion-control}

세 가지 제어기 모두 `core.net.quic.recovery.cc.CongestionCtrl`을 구현합니다:

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32, rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;
    fn bytes_in_flight(&self) -> UInt32;
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;
};
```

- **`NewReno`** (`core.net.quic.recovery.cc.new_reno`) — RFC 9002 참조 알고리즘, `connection_sm`의 기본값.
- **`Cubic`** (`core.net.quic.recovery.cc.cubic`) — RFC 9438 큐빅 증가 제어기.
- **`Bbr`** (`core.net.quic.recovery.cc.bbr`) — 윈도우 기반 대역폭 및 최소 RTT 필터를 갖춘 BBR 상태 머신(`Startup`, `Drain`, `ProbeBw`, `ProbeRtt`).

## 관측 가능성 {#observability}

`core.net.quic.stats`의 타입 지정 메트릭 이름을 사용하여 `set_counter`(누적 합계) 및 `set_gauge`(평활화된 RTT 등 순간 측정값)로 `QuicStats`를 채우십시오. `EndpointStats.merge_connection`은 스냅샷 전반에 걸쳐 카운터를 합산하고(동일한 누적 스냅샷을 두 번 병합하지 않도록 주의) 가장 최신의 0이 아닌 게이지 값을 유지합니다.

```verum
mount core.net.quic.stats.{EndpointStats};
mount core.net.quic.stats_prometheus.{render_endpoint};

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

엔드포인트 샘플에는 연결 레이블이 없으며, 집계된 연결 샘플은 `conn="aggregate"`를 사용합니다.

## 심층 문서 {#deep-dive-pages}

- [프레임 (RFC 9000 §19)](/ko/docs/stdlib/net/quic/frames) — 24개 `QuicFrame` 배리언트 전체, varint 인코딩, ACK 유발 및 프로빙 규칙.
- [패킷 (RFC 9000 §17)](/ko/docs/stdlib/net/quic/packets) — 롱 헤더 Initial / Handshake / 0-RTT / Retry, 숏 헤더 1-RTT, Version Negotiation, 병합(coalescing).
- [암호화 (RFC 9001)](/ko/docs/stdlib/net/quic/crypto) — Initial 비밀키, AEAD seal/open, 헤더 보호, Retry 무결성 태그, 키 갱신.
- [전송 매개변수 (RFC 9000 §18)](/ko/docs/stdlib/net/quic/transport-params) — 전체 매개변수 카탈로그, 경계 검증, 와이어 레이아웃.
- [복구 (RFC 9002)](/ko/docs/stdlib/net/quic/recovery) — 손실 탐지, RTT 추정기, PTO 백오프, NewReno / CUBIC / BBR, 페이싱, PMTU 탐색.

## 상태 {#status}

| 하위 모듈 | 상태 | 적합성 스위트 |
| --- | --- | --- |
| `core.net.quic` (엄브렐러) | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.version` | **stable** | [core-tests/net/quic/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/version) |
| `core.net.quic.connection_id` | **stable** | [core-tests/net/quic/connection_id](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_id) |
| `core.net.quic.error` | **stable** | [core-tests/net/quic/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/error) |
| `core.net.quic.frame` | **partial** | [core-tests/net/quic/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/frame) |
| `core.net.quic.{ack_ranges, connection, packet, stream, transport_params, recovery, recovery.rtt, recovery.cc.new_reno, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream}}` & `connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx}` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.connection_sm.aead` | **unverified** | [core-tests/net/quic/connection_sm/aead](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_sm/aead) |

## 함께 보기 {#see-also}

- [`core.net.h3` / `core.net.http3`](/ko/docs/stdlib/net/http3/) — QUIC 위에 계층화된 HTTP/3 및 QPACK.
- [`core.net.tls13`](/ko/docs/stdlib/net/tls/) — QUIC `CRYPTO` 프레임 내부에서 전달되는 TLS 1.3 핸드셰이크.
- [`core.net.weft`](/ko/docs/stdlib/net/weft/overview) — QUIC/HTTP/3 엔드포인트를 통합하는 HTTP 서버 프레임워크.
