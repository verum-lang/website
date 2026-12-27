---
title: "Shared<T> và phá vỡ chu trình bằng Weak<T>"
description: "Heap đa chủ sở hữu, đếm tham chiếu, phá vỡ chu trình mà không rò rỉ bộ nhớ."
locale: "vi"
canonicalId: "cookbook/shared-ownership"
canonicalSha256: "7f4988af211e5d55"
slug: "/vi/docs/cookbook/shared-ownership"
---

# `Shared<T>` + `Weak<T>` {#shared-weak}

`Heap<T>` là quyền sở hữu duy nhất; `Shared<T>` cho phép nhiều chủ sở hữu
thông qua cơ chế đếm tham chiếu nguyên tử. `Weak<T>` dùng để phá vỡ các
chu trình tham chiếu.

## Bắt đầu nhanh {#quick-start}

Thay đổi tại chỗ một `Shared<Int>` thuộc sở hữu duy nhất thông qua `get_mut()`,
sau đó nhân bản nó để chia sẻ quyền sở hữu chỉ đọc giữa các tay nắm và quan sát
`strong_count()`:

```verum
fn main() {
    let mut s: Shared<Int> = Shared.new(42);
    assert_eq(s.strong_count(), 1);
    *s.get_mut().unwrap() += 1;
    assert_eq(*s, 43);

    let copy1 = s.clone();
    let copy2 = s.clone();
    assert_eq(s.strong_count(), 3);
    assert_eq(*copy1, 43);
    assert_eq(*copy2, 43);
    print(f"shared ok: count={s.strong_count()}, val={*s}");
}
```

### Khi nào nên dùng `Shared` {#when-to-reach-for-shared}

- Nhiều tác vụ cần dùng chung cùng một dữ liệu.
- Bạn muốn dữ liệu được giải phóng tự động khi không còn ai tham chiếu tới nó.
- Bạn không thể (hoặc không muốn) áp đặt một chủ sở hữu duy nhất.

```verum
let config: Shared<Config> = Shared.new(load_config());
let copy1 = config.clone();        // tăng strong count lên 2
let copy2 = config.clone();        // 3
config.strong_count();            // -> 3
```

Mọi bản sao đều trỏ tới cùng một tải trọng dữ liệu. Chủ sở hữu mạnh cuối
cùng sẽ hủy tải trọng đó. Các tay nắm yếu (`Weak`) có thể tồn tại lâu hơn
và vẫn giữ lại vùng cấp phát dùng để lưu bộ đếm tham chiếu.

### Truy cập độc quyền với `get_mut` {#exclusive-access-with-getmut}

```verum
let mut s: Shared<Int> = Shared.new(42);
*s.get_mut().unwrap() += 1;
```

Dùng `borrow()` (hoặc `get()`) để đọc dùng chung. Ghi qua `get_mut()` đòi
hỏi một tay nắm có thể thay đổi (`mut`), duy nhất một chủ sở hữu mạnh, và
không có tay nắm yếu nào. `is_unique()` chỉ kiểm tra số lượng tham chiếu
mạnh.

Bên trong `core/base/memory.vr`, `get_mut()` giành trạng thái khóa nguyên
tử trên từ lưu bộ đếm yếu (`WEAK_COUNT_LOCKED`) thông qua phép so sánh và
hoán đổi (compare-and-swap) trong khi kiểm tra `strong_count == 1`, tuần
tự hóa đối với các lời gọi `downgrade()` đồng thời. Để biến đổi theo kiểu
sao chép khi ghi (clone-on-write) khi `T: Clone`, hãy dùng `make_unique()`;
để di chuyển `T` ra ngoài khi bạn là chủ sở hữu mạnh cuối cùng, hãy dùng
`try_unwrap()`. Đối với giá trị được cập nhật đồng thời bởi nhiều tác vụ,
hãy chia sẻ bộ đếm nguyên tử hoặc một bộ chứa được đồng bộ hóa thay thế.

### Chu trình gây rò rỉ nếu không có `Weak` {#cycles-leak-without-weak}

Con trỏ từ nút con trỏ ngược lên nút cha qua `Shared` tạo ra một chu trình
tham chiếu mà ARC không thể tự phá vỡ:

```verum
type Node is {
    value: Int,
    parent: Maybe<Shared<Node>>,
    children: List<Shared<Node>>,
};
// Cha sở hữu con; con sở hữu cha. Bộ đếm tham chiếu không bao giờ về 0.
// Bộ nhớ bị rò rỉ.
```

### Phá vỡ chu trình bằng `Weak` {#break-with-weak}

Bản phác thảo khai báo dưới đây thể hiện cạnh con sở hữu và liên kết cha yếu:

```verum
type Node is {
    value: Int,
    parent: Maybe<Weak<Node>>,           // không sở hữu
    children: List<Shared<Node>>,
};

implement Node {
    fn new(value: Int) -> Shared<Node> {
        Shared.new(Node { value, parent: Maybe.None, children: List.new() })
    }

    fn parent(&self) -> Maybe<Shared<Node>> {
        self.parent.as_ref().and_then(Weak.upgrade)
    }
}
```

Việc cập nhật một nút dùng chung cần một API biến đổi tường minh. Cấu trúc
liên kết sở hữu ở trên không làm cho việc biến đổi qua một tay nắm đã sao
chép trở nên hợp lệ; `clone().get_mut().unwrap()` không thể thiết lập quyền
truy cập duy nhất khi tay nắm mạnh ban đầu vẫn còn sống.

- `s.downgrade() -> Weak<T>` — tạo một tay nắm không sở hữu.
- `Weak<T>.upgrade() -> Maybe<Shared<T>>` — trả về `Some` nếu đối tượng
  đích vẫn còn sống; trả về `None` nếu `Shared` cuối cùng đã bị hủy.
- `Weak` không giữ cho vùng cấp phát tải trọng còn sống; các chu trình chỉ
  chứa `Shared` + `Weak` sẽ được giải phóng đúng cách.

### Các trường hợp điển hình {#typical-cases}

| Quan hệ | Mẫu thiết kế |
|---|---|
| Cây (cha sở hữu con) | cha dùng `Shared`, con dùng con trỏ ngược `Weak` |
| Người quan sát (Observer) | chủ thể giữ `List<Weak<Observer>>`; người quan sát giữ `Shared<Subject>` (hoặc không giữ gì) |
| Bộ đệm với tham chiếu yếu tới giá trị đã nạp | `Map<Key, Weak<Value>>` |
| Đồ thị với các nút chia sẻ | `Shared<Mutex<GraphData>>` — dữ liệu tập trung, tránh hoàn toàn chu trình |

### Kiểm tra số lượng tham chiếu {#count-inspection}

```verum
let strong = s.strong_count();      // số lượng bản sao Shared hiện tại
let weak = s.weak_count();          // số lượng bản sao Weak hiện tại
```

### An toàn luồng {#thread-safety}

- `Shared<T>` thỏa mãn `Send` và `Sync` khi `T: Send + Sync`.
- Việc sao chép (clone) / hủy (drop) mang tính nguyên tử.
- **Biến đổi bên trong vẫn cần đồng bộ hóa** — bọc trong `Mutex<T>` /
  `RwLock<T>` hoặc dùng các kiểu nguyên tử (`AtomicInt`, `AtomicU64`,
  `AtomicBool`, `AtomicPtr<T>`) cho thao tác ghi từ nhiều tác vụ.

### Cạm bẫy — vô tình tạo ra chu trình {#pitfall-accidentally-constructing-a-cycle}

Luôn kiểm tra *cả hai chiều*: nếu một `Shared<Parent>` giữ một
`List<Shared<Child>>` và `Shared<Child>` lại giữ một `Shared<Parent>`,
bạn đã tạo ra một chu trình. Một trong hai mũi tên **bắt buộc** phải là `Weak`.

### Tại sao không có `Rc<T>` đơn luồng riêng biệt? {#why-no-separate-single-threaded-rc}

Verum chỉ cung cấp một tay nắm đếm tham chiếu duy nhất là `Shared<T>`, với
bộ đếm nguyên tử. Chi phí chỉ là một lệnh atomic-fetch-add khi `.clone()`
và một lệnh atomic-fetch-sub khi hủy — thường tốn 1–2 ns trên CPU hiện đại,
và các thao tác nguyên tử không tranh chấp trên cùng dòng bộ đệm gần như miễn
phí so với lưu lượng bộ nhớ xung quanh.

Đối với trường hợp hiếm hoi mà chi phí nguyên tử thực sự đáng kể trong một
vòng lặp đơn luồng khít, hãy ưu tiên các giải pháp nội tuyến — truyền tham
chiếu `&T`, giữ quyền sở hữu phía sau một `Heap<T>` cha, hoặc dùng `Cow.Borrowed`.
Mô hình chi phí khi đó trở nên tường minh ngay tại ranh giới kiểu thay vì bị
ẩn sau một kiểu đếm tham chiếu song song khác.

### Xem thêm {#see-also}

- **[base → memory](/vi/docs/stdlib/base#heap-shared-cow-pin)** —
  `Heap`, `Shared`, `Weak`.
- **[mem](/vi/docs/stdlib/mem#shared-atomically-ref-counted)** —
  chi tiết cài đặt.
- **[Chia sẻ trạng thái](/vi/docs/cookbook/shared-state)** — các mẫu biến
  đổi đa tác vụ.
