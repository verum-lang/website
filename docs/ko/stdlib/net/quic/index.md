---
sidebar_position: 1
title: "core.net.quic — QUIC v1 전송 계층"
description: "정제 타입 기반 불변식과 구조적 동시성 펌프 아키텍처를 갖춘 RFC 9000 / 9001 / 9002의 순수 Verum 구현."
locale: "ko"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "a99d31014f2a664f"
slug: "/ko/docs/stdlib/net/quic"
---

# `core.net.quic` — QUIC v1 전송 계층 {#core-net-quic-quic-v1-transport}

전송, 암호화 및 복구 명세를 다루는 QUIC 버전 1의 순수 Verum 구현입니다:

| 명세 | 제목 | 범위 |
|------|------|-------|
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | 패킷 프레이밍, 스트림, 흐름 제어, 경로 검증, CID 회전 |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Initial / Handshake / 1-RTT 패킷 보호, 키 업데이트 |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | ACK-eliciting 패킷 회계, PTO, NewReno, CUBIC, BBR |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | `core.net.h3.priority`에서 사용 |
| [RFC 8999 §15](https://datatracker.ietf.org/doc/html/rfc8999) | Version-Independent Properties of QUIC | `version.vr` 상수 및 GREASE 처리 |

스택은 외부 의존성 없이 자족적(self-contained)이며, C 의존성이나 인트린직 탈출구(escape
hatch)가 없습니다. `core.net.quic.transport`는 UDP 소켓 위를 추상화하고,
`core.net.quic.connection_sm`은 `nursery` 스코프 액터를 통해 연결별 상태 머신을
구동하여 TX, RX 및 손실 감지 타이머가 연결보다 오래 살아남을 수 없도록 보장합니다
(Verum의 구조적 동시성 규칙, 명세 §4.4).

## 모듈 맵 {#module-map}

이 모듈은 RFC 절(section) 경계에 따라 구성됩니다. 각 모듈에는
[불변식 예산](#refinement-contracts)이 있으며, 타입 시스템이 안전 속성을
표현할 수 있을 때는 정제 타입을 통해 이를 표현합니다. 이 열들은 컴파일된
`verum verify` 검증 해소(discharge) 포인터 역할을 합니다.

| 관심사 | 모듈 | 주요 타입 |
|---------|--------|-----------|
| 버전 관리 | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `is_supported`, `is_greased` |
| 연결 ID | `core.net.quic.connection_id` | `ConnectionId { bytes: [Byte; ≤ 20] }`, `CidError` |
| CID 풀 | `core.net.quic.cid_pool` | `CidPool`, `CidIssuer`, NEW/RETIRE 배관 |
| 패킷 계층 | `core.net.quic.packet` | `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| 프레임 코덱 | `core.net.quic.frame` | `Frame` (27개 배리언트), `decode_frame`, `encode_frame` |
| ACK 범위 | `core.net.quic.ack_ranges` | `AckRanges{ranges: List<Range> refined}` — 비중복, 내림차순 |
| 전송 파라미터 | `core.net.quic.transport_params` | `TransportParams` (RFC §18), `encode`, `decode` |
| 암호화 | `core.net.quic.crypto` | Initial/Handshake/1-RTT AEAD, 헤더 보호, Retry 무결성 태그 |
| 경로 검증 | `core.net.quic.path` | `PathManager`, PATH_CHALLENGE / PATH_RESPONSE, 증폭 방지(anti-amplification) |
| 경로 스케줄링 | `core.net.quic.multipath` | `PathSet`, `PathId`, `WeightedScheduler` |
| 스트림 상태 머신 | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| 연결 SM | `core.net.quic.connection_sm` | 타입이 지정된 단계 (`Initial → Handshake → OneRtt → Closing`) |
| 무상태 재설정 | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet` |
| 손실 및 복구 | `core.net.quic.recovery` | `LossDetector`, RTT 샘플링, PTO 스케줄링 |
| 혼잡 제어 | `core.net.quic.recovery.cc.{new_reno,cubic,bbr}` | `CongestionCtrl` 프로토콜 + 세 가지 구체 알고리즘 |
| 키 업데이트 (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, 기밀성/무결성 한도 |
| 페이서 (RFC 9002 §7.7) | `core.net.quic.pacer` | 토큰 버킷 `Pacer`, `PacerDecision` |
| 유휴 타이머 (§10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker` |
| 주소 토큰 (§8.1.3) | `core.net.quic.address_token` | 불투명 `Token`, AES-GCM 봉인 |
| 전송 / UDP 펌프 | `core.net.quic.transport` | `UdpTransport`, `SimNetwork`, `ConnectionPump` |
| 고수준 파사드 | `core.net.quic.api` | `QuicClient`, `QuicServer`, 사용자용 빌더 |
| 관측 가능성 | `core.net.quic.stats`, `core.net.quic.stats_prometheus` | 카운터, 노출 형식 |

`WeightedScheduler.next_path(&paths)`는 `Maybe<PathId>`를 반환합니다. 이 메서드는
가중치 대비 이전 선택 횟수 비율이 가장 낮은 적격 경로를 선택합니다.
동률일 때는 경로 순서를 따릅니다. 공유 스케줄러는 다음 호출이 경로를 선택하기 전에
각 선택을 계산합니다. 은퇴한(retired) 경로와 가중치가 0인 경로는 건너뜁니다.
적격 경로 집합이 비어 있으면 `Maybe.None`을 반환합니다.

## 아키텍처 {#architecture}

연결마다 QUIC은 세 가지 동시 관심사를 실행합니다. 순수 Verum 펌프는 이를
단일 `nursery` 스코프 내의 협력적 액터로 모델링합니다. 그 외의 어떤 것도
법적으로 연결보다 오래 살아남을 수 없으며, 이것이 구조적 동시성 증명이
통과되는 이유입니다.

```text
┌──────────────────────── QuicConnection<Established> ───────────────────────┐
│                                                                             │
│                    ┌─────────────────────┐                                  │
│                    │ loss-detection timer │◀─── PTO / OnAck 콜백            │
│                    └──────────┬───────────┘                                 │
│                               │                                              │
│                               ▼                                              │
│    앱 쓰기 ──────▶ ┌─────────────────┐  페이싱  ┌───────────────┐          │
│                   │  TX: 펌프         │──────────▶│ UdpTransport   │          │
│                   │  ┌─ coalesce ────│            │ .send(dgram)   │          │
│                   │  ├─ header prot. │            └───────────────┘          │
│                   │  ├─ AEAD seal    │                                       │
│                   │  └─ build_packet │            ┌───────────────┐          │
│                   └─────────────────┘            │ UdpTransport   │          │
│                                                   │ .recv()        │          │
│                                                   └───────┬────────┘          │
│                                                           │                    │
│                    ┌─────────────────┐                   │                    │
│    앱 읽기 ◀───── ──│  RX: 펌프         │◀─── 데이터그램 ──┘                    │
│                   │  ┌─ header open  │                                       │
│                   │  ├─ AEAD open    │                                       │
│                   │  ├─ frame decode │                                       │
│                   │  └─ SM dispatch  │                                       │
│                   └────────┬─────────┘                                       │
│                            │                                                  │
│                            ▼                                                  │
│          연결 SM (타입 지정)    ──▶ 스트림 FC ──▶ {MAX_DATA, MAX_STREAM_DATA}│
│                                                                              │
└──────────────────────────────────────────────────────────────────────────────┘
```

세 가지 설계 원칙이 모든 계층을 결정합니다:

1. **정제 타입 기반 불변식**: 기계적으로 검증 가능한 모든 곳(§4.6 ACK 범위,
   §8.1.3 증폭 방지, §5.1.1 활성 CID 상한, RFC 9002 §7.2 cwnd 하한)에 적용됩니다.
   위반 시 피어가 아닌 생성자에서 즉시 실패합니다.
2. **타입이 지정된 단계 전이**: (`Initial → Handshake → OneRtt → Closing`)이
   연결 상태 머신의 타입 매개변수로 인코딩되어, 핸드셰이크가 완료되기 전에 1-RTT
   프레임을 전송하는 것을 컴파일러가 금지합니다.
3. **단일 `nursery` 외부에 공유 가변 상태 없음**: TX 큐, RX 디스패처 및 손실
   감지 타이머는 연결 스코프 내의 형제(sibling)이며, 연결 취소 시 세 가지 모두
   원자적으로 취소됩니다.

### 스트림 수신 및 연결 ID 회전 {#receiving-streams-and-rotating-connection-ids}

`RecvStream.read()`는 읽지 않은 다음 바이트에서 시작하는 연속 접두사와 최종 크기에
도달했는지를 나타내는 플래그를 반환합니다. 공백(gap)이 있으면 이후 바이트는
버퍼링된 상태로 남습니다. 중첩되거나 반복된 조각은 새 조각이 버퍼링된 두 구간을
연결하는 경우를 포함하여 각 바이트를 한 번만 전달합니다.

`CidPool.on_new_connection_id(...)`는 제안된 은퇴(retirement)를 반영한 후 활성
한도를 검사합니다. 수락에 성공하면 은퇴할 시퀀스들을 반환합니다. 거부된 수락은
활성 ID와 은퇴 워터마크(watermark)를 보존합니다.

## 정제 계약 {#refinement-contracts}

열 가지 불변식(V1–V10)이 QUIC 프로토콜 정확성 보증을 이끕니다 — 버전 상호
배타성, 연결 ID 길이 경계, ACK 범위 단조성, 패킷 번호 단조성, NewReno 윈도우
하한, 활성 CID 상한, 증폭 방지 비율, 전송 파라미터 피어 주소 유효성 및 경계,
그리고 X.509 체인 검증입니다. 각 불변식은 타입에 인코딩되어 있으며 `verum verify`로
해소됩니다:

| # | 불변식 | 모듈 | 정리 파일 |
|---|-----------|--------|--------------|
| V1 | 버전 상수 상호 배타적 | `version` | `v1_version_theorem.vr` |
| V2 | `ConnectionId.bytes.len() ∈ [0, 20]` | `connection_id` | `v2_cid_len_theorem.vr` |
| V3 | `AckRanges` 비중복, 엄격한 내림차순, gap ≥ 2 | `ack_ranges` | `v3_ackranges_theorem.vr` |
| V4 | `next_pn > largest_acked_sent` (PN 단조성) | `recovery.pn_space` | `v4_pn_monotonic_theorem.vr` |
| V5 | `cwnd ≥ 2·MAX_DATAGRAM_SIZE` (RFC 9002 §7.2) | `recovery.cc.new_reno` | `v5_newreno_window_theorem.vr` |
| V6 | `active_cid_count ≤ active_connection_id_limit` | `cid_pool` | `v6_cid_cap_theorem.vr` |
| V7 | 경로 검증 전 `sent ≤ 3 · received` | `path` | `v7_anti_amp_theorem.vr` |
| V8 | 전송 파라미터 peer_addr 유효성 (IPv4/IPv6) | `transport_params` | `v8_peer_addr_theorem.vr` |
| V9 | 전송 파라미터 경계 (§18.2) | `transport_params` | `v9_transport_params_theorem.vr` |
| V10 | 유휴 타이머 단조성 | `idle_timeout` | `v10_idle_monotonic_theorem.vr` |

`core.net.quic`을 전이적으로 임포트하는 프로젝트에서 `verum audit --framework-axioms`를
실행하면 이러한 증명의 전체 신뢰 경계를 확인할 수 있습니다. 모든 정리의 외부
인용(RFC 번호, 참조된 정리 증명기)이 해당 감사에서 표시됩니다.

## 고수준 파사드 사용하기 {#using-the-high-level-facade}

`core.net.quic.api`는 엔드포인트 옵션 빌더와 스트림 핸들 타입인
`QuicApiStream`, `QuicSendStream` 및 `QuicRecvStream`을 내보냅니다.
`QuicApiStream.into_halves()`는 양쪽 절반에서 스트림 ID를 보존합니다.

두 옵션 빌더 모두 로컬 엔드포인트가 알리는 수신 한도에 대한 읽기 전용 뷰인
`transport_params()`를 노출합니다. 클라이언트는 1 MiB 연결 윈도우를 알리고,
서버는 10 MiB를 알립니다. 피어의 인증된 파라미터가 송신자의 초기 크레딧을 설정합니다.

클라이언트 파사드는 이름 해석에 성공한 후 `QuicClientError.Handshake`를 보고합니다.
서버 파사드는 `QuicServerError.Bind`를 보고합니다. 로컬 통지 인코딩에 대해서는
[QUIC 전송 파라미터](/ko/docs/stdlib/net/quic/transport-params)를 참조하십시오.

UDP 계층에서 `RealUdpTransport.bind`는 소켓 주소를 바인딩하며, 호출자가 포트 0을
요청한 경우를 포함하여 `local_addr()`가 할당된 포트를 반환합니다. 성공한 각 `recv()`
호출은 하나의 완전한 데이터그램을 반환합니다. 결과에서 `bytes()`, `peer_address()`
및 `ecn()`을 사용하십시오. `max_datagram_size()`를 초과하는 데이터그램은
`TransportError.TooLarge`를 발생시킵니다. `close()`를 호출하면 엔드포인트가 소비되고
포트가 해제됩니다.

`ServerListener.bind`는 바인딩된 하나의 UDP 엔드포인트를 연결들 간에 공유합니다.
데이터그램 하나를 처리하려면 `receive_one().await`를 호출하십시오. 용량이 허용할
때 인증된 클라이언트 Initial은 연결을 생성합니다. 이에 대한 ACK는 리스너의 바인딩된
포트에서 전송됩니다. 핸드셰이크가 진행되는 동안 동일한 피어에서 재전송된 Initial은
원본 대상 ID나 서버의 ID 중 어느 쪽으로도 주소를 지정할 수 있습니다. `accept().await`는
TLS가 Finished를 검증할 때까지 대기합니다. 마지막 세션을 해제할 때 UDP 포트가
해제된 이후 박싱된 TLS 자격 증명에 대한 소멸 오류가 보고될 수 있습니다.

## 연결 상태 머신(SM)으로 내려가기 {#dropping-down-to-the-connection-sm}

UDP가 아닌 데이터그램 계층이나 인메모리 `SimNetwork` 같은 사용자 정의 전송 계층이
QUIC 아래에 놓일 때는 `core.net.quic.connection_sm`의 타입이 지정된 상태 머신이
진입점이 됩니다. `QuicConnectionSm<S>`는 핸드셰이크 단계를 타입 매개변수로
인코딩합니다 — `QuicConnectionSm<Initial>`에서 시작하여 `promote_to_handshake`
(`QuicConnectionSm<Handshake>`), `promote_to_app` (`QuicConnectionSm<OneRtt>`),
`close` (`QuicConnectionSm<Closing>`) 및 `recv_peer_close` (`QuicConnectionSm<Draining>`)를
통해 전이할 때 이전 상태를 소비합니다. 각 전이가 서로 다른 타입을 반환하므로,
루프에서 가변 불리언 플래그를 확인하는 대신 컴파일러가 핸드셰이크 진행을 정적으로 강제합니다.

`HandshakeDriver`를 대여하는 이벤트 루프는 `core.net.quic.connection_sm.dispatch`의
`CryptoChunk.new(space, offset, bytes)`를 통해 각 조각을 구성하고
`driver.receive_crypto_chunk(chunk)`로 수신된 TLS 바이트를 공급합니다. 각 패킷 번호
공간은 독립적인 바이트 오프셋을 유지합니다. 드라이버는 불완전한 TLS 메시지를
버퍼링하고, `Handshake` 공간에서 피어의 `Finished` 메시지를 기대하며, 드라이버가
살아 있는 동안 `driver.completion()`을 통해 검증된 결과를 노출합니다.

| 이벤트 루프 단계 | 진입점 |
|---|---|
| 인바운드 패킷 파싱 | `parse_long_packet` / `parse_short_packet` (`core.net.quic.connection_sm.rx`) |
| 아웃바운드 프레임 배출 | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| 핸드셰이크 완료 확인 | `HandshakeDriver.handshake_complete() -> Bool`, 이후 `promote_to_app` |
| 경로 타이머 진행 | `path_control.on_timer(pm, now) -> TimerOutcome` |

`SimNetwork`는 임의의 패킷 손실 패턴 아래에서 SM을 단위 테스트할 수 있도록 결정론적
인메모리 패킷 손실 주입기를 제공합니다(`vcs/specs/L2-standard/net/quic/` — 모든
RFC 준수 항목마다 `SimNetwork` 기반 시나리오가 있습니다).

## 혼잡 제어 {#congestion-control}

동일한 `CongestionCtrl` 프로토콜을 구현하는 세 가지 알고리즘이 함께 제공됩니다:

```verum
type CongestionCtrl is protocol {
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

- **NewReno** (`core.net.quic.recovery.cc.new_reno`) — RFC 9002 참조 컨트롤러입니다.
  적합성 테스트의 기본 선택입니다. 불변식 V5(`cwnd ≥ 2·MAX_DATAGRAM_SIZE`)는 모든
  윈도우 갱신 시 기계적으로 검증됩니다.
- **CUBIC** (`core.net.quic.recovery.cc.cubic`) — RFC 9438 구현으로, BSD/Linux에
  배포된 알고리즘과 일치합니다. 3차 증가(cubic-growth) 윈도우 함수는 접선이 고정 소수점
  연산으로만 계산되도록 정제되었습니다.
- **BBR** (`core.net.quic.recovery.cc.bbr`) — 대역폭 / 최소 RTT 필터가 포함된
  BBRv1 단계(Startup, Drain, ProbeBw, ProbeRtt)입니다.

다른 `CongestionCtrl` 구현으로 연결 SM을 생성하여 컨트롤러를 교체할 수 있습니다 —
SM은 이에 대해 제네릭입니다.

## 관측 가능성 {#observability}

애플리케이션은 수집한 측정값으로 `QuicStats`를 채웁니다. 누적 합계에는
`set_counter`를 사용하고, 평활화된 RTT 같은 샘플에는 `set_gauge`를 사용하십시오.
두 연산 모두 `core.net.quic.stats`의 타입이 지정된 메트릭 이름을 받습니다. 새
스냅샷은 0으로 시작합니다.

`EndpointStats.merge_connection`은 전달된 스냅샷들의 카운터를 합산합니다.
각 게이지에 대해서는 0이 아닌 가장 최근의 측정값을 유지합니다. 따라서 동일한 누적
스냅샷을 두 번 병합하면 합계가 두 번 계산됩니다. 엔드포인트 카운터와 활성 연결
게이지는 별도로 기록됩니다.

```verum
mount core.net.quic.stats.EndpointStats;
mount core.net.quic.stats_prometheus.render_endpoint;

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

엔드포인트 샘플에는 연결 레이블이 없습니다. 집계 연결 샘플은 `conn="aggregate"`를
사용합니다.

## 테스트 스캐폴딩 {#testing-scaffolding}

- `core.net.quic.transport.SimNetwork` — 손실률, 재정렬 윈도우 및 지연 분포를
  구성할 수 있는 결정론적 인메모리 UDP 대체물.
- RFC 9001 §A.1–§A.5 기지 답안 테스트(Initial 비밀키, Retry 무결성 태그, AES-128 및
  ChaCha20용 헤더 보호 마스크)는 모두 `vcs/specs/L2-standard/net/quic/rfc9001_*_kat.vr`에
  있습니다.
- RFC 9000 §A.1 가변 길이 정수 인코딩 왕복 테스트 — `vcs/specs/L2-standard/encoding/run_quic_varint.vr`을
  참조하십시오.

## 참고 항목 {#see-also}

- [`core.net.h3`](/ko/docs/stdlib/net/http3/) — 이 계층 위에 HTTP/3 + QPACK이 위치합니다.
- [`core.net.tls13`](/ko/docs/stdlib/net/tls/) — `connection_sm`이 CRYPTO 프레임
  경로를 통해 소비하는 TLS 1.3 핸드셰이크 드라이버입니다.
- [`core.net.weft`](/ko/docs/stdlib/net/weft/overview) — 연결 풀, 상태 확인 및
  서킷 브레이커가 이 위에 위치합니다(전송 계층 비의존적).

## 심층 문서 {#deep-dive-pages}

위의 맵은 전체 개요를 제공합니다. 아래의 전용 페이지들은 바이트 단위의 정확한
와이어 레이아웃, 정제 계약 및 KAT 파일 참조와 함께 각 하위 시스템을 다룹니다:

- [프레임 (RFC 9000 §19)](/ko/docs/stdlib/net/quic/frames) — 20개의 모든 프레임
  타입 + DATAGRAM, varint 크기 클래스, ack-eliciting 및 probing 분류.
- [패킷 (RFC 9000 §17)](/ko/docs/stdlib/net/quic/packets) — 긴 헤더 Initial / Handshake
  / 0-RTT / Retry, 짧은 헤더 1-RTT, 버전 협상.
- [암호화 (RFC 9001)](/ko/docs/stdlib/net/quic/crypto) — Initial 비밀키, 헤더 보호
  (AES-ECB + ChaCha20), Retry 무결성 태그.
- [전송 파라미터 (RFC 9000 §18)](/ko/docs/stdlib/net/quic/transport-params) — 19개의
  와이어 파라미터, V9 경계 정리, 인코딩/디코딩 규율.
- [복구 (RFC 9002)](/ko/docs/stdlib/net/quic/recovery) — 손실 감지, RTT 추정기,
  PTO 백오프, NewReno / CUBIC / BBR.

## 상태 {#status}

맵에 나열된 모든 모듈은 순수 Verum 구현을 갖추고 있으며, 적합성 커버리지는 하위
모듈에 따라 다릅니다(적합성 목록에서 `stable`, `partial`, `regression-only` 또는
`unverified`). `unverified` 행은 기록된 적합성 결과가 없음을 의미하며 통과도 실패도
아닙니다. `core-tests/INVENTORY.md`에서 모듈 행을 직접 확인하십시오:

```bash
grep -E '^\| `net/quic' core-tests/INVENTORY.md
```

의무 V1–V10에 대한 정제 정리 파일은 `vcs/specs/L2-standard/` 아래의 세 적합성
디렉터리에 걸쳐 있습니다:

- `net/quic/` — `v3`, `v4`, `v5`, `v6`, `v7`, `v9`
- `net/tls13/` — `v1`, `v2`, `v8`
- `security/x509/` — `v10`

`SimNetwork`는 통합 테스트를 위한 결정론적 리플레이를 제공하며,
`core.net.quic.transport.batch_io`는 Linux에서 `recvmmsg` 및 `sendmmsg`를
노출합니다. CUBIC과 BBR은 RFC 9438 및 draft-ietf-ccwg-bbr을 따릅니다.
