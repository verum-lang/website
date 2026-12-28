---
sidebar_position: 12
title: CBGR
description: "Verum 문서: CBGR."
locale: "ko"
canonicalId: "language/cbgr"
canonicalSha256: "f46ad7be4a29bcd9"
slug: "/ko/docs/language/cbgr"
---

# CBGR — 권한 기반 세대 참조 {#cbgr-capability-based-generational-references}

**CBGR(권한 기반 세대 참조)**은 `&T` 참조에 대한 Verum의 기본 메모리 안전성
메커니즘입니다. 역참조당 **`< 15 ns` 설계 예산** 내에서 런타임에 해제 후
사용(use-after-free) 및 이중 해제(double-free)를 탐지합니다(웜 헤더 기준
**~1.2–1.7 ns**로 측정됨) — `malloc`보다는 빠르고 레지스터 접근보다는 느립니다.

이 페이지에서는 핵심 개념을 설명합니다. 자료구조 세부 사항은
**[CBGR 내부 구조](/ko/docs/architecture/cbgr-internals)**를 참고하십시오.

## 문제 {#the-problem}

수동 메모리 관리는 객체가 해제된 후 포인터를 역참조하면 충돌이 발생합니다.
가비지 컬렉션은 아무도 객체에 도달할 수 없을 때까지 해제를 거부함으로써 이를
해결하지만, 지연 시간 스파이크와 제어권 상실이라는 대가를 치릅니다.

Verum은 제어권*과* 안전성을 모두 원합니다. CBGR은 그 절충안입니다.

## 한 문단으로 보는 핵심 아이디어 {#the-idea-in-one-paragraph}

모든 힙 할당에는 **세대 카운터(generation counter)**가 담긴 작은 **헤더**가
포함됩니다. 모든 참조에는 자신이 발급된 시점의 세대 사본이 포함됩니다. 역참조할 때
런타임은 두 값을 비교합니다. 일치하면 객체가 여전히 참조를 발급받았던 바로 그
객체이므로 접근이 진행됩니다. 다르면 객체가 이미 해제(또는 철회)된 것이므로 접근이
거부됩니다.

## 참조의 구조 {#what-a-reference-looks-like}

**`ThinRef<T>` — 16바이트:**

| 오프셋 | 크기 | 필드 | 용도 |
|-------:|-----:|---|---|
| 0 | 8 B | `pointer` | 객체 주소 |
| 8 | 4 B | `generation` | 발급 기준 카운터 |
| 12 | 4 B | `epoch / caps` | 스코프 에포크 + 권한 비트 벡터 |

크기 미정 타입(unsized types), 슬라이스, 프로토콜 객체 및 내부 참조(interior
references)를 위해 런타임은 총 32바이트인 `FatRef<T>`를 사용합니다. 이는 `ThinRef`
위에 세 필드를 추가합니다: 8바이트 메타데이터 워드(슬라이스의 경우 길이, `dyn`의
경우 vtable 포인터), 4바이트 오프셋(내부 참조용), 그리고 정렬 및 향후 확장을 위한
4바이트 예약 필드입니다.

## 헤더의 구조 {#what-a-header-looks-like}

**`AllocationHeader` — 32바이트, `@repr(C, align(32))`, 객체 페이로드 바로 앞에 배치(`core/mem/header.vr`):**

| 오프셋 | 타입 | 필드 | 용도 |
|-------:|------|------|------|
| 0 | `UInt32` | `size` | 페이로드 크기(바이트, 헤더 제외) |
| 4 | `UInt16` | `alignment` | 요청된 사용자 정렬(≤ 4096 검증됨) |
| 6 | `UInt16` | `base_offset` | 헤더 주소 − malloc 기저(전방 정렬 여유분) |
| 8 | `UInt32` | `generation` | 현재 세대 카운터(원자적; 해제/철회 시 증가) |
| 12 | `UInt32` | `epoch_and_caps` | 패킹된 원자적 워드: `UInt16` epoch(오프셋 12, 하위 16비트) + `UInt16` capabilities(오프셋 14, 상위 16비트) |
| 16 | `UInt32` | `type_id` | 런타임 타입 식별자 |
| 20 | `UInt32` | `flags` | 할당 상태 플래그 |
| 24 | `UInt32` | `ref_count` | 원자적 참조 카운트(1에서 시작) |
| 28 | `UInt32` | `total` | 전체 malloc 범위(전방 여유분 + 32바이트 헤더 + 사용자 크기) |

