---
sidebar_position: 9
title: "Tháp phản chiếu — chẩn đoán cấu trúc"
description: "Kiểm tra dấu vết vũ trụ đã khai báo và các mẫu phản chiếu hữu hạn bằng verum audit --reflection-tower mà không nhầm lẫn chúng với chứng minh toán học đã được kiểm tra."
slug: "/vi/docs/verification/reflection-tower"
locale: "vi"
canonicalId: "verification/reflection-tower"
canonicalSha256: "24117f73cd4c686f"
---

# Tháp phản chiếu {#reflection-tower}

`verum audit --reflection-tower` kiểm tra các dấu vết quy tắc nhân đã khai báo,
bốn bộ mô tả giai đoạn phản chiếu có tên và các mẫu vô hướng hữu hạn trên
các chỉ số vũ trụ. Lệnh này **không** phát lại chứng minh về tính nhất quán,
sự ổn định phân loại meta, cận bản số (cardinal bound), hay một tầng tuyệt đối
rỗng. Trường `proof_status` của nó luôn là `structural_only` và `load_bearing`
luôn là `false`, ngay cả khi mọi chẩn đoán cấu trúc được quan sát đều thỏa mãn.

:::caution{title="Luôn thoát với mã khác 0 với tư cách cổng chứng minh"}
Vì không có định lý toán học nào được phát lại bởi lượt kiểm toán này, `verum audit
--reflection-tower` luôn thoát với trạng thái `1` sau khi ghi
`target/audit-reports/reflection-tower.json`. Các chẩn đoán cấu trúc dương tính
không thể biến một báo cáo `structural_only` thành một cổng chứng minh đạt chuẩn.
:::

Sự phân biệt này quyết định cách sử dụng báo cáo. Nó phơi bày sự sai lệch
siêu dữ liệu, các vi phạm trần dấu vết và các suy thoái trong các phép tính
vô hướng được lấy mẫu. Nó không thể thiết lập một định lý phổ quát từ một
tập chỉ số hữu hạn, biến một trích dẫn thư mục tài liệu thành chứng minh, hay
vượt qua các định lý bất toàn của Gödel.

## Bắt đầu nhanh {#quick-start}

Mô hình hóa bước duyệt ổn định điểm bất động bị chặn được theo dõi qua các giai đoạn của tháp phản chiếu:

```verum
/// Fixed-point iteration modeling the bounded stability walk reported by the reflection tower.
fn step_toward_cap(level: Int, cap: Int) -> Int {
    if level < cap { level + 1 } else { cap }
}

fn main() {
    let mut stage = 0;
    let mut steps = 0;
    while stage < 4 {
        stage = step_toward_cap(stage, 4);
        steps = steps + 1;
    }
    assert_eq(stage, 4);
    assert_eq(steps, 4);
    print(f"reflection-tower stabilized at stage {stage} in {steps} steps");
}
```

## Gọi lệnh {#command-invocation}

```bash
# Bảng chẩn đoán dễ đọc cho người (đồng thời ghi báo cáo JSON)
verum audit --reflection-tower

# JSON schema v4 cho máy đọc trên stdout (đồng thời ghi báo cáo JSON)
verum audit --reflection-tower --format json
```

Cả hai chế độ đều ghi toàn bộ tải trọng JSON `schema_version: 4` vào
`target/audit-reports/reflection-tower.json` tương đối so với thư mục manifest
của dự án, xuất báo cáo đã định dạng ra stdout, rồi thoát với mã khác 0 kèm
chẩn đoán trỏ tới đường dẫn báo cáo đó.

## Bốn giai đoạn mô tả điều gì {#what-the-four-stages-describe}

`verum_kernel::reflection_tower::ReflectionStage` lưu giữ bốn bộ mô tả giai đoạn
có tên theo thứ tự chuẩn tắc, mỗi giai đoạn gắn với một thẻ `MsfsCitation`
lịch sử và đường dẫn kho ngữ liệu:

| Hàm tạo | Tên giai đoạn | Thẻ giai đoạn | Thẻ trích dẫn | Dữ liệu cấu trúc được kiểm tra | Điều gì không được thiết lập |
|---|---|---|---|---|---|
| `Base` | `REF^0` | `ref_0_base` | `base_footprint` | Các tiên đề ZFC theo từng quy tắc đã khai báo và dấu vết bản số bất khả đạt (`kernel_meta_soundness_holds()`). | Rằng các quy tắc nhân có thể suy diễn hoặc đúng đắn về ngữ nghĩa từ các giả định đó. |
| `StableUnderUniverseAscent` | `REF^≥1` | `ref_geq_1_stable` | `msfs_theorem_9_6_meta_stabilisation` | Dùng lại cờ dấu vết cơ sở cùng các bộ mô tả chỉ số lấy mẫu (`k ∈ {0, 1, 2, 3, 7, 42}`) và bước duyệt ổn định hữu hạn (`k ∈ 0..=10`). | Sự ổn định tại mọi chỉ số vũ trụ hoặc tương đương phạm trù của các lý thuyết nền. |
| `BoundedByOneInaccessible` | `REF^ω` | `ref_omega_bounded` | `msfs_theorem_8_2_reflective_tower_boundedness` | So sánh `max_inaccessible_required()` trên toàn bộ sổ đăng ký 7 quy tắc với trần đã cấu hình (`<= 3`). | Một định lý nhất quán tương đối cho toàn bộ tháp phản chiếu. |
| `AbsoluteBoundaryEmpty` | `REF^Abs` | `ref_abs_empty` | `msfs_theorem_5_1_afnt_alpha` | Ghi nhận cờ ranh giới hằng của mô hình (`true`) và đường dẫn trích dẫn lịch sử. | Sự không tồn tại của một đối tượng toán học thỏa mãn phát biểu gốc. |

Các tên API lịch sử như `ConstructiveMetaStabilisationWitness`,
`ConstructiveDischarge` và các trường chứa `discharge` vẫn được giữ lại để
tương thích với bên tiêu thụ. Các giá trị Boolean của chúng là quan sát vô hướng,
không phải phần tử cư ngụ của các mệnh đề do mô hình đặt tên. Các trường mang tính
thẩm quyền `proof_status: "structural_only"` và `discharges: false` luôn đi
kèm tường minh trên mọi giai đoạn và mọi mục mẫu.

## Các chỉ số lấy mẫu và bước duyệt ổn định hữu hạn {#sampled-indices-and-finite-stability-walk}

Khi `build_tower_report()` dựng một `ReflectionTowerReport`, nó đánh giá
`discharge_at_universe_index(k)` tại sáu chỉ số vũ trụ có thể tái lập:
`k ∈ {0, 1, 2, 3, 7, 42}`.

Với mỗi chỉ số lấy mẫu `k`:

1. `synthesize_witness(k)` xây dựng một `ConstructiveMetaStabilisationWitness` với
   `a_m_cls_is_meta_cls_holds = base_discharges()`,
   `b_pi_inf_inf_plus_1_equivalent = (k >= 1)` và
   `b_universe_ascent_with_theory_idempotence = (k >= 1)`.
2. `dispatch_intrinsic` đánh giá hai chẩn đoán vô hướng:
   `kernel_truncate_to_level(k, 0)` và
   `kernel_straightening_equivalence(k)`.
3. Với `k = 0`, `diagnostic_holds` bằng `base_discharges()`. Với `k >= 1`,
   `diagnostic_holds` đòi hỏi các cờ nhân chứng và cả hai quyết định nội tại
   đều thỏa mãn.

Song song đó, `walk_stability_up_to(10)` so sánh các chỉ số `k = 1..=10` với
bộ mô tả `k = 1` để kiểm tra xem các cờ vô hướng có giữ nguyên bất biến trên
khoảng hữu hạn đó hay không.

## Khối con `base_footprint` được nhúng {#embedded-basefootprint-sub-block}

Báo cáo JSON nhúng dấu vết 7 quy tắc `KernelRuleId` đã khai báo từ
`verum_kernel::zfc_self_recognition` dưới khóa `base_footprint`:

| Quy tắc (`KernelRuleId`) | Các tiên đề ZFC đã khai báo | Các bản số bất khả đạt đã khai báo |
|---|---|---|
| `K-Refine` | Separation, Replacement, Foundation | — |
| `K-Univ` | Replacement, Pairing, Union, PowerSet | `κ_1`, `κ_2` |
| `K-Pos` | Foundation, Separation | — |
| `K-Norm` | Foundation, Replacement, Separation | `κ_1` |
| `K-FwAx` | Pairing, Union, Separation | — |
| `K-Adj-Unit` | Replacement, Pairing, Union | `κ_1` |
| `K-Adj-Counit` | Replacement, Pairing, Union | `κ_1` |

