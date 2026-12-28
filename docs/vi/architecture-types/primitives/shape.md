---
sidebar_position: 9
title: "Shape — cấu trúc mang tổng hợp"
description: "Bản ghi Shape: cấu trúc tổng hợp mọi nguyên thủy kiến trúc mà một cog khai báo. Đọc và ghi các shape thông qua @arch_module."
slug: "/vi/docs/architecture-types/primitives/shape"
locale: "vi"
canonicalId: "architecture-types/primitives/shape"
canonicalSha256: "e7692aa3c7b09818"
---

# Shape — cấu trúc mang tổng hợp {#shape-aggregate-carrier}

Một **Shape** trong ATS-V là cấu trúc mang tổng hợp — bản ghi 13 trường
lưu giữ *mọi* nguyên thủy kiến trúc mà một cog khai báo, được đóng gói
thành một giá trị định kiểu duy nhất. Shape chính là thứ mà trình kiểm
tra kiểu kiến trúc đọc, các cổng kiểm toán tiêu thụ, và đại số tổ hợp
của dự án suy luận trên đó.

Nếu bạn chỉ đọc một tài liệu chuyên sâu về ATS-V để kết nối các tài
liệu khác, thì đây là trang cần đọc — nó gắn kết mọi nguyên thủy lại
với nhau.

## 1. Bản ghi Shape {#1-the-shape-record}

Cấu trúc mang ở thư viện chuẩn là `core.architecture.types.ModuleShape`.
Trình biên dịch sử dụng `verum_kernel::arch::Shape`. Cả hai đều lưu giữ
tính hiện diện của trường năng lực tách biệt với các danh sách năng lực
được lưu trữ và mang đầy đủ 13 trường đồng bộ với nhau:

| Trường | Kiểu | Nội dung mang theo |
|--------|------|--------------------|
| `exposes` | `List<Capability>` | Các năng lực cung cấp cho những thành phần khác |
| `requires` | `List<Capability>` | Các năng lực yêu cầu được ràng buộc đối chiếu với suy luận sử dụng trong thân |
| `capability_fields` | `CapabilityFieldPresence` | Cho biết `requires` và `exposes` có được tác giả khai báo hay không, kể cả danh sách rỗng |
| `preserves` | `List<BoundaryInvariant>` | Các bất biến biên mà cog khai báo mình tuân thủ |
| `consumes` | `List<Text>` | Các mục tiêu hao tài nguyên bị chặn (`<resource>/<positive_int> <unit>`) |
| `at_tier` | `Tier` | Vị trí thực thi |
| `foundation` | `Foundation` | Hồ sơ siêu lý thuyết |
| `stratum` | `MsfsStratum` | Phân tầng khả chấp logic |
| `cve_closure` | `CveClosure` | Bộ ba hoàn tất nghĩa vụ C / V / E |
| `lifecycle` | `Lifecycle` | Trạng thái trưởng thành theo 7 ký hiệu CVE |
| `composes_with` | `List<Text>` | Tên các cog ngang hàng tổ hợp đi ra |
| `strict` | `Bool` | Cho biết các quy tắc phân tích cú pháp và phản mẫu chế độ nghiêm ngặt có áp dụng hay không |
| `declarations` | `Maybe<ShapeDeclarations>` | Các khai báo CVE tùy chọn (`purpose`, `substrate`, `anchoring`, `e_sense`, `self_reference`) |

Nguyên thủy ATS-V thứ tám — *Boundary* (`core.architecture.types.Boundary`) —
ghép cặp `preserves` trên `ModuleShape` với các kiểu thông điệp của
cog (`messages_in`, `messages_out`), `capability_handoff`,
`wire_encoding` và `physical_layer`.

## 2. Bộ ba CveClosure {#2-the-cveclosure-triple}

`ModuleShape.cve_closure` tóm tắt các trích dẫn hoàn tất nghĩa vụ theo
trục CVE của cog dưới dạng một bản ghi:

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Ba trường, mỗi trường đều mang kiểu `Maybe`:

- **`constructive`** — `Maybe.Some(path)` nêu tên hàm hoặc hàm tạo sinh
  ra chứng nhân kiến thiết; `Maybe.None` nếu vắng mặt.
- **`verifiable_strategy`** — `Maybe.Some(strategy)` chọn một trong chín
  bậc có thứ tự của `VerifyStrategy` (`Runtime`, `Static`, `Fast`,
  `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`, `Synthesize`)
  từ
  [thang kiểm chứng](../../verification/gradual-verification.md);
  ngược lại là `Maybe.None`.
- **`executable`** — `Maybe.Some(entry_or_command)` nêu tên điểm vào
  thực thi được hoặc lệnh xây dựng/kiểm toán; ngược lại là
  `Maybe.None`.

