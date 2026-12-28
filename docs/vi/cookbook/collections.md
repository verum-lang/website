---
title: "Các tập hợp (Collections)"
description: "List, Map, Set, Deque, BinaryHeap, BTreeMap — thành ngữ và công thức cho mọi thao tác."
locale: "vi"
canonicalId: "cookbook/collections"
canonicalSha256: "c037fb2ff29cf7eb"
slug: "/vi/docs/cookbook/collections"
---

# Các tập hợp {#collections}

Các tập hợp chuẩn của Verum — `List`, `Map`, `Set`, `Deque`,
`BinaryHeap`, `BTreeMap`, `BTreeSet` — chia sẻ một quy ước đặt tên
trung thực về mặt ngữ nghĩa (semantic-honest) và nhất quán. Các tập hợp triển khai
`IntoIterator`, `Clone`, `Debug`, `Eq` và `Default`, đồng thời cung cấp các bộ lặp
`.iter()` / `.iter_mut()`.

Để xem bề mặt API chuẩn mực của từng kiểu, hãy tham khảo
[`stdlib/collections`](/vi/docs/stdlib/collections).

## Khởi tạo {#constructing}

```verum
// Rỗng
let xs: List<Int> = List.new();
let xs: List<Int> = [];

// Literal & hàm khởi tạo tường minh
let xs = [1, 2, 3, 4, 5];                    // list literal
let ys = [0; 10];                             // 10 bản sao của 0
let zs = List.from([1, 2, 3]);               // hàm khởi tạo tường minh từ mảng

// Từ bộ lặp
let fibs: List<Int> = (0..10).map(|n| fib(n)).collect();

// Hàm khởi tạo kèm dung lượng
let big: List<Int> = List.with_capacity(1024);

// Từ khoảng giá trị (range)
let r: List<Int> = (0..100).collect();
```

Tương tự cho `Map`, `Set`, v.v.:

```verum
let m = Map.new();
let m = Map.from([("a", 1), ("b", 2)]);
let m = Map.from([("a", 1), ("b", 2), ("c", 3)]);

let s = Set.new();
let s = Set.from([1, 2, 3]);

let d = Deque.new();
let d = Deque.from_list(&list);
```

## Truy cập {#access}

Các dạng lời gọi dưới đây là trích đoạn tham chiếu API, không phải chương trình độc lập.

```verum
xs[0]                                // panic nếu vượt biên (OOB)
xs.get(i)                            // -> Maybe<T>
xs.get_mut(i)                        // -> Maybe<&mut T>
xs.first() / xs.last()               // -> Maybe<T>

map[key]                             // panic nếu thiếu khóa
map.get(key)                         // -> Maybe<V>
map.get_mut(&key)                    // -> Maybe<&mut V>
map.contains_key(key) -> Bool

set.contains(value) -> Bool
```

Hãy ưu tiên `.get` thay cho `[]` khi chỉ số hoặc khóa có thể vắng mặt — `.get`
trả về `Maybe` và đoản mạch gọn gàng với `?`.

### Giá trị Map và truy cập khả biến {#map-values-and-mutable-access}

`get` nhận khóa theo giá trị. Kết quả `Maybe<V>` của nó không phải một khoản mượn
(borrow) vào vùng lưu trữ của map, mặc dù các tham chiếu bên trong `V` vẫn có thể
tạo bí danh tới những đối tượng khác. `get_mut` nhận một khóa được mượn và trả về
tham chiếu khả biến tới ô giá trị hiện có. Hãy giữ khoản mượn đó trong phạm vi vòng đời
của map và kết thúc nó trước khi chèn, xóa, làm sạch, thay đổi dung lượng hoặc tái cấu
trúc bảng. Cú pháp mượn không đảm bảo mọi tham chiếu bị mất hiệu lực đều được phát hiện.

