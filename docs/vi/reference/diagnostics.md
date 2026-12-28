---
sidebar_position: 13
title: "Mã chẩn đoán"
description: "Các mã chẩn đoán bạn có nhiều khả năng gặp nhất, ý nghĩa của chúng và nguyên nhân thường gặp."
locale: "vi"
canonicalId: "reference/diagnostics"
canonicalSha256: "38fe76912fe3afb8"
slug: "/vi/docs/reference/diagnostics"
---

# Mã chẩn đoán {#diagnostic-codes}

Mỗi chẩn đoán của trình biên dịch đều mang một mã ổn định:

```
error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
  --> src/main.vr:5:18
   │
 5 │     let y: Int = xs;
   │                  ^^
```

Trang này đề cập đến những mã bạn có nhiều khả năng gặp nhất, chứ không phải tất cả — danh mục riêng của trình biên dịch chứa nhiều mã hơn đáng kể, và lệnh `verum explain <code>` sẽ in mô tả cho bất kỳ mã nào, dù có được liệt kê ở đây hay không.

Các mã được nhóm theo danh mục, và dải số cho bạn biết giai đoạn nào đã từ chối chương trình. Điều đó thường đủ để biết nên tìm ở đâu: mã `E1xx` có nghĩa là trình biên dịch không tìm thấy một tên nào đó, nên vấn đề nằm ở `mount` hoặc lỗi chính tả; mã `E4xx` có nghĩa là nó đã tìm thấy mọi thứ nhưng các kiểu không khớp nhau.

| Dải | Danh mục | Giai đoạn |
|-------|----------|-------|
| `E0xx` | Phân tích cú pháp | Tách từ tố và phân tích cú pháp |
| `E1xx` | Phân giải tên | Gắn kết tên với khai báo |
| `E2xx` | Mô-đun | Phân giải `mount` và khả năng hiển thị |
| `E3xx` | Bộ nhớ | CBGR (tham chiếu thế hệ dựa trên quyền năng): di chuyển, mượn, vòng đời |
| `E4xx` | Kiểu | Suy luận, hợp nhất, giao thức |
| `E5xx` | Kiểm chứng | Hợp đồng, kiểu tinh chỉnh, SMT |
| `E6xx` | Ngữ cảnh | Hệ thống phụ thuộc `using [...]` |
| `E7xx` | Bất đồng bộ | Future, tác vụ, hủy bỏ |
| `E8xx` | FFI | Ranh giới ngoại lai và ABI |
| `E9xx` | Nội bộ | Lỗi trình biên dịch — vui lòng báo cáo |

## Bắt đầu nhanh {#quick-start}

Viết các biểu thức `match` bao quát hết kiểu tổng (ngăn lỗi `E0601`) và phân rã
`let ... else` đầy đủ định danh (tránh lỗi `E429`) trong một ví dụ chạy được không có lỗi chẩn đoán:

```verum
type ParseCode is Ok(Int) | BadToken(Text);

fn render_code(c: &ParseCode) -> Text {
    match c {
        ParseCode.Ok(n) => f"ok:{n}",
        ParseCode.BadToken(tok) => f"err:{tok}",
    }
}

fn main() {
    // Exhaustive match prevents E0601; qualified variant binding avoids E429
    let res = ParseCode.Ok(200);
    assert_eq(render_code(&res), "ok:200");
    let Maybe.Some(v) = Maybe.Some(7) else { panic("missing") };
    assert_eq(v, 7);
    print(f"ref-diagnostics ok: {render_code(&res)}");
}
```

## Mã bốn chữ số là một hệ thống đánh số khác {#four-digit-codes-are-a-different-scheme}

Một mã có BỐN chữ số sau chữ `E` không tuân theo bảng trên, và việc đọc nó như thể có tuân theo sẽ dẫn bạn sang nhầm giai đoạn: `E0101` là một lỗi **bộ nhớ**, không phải lỗi phân tích cú pháp.

    error<E0101>: use-after-free detected          ← memory, not E0xx parse
    error<E0900>: denied lint: unstable intrinsic  ← lint, a category the
                                                     three-digit table has no
                                                     range for at all

