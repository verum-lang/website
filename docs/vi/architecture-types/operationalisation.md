---
sidebar_position: 90
title: "Hiện thực hóa — các hàm bổ trợ dữ liệu thuần túy và chốt tính đúng đắn"
description: "Cách các khái niệm phương pháp luận ATS-V được công khai dưới dạng `public fn` phía Verum: thứ bậc vòng đời, tính hợp lệ phân tầng, bao hàm nền tảng, phân loại thức thái, danh sách bộ quan sát. Kèm theo kỷ luật chốt tính đúng đắn giúp phát hiện độ lệch trước CI."
slug: "/vi/docs/architecture-types/operationalisation"
locale: "vi"
canonicalId: "architecture-types/operationalisation"
canonicalSha256: "e55a4e7ba32d2714"
---

# Hiện thực hóa — các hàm bổ trợ dữ liệu thuần túy và chốt tính đúng đắn {#operationalisation-pure-data-helpers-and-soundness-pins}

ATS-V tồn tại ở ba tầng:

1. **Bề mặt khai báo** — `@arch_module(...)`, `Capability`,
   `Lifecycle`, … cú pháp mà các cog dùng để tự chú thích.
2. **Hiện thực hóa** — các hàm bổ trợ `public fn` trong các tệp `.vr`
   dùng để tính toán các thuộc tính có ý nghĩa phương pháp luận từ
   các kiểu bề mặt: `lifecycle_rank`, `tier_compatible_with`,
   `foundation_directly_subsumed_by`, …
3. **Giải phóng tại nhân** — các tiên đề `@kernel_discharge(...)` cho
   những bất biến mà bề mặt khai báo không thể quyết định cục bộ
   (suy luận luồng quyền năng, phân tích cấp thân hàm, kiểm chứng
   hình thức tự động).

Trang này liệt kê bề mặt tầng 2 và các **chốt tính đúng đắn**
(soundness pins) — những hàm phía Verum giúp phát hiện độ lệch ngay
giữa các hàm bổ trợ với nhau.

## 1. Vì sao cần tầng thứ ba {#1-why-a-third-layer}

Một thuộc tính có thể quyết định chỉ từ các kiểu bề mặt — chẳng hạn
`lifecycle_rank`, một biểu thức khớp mẫu gồm chín nhánh — không nên bị
ẩn sau một tiên đề của nhân. Việc giấu các phép tính dữ liệu thuần túy
sau FFI phá vỡ ba điều:

1. **Khả năng khám phá.** LSP không thể gợi ý hoàn thành các trường mà
   trình soạn thảo không thể định giá. `@arch_module(lifecycle: …)`
   cần cho phép trình soạn thảo tính thứ bậc ngay tại chỗ.
2. **Chứng minh phía Verum.** Các định lý về thứ tự vòng đời / quan hệ
   bao hàm nền tảng / v.v. đòi hỏi vị từ Verum, không phải các hàm Rust.
3. **Độ lệch liên phía.** Nếu không có đối ứng phía Verum, sẽ không có
   gì để đối chiếu — hàm Rust âm thầm trở thành nguồn chân lý duy nhất.

Tầng hiện thực hóa khắc phục điều này: các hàm bổ trợ nằm trong `.vr`
ngay cạnh kiểu của chúng; các cog chứng minh thuộc tính trên chúng;
bài kiểm tra chốt liên phía đối chiếu cả hai bên.

## 2. Các hàm bổ trợ do `core.architecture` công khai {#2-helpers-exposed-by-core-architecture}

### 2.1 `core.architecture.types` {#2-1-core-architecture-types}

