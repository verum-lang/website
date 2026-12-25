---
sidebar_position: 8
title: Phản ví dụ
description: "Tài liệu Verum: Phản ví dụ."
locale: "vi"
canonicalId: "verification/counterexamples"
canonicalSha256: "76b8e2785694fa44"
slug: "/vi/docs/verification/counterexamples"
---

# Phản ví dụ {#counterexamples}

> Khi bộ giải không thể chứng minh một nghĩa vụ, nó trả về `sat` trên
> mục tiêu phủ định — một phép gán giá trị cụ thể làm vi phạm khẳng
> định. Verum biến các mô hình thô đó thành **phản ví dụ có thể hành
> động** trỏ tới các giá trị thực trong mã của người dùng.

Phản ví dụ là phiên bản trong hệ thống chứng minh của một bài kiểm thử
thất bại kèm đầu vào đã được ghi nhận. Hiểu được những gì bên trong một
phản ví dụ, cách nó được trích xuất và cách nó được tối tiểu hóa tạo ra
sự khác biệt giữa một bản sửa lỗi nhanh và cả buổi sáng căng mắt đọc
bản kết xuất mô hình thô của bộ giải.

---

## 1. Khi nào phản ví dụ được phát sinh {#1-when-a-counterexample-is-emitted}

Mọi chiến lược sau đây đều tạo ra phản ví dụ khi thất bại:

| Chiến lược | Có phát sinh phản ví dụ khi thất bại không? |
|---|---|
| `Runtime` | Không — xác nhận lúc chạy gây panic trực tiếp với giá trị vi phạm. |
| `Static` | Có — lỗi biên dịch kèm phản ví dụ. |
| `Formal` | Có — lỗi biên dịch kèm phản ví dụ. |
| `Fast` | Có — nhưng bỏ qua bước tối tiểu hóa (giữ thời gian dựng thấp). |
| `Thorough` | Có — kèm bước tối tiểu hóa và pha rút gọn giả thuyết. |
| `Certified` | Có — kèm bước tối tiểu hóa và ghi chú cho biết các hậu phương nào đã đồng thuận. |
| `Synthesize` | Bộ tổng hợp không trả về ứng viên nào; «phản ví dụ» là một lớp đầu vào mà không tồn tại thân dạng đóng nào cho nó. |

Các nghĩa vụ trả về `unknown` (bộ giải hết thời gian hoặc chạm giới hạn
tài nguyên) KHÔNG tạo ra phản ví dụ — bộ giải không thể quyết định, nên
không có thể hiện vi phạm nào được dựng nên. Kết quả `unknown` được báo
cáo riêng kèm chẩn đoán phân biệt nó với `sat`.

---

## 2. Cấu trúc của một phản ví dụ {#2-anatomy-of-a-counterexample}

Một phản ví dụ đầy đủ (tại `--counterexample=full`) bao gồm:

```text
error<E500>: contract violation — ensures clause failed
  --> core/math/arith.vr:42:5
   |
40 | fn safe_div(a: Int, b: Int) -> Int
41 |     requires b != 0
42 |     ensures result == a / b
   |     ^^^^^^^^^^^^^^^^^^^^^^^ this ensures clause is falsifiable
43 | {
44 |     a / b
45 | }
   |

Counterexample:
    a = -3
    b = 2
    result = -1   (expected: -2 for floor division, got -1 for truncation)

Contradiction:
    a / b computes via truncation: -3 / 2 == -1
    The ensures clause reads a / b symbolically as floor: -3 / 2 == -2
    The two disagree at negative dividends.

Source chain:
    - `result == a / b`   at line 42:13 (ensures clause)
    - body evaluates `a / b` via Int.div(a, b)  at line 44
    - Int.div is truncating; floor_div available as separate intrinsic

Suggested fixes:
  1. Use `a.floor_div(b)` if you meant floor division.
  2. Weaken the ensures to `a / b == result && (a < 0 && b > 0 ⇒ result * b >= a)`.
  3. Extract a pure helper that models truncation correctly, so it
     reflects.

help: run `verum verify --counterexample=minimal core/math/arith.vr`
      for the single-page version without source-chain detail.
```

