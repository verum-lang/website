---
sidebar_position: 5
title: 언어 둘러보기
description: "10분 만에 살펴보는 Verum — 타입, 프로토콜, 정제 타입, 참조, 컨텍스트, 동시성, 검증, 메타프로그래밍을 소개합니다."
locale: "ko"
canonicalId: "getting-started/tour"
canonicalSha256: "75e9e73fb11b47dc"
slug: "/ko/docs/getting-started/tour"
---

# 언어 둘러보기 {#language-tour}

10분. 11가지 핵심 기능. 군더더기 없는 빠른 문법 개관입니다.
모든 코드 스니펫은 의사코드가 아닌 실제 Verum 코드이지만, 뒤쪽의 여러 절에서는
한 가지 기능에 초점을 맞추기 위해 일부를 축약했습니다.

## 30초 만에 체험하기 {#try-it-in-30-seconds}

이 독립 실행형 프로그램을 `tour.vr`에 복사하고 `verum run --interp tour.vr`을 실행해 보십시오:

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}

fn main() {
    let a = Vec2 { x: 3.0, y: 4.0 };
    let b = Vec2 { x: 2.0, y: -1.0 };
    assert_eq(dot(a, b), 2.0);
    print(f"dot = {dot(a, b)}\n");
}
```

아래의 11개 절은 하나의 지도로 삼고, 각 기능의 완전하고 실행 가능한 버전은
페이지 끝부분에 연결된 장을 따라가며 확인하시기 바랍니다.

## 1. 타입과 함수 {#1-types-and-functions}

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}
```

- `type T is { ... }`는 레코드를 선언합니다.
- 함수 본문은 표현식이며, 마지막 표현식이 반환됩니다.
- 반환 표현식 뒤에는 세미콜론을 붙이지 않습니다.

## 2. 합 타입 {#2-sum-types}

```verum
type Tree<T> is
    | Leaf
    | Node { value: T, left: Heap<Tree<T>>, right: Heap<Tree<T>> };

fn depth<T>(t: &Tree<T>) -> Int {
    match t {
        Tree.Leaf => 0,
        Tree.Node { left, right, .. } => 1 + max(depth(left), depth(right)),
    }
}
```

- `type T is A | B | ...`는 합 타입을 선언합니다.
- `Heap<T>`는 소유권을 가지는 힙 할당입니다. `Tree<T>`는 자기 참조적이므로 간접 참조를 사용합니다.
- 와일드카드 필드 바인딩 `..`을 사용해 합 타입에 대해 `match`를 수행합니다.

## 3. 제네릭과 프로토콜 {#3-generics-and-protocols}

```verum
type Eq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

implement<T: Eq> Eq for List<T> {
    fn eq(&self, other: &List<T>) -> Bool {
        self.len() == other.len() &&
        self.iter().zip(other.iter()).all(|(a, b)| a.eq(b))
    }
}
```

- `type P is protocol { ... }`는 인터페이스입니다.
- `implement<T: Bound> P for X { ... }`는 구현을 제공합니다.
- `&Self`는 수신자(receiver) 타입이며, `self:` 같은 군더더기가 없습니다.

## 4. 정제 타입 {#4-refinement-types}

```verum
type Percentage is Float { 0.0 <= self && self <= 100.0 };
type UserId     is (Int) { self > 0 };

fn average(x: Percentage, y: Percentage) -> Percentage {
    (x + y) / 2.0     // SMT가 결과에 대한 정제 조건을 해소(discharge)합니다
}
```

정제 술어(predicate)는 타입의 일부입니다. 값이 비제약 상태에서 정제된 상태로 흘러 들어가는
경계에서 검사되며, 증명이 성공하면 런타임에는 소거됩니다. SMT 기능 라우터(`verum_smt::SmtBackendSwitcher`)는
술어의 이론 조합에 따라 단일 어댑터 또는 포트폴리오 백엔드를 선택합니다.

## 5. 3계층 참조 {#5-three-tier-references}

```verum
fn managed(x: &T)         { /* 목표 < 15 ns CBGR(권한 기반 세대 참조) 검사 */ }
fn proven (x: &checked T) { /* 0 ns — 컴파일러가 검증함 */ }
fn escape (x: &unsafe T)  { /* 0 ns — 수동 안전성 증명 필요 */ }
```

`&T`로 시작하십시오. 그다음 프로파일링하십시오. 이스케이프 분석이 참조가 댕글링(dangling)될 수 없음을
증명하면 `&checked T`로 승격시키십시오. `&unsafe T`는 컴파일러가 검증할 수 없는 의무가 있고
개발자가 직접 검수를 통해 이를 해소할 의사가 있을 때만 사용하십시오. CBGR(권한 기반 세대 참조) 검사는
`verum_cbgr`에 구현되어 있으며 `< 15 ns`의 설계 예산을 가집니다.

