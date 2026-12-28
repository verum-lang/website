---
sidebar_position: 11
title: "Công cụ suy luận phản thực"
description: "Suy luận 'giả sử thì sao?' không phá hủy trên các Shape kiến trúc — so sánh quyết định cơ sở và quyết định thay thế qua 11 chỉ số cơ sở và bốn phán quyết InvariantStatus quan hệ."
slug: "/vi/docs/architecture-types/counterfactual"
locale: "vi"
canonicalId: "architecture-types/counterfactual"
canonicalSha256: "9c4d0d87a716ad1c"
---

# Công cụ suy luận phản thực {#counterfactual-reasoning-engine}

ATS-V tích hợp một **bộ đánh giá phản thực không phá hủy** — một
công cụ suy luận đánh giá hình dạng (shape) kiến trúc của một cog dưới
một quyết định cơ sở và một quyết định thay thế mà không sửa đổi bất kỳ
mã nguồn nào, không chuyển đổi cài đặt thực thi, và không làm gián đoạn
bản dựng đang chạy.

Cả hai quyết định đều giữ nguyên ở dạng dữ liệu thuần túy (`Shape` ở phía
nhân, `ModuleShape` ở phía Verum). Công cụ này được cài đặt trong
`crates/verum_kernel/src/arch_counterfactual.rs`, được ánh xạ tương ứng trong
`core/architecture/counterfactual.vr`, và được thực thi bởi cổng kiểm toán
`verum audit --counterfactual`, cổng này ghi kết quả ra
`target/audit-reports/counterfactual.json`.

Trang này trình bày chi tiết phán quyết bốn nhánh của công cụ, danh mục
mệnh đề và chỉ số chuẩn, lược đồ `CounterfactualReport`, hợp đồng tính đúng
đắn cho tập bất biến rỗng, và bộ kiểm tra mặc định.

## 1. Các trường hợp sử dụng thúc đẩy {#1-the-motivating-use-cases}

Ba câu hỏi kiến trúc cụ thể mà công cụ giải đáp.

### 1.1 *"Bất biến này có mong manh không?"* {#1-1-is-this-invariant-fragile}

Một cog khai báo các bất biến ổn định trong một `CounterfactualPair` — ví
dụ, nền tảng của nó không thay đổi (`FoundationStable`) và các quyền năng
công khai được phơi bày vẫn nguyên vẹn (`PublicApiUnchanged`) khi chuyển
từ một quyết định backend này (`use_pgsql`) sang một lựa chọn thay thế
(`use_sqlite`).

Công cụ đánh giá từng `ArchProposition` đã khai báo trên cả hai
`(base_shape, alt_shape)`, phân loại mỗi kết quả vào một trong bốn nhánh
`InvariantStatus`, và báo cáo xem `overall_stable` có thỏa mãn hay không.

### 1.2 *"Những chỉ số nào thay đổi dưới một quyết định thay thế?"* {#1-2-what-metrics-shift-under-an-alternative-decision}

Trước khi cam kết thay đổi về lưu trữ, mạng hoặc framework, kỹ sư xây dựng
shape thay thế và so sánh nó với shape cơ sở trên danh mục cơ sở gồm
11 chỉ số `ArchMetric`. Công cụ chiếu từng chỉ số lên cả hai shape, gắn cờ
mọi mục có `diverges: true`, và đếm `diverging_metric_count` mà không cần
khởi tạo bất kỳ bản cài đặt nào.

### 1.3 *"Bản thân bộ đánh giá phản thực có duy trì hoạt động thực chất không?"* {#1-3-does-the-counterfactual-evaluator-itself-stay-live}

Một người phản biện thận trọng sẽ đặt câu hỏi liệu cổng phản thực có thể
âm thầm gộp các phán quyết riêng biệt thành một nhánh đạt chuẩn duy nhất hay
không. Cổng `verum audit --counterfactual` chạy một bộ kiểm tra tính đúng
đắn gồm năm mục nhằm kích hoạt tất cả bốn nhánh `InvariantStatus` (`HoldsBoth`,
`HoldsBaseOnly`, `HoldsAltOnly`, `HoldsNeither`). Nếu logic định tuyến nhánh
bị trôi lệch trong công cụ ở phía nhân, ít nhất một mục sẽ trượt ghim và
cổng thoát với mã khác không.

## 2. Phán quyết bốn nhánh {#2-the-four-arm-verdict}

Với mỗi bất biến ổn định được đánh giá trên `(base_shape, alt_shape)`,
công cụ phát ra một trong bốn biến thể của `InvariantStatus`:

