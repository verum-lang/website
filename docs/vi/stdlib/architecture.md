---
sidebar_position: 4
title: architecture
description: "Thư viện Hệ thống Kiểu Kiến trúc ATS-V — các kiểu chuẩn tắc, danh mục 46 phản mẫu (anti-pattern), MTAC, phản thực tế (counterfactual), liên hợp (adjunction), Yoneda, phép hợp thành, kho ngữ liệu (corpus) và điều phối pha."
status: regression-only
locale: "vi"
canonicalId: "stdlib/architecture"
canonicalSha256: "c950692efd120ef3"
slug: "/vi/docs/stdlib/architecture"
---

# `core.architecture` — Hệ thống Kiểu Kiến trúc ATS-V {#core-architecture-ats-v-architectural-type-system}

`core.architecture` là phía Verum thuần của **Hệ thống Kiểu Kiến trúc
(Architectural Type System — ATS-V)**. Mô-đun này phản ánh các nguyên thủy
phía nhân chứng minh trong `crates/verum_kernel/src/arch*.rs` thông qua
kiểm thử ghim chéo phía trong `crates/verum_kernel/tests/k_arch_v_alignment.rs`,
giúp đánh trượt CI ngay khi có bất kỳ sai lệch nào.

## Kỷ luật tái sử dụng thay vì phát minh mới {#reuse-over-invention-discipline}

Phần mở rộng ATS-V chủ ý KHÔNG phải là một hệ thống kiểu tách biệt. Nó
tái sử dụng bề mặt ngôn ngữ hiện có:

1. **Một thuộc tính định kiểu duy nhất** — `@arch_module(...)` — được nhận diện
   bởi bộ điều phối nội bộ trình biên dịch bằng dạng `identifier(args)` tổng quát
   trong `grammar/verum.ebnf`.
2. **Thư viện này** — các khai báo `type X is variant_list` và bản ghi
   Verum thuần phản ánh các nguyên thủy phía nhân chứng minh.
3. **Các cầu nối giải trừ nhân chứng minh theo từng mô-đun** được khai báo
   dưới dạng tiên đề `@kernel_discharge(<intrinsic>)` — mỗi phân hệ kiến trúc
   một cầu nối, tuân theo cùng mẫu như
   `core.verify.separation_soundness` và
   `core.verify.codegen_soundness`.

Không thêm từ khóa mới; không thêm luật sinh văn phạm mới; mọi thứ đều
tái sử dụng cơ chế thuộc tính, tiên đề và ghim chéo phía hiện có.

## Khai báo mô-đun và độ bao phủ {#module-declarations-and-coverage}

Mọi mô-đun dưới `core/` phải mang một khai báo `@arch_module(...)` đã phân tích
cú pháp được. Cổng `pin_universal_arch_module_coverage_in_core` trong
`crates/verum_kernel/tests/k_arch_v_alignment.rs` kiểm tra các thuộc tính
mô-đun và xác thực các tham số của chúng qua bộ phân tích thuộc tính kiến trúc.
Một chú thích chứa tên thuộc tính không phải là một khai báo. Cổng này báo cáo
các khai báo bị thiếu hoặc sai định dạng; nó không khẳng định tính đúng đắn về
mặt chức năng hay tính đầy đủ của phân tích kiến trúc của mô-đun.

`Lifecycle.Definition` nhận diện một định nghĩa chứ không phải một định lý
đã được chứng minh. Không thêm nhãn định lý, bất biến được bảo toàn hoặc nhân
chứng minh chỉ để đáp ứng độ bao phủ. Chỉ thêm những ràng buộc và bằng chứng
mà mô-đun thực sự cung cấp. Đặc biệt, một trường `requires` hoặc `exposes` bị
bỏ qua không áp đặt ràng buộc được viết sẵn nào, trong khi một danh sách rỗng
tường minh ràng buộc bề mặt đó phải rỗng. Một giá trị được suy diễn hoặc mặc
định không phải là bằng chứng về chủ ý của tác giả.

Từ vựng định kiểu được chia sẻ với `core.architecture.types`. Một khai báo
vẫn phải được diễn giải song song với các thao tác đã phân giải của trình biên
dịch, các đầu vào phân tích sẵn có và mọi bằng chứng được kiểm tra độc lập.
Xem [kiến trúc suy diễn và kiến trúc được ghim](../architecture-types/ats-v2-direction.md)
để biết vai trò tách biệt của các khai báo, phụ thuộc suy diễn và nghĩa vụ
chứng minh.

