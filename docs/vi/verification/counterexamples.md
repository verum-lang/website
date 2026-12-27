---
sidebar_position: 8
title: Phản ví dụ
description: "Tài liệu Verum: Phản ví dụ."
locale: "vi"
canonicalId: "verification/counterexamples"
canonicalSha256: "1a6ee1f7b5cc4d6c"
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

## Bắt đầu nhanh {#quick-start}

Kiểm chứng một hàm tính hiệu không âm toàn phần (`non_negative_diff`) với
`@verify(formal)` để không tồn tại phản ví dụ nào cho `ensures result >= 0`:

```verum
@verify(formal)
fn non_negative_diff(a: Int, b: Int) -> Int
    where ensures result >= 0
{
    if a >= b { a - b } else { b - a }
}

fn main() {
    assert_eq(non_negative_diff(10, 3), 7);
    assert_eq(non_negative_diff(3, 10), 7);
    assert_eq(non_negative_diff(5, 5), 0);
    print(f"counterexamples ok: diff={non_negative_diff(3, 10)}");
}
```

## 1. Khi nào phản ví dụ được phát sinh {#1-when-a-counterexample-is-emitted}

| Chiến lược | Có phát sinh phản ví dụ của bộ giải khi thất bại không? |
|---|---|
| `runtime` | Không — xác nhận lúc chạy gây panic với giá trị vi phạm trong quá trình thực thi. |
| `static` | Không có mô hình SMT — các chẩn đoán cú pháp/luồng dữ liệu được báo cáo mà không gọi bộ giải. |
| `fast` / `complexity_typed` / `formal` | Có — khi bộ giải trả về `sat` trên mục tiêu phủ định, `verum verify` báo cáo phản ví dụ đã trích xuất. |
| `proof` | Không có mô hình SMT trừ khi một chiến thuật ủy thác cho SMT; lỗi chiến thuật báo cáo chiến thuật thất bại và mục tiêu còn dư. |
| `thorough` / `reliable` / `certified` | Có — khi gặp `sat`, báo cáo phản ví dụ đã trích xuất (và gắn cờ mọi bất đồng kiểm chứng chéo). |
| `coherent_static` / `coherent_runtime` / `coherent` | Có trên các nghĩa vụ α được giải phóng bởi SMT; lỗi bộ giám sát ε / tính nhất quán báo cáo chẩn đoán nhất quán riêng. |
| `synthesize` | Không có mô hình phản ví dụ; bộ tổng hợp báo cáo khi không có thân ứng viên nào thỏa mãn đặc tả. |

Các nghĩa vụ trả về `unknown` (bộ giải hết thời gian hoặc chạm giới hạn
tài nguyên) KHÔNG tạo ra phản ví dụ — bộ giải không thể quyết định, nên
không có thể hiện vi phạm nào được dựng nên. Kết quả `unknown` được báo
cáo riêng kèm chẩn đoán phân biệt nó với `sat`.

---

## 2. Cấu trúc của một phản ví dụ {#2-anatomy-of-a-counterexample}

Khi `verum verify` gặp một hợp đồng hoặc nghĩa vụ an toàn có thể bị sai hóa,
nó kết xuất mô hình đã trích xuất thông qua `CounterExample::format_with_suggestions`:

```text
Counterexample:
  b = 0

Violates: divisor is non-zero (division by zero)

Suggestions:
  • Add precondition: requires b != 0
```

Mỗi phản ví dụ được kết xuất có tối đa ba khối:

1. **Các phép gán biến** (`Counterexample:`) — các cặp `name = value` đã sắp xếp
   được trích xuất từ mô hình của bộ giải (được bỏ qua khi nghĩa vụ bị vi phạm
   chỉ chứa các hằng số).
2. **Ràng buộc bị vi phạm** (`Violates:`) — văn bản nghĩa vụ mà mô hình làm sai hóa.
3. **Gợi ý** (`Suggestions:`) — các cách sửa bằng ngôn ngữ tự nhiên tùy chọn được
   suy ra từ ràng buộc bị vi phạm và các phép gán.

---

