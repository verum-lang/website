---
title: "QUIC 서버"
description: "TLS 1.3 자격 증명으로 QuicListener를 바인딩하고, 동시 QUIC 연결과 다중화된 스트림을 수락하며, 데이터그램을 처리하고 엔드포인트 메트릭을 내보냅니다."
locale: "ko"
canonicalId: "cookbook/quic-server"
canonicalSha256: "6c341c54298f0f9a"
slug: "/ko/docs/cookbook/quic-server"
---

# QUIC 서버 {#quic-server}

순수 Verum TLS 1.3 종단을 사용하여 UDP 위에서 RFC 9000 / RFC 9001 QUIC v1 연결을 수락하려면 `core.net.quic`의 `QuicConfig.server()`와 `QuicListener`를 사용하십시오. HTTP/3 서비스의 경우에는 대신 [`HTTP/3 서버`](/ko/docs/cookbook/h3-server)를 기반으로 구축하십시오.

## 자격 증명 로드 및 `QuicListener` 바인딩 {#load-credentials-and-bind-quiclistener}

`core.io.file.read_to_string`으로 PEM 인증서(또는 `Certificate.from_pem_chain`을 통한 체인)와 개인 키를 로드하여 `QuicConfig.server()`에 연결하고, ALPN 및 흐름 제어 제한을 구성한 뒤 UDP `SocketAddr`에 바인딩합니다:

```verum
mount core.io.file.{read_to_string};
mount core.net.addr.{SocketAddr};
mount core.net.quic.{
    ApplicationErrorCode, ConnectionEvent, QuicConfig, QuicConnection,
    QuicError, QuicListener, QuicStream, StreamDirection,
};
mount core.security.x509.credential.{Certificate, PrivateKey};
mount core.time.duration.{Duration};

fn build_server_config(cert_path: &Text, key_path: &Text) -> Result<QuicConfig, Text> {
    let cert_pem = read_to_string(cert_path).map_err(|e| f"read cert: {e}")?;
    let key_pem  = read_to_string(key_path).map_err(|e| f"read key: {e}")?;

    let certs = Certificate.from_pem_chain(&cert_pem).map_err(|e| f"parse cert: {e}")?;
    let key   = PrivateKey.from_pem(&key_pem).map_err(|e| f"parse key: {e}")?;

    let alpn: [Text; 1] = ["echo-v1"];
    let mut config = QuicConfig.server()
        .with_private_key(key)
        .with_alpn(&alpn)
        .with_initial_max_data(16 * 1024 * 1024)
        .with_initial_max_streams_bidi(128)
        .with_max_idle_timeout(Duration.from_secs(30))
        .with_datagrams(true);

    for cert in certs {
        config = config.with_certificate(cert);
    }
    Result.Ok(config)
}

async fn run_quic_echo_server(bind_addr: &Text, config: QuicConfig) -> Result<(), Text> {
    let addr = SocketAddr.from_text(bind_addr).map_err(|e| f"addr: {e}")?;
    let listener = QuicListener.bind(&addr, config)
        .await
        .map_err(|e| f"bind: {e}")?;

    print(f"QUIC listening on {listener.local_addr()}");

    nursery(on_error: wait_all) {
        loop {
            match listener.accept().await {
                Result.Ok((conn, peer)) => {
                    spawn handle_connection(conn, peer);
                }
                Result.Err(QuicError.Closed) => break,
                Result.Err(err) => {
                    print(f"accept error: {err}");
                }
            }
        }
    }
    Result.Ok(())
}
```

`QuicListener`는 `affine` 리소스이며, `Drop` 구현이 스코프를 벗어날 때 자동으로 기반 리스너를 닫고 UDP 소켓을 해제합니다.

## 수신 스트림 및 데이터그램 처리 {#handle-incoming-streams-and-datagrams}

수락된 각 `QuicConnection`은 `conn.next_event().await`를 통해 다중화된 스트림과 RFC 9221 데이터그램을 전달합니다. 각 `IncomingStream`마다 연결별 `nursery` 내부에 자식 태스크를 생성하여, 독립적인 스트림들이 HOL(head-of-line) 블로킹 없이 진행되도록 하십시오:

```verum
async fn handle_connection(conn: QuicConnection, peer: SocketAddr) {
    nursery(on_error: wait_all) {
        loop {
            match conn.next_event().await {
                Result.Ok(ConnectionEvent.HandshakeCompleted) => {}
                Result.Ok(ConnectionEvent.IncomingStream(stream)) => {
                    match stream.direction() {
                        StreamDirection.Bidirectional => {
                            spawn echo_bidi_stream(stream);
                        }
                        StreamDirection.Unidirectional => {
                            spawn drain_uni_stream(stream);
                        }
                    }
                }
                Result.Ok(ConnectionEvent.DatagramReceived(data)) => {
                    let _ = conn.send_datagram(data.as_slice()).await;
                }
                Result.Ok(ConnectionEvent.PeerClosed { code, reason }) => {
                    print(f"{peer} closed ({code}): {reason}");
                    break;
                }
                Result.Ok(ConnectionEvent.Closed) => break,
                Result.Err(err) => {
                    print(f"{peer} error: {err}");
                    break;
                }
            }
        }
    }
}

async fn echo_bidi_stream(stream: QuicStream) {
    let mut buf: [Byte; 4096] = [0_u8; 4096];
    loop {
        match stream.read(&mut buf[..]).await {
            Result.Ok(0) => {
                let _ = stream.finish().await;
                break;
            }
            Result.Ok(n) => {
                if stream.write_all(&buf[..n]).await.is_err() {
                    let _ = stream.reset(ApplicationErrorCode.new(1_u64)).await;
                    break;
                }
            }
            Result.Err(_) => break,
        }
    }
}

async fn drain_uni_stream(stream: QuicStream) {
    let mut buf: [Byte; 4096] = [0_u8; 4096];
    loop {
        match stream.read(&mut buf[..]).await {
            Result.Ok(0) | Result.Err(_) => break,
            Result.Ok(_) => {}
        }
    }
}
```