## Danh sách mô-đun {#module-roster}

| Tệp | Nội dung cung cấp |
|---|---|
| `types.vr` | Các nguyên thủy chuẩn tắc — `Capability`, `Boundary`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `VerifyStrategy`, `CveClosure`, `ModuleShape`, `CapabilitySchema`, cùng các kiểu đặc tả kiến trúc CVE (`ExecutabilitySense`, `CognitiveSubstrate`, `FormalAnchoring`, `Purpose`, `SelfReferenceWitness`) |
| `anti_patterns.vr` | Danh mục 46 mẫu — `AntiPatternCode`, `AntiPatternViolation`, `Severity`, `DiagnosticContext`, các hàm trợ giúp thuần và 20 cầu nối giải trừ nhân chứng minh |
| `mtac.vr` | Phép tính Kiến trúc Mô-đun-Thời gian (Modal-Temporal Architectural Calculus) — `TimePoint`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `CounterfactualPair`, `AdjunctionWitness`, và danh sách chuẩn tắc 5 quan sát viên |
| `adjunction.vr` | Bộ phân tích liên hợp cho tái cấu trúc — `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis` |
| `counterfactual.vr` | Lập luận phản thực tế không phá hủy — `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport` |
| `yoneda.vr` | Bộ kiểm tra tương đương Yoneda — `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` |
| `phase.vr` | Bề mặt điều phối pha biên dịch ATS-V — `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` |
| `corpus.vr` | Các bất biến liên cog — `CorpusInvariant`, `CorpusViolation`, `CorpusReport`, và 4 phép kiểm tra cơ sở |
| `composition.vr` | Phép hợp thành định kiểu `A ⊗ B` — `CompositionResult` và ghim tính kết hợp |
| `parse.vr` | Kiểu lỗi bộ phân tích `@arch_module(...)` — `ArchParseError` (5 biến thể) và ghim danh sách chuẩn tắc 13 trường (`arch_module_canonical_fields`) |
| `capability_ontology.vr` | Tên quyền năng tùy chỉnh đã đăng ký (`CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`) |
| `mod.vr` | Gốc mô-đun và xuất lại |

## Các nguyên thủy chuẩn tắc (`types.vr`) {#canonical-primitives-types-vr}

Mọi biến thể dưới đây đều được khai báo trong `core/architecture/types.vr`. Một
quyền năng chỉ định các thao tác mà một cog có thể thực hiện trên một tài nguyên
được gắn thẻ.

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);   // đã đăng ký trong capability_ontology.vr

public type Foundation is
    | ZfcTwoInacc               // mặc định trong @arch_module
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type MsfsStratum is
    | LFnd                      // nền tảng — hầu hết các mô-đun nằm ở đây
    | LCls
    | LClsTop
    | LAbs;

// Chín giai đoạn vòng đời; hầu hết mang một Text giải trình hoặc danh sách điều kiện.
public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

Phần đầu mô-đun có thể mô tả các định nghĩa mà không khẳng định chứng minh. Ví
dụ, mô-đun mã lỗi Windows khai báo:

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

## Danh mục phản mẫu (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

46 phản mẫu chuẩn tắc được tổ chức thành năm dải, mỗi mẫu mang một
chuỗi mã ổn định `ATS-V-AP-NNN` được trả về bởi `anti_pattern_code_str`:

- **AP-001..010** — lõi quyền năng và phép hợp thành (ví dụ: `CapabilityEscalation`, `CapabilityLeak`, `DependencyCycle`, `LifecycleRegression`).
- **AP-011..026** — các mở rộng ranh giới, vòng đời và bản thể luận quyền năng (ví dụ: `AbsoluteBoundaryAttempt`, `FoundationDowngrade`, `DeclarationDrift`).
- **AP-027..032** — các nhánh mô-đun-thời gian MTAC (ví dụ: `TemporalInconsistency`, `CounterfactualBrittleness`, `YonedaInequivalentRefactor`).
- **AP-033..040** — dải vệ sinh phát biểu CVE (ví dụ: `RetractedCitationUse`, `BoundlessAudit`, `SelfReferenceWithoutOperator`).
- **AP-041..046** — dải trung thực chứng minh và chống hack phần thưởng (`VacuousContract`, `SilentAdmitLeak`, `BareBoolWitnessField`, `MissingNonVacuityWitness`, `UncertifiedBuiltinOrAxiom`, `MissingNegativeControl`).

