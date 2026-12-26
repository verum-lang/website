---
sidebar_position: 92
title: "Căn chỉnh liên phía — các phép kiểm tra ghim nhân ↔ Verum"
description: "Cách các khai báo `core.architecture.*` phía Verum duy trì sự thẳng hàng với các enum, struct và hàm bổ trợ `verum_kernel::arch*` phía Rust. Kỷ luật ghim, phát hiện trôi lệch, và toàn bộ bảng kiểm kê hai chiều."
slug: "/vi/docs/architecture-types/cross-side-pin"
locale: "vi"
canonicalId: "architecture-types/cross-side-pin"
canonicalSha256: "6c1cfbf9019146ef"
---

# Căn chỉnh liên phía — các phép kiểm tra ghim nhân ↔ Verum {#cross-side-alignment-kernel-verum-pin-tests}

ATS-V tách phần cài đặt của mình ra hai phía:

- **Phía Verum** (`core/architecture/*.vr`) là bề mặt mà các cog nhìn thấy khi
  chúng viết `@arch_module(...)` và các hàm bổ trợ phân tích dữ liệu thuần
  túy: các kiểu, biến thể, hàm bổ trợ, và tiên đề `@kernel_discharge(...)`.
- **Phía nhân** (`crates/verum_kernel/src/arch*.rs`) là phần cài đặt Rust
  thực hiện phân tích cú pháp `@arch_module(...)`, dựng các `Shape`, chạy
  danh mục 46 mẫu (`AP-001`..`AP-046`), và giải tỏa các bất biến kiến trúc
  thông qua các hàm nội tại (intrinsic).

Cả hai phía phải thống nhất với nhau. Bộ phân tích cú pháp chấp nhận chuỗi
biến thể `"Check"` để dựng `verum_kernel::arch::Tier::Check`; nếu kiểu ở phía Verum được đặt
tên là `Tier.TierCheck`, sẽ không có cog nào tạo ra được một khai báo có
thể phân tích cú pháp được. Bộ kiểm tra ghim liên phía loại bỏ hoàn toàn
lớp trôi lệch âm thầm này.

## 1. Những gì được giữ đồng bộ {#1-what-stays-in-sync}

Kỷ luật ghim bao phủ **mọi biến thể dùng chung, mọi thẻ biến thể, mọi hàm
bổ trợ được ghim, mọi kích thước danh sách (roster), và mọi mã RFC ổn
định** của hệ thống kiểu kiến trúc. Xem §10 để có toàn bộ bảng kiểm kê hai
chiều trên tất cả các mô-đun `core/architecture/*.vr` và
`crates/verum_kernel/src/arch*.rs`.

### 1.1 Các nguyên thủy quyền năng/ranh giới {#1-1-capability-boundary-primitives}

| Thành phần | Phía Verum | Phía nhân | Hình dạng / số biến thể |
|---|---|---|---|
| `Capability` | `core.architecture.types.Capability` | `verum_kernel::arch::Capability` | 9 |
| `ResourceTag` | `core.architecture.types.ResourceTag` | `verum_kernel::arch::ResourceTag` | 7 |
| `ExecTarget` | `core.architecture.types.ExecTarget` | `verum_kernel::arch::ExecTarget` | 4 |
| `PrivilegeRealm` | `core.architecture.types.PrivilegeRealm` | `verum_kernel::arch::PrivilegeRealm` | 4 |
| `TaskLifetime` | `core.architecture.types.TaskLifetime` | `verum_kernel::arch::TaskLifetime` | 3 |
| `ExpirationPolicy` | `core.architecture.types.ExpirationPolicy` | `verum_kernel::arch::ExpirationPolicy` | 3 |
| `PersistenceMedium` | `core.architecture.types.PersistenceMedium` | `verum_kernel::arch::PersistenceMedium` | 3 |
| `NetProtocol` | `core.architecture.types.NetProtocol` | `verum_kernel::arch::NetProtocol` | 12 |
| `NetDirection` | `core.architecture.types.NetDirection` | `verum_kernel::arch::NetDirection` | 3 |
| `Boundary` (bản ghi) | `core.architecture.types.Boundary` | `verum_kernel::arch::Boundary` | 6 trường |
| `MessageType` | `core.architecture.types.MessageType` | `verum_kernel::arch::MessageType` | 4 |
| `BoundaryInvariant` | `core.architecture.types.BoundaryInvariant` | `verum_kernel::arch::BoundaryInvariant` | 5 |
| `WireEncoding` | `core.architecture.types.WireEncoding` | `verum_kernel::arch::WireEncoding` | 5 |
| `BoundaryPhysicalLayer` | `core.architecture.types.BoundaryPhysicalLayer` | `verum_kernel::arch::BoundaryPhysicalLayer` | 4 |
| `CapabilitySchema` | `core.architecture.types.CapabilitySchema` | `verum_kernel::arch::CapabilitySchema` | 3 trường |

### 1.2 Vòng đời / nền tảng / tầng / lớp địa tầng {#1-2-lifecycle-foundation-tier-stratum}

