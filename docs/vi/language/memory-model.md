---
sidebar_position: 10
title: Mô hình bộ nhớ
description: Mô hình bộ nhớ của Verum — mặc định sao chép theo giá trị, quyền sở hữu affine và tuyến tính tùy chọn, tham chiếu CBGR ba tầng, ngữ nghĩa sao chép giá trị và kiến trúc bộ cấp phát.
locale: "vi"
canonicalId: "language/memory-model"
canonicalSha256: "477ec651d0bff1f7"
slug: "/vi/docs/language/memory-model"
---

# Mô hình bộ nhớ {#memory-model}

Mô hình bộ nhớ của Verum được thiết kế xoay quanh một câu hỏi: **làm thế nào để
bạn có được an toàn bộ nhớ được đảm bảo ngay từ ngày đầu mà không phải xoay xở
với vòng đời (lifetime)?**

## Mô hình tư duy ngày đầu {#the-day-1-mental-model}

Ba quy tắc bao quát hầu như mọi chương trình Verum bạn viết:

1. **Giá trị thông thường sao chép theo giá trị.** Số, bản ghi (`Point`),
   `List<T>` và `Text` không bị ràng buộc — phép gán `let b = a` hoặc truyền
   `a` vào một hàm vẫn giữ nguyên `a` với vùng nhớ sở hữu độc lập. Bạn không
   phải vật lộn với trình kiểm tra mượn (borrow checker) để viết mã hằng ngày.
2. **Cấp phát heap và quyền sở hữu đơn lần là tường minh và tùy chọn bật (opt-in).**
   Dùng `Heap<T>` cho cấp phát heap duy nhất, `Shared<T>` cho quyền sở hữu
   dùng chung đếm tham chiếu nguyên tử, và `type affine` / `type linear` khi
   một tài nguyên (bộ mô tả tệp, socket, giao dịch) không được phép nhân bản
   hay bị bỏ rơi âm thầm.
3. **Tham chiếu có ba tầng.** Mặc định dùng `&T` (Tầng 0, được kiểm tra thế hệ
   CBGR (tham chiếu thế hệ dựa trên quyền năng), ngân sách mục tiêu `< 15 ns`,
   không cần chú thích vòng đời). Phân tích thoát (escape analysis) tự động
   thăng cấp các tham chiếu không thoát ra ngoài lên `&checked T` (Tầng 1,
   `0 ns`). Dành `&unsafe T` (Tầng 2, `0 ns`) cho các chứng minh an toàn thủ
   công bên trong mã `unsafe`.

```verum
type Point is { x: Float, y: Float };          // không ràng buộc: sao chép theo giá trị
type affine FileHandle is { fd: Int };         // tùy chọn bật: tài nguyên chỉ di chuyển

fn distance_sq(p: &Point) -> Float {           // mượn Tầng 0 (&T) — tự động thăng cấp khi không thoát
    p.x * p.x + p.y * p.y
}

fn main() {
    let mut a = Point { x: 3.0, y: 4.0 };
    let b = a;                                 // sao chép giá trị: a và b độc lập
    a.x = 0.0;
    assert_eq(b.x, 3.0);                       // b không bị ảnh hưởng

    let d = distance_sq(&b);                   // mượn không cần sao chép
    assert_eq(d, 25.0);

    let boxed: Heap<Point> = Heap.new(b);      // chủ sở hữu heap duy nhất
    let shared: Shared<Point> = Shared.new(a); // chủ sở hữu đếm tham chiếu nguyên tử
    let shared2 = shared.clone();              // chia sẻ cùng một vùng cấp phát
    assert_eq(boxed.y, 4.0);
    assert_eq(shared2.y, 4.0);
}
```

