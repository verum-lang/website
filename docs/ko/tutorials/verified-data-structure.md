---
sidebar_position: 3
title: 검증된 자료구조
description: 정렬된 리스트를 구현하고 SMT로 정렬 불변식을 증명합니다.
locale: "ko"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "496cb43a04995bb3"
slug: "/ko/docs/tutorials/verified-data-structure"
---

# 검증된 자료구조 {#a-verified-data-structure}

**소요 시간: 60분. 사전 요구 사항: [정제 타입](/ko/docs/language/refinement-types),
[점진적 검증](/ko/docs/verification/gradual-verification).**

타입 시스템이 정렬 상태를 보장하는 리스트인 `SortedList<T>`를 구현합니다. 컴파일러는 모든 변경 연산이 불변식을 보존함을 증명합니다.

## 1. 타입 정의 {#1-the-type}

`src/sorted_list.vr`:

```verum
mount core.collections.List;

/// 정제 타입이 적용된 정렬 리스트: 모든 연산은
/// `xs[i] <= xs[i+1]`을 보존합니다.
public type SortedList<T: Ord> is List<T> { is_sorted(self) };

/// 이름이 지정된 술어 — SMT로 반영(reflect)할 수 있습니다.
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

이 시점에서 `SortedList<T>`는 `List<T>`의 정제 타입이며, 컴파일러는 이 타입의 모든 값이 `is_sorted`를 만족하도록 요구합니다.

## 2. 생성 {#2-construction}

```verum
fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(result)
{
    // 공허하게 참(vacuously true): 빈 리스트에는 인접한 쌍이 없습니다.
    List.new()
}

fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(result)
{
    [x]
}
```

컴파일러는 두 `ensures` 절을 모두 검사합니다. 공허한 한정자(vacuous quantifier)는 즉시 해소되며, 첫 번째 증명은 솔버에서 약 8 ms 정도 걸립니다.

## 3. 삽입 {#3-insertion}

가장 까다로운 부분입니다. 올바른 위치에 원소를 삽입했을 때 정렬 상태가 보존됨을 증명해야 합니다.

```verum
@verify(formal)
fn insert<T: Ord>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(result),
          ensures result.len() == xs.len() + 1
{
    let mut out: List<T> = xs.clone();
    // partition_point는 out[i] >= x를 만족하는 첫 번째 인덱스 i를 반환합니다.
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

**솔버가 증명해야 하는 명제**:

> ∀ i ∈ 0..out.len() - 1. out[i] ≤ out[i+1]

SMT 백엔드는 다음 정보로부터 이를 도출합니다.

1. `pos`는 `∀ j < pos. xs[j] < x` 및 `∀ j ≥ pos. xs[j] ≥ x`를 만족합니다(`partition_point`의 반영된 정의).
2. 원래의 `xs`는 정렬되어 있습니다(입력 타입으로부터 보장됨).
3. `i`에 대한 경우 분기(case-split): 흥미로운 경우는 새 원소가 인접해 있는 `i = pos - 1` 또는 `i = pos`일 때뿐입니다.

## 4. 제거 {#4-removal}

```verum
@verify(formal)
fn remove_at<T: Ord>(xs: SortedList<T>, index: Int { 0 <= self && self < xs.len() })
    -> (SortedList<T>, T)
    where ensures is_sorted(result.0),
          ensures result.0.len() == xs.len() - 1
{
    let mut out = xs.clone();
    let removed = out.remove(index);
    (out, removed)
}
```

사전 조건 `0 <= index < xs.len()`이 인덱싱을 안전하게 만들며, 솔버는 원소 하나를 삭제하더라도 정렬 상태가 보존됨을 증명합니다(남아 있는 모든 인접 쌍은 이미 입력에도 있던 쌍입니다).

## 5. 병합 {#5-merge}

```verum
@verify(formal)
fn merge<T: Ord>(a: SortedList<T>, b: SortedList<T>) -> SortedList<T>
    where ensures is_sorted(result),
          ensures result.len() == a.len() + b.len()
{
    let mut out = List.with_capacity(a.len() + b.len());
    let mut i = 0;
    let mut j = 0;

    while i < a.len() && j < b.len()
        invariant 0 <= i && i <= a.len()
        invariant 0 <= j && j <= b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in i..a.len(). out[k] <= a[m]
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases a.len() + b.len() - i - j
    {
        if a[i] <= b[j] {
            out.push(a[i]);
            i += 1;
        } else {
            out.push(b[j]);
            j += 1;
        }
    }
    while i < a.len()
        invariant is_sorted(&out)
        decreases a.len() - i
    {
        out.push(a[i]);
        i += 1;
    }
    while j < b.len()
        invariant is_sorted(&out)
        decreases b.len() - j
    {
        out.push(b[j]);
        j += 1;
    }
    out
}
```

불변식이 핵심 작업입니다. 각 줄은 다음 내용을 인코딩합니다.
1. 루프 인덱스가 범위 내에 있습니다.
2. 출력의 길이는 소비된 인덱스들의 합과 같습니다.
3. 출력은 지금까지 정렬되어 있습니다.
4. 출력의 모든 원소는 `a`에서 아직 소비되지 않은 모든 원소보다 작거나 같습니다(≤).
5. `b`에 대해서도 동일합니다.

이 다섯 가지 불변식이 모두 있으면 솔버가 사후 조건을 해소할 수 있습니다. (4)와 (5)가 없으면 마지막 원소를 추가할 때 인접성이 증명되지 않아 증명에 실패합니다.

## 6. 테스트 {#6-tests}

```verum
@cfg(test)
module tests {
    mount .super.*;

    @test
    fn insert_preserves_sort() {
        let xs: SortedList<Int> = empty();
        let xs = insert(xs, 3);
        let xs = insert(xs, 1);
        let xs = insert(xs, 2);
        assert(is_sorted(&xs));
        assert_eq(xs, [1, 2, 3]);
    }

    @test
    fn merge_produces_sorted() {
        let a: SortedList<Int> = [1, 3, 5];
        let b: SortedList<Int> = [2, 4, 6];
        let c = merge(a, b);
        assert_eq(c, [1, 2, 3, 4, 5, 6]);
    }

    @property
    fn insert_preserves_sort_forall(xs: SortedList<Int>, x: Int) {
        let ys = insert(xs.clone(), x);
        assert(is_sorted(&ys));
        assert_eq(ys.len(), xs.len() + 1);
    }
}
```

속성 테스트는 정제 타입이 적용된 코드에 특히 유용합니다. 무작위 입력에 대해 솔버의 증명을 교차 검증해 주기 때문입니다.

## 7. 실행 {#7-run}

```bash
$ verum test
   [verify] SortedList.insert      ✓ (formal,  14 ms)
   [verify] SortedList.remove_at   ✓ (formal,   9 ms)
   [verify] SortedList.merge       ✓ (formal, 210 ms)
   test tests.insert_preserves_sort          ... ok
   test tests.merge_produces_sorted          ... ok
   test tests.insert_preserves_sort_forall   ... ok (100 cases)
   all 3 tests passed
```

## 문제 해결 {#troubleshooting}

`merge`를 검증하는 데 5초 이상 걸린다면 다음을 시도해 보십시오.

- `merge`에만 `@verify(thorough)`로 상향 적용하십시오. 이렇게 하면 사용 가능한 솔버 어댑터와 전술(tactic) 기반 증명 탐색이 경합 실행되며, 특화된 어댑터의 한정자 추론이 중첩된 `forall`에서 더 빠른 경우가 많습니다.
- 불변식 4와 5를 인접성 속성에 이름을 붙인 별도의 보조 술어로 분리하십시오.
- 실행 간에 증명 캐시(기본값으로 활성화됨)가 유지되도록 하면 느린 첫 빌드가 다시 반복되지 않습니다.

## 배운 내용 {#what-you-learned}

- `List<T>`의 정제 타입으로서의 `SortedList<T>`.
- 반영된 술어(reflected predicates) — SMT 정의가 되는 순수 함수.
- `where ensures` 사후 조건.
- 루프 불변식: **모든** 귀납 단계를 명시해야 합니다.
- 종료성을 위한 `decreases`.
- 불변식을 증명하는 것은 SMT 솔버이지만, 이를 작성하는 것은 개발자입니다.

## 다음 단계 {#next}

- **[증명](/ko/docs/verification/proofs)** — SMT만으로 충분하지 않을 때 증명 항(proof term)을 작성합니다.
- **[SMT 라우팅](/ko/docs/verification/smt-routing)** — 솔버 어댑터가 무엇을 전달할지 결정하는 방식.
- **[정제 패턴](/ko/docs/cookbook/refinements)** — 자주 쓰이는 관용구 모음.
