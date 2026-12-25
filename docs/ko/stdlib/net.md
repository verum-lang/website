---
sidebar_position: 1
title: net
description: "Verum 네트워킹 및 플랫폼 런타임 인터페이스를 통한 TCP, UDP, HTTP, TLS 및 DNS."
status: partial
locale: "ko"
canonicalId: "stdlib/net"
canonicalSha256: "d2f3f6856b9d6413"
slug: "/ko/docs/stdlib/net"
---

# `core.net` — 네트워킹 {#core-net-networking}

네트워크 API는 Verum의 시스템 인터페이스를 사용합니다. 호스트 인터프리터 핸들러는
Rust `std::net`과 libc를 사용할 수 있지만, 생성된 AOT 네트워킹 코드는 엄격한
libc 비의존(no-libc) 대상 경계를 준수해야 합니다. 두 경로 모두 동일한 API 의미론을
구현해야 합니다. 자세한 내용은
[호스트 및 AOT 의존성 요구 사항](/ko/docs/architecture/no-libc-architecture)을
참조하십시오.

`core.net.url.Url.parse`는 URL을 구성 요소로 파싱합니다. `host()` 메서드는
authority 부분에서 호스트를 반환합니다. 예를 들어
`https://user@example.org:443/path`와 같은 URL의 경우 반환되는 호스트는
`example.org`입니다. authority가 없는 URL은 `None`을 반환합니다. 일반 URL 타입은
`core.net`에서 `Url`을, HTTP 클라이언트의 URL 타입은 `HttpUrl`을 마운트하십시오.

파싱된 URL은 또한 `scheme()`을 통해 소문자 스킴을, `port()`를 통해 명시적인
숫자 포트를 노출합니다. URL에 포트가 생략되어 있으면 포트는 `None`입니다.

`core.net.http.HttpClient`를 구현하는 HTTP 전송 계층은 `request.into_parts()`로
요청을 소비할 수 있습니다. 반환되는 튜플에는 메서드, URL, HTTP 버전, 헤더 및
선택적 소유 본문이 포함됩니다. `None`과 명시적으로 제공된 빈 본문은 계속 구분됩니다.

`core.net.http.Cookie`를 복제(clone)하면 선택적 `SameSite` 정책이 보존됩니다.
정책이 없는 쿠키는 `to_set_cookie_header()`에서 해당 속성을 생략합니다. 명시적인
`SameSite.None`은 `SameSite=None`을 생성합니다. `SameSite.Lax`와
`SameSite.Strict`는 각각의 헤더 값을 유지합니다.

## DNS 레코드 {#dns-records}

`core.net.dns.DnsRecord.record_type()`은 `A`, `AAAA`, `MX`와 같은 레코드의
니모닉(mnemonic)을 담은 소유된 `Text`를 반환합니다. 이 레이블은 레코드가 스코프를
벗어난 후에도 계속 사용할 수 있습니다.

## TCP 연결 타임아웃 {#tcp-connection-timeout}

`core.net.tcp.TcpStream.connect_timeout(address, timeout_ms)`는 `ToSocketAddrs`
엔드포인트와 밀리초 단위의 양수 타임아웃을 인자로 받습니다. 후보 연결들은 하나의
단조(monotonic) 시간 예산을 공유합니다. 동기 이름 해석(name resolution) 역시 이
예산을 소비하며 데드라인 이후에 반환될 수 있습니다. 호출이 성공하면 표준 `Read` 및
`Write` 프로토콜을 지원하는 블로킹 스트림을 반환합니다.

`SocketAddr`은 `with_port(port)`를 호출할 때 IP 주소, IPv6 플로우 정보 및
인터페이스 스코프를 그대로 유지합니다. 포트 범위는 0에서 65535까지입니다. 새 소켓을
바인딩할 때 사용 가능한 포트를 요청하려면 `address.with_port(0)`을 사용하십시오.

## 소켓 타임아웃 및 트래픽 클래스 {#socket-timeouts-and-traffic-class}

TCP 스트림과 UDP 소켓에서 `set_read_timeout`과 `set_write_timeout`은 한 번에 한
방향에만 영향을 미칩니다. 해당 타임아웃을 해제하려면 `Maybe.None`을 전달하십시오.
Windows에서는 타임아웃이 부호 없는 32비트 밀리초 값 범위 내에 있어야 합니다.

UDP의 경우 `set_ip_tos`와 `set_ipv6_tclass`는 송신 트래픽 클래스를 요청합니다.
이에 대응하는 `set_ip_recvtos`와 `set_ipv6_recvtclass` 호출은 수신 데이터그램에
대한 보조 데이터(ancillary data)를 요청합니다. 각 결과를 확인하십시오. 소켓
공급자는 옵션을 거부할 수 있습니다. 요청이 성공했다는 사실만으로는 피어가 수신한
트래픽 클래스를 확정할 수 없습니다.

## 소켓 소유권 {#socket-ownership}