| Hàm bổ trợ | Kiểu | Mục đích |
|---|---|---|
| `expiration_after_duration(d)`          | `&Duration → ExpirationPolicy`       | Hàm khởi tạo tiện dụng cho `AfterDuration(d.as_millis())`. |
| `expiration_at_seconds(unix_seconds)`   | `Int → ExpirationPolicy`             | Hàm khởi tạo tiện dụng cho `AtUnixTime(unix_seconds)`. |
| `capability_time_bounded(d)`            | `&Duration → Capability`             | Bộ dựng tiện dụng cho `Capability.TimeBound(...)`. |
| `capability_spawn_structured()` / `_detached()` / `_deadlined(d)` | `() / &Duration → Capability` | Bộ dựng tiện dụng cho `Capability.Spawn(...)`. |
| `capability_persist_database(tag)` / `_disk(path)` / `_log(topic)` | `Text → Capability` | Bộ dựng tiện dụng cho `Capability.Persist(...)`. |
| `capability_http_inbound()` / `_http2_inbound()` / `_http3_inbound()` / `_http_outbound()` / `_grpc_inbound()` / `_websocket_inbound()` | `() → Capability` | Bộ dựng tiện dụng cho `Capability.Network(...)` (6 hàm). |
| `tier_tag(t)`                          | `Tier → Text`                        | Thẻ định danh đơn từ ổn định cho JSON kiểm toán. |
| `tier_compatible_with(a, b)`           | `Tier → Tier → Bool`                 | Tương thích bên gọi–bên được gọi — đồng nhất, thuộc tập `MultiTier`, hoặc cầu nối tường minh (`Check` không tương thích với các tầng thực thi được). |
| `stratum_tag(s)`                       | `MsfsStratum → Text`                 | Thẻ kiểm toán ổn định. |
| `stratum_is_admissible(s)`             | `MsfsStratum → Bool`                 | Đúng khi và chỉ khi `s ≠ LAbs` (đóng ranh giới α AFN-T). |
| `foundation_tag(f)`                    | `Foundation → Text`                  | Thẻ kiểm toán ổn định. |
| `foundation_directly_subsumed_by(a, b)`| `Foundation → Foundation → Bool`     | Phản xạ + các phép bao hàm chuẩn: `Mltt → Cic`, `Hott → Cubical`. |
| `lifecycle_tag(lc)`                    | `Lifecycle → Text`                   | Thẻ kiểm toán ổn định. |
| `lifecycle_cve_glyph(lc)`              | `Lifecycle → Text`                   | Ký tự CVE đơn (`H`, `P`, `D`, `C`, `T`, `I`, `✗`, `O`, cộng thêm `Plan` kế thừa). |
| `lifecycle_rank(lc)`                   | `Lifecycle → Int`                    | Tập thứ tự bộ phận theo bậc cho `AP-009 LifecycleRegression`. |
| `lifecycle_is_mature_corpus_forbidden` | `Lifecycle → Bool`                   | Đúng khi và chỉ khi vòng đời là `[I]` Interpretation (bị cấm trong kho ngữ liệu trưởng thành). |
| `executability_sense_tag(s)`           | `ExecutabilitySense → Text`          | Thẻ ổn định cho ba nghĩa ở §2.3.0 (`structural_readiness` là chuẩn cho E). |
| `executability_sense_is_canonical_e(s)`| `ExecutabilitySense → Bool`          | Đúng khi và chỉ khi nghĩa là nội dung chuẩn của CVE-E (chỉ `StructuralReadiness`). |
| `cognitive_substrate_tag(s)`           | `CognitiveSubstrate → Text`          | Thẻ ổn định cho các biến thể nền nhận thức ở §1.5. |
| `cognitive_substrate_default()`        | `() → CognitiveSubstrate`            | Mặc định cho chú thích ATS-V: `AnalyticDecompositional`. |
| `formal_anchoring_tag(a)`              | `FormalAnchoring → Text`             | Thẻ ổn định cho các biến thể neo hình thức ở §4.5. |
| `formal_anchoring_default()`           | `() → FormalAnchoring`               | Mặc định cho các tạo tác thuần Verum: `CurryHowardLawvere`. |
| `cve_threshold_k_tag(t)`               | `CveThresholdK → Text`               | Thẻ ổn định cho ngưỡng K trong `Purpose` đã khai báo. |
| `cve_threshold_v_tag(t)`               | `CveThresholdV → Text`               | Thẻ ổn định cho ngưỡng V. |
| `cve_threshold_e_tag(t)`               | `CveThresholdE → Text`               | Thẻ ổn định cho ngưỡng E (theo nghĩa `StructuralReadiness`). |
| `purpose_default()`                    | `() → Purpose`                       | Mục đích mặc định chưa chỉ định; các cog chế độ nghiêm ngặt `[T]` NÊN ghi đè. |
| `defect_kind_tag(k)`                   | `DefectKind → Text`                  | Thẻ ổn định cho loại khiếm khuyết kiến trúc ở §20.4. |
| `resolution_tag(r)`                    | `Resolution → Text`                  | Thẻ ổn định cho hướng giải quyết ở §20.4. |
| `fixpoint_class_banach()` / `_tarski()` / `_adamek()` / `_custom_fixpoint(citation)` | `() / Text → FixpointClass` | Hàm khởi tạo thông minh cho các lớp điểm bất động theo tính chất phổ quát. |
| `fixpoint_class_tag(f)`                | `FixpointClass → Text`               | Thẻ ổn định cho lớp điểm bất động ở §16 (`banach` / `tarski` / `adamek` / `custom_fixpoint`). |
| `fixpoint_class_is_canonical(f)`       | `FixpointClass → Bool`               | Đúng khi và chỉ khi là `Banach`, `Tarski`, hoặc `Adamek`. |
| `self_reference_witness_unspecified()` | `() → SelfReferenceWitness`          | Hàm khởi tạo mặc định (chỉ dùng kiểm thử); các cog sản xuất NÊN cung cấp đường dẫn `operator`/`fixed_point` cụ thể. |
| `shape_declarations_empty()`           | `() → ShapeDeclarations`             | Bản ghi khai báo rỗng; các giá trị mặc định được điền tại thời điểm kiểm toán. |
| `cve_closure_degree(cve)`              | `CveClosure → Int`                   | 0..=3 — số lượng trục CVE hiện diện. |
| `cve_closure_is_fully_closed(cve)`     | `CveClosure → Bool`                  | Đúng khi và chỉ khi cả ba trục đều hiện diện. |
| `cve_axis_mode_tag(m)`                 | `CveAxisMode → Text`                 | Thẻ ổn định (`positive` / `partial` / `absent`). |
| `seven_configurations_closure_witness(c, v, e)` | `CveAxisMode³ → Text`       | Ánh xạ chuyển đổi toàn phần 27 nhánh từ `CveAxisMode³` sang các ký tự CVE hữu ích. |
| `verify_strategy_tag(s)`               | `VerifyStrategy → Text`              | Thẻ kiểm toán ổn định. |
| `verify_strategy_rank(s)`              | `VerifyStrategy → Int`               | Thứ tự nghiêm ngặt trên thang ν Diakrisis (`Runtime=0` .. `Synthesize=8`). |
| `capability_tag(c)`                    | `Capability → Text`                  | Thẻ kiểm toán ổn định. |
| `capability_schema_inferred_default()` | `() → CapabilitySchema`              | Lược đồ bảo thủ cho các quyền năng Custom chưa phân giải. |
| `shape_default_for_unannotated()`      | `() → ModuleShape`                   | `ModuleShape` rỗng cho các cog không có `@arch_module`. |

