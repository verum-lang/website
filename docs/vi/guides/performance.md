---
sidebar_position: 5
title: Hiệu năng
description: Đo lường, hiểu rõ và cải thiện hiệu năng Verum.
locale: "vi"
canonicalId: "guides/performance"
canonicalSha256: "90884741bec6061b"
slug: "/vi/docs/guides/performance"
---

# Hiệu năng {#performance}

Mã Verum khởi đầu đã nhanh (LLVM AOT, phân tích thoát (escape analysis) CBGR) và có thể
đạt tốc độ rất cao với nỗ lực tối ưu có mục tiêu. Hướng dẫn này trình bày cách
đo lường và nên đầu tư công sức vào đâu.

## Bắt đầu nhanh {#quick-start}

Nâng cấp tường minh các tham số lát cắt (slice) hoặc mảng cố định trong vòng lặp nội tại nóng lên tham chiếu Tầng 1 `&checked` để phân tích thoát bảo đảm chi phí kiểm tra CBGR bằng không:

```verum
fn dot_checked(a: &checked [Float; 4], b: &checked [Float; 4]) -> Float {
    let mut acc = 0.0;
    for i in 0..4 {
        acc += a[i] * b[i];
    }
    acc
}

fn main() {
    let lhs = [1.0, 2.0, 3.0, 4.0];
    let rhs = [2.0, 0.5, 1.0, 0.25];
    let total = dot_checked(&checked lhs, &checked rhs);
    assert_eq(total, 7.0);
    print(f"performance ok: dot={total}");
}
```

## Tốc độ của Verum {#the-speed-of-verum}

Ngay khi xuất xưởng, bạn có thể kỳ vọng:

| Khối lượng công việc | Ngưỡng so với C |
|---|---|
| Vòng lặp số học chặt | 1× — ngang bằng |
| Cấu trúc dữ liệu nặng con trỏ | 1× — ngang bằng (kiểm tra CBGR bị loại bỏ nhờ phân tích tầng) |
| Máy chủ bất đồng bộ / giới hạn bởi I/O | tương đương Rust tokio |
| Phép toán toán học / tensor | ≥1× với SIMD |
| Tác vụ nặng về bộ cấp phát | Tương đương đẳng cấp Mimalloc |

Ngang bằng với C là ngưỡng chấp nhận cho mọi lớp tác vụ — một
benchmark dưới 1× là một khiếm khuyết đang được đóng lại, chứ không bao giờ là một mục tiêu
được công bố. Kết quả vượt ngưỡng ngang bằng là chủ ý thiết kế nơi mà
tối ưu hóa toàn chương trình (gộp vòng lặp, giải ảo hóa, loại bỏ kiểm tra biên)
nhìn thấy nhiều ngữ cảnh hơn những gì trình biên dịch C có thể thấy.

Độ biến thiên trong dải đó phản ánh mức độ phân tích thoát (escape analysis) CBGR
nâng cấp được các tham chiếu trong mã nguồn cụ thể của bạn.

## Đo lường trước {#measure-first}

```bash
verum bench                              # chạy tất cả các hàm @bench
verum profile --cpu [file.vr]            # thời gian biên dịch đã trôi qua
verum profile --memory [file.vr]         # các tầng tham chiếu của trình biên dịch và mô hình chi phí tĩnh
verum profile --compilation [file.vr]    # thời gian biên dịch theo từng pha
verum analyze --escape                   # báo cáo nâng cấp tầng tham chiếu
verum analyze --refinement               # độ bao phủ tinh chỉnh
verum build --timings                    # thời gian biên dịch theo từng pha
```

Viết các bài benchmark dưới dạng hàm `@bench` không tham số (được `verum bench`
tự động tìm trong `benches/`, `tests/` và `src/`):

```verum
const ITERS: Int = 200;

@bench
fn bench_sort_10k() {
    let data = generate_test_list(10_000);
    let mut i = 0;
    while i < ITERS {
        let _ = data.sorted();
        i += 1;
    }
}
```

`verum bench` gọi từng hàm `@bench` không tham số qua các pha làm nóng và đo đạc,
sau đó tính trung vị và khoảng tin cậy. (Đối với khung đo thời gian theo lập trình
trong mã nguồn bên ngoài `verum bench`, `core.runtime.Bencher` cung cấp
`Bencher.new()` và `.iter(...)`.)

Đừng bao giờ vi tối ưu trước khi đo đạc. Cụ thể:

