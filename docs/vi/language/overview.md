---
sidebar_position: 1
title: Tổng quan ngôn ngữ
description: "Bản đồ bề mặt ngôn ngữ Verum — cấu trúc từ vựng, kiểu, bộ nhớ, ngữ cảnh, thuộc tính tính toán, siêu lập trình và chứng minh."
locale: "vi"
canonicalId: "language/overview"
canonicalSha256: "3a5cc3262e843e16"
slug: "/vi/docs/language/overview"
---

# Tham chiếu ngôn ngữ — Tổng quan {#language-reference-overview}

Phần này là **mô tả quy chuẩn** về bề mặt ngôn ngữ của Verum.
Ở nơi phần này và [tham chiếu văn phạm](/vi/docs/reference/grammar-ebnf)
không thống nhất, văn phạm là chuẩn mực tối cao — mọi thứ được tài liệu hóa ở đây đều tương ứng với một
quy tắc sinh trong văn phạm.

Nếu bạn mới làm quen với Verum, hãy đọc
**[Mô hình tư duy & Bảng đối chiếu](/vi/docs/getting-started/mental-model)**
để có bản đồ đối chiếu nhanh trong 5 phút về các chuyển dịch mô hình cốt lõi, hoặc làm theo phần thực hành
**[Bắt đầu → Tham quan nhanh](/vi/docs/getting-started/tour)**. Hãy quay lại
đây bất cứ khi nào bạn muốn tra cứu quy tắc chính xác đằng sau một tính năng.

## Bảy tầng đồng tâm của ngôn ngữ {#the-seven-concentric-layers-of-the-language}

Cú pháp cụ thể của Verum xếp chồng theo **bảy** tầng khái niệm (Tầng 0
đến Tầng 6). Mỗi tầng đều trực giao với nhau, và mỗi tầng bổ sung một
loại ngữ nghĩa chính xác.

| Tầng | Tên | Các dạng đại diện |
|------|-----|-------------------|
| **6** | DSL Chứng minh | `theorem`, `lemma`, `tactic`, `calc`, `forall`, `exists` |
| **5** | Siêu lập trình | `meta fn`, `quote { … }`, `@`-macro, `@cfg`, chèn mã (splice) |
| **4** | Ngữ cảnh, Thuộc tính & Quyền năng | `using [...]`, `provide`, `with [...]`, `throws(...)`, `pure fn`, `@verify` |
| **3** | Bộ nhớ | mặc định sao chép theo giá trị, `affine` / `linear`, `&T`, `&checked T`, `&unsafe T`, CBGR |
| **2** | Kiểu | kiểu tinh chỉnh, kiểu phụ thuộc, giao thức, HKT, kiểu tổng quát |
| **1** | Biểu thức | luồng điều khiển, khớp mẫu, closure, biểu thức tạo tập (comprehension) |
| **0** | Từ vựng | hằng nguyên thủy, định danh, toán tử, 3 từ khóa dành riêng cốt lõi |