### 2.2 `core.architecture.mtac` {#2-2-core-architecture-mtac}

| Hàm bổ trợ | Kiểu | Mục đích |
|---|---|---|
| `time_point_tag(tp)`               | `TimePoint → Text`               | Thẻ kiểm toán ổn định. |
| `time_point_precedes(a, b)`        | `TimePoint → TimePoint → Bool`   | Thứ tự bộ phận theo thời gian; `false` đối với các cặp không so sánh được. |
| `decision_is_resolved(d)`          | `Decision → Bool`                | Đúng khi và chỉ khi `d.chosen` là `Maybe.Some(_)`. |
| `observer_tag(o)`                  | `Observer → Text`                | Thẻ kiểm toán ổn định. |
| `observer_full_canonical_roster()` | `() → List<Observer>`            | Danh sách chuẩn gồm 5 bộ quan sát (`EndUser` / `PeerCog` / `Stakeholder` / `Auditor` / `Adversary`). |
| `modal_assertion_tag(m)`           | `ModalAssertion → Text`          | Thẻ kiểm toán ổn định. |
| `modal_is_temporal(m)`             | `ModalAssertion → Bool`          | Đúng khi và chỉ khi là `Eventually` / `Always` / `Until`. |
| `modal_is_modal(m)`                | `ModalAssertion → Bool`          | Đúng khi và chỉ khi là `Necessity` / `Possibility`. |
| `arch_proposition_tag(p)`          | `ArchProposition → Text`         | Thẻ kiểm toán ổn định. |
| `adjunction_witness_is_adjoint_of` | `AdjunctionWitness → AdjunctionWitness → Bool` | Quan hệ bằng nhau đối xứng của các cặp `(forward_name, backward_name)`. |

### 2.3 `core.architecture.anti_patterns` {#2-3-core-architecture-antipatterns}

| Hàm bổ trợ | Kiểu | Mục đích |
|---|---|---|
| `anti_pattern_code_str(c)`        | `AntiPatternCode → Text`         | Mã RFC ổn định `ATS-V-AP-NNN`. |
| `anti_pattern_name(c)`            | `AntiPatternCode → Text`         | Tên ngắn chuẩn. |
| `anti_pattern_full_roster()`      | `() → List<AntiPatternCode>`     | Toàn bộ 46 mã (`AP-001`..`AP-046`) cho duyệt thời gian chạy. |
| `anti_pattern_is_proof_honesty(c)`| `AntiPatternCode → Bool`         | Đúng khi và chỉ khi `c` thuộc dải trung thực chứng minh (`AP-041`..`AP-046`). |
| `severity_tag(s)`                 | `Severity → Text`                | Thẻ kiểm toán ổn định. |
| `diagnostic_context_default()`    | `() → DiagnosticContext`         | Khởi tạo mặc định cho ngữ cảnh do bên gọi cung cấp. |