| Phán quyết | Thẻ chẩn đoán | Ý nghĩa |
|---|---|---|
| **`HoldsBoth`** | `holds_both` | Mệnh đề đúng trên cả shape cơ sở lẫn shape thay thế. Đây là nhánh **duy nhất** thỏa mãn tính ổn định phản thực (`is_stable() == true`). |
| **`HoldsBaseOnly`** | `holds_base_only` | Mệnh đề chỉ đúng trên shape cơ sở và bị phá vỡ trên shape thay thế — kiến trúc bị mong manh khi hoán đổi. |
| **`HoldsAltOnly`** | `holds_alt_only` | Mệnh đề chỉ đúng trên shape thay thế và không đúng trên cơ sở — việc chuyển đổi sẽ đưa thêm tính chất này vào, nên nó phụ thuộc quyết định chứ không ổn định. |
| **`HoldsNeither`** | `holds_neither` | Mệnh đề sai trên cả hai shape, hoặc một bất biến quan hệ (`FoundationStable` / `PublicApiUnchanged`) phân kỳ giữa cơ sở và thay thế. |

```verum
public type InvariantStatus is
    | HoldsBoth
    | HoldsBaseOnly
    | HoldsAltOnly
    | HoldsNeither;
```

Tính ổn định mang bản chất quan hệ chặt chẽ: `overall_stable` là `true` khi
và chỉ khi `invariant_evaluations` khác rỗng và **mọi** mục đều cho kết
quả `HoldsBoth`. Ghim tính đúng đắn
`invariant_status_uniqueness_pin()` trong
`core/architecture/counterfactual.vr` (được phản chiếu bởi
`architectural_pin_only_holds_both_is_stable` trong
`crates/verum_kernel/src/arch_counterfactual.rs`) cưỡng chế rằng `HoldsBoth`
là nhánh ổn định duy nhất.

## 3. Các kiểu nguyên thủy — `ArchProposition` và `ArchMetric` {#3-primitive-types-archproposition-and-archmetric}

Công cụ vận hành trên hai kiểu liệt kê chuẩn cùng với bản ghi đầu vào
`CounterfactualPair` từ `core.architecture.mtac`
(`crates/verum_kernel/src/arch_mtac.rs`):

```verum
public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};
```

### 3.1 `ArchProposition` — các bất biến ký hiệu {#3-1-archproposition-symbolic-invariants}

`ArchProposition` (được khai báo trong `core/architecture/mtac.vr` và
`crates/verum_kernel/src/arch_mtac.rs`) có bốn biến thể chuẩn:

```verum
public type ArchProposition is
    | HasCapability(Text)
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);
```

- **`HasCapability(capability_tag)`** (thẻ `"has_capability"`, ở nhân là
  `HasCapability { capability_tag }`): kiểm tra xem có bất kỳ quyền năng
  nào trong `shape.exposes` hoặc `shape.requires` khớp với `capability_tag`
  qua `capability_tag(c)` / `c.tag()` hay không. Được đánh giá độc lập trên
  cả hai shape, nên có thể sinh ra cả bốn nhánh `InvariantStatus`.
- **`FoundationStable`** (thẻ `"foundation_stable"`): kiểm tra quan hệ
  trên cả cặp — trả về `HoldsBoth` khi
  `base_shape.foundation == alt_shape.foundation`, ngược lại trả về
  `HoldsNeither`.
- **`PublicApiUnchanged`** (thẻ `"public_api_unchanged"`): kiểm tra quan hệ
  trên cả cặp — trả về `HoldsBoth` khi
  `base_shape.exposes == alt_shape.exposes`, ngược lại trả về
  `HoldsNeither`.
- **`CustomProposition(description)`** (thẻ `"custom"`, ở nhân là
  `Custom { name }`): nhánh mở rộng không có bộ đánh giá tích hợp
  sẵn trong nhân; `proposition_holds` trả về `false` theo hướng bảo toàn
  (`HoldsNeither`).

### 3.2 `ArchMetric` — tập cơ sở định lượng {#3-2-archmetric-quantitative-baseline}

`ArchMetric` chiếu các phép đo số hoặc phân loại từ một
`Shape` / `ModuleShape` thành `MetricValue` (`IntegerMetric(Int)` /
`FloatMetric(Float)` / `CategoricalMetric(Text)` / `UnknownMetric`
ở phía Verum; `Integer(i64)` / `Float(f64)` /
`Categorical(String)` / `Unknown` ở phía nhân).

Khi bên gọi truyền một lát cắt (slice) chỉ số rỗng vào
`evaluate_counterfactual`, công cụ sẽ chạy **tập cơ sở 11 chỉ số** chuẩn
(`ArchMetric::baseline_set()`):

