---
title: "Tính khả biến nội tại"
description: "Thay đổi giá trị qua tham chiếu bất biến — Cell, RefCell, OnceCell, LazyCell, Atomics, Mutex, RwLock, OnceLock."
locale: "vi"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "ce4c5acc7319096a"
slug: "/vi/docs/cookbook/interior-mutability"
---

# Tính khả biến nội tại {#interior-mutability}

Đôi khi bạn cần thay đổi dữ liệu thông qua một `&T` — chẳng hạn cho bộ nhớ đệm,
khởi tạo lười biếng (lazy initialisation), đếm tham chiếu, ghi nhớ kết quả (memoisation),
và trạng thái chia sẻ có thể thay đổi không thường xuyên. Verum cung cấp sẵn một kiểu cell cho mọi kịch bản.

Nguyên tắc chung: **ưu tiên quyền sở hữu thông thường; chỉ dùng cell khi bạn
không thể làm khác**. Tính khả biến nội tại là một cơ chế chủ động thoát khỏi các quy tắc
bất biến thông thường, và mỗi lần thoát như vậy đều làm tăng chi phí nhận thức lẫn chi phí thời gian chạy.

## Ma trận quyết định {#decision-matrix}

| Cell              | Đồng bộ đa luồng (Sync)? | Khi nào nên dùng                                       |
|-------------------|--------------------------|--------------------------------------------------------|
| `Cell<T>`         | Không                    | `T: Copy`, đơn luồng, chỉ hoán đổi giá trị.            |
| `RefCell<T>`      | Không                    | Đơn luồng, kiểm tra mượn tại thời điểm chạy.           |
| `OnceCell<T>`     | Không                    | Đơn luồng, **ghi một lần**.                            |
| `LazyCell<T>`     | Không                    | Đơn luồng, khởi tạo ở lần truy cập đầu tiên.           |
| `AtomicU64`, …    | Có                       | Đa luồng, kiểu nguyên thủy.                            |
| `Mutex<T>`        | Có                       | Đa luồng, mọi `T: Send`; mỗi lần chỉ một bên ghi.      |
| `RwLock<T>`       | Có                       | Đa luồng, chủ yếu là đọc.                              |
| `OnceLock<T>`     | Có                       | Đa luồng, ghi một lần.                                 |
| `AtomicArc<T>`    | Có                       | Đa luồng, hoán đổi nguyên khối giá trị một cách nguyên tử. |

## `Cell<T>` — hoán đổi theo bản sao {#cell-copy-swap}

```verum
type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

Lưu ý `inc(&self)` — nhận tham chiếu chia sẻ chứ không phải `&mut`. Các phương thức
`set` / `get` của `Cell` hoạt động qua `&self` vì bản thân cell là cơ chế ngoại lệ.

**`T` phải triển khai `Copy`** để dùng `.get()`. Với `Clone`, hãy dùng `.take()`
(thay thế giá trị trong cell bằng `Default.default()`) + khôi phục lại.

```verum
let v: Text = cell.take();               // di chuyển ra ngoài, để lại ""
process(&v);
cell.set(v);                              // khôi phục lại
```

## `RefCell<T>` — kiểm tra mượn tại thời điểm chạy {#refcell-runtime-borrow-check}

```verum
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
Vi phạm sẽ gây panic. Hãy giữ phạm vi mượn thật nhỏ; hủy (drop) tường minh nếu
cần thiết:

```verum
let r = cell.borrow_mut();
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
static LOG_LEVEL: OnceCell<LogLevel> = OnceCell.new();

fn log_level() -> LogLevel {
    *LOG_LEVEL.get_or_init(|| {
        env.var("LOG_LEVEL")
            .and_then(|s| LogLevel.parse(&s).ok())
            .unwrap_or(LogLevel.Info)
    })
}
```

`.get_or_init(|| ...)` có tính lũy đẳng — hàm khởi tạo chạy tối đa một lần,
và kết quả được lưu vào bộ nhớ đệm.

