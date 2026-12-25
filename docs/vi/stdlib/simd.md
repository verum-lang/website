---
sidebar_position: 2
title: simd
description: "SIMD khả chuyển — Vec<T,N>, Mask<N>, số học, phép rút gọn, xáo trộn, gather/scatter, GPU."
status: regression-only
locale: "vi"
canonicalId: "stdlib/simd"
canonicalSha256: "dac8cece0cbaecb0"
slug: "/vi/docs/stdlib/simd"
---

# `core.simd` — SIMD khả chuyển {#core-simd-portable-simd}

Các kiểu dữ liệu vector hóa với cơ chế điều phối theo nền tảng.

:::caution{title="Hỗ trợ thực thi"}
Trình thông dịch khởi tạo và đọc toàn bộ các làn (lane) của một `Vec<T, N>`
thông qua mảng cố định của nó. Các intrinsic số học và rút gọn sử dụng thanh
ghi vô hướng. Quá trình biên dịch mã gốc cũng có thể dừng lại khi chứng minh
vùng lưu trữ của một mảng trả về. Xem các mục khởi tạo và rút gọn bên dưới.
:::

| Tệp | Nội dung bên trong |
|---|---|
| `mod.vr` | `SimdElement`, `Vec<T,N>`, `Mask<N>`, số học, rút gọn, so sánh, xáo trộn, gather/scatter, cờ CPU |
| `gpu.vr` | `GpuDevice`, `GpuBackend`, `GpuConfig`, `GpuBuffer<T>`, `Grid`, `GpuBlock`, các intrinsic thiết bị |
| `bytes.vr` | `find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`, `crc32c`, các hàm hỗ trợ Base64/Hex |

---

## `Vec<T, N>` {#vec}

```verum
type SimdElement is protocol {
    const BITS: USize;
    const LANES_128: USize;
    const LANES_256: USize;
    const LANES_512: USize;
};

type Vec<T: SimdElement, N: meta USize> is { lanes: [T; N] };
```

### Bí danh (các độ rộng thường dùng nhất) {#aliases-most-commonly-used-widths}

```verum
// 128-bit
type Vec4f  is Vec<Float32, 4>;
type Vec2d  is Vec<Float64, 2>;
type Vec4i  is Vec<Int32, 4>;
type Vec2l  is Vec<Int64, 2>;
type Vec16b is Vec<UInt8, 16>;
type Vec8s  is Vec<Int16, 8>;

// 256-bit — cùng kiểu phần tử, gấp đôi số làn
type Vec8f  is Vec<Float32, 8>;
type Vec4d  is Vec<Float64, 4>;
type Vec8i  is Vec<Int32, 8>;
type Vec4l  is Vec<Int64, 4>;
type Vec32b is Vec<UInt8, 32>;
type Vec16s is Vec<Int16, 16>;

// 512-bit
type Vec16f is Vec<Float32, 16>;
type Vec8d  is Vec<Float64, 8>;
type Vec16i is Vec<Int32, 16>;
type Vec8l  is Vec<Int64, 8>;
type Vec64b is Vec<UInt8, 64>;
type Vec32s is Vec<Int16, 32>;
```

### Khởi tạo {#construction}

```verum
Vec<T, N>.splat(value: T) -> Vec<T, N>                   // phát tán giá trị vô hướng
Vec<T, N>.from_array(arr: [T; N]) -> Vec<T, N>
v.to_array() -> [T; N]

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>       // căn lề
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
v.store_unaligned(ptr: *mut T)
```

Mảng làn là riêng tư. `from_array` nhận đúng `N` phần tử kiểu `T`, và `to_array`
tiêu thụ vector. `splat` đánh giá đối số của nó một lần và phát tán tới toàn bộ
`N` vị trí. Ví dụ, trình thông dịch bảo toàn bit dấu của giá trị không âm
binary32 trong từng làn trong số bốn làn.

```verum
mount core.simd.{Vec, Vec4f};
mount core.intrinsics.float.{f32_from_bits, f32_to_bits};

fn main() {
    let bits = 2147483648_u32;
    let v: Vec4f = Vec4f.splat(f32_from_bits(bits));
    let lanes = v.to_array();
    for i in 0..4 { assert(f32_to_bits(lanes[i]) == bits); }
}
```

