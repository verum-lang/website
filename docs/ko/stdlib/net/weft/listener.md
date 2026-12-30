---
sidebar_position: 5
title: "리스너 — 수락 루프, 2단계 종료, SO_REUSEPORT"
description: "공유 수락 루프, 일반 HTTP/1.1 및 TLS 변형을 위한 ConnectionRunner 프로토콜, 우아한 드레인 및 강제 중지, 연결별 태스크 격리, 동시성 예산 강제를 갖춘 TCP 리스너."
status: partial
status_detail: "core-tests/net/weft/listener가 인터프리터에서 통과하며 ListenerConfig 빌더, ConnectionLimiter RAII 드롭 해제 및 PerIpLimiter 상한을 포괄합니다. 완전한 네이티브 소켓 서빙과 정상 종료는 별도의 검증이 필요합니다."
locale: "ko"
canonicalId: "stdlib/net/weft/listener"
canonicalSha256: "3fe75b77d41f3cd1"
slug: "/ko/docs/stdlib/net/weft/listener"
---

# `core.net.weft.listener` {#core-net-weft-listener}

리스너는 바인드(bind) / 수락(accept) 수명 주기를 소유합니다. 연결별 동작은
`ConnectionRunner` 프로토콜을 통해 교체 가능하므로, 동일한 단일 수락 루프가
코드 중복 없이 일반 TCP(`Server<H>.serve()`), TLS 종단(`TlsHttp1Runner<H>`를 통한
`Server<H>.serve_tls(tls)`), 및 사전 지식 기반(prior-knowledge) HTTP/2 평문
(`Http2cRunner<H>`를 통한 `Server<H>.serve_h2c(limits)`) 변형을 모두 구동합니다.

소스 파일: `core/net/weft/listener.vr`.

## 빠른 시작 {#quick-start}

우아한 드레인(drain) 타이밍, `SO_REUSEPORT`, 그리고 IP당 동시성 제한으로 `ListenerConfig`를 구성합니다:

```verum
mount core.net.weft.listener.{ListenerConfig};

fn main() {
    let cfg = ListenerConfig.default()
        .with_drain_grace_ms(15_000)
        .with_reuseport(true)
        .with_per_ip_max(50);
    assert_eq(cfg.max_connections(), 10_000);
    print(f"weft listener ok: max_conn={cfg.max_connections()}\n");
}
```

## API 요약 {#api-summary}

| 심볼 | 역할 | 주요 동작 |
|---|---|---|
| `ListenerConfig` | 수락 루프 및 드레인 구성 | `default()`는 최대 10,000개 연결, 30초 드레인 유예, IP당 100개 상한을 설정합니다. 빌더 `with_drain_grace_ms`, `with_reuseport`, `with_per_ip_max`, `with_io_uring_strategy`를 제공합니다. |
| `ConnectionRunner` | 교체 가능한 연결별 프로토콜 | `run(&self, stream, peer)`는 수락된 연결을 구동하며, `refuse_overloaded(&self, stream)`은 예산 소진 시 연결을 거부합니다. |
| `PlainHttp1Runner<H>` / `TlsHttp1Runner<H>` / `Http2cRunner<H>` | 내장 프로토콜 러너 | 평문 HTTP/1.1(과부하 시 1초 제한 `503` 작성기를 스폰), TLS 종단 HTTP/1.1, 및 사전 지식 기반 h2c 스캐폴드(현재 `501 Not Implemented` 반환)입니다. |
| `ConnectionLimiter` / `affine ConnectionTicket` / `PerIpLimiter` | 동시성 예산 기본 요소 | 드롭 시 RAII 해제가 적용되는 전역 및 IP당 활성 연결 카운터입니다. |

:::caution{title="리스너 및 종료 테스트 커버리지"}

집중 테스트된 인터프리터 및 네이티브 제어 항목은 `Shared<AtomicBool>` 및
`Shared<AtomicInt>`를 통해 저장된 값을 보존합니다. 이러한 원자적(atomic) 검사는
완전한 리스너, 취소 또는 종료 수명 주기를 입증하지는 않습니다.

