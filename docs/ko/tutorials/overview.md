---
sidebar_position: 1
title: "튜토리얼"
description: "단계별로 따라 하며 처음부터 동작하는 프로그램을 완성하는 가이드입니다."
slug: "/ko/docs/tutorials"
locale: "ko"
canonicalId: "tutorials/overview"
canonicalSha256: "fb4b3bc4e23f1bdc"
---

# 튜토리얼 {#tutorials}

단계별로 길게 따라 해 보는 구현 가이드입니다. 각 튜토리얼은 실행 가능한
프로그램을 하나씩 완성하면서 언어의 일관된 한 영역을 다룹니다. 모든
튜토리얼은 **어떤 순서로든** 읽을 수 있도록 구성되어 있으며, 각 문서마다
선수 지식과 다루는 핵심 개념을 명확히 안내합니다.

**모든 튜토리얼의 선수 지식**:
[설치](/ko/docs/getting-started/installation) 및
[언어 둘러보기](/ko/docs/getting-started/tour).

작업 중심의 짧은 코드 조각을 찾고 계신가요?
**[쿡북](/ko/docs/cookbook)**을 참고하십시오.

## 빠른 시작 {#quick-start}

아래 학습 경로를 시작하기 전에 15줄짜리 프로그램으로 툴체인이 정상 동작하는지 확인해 보십시오:

```verum
/// First 15-line Verum program uniting a record type, a helper function, and an assertion.
type Step is { name: Text, minutes: Int };

fn total_minutes(steps: &List<Step>) -> Int {
    let mut sum = 0;
    let mut i = 0;
    while i < steps.len() {
        sum = sum + steps[i].minutes;
        i = i + 1;
    }
    sum
}

fn main() {
    let track: List<Step> = [
        Step { name: "setup", minutes: 5 },
        Step { name: "types", minutes: 15 },
        Step { name: "verify", minutes: 10 },
    ];
    let total = total_minutes(&track);
    assert_eq(total, 30);
    print(f"tutorials-overview track duration = {total} min");
}
```

## 학습 경로 선택하기 {#picking-a-track}

| 배우고 싶은 주제…                                        | 시작하기                                                              |
|----------------------------------------------------------|-----------------------------------------------------------------------|
| 작은 프로젝트를 통해 언어 전반을 처음부터 끝까지 익히기  | **[타입 안전 CLI 도구](/ko/docs/tutorials/cli-tool)**                 |
| 단위 테스트, `@test_case`, 속성 기반 테스트, 벤치마크    | **[테스트 워크스루](/ko/docs/tutorials/testing-walkthrough)**         |
| 정제 타입과 정형 검증                                    | **[정제 타입](/ko/docs/tutorials/refinement-types)**                  |
| 패턴 매칭, `match`, 액티브 패턴                          | **[패턴 매칭](/ko/docs/tutorials/pattern-matching)**                  |
| 프로토콜과 트레이트 방식의 제네릭 프로그래밍             | **[프로토콜](/ko/docs/tutorials/protocols)**                          |
| 컨텍스트 주입(DI)                                        | **[컨텍스트 시스템](/ko/docs/tutorials/context-system)**              |
| 비동기 런타임, nursery, select                           | **[비동기 파이프라인](/ko/docs/tutorials/async-pipeline)**            |
| 메모리 모델과 3계층 참조 시스템                          | **[메모리 안전성](/ko/docs/tutorials/memory-safety)**                 |
| 본격적인 프로그램 구현(파서, 머신러닝)                   | **[파서](/ko/docs/tutorials/parser)** / **[작은 신경망](/ko/docs/tutorials/small-nn)** |

## 입문자용 {#for-beginners}

### [타입 안전 CLI 도구 만들기](/ko/docs/tutorials/cli-tool) — 30분 {#build-a-typed-cli-tool-30-min}

플래그, 텍스트/JSON/CSV 출력 형식, 단위 테스트, 벤치마크를 갖춘 커맨드라인
줄·단어·바이트 카운터 `wordcount`를 구현합니다.

- **배우는 내용**: `Result`, `?` 오류 전파, 커맨드라인 인자(`core.base.env`),
  파일 I/O(`core.io.fs`, `Path`), 포맷 문자열, `tests/`의 단위 테스트, `@bench`.
- **선수 지식**: 없음.
- **함께 보기**: [cookbook/cli-tool](/ko/docs/cookbook/cli-tool),
  [cookbook/file-io](/ko/docs/cookbook/file-io),
  [language/error-handling](/ko/docs/language/error-handling).

### [테스트 워크스루](/ko/docs/tutorials/testing-walkthrough) — 30분 {#testing-walkthrough-30-min}

작은 텍스트 유틸리티 라이브러리를 만들면서 단일 `@test`부터 시작해
`@test_case` 테이블, `@property` 축소(shrinking) 및 회귀 잠금, CI 출력
형식, `@bench` 기준선까지 테스트 스위트를 확장해 나갑니다.