| Thành phần | Phía Verum | Phía nhân | Số biến thể |
|---|---|---|---|
| `Lifecycle` | `core.architecture.types.Lifecycle` | `verum_kernel::arch::Lifecycle` | 9 (7 chuẩn + 2 cũ) |
| `ConfidenceLevel` | `core.architecture.types.ConfidenceLevel` | `verum_kernel::arch::ConfidenceLevel` | 3 |
| `Foundation` | `core.architecture.types.Foundation` | `verum_kernel::arch::Foundation` | 7 |
| `Tier` | `core.architecture.types.Tier` | `verum_kernel::arch::Tier` | 5 |
| `MsfsStratum` | `core.architecture.types.MsfsStratum` | `verum_kernel::arch::MsfsStratum` | 4 |
| `VerifyStrategy` | `core.architecture.types.VerifyStrategy` | `verum_kernel::arch::VerifyStrategy` | 9 |

### 1.3 Các nguyên thủy CVE (Kiến thiết / Kiểm chứng được / Thực thi được) {#1-3-cve-primitives-constructive-verifiable-executable}

| Thành phần | Phía Verum | Phía nhân | Hình dạng / số biến thể |
|---|---|---|---|
| `Purpose` (bản ghi) | `core.architecture.types.Purpose` | `verum_kernel::arch::Purpose` | 4 trường (`role`, `k_min`, `v_min`, `e_min`) |
| `ShapeDeclarations` | `core.architecture.types.ShapeDeclarations` | `verum_kernel::arch::ShapeDeclarations` | 5 trường |
| `CapabilityFieldPresence` | `core.architecture.types.CapabilityFieldPresence` | `verum_kernel::arch::CapabilityFieldPresence` | 2 trường (`requires`, `exposes`) |
| `ModuleShape` / `Shape` | `core.architecture.types.ModuleShape` | `verum_kernel::arch::Shape` | 13 trường |
| `ExecutabilitySense` | `core.architecture.types.ExecutabilitySense` | `verum_kernel::arch::ExecutabilitySense` | 3 |
| `CognitiveSubstrate` | `core.architecture.types.CognitiveSubstrate` | `verum_kernel::arch::CognitiveSubstrate` | 4 |
| `FormalAnchoring` | `core.architecture.types.FormalAnchoring` | `verum_kernel::arch::FormalAnchoring` | 7 |
| `CveThresholdK` | `core.architecture.types.CveThresholdK` | `verum_kernel::arch::CveThresholdK` | 3 |
| `CveThresholdV` | `core.architecture.types.CveThresholdV` | `verum_kernel::arch::CveThresholdV` | 3 |
| `CveThresholdE` | `core.architecture.types.CveThresholdE` | `verum_kernel::arch::CveThresholdE` | 3 |
| `CveAxisMode` | `core.architecture.types.CveAxisMode` | `verum_kernel::arch::CveAxisMode` | 3 |
| `CveClosure` (bản ghi) | `core.architecture.types.CveClosure` | `verum_kernel::arch::CveClosure` | 3 trường |
| `SelfReferenceWitness` | `core.architecture.types.SelfReferenceWitness` | `verum_kernel::arch::SelfReferenceWitness` | 3 trường |
| `FixpointClass` | `core.architecture.types.FixpointClass` | `verum_kernel::arch::FixpointClass` | 3 trường |
| `FixpointCategory` | `core.architecture.types.FixpointCategory` | `verum_kernel::arch::FixpointCategory` | 4 |
| `EndomorphismClass` | `core.architecture.types.EndomorphismClass` | `verum_kernel::arch::EndomorphismClass` | 4 |
| `FixpointTheorem` | `core.architecture.types.FixpointTheorem` | `verum_kernel::arch::FixpointTheorem` | 4 |

### 1.4 Phân loại khuyết tật {#1-4-defect-taxonomy}

| Thành phần | Phía Verum | Phía nhân | Hình dạng / số biến thể |
|---|---|---|---|
| `ArchitecturalDefect` | `core.architecture.types.ArchitecturalDefect` | `verum_kernel::arch::ArchitecturalDefect` | 10 trường |
| `DefectKind` | `core.architecture.types.DefectKind` | `verum_kernel::arch::DefectKind` | 4 |
| `Resolution` | `core.architecture.types.Resolution` | `verum_kernel::arch::Resolution` | 3 |
| `AntiPatternCode` | `core.architecture.anti_patterns.AntiPatternCode` | `verum_kernel::arch_anti_pattern::AntiPatternCode` | 46 |
| `AntiPatternViolation` | `core.architecture.anti_patterns.AntiPatternViolation` | `verum_kernel::arch_anti_pattern::AntiPatternViolation` | 5 trường |
| `Severity` | `core.architecture.anti_patterns.Severity` | `verum_kernel::arch_anti_pattern::Severity` | 3 |
| `DiagnosticContext` | `core.architecture.anti_patterns.DiagnosticContext` | `verum_kernel::arch_anti_pattern::DiagnosticContext` | bản ghi (bản phản chiếu tóm tắt Verum / ngữ cảnh nhân đầy đủ) |

### 1.5 Cấp độ kho ngữ liệu (Corpus) {#1-5-corpus-level}

| Thành phần | Phía Verum | Phía nhân | Hình dạng / số biến thể |
|---|---|---|---|
| `CorpusInvariant` | `core.architecture.corpus.CorpusInvariant` | `verum_kernel::arch_corpus::CorpusInvariant` | 4 |
| `CorpusViolation` | `core.architecture.corpus.CorpusViolation` | `verum_kernel::arch_corpus::CorpusViolation` | bản ghi |
| `CorpusReport` | `core.architecture.corpus.CorpusReport` | `verum_kernel::arch_corpus::CorpusReport` | bản ghi |

