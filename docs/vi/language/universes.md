---
sidebar_position: 9
title: "Vũ trụ kiểu và kiểm tra cấp bậc"
description: "Hệ thống phân cấp Type(n), vũ trụ mệnh đề, các ràng buộc cấp bậc và giới hạn của đa hình vũ trụ."
locale: "vi"
canonicalId: "language/universes"
canonicalSha256: "e3ce05a8f5b5b090"
slug: "/vi/docs/language/universes"
---

# Vũ trụ kiểu {#universes}

Một vũ trụ (universe) dùng để phân loại các kiểu. Những kiểu giá trị thông
thường như `Int` và `Bool` thuộc về `Type(0)`, còn được viết là `Type`. Bản thân
vũ trụ `Type(0)` lại thuộc về `Type(1)`; `Type(1)` thuộc về `Type(2)`, và cứ thế
tiếp tục.

Hầu hết các chương trình không cần chú thích vũ trụ:

```verum
fn identity<A>(value: A) -> A { value }
```

Các cấp bậc vũ trụ trở nên quan trọng khi một API nhận vào các kiểu hoặc khi
một chứng minh định lượng trên các kiểu. Chúng phân biệt giữa một kiểu với vũ
trụ chứa nó; một vũ trụ không phải là phần tử cư ngụ của chính nó.

## Bắt đầu nhanh {#quick-start}

Tham số hóa một bản ghi ở mức `Type` (`Identity<T>`) và hàm tạo tổng quát
(`wrap<T>`) trên các giá trị `Type 0` thông thường trong một chương trình
chạy được:

```verum
type Identity<T> is { value: T };

fn wrap<T>(x: T) -> Identity<T> {
    Identity { value: x }
}

fn main() {
    let a = wrap(42);
    let b = wrap("Type0");
    assert_eq(a.value, 42);
    assert_eq(b.value, "Type0");
    print(f"universes ok: {a.value}, {b.value}");
}
```

## Hệ thống phân cấp {#the-hierarchy}

| Biểu thức | Vũ trụ chứa nó |
|---|---|
| `Int`, `Bool` | `Type(0)` |
| `Type(0)` | `Type(1)` |
| `Type(1)` | `Type(2)` |
| `Prop` | `Type(1)` |

Theo ký hiệu toán học, `Type(n) : Type(n + 1)`. Đây là một quy tắc hình thành
(formation rule), tách biệt với **tính tích lũy (cumulativity)**: một kiểu
thuộc vũ trụ thấp hơn có thể được xem xét trong vũ trụ cao hơn khi bất đẳng
thức cấp bậc yêu cầu được thiết lập. Cả hai quy tắc đều không cho phép đồng
nhất một cấp bậc với cấp bậc kế tiếp của nó.

Các chú thích cụ thể sử dụng các cấp bậc số nguyên không âm:

```verum
fn retain_type(value: Type(1)) -> Type(1) { value }
```

Ví dụ này kiểm tra một chữ ký ở mức kiểu. Nó không đưa vào biểu diễn thời gian
chạy cho các kiểu tùy ý hay một phép toán để thanh tra các chứng minh.

## Biểu thức cấp bậc và ràng buộc {#level-expressions-and-constraints}

Biểu diễn cấp bậc nội bộ gồm các hằng số, biến, phép kế tiếp (`succ`) và phép
lấy giá trị lớn nhất (`max`). Phép kế tiếp và phép lấy giá trị lớn nhất giữ
nguyên toàn bộ các toán hạng của chúng, bao gồm cả các biểu thức lồng nhau.
Một biến có danh tính mờ (opaque identity): định danh của nó không bao giờ được
dùng làm cấp bậc số của nó.

Các phương trình sau đây mô tả đại số cấp bậc; chúng là ký hiệu toán học,
không phải cú pháp mã nguồn bổ sung:

```text
succ(u)       = u + 1
max(u, v)     = max(v, u)
max(u, u)     = u
succ(max(u,v)) = max(succ(u), succ(v))
```

Phép so sánh cấp bậc và phép giải ràng buộc trả lời hai câu hỏi khác nhau:

- **So sánh phổ quát:** quan hệ có đúng với mọi phép gán số tự nhiên hay không?
  Ví dụ, `u ≤ max(u, v)` là hợp lệ, trong khi `u ≤ v` không có căn cứ đối với
  các tham số độc lập.
