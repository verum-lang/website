---
sidebar_position: 2
title: "Quy trình biên dịch"
description: "Các pha từ đầu đến cuối của trình biên dịch ưu tiên VBC trong Verum — phân tích cú pháp trực tiếp thành AST, đăng ký meta, kiểm chứng, phân tích ngữ nghĩa, hạ bậc VBC, đơn hình hóa, thực thi và liên kết."
locale: "vi"
canonicalId: "architecture/compilation-pipeline"
canonicalSha256: "7c64b6fb07dd72ae"
slug: "/vi/docs/architecture/compilation-pipeline"
---

# Quy trình biên dịch {#compilation-pipeline}

Trình biên dịch có **kiến trúc ưu tiên VBC** (VBC — mã byte Verum):
mọi chương trình đều được hạ bậc xuống mã byte VBC, và VBC được thông
dịch (Tầng 0) hoặc biên dịch thành mã máy gốc thông qua LLVM (Tầng 1).
Việc điều phối nằm trong `verum_compiler::pipeline::CompilationPipeline`.

## Bắt đầu nhanh {#quick-start}

Biên dịch và thực thi một mô-đun đơn tệp với kiểu tinh chỉnh để mọi giai đoạn của đường ống — phân tích cú pháp, phân giải, kiểm tra kiểu, kiểm chứng, hạ bậc VBC và thực thi — chạy thông suốt từ đầu đến cuối:

```verum
/// Single-file target exercising all compiler phases: lex, parse, resolve, typecheck, verify, lower, execute.
type NonZero is Int{!= 0};

fn checked_div(a: Int, b: NonZero) -> Int {
    a / b
}

fn main() {
    let q = checked_div(84, 2);
    assert_eq(q, 42);
    print(f"compilation-pipeline ok: 84 / 2 = {q}");
}
```

## Gỡ lỗi theo pha {#debugging-by-phase}

| Triệu chứng lỗi | Pha của đường ống | Crate phụ trách | Lệnh / cờ chẩn đoán |
|---|---|---|---|
| Lỗi cú pháp / token bất ngờ / từ khóa dành riêng (`E071`) | Pha 1 (Từ vựng & Cú pháp) | `verum_lexer`, `verum_fast_parser` | `verum check --parse-only` |
| `@macro` không xác định, ước lượng meta hoặc literal gắn thẻ | Pha 2–3 (Meta) | `verum_compiler::meta` | `verum check` + `CompileDiag` |
| Lỗi tinh chỉnh / `requires` / `ensures` (`E500`) | Pha 3a (Kiểm chứng) | `verum_verification`, `verum_smt` | `verum verify --dump-smt <DIR>` / `--profile-obligation` |
| Sai lệch kiểu (`E400`), giao thức (`E405`) hoặc mượn (`E312`) | Pha 4 (Ngữ nghĩa) | `verum_types`, `verum_cbgr` | `verum check` / `verum explain E####` |
| Lỗi thoát `&checked T` (`E310`) hoặc kiểm tra CBGR ngoài ý muốn | Pha 4 (Phân tích thoát CBGR) | `verum_cbgr` | `verum analyze --escape` |
| Ngữ cảnh chưa định nghĩa (`E605`) hoặc từ chối `Send`/`Sync` | Pha 4b–4c | `verum_types` | `verum check` |
| Hạ bậc VBC / bẫy trình thông dịch hoặc sinh mã LLVM AOT | Pha 5–7 (Backend) | `verum_vbc`, `verum_codegen` | `verum run --interp` so với `verum build --timings` |

## Hình thái tổng thể {#high-level-shape}

