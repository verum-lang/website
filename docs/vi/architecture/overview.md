---
sidebar_position: 1
title: "Tổng quan kiến trúc"
description: "Kiến trúc phân tầng của trình biên dịch Verum — ưu tiên VBC, SMT định tuyến theo năng lực và phân biệt rõ hai nghĩa của từ \"tầng\"."
locale: "vi"
canonicalId: "architecture/overview"
canonicalSha256: "ab425ce41984bd90"
slug: "/vi/docs/architecture/overview"
---

# Tổng quan kiến trúc {#architecture-overview}

Verum là một trình biên dịch **ưu tiên VBC** (mã byte Verum): mọi chương trình đều được hạ cấp (lower) xuống VBC, và VBC thực thi qua **hai tầng thực thi chính thức (production)** — **trình thông dịch VBC Tầng 0** hoặc **mã gốc LLVM AOT Tầng 1**. Một đường dẫn **MLIR AOT** đồng hành sẽ biên dịch trước (ahead-of-time) các hạt nhân `@device(gpu)` thành mã nhị phân GPU được nhúng trong tệp thực thi cuối cùng. Các điểm vào JIT thử nghiệm (`execute_llvm_jit` và `run_mlir_jit` trong `verum_compiler::pipeline`, được đặt sau cổng `CompilationMode::Jit` và `CompilationMode::MlirJit`) tồn tại để phục vụ phát triển tương tác và tải lại nóng (hot-reload), nhưng JIT không phải là một tầng thực thi chính thức.

**"Tầng" (Tier) mang hai nghĩa khác nhau trong cơ sở mã này, và nhầm lẫn giữa chúng là lỗi đọc hiểu phổ biến nhất trên trang này.** Các tầng thực thi gồm Tầng 0 (trình thông dịch VBC) và Tầng 1 (trình biên dịch gốc LLVM AOT). Các tầng CBGR (tham chiếu thế hệ dựa trên quyền năng) là ba loại tham chiếu — `&T` (được kiểm tra lúc chạy), `&checked T` và `&unsafe T` (không có chi phí kiểm tra giải tham chiếu dưới AOT) — và chúng chính là những gì `CbgrTier::Tier0/1/2` trong `verum_vbc` đặt tên. Trình biên dịch là một không gian làm việc Rust gồm 43 thành viên được tổ chức thành năm tầng, cộng thêm một Tầng 1.5 mỏng chứa các định nghĩa kiểu giao thức dùng chung nhằm phá vỡ sự phụ thuộc vòng lẽ ra sẽ xảy ra giữa hệ thống kiểu và backend SMT.

## Bắt đầu nhanh {#quick-start}

Chạy một chương trình ngắn gọn độc lập đi qua toàn bộ ngăn xếp trình biên dịch — bộ phân tích từ vựng, bộ phân tích cú pháp, bộ kiểm tra kiểu tinh chỉnh, kiểm tra mượn CBGR và thực thi VBC:

```verum
/// Compact end-to-end sample exercising parser, type checker, refinement, CBGR borrow, and VBC interpreter.
type Score is Int{>= 0 && <= 100};

fn average_score(scores: &List<Score>) -> Int {
    if scores.is_empty() { return 0; }
    let mut sum = 0;
    for s in scores {
        sum = sum + *s;
    }
    sum / scores.len()
}

fn main() {
    let scores: List<Score> = [80, 90, 100];
    let avg = average_score(&scores);
    assert_eq(avg, 90);
    print(f"pipeline overview avg={avg}");
}
```

## Lộ trình đọc {#reading-paths}

Tùy thuộc vào lý do bạn tìm đến đây:

- **Chỉ muốn sử dụng Verum?** Hãy bỏ qua phần này. Đi tới
  [language/overview](/vi/docs/language/overview).
- **Tò mò về cơ chế bên trong?** Đọc trang này, sau đó đọc
  [đường ống biên dịch](/vi/docs/architecture/compilation-pipeline),
  rồi tới [mã byte VBC](/vi/docs/architecture/vbc-bytecode).
- **Đóng góp cho trình biên dịch?** Đọc trang này, sau đó đọc
  [bản đồ crate](/vi/docs/architecture/crate-map),
  rồi tới crate thuộc khu vực bạn đang chỉnh sửa.
- **Gỡ lỗi một sự cố trình biên dịch?** Tìm crate có liên quan trong
  [bản đồ crate](/vi/docs/architecture/crate-map) và theo dõi cột `Key files`
  của nó.
