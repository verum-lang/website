---
sidebar_position: 11
title: "SPIFFE 워크로드 신원"
description: "Weft의 공유 신뢰 번들 소스를 구성하고 HTTP 자격 증명 거부를 해석합니다."
locale: "ko"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "312d4a5c64c36d97"
slug: "/ko/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`SpiffeAuthLayer.jwt(provider)`와 `SpiffeAuthLayer.mtls(provider)`는 Weft 핸들러를 감쌉니다. 두 생성자 모두 하나의 `TrustBundleProvider` 소유권을 `Shared<P>` 내부로 가져갑니다. `Layer.wrap`을 통해 동일한 레이어로 빌드된 핸들러들은 해당 제공자(provider)를 공유하므로 신뢰 번들 캐시를 제자리(in-place)에서 갱신할 수 있습니다. 제공자는 `TrustBundleProvider + Send + Sync + 'static`을 구현해야 합니다.

`core.net.weft.spiffe`의 모든 공개 항목은 `core.net.weft` 통합 모듈에서도 다시 내보냅니다.

```verum
public type AuthMode is
    | Jwt
    | Mtls;

public type AuthRejection is
    | MissingCredential
    | InvalidCredential(Text)
    | Expired
    | UntrustedSource;
```

## 요청 처리 {#request-handling}

JWT 레이어는 `authorization` 헤더를 읽고 `Bearer ` 접두사를 요구합니다. mTLS 레이어는 `x-weft-client-cert`에 제공된 인증서 텍스트를 읽으며, 이 텍스트는 검증되지 않은 입력으로 취급합니다.

두 모드 모두에서 현재 Weft 검증 함수(`core/net/weft/spiffe.vr`의 `runtime_validate_jwt_svid` 및 `runtime_validate_x509_svid`)는 번들이 존재할 때마다 안전 측으로 실패(fail closed)하여 `AuthRejection.InvalidCredential`을 반환합니다. 따라서 모든 요청은 거부를 받게 되며, 내부 애플리케이션은 인증된 주체(principal)를 전달받지 못합니다. 검증이 성공하면 `SpiffeAuthHandler`는 내부 핸들러를 호출하기 전에 `x-weft-spiffe-id`에 `principal.spiffe_id().to_uri()`를 기록합니다.

| 입력 | 거부 배리언트 | HTTP 상태 | 응답 본문 |
|---|---|---|---|
| 필수 자격 증명 없음 | `MissingCredential` | 401 | `missing credential` |
| JWT 헤더에 `Bearer ` 접두사가 없음 | `InvalidCredential` | 401 | `invalid credential` |
| 자격 증명은 있으나 해당하는 신뢰 번들이 없음 | `UntrustedSource` | 403 | `untrusted issuer` |
| 자격 증명과 일치하는 종류의 번들이 모두 있음 | `InvalidCredential` | 401 | `invalid credential` |

`AuthRejection.Expired`는 `credential expired` 본문과 함께 HTTP 상태 401로 매핑됩니다. `AuthRejection`은 `http_status(&self) -> Int`와 `public_message(&self) -> Text`를 노출하며 `IntoResponse`를 구현합니다.

거부는 완료된 HTTP 응답입니다. `SpiffeAuthHandler<P, H>`는 `Handler`를 구현하며, 연관 타입 `Error`는 내부 핸들러의 `H.Error`를 그대로 유지합니다.

## 신뢰 번들 {#trust-bundles}

```verum
public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

레이어는 예상 형식의 자격 증명을 제공하는 각 요청마다 제공자에게 해당 번들을 요청합니다. 제공자는 자체 캐시, 갱신 정책 및 모든 백그라운드 갱신 작업을 소유합니다. `JwtBundle`과 `X509Bundle`은 `core.security.spiffe.svid`에 선언되어 있습니다.

## 주체(Principal) 데이터 {#principal-data}

`Principal`은 검증된 SPIFFE 신원을 나타내는 레코드이며 다음 접근자(accessor)를 제공합니다:

```text
Principal.spiffe_id(&self) -> &SpiffeId
Principal.expires_at(&self) -> Instant
Principal.claims(&self) -> &Map<Text, Text>
Principal.matches(&self, pattern: &Text) -> Bool
```

`Principal.matches(pattern)`는 `spiffe_id.to_uri()`의 URI를 `/`로 구분된 세그먼트 단위로 비교합니다. `*`는 하나의 완전한 세그먼트와 일치하며 `/`를 넘지 못합니다. 요청 게이트는 자격 증명 검증이 성공하기 전까지는 `Principal`을 생성할 수 없습니다.

[Weft 핸들러 계약](./handler) 및 [레이어 합성](./service)을 참고하십시오.