Trên cả bảy quy tắc, phần hợp bao phủ sáu trên chín tiên đề ZFC
(`Pairing`, `Union`, `Separation`, `Replacement`, `Foundation`, `PowerSet`)
và hai cấp độ bất khả đạt (`κ_1`, `κ_2`), cho giá trị
`max_inaccessible_required: 2` (nằm trong trần `3`).

## Mẫu đầu ra văn bản thuần {#sample-plain-text-output}

Chạy `verum audit --reflection-tower` sẽ in ra bảng giai đoạn, các quan sát
số được lấy mẫu, số đếm tóm tắt và đường dẫn báo cáo:

```text
Reflection tower — structural diagnostics (no proof replay)
───────────────────────────────────────────────
  Legacy reflection claims and cited references; these observations are not certificates:

  Stage       Diagnostic  Reference                                         Corpus path
  ──────────  ─────────  ────────────────────────────────────────────────  ────────────────────────────────────────────────────────────
  REF^0       ✓ yes      base_footprint                                    kernel/zfc_self_recognition.rs
  REF^≥1      ✓ yes      msfs_theorem_9_6_meta_stabilisation               theorems/msfs/09_meta_classification/theorems_9_3_9_4_9_6.vr
  REF^ω       ✓ yes      msfs_theorem_8_2_reflective_tower_boundedness     theorems/msfs/08_bypass_paths/theorems_8_1_to_8_8.vr
  REF^Abs     ✓ yes      msfs_theorem_5_1_afnt_alpha                       theorems/msfs/05_afnt_alpha/theorem_5_1.vr

  Numeric observations (sampled at k = 0, 1, 2, 3, 7, 42):
  k       holds    a_m_cls         b_pi_∞,∞+1      b_univ_ascent   intrinsics
  ────────────────────────────────────────────────────────────────────────────────
  0       ✓ yes    true            false           false           trunc=true straight=true
  1       ✓ yes    true            true            true            trunc=true straight=true
  2       ✓ yes    true            true            true            trunc=true straight=true
  3       ✓ yes    true            true            true            trunc=true straight=true
  7       ✓ yes    true            true            true            trunc=true straight=true
  42      ✓ yes    true            true            true            trunc=true straight=true

  Max inaccessible-index required by current kernel: 2
  Stages discharged: 0/4; Constructive discharges held: 0/6

✗ Structural-only report: no reflection theorem has a statement-bound proof replay.

Report: target/audit-reports/reflection-tower.json
```

Hãy để ý sự tách biệt có chủ ý ở dòng tóm tắt: cả bốn giai đoạn và sáu
mẫu đều báo `✓ yes` cho chẩn đoán cấu trúc của chúng, trong khi
`Stages discharged: 0/4` và `Constructive discharges held: 0/6` xác nhận có
0 chứng minh được phát lại.

## Lược đồ JSON (`schema_version: 4`) {#json-schema-schemaversion-4}

`verum audit --reflection-tower --format json` ghi lược đồ sau ra cả
stdout và `target/audit-reports/reflection-tower.json`:

```json
{
  "schema_version": 4,
  "kernel_version": "0.1.0",
  "discipline": "reflection_structure_inspection",
  "proof_status": "structural_only",
  "structurally_consistent": true,
  "structurally_positive_stage_count": 4,
  "structurally_positive_sample_count": 6,
  "msfs_paper": "Sereda 2026 — The Moduli Space of Formal Systems",
  "load_bearing": false,
  "max_inaccessible_required": 2,
  "stages": [
    {
      "stage_name": "REF^0",
      "stage_tag": "ref_0_base",
      "msfs_citation": "base_footprint",
      "verum_corpus_path": "kernel/zfc_self_recognition.rs",
      "diagnostic_holds": true,
      "proof_status": "structural_only",
      "discharges": false
    }
  ],
  "constructive_discharges_at_sampled_indices": [
    {
      "universe_index": 0,
      "witness": {
        "a_m_cls_is_meta_cls": true,
        "b_pi_inf_inf_plus_1_equivalent": false,
        "b_universe_ascent_with_theory_idempotence": false
      },
      "kernel_truncate_to_level_holds": true,
      "kernel_straightening_equivalence_holds": true,
      "diagnostic_holds": true,
      "proof_status": "structural_only",
      "discharges": false
    }
  ],
  "discharged_stage_count": 0,
  "constructive_discharged_count": 0,
  "base_footprint": {
    "declared_footprint_within_ceiling": true,
    "zfc_axioms_required": [
      "Pairing",
      "Union",
      "Separation",
      "Replacement",
      "Foundation",
      "PowerSet"
    ],
    "inaccessibles_required": ["Kappa1", "Kappa2"],
    "rules": [
      {
        "rule": "K-Refine",
        "zfc_axioms": ["Separation", "Replacement", "Foundation"],
        "inaccessibles": [],
        "citation": "K-Refine = Separation + Replacement + Foundation; depth-stratification over comprehension (Yanofsky 2003)",
        "declared_footprint_within_ceiling": true
      }
    ]
  }
}
```