- **Chi phí phụ trội của CBGR thường bằng 0** (được nâng cấp lên `&checked T`).
- **LLVM nội tuyến (inline) rất mạnh** ở mức `[optimization] level = 3` (bản build release).
- **`Iterator.fold` nhìn chung nhanh ngang một vòng lặp viết tay.**

## 5 cải thiện hàng đầu {#the-top-5-wins}

### 1. Bật chế độ release {#1-turn-on-release-mode}

```bash
verum build --release
```

Bản build debug mặc định chậm hơn từ 2–20×. Đây là mức tăng tốc đơn lẻ lớn nhất,
luôn đo lường trên bản build release.

### 2. Bật LTO trên cấu hình release {#2-enable-lto-on-the-release-profile}

```toml
[profile.release]
opt_level = 3
lto = true
codegen_units = 1      # ít đơn vị dịch hơn = nội tuyến tốt hơn

[lto]
enabled = true
mode = "thin"          # hoặc "full" để thêm khoảng một phần trăm với chi phí biên dịch cao hơn nhiều
```

`thin` LTO mang lại phần lớn lợi ích với thời gian biên dịch gấp ~2× so với không dùng
LTO. `full` LTO cộng thêm vài phần trăm nhưng tốn thời gian biên dịch gấp 5–10×.

### 3. CPU đặc thù cho mục tiêu {#3-target-specific-cpu}

```toml
[llvm]
target_cpu = "native"       # cho các máy mà bạn sẽ trực tiếp triển khai lên đó
# hoặc cho một tập lệnh nền cụ thể:
target_cpu = "x86_64-v3"
```

`native` mở khóa AVX2 / AVX-512 / BMI / FMA / bất cứ thứ gì mà máy đích
có. Với các tệp thực thi phát hành trên phần cứng không đồng nhất, hãy dùng
`@multiversion` trên các hàm nóng (xem bên dưới).

### 4. Nâng cấp tầng CBGR {#4-cbgr-tier-promotion}

Nếu `verum analyze --escape` cho thấy tỷ lệ nâng cấp thấp trên một hàm
nóng, hãy viết lại để trình biên dịch có thể chứng minh phạm vi cục bộ. Các nguyên nhân phổ biến
gây thoát phạm vi:

- Lưu một tham chiếu vào một bản ghi sống lâu hơn phạm vi hiện tại (dùng
  `Heap<T>` để sở hữu, hoặc `Shared<T>` để chia sẻ).
- Truyền một tham chiếu vào một hàm mờ (opaque function) (trình biên dịch không thấy được
  chuyện gì xảy ra với nó).
- Trả về một tham chiếu từ một hàm mà mọi đầu vào của nó đều thuộc quyền sở hữu
  (tham chiếu chẳng có gì để mượn từ đó cả).

Sau khi viết lại, hãy yêu cầu `&checked T` một cách tường minh — trình biên dịch
sẽ xác nhận việc nâng cấp là khả thi.

### 5. Chọn đúng cấu trúc dữ liệu {#5-choose-the-right-data-structure}

- **Quét tuyến tính với n nhỏ**: `List<T>` thắng `Set<T>` cho tới khi tập hợp
  đủ lớn để khấu hao chi phí băm. Quy tắc kinh nghiệm: < 16 phần tử,
  ưu tiên `List`.
- **Duyệt có thứ tự + tra cứu**: `BTreeMap` thay cho `Map`. Sự đánh đổi O(log n)
  so với O(1) tương tự như Rust.
- **Nhà sản xuất/người tiêu dùng**: ưu tiên `channel` (MPSC) hơn `Mutex<List<T>>`
  + `Condvar`.

## Các tối ưu hóa có mục tiêu {#targeted-optimisations}

### SIMD tường minh qua `core.simd` {#explicit-simd-via-core-simd}

SIMD tường minh đòi hỏi một mục tiêu triển khai đã biết trước. Truy vấn tính năng CPU
của nền tảng hiện chưa có triển khai thực thi, do đó
`@cfg(target_has_feature("avx2"))` không thể thiết lập được rằng máy đích có hỗ trợ
AVX2 hay không. Chỉ chọn các lệnh khi mục tiêu triển khai bảo đảm có chúng.

Xem [`simd`](/vi/docs/stdlib/simd).

### Điều phối CPU lúc chạy với `@multiversion` {#runtime-cpu-dispatch-with-multiversion}

