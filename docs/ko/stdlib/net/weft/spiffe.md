---
sidebar_position: 11
title: "SPIFFE 워크로드 신원"
description: "Weft의 TrustBundleProvider와 SpiffeAuthLayer를 구성하고, HTTP 자격 증명 거부를 해석하며, Principal 매칭 의미론을 살펴봅니다."
status: unverified
status_detail: "SpiffeAuthLayer, TrustBundleProvider, Principal 및 AuthRejection이 core.net.weft.spiffe에 구현되어 있습니다. SVID 암호화 검증은 검증기 통합 전까지 현재 안전 측으로 실패(fail closed)하며, INVENTORY.md에 전용 적합성 행은 아직 없습니다."
locale: "ko"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "4b8f98e2ecf6ac7a"
slug: "/ko/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe`는 `SpiffeAuthLayer<P>`와 `TrustBundleProvider`를 통해 Weft 미들웨어
파이프라인에 SPIFFE 워크로드 신원을 통합합니다. 모든 공개 항목은 `core.net.weft` 통합
모듈에서 재내보내기됩니다.

:::warning{title="현재 fail-closed SVID 검증 제한 사항"}
두 런타임 검증 진입점(`core/net/weft/spiffe.vr`의 `runtime_validate_jwt_svid` 및
`runtime_validate_x509_svid`)은 현재 일치하는 신뢰 번들이 있을 때마다 **안전 측으로 실패(fail closed)**하여
`AuthRejection.InvalidCredential`을 반환합니다. 결과적으로 `SpiffeAuthLayer`는 현재 모든 요청을
HTTP 401(신뢰 번들이 로드되지 않은 경우 403)로 거부하며, 암호화 SVID 검증이 연결될 때까지
인증된 `Principal`이 내부 핸들러에 도달하지 않습니다.
:::

## 핵심 타입 {#core-types}

```verum
public type AuthMode is
    | Jwt
    | Mtls;

public type AuthRejection is
    | MissingCredential
    | InvalidCredential(Text)
    | Expired
    | UntrustedSource;

public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

- `SpiffeAuthLayer.jwt(provider)`와 `SpiffeAuthLayer.mtls(provider)`는 `Shared<P>` 내부에서 하나의 `TrustBundleProvider` 소유권을 가져옵니다. `ServiceBuilder.layer(&auth)`를 통해 핸들러를 감싸면 동일한 제공자 핸들을 공유하므로 신뢰 번들을 제자리(in-place)에서 새로 고칠 수 있습니다.
- `JwtBundle`과 `X509Bundle`은 `core.security.spiffe.svid`에서 가져옵니다.

## 요청 처리 및 HTTP 거부 매핑 {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**: `authorization` 헤더를 읽고 `Bearer ` 접두사를 요구합니다.
- **`AuthMode.Mtls`**: `x-weft-client-cert`에서 피어 인증서 텍스트를 읽습니다(신뢰할 수 있는 TLS 종단기가 기존 헤더를 제거하고 독점적으로 채우는 경우가 아니라면 이 헤더를 검증되지 않은 입력으로 취급하십시오).
- 검증에 성공하면 `SpiffeAuthHandler`는 내부 핸들러를 호출하기 전에 `x-weft-spiffe-id`에 `principal.spiffe_id().to_uri()`를 기록합니다.
- 거부 시 `SpiffeAuthHandler<P, H>`는 완료된 HTTP `Response`를 반환합니다(`Handler.Error = H.Error` 유지):

| 요청 조건 | `AuthRejection` 배리언트 | HTTP 상태 | 응답 본문 |
| --- | --- | :---: | --- |
| 필수 헤더 누락 | `MissingCredential` | `401` | `missing credential` |
| JWT 헤더에 `Bearer ` 접두사 없음 | `InvalidCredential` | `401` | `invalid credential` |
| 자격 증명은 있으나 일치하는 신뢰 번들 없음 | `UntrustedSource` | `403` | `untrusted issuer` |
| 자격 증명과 일치하는 신뢰 번들이 모두 있음(현재 fail-closed 경로) | `InvalidCredential` | `401` | `invalid credential` |
| 만료된 SVID | `Expired` | `401` | `credential expired` |

`AuthRejection`은 `http_status(&self) -> Int`, `public_message(&self) -> Text`를 노출하고 `IntoResponse`를 구현합니다.

## `Principal` 검사 {#principal-inspection}

`Principal`은 검증된 SPIFFE 신원을 나타내며 다음을 노출합니다:

| 메서드 | 시그니처 | 의미론 |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | 파싱된 SPIFFE ID 대여 |
| `expires_at` | `expires_at(&self) -> Instant` | 자격 증명 만료 타임스탬프 반환 |
| `claims` | `claims(&self) -> &Map<Text, Text>` | 검증된 JWT/SVID 클레임 대여 |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | `spiffe_id.to_uri()`를 세그먼트 단위로(`/` 구분) 비교; `*`는 `/`를 넘지 않고 하나의 전체 세그먼트와 일치 |

## 동작하는 서버 예제 {#worked-server-example}

```verum
mount core.net.http.{Method, Response};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_text};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthLayer, TrustBundleProvider};
mount core.security.spiffe.svid.{JwtBundle, X509Bundle};

type StaticBundles is {
    jwt: Maybe<JwtBundle>,
    x509: Maybe<X509Bundle>,
};

implement TrustBundleProvider for StaticBundles {
    fn x509_bundle(&self) -> Maybe<X509Bundle> { self.x509.clone() }
    fn jwt_bundle(&self) -> Maybe<JwtBundle> { self.jwt.clone() }
    fn reload(&self) -> Result<(), Text> { Result.Ok(()) }
}

type WhoAmIHandler is ();

implement Handler for WhoAmIHandler {
    type Error = WeftError;

    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        let caller = match req.header(&"x-weft-spiffe-id") {
            Maybe.Some(id) => id.clone(),
            Maybe.None     => "unauthenticated",
        };
        Result.Ok(resp_text(f"caller={caller}"))
    }
}

async fn run_spiffe_server(bundles: StaticBundles) -> Result<(), Text> {
    let router = Router.new()
        .route("/whoami", Method.Get, WhoAmIHandler);

    let auth = SpiffeAuthLayer.jwt(bundles);
    let app = ServiceBuilder.new(router)
        .layer(&auth)
        .build();

    let server = WeftApp.new(app).bind("127.0.0.1:8443")?;
    server.serve().await
}
```

## 함께 보기 {#see-also}

- [Handler 및 FromRequest 추출기](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [오류 모델](./error)
