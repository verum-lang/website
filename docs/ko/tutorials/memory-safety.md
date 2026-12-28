---
sidebar_position: 10
title: "메모리 안전성(CBGR)"
description: Tier 0, Tier 1, Tier 2 참조를 이해하기 위해 이중 연결 리스트를 세 가지 방식으로 구현합니다.
locale: "ko"
canonicalId: "tutorials/memory-safety"
canonicalSha256: "01831f109dd367d0"
slug: "/ko/docs/tutorials/memory-safety"
---

# 튜토리얼: CBGR 기반 메모리 안전성 {#tutorial-memory-safety-with-cbgr}

CBGR(권한 기반 세대 참조)은 Verum의 메모리 안전성 시스템입니다.
Rust와 같은 단일 소유권 모델이나 Go와 같은 가비지 컬렉터 대신,
CBGR은 서로 다른 비용과 안전성 트레이드오프를 지닌 **세 가지 참조 티어(tier)**를 제공합니다.

이 튜토리얼에서는 작은 프로젝트인 **이중 연결 리스트(DLL)**를 티어별로 하나씩
총 세 가지 방식으로 구현해 봅니다. 끝까지 따라가면 각 티어가 언제 적합한지,
그리고 컴파일러가 티어 간 승격을 어떻게 자동으로 수행하는지 이해하게 됩니다.

**소요 시간: 45분.**

**선수 지식:** [Hello, World](/ko/docs/getting-started/hello-world),
`&T`에 대한 기본적인 이해.

## 참조 티어 한눈에 보기 {#the-reference-tiers-at-a-glance}

| 티어 | 문법 | 런타임 비용 | 불변식 보장 주체 |
|------|------|-------------|------------------|
| 0    | `&T`            | < 15 ns 설계 목표 | CBGR 세대 카운터 |
| 1    | `&checked T`    | 0 ns | 컴파일러 이스케이프 분석 |
| 2    | `&unsafe T`     | 0 ns | 개발자 (`// SAFETY: …` 주석 포함) |

규범적 레퍼런스는 [language/references](/ko/docs/language/references)를 참고하십시오.

## 1단계 — 프로젝트 설정 {#step-1-set-up-the-project}

```bash
$ verum new dll --profile systems
$ cd dll
```

`src/lib.vr`을 생성합니다.

```verum
public type Node<T> is {
    public value: T,
    public next:  Maybe<Int>,
    public prev:  Maybe<Int>,
};

public type DllT0<T> is {       // Tier 0 — 전반에 걸쳐 일반 &T 사용
    public(cog) nodes: List<Node<T>>,
    public(cog) head:  Maybe<Int>,
    public(cog) tail:  Maybe<Int>,
};
```

이중 연결 리스트는 노드당 *두 개*의 링크(앞쪽과 뒤쪽)를 가지므로, 단일 소유자
포인터 그래프가 까다로워지는 전형적인 사례입니다. 노드들을 백업 `List<Node<T>>`에
저장하고 인덱스 링크를 사용하면 소유권을 단일하고 명확하게 유지하면서도,
모든 순회에서는 일반 Tier 0 `&Node<T>`와 `&T` 참조를 반환할 수 있습니다.

## 2단계 — Tier 0: 관리되는 DLL {#step-2-tier-0-the-managed-dll}

`src/t0.vr`에 기본 `DllT0`을 구현합니다:

```verum
// src/t0.vr
mount cog.lib.*;

implement<T> DllT0<T> {
    public fn new() -> Self {
        Self { nodes: List.new(), head: Maybe.None, tail: Maybe.None }
    }

    public fn len(&self) -> Int {
        self.nodes.len()
    }

    public fn push_front(&mut self, value: T) {
        let idx = self.nodes.len();
        self.nodes.push(Node {
            value,
            next: self.head,
            prev: Maybe.None,
        });

        match self.head {
            Maybe.Some(old_head) => {
                self.nodes[old_head].prev = Maybe.Some(idx);
            }
            Maybe.None => {
                self.tail = Maybe.Some(idx);
            }
        }
        self.head = Maybe.Some(idx);
    }

    public fn iter(&self) -> implement Iterator<Item = &T> {
        gen{
            &node.value for node in self.node_iter()
        }
    }

    fn* node_iter(&self) -> &Node<T> {
        let mut current = self.head;
        while let Maybe.Some(idx) = current {
            let node = &self.nodes[idx];
            yield node;
            current = node.next;
        }
    }
}
```

