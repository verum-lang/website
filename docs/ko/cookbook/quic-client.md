---
title: QUIC 클라이언트
description: QUIC 클라이언트 어드버타이즈먼트를 구성하고 전송 매개변수를 인코딩합니다.
locale: "ko"
canonicalId: "cookbook/quic-client"
canonicalSha256: "d19032c8a974f756"
slug: "/ko/docs/cookbook/quic-client"
---

# QUIC 클라이언트 {#quic-client}

`QuicClientOptions.default()`는 클라이언트의 TLS 1.3 제안(offer)과 QUIC 전송 매개변수를 구성합니다. 기본 신뢰 저장소는 비어 있습니다(`TrustStore.empty()`). 시스템 신뢰 앵커를 요청하려면 `QuicClientOptions.with_system_trust()`를 사용하고, 제안할 유선 인코딩된 애플리케이션 프로토콜을 설정하려면 `with_alpn(protocols)`(`List<List<Byte>>`)를 사용하십시오.

## 클라이언트 어드버타이즈먼트 인코딩하기 {#encode-the-client-advertisement}

```verum
mount core.collections.list.{List};
mount core.net.quic.api.{QuicClientOptions};
mount core.net.quic.transport_params.{encode};

fn main() {
    let opts = QuicClientOptions.default();
    let mut wire: List<Byte> = [];
    encode(opts.transport_params(), &mut wire);
    print(wire.len());
}
```

인코딩된 어드버타이즈먼트는 53바이트를 차지합니다. 이는 피어에게 1 MiB의 연결 수신 윈도우와 각 스트림당 256 KiB를 허용합니다. 초기 스트림 개수는 양방향 100개, 단방향 100개입니다. 유휴 타임아웃은 30초이며 활성 연결 ID 제한은 2개입니다.

## 연결하기 {#connecting}

`QuicClient.connect(authority, opts).await`는 `authority`(`"host:port"`, 생략 시 기본 포트 443)를 분리하고 `core.net.dns.resolve_async`를 통해 주소를 해석합니다. 해석 오류는 `QuicClientError.Resolve`를 생성합니다. 해석 이후에는 UDP/TLS 클라이언트 핸드셰이크 전송 계층을 사용할 수 없으므로 상위 수준 퍼사드가 `QuicClientError.Handshake`를 보고합니다. 협상된 연결과 피어 흐름 제어 크레딧이 존재하기 전까지는 스트림 열기(`open_bidi_stream`, `open_uni_stream`), 데이터그램 전송(`send_datagram`), 닫기(`close`) 모두 `QuicClientError.Closed`를 반환합니다.

## 관측 가능성 {#observability}

애플리케이션이 수집한 측정값을 `QuicStats` 스냅샷에 기록하십시오. 카운터는 관측된 누적 합계를 보유합니다. 게이지는 마이크로초 단위의 평활화된 RTT(smoothed RTT)와 바이트 단위의 혼잡 윈도우 같은 개별 측정값을 보유합니다.

```verum
mount core.net.quic.stats.{QuicStats, QuicCounter, QuicGauge};
mount core.net.quic.stats_prometheus.render_connection;

fn connection_metrics(lost: UInt64, rtt_us: UInt64, cwnd_bytes: UInt64) -> Text {
    let mut stats = QuicStats.new();
    stats.set_counter(QuicCounter.PacketsLost, lost);
    stats.set_gauge(QuicGauge.RttSmoothedUs, rtt_us);
    stats.set_gauge(QuicGauge.CongestionWindowBytes, cwnd_bytes);
    render_connection(&stats, &Text.from("conn-1"))
}
```

렌더링된 샘플에는 `conn="conn-1"` 연결 레이블이 포함됩니다.

## 관련 문서 {#see-also}

- [`core.net.quic`](/ko/docs/stdlib/net/quic/) — 모듈 레퍼런스 및 정제 계약 매트릭스.
- [패킷](/ko/docs/stdlib/net/quic/packets) — QUIC 유선 형식.
- [`core.net.h3.client`](/ko/docs/stdlib/net/http3/) — 이 위에 구축된 HTTP/3 요청/응답 API.
