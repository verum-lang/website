---
sidebar_position: 9
title: "Transport — 바이트 양방향 프로토콜"
description: "WeftTransport — 취소 인식 읽기, 단계별 마감 시간 및 TcpStream 구체 구현을 지원하는 List<Byte> 기반 추상 바이트 양방향 프로토콜."
status: partial
status_detail: "core-tests/net/weft/transport가 인터프리터에서 통과하며 read_deadline, read_deadline_elapsed 경계 의미론 및 WeftReadError 포매팅을 포괄합니다. 실제 소켓 WeftTransport I/O와 네이티브 AOT 동등성은 별도의 검증이 필요합니다."
locale: "ko"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "ef30631607e4ed63"
slug: "/ko/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

HTTP/1.1 연결 파이프라인이 일반 TCP, TLS로 감싼 TCP 및 기타 바이트 양방향
캐리어 위에서 일관되게 동작하도록 연결하는 계층입니다.

소스: `core/net/weft/transport.vr`.

## 빠른 시작 {#quick-start}

`read_deadline`으로 선택적 단계 마감 시한을 계산하고 `Instant.now()` 기준으로 경과했는지 확인합니다:

```verum
mount core.net.weft.transport.{read_deadline, read_deadline_elapsed};
mount core.time.instant.{Instant};

fn main() {
    let no_deadline = read_deadline(0);
    assert(no_deadline.is_none());
    let deadline = read_deadline(5_000);
    assert(deadline.is_some());
    assert(!read_deadline_elapsed(deadline, Instant.now()));
    print("weft transport deadline ok\n");
}
```

## `WeftTransport` — 바이트 양방향 프로토콜 {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// 로깅, 추적 및 접근 목록을 위한 피어 주소.
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// 한 번의 논블로킹 읽기 시도를 수행합니다. Pending은 `buf`를
    /// 변경하지 않고 그대로 두며, 시도 사이에 취소 및 마감 시간이
    /// 계속 관측될 수 있도록 또 다른 폴링을 요청합니다.
    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>>;

    /// 취소 가능한 읽기입니다. 바깥쪽 Result는 취소 채널이고,
    /// 안쪽 Result는 일반 읽기 결과입니다. 연결 파이프라인은
    /// 리스너의 종료 토큰이 유한 시간 내에 가용 읽기에 도달할 수 있도록 이를 구동합니다.
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// 한 번의 쓰기 시도를 수행하고 수락된 바이트 수를 보고합니다.
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// 프레임의 소유권을 가져와 모든 바이트가 기록되면 성공을 반환합니다.
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// 쓰기 방향을 반닫기(half-close)합니다. 의미 있는 종료가 없는
    /// 전송 계층(vsock 루프백, 인메모리 모의 객체)에서는 no-op이 허용됩니다.
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

구현체는 `read_cancellable`에서 **반드시** 취소를 인식해야 합니다 — 이것이
리스너의 종료 토큰이 유한 시간 내에 가용 읽기에 도달할 수 있게 해 줍니다.

`write_async`와 `write_frame`은 취소를 무시할 수 있습니다 — 일단 쓰기가
시작된 응답은 완료되어야 합니다. 우아한 종료(graceful shutdown)의 강제
중단 단계가 멈춘 쓰기에 대한 안전밸브 역할을 합니다.

## 단계별 마감 시간 및 `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

`WeftTransport`와 함께 `core.net.weft.transport`는 명시적 마감 시간 인식 및
취소 가능한 폴링 프리미티브를 제공합니다:

```verum
// `Display`와 `Debug`를 구현합니다.
public type WeftReadError is
    | Io(IoError)
    | Cancelled(CancellationError)
    | TimedOut;

public fn read_deadline(ms: Int) -> Maybe<Instant>;
public fn read_deadline_elapsed(deadline: Maybe<Instant>, now: Instant) -> Bool;

// 네 개의 필드는 모두 비공개입니다. `read_until(...)`을 통해 생성하십시오.
// `Future<Output = Result<Int, WeftReadError>>`를 구현합니다.
public type WeftReadFuture<T: WeftTransport> is {
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
    deadline: Maybe<Instant>,
};

public fn read_until<T: WeftTransport>(
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
    deadline: Maybe<Instant>,
) -> WeftReadFuture<T>;

public async fn transport_read_cancellable<T: WeftTransport>(
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
) -> Result<Result<Int, IoError>, CancellationError>;
```

