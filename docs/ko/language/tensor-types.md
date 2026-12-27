---
sidebar_position: 11
title: 텐서 타입
description: "CPU 텐서 리터럴, 형상 추론 및 원소별 산술 연산에 대한 조기 진단."
locale: "ko"
canonicalId: "language/tensor-types"
canonicalSha256: "423b1b7a3eed0d84"
slug: "/ko/docs/language/tensor-types"
---

# 텐서 타입 {#tensor-types}

텐서는 하나 이상의 축을 따라 값을 저장합니다. CPU에서는 값 앞에 `tensor<2,3> Float32`를 작성하여 2행 3열을 지정합니다.

## 형상 타입 텐서를 사용하는 이유 {#why-shape-typed-tensors}

컴파일러는 `let` 바인딩을 통해 형상을 추적합니다. 이를 통해 값을 결합하는 표현식에서 축 쌍이 일치하지 않는 경우를 지적할 수 있습니다.

## 타입 {#the-type}

형상 `[2,3]`의 랭크(rank)는 2입니다. 리터럴은 최대 8개의 축을 허용합니다. `Float32`, `Float64` 또는 `Float` 중 하나를 선택하고 두 피연산자에 동일한 원소 타입을 사용합니다.

## 첫 번째 예제: 형상 검사가 적용된 내적 {#first-example-shape-checked-dot-product}

각 행에 가중치를 곱합니다. 두 번째 행은 평탄 인덱스(flat index) 3에서 시작합니다. 그 곱들의 합은 `4 + 10 + 18 = 32`입니다. 합이 일치하면 프로그램은 0을 반환합니다.

```verum
fn main() -> Int {
    let matrix = tensor<2,3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
    let weights = tensor<3> Float32 { 1.0, 2.0, 3.0 };
    let terms = matrix * weights;
    let x: Float = @vbc(TENSOR_GET_SCALAR, terms, 3);
    let y: Float = @vbc(TENSOR_GET_SCALAR, terms, 4);
    let z: Float = @vbc(TENSOR_GET_SCALAR, terms, 5);
    if x + y + z == 32.0 { 0 } else { 1 }
}
```

## 텐서 연산 빠른 참조 {#tensor-ops-reference}

| 연산 | 형상 규칙 | 예제 | 불일치 시 진단 |
|---|---|---|---|
| 원소별 `+`, `-`, `*`, `/` | 오른쪽 정렬 브로드캐스팅; 크기 `1` 확장 | `[2,3] * [3] → [2,3]` | 호환되지 않는 크기 &gt; 1에서 `E405` |
| 행렬 곱셈 | 내부 차원 축약 | `[2,3] × [3,4] → [2,4]` | 실행 전 형상 불일치 오류 |
| 축 리덕션 | 축소된 축 제거 | `[2,3] → [2]` | 랭크 범위를 벗어난 축 |
| 형상 변경 | 전체 원소 개수 보존 | `[2,3] → [6]` | 원소 개수 불일치 |
| 0으로 채워진 리터럴 | 빈 `{}`는 모든 원소를 `0.0`으로 초기화 | `tensor<2,3> Float32 {}` | 랭크 &gt; 8 거부 |

## 형상 산술 {#shape-arithmetic}

각 축의 크기를 곱하여 원소 개수를 계산합니다. `[2,3]`과 `[3,2]`는 모두 여섯 개의 값을 담지만, 축의 구성이 다릅니다.

## 브로드캐스팅 {#broadcasting}

`+`, `-`, `*`, `/` 연산에서는 오른쪽부터 축을 정렬합니다. 앞에 생략된 축은 크기 1로 간주합니다. 같은 크기는 서로 일치하며, 크기 1은 다른 쪽 크기로 확장됩니다. 1보다 큰 서로 다른 두 크기가 만나면 실행 전에 `E405` 오류가 발생합니다.

```text
[2,3] + [3] → [2,3]
[2,3] + [2] → E405
```

## 행렬 곱셈 {#matrix-multiplication}

행렬 곱셈은 하나의 축을 축약합니다. 위에서 사용한 `*` 연산자는 대응하는 원소끼리 곱하고 두 축을 모두 유지합니다.

```text
[2,3] × [3,4] → [2,4]
```

## 리덕션 {#reductions}

각 행을 합산하면 두 개의 값이 나옵니다. 이 예제에서는 두 번째 합에 필요한 세 개의 곱만 읽습니다.

