---
sidebar_position: 8
title: "Bản đồ các crate"
description: "Tài liệu Verum: Bản đồ các crate."
locale: "vi"
canonicalId: "architecture/crate-map"
canonicalSha256: "c923fea3cec4c274"
slug: "/vi/docs/architecture/crate-map"
---

# Bản đồ các crate {#crate-map}

Mọi crate trong không gian làm việc (workspace) của trình biên dịch Verum — tất cả 43 thành viên được khai báo trong tệp `Cargo.toml` gốc — cùng vai trò và các điểm vào tiêu biểu của chúng. Không gian làm việc này là một Cargo workspace duy nhất đặt tại thư mục gốc của kho lưu trữ; cách phân chia `Tầng 0 → Tầng 4` bên dưới phản ánh thứ tự phụ thuộc khi dựng (build dependency order) thay vì bố cục thư mục.

## Bắt đầu nhanh {#quick-start}

Chạy một mô-đun nhỏ vận hành toàn bộ ngăn xếp crate của trình biên dịch — từ `verum_lexer` và `verum_fast_parser` qua `verum_types` tới `verum_vbc`:

```verum
/// Minimal module exercising the full crate stack from `verum_lexer` to `verum_vbc`.
type CrateLayer is { name: Text, level: Int };

fn main() {
    let layers: List<CrateLayer> = [
        CrateLayer { name: "verum_common", level: 0 },
        CrateLayer { name: "verum_fast_parser", level: 1 },
        CrateLayer { name: "verum_types", level: 2 },
        CrateLayer { name: "verum_vbc", level: 3 },
    ];
    assert_eq(layers.len(), 4);
    assert_eq(layers[3].name, "verum_vbc");
    print(f"crate-map verified {layers.len()} layers up to {layers[3].name}");
}
```

## Tầng 0 — Nền tảng {#layer-0-foundation}

| Crate | Mục đích | Tệp chính |
|-------|---------|-----------|
| `verum_common` | Các kiểu nguyên thủy ngữ nghĩa dùng chung (`List`, `Text`, `Map`, `Set`, `Maybe`, `Shared`), các hằng số bố cục CBGR chuẩn và độ lệch header cấp phát — được mọi crate trình biên dịch khác phụ thuộc vào. | `semantic_types.rs`, `layout.rs`, `cbgr.rs`, `shared.rs` |
| `verum_error`  | Hệ phân cấp lỗi tập trung: một kiểu `VerumError` duy nhất có thể truy cập từ mọi crate, giúp các lỗi liên crate kết hợp với nhau mà không cần đóng gói lỗi động (dynamic error boxing). | `error.rs`, `unified.rs`, `context.rs` |

## Tầng 1 — Phân tích cú pháp {#layer-1-parsing}

| Crate | Mục đích | Tệp chính |
|-------|---------|-----------|
| `verum_lexer`        | Bộ quét viết tay thuần không phụ thuộc ngoài với khung ngăn xếp giới hạn O(1), cộng thêm tách từ vựng bảo toàn trivia cho công cụ IDE. | `scanner.rs`, `unicode_tables.rs`, `token.rs`, `lexer.rs`, `lossless.rs` |
| `verum_fast_parser`  | Bộ phân tích cú pháp đệ quy dự đoán chính — đi thẳng tới AST với chi phí phụ trợ cây bảo toàn thông tin bằng không. Bộ phân tích đang hoạt động được quy trình biên dịch sử dụng. | `decl.rs`, `expr.rs`, `ty.rs`, `stmt.rs`, `pattern.rs`, `proof.rs`, `parser.rs`, `recovery.rs`, `attr_validation.rs`, `safe_interpolation.rs` |
| `verum_parser`       | Bộ phân tích cú pháp cho IDE: bảo toàn thông tin (`syntax_bridge::LosslessParser`) và tăng dần (`IncrementalDocument`). Không nằm trên đường biên dịch — `verum_fast_parser` phụ trách biên dịch — nhưng được `verum_lsp` dùng cho định dạng mã, chẩn đoán và token ngữ nghĩa, cũng như cho `vtest` và các kiểm thử tích hợp. | `syntax_bridge.rs`, `incremental.rs`, `ast_sink.rs`, `recovery_parser.rs` |
| `verum_ast`          | Định nghĩa nút AST, sổ đăng ký hàm meta (`meta_fn.rs`) và mã hóa định nghĩa nguồn có cấu trúc. | `expr.rs`, `ty.rs`, `pattern.rs`, `decl.rs`, `meta_fn.rs`, `source_definition.rs` |
| `verum_ast_derive`   | Crate macro thủ tục (`#[derive(DefinitionNode)]`) sinh ra các bộ mã hóa trường nông, bị chặn về mặt cấu trúc cho định danh định nghĩa của `verum_ast`. | `lib.rs` |
| `verum_syntax`       | Hạ tầng cây cú pháp bảo toàn thông tin (đỏ–xanh) dùng bởi trình định dạng, IDE và công cụ chỉnh sửa có cấu trúc. | `lib.rs`, `green.rs`, `red.rs`, `syntax_kind.rs`, `incremental.rs` |

