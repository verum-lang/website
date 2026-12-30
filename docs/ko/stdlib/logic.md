---
sidebar_position: 6
title: "logic"
description: "양상 논리(Kripke), 선형 논리, 분리 논리 — 세션 타입, 권한(capability), 아핀 수정자 및 힙 형태 추론의 메타이론입니다."
status: partial
status_detail: "core-tests/logic/linear는 인터프리터에서 stable 상태이며, core-tests/logic/kripke 및 core-tests/logic/separation은 부분적인(partial) 인터프리터 커버리지를 갖추고 있습니다. 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/logic"
canonicalSha256: "9f6bde067f14e3fc"
slug: "/ko/docs/stdlib/logic"
---

# `core.logic` — 양상 논리, 선형 논리 및 분리 논리 {#core-logic-modal-and-linear-logic}

Verum의 메타이론으로 사용되는 세 가지 논리 체계에 대한 항 대수(term algebra)입니다:

- **Kripke 양상 논리** (`kripke.vr`) — 가능 세계, 접근 가능성, `□ / ◇` 양상. 상태 의존적 속성에 대한 추론과 보안/권한(capability) 검증기에서 사용됩니다.
- **선형 논리** (`linear.vr`) — 곱셈적 / 덧셈적 / 지수적 연결사. 선형성 분석, 세션 타입, 아핀 / 선형 수정자에 사용됩니다.
- **분리 논리** (`separation.vr`) — 힙 형태 명제, 분리 논리곱, Hoare 삼중항, 상태 기반 검증을 위한 힙 권한 계층.

대부분의 사용자 코드는 이 모듈을 직접 임포트하지 않습니다. 이 모듈들은 Verum 컴파일러가 의존하는 *명세* 자체가 Verum으로 표현되고 컴파일러에 의해 증명 가능하며, 이러한 체계에 대해 추론하려는 증명 집약적 사용자 코드에서도 활용할 수 있도록 존재합니다.

| 파일            | 포함 내용                                                                                      |
|-----------------|---------------------------------------------------------------------------------------------------|
| `kripke.vr`     | `World`, `KripkeEdge`, `KripkeFrame`, `ModalForm`, `WorldFact`, `Valuation`, `evaluate`, 프레임 술어, 그래프 뷰 도우미 |
| `linear.vr`     | `LinForm`, 스마트 생성자, 구조적 술어, NNF 정규화기, 구조적 유틸리티        |
| `separation.vr` | `HeapPredicate`, `HoareTriple`, `Capability`, 스마트 생성자, 분류 술어       |

### 논리 하위 모듈 선택하기 {#choosing-a-logic}

| 하위 모듈 | 연결사 / 핵심 객체 | Verum에서의 주된 용도 |
|---|---|---|
| `core.logic.kripke` | `World`, `KripkeFrame`, `□` (`modal_box`), `◇` (`modal_diamond`) | 상태 의존적 속성, 권한(capability) 접근 가능성, 양상 프레임 공리 |
| `core.logic.linear` | `LinForm` (`⊗`, `⅋`, `&`, `⊕`, `!`, `?`, 선형 부정) | 자원 소비, `affine`/`linear` 추론, 세션 타입 |
| `core.logic.separation` | `HeapPredicate` (`emp`, `↦`, `∗`), `HoareTriple`, `Capability` | 서로소 힙 풋프린트, 포인터 소유권, 상태 기반 검증 |

## 빠른 시작 {#quick-start}

```verum
mount core.logic.kripke.{
    world, edge, frame, world_fact, valuation,
    modal_atom, modal_box, modal_diamond, evaluate,
};

fn main() {
    let w0 = world("w0");
    let w1 = world("w1");
    let f = frame([w0.clone(), w1.clone()], [edge(w0.clone(), w1.clone())]);
    let v = valuation([world_fact(&w1, "p", true)]);

    assert(evaluate(&modal_diamond(modal_atom("p")), &f, &v, &w0));
    assert(evaluate(&modal_box(modal_atom("p")), &f, &v, &w0));
}
```

---

## Kripke 의미론 — `kripke.vr` {#kripke-semantics-kripke-vr}

### 프레임 {#frames}