Ví dụ hoàn chỉnh dưới đây đối chiếu giá trị vô hướng trả về bởi `get` với thao tác ghi
qua `get_mut`. Ví dụ chạy dưới trình thông dịch; native AOT và các thao tác Map khác có
[giới hạn hỗ trợ](/vi/docs/stdlib/collections#map-support) riêng.

```verum
mount core.collections.map.Map;
mount core.base.maybe.Maybe;

fn main() {
    let mut counts: Map<Text, Int> = Map.new();
    counts.insert("apple", 3);
    let before = counts.get("apple").unwrap();
    assert(counts.get("pear") is Maybe.None);
    assert(counts.get_mut(&"pear") is Maybe.None);

    match counts.get_mut(&"apple") {
        Maybe.Some(value) => { *value = *value + 1; },
        Maybe.None => panic("missing key"),
    }

    assert_eq(before, 3);
    assert_eq(counts.get("apple").unwrap(), 4);
    print("map-access: ok");
}
```

```text
map-access: ok
```

## Thay đổi dữ liệu {#mutation}

```verum
xs.push(value)
xs.pop() -> Maybe<T>
xs.insert(index, value)
xs.remove(index) -> T
xs.swap_remove(index) -> T          // O(1); làm thay đổi thứ tự

map.insert(key, value) -> Maybe<V>  // trả về giá trị cũ
map.remove(key) -> Maybe<V>

set.insert(value) -> Bool           // true nếu mới được chèn
set.remove(value) -> Bool           // true nếu đã có mặt trước đó
```

## API entry {#the-entry-api}

**API entry** là mẫu hình mà thư viện chuẩn khai báo cho thao tác
«chèn hoặc cập nhật»:

```verum
let mut counts: Map<Text, Int> = Map.new();
for word in words.iter() {
    *counts.entry(word.clone()).or_insert(0) += 1;
}
```

Chỉ cần một lần tra cứu thay vì chuỗi thao tác `.contains_key + .get + .insert`.

:::warning

**Giới hạn đã biết:** API entry của trình thông dịch hiện chưa hoàn thiện.
Nó có thể thất bại trên cả map đã có dữ liệu lẫn map rỗng. Trình thông dịch
duy trì một biểu diễn mục nhập `Map` riêng mà các phương thức mã nguồn như `entry`,
`get_key_value` và `remove_entry` chưa thể đọc một cách tin cậy. Các đoạn mã `entry`
ở đây mô tả API được khai báo; chúng chưa phải các công thức được hỗ trợ đầy đủ.
Xem [Hỗ trợ Map](/vi/docs/stdlib/collections#map-support) để biết ranh giới backend hiện tại.

Các thao tác tra cứu và cập nhật cơ bản được xử lý bởi đường dẫn thời gian chạy của trình
thông dịch; một phép tra cứu thành công không đồng nghĩa với việc API entry đã được xác thực.

Hãy dùng phép tra cứu tường minh theo sau bởi phép chèn:

```verum
mount core.collections.{Map, List};

fn main() {
    let words: List<Text> = List.from([ "a", "b", "a" ]);
    let mut counts: Map<Text, Int> = Map.new();
    for word in words.iter() {
        let n = counts.get_or(word.clone(), 0);
        counts.insert(word.clone(), n + 1);
    }
    print(f"a={counts.get_or(\"a\", 0)} b={counts.get_or(\"b\", 0)}");
}
```

```text
a=2 b=1
```

Cách này tốn thêm một lần tra cứu thứ hai nhưng tránh được API entry chưa hoàn thiện.

:::

```verum
// Or-insert, or-insert-with, or-default:
map.entry(key).or_insert(default_value);
map.entry(key).or_insert_with(|| compute_default());
map.entry(key).or_default();             // T: Default

// And-modify:
map.entry(key).and_modify(|v| *v += 1).or_insert(1);

// Khớp mẫu trên entry:
match map.entry(key) {
    MapEntry.Occupied(mut entry) => {
        *entry.get_mut() = new_value;
    }
    MapEntry.Vacant(entry) => {
        entry.insert(default);
    }
}
```

## Lặp {#iteration}

Mọi tập hợp đều hỗ trợ lặp:

```verum
for x in &xs { ... }                  // iter()  - &T
for x in &mut xs { ... }              // iter_mut() - &mut T
for x in xs { ... }                   // into_iter() - T sở hữu (tiêu thụ xs)

for (k, v) in map.iter() { ... }       // (&K, &V)
for (k, v) in map.iter_mut() { ... }   // (&K, &mut V)
for (k, v) in map { ... }             // (K, V) sở hữu (tiêu thụ map)
```

Đối với Map, `iter_mut` và `values_mut` trả về các giá trị được mượn, trong khi
`drain` xóa các mục và trả về các cặp `(K, V)` sở hữu. Hãy kết thúc bộ lặp và các khoản
mượn đang mở trước khi thay đổi cấu trúc bảng. Xem
[Hỗ trợ Map](/vi/docs/stdlib/collections#map-support) để biết giới hạn của bộ lặp.

### Chuỗi bộ tổ hợp {#combinator-stack}

```verum
let primes: List<Int> = (2..1000)
    .filter(|n| is_prime(*n))
    .take(100)
    .collect();

// Gom nhóm là phương thức trên `List`, không phải bộ chuyển đổi lặp: không
// có `into_group_map`. `group_by` trả về trực tiếp một `Map<K, List<T>>`,
// nên số lượng chính là `len()` trên mỗi nhóm.
let groups: Map<Int, List<Text>> = words.group_by(|w| w.len());
let by_len: Map<Int, Int> = groups
    .into_iter()
    .map(|(k, vs)| (k, vs.len()))
    .collect();
```

## Đếm {#counting}

```verum
let counts: Map<Text, Int> = words
    .iter()
    .fold(Map.new(), |mut acc, w| {
        *acc.entry(w.clone()).or_insert(0) += 1;
        acc
    });
```

Cách này dùng API entry, nên mang cùng giới hạn ở trình thông dịch như
[API entry](#the-entry-api) ở trên; hãy dùng `get_or` + `insert` bên trong `fold`.

Hoặc viết bằng biểu thức tạo tập hợp (comprehension):

```verum
let counts = {w: words.iter().filter(|x| *x == w).count()
              for w in set{x for x in &words}};
```

(Xem [language/comprehensions](/vi/docs/language/comprehensions).)

## Gom nhóm {#grouping}

```verum
// `List.group_by(&self, key_fn)` — nằm trên chính danh sách, và đã
// trả về map. Không tồn tại `into_group_map_by`.
let grouped: Map<Category, List<Item>> =
    items.group_by(|item| item.category.clone());
```

`core.collections` có hai hàm `group_by` tự do ngoài phương thức trên, và chúng
khác nhau ở kiểu trả về: hàm trong `map.vr` nhận một bộ lặp và trả về `Map<K, List<T>>`,
trong khi hàm trong `list.vr` nhận `&List` và trả về `List<(K, List<T>)>` — một danh sách
liên kết cặp (association list), không phải map. Hãy chọn theo kiểu trả về bạn cần.

Hoặc viết thủ công:

```verum
let mut groups: Map<Category, List<Item>> = Map.new();
for item in &items {
    groups.entry(item.category.clone())
          .or_insert_with(List.new)
          .push(item.clone());
}
```

Cùng giới hạn như [API entry](#the-entry-api). Hãy đọc nhóm bằng `get_or`, đẩy vào rồi `insert` lại.

## Sắp xếp {#sorting}

```verum
// List<T: Ord>
xs.sort();                            // ổn định, tại chỗ
xs.sort_unstable();                   // nhanh hơn, không ổn định
xs.sort_by(|a, b| a.cmp(b));          // bộ so sánh tùy chỉnh
xs.sort_by_key(|x| key(x));           // T → K

// Tạo một danh sách mới đã sắp xếp:
let ys = xs.sorted();                 // clone + sort

// BTreeMap/BTreeSet vốn đã có thứ tự — lặp theo thứ tự khóa.
for (k, v) in &btree_map { ... }
```

### Top-K {#top-k}

Để lấy K phần tử lớn nhất, `BinaryHeap` đạt O(n log k), thay vì O(n log n):

```verum
// `BinaryHeap` đã có sẵn `top_k` và `bottom_k`; đây là cấu trúc
// bên trong của chúng, được giữ lại vì cách viết cho thấy lớp bọc `Reverse`.
// Hãy dùng `heap.top_k(k)` trong mã thực tế.
fn top_k<T: Ord + Clone>(items: &List<T>, k: Int) -> List<T> {
    let mut heap: BinaryHeap<Reverse<T>> = BinaryHeap.with_capacity(k);
    for item in items.iter() {
        heap.push(Reverse.new(item.clone()));
        if heap.len() > k { heap.pop(); }
    }
    heap.into_sorted_list().into_iter().map(|r| r.into_inner()).collect()
}
```

`Reverse<T>` biến một max-heap thành min-heap. `BinaryHeap` (mặc định là max) + `Reverse`
là mẫu chuẩn để tìm top-K.

## Khử trùng lặp {#deduplication}

```verum
// Bảo toàn thứ tự xuất hiện đầu tiên:
let mut seen: Set<Int> = Set.new();
let mut deduped: List<Int> = List.new();
for x in &xs {
    if seen.insert(*x) {
        deduped.push(*x);
    }
}

// Các phần tử duy nhất không theo thứ tự (Set băm không giữ thứ tự):
let unique: Set<Int> = xs.iter().cloned().collect();

// Theo thứ tự đã sắp xếp:
xs.sort();
xs.dedup();                           // xóa các phần tử trùng liên tiếp

// Theo khóa:
xs.dedup_by_key(|x| x.id);
```

## Cửa sổ trượt và phân đoạn {#sliding-windows-and-chunks}

Trên `List<T>`, `windows` và `chunks` trả về một `List<List<T>>` tính tức thì
(yêu cầu `T: Clone`). Trên lát cắt (`&[T]`), chúng trả về các bộ lặp lười
`Windows<T>` và `Chunks<T>` cho ra `&[T]`:

```verum
let sums: List<Int> = xs.windows(3)   // List<List<Int>>
    .iter()
    .map(|w| w.iter().fold(0, |acc, x| acc + *x))
    .collect();

for chunk in xs.chunks(5).iter() {    // List<List<T>>
    process(chunk);
}
```

## Phép toán tập hợp {#set-operations}

```verum
let a: Set<Int> = Set.from([1, 2, 3]);
let b: Set<Int> = Set.from([2, 3, 4]);

// Cả bốn đều trả về trực tiếp một `Set<T>` — được dựng tức thì, không phải góc nhìn lười.
// Không có bộ lặp nào ở đây để gọi `.cloned().collect()`.
let union:        Set<Int> = a.union(&b);
let intersection: Set<Int> = a.intersection(&b);
let difference:   Set<Int> = a.difference(&b);
let symmetric:    Set<Int> = a.symmetric_difference(&b);

let is_subset   = a.is_subset(&b);
let is_superset = a.is_superset(&b);
let is_disjoint = a.is_disjoint(&b);
```

## Deque — đầu và cuối {#deque-front-and-back}

```verum
let mut d: Deque<Int> = Deque.new();
d.push_back(1);
d.push_back(2);
d.push_front(0);                      // [0, 1, 2]
d.pop_front();                        // Maybe.Some(0)
d.pop_back();                         // Maybe.Some(2)
d.rotate_left(3);                     // xoay vòng trái
d.rotate_right(3);                    // xoay vòng phải
```

## BTreeMap — ánh xạ có thứ tự {#btreemap-ordered-map}

```verum
let mut m: BTreeMap<Int, Text> = BTreeMap.new();
m.insert(3, "three");
m.insert(1, "one");
m.insert(2, "two");

for (k, v) in m.iter() { ... }        // 1 → one, 2 → two, 3 → three

// Lát cắt giới hạn qua phép lặp có thứ tự (BTreeMap.range kỳ vọng RangeBounds<K>,
// điều mà các kiểu Range tích hợp sẵn chưa triển khai):
for (k, v) in m.iter() {
    if *k >= 1 && *k < 3 { ... }      // 1 và 2
}
```

Dùng `BTreeMap` khi bạn cần **lặp có thứ tự** hoặc duyệt khóa đã sắp xếp
(`first_key_value`, `last_key_value`, `keys`, `values`).
`Map` (bảng băm) nhanh hơn cho việc tra cứu khóa đơn thuần nhưng không duy trì thứ tự.

## Dung lượng và cấp phát lại {#capacity-and-reallocation}

```verum
let mut xs: List<Int> = List.with_capacity(1000);
xs.reserve(500);                      // đảm bảo đủ chỗ cho thêm 500 phần tử
xs.shrink_to_fit();                   // thu gọn phần chưa dùng
xs.shrink_to(100);                    // thu gọn về tối thiểu 100

let cap = xs.capacity();
let n = xs.len();
```

Cấp phát trước giúp tránh chi phí băm lại / mở rộng lại khi bạn biết kích thước cuối cùng.

## Ghi chú về bố cục bộ nhớ {#memory-layout-notes}

Theo nguyên tắc [trung thực về mặt ngữ nghĩa](/vi/docs/foundations/semantic-honesty):

- `List<T>` có thể là một bộ đệm liên tiếp, bộ đệm vòng, hoặc cấu trúc rope —
  được lựa chọn bởi tối ưu hóa dựa trên hồ sơ chạy (PGO). Đừng phụ thuộc vào
  bố cục bộ nhớ cụ thể.
- `Map<K, V>` có thể là Swiss-table, B-tree, hoặc bảng băm hoàn hảo.
- `Set<T>` thực chất là `Map<T, ()>` ở tầng dưới.
- `Deque<T>` và `BinaryHeap<T>` gắn liền với cấu trúc triển khai ngay từ tên gọi.

Mệnh đề `with [...]` là phép thu hẹp **quyền năng** — nó giới hạn những gì một giá trị
được phép sử dụng (`Read`, `Write`, `Network`, `FileSystem`, hoặc một quyền năng bạn
tự đặt tên), chứ không quy định cách nó được bố trí trong bộ nhớ:

```verum
type ReadOnlyLog is List<Text> with [Read];
```

Không có tùy chỉnh nào trên các kiểu ngữ nghĩa cho một bố cục bộ nhớ **cụ thể**. Hãy dùng
[cấu trúc bộ đệm byte đóng gói](../language/types.md#byte-buffers-and-ffi)
cho FFI hướng byte: một kiểu như `[Byte; 64]` đứng một mình không đảm bảo bố cục lưu trữ
của một giá trị trả về bất kỳ. `@repr(C)` cố định thứ tự trường của một bản ghi cho FFI.
Phép [chuyển đổi trả về mảng sang danh sách](../language/types.md#returning-an-array-as-a-list)
được hỗ trợ sẽ cấp phát bộ nhớ danh sách và sao chép các phần tử; kết quả của nó không phải
lời hứa về một vùng byte thô liên tiếp.

## Cạm bẫy thường gặp {#pitfalls}

### `xs.remove(i)` có độ phức tạp O(n) {#xs-remove-i-is-o-n}

Dịch chuyển mọi phần tử đứng sau. Để xóa trong O(1) khi không cần giữ thứ tự,
hãy dùng `.swap_remove(i)`.

### `map[key]` gây panic khi thiếu khóa {#map-key-panics-on-missing}

Hãy dùng `.get(key)` cùng `match`/`?` thay cho `map[key]` trong mã vận hành thực tế.

### Mất hiệu lực bộ lặp {#iterator-invalidation}

Thay đổi `List`/`Map` làm mất hiệu lực các khoản mượn vào nó:

```verum
let first = &xs[0];                   // &T
xs.push(value);                       // LỖI BIÊN DỊCH: &xs đang hoạt động
```

Hãy đưa khoản mượn ra khỏi phạm vi, hoặc tái cấu trúc lại.

### Không `clone()` tập hợp chỉ để đọc {#don-t-clone-a-collection-to-read}

```verum
// Sai — sao chép toàn bộ tập hợp:
for x in xs.clone() { ... }

// Đúng:
for x in &xs { ... }
```

## Xem thêm {#see-also}

- **[`stdlib/collections`](/vi/docs/stdlib/collections)** — tài liệu tham chiếu
  API chuẩn mực.
- **[`stdlib/base`](/vi/docs/stdlib/base)** — `Iterator`, các bộ chuyển đổi.
- **[language/types](/vi/docs/language/types)** — các kiểu tập hợp trong
  văn phạm kiểu.
- **[Comprehensions](/vi/docs/language/comprehensions)** — biểu thức tạo
  list/map/set.
- **[Generics](/vi/docs/language/generics)** — tham số hóa trên
  kiểu phần tử của tập hợp.
