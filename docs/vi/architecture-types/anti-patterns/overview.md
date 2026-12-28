---
sidebar_position: 1
title: "Danh mục phản mẫu — tổng quan"
description: "Bốn mươi sáu khiếm khuyết kiến trúc chuẩn tắc mà ATS-V phát hiện trên năm dải: lõi, bản thể học, MTAC, vệ sinh diễn đạt CVE và tính trung thực chứng minh."
slug: "/vi/docs/architecture-types/anti-patterns"
locale: "vi"
canonicalId: "architecture-types/anti-patterns/overview"
canonicalSha256: "99c69018e900d95e"
---

# Danh mục phản mẫu — tổng quan {#anti-pattern-catalog-overview}

Hệ thống Kiểu Kiến trúc cho Verum (ATS-V) duy trì một **danh mục chuẩn tắc
gồm 46 khiếm khuyết kiến trúc**, mỗi khiếm khuyết được đăng ký như một vị
từ kiểm tra trong `crates/verum_kernel/src/arch_anti_pattern.rs` và được
phản ánh trong `core/architecture/anti_patterns.vr`. Trang này lập chỉ mục
danh mục, tài liệu hóa dải tính trung thực chứng minh (`AP-041` .. `AP-046`),
và liên kết tới các trang tham chiếu riêng cho từng dải.

Kiểu liệt kê đóng `AntiPatternCode` là nguồn chân lý duy nhất; tài liệu
tuân theo trực tiếp danh mục này. Danh mục này có thể *liệt kê được* thông
qua `verum audit --arch-discharges` và *chỉ nối thêm* (append-only): các
phiên bản tương lai có thể bổ sung mã mới, trong khi các mã hiện có không
bao giờ bị đánh số lại hoặc tái sử dụng.

## Chẩn đoán và sửa một vi phạm `AP-001` {#diagnose-and-fix-ap-001}