- **Giải ràng buộc tồn tại:** có tồn tại một phép gán cho các siêu biến
  (metavariable) suy luận sao cho thỏa mãn mọi ràng buộc đã thu thập hay không?
  Phép gán phải được kiểm tra đối chiếu với các ràng buộc gốc trước khi được
  chấp nhận.

Việc tìm ra một phép gán không phải là chứng minh rằng một quan hệ đúng với mọi
phép khởi tạo. Các phép kiểm tra kiểu con và đẳng thức không coi một biến chưa
được giải là bằng chứng cho một quan hệ.

Phần triển khai giới hạn kích thước biểu thức, công việc tìm kiếm và các kết
quả khả dĩ mà bộ giải có thể biểu diễn. Tình trạng cạn kiệt tài nguyên, thiếu
phép gán, chu trình và tràn số học không thể tạo ra một phép kiểm tra cấp bậc
thành công. Một tìm kiếm có giới hạn thất bại không nhất thiết có nghĩa là bài
toán toán học không giới hạn tương ứng vô nghiệm.

## Đa hình vũ trụ tường minh {#explicit-universe-polymorphism}

Các chú thích cụ thể `Type` và `Type(n)` khả dụng mà không cần bật đa hình vũ
trụ. Các chú thích ký hiệu như `Type(u)` yêu cầu bật `universe_polymorphism`
trong cấu hình hệ thống kiểu của dự án:

```toml
[types]
universe_polymorphism = true
```

Việc bật `universe_polymorphism` yêu cầu `[types].dependent = true` (được bật
theo mặc định). API của bộ kiểm tra kiểu và pha phân tích ngữ nghĩa tuân thủ
thiết lập này; các lệnh CLI độc lập `verum check` và `verum build` hiện vẫn để
`universe_polymorphism` ở trạng thái tắt ngay cả khi đã thiết lập trong
`Verum.toml` hoặc truyền qua `--universe-poly`.

Một khai báo đưa vào một tên cấp bậc; các chú thích phân giải tên đó trong phạm
vi từ vựng (lexical scope) ấy:

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
```

Cách viết bộ gắn kết (binder) thay thế là `u: Level`. Một tham số cấp bậc không
phải là giá trị thời gian chạy cũng không phải là một kiểu thông thường. Một
cấp bậc chưa được khai báo là lỗi, và hai khai báo không liên quan cùng dùng
tên `u` có danh tính tách biệt. Mỗi lời gọi nhận các biến suy luận mới cho các
tham số cấp bậc của khai báo. Các lần xuất hiện lặp lại của một tham số dùng
chung phép thế của lời gọi đó; các lời gọi độc lập không dùng chung một cấp
bậc được suy luận:

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
fn first(value: Type(1)) -> Type(1) { retain_at(value) }
fn second(value: Type(2)) -> Type(2) { retain_at(value) }
```

Tham số vẫn giữ tính cứng (rigid) trong khi thân hàm của nó được kiểm tra. Một
thân hàm không thể đánh đồng các cấp bậc đã khai báo độc lập chỉ vì một lời gọi
có thể gán cho chúng cùng một giá trị. Tương tự, truyền một giá trị từ
`Type(2)` qua `retain_at` không hợp thức hóa việc trả về nó dưới dạng `Type(1)`.

Một ràng buộc khả gọi (callable bound) có thể tham chiếu đến cùng cấp bậc với
hàm bao quanh nó:

```verum
fn apply<universe u, F: fn() -> Type(u)>(f: F) -> Type(u) { f() }
fn one(f: fn() -> Type(1)) -> Type(1) { apply(f) }
fn two(f: fn() -> Type(2)) -> Type(2) { apply(f) }
```

Ở đây `F: fn() -> Type(u)` ràng buộc kết quả của việc gọi một đối tượng khả
gọi; nó không phải là ràng buộc hình thành `F: Type(u)`. Thân hàm và các ràng
buộc khả gọi của nó dùng chung một phép thế cấp bậc tại mỗi lời gọi. Các hàm
có tên và bao đóng (closure) phải thỏa mãn ràng buộc, và một chú thích kiểu trả
về tường minh của bao đóng không thể thay thế cho kết quả được yêu cầu. Một bí
danh bất biến của một hàm đa hình vẫn giữ lại các lượng từ và ràng buộc từ khai
báo của nó. Các giá trị hàm có định kiểu và các đối số bậc cao giữ lại các
nghĩa vụ đang chờ xử lý cho đến khi các kiểu xung quanh chúng được suy luận.

