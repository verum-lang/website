---
sidebar_position: 4
title: "Danh mục phản mẫu — chỉ mục đầy đủ các mẫu"
description: "Chỉ mục đầy đủ ánh xạ mã mẫu sang trang từ AP-001..AP-046 cho danh mục phản mẫu ATS-V trên cả năm nhóm: cốt lõi, bản thể học, MTAC, vệ sinh diễn đạt CVE và tính trung thực chứng minh."
slug: "/vi/docs/architecture-types/anti-patterns/coherence"
locale: "vi"
canonicalId: "architecture-types/anti-patterns/coherence"
canonicalSha256: "0ce74bebfcaec4fb"
---

# Danh mục phản mẫu — chỉ mục đầy đủ các mẫu {#anti-pattern-catalog-full-pattern-index}

Danh mục phản mẫu ATS-V định nghĩa **46 mẫu chuẩn** được tổ chức thành năm
nhóm khớp với `verum_kernel::arch_anti_pattern::AntiPatternBand` và
`core.architecture.anti_patterns.AntiPatternCode`:

1. **Cốt lõi quyền năng / kết hợp** (`AP-001` .. `AP-010`) —
   xem [classical](./classical.md).
2. **Bản thể luận ranh giới / vòng đời / quyền năng** (`AP-011` .. `AP-026`) —
   xem [articulation](./articulation.md).
3. **Phép tính kiến trúc hình thái-thời gian** (`AP-027` .. `AP-032`) —
   xem [mtac](./mtac.md).
4. **Vệ sinh diễn đạt CVE** (`AP-033` .. `AP-040`) —
   xem [articulation (nhóm CVE-AH)](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040).
