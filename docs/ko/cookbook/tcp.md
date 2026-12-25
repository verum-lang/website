---
title: TCP 에코 서버
description: 완전한 블로킹 에코 서버와 클라이언트, 바이트 스트림 프레이밍, 부분 I/O, 그리고 소켓 오류를 다룹니다.
locale: "ko"
canonicalId: "cookbook/tcp"
canonicalSha256: "d0ed4cd7d99ee834"
slug: "/ko/docs/cookbook/tcp"
---

# TCP 에코 서버 {#tcp-echo-server}

TCP는 순서가 보장된 바이트 스트림을 전송합니다. 한 번의 쓰기가 여러 번의
읽기로 나뉘어 도착할 수도 있고, 여러 번의 쓰기가 한 번의 읽기로 합쳐져
도착할 수도 있습니다. 따라서 애플리케이션 프로토콜은 자체적인 메시지 경계를
정의해야 합니다.

아래 프로그램은 블로킹 소켓을 사용하여 단일 연결을 처리합니다. 이는 전송
동작을 이해하기 위한 출발점입니다. 동시 수락(concurrent admission), 요청
데드라인, 취소 및 드레이닝에는 추가적인 서버 로직이 필요하며, 자세한
내용은 [Weft 리스너](/ko/docs/stdlib/net/weft/listener)를 참고하십시오.

비동기 리스너의 경우 `accept_async().await`는 단일 연결을 기다립니다.
실행기(executor)나 `select` 분기가 `accept`를 명시적으로 폴링해야 할 때는
`accept_future()`를 사용합니다. 빈 리스너는 `Pending`을 반환합니다. 대기
중인 퓨처를 드롭하더라도 리스너는 열린 상태로 유지되며, 큐에 대기 중인
연결은 이후 `accept`에서 계속 수락할 수 있습니다. `Ready` 이후에는 다음
연결을 위해 새 퓨처를 생성해야 합니다 — 완료된 `TcpAcceptFut`를 다시
폴링하면 패닉이 발생합니다. 취소를 인식하는 `accept`에는
`accept_cancellable(&token)`을 사용합니다.

## 서버 {#server}

아래의 완전한 프로그램을 cog의 `src/main.vr`에 저장하고
`verum run --tier interpret`를 실행합니다. 루프백 인터페이스에 바인딩하고,
클라이언트 하나를 수락한 뒤, 수신한 각 청크를 그대로 되돌려 보내며,
클라이언트가 쓰기 측을 닫으면 종료합니다.

```verum
mount core.net.tcp.{TcpListener, TcpStream};
mount core.io.protocols.{Read, Write, StreamError};

fn echo_once() -> Result<(), StreamError> {
    let listener = TcpListener.bind("127.0.0.1:7777")?;
    print("listening on 127.0.0.1:7777");
    let (accepted, _) = listener.accept()?;
    let mut stream: TcpStream = accepted;
    stream.set_read_timeout(Maybe.Some(5000))?;
    stream.set_write_timeout(Maybe.Some(5000))?;

    let mut buffer: List<Byte> = List.with_capacity(4096);
    while buffer.len() < 4096 { buffer.push(0); }
    loop {
        let count = stream.read(buffer.as_mut_slice())?;
        if count == 0 { break; }
        stream.write_all(&buffer.as_slice()[..count])?;
    }
    Result.Ok(())
}

fn main() {
    echo_once().unwrap();
}
```

`read`는 처음 `count`바이트만 초기화합니다. 서버는 버퍼의 사용되지 않은
나머지 부분이 아니라 그 접두사만 씁니다. 연결 중 전송되는 바이트 수가
늘어나더라도 메모리 요구량은 증가하지 않습니다.

## 클라이언트 {#client}

서버가 대기 중일 때 다른 cog에서 이 두 번째 완전한 프로그램을 실행합니다.

```verum
mount core.net.tcp.{TcpStream, Shutdown};
mount core.io.protocols.{Read, Write, StreamError};

fn ping() -> Result<(), StreamError> {
    let mut stream = TcpStream.connect("127.0.0.1:7777")?;
    stream.set_read_timeout(Maybe.Some(5000))?;
    stream.set_write_timeout(Maybe.Some(5000))?;
    stream.write_all("ping\n".as_bytes())?;
    stream.shutdown(Shutdown.Write)?;

    let mut reply: [Byte; 5] = [0; 5];
    stream.read_exact(&mut reply[..])?;
    assert_eq(Text.from_utf8(&reply[..]).unwrap(), "ping\n");
    Result.Ok(())
}

fn main() {
    ping().unwrap();
    print("echo received");
}
```

클라이언트는 응답 길이를 알고 있으므로 `read_exact`를 사용합니다. 쓰기 절반을
종료하면 읽기 절반은 응답을 받을 수 있도록 열어 둔 채 서버에 입력 끝(EOF)을
알립니다. 연결을 계속 유지하는 프로토콜이라면 길이 접두사나 구분자와 같은
다른 경계가 필요합니다.

## 부분 연산과 빈 버퍼 {#partial-operations-and-empty-buffers}

`write`는 전송 계층이 수락한 바이트 수를 반환합니다. 이 수는 전달된
슬라이스보다 작을 수 있습니다(단일 블로킹 호출은 시스템 콜당 최대
4096바이트를 스테이징합니다). `Write.write_all`은 모든 바이트가 쓰이거나
오류가 발생할 때까지 연산을 반복하며, 진전이 없는 쓰기는 `WriteZero`를
반환합니다. 쓰기 성공은 원격 애플리케이션이 데이터를 처리하거나 영구
저장했다는 뜻이 아니라 로컬 전송 계층이 데이터를 수락했다는 의미입니다.