Đối với việc phân tích cú pháp thuộc tính, `core.architecture.parse.ArchParseError`
phản chiếu 5 biến thể lỗi chuẩn tắc phía Verum (`UnknownField`, `InvalidValue`,
`MissingRequired`, `UnknownVariant`, `NotAnArchModuleAttribute`) và triển khai
`Display`, `Debug`, `PartialEq`, và `Eq`, trong khi
`verum_kernel::arch_parse::ArchParseError` bổ sung thêm biến thể thứ 6 chỉ có
ở nhân là `DuplicateDeclaration` cho các khai báo hoặc trường bị lặp mà không
có thứ tự ưu tiên ghi đè ngầm định.

### 1.6 Căn chỉnh hàm bổ trợ {#1-6-helper-function-alignment}

Bộ kiểm tra ghim cưỡng chế rằng các phương thức `tag()` / `code()` /
`rank()` / vị từ được ghim ở phía nhân đều có các hàm bổ trợ `public fn`
tương ứng ở phía Verum trên khắp `core/architecture/*.vr`:

- `tier_tag`, `tier_compatible_with`, `stratum_tag`, `stratum_is_admissible`
- `foundation_tag`, `foundation_directly_subsumed_by`
- `lifecycle_tag`, `lifecycle_rank`, `lifecycle_cve_glyph`,
  `lifecycle_is_mature_corpus_forbidden`
- `capability_tag`, `cve_closure_degree`, `cve_closure_is_fully_closed`,
  `verify_strategy_tag`, `verify_strategy_rank`
- `executability_sense_tag`, `executability_sense_is_canonical_e`,
  `executability_sense_canonical_unique`
- `cognitive_substrate_tag`, `cognitive_substrate_default`
- `formal_anchoring_tag`, `formal_anchoring_default`
- `cve_threshold_k_tag`, `cve_threshold_v_tag`, `cve_threshold_e_tag`,
  `purpose_default`, `shape_declarations_empty`
- `defect_kind_tag`, `resolution_tag`, `self_reference_witness_unspecified`
- `fixpoint_class_tag`, `fixpoint_class_is_canonical`,
  `fixpoint_class_banach`, `fixpoint_class_tarski`,
  `fixpoint_class_adamek`, `fixpoint_class_custom_fixpoint`,
  `fixpoint_class_tags_distinct`, `fixpoint_class_canonical_triples`
- `cve_axis_mode_tag`, `seven_configurations_closure_witness`,
  `seven_configurations_closure_exhaustive`
- `anti_pattern_code_str`, `anti_pattern_name`, `anti_pattern_full_roster`
- `corpus_invariant_full_list`, `corpus_invariant_roster_size_invariant`,
  `corpus_invariant_tag`
- `arch_module_canonical_fields`, `arch_module_field_count_invariant`
- `observer_full_canonical_roster`, `observer_roster_size_invariant`,
  `modal_is_temporal`, `modal_is_modal`
- 13 hàm khởi tạo quyền năng tiện dụng trong `core/architecture/types.vr`
  (`capability_time_bounded`, `capability_spawn_structured`,
  `capability_spawn_detached`, `capability_spawn_deadlined`,
  `capability_persist_database`, `capability_persist_disk`,
  `capability_persist_log`, `capability_http_inbound`,
  `capability_http2_inbound`, `capability_http3_inbound`,
  `capability_http_outbound`, `capability_grpc_inbound`,
  `capability_websocket_inbound`)
- 2 hàm khởi tạo `ExpirationPolicy` tiện dụng
  (`expiration_after_duration`, `expiration_at_seconds`)

## 2. Hợp đồng kiểm tra ghim {#2-the-pin-test-contract}

Bộ kiểm tra ghim liên phía nằm tại
`crates/verum_kernel/tests/k_arch_v_alignment.rs` (chạy qua
`cargo test -p verum_kernel --test k_arch_v_alignment`) và tổ chức các bất
biến của mình thành chín dải cấu trúc:

| Dải | Phạm vi bao phủ |
|---|---|
| Căn chỉnh biến thể & định dạng | Tập biến thể và các chuỗi thẻ của mọi enum dùng chung (`Tier`, `MsfsStratum`, `Foundation`, `Lifecycle`, `Capability`, `VerifyStrategy`, `AntiPatternCode`, các nguyên thủy CVE, `FixpointClass`, `SelfReferenceWitness`, `ArchitecturalDefect`, `Observer`, `ModalAssertion`, `CveClosure`, `CapabilityFieldPresence`) |
| Ghim danh sách & bao đóng | Kích thước danh sách chính xác (`AntiPatternCode` = 46, `Observer` = 5, `CorpusInvariant` = 4, `arch_module_canonical_fields` = 13) và `seven_configurations_closure_exhaustive` 27 ô vét cạn |
| Hiện diện mô-đun & tái xuất | `composition.vr`, `corpus.vr`, `phase.vr`, `parse.vr`, và các mục tái xuất đồng cấp trong `core/architecture/mod.vr` |
| Hiện diện hàm bổ trợ, bộ phân tích cú pháp & kiểm tra | Các hàm `check_*` cho toàn bộ 46 phản mẫu, các phép kiểm tra & tiên đề red-team, bộ phân tích cú pháp thuộc tính định kiểu, các kiểu thuộc tính phụ trợ, và các hàm bổ trợ hiện thực hóa cho `counterfactual`, `adjunction`, và `yoneda` |
| Bao phủ thư viện chuẩn & sổ đăng ký | Mức độ bao phủ `@arch_module(...)` trên `core/math/`, `core/verify/`, `core/proof/`, bao phủ phổ quát trên `core/`, và `frameworks/registry.vr` đối chiếu `frameworks/mod.vr` |
| Bản thể học quyền năng & dữ liệu red-team | `canonical_capability_registry()` phía nhân (7 thẻ chuẩn) ↔ `capability_ontology.vr` và sự lan truyền `PhaseInputs` |
| Đường ống trình biên dịch & suy luận quyền năng | `Session.arch_shape_registry`, các khe `PhaseInputs` liên cog, tổng hợp trích dẫn `@framework` trên toàn mô-đun, bản thể học suy luận quyền năng cấp thân hàm và các bộ duyệt AST |
| Bộ duyệt ngang hàng bắc cầu | Bộ duyệt DFS `arch_transitive.rs`, sự lan truyền `PhaseInputs`, các bộ phân giải `Session`, và phép kiểm tra hoạt động thực chất ở độ sâu `≥ 2` |
| Vệ sinh tệp công khai | `pin_no_internal_references_in_arch_vr` đảm bảo `core/architecture/*.vr` không chứa bất kỳ tham chiếu đường dẫn đặc tả nội bộ nào |