```text
[2,3] → [2]
```

## 형상 변경 {#reshape}

형상 변경(reshape)은 원소 개수를 보존합니다. 형상을 바꾼다고 해서 행과 열이 전치되지는 않습니다.

```text
[2,3] → [6]
```

## 텐서 리터럴 {#tensor-literals}

`1.0`처럼 부동소수점 값을 명시적으로 작성합니다. 빈 초기화 구문은 텐서를 0으로 채웁니다.

```text
tensor<2,3> Float32 {}
```

## 의존 타입과의 상호작용 {#interaction-with-dependent-types}

여기서의 형상 추론은 구체적인 크기에서 시작합니다. 기호 차원(symbolic dimension)을 포함하는 항등식을 증명하지는 않습니다.

## 자동 미분과의 상호작용 {#interaction-with-autodiff}

기울기(gradient) 형상은 별도로 확인합니다. 순방향 합산은 잘못된 축 선택을 가릴 수 있습니다.

## 쿡북 {#cookbook}

다음 형상들은 편향(bias)이나 마스크(mask)가 적용되는 위치를 보여 줍니다.

### 완전 연결 계층 {#a-fully-connected-layer}

네 개의 샘플에 걸쳐 출력 열마다 하나의 편향을 더합니다.

```text
[4,3] + [3] → [4,3]
```

### 멀티 헤드 어텐션 헤드 {#a-multi-head-attention-head}

배치와 헤드 전체에서 하나의 정사각형 마스크를 재사용합니다.

```text
[2,4,8,8] + [8,8] → [2,4,8,8]
```

### 합성곱(단순화) {#convolution-simplified}

채널 우선(channels first) 레이아웃에서는 채널당 하나의 편향과 크기가 1인 공간 축을 사용합니다.

```text
[1,8,4,4] + [8,1,1] → [1,8,4,4]
```

## 다른 기능과의 상호작용 {#interaction-with-other-features}

불일치를 일으키는 연산을 분리하려면 중간 값을 `let`으로 이름을 붙입니다.

## 자주 겪는 함정 {#common-pitfalls}

### "컴파일러가 `[3, 4]`와 `[A, B]`가 단일화되지 않는다고 합니다" {#the-compiler-says-3-4-and-a-b-don-t-unify}

리터럴에 구체적인 크기를 사용하고 각 피연산자를 개별적으로 검사하십시오.

### "원소 개수의 곱이 같은데도 `reshape`가 실패합니다" {#my-reshape-fails-even-though-the-products-match}

원소 개수뿐만 아니라 요청한 레이아웃과 축 순서도 확인하십시오.

### "브로드캐스팅이 'dimension 2: 7 vs 7'이라고 하는데도 여전히 실패합니다" {#broadcasting-says-dimension-2-7-vs-7-and-still-fails}

모든 축을 비교하십시오. 이 경우 뒤쪽 축의 크기는 일치하지만 앞쪽 축의 크기가 충돌합니다.

```text
[2,7] + [3,7] → E405
```

### "`shape[0]`은 컴파일되는데 `shape[i]`에서는 오류가 발생합니다" {#shape-0-compiled-but-shape-i-complains}

축을 읽기 전에 동적 인덱스가 랭크 범위 내에 있는지 확인하십시오.

## 형상 검증기 구성 {#shape-verifier-configuration}

예제를 `tensor_example.vr`로 저장하고 `verum check tensor_example.vr`를 실행합니다. `E405`를 확인하려면 가중치를 `tensor<2> Float32 { 1.0, 2.0 }`으로 바꾸어 보십시오.

## 구현 상태 {#implementation-status}

이 검사는 CPU 리터럴과 그 원소별 표현식을 다룹니다. 타입 주석과 동적 텐서 API에는 별도의 규칙이 적용됩니다.

## FAQ {#faq}

**열 대신 행을 스케일링하려면 어떻게 해야 하나요?** 행마다 하나의 가중치를 적용하려면 `[2,1]`을 사용합니다. 형상이 `[2]`인 벡터는 세 개의 열과 정렬됩니다.

## 참고 {#see-also}

- [타입](./types.md)
- [정제 타입](./refinement-types.md)
- [의존 타입](./dependent-types.md)
- [소규모 신경망 튜토리얼](../tutorials/small-nn.md)
- [문법 참조 — 타입](../reference/grammar-ebnf.md#2-7-types)
