---
sidebar_position: 34
title: "Các quy tắc ngôn ngữ"
description: "Các quy tắc chuẩn dạng khiến toàn bộ các lớp lỗi không thể biểu đạt được — tầm nhìn khả kiến của hàm tạo và tính rõ ràng của phép bằng boolean."
locale: "vi"
canonicalId: "language/language-laws"
canonicalSha256: "6eb710511af9503b"
slug: "/vi/docs/language/language-laws"
---

# Các quy tắc ngôn ngữ {#language-laws}

Triết lý thiết kế của Verum là những bảo đảm giá trị nhất chính là những
điều mà ngôn ngữ khiến ta **không thể biểu đạt nổi hành vi vi phạm** —
không phải do linter bắt lỗi, không phải do trình biên dịch sửa hộ, mà
đơn giản là không tồn tại trong ngôn ngữ. Trang này ghi chép lại các
*quy tắc ngôn ngữ* (language laws): những quy tắc chuẩn dạng đặt lên
trên văn phạm. Thứ tự ưu tiên toán tử và quá trình phân tích cú pháp
không bao giờ bị thay đổi bởi một quy tắc — quy tắc chỉ từ chối những
chương trình mà ngữ nghĩa của chúng sẽ gây ngạc nhiên một cách âm thầm.

Các quy tắc được triển khai qua ba giai đoạn: **warn** (mặc định — vi
phạm vẫn biên dịch kèm chẩn đoán cảnh báo), **strict**
(`VERUM_LANGUAGE_LAWS=strict` — vi phạm trở thành lỗi), và cuối cùng là
mặc định nghiêm ngặt kèm một lối thoát tương thích cũ được ghi chép rõ
ràng. `VERUM_LANGUAGE_LAWS=legacy` tắt hoàn toàn các quy tắc này.

:::caution{title="Chế độ này chỉ cấu hình qua biến môi trường"}
Không có cờ `--language-laws`. Lệnh `verum check --language-laws=strict`
thoát với thông báo `error: unexpected argument '--language-laws' found`;
biến môi trường được đọc một lần cho mỗi tiến trình, vì vậy hãy đặt nó
ngay trong lệnh:

```bash
VERUM_LANGUAGE_LAWS=strict verum check my_file.vr
```
:::

**Warn có nghĩa là chương trình vẫn biên dịch, và quá trình phân giải
gây nghi ngờ vẫn diễn ra.** Đó chính là mục đích của giai đoạn này, và
rất đáng để quan sát trước khi đọc các quy tắc bên dưới. Tệp sau không
khai báo gì và nhắc đến một hàm tạo thuộc về một kiểu trong thư viện
chuẩn mà nó chưa từng nạp (`mount`):

```verum
fn main() {
    let x = AdjointReversible;
    print("built");
}
```

```
$ verum check probe.vr
warning<E430>: bare constructor 'AdjointReversible' resolves outside
               this file's mount horizon to 'Reversibility'

$ VERUM_LANGUAGE_LAWS=strict verum check probe.vr
error<E100>: unbound variable: AdjointReversible
error: compilation failed with 1 error
```

Hãy lưu ý điều mà chế độ strict làm và không làm: nó thu hồi phép phân
giải ngoài tầm nhìn, khiến tên đó không còn gì để ràng buộc và lời từ
chối xuất hiện như một lỗi **biến chưa ràng buộc** thông thường. Nó không
xuất hiện dưới dạng `E430`, và cũng không mang theo gợi ý "hãy định danh
đầy đủ hoặc mount nó" của quy tắc. Hãy xem nội dung cảnh báo khi bạn
cần biết *vì sao* một tên lại thành chưa ràng buộc trong chế độ strict.

## Quy tắc 1 — Tầm nhìn khả kiến của hàm tạo {#law-1-constructor-visibility-horizon}

Một hàm tạo biến thể trần (không định danh đầy đủ) chỉ hợp lệ khi kiểu
tổng sở hữu nó nằm trong *tầm nhìn nạp* (mount horizon) của tệp:

* kiểu đó được **khai báo trong cùng tệp**, hoặc
* kiểu đó được **nêu tên bởi một lệnh `mount` tường minh** của tệp (trực
  tiếp, hoặc qua danh sách trong ngoặc nhọn — việc nạp một tên biến thể
  sẽ đưa kiểu sở hữu nó vào tầm nhìn), hoặc
* kiểu đó là một trong ba **kiểu mang prelude**: `Maybe`, `Result`,
  `Ordering` — các hàm tạo của chúng (`Some`, `None`, `Ok`, `Err`,
  `Less`, `Equal`, `Greater`) có thể viết trần ở mọi nơi.

Ngoài tầm nhìn đó, hãy viết hàm tạo có định danh đầy đủ: `Type.Variant`.
Lệnh nạp đại diện (`mount m.*`) nhập các kiểu và hàm nhưng **không** mở
rộng tầm nhìn hàm tạo trần.