```mermaid
flowchart BT
    L0["Tầng 0 — Từ vựng<br/><i>hằng nguyên thủy · định danh · 3 từ khóa dành riêng cốt lõi</i>"]
    L1["Tầng 1 — Biểu thức<br/><i>luồng điều khiển · khớp mẫu · closure</i>"]
    L2["Tầng 2 — Kiểu<br/><i>kiểu tinh chỉnh · kiểu phụ thuộc · giao thức · HKT</i>"]
    L3["Tầng 3 — Bộ nhớ<br/><i>sao chép theo giá trị · &T · &checked T · &unsafe T · CBGR</i>"]
    L4["Tầng 4 — Ngữ cảnh, Thuộc tính & Quyền năng<br/><i>using · provide · with · throws · pure · @verify</i>"]
    L5["Tầng 5 — Siêu lập trình<br/><i>meta fn · quote · @-macro · @cfg</i>"]
    L6["Tầng 6 — DSL Chứng minh<br/><i>theorem · lemma · tactic · calc</i>"]
    L0 --> L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

Bạn có thể viết mã Verum hiệu quả ở bất kỳ tầng nào. Các Tầng 0–1 mang lại một
ngôn ngữ hệ thống hướng biểu thức gọn gàng với mặc định sao chép theo giá trị và không phải
vật lộn với trình kiểm tra mượn ngay từ ngày đầu. Thêm Tầng 2 cho các bất biến mạnh hơn,
Tầng 3 để kiểm soát tham chiếu miễn phí thời gian chạy và tài nguyên `affine`/`linear`,
và Tầng 4 cho tiêm phụ thuộc lúc chạy tường minh (`using [...]`)
cùng thu hẹp quyền năng (`with [...]`). Tầng 5–6 là tùy chọn — bạn
chỉ trả chi phí cho những gì mình sử dụng.

## Chọn trừu tượng phù hợp {#choosing-the-right-abstraction}

| Nhu cầu | Cấu trúc | Ví dụ cú pháp |
|---|---|---|
| Các trường dữ liệu có tên (struct) | Kiểu bản ghi | `type User is { id: Int, name: Text };` |
| Tập hợp đóng các phương án (enum / ADT) | Kiểu tổng | `type State is Idle \| Running(Int);` |
| Lớp bao bọc miền tách biệt miễn phí lúc chạy | Newtype | `type UserId is (Int);` |
| Giá trị bị ràng buộc bởi một vị từ | Kiểu tinh chỉnh | `type Port is Int { self >= 1 && self <= 65535 };` |
| Tài nguyên không thể bị sao chép hoặc hủy âm thầm | Kiểu `affine` / `linear` | `type affine FileHandle is { fd: Int };` |
| Hợp đồng hành vi đa hình | Giao thức | `type Hash is protocol { fn hash(&self) -> Int; };` |
| Tiêm phụ thuộc lúc chạy (có thể giả lập, có phạm vi) | Ngữ cảnh + `using` / `provide` | `fn load() using [Database, Logger]` |
| Thu hẹp phương thức/thẩm quyền tại thời điểm biên dịch | Ràng buộc quyền năng | `conn: Connection with [Read]` |

:::info{title="Ngữ cảnh so với Thuộc tính tính toán (không có hiệu ứng đại số)"}
Verum chủ ý tách biệt **tiêm phụ thuộc lúc chạy** khỏi
**theo dõi tác dụng phụ tại thời điểm biên dịch**, và **không** sử dụng hiệu ứng đại số:

| Cơ chế | Cú pháp | Mô hình hóa điều gì | Giai đoạn |
|--------|---------|---------------------|-----------|
| **Hệ thống ngữ cảnh** | `context`, `provide`, `using [...]` | Các phần phụ thuộc lúc chạy có thể hoán đổi (`Database`, `Logger`, `FileSystem`, `Clock`) | Lúc chạy (DI tường minh) |
| **Thuộc tính tính toán** | Suy diễn tự động (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, …); được kiểm tra bởi `pure fn` | Các tác dụng phụ quan sát được trong thân hàm và các hàm được nó gọi | Thời điểm biên dịch (`0 ns`) |

Đừng bao giờ đánh đồng hai khái niệm này: `using [...]` liệt kê *những dịch vụ nào phải được
cung cấp lúc chạy*, trong khi thuộc tính tính toán mô tả *những thao tác nào
trình biên dịch suy diễn là một hàm thực hiện*.
:::

## Các trang trong phần này {#pages-in-this-section}

### Cấu trúc từ vựng & cú pháp {#lexical-syntactic-structure}

- **[Cú pháp](/vi/docs/language/syntax)** — hình thái từ vựng và cú pháp
  của một chương trình Verum: từ khóa, hằng nguyên thủy, toán tử, đường dẫn, hợp đồng
  và các mục cấp cao nhất.
- **[Hằng gắn thẻ](/vi/docs/language/tagged-literals)** — `sql#`,
  `json#`, `rx#` và các thẻ khác với kiểm chứng văn phạm tại thời điểm biên dịch.