## 3. Báo cáo CLI và JSON {#3-cli-and-json-reporting}

`verum verify` in trực tiếp phản ví dụ trong báo cáo terminal khi thất bại
(thoát với mã `105`). Để thu nhận cùng kết quả đó ở dạng JSON máy đọc được
cho bảng điều khiển CI hoặc tích hợp trình soạn thảo, hãy truyền `--export <PATH>`
khi kiểm chứng một tệp:

```bash
verum verify src/arith.vr --function quotient --export report.json
```

Mỗi mục thất bại trong `results[]` mang mô hình đã kết xuất trong trường
văn bản `counterexample`:

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

Một mục `inconclusive` hoặc `timeout` không mang theo phản ví dụ vì bộ giải
không tạo ra mô hình làm sai hóa nào. Xem [Quy trình CLI](./cli-workflow.md)
để biết lược đồ báo cáo `--export` đầy đủ.

Ở lớp thư viện Rust (`verum_smt::counterexample`), bên gọi có thể kiểm tra
trực tiếp các trường có cấu trúc trên `CounterExample`
(`assignments: Map<Text, CounterExampleValue>`, `description: Text`,
`violated_constraint: Text`) và phân loại các vi phạm an toàn lúc chạy thông
qua `FailureCategory::meta()`.

---

## 4. Đường ống trích xuất {#4-extraction-pipeline}

Một phản ví dụ được dựng qua năm giai đoạn bên trong `verum_smt::counterexample`.

### 4.1 Trích xuất mô hình và đặt tên {#4-1-model-extraction-and-naming}

Khi tầng SMT trả về `sat`, `CounterExampleExtractor::new` nhận mô hình
của bộ giải và `extract(var_names, constraint)` duyệt qua nó một lần,
giữ lại các hằng số có tên khai báo khớp với một trong các biến được yêu
cầu và chuyển đổi mỗi phép diễn giải thành một `CounterExampleValue`
(`Int`, `Bool`, `Float`, `Text`, `Array`, `Record`, hoặc `Unknown`).

Trích xuất và đặt tên là CÙNG MỘT lượt duyệt, không phải hai:
`extract_value` tìm hằng số THEO TÊN VERUM CỦA NÓ trong các khai báo của
mô hình, vì vậy không có giai đoạn thô riêng biệt nào phải dịch ngược
từ đó ra.

Bản triển khai: `verum_smt::counterexample::CounterExampleExtractor` —
`new(&model)` rồi `extract(&var_names, constraint)`.

### 4.2 Định dạng mô tả {#4-2-description-formatting}

`CounterExample::new` suy ra `description` của nó từ các phép gán và
ràng buộc bị vi phạm: một ánh xạ phép gán rỗng cho ra
`Constraint '<c>' is always false`, còn nếu không, phần mô tả liệt kê
các cặp `name = value` theo thứ tự đã sắp xếp cùng với ràng buộc đó.

Đây là một bước định dạng trên mô hình, không phải một phép diễn giải
trừu tượng của mục tiêu.

Bản triển khai: `CounterExample::new` (hàm riêng tư
`generate_description` của nó); được kết xuất cho người dùng bởi
`CounterExample::format_with_suggestions`.

### 4.3 Tối tiểu hóa {#4-3-minimization}

Verum áp dụng tối tiểu hóa qua hai pha — một pha thuần túy, một pha
được bộ giải hỗ trợ:

**Pha 1: tối tiểu hóa cú pháp** (luôn được áp dụng). Lượt duyệt thuần
túy không gọi lại (`CounterExample::minimize_syntactic`) loại bỏ mọi
phép gán có tên biến không xuất hiện trong chuỗi ràng buộc bị vi phạm.
Các bộ giải SMT thường báo cáo những hằng vị từ trợ giúp mà người dùng
không bao giờ viết; lượt duyệt cú pháp sẽ gỡ bỏ chúng để phản ví dụ chỉ
đề cập đến các biến mà vi phạm thực sự phụ thuộc vào.

