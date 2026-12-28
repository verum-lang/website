---
sidebar_position: 6
title: "Foundation — hồ sơ siêu lý thuyết"
description: "Thành phần nguyên thủy Foundation: ZfcTwoInacc, Hott, Cubical, Cic, Mltt, Eff và CustomFoundation — mỗi cog khai báo hồ sơ nền tảng mà kho chứng minh của nó dựa vào."
slug: "/vi/docs/architecture-types/primitives/foundation"
locale: "vi"
canonicalId: "architecture-types/primitives/foundation"
canonicalSha256: "aef57ac7ef4c4b2b"
---

# Foundation — hồ sơ siêu lý thuyết {#foundation-meta-theoretic-profile}

Một **nền tảng (foundation)** trong ATS-V là hồ sơ siêu lý thuyết mà kho
chứng minh của một cog dựa vào. Cơ chế kiểm chứng của Verum chấp nhận
nhiều nền tảng khác nhau, và không phải mọi cặp đều tự động tương
thích — việc kết hợp hai cog có nền tảng mâu thuẫn nhau mà không có
cầu nối hàm tử (functor-bridge) tường minh sẽ kích hoạt
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005).

Thành phần nguyên thủy Foundation trả lời câu hỏi *"kho chứng minh của
cog này tồn tại trong vũ trụ toán học nào?"*. Các trích dẫn liên nền
tảng và hồ sơ nền tảng có thể được kiểm toán thông qua
`verum audit --framework-axioms`, `verum audit --foundation-profiles`,
`verum audit --framework-conflicts` và `verum audit --arch-corpus`.

## 1. Biến thể Foundation {#1-the-foundation-variant}

```verum
public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);   // (name, framework_corpus)
```

Sáu hồ sơ chuẩn tắc cộng thêm một lối thoát tùy chỉnh (được phản chiếu
ở phía nhân dưới dạng `verum_kernel::arch::Foundation::Custom { name,
framework_corpus }`):

| Nền tảng | Thẻ (`foundation_tag`) | Diễn giải | Cách dùng điển hình |
|----------|------------------------|-----------|---------------------|
| **`ZfcTwoInacc`** | `"zfc_two_inacc"` | Lý thuyết tập hợp Zermelo-Fraenkel + 2 bản số không thể đạt tới mạnh | Mặc định. Các quy tắc nhân của Verum đúng đắn dưới hồ sơ này. |
| **`Hott`** | `"hott"` | Lý thuyết kiểu đồng luân (Univalent Foundations) | Kiểu quy nạp bậc cao, tương đương như đẳng thức. |
| **`Cubical`** | `"cubical"` | Lý thuyết kiểu hình khối (Cubical Type Theory) | Diễn giải tính toán cho các kiểu đường đi của HoTT. |
| **`Cic`** | `"cic"` | Phép tính các kiến tạo quy nạp (Calculus of Inductive Constructions) | Lý thuyết kiểu quy nạp phụ thuộc kiểu Coq/Rocq. |
| **`Mltt`** | `"mltt"` | Lý thuyết kiểu Martin-Löf | Lõi trực giác luận của lý thuyết kiểu phụ thuộc. |
| **`Eff`** | `"eff"` | Topos hiệu dụng (Effective Topos) | Topos khả thực hiện của Hyland (ngữ nghĩa khả thực hiện kiến thiết). |
| **`CustomFoundation(name, framework_corpus)`** | `"custom"` | Đặc thù theo dự án | Nền tảng do người dùng định nghĩa trích dẫn một kho khung lý thuyết đã đăng ký. |

## 2. Giá trị mặc định — `ZfcTwoInacc` {#2-the-default-zfctwoinacc}

Khi `@arch_module(...)` không chỉ định nền tảng, trình biên dịch mặc
định sử dụng `Foundation.ZfcTwoInacc`. Đây là nền tảng mà dưới đó:

- Các quy tắc nhân của Verum được chứng minh là đúng đắn.
- Hệ phân cấp vũ trụ của nhân cơ sở tin cậy có thể diễn giải được.
- Các chẩn đoán phản chiếu hữu hạn của tháp phản chiếu được hoàn tất chứng minh.

### Quy ước sử dụng thẻ {#tag-usage-convention}

Kiểu biến thể `Foundation` có bảy hàm dựng, trong khi `ZfcTwoInacc` là
thẻ tiêu chuẩn xuyên suốt `core/` — bao gồm `core/math/hott.vr` và
`core/math/cubical.vr`. Các mô-đun đó *bộc lộ* các thành phần nguyên
thủy HoTT và hình khối, nhưng bản thân mã nguồn `.vr` của chúng được
cài đặt trong siêu lý thuyết ZFC chuẩn của Verum.

