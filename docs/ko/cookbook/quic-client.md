---
title: QUIC 클라이언트
description: "UDP와 TLS 1.3 기반 QUIC v1 서버에 연결하고, 다중화 스트림을 열고, 데이터그램을 교환하며, 오류 처리와 메트릭 내보내기를 수행합니다."
locale: "ko"
canonicalId: "cookbook/quic-client"
canonicalSha256: "69a2301ab8f45a4c"
slug: "/ko/docs/cookbook/quic-client"
---

# QUIC 클라이언트 {#quic-client}

Verum의 순수 Verum QUIC 전송 계층(`core.net.quic`)은 UDP 위에서 RFC 9000, RFC 9001(TLS 1.3 키 스케줄 및 핸드셰이크), RFC 9002(손실 탐지 및 혼잡 제어)를 직접 구현합니다. 라이브 클라이언트 연결에는 `QuicConfig`와 `QuicConnection`을 사용하고, 와이어 수준 매개변수 검사 및 Prometheus 관측 가능성에는 `core.net.quic.transport_params` / `core.net.quic.stats`를 사용하십시오.

## 양방향 스트림으로 연결하고 바이트 교환하기 {#connect-and-exchange-bytes-on-a-bidirectional-stream}

`QuicConfig.client(server_name)`(기본적으로 피어 인증서 검증 활성화)으로 클라이언트 구성을 만들고, ALPN 프로토콜과 흐름 제어 제한을 선택한 뒤, 피어 `SocketAddr`를 해석하여 `QuicConnection.connect(&peer, config).await?`로 연결하십시오:

```verum
mount core.collections.list.{List};
mount core.net.addr.{SocketAddr};
mount core.net.dns.{resolve_async};
mount core.net.quic.{
    ApplicationErrorCode, QuicConfig, QuicConnection, QuicError,
};
mount core.time.duration.{Duration};

async fn quic_echo(host: &Text, port: Int, payload: &[Byte]) -> Result<List<Byte>, Text> {
    let addrs = resolve_async(host, port).await.map_err(|e| f"dns: {e}")?;
    let peer: SocketAddr = addrs.first()
        .ok_or("dns returned no addresses")?;

    let alpn: [Text; 1] = ["echo-v1"];
    let config = QuicConfig.client(host)
        .with_alpn(&alpn)
        .with_initial_max_data(16 * 1024 * 1024)
        .with_initial_max_stream_data_bidi_local(1 * 1024 * 1024)
        .with_initial_max_streams_bidi(100)
        .with_max_idle_timeout(Duration.from_secs(30));

    let conn = QuicConnection.connect(&peer, config)
        .await
        .map_err(|e| f"connect: {e}")?;

    let stream = conn.open_bidi_stream()
        .await
        .map_err(|e| f"open stream: {e}")?;

    stream.write_all(payload).await.map_err(|e| f"write: {e}")?;
    stream.finish().await.map_err(|e| f"finish: {e}")?;

    let mut reply: List<Byte> = [];
    let mut buf: [Byte; 4096] = [0_u8; 4096];
    loop {
        let n = stream.read(&mut buf[..]).await.map_err(|e| f"read: {e}")?;
        if n == 0 {
            break; // 피어가 FIN을 전송함
        }
        reply.extend_from_slice(&buf[..n]);
    }

    conn.close(ApplicationErrorCode.new(0_u64), &"done")
        .await
        .map_err(|e| f"close: {e}")?;

    Result.Ok(reply)
}
```

주요 `QuicConfig` 클라이언트 빌더:

| 빌더 | 동작 |
| --- | --- |
| `QuicConfig.client(server_name)` | SNI `server_name`, `verify_peer = true`, 유휴 타임아웃 30초, 16 MiB 연결 윈도우를 갖춘 클라이언트 역할. |
| `.with_alpn(&[Text])` | ALPN 프로토콜 식별자 추가 (예: `&["h3"]` 또는 `&["my-rpc"]`). |
| `.with_verify_peer(Bool)` | 피어 인증서 검증 활성화 또는 비활성화 (프로덕션에서는 `true` 유지). |
| `.with_initial_max_data(UInt64)` | 바이트 단위의 연결 수준 수신 흐름 제어 윈도우. |
| `.with_initial_max_stream_data_bidi_local(UInt64)` | 로컬에서 연 양방향 스트림의 초기 수신 윈도우. |
| `.with_initial_max_streams_bidi(UInt64)` | 피어가 시작할 수 있는 최대 동시 양방향 스트림 수. |
| `.with_max_idle_timeout(Duration)` | 연결 유휴 타임아웃 (핸드셰이크 완료 제한 시간으로도 작용). |
| `.with_datagrams(Bool)` | RFC 9221 비신뢰성 데이터그램 지원 광고. |
| `.with_early_data(Bool)` | 지원되는 경우 0-RTT 초기 데이터 활성화. |

