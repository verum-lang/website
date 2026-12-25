---
sidebar_position: 8
title: Kiểu tinh chỉnh
description: Xây dựng một bộ đệm vòng có giới hạn đã được kiểm chứng và xem bộ giải SMT giải quyết mọi bất biến.
locale: "vi"
canonicalId: "tutorials/refinement-types"
canonicalSha256: "6c4a549a0b258355"
slug: "/vi/docs/tutorials/refinement-types"
---

# Hướng dẫn: Kiểu tinh chỉnh {#tutorial-refinement-types}

Kiểu tinh chỉnh gắn một **vị từ** vào một kiểu dữ liệu. Mọi giá trị thuộc
kiểu đó đều phải thỏa mãn vị từ — được chứng minh tại thời điểm biên dịch
bởi bộ giải SMT, hoàn toàn không tốn chi phí khi chạy.

Trong bài hướng dẫn này, chúng ta sẽ xây dựng một **bộ đệm vòng đã kiểm
chứng** chứa các `Int` — một cấu trúc dữ liệu kinh điển có các bất biến
(bị chặn trên, chỉ số không âm, bảo toàn dung lượng) vốn là đất diễn
hoàn hảo của kiểu tinh chỉnh. Bạn sẽ:

- Viết các tinh chỉnh.
- Xem bộ giải SMT chấp nhận các mục tiêu dễ và bác bỏ những mục tiêu bất khả thi.
- Viết các mệnh đề `requires` và `ensures`.
- Dùng `invariant` / `decreases` trên vòng lặp.
- Thăng cấp một hàm lên nấc thang kiểm chứng cao hơn.

**Thời gian: 45 phút.**

**Điều kiện tiên quyết:** [Xin chào thế giới](/vi/docs/getting-started/hello-world),
làm quen sơ bộ với `@verify`.

## Bước 1 — Tinh chỉnh đầu tiên của bạn {#step-1-your-first-refinement}

```verum
type PositiveInt is Int { self > 0 };

fn divide(a: Int, b: PositiveInt) -> Int {
    a / b                                    // không thể xảy ra chia cho 0
}
```

`Int { self > 0 }` có nghĩa là "một `Int` sao cho vị từ `self > 0` đúng".
Khi bạn truyền một giá trị, bộ giải SMT phải chứng minh vị từ đó; truyền
`0` hay `-5` sẽ gây lỗi biên dịch.

```verum
fn main() {
    let n: PositiveInt = 42;                 // HỢP LỆ — chứng minh được 42 > 0
    let result = divide(100, n);             // HỢP LỆ
    print(f"{result}");

    // let bad: PositiveInt = -5;            // LỖI BIÊN DỊCH
    // let zero: PositiveInt = 0;            // LỖI BIÊN DỊCH
}
```

## Bước 2 — Thiết kế bộ đệm vòng {#step-2-design-the-ring-buffer}

Một bộ đệm vòng:

- Có **dung lượng (capacity)** cố định (được đặt lúc khởi tạo).
- Lưu tối đa `capacity` phần tử trong một `List<Int>`.
- Có các chỉ số `head` và `tail` tự quay vòng.
- Có `len` — số lượng khe đang được sử dụng hiện tại.

Đây là kiểu dữ liệu cốt lõi:

```verum
public type RingBuffer is {
    data:     List<Int>,           // cấp phát sẵn, luôn có data.len() == capacity
    capacity: Int { self > 0 },    // khác 0
    head:     Int { 0 <= self && self < self },   // TODO — sửa ở bên dưới
    tail:     Int { 0 <= self && self < self },
    len:      Int { 0 <= self && self <= self },
};
```

Các chú thích `TODO` chỉ ra rằng chúng ta cần các tinh chỉnh tham chiếu
tới **các trường khác** — `head` phải `< capacity`, `len` phải
`<= capacity`. Verum giải quyết điều này bằng **tinh chỉnh toàn bản ghi
(whole-record refinement)**.

## Bước 3 — Tinh chỉnh toàn bản ghi {#step-3-whole-record-refinements}

```verum
public type RingBuffer is {
    data:     List<Int>,
    capacity: Int { self > 0 },
    head:     Int,
    tail:     Int,
    len:      Int,
}
where self.data.len() == self.capacity,
      0 <= self.head && self.head < self.capacity,
      0 <= self.tail && self.tail < self.capacity,
      0 <= self.len  && self.len  <= self.capacity,
      // đẳng thức giữ sổ sách:
      (self.head + self.len) % self.capacity == self.tail;
```

Mọi giá trị `RingBuffer` đều thỏa mãn mọi vị từ. Bộ giải SMT sẽ kiểm
chứng điều này lúc khởi tạo và ở mọi phép biến đổi.

## Bước 4 — Hàm khởi tạo {#step-4-constructor}

```verum
implement RingBuffer {
    public fn new(capacity: Int { self > 0 }) -> Self {
        Self {
            data:     List.with_capacity(capacity).fill(0, capacity),
            capacity,
            head:     0,
            tail:     0,
            len:      0,
        }
    }
}
```