```mermaid
flowchart TD
    SRC[["Mã nguồn (.vr)"]]

    subgraph FE["FRONTEND · các pha 0–4"]
        direction TB
        F0["0 · chuẩn bị stdlib<br/><i>VBC nhúng sẵn, lưu đệm giữa các lần dựng</i>"]
        F1["1 · phân tích từ vựng → phân tích cú pháp<br/><i>verum_fast_parser</i>"]
        F2["2 · bộ đăng ký meta + đăng ký AST"]
        F29["2.9 · cổng an toàn<br/><i>[safety] unsafe/ffi/capability</i>"]
        F3["3 · mở rộng macro + xử lý literal"]
        F3A["3a · kiểm chứng hợp đồng (SMT)"]
        F3B["3b · kiểm tra lại cổng an toàn"]
        F4["4 · phân tích ngữ nghĩa<br/><i>suy diễn kiểu · CBGR</i>"]
        F4A["4a · biên dịch vi phân tự động"]
        F4B["4b · kiểm tra hợp lệ hệ thống ngữ cảnh"]
        F4C["4c · kiểm tra hợp lệ Send/Sync"]
        F4D["4d · phân tích phụ thuộc"]
        F4E["4e · kiểm tra hợp lệ ranh giới FFI"]
        F0 --> F1 --> F2 --> F29 --> F3 --> F3A --> F3B --> F4 --> F4A --> F4B --> F4C --> F4D --> F4E
    end

    subgraph BE["BACKEND VBC · các pha 5–7"]
        direction TB
        B5["5 · sinh mã VBC<br/><i>verum_vbc::codegen</i>"]
        B6["6 · đơn hình hóa VBC"]
        B7{{"7 · thực thi (hai chế độ)"}}
        B7A["Trình thông dịch<br/><i>verum_vbc::interpreter</i>"]
        B7B["AOT<br/><i>VBC → LLVM IR → mã gốc<br/>VBC → MLIR → GPU</i>"]
        B75["7.5 · liên kết cuối (chỉ AOT)"]
        B5 --> B6 --> B7
        B7 --> B7A
        B7 --> B7B
        B7B --> B75
    end

    OUT[["Tệp thực thi (AOT) / kết quả thông dịch"]]

    SRC --> FE
    FE -- "TypedAST" --> BE
    BE --> OUT
```

## Bản đồ các pha {#phase-map}

| # | Pha | Song song? | Tệp chính |
|---|---|---|---|
| 0   | Chuẩn bị stdlib                          | một lần mỗi lần dựng   | `phases/phase0_stdlib.rs` |
| 1   | Từ vựng & phân tích cú pháp              | theo từng tệp          | `verum_lexer`, `verum_fast_parser` |
| 2   | Bộ đăng ký meta & đăng ký AST            | tuần tự                | `phases/meta_registry_phase.rs` |
| 2.9 | Cổng an toàn                             | theo từng mô-đun       | `phases/safety_gate.rs` — từ chối `unsafe` / `@ffi` dựa trên cấu hình `[safety]` |
| 3   | Mở rộng macro & xử lý literal            | tuần tự                | `phases/macro_expansion.rs` |
| 3a  | Kiểm chứng hợp đồng (SMT)                | theo từng nghĩa vụ     | `phases/contract_verification.rs` (+ `contract_verification_diagnostics.rs`) |
| 3b  | Kiểm tra lại cổng an toàn                | theo từng mô-đun       | Cùng cổng như 2.9, chạy lại bên trong `phase_type_check` để phòng vệ nhiều lớp |
| 4   | Phân tích ngữ nghĩa (kiểu + CBGR)        | theo từng mô-đun       | `verum_types::infer`, `phases/semantic_analysis.rs` |
| 4 (ATS-V) | Kiểm tra kiểu kiến trúc            | theo từng mô-đun       | `pipeline/ats_v_phase.rs` (`CompilationPipeline::phase_ats_v`) — kiểm tra các khai báo `@arch_module(...)` qua `verum_kernel::arch_phase` |
| 4a  | Biên dịch vi phân tự động (autodiff)     | theo từng `@differentiable` | `phases/autodiff_compilation.rs` |
| 4b  | Kiểm tra hợp lệ hệ thống ngữ cảnh        | theo từng hàm          | `phases/context_validation.rs` — kiểm soát bởi `[context].enabled` |
| 4c  | Kiểm tra hợp lệ Send/Sync                | theo từng mô-đun       | `phases/send_sync_validation.rs` |
| 4d  | Phân tích phụ thuộc                      | theo từng mô-đun       | `phases/dependency_analysis.rs` — thực thi hồ sơ đích (`no_std` / `no_alloc`) |
| 4e  | Kiểm tra hợp lệ ranh giới FFI            | theo từng mô-đun       | `phases/ffi_boundary.rs` — kiểm soát bởi `[safety].ffi` |
| 4f  | Phát hiện điểm vào (entry-point)         | một lần mỗi lần dựng   | `phases/entry_detection.rs` — chọn `fn main` hoặc lớp bọc kịch bản (script wrapper) |
| 4g  | Đăng ký hợp đồng đã kiểm chứng           | một lần mỗi lần dựng   | `phases/verified_contract.rs` (+ `phases/proof_verification.rs` / `proof_erasure.rs` cho phần chứng minh) |
| 4h  | Kiểm tra giải trừ cầu nối                | theo từng cầu nối      | `phases/bridge_discharge_check.rs` — giải trừ các tiên đề IOU của Diakrisis |
| 5   | Sinh mã VBC                              | theo từng hàm          | `phases/vbc_codegen.rs`, `verum_vbc::codegen` |
| 5a  | Dựng đồ thị luồng điều khiển (CFG)       | theo từng hàm          | `phases/cfg_constructor.rs` (chỉ nhánh kiểm chứng) |
| 5b  | Mở rộng delegate                         | theo từng hàm          | `phases/delegate_expansion.rs` (nhánh biên dịch) |
| 6   | Đơn hình hóa VBC                         | theo từng chuyên biệt hóa | `phases/vbc_mono.rs` |
| 6a  | Tối ưu hóa (nhánh kiểm chứng)            | theo từng hàm          | `phases/optimization.rs` trên MIR của `phases/mir_lowering.rs` — các nghĩa vụ loại bỏ biên / loại bỏ CBGR / SMT-VC nằm tại đây, KHÔNG trên đường chính |
| 6b  | Pha kiểm chứng                           | theo từng nghĩa vụ     | `phases/verification_phase.rs` — điều phối dải kiểm chứng tăng dần + định tuyến theo năng lực |
| 7   | Thực thi — Tầng 0 (thông dịch)           | theo từng mục tiêu     | `CompilationPipeline::phase_interpret` (`pipeline/interpreter.rs`) |
| 7   | Thực thi — Tầng 1 (AOT)                  | theo từng mục tiêu     | `CompilationPipeline::run_native_compilation` (`pipeline/interpreter.rs`), `phases/codegen_tiers.rs` |
| 7.5 | Liên kết cuối                            | tuần tự                | `phases/linking.rs` + LLD nhúng sẵn |