활성 엔드포인트는 `conn.local_addr()`, `conn.peer_addr()`, `conn.is_established()`로 확인할 수 있습니다.

## 단방향 스트림과 스트림 종료 {#unidirectional-streams-and-stream-termination}

동일 스트림으로 응답이 돌아오지 않는 실행 후 망각(fire-and-forget) 제어 또는 텔레메트리 메시지에는 `conn.open_uni_stream().await?`를 사용하십시오. 각 `QuicStream`은 `stream_id()`, `direction()` (`StreamDirection.Bidirectional` 또는 `StreamDirection.Unidirectional`), `write(&[Byte])`, `write_all(&[Byte])`, `read(&mut [Byte])`, `finish()`, `reset(code)` (`RESET_STREAM`, 송신 측 중단), `stop_sending(code)` (`STOP_SENDING`, 수신 측 중단)을 제공합니다:

```verum
mount core.net.quic.{ApplicationErrorCode, QuicConnection, QuicError};

async fn send_telemetry(conn: &QuicConnection, frame: &[Byte]) -> Result<(), QuicError> {
    let stream = conn.open_uni_stream().await?;
    match stream.write_all(frame).await {
        Result.Ok(()) => stream.finish().await,
        Result.Err(err) => {
            let _ = stream.reset(ApplicationErrorCode.new(1_u64)).await;
            Result.Err(err)
        }
    }
}
```

## 연결 이벤트와 비신뢰성 데이터그램 (RFC 9221) {#connection-events-and-unreliable-datagrams-rfc-9221}

`QuicConfig`에서 `.with_datagrams(true)`로 데이터그램을 활성화하고 `conn.send_datagram(bytes).await?`로 페이로드를 전송하십시오. 피어가 시작한 스트림, 인바운드 데이터그램, 생명주기 알림은 `conn.next_event().await?`를 폴링하여 수신합니다:

```verum
mount core.net.quic.{
    ApplicationErrorCode, ConnectionEvent, QuicConnection, QuicError, StreamDirection,
};

async fn drive_events(conn: &QuicConnection) -> Result<(), QuicError> {
    conn.send_datagram("heartbeat".as_bytes()).await?;

    loop {
        match conn.next_event().await? {
            ConnectionEvent.HandshakeCompleted => {}
            ConnectionEvent.DatagramReceived(bytes) => {
                print(f"datagram ({bytes.len()} bytes)");
            }
            ConnectionEvent.IncomingStream(stream) => {
                let id = stream.stream_id();
                match stream.direction() {
                    StreamDirection.Bidirectional => {
                        let _ = stream.stop_sending(ApplicationErrorCode.new(0_u64)).await;
                    }
                    StreamDirection.Unidirectional => {
                        let mut buf: [Byte; 1024] = [0_u8; 1024];
                        let n = stream.read(&mut buf[..]).await?;
                        print(f"uni stream {id}: {n} bytes");
                    }
                }
            }
            ConnectionEvent.PeerClosed { code, reason } => {
                print(f"peer closed connection ({code}): {reason}");
                break;
            }
            ConnectionEvent.Closed => break,
        }
    }
    Result.Ok(())
}
```

## 오류 처리 {#error-handling}

`core.net.quic.QuicError`는 연결 수립 실패, RFC 9000 §20 전송 오류(`TransportErrorCode`), 애플리케이션 수준 닫기 및 재설정 코드(`ApplicationErrorCode`), 타임아웃을 구분합니다:

| `QuicError` 배리언트 | 의미 |
| --- | --- |
| `ConnectionRefused(Text)` | 피어 또는 로컬 세션 테이블이 연결을 거부함. |
| `HandshakeFailed(Text)` | TLS 1.3 핸드셰이크 또는 인증서 검증 실패. |
| `TransportError { code, frame_type, reason }` | `TransportErrorCode`와 유발 프레임 타입을 담은 RFC 9000 §20.1 전송 오류. |
| `ApplicationError { code, reason }` | 피어가 `ApplicationErrorCode`와 함께 연결을 닫음. |
| `StreamReset { stream_id, code }` | 피어가 `RESET_STREAM`을 통해 `stream_id`를 재설정함. |
| `IdleTimeout` | 피어의 진행 없이 핸드셰이크 또는 유휴 타이머가 만료됨. |
| `StatelessReset` | 피어로부터 상태 비저장 재설정 토큰(stateless reset token)을 수신함 (RFC 9000 §10.3). |
| `VersionMismatch` | 피어가 QUIC v1을 지원하지 않음. |
| `InvalidTransportParameter(Text)` | 형식이 잘못되었거나 범위를 벗어난 피어 전송 매개변수. |
| `Closed` | 닫힌 연결 또는 스트림에서 연산을 시도함. |

## 저수준 전송 매개변수와 `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

QUIC 전송 매개변수를 직접 인코딩하거나 검증할 때(RFC 9000 §18)는 `core.net.quic.transport_params.{TransportParams, encode, decode}` 또는 `core.net.quic.api.QuicClientOptions`를 사용하십시오:

- `QuicClientOptions.default()`는 빈 신뢰 저장소(`TrustStore.empty()`)와 함께 TLS 1.3 제안(offer) 및 `TransportParams.client_defaults()`를 구성합니다.
- `QuicClientOptions.with_system_trust()`는 시스템 신뢰 앵커를 로드하며, `.with_alpn(protocols)`(`List<List<Byte>>`)는 유선 인코딩된 ALPN 제안을 설정합니다.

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

기본 클라이언트 어드버타이즈먼트는 53바이트를 차지합니다: 1 MiB 연결 수신 윈도우, 스트림당 256 KiB, 양방향 100개 및 단방향 100개 스트림, 30초 유휴 타임아웃, 그리고 활성 연결 ID 제한 2개입니다.

:::note{title="QuicConnection 대 core.net.quic.api.QuicClient"}

실제 UDP + TLS 1.3 QUIC 연결에는(위에 나온) `core.net.quic.QuicConnection.connect`를 사용하십시오. 별도의 `core.net.quic.api.QuicClient` 퍼사드는 `core.net.dns.resolve_async`를 통해 호스트 이름을 해석하지만(DNS 실패 시 `QuicClientError.Resolve` 보고), 전송 훅이 UDP 런타임에 연결되어 있지 않아 `QuicClientError.Handshake`를 반환하며 `QuicClient`의 스트림, 데이터그램, 닫기 호출은 `QuicClientError.Closed`를 반환합니다.

:::

## 관측 가능성 {#observability}

관측된 연결 카운터와 게이지를 `QuicStats` 스냅샷에 기록하고 `render_connection`으로 Prometheus 텍스트 노출 형식을 내보내십시오:

```verum
mount core.net.quic.stats.{QuicCounter, QuicGauge, QuicStats};
mount core.net.quic.stats_prometheus.{render_connection};

fn connection_metrics(lost: UInt64, rtt_us: UInt64, cwnd_bytes: UInt64) -> Text {
    let mut stats = QuicStats.new();
    stats.set_counter(QuicCounter.PacketsLost, lost);
    stats.set_gauge(QuicGauge.RttSmoothedUs, rtt_us);
    stats.set_gauge(QuicGauge.CongestionWindowBytes, cwnd_bytes);
    render_connection(&stats, &Text.from("conn-1"))
}
```

렌더링된 샘플에는 연결 레이블 `conn="conn-1"`이 포함됩니다.

## 함께 보기 {#see-also}

- [`core.net.quic`](/ko/docs/stdlib/net/quic/) — 모듈 레퍼런스 및 계약 매트릭스.
- [패킷](/ko/docs/stdlib/net/quic/packets) — QUIC 와이어 형식.
- [전송 매개변수](/ko/docs/stdlib/net/quic/transport-params) — RFC 9000 §18 매개변수 카탈로그.
- [QUIC 서버](/ko/docs/cookbook/quic-server) — QUIC 연결 및 스트림 수락.
- [HTTP/3 클라이언트](/ko/docs/cookbook/h3-client) — `QuicConnection` 위에 구축된 HTTP/3 요청/응답 API.
