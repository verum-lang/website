---
sidebar_position: 8
title: "Kho chứng minh"
description: "Cách các kho chứng minh quy mô lớn được cấu trúc trên Verum — bố cục, phân tầng, theo dõi trạng thái, CI cổng phát hành."
locale: "vi"
canonicalId: "verification/proof-corpora"
canonicalSha256: "3fa32dfc968163ba"
slug: "/vi/docs/verification/proof-corpora"
---

# Kho chứng minh {#proof-corpora}

Hạ tầng kiểm chứng của Verum — cơ chế điều phối phân tầng `@verify(...)`, quy
kết tiên đề `@framework(name, "citation")`, `verum_kernel` theo phong cách LCF,
`verum audit --framework-axioms`, `verum audit --proof-honesty`, và
`verum check-proof` — được thiết kế để hỗ trợ **bất kỳ** kho chứng minh quy mô
lớn nào.

Trang này mô tả diện mạo của một kho chứng minh trên Verum: bố cục cog của nó,
cách nó phân tầng các định lý theo mức độ tin cậy, các bản kiểm kê kiểm toán
được thực thi trong CI, và quy trình công bố giúp mọi giả định tin cậy và chứng
chỉ luôn phát lại được.

## Bắt đầu nhanh {#quick-start}

Chạy một tệp kho chứng minh phân tầng tối giản chứa một bổ đề cơ sở và một định lý suy diễn được kiểm chứng cùng nhau:

```verum
/// Stratified corpus building block: a base lemma reused by a higher-layer corollary.
lemma nonneg_add_one(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 1 >= 1
{
    proof by auto
}

theorem nonneg_add_two(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 2 >= 2
{
    proof by auto
}

fn main() {
    let v = 10;
    assert(v + 2 >= 2);
    print(f"proof-corpora layered lemma ok: {v} + 2 = {v + 2}");
}
```

## Kho chứng minh là gì {#what-a-proof-corpus-is}

Một kho chứng minh là một dự án bên ngoài — một cog trong sổ đăng ký gói của
Verum — mà:

1. Khai báo một tập hợp các mục `theorem`, `lemma`, `corollary`, và `axiom` bao
   phủ một chủ đề toán học hoặc khoa học xác định.
2. Phân tầng các khai báo của mình bằng các thẻ `@framework(name, …)` sao cho
   ranh giới tin cậy có thể liệt kê được qua `verum audit --framework-axioms` và
   được kiểm tra tính nhất quán tương hỗ qua
   `verum audit --framework-conflicts`.
3. Chọn chiến lược `@verify(certified)` cho các định lý cổng phát hành và các
   chiến lược thấp hơn (`fast` / `static` / `formal` / `proof` / `thorough`)
   cho các bổ đề nội bộ.
4. Phát lại các chứng chỉ chứng minh gốc (`verum-native/1`, `.vproof`) thông qua
   nhân tin cậy (`verum check-proof`), giữ cho mọi giả định được thừa nhận và
   sự tương ứng nguồn luôn tường minh.

Một kho chứng minh không phải là phần mở rộng của stdlib — nó là *bên tiêu thụ*
Verum. Stdlib của Verum cung cấp các thành phần cơ sở (`core.math`,
`core.theory_interop`, `core.proof.tactics`, `core.verify`); các kho chứng minh
lắp ráp chúng thành những thư viện định lý chuyên ngành.

## Bố cục điển hình {#typical-layout}

Một kho chứng minh Verum là một cog thông thường kèm thêm các quy ước tổ chức:

- một tệp `Verum.toml` với manifest hồ sơ nghiên cứu (thời gian chờ, các giá
  trị mặc định `[verify]` và các hồ sơ đặt tên, tập tiên đề khung làm việc được
  phép);
- `src/` chia thành các thư mục con phân tầng, từ nền tảng hướng tới các nội
  dung phân tầng ngày càng cao. Tên tầng điển hình được dùng bởi các kho vật lý
  / phạm trù:
    - **foundations** — các kiểu nguyên tử, bất biến, phương trình cân bằng của
      kho;
    - **combinatorial** — nội dung đếm hoặc cấu trúc hữu hạn làm bệ đỡ cho tầng
      giải tích;
    - **analytical** — số mũ, tiệm cận, hội tụ (Banach hoặc mạnh hơn);
    - **statistical** — entropy, mê-tríc, nội dung lý thuyết thông tin;
    - **categorical** — điểm Grothendieck, các tình thái kết dính, bao đóng
      ∞-topos (có điều kiện theo khung làm việc);
    - **hott** — tự quy chiếu kiểu điểm bất động Lawvere, các định lý nhận giá
      trị đường dẫn, lập luận đồng nhất đặc thù HoTT;
    - **core_theorems** — các kết quả cấp cao mà kho được tổ chức xoay quanh;
    - **fundamental_closures** — các định lý tiêu điểm qua cổng phát hành mà các
      bên tiêu thụ tuyến sau trích dẫn;