Các biến thể chuẩn tắc không phải ZFC (`Hott`, `Cubical`, `Cic`, `Mltt`,
`Eff`) được dành riêng cho các cog mà ngữ nghĩa `.vr` của chính chúng
đòi hỏi các tiên đề của nền tảng đó để đảm bảo tính đúng đắn. Trong
`verum_kernel::arch_anti_pattern`, việc khẳng định một nền tảng mâu thuẫn
với các tiên đề được trích dẫn tương ứng với
[`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023)
(hiện được kiểm nghiệm trong các kiểm thử/probe của nhân;
`foundation_forgeries` chưa được điền bởi `phase_ats_v` hay
`verum audit --arch-corpus`).

## 3. Bảng tương thích nền tảng {#3-foundation-compatibility-table}

`foundation_directly_subsumed_by(src, target)` (phản chiếu
`verum_kernel::arch::Foundation::directly_subsumed_by`) chỉ công nhận
tính đồng nhất cùng hai phép bao hàm chuẩn tắc bất đối xứng mà không cần
cầu nối tường minh:

| `src` | `target` | Cơ sở |
|-------|----------|-------|
| `F` | `F` (mọi `F` chuẩn tắc) | Đồng nhất (phản xạ) |
| `Mltt` | `Cic` | CIC bao hàm Lý thuyết kiểu Martin-Löf (MLTT + các họ quy nạp) |
| `Hott` | `Cubical` | Lý thuyết kiểu hình khối bao hàm Book HoTT |

`foundation_directly_subsumed_by` có chủ đích là **bất đối xứng**:
`foundation_directly_subsumed_by(Cic, Mltt)` là `false`, và
`foundation_directly_subsumed_by(Cubical, Hott)` là `false` (được ghim
bởi `foundation_canonical_inclusions_hold()` trong `core.architecture.types`).

Khi kết hợp hai cog `A` và `B`, `check_foundation_drift`
(`AP-005`), `compose(A, B)` và `CorpusInvariant.FoundationConsistency`
chấp nhận cặp này nếu và chỉ nếu `A.foundation == B.foundation` hoặc
phép bao hàm trực tiếp đúng theo một trong hai chiều (`Mltt ↔ Cic`,
`Hott ↔ Cubical`). Mọi cặp xuyên hệ hình — như `ZfcTwoInacc ↔ Hott`,
`ZfcTwoInacc ↔ Cic`, `ZfcTwoInacc ↔ Mltt`, hoặc bất kỳ cặp nào liên
quan đến `CustomFoundation` — đều đòi hỏi một cầu nối hàm tử tường minh.

## 4. Cầu nối giữa các nền tảng — `@framework(bridge_corpus, ...)` và `@arch_corpus` {#4-bridging-foundations-framework-bridgecorpus-and-archcorpus}

Khi hai cog thuộc các nền tảng không tương thích cần kết hợp với nhau,
ATS-V ghi chép đường nối liên nền tảng thông qua hai bề mặt thuộc tính:

1. **Dấu trích dẫn trên tiên đề hoặc định lý làm cầu nối** thông qua
   `@framework(bridge_corpus, "...")`:

```verum
@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model of UF (Hott → ZfcTwoInacc)")
public axiom lift_hott_to_zfc() -> Bool;
```

2. **Khai báo cầu nối ở cấp kho** thông qua
   `@arch_corpus(foundation_bridges: [...])` (được phân tích cú pháp bởi
   `verum_kernel::arch_parse::parse_arch_corpus`, vốn hiện chưa có bên gọi
   từ trình biên dịch/CLI bên ngoài các kiểm thử đơn vị của nhân):

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.research.eq_proofs", "hott_to_zfc_simplicial_bridge"),
    ],
)
module my_app.root;
```

Lưu ý về nối dây bộ kiểm tra hiện tại:

- `@framework(bridge_corpus, "...")` xuất hiện trong
  `verum audit --framework-axioms` và
  `verum audit --foundation-profiles` như một phần của ranh giới tin
  cậy có thể đọc bằng máy của dự án, làm cho định lý diễn giải trở nên
  tường minh đối với các kiểm toán viên.
- Hiện tại cả `check_foundation_drift` (`AP-005`) lẫn
  `check_foundation_consistency` (`CorpusInvariant.FoundationConsistency`)
  đều không triệt tiêu các cặp nền tảng không tương thích dựa trên
  `foundation_bridges` hoặc `@framework(bridge_corpus, ...)`; việc triệt
  tiêu tự động có nhận biết cầu nối chưa được nối dây vào trình biên dịch
  hay CLI.

## 5. Tại sao nền tảng lại quan trọng — hệ quả về tính đúng đắn {#5-why-foundations-matter-soundness-consequences}

Hai lý do khiến ATS-V theo dõi các nền tảng một cách tường minh thay vì
cho phép kết hợp liên nền tảng tùy ý:

### 5.1 Các nền tảng khác nhau có các tiên đề không tương thích {#5-1-different-foundations-have-incompatible-axioms}

Tiên đề đơn trị (univalence) của Voevodsky đúng trong `Hott` và `Cubical`
nhưng không tương thích với UIP (tính duy nhất của chứng minh đồng nhất)
trong các bối cảnh `MlttUip` / `Cic` cổ điển. Kết hợp một cog phụ thuộc
vào tính đơn trị với một cog phụ thuộc vào UIP mà không cô lập hoặc có
cầu nối tường minh sẽ dẫn đến mâu thuẫn.

Thành phần nguyên thủy Foundation ngăn chặn việc kết hợp xuyên hệ hình
âm thầm, bắt các cạnh trực tiếp thông qua
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) và các
chuỗi nhiều bước (`depth ≥ 2`) thông qua
[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019).

