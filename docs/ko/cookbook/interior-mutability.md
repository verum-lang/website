---
title: "내부 가변성"
description: "불변 참조를 통한 변경 — Cell, RefCell, OnceCell, LazyCell, Atomics, Mutex, RwLock, OnceLock."
locale: "ko"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "9e990ef99d57eeb6"
slug: "/ko/docs/cookbook/interior-mutability"
---

# 내부 가변성 {#interior-mutability}

캐시, 지연 초기화, 참조 카운팅, 메모이제이션, 그리고 간헐적인 가변 공유 상태처럼 `&T`를 통해 값을 변경해야 할 때가 있습니다. Verum은 모든 시나리오에 맞는 셀(cell) 타입을 제공합니다.

기본 원칙은 **일반 소유권을 우선 사용하고, 불가능할 때만 셀을 사용하는 것**입니다. 내부 가변성은 일반적인 불변성 규칙에서 명시적으로 벗어나는 선택지이며, 이러한 예외를 사용할 때마다 인지적 비용과 런타임 비용이 추가됩니다.

## 빠른 시작 {#quick-start}

락프리(lock-free) 카운터용 `AtomicInt`, 보호된 갱신용 `Mutex<T>`, 그리고 단 한 번만 쓰는 설정용 `OnceLock<T>`를 조합하여 `&self`를 통해 공유 상태를 변경합니다:

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};
mount core.sync.mutex.{Mutex};
mount core.sync.once.{OnceLock};

type MetricsState is {
    requests: AtomicInt,
    active: Mutex<Int>,
    env: OnceLock<Text>,
};

implement MetricsState {
    fn new() -> MetricsState {
        MetricsState {
            requests: AtomicInt.new(0),
            active: Mutex.new(0),
            env: OnceLock.new(),
        }
    }

    fn record_hit(&self) {
        self.requests.fetch_add(1, MemoryOrdering.SeqCst);
        let mut guard = self.active.lock().unwrap();
        *guard += 1;
    }
}

fn main() {
    let state = MetricsState.new();
    assert(state.env.set("production").is_ok());
    assert(state.env.set("staging").is_err());

    state.record_hit();
    state.record_hit();
    assert_eq(state.requests.load(MemoryOrdering.SeqCst), 2);
    assert_eq(*state.active.lock().unwrap(), 2);
    assert_eq(*state.env.get().unwrap(), "production");
    print(f"interior ok: env={*state.env.get().unwrap()}, reqs={state.requests.load(MemoryOrdering.SeqCst)}");
}
```

## 선택 기준표 {#decision-matrix}

| 셀 | 동기화(Sync) 지원 | 사용 시기 |
|---|---|---|
| `Cell<T>` | 아니오 | `T: Clone`, 단일 스레드, 값 교체용. |
| `RefCell<T>` | 아니오 | 단일 스레드, 런타임 대여 검사. |
| `OnceCell<T>` | 아니오 | 단일 스레드, **단 한 번만 쓰기**. |
| `LazyCell<T>` | 아니오 | 단일 스레드, 첫 접근 시 초기화. |
| `AtomicInt`, `AtomicU64`, … | 예 | 다중 스레드, 원시 타입 스칼라 또는 원시 포인터. |
| `Mutex<T>` | 예 | 다중 스레드, 임의의 `T: Send`; 한 번에 하나의 보유자. |
| `RwLock<T>` | 예 | 다중 스레드, 읽기 위주 워크로드. |
| `OnceLock<T>` | 예 | 다중 스레드, 단 한 번만 쓰기. |

## `Cell<T>` — 값 교체 {#cell-value-replacement}

```verum
mount core.base.cell.Cell;

type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

`inc(&self)`가 `&mut`가 아니라 공유 참조를 받는 점에 주목하십시오. 셀 자체가 예외 허용 대상이므로 `Cell`의 `get`, `set`, `replace`, `update`, `swap`은 `&self`를 통해 동작합니다.

`Cell<T>` 연산을 사용하려면 **`T`가 `Clone`을 구현해야 합니다**(`.get()`이 복제된 값을 반환합니다). 복제 없이 `Default` 값을 꺼내 변경하고 싶다면 `.take()`(셀의 값을 `T.default()`로 교체함)로 꺼낸 뒤 `.set()`으로 복원하십시오:

```verum
let mut v: Text = cell.take();            // 값을 이동해 꺼내고 ""를 남김
process(&mut v);
cell.set(v);                              // 복원
```

## `RefCell<T>` — 런타임 대여 검사 {#refcell-runtime-borrow-check}