**Ba bất biến cấu trúc:**

1. **Đẳng thức tập biến thể.** Đối với mọi enum được ghim trong §1, tập
   các thẻ biến thể do các phương thức `tag()` / `code()` / `name()` ở phía
   nhân tạo ra phải bằng với danh sách chuẩn đã ghim, và mọi token biến thể
   tương ứng đều phải tồn tại ở phía Verum.
2. **Ghim kích thước danh sách.** Mọi hàm bổ trợ trả về toàn bộ danh sách
   (`observer_full_canonical_roster`, `anti_pattern_full_roster`,
   `corpus_invariant_full_list`, `arch_module_canonical_fields`,
   `seven_configurations_closure_exhaustive`) đều được ghim vào kích thước
   chính xác hoặc miền vét cạn của nó. Việc mở rộng danh mục đòi hỏi phải
   cập nhật ghim trong cùng một tập thay đổi.
3. **Sự hiện diện của hàm bổ trợ.** Mọi hàm bổ trợ hiện thực hóa đều phải
   tồn tại dưới dạng `public fn <helper_name>` trong `core/architecture/*.vr`,
   trong khi hệ thống kiểu Rust cưỡng chế đối tác tương ứng ở phía nhân.

Khi CI chạy bộ kiểm tra ghim, sự trôi lệch theo bất kỳ hướng nào cũng sẽ
thất bại kèm theo thông báo chẩn đoán nêu rõ tên thành phần bị thiếu hoặc
không khớp.

## 3. Vì sao là một bài kiểm tra thực thụ thay vì một chú thích {#3-why-a-real-test-rather-than-a-comment}

Những chú thích khẳng định "sự căn chỉnh liên phía đã được ghim" mà không
có một bài kiểm tra thực thi được sẽ tạo ra một *bất biến dối trá*: khai báo
ở phía Verum có thể âm thầm tách rời khỏi bộ phân tích cú pháp của nhân
(ví dụ, khai báo `| TierCheck` trong khi `verum_kernel::arch_parse::parse_tier` chỉ chấp
nhận `"Check"`). `pin_tier_variants_aligned` khẳng định tường minh cả việc
`| Check` có mặt lẫn việc `| TierCheck` vắng mặt, biến quy tắc căn chỉnh
thành một phép kiểm tra được cưỡng chế khi biên dịch thay vì văn xuôi.

## 4. Thêm một biến thể mới — quy trình làm việc {#4-adding-a-new-variant-the-workflow}

Việc thêm một khái niệm kiến trúc mới (một biến thể `Capability` mới, một
giai đoạn `Lifecycle` mới, hoặc một mã phản mẫu mới) tuân theo một tập thay
đổi có khuôn mẫu cố định:

1. **Cập nhật phía nhân trước.** Thêm biến thể enum Rust trong
   `crates/verum_kernel/src/arch*.rs`, nhánh `tag()` / `code()` / `name()`
   của nó, và bất kỳ phương thức `impl` hay phần mở rộng `check_*` nào.
2. **Cập nhật phía Verum.** Thêm biến thể vào tệp
   `core/architecture/*.vr` tương ứng, cùng với nhánh hàm bổ trợ `public fn`
   và mục tái xuất trong `core/architecture/mod.vr` nếu áp dụng.
3. **Cập nhật bài kiểm tra ghim.** Tăng kích thước danh sách kỳ vọng và
   thêm biến thể/thẻ/phép kiểm tra mới vào
   `crates/verum_kernel/tests/k_arch_v_alignment.rs`.
4. **Cập nhật tài liệu.** Mở rộng trang danh mục liên quan (phản mẫu,
   nguyên thủy, MTAC, CVE) để mô tả biến thể mới.

Một tập thay đổi thiếu bất kỳ bước mã nguồn nào sẽ trượt CI ngay lập tức.

## 5. Các ghim kỷ luật thư viện chuẩn {#5-stdlib-discipline-pins}

Ngoài việc căn chỉnh bề mặt nhân ↔ Verum, `k_arch_v_alignment.rs` còn
cưỡng chế các bất biến kỷ luật thư viện chuẩn trên `core/`:

### `pin_math_cogs_have_arch_module` {#pinmathcogshavearchmodule}