Việc nhập (import) hàm tự do bảo toàn các lượng từ cấp bậc thông qua các mô-đun
mã nguồn và siêu dữ liệu thư viện đã được kiểm tra kiểu. Một chữ ký siêu dữ
liệu được diễn giải (elaborate) trong mô-đun sở hữu nó theo các quy tắc kiểm
tra mã nguồn. Các lược đồ lưu trữ cũ và các bộ gắn kết cấp bậc sai định dạng
đòi hỏi phải xây dựng lại hoặc sửa thư viện; chúng không được diễn giải như các
kiểu không bị ràng buộc. Việc xuất bản siêu dữ liệu thư viện kiểm tra chữ ký
hàm tự do mang theo đối chiếu với mã nguồn khai báo của nó, bao gồm cả các chú
thích cấp bậc và các hợp đồng (contract). Một tên ngắn và cách viết định danh
đầy đủ kèm chủ sở hữu chính xác cùng xác định một khai báo; một hậu tố trùng
khớp ở mô-đun khác thì không. Chỉ khớp tên và số lượng tham số là chưa đủ.

Suy luận lời gọi xử lý các đẳng thức cấp bậc có cấu trúc, với phép hợp thành
phép thế có kiểm tra và phát hiện chu trình. Các phương trình đòi hỏi tìm kiếm
tổng quát hơn trên các biểu thức giá trị lớn nhất có thể bị từ chối. Các ràng
buộc loại (kind bound) vũ trụ như `A: Type(u)`, các chữ ký bậc cao mang vũ trụ,
và siêu dữ liệu phương thức độc lập mang vũ trụ bị từ chối cho đến khi các quy
tắc hình thành và bộ gắn kết của chúng được mang xuyên suốt quá trình kiểm tra.
Các tham số vũ trụ định danh (nominal), bao gồm các bộ gắn kết cấp bậc cục bộ
của phương thức trong một khai báo định danh, vẫn chưa được hỗ trợ trong siêu
dữ liệu thư viện. Các hằng số và biến tĩnh có chú thích vũ trụ cũng yêu cầu một
vật mang khai báo được hỗ trợ.

Siêu dữ liệu thư viện bảo toàn các chú thích vũ trụ cụ thể trong các trường của
bản ghi định danh và trong chữ ký giao thức. Các chú thích trường và phương
thức mang theo được diễn giải trong mô-đun sở hữu chúng; các đối số kiểu thông
thường vẫn tách biệt với các cấp bậc vũ trụ. Trình biên dịch và dịch vụ ngôn
ngữ (language-service) sử dụng cùng một bộ nạp khai báo. Ví dụ:

```verum
public type Carrier<A> is {
    public value: Type(1),
    public extra: A,
};

fn read(x: &Carrier<Int>) -> Type(1) { x.value }
fn payload(x: &Carrier<Int>) -> Int { x.extra }
```

Việc nhập khai báo này bảo toàn cả cấp bậc của `value` lẫn đối số của `extra`.
Việc thay đổi `read` để trả về `Type(0)` sẽ bị từ chối. Các chú thích kết quả
giao thức nhận cùng các phép kiểm tra cấp bậc, bao gồm cả các lời gọi thông
qua ràng buộc giao thức định danh đầy đủ. Trình đọc lưu trữ kiểm tra khai báo
mang theo đối chiếu với bố cục cấu trúc của bộ mô tả và từ chối các khai báo
xung đột cho cùng một chủ sở hữu. Các phép nhập theo tên, phép nhập đại diện
(wildcard) và chuỗi tái xuất (re-export) bảo toàn kiểu khai báo chuẩn tắc trong
siêu dữ liệu thư viện. Các phép nhập kiểu riêng tư và các gắn kết đổi tên vẫn
mang tính cục bộ đối với mô-đun của khai báo: một kiểu không liên quan có cùng
tên không thể bù đắp cho một phép nhập bị thiếu. Siêu dữ liệu khai báo xung đột
hoặc một môi trường nhập đã thay đổi phải bị từ chối trước khi một kiểu được lưu
đệm có thể được tái sử dụng. Một lần nạp khai báo thất bại không thể chứng thực
kiểu tạm thời hay các hàm tạo biến thể của nó cho lần tra cứu sau. Các phép kiểm
tra này không thiết lập sự truyền tải và thực thi hoàn toàn các ràng buộc đẳng
thức giao thức tổng quát hoặc kiểu liên kết qua mọi đường dẫn lưu trữ, cũng
không chứng minh mọi bố cục thời gian chạy hay toàn bộ một trình biên dịch.