## Tầng 1.5 — Kiểu giao thức dùng chung {#layer-1-5-shared-protocol-types}

| Crate | Mục đích | Tệp chính |
|-------|---------|-----------|
| `verum_protocol_types` | **Chỉ chứa các định nghĩa kiểu** nền tảng cho giao thức / GAT / vị từ CBGR / mạng chuyên biệt hóa, không chứa logic kiểm chứng. Nằm giữa `verum_ast` và các crate kiểu/SMT để `verum_types` và `verum_smt` đều có thể phụ thuộc vào nó mà không tạo phụ thuộc vòng. | `lib.rs`, `protocol_base.rs`, `gat_types.rs`, `cbgr_predicates.rs`, `specialization.rs` |

## Tầng 2 — Hệ thống kiểu & kiểm chứng {#layer-2-type-system-verification}

| Crate | Mục đích | Tệp chính |
|-------|---------|-----------|
| `verum_types`        | Suy diễn kiểu, hợp nhất (unification), kiểu tinh chỉnh, kiểu phụ thuộc, kiểu lập phương, tính nhất quán giao thức, kiểm tra vét cạn (exhaustiveness), phân giải ngữ cảnh, thuộc tính tính toán, suy diễn kind, biến thiên (variance), theo dõi sử dụng QTT và lập chỉ mục siêu dữ liệu `VRMETA2` phân mảnh. | `infer/`, `unify.rs`, `refinement.rs`, `cubical.rs`, `cubical_bridge.rs`, `protocol.rs`, `exhaustiveness/`, `proof_obligations.rs`, `computational_properties.rs`, `core_metadata.rs`, `core_metadata_index.rs`, `core_pipeline.rs` |
| `verum_cbgr`         | Bộ phân tích tham chiếu ba tầng (CBGR — tham chiếu thế hệ dựa trên quyền năng). Tất cả các phân tích tại thời điểm biên dịch nhằm quyết định xem một tham chiếu `&T` có thể được nâng cấp từ Tầng 0 (mặc định, kiểm tra lúc chạy) lên Tầng 1 (đã chứng minh an toàn) hay không. | `tier_analysis.rs`, `escape_analysis.rs`, `ownership_analysis.rs`, `concurrency_analysis.rs`, `lifetime_analysis.rs`, `nll_analysis.rs`, `polonius_analysis.rs`, `smt_alias_verification.rs`, `points_to_analysis.rs`, `predicate_abstraction.rs`, `dominance_analysis.rs` |
| `verum_smt`          | Tầng SMT định tuyến theo năng lực: bộ thực thi danh mục trên một trait bộ chuyển đổi bộ giải có thể cắm ghép, kho chứng chỉ, cầu nối phát lại chứng minh, các backend tinh chỉnh / phụ thuộc / vét cạn, chiến thuật lập phương, cầu nối nhân tách biệt. Giao diện backend độc lập với bộ giải; các bộ chuyển đổi cụ thể nằm sau các cờ tính năng. | `capability_router.rs`, `portfolio_executor.rs`, `solver_adapters.rs`, `solver_capability.rs`, `proof_search.rs`, `cubical_tactic.rs`, `cert_store.rs`, `refinement_backend.rs`, `dependent_backend.rs`, `exhaustiveness_backend.rs`, `separation_kernel_bridge.rs` |
| `verum_verification` | Logic Hoare, VCGen, các mức kiểm chứng tăng dần, đánh giá chiến thuật, bộ kiểm chứng phụ thuộc, phát lại chứng chỉ, điểm vào kiểm tra lại ở nhân. | `hoare_logic.rs`, `vcgen.rs`, `level.rs`, `proof_validator.rs`, `tactic_evaluation.rs`, `dependent_verification.rs`, `cert_replay.rs`, `kernel_recheck.rs`, `passes/` |
| `verum_proof`        | Bộ kiểm tra hạng tử chứng minh gốc di động, `#![forbid(unsafe_code)]`, không phụ thuộc trình biên dịch hay bộ giải SMT. Sở hữu các bộ kiểm tra chứng chỉ kép thay thế (`proof_checker.rs`) + NbE (`proof_checker_nbe.rs`) của `verum-native/1` (và `verum-native-funext/1`), cơ chế tiếp nhận phát lại có giới hạn và cô lập tiến trình worker, xuất Lean, và tệp nhị phân độc lập `verum-proof`. | `proof_checker.rs`, `proof_checker_nbe.rs`, `admission.rs`, `derivation.rs`, `limits.rs`, `process.rs`, `lean_export.rs`, `main.rs` |
| `verum_kernel`       | **Lõi nhân chứng minh tin cậy kiểu LCF.** Xuất lại các bộ kiểm tra kép thay thế + NbE của `verum_proof` (`proof_checker.rs`, `proof_checker_nbe.rs`) và cung cấp bộ kiểm tra nâng vũ trụ meta, cây chứng minh, sổ đăng ký tiên đề, bộ quy tắc chuẩn, sổ đăng ký nhân đối chiếu, điều phối hàm nội tại, kiểm tra kiểu kiến trúc ATS-V, logic tách biệt, và các bộ xuất lược đồ tính đúng đắn phát ra danh mục lược đồ tính đúng đắn của nhân 38 quy tắc trừu tượng cho Lean, Coq, Isabelle (mảnh cấu trúc), và Agda (kiểm kê) — tách biệt với `verum export`, vốn từ chối xuất định lý sang bộ trợ giúp chứng minh ngoài theo cơ chế fail-closed với mã thoát `106`. Ngân sách kiểm toán: một người đánh giá trong một phiên. | `proof_checker.rs`, `proof_checker_nbe.rs`, `proof_checker_meta.rs`, `proof_tree.rs`, `axiom.rs`, `kernel_registry.rs`, `canonical_battery.rs`, `intrinsic_dispatch.rs`, `differential.rs`, `arch.rs`, `arch_anti_pattern.rs`, `soundness/` |
| `verum_source_proof` | Kiểm chứng chứng minh mã nguồn ngoài tiến trình và phát triển có phạm vi (tệp nhị phân `verum-source-replay`). Phát triển chính xác mã nguồn Verum thông qua `verum_fast_parser` thành các phán quyết gốc di động của `verum_proof` và chạy phát lại không tin cậy bên trong một tiến trình worker chủ bị giới hạn tài nguyên. | `lib.rs`, `main.rs`, `profile.rs`, `scoped.rs`, `finite.rs` |
| `verum_core`         | IR quy trình đã định kiểu — hợp đồng ổn định giữa `verum_ast` và `verum_kernel`, được tách ra để các giai đoạn kiểm chứng dùng chung một IR thay vì suy ra lại sự kiện từ các nút AST thô. | `expr.rs`, `ty.rs`, `module.rs`, `obligation.rs` |
| `verum_diagnostics`  | Định dạng lỗi, span, nhãn, khung mã nguồn và các trình kết xuất chẩn đoán phong phú. | `diagnostic.rs`, `renderer.rs`, `rich_renderer.rs` |
| `verum_modules`      | Phân giải mô-đun, bộ nạp song song, bộ kiểm tra tính nhất quán, bộ phân giải cog, xử lý gắn kết tệp, lan truyền thông tin tinh chỉnh, bảng tầm nhìn & xuất khẩu. | `loader.rs`, `resolver.rs`, `coherence.rs`, `parallel.rs`, `cog_resolver.rs`, `file_mount.rs`, `exports.rs`, `imports.rs`, `visibility.rs` |

