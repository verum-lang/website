---
sidebar_position: 5
title: "증명"
description: "Verum 문서: 증명."
locale: "ko"
canonicalId: "verification/proofs"
canonicalSha256: "128bea48336a40f6"
slug: "/ko/docs/verification/proofs"
---

# 증명 {#proofs}

이론이 결정 불가능하거나, 한정자 구조가 복잡하거나, 불변식이 귀납법을 필요로 하여 SMT가 검증 의무를 해소할 수 없을 때는 **증명 항(proof term)**을 직접 작성합니다.

Verum의 증명 DSL은 Coq의 전술(tactic)과 Lean의 항 모드(term-mode) 증명에서 영감을 받았지만, 언어 자체에 직접 통합되어 있습니다.

## 빠른 시작 {#quick-start}

실행 가능한 `fn main()`과 같은 파일에서 `proof by auto`로 `theorem`을 선언하고 증명합니다:

```verum
theorem zero_left(n: Int): 0 + n == n {
    proof by auto
}

fn main() {
    let n = 42;
    assert_eq(0 + n, n);
    print(f"proofs ok: {0 + n}");
}
```

## 정리, 보조정리, 공리 {#theorem-lemma-axiom}

```verum
theorem reverse_reverse<T>(xs: List<T>): xs.reverse().reverse() == xs {
    proof by induction xs {
        case [] => qed
        case [x, ..rest] => {
            have h: rest.reverse().reverse() == rest by ih;
            calc {
                [x, ..rest].reverse().reverse()
              == { by unfold reverse } (rest.reverse().concat([x])).reverse()
              == { by reverse_append } [x].concat(rest.reverse().reverse())
              == { by h } [x].concat(rest)
              == { by unfold concat } [x, ..rest]
            };
            qed
        }
    }
}
```

- **`theorem`** — 이후 검증에 사용되는 이름 있는 증명입니다.
- **`lemma`** — 국소적 보조 정리입니다(`theorem`과 동일하지만 가시성이 더 낮습니다).
- **`axiom`** — 검사되지 않는 단언입니다. 최소한으로만 사용합니다.
- **`corollary`** — "X로부터 따라 나온다"를 나타내는 구문 설탕입니다.

## 전술 선택하기 {#choosing-a-tactic}

| 목표 형태 | 권장 전술 | 사용 예시 |
|---|---|---|
| 선형 정수 산술 / 부등식 | `omega` | `a <= b => 2 * a <= 2 * b`, 배열 범위 |
| 환(Ring) / 다항식 등식 | `ring` | `a * (b + c) == a * b + a * c` |
| 대수적 및 정의적 단순화 | `simp` / `unfold` | 순수 헬퍼 정의 전개 |
| 리스트, 트리, 자연수에 대한 구조적 귀납법 | `induction x { ... }` | `reverse_reverse`, 길이 보존 |
| 단계별 등식 추론 | `calc { a == { by ... } b }` | 읽기 쉬운 다단계 대수적 도출 |
| 일반 일차 논리 / 혼합 이론 | `auto` / `smt` | 부등식, 배열, 보조정리 결합 |
| 불가능한 분기 반박 | `contradiction` | 도달 불가능한 `match` 분기 해소 |

## 전술 {#tactics}

문법의 `tactic_name` 생성 규칙에는 다음 이름들이 나열되어 있습니다.

### 결정 절차 {#decision-procedures}

| 전술 | 역할 |
|--------|------|
| `auto`    | SMT와 일반적인 결정 절차를 시도합니다 |
| `smt`     | 기능 라우터(capability router)로 직접 전달합니다 |
| `simp`    | 단순화 재작성(simplification rewriting)을 수행합니다 |
| `ring`    | 환 공리(ring-axiom) 재작성을 수행합니다(산술용) |
| `field`   | 체 공리(field-axiom) 재작성을 수행합니다 |
| `omega`   | 선형 정수/유리수 산술을 처리합니다 |
| `blast`   | 공격적인 합동 폐포(congruence closure)와 재작성을 수행합니다 |
| `trivial` | 반사성(reflexivity)이나 즉각적 판정으로 목표를 해소합니다 |

### 증명 구조 {#proof-structure}

| 전술 | 역할 |
|--------|------|
| `assumption`    | 스코프 내의 가설로 목표를 종결합니다 |
| `contradiction` | 가설 집합으로부터 거짓(false)을 도출합니다 |
| `induction x`   | `x`에 대한 구조적 귀납법을 적용합니다 |
| `cases x`       | `x`에 대해 경우 분할(case-split)을 수행합니다 |
| `rewrite lemma` / `rewrite < lemma` | 보조정리를 사용하여 재작성합니다(선택적 `<`는 방향을 반전하고, 선택적 `at h`는 가설을 지정하며, `rw`는 축약형입니다) |
| `unfold name`   | 정의를 전개합니다 |
| `apply lemma`   | 이름 있는 보조정리를 적용합니다 |
| `exact term`    | 주어진 항으로 목표를 종결합니다 |
| `intro` / `intros` | 가설을 도입합니다 |