### 2.4 `core.architecture.composition` {#2-4-core-architecture-composition}

| Hàm bổ trợ | Kiểu | Mục đích |
|---|---|---|
| `composition_result_is_composed(r)`     | `CompositionResult → Bool` | Đúng khi và chỉ khi phép hợp thành thành công. |
| `composition_result_tag(r)`             | `CompositionResult → Text` | Thẻ kiểm toán ổn định (`composed` hoặc `rejected`). |
| `composition_result_violation_count(r)` | `CompositionResult → Int`  | Số lượng vi phạm trong kết quả `Rejected`. |

### 2.5 `core.architecture.corpus` {#2-5-core-architecture-corpus}

| Hàm bổ trợ | Kiểu | Mục đích |
|---|---|---|
| `corpus_invariant_tag(c)`              | `CorpusInvariant → Text`         | Thẻ kiểm toán ổn định. |
| `corpus_invariant_name(c)`             | `CorpusInvariant → Text`         | Tên ngắn chuẩn. |
| `corpus_invariant_full_list()`         | `() → List<CorpusInvariant>`     | Bốn bất biến cơ sở. |
| `corpus_report_empty()`                | `() → CorpusReport`              | Bộ tích lũy ban đầu rỗng. |
| `corpus_report_is_load_bearing(r)`     | `CorpusReport → Bool`            | Đúng khi và chỉ khi `r.violations` rỗng. |

### 2.6 `core.architecture.phase` {#2-6-core-architecture-phase}

| Hàm bổ trợ | Kiểu | Mục đích |
|---|---|---|
| `module_arch_result_is_load_bearing(r)`        | `ModuleArchResult → Bool`     | Đúng khi và chỉ khi không có lỗi phân tích cú pháp VÀ không có vi phạm. |
| `arch_phase_report_empty()`                    | `() → ArchPhaseReport`        | Bộ tích lũy ban đầu rỗng. |
| `arch_phase_report_is_load_bearing(r)`         | `ArchPhaseReport → Bool`      | Đúng khi và chỉ khi mọi mô-đun đều đạt chuẩn chịu tải. |
| `arch_phase_report_total_violations(r)`        | `ArchPhaseReport → Int`       | Tổng số vi phạm trên tất cả các mô-đun. |
| `arch_phase_report_total_parse_errors(r)`      | `ArchPhaseReport → Int`       | Tổng số lỗi phân tích cú pháp trên tất cả các mô-đun. |
| `arch_phase_report_annotated_count(r)`         | `ArchPhaseReport → Int`       | Số lượng mô-đun có `@arch_module(...)` tường minh. |
| `composition_verification_is_load_bearing(r)`  | `CompositionVerificationReport → Bool` | Đúng khi và chỉ khi mọi bước hợp thành đều thành công. |

### 2.7 `core.architecture.parse` {#2-7-core-architecture-parse}

| Hàm bổ trợ | Kiểu | Mục đích |
|---|---|---|
| `arch_parse_error_tag(e)`              | `ArchParseError → Text`        | Thẻ kiểm toán ổn định. |
| `arch_module_canonical_fields()`       | `() → List<Text>`              | 13 tên trường cơ sở được ghim của `@arch_module(...)`. |
| `arch_module_field_count_invariant()`  | `() → Bool`                    | Chốt kiểm tra: kích thước danh sách cơ sở là đúng 13. |

`core.architecture.parse.ArchParseError` công khai 5 biến thể lỗi chuẩn tắc
của Verum (`UnknownField`, `InvalidValue`, `MissingRequired`, `UnknownVariant`,
`NotAnArchModuleAttribute`) và triển khai `Display`, `Debug`, `PartialEq`, và
`Eq` (trong khi `verum_kernel::arch_parse::ArchParseError` bổ sung thêm biến thể
thứ 6 chỉ có ở nhân là `DuplicateDeclaration` cho các khai báo hoặc trường bị
trùng lặp).

Bên cạnh 13 tên trường cơ sở được ghim (`exposes`,
`requires`, `preserves`, `consumes`, `at_tier`, `foundation`,
`stratum`, `lifecycle`, `cve_closure_C`, `cve_closure_V_strategy`,
`cve_closure_E`, `composes_with`, `strict`),
`verum_kernel::arch_parse::parse_arch_module` chấp nhận các trường
bản ghi `declarations` (`ShapeDeclarations`) và `cve_closure`
(`CveClosure`, tương đương với ba trường phẳng `cve_closure_*`).

### 2.8 `core.architecture.counterfactual` {#2-8-core-architecture-counterfactual}