### Bản ghi có trường mang giá trị kiểu {#records-with-a-type-valued-field}

Một trường đứng trước có kiểu `Type` có thể xác định kiểu của một trường đứng
sau. Trong ví dụ này, việc chọn `Int` cho `carrier` đòi hỏi một giá trị thuộc
kiểu `Witness<Int>` cho `witness`.

```verum
public type Witness<A> is { public value: A };
public type Pack is { public carrier: Type, public witness: Witness<carrier> };

fn pack(w: Witness<Int>) -> Pack {
    Pack { witness: w, carrier: Int }
}

fn repack(x: &Pack) -> Pack {
    Pack { witness: x.witness, carrier: x.carrier }
}

fn forward<T>(x: &T) -> &T { x }

fn repack_alias(x: &Pack) -> Pack {
    let alias = forward(x);
    Pack { witness: alias.witness, carrier: x.carrier }
}
```

Khai báo thiết lập mối phụ thuộc này. Các đối số đặt tên có thể xuất hiện theo
bất kỳ thứ tự nào. Trong `repack`, cả hai phép chiếu đều xuất phát từ cùng một
gắn kết bất biến. Khi có tham số thứ hai `y: &Pack`, việc thay thế `x.witness`
bằng `y.witness` sẽ thất bại vì hai vật mang (`carrier`) không có đẳng thức
được thiết lập.

Trong `repack_alias`, bộ kiểm tra có thể lần theo thân của `forward` quay về đầu
vào của nó. Một bí danh cục bộ bất biến bảo toàn danh tính đó. Nếu một hàm trợ
giúp chọn giữa hai tham chiếu, riêng kiểu trả về của nó không thể xác định vật
mang nào đã cung cấp chứng nhân (`witness`). Bộ kiểm tra từ chối phép chiếu phụ
thuộc thông qua kết quả đó.

Để thay đổi một vật mang, hãy khởi tạo bản thay thế hoàn chỉnh cùng với một
chứng nhân cho vật mang mới. Phép trải (spread) kế thừa một chứng nhân cũ phải
thỏa mãn cùng phép kiểm tra đó. Các phép ghi trực tiếp vào vật mang và mượn khả
biến (mutable borrow) vào trường đó bị từ chối. Đối với các phép chiếu phụ
thuộc, hãy sử dụng giá trị cục bộ bất biến hoặc tham chiếu dùng chung. Một gắn
kết khả biến có thể nhận một bản thay thế hoàn chỉnh. Một khi phép chiếu đã xác
định đối tượng nhận (receiver) trong kiểu của một chứng nhân, việc gọi một
phương thức với `&mut self` trên đối tượng nhận đó cũng bị từ chối. Một phương
thức được khai báo với `&self` vẫn có thể thanh tra nó. Quy tắc tương tự áp
dụng khi đối tượng nhận là một trường hoặc phương thức đến từ một ràng buộc
giao thức.

Thư viện chuẩn sử dụng mối quan hệ này trong `core.math.hott.NType`. Trường
`truncation` của nó có kiểu `IsTrunc<carrier, N>`, vì vậy cả vật mang của đối
tượng nhận lẫn chỉ số cắt cụt (truncation index) số nguyên của nó đều có ý
nghĩa. Các trường này có phạm vi hiển thị ở mức mô-đun.