| Dải | Danh mục | Số mã | Ví dụ |
|-------|----------|-------|---------|
| `E00xx` | Phân tích cú pháp / Nội bộ | 11 | `E0001` kỳ vọng thân hàm hoặc dấu chấm phẩy |
| `E01xx` | Bộ nhớ | 3 | `E0101` phát hiện dùng sau khi giải phóng (use-after-free) |
| `E02xx` | Kiểu | 5 | `E0203` kiểu lỗi của toán hạng `?` không chuyển đổi được |
| `E03xx` | Kiểu / Ngữ cảnh / Kiểm chứng | 19 | `E0307` ràng buộc giao thức nâng cao không được thỏa mãn |
| `E04xx` | Mô-đun / Tên / Phân tích cú pháp / Kiểu | 15 | `E0401` khởi động thư viện chuẩn không phân giải được bề mặt mô-đun |
| `E05xx` | Lint / Kiểm chứng | 2 | `E0500` lint bị từ chối (chung) |
| `E06xx` | Kiểu | 2 | `E0601` các mẫu chưa bao quát hết |
| `E07xx` | Ngữ cảnh / Nội bộ | 3 | `E0700` trình sinh mã VBC (mã byte Verum) nhận sai dạng đầu vào |
| `E08xx` | Ngữ cảnh / Nội bộ | 4 | `E0800` đơn hình hóa VBC (mã byte Verum) nhận sai dạng đầu vào |
| `E09xx` | Lint | 7 | `E0900` lint bị từ chối: hàm nội tại không ổn định |
| `E10xx` | Lint | 6 | `E1000` lint bị từ chối: giai đoạn không được sử dụng |

## Nhóm mã phân tích cú pháp dùng hệ thập lục phân {#the-parse-family-is-hexadecimal}

Bốn mươi tám mã mang một CHỮ CÁI ở vị trí bạn tưởng là chữ số — từ `E0A0` đến `E0E2`. Chúng không phải lỗi đánh máy. Nhóm mã phân tích cú pháp được đánh số theo HỆ THẬP LỤC PHÂN ngay từ đầu: `E010` là lỗi phân tích cú pháp thứ 16, không phải thứ 10, và `E0E2` là lỗi phân tích cú pháp thứ 226. Bên dưới `E0A0`, mọi mã đều chỉ viết bằng các chữ số, nên không có gì trên trang làm lộ cơ số — đó là lý do cả nhóm trông giống hệ thập phân cho đến khi gặp chữ cái.

Mỗi mã trong số 48 mã đó đều là lỗi phân tích cú pháp, nên hàng `E0xx` ở bảng đầu tiên vẫn là nơi đúng để tra cứu.

    error<E0E2>: Parse error: 'assert!' is Rust macro syntax, not valid in Verum
      help: did you mean `assert(...) (without !)`?

| Dải | Số lượng | Đầu | Cuối |
|-------|-------|-------|------|
| `E0Axx` | 13 | `E0A0` throw thiếu biểu thức | `E0AC` yield không hợp lệ |
| `E0Bxx` | 16 | `E0B0` đối số kiểu tổng quát thiếu ngoặc nhọn đóng | `E0BF` toán tử một ngôi không hợp lệ |
| `E0Cxx` | 10 | `E0C0` hằng gắn thẻ thiếu chuỗi | `E0C9` mẫu let không hợp lệ |
| `E0Dxx` | 6 | `E0D0` dấu phân cách thừa ở cuối | `E0D5` tham số hình dạng rỗng |
| `E0Exx` | 3 | `E0E0` dùng từ khóa Rust | `E0E2` cú pháp macro Rust |

Dải `E0Exx` là dải chuyển đổi từ Rust, và nó có đúng ba mã — một từ khóa Rust (`E0E0`), một tên kiểu Rust (`E0E1`), một lời gọi macro `name!(...)` (`E0E2`). Đó là ba mã duy nhất trong toàn bộ danh mục có phần mô tả nhắc đến Rust.

