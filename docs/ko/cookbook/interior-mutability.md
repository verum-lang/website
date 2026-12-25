---
title: 내부 가변성
description: "불변 참조를 통한 변경 — Cell, RefCell, OnceCell, LazyCell, Atomics, Mutex, RwLock, OnceLock."
locale: "ko"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "ce4c5acc7319096a"
slug: "/ko/docs/cookbook/interior-mutability"
---

# 내부 가변성 {#interior-mutability}

캐시, 지연 초기화, 참조 카운팅, 메모이제이션, 그리고 간헐적인 가변 공유 상태처럼 `&T`를 통해 값을 변경해야 할 때가 있습니다. Verum은 모든 시나리오에 맞는 셀(cell) 타입을 제공합니다.

기본 원칙은 **일반 소유권을 우선 사용하고, 불가능할 때만 셀을 사용하는 것**입니다. 내부 가변성은 일반적인 불변성 규칙에서 명시적으로 벗어나는 선택지이며, 이러한 예외를 사용할 때마다 인지적 비용과 런타임 비용이 추가됩니다.

## 선택 기준표 {#decision-matrix}

| 셀 | 동기화(Sync) 지원 | 사용 시기 |
|---|---|---|
| `Cell<T>` | 아니오 | `T: Copy`, 단일 스레드, 단순 값 교체용. |
| `RefCell<T>` | 아니오 | 단일 스레드, 런타임 대여 검사. |
| `OnceCell<T>` | 아니오 | 단일 스레드, **단 한 번만 쓰기**. |
| `LazyCell<T>` | 아니오 | 단일 스레드, 첫 접근 시 초기화. |
| `AtomicU64`, … | 예 | 다중 스레드, 원시 타입. |
| `Mutex<T>` | 예 | 다중 스레드, 임의의 `T: Send`; 한 번에 하나의 작성자. |
| `RwLock<T>` | 예 | 다중 스레드, 읽기 위주 워크로드. |
| `OnceLock<T>` | 예 | 다중 스레드, 단 한 번만 쓰기. |
| `AtomicArc<T>` | 예 | 다중 스레드, 전체 값을 원자적으로 교체. |

## `Cell<T>` — 복사 교체 {#cell-copy-swap}

```verum
type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

`inc(&self)`가 `&mut`가 아니라 공유 참조를 받는 점에 주목하십시오. 셀 자체가 가변성 예외를 허용하므로 `Cell`의 `set` / `get`은 `&self`를 통해 동작합니다.

`.get()`을 사용하려면 **`T`가 `Copy`를 구현해야 합니다**. `Clone` 타입의 경우에는 `.take()`(셀의 값을 `Default.default()`로 교체함)로 꺼낸 뒤 다시 복원하는 방식을 사용합니다.

```verum
let v: Text = cell.take();               // 값을 이동해 꺼내고 ""를 남김
process(&v);
cell.set(v);                              // 복원
```

## `RefCell<T>` — 런타임 대여 검사 {#refcell-runtime-borrow-check}

```verum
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
let r = cell.borrow_mut();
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
static LOG_LEVEL: OnceCell<LogLevel> = OnceCell.new();

fn log_level() -> LogLevel {
    *LOG_LEVEL.get_or_init(|| {
        env.var("LOG_LEVEL")
            .and_then(|s| LogLevel.parse(&s).ok())
            .unwrap_or(LogLevel.Info)
    })
}
```

`.get_or_init(|| ...)`는 멱등적(idempotent)입니다. 초기화 함수는 최대 한 번만 실행되며 결과는 캐시됩니다.

### `.set()` vs `.get_or_init()` {#set-vs-getorinit}

- `.set(v)` — 초기화되지 않은 경우 값을 설정하고, 이미 초기화된 경우 `Err(v)`를 반환합니다.
- `.get_or_init(|| compute())` — 필요 시 초기화하고 `&T`를 반환합니다.
- `.get_or_try_init(|| compute_result())` — 동일하게 동작하지만 `Result<T, E>`를 사용합니다.

## `LazyCell<T>` — 지연 + 캐시 {#lazycell-lazy-cached}

```verum
type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }
    public fn get(&self) -> &Data { self.data.force() }
}
```

`OnceCell.get_or_init`와 비슷하지만 초기화 함수가 셀 내부에 미리 들어 있습니다. 끝내 사용하지 않을 수도 있는 비용이 큰 계산에 적합합니다.

## 스레드 안전 대안 (`core.sync`) {#thread-safe-equivalents-core-sync}

```verum
// 단일 스레드 Cell<u64>   →   다중 스레드 AtomicU64
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// 단일 스레드 RefCell<T>  →   다중 스레드 Mutex<T>
let state = Shared.new(Mutex.new(State.default()));