```verum
public type World       is { public id: Text };
public type KripkeEdge  is { public from: World, public to: World };
public type KripkeFrame is { public worlds: List<World>, public edges: List<KripkeEdge> };

// 스마트 생성자
public fn world(id: Text) -> World;
public fn edge(from: World, to: World) -> KripkeEdge;
public fn frame(worlds: List<World>, edges: List<KripkeEdge>) -> KripkeFrame;
public fn accessible(f: &KripkeFrame, w: &World) -> List<World>;
```

**Kripke 프레임**은 세계들의 집합과 이항 접근 가능성 관계로 이루어집니다. `World`, `KripkeEdge` 및 `KripkeFrame`은 모두 `Clone`을 구현합니다. 양상 논리식은 **특정 세계에서** 평가됩니다. 또한 이 모듈은 Kripke 간선을 `core.collections.graph.Edge<World, ()>`로 투영하는 그래프 뷰 변환 도우미(`kripke_edge_to_graph`, `kripke_edges_as_graph`, `kripke_out_edges`)를 제공합니다.

### 평가(Valuation) {#valuations}

```verum
public type WorldFact  is { public world_id: Text, public atom: Text, public truth: Bool };
public type Valuation  is { public facts: List<WorldFact> };

public fn world_fact(w: &World, atom: Text, truth: Bool) -> WorldFact;
public fn valuation(facts: List<WorldFact>) -> Valuation;
public fn lookup(v: &Valuation, w: &World, atom: &Text) -> Bool;
```

특정 세계에서 원자 명제에 진리값을 할당하려면 `world_fact`를 사용합니다. 존재하지 않는 사실은 `false`로 평가됩니다.

### 논리식 {#formulas}

```verum
public type ModalForm is
    | True
    | False
    | Atom    { public name: Text }                               // 명제 원자 p
    | Not     { public inner: Heap<ModalForm> }                   // ¬φ
    | And     { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Or      { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Implies { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Box     { public inner: Heap<ModalForm> }                   // □φ — 필연성
    | Diamond { public inner: Heap<ModalForm> };                  // ◇φ — 가능성

// 스마트 생성자 — 자식 노드를 Heap<ModalForm>으로 감쌉니다
public fn modal_atom(name: Text) -> ModalForm;
public fn modal_not(inner: ModalForm) -> ModalForm;
public fn modal_and(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_or(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_implies(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_box(inner: ModalForm) -> ModalForm;
public fn modal_diamond(inner: ModalForm) -> ModalForm;
```

### 평가 함수 {#evaluation}

```verum
public fn evaluate(
    formula: &ModalForm,
    f:       &KripkeFrame,
    v:       &Valuation,
    w:       &World,
) -> Bool;
```

- `□φ`가 `w`에서 참일 필요충분조건은 `w`로부터 도달 가능한 **모든** 세계에서 φ가 참인 것입니다.
- `◇φ`가 `w`에서 참일 필요충분조건은 `w`로부터 도달 가능한 **어떤** 세계에서 φ가 참인 것입니다.

### 프레임 클래스 {#frame-classes}

| 클래스 | 공리          | 접근 가능성 제약 조건                |
|-------|----------------|------------------------------------------|
| K     | (없음)         | 제약 없음 — 기본 양상 논리.       |
| D     | □p → ◇p        | 직렬적(Serial) — 모든 세계는 적어도 하나의 세계를 봅니다. |
| T     | □p → p         | 반사적(Reflexive) — 모든 세계는 자기 자신을 봅니다.    |
| B     | p → □◇p        | 대칭적(Symmetric).                              |
| 4     | □p → □□p       | 추이적(Transitive). S4 = T + 4.                 |
| 5     | ◇p → □◇p       | 유클리드적(Euclidean).                              |
| S5    | (T + B + 4)    | 동치 관계 — 보편적.       |

Verum의 권한(capability) 검증기는 단조 증가하는 증거에 대해 추론할 때 **S4**를 사용합니다.

### 예제 {#example}

```verum
mount core.logic.kripke.{
    world, edge, frame, valuation, world_fact, modal_atom, modal_box, evaluate,
};

fn main() {
    let source = world("w0");
    let target = world("w1");
    let model = frame(
        [source.clone(), target.clone()],
        [edge(source.clone(), target.clone())],
    );
    let v = valuation([world_fact(&target, "p", true)]);
    let atom = modal_atom("p");
    let necessary = modal_box(modal_atom("p"));

    assert(evaluate(&necessary, &model, &v, &source));
    assert(!evaluate(&atom, &model, &v, &source));
    assert(evaluate(&atom, &model, &v, &target));
}
```

