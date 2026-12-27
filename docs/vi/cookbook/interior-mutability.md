---
title: "Tính khả biến nội tại"
description: "Thay đổi giá trị qua tham chiếu bất biến — Cell, RefCell, OnceCell, LazyCell, Atomics, Mutex, RwLock, OnceLock."
locale: "vi"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "9e990ef99d57eeb6"
slug: "/vi/docs/cookbook/interior-mutability"
---

# Tính khả biến nội tại {#interior-mutability}

Đôi khi bạn cần thay đổi dữ liệu thông qua một `&T` — bộ nhớ đệm,
khởi tạo lười biếng, đếm tham chiếu, ghi nhớ kết quả (memoisation),
và trạng thái chia sẻ có thể thay đổi không thường xuyên. Verum cung cấp
một kiểu cell cho mọi kịch bản.

Nguyên tắc chung: **ưu tiên quyền sở hữu thông thường; chỉ dùng cell khi bạn
không thể làm khác**. Tính khả biến nội tại là một cơ chế chủ động thoát khỏi
các quy tắc bất biến thông thường, và mỗi lần thoát như vậy đều làm tăng chi phí
nhận thức lẫn chi phí thời gian chạy.

## Bắt đầu nhanh {#quick-start}

Thay đổi trạng thái chia sẻ thông qua `&self` bằng cách kết hợp `AtomicInt` cho
bộ đếm không khóa, `Mutex<T>` cho các cập nhật có bảo vệ, và `OnceLock<T>` cho
cấu hình ghi một lần:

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

## Ma trận quyết định {#decision-matrix}

| Cell              | Sync? | Khi nào nên dùng                                                  |
|-------------------|-------|-------------------------------------------------------------------|
| `Cell<T>`         | Không | `T: Clone`, đơn luồng, thay thế giá trị.                          |
| `RefCell<T>`      | Không | Đơn luồng, kiểm tra mượn tại thời điểm chạy.                      |
| `OnceCell<T>`     | Không | Đơn luồng, **ghi một lần**.                                       |
| `LazyCell<T>`     | Không | Đơn luồng, khởi tạo ở lần truy cập đầu tiên.                      |
| `AtomicInt`, `AtomicU64`, … | Có | Đa luồng, kiểu vô hướng nguyên thủy hoặc con trỏ thô.     |
| `Mutex<T>`        | Có    | Đa luồng, mọi `T: Send`; mỗi lần chỉ một bên nắm giữ.             |
| `RwLock<T>`       | Có    | Đa luồng, chủ yếu là đọc.                                         |
| `OnceLock<T>`     | Có    | Đa luồng, ghi một lần.                                            |

## `Cell<T>` — thay thế giá trị {#cell-value-replacement}

```verum
mount core.base.cell.Cell;

type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

Lưu ý `inc(&self)` — nhận tham chiếu chia sẻ chứ không phải `&mut`. Các phương thức
`get`, `set`, `replace`, `update`, và `swap` của `Cell` hoạt động qua `&self`
vì bản thân cell là cơ chế ngoại lệ.

**`T` phải triển khai `Clone`** cho các phép toán của `Cell<T>` (`.get()`
trả về một giá trị đã nhân bản). Khi bạn muốn di chuyển một giá trị `Default`
ra ngoài và biến đổi nó mà không nhân bản, hãy dùng `.take()` (thay thế giá trị
của cell bằng `T.default()`) rồi khôi phục bằng `.set()`:

```verum
let mut v: Text = cell.take();            // di chuyển ra ngoài, để lại ""
process(&mut v);
cell.set(v);                              // khôi phục lại
```

## `RefCell<T>` — kiểm tra mượn tại thời điểm chạy {#refcell-runtime-borrow-check}

```verum
mount core.base.cell.RefCell;

type Notes is { entries: RefCell<List<Text>> };

