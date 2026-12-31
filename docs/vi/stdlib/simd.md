---
sidebar_position: 2
title: simd
description: "SIMD khả chuyển — Vec<T,N>, Mask<N>, số học, phép rút gọn, xáo trộn, gather/scatter, GPU."
status: partial
status_detail: "core-tests/simd/bytes ở trạng thái stable dưới trình thông dịch và core-tests/simd/gpu có độ bao phủ trình thông dịch một phần cho các kiểu siêu dữ liệu; việc hạ bậc vector phần cứng và các chứng minh lưu trữ giá trị trả về mảng trên native vẫn đang được theo dõi."
locale: "vi"
canonicalId: "stdlib/simd"
canonicalSha256: "9f8e1b2fd6e9e2fc"
slug: "/vi/docs/stdlib/simd"
---

# `core.simd` — SIMD khả chuyển {#core-simd-portable-simd}

Các kiểu dữ liệu vector hóa với cơ chế điều phối theo nền tảng, siêu dữ liệu
và intrinsic cho kernel GPU, cùng các hàm trợ giúp quét byte khả chuyển.

### Chọn bề mặt SIMD {#choosing-a-simd-surface}

| Nhu cầu | Mô-đun | Lý do |
|---|---|---|
| Tìm kiếm byte, kiểm tra UTF-8, CRC-32C, Base64/Hex | `core.simd.bytes` | Các thủ tục mức byte khả chuyển với độ bao phủ trình thông dịch ổn định |
| Các làn vector và mặt nạ độ rộng cố định khả chuyển | `core.simd` (`Vec<T, N>`, `Mask<N>`) | Số học theo từng làn, xáo trộn, so sánh và phép rút gọn |
| Siêu dữ liệu và intrinsic thiết bị/lưới/bộ đệm GPU | `core.simd.gpu` | Hình học khởi chạy kernel (`Grid`, `GpuBlock`) và bộ mô tả bộ đệm |
| Đại số tuyến tính cấp cao hoặc tensor | [`core.math`](./math.md) (`linalg`, `tensor`) | Phân rã ma trận, khung nhìn theo bước nhảy và đạo hàm tự động |

## Bắt đầu nhanh {#quick-start}

Bắt đầu với `core.simd.bytes` cho các tổng kiểm tra khả chuyển và bộ mã hóa/giải mã bộ đệm:

```verum
mount core.simd.bytes.{crc32c, base64_encode, hex_encode};

fn main() {
    let payload = "123456789";
    assert_eq(crc32c(payload.as_bytes()), 0xE3069283_u32);

    let mut encoded: List<Byte> = List.new();
    let b64_len = base64_encode(&[0xFB_u8, 0xFF_u8], &mut encoded);
    let hex_len = hex_encode(&[0xFB_u8, 0xFF_u8], &mut encoded);
    assert_eq(b64_len, 4);
    assert_eq(hex_len, 4);
}
```

### Phân tầng vành {#ring-layering}

| Mô-đun | Vành | Thành phần phụ thuộc | Nội dung |
|---|---|---|---|
| `core.simd` (`mod.vr`, `gpu.vr`) | **Vành 1 (`platform`, gắn kết)** | Chỉ phần nền tảng & các intrinsic | `SimdElement`, `Vec<T, N>`, `Mask<N>`, các hằng số đặc trưng CPU, cùng các kiểu kernel và intrinsic thiết bị của `core.simd.gpu`. |
| `core.simd.bytes` | **Vành 2 (`data`)** | `core.collections.slice`, `core.encoding.{base64, hex}`, `core.hash.checksum` | Các phép quét byte cấp cao (`find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`), CRC-32C và hàm trợ giúp bộ đệm Base64/Hex. |

:::caution{title="Hỗ trợ thực thi"}
Trình thông dịch khởi tạo và đọc toàn bộ các làn (lane) của một `Vec<T, N>`
thông qua mảng cố định của nó. Các intrinsic số học và rút gọn sử dụng thanh
ghi vô hướng. Quá trình biên dịch mã gốc cũng có thể dừng lại khi chứng minh
vùng lưu trữ của một mảng trả về. Xem các mục khởi tạo và rút gọn bên dưới.
:::

| Tệp | Vành | Nội dung bên trong |
|---|---|---|
| `mod.vr` | Vành 1 | `SimdElement`, `Vec<T, N>`, `Mask<N>`, số học, rút gọn, so sánh, xáo trộn, gather/scatter, hằng số đặc trưng CPU |
| `gpu.vr` | Vành 1 | `GpuDevice`, `GpuBackend`, `GpuConfig`, `GpuBuffer<T>`, `TransferKind`, `Grid`, `GpuBlock`, các intrinsic thiết bị & bộ nhớ dùng chung |
| `bytes.vr` | Vành 2 | `find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`, `crc32c`, các hàm trợ giúp Base64/Hex |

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

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>
    where meta ptr.is_aligned_to(N * T.size)
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
    where meta ptr.is_aligned_to(N * T.size)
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

