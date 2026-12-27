---
sidebar_position: 10
title: "Kiểm chứng bằng bộ chứng minh ngoài"
description: "Phạm vi, các giả định và mức độ bao phủ backend của các lược đồ quy tắc nhân được xuất."
locale: "vi"
canonicalId: "architecture/external-prover-verification"
canonicalSha256: "b4573fe347d66857"
slug: "/vi/docs/architecture/external-prover-verification"
---

# Kiểm chứng bằng bộ chứng minh ngoài {#external-prover-verification}

Verum xuất một phán đoán định kiểu trừu tượng để phục vụ việc rà soát từ bên
ngoài. Lean và Coq có thể kiểm tra xem kết luận của một quy tắc có suy ra được
từ các tiền đề đã nêu hay không bằng cách áp dụng hàm tạo tương ứng của phán
đoán đó. Ví dụ, quy tắc áp dụng hàm nhận bằng chứng rằng hàm có kiểu hàm phụ
thuộc và đối số của nó có kiểu miền xác định. Quy tắc kết luận rằng phép áp
dụng có kiểu miền giá trị với đối số được thế vào biến ràng buộc.

Kết quả này liên quan đến định nghĩa định kiểu trong tệp được xuất. Việc chứng
minh Rust kiểm tra các tiền đề đó đòi hỏi một chứng minh tương ứng cho bộ kiểm
tra thực thi. Việc liên hệ phán đoán đó với mã nguồn Verum cũng đòi hỏi sự
chứng minh cho quá trình phân tích cú pháp và tinh chế. [Quy trình kiểm chứng](./verification-pipeline.md)

## Bắt đầu nhanh {#quick-start}

Kiểm chứng cục bộ một mệnh đề đơn điệu đúng đắn thông qua quy trình SMT của Verum trước khi chạy bộ kiểm toán bộ chứng minh ngoài:

```verum
/// Sound arithmetic implication that both Verum's SMT pipeline and external checkers agree on.
theorem nonneg_sum_monotone(x: Int, y: Int)
    requires x >= 0 && x <= 10000 && y >= 0 && y <= 10000
    ensures x + y >= x && x + y >= y
{
    proof by auto
}

fn main() {
    let x = 15;
    let y = 27;
    assert(x + y >= x && x + y >= y);
    print(f"external-prover check ok: {x} + {y} = {x + y}");
}
```

## Phạm vi bao phủ quy tắc {#rule-coverage}

Sổ đăng ký quy tắc trong Rust và danh mục Verum tại
`core/verify/kernel_soundness/` mô tả 38 định danh quy tắc.

| Trạng thái trong danh mục | Số quy tắc | Ý nghĩa |
|---|---:|---|
| `Proved` | 21 | Các mô hình Lean và Coq có dẫn xuất cục bộ của quy tắc được khai báo từ các tiền đề của nó. |
| `UnverifiedFrameworkReference` | 7 | Một quy tắc cấu trúc có dẫn xuất lược đồ cục bộ và một trích dẫn riêng biệt. Tính khả dụng của kết quả được trích dẫn vẫn chưa được kiểm chứng. |
| `Unsupported` | 5 | Nhân thực thi từ chối phép toán hoặc không có quy tắc nào cho phép suy diễn đã nêu. Bản xuất lược bỏ quy tắc suy diễn này. |
| `ModelUnavailable` | 5 | Phép kiểm tra gốc đòi hỏi thông tin không có trong mô hình. Bản xuất lược bỏ quy tắc suy diễn này. |
| `Admitted` | 0 | Trình xuất ghi lại lý do cho nghĩa vụ chưa được giải quyết và lược bỏ định lý của nó. |