Bốn trường (phép gán biến tự do, mâu thuẫn, chuỗi nguồn, gợi ý sửa) được
tạo ra theo đúng thứ tự bởi các giai đoạn đường ống riêng biệt; xem §4
để biết đường dẫn triển khai.

---

## 3. Các chế độ {#3-modes}

### 3.1 `none` {#3-1-none}

Ẩn việc in phản ví dụ; vẫn phát sinh lỗi. Dùng cho các đường ống CI nơi
tạo tác được thu thập riêng.

### 3.2 `minimal` (mặc định trong `Fast`) {#3-2-minimal-default-in-fast}

Chỉ gồm các phép gán biến tự do. Một hoặc hai dòng cho mỗi biến:

```text
Counterexample:
    a = -3, b = 2, result = -1
```

### 3.3 `standard` (mặc định trong `Static`, `Formal`) {#3-3-standard-default-in-static-formal}

Các phép gán biến tự do + một dòng phát biểu mâu thuẫn. Không có chuỗi
nguồn, không có gợi ý sửa.

### 3.4 `full` (mặc định trong `Thorough`, `Certified`) {#3-4-full-default-in-thorough-certified}

Cả bốn trường như minh họa ở §2.

### 3.5 `json` {#3-5-json}

Có thể đọc bằng máy. Hình dạng ổn định qua các phiên bản (có đánh phiên
bản lược đồ). Hữu ích cho tích hợp IDE và bảng điều khiển CI.

```json
{
  "schema_version": 1,
  "file": "core/math/arith.vr",
  "span": { "start": { "line": 42, "col": 5 }, "end": { "line": 42, "col": 28 } },
  "clause": "ensures",
  "assignments": [
    { "name": "a", "value": -3, "type": "Int" },
    { "name": "b", "value": 2, "type": "Int" },
    { "name": "result", "value": -1, "type": "Int" }
  ],
  "contradiction": "a / b computes via truncation; ensures reads a / b as floor division",
  "source_chain": [
    { "file": "core/math/arith.vr", "line": 42, "col": 13, "reason": "ensures clause body" },
    { "file": "core/math/arith.vr", "line": 44, "col": 5,  "reason": "body evaluates via Int.div" }
  ],
  "suggested_fixes": [ "use .floor_div", "weaken ensures", "extract a pure helper" ]
}
```

---

## 4. Đường ống trích xuất {#4-extraction-pipeline}

Một phản ví dụ được dựng qua ba bước. Mọi thứ trong mục này đều nằm
trong `verum_smt::counterexample`.

### 4.1 Bước 1 và 2 — Trích xuất mô hình và đặt tên {#4-1-steps-1-and-2-model-extraction-and-naming}

Khi tầng SMT trả về `sat`, `CounterExampleExtractor::new` nhận mô hình
của bộ giải và `extract(var_names, constraint)` duyệt qua nó một lần,
giữ lại các hằng số có tên khai báo khớp với một trong các biến được yêu
cầu và chuyển đổi mỗi phép diễn giải thành một `CounterExampleValue`
(`Int`, `Bool`, `Float`, `Text`, mảng).

Trích xuất và đặt tên là CÙNG MỘT lượt duyệt, không phải hai:
`extract_value` tìm hằng số THEO TÊN VERUM CỦA NÓ trong các khai báo của
mô hình, vì vậy không có giai đoạn thô riêng biệt nào phải dịch ngược
từ đó ra.

Bản triển khai: `verum_smt::counterexample::CounterExampleExtractor` —
`new(&model)` rồi `extract(&var_names, constraint)`.

### 4.2 Bước 3 — Dòng mâu thuẫn {#4-2-step-3-the-contradiction-line}

