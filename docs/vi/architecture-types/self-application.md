---
sidebar_position: 15
title: "Tự áp dụng — ATS-V được chú thích bởi chính ATS-V"
description: "ATS-V tự định kiểu cho chính nó. Mọi thành phần nguyên thủy của hệ thống kiểu kiến trúc đều được khai báo trong một cog Verum có ModuleShape riêng được kiểm tra bởi chính trình kiểm tra kiểu kiến trúc đó."
slug: "/vi/docs/architecture-types/self-application"
locale: "vi"
canonicalId: "architecture-types/self-application"
canonicalSha256: "a4b641d7a7935b9e"
---

# Tự áp dụng — ATS-V được chú thích bởi chính ATS-V {#self-application-ats-v-annotated-by-ats-v}

Một tuyên bố về tính đúng đắn trong một hệ thống dùng để phân loại các
thực thể khác sẽ có sức thuyết phục lớn hơn khi *hệ thống đó vượt qua
được phép phân loại của chính mình*. Một hệ thống kiểu kiến trúc không
thể tự chú thích cho các thành phần nguyên thủy của chính nó sẽ yếu hơn
các tạo tác mà nó tuyên bố quản lý.

ATS-V có khả năng **tự áp dụng**. Mọi thành phần nguyên thủy của hệ
thống kiểu kiến trúc — `Capability`, `Boundary`, `Composition`,
`Lifecycle`, `Foundation`, `Tier`, `MsfsStratum` và `CveClosure`, được
tổng hợp thành `ModuleShape` (phản chiếu `verum_kernel::arch::Shape` ở
phía nhân) — đều được khai báo trong các mô-đun Verum mà hình dạng
`@arch_module(...)` của chính chúng cũng được kiểm tra bởi cùng trình
kiểm tra kiểu kiến trúc đó.

Trang này trình bày về quá trình tự áp dụng: cog nào khai báo các kiểu
của ATS-V, hình dạng của nó khẳng định điều gì, phép đệ quy được đặt nền
tảng ra sao mà không rơi vào vòng lặp luẩn quẩn, và những gì
`verum audit --arch-corpus` ghi nhận.

## 1. Cog khai báo ATS-V {#1-the-cog-that-declares-ats-v}

Các thành phần nguyên thủy của ATS-V nằm trong `core.architecture.types`.
Khai báo `@arch_module(...)` và các lệnh `mount` thực tế của nó trong
`core/architecture/types.vr`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;

mount core.prelude.{Maybe, List, Text};
mount core.io.{File};

public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);

public type Boundary is {
    messages_in: List<MessageType>,
    messages_out: List<MessageType>,
    capability_handoff: List<Capability>,
    invariants: List<BoundaryInvariant>,
    wire_encoding: WireEncoding,
    physical_layer: BoundaryPhysicalLayer,
};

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

`core.architecture.types` — giống như các mô-đun anh em dưới
`core/architecture/` (`mod`, `types`, `capability_ontology`, `mtac`,
`counterfactual`, `adjunction`, `yoneda`, `composition`, `corpus`,
`phase`, `parse`) — tự khai báo là `Lifecycle.Definition`,
`Foundation.ZfcTwoInacc` và `MsfsStratum.LFnd` (`anti_patterns` viết
`@arch_module(lifecycle = Lifecycle.Definition)` và kế thừa các giá trị
mặc định `Foundation.ZfcTwoInacc` cùng `MsfsStratum.LFnd` từ
`Shape::default_for_unannotated()`). Kỷ luật tự xác nhận này trải rộng
trên toàn bộ thư viện chuẩn: **100%** các tệp `.vr` có
chứa mô-đun dưới `core/` đều mang khai báo `@arch_module(...)`, được cưỡng chế
về mặt cấu trúc bởi `pin_universal_arch_module_coverage_in_core` trong
`crates/verum_kernel/tests/k_arch_v_alignment.rs`. Trình biên dịch kiểm tra
các khẳng định này đối với từng mô-đun giống hệt như cách nó kiểm tra bất kỳ
cog có chú thích nào khác.

## 2. Kỷ luật — không có lối thoát đặc quyền {#2-the-discipline-no-privileged-escape}

**Không có lối thoát đặc quyền** nào cả. Trình kiểm tra kiểu kiến trúc
xác thực mã ứng dụng cũng đồng thời xác thực `core.architecture.types`
và các mô-đun anh em `core.architecture.*`. Bất kỳ vi phạm hình dạng nào
trong các mô-đun ATS-V của thư viện chuẩn đều hiển thị qua cùng một quy
trình chẩn đoán như mã người dùng.

Ba hệ quả cụ thể:

1. **Tính trung thực về vòng đời ở mức định nghĩa.** Vì
   `core.architecture.types` định nghĩa các kiểu và các hàm trợ giúp
   thuần dữ liệu thay vì tuyên bố một định lý độc lập trên một thân
   chứng minh bên ngoài, nên nó khai báo `Lifecycle.Definition` (`[D]`)
   — khớp với phân loại học CVE, nơi các định nghĩa mang tính kiến thiết
   và khả thi với phép kiểm chứng tầm thường.