- **Viết công cụ (fuzzer, linter, trình dịch)?** Đọc
  [mã byte VBC](/vi/docs/architecture/vbc-bytecode) — VBC là biểu diễn
  trung gian ổn định.

## Bức tranh tổng thể {#the-big-picture}

```mermaid
flowchart TD
    SRC[["Mã nguồn (.vr)"]]

    subgraph L0["Tầng 0 — Nền tảng"]
        L0A["verum_common · verum_error"]
    end

    subgraph L1["Tầng 1 — Phân tích cú pháp"]
        L1A["Đường biên dịch: verum_lexer (bộ quét gốc) → verum_fast_parser → verum_ast"]
        L1B["Đường IDE: verum_parser · verum_syntax (cây đỏ-xanh không mất thông tin)"]
    end

    subgraph L15["Tầng 1.5 — Kiểu giao thức dùng chung"]
        L15A["verum_protocol_types<br/>định nghĩa kiểu dùng chung (không chứa logic)"]
    end

    subgraph L2["Tầng 2 — Hệ thống kiểu + kiểm chứng"]
        L2A["verum_types<br/>suy diễn · hợp nhất · tinh chỉnh · hình khối"]
        L2B["verum_cbgr<br/>bộ phân tích tham chiếu (thoát · NLL · Polonius · …)"]
        L2C["verum_smt<br/>lớp SMT định tuyến theo năng lực"]
        L2D["verum_verification<br/>VCGen · Hoare · chiến thuật"]
        L2E["verum_modules<br/>phân giải · nhất quán · bộ nạp song song"]
        L2F["verum_proof · verum_kernel · verum_source_proof<br/>trình kiểm tra verum-native/1 khả chuyển · lõi tin cậy LCF"]
        L2G["verum_core<br/>IR đường ống đã định kiểu"]
    end

    subgraph L3["Tầng 3 — Thực thi (ưu tiên VBC)"]
        L3A["verum_vbc<br/>mã byte · trình thông dịch Tầng 0 · sinh mã"]
        L3B["verum_codegen<br/>Tầng 1 LLVM AOT (CPU) · MLIR AOT (GPU)"]
    end

    subgraph L4["Tầng 4 — Điều phối & công cụ"]
        L4A["verum_compiler<br/>đường ống · dẫn xuất · vệ sinh tên"]
        L4B["verum_cli · verum_lsp · verum_dap"]
        L4C["verum_workbench<br/>không gian làm việc Studio · công cụ tác tử"]
        L4D["verum_stdlib_precompiler<br/>lưu trữ stdlib lúc biên dịch"]
    end

    OUT[["Tệp thực thi / kết quả thông dịch"]]

    SRC --> L0 --> L1A --> L15 --> L2
    SRC -.-> L1B -.-> L4B
    L2 -- "IR đã định kiểu" --> L3
    L3 --> L4 --> OUT
```

## Sơ lược các crate chính {#key-crates-at-a-glance}

| Crate | Vai trò |
|-------|---------|
| `verum_common`         | Các kiểu ngữ nghĩa cơ sở (`List`, `Text`, `Map`, …) và hằng số bố cục dùng chung. |
| `verum_fast_parser`    | Bộ phân tích cú pháp đệ quy đi xuống chính — tạo AST trực tiếp trên đường biên dịch. |
| `verum_ast`            | Định nghĩa nút AST và sổ đăng ký siêu hàm (meta-function registry). |
| `verum_syntax`         | Cây đỏ-xanh không mất thông tin (lossless red-green tree) cho trình định dạng và IDE (không nằm trên đường biên dịch). |
| `verum_protocol_types` | Định nghĩa kiểu giao thức / GAT / vị từ CBGR dùng chung (không chứa logic). |
| `verum_types`          | Suy diễn, hợp nhất, kiểu tinh chỉnh, hình khối (cubical), kiểu phụ thuộc, kiểm tra vét cạn, thuộc tính tính toán. |
| `verum_cbgr`           | Bộ phân tích tầng tham chiếu (phân tích thoát, NLL, Polonius, trỏ-tới, bí danh SMT, …). |
| `verum_smt`            | Lớp SMT định tuyến theo năng lực — bộ thực thi danh mục với kiểm chứng chéo giữa các bộ thích ứng bộ giải. |
| `verum_verification`   | Logic Hoare, VCGen, bộ đánh giá chiến thuật, bộ kiểm chứng phụ thuộc, phát lại chứng chỉ. |
| `verum_proof`          | Trình kiểm tra chứng chỉ kép thay thế + NbE độc lập `#![forbid(unsafe_code)]` khả chuyển theo chuẩn `verum-native/1`. |
| `verum_kernel`         | Lõi nhân chứng minh tin cậy kiểu LCF bao bọc `verum_proof` cùng siêu kiểm tra, tiên đề và trình xuất cho bộ chứng minh. |
| `verum_source_proof`   | Trình chi tiết hóa chứng minh từ mã nguồn ngoài tiến trình và worker phát lại có giới hạn (`verum-source-replay`). |
| `verum_core`           | IR đường ống đã định kiểu — hợp đồng ổn định giữa AST và nhân. |
| `verum_modules`        | Phân giải mô-đun, tính nhất quán, bộ nạp song song, bộ phân giải cog. |
| `verum_vbc`            | Mã byte, trình thông dịch (Tầng 0), sinh mã VBC, đơn hình hóa (monomorphisation), định dạng lưu trữ. |
| `verum_codegen`        | Các backend LLVM AOT (CPU, Tầng 1) + MLIR AOT (GPU). |
| `verum_compiler`       | Điều phối pha, dẫn xuất (derive), vệ sinh tên, thư viện chuẩn nhúng, trình biên dịch gia tăng. |
| `verum_lsp`            | Máy chủ LSP 3.17. |
| `verum_dap`            | Máy chủ Debug Adapter Protocol (DAP). |
| `verum_workbench`      | Máy chủ lưu trữ Verum Studio, phân tích dự án dùng chung và các thao tác tác tử được rà soát. |
| `verum_cli`            | Giao diện dòng lệnh (tệp nhị phân `verum`). |