| Biến thể | Thẻ chẩn đoán | Phép chiếu từ `Shape` / `ModuleShape` |
|---|---|---|
| `ExposedCapabilityCount` | `exposed_capability_count` | `shape.exposes.len()` |
| `RequiredCapabilityCount` | `required_capability_count` | `shape.requires.len()` |
| `ReadCapabilityCount` | `read_capability_count` | Số mục `Capability.Read` trên `exposes` + `requires` |
| `WriteCapabilityCount` | `write_capability_count` | Số mục `Capability.Write` trên `exposes` + `requires` |
| `NetworkCapabilityCount` | `network_capability_count` | Số mục `Capability.Network` trên `exposes` + `requires` |
| `BoundaryInvariantCount` | `boundary_invariant_count` | `shape.preserves.len()` |
| `CompositionDegree` | `composition_degree` | `shape.composes_with.len()` |
| `LinearResourceCount` | `linear_resource_count` | `shape.consumes.len()` |
| `StratumOrdinal` | `stratum_ordinal` | `LFnd = 0`, `LCls = 1`, `LClsTop = 2`, `LAbs = 3` |
| `CveCompleteness` | `cve_completeness` | `shape.cve_closure.closure_degree()` (`0..=3`) |
| `StrictModeFlag` | `strict_mode_flag` | `1` khi `shape.strict` là `true`, ngược lại là `0` |

Biến thể mở rộng thứ mười hai, `CustomMetric(Text)` (ở nhân là
`Custom { name }`, thẻ `"custom"`), chiếu thành `UnknownMetric` /
`MetricValue::Unknown` như một điểm móc mở rộng cho phân tích tự chủ
(self-hosted).

Mỗi `MetricComparison` so sánh `base` và `alt` bằng
`MetricValue::equivalent` và gán `diverges: !base.equivalent(&alt)`.

## 4. Lược đồ `CounterfactualReport` {#4-the-counterfactualreport-schema}

Mọi lời gọi đến `evaluate_counterfactual` đều trả về một
`CounterfactualReport` (`core/architecture/counterfactual.vr` và
`crates/verum_kernel/src/arch_counterfactual.rs`):

```verum
public type MetricComparison is {
    metric: ArchMetric,
    base: MetricValue,
    alt: MetricValue,
    diverges: Bool,
};

public type InvariantEvaluation is {
    proposition: ArchProposition,
    status: InvariantStatus,
};

public type CounterfactualReport is {
    schema_version: Int,
    pair_name: Text,
    base_decision: Text,
    alt_decision: Text,
    metric_comparisons: List<MetricComparison>,
    invariant_evaluations: List<InvariantEvaluation>,
    overall_stable: Bool,
    diverging_metric_count: Int,
};
```

Khi tuần tự hóa với `schema_version: 1`, một `CounterfactualReport` có cấu
trúc JSON như sau (ở đây so sánh một shape không gắn chú thích với một
shape phơi bày `Capability.Read(ResourceTag.Logger)`):

```json
{
  "schema_version": 1,
  "pair_name": "cap_alt_only",
  "base_decision": "no_cap",
  "alt_decision": "with_cap",
  "metric_comparisons": [
    {
      "metric": "ExposedCapabilityCount",
      "base": { "kind": "Integer", "value": 0 },
      "alt": { "kind": "Integer", "value": 1 },
      "diverges": true
    },
    {
      "metric": "ReadCapabilityCount",
      "base": { "kind": "Integer", "value": 0 },
      "alt": { "kind": "Integer", "value": 1 },
      "diverges": true
    }
  ],
  "invariant_evaluations": [
    {
      "proposition": { "HasCapability": { "capability_tag": "read" } },
      "status": "HoldsAltOnly"
    }
  ],
  "overall_stable": false,
  "diverging_metric_count": 2
}
```

Lệnh CLI `verum audit --counterfactual` ghi một bao bọc báo cáo bên ngoài
vào `target/audit-reports/counterfactual.json` mang theo `schema_version: 1`,
`kernel_version`, `discipline: "ats_v_counterfactual_reasoning"`,
`load_bearing`, `baseline_metric_count: 11`, `battery_size: 5`, và
`entries` (mỗi phần tử ứng với một ca trong bộ kiểm tra gồm `entry`,
`pair_name`, `base_decision`, `alt_decision`, `expected_status`,
`observed_statuses`, `diverging_metric_count`, `overall_stable`,
`metric_comparisons`, `invariant_evaluations`, `pin_ok`, và
`schema_version`).

## 5. Xử lý bất biến rỗng {#5-empty-invariant-handling}

