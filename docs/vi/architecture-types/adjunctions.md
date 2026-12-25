---
sidebar_position: 12
title: "Phép liên hợp kiến trúc"
description: "Bốn phép liên hợp chuẩn mà bộ phân tích nhận diện trong các tái cấu trúc kiến trúc: Inline ⊣ Extract, Specialise ⊣ Generalise, Decompose ⊣ Compose, Strengthen ⊣ Weaken."
slug: "/vi/docs/architecture-types/adjunctions"
locale: "vi"
canonicalId: "architecture-types/adjunctions"
canonicalSha256: "a9f5b79e7fc47b6a"
---

# Phép liên hợp kiến trúc {#architectural-adjunctions}

Một **phép liên hợp** (adjunction) theo nghĩa kiến trúc là một cặp hàm tử
tái cấu trúc `(F, G)` với `F: Old → New` ⊣ `G: New → Old` — một phép biến
đổi xuôi được ghép cặp với phép nghịch đảo tương ứng cùng một chứng nhân
tường minh về những mệnh đề nào được bảo toàn và những mệnh đề nào đạt
được thêm. Bộ phân tích phép liên hợp ATS-V nhận diện bốn cặp chuẩn từ
hình dạng (shape) mô-đun trước/sau (cộng với các phép liên hợp tùy chỉnh
do người dùng khai báo) và kiểm tra các khẳng định về tính bảo toàn và
lợi ích đạt được đối với cả hai hình dạng.

Bộ phân tích được cài đặt ở phía nhân trong
`crates/verum_kernel/src/arch_adjunction.rs` với bản phản chiếu dữ liệu
ở phía Verum trong `core/architecture/adjunction.vr`, và được thực thi
bởi cổng kiểm toán `verum audit --adjunctions`.

## 1. Bốn phép liên hợp chuẩn {#1-the-four-canonical-adjunctions}

| Liên hợp trái (`Forward`) | Liên hợp phải (`Backward`) | Bộ nhận diện sai biệt hình dạng (theo hướng `Forward`) |
|---|---|---|
| **Inline** | **Extract** | `after.composes_with.len() < before.composes_with.len()` |
| **Specialise** | **Generalise** | `after.exposes.len() <= before.exposes.len()` với `foundation` và `stratum` không đổi |
| **Decompose** | **Compose** | `after.composes_with.len() > before.composes_with.len()` |
| **Strengthen** | **Weaken** | `after.preserves.len() > before.preserves.len()` |

Khi `direction` là `RefactoringDirection.Backward`, bộ phân loại sẽ hoán
đổi `(before_shape, after_shape)` trước khi chạy các bộ nhận diện để cả
hai nhánh của một cặp liên hợp đều ánh xạ về cùng một biến thể
`CanonicalAdjunction`. Các bộ nhận diện được kiểm tra theo thứ tự ưu
tiên: `StrengthenWeaken`, `DecomposeCompose`, `InlineExtract`,
`SpecialiseGeneralise`, và cuối cùng là `CustomAdjunction(name)` khi
không có sai biệt chuẩn nào trong bốn sai biệt trên khớp.

```verum
public type CanonicalAdjunction is
    | InlineExtract
    | SpecialiseGeneralise
    | DecomposeCompose
    | StrengthenWeaken
    | CustomAdjunction(Text);

public type RefactoringDirection is
    | Forward
    | Backward;
```

## 2. Độ bao phủ bảo toàn và lợi ích đạt được {#2-preservation-and-gain-coverage}

Mỗi `Refactoring` ghép cặp các giá trị `ModuleShape` trước/sau với một
`AdjunctionWitness` (từ `core.architecture.mtac`):

```verum
public type Refactoring is {
    name: Text,
    direction: RefactoringDirection,
    before_shape: ModuleShape,
    after_shape: ModuleShape,
    witness: AdjunctionWitness,
};

public type AdjunctionVerdict is
    | Accepted
    | BrokenAdjointPair
    | PreservationFailure
    | GainClaimFailure;
```