### 큐비컬 / HoTT 전용 {#cubical-hott-specific}

| 전술 | 역할 |
|--------|------|
| `cubical`         | 큐비컬 정규화기(cubical normaliser)로 라우팅합니다 |
| `category_simp`   | 범주론적 재작성을 수행합니다 |
| `category_law`    | 목표에 범주 법칙을 자동으로 적용합니다(`category_law<C>()`, 법칙 이름 인수 없음) |
| `descent_check`   | 강하(descent) 스타일의 속성을 검증합니다 |

### 조합자 {#combinators}

```
try { T } [else { T' }]      // T를 시도하고, 실패하면 T'로 폴백합니다
repeat { T }                 // 고정점에 도달할 때까지 T를 적용합니다(유계 repeat(n)은 EBNF에서 예약되어 있습니다)
first { T1; T2; ... }        // 대안을 순서대로 시도하고 첫 번째 성공에서 멈춥니다
all_goals { T }              // 남아 있는 모든 목표에 T를 적용합니다
focus { T }                  // 포커스된 목표에 T를 적용합니다(focus(n)은 EBNF에서 예약되어 있습니다)
```

### 구조화된 증명 키워드 {#structured-proof-keywords}

```
have   h : T by ...          // 증명과 함께 국소 가정을 도입합니다
show   goal                  // 증명하려는 목표를 명시합니다
suffices T by ...            // T를 보이는 문제로 환원합니다
obtain (a, b) from ex        // 존재 양화 명제를 분해합니다
qed                          // 현재 목표를 종결합니다(종단 키워드)
```

사용자 전술은 `tactic` 선언 키워드를 통해 이 집합을 확장할 수 있습니다(아래 **전술 확장성** 참조).

## `calc` — 등식 추론 {#calc-equational-reasoning}

```verum
theorem sum_first_n(n: Int { self >= 0 }): sum(0..=n) == n * (n+1) / 2 {
    proof by induction n {
        case 0 => qed
        case k + 1 => {
            calc {
                sum(0..=k+1)
              == { by unfold sum } sum(0..=k) + (k+1)
              == { by ih } k*(k+1)/2 + (k+1)
              == { by ring } (k+1)*(k+2)/2
            };
            qed
        }
    }
}
```

## 기계적 검증 {#machine-checking}

수기로 작성했든, 전술이 생성했든, SMT 인증서로부터 만들어졌든 모든 증명 항은 LCF 스타일의 신뢰 검사기인 **`verum_kernel`**에 도달합니다. 커널은 각 `CoreTerm` 생성자(Var / Universe / Pi / Lam / App / Sigma / Pair / Fst / Snd / PathTy / Refl / PathOver / HComp / Transport / Glue / Refine / Quotient / QuotIntro / QuotElim / Inductive / Elim / Axiom 및 Diakrisis ε/α + 양상(modal) + 응집(cohesive, ∫ ⊣ ♭ ⊣ ♯) 연산자)별 타이핑 규칙을 사용하여 선언된 타입에 대해 증명 항을 다시 검사합니다. 전체 규칙 분류 체계에는 이름 있는 커널 규칙 38개(`proof_tree.rs::full_list()`의 `KernelRule`)가 열거되어 있습니다. 전체 목록과 정확한 강제 경계는 [신뢰 커널](/ko/docs/architecture/trusted-kernel)을 참조하십시오(현재 이름 있는 `HComp`와 `Glue`는 `UnsupportedCubical`을 반환하며, `replay_smt_cert`는 규칙별 검사 기반 재구성이 제공되기 전까지 인증서 봉투와 의무 해시를 검증한 뒤 `Err(KernelError.UnsupportedSmtCertificate)`를 반환합니다 — SMT 인증서는 커널에서 신뢰되거나 리플레이되지 않습니다). 이식 가능한 닫힌 증명 리플레이(`verum-native/1` 및 선택적 `verum-native-funext/1`)는 `verum_proof`의 이중 치환 + NbE 검사기를 통해 실행되며, 정확한 최상위 정리(예를 들어 `law(j)`를 통해 인스턴스화되는 메타 전용 rank-2 의존 법칙 가설 `fn<i: meta X>() -> E(...)` 포함)는 `verum_source_proof`를 통해 정교화(elaborate)됩니다.

이 때문에 전술은 Verum의 신뢰 컴퓨팅 기반(TCB) *바깥*에 놓입니다. 결함이 있는 전술은 증명 항을 생성하는 데 실패하거나 타입이 맞지 않는 항을 만들어 커널에 의해 거부될 뿐, 거짓 정리를 게이트 너머로 통과시킬 수는 없습니다.