Danh mục bao gồm bốn hệ thống mã lỗi — mã ba chữ số (`Exxx`), mã bốn chữ số (`E0xxx`), mã phân tích cú pháp thập lục phân (`E0Axx`–`E0Exx`), và 70 mã lỗi meta thời điểm biên dịch (`M000`–`M607`) — cùng các mã cảnh báo (`W…`). Các mục bên dưới trình bày các nhóm mã ba chữ số, là những mã mà các chương trình thông thường hay gặp phải; đối với bất kỳ mã nào thuộc bất kỳ hệ thống nào trong số đó, `verum explain <code>` sẽ in mục của nó, và riêng với `E0E2` nó sẽ in toàn bộ bảng ánh xạ Rust sang Verum.

## Phân tích cú pháp — `E0xx` {#parse-e0xx}

| Mã | Ý nghĩa | Có phát ra? |
|------|---------|----------|
| `E001` | hằng ký tự chưa được kết thúc | có |
| `E002` | chuỗi thoát không hợp lệ | có |
| `E003` | hằng số không hợp lệ | có |
| `E004` | hằng ký tự rỗng | có |
| `E005` | cú pháp nội suy không hợp lệ | có |
| `E006` | từ tố/ký tự không xác định | có |
| `E007` | hằng số thực dấu phẩy động không hợp lệ | **không** |

`E007` là một mục trong danh mục không có vị trí phát ra lỗi: một số thực sai định dạng được báo cáo bằng mã hằng số nguyên hoặc bằng `E001` tại từ tố theo sau nó. Nó được trích dẫn ở đây vì mã này tồn tại và người đọc tìm kiếm nó cần biết điều đó, thay vì thắc mắc vì sao nó không bao giờ xuất hiện.

Một lỗi phân tích cú pháp đáng nêu riêng, vì thoạt đầu đọc khá lạ: đặt trực tiếp một hằng bản ghi làm đối tượng kiểm tra của `match` khiến bộ phân tích cú pháp hiểu dấu `{` của hằng bản ghi là thân của `match`.

```verum
match Shape.Rect { w: 3, h: 4 } { ... }   // E087 / E018
let s = Shape.Rect { w: 3, h: 4 };        // bind first
match s { ... }
```

## Phân giải tên — `E1xx` {#name-resolution-e1xx}

| Mã | Ý nghĩa | Có phát ra? |
|------|---------|----------|
| `E100` | biến chưa được định nghĩa | có |
| `E101` | không tìm thấy kiểu — không có khai báo nào có tên đó trong phạm vi | có |
| `E102` | sai số lượng đối số cho hàm hoặc phương thức | có |
| `E103` | không tìm thấy trường trên kiểu | có |
| `E104` | định nghĩa trùng lặp | **không** |
| `E105` | tên mơ hồ — nó có thể trỏ tới nhiều giao thức, hoặc được nhập từ nhiều mô-đun | có |
| `E106` | chỗ giữ chỗ kiểu chưa được phân giải | có |

`E104` không có vị trí phát ra lỗi — việc khai báo lại được báo cáo dưới các mã kiểu. `E106` kích hoạt khi một kiểu được *tham chiếu nhưng chưa bao giờ được định nghĩa*, khác với `E101` (tên kiểu chưa được định nghĩa tại điểm sử dụng).

`E102` cũng bao gồm việc gọi hàm với quá ít đối số — thông báo sẽ nêu rõ số lượng tham số:

```
error<E102>: Function requires at least 5 arguments, got 4 (calling `verify_pss_prehashed`)
```

`E103` là mã cần đọc kỹ khi tên một trường *trông có vẻ* đúng. Nó có nghĩa là kiểu không có trường như vậy — thường là do đổi tên mà điểm gọi chưa cập nhật theo (`pre_release` so với `prerelease`, `peer_addr` so với `peer`).

## Mô-đun — `E2xx` {#module-e2xx}

| Mã | Ý nghĩa | Có phát ra? |
|------|---------|----------|
| `E200` | không tìm thấy mục nhập | **không** — xem bên dưới |
| `E201` | nhập vòng (circular import) | có |
| `E202` | lỗi khả năng hiển thị — mục được gọi không hiển thị từ mô-đun này | có |
| `E203` | không tìm thấy mô-đun | **không** — xem bên dưới |
| `E204` | phụ thuộc hằng số vòng | có |