Giả sử `src/fetcher.vr` mở một kết nối TCP ra ngoài mà không khai báo `Capability.Network` trong danh sách `requires` của `@arch_module`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    requires:   [],
)
module app.fetcher;
```

1. **Kiểm tra mô-đun:** chạy `verum arch query --at src/fetcher.vr --json` để đối chiếu bề mặt năng lực được suy luận từ thân hàm với ghim `@arch_module(...)` do tác giả viết, hoặc chạy `verum check` / `verum build` (`phase_ats_v`) để phát ra chẩn đoán `ATS-V-AP-NNN` tại thời điểm biên dịch (`verum arch check src/fetcher.vr` chỉ kiểm tra tính nhất quán của thuộc tính `@arch_module(...)` mà không suy luận năng lực thân hàm).
2. **Đọc chẩn đoán:** ATS-V báo **`AP-001` (`CapabilityEscalation`)** vì thân hàm suy luận có sử dụng `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` vốn vắng mặt trong `requires`.
3. **Sửa theo một trong hai cách:**
   - **Cấp phép cho năng lực** bằng cách thêm `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` vào `requires: [...]` (và thêm `BoundaryInvariant.AuthenticatedFirst` vào `preserves: [...]` nếu đi qua ranh giới mạng, tránh `AP-014`).
   - **Loại bỏ lời gọi ngoài ý muốn** (ví dụ: chèn một ngữ cảnh giả chỉ đọc trong kiểm thử) để thân hàm khớp với `requires: []`.
4. **Chạy lại** `verum arch query --at src/fetcher.vr --json` và `verum check` (cùng `verum audit --arch-discharges` cho tự kiểm tra danh mục/nội tại) để xác nhận không còn vi phạm nào.

## 1. Năm dải {#1-the-four-bands}

46 mẫu được phân hoạch thành năm dải tương ứng với
`verum_kernel::arch_anti_pattern::AntiPatternBand`:

| Dải | Phạm vi | Mối quan tâm | Trang |
|---|---|---|---|
| **Lõi năng lực / hợp thành** (`Core`) | AP-001 .. AP-010 | Kỷ luật năng lực, đại số hợp thành, thứ tự vòng đời, trôi dạt nền tảng, pha trộn thanh ghi, vắt ngang giao dịch / tài nguyên, tính đầy đủ đóng CVE | [classical](./classical.md) |
| **Bản thể học ranh giới / vòng đời / năng lực** (`Base`) | AP-011 .. AP-026 | Tính khả chấp tầng (stratum), bất biến ranh giới, khai báo thông điệp, xác thực, kỷ luật `@deterministic`, các biến thể năng lực tuyến tính / affine / thích đáng, hợp đồng bền vững và giới hạn thời gian, vòng đời bắc cầu, trôi dạt giữa khai báo và thân hàm, căn chỉnh nền tảng–nội dung | [ontology](./articulation.md) |
| **Phép tính kiến trúc tình thái–thời gian** (`Mtac`) | AP-027 .. AP-032 | Tính ổn định thời gian, tính giòn phản thực tế (counterfactual), cặp liên hợp tái cấu trúc, tính duy nhất theo tính chất phổ dụng, tính thỏa được của kích hoạt tiến hóa, bất biến hàm tử quan sát viên Yoneda | [mtac](./mtac.md) |
| **Vệ sinh diễn đạt CVE** (`CveAh`) | AP-033 .. AP-040 | Hiện thực hóa các nguyên thủy [kiến trúc CVE](../cve/overview.md): sử dụng trích dẫn đã thu hồi, giả thuyết thiếu kế hoạch trưởng thành, diễn giải trong kho ngữ liệu trưởng thành, mạo danh quan sát viên, kiểm toán vô biên, nền tảng nhận thức ngầm định, mở rộng quá mức neo hình thức, tự quy chiếu thiếu toán tử+điểm bất động | [cve-ah](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040) |
| **Tính trung thực chứng minh & chống gian lận phần thưởng** (`ProofHonesty`) | AP-041 .. AP-046 | Hiện thực hóa các bất biến tính trung thực chứng minh: hợp đồng rỗng tuếch, rò rỉ `admit`/`sorry` âm thầm, trường chứng từ `bool` trần, thiếu chứng từ phi rỗng (non-vacuity), phần dựng sẵn/tiên đề chưa được chứng nhận, thiếu đối chứng âm ngữ nghĩa | [proof-honesty](#proof-honesty-band-ap-041--ap-046) |

Các dải `Core` và `Base` bao phủ các khiếm khuyết kiến trúc tĩnh có thể
quyết định được từ hình dạng từng cog và đồ thị ngang hàng xuyên cog. Dải
`Mtac` bao phủ bề mặt tình thái–thời gian (dàn thời gian phi tuyến, cặp
phản thực tế, cặp liên hợp tái cấu trúc, quan sát viên Yoneda). Dải `CveAh`
cưỡng chế các quy tắc công bố và diễn đạt CVE (`Purpose`,
`CognitiveSubstrate`, `FormalAnchoring`, `SelfReferenceWitness` được khai
báo, và vệ sinh vòng đời `[I]` / `[H]` / `[✗]`). Dải `ProofHonesty` bảo vệ
chống lại các đặc tả rỗng tuếch, các chấp nhận không được theo dõi và các
tuyên bố kiểm chứng không thể bác bỏ.

## 2. Tổng quan danh mục {#2-the-catalog-at-a-glance}

| Mã | Tên | Dải | Kích hoạt bởi |
|---|---|---|---|
| AP-001 | CapabilityEscalation | core | thân hàm sử dụng năng lực không được khai báo trong `requires` do tác giả viết |
| AP-002 | CapabilityLeak | core | năng lực tuyến tính / affine được truyền ra ngoài phạm vi khai báo |
| AP-003 | DependencyCycle | core | đồ thị `composes_with` chứa một chu trình |
| AP-004 | TierMixing | core | cog tầng N gọi vào cog tầng M không tương thích mà không có cầu nối |
| AP-005 | FoundationDrift | core | hợp thành các cog có nền tảng không tương thích và không có cầu nối |
| AP-006 | RegisterMixing | core | chứng minh / giải trừ trích dẫn một thanh ghi bị cấm |
| AP-007 | TxStraddling | core | giao dịch affine tồn tại vắt ngang qua một ranh giới `await` mà không có phạm vi |
| AP-008 | ResourceStraddling | core | tài nguyên tuyến tính (bộ xử lý tệp, kết nối CSDL) sống quá phạm vi của nó |
| AP-009 | LifecycleRegression | core | trích dẫn trực tiếp thoái lui về một hạng vòng đời thấp hơn nghiêm ngặt |
| AP-010 | CveIncomplete | core | cog chế độ nghiêm ngặt hoặc `Lifecycle.Theorem` thiếu một trục đóng CVE |
| AP-011 | AbsoluteBoundaryAttempt | ontology | cog khai báo `MsfsStratum.LAbs` (vi phạm AFN-T α) |
| AP-012 | InvariantViolation | ontology | `BoundaryInvariant` được khai báo trong `preserves` không được tôn trọng |
| AP-013 | DanglingMessageType | ontology | kiểu thông điệp xuyên mô-đun không được khai báo trong `messages_in` / `messages_out` |
| AP-014 | UnauthenticatedCrossing | ontology | ranh giới mạng không có `BoundaryInvariant.AuthenticatedFirst` |
| AP-015 | DeterministicViolation | ontology | hàm `@deterministic` gọi các nguyên thủy phi tất định |
| AP-016 | CapabilityDuplication | ontology | năng lực tuyến tính (`@quantity(1)`) bị tiêu thụ nhiều hơn một lần |
| AP-017 | OrphanCapability | ontology | năng lực thích đáng (relevant) được khai báo trong `requires` nhưng không bao giờ được sử dụng |
| AP-018 | MissingHandoff | ontology | thành phần ngang hàng trong `composes_with` yêu cầu một năng lực không có trong `exposes` |
| AP-019 | FoundationDowngrade | ontology | nền tảng mạnh bị hạ cấp xuống nền tảng yếu hơn mà không có cầu nối |
| AP-020 | TimeBoundLeakage | ontology | `Capability.TimeBound` được sử dụng quá TTL đã khai báo |
| AP-021 | PersistenceMismatch | ontology | `Capability.Persist` được khai báo cho một thao tác không bền vững |
| AP-022 | CapabilityLaundering | ontology | chuỗi leo thang đặc quyền nhiều bước (`chain_length >= 2`) |
| AP-023 | FoundationForgery | ontology | nền tảng được khai báo mâu thuẫn với kho ngữ liệu `@framework` được trích dẫn |
| AP-024 | TransitiveLifecycleRegression | ontology | trích dẫn bắc cầu nhiều bước đi tới một hạng vòng đời thấp hơn |
| AP-025 | DeclarationDrift | ontology | hình dạng `@arch_module` được khai báo phân kỳ khỏi hình dạng suy luận được (hoặc `consumes` sai định dạng) |
| AP-026 | FoundationContentMismatch | ontology | thân mã nguồn sử dụng các cấu trúc từ một nền tảng ngoại lai mà không có cầu nối |
| AP-027 | TemporalInconsistency | mtac | nền tảng bị trôi dạt qua các điểm thời gian được lấy mẫu |
| AP-028 | CounterfactualBrittleness | mtac | `CounterfactualPair` bỏ sót `stability_invariants` |
| AP-029 | MissedAdjoint | mtac | phép tái cấu trúc được khai báo mà không có đối tác liên hợp nghịch đảo của nó |
| AP-030 | UniversalPropertyViolation | mtac | tuyên bố tính duy nhất theo tính chất phổ dụng không có `uniqueness_witness` |
| AP-031 | PhantomEvolution | mtac | `ArchEvolution` được khai báo có điều kiện kích hoạt rỗng hoặc `"never"` |
| AP-032 | YonedaInequivalentRefactor | mtac | phép tái cấu trúc làm thay đổi một phép chiếu quan sát viên chuẩn tắc hoặc bỏ sót các quan sát viên chuẩn tắc |
| AP-033 | RetractedCitationUse | cve-ah | cog đang hoạt động trích dẫn một tạo tác `[✗]` `Lifecycle.Retracted` |
| AP-034 | HypothesisWithoutMaturationPlan | cve-ah | cog `[H]` `Lifecycle.Hypothesis` không có `@plan(...)` |
| AP-035 | InterpretationInMatureCorpus | cve-ah | `[I]` `Lifecycle.Interpretation` ở chế độ nghiêm ngặt hoặc trong kho ngữ liệu trưởng thành |
| AP-036 | ObserverImpersonation | cve-ah | vai trò quan sát viên không khớp với thanh ghi khẳng định trong văn xuôi biên niên |
| AP-037 | BoundlessAudit | cve-ah | cog chế độ nghiêm ngặt không có tiêu chí kết thúc `Purpose` được khai báo |
| AP-038 | ImplicitSubstrate | cve-ah | cog `[T]` `Lifecycle.Theorem` nghiêm ngặt không có `CognitiveSubstrate` được khai báo |
| AP-039 | AnchoringOverextension | cve-ah | cog `[T]` thuộc nền tảng phi CHL không có `FormalAnchoring` được khai báo |
| AP-040 | SelfReferenceWithoutOperator | cve-ah | `Shape` tự quy chiếu không có `SelfReferenceWitness` được khai báo |
| AP-041 | VacuousContract | proof-honesty | hợp đồng, định lý hoặc tiên đề rỗng tuếch (`ensures true`), lặp lại giả thiết (`requires == ensures`), hoặc có tiền đề không thể thỏa mãn |
| AP-042 | SilentAdmitLeak | proof-honesty | mục tiêu chứng minh được đóng qua `admit` / `sorry` mà không ghi nhận tính chưa hoàn chỉnh của chứng minh |
| AP-043 | BareBoolWitnessField | proof-honesty | trường chứng từ `Bool` trần được dùng thay cho hạng tử chứng minh đã được nhân kiểm tra |
| AP-044 | MissingNonVacuityWitness | proof-honesty | đặc tả hoặc cổng kiểm chứng thiếu chứng từ thỏa mãn phi rỗng |
| AP-045 | UncertifiedBuiltinOrAxiom | proof-honesty | phần dựng sẵn, nội tại hoặc tiên đề chưa được chứng nhận được tuyên bố là thẩm quyền chứng minh mà không phát lại qua nhân |
| AP-046 | MissingNegativeControl | proof-honesty | tuyên bố kiểm chứng hoặc bộ kiểm thử thiếu đối chứng âm ngữ nghĩa chứng minh tính có thể bác bỏ |

## Dải tính trung thực chứng minh & chống gian lận phần thưởng (AP-041 .. AP-046) {#proof-honesty-band-ap-041--ap-046}

Các mẫu `AP-041` .. `AP-046` cưỡng chế tính trung thực trong kiểm chứng
bằng máy trên các đặc tả, hạng tử chứng minh và cổng kiểm chứng. Cả sáu
đều kích hoạt ở mức độ nghiêm trọng `Error` trong phân tích `arch-check` /
`ats_v_phase` (xem thêm
[Kiểm toán tính trung thực chứng minh](../../verification/proof-honesty.md)).

### AP-041 — VacuousContract {#ap-041}

**Mức độ nghiêm trọng:** error · **Pha:** arch-check · **Dải:** proof-honesty

**Vị từ.** `DiagnosticContext.vacuous_contracts.is_empty()`. Gắn cờ các
hợp đồng, định lý hoặc tiên đề có hậu điều kiện đúng một cách tầm thường
(`ensures true`, `x == x`, `x - x == 0`), lặp lại chính tiền điều kiện của
nó (`requires == ensures`), hoặc giả sử một tiền điều kiện không thể thỏa
mãn (`requires false`, `P && !P`).

**Khắc phục.** Thay thế các mệnh đề rỗng tuếch bằng một đặc tả thực chất
liên kết các đầu vào, trạng thái trước và đầu ra, đồng thời xác minh tính
thỏa mãn được của tiền điều kiện.

### AP-042 — SilentAdmitLeak {#ap-042}

**Mức độ nghiêm trọng:** error · **Pha:** arch-check · **Dải:** proof-honesty

**Vị từ.** `DiagnosticContext.silent_admit_leaks.is_empty()`. Gắn cờ các
nghĩa vụ chứng minh được giải trừ thông qua `admit` hoặc `sorry` mà không
ghi nhận tính chưa hoàn chỉnh của chứng minh trong kết quả kiểm chứng hoặc
bề mặt kiểm toán.

**Khắc phục.** Hoàn thiện thân chứng minh mà không dùng `admit`/`sorry`,
hoặc đảm bảo trình đánh giá chạy với `allow_admits = false` và ghi nhận
tường minh các mục tiêu chưa hoàn chỉnh.

### AP-043 — BareBoolWitnessField {#ap-043}

**Mức độ nghiêm trọng:** error · **Pha:** arch-check · **Dải:** proof-honesty

**Vị từ.** `DiagnosticContext.bare_bool_witness_fields.is_empty()`. Gắn cờ
các cấu trúc chứng từ phạm trù hoặc chứng minh mang các cờ `Bool` không
được kiểm tra (như `has_universal_property: Bool`) thay cho các hạng tử
chứng minh được nhân xác minh.

**Khắc phục.** Thay thế các trường chứng từ boolean trần bằng một hạng tử
chứng minh định kiểu có thể kiểm tra bởi nhân, hoặc phân loại tường minh
mô-đun là `verum_kernel::mechanisation_roadmap::MechanisationStatus::SkeletonOnly`.

### AP-044 — MissingNonVacuityWitness {#ap-044}

**Mức độ nghiêm trọng:** error · **Pha:** arch-check · **Dải:** proof-honesty

**Vị từ.** `DiagnosticContext.missing_non_vacuity_witnesses.is_empty()`.
Gắn cờ các đặc tả, tiền điều kiện hoặc cổng kiểm chứng thiếu một chứng từ
phi rỗng chứng minh rằng các tiền đề của chúng đồng thời thỏa mãn được.

**Khắc phục.** Cung cấp một mô hình cụ thể hoặc chứng từ thỏa mãn cho thấy
các tiền điều kiện đã nêu thừa nhận ít nhất một phần tử hợp lệ.

### AP-045 — UncertifiedBuiltinOrAxiom {#ap-045}

**Mức độ nghiêm trọng:** error · **Pha:** arch-check · **Dải:** proof-honesty

**Vị từ.** `DiagnosticContext.uncertified_builtins_or_axioms.is_empty()`.
Gắn cờ các phần dựng sẵn, nội tại nhân hoặc tiên đề khung được dựa vào làm
thẩm quyền chứng minh mà không có xác minh nhân gắn với phát biểu hoặc
phát lại chứng minh.

**Khắc phục.** Phát lại hạng tử chứng minh qua
`verum_kernel::verify_full`, hoặc ghi nhận phụ thuộc một cách tường minh
như một trích dẫn chưa xác minh thay vì
`verum_kernel::intrinsic_dispatch::Evidence::Computed`.

### AP-046 — MissingNegativeControl {#ap-046}

**Mức độ nghiêm trọng:** error · **Pha:** arch-check · **Dải:** proof-honesty

**Vị từ.** `DiagnosticContext.missing_negative_controls.is_empty()`. Gắn
cờ các tuyên bố kiểm chứng, trình kiểm tra phản mẫu hoặc bộ kiểm thử thiếu
một đối chứng âm ngữ nghĩa chứng minh rằng các đầu vào không hợp lệ hoặc
rỗng tuếch bị bác bỏ.

**Khắc phục.** Ghép cặp các đối chứng dương với một phép thử phản ví dụ bác
bỏ nhằm khẳng định rằng trình kiểm tra bác bỏ một đầu vào không hợp lệ
hoặc rỗng tuếch.

## 3. Giải phẫu một phản mẫu {#3-the-anatomy-of-an-anti-pattern}

Mỗi mục trong danh mục được cấu trúc giống hệt nhau. Mọi mẫu đều là một
vị từ ở cấp độ tinh chỉnh, và mọi chẩn đoán đều là một phản ví dụ có cấu
trúc.

```text
┌─ AP-NNN — name ──────────────────────────────────────────────────┐
│                                                                   │
│  Severity:    error / warning / hint                              │
│  Band:        core | ontology | mtac | cve-ah | proof-honesty     │
│  Phase:       arch-check | post-arch | bundle                     │
│  Stable:      yes (RFC-locked)                                    │
│                                                                   │
│  Predicate:   forall Shape s, DiagnosticContext ctx.              │
│               P(s, ctx) → defect                                  │
│                                                                   │
│  Diagnostic:  [summary + human_message + auto_fix_suggestion]     │
│                                                                   │
│  Remediation: [canonical fix recipe]                              │
│                                                                   │
│  Probe:       smallest synthetic Shape + ctx counterexample       │
│                                                                   │
└───────────────────────────────────────────────────────────────────┘
```

Ba tính chất giữ vai trò trụ cột:

1. **Mã RFC là ổn định.** `ATS-V-AP-001` luôn định danh
   `CapabilityEscalation`. Các công cụ tiêu thụ báo cáo kiểm toán có thể
   dựa vào mã này như một định danh vĩnh viễn.
2. **Vị từ được công bố.** Mọi kiểm tra được gọi bởi
   `check_all_anti_patterns` đều ánh xạ tới một mục đã đăng ký trong
   `verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()`.
3. **Mỗi mẫu đều có một đầu dò thực thi được.** `verum_kernel::arch_probe`
   ghép cặp mỗi mã với cả một phản ví dụ vi phạm (đối chứng dương) và đường
   cơ sở mặc định sạch (đối chứng âm), ngăn chặn việc âm thầm gỡ bỏ trình
   kiểm tra hoặc kích hoạt bừa bãi.

## 4. Các mức độ nghiêm trọng {#4-severity-levels}

`Severity` định nghĩa ba mức chẩn đoán:

- **Error** — vi phạm cứng được báo cáo như lỗi của trình biên dịch / kiểm toán.
- **Warning** — chẩn đoán không chặn được hiển thị bởi trình biên dịch và
  `verum audit`. Dùng cho các leo thang ở chế độ mềm (`AP-001`, `AP-034`,
  `AP-039`, `AP-040` khi `strict: false`) và các kiểm tra mang tính khuyến
  nghị (`AP-017`, `AP-021`, `AP-025`, `AP-028`, `AP-029`, `AP-031`).
- **Hint** — được định nghĩa trong `Severity` cho các gợi ý ưu tiên thấp
  (`Error | Warning | Hint`).

Việc chọn mức độ nghiêm trọng được mã hóa theo từng hàm `check_*` trong
`verum_kernel::arch_anti_pattern`. Bốn kiểm tra (`AP-001`, `AP-034`,
`AP-039`, `AP-040`) leo thang từ `Warning` lên `Error` khi
`@arch_module(strict: true)` được thiết lập. Ngoài ra, `AP-010`
(`CveIncomplete`) được phân loại là nghĩa vụ chưa đáp ứng thông qua
`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`:
quá trình biên dịch thông thường hiển thị nó dưới dạng cảnh báo với cùng mã
ổn định để khoản nợ chứng minh chưa trả không lan truyền dây chuyền sang các
mô-đun phụ thuộc, while `verum arch check --strict` và `verum audit` coi nó là
lỗi gây thất bại.

## 5. Các pha {#5-phases}

Các mẫu được kích hoạt qua ba pha kiểm tra kiến trúc:

- **arch-check** — trong pha `phase_ats_v`
  (`verum_compiler::pipeline::ats_v_phase`, được gọi mỗi khi từng mô-đun được
  phân tích cú pháp qua `on_module_parsed` và trước bước sinh mã/thực thi),
  theo từng cog. Các kiểm tra năng lực/CVE lõi, kiểm tra bản thể học, kiểm tra
  CVE-AH cục bộ và kiểm tra tính trung thực chứng minh đều chạy tại đây.
- **post-arch** — duyệt qua sổ đăng ký ngang hàng xuyên cog và đồ thị phụ
  thuộc bắc cầu (`AP-003`, `AP-005`, `AP-009`, `AP-012`, `AP-018`, `AP-019`,
  `AP-022`, `AP-023`, `AP-024`, `AP-033`, `AP-036`).
- **bundle** — tại thời điểm kiểm toán, khi `verum audit --bundle` thực thi
  các đầu vào tình thái–thời gian trên toàn dự án (`AP-027` .. `AP-032`
  thông qua các trường của `verum_kernel::arch_anti_pattern::DiagnosticContext`
  gồm `temporal_samples`, `counterfactual_pairs`,
  `refactorings_without_adjoint`, `claimed_universal_property`,
  `declared_evolutions` và `yoneda_observer_diff`).

## 6. Cầu nối và chứng từ tường minh (không bỏ qua âm thầm) {#6-suppressions-and-exceptions}

ATS-V không có cờ bỏ qua toàn cục và không có cửa thoát `@allow(...)`;
các khiếm khuyết kiến trúc vẫn quan sát được trong đầu ra của trình biên
dịch và kiểm toán. Khi một sự giao cắt hoặc mẫu cấu trúc là có chủ đích,
tác giả phải khai báo cầu nối hoặc chứng từ định kiểu tương ứng thay vì
tắt tiếng chẩn đoán:

- **Hợp thành xuyên nền tảng** (`AP-005`, `AP-019`, `AP-023`, `AP-026`)
  — khai báo cầu nối qua `@framework(bridge_corpus, ...)` hoặc
  `@arch_corpus(foundation_bridges: [...])`.
- **Lời gọi xuyên tầng** (`AP-004`) — khai báo `@bridge_tier(from: Tier.X, to: Tier.Y)`
  hoặc liệt kê các tầng được phép trong `at_tier: Tier.MultiTier([...])`.
- **Tự quy chiếu có chủ đích** (`AP-040`) — cung cấp một
  `SelfReferenceWitness` bên trong `@arch_module(declarations: ShapeDeclarations { ... })`.
- **Áp dụng dần dần** — bỏ qua `strict: true` trong khi đưa một cog vào
  trạng thái tuân thủ để các kiểm tra leo thang theo chế độ nghiêm ngặt
  (`AP-001`, `AP-034`, `AP-039`, `AP-040`) phát ra cảnh báo thay vì lỗi.

## 7. Mở rộng danh mục {#7-catalog-growth}

Danh mục này chỉ nối thêm (append-only):

- Các mẫu mới được nối vào mã RFC chưa sử dụng kế tiếp (`ATS-V-AP-NNN`).
- Các mã hiện có không bao giờ được tái sử dụng; việc gỡ bỏ hoặc ngừng hỗ
  trợ một mẫu đòi hỏi một chu kỳ ngừng hỗ trợ kéo dài ít nhất hai bản
  phát hành thứ cấp.
- Việc bổ sung một mã đòi hỏi phải cập nhật
  `verum_kernel::arch_anti_pattern::AntiPatternCode`, hàm `check_*` của
  nó, đầu dò của nó trong `verum_kernel::arch_probe`,
  `core/architecture/anti_patterns.vr` và bài kiểm thử căn chỉnh chéo hai
  bên `crates/verum_kernel/tests/k_arch_v_alignment.rs` trong cùng một
  thay đổi.

## 8. Cổng kiểm toán {#8-the-audit-gate}

`verum audit --arch-discharges` điều phối các nội tại giải trừ nhân
ATS-V, liệt kê
`verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()` và ghi tệp
`target/audit-reports/arch-discharges.json`:

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_architectural_type_system",
  "spec": "ats-v spec",
  "load_bearing": true,
  "intrinsics": [
    {
      "intrinsic": "kernel_arch_capability_discipline",
      "description": "Capability discipline (AP-001 + AP-002)",
      "holds": true,
      "reason": "..."
    }
  ],
  "anti_pattern_catalog": {
    "patterns": [
      {
        "code": "ATS-V-AP-001",
        "name": "CapabilityEscalation",
        "docs_url": "https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001",
        "is_mtac": false,
        "stability": "v1.0"
      }
    ]
  }
}
```

