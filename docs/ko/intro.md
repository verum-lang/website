---
sidebar_position: 1
title: 소개
description: "Verum 언어 플랫폼(언어, 실행, 라이브러리, 도구, 검증)을 살펴보고 시작 지점을 선택합니다."
slug: "/ko/docs/intro"
locale: "ko"
canonicalId: "intro"
canonicalSha256: "a3f5f1c54f15e378"
---

# Verum 언어 플랫폼 {#the-verum-language-platform}

**Verum은 시스템 프로그래밍 언어, 실행 엔진, 표준 라이브러리, 개발자 도구, 그리고 검증 인프라를 하나의 플랫폼으로 통합합니다.** Verum의 핵심 설계 질문은 프로그램의 전체 수명 주기 동안 타입, 메모리, 의존성, 계약, 아키텍처가 어떻게 서로 협력하도록 만들 것인가입니다.

일반적인 함수, 레코드, 패턴 매칭부터 시작할 수 있습니다. 정제는 값에 대한 제약을 표현하고, 컨텍스트는 의존성에 이름을 부여하며, 계약과 증명은 더 강력한 속성을 명시하고 검증할 수 있게 합니다. 플랫폼의 지향점은 이러한 계층들을 긴밀하게 연결하여 시스템에 대한 주장을 구현과 검증 양쪽 모두로 추적할 수 있도록 하는 것입니다.

## 30초 만에 살펴보는 Verum {#verum-in-30-seconds}

```verum
type Positive is Int { self > 0 };
type Order is { id: Positive, amount: Positive };
type Status is Pending | Paid(Positive);

implement Order {
    fn settle(&self) -> Status {
        Status.Paid(self.amount)
    }
}

fn main() {
    let order = Order { id: 1, amount: 42 };
    match order.settle() {
        Status.Paid(total) => print(f"Order {order.id} paid: {total}"),
        Status.Pending     => print(f"Order {order.id} pending"),
    }
}
```

이 코드를 `order.vr`로 저장한 뒤 `verum run --interp order.vr`을 실행하면(`--interp`는 `--tier interpret`의 축약형이며, `Order 1 paid: 42` 출력) 프로그램이 동작하며, `verum verify order.vr`을 실행하면 `Positive` 정제 타입을 정적으로 해소합니다. 통합된 단일 `type ... is` 구문이 정제 타입, 레코드, 합 타입을 모두 포괄하고, `implement`가 메서드를 연결하며, `match`가 완전성(exhaustiveness)을 검사하고, `print(f"...")`는 매크로 구문 없이 출력을 포맷하고 기록합니다.

## 시작 지점 선택하기 {#choose-a-starting-point}

| 목표 | 여기서 시작하기 | 이어서 살펴보기 |
|------|-----------------|-----------------|
| Rust, TypeScript, Go 또는 C++에서 전환하는 경우 | [멘탈 모델과 로제타 스톤](/ko/docs/getting-started/mental-model) | [마이그레이션 가이드](/ko/docs/migrating/from-rust) |
| 프로그램 실행하기 | [설치](/ko/docs/getting-started/installation) | [처음 한 시간](/ko/docs/getting-started/first-hour) |
| 문법 익히기 | [언어 둘러보기](/ko/docs/getting-started/tour) | [언어 레퍼런스](/ko/docs/language/overview) |
| 애플리케이션 구축하기 | [프로젝트 구조](/ko/docs/getting-started/project-structure) | [표준 라이브러리](/ko/docs/stdlib/overview) |
| 정확성 검사 추가하기 | [정제 타입](/ko/docs/language/refinement-types) | [계약](/ko/docs/verification/contracts) |
| 실행 방식 이해하기 | [런타임 티어](/ko/docs/architecture/runtime-tiers) | [컴파일 파이프라인](/ko/docs/architecture/compilation-pipeline) |
| 진단 메시지 조사하기 | [진단 메시지](/ko/docs/reference/diagnostics) | [CLI 레퍼런스](/ko/docs/reference/cli-commands) |

## 계층 간 결합 방식 {#how-the-layers-fit-together}

### 언어와 데이터 {#language-and-data}

레코드, 합 타입, 완전성 매칭으로 도메인을 모델링합니다. 프로토콜과 제네릭은 재사용 가능한 동작을 표현합니다. `List`, `Map`, `Set`, `Text`는 공통 컬렉션 어휘를 제공하며, `Result`와 `Maybe`는 실패 가능한 연산과 선택적 값을 나타냅니다.

[타입](/ko/docs/language/types)부터 시작한 다음 [프로토콜](/ko/docs/language/protocols)과 [제네릭](/ko/docs/language/generics)을 살펴보십시오. 정규화된(qualified) 타입 이름은 선언을 소유한 모듈을 식별하므로, 필드가 동일한 두 레코드라도 서로 다른 타입일 수 있습니다.

### 실행과 메모리 {#execution-and-memory}

컴파일러는 소스를 Verum 바이트코드로 하향 변환(lowering)합니다. 인터프리터는 해당 바이트코드를 직접 실행하고, LLVM AOT는 이를 네이티브 프로그램으로 컴파일합니다. 동작을 비교할 때는 명시적 모드를 사용하십시오:

```bash
verum run --tier interpret events.vr   # 축약형: verum run --interp events.vr
verum run --tier aot events.vr         # 축약형: verum run --aot events.vr
```

