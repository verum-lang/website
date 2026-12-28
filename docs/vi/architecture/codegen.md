---
sidebar_position: 6
title: "Sinh mã"
description: "Tài liệu Verum: Sinh mã."
locale: "vi"
canonicalId: "architecture/codegen"
canonicalSha256: "2749d85b20fe941c"
slug: "/vi/docs/architecture/codegen"
---

# Sinh mã {#code-generation}

`verum_codegen` dịch mã byte VBC sang mã máy gốc thông qua hai backend
AOT: **LLVM** cho biên dịch CPU trước khi chạy (Tầng 1), và **MLIR**
cho nhánh GPU (các hàm `@device(gpu)` và kernel tensor). Hai **tầng
thực thi sản xuất** của Verum là trình thông dịch VBC Tầng 0 và các tệp
nhị phân gốc biên dịch AOT Tầng 1. Các chế độ JIT thử nghiệm
(`CompilationMode::Jit` qua LLVM `ExecutionEngine` và
`CompilationMode::MlirJit` qua MLIR `ExecutionEngine`) tồn tại phục vụ
phát triển tương tác và nạp nóng (hot-reload), không dùng để phát hành
tệp thực thi sản xuất.

## Bắt đầu nhanh {#quick-start}

Chạy một vòng lặp thuần túy số học được hạ bậc giống hệt nhau từ VBC qua trình thông dịch Tầng 0 và backend LLVM Tầng 1:

```verum
/// Pure numeric kernel lowered identically from VBC to Tier 0 interpreter and Tier 1 LLVM IR.
fn horner(coeffs: &List<Int>, x: Int) -> Int {
    let mut acc = 0;
    for c in coeffs {
        acc = acc * x + *c;
    }
    acc
}

fn main() {
    // 2*x^2 + 3*x + 5 at x = 4 => 32 + 12 + 5 = 49
    let coeffs = [2, 3, 5];
    let y = horner(&coeffs, 4);
    assert_eq(y, 49);
    print(f"codegen horner(4) = {y}");
}
```

## Backend LLVM {#llvm-backend}

Nằm trong `verum_codegen::llvm`. Được tổ chức theo từng mảng chức năng:
hạ bậc lệnh (`instruction.rs` và `instruction/`), dịch VBC
(`vbc_lowering.rs`), các liên kết nội tại thuộc quyền phát mã
(`native_intrinsic.rs`), các hàm trợ giúp IR thời chạy (`runtime.rs`),
cầu nối FFI (`ffi.rs`), ánh xạ nội tại tensor / SIMD (`tensor_ir.rs`,
`simd.rs`), IR đặc thù nền tảng (`platform_ir.rs`), sổ đăng ký syscall
(`syscall_registry.rs`), và kiểm soát theo bộ ba đích
(`target_triple.rs`).

### VBC → LLVM IR {#vbc-llvm-ir}

`vbc_lowering.rs` duyệt các hàm VBC và phát ra LLVM IR:

- **Giá trị** trở thành các thanh ghi SSA.
- **Luồng điều khiển** ánh xạ sang các khối cơ bản LLVM + `br` / `br-cond`.
- **Lời gọi hàm** ánh xạ sang `call` / `invoke` (lệnh sau dành cho các
  ngữ cảnh truyền ngoại lệ).
- **Kiểm tra CBGR** hạ bậc thành chuỗi nạp-so sánh-rẽ nhánh đối chiếu
  với `header.generation` tại `[ptr - 24]`, sau đó được các lượt tối ưu
  của LLVM tối ưu hóa.
- **Các opcode khối lập phương (cubical)** hạ bậc thành lệnh đồng nhất /
  noop (xóa bỏ chứng minh).

### Hạ bậc nội tại VBC và các mô-đun LLVM `.ll` {#vbc-intrinsic-lowering-and-llvm-ll-modules}

Verum áp đặt một ranh giới mã nguồn nghiêm ngặt trên mọi tầng thực thi:
**tuyệt đối không có shim C/C++ do dự án tự viết hay lớp trung gian C
đã biên dịch nào** cài đặt các phép nguyên thủy của ngôn ngữ hoặc thư
viện chuẩn Verum.