### Tham chiếu trường lược đồ {#schema-field-reference}

| Trường | Giá trị / Kiểu | Ý nghĩa |
|---|---|---|
| `schema_version` | `4` | Phiên bản lược đồ báo cáo hiện tại. |
| `discipline` | `"reflection_structure_inspection"` | Định danh quy chuẩn kiểm toán. |
| `proof_status` | `"structural_only"` | Không có chứng minh toán học nào được phát lại bởi lượt kiểm toán này. |
| `load_bearing` | `false` | Các chẩn đoán cấu trúc không giải tỏa các nghĩa vụ chứng minh đã nêu. |
| `structurally_consistent` | `bool` | `true` khi và chỉ khi cả bốn chẩn đoán giai đoạn đều thỏa mãn, cả sáu chỉ số lấy mẫu đều thỏa mãn và `walk_stability_up_to(10)` không báo sai lệch. |
| `structurally_positive_stage_count` | `0..=4` | Số lượng giai đoạn có `diagnostic_holds == true`. |
| `structurally_positive_sample_count` | `0..=6` | Số lượng chỉ số lấy mẫu có `diagnostic_holds == true`. |
| `discharged_stage_count` | `0` | Số giai đoạn đã giải tỏa chứng minh; không bao giờ là bí danh cho `structurally_positive_stage_count`. |
| `constructive_discharged_count` | `0` | Số mẫu đã giải tỏa chứng minh; không bao giờ là bí danh cho `structurally_positive_sample_count`. |
| `max_inaccessible_required` | `u32` | Chỉ số bất khả đạt được khai báo lớn nhất trong `KernelRuleId::full_list()`. |
| `stages[]` | mảng gồm 4 đối tượng | Mỗi đối tượng mang `stage_name`, `stage_tag`, `msfs_citation`, `verum_corpus_path`, `diagnostic_holds`, `proof_status: "structural_only"` và `discharges: false`. |
| `constructive_discharges_at_sampled_indices[]` | mảng gồm 6 đối tượng | Cờ nhân chứng theo từng chỉ số (`0, 1, 2, 3, 7, 42`), các giá trị boolean nội tại, `diagnostic_holds`, `proof_status: "structural_only"` và `discharges: false`. |
| `base_footprint.declared_footprint_within_ceiling` | `bool` | Liệu phần hợp dấu vết của cả 7 quy tắc đã khai báo có nằm trong ZFC + 2 bản số bất khả đạt hay không. |
| `base_footprint.rules[]` | mảng gồm 7 đối tượng | Danh sách tiên đề ZFC theo từng quy tắc, danh sách bản số bất khả đạt, trích dẫn và kiểm tra trần. |

## Ví dụ diễn giải thực hành {#worked-interpretation-examples}

### 1. Phân biệt tính nhất quán cấu trúc với giải tỏa chứng minh trong CI {#1-distinguishing-structural-consistency-from-proof-discharge-in-ci}

Một đường ống CI kiểm tra `target/audit-reports/reflection-tower.json` cần
đọc tình trạng cấu trúc và thẩm quyền chứng minh từ các trường tách biệt:

- `structurally_consistent == true` và
  `base_footprint.declared_footprint_within_ceiling == true` xác nhận rằng
  dấu vết 7 quy tắc đã khai báo nằm gọn trong `ZFC + 2·κ`, phép so sánh trần
  `max_inaccessible_required <= 3` thỏa mãn, và sáu chỉ số lấy mẫu cùng bước
  duyệt ổn định `0..=10` giữ nguyên tính nhất quán nội tại.
