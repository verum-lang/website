---
sidebar_position: 2
title: Tính trung thực ngữ nghĩa
description: Tên kiểu gọi tên ý nghĩa của giá trị, không gọi tên cách lưu trữ nó.
locale: "vi"
canonicalId: "foundations/semantic-honesty"
canonicalSha256: "c849f957e6863772"
slug: "/vi/docs/foundations/semantic-honesty"
---

# Tính trung thực ngữ nghĩa {#semantic-honesty}

> Tên kiểu là một lời hứa về **ý nghĩa của giá trị**, không phải về **cách nó
> được lưu trữ**.

Quy tắc duy nhất này, khi được áp dụng nhất quán, là lý do khiến mã nguồn Verum
có dáng vẻ như hiện tại — và đó là nguyên lý thứ hai trong
[các nguyên lý kỹ thuật](/vi/docs/foundations/principles) của ngôn ngữ. Trang này
giải thích ý nghĩa của nó, chi phí của nó và những gì nó nghiêm cấm.

## Bắt đầu nhanh {#quick-start}

Trải nghiệm trực tiếp từ vựng ngữ nghĩa của Verum (`Text`, `List`, `Map`, `Maybe`) trong một đoạn mã chạy được:

```verum
/// Semantic names (`Text`, `List`, `Map`, `Maybe`) describe intent rather than memory representation.
fn index_items(names: &List<Text>) -> Map<Text, Int> {
    let mut table: Map<Text, Int> = Map.new();
    let mut i = 0;
    while i < names.len() {
        table.insert(names[i].clone(), i);
        i = i + 1;
    }
    table
}

fn main() {
    let items: List<Text> = ["alpha", "beta", "gamma"];
    let table = index_items(&items);
    let k = "beta";
    let pos = table.get(&k);
    assert(pos is Maybe.Some(_));
    assert_eq(*pos.unwrap(), 1);
    print(f"semantic-honesty index(beta) = {*pos.unwrap()}");
}
```

## Vấn đề của các tên gọi thiên về vận hành {#the-problem-with-operational-names}

Trong hầu hết các ngôn ngữ hệ thống, tập hợp mặc định được gọi là `Vec<T>`
(Rust), `vector<T>` (C++) hoặc `ArrayList<T>` (Java). Tên gọi đó mô tả
bố cục bộ nhớ: một mảng có thể mở rộng nằm trên vùng nhớ liên tiếp.

Nhưng người dùng API hiếm khi quan tâm tới bố cục bộ nhớ. Họ quan tâm rằng:

- tập hợp có thứ tự;
- họ có thể thêm vào cuối với chi phí khấu hao O(1);
- họ có thể truy cập theo chỉ mục trong O(1).

Họ không quan tâm liệu vùng lưu trữ có liên tiếp hay không, có dùng tăng trưởng
theo cấp số nhân hay không, hay có cấp phát trên heap hay không. Đó đều là các
lựa chọn cài đặt.

Khi tên gọi *chính là* cài đặt, ba loại chi phí sẽ tích tụ:

1. **Đổi tên kéo theo tái cấu trúc.** Đổi `Vec` thành `VecDeque` vì giờ đây
   bạn cần thêm cả vào đầu danh sách đồng nghĩa với việc phải sửa mọi điểm gọi —
   ngay cả những chỗ chỉ quan tâm kiểu dữ liệu có thứ tự.
2. **API công khai bị rò rỉ chi tiết.** Chữ ký hàm `fn process(xs: &Vec<Int>)`
   cấm bên gọi truyền vào một cấu trúc lưu trữ thay thế, ngay cả khi thân hàm
   không bao giờ phụ thuộc vào hình học bộ đệm hay dung lượng.
3. **Tài liệu bị trôi lệch.** Tên kiểu trở thành gợi ý vi tối ưu hóa, không còn
   là đảm bảo hành vi. Người đọc không thể biết liệu `HashMap` được chọn vì
   tính chất trung bình O(1) hay chỉ vì lập trình viên chỉ biết một kiểu ánh xạ duy nhất.

Khi tên gọi *chính là* ý nghĩa, phần cài đặt có thể tiến hóa — và thực tế nó vẫn luôn tiến hóa.

## Cách Verum đặt tên {#how-verum-names-things}