| Hàm bổ trợ | Kiểu | Mục đích |
|---|---|---|
| `arch_metric_tag(m)`                              | `ArchMetric → Text`           | Thẻ kiểm toán ổn định (12 nhánh). |
| `metric_value_tag(v)`                             | `MetricValue → Text`          | Thẻ nhánh ổn định cho tuần tự hóa mà không làm rò rỉ dữ liệu bên trong. |
| `invariant_status_tag(s)`                         | `InvariantStatus → Text`      | Thẻ kiểm toán ổn định (4 nhánh). |
| `invariant_status_is_stable(s)`                   | `InvariantStatus → Bool`      | Đúng khi và chỉ khi nhánh là `HoldsBoth` — nhánh ổn định duy nhất. |
| `report_overall_stable_predicate(r)`              | `&CounterfactualReport → Bool`| Tính ổn định tổng hợp — danh sách rỗng cho `false` (từ chối tính ổn định khi thiếu bằng chứng). |
| `report_diverging_metric_count_predicate(r)`      | `&CounterfactualReport → Int` | Đếm số mục có `diverges == true`. |

### 2.9 `core.architecture.adjunction` {#2-9-core-architecture-adjunction}

| Hàm bổ trợ | Kiểu | Mục đích |
|---|---|---|
| `canonical_adjunction_tag(a)`            | `CanonicalAdjunction → Text`     | Thẻ kiểm toán ổn định (5 nhánh). |
| `refactoring_direction_tag(d)`           | `RefactoringDirection → Text`    | Thẻ kiểm toán ổn định. |
| `adjunction_verdict_tag(v)`              | `AdjunctionVerdict → Text`       | Thẻ kiểm toán ổn định (4 nhánh). |
| `adjunction_verdict_is_accepted(v)`      | `AdjunctionVerdict → Bool`       | Đúng khi và chỉ khi là nhánh `Accepted`. |
| `all_preservation_holds(coverages)`      | `List<PreservedCoverage> → Bool` | Đúng khi và chỉ khi mọi mục độ phủ được bảo toàn đều có `held_before ∧ held_after ∧ preserved_actual`. |
| `all_gain_holds(coverages)`              | `List<GainedCoverage> → Bool`    | Đúng khi và chỉ khi mọi mục độ phủ đạt thêm đều có `¬held_before ∧ held_after ∧ gained_actual`. |
| `chain_acceptance_predicate(c)`          | `&ChainAnalysis → Bool`          | Đúng khi và chỉ khi mọi bước được chấp nhận VÀ chuỗi khác rỗng. |

### 2.10 `core.architecture.yoneda` {#2-10-core-architecture-yoneda}

| Hàm bổ trợ | Kiểu | Mục đích |
|---|---|---|
| `observation_observer_tag(o)`             | `ShapeObservation → Text`         | Thẻ loại bộ quan sát ổn định cho phép chiếu Shape. |
| `agreement_status_tag(s)`                 | `AgreementStatus → Text`          | Thẻ kiểm toán ổn định. |
| `all_agreements_agree(agreements)`        | `List<ObserverAgreement> → Bool`  | Đúng khi và chỉ khi mọi mục đều là `Agree`. |
| `count_disagreements(agreements)`         | `List<ObserverAgreement> → Int`   | Bản đối chiếu của `YonedaVerdict.disagreement_count`. |
| `yoneda_verdict_equivalent_predicate(v)`  | `&YonedaVerdict → Bool`           | `verdict.equivalent` đúng đắn khi và chỉ khi khác rỗng VÀ mọi thỏa thuận đều đồng thuận. Phép đóng AT-3 còn yêu cầu đầy đủ danh sách 5 bộ quan sát chuẩn. |

## 3. Các chốt tính đúng đắn {#3-soundness-pins}

Một **chốt tính đúng đắn** (soundness pin) là một hàm phía Verum khẳng
định một thuộc tính không tầm thường của các hàm bổ trợ, có thể suy
diễn chỉ từ chính các hàm bổ trợ đó. Các chốt đóng vai trò như đặc tả
thực thi được — chúng thất bại rõ ràng nếu hiện thực hóa các hàm bổ
trợ lệch khỏi hợp đồng, và tạo nền tảng tự nhiên cho các chứng minh
mạnh hơn ở cấp Verum.

### 3.1 Các chốt trong `core.architecture.types` {#3-1-pins-in-core-architecture-types}