Để xem các quy tắc VBC (mã byte Verum)/LLVM cấp thấp hơn đằng sau ba trụ cột
này, hãy xem **[Chi tiết bên trong CBGR](/vi/docs/architecture/cbgr-internals)**
và **[Hợp đồng sao chép giá trị](/vi/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**.

## Quyền sở hữu và giá trị {#ownership-and-values}

Sao chép một giá trị, mượn nó và chuyển giao một tài nguyên tuân theo các hợp
đồng tách biệt. `Heap<T>` khai báo quyền sở hữu duy nhất đối với một vùng cấp
phát; `Shared<T>` cung cấp nhiều tay nắm sở hữu trỏ tới cùng một vùng cấp phát.
Một tham chiếu mượn quyền truy cập và không trở thành chủ sở hữu khi được sao
chép.

### Độ sâu sao chép {#copy-depth}

**[Hợp đồng sao chép giá trị](/vi/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**
tuân theo quyền sở hữu đã khai báo. Một phép sao chép định kiểu được hỗ trợ sẽ
nhân bản các thành phần được sở hữu trong khi vẫn bảo toàn ranh giới mượn và
chia sẻ tường minh:

| Giá trị được sao chép | Hợp đồng độ sâu sao chép |
|-----------------------|--------------------------|
| Vô hướng hoặc văn bản bất biến | Bảo toàn giá trị. |
| Bản ghi, biến thể hoặc bộ (tuple) | Vùng nhớ độc lập, với các trường được sở hữu sao chép theo khai báo của chúng. |
| Mảng cố định | Các phần tử độc lập, mỗi phần tử được sao chép theo kiểu đã khai báo của nó. |
| Vùng lưu trữ tập hợp được hỗ trợ (`List<T>`, `Map<K, V>`, `Deque<T>`) | Vùng lưu trữ nền độc lập với bản sao của các phần tử sở hữu đã khởi tạo. |
| Tham chiếu (`&T`, `&mut T`, …) | Một tham chiếu khác tới cùng đối tượng được trỏ; việc sao chép nó không kéo dài vòng đời của đối tượng được trỏ. |
| `Shared<T>` | Một tay nắm sở hữu khác tới cùng vùng cấp phát, kèm thao tác tăng bộ đếm tham chiếu mạnh. |

Ví dụ, một bản ghi được sao chép sở hữu bản ghi lồng bên trong của nó một cách
độc lập:

```verum
type Leaf is { value: Int };
type Branch is { leaf: Leaf };

fn main() {
    let mut original = Branch { leaf: Leaf { value: 73 } };
    let copied = original;
    original.leaf.value = 0;
    assert_eq(copied.leaf.value, 73);
}
```

Một trường sở hữu được khai báo là `P.Output` lấy các quy tắc sao chép và dọn
dẹp từ triển khai được chọn cho `P`. Nếu `Output` là một bản ghi, các trường
của nó nhận được vùng nhớ độc lập khi giá trị bao quanh được sao chép. Nếu
`Output` là `affine`, giá trị bao quanh cũng đòi hỏi một phép chuyển giao. Thông
tin kiểu liên kết bị thiếu hoặc mơ hồ sẽ ngăn thời gian chạy cấp phép sao chép.

Một trường tham chiếu hoặc tay nắm dùng chung giữ nguyên ranh giới chia sẻ
tường minh của nó. Do đó, việc sao chép một đồ thị đối tượng tùy ý không phải
là một ảnh chụp (snapshot) cô lập sâu. Thời gian chạy từ chối các chu trình đi
qua vùng nhớ sở hữu và thực thi các giới hạn công việc và cấp phát. Nó không
duyệt các con trỏ thô tùy ý hay âm thầm chấp nhận các khai báo quyền sở hữu bị
thiếu.

Tài nguyên dùng một lần tuân theo
**[kỷ luật affine hoặc tuyến tính](/vi/docs/language/linearity)** của kiểu đó.
Các quy tắc này không cho phép nhân bản một tài nguyên độc quyền hay tạo ra một
nghĩa vụ hủy thứ hai. Các ranh giới mã nguồn được hỗ trợ và giới hạn hiện tại
được mô tả [bên dưới](#move-vs-copy).

## Tham chiếu: ba tầng {#references-the-three-tiers}

### `&T` — được quản lý (Tầng 0, mặc định) {#t-managed-tier-0-default}

```verum
fn process(x: &User) { ... }
```

- **Bản chất:** một tham chiếu được CBGR (tham chiếu thế hệ dựa trên quyền năng)
  kiểm tra.
- **Kích thước:** 16 byte (`ThinRef<T>`) cho các kiểu có kích thước cố định;
  32 byte (`FatRef<T>`) cho các kiểu không có kích thước cố định (lát cắt, `dyn`)
  và các phép mượn bên trong.
- **Chi phí mục tiêu:** một lần xác thực thế hệ/kỷ nguyên (generation/epoch)
  cho mỗi lần giải tham chiếu, với ngân sách thiết kế `< 15 ns` (được loại bỏ
  về `0 ns` bất cứ khi nào phân tích thoát (escape analysis) thăng cấp nó lên
  Tầng 1).
- **An toàn:** lỗi dùng-sau-khi-giải-phóng (use-after-free) và giải-phóng-kép
  (double-free) được phát hiện tại thời gian chạy.

Đây là mặc định. Hãy ưu tiên dùng `&T` trước và để trình biên dịch tự động thăng
cấp các tham chiếu không thoát ra ngoài.

### `&checked T` — được trình biên dịch chứng minh, chi phí bằng không (Tầng 1) {#checked-t-compiler-verified-zero-cost-tier-1}

```verum
fn process(x: &checked User) { ... }
```

- **Bản chất:** một tham chiếu mà trình biên dịch đã chứng minh tĩnh rằng
  không thể bị treo (dangle).
- **Kích thước:** 8 byte (độ rộng con trỏ).
- **Chi phí thời gian chạy:** `0 ns`.
- **Cách có được:** phân tích thoát (escape analysis) tự động thăng cấp `&T`
  lên `&checked T` ở bất cứ nơi nào có thể chứng minh tính an toàn. Bạn cũng có
  thể viết `&checked T` tường minh khi muốn trình biên dịch bắt buộc chứng minh
  đó hoặc từ chối mã.

### `&unsafe T` — không kiểm tra, chi phí bằng không (Tầng 2) {#unsafe-t-unchecked-zero-cost-tier-2}

```verum
fn process(x: &unsafe User) { ... }
```

- **Bản chất:** một tham chiếu không kiểm tra được hậu thuẫn bởi một chứng minh
  an toàn thủ công.
- **Kích thước:** 8 byte.
- **Chi phí thời gian chạy:** `0 ns`.
- **An toàn:** do lập trình viên bảo đảm — việc giải tham chiếu đòi hỏi một
  khối `unsafe`.

Được dùng cho FFI, bộ cấp phát và các vòng lặp trong cùng nơi bất biến vẫn
được giữ vững vì những lý do nằm ngoài phân tích thoát (escape analysis).

### Chọn một tầng {#choosing-a-tier}

```text
an toàn mặc định:        dùng &T
nhạy cảm về tốc độ:      dùng &T, để phân tích thoát thăng cấp lên &checked T (hoặc viết &checked T để ghim cố định)
FFI / chứng minh thủ công: dùng &unsafe T bên trong unsafe, kèm chú thích // SAFETY:
```

Xem **[Tham chiếu](/vi/docs/language/references)** và
**[Chi tiết bên trong CBGR](/vi/docs/architecture/cbgr-internals)** để biết đầy
đủ các quy tắc ép kiểu tầng, mã lệnh VBC và chi tiết phân tích thoát (escape
analysis).

## Tính khả biến {#mutability}

Tham chiếu mặc định là bất biến. Các biến thể khả biến:

```verum
&mut T            // tham chiếu khả biến được quản lý (Tầng 0)
&checked mut T    // tham chiếu khả biến đã kiểm tra (Tầng 1)
&unsafe mut T     // tham chiếu khả biến không an toàn (Tầng 2)
```

**Quy tắc định danh (aliasing):**

- Nhiều tham chiếu `&T` có thể cùng tồn tại — các thao tác đọc có thể chia sẻ
  tự do.
- Một tham chiếu `&mut T` là độc quyền — trong khi nó tồn tại, không được phép
  tồn tại bất kỳ tham chiếu nào khác tới cùng giá trị.

Đây là các yêu cầu về định danh. Một kiểm tra thế hệ xác lập tính còn sống
(liveness) cho lượt truy cập mà nó xác thực; tự nó không xác lập quyền truy
cập độc quyền hay việc dọn dẹp tài nguyên đúng đắn. Xem
**[Tham chiếu → Vòng đời tài nguyên](/vi/docs/language/references#resource-lifetime)**
để biết các giới hạn vòng đời hiện tại.

## Con trỏ thô {#raw-pointers}

```verum
*const T        // con trỏ thô bất biến
*mut T          // con trỏ thô khả biến
*volatile T     // đọc volatile (MMIO)
*volatile mut T // ghi volatile (MMIO)
```

Con trỏ thô là địa chỉ thuần túy — không có siêu dữ liệu kích thước, không có
vòng đời, không có kiểm tra thế hệ. Chúng tương tác với C thông qua các khối
`extern "C"` và `ffi`; việc giải tham chiếu đòi hỏi `unsafe`.

Một con trỏ phần tử do hàm trợ giúp trả về giữ nguyên vị trí của nó trong một
mảng bản ghi. Đối với một bản ghi nhiều trường `Reading`, việc đọc hoặc ghi một
trường thông qua `*mut Reading` tiếp cận đúng trường đó của phần tử được chọn,
và `*const Reading` cho phép đọc các trường.

Trên các bản dựng gốc macOS, `ptr_write` tổng quát có thể để lại một bản ghi
nhiều trường ở trạng thái khởi tạo một phần khi đích của nó xuất phát từ
`base.offset(i)`. Các phép gán từng trường riêng lẻ trên phần tử được cấp phát
khởi tạo bản ghi một cách đáng tin cậy trên cả hai tầng thực thi.

## Cấp phát heap {#heap-allocation}

```verum
let leaf: Tree = Tree.Leaf(42);
let boxed: Heap<Tree> = Heap.new(leaf);
let shared: Shared<Config> = Shared.new(load_config());
let cloned = shared.clone();   // tăng bộ đếm tham chiếu nguyên tử
```

- **`Heap<T>`** — cấp phát heap duy nhất, có sở hữu.
- **`Shared<T>`** — cấp phát dùng chung đếm tham chiếu nguyên tử, được theo dõi
  bởi CBGR.

Cả `Heap<T>` và `Shared<T>` đều hoạt động trên trình thông dịch VBC (mã byte
Verum) và thực thi AOT gốc.

## Hàm hủy (Drop) và trình hủy {#drops-and-destructors}

Giao thức `Drop` định nghĩa bước dọn dẹp cho một giá trị sở hữu:

```verum
implement Drop for File {
    fn drop(&mut self) {
        unsafe { close(self.fd); }
    }
}
```

Quyền sở hữu tài nguyên đúng đắn quyết định phạm vi hoặc lệnh gọi tiêu thụ nào
chịu trách nhiệm dọn dẹp. Bản thân việc sao chép một giá trị hay truyền một đối
số theo giá trị không tự thiết lập một chủ sở hữu mới với một trình hủy độc lập.
Trình biên dịch mã byte hỗ trợ trả về `affine` tường minh từ một biến cục bộ
trực tiếp đã được chứng minh và từ các hàm khởi tạo tổ hợp mới được hỗ trợ. Một
phép chuyển giao quyền sở hữu vào đối số của hàm hoặc phương thức không chứng
minh được quyền sở hữu đối với kết quả của nó: việc trả về kết quả đó, kể cả
bên trong một hàm khởi tạo khác, bị từ chối cho đến khi trình sinh kết quả
mang tài nguyên được xác lập. Một kết quả không bị ràng buộc vẫn có thể được trả
về trong khi bên gọi dọn dẹp các biến cục bộ còn lại của mình. Việc dọn dẹp bị
trì hoãn hoặc thoát ra ngoài cũng hạn chế các đường dẫn trả về này. Việc hủy
đối tượng sở hữu gốc tổng quát vẫn chịu sự chi phối của các
**[giới hạn vòng đời tài nguyên](/vi/docs/language/references#resource-lifetime)**.

## Di chuyển so với sao chép {#move-vs-copy}

Đối với các giá trị thông thường có thể sao chép, một phép sao chép được hỗ trợ
từ một vị trí có tên vẫn giữ cho nguồn khả dụng: `let b = a` cấp cho `b` giá trị
bên ngoài của riêng nó. Một giá trị tạm thời mới được chuyển giao trực tiếp mà
không cần sao chép thêm. Sự phân biệt này tách biệt với giao thức `Copy` và
với phép chuyển giao tài nguyên `affine` hoặc `linear`; việc thiếu `Copy` không
có nghĩa là mọi phép gán hay đối số tự động di chuyển quyền sở hữu.

Việc gán qua một tham chiếu khả biến sẽ thay thế giá trị trong khe của bên gọi.
Trong `*slot = next`, giá trị thay thế trở nên khả kiến trước khi trình hủy của
chủ sở hữu cũ chạy, và chủ sở hữu mới được hủy khi vòng đời của chính nó kết
thúc. Điều này cũng áp dụng khi một hàm khác chuyển tiếp tham chiếu đó. Việc
ghi đè một giá trị `linear` đang sống sẽ làm mất nghĩa vụ còn tồn đọng của nó,
nên bộ kiểm tra từ chối phép gán đó, kể cả thông qua một trường.

Một lệnh `.clone()` tường minh tuân theo hợp đồng nhân bản của kiểu được chọn.
Đối với một bản ghi thông thường không có phương thức `clone` được khai báo, bộ
kiểm tra sẽ kiểm tra kiểu các trường của nó trước khi cho phép máy ảo sao chép
bản ghi bên ngoài. Một tham chiếu độc quyền, một tài nguyên affine, hoặc một
bản ghi lồng nhau có vùng lưu trữ ghi được sẽ ngăn cản phép nhân bản ngầm định
này. Để cấp cho một giá trị lồng nhau một chủ sở hữu độc lập, hãy định nghĩa một
phương thức `clone` khởi tạo giá trị bên ngoài và sao chép các trường sở hữu của
nó. Một phương thức được khai báo với đối tượng nhận khả biến đòi hỏi quyền truy
cập độc quyền. Việc nhân bản từng trường vẫn bảo toàn các ranh giới chia sẻ
tường minh: nhân bản `Shared<T>` giữ nguyên cùng một ô nhớ, và sao chép một tham
chiếu giữ nguyên cùng đối tượng được trỏ. Xem
**[Derive → Clone](/vi/docs/language/meta/derives#clone)** để biết các quy tắc
tách biệt của trình sinh derive.

Các lời gọi mã nguồn đồng bộ có khai báo tham số đầy đủ sẽ thiết lập một chủ sở
hữu tại ranh giới đối số. Các vị trí có thể sao chép giữ nguyên chủ sở hữu của
bên gọi thông qua một phép sao chép giá trị đã khai báo; các giá trị affine
chuyển giao quyền sở hữu, còn các giá trị tạm thời mới được truyền trực tiếp.
Cả tham số giá trị bất biến và khả biến đều được dọn dẹp khi trả về. Một tham số
được trả về giữ nguyên nghĩa vụ của nó, trong khi một trường hoặc phần tử được
trả về sẽ được sao chép trước khi tham số bao quanh nó được dọn dẹp. Tham chiếu
và địa chỉ thô không chuyển giao quyền sở hữu đối với đối tượng được trỏ của
chúng.

Trình thông dịch sao chép các hàm và closure rỗng, bao gồm cả những hàm và
closure được lưu trong bản ghi và biến thể, chỉ sau khi kiểm tra trình sinh thực
tế, chữ ký ngữ nghĩa và biên nhận môi trường đang sống; chỉ riêng một kiểu hàm
là không đủ. Các phép sao chép cục bộ và lời gọi gốc cũng đòi hỏi đúng trình
sinh môi trường rỗng; việc ghi đè thanh ghi, các điểm hợp nhất luồng điều khiển
và các thao tác xen giữa làm mất hiệu lực thông tin này sẽ không thể tái sử dụng
nó. Thân closure khai báo tường minh môi trường và các tham số người dùng của
chúng, độc lập với tên được sinh ra của chúng.

**Giới hạn triển khai:** một số đối số tập hợp bị thời gian chạy chặn bắt và
các đường dẫn khởi tạo lặp vẫn sử dụng các trình sinh sao chép cũ hơn. Việc sao
chép một thực thể gọi được bên trong một tổ hợp gốc vẫn chưa được hỗ trợ vì phần
dữ liệu của nó chưa lưu giữ bằng chứng trình sinh bắt buộc. Các môi trường thực
thể gọi được bị chiếm đoạt chưa có vòng đời sở hữu được chứng minh sẽ bị từ chối
trong quá trình sao chép và dọn dẹp tham số sở hữu. Việc dọn dẹp thực thể gọi
được gốc vẫn đòi hỏi một biên nhận quyền sở hữu môi trường. Các quy ước gọi
lưu trữ không tương thích bị từ chối trước khi thân được chọn thực thi; chỉ riêng
một khai báo không chứng nhận việc dọn dẹp. Các ranh giới này chưa chứng thực
cho mọi API tập hợp, mọi vòng đời closure hay mọi phép hủy gốc.

Việc dọn dẹp tham số cũng không chứng minh vòng đời tham chiếu. Bộ kiểm tra có
thể chấp nhận một tham chiếu tới một tham số truyền theo giá trị được lưu trong
trạng thái do bên gọi sở hữu; điều này không kéo dài vòng đời của tham số đó.
Một API hứa hẹn tính cô lập ảnh chụp (snapshot isolation) phải nêu rõ cách xử
lý các tham chiếu, tay nắm dùng chung và các thành phần lồng nhau khả biến; cả
một `.clone()` tổng quát lẫn một phép sao chép bên ngoài thành công đều không
xác lập lời hứa đó.

Để biết đặc tả hạ tầng biên dịch đầy đủ trên VBC và LLVM, hãy xem
**[Hợp đồng sao chép giá trị](/vi/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**
và
**[Hợp đồng tham chiếu trả về](/vi/docs/architecture/intrinsic-and-abi-contracts#returned-reference-contract)**.

## Tóm tắt {#summary}

| Khái niệm | Cú pháp | Quyền sở hữu / chi phí thời gian chạy |
|-----------|---------|---------------------------------------|
| Giá trị thông thường | `let b = a;` | Sao chép theo giá trị (vùng nhớ sở hữu độc lập) |
| Kiểu affine / tuyến tính | `type affine T`, `type linear T` | Chỉ di chuyển / bắt buộc tiêu thụ tại thời điểm biên dịch (`0 ns`) |
| Tham chiếu được quản lý (Tầng 0) | `&T`, `&mut T` | Mục tiêu kiểm tra CBGR `< 15 ns` (`0 ns` nếu được thăng cấp) |
| Tham chiếu đã kiểm tra (Tầng 1) | `&checked T`, `&checked mut T` | `0 ns` (được trình biên dịch chứng minh an toàn) |
| Tham chiếu không an toàn (Tầng 2) | `&unsafe T`, `&unsafe mut T` | `0 ns` (chứng minh thủ công trong `unsafe`) |
| Con trỏ thô | `*const T`, `*mut T` | `0 ns`, đòi hỏi `unsafe` |
| Cấp phát heap duy nhất | `Heap<T>` | 1 lần cấp phát heap + tiêu đề CBGR |
| Tay nắm heap dùng chung | `Shared<T>` | 1 lần cấp phát heap + bộ đếm tham chiếu nguyên tử |

## Chi tiết bên trong bộ cấp phát {#allocation-internals}

Thiết kế cấp phát gốc sử dụng **bộ cấp phát lấy cảm hứng từ mimalloc** với ba
cấp phân tầng cho `Heap<T>`, `Shared<T>` và vùng lưu trữ nền của tập hợp. Việc
cấp phát AOT được sinh ra tuân theo
**[kiến trúc không phụ thuộc libc](/vi/docs/architecture/no-libc-architecture)**
(lệnh gọi hệ thống OS trực tiếp trên Linux/FreeBSD, `libSystem` trên macOS,
`kernel32`/`ntdll` trên Windows). Trình thông dịch máy chủ có thể sử dụng các
thư viện máy chủ trong khi vẫn bảo toàn cùng ngữ nghĩa giá trị và vòng đời. Cấu
trúc dưới đây mô tả mô hình cấp phát chứ không phải một ABI biểu diễn ổn định.

### Hệ thống phân cấp ba tầng {#three-tier-hierarchy}

```text
Heap (cục bộ theo luồng)  →  Segment (32 MiB)  →  Page (64 KiB / 512 KiB)
```

- **Heap** — theo từng luồng, lưu trong một khe ngữ cảnh TLS. Sở hữu 73 hàng đợi
  trang cộng với một mảng truy cập trực tiếp cho các cấp phát ≤ 1 KiB. Không có
  khóa trên đường dẫn nhanh.
- **Segment** — một khối 32 MiB được hậu thuẫn bởi một lần `mmap` (Linux) /
  `mach_vm_allocate` (macOS) / `VirtualAlloc` (Windows). Theo dõi trong số
  512 lát cắt × 64 KiB của nó những lát nào đã được cam kết (committed) và những
  lát nào được lên lịch thu dọn.
- **Page** — một lớp kích thước duy nhất trên mỗi trang. Ba danh sách trống:
  cục bộ theo luồng (`free`), cục bộ trì hoãn (`local_free`) và xuyên luồng
  (`xthread_free`, nguyên tử).

### 73 lớp kích thước (4 ngăn con mỗi quãng tám) {#73-size-classes-12-5-spacing}

| Khoảng           | Số lớp | Giãn cách |
|------------------|--------|-----------|
| 8 – 64 B         | 8      | ngăn chính xác 8 byte |
| 80 – 1 024 B     | 16     | theo logarit, 4 ngăn mỗi quãng tám |
| 1 280 B – 64 KiB | 24     | theo logarit, 4 ngăn mỗi quãng tám |
| 80 KiB – 4 MiB   | 24     | theo logarit, 4 ngăn mỗi quãng tám |
| 5 MiB            | 1      | ngăn chính cao nhất (`5 242 880` B) |
| > 5 MiB          | —      | ngăn `huge` — phân đoạn dành riêng |

Các lớp cấp phát:

| Lớp    | Kích thước | Kích thước trang |
|--------|------------|------------------|
| small  | ≤ 8 KiB    | 64 KiB |
| medium | ≤ 64 KiB   | 512 KiB |
| large  | ≤ 5 MiB    | dành riêng |
| huge   | > 5 MiB    | phân đoạn dành riêng |

### Đường dẫn nhanh (~7 lệnh) {#fast-path-7-instructions}

Đối với một cấp phát nhỏ, trình tự gồm: nạp `CURRENT_HEAP` từ TLS, lập chỉ
mục mảng truy cập trực tiếp theo kích thước word, lấy phần tử đầu của danh sách
trống cục bộ theo luồng, và tăng `used`. Không có thao tác nguyên tử, không có
khóa, không có lệnh gọi hệ thống.

### Giải phóng xuyên luồng {#cross-thread-frees}

Việc giải phóng một khối có luồng sở hữu không phải luồng hiện tại sẽ đẩy khối
đó vào `page.xthread_free` bằng một lệnh CAS duy nhất. Luồng sở hữu rút cạn
danh sách đó một cách lười vào lần tiếp theo nó cấp phát từ trang đó. Điều này
giữ cho các đường dẫn giải phóng đối xứng mà không làm nảy đường cache (cache
line) trên mỗi lần giải phóng.

### Bỏ rơi phân đoạn {#segment-abandonment}

Khi một luồng kết thúc, các phân đoạn của nó được đánh dấu **bỏ rơi** thay vì
giải phóng ngay lập tức — `thread_id` của chúng được đặt về 0. Một luồng khác
khi giải phóng một khối vào một phân đoạn bị bỏ rơi có thể dùng CAS để giành
quyền sở hữu và thu hồi các trang đang sống của phân đoạn đó về heap của riêng
mình.

### Thu dọn lười {#lazy-purging}

Khi một trang trống rỗng, các lát cắt của nó được thêm vào `purge_mask` cùng
với một dấu thời gian. Một lượt thu dọn phát ra `madvise(MADV_FREE)` (Linux),
`MADV_FREE` (macOS) hoặc `VirtualFree(MEM_DECOMMIT)` (Windows) sau khi cửa sổ
ân hạn 10 ms trôi qua, giữ cho bộ nhớ tập làm việc thường trú qua các đợt tăng
đột biến cấp phát ngắn hạn.

### Tích hợp CBGR {#cbgr-integration}

Phép cấp phát trả về một bộ ba `(ptr, generation, epoch)`:

- **`ptr`** xác định khe nhớ,
- **`generation`** là thế hệ cơ sở của trang cộng với bộ đếm thế hệ của khối,
- **`epoch`** là kỷ nguyên được lưu khi trang được khởi tạo (một cấp phát
  `huge` dành riêng sử dụng thế hệ và kỷ nguyên trong tiêu đề phân đoạn của nó).

Một `ThinRef<T>` lưu `(ptr, generation, epoch_caps)` trong 16 byte (`FatRef<T>`
là 32 byte cho các tham chiếu không có kích thước cố định và tham chiếu bên
trong). Khi giải tham chiếu, đường dẫn xác thực nạp nguyên tử cặp word
`generation` và `epoch` kết hợp trong tiêu đề cấp phát và bẫy lỗi (trap) nếu
một trong hai đã tiến lên. Việc giải phóng một khối sẽ tăng thế hệ khe của nó,
do đó bất kỳ tham chiếu nào còn tồn tại sẽ phát hiện sự sai lệch ở lần giải tham
chiếu tiếp theo.

### Mục tiêu hiệu năng {#performance-targets}

| Thao tác                              | Ngân sách mục tiêu |
|---------------------------------------|--------------------|
| Cấp phát nhỏ, đường dẫn nóng          | `< 20 ns` |
| Cấp phát nhỏ, đường dẫn lạnh (trang mới) | `< 100 ns` |
| Cấp phát lớn                          | `< 5 µs` |
| Giải phóng cục bộ theo luồng          | `< 15 ns` |
| Giải phóng xuyên luồng                | `< 50 ns` |
| Xác thực giải tham chiếu CBGR         | `< 15 ns` (`0 ns` khi được thăng cấp lên `&checked T`) |
| Chi phí bộ nhớ phụ trội               | `< 5 %` |

Khả năng mở rộng: các đường dẫn nhanh cục bộ theo luồng chạy không tranh chấp
lên tới ~32 lõi; vượt quá mức đó, việc thu hồi phân đoạn bị bỏ rơi chiếm ưu thế.

## Xem thêm {#see-also}

- **[Mô hình tư duy & Phiến đá Rosetta](/vi/docs/getting-started/mental-model)** — tổng quan nhanh về mặc định sao chép theo giá trị và tham chiếu ba tầng.
- **[Tham chiếu](/vi/docs/language/references)** và **[CBGR](/vi/docs/language/cbgr)** — hướng dẫn sử dụng tham chiếu và CBGR dành cho người dùng.
- **[Tính tuyến tính](/vi/docs/language/linearity)** — các kiểu tài nguyên cấu trúc con `affine` và `linear`.
- **[Chi tiết bên trong CBGR](/vi/docs/architecture/cbgr-internals)** — tiêu đề, các bit quyền năng, các lượt phân tích thoát và mã lệnh VBC.
- **[Hợp đồng Nội tại, Sao chép giá trị & ABI](/vi/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)** — hợp đồng sao chép giá trị và tham chiếu trả về trên VBC/LLVM.
- **[Các tầng thời gian chạy → chi phí bộ nhớ](/vi/docs/architecture/runtime-tiers#memory-costs-across-tiers)** — hạch toán chi phí bộ cấp phát qua các tầng thời gian chạy.