## 6. 명시적 컨텍스트 {#6-explicit-contexts}

```verum
public context Database { fn load(auth: Int) -> Int; }
public context Logger { fn info(msg: &Text); }
public context Clock { fn now() -> Int; }
public context RateLimiter { fn check(ip: &Text); }

public type Request is { path: Text, client_ip: Text, auth: Int };
public type Response is { body: Text };

fn build_response(user: Int, req: Request) -> Response {
    Response { body: f"{user}: {req.path}" }
}

fn handle(req: Request) -> Response
    using [Database, Logger, Clock, RateLimiter]
{
    let now = Clock.now();
    Logger.info(&f"request at {now}: {req.path}");
    RateLimiter.check(&req.client_ip);
    let user = Database.load(req.auth);
    build_response(user, req)
}
```

전역 변수도, `@Autowired`도 없습니다. 컨텍스트는 시그니처에 선언되고, 호출 그래프를 통해
전파되며, 정적으로 해석되면 소거됩니다.

## 7. 비동기와 구조적 동시성 {#7-async-structured-concurrency}

```verum
async fn fetch_all(ids: &List<Id>) -> List<Data>
    using [Http, Logger]
{
    nursery {
        let handles = ids.iter()
            .map(|id| spawn fetch_one(*id))
            .collect();
        join_all(handles).await
    }
}
```

- `async fn`과 `.await`.
- `nursery { ... }`는 구조적 동시성 범위입니다. `nursery`가 반환되기 전에
  생성(spawn)된 모든 태스크는 조인되거나 취소됩니다.
- 컨텍스트는 `spawn`을 넘어 자동으로 흐릅니다.

## 8. 검증 {#8-verification}

```verum
@verify(formal)
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    where ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()
        decreases hi - lo
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

- `where ensures ...`는 사후 조건입니다.
- `invariant`와 `decreases`는 루프가 자동으로 해소되도록 합니다.
- `@verify(formal)`은 SMT 수준의 검증을 요청합니다. Verum은 단조 사다리(monotone ladder)를 따라
  **13가지 검증 전략** — `runtime`, `static`, `fast`, `complexity_typed`, `formal`,
  `proof`, `thorough`, `reliable`, `certified`, `coherent_static`, `coherent_runtime`,
  `coherent`, `synthesize` — 과 더불어 감사 추적되는 `assume` 탈출구(`verum audit --proof-honesty`로 증명 및 공리 인벤토리를, `verum audit --framework-axioms`로 외부 공준을 점검)를
  제공합니다. [점진적 검증](/ko/docs/verification/gradual-verification)을 참조하십시오.

## 9. 의존 타입과 정리 {#9-dependent-types-and-theorems}

의존 타입을 사용하면 타입이 값에 의존할 수 있으며, `theorem` 선언을 사용하면 일반 코드와 함께
대수적 속성을 서술하고 검사할 수 있습니다.

```verum
/// 의존 쌍(Σ-타입): 길이로 인덱스된 벡터.
type SizedVec is n: Int, data: [Int; n];

/// 의존 함수(Π-타입): 반환 타입이 인자의 값에 의존함.
fn replicate(n: Int { self >= 0 }, x: Int) -> [Int; n] {
    [x; n]
}

@verify(formal)
fn clamp_nonneg(x: Int, limit: Int) -> Int
    requires x >= 0 && limit >= 0
    ensures result >= 0 && result <= limit
{
    if x > limit { limit } else { x }
}

theorem double_nonneg(n: Int)
    requires n >= 0
    ensures n + n >= 0
{
    proof by omega
}
```

- Σ-타입(`n: Int, data: [Int; n]`)과 Π-타입(`[Int; n]`)은 정제 타입 및 일반 제네릭과 공존합니다.
- `requires` / `ensures`는 함수와 정리에 검사된 계약을 직접 부착합니다.
- `proof by ...`는 내장 전술(tactic)을 호출합니다 — 여기에는 `trivial`, `assumption`,
  `contradiction`, `intro`/`intros`, `exact`, `apply`, `simp`, `unfold`, `rewrite`,
  `omega`, `ring`, `field`, `induction`, `cases`, `blast`, `auto`, `smt` 및
  상위 수준 도메인 전술(`cubical`, `category_simp`, `category_law`, `descent_check`)이
  포함됩니다. [전술 카탈로그](/ko/docs/reference/tactics)를 참조하십시오.

## 10. 메타프로그래밍 {#10-metaprogramming}

```verum
@derive(Clone, Eq, Hash, Ord, Default)
type Version is { major: Int, minor: Int, patch: Int };

