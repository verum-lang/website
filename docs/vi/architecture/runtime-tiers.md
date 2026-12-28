---
sidebar_position: 4
title: "Các tầng và hồ sơ thời gian chạy"
description: "Các chế độ thực thi (trình thông dịch so với AOT), các tầng an toàn CBGR và sáu hồ sơ thời gian chạy dùng để tổ chức thư viện chuẩn — kèm đánh dấu rõ phần nào đã được triển khai trên từng trục."
locale: "vi"
canonicalId: "architecture/runtime-tiers"
canonicalSha256: "888d9d6571a0ef0f"
slug: "/vi/docs/architecture/runtime-tiers"
---

# Các tầng và hồ sơ thời gian chạy {#runtime-tiers-and-profiles}

Có ba trục độc lập định hình cách một chương trình Verum chạy. Chúng thường
bị gộp chung với nhau; trang này tách bạch từng trục một.

| Trục | Thứ nó lựa chọn | Nơi cấu hình |
|---|---|---|
| **Chế độ thực thi** | thông dịch VBC so với mã gốc biên dịch trước (AOT) | `--interp` / `--aot`, `[codegen].tier` |
| **Tầng an toàn CBGR** | mức độ kiểm tra an toàn bộ nhớ lúc chạy được sinh ra | Cú pháp tham chiếu và phân tích của trình biên dịch |
| **Hồ sơ thời gian chạy** | tập con nào của runtime mà đích (target) của bạn hỗ trợ được | `@cfg(runtime = "...")` tại thời điểm build |

Phần còn lại của trang trình bày lần lượt từng trục và sau đó mô tả
cách chúng kết hợp với nhau.

## Bắt đầu nhanh {#quick-start}

Thực thi cùng một hạt nhân số học tất định trên Tầng 0 (`verum run --interp`) và Tầng 1 (`verum run --aot`) để xác nhận kết quả giống nhau từng bit giữa các tầng thời gian chạy:

```verum
/// Deterministic workload that produces identical results on Tier 0 (`--interp`) and Tier 1 (`--aot`).
fn dot_product(xs: &List<Int>, ys: &List<Int>) -> Int {
    let mut acc = 0;
    let mut i = 0;
    while i < xs.len() && i < ys.len() {
        acc = acc + xs[i] * ys[i];
        i = i + 1;
    }
    acc
}

fn main() {
    let a = [1, 2, 3, 4];
    let b = [10, 20, 30, 40];
    let dp = dot_product(&a, &b);
    assert_eq(dp, 300);
    print(f"runtime-tiers dot_product = {dp}");
}
```

## Trục 1 — Chế độ thực thi {#axis-1-execution-mode}

Verum cung cấp chế độ thông dịch VBC (mã byte Verum) và biên dịch gốc trước
thời điểm chạy (AOT). `verum check` chỉ kiểm tra mã nguồn mà không thực thi;
nó không phải là tầng thực thi thứ ba.

| Chế độ | Lệnh | Kết quả |
|---|---|---|
| Trình thông dịch | `verum run --interp app.vr` | Biên dịch sang VBC và thực thi trong trình thông dịch. |
| AOT | `verum run --aot app.vr` | Biên dịch tệp thực thi gốc qua LLVM và chạy nó. |
| Chỉ kiểm tra | `verum check app.vr` | Báo cáo chẩn đoán mã nguồn mà không chạy chương trình. |

Khi thực thi dự án, chế độ CLI chỉ định tường minh được ưu tiên hơn
`[codegen].tier`. Giá trị mặc định của dự án là `"aot"`, kể cả khi
mục cấu hình đó hoặc khóa `tier` bị bỏ qua. Đặt `tier = "interpret"` hoặc
truyền `--interp` để chạy dự án qua trình thông dịch. `--release` chỉ chọn
các thiết lập bản build; nó không ghi đè chế độ thực thi đã cấu hình.

Khi gọi trực tiếp một tệp lẻ như `verum run app.vr`, mặc định sẽ dùng
trình thông dịch. Hãy dùng cờ tường minh khi so sánh các backend.