`TcpStream` 또는 `UdpSocket`은 자신의 소켓 핸들을 소유합니다. Linux와 macOS에서
`try_clone()`은 동일한 엔드포인트에 대한 두 번째 핸들을 반환합니다. 각 핸들은
독립적으로 닫히므로 원본이 스코프를 벗어난 후에도 복제된 핸들로 송수신할 수
있습니다. Windows에서는 두 메서드 모두 `Unsupported` 종류의 I/O 오류를 반환합니다.

`TcpListener`와 `UnixListener`는 아핀(affine) 타입입니다. 리스너를 이동하면
소유권이 이전됩니다. 소유자가 드롭되면 해당 디스크립터가 닫힙니다.
`as_raw_fd()`가 반환하는 값은 빌려준(borrowed) 값입니다. 다른 소유자에게
독립적으로 닫을 수 있는 핸들을 넘기려면 먼저 복제하십시오.

## 상속된 리스너 {#inherited-listeners}

Linux와 macOS에서는 디스크립터를 재사용하거나 스레드를 시작하기 전에 시작 시점에서
`core.net.shutdown.listen_fds()`를 호출하십시오. 이 함수는 현재 프로세스와
`LISTEN_PID`를 대조하고 양의 10진수 `LISTEN_FDS`를 읽습니다. 슈퍼바이저가
`LISTEN_PIDFDID`를 제공하는 경우 프로세스는 Linux pidfd 신원도 검증할 수 있어야
합니다. 호출에 성공하면 3번부터 시작해 광고된 모든 디스크립터에 close-on-exec가
활성화됩니다. 뒤쪽 디스크립터에서 오류가 발생하면 앞선 디스크립터들은
close-on-exec가 표시된 상태로 남을 수 있습니다.

`listen_fd(index)`는 0부터 시작하는 위치를 조회합니다. 어떤 디스크립터든 닫기
전에 모든 위치를 먼저 가져오십시오. 환경 변수는 유지되며 반복 조회 시 동일한
디스크립터 번호를 반환합니다.

`core.net.shutdown.tcp_listener_from_raw_fd(fd)` 또는
`core.net.shutdown.unix_listener_from_raw_fd(fd)`는 해당 디스크립터를 독점적으로
소유하고 동시 닫기나 교체를 방지할 수 있는 경우에만 `unsafe` 블록 내에서
사용하십시오. 이 함수는 소켓 패밀리, 스트림 타입 및 수신 대기 상태를 검사하고
close-on-exec를 활성화합니다. 성공하면 반환된 리스너만 사용하십시오.
`Err(IoError)`인 경우 디스크립터 소유권은 여전히 호출자에게 있습니다. Unix 리스너
주소는 UTF-8로 표현 가능해야 합니다. 다른 플랫폼에서는 이 함수들이 지원되지 않는
연산 오류를 반환합니다.

## 유닉스 도메인 스트림 {#unix-domain-streams}

Linux와 macOS에서 `core.net.unix.UnixListener.bind(&path)`는 로컬 스트림 리스너를
생성합니다. 클라이언트는 `UnixStream.connect(&path)`를 사용합니다.
`listener.accept()`와 `listener.accept_async().await` 모두 피어 스트림과 선택적
경로 이름을 반환합니다. 해당 이름을 재사용해야 하는 경우 리스너를 닫은 후
파일시스템 소켓의 경로 이름을 제거하십시오.

`UnixStream.read_async(&mut bytes).await`는 읽기용 공간이 예약된 `List<Byte>`에
데이터를 추가합니다. 결과는 추가된 바이트 수를 나타냅니다. 피어가
`shutdown(ShutdownKind.Write)`를 호출한 후에는 이전에 전송된 바이트가 모두
소비되면 읽기가 0을 반환합니다.

연결된 피어에 대해 커널에 질의하려면 `stream.peer_cred()`를 사용하십시오. 성공
결과에는 프로세스 ID(`pid: Int32`), 유효 사용자 ID(`uid: UInt32`), 유효 그룹
ID(`gid: UInt32`)를 담은 `PeerCred` 레코드가 포함됩니다. 음수 PID는 알 수 없는
프로세스를 나타냅니다. 신원을 확인할 때는 질의 결과를 사용하십시오. 애플리케이션
코드는 임의의 숫자로 레코드를 생성할 수 있습니다.

### 파일 디스크립터 전달 {#passing-file-descriptors}

`core/net/unix.vr`의 `SCM_RIGHTS` 구현은 리틀 엔디안 64비트 Linux 및 macOS를
대상으로 합니다. 두 메서드 모두 `Result<Int, FdPassingError>`를 반환합니다.
디스크립터 타입에는 `core.sys.common.FileDesc`를 사용하십시오. 반환되는 개수는
전송된 페이로드 바이트 수를 의미합니다. 비어 있지 않은 바이트 슬라이스를 제공해야
합니다. 각 호출은 최대 4096바이트와 253개의 디스크립터를 처리합니다.

- `stream.send_fds(buf, fds)`는 `&[Byte]`와 `&[FileDesc]`를 빌립니다.
  송신자가 소유권을 유지합니다. 양수 반환값의 부분 쓰기(short write)가 발생한
  후에는 디스크립터를 반복하지 말고 나머지 바이트만 전송하십시오.