- `proof_status == "structural_only"`, `load_bearing == false` và
  `discharged_stage_count == 0` xác nhận rằng mã thoát `1` là đúng như kỳ vọng
  đối với một cổng tiếp nhận chứng minh: không có định lý phản chiếu nào được
  chứng minh khi chạy lệnh này.

### 2. Chẩn đoán vi phạm trần dấu vết hoặc suy thoái nội tại {#2-diagnosing-a-footprint-ceiling-or-intrinsic-regression}

Nếu `structurally_consistent` chuyển về `false`, hãy kiểm tra báo cáo từ trên xuống:

1. Kiểm tra `base_footprint.declared_footprint_within_ceiling` và từng mục quy tắc
   trong `base_footprint.rules[]`. Một quy tắc mới thêm vào vượt quá trần `ZFC + 2·κ`
   sẽ lật `REF^0` (`base_discharges()`) và `REF^≥1` sang
   `diagnostic_holds: false`.
2. Kiểm tra `max_inaccessible_required`. Vượt quá `3` sẽ lật `REF^ω`
   (`omega_bounded_discharges()`) sang `diagnostic_holds: false`.
3. Kiểm tra `constructive_discharges_at_sampled_indices[]` để tìm
   `kernel_truncate_to_level_holds: false` hoặc
   `kernel_straightening_equivalence_holds: false`, điều này chỉ ra một thay đổi
   trong `verum_kernel::intrinsic_dispatch` thay vì một vi phạm dấu vết.

### 3. Tại sao `k = 0` có `b_* = false` trong khi `diagnostic_holds = true` {#3-why-k-0-has-b-false-while-diagnosticholds-true}

Tại `k = 0`, các cờ nhân chứng `b_pi_inf_inf_plus_1_equivalent` và
`b_universe_ascent_with_theory_idempotence` nhận giá trị `false` theo thiết kế
vì quy ước bộ mô tả chỉ bật nhánh chỉ số dương với `k >= 1`.
Hàng `k = 0` vẫn báo `diagnostic_holds: true` khi `base_discharges()` thỏa mãn.

## Ranh giới tin cậy {#trust-boundary}

`VerificationVerdict::StructuralOnly` ngăn quá trình tổng hợp kiểm toán (như
`verum audit --bundle`) thăng cấp các chẩn đoán cấu trúc dương tính thành
các chứng minh đã được giải tỏa. Một chứng chỉ bản địa được chấp nhận cho một
phát biểu không liên quan nào đó không thể giải tỏa các nghĩa vụ phản chiếu còn lại này.

Để thiết lập bất kỳ khẳng định toán học có tên nào, hãy cung cấp phát biểu hình thức
chính xác, toàn bộ các giả định và một hạng tử chứng minh được kiểm tra đối chiếu
với phát biểu đó. Lộ trình chứng minh bản địa phát lại các phán đoán đóng bằng các bộ
kiểm tra phép thế và chuẩn hóa trong `verum_proof`. Chứng nhận ở mức mã nguồn
còn đòi hỏi phép chi tiết hóa trung thực của khai báo mã nguồn được chọn.
Không lộ trình nào suy ra một siêu định lý bên ngoài từ các cờ của mô hình phản chiếu.

Mô hình chẩn đoán nằm trong `crates/verum_kernel/src/reflection_tower.rs`
(tiêu thụ `crates/verum_kernel/src/zfc_self_recognition.rs`); phần tuần tự hóa CLI,
phát báo cáo và hành vi mã thoát nằm trong
`crates/verum_cli/src/commands/audit.rs`.

## Tài liệu liên quan {#related-documentation}

- [Kiểm toán tính trung thực chứng minh](./proof-honesty.md): hình dạng thân chứng minh và bảng kê bằng chứng.
- [Xuất chứng minh](./proof-export.md): tương ứng mã nguồn và các ranh giới chứng chỉ.
- [Nhân tin cậy](./trusted-kernel.md): bộ đăng ký dấu vết 7 quy tắc Tầng C và vị từ tính đúng đắn siêu lý thuyết.
- [Bản đồ mô-đun nhân](./kernel-module-map.md): các bề mặt kiểm chứng và kiểm toán tách biệt.
- [Giao thức kiểm toán](../architecture-types/audit-protocol.md): cách diễn giải các báo cáo theo từng cổng.