`CounterExample::new` suy ra `description` của nó từ các phép gán và
ràng buộc bị vi phạm: một ánh xạ phép gán rỗng cho ra
`Constraint '<c>' is always false`, còn nếu không, phần mô tả liệt kê
các cặp `name = value` theo thứ tự đã sắp xếp cùng với ràng buộc đó.

Đây là một bước định dạng trên mô hình, không phải một phép diễn giải
trừu tượng của mục tiêu.

Bản triển khai: `CounterExample::new` (hàm riêng tư
`generate_description` của nó); được kết xuất cho người dùng bởi
`CounterExample::format_with_suggestions`.

### 4.4 Giai đoạn 4 — Tối tiểu hóa {#4-4-stage-4-minimization}

Verum áp dụng tối tiểu hóa qua hai pha — một pha thuần túy, một pha
được bộ giải hỗ trợ:

**Pha 4a: tối tiểu hóa cú pháp** (luôn được áp dụng). Lượt duyệt thuần
túy không gọi lại (zero-callback) loại bỏ mọi phép gán có tên biến không
xuất hiện trong chuỗi ràng buộc bị vi phạm. Các bộ giải SMT thường báo
cáo những hằng vị từ trợ giúp mà người dùng không bao giờ viết; lượt
duyệt cú pháp sẽ gỡ bỏ chúng để phản ví dụ chỉ đề cập đến các biến mà vi
phạm thực sự phụ thuộc vào.

Khớp ranh giới từ: `x` chỉ được giữ lại khi ràng buộc chứa `x` như một
token định danh hoàn chỉnh — khớp chuỗi con trong `xyz` KHÔNG được tính.
Điều này giúp bộ tỉa giữ thái độ bảo thủ đối với âm tính giả (dương
tính giả thì rẻ — ta chỉ giữ thêm một biến không dùng; âm tính giả là
lỗi — ta sẽ che giấu mất một biến có liên quan).

**Pha 4b: tối tiểu hóa gỡ lỗi delta**
(`CounterExampleMinimizer::minimize`, truy cập qua
`CounterExampleAnalyzer::minimize`). Nó nhận một vị từ `is_failing` do
bên gọi cung cấp và bỏ dần từng phép gán một, chỉ giữ lại một biến khi
việc gỡ bỏ nó khiến nghĩa vụ không còn thất bại nữa. Vị từ này là nơi
diễn ra lượt giải lại, nên chi phí thuộc về bên gọi thay vì lượt duyệt
này.

Cấu thành đường ống: `extract → minimize_syntactic → minimize`. Lượt
duyệt cú pháp thu hẹp miền đầu vào cho lượt gỡ lỗi delta; một bên gọi
không cung cấp vị từ nào sẽ chỉ chạy lượt cú pháp (không tốn chi phí
giải lại).

Các phép rút gọn được thực hiện theo TỪNG PHÉP GÁN (bỏ một biến và thử
lại). Thu hẹp giá trị bên trong một biến — tìm kiếm nhị phân một số
nguyên hướng về 0, thu gọn từng phần tử của `List<T>` — chưa được triển
khai, và cũng không có thời gian chờ trên lượt duyệt này.

### 4.5 Bước 4 — Gợi ý {#4-5-step-4-suggestions}

`verum_smt::counterexample::generate_suggestions(counterexample,
constraint)` đọc VĂN BẢN RÀNG BUỘC và các phép gán rồi phát sinh lời
khuyên bằng ngôn ngữ tự nhiên. Các quy tắc mà nó có hiện nay:

- một phép so sánh số mà chứng kiến làm vi phạm nó — "Add precondition:
  require `x > 0`", nêu tên biến và cận lấy từ ràng buộc;
- một ràng buộc chứa `/` — kiểm tra chia cho 0;
- một ràng buộc nhắc đến `length` hoặc `size` — xác minh các chỉ số nằm
  trong giới hạn;