- một cây `tests/` gồm các kiểm thử hồi quy, kiểm tra chéo tham chiếu số học,
  và các đối chứng phủ định để kiểm chứng rằng các kết luận bị sửa đổi đều bị
  từ chối;
- một cây `certificates/` lưu các chứng chỉ `.vproof` gốc được kiểm tra bởi
  `verum check-proof` (cộng với mọi bản xuất typed-IR hoặc bản thể học OWL 2
  được tạo bởi `verum export --to typed-ir` hoặc
  `verum export --to owl2-fs`);
- các báo cáo kiểm toán do máy sinh ra từ `verum audit` và
  `verum verify --ladder --ladder-format json`.

Bất kỳ kho nào tuân thủ bố cục này đều đủ điều kiện cho quy trình CI cổng phát
hành mô tả bên dưới.

## Phân tầng {#stratification}

Các kho kết hợp nội dung lõi chặt chẽ và nội dung có điều kiện theo khung làm
việc sẽ phân tầng định lý thành bốn tầng:

| Tầng                          | Mô tả |
|-------------------------------|-------------|
| **Lõi chặt chẽ**              | Chứng minh được từ các nguyên lý đầu tiên bên trong lý thuyết kiểu phụ thuộc / tinh chỉnh / lập phương của Verum. Tầng chặt chẽ cao nhất; không có thẻ `@framework` trên chính định lý. |
| **Phụ thuộc khung làm việc**  | Dựa vào các kết quả được đặt thành định đề từ các khung toán học bên ngoài (ví dụ Lurie HTT, Schreiber DCCT, tái thiết Connes, phân loại Petz, thảm họa Arnold–Mather, tính kết hợp Baez–Dolan). Mọi phụ thuộc như vậy được khai báo qua `@framework(name, "citation")`. |
| **Phân tầng / diễn giải**     | Nội dung có độ chặt chẽ hỗn hợp — một phần chặt chẽ, một phần diễn giải; được tách biệt rõ ràng khỏi lõi đã chứng nhận. |
| **Khác (Miscellaneous)**      | Ghi chú lịch sử, hệ quả, khai triển định nghĩa. |

Các đánh dấu `@framework` giúp các tầng có thể kiểm tra bằng máy:
`verum audit --framework-axioms` liệt kê mọi khai báo phụ thuộc khung làm việc
trong kho kèm theo trích dẫn của nó, và `verum audit --framework-conflicts` từ
chối các tổ hợp nền tảng không tương thích (chẳng hạn UIP ghép cặp với tính đơn
giá / univalence).

## Tại sao mọi tính năng của Verum đều quan trọng với một kho chứng minh {#why-every-verum-feature-matters-for-a-corpus}

| Tính năng Verum         | Điểm sử dụng trong kho |
|-------------------------|-----------------|
| **Kiểu tinh chỉnh**     | `type FiniteDim is Dimension { self == 7 };` ghim một ràng buộc miền ở mức kiểu — bộ máy kiểm chứng giải trừ tính tương thích tại mọi điểm gọi mà không cần kiểm tra lúc chạy. |
| **Σ / Π phụ thuộc**     | Mảng định chỉ mục theo độ dài (ví dụ của các toán tử Kraus); kiểu Π cho các cấu trúc tháp; kiểu Σ cho dữ liệu bộ ba phổ. |
| **HoTT lập phương**     | Các định lý nhận giá trị đường dẫn (`Path<A>(ρ*, φ(ρ*))` mang tính tính toán, không phải tiên đề). Các siêu lập luận bài toán khó (tính dương Gödel-Lawvere) đòi hỏi kiểu đường dẫn. |
| **`@framework(...)`**   | Mọi trích dẫn từ Lurie / Schreiber / Connes / Petz / Arnold–Mather / Baez–Dolan là một thuộc tính có kiểu. `verum audit --framework-axioms` liệt kê chính xác tập hợp này. |
| **`verum verify`**      | Giải trừ các nghĩa vụ tinh chỉnh và `ensures` qua bộ định tuyến năng lực kiểm chứng, đồng thời đánh giá các chú thích `@verify(...)` xuyên suốt thang 13 chiến lược (`--ladder`). Phản ví dụ tự động hiển thị trong chẩn đoán khi một bước thất bại. |
| **`verum check-proof`** | Phát lại các chứng chỉ `.vproof` đóng qua `verum_kernel`, bao gồm cả các siêu kiểm tra nâng vũ trụ (`--meta-mode`). |
| **`verum export`**      | Phát sinh IR định kiểu có phiên bản (`--to typed-ir`) và bản thể học Cú pháp Hàm OWL 2 (`--to owl2-fs`). Các đích chứng minh ngoại lai (`coq`, `lean`, `dedukti`, `agda`, `metamath`) bị từ chối cho đến khi phép dịch chứng minh bảo toàn phát biểu chính xác được kích hoạt; xem **[Xuất chứng minh](./proof-export.md)**. |
| **`verum audit`**       | Trình kiểm toán cổng phát hành. Liệt kê tiên đề khung làm việc (`--framework-axioms`), phát hiện xung đột nền tảng (`--framework-conflicts`), kiểm tra hình dạng cú pháp thân chứng minh (`--proof-honesty`), và kiểm tra tính đơn điệu của thang `@verify(...)` (`--verify-ladder`). |