`read_deadline(ms)`는 양의 밀리초 예산을 절대 단조 `Instant`로 변환합니다(`0` 또는
음수 값은 예산을 비활성화하는 `Maybe.None`을 반환합니다). `read_until`을 통해
`WeftReadFuture`를 생성할 때는 I/O가 수행되지 않습니다. 각 `poll`마다 먼저
`token.throw_if_cancelled()`를 확인하고, 그다음 `read_deadline_elapsed(deadline, Instant.now())`를
확인한 뒤에야 `poll_transport_read`를 호출하므로, 취소가 준비 완료 또는 마감 시간
만료와 동시에 발생하면 취소가 우선합니다. `transport_read_cancellable`은
`Maybe.None`과 함께 `read_until`을 중첩된 `Result<Result<Int, IoError>, CancellationError>`
형태로 어댑트합니다.

## `TcpStream` 구현 {#blanket-impl-for-tcpstream}

```verum
mount core.net.tcp.{TcpStream, Shutdown};

implement WeftTransport for TcpStream {
    fn peer_addr(&self) -> Result<SocketAddr, IoError> {
        self.peer_addr()
    }

    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>> {
        self.poll_read(cx, buf)
    }

    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError> {
        transport_read_cancellable(self, buf, token).await
    }

    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError> {
        self.write_async(buf).await
    }

    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError> {
        self.write_all_bytes(bytes.as_slice()).await
    }

    async fn shutdown_write(&mut self) -> Result<(), IoError> {
        self.shutdown(Shutdown.Write)
    }
}
```

프로토콜을 `core.net.tcp`와 별도로 정의함으로써 `TcpStream`은 구체 구현을 통해
`WeftTransport`를 채택하고, TLS 어댑터와 사용자 지정 전송 계층에는 단일 바인딩
지점을 제공할 수 있습니다.

## 기타 구현체 {#other-implementors}

| 타입 | 모듈 | 비고 |
|---|---|---|
| `TcpStream` | `core.net.tcp` | `core.net.weft.transport`의 구체 구현. |
| `TlsTransport` | `core.net.weft.tls` | 수립된 `TlsStream`을 HTTP 및 WebSocket 실행기에 노출합니다. |
| 사용자 지정 / 모의 전송 계층 | 사용자 또는 테스트 코드 | `WeftTransport`를 구현하는 모든 타입(예: 테스트용 인메모리 파이프)이 `serve_http1` 및 `WsSession`과 함께 동작합니다. |

Unix 도메인 소켓(`UnixStream`), vsock 및 QUIC 양방향 스트림용 `WeftTransport`
구현은 `core.net.weft`에 포함되어 있지 않습니다.

## 바이트 타입 버퍼 {#byte-typed-buffers}

`WeftTransport`는 `poll_transport_read`, `read_cancellable`, `write_async` 및
`write_frame` 전반에서 `List<Byte>`를 종단 간 전달하며, `await`당 원소 변환 없이
`AsyncRead` 및 `AsyncWrite`와 직접 일치합니다.

## 취소 계약 {#cancellation-contract}

`read_cancellable`에서 바깥쪽 `Result<_, CancellationError>`는 취소를 전달합니다.
토큰이 발화하면 `WeftReadFuture.poll`은 `Poll.Ready(Result.Err(WeftReadError.Cancelled(reason)))`을
반환하고 `transport_read_cancellable`은 이를 `Result.Err(reason)`으로 매핑합니다.
안쪽 `Result<Int, IoError>`는 일반 읽기 결과인 읽은 바이트 수 또는 I/O 오류를
전달하며, `0`은 EOF / 정상 닫기를 나타냅니다.

대기 중인 폴링 사이에서 `WeftReadFuture`는 전송 준비 이벤트가 도착하지 않더라도
협력적 폴링 아래에서 취소와 단계별 마감 시간이 관측 가능하도록 호출자의
`Waker`를 깨웁니다. 이러한 협력적 재폴링은 파킹된 리액터 웨이크업이 아니며
특정 웨이크업 지연 시간을 보장하지는 않습니다.

`write_async`와 `write_frame`은 바깥쪽 취소 채널을 노출하지 않습니다 — 런타임이
커널에 버퍼를 넘긴 뒤에는 이를 철회하는 것이 경합(racy)을 유발하기 때문입니다.
강제 종료 도중 쓰기를 중단해야 할 때는 리스너가 `shutdown_write`를 호출해
소켓을 반닫기함으로써 후속 쓰기가 실패하고 연결 태스크가 종료될 수 있게 합니다.

## 알려진 제한 사항 {#known-limitations}

- Unix 도메인 소켓, vsock 및 QUIC 양방향 스트림용 내장 `WeftTransport` 어댑터는 `core.net.weft`에 포함되어 있지 않습니다.
- `WeftReadFuture`는 대기 중인 읽기 사이에서 마감 시간과 취소를 확인할 때 파킹된 리액터 웨이크업 대신 협력적 재폴링에 의존합니다.

## 관련 문서 {#related-documentation}

- [Connection — HTTP/1.1 파이프라인](./connection)
- [TLS](../tls/)
- [Listener](./listener)