---

## 선형 논리 — `linear.vr` {#linear-logic-linear-vr}

### 연결사 {#connectives}

```verum
public type LinForm is
    | Atom     { name: Text }                                          // 명제 원자
    | MTensor  { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊗ B   — 곱셈적 논리곱 (`math.tensor.Tensor`와의 충돌을 피하기 위한 "MTensor")
    | Par      { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⅋ B   — 곱셈적 논리합
    | With     { left: Heap<LinForm>, right: Heap<LinForm> }           // A & B   — 덧셈적 논리곱 ("하나 선택")
    | Plus     { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊕ B   — 덧셈적 논리합 ("둘 중 하나")
    | OfCourse { inner: Heap<LinForm> }                                // !A      — 지수 양상 (재사용 가능)
    | WhyNot   { inner: Heap<LinForm> }                                // ?A      — 지수 쌍대
    | One                                                               // 1       — 곱셈적 항등원
    | Bottom                                                            // ⊥       — ⅋ 항등원
    | Top                                                               // ⊤       — & 항등원
    | Zero                                                              // 0       — ⊕ 항등원
    | Dual     { inner: Heap<LinForm> };                               // A^⊥     — 대합적 부정
```

---

## 스마트 생성자 {#smart-constructors}

```verum
public fn lin_atom(name: Text) -> LinForm;

public fn lin_tensor(a: LinForm, b: LinForm) -> LinForm;
public fn lin_par(a: LinForm, b: LinForm) -> LinForm;
public fn lin_with(a: LinForm, b: LinForm) -> LinForm;
public fn lin_plus(a: LinForm, b: LinForm) -> LinForm;

public fn lin_of_course(a: LinForm) -> LinForm;
public fn lin_why_not(a: LinForm) -> LinForm;

public fn lin_dual(a: LinForm) -> LinForm;

// 파생 연결사: A ⊸ B := A^⊥ ⅋ B (선형 함축)
public fn lin_lolli(a: LinForm, b: LinForm) -> LinForm;
```

---

## 술어 {#predicates}

```verum
// f가 OfCourse (!A), WhyNot (?A), 또는 Top (⊤)일 때만 true —
// 고전 선형 논리에서 약화(weakening)와 축약(contraction)을 모두 허용합니다.
public fn is_unrestricted(f: LinForm) -> Bool;

// is_unrestricted(f)에 위임하며 동일한 세 형식을 분류합니다.
public fn is_weakenable(f: LinForm) -> Bool;
```

명제는 기본적으로 **선형**(정확히 한 번만 사용되어야 함)입니다. `core.logic.linear`에서 `is_unrestricted`와 `is_weakenable`은 모두 다음 세 형식에 대해 `true`를 반환합니다:
- `!A` (`OfCourse`) — 약화와 축약을 허용하는 지수 양상.
- `?A` (`WhyNot`) — 약화와 축약을 허용하는 쌍대 지수 양상.
- `⊤` (`Top`) — 주변 컨텍스트를 모두 흡수하는 덧셈적 진리.

`One`(`1`), `Bottom`(`⊥`), `Zero`(`0`), 순수 원자 및 기타 모든 연결사는 `false`를 반환합니다.

---

## 드 모르간 쌍대성 {#de-morgan-dualities}

선형 논리는 `(·)^⊥`를 통해 완전한 쌍대성을 가집니다:

```
(A ⊗ B)^⊥  =  A^⊥ ⅋ B^⊥
(A ⅋ B)^⊥  =  A^⊥ ⊗ B^⊥
(A & B)^⊥  =  A^⊥ ⊕ B^⊥
(A ⊕ B)^⊥  =  A^⊥ & B^⊥
(!A)^⊥     =  ?(A^⊥)
(?A)^⊥     =  !(A^⊥)
1^⊥        =  ⊥
⊥^⊥        =  1
⊤^⊥        =  0
0^⊥        =  ⊤
A^⊥⊥       =  A
```

## NNF 정규화기 + 구조적 유틸리티 {#nnf-normaliser-structural-utilities}

```verum
public fn lin_to_nnf(f: LinForm) -> LinForm;
public fn lin_is_nnf(f: LinForm) -> Bool;
public fn lin_eq(a: LinForm, b: LinForm) -> Bool;
public fn lin_size(f: LinForm) -> Int;
public fn lin_atom_count(f: LinForm) -> Int;
```

