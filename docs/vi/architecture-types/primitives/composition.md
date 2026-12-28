---
sidebar_position: 4
title: "Tổ hợp — đại số tổ hợp cog"
description: "Nguyên thủy Composition (Tổ hợp): cách các cog tổ hợp với nhau, các định luật bảo toàn, và kỷ luật của composes_with."
slug: "/vi/docs/architecture-types/primitives/composition"
locale: "vi"
canonicalId: "architecture-types/primitives/composition"
canonicalSha256: "f08de1201b04dbe2"
---

# Tổ hợp — đại số tổ hợp cog {#composition-cog-composition-algebra}

Một **tổ hợp** (composition) trong ATS-V là quan hệ có kiểu giữa hai cog,
trong đó một cog tổ hợp với (gắn kết / trích dẫn) cog kia. Trên bề mặt
khai báo `ModuleShape`, Tổ hợp xuất hiện dưới dạng một trường danh sách duy
nhất:

```verum
composes_with: List<Text>,    // tên các cog ngang hàng mà cog này tổ hợp cùng
```

Đằng sau trường đó là một **đại số tổ hợp** có kiểu `A ⊗ B` được cài đặt
trong `verum_kernel::arch_composition` và phản chiếu trong
`core.architecture.composition`: những cog nào được phép tổ hợp hợp lệ với
nhau, quyền năng và siêu dữ liệu kết hợp thế nào qua ranh giới, và đồ thị
thu được phải thỏa mãn những bất biến nào.

## 1. Trường composes_with {#1-the-composeswith-field}

Mỗi cog khai báo các cog ngang hàng mà nó tổ hợp cùng thông qua
`@arch_module(composes_with: [...])`:

```verum
@arch_module(
    composes_with: ["my_app.crypto", "my_app.config"],
)
module my_app.payment.checkout;
```

Có hai chế độ chi phối `composes_with`:

- **`composes_with: ["a", "b", "c"]`** — danh sách ngang hàng tường minh.
  Pha ATS-V và các bộ kiểm tra liên cog phân giải `"a"`, `"b"`, và `"c"`
  trong sổ đăng ký hình dạng của phiên làm việc để kiểm tra tính tương
  thích nền tảng trực tiếp và bắc cầu (`AP-005` / `AP-019`), thứ tự vòng
  đời (`AP-009` / `AP-024`), tính tương thích tầng (`AP-004`), và trích dẫn
  đã rút lại (`AP-033`). Tính phi chu trình (`AP-003` /
  `CorpusInvariant.NoCircularDependencies`) nằm trong
  `verum_kernel::arch_anti_pattern` và `verum_kernel::arch_corpus` (chưa
  được nối dây vào `phase_ats_v` từ `composes_with`).
- **`composes_with: []` (hoặc bị bỏ trống)** — không khai báo đối tác tổ
  hợp đầu ra (`shape_default_for_unannotated()` khởi tạo `composes_with`
  thành `[]`). Ở cấp độ kiểm toán kho ngữ liệu, `verum audit --arch-corpus`
  xây dựng `composes_graph` cho `AP-003` từ các cạnh `mount` đã phân giải
  trên khắp các tệp `.vr` (thay vì từ các khai báo `composes_with`, và
  không gọi `verify_corpus`).

## 2. Đồ thị tổ hợp {#2-the-composition-graph}

Trên toàn bộ dự án, các khai báo `composes_with` điều khiển các phép kiểm
tra ngang hàng, trong khi `verum audit --arch-corpus` xây dựng đồ thị chu
trình `AP-003` từ các cạnh `mount` đã phân giải trên khắp các tệp `.vr`.
Cùng nhau, chúng mô hình hóa đồ thị phụ thuộc có hướng: một cạnh từ cog `A`
đến cog `B` ghi nhận rằng `A` phụ thuộc vào hoặc tổ hợp với `B`.

Đồ thị này là *khung xương kiến trúc* của dự án. Ba tính chất đóng vai trò
then chốt:

1. **Tính phi chu trình.** Đồ thị phải là một DAG (đồ thị có hướng không
   chu trình). Một cog tham gia vào chu trình sẽ kích hoạt
   [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003), và
   phép kiểm tra cấp kho ngữ liệu
   [`CorpusInvariant.NoCircularDependencies`](./corpus.md#2-1-nocirculardependencies)
   bắt các chu trình nhiều bước trên toàn bộ đồ thị.
2. **Kỷ luật chuyển giao quyền năng.** Trong tổ hợp từng cặp `A ⊗ B`, mọi
   quyền năng trong `B.requires` phải được thỏa mãn bởi `A.exposes`
   (`B.requires ⊆ A.exposes`); bất kỳ quyền năng thiếu hụt nào đều kích
   hoạt [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018).
   Xem [Nguyên thủy Quyền năng](./capability.md#3-capability-conservation-across-composition).
3. **Tính đóng dưới thứ tự vòng đời.** Nếu `A` trích dẫn `B` và `Lifecycle`
   của `A` có hạng `R`, thì `Lifecycle` của `B` phải có hạng `≥ R` (trực
   tiếp: `AP-009`; bắc cầu: `AP-024`). Xem
   [Nguyên thủy Vòng đời](./lifecycle.md#3-lifecycle-ordering-and-citation-discipline).

Các phép kiểm tra này tạo nên kỷ luật cấu trúc của *đại số tổ hợp*.

## 3. Bốn bước chuyển tổ hợp chuẩn {#3-the-four-canonical-composition-moves}

[Bộ phân tích phép liên hợp](../adjunctions.md) (`core.architecture.adjunction`,
phản chiếu `verum_kernel::arch_adjunction`) phân loại các tái cấu trúc kiến
trúc thành bốn cặp liên hợp chuẩn `F ⊣ G` (cộng thêm
`CustomAdjunction(Text)`):

| Cặp liên hợp (`CanonicalAdjunction`) | Xuôi (`F`) / Ngược (`G`) | Bộ nhận diện sai biệt hình dạng |
|--------------------------------------|--------------------------|--------------------------------|
| **`InlineExtract`** | `Inline ⊣ Extract` | Bậc tổ hợp giảm / tăng |
| **`SpecialiseGeneralise`** | `Specialise ⊣ Generalise` | Nền tảng và lớp địa tầng giữ ổn định khi chuyên biệt hóa / tổng quát hóa |
| **`DecomposeCompose`** | `Decompose ⊣ Compose` | `composes_with` tăng / giảm khi một cog tách ra hoặc gộp lại dọc theo một đường nối |
| **`StrengthenWeaken`** | `Strengthen ⊣ Weaken` | `preserves` tăng / giảm |

Mỗi bước chuyển mang một bản kê độ bao phủ bảo toàn/lợi ích được kiểm
chứng bởi `analyze_refactoring` và được ghi chép trong
[phép liên hợp](../adjunctions.md).

## 4. Luồng quyền năng liên cog {#4-cross-cog-capability-flow}

Khi `compose(A, B)` (`A ⊗ B`) định giá hai hình dạng trong
`verum_kernel::arch_composition`, nó cưỡng chế việc chuyển giao quyền năng
và tính toán các trường `ModuleShape` sau tổ hợp một cách tất định:

```text
   A phơi bày: [Cap1, Cap2]         A đòi hỏi: [Cap0]
   B phơi bày: [Cap3]               B đòi hỏi: [Cap1]
                        │
                        │ A ⊗ B  (đòi hỏi B.requires ⊆ A.exposes)
                        ▼
   Sau tổ hợp (A ⊗ B):
     exposes  = (A.exposes ∪ B.exposes) \ (B.requires ∩ A.exposes) = [Cap2, Cap3]
     requires = A.requires ∪ (B.requires \ A.exposes)              = [Cap0]
```

Cụ thể, `compose(A, B)` áp dụng các quy tắc hợp nhất sau:

- **`exposes`**: hợp của `A.exposes` và `B.exposes`, trừ đi các quyền năng
  từ `A.exposes` mà `B.requires` đã tiêu thụ (chúng trở thành các chuyển
  giao nội bộ và không còn được phơi bày ra bên ngoài nữa).
- **`requires`**: `A.requires` hợp với bất kỳ `B.requires` nào chưa được
  thỏa mãn bởi `A.exposes` (khi quy tắc 1 thành công, mọi `B.requires` đều
  được `A.exposes` thỏa mãn, nên `requires` bằng `A.requires`).
- **`preserves`**, **`consumes`**, **`composes_with`**: phép hợp giống tập
  hợp của cả hai vế (các mục `preserves` sau hợp nhất vẫn là các khai báo
  và tự bản thân chúng chưa chứng minh tính bảo toàn hành vi).
- **`foundation`**: nền tảng cụ thể hơn theo `directly_subsumed_by`
  (`Mltt ⊑ Cic`, `Hott ⊑ Cubical`).
- **`at_tier`**: giao của các tầng (`compose_tiers`); một tầng cụ thể thu
  hẹp một tập `MultiTier`, và hai tập `MultiTier` lấy giao với nhau.
- **`stratum`**: cận dưới lớn nhất (meet) trên `LFnd < LCls < LClsTop`
  (`LAbs` bị từ chối).
- **`lifecycle`**: vòng đời có hạng thấp hơn (`min(A.rank, B.rank)` — độ
  chín của tổ hợp chỉ bằng thành viên yếu nhất của nó).
- **`cve_closure`**: phép meet trên từng trục (mỗi trục chỉ đóng khi cả
  hai phía cùng đóng; `verifiable_strategy` lấy chiến lược có hạng thấp
  hơn).
- **`strict`**: phép VÀ logic (`A.strict && B.strict`).
- **`capability_fields`**: `CapabilityFieldPresence { requires: false,
  exposes: false }` vì phép tổ hợp dẫn xuất ra các giá trị thay vì viết
  một khai báo mới.

Bất kỳ quyền năng nào trong `B.requires` vắng mặt trong `A.exposes` sẽ làm
`A ⊗ B` bị từ chối với lỗi
[`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018). Ở cấp
độ thân cog và nhiều bước,
[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001) và
[`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
bảo vệ chống lại việc sử dụng chưa khai báo trong thân hàm và leo thang
đặc quyền nhiều bước.

## 5. Định luật kết hợp {#5-the-associativity-law}

Phép tổ hợp kiến trúc được thiết kế để có tính **kết hợp** đối với các bộ
ba tương thích từng cặp:

```text
   (A ⊗ B) ⊗ C   ≡   A ⊗ (B ⊗ C)
```

Việc đặt ngoặc một bộ ba tương thích theo cách khác nhau phải thống nhất về
các trường hình dạng kết quả (`foundation`, `stratum`, `tier`, `strict`,
`lifecycle`). Điều này đặc biệt quan trọng khi các macro hoặc các đường ống
dựng nhiều cog lắp ghép các tổ hợp một cách cơ giới.

Ở phía Verum, `core.architecture.composition` khai báo cầu nối giải tỏa ở
nhân `kernel_arch_composition_associative`; ở phía nhân, các kiểm thử đơn
vị và kiểm thử tính chất trên `verum_kernel::arch_composition` trực tiếp
kiểm nghiệm đại số siêu dữ liệu (các kiểm thử tính chất xác thực hành vi
siêu dữ liệu của đại số thay vì chứng minh sự tinh chỉnh hành vi của các
phần cài đặt được tổ hợp). Một sai hỏng ở đây không phải là một mã `AP-NNN`
riêng trong danh mục 46 mẫu chuẩn (`AP-001`..`AP-046`) — nó làm trượt trực
tiếp bộ kiểm thử tổ hợp của nhân.

## 6. Phần tử đơn vị {#6-the-identity-element}

Hình dạng đơn vị tầm thường là `shape_default_for_unannotated()`
(`verum_kernel::arch::Shape::default_for_unannotated()`):

- `exposes: []`, `requires: []`, `preserves: []`, `consumes: []`,
  `composes_with: []`
- `at_tier: Tier.MultiTier([Tier.Interp, Tier.Aot])`
- `foundation: Foundation.ZfcTwoInacc`
- `stratum: MsfsStratum.LFnd`
- `strict: false`, `declarations: Maybe.None`

Việc tổ hợp hai hình dạng mặc định thành công một cách tầm thường
(`compose(u, u)` trả về `CompositionResult.Composed(...)`), và việc tổ hợp
một cog chưa được chú thích với bất kỳ hình dạng `ZFC/LFnd` tương thích
nào không thêm yêu cầu hay phơi bày quyền năng mới nào.

## 7. Tổ hợp gói cog và tổ hợp cây mã nguồn {#7-cog-package-composition-vs-source-tree-composition}

Trường `composes_with` dựa trên *tên cog*, không dựa trên đường dẫn tệp.
Cùng các quy tắc tổ hợp được áp dụng bất kể cog được tổ hợp nằm ở đâu:

- Trong cùng cây mã nguồn (cog cục bộ).
- Trong một phụ thuộc của không gian làm việc (cog anh em).
- Trong một gói cog tải về từ kho lưu trữ gói (cog từ xa).

Bộ kiểm tra kiến trúc duyệt đồ thị tên cog bất chấp bố cục tệp vật lý,
giữ cho các khai báo tổ hợp bất biến khi di chuyển tệp hoặc kho lưu trữ.

## 8. Kỷ luật tổ hợp bắc cầu {#8-the-transitive-composition-discipline}

Một câu hỏi tinh tế: *nếu `A` tổ hợp với `B`, và `B` tổ hợp với `C`, thì
`C` ảnh hưởng đến `A` như thế nào?*

Hai cơ chế tách biệt cùng hoạt động:

- **Bề mặt quyền năng**: trong `A ⊗ B`, các quyền năng từ `A.exposes`
  được tiêu thụ bởi `B.requires` trở thành các chuyển giao nội bộ và rơi
  ra khỏi danh sách `exposes` sau tổ hợp; các quyền năng mà `B` không phơi
  bày lại sẽ được đóng gói phía sau `Boundary` của `B` (`messages_in` /
  `messages_out`).
- **Kỷ luật ngang hàng bắc cầu**: bộ duyệt ngang hàng bắc cầu
  (`verum_kernel::arch_transitive::for_each_transitive_peer`, giới hạn ở
  độ sâu `32`) vẫn duyệt `A → B → C` dọc theo các cạnh `composes_with` để
  bắt các thoái lui vòng đời nhiều bước
  ([`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024))
  và hạ cấp nền tảng nhiều bước
  ([`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)).

Tính đóng gói ẩn các quyền năng nội bộ khỏi bên gọi phía trên, nhưng
không bao giờ che giấu được các nền tảng yếu hơn hay các vòng đời chưa
được chứng minh khỏi bộ duyệt kiểm toán bắc cầu.

## 9. composes_with và Vòng đời CVE {#9-composeswith-and-cve-lifecycle}

Việc khai báo một đối tác trong `composes_with` đóng vai trò như một trích
dẫn theo nghĩa [CVE](../cve/overview.md). Có ba hệ quả trực tiếp và bắc
cầu đi theo:

1. **Thứ tự vòng đời** — hạng `Lifecycle` của mọi đối tác trực tiếp `B`
   phải `≥` hạng của `A` (nếu không sẽ báo `AP-009 LifecycleRegression`),
   và mọi đối tác vươn tới được theo tính bắc cầu ở độ sâu `≥ 2` cũng phải
   thỏa mãn `rank ≥ A.rank` (nếu không sẽ báo
   `AP-024 TransitiveLifecycleRegression`). Việc trích dẫn một cog
   `Retracted` (`[✗]`) từ bất kỳ vòng đời đang hoạt động nào sẽ kích hoạt
   `AP-033 RetractedCitationUse`.
2. **Tính tương thích nền tảng** — `Foundation` của `B` phải bằng hoặc
   nằm trong quan hệ bao hàm trực tiếp với `A` (nếu không sẽ báo
   `AP-005 FoundationDrift` trực tiếp, hoặc `AP-019 FoundationDowngrade`
   theo tính bắc cầu).
3. **Tính khả nhận lớp địa tầng** — không bên nào được phép khai báo
   `MsfsStratum.LAbs` (`AP-011 AbsoluteBoundaryAttempt`).

Do đó đại số tổ hợp *không* phải là một vị nhóm (monoid) tự do — nó bị
ràng buộc bởi các quy tắc khả nhận trên từng trục.

## 10. Động cơ vận hành — `core.architecture.composition` {#10-the-operational-engine-core-architecture-composition}

Phần thảo luận trên bao phủ bề mặt *khai báo* — trường `composes_with`,
các quy tắc khả nhận, và các định luật bảo toàn. ATS-V cũng phơi bày bề mặt
*vận hành* dưới dạng một cog phía Verum là `core.architecture.composition`,
phản chiếu mô-đun `verum_kernel::arch_composition` ở phía nhân.

Bề mặt vận hành phơi bày:

```verum
public type CompositionResult is
    | Composed(ModuleShape)
    | Rejected(List<AntiPatternViolation>);

public fn composition_result_is_composed(r: CompositionResult) -> Bool;
public fn composition_result_tag(r: CompositionResult) -> Text;
public fn composition_result_violation_count(r: CompositionResult) -> Int;

@kernel_discharge("kernel_arch_composition_engine")
public axiom kernel_arch_composition_engine() -> Bool;

@kernel_discharge("kernel_arch_composition_associative")
public axiom kernel_arch_composition_associative() -> Bool;
```

Động cơ phía nhân `verum_kernel::arch_composition::compose` được gọi xuyên
suốt các chuỗi đa mô-đun bởi `verify_composition_chain` trong
`verum_kernel::arch_phase` (được phản chiếu bởi
[`core.architecture.phase`](../operationalisation.md#2-6-core-architecture-phase)).
Với mỗi bước `(A, B)` trong một chuỗi, `compose(A, B)` định giá bốn quy
tắc siêu dữ liệu từng cặp:

1. Luồng quyền năng (`B.requires ⊆ A.exposes`, nếu không sẽ báo `AP-018 MissingHandoff`).
2. Tính tương thích nền tảng (`directly_subsumed_by`, nếu không sẽ báo `AP-005 FoundationDrift`).
3. Tính tương thích tầng (`tier_compatible_with`, nếu không sẽ báo `AP-004 TierMixing`).
4. Tính khả nhận lớp địa tầng (không bên nào là `LAbs`, nếu không sẽ báo `AP-011 AbsoluteBoundaryAttempt`).

Tính phi chu trình (`AP-003 DependencyCycle` và
`CorpusInvariant.NoCircularDependencies`) được cưỡng chế ở cấp độ đồ thị và
kho ngữ liệu nơi có sẵn toàn bộ đồ thị `composes_with`. Khi thành công,
`compose` trả về `CompositionResult.Composed(merged_shape)`; khi thất bại,
nó trả về `CompositionResult.Rejected(violations)` mang các mã ổn định từ
danh mục 46 mẫu chuẩn (`AP-001`..`AP-046`).

`compose` kiểm tra siêu dữ liệu kiến trúc được cung cấp; nó không thanh
tra thân hàm cài đặt, không chứng minh tinh chỉnh hành vi, hay thiết lập sự
tương ứng về quyền sở hữu tại thời điểm chạy.

## 11. Tham chiếu chéo {#11-cross-references}

- [Nguyên thủy Quyền năng](./capability.md) — thứ chảy qua phép tổ hợp.
- [Nguyên thủy Vòng đời](./lifecycle.md) — kỷ luật thứ hạng mà phép tổ hợp
  phải tôn trọng.
- [Nguyên thủy Nền tảng](./foundation.md) — hồ sơ siêu lý thuyết mà phép tổ
  hợp phải tôn trọng.
- [Nguyên thủy Lớp địa tầng](./stratum.md) — lớp địa tầng khả nhận logic
  mà phép tổ hợp phải tôn trọng.
- [Nguyên thủy Ranh giới](./boundary.md) — kỷ luật lưu lượng qua cạnh, nơi
  diễn ra sự chuyển tiếp của phép tổ hợp.
- [Hình dạng](./shape.md) — vật mang tổng hợp.
- [Kho ngữ liệu](./corpus.md) — các bất biến liên cog và bộ duyệt ngang
  hàng bắc cầu.
- [Phép liên hợp](../adjunctions.md) — bốn cặp liên hợp chuẩn trên đồ thị
  tái cấu trúc.
- [Bề mặt vận hành hóa](../operationalisation.md) — danh mục đầy đủ các
  hàm bổ trợ dữ liệu thuần túy và các ghim tính đúng đắn.
- [Kiểm thử ghim liên phía](../cross-side-pin.md) — kỷ luật căn chỉnh.
- [Phản mẫu AP-003 DependencyCycle](../anti-patterns/classical.md#ap-003).
- [Phản mẫu AP-008 ResourceStraddling](../anti-patterns/classical.md#ap-008).
- [Phản mẫu AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009).
- [Phản mẫu AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018).