### Số học {#arithmetic}

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c, làm tròn một lần
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### Rút gọn {#reduction}

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::danger{title="Số học nhiều làn và các phép rút gọn"}
Phép rút gọn vô hướng của một vector bốn làn chứa `10.0f32`, `20.0f32`,
`30.0f32` và `40.0f32` không tạo ra được kết quả `100.0f32` như yêu cầu.
Việc cộng hai vector bốn làn được phát tán từ `3.0f32` và `4.0f32` có thể
trượt phép kiểm tra lưu trữ định kiểu khi đọc kết quả. Với mã trình thông dịch
cần tính tổng, hãy tiêu thụ đầu vào bằng `to_array()` và cộng dồn các phần tử
một cách tường minh.

Trên macOS, backend gốc có thể hạ thấp (lower) thao tác phát tán mảng cố định.
Một chương trình sau đó đọc mảng trả về thông qua API vector công khai có thể
dừng lại trong quá trình hạ thấp mã gốc với lỗi `UnprovenArrayStorage`.
:::

### So sánh → `Mask<N>` {#comparison-mask}

```verum
v.cmp_lt(other) -> Mask<N>          v.cmp_le(other) -> Mask<N>
v.cmp_gt(other) -> Mask<N>          v.cmp_ge(other) -> Mask<N>
v.cmp_eq(other) -> Mask<N>          v.cmp_ne(other) -> Mask<N>
```

### Thao tác có điều kiện qua mặt nạ {#conditional-operations-via-masks}

```verum
Vec<T, N>.select(mask: Mask<N>, a: Vec<T, N>, b: Vec<T, N>) -> Vec<T, N>
Vec<T, N>.masked_load(ptr: *const T, mask: Mask<N>) -> Vec<T, N>
v.masked_store(ptr: *mut T, mask: Mask<N>)
```

### Xáo trộn / hoán vị {#shuffle-permute}

```verum
v.shuffle<MASK: meta [UInt32; N]>(other: Vec<T, N>) -> Vec<T, N>
v.reverse() -> Vec<T, N>
v.rotate_left<COUNT: meta USize>() -> Vec<T, N>
```

### Gather / scatter {#gather-scatter}

```verum
Vec<T, N>.gather(base: *const T, indices: Vec<Int32, N>) -> Vec<T, N>
v.scatter(base: *mut T, indices: Vec<Int32, N>)
Vec<T, N>.masked_gather(base: *const T, indices: Vec<Int32, N>, mask: Mask<N>, default: Vec<T, N>) -> Vec<T, N>
v.masked_scatter(base: *mut T, indices: Vec<Int32, N>, mask: Mask<N>)
```

---

## `Mask<N>` {#mask}

```verum
type Mask<N: meta USize> is { lanes: [Bool; N] };

// Bí danh
type Mask4  is Mask<4>;
type Mask8  is Mask<8>;
type Mask16 is Mask<16>;
```

| phép toán mặt nạ |
|---|
| `Mask<N>.all()` |
| `Mask<N>.none()` |
| `m.count() -> USize` |
| `m.any() -> Bool` |
| `m.all_active() -> Bool` |
| `m.and(other)` |
| `m.or(other)` |
| `m.not()` |


---

## Cờ đặc trưng CPU (hằng số thời điểm biên dịch) {#cpu-feature-flags-compile-time-constants}

| hằng số năng lực | |
|---|---|
| `HAS_SSE42` | `Bool` |
| `HAS_AVX` | `Bool` |
| `HAS_AVX2` | `Bool` |
| `HAS_AVX512` | `Bool` |
| `HAS_NEON` | `Bool` |

Được dùng cùng `@cfg` cho biên dịch có điều kiện:

```verum
@cfg(HAS_AVX2)
fn fast_dot(a: &[Float32], b: &[Float32]) -> Float32 {
    let mut acc = Vec8f.splat(0.0);
    for chunk in (0..a.len()).step_by(8) {
        let va = Vec8f.load_aligned(&a[chunk]);
        let vb = Vec8f.load_aligned(&b[chunk]);
        acc = va.fma(vb, acc);
    }
    acc.reduce_add()
}
```