// 단일 스레드 OnceCell<T> →   다중 스레드 OnceLock<T>
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg = CONFIG.get_or_init(|| load_config());

// 읽기 위주 공유 상태      →   RwLock<T>
let cache = Shared.new(RwLock.new(Map.new()));
```

API 형태는 의도적으로 서로 대칭을 이룹니다. 따라서 단일 스레드 코드에서 타입만 치환하고 (필요할 때 `await`를 추가하면) 다중 스레드 코드로 전환할 수 있습니다.

## 원자적 연산 (Atomics) {#atomics}

원시 타입 크기의 원자적 연산은 `core.sync.atomic`의 `AtomicT` 타입을 통해 수행합니다:

```verum
type AtomicInt32  is core.sync.atomic.AtomicI32;
type AtomicInt64  is core.sync.atomic.AtomicI64;
type AtomicU64    is core.sync.atomic.AtomicU64;
type AtomicBool   is core.sync.atomic.AtomicBool;
type AtomicUsize  is core.sync.atomic.AtomicUsize;
```

API:

```verum
counter.fetch_add(1, MemoryOrdering.Relaxed);
counter.compare_exchange(old, new, MemoryOrdering.AcqRel, MemoryOrdering.Acquire);
flag.store(true, MemoryOrdering.Release);
let v = flag.load(MemoryOrdering.Acquire);
```

메모리 순서(`Relaxed`, `Acquire`, `Release`, `AcqRel`, `SeqCst`)는 C++ 모델을 따릅니다. 어떤 순서가 필요한지 확실하지 않다면 보수적인 선택지인 `SeqCst`를 사용하십시오.

## `Mutex<T>` — 단일 작성자, 다중 소비자 {#mutex-single-writer-multi-consumer}

```verum
let cache = Shared.new(Mutex.new(Map.new()));

async fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.lock().await;
    guard.insert(key, value);
}                                           // 가드가 드롭되며 잠금이 해제됨
```

Verum에서는 **뮤텍스가 기본적으로 비동기(async)입니다**. 경합 중인 잠금을 획득할 때 OS 스레드를 블로킹하지 않고 현재 태스크를 일시 중단합니다. `.lock_blocking()`은 비동기 컨텍스트가 아닌 코드 내부에서만 사용하십시오(그마저도 신중히 검토해야 합니다).

### 포이즈닝 (Poisoning) {#poisoning}

태스크가 `Mutex`를 보유한 상태에서 패닉이 발생하면 해당 뮤텍스는 **오염(poisoned)** 상태가 됩니다. 이후의 `lock()` 호출은 여전히 접근 가능하지만 일관성이 깨졌을 수 있는 내부 값을 담은 `Err(PoisonError)`를 반환합니다. 복구 여부는 사용자가 결정합니다.

## `RwLock<T>` — 다중 읽기, 단일 쓰기 {#rwlock-many-readers-one-writer}

```verum
context Settings {
    fn read() -> Shared<RwLock<SettingsData>>;
    fn write() -> Shared<RwLock<SettingsData>>;
}

async fn read_setting(key: &Text) -> Maybe<Value>
    using [Settings]
{
    Settings.read().await.get(key).cloned()
}