## Tầng 3 — Thực thi (ưu tiên VBC) {#layer-3-execution-vbc-first}

| Crate | Mục đích | Tệp chính |
|-------|---------|-----------|
| `verum_vbc`     | Mã byte Verum (VBC): tập lệnh, bộ tuần tự hóa/giải tuần tự hóa, định dạng kho lưu trữ (`.vbca`), trình thông dịch (Tầng 0), sinh mã VBC từ nguồn/IR đã định kiểu, bộ đơn hình hóa, sổ đăng ký hàm nội tại, chuyển đổi dữ liệu/trampoline FFI, trình liên kết trong bộ nhớ, kiểm tra CBGR lúc chạy. | `instruction.rs`, `bytecode.rs`, `format.rs`, `module.rs`, `archive.rs`, `serialize.rs`, `deserialize.rs`, `interpreter/`, `codegen/`, `intrinsics/`, `ffi/`, `mono/`, `linker.rs`, `cbgr.rs`, `cbgr_analysis.rs`, `value.rs`, `validate.rs` |
| `verum_codegen` | Các backend LLVM (CPU, Tầng 1 AOT) và MLIR (GPU, `@device(gpu)`). Hạ bậc VBC trực tiếp xuống LLVM IR (cộng các mô-đun hàm nội tại `.ll` nhúng sẵn — không có lớp đệm C/C++) hoặc các phương ngữ MLIR GPU; phía LLVM bao gồm phân nhánh theo target-triple, sổ đăng ký syscall, IR thanh ghi/SIMD/MMIO/ngắt và các hàm trợ giúp IR runtime; phía MLIR bao gồm phát mã nhị phân GPU AOT, kết nối phương ngữ và JIT thử nghiệm. | `llvm/vbc_lowering.rs`, `llvm/instruction.rs`, `llvm/target_triple.rs`, `llvm/syscall_registry.rs`, `llvm/runtime.rs`, `llvm/platform_ir.rs`, `llvm/native_intrinsic.rs`, `mlir/vbc_lowering.rs`, `mlir/aot/`, `mlir/jit/`, `mlir/dialect/`, `link.rs`, `proof_export.rs` |