implement Notes {
    public fn new() -> Notes { Notes { entries: RefCell.new(List.new()) } }

    public fn add(&self, note: Text) {
        self.entries.borrow_mut().push(note);     // panic khi có mượn đồng thời
    }
    public fn count(&self) -> Int {
        self.entries.borrow().len()
    }
    public fn snapshot(&self) -> List<Text> {
        self.entries.borrow().clone()
    }
}
```

`RefCell` thực thi quy tắc **một `borrow_mut` hoặc nhiều `borrow`** tại thời điểm chạy.
Vi phạm sẽ gây panic. Hãy giữ phạm vi mượn thật nhỏ; hủy tường minh nếu
cần thiết:

```verum
let mut r = cell.borrow_mut();
// ... cập nhật r ...
drop(r);
// ... lần mượn tiếp theo giờ đã hợp lệ ...
```

Các lựa chọn thay thế không gây panic:

```verum
match notes.entries.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(note); }
    Result.Err(_)    => log("contended"),
}
```

## `OnceCell<T>` — khởi tạo một lần {#oncecell-initialise-once}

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

`.get_or_init(|| ...)` có tính lũy đẳng — hàm khởi tạo chạy tối đa một lần,
kết quả được lưu đệm, và phương thức trả về `T` theo giá trị (đòi hỏi
`T: Clone`). Hãy dùng `OnceLock<T>` (`core.sync.once`) cho biến toàn cục
an toàn đa luồng hoặc khởi tạo có thể thất bại.

### Các phép toán của `OnceCell` {#oncecell-operations}

- `.set(v)` — gán nếu chưa khởi tạo; trả về `Result.Ok(())`, hoặc
  `Result.Err(v)` nếu đã được thiết lập trước đó.
- `.get()` — trả về `Maybe<T>` (nhân bản khi đã khởi tạo; `T: Clone`).
- `.get_or_init(|| compute())` — khởi tạo nếu trống và trả về `T`
  theo giá trị (`T: Clone`).
- `.take()` — trích xuất `Maybe<T>` và đặt lại cell về trạng thái trống (`T: Clone`).

`OnceCell` không cung cấp `get_or_try_init`. Khi việc khởi tạo có thể
thất bại và bạn cần `Result<&T, E>`, hãy dùng `core.sync.once.OnceLock.get_or_try_init`.

## `LazyCell<T>` — lười biếng + lưu đệm {#lazycell-lazy-cached}

```verum
mount core.base.cell.LazyCell;

type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }

    // Nhân bản theo giá trị (đòi hỏi Data: Clone):
    public fn get(&self) -> Data { self.data.force() }

    // Mượn theo tham chiếu qua Deref (không đòi hỏi Clone):
    public fn as_ref(&self) -> &Data { &*self.data }
}
```

Tương tự `OnceCell.get_or_init`, nhưng hàm khởi tạo được gắn sẵn vào bên trong
cell. `force()` trả về `T` theo giá trị (`T: Clone`); giải tham chiếu
(`*cell` / `&*cell`) ép đánh giá ở lần truy cập đầu tiên và mượn `&T`
tại chỗ mà không đòi hỏi `Clone`.

## Các kiểu tương đương an toàn đa luồng (`core.sync`) {#thread-safe-equivalents-core-sync}

```verum
mount core.base.memory.Shared;
mount core.sync.{AtomicU64, MemoryOrdering, Mutex, RwLock};
mount core.sync.once.OnceLock;

// Cell<UInt64> đơn luồng   →  AtomicU64 đa luồng
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// RefCell<T> đơn luồng     →  Mutex<T> đa luồng
let state = Shared.new(Mutex.new(State.default()));

// OnceCell<T> đơn luồng    →  OnceLock<T> đa luồng
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg: &Config = CONFIG.get_or_init(|| load_config());

