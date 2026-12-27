---
sidebar_position: 11
title: "SPIFFE 워크로드 신원"
description: "Weft의 TrustBundleProvider, SpiffeAuthLayer, 순수 Verum JWT-SVID 및 X.509-SVID 검증기, HTTP 자격 증명 거부를 구성하고, Principal 매칭 의미론을 살펴봅니다."
status: unverified
status_detail: "SpiffeAuthLayer, TrustBundleProvider, Principal, AuthRejection 및 순수 Verum JWT-SVID와 X.509-SVID 암호화 검증기(validate_jwt_svid, validate_jwt_svid_at, validate_x509_svid, validate_x509_svid_at)가 core.net.weft.spiffe에 구현되어 있습니다. INVENTORY.md에 전용 적합성 행은 아직 없습니다."
locale: "ko"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "871982a9bcd8774c"
slug: "/ko/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe`는 `SpiffeAuthLayer<P>`와 `TrustBundleProvider`를 통해 Weft 미들웨어
파이프라인에 SPIFFE 워크로드 신원을 통합하며, JWT-SVID(`validate_jwt_svid` /
`validate_jwt_svid_at`) 및 X.509-SVID(`validate_x509_svid` / `validate_x509_svid_at`)
자격 증명 모두에 대한 Ring-5 순수 Verum 암호화 검증기로 뒷받침됩니다. 모든 공개 항목은
`core.net.weft` 통합 모듈에서 재내보내기됩니다.

## 빠른 시작 {#quick-start}

SPIFFE 워크로드 식별자를 파싱하고 `AuthMode` 및 `AuthRejection` 배리언트를 확인합니다:

```verum
mount core.net.weft.spiffe.{AuthMode, AuthRejection};
mount core.security.spiffe.id.{SpiffeId};

fn main() {
    let mode = AuthMode.Jwt;
    let rej = AuthRejection.MissingCredential;
    let id = SpiffeId.parse(&"spiffe://prod.example.org/ns/api/sa/gateway").unwrap();
    assert(mode is AuthMode.Jwt);
    assert(rej is AuthRejection.MissingCredential);
    assert_eq(id.trust_domain().as_str(), "prod.example.org");
    print(f"weft spiffe ok: {id.to_uri()}\n");
}
```

## 핵심 타입 {#core-types}

```verum
// `Copy` 및 `Clone`을 구현합니다.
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

implement<P: TrustBundleProvider + Send + Sync + 'static> SpiffeAuthLayer<P> {
    public fn jwt(provider: P) -> SpiffeAuthLayer<P>;
    public fn mtls(provider: P) -> SpiffeAuthLayer<P>;
}
```

- `SpiffeAuthLayer.jwt(provider)`와 `SpiffeAuthLayer.mtls(provider)`는 `P: TrustBundleProvider + Send + Sync + 'static`을 요구하며, `Shared<P>` 내부에서 하나의 제공자 소유권을 가져와 핸들러를 `SpiffeAuthHandler<P, H>`로 감쌉니다. `ServiceBuilder.layer(&auth)`를 통해 핸들러를 감싸면 동일한 제공자 핸들을 공유하므로 신뢰 번들을 제자리(in-place)에서 새로 고칠 수 있습니다.
- `JwtBundle`과 `X509Bundle`은 `core.security.spiffe.svid`에서 가져옵니다.

## 암호화 SVID 검증기 {#cryptographic-svid-validators}

두 미들웨어 모드 모두 애플리케이션 코드나 결정론적 단위 테스트에서도 직접 호출할 수 있는 순수 Verum Ring-5 검증기에 위임합니다:

```verum
public fn validate_jwt_svid(token: &Text, bundle: &JwtBundle)
    -> Result<Principal, AuthRejection>;

public fn validate_jwt_svid_at(token: &Text, bundle: &JwtBundle, now_unix: Int)
    -> Result<Principal, AuthRejection>;

public fn validate_x509_svid(cert_pem: &Text, bundle: &X509Bundle)
    -> Result<Principal, AuthRejection>;

public fn validate_x509_svid_at(cert_pem: &Text, bundle: &X509Bundle, now_unix: Int)
    -> Result<Principal, AuthRejection>;
```

`validate_jwt_svid`와 `validate_x509_svid`는 현재 벽시계(wall-clock) 에포크 시간(`core.time.system_time.epoch_seconds()`)을 기준으로 만료 여부를 평가합니다. `*_at` 대응 함수들은 시계에 의존하지 않는 결정론적 검증을 위해 명시적 Unix 타임스탬프(`now_unix: Int`)를 받습니다.