2. **Tính nhất quán về nền tảng đối với các lệnh mount.** Khai báo
   `Foundation.ZfcTwoInacc` của nó được kiểm tra đối chiếu với mô-đun
   đồng cấp được mount (`core.io`), mô-đun này cũng thuộc
   `ZfcTwoInacc`.
3. **Kỷ luật đồ thị xuyên cog.** Các mô-đun hạ nguồn trong
   `core.architecture` — bao gồm `anti_patterns`, `composition`,
   `corpus`, `phase`, `mtac`, `counterfactual`, `adjunction` và
   `yoneda` — mount `core.architecture.types` một cách sạch sẽ, không có
   chu trình (`AP-003`) hay thoái lui vòng đời (`AP-009`).

## 3. Vì sao tự áp dụng không chỉ là vấn đề thẩm mỹ {#3-why-self-application-is-more-than-aesthetics}

Một thành phần nguyên thủy mà bản thân ATS-V cần dùng nhưng không thể
diễn đạt trong bề mặt ngôn ngữ của chính mình sẽ là dấu hiệu của một tập
từ vựng chưa hoàn chỉnh. Việc tự áp dụng kiểm chứng rằng các thành phần
nguyên thủy chuẩn tắc đã đủ để mô tả chính các mô-đun của ATS-V.

Ba phép kiểm tra cụ thể:

### 3.1 Phép thử: ATS-V có thể diễn đạt bản chất nền tảng của chính nó không? {#3-1-test-can-ats-v-express-its-own-foundational-character}

`core.architecture.types` khai báo `Foundation.ZfcTwoInacc` và
`MsfsStratum.LFnd`. Không cần bất kỳ biến thể nền tảng hay tầng đặc biệt
nào để định kiểu cho các mô-đun của chính ATS-V.

### 3.2 Phép thử: ATS-V có thể diễn đạt kỷ luật năng lực của chính nó không? {#3-2-test-can-ats-v-express-its-own-capability-discipline}

`core.architecture.types` định nghĩa các kiểu dữ liệu thuần túy và các
hàm trợ giúp toàn phần (`tier_tag`, `tier_compatible_with`,
`lifecycle_rank`, `stratum_is_admissible`,
`foundation_directly_subsumed_by`, cùng các chốt bảo toàn tính đúng đắn)
mà không phơi bày hay đòi hỏi các năng lực môi trường xung quanh. Việc
lược bỏ `exposes` và `requires` (mặc định là các danh sách rỗng với cờ
hiện diện chưa được khai báo trong `CapabilityFieldPresence`) diễn đạt
trực tiếp điều này.

### 3.3 Phép thử: ATS-V có thể diễn đạt các quy tắc kết hợp của chính nó không? {#3-3-test-can-ats-v-express-its-own-composition-rules}

`core.architecture.types` mount `core.io` và được mount bởi các mô-đun
con `core.architecture.*` khác. Đồ thị kết hợp phi chu trình tiêu chuẩn,
tính tương thích nền tảng và các quy tắc thứ tự vòng đời đều định kiểu
cho các mối quan hệ này mà không cần ngoại lệ.

## 4. Đặt nền tảng cho phép đệ quy mà không rơi vào vòng lặp luẩn quẩn {#4-the-recursion-grounded-by-lifecycle-theorem}

Phép tự áp dụng sẽ trở nên luẩn quẩn nếu tính đúng đắn của trình kiểm
tra phụ thuộc vào việc thực thi chính các định nghĩa Verum đang được kiểm
tra. Phép đệ quy được đặt nền tảng vững chắc nhờ hai ranh giới cấu trúc:

1. **`Lifecycle.Definition` tránh các tuyên bố chứng minh tự quy chiếu.**
   `core.architecture.types` khai báo `[D]` Definition thay vì một `[T]`
   Theorem tự quy chiếu không có nền tảng. Các chốt tính đúng đắn thuần
   dữ liệu của nó (`lifecycle_rank_strict_order_holds`,
   `stratum_l_abs_unique_inadmissible`,
   `foundation_canonical_inclusions_hold`, `tier_check_runs_nothing`) là
   các hàm toàn phần khả quyết trên các định nghĩa đó.
2. **Cơ sở trình kiểm tra tin cậy là độc lập.** Các kiểu bề mặt của
   ATS-V nằm trong Verum (`core/architecture/*.vr`), trong khi bộ phân
   tích cú pháp kiến trúc, đại số kết hợp và trình kiểm tra phản mẫu
   được cài đặt bằng Rust trong `crates/verum_kernel/src/arch*.rs`. Nhân
   Rust có thể được kiểm toán độc lập, và các mô-đun Verum phản chiếu
   các kiểu của nó.

Do đó, phép đệ quy này mang tính chất *tự mô tả* (các mô-đun bề mặt của
ATS-V mang các chú thích ATS-V hợp lệ được trình biên dịch kiểm tra) chứ
không phải *tự khởi động* vòng tròn (nhân không dựa vào bản phản chiếu
Verum để tự xác thực chính nó).

