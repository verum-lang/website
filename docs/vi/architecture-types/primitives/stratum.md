---
sidebar_position: 8
title: "Stratum — phân tầng khả chấp logic"
description: "Nguyên thủy MsfsStratum: hồ sơ khả chấp logic của một cog (LFnd / LCls / LClsTop / LAbs — kiến thiết / cổ điển / cổ điển+phản xạ / tuyệt đối). LAbs bất khả chấp vô điều kiện theo AFN-T α (AP-011)."
slug: "/vi/docs/architecture-types/primitives/stratum"
locale: "vi"
canonicalId: "architecture-types/primitives/stratum"
canonicalSha256: "32ffea82b3b72ca3"
---

# Stratum — phân tầng khả chấp logic {#stratum-logical-admissibility-stratum}

**Stratum** (phân tầng) trong ATS-V là **hồ sơ khả chấp logic** của một
cog: nội dung của nó được phép sử dụng những nguyên lý suy luận nào và
nó tổ hợp ra sao trên dàn phân tầng. Nguyên thủy Stratum trả lời câu hỏi
*"cog này mang bao nhiêu cam kết logic?"*

:::info{title="Mượn tên gọi — không phải phân tầng MSFS của 𝔐"}
Các tên biến thể `LFnd` / `LCls` / `LClsTop` / `LAbs` được mượn từ
MSFS ([Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)),
nhưng Stratum của ATS-V đo lường một **thứ khác**. Trong bản thân MSFS,
các phân tầng phân loại các đối tượng của không gian mô-đun `𝔐` **theo
vai trò** — `L_Fnd` = các nền tảng giàu (R1)–(R5), `L_Cls` = *các bộ
phân loại* (M1)–(M5) (siêu khung như ∞-cosmoi hay Univalent Foundations,
không phải "các hệ thống cổ điển"), `L_Cls^⊤` = các bộ phân loại cực đại
— trong khi phân tầng của ATS-V xếp hạng *cam kết suy luận* của một cog:
kiến thiết → cổ điển → cổ điển + phản xạ → tuyệt đối. Hai thang bậc chỉ
chạm nhau ở đỉnh: `LAbs` bất khả chấp tại đây *bởi vì* AFN-T chứng minh
`L_Abs = ∅` tại đó. Để xem tọa độ MSFS trung thực theo bài báo của một
định lý, hãy xem [Tọa độ MSFS](../../verification/msfs-coord.md).
:::

```verum
public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;
```

Bốn phân tầng, theo thứ tự tăng dần của cam kết logic:

| Phân tầng | Thẻ (`stratum_tag`) | Cách đọc | Tính khả chấp (`stratum_is_admissible`) |
|-----------|---------------------|----------|-----------------------------------------|
| **`LFnd`** | `"l_fnd"` | Tầng nền tảng — nội dung cơ sở kiến thiết | `true` (mặc định) |
| **`LCls`** | `"l_cls"` | Tầng cổ điển — các nguyên lý suy luận cổ điển | `true` |
| **`LClsTop`** | `"l_cls_top"` | Tầng cổ điển-đỉnh — suy luận cổ điển kèm phản xạ bậc đỉnh | `true` |
| **`LAbs`** | `"l_abs"` | Tầng tuyệt đối — lượng hóa tuyệt đối / phản xạ | `false` — **bất khả chấp vô điều kiện** theo AFN-T α (MSFS Theorem 5.1) |

## 1. Vì sao cần phân tầng? {#1-why-a-stratification}

Kỷ luật MSFS giải quyết một vấn đề căn bản trong các nền tảng hình thức:
khi bạn leo lên theo sức mạnh lý thuyết chứng minh, bạn thu được các
nguyên lý suy luận mạnh hơn nhưng đồng thời cũng mang theo những cam kết
siêu lý thuyết nặng nề hơn. Phân tầng tường minh giữ cho các nội dung
mạnh *có thể định địa chỉ được* trong khi ngăn một khẳng định không đủ
điều kiện chạm tới ranh giới tuyệt đối bất khả thi.