Mọi tệp `.vr` nằm trực tiếp dưới `core/math/` đều phải mang một khai báo
tự chứng thực `@arch_module(...)` (với ngưỡng sàn ít nhất 60 tệp). Các thư
mục con (`frameworks/`, `foundations/`) được kiểm tra bởi ghim bao phủ phổ
quát và ghim sổ đăng ký.

### `pin_registry_covers_mod_mounts` {#pinregistrycoversmodmounts}

Mọi đích `mount core.math.frameworks.X` công khai trong
`core/math/frameworks/mod.vr` đều phải được đăng ký qua
`registry_register(r, framework_record_new(...))` trong
`core/math/frameworks/registry.vr`:

- Tất cả 15 đích mount chuẩn (`lurie_htt`, `schreiber_dcct`,
  `connes_reconstruction`, `petz_classification`, `arnold_catastrophe`,
  `baez_dolan`, `owl2_fs`, `diakrisis`, `diakrisis_biadjunction`,
  `diakrisis_stack_model`, `diakrisis_extensions`, `diakrisis_acts`,
  `bounded_arithmetic`, `registry`, `msfs`) đều xuất hiện trong `mod.vr`.
- Tất cả 29 framework đã đăng ký — 15 ở tầng Standard (7 gói trích dẫn +
  6 cài đặt nền tảng `zfc_two_inacc`, `hott`, `cubical`, `mltt`, `cic`,
  `eff` + `diakrisis` + `actic.raw`) cộng với 14 mục VerifiedExtension
  (4 phần mở rộng diakrisis + 4 danh mục MSFS + 6 mục số học bị chặn) — đều
  xuất hiện trong `registry.vr`.
- `populate_full_canonical` và `expected_full_canonical_count()` được phơi
  bày và khớp chính xác với số lượng đăng ký theo nghĩa đen là 29.

### `pin_no_internal_references_in_arch_vr` {#pinnointernalreferencesinarchvr}

Tất cả mười hai tệp dưới `core/architecture/*.vr` đều không được chứa bất
kỳ tham chiếu đường dẫn đặc tả nội bộ nào, giữ cho bề mặt thư viện chuẩn
hoàn toàn tự khép kín.

### `pin_capability_ontology_aligned` {#pincapabilityontologyaligned}

Hàm tĩnh phía nhân `verum_kernel::arch::canonical_capability_registry()`
trả về cùng 7 thẻ quyền năng chuẩn (`logger`, `metrics`, `tracing`,
`config_read`, `config_admin`, `supervisor_spawn`, `kernel_intrinsic`) được
khai báo trong `core/architecture/capability_ontology.vr`. Việc thêm một
quyền năng chuẩn mới đòi hỏi phải cập nhật đồng thời cả hai phía và ghim
này.

### `pin_phase_inputs_wires_red_team_data` {#pinphaseinputswiresredteamdata}

`verum_kernel::arch_phase::run_arch_phase_one_with` điền mặc định
`DiagnosticContext.capability_ontology_registry` từ
`canonical_capability_registry()`, kích hoạt các phép kiểm tra bản thể học
quyền năng tùy chỉnh AT-1 trong các bản dựng trình biên dịch thực tế thay vì
chỉ trong các bài kiểm tra đơn vị cô lập.

### `pin_compiler_phase_wires_foreign_foundation_constructs` {#pincompilerphasewiresforeignfoundationconstructs}

`crates/verum_compiler/src/pipeline/ats_v_phase.rs` gọi
`run_arch_phase_one_with` (không phải `run_arch_phase_one` trần) và dựng
`PhaseInputs` với `foreign_foundation_constructs` được trích xuất qua
`extract_foreign_foundation_constructs`, kích hoạt
`AP-026 FoundationContentMismatch` trong các bản dựng thực tế.

### `pin_verify_cogs_have_arch_module` / `pin_proof_cogs_have_arch_module` {#pinverifycogshavearchmodule-pinproofcogshavearchmodule}

Mọi tệp `.vr` nằm trực tiếp dưới `core/verify/` và `core/proof/` đều phải
mang một khai báo tự chứng thực `@arch_module(...)`.

### `pin_universal_arch_module_coverage_in_core` {#pinuniversalarchmodulecoverageincore}

Thư viện chuẩn `core/` duy trì **100% độ bao phủ `@arch_module`** trên
toàn bộ các tệp `.vr` mang khai báo mô-đun: mọi tệp `.vr` nằm đệ quy
dưới `core/` (loại trừ `target/`) mà phân tích cú pháp được với tiêu đề
`module core...;` đều phải mang siêu dữ liệu ranh giới mô-đun
`@arch_module(...)` hợp lệ được chấp nhận bởi
`verum_fast_parser::FastParser` và
`verum_kernel::arch_parse::declared_arch_shape_of_module`. Phép kiểm tra
này khẳng định độ bao phủ khai báo hoàn chỉnh với zero tệp mang mô-đun
chưa được chú thích (không phải độ bao phủ chứng minh hay sự tuân thủ của
mô-đun), được hậu thuẫn bởi ngưỡng sàn an toàn chống thoái lui trong
`k_arch_v_alignment.rs` (ít nhất 1500 cog có chú thích) nhằm chống lại
việc xóa nhầm thư mục. Các tệp không có tiêu đề `module core...;` sẽ
được tự động bỏ qua.

### `pin_counterfactual_helpers_present` / `pin_adjunction_helpers_present` / `pin_yoneda_helpers_present` {#pincounterfactualhelperspresent-pinadjunctionhelperspresent-pinyonedahelperspresent}

