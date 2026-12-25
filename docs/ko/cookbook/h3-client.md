---
title: HTTP/3 클라이언트
description: "순수 Verum QUIC 스택 위에서 `core.net.h3.client.H3Client`를 사용하여 HTTP/3 클라이언트 설정, 요청 및 응답을 구성합니다."
locale: "ko"
canonicalId: "cookbook/h3-client"
canonicalSha256: "18e7e772273ec313"
slug: "/ko/docs/cookbook/h3-client"
---

# HTTP/3 클라이언트 {#http-3-client}

HTTP/3 메시지 및 프레임 API는 QUIC 스트림 바이트 위에서 동작합니다. `H3Client`는 피어 주소를 확인하고 초기 HTTP/3 제어 및 QPACK 단방향 스트림을 인메모리 `H3Connection`에 큐잉하지만, QUIC 네트워크 전송의 송신/수신 훅은 아직 피어 바이트를 교환하도록 연결되어 있지 않습니다. 아래 예제는 클라이언트 옵션과 설정을 구성하고, 요청을 생성하며, 메모리에서 응답을 검사하는 방법을 다룹니다.

## 필드 섹션 제한 구성하기 {#configure-a-field-section-limit}

피어가 전송하는 비압축 필드 섹션에 32 KiB 제한을 알립니다. `H3Settings.defaults()`는 이 설정을 생략합니다(`field_section_limit()`이 `Maybe.None`을 반환함). `0_u64`를 전달하면 유한한 0바이트 제한을 알리며, `QUIC_VARINT_MAX` (`2⁶² − 1`)보다 큰 값은 `H3Error.SettingOutOfRange`를 반환합니다.

```verum
mount core.net.h3.settings.H3Settings;
mount core.net.h3.error.H3Error;

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

클라이언트를 생성하기 전에 반환된 설정을 `ClientOptions.default().with_settings(settings)`에 전달하십시오. `ClientOptions.default()`는 빈 신뢰 저장소(`TrustStore.empty()`), ALPN `[b"h3"]`, 30초의 `idle_timeout`, 10초의 `connect_timeout`, 그리고 `verify_hostname: true`로 시작합니다. 시스템 신뢰 앵커를 사용할 수 있을 때 로드하려면 `ClientOptions.with_system_trust()`를 호출하십시오.

## 요청 생성하기 {#build-a-request}

`H3Request.get(authority, path)`는 HTTPS GET 요청을 생성합니다. 소유권을 가진 `List<Byte>` 본문에는 `H3Request.post(authority, path, body)`를 사용하고, `content-type`이나 기타 헤더 필드를 추가하려면 `with_header(name, value)`를 체이닝하십시오. `to_field_list()`는 네 개의 요청 의사 헤더(`:method`, `:scheme`, `:authority`, `:path`)를 먼저 방출하고, 그 뒤에 일반 헤더를 삽입 순서대로 방출합니다.

```verum
mount core.net.h3.request.H3Request;

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}
```

`H3Client`에서 `send(&req).await`는 다음 클라이언트 양방향 스트림에 요청을 큐잉하고 응답이 도착하거나 `idle_timeout`이 경과할 때까지 펌핑합니다. 편의 메서드 `get(path).await`와 `post(path, content_type, body).await`는 연결 URL에서 파싱된 authority를 재사용합니다.

## 응답 읽기 {#read-a-response}

`H3Response`의 공개 필드를 직접 읽으십시오: `status`는 `UInt16`, `body`는 소유된 `List<Byte>`이며, `headers`와 `trailers`는 `QpackHeaderField` 값(`name` 및 `value` 텍스트)의 리스트입니다. 반복되는 필드 이름이 중요할 때는 리스트 순서대로 순회하십시오. 빈 `trailers` 리스트는 후속 필드 섹션(trailing field section)이 없는 응답을 나타냅니다.

```verum
mount core.net.h3.request.H3Response;

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

응답을 생성할 때는 상태 코드 `200_u16`에 대해 `H3Response.ok(body)`를 사용하거나 명시적 상태 코드에 대해 `H3Response.status(code)`를 사용하십시오. 헤더는 `with_header(name, value)`로 추가합니다. 응답을 `H3Connection.send_response`에 전달하기 전에 `body`와 `trailers`를 설정할 수 있습니다. [HTTP/3 모듈 개요](/ko/docs/stdlib/net/http3/)를 참고하십시오.

## 전송 및 재개 {#transport-and-resumption}

`H3Client.connect(url_text, opts).await`는 `https` URL을 파싱하고(다른 스킴에 대해서는 `H3ClientError.UnsupportedScheme` 반환), `core.net.dns.resolve_async`를 통해 피어 주소를 확인하거나(또는 대괄호로 감싼 IPv6 리터럴을 직접 파싱) 인메모리 `H3Connection.new_client(opts.settings)`를 생성합니다. 확인된 상태는 `authority()`, `peer_addr()`, `selected_alpn()`으로 검사하십시오.

`H3Client.connect_resumed(url_text, opts, session, early_data).await`는 `H3Client.connect`에 위임하기 전에 먼저 `session.early_data_limit()`에 대해 `early_data.len()`을 검사하여, 초과 시 `H3ClientError.EarlyDataTooLarge`를 반환합니다. 요청 전송, 피어 응답 수신, 조기 데이터(early-data) 수락 확인에는 연결된 QUIC 스트림 전송 계층이 필요합니다. 연결된 전송 계층이 없으면 `send`, `get`, `post`는 `opts.idle_timeout`까지 대기한 후 `H3ClientError.Timeout`을 반환합니다. 필드 섹션 제한은 티켓의 조기 데이터 제한과 독립적으로 HTTP/3 헤더 크기를 제어합니다.

## 오류 {#errors}

```verum
public type H3ClientError is
      UrlParse(UrlError)
    | UnsupportedScheme(Text)
    | Resolve(Text)
    | Trust(TrustError)
    | Transport(Text)
    | Handshake(Text)
    | H3Layer(H3Error)
    | Timeout
    | EarlyDataTooLarge(Int)
    | Closed;
```

`H3Layer(_)`는 RFC 9114 §8.1 오류 모델을 감쌉니다 — [HTTP/3 오류 카탈로그](/ko/docs/stdlib/net/http3/)를 참고하십시오.

## 참고 항목 {#see-also}

- [HTTP/3 프레임](/ko/docs/stdlib/net/http3/frames) — `H3Client`가 방출하는 유선 계층.
- [QPACK](/ko/docs/stdlib/net/http3/qpack) — 요청 헤더 압축 방식.
- [`core.net.quic.api.QuicClient`](/ko/docs/cookbook/quic-client) — 기반 전송 계층.