### `.set()` so với `.get_or_init()` {#set-vs-getorinit}

- `.set(v)` — gán nếu chưa được khởi tạo; trả về `Err(v)` nếu ngược lại.
- `.get_or_init(|| compute())` — khởi tạo nếu cần, trả về `&T`.
- `.get_or_try_init(|| compute_result())` — tương tự, nhưng với `Result<T, E>`.

## `LazyCell<T>` — lười biếng + lưu đệm {#lazycell-lazy-cached}

```verum
type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }
    public fn get(&self) -> &Data { self.data.force() }
}
```

Tương tự như `OnceCell.get_or_init`, nhưng hàm khởi tạo được gắn sẵn vào bên trong
cell. Phù hợp cho các phép tính tốn kém mà có thể bạn sẽ không bao giờ cần tới.

## Các kiểu tương đương an toàn đa luồng (`core.sync`) {#thread-safe-equivalents-core-sync}

```verum
// Cell<u64> đơn luồng   →   AtomicU64 đa luồng
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// RefCell<T> đơn luồng  →   Mutex<T> đa luồng
let state = Shared.new(Mutex.new(State.default()));

// OnceCell<T> đơn luồng →   OnceLock<T> đa luồng
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg = CONFIG.get_or_init(|| load_config());

// Trạng thái chia sẻ đọc nhiều → RwLock<T>
let cache = Shared.new(RwLock.new(Map.new()));
```

Hình dạng API phản chiếu lẫn nhau một cách có chủ đích — mã nguồn chuyển từ
đơn luồng sang đa luồng chỉ bằng cách thay thế kiểu và
(thỉnh thoảng) thêm `await`.

## Các kiểu nguyên tử (Atomics) {#atomics}

Các phép toán nguyên tử kích thước nguyên thủy đi qua các kiểu `AtomicT` trong
`core.sync.atomic`:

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

Các thứ tự bộ nhớ (`MemoryOrdering`) — `Relaxed`, `Acquire`, `Release`, `AcqRel`,
`SeqCst` — tuân theo mô hình C++. Hãy dùng `SeqCst` nếu bạn không biết mình
cần thứ tự nào; đó là lựa chọn bảo thủ và an toàn nhất.

## `Mutex<T>` — một bên ghi, nhiều bên tiêu thụ {#mutex-single-writer-multi-consumer}

```verum
let cache = Shared.new(Mutex.new(Map.new()));

async fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.lock().await;
    guard.insert(key, value);
}                                           // guard bị hủy, khóa được giải phóng
```

Trong Verum, **mutex mặc định là bất đồng bộ** — việc giành một khóa đang có tranh chấp
sẽ tạm dừng tác vụ hiện tại thay vì chặn luồng hệ điều hành.
Chỉ dùng `.lock_blocking()` bên trong mã không bất đồng bộ (và hãy cân nhắc kỹ).

### Nhiễm độc (Poisoning) {#poisoning}

Nếu một tác vụ bị panic trong khi đang giữ `Mutex`, mutex đó sẽ bị **nhiễm độc** (poisoned).
Các lần gọi `lock()` tiếp theo sẽ trả về `Err(PoisonError)` mang theo giá trị
bên trong vẫn có thể truy cập được (nhưng có thể đã bị hỏng). Bạn tự quyết định
xem có khôi phục hay không.

## `RwLock<T>` — nhiều bên đọc, một bên ghi {#rwlock-many-readers-one-writer}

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

Giá trị cụ thể được truyền tại nơi ngữ cảnh được cung cấp, chứ không phải trong
mệnh đề `using` — `provide Settings = Shared.new(RwLock.new(...));`. Một mệnh đề
`using` chỉ nêu tên các ngữ cảnh (tùy chọn đặt bí danh bằng `as`); nó không
ràng buộc kiểu của chúng.