:::note{title="MIR *không* nằm trong quy trình chính"}
Trình biên dịch có sẵn hạ tầng MIR, nhưng hạ tầng đó chỉ được dùng
bởi các hệ thống con **kiểm chứng** và **tối ưu hóa nâng cao** (sinh
nghĩa vụ SMT, loại bỏ kiểm tra biên nhận biết tinh chỉnh). Đường biên
dịch chính đi thẳng **TypedAST → VBC → thực thi**, không bao giờ đi
qua MIR.
:::

## Pha 0 — Chuẩn bị stdlib {#phase-0-stdlib-preparation}

Quá trình biên dịch thông thường sử dụng siêu dữ liệu thư viện chuẩn
nhúng sẵn để kiểm tra kiểu và kho lưu trữ VBC đã tiền biên dịch để
sinh mã. Các bộ đăng ký mô-đun hoàn chỉnh dựa trên kho lưu trữ có thể
được tái sử dụng trong cùng tiến trình trình biên dịch; một bộ đăng ký
bị giới hạn trong một bao đóng import sẽ không được lưu đệm như một bộ
đăng ký hoàn chỉnh.

Một cây mã nguồn thư viện chuẩn được chọn tường minh sẽ được phân tích
cú pháp và đăng ký trong phiên biên dịch hiện tại, bảo toàn định danh
tệp nguồn của nó. `verum check` nạp các khai báo thư viện chuẩn và
kiểm tra kiểu mà không sinh hay thực thi VBC.

## Pha 1 — Từ vựng & phân tích cú pháp {#phase-1-lexical-parsing}

- Tách từ vựng thông qua `verum_lexer` (bộ quét viết tay thuần không phụ thuộc ngoài với khung ngăn xếp giới hạn O(1)).
- Phân tích cú pháp đệ quy dự đoán thông qua `verum_fast_parser` trực
  tiếp thành AST của trình biên dịch (`verum_ast::Module`).
- Khám phá điểm vào (`main`, `@test`, `@bench`).

Việc phân tích cú pháp ở cấp tệp được song song hóa trên các nhân CPU.

:::note{title="AST trên đường biên dịch so với cây cú pháp bảo toàn thông tin của IDE"}
`verum_fast_parser` phân tích cú pháp trực tiếp thành AST của trình biên
dịch và **không** xây dựng cây cú pháp đỏ-xanh bảo toàn thông tin
(lossless). Các cây đỏ-xanh tăng dần, bảo toàn thông tin
(`verum_parser` / `verum_syntax`, thông qua `LosslessParser` và
`IncrementalDocument`) chỉ dành cho IDE/LSP (`verum_lsp`) và không thuộc
quy trình biên dịch.
:::

## Pha 2 — Bộ đăng ký meta & đăng ký AST {#phase-2-meta-registry-ast-registration}

Đăng ký mọi `@derive`, trình xử lý tagged-literal, thuộc tính `@verify`
và `meta fn` do người dùng định nghĩa vào một `MetaRegistry` toàn cục.
Nhờ vậy Pha 3 trở nên độc lập với thứ tự khai báo — một macro có thể
tham chiếu tới một kiểu được định nghĩa ở phần sau trong cùng tệp.