### 5.2 Các nền tảng khác nhau có các hệ phân cấp vũ trụ khác nhau {#5-2-different-foundations-have-different-universe-hierarchies}

`ZfcTwoInacc` mô hình hóa các vũ trụ thông qua hai bản số không thể đạt
tới mạnh (`κ₁ < κ₂`), trong khi `Cic`, `Mltt` và `Hott` mang các kỷ luật
tính tích lũy (cumulativity) và đa hình vũ trụ riêng biệt. Trộn lẫn các
giả định về vũ trụ giữa các nền tảng mà không có phép diễn giải tường
minh sẽ tạo ra suy luận cấp vũ trụ không đúng đắn.

## 6. Kiểm toán nền tảng và trích dẫn khung lý thuyết {#6-auditing-foundations-and-framework-citations}

Bốn cờ `verum audit` kiểm tra bề mặt nền tảng của một dự án:

- **`verum audit --framework-axioms`** — liệt kê mọi dấu
  `@framework(name, "citation")` gắn với các khai báo `axiom`, `theorem`,
  `lemma` và `corollary`, được nhóm theo tên khung lý thuyết:

```text
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).

  Found 4 marker(s) across 2 framework(s):

  ▸ bridge_corpus (1 marker)
    · axiom lift_hott_to_zfc  —  Voevodsky 2014 — simplicial set model of UF  (src/bridges/hott_to_zfc.vr)

  ▸ lurie_htt (3 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7  (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9  (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2    (src/category.vr)
```

- **`verum audit --foundation-profiles`** — phân loại mọi trích dẫn
  `@framework(...)` vào nền tảng logic cơ sở tương ứng
  (`FoundationProfile` trong `verum_kernel::foundation_profile`), in ra
  số lượng theo từng nền tảng và các tên khung lý thuyết chưa phân giải,
  gắn cờ các cặp không tương thích (như UIP ⊥ tính đơn trị), và ghi ra
  `target/audit-reports/foundation-profiles.json`.
- **`verum audit --framework-conflicts`** — kiểm tra các tên khung lý
  thuyết riêng biệt được trích dẫn đối chiếu với ma trận không tương
  thích đã biết và thoát với mã khác 0 khi có xung đột.
- **`verum audit --arch-corpus`** — báo cáo thẻ
  `@arch_module(foundation: ...)` đã khai báo của mọi cog được chú thích
  cùng với các vi phạm `AP-005` / `AP-019` liên cog trong
  `target/audit-reports/arch-corpus.json`.

## 7. Nền tảng tùy chỉnh {#7-custom-foundations}

Các dự án cần một nền tảng nằm ngoài sáu hồ sơ chuẩn tắc có thể dựng
`Foundation.CustomFoundation(name, framework_corpus)` ở phía Verum (phản
chiếu `verum_kernel::arch::Foundation::Custom { name, framework_corpus }`):

```verum
mount core.architecture.types.{Foundation, foundation_tag};

public fn lambda_pi_foundation() -> Foundation {
    Foundation.CustomFoundation(
        "lambda_pi_modulo",
        "Cousineau-Dowek 2007 — lambda-Pi calculus modulo",
    )
}
```

Các nền tảng tùy chỉnh:

- Mang cả `name` dễ đọc cho con người lẫn trích dẫn `framework_corpus`
  và hiển thị thẻ `"custom"` thông qua `foundation_tag`.
- Là **mờ (opaque)** đối với `foundation_directly_subsumed_by` — mọi
  kết hợp với một nền tảng khác đều đòi hỏi một cầu nối tường minh.