Các kho lưu trữ VBC (mã byte Verum) giữ lại bản ghi khai báo và vị trí trường
của vật mang, đồng thời bảo toàn chỉ số `meta` `N` theo thứ tự tham số tổng
quát. Điều này bảo toàn khai báo; nó không cung cấp khả năng thực thi kiểu phụ
thuộc hoàn chỉnh. Mã thực thi có chứa phép chiếu kiểu trường chưa được thế bị
trình thông dịch và AOT từ chối. Các đối số tổng quát mơ hồ có thể che giấu một
phụ thuộc vật mang cũng bị từ chối cho đến khi vai trò kiểu hoặc giá trị của
chúng được xác lập từ khai báo đích.

Một chữ ký đã được kiểm tra không cung cấp biểu diễn thời gian chạy cho các kiểu
tùy ý. Đại số cấp bậc cũng không hàm ý hỗ trợ cho `imax`, các cấp bậc vô hạn
hay số học tùy ý bên trong `Type(...)`.

## Mệnh đề và tính toán {#propositions-and-computation}

`Prop` phân loại các mệnh đề; `Bool` là một kiểu dữ liệu với hai giá trị phân
biệt `true` và `false`. Kiểm tra một biểu thức Boolean và xây dựng một chứng
minh cho một mệnh đề là hai phép toán khác nhau.

Chỉ riêng việc phân tầng vũ trụ không thiết lập tính bất khả phân biệt của
chứng minh (proof irrelevance) cũng như việc xóa chứng minh an toàn. Những tính
chất đó phụ thuộc vào các quy tắc đẳng thức và khử của bộ kiểm tra chứng minh
cũng như phụ thuộc vào backend thực thi. Do đó sẽ là sai lầm nếu suy ra sự bằng
nhau tùy ý giữa các hạng tử chứng minh, hoặc quyền khử một chứng minh thành dữ
liệu thời gian chạy, chỉ từ một phép kiểm tra vũ trụ thành công.

Xem [DSL chứng minh](./proof-dsl.md) để biết cách xây dựng chứng minh được kiểm
tra và [kiểu tinh chỉnh](./refinement-types.md) để biết các nghĩa vụ trên các
giá trị thông thường.

## Ranh giới kiểm chứng {#verification-boundary}

Phần triển khai cấp bậc sử dụng một dạng chuẩn hữu hạn gồm một hằng số và các
hạng tử biến-cộng-độ-lệch. Các chứng minh Lean độc lập thiết lập ngữ nghĩa
chuẩn hóa và tính đúng đắn (soundness) của quy tắc sắp thứ tự phổ quát của nó.
Các phép kiểm tra phát lại chứng minh gắn kết một dạng chuẩn được tạo ra với
chính xác biểu thức nguồn của nó, bao gồm danh tính biến và các toán hạng lồng
nhau, trước khi suy ra một bất đẳng thức cấp bậc. Một chứng nhân không liên quan
không thể chứng thực một biểu thức khác.

Phép phát lại chứng minh độc lập cũng kiểm tra ánh xạ chính xác từ khai báo
sang siêu biến và các biểu thức cấp bậc đã được phân giải do phép khởi tạo tự
nhiên (native instantiation) tạo ra. Định lý phép thế bảo toàn ngữ nghĩa biểu
thị (denotation) dưới sự thống nhất định giá tường minh; các siêu biến chưa
được giải vẫn được lượng từ hóa phổ quát. Đối với các ví dụ đã giải, phép gán
được cung cấp được kiểm tra đối chiếu với từng gắn kết trước khi một phương
trình được chứng thực. Điều này phân biệt một phép thế hợp lệ với một cờ báo
thành công của bộ giải.

Kết quả này liên quan đến đại số cấp bậc và các chứng nhân đã được kiểm tra của
nó. Nó không phải là chứng minh cho toàn bộ trình biên dịch, runtime, bộ diễn
giải đa hình hay tính nhất quán của ngôn ngữ. Tương tự, chỉ riêng trạng thái
thành công của bộ giải SMT không chứng thực một phép gán vũ trụ: phần triển khai
sẽ đánh giá lại các ràng buộc gốc và phép thế thu được.

## Xem thêm {#see-also}

- [Kiểu phụ thuộc](./dependent-types.md)
- [Kiểu tinh chỉnh](./refinement-types.md)
- [DSL chứng minh](./proof-dsl.md)
- [Tham chiếu ngữ pháp — Kiểu](../reference/grammar-ebnf.md#2-7-types)
