---
title: Kiểm toán nhất quán tọa độ + tính đúng đắn khuôn khổ
sidebar_position: 19
description: "Tài liệu Verum: Kiểm toán nhất quán tọa độ + tính đúng đắn khuôn khổ."
locale: "vi"
canonicalId: "verification/coord-consistency-audit"
canonicalSha256: "f4527f260fa2a501"
slug: "/vi/docs/verification/coord-consistency-audit"
---

# Kiểm toán nhất quán tọa độ + tính đúng đắn khuôn khổ {#coord-consistency-framework-soundness-audits}

Các lệnh con này kiểm tra cú pháp khai báo và siêu dữ liệu khuôn khổ.
Chúng không chứng minh mệnh đề, không thiết lập tính nhất quán và
không thay thế việc kiểm tra chứng minh.

| Kiểm toán | Đầu vào | Nội dung phát hiện |
|---|---|---|
| `verum audit --framework-soundness` | Cú pháp mệnh đề tiên đề và tính trung thực hợp đồng | Các trình giữ chỗ hằng `true`, phản hồi lặp `requires == ensures` hoặc tiền điều kiện mâu thuẫn, và lỗi phân tích cú pháp |
| `verum audit --coord-consistency` | Trích dẫn khuôn khổ và chú thích kiểm chứng | Các chú thích kiểm chứng không có phả hệ khuôn khổ được ghi nhận, cùng các phân loại tọa độ |

Cả hai lệnh đều hỗ trợ đầu ra văn bản và JSON trên đầu ra chuẩn. Hãy
chuyển hướng JSON khi cần lưu thành tệp báo cáo. Lệnh kiểm toán tọa độ
sẽ thất bại khi có hàng thiếu khuôn khổ; lệnh kiểm toán khuôn khổ sẽ
thất bại khi có lỗi phân tích cú pháp (các tệp `.vr` không phân tích được
không bao giờ bị bỏ qua âm thầm) và báo cáo các phân loại tiên đề mà không
thất bại trên các trình giữ chỗ.

## Bắt đầu nhanh {#quick-start}

Kiểm chứng một bất biến thứ tự bậc bắc cầu đại diện cho các tính chất nhất quán được kiểm tra bởi `verum audit --coord-consistency`:

```verum
/// Coordinate monotonicity invariant checked alongside framework-soundness audits.
theorem monotonic_rank(lo: Int, mid: Int, hi: Int)
    requires lo <= mid && mid <= hi
    ensures lo <= hi
{
    proof by auto
}

fn main() {
    let lo = 1;
    let mid = 3;
    let hi = 7;
    assert(lo <= mid && mid <= hi && lo <= hi);
    print(f"coord-consistency rank chain: {lo} <= {mid} <= {hi}");
}
```

## `verum audit --framework-soundness` {#verum-audit-framework-soundness}

Duyệt qua mọi khai báo `axiom` trong dự án và phân loại mệnh đề cùng
các mệnh đề hợp đồng của nó thông qua `check_axiom_honesty` và
`expr_is_trivially_true`:

| Phân loại | Khóa JSON `totals` | Định nghĩa | Ý nghĩa |
|---|---|---|---|
| `sound` | `sound` | Mệnh đề không tầm thường, không lặp lại giả thiết hay tiền điều kiện mâu thuẫn | Là một phân loại cú pháp; tính đúng và tính nhất quán chưa được thiết lập |
| `trivial-placeholder` | `trivial_placeholder` | Mệnh đề là `true` (hoặc một chuỗi `&&` gồm các hằng `true`) hoặc bị gắn cờ là hợp đồng tầm thường | Mệnh đề không mang khẳng định nào vượt quá `true`; hãy rà soát ý nghĩa dự kiến |
| `tautological-echo` | `tautological_echo` | `requires == ensures` (lặp lại giả thiết) hoặc các mệnh đề `requires` mâu thuẫn nhau | Tiên đề đúng một cách rỗng tuếch theo hình dạng hợp đồng; hãy tăng cường hoặc phát biểu lại nó |