프로젝트가 빌드되고 실행되도록 `src/main.vr`에서 모듈들을 연결합니다:

```verum
// src/main.vr
mount cog.lib.DllT0;
mount cog.t0.*;

fn sum(list: &DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() {
        total += *v;
    }
    total
}

fn main() {
    let mut list: DllT0<Int> = DllT0.new();
    list.push_front(10);
    list.push_front(20);
    list.push_front(30);
    print(f"len = {list.len()}, sum = {sum(&list)}");
}
```

실행:

```bash
$ verum run
len = 3, sum = 60
```

`node_iter`의 모든 `&self`와 `&Node<T>`는 **Tier 0 참조**이며, CBGR 세대 및
에포크(epoch) 검사로 보호됩니다(설계 목표 < 15 ns). DLL 순회에서는 수동 라이프타임
주석 없이도 해제 후 사용(use-after-free)과 무효화로부터 안전하게 보호됩니다.

### 생성된 코드 확인하기 {#check-the-generated-code}

```bash
$ verum analyze --escape
  -> Promotion Opportunities:
  -> push_front (main.vr)
    1 of 2 refs promoted to &checked T (0ns)
    Promotion rate: 50.0%
  -> sum (main.vr)
    1 of 3 refs promoted to &checked T (0ns)
    Promotion rate: 33.3%

  ! References Kept at Tier 0 (~1.5ns CBGR):
  ! sum (main.vr)
    2 ref(s) at Tier 0
      - Escapes scope: 2
```

분석기가 지역적임을 증명할 수 있는 모든 참조는 비용 없이 **Tier 1로 승격**되며,
Tier 0에 남는 참조에 대해서는 승격하지 못한 이유(여기서는 스코프를 벗어남)가
함께 출력됩니다. 이 보고서는 함수 단위로 생성되며 단일 파일이 아닌 프로젝트 전체를 대상으로 실행됩니다.

## 3단계 — Tier 1: 명시적 `&checked` {#step-3-tier-1-explicit-checked}

이스케이프 분석을 명확히 드러내기 위해 Tier 1을 명시적으로 지정하고 싶을 때도 있습니다.

```verum
// src/t1.vr
mount cog.lib.DllT0;
mount cog.t0.*;

public fn sum_t1(list: &checked DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() {
        total += *v;
    }
    total
}
```

`&checked DllT0<Int>`는 컴파일러의 이스케이프 분석이 해당 참조가 스코프를
벗어나지 않음을 증명하도록 요구합니다. 이스케이프 분석이 지역성을 증명하지
못하면 컴파일이 진단을 내고 실패하며, `verum analyze --escape`를 실행해
참조가 Tier 0에 남은 이유를 확인할 수 있습니다.

## 4단계 — Tier 2: C-ABI 경로를 위한 `&unsafe`와 원시 포인터 {#step-4-tier-2-unsafe-and-raw-pointers-for-the-c-abi-path}

C-ABI 호환 구조체로 컴파일되는 DLL 레이아웃이 필요하다면 원시 포인터(`*mut T`)와
Tier 2 `&unsafe` 참조로 내려갑니다.