- `stream.recv_fds(buf, fds)`는 `&mut [Byte]`에 쓰고 새 디스크립터를
  `&mut List<FileDesc>`에 추가합니다. 호출자는 각각의 새 디스크립터를 소유하며
  정확히 한 번 닫아야 합니다. 피어가 데이터만 보낸 경우 목록은 변경되지 않습니다.
  `Ok(0)`은 스트림의 끝(EOF)을 나타냅니다.

Linux는 디스크립터를 설치할 때 close-on-exec를 설정합니다. macOS에서는
`recv_fds`가 수신 후에 해당 플래그를 설정합니다. 그 사이에 자식 프로세스가
디스크립터를 상속하지 않도록 `fork` 및 `exec`와 호출을 직렬화하십시오.

수신 오류가 발생하면 이 메서드는 복구한 모든 디스크립터를 닫고 기존 항목은 그대로
둡니다. 소켓은 이미 연관된 바이트를 소비했을 수 있습니다.

| `FdPassingError` 배리언트 | 의미 |
| --- | --- |
| `Os(code)` | 플랫폼의 `errno`와 함께 시스템 호출이 실패했습니다. |
| `Malformed(message)` | 빈 바이트 슬라이스 또는 너무 많은 디스크립터를 포함한 잘못된 입력이나 제어 데이터입니다. |
| `ControlBufferTooSmall { need, have }` | 공개 필드가 바이트 단위의 필요 공간과 가용 공간을 제공합니다. 잘림(truncation) 발생 시 `need`는 하한값일 수 있습니다. |
| `NotImplemented(message)` | 이 대상에 대해 빌드가 디스크립터 전달을 지원하지 않습니다. |

패키징된 macOS 인터프리터를 통한 라이브 소켓 검사에서 디스크립터 전달이
검증되었습니다. Linux 실행 및 네이티브 바이너리는 아직 검증되지 않았습니다.

## TLS 전송 계층 {#tls-transport}

`core.net.tls`는 외부 C TLS 라이브러리나 별도의 호스트 TLS 공급자 없이
[`core.net.tls13`](/ko/docs/stdlib/net/tls/) (RFC 8446) 위에서 순수 Verum으로
TLS 1.3 전송 계층을 구현합니다. `SystemCerts.load()`는
`SSL_CERT_FILE`(설정되어 있고 읽기 가능한 경우)과 macOS, Linux, Windows, FreeBSD의
운영 체제 표준 PEM 번들에서 신뢰할 수 있는 루트 인증서를 로드합니다.

`core.net.tls.TlsStream.connect`는 연결된 TCP 스트림, 서버 이름(SNI), 클라이언트
`TlsConfig`를 소비합니다. 서버는 스트림과 ID가 포함된 구성(`with_identity`)을
`TlsStream.accept`에 전달합니다. `TlsConfig.is_server()`는 구성된 역할을
보고합니다. 수립된 스트림은 `local_addr()`을 통해 로컬 주소를 노출하고
`set_read_timeout()`을 통해 소켓 타임아웃을 받습니다.

MySQL 및 PostgreSQL 어댑터는 핸드셰이크가 성공한 후에만 암호화된 I/O로
전환합니다. Weft의 `Server.serve_tls`는 TCP 연결을 수락하고 각 연결에 대해 순수
Verum TLS 1.3 서버 핸드셰이크를 수행한 뒤 HTTP를 호출합니다.

## 관련 항목 {#see-also}

- **[`core.net.tls13`](/ko/docs/stdlib/net/tls/)** — 순수 Verum TLS 1.3
  프로토콜 엔진 (RFC 8446).
- **[`core.net.quic`](/ko/docs/stdlib/net/quic/)** — 순수 Verum QUIC v1
  전송 계층 (RFC 9000 / 9001 / 9002).
- **[`core.net.http3` / `core.net.h3`](/ko/docs/stdlib/net/http3/)** — 순수
  Verum HTTP/3 및 QPACK (RFC 9114 / 9204).
- **[`core.net.http2`](/ko/docs/stdlib/http2)** — 순수 Verum HTTP/2 프레이밍,
  HPACK 및 흐름 제어.
- **[io](/ko/docs/stdlib/io)** — `Read`/`Write`/`AsyncRead`/`AsyncWrite` 프로토콜.
- **[async](/ko/docs/stdlib/async)** — 네트워크 I/O를 구동하는 실행기(executor).
- **[sys](/ko/docs/stdlib/sys)** — 네트워크 스택 아래의 V-LLSI 시스템 호출.
- **[encoding](/ko/docs/stdlib/encoding)** — JSON / CBOR / MessagePack /
  Base64 / Base32 / Base58 / hex / PEM / JCS / JSON Pointer /
  varint / DER.
- **[security/auth-primitives](/ko/docs/stdlib/security/auth-primitives)**
  — JWT / COSE / TOTP / 비밀번호 해싱 / CSPRNG 토큰 /
  HPKE / Merkle.
- **[Weft 리버스 프록시](/ko/docs/stdlib/net/weft/overview)** —
  연결 풀, 헬스 체크, 로드 밸런서, 서킷 브레이커,
  재시도 및 속도 제한 미들웨어.