```verum
public fn lifecycle_rank_strict_order_holds() -> Bool;
public fn stratum_l_abs_unique_inadmissible() -> Bool;
public fn foundation_canonical_inclusions_hold() -> Bool;
public fn tier_check_runs_nothing() -> Bool;
// Các nguyên thủy đặc tả kiến trúc CVE (đóng kín AP-033..AP-040)
public fn executability_sense_canonical_unique() -> Bool;   // §2.3.0 — chỉ StructuralReadiness
public fn cognitive_substrate_default_is_analytic() -> Bool; // §1.5 — AnalyticDecompositional
public fn formal_anchoring_default_is_chl() -> Bool;         // §4.5 — CurryHowardLawvere
public fn purpose_default_is_complete() -> Bool;             // §14.6 — cả ba ngưỡng đều được thiết lập
public fn fixpoint_class_tags_distinct() -> Bool;            // §16   — Banach/Tarski/Adamek/Custom phân biệt
public fn fixpoint_class_canonical_triples() -> Bool;        // §16   — hàm khởi tạo thông minh chuẩn
public fn seven_configurations_closure_exhaustive() -> Bool; // Phép đóng 27 ô CveAxisMode³
```

Mỗi hàm định giá thành `true` trên một bản cài đặt đúng; bài kiểm tra
chốt liên phía sẽ thực thi chúng.

### 3.2 Các chốt trong `core.architecture.mtac` {#3-2-pins-in-core-architecture-mtac}

```verum
public fn observer_roster_size_invariant() -> Bool;
public fn modal_temporal_disjoint() -> Bool;
public fn time_counterfactual_branches_isolated() -> Bool;
public fn adjunction_mirror_symmetry() -> Bool;
```

### 3.3 Các chốt trong `core.architecture.anti_patterns` / `corpus` / `parse` {#3-3-pins-in-core-architecture-antipatterns-corpus-parse}

```verum
public fn anti_pattern_roster_size_invariant() -> Bool;   // 46 (32 cơ sở + 8 CVE-AH + 6 trung thực chứng minh)
public fn corpus_invariant_roster_size_invariant() -> Bool;  // 4
public fn arch_module_field_count_invariant() -> Bool;    // 13
```

### 3.4 Các chốt trong `core.architecture.counterfactual` / `adjunction` / `yoneda` {#3-4-pins-in-core-architecture-counterfactual-adjunction-yoneda}

```verum
// counterfactual.vr
public fn invariant_status_uniqueness_pin() -> Bool;      // HoldsBoth ổn định duy nhất
public fn empty_invariants_unstable_pin() -> Bool;        // danh sách rỗng => không ổn định

// adjunction.vr
public fn verdict_acceptance_uniqueness_pin() -> Bool;    // Accepted thành công duy nhất
public fn empty_chain_rejected_pin() -> Bool;             // chuỗi rỗng bị từ chối

// yoneda.vr
public fn empty_agreements_not_equivalent_pin() -> Bool;  // rỗng => không tương đương
public fn agreement_status_disjoint_pin() -> Bool;        // Agree / Disagree phân biệt
```

## 4. Đảm bảo căn chỉnh liên phía {#4-cross-side-alignment-guarantee}

Các hàm bổ trợ phía Verum phản chiếu các phép tính phía Rust trong
`verum_kernel::arch::*`. Độ lệch sẽ phá vỡ bộ kiểm tra kiểu kiến trúc,
vì vậy [`crates/verum_kernel/tests/k_arch_v_alignment.rs`](./cross-side-pin.md)
ghim cả hai phía — số lượng biến thể, chuỗi thẻ, sự hiện diện của
hàm bổ trợ — và làm thất bại CI khi có bất kỳ sai khác nào.

## 5. Vì sao các hàm bổ trợ là dữ liệu thuần túy {#5-why-the-helpers-are-pure-data}

Một thuộc tính là *quyết định được trên dữ liệu thuần túy* nếu việc
định giá nó chỉ cần đến các giá trị đầu vào — không cần trạng thái nhân,
không cần FFI, không cần bộ giải kiểm chứng, không cần duyệt AST vượt
ra ngoài chính đầu vào đó. Các hàm bổ trợ trên đều thỏa điều này:

- `lifecycle_rank` khớp mẫu trên biến thể — 9 nhánh, thời gian hằng số.
- `stratum_is_admissible` khớp mẫu trên biến thể — 4 nhánh.
- `foundation_directly_subsumed_by` khớp mẫu trên cặp — phân tích
  trường hợp hữu hạn.
- `tier_compatible_with` về cơ bản có cùng dạng với một vòng duyệt nội
  bộ có cận `tier_list_contains`.
- `cve_closure_degree` đếm các nhánh phân biệt `Maybe.Some` trên một bản ghi
  ba trường.
- `time_point_precedes` khớp mẫu trên cặp — các tương lai phân nhánh
  được đánh dấu tường minh là không so sánh được.

Những gì *không phải* dữ liệu thuần túy:

- **Suy luận luồng quyền năng.** Việc xác định tập quyền năng mà thân
  hàm thực sự sử dụng đòi hỏi duyệt AST đã gán kiểu. Phần này nằm ở
  nhân và pha biên dịch ATS-V (`AP-001 CapabilityEscalation`).
- **Kiểm chứng bất biến ranh giới.** Việc mã truyền thông điệp thực tế
  của cog có bảo toàn các bất biến đã khai báo hay không là thuộc tính
  cấp thân hàm, không phải cấp Shape.
- **Phát hiện chu trình đồ thị hợp thành.** Đòi hỏi góc nhìn toàn bộ
  đồ thị mô-đun, không phải một Shape đơn lẻ.

Những phần này vẫn là các tiên đề `@kernel_discharge(...)`. Kỷ luật:
*nếu* một thuộc tính quyết định được chỉ từ các kiểu bề mặt, nó trở
thành `public fn`; ngược lại, nó giữ nguyên là tiên đề giải phóng tại
nhân.

## 6. Các thuộc tính định kiểu phụ trợ {#6-auxiliary-typed-attributes}

Ngoài `@arch_module(...)`, `verum_kernel::arch_parse` cung cấp bộ phân
tích cú pháp cho bốn thuộc tính định kiểu phụ trợ bổ sung cho vật mang
chính bằng các chú thích trực giao, tập trung. Cả bốn đều dùng ngữ
pháp thuộc tính Verum chuẩn (`@name` hoặc `@name(...)` với
`named_arg_list`) — không có quy tắc sinh ngữ pháp mới nào được thêm vào.

### 6.1 `@bridge_tier(from: Tier.X, to: Tier.Y)` {#6-1-bridgetier-from-tier-x-to-tier-y}

Gỡ bỏ lệnh cấm `AP-004 TierMixing` cho hàm được chú thích. Cầu nối
không loại bỏ chi phí chuyển đổi liên tầng; nó khai báo việc chuyển
đổi là có chủ đích để biên niên sử kiểm toán có thể ghi lại mọi chuyển
đổi liên tầng phục vụ rà soát.

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump_for_debug(tx: Tx) -> ();
```

Kiểu phía nhân là `verum_kernel::arch::BridgeTier`; bộ phân tích cú
pháp là `verum_kernel::arch_parse::parse_bridge_tier`. Một cầu nối
không tác dụng (`from == to`) vẫn phân tích cú pháp được nhưng bị bộ
kiểm tra kiến trúc gắn cờ.

### 6.2 `@deterministic` {#6-2-deterministic}

Thuộc tính đánh dấu (không đối số) khai báo rằng một hàm phải cho kết
quả giống hệt nhau với cùng đầu vào qua các lần chạy, máy chủ và miền
đồng hồ khác nhau. Được `AP-015 DeterministicViolation` tiêu thụ: các
lời gọi nguyên thủy bất định (`Random`, đồng hồ hệ thống, siêu dữ liệu
hệ thống tệp, mạng) bên trong hàm được đánh dấu sẽ kích hoạt vi phạm.

```verum
@deterministic
public fn hash_block(block: &Block) -> Bytes32;
```

Được phân tích cú pháp bởi `verum_kernel::arch_parse::parse_deterministic`
(đối số truyền vào bị từ chối với `ArchParseError.InvalidValue`).
Tính tất định là nền tảng của kiểm chứng phát lại (replay verification)
và kiểm thử mô phỏng tất định.

### 6.3 `@mtac_decision(point, by_observer, proposition, modality)` {#6-3-mtacdecision-point-byobserver-proposition-modality}

Gắn một khẳng định Modal-Temporal Architectural Calculus có kiểu vào một
hàm hoặc cog thông qua `verum_kernel::arch_parse::parse_mtac_decision`.
Mỗi `MtacDecisionAttr` là một cam kết kiến trúc được chỉ mục theo thời
gian, có bộ quan sát làm chứng và được định kiểu thức thái.

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Necessity,
)
public fn checkout_payment(amount: Money) -> Result<Receipt, Error>;
```

Cả bốn trường đều bắt buộc; thiếu bất kỳ trường nào sẽ gây lỗi
`ArchParseError.MissingRequired`. Bộ phân tích thuộc tính chấp nhận
các cách viết biến thể không tham số (`TimePoint.Now`, cả năm biến thể
`Observer` chuẩn, `ArchProposition.FoundationStable` /
`PublicApiUnchanged`, và cả sáu thức thái MAL là `Necessity`,
`Possibility`, `Eventually`, `Always`, `Until`, `Counterfactual` /
`CounterfactualImpl`).