인터프리터 HTTP 제어 항목은 바이너리 응답, 헤더 마감 시한 및 읽기 전 취소를 다룹니다.
뮤텍스 가드 수명(mutex guard lifetime)은 아직 불완전하며, 네이티브 취소 전파 및
종단 간 서빙에는 별도의 검증이 필요합니다. 아래 API는 이러한 제한이 적용되는 계약으로
다루어야 합니다. [비동기 백엔드 커버리지](/ko/docs/stdlib/async#backend-coverage) 및
[가드 수명](/ko/docs/language/async-concurrency#mutex-rwlock)을 참조하십시오.
:::

## `ListenerConfig` {#listenerconfig}

`ListenerConfig.default()`는 10,000개 연결 제한, 기본 HTTP/1 연결 설정,
30초 드레인(drain) 유예 기간 및 IP당 100개 제한을 사용합니다.
`max_connections()`는 설정된 연결 제한을 읽습니다.

`WeftApp`에서 `with_max_connections(n)`, `with_connection_config(cfg)` 및
`with_listener_config(cfg)`는 연결 예산과 연결별 설정을 구성합니다
(`listener_config()`는 결과 설정을 대여합니다).
`ListenerConfig`에서는 `with_drain_grace_ms`, `with_reuseport`, `with_per_ip_max` 및
`with_io_uring_strategy`가 우아한 종료(graceful shutdown), 포트 공유, 피어별 제한
및 Linux 수락 전략 선택을 구성합니다.

## `ConnectionRunner` — 교체 가능한 연결별 전략 {#connectionrunner-pluggable-per-connection-strategy}

```verum
public type ConnectionRunner is protocol {
    /// 수락된 하나의 연결을 완료까지 구동합니다. 스트림을 소유합니다.
    async fn run(&self, stream: TcpStream, peer: SocketAddr);

    /// 리스너 수준의 예산이 소진되어 연결을 거부합니다.
    /// 수락 루프 내부에서 동기적으로 호출되며, 스폰된 태스크가 아닌
    /// 수락 태스크에서 실행됩니다.
    async fn refuse_overloaded(&self, stream: TcpStream);
};
```

구현자는 다음을 결정합니다:

- 소켓을 TLS 또는 다른 전송으로 감쌀지 여부,
- 어떤 프로토콜로 통신할지(HTTP/1.1, ALPN을 통한 HTTP/2, WebSocket),
- 과부하로 거부된 클라이언트에게 무엇을 응답할지.

표준 라이브러리에는 두 가지 HTTP/1.1 구현체가 기본 제공됩니다:

- `PlainHttp1Runner<H>` — 평문 HTTP/1.1, 최소한의 `503 Service Unavailable`로 과부하를 거부합니다.
- `TlsHttp1Runner<H>` — HTTP/1.1 이전에 스트림을 TLS로 감싸며, 과부하 소켓은 조용히 드롭합니다(평문으로 통신할 수 없음).

여기에 사전 지식 기반(prior-knowledge) HTTP/2 평문 연결을 위한 `Http2cRunner<H>`가
추가됩니다(24바이트 HTTP/2 클라이언트 프리페이스(preface)를 직접 읽으며, 현재는 `app`을
디스패치하지 않고 `501 Not Implemented`로 응답하는 스캐폴드입니다).

### `PlainHttp1Runner<H>` {#plainhttp1runner}

```verum
public type PlainHttp1Runner<H> is {
    app: Shared<H>,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    connection_cfg: ConnectionConfig,
};

implement<H: Handler + Send + Sync + 'static> PlainHttp1Runner<H> {
    public fn new(
        app: Shared<H>,
        token: CancellationToken,
        draining: Shared<AtomicBool>,
        connection_cfg: ConnectionConfig,
    ) -> PlainHttp1Runner<H>;
}
```

`PlainHttp1Runner<H>`는 `ConnectionRunner`, `Clone` 및 (`H: Send + Sync`인 경우)
`Send`와 `Sync`를 구현합니다. `run`은 `core.net.weft.connection`의 `serve_http1`을
호출합니다. `refuse_overloaded`는 새 수락(accept)을 지연시키지 않고 고정된
`503 Service Unavailable` 응답을 쓰기 위해 1,000 ms 시간 초과가 설정된 분리(detached)
태스크를 스폰합니다.

## `accept_loop` — 모든 Weft 서버 변형을 위한 공유 코어 {#acceptloop-shared-core-for-every-weft-server-variant}

```verum
public async fn accept_loop<R: ConnectionRunner + Clone + Send + Sync + 'static>(
    listener: TcpListener,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    runner: R,
) -> Result<(), Text>;
```

러너에 대해 제네릭으로 작성되어 단형화(monomorphisation)를 통한 무비용 다형성을 제공하며
핫 패스에 박싱된(boxed) 프로토콜 객체가 없습니다. 루프 동작:

1. 취소 토큰을 확인하고 취소되었으면 중단합니다.
2. `draining` 플래그를 확인하고 드레인이 요청되었으면 중단합니다.
3. `listener.accept_cancellable(&token)`을 호출합니다. 취소 이외의 오류(`EMFILE` 등) 발생 시
   재시도 전 10 ms 동안 대기(sleep)합니다.
4. 성공 시 수락 루프는 자체 맵에서 피어를 조회하고 피어별 슬롯을 획득한 다음 전역 연결 슬롯을 획득합니다.
   거부된 연결은 `runner.refuse_overloaded`로 전달됩니다.
5. 연결 태스크는 티켓과 핸들러를 공유하는 러너를 받습니다. 티켓을 드롭하면 카운터가 해제됩니다.
   피어 맵은 수락 루프에 유지됩니다.

루프가 종료된 후에는 드레인합니다: `drain_grace_ms`까지 가용 연결들이 완료되기를 기다립니다(폴 기반, 50 ms 틱).

## `Server<H>` — 일반 TCP HTTP/1.1 서버 {#server-plain-tcp-http-1-1-server}

```verum
public type Server<H> is {
    listener: TcpListener,
    app: Shared<H>,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
};

implement<H: Handler + Send + Sync + 'static> Server<H> {
    /// TCP 리스너를 바인딩하고 주어진 핸들러로 감쌉니다.
    /// config.reuseport를 준수합니다.
    public fn bind(addr: Text, app: H, config: ListenerConfig)
        -> Result<Server<H>, Text>

    public fn local_addr(&self) -> Result<SocketAddr, Text>
    public fn shutdown_token(&self) -> CancellationToken
    public fn drain_handle(&self) -> Shared<AtomicBool>

    /// 우아한 드레인: 새 연결 수락을 중단하고 keep-alive 연결에
    /// 다음 응답 시 `Connection: close`를 기록하도록 신호를 보냅니다.
    public fn begin_drain(&self)

    /// 전체 종료: 드레인 및 토큰 취소. 실행 중인 핸들러는
    /// 다음 await 지점에서 취소를 관찰합니다.
    public fn shutdown(&self)

    /// 토큰이 발동하거나 리스너가 드레인될 때까지 일반 HTTP/1.1을 실행합니다.
    public async fn serve(self) -> Result<(), Text>

    /// `TlsHttp1Runner<H>`를 사용하여 TLS 종단 HTTP/1.1을 실행합니다.
    public async fn serve_tls(self, tls: TlsConfig) -> Result<(), Text>

    /// `Http2cRunner<H>`를 사용하여 사전 지식 기반 HTTP/2 평문을 실행합니다.
    public async fn serve_h2c(self, limits: Http2Limits) -> Result<(), Text>
}
```

## WebSocket 연결 {#websocket-connections}

`WsServer.bind(addr, handler, listener_cfg, ws_cfg)`는 하나의 핸들러에 대한 소유권을 가집니다.
수락된 각 연결은 자체 `WsSession`을 해당 핸들러의 `on_connect` 메서드에 전달합니다.
따라서 핸들러에 저장된 카운터는 해당 서버가 처리한 모든 세션을 관찰합니다.
핸들러 타입은 `WsHandler`, `Send` 및 `Sync`를 구현해야 하며 `'static`을 충족해야 합니다.
이 타입은 `Clone` 구현이 없는 상태를 보유할 수 있습니다.

## 2단계 종료 {#two-phase-shutdown}

1단계 — `begin_drain()`:

- `draining` 플래그가 `true`로 전환됩니다.
- 수락 루프는 각 반복의 시작점에서 플래그를 확인하고 중단합니다.
- 기존 keep-alive 연결은 다음 HTTP/1.1 메시지에서 플래그를 감지하고 응답에
  `Connection: close`를 기록하여 클라이언트가 한 번 더 왕복한 뒤 깔끔하게 연결을 끊도록 합니다.

2단계 — `shutdown()`:

- `begin_drain()`을 호출합니다.
- 취소 토큰을 취소합니다.
- 이미 실행 중인 연결 태스크는 복제된 리스너 토큰을 통해 다음 취소 인식(cancellation-aware)
  `.await` 지점에서 취소를 관찰합니다.
- 최대 `drain_grace_ms` 동안(50 ms 간격) 폴링한 후에도 분리된 연결 태스크가 아직
  종료되지 않았더라도 `accept_loop`는 `Result.Ok(())`를 반환합니다.

이 두 단계는 운영자에게 선택지를 제공합니다: 소프트 드레인(새 연결 없음, 가용 작업 완료) 대
하드 스톱(유예 기간 후 모든 항목 취소).

## `SO_REUSEPORT` 블루/그린 핸드오프 {#soreuseport-blue-green-handoff}

`.with_reuseport(true)`로 구성하면(`ListenerConfig.reuseport`는 비공개입니다)
`ListenerConfig.bind_listener`가 `TcpListener.bind_reuseport`를 통해 바인딩하여
여러 프로세스가 동일한 포트를 바인딩할 수 있게 합니다. 패턴:

1. 새 프로세스가 `reuseport: true`로 시작합니다. 구 프로세스와 새 프로세스 모두 동시에 수락합니다.
2. 새 프로세스가 준비 완료를 알리면 구 프로세스가 드레인을 시작합니다.
3. 구 프로세스가 가용한 모든 연결을 드레인한 후 종료합니다.
4. 이제 새 프로세스가 포트를 소유합니다.

드롭되는 연결이 없으며 리스너 공백도 없습니다.

QUIC / UDP의 경우 유사한 패턴으로 eBPF 연결 ID 라우터를 사용하여 기존 QUIC 연결은
구 프로세스로 계속 전달되고 새 연결은 새 프로세스로 이동하게 합니다. QUIC용 eBPF 연결 ID
라우팅 지원은 아직 구현되지 않았습니다.

## 취소 전파 {#cancellation-propagation}

연결의 수명은 다음에 의해 제한됩니다:

- 리스너 수준의 취소 토큰(`shutdown()`),
- `serve_http1` 내부의 `read_until`이 강제하는 연결별 `ConnectionConfig.idle_deadline_ms`,
- 요청별 `TimeoutLayer.ms(N)`,
- 프로토콜 수준 오류(RST, GOAWAY).

리스너의 토큰은 스폰된 모든 연결 태스크로 복제됩니다. 리스너 수준 토큰이 취소되면
모든 가용 연결이 다음 `.await` 지점에서 이를 확인합니다 — `read_cancellable`,
`write_cancellable`, 채널 수신, 타이머 대기 모두 이 토큰을 검사합니다.
이는 의도된 전파 경계이며, 완전한 네이티브 종료 및 정리 정확성은 여전히 위의
커버리지 제한의 적용을 받습니다.

## 알려진 제한 사항 {#known-limitations}

- 위의 집중된 원자적 및 인터프리터 HTTP 검사는 완전한 네이티브 서빙 또는 종료 정확성을 입증하지는 않습니다(위 주의 사항 참고).
- Linux에서의 `io_uring` 다중 샷(multi-shot) 수락, 등록된 고정 버퍼 및 제로 카피 전송에는 추가 커널 내장 함수(intrinsics)가 필요합니다.
- 무중단 블루/그린 UDP/QUIC 재시작을 위한 eBPF 연결 ID 라우팅은 구현되지 않았습니다.

## 관련 문서 {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [연결 — HTTP/1.1 파이프라인](./connection)
- [WeftApp](./overview)