Truyền `--format json` để in báo cáo JSON trực tiếp ra stdout. Lệnh thoát
với mã khác 0 nếu bất kỳ nội tại nhân nào được liệt kê không thể điều phối.

## 9. Tổng quan mức độ nghiêm trọng mặc định {#9-default-severity-at-a-glance}

Ở chế độ `strict: true`, 46 hàm `check_*` trong
`crates/verum_kernel/src/arch_anti_pattern.rs` được phân bổ như sau:

| Mức độ nghiêm trọng | Số lượng | Các mẫu |
|---|---|---|
| Error | 40 | `AP-001`..`AP-010` (core), `AP-011`..`AP-016`, `AP-018`..`AP-020`, `AP-022`..`AP-024`, `AP-026` (ontology), `AP-027`, `AP-030`, `AP-032` (mtac), `AP-033`..`AP-040` (cve-ah), `AP-041`..`AP-046` (proof-honesty) |
| Warning | 6 | `AP-017` (`OrphanCapability`), `AP-021` (`PersistenceMismatch`), `AP-025` (`DeclarationDrift`, ngoại trừ `consumes` sai định dạng AT-5 phát ra `Error`), `AP-028` (`CounterfactualBrittleness`), `AP-029` (`MissedAdjoint`), `AP-031` (`PhantomEvolution`) |
| Hint | 0 | `Severity.Hint` được định nghĩa trong enum; không có kiểm tra mặc định nào trong số 46 kiểm tra phát ra `Hint` |