### 6.4 `@arch_corpus(invariants, foundation_bridges)` {#6-4-archcorpus-invariants-foundationbridges}

Thuộc tính phạm vi cho các bất biến liên cog, được phân tích cú pháp
bởi `verum_kernel::arch_parse::parse_arch_corpus`. Trong khi
`@arch_module(...)` mô tả Shape của một cog đơn lẻ, `@arch_corpus(...)`
mô tả các thuộc tính đúng trên toàn bộ kho ngữ liệu.

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("legacy.zfc_module", "zfc_to_hott_bridge_corpus"),
    ],
)
module my_app.corpus_root;
```

Cả hai trường đều tùy chọn; nếu thiếu sẽ mặc định dùng danh sách 4 bất
biến chuẩn và không có cầu nối nào được khai báo. Các khai báo
`foundation_bridges` cấp phép hợp thành liên nền tảng cho các cặp được
nêu tên (ngăn chặn `AP-005 FoundationDrift`).

## 7. Thẻ nền tảng — quy ước sử dụng {#7-foundation-tag-usage-convention}

Kiểu liệt kê `Foundation` có bảy phần tử, với `ZfcTwoInacc` là mặc định
đang hoạt động trên toàn bộ kho thư viện chuẩn. Các biến thể còn lại
có vai trò chính xác do siêu lý thuyết quy định:

| Thẻ | Khi nào dùng |
|---|---|
| `Foundation.ZfcTwoInacc` | **MẶC ĐỊNH.** Mã nguồn `.vr` của cog được hiện thực hóa trong siêu lý thuyết chuẩn của Verum (ZFC + 2 số đếm không thể tiếp cận mạnh). Các cog thư viện chuẩn dùng thẻ này, bao gồm `core/math/hott.vr` và `core/math/cubical.vr`, vốn công khai các nguyên thủy HoTT/cubical nhưng bản thân chúng được hiện thực hóa trong ZFC. |
| `Foundation.Hott`, `.Cubical`, `.Mltt`, `.Cic`, `.Eff` | **DỰ PHÒNG.** Dành cho các cog có ngữ nghĩa mã nguồn `.vr` đòi hỏi nền tảng được nêu tên để đảm bảo tính đúng đắn — tức các cog (a) sử dụng các cấu trúc đặc thù của nền tảng đó (ví dụ: đẳng trị đơn trị như đẳng thức định nghĩa, không phải tiên đề), và (b) có các vị từ tinh chỉnh mà giá trị chân lý phụ thuộc vào chính các tiên đề của nền tảng đó. Được giữ cho đồ thị bao hàm (`foundation_directly_subsumed_by`) và khả năng mở rộng đa nền tảng. |
| `Foundation.CustomFoundation(name, framework_corpus)` | Dành cho các nền tảng do người dùng định nghĩa được chấp nhận qua cơ chế đăng ký `@framework(corpus, ...)`. |

**Chốt kiến trúc (`AP-023 FoundationForgery`)**: gắn thẻ một cog bằng
`Foundation.Hott` (hoặc bất kỳ biến thể nào khác `ZfcTwoInacc`) khi mã
nguồn `.vr` thực chất được hiện thực hóa trong ZFC thì bản thân việc đó
là một khiếm khuyết. Bộ kiểm tra kiến trúc báo lỗi `AP-023` khi nền
tảng được khai báo không khớp với các tiên đề được viện dẫn.

Do đó, thẻ `Foundation.ZfcTwoInacc` áp dụng đúng đắn cho
`core/math/hott.vr` (và các mô-đun tương tự) vì bản hiện thực là đúng
đắn trong ZFC; việc các cog hạ nguồn viện dẫn các tiên đề HoTT qua chú
thích `@framework(hott, "...")` không làm thay đổi điều đó — chúng chỉ bổ
sung siêu dữ liệu viện dẫn phục vụ kiểm toán ranh giới tin cậy.

## 8. Lưu ý đặt tên biến thể — `Tier.Check` {#8-variant-naming-note-tier-check}

Cả `core.architecture.types.Tier` và `verum_kernel::arch::Tier` đều đặt
tên tầng thực thi chỉ kiểm tra kiểu là `Check` (không phải `TierCheck`).
Bộ phân tích cú pháp nhân `verum_kernel::arch_parse::parse_tier` chấp
nhận `Tier.Check` trong `@arch_module(at_tier: Tier.Check)` và từ chối
`Tier.TierCheck` với lỗi `ArchParseError.UnknownVariant { kind: "Tier", value: "TierCheck" }`.
Bài kiểm tra căn chỉnh liên phía `pin_tier_variants_aligned` cưỡng chế
rằng cả hai phía đều giữ nguyên định danh `Check`.