Các hàm meta tích hợp sẵn ở vị trí biểu thức dạng `@name(...)` được kiểm
tra hợp lệ đối chiếu với bộ đăng ký chính thức duy nhất
`verum_ast::meta_fn`, nơi ghi nhận số đối số của từng tên, kỳ vọng đối
số theo từng vị trí và trạng thái cài đặt. Cả bộ phân tích cú pháp
(`verum_fast_parser`), bộ kiểm tra kiểu (`verum_types`) và bộ sinh mã
VBC (`verum_vbc`) đều tra cứu cùng một bảng này; các thuộc tính khai báo
được kiểm tra hợp lệ riêng. Một hàm meta dành riêng có trạng thái
`Unimplemented` sẽ bị từ chối tại vị trí gọi thay vì được gán kiểu hay
hạ bậc âm thầm.

## Pha 3 — Mở rộng macro & xử lý literal {#phase-3-macro-expansion-literal-processing}

- Macro thủ tục (`@derive`, `meta fn` / `meta name(...)`,
  `@derive_macro`, `@tagged_literal`, và `@interpolation_handler`).
- Phân tích cú pháp tagged-literal (`json#`, `sh#`, `sql#`, `rx#`, `url#`, …).
  Trên quy trình CLI mặc định, `json#` và `sh#` được kiểm tra cấu trúc tại
  thời điểm phân tích cú pháp và `sh#` hạ bậc kèm cơ chế tự động thoát
  đối số shell; các thẻ khác đòi hỏi trình xử lý thời điểm biên dịch tường
  minh hoặc bộ phân tích ở tầng thư viện thay vì bị quy trình tự động từ
  chối (xem **[literal gắn thẻ](/vi/docs/language/tagged-literals)**).
- Thực thi tính vệ sinh (hygiene) cho `quote` / splice / `lift` (xem
  **[siêu lập trình](/vi/docs/language/meta/quote-and-hygiene)**).

Các literal hợp đồng (`contract#"..."`) được phân tích cú pháp tại đây và
kiểm chứng ở Pha 3a.

## Pha 3a — Kiểm chứng hợp đồng {#phase-3a-contract-verification}

```
contract#"""ensures result >= 0"""  →  nghĩa vụ SMT-LIB  →  bộ giải  →  đã kiểm chứng
```

- Thu thập các nghĩa vụ hợp đồng từ các literal `contract#`.
- Dịch sang SMT-LIB thông qua `verum_smt::expr_to_smtlib`.
- Điều phối tới một bộ giải đơn hoặc bộ thực thi danh mục (portfolio
  executor) theo chế độ `@verify(...)` của hàm.
- Làm bản dựng thất bại kèm phản ví dụ khi có vi phạm.

Pha này chạy giữa Pha 3 và Pha 4 vì chứng minh của một hợp đồng có thể
tham chiếu tới các vị từ phản chiếu đã đăng ký ở Pha 2, nhưng phải được
giải trừ trước khi bộ kiểm tra kiểu nhìn thấy hàm được chú thích.

## Pha 4 — Phân tích ngữ nghĩa {#phase-4-semantic-analysis}

Việc tiếp nhận thư viện chuẩn và API trình biên dịch dùng chung cùng sử
dụng một bộ chạy worker kiểm tra mã nguồn có thứ tự. Toàn bộ đồ thị khai
báo được đăng ký trước khi việc kiểm tra bắt đầu. Mỗi chủ sở hữu mã nguồn
nhận trạng thái suy diễn và trạng thái bộ giải riêng; các worker chia sẻ
đồ thị khai báo, không chia sẻ các ràng buộc đã suy diễn. Các lỗi mô-đun
độc lập được thu thập theo thứ tự mã nguồn, kể cả khi việc kiểm tra sử
dụng nhiều worker.

Các bên gọi nhúng cấu hình `CommonPipelineConfig.source_threads` với
giới hạn worker khác không. Giá trị mặc định là một, cho phép ứng dụng
chủ điều phối các yêu cầu biên dịch đồng thời. Quá trình dựng thư viện
chuẩn sử dụng `verum stdlib precompile --threads N`. Các điều khiển này
song song hóa việc kiểm tra mã nguồn; hạ bậc VBC và xuất bản kho lưu trữ
vẫn chạy tuần tự. Dấu vết (trace) của worker giữ nguyên subscriber theo
dõi của bên gọi và ghi rõ tên mô-đun nguồn.

- **Suy diễn kiểu hai chiều** (`verum_types::infer`).
- **Kiểu tinh chỉnh** — được thu hẹp bằng phân tích luồng dữ liệu khi có
  thể; các vị từ chưa giải được sẽ trở thành nghĩa vụ SMT ở pha này.
  `DependentVerifier` chạy tại đây, như một bước con của phân tích ngữ
  nghĩa chứ không phải một pha riêng về sau.