Khi `strict: false`, bốn lỗi ở chế độ nghiêm ngặt (`AP-001`, `AP-034`,
`AP-039`, `AP-040`) hạ xuống thành `Warning`, và `AP-010` (`CveIncomplete`)
chỉ kích hoạt khi `lifecycle` là `Lifecycle.Theorem(...)` (thông qua kiểm
tra đóng AT-2).

## 10. Bề mặt phía Verum {#10-verum-side-surface}

Danh mục 46 mẫu được phơi bày ở phía Verum dưới dạng một kiểu tổng bậc
nhất trong `core.architecture.anti_patterns`:

```verum
public type AntiPatternCode is
    | CapabilityEscalation       // AP-001
    | CapabilityLeak             // AP-002
    // ... 43 biến thể khác
    | MissingNegativeControl;    // AP-046

public fn anti_pattern_code_str(c: AntiPatternCode) -> Text;      // "ATS-V-AP-NNN"
public fn anti_pattern_name(c: AntiPatternCode) -> Text;          // "PascalCase"
public fn anti_pattern_full_roster() -> List<AntiPatternCode>;    // tất cả 46
public fn anti_pattern_roster_size_invariant() -> Bool;           // chốt: == 46
public fn anti_pattern_is_proof_honesty(c: AntiPatternCode) -> Bool;
```