Khi `pair.stability_invariants` rỗng, công cụ gán **`overall_stable: false`**
cùng `invariant_evaluations: []` — từ chối tổng hợp một phán quyết ổn định
tích cực từ việc thiếu bằng chứng.

Cả hai phía đều cưỡng chế hợp đồng này:

- Phía nhân (`crates/verum_kernel/src/arch_counterfactual.rs`):
  `overall_stable = !invariant_evaluations.is_empty() && invariant_evaluations.iter().all(|e| e.status.is_stable())`,
  được ghim bởi `report_no_invariants_is_unstable_by_default`.
- Phía Verum (`core/architecture/counterfactual.vr`):
  `report_overall_stable_predicate(&report)` trả về `false` khi
  `r.invariant_evaluations.len() == 0`, được ghim bởi
  `empty_invariants_unstable_pin()`.
- Danh mục phản mẫu: gửi một `CounterfactualPair` với danh sách
  `stability_invariants` rỗng sẽ kích hoạt
  [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028).

## 6. Bộ kiểm tra mặc định năm mục {#6-the-five-entry-default-battery}

`verum audit --counterfactual` (`crates/verum_cli/src/commands/audit.rs`)
chạy một bộ kiểm tra tổng hợp gồm năm mục đối chiếu với tập cơ sở 11 chỉ số
(`ArchMetric::baseline_set()`) để ghim mọi nhánh `InvariantStatus`:

| # | Mục kiểm tra | `pair_name` | (Các) bất biến | Trạng thái kỳ vọng |
|---|---|---|---|---|
| 1 | `identity_holds_both` | `self_eq_self` | `FoundationStable`, `PublicApiUnchanged` (cơ sở == thay thế) | `holds_both` (`HoldsBoth`) |
| 2 | `foundation_drift_holds_neither` | `drift` | `FoundationStable` (`ZfcTwoInacc` so với `Hott`) | `holds_neither` (`HoldsNeither`) |
| 3 | `api_change_holds_neither` | `api_breaks` | `PublicApiUnchanged` (`exposes` rỗng so với `Read(Logger)`) | `holds_neither` (`HoldsNeither`) |
| 4 | `capability_holds_alt_only` | `cap_alt_only` | `HasCapability("read")` (rỗng so với `Read(Logger)`) | `holds_alt_only` (`HoldsAltOnly`) |
| 5 | `capability_holds_base_only` | `cap_base_only` | `HasCapability("read")` (`Read(Logger)` so với rỗng) | `holds_base_only` (`HoldsBaseOnly`) |

Tất cả bốn nhánh `InvariantStatus` đều được kiểm thử. Mỗi mục xác minh rằng
trạng thái quan sát được của công cụ khớp với `expected_status`
(`pin_ok: true`); `load_bearing` chỉ là `true` khi mọi mục trong bộ kiểm
tra đều đạt ghim.

## 7. Đọc báo cáo `HoldsBaseOnly` {#7-reading-a-holdsbaseonly-report}

`HoldsBaseOnly` (và đối xứng của nó là `HoldsAltOnly`) báo hiệu rằng một
tính chất kiến trúc phụ thuộc vào quyết định nào được chọn:

1. Kiểm tra `invariant_evaluations` trong `CounterfactualReport` để xem
   `ArchProposition` nào đã trả về `HoldsBaseOnly` hoặc `HoldsAltOnly` (gây
   ra `overall_stable` bằng `false`).
2. Kiểm tra các mục trong `metric_comparisons` có `diverges: true` và
   `diverging_metric_count` để thấy chính xác số lượng quyền năng, bất biến
   ranh giới, bậc tổ hợp, tầng (stratum), bậc CVE hoặc cờ nghiêm ngặt nào đã
   thay đổi giữa `base_decision` và `alt_decision`.
3. Quyết định xem sự phụ thuộc đó có phải là chủ đích hay không:
   - **Có chủ đích** — quyền năng hoặc bề mặt API đó thực sự thuộc về một
     nhánh; hãy ghi nhận rõ ràng quyết định này trong hồ sơ kiến trúc.
   - **Ngoài ý muốn** — căn chỉnh lại shape thay thế (hoặc thu hẹp bề mặt
     quyền năng được phơi bày/yêu cầu) và đánh giá lại cho đến khi mọi bất
     biến ổn định đã khai báo đều báo cáo `HoldsBoth`.

## 8. Các kịch bản phản thực tùy chỉnh {#8-custom-counterfactual-scenarios}