// Trạng thái chia sẻ đọc nhiều → RwLock<T>
let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));
```

Hình dạng API phản chiếu lẫn nhau một cách có chủ đích — mã nguồn chuyển từ
đơn luồng sang đa luồng bằng cách thay thế các kiểu trong `core.base.cell`
bằng các kiểu tương ứng trong `core.sync`.

## Các kiểu nguyên tử (Atomics) {#atomics}

Các phép toán nguyên tử kích thước nguyên thủy đi qua các kiểu trong
`core.sync.atomic`:

```verum
mount core.sync.atomic.{
    AtomicInt,     // Int có dấu 64-bit
    AtomicU8,      // Byte không dấu 8-bit
    AtomicU16,     // UInt16 không dấu 16-bit
    AtomicU32,     // UInt32 không dấu 32-bit
    AtomicU64,     // UInt64 không dấu 64-bit
    AtomicBool,    // Bool
    AtomicPtr,     // con trỏ thô (&unsafe T)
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

Các thứ tự bộ nhớ — `Relaxed`, `Acquire`, `Release`, `AcqRel`,
`SeqCst` — tuân theo mô hình C++. Hãy dùng `SeqCst` nếu bạn không biết mình
cần thứ tự nào; đó là lựa chọn bảo thủ.

## `Mutex<T>` — một bên nắm giữ, nhiều bên tiêu thụ {#mutex-single-holder-multi-consumer}

```verum
mount core.base.memory.Shared;
mount core.sync.Mutex;

let cache = Shared.new(Mutex.new(Map<Text, Int>.new()));

fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.get().lock().unwrap();
    guard.insert(key, value);
}                                           // guard bị hủy, khóa được giải phóng
```

`core.sync.Mutex` là một **khóa đồng bộ dựa trên futex của hệ điều hành**. `lock()`
chặn luồng đang gọi cho tới khi khóa khả dụng và trả về
`LockResult<MutexGuard<T>>` (`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`).
Dùng `try_lock()` khi muốn thử không chặn. Hãy giữ đoạn găng thật ngắn và không bao giờ
giữ `MutexGuard` xuyên qua điểm `.await`; với trạng thái cần khóa xuyên qua công việc
bất đồng bộ, hãy dùng mô hình actor qua kênh (xem [Chia sẻ trạng thái giữa các tác vụ](/vi/docs/cookbook/shared-state)).

### Nhiễm độc (Poisoning) {#poisoning}

`Mutex` mang một cờ nhiễm độc mang tính thông báo. Gọi `mutex.poison()`
đánh dấu khóa là bị nhiễm độc để các lần gọi `lock()` và `try_lock()` tiếp theo
trả về `Result.Err(PoisonError)` (mang theo guard qua `.into_inner()`, `.get_ref()`,
hoặc `.get_mut()`) cho tới khi `mutex.clear_poison()` được gọi. `MutexGuard.drop`
không tự động nhiễm độc khi tháo ngăn xếp (panic unwind); bên gọi phát hiện trạng
thái bất nhất trước khi hoảng loạn hoặc hủy bỏ thao tác nên gọi `mutex.poison()`
một cách tường minh.

## `RwLock<T>` — nhiều bên đọc, một bên ghi {#rwlock-many-readers-one-writer}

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

Giống như `Mutex.lock()`, `RwLock.read()` và `RwLock.write()` là đồng bộ và
trả về `LockResult<RwLockReadGuard<T>>` cùng `LockResult<RwLockWriteGuard<T>>`.
Nhiều guard đọc có thể cùng tồn tại, trong khi guard ghi là độc quyền.
`core.sync.RwLock` dùng cơ chế công bằng ưu tiên bên ghi để các bên đọc mới đến
nhường đường khi đang có bên ghi xếp hàng.

## Hoán đổi toàn bộ giá trị — trạng thái đọc nhiều {#swapping-whole-values-read-heavy-state}

:::caution{title="AtomicArc<T> không tồn tại"}
`core.sync.atomic` cung cấp `AtomicBool`, `AtomicInt`, `AtomicU8`,
`AtomicU16`, `AtomicU32`, `AtomicU64`, và `AtomicPtr<T>` — các ô vô hướng
và một con trỏ thô. Không có con trỏ chia sẻ có thể hoán đổi nguyên tử, nên
không có đường đọc không chờ (wait-free) cho toàn bộ một giá trị.
:::

Thứ mà thư viện cung cấp cho bạn là `RwLock<Shared<T>>`: các bên đọc chia sẻ
với nhau, bên ghi thay thế handle, và giá trị cũ vẫn sống chừng nào còn bất kỳ
bên đọc nào giữ `Shared<T>` của nó.

```verum
mount core.base.memory.Shared;
mount core.sync.RwLock;

let config = RwLock.new(Shared.new(Config.default()));

// Bên đọc — chia sẻ và nhẹ, dù không phải wait-free:
{
    let snapshot = config.read().unwrap().clone(); // nhân bản handle Shared, không nhân bản Config
    process(&snapshot);
}

// Bên ghi — hiếm khi xảy ra, thay thế toàn bộ handle:
let fresh = load_config();
*config.write().unwrap() = Shared.new(fresh);
```

Việc nhân bản `Shared` bên trong guard đọc và hủy guard ngay lập tức là điểm
mấu chốt: công việc trong `process` sau đó chạy bên ngoài khóa, nhờ vậy một bên
đọc chậm không làm tắc nghẽn bên ghi.

## Các cạm bẫy {#pitfalls}

### Hai lần `borrow_mut` trên `RefCell` {#two-borrowmut-on-refcell}

```verum
let r = cell.borrow_mut();
let q = cell.borrow_mut();       // PANIC — lần mượn khả biến thứ hai
```

Hãy giữ phạm vi mượn thật nhỏ; kết thúc chúng (`drop(r);`) trước lần
`borrow_mut` tiếp theo. Hoặc tái cấu trúc để tránh hoàn toàn việc thay đổi lồng nhau.

### Giữ guard của `Mutex` qua điểm `.await` {#holding-a-mutex-guard-across-await}

```verum
// KHÔNG LÀM VẬY — giữ một khóa OS đồng bộ xuyên qua điểm tạm dừng bất đồng bộ
let mut guard = cache.get().lock().unwrap();
let value = fetch_value(&url).await?;
guard.insert(key, value);
```

Điều này làm đình trệ mọi bên gọi khác cho tới khi I/O hoàn tất và có thể gây
deadlock luồng worker. Hãy tái cấu trúc để tính toán bên ngoài khóa:

```verum
let value = fetch_value(&url).await?;
cache.get().lock().unwrap().insert(key, value);
```

### `Cell` cho các kiểu lớn hoặc không triển khai `Clone` {#cell-for-large-or-non-clone-types}

`Cell<T>` đòi hỏi `T: Clone`, và `.get()` nhân bản giá trị lưu trữ ở mỗi lần
đọc. Đối với các cấu trúc lớn hoặc kiểu không `Clone`, hãy ưu tiên `RefCell<T>`
để bên đọc có thể mượn `&T` tại chỗ mà không cần nhân bản.

### Hàm khởi tạo `OnceLock` bị panic so với trả về `Err` {#oncelock-initialiser-panicking-vs-returning-err}

Nếu bao đóng truyền cho `OnceLock.get_or_init` bị panic, `Once` bên dưới chuyển
sang trạng thái `OnceState.Poisoned` và các lần gọi `get_or_init` sau đó sẽ
panic với `"Once initializer panicked"`. Chỉ quyền truy cập độc quyền thông qua
`OnceLock.take(&mut self)` mới đặt lại được cell về trạng thái chưa khởi tạo.

Nếu việc khởi tạo có thể thất bại có thể khôi phục được và bạn muốn các bên gọi
sau thử lại, hãy dùng `OnceLock.get_or_try_init(|| ...)` và trả về `Result.Err`:
việc trả về lỗi sẽ đặt lại cell về chưa khởi tạo để một bên gọi tiếp theo có thể
thử lại.

## Xem thêm {#see-also}

- **[`stdlib/base`](/vi/docs/stdlib/base)** — `Cell`, `RefCell`,
  `OnceCell`, `LazyCell`.
- **[`stdlib/sync`](/vi/docs/stdlib/sync)** — các thành phần nguyên thủy an toàn đa luồng.
- **[Trạng thái chia sẻ](/vi/docs/cookbook/shared-state)** — các chiến lược
  chia sẻ giữa nhiều tác vụ.
- **[Quyền sở hữu chia sẻ](/vi/docs/cookbook/shared-ownership)** — `Shared`,
  `Weak`, `Heap`.
- **[language/memory-model](/vi/docs/language/memory-model)** — nền tảng
  quyền sở hữu mà tính khả biến nội tại chủ động thoát ra.