## 정상 종료 및 오류 처리 {#graceful-close-and-error-handling}

애플리케이션 오류 코드와 사유 문자열을 지정하여 개별 연결을 명시적으로 닫으십시오:

```verum
mount core.net.quic.{ApplicationErrorCode, QuicConnection, QuicError};

async fn close_gracefully(conn: &QuicConnection) -> Result<(), QuicError> {
    conn.close(ApplicationErrorCode.new(0_u64), &"server shutting down").await
}
```

스트림별 오류를 처리할 때는 연결 전체를 끊지 않고 피어의 스트림 중단을 처리하기 위해 `QuicError.StreamReset { stream_id, code }`를 매칭하십시오. 반면 `QuicError.IdleTimeout`, `QuicError.StatelessReset`, `QuicError.TransportError`, `QuicError.Closed`는 연결 자체가 종료되었음을 나타냅니다.

## 저수준 전송 파라미터와 `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

실제 소켓과 독립적으로 RFC 9000 §18 서버 전송 파라미터를 검사하거나 인코딩하려면 `TransportParams.server_defaults()`와 `core.net.quic.transport_params.encode`를 사용하십시오:

```verum
mount core.collections.list.{List};
mount core.net.quic.transport_params.{TransportParams, encode};

fn main() {
    let params = TransportParams.server_defaults();
    let mut wire: List<Byte> = [];
    encode(&params, &mut wire);
    print(wire.len());
}
```

기본 서버 어드버타이즈먼트는 53바이트를 차지합니다: 10 MiB 연결 수신 윈도우, 스트림당 1 MiB, 양방향 128개 및 단방향 128개 스트림, 30초 유휴 타임아웃, 4개의 활성 연결 ID 제한.

(HSM과 같은) 사용자 지정 서명 백엔드의 경우, `core.net.quic.api`의 `QuicServerOptions.from_cert(chain, signer)`는 리프(leaf)부터 시작하는 DER 인증서 체인(`List<List<Byte>>`)과 `Heap<dyn CertSigner>`(`core.net.tls13.handshake.server_sm`)를 받으며 `.with_alpn(protocols)` 및 `.transport_params()`를 제공합니다.

:::note{title="QuicListener 대 core.net.quic.api.QuicServer"}

실제 UDP + TLS 1.3 QUIC 서버를 바인딩하려면 위에 나온 `core.net.quic.QuicListener.bind`를 사용하십시오. 별도의 `core.net.quic.api.QuicServer` 퍼사드는 `SocketAddr.from_text`로 주소를 파싱하지만 리스너 전송 훅이 UDP 런타임에 연결되어 있지 않아 `QuicServerError.Bind`를 반환합니다. `QuicServer`의 `accept()`는 `QuicServerError.Closed`를 반환하며 `accept_loop(handler)`는 `QuicServerError.Closed`에서 중지됩니다.

:::

## 관측 가능성 {#observability}

연결별 스냅샷과 엔드포인트 카운터(`EndpointCounter.ConnectionsOpened`, `ConnectionsClosed`, `StatelessResetsEmitted`, `VersionNegotiationsSent`, `RetriesEmitted`, `AmplificationLimitHits`, `DatagramsDroppedUntracked`)를 집계하려면 `EndpointStats` 값(`core.net.quic.stats`)을 유지하십시오. `render_endpoint`로 Prometheus 텍스트 형식을 렌더링합니다:

```verum
mount core.net.quic.stats.{EndpointCounter, EndpointStats, QuicStats};
mount core.net.quic.stats_prometheus.{render_endpoint};

fn record_closed_connection(
    endpoint: &mut EndpointStats,
    final_stats: &QuicStats,
    closed_total: UInt64,
    active: UInt64,
) -> Text {
    endpoint.merge_connection(final_stats);
    endpoint.set_counter(EndpointCounter.ConnectionsClosed, closed_total);
    endpoint.set_active_connections(active);
    render_endpoint(endpoint)
}
```

`render_endpoint`는 `verum_quic_endpoint_*` 아래의 엔드포인트 수준 시계열을 방출한 뒤 `conn="aggregate"` 레이블이 붙은 집계 연결 메트릭을 이어서 출력합니다.

## 함께 보기 {#see-also}

- [`core.net.quic`](/ko/docs/stdlib/net/quic/) — 모듈 레퍼런스.
- [전송 파라미터](/ko/docs/stdlib/net/quic/transport-params) — 서버의 `EncryptedExtensions`에서 어드버타이즈되는 항목.
- [TLS 1.3 핸드셰이크](/ko/docs/stdlib/net/tls/handshake) — 각 핸드셰이크를 구동하는 서버 상태 머신.
- [QUIC 클라이언트](/ko/docs/cookbook/quic-client) — 클라이언트에서 연결하고 스트림 열기.
- [HTTP/3 서버](/ko/docs/cookbook/h3-server) — QUIC 위에서 HTTP/3 및 Weft 앱 서비스하기.