Bảng trên nêu bật các thành phần chính. Các crate hỗ trợ bao gồm:

- `verum_lexer`, `verum_ast_derive`, và `verum_stdlib_precompiler`;
- `verum_error` và `verum_diagnostics` — các kiểu lỗi và chẩn đoán;
- `verum_parser` — bộ phân tích cú pháp gia tăng, không mất thông tin dành cho IDE được dùng bởi `verum_lsp`, `vtest`, và các bài kiểm thử tích hợp (không nằm trên đường biên dịch, vốn đi trực tiếp qua `verum_fast_parser`);
- `verum_test_support`, `verum_integration_tests`;
- bảy crate gắn kết LLVM / MLIR nội bộ dưới `crates/llvm/`
  (`verum_llvm{,_sys,_derive}`, `verum_mlir{,_sys,_macro}`,
  `verum_tblgen`) — dự án không sử dụng `inkwell` hay `melior`;
- hai crate gắn kết bộ giải SMT nội bộ (`cvc5-sys`, `z3-src`) đứng sau
  `verum_smt`;
- năm crate trình chạy (runner) dưới `vcs/`: `vtest`, `vbench`, `verum_vfuzz`
  (`vfuzz`), `isabelle_graph_import`, `meta_engines`.

Xem **[bản đồ crate](/vi/docs/architecture/crate-map)** để biết danh sách đầy đủ
các crate trong không gian làm việc cùng các tệp chính và điểm vào.

## Tóm tắt đường ống biên dịch {#pipeline-summary}

```mermaid
flowchart TD
    P0["0 · stdlib"]
    P1["1 · phân tích cú pháp (verum_fast_parser)"]
    P2["2 · sổ đăng ký meta"]
    P3["3 · mở rộng macro"]
    P3A["3a · hợp đồng (SMT)"]
    P4["4 · ngữ nghĩa + CBGR"]
    P4A["4a · vi phân tự động"]
    P4B["4b · ngữ cảnh"]
    P5["5 · sinh mã VBC"]
    P6["6 · đơn hình hóa"]
    P7["7 · thực thi<br/>thông dịch Tầng 0 · AOT Tầng 1"]
    P75["7.5 · liên kết (chỉ AOT)"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A --> P4B --> P5 --> P6 --> P7 --> P75
```

MIR **không** nằm trong đường ống chính — nó chỉ tồn tại để phục vụ bộ kiểm chứng SMT
và các lượt tối ưu hóa nâng cao. Chi tiết đầy đủ các pha:
**[đường ống biên dịch](/vi/docs/architecture/compilation-pipeline)**.

## Mức độ hoàn thiện của các năng lực {#capability-maturity}

### Sản xuất (Production) {#production}

- Suy diễn kiểu hai chiều với thu hẹp kiểu nhạy theo luồng dữ liệu.
- Kiểu tinh chỉnh (refinement type) với giải phóng nghĩa vụ qua SMT. `@verify(...)`
  chấp nhận 27 cách viết ánh xạ vào ba mức — `runtime`, `static`, và `proof`.
  `formal`, `thorough`, `certified`, `fast`, `synthesize`, `complexity_typed`
  và ba biến thể `coherent_*` đều thu gọn về `proof`; chiến lược chi tiết mà
  chúng nêu tên được điều phối ở tầng sau bởi `VerifyStrategy`, chứ không phải
  bởi mức (`verum_verification::level`, `VerificationLevel::from_annotation`).