`@verify(certified)`는 추가로 직교 검증 기법(`verum_smt::portfolio_executor`의 `solve_cross_validate`)을 통해 교차 검증과 커널 형성 검사를 실행합니다. 닫힌 네이티브 증명 인증서는 `verum check-proof`를 통해 재검사되는 `.vproof` / `verum-native/1` 형식을 사용합니다. 참고로 `verum export`는 `typed-ir`과 `owl2-fs`를 지원하며, 외부 증명 보조기 형식(Lean, Coq, Agda, Dedukti, Metamath)은 파일을 작성하기 전에 종료 코드 `106`으로 거부합니다 — [증명 내보내기](./proof-export.md)를 참조하십시오. 전체 규칙 집합은 **[아키텍처 → 신뢰 커널](/ko/docs/architecture/trusted-kernel)**에서, 가정된 결과가 코퍼스 전반에서 어떻게 감사되는지는 **[프레임워크 공리](/ko/docs/verification/framework-axioms)**에서 확인하십시오.

## 증명 수반 바이트코드 {#proof-carrying-bytecode}

Verum의 VBC(Verum 바이트코드) 포맷은 선택적으로 바이트코드와 함께 증명 인증서를 내장합니다(`verum_smt::proof_carrying_code` 사용). 모듈의 소비자는 다음 중 하나를 선택할 수 있습니다.

- 컴파일러를 다시 실행하지 않고 증명을 독립적으로 검증합니다.
- 인증서를 신뢰하고 검증을 건너뜁니다.
- 인증서가 유효하지 않으면 모듈을 거부합니다.

이를 통해 소비자가 오프라인으로 증명을 감사할 수 있는 검증된 라이브러리를 배포할 수 있습니다.

## 상향식 증명 구성 {#building-a-proof-bottom-up}

1. 먼저 `by auto`로 시작하여 SMT가 어디까지 처리할 수 있는지 확인합니다.
2. 실패하면 반례를 살펴봅니다.
3. 문제를 분해하는 보조정리(`have h: T by ...`)를 도입합니다.
4. 필요한 곳에 귀납법을 적용합니다.
5. `qed`에 도달합니다.

숙련된 사용자의 전형적인 작업 흐름은 의무의 60%가 `by auto`, 30%가 `by induction X; auto`, 10%가 본격적인 수작업 증명으로 구성됩니다.

## 자주 쓰이는 패턴 {#common-patterns}

### 리스트에 대한 구조적 귀납법 {#structural-induction-on-lists}

```verum
lemma map_length<A, B>(xs: List<A>, f: fn(A) -> B):
    xs.map(f).len() == xs.len()
{
    proof by induction xs {
        case []            => qed
        case [h, ..t]      => { by rewrite ih; auto }
    }
}
```

### 합 타입에 대한 경우 분석 {#case-analysis-on-sum-types}

```verum
lemma roundtrip(x: Maybe<Int>): from_maybe(to_maybe(x)) == x {
    proof by cases x {
        case Maybe.None    => qed
        case Maybe.Some(n) => qed
    }
}
```

### 귀류법 {#contradiction}

```verum
lemma no_negative_length<T>(xs: List<T>): xs.len() >= 0 {
    proof by contradiction {
        assume xs.len() < 0;
        // ... len()의 정의로부터 모순을 도출합니다
        qed
    }
}
```

## 전술 확장성 {#tactic-extensibility}

사용자는 `tactic` 선언 키워드(`grammar/verum.ebnf`의 `tactic_decl`)로 재사용 가능한 커스텀 전술을 정의할 수 있습니다. 단, `proof by custom_tactic()`에서 커스텀 이름 지정 전술로의 직접 증명 탐색 디스패치는 아직 `verum verify`에 연결되어 있지 않습니다([전술 DSL](./tactic-dsl.md) 참조):

```verum
tactic ring_then_smt() {
    first {
        ring;
        simp;
        smt
    }
}

theorem add_mul_comm(a: Int, b: Int, c: Int):
    a * (b + c) == a * b + a * c
{
    proof by ring_then_smt()
}
```

매개변수화된 전술, 콤비네이터 대수, 메타프로그래밍 기본 요소 및 표준 전술 라이브러리(`core.proof.tactics`)에 대해서는 **[전술 DSL](./tactic-dsl.md)**을 참조하십시오.

## 참고 항목 {#see-also}

- **[점진적 검증](/ko/docs/verification/gradual-verification)** — 언제 증명을 사용해야 하는지, 그리고 2계층 전략 디스패치를 설명합니다.
- **[큐비컬 & HoTT](/ko/docs/verification/cubical-hott)** — 경로 타입(path type)을 위한 증명 기법입니다.
- **[프레임워크 공리](/ko/docs/verification/framework-axioms)** — 증명 본문 안에서 `apply`로 소비되는, 명시적 인용을 갖춘 외부 결과(Lurie HTT, Connes, Petz 등)의 가정 방법입니다.
- **[아키텍처 → SMT 통합](/ko/docs/architecture/smt-integration)** — 전술이 솔버를 호출하는 방식입니다.
- **[아키텍처 → 신뢰 커널](/ko/docs/architecture/trusted-kernel)** — 전술이 생성한 모든 증명 항을 다시 검증하는 LCF 검사 루프입니다. 커널 검사가 유일한 게이트이므로 22개의 문법 전술 전부가 TCB 바깥에 위치합니다.