`verum audit --counterfactual` thực thi bộ kiểm tra tính đúng đắn năm mục
tích hợp sẵn; lệnh này không nạp các bảng kịch bản tùy chỉnh từ
`verum.toml`. Các phép so sánh phản thực tùy chỉnh được xây dựng theo
chương trình trên công cụ phía nhân hoặc được biểu diễn bằng bản phản chiếu
dữ liệu ở phía Verum:

- **Cặp đơn (phía nhân):**
  `verum_kernel::arch_counterfactual::evaluate_counterfactual(&pair, &base_shape, &alt_shape, &metrics)`
  — truyền `&[]` cho `metrics` sẽ tự động đánh giá toàn bộ 11 chỉ số cơ sở.
- **Lô đa phương án (phía nhân):**
  `verum_kernel::arch_counterfactual::evaluate_counterfactual_set(pair_name, base_decision_name, &base_shape, &alternatives, &invariants, &metrics)`
  — đánh giá một shape cơ sở với một lát cắt gồm các cặp
  `(alt_name, alt_shape)`, trả về một `CounterfactualReport` cho mỗi phương
  án thay thế với `pair_name` được định dạng là `"{pair_name}::{alt_name}"`.
- **Bề mặt phân tích phía Verum:** `core.architecture.counterfactual`
  cung cấp `ArchMetric`, `MetricValue`, `InvariantStatus`,
  `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport`, các vị từ
  dữ liệu thuần túy (`report_overall_stable_predicate`,
  `report_diverging_metric_count_predicate`), và tiên đề cầu nối
  `@kernel_discharge("kernel_arch_counterfactual_engine")` mang tên
  `kernel_arch_counterfactual_engine`.

## 9. Bảng điều phối — các vị từ bất biến {#9-the-dispatch-table-invariant-predicates}

Đánh giá bất biến trong `crates/verum_kernel/src/arch_counterfactual.rs`
được điều phối tĩnh trên bốn biến thể `ArchProposition` trong
`evaluate_invariant` (được hậu thuẫn bởi `proposition_holds` cho các vị từ
theo từng shape):

| Biến thể `ArchProposition` | Quy tắc đánh giá trong `evaluate_invariant` | Các kết quả `InvariantStatus` có thể có |
|---|---|---|
| `FoundationStable` | `base_shape.foundation == alt_shape.foundation` | `HoldsBoth` nếu bằng nhau, `HoldsNeither` nếu khác nhau |
| `PublicApiUnchanged` | `base_shape.exposes == alt_shape.exposes` | `HoldsBoth` nếu bằng nhau, `HoldsNeither` nếu khác nhau |
| `HasCapability(tag)` | `proposition_holds` kiểm tra `exposes ∪ requires` xem có `c.tag() == tag` trên từng shape không | Cả bốn nhánh (`HoldsBoth`, `HoldsBaseOnly`, `HoldsAltOnly`, `HoldsNeither`) |
| `CustomProposition(_)` | Không có bộ đánh giá tích hợp sẵn (`proposition_holds` trả về `false` trên cả hai shape) | `HoldsNeither` |

Ở phía Verum, `core/architecture/counterfactual.vr` cung cấp các hàm bổ trợ
về thẻ và tính đúng đắn trên dữ liệu thuần túy tương ứng; bảy hàm được
ghim trực tiếp bởi `pin_counterfactual_helpers_present` trong
`crates/verum_kernel/tests/k_arch_v_alignment.rs`:

- `arch_metric_tag`, `metric_value_tag`, `invariant_status_tag`
- `invariant_status_is_stable`, `report_overall_stable_predicate`
- `invariant_status_uniqueness_pin`, `empty_invariants_unstable_pin`

(`report_diverging_metric_count_predicate` cũng được định nghĩa trong
`core/architecture/counterfactual.vr` bên cạnh bảy hàm bổ trợ được ghim
đó.)

## 10. Tham chiếu chéo {#10-cross-references}

- [Tổng quan phản mẫu](./anti-patterns/overview.md) — toàn bộ danh mục 46
  mẫu bao gồm `AP-028 CounterfactualBrittleness`.
- [Phép liên hợp (Adjunctions)](./adjunctions.md) — bộ phân tích đồng hành
  phân loại các phép tái cấu trúc kiến trúc khả nghịch (`F ⊣ G`).
- [MTAC](./mtac.md) — bộ từ vựng thời thái-tình thái định nghĩa
  `CounterfactualPair`, `Decision`, và `ArchProposition`.
- [Giao thức kiểm toán](./audit-protocol.md) — trình chạy cổng và tích hợp
  `verum audit --counterfactual`.
- [Kiểm chứng → cổng tính đúng đắn](../verification/soundness-gates.md)
  — hình thức hóa ở cấp độ vị từ trên các cổng kiểm toán.