- Kiểu phụ thuộc — Π, Σ, kiểu đường đi (path types), tương đương đơn trị tính toán (computational univalence).
- Bộ chuẩn hóa hình khối (cubical normaliser) với các phần tử cơ sở HoTT và HITs.
- Lớp SMT định tuyến theo năng lực: phân loại từng nghĩa vụ theo chữ ký lý thuyết
  và chọn bộ thích ứng bộ giải phù hợp nhất; các nghĩa vụ được đánh dấu độ đảm bảo cao
  có thể được kiểm chứng chéo bằng cách chạy song song nhiều bộ thích ứng.
- Mã byte VBC
  cùng trình thông dịch Tầng 0 sử dụng bảng điều phối.
- Sinh mã LLVM AOT Tầng 1 với hạ cấp CBGR nhận biết tầng
  (`Ref` / `RefChecked` / `RefUnsafe`) và các mô-đun nội tại (intrinsic) LLVM IR / `.ll`
  trực tiếp mà không có bất kỳ lớp đệm C/C++ nào do dự án tự viết.
- An toàn bộ nhớ CBGR — một bộ phân tích đa mô-đun (thoát, NLL, Polonius, trỏ-tới,
  bí danh SMT, quyền sở hữu, vòng đời, đồng thời, …) cung cấp dữ liệu cho quyết định
  chọn tầng của từng tham chiếu.
- Hệ thống mô-đun: bảy mức khả kiến — `public`, `public(cog)`,
  `public(super)`, `public(in path)`, `internal`, `protected`, và
  riêng tư mặc định (`verum_ast::decl::Visibility`) — cộng thêm tính nhất quán
  (orphan + overlap + chuyên biệt hóa), xếp hạng chiến lược phá chu trình và
  nạp song song.
- Đồng thời có cấu trúc: `async`, `await`, `spawn`, `nursery`,
  bộ thực thi đánh cắp công việc (work-stealing executor).
- Các kiểu tài nguyên mà trình biên dịch đếm số lần sử dụng: `type affine T` (tối đa một lần)
  và `type linear T` (đúng một lần). Nghĩa vụ đúng-một-lần được kiểm tra tại mọi câu lệnh
  `return` cũng như ở cuối thân hàm; các tham số của chính hàm được miễn trừ, vì tham số
  đi vào bằng cách được chuyển (move) vào và cuối phạm vi của nó là nơi nó bị hủy.
- Suy giảm quyền năng (capability attenuation) dưới dạng kiểu: `T with [Read, Write]` có thể
  được truyền vào nơi yêu cầu `T with [Read]`, nhưng không thể làm ngược lại (`error<E411>`).
  Một `T` không bị giới hạn thỏa mãn mọi giới hạn — nó không khai báo giới hạn nào, nên việc
  truyền nó tự thân đã là một sự suy giảm quyền năng. Lưu ý rằng từ "capability" (năng lực/quyền năng)
  ở đây khác với "SMT định tuyến theo năng lực" (capability-routed SMT), vốn chỉ việc định tuyến
  lý thuyết cho bộ giải SMT.
- Máy chủ LSP 3.17, máy chủ gỡ lỗi DAP, không gian làm việc Verum Studio, REPL.
- Giao diện CLI bao phủ toàn bộ vòng đời dự án (build, run, test, check, lint, fmt,
  audit, bench, doc, doctor, publish, …).

### Đã kiểm chứng (Validated) {#validated}

- Đường dẫn MLIR GPU AOT (`verum.tensor` → `linalg` → `gpu` → PTX / HSACO /
  SPIR-V / Metal) được kích hoạt bởi `@device(gpu)`.
- Các gói lưu trữ VBC mang chứng minh (proof-carrying VBC archives) với phát lại kép
  thay thế + NbE theo `verum-native/1` (`verum_proof`). `verum export` hỗ trợ
  `typed-ir` và `owl2-fs` và từ chối xuất định lý sang bộ trợ giúp chứng minh
  ngoài theo cơ chế fail-closed (mã thoát `106`), trong khi
  `verum audit --kernel-soundness` và `--external-prover-replay` xuất danh mục
  lược đồ tính đúng đắn của nhân 38 quy tắc trừu tượng cho Lean, Coq, Isabelle
  (mảnh cấu trúc) và Agda (kiểm kê).
