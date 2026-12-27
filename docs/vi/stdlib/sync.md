---
sidebar_position: 2
title: sync
description: "Atomics, Mutex, RwLock, Once, Semaphore, Condvar, Barrier, WaitGroup — các cơ chế nguyên thủy đồng bộ hóa luồng."
status: partial
status_detail: "Các API đồng bộ hóa có mức độ hỗ trợ backend chưa đầy đủ. Thời gian sống của guard trong Mutex vẫn chưa hoàn thiện ở cả hai backend thực thi. OnceLock gốc (native) hỗ trợ công bố và đọc một số nguyên từ các luồng cạnh tranh trên macOS. Các lời gọi bộ khởi tạo tổng quát (generic) và một số lớp bao bọc chuyển tiếp bản ghi mượn có mức hỗ trợ gốc còn hạn chế."
status_defects:
  - area: "MutexGuard"
    summary: "Trình thông dịch có thể báo cáo khóa đã được giải phóng trong khi guard của nó vẫn còn trong phạm vi. Cơ chế dọn dẹp khi thoát phạm vi ở tầng gốc cũng chưa hoàn thiện."
  - area: "Condvar"
    summary: "Một worker ThreadBuilder gọi lock hoặc notify_one có thể bị từ chối trong quá trình kiểm tra kiểu. Việc dọn dẹp guard gốc và hỗ trợ futex đặc thù cho từng nền tảng đích làm hạn chế các thao tác chờ chặn."
  - area: "OnceLock"
    summary: "Quá trình biên dịch gốc có thể từ chối các lời gọi qua bộ khởi tạo tổng quát. Một lớp bao bọc chuyển tiếp tham chiếu tới bản ghi đã lưu trữ có thể thất bại khi bên gọi đọc một trường."
locale: "vi"
canonicalId: "stdlib/sync"
canonicalSha256: "d4cc667ae03d24dd"
slug: "/vi/docs/stdlib/sync"
---

# `core.sync` — Các cơ chế nguyên thủy đồng bộ hóa {#core-sync-synchronisation-primitives}

Các phép toán nguyên tử (atomic), kiểu khóa, biến điều kiện, rào chắn,
và các giao thức đánh dấu `Send`/`Sync`.

### Phân tầng vòng và đường dẫn mount {#ring-layering-and-mount-paths}

`core.sync` trải dài qua hai vòng thư viện chuẩn vì các phần tử nguyên tử nằm ở ranh giới phần cứng/lời gọi hệ thống trong khi các vật chứa khóa nằm ở tầng dữ liệu:

| Tầng | Mô-đun | Vòng | Có được `core.sync` tái xuất không? |
|---|---|---|---|
| **Nguyên tử & khóa cấp thấp** | `core.sync.atomic` | **Vòng 1 (`platform`, gắn kết)** | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr`, `MemoryOrdering`, `AtomicOrdering`, `fence` được tái xuất; hãy mount `SpinLock` và `FutexLock` tường minh từ `core.sync.atomic`. |
| **Cơ chế nguyên thủy bậc cao** | `core.sync` (`mutex`, `rwlock`, `once`, `semaphore`, `condvar`, `barrier`, `waitgroup`) | **Vòng 2 (`data`)** | Các kiểu cốt lõi được `core.sync` tái xuất; hãy mount `OnceLock` tường minh từ `core.sync.once`, và `LockResult`, `TryLockResult`, `PoisonError`, `TryLockError` từ `core.sync.mutex`. |

| Tệp | Vòng | Nội dung |
|---|---|---|
| `atomic.vr` | Vòng 1 | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr<T>`, `MemoryOrdering` (`Relaxed`/`Acquire`/`Release`/`AcqRel`/`SeqCst`), bí danh `AtomicOrdering`, `fence(order)`, `SpinLock`, `FutexLock` |
| `mutex.vr` | Vòng 2 | `Mutex<T>`, `MutexGuard<T>`, `LockResult<T>`, `TryLockResult<T>`, `PoisonError<T>`, `TryLockError<T>` |
| `rwlock.vr` | Vòng 2 | `RwLock<T>`, `RwLockReadGuard<T>`, `RwLockWriteGuard<T>` |
| `once.vr` | Vòng 2 | `Once`, `OnceState` (`New`/`InProgress`/`Done`/`Poisoned`), `OnceLock<T>` |
| `semaphore.vr` | Vòng 2 | `Semaphore`, `SemaphoreGuard` |
| `condvar.vr` | Vòng 2 | `Condvar`, `CondvarNotifyGuard`, `WaitTimeoutResult`, `producer_consumer_pair<T>` |
| `barrier.vr` | Vòng 2 | `Barrier`, `BarrierWaitResult`, `Phaser`, `CountDownLatch` |
| `waitgroup.vr` | Vòng 2 | `WaitGroup` |
| `mod.vr` | Vòng 2 | Tái xuất cấp cao nhất + triển khai giao thức đánh dấu `Send`/`Sync` + `prelude` |