Ba ghim hiện thực hóa khẳng định rằng
`core/architecture/counterfactual.vr`, `adjunction.vr`, và `yoneda.vr` cung
cấp đầy đủ bề mặt các hàm bổ trợ `public fn` về thẻ, vị từ và ghim tính
đúng đắn của chúng.

## 6. Các ghim đường ống trình biên dịch và suy luận quyền năng {#6-compiler-pipeline-and-capability-inference-pins}

Sáu ghim khóa chặt ranh giới giữa `verum_kernel` và `verum_compiler` để
việc phân giải liên cog và suy luận quyền năng cấp thân hàm được thực thi
trong các lần biên dịch thực tế:

- **`pin_phase_inputs_cross_cog_fields_present`** — xác minh rằng
  `PhaseInputs` phơi bày `composed_foundations`, `cited_lifecycles`, và
  `callee_tiers`, và rằng `run_arch_phase_one_with` lan truyền cả ba vào
  `DiagnosticContext` (kích hoạt `AP-005`, `AP-009`, và `AP-004`).
- **`pin_compiler_session_arch_shape_registry_present`** — xác minh rằng
  `verum_compiler::session::Session` phơi bày `arch_shape_registry`,
  `register_arch_shape`, `resolve_composed_foundations`,
  `resolve_cited_lifecycles`, và `resolve_callee_tiers`, và rằng
  `ats_v_phase.rs` gọi chúng thông qua
  `run_arch_phase_for_attrs_registry_aware`.
- **`pin_compiler_phase_aggregates_module_wide_framework_citations`** —
  xác minh rằng `ats_v_phase.rs` duyệt `module.items` thông qua
  `collect_module_wide_foreign_foundations(module)` để `AP-026` nhìn thấy
  các trích dẫn `@framework(...)` trên toàn bộ thân mô-đun.
- **`pin_capability_inference_ontology_present`** — xác minh rằng
  `verum_kernel::arch_capability_inference::ontology_size()` có ít nhất 30
  mục, các đường dẫn thư viện chuẩn quy tắc (như `core.io.fs.read_file`,
  `core.net.http.get`, `core.shell.exec`) được phân giải qua
  `lookup_capability`, và các đường dẫn không xác định trả về `None`.
- **`pin_phase_inputs_inferred_used_capabilities_present`** — xác minh rằng
  `PhaseInputs.inferred_used_capabilities` lan truyền vào
  `DiagnosticContext.inferred_used_capabilities` cho `AP-001`.
- **`pin_compiler_phase_walks_body_for_capability_inference`** — xác minh
  rằng `ats_v_phase.rs` nối cả việc duyệt từng mục
  (`infer_used_capabilities_in_item`) lẫn suy luận mô-đun bắc cầu dựa trên
  hàng (`infer_module_summaries`, `extract_module_facts`,
  `walk_expr_for_facts`) thông qua `lookup_capability`.

## 7. Các ghim bộ duyệt ngang hàng bắc cầu {#7-transitive-peer-walker-pins}

Bao đóng bắc cầu đa bước (`AP-019` + `AP-024`) có dải bốn ghim riêng khóa
chặt ranh giới nhân ↔ trình biên dịch cho phép duyệt DFS liên cog.

Bộ duyệt nằm ở phía nhân trong
`crates/verum_kernel/src/arch_transitive.rs`. Hai bộ điều hợp chính sách
(`resolve_transitive_lifecycle_regressions`,
`resolve_transitive_foundation_downgrades`) kết hợp với
`for_each_transitive_peer` và lọc các lượt ghé thăm theo `depth ≥ 2` —
các phép kiểm tra trực tiếp một bước vốn đã được xử lý bởi bề mặt phân
giải ngang hàng tiêu chuẩn. `Session` của trình biên dịch phơi bày
`resolve_transitive_lifecycle_regressions` và
`resolve_foundation_downgrades`, điền các trường `PhaseInputs` tương ứng
(`transitive_lifecycle_regressions`, `foundation_downgrades`) để lan
truyền vào `DiagnosticContext`.

### `pin_transitive_walker_present` {#pintransitivewalkerpresent}

Khẳng định rằng `crates/verum_kernel/src/arch_transitive.rs` cung cấp bề
mặt chuẩn:

- `pub fn for_each_transitive_peer`
- `pub fn resolve_transitive_lifecycle_regressions`
- `pub fn resolve_transitive_foundation_downgrades`
- `pub const MAX_TRANSITIVE_DEPTH`
- `pub struct PeerVisit`

`MAX_TRANSITIVE_DEPTH = 32` là cận độ sâu an toàn chống chu trình.

### `pin_phase_inputs_transitive_fields_present` {#pinphaseinputstransitivefieldspresent}

Khẳng định cả việc `PhaseInputs` phơi bày
`transitive_lifecycle_regressions` và `foundation_downgrades` lẫn việc
`run_arch_phase_one_with` lan truyền chúng vào `DiagnosticContext`.

### `pin_session_transitive_resolvers_present` {#pinsessiontransitiveresolverspresent}

Khẳng định rằng `crates/verum_compiler/src/session.rs` phơi bày
`resolve_transitive_lifecycle_regressions` và
`resolve_foundation_downgrades`, và rằng
`crates/verum_compiler/src/pipeline/ats_v_phase.rs` gọi chúng và điền các
trường `PhaseInputs` tương ứng.

### `pin_transitive_resolver_correctness` {#pintransitiveresolvercorrectness}