- **배우는 내용**: `@test`, `@test_case`, `@property`, 통합 축소,
  `pbt-regressions.json`, `--interp` vs `--aot`, JUnit / SARIF / TAP 출력,
  `verum bench` 기준선.
- **선수 지식**: 없음.
- **함께 보기**: [tooling/testing](/ko/docs/tooling/testing),
  [tooling/property-testing](/ko/docs/tooling/property-testing),
  [guides/testing-best-practices](/ko/docs/guides/testing-best-practices).

### [패턴 매칭](/ko/docs/tutorials/pattern-matching) — 30분 {#pattern-matching-30-min}

작은 Scheme 인터프리터(렉싱, 파싱, 평가)를 직접 작성하면서 패턴 매칭의
모든 형태를 단계별로 살펴봅니다.

- **배우는 내용**: `match`, 레코드 패턴, 배리언트 구조 분해,
  가드(`if` / `where`), `or` 및 `and` 패턴, `is` 타입 검사.
- **선수 지식**: 없음.
- **함께 보기**: [language/patterns](/ko/docs/language/patterns),
  [language/active-patterns](/ko/docs/language/active-patterns),
  [language/destructuring](/ko/docs/language/destructuring).

## 타입 이론용 {#for-type-theory}

### [정제 타입](/ko/docs/tutorials/refinement-types) — 45분 {#refinement-types-45-min}

비어 있지 않음, 범위 제한, 정렬됨 같은 불변식이 런타임이 아니라 컴파일
시점에 SMT 솔버로 검증되는 링 버퍼를 구현합니다.

- **배우는 내용**: `Int { self > 0 }`, `ensures`, `old(x)`, `@verify(formal)`,
  루프의 `invariant` / `decreases`.
- **선수 지식**: `match`에 대한 기본적인 이해.
- **함께 보기**: [language/refinement-types](/ko/docs/language/refinement-types),
  [verification/smt-routing](/ko/docs/verification/smt-routing),
  [cookbook/refinements](/ko/docs/cookbook/refinements).

### [프로토콜](/ko/docs/tutorials/protocols) — 45분 {#protocols-45-min}

작은 직렬화 프레임워크를 구축합니다. `Serialize` 프로토콜을 정의하고,
핵심 타입에 대해 구현하며, 사용자 타입에 대해 파생(derive)합니다.

- **배우는 내용**: `type X is protocol { ... }`, `implement ... for ...`,
  연관 타입, 제네릭 바운드, `extends`를 통한 프로토콜 확장, `@derive`.
- **선수 지식**: 제네릭.
- **함께 보기**: [language/protocols](/ko/docs/language/protocols),
  [language/generics](/ko/docs/language/generics),
  [cookbook/write-a-derive](/ko/docs/cookbook/write-a-derive).

## 애플리케이션용 {#for-applications}

### [검증된 HTTP 서비스 만들기](/ko/docs/tutorials/http-service) — 60분 {#build-a-verified-http-service-60-min}

정제 타입 라우트, 컨텍스트로 주입되는 스토리지, 구조적 동시성을 갖춘
작은 URL 단축 서비스를 구현합니다.

- **배우는 내용**: 라우팅, 정제 타입, `nursery`, `Semaphore`로 제한된 워커,
  `provide`된 모의 객체(mock)로 테스트하기, 루프 불변식을 포함한 `@verify(formal)`.
- **선수 지식**: CLI 튜토리얼(프로젝트 구조 파악용).
- **함께 보기**: [cookbook/http-server](/ko/docs/cookbook/http-server),
  [language/async-concurrency](/ko/docs/language/async-concurrency).

### [검증된 HTTP/3 서비스 만들기](/ko/docs/tutorials/h3-service) — 75분 {#build-a-verified-http-3-service-75-min}

정제 타입 토픽과 `nursery`로 제한된 팬아웃을 사용해 QUIC 및 TLS 1.3 위에서
동작하는 이벤트 스트리밍 HTTP/3 서비스 `tickr`를 구현합니다.

- **배우는 내용**: TLS 1.3 인증서 설정, `H3Server`, QUIC 리스너,
  정제 타입 구독 토픽, Server-Sent Events 스트리밍, 관측 가능성(observability).
- **선수 지식**: HTTP 서비스 튜토리얼 또는 HTTP/3 서버 레시피.
- **함께 보기**: [cookbook/h3-server](/ko/docs/cookbook/h3-server),
  [cookbook/refinements](/ko/docs/cookbook/refinements).

### [컨텍스트 시스템](/ko/docs/tutorials/context-system) — 30분 {#context-system-30-min}

기존 함수를 암묵적 전역 상태 기반에서 완전히 명시적인 `using [...]`
형태로 점진적으로 리팩토링합니다.

- **배우는 내용**: `context`, `provide`, 조건부 컨텍스트(`if cfg.feature`),
  이름 지정/별칭 컨텍스트, 순수성 증명을 위한 부정 컨텍스트.
- **선수 지식**: CLI 튜토리얼.
- **함께 보기**: [language/context-system](/ko/docs/language/context-system),
  [`stdlib/context`](/ko/docs/stdlib/context).