```verum
mount core.base.cell.RefCell;

type Notes is { entries: RefCell<List<Text>> };

implement Notes {
    public fn new() -> Notes { Notes { entries: RefCell.new(List.new()) } }

    public fn add(&self, note: Text) {
        self.entries.borrow_mut().push(note);     // 동시 대여 시 패닉 발생
    }
    public fn count(&self) -> Int {
        self.entries.borrow().len()
    }
    public fn snapshot(&self) -> List<Text> {
        self.entries.borrow().clone()
    }
}
```

`RefCell`은 런타임에 **하나의 `borrow_mut` 또는 여러 개의 `borrow`** 규칙을 강제합니다. 이를 위반하면 패닉이 발생합니다. 대여 스코프를 작게 유지하고, 필요하면 명시적으로 해제하십시오:

```verum
let mut r = cell.borrow_mut();
// ... r 업데이트 ...
drop(r);
// ... 이제 다음 대여 가능 ...
```

패닉을 일으키지 않는 대안은 다음과 같습니다:

```verum
match notes.entries.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(note); }
    Result.Err(_)    => log("contended"),
}
```

## `OnceCell<T>` — 한 번만 초기화 {#oncecell-initialise-once}

```verum
mount core.base.cell.OnceCell;
mount core.base.env;

type LogSettings is {
    level: OnceCell<LogLevel>,
};

implement LogSettings {
    public fn new() -> LogSettings {
        LogSettings { level: OnceCell.new() }
    }

    public fn level(&self) -> LogLevel {
        self.level.get_or_init(|| {
            env.var_opt(&"LOG_LEVEL")
                .and_then(|s| LogLevel.parse(&s).ok())
                .unwrap_or(LogLevel.Info)
        })
    }
}
```

`.get_or_init(|| ...)`는 멱등적(idempotent)입니다. 초기화 함수는 최대 한 번만 실행되고 결과는 캐시되며, 메서드는 `T`를 값으로 반환합니다(`T: Clone` 필요). 스레드 안전한 전역 변수나 실패 가능한 초기화에는 `OnceLock<T>`(`core.sync.once`)를 사용하십시오.

### `OnceCell` 연산 {#oncecell-operations}

- `.set(v)` — 초기화되지 않은 경우 값을 설정하고, `Result.Ok(())` 또는 이미 설정된 경우 `Result.Err(v)`를 반환합니다.
- `.get()` — `Maybe<T>`를 반환합니다(초기화된 경우 복제함; `T: Clone`).
- `.get_or_init(|| compute())` — 비어 있으면 초기화하고 `T`를 값으로 반환합니다(`T: Clone`).
- `.take()` — `Maybe<T>`를 추출하고 셀을 빈 상태로 재설정합니다(`T: Clone`).

`OnceCell`은 `get_or_try_init`을 제공하지 않습니다. 초기화가 실패할 수 있어 `Result<&T, E>`가 필요한 경우에는 `core.sync.once.OnceLock.get_or_try_init`을 사용하십시오.

## `LazyCell<T>` — 지연 + 캐시 {#lazycell-lazy-cached}

```verum
mount core.base.cell.LazyCell;

type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }

    // 값 복제 방식(Data: Clone 필요):
    public fn get(&self) -> Data { self.data.force() }

    // Deref를 통한 참조 대여 방식(Clone 불필요):
    public fn as_ref(&self) -> &Data { &*self.data }
}
```

`OnceCell.get_or_init`와 비슷하지만 초기화 함수가 셀 내부에 미리 포함되어 있습니다. `force()`는 `T`를 값으로 반환하며(`T: Clone`), 역참조(`*cell` / `&*cell`)는 첫 접근 시 평가를 강제하고 `Clone` 없이 제자리에서 `&T`를 대여합니다.

## 스레드 안전 대안 (`core.sync`) {#thread-safe-equivalents-core-sync}

```verum
mount core.base.memory.Shared;
mount core.sync.{AtomicU64, MemoryOrdering, Mutex, RwLock};
mount core.sync.once.OnceLock;

// 단일 스레드 Cell<UInt64>  →  다중 스레드 AtomicU64
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// 단일 스레드 RefCell<T>    →  다중 스레드 Mutex<T>
let state = Shared.new(Mutex.new(State.default()));

// 단일 스레드 OnceCell<T>   →  다중 스레드 OnceLock<T>
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg: &Config = CONFIG.get_or_init(|| load_config());

// 읽기 위주 공유 상태       →  RwLock<T>
let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));
```

API 형태는 의도적으로 서로 대칭을 이룹니다. 따라서 `core.base.cell`의 타입을 `core.sync`의 대응 타입으로 치환하는 것만으로 단일 스레드 코드를 다중 스레드 코드로 전환할 수 있습니다.

## 원자적 연산 (Atomics) {#atomics}