Các cog Verum có thể duyệt `anti_pattern_full_roster()` để xây dựng các
lượt duyệt thời điểm chạy. Kích thước bảng kê được ghim bởi
`crates/verum_kernel/tests/k_arch_v_alignment.rs`
(`pin_anti_pattern_code_count_canonical`) và bởi các đầu dò thực thi được
trong `verum_kernel::arch_probe` (`every_roster_code_has_a_probe` từ chối
bất kỳ mục nào trong bảng kê mà không thể bị bác bỏ).

Các kiểu đi kèm:

```verum
public type Severity is | Error | Warning | Hint;
public fn severity_tag(s: Severity) -> Text;

public type AntiPatternViolation is {
    code: AntiPatternCode,
    severity: Severity,
    summary: Text,
    human_message: Text,
    auto_fix_suggestion: Maybe<Text>,
};

public type DiagnosticContext is {
    cog_name: Text,
    parent_module: Maybe<Text>,
};

public fn diagnostic_context_default() -> DiagnosticContext;
```

`AntiPatternViolation` mang tải trọng cho hai nhóm đối tượng — cả giải
thích dễ đọc cho con người lẫn mã RFC máy đọc được — được pha ATS-V hiển
thị dưới dạng chẩn đoán trình biên dịch có cấu trúc.