| Khái niệm                         | Kiểu             | Tên vận hành được tránh  |
|-----------------------------------|------------------|--------------------------|
| Tập hợp có thứ tự                 | `List<T>`        | `Vec`, `ArrayList`       |
| Ánh xạ khóa–giá trị               | `Map<K, V>`      | `HashMap`, `Dict`        |
| Tập hợp không thứ tự              | `Set<T>`         | `HashSet`                |
| Ánh xạ có thứ tự                  | `BTreeMap<K, V>` | `TreeMap`                |
| Hàng đợi hai đầu                  | `Deque<T>`       | `VecDeque`               |
| Hàng đợi ưu tiên                  | `BinaryHeap<T>`  | `PriorityQueue`          |
| Văn bản UTF-8                     | `Text`           | `String`, `str`          |
| Cấp phát có sở hữu                | `Heap<T>`        | `Box`                    |
| Cấp phát đếm tham chiếu nguyên tử | `Shared<T>`      | `Arc`, `Rc`, `shared_ptr`|
| Giá trị tùy chọn                  | `Maybe<T>`       | `Option`, `Optional`     |
| Kết quả có thể thất bại           | `Result<T, E>`   | —                        |
| Ô khả biến nội tại                | `Cell<T>`, `RefCell<T>` | —                 |
| Tham chiếu theo phạm vi được quản lý | `&T`          | `*const T`, `*mut T`     |
| Phần tử bộ đệm byte thô           | `Byte`, `Bytes`  | `u8`, `Vec<u8>`          |

### Những trường hợp khó {#the-tough-cases}

Một vài cái tên trong bảng trên *vẫn* mang màu sắc cài đặt:

- `BTreeMap<K, V>` — «cây B» (B-tree) là một cấu trúc dữ liệu cụ thể.
- `BinaryHeap<T>` — «đống nhị phân» (binary heap) là một cấu trúc dữ liệu cụ thể.
- `Shared<T>` — tay cầm duy nhất đếm tham chiếu nguyên tử (`core.base.memory`);
  từ «Shared» gọi tên quyền sở hữu chia sẻ giữa các luồng mà không phơi bày
  từ vựng phân tách `Arc` / `Rc`, trong khi `Weak<T>` gọi tên tay cầm không sở hữu.
- `Cell<T>` và `RefCell<T>` — `core.base.cell` giữ lại sự phân biệt quen thuộc
  giữa khả biến nội tại bằng thay thế giá trị (`Cell<T>`) và khả biến nội tại
  kiểm tra mượn động lúc chạy (`RefCell<T>`), bên cạnh `OnceCell<T>` và `LazyCell<T>`.

Quy tắc mềm dẻo hơn việc «không bao giờ nhắc đến cấu trúc dữ liệu». Quy tắc là:
*không bao giờ để tên gọi cam kết với một chi tiết cài đặt có thể thay đổi một cách hợp lý.*
Với `Map<K, V>`, chiến lược bảng băm nội bộ có thể tiến hóa mà không cần đổi tên
mọi chữ ký công khai; tên gọi vẫn giữ nguyên. Với `BTreeMap<K, V>`, yếu tố «B-tree»
là trụ cột — người dùng chọn B-tree vì khả năng duyệt có thứ tự, truy vấn khoảng
trong thời gian logarit và hành vi bộ nhớ đệm của nó. Gọi nó đơn giản là `OrderedMap`
sẽ che giấu khế ước thuật toán vốn là lý do lựa chọn.

### `Heap` so với `Box` {#heap-vs-box}

`Heap<T>` là một cấp phát có sở hữu nằm trên heap. Tên gọi rất trung thực:
*giá trị sống trên heap*. Nó không tự nhận mình là con trỏ thông minh. Nó không
tự nhận mình tham gia vào trình kiểm tra mượn theo một cách thần kỳ nào. Nó là
thứ giữ cho một giá trị còn sống trên heap.

`Box<T>` có cùng ngữ nghĩa nhưng tên gọi — trong các ngôn ngữ sử dụng nó — lại
quảng bá về cách lưu trữ (một *chiếc hộp*), chứ không phải nơi đặt. Verum ưu tiên
`Heap<T>` vì phần còn lại của ngôn ngữ nói về thời gian sống — *nơi* một giá trị
tồn tại — trong khi `Box` nói về bố cục.

## Những hệ quả bạn cảm nhận mỗi ngày {#consequences-you-feel-every-day}