```verum
mount core.database.sqlite.native.hooks_api.op.{UpdateOp, UoInsert};

fn ok() -> UpdateOp {
    UoInsert                    // trong tầm nhìn: được mount tường minh
}

fn also_ok() -> core.database.sqlite.native.hooks_api.op.UpdateOp {
    UpdateOp.UoInsert           // định danh đầy đủ: luôn hợp lệ
}

fn flagged() -> SomeOtherEnum {
    StrayCase                   // E430: hàm tạo trần nằm ngoài tầm nhìn
                                // mount của kiểu nó — hãy viết
                                // `SomeOtherEnum.StrayCase` hoặc mount nó.
                                // LÀ CẢNH BÁO ở giai đoạn mặc định: hàm này
                                // vẫn biên dịch, và `StrayCase` gắn vào bất kỳ
                                // chủ sở hữu nào mà bộ phân giải chọn. Chỉ là lỗi
                                // dưới `VERUM_LANGUAGE_LAWS=strict`.
}
```

### Lý do {#why}

Hai mô-đun thư viện khác nhau có thể dùng lại tên biến thể một cách hợp
lệ (`UoInsert` vừa là thao tác móc cập nhật *vừa* là sự kiện kiểm toán;
hàng tá kiểu cùng đặt tên biến thể `IoError`). Nếu không có quy tắc tầm
nhìn, việc phân giải một hàm tạo trần đòi hỏi các heuristic phân xử
toàn cục — và mọi heuristic đôi khi lại chọn nhầm chủ sở hữu *một cách âm
thầm*, tạo ra giá trị sai kiểu hoặc sai thẻ. Tầm nhìn biến chủ sở hữu
thành một **sự kiện cục bộ, tất định của tệp**: hoặc có đúng một kiểu đã
nạp khai báo tên đó, hoặc chương trình nói rõ điều đó một cách tường
minh.

Chẩn đoán: `E430` (ngoài tầm nhìn, kèm gợi ý liệt kê các chủ sở hữu ứng
viên) và `E431` (hai kiểu trong tầm nhìn cùng khai báo một hàm tạo — hãy
định danh đầy đủ để hết nhập nhằng).

```verum
public type A is Pending | Done;
public type B is Pending | Failed;

let x = Pending;      // E431: hàm tạo trần 'Pending' nhập nhằng giữa các chủ sở hữu khả kiến A, B
let y = A.Pending;    // định danh tường minh: không nhập nhằng
```

`E431` được phát ra bất kể thứ tự khai báo — việc tráo đổi `A` và `B`
vẫn tạo ra cùng một chẩn đoán nhập nhằng thay vì âm thầm chọn một chủ sở
hữu. Ở giai đoạn **warn** mặc định, bộ kiểm tra kiểu báo `E431` và bước
hạ bậc mã byte vẫn từ chối hàm tạo nhập nhằng chưa phân giải; dưới
`VERUM_LANGUAGE_LAWS=strict`, `E431` là một lỗi cứng. Cung cấp kiểu chủ
sở hữu kỳ vọng (chẳng hạn qua tham số hàm hoặc chú thích kiểu trả về)
hoặc định danh đầy đủ hàm tạo (`A.Pending`) sẽ giải quyết dứt điểm tình
trạng này.

## Quy tắc 2 — Tính rõ ràng của phép bằng boolean {#law-2-boolean-equality-clarity}

Bên trong một chuỗi `&&` / `||` trần, một phép `==` hoặc `!=` mà **cả hai
toán hạng đều là `Bool`** phải được đặt trong ngoặc đơn khi biểu thức
nối kề bên nó cũng là một nguyên tử boolean:

```verum
fn law(a: Bool) -> Bool
    ensures (a && a) == a       // tường minh: hợp lệ
{
    a
}

fn vacuous(a: Bool) -> Bool
    ensures a && a == a         // E432: phân tích cú pháp thành `a && (a == a)`,
                                // tức thực chất chỉ là `a` — với các toán hạng Bool
                                // CẢ HAI cách hiểu đều vượt qua kiểm tra kiểu,
                                // nên lỗi phân tích bị che giấu âm thầm
{
    a
}
```

Các phép so sánh thông thường không bị ảnh hưởng — `x == a || x == b` và
`n >= 0 && flag == true` vẫn giữ nguyên hoàn toàn như cũ.

### Lý do {#why-1}

`==` gắn kết chặt hơn `&&` trong Verum, giống như ở hầu hết các ngôn
ngữ, và điều đó không thay đổi — một sự thay đổi độ ưu tiên toán tử sẽ
âm thầm phân tích cú pháp lại các chương trình sẵn có, đây là rủi ro di
trú tệ hại hơn bất kỳ lỗi biên dịch nào. Vấn đề hẹp hơn thế: khi các
toán hạng là boolean, *cả hai* cách hiểu đều vượt qua kiểm tra kiểu, nên
không có gì báo cho bạn biết chương trình đang mang nghĩa khác với điều
nó viết. Trong các mệnh đề `requires`/`ensures`, đây là dạng lỗi tồi tệ
nhất có thể xảy ra — một định luật boolean viết sai có thể biến thành một
hằng đúng (tautology) và *được chứng minh một cách rỗng*. Quy tắc này
chuyển sự sai lệch âm thầm đó thành `E432`, in ra cây phân tích thực tế
bên cạnh cả hai cách hiểu có ngoặc.

