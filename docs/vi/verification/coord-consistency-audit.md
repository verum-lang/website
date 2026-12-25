---
title: Kiểm toán nhất quán tọa độ + tính đúng đắn khuôn khổ
sidebar_position: 19
description: "Tài liệu Verum: Kiểm toán nhất quán tọa độ + tính đúng đắn khuôn khổ."
locale: "vi"
canonicalId: "verification/coord-consistency-audit"
canonicalSha256: "f77e6a2b6c646b53"
slug: "/vi/docs/verification/coord-consistency-audit"
---

# Kiểm toán nhất quán tọa độ + tính đúng đắn khuôn khổ {#coord-consistency-framework-soundness-audits}

Các lệnh con này kiểm tra cú pháp khai báo và siêu dữ liệu khuôn khổ.
Chúng không chứng minh mệnh đề, không thiết lập tính nhất quán và
không thay thế việc kiểm tra chứng minh.

| Kiểm toán | Đầu vào | Nội dung phát hiện |
|---|---|---|
| `verum audit --framework-soundness` | Cú pháp mệnh đề tiên đề công khai | Hằng `true` và các phép hội chỉ cấu thành hoàn toàn từ `true` |
| `verum audit --coord-consistency` | Trích dẫn khuôn khổ và chú thích kiểm chứng | Các chú thích kiểm chứng không có phả hệ khuôn khổ được ghi nhận, cùng các phân loại tọa độ |

Cả hai lệnh đều hỗ trợ đầu ra văn bản và JSON trên đầu ra chuẩn. Hãy
chuyển hướng JSON khi cần lưu thành tệp báo cáo. Lệnh kiểm toán tọa độ
sẽ thất bại khi có hàng thiếu khuôn khổ; lệnh kiểm toán khuôn khổ báo
cáo các phân loại mà không thất bại trên các trình giữ chỗ.

## `verum audit --framework-soundness` {#verum-audit-framework-soundness}

Duyệt qua mọi `public axiom` trong dự án và phân loại **mệnh đề** của
nó (phép hội `requires`-AND-`ensures` của trình phân tích cú pháp được
lưu trên `AxiomDecl::proposition: Heap<Expr>`):

| Phân loại | Định nghĩa | Ý nghĩa |
|---|---|---|
| `sound` | mệnh đề không phải là hằng `true` hay phép hội cấu thành hoàn toàn từ `true` | Là một phân loại cú pháp; tính đúng và tính nhất quán chưa được thiết lập |
| `trivial-placeholder` | mệnh đề chỉ là `Literal::Bool(true)` (hoặc chuỗi AND của các hằng `true`) | Mệnh đề không mang khẳng định nào vượt quá `true`; hãy rà soát ý nghĩa dự kiến |

Bản triển khai là `expr_is_trivially_true` trong
`crates/verum_cli/src/commands/audit.rs`. Nó không gọi các phép kiểm
tra `AxiomRegistry::register` của nhân. Ngay cả hằng `false` cũng nhận
phân loại `sound` vì nó không phải biểu thức `true` tầm thường; nhãn đó
không phải là phán quyết chứng minh.

### Đầu ra minh họa {#illustrative-output}

```text
$ verum audit --framework-soundness
--> Framework-soundness audit (corpus-side K-FwAx light gate)
scanned 33 files, 85 axioms classified
  sound                   38
  trivial_placeholder     47

trivial-placeholder axioms (consider strengthening or promoting to @theorem):
  msfs_definition_7_5_lawvere_scope                            [msfs] in theorems/msfs/07_five_axis/...
  msfs_theorem_5_1_proof_template                              [msfs] in theorems/msfs/05_afnt_alpha/...
  ... (etc.)
```

### Lược đồ JSON (v1) {#json-schema-v1}

```jsonc
{
  "schema_version": 1,
  "scanned_files": 33,
  "total_axioms": 85,
  "totals": {
    "sound": 38,
    "trivial_placeholder": 47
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

Thu thập tọa độ theo từng khai báo từ các trích dẫn khuôn khổ và chú
thích kiểm chứng bằng `invert_to_per_theorem`. Nó so sánh mỗi tọa độ
được báo cáo với tọa độ trần của khuôn khổ được trích dẫn và phân loại
các trích dẫn bị thiếu:

| Phân loại | Định nghĩa | Ý nghĩa |
|---|---|---|
| `consistent` | `inferred_nu` khớp với ν trần của khuôn khổ được trích dẫn cao nhất | ν của định lý hoàn toàn đến từ các trích dẫn khuôn khổ |
| `verify-lift` | `inferred_nu` khác với tọa độ trần của khuôn khổ được suy diễn | Báo cáo sai khác tọa độ suy ra từ chú thích; không kiểm tra chứng minh |
| `missing-framework` | Định lý có `@verify(...)` nhưng **không có** trích dẫn `@framework(...)` | **Vi phạm** — khẳng định của định lý không có phả hệ khuôn khổ được ghi nhận |

Phần kiểm toán siêu dữ liệu vẫn tách biệt khỏi việc kiểm tra chứng minh.
`infer_with_full_context` trong `crates/verum_kernel/src/infer.rs` mang
tọa độ định lý xuyên qua các nghĩa vụ định kiểu đệ quy và kiểm tra từng
tham chiếu tiên đề khi cả hai tọa độ đều khả dụng. Các định nghĩa trong
suốt giữ lại yêu cầu trích dẫn mạnh nhất của kiểu và thân của chúng, vì
vậy một bí danh không thể xóa bỏ yêu cầu đó. Các tiên đề không chú
thích và các bên gọi không có tọa độ định lý không nhận phép kiểm tra
chính sách tọa độ này; chỉ riêng phân loại kiểm toán không thiết lập
tính hợp lệ của chứng minh.

### Đầu ra minh họa {#illustrative-output-1}

```text
$ verum audit --coord-consistency
--> Coord-consistency audit (corpus-side supremum-of-cited-coords gate)
scanned 33 files, 219 per-theorem-coord rows + 0 no-citation @verify items
  consistent           84
  verify_lift          135
  missing_framework    0
```

Trình duyệt thoát với mã 1 nếu tìm thấy bất kỳ hàng `missing_framework`
nào.

### Đọc các phân loại {#reading-the-classifications}

- `consistent` có nghĩa là tọa độ được báo cáo khớp với tọa độ trần của
  khuôn khổ được trích dẫn. Đây không phải là kết quả xác nhận tính hợp
  lệ của định lý.
- `verify-lift` ghi nhận một sai khác tọa độ gắn với chiến lược kiểm
  chứng. Chỉ riêng chú thích không giải quyết được các nghĩa vụ chứng
  minh của nó.
- `missing-framework` có nghĩa là một khai báo có chú thích kiểm chứng
  nhưng không có trích dẫn khuôn khổ. Đây là vi phạm chính sách phả hệ,
  không phải bằng chứng cho thấy mệnh đề là sai.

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
* **[`verum audit --coord`](./msfs-coord)** — tọa độ MSFS
  `(Framework, ν, τ)` theo từng định lý (lớp nền mà phép kiểm toán này
  xác thực).
* **[`verum audit --coherent`](./actic-dual)** — tính nhất quán vận hành
  (tương ứng α-cert ⟺ ε-cert).
* **[Nhân tin cậy](./trusted-kernel)** — lõi LCF + cổng tiếp nhận
  `K-FwAx` tại mô-đun `axiom`.
