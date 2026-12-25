---
sidebar_position: 9
title: "Transport — 바이트 양방향 프로토콜"
description: "WeftTransport — 취소 인식 읽기, 단계별 마감 시간 및 TcpStream 일괄 구현을 지원하는 List<Byte> 기반 추상 바이트 양방향 프로토콜."
locale: "ko"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "9aa3516251634965"
slug: "/ko/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

HTTP/1.1 연결 파이프라인이 일반 TCP, TLS로 감싼 TCP 및 기타 바이트 양방향 캐리어 위에서 일관되게 동작하도록 연결하는 계층입니다.

소스: `core/net/weft/transport.vr`.

## `WeftTransport` — 바이트 양방향 프로토콜 {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// 로깅, 추적 및 접근 목록을 위한 피어 주소.
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// 한 번의 논블로킹 읽기 시도를 수행합니다. Pending 상태에서는 `buf`를
    /// 변경하지 않고 그대로 두며, 시도 사이에 취소 및 마감 시간이 계속
    /// 관찰될 수 있도록 또 한 번의 폴링을 요청합니다.
    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>>;

    /// 취소 가능한 읽기. 바깥쪽 Result는 취소 채널이고, 안쪽 Result는
    /// 일반 읽기 결과입니다. 연결 파이프라인이 이를 구동하여 리스너의 종료
    /// 토큰이 유한 시간 내에 가능한 읽기에 도달할 수 있게 합니다.
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// 한 번의 쓰기 시도를 수행하고 수락된 바이트 수를 보고합니다.
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// 프레임의 소유권을 가져와 모든 바이트가 기록되면 성공을 반환합니다.
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// 쓰기 방향을 반폐쇄(half-close)합니다. 의미 있는 종료가 없는 전송
    /// 계층(vsock 루프백, 인메모리 목업)에서는 no-op이 허용됩니다.
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

구현자는 `read_cancellable`에서 **반드시** 취소를 인식해야 합니다. 이것이 리스너의 종료 토큰이 유한 시간 내에 가능한 읽기에 도달하도록 보장하는 메커니즘입니다.

`write_async`와 `write_frame`은 취소를 무시할 **수 있습니다**. 응답은 쓰기가 시작되면 완료될 때까지 계속되어야 하기 때문입니다. 우아한 종료(graceful shutdown)의 강제 중단(hard-stop) 단계가 멈춘 쓰기에 대한 안전장치 역할을 합니다.

## 단계별 마감 시간과 `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

`WeftTransport`와 함께 `core.net.weft.transport`는 명시적으로 마감 시간을 인식하는 취소 가능 폴링 기본 요소를 제공합니다:

```verum
public type WeftReadError is
    | Io(IoError)
    | Cancelled(CancellationError)
    | TimedOut;

public fn read_deadline(ms: Int) -> Maybe<Instant>;
public fn read_deadline_elapsed(deadline: Maybe<Instant>, now: Instant) -> Bool;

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

`read_deadline(ms)`는 양수 밀리초 예산을 절대 단조(monotonic) `Instant`로 변환합니다(`0` 또는 음수는 `Maybe.None`을 반환하여 예산을 비활성화함). `read_until`을 통해 `WeftReadFuture`를 생성할 때는 어떠한 I/O도 수행하지 않습니다. 각 `poll`에서는 먼저 `token.throw_if_cancelled()`를 확인하고, 다음으로 `read_deadline_elapsed(deadline, Instant.now())`를 확인한 뒤, 그 다음에만 `poll_transport_read`를 호출합니다. 따라서 취소가 준비 상태나 마감 시간 만료와 동시에 발생하더라도 취소가 우선합니다. `transport_read_cancellable`은 `Maybe.None`을 사용하는 `read_until`을 중첩된 `Result<Result<Int, IoError>, CancellationError>` 형태로 변환합니다.

## `TcpStream`을 위한 일괄 구현 {#blanket-impl-for-tcpstream}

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

프로토콜을 `core.net.tcp`와 분리하여 정의함으로써, `TcpStream`은 일괄 구현을 통해 `WeftTransport`를 채택할 수 있고 TLS 어댑터와 사용자 정의 전송 계층에는 단일 바인딩 지점을 제공합니다.

## 기타 구현체 {#other-implementors}

| 타입 | 모듈 | 비고 |
|---|---|---|
| `TcpStream` | `core.net.tcp` | `core.net.weft.transport`의 일괄 구현. |
| `TlsTransport` | `core.net.weft.tls` | 확립된 `TlsStream`을 HTTP 및 WebSocket 러너에 노출. |
| 사용자 정의 / 목업 전송 계층 | 사용자 또는 테스트 코드 | `WeftTransport`를 구현하는 모든 타입(예: 테스트용 인메모리 파이프)은 `serve_http1` 및 `WsSession`과 함께 동작합니다. |

유닉스 도메인 소켓(`UnixStream`), vsock 및 QUIC 양방향 스트림에 대한 `WeftTransport` 구현은 `core.net.weft`에 포함되어 있지 않습니다.

## 바이트 타입 버퍼 {#byte-typed-buffers}

`WeftTransport`는 `poll_transport_read`, `read_cancellable`, `write_async` 및 `write_frame` 전반에서 `List<Byte>`를 종단 간으로 전달하여, `await`당 요소 변환 없이 `AsyncRead` 및 `AsyncWrite`와 직접 일치시킵니다.

## 취소 계약 {#cancellation-contract}

`read_cancellable`에서 바깥쪽 `Result<_, CancellationError>`는 취소를 전달합니다. 토큰이 발동하면 `WeftReadFuture.poll`은 `WeftReadError.Cancelled(reason)`을 반환하고 `transport_read_cancellable`은 이를 `Result.Err(reason)`으로 매핑합니다. 안쪽 `Result<Int, IoError>`는 일반 읽기 결과인 읽은 바이트 수 또는 I/O 오류를 전달하며, `0`은 EOF / 정상 종료를 의미합니다.

대기(pending) 폴링 사이에서 `WeftReadFuture`는 호출자의 `Waker`를 깨워, 전송 계층 준비 이벤트가 도착하지 않더라도 협력적 폴링(cooperative polling) 하에서 취소와 단계별 마감 시간이 계속 관찰될 수 있도록 합니다. 이러한 협력적 재폴링은 파킹된(parked) 리액터 웨이크업이 아니므로 특정 웨이크업 지연 시간을 보장하지 않습니다.

`write_async`와 `write_frame`은 바깥쪽 취소 채널을 노출하지 않습니다. 런타임이 버퍼를 커널에 넘긴 후에는 이를 철회하는 데 경합 조건이 발생하기 때문입니다. 강제 종료 중에 쓰기를 중단해야 할 때는 리스너가 `shutdown_write`를 호출하여 소켓을 반폐쇄함으로써 이후의 쓰기가 실패하고 연결 태스크가 종료될 수 있도록 합니다.

## 상태 {#status}

- **구현**: `WeftTransport` 프로토콜, `WeftReadFuture` / `read_until` / `read_deadline` 헬퍼, `TcpStream` 일괄 구현 및 `TlsTransport` 어댑터.
- **제한 사항**: 유닉스 도메인 소켓, vsock 및 QUIC 양방향 스트림용 내장 `WeftTransport` 어댑터는 제공되지 않습니다. `WeftReadFuture`는 리액터 파킹 대신 협력적 재폴링에 의존합니다.

## 관련 문서 {#related-documentation}

- [연결 — HTTP/1.1 파이프라인](./connection)
- [TLS](../tls/)
- [리스너](./listener)