## Tầng 4 — Điều phối & công cụ {#layer-4-orchestration-tools}

| Crate | Mục đích | Tệp chính |
|-------|---------|-----------|
| `verum_compiler`    | Điều phối quy trình biên dịch: các pha, dẫn xuất (`derives`), tính vệ sinh (`hygiene`), bộ nạp ngữ cảnh kho lưu trữ, khởi động stdlib nhúng sẵn, nạp phụ trợ siêu dữ liệu `VRMETA2`, lưu trữ định địa chỉ theo nội dung, trình biên dịch tăng dần, đường dẫn đơn mô-đun, quy trình theo giai đoạn, công cụ lint, truy vấn ngữ nghĩa, đặc tả mục tiêu, cấu hình trình liên kết, hệ thống hồ sơ. | `pipeline.rs`, `pipeline/`, `phases/`, `derives/`, `hygiene/`, `passes/`, `archive_ctx_loader.rs`, `archive_metadata.rs`, `embedded_stdlib.rs`, `embedded_stdlib_metadata.rs`, `core_source.rs`, `core_compiler.rs`, `core_cache.rs`, `precompile.rs`, `incremental_compiler.rs`, `staged_pipeline.rs`, `linker_config.rs`, `lint.rs`, `quote.rs` |
| `verum_stdlib_precompiler` | Tệp nhị phân độc lập tạo ra `target/precompiled-stdlib/runtime.vbca` và tệp phụ trợ siêu dữ liệu `VRMETA2` của nó. Được `verum_compiler/build.rs` gọi khi mã kiểm tra BLAKE3 của kho lưu trữ đệm đã cũ. Đứng ngoài `verum_cli` để tránh vòng lặp con gà–quả trứng của một CLI cần kho lưu trữ nhúng sẵn để dựng chính mình. | `main.rs` |
| `verum_lsp`         | Cài đặt Language Server Protocol (LSP 3.17): hoàn thành mã, chẩn đoán, di chuột (hover), tác vụ mã, token ngữ nghĩa, kiểm tra hợp lệ tinh chỉnh, gợi ý vét cạn, gợi ý CBGR, giá trị nội tuyến, phân cấp kiểu, chỉ mục không gian làm việc, phân tích cú pháp chế độ kịch bản. | `backend.rs`, `completion.rs`, `quick_fixes.rs`, `diagnostics.rs`, `hover.rs`, `exhaustiveness.rs`, `cbgr_hints.rs`, `refinement_validation.rs`, `semantic_tokens.rs`, `workspace_index.rs`, `source_parsing.rs`, `project_context.rs` |
| `verum_dap`         | Máy chủ Debug Adapter Protocol. | `adapter.rs`, `server.rs`, `session.rs`, `variables.rs` |
| `verum_workbench`   | Máy chủ Studio, phân tích dự án, thao tác tác nhân được rà soát, tích hợp chứng minh mã nguồn ngoài tiến trình và giao diện không gian làm việc trên trình duyệt. | `src/`, `ui/` |
| `verum_cli`         | Giao diện dòng lệnh (tệp nhị phân `verum`). Chứa mọi lệnh con: `build`, `run`, `test`, `check`, `lint`, `fmt`, `lsp`, `dap`, `studio`, `repl`, `bench`, `analyze`, `audit`, `cache`, `cog-registry`, `doc`, `doctor`, `explain`, `init`, `llm-tactic`, `package` (`publish`/`search`), `proof-draft`, `proof-repair`, `proof-repl`, `stdlib`, `verify`, `watch`, … | `main.rs`, `commands/` |
| `verum_integration_tests` | Bộ kiểm thử tích hợp đầu cuối toàn không gian làm việc. | `lib.rs` |
| `verum_test_support` | Các trình trợ giúp dùng chung làm nền cho các bộ kiểm thử, để fixture và khung đo thời gian được viết một lần thay vì lặp lại theo từng crate. | `lib.rs` |