`read`는 요청한 것보다 적은 바이트를 반환할 수 있습니다. 비어 있지 않은
대상 버퍼에서 `Ok(0)`은 상대방이 쓰기 측을 닫았음을 의미합니다. 빈 대상
버퍼 역시 0을 반환하므로 연결 해제를 감지하는 데 사용할 수 없습니다.
`Read.read_exact`는 전체 대상 버퍼를 채우거나, 예상치 못한 입력 끝인 경우
`UnexpectedEof`를 포함한 오류를 보고합니다.

동기 연산은 `List<Byte>` 및 고정 배열에 대한 슬라이스를 포함한 바이트
슬라이스를 받습니다. 관찰 가능한 단위는 컨테이너의 내부 표현과 무관하게
바이트입니다. 0바이트를 포함한 바이너리 데이터는 텍스트를 통해 변환해서는
안 됩니다.

## 시간 초과와 오류 처리 {#timeouts-and-error-handling}

`set_read_timeout`과 `set_write_timeout`은 `Maybe.Some(milliseconds)`를
받으며, `Maybe.None`은 해당 소켓 시간 초과를 비활성화합니다. 이는 개별
블로킹 연산에 대한 소켓 수준 경계이며, 전체 요청에 대한 데드라인을
부과하지는 않습니다. 초기 연결 핸드셰이크 자체에 시간 제한을 두려면
`TcpStream.connect_timeout(address, timeout_ms)`를 사용하십시오. 이 함수는
해석된 엔드포인트 전체에 단일 밀리초 예산을 적용하며(동기 주소 해석 시간도
예산에 포함됨) 블로킹 `TcpStream`을 반환합니다.

오류는 `StreamError` 값입니다(`core.io`에서는 `IoError`로 재내보내기됨).
`IoErrorKind`를 얻으려면 `error.kind()`를 검사하십시오. 존재하지 않는
`IoError.Timeout`이나 `IoError.Cancelled` 배리언트로 패턴 매칭하지 마십시오.
소켓 시간 초과는 운영체제에 따라 `WouldBlock` 또는 `TimedOut`으로 나타날
수 있습니다.

| 오류 종류 | 의미 및 대응 |
|---|---|
| `WouldBlock`, `TimedOut` | 소켓의 동작 제약 내에 진전이 없음. 애플리케이션의 재시도 또는 데드라인 정책을 적용하십시오. |
| `ConnectionReset`, `BrokenPipe` | 시도한 연산에 더 이상 사용할 수 없는 연결임. 해당 세션을 종료하십시오. |
| `ConnectionRefused` | 대상이 연결을 거부함. 재시도 횟수와 백오프를 제한하십시오. |
| `AddrInUse` | 바인딩 주소가 이미 사용 중임. 사용 가능한 주소를 선택하거나 리스너 공유를 의도적으로 구성하십시오. |
| `Interrupted` | 시스템 콜이 인터럽트됨. 애플리케이션이 여전히 해당 연산을 허용하는 동안에만 재시도하십시오. |
| `UnexpectedEof` | `read_exact`가 완료되기 전에 상대방이 스트림을 종료함. 메시지를 잘린 것으로 처리하십시오. |

## 소켓 옵션과 동시 서비스 {#socket-options-and-concurrent-services}

`set_nodelay(true)`는 Nagle 알고리즘을 비활성화합니다. 프로토콜의 지연
시간 및 패킷 크기 요구 사항에 따라 선택하십시오. `set_keepalive(true)`는
TCP keepalive를 활성화하지만 애플리케이션 데드라인을 대체하지는 않습니다.

`TcpListener`와 `TcpStream`은 바인딩되거나 연결된 소켓을 소유하는 `affine`
리소스 타입입니다. 어느 쪽 핸들이든 값으로 전달하면 소유권이 이전되므로,
연결을 수락하거나 `local_addr()`을 검사할 때는 리스너를 대여(borrow)하십시오.
소유자가 드롭되면 기반 파일 디스크립터가 닫힙니다.

백로그와 리스너 공유는 바인딩 시점에
`TcpListener.bind_with_backlog(address, backlog)`(기본 백로그는 1024) 또는
`TcpListener.bind_reuseport(address)`로 선택합니다. 리슨 백로그는 커널 큐
제한이지 활성 애플리케이션 핸들러 수 제한이 아닙니다. 후자는 별도로
적용하십시오.

비동기 I/O 인터페이스(`AsyncRead`, `AsyncWrite`, `read_async`, `write_async`,
`write_all_bytes`, `read_cancellable`, `write_cancellable`)는 `List<Byte>`
버퍼(또는 `write_all_bytes`의 경우 `&[Byte]`)에서 동작합니다.
`AsyncRead.poll_read`와 `read_async`는 최대 `buf.capacity()`바이트(폴링당
최대 64 KiB)를 읽어 수신된 바이트를 `buf`에 추가(append)하므로
`List.with_capacity(...)`로 용량을 미리 할당해야 합니다. 반면 동기
`Read.read`는 전달된 가변 슬라이스를 덮어씁니다. 이 버퍼 계약들을 서로
혼용하지 마십시오. 또한 블로킹 `accept` 루프를 동시 서비스로 전환하기 전에
[즉시 실행 비동기 호출과 태스크 핸들](/ko/docs/cookbook/async-basics)도
검토하십시오. `async` 수정자만으로는 동시 처리, 취소 정리 또는 제한된
드레인이 보장되지 않습니다.

## 관련 문서 {#see-also}

- [네트워킹 API](/ko/docs/stdlib/net)
- [Weft 리스너 및 연결 제한](/ko/docs/stdlib/net/weft/listener)
- [Async / await 기초](/ko/docs/cookbook/async-basics)
- [오류 처리](/ko/docs/language/error-handling)