- nếu không thì một phương án dự phòng duy nhất: "Add stronger
  preconditions to rule out this case".

Đầu ra được kết xuất bởi `CounterExample::format_with_suggestions`.

Cơ sở quy tắc là một chuỗi `if` cố định trên chuỗi ràng buộc, không phải
bề mặt plugin và không dẫn hướng bởi AST; không có mô-đun quy tắc nào
để mở rộng.

### 4.6 Phân loại hạng mục lỗi {#4-6-failure-category-classification}

Mỗi phản ví dụ mang một thẻ `FailureCategory` có cấu trúc dùng để phân
loại chế độ lỗi an toàn lúc chạy. Hạng mục này điều phối cơ chế sửa
nhanh (quick-fix) của IDE, bộ đếm đo từ xa và liên kết tài liệu — các
bên tiêu thụ rẽ nhánh dựa trên hạng mục thay vì phân tích cú pháp chuỗi
mâu thuẫn dành cho người đọc.

Hệ thống phân loại này là **đóng** (gồm sáu thẻ; việc bổ sung là sự
kiện theo phiên bản ngôn ngữ) và phân hoạch thành ba trục trực giao
thông qua các cờ phân loại. Bảng đầy đủ:

| Hạng mục              | `is_arithmetic_failure` | `is_memory_failure` | `has_quickfix_pattern` | `is_catch_all` |
|-----------------------|:-----------------------:|:-------------------:|:----------------------:|:--------------:|
| `DivisionByZero`      | ✓                       |                     | ✓                      |                |
| `ArithmeticOverflow`  | ✓                       |                     | ✓                      |                |
| `IndexOutOfBounds`    |                         | ✓                   | ✓                      |                |
| `NullDereference`     |                         | ✓                   | ✓                      |                |
| `NegativeValue`       | ✓                       |                     | ✓                      |                |
| `Other`               |                         |                     |                        | ✓              |

Hai bất biến cắt ngang được neo bởi bài kiểm thử trôi dạt
`meta_pin_failure_category_round_trip_and_partitions` trong
`verum_smt::counterexample` và sẽ lộ ra thành lỗi kiểm thử nếu chúng
từng phân kỳ:

* **Số học ⊕ bộ nhớ** — một hạng mục hoặc là số học, hoặc là bộ nhớ,
  hoặc không thuộc cả hai (trường hợp bao trùm), không bao giờ là cả
  hai. Được neo lại để một hạng mục lai trong tương lai (ví dụ «tràn số
  học con trỏ») buộc phải có phép phân loại lại tường minh.
* **`has_quickfix_pattern ⇔ ¬is_catch_all`** — đẳng thức chính xác.
  Mỗi hạng mục có tên đều có một bộ bảo vệ có cấu trúc mà IDE có thể đề
  xuất (`x != 0` cho `DivisionByZero`, kiểm tra giới hạn cho
  `IndexOutOfBounds`, v.v.); chỉ hạng mục bao trùm `Other` là không có.
  Việc thêm một hạng mục có tên mới thiếu mẫu sửa nhanh sẽ bị phát hiện
  tại đây.

Mỗi biến thể mang một trường `display_name` (ví dụ
`"Division by Zero"`, `"Index Out of Bounds"`) mà định dạng truyền tải
JSON và bộ phát dành cho người dùng cùng chia sẻ — nguồn chân lý duy
nhất cho nhãn hạng mục dễ đọc. Bản triển khai `Display` kế thừa trước
đây vốn mã hóa cứng sáu chuỗi hiển thị nội tuyến nay rút gọn còn một
dòng đọc từ bảng `FailureCategory::meta()`.

Hạng mục được phơi bày trong định dạng truyền tải JSON dưới dạng trường
`category` cùng với tập cờ theo từng biến thể:

```json
{
  "schema_version": 1,
  "category": {
    "name": "division_by_zero",
    "display_name": "Division by Zero",
    "is_arithmetic_failure": true,
    "is_memory_failure": false,
    "has_quickfix_pattern": true,
    "is_catch_all": false
  },
  ...
}
```