- Sổ đăng ký nội tại VBC (`crates/verum_vbc/src/intrinsics/`) nắm giữ
  định danh chuẩn của mọi phép nguyên thủy.
- Trình thông dịch Tầng 0 thực thi trực tiếp từng phép nguyên thủy qua bộ
  xử lý điều phối VBC của nó.
- Backend LLVM Tầng 1 hạ bậc trực tiếp từng thao tác VBC thành lệnh máy
  đích, LLVM IR được dựng bằng mã nguồn, hoặc các mô-đun nội tại LLVM
  IR nhúng (`.ll`).
- `crates/verum_codegen/src/llvm/native_intrinsic.rs`
  (`NativeIntrinsicImplementations`) gắn kết từng định danh nội tại
  chuẩn với thân hàm gốc được phát ra, đồng thời cưỡng chế khớp chính
  xác ABI hàm LLVM và tính duy nhất một chủ sở hữu.

Các hàm runtime cấp thấp phức tạp cần viết IR thủ công nằm dưới dạng
các mô-đun LLVM IR nhúng tại `crates/verum_codegen/src/llvm/` và được
liên kết trực tiếp vào mô-đun hạ bậc:

| Mô-đun LLVM `.ll` | Mục đích | Mô-đun nạp |
|-------------------|----------|------------|
| `context_slots.ll` | Tra cứu khe ngữ cảnh runtime VBC và gắn kết khung | `platform_ir.rs` |
| `float_math.ll` | Các hàm nội tại toán học dấu phẩy động | `instruction/float_math.rs` |
| `x25519.ll` | Số học vô hướng đường cong elliptic X25519 | `instruction/x25519.rs` |
| `linux_signal.ll` | Mã keo xử lý theo dõi tín hiệu nhân Linux (syscall trực tiếp, bộ đếm nguyên tử) | `linux_signal.rs` |
| `static_initialization.ll` | Điều phối khởi tạo một lần cho các biến tĩnh mô-đun | `static_initialization.rs` |
| `recording_guards.ll` | Các chốt bảo vệ ghi nhận đạo hàm tự động | `recording_guards.rs` |
| `dense_hessian.ll` | Các hàm trợ giúp Hessian đặc cho đạo hàm tự động | `dense_hessian.rs` |
| `reverse_tape.ll` | Ghi nhận băng đạo hàm tự động chế độ ngược vô hướng và phát lại VJP | `dense_hessian.rs` |

Xem **[Các hợp đồng nội tại và ABI](/vi/docs/architecture/intrinsic-and-abi-contracts)**
để biết đầy đủ thẩm quyền điều phối nội tại, quy tắc mang giá trị tham
chiếu trả về và các hợp đồng bộ đệm byte FFI.

### Kiểm soát theo bộ ba đích (hợp đồng biên dịch chéo) {#target-triple-gating-cross-compilation-contract}

Mọi quyết định đặc thù nền tảng khi phát LLVM IR — số hiệu syscall, bố
cục `sockaddr`, tên hàm errno, hằng số tùy chọn socket, hạ bậc futex
gốc và ngưỡng hợp lệ con trỏ heap — đều đọc `module.get_triple()`
(**bộ ba đích**), **không bao giờ** dùng chỉ thị `#[cfg(target_os = "...")]`
của máy chủ biên dịch. Các cổng `cfg` của máy chủ gắn chặt vào thời
điểm chính `verum_codegen` được biên dịch và âm thầm biên dịch sai các
bản dựng chéo (ví dụ: phát ra lời gọi `libSystem` của Darwin vào tệp nhị
phân Linux hoặc lệnh `syscall` của Linux vào tệp nhị phân macOS).

API kiểm tra chuẩn nằm trong
`crates/verum_codegen/src/llvm/target_triple.rs`:

- **Các vị từ mô-đun LLVM** (đọc `module.get_triple()`):
  `target_is_linux`, `target_is_darwin`, `target_is_windows`,
  `target_is_freebsd`, `target_is_bsd`, `target_is_aarch64`,
  `target_is_x86_64`, `target_supports_native_futex`, và `heap_floor`.
- **Các vị từ chuỗi bộ ba thô** (dành cho cấu hình trình liên kết và
  trình điều khiển trước khi có mô-đun): `triple_str_is_linux`,
  `triple_str_is_darwin`, `triple_str_is_windows`,
  `triple_str_is_freebsd`, `triple_str_is_bsd`, và
  `triple_str_os_family`.

### Lưu trữ kết quả lời gọi mảng {#storage-of-array-call-results}

Kiểu kết quả kích thước cố định `[T; N]` chỉ định kiểu phần tử và độ
dài của nó. Giá trị trả về có thể dùng lưu trữ danh sách hoặc lưu trữ
số đóng gói, tùy thuộc vào bộ tạo được chọn. Cả ràng buộc lời gọi suy
diễn kiểu lẫn khai báo kiểu tường minh đều bảo toàn sự phân biệt này:
riêng chữ ký hàm không tự chọn phép nạp đóng gói hay sao chép kết quả
vào một bộ đệm liền kề.

Quá trình hạ bậc gốc kiểm tra thân hàm thực thi cuối cùng được chọn
cho lời gọi. Nó có thể lần theo các phép cấp phát thẳng hàng và phép
chuyển giá trị được hỗ trợ tới thanh ghi trả về, phân biệt kết quả dạng
danh sách và dạng đóng gói ngay cả khi hai hàm có chữ ký mảng giống hệt
nhau. Phép lập chỉ mục, gán theo chỉ mục và lấy độ dài đều sử dụng cùng
bằng chứng lưu trữ này. Cờ đánh dấu có thân mã nguồn của một khai báo
chỉ xác nhận sự hiện diện của thân hàm, không xác nhận bố cục vật lý của
kết quả.

Phân tích này mang tính bảo thủ. Các bộ tạo chưa rõ, kết quả chuyển tiếp
từ một lời gọi khác, các đường trả về hỗn hợp và quyền sở hữu mơ hồ của
thân hàm được chọn đều không cung cấp bằng chứng lưu trữ. Kết quả mảng
đóng gói hoặc chưa rõ trong một hàm có truy cập phần tử hoặc độ dài
tổng quát cùng luồng điều khiển chưa được hỗ trợ — bao gồm rẽ nhánh và
vòng lặp — sẽ khiến biên dịch gốc thất bại. Một hàm kết hợp tham số
mảng cố định (kể cả tham chiếu tới nó) với truy cập phần tử hoặc độ dài
tổng quát cũng bị từ chối cho tới khi lưu trữ đối số của nó được xác
lập. Các từ chối này báo lỗi `Unproven native array storage`; chúng không
thể được thay thế bằng một stub trả về không thành công giả tạo.