Mỗi `AntiPatternViolation` mang `code`, `severity`, `summary`,
`human_message`, và `auto_fix_suggestion: Maybe<Text>`, trong khi
`DiagnosticContext` cung cấp `cog_name` và `parent_module`.

```verum
public type Severity is
    | Error     // lỗi cứng — làm trượt các kiểm toán nghiêm ngặt
    | Warning   // không chặn — mặc định ở chế độ mềm
    | Hint;     // cải thiện mang tính khuyến nghị
```

## Phép tính Kiến trúc Mô-đun-Thời gian (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC hình thức hóa sự tiến hóa theo thời gian và phân nhánh quyết định của
các hình dạng kiến trúc bằng `TimePoint`, `Decision`, `Observer`,
`ArchProposition`, `ModalAssertion`, `ArchEvolution`,
`CounterfactualPair`, và `AdjunctionWitness`:

```verum
public type ModalAssertion is
    | Necessity(ArchProposition)
    | Possibility(ArchProposition)
    | Eventually(ArchProposition)
    | Always(ArchProposition)
    | Until(ArchProposition, ArchProposition)
    | CounterfactualImpl(ArchProposition, ArchProposition);

public fn modal_is_temporal(m: ModalAssertion) -> Bool;
public fn modal_is_modal(m: ModalAssertion) -> Bool;
public fn time_point_precedes(a: TimePoint, b: TimePoint) -> Bool;
public fn observer_full_canonical_roster() -> List<Observer>;
public fn adjunction_witness_is_adjoint_of(
    a: AdjunctionWitness, b: AdjunctionWitness
) -> Bool;
```

## Lập luận phản thực tế (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

Phân tích "giả sử nếu" không phá hủy trên các chỉ số kiến trúc:
"liệu đợt tái cấu trúc này có bảo toàn bất biến X nếu ta chọn một quyết định
thay thế?". Cả hai quyết định vẫn là các hình dạng định kiểu; bộ máy tính toán
các chỉ số so sánh mà không làm biến đổi các kho đăng ký nguồn.

```verum
public type ArchMetric is
    | ExposedCapabilityCount
    | RequiredCapabilityCount
    | ReadCapabilityCount
    | WriteCapabilityCount
    | NetworkCapabilityCount
    | BoundaryInvariantCount
    | CompositionDegree
    | LinearResourceCount
    | StratumOrdinal
    | CveCompleteness
    | StrictModeFlag
    | CustomMetric(Text);

public type CounterfactualReport is {
    schema_version:          Int,
    pair_name:               Text,
    base_decision:           Text,
    alt_decision:            Text,
    metric_comparisons:      List<MetricComparison>,
    invariant_evaluations:   List<InvariantEvaluation>,
    overall_stable:          Bool,
    diverging_metric_count:  Int,
};
```

`overall_stable` đúng khi và chỉ khi `invariant_evaluations` khác rỗng và
mọi đánh giá đều có trạng thái `InvariantStatus.HoldsBoth`.

## Bộ phân tích liên hợp (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Mô hình hóa các đợt tái cấu trúc kiến trúc như các cặp hàm tử liên hợp
`F: Old → New ⊣ G: New → Old`, nhận diện bốn cặp liên hợp chuẩn tắc
(`InlineExtract`, `SpecialiseGeneralise`, `DecomposeCompose`,
`StrengthenWeaken`) cộng với `CustomAdjunction(Text)`. Phân tích tạo ra
một `AdjunctionAnalysis` với phán quyết `Accepted`, `BrokenAdjointPair`,
`PreservationFailure`, hoặc `GainClaimFailure`, và hợp thành các chuỗi qua
`RefactoringChain` / `ChainAnalysis`.

## Bộ kiểm tra tương đương Yoneda (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` là một bản ghi tóm tắt sự đồng thuận giữa các quan sát viên trên
danh sách chuẩn tắc năm quan sát viên (`EndUser`, `PeerCog`, `Stakeholder`,
`Auditor`, `Adversary`):

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

Hai hình dạng kiến trúc là tương đương Yoneda khi và chỉ khi `agreements`
khác rỗng và mọi quan sát viên chuẩn tắc đều chiếu ra `AgreementStatus.Agree`.
Kiểm tra trực tiếp `agreements` để xem `ShapeObservation` cơ sở và thay thế
của từng quan sát viên cũng như xác định bất kỳ quan sát viên bất đồng nào;
`disagreement_count` tóm tắt số lượng mục `Disagree`.

