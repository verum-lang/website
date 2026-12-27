---
sidebar_position: 11
title: "Tham chiếu"
description: "Tài liệu Verum: Tham chiếu."
locale: "vi"
canonicalId: "language/references"
canonicalSha256: "f3a3dc96fcdeb90b"
slug: "/vi/docs/language/references"
---

# Tham chiếu {#references}

Verum có ba tầng tham chiếu cùng với con trỏ thô. Cú pháp tham chiếu
lựa chọn một nghĩa vụ an toàn; nó không lựa chọn backend thực thi hay
chuyển giao quyền sở hữu của giá trị được tham chiếu.

| Dạng | Ai thiết lập tính hợp lệ? |
|---|---|
| `&T` / `&mut T` | Tham chiếu được quản lý dùng kiểm tra CBGR (tham chiếu thế hệ dựa trên quyền năng) lúc chạy khi cần. |
| `&checked T` / `&checked mut T` | Trình biên dịch phải thiết lập được bằng chứng cần thiết. |
| `&unsafe T` / `&unsafe mut T` | Lập trình viên chịu trách nhiệm về tính hợp lệ. |

Các tầng này độc lập với các [chế độ thực thi](/vi/docs/architecture/runtime-tiers)
thông dịch / bản địa (native). Các bố cục dưới đây mô tả cấu trúc lúc
chạy của CBGR, không phải một ABI hàm ngoại ổn định cho mọi tham chiếu
đã hạ bậc (lowered).

## Tổng quan sở hữu và mượn {#ownership-and-borrowing-at-a-glance}

| Dạng | Quyền sở hữu | Kiểm tra an toàn | Công dụng điển hình |
|---|---|---|---|
| `T` | Giá trị sở hữu (sao chép theo giá trị / di chuyển với `affine`) | Lúc biên dịch | Truyền dữ liệu mặc định và biến cục bộ |
| `&T` / `&mut T` | Tham chiếu mượn được quản lý | Kiểm tra đầu CBGR (~1.2–1.7 ns; ngân sách `< 15 ns`) | Mượn mặc định ở mọi nơi |
| `&checked T` / `&checked mut T` | Tham chiếu mượn tĩnh | Bằng chứng thoát từ trình biên dịch (0 ns) | Vòng lặp nóng đã chứng minh cục bộ |
| `&unsafe T` / `&unsafe mut T` | Tham chiếu mượn không kiểm tra | Bằng chứng an toàn của lập trình viên (0 ns) | Nội bộ unsafe đã kiểm toán & kernel |
| `Heap<T>` | Cấp phát heap duy nhất | Đầu CBGR + hủy xác định | Kiểu đệ quy, địa chỉ ghim ổn định |
| `Shared<T>` | Chủ sở hữu heap đếm tham chiếu nguyên tử | Đếm tham chiếu nguyên tử + CBGR | Trạng thái dùng chung bất biến / khả biến nội tại giữa các tác vụ |
| `*const T` / `*mut T` | Con trỏ ABI C thô | Cần `unsafe` để giải tham chiếu | Ranh giới FFI (`extern "C"`) và MMIO |

## Tầng 0 — `&T` (được quản lý) {#tier-0-t-managed}

Mặc định. Một tham chiếu 16 byte (`ThinRef<T>`) gồm:

- con trỏ 8 byte tới đối tượng;
- thẻ thế hệ 4 byte;
- 4 byte siêu dữ liệu kỷ nguyên / quyền năng (epoch/capability).

Đối với các kiểu không định kích thước (lát cắt, `dyn Protocol`), tham
chiếu là một `FatRef<T>` 32 byte mang thêm độ dài hoặc con trỏ bảng ảo
(vtable).

**Mỗi lần giải tham chiếu** thực hiện một bước kiểm tra CBGR đối chiếu
với phần đầu (header) của đối tượng, với ngân sách mục tiêu thiết kế
`< 15 ns` (được lược bỏ về `0 ns` khi phân tích thoát thăng cấp tham
chiếu lên `&checked T`). Nếu thế hệ đã tăng lên, bước kiểm tra sẽ hủy
bỏ với lỗi `UseAfterFreeError`.

```verum
fn first<T>(xs: &List<T>) -> &T { &xs[0] }
```

**Khi trình biên dịch có thể chứng minh tham chiếu không thể bị treo
(dangle)**, phân tích thoát (escape analysis) có thể chọn tầng checked
cho các lần sử dụng của nó và loại bỏ kiểm tra lúc chạy. Việc thăng tầng
là quyết định lúc biên dịch dựa trên luồng tham chiếu thực tế; chỉ riêng
một ví dụ ngắn không phải bằng chứng cho việc thăng tầng.

Một bản ghi truyền theo giá trị có thể giữ một tham chiếu khả biến. Ví
dụ, nếu trường bản ghi `entry.current` có kiểu `&mut Cell`, một phương
thức nhận `self` có thể gán cho `self.current.value`. Việc thay thế tham
chiếu trong `self.current` đòi hỏi quyền truy cập khả biến vào bản ghi.
Mượn bản ghi qua `&Entry` cấp quyền đọc dọc theo đường dẫn đó.

## Tầng 1 — `&checked T` (chi phí bằng 0) {#tier-1-checked-t-zero-cost}