Yêu cầu `T: SimdElement + Numeric`:

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c, làm tròn một lần
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### Rút gọn {#reduction}

Yêu cầu `T: SimdElement + Numeric`:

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

### So sánh → `Mask<N>` {#comparison-maskn}

Yêu cầu `T: SimdElement + Ord`:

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

| Phép toán mặt nạ | Hành vi |
|---|---|
| `Mask<N>.all() -> Mask<N>` | Tất cả `N` làn đều hoạt động (`true`) |
| `Mask<N>.none() -> Mask<N>` | Không có làn nào hoạt động (`false`) |
| `m.count() -> USize` | Số làn đang hoạt động |
| `m.any() -> Bool` | `true` nếu có ít nhất một làn hoạt động |
| `m.all_active() -> Bool` | `true` nếu mọi làn đều hoạt động |
| `m.and(other: Mask<N>) -> Mask<N>` | Phép AND logic theo từng làn |
| `m.or(other: Mask<N>) -> Mask<N>` | Phép OR logic theo từng làn |
| `m.not() -> Mask<N>` | Phép NOT logic theo từng làn |

---

## Cờ đặc trưng CPU (hằng số thời điểm biên dịch) {#cpu-feature-flags-compile-time-constants}

| Hằng số | Kiểu | Điều kiện mục tiêu |
|---|---|---|
| `HAS_SSE42` | `Bool` | `@cfg(target_feature = "sse4.2")` |
| `HAS_AVX` | `Bool` | `@cfg(target_feature = "avx")` |
| `HAS_AVX2` | `Bool` | `@cfg(target_feature = "avx2")` |
| `HAS_AVX512` | `Bool` | `@cfg(target_feature = "avx512f")` |
| `HAS_NEON` | `Bool` | `@cfg(target_arch = "aarch64")` |

Kiểm soát các nhánh theo kiến trúc bằng `@cfg(target_feature = "...")` (hoặc kiểm tra các hằng số boolean lúc chạy/lúc biên dịch), và sử dụng `load_unaligned` trên các lát cắt tùy ý (chỉ dùng `load_aligned` khi con trỏ thỏa mãn `ptr.is_aligned_to(N * T.size)`):

```verum
mount core.simd.Vec8f;

@cfg(target_feature = "avx2")
fn fast_dot(a: &[Float32], b: &[Float32]) -> Float32 {
    let mut acc = Vec8f.splat(0.0f32);
    let mut i = 0;
    while i + 8 <= a.len() && i + 8 <= b.len() {
        let va = Vec8f.load_unaligned(&a[i] as *const Float32);
        let vb = Vec8f.load_unaligned(&b[i] as *const Float32);
        acc = va.fma(vb, acc);
        i = i + 8;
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

Siêu dữ liệu biên dịch SIMT, các bộ mô tả hình học khởi chạy và các intrinsic
phía thiết bị trong `core.simd.gpu` (Vành 1).

`GpuBackend` liệt kê **các đích biên dịch** (`Cuda | Rocm | Metal | Vulkan`),
chủ ý tách biệt với `core.math.gpu.GPUBackend` (tính khả dụng của thiết bị, bao
gồm cả `SYCL` và `None`). `GpuDevice` và `GpuBuffer<T>` là các bản ghi mô tả
thuần túy — `GpuDevice` **không** phải là một khai báo `context`, và
`GpuBuffer<T>` chỉ mang siêu dữ liệu con trỏ thiết bị thô mà không có phương
thức cấp phát hay truyền dữ liệu phía máy chủ trong `core.simd.gpu`.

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

type Grid     is { public x: Int, public y: Int, public z: Int };
type GpuBlock is { public x: Int, public y: Int, public z: Int };
```

`Grid` và `GpuBlock` phơi bày các trường tọa độ `public`; `GpuDevice`, `GpuConfig` và `GpuBuffer<T>` giữ các trường ở trạng thái riêng tư (khởi tạo `GpuConfig` thông qua các phương thức tạo bên dưới).

### Các hàm hỗ trợ Grid & GpuBlock {#grid-gpublock-helpers}

| Hàm tạo / Phương thức | Chữ ký | Mô tả |
|---|---|---|
| `Grid.d1` | `fn d1(x: Int) -> Grid` | Lưới 1 chiều `(x, 1, 1)` |
| `Grid.d2` | `fn d2(x: Int, y: Int) -> Grid` | Lưới 2 chiều `(x, y, 1)` |
| `Grid.d3` | `fn d3(x: Int, y: Int, z: Int) -> Grid` | Lưới 3 chiều `(x, y, z)` |
| `GpuBlock.d1` | `fn d1(x: Int) -> GpuBlock` | Khối luồng 1 chiều `(x, 1, 1)` |
| `GpuBlock.d2` | `fn d2(x: Int, y: Int) -> GpuBlock` | Khối luồng 2 chiều `(x, y, 1)` |
| `GpuBlock.d3` | `fn d3(x: Int, y: Int, z: Int) -> GpuBlock` | Khối luồng 3 chiều `(x, y, z)` |
| `GpuBlock.total_threads` | `fn total_threads(&self) -> Int` | Trả về `self.x * self.y * self.z` |