async fn write_setting(key: Text, value: Value)
    using [Settings]
{
    Settings.write().await.set(key, value);
}
```

구체적인 값은 `using` 절이 아니라 컨텍스트가 제공되는 지점에서 공급됩니다(`provide Settings = Shared.new(RwLock.new(...));`). `using` 절은 컨텍스트의 이름(선택적으로 `as` 별칭 포함)을 지정할 뿐, 타입을 바인딩하지는 않습니다.

`read()`는 읽기 전용 가드를 반환하며 여러 개가 동시에 공존할 수 있습니다. `write()`는 배타적 가드를 반환합니다. 기본 스케줄링 정책에 의해 작성자 기아(writer starvation)가 방지됩니다.

## 전체 값 교체 — 읽기 위주 상태 {#swapping-whole-values-read-heavy-state}

:::caution{title="`AtomicArc<T>`는 존재하지 않습니다"}
`core/sync/atomic.vr`에는 `AtomicBool`, `AtomicInt`, `AtomicU8` … `AtomicU64`, `AtomicPtr<T>`와 같은 스칼라 셀과 원시 포인터만 있습니다. 원자적으로 교체 가능한 공유 포인터는 없으므로, 전체 값에 대한 대기 없는(wait-free) 읽기 경로는 존재하지 않습니다.
:::

라이브러리가 제공하는 수단은 `RwLock<Shared<T>>`입니다. 읽는 쪽은 공유하고 쓰는 쪽은 핸들을 교체하며, 이전 값은 이를 보유한 `Shared<_>`가 남아 있는 동안 계속 유지됩니다.

```verum
let config = RwLock.new(Shared.new(Config.default()));

// 읽기 — 공유되며 저렴하지만 대기 없음(wait-free)은 아님:
{
    let snapshot = config.read().clone();     // Config가 아니라 핸들을 복제
    process(&snapshot);
}

// 쓰기 — 드물게 발생하며 전체 핸들을 교체:
let fresh = Config.new();          // 이 페이지 위쪽에서 선언한 생성자
*config.write() = Shared.new(fresh);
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
let guard = cache.lock().await;
let resp = Http.get(&url).await?;     // I/O 동안 MUTEX를 점유함
guard.insert(key, resp);
```

이렇게 하면 HTTP 요청이 끝날 때까지 다른 모든 호출자가 멈추게 됩니다. 잠금 밖에서 계산하도록 구조를 변경하십시오:

```verum
let resp = Http.get(&url).await?;
cache.lock().await.insert(key, resp);
```

### `Copy`도 `Clone`도 아닌 타입에 `Cell` 사용 {#cell-for-non-copy-non-clone-types}

`Large: !Copy`인 `Cell<Large>`는 `.take() + restore` 패턴을 강제하므로 번거롭습니다. 이러한 타입에는 `RefCell`을 사용하는 편이 낫습니다.

### `OnceLock` 초기화 함수의 패닉 {#oncelock-initialiser-panicking}

`OnceLock.get_or_init`에 전달된 초기화 함수가 패닉을 일으키면 셀은 **초기화되지 않은 상태로 남아** 다음 호출 시 다시 시도합니다. "영구 실패"로 처리하고 싶다면 `OnceLock.get_or_try_init(|| ...)`를 사용하고 `Err`를 처리하십시오.

## 관련 문서 {#see-also}

- **[`stdlib/base`](/ko/docs/stdlib/base)** — `Cell`, `RefCell`, `OnceCell`, `LazyCell`.
- **[`stdlib/sync`](/ko/docs/stdlib/sync)** — 스레드 안전 원시 타입.
- **[공유 상태](/ko/docs/cookbook/shared-state)** — 다중 태스크 공유 전략.
- **[공유 소유권](/ko/docs/cookbook/shared-ownership)** — `Shared`, `Rc`, `Weak`.
- **[language/memory-model](/ko/docs/language/memory-model)** — 내부 가변성이 예외를 두는 소유권 기반 모델.