Các plugin IDE muốn hiển thị bộ lọc «chỉ hiện lỗi an toàn bộ nhớ», hoặc
bảng điều khiển CI muốn đếm riêng các hồi quy miền số học, sẽ rẽ nhánh
trên các cờ phân loại thay vì liệt kê tên biến thể. Các hạng mục mới đi
kèm sẵn câu trả lời cho các cờ phân loại trong các bảng gói dữ kiện
kiểu `core_metadata`, nghĩa là các bên tiêu thụ không bao giờ cần xử lý
nhánh dự phòng «hạng mục không xác định» — mọi giá trị `FailureCategory`
mà runtime phát ra đều có một gói dữ kiện hoàn chỉnh.

---

## 5. Phản ví dụ cho các nghĩa vụ có lượng từ {#5-counterexamples-for-quantified-obligations}

Các khẳng định phổ quát (`forall x in domain. P(x)`) cần xử lý đặc biệt.
Bộ giải trả về một `x` duy nhất làm sai hóa `P`; khuôn khổ phản ví dụ
sẽ triển khai chi tiết:

```text
Counterexample (universal):
    forall x in 0..n. sorted[x] <= sorted[x+1]

    Falsifying x = 3, n = 5
    sorted[3] = 7
    sorted[4] = 2
    Contradiction: 7 <= 2 is false.

Source chain:
    - sorted comes from quicksort(arr)  at line 12
    - arr had no partial-order invariant on input
```

Các khẳng định tồn tại (`exists x. P(x)`) báo cáo «không tìm thấy chứng
kiến trong phạm vi độ sâu tìm kiếm» kèm độ sâu tìm kiếm đã dùng; khẳng
định đó vẫn có thể đúng vượt ra ngoài độ sâu đó — báo cáo nêu rõ điều
này một cách tường minh.

---

## 6. Phản ví dụ và tiên đề khuôn khổ {#6-counterexamples-and-framework-axioms}

Nếu chứng minh sử dụng một tiên đề `@framework(id, "citation")` và
chứng minh thất bại, chẩn đoán sẽ liệt kê phụ thuộc khuôn khổ:

```text
error<E500>: theorem proof failed
    bridge_to_n_7
    proof required framework axiom: baez_dolan_hda::aut_o_is_g2

  note: the framework axiom itself was trusted;
        the failure is in the non-axiom portion of the proof.
```

Điều này giúp người dùng phân biệt giữa «tôi đang thiếu một bước» với
«tôi đã trích dẫn nhầm tiên đề».

Xem [Tiên đề khuôn khổ](./framework-axioms.md).

---

## 7. Khi bộ giải trả về `unknown` {#7-when-the-solver-returns-unknown}

Không phải phản ví dụ: bộ giải không thể quyết định. Các nguyên nhân
điển hình và chẩn đoán:

| Nguyên nhân | Biện pháp giảm thiểu |
|---|---|
| Hết thời gian | `--timeout 120` (hoặc chiến lược `Thorough`). |
| Bùng nổ số học phi tuyến | Chuyển sang `--solver portfolio` hoặc `--mode thorough`; hoặc phân rã thủ công. |
| Cụ thể hóa lượng từ không giới nội | Thêm `@trigger` để giúp bộ giải chọn mẫu. |
| Vị từ chưa bao giờ được phản chiếu | Kiểm tra các cảnh báo phản chiếu — mục bị bỏ qua nêu tên nút lá. |
| Kết hợp lý thuyết tại ranh giới khó | Dùng chiến lược Certified để chạy đua cả hai hậu phương. |

Chẩn đoán cho `unknown` tách biệt với phản ví dụ — nó KHÔNG khẳng định
mệnh đề là sai, chỉ nói rằng bộ giải không thể kết luận theo hướng nào.

---