Bên trong `@arch_module(...)`, `verum_kernel::arch_parse::parse_arch_module`
chấp nhận cả cách viết bản ghi `cve_closure: CveClosure { ... }` lẫn
ba trường phẳng `cve_closure_C`, `cve_closure_V_strategy`, và
`cve_closure_E`. Các hàm trợ giúp `cve_closure_degree(cve) -> Int`
(0..=3) và `cve_closure_is_fully_closed(cve) -> Bool` kiểm tra trực tiếp
bộ ba này. Thiếu bất kỳ trục nào ở chế độ `strict: true` hoặc trên một
cog `Lifecycle.Theorem(...)` sẽ kích hoạt
[`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010).

## 3. Cờ strict {#3-the-strict-flag}

`ModuleShape.strict: Bool` điều khiển việc thực thi kiến trúc nghiêm
ngặt. Mặc định: `false`.

Ở chế độ `strict: true`:

- **Bao đóng CVE tại thời điểm phân tích cú pháp**: `parse_arch_module`
  yêu cầu đầy đủ cả ba trường bao đóng CVE (`cve_closure_C`,
  `cve_closure_V_strategy`, `cve_closure_E`, hoặc một bản ghi
  `cve_closure: CveClosure { ... }` hoàn chỉnh); bỏ sót bất kỳ trường
  nào sẽ gây lỗi `ArchParseError.MissingRequired`.
- **Trạng thái chuyển tiếp bị cấm**: `Lifecycle.Interpretation` bị từ
  chối thông qua
  [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035).
- **Khai báo CVE bắt buộc**: bỏ sót `declarations.purpose` kích hoạt
  [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037); đối
  với `Lifecycle.Theorem(...)`, bỏ sót `declarations.substrate` kích
  hoạt [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).
- **Thăng cấp mức độ nghiêm trọng**: bốn kiểm tra vốn phát `Warning` ở
  chế độ mềm — `AP-001 CapabilityEscalation`,
  `AP-034 HypothesisWithoutMaturationPlan`,
  `AP-039 AnchoringOverextension`, và `AP-040 SelfReferenceWithoutOperator` —
  sẽ leo thang thành `Error`.

`strict: true` là thiết lập khuyến nghị cho các cog sản xuất đã trưởng
thành; các cơ sở mã có thể bật nó dần dần từng cog một.

## 4. Thuộc tính `@arch_module(...)` — bề mặt đầy đủ {#4-the-archmodule-attribute-full-surface}

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v3.2"),
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    consumes:      ["randomness/16 bytes"],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("payment.settlement.settle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Payment settlement ledger commit and fraud-check coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module payment.settlement;
```

Ở chế độ mềm, mọi trường đều tùy chọn và quay về giá trị mặc định từ
`shape_default_for_unannotated()` (trong nhân `verum_kernel::arch::Shape::default_for_unannotated()`):

| Trường | Mặc định |
|--------|----------|
| `foundation` | `Foundation.ZfcTwoInacc` |
| `stratum` | `MsfsStratum.LFnd` |
| `lifecycle` | `Lifecycle.Plan("unspecified")` |
| `at_tier` | `Tier.MultiTier([Tier.Interp, Tier.Aot])` |
| `exposes` | Bỏ qua ràng buộc (`capability_fields.exposes == false`); danh sách lưu `[]` |
| `requires` | Bỏ qua ràng buộc (`capability_fields.requires == false`); danh sách lưu `[]` |
| `preserves` | `[]` |
| `consumes` | `[]` |
| `composes_with` | `[]` (không khai báo cog ngang hàng đi ra nào) |
| `cve_closure` | tất cả `Maybe.None` |
| `strict` | `false` |
| `declarations` | `Maybe.None` |

`core.architecture.parse.arch_module_canonical_fields()` cố định 13 tên
trường thuộc tính cơ sở (`exposes`, `requires`, `preserves`, `consumes`,
`at_tier`, `foundation`, `stratum`, `lifecycle`, `cve_closure_C`,
`cve_closure_V_strategy`, `cve_closure_E`, `composes_with`, `strict`), và
`parse_arch_module` còn chấp nhận thêm hai trường bản ghi `cve_closure`
và `declarations`. Lặp lại tên trường hoặc gắn hai thuộc tính
`@arch_module` vào cùng một biên mô-đun sẽ thất bại trong `parse_arch_module`
với lỗi `ArchParseError.DuplicateDeclaration` (lỗi phân tích cú pháp phía nhân).

Trình phân tích cú pháp lưu giữ thông tin xem mỗi trường năng lực có
hiện diện hay không. Khai báo tường minh `requires: []` ràng buộc các
năng lực yêu cầu về tập rỗng; bỏ qua trường này đồng nghĩa với việc
không đưa ra khẳng định nào như vậy. `exposes` có cờ hiện diện riêng.
Cấu trúc mang `ModuleShape` của Verum lưu giữ cả hai cờ trong
`capability_fields`; một danh sách được suy luận không tự biến thành ý
định do tác giả viết ra.

Một cog không có `@arch_module(...)` sẽ vượt qua các kiểm tra kiến trúc
một cách rỗng (vacuously), và `verum audit --arch-coverage` báo cáo nó là
một khoảng trống về độ phủ chú thích.

## 5. Cách Shape được kiểm tra {#5-how-the-shape-is-checked}

Pha ATS-V (`crates/verum_compiler/src/pipeline/ats_v_phase.rs` gọi
`verum_kernel::arch_phase::run_arch_phase_one_with`) xác minh Shape đối
chiếu với phần thân cog và sổ đăng ký ngang hàng qua năm giai đoạn:

1. **Phân tích thuộc tính.** `parse_arch_module` xác thực mọi tên trường
   (`UnknownField` kèm gợi ý chính tả), dạng giá trị (`InvalidValue`),
   chính tả biến thể (`UnknownVariant`), tính duy nhất
   (`DuplicateDeclaration`), và sự hiện diện CVE ở chế độ nghiêm ngặt
   (`MissingRequired`).
2. **Thân đối chiếu Shape.** Suy luận năng lực bắc cầu dựa trên hàng so
   sánh các năng lực được suy luận từ phần thân với ràng buộc `requires`
   đã khai báo tường minh (`AP-001 CapabilityEscalation`). Trường
   `requires` bị bỏ sót vẫn giữ nguyên trạng thái không ràng buộc;
   `exposes` mô tả bề mặt được cung cấp và không bao giờ nới lỏng
   quyền hạn của phần thân. Các lời gọi chưa phân giải vẫn được giữ
   hiện hữu thay vì đoán mò. AT-5 xác thực định dạng `consumes`
   (`<resource>/<positive_int> <unit>` với `unit ∈ {bytes, ops, ms, ns}`,
   nếu sai sẽ báo `AP-025 DeclarationDrift`), và các bộ thu thập trung
   thực chứng minh kiểm tra `AP-041`..`AP-046`.
3. **Kiểm tra ngang hàng xuyên cog & bắc cầu.** Các cog ngang hàng
   `composes_with` đã phân giải và sổ đăng ký shape của phiên cấp dữ
   liệu cho `AP-004` (trộn tầng), `AP-005` / `AP-019` (tính tương thích
   nền tảng trực tiếp và bắc cầu), `AP-009` / `AP-024` (thứ tự vòng đời
   trực tiếp và bắc cầu), `AP-026` (cấu trúc phần thân thuộc nền tảng
   ngoại lai trong `phase_ats_v`), và `AP-033` (trích dẫn đã rút lại).
   Phát hiện chu trình (`AP-003`) chạy trong `verum audit --arch-corpus`
   trên các cạnh `mount` đã phân giải (hiện chưa được kết nối vào
   `phase_ats_v`).
4. **Bao đóng CVE & vệ sinh diễn đạt.** `AP-010` kiểm tra tính đầy đủ
   của bao đóng CVE (vô điều kiện cho `Lifecycle.Theorem`, và cho mọi
   cog `strict: true`); trong `phase_ats_v`, `AP-034` (hiện kích hoạt
   trên mọi `Lifecycle.Hypothesis` vì `@plan` chưa được kết nối),
   `AP-035` (`strict: true`), `AP-037` (`Purpose`), và `AP-038`
   (`CognitiveSubstrate`) chạy trực tiếp, trong khi `AP-036`
   (`observer_role_register_mismatches`), `AP-039` (các nền tảng ngoài
   CHL), và `AP-040` (`self_module_path`) nằm trong
   `verum_kernel::arch_anti_pattern` và hiện chưa được điền dữ liệu bởi
   `phase_ats_v`.
5. **Phân tầng & trung thực chứng minh.** `AP-011` bác bỏ
   `MsfsStratum.LAbs`, còn `AP-041`..`AP-046` bác bỏ các hợp đồng rỗng
   tuếch, `admit` thầm lặng, chứng nhân `Bool` trần, thiếu chứng nhân
   phi rỗng, tiên đề chưa chứng nhận và thiếu đối chứng âm.

Mỗi vi phạm mang một mã RFC ổn định `ATS-V-AP-NNN`, thông điệp cho
người đọc và gợi ý sửa lỗi.

## 6. Đọc các Shape của một dự án {#6-reading-a-project-s-shapes}

Bốn bề mặt CLI kiểm tra các Shape trên từng tệp riêng lẻ và toàn bộ kho:

- **`verum arch query --at FILE [--json]`** — in các hàng năng lực được
  suy luận, điểm ghim `requires` đã khai báo, `exposes`, các leo thang,
  các quyền chết (`dead_rights`) và các lời gọi cục bộ chưa phân giải.
- **`verum arch check FILE [--strict] [--format json]`** — chạy pha
  ATS-V trên một tệp `.vr`.
- **`verum audit --arch-coverage`** — báo cáo mật độ áp dụng
  `@arch_module(...)` trên các tệp `.vr` vào
  `target/audit-reports/arch-coverage.json`.
- **`verum audit --arch-corpus [--format json]`** — duyệt mọi cog có
  chú thích, chạy phân tích xuyên cog và ghi vào
  `target/audit-reports/arch-corpus.json`:

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  payment.settlement                        zfc_two_inacc   l_fnd     3        0
  payment.fraud                             zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

## 7. Truy cập lập trình {#7-programmatic-access}

Cả hai phía đều cung cấp các hàm truy cập đồng bộ (được ghim bởi
[`cross-side-pin`](../cross-side-pin.md)):

**Phía nhân (`verum_kernel::arch::Shape`):**

- `Shape::default_for_unannotated()` — dựng shape cơ sở cho cog chưa
  được chú thích.
- `shape.required_capability_constraint() -> Maybe<&[Capability]>` —
  `Some(&[])` khi `requires: []` được tác giả khai báo tường minh;
  `None` khi bị bỏ qua.
- `shape.exposed_capability_constraint() -> Maybe<&[Capability]>` —
  ràng buộc `exposes` do tác giả khai báo (không bao giờ cấp quyền sử
  dụng cho phần thân).
- `shape.lifecycle.meta()`, `.cve_glyph()`, `.tag()`, `.rank()`,
  `.is_mature_corpus_forbidden()` — các phép chiếu vòng đời.

**Phía Verum (`core.architecture.types`):**

- `shape_default_for_unannotated() -> ModuleShape`
- `lifecycle_tag`, `lifecycle_cve_glyph`, `lifecycle_rank`,
  `lifecycle_is_mature_corpus_forbidden`
- `cve_closure_degree`, `cve_closure_is_fully_closed`
- `capability_tag`, `foundation_tag`, `stratum_tag`, `tier_tag`

Các công cụ tiêu thụ báo cáo kiểm toán nên dùng những hàm truy cập này
thay vì tự suy dẫn lại chuỗi thẻ hoặc thứ hạng.

## 8. Xóa bỏ Shape và kiểm tra manifest AOT {#8-shape-erasure-and-aot-manifest-inspection}

`ModuleShape` được kiểm tra tĩnh tại thời điểm biên dịch — hoàn toàn
**không có biểu diễn lúc chạy theo từng lời gọi** và chi phí điều phối
lúc chạy trên các lời gọi hàm bằng không.

Để kiểm toán chuỗi cung ứng mà không cần tệp mã nguồn, trình sinh mã AOT
(`verum_codegen`) nhúng một manifest JSON chỉ đọc
`VERUM_SHAPE_MANIFEST_v1` (`schema_version`, `tool_version`, các mô-đun
được ghim và bề mặt năng lực suy luận được) vào một phân đoạn riêng của
các tệp nhị phân AOT đã biên dịch. Bạn có thể kiểm tra trực tiếp bất kỳ
tệp nhị phân AOT nào bằng lệnh:

```bash
verum inspect ./target/release/my_app
verum inspect ./target/release/my_app --json
```

Điều này cho phép kiểm toán viên xác minh những gì một tạo phẩm đã biên
dịch khai báo và những năng lực nào đã được suy luận từ nó mà không cần
mã nguồn `.vr` gốc, trong khi không phát sinh bất kỳ chi phí thực thi
nào cho mỗi lời gọi.

## 9. Tham chiếu chéo {#9-cross-references}

- [Capability](./capability.md) · [Boundary](./boundary.md) ·
  [Composition](./composition.md) · [Lifecycle](./lifecycle.md) ·
  [Foundation](./foundation.md) · [Tier](./tier.md) ·
  [Stratum](./stratum.md) — bảy nguyên thủy định kiểu mà Shape tổng hợp.
- [Các nguyên thủy CVE](./cve.md) — `ShapeDeclarations` và `CveClosure`.
- [Các nguyên thủy Corpus](./corpus.md) — các bất biến xuyên cog trên
  các Shape.
- [Tổng quan CVE](../cve/overview.md) — khung nền phía sau bộ ba
  CveClosure.
- [Tổng quan phản mẫu](../anti-patterns/overview.md) — 46 mẫu
  (`AP-001`..`AP-046`) tiêu thụ các Shape.
- [Quy trình kiểm toán](../audit-protocol.md) — trình chạy các cổng kiểm
  toán.
- [Ba trục trực giao](../orthogonality.md) — năng lực so với thuộc tính
  tính toán và ngữ cảnh.