Bộ giải SMT phải chứng minh **cả năm** bất biến cho giá trị mà chúng ta
trả về:

1. `self.data.len() == self.capacity` → chúng ta vừa tạo đúng như vậy.
2. `0 <= 0 && 0 < self.capacity` → vì `self.capacity > 0`.
3. Tương tự cho `tail`.
4. `0 <= 0 && 0 <= self.capacity` → hiển nhiên.
5. `(0 + 0) % self.capacity == 0` → hiển nhiên.

Tất cả đều chứng minh được bằng `omega`. Trình biên dịch chấp nhận ngay.

## Bước 5 — `push` với `requires` / `ensures` {#step-5-push-with-requires-ensures}

```verum
implement RingBuffer {
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures        self.len == old(self.len) + 1
        ensures        self.capacity == old(self.capacity)
    {
        self.data[self.tail] = value;
        self.tail = (self.tail + 1) % self.capacity;
        self.len += 1;
    }
}
```

- **`requires`** — bên gọi phải chứng minh tiền điều kiện. Gọi `push`
  trên một bộ đệm đã đầy là một **lỗi biên dịch** (trừ khi bên gọi chứng
  minh trước được rằng bộ đệm chưa đầy).
- **`ensures`** — hàm được gọi phải chứng minh hậu điều kiện.
  `old(self.len)` tham chiếu tới giá trị **trước** lời gọi.
- Bộ giải SMT kiểm chứng rằng bất biến của từng trường vẫn được giữ
  nguyên sau phép biến đổi:
  - `data.len() == capacity` — không đổi.
  - `head`, `tail` — `(self.tail + 1) % self.capacity` vẫn `< self.capacity`.
  - `len` — trước đó `< capacity`, giờ `+1`, nên vẫn `<= capacity`.
  - Đẳng thức giữ sổ sách — bất biến dưới phép toán đồng dư.

## Bước 6 — Gọi `push` an toàn {#step-6-call-push-safely}

```verum
fn stuff(buf: &mut RingBuffer) {
    buf.push(1);
    // buf.push(2);       // LỖI: không thể chứng minh `self.len < self.capacity`
}
```

Để gọi `push`, ta cần chứng minh tiền điều kiện. Ta có thể làm điều đó
bằng một phép kiểm tra:

```verum
fn stuff(buf: &mut RingBuffer) {
    if buf.len < buf.capacity {
        buf.push(1);                         // HỢP LỆ — chứng minh nằm trong phạm vi
    }
}
```

Hoặc bằng cách tự duy trì một bất biến:

```verum
fn push_if_space(buf: &mut RingBuffer, value: Int) -> Bool {
    if buf.len < buf.capacity {
        buf.push(value);
        true
    } else {
        false
    }
}
```

## Bước 7 — `pop` và luồng tinh chỉnh `let else` {#step-7-pop-and-let-else-refinement-flow}

```verum
implement RingBuffer {
    public fn pop(&mut self) -> Maybe<Int>
        ensures       result.is_some() => self.len == old(self.len) - 1
        ensures       result.is_none() => self.len == old(self.len)
    {
        if self.len == 0 {
            return Maybe.None;
        }
        let value = self.data[self.head];
        self.head = (self.head + 1) % self.capacity;
        self.len -= 1;
        Maybe.Some(value)
    }
}
```

Các mệnh đề `ensures` mang tính *có điều kiện*: "nếu kết quả là `Some`,
thì `len` giảm đi 1; nếu `None`, `len` không đổi." Bộ giải SMT kiểm tra
từng nhánh.

## Bước 8 — Thêm bất biến vòng lặp {#step-8-add-a-loop-invariant}

```verum
implement RingBuffer {
    public fn sum(&self) -> Int {
        let mut total = 0;
        let mut i = 0;
        while i < self.len
            invariant 0 <= i && i <= self.len
            invariant total == self.data
                          .iter().skip(self.head).take(i).sum()
            decreases self.len - i
        {
            total += self.data[(self.head + i) % self.capacity];
            i += 1;
        }
        total
    }
}
```

- **`invariant`** — một vị từ mà bộ giải phải chứng minh **trước vòng
  lặp**, **được bảo toàn qua mỗi lần lặp**, và **khi thoát vòng lặp**.
- **`decreases`** — một bằng chứng tính dừng (termination witness).
  `self.len - i` luôn không âm và giảm ngặt; bộ giải dùng nó để chứng
  minh vòng lặp luôn dừng.

Bất biến và `decreases` cùng nhau khép lại khoảng trống cho tính đúng
đắn toàn phần — hàm được chứng minh là **dừng** và trả về kết quả đúng
như đặc tả.

## Bước 9 — Thăng cấp lên `@verify(formal)` {#step-9-promote-to-verify-formal}

Theo mặc định, các hàm không có chú thích chạy dưới `@verify(static)` —
trình biên dịch kiểm tra những gì dễ và giáng cấp các mục tiêu khó xuống
thành panic lúc chạy. Hãy ép mọi nghĩa vụ phải đi qua bộ giải SMT:

```verum
@verify(formal)
implement RingBuffer {
    // ... tất cả các phương thức ở trên
}
```

```bash
$ verum check
   compiling ring-buffer v0.1.0
   verifying  30 obligations (formal)
      ✓ 30 / 30 discharged  (median 42 ms per obligation)
    finished in 1.8s
```

30 chứng minh — tất cả đều được tầng SMT giải quyết với trung vị 42 ms
mỗi mục tiêu.

## Bước 10 — Quan sát một trường hợp bị bác bỏ {#step-10-see-a-rejection}

Xóa `requires` khỏi `push`:

```verum
public fn push(&mut self, value: Int)
    // đã xóa: requires self.len < self.capacity
    ensures       self.len == old(self.len) + 1
{
    ...
}
```

`verum check` không bao giờ chạy lượt kiểm tra nghĩa vụ SMT — đó là một
điểm vào riêng, `verum verify` (`verum check` lùi về khẳng định lúc chạy
cho bất kỳ thứ gì nó không xử lý tĩnh được). Đầu ra của nó là một báo
cáo theo từng hàm, không phải chẩn đoán gắn theo dòng mã nguồn. Được ghi
trực tiếp (không dựng lại) từ ví dụ tương đương tối giản nhất,
`fn abs_maybe(x: Int) -> Int ensures result > 0 { x }`:

```bash
$ verum verify
```
```
Verification Report:
============================================================
  ✗ abs_maybe: Failed in 0.01s
      Counterexample: Counterexample:
  result = 0
  x = 0

Violates: postcondition violation

Summary: 1 proved, 1 failed, 0 timeout, 0 skipped
```

Với `push`, bạn sẽ đọc cùng một dạng báo cáo với `self.len`/`self.capacity`
thay cho `result`/`x` — không có dòng mã nguồn, không có dấu mũ chỉ vị
trí; phản ví dụ là một danh sách phẳng các gắn kết bên dưới `Counterexample:`,
và đó là đầu vào vi phạm *yếu nhất* mà bộ giải tìm thấy, không nhất thiết
phải là trường hợp "bộ đệm đầy" cụ thể. Điểm cốt lõi vẫn giữ nguyên bất
kể hình dạng bản ghi đầu ra: bất biến toàn bản ghi của kiểu quy định
`len <= capacity`, và khi thiếu tiền điều kiện, bạn có thể gọi `push`
trên một bộ đệm đầy và phá vỡ nó.

## Bước 11 — Hằng gắn thẻ cho đầu vào đã tinh chỉnh {#step-11-tagged-literals-for-refined-input}

Các kiểu tinh chỉnh phối hợp rất tốt với hằng gắn thẻ:

```verum
fn parse_positive(input: &Text) -> Maybe<PositiveInt> {
    let n = input.parse_int()?;
    if n > 0 { Maybe.Some(n) } else { Maybe.None }
}

// Hoặc qua định dạng được kiểm chứng tại thời điểm biên dịch:
type Port is Int { 1 <= self && self <= 65535 };
const HTTP_PORT: Port = 80;       // nằm trong khoảng một cách hiển nhiên
```

## Bạn đã xây dựng được gì {#what-you-built}

Một bộ đệm vòng có giới hạn với:

- **Dung lượng** khác 0 (tinh chỉnh).
- **Các chỉ số** luôn nằm trong biên (tinh chỉnh toàn bản ghi).
- **Độ dài** bị chặn trên (tinh chỉnh toàn bản ghi).
- **`push`** có một tiền điều kiện (`requires`) và hai hậu điều kiện.
- **`pop`** có các hậu điều kiện có điều kiện.
- **`sum`** có bất biến vòng lặp và bằng chứng tính dừng.
- Mọi nghĩa vụ đều được bộ giải SMT giải quyết tại thời điểm biên dịch.
- Tất cả hoàn toàn không tốn chi phí khi chạy — các vị từ được xóa bỏ
  trong bản dựng.

## Đi đâu tiếp theo {#where-to-go-next}

- **[language/refinement-types](/vi/docs/language/refinement-types)** —
  tài liệu tham chiếu quy phạm.
- **[language/quantifiers](/vi/docs/language/quantifiers)** — `forall` /
  `exists` trong các tinh chỉnh.
- **[language/dependent-types](/vi/docs/language/dependent-types)** —
  khi bạn cần một giá trị *bên trong* một kiểu.
- **[verification/refinement-reflection](/vi/docs/verification/refinement-reflection)** —
  các vị từ trợ giúp thuần khiết cho những thuộc tính không thuần SMT.
- **[cookbook/refinements](/vi/docs/cookbook/refinements)** — danh mục
  các kiểu tinh chỉnh hữu ích.
- **[tutorials/verified-data-structure](/vi/docs/tutorials/verified-data-structure)** —
  một cấu trúc dữ liệu đã kiểm chứng lớn hơn (danh sách đã sắp xếp).
- **[verification/smt-routing](/vi/docs/verification/smt-routing)** —
  cách trình biên dịch chọn một bộ chuyển đổi hoặc một danh mục bộ giải.