```verum
@multiversion(avx2 = "avx2,fma", avx512 = "avx512f,avx512vl")
fn hot_kernel(data: &[Float]) -> Float { ... }
```

:::caution{title="Biên dịch một phiên bản duy nhất"}

`@multiversion` yêu cầu ít nhất một mục `variant = "features"` có tên; các biến
thể của nó được ghi nhận bởi front end, nhưng trình biên dịch phát sinh một thân
hàm đã biên dịch duy nhất mà không có điều phối CPUID lúc chạy. Hãy viết triển
khai mặc định sao cho nó tự đầy đủ và đúng đắn, vì đó là phiên bản duy nhất được
thực thi.

:::

### `@inline(always)` và `@hot` / `@cold` {#inline-always-and-hot-cold}

```verum
@inline(always)
fn bounds_check<T>(xs: &[T], i: Int) { assert(i < xs.len()); }

@hot
fn ray_intersect(...) { ... }

@cold
fn handle_unlikely_error(e: Error) { ... }
```

Hãy dùng tiết chế — các bộ suy nghiệm của chính LLVM đã rất giỏi rồi. Chỉ dành các thuộc tính này
cho những trường hợp mà việc đo đạc chỉ ra là thực sự quan trọng.

### Gợi ý mở vòng lặp và vector hóa {#loop-unrolling-and-vectorisation-hints}

```verum
@unroll(4)                  // số đếm theo vị trí N, hoặc @unroll(full)
fn reduce_chunks(xs: &[Int]) -> Int {
    let mut s = 0;
    for x in xs { s += x; }
    s
}

@vectorize(width = 8)       // hoặc theo vị trí @vectorize(8)
fn saxpy(alpha: Float, x: &[Float], y: &mut [Float]) {
    for i in 0..x.len() { y[i] += alpha * x[i]; }
}
```

### Tối ưu hóa theo hồ sơ chạy {#profile-guided-optimisation}

Tối ưu hóa theo hồ sơ chạy (`--pgo`) không được hỗ trợ bởi `verum build`. Đối với các bản build release, hãy dùng tối ưu hóa thời điểm liên kết (link-time optimisation) và các cấu hình build thay thế:

```bash
verum build --release --lto full
verum build --profile release --lto thin
```

`verum build` cung cấp `--release`, `--profile <NAME>`, `--lto thin|full`, và các cờ kiểm tra `--emit-*` (`--emit-llvm`, `--emit-asm`, `--emit-bc`, `--emit-vbc`); cả `--pgo` lẫn `--opt-level` đều không được chấp nhận trên dòng lệnh.

## Bộ nhớ / cấp phát {#memory-allocation}

### Dùng `Shared<T>` / `Heap<T>` một cách có chủ đích {#use-shared-heap-deliberately}

Mỗi lệnh `Heap.new` / `Shared.new` là một lần cấp phát. Với một đường nóng
tạo ra nhiều giá trị heap sống ngắn, hãy cân nhắc:

1. **Một bộ đệm cục bộ** được tái sử dụng qua các vòng lặp.
2. **Một arena** (`core.mem.arena.GenerationalArena`) — một arena tăng dần byte
   không generic với cơ chế tăng trưởng ghim theo khối (chunked pinning growth)
   và đặt lại hàng loạt với chi phí O(1).

### Ưu tiên `&[T]` hơn `List<T>` trong tham số {#prefer-t-over-list-in-parameters}

Nhận `&List<T>` buộc bên gọi phải có một `List` cụ thể; nhận
`&[T]` tổng quát hơn và cho phép bên gọi truyền vào một lát cắt (slice), mảng,
hoặc dải con của một `List`.

### Cấp phát trước khi đã biết kích thước {#pre-allocate-when-size-is-known}

```verum
let mut out = List.with_capacity(expected);
for x in iter { out.push(transform(x)); }
```

so với

```verum
let out: List<_> = iter.map(transform).collect();   // cũng định cỡ chính xác thông qua size_hint()
```

Dạng thứ hai có thể tương đương nếu iterator có một gợi ý kích thước
chính xác. Hãy đo đạc cả hai.

## Hiệu năng bất đồng bộ {#async-performance}

### Đừng `await` bên trong một bộ giữ khóa `Mutex` {#don-t-await-inside-a-mutex-guard}

