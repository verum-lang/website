---
sidebar_position: 14
title: capabilities — 지원되는 경계
description: 값 수준의 역량 제한, 런타임 권한 게이팅, 지원되지 않는 인가 애너테이션, 그리고 런타임 분류 레이블과의 구분.
locale: "ko"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "adc0aa766d09b70d"
slug: "/ko/docs/stdlib/security/capabilities"
---

# 역량과 분류 경계 {#capabilities-and-classification-boundaries}

`core.security.capabilities`는 사용 가능한 표준 라이브러리 모듈이 아니며,
`@cap(...)` 또한 내장 인가 계약이 아닙니다. 누가 함수를 호출하거나
민감한 데이터를 공개할 수 있는지 결정하기 위해 이를 사용하지 마십시오.
인식되지 않은 속성은 경고와 함께 허용될 수 있으며, 컴파일이
성공하더라도 해당 애너테이션이 정책을 강제한다는 것을 의미하지는 않습니다.
[속성 레지스트리](/ko/docs/reference/attribute-registry)를 참조하십시오.

시스템 콜 및 리소스 스코프에 대한 명시적인 런타임 권한 검사를 위해
표준 라이브러리는 별도의 모듈인 `core.security.permission`
(`check_permission`, `PermissionScope`, `PermissionDenied`)을 제공하며,
이는 값 수준의 역량 타입 및 컴파일러 분류 애너테이션과는 독립적으로 동작합니다.

## 값에 대한 역량 제한 {#capability-restrictions-on-values}

언어에는 별도의 역량 제한 타입 형식인 `T with [Read, Write]`가 있습니다.
이는 함수에 권한을 부여하는 것이 아니라 값에 대한 제한을 기술합니다.
지원되는 타입 관계와 그 한계에 대해서는
[역량 감쇠(capability attenuation)](/ko/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired)를
참조하십시오.

이러한 제한은 사용자 인증을 구현하거나 런타임 보안 레이블로부터
권한을 도출하지 않습니다. 애플리케이션 코드는 보호된 연산을 수행하기 전에
반드시 자격 증명을 검증하고 자체 인가 정책을 적용해야 합니다.

## 런타임 레이블과 등급 해제 {#runtime-labels-and-declassification}

[`core.security.labels`](/ko/docs/stdlib/security/labels)는 런타임
분류 태그를 제공합니다. `Labeled<T>`는 레이블 타입 매개변수가 아니라
런타임 `Label` 필드를 가집니다. 해당 API에는 `declassify(Labeled<T>)` 함수,
역량 기반 추출기, 또는 레이블 변경에 대한 자동 감사 기능이 없습니다.

이 모듈의 `combine` 콜백은 원시 값을 전달받습니다. 출력 태그는
콜백이 로그나 다른 출력으로 무엇을 보낼 수 있는지 제약하지 않습니다.
`@cap` 애너테이션이나 추론된 등급 해제 보고서에 의존하는 대신
해당 연산을 직접 검토하십시오.

## 컴파일러 분류 애너테이션 {#compiler-classification-annotations}

`@classification` 및 `@declassify`에 대한 컴파일러 처리는 런타임
`Labeled<T>` 태그와 분리되어 있습니다. 분류 하향 흐름 워커(down-flow walker)에서
함수에 `@declassify`가 지정되면 해당 함수의 본문이 건너뛰어집니다.
이는 `Labeled<T>`를 추출하거나, `@cap` 부여를 요구하거나,
데이터 공개가 안전함을 증명하지 않습니다.

일반 컴파일 파이프라인은 상승된 `mls_level` 하에서 선언 및 컨텍스트 경계
검사를 강제합니다. 호출 분류 워커(call-classification walker)는 해당
파이프라인에 통합되어 있지 않으며, 그 분류 사이드카는 어휘적 추적이나
가져온 시그니처 추적을 제공하지 않습니다. 따라서 선언 검사를 통과하더라도
비간섭(noninterference)이 입증되거나 모든 프로시저 간 유출이
방지되는 것은 아닙니다.

애너테이션 리더와 워커는
[`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs)와
[`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs)에
정의되어 있습니다. 런타임 레이블은 이 분석을 자동으로 구성하지 않습니다.
데이터 흐름을 검토할 때는 애너테이션 처리, 애플리케이션 인가, 런타임 레이블
비교를 별개의 관심사로 취급하십시오.

## 관련 안내 {#related-guidance}

- [Labels](/ko/docs/stdlib/security/labels) — 내보낸 API, 태그 순서 및
  콜백 제한 사항.
- [보안 가이드](/ko/docs/guides/security) — 애플리케이션 보안 모범 사례.
- [역량 제한 타입](/ko/docs/language/types#capability-restricted-types)
  — 값 수준의 타입 구문.