- Sinh mã vi phân tự động (VJP) cho các hàm `@differentiable`.
- Các kiểu đồng quy nạp (coinductive types) với phân tích tính sinh sản (productivity analysis).

### Thử nghiệm (Experimental) {#experimental}

- Các chế độ thực thi JIT thử nghiệm (`CompilationMode::Jit` qua LLVM `ExecutionEngine`
  và `CompilationMode::MlirJit` qua MLIR `ExecutionEngine`) phục vụ quy trình tải lại nóng
  tương tác — không phải tầng thực thi chính thức.
- Đường dẫn CPU qua MLIR (LLVM vẫn là backend CPU chính thức).
- Phản chiếu tinh chỉnh (refinement reflection) nâng cao với gợi ý khởi tạo lượng từ.
- Các mở rộng logic tách (separation-logic) trong `verum_verification`.

## Các bất biến của hệ thống {#invariants-of-the-system}

Các bất biến sau đây luôn đúng trên mọi đường dẫn mã và mọi pha. Nếu bạn bắt gặp
một ngoại lệ, gần như chắc chắn đó là một lỗi:

### 1. VBC là biểu diễn trung gian duy nhất {#1-vbc-is-the-single-intermediate}

Mọi chương trình nguồn đều biên dịch xuống VBC. Cả trình thông dịch Tầng 0 lẫn
backend LLVM AOT Tầng 1 đều không tiêu thụ trực tiếp AST thô để thực thi chương trình.
Việc đi vòng qua VBC sẽ làm phân mảnh ngữ nghĩa giữa các tầng và là một hướng
thiết kế bị cấm.

### 2. Kiểm chứng mang tính đơn điệu lên trên bậc thang {#2-verification-is-monotone-up-the-ladder}

Nếu một hàm vượt qua `@verify(proof)`, nó sẽ vượt qua mọi mức lỏng hơn
(`static`, `runtime`). Việc nâng mức kiểm chứng không bao giờ làm một hàm đột nhiên
trở nên hợp lệ — chỉ có thể làm nó không hợp lệ — nhờ vậy bên gọi có thể tin cậy
vào các bảo đảm chặt chẽ hơn của hàm được gọi.

Đây là một tính chất thiết kế, không phải phép kiểm tra lại lúc chạy. `VerificationLevel`
(`Runtime`, `Static`, `Proof`) không dẫn xuất `Ord`, và không có thành phần nào trong
đường ống chạy lại một hàm ở mức lỏng hơn để xác nhận phép kéo theo. Tính chất này
đúng bởi các mức được lồng vào nhau ngay từ cấu trúc — các phân tích lỏng hơn là các
nghĩa vụ yếu hơn một cách nghiêm ngặt trên cùng các điều kiện kiểm chứng (VC) — và mọi
pha kiểm chứng đều bảo toàn tính đơn điệu đó.

### 3. Hạ cấp CBGR phải tường minh {#3-cbgr-demotions-are-explicit}

Trình biên dịch có thể âm thầm **nâng cấp** `&T` lên `&checked T` khi phân tích thoát
(escape analysis) thành công. Nó không bao giờ được phép **hạ cấp** âm thầm — một
tham chiếu tầng 2 `&unsafe T` luôn yêu cầu một khối `unsafe` ở mức mã nguồn.

Biên dịch `fn read(r: &unsafe Cell) -> Int { r.n }` và gọi nó dưới dạng
`read(&unsafe c)` bên ngoài khối `unsafe` sẽ bị từ chối:

```text
error: unsafe reference requires unsafe block: `unsafe { &unsafe expr }`
```

### 4. Ngữ cảnh lan truyền; chúng không bao giờ tự có sẵn {#4-contexts-propagate-they-are-never-ambient}

Mệnh đề `using [...]` của một hàm mang tính thẩm quyền. Một hàm được gọi không thể
tự lấy được ngữ cảnh mà bên gọi không cung cấp. Một tác vụ được sinh ra (`spawn`)
mặc định kế thừa ngăn xếp ngữ cảnh của tác vụ cha, trong khi việc chuyển tiếp
tường minh (`spawn using [...]`) sẽ loại bỏ mọi ngữ cảnh còn lại.

### 5. Không cấp phát ngầm ẩn {#5-no-hidden-allocation}

Dùng `Heap.new(value)` cho chủ sở hữu duy nhất và `Shared.new(value)` cho chủ sở hữu
đếm tham chiếu. Các tập hợp có thể đặt trước vùng nhớ bằng `with_capacity(n)`. Các vùng
arena phơi bày API cấp phát riêng của chúng.