## 11. Trạng thái triển khai {#11-implementation-status}

Mỗi mã trong bảng kê chuẩn tắc 46 mẫu đều có hàm triển khai
`pub fn check_*` tương ứng trong
`crates/verum_kernel/src/arch_anti_pattern.rs`:

| Mã AP | Hàm kiểm tra | Dải |
|---|---|---|
| AP-001 | `check_capability_escalation` | core |
| AP-002 | `check_capability_leak` | core |
| AP-003 | `check_dependency_cycle` | core |
| AP-004 | `check_tier_mixing` | core |
| AP-005 | `check_foundation_drift` | core |
| AP-006 | `check_register_mixing` | core |
| AP-007 | `check_tx_straddling` | core |
| AP-008 | `check_resource_straddling` | core |
| AP-009 | `check_lifecycle_regression` | core |
| AP-010 | `check_cve_incomplete` | core |
| AP-011 | `check_stratum_admissible` | ontology |
| AP-012 | `check_invariant_violation` | ontology |
| AP-013 | `check_dangling_message_type` | ontology |
| AP-014 | `check_unauthenticated_crossing` | ontology |
| AP-015 | `check_deterministic_violation` | ontology |
| AP-016 | `check_capability_duplication` | ontology |
| AP-017 | `check_orphan_capability` | ontology |
| AP-018 | `check_missing_handoff` | ontology |
| AP-019 | `check_foundation_downgrade` | ontology |
| AP-020 | `check_time_bound_leakage` | ontology |
| AP-021 | `check_persistence_mismatch` | ontology |
| AP-022 | `check_capability_laundering` | ontology |
| AP-023 | `check_foundation_forgery` | ontology |
| AP-024 | `check_transitive_lifecycle_regression` | ontology |
| AP-025 | `check_declaration_drift` | ontology |
| AP-026 | `check_foundation_content_mismatch` | ontology |
| AP-027 | `check_temporal_inconsistency` | mtac |
| AP-028 | `check_counterfactual_brittleness` | mtac |
| AP-029 | `check_missed_adjoint` | mtac |
| AP-030 | `check_universal_property_violation` | mtac |
| AP-031 | `check_phantom_evolution` | mtac |
| AP-032 | `check_yoneda_inequivalent_refactor` | mtac |
| AP-033 | `check_retracted_citation_use` | cve-ah |
| AP-034 | `check_hypothesis_without_maturation_plan` | cve-ah |
| AP-035 | `check_interpretation_in_mature_corpus` | cve-ah |
| AP-036 | `check_observer_impersonation` | cve-ah |
| AP-037 | `check_boundless_audit` | cve-ah |
| AP-038 | `check_implicit_substrate` | cve-ah |
| AP-039 | `check_anchoring_overextension` | cve-ah |
| AP-040 | `check_self_reference_without_operator` | cve-ah |
| AP-041 | `check_vacuous_contract` | proof-honesty |
| AP-042 | `check_silent_admit_leak` | proof-honesty |
| AP-043 | `check_bare_bool_witness_field` | proof-honesty |
| AP-044 | `check_missing_non_vacuity_witness` | proof-honesty |
| AP-045 | `check_uncertified_builtin_or_axiom` | proof-honesty |
| AP-046 | `check_missing_negative_control` | proof-honesty |