Một con trỏ thô 8 byte đi kèm **bằng chứng lúc biên dịch** rằng con trỏ
còn sống trong suốt khoảng thời gian nó được sử dụng.

```verum
fn tight_loop(data: &checked List<Int>) -> Int {
    data.iter().fold(0, |acc, x| acc + x)
}
```

`&checked T` biểu thị yêu cầu về một tham chiếu được trình biên dịch
chứng minh. Nó hữu ích tại các ranh giới nơi các sự kiện về vòng đời và
bí danh (aliasing) sẵn có cho phân tích. Nó không phải là một phép ép
kiểu làm cho vùng nhớ tùy ý trở nên an toàn, và cũng không xóa bỏ nghĩa
vụ của bên gọi khi con trỏ bắt nguồn từ mã không an toàn.

`&checked T` thường được dùng:
- trên các đường nóng (hot paths) nơi ngay cả một lần kiểm tra CBGR cho
  mỗi lần giải tham chiếu cũng cộng dồn thành chi phí đáng kể (hàng tỷ
  vòng lặp mỗi khung hình);
- tại ranh giới hàm nơi bên gọi một cách tự nhiên cung cấp một tham chiếu
  ngắn hạn;
- trong mã số học / iterator tổng quát nơi phân tích thoát (escape
  analysis) của trình biên dịch hoạt động vững chắc.

## Tầng 2 — `&unsafe T` (bạn tự chứng minh) {#tier-2-unsafe-t-you-prove-it}

```verum
fn fast_copy(dst: &unsafe mut Byte, src: &unsafe Byte, n: Int) {
    unsafe { memcpy(dst, src, n); }
}
```

`&unsafe T` có cùng bố cục 8 byte như `&checked T` nhưng không đòi hỏi
bằng chứng từ trình biên dịch. Việc tạo ra, truyền đi và lưu trữ nó đều
an toàn; **giải tham chiếu** nó đòi hỏi một khối `unsafe { ... }`.

Bạn dùng `&unsafe T` khi:
- giao tiếp với mã C;
- trình biên dịch thực sự không thể kiểm chứng một tính chất mà bạn biết
  chắc chắn là đúng (ví dụ: con trỏ lấy từ vùng ánh xạ bộ nhớ);
- viết các nguyên thủy bên trong `core.mem`.

Trong mã ứng dụng, `&unsafe T` nên hiếm gặp — thường được gói gọn trong
một hàm duy nhất kèm chú thích giải thích nghĩa vụ an toàn.

## Các tầng làm receiver của phương thức {#tiers-as-method-receivers}

Receiver của một phương thức nhận tầng tham chiếu theo đúng cách như mọi
tham chiếu khác:

```verum
implement Counter {
    fn read(&self) -> Int { self.value }              // Tầng 0
    fn read_fast(&checked self) -> Int { self.value } // Tầng 1
    fn read_raw(&unsafe self) -> Int { self.value }   // Tầng 2
}
```

Cả ba đều là phương thức, được gọi theo cùng một cách — `c.read_fast()`.
Tầng chỉ thay đổi nghĩa vụ an toàn tham chiếu. Việc tra cứu phương thức
vẫn dùng kiểu khai báo của receiver.
Một receiver sở hữu (`%self`) và một receiver truyền theo giá trị
(`self`) cũng là phương thức; chỉ hàm không có receiver nào mới là hàm
liên kết (associated function), được gọi là `Counter.new()`.

## Quy tắc ép kiểu ngầm {#coercion-rules}

```
&checked T   ≤   &T             (mở rộng tự động)
&unsafe T    ≤   &checked T     (đòi hỏi `unsafe`)
&T           ↛   &checked T     (đòi hỏi chứng minh)
&T           ↛   &unsafe T      (đòi hỏi `unsafe`)
```

## Truy cập xuyên qua lớp bọc — `Deref` {#reaching-through-a-wrapper-deref}

`Deref` liên kết một lớp bọc với một `Target` và cung cấp tham chiếu tới
đích đó. Truy cập trường, đánh chỉ mục và tra cứu phương thức có thể đi
theo mối liên hệ này. Cách viết tường minh `(*wrapper).method()` làm cho
bước giải tham chiếu trung gian hiện rõ trong mã nguồn.

```verum
mount core.base.protocols.{Deref};

type Item is { answer: Int };
type Boxy<T> is { inner: T };

implement<T> Deref for Boxy<T> {
    type Target = T;
    fn deref(&self) -> &T { &self.inner }
}
```

Trong khai báo này, `Boxy<Item>` có `Target = Item`. Nó không trở thành
`Item`: lớp bọc vẫn giữ kiểu của chính nó và mọi phương thức được khai
báo trên nó. Các phương thức thuộc về receiver được ưu tiên hơn việc đi
xuyên qua chuỗi `Deref`. Một thao tác khả biến cũng cần tham chiếu khả
biến phù hợp và khế ước `DerefMut`; riêng `Deref` không cấp quyền đột
biến.

Dùng `&*guard` để mượn đích của một triển khai `Deref`. Nếu gắn kết là
khả biến và kiểu của nó triển khai `DerefMut`, `&mut *guard` mượn cùng
đích đó một cách độc quyền. Các phép ghi qua tham chiếu đó vẫn nhìn thấy
được qua `guard` sau khi phép mượn kết thúc.