`generation`(오프셋 8의 `UInt32`)과 `epoch_and_caps`(오프셋 12의 `UInt32`)는 8바이트 경계에 인접해 있어 핫 경로에서 단일 64비트 `Acquire` 원자적 로드로 읽을 수 있으며, 객체를 해제하거나 철회할 때는 `Release`/`AcqRel` 순서로 갱신합니다. 정확한 비트 레이아웃은 **[아키텍처 → CBGR 내부 구조](/ko/docs/architecture/cbgr-internals#allocationheader)**를 참고하십시오.

## 검사 과정 {#the-check}

사용자 코드에서는 일반 `&T` 및 `&mut T` 참조가 자동으로 CBGR 검증을 수반하며,
이스케이프 분석이 안전성을 증명하면 `&checked T`가 런타임 검사를 생략합니다:

```verum
fn read_point(p: &Int) -> Int {
    *p
}

fn add_checked(a: &checked Int, b: &checked Int) -> Int {
    *a + *b
}

fn main() {
    let x = Heap.new(40);
    let y = 2;
    assert_eq(read_point(&*x) + add_checked(&checked y, &checked 0), 42);
}
```

개념적으로 각 Tier 0 역참조는 세대 및 에포크 검사를 수행합니다:

```text
deref(r: ThinRef<T>) -> &T:
    hdr = allocation_header(r.pointer)
    if hdr.generation != r.generation || hdr.epoch != r.epoch:
        panic("use after free / expired reference")
    return &*r.pointer
```

세 번의 로드, 한 번의 비교, 한 번의 조건 분기로 구성되어, Tier 0 검증을 Verum의 `< 15 ns` 설계 예산(3티어 참조 모델) 내로 충분히 유지합니다. 메커니즘 자체는 [아키텍처 → CBGR 내부 구조](/ko/docs/architecture/cbgr-internals)에 설명되어 있습니다.

Tier 1 네이티브 AOT에서 런타임 검증(`verum_cbgr_validate_ref`,
`verum_cbgr_check`, `verum_cbgr_check_write`, `verum_cbgr_check_fat`)과
철회(`verum_cbgr_invalidate`)는 generation, epoch 또는 capability 필드를 읽기
전에 할당 레지스트리의 버킷 잠금 아래에서 활성 할당 멤버십을 검증합니다. 이는
매핑 해제되거나 해제된 할당(대형 OS 매핑 해제 페이지 포함)에서의 폴트를 방지하고,
시그널 마스킹이나 검증 후 비검사 헤더 읽기 없이 동시 회수(retirement) TOCTOU
경합을 제거합니다.

`ThinRef<T>.try_deref` 또는 `deref_thin`을 통한 검사된 역참조는 스코프 지정된
`affine` `ThinRefGuard<T>`(`Deref<Target = T>`, `as_ref`, `as_ptr`, `release` 및
`Drop`)를 반환합니다. 널 포인터와 누락된 읽기 권한을 거부한 후, AOT를 포함한
모든 실행 티어에서(널 전용 우회 없이) 전체 세대 및 에포크 검증을 실행하기 전에
`SeqCst` 순서로 해저드 포인터(hazard pointer)를 게시하고, 드롭될 때까지 모든 읽기
동안 해저드 슬롯을 유지하여 파생된 대여를 가드의 스코프에 정적으로 바인딩합니다.
`Heap<T>.drop`과 `cbgr_dealloc`은 즉시 세대를 철회하는 한편 활성 해저드 가드가
해제될 때까지 페이로드 소멸과 물리적 할당 해제를 지연시켜, 마지막 보호 가드가
드롭될 때 결정론적으로 회수합니다.

## 왜 경계 검사만으로는 부족한가 {#why-not-just-bounds-check}

경계 검사는 범위를 벗어난 인덱싱을 방지하지만, 해제 후의 오래된(stale) 포인터에
대해서는 아무것도 하지 못합니다. 반대로 CBGR은 오래된 포인터 접근을 방지하지만
인덱스 자체를 경계 검사하지는 않습니다. 두 메커니즘은 직교하는 안전 장치이며,
Verum은 둘 다 사용합니다.

## 세대 순환(Wraparound) {#generation-wraparound}

세대는 32비트입니다. 나노초당 객체 하나씩 할당할 때 순환에는 약 4.3초가 걸립니다.
오래된 참조가 여전히 가리키고 있는 상태에서 세대가 재사용되는 것을 방지하기 위해
할당자는 **에포크(epoch)**를 사용합니다. 32비트 세대가 순환(wrap around)할 때
원자적 CAS가 16비트 에포크를 전진시키고 세대를 재설정하여(에포크는 주기적인
백그라운드 클록이 아니라 순환 시점에 명시적으로 전진함), 이전 에포크가 찍힌
참조들을 무효화합니다. 이는 런타임이 자동으로 처리합니다.

## 권한 비트 {#capability-bits}

참조의 `epoch / caps` 워드는 에포크 식별자와 **8개의 권한 비트**로 분할되며,
**단조 감쇠(monotonic attenuation)**가 적용되는 고정 집합에서 가져옵니다(참조가
전달될 때 권한은 제거만 가능함):

| 비트 | 이름 | 의미 |
|---|---|---|
| 0 | `READ` | 읽기 허용 (모든 활성 참조에 설정됨) |
| 1 | `WRITE` | 쓰기 허용 |
| 2 | `EXECUTE` | 대상이 호출 가능함 |
| 3 | `DELEGATE` | 다른 컨텍스트로 넘길 수 있음 |
| 4 | `REVOKE` | 보유자가 미결 사본을 철회할 수 있음 |
| 5 | `BORROWED` | 소유자가 아닌 대여임 |
| 6 | `MUTABLE` | `&mut` 의미론 (배타적 접근) |
| 7 | `NO_ESCAPE` | 최적화 힌트 — 이스케이프할 수 없음 |

이것이 `Database with [Read]`가 런타임 값이 되는 방식입니다 — `Database`
참조에서 `Write`가 지워지고, `Database.write(...)` 호출은 AND 한 번과 분기 한
번(~1 ns)으로 이루어진 권한 검사에 실패합니다.

컴파일 타임에는 권한 서브타이핑(capability subtyping)이 한 방향으로만 단조 감쇠를 강제합니다:

    [Read]가 필요한 곳에 [ReadWrite] 값 전달     허용됨
    [ReadWrite]가 필요한 곳에 [Read] 값 전달     error<E411>

`ReadWrite`는 `Read`와 `Write`를 부여하고 `Admin`은 모든 것을 부여하므로,
권한을 내어주는 데는 별다른 절차가 필요하지 않습니다 — 값을 전달하면 됩니다.
권한을 획득하는 것은 거부됩니다: "권한은 내어줄 수만 있을 뿐, 결코 획득할 수 없다."

호출 지점에서는 매개변수에 선언된 권한 집합으로부터 감쇠가 직접 이루어집니다.
참조는 `r.attenuate(Capability.ReadOnly)` 또는 `r.attenuate(Capability.ReadWrite)`로
명시적으로 감쇠할 수도 있습니다. 이는 권위 있는 CBGR 권한 비트마스크(`READ` 또는
`READ | WRITE`)를 인코딩하고, `ThinRef`, `FatRef`, 투영된(projected) 슬롯, 노출된
필드 대여에 대해 Tier 0(VBC(Verum 바이트코드) 인터프리터)과 Tier 1(네이티브 AOT)
모두에서 단조 비확장성(monotonic non-widening)을 강제합니다. 읽기 전용이거나 이미
감쇠된 참조를 `Capability.ReadWrite`로 감쇠해도 쓰기 권한은 절대 되찾지 못하며,
지원되지 않는 권한이나 위조된 와이어 권한 마스크는 코드 생성, 바이트코드 디코딩,
Tier 0 디스패치, Tier 1 로어링 단계에서 명시적으로 거부됩니다. 지역 읽기 전용
대여 부여 역시 고정 너비 원시 저장(`store_byte`, `store_i32`, `store_i64`, 원시
`*ptr = value`) 전반에 걸쳐 네이티브로 강제되므로, 불변 대여에서 파생된 포인터가
읽기 전용 보호를 우회할 수 없습니다.

## 검사가 생략되는 경우 {#when-the-check-is-elided}

컴파일러는 `&T`에 대해 전체 CBGR 검사(`< 15 ns` 목표)를 방출합니다. `&checked T`에
대해서는 **아무것도** 방출하지 않습니다 — 이스케이프 분석(`verum_cbgr`의 11가지
컴파일 타임 분석 중 하나)이 검사가 불필요함을 증명했기 때문입니다. 증명은 컴파일
산출물에 기록되며, 어떤 참조가 승격되었는지 다음과 같이 확인할 수 있습니다:

```bash
$ verum analyze --escape
CBGR Escape Analysis Report
  Functions analyzed: 12
  Tier 1 (0ns):       47 references promoted (94.0%)
  Tier 0 (~1.5ns):     3 references retained (6.0%)
```

또는 `verum analyze --all`로 전체 분석 스위트를 덤프할 수 있습니다. 관용적인
코드에서 일반적인 승격률은 60–95 %입니다.

## 티어별 실행 {#tiered-execution}

VBC 인터프리터에서는 CBGR 검사가 소프트웨어로 실행됩니다. LLVM AOT 백엔드에서는
네이티브 명령어로 로어링되며, 서로 인접하거나 타이트 루프 안에 있을 때 LLVM의
최적화기에 의해 자주 축약됩니다. GPU 커널에서는 구조상 CBGR이 비활성화됩니다
(커널은 정적으로 검사된 접근을 사용하는 별도의 메모리 아레나에서 동작합니다).

## 성능 수치 {#performance-numbers}

Tier 0 CBGR 검증에 대한 Verum의 아키텍처 설계 예산은 검사당 `< 15 ns`입니다.
`crates/verum_cbgr/benches/production_targets.rs`의 Criterion 마이크로벤치마크는
핫 경로 검증 루틴을 이 예산보다 훨씬 낮게 측정합니다:

| 연산 | 측정치 / 목표 | 비고 |
|---|---|---|
| `&checked T` / `&unsafe T` 역참조 | `0 ns` 검사 오버헤드 | 컴파일 타임 검증 또는 수동 증명; CBGR 헤더 로드 없음 |
| `&T` 유효 CBGR 검사 | `~1.6 ns` (목표 `< 15 ns`) | 웜(warm) 헤더에서의 세대 + 에포크 검증 |
| `&T` 무효 CBGR 검사 | `~1.2 ns` | 세대 불일치 시 빠른 경로 거부 |
| `&T` 100회 검사 배치 | `~1.25 ns` / 검사 | 분할 상환된 웜 캐시 헤더 검증 |

`cargo bench -p verum_cbgr --bench production_targets`로 대상 하드웨어에서
다시 측정할 수 있습니다. 헤더는 할당 인접 위치에 배치되므로 일반적인 접근
패턴에서는 페이로드와 같은 캐시 라인에 유지됩니다.

## 멘탈 모델 {#mental-model}

CBGR을 **모든 참조 역참조에 작은 상수 배수 오버헤드를 지불하는 대신, 전체 한
부류의 CVE를 완전히 제거하는 거래**로 생각하십시오. 검사당 수 나노초 수준에서는
대부분의 코드에서 눈에 띄지 않습니다. 핫 루프에서는 이스케이프 분석이 검사를
생략합니다. 생략할 수 없는 코드에서는 `&checked T`를 원한다고 명시하고, 어떤
부분을 리팩토링해야 하는지 컴파일러가 알려주도록 할 수 있습니다.

## 참고 {#see-also}

- **[참조](/ko/docs/language/references)** — 사용자 관점에서의 세 가지 티어.
- **[CBGR 내부 구조](/ko/docs/architecture/cbgr-internals)** — 런타임, 이스케이프 분석 알고리즘 및 구현 세부 사항.
- **[도구 → analyze](/ko/docs/tooling/cli)** — CBGR 승격 보고서 실행.