5. **Tính trung thực chứng minh & chống gian lận phần thưởng** (`AP-041` .. `AP-046`) —
   xem [overview (nhóm tính trung thực chứng minh)](./overview.md#proof-honesty-band-ap-041--ap-046).

Trang này cung cấp một chỉ mục duy nhất ánh xạ mẫu sang neo (anchor), bao
phủ mọi mã `ATS-V-AP-NNN` trong danh mục chuẩn.

## 1. Chỉ mục danh mục đầy đủ {#1-full-catalog-index}

Mỗi mã `AP-NNN` dưới đây liên kết trực tiếp đến mục đặc tả của nó.

### 1.1 Cốt lõi quyền năng / kết hợp (AP-001..AP-010) {#1-1-capability-composition-core-ap-001-ap-010}

Trang: [classical.md](./classical.md)

| Mã | Phản mẫu | Neo |
|---|---|---|
| AP-001 | `CapabilityEscalation` (Leo thang quyền năng) | [#ap-001](./classical.md#ap-001) |
| AP-002 | `CapabilityLeak` (Rò rỉ quyền năng) | [#ap-002](./classical.md#ap-002) |
| AP-003 | `DependencyCycle` (Chu trình phụ thuộc) | [#ap-003](./classical.md#ap-003) |
| AP-004 | `TierMixing` (Pha trộn tầng) | [#ap-004](./classical.md#ap-004) |
| AP-005 | `FoundationDrift` (Trôi nền tảng) | [#ap-005](./classical.md#ap-005) |
| AP-006 | `RegisterMixing` (Pha trộn thanh ghi) | [#ap-006](./classical.md#ap-006) |
| AP-007 | `TxStraddling` (Vắt ngang giao dịch) | [#ap-007](./classical.md#ap-007) |
| AP-008 | `ResourceStraddling` (Vắt ngang tài nguyên) | [#ap-008](./classical.md#ap-008) |
| AP-009 | `LifecycleRegression` (Thoái lui vòng đời) | [#ap-009](./classical.md#ap-009) |
| AP-010 | `CveIncomplete` (Bao đóng CVE chưa đầy đủ) | [#ap-010](./classical.md#ap-010) |

### 1.2 Bản thể luận ranh giới / vòng đời / quyền năng (AP-011..AP-026) {#1-2-boundary-lifecycle-capability-ontology-ap-011-ap-026}

Trang: [articulation.md](./articulation.md)

| Mã | Phản mẫu | Neo |
|---|---|---|
| AP-011 | `AbsoluteBoundaryAttempt` (Mưu toan ranh giới tuyệt đối) | [#ap-011](./articulation.md#ap-011) |
| AP-012 | `InvariantViolation` (Vi phạm bất biến) | [#ap-012](./articulation.md#ap-012) |
| AP-013 | `DanglingMessageType` (Kiểu thông điệp lơ lửng) | [#ap-013](./articulation.md#ap-013) |
| AP-014 | `UnauthenticatedCrossing` (Vượt ranh giới không xác thực) | [#ap-014](./articulation.md#ap-014) |
| AP-015 | `DeterministicViolation` (Vi phạm tính tất định) | [#ap-015](./articulation.md#ap-015) |
| AP-016 | `CapabilityDuplication` (Nhân bản quyền năng) | [#ap-016](./articulation.md#ap-016) |
| AP-017 | `OrphanCapability` (Quyền năng mồ côi) | [#ap-017](./articulation.md#ap-017) |
| AP-018 | `MissingHandoff` (Thiếu bàn giao quyền năng) | [#ap-018](./articulation.md#ap-018) |
| AP-019 | `FoundationDowngrade` (Hạ cấp nền tảng) | [#ap-019](./articulation.md#ap-019) |
| AP-020 | `TimeBoundLeakage` (Rò rỉ giới hạn thời gian) | [#ap-020](./articulation.md#ap-020) |
| AP-021 | `PersistenceMismatch` (Không khớp tính bền vững) | [#ap-021](./articulation.md#ap-021) |
| AP-022 | `CapabilityLaundering` (Rửa quyền năng) | [#ap-022](./articulation.md#ap-022) |
| AP-023 | `FoundationForgery` (Giả mạo nền tảng) | [#ap-023](./articulation.md#ap-023) |
| AP-024 | `TransitiveLifecycleRegression` (Thoái lui vòng đời bắc cầu) | [#ap-024](./articulation.md#ap-024) |
| AP-025 | `DeclarationDrift` (Trôi khai báo) | [#ap-025](./articulation.md#ap-025) |
| AP-026 | `FoundationContentMismatch` (Không khớp nền tảng–nội dung) | [#ap-026](./articulation.md#ap-026) |

### 1.3 Phép tính kiến trúc hình thái-thời gian (AP-027..AP-032) {#1-3-modal-temporal-architectural-calculus-ap-027-ap-032}

Trang: [mtac.md](./mtac.md)

| Mã | Phản mẫu | Neo |
|---|---|---|
| AP-027 | `TemporalInconsistency` (Bất nhất theo thời gian) | [#ap-027](./mtac.md#ap-027) |
| AP-028 | `CounterfactualBrittleness` (Tính giòn phản thực tế) | [#ap-028](./mtac.md#ap-028) |
| AP-029 | `MissedAdjoint` (Bỏ lỡ cặp liên hợp) | [#ap-029](./mtac.md#ap-029) |
| AP-030 | `UniversalPropertyViolation` (Vi phạm tính chất phổ dụng) | [#ap-030](./mtac.md#ap-030) |
| AP-031 | `PhantomEvolution` (Tiến hóa ma) | [#ap-031](./mtac.md#ap-031) |
| AP-032 | `YonedaInequivalentRefactor` (Tái cấu trúc không tương đương Yoneda) | [#ap-032](./mtac.md#ap-032) |

### 1.4 Vệ sinh diễn đạt CVE (AP-033..AP-040) {#1-4-cve-articulation-hygiene-ap-033-ap-040}

Trang: [articulation.md](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)

| Mã | Phản mẫu | Neo |
|---|---|---|
| AP-033 | `RetractedCitationUse` (Sử dụng trích dẫn đã thu hồi) | [#ap-033](./articulation.md#ap-033) |
| AP-034 | `HypothesisWithoutMaturationPlan` (Giả thuyết thiếu kế hoạch trưởng thành) | [#ap-034](./articulation.md#ap-034) |
| AP-035 | `InterpretationInMatureCorpus` (Diễn giải trong kho ngữ liệu trưởng thành) | [#ap-035](./articulation.md#ap-035) |
| AP-036 | `ObserverImpersonation` (Mạo danh quan sát viên) | [#ap-036](./articulation.md#ap-036) |
| AP-037 | `BoundlessAudit` (Kiểm toán vô biên) | [#ap-037](./articulation.md#ap-037) |
| AP-038 | `ImplicitSubstrate` (Chất nền ngầm định) | [#ap-038](./articulation.md#ap-038) |
| AP-039 | `AnchoringOverextension` (Mở rộng quá mức điểm neo) | [#ap-039](./articulation.md#ap-039) |
| AP-040 | `SelfReferenceWithoutOperator` (Tự quy chiếu thiếu toán tử) | [#ap-040](./articulation.md#ap-040) |

### 1.5 Tính trung thực chứng minh & chống gian lận phần thưởng (AP-041..AP-046) {#1-5-proof-honesty-anti-reward-hacking-ap-041-ap-046}

Trang: [overview.md](./overview.md#proof-honesty-band-ap-041--ap-046)

| Mã | Phản mẫu | Neo |
|---|---|---|
| AP-041 | `VacuousContract` (Hợp đồng rỗng tuếch) | [#ap-041](./overview.md#ap-041) |
| AP-042 | `SilentAdmitLeak` (Rò rỉ admit âm thầm) | [#ap-042](./overview.md#ap-042) |
| AP-043 | `BareBoolWitnessField` (Trường chứng từ Bool trần) | [#ap-043](./overview.md#ap-043) |
| AP-044 | `MissingNonVacuityWitness` (Thiếu chứng từ phi rỗng) | [#ap-044](./overview.md#ap-044) |
| AP-045 | `UncertifiedBuiltinOrAxiom` (Phần dựng sẵn hoặc tiên đề chưa chứng nhận) | [#ap-045](./overview.md#ap-045) |
| AP-046 | `MissingNegativeControl` (Thiếu đối chứng âm) | [#ap-046](./overview.md#ap-046) |

## 2. Lưu ý về phân nhóm {#2-band-history-note}

Enum `AntiPatternBand` của nhân phân hoạch 46 mã chuẩn thành năm nhóm
(`Core`, `Base`, `Mtac`, `CveAh`, `ProofHonesty`), được ánh xạ lên các
trang tài liệu như sau:

- `Core` (`AP-001..AP-010`) nằm trên [classical.md](./classical.md).
- `Base` (`AP-011..AP-026`) và `CveAh` (`AP-033..AP-040`) nằm chung trên
  [articulation.md](./articulation.md), gom nhóm bản thể luận ranh giới /
  vòng đời và kỷ luật vệ sinh diễn đạt CVE.
- `Mtac` (`AP-027..AP-032`) nằm trên [mtac.md](./mtac.md).
- `ProofHonesty` (`AP-041..AP-046`) được lập chỉ mục và trình bày chi tiết
  trên [overview.md](./overview.md#proof-honesty-band-ap-041--ap-046) cùng
  với [Kiểm toán tính trung thực chứng minh](../../verification/proof-honesty.md).

## 3. Tham chiếu chéo {#3-cross-reference}

- [Tổng quan danh mục phản mẫu](./overview.md) — tóm tắt danh mục chuẩn,
  bảng mức độ nghiêm trọng và định nghĩa `AP-041..AP-046`
- [Kiểm thử chốt chéo hai phía](../cross-side-pin.md) — đồng bộ tập biến
  thể giữa nhân và Verum
- [Tìm hiểu sâu về vệ sinh diễn đạt CVE](../cve/articulation-hygiene.md)
- [Bề mặt giao thức kiểm toán](../audit-protocol.md)
- [Kiểm toán tính trung thực chứng minh](../../verification/proof-honesty.md)