Phần cài đặt nằm trong `crates/verum_vbc/src/codegen/statements.rs` và
`crates/verum_codegen/src/llvm/array_storage.rs::selected_source_returns`.
Các kiểm soát ở mức mã nguồn và mã byte đã giải mã bao phủ các ràng buộc
kết quả `Byte`, `UInt32` và `Float` cả dạng suy diễn lẫn tường minh cho
cả bộ tạo danh sách và bộ tạo đóng gói, bao gồm lập chỉ mục, biến đổi
và độ dài. Các phép kiểm tra trình thông dịch thông thường cũng bao phủ
[chuyển đổi thứ tự byte (endian)](/vi/docs/stdlib/intrinsics#byte-conversion-limitations)
và một [đầu vào đáp án chuẩn SHA-256](/vi/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests).
Những kết quả này không chứng minh cho các phép chuyển đổi tổng quát tại
ranh giới lời gọi hay một tệp thực thi AOT đã triển khai. Việc trả về
một mảng đóng gói dưới dạng danh sách có thể mở rộng vẫn là một
[chuyển đổi riêng với các giới hạn riêng](/vi/docs/language/types#returning-an-array-as-a-list).

### Hỗ trợ thời chạy {#runtime-support}

`runtime.rs` sinh ra:
- Các hàm trợ giúp CBGR (đường dẫn nhanh mở mã nội tuyến; đường dẫn
  chậm được phát ra thành các hàm trợ giúp IR trong cùng mô-đun).
- `Heap.new(value)` sử dụng bộ cấp phát heap. Các hàm trợ giúp cấp phát
  của hệ điều hành là `verum_os_alloc` và `verum_os_free`. Cả hai được
  `platform_ir.rs` phát ra dựa trên `mmap` / `munmap` trên Unix và
  `VirtualAlloc` / `VirtualFree` trên Windows. Các hàm trợ giúp này cài
  đặt ranh giới hệ điều hành của bộ cấp phát; chúng không xác lập tập
  phụ thuộc của toàn bộ tệp thực thi — xem
  **[kiến trúc không phụ thuộc libc](/vi/docs/architecture/no-libc-architecture)**.
- Các phép nguyên thủy ngăn xếp ngữ cảnh (đẩy, lấy ra, tra cứu).
- Cơ chế panic và tháo ngăn xếp (unwind).

### Cầu nối FFI {#ffi-trampolines}

`ffi.rs` phát ra các cầu nối (trampoline) cho các hàm `extern "C"`:
- Chuyển đổi đối số (kiểu Verum ↔ kiểu C).
- Xử lý giá trị trả về.
- Chuyển đổi ngoại lệ (errno / mã trả về của C → `Result` của Verum).
- Bảo vệ CBGR cho các con trỏ đi ra ngoài (được bọc thành `&unsafe T`).

### Tensor và SIMD {#tensor-and-simd}

`tensor_ir.rs` và `simd.rs` ánh xạ các opcode tensor và SIMD sang LLVM
IR và các hàm nội tại nền tảng — SSE / AVX / AVX-512 trên x86_64, NEON
trên aarch64, và phương án dự phòng vô hướng trên các đích khác. Các
phép toán tensor có dạng hợp nhất trên đích (flash attention, layer norm,
RMS norm, …) được giữ nguyên thành một op VBC duy nhất xuyên suốt toàn
bộ đường ống để có thể phát ra trực tiếp các hàm nội tại đích thay vì
phải dựng lại từ các vòng lặp sơ khai.

### GPU (Metal) {#gpu-metal}

`metal_ir.rs` phát ra IR ngôn ngữ đổ bóng Metal cho các hàm `@kernel`.

### Hợp ngữ nội tuyến {#inline-assembly}

`asm.rs` hạ bậc trực tiếp thuộc tính `@asm(...)` và các lời gọi hợp ngữ
nội tuyến của Verum xuống hợp ngữ nội tuyến LLVM cho các kernel và
trình điều khiển, với các mẫu lệnh đặc thù theo đích đi kèm
`@cfg(target_arch = ...)` và `@llvm_only(...)`:

```verum
@inline(always)
@llvm_only(reason = "inline assembly")
@asm("mov {0}, cr0")
public unsafe fn read_cr0() -> UInt64;

fn spin_hint() {
    unsafe {
        @cfg(target_arch = "x86_64")  { @asm("pause"); }
        @cfg(target_arch = "aarch64") { @asm("yield"); }
    }
}
```

Bố cục trường bit (bitfield) được xử lý bởi `bitfield.rs` cho I/O ánh
xạ bộ nhớ, đi cùng `mmio.rs` và `interrupt.rs`.

## Backend MLIR {#mlir-backend}

Nằm trong `verum_codegen::mlir`. Backend này xử lý nhánh GPU (các hàm
`@device(gpu)` và kernel tensor). Backend LLVM đảm nhiệm AOT trên CPU;
MLIR nắm quyền toàn bộ họ đích GPU.

Trong các bản dựng AOT sản xuất (`verum build`), MLIR chạy hoàn toàn
trước thời điểm chạy — các kernel GPU được biên dịch sang IR đích của
chúng (PTX, HSACO, SPIR-V hoặc Metal AIR) và được nhúng vào tệp thực thi
cuối cùng. Runtime tra cứu kernel theo ID và khởi chạy nó mà không gọi
MLIR.

### Ngăn xếp phương ngữ {#dialect-stack}

VBC hạ bậc từng bước qua một thang phương ngữ cố định:

```mermaid
flowchart TD
    VBC[["VBC TensorExtended / GPU opcodes"]]
    VT["verum.tensor<br/><i>tùy chỉnh · bảo toàn ngữ nghĩa Verum</i>"]
    LINALG["linalg<br/><i>matmul · conv · reduce · ...</i>"]
    GPU[gpu]
    VEC[vector]
    SCF[scf]
    ARITH["arith / memref"]
    NVVM["nvvm<br/><i>PTX</i>"]
    ROCDL["rocdl<br/><i>HSACO</i>"]
    SPIRV["spirv<br/><i>SPIR-V</i>"]
    AIR["air<br/><i>Metal</i>"]

    VBC --> VT --> LINALG
    LINALG --> GPU
    LINALG --> VEC
    LINALG --> SCF
    LINALG --> ARITH
    GPU --> NVVM
    VEC --> ROCDL
    SCF --> SPIRV
    ARITH --> AIR
```

Các lượt biến đổi trong `passes/` điều khiển từng bước hạ bậc. Các
phương ngữ chuẩn (`arith`, `cf`, `math`, `memref`) đảm nhận phần kết nối
cơ bản; `verum.tensor` giữ thông tin hình dạng bậc cao đủ lâu để các
lượt hợp nhất (fusion) chạy xong trước khi hạ xuống `linalg`.

### Ánh xạ VBC → phương ngữ (chọn lọc) {#vbc-dialect-mapping-selected}

Mọi phép toán tensor đi qua opcode chính `TensorExtended` (`0xFC`),
điều phối theo byte thứ hai `TensorSubOpcode` được định nghĩa trong
`crates/verum_vbc/src/instruction.rs`. Các phép toán tràn trong
`TensorExtSubOpcode` sử dụng byte thoát dành riêng
`TENSOR_EXT_ESCAPE_SUB_OP = 0xFF` trong một khung có tiền tố độ dài
(`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`, được
biểu diễn bên dưới bằng tiền tố opcode `0xFC 0xFF <ext_sub_op>`):

| Sub-opcode VBC (`TensorExtended`, `0xFC`) | Mã hóa | Op `verum.tensor` / MLIR | Hạ bậc đích |
|-------------------------------------------|--------|--------------------------|-------------|
| `TensorSubOpcode::MatmulFromArgs` | `0xFC 0x15` | `linalg.matmul` | `nvvm.mma` / `gpu.wmma` |
| `TensorSubOpcode::Conv` | `0xFC 0xF5` | `linalg.conv_2d_nhwc` | GEMM ngầm |
| `TensorSubOpcode::BatchMatmul` | `0xFC 0xF6` | `linalg.batch_matmul` | MMA / WMMA theo lô |
| `TensorSubOpcode::Einsum` | `0xFC 0xF7` | `linalg.generic` | thu gọn đặc thù đích |
| `TensorSubOpcode::Softmax` | `0xFC 0xFD` | `scf.for` + `arith` | softmax trực tuyến |
| `TensorSubOpcode::LayerNorm` | `0xFC 0xFE` | tùy chỉnh | kernel hợp nhất |
| `TensorSubOpcode::BatchNorm` | `0xFC 0xB9` | tùy chỉnh | kernel hợp nhất |
| `TensorExtSubOpcode::RmsNorm` | `0xFC 0xFF 0x00` | tùy chỉnh | kernel hợp nhất |
| `TensorExtSubOpcode::FlashAttention` | `0xFC 0xFF 0x01` | `verum.tensor.flash_attention` | hàm nội tại hãng phần cứng |

Flash attention (`TensorExtSubOpcode::FlashAttention`, `0xFC 0xFF 0x01`)
giữ nguyên thành một op `verum.tensor.flash_attention` duy nhất xuyên
suốt tới đích — bước hạ bậc phát ra trực tiếp các hàm nội tại của hãng
phần cứng thay vì dựng lại mẫu từ `linalg`.

### Các đích GPU {#gpu-targets}

Bốn backend dùng chung đường ống MLIR. Ánh xạ chuẩn là enum `GpuTarget`
trong `crates/verum_codegen/src/mlir/vbc_lowering.rs` — mỗi hàng dưới
đây là một hình chiếu trực tiếp từ các bộ truy cập `target_triple()` /
`dialect()` / `memory_space()` của enum đó:

| Đích | Bộ ba đích MLIR | Phương ngữ chính | Không gian bộ nhớ memref |
|------|-----------------|------------------|------------------------|
| CUDA (NVIDIA) | `nvptx64-nvidia-cuda` | `nvvm` | 1 (toàn cục thiết bị) |
| ROCm (AMD) | `amdgpu-amd-amdhsa` | `rocdl` | 1 (toàn cục thiết bị) |
| Vulkan | `spirv64-unknown-vulkan` | `spirv` | 0 (dùng chung với host) |
| Metal (Apple) | `air64-apple-macos` | `metal` | 0 (dùng chung với host) |

Hai phân hoạch tự nhiên trên bề mặt `GpuTarget`:

* **Bộ nhớ toàn cục thiết bị** (`memory_space == 1`): CUDA + ROCm. Các
  đích này mang một không gian địa chỉ thiết bị tách biệt; các thuộc
  tính memref ghim các vùng cấp phát vào bộ nhớ toàn cục của thiết bị.
* **Bộ nhớ dùng chung với host** (`memory_space == 0`): Vulkan + Metal.
  Không gian địa chỉ 0 là mặc định; mô hình dùng chung với host cho phép
  CPU và GPU truy cập cùng một vùng cấp phát mà không cần sao chép
  tường minh. Một phân loại sai trên trục này sẽ âm thầm biên dịch sai
  các thuộc tính memref — điều này được ghim chặt bởi bài kiểm thử
  `meta_pin_gpu_target_round_trip_unique_and_classification` trong
  `crates/verum_codegen/src/mlir/vbc_lowering.rs`.

Kích thước tile của phép nhân ma trận (matmul) được chọn trong quá trình
hạ bậc GPU bằng MLIR dựa trên năng lực thiết bị được phát hiện thay vì
khai báo tĩnh theo từng đích — các con số biến thiên theo phiên bản SM
của CUDA, biến thể CDNA của ROCm, trình điều khiển Vulkan và họ GPU
Metal, nên không thể liệt kê thành một bảng mỗi đích một hàng.

### Biên dịch AOT {#aot-compilation}

`aot/` chạy toàn bộ đường ống các lượt biến đổi và phát ra một tệp đối
tượng được liên kết song hành với mã máy chủ do LLVM tạo ra. Mọi kernel
GPU trong một tệp nhị phân sản xuất Verum đều được sinh ra theo cách này
— trong quá trình `verum build`, không bao giờ tại thời điểm chạy. Đầu
ra là tệp nhị phân đặc thù đích (PTX, HSACO, SPIR-V hoặc Metal AIR)
được nhúng vào tệp thực thi cuối cùng và được runtime nạp khi khởi chạy
kernel lần đầu.

### Bộ nhớ đệm {#caching}

Các tệp nhị phân kernel đã biên dịch được lưu đệm theo khóa
`(vbc_fingerprint, target, opt_level)` để một lần dựng tăng dần chỉ
chạm tới những kernel có VBC thực sự thay đổi. Chi phí biên dịch kernel
ở lần dựng đầu chỉ phải trả một lần cho mỗi lần sửa, không phải cho mỗi
lần chạy chương trình.

### Tại sao JIT không phải một tầng thực thi sản xuất {#why-jit-is-not-a-production-execution-tier}

Hai tầng thực thi **sản xuất** của Verum là trình thông dịch VBC Tầng 0
và tệp nhị phân gốc biên dịch AOT Tầng 1. Các chế độ JIT thử nghiệm tồn
tại trong trình biên dịch — `CompilationMode::Jit`
(`verum_compiler::pipeline::llvm_lowering::execute_llvm_jit`) sử dụng
`ExecutionEngine` của LLVM, và `CompilationMode::MlirJit`
(`crates/verum_codegen/src/mlir/jit/`) sử dụng `ExecutionEngine` của
MLIR — hướng tới nạp nóng tương tác và phát triển tăng dần, *không* dùng
để phát hành mã sản xuất.

Lý do giữ JIT nằm ngoài danh sách tầng sản xuất:

* Trình thông dịch Tầng 0 vốn đã khởi động trong vài mili-giây và xử lý
  đầy đủ tập lệnh VBC (bao gồm các opcode khối lập phương, HoTT và đạo
  hàm tự động).
* Nhánh AOT Tầng 1 tạo ra mã gốc với đầy đủ tối ưu hóa của LLVM và độ
  trễ khởi động bằng không.
* Thăng hạng JIT thành tầng sản xuất thứ ba sẽ làm phình ma trận kiểm
  chứng backend (trình thông dịch × JIT × AOT, mỗi tầng lại có các phép
  hạ bậc tầng CBGR riêng) mà không phục vụ khối lượng công việc sản xuất
  nào mà hai tầng hiện có chưa bao phủ.

Các điểm vào JIT thử nghiệm chỉ có thể tiếp cận khi chọn tường minh
`CompilationMode::Jit` hoặc `CompilationMode::MlirJit`; các luồng chuẩn
`verum run` và `verum build` lần lượt đi qua trình thông dịch Tầng 0 và
backend AOT Tầng 1.

### Tệp nhị phân GPU {#gpu-binaries}

`crates/verum_codegen/src/mlir/gpu_binary.rs` cung cấp các tiện ích
kiểm tra và xác minh MLIR (`GpuBinary`, `gpu_binaries`,
`outlined_modules`, `verify_emission`) trên các thuộc tính `gpu.binary`
và `#gpu.object` do đường ống hạ bậc GPU phát ra, kiểm tra các mô-đun
thiết bị đã tách biên (outlined) trước khi liên kết mã gốc.

## Hạ bậc đạo hàm tự động {#autodiff-lowering}

Phép lấy đạo hàm tự động có các đường dẫn riêng cho trình biên dịch và
trình thông dịch. Pha [`@differentiable`](/vi/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation)
của trình biên dịch xây dựng các khai báo đạo hàm từ AST mã nguồn. Cơ
chế ghi nhận trên trình thông dịch vô hướng được cài đặt trong
[`autodiff_record.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/autodiff_record.rs),
nơi các phép toán số học được thực thi sẽ đóng góp các thao tác vào một
băng ghi gradient (gradient tape).

Các phương thức số học mã nguồn được chọn sử dụng các lời gọi trình
thông dịch thông thường, bảo toàn các liên kết gradient cho [các đường dẫn bộ nhận và đối số vô hướng được hỗ trợ](/vi/docs/stdlib/math#scalar-gradients-in-the-interpreter).
Đường dẫn này tách biệt với quá trình hạ bậc GPU qua MLIR. AOT trên CPU,
gradient tensor và vi phân kernel GPU đòi hỏi kiểm chứng riêng; các phép
kiểm soát của trình thông dịch vô hướng không chứng minh cho việc hợp
nhất hay hỗ trợ gradient gốc.

## Liên kết {#linking}

`link.rs` điều khiển lớp bọc LLD trong cây mã nguồn
(`verum_llvm_sys::lld`) và định nghĩa cấu hình liên kết **không phụ
thuộc libc** cho từng nền tảng. Các ranh giới runtime AOT được sinh ra
theo yêu cầu gồm:

- **Linux**: `lld` (biến thể ELF). Không libc, không libm, không
  libpthread — các thao tác runtime phải dùng syscall trực tiếp.
- **macOS**: `lld` (biến thể Mach-O) chỉ liên kết `libSystem.B.dylib`,
  ranh giới hệ thống được Apple hỗ trợ.
- **Windows**: `lld-link` chỉ liên kết `ntdll.dll` + `kernel32.dll` —
  không MSVC CRT, không UCRT.
- **FreeBSD**: `lld` (biến thể ELF) với các syscall trực tiếp.
- **Biên dịch chéo**: mọi quyết định sinh mã đặc thù nền tảng đều đọc
  bộ ba **đích** thông qua `target_triple.rs`, không bao giờ dùng
  `#[cfg(target_os)]` của máy chủ — xem
  [kiến trúc không phụ thuộc libc](/vi/docs/architecture/no-libc-architecture)
  để biết điều đó bảo đảm những gì và những gì vẫn còn bỏ ngỏ. `verum`
  **không** đóng gói kèm sysroot hay trình liên kết chéo; bước liên kết
  cuối cùng cần bộ công cụ riêng của đích, được cài đặt tách biệt.

Phương án dự phòng của trình điều khiển biên dịch hiện chưa bật cấu hình
không phụ thuộc libc đầy đủ theo mặc định. Một số thao tác runtime được
sinh ra cũng vẫn giữ lại các lời gọi libc. Hãy kiểm toán tệp thực thi
AOT cuối cùng; sự hiện diện của `NoLibcConfig` không phải bằng chứng cho
thấy mọi liên kết đều tuân thủ. CLI/trình thông dịch trên máy chủ có thể
dùng libc theo yêu cầu tương thích đích sạch riêng biệt của chúng.

Các tùy chọn LTO:
- `thin` (mặc định): nhanh, nội tuyến tốt.
- `full`: chậm hơn, tối ưu hóa xuyên mô-đun ở mức tối đa.

Xem **[kiến trúc không phụ thuộc libc](/vi/docs/architecture/no-libc-architecture)**
để biết bộ quy tắc đầy đủ và quy trình kiểm toán liên kết theo từng nền
tảng (`readelf` / `otool` / `dumpbin`).

## Thông tin gỡ lỗi {#debug-information}

- **DWARF** trên Linux / macOS.
- **PDB** trên Windows.
- Gỡ lỗi ở mức mã nguồn: biến, kiểu, biểu thức.
- **Nhận thức header CBGR**: trình gỡ lỗi có thể in đẹp thế hệ và epoch.

## Bố cục tạo tác {#artefact-layout}

```
target/
├── debug/
│   └── <name>         (tệp thực thi gốc đã biên dịch)
├── release/
│   └── <name>         (tệp thực thi gốc đã tối ưu hóa)
└── cog-vbca/
    └── <name>.vbca    (kho lưu trữ cog biên dịch trước từ `verum cog precompile`)
```

Bản dịch ngược VBC dạng văn bản (`<input>.vbc.txt`) là tùy chọn bật thêm
qua `verum build --emit-vbc` thay vì được phát ra vô điều kiện ở mọi bản
dựng. Các kho lưu trữ cog biên dịch trước (`.vbca`) đóng gói mã byte
VBC và siêu dữ liệu để tái sử dụng xuyên suốt các mô-đun.

## Xem thêm {#see-also}

- **[Các hợp đồng nội tại và ABI](/vi/docs/architecture/intrinsic-and-abi-contracts)**
  — thẩm quyền điều phối nội tại VBC, hạ bậc không shim C và các hợp đồng
  ABI.
- **[Mã byte VBC](/vi/docs/architecture/vbc-bytecode)** — đầu vào cho
  quá trình sinh mã.
- **[Các tầng thực thi](/vi/docs/architecture/runtime-tiers)** — thời điểm
  từng backend chạy.
- **[Kiến trúc không phụ thuộc libc](/vi/docs/architecture/no-libc-architecture)** —
  ranh giới hệ điều hành AOT và kiểm toán liên kết.
- **[Ngôn ngữ → FFI](/vi/docs/language/ffi)** — ranh giới FFI hướng tới
  người dùng.
