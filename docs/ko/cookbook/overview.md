---
sidebar_position: 1
title: 쿡북
description: 작업 중심 레시피 — 일반적인 Verum 작업을 위한 실제 코드입니다.
slug: "/ko/docs/cookbook"
locale: "ko"
canonicalId: "cookbook/overview"
canonicalSha256: "35790df41e9c447a"
---

# 쿡북 {#cookbook}

실제로 자주 수행하는 작업을 위한 짧고 집중된 레시피입니다. 각 레시피는 자체 완결형이므로 프로젝트의 출발점으로 그대로 복사해 사용할 수 있습니다.

더 긴 단계별 가이드를 원하신다면 **[튜토리얼](/ko/docs/tutorials)**을 참고하십시오.

## 빠른 시작 {#quick-start}

쿡북의 모든 레시피는 자체 완결형이며 `verum run`으로 바로 실행할 수 있습니다:

```verum
/// Quick taste of the Verum Cookbook style: complete, self-contained, runnable `fn main()`.
fn filter_above(values: &List<Int>, cutoff: Int) -> List<Int> {
    let mut kept: List<Int> = List.new();
    for v in values {
        if *v > cutoff {
            kept.push(*v);
        }
    }
    kept
}

fn main() {
    let readings = [12, 45, 8, 63, 29];
    let high = filter_above(&readings, 25);
    assert_eq(high.len(), 3);
    print(f"cookbook-overview kept {high.len()} readings above 25");
}
```

## 데이터 입력받기 {#getting-data-in}

- **[파일을 한 줄씩 읽기](/ko/docs/cookbook/file-io)** — `BufReader`, 비동기 변형, 안전한 쓰기.
- **[JSON 파싱 및 검증](/ko/docs/cookbook/json)** — `JsonValue`로의 엄격한 런타임 파싱, 명시적 타입 지정 레코드 디코딩, 오류 처리 및 JSON Lines.
- **[경계에서 검증하기](/ko/docs/cookbook/validation)** — 시스템 경계에서의 정제 타입; 타입이 지정된 오류 응답.
- **[정규 표현식](/ko/docs/cookbook/regex)** — `Regex.new`를 이용한 패턴 컴파일, 매치 및 캡처 추출, 치환 및 분할.

## 외부와 통신하기 {#talking-to-the-world}

- **[HTTP 클라이언트](/ko/docs/cookbook/http-client)** — 타입이 지정된 응답, 재시도, TLS 설정.
- **[HTTP 서버](/ko/docs/cookbook/http-server)** — 라우팅, 컨텍스트 기반 DI, 테스트 목(mock)을 갖춘 최소한의 타입 서버.
- **[TCP 소켓](/ko/docs/cookbook/tcp)** — 에코 서버, 프레이밍, 하프 클로즈(half-close) 처리.
- **[DNS 조회](/ko/docs/cookbook/dns)** — A/AAAA 레코드, SRV, MX, 타임아웃.
- **[QUIC 클라이언트](/ko/docs/cookbook/quic-client)** — QUIC 클라이언트 어드버타이즈먼트 및 전송 매개변수.
- **[QUIC 서버](/ko/docs/cookbook/quic-server)** — QUIC 서버 전송 매개변수 및 리스너 API.
- **[HTTP/3 클라이언트](/ko/docs/cookbook/h3-client)** — QUIC 기반 `H3Client` 설정, 요청 및 응답.
- **[HTTP/3 서버](/ko/docs/cookbook/h3-server)** — 콜백 또는 비동기 HTTP/3 핸들러를 갖춘 UDP 엔드포인트.

## 코드 실행하기 {#running-code}

- **[비동기 기초](/ko/docs/cookbook/async-basics)** — `spawn`, `.await`, `select`, 취소.
- **[채널](/ko/docs/cookbook/channels)** — 배압(back-pressure)을 지원하는 MPSC, 브로드캐스트, 원샷(one-shot).
- **[제너레이터](/ko/docs/cookbook/generators)** — 동기 `fn*` 및 비동기 `async fn*` 이터레이터.
- **[`nursery`를 활용한 구조적 동시성](/ko/docs/cookbook/nursery)** — 병렬 가져오기, 제한된 병렬성, 취소 의미론.
- **[복원력](/ko/docs/cookbook/resilience)** — 재시도, 서킷 브레이커, 슈퍼비전 정책.
- **[스케줄러](/ko/docs/cookbook/scheduler)** — `TimerInterval` 및 `Interval` 루프, 지터 적용 타이머, `CronExpr` 스케줄 및 데드라인 힙.