`read()` trả về một guard chỉ đọc; nhiều guard đọc có thể cùng tồn tại. `write()`
trả về một guard độc quyền. Tình trạng đói tài nguyên của bên ghi (writer starvation) được ngăn chặn bởi
chính sách lập lịch mặc định.

## Hoán đổi toàn bộ giá trị — trạng thái đọc nhiều {#swapping-whole-values-read-heavy-state}

:::caution{title="`AtomicArc<T>` không tồn tại"}
`core/sync/atomic.vr` có `AtomicBool`, `AtomicInt`, `AtomicU8` …
`AtomicU64` và `AtomicPtr<T>` — tức là các ô vô hướng và một con trỏ thô. Không có
con trỏ chia sẻ có thể hoán đổi nguyên tử, vì vậy không có đường đọc không chờ (wait-free)
cho toàn bộ một giá trị.
:::

Thứ mà thư viện cung cấp cho bạn là `RwLock<Shared<T>>`: các bên đọc chia sẻ với nhau, bên
ghi thay thế handle, và giá trị cũ vẫn sống chừng nào còn bất kỳ
bên đọc nào giữ `Shared<_>` của nó.

```verum
let config = RwLock.new(Shared.new(Config.default()));

// Bên đọc — chia sẻ và nhẹ, nhưng không phải wait-free:
{
    let snapshot = config.read().clone();     // nhân bản handle, không nhân bản Config
    process(&snapshot);
}

// Bên ghi — hiếm khi xảy ra, thay thế toàn bộ handle:
let fresh = Config.new();          // hàm tạo được khai báo ở phía trên trang này
*config.write() = Shared.new(fresh);
```

Việc nhân bản `Shared` bên trong guard đọc và hủy guard ngay lập tức
là điểm mấu chốt: công việc trong `process` sau đó chạy bên ngoài khóa,
nhờ vậy một bên đọc chậm sẽ không chặn bên ghi.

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
let guard = cache.lock().await;
let resp = Http.get(&url).await?;     // GIỮ MUTEX xuyên suốt quá trình IO
guard.insert(key, resp);
```

Điều này làm đình trệ mọi bên gọi khác cho đến khi HTTP hoàn tất. Hãy tái cấu trúc
để tính toán bên ngoài khóa:

```verum
let resp = Http.get(&url).await?;
cache.lock().await.insert(key, resp);
```

### `Cell` cho các kiểu không `Copy` và không `Clone` {#cell-for-non-copy-non-clone-types}

`Cell<Large>` trong đó `Large: !Copy` buộc phải dùng `.take() + restore` — rất
gượng gạo. Hãy ưu tiên dùng `RefCell` cho các kiểu như vậy.

### Hàm khởi tạo `OnceLock` bị panic {#oncelock-initialiser-panicking}

Nếu hàm khởi tạo truyền cho `OnceLock.get_or_init` bị panic, cell
**vẫn giữ nguyên trạng thái chưa khởi tạo** — lần gọi tiếp theo sẽ thử lại. Nếu bạn muốn
trạng thái "thất bại vĩnh viễn", hãy dùng `OnceLock.get_or_try_init(|| ...)` và
xử lý `Err`.

## Xem thêm {#see-also}

- **[`stdlib/base`](/vi/docs/stdlib/base)** — `Cell`, `RefCell`,
  `OnceCell`, `LazyCell`.
- **[`stdlib/sync`](/vi/docs/stdlib/sync)** — các thành phần nguyên thủy an toàn đa luồng.
- **[Trạng thái chia sẻ](/vi/docs/cookbook/shared-state)** — các chiến lược
  chia sẻ giữa nhiều tác vụ.
- **[Quyền sở hữu chia sẻ](/vi/docs/cookbook/shared-ownership)** — `Shared`,
  `Rc`, `Weak`.
- **[language/memory-model](/vi/docs/language/memory-model)** — nền tảng
  quyền sở hữu mà tính khả biến nội tại chủ động thoát ra.