원시 타입 크기의 원자적 연산은 `core.sync.atomic`의 타입들을 통해 수행합니다:

```verum
mount core.sync.atomic.{
    AtomicInt,     // 64비트 부호 있는 Int
    AtomicU8,      // 8비트 부호 없는 Byte
    AtomicU16,     // 16비트 부호 없는 UInt16
    AtomicU32,     // 32비트 부호 없는 UInt32
    AtomicU64,     // 64비트 부호 없는 UInt64
    AtomicBool,    // Bool
    AtomicPtr,     // 원시 포인터(&unsafe T)
    MemoryOrdering,
};
```

API:

```verum
counter.fetch_add(1, MemoryOrdering.Relaxed);
let _ = counter.compare_exchange(
    old,
    new,
    MemoryOrdering.AcqRel,
    MemoryOrdering.Acquire,
);
flag.store(true, MemoryOrdering.Release);
let v = flag.load(MemoryOrdering.Acquire);
```

메모리 순서(`Relaxed`, `Acquire`, `Release`, `AcqRel`, `SeqCst`)는 C++ 모델을 따릅니다. 어떤 순서가 필요한지 확실하지 않다면 보수적인 선택지인 `SeqCst`를 사용하십시오.

## `Mutex<T>` — 단일 보유자, 다중 소비자 {#mutex-single-holder-multi-consumer}

```verum
mount core.base.memory.Shared;
mount core.sync.Mutex;

let cache = Shared.new(Mutex.new(Map<Text, Int>.new()));

fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.get().lock().unwrap();
    guard.insert(key, value);
}                                           // 가드가 드롭되며 잠금이 해제됨
```

`core.sync.Mutex`는 **동기식 OS futex 기반 잠금**입니다. `lock()`은 잠금을 획득할 수 있을 때까지 호출 스레드를 블로킹하며 `LockResult<MutexGuard<T>>`(`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`)를 반환합니다. 논블로킹 시도를 위해서는 `try_lock()`을 사용하십시오. 임계 영역을 짧게 유지하고 `.await` 지점을 가로질러 `MutexGuard`를 보유하지 마십시오. 비동기 작업 전반에 걸쳐 잠긴 상태로 유지되어야 하는 상태에는 채널 위의 액터(actor)를 사용하십시오([태스크 간 상태 공유](/ko/docs/cookbook/shared-state) 참고).

### 포이즈닝 (Poisoning) {#poisoning}

`Mutex`는 권고용 포이즈닝(poison) 플래그를 지닙니다. `mutex.poison()`을 호출하면 잠금이 오염(poisoned) 상태로 표시되어 `mutex.clear_poison()`이 호출되기 전까지 이후의 `lock()` 및 `try_lock()` 호출이 `.into_inner()`, `.get_ref()`, 또는 `.get_mut()`로 가드를 꺼낼 수 있는 `Result.Err(PoisonError)`를 반환합니다. `MutexGuard.drop`은 패닉 언와인드 시 자동으로 오염 상태로 만들지 않으므로, 패닉이나 연산 중단 전에 일관성이 깨진 상태를 감지한 호출자가 명시적으로 `mutex.poison()`을 호출해야 합니다.

## `RwLock<T>` — 다중 읽기, 단일 쓰기 {#rwlock-many-readers-one-writer}

```verum
mount core.base.memory.Shared;
mount core.sync.RwLock;

type SettingsStore is {
    entries: Shared<RwLock<Map<Text, Text>>>,
};

implement SettingsStore {
    public fn new() -> SettingsStore {
        SettingsStore { entries: Shared.new(RwLock.new(Map.new())) }
    }

    public fn get(&self, key: &Text) -> Maybe<Text> {
        let guard = self.entries.get().read().unwrap();
        guard.get(key.clone())
    }

    public fn set(&self, key: Text, value: Text) {
        let mut guard = self.entries.get().write().unwrap();
        guard.insert(key, value);
    }
}
```

`Mutex.lock()`과 마찬가지로 `RwLock.read()` 및 `RwLock.write()`는 동기식이며 `LockResult<RwLockReadGuard<T>>`와 `LockResult<RwLockWriteGuard<T>>`를 반환합니다. 여러 읽기 가드가 동시에 공존할 수 있는 반면, 쓰기 가드는 배타적입니다. `core.sync.RwLock`은 작성자 우선 공정성(writer-preference fairness)을 사용하여 작성자가 대기 중일 때 새로 들어오는 읽기 요청이 양보하도록 합니다.

## 전체 값 교체 — 읽기 위주 상태 {#swapping-whole-values-read-heavy-state}