Bảy trích dẫn đi kèm với các quy tắc hình thành hàm phụ thuộc, giới thiệu
lambda, áp dụng hàm, hình thành kiểu cặp phụ thuộc, ghép cặp và hai phép chiếu.
Các bổ đề quy tắc tương ứng trong Lean và Coq sử dụng các hàm tạo cục bộ. Một
bộ kiểm tra chứng minh liệt kê các phụ thuộc của các bổ đề đó sẽ thấy các khai
báo mà chúng sử dụng. Các định danh khung và trích dẫn thư mục có sẵn trong báo
cáo tin cậy. [Tiên đề khung](../verification/framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

Năm mục `Unsupported` bao gồm các trường hợp từ chối riêng biệt.

| Quy tắc | Lý do lược bỏ |
|---|---|
| `K_HComp`, `K_Glue` | Bộ kiểm tra gốc từ chối phép hợp thành và phép dán vì các kiểm tra biên và tính nhất quán của chúng chưa khả dụng. |
| `K_Smt` | Một phong bì bộ giải mờ không cung cấp tái cấu trúc đã kiểm tra. Nhân chứng minh từ chối nó ngay cả khi nhận diện được thẻ bộ giải. |
| `K_Eps_Mu`, `K_Round_Trip` | Không có quy tắc gốc nào cho phép chuyển một kiểu tùy ý từ một enactment sang một articulation hoặc gán một kiểu được khôi phục chỉ dựa trên khẳng định round-trip. |

Đối với `ModelUnavailable`, sự khác biệt thể hiện rõ tại điểm vào gốc. Một
tham chiếu tiên đề lấy kiểu của nó từ sổ đăng ký tiên đề. Hình thành kiểu quy
nạp cần sổ đăng ký khai báo và các kiểm tra tham số. Tính dương (positivity) cần
phân tích các đối số hàm tạo, và phép loại trừ kiểm tra các nhánh đối chiếu với
khai báo đã đăng ký. Hình thành tinh chế omega kiểm tra cận thứ tự trên độ sâu
tình thái (modal depth). Mô hình thiếu các phán đoán đó cho `K_FwAx`,
`K_Inductive`, `K_Pos`, `K_Elim` và `K_Refine_Omega`. Việc lược bỏ một quy tắc
suy diễn vẫn cho phép bản xuất mô tả cú pháp hạng tử cho phép toán đó.

## Những gì từng backend kiểm tra {#what-each-backend-checks}

| Backend | Phạm vi |
|---|---|
| Lean 4 | Mã hóa các lược đồ được hỗ trợ dưới dạng quan hệ quy nạp `Typing`. Các bổ đề theo từng quy tắc áp dụng các hàm tạo của nó. |
| Coq / Rocq | Mã hóa các lược đồ được hỗ trợ dưới dạng quan hệ quy nạp `Typing` và kiểm tra chứng minh hàm tạo của các bổ đề tương ứng. |
| Isabelle/HOL | Kiểm tra chín quy tắc cấu trúc cho biến, vũ trụ (universe), hàm phụ thuộc và cặp phụ thuộc. Phạm vi chứng minh của nó kết thúc ở phân mảnh đó. |
| Cubical Agda | Biểu diễn danh mục quy tắc và ghi lại các trích dẫn cùng các phần lược bỏ. Nó không cung cấp chứng minh định kiểu theo từng quy tắc. |

Đối với phép giới thiệu tinh chế, các tiền đề được khai báo bao gồm một bằng
chứng của vị từ được khởi tạo tại giá trị đề xuất. Đối với phép loại trừ thương
(quotient elimination), chúng bao gồm bằng chứng rằng hàm xử lý nhánh tôn trọng
quan hệ. Đối với phép hội tình thái (modal conjunction), mọi thành phần đều có
một tiền đề định kiểu và kết luận có loại (sort) `Prop`. Tính đúng đắn của phép
thế, sự tương ứng của các tiền đề này với Rust, và tính nhất quán của toàn bộ
phép tính là các nghĩa vụ siêu lý thuyết riêng biệt.

## Chạy các kiểm toán {#running-the-audits}

Trong bản sao mã nguồn của Verum, hãy chạy các lệnh sau từ thư mục dự án
`core/` với CLI Verum nằm trong `PATH` của bạn. Lệnh đầu tiên báo cáo phạm vi
bao phủ được khai báo và xuất các tệp Lean và Coq vào
`target/audit-reports/kernel-soundness/`. Các mục `backend_models` trong JSON
của nó đếm số dẫn xuất lược đồ định kiểu trên toàn bộ 38 quy tắc trong danh mục.
Lean và Coq mỗi bên bao phủ 28, Isabelle bao phủ 9 và Agda bao phủ 0. Các
trường thẩm quyền có giá trị `external_replay: "not_run"` và
`implementation_correspondence: "not_established"`. Lệnh thứ hai liệt kê các
phân loại, trích dẫn và lý do lược bỏ.

```bash
verum audit --kernel-soundness --format json
verum audit --trust-extension-report --format json
```

`--external-prover-replay` tái tạo các tệp Lean (`KernelSoundness.lean`),
Coq (`kernel_soundness.v`), và Isabelle (`KernelSoundness.thy`) trong
`target/audit-reports/kernel-soundness/`, sau đó gọi Lean thông qua
`lake build`, Coq thông qua `coqc`, và Isabelle thông qua `isabelle build`.
`--backend` chấp nhận `lean`, `coq`, `isabelle`, hoặc `all`, và mặc định chạy
cả ba backend có thể phát lại. Với `--format json`, trình điều khiển cũng ghi
`target/audit-reports/kernel-soundness/external-prover-replay.json`. Hãy cài
đặt phiên bản Lean được nêu trong `verification/external/lean/lean-toolchain`.
Danh mục Agda tại `verification/external/agda/KernelSoundness.agda` nằm ngoài
quy trình phát lại bằng CLI này.

```bash
verum audit --external-prover-replay --backend lean
verum audit --external-prover-replay --strict --format json
```

| Kết luận phát lại JSON | Cách diễn giải |
|---|---|
| `SchemaElaborated` | Công cụ đã chấp nhận lược đồ được sinh ra theo các định nghĩa và giả định của đích. |
| `IouOnly` | Trình điều khiển phát lại báo cáo một dấu hiệu thừa nhận tường minh. |
| `HardError` | Quá trình phát lại thất bại. Báo cáo bao gồm đầu ra chẩn đoán. |
| `NotAvailable` | Không tìm thấy công cụ được chọn hoặc dự án của nó. Với `--strict`, điều này làm lệnh thất bại. |

Bản tóm tắt JSON phân biệt `execution_passes` với
`schema_elaboration_complete`. Ví dụ, một bộ chứng minh bị thiếu có thể chỉ
mang tính khuyến cáo trong khi vẫn để việc tinh chế lược đồ ở trạng thái chưa
hoàn tất. Hãy đọc các trường phạm vi cùng với kết quả tiến trình. Trình điều
khiển báo cáo `axiom_dependencies: "not_inspected"` và
`implementation_correspondence: "not_established"`.

Để so sánh quyết định thực thi trên một tập chứng chỉ, hãy sử dụng bộ kiểm tra
đối chiếu. Nó so sánh việc Rust và Lean chấp nhận hay từ chối đối với từng đầu
vào trong bộ kiểm thử. Kết quả của nó áp dụng cho các chứng chỉ đã được kiểm
chứng. [Bộ kiểm tra đối chiếu Lean](./differential-lean-checker.md)