Mỗi kiểm tra trả về `Option<AntiPatternViolation>` — `None` nghĩa là vị từ
giữ vững (không vi phạm), và `Some(v)` mang chẩn đoán có cấu trúc.
`check_all_anti_patterns` chạy toàn bộ 46 trình kiểm tra cộng với bốn
kiểm tra đóng đối kháng và tổng hợp các vi phạm. Bài kiểm thử căn chỉnh
`crates/verum_kernel/tests/k_arch_v_alignment.rs::pin_all_canonical_codes_have_check_function`
xác minh rằng mọi biến thể trong `AntiPatternCode` đều có hàm triển khai
`pub fn check_*` tương ứng.

## 12. Cách một mẫu được giải trừ {#12-how-a-pattern-is-discharged}

Một trích dẫn `@kernel_discharge("kernel_arch_…")` gọi đầu dò nhân cho mẫu
đó trong `verum_kernel::arch_probe`. Nhân thực thi phản ví dụ chuẩn tắc
của mẫu đó trên bộ điều phối trực tiếp `check_all_anti_patterns` với cả
hai đối chứng:

- phản ví dụ vi phạm phải được báo cáo với đúng mã của mẫu đó, để một
  kiểm tra bị xóa, chưa nối dây hoặc rỗng tuếch sẽ thất bại (`CheckerSilent`);
