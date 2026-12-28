---
sidebar_position: 10
title: An toàn bộ nhớ (CBGR)
description: Xây dựng danh sách liên kết đôi theo ba cách để hiểu rõ tham chiếu tầng 0, tầng 1 và tầng 2.
locale: "vi"
canonicalId: "tutorials/memory-safety"
canonicalSha256: "01831f109dd367d0"
slug: "/vi/docs/tutorials/memory-safety"
---

# Hướng dẫn: An toàn bộ nhớ với CBGR {#tutorial-memory-safety-with-cbgr}

CBGR — tham chiếu thế hệ dựa trên quyền năng (Capability-Based Generational References) — là hệ thống an toàn bộ nhớ của Verum. Thay vì một mô hình sở hữu đơn nhất (như Rust) hay một bộ thu gom rác (như Go), CBGR cung cấp **ba tầng tham chiếu** với các đánh đổi khác nhau giữa chi phí và mức độ an toàn.

Bài hướng dẫn này đi qua một dự án nhỏ: **một danh sách liên kết đôi (DLL)** được triển khai theo ba cách, mỗi cách tương ứng một tầng. Kết thúc bài, bạn sẽ thấy khi nào mỗi tầng là phù hợp và cách trình biên dịch tự động thăng hạng giữa chúng.

**Thời lượng: 45 phút.**

**Kiến thức nền:** [Hello, World](/vi/docs/getting-started/hello-world), làm quen cơ bản với `&T`.

## Tổng quan các tầng tham chiếu {#the-reference-tiers-at-a-glance}

| Tầng   | Cú pháp         | Chi phí thời điểm chạy                 | Bất biến được bảo đảm bởi          |
|--------|-----------------|----------------------------------------|------------------------------------|
| Tầng 0 | `&T`            | Mục tiêu thiết kế < 15 ns              | Bộ đếm thế hệ CBGR                 |
| Tầng 1 | `&checked T`    | 0 ns                                   | Phân tích thoát của trình biên dịch |
| Tầng 2 | `&unsafe T`     | 0 ns                                   | Chính bạn, kèm `// SAFETY: …`      |

Xem [language/references](/vi/docs/language/references) để biết tài liệu tham chiếu chuẩn tắc.

## Bước 1 — Thiết lập dự án {#step-1-set-up-the-project}

```bash
$ verum new dll --profile systems
$ cd dll
```

Tạo `src/lib.vr`:

```verum
public type Node<T> is {
    public value: T,
    public next:  Maybe<Int>,
    public prev:  Maybe<Int>,
};

public type DllT0<T> is {       // Tầng 0 — sử dụng &T thuần túy xuyên suốt
    public(cog) nodes: List<Node<T>>,
    public(cog) head:  Maybe<Int>,
    public(cog) tail:  Maybe<Int>,
};
```

Một danh sách liên kết đôi có *hai* liên kết trên mỗi nút (xuôi và ngược) — một ví dụ kinh điển nơi các đồ thị con trỏ một chủ sở hữu trở nên cồng kềnh. Việc lưu trữ các nút trong một `List<Node<T>>` làm nền với các liên kết chỉ số giữ cho quyền sở hữu duy nhất và rõ ràng, trong khi mọi phép duyệt đều trả về các tham chiếu Tầng 0 `&Node<T>` và `&T` thuần túy.

## Bước 2 — Tầng 0: danh sách liên kết đôi được quản lý {#step-2-tier-0-the-managed-dll}

Triển khai `DllT0` mặc định trong `src/t0.vr`:

```verum
// src/t0.vr
mount cog.lib.*;

implement<T> DllT0<T> {
    public fn new() -> Self {
        Self { nodes: List.new(), head: Maybe.None, tail: Maybe.None }
    }

    public fn len(&self) -> Int {
        self.nodes.len()
    }

    public fn push_front(&mut self, value: T) {
        let idx = self.nodes.len();
        self.nodes.push(Node {
            value,
            next: self.head,
            prev: Maybe.None,
        });

        match self.head {
            Maybe.Some(old_head) => {
                self.nodes[old_head].prev = Maybe.Some(idx);
            }
            Maybe.None => {
                self.tail = Maybe.Some(idx);
            }
        }
        self.head = Maybe.Some(idx);
    }

    public fn iter(&self) -> implement Iterator<Item = &T> {
        gen{
            &node.value for node in self.node_iter()
        }
    }

    fn* node_iter(&self) -> &Node<T> {
        let mut current = self.head;
        while let Maybe.Some(idx) = current {
            let node = &self.nodes[idx];
            yield node;
            current = node.next;
        }
    }
}
```