## 컬렉션과 상태 {#collections-state}

- **[컬렉션 관용구](/ko/docs/cookbook/collections)** — 그룹화, 카운팅, 정렬, `Map.entry` 패턴.
- **[내부 가변성](/ko/docs/cookbook/interior-mutability)** — `Cell` / `RefCell` / `OnceCell` / `LazyCell` 의사결정 트리.
- **[태스크 간 상태 공유](/ko/docs/cookbook/shared-state)** — `Shared<T>`, 원자적 연산, `Mutex<T>`, `RwLock<T>`, 채널 기반 액터.
- **[공유 소유권](/ko/docs/cookbook/shared-ownership)** — `Shared<T>` 의미론, `Weak<T>`로 순환 참조 끊기.

## 무언가를 증명하는 타입 {#types-that-prove-things}

- **[정제 패턴](/ko/docs/cookbook/refinements)** — 양수 / 0이 아님 / 범위 내 값, 길이 인덱스 컬렉션, 패턴 검증 텍스트, 매개변수 간 정제.
- **[형상 안전 배열](/ko/docs/cookbook/shape-safe)** — 컴파일 타임 차원 검사를 지원하는 `StaticVector` / `StaticMatrix` 및 런타임 형상의 `DynTensor<T>`.
- **[`calc` 증명](/ko/docs/cookbook/calc-proofs)** — 함수 본문 내부에서의 등식 추론.
- **[`@verify(formal)` 추가하기](/ko/docs/cookbook/adding-verification)** — 런타임 검사를 SMT로 증명된 불변식으로 승격하기.
- **[리플렉션 친화적 술어](/ko/docs/cookbook/logic-functions)** — 검증기가 자동으로 펼치는 순수 함수 작성하기.
- **[SMT 실패 디버깅](/ko/docs/cookbook/smt-debug)** — 반례 진단, 타임아웃, 전략 상향 조정.
- **[OWL 2 추론](/ko/docs/cookbook/owl2-reasoning)** — 온톨로지 분류, 일관성 검사, `count_o`, Functional-Style Syntax 왕복 변환.

## 메모리 {#memory}

- **[실전에서의 참조](/ko/docs/cookbook/references)** — `&T` vs `&checked T` vs `&unsafe T` 사용 시점.
- **[아레나](/ko/docs/cookbook/arenas)** — `GenerationalArena`, 스냅샷 및 일괄 초기화, `MemStackAllocator`, 스코프 지정 할당 컨텍스트.

## 메타프로그래밍 {#metaprogramming}

- **[`@derive(...)` 작성하기](/ko/docs/cookbook/write-a-derive)** — `@derive(DisplayAll)` 및 `@derive(Getters)` 전체 워크스루.

## 시스템 {#systems}

- **[CLI 도구](/ko/docs/cookbook/cli-tool)** — `core.cli` 앱 및 하위 명령, TOML 설정 파일, 오류 체인, 종료 코드 및 스피너.
- **[Elm 루프로 만드는 TUI](/ko/docs/cookbook/tui)** — 7계층 터미널 프레임워크, 씬(scene), 이벤트 처리.
- **[FFI](/ko/docs/cookbook/ffi)** — C 라이브러리 호출, 경계 계약, 소유권 이전.
- **[셸 스크립팅](/ko/docs/cookbook/shell-scripting)** — 타입 안전 이스케이핑, 구조적 동시성, 타입 지정 명령 DSL.

## 테스트와 린팅 {#testing-linting}

- **[테스트 레시피](/ko/docs/cookbook/testing-recipes)** — `@property` 테스트, `@test_case`, 목 컨텍스트, `catch_unwind`, 벤치마크 베이스라인.
- **[린터 레시피](/ko/docs/cookbook/linter-recipes)** — 베이스라인, pre-commit 훅, PR 전용 게이트, 사용자 지정 AST 규칙.

## 관련 문서 {#see-also}

- **[튜토리얼](/ko/docs/tutorials)** — URL 단축기, 파서 콤비네이터, 검증된 자료구조, ETL 파이프라인, MNIST 분류기를 다루는 긴 엔드투엔드 빌드 가이드.
- **[가이드](/ko/docs/guides/best-practices)** — FAQ, 성능, 보안, 문제 해결.