:::caution{title="AtomicArc<T>는 존재하지 않습니다"}
`core.sync.atomic`은 `AtomicBool`, `AtomicInt`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64`, `AtomicPtr<T>`와 같은 스칼라 셀과 원시 포인터만 제공합니다. 원자적으로 교체 가능한 공유 포인터는 없으므로, 전체 값에 대한 대기 없는(wait-free) 읽기 경로는 존재하지 않습니다.
:::

라이브러리가 제공하는 수단은 `RwLock<Shared<T>>`입니다. 읽는 쪽은 공유하고 쓰는 쪽은 핸들을 교체하며, 이전 값은 이를 보유한 읽는 쪽의 `Shared<T>`가 남아 있는 동안 계속 유지됩니다.

```verum
mount core.base.memory.Shared;
mount core.sync.RwLock;

let config = RwLock.new(Shared.new(Config.default()));

// 읽기 — 공유되며 저렴하지만 대기 없음(wait-free)은 아님:
{
    let snapshot = config.read().unwrap().clone(); // Config가 아니라 Shared 핸들을 복제
    process(&snapshot);
}

// 쓰기 — 드물게 발생하며 전체 핸들을 교체:
let fresh = load_config();
*config.write().unwrap() = Shared.new(fresh);
```

핵심은 읽기 가드 안에서 `Shared`를 복제한 직후 가드를 즉시 드롭하는 것입니다. 그러면 `process`의 작업은 잠금 밖에서 실행되므로, 느린 읽기 작업이 쓰기 작업을 블로킹하지 않습니다.

## 주의사항 {#pitfalls}

### `RefCell`에서 두 번의 `borrow_mut` 호출 {#two-borrowmut-on-refcell}

```verum
let r = cell.borrow_mut();
let q = cell.borrow_mut();       // 패닉 — 두 번째 가변 대여
```

대여 스코프를 작게 유지하고 다음 `borrow_mut` 전에 반드시 종료(`drop(r);`)하십시오. 또는 중첩된 변경이 아예 발생하지 않도록 구조를 재설계하십시오.

### `.await`를 가로질러 `Mutex` 가드 유지 {#holding-a-mutex-guard-across-await}

```verum
// 금지 — 비동기 중단 지점을 가로질러 동기식 OS 잠금을 점유함
let mut guard = cache.get().lock().unwrap();
let value = fetch_value(&url).await?;
guard.insert(key, value);
```

이는 I/O가 끝날 때까지 다른 모든 호출자를 지연시키며 워커 스레드 교착 상태(deadlock)를 유발할 수 있습니다. 잠금 밖에서 계산하도록 구조를 변경하십시오:

```verum
let value = fetch_value(&url).await?;
cache.get().lock().unwrap().insert(key, value);
```

### 크기가 크거나 `Clone`이 아닌 타입에 `Cell` 사용 {#cell-for-large-or-non-clone-types}

`Cell<T>`는 `T: Clone`을 요구하며, `.get()`은 읽을 때마다 저장된 값을 복제합니다. 큰 구조체나 `Clone`이 아닌 타입의 경우, 읽는 쪽이 복제 없이 제자리에서 `&T`를 대여할 수 있도록 `RefCell<T>`를 사용하는 편이 낫습니다.

### `OnceLock` 초기화 함수의 패닉 vs `Err` 반환 {#oncelock-initialiser-panicking-vs-returning-err}

`OnceLock.get_or_init`에 전달된 클로저가 패닉을 일으키면, 기반 `Once`는 `OnceState.Poisoned`로 전이되고 이후의 `get_or_init` 호출은 `"Once initializer panicked"` 메시지와 함께 패닉을 일으킵니다. `OnceLock.take(&mut self)`를 통한 배타적 접근만이 셀을 미초기화 상태로 재설정할 수 있습니다.

초기화가 복구 가능하게 실패할 수 있어 나중 호출자가 재시도하기를 원한다면 `OnceLock.get_or_try_init(|| ...)`를 사용하고 `Result.Err`를 반환하십시오. 에러를 반환하면 셀이 미초기화 상태로 재설정되어 다음 호출자가 다시 시도할 수 있습니다.

## 관련 문서 {#see-also}

- **[`stdlib/base`](/ko/docs/stdlib/base)** — `Cell`, `RefCell`, `OnceCell`, `LazyCell`.
- **[`stdlib/sync`](/ko/docs/stdlib/sync)** — 스레드 안전 원시 타입.
- **[공유 상태](/ko/docs/cookbook/shared-state)** — 다중 태스크 공유 전략.
- **[공유 소유권](/ko/docs/cookbook/shared-ownership)** — `Shared`, `Weak`, `Heap`.
- **[language/memory-model](/ko/docs/language/memory-model)** — 내부 가변성이 예외를 두는 소유권 기반 모델.