Nối các mô-đun lại với nhau trong `src/main.vr` để dự án biên dịch và chạy được:

```verum
// src/main.vr
mount cog.lib.DllT0;
mount cog.t0.*;

fn sum(list: &DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() {
        total += *v;
    }
    total
}

fn main() {
    let mut list: DllT0<Int> = DllT0.new();
    list.push_front(10);
    list.push_front(20);
    list.push_front(30);
    print(f"len = {list.len()}, sum = {sum(&list)}");
}
```

Chạy:

```bash
$ verum run
len = 3, sum = 60
```

Mỗi `&self` và mỗi `&Node<T>` trong `node_iter` đều là một **tham chiếu Tầng 0** — được bảo vệ bởi phép kiểm tra thế hệ và epoch của CBGR (với mục tiêu thiết kế < 15 ns). Đối với thao tác duyệt DLL, điều này bảo vệ bạn khỏi lỗi use-after-free và mất hiệu lực tham chiếu mà không cần chú thích vòng đời thủ công.

### Kiểm tra mã sinh ra {#check-the-generated-code}

```bash
$ verum analyze --escape
  -> Promotion Opportunities:
  -> push_front (main.vr)
    1 of 2 refs promoted to &checked T (0ns)
    Promotion rate: 50.0%
  -> sum (main.vr)
    1 of 3 refs promoted to &checked T (0ns)
    Promotion rate: 33.3%

  ! References Kept at Tier 0 (~1.5ns CBGR):
  ! sum (main.vr)
    2 ref(s) at Tier 0
      - Escapes scope: 2
```

Mọi tham chiếu mà phép phân tích chứng minh được là cục bộ đều được **thăng hạng lên Tầng 1** miễn phí; những tham chiếu giữ lại ở Tầng 0 đều đi kèm lý do không thể thăng hạng — ở đây là do chúng thoát khỏi phạm vi. Báo cáo được xuất theo từng hàm và chạy trên cả một dự án chứ không phải một tệp đơn lẻ.

## Bước 3 — Tầng 1: `&checked` tường minh {#step-3-tier-1-explicit-checked}

Đôi khi bạn muốn khẳng định Tầng 1 một cách tường minh để làm rõ kết quả phân tích thoát (escape analysis):

```verum
// src/t1.vr
mount cog.lib.DllT0;
mount cog.t0.*;

public fn sum_t1(list: &checked DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() {
        total += *v;
    }
    total
}
```

`&checked DllT0<Int>` đòi hỏi phân tích thoát (escape analysis) của trình biên dịch chứng minh được tham chiếu không thể thoát khỏi phạm vi của nó. Nếu phân tích thoát không thể chứng minh tính cục bộ, quá trình biên dịch sẽ thất bại với thông báo chẩn đoán; chạy `verum analyze --escape` để kiểm tra lý do vì sao một tham chiếu vẫn ở Tầng 0.

## Bước 4 — Tầng 2: `&unsafe` và con trỏ thô cho đường dẫn C-ABI {#step-4-tier-2-unsafe-and-raw-pointers-for-the-c-abi-path}

Đối với bố cục DLL biên dịch ra cấu trúc tương thích C-ABI, hãy hạ xuống con trỏ thô (`*mut T`) và tham chiếu Tầng 2 `&unsafe`:

```verum
// src/t2.vr
mount core.base.protocols.Drop;
mount core.intrinsics.memory.{null_ptr_mut, ptr_is_null, ptr_read, ptr_write};
mount core.mem.{Layout, cbgr_alloc, cbgr_dealloc};

@repr(C)
public type RawNode<T> is {
    value: T,
    next:  *mut RawNode<T>,
    prev:  *mut RawNode<T>,
};

@repr(C)
public type RawDll<T> is {
    head: *mut RawNode<T>,
    tail: *mut RawNode<T>,
    len:  Int,
};

implement<T> RawDll<T> {
    public fn new() -> Self {
        Self {
            head: null_ptr_mut<RawNode<T>>(),
            tail: null_ptr_mut<RawNode<T>>(),
            len: 0,
        }
    }

    public fn len(&self) -> Int {
        self.len
    }

    // SAFETY: được gọi với quyền truy cập độc quyền vào `self`; không có con trỏ
    //         bên ngoài nào trỏ trùng vào `self.head`; các nút được cấp phát sẽ được
    //         thu hồi trong `Drop` qua `cbgr_dealloc`.
    public unsafe fn push_front(&mut self, value: T) {
        let layout = Layout.new<RawNode<T>>();
        let (raw, _, _) = cbgr_alloc(layout.size(), layout.align()).unwrap();
        let new_node: *mut RawNode<T> = raw as *mut RawNode<T>;
        ptr_write(new_node, RawNode {
            value,
            next: self.head,
            prev: null_ptr_mut<RawNode<T>>(),
        });

        if !ptr_is_null(self.head as *const RawNode<T>) {
            (*self.head).prev = new_node;
        } else {
            self.tail = new_node;
        }
        self.head = new_node;
        self.len += 1;
    }
}

implement<T> Drop for RawDll<T> {
    fn drop(&mut self) {
        let mut cur = self.head;
        while !ptr_is_null(cur as *const RawNode<T>) {
            // SAFETY: mỗi nút trong danh sách được cấp phát bởi `cbgr_alloc` và
            //         khởi tạo bằng `ptr_write`; `RawDll` sở hữu độc quyền từng nút,
            //         nên đọc nó ra sẽ chạy hàm hủy của `T` trước khi giải phóng
            //         khối bộ nhớ nền bằng `cbgr_dealloc`.
            unsafe {
                let node = ptr_read(cur as *const RawNode<T>);
                let next = node.next;
                let _ = cbgr_dealloc(cur as &unsafe Byte);
                cur = next;
            }
        }
        self.head = null_ptr_mut<RawNode<T>>();
        self.tail = null_ptr_mut<RawNode<T>>();
        self.len = 0;
    }
}
```

Các tham chiếu Tầng 2 `&unsafe T` / `&unsafe mut T` và con trỏ thô `*const T` / `*mut T` không có phép kiểm tra CBGR tại thời điểm chạy. Mọi thao tác giải tham chiếu đều yêu cầu một khối `unsafe` hoặc `unsafe fn`, và bạn phải ghi rõ bất biến an toàn bằng các chú thích `// SAFETY:`.

Sử dụng Tầng 2 khi:

- Bạn cần một bố cục bộ nhớ cụ thể (`@repr(C)`) cho FFI.
- Bạn đang triển khai một cấu trúc dữ liệu mức thấp (ví dụ hàng đợi không khóa) nơi bản thân phép kiểm tra CBGR chính là thứ bạn *đang muốn thay thế*.
- Bạn nắm quyền chứng minh tính an toàn và có thể diễn đạt rõ ràng chứng minh đó.

## Bước 5 — Khi nào trình biên dịch tự động thăng hạng {#step-5-when-the-compiler-promotes-automatically}

Lượt xử lý CBGR của Verum chạy phân tích thoát (escape analysis) trên mọi `&T`. Nếu tham chiếu không thể thoát khỏi phạm vi hàm bao quanh nó, nó sẽ được âm thầm thăng hạng lên Tầng 1:

```verum
fn in_scope() -> Int {
    let x = 42;
    let r: &Int = &x;        // tự động lên Tầng 1
    *r
}                            // r không thể thoát — 0 ns
```

so với:

```verum
fn escapes() -> Shared<Int> {
    let x = 42;
    Shared.new(x)            // có thoát — nhưng qua di chuyển (move), không phải mượn
}
```

hoặc:

```verum
fn escapes_via_ref(out: &mut &Int) {
    let x = 42;
    *out = &x;               // BỊ TỪ CHỐI — &x thoát ra ngoài, x bị hủy
}                            // trình biên dịch bắt được lỗi này
```

Trình biên dịch in ra lý do thăng hạng hoặc từ chối thông qua `verum analyze --escape`.

## Bước 6 — Biên dịch và đo hiệu năng {#step-6-build-and-benchmark}

Kết nối cả ba tầng vào `src/main.vr` cùng với một bài kiểm thử đơn vị và một
bài đo hiệu năng để `verum run`, `verum test` và `verum bench` thực thi
Tầng 0, Tầng 1 (`sum_t1`) và Tầng 2 (`RawDll`):