`MsfsStratum` của Verum đưa sự phân tầng này thành khái niệm hạng nhất.
Phân tầng của một cog được khai báo trong `@arch_module(stratum: ...)` và
được thực thi bởi
[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
cùng bất biến toàn kho [`NoLAbsClaim`](./corpus.md#2-3-nolabsclaim).

## 2. Chi tiết bốn phân tầng {#2-the-four-strata-in-detail}

### 2.1 `LFnd` — nền tảng {#2-1-lfnd-foundational}

Mức cơ sở. Nội dung tại đây:

- Sử dụng suy luận kiến thiết không có các tiên đề cổ điển (LEM, AC).
- Khả chấp dưới mọi hồ sơ `Foundation`.

Đây là phân tầng mặc định trong `shape_default_for_unannotated()`. Phần
lớn các cog ứng dụng và thư viện chuẩn đều ở mức `LFnd`.

### 2.2 `LCls` — cổ điển {#2-2-lcls-classical}

Mức cổ điển. Nội dung tại đây:

- Có thể sử dụng các nguyên lý cổ điển (như LEM hoặc AC).
- Kết hợp tự nhiên với các nền tảng cổ điển (`ZfcTwoInacc`, `Cic`).
- Dưới các nền tảng thuần túy kiến thiết (`Hott`, `Cubical`), các giả
  định cổ điển cần được cô lập thành điều kiện tường minh hoặc cầu nối.

### 2.3 `LClsTop` — cổ điển với phản xạ bậc đỉnh {#2-3-lclstop-classical-with-top-level-reflection}

Mức cổ điển-đỉnh bổ sung phản xạ bậc đỉnh — suy luận trên các nguyên lý
phản xạ ở đỉnh thang khả chấp:

- Kết hợp các nguyên lý cổ điển với việc giải tỏa nghĩa vụ theo tháp
  phản xạ (xem [tháp phản xạ](../../verification/reflection-tower.md)).
- Là phân tầng khả chấp cao nhất trong ATS-V
  (`stratum_is_admissible(LClsTop) == true`).

### 2.4 `LAbs` — tuyệt đối {#2-4-labs-absolute}

Mức tuyệt đối đại diện cho lượng hóa tuyệt đối không ràng buộc, điều mà
AFN-T α (MSFS Theorem 5.1) chứng minh là rỗng một cách đồng nhất
(`L_Abs = ∅`):

- `stratum_is_admissible(MsfsStratum.LAbs)` trả về `false` vô điều kiện
  (được ghim bởi `stratum_l_abs_unique_inadmissible()` trong
  `core.architecture.types` và `msfs_stratum_l_abs_is_inadmissible` trong
  `verum_kernel::arch`).
- Khai báo `stratum: MsfsStratum.LAbs` thất bại vô điều kiện với
  [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
  ở mức độ nghiêm trọng `Error` và bất biến toàn kho
  [`CorpusInvariant.NoLAbsClaim`](./corpus.md#2-3-nolabsclaim).

Biến thể này tồn tại trong `MsfsStratum` chính xác là để một nỗ lực đòi
hỏi ranh giới tuyệt đối có thể biểu diễn được, phân tích cú pháp được và
bị trình kiểm tra bác bỏ một cách tất định thay vì bị bỏ qua âm thầm.

## 3. Kiểm tra tính khả chấp của phân tầng {#3-the-stratum-admissibility-check}

[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
(`verum_kernel::arch_anti_pattern::check_stratum_admissible`) kích hoạt ở
mức độ nghiêm trọng `Error` bất cứ khi nào một cog khai báo
`stratum: MsfsStratum.LAbs`:

```verum
// ERROR: triggers ATS-V-AP-011 AbsoluteBoundaryAttempt (stratum = l_abs)
@arch_module(stratum: MsfsStratum.LAbs)
module my_app.invalid_absolute;
```

Tóm tắt chẩn đoán:

```text
error: [ATS-V ATS-V-AP-011] AbsoluteBoundaryAttempt (in `my_app.invalid_absolute`): Inadmissible MSFS stratum: l_abs
note: MSFS Theorem 5.1 (AFN-T α) proves L_Abs is empty. No cog can legitimately declare stratum = LAbs.
note: Suggested fix: Choose stratum from {LFnd, LCls, LClsTop}.
```

Cách khắc phục luôn là chọn một phân tầng khả chấp trong tập
`{MsfsStratum.LFnd, MsfsStratum.LCls, MsfsStratum.LClsTop}` khớp với kỷ
luật suy luận thực tế của cog.

## 4. Vì sao `LAbs` không có ngoại lệ ghi đè — hàm trợ giúp và tổ hợp {#4-why-labs-has-no-override-helpers-and-composition}

Khác với các lời gọi xuyên tầng (`@bridge_tier`) hay các mối nối xuyên
nền tảng (`@framework(bridge_corpus, ...)`), `MsfsStratum.LAbs` **không**
cho phép bất kỳ thuộc tính ghi đè hay lối thoát chứng chỉ nào: AFN-T α
chứng minh phân tầng này rỗng, do đó cả kiểm tra đơn cog (`AP-011`) lẫn
kiểm tra toàn kho (`CorpusInvariant.NoLAbsClaim`) đều bác bỏ nó vô
điều kiện.

Qua phép tổ hợp từng cặp `compose(A, B)` trong
`verum_kernel::arch_composition`:

- Nếu `A.stratum` hoặc `B.stratum` là `LAbs`, phép tổ hợp bị từ chối với
  `AP-011 AbsoluteBoundaryAttempt`.
- Ngược lại, shape sau tổ hợp lấy **cận dưới lớn nhất** (`min`) trên
  chuỗi khả chấp `LFnd < LCls < LClsTop`: chẳng hạn, tổ hợp một cog
  `LFnd` với một cog `LCls` sẽ cho ra `LFnd`.

Các hàm trợ giúp thuần dữ liệu trong `core.architecture.types` (được
phản chiếu trên `verum_kernel::arch::MsfsStratum`):

- `stratum_tag(s: MsfsStratum) -> Text` — `"l_fnd"`, `"l_cls"`,
  `"l_cls_top"`, `"l_abs"`.
- `stratum_is_admissible(s: MsfsStratum) -> Bool` — `false` cho `LAbs`,
  `true` cho `LFnd`, `LCls`, `LClsTop`.
- `stratum_l_abs_unique_inadmissible() -> Bool` — điểm ghim tính đúng đắn
  khẳng định `LAbs` là biến thể bất khả chấp duy nhất.

## 5. Các cuộc kiểm toán tọa độ MSFS và căn chỉnh nền tảng {#5-the-msfs-coordinate-and-foundation-alignment-audits}

Khai báo `(Foundation, MsfsStratum)` theo từng cog của ATS-V hoạt động
song hành với bộ máy tọa độ MSFS cấp định lý của Verum:

- **`verum audit --arch-corpus`** duyệt mọi cog có chú thích, báo cáo
  các thẻ `foundation` và `stratum` của từng cog, và chạy các kiểm tra
  phản mẫu đã được kết nối ở cấp kho — bao gồm
  [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
  (`LAbs` bất khả chấp) và
  [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) /
  [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)
  (không khớp nền tảng xuyên cog). Kiểm tra đối chiếu nền tảng giữa
  phần thân và khai báo
  [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026)
  chạy trong `phase_ats_v` của trình biên dịch (lưu ý rằng
  `verum audit --arch-corpus` để trống `foreign_foundation_constructs`).
- **`verum audit --coord`**, **`--coord-consistency`**, và
  **`--no-coord`** tính toán và xác thực tọa độ MSFS cấp định lý
  `(Framework, ν, τ)` trên các hạng tử chứng minh (xem
  [Tọa độ MSFS](../../verification/msfs-coord.md)).

Kỷ luật ghép cặp `(Foundation, Stratum)` được khuyến nghị:

| Foundation | Stratum | Lifecycle điển hình |
|------------|---------|---------------------|
| `ZfcTwoInacc` | `LFnd` | Mọi trạng thái khả chấp (`Definition`, `Conditional`, `Postulate`, `Theorem` kèm bao đóng CVE) |
| `ZfcTwoInacc` | `LCls` | `Definition` / `Conditional` / `Theorem` với các giả định cổ điển tường minh |
| `ZfcTwoInacc` | `LClsTop` | `Postulate` / `Conditional` dưới cơ chế giải tỏa tháp phản xạ |
| `Hott` / `Cubical` | `LFnd` | Nội dung đơn trị / lập phương kiến thiết |
| Bất kỳ | `LAbs` | **Bị cấm** (`AP-011` và `CorpusInvariant.NoLAbsClaim`) |

## 6. Stratum và phản mẫu trộn thanh ghi {#6-stratum-and-the-register-mixing-pattern}

Stratum (`MsfsStratum`) và
[`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006) là hai
kiểm tra tách biệt, bổ sung cho nhau:

- **`MsfsStratum`** xếp hạng *cam kết suy luận logic* của một cog
  (`LFnd` / `LCls` / `LClsTop` / `LAbs` bị cấm), được thực thi bởi
  `AP-011` và `CorpusInvariant.NoLAbsClaim`.
- **`AP-006 RegisterMixing`** thực thi lệnh cấm thanh ghi phản triết học
  CVE L6 (`verum_kernel::arch_anti_pattern::check_register_mixing`): các
  định lý hình thức không được trích dẫn các thanh ghi nhận thức bị cấm
  (`ForbiddenRegisterKind`: `AuthoritativeAppeal`, `Phenomenological`,
  `Traditional`, `Interpretive`, `OntologicalDeclaration`) làm căn cứ
  chịu tải, bất kể cog đang chiếm giữ phân tầng khả chấp nào.

Ngay cả ở mức `LCls` hay `LClsTop`, các căn cứ chịu tải vẫn phải mang
tính cấu trúc, được nhân chứng minh giải tỏa nghĩa vụ hoặc được trích
dẫn hình thức qua `@framework(...)`.

## 7. Hành vi phân tầng mặc định {#7-default-stratum-behaviour}

Các cog không có trường `stratum:` tường minh mặc định nhận
`MsfsStratum.LFnd` thông qua `shape_default_for_unannotated()`. Đây là
mức khả chấp bảo thủ nhất — các cog mặc định giữ tính kiến thiết và chỉ
chủ động chọn lên `LCls` hoặc `LClsTop` một cách tường minh khi cần
thiết.

## 8. Ví dụ minh họa — dự án đa phân tầng {#8-worked-example-multi-stratum-project}

```verum
// Phân tầng LFnd: mã sản xuất, cơ sở kiến thiết
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.production.payment;

// Phân tầng LCls: nội dung cổ điển dùng trong các định lý cổ điển
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Conditional(["LEM admitted at this stratum"]),
)
module my_app.classical.continuum_proof;

// Phân tầng LClsTop: cổ điển kèm phản xạ bậc đỉnh
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LClsTop,
    lifecycle:  Lifecycle.Postulate("Pohlers 2009 · iterated reflection"),
)
module my_app.advanced.reflection_proofs;
```

Cuộc kiểm toán toàn kho duyệt qua mọi cog có chú thích và in ra nền
tảng, phân tầng, các mount và số lượng vi phạm của nó:

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum    Mounts   Violations
  ────────────────────────────────────────  ──────────────  ─────────  ───────  ──────────
  my_app.production.payment                 zfc_two_inacc   l_fnd      0        0
  my_app.classical.continuum_proof          zfc_two_inacc   l_cls      0        0
  my_app.advanced.reflection_proofs         zfc_two_inacc   l_cls_top  0        0
```

Mỗi cog một dòng, với cột `Stratum` hiển thị thẻ chuẩn tắc (`l_fnd`,
`l_cls`, `l_cls_top`). Truyền `--format json` để kiểm tra hoặc tổng hợp
trường `stratum` bằng chương trình từ
`target/audit-reports/arch-corpus.json`.

Giữ phần lớn các cog ở `LFnd` là trạng thái cơ sở lành mạnh; việc leo
lên `LCls` hoặc `LClsTop` cần được thực hiện có chủ đích và tường minh.

## 9. Tham chiếu chéo {#9-cross-references}

- [Nguyên thủy Foundation](./foundation.md) — hồ sơ siêu lý thuyết đi
  cặp với Stratum.
- [Nguyên thủy Lifecycle](./lifecycle.md) — phân loại 7 ký hiệu CVE.
- [Nguyên thủy Composition](./composition.md) — ngữ nghĩa cận dưới lớn
  nhất trên `LFnd < LCls < LClsTop`.
- [Nguyên thủy Corpus](./corpus.md) — `CorpusInvariant.NoLAbsClaim`.
- [Phản mẫu AP-006 RegisterMixing](../anti-patterns/classical.md#ap-006) —
  các trích dẫn thanh ghi nhận thức bị cấm CVE L6.
- [Phản mẫu AP-011 AbsoluteBoundaryAttempt](../anti-patterns/articulation.md#ap-011) —
  kiểm tra tính khả chấp phân tầng chuẩn tắc (`stratum ≠ LAbs`).
- [Phản mẫu AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026) —
  căn chỉnh nền tảng giữa phần thân và khai báo.
- [Verification → Tọa độ MSFS](../../verification/msfs-coord.md)
  — bộ máy tọa độ MSFS `(Framework, ν, τ)` cấp định lý.
- [Verification → Tháp phản xạ](../../verification/reflection-tower.md)
  — các chẩn đoán tháp phản xạ.