Các ràng buộc tổng quát của bên gọi quyết định liệu một triển khai có
điều kiện có khả dụng trên lớp bọc hay không. Với `value: &Maybe<T>`
trong một hàm có `T: Clone`, `value.clone()` trả về `Maybe<T>`. Một giá
trị hiện diện sẽ sao chép tải trọng của nó một lần. Một giá trị rỗng trả
về `None`.

Đích của `Deref` được mượn ngay cả khi bản thân lớp bọc thuộc quyền sở
hữu. Do đó, gọi một phương thức nhận đích affine hoặc linear theo giá
trị đòi hỏi quyền sở hữu mà `Deref` không cung cấp. Các phương thức nhận
`&self` có thể xem xét đích nhiều lần. Sự phân biệt này cũng áp dụng
xuyên qua bí danh tham chiếu và các phép giải tham chiếu lồng nhau.

`Heap<T>` và `Shared<T>` khai báo mối liên hệ này trong thư viện chuẩn.
Khi một lớp bảo vệ affine triển khai `Drop`, một tham chiếu thu được qua
triển khai `Deref` hoặc `DerefMut` của nó chỉ có thể được dùng trong khi
lớp bảo vệ còn sống. Điều này cũng áp dụng khi lớp bảo vệ lưu một tham
chiếu tới dữ liệu sống lâu hơn nó. Hãy đọc hoặc cập nhật giá trị được
bảo vệ trước khi lớp bảo vệ rời khỏi phạm vi.

**Giới hạn đã biết:** receiver lớp bọc định danh đầy đủ, kết quả phương
thức nối chuỗi và trường lồng nhau xuyên qua `Deref` vẫn còn khoảng trống
trình biên dịch ở một số bản build. Cụ thể, một truy cập trực tiếp chạy
được trong trình thông dịch không chứng minh rằng một chuỗi tổng quát
nhập khẩu bảo toàn được kiểu của nó qua biên dịch bản địa. Các bản sửa
lỗi đang trong quá trình xác thực không phải là bảo đảm tương thích toàn
diện.

## Danh tính kiểu định danh đầy đủ {#qualified-type-identity}

Một tên định danh đầy đủ (qualified name) xác định mô-đun khai báo cũng
như kiểu dữ liệu. Gắn (mount) kiểu đó sẽ đưa vào một cách viết cục bộ cho
danh tính đó:

```verum
mount core.base.memory.{Shared};
mount core.sync.atomic.{AtomicBool};

type StopFlag is Shared<core.sync.atomic.AtomicBool>;
```

Ở đây `Shared<AtomicBool>` chỉ tới cùng một đối số kiểu với cách viết
định danh đầy đủ, vì lệnh `mount` tường minh phân giải `AtomicBool` về
khai báo đó. `Shared<Int>` là một thể hiện hóa (instantiation) khác. Hai
mô-đun không liên quan khai báo hai kiểu trùng tên ngắn không làm cho
hai kiểu đó có thể thay thế cho nhau.

Cùng quy tắc danh tính đó áp dụng bên trong tham chiếu và các đối số tổng
quát lồng nhau. Hãy dùng lệnh `mount` tường minh hoặc tên định danh đầy
đủ tại ranh giới mô-đun để làm rõ khai báo dự định; việc định danh đầy
đủ không thực hiện phép chuyển đổi kiểu. Xem
[Mô-đun](/vi/docs/language/modules).

**Giới hạn đã biết:** chữ ký nhập khẩu và tham số tham chiếu định danh
đầy đủ trong mã nguồn vẫn có lan truyền danh tính kiểu chưa hoàn chỉnh ở
một số nhánh trình biên dịch. Không rút ngắn tên kiểu để làm một kiểu
không liên quan trở nên chấp nhận được, hoặc coi chẩn đoán đoán trường
như bằng chứng rằng trình biên dịch đã chọn đúng bố cục bản ghi.

## Vòng đời tài nguyên {#resource-lifetime}

Khi một tham số hoặc kết quả hàm đòi hỏi một `Int`, nó có thể nhận một
số nguyên được mượn. Ví dụ, một hàm khai báo `fn slot(n: &Int) -> Int`
có thể trả về `n`, và bên gọi có thể dùng kết quả của nó làm chỉ số
mảng. Một bản ghi không bị hạn chế truyền theo cách này cung cấp một bản
sao độc lập. Một tham số có kiểu được chọn là `&T` giữ nguyên tham chiếu
và các quyền truy cập của nó.

Một bản ghi có thể giữ một lát cắt trỏ vào vùng lưu trữ do bên gọi sở
hữu. Với một trường `data: &[Int]`, `&cursor.data[i]` mượn một phần tử
của vùng lưu trữ đó. `&cursor.data[start..end]` mượn một dải có cùng ràng
buộc vòng đời. Một con trỏ đọc cục bộ có thể trả về một trong hai giá
trị này khi vùng lưu trữ nền vẫn còn sống. Lấy `&cursor.data` là mượn
chính trường mô tả nằm trong con trỏ đọc. Một phương thức có nhiều điểm
trả về phải thỏa mãn ràng buộc vòng đời trên mọi nhánh trả về.

Một phương thức có thể mượn một trường của phần tử được lưu trong danh
sách. Ví dụ, khi `row = &rows[i]`, phương thức `clone` trên `row.0` có
thể trả về một giá trị giữ tham chiếu tới chính trường của nó. Danh sách
nguồn phải còn sống trong khi bản sao giữ tham chiếu đó.

