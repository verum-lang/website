---
title: "Chia sẻ trạng thái giữa các tác vụ"
description: "Mutex, RwLock, actor, channel — chọn đúng công cụ."
locale: "vi"
canonicalId: "cookbook/shared-state"
canonicalSha256: "c8491e457eaa496e"
slug: "/vi/docs/cookbook/shared-state"
---

# Chia sẻ trạng thái giữa các tác vụ {#sharing-state-across-tasks}

Bạn có một phần trạng thái logic; nhiều tác vụ cần đọc/ghi nó. Thành phần
nguyên thủy nào phù hợp?

:::caution{title="Vòng đời của mutex guard vẫn chưa hoàn chỉnh"}

Bộ nhận nguyên tử được bọc trong `Shared` bảo toàn giá trị nguyên tử đã lưu
khi thực thi ở trình thông dịch và mã gốc. Kiểm tra đó bao phủ danh tính
bộ nhận nguyên thủy, chứ không bao phủ mọi tổ hợp đồng thời dưới đây.

Quyền sở hữu và dọn dẹp mutex guard vẫn khác nhau giữa trình thông dịch và
AOT gốc: một khóa có thể được giải phóng quá sớm hoặc vẫn bị giữ sau khi
thoát phạm vi. Hãy xem các ví dụ dùng mutex như hướng dẫn API cho đến khi
hành vi vòng đời đầy đủ của chúng được kiểm chứng. Xem [hạn chế đồng bộ hóa](/vi/docs/stdlib/sync).
:::

## Bắt đầu nhanh {#quick-start}

Chia sẻ cấu hình chỉ đọc với `Shared<T>` và bộ đếm có thể thay đổi không khóa
giữa các bản sao với `Shared<AtomicInt>`:

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};

fn main() {
    let frozen: Shared<Int> = Shared.new(8080);
    let frozen_copy = frozen.clone();
    assert_eq(*frozen_copy, 8080);

    let hits = Shared.new(AtomicInt.new(0));
    let worker = hits.clone();
    hits.fetch_add(1, MemoryOrdering.SeqCst);
    worker.fetch_add(4, MemoryOrdering.SeqCst);
    assert_eq(hits.load(MemoryOrdering.SeqCst), 5);
    assert_eq(worker.load(MemoryOrdering.SeqCst), 5);
    print(f"shared-state ok: port={*frozen}, hits={hits.load(MemoryOrdering.SeqCst)}");
}
```

## Ma trận quyết định {#the-decision-matrix}

| Trạng thái | Mức độ tranh chấp | Nên dùng |
|---|---|---|
| Chỉ đọc, đóng băng từ đầu | — | `Shared<T>` (không cần khóa) |
| Đọc là chủ yếu, ít khi ghi | Thấp | `Shared<RwLock<T>>` |
| Đọc-ghi, CAS đơn giản | — | `AtomicU64` / `AtomicBool` / `AtomicPtr<T>` |
| Đọc-ghi, đoạn găng ngắn | Thấp–trung bình | `Shared<Mutex<T>>` |
| Đọc-ghi, đoạn găng dài | Bất kỳ | Actor qua `channel` |
| Nhật ký chỉ nối thêm | Cao | `channel` / `broadcast_channel` (nếu có nhiều bên đọc) |
| Bộ tích lũy nhiều bên ghi | Cao | Atomic + gom kết quả (fan-in) |

---

## `Shared<T>` — đóng băng từ lúc khởi tạo {#shared-frozen-at-start}

```verum
let cfg = Shared.new(load_config()?);
for _ in 0..num_workers {
    let c = cfg.clone();
    spawn async {
        use_config(&c);          // bất biến; không cần khóa
    };
}
```

Lựa chọn rẻ nhất. Hãy dùng bất cứ khi nào dữ liệu không bao giờ thay đổi
sau khi khởi tạo.

---

## `Shared<Mutex<T>>` — các đoạn găng ngắn {#shared-short-critical-sections}

```verum
mount core.sync.{Mutex};

let state = Shared.new(Mutex.new(Counter { value: 0 }));

let c = state.clone();
spawn async {
    for _ in 0..1000 {
        let mut g = c.get().lock().unwrap();
        g.value += 1;
    }
};
```

`Mutex.lock()` là hàm đồng bộ và trả về `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`.
**Quy tắc**: các đoạn găng tuyệt đối không được kéo dài qua một điểm `.await`.
Nếu chúng cần chờ I/O hoặc các future khác trong khi đang sở hữu trạng thái,
hãy dùng actor thay thế.

---

## `Shared<RwLock<T>>` — đọc là chủ yếu {#shared-read-mostly}

```verum
mount core.sync.{RwLock};

let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));

async fn get_or_compute(cache: &Shared<RwLock<Map<Text, Value>>>, key: &Text) -> Value {
    // Nhánh nhanh: khóa đọc (đồng bộ)
    {
        let r = cache.get().read().unwrap();
        if let Maybe.Some(v) = r.get(key.clone()) { return v; }
    }
    // Nhánh chậm: tính toán mà không giữ khóa, sau đó mới giành khóa ghi
    let v = compute_slow(key).await;
    let mut w = cache.get().write().unwrap();
    w.insert(key.clone(), v.clone());
    v
}
```

Nhiều bên đọc đồng thời; tại một thời điểm chỉ có đúng một bên ghi.
`core.sync.RwLock` áp dụng công bằng ưu tiên bên ghi — các bên đọc mới đến
sẽ nhường đường khi đang có bên ghi chờ trong hàng đợi.

---

## Atomics — bộ đếm và cờ không khóa {#atomics-lock-free-counters-flags}

```verum
mount core.sync.{AtomicU64, AtomicBool, MemoryOrdering};
mount core.async.timer.{sleep};