Một ghim hoạt động thực chất dựng một sổ đăng ký ba cog (định lý `start`
→ định lý `A` → giả thuyết `B`), gọi
`resolve_transitive_lifecycle_regressions`, và khẳng định rằng đúng một
chuỗi suy thoái được báo cáo với `intermediate = "A"` và `terminal = "B"`.
Cạnh trực tiếp `start → A` không bị suy thoái; chỉ chuỗi có độ sâu 2 đi qua
`A` tới `B` mới vi phạm.

Mọi bộ phân giải đa bước bổ sung trong dải này đều kết hợp với
`for_each_transitive_peer` thay vì sao chép lại logic duyệt DFS và phòng
tránh chu trình.

## 8. Tích hợp gói chẩn đoán {#8-diagnostic-bundle-integration}

Cổng `verum audit --arch-discharges` (cũng được gọi bởi
`verum audit --bundle`, lệnh xuất các chẩn đoán thực thi gắn với lượt chạy
với `l4_load_bearing: false`) duyệt qua danh sách tĩnh `arch_intrinsics`
trong `crates/verum_cli/src/commands/audit.rs`.
`pin_audit_bundle_walks_all_ats_v_intrinsics` ghim toàn bộ **20** mục được
duyệt bởi `audit.rs`:

- **Cơ sở (8):** `kernel_arch_capability_discipline`,
  `kernel_arch_boundary_check`, `kernel_arch_composition_check`,
  `kernel_arch_lifecycle_check`, `kernel_arch_foundation_consistency`,
  `kernel_arch_anti_pattern_check`, `kernel_arch_cve_closure`,
  `kernel_arch_soundness_v0`
- **Bề mặt (4):** `kernel_arch_mtac_calculus`,
  `kernel_arch_counterfactual_engine`,
  `kernel_arch_adjunction_analyzer`, `kernel_arch_yoneda_equivalence`
- **Bộ máy vận hành (4):** `kernel_arch_composition_engine`,
  `kernel_arch_composition_associative`,
  `kernel_arch_corpus_verify`, `kernel_arch_phase_orchestrator`
- **Đóng kín red-team (4):** `kernel_arch_capability_ontology_check`
  (AT-1), `kernel_arch_yoneda_canonical_roster_complete` (AT-3),
  `kernel_arch_theorem_cve_required` (AT-2),
  `kernel_arch_consumes_format_check` (AT-5)

Ngoài ra, `crates/verum_kernel/src/intrinsic_dispatch.rs` và
`core/architecture/anti_patterns.vr` đăng ký thêm **8 hàm nội tại
CVE-AH** (`kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check`,
`kernel_arch_self_reference_check`), nâng tổng số lên 28 hàm nội tại
`kernel_arch_*` trên toàn bảng điều phối của nhân.

## 9. Tham chiếu chéo {#9-cross-reference}

- [Bề mặt hiện thực hóa](./operationalisation.md)
- [Mô hình hóa mối đe dọa đối kháng — các vector tấn công đã đóng](./red-team.md)
- [Tổng quan danh mục phản mẫu](./anti-patterns/overview.md)

## 10. Toàn bộ bảng đối chiếu kiểm kê hai chiều {#10-full-bidirectional-inventory-diff}

Hệ sinh thái kiểu kiến trúc được chia thành ba vùng trên
`core/architecture/*.vr` và `crates/verum_kernel/src/arch*.rs`.

### 10.1 Vùng phản chiếu dùng chung (84 kiểu) {#10-1-shared-zone-47-types-alignment-pinned}

Cả khai báo Rust (`pub enum` / `pub struct` trong
`crates/verum_kernel/src/arch*.rs`) và Verum (`public type` trong
`core/architecture/*.vr`) đều tồn tại cho **84 kiểu** trên mười cặp mô-đun:

| Cặp mô-đun (`core/architecture/` ↔ `verum_kernel::`) | Số lượng | Các kiểu |
|---|---|---|
| `types.vr` ↔ `arch.rs` | 41 | Các nguyên thủy quyền năng/ranh giới, vòng đời/nền tảng/tầng/lớp địa tầng, CVE, điểm bất động, khuyết tật, `CapabilityFieldPresence`, và `ModuleShape`/`Shape` liệt kê trong §1.1–§1.4 |
| `anti_patterns.vr` ↔ `arch_anti_pattern.rs` | 4 | `AntiPatternCode`, `Severity`, `AntiPatternViolation`, `DiagnosticContext` |
| `corpus.vr` ↔ `arch_corpus.rs` | 3 | `CorpusInvariant`, `CorpusViolation`, `CorpusReport` |
| `composition.vr` ↔ `arch_composition.rs` | 1 | `CompositionResult` |
| `parse.vr` ↔ `arch_parse.rs` | 1 | `ArchParseError` (5 biến thể phía Verum triển khai `Display`, `Debug`, `PartialEq`, `Eq`; nhân bổ sung biến thể thứ 6 `DuplicateDeclaration`) |
| `phase.vr` ↔ `arch_phase.rs` | 4 | `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` |
| `mtac.vr` ↔ `arch_mtac.rs` | 11 | `TimePoint`, `DecisionOption`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ComplexityClass`, `Reversibility`, `ArchEvolution`, `CounterfactualPair`, `AdjunctionWitness` |
| `counterfactual.vr` ↔ `arch_counterfactual.rs` | 6 | `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport` |
| `adjunction.vr` ↔ `arch_adjunction.rs` | 9 | `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `PreservedCoverage`, `GainedCoverage`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis` |
| `yoneda.vr` ↔ `arch_yoneda.rs` | 4 | `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` |

Các enum lõi, kích thước danh sách và bề mặt hàm bổ trợ trên mười mô-đun
này được ghim bởi `crates/verum_kernel/tests/k_arch_v_alignment.rs` và
được tái xuất thông qua `core/architecture/mod.vr`.

### 10.2 Vùng chỉ có ở nhân (24 kiểu) — bộ phân tích cú pháp, pha và nội bộ bộ giải {#10-2-kernel-only-zone-9-types-parser-internal-attributes}

Các kiểu Rust này chỉ tồn tại ở phía nhân vì chúng là **các biểu diễn thuộc
tính nội bộ, hệ thống nối pha, bộ mô tả thăm dò, trạng thái suy luận hàng,
hoặc trạng thái bộ duyệt DFS** mà mã `.vr` của người dùng không bao giờ
khởi tạo trực tiếp:

| Tệp | Các kiểu chỉ có ở nhân | Vai trò |
|---|---|---|
| `arch.rs` | `LifecycleMeta`, `BridgeTier`, `DeterministicMarker`, `MtacDecisionAttr`, `MtacModality`, `ArchCorpusAttr` | Bảng siêu dữ liệu vòng đời theo từng biến thể và tải trọng thuộc tính đã phân tích cú pháp của `@bridge_tier(...)`, `@deterministic`, `@mtac_decision(...)`, và `@arch_corpus(...)` |
| `arch_anti_pattern.rs` | `AntiPatternBand`, `AntiPatternCodeMeta`, `ForbiddenCitation`, `ForbiddenRegisterKind`, `ShapeDelta` | Phân loại/siêu dữ liệu dải danh mục và đầu vào khuyết tật nội bộ cho `AP-006`, `AP-009`, `AP-024`, và `AP-025` |
| `arch_capability_inference.rs` | `OntologyEntry` | Mục bảng bản thể học ánh xạ tĩnh đường dẫn gọi → `Capability` cho suy luận cấp thân hàm |
| `arch_phase.rs` | `PhaseInputs` | Đầu vào do trình biên dịch cung cấp được `run_arch_phase_one_with` chuyển tiếp vào `DiagnosticContext` |
| `arch_probe.rs` | `ProbeOutcome`, `AntiPatternProbe` | Các kiểu khung thăm dò hoạt động thực chất tổng hợp để tự kiểm thử phản mẫu |
| `arch_rows.rs` | `RowVar`, `AtomFact`, `Row`, `Summary`, `FnFacts`, `ModuleFacts`, `UnresolvedEdge`, `ModuleSummaries` | Trạng thái bộ giải suy luận quyền năng liên thủ tục đa hình hàng |
| `arch_transitive.rs` | `PeerVisit` | Bản ghi lượt ghé thăm từng bước do `for_each_transitive_peer` phát ra |

Việc giữ các thành phần nội bộ tạm thời của bộ phân tích cú pháp, pha và
bộ giải ở phía nhân giúp tránh ràng buộc các mô-đun `.vr` hướng tới người
dùng vào những bố cục nội bộ chưa ổn định của trình biên dịch.

### 10.3 Vùng chỉ có ở Verum (1 kiểu) — bản ghi sổ đăng ký bản thể học quyền năng {#10-3-verum-only-zone-37-types-analysis-libraries}

| Mô-đun | Kiểu chỉ có ở Verum | Mục đích |
|---|---|---|
| `core.architecture.capability_ontology` | `CapabilityRegistration` | Bản ghi sổ đăng ký theo từng quyền năng (`name`, mô tả, cờ đặc quyền, siêu dữ liệu lỗi thời) hậu thuẫn `ATS_V_CANONICAL_CAPABILITIES` để đóng kín AT-1 |

Ở phía nhân, `verum_kernel::arch::canonical_capability_registry()` phơi bày
trực tiếp các tên thẻ chuẩn dưới dạng `Vec<String>`, và
`pin_capability_ontology_aligned` xác minh đẳng thức tập thẻ chính xác
giữa hai phía.

### 10.4 Đọc bảng kiểm kê {#10-4-reading-the-inventory}

Để kiểm toán tình trạng căn chỉnh cho một khái niệm cụ thể (ví dụ,
`ResourceTag` hoặc `CounterfactualReport`):

1. Định vị kiểu đó trong §1 hoặc §10.1 để xác nhận mô-đun phía Verum và
   đối tác phía nhân của nó.
2. Mở `crates/verum_kernel/tests/k_arch_v_alignment.rs` và tra cứu ghim
   tương ứng:
   - Các ghim cấp biến thể (`pin_tier_variants_aligned`,
     `pin_lifecycle_variants_aligned`, `pin_capability_variants_aligned`,
     `pin_anti_pattern_code_count_canonical`,
     `pin_observer_canonical_roster_size_five`,
     `pin_modal_assertion_six_operators`, v.v.).
   - Các ghim mô-đun/hàm bổ trợ (`pin_composition_module_present`,
     `pin_corpus_module_present`, `pin_phase_module_present`,
     `pin_parse_module_present`, `pin_counterfactual_helpers_present`,
     `pin_adjunction_helpers_present`, `pin_yoneda_helpers_present`).
   - Các ghim tái xuất và bao phủ thư viện chuẩn
     (`pin_mod_re_exports_full_surface`,
     `pin_universal_arch_module_coverage_in_core`).