## Theo dõi trạng thái {#status-tracking}

Các kho chứng minh theo dõi trạng thái định lý trực tiếp từ đầu ra CLI máy đọc
được thay vì các bảng bảo trì thủ công:

- `verum audit --framework-axioms --format json` — mọi phụ thuộc và trích dẫn
  `@framework`;
- `verum audit --proof-honesty --format json` — phân loại cú pháp của mọi
  `axiom`, `theorem`, `lemma`, và `corollary` cấp cao nhất (bao gồm cả chẩn đoán
  phân tích cú pháp và mã nguồn);
- `verum verify --ladder --ladder-format json` — các phán quyết điều phối
  `@verify(strategy)` theo từng khai báo trên thang kiểm chứng.

Một kịch bản CI của kho sẽ so sánh các báo cáo JSON này với các đường cơ sở đã
commit để các thoái lui — chẳng hạn như một định lý lõi chặt chẽ tụt xuống một
chiến lược `@verify(...)` thô hơn, một phụ thuộc `@framework` mới âm thầm xuất
hiện, hoặc một `axiom` hay `admit` bất ngờ — làm bản dựng thất bại một cách
tường minh.

## Tích hợp CI cổng phát hành {#release-gate-ci-integration}

Một đường ống CI điển hình cho kho chứng minh trên Verum chạy bốn cổng:

1. **Phân tích cú pháp + kiểm tra kiểu** — `verum check`. Thất bại trên bất kỳ
   lỗi phân tích cú pháp hoặc lỗi kiểu nào.
2. **Kiểm chứng đầy đủ** — `verum verify --mode proof` (và
   `verum verify --ladder --ladder-format json` để cưỡng chế chiến lược
   `@verify(...)` đã khai báo cho từng khai báo). Thất bại trên bất kỳ nghĩa vụ
   chưa được chứng minh hoặc lỗi kiểm chứng nào.
3. **Kiểm toán tiên đề khung làm việc và xung đột** —
   `verum audit --framework-axioms --format json` và
   `verum audit --framework-conflicts`. Đầu ra được so sánh với đường cơ sở đã
   commit; CI thất bại nếu tập tiên đề tin cậy bị trôi dạt hoặc đưa vào một cặp
   nền tảng không tương thích.
4. **Kiểm kê tính trung thực chứng minh + phát lại chứng chỉ** —
   `verum audit --proof-honesty --format json` để gắn cờ các thân chứng minh
   bị thiếu, các phép thừa nhận, hoặc các hợp đồng rỗng, đi kèm với
   `verum check-proof` trên các chứng chỉ `.vproof` đã commit của kho và các
   kiểm thử đối chứng phủ định xác nhận rằng các kết luận bị sửa đổi đều bị từ
   chối.

Các kho lớn có thể bật bộ nhớ đệm băm bao đóng theo từng định lý
(`verum verify --closure-cache`) hoặc bộ nhớ đệm kiểm chứng phân tán dùng
chung (`verum verify --distributed-cache <URL>`) để tái sử dụng các kết quả đã
kiểm chứng qua các lượt chạy CI.

## Công bố và kiểm tra lại {#publication-and-re-check}

Một kho được phát hành dưới dạng ba tạo tác:

1. **Mã nguồn Verum** (bản thân cog đó). Bất kỳ ai có chuỗi công cụ Verum đều
   có thể chạy lại `verum check` và `verum verify` và tái lập chính xác các
   phán quyết kiểm chứng.
2. **Các chứng chỉ chứng minh gốc** (cây `certificates/` chứa các tạo tác
   `.vproof` / `verum-native/1`). Người thẩm định có thể phát lại chúng qua
   `verum check-proof` (bao gồm `--meta-mode`) và kiểm tra chéo bất kỳ bản xuất
   `typed-ir` hoặc `owl2-fs` đi kèm nào.
3. **Các báo cáo kiểm toán** (từ `verum audit --framework-axioms --format json`
   và `verum audit --proof-honesty --format json`). Bất kỳ ai đọc chúng đều
   thấy ngay toàn bộ ranh giới tin cậy và bản kiểm kê khai báo chỉ trong nháy
   mắt.

Sự kết hợp này giữ cho mọi khẳng định đều kiểm tra được xuyên suốt đường ống
kiểm chứng Verum, trình kiểm tra nhân tin cậy, và bản kiểm kê tiên đề do con
người thẩm định được.

## Tiến trình thăng cấp: `axiom` → `theorem` {#promotion-progress-axiom-theorem}

`verum audit --proof-honesty` cung cấp một bản kiểm kê **chỉ dựa trên cú pháp**
(`schema_version: 3`, `evidence: "syntax-only"`, `kernel_replayed: false`) phân
loại mọi `axiom`, `theorem`, `lemma`, và `corollary` cấp cao nhất thành chín
loại (`axiom-placeholder`, `theorem-admitted`, `theorem-vacuous`,
`theorem-no-proof-body`, `theorem-trivial-true`, `theorem-axiom-only`,
`theorem-single-application`, `theorem-single-step`, `theorem-multi-step`) và
ghi văn bản thuần hoặc JSON (`--format json`) ra stdout. Vì nó kiểm tra cú pháp
thay vì phát lại chứng chỉ, hãy dùng nó để tổ chức việc rà soát chứ không phải
làm thẩm quyền chứng minh.

Việc thăng cấp một `axiom` được đặt thành định đề lên một `theorem` thực thụ đòi
hỏi:

1. **Phát biểu đầy đủ khẳng định toán học** — bảo toàn các lượng từ, phạm vi,
   và các giả định tường minh thay vì thu gọn nó thành một mệnh đề rỗng
   `ensures true` hoặc một phép kiểm tra hàm truy cập boolean.
2. **Định nghĩa các vật mang và quan hệ hình thức** — kết nối các hạng tử của
   định lý tới các giao diện được cung cấp dưới `core.math.*` (hoặc các mô-đun
   nền tảng của chính kho) kèm các bất biến thực sự.
3. **Xây dựng một hạng tử chứng minh đã kiểm tra cho đúng phát biểu đó** — giữ
   mọi tiền đề còn lại hiện hữu rõ ràng trong chữ ký của định lý và giải trừ
   chứng minh mà không có thừa nhận âm thầm.
4. **Kiểm chứng bằng phát lại chứng chỉ và đối chứng phủ định** — phát lại
   chứng chỉ qua nhân và xác nhận rằng các kết luận bị thay đổi đáng kể hoặc
   các tiền đề bị làm yếu đi đều bị từ chối.

Xem **[Kiểm toán tính trung thực chứng minh](./proof-honesty.md)** để biết bộ
duyệt kiểm toán, tất cả chín loại phân loại, lược đồ JSON v3, và ranh giới giữa
kiểm kê cú pháp với phát lại chứng chỉ.

## Xem thêm {#see-also}

- **[Nhân tin cậy](./trusted-kernel.md)** — lõi LCF mà mọi chứng chỉ của kho
  đều đi qua.
- **[Tiên đề khung làm việc](./framework-axioms.md)** — cách
  `@framework(name, "citation")` làm hiện rõ sự phân tầng.
- **[Xuất chứng minh](./proof-export.md)** — các đích xuất được chấp nhận, định
  dạng chứng chỉ gốc, và các điều kiện để xuất chứng minh ngoại lai.
- **[Kiểm toán tính trung thực chứng minh](./proof-honesty.md)** — bộ duyệt
  `verum audit --proof-honesty`, phân loại chín loại, và kỷ luật thăng cấp
  `axiom` → `theorem`.
- **[Quy trình CLI](./cli-workflow.md)** — tham chiếu lệnh `verum audit`,
  `verum verify`, `verum check-proof`, và `verum export`.