- **Mệnh đề ngữ cảnh** — phân giải `using [...]`; kiểm tra quan hệ kiểu
  con của quyền năng (capability subtyping).
- **Phân tích CBGR (tham chiếu thế hệ dựa trên quyền năng)** — mỗi `&T`
  nhận một chú thích tầng (managed / checked / unsafe) thông qua bộ phân
  tích tham chiếu đa mô-đun được tài liệu hóa trong
  **[nội bộ CBGR](/vi/docs/architecture/cbgr-internals#compile-time-analysis-suite)**.
- **Cầu nối lập phương (Cubical bridge)** — các giá trị `Type.Eq` được
  dịch qua `verum_types::cubical_bridge` thành các hạng tử lập phương
  trước khi hợp nhất (unification).

Các kết quả kiểm chứng cấp cho các pha sau được tạo ra tại đây như
**bước con tinh chỉnh / DependentVerifier của Pha 4**, cùng với bước con
hợp đồng của Pha 3a bao phủ toàn bộ những gì tầng SMT được yêu cầu giải
trừ. Xem
**[quy trình kiểm chứng](/vi/docs/architecture/verification-pipeline)**
để biết chi tiết nội bộ phía bộ giải.

## Pha 4a — Biên dịch vi phân tự động {#phase-4a-autodiff-compilation}

[Pha autodiff](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/autodiff_compilation.rs)
đọc các mô-đun AST nguồn, xây dựng đồ thị tính toán cho các hàm
`@differentiable` được hỗ trợ và phát ra các hàm đạo hàm dưới dạng khai
báo AST. Phép biến đổi trình biên dịch này tách biệt với việc ghi nhận phép
toán vô hướng lúc chạy của trình thông dịch và tách biệt với việc hạ bậc
MLIR GPU.

Xem [vi phân tự động](/vi/docs/stdlib/math#layer-6-automatic-differentiation)
để biết API và [gradient vô hướng trong trình thông dịch](/vi/docs/stdlib/math#scalar-gradients-in-the-interpreter)
để biết hành vi gọi có giới hạn. Một kết quả gradient trong trình thông
dịch không xác thực các hàm đạo hàm đồng hành được sinh ra hay phép vi
phân mã gốc.

## Pha 4b — Kiểm tra hợp lệ hệ thống ngữ cảnh {#phase-4b-context-system-validation}

Kiểm tra hợp lệ rằng mọi mệnh đề `using [...]` đều có `provide` tương
ứng trên mọi đường gọi, thực thi việc suy giảm quyền năng và từ chối các
ngữ cảnh thời gian chạy bị cấm khai báo qua ràng buộc phủ định `!Context`
(chẳng hạn `!Network` hoặc `!Database`; tính thuần khiết tại thời điểm
biên dịch được kiểm tra riêng thông qua các thuộc tính tính toán `pure fn`).

Đồng thời chạy kiểm tra thực thi Send/Sync cho các giá trị đi qua `spawn`.

Các hợp đồng `extern "C"` / `ffi { ... }` được kiểm tra hợp lệ tại đây —
các hợp đồng ranh giới (`memory_effects`, `errors_via`, `@ownership`) phải
nhất quán với chữ ký được khai báo.

Pha 4a và 4b chạy song song sau bước kiểm tra kiểu cốt lõi của Pha 4.

## Pha 5 — Sinh mã VBC {#phase-5-vbc-code-generation}

`phases/vbc_codegen.rs` hạ bậc TypedAST xuống mã byte VBC theo từng hàm.
Mọi hàm trong chương trình — bao gồm cả stdlib — đều kết thúc dưới dạng
VBC.

- **Mã thao tác (Opcodes)**: tập lệnh VBC (xem [mã byte VBC](/vi/docs/architecture/vbc-bytecode)).
- **Mã thao tác CBGR**: hạ bậc nhận biết tầng sẽ phát ra `Ref` /
  `RefMut` cho tham chiếu Tầng 0, `RefChecked` cho Tầng 1 (được trình
  biên dịch chứng minh an toàn), và `RefUnsafe` cho Tầng 2.
- **Xóa bỏ lập phương (Cubical erasure)**: các hạng tử đường đi (path),
  vận chuyển (transport) và univalence hạ bậc thành đồng nhất / không
  thao tác (xóa bỏ chứng minh được bật mặc định qua
  `[codegen] proof_erasure = true`).

## Pha 6 — Đơn hình hóa VBC {#phase-6-vbc-monomorphization}

Các hàm tổng quát (generic) được chuyên biệt hóa theo từng kiểu đối số cụ
thể. Các bản thể hiện trùng lặp được khử trùng thông qua băm cấu trúc,
và bộ nhớ đệm đơn hình hóa (`[codegen] monomorphization_cache = true`)
tái sử dụng các bản chuyên biệt hóa giữa các lần dựng tăng dần.

## Pha 7 — Thực thi (mô hình hai tầng) {#phase-7-execution-two-tier-model}

### Tầng 0 — thông dịch {#tier-0-interpretation}

`phase_interpret` chạy trực tiếp VBC với đầy đủ kiểm tra an toàn. Được
sử dụng cho `verum run app.vr` một tệp, `verum run --interp`,
`verum test --interp`, `verum bench --interp`, mặc định cho các bài kiểm
thử `@property`, thực thi trong Studio, và đánh giá `meta fn` bên trong
các Pha 2–4.

### Tầng 1 — AOT {#tier-1-aot}

`run_native_compilation` hạ bậc VBC → LLVM IR thông qua
`verum_codegen::llvm::VbcToLlvmLowering`, chạy quy trình tối ưu hóa của
LLVM, phát ra các tệp đối tượng và chuyển tiếp cho **Pha 7.5 liên kết**
bên dưới. Được kích hoạt bởi `verum build`, `verum run --aot`, các lần chạy
`verum test` và `verum bench` mặc định, hoặc `[codegen] tier = "aot"`
trong `Verum.toml` (mặc định cho thực thi dự án; đặt
`[codegen] tier = "interpret"` hoặc truyền `--interp` để chạy dự án qua
trình thông dịch; các cờ CLI tường minh ghi đè cấu hình trong manifest).

:::note{title="Hàng rào đồng bộ worker trước LLVM"}
LLVM khởi tạo bộ đăng ký pass ở back-end một cách lười biếng thông qua
các biến tĩnh cục bộ trong hàm. Để giữ cho việc khởi tạo đó không bị
tranh chấp dữ liệu (race-free) trên nhóm pha song song, quy trình sẽ khởi
tạo mục tiêu trên luồng chính trước khi bất kỳ worker nào được sinh ra,
sau đó đặt một rào chắn tỏa ra / hội tụ (fan-out / fan-in) ngay trước
bước sinh mã để mọi worker đã hoàn tất pha trước đó khi chạm tới LLVM.
Điều này giữ cho các lần dựng AOT lặp lại mang tính tất định trên mọi
máy chủ được hỗ trợ.
:::

### Đường dẫn kép: GPU qua MLIR {#dual-path-gpu-via-mlir}

Các hàm được chú thích `@device(GPU)` (hoặc được chọn tự động khi các
phép toán tensor vượt quá ngưỡng chi phí) đi qua
`verum_codegen::mlir::VbcToMlirGpuLowering`: VBC → `verum.tensor` →
`linalg` → `gpu` → PTX / HSACO / SPIR-V / Metal.
**MLIR chỉ được dùng cho GPU** — mã CPU luôn đi qua LLVM.

## Pha 7.5 — Liên kết cuối (chỉ AOT) {#phase-7-5-final-linking-aot-only}

Verum tích hợp **LLD nhúng sẵn** và cũng có các đường dẫn liên kết qua
compiler-driver. Các phụ thuộc cuối cùng tùy thuộc vào đường dẫn được
chọn và đầu vào mục tiêu.

- **Hợp đồng AOT không phụ thuộc libc**: các hàm nội tại runtime được
  phát ra phải dùng syscall trực tiếp trên Linux/FreeBSD, libSystem trên
  macOS, và kernel32/ntdll trên Windows, không có glibc, musl hay
  Windows CRT. Các đường dẫn runtime và trình liên kết hiện tại chưa phải
  tất cả đều thỏa mãn yêu cầu này; hãy kiểm toán đầu ra thực tế.
  Xem **[kiến trúc không phụ thuộc libc](/vi/docs/architecture/no-libc-architecture)**.
- **Các biến thể LLD**: ELF (Linux, FreeBSD), Mach-O (macOS), COFF
  (Windows).
- **LTO**: mỏng (thin) theo mặc định (cấu hình được trong `[linker]` / `[lto]`).
- **Mục tiêu**: x86_64, aarch64, riscv64, wasm32, cùng các hồ sơ nhúng
  như `thumbv7em` và `riscv32imac`.

## Chiến lược song song hóa {#parallelisation-strategy}

| Pha    | Công việc                    | Độ hạt (Granularity)                   |
|--------|------------------------------|----------------------------------------|
| 0      | stdlib                       | một lần mỗi lần dựng                   |
| 1      | phân tích cú pháp            | theo từng tệp                          |
| 2      | bộ đăng ký meta              | tuần tự                                |
| 3      | mở rộng                      | tuần tự                                |
| 3a     | kiểm chứng hợp đồng          | theo từng nghĩa vụ (nhóm SMT)          |
| 4      | ngữ nghĩa + CBGR             | theo từng mô-đun                       |
| 4a     | autodiff                     | theo từng hàm `@differentiable`        |
| 4b     | ngữ cảnh / ffi / Send-Sync   | theo từng hàm                          |
| 5      | sinh mã VBC                  | theo từng hàm                          |
| 6      | đơn hình hóa                 | theo từng chuyên biệt hóa              |
| 7      | thực thi (thông dịch hoặc AOT) | theo từng mục tiêu                   |
| 7.5    | liên kết                     | tuần tự (LTO cần toàn bộ chương trình) |

```mermaid
flowchart TD
    P0["Pha 0 · stdlib<br/><i>một lần</i>"]
    P1["Pha 1 · phân tích cú pháp<br/><i>theo từng tệp</i>"]
    P2["Pha 2 · bộ đăng ký meta<br/><i>tuần tự</i>"]
    P3["Pha 3 · mở rộng<br/><i>tuần tự</i>"]
    P3A["Pha 3a · kiểm chứng hợp đồng<br/><i>theo từng nghĩa vụ, nhóm SMT</i>"]
    P4["Pha 4 · ngữ nghĩa + CBGR<br/><i>theo từng mô-đun</i>"]
    P4A["4a · autodiff"]
    P4B["4b · ngữ cảnh / ffi / Send-Sync"]
    P5["Pha 5 · sinh mã VBC<br/><i>theo từng hàm</i>"]
    P6["Pha 6 · đơn hình hóa<br/><i>theo từng chuyên biệt hóa</i>"]
    P7["Pha 7 · thực thi<br/><i>theo từng mục tiêu</i>"]
    P75["Pha 7.5 · liên kết<br/><i>tuần tự, toàn chương trình</i>"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A
    P4 --> P4B
    P4A --> P5
    P4B --> P5
    P5 --> P6 --> P7 --> P75
```

## Biên dịch tăng dần {#incremental-compilation}

Xem **[biên dịch tăng dần](/vi/docs/architecture/incremental-compilation)**
để biết các ranh giới bộ nhớ đệm, khóa vô hiệu hóa và các lệnh kiểm tra.
Mỗi giai đoạn sử dụng thư mục đệm và bước kiểm tra hợp lệ riêng thay vì
một bộ nhớ đệm hợp nhất duy nhất:

- **Bộ nhớ đệm mã byte kịch bản** (`~/.verum/script-cache/`, quản lý bởi
  `verum cache`): định khóa theo băm nội dung tệp nhị phân trình biên dịch,
  byte mã nguồn, bao đóng phụ thuộc, cờ biên dịch và lược đồ mã byte.
- **Bộ nhớ đệm đối tượng AOT gốc** (`target/aot-object-cache/`): định
  khóa theo băm nội dung tệp nhị phân trình biên dịch, nội dung mã nguồn,
  đầu vào thư viện chuẩn, mục tiêu và cấu hình hạ bậc; được bỏ qua đối
  với dự án đa mô-đun gộp, LTO hoặc phát trực tiếp IR.
- **Bộ nhớ đệm kiểm chứng SMT** (`.verum/verify-cache`, cộng thêm
  `target/.verum_cache/closure-hashes/` cho `--closure-cache`): định khóa theo
  dấu vân tay nghĩa vụ SMT-LIB chuẩn hóa và bộ phiên bản bộ giải.
- **Bộ nhớ đệm stdlib cục bộ dự án** (`target/.verum-cache/core/`): lưu
  đệm siêu dữ liệu thư viện chuẩn cục bộ khi dựng đối chiếu với đầu vào
  stdlib dạng cây mã nguồn; các bản dựng thông thường nhúng sẵn kho lưu
  trữ đã tiền biên dịch.
- **Bộ nhớ đệm tóm tắt linter** (`target/lint-cache/`): định khóa theo
  `LintConfig` và băm phiên bản trình biên dịch cộng với đường dẫn và byte
  mã nguồn từng tệp.

## Chẩn đoán quy trình {#pipeline-diagnostics}

Định dạng đầu ra minh họa của `verum build --timings`:

```bash
$ verum build --timings
phase 0   (stdlib)              0.20s  (cache hit)
phase 1   (parse)               0.25s
phase 2   (meta registry)       0.02s
phase 3   (expand)              0.14s
phase 3a  (contracts)           0.09s  (12 obligations, formal)
phase 4   (semantic + cbgr)     0.61s
phase 4a  (autodiff)            0.04s
phase 4b  (context/ffi)         0.02s
phase 5   (vbc codegen)         0.53s
phase 6   (monomorphization)    0.18s
phase 7   (aot: vbc → llvm)     2.11s
phase 7.5 (link)                0.32s
total                           4.51s
```

### Khởi động lạnh — phần không thuộc về chương trình của bạn {#cold-start-the-part-that-is-not-your-program}

Các con số theo từng pha ở trên là chi phí của *mã nguồn của bạn*. Tách
biệt với chúng, mỗi lần gọi trình biên dịch đều phải trả một chi phí cố
định để đưa thư viện chuẩn vào trạng thái sẵn sàng: trình biên dịch đi
kèm một kho lưu trữ mã byte đã tiền biên dịch cùng siêu dữ liệu kiểm tra
kiểu và chỉ mục đồ thị gọi (call-graph index), và những thành phần đó
được nạp trước khi mã nguồn của bạn được xem xét.

Mức sàn này là lý do tại sao một chương trình bốn dòng không biên dịch
trong thời gian tương ứng với bốn dòng, và tại sao thông lượng (số dòng
LOC/giây trên một mô-đun lớn) và thời gian thực (wall-clock) của một
chương trình nhỏ là hai phép đo khác nhau. Hãy trích dẫn cả hai và đo
chúng riêng biệt: thông lượng trên đầu vào lớn, khởi động lạnh trên một
`main` rỗng.

Những yếu tố làm thay đổi mức sàn, theo thứ tự mức độ ảnh hưởng:

* **Những gì chương trình của bạn gọi tên.** Bộ nạp duyệt đồ thị gọi bắt
  đầu từ các tên mà mô-đun của bạn tham chiếu và chỉ giải mã các mục kho
  lưu trữ mà nó chạm tới. Một chương trình không chạm tới gì sẽ nạp một
  vài mục; một chương trình khởi tạo `List` sẽ nạp nhiều hơn;
  `mount core.*` sẽ nạp một lượng lớn (xem [mô-đun](/vi/docs/language/modules)).
* **Chỉ mục đồ thị gọi được tính trước** vào thời điểm dựng trình biên
  dịch và được đọc dưới dạng byte, nên không bị dựng lại ở mỗi lần gọi.
* **Siêu dữ liệu kiểm tra kiểu được giải mã khi dùng lần đầu**, không
  phải theo từng tệp.

Nếu bạn đang truy tìm nguyên nhân dựng chậm, hãy tách bạch hai phần trước
khi tối ưu hóa: biên dịch một `main` rỗng để xem mức sàn, rồi biên dịch
mô-đun thực của bạn. Nếu chương trình rỗng chiếm phần lớn thời gian, điểm
cần sửa không nằm trong mã của bạn.

### Dấu vết khi gặp sự cố {#breadcrumbs-on-failure}

Mỗi pha đẩy một dấu vết RAII (`verum_error::breadcrumb`) vào ngăn xếp để
nếu quy trình bị panic hoặc sập với tín hiệu nghiêm trọng, báo cáo phát
ra tại `~/.verum/crashes/` sẽ nêu rõ pha cuối cùng đang chạy cùng ngữ
cảnh từng pha của nó (tệp đang được biên dịch, tên mô-đun, v.v.). Xem
**[Công cụ → Chẩn đoán sự cố](/vi/docs/tooling/diagnostics)** để biết bố
cục báo cáo và quy trình `verum diagnose`.

## Xem thêm {#see-also}

- **[Quy trình kiểm chứng](/vi/docs/architecture/verification-pipeline)**
  — các thành phần nội bộ SMT của Pha 3a / Pha 4.
- **[Biên dịch tăng dần](/vi/docs/architecture/incremental-compilation)**
  — tạo dấu vân tay, chiến lược lưu đệm, hiệu năng.
- **[Môi trường thực thi (θ+)](/vi/docs/architecture/execution-environment)**
  — cách bộ nhớ / quyền năng / khôi phục / đồng thời hợp nhất lúc chạy.
- **[Mã byte VBC](/vi/docs/architecture/vbc-bytecode)** — đầu ra của Pha 5.
- **[Các tầng runtime](/vi/docs/architecture/runtime-tiers)** — mô hình
  Tầng 0 / Tầng 1 mà Pha 7 thực thi vào.
- **[Sinh mã (Codegen)](/vi/docs/architecture/codegen)** — chi tiết LLVM /
  MLIR đằng sau AOT của Pha 7.