### Kiểm thử rõ ràng hơn {#testing-is-clearer}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut total = 0;
    for x in xs {
        total = total + x;
    }
    total
}
```

không nói gì về cách bạn bố trí bộ nhớ nền bên dưới. Các mock, bộ sinh dữ liệu
kiểm thử theo thuộc tính và dữ liệu mẫu kết hợp tự do xoay quanh khế ước ngữ nghĩa
thay vì bị trói buộc vào một bộ cấp phát hay chiến lược bộ đệm.

### Tài liệu ngắn gọn hơn {#documentation-is-shorter}

Tài liệu API đọc tự nhiên như văn xuôi. «Trả về danh sách người dùng» vừa chính xác
lại vừa rõ nghĩa. Tài liệu cho `List<T>` không cần mở đầu bằng «một bộ đệm liên tiếp,
có sở hữu, có thể mở rộng, cấp phát trên heap chứa các phần tử `T`» — bởi vì
`List<T>` của Verum *là* một danh sách các `T`, chỉ vậy thôi.

### Tái cấu trúc mang tính cục bộ {#refactoring-is-local}

Đổi một `List` nội bộ thành `Deque` vì bây giờ bạn cần thêm vào đầu trong O(1)
chỉ chạm tới phần định nghĩa và đoạn mã dựa vào ngữ nghĩa hàng đợi. Đoạn mã chỉ
duyệt phần tử không hề thay đổi.

### Kiểm chứng dễ dàng hơn {#verification-is-easier}

Các vị từ tinh chỉnh nói về thuộc tính logic —
`self.is_sorted()`, `self.len() > 0` — chứ không nói về hình học bộ đệm.
Bộ máy kiểm chứng suy luận dễ dàng hơn nhiều trên `List<T>` so với trên
`Vec<T, A: Allocator>`. Tham số `Allocator` không mang thông tin logic nào;
nó chỉ tồn tại vì ngôn ngữ đã trót cam kết phơi bày nó trong mọi chữ ký tập hợp.

### Tự do biểu diễn trên nhiều đích biên dịch {#representation-freedom-across-targets}

Vì mã người dùng gọi tên `List<T>` và `Map<K, V>` theo khế ước ngữ nghĩa thay vì
một cơ chế lưu trữ cố định, các bản cài đặt thư viện chuẩn và hồ sơ đích biên dịch
có thể tinh chỉnh biểu diễn nội bộ và lớp nền bộ cấp phát mà không làm vỡ chữ ký bên gọi.
Sự tự do đó chỉ tồn tại *vì người dùng đã không viết ra một cam kết bố cục không cần thiết*.

## Các lối thoát tường minh {#the-escape-hatches}

Khi bạn thực sự quan tâm tới bố cục bộ nhớ — ranh giới FFI, vi tối ưu hóa tính
cục bộ của bộ nhớ đệm, căn chỉnh địa chỉ (alignment) cụ thể — Verum cung cấp các
lối thoát tường minh.

### Yêu cầu một khế ước quyền năng hẹp hơn {#request-a-narrower-capability-contract}

```verum
// Giảm trừ một tài nguyên hoặc kiểu ngữ cảnh xuống đúng các quyền năng cần thiết:
type ReadOnlyDb is Database with [Read];
```

Giảm trừ quyền năng (capability attenuation) thu hẹp những gì một API được phép làm
trong khi vẫn bảo toàn quan hệ kiểu con theo quyền năng: bên gọi nắm giữ tập quyền năng
rộng hơn (như `Database with [Read, Write]`) có thể truyền nó vào nơi kỳ vọng
`Database with [Read]`.

### Hạ xuống mảng kích thước cố định hoặc bố cục `@repr(C)` {#drop-to-fixed-arrays-or-repr-c-layouts}

Khi bạn cần một bố cục liên tiếp đóng gói cố định hoặc phải đi qua ranh giới C ABI,
hãy đưa ra quyết định bố cục một cách tường minh:

```verum
@repr(C)
type CBuffer is { ptr: *mut Byte, len: Int, cap: Int };
```

Thuộc tính `@repr(C)` và con trỏ thô `*mut Byte` làm cho cam kết bố cục trở nên
tường minh; kiểu này không giả vờ là một `List<Byte>` ngữ nghĩa. Mảng ngăn xếp
kích thước cố định (`[T; N]`) và lát cắt (`&[T]`) cũng biểu diễn trực tiếp bộ nhớ
liên tiếp khi bản thân bố cục là một phần của khế ước.

### Dùng tham chiếu phân tầng để đạt hiệu năng {#use-a-tiered-reference-for-performance}

[Hệ thống tham chiếu ba tầng](/vi/docs/language/references) là lối thoát phổ biến
nhất khỏi các phép kiểm tra tham chiếu lúc chạy: nâng cấp `&List<T>` lên
`&checked List<T>` khi phân tích thoát (escape analysis) có thể chứng minh kiểm tra
CBGR là không cần thiết, hoặc sang `&unsafe List<T>` khi bạn tự đảm nhận chứng minh
an toàn.

## Tính trung thực ngữ nghĩa *không* phải là gì {#what-semantic-honesty-is-not}

- Nó không phải là «đừng nhắc tới cài đặt ở bất cứ đâu». Chúng ta vẫn nhắc tới
  B-tree khi chính B-tree là điểm cốt lõi.
- Nó không phải là «dùng giao thức trừu tượng ở khắp mọi nơi». Giao thức là một
  lối thoát yếu hơn — một hàm *chỉ* tổng quát hóa trên một giao thức tập hợp trừu tượng
  thường phải trả giá bằng cả thời gian biên dịch lẫn khả năng đọc hiểu.
  Các kiểu cụ thể trung thực ngữ nghĩa là mặc định; giao thức tổng quát là phép tổng quát hóa.
- Nó không phải là «cấm đặt tên vận hành trong mã người dùng». Nếu chương trình
  của bạn thực sự cần một SwissTable, hãy gọi nó là `SwissTable`. Quy tắc này áp dụng
  cho *bề mặt công khai của thư viện chuẩn*.

## Cái giá phải trả {#what-we-pay-for}

Tính trung thực ngữ nghĩa không miễn phí. Cụ thể:

- **Kết nối giao thức tường minh trong thư viện chuẩn.** `List<T>` cài đặt
  `Index<Int>`, `IndexMut<Int>`, `Length`, `IntoIterator`,
  `FromIterator<T>` và `Extend<T>` để các hàm tổng quát có thể phụ thuộc vào đúng
  các thuộc tính hành vi mà chúng cần mà không bị gắn chặt vào một chiến lược lưu trữ cụ thể.
- **Tách biệt rõ ràng giữa kiểu ngữ nghĩa và kiểu bố cục FFI.**
  Khi đi qua ranh giới C ABI, cần dùng các bản ghi `@repr(C)` tường minh, mảng đóng gói
  `[Byte; N]` hoặc con trỏ thô thay vì giả định mọi tập hợp chuẩn đều có bố cục tương thích C.
- **Chi phí học ban đầu.** Người học quen với `Vec` / `HashMap` / `Option`
  chỉ mất một hai phút để đối chiếu tên gọi. Sau đó họ đọc chương trình Verum nhanh hơn
  cả khi đọc ngôn ngữ xuất phát của mình.

Đây là sự đánh đổi có chủ đích: tăng một chút kỷ luật trong thư viện chuẩn để đổi lấy
việc giảm đáng kể xáo trộn mã nguồn người dùng trong suốt vòng đời ngôn ngữ.

## Quy tắc này xuất hiện ở đâu {#where-the-rule-shows-up}

- **Tập hợp** — [`stdlib/collections`](/vi/docs/stdlib/collections) (`List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BinaryHeap`).
- **Bộ nhớ** — [`stdlib/mem`](/vi/docs/stdlib/mem) (tham chiếu CBGR và bộ cấp phát) và [`stdlib/base`](/vi/docs/stdlib/base) (`Heap`, `Shared`, `Weak`).
- **Văn bản** — [`stdlib/text`](/vi/docs/stdlib/text) (`Text`, không phải `String`).
- **Lỗi và tính tùy chọn** — [`stdlib/base`](/vi/docs/stdlib/base) (`Maybe`, `Result`, không có `Option`).
- **Cấp phát** — [`cookbook/arenas`](/vi/docs/cookbook/arenas).

## Xem thêm {#see-also}

- **[Nguyên lý kỹ thuật](/vi/docs/foundations/principles)** — nguyên lý 2.
- **[So sánh](/vi/docs/foundations/comparisons)** — cách tiếp cận này đặt cạnh
  Rust, Swift, Haskell.
- **[Tổng quan ngôn ngữ](/vi/docs/language/overview)** — vị trí của tính trung thực
  ngữ nghĩa trong ngăn xếp kiểu.
- **[`stdlib/collections`](/vi/docs/stdlib/collections)** — danh mục các tập hợp.