## Các trình chạy tuân thủ (`vcs/`) {#conformance-runners-vcs}

Năm thành viên của không gian làm việc nằm ngoài `crates/`. Chúng là một phần của bản dựng Cargo workspace thay vì một kho lưu trữ riêng biệt.

| Crate | Mục đích | Tệp chính |
|-------|---------|-----------|
| `vtest`  | Trình chạy bộ kiểm thử tuân thủ. Đọc các chỉ thị `@test:` / `@level:` / `@tier:` ở đầu mỗi đặc tả `.vr` và thực thi pha được nêu tên — phân tích cú pháp, kiểm tra kiểu, kiểm chứng, biên dịch, chạy hoặc đối chiếu giữa các tầng. | `vcs/runner/vtest` |
| `vbench` | Trình chạy benchmark cho tầng `L4-performance`. | `vcs/runner/vbench` |
| `verum_vfuzz` (tệp nhị phân `vfuzz`) | Khung fuzzing dựa trên thuộc tính trên kho ngữ liệu tuân thủ. | `vcs/runner/vfuzz` |
| `isabelle_graph_import` | Nhập đồ thị lý thuyết Isabelle, dành cho đường dẫn kiểm tra chéo với trình chứng minh ngoài. | `vcs/tools/isabelle_graph_import` |
| `meta_engines` | Khung đối chiếu so sánh các bộ máy thực thi meta tại thời điểm biên dịch trên cùng một đầu vào. | `vcs/differential/meta_engines` |

## Các liên kết ngoài {#external-bindings}