Mọi khóa trong mô-đun này đều được **hậu thuẫn bởi futex**: khi xảy ra tranh chấp, luồng sẽ tạm dừng
(hoặc tác vụ trên runtime bất đồng bộ) thay vì quay vòng bận (busy-spinning).

## Bắt đầu nhanh {#quick-start}

```verum
mount core.sync.{AtomicInt, MemoryOrdering, Mutex, Once};

fn main() {
    let counter = AtomicInt.new(0);
    counter.fetch_add(1, MemoryOrdering.Relaxed);
    assert_eq(counter.load(MemoryOrdering.Acquire), 1);

    let shared = Mutex.new(41);
    let mut guard = match shared.lock() {
        Result.Ok(g) => g,
        Result.Err(p) => p.into_inner(),
    };
    *guard = *guard + 1;
    assert_eq(*guard, 42);

    let init = Once.new();
    let mut runs = 0;
    init.call_once(|| { runs = runs + 1; });
    init.call_once(|| { runs = runs + 1; });
    assert_eq(runs, 1);
}
```

### Lựa chọn cơ chế đồng bộ {#choosing-a-primitive}

| Nhu cầu | Cơ chế nguyên thủy | Ghi chú |
|---|---|---|
| Bộ đếm, cờ hoặc con trỏ không khóa đơn lẻ | `AtomicInt` / `AtomicU*` / `AtomicBool` / `AtomicPtr<T>` | Chi phí phụ trội thấp nhất; chọn `MemoryOrdering` tường minh. |
| Loại trừ lẫn nhau trên trạng thái khả biến dùng chung | `Mutex<T>` | Truy cập độc quyền; nhiễm độc mang tính khuyến cáo (`mutex.poison()`). |
| Trạng thái dùng chung đọc nhiều với ít bên ghi | `RwLock<T>` | Nhiều bên đọc đồng thời, ghi độc quyền ưu tiên bên ghi. |
| Khởi tạo lười một lần | `Once` / `OnceLock<T>` | Chạy bộ khởi tạo một lần; `OnceLock<T>` lưu trữ kết quả. |
| Giấy phép đồng thời có giới hạn | `Semaphore` / `SemaphoreGuard` | Giấy phép đếm; `Semaphore.binary()` tương đương `new(1)`. |
| Chờ cho đến khi một vị từ trở thành đúng | `Condvar` + `Mutex<T>` | Kiểm tra lại vị từ trong vòng lặp qua `wait_while`. |
| Điểm hẹn / các pha N luồng kích thước cố định | `Barrier` / `Phaser` / `CountDownLatch` | Một `is_leader()` cho mỗi thế hệ `Barrier`. |
| Chờ một nhóm tác vụ động hoàn thành | `WaitGroup` | `add(n)` trước khi khởi chạy, `done()` mỗi worker, `wait()` để hội tụ. |
| Các tác vụ bất đồng bộ không chặn trên bộ thực thi | [`core.async`](/vi/docs/stdlib/async) | Ưu tiên kênh bất đồng bộ, `AsyncSemaphore` và `Nursery` thay vì chặn luồng OS. |

## Trạng thái mô-đun {#module-status}