Đối với mỗi phép tái cấu trúc, `analyze_refactoring` chạy bốn bước kiểm tra:

1. **Phân loại** — kiểm tra sai biệt hình dạng trước/sau để chọn một
   `CanonicalAdjunction` (hoặc thẻ tùy chỉnh).
2. **Kiểm chứng cặp liên hợp** — kiểm tra sự bằng nhau phản chiếu cấu
   trúc của `(forward_name, backward_name)` theo `is_adjoint_of`
   (`a.forward_name == b.backward_name && a.backward_name == b.forward_name`).
   Nếu thất bại sẽ trả về `AdjunctionVerdict.BrokenAdjointPair`.
3. **Độ bao phủ bảo toàn (`PreservedCoverage`)** — kiểm tra mọi
   `ArchProposition` trong `witness.preserved` đối với `before_shape` và
   `after_shape`:
   - `FoundationStable` yêu cầu `before.foundation == after.foundation`.
   - `PublicApiUnchanged` yêu cầu `before.exposes == after.exposes`.
   - `HasCapability` và các mệnh đề tùy chỉnh yêu cầu mệnh đề phải đúng
     ở cả hai hình dạng (`held_before && held_after`).
   Nếu bất kỳ mệnh đề được khẳng định là bảo toàn nào thất bại, phán
   quyết là `AdjunctionVerdict.PreservationFailure`.
4. **Độ bao phủ lợi ích đạt được (`GainedCoverage`)** — kiểm tra mọi
   `ArchProposition` trong `witness.gained`, yêu cầu
   `!held_before && held_after`. Nếu bất kỳ lợi ích nào được khẳng định
   đã đúng từ trước hoặc không còn đúng ở trạng thái sau, phán quyết là
   `AdjunctionVerdict.GainClaimFailure`.

Khi tất cả các bước kiểm tra đều đạt, phán quyết là
`AdjunctionVerdict.Accepted` với danh sách `diagnostics` rỗng.

```verum
public type PreservedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    preserved_actual: Bool,
};

public type GainedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    gained_actual: Bool,
};

public type AdjunctionAnalysis is {
    schema_version: Int,
    refactoring_name: Text,
    canonical: CanonicalAdjunction,
    direction: RefactoringDirection,
    adjoint_pair_present: Bool,
    preserved_coverage: List<PreservedCoverage>,
    gained_coverage: List<GainedCoverage>,
    verdict: AdjunctionVerdict,
    diagnostics: List<Text>,
};
```

## 3. Inline ⊣ Extract {#3-inline-extract}

Phép liên hợp Inline / Extract theo dõi việc giảm bậc kết hợp:

- **Inline** (`Forward`) — hợp nhất các cog trợ giúp vào bên gọi sao cho
  `after.composes_with` thu hẹp lại (`after.composes_with.len() < before.composes_with.len()`).
- **Extract** (`Backward`) — tách logic ra các cog trợ giúp sao cho
  `composes_with` mở rộng trở lại danh sách đối tác đã tách.

**Chứng nhân điển hình**: `forward_name: "inline"`, `backward_name: "extract"`,
với `preserved: [ArchProposition.FoundationStable, ArchProposition.PublicApiUnchanged]`.

**Ví dụ minh họa**:

```verum
// TRƯỚC — bên gọi kết hợp với my_app.format.user
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: ["my_app.format.user"],
)
module my_app.dashboard;

// SAU — hàm trợ giúp được nội tuyến vào my_app.dashboard
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: [],
)
module my_app.dashboard;
```

Vì `composes_with` thu hẹp từ một đối tác xuống còn không trong khi
`foundation` và `exposes` giữ nguyên, bộ phân tích phân loại bước chuyển
này là `InlineExtract` (`inline_extract`) và trả về `Accepted`:

```text
refactoring_name: inline_format_user
canonical:        inline_extract
direction:        forward
adjoint_pair:     true
preserved:        [foundation_stable: true, public_api_unchanged: true]
gained:           []
verdict:          accepted
```