### 6. Tính vét cạn được kiểm tra ở nơi có thể quyết định {#6-exhaustiveness-is-checked-where-it-can-be-decided}

Một biểu thức `match` trên kiểu biến thể hoặc `Bool`, không có điều kiện bảo vệ (guard)
trên bất kỳ nhánh nào, phải bao phủ mọi trường hợp; một trường hợp bị thiếu sẽ sinh ra
`error<E0601>`, chứ không phải panic lúc chạy. Các mẫu chủ động (active patterns) mang
tính mờ đục — cần có nhánh bao trùm `_ => …` khi chúng là các lựa chọn duy nhất.

Những trường hợp cố ý không kiểm tra tính vét cạn:

```verum
type Shade is Red | Green | Blue;

fn pick(c: Shade, n: Int) -> Int {
    match c {
        Shade.Red   if n > 0 => 1,
        Shade.Green          => 2,
    }                        // được chấp nhận — có một nhánh mang guard,
}                            // và Shade.Blue không hề được bao phủ

fn small(n: Int) -> Int {
    match n {
        0 => 1,
        1 => 2,
    }                        // được chấp nhận — Int không có tập hàm tạo
}                            // hữu hạn để kiểm tra vét cạn trên đó
```

Một guard làm cho độ phủ tĩnh mất tính chính xác (bộ kiểm tra không thể quyết định
trong trường hợp tổng quát liệu `Red if n > 0` có bao phủ hết `Red` hay không), và
`Int`, `Float`, `Text` không có tập hàm tạo hữu hạn để liệt kê. Kiểm tra vét cạn
áp dụng riêng cho các `match` không có guard trên các kiểu tổng hữu hạn và `Bool`.

### 7. Thuộc tính tính toán và ngữ cảnh hiển thị trong kiểu {#7-computational-properties-and-contexts-are-visible-in-the-type}

Verum tách biệt hai cơ chế trực giao và phơi bày cả hai trong mọi chữ ký hàm:

- **Hệ thống ngữ cảnh (tiêm phụ thuộc lúc chạy)** — khai báo bằng
  `context`, cài đặt bằng `provide`, và yêu cầu qua `using [Logger, Database, ...]`.
  Các ngữ cảnh thư viện chuẩn trong `core/context/standard.vr` (`Logger`, `Database`,
  `Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem`, cộng thêm
  `Random` được xuất lại từ `core/context/random.vr`) và các ngữ cảnh do người
  dùng định nghĩa không bao giờ tự có sẵn (ambient); tại điểm gọi luôn nhìn thấy
  mọi phụ thuộc thời gian chạy được yêu cầu trong chữ ký.
- **Thuộc tính tính toán (theo dõi tác dụng phụ lúc biên dịch)** —
  `Pure`, `IO`, `Async`, `Fallible`, và `Mutates` được theo dõi tại thời điểm
  biên dịch với chi phí thời gian chạy bằng không (`verum_types/src/computational_properties.rs`)
  và hiển thị trong các chữ ký như `async fn` và `throws(E)`.

Các hàm cơ sở tích hợp sẵn như `print`, `assert`, và `panic` không yêu cầu
mệnh đề `using [...]`, trong khi các ngữ cảnh do người dùng định nghĩa và ngữ cảnh
thư viện chuẩn thì luôn yêu cầu.

### 8. Nghĩa vụ tài nguyên được đếm, không chỉ gợi ý {#8-a-resource-obligation-is-counted-not-suggested}

`type affine T` là dùng tối đa một lần và `type linear T` là dùng đúng một lần,
và cả hai đều được trình biên dịch cưỡng chế chứ không chỉ là một cảnh báo lint.
Việc làm rơi một giá trị `linear` — đi tới cuối hàm hoặc gặp `return` khi vẫn đang
nắm giữ nó — sẽ sinh ra `error<E303>: linear value '...' must be consumed exactly once`.
Các tham số của chính hàm được miễn trừ: một tham số đi vào hàm bằng cách được chuyển
vào và cuối phạm vi của nó là nơi nó bị hủy, điều này cho phép các hàm tiêu thụ chuẩn
tắc như `fn close(h: Handle) { }`.

Việc tiêu thụ một giá trị trong từng nhánh của `match` được chấp nhận vì đúng một nhánh
sẽ chạy; tiêu thụ nó ở một nhánh rồi dùng lại nó sau `match` sẽ bị từ chối.

### 9. Quyền năng có thể được nhượng lại, không bao giờ tự lấy thêm {#9-a-capability-may-be-given-away-never-acquired}