### JWT-SVID 검증 (`validate_jwt_svid` / `validate_jwt_svid_at`) {#jwt-svid-validation-validatejwtsvid-validatejwtsvidat}

1. **헤더 및 알고리즘 강제**: `core.security.jwt.decode_header_only`로 JWS 보호 헤더를 디코딩하고, `alg=none`(`JwtError.AlgNone`), 대칭 HMAC 및 EdDSA 이외의 모든 알고리즘을 거부하며 `JwtAlgorithm.EdDSA`만 허용합니다.
2. **RFC 7517 Ed25519 JWKS 파싱**: 엄격한 JSON 디코딩(`core.encoding.json.decode_bytes_strict`, 상한 1 MiB)으로 `bundle.jwks()`를 파싱하여 공개 `"kty": "OKP"` / `"crv": "Ed25519"` 키를 추출합니다(선택적 `"alg": "EdDSA"` 및 `"use": "sig"`를 준수하고, 표준 43자 비패딩 base64url 32바이트 `"x"` 공개 키 자료를 검증하며, 중복 `"kid"` 항목이나 개인 키 필드 `"d"`가 포함된 JWK를 거부). 키 선택은 헤더의 `kid`와 일치시키거나 단일 키 번들의 유일한 키로 폴백하며, 잘못된 번들, 알 수 없는 `kid`, 모호한 다중 키 조회는 `AuthRejection.UntrustedSource`를 반환합니다.
3. **EdDSA 서명 및 시간 검증**: `VerifyOptions.new([JwtAlgorithm.EdDSA], now_unix, 60)`(`exp`와 `nbf`에 60초 시계 오차 허용)과 함께 `core.security.jwt.verify_compact`로 압축 JWS를 암호학적으로 검증합니다.
4. **필수 SPIFFE 클레임 및 신뢰 도메인 바인딩**: 숫자 `exp` 클레임(만료된 토큰은 `AuthRejection.Expired`로 거부)과 `SpiffeId.parse`로 파싱 가능한 문자열 `sub` 클레임이 필요합니다. `spiffe_id.is_member_of(bundle.trust_domain())`을 검증하고 신뢰 도메인이 일치하지 않으면 `AuthRejection.UntrustedSource`를 반환합니다.
5. **Principal 구성**: 최상위 문자열, 정수, 불리언 JWT 클레임을 `Principal.claims`(`Map<Text, Text>`, 처음 나온 키 우선)에 복사하고 `exp`까지 남은 수명으로 `Principal.expires_at`을 설정합니다.

### X.509-SVID 검증 (`validate_x509_svid` / `validate_x509_svid_at`) {#x-509-svid-validation-validatex509svid-validatex509svidat}

1. **PEM 체인 및 DER 디코딩**: `Certificate.from_pem_chain(cert_pem)`으로 PEM에서 리프 및 선택적 중간 인증서를 디코딩하고 `core.security.x509.certificate.parse_certificate`로 각 인증서를 파싱합니다.
2. **SPIFFE 리프 검사**: `BasicConstraints cA=TRUE`(`leaf.is_ca()`)인 리프 인증서를 거부하고, `leaf.allows_client_auth()`(EKU가 없거나 `clientAuth` / `anyExtendedKeyUsage` 허용)를 요구하며, `leaf.uri_sans()`에 `bundle.trust_domain()`에 속하는 `SpiffeId`로 파싱 가능한 URI SAN이 **정확히 하나** 포함될 것을 요구합니다(신뢰 도메인이 일치하지 않으면 `AuthRejection.UntrustedSource` 반환).
3. **RFC 5280 §6.1 경로 구축 및 검증**: `bundle.cas()`를 `core.security.x509.trust_store.TrustStore`에 로드하고, `core.security.x509.path_building.build_paths(&leaf, &intermediates, &trust)`로 후보 체인을 구축한 뒤, `core.security.x509.path_validation.validate_path`(`input_default(chain, now_unix)`)를 실행해 서명, 유효 기간, 발급자/주체 DN 체이닝, CA/keyCertSign/pathLen 제한, 이름 제약 및 중요 확장을 검증합니다. 유효한 후보 경로가 없으면 `PathError.Expired`는 `AuthRejection.Expired`로 매핑되고 그 외 검증 오류는 `AuthRejection.InvalidCredential`로 매핑됩니다.
4. **Principal 구성**: `leaf.validity_unix_bounds()`(`notAfter`)에서 `expires_at`을 도출하고 `Principal.claims`에 `"spiffe.trust_domain"`과 `"spiffe.path"`를 채웁니다.