## 라이브러리용 {#for-libraries}

### [처음부터 파서 작성하기](/ko/docs/tutorials/parser) — 45분 {#write-a-parser-from-scratch-45-min}

작은 산술 DSL을 위한 콤비네이터 스타일 파싱을 구현합니다.

- **배우는 내용**: 함수 타입, `Maybe` 기반 성공/실패, 콤비네이터 합성,
  `Heap<T>`를 사용한 재귀 AST, 속성 기반 테스트.
- **선수 지식**: 제네릭, 패턴.
- **함께 보기**: [cookbook/regex](/ko/docs/cookbook/regex),
  [language/functions](/ko/docs/language/functions).

## 시스템용 {#for-systems}

### [검증된 자료구조](/ko/docs/tutorials/verified-data-structure) — 60분 {#a-verified-data-structure-60-min}

정렬된 리스트를 구현하고 `@verify(formal)`로 정렬 불변식을 증명합니다.

- **배우는 내용**: 정제 반영(refinement reflection), 불변식, 반영된 술어,
  루프 불변식, 종료성을 위한 `decreases`.
- **선수 지식**: 정제 타입 튜토리얼.
- **함께 보기**: [language/refinement-types](/ko/docs/language/refinement-types),
  [language/proof-dsl](/ko/docs/language/proof-dsl),
  [cookbook/calc-proofs](/ko/docs/cookbook/calc-proofs).

### [메모리 안전성](/ko/docs/tutorials/memory-safety) — 45분 {#memory-safety-45-min}

자기 참조 자료구조(이중 연결 리스트)를 세 가지 방식으로 구현합니다:
`&T`(Tier 0 기본값), 이스케이프 분석이 허용하는 곳의 `&checked T`, 그리고
직접 증명 의무를 작성하는 `&unsafe T`.

- **배우는 내용**: 3계층 참조 모델, CBGR(권한 기반 세대 참조), 세대 태그,
  `ThinRef` / `FatRef`, `Cell` / `RefCell`을 통한 안전한 내부 가변성,
  이스케이프 분석, Tier 1이 자동으로 적용되는 조건.
- **선수 지식**: 없음(단, 소유권 모델의 밀도가 높습니다).
- **함께 보기**: [language/memory-model](/ko/docs/language/memory-model),
  [language/references](/ko/docs/language/references),
  [language/cbgr](/ko/docs/language/cbgr),
  [cookbook/arenas](/ko/docs/cookbook/arenas).

## 동시성용 {#for-concurrency}

### [역압(backpressure)이 있는 비동기 파이프라인](/ko/docs/tutorials/async-pipeline) — 55분 {#an-async-pipeline-with-backpressure-55-min}

바운드 채널, 재시도 로직, 종료 시그널에 따른 우아한 종료(graceful shutdown)를
갖춘 팬아웃-팬인 구조를 구현합니다.

- **배우는 내용**: 채널, `select`, `Semaphore`, 슈퍼바이저 패턴, 시그널 처리,
  정제 타입 단계 계약, 구조적 취소, `nursery`의 타임아웃 핸들러.
- **선수 지식**: 컨텍스트 시스템 튜토리얼.
- **함께 보기**: [language/async-concurrency](/ko/docs/language/async-concurrency),
  [cookbook/channels](/ko/docs/cookbook/channels),
  [cookbook/scheduler](/ko/docs/cookbook/scheduler),
  [cookbook/resilience](/ko/docs/cookbook/resilience).

## ML / 수치 연산용 {#for-ml-numerics}

### [작은 신경망 학습하기](/ko/docs/tutorials/small-nn) — 45분 {#train-a-small-neural-net-45-min}

자동 미분(autodiff)을 지원하는 `math.nn`을 사용해 MNIST 분류기를 구현합니다.

- **배우는 내용**: 텐서, 정적 형상, `autodiff.value_and_grad`,
  `nn.Linear`, `AdamW`, 학습 루프, 의존 타입을 통한 형상 검증.
- **선수 지식**: 정제 타입을 알면 도움이 되지만 필수는 아닙니다.
- **함께 보기**: [`stdlib/math`](/ko/docs/stdlib/math),
  [cookbook/shape-safe](/ko/docs/cookbook/shape-safe).

## 튜토리얼 이후의 다음 단계 {#what-s-next-after-tutorials}

- **[쿡북](/ko/docs/cookbook)** — 자주 쓰이는 작업을 위한 짧고 집중된 레시피입니다.
- **[언어 레퍼런스](/ko/docs/language/overview)** — 각 기능에 대한 규범적 설명입니다.
- **[표준 라이브러리](/ko/docs/stdlib/overview)** — 전체 API 카탈로그입니다.
- **[아키텍처](/ko/docs/architecture/overview)** — 컴파일러, VBC(Verum 바이트코드), 런타임 계층, SMT 백엔드가 어떻게 맞물려 동작하는지 설명합니다.