`T with [Read, Write]` có thể được truyền vào nơi yêu cầu `T with [Read]`.
Chiều ngược lại là lỗi `error<E411>`, chỉ rõ giá trị đang mang quyền năng gì và
nơi nhận yêu cầu gì. Một `T` không bị giới hạn thỏa mãn mọi giới hạn — nó không
khai báo giới hạn nào, tức có đầy đủ quyền, nên việc truyền nó tự thân là một sự
suy giảm quyền năng.

Một quyền năng chỉ giới hạn những gì được phép làm với một giá trị; nó không làm
thay đổi bản chất của giá trị đó, nên một bản ghi bị giới hạn vẫn là một bản ghi
và các trường của nó vẫn truy cập được — `fn narrow(s: Store with [Read]) -> Int { s.n }`
biên dịch thành công, và các lệnh gọi truyền vào `Store with [Read, Write]` hoặc
một `Store` không bị giới hạn đều thỏa mãn gọn gàng.

## Luồng dữ liệu qua các tầng {#data-flow-across-layers}

```mermaid
flowchart TD
    SRC[".vr nguồn"]
    RG["Cây đỏ-xanh<br/>cú pháp không mất thông tin (verum_parser · verum_syntax)"]
    AST["Cây cú pháp trừu tượng<br/>(verum_lexer · verum_fast_parser)"]
    NR["AST đã phân giải tên"]
    TA[TypedAST]
    VA[VerifiedAST]
    EA["AST đã mở rộng"]
    VBC["Các mô-đun VBC"]
    OUT["Tệp thực thi / gói .cog"]
    LSP[["verum_lsp · đổi tên · định dạng ·<br/>sửa đổi có cấu trúc"]]
    CBGR[["Phân tích CBGR<br/>(song song)"]]
    MONO[["đơn hình hóa<br/>(song song)"]]
    T0[["Tầng 0: trình thông dịch VBC"]]
    T1[["Tầng 1 AOT: LLVM IR → mã gốc · MLIR → GPU"]]

    SRC -- "phân tích cú pháp thẳng sang AST (đường biên dịch)" --> AST
    SRC -. "phân tích cú pháp gia tăng không mất thông tin (đường IDE)" .-> RG
    RG -.-> LSP
    AST -- "phân giải + mô-đun" --> NR
    NR -- "suy diễn kiểu" --> TA
    TA -.-> CBGR
    TA -- "tinh chỉnh + SMT" --> VA
    VA -- "mở rộng macro<br/>+ vệ sinh tên" --> EA
    EA -.-> MONO
    EA -- "hạ cấp xuống VBC" --> VBC
    VBC --> T0
    VBC --> T1
    T0 --> OUT
    T1 --> OUT
```

Đường biên dịch phân tích mã nguồn `.vr` thẳng sang AST thông qua
`verum_lexer` và `verum_fast_parser` mà không cấp phát cây đỏ-xanh.
Cây đỏ-xanh không mất thông tin (`verum_parser` / `verum_syntax`) chạy trên một
nhánh IDE tách biệt dành riêng cho `verum_lsp`, định dạng mã và các thao tác
trình soạn thảo gia tăng. Các mũi tên nét đứt bên trong đường ống biên dịch đánh
dấu các lượt chạy song song cung cấp đầu vào cho bước hạ cấp.

## Các quyết định thiết kế then chốt (và lý do) {#key-design-decisions-and-why}

### Tại sao chọn VBC làm IR ổn định? {#why-vbc-as-the-stable-ir}

Một mã byte ổn định mang lại:
- Một **lượt hạ cấp duy nhất** từ mã nguồn tới thực thi; không có sự phân nhánh giữa
  đường thông dịch và đường biên dịch.
- Một **bề mặt công cụ** cho trình kiểm tra, trình dịch ngược, fuzzer và bộ đệm
  xuyên cog.
- **Phân phối mang theo chứng minh** — các cog được phát hành dưới dạng gói lưu trữ
  `.cog` chứa VBC cùng chứng chỉ chứng minh tùy chọn; trình xác thực có thể kiểm
  tra lại mà không cần phân tích lại mã nguồn Verum.

### Tại sao dùng SMT định tuyến theo năng lực? {#why-capability-routed-smt}