`--interp`와 `--aot`는 각각 `--tier interpret`와 `--tier aot`의 축약형입니다. 두 모드는 언어와 중간 표현을 공유하지만, 사용하려는 워크로드에 대한 구현 지원 범위는 별도로 평가해야 합니다. [런타임 가이드](/ko/docs/architecture/runtime-tiers)에서 모드 선택과 제한 사항을 설명합니다.

참조 한정자(reference qualifier)는 접근 및 검사 정책을 기술합니다. 이는 실행 모드나 소유권, 리소스 정리와는 별개입니다. 수명 보장을 표현하기 위해 참조 한정자에 의존하기 전에 [참조 가이드](/ko/docs/language/references)를 읽어 보십시오.

### 의존성, 동시성 및 라이브러리 {#dependencies-concurrency-and-libraries}

함수의 `using [...]` 절은 함수가 필요로 하는 컨텍스트를 명시합니다. 이를 통해 로깅이나 시계(clock) 같은 의존성이 함수 인터페이스의 일부가 됩니다. 자세한 내용은 [컨텍스트 시스템](/ko/docs/language/context-system)을 참조하십시오.

비동기 API에도 실행 계약이 있습니다. 현재 구현에서는 비동기 함수를 호출하면 본문이 즉시(eagerly) 실행되기 시작하므로, 이미 계산된 결과를 타임아웃이나 취소 래퍼에 전달한다고 해서 원래 연산을 중단할 수 있게 된다고 가정해서는 안 됩니다. 연산 경계에 대해서는 [비동기 가이드](/ko/docs/language/async-concurrency)에서 설명합니다.

[표준 라이브러리](/ko/docs/stdlib/overview)는 기본 컬렉션, I/O, 동시성 및 애플리케이션 모듈을 아우릅니다. 각 모듈의 레퍼런스와 문서화된 상태를 확인하여 API와 지원되는 경로를 평가하십시오.

### 계약, 증명 및 아키텍처 {#contracts-proofs-and-architecture}

정제는 타입에 술어(predicate)를 부여합니다. 계약은 사전 요구 사항과 사후 조건을 표현합니다. 검증 설정은 검증 의무가 실행 중에 검사될지, 정적으로 해소될지, 아니면 인증서(certificate)를 동반할지를 결정합니다. 런타임 검사에는 런타임 비용이 따르며, 증명 보장은 해당 속성, 지원되는 구문, 명시된 가정에 따라 달라집니다.

애플리케이션 수준의 속성은 [계약](/ko/docs/verification/contracts)을, 명시적인 증명 작업은 [증명](/ko/docs/verification/proofs)을, 검사 경계에 대해서는 [신뢰 커널](/ko/docs/architecture/trusted-kernel)을 읽어 보십시오. 특정 속성에 대한 검증 자체가 컴파일러, 라이브러리 또는 배포 환경까지 인증해 주는 것은 아닙니다.

[타입으로서의 아키텍처](/ko/docs/architecture-types)는 동일한 개념을 역량(capability), 의존성, 경계 불변식까지 확장합니다. 아키텍처 주장과 그 수명 주기 상태는 의도된 구조를 검사 가능하게 만듭니다.

### 도구와 개발 루프 {#tools-and-the-development-loop}

CLI는 포맷팅, 테스트, 분석 명령과 함께 컴파일과 실행을 하나로 묶어 제공합니다. 에디터, 소스 아키텍처 뷰, 소스 바인딩 실행 결과를 갖춘 통합 로컬 작업 공간을 사용하려면 `verum studio .` 명령으로 **Verum Studio**를 실행하십시오([Studio 개요](/ko/studio) 및 [Studio 매뉴얼](/ko/docs/tooling/studio) 참조). 에디터 통합에는 언어 서버(language server)가 사용됩니다. [CLI 도구](/ko/docs/tooling/cli), [에디터 지원](/ko/docs/tooling/lsp), 또는 [명령어 레퍼런스](/ko/docs/reference/cli-commands)부터 시작해 보십시오.

## 현재 구현 상태 {#current-implementation}

**알려진 제한 사항:** 인터프리터와 네이티브 AOT의 지원 범위는 상호 대체 가능하지 않습니다. 네이티브 리소스 소멸과 임포트된 제네릭 및 호출 가능 타입(callable type)의 일부 조합에는 여전히 해결되지 않은 정확성 격차가 존재합니다. API가 존재하거나 타입 검사를 통과하거나 인터프리터 실행이 성공했다고 해서 동일한 프로그램이 네이티브 배포 준비를 마쳤음을 의미하지는 않습니다. 영향을 받는 계약에 대해서는 [실행 가이드](/ko/docs/architecture/runtime-tiers)와 [참조](/ko/docs/language/references)를 확인하십시오.

구체적인 평가를 위해서는 툴체인 버전, 타깃, 실행 모드 및 설정을 기록하고, 해당 구성에서 프로그램의 성공 경로와 실패 경로를 모두 실행해 보십시오. 프로세스 종료 상태뿐만 아니라 관측 가능한 출력과 리소스 동작도 확인하십시오. 이러한 검사를 애플리케이션과 함께 유지하면 툴체인 변경 사항을 동일한 요구 사항을 기준으로 평가할 수 있습니다.

산업 수준의 신뢰성은 이 플랫폼의 엔지니어링 목표입니다. 준비 상태(readiness)는 지원되는 구성과 검증된 워크로드가 갖는 속성이며, 사용자가 의존하는 보장 뒤에는 명시적인 한계와 근거가 뒷받침됩니다.