- Kích hoạt [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  khi ghép đôi với `Lifecycle.Theorem(...)` mà không có trường
  `declarations.anchoring` tường minh (vì các nền tảng tùy chỉnh nằm
  ngoài sáu hồ sơ thuộc miền CHL).

**Giới hạn của trình phân tích cú pháp:** `verum_kernel::arch_parse::parse_foundation`
chỉ chấp nhận sáu biến thể đơn vị chuẩn tắc (`ZfcTwoInacc`, `Hott`,
`Cubical`, `Cic`, `Mltt`, `Eff`) trong `@arch_module(foundation: ...)`.
Các cog hoạt động dưới nền tảng tùy chỉnh trích dẫn kho bên ngoài của
chúng thông qua `@framework(<corpus>, "<citation>")` song song với giá
trị `Foundation.CustomFoundation(...)` ở mức lập trình.

## 8. Phản mẫu nền tảng {#8-foundation-anti-patterns}

Bốn phản mẫu thực thi kỷ luật nền tảng trên các khai báo, phần thân và
đồ thị liên cog:

| Phản mẫu | Phạm vi | Điều kiện kích hoạt |
|----------|---------|---------------------|
| [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) | Kết hợp trực tiếp | Kết hợp hai cog có nền tảng không bằng nhau và cũng không được bao hàm trực tiếp (`Mltt → Cic`, `Hott → Cubical`) mà không có cầu nối |
| [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019) | Nhiều bước (`depth ≥ 2`) | Chuỗi `composes_with` bắc cầu chạm tới một nền tảng không tương thích mà không có cầu nối |
| [`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023) | Khai báo ↔ trích dẫn | `Shape.foundation` đã khai báo mâu thuẫn với các tiên đề khung lý thuyết được trích dẫn (vị từ ở nhân được kiểm nghiệm bởi các kiểm thử/probe; `foundation_forgeries` chưa được nối dây trong trình biên dịch/CLI) |
| [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026) | Khai báo ↔ phần thân | Phần thân trích dẫn các cấu trúc từ một nền tảng ngoại lai không được bao hàm trực tiếp bởi `Shape.foundation` |

Ngoài ra, [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
yêu cầu bất kỳ cog `[T]` `Theorem` nào nằm ngoài sáu nền tảng thuộc miền
CHL phải khai báo `declarations.anchoring` một cách tường minh.

## 9. Ví dụ minh họa — dự án đa nền tảng {#9-worked-example-multi-foundation-project}

Một dự án kết hợp giữa một cog sản xuất dựa trên ZFC, một cog nghiên
cứu dựa trên HoTT và một cầu nối kho tường minh:

```verum
// Production cog — ZFC-grounded
@arch_module(
    lifecycle:  Lifecycle.Definition,
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.production.payment;

// Research cog — HoTT-grounded
@arch_module(
    lifecycle:  Lifecycle.Conditional(["univalence axiom admitted"]),
    foundation: Foundation.Hott,
)
module my_app.research.eq_proofs;

// Bridge cog — explicit framework citation
@arch_module(
    lifecycle:  Lifecycle.Postulate("Voevodsky 2014 · simplicial set model"),
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.bridges.hott_to_zfc;

@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model (Hott → ZfcTwoInacc)")
public axiom interpret_hott_in_zfc() -> Bool;
```

`verum audit --arch-corpus` liệt kê nền tảng đã khai báo của từng cog
(gắn cờ các đối tác liên nền tảng chưa bắc cầu qua `AP-005` / `AP-019`),
trong khi `verum audit --framework-axioms` và
`verum audit --foundation-profiles` hiển thị trích dẫn
`@framework(bridge_corpus, ...)` chịu tải. (`@arch_corpus(foundation_bridges: ...)`
được phân tích cú pháp bởi `verum_kernel::arch_parse::parse_arch_corpus`
trong các kiểm thử của nhân và chưa được nối dây để triệt tiêu `AP-005`
trong CLI.)

## 10. Tham chiếu chéo {#10-cross-references}

- [Thành phần nguyên thủy Lifecycle](./lifecycle.md) — hệ phân loại 7 ký
  hiệu CVE kết hợp song hành cùng Foundation.
- [Thành phần nguyên thủy Stratum](./stratum.md) — phân tầng khả năng
  chấp nhận về mặt logic đi kèm với Foundation.
- [Shape](./shape.md) — vật mang tổng hợp.
- [Phản mẫu AP-005 FoundationDrift](../anti-patterns/classical.md#ap-005).
- [Phản mẫu AP-019 FoundationDowngrade](../anti-patterns/articulation.md#ap-019).
- [Phản mẫu AP-023 FoundationForgery](../anti-patterns/articulation.md#ap-023).
- [Phản mẫu AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026).
- [Kiểm chứng → tiên đề khung lý thuyết](../../verification/framework-axioms.md)
  — cơ chế trích dẫn và kiểm kê `@framework(...)`.
- [Kiểm chứng → tháp phản chiếu](../../verification/reflection-tower.md)
  — hệ phân cấp siêu lý thuyết mà Foundation tham gia vào.