```verum
// src/t2.vr
mount core.base.protocols.Drop;
mount core.intrinsics.memory.{null_ptr_mut, ptr_is_null, ptr_read, ptr_write};
mount core.mem.{Layout, cbgr_alloc, cbgr_dealloc};

@repr(C)
public type RawNode<T> is {
    value: T,
    next:  *mut RawNode<T>,
    prev:  *mut RawNode<T>,
};

@repr(C)
public type RawDll<T> is {
    head: *mut RawNode<T>,
    tail: *mut RawNode<T>,
    len:  Int,
};

implement<T> RawDll<T> {
    public fn new() -> Self {
        Self {
            head: null_ptr_mut<RawNode<T>>(),
            tail: null_ptr_mut<RawNode<T>>(),
            len: 0,
        }
    }

    public fn len(&self) -> Int {
        self.len
    }

    // SAFETY: `self`에 대한 배타적 접근 권한으로 호출되며, 외부 포인터가
    //         `self.head`를 에일리어싱하지 않고, 할당된 노드는 `Drop`에서 `cbgr_dealloc`으로 회수됩니다.
    public unsafe fn push_front(&mut self, value: T) {
        let layout = Layout.new<RawNode<T>>();
        let (raw, _, _) = cbgr_alloc(layout.size(), layout.align()).unwrap();
        let new_node: *mut RawNode<T> = raw as *mut RawNode<T>;
        ptr_write(new_node, RawNode {
            value,
            next: self.head,
            prev: null_ptr_mut<RawNode<T>>(),
        });

        if !ptr_is_null(self.head as *const RawNode<T>) {
            (*self.head).prev = new_node;
        } else {
            self.tail = new_node;
        }
        self.head = new_node;
        self.len += 1;
    }
}

implement<T> Drop for RawDll<T> {
    fn drop(&mut self) {
        let mut cur = self.head;
        while !ptr_is_null(cur as *const RawNode<T>) {
            // SAFETY: 리스트의 각 노드는 `cbgr_alloc`으로 할당되고 `ptr_write`로
            //         초기화되었으며, `RawDll`이 모든 노드를 배타적으로 소유하므로
            //         값을 읽어 `T`의 소멸자를 실행한 뒤 `cbgr_dealloc`으로 백킹 블록을 해제합니다.
            unsafe {
                let node = ptr_read(cur as *const RawNode<T>);
                let next = node.next;
                let _ = cbgr_dealloc(cur as &unsafe Byte);
                cur = next;
            }
        }
        self.head = null_ptr_mut<RawNode<T>>();
        self.tail = null_ptr_mut<RawNode<T>>();
        self.len = 0;
    }
}
```

Tier 2 `&unsafe T` / `&unsafe mut T` 참조와 원시 `*const T` / `*mut T` 포인터는
런타임 CBGR 검사가 전혀 없습니다. 모든 역참조에는 `unsafe` 블록이나 `unsafe fn`이
필요하며, `// SAFETY:` 주석으로 안전성 불변식을 문서화합니다.

다음과 같은 경우에 Tier 2를 사용하십시오.

- FFI를 위해 특정 메모리 레이아웃(`@repr(C)`)이 필요한 경우.
- CBGR의 검사 자체를 제거하고자 하는 저수준 자료구조(예: 락 프리 큐)를
  구현하는 경우.
- 안전성 증명을 직접 책임지고 명확히 설명할 수 있는 경우.

## 5단계 — 컴파일러가 자동으로 승격하는 경우 {#step-5-when-the-compiler-promotes-automatically}

Verum의 CBGR 패스는 모든 `&T`에 대해 이스케이프 분석을 실행합니다.
참조가 자신을 감싼 함수의 스코프를 벗어날 수 없다면 조용히 Tier 1로 승격됩니다.

```verum
fn in_scope() -> Int {
    let x = 42;
    let r: &Int = &x;        // 자동으로 Tier 1
    *r
}                            // r은 스코프를 벗어날 수 없음 — 0 ns
```

반면 다음 경우를 보십시오.

```verum
fn escapes() -> Shared<Int> {
    let x = 42;
    Shared.new(x)            // 이스케이프 — 단, 빌림이 아닌 이동(move)을 통해 발생
}
```

또는:

```verum
fn escapes_via_ref(out: &mut &Int) {
    let x = 42;
    *out = &x;               // 거부됨 — &x가 이스케이프하고 x는 드롭됨
}                            // 컴파일러가 이를 포착함
```

컴파일러는 `verum analyze --escape`를 통해 승격/거부 사유를 출력합니다.

## 6단계 — 빌드 및 벤치마크 {#step-6-build-and-benchmark}

`verum run`, `verum test`, `verum bench`가 Tier 0, Tier 1(`sum_t1`), Tier 2(`RawDll`)를
모두 실행할 수 있도록 단위 테스트와 벤치마크를 함께 `src/main.vr`에 연결합니다:

