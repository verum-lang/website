---
sidebar_position: 3
title: "Cấu trúc dữ liệu đã kiểm chứng"
description: "Cài đặt một danh sách có thứ tự — và chứng minh bất biến sắp xếp bằng SMT."
locale: "vi"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "94ef887a022cbe5e"
slug: "/vi/docs/tutorials/verified-data-structure"
---

# Cấu trúc dữ liệu đã kiểm chứng {#a-verified-data-structure}

**Thời lượng: 60 phút. Kiến thức tiên quyết: [Kiểu tinh chỉnh](/vi/docs/language/refinement-types),
[Kiểm chứng tăng dần](/vi/docs/verification/gradual-verification).**

Chúng ta sẽ xây dựng `SortedList<T>` — một danh sách mà hệ thống kiểu bảo đảm luôn được sắp xếp. Trình biên dịch chứng minh rằng mọi phép biến đổi đều bảo toàn bất biến này.

## Bắt đầu nhanh {#quick-start}

Chạy trực tiếp bất biến chèn có thứ tự cốt lõi trong `fn main()` trước khi bổ sung các chứng minh SMT hình thức:

```verum
type SortedInts is { items: List<Int> };

implement SortedInts {
    fn new() -> SortedInts {
        SortedInts { items: List.new() }
    }

    fn insert(&mut self, value: Int) {
        let mut idx = 0;
        while idx < self.items.len() && self.items[idx] < value {
            idx += 1;
        }
        self.items.insert(idx, value);
    }

    fn is_sorted(&self) -> Bool {
        let mut i = 1;
        while i < self.items.len() {
            if self.items[i - 1] > self.items[i] {
                return false;
            }
            i += 1;
        }
        true
    }
}

fn main() {
    let mut s = SortedInts.new();
    s.insert(30);
    s.insert(10);
    s.insert(20);
    assert(s.is_sorted());
    assert_eq(s.items[0], 10);
    assert_eq(s.items[1], 20);
    assert_eq(s.items[2], 30);
    print(f"verified-ds ok: len={s.items.len()}");
}
```

## Thiết lập dự án {#project-setup}

```bash
verum new sorted-list --profile application
cd sorted-list
```

Tạo `src/sorted_list.vr` như hướng dẫn bên dưới, sau đó chạy `verum verify` để giải phóng các nghĩa vụ `@verify(formal)` (Lưu ý: `List<T>` cũng cung cấp sẵn phương thức `is_sorted(&self)` để kiểm tra tại thời gian chạy; ở đây ta định nghĩa một vị từ tự do thuần túy để bộ giải SMT có thể phản chiếu trực tiếp).

## 1. Kiểu dữ liệu {#1-the-type}

`src/sorted_list.vr`:

```verum
mount core.collections.List;

/// Danh sách sắp xếp có kiểu tinh chỉnh: mọi thao tác đều bảo toàn
/// `xs[i] <= xs[i+1]`.
public type SortedList<T: Ord> is List<T> { is_sorted(&self) };

/// Vị từ đặt tên — có thể phản chiếu sang SMT.
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

Tại điểm này, `SortedList<T>` là một kiểu tinh chỉnh của `List<T>` — trình biên dịch yêu cầu mọi giá trị thuộc kiểu này phải thỏa mãn `is_sorted`.

## 2. Khởi tạo {#2-construction}

```verum
public fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(&result)
{
    // Đúng một cách hiển nhiên: danh sách rỗng không có cặp phần tử kề nhau nào.
    List.new()
}

public fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(&result)
{
    [x]
}
```

Trình biên dịch kiểm tra cả hai mệnh đề `ensures`. Các lượng từ trên miền rỗng được giải phóng ngay lập tức.

## 3. Chèn phần tử {#3-insertion}

Trường hợp khó. Ta cần chứng minh rằng việc chèn vào đúng vị trí sẽ bảo toàn tính sắp xếp.

```verum
@verify(formal)
public fn insert<T: Ord + Clone>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(&result),
          ensures result.len() == xs.len() + 1
{
    let mut out: List<T> = xs.clone();
    // partition_point trả về chỉ số i đầu tiên sao cho out[i] >= x.
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

**Điều bộ giải cần chứng minh**:

> ∀ i ∈ 0..out.len() - 1. out[i] ≤ out[i+1]

Backend SMT suy ra điều này từ:

1. `pos` thỏa mãn `∀ j < pos. xs[j] < x` và `∀ j ≥ pos. xs[j] ≥ x`
   (định nghĩa phản chiếu của `partition_point`).
2. `xs` ban đầu đã được sắp xếp (từ kiểu đầu vào).
3. Phân chia trường hợp theo `i`: trường hợp duy nhất cần xét kỹ là khi `i = pos - 1`
   hoặc `i = pos`, nơi phần tử mới nằm kề bên.

## 4. Xóa phần tử {#4-removal}

```verum
@verify(formal)
public fn remove_at<T: Ord + Clone>(xs: SortedList<T>, index: Int { 0 <= self && self < xs.len() })
    -> (SortedList<T>, T)
    where ensures is_sorted(&result.0),
          ensures result.0.len() == xs.len() - 1
{
    let mut out = xs.clone();
    let removed = out.remove(index);
    (out, removed)
}
```

Tiền điều kiện `0 <= index < xs.len()` bảo đảm việc truy cập chỉ số là an toàn; bộ giải chứng minh rằng việc xóa một phần tử bảo toàn tính sắp xếp (mọi cặp kề nhau còn lại vốn đã giữ nguyên thứ tự từ đầu vào).

## 5. Trộn hai danh sách {#5-merge}

```verum
@verify(formal)
public fn merge<T: Ord>(a: SortedList<T>, b: SortedList<T>) -> SortedList<T>
    where ensures is_sorted(&result),
          ensures result.len() == a.len() + b.len()
{
    let mut out = List.with_capacity(a.len() + b.len());
    let mut i = 0;
    let mut j = 0;

    while i < a.len() && j < b.len()
        invariant 0 <= i && i <= a.len()
        invariant 0 <= j && j <= b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in i..a.len(). out[k] <= a[m]
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases a.len() + b.len() - i - j
    {
        if a[i] <= b[j] {
            out.push(a[i]);
            i += 1;
        } else {
            out.push(b[j]);
            j += 1;
        }
    }
    while i < a.len()
        invariant 0 <= i && i <= a.len()
        invariant 0 <= j && j <= b.len()
        invariant i == a.len() || j == b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in i..a.len(). out[k] <= a[m]
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases a.len() - i
    {
        out.push(a[i]);
        i += 1;
    }
    while j < b.len()
        invariant i == a.len()
        invariant 0 <= j && j <= b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases b.len() - j
    {
        out.push(b[j]);
        j += 1;
    }
    out
}
```

Các bất biến vòng lặp mới là phần công việc cốt lõi. Mỗi vòng lặp mang theo
các dữ kiện quy nạp cần thiết để bảo toàn cả `is_sorted(&out)` lẫn `out.len() == i + j`:
1. Các chỉ số vòng lặp nằm trong cận hợp lệ (`0 <= i <= a.len()`, `0 <= j <= b.len()`),
   và một khi vòng lặp chính kết thúc thì ít nhất một đầu vào đã được duyệt hết (`i == a.len() || j == b.len()`).
2. Độ dài của đầu ra bằng tổng các chỉ số đã tiêu thụ (`out.len() == i + j`).
3. Đầu ra tính đến thời điểm hiện tại vẫn được sắp xếp.
4. Mọi phần tử trong đầu ra đều ≤ mọi phần tử chưa được tiêu thụ
   từ `a` (và từ `b` trong khi `b` có thể vẫn còn phần tử chưa duyệt).

Cả hai vòng lặp xử lý phần đuôi cũng phải bảo toàn các bất biến về độ dài và
cận trên — nếu thiếu chúng, bộ giải không thể giải trừ `result.len() == a.len() + b.len()`
hay chứng minh rằng mỗi phần tử đuôi được thêm vào luôn ≥ giá trị lớn nhất trước đó của `out`.

## 6. Kiểm thử {#6-tests}

`verum test` tự động phát hiện các hàm `@test` và `@property` cấp cao nhất
trong các tệp `.vr` dưới `tests/`. Hãy tạo `tests/sorted_list_test.vr`:

```verum
// tests/sorted_list_test.vr
mount cog.sorted_list.{SortedList, is_sorted, empty, insert, merge};

@test
fn insert_preserves_sort() {
    let xs: SortedList<Int> = empty();
    let xs = insert(xs, 3);
    let xs = insert(xs, 1);
    let xs = insert(xs, 2);
    assert(is_sorted(&xs));
    assert_eq(xs, [1, 2, 3]);
}

@test
fn merge_produces_sorted() {
    let a: SortedList<Int> = [1, 3, 5];
    let b: SortedList<Int> = [2, 4, 6];
    let c = merge(a, b);
    assert_eq(c, [1, 2, 3, 4, 5, 6]);
}

@property
fn insert_preserves_sort_forall(raw: List<Int>, x: Int) {
    let xs: SortedList<Int> = raw.sorted();
    let ys = insert(xs.clone(), x);
    assert(is_sorted(&ys));
    assert_eq(ys.len(), xs.len() + 1);
}
```

Lưu ý rằng `insert_preserves_sort_forall` sinh một `List<Int>` thông thường
rồi sắp xếp nó trước khi gọi `insert`. Trình chạy `@property` tự động dẫn xuất
các bộ sinh có cận cho các tinh chỉnh số học trên `Int` (như
`Int{ it >= 0 && it <= 100 }`), trong khi các vị từ cấu trúc trên tập hợp
như `is_sorted(self)` sẽ lùi về sinh dữ liệu không ràng buộc nếu đặt trực tiếp
trên tham số — việc khởi tạo một `SortedList<Int>` hợp lệ từ một `List<Int>`
được sinh ra bảo đảm mọi trường hợp lấy mẫu đều thỏa mãn tiền điều kiện và thu gọn sạch sẽ.

## 7. Chạy kiểm thử {#7-run}

Chạy kiểm chứng hình thức bằng `verum verify`, và thực thi các bài kiểm thử đơn vị cùng kiểm thử tính chất bằng `verum test`:

```bash
$ verum verify
Verification Report:
============================================================
  ✓ empty: Proved in 4.200ms
  ✓ singleton: Proved in 5.100ms
  ✓ insert: Proved in 42.800ms
  ✓ remove_at: Proved in 18.300ms
  ✓ merge: Proved in 115.600ms

Summary: 5 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations

$ verum test
running 3 tests (tier=aot, threads=2)
test sorted_list_test::insert_preserves_sort         ... ok
test sorted_list_test::merge_produces_sorted         ... ok
test sorted_list_test::insert_preserves_sort_forall  ... ok

test result: ok. 3 passed; 0 failed; 0 ignored; 3 total
```

Theo mặc định, `@property` chạy 256 trường hợp được sinh ra (có thể cấu hình qua `[test].proptest_cases` trong `verum.toml` hoặc `@property(runs = ...)`).

## Xử lý sự cố {#troubleshooting}

Nếu `merge` mất hơn 5 giây để kiểm chứng, hãy thử:

- Nâng cấp riêng cho `merge` lên `@verify(thorough)` — tùy chọn này cho các bộ điều hợp bộ giải hiện có chạy đua cùng tìm kiếm chứng minh dựa trên chiến thuật (tactic); lập luận lượng từ chuyên biệt của các bộ điều hợp thường nhanh hơn với các biểu thức `forall` lồng nhau.
- Tách các bất biến 4 và 5 thành những vị từ trợ giúp riêng biệt để đặt tên cho tính chất kề nhau.
- Giữ bộ nhớ đệm chứng minh qua các lần chạy (mặc định được bật) để quá trình biên dịch chậm ở lần đầu không lặp lại.

## Những gì bạn đã học {#what-you-learned}

- `SortedList<T>` như một kiểu tinh chỉnh của `List<T>`.
- Các vị từ phản chiếu — các hàm thuần túy (`pure`) trở thành định nghĩa trong SMT.
- Các hậu điều kiện `where ensures`.
- Bất biến vòng lặp: **mọi** bước quy nạp đều phải được nêu rõ ràng.
- `decreases` để chứng minh tính dừng.
- Bộ giải SMT chứng minh các bất biến; bạn là người viết chúng.

## Tiếp theo {#next}

- **[Chứng minh](/vi/docs/verification/proofs)** — khi SMT chưa đủ, hãy viết một hạng thức chứng minh (proof term).
- **[Định tuyến SMT](/vi/docs/verification/smt-routing)** — cách các bộ điều hợp bộ giải quyết định phân phối điều kiện kiểm chứng.
- **[Các mẫu kiểu tinh chỉnh](/vi/docs/cookbook/refinements)** — các cách viết chuẩn mực thường gặp.