## 4. Specialise ⊣ Generalise {#4-specialise-generalise}

Phép liên hợp Specialise / Generalise theo dõi việc thu hẹp giao diện
dưới một nền tảng (foundation) và tầng bậc (stratum) ổn định:

- **Specialise** (`Forward`) — giữ nguyên hoặc thu hẹp `exposes`
  (`after.exposes.len() <= before.exposes.len()`) trong khi `foundation`
  và `stratum` không thay đổi (và số lượng `preserves` / `composes_with`
  không kích hoạt bộ nhận diện có độ ưu tiên cao hơn).
- **Generalise** (`Backward`) — mở rộng `exposes` trở lại bề mặt quyền
  năng tổng quát hơn dưới cùng `foundation` và `stratum`.

Vì `SpecialiseGeneralise` nằm sau `StrengthenWeaken`, `DecomposeCompose`,
và `InlineExtract` theo thứ tự ưu tiên của bộ phân loại, một bước chuyển
đồng thời làm thay đổi `preserves` hoặc `composes_with` sẽ được phân loại
theo sai biệt cấu trúc đặc thù hơn.

## 5. Decompose ⊣ Compose {#5-decompose-compose}

Phép liên hợp Decompose / Compose theo dõi việc tách và gộp các mô-đun:

- **Decompose** (`Forward`) — tách một cog thành các cog con sao cho
  `after.composes_with.len() > before.composes_with.len()`.
- **Compose** (`Backward`) — gộp các cog con lại với nhau, đảo ngược mức
  tăng bậc kết hợp.

Khi chạy nhánh `Backward` (Compose), bộ phân loại hoán đổi
`(before_shape, after_shape)` trước khi kiểm tra sai biệt hình dạng, nên
cả phép tách và phép gộp nghịch đảo của nó đều được phân loại là
`DecomposeCompose` (`decompose_compose`).

## 6. Strengthen ⊣ Weaken {#6-strengthen-weaken}

Phép liên hợp Strengthen / Weaken theo dõi các bất biến ranh giới được
khai báo trong `ModuleShape.preserves`:

- **Strengthen** (`Forward`) — thêm một hoặc nhiều mục `BoundaryInvariant`
  vào `preserves` (`after.preserves.len() > before.preserves.len()`,
  chẳng hạn như thêm `BoundaryInvariant.AllOrNothing` hoặc
  `BoundaryInvariant.AuthenticatedFirst`).
- **Weaken** (`Backward`) — loại bỏ các bất biến đã khai báo khỏi
  `preserves`.

`StrengthenWeaken` có độ ưu tiên cao nhất trong `classify_refactoring`.
Giống như ba cặp chuẩn còn lại, nó được đánh giá qua cùng bốn nhánh của
`AdjunctionVerdict` (`Accepted`, `BrokenAdjointPair`,
`PreservationFailure`, `GainClaimFailure`): làm yếu một hình dạng trong
khi khẳng định một mệnh đề không được bảo toàn trong `witness.preserved`
sẽ dẫn đến `PreservationFailure`.

## 7. Đầu ra của cổng kiểm toán {#7-the-audit-gate-output}