- `lin_to_nnf`는 모든 논리식을 **부정 정규형(negation-normal form)**으로 재작성합니다 — 즉 모든 `Dual` 생성자가 `Atom`만 감싸고, 다른 모든 연결사는 긍정(비쌍대화) 인자와 함께 나타납니다. 이 함수는 위의 드 모르간 / 대합성 재작성 규칙을 적용합니다. 멱등성을 만족합니다: `lin_to_nnf(lin_to_nnf(g))` ≡ `lin_to_nnf(g)`.
- `lin_is_nnf`는 사후 조건 술어입니다.
- `lin_eq`는 생성자 트리에 대한 **구조적** 동등성입니다(`LinForm`에는 바인더가 없습니다). 의미적 동등성을 비교하려면 먼저 `lin_to_nnf`로 양쪽을 정규화하십시오.
- `lin_size`는 리프가 아닌 연결사의 수를 셉니다(각 이항 연결사는 1, 각 단항 양상은 1, 원자/단위원은 0을 기여합니다). 증명 탐색의 종료 메트릭으로 사용할 수 있습니다.
- `lin_atom_count` — `Atom` 리프의 개수입니다.

```verum
mount core.logic.linear.{
    lin_atom, lin_tensor, lin_dual, lin_to_nnf, lin_is_nnf,
};

fn main() {
    let f = lin_dual(lin_tensor(lin_atom("A"), lin_atom("B")));
    let g = lin_to_nnf(f);
    // g는 lin_par(lin_dual(lin_atom("A")), lin_dual(lin_atom("B")))와 같습니다
    assert(lin_is_nnf(g));
}
```

## 프레임 타당성 + 공리 대응 술어 (Kripke) {#frame-validity-axiom-correspondence-predicates-kripke}

```verum
public fn valid_in_frame(
    f: &KripkeFrame, v: &Valuation, formula: &ModalForm
) -> Bool;
public fn semantically_equivalent(
    f: &KripkeFrame, v: &Valuation, a: &ModalForm, b: &ModalForm
) -> Bool;

public fn is_serial(f: KripkeFrame) -> Bool;       // 공리 D
public fn is_reflexive(f: KripkeFrame) -> Bool;    // 공리 T
public fn is_transitive(f: KripkeFrame) -> Bool;   // 공리 4
public fn is_symmetric(f: KripkeFrame) -> Bool;    // 공리 B
public fn is_euclidean(f: KripkeFrame) -> Bool;    // 공리 5
public fn is_s5(f: KripkeFrame) -> Bool;           // T + 4 + B
```

`evaluate`, `valid_in_frame`, `semantically_equivalent`는 논리식과 모델(`&KripkeFrame`, `&Valuation`, `&ModalForm`)을 빌려 사용하므로, 동일한 논리식을 여러 세계에 걸쳐 검사하고 다른 논리식과 비교할 수 있습니다. 구조적 동등성(`ModalForm`의 `PartialEq` / `Eq`)은 연산자, 원자 및 순서가 지정된 자식을 비교합니다. 의미적 동등성은 제공된 모델의 모든 세계에서 진리값을 검사합니다.

`valid_in_frame`은 세계별 `evaluate`를 프레임 수준의 "모든 세계에서 성립함" 판정으로 끌어올립니다. 프레임 속성 술어(`is_serial`, `is_reflexive`, `is_transitive`, `is_symmetric`, `is_euclidean`, `is_s5`)는 `KripkeFrame`을 값으로 받아 위 표의 양상 공리에 대응합니다 — `is_s5(f)`(반사적, 추이적, 대칭적)를 검사하면 S5 모델을 판별합니다.

---

## 분리 논리 — `separation.vr` {#separation-logic-separation-vr}

`core.logic.separation`은 힙 형태 추론을 위한 명제 인터페이스를 제공합니다: 빈 힙(`emp`), 단일 포인츠-투(`addr ↦ value`), 분리 논리곱(`P ∗ Q`), 힙 안정 논리곱(`P ∧ Q`), 순수 명제, 이름 있는 술어, Hoare 삼중항 및 힙 권한 계층입니다.