Không gian làm việc con `crates/llvm/` chứa các liên kết LLVM/MLIR nội bộ trong cây mã nguồn — Verum **không** dùng `inkwell` hay `melior`; bề mặt LLVM/MLIR được sở hữu ngay trong cây mã nguồn để trình biên dịch có thể ghim chính xác API LLVM 23.1.8 mà nó dựa vào.

| Crate | Mục đích |
|-------|---------|
| `verum_llvm_sys`      | Liên kết FFI cấp thấp tới LLVM và LLD, được dựng từ mã nguồn cục bộ. |
| `verum_llvm`          | Lớp bọc Rust an toàn bên trên `verum_llvm_sys` với khả năng điều khiển tối ưu hóa chi tiết. |
| `verum_llvm_derive`   | Các macro thủ tục cho `verum_llvm`. |
| `verum_mlir_sys`      | Liên kết FFI cấp thấp tới API C của MLIR. |
| `verum_mlir`          | Liên kết Rust an toàn bên trên `verum_mlir_sys`. |
| `verum_mlir_macro`    | Các macro thủ tục cho `verum_mlir`. |
| `verum_tblgen`        | Liên kết Rust an toàn tới TableGen. |

Hai thành viên bổ sung trong không gian làm việc (`crates/cvc5-sys` và
`crates/z3-src`, nâng tổng số thành viên trong không gian làm việc lên 43 bên
cạnh 41 crate được liệt kê trong các bảng trên) cung cấp các liên kết bộ giải
SMT nội bộ chỉ được tiêu thụ riêng bởi `verum_smt`. Tầng kiểm chứng công khai
vẫn độc lập với bộ giải và không ràng buộc ngữ nghĩa ngôn ngữ với bất kỳ nhà
cung cấp bộ giải ngoài nào.

## Thứ tự dựng {#build-order}

`cargo` tự động giải quyết DAG phụ thuộc; thứ tự về mặt khái niệm là:

```
1.  verum_common, verum_error, verum_syntax, verum_proof, verum_test_support
2.  verum_ast_derive → verum_ast
3.  verum_lexer, verum_diagnostics, verum_protocol_types
4.  verum_fast_parser, verum_parser
5.  verum_core, verum_kernel, verum_source_proof
6.  verum_cbgr, verum_modules
7.  verum_vbc
8.  verum_types
9.  verum_smt
10. verum_verification
11. verum_codegen
12. verum_compiler
13. verum_stdlib_precompiler  (build-time tool, invoked by verum_compiler/build.rs)
14. verum_lsp, verum_dap, verum_workbench, verum_cli, verum_integration_tests
```

Không gian làm việc con LLVM/MLIR dưới `crates/llvm/` được dựng theo thứ tự nội bộ riêng (`*_sys` → `*_derive` / `*_macro` → các lớp bọc an toàn) và được dùng bởi `verum_codegen` (còn `verum_mlir` được dùng bởi `verum_vbc`).

## Xem thêm {#see-also}

- **[Tổng quan kiến trúc](/vi/docs/architecture/overview)** — cách các crate kết hợp thành quy trình năm tầng.
- **[Quy trình biên dịch](/vi/docs/architecture/compilation-pipeline)** — các pha theo thứ tự thực thi.
- **[Nhân tin cậy](/vi/docs/architecture/trusted-kernel)** — những gì thuộc và
  không thuộc TCB, và cách `verum_proof` cùng `verum_kernel` giữ cho lõi kiểm
  tra gọn nhẹ trong khi xuất danh mục lược đồ tính đúng đắn của nhân 38 quy tắc
  trừu tượng cho Lean, Coq, Isabelle (mảnh cấu trúc) và Agda (kiểm kê) (tách
  biệt với `verum export`, vốn từ chối xuất định lý sang bộ trợ giúp chứng minh
  ngoài với mã thoát `106`).
- **[Nội bộ CBGR](/vi/docs/architecture/cbgr-internals)** — bộ phân tích bên trong `verum_cbgr`.
- **[Mã byte VBC](/vi/docs/architecture/vbc-bytecode)** — định dạng và trình thông dịch ở trung tâm của `verum_vbc`.