`verum audit --adjunctions` chạy một bộ kiểm chứng gồm sáu mục bao phủ
từng bộ nhận diện chuẩn trong bốn bộ (`inline_extract`,
`specialise_generalise`, `decompose_compose`, `strengthen_weaken`), một
đối chứng âm (`preservation_failure_pin`, nơi `foundation` trôi từ
`ZfcTwoInacc` sang `Hott` dưới `FoundationStable` và BẮT BUỘC phải trả về
`preservation_failure`), và một chốt kết hợp chuỗi hai bước
(`chain_composition`). Lệnh này ghi tệp `target/audit-reports/adjunctions.json`:

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_adjunction_analyzer",
  "spec": "ats-v spec §20.6",
  "load_bearing": true,
  "canonical_adjunction_count": 4,
  "battery_size": 6,
  "entries": [
    {
      "entry": "inline_extract",
      "expected_canonical": "inline_extract",
      "expected_verdict": "accepted",
      "observed_canonical": "inline_extract",
      "observed_verdict": "accepted",
      "pin_ok": true,
      "analysis": {
        "schema_version": 1,
        "refactoring_name": "inline_two_helpers",
        "canonical": "InlineExtract",
        "direction": "Forward",
        "adjoint_pair_present": true,
        "preserved_coverage": [],
        "gained_coverage": [],
        "verdict": "Accepted",
        "diagnostics": []
      }
    }
  ]
}
```

Lệnh thành công (`load_bearing: true`) khi và chỉ khi mọi chốt trong bộ
kiểm chứng đều khớp với phân loại chuẩn hoặc phán quyết kỳ vọng của nó,
bao gồm cả đối chứng âm `preservation_failure_pin`. Nếu bất kỳ chốt nào
thất bại, lệnh sẽ thoát với mã khác 0.

## 8. Chuỗi phép liên hợp {#8-adjunction-chains}

Các phép liên hợp kết hợp tuần tự với nhau: nếu `F ⊣ G` và `F' ⊣ G'`,
thì `(F ∘ F') ⊣ (G' ∘ G)`. Một chuỗi nhiều bước được biểu diễn bởi
`RefactoringChain` và được phân tích bởi `analyze_chain`:

```verum
public type RefactoringChain is {
    steps: List<Refactoring>,
};

public type ChainAnalysis is {
    schema_version: Int,
    step_analyses: List<AdjunctionAnalysis>,
    chain_accepted: Bool,
};
```

```text
A   ─Decompose→   {A1, A2}   ─Inline→   B
                   ↑                    ↑
                   ─Compose─            ─Extract─
                       ↑                    ↑
                   {A1, A2}                A
```

`chain_accepted` là `true` khi và chỉ khi `step_analyses` **không rỗng**
và phán quyết của mọi bước đều là `AdjunctionVerdict.Accepted`. Các chuỗi
rỗng bị từ chối (`empty_chain_rejected_pin`) để việc thiếu bước không thể
vượt qua như một chuỗi hợp lệ.

## 9. Tại sao điều này quan trọng {#9-why-this-matters}

Việc biến các tái cấu trúc thành những phép biến đổi định kiểu tường minh
giúp các thay đổi kiến trúc trở thành những tạo tác có thể kiểm tra được:

1. **Khẳng định bảo toàn được kiểm thử đối chiếu với hình dạng.** Một
   phép tái cấu trúc khẳng định `FoundationStable` hoặc
   `PublicApiUnchanged` nhưng lại làm trôi `foundation` hoặc bề mặt
   `exposes` của mô-đun sẽ thất bại với `PreservationFailure`.
2. **Khẳng định lợi ích đạt được không thể rỗng tuếch.** Một phép tái
   cấu trúc khẳng định đạt được một quyền năng (`HasCapability`) chỉ đạt
   nếu quyền năng đó vắng mặt ở trạng thái trước và hiện diện ở trạng
   thái sau; ngược lại nó sẽ thất bại với `GainClaimFailure`.
3. **Các thay đổi một chiều được gắn cờ.** Các tái cấu trúc được khai
   báo mà không có cặp liên hợp tương ứng sẽ bị phát hiện dưới dạng
   [`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029).

## 10. Tham chiếu chéo {#10-cross-references}

- [Suy luận phản thực tế](./counterfactual.md) — đánh giá không phá hủy
  các mệnh đề kiến trúc trên các hình dạng thay thế.
- [MTAC](./mtac.md) — `AdjunctionWitness`, `ArchProposition`, và các
  nguyên thủy hình thái-thời gian được dùng chung với bộ phân tích phép
  liên hợp.
- [Giao thức kiểm toán](./audit-protocol.md) — trình chạy cổng `--adjunctions`.
- [Tổng quan phản mẫu](./anti-patterns/overview.md) — danh mục 46 phản mẫu
  bao gồm `AP-029 MissedAdjoint`.