Thuộc tính `@multiversion` được phân tích cú pháp và giữ lại trên các khai báo
mà không sinh nhiều phiên bản thân hàm hay điều phối CPUID thời gian chạy, vì
vậy hàm được biên dịch thành thân hàm đơn duy nhất đã viết. Đối với bản dựng
cố định vào một tập lệnh, hãy dùng `@target_feature` — xem
[intrinsics → nền tảng](/vi/docs/stdlib/intrinsics#platform).

---

## GPU (`simd.gpu`) {#gpu-simd-gpu}

Các nguyên thủy SIMT cho hàm `@kernel` và điều phối thiết bị.

### Các kiểu {#types}

```verum
type GpuBackend is Cuda | Rocm | Metal | Vulkan;

type GpuDevice is {
    id: Int,
    name: Text,
    compute_capability: Int,
    memory_bytes: Int,
    max_threads_per_block: Int,
    max_shared_memory: Int,
    warp_size: Int,
};

type GpuConfig is {
    backend: GpuBackend,
    opt_level: Int,
    enable_tensor_cores: Bool,
    max_shared_memory: Int,
    default_block_size: Int,
    enable_async_copy: Bool,
    compute_capability: Int,
};

type GpuBuffer<T> is { ptr: Int, len: Int, size_bytes: Int, device_id: Int };

type TransferKind is HostToDevice | DeviceToHost | DeviceToDevice;

type Grid     is { x: Int, y: Int, z: Int };
type GpuBlock is { x: Int, y: Int, z: Int };
```

### Các hàm hỗ trợ Grid & GpuBlock {#grid-gpublock-helpers}

| hình học khởi chạy |
|---|
| `Grid.d1(x)` |
| `Grid.d2(x, y)` |
| `Grid.d3(x, y, z)` |
| `GpuBlock.d1(x) GpuBlock.d2(x, y) GpuBlock.d3(x, y, z)` |
| `block.total_threads() -> Int` |


### Các hàm tạo cấu hình {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig          GpuConfig.cuda(sm_version: Int)
GpuConfig.rocm() -> GpuConfig           GpuConfig.vulkan() -> GpuConfig
GpuConfig.auto() -> GpuConfig            // thăm dò và lựa chọn
```

### Các intrinsic luồng (bên trong phạm vi `@device(gpu)`) {#thread-intrinsics-inside-device-gpu-scope}

```verum
thread_id_x() -> Int       thread_id_y() -> Int       thread_id_z() -> Int
block_id_x() -> Int        block_id_y() -> Int        block_id_z() -> Int
block_dim_x() -> Int       block_dim_y() -> Int       block_dim_z() -> Int
grid_dim_x() -> Int        grid_dim_y() -> Int        grid_dim_z() -> Int

sync_threads()             sync_warp()
warp_size() -> Int
global_thread_id() -> Int
global_thread_id_2d() -> (Int, Int)
```

### Bộ nhớ dùng chung {#shared-memory}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr, offset) -> Int
shared_store_i64(ptr, offset, value: Int)
shared_load_f64(ptr, offset) -> Float
shared_store_f64(ptr, offset, value: Float)

shared_atomic_add_i64(ptr, offset, value) -> Int
shared_atomic_add_f64(ptr, offset, value) -> Float
```

### Ví dụ — cộng vector theo từng phần tử {#example-element-wise-vector-addition}

:::caution{title="Dòng khởi chạy bên dưới không biên dịch được"}

Mọi thứ trong khối này đều phân tích cú pháp được ngoại trừ lời gọi `<<<…>>>`:
thân hàm `@kernel` được phân tích cú pháp và kiểm tra, trong khi cú pháp khởi
chạy ba dấu ngoặc nhọn phía máy chủ chưa được hỗ trợ.
:::

```verum
@kernel
fn vec_add(a: &[Float], b: &[Float], c: &mut [Float], n: Int) {
    let i = global_thread_id();
    if i < n {
        c[i] = a[i] + b[i];
    }
}

fn main() using [GpuDevice] {
    let cfg = GpuConfig.auto();
    let a = GpuBuffer.from_slice(&[1.0, 2.0, 3.0, 4.0]);
    let b = GpuBuffer.from_slice(&[10.0, 20.0, 30.0, 40.0]);
    let mut c = GpuBuffer<Float>.allocate(4);

    // LỖI BIÊN DỊCH: cú pháp chưa được hỗ trợ. Lệnh khởi chạy ba dấu ngoặc nhọn (`<<<grid, block>>>`)
    // không thuộc `grammar/verum.ebnf`.
    vec_add<<<Grid.d1(1), GpuBlock.d1(4)>>>(&a, &b, &mut c, 4);

    let host = c.to_host();
    print(f"{host:?}");    // [11.0, 22.0, 33.0, 44.0]
}
```

---

## Các nguyên thủy quét byte — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

Các phép quét byte sử dụng vòng lặp vô hướng. Các hàm hỗ trợ tổng kiểm
(checksum) và mã hóa dùng chung các bản triển khai khả chuyển trong các mô-đun
checksum và encoding.

Bắt đầu `crc32c_update` với giá trị không và truyền kết quả trước đó của nó
vào mỗi lần gọi mới. Các bộ mã hóa nối thêm vào `out` và trả về số byte đã
thêm. Phép giải mã trả về số lượng đó khi thành công. Đầu vào sai định dạng
giữ nguyên `out` không đổi và trả về vị trí lỗi tính theo byte. Sử dụng
Base64 chuẩn có đệm và chữ hoa hoặc chữ thường đều được cho đầu vào thập lục
phân.

```verum
// Tìm kiếm một byte đơn
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// Tìm một trong nhiều byte
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (index, which-needle)

// Dấu kết thúc tiêu đề HTTP (\r\n\r\n hoặc \n\n)
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// Chuỗi con — hai chiều + quét khối SIMD
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// Xác thực UTF-8
is_valid_utf8(bytes: &[Byte]) -> Bool

// Bỏ qua ký tự cấu trúc JSON / khoảng trắng
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> u32
crc32c_update(prev: u32, bytes: &[Byte]) -> u32

// Mã hóa/giải mã Base64
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// Mã hóa/giải mã Hex
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

Các trường hợp sử dụng:

| Nguyên thủy | Ứng dụng trong khung phần mềm |
|---|---|
| `find_byte` | Bộ phân tích tiêu đề HTTP/1.1 — tìm `\r\n`, `:`, `;` |
| `find_any_of` | JSON — tìm bất kỳ ký tự cấu trúc nào (`{`, `}`, `[`, `]`, `,`, `:`, `"`) |
| `find_header_terminator` | Phát hiện điểm kết thúc tiêu đề HTTP (một lời gọi duy nhất) |
| `find_subslice` | Khớp tiền tố bộ định tuyến, tìm đường dẫn trong bộ đệm |
| `is_valid_utf8` | Giải mã văn bản tại ranh giới mạng |
| `skip_whitespace` | Lượt quét trước của bộ phân tích JSON |
| `crc32c` | Tính toàn vẹn tiêu đề QUIC, tổng kiểm khối cơ sở dữ liệu |
| `base64_encode/decode` | Xác thực HTTP Basic, JWT, truyền tải nhị phân |
| `hex_encode/decode` | Hiển thị chuỗi băm, định dạng đường truyền bytea |

## Trạng thái triển khai {#implementation-status}

| Lớp | Trạng thái |
|---|---|
| Các kiểu `Vec<T, N>` / `Mask<N>` | Đã khai báo với các phép toán vector và mặt nạ công khai (`lanes: [T; N]` / `lanes: [Bool; N]`) |
| Các khối `implement SimdElement` cho mọi kiểu nguyên thủy int/float | Đã triển khai |
| Các khai báo `@intrinsic("simd_*")` | Đã khai báo, bao gồm `simd_cmp_lt`/`le`/`gt`/`ge`/`eq`/`ne` |
| **Hạ thấp backend LLVM xuống các phép toán vector `<N x T>`** | **Lùi về vô hướng một làn** — `SimdExtended` hạ thấp xuống các phép toán dự phòng vô hướng `f64` do định dạng đường truyền VBC không mang kiểu phần tử `T` hoặc số làn `N`; các phép lưu vector nhiều làn sẽ dừng đột ngột thay vì âm thầm bỏ qua thao tác ghi |
| Điều phối đặc trưng CPU thời gian chạy `@multiversion` | Chưa triển khai (chỉ phân tích thuộc tính; biên dịch thân hàm đơn đã viết) |
| Dự phòng SWAR cho các mục tiêu không có SIMD | Chưa triển khai (vòng lặp byte vô hướng trong `core.simd.bytes`) |
| Các hàm hỗ trợ quét byte cấp cao (`core.simd.bytes`) | Đã triển khai bằng vòng lặp vô hướng khả chuyển |

## Tham chiếu chéo {#cross-references}

- **[math → tensor](/vi/docs/stdlib/math)** — các phép toán tensor xây dựng trên SIMD/GPU.
- **[intrinsics → simd / gpu / lowlevel](/vi/docs/stdlib/intrinsics)** — các hàm intrinsic cấp thấp hơn.
- **[Ngôn ngữ → thuộc tính](/vi/docs/language/attributes)** — `@multiversion`, `@vectorize`, `@kernel`.