meta fn make_getter(field: Ident) -> TokenStream {
    quote { fn get_${field}(&self) -> Int { self.${field} } }
}

fn trace_location() {
    print(f"reached {@file()}:{@line()}");
}
```

- `@derive(...)`는 `Clone`, `PartialEq`, `Eq`, `Hash`, 그리고 (비어 있지 않은 레코드에 대해)
  `Ord`와 `Default`의 결정론적 프로토콜 구현을 생성합니다.
  [파생 구현](/ko/docs/language/meta/derives)을 참조하십시오.
- `meta fn`은 동일한 Verum 문법 및 타입 시스템으로 컴파일 타임에 실행되며, `quote { ... }`는
  AST 조각을 위생적으로(hygienically) 구성합니다.
- 내장 컴파일 타임 메타 함수(`@file()`, `@line()`, `@stringify(...)`, `@const(...)`,
  `@cfg(...)`)는 모두 `@` 접두사를 사용하며, Rust 스타일의 `!`는 절대 사용하지 않습니다.

## 11. 신뢰 커널 {#11-the-trusted-kernel}

전술, SMT 해소, 큐비컬 리덕션, 명시적으로 인용된 `@framework(id, "citation")` 공리 등
모든 증명 작업은 Verum 스택에서 **유일한** 신뢰 검사기인 LCF 스타일 커널 `verum_kernel`이
검사하는 증명 항을 생성합니다. 이는 단일 리뷰어 / 단일 세션 감사 예산으로 유지되며,
모든 타이핑 규칙을 고정하는 광범위한 라이브러리 테스트 스위트와 함께 제공됩니다.

```bash
$ verum audit --framework-axioms    # 가정된 외부 공리 열거
$ cargo test -p verum_kernel        # 신뢰 커널 테스트 스위트 재실행
```

커널 외부 어디에서든 발생한 버그는 "유효한 프로그램을 거부함" 또는 "인증서 리플레이 실패"로만
나타나며, 결코 "거짓 정리를 수락함"으로 나타나지 않습니다.
**[아키텍처 → 신뢰 커널](/ko/docs/architecture/trusted-kernel)**을 참조하십시오.

## 더 깊이 들어가기: 형식 증명과 큐비컬 HoTT {#going-deeper-formal-proofs-cubical-hott}

일상적인 Verum(레코드, 프로토콜, 정제 타입, 컨텍스트, `requires` / `ensures` 계약)에
익숙해지면, 도메인이 요구할 때마다 더 깊은 형식 검증 계층을 선택적으로 도입할 수 있습니다.

- **[형식 증명](/ko/docs/verification/proofs)** — 구조적 귀납법, 계산식(`calc`) 체인,
  `have` / `show` 단계, 사용자 정의 전술.
- **[큐비컬 및 HoTT](/ko/docs/verification/cubical-hott)** — 고차 등식 추론을 위한
  경로 타입(`HottPath<T>(a, b)`), `transport`, `hcomp`, 계산적 단일가성(computational univalence).
- **[프레임워크 공리](/ko/docs/verification/framework-axioms)** —
  `verum audit --framework-axioms`로 감사되는 인용 태그가 지정된 외부 수학적 공준(postulate).

## 다음 단계 {#where-to-next}

위의 모든 기능에는 전용 장이 마련되어 있습니다.

- **멘탈 모델과 로제타 스톤**: [/docs/getting-started/mental-model](/ko/docs/getting-started/mental-model)
- **타입**: [/docs/language/types](/ko/docs/language/types)
- **정제 타입**: [/docs/language/refinement-types](/ko/docs/language/refinement-types)
- **의존 타입**: [/docs/language/dependent-types](/ko/docs/language/dependent-types)
- **참조와 메모리**: [/docs/language/memory-model](/ko/docs/language/memory-model)
- **컨텍스트 시스템**: [/docs/language/context-system](/ko/docs/language/context-system)
- **비동기**: [/docs/language/async-concurrency](/ko/docs/language/async-concurrency)
- **점진적 검증** (13가지 전략 + `assume`, 2계층 디스패치): [/docs/verification/gradual-verification](/ko/docs/verification/gradual-verification)
- **형식 증명**: [/docs/verification/proofs](/ko/docs/verification/proofs)
- **큐비컬 및 HoTT**: [/docs/verification/cubical-hott](/ko/docs/verification/cubical-hott)
- **프레임워크 공리** (신뢰 경계): [/docs/verification/framework-axioms](/ko/docs/verification/framework-axioms)
- **신뢰 커널** (LCF 스타일 TCB): [/docs/architecture/trusted-kernel](/ko/docs/architecture/trusted-kernel)
- **메타프로그래밍**: [/docs/language/meta/overview](/ko/docs/language/meta/overview)