**Giới hạn đã biết:** hành vi giữa trình thông dịch và mã gốc chưa hoàn toàn
tương đương lẫn nhau. Các chuỗi hàm khả gọi tổng quát (generic callable chains),
thông tin kiểu được nhập (imported type information), xử lý panic và dọn dẹp
tài nguyên sở hữu vẫn còn các ca thất bại. Một lần chạy thành công trên trình thông dịch
không kiểm chứng cho chương trình gốc. Các thay đổi trình biên dịch đang chờ xử lý
không phải là bảo đảm tương đương đã phát hành.

### Trình thông dịch — VBC {#interpreter-vbc}

Trình thông dịch VBC thực thi mã byte mà không cần bước biên dịch LLVM.
Nó hữu ích cho phát triển tương tác, REPL và các kiểm tra ở mức mã nguồn.
Chi phí khởi động và thực thi phụ thuộc vào chương trình và lượng mã thư viện
chuẩn mà nó nạp.

Trình thông dịch khai báo giả định tin cậy của mình ngay khi khởi tạo. Một lần nạp
**nới lỏng (lenient)** dành cho mã byte vừa xuất ra từ trình biên dịch trong cùng
tiến trình này; một lần nạp **đã kiểm chứng (validated)** sẽ chạy bộ kiểm tra mã byte
theo từng lệnh cộng với xác minh băm nội dung và băm phụ thuộc đối với mã byte
đến từ đĩa, mạng hoặc một gói lưu trữ cog dùng chung.
Xem **[Mã byte VBC → Ranh giới tin cậy khi nạp mô-đun](/vi/docs/architecture/vbc-bytecode#module-load-trust-boundary)**.

#### Lớp chặn gốc (Native intercept layer) {#native-intercept-layer}

Trình thông dịch phân giải gốc một số lệnh gọi stdlib nhất định trước khi
chạy phần thân mã byte của chúng. Có hai lớp bề mặt đi qua lớp này:

  - *Các bề mặt dạng syscall* — I/O tệp, thao tác biến môi trường, stdin /
    stdout, khởi chạy tiến trình shell, kết nối mạng. Trình thông dịch phục vụ
    các lệnh gọi này thông qua các trình xử lý runtime phía máy chủ (host). Một số
    dùng `std` của Rust và libc, bao gồm cả phần mạng. Điều này được phép đối với
    trình thông dịch trên host, miễn là tuân thủ tính tương thích CLI trên hệ điều hành
    sạch và giữ cùng ngữ nghĩa API như AOT. Việc chặn gốc không đồng nghĩa với một
    syscall trực tiếp; xem [các hợp đồng tách biệt giữa host và AOT](/vi/docs/architecture/no-libc-architecture).
  - *Các hàm tạo stdlib chính tắc* — các hàm tạo quen thuộc có hợp đồng cố định
    (`Path.new`, `Text.new`, `Text.with_capacity`, `Text.from_str`, `Text.from_char`, …).
    Trình thông dịch trả về giá trị chính tắc mà không cần duyệt lại thân stdlib.

Các bề mặt được lớp chặn gốc xử lý:

| Bề mặt | Ví dụ |
|---|---|
| Shell | `sh#"..."`, `sh_check`, `sh` |
| Hệ thống tệp | Các hàm tự do trong `core.io.fs.*` |
| Môi trường | `core.base.env.var`, `set_var`, `remove_var` |
| Stdin | `read_line`, `read_int`, `read_to_end` |
| Path / PathBuf | `Path.new`, `PathBuf.from`, các phương thức gắn liền của path |
| Hàm tạo Text | `Text.new`, `Text.with_capacity`, `Text.from_str`, … |
| Tiến trình | `Process.spawn`, `Command.*` |

Các lệnh chặn này được thiết kế để thực thi cùng hợp đồng API như phần thân
mã byte. Tuy nhiên, kết quả từ trình thông dịch vẫn có thể đi qua một nhánh
triển khai khác với mã gốc; hãy kiểm chứng cả hai khi sự khác biệt này quan trọng.

:::note{title="Tập tính năng dự phòng của trình thông dịch"}

Theo thiết kế, trình thông dịch trả về `NotImplemented` cho ba họ tính năng
đòi hỏi chuỗi công cụ gốc:

- **Điều phối GPU** — việc thực sự khởi chạy hạt nhân `@device(GPU)`. Hãy dùng
  `verum run --aot --gpu` hoặc `verum build` với backend GPU thích hợp
  (`metal`, `cuda`, `rocm`, `vulkan`).
- **Phân giải FFI động** — tra cứu ký hiệu kiểu `dlopen`/`LoadLibrary`. Các khai báo
  `extern "C"` tĩnh được phân giải tại thời điểm liên kết hoạt động bình thường trong AOT.
- **ML `vmap` / `pmap`** — các JIT hạt nhân ánh xạ vectơ/song song.
  Hãy dùng AOT với đường dẫn biên dịch phép toán tensor.

Các tính năng khác cũng đòi hỏi kiểm chứng riêng theo từng backend. Cụ thể,
hãy xem [hợp đồng đánh giá async](/vi/docs/language/async-concurrency#async-functions)
hiện tại.

:::

### AOT — LLVM {#aot-llvm}

Đường dẫn gốc hạ cấp VBC qua LLVM và liên kết thành tệp thực thi.
Hãy dùng nó để đánh giá việc triển khai gốc, quá trình sinh mã và hành vi
tài nguyên. Tối ưu hóa LLVM, hỗ trợ đích và cấu hình liên kết được mô tả
trong [codegen](/vi/docs/architecture/codegen).

**Hành vi đã xác minh:** khi thực thi AOT được yêu cầu tường minh, một lỗi biên
dịch sẽ trả về lỗi thay vì tự động chạy mã nguồn qua trình thông dịch. Để nghiệm thu
bản gốc, hãy kiểm tra mã thoát (exit status) và thông báo chẩn đoán, đồng thời xác nhận
rằng một tệp thực thi mới biên dịch vừa thực sự chạy. Kết quả từ một lần chạy dự phòng
trình thông dịch ở bản build cũ hơn không kiểm chứng cho đường dẫn gốc.

## Biên dịch hai đường dẫn (CPU so với GPU) {#dual-path-compilation-cpu-vs-gpu}

MLIR không phải là một tầng. Nó được dùng **chỉ cho đường dẫn GPU**. Mã CPU
được hạ cấp trực tiếp qua LLVM:

```mermaid
flowchart TD
    VBC[["Mã byte VBC"]]
    CPU["Đường dẫn CPU<br/>VBC → LLVM IR → mã gốc x86_64 / aarch64"]
    GPU["Đường dẫn GPU<br/>VBC → MLIR (verum.tensor → linalg → gpu → …)<br/>→ PTX / HSACO / SPIR-V / Metal"]
    CPUIMPL[/"verum_compiler::pipeline::CompilationPipeline::run_native_compilation<br/>verum_codegen::llvm::VbcToLlvmLowering"/]
    GPUIMPL[/"verum_compiler::pipeline::CompilationPipeline::run_mlir_aot<br/>verum_codegen::mlir::VbcToMlirGpuLowering<br/><b>kích hoạt:</b> @device(GPU) hoặc ngưỡng phép toán tensor"/]

    VBC --> CPU --> CPUIMPL
    VBC --> GPU --> GPUIMPL
```

Xem **[codegen](/vi/docs/architecture/codegen)** để biết ngăn xếp dialect MLIR
và kích thước tile theo từng đích.

## Tại sao có hai chế độ thực thi {#why-two-execution-modes}

Chế độ thông dịch cung cấp một đường dẫn phát triển mà không cần biên dịch gốc;
AOT tạo ra tệp thực thi cho nền tảng đích. Đây là các lựa chọn thực thi CLI
được hỗ trợ. Việc cả hai cùng sẵn có không ngụ ý rằng mọi tính năng ngôn ngữ
đều có độ phủ backend giống hệt nhau.

Một MLIR JIT thử nghiệm được giữ lại cho phát triển nội bộ. Nó không phải là
lựa chọn `--tier` thứ ba. Xem [codegen](/vi/docs/architecture/codegen) để biết
các đường dẫn trình biên dịch và các backend đích.

## Trục 2 — Các tầng an toàn CBGR {#axis-2-cbgr-safety-tiers}

Tính an toàn của tham chiếu độc lập với việc thực thi qua trình thông dịch hay mã gốc.
`ReferenceTier` và `CbgrTier` của trình biên dịch sử dụng ba biến thể:

| Tham chiếu | Tầng trình biên dịch | Nghĩa vụ an toàn |
|---|---|---|
| `&T`, `&mut T` | Tầng 0 | Xác thực CBGR (tham chiếu thế hệ dựa trên quyền năng) lúc chạy tại những nơi phân tích tĩnh không thể loại bỏ. |
| `&checked T`, `&checked mut T` | Tầng 1 | Tính hợp lệ về vòng đời và truy cập được trình biên dịch chứng minh. |
| `&unsafe T`, `&unsafe mut T` | Tầng 2 | Lập trình viên tự cung cấp lập luận an toàn. |

Do đó, một tầng thực thi mang tên “Tầng 1” có nghĩa là biên dịch gốc AOT, trong khi
một tầng tham chiếu mang tên “Tầng 1” có nghĩa là tham chiếu đã được trình biên dịch
chứng minh. Việc chọn AOT không biến mọi tham chiếu thành tham chiếu đã kiểm chứng.

Thư viện chuẩn cũng có một enum chính sách phạm vi toàn bản build trong
`core/runtime/env.vr`, được phơi bày qua `MemoryContext.cbgr_tier`. Bốn cái tên của nó
(`Tier0_Full`, `Tier1_Epoch`, `Tier2_Gen`, và `Tier3_Unchecked`) thuộc về cấu trúc
thời gian chạy đó. Chúng không phải là các lựa chọn theo từng tham chiếu của trình biên
dịch và không nên được dùng để diễn giải `&checked T` hay `&unsafe T`.

### Lựa chọn tầng trong trình biên dịch {#tier-selection-in-the-compiler}

Phân tích CBGR xem xét các dữ kiện về thoát (escape), vòng đời, bí danh (aliasing)
và luồng điều khiển. Một tham chiếu được quản lý có thể được nâng cấp khi các dữ kiện
đó chứng minh rằng các lượt sử dụng nó là an toàn. Nếu phân tích chưa đủ kết luận,
cơ chế kiểm tra lúc chạy sẽ được giữ lại.

`&checked T` biểu thị một yêu cầu chứng minh; `&unsafe T` chuyển giao nghĩa vụ sang
cho lập trình viên. Cả hai chú thích này đều không phải là bảo đảm về quyền sở hữu
hay dọn dẹp tài nguyên. Xem [tham chiếu](/vi/docs/language/references) để biết cú pháp
và các giới hạn vòng đời hiện tại.

## Trục 3 — Các hồ sơ thời gian chạy {#axis-3-runtime-profiles}

Trục thứ ba đặt tên cho **tập con nào của thời gian chạy (runtime)** mà một đoạn mã
dự định sử dụng. Thư viện chuẩn đánh dấu các nhóm này bằng thuộc tính `@cfg(runtime = "…")`.

:::caution{title="Lựa chọn hồ sơ thời gian chạy"}

**Giới hạn đã biết:** thư viện chuẩn chú thích các mô-đun bằng thuộc tính
`@cfg(runtime = "...")`, nhưng `verum_cli` không phơi bày bộ chọn hồ sơ.
`TargetConfig::matches` đánh giá `target_os`, `target_arch`, `target_family`,
`target_pointer_width`, `target_endian`, `target_env`, `target_vendor`, và
`feature`, đồng thời ủy quyền mọi khóa khác cho một ánh xạ `custom` chỉ được điền
thông qua `CompilerOptions::with_cfg_custom`. `verum_cli` không có cờ `--cfg`,
và mục `[build]` trong `Verum.toml` không có trường `runtime` (các trường của nó là
`target`, `opt_level`, `incremental`, `lto`, `codegen_units`, `panic`, `windows_subsystem`, và `strict_codegen`).

Trong quá trình biên dịch trước thư viện chuẩn, `DEFAULT_EXCLUDED_RUNTIMES =
["embedded", "none"]` trong `verum_compiler::module_utils` loại trừ các tệp mang
hai thẻ hồ sơ đó theo giá trị thuộc tính, trong khi bốn hồ sơ còn lại vẫn được
biên dịch vào gói lưu trữ.
:::

| Hồ sơ | Bộ thực thi | Heap | Luồng | Trình điều khiển I/O | Trường hợp sử dụng |
|---|---|---|---|---|---|
| `full` | Đánh cắp công việc (Work-stealing) | Bộ cấp phát hệ thống | Luồng hệ điều hành | `io_uring` / `kqueue` / IOCP | Máy chủ, CLI, ứng dụng desktop |
| `single_thread` | Hợp tác (Cooperative) | Bộ cấp phát hệ thống | Chỉ luồng hiện tại | Reactor đơn luồng | WASM, trình duyệt, nhúng đơn nhân |
| `no_async` | — | Bộ cấp phát hệ thống | Luồng hệ điều hành | POSIX / Windows chặn (blocking) | Công cụ xử lý lô, CLI không dùng future |
| `no_heap` | Hợp tác (Cooperative) | Chỉ ngăn xếp (stack) | Chỉ luồng hiện tại | Chỉ thăm dò (polling) | Thời gian thực, trọng yếu về an toàn |
| `embedded` | — | Chỉ ngăn xếp (stack) | Chỉ luồng hiện tại | Chỉ MMIO / thanh ghi | Vi điều khiển, độc lập không OS |
| `none` | — | Chỉ ngăn xếp (stack) | Chỉ luồng hiện tại | Không có | Không có runtime — `core/sys/no_runtime.vr` |

Việc cưỡng chế hồ sơ tại thời điểm build — chẳng hạn như từ chối liên kết một phép
cấp phát `Heap<T>` bắc cầu dưới `no_heap` — chưa được `verum build` thực hiện.
Viết `runtime = "..."` dưới `[build]` trong `verum.toml` không có tác dụng, và
`core/collections` được biên dịch trên tất cả các hồ sơ không bị loại trừ thay vì
được thay thế bằng một mô-đun `core/stack` tách biệt.

## Bộ lập lịch async {#async-scheduler}

Thời gian chạy sử dụng một bộ thực thi đánh cắp công việc (work-stealing executor):

- **Các luồng worker theo từng nhân**: số lượng mặc định = `num_cpus()`
  (`async_worker_threads = 0` trong `[runtime]`).
- Mỗi worker lấy ra tác vụ mới nhất của mình. Một worker đi đánh cắp (thief) sẽ lấy
  tác vụ cũ nhất. Việc lấy ra thành công sẽ chuyển quyền sở hữu tác vụ cho bên gọi,
  bên này có thể giữ lại tác vụ ngay cả sau khi khe của worker bị hủy. Khi hàng đợi
  cục bộ đầy, thao tác đẩy (push) sẽ trả lại tác vụ vừa gửi cho bên gọi.
- **Hàng đợi toàn cục**: dành cho các tác vụ được sinh ra từ bên ngoài bộ thực thi.
- **Reactor I/O**: một luồng điều khiển `io_uring` (Linux) / `kqueue` (macOS/BSD) / `IOCP` (Windows).

Thời gian chạy tác vụ mang theo ngữ cảnh thực thi xuyên qua các ranh giới tác vụ.
Hãy phân biệt điều này với việc đánh giá trực tiếp `async fn`: một lời gọi tức thì
(eager) không trở thành một tác vụ có thể tạm dừng chỉ vì nó xuất hiện cạnh `.await`.
Xem [async và đồng thời](/vi/docs/language/async-concurrency).

## Bộ nhớ: vùng nhớ CBGR thống nhất {#memory-unified-cbgr-arena}

Mô hình quản lý bộ nhớ dùng siêu dữ liệu CBGR để theo dõi các vùng cấp phát
và tính hợp lệ của tham chiếu. Việc dùng chung mô hình đó không làm cho các giá trị
tùy ý giữa trình thông dịch và mã gốc trở nên tương thích ở mức ABI. Hãy sử dụng
ranh giới nhúng hoặc FFI đã khai báo khi đi qua giữa các thời gian chạy. Xem
[nội bộ cấp phát](/vi/docs/language/memory-model#allocation-internals).

## Lựa chọn chế độ thực thi {#selecting-the-execution-mode}

### Theo từng lần gọi {#per-invocation}

```bash
verum run --interp app.vr
verum run --aot app.vr
verum run --tier interpret app.vr
verum run --tier aot app.vr
verum check app.vr
verum build --release             # build dự án hiện tại
```

`--interp`, `--aot`, và `--tier` là các bộ chọn thay thế cho nhau. Các tên
`--tier` được chấp nhận là `interpret` (cũng như `interpreter`) và `aot`.
`--tier check` bị từ chối: hãy dùng lệnh `check`.

### Theo từng dự án (`verum.toml`) {#per-project-verum-toml}

```toml
[codegen]
tier = "aot"                     # interpret | aot cho verum run
```

Một bộ chọn CLI tường minh sẽ ghi đè giá trị này. Nếu bỏ qua mục này hoặc bỏ qua
khóa `tier`, giá trị mặc định được chọn vẫn là `"aot"`. Các thiết lập cũ hơn
`[profile.dev].tier` và `[profile.release].tier` chỉ được tra cứu khi giá trị
codegen hiệu lực không được nhận dạng; việc bỏ qua khóa không kích hoạt nhánh dự phòng
này. `[build].tier` không phải là thiết lập chế độ thực thi.

Mặc dù mô hình cấu hình cũng nhận dạng `"check"`, `verum run` từ chối
`[codegen].tier = "check"` vì nó không thể thực thi một bản build chỉ kiểm tra.

## Chi phí của một phép kiểm tra CBGR theo chế độ thực thi {#cost-of-a-cbgr-check-by-execution-mode}

Một phép kiểm tra tham chiếu, việc điều phối mã byte và công việc thực sự do
chương trình thực hiện là những chi phí khác nhau. Hãy đo đạc toàn bộ khối lượng
công việc trên backend đã chọn trước khi quyết định liệu việc loại bỏ kiểm tra tham
chiếu có đáng kể hay không.

### Trình thông dịch {#interpreter}

Trình thông dịch thực hiện điều phối lệnh và ghi sổ thời gian chạy. Một phép đo
vi chuẩn (microbenchmark) ở mã gốc cho đường nhanh CBGR không dự báo được chi phí
của một truy cập trường hoặc lời gọi phương thức khi thông dịch.

### AOT {#aot}

Quá trình hạ cấp nhận biết tầng có thể lược bỏ xác thực lúc chạy đối với các tham
chiếu đã được chứng minh. Các kiểm tra tham chiếu được quản lý còn sót lại vẫn thực
hiện xác thực. Lượng công việc được loại bỏ phụ thuộc vào những gì phân tích chứng
minh được cho chương trình đó; nó không phải là một tỷ lệ cố định được chọn theo
hồ sơ debug hay release.

### Chuyển đổi xuyên tầng {#cross-tier-transitions}

Các API nhúng có thể đi qua ranh giới giữa trình thông dịch và mã gốc. Quy ước gọi,
bố cục giá trị và quy tắc vòng đời tham chiếu của chúng phải thống nhất với nhau;
đừng suy luận rằng quá trình chuyển đổi có chi phí bằng không chỉ vì cả hai backend
cùng tiêu thụ VBC.

## Chi phí bộ nhớ qua các tầng {#memory-costs-across-tiers}

Cả hai backend đều dùng mô hình quản lý bộ nhớ của Verum, nhưng quá trình hạ cấp
và biểu diễn thời gian chạy ảnh hưởng đến chi phí cấp phát và truy cập. Hãy đo chuẩn
(benchmark) nền tảng đích và khối lượng công việc thực tế thay vì coi một thời gian
cấp phát hay giải tham chiếu đơn lẻ là một bảo đảm của ngôn ngữ.

### Trạng thái dùng chung so với theo từng tầng {#shared-vs-per-tier-state}

Bộ đệm mã và trạng thái chuyên biệt hóa phụ thuộc vào backend thực thi. API được
chọn sẽ quyết định những tài nguyên thời gian chạy nào được dùng chung. Xem
[môi trường thực thi](/vi/docs/architecture/execution-environment) để biết các
cấu trúc thời gian chạy và [mô hình bộ nhớ](/vi/docs/language/memory-model) để biết
về quyền sở hữu và cấp phát.

## Xem thêm {#see-also}

- **[Mã byte VBC](/vi/docs/architecture/vbc-bytecode)** — biểu diễn trung gian (IR) mà cả hai tầng dùng chung.
- **[Sinh mã (Codegen)](/vi/docs/architecture/codegen)** — đường ống LLVM AOT cùng đường dẫn kép GPU MLIR.
- **[Nội bộ CBGR](/vi/docs/architecture/cbgr-internals)** — tham chiếu qua các tầng, hàng mã thao tác 0x70–0x77.
- **[Thư viện chuẩn → runtime](/vi/docs/stdlib/runtime)** — cấu hình thời gian chạy.
- **[Tham chiếu → verum.toml](/vi/docs/reference/verum-toml)** — `[codegen] tier`, `[profile.*] tier`, `[runtime]`.