```verum
// src/main.vr
mount cog.lib.DllT0;
mount cog.t0.*;
mount cog.t1.sum_t1;
mount cog.t2.RawDll;

fn sum_t0(list: &DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() { total += *v; }
    total
}

fn main() {
    let mut managed: DllT0<Int> = DllT0.new();
    managed.push_front(10);
    managed.push_front(20);
    managed.push_front(30);

    let mut raw: RawDll<Int> = RawDll.new();
    // SAFETY: `raw` thuộc quyền sở hữu độc quyền của `main`; các nút được thu hồi bởi `Drop`.
    unsafe { raw.push_front(10); raw.push_front(20); raw.push_front(30); }

    print(f"t0={sum_t0(&managed)}, t1={sum_t1(&checked managed)}, t2_len={raw.len()}");
}

@test
fn all_three_tiers_agree() {
    let mut list: DllT0<Int> = DllT0.new();
    list.push_front(7);
    list.push_front(35);
    assert_eq(sum_t0(&list), 42);
    assert_eq(sum_t1(&checked list), 42);
}

@bench
fn bench_sum_dll() {
    let mut list: DllT0<Int> = DllT0.new();
    for i in 0..1_000 { list.push_front(i); }
    let _ = sum_t0(&list);
}
```

Cấu hình chính sách CBGR của dự án trong `verum.toml` dưới mục `[runtime]`, hoặc ghi đè từ CLI bằng `--refs` / `--cbgr`:

```toml
# verum.toml
[runtime]
cbgr_mode = "mixed"       # managed | checked | mixed | unsafe
```

So sánh ba chế độ an toàn bằng `verum build` và `verum bench`:

```bash
$ verum build --refs managed --release
$ verum build --refs mixed --release
$ verum build --refs checked --release
$ verum bench --cbgr managed
$ verum bench --cbgr mixed
$ verum bench --cbgr checked
```

- `managed` giữ mọi `&T` ở Tầng 0 với xác thực CBGR tại thời điểm chạy (được thiết kế cho ngưỡng kiểm tra < 15 ns).
- `mixed` (mặc định) tự động thăng hạng các tham chiếu chứng minh được là không thoát lên Tầng 1 (`0 ns`), đồng thời giữ các tham chiếu thoát ra ngoài ở Tầng 0.
- `checked` yêu cầu phân tích thoát (escape analysis) phải chứng minh mọi `&T` đều an toàn tại thời điểm biên dịch và từ chối các tham chiếu không thể thăng hạng.

## Những gì bạn đã học {#what-you-learned}

- **Tầng 0** (`&T`) là mặc định — xác thực thế hệ/epoch CBGR tại thời điểm chạy (mục tiêu thiết kế < 15 ns), phù hợp cho mã thông thường mà không cần chú thích vòng đời thủ công.
- **Tầng 1** (`&checked T`) là dạng mà Tầng 0 **biên dịch thành** khi phân tích thoát (escape analysis) thành công. Dùng dạng tường minh khi bạn muốn bảo đảm chữ ký hàm không tốn chi phí chạy.
- **Tầng 2** (`&unsafe T`) và con trỏ thô (`*const T` / `*mut T`) dành cho FFI và mã mức thấp tự chịu trách nhiệm về chứng minh an toàn.
- **Lượt xử lý CBGR** của trình biên dịch thăng hạng ở những nơi an toàn và báo cáo kết quả qua `verum analyze --escape`.
- Trường cấu hình `[runtime].cbgr_mode` cùng các cờ CLI `--refs` / `--cbgr` chọn chính sách cho từng lần biên dịch hoặc chạy benchmark.

## Đọc thêm {#further-reading}

- **[language/memory-model](/vi/docs/language/memory-model)** — câu chuyện về quyền sở hữu.
- **[language/references](/vi/docs/language/references)** — ngữ pháp và ngữ nghĩa đầy đủ của tham chiếu.
- **[language/cbgr](/vi/docs/language/cbgr)** — cơ chế hoạt động của CBGR.
- **[architecture/cbgr-internals](/vi/docs/architecture/cbgr-internals)** — bố cục `ThinRef` / `FatRef`, ngữ nghĩa bộ đếm thế hệ.
- **[cookbook/references](/vi/docs/cookbook/references)** — các công thức tham chiếu hướng tác vụ.
- **[cookbook/arenas](/vi/docs/cookbook/arenas)** — arena cấp phát nối tiếp theo byte với cơ chế tăng trưởng ghim theo khối và đặt lại thế hệ O(1), một lựa chọn thay thế cho cấp phát heap theo từng nút.
- **[cookbook/shared-ownership](/vi/docs/cookbook/shared-ownership)** — `Shared<T>`, `Weak<T>`.