Khớp ranh giới từ: `x` chỉ được giữ lại khi ràng buộc chứa `x` như một
token định danh hoàn chỉnh — khớp chuỗi con trong `xyz` KHÔNG được tính.
Điều này giúp bộ tỉa giữ thái độ bảo thủ đối với âm tính giả (dương
tính giả thì rẻ — ta chỉ giữ thêm một biến không dùng; âm tính giả là
lỗi — ta sẽ che giấu mất một biến có liên quan).

**Pha 2: tối tiểu hóa gỡ lỗi delta**
(`CounterExampleMinimizer::minimize`, truy cập qua
`CounterExampleAnalyzer::minimize`). Nó nhận một vị từ `is_failing` do
bên gọi cung cấp và bỏ dần từng phép gán một, chỉ giữ lại một biến khi
việc gỡ bỏ nó khiến nghĩa vụ không còn thất bại nữa. Vị từ này là nơi
diễn ra lượt giải lại, nên cả chi phí lẫn mọi thời gian chờ theo truy vấn
đều thuộc về bên gọi thay vì chính `CounterExampleMinimizer`.

Cấu thành đường ống: `extract → minimize_syntactic → minimize`. Lượt
duyệt cú pháp thu hẹp miền đầu vào cho lượt gỡ lỗi delta; một bên gọi
không cung cấp vị từ nào sẽ chỉ chạy lượt cú pháp (không tốn chi phí
giải lại).

Các phép rút gọn được thực hiện theo TỪNG PHÉP GÁN (bỏ một biến và thử
lại). Thu hẹp giá trị bên trong một biến — tìm kiếm nhị phân một số
nguyên hướng về 0, thu gọn từng phần tử của `List<T>` — chưa được triển
khai, và cũng không có thời gian chờ tích hợp riêng trên lượt duyệt
tối tiểu hóa này.

### 4.4 Gợi ý {#4-4-suggestions}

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

### 4.5 Phân loại hạng mục lỗi {#4-5-failure-category-classification}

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
    proof required framework axiom: baez_dolan.aut_o_is_g2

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
| Cụ thể hóa lượng từ không giới nội | Giới hạn miền lượng từ (`forall i in 0..n`), bọc các biểu thức trong các hàm trợ giúp được phản chiếu thuần túy để việc trích xuất mẫu tự động thu được các phần đầu không diễn giải, hoặc phân rã thủ công bằng các bước `have`. |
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
- **Không được đảm bảo là tối tiểu.** Tối tiểu hóa cú pháp chỉ loại bỏ
  các biến không được tham chiếu, và gỡ lỗi delta theo từng phép gán không
  thu gọn từng giá trị vô hướng hay danh sách về 0 (với mọi lượt giải lại
  tuân theo `--timeout` của bên gọi). Với các nghĩa vụ lớn, các giá trị
  được báo cáo vẫn có thể rút gọn thêm được.
- **Không phải chứng minh của `P(x)` cho mọi `x` khác.** Một phản ví dụ
  chứng minh `¬∀ P`, tức tồn tại một phần tử làm sai hóa. Nó KHÔNG nói
  rằng «hầu hết mọi đầu vào đều làm sai hóa».
- **Không ổn định giữa các phiên bản bộ giải.** Các bộ điều hợp bộ giải
  khác nhau có thể chọn các mô hình khác nhau cho cùng một truy vấn có
  thể sai hóa (`sat`); phản ví dụ được báo cáo là phản ví dụ về đích đầu
  tiên trong cuộc đua danh mục (portfolio race).

---

## 10. Mở rộng {#10-extensions}

- **Gỡ lỗi delta ở cấp độ AST**: tối tiểu hóa chính chương trình, không
  chỉ đầu vào, để cô lập mâu thuẫn.
- **So sánh khác biệt phản ví dụ**: khi một chứng minh bắt đầu thất
  bại, so sánh phản ví dụ mới với phản ví dụ tốt cuối cùng đã biết.
- **Phát lại phản ví dụ**: coi phản ví dụ như một hạt giống kiểm thử
  tính chất; đưa nó vào `verum run` để kiểm tra máy cụ thể.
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