## Quy tắc 3 — Ràng buộc không thể bác bỏ {#law-3-irrefutable-binding}

Có ba vị trí ràng buộc đúng một lần với đúng một giá trị, nên mẫu được
dùng ở bất kỳ vị trí nào trong số đó phải khớp trong mọi trường hợp:
**tham số hàm** (khớp với bất kỳ giá trị nào phía gọi truyền vào), lệnh
**`let`** thông thường, và **mệnh đề `let` của biểu thức tổng hợp** (ràng
buộc một lần cho mỗi hàng).

```verum
let n = 5;
let 7 = n;                       // E429: hằng số chỉ khớp một giá trị trong vô số giá trị
let 1..=9 = n;                   // E429: một khoảng, cùng lý do phản đối
let 1 | 2 = n;                   // E429: một nhánh thay thế có thể thất bại

set{ y for x in xs let 7 = x }   // E429: mệnh đề ràng buộc một lần cho mỗi hàng
```

Trường hợp có thể bác bỏ có cấu trúc cú pháp riêng — `let … else { … }`
— và biểu thức tổng hợp lọc bằng mệnh đề `if` *trước khi* ràng buộc:

```verum
let Maybe.Some(x) = v else { return; };

set{ pair.1
     for email in addresses
     if email.split_once(&"@") is Maybe.Some(_)
     let pair = email.split_once(&"@").unwrap() }
```

### Lý do {#why-2}

Một mẫu không khớp sẽ chẳng ràng buộc gì cả, và không có gì báo cho bạn
biết điều đó. Trường hợp tham số được đo đạc đầu tiên:
`fn handle(Event.Keypress(code): Event)` khi được gọi với
`Event.Click(999)` đã trả về một handle biến thể thô từ một hàm khai
báo trả về `Int` — không phải panic, không phải phần tải (payload), mà là
một giá trị sai thuộc một kiểu sai. Trường hợp biểu thức tổng hợp còn tệ
hơn, vì phép hạ bậc của nó là một ràng buộc vô điều kiện không có phép
kiểm tra khớp: biến ràng buộc giữ một khe phần tải chưa kiểm tra và lần
đọc trường đầu tiên trên đó sẽ giải tham chiếu con trỏ null.

Khác với Quy tắc 1 và 2, quy tắc này không phân giai đoạn — E429 là lỗi
ở cả ba vị trí, không có chế độ warn, bởi không tồn tại cách hiểu nào
mà chương trình đó được thiết kế để chạy đúng.

:::caution{title="Nửa quy tắc về biến thể hiện chưa được thực thi"}
`let Maybe.Some(x) = v;` không có `else` hiện vẫn được chấp nhận và vẫn
ràng buộc một phần tải chưa kiểm tra. Việc quyết định tính có thể bác bỏ
cho một biến thể cần kiểu đã phân giải — `let UserId(n) = id;` trên một
kiểu bao bọc (newtype) chỉ có một biến thể luôn khớp và phải giữ hợp lệ
— trong khi bước kiểm tra phát ra E429 lại chỉ đọc cú pháp của mẫu. Mã
nguồn hiện tại không có bất kỳ `let Type.Variant(…)` định danh đầy đủ nào
thiếu `else`, và năm chỗ tháo cấu trúc biến thể đều đã dùng `let … else`.
Phép kiểm kê chỉ gói gọn trong một dòng, và con số nó in ra mới là điều
đáng kể:

```bash
grep -rnE '^\s*let\s+[A-Z][A-Za-z0-9_]*\.[A-Z][A-Za-z0-9_]*\(' \
     --include='*.vr' core vcs core-tests tests \
  | tee /dev/stderr | grep -vc else
```

Năm dòng ra stderr, và `0` — không có dòng nào thiếu `else`. Hãy luôn
viết như vậy bất cứ khi nào kiểu có nhiều hơn một biến thể.
:::

## Tương tác với kiểm chứng {#interaction-with-verification}

Quy tắc 1 và 2 tồn tại trước hết cho bề mặt chứng minh. Một `ensures`
rỗng (vacuous) còn tệ hơn một `ensures` thất bại; một hàm tạo gắn nhầm
chủ sở hữu tạo ra nghĩa vụ chứng minh cho sai kiểu. Dưới
`@verify(thorough)` và hồ sơ tất định, chế độ nghiêm ngặt (strict) của
các quy tắc này được ngầm kích hoạt. Quy tắc 3 không cần phân giai đoạn —
một ràng buộc không xảy ra thì không thể mang nghĩa vụ chứng minh nào về
chính giá trị của nó.