## 8. Khám phá phản ví dụ tương tác {#8-interactive-counterexample-exploration}

`verum verify --interactive` quét dự án, liệt kê các tệp có vấn đề kiểm
chứng và cung cấp một dấu nhắc nhỏ trên chúng:

```text
  Welcome to Verum interactive verification!
  Scanning project for functions with verification issues...

  Files with verification issues:

    1. core/math/arith.vr
       Issue: <the verifier's message>

  Commands:
    1-N:  Re-verify file with increased timeout
    help: Show proof tactics
    quit: Exit interactive mode

  >
```

Vì vậy vòng lặp là kiểm chứng lại THEO TỪNG TỆP với ngân sách thời gian
lớn hơn, cộng với phần nhắc nhở các chiến thuật. Các lệnh con tương tác
theo từng nghĩa vụ trên một phản ví dụ (`show failed`, `explain <n>`,
`reduce <var>`, `trace`) chưa được triển khai.

Bản triển khai: `verum_cli::commands::verify::execute_interactive`.

---

## 9. Những gì phản ví dụ KHÔNG phải là {#9-what-counterexamples-are-not}

- **Không phải bài kiểm thử.** Chạy hàm trên giá trị phản ví dụ có thể
  gây sập hoặc không; phản ví dụ là một phản ví dụ logic đối với
  *đặc tả*, không nhất thiết là một lỗi sập lúc chạy.
- **Không được đảm bảo là tối tiểu.** Quá trình tối tiểu hóa bị chặn
  thời gian (mặc định 30s). Với các nghĩa vụ lớn, thể hiện được báo cáo
  vẫn có thể rút gọn thêm được.
- **Không phải chứng minh của `P(x)` cho mọi `x` khác.** Một phản ví dụ
  chứng minh `¬∀ P`, tức tồn tại một phần tử làm sai hóa. Nó KHÔNG nói
  rằng «hầu hết mọi đầu vào đều làm sai hóa».
- **Không ổn định giữa các phiên bản bộ giải.** Các bộ điều hợp bộ giải
  khác nhau có thể chọn các mô hình khác nhau cho cùng một truy vấn không
  thỏa mãn; phản ví dụ được báo cáo là phản ví dụ về đích đầu tiên trong
  cuộc đua danh mục (portfolio race).

---

## 10. Mở rộng {#10-extensions}

- **Gỡ lỗi delta ở cấp độ AST**: tối tiểu hóa chính chương trình, không
  chỉ đầu vào, để cô lập mâu thuẫn.
- **So sánh khác biệt phản ví dụ**: khi một chứng minh bắt đầu thất
  bại, so sánh phản ví dụ mới với phản ví dụ tốt cuối cùng đã biết.
- **Phát lại phản ví dụ**: coi phản ví dụ như một hạt giống kiểm thử
  tính chất; đưa nó vào `cargo run` / `verum run` để kiểm tra máy cụ
  thể.
- **Phản ví dụ cho các mục tiêu nhiều lượng từ**: cải thiện báo cáo
  Skolem hóa để các lỗi «tồn tại x» nêu tên biến bị lượng từ hóa thay vì
  một hằng Skolem tổng hợp.
- **Tích hợp IDE**: phản ví dụ dưới dạng chú giải nổi nội tuyến khi di
  chuột trong VS Code (xem [LSP](../tooling/lsp.md)).

---

## Xem thêm {#see-also}

- [Định tuyến SMT](./smt-routing.md) — hậu phương nào đã đưa ra phán
  quyết `sat`.
- [Chứng minh](./proofs.md) — khi bạn viết chứng minh, chiến thuật thất
  bại và mục tiêu còn dư của nó sẽ được hiển thị thay thế.
- [Tinh chỉnh hiệu năng](./performance.md) — cách đo hồ sơ và tăng tốc
  kiểm chứng.
- [Quy trình CLI](./cli-workflow.md) — các cờ phản ví dụ trong ngữ cảnh.