:::note{title="Thiếu mục nhập và mô-đun được báo cáo dưới mã E401 và E402"}
`E201` (nhập vòng), `E202` (lỗi khả năng hiển thị — thực thi tính riêng tư của mô-đun và trường), và `E204` (phụ thuộc hằng số vòng) đang được trình kiểm tra kiểu phát ra tích cực.

`E200` và `E203` là các mục danh mục không có vị trí phát ra lỗi. Mô-đun bị thiếu và ký hiệu nhập bị thiếu được báo cáo dưới các mã kiểu `E4xx` thay thế:

```verum
mount core.zzz.nothing;                      // error<E402>: module `core.zzz` not found
mount core.collections.list.{NoSuchSymbol};  // error<E401>: cannot find `NoSuchSymbol` in module …
```

Nếu bạn thấy `E402` cho một mô-đun bị thiếu hoặc `E401` cho một ký hiệu bị thiếu trong câu lệnh `mount`, hãy tra cứu bảng `E4xx` bên dưới — những mã đó mang nhiều ý nghĩa ngoài các lỗi tra cứu mô-đun.
:::

Đối với `E202` trên một [trường bản ghi](/vi/docs/language/types#field-visibility), hãy sử dụng hàm khởi tạo hoặc các phương thức truy cập công khai của kiểu đó. Nếu trình biên dịch báo thiếu [siêu dữ liệu khả năng hiển thị](/vi/docs/architecture/vbc-bytecode#archive-compatibility-and-field-visibility), hãy biên dịch lại cog khai báo từ mã nguồn.

## Bộ nhớ — `E3xx` {#memory-e3xx}

| Mã | Ý nghĩa |
|------|---------|
| `E310` | xung đột mượn; cũng bao gồm sử dụng sau khi di chuyển, chỉ số không hợp lệ, và một tham chiếu `&checked` có thể thoát ra ngoài phạm vi |
| `E311` | trường đã được mượn — không thể mượn trong khi một trường của nó đang bị mượn |
| `E312` | lỗi vòng đời |
| `E313` | không thể di chuyển một giá trị trong khi nó đang bị mượn |
| `E314` | xung đột mượn |
| `E302` | giá trị affine được dùng trong vòng lặp |
| `E303` | giá trị tuyến tính không được tiêu thụ đúng một lần |
| `E304` | giá trị affine được dùng nhiều hơn một lần |
| `E305` | sử dụng giá trị chưa khởi tạo hoặc chỉ khởi tạo một phần |
| `E306` | vi phạm năng lực (capability) |
| `E320` | cấp phát ngăn xếp vượt quá giới hạn an toàn |
| `E321` | phát hiện đệ quy không bị chặn |
| `E370` | vi phạm tính dương (positivity) trong một kiểu đệ quy |

Xem [CBGR](../language/cbgr.md) để biết mô hình tham chiếu ba tầng mà các chẩn đoán này thực thi.

## Kiểu — `E4xx` {#type-e4xx}

Bốn mã trong nhóm này mang nhiều hơn một ý nghĩa. Bảng dưới đây giữ nguyên cách diễn đạt của danh mục, vì ý nghĩa thứ hai thường là lỗi mà bạn sẽ gặp phải:

| Mã | Ý nghĩa |
|------|---------|
| `E400` | không khớp kiểu |
| `E401` | không tìm thấy một tên trong mô-đun được nêu; cũng là phép gán hoặc ép kiểu không hợp lệ |
| `E402` | **không tìm thấy mô-đun**; cũng là `Send` chưa được triển khai, và phép toán số học trộn lẫn `Int`/`Float` |
| `E403` | kiểu vô hạn (tự tham chiếu); cũng là `Sync` chưa được triển khai, và hàm chưa được định nghĩa |
| `E404` | kiểu được suy luận chưa được xác định đầy đủ — hãy chú thích kiểu cho nó; cũng là thiếu triển khai giao thức, và trường hoặc phương thức không xác định |
| `E405` | phương thức của giao thức chưa được triển khai |
| `E406` | suy luận kiểu thất bại |
| `E407` | kiểu đệ quy không có gián tiếp |
| `E408` | sai số lượng đối số giá trị phụ thuộc |
| `E412` | giá trị không phải là một hàm |
| `E413` | tham số kiểu hằng (const generic) không khớp |
| `E414` | kiểu mơ hồ: không thể suy luận nếu thiếu thêm ngữ cảnh |
| `E415` | tên không phải là một kiểu |
| `E416` | `?` được sử dụng bên ngoài hàm |
| `E417` | chu trình giữa các định nghĩa kiểu |
| `E418` | kiểu tồn tại thoát ra ngoài phạm vi của nó |
| `E419` | ràng buộc tồn tại không được thỏa mãn |
| `E420` | không khớp bậc loại (kind) |
| `E421` | sai số lượng tham số của hàm tạo kiểu |
| `E422` | không thể phân giải kiểu liên kết |
| `E423` | kiểu liên kết mơ hồ |
| `E424` | vi phạm ràng buộc phủ định |
| `E425` | chồng lấn chuyên biệt hóa |
| `E426` | ràng buộc bậc cao hơn (higher-kinded) không được thỏa mãn |
| `E429` | một mẫu có thể thất bại (refutable) nằm ở vị trí bắt buộc phải luôn khớp |
| `E434` | thao tác không khả dụng một cách tường minh trong runtime này hoặc khai báo `@stub_runtime` không hợp lệ |

`E400` bao gồm các lỗi không khớp kiểu giá trị, quyền tham chiếu và thuộc tính của đối tượng có thể gọi, cũng như các lỗi thiếu phương thức và không phân giải được đối tượng nhận (receiver) trong quá trình kiểm tra kiểu phương thức.

### `E429` — mẫu phải luôn khớp {#e429-the-pattern-has-to-match}

Ba vị trí chỉ gắn kết đúng một lần vào đúng một giá trị, nên một mẫu được dùng tại đó phải luôn khớp trong mọi trường hợp: tham số hàm (khớp với bất kỳ gì bên gọi truyền vào), một lệnh `let` thông thường, và mệnh đề `let` của biểu thức liệt kê (comprehension) (gắn kết một lần cho mỗi hàng).

```verum
let n = 5;
let 7 = n;                       // E429: a literal matches one value of many
let 1..=9 = n;                   // E429: a range, same objection
let 1 | 2 = n;                   // E429: an or-pattern, an alternative can fail

set{ y for x in xs let 7 = x }   // E429: the clause binds once per row
```

Trường hợp có thể thất bại có dạng riêng của nó — `let … else { … }` — và một biểu thức liệt kê lọc bằng mệnh đề `if` TRƯỚC khi gắn kết:

```verum
let Maybe.Some(x) = v else { return; };            // fine

set{ pair.1
     for email in addresses
     if email.split_once(&"@") is Maybe.Some(_)    // filter first
     let pair = email.split_once(&"@").unwrap() }  // then bind
```

:::caution{title="Mẫu biến thể trong lệnh let thông thường"}
Các mẫu biến thể có định danh kiểu như `let Maybe.Some(x) = v;` không có nhánh
`else` bị từ chối với `error<E429>` ở cả ba vị trí bắt buộc phải luôn khớp
(`let`, tham số hàm, và các mệnh đề `let` của biểu thức liệt kê). Các mẫu
biến thể trần không có định danh kiểu như `let Some(x) = v;` hiện chưa được
kiểm tra về mặt cú pháp vì việc quyết định tính có thể thất bại khi không có
phần định danh đòi hỏi phải có thông tin kiểu đã phân giải. Luôn viết
`let … else` bất cứ khi nào kiểu được khớp có nhiều hơn một biến thể.
:::

Vì `E401` và `E402` mang các lỗi tra cứu mô-đun song song với lỗi kiểu, hãy đọc cả thông báo chẩn đoán lẫn mã lỗi. `E200` và `E203` vẫn là các mục danh mục được giữ chỗ và không có vị trí phát ra lỗi.

Đối với `E400`, hãy đọc thông báo để xác định thông tin kiểu nào đang sẵn có.

**Trình biên dịch không thể suy luận kiểu của đối tượng nhận.** Trong `item.consume()`, đối tượng nhận là `item`. Hãy kiểm tra định nghĩa của nó xem có lỗi nào trước đó không. Nếu một lời gọi trong biểu thức khởi tạo bị lỗi, hãy sửa lời gọi đó trước rồi kiểm tra lại. Nếu đối tượng nhận là một tham số closure không có ràng buộc, hãy cung cấp kiểu cho nó. Khi thông báo nêu một kiểu cụ thể và một phương thức bị thiếu, hãy kiểm tra chính tả của tên phương thức và các giao thức trong phạm vi.

**Lỗi không khớp kiểu** nêu rõ kiểu kỳ vọng và kiểu mà biểu thức tạo ra. Các trường hợp phổ biến bao gồm những tình huống sau.

**Vật chứa không phải là phần tử của nó.**

```verum
let mut xs: List<Int> = List.new();
let y: Int = xs;
// error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
```

Phép lập chỉ mục trả về phần tử — `let y: Int = xs[0];` — và `xs.len()` trả về số lượng phần tử. Một tập hợp không bao giờ thay thế cho một số nguyên. Xem [Dấu hiệu ép kiểu ngầm](../language/coercion-markers.md) để biết những kiểu nào có thể thay thế cho kiểu nào, và vì sao các vật chứa bị loại trừ.

**Kiểu tổng không phải là phần tải của nó.**

```verum
let m: Maybe<Int> = xs.first();
let z: Int = m;
// error<E400>: Type mismatch: expected 'Int', found 'None(Unit) | Some(Int)'
```

Hãy mở bọc nó một cách chủ đích — bằng `match`, `unwrap_or`, `?` — để trường hợp vắng mặt có câu trả lời rõ ràng.

**Một `Maybe` bị bọc hai lần.**

```verum
fn head(xs: &List<Int>) -> Maybe<Int> {
    Maybe.Some(xs.first())   // xs.first() is ALREADY Maybe<Int>
}
// error<E400>: Type mismatch: expected 'Int', found 'Maybe<Int>'
```

Cách sửa là trả về trực tiếp `xs.first()`.

**Một lời gọi gián tiếp cần có chữ ký đã được phân giải.**

Khi trình biên dịch không thể xác định kiểu của một hàm được lưu trữ, thông báo chẩn đoán sẽ chỉ ra một tham số theo vị trí tính từ 1 hoặc trỏ tới kiểu trả về. Hãy kiểm tra các đối số kiểu được cung cấp khi khởi tạo hoặc gọi hàm. Đối với một kiểu liên kết chưa được phân giải, hãy kiểm tra xem triển khai giao thức nào cung cấp nó. Lỗi giới hạn độ lồng ghép hoặc kích thước kiểu có nghĩa là trình biên dịch không thể hoàn tất việc kiểm tra chữ ký.

**Truy cập mảng gốc cần biết bố cục lưu trữ.**

Một mảng cố định có thể dùng lưu trữ đóng gói (packed) hoặc biểu diễn dạng danh sách. Để đọc độ dài hoặc truy cập một phần tử, trình biên dịch mã máy phải biết bố cục nào đi tới thao tác đó. Hãy kiểm tra các giá trị trả về trên từng nhánh và các đối số được truyền cho hàm được nêu tên trong thông báo chẩn đoán.

Đối với lỗi bên trong một hàm, số thứ tự lệnh VBC (mã byte Verum) là vị trí đánh số từ 0 trong mã byte của hàm đó. Một thông báo nhắc đến việc kiểm tra tham số thay vào đó trỏ tới bố cục đối số đầu vào. Hãy đính kèm tên hàm và toàn bộ thông báo chẩn đoán khi báo cáo sự cố.

**Ràng buộc của đối tượng có thể gọi tách biệt với các thuộc tính quan sát được của nó.**

Khi các ràng buộc thuộc tính của đối tượng có thể gọi xung đột nhau, chẩn đoán sẽ hiển thị cả ràng buộc bắt buộc lẫn thông tin thân hàm sẵn có. Ví dụ, `bound: excludes {Async}` cam kết thực thi đồng bộ, trong khi `bound: unrestricted` không đưa ra cam kết nào như vậy. `observed: unknown` có nghĩa là chưa xác lập được tập thuộc tính thân hàm hữu hạn nào; nó không có nghĩa là hàm được biết là bất đồng bộ hay đồng bộ. Một cận trên như `bound: at most {Async}` cho phép thuộc tính đó mà không khẳng định rằng nó đã được quan sát thấy. Một `observed: {Async}` đã biết được hiển thị với tiền tố `async fn`, và một `observed: Pure` đã biết không mang thuộc tính bất đồng bộ.

Các chú thích trong ngoặc vuông này là bằng chứng chẩn đoán, không phải cú pháp mã nguồn. Một hàm gọi lại (callback) có thuộc tính không xác định vẫn không thể thỏa mãn một ràng buộc loại trừ `Async`. Xem [Hàm](../language/functions.md) để biết các chú thích cho đối tượng có thể gọi.

`E407` có nghĩa là một kiểu chứa chính nó mà không có gián tiếp — một giá trị của nó sẽ cần kích thước vô hạn. Hãy chèn `Heap<T>`, giúp đặt phần xuất hiện đệ quy phía sau một lần cấp phát vùng nhớ động:

```verum
type Tree is Leaf(Int) | Node { left: Heap<Tree>, right: Heap<Tree> };

let left: Tree = Tree.Leaf(1);
let right: Tree = Tree.Leaf(2);
let t = Tree.Node { left: Heap.new(left), right: Heap.new(right) };
match t {
    Leaf(v)             => print(v),
    Node { left, right } => print(0),
}
```

Lưu ý rằng một phép *duyệt* đệ quy trên một cây như vậy cần mở `Heap` trước khi truyền nút con đi tiếp — việc truyền `left` vào nơi kỳ vọng `&Tree` sẽ gây lỗi `E400`, chứ không phải `E407`.

## Kiểm chứng — `E5xx` {#verification-e5xx}

| Mã | Ý nghĩa |
|------|---------|
| `E500` | vi phạm hợp đồng |
| `E501` | vị từ kiểu tinh chỉnh không hợp lệ; cũng bao gồm: một hàm meta được khai báo thuần túy nhưng lại có tác dụng phụ |
| `E502` | một hàm meta sử dụng các ngữ cảnh runtime, vốn không khả dụng tại thời điểm biên dịch |
| `E503` | một hàm thuần túy có tác dụng phụ |
| `E504` | `.await` được sử dụng bên ngoài ngữ cảnh bất đồng bộ |
| `E505` | hàm đồng đệ quy (corecursive) không sinh giá trị |
| `E506` | đối số meta vi phạm kiểu tinh chỉnh của nó |

`E501` từ chối chương trình khi một vị từ kiểu tinh chỉnh không hợp lệ (`invalid refinement predicate`) hoặc khi một `meta fn` thực hiện tác dụng phụ (`must be pure but has side effects`). Xem [Kiểu tinh chỉnh](../language/refinement-types.md).

`E504` được trình kiểm tra kiểu phát ra khi `.await` xuất hiện bên ngoài ngữ cảnh bất đồng bộ (`async fn`, khối `async`, hoặc closure `async`).

## Ngữ cảnh — `E6xx` {#context-e6xx}

| Mã | Ý nghĩa | Có phát ra? |
|------|---------|----------|
| `E600` | ngữ cảnh chưa được cung cấp | có |
| `E601` | xung đột ngữ cảnh | **không** |
| `E602` | chu trình ngữ cảnh | **không** |
| `E603` | không khớp ngữ cảnh | có |
| `E604` | ngữ cảnh không được phép tại đây | có |
| `E605` | ngữ cảnh chưa được định nghĩa | có |
| `E606` | ngữ cảnh không có phương thức như vậy | có |
| `E607` | ngữ cảnh con không hợp lệ | có |
| `E608` | đã sử dụng ngữ cảnh bị loại trừ | có |
| `E609` | vi phạm ngữ cảnh phủ định bắc cầu | có |
| `E610` | giao thức không phải ngữ cảnh nằm trong mệnh đề `using` | có |
| `E611` | vi phạm ngữ cảnh phủ định trực tiếp | có |
| `E612` | xung đột bí danh ngữ cảnh | có |
| `E613` | ngữ cảnh được sử dụng nhưng không được khai báo trong chữ ký hàm | có |

`E600` có nghĩa là một hàm khai báo `using [Database]` đã được gọi từ một phạm vi không có `provide` cho ngữ cảnh đó. Xem [Hệ thống ngữ cảnh](../language/context-system.md).

`E601` và `E602` là các mục danh mục được giữ chỗ và không có vị trí phát ra lỗi đang hoạt động. Lỗi khả năng hiển thị được báo cáo dưới mã [`E202`](#module-e2xx), và tên mơ hồ được báo cáo dưới mã [`E105`](#name-resolution-e1xx).

## Bất đồng bộ — `E7xx`, FFI — `E8xx`, Nội bộ — `E9xx` {#async-e7xx-ffi-e8xx-internal-e9xx}

:::warning{title="Phần lớn các mã trong các dải này đều được giữ chỗ"}
Chỉ có bốn mã trong bảng này (`E707`, `E803`, `E804`, và `E808`) được trình biên dịch phát ra tích cực. Mười mã còn lại (`E700`–`E702`, `E800`–`E802`, và `E900`–`E902`) là các mục danh mục được giữ chỗ và không có vị trí phát ra lỗi.

| Mã | Ý nghĩa | Có phát ra? |
|------|---------|----------|
| `E700` | future bị hủy bất ngờ | không |
| `E701` | vi phạm ranh giới bất đồng bộ | không |
| `E702` | lỗi ghép nối tác vụ (task join) | không |
| `E707` | lời gọi hàm unsafe hoặc triển khai giao thức unsafe yêu cầu một khối `unsafe` hoặc `unsafe implement` | có |
| `E800` | vi phạm FFI không an toàn | không |
| `E801` | không khớp ABI | không |
| `E802` | giải tham chiếu con trỏ null trong FFI | không |
| `E803` | kiểu không hợp lệ cho toán hạng hằng của hợp ngữ nội tuyến | có |
| `E804` | toán hạng đầu ra của hợp ngữ nội tuyến không phải là lvalue | có |
| `E808` | trùng lặp `provide` cho cùng một ngữ cảnh | có |
| `E900` | lỗi nội bộ trình biên dịch | không |
| `E901` | khẳng định của trình biên dịch thất bại | không |
| `E902` | trạng thái trình biên dịch không mong đợi | không |

Các mã được giữ chỗ được liệt kê vì chúng tồn tại trong danh mục chẩn đoán và `verum explain <code>` mô tả chúng. Các lỗi bất đồng bộ và FFI ngoài `E707`, `E803`, `E804`, và `E808` hiển thị dưới dạng lỗi kiểu `E4xx` hoặc `E504` (`.await` bên ngoài ngữ cảnh bất đồng bộ), và lỗi nội bộ trình biên dịch kết thúc bằng dấu vết ngăn xếp thay vì thông báo chẩn đoán có mã.
:::

Mã `E9xx`, nếu có bao giờ xuất hiện, là lỗi của trình biên dịch và không bao giờ là lỗi ở chương trình của bạn. Hãy báo cáo nó cùng với đầu vào nhỏ nhất tái hiện được lỗi.

## Cách đọc thông báo chẩn đoán {#reading-a-diagnostic}

Ba thói quen mang lại hiệu quả cao:

1. **Bắt đầu từ biểu thức lỗi sớm nhất.** Đối với lỗi không khớp kiểu, hãy so sánh `expected` với `found`. Có thể cần sửa chú thích kiểu hoặc sửa biểu thức. Nếu một lời gọi phương thức phía sau không có kiểu đối tượng nhận được suy luận, hãy kiểm tra lại nó sau khi đã sửa biểu thức trước đó.
2. **Tin vào dấu mũ `^` hơn là dòng mã.** Các dòng ngữ cảnh được hiển thị để định hướng; dấu `^^^^` đánh dấu biểu thức con đã thất bại.
3. **Một mã `E1xx` đứng trước một mã `E4xx` thường giải thích cho lỗi sau.** Một tên mà trình biên dịch không thể phân giải sẽ làm suy giảm mọi thứ phía sau nó. Hãy sửa chẩn đoán đầu tiên và chạy lại trước khi đọc phần còn lại.