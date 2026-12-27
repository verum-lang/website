---
title: "calc로 작은 증명 작성하기"
description: "대수학처럼 읽히는 등식 증명 — 단계별로 작성합니다."
locale: "ko"
canonicalId: "cookbook/calc-proofs"
canonicalSha256: "d1c1c88f7c11a8f8"
slug: "/ko/docs/cookbook/calc-proofs"
---

# `calc` 증명 {#calc-proofs}

`calc` 블록은 단계별 연쇄를 보여주고 각 단계를 전술(tactic)이나 보조정리(lemma)로 정당화함으로써 등식 또는 순서 관계를 증명합니다. 대수학 과제 풀이처럼 자연스럽게 읽힙니다.

## 빠른 시작 {#quick-start}

`calc` 정리(theorem) 블록에서 이항 전개를 단계별로 증명하고 `fn main()`에서 구체적인 정수로 항등식을 확인합니다:

```verum
theorem squaring(a: Int, b: Int): (a + b) * (a + b) == a * a + 2 * a * b + b * b {
    calc {
        (a + b) * (a + b)
      == { by distributivity } (a + b) * a + (a + b) * b
      == { by distributivity } a * a + b * a + a * b + b * b
      == { by commutativity }  a * a + a * b + a * b + b * b
      == { by arithmetic }     a * a + 2 * a * b + b * b
    }
}

fn main() {
    let a = 3;
    let b = 5;
    assert_eq((a + b) * (a + b), a * a + 2 * a * b + b * b);
    print(f"calc ok: {(a + b) * (a + b)}");
}
```

### 가장 단순한 연쇄 {#the-simplest-chain}

```verum
theorem squaring(a: Int, b: Int): (a + b) * (a + b) == a*a + 2*a*b + b*b {
    calc {
        (a + b) * (a + b)
      == { by distributivity }   (a + b) * a + (a + b) * b
      == { by distributivity }   a*a + b*a + a*b + b*b
      == { by commutativity }    a*a + a*b + a*b + b*b
      == { by arithmetic }       a*a + 2*a*b + b*b
    }
}
```

각 `==`가 하나의 단계입니다. `{ by ... }` 블록은 재작성(rewrite)을 정당화합니다(`== target by justification`처럼 후위 형태로 작성할 수도 있습니다).

### 혼합 관계 {#mixed-relations}

```verum
theorem bounded(x: Int { 0 <= self && self <= 10 }): x + 1 <= 11 {
    calc {
        x + 1
      <= { by omega }      10 + 1
      == { by arithmetic } 11
    }
}
```

연쇄 안에서는 `==`, `<=`, `<`, `>=`, `>`를(한쪽 방향으로 단조롭게) 섞어 쓸 수 있습니다. 연쇄가 최종적으로 확립하는 관계는 사용된 관계 중 **가장 느슨한** 관계입니다.

### 이름이 있는 보조정리 활용하기 {#with-a-named-lemma}

```verum
pure fn rev<T>(xs: List<T>) -> List<T> {
    match xs {
        [] => [],
        [head, ..tail] => rev(tail).concat([head]),
    }
}

lemma rev_involutive<T>(xs: List<T>): rev(rev(xs)) == xs {
    proof by induction xs {
        case [] => qed
        case [head, ..tail] => {
            calc {
                rev(rev([head, ..tail]))
              == { by unfold rev }           rev(rev(tail).concat([head]))
              == { by reverse_append_lemma } [head].concat(rev(rev(tail)))
              == { by IH }                   [head].concat(tail)
              == { by unfold concat }        [head, ..tail]
            };
            qed
        }
    }
}
```

`by IH`(또는 `by induction_hypothesis`)는 `induction` 증명 내부에서 귀납 가설을 참조합니다.

### 1부터 n까지의 합 증명 {#sum-of-first-n-proof}

```verum
pure fn sum_to(n: Int { self >= 0 }) -> Int {
    if n == 0 { 0 } else { sum_to(n - 1) + n }
}

lemma sum_first_n(n: Int { self >= 0 }): sum_to(n) == n * (n + 1) / 2 {
    proof by induction n {
        case 0 => {
            calc {
                sum_to(0)
              == { by unfold sum_to } 0
              == { by arithmetic }    0 * (0 + 1) / 2
            }
        }
        case k + 1 => {
            calc {
                sum_to(k + 1)
              == { by unfold sum_to } sum_to(k) + (k + 1)
              == { by IH }            k * (k + 1) / 2 + (k + 1)
              == { by ring }          (k + 1) * (k + 2) / 2
              == { by arithmetic }    (k + 1) * ((k + 1) + 1) / 2
            }
        }
    }
}
```

### 명명된 전술 {#named-tactics}

`calc` 단계에서 자주 쓰이는 `by` 정당화 목록입니다:

| 전술 | 용도 |
|---|---|
| `by auto` | 전체 자동 검증 사다리(자명, 구조적, 형식적 해소) 실행 |
| `by omega` | 선형 정수 산술 |
| `by ring` | 환(ring) 공리 재작성 |
| `by field` | 체(field) 공리 재작성 |
| `by simp [rules]` | 선택적 보조정리 목록을 사용한 단순화 재작성 |
| `by arithmetic` | 자동 증명기를 통한 정수 산술 해소 |
| `by unfold NAME` | `NAME`의 정의 펼치기(또는 인자 없이 `by definition` / `by def` 단독 사용) |
| `by distributivity`, `by commutativity`, `by associativity` | 대수적 법칙 |
| `by precondition`, `by assumption` | 스코프 내 사전 조건 또는 가설로부터 단계 종결 |
| `by IH` | 귀납 가설(`induction` 내부; 별칭: `by induction_hypothesis`) |
| `by <lemma_name>` | 이전에 증명된 보조정리 참조(`by apply <lemma_name>`의 축약형) |

### 왜 `calc`인가? {#why-calc}

단일 `by auto`와 비교했을 때의 장점은 다음과 같습니다:

- **가독성**: 각 단계가 *왜* 성립하는지 문서화하므로 코드 리뷰에 유용합니다.
- **견고함**: 한 단계가 실패하면 정확히 어느 단계에서 실패했는지 바로 알 수 있습니다.
- **합성 가능성**: 이름이 있는 보조정리가 재사용 가능한 구성 요소가 됩니다.
- **속도**: 형식 검증 엔진이 각 단계를 개별적으로 해소하므로, 거대한 단일 목표보다 작은 국소 단계들이 더 빠르게 검증됩니다.

### `calc`만으로 부족할 때 {#when-calc-isn-t-enough}

- 증명에 경우 나누기가 필요할 때 → `proof by cases x { case ... => ... }`를 사용하십시오.
- 귀납법이 필요할 때 → `proof by induction x { case ... => calc { ... } }`로 감싸십시오.
- 중간 사실이 필요할 때 → `calc` 블록 앞에 `have h: P by ...;`로 도입하십시오.
- 경로 동등성(path equality)이나 고차 추론이 필요할 때 → `by cubical`, 구조화된 증명 단계, 또는 명시적 증명 항(`proof = ...`)을 조합하십시오.

### 참고 {#see-also}

- **[검증 → 증명](/ko/docs/verification/proofs)** — 전체 전술 DSL.
- **[검증된 자료구조 튜토리얼](/ko/docs/tutorials/verified-data-structure)**
  — 실전에서의 루프 불변식과 형식 검증.