```verum
// src/main.vr
mount cog.lib.DllT0;
mount cog.t0.*;
mount cog.t1.sum_t1;
mount cog.t2.RawDll;

fn sum_t0(list: &DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() { total += *v; }
    total
}

fn main() {
    let mut managed: DllT0<Int> = DllT0.new();
    managed.push_front(10);
    managed.push_front(20);
    managed.push_front(30);

    let mut raw: RawDll<Int> = RawDll.new();
    // SAFETY: `raw`는 `main`이 배타적으로 소유하며, 노드는 `Drop`에서 회수됩니다.
    unsafe { raw.push_front(10); raw.push_front(20); raw.push_front(30); }

    print(f"t0={sum_t0(&managed)}, t1={sum_t1(&checked managed)}, t2_len={raw.len()}");
}

@test
fn all_three_tiers_agree() {
    let mut list: DllT0<Int> = DllT0.new();
    list.push_front(7);
    list.push_front(35);
    assert_eq(sum_t0(&list), 42);
    assert_eq(sum_t1(&checked list), 42);
}

@bench
fn bench_sum_dll() {
    let mut list: DllT0<Int> = DllT0.new();
    for i in 0..1_000 { list.push_front(i); }
    let _ = sum_t0(&list);
}
```

`verum.toml`의 `[runtime]` 아래에서 프로젝트의 CBGR 정책을 구성하거나,
CLI에서 `--refs` / `--cbgr`로 재정의하십시오.

```toml
# verum.toml
[runtime]
cbgr_mode = "mixed"       # managed | checked | mixed | unsafe
```

`verum build`와 `verum bench`로 세 가지 안전 모드를 비교해 보십시오.

```bash
$ verum build --refs managed --release
$ verum build --refs mixed --release
$ verum build --refs checked --release
$ verum bench --cbgr managed
$ verum bench --cbgr mixed
$ verum bench --cbgr checked
```

- `managed`는 모든 `&T`를 런타임 CBGR 검증을 수행하는 Tier 0으로 유지합니다
  (< 15 ns 검사 상한을 목표로 설계됨).
- `mixed`(기본값)는 이스케이프하지 않음이 증명된 참조를 자동으로 Tier 1(`0 ns`)로
  승격하고, 이스케이프하는 참조는 Tier 0에 둡니다.
- `checked`는 이스케이프 분석이 컴파일 타임에 모든 `&T`의 안전성을 증명할 것을
  요구하며, 승격할 수 없는 참조를 거부합니다.

## 배운 내용 {#what-you-learned}

- **Tier 0**(`&T`)은 기본값이며, 런타임 CBGR 세대/에포크 검증(< 15 ns 설계 목표)을
  수행하므로 수동 라이프타임 주석 없는 일반 코드에 적합합니다.
- **Tier 1**(`&checked T`)은 이스케이프 분석이 성공했을 때 Tier 0이
  **컴파일되는 대상**입니다. 함수 시그니처가 비용이 0임을 보장하고 싶을 때
  명시적 형태를 사용하십시오.
- **Tier 2**(`&unsafe T`)와 원시 포인터(`*const T` / `*mut T`)는
  안전성 증명을 직접 책임지는 FFI 및 저수준 코드용입니다.
- 컴파일러의 **CBGR 패스**는 안전한 경우 자동으로 승격하고,
  `verum analyze --escape`를 통해 그 결과를 보고합니다.
- `[runtime].cbgr_mode` 매니페스트 필드와 `--refs` / `--cbgr` CLI 플래그로
  빌드 또는 벤치마크 실행마다 정책을 선택할 수 있습니다.

## 더 읽을거리 {#further-reading}

- **[language/memory-model](/ko/docs/language/memory-model)** —
  소유권 모델 설명.
- **[language/references](/ko/docs/language/references)** — 전체
  참조 문법과 의미론.
- **[language/cbgr](/ko/docs/language/cbgr)** — CBGR 동작 메커니즘.
- **[architecture/cbgr-internals](/ko/docs/architecture/cbgr-internals)** —
  `ThinRef` / `FatRef` 레이아웃, 세대 카운터 의미론.
- **[cookbook/references](/ko/docs/cookbook/references)** — 작업 중심
  참조 레시피.
- **[cookbook/arenas](/ko/docs/cookbook/arenas)** — 청크 고정(pinning) 확장과
  O(1) 세대 초기화를 지원하는 바이트 범프 아레나(노드별 힙 할당의 대안).
- **[cookbook/shared-ownership](/ko/docs/cookbook/shared-ownership)** —
  `Shared<T>`, `Weak<T>`.