### Hệ thống kiểu {#the-type-system}

- **[Kiểu](/vi/docs/language/types)** — văn phạm `type ... is` thống nhất:
  kiểu nguyên thủy, bản ghi, biến thể, tuple, mảng, lát cắt (slice), hàm,
  kiểu tổng quát và kiểu quyền năng.
- **[Kiểu tinh chỉnh](/vi/docs/language/refinement-types)** — quan hệ kiểu con theo vị từ,
  được kiểm tra bởi SMT tại thời điểm biên dịch.
- **[Kiểu phụ thuộc](/vi/docs/language/dependent-types)** — kiểu Σ,
  tham số hàm phụ thuộc, kiểu đường đi cubical và họ kiểu chỉ mục theo
  giá trị.
- **[Tính tuyến tính](/vi/docs/language/linearity)** — các kiểu `linear` và `affine`
  cho tài nguyên dùng đúng một lần và nhiều nhất một lần, được thực thi tại
  thời điểm biên dịch với chi phí thực thi bằng không.
- **[Vũ trụ kiểu](/vi/docs/language/universes)** — hệ phân cấp `Type(n)` / `Prop`,
  tính bất khả phân biệt của chứng minh (proof irrelevance), đa hình vũ trụ và số học
  cấp (`max`).
- **[Đa hình hàng](/vi/docs/language/row-polymorphism)** — các kiểu bản ghi mở
  `{ x: Int | r }` và các giới hạn cài đặt hiện tại.
- **[Kiểu Tensor](/vi/docs/language/tensor-types)** — tensor CPU định kiểu theo hình dạng
  (`tensor<3, 224, 224> Float32`) với kiểm tra hình dạng và broadcast tại thời điểm
  biên dịch, cùng với `Tensor<Float32>` có hình dạng động lúc chạy trong
  `core.math.tensor`.
- **[Giao thức](/vi/docs/language/protocols)** — các giao diện của Verum:
  phương thức, kiểu liên kết, GAT, chuyên biệt hóa và ràng buộc phủ định.
- **[Kiểu tổng quát](/vi/docs/language/generics)** — tham số kiểu, ràng buộc,
  chú thích kind, hàm bậc 2, HKT và đa hình vũ trụ.
- **[Thuộc tính kiểu](/vi/docs/language/type-properties)** — siêu dữ liệu kiểu
  tại thời điểm biên dịch: `T.size`, `T.alignment`, `T.stride`, `T.name`.
- **[Kiểu quyền năng](/vi/docs/language/capability-types)** —
  `Database with [Read]`, thu hẹp kiểm soát truy cập ở cấp độ kiểu.

### Tổ chức mã nguồn {#code-organisation}

- **[Hàm](/vi/docs/language/functions)** — định nghĩa, bổ từ
  (`pure`, `meta`, `async`, `cofix`, `unsafe`), thuộc tính tính toán,
  trình sinh (`fn*`), `throws(...)`, `using [...]` và
  các mệnh đề hợp đồng (`requires`, `ensures`, `where ensures`).
- **[Mẫu](/vi/docs/language/patterns)** — toàn bộ văn phạm mẫu:
  hằng nguyên thủy, ký tự đại diện, biến thể, bản ghi, lát cắt, khoảng giá trị, kiểm tra kiểu `is`,
  mẫu hoặc/và, và mẫu có biểu thức bảo vệ.
- **[Mẫu chủ động](/vi/docs/language/active-patterns)** — trình khớp mẫu do người dùng định nghĩa:
  toàn phần `Even()`, có tham số `InRange(0, 100)()`,
  bán phần `ParseInt()(n)`.