## 5. Góc nhìn bảy lớp CVE {#5-the-cve-seven-layer-perspective}

Tự áp dụng là một câu hỏi thuộc CVE-L6: *khung làm việc có thỏa mãn kỷ
luật C-V-E khi được áp dụng cho chính mình hay không?* Xem
[CVE — chuẩn mực diễn đạt](./cve/articulation-hygiene.md) để biết các
quy tắc cấm thanh ghi của L6.

Đối với `core.architecture.types` ở mức `[D]` Definition:

- **C (Constructive — Kiến thiết):** các thành phần nguyên thủy và hàm
  trợ giúp thuần dữ liệu được hiện thực hóa trực tiếp dưới dạng các kiểu
  và hàm Verum.
- **V (Verifiable — Có thể kiểm chứng):** mô-đun được kiểm tra bởi
  ATS-V trong quá trình biên dịch và được chốt chặt với nhân Rust thông
  qua các bài kiểm thử đối chiếu.
- **E (Executable — Khả thi):** các kiểu và hàm trợ giúp thuần dữ liệu
  biên dịch và thực thi như mã thư viện chuẩn Verum thông thường.

## 6. Ghi chép của biên niên sử kiểm toán {#6-the-audit-chronicle-s-record}

`verum audit --arch-corpus` duyệt qua mọi tệp `.vr` có chú thích trên
toàn dự án và `core/`, xây dựng đồ thị mount liên cog toàn cục, chạy
`check_all_anti_patterns` cho từng cog và ghi kết quả ra
`target/audit-reports/arch-corpus.json`. Mỗi mục cog trong `cogs` mang
lược đồ được xuất bởi `audit_arch_corpus_with_format`:

```json
{
  "cog": "core.architecture.types",
  "foundation": "zfc_two_inacc",
  "stratum": "l_fnd",
  "lifecycle_tag": "definition",
  "mount_count": 2,
  "annotated_mount_count": 1,
  "violation_count": 0,
  "violations": []
}
```

Báo cáo bao ngoài ghi nhận `schema_version`, `kernel_version`,
`discipline` (`"ats_v_arch_corpus"`), `load_bearing` (`true` khi và chỉ
khi `total_violation_count == 0`), `annotated_cog_count`,
`total_violation_count`, `violations_by_code` và `cogs`. Báo cáo kho ngữ
liệu xử lý `core.architecture.types` theo chính xác cùng lược đồ và các
phép kiểm tra vi phạm như mọi cog có chú thích khác — không có cờ miễn
trừ đặc biệt nào.

## 7. Bản phản chiếu phía nhân {#7-the-kernel-side-mirror}

Các mô-đun `core.architecture.*` phía Verum phản chiếu các mô-đun Rust
trong `crates/verum_kernel/src/arch*.rs` (`arch`, `arch_parse`,
`arch_anti_pattern`, `arch_composition`, `arch_corpus`, `arch_phase`,
`arch_mtac`, `arch_counterfactual`, `arch_adjunction`, `arch_yoneda`).
Bộ kiểm thử đối chiếu xuyên hai phía trong
`crates/verum_kernel/tests/k_arch_v_alignment.rs` xác minh danh sách các
biến thể, các hàm trợ giúp, các mục bản thể học năng lực và tên các tiên
đề giải phóng của nhân trên cả hai phía.

Phía nhân là *cơ sở tin cậy* thực hiện việc kiểm tra kiến trúc; phía
Verum là *bề mặt tự áp dụng* sẵn có cho các thư viện Verum và công cụ
kiểm toán. Bất kỳ sự sai lệch nào giữa hai phía đều bộc lộ dưới dạng lỗi
trong `k_arch_v_alignment`.

## 8. Sự khép kín cuối cùng {#8-the-final-closure}

Tự áp dụng khép lại kỷ luật của khung làm việc: mọi cog có chú thích đều
khai báo `ModuleShape` của nó, nhân kiểm tra hình dạng đó đối chiếu với
danh mục phản mẫu, và các vi phạm hiển thị dưới dạng chẩn đoán theo mã
RFC (`ATS-V-AP-NNN`). ATS-V đưa chính các mô-đun thư viện chuẩn của mình
vào phép kiểm tra đó thay vì miễn trừ chúng.

## 9. Tham chiếu chéo {#9-cross-references}

- [Tổng quan về Kiến trúc như Kiểu](./index.md) — khung làm việc được
  áp dụng cho mã người dùng.
- [Tám thành phần nguyên thủy kiến trúc](./primitives/overview.md) —
  tập hợp chuẩn tắc mà quá trình tự áp dụng vận dụng.
- [CVE — chuẩn mực diễn đạt](./cve/articulation-hygiene.md) — kỷ luật
  cấm thanh ghi L6 mà quá trình tự áp dụng thỏa mãn.
- [Giao thức kiểm toán](./audit-protocol.md) — quy trình kiểm toán và
  các báo cáo kho ngữ liệu.