Bản triển khai nằm trong `crates/verum_cli/src/commands/audit.rs`
(`audit_framework_soundness_with_format` và `expr_is_trivially_true`), gọi tới
`verum_verification::contract_honesty::check_axiom_honesty`. Nó không gọi các
phép kiểm tra `AxiomRegistry::register` của nhân. Ngay cả hằng `false` cũng nhận
phân loại `sound` vì nó không phải biểu thức `true` tầm thường hay phép lặp giả
thiết; nhãn đó không phải là phán quyết chứng minh.

### Đầu ra minh họa {#framework-soundness-output}

```text
$ verum audit --framework-soundness
--> Framework-soundness audit (corpus-side K-FwAx light gate)
scanned 33 files (33 parsed, 0 parse errors), 85 axioms classified
  sound                   38
  trivial_placeholder     47
  tautological_echo       0

trivial-placeholder axioms (consider strengthening or promoting to theorem):
  msfs_definition_7_5_lawvere_scope                            [msfs] in theorems/msfs/07_five_axis/...
  msfs_theorem_5_1_proof_template                              [msfs] in theorems/msfs/05_afnt_alpha/...
  ... (etc.)
```

### Lược đồ JSON (v2) {#json-schema-v2}

```jsonc
{
  "schema_version": 2,
  "scanned_files": 33,
  "parsed_files": 33,
  "parse_errors": 0,
  "parse_error_details": [],
  "total_axioms": 85,
  "totals": {
    "sound": 38,
    "trivial_placeholder": 47,
    "tautological_echo": 0
  },
  "rows": [
    {
      "name": "msfs_theorem_5_1_proof_template",
      "kind": "trivial-placeholder",
      "framework_lineage": "msfs",
      "file": "theorems/msfs/05_afnt_alpha/theorem_5_1.vr"
    }
    // ...
  ]
}
```

### Diễn giải các hàng giữ chỗ {#interpreting-placeholder-rows}

Một trình giữ chỗ (placeholder) có thể đánh dấu một định nghĩa, một
trích dẫn nguồn hoặc một ranh giới tin cậy dự kiến. Tên hoặc trích dẫn
của nó không thiết lập định luật toán học liên quan. Một dấu đánh dấu
có mệnh đề là `true` chỉ chứng minh được `true`. Trước khi khẳng định
định luật, hãy phát biểu mệnh đề thực sự của nó và cung cấp bằng chứng
đã kiểm tra hoặc một giả định tường minh đã được rà soát.

## `verum audit --coord-consistency` {#verum-audit-coord-consistency}

Trong kết quả `verum audit --coord --format json` (lược đồ 3), `frameworks[].origin` cho biết nguồn gốc của từng nhãn. Nếu mọi tham chiếu đều có nguồn `catalogue`, `per_theorem[].dependency_max` chứa giá trị ν lớn nhất trong các tham chiếu dưới dạng chuỗi. `inferred_nu` còn tính cả `@verify` khi lấy giá trị lớn nhất. `inferred_tau` là phép hội của các giá trị τ được tham chiếu.

Chỉ cần một tham chiếu có nguồn `unregistered` hoặc `meta_classifier` thì cả ba trường đều có giá trị `null`, ngay cả khi có `@verify`. `--coord-consistency` chỉ tính mỗi hàng vào một bộ đếm.

| Phân loại | Định nghĩa | Ý nghĩa |
|---|---|---|
| `consistent` | `dependency_max ≠ null`, `inferred_nu = dependency_max` | Chiến lược giữ nguyên giá trị lớn nhất |
| `verify_lift` | `inferred_nu > dependency_max` | Chiến lược làm tăng giá trị lớn nhất |
| `unclassified` | `unregistered` / `meta_classifier` | Chỉ để tham khảo. Hãy kiểm tra các nhãn được trích dẫn |
| `missing_framework` | Định lý có `@verify(...)` nhưng **không có** trích dẫn `@framework(...)` | **Vi phạm** — khẳng định của định lý không có phả hệ khuôn khổ được ghi nhận |

Phần kiểm toán siêu dữ liệu vẫn tách biệt khỏi việc kiểm tra chứng minh.
`infer_with_full_context` trong `crates/verum_kernel/src/infer.rs` mang
tọa độ định lý xuyên qua các nghĩa vụ định kiểu đệ quy và kiểm tra từng
tham chiếu tiên đề khi cả hai tọa độ đều khả dụng. Các định nghĩa trong
suốt giữ lại yêu cầu trích dẫn mạnh nhất của kiểu và thân của chúng, vì
vậy một bí danh không thể xóa bỏ yêu cầu đó. Các tiên đề không chú
thích và các bên gọi không có tọa độ định lý không nhận phép kiểm tra
chính sách tọa độ này; chỉ riêng phân loại kiểm toán không thiết lập
tính hợp lệ của chứng minh.