- **[Phân rã cấu trúc](/vi/docs/language/destructuring)** — mẫu ở vế
  trái của `let`, phép gán và tham số; chuỗi `let else` và `if let`.
- **[Biểu thức tạo tập](/vi/docs/language/comprehensions)** — biểu thức tạo danh sách, luồng,
  ánh xạ, tập hợp và trình sinh với cú pháp mệnh đề thống nhất.
- **[Lượng từ](/vi/docs/language/quantifiers)** — các biểu thức `forall` và `exists`
  dùng cho đặc tả và chứng minh.
- **[Đồng mẫu & Đồng quy nạp](/vi/docs/language/copatterns)** — các hàm `cofix`,
  dữ liệu vô hạn thông qua quan sát và tính sinh sản (productivity).

### Bộ nhớ {#memory}

- **[Mô hình bộ nhớ](/vi/docs/language/memory-model)** — mặc định sao chép theo giá trị,
  `Heap<T>` / `Shared<T>`, sở hữu `affine` / `linear`,
  độ sâu sao chép giá trị và kiến trúc bộ cấp phát.
- **[Tham chiếu](/vi/docs/language/references)** — hệ thống tham chiếu ba tầng
  `&T`, `&checked T`, `&unsafe T`.
- **[CBGR](/vi/docs/language/cbgr)** — CBGR (tham chiếu thế hệ dựa trên quyền năng):
  cơ chế thực thi đằng sau Tầng 0.

### Mô-đun & ngữ cảnh {#modules-contexts}

- **[Mô-đun](/vi/docs/language/modules)** — `mount`, các mức phạm vi hiển thị,
  tính nhất quán và cog.
- **[Hệ thống ngữ cảnh](/vi/docs/language/context-system)** — tiêm phụ thuộc `context`,
  `provide`, `layer` và `using [...]`: ngữ cảnh phủ định,
  có điều kiện, biến đổi và bí danh; nhóm ngữ cảnh.

### Tính toán {#computation}

- **[Bất đồng bộ & Đồng thời](/vi/docs/language/async-concurrency)** —
  `async` / `.await`, `select`, `nursery`, `spawn`, `yield`,
  `for await`, bộ tổ hợp luồng và đồng thời có cấu trúc.
- **[Xử lý lỗi](/vi/docs/language/error-handling)** — `Result<T, E>`,
  `throws(...)` có kiểu, `try` / `recover` / `finally`, `defer` /
  `errdefer` và `let else`.
- **[Siêu lập trình](/vi/docs/language/meta/overview)** — `meta fn`,
  `quote { ... }`, chèn mã N giai đoạn, cây token và macro do người dùng định nghĩa
  thông qua tiền tố `@`.
- **[DSL Chứng minh](/vi/docs/language/proof-dsl)** — định lý, bổ đề,
  chiến thuật (tactic), chứng minh tính toán và `by auto` / `by smt`.

### Ranh giới hệ thống {#boundaries}

- **[Thuộc tính](/vi/docs/language/attributes)** — `@derive`, `@verify`,
  `@repr`, `@cfg`, `@specialize` và toàn bộ từ vựng thuộc tính.
- **[FFI](/vi/docs/language/ffi)** — khối `extern "C"` và ranh giới `ffi { ... }`
  với hợp đồng truy cập bộ nhớ (`memory_effects`), an toàn luồng,
  giao thức lỗi và quyền sở hữu.

## Liên hệ các trang với văn phạm {#relating-pages-to-grammar}

Mỗi trang trong phần này tương ứng với các quy tắc sinh trong
[tham chiếu văn phạm](/vi/docs/reference/grammar-ebnf):