Một phương thức nhận `@noescape &mut self` và
`@noescape other: &Holder<T>` có thể trả về một tham chiếu vốn đã được
lưu trong một trong hai vật giữ. Cả hai phép mượn kết thúc khi lời gọi
trả về. Bên gọi có thể mượn lại receiver trong khi dùng kết quả, miễn là
giá trị được tham chiếu vẫn còn sống.

Một khung thăm dò (polling frame) có thể giữ một worker bằng tham chiếu
độc quyền và truyền một trường tạm (scratch) riêng biệt tới phương thức
của worker. Nếu worker trả về một `&Int` mà nó vốn đã giữ, bên gọi có
thể giữ tham chiếu đó sau khi khung bị tiêu thụ. Số nguyên gốc phải tiếp
tục còn sống. Một worker lưu tham chiếu tới trường tạm vào trạng thái
riêng của nó sẽ sống lâu hơn khung sở hữu trường tạm đó. Trình biên dịch
từ chối lời gọi đó ngay cả khi phương thức trả về một số nguyên thuộc
quyền sở hữu. Một bên gọi tổng quát kiểm tra triển khai worker được
chọn, bao gồm cả khi nó nhập khẩu giao thức và khung từ một kho lưu trữ
đã biên dịch.

Một bao đóng được trả về bên trong một biến thể giữ lại từng giá trị đã
bắt (captured). Một phương thức giao thức cụ thể được khai báo là
`fn command(&self) -> Job` có thể sao chép một trường `Int` bằng
`let n = self.n` và trả về `Job.Run(move || n)`. Lệnh này có thể chạy
sau khi mô hình ra khỏi phạm vi. Nếu `n` là một trường có kiểu `&Int`,
sao chép trường sẽ giữ nguyên tham chiếu gốc. Đối tượng được tham chiếu
của nó phải còn sống qua lần sử dụng cuối cùng của lệnh. Lấy `&self.n`
cho một trường `Int` là mượn chính mô hình và ngăn việc đột biến trường
đó trong khi lệnh giữ phép mượn. Các kiểm tra vòng đời này cũng áp dụng
khi bên gọi nhập khẩu triển khai từ một kho lưu trữ đã biên dịch.

Một tham chiếu mượn quyền truy cập vào một giá trị; chủ sở hữu tài
nguyên quyết định cách giá trị đó bị hủy. Truyền `&T`, giải tham chiếu
một lớp bọc, hoặc ép kiểu một địa chỉ không thiết lập một chủ sở hữu
mới. Do đó, các kiểm tra tính hợp lệ tham chiếu không thể thay thế hành
vi `Drop` đúng đắn.

Kỷ luật tài nguyên thuộc về giá trị, không thuộc về tham chiếu trỏ tới
nó. Khớp mẫu hoặc mượn lại một tham chiếu tới giá trị affine hoặc linear
không tiêu thụ chủ sở hữu. Việc đọc một tài nguyên theo giá trị từ vùng
lưu trữ được mượn bị từ chối, kể cả thông qua trường, phần tử bộ, đánh
chỉ mục và chuyển đổi đối số ngầm định. Các tầng tham chiếu không gỡ bỏ
yêu cầu sở hữu này.

**Giới hạn đã biết:** việc hủy đối tượng sở hữu bản địa tổng quát và
giải phóng lớp bảo vệ khóa (lock-guard) chưa hoàn chỉnh. Kiểm tra mutex
của trình thông dịch cũng có thể báo một khóa đã được giải phóng trong
khi lớp bảo vệ của nó vẫn đang trong phạm vi. Truy cập mượn có thể chạy
được trong khi vòng đời của chủ sở hữu bị sai; hãy xác thực quyền sở
hữu xuyên suốt quá trình dùng và dọn dẹp lớp bảo vệ trên từng backend.