## 요청 처리 및 HTTP 거부 매핑 {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**: `authorization` 헤더를 읽고 `Bearer ` 접두사를 요구하며, `provider.jwt_bundle()`에 대해 `validate_jwt_svid`를 호출합니다.
- **`AuthMode.Mtls`**: `x-weft-client-cert`에서 PEM 인증서 체인을 읽고 `provider.x509_bundle()`에 대해 `validate_x509_svid`를 호출합니다(신뢰할 수 있는 TLS 종단기가 기존 헤더를 제거하고 독점적으로 채우는 경우가 아니라면 이 헤더를 검증되지 않은 입력으로 취급하십시오).
- 검증에 성공하면 `SpiffeAuthHandler`는 내부 핸들러를 호출하기 전에 `x-weft-spiffe-id`에 `principal.spiffe_id().to_uri()`를 기록합니다.
- 거부 시 `SpiffeAuthHandler<P, H>`는 완료된 HTTP `Response`를 반환합니다(`Handler.Error = H.Error` 유지):

| 요청 조건 | `AuthRejection` 배리언트 | HTTP 상태 | 응답 본문 |
| --- | --- | :---: | --- |
| 필수 헤더 누락 | `MissingCredential` | `401` | `missing credential` |
| JWT 헤더에 `Bearer ` 접두사 없음, `alg=none` 또는 미지원 알고리즘 사용, EdDSA 검증 실패, 또는 `exp`/`sub` 누락/형식 오류 | `InvalidCredential` | `401` | `invalid credential` |
| X.509 PEM/DER 형식 오류, 리프에 `cA=TRUE`, EKU가 `clientAuth` 비허용, URI SAN 개수가 1이 아니거나 잘못된 SPIFFE ID, 또는 RFC 5280 §6.1 경로 검증 실패 | `InvalidCredential` | `401` | `invalid credential` |
| 만료된 JWT-SVID(`exp`가 60초 여유 초과) 또는 만료된 X.509-SVID 인증서 체인 | `Expired` | `401` | `credential expired` |
| 신뢰 번들 없음/형식 오류, JWK `kid` 알 수 없음/모호함, 번들 CA로의 X.509 경로 없음, 또는 `bundle.trust_domain()` 외부의 SPIFFE ID | `UntrustedSource` | `403` | `untrusted issuer` |

`AuthRejection`은 `http_status(&self) -> Int`, `public_message(&self) -> Text`를 노출하고 `IntoResponse`를 구현합니다.

## `Principal` 검사 {#principal-inspection}

`Principal`은 검증된 SPIFFE 신원을 나타내며 다음을 노출합니다:

| 메서드 | 시그니처 | 의미론 |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | 파싱된 SPIFFE ID 대여 |
| `expires_at` | `expires_at(&self) -> Instant` | 자격 증명 만료 타임스탬프 반환 |
| `claims` | `claims(&self) -> &Map<Text, Text>` | 검증된 JWT/SVID 클레임 대여 |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | `spiffe_id.to_uri()`를 세그먼트 단위로(`/` 구분) 비교; `*`는 `/`를 넘지 않고 하나의 전체 세그먼트와 일치 |

## 동작하는 미들웨어 예제 {#worked-server-example}

```verum
mount core.base.protocols.{Send, Sync};
mount core.net.http.{Method, Response};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_text};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthHandler, SpiffeAuthLayer, TrustBundleProvider};
mount core.security.spiffe.svid.{JwtBundle, X509Bundle};

type StaticBundles is {
    trust_domain: Text,
    jwks_json: Text,
};

implement Send for StaticBundles {}
implement Sync for StaticBundles {}

implement TrustBundleProvider for StaticBundles {
    fn x509_bundle(&self) -> Maybe<X509Bundle> { Maybe.None }
    fn jwt_bundle(&self) -> Maybe<JwtBundle> {
        Maybe.Some(JwtBundle.new(self.trust_domain.clone(), self.jwks_json.clone()))
    }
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

fn build_spiffe_app(bundles: StaticBundles) -> SpiffeAuthHandler<StaticBundles, Router> {
    let router = Router.new()
        .route("/whoami", Method.Get, WhoAmIHandler);

    let auth = SpiffeAuthLayer.jwt(bundles);
    ServiceBuilder.new(router)
        .layer(&auth)
        .build()
}
```

## 함께 보기 {#see-also}

- [`core.security.spiffe`](/ko/docs/stdlib/security/spiffe) — `SpiffeId`, `X509Svid`, `JwtSvid`, 신뢰 번들 및 `X509Certificate.{allows_client_auth, uri_sans}` 헬퍼.
- [Handler 및 FromRequest 추출기](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [오류 모델](./error)