### Các hàm tạo cấu hình {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig              // Apple Silicon (32 KiB shared, block 256)
GpuConfig.cuda(sm_version: Int) -> GpuConfig // NVIDIA CUDA (tensor cores >= SM 70, async copy >= SM 80)
GpuConfig.rocm() -> GpuConfig               // AMD ROCm (64 KiB shared, block 256)
GpuConfig.vulkan() -> GpuConfig             // Vulkan SPIR-V (32 KiB shared, block 256)
GpuConfig.auto() -> GpuConfig               // macOS -> metal(), Linux/Windows -> cuda(80)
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

### Các intrinsic bộ nhớ dùng chung {#shared-memory-intrinsics}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr: Int, offset: Int) -> Int
shared_store_i64(ptr: Int, offset: Int, value: Int)
shared_load_f64(ptr: Int, offset: Int) -> Float
shared_store_f64(ptr: Int, offset: Int, value: Float)

shared_atomic_add_i64(ptr: Int, offset: Int, value: Int) -> Int
shared_atomic_add_f64(ptr: Int, offset: Int, value: Float) -> Float
```

### Ví dụ — định nghĩa kernel và cấu hình khởi chạy {#example-kernel-definition-and-launch-configuration}

```verum
mount core.simd.gpu.{
    GpuConfig, Grid, GpuBlock,
    global_thread_id, sync_threads,
    shared_alloc, shared_load_f64, shared_store_f64,
};

@device(gpu)
fn vec_add(a: &[Float], b: &[Float], c: &mut [Float], n: Int) {
    let i = global_thread_id();
    if i < n {
        c[i] = a[i] + b[i];
    }
}

fn plan_launch(len: Int) -> (GpuConfig, Grid, GpuBlock) {
    let cfg = GpuConfig.auto();
    let block = GpuBlock.d1(256);
    let blocks = (len + block.total_threads() - 1) / block.total_threads();
    (cfg, Grid.d1(blocks), block)
}
```

:::note{title="Bộ nhớ thiết bị phía máy chủ và điều phối kernel"}
`core.simd.gpu` chỉ định nghĩa các đích biên dịch, hình học khởi chạy và
các intrinsic luồng/bộ nhớ dùng chung phía thiết bị — mô-đun này không cung
cấp cấp phát bộ đệm phía máy chủ (`GpuBuffer` không có hàm tạo hay phương thức
truyền dữ liệu) hoặc cú pháp khởi chạy ba dấu ngoặc nhọn (`<<<...>>>`, không
thuộc `grammar/verum.ebnf`). Để xem các intrinsic bộ nhớ GPU, luồng và đồ thị
cấp thấp phía máy chủ, xem [`core.intrinsics.gpu`](/vi/docs/stdlib/intrinsics#gpu).
:::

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

// Chuỗi con — tìm kiếm vô hướng dựa trên find_byte
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// Xác thực UTF-8
is_valid_utf8(bytes: &[Byte]) -> Bool

// Bỏ qua ký tự cấu trúc JSON / khoảng trắng
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> UInt32
crc32c_update(prev: UInt32, bytes: &[Byte]) -> UInt32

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

| Lớp | Trạng thái | Bộ kiểm thử |
|---|---|---|
| `core.simd` (`Vec<T, N>`, `Mask<N>`, `SimdElement`) | `unverified` — đã khai báo với các phép toán vector/mặt nạ công khai; backend LLVM hiện hạ thấp `SimdExtended` qua dự phòng vô hướng một làn | — |
| `core.simd.gpu` | `partial` — các kiểu dữ liệu đại số thuần dữ liệu, hàm tạo cấu hình và khai báo intrinsic thiết bị | [`core-tests/simd/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/gpu) |
| `core.simd.bytes` (Vành 2) | `stable` — quét byte vô hướng khả chuyển, xác thực UTF-8, CRC-32C, hàm hỗ trợ Base64/Hex | [`core-tests/simd/bytes`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/bytes) |
| Điều phối đặc trưng CPU thời gian chạy `@multiversion` | Chưa triển khai — được phân tích cú pháp và giữ lại trên khai báo; biên dịch thân hàm đơn đã viết | — |

## Tham chiếu chéo {#cross-references}

- **[math → tensor](/vi/docs/stdlib/math)** — các phép toán tensor xây dựng trên SIMD/GPU.
- **[intrinsics → simd / gpu / lowlevel](/vi/docs/stdlib/intrinsics)** — các hàm intrinsic cấp thấp hơn.
- **[Ngôn ngữ → thuộc tính](/vi/docs/language/attributes)** — `@multiversion`, `@vectorize`, `@kernel`.