Sử dụng một kết quả mượn bản địa qua các hàm truy cập khởi tạo lười
(lazy-initialization) cũng có thể thất bại sau khi khởi tạo thành công.
Chuỗi truy cập `root_supervisor()` là một trường hợp bị ảnh hưởng. Chỉ
kiểm tra riêng giá trị được lưu không xác thực được một tham chiếu trả
về xuyên qua toàn bộ chuỗi lời gọi. Xem
[mức độ bao phủ lúc chạy](/vi/docs/stdlib/runtime#submodule-status-overview).

## Sao chép giá trị sở hữu {#copying-owned-values}

Một lời gọi `.clone()` tường minh dùng phương thức được chọn và khế ước
đã khai báo của nó. Một cặp `(A, B)` triển khai giao thức `Clone` khi cả
hai thành phần đều triển khai nó. Sao chép một cặp sẽ gọi triển khai của
từng thành phần và giữ nguyên vị trí của nó. Mã tổng quát yêu cầu
`T: Clone` kiểm tra cả hai chứng nhân (witness).

Một mảng cố định `[T; N]` triển khai `Clone` khi `T` triển khai nó. Sao
chép mảng gọi phương thức phần tử một lần cho mỗi chỉ số theo thứ tự
tăng dần và đặt từng kết quả vào một mảng mới có cùng độ dài. Một mảng
rỗng không gọi phương thức phần tử nào nhưng vẫn yêu cầu `T: Clone`.

Khi không có phương thức khai báo nào áp dụng, trình biên dịch có thể
chấp nhận một phép sao chép cấu trúc của một giá trị không hạn chế mà bố
cục đầy đủ của nó đã biết. Bản ghi lồng nhau, bộ, tải trọng kiểu tổng và
mảng cố định sao chép các thành phần thuộc quyền sở hữu của chúng một
cách độc lập:

```verum
type Leaf is { value: Int };
type Wrap<T> is { item: T };

fn duplicate(source: &Wrap<Leaf>) -> Wrap<Leaf> {
    source.clone()
}

fn main() {
    let original = Wrap { item: Leaf { value: 0 } };
    let mut copied = duplicate(&original);
    copied.item.value = 73;
    assert_eq(original.item.value + copied.item.value, 73);
}
```

Kết quả là `73`: thay đổi `copied.item` giữ nguyên `original.item` không
đổi. Một trường tham chiếu giữ nguyên tham chiếu và vòng đời của nó; sao
chép bản ghi bao quanh không sao chép đối tượng được tham chiếu hay cho
phép một phép mượn cục bộ thoát ra ngoài.

Một hàm getter có thể trả về một bản ghi chứa bản sao được giữ lại của
một tay cầm chia sẻ (shared handle). Ví dụ, tiêu thụ token trả về bởi
`CancellationTokenSource.token()` vẫn để nguồn khả dụng cho `cancel()`.
Các tham chiếu lưu trong tay cầm giữ nguyên vòng đời gốc của chúng. Một
tay cầm mang tham chiếu tới giá trị cục bộ phải nằm trong vòng đời của
giá trị đó.

Sao chép cấu trúc đòi hỏi quyền sao chép đối với mọi thành phần thuộc
quyền sở hữu. Tài nguyên affine và linear, tham chiếu khả biến, biến bắt
của bao đóng không xác định và vùng lưu trữ mờ đục (opaque storage) đều
bị từ chối. Do đó, một hàm tổng quát không thể giả định rằng mọi `T` khả
dĩ đều hỗ trợ thao tác này. Các phương thức của tập hợp và tay cầm chia
sẻ vẫn giữ nguyên khế ước sở hữu đã khai báo của riêng chúng; quy tắc
cấu trúc không phải là một ảnh chụp toàn phần cho đồ thị đối tượng tùy
ý.

Một kiểm tra sở hữu thất bại chỉ ra bằng chứng cần thiết để sao chép một
giá trị hoặc chia sẻ một biến bắt bao đóng. Một khai báo VBC (mã byte
Verum) bị thiếu sẽ nêu tên kiểu mà mã byte cần bộ mô tả. Một kiểu trường
bị thiếu trỏ tới bản ghi và trường khai báo, ngay cả khi giá trị bên
ngoài chứa nhiều bản ghi. Một chẩn đoán sở hữu affine hoặc linear nêu
tên thành phần áp đặt ràng buộc đó. Hãy mượn thành phần đó hoặc chuyển
giao chủ sở hữu của nó khi việc nhân bản sẽ vi phạm ràng buộc.

## Tham chiếu khả biến {#mutable-references}

Mỗi tầng đều có biến thể khả biến.

```verum
&mut T            // độc quyền, kiểm tra bằng CBGR
&checked mut T    // độc quyền, chi phí bằng 0
&unsafe mut T     // độc quyền, do bạn chứng minh
```

Các quy tắc bí danh chuẩn áp dụng ở từng tầng: khi một tham chiếu khả
biến đang tồn tại, không một tham chiếu nào khác tới cùng giá trị đó
(thuộc bất kỳ tầng nào) được phép cùng tồn tại.

Một tham chiếu độc quyền có thể di chuyển bên trong một `Result`. Tham
chiếu được trích xuất vẫn giữ chủ sở hữu gốc ở trạng thái bị mượn. Ở đây
khối bên trong giải phóng phép mượn đầu tiên trước khi đoạn mã mượn lại
cùng vùng cấp phát heap đó. Giữ cả hai tham chiếu còn sống sẽ gây lỗi
mượn tại lời gọi thứ hai.

```verum
mount core.base.memory.Heap;
mount core.base.result.Result;

fn lend(owner: &mut Heap<Int>) -> Result<&mut Int, ()> {
    Result.Ok(owner.as_mut())
}

fn probe_scopes() -> Int {
    let mut owner = Heap.new(40);
    {
        let first = lend(&mut owner).unwrap();
        *first = *first + 1;
    }
    let next = lend(&mut owner).unwrap();
    *next + 32
}
```

Một bản ghi có thể sở hữu một danh sách các vùng cấp phát heap. Nếu
trường của nó là `children: List<Heap<Node<T>>>`, lời gọi
`bucket.children[0].as_mut()` mượn nút được lưu trữ. Phần tử con được
chọn giữ trạng thái bị mượn trong khi tay cầm còn sống. Sau khi tay cầm
ra khỏi phạm vi, bên gọi có thể cập nhật một trường cùng cấp như
`bucket.keys`. Một tham chiếu được nối thêm vào nút thông qua tay cầm
phải sống đủ lâu để nút có thể giữ nó.

Biên dịch trước bản địa (Native AOT) Tầng 1 bảo toàn vùng lưu trữ phần tử
bộ được mượn xuyên qua cả lời gọi phương thức và hàm khả biến lẫn chia
sẻ. Việc mượn một phần tử của bộ lưu trong danh sách (`&mut rows[i].1`
hoặc `&rows[i].1`), mượn trực tiếp một bộ trên ngăn xếp, trả về một tham
chiếu phần tử khả biến bên trong một biến thể như `Maybe<&mut T>`, và
truyền một phép mượn khả biến qua một phương thức chỉ đọc `&self` đều
giữ nguyên danh tính khe nhớ cho cập nhật trường, thay thế toàn bộ giá
trị và phép đọc chia sẻ bị suy giảm quyền.

## Khả biến nội tại {#interior-mutability}

Đôi khi bạn cần đột biến thông qua một tham chiếu bất biến (bộ nhớ đệm,
khởi tạo lười). Thư viện chuẩn cung cấp điều này qua:

- `Cell<T>` — khả biến nội tại dựa trên sao chép, `!Sync`.
- `RefCell<T>` — kiểm tra mượn lúc chạy, `!Sync`.
- `OnceCell<T>` — ghi một lần, `!Sync`.
- `AtomicInt`, `AtomicBool`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64`, `AtomicPtr<T>` — nguyên tử phi khóa (`core.sync.atomic`), `Sync`.
- `Mutex<T>` / `RwLock<T>` — có khóa, `Sync`.

Các kiểu này mang API đột biến; tham chiếu bên ngoài của chúng vẫn là
`&T`.

## Tham chiếu trong cấu trúc dữ liệu {#references-in-data-structures}

Lưu một tham chiếu trong bản ghi không kéo dài vòng đời của đối tượng
được tham chiếu. Trình biên dịch từ chối các trường hợp thoát đã biết
của vùng lưu trữ cục bộ, bao gồm tham chiếu được chọn bởi `match` và
tham chiếu mang trong dữ liệu trả về. Tham chiếu được quản lý cũng nhận
các kiểm tra CBGR khi giải tham chiếu. Hãy dùng một trường sở hữu khi
cấu trúc dữ liệu phải giữ nội dung của nó còn sống:

```verum
type Cache is {
    hot: Shared<Map<Key, Value>>,
};
```

Một bản ghi có thể mượn một bản ghi khác vốn đã giữ một tham chiếu chia
sẻ. Ví dụ, nếu `handle.cell` trỏ tới một bản ghi cục bộ và `cell.loan`
giữ một tham chiếu do bên gọi cung cấp, việc đọc `handle.cell.loan` sẽ
sao chép tham chiếu đó. Nó có thể sống lâu hơn cả hai bản ghi. Nếu trường
được chọn giữ một tham chiếu tới một số nguyên cục bộ, trình biên dịch
từ chối việc trả về nó.

Một trường kiểu tổng có thể giữ một tham chiếu chia sẻ do bên gọi cung
cấp. Với `type Slot is Missing | Held(&Int);`, một phương thức gán có
thể gán `self.slot = Slot.Held(input);`. Bên gọi có thể trả về bản ghi
khi đối tượng được tham chiếu gốc còn sống. Trả về nó cùng tham chiếu
tới một biến cục bộ sắp ra khỏi phạm vi sẽ gây lỗi vòng đời.

Hãy dùng một kiểu sở hữu như `Shared<T>` khi bản ghi cần giữ một giá trị
sống vượt ra ngoài phạm vi đã tạo ra nó. Một tham chiếu được mượn, ngay
cả khi có tham số vòng đời tường minh, không chuyển giao quyền sở hữu
hay kéo dài vòng đời của đối tượng được tham chiếu. Giới hạn dọn dẹp tài
nguyên nêu ở trên vẫn áp dụng cho thực thi bản địa.

## Mượn trong quá trình lặp {#borrowing-during-iteration}

Một phép mượn được quản lý tạo ra cho đối tượng lặp của `for` sẽ kết
thúc cùng vòng lặp khi không có tham chiếu nào thoát ra ngoài. Tập hợp
sau đó có thể được thay đổi:

```verum
fn update_after_iteration() -> Int {
    let mut values = [1, 2];
    for item in &values { let _read = *item; }
    values[0] = 7;
    values[0]
}
```

Lưu tham chiếu phần tử vào một biến ngoài hoặc cấu trúc dữ liệu sẽ giữ
nguồn của nó ở trạng thái bị mượn sau vòng lặp. Truyền tham chiếu qua
một hàm không gỡ bỏ nghĩa vụ đó. Một tham chiếu trỏ vào vùng lưu trữ lặp
tạm thời không thể được lưu ở một nơi sống lâu hơn vùng lưu trữ đó.

### Phép mượn tạm thời và vòng đời câu lệnh {#temporary-borrows-and-statement-lifetime}

Một phép mượn đối với giá trị tạm thời là hợp lệ khi được tiêu thụ trong
cùng một câu lệnh (ví dụ, truyền trực tiếp `Text.from("hello").as_bytes()`
hoặc `&['a', 'e', 'i']` vào một lời gọi). Giữ phép mượn sống vượt quá
câu lệnh đã tạo ra chủ sở hữu tạm thời của nó bị từ chối với lỗi `E312`;
hãy gắn chủ sở hữu vào một biến có tên trước khi phép mượn cần trải dài
qua các câu lệnh sau:

```verum
// Hợp lệ: phép mượn tạm thời được tiêu thụ trong cùng một câu lệnh.
let len = Text.from("hello").as_bytes().len();

// Hợp lệ: chủ sở hữu có tên sống lâu hơn lát cắt được mượn.
let vowels: [Char; 3] = ['a', 'e', 'i'];
let slice: &[Char] = &vowels;
```

## Lấy địa chỉ {#taking-addresses}

```verum
let x = 42;
let r: &Int         = &x;
let c: &checked Int = &checked x;   // đòi hỏi chứng minh
let u: &unsafe Int  = &unsafe x;    // tường minh
```

Các toán tử lấy địa chỉ tuân theo tầng của vùng lưu trữ. `&x` của một
biến cục bộ luôn được lấy dưới dạng `&T`; trình biên dịch có thể thăng
tầng nó lên `&checked T` nếu phân tích thành công.

## Con trỏ thô {#raw-pointers}

| | |
|---|---|
| `*const T` |  |
| `*mut T` |  |
| `*volatile T` |  |
| `*volatile mut T` |  |

Con trỏ thô có thể đi qua ranh giới FFI và được tạo bằng các phép ép kiểu
con trỏ tường minh. Chúng không mang vòng đời được quản lý; giải tham
chiếu chúng là `unsafe`. Một phép ép kiểu không giữ cho vùng cấp phát
nguồn còn sống.

Dùng con trỏ thô cho:
- FFI với các API C nhận `void*` / `T*`;
- I/O ánh xạ bộ nhớ (biến thể `*volatile` cấm trình biên dịch sắp xếp
  lại thứ tự);
- việc triển khai chính hệ thống con bộ nhớ.

## Các bit quyền năng trên tham chiếu {#capability-bits-on-references}

Từ `epoch_caps` của mọi `ThinRef` / `FatRef` mang 8 bit quyền năng lấy
từ tập quyền năng CBGR:

| Bit | Tên | Ý nghĩa |
|-----|------|---------|
| 0 | `READ` | cho phép đọc |
| 1 | `WRITE` | cho phép ghi |
| 2 | `EXECUTE` | đích có thể gọi được |
| 3 | `DELEGATE` | có thể trao cho ngữ cảnh khác |
| 4 | `REVOKE` | người giữ có thể thu hồi các bản sao |
| 5 | `BORROWED` | đây là phép mượn, không phải chủ sở hữu |
| 6 | `MUTABLE` | ngữ nghĩa `&mut` |
| 7 | `NO_ESCAPE` | gợi ý tối ưu hóa — tham chiếu không thể thoát |

Các quyền năng suy giảm **đơn điệu**: một tham chiếu
`Database with [READ]` có bit `WRITE` bị xóa và không bao giờ có thể lấy
lại nó. Phép suy giảm tham chiếu tường minh lúc chạy
(`r.attenuate(Capability.ReadOnly)` và
`r.attenuate(Capability.ReadWrite)`) mã hóa một mặt nạ bit quyền năng
CBGR có thẩm quyền (`READ` hoặc `READ | WRITE`) trên cả Tầng 0 (trình
thông dịch VBC) và Tầng 1 (AOT bản địa). Suy giảm một tham chiếu khả biến
về `Capability.ReadOnly` sẽ tước bỏ quyền ghi trên `ThinRef`, `FatRef`,
các khe chiếu và các phép mượn trường bị phơi bày, trong khi suy giảm một
tham chiếu chỉ đọc hoặc đã suy giảm với `Capability.ReadWrite` không bao
giờ mở rộng lại quyền ghi cho nó. Các quyền năng không được hỗ trợ (như
`WriteOnly` đơn thuần hoặc quyền năng miền tùy chỉnh) và mặt nạ quyền
năng trên đường truyền giả mạo hoặc không xác định bị từ chối tường minh
ở bước sinh mã, giải mã mã byte, điều phối Tầng 0 và hạ bậc Tầng 1. Kiểm
tra quyền năng lúc chạy tốn một lệnh AND + một phép rẽ nhánh (~1 ns).

## Giao thức con trỏ nguy hiểm (hazard pointer) {#hazard-pointer-protocol}

Giữa thời điểm bên đọc nạp thế hệ từ một `ThinRef` và thời điểm nó giải
tham chiếu con trỏ, bộ cấp phát có thể giải phóng đích và tăng giá trị
thế hệ. CBGR ngăn chặn tranh chấp (race) này thông qua **con trỏ nguy
hiểm** (`core/mem/hazard.vr`) và các giá trị `ThinRefGuard<T>` có phạm
vi `affine` được trả về bởi `ThinRef<T>.try_deref` và `deref_thin`:

1. Sau khi từ chối con trỏ null và trường hợp thiếu quyền đọc, bên đọc
   công bố địa chỉ đích vào một khe hazard theo từng luồng với thứ tự
   `SeqCst` trước khi đọc siêu dữ liệu cấp phát.
2. Kiểm tra thế hệ và kỷ nguyên CBGR đầy đủ chạy trên mọi tầng thực thi
   bao gồm cả AOT (không có đường tắt chỉ kiểm tra null).
3. Khi thành công, `try_deref` / `deref_thin` trả về một
   `ThinRefGuard<T>` `affine` theo phạm vi (triển khai
   `Deref<Target = T>`, `as_ref`, `as_ptr`, `release` và `Drop`) giữ
   nguyên khe hazard đã công bố xuyên suốt mọi phép đọc cho đến khi bị
   drop, gắn kết tĩnh các phép mượn dẫn xuất vào phạm vi của lớp bảo vệ.
4. `Heap<T>.drop` và `cbgr_dealloc` phối hợp thu hồi thông qua
   `core/mem/hazard.vr`: thế hệ bị thu hồi ngay lập tức trong khi việc
   hủy tải trọng và giải phóng bộ nhớ vật lý được hoãn lại nếu bất kỳ
   khe hazard nào đang bảo vệ đích, rồi thu hồi một cách tất định khi
   lớp bảo vệ cuối cùng bị drop.

## Mã lệnh VBC theo từng tầng {#vbc-opcodes-per-tier}

Mỗi tầng được hạ bậc xuống một lệnh VBC riêng biệt để quyết định chọn
tầng được bảo toàn xuyên suốt từ trình biên dịch đến bộ thực thi:

| Mã lệnh | Hex | Tầng | Hành vi lúc chạy |
|--------|-----|------|-------------------|
| `Ref` | 0x70 | 0 | tạo tham chiếu được quản lý Tầng 0 (`&src`) |
| `RefMut` | 0x71 | 0 | tạo tham chiếu khả biến được quản lý Tầng 0 (`&mut src`) |
| `Deref` | 0x72 | — | giải tham chiếu có kiểm tra CBGR (mục tiêu `< 15 ns`) |
| `DerefMut` | 0x73 | — | giải tham chiếu khả biến có kiểm tra CBGR |
| `ChkRef` | 0x74 | — | bước bảo vệ kiểm tra tường minh |
| `RefChecked` | 0x75 | 1 | 0 ns — trình biên dịch chứng minh an toàn |
| `RefUnsafe` | 0x76 | 2 | 0 ns — không an toàn, người dùng tự chứng thực |
| `DropRef` | 0x77 | — | drop một tham chiếu (ghi sổ theo dõi) |

Backend phải bảo toàn tầng và địa chỉ của giá trị được tham chiếu khi hạ
bậc các lệnh này. Một tham chiếu tới một trường vẫn phải định địa chỉ
đúng trường đó khi truyền sang hàm khác; nội dung của nó không thay thế
cho địa chỉ của nó. Xem
**[Nội bộ CBGR → Mã lệnh tầng VBC](/vi/docs/architecture/cbgr-internals#vbc-tier-opcodes)**.

## Mô hình thăng tầng bằng phân tích thoát {#escape-analysis-promotion-model}

Bộ phân tích thoát của trình biên dịch (`verum_cbgr`) phân loại mọi
tham chiếu vào một trong bốn trạng thái thoát:

| Trạng thái | Ý nghĩa | Quyết định tầng |
|-------|---------|---------------|
| `NoEscape` | tham chiếu chứng minh được là ở lại cục bộ | → Tầng 1 (`RefChecked`) |
| `MayEscape` | chưa kết luận được | → Tầng 0 (`Ref`) |
| `Escapes` | được lưu vào vùng nhớ heap, trả về ngoài, v.v. | → Tầng 0 (`Ref`) |
| `Unknown` | phân tích thất bại | → Tầng 0 (`Ref`, bảo thủ) |

Chỉ `NoEscape` đủ điều kiện thăng tầng. Phân tích bí danh SMT
(`smt_alias_verification.rs`) được gọi khi các phân tích đơn giản hơn
chưa kết luận được. Tỷ lệ thăng tầng điển hình trên mã viết theo đúng
thành ngữ Verum: 60–95 %.

## Ví dụ minh họa — cả ba tầng {#worked-example-all-three-tiers}

```verum
fn process_batch(data: &List<Record>) -> Result<(), DbError> using [Database, Logger] {
    // Tầng 0 (&T): tham chiếu `data` có thể thoát vào Logger
    Logger.info(f"processing {data.len()} records");

    for record in data.iter() {
        // Tầng 1 (&checked): trình biên dịch chứng minh `record` không thể
        // thoát khỏi thân vòng lặp. Không có chi phí CBGR ở đây.
        let id: &checked Int = &checked record.id;
        insert_record(*id)?;
    }
    Result.Ok(())
}

fn insert_record(id: Int) -> Result<(), DbError> using [Database] {
    // Tầng 2 (&unsafe): con trỏ thô trỏ vào bộ đệm ánh xạ bộ nhớ.
    // Ta biết bộ đệm sống lâu hơn lời gọi này vì bên gọi
    // đang giữ lớp bảo vệ mmap.
    let buf: &unsafe Byte = unsafe { mmap_region.as_ptr() };
    Database.execute("INSERT INTO log(id) VALUES($1)", [f"{id}"])?;
    Result.Ok(())
}
```

## Xem thêm {#see-also}

- **[Mô hình bộ nhớ](/vi/docs/language/memory-model)** — quyền sở hữu,
  tính khả biến, hủy (drop), nội bộ bộ cấp phát.
- **[CBGR](/vi/docs/language/cbgr)** — cơ chế hoạt động của kiểm tra
  thế hệ.
- **[Nội bộ CBGR](/vi/docs/architecture/cbgr-internals)** — bố cục phần
  đầu (header), hệ thống 8 bit quyền năng, bộ phân tích lúc biên dịch.
- **[Sổ tay → tham chiếu](/vi/docs/cookbook/references)** — khi nào nên
  dùng từng tầng trong thực tế.