```verum
public type HeapPredicate is
    | Emp
    | PointsTo { public addr: Text, public value: Text }
    | Sep { public lhs: Heap<HeapPredicate>, public rhs: Heap<HeapPredicate> }
    | And { public lhs: Heap<HeapPredicate>, public rhs: Heap<HeapPredicate> }
    | Pure { public prop: Text }
    | Named { public name: Text, public args: Text };

public type HoareTriple is {
    public pre: HeapPredicate,
    public command: Text,
    public post: HeapPredicate,
};

public type Capability is
    | Read
    | Write
    | Own
    | NoCap;

public fn emp() -> HeapPredicate;
public fn points_to(addr: Text, value: Text) -> HeapPredicate;
public fn sep_conj(lhs: HeapPredicate, rhs: HeapPredicate) -> HeapPredicate;
public fn heap_and(lhs: HeapPredicate, rhs: HeapPredicate) -> HeapPredicate;
public fn pure(prop: Text) -> HeapPredicate;
public fn named(name: Text, args: Text) -> HeapPredicate;

public fn is_emp(p: HeapPredicate) -> Bool;
public fn is_pure(p: HeapPredicate) -> Bool;
public fn is_separating_conjunction(p: HeapPredicate) -> Bool;

public fn hoare(pre: HeapPredicate, command: Text, post: HeapPredicate) -> HoareTriple;
public fn can_read(c: Capability) -> Bool;
public fn can_write(c: Capability) -> Bool;
public fn linear_to_separation(f: LinForm) -> Maybe<HeapPredicate>;
```

- `can_read`는 `Read`, `Write`, `Own`에 대해 `true`를 반환하고 `NoCap`에 대해 `false`를 반환합니다. `can_write`는 `Write`와 `Own`에 대해서만 `true`를 반환합니다.
- `is_pure`는 `HeapPredicate.Pure`에 대해 `true`를 반환하며, `HeapPredicate.And`의 경우 두 연언(conjunct)이 모두 순수할 때 재귀적으로 `true`를 반환합니다.
- `linear_to_separation`은 현재 항상 `Maybe.None`을 반환하는 스텁입니다.

```verum
mount core.logic.separation.{
    emp, points_to, sep_conj, hoare, is_emp, is_separating_conjunction,
};

fn main() {
    let pre = sep_conj(points_to("a", "av"), points_to("b", "bv"));
    let post = sep_conj(points_to("a", "bv"), points_to("b", "av"));
    let _spec = hoare(pre, "swap(a, b)", post);
    assert(is_emp(emp()));
    assert(is_separating_conjunction(sep_conj(points_to("a", "1"), points_to("b", "2"))));
}
```

---

## Verum 타입 시스템과의 연결 {#connection-to-verum-s-type-system}

- **아핀 타입**(`type affine T is …`)은 `!`/`?` 양상은 없지만 약화를 허용(폐기 가능)하는 명제에 대응합니다.
- **선형 타입**(`type linear T is …`)은 엄격한 선형 명제(정확히 한 번 사용)에 대응합니다.
- **세션 타입**은 선형 논리 명제로 인코딩됩니다 — `Send`는 `!`, `Recv`는 `?`, `Offer`는 `&`, `Select`는 `⊕`가 됩니다.
- **컨텍스트 권한**(`Database with [Read]`)은 선형 논리의 `&`가 유도하는 부분집합 순서를 사용합니다.

---

## 예제 {#example-1}

```verum
mount core.logic.linear.{lin_atom, lin_with, lin_dual};

fn main() {
    // 읽기 또는 쓰기 중 하나만 가능하지만, 단 한 번만 사용할 수 있는 리소스.
    let read_or_write = lin_with(
        lin_atom("ReadDB"),
        lin_atom("WriteDB"),
    );

    // 다음 Verum 타입과 동등합니다:
    //   Database with [Read] & Database with [Write]

    // 그 쌍대: ReadDB^⊥ ⊕ WriteDB^⊥
    // ("읽기 요청 또는 쓰기 요청 중 하나를 이행하겠다는 약속")
    let _req = lin_dual(read_or_write);
}
```

---

## 관련 문서 {#see-also}

- **[concurrency → 세션 타입](/ko/docs/stdlib/concurrency#session-types-session-vr)** — 채널 프로토콜에 대한 선형 논리 해석입니다.
- **[언어 → 타입 → 아핀](/ko/docs/language/types#affine-types)** — 사용자 수준의 `affine` / `linear` 수정자입니다.