- đường cơ sở sạch
  (`verum_kernel::arch::Shape::default_for_unannotated()` với một
  `verum_kernel::arch_anti_pattern::DiagnosticContext` rỗng) phải giữ im lặng,
  để một kiểm tra kích hoạt bừa bãi sẽ thất bại (`CheckerIndiscriminate`).

Do đó, toàn bộ 46 mẫu đều là các đầu dò chẩn đoán có thể bác bỏ độc lập.
Kết luận phân biệt giữa các kiểm tra chẩn đoán *được tính toán* (computed)
với phát lại chứng minh hình thức — xem
[tính trung thực chứng minh](/vi/docs/verification/proof-honesty#evidence-not-just-a-count)
để biết cách các loại bằng chứng được ghi nhận và kiểm toán.

### Các tiên đề đóng đối kháng {#adversarial-closure-axioms}

Ngoài 46 mẫu khai báo, `core.architecture.anti_patterns` còn khai báo các
tiên đề giải trừ nhân nhằm đóng các vectơ tấn công đã biết nhắm vào bề
mặt khai báo:

- `kernel_arch_capability_ontology_check` (AT-1) — xác thực sổ đăng ký
  cho `Capability.CustomCapability(Text)` (`core/architecture/types.vr`).
- `kernel_arch_theorem_cve_required` (AT-2) — `Lifecycle.Theorem(...)`
  đòi hỏi đóng CVE đầy đủ bất kể `strict`.
- `kernel_arch_yoneda_canonical_roster_complete` (AT-3) — các kết luận
  tương đương Yoneda phải bao phủ toàn bộ năm quan sát viên chuẩn tắc.
- `kernel_arch_consumes_format_check` (AT-5) — các mục `consumes` phải
  khớp `<resource>/<positive_int> <unit>`.

Dải vệ sinh diễn đạt CVE (`AP-033` .. `AP-040`) phơi bày các điểm cuối
giải trừ riêng lẻ: `kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check` và
`kernel_arch_self_reference_check`.

Xem [mô hình hóa mối đe dọa đối kháng](../red-team.md) để biết phân tích
vectơ tấn công.

## 13. Tham chiếu chéo {#13-cross-references}

- [Lõi năng lực / hợp thành (AP-001 .. AP-010)](./classical.md)
- [Bản thể học ranh giới / vòng đời / năng lực + vệ sinh diễn đạt CVE (AP-011 .. AP-026 + AP-033 .. AP-040)](./articulation.md)
- [Phản mẫu tình thái–thời gian (AP-027 .. AP-032)](./mtac.md)
- [Chỉ mục đầy đủ các mẫu (AP-001 .. AP-046)](./coherence.md)
- [Kiểm toán tính trung thực chứng minh](../../verification/proof-honesty.md) — kiểm toán
  cú pháp thân chứng minh và phân loại bằng chứng.
- [Giao thức kiểm toán](../audit-protocol.md) — chạy các cổng kiểm.
- [Mô hình hóa mối đe dọa đối kháng](../red-team.md) — các vectơ tấn công và
  các tiên đề đóng của chúng.
- [Bề mặt hiện thực hóa](../operationalisation.md) — danh mục các hàm trợ
  giúp dữ liệu thuần túy bao gồm bề mặt liệt kê phản mẫu.
- [Kiểm thử ghim chéo hai bên](../cross-side-pin.md) — kỷ luật căn chỉnh
  nhân ↔ Verum nhằm ghim bảng kê 46 mẫu.
- [Ba trục trực giao](../orthogonality.md) — lý do `AP-001` bắt được một
  lớp khiếm khuyết khác với hệ thống thuộc tính tính toán.