| Tính năng | Trang | Mục và quy tắc sinh trong văn phạm |
|-----------|-------|------------------------------------|
| Tầng từ vựng | Cú pháp, Hằng gắn thẻ | §1 (văn phạm từ vựng) |
| Kiểu cốt lõi | Kiểu | §2.3 (`type_def`), §2.8 (`type_expr`) |
| Vị từ tinh chỉnh | Kiểu tinh chỉnh | §2.3 (`type_refinement`) |
| Kiểu Σ, tham số phụ thuộc, đường dẫn | Kiểu phụ thuộc | §2.3 (`sigma_bindings`), §2.8 (`callable_input`, `path_type_expr`, `dependent_app_type`) |
| Tính tuyến tính (`linear`, `affine`) | Tính tuyến tính | §2.3 (`linearity_qualifier`) |
| Hệ phân cấp vũ trụ | Vũ trụ kiểu | §2.4.1 (`universe_type`, `universe_level_expr`) |
| Đa hình hàng | Đa hình hàng | §2.8 (`record_type`) |
| Kiểu & hằng Tensor | Kiểu Tensor | §2.8 (`generic_type`), §2.12 (`tensor_literal_expr`) |
| Giao thức | Giao thức | §2.3 (`protocol_def`), §2.5, §2.18 |
| Kiểu tổng quát, ràng buộc | Kiểu tổng quát | §2.4, §2.4.1–2.4.8 |
| `T with [Read]` | Kiểu quyền năng | §2.8 (`capability_type`) |
| Hàm | Hàm | §2.4 (`function_def`, `throws_clause`, `function_contract_clause`) |
| Văn phạm mẫu | Mẫu | §2.14 |
| Mẫu chủ động | Mẫu chủ động | §2.14 (`active_pattern`), §2.14.1 (`pattern_def`) |
| `forall` / `exists` | Lượng từ | §2.19.9 |
| Biểu thức tạo tập & luồng | Biểu thức tạo tập | §2.11 (`stream_expr`), §2.12 (`comprehension_expr`) |
| Đồng mẫu | Đồng mẫu & Đồng quy nạp | §2.4 (`copattern_body`) |
| Tham chiếu ba tầng | Tham chiếu, CBGR | §2.8 (`managed_reference_type`, `checked_reference_type`, `unsafe_reference_type`) |
| Mô-đun và phạm vi hiển thị | Mô-đun | §2.1, §2.2 |
| Hệ thống ngữ cảnh | Hệ thống ngữ cảnh | §2.1 (`layer_def`), §2.4 (`context_clause`), §2.6 |
| Async, nursery, select | Bất đồng bộ & Đồng thời | §2.12.1.1, §2.12.2, §2.12.3 |
| `try` / `recover` / `finally` | Xử lý lỗi | §2.12.1, §2.13 |
| `meta fn`, `quote`, chèn mã | Siêu lập trình | §2.4, §2.12.0.1, §2.16 |
| Định lý, chiến thuật, calc | DSL Chứng minh | §2.19 |
| `@derive`, `@verify`, v.v. | Thuộc tính | §2.1 (`attribute_item`) |
| FFI | FFI | §2.7 (`ffi_declaration`, `extern_block`) |

## Từ vựng cốt lõi {#core-vocabulary}