Các triển khai bộ giải khác nhau có thế mạnh khác nhau — một số mạnh hơn về số học
tuyến tính và các phân mảnh không chứa lượng từ, số khác lại mạnh về chuỗi, vectơ
bit có diễn giải, tìm mô hình hữu hạn hoặc các tổ hợp lý thuyết đặc thù. Bộ định tuyến
theo năng lực phân loại từng nghĩa vụ dựa trên chữ ký lý thuyết của nó và điều phối
tới bộ thích ứng phù hợp nhất. Bộ thực thi danh mục cũng có thể kiểm chứng chéo bằng
cách chạy song song nhiều bộ thích ứng cho các nghĩa vụ đòi hỏi độ đảm bảo cao. Giao
diện được thiết kế độc lập với bộ giải nên có thể hoán đổi các bộ thích ứng mà không
cần chạm vào đường ống kiểm chứng.

### Tại sao có ba tầng CBGR? {#why-three-cbgr-tiers}

Một tầng duy nhất sẽ ép buộc sự đánh đổi: hoặc phải trả chi phí kiểm tra trên mỗi lần
giải tham chiếu ở khắp mọi nơi, hoặc phải đẩy gánh nặng an toàn vòng đời thủ công lên
con trỏ thô. Ba tầng cho phép trình biên dịch tự động nâng cấp ở những nơi phân tích
thoát chứng minh được an toàn, giữ cơ chế kiểm tra thế hệ lúc chạy theo mặc định khi
tham chiếu thoát ra ngoài, và chỉ trả chi phí cho an toàn tại đúng nơi cần thiết.

### Tại sao dùng bộ điều phối pha thống nhất `verum_compiler`? {#why-unified-verumcompiler-phase-orchestrator}

Các pha có những phụ thuộc không tầm thường — CBGR cần thông tin kiểu nhưng cũng
cần cả kiểu đã được thu hẹp từ các guard; quá trình mở rộng macro có thể sinh ra kiểu
mới làm khởi động lại bước suy diễn. Một bộ điều phối duy nhất với DAG pha khai báo
sẽ dễ suy luận hơn nhiều so với việc triển khai pha rải rác trong từng crate.

## Các tài liệu trong phần này {#documents-in-this-section}

- **[Đường ống biên dịch](/vi/docs/architecture/compilation-pipeline)**
  — chi tiết các pha từ 0 đến 7.5.
- **[Mã byte VBC](/vi/docs/architecture/vbc-bytecode)** — bản đồ mã thao tác,
  định dạng mô-đun, trình thông dịch.
- **[Các tầng và hồ sơ thời gian chạy](/vi/docs/architecture/runtime-tiers)** — trình thông dịch Tầng 0
  so với AOT Tầng 1, đường dẫn kép GPU, bộ lập lịch async.
- **[Nội bộ CBGR](/vi/docs/architecture/cbgr-internals)** — bố cục phần đầu (header),
  các bit quyền năng, mã thao tác tầng VBC, dialect MLIR.
- **[Sinh mã (Codegen)](/vi/docs/architecture/codegen)** — các backend LLVM AOT (CPU) và MLIR
  AOT (GPU).
- **[Hợp đồng nội tại và ABI](/vi/docs/architecture/intrinsic-and-abi-contracts)**
  — thẩm quyền điều phối nội tại VBC, hạ cấp không lớp đệm C, các hợp đồng
  tham chiếu trả về và bộ đệm byte FFI.
- **[Kiến trúc vòng thư viện chuẩn](/vi/docs/architecture/stdlib-ring-architecture)**
  — các vòng thư viện chuẩn `core/` phân tầng và ranh giới phụ thuộc.
- **[Kiến trúc không phụ thuộc libc](/vi/docs/architecture/no-libc-architecture)**
  — ranh giới hệ điều hành cho AOT Tầng 1 và quy tắc kiểm toán liên kết.
- **[Nhân tin cậy](/vi/docs/architecture/trusted-kernel)** —
  `verum_proof`, `verum_kernel`, và các ranh giới TCB.
- **[Tích hợp SMT](/vi/docs/architecture/smt-integration)** — cách các bộ thích ứng bộ giải được đấu nối.
- **[Đường ống kiểm chứng](/vi/docs/architecture/verification-pipeline)**
  — nội bộ bộ giải ở Pha 3a + Pha 4.
- **[Biên dịch gia tăng](/vi/docs/architecture/incremental-compilation)**
  — tạo dấu vân tay và chiến lược bộ đệm.
- **[Môi trường thực thi (θ+)](/vi/docs/architecture/execution-environment)**
  — bộ nhớ thống nhất theo tác vụ / quyền năng / khôi phục / đồng thời.
- **[Bản đồ crate](/vi/docs/architecture/crate-map)** — toàn bộ 43 crate trong
  không gian làm việc kèm các tệp chính và thứ tự build.