let counter = Shared.new(AtomicU64.new(0));
let stopped = Shared.new(AtomicBool.new(false));

spawn async {
    while !stopped.get().load(MemoryOrdering.Acquire) {
        counter.get().fetch_add(1, MemoryOrdering.Relaxed);
        sleep(10.millis()).await;
    }
};
```

Dùng `MemoryOrdering.Relaxed` cho bộ đếm không có ràng buộc thứ tự giữa
các luồng; dùng `Acquire`/`Release` cho các điểm bắt tay. Khi còn nghi ngờ,
hãy dùng `SeqCst` — nó luôn đúng; chỉ nới lỏng sau khi đã đo đạc hiệu năng.

---

## Actor — các đoạn găng dài {#actor-long-critical-sections}

Thay vì dùng khóa, hãy giao trạng thái cho một tác vụ chuyên trách và giao
tiếp qua kênh (channel):

```verum
mount core.async.channel.{bounded, oneshot, Sender, Receiver, OneshotSender};

type Req is
    | Get { key: Text, reply: OneshotSender<Maybe<Value>> }
    | Put { key: Text, value: Value }
    | Shutdown;

async fn actor_loop(mut rx: Receiver<Req>) {
    let mut store: Map<Text, Value> = Map.new();
    while let Maybe.Some(req) = rx.recv_fut().await {
        match req {
            Req.Get { key, reply } => {
                let _ = reply.send(store.get(key));
            }
            Req.Put { key, value } => {
                store.insert(key, value);
            }
            Req.Shutdown => break,
        }
    }
}

// Bên gọi (Client)
fn start_actor() -> ActorHandle {
    let (tx, rx) = bounded<Req>(128);
    let _task = spawn actor_loop(rx);
    ActorHandle { tx }
}

type ActorHandle is { tx: Sender<Req> };

implement ActorHandle {
    async fn get(&self, key: &Text) -> Maybe<Value> {
        let (reply, wait) = oneshot<Maybe<Value>>();
        self.tx.send_async(Req.Get { key: key.clone(), reply }).await.unwrap();
        wait.await.unwrap()
    }
    async fn put(&self, key: Text, value: Value) {
        self.tx.send_async(Req.Put { key, value }).await.unwrap();
    }
}
```

Lợi ích:

- Không có tranh chấp khóa — các yêu cầu tự xếp hàng.
- Tùy ý chạy bất đồng bộ bên trong actor (gọi DB, v.v.).
- Các phép biến đổi trạng thái được tuyến tính hóa ngay trên actor.
- Dễ dàng hoán đổi bản cài đặt phục vụ kiểm thử.

Đánh đổi: mất một lượt khứ hồi (round-trip) độ trễ cho mỗi thao tác.

---

## Cạm bẫy — dùng `await` bên trong mutex {#pitfall-await-inside-a-mutex}

Vì `core.sync.Mutex` là khóa đồng bộ dựa trên futex, việc giữ guard của
nó xuyên qua một điểm `.await` sẽ tuần tự hóa các bên gọi và có thể làm
treo hoặc deadlock bộ thực thi:

```verum
// KHÔNG LÀM VẬY
let mut guard = mu.lock().unwrap();
let response = fetch_remote(&url).await?;     // chặn các bên gọi xuyên qua await!
guard.commit(response);
```

Hãy lấy thứ bạn cần, hủy guard, rồi mới `await`:

```verum
type ClientState is { url: Text, last: Maybe<Response> };

implement ClientState {
    fn build_request(&self) -> Request { Request { url: self.url.clone() } }
    fn commit(&mut self, resp: Response) { self.last = Maybe.Some(resp); }
}

let req = {
    let g = mu.lock().unwrap();
    g.build_request()
};
let response = fetch_remote(&req.url).await?;
{
    let mut g = mu.lock().unwrap();
    g.commit(response);
}
```

---

## Cạm bẫy — deadlock do thứ tự khóa {#pitfall-deadlock-from-lock-ordering}

Hai khóa + hai tác vụ + thứ tự giành khóa ngược nhau = deadlock. Cách giảm thiểu:

- Định nghĩa một **thứ tự khóa chuẩn** (và ghi tài liệu rõ ràng!). Mọi
  tác vụ đều giành khóa theo cùng một thứ tự.
- Ưu tiên **một khóa duy nhất** (hoặc actor) thay vì nhiều khóa.
- Dùng `try_lock` kèm thử lại nếu bắt buộc phải giành nhiều khóa.

---

## Xem thêm {#see-also}

- **[sync](/vi/docs/stdlib/sync)** — atomics, mutex, rwlock, condvar.
- **[async → channels](/vi/docs/stdlib/async#channels)** — thành phần giao
  tiếp nguyên thủy của actor.
- **[Hiệu năng](/vi/docs/guides/performance)** — khi nào việc khóa trở
  thành nút cổ chai.