### Đầu ra minh họa {#coord-consistency-output}

Các trường trích từ hai báo cáo

`verum audit --coord --format json`

```json
{
  "schema_version": 3,
  "frameworks": [
    {"framework": "diakrisis", "origin": "meta_classifier"},
    {"framework": "owl2_fs", "origin": "catalogue"}
  ],
  "per_theorem": [
    {
      "frameworks_cited": ["owl2_fs"],
      "verify_strategy": "fast",
      "dependency_max": "1",
      "inferred_nu": "2",
      "inferred_tau": true,
      "minimum_depth": null,
      "minimum_status": "unproven"
    },
    {
      "frameworks_cited": ["diakrisis", "owl2_fs"],
      "verify_strategy": "fast",
      "dependency_max": null,
      "inferred_nu": null,
      "inferred_tau": null,
      "minimum_depth": null,
      "minimum_status": "unproven"
    }
  ]
}
```

`verum audit --coord-consistency --format json`

```json
{
  "schema_version": 2,
  "totals": {
    "consistent": 0,
    "verify_lift": 1,
    "unclassified": 1,
    "missing_framework": 0
  }
}
```

Trình duyệt thoát với mã 1 nếu tìm thấy bất kỳ hàng `missing_framework`
nào.

### Đọc các phân loại {#reading-the-classifications}

Mỗi hàng trong `per_theorem` đều có `minimum_depth: null` và `minimum_status: "unproven"`. Để xác nhận độ sâu nhỏ nhất, cần có một nhân chứng chung ở độ sâu đó và chứng minh rằng không có nhân chứng chung ở bất kỳ độ sâu nào nhỏ hơn.

Cho `k` là số tự nhiên bất kỳ, `n` là độ sâu và `w` là giá trị Boolean. Đặt `P(n,w) = (w = false ∨ k ≤ n)` và `Q(n,w) = (w = true)`. Ở độ sâu 0, `false` thỏa mãn P và `true` thỏa mãn Q. Chỉ `true` mới có thể là nhân chứng chung, do đó độ sâu chung nhỏ nhất là `k`, kể cả khi `k = 0`.

## Mẫu cổng CI {#ci-gate-pattern}

Cả hai phép kiểm toán đều tích hợp vào `Makefile` phía kho ngữ liệu:

```makefile
.PHONY: audit-framework-soundness
audit-framework-soundness:
    $(VERUM) audit --framework-soundness --format json > audit-reports/framework-soundness.json
    @$(VERUM) audit --framework-soundness | head -5

.PHONY: audit-coord-consistency
audit-coord-consistency:
    $(VERUM) audit --coord-consistency --format json > audit-reports/coord-consistency.json
    @$(VERUM) audit --coord-consistency | head -10
```

`audit-coord-consistency` trả về mã thoát khác 0 khi có bất kỳ vi phạm
nào — `make audit-coord-consistency` làm thất bại quá trình dựng.
`audit-framework-soundness` xuất báo cáo nhưng không làm thất bại (tập
hợp `trivial-placeholder` được kỳ vọng là khác 0 trên một kho ngữ liệu
chứa các dấu đánh dấu như vậy).

## Các bề mặt liên quan {#related-surfaces}

* **[Kiểm toán trung thực chứng minh](./proof-honesty.md)** — trình duyệt
  `verum audit --proof-honesty` dùng để phân loại hình dạng thân chứng minh.
* **[`verum audit --coord`](./msfs-coord.md)** — tọa độ MSFS
  `(Framework, ν, τ)` theo từng định lý (lớp nền mà phép kiểm toán này
  xác thực).
* **[`verum audit --coherent`](./coherence.md)** — tính nhất quán vận hành
  (tương ứng α-cert ⟺ ε-cert).
* **[Nhân tin cậy](./trusted-kernel.md)** — lõi LCF + cổng tiếp nhận
  `K-FwAx` tại mô-đun `axiom`.