## Phép hợp thành (`composition.vr`) {#composition-composition-vr}

Phép hợp thành định kiểu `A ⊗ B` tạo ra `CompositionResult`
(`Composed(ModuleShape) | Rejected(List<AntiPatternViolation>)`) và chịu
sự ràng buộc của ghim tính kết hợp `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` cho mọi
bộ ba tương thích theo từng cặp.

## Bất biến kho ngữ liệu (`corpus.vr`) {#corpus-invariants-corpus-vr}

Các bất biến liên cog giữ hiệu lực trên toàn bộ đồ thị phụ thuộc thay vì
chỉ một mô-đun đơn lẻ. Bốn phép kiểm tra `CorpusInvariant` chuẩn tắc là:

- `NoCircularDependencies` — đồ thị hợp thành không có chu trình trên mọi cog.
- `FoundationConsistency` — mọi cog đều dùng chung một nền tảng, hoặc các cặp khác nền tảng phải khai báo tường minh một `@framework(bridge_corpus, ...)`.
- `NoLAbsClaim` — không cog nào khai báo `MsfsStratum.LAbs`.
- `CapabilityClosure` — mọi quyền năng được yêu cầu đều được phơi bày bởi một cog sản xuất hoặc được đăng ký với `transfers_privilege: true` trong `capability_ontology`.

Mỗi `CorpusViolation` mang `kind`, `summary`, `human_message`, và
`affected_cogs`.

## Bộ điều phối pha (`phase.vr`) {#phase-orchestrator-phase-vr}

`core.architecture.phase` phản ánh `verum_kernel::arch_phase`, chạy
giữa bước suy diễn kiểu và sinh mã VBC (được nối dây trong
`crates/verum_compiler/src/pipeline/ats_v_phase.rs`). Bề mặt phía Verum
cung cấp `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`,
`CompositionVerificationReport`, các hàm trợ giúp thuần kiểm tra khả năng chịu
tải và tổng hợp (`module_arch_result_is_load_bearing`,
`arch_phase_report_is_load_bearing`, `arch_phase_report_total_violations`,
`composition_verification_is_load_bearing`), và cầu nối
`@kernel_discharge("kernel_arch_phase_orchestrator")` được hỗ trợ bởi
`verum_kernel::arch_phase::run_arch_phase`.

## Trạng thái {#status}

| Tệp | Trạng thái |
|---|---|
| `mod.vr` | **chưa có tài liệu** — gốc mô-đun và xuất lại |
| `types.vr` | **chưa được kiểm chứng** — các nguyên thủy chuẩn tắc — [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **chưa được kiểm chứng** — danh mục 46 mẫu và các cầu nối — [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **chưa được kiểm chứng** — các nguyên thủy và hàm trợ giúp MTAC — [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **chưa được kiểm chứng** — chỉ số phản thực tế và báo cáo — [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **chưa được kiểm chứng** — bộ phân tích và chuỗi tái cấu trúc — [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **chưa được kiểm chứng** — bộ kiểm tra và danh sách quan sát viên — [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `composition.vr` | **chỉ kiểm thử hồi quy** — phép hợp thành `⊗` và ghim tính kết hợp — [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **chỉ kiểm thử hồi quy** — 4 bất biến cơ sở — [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **chỉ kiểm thử hồi quy** — bề mặt bộ điều phối — [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **chỉ kiểm thử hồi quy** — lỗi phân tích cú pháp và ghim danh sách 13 trường — [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |
| `capability_ontology.vr` | **chưa được kiểm chứng** — sổ đăng ký quyền năng tùy chỉnh — [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |

## Khớp nối chéo phía {#cross-side-alignment}

Các nguyên thủy phía nhân chứng minh nằm trong `crates/verum_kernel/src/arch*.rs`.
`crates/verum_kernel/tests/k_arch_v_alignment.rs` là chốt ghim chéo phía:
mọi sai lệch (một biến thể mới ở một bên, một trường bị đổi tên ở bên kia,
hoặc một sự không khớp dải mức độ nghiêm trọng) đều làm trượt CI trước khi hợp nhất.

Điều này tuân theo cùng kỷ luật khớp nối như
`crates/verum_common/src/well_known_types.rs`
↔ `core/base/primitives.vr` — một nguồn chân lý chuẩn tắc duy nhất ở
phía nhân, một phép chiếu Verum thuần ở phía thư viện, và một
kiểm thử ghim báo lỗi ngay khi sai lệch.