`core.sync.mutex.Mutex.lock()` là đồng bộ và chặn luồng hệ điều hành. Việc giữ
`MutexGuard` của nó qua một điểm `.await` sẽ chặn luồng worker và tuần tự hóa
các tác vụ khác. Hãy thu thập công việc bạn cần, thả bộ giữ khóa, rồi mới `await`:

```verum
// Không nên
type CacheEntry is { url: Text, data: Maybe<List<Byte>> };

implement CacheEntry {
    async fn fetch_or_load(&mut self) -> List<Byte> { remote_fetch(self.url.clone()).await }
    fn take_request_info(&mut self) -> Text { self.url.clone() }
    fn commit(&mut self, data: List<Byte>) { self.data = Maybe.Some(data); }
}

let mut guard = mu.lock().unwrap();
let data = guard.fetch_or_load().await;     // chặn luồng worker qua .await
guard.commit(data);

// Nên
let info;
{
    let mut g = mu.lock().unwrap();
    info = g.take_request_info();
}
let data = remote_fetch(info).await;
{
    let mut g = mu.lock().unwrap();
    g.commit(data);
}
```

### Dùng `spawn_blocking` cho tác vụ nặng CPU {#use-spawnblocking-for-cpu-bound-work}

```verum
let result = spawn_blocking(|| heavy_compute(data)).await;
```

Dành riêng một luồng trong nhóm luồng để bộ thực thi bất đồng bộ tiếp tục xử lý
các tác vụ khác.

### Chọn đúng bộ thực thi {#pick-the-right-executor}

Cấu hình bộ lập lịch bất đồng bộ dưới `[runtime].async_scheduler` trong
`verum.toml`. `work_stealing` là mặc định (`multi_threaded` cũng khả dụng).
Với các tác vụ đơn luồng nhạy cảm về độ trễ (trò chơi, GUI, hệ thống nhúng),
hãy chọn `single_threaded` — nó loại bỏ chi phí đồng bộ hóa liên luồng mỗi lần
đánh thức tác vụ.

## Hiệu năng kiểm chứng {#verification-performance}

### Lưu đệm chứng minh SMT {#cache-smt-proofs}

Được bật mặc định — kết quả được đánh khóa dựa trên dấu vân tay SMT-LIB của nghĩa vụ chứng minh.
Qua các lần build, tỷ lệ trúng ~85% là mức điển hình. Kiểm tra bằng:

```bash
verum smt-stats
```

### Tránh các lượng từ không giới hạn {#avoid-unbounded-quantifiers}

`forall x: Int. P(x)` buộc bộ giải phải tổng hợp các trigger.
Bất cứ khi nào có thể, hãy giới hạn lượng từ: `forall x in 0..n. P(x)`.

### Phản chiếu các vị từ dùng chung {#reflect-common-predicates}

Thay vì chép nội tuyến một vị từ dài 10 dòng vào 50 tinh chỉnh khác nhau,
hãy tách nó thành một hàm được phản chiếu (reflected function). Bộ giải sẽ tái sử dụng tiên đề đó cho tất cả
các nghĩa vụ chứng minh.

## Hiệu năng thời điểm biên dịch {#compile-time-performance}

Nếu `verum build` chậm ở các lần build sạch:

```toml
[profile.dev]
codegen_units = 256      # tăng tính song song
lto = false
incremental = true

[profile.release]
codegen_units = 16
lto = true

[lto]
enabled = true
mode = "thin"
```

`verum build --timings` cho thấy thời gian đang tiêu tốn ở đâu. Các điểm nóng điển hình:

- Phân tích ngữ nghĩa và phân tích thoát (escape analysis) CBGR trong mã nặng về generic.
- Kiểm chứng hình thức khi có nhiều hàm `@verify(formal)` mang các nghĩa vụ
  lớn.
- Hạ tầng AOT gốc (VBC sang LLVM) khi LTO đặt là `full`.

## Xem thêm {#see-also}

- **[intrinsics](/vi/docs/stdlib/intrinsics)** — các hàm nguyên thủy tối ưu hiệu năng
  ở tầng thấp.
- **[simd](/vi/docs/stdlib/simd)** — vector hóa khả chuyển.
- **[Khắc phục sự cố](/vi/docs/guides/troubleshooting)** — khi hiệu năng
  tệ hại một cách thảm khốc.
- **[Kiến trúc → các tầng thực thi](/vi/docs/architecture/runtime-tiers)**
  — mô hình thực thi trình thông dịch / AOT, các tầng an toàn CBGR, và
  năm cấu hình runtime.