Mỗi mô-đun `core.sync.*` mang một trạng thái tuân thủ tường minh — cùng
hợp đồng với [`core.base`](./base.md#module-status),
[`core.collections`](./collections.md#module-status), và
[`core.time`](./time.md#module-status). Hàng trạng thái là bảng chân trị
trên bề mặt API công khai của mô-đun được kiểm chứng bởi `core-tests/sync/<module>/`
cho trình thông dịch (Tầng 0) và AOT gốc (Tầng 1). Hãy đọc phạm vi bao phủ của từng hàng
cùng với các giới hạn của backend bên dưới; kết quả trên trình thông dịch
không phải là bảo đảm tương đương ở tầng gốc. Tên trạng thái tuân theo
[quy ước dùng chung](./status-convention.md#status-keywords).

| Mô-đun | Trạng thái | Bộ kiểm thử tuân thủ |
|---|---|---|
| `atomic.vr`    | **stable** | [core-tests/sync/atomic](https://github.com/verum-lang/verum/tree/main/core-tests/sync/atomic) — tính rời nhau của các biến thể `MemoryOrdering`, tính đơn ánh token chuẩn của `name()`, và các định luật `Eq`; khứ hồi load/store/fetch_add đơn luồng của `AtomicInt`/`AtomicBool`. Tranh chấp nguyên tử thực tế được kiểm chứng trong bộ kiểm thử tuân thủ cấp ngôn ngữ. |
| `mutex.vr` | **partial** | [core-tests/sync/mutex](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex) — các kiểm tra khởi tạo và trạng thái nhiễm độc chưa xác lập được thời gian sống của guard. Xem các giới hạn backend bên dưới. |
| `rwlock.vr` | **partial** | [core-tests/sync/rwlock](https://github.com/verum-lang/verum/tree/main/core-tests/sync/rwlock) — mã nguồn định nghĩa ưu tiên bên ghi, khôi phục nhiễm độc và các hàng đợi chờ riêng biệt; việc chuyển giao guard đồng thời vẫn cần xác thực đầu-cuối tại runtime. |
| `semaphore.vr` | **stable** | [core-tests/sync/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/sync/semaphore) — các chu trình tuần tự `try_acquire`/`release`/`try_acquire_many`/`release_many`, cập nhật dung lượng và mức khả dụng `add_permits`, `forget_permit`, và tính tương đương giữa `binary()` với `new(1)`. Tranh chấp thực tế nằm trong đặc tả L2. |
| `condvar.vr` | **partial** | [core-tests/sync/condvar](https://github.com/verum-lang/verum/tree/main/core-tests/sync/condvar) — API công khai hỗ trợ chờ theo vị từ, hết thời gian chờ và khôi phục guard. Việc truyền tín hiệu chặn có các giới hạn ở trình thông dịch và tầng gốc như mô tả bên dưới. [Biến điều kiện](#condvar-condition-variable) |
| `barrier.vr`   | **stable** | [core-tests/sync/barrier](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier) — `Barrier.new`, các hàm truy cập, `BarrierWaitResult`, `Default`, `Phaser.new`, các hàm truy cập nguyên tử, và nhánh nhanh bộ đếm bằng không của `CountDownLatch.new` đều đạt; các nhánh chờ phụ thuộc futex được kiểm chứng ở mức L2. |
| `waitgroup.vr` | **partial** | [core-tests/sync/waitgroup](https://github.com/verum-lang/verum/tree/main/core-tests/sync/waitgroup) — được hậu thuẫn bởi bảng handle của trình thông dịch Tầng 0 tại `crates/verum_vbc/src/interpreter/waitgroup.rs`; mức độ bao phủ `wait()`/`done()` đồng thời thực tế nằm ở mức L2. |
| `once.vr`      | **stable** | [core-tests/sync/once](https://github.com/verum-lang/verum/tree/main/core-tests/sync/once) — tính rời nhau của các biến thể `OnceState`, các token chuẩn của `name()` (`New` / `InProgress` / `Done` / `Poisoned`), và các định luật `Eq`. Phạm vi kiểm chứng đa luồng `Once.call_once` / `call_once_force` nằm ở mức L2. |
| `mod.vr`       | **stable** | [core-tests/sync/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mod) — phân giải tái xuất cấp cao nhất, tính tương đương khi gọi trực tiếp mô-đun con, và phân giải prelude tuyển chọn (`Mutex`, `MutexGuard`, `RwLock`, `AtomicInt`, `AtomicBool`, `Send`, `Sync`). |

Bảng trạng thái trên ghi nhận mức độ tuân thủ runtime hiện tại một cách độc lập với
khai báo nguồn `@arch_module(..., lifecycle: Lifecycle.Definition)` của từng tệp.
Khi đánh giá những gì một backend cung cấp hiện nay, hãy dựa vào bảng trên và các
bộ kiểm thử tuân thủ được liên kết.

---

## Nguyên tử (Atomics) {#atomics}

```verum
type MemoryOrdering is Relaxed | Acquire | Release | AcqRel | SeqCst;
type AtomicOrdering is MemoryOrdering;   // bí danh cho ngữ cảnh nguyên tử
```

`MemoryOrdering` triển khai `name() -> Text` + `Display` + `Debug` + `PartialEq` + `Eq`
— hữu ích cho các khẳng định máy trạng thái:

```verum
assert_eq(o, MemoryOrdering.Acquire);
assert_eq(o.name(), "Acquire");
```

### Các kiểu số nguyên nguyên tử {#atomic-integer-types}

`AtomicInt`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64` và
`AtomicBool` cung cấp các phép toán trên giá trị vô hướng (tất cả đều triển khai `Default`
và `Debug`; `AtomicPtr`, `SpinLock`, và `FutexLock` cũng triển khai
`Default`). `AtomicBool` cung cấp `new`, `load`, `store`, `swap`,
`compare_exchange`, `compare_exchange_weak`, và `get_mut` (không có các phương thức
`fetch_*`); `AtomicInt` bổ sung thêm `increment(order)` và
`decrement(order)`.

```verum
A.new(value) -> A
a.load(order) -> V
a.store(value, order)
a.swap(value, order) -> V
a.compare_exchange(current, new, success_order, failure_order) -> Result<V, V>
a.compare_exchange_weak(current, new, success_order, failure_order) -> Result<V, V>
a.fetch_add(delta, order) -> V
a.fetch_sub(delta, order) -> V
a.increment(order) / decrement(order)                   // AtomicInt
a.fetch_and(mask, order)  / fetch_or  / fetch_xor       // thao tác bit (fetch_xor chỉ có trên AtomicU8)
a.fetch_max(value, order) / fetch_min                   // đơn điệu (AtomicInt)
a.get_mut() -> &mut V                                   // truy cập duy nhất
```

Trên `AtomicU16`, `swap`, `fetch_add`, `fetch_sub`, `fetch_and` và
`fetch_or` trả về giá trị 16-bit trước đó. Phép cộng và phép trừ quay vòng
theo modulo 65,536. Lệnh `compare_exchange` thành công trả về giá trị trước đó
trong `Ok`. Phép so sánh thất bại trả về giá trị quan sát được trong `Err` và giữ nguyên
bộ đếm không đổi. Mỗi phép toán truy cập vào bộ đếm được định địa chỉ.

Các phép toán atomic load, store, compare-exchange, và read-modify-write hoạt động
đồng nhất qua ranh giới lời gọi hàm trên cả các thanh ghi vô hướng cục bộ được phơi bày lẫn
các trường bản ghi xuyên suốt Tầng 0 và Tầng 1, đồng thời từ chối sạch sẽ các vật mang không tương thích
(tiêu đề đối tượng heap được quản lý, độ rộng vô hướng không khớp, địa chỉ thanh ghi phơi bày
đã thu hồi, toán hạng không phải số nguyên, và thao tác ghi qua tham chiếu mượn chỉ đọc)
trước khi truy cập bộ nhớ.

### Hàng rào bộ nhớ {#memory-fence}

```verum
mount core.sync.fence;
mount core.intrinsics.{compiler_fence, MemoryOrder};

fence(MemoryOrdering.SeqCst);          // rào chắn phần cứng độc lập (mfence/lfence/sfence trên x86_64;
                                       // các biến thể dmb trên aarch64)
compiler_fence(MemoryOrder.SeqCst);    // chỉ ngăn trình biên dịch sắp xếp lại lệnh (mount từ core.intrinsics)
```

`core.sync` tái xuất `fence(order: MemoryOrdering)` từ `core.sync.atomic`, trong khi `compiler_fence(order: MemoryOrder)` không được `core.sync` tái xuất và phải được mount tường minh từ `core.intrinsics` (hoặc `core.intrinsics.atomic`).

### Hướng dẫn chọn thứ tự bộ nhớ {#ordering-guide}

| Thứ tự | Dùng khi |
|---|---|
| `Relaxed` | bộ đếm, thống kê — không cần thứ tự giữa các luồng |
| `Acquire` | thao tác đọc (load) phải thấy được các thao tác ghi `Release` trước đó (phía đọc của khóa) |
| `Release` | thao tác ghi (store) công bố các thao tác ghi trước đó (phía ghi của khóa) |
| `AcqRel`  | đọc-sửa-ghi vừa có tính acquire vừa có tính release |
| `SeqCst`  | thứ tự toàn phần trên mọi phép toán `SeqCst` (mạnh nhất; dùng khi còn phân vân) |

### Quyền sở hữu heap và con trỏ nguyên tử {#heap-ownership-and-atomic-pointers}

`AtomicPtr.null()` tạo một khe địa chỉ rỗng. `Heap.new(value)` tạo
một chủ sở hữu cho giá trị được cấp phát.

```verum
let slot: AtomicPtr<Int> = AtomicPtr.null();
assert(slot.is_null());
let owner: Heap<Int> = Heap.new(42);
assert_eq(*owner, 42);
```

`AtomicPtr.compare_exchange` nhận một địa chỉ kỳ vọng và một địa chỉ thay thế,
cả hai đều có kiểu `&unsafe T`. Một phép hoán đổi thành công sẽ công bố
địa chỉ đó. Bên gọi phải giữ cho vùng cấp phát còn sống cho đến khi mọi bên đọc hoàn tất,
và thu hồi mỗi vùng cấp phát được trao ra qua `Heap.into_raw()` đúng một lần
thông qua `unsafe { Heap.from_raw(raw) }` với kiểu phần tử ban đầu của nó.

---

## `Mutex<T>` {#mutex}

```verum
Mutex.new(value: T) -> Mutex<T>

let r = m.lock();                        // -> LockResult<MutexGuard<T>>
let r = m.try_lock();                    // -> TryLockResult<MutexGuard<T>>

m.is_poisoned() -> Bool
m.poison()           // mang tính khuyến cáo — tường minh, không do panic tự kích hoạt
m.clear_poison()
m.is_locked() -> Bool                    // nỗ lực tốt nhất (best-effort)

m.get_mut() -> LockResult<&mut T>        // mượn duy nhất, không cần khóa
m.into_inner() -> LockResult<T>          // tiêu thụ
```

`MutexGuard<T>` triển khai `Deref<Target=T>` + `DerefMut`. Hợp đồng của nó
là giữ khóa cho đến khi guard bị hủy (drop) và giải phóng khóa khi phá hủy.

**Giới hạn đã biết:** hợp đồng thời gian sống này hiện chưa
đáng tin cậy trên cả hai backend. Trình thông dịch có thể báo cáo một mutex
đã được mở khóa trong khi guard của nó vẫn đang trong phạm vi; cơ chế dọn dẹp guard gốc có thể thất bại
không giải phóng khóa khi thoát phạm vi. Đừng dựa vào mẫu thoát phạm vi
dự kiến sau đây như một bảo đảm đồng bộ hóa đã được kiểm chứng.

```verum
{
    let mut g = match config.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    g.apply(update);
}   // điểm giải phóng dự kiến; xem giới hạn thời gian sống ở trên
```

### Nhiễm độc (poisoning) chỉ mang tính khuyến cáo trong Verum {#poisoning-is-advisory-in-verum}

Khác với Rust, Verum KHÔNG tự động đánh dấu nhiễm độc khi xảy ra panic trong lúc hủy guard —
ngôn ngữ hiện chưa cung cấp vị từ "đang tháo ngăn xếp" (currently unwinding). Bên gọi
phát hiện trạng thái không nhất quán khi đang giữ guard PHẢI gọi
`mutex.poison()` một cách tường minh trước khi ném lỗi. Xem `core/sync/mutex.vr` và [bộ kiểm thử hồi quy](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex/regression_test.vr).

---

## `RwLock<T>` {#rwlock}

```verum
RwLock.new(value)

rw.read()       -> LockResult<RwLockReadGuard<T>>
rw.write()      -> LockResult<RwLockWriteGuard<T>>
rw.try_read()   -> TryLockResult<RwLockReadGuard<T>>
rw.try_write()  -> TryLockResult<RwLockWriteGuard<T>>

rw.is_poisoned() / rw.poison() / rw.clear_poison()
rw.get_mut() / rw.into_inner()
```

Nhiều bên đọc có thể giữ khóa cùng lúc. Một bên ghi cần quyền truy cập độc quyền. Một khi bên đọc quan sát thấy có bên ghi đang xếp hàng, nó sẽ chờ cho đến khi có thể lấy guard mà không làm trì hoãn bên ghi đó. Bên đọc cuối cùng đánh thức một bên ghi đang chờ. Một bên ghi giải phóng khóa và báo hiệu cho cả hai hàng đợi để các bên đọc đủ điều kiện có thể tiếp tục cùng nhau. Bộ lập lịch quyết định thời gian một bên ghi riêng lẻ phải chờ.

Việc lấy khóa thành công trả về một guard. Việc lấy khóa bị nhiễm độc trả về một lỗi chứa guard đó. Dùng `into_inner()` trên lỗi nhiễm độc để kiểm tra hoặc sửa chữa giá trị được bảo vệ. `try_read()` và `try_write()` trả về `WouldBlock` khi có tranh chấp. [Triển khai RwLock](https://github.com/verum-lang/verum/blob/main/core/sync/rwlock.vr)

---

## `Once` — khởi tạo một lần {#once-one-time-initialisation}

`Once.call_once(f)` chạy một bộ khởi tạo đồng bộ duy nhất. Bên gọi đến trong lúc quá trình khởi tạo đang diễn ra sẽ chờ cho đến khi nó hoàn tất. Bên gọi thấy một `Once` đã hoàn thành sẽ trả về ngay lập tức. `state()` báo cáo `OnceState.New`, `InProgress`, `Done` hoặc `Poisoned`, và `is_completed()` báo cáo liệu quá trình khởi tạo đã hoàn tất hay chưa.

Nếu bộ khởi tạo xảy ra panic, bên gọi nhận panic đó và một lần gọi `call_once` sau này sẽ báo cáo rằng ô nhớ đã bị nhiễm độc. `call_once_force` có thể tiếp quản một ô bị nhiễm độc và chạy bộ khởi tạo phục hồi. `try_call_once` cũng chấp nhận một bộ khởi tạo trả về `Result`. Việc trả về `Err(e)` sẽ truyền lỗi lại cho bên gọi và giữ ô ở trạng thái sẵn sàng cho một lần thử khác.

`OnceLock<T>` lưu trữ giá trị do bộ khởi tạo thắng cuộc tạo ra (`is_initialized()` kiểm tra sự hiện diện mà không mượn). `get()` trả về `Maybe<&T>`. Dùng `get_or_init(f)` để mượn giá trị đã lưu hoặc khởi tạo nó trước. Khoản mượn phải kết thúc trước khi `take(&mut self)` di chuyển giá trị ra ngoài và làm cho khe sẵn sàng trở lại.

```verum
mount core.sync.once.OnceLock;

fn read_limit() -> Int { 64 }

fn probe_limit() -> Int {
    let mut limit: OnceLock<Int> = OnceLock.new();
    {
        let value: &Int = limit.get_or_init(read_limit);
        if *value != 64 { return 0; }
    }
    match limit.take() {
        Maybe.Some(64) => 1,
        _ => 0,
    }
}
```

`set(value)` trả về `Ok(())` khi nó cài đặt giá trị thành công. `try_get_or_set(value)` trả về `Ok(&T)` cho bên gọi thắng cuộc. Cả hai đều trả về giá trị do bên gọi cung cấp trong `Err(value)` nếu khe đã được khởi tạo trước đó. `get_or_try_init(f)` giữ khe khả dụng khi bộ khởi tạo trả về lỗi. Sau khi một bộ khởi tạo xảy ra panic, `take()` độc quyền sẽ xóa trạng thái nhiễm độc.

Trên macOS, các lời gọi cạnh tranh tới `set` và `try_get_or_set` có thể công bố một số nguyên mà mỗi luồng sau đó đọc qua `get()`. Quá trình biên dịch gốc vẫn có thể từ chối lời gọi thông qua một bộ khởi tạo tổng quát. Việc chuyển tiếp một bản ghi được mượn qua lớp bao bọc cũng có thể thất bại khi bên gọi đọc một trường. [Mức độ hỗ trợ runtime](./runtime.md#submodule-status-overview)

---

## `Semaphore` — đếm giấy phép {#semaphore-counting-permits}

```verum
Semaphore.new(permits: Int)
Semaphore.binary()                       // bí danh cho new(1)

sem.acquire()                            // chặn qua futex cho đến khi khả dụng
sem.try_acquire() -> Bool                // không chặn
sem.acquire_many(n) / try_acquire_many(n) -> Bool

sem.release() / sem.release_many(n)
sem.acquire_guard() -> SemaphoreGuard    // RAII
sem.try_acquire_guard() -> Maybe<SemaphoreGuard>
sem.acquire_many_guard(n) -> SemaphoreGuard

sem.available_permits() -> Int           // giới hạn không âm
sem.max_permits() -> Int
sem.add_permits(n)                       // tăng cả dung lượng LẪN số lượng khả dụng
sem.forget_permit()                      // giảm dung lượng vĩnh viễn
```

`SemaphoreGuard` giải phóng các giấy phép đang giữ khi bị hủy (drop) (gọi `guard.forget()` để tiêu thụ guard mà không trả lại giấy phép).

### Lý do chọn thứ tự tránh bỏ lỡ đánh thức {#missed-wakeup-ordering-rationale}

`acquire()` / `acquire_many()` sử dụng thứ tự `Release` trên
`waiters.fetch_add` để việc đăng ký bên chờ đồng bộ-với (synchronises-with)
lệnh nạp `Acquire` trong `release()` / `release_many()` / `add_permits()`. Nếu dùng
`Relaxed`, một bên giải phóng đồng thời có thể đọc `waiters == 0` trước khi
lệnh tăng của bên chờ trở nên khả kiến và bỏ qua lệnh `futex_wake`. Xem
`core/sync/semaphore.vr`.

---

## `Condvar` — biến điều kiện {#condvar-condition-variable}

```verum
Condvar.new()
cv.wait(mutex_guard) -> LockResult<MutexGuard<T>>
cv.wait_timeout(guard, timeout_ns) -> LockResult<(MutexGuard<T>, Bool)>
cv.wait_while(guard, predicate) -> LockResult<MutexGuard<T>>

cv.notify_one()                          // vô điều kiện — không có cổng `if waiters > 0`
cv.notify_all()
cv.waiter_count() -> Int
```

Một bên chờ chụp nhanh chuỗi 32-bit trong khi đang giữ mutex, giải phóng guard, và tạm dừng (park) nếu chuỗi vẫn khớp. Mỗi thông báo tăng chuỗi lên trước khi đánh thức các bên chờ. Điều này cũng bao quát trường hợp bên sản xuất giải phóng mutex vị từ trước khi thông báo. `wait_while` kiểm tra vị từ dưới mutex đã lấy lại sau mỗi lần thức dậy.

`wait_timeout` trả về `LockResult<(MutexGuard<T>, Bool)>`: guard đã lấy lại được ghép trực tiếp với một cờ boolean hết thời gian chờ (`true` khi hết thời gian chờ, `false` khi được thông báo hoặc thức dậy giả). Thời lượng không dương yêu cầu lấy lại ngay lập tức. Một mutex bị nhiễm độc trả về `PoisonError<(MutexGuard<T>, Bool)>` mang theo cả guard lẫn cờ hết thời gian chờ. `core.sync.condvar` cũng xuất khẩu `WaitTimeoutResult` (`WaitTimeoutResult.new(timed_out)`, `.timed_out() -> Bool`) và `CondvarNotifyGuard` (guard RAII tự động gọi `notify_one()` hoặc `notify_all()` khi bị hủy).

Trình thông dịch so sánh chuỗi và đăng ký bên chờ dưới một khóa hàng đợi duy nhất. Đánh thức một địa chỉ rỗng trả về không. Lệnh phát quảng bá (broadcast) chỉ chạm tới các luồng đã đăng ký tại địa chỉ đó. Một hàm gọi lại `ThreadBuilder.spawn` gọi `Mutex.lock` hoặc `Condvar.notify_one` có thể bị từ chối vì trình biên dịch thiếu bằng chứng thuộc tính đồng bộ cho phương thức được nhập khẩu. Thao tác chặn gốc cũng phụ thuộc vào việc dọn dẹp guard và phần triển khai futex của nền tảng đích (chọn `__ulock_wait`/`__ulock_wake` của Darwin trên macOS và `SYS_futex` trực tiếp trên Linux thông qua kiểm tra target-triple). [Triển khai tạm dừng của trình thông dịch](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs) · [Triển khai futex gốc](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/src/llvm/platform_ir.rs)

```verum
// `producer_consumer_pair<T>(initial: T) -> (Mutex<T>, Condvar)` nhận
// bất kỳ thứ gì bạn muốn được bảo vệ. Không có `Queue` trần trong thư viện —
// `Deque` là hàng đợi hai đầu.
let (mu, cv) = producer_consumer_pair(Deque.new());
// Bên sản xuất
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q.push_back(msg);
    cv.notify_one();
}
// Bên tiêu thụ
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q = cv.wait_while(q, |q| q.is_empty()).unwrap();
    let msg = q.pop_front().unwrap();          // FIFO: đầu trước (front), không phải cuối (back)
}
```

---

## `Barrier` — điểm hẹn N luồng {#barrier-n-thread-rendezvous}

```verum
Barrier.new(n: Int)
barrier.wait() -> BarrierWaitResult       // is_leader: đúng một luồng mỗi lần đồng bộ
barrier.num_threads() -> Int
barrier.waiting_count() -> Int            // xấp xỉ
barrier.generation() -> Int               // tăng sau mỗi lượt
```

`Barrier` có thể tái sử dụng — `generation` tăng lên mỗi khi tất cả N luồng
đã tới điểm hẹn, và rào chắn đặt lại để đón lượt tiếp theo.

### `Phaser` — rào chắn tái sử dụng được, mở rộng được, kết thúc được {#phaser-reusable-growable-terminable-barrier}

```verum
Phaser.new(initial_parties: Int)
phaser.register() -> Int                  // trả về pha hiện tại
phaser.arrive_and_await() -> Int          // trả về pha vừa hoàn thành
phaser.arrive_and_deregister() -> Int

phaser.get_phase() / get_registered_parties() / get_arrived_parties()
phaser.is_terminated() -> Bool
phaser.terminate()
```

**Mã hóa trạng thái đóng gói (packed-state)** (xem `core/sync/barrier.vr`):

```
Bits 0-15:  parties (≤ 0xFFFF)
Bits 16-31: arrived (≤ 0xFFFF)
Bits 32-61: phase (30 bit = ~1,07 tỷ pha)
Bit  62:    terminated
Bit  63:    KHÔNG DÙNG (bit dấu — trước đây giữ cờ terminated, vốn
            làm sai lệch âm thầm việc giải mã pha qua phép dịch phải số học;
            cờ hiện nằm tại bit 62)
```

Việc chuyển pha dưới các thao tác `register` / `arrive_and_await` đồng thời sử dụng một vòng lặp CAS
PHẢI bảo toàn `TERMINATED_BIT` — làm mất bit này sẽ âm thầm hủy trạng thái kết thúc
của phaser ở lần đến tiếp theo. Cùng lớp lỗi mất dữ liệu như bản sửa lỗi
`arrive_and_deregister`; cả hai đều được ghim trong
[core-tests/sync/barrier/regression_test.vr](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier/regression_test.vr).

### `CountDownLatch` — rào chắn đếm ngược dùng một lần {#countdownlatch-single-use-count-down-barrier}

```verum
let latch = CountDownLatch.new(N);
for _ in 0..N {
    spawn { do_work(); latch.count_down(); };
}
latch.wait_for_zero();
latch.wait_for_zero_timeout(timeout_ns) -> Bool
latch.get_count() -> Int                  // triển khai Debug
```

`wait_for_zero_timeout` lặp kiểm tra vị từ dưới mutex,
tính lại `remaining_ns` theo mốc thời gian đơn điệu tuyệt đối ở mỗi
lần lặp. Các lần đánh thức giả (spurious wakes) phải kiểm tra lại vị từ thay vì báo cáo
hết thời gian chờ. Xem `CountDownLatch.wait_for_zero_timeout` trong `core/sync/barrier.vr`.

---

## `WaitGroup` — rào chắn hoàn thành tác vụ kiểu Go {#waitgroup-go-style-task-completion-barrier}

```verum
let wg = WaitGroup.new();
for item in items {
    wg.add(1);
    spawn { work(item); wg.done(); };
}
wg.wait();                                // chặn cho đến khi bộ đếm == 0
wg.try_wait() -> Bool                     // không chặn
wg.destroy();                             // giải phóng tường minh khe trong bảng handle
```

### Bảng xử lý của trình thông dịch Tầng 0 {#tier-0-interpreter-handle-table}

Trình thông dịch (`crates/verum_vbc/src/interpreter/waitgroup.rs`) cung cấp một
bảng handle an toàn luồng hậu thuẫn cho `WaitGroup` (`__waitgroup_new_raw`,
`__waitgroup_add_raw`, `__waitgroup_done_raw`, `__waitgroup_wait_raw`,
`__waitgroup_try_wait_raw`, `__waitgroup_destroy_raw`). Bảng handle
cấp phát các handle mới tăng đơn điệu cho mỗi `new()`, theo dõi bộ đếm của từng
nhóm dưới một `Mutex`, và kẹp chặt `done()` trên một bộ đếm đã cạn thay vì
để tràn dưới (underflow).

### Điều phối phương thức trên `WaitGroup` một trường {#single-field-record-add-intercept-removed}

Ngay cả khi mở hộp bản ghi một trường (single-field-record unboxing), `WaitGroup.add(delta)` vẫn điều phối
qua thân phương thức của chính `WaitGroup` và `__waitgroup_add_raw`, trong khi
`Add.add` của `Duration` điều phối riêng qua thân thư viện chuẩn của nó
và `time_duration_add`.

---

## `Send` và `Sync` {#send-and-sync}

Các giao thức đánh dấu được nhập khẩu từ `core.base.protocols` và được tái xuất bởi
`core.sync`. `core/sync/mod.vr` cung cấp triển khai cho các kiểu nguyên thủy,
`Text`, `Heap<T>`, `Shared<T>`, `List<T>`, `Map<K, V>`, `Set<T>`,
`Mutex<T>`, `Maybe<T>`, `Result<T, E>`, `AtomicInt`, và `AtomicBool`
dưới các ràng buộc `T: Send` / `T: Send + Sync` tương ứng.
Các kênh truyền thông điệp bất đồng bộ nằm trong
[`core.async.channel`](/vi/docs/stdlib/async#channels) (`Sender<T>` và
`Receiver<T>`), không nằm trong `core.sync`.

```verum
type Send is protocol {};      // giá trị có thể được chuyển qua lại giữa các luồng
type Sync is protocol {};      // &T có thể được chia sẻ giữa các luồng
```

### Bảng tự động suy dẫn {#auto-derivation-table}

| Kiểu | `Send` khi | `Sync` khi |
|---|---|---|
| kiểu nguyên thủy (`Int` / `Float` / `Bool` / `Byte` / `Char` / `Text`) | luôn luôn | luôn luôn |
| `Heap<T>` | `T: Send` | `T: Send + Sync` |
| `Shared<T>` | `T: Send + Sync` | `T: Send + Sync` |
| `List<T>` | `T: Send` | `T: Send + Sync` |
| `Set<T>` | `T: Hash + Eq + Send` | `T: Hash + Eq + Send + Sync` |
| `Map<K, V>` | `K: Hash + Eq + Send, V: Send` | `K: Hash + Eq + Send + Sync, V: Send + Sync` |
| `Mutex<T>` | `T: Send` | `T: Send` (khóa bảo đảm tính loại trừ lẫn nhau) |
| `Maybe<T>` / `Result<T, E>` | mọi thành phần đều `Send` | mọi thành phần đều `Send + Sync` |
| `AtomicInt` / `AtomicBool` | luôn luôn | luôn luôn |

### Từ chối tham gia (Opting out) {#opting-out}

```verum
// Loại trừ Sync trong ràng buộc tổng quát hoặc triển khai giao thức có điều kiện:
fn requires_not_sync<T: !Sync>(x: T) { ... }
implement<T> MyProtocol for T where T: Send + !Sync { ... }
```

---

## Prelude {#prelude}

```verum
public module prelude {
    public mount super.Mutex;
    public mount super.MutexGuard;
    public mount super.RwLock;
    public mount super.AtomicInt;
    public mount super.AtomicBool;
    public mount super.Send;
    public mount super.Sync;
}
```

Nhập khẩu prelude tuyển chọn, mô-đun tổng `core.sync`, hoặc các kiểu chỉ có ở mô-đun con:

```verum
mount core.sync.prelude.*;                              // các kiểu đồng bộ cốt lõi tuyển chọn & điểm đánh dấu Send/Sync
mount core.sync.*;                                      // tái xuất ở mô-đun tổng
mount core.sync.once.OnceLock;                          // chỉ có ở mô-đun con (không nằm trong mô-đun tổng core.sync)
mount core.sync.atomic.{SpinLock, FutexLock};           // khóa cấp thấp chỉ có ở mô-đun con
mount core.sync.mutex.{LockResult, TryLockResult, PoisonError, TryLockError};
```

---

## Tham chiếu chéo {#cross-references}

- **[base → Cell/RefCell](/vi/docs/stdlib/base)** — các kiểu tương đương không an toàn luồng (biến đổi không cần khóa).
- **[async](/vi/docs/stdlib/async)** — bộ thực thi hậu thuẫn cho các khóa nhận biết bất đồng bộ.
- **[intrinsics](/vi/docs/stdlib/intrinsics)** — `atomic_load_*`, `atomic_store_*`, `atomic_cas_*`, `atomic_fetch_*`, `fence`, `futex_wait`, `futex_wake`, `spinlock_*`.
- **[runtime](/vi/docs/stdlib/runtime)** — khởi động ngữ cảnh runtime toàn cục (sử dụng `Once`).