| Thuật ngữ | Ý nghĩa |
|-----------|---------|
| **Mục (Item)** | Khai báo cấp cao nhất: hàm, kiểu, `implement`, `const`, `static`, `module`, `context`, `layer`, `ffi`, `pattern`, `theorem`, `axiom`, hoặc mục có gắn thuộc tính. |
| **Tinh chỉnh (Refinement)** | Một vị từ gắn vào kiểu (`Int { self >= 0 }`). Mọi giá trị của kiểu đều phải thỏa mãn vị từ đó; được kiểm chứng tĩnh bởi SMT khi bật kiểm chứng. |
| **Giao thức (Protocol)** | Một giao diện: tập hợp các chữ ký phương thức, kiểu liên kết, hằng số và tiên đề. Được cài đặt bằng `implement ... for ...`. |
| **Ngữ cảnh (Context)** | Một phần phụ thuộc lúc chạy có kiểu được khai báo qua `context` và tiêm vào qua `provide` / `using [...]`. Tường minh; không có biến toàn cục ẩn. |
| **Thuộc tính tính toán** | Một phân loại tác dụng phụ được suy diễn tại thời điểm biên dịch (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Divergent`, …) được theo dõi với chi phí lúc chạy `0 ns`. Khác biệt với Hệ thống ngữ cảnh. |
| **Quyền năng (Capability)** | Một quyền ở cấp độ kiểu (`Database with [Read, Write]`) giúp thu hẹp những phương thức có thể gọi trên một giá trị thông qua giảm quyền đơn điệu. |
| **Cog** | Một gói — đơn vị phân phối mã nguồn Verum kèm tệp kê khai `verum.toml`. |
| **Tầng (Tier)** | Một cấp độ trong mô hình tham chiếu ba tầng: `&T` (Tầng 0), `&checked T` (Tầng 1), `&unsafe T` (Tầng 2). |
| **CBGR** | CBGR (tham chiếu thế hệ dựa trên quyền năng) — cơ chế an toàn bộ nhớ mặc định của Verum (ngân sách kiểm tra mục tiêu `< 15 ns`; được lược bỏ xuống `0 ns` khi phân tích thoát (escape analysis) nâng cấp lên `&checked T`). |
| **VBC** | VBC (mã byte Verum) — biểu diễn trung gian thống nhất của ngôn ngữ, được thông dịch trực tiếp hoặc hạ bậc thành mã máy gốc qua LLVM. |
| **Giai đoạn (Stage)** | Cấp độ siêu lập trình: `0` = lúc chạy, `1` = `meta fn`, `N` = `meta(N) fn`. Mỗi `quote` hướng tới giai đoạn `N − 1`. |
| **Tiên đề khung (Framework axiom)** | Một kết quả bên ngoài được giả định qua `@framework(identifier, "citation")`. Mọi lượt sử dụng đều hiển thị trong `verum audit --framework-axioms` — không có tiên đề ẩn. |
| **Nhân (Kernel)** | `verum_kernel` — nhân kiểm chứng chứng minh tin cậy theo kiểu LCF. Mọi chiến thuật, backend SMT và bước khai triển đều tạo ra một hạng thức chứng minh để nhân kiểm tra lại. **Bộ kiểm chứng duy nhất trong cơ sở tin cậy của Verum** bên cạnh chuỗi công cụ máy chủ và các tiên đề khung đã đăng ký. |
| **TCB** | Cơ sở tính toán tin cậy (Trusted Computing Base) — tập hợp các thành phần mà lỗi của chúng có thể chấp nhận các định lý sai: chuỗi công cụ máy chủ + `verum_kernel` + các tiên đề khung đã đăng ký (có thể liệt kê qua `verum audit --framework-axioms`). |

## Quy ước đọc {#reading-conventions}

- Các khối mã `verum` mang tính minh họa — một số lược bỏ các khai báo
  xung quanh hoặc mệnh đề ngữ cảnh để gọn nhẹ. Các ví dụ đầy đủ được
  đánh dấu `// complete`.
- Các đoạn văn phạm (bằng EBNF) là các trích đoạn từ
  [tham chiếu văn phạm](/vi/docs/reference/grammar-ebnf).
- `→` biểu thị chiều biên dịch hoặc ước lượng.
- `⊢` biểu thị một phán đoán kiểm tra kiểu.
- Chú thích tầng `(layer 2)` chỉ vị trí của một tính năng trong chồng bảy tầng.

## Ba hướng tiếp cận phần này {#three-ways-to-enter-the-section}

- **Độc giả thiên về lập trình hệ thống**: bắt đầu với
  **[Mô hình tư duy & Bảng đối chiếu](/vi/docs/getting-started/mental-model)**
  → **[Cú pháp](/vi/docs/language/syntax)** → **[Kiểu](/vi/docs/language/types)**
  → **[Mô hình bộ nhớ](/vi/docs/language/memory-model)** → **[Tham chiếu](/vi/docs/language/references)**.
- **Độc giả thiên về lý thuyết kiểu**: bắt đầu với
  **[Kiểu](/vi/docs/language/types)** → **[Kiểu tinh chỉnh](/vi/docs/language/refinement-types)**
  → **[Kiểu phụ thuộc](/vi/docs/language/dependent-types)** → **[DSL Chứng minh](/vi/docs/language/proof-dsl)**.
- **Độc giả thiên về lập trình đồng thời**: bắt đầu với
  **[Bất đồng bộ & Đồng thời](/vi/docs/language/async-concurrency)** →
  **[Hệ thống ngữ cảnh](/vi/docs/language/context-system)** →
  **[Đồng mẫu & Đồng quy nạp](/vi/docs/language/copatterns)**.

Các trang liên kết chéo với nhau; không có thứ tự tuyến tính bắt buộc.

## Chương trình hợp lệ nhỏ nhất theo từng tầng {#a-smallest-well-formed-program-per-layer}

### Tầng 0–1 — biểu thức và hàm dựng sẵn {#layers-0-1-expressions-and-built-ins}

```verum
fn main() {
    print("hello, world");
}
```

`print` là một hàm dựng sẵn không yêu cầu ngữ cảnh; các phần phụ thuộc lúc chạy
(`Database`, `Logger`, `Clock`, …) được khai báo tường minh
trong các mệnh đề `using [...]` — xem Tầng 4 bên dưới.

### Thêm Tầng 2 — kiểu tinh chỉnh {#add-layer-2-refined-types}

```verum
type NonNegative is Int { self >= 0 };

fn double(n: NonNegative) -> NonNegative { n * 2 }
```

### Thêm Tầng 3 — tham chiếu {#add-layer-3-references}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut acc = 0;
    for x in xs { acc += x; }
    acc
}
```

### Thêm Tầng 4 — ngữ cảnh và quyền năng {#add-layer-4-contexts-and-capabilities}

```verum
fn read_config(path: &Path) throws(IoError) -> Config
    using [FileSystem]
{
    let text = FileSystem.read_to_string(path)?;
    Config.parse(&text)
}
```

Ở đây `using [FileSystem]` khai báo phần phụ thuộc lúc chạy (Hệ thống
ngữ cảnh), `throws(IoError)` khai báo ranh giới lỗi có kiểu, và
trình biên dịch suy diễn riêng các thuộc tính tính toán tại thời điểm biên dịch (`IO`,
`Fallible`) với chi phí lúc chạy bằng không.

### Thêm Tầng 5 — siêu lập trình {#add-layer-5-meta}

```verum
meta fn derive_serialize<T>() -> TokenStream using TypeInfo {
    let type_ident = Token.ident(TypeInfo.simple_name_of<T>());
    let fields = TypeInfo.fields_of<T>();
    quote {
        implement Serialize for $type_ident {
            fn write(&self, out: &mut Writer) {
                $[for f in fields {
                    let fname = Token.ident(f.name.clone());
                    out.write(self.$fname);
                }]
            }
        }
    }
}
```

### Thêm Tầng 6 — chứng minh {#add-layer-6-proof}

```verum
theorem double_monotone(a: Int, b: Int)
    requires a <= b
    ensures  2 * a <= 2 * b
{
    proof by omega
}
```

Mọi chương trình — từ `print("hi")` đến một hệ thống được kiểm chứng hình thức — đều là
tổ hợp của một tập con trong bảy tầng này. Hãy học chúng theo
trình tự mà dự án của bạn cần.

## Sẵn sàng chưa? {#ready}

Xem lại bảng đối chiếu cú pháp nhanh trong
**[Mô hình tư duy & Bảng đối chiếu](/vi/docs/getting-started/mental-model)**,
hoặc đi thẳng vào **[Cú pháp](/vi/docs/language/syntax)**.
