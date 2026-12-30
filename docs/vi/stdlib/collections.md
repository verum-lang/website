---
sidebar_position: 2
title: "Bộ sưu tập"
description: "List, Map, Set, Deque, BinaryHeap, BTreeMap, BTreeSet — mọi bộ sưu tập trung thực về ngữ nghĩa."
status: partial
status_detail: "Các bộ kiểm thử tuân thủ trên trình thông dịch bao phủ toàn bộ 21 mô-đun con của core.collections: LruCache (complete) và List, Map, Set, Multiset, Deque, BinaryHeap, BTree, Slice, TtlCache, BloomFilter, HyperLogLog, CountMinSketch, Reservoir, ConsistentHash, AdjacencyList, AliasSampler, Toposort, ByteTrie, UnionFind, cùng Graph (partial); tính tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/collections"
canonicalSha256: "8312d0800c73a7ba"
slug: "/vi/docs/stdlib/collections"
---

# `core.collections` — Danh sách, Ánh xạ, Tập hợp, Hàng đợi hai đầu {#core-collections-lists-maps-sets-deques}

Cấu trúc dữ liệu trung thực về ngữ nghĩa trải rộng trên hai vòng phụ thuộc trong `core/rings.toml`:
`collections.{list, map, set, slice}` nằm ở **Vòng 0 (`primitive`)** (trong đó `List`, `Map`, và `Set` được tự động tái xuất bởi `core.prelude`), còn mô-đun tổng `core.collections` và mọi cấu trúc còn lại (hàng đợi hai đầu, multiset, heap, B-tree, bộ nhớ đệm, phác thảo xác suất, trie, đồ thị, rừng tập hợp rời rạc, và lấy mẫu có trọng số) nằm ở **Vòng 2 (`data`)**.

### Chọn vùng chứa dữ liệu {#choosing-a-container}

| Vùng chứa | Thứ tự | Tra cứu | Chèn / Đẩy | Phù hợp nhất cho |
|---|---|---|---|---|
| `List<T>` | Theo thứ tự chèn / chỉ số | `O(1)` theo chỉ số | `O(1)` khấu hao khi đẩy | Chuỗi động mặc định (`core.prelude`) |
| `Deque<T>` | Theo thứ tự chèn / vòng | `O(1)` theo chỉ số | `O(1)` ở cả hai đầu | Hàng đợi FIFO, cửa sổ trượt, danh sách việc |
| `Map<K, V>` | Không thứ tự (băm) | `O(1)` trung bình | `O(1)` trung bình | Tra cứu khóa-giá trị nhanh (`core.prelude`) |
| `BTreeMap<K, V>` | Sắp xếp theo `K: Ord` | `O(log n)` | `O(log n)` | Quét khoảng, duyệt có thứ tự tất định |
| `Set<T>` | Không thứ tự (băm) | `O(1)` trung bình | `O(1)` trung bình | Khử trùng lặp và kiểm tra thành viên (`core.prelude`) |
| `BTreeSet<T>` | Sắp xếp theo `T: Ord` | `O(log n)` | `O(log n)` | Tập hợp duy nhất có thứ tự và truy vấn min/max |
| `BinaryHeap<T>` | Max-heap (`Reverse<T>` cho min) | `O(1)` xem đỉnh | `O(log n)` | Hàng đợi ưu tiên, bộ lập lịch, Dijkstra |
| `LruCache<K, V>` | Thứ tự gần đây nhất | `O(1)` | `O(1)` có đẩy ra | Bộ nhớ đệm giới hạn dung lượng cố định |

## Bắt đầu nhanh {#quick-start}

```verum
mount core.collections.{Deque, BinaryHeap};

fn main() {
    // List, Map, và Set khả dụng qua core.prelude; hãy mount tường minh các cấu trúc khác.
    let mut scores: Map<Text, Int> = Map.new();
    scores.insert("alice".clone(), 95);
    assert_eq(scores.get(&"alice".clone()), Maybe.Some(95));

    let mut queue: Deque<Int> = Deque.new();
    queue.push_back(10);
    queue.push_back(20);
    assert_eq(queue.pop_front(), Maybe.Some(10));

    let mut heap: BinaryHeap<Int> = BinaryHeap.from_list([3, 9, 1]);
    assert_eq(heap.pop(), Maybe.Some(9));
}
```

### Bảng tra cứu mount — tái xuất ở gốc so với mount từ mô-đun con {#mount-cheat-sheet-root-re-exports-vs-submodule-mounts}

`core/collections/mod.vr` tái xuất các vật chứa cốt lõi cùng một số phác thảo tại gốc `core.collections`, trong khi các cấu trúc chuyên biệt phải được mount từ mô-đun con định nghĩa chúng:

| Bề mặt nhập khẩu | Các mục khả dụng |
|---|---|
| `core.prelude` *(tự động)* | `List`, `Map`, `Set` |
| `mount core.collections.prelude.*;` | `List`, `list`, `Map`, `map`, `Set`, `set`, `Deque`, `deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet` |
| `mount core.collections.{...};` *(tái xuất ở gốc)* | `List` (+ trình duyệt, `Drain`, `list`), `SliceIter`/`SliceIterMut`/`SliceEnumerate`/`Chunks`/`ChunksExact`/`Windows`, `Map` (+ `MapEntry`, `OccupiedEntry`, `VacantEntry`, trình duyệt, `map`), `Set` (+ trình duyệt, `set`), `Multiset` (+ trình duyệt), `Deque` (+ trình duyệt, `deque`), `BinaryHeap`, `MinHeap`, `Reverse`, `heap`, `min_heap`, `list_heap_sort`, `BTreeMap`, `BTreeSet` (+ các mục nhập, trình duyệt, `RangeBounds`), `TtlCache`/`TtlCacheConfig`/`TtlCacheStats`, `BloomFilter`/`BloomConfig`, `ConsistentHashRing`/`DEFAULT_VIRTUAL_NODES`, `HyperLogLog`/`HllError`/`MIN_PRECISION`/`MAX_PRECISION`/`DEFAULT_PRECISION`, `CountMinSketch`/`CountMinError`, hằng số `DEFAULT_CAPACITY` (`4`), `GROWTH_FACTOR` (`2`) |
| **Bắt buộc mount mô-đun con** *(không tái xuất ở gốc)* | `core.collections.lru.LruCache`, `core.collections.reservoir.Reservoir`, `core.collections.trie.Trie`, `core.collections.graph.{Edge, UEdge}`, `core.collections.adjacency_list.AdjacencyList`, `core.collections.toposort.{TopoGraph, TopoError}`, `core.collections.union_find.{UnionFindInt, UnionFind}`, `core.collections.alias_sampler.{AliasSampler, AliasError}` |

## Trạng thái mô-đun {#module-status}

Mỗi mô-đun `core.collections.*` mang một trạng thái tuân thủ tường minh
để bạn biết phạm vi kiểm thử của từng mô-đun trong bộ kiểm thử tuân thủ.
Trạng thái là bảng chân trị trên bề mặt API của mô-đun được kiểm thử bởi
`core-tests/collections/<module>/` dưới cả `verum test --interp`
(trình thông dịch VBC Tầng 0) và `verum test --aot` (trình biên dịch AOT LLVM Tầng 1).

:::note{title="Phạm vi hỗ trợ của backend"}

Trạng thái mô-đun ghi nhận phạm vi kiểm thử tuân thủ, không phải là bảo đảm
rằng mọi phép toán trên bộ sưu tập đều cho kết quả giống nhau giữa trình thông dịch
và thực thi gốc. Các cuộc kiểm toán theo từng mô-đun bao phủ những tập con khác nhau;
hãy tham khảo các giới hạn riêng theo từng API và backend khi chọn chế độ thực thi.

**Giới hạn đã biết:** việc cấp phát `List<Byte>` gốc
có thể trả về một handle không hợp lệ trên nhánh thu hẹp rồi tăng trưởng lại. Không nên dựa
vào việc thay đổi kích thước danh sách byte gốc trong môi trường sản xuất cho đến khi nhánh đó được xác minh.
Các kiểm tra thu hẹp, đẩy phần tử, đặt trước dung lượng và bảo toàn giá trị cho
`List<Byte>` và `List<Int>` rỗng lẫn không rỗng đều đạt dưới trình thông dịch. Những kết quả này
áp dụng cho các phép toán đó, không phải cho mọi phương thức của `List` hay các bộ sưu tập khác.

:::

| Trạng thái | Ý nghĩa |
|---|---|
| **complete** | Bao gồm mọi yêu cầu của **stable**, cộng thêm ngưỡng bao phủ mà danh mục tuân thủ đặt ra cho mức cao nhất: các định luật đại số được ghim bằng kiểm thử thuộc tính, tích hợp liên thư viện chuẩn đã được xác minh, và các phát hiện từ kiểm toán mô-đun đã được xử lý hoặc chuyển tuyến. Mức hoàn chỉnh cũng đòi hỏi kiểm tra đầu-cuối trên cả trình thông dịch và backend AOT gốc; chỉ riêng **stable** không hàm ý điều này. |
| **stable** | Bộ kiểm thử được bao phủ đạt yêu cầu dưới trình thông dịch. Phạm vi hỗ trợ gốc phải được nêu riêng; trạng thái này không thiết lập sự tương đương giữa các backend. Xem [quy ước trạng thái dùng chung](./status-convention.md#status-keywords). |
| **partial** | Chỉ một tập con của API có độ bao phủ tuân thủ. Hãy tham khảo các giới hạn theo từng backend trước khi sử dụng; chỉ một bài kiểm thử đạt hoặc không bị bỏ qua không phải là bảo đảm an toàn cho môi trường sản xuất. |
| **regression-only** | Mô-đun bị chặn bởi các lỗi ở thư viện chuẩn tuyến trên hoặc cấp độ ngôn ngữ. Các kiểm thử API công khai vẫn bị vô hiệu hóa; chỉ các kiểm thử hồi quy được gắn `@ignore` mới ghim lại dạng lỗi. Không dùng trong môi trường sản xuất. |
| **undocumented** | Tài liệu trong tham chiếu này là nguồn chính thức, và mô-đun chưa được đưa qua bộ kiểm thử tuân thủ `core-tests/`. Trang hiện tại là ảnh chụp theo nỗ lực tốt nhất của mã nguồn; nó có thể lệch khỏi hành vi lúc chạy. |
| **unverified** | Bộ kiểm thử tuân thủ chưa được chạy trên mô-đun này, nên không có mục nào trên hàng của nó là kết quả đo đạc. Khác với **undocumented**: mô-đun CÓ được nối vào `core-tests/`, nhưng chưa có kết quả nào được ghi nhận kể từ khi kiểm tra tính sống bắt đầu yêu cầu kết quả đó. |

| Mô-đun | Trạng thái | Bộ kiểm thử tuân thủ |
|---|---|---|
| `list.vr` | **partial** | [core-tests/collections/list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/list) — các kiểm tra thu hẹp/tăng trưởng lại và đặt trước dung lượng dưới trình thông dịch bảo toàn giá trị Byte và Int. Việc cấp phát danh sách byte gốc vẫn chưa an toàn trên nhánh đó; xem giới hạn backend ở trên. Độ bao phủ của các phương thức khác vẫn ở mức một phần. |
| `map.vr`            | **partial** | [core-tests/collections/map](https://github.com/verum-lang/verum/tree/main/core-tests/collections/map) — độ bao phủ dưới trình thông dịch bao gồm tra cứu, chèn, xóa và đột biến thông qua `get_mut`. Các phép toán entry, hàm hỗ trợ trình duyệt và sao chép ánh xạ vẫn chưa hoàn chỉnh. Xem [Hỗ trợ Map](#map-support). Kết quả trình thông dịch không thiết lập phạm vi hỗ trợ gốc. |
| `set.vr`            | **partial** | [core-tests/collections/set](https://github.com/verum-lang/verum/tree/main/core-tests/collections/set) — bao phủ kiểm thử đơn vị, thuộc tính, tích hợp và hồi quy được ghim. `Set.insert` trả về `Bool`; `Set.union` và `Set.intersection` tự động giải tham chiếu các phần tử cần tìm dạng tham chiếu CBGR. |
| `multiset.vr` | **partial** | [core-tests/collections/multiset](https://github.com/verum-lang/verum/tree/main/core-tests/collections/multiset) — hàm tạo, truy vấn mượn, đại số đếm và giữ lại bị gián đoạn đều đạt dưới trình thông dịch. Việc chèn trùng lặp ở mã gốc với khóa affine có thể báo sai số lượng. [Multiset](#multiset-hash-bag-with-multiplicities). |
| `deque.vr`          | **partial** | [core-tests/collections/deque](https://github.com/verum-lang/verum/tree/main/core-tests/collections/deque) — độ bao phủ dưới trình thông dịch gồm `get`, `get_mut` qua ranh giới vòng đệm, `contains`, `clear` + nạp lại, `with_capacity`, các trường hợp biên phần tử đơn, `push_front` lặp lại, rút cạn rồi nạp lại, và đẩy/lấy xen kẽ. |
| `heap.vr`           | **partial** | [core-tests/collections/heap](https://github.com/verum-lang/verum/tree/main/core-tests/collections/heap) — khởi tạo, `push_pop` và `replace` ở mọi biến thể, `try_push`, phần tử đơn, chèn theo cả hai thứ tự, phần tử trùng lặp, chuyển đổi danh sách, `clear`, và rút hàng loạt đều được bao phủ bằng các bộ truy cập chỉ mục an toàn. |
| `btree.vr` | **partial** | [core-tests/collections/btree](https://github.com/verum-lang/verum/tree/main/core-tests/collections/btree) — trình thông dịch thực thi việc chèn, tra cứu khả biến, xóa, tách nút gốc, gộp nút và sắp xếp các khóa do người dùng định nghĩa trên các bộ kiểm thử đơn vị, thuộc tính, tích hợp và hồi quy. |
| `slice.vr` | **partial** | [core-tests/collections/slice](https://github.com/verum-lang/verum/tree/main/core-tests/collections/slice) — truy cập mượn, tìm kiếm theo khóa, sắp xếp ổn định các phần tử affine, các khối liên tiếp và kết quả đầu tiên của trình duyệt cửa sổ và tách được bao phủ dưới trình thông dịch. [Tiện ích lát cắt](#slice-utilities-slice-vr) |
| `lru.vr` | **complete** | [core-tests/collections/lru](https://github.com/verum-lang/verum/tree/main/core-tests/collections/lru) — các bộ kiểm thử đơn vị, thuộc tính, tích hợp và hồi quy đạt dưới `--interp`, bao phủ giới hạn dung lượng, cập nhật độ mới gần đây, đẩy ra, xung đột, thống kê và giá trị thay thế có sở hữu. [Bộ nhớ đệm](#caches) |
| `ttl_cache.vr` | **partial** | [core-tests/collections/ttl_cache](https://github.com/verum-lang/verum/tree/main/core-tests/collections/ttl_cache) — mượn giá trị còn sống, hết hạn theo mốc thời gian, dọn sạch và đẩy ra theo dung lượng vượt qua dưới trình thông dịch trên các bộ kiểm thử đơn vị, thuộc tính, tích hợp và hồi quy. [Bộ nhớ đệm](#caches) |
| `bloom.vr`          | **partial** | [core-tests/collections/bloom](https://github.com/verum-lang/verum/tree/main/core-tests/collections/bloom) — hàm tạo, kiểm tra thành viên, bộ đếm, đặt lại, `BloomFilter.try_new` và các biến thể lỗi đều được bao phủ. |
| `hyperloglog.vr`    | **partial** | [core-tests/collections/hyperloglog](https://github.com/verum-lang/verum/tree/main/core-tests/collections/hyperloglog) — các hàm tạo, hằng số độ chính xác, biến thể lỗi và trường hợp lệch độ chính xác của `merge` đều được bao phủ. |
| `count_min.vr`      | **partial** | [core-tests/collections/count_min](https://github.com/verum-lang/verum/tree/main/core-tests/collections/count_min) — khởi tạo và đại số lỗi được bao phủ. |
| `reservoir.vr` | **partial** | [core-tests/collections/reservoir](https://github.com/verum-lang/verum/tree/main/core-tests/collections/reservoir) — [Reservoir](#reservoir) bao phủ việc lấp đầy, thay thế đều, quyền sở hữu, đặt lại và giới hạn bộ đếm luồng dưới trình thông dịch. |
| `consistent_hash.vr`| **partial** | [core-tests/collections/consistent_hash](https://github.com/verum-lang/verum/tree/main/core-tests/collections/consistent_hash) — bề mặt vòng rỗng (`new`, `with_virtual_nodes`, `node_count`, `position_count`, `node_for_key`, `nodes_for_key`, `DEFAULT_VIRTUAL_NODES`) được bao phủ; tích hợp `add_node` chưa được bao phủ trong bộ kiểm thử tuân thủ. |
| `adjacency_list.vr` | **partial** | [core-tests/collections/adjacency_list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/adjacency_list) — đỉnh cô lập, cạnh song song, khuyên tự thân và danh sách cạnh mượn được bao phủ dưới trình thông dịch. [Bộ sưu tập đồ thị](#graph-collections) |
| `graph.vr` | **partial** | [core-tests/collections/graph](https://github.com/verum-lang/verum/tree/main/core-tests/collections/graph) — khởi tạo cạnh có hướng `Edge<V, L>`, truy cập trường, `Clone` và bí danh không nhãn `UEdge<V>` được bao phủ dưới trình thông dịch. |
| `alias_sampler.vr`  | **partial** | [core-tests/collections/alias_sampler](https://github.com/verum-lang/verum/tree/main/core-tests/collections/alias_sampler) — các bộ kiểm thử đơn vị, thuộc tính, tích hợp và hồi quy vượt qua dưới trình thông dịch, bao phủ các biến thể `AliasError` và siêu dữ liệu bộ lấy mẫu. |
| `toposort.vr` | **partial** | [core-tests/collections/toposort](https://github.com/verum-lang/verum/tree/main/core-tests/collections/toposort) — [Bộ sưu tập đồ thị](#graph-collections) mô tả thứ tự phụ thuộc, xung đột, cạnh trùng lặp, chu trình và duyệt tiêu thụ được bao phủ dưới trình thông dịch. |
| `trie.vr` | **partial** | [core-tests/collections/trie](https://github.com/verum-lang/verum/tree/main/core-tests/collections/trie) — tra cứu chính xác, liệt kê tiền tố, khóa rỗng và quyền sở hữu giá trị affine được bao phủ dưới trình thông dịch. [Trie byte](#byte-trie) |
| `union_find.vr` | **partial** | [core-tests/collections/union_find](https://github.com/verum-lang/verum/tree/main/core-tests/collections/union_find) — rừng tập hợp rời rạc dày đặc (`UnionFindInt`) và tổng quát (`UnionFind<T>`) với nén đường đi và xử lý xung đột được bao phủ dưới trình thông dịch. [Tập hợp rời rạc](#unionfindint-and-unionfind-disjoint-set-union) |

### Trie byte {#byte-trie}

`Trie<V>` chấp nhận các lát cắt byte tùy ý, kể cả khóa rỗng. `insert`
trả về giá trị trước đó cho một khớp chính xác. `remove` chuyển giao giá trị đó
cho bên gọi và vẫn giữ khả năng truy cập tới các khóa dài hơn. Cả hai phép toán
đều chấp nhận các giá trị không cài đặt `Clone`. `contains` chỉ kiểm tra khóa chính xác.

`get`, `longest_prefix` và `entries_with_prefix` trả về bản sao có sở hữu và
yêu cầu `V: Clone`. Tra cứu tiền tố dài nhất có thể trả về khóa rỗng làm giá trị
dự phòng. Phép liệt kê tiền tố trả về các khóa đầy đủ theo thứ tự không xác định và
duyệt các nhánh sâu theo cách lặp.

Trên macOS arm64, việc chèn, liệt kê và xóa một khóa 2048 byte được lưu bởi danh sách
hoạt động trong mã gốc. Một phép tra cứu tiền tố dài nhất sau khi điền nhiều khóa liên quan
có thể gây lỗi bộ nhớ. Trình biên dịch gốc cũng có thể từ chối khóa dạng mảng cố định
khi chuyển đổi chúng sang lát cắt byte.

### Bộ sưu tập đồ thị {#graph-collections}

#### Từ vựng cạnh (`core.collections.graph`) {#edge-vocabulary-core-collections-graph}

`core.collections.graph` định nghĩa các kiểu cạnh có hướng dùng chung cho cả `core.collections.adjacency_list` và `core.math.graph`. Hãy mount trực tiếp qua `mount core.collections.graph.{Edge, UEdge};` (không tái xuất tại `core.collections`).

```verum
public type Edge<V, L> is {
    public src: V,
    public tgt: V,
    public label: L,
};

public type UEdge<V> is Edge<V, ()>;  // cạnh có hướng không nhãn
```

`Edge<V, L>` cài đặt `Clone` khi `V: Clone` và `L: Clone`.

#### `AdjacencyList<V, L>` và `TopoGraph<N>` {#adjacencylist-and-topograph}

`AdjacencyList<V, L>` bảo toàn thứ tự chèn đỉnh. `add_edge` đăng ký
cả hai đầu mút, giữ nguyên các cạnh song song theo thứ tự chèn và di chuyển
nhãn vào trong cạnh. Với một đỉnh cô lập, `out_edges_ref(&v)` trả về
`Some` kèm một danh sách rỗng. Một đỉnh không tồn tại cho ra `None`. Các danh sách cạnh
vẫn ở trạng thái mượn từ đồ thị.

`TopoGraph<N>` lưu mỗi nút phân biệt đúng một lần. Các nút cài đặt `Hash + Eq`.
Khi giá trị băm trùng nhau, đồ thị so sánh các khóa để kiểm tra bằng nhau. Các cạnh lặp lại
chỉ tính là một điều kiện tiên quyết. Mỗi đợt nút sẵn sàng tuân theo thứ tự chèn đỉnh.
Một chu trình trả về `TopoError.Cycle` với các nhãn như `"node 0"` ứng với
vị trí chèn đánh số từ 0 của các nút chưa giải quyết được, bao gồm cả các nút
có điều kiện tiên quyết phụ thuộc vào một chu trình.

`toposort()` trả về bản sao có sở hữu và yêu cầu `N: Clone`.
`append_sorted(&mut output)` tiêu thụ đồ thị và di chuyển các giá trị gốc
vào sau phần tiền tố đầu ra hiện có. Một chu trình sẽ giữ nguyên toàn bộ đầu ra không đổi.

Trên macOS, một chương trình gốc kiểm tra nhãn cạnh song song và một chương trình khác
sắp xếp các khóa bản ghi có giá trị băm bằng nhau có thể trả về kết quả khác với
trình thông dịch.

### Cấu trúc dữ liệu cốt lõi {#core-data-structures}

| Tệp | Nội dung bên trong |
|---|---|
| `list.vr` | `List<T>` + bộ thích ứng (`ListIter`, `ListIterMut`, `IntoList`, `Drain`, `list`) |
| `map.vr` | `Map<K,V>` + `MapEntry<K,V>`, `OccupiedEntry`, `VacantEntry`, `MapIter`, `MapIterMut`, `MapIntoIter`, `MapKeys`, `MapValues`, `MapValuesMut`, `MapDrain` |
| `set.vr` | `Set<T>` + `SetIter`, `SetDrain` |
| `multiset.vr` | `Multiset<T>` (túi băm với bội số dương nghiêm ngặt) + `MultisetIter`, `MultisetDistinctIter` |
| `deque.vr` | `Deque<T>` + `DequeIter`, `DequeDrain` |
| `heap.vr` | `BinaryHeap<T>`, `MinHeap<T>`, `HeapDrainSorted`, `Reverse<T>` |
| `btree.vr` | `BTreeMap<K,V>`, `BTreeSet<T>`, `BTreeEntry`, các trình duyệt khoảng |
| `slice.vr` | tiện ích lát cắt — `SliceIter`, `SliceIterMut`, `Chunks`, `ChunksExact`, `Windows` |
| `graph.vr` | từ vựng cạnh đồ thị — `Edge<V, L>`, `UEdge<V>` |

### Bộ nhớ đệm + phác thảo xác suất {#caches-probabilistic-sketches}

| Tệp | Nội dung bên trong |
|---|---|
| `lru.vr` | `LruCache<K,V>` — LRU thuần giới hạn theo dung lượng |
| `ttl_cache.vr` | `TtlCache<K,V>` — LRU + TTL theo từng mục |
| `bloom.vr` | `BloomFilter` — tập xác suất cho câu hỏi "X có mặt không?" |
| `hyperloglog.vr` | `HyperLogLog` — lực lượng cho câu hỏi "có bao nhiêu phần tử phân biệt?" |
| `count_min.vr` | `CountMinSketch` — tần suất cho câu hỏi "X xuất hiện bao nhiêu lần?" |
| `reservoir.vr` | `Reservoir<T>` — lấy mẫu luồng đồng đều theo Thuật toán R |
| `consistent_hash.vr` | `ConsistentHashRing` — phân phối tương thích Ketama |
| `alias_sampler.vr` | `AliasSampler`, `AliasError` — phương pháp bí danh Walker cho lấy mẫu có trọng số O(1) |

Mỗi bộ sưu tập khai báo các giao thức khả dụng cho các kiểu phần tử của nó.
Ví dụ, `List<T>` cài đặt `IntoIterator`, và `list.iter()` trả về
một `ListIter<T>` cài đặt cả `Iterator` lẫn `IntoIterator`. Mọi
iterator bộ sưu tập trong `core.collections` — bao gồm `DequeIter<T>`,
`DequeIntoIter<T>`, `MapIter<K, V>`, `MapIntoIter<K, V>`, `BTreeMapValuesMut<K, V>`,
`MultisetIter<T>`, và `MultisetDistinctIter<T>` — đều cài đặt `IntoIterator`,
nên bất kỳ iterator nào được trả về bởi `.iter()`, `.into_iter()`, hay `.values_mut()`
đều hoạt động trực tiếp trong các vòng lặp `for`. Một `Set<T>` yêu cầu
`T: Hash + Eq` để duyệt. Các mục về từng bộ sưu tập nêu rõ ràng buộc cho
sao chép (`Clone`), so sánh và băm. Các bộ sưu tập bằng nhau phải tạo ra cùng một
giá trị băm ngay cả khi thứ tự chèn của chúng khác nhau, nếu phép bằng của chúng bỏ qua
thứ tự chèn.

---

## `List<T>` — mảng động {#list-dynamic-array}

### Lưu trữ sở hữu và phần tử mượn {#owned-storage-and-borrowed-elements}

`List<T>`, `Map<K, V>`, `Set<T>` và `Deque<T>` sở hữu vùng lưu trữ nền của chúng.
Bản thân con trỏ cấp phát của chúng không tự làm cho kết quả có sở hữu
mượn biến cục bộ của bên gọi. Trình biên dịch phân biệt vùng lưu trữ đó
với các tham chiếu được mang bởi chính kiểu phần tử, khóa hoặc giá trị thực tế:
trả về `List<Int>` khác với trả về `List<&Int>` mà các phần tử của nó
vẫn mượn những giá trị khác. Các bản ghi lồng nhau và bí danh kiểu bảo toàn sự
phân biệt này.

Việc sở hữu vùng cấp phát không kéo dài thời gian sống của một góc nhìn vào trong nó.
Một hàm gọi lại trả về tham chiếu vào trong bộ sưu tập phải giữ nguyên
thời gian sống của bộ sưu tập, và một bộ sưu tập chứa các tham chiếu không thể sống lâu hơn
các đối tượng được tham chiếu của nó. Các quy tắc tương tự áp dụng khi khai báo đến từ một cog
đã biên dịch. Một kiểu do người dùng định nghĩa có cùng tên ngắn không kế thừa hợp đồng lưu trữ
của bộ sưu tập chuẩn.

### Phép toán {#operations}

Đẩy vào hoặc lấy ra ở cuối tốn thời gian khấu hao O(1). Truy cập theo chỉ mục tốn
O(1). Chèn vào giữa tốn O(n) vì các phần tử phía sau phải dịch chuyển.

| Phép toán | Yêu cầu phần tử | Kết quả |
| --- | --- | --- |
| `items.join(separator)` | `T: Display` | Định dạng từng phần tử và chèn dấu phân cách giữa các phần tử liền kề. Danh sách rỗng tạo ra văn bản rỗng. |
| `items.sum()` | `T: Add<Output = T> + Zero + Clone` | Cộng các phần tử đã sao chép từ trái sang phải, bắt đầu với `T.zero()`. |
| `items.product()` | `T: Mul<Output = T> + One + Clone` | Nhân các phần tử đã sao chép từ trái sang phải, bắt đầu với `T.one()`. |
| `rows.flatten()` | `List<List<T>>` với `T: Clone` | Trả về một `List<T>` mới chứa các phần tử đã sao chép của từng hàng theo đúng thứ tự. Các hàng rỗng không đóng góp phần tử nào. |

### Khởi tạo {#construction}

| Phép toán | Kết quả |
| --- | --- |
| `List.new()` | Một danh sách rỗng. Chú thích `List<T>` bao quanh có thể cung cấp kiểu phần tử. |
| `List.with_capacity(n)` | Một danh sách rỗng có chỗ cho số phần tử yêu cầu. Lỗi cấp phát sẽ gây panic. |
| `List<T>.try_with_capacity(n)` | Một `Result<List<T>, AllocError>`. Dung lượng âm trả về `AllocError.CapacityOverflow`. |
| `List.from(array)` | Chuyển các phần tử của một mảng có sở hữu vào một danh sách theo thứ tự nguồn. |
| `List.from_slice(slice)` | Sao chép (`clone`) các phần tử của một lát cắt mượn vào một danh sách. |

Một mảng chứa các giá trị affine sẽ bị tiêu thụ bởi `List.from`. Dùng
`List.from_slice(&values[..])` để sao chép các phần tử và giữ lại mảng gốc.
Một danh sách cũng có thể mang các tham chiếu độc quyền độc lập tới các giá trị gốc của chúng.

```verum
fn update(first: &mut Int, second: &mut Int) {
    let loans: List<&mut Int> = List.from([first, second]);
    let mut increment: Int = 5;
    for target in loans {
        *target += increment;
        increment += 3;
    }
}
```

Một lần đặt trước thành công giữ nguyên độ dài không đổi. Nếu danh sách lưu trữ
các tham chiếu, việc tăng kích thước bộ đệm sẽ bảo toàn các đối tượng được tham chiếu của chúng.
Lượt mượn của một khe phần tử phải kết thúc trước một phép toán có thể dời chỗ bộ đệm.
Hàm tạo chuyên biệt có thể xuất hiện trực tiếp trong biểu thức `match`,
kể cả khi kiểu phần tử là một tham chiếu.

`[1, 2, 3]` tạo một mảng hằng. `[0; 10]` lặp lại phần tử của nó mười lần.
Việc khởi tạo từ mảng hằng sử dụng khai báo bộ sưu tập chuẩn tắc và
phép khởi tạo được hỗ trợ của nó. Chỉ riêng một kiểu người dùng tên `List`, các đối số
kiểu tổng quát, hoặc một dấu hiệu `ArrayCoercible` không tự cấp phép toán đó.

Một hàm hoặc closure trả về `List<T>` có thể sao chép một mảng số đóng gói
được tạo trực tiếp thành một danh sách mới hỗ trợ tăng trưởng. Phép chuyển đổi này
có [các giới hạn ranh giới trả về cụ thể](../language/types.md#returning-an-array-as-a-list);
nó không áp dụng cho mọi biểu thức kiểu mảng hay mọi đối số hàm.

### Dung lượng & kích thước {#capacity-size}

```verum
xs.len() -> Int
xs.is_empty() -> Bool
xs.capacity() -> Int
xs.reserve(additional)        xs.reserve_exact(additional)
xs.shrink_to_fit()            xs.shrink_to(min_capacity)
```

Có thể gọi `List.is_empty()` và `Deque.len()` từ một `pure fn`, kể cả khi vật chứa lưu giữ các phần tử affine. Cả hai đều mượn vật chứa và giữ các phần tử của nó còn sống.

### Truy cập {#access}

| Phép toán | Kết quả | Ngoài biên hoặc rỗng |
|---|---|---|
| `xs[i]` | Phần tử tại chỉ mục `i` | Panic |
| `get(i)`, `first()`, `last()` | `Maybe<T>` | `None` |
| `get_mut(i)`, `first_mut()`, `last_mut()` | `Maybe<&mut T>` | `None` |

Dùng bộ truy cập khả biến để chỉnh sửa phần tử tại chỗ. Tra cứu thành công cấp
cho bên gọi quyền truy cập độc quyền vào khe đó. Danh sách có thể tăng trưởng hoặc di chuyển lại
sau lần sử dụng cuối cùng của lượt mượn. Chỉ mục âm cũng trả về `None`.

```verum
mount core.collections.list.List;
mount core.base.maybe.Maybe;

fn main() {
    let mut xs: List<Int> = [10, 20, 30];
    match xs.get_mut(1) {
        Maybe.Some(item) => *item = *item + 3,
        Maybe.None => panic("missing middle element"),
    };
    assert(xs[1] == 23);
}
```

### Con trỏ thô {#raw-pointers}

`xs.as_ptr()` trả về `*const T`. Với quyền truy cập độc quyền, `xs.as_mut_ptr()` trả về `*mut T`. Hãy giữ đối tượng sở hữu còn sống và vùng cấp phát ổn định trong khi dùng con trỏ. Khoảng đã khởi tạo chứa `xs.len()` phần tử. Một danh sách có dung lượng bằng 0 có thể trả về con trỏ null.

`List<Byte>.new()`, `List<Byte>.with_capacity(n)` và các hằng có đích khai báo `List<Byte>` lưu trữ các byte liên tiếp. Mã tổng quát nhận được cùng bố cục đó khi kiểu phần tử của nó phân giải thành `Byte`. Những danh sách này có thể cung cấp một vùng byte thô cho hàm ngoại lai.

Một danh sách do host cung cấp hoặc được nạp từ mã byte có thể lưu mỗi byte trong một khe giá trị rộng hơn. Cả hai phương thức con trỏ đều kiểm tra bước nhảy trước khi cấp một vùng nhiều phần tử. Việc lập chỉ mục, duyệt và lát cắt mượn vẫn hoạt động với các khe rộng hơn này. Để thu được các byte liên tiếp từ một danh sách như vậy, hãy tạo một đối tượng sở hữu đóng gói và sao chép các phần tử.

```verum
let mut packed: List<Byte> = List.with_capacity(xs.len());
for i in 0..xs.len() { packed.push(xs[i]); }
```

Đối với các vùng cấp phát `List<Int>` và `Deque<Int>` được lưu bằng khe Value,
các phép đọc và ghi thô 8-byte (`ptr_read`, `ptr_write`) qua `as_ptr()` và `as_mut_ptr()`
theo dõi vùng heap được xuất qua cả Tầng 0 và Tầng 1 sao cho biểu diễn khe Value
của Verum được giải mã và mã hóa nhất quán rồi bị thu hồi trước khi
vùng nền được giải phóng. Vùng cấp phát thô, `List<Byte>` đóng gói và bộ đệm ngoại lai
vẫn giữ ngữ nghĩa từ-máy thuần túy; các API ngoại lai vẫn đòi hỏi bố cục
vô hướng hoặc bản ghi tường minh riêng của chúng.

### Đột biến {#mutation}

| | |
|---|---|
| `xs.push(value)` | Nối thêm một phần tử vào cuối. |
| `xs.try_push(value) -> Result<(), AllocError>` | Khi tăng trưởng thất bại, trả về lỗi bộ cấp phát và giữ nguyên các phần tử cùng dung lượng hiện có. Giá trị bị từ chối sẽ bị hủy. |
| `xs.pop() -> Maybe<T>` | Di chuyển phần tử cuối cùng ra ngoài. |
| `xs.pop_front() -> Maybe<T>` | Di chuyển phần tử đầu tiên ra ngoài. Danh sách rỗng trả về `None`. |
| `xs.append(&mut other)` | Di chuyển toàn bộ phần tử vào cuối theo đúng thứ tự. Danh sách bị rút rỗng giữ nguyên dung lượng của nó. |
| `xs.split_off(at) -> List<T>` | Di chuyển phần hậu tố bắt đầu từ `at` sang một danh sách mới. |
| `xs.extract_if(predicate) -> List<T>` | Di chuyển các phần tử khớp vị từ sang một danh sách mới. Cả hai danh sách bảo toàn thứ tự ban đầu. Nếu vị từ panic, danh sách nguồn giữ lại toàn bộ phần tử. |
| `xs.insert(index, value)` | Di chuyển giá trị vào danh sách và dịch các phần tử phía sau sang phải một vị trí. |
| `xs.remove(index) -> T` | Di chuyển phần tử đang lưu ra ngoài và dịch các phần tử phía sau sang trái. Các tham chiếu do giá trị trả về mang theo vẫn mượn các đối tượng gốc của chúng. |
| `xs.swap_remove(index) -> T` | Di chuyển phần tử tại `index` ra ngoài và lấp chỗ trống bằng phần tử cuối cùng trong thời gian O(1). |
| `xs.swap(i, j)` | Hoán đổi hai phần tử tại chỗ. Hai chỉ mục bằng nhau giữ danh sách không đổi. |
| `xs.clear()` |  |
| `xs.truncate(len)` |  |
| `xs.extend(other)` | mở rộng từ một trình duyệt |
| `xs.retain(\|x\| pred(x))` | chỉ giữ lại các phần tử khớp điều kiện |
| `xs.dedup()` | loại bỏ các phần tử trùng liên tiếp (`T: Eq`) |
| `xs.dedup_by(\|a, b\| same(a, b))` |  |
| `xs.dedup_by_key(\|x\| key(x))` |  |
| `xs.sort()` | `T: Ord` |
| `xs.sort_by(\|a, b\| a.cmp(b))` |  |
| `xs.sort_by_key(\|x\| key(x))` |  |
| `xs.sort_unstable()` | `T: Ord`, nhanh hơn, không ổn định |
| `xs.reverse()` |  |
| `xs.fill(&value)` | Mượn giá trị (`&T`) và sao chép (`clone`) một lần cho mỗi phần tử. Yêu cầu `T: Clone`. |
| `xs.fill_with(\|\| make())` | Gọi bộ sinh một lần cho mỗi phần tử. Danh sách rỗng thực hiện 0 lần gọi. |
| `xs.resize(new_len, value)` | `T: Clone` |

Cả `swap` và `swap_remove` đều panic khi chỉ mục ngoài biên. Bộ nhận
`@noescape &mut self` của chúng giới hạn lượt mượn độc quyền đối với danh sách
chỉ trong lời gọi. Nếu bạn xóa một phần tử khỏi `List<&Int>`, tham chiếu trả về
vẫn mượn số nguyên ban đầu.

### Cắt lát {#slicing}

```verum
xs[a..b]              // panic nếu khoảng ngoài biên
xs.take(n) -> List<T>
xs.skip(n) -> List<T>
xs.slice(a, b) -> List<T>
xs.split_at(i) -> (List<T>, List<T>)
xs.split_first() -> Maybe<(&T, &[T])>
xs.split_last()  -> Maybe<(&T, &[T])>
```

Với `T: Clone`, `xs.take(n)`, `xs.skip(n)` và `xs.slice(start, end)` mỗi phương thức
trả về một `List<T>` sở hữu độc lập. Chúng gọi `clone()` của phần tử
đúng một lần cho mỗi vị trí được chọn, theo thứ tự nguồn. Kết quả rỗng không gọi
phương thức nào trên phần tử. Hai biên của `slice` được kẹp vào phạm vi danh sách và
biên kết thúc là biên mở.

### Duyệt {#iteration}

```verum
xs.iter()                 // ListIter<T>      lười, Item = &T
xs.iter_mut()             // ListIterMut<T>   lười, Item = &mut T
xs.into_iter()            // IntoList<T>      lười, Item = T; tiêu thụ xs
xs.drain(start, end)      // Drain<T> sở hữu khoảng bị xóa, Item = T

xs.chunks(n)              // List<List<T>>    HIỆN THỰC HÓA
xs.chunks_exact(n)        // List<List<T>>    HIỆN THỰC HÓA, phần dư BỊ BỎ
xs.chunks_exact_remainder(n)  // List<T>      phần mà chunks_exact bỏ đi
xs.windows(n)             // List<List<T>>    HIỆN THỰC HÓA
xs.enumerate()            // List<(Int, T)>   HIỆN THỰC HÓA
```

Một trình duyệt danh sách có quyền sở hữu sẽ di chuyển các phần tử của nó. Với một `List<(Int, &Int)>`, mỗi cặp giữ tham chiếu tới số nguyên ban đầu. Việc thu thập các cặp này bảo toàn cả hai tham chiếu theo đúng thứ tự ban đầu của chúng.

:::caution{title="Một số phương thức trong số này trả về địa chỉ heap thay vì phần tử"}
Đã kiểm tra ở Tầng 0 trên `[1, 2, 3, 4]`, và ranh giới phân tách không nằm
ở nơi bạn đoán:

| Trả lời đúng | Trả về con trỏ hoặc tệ hơn |
|---|---|
| `chunks(2)`, `windows(2)` | `chunks_exact(2)`, `rchunks(2)` |
| `take(2)`, `skip(2)`, `filter`, `find` | `tail()`, `intersperse(0)`, `unique()` |
| `product()`, `is_sorted()`, `xs[i]` | `reduce(+)`, `take_while`, `split_first()` |

```text
xs.intersperse(0)   ->  [39989593984, 0, 39989593992, 0, 39989594000]
xs.split_first()    ->  Some(mysql)
xs.take_while(|x| *x < 3)  ->  []
```

`split_first` đang đọc một chuỗi không liên quan từ trong heap. Các độ dài
và dấu phân cách đều đúng xuyên suốt, đó là lý do lỗi này có thể
lọt qua kiểm thử sơ bộ: chỉ có các PHẦN TỬ là sai.

**Lý do ranh giới phân tách nằm ở đó.** Mặc dù `List<T>` khai báo `{ len: Int, cap: Int, ptr: *mut T }`, các thân hàm thư viện chuẩn VBC Tầng 0 lập chỉ mục trực tiếp từ trường con trỏ thô vẫn có thể giải sai các phần tử, trong khi những phương thức trả lời đúng được trình thông dịch chặn bắt bằng cài đặt gốc nên thân hàm của chúng không bao giờ chạy. Có 41 phép chặn bắt như vậy so với 96 phương thức chạm vào con trỏ.

Cho đến khi lỗi đó được sửa, hãy ưu tiên các cách gọi được chặn bắt ở trên, và kiểm tra
bất kỳ phương thức trả về danh sách nào bạn dựa vào bằng cách in nó ra một lần.
:::

`xs.drain(start, end)` xóa ngay khoảng nửa mở. Danh sách vẫn có thể
được sử dụng trong khi các phần tử đã xóa của nó được tiêu thụ từ hai đầu.
Việc hủy trình duyệt sẽ giải phóng từng phần tử còn lại đúng một lần. Cả hai biên
phải thỏa mãn `0 <= start <= end <= xs.len()`. Khoảng rỗng giữ nguyên
danh sách.

**Nhóm phía dưới có cấp phát bộ nhớ.** `List` không cài đặt `Iterator` —
`chunks`, `windows` và `enumerate` là các phương thức trên chính `List` và mỗi
phương thức đều dựng toàn bộ kết quả trước khi trả về, nên `xs.chunks(n)` trên một
danh sách triệu phần tử sẽ cấp phát lượng bộ nhớ tương đương một triệu phần tử cho các khối
dù bạn có tiêu thụ hết hay không. Các dạng lười vẫn tồn tại và được truy cập
thông qua `iter()`, vốn có cài đặt `Iterator`:

```verum
xs.iter().chunks(n)       // ChunksIter<ListIter<T>>   — lười
xs.iter().windows(n)      // WindowsIter<ListIter<T>>  — lười
xs.iter().enumerate()     // lười
```

### Tìm kiếm {#searching}

```verum
xs.contains(&value) -> Bool                    // T: Eq
xs.position(&value) -> Maybe<Int>              // T: Eq
xs.rposition(&value) -> Maybe<Int>             // T: Eq
xs.position_by(|x| pred(x)) -> Maybe<Int>
xs.binary_search(&value) -> Result<Int, Int>   // T: Ord
xs.binary_search_by(|probe| cmp)
xs.binary_search_by_key(&target, |x| key(x))
xs.partition_point(|x| pred(x)) -> Int
```

### Chuyển đổi {#conversion}

```verum
xs.as_slice() -> &[T]
xs.as_mut_slice() -> &mut [T]
xs.clone()      // sao chép thành một List mới
```

### Ví dụ {#example}

```verum
let mut words = ["hello", "world", "verum"];
words.sort();
words.dedup();
for (i, w) in words.iter().enumerate() {
    print(f"{i}: {w}");
}

let counts: Map<Int, Int> = words.iter()
    .map(|w| w.len())
    .fold(Map.new(), |mut m, len| {
        *m.entry(len).or_insert(0) += 1;
        m
    });
```

### Cạm bẫy — `swap_remove` phá hủy thứ tự {#pitfall-swapremove-destroys-order}

`swap_remove(i)` tốn O(1) vì nó tráo với phần tử cuối cùng. Nếu
thứ tự quan trọng, hãy dùng `remove(i)` (O(n)).

---

## `Map<K, V>` — bảng băm ánh xạ {#map-hash-map}

Bảng băm ánh xạ với `K: Hash + Eq`.
[Phần cài đặt trong mã nguồn](https://github.com/verum-lang/verum/blob/main/core/collections/map.vr)
sử dụng dò tìm Robin Hood; trình thông dịch dùng một biểu diễn lúc chạy riêng. Xem
[Hỗ trợ Map](#map-support) để biết các giới hạn API phát sinh.

Hai ánh xạ được coi là bằng nhau khi chúng chứa cùng các khóa và từng
giá trị tương ứng bằng nhau, bất kể thứ tự chèn. `V: PartialEq` hỗ trợ
phép so sánh. `V: Eq` bổ sung cho ánh xạ tính chất bằng phản xạ. Khóa và
giá trị có thể tham gia mà không cần cài đặt `Debug`.

Các chữ ký và dạng lời gọi trong mục này là các trích đoạn tham chiếu,
không phải chương trình độc lập. Để xem ví dụ tra cứu đầy đủ, hãy xem
[sổ tay bộ sưu tập](/vi/docs/cookbook/collections#map-values-and-mutable-access).

### Khởi tạo {#construction-1}

```verum
Map.new() -> Map<K, V>
Map.with_capacity(capacity) -> Map<K, V>
Map.from(pairs: [(K, V); _])
let m: Map<Text, Int> = Map.from([("a", 1), ("b", 2)]);
```

### Kích thước {#size}

```verum
m.len()    m.is_empty()    m.capacity()
m.reserve(additional)      m.shrink_to_fit()
```

### Truy cập {#access-1}

```verum
m.get(key) -> Maybe<V>
m.get_mut(&key) -> Maybe<&mut V>
m.get_key_value(&key) -> Maybe<(&K, &V)>
m.contains_key(key) -> Bool
m[key]                               // panic nếu thiếu khóa
```

`get` nhận khóa theo giá trị và trả về `V` bên trong `Maybe`; nó không
trả về tham chiếu tới khe giá trị của ánh xạ. Đây không phải lời hứa về một
bản sao sâu: các giá trị chứa tham chiếu vẫn có thể trỏ chung tới các đối tượng khác.
`get_mut` mượn khóa và, khi có mặt, trả về một tham chiếu khả biến
tới giá trị đang lưu. Thay thế `*value` qua tham chiếu đó sẽ cập nhật
ánh xạ gốc.

Hãy giữ ánh xạ còn sống và kết thúc lượt mượn được trả về trước khi chèn,
xóa hoặc dọn sạch mục, đặt trước dung lượng, thu hẹp, hoặc tái xây dựng bảng bằng cách khác.
Các phép toán này có thể xóa hoặc dời chỗ các khe.
Việc đổi giá trị đang lưu qua `&mut V` không cho phép thay đổi đồng thời
cấu trúc của ánh xạ. Đây là yêu cầu về tính hợp lệ; không phải lời khẳng định rằng
mọi lần dùng tham chiếu cũ đều được phát hiện.

### Đột biến {#mutation-1}

```verum
m.insert(key, value) -> Maybe<V>       // trả về giá trị cũ nếu có
m.remove(key) -> Maybe<V>
m.remove_entry(key) -> Maybe<(K, V)>
m.clear()
m.retain(|k, v| pred(k, v))
m.extend(iter)                         // iter sinh ra (K, V)
```

Với `m.insert_if_absent(key, value)`, một khóa chưa tồn tại trả về `Result.Ok` kèm một tham chiếu khả biến tới giá trị vừa lưu. Một khóa trùng lặp giữ nguyên khóa và giá trị đã lưu. Trong trường hợp này `Result.Err` trả lại giá trị đã truyền cho bên gọi. Hãy kết thúc lượt mượn khả biến trước khi xóa mục hoặc đặt trước dung lượng.

### Hỗ trợ Map {#map-support}

Các kiểm tra tập trung dưới trình thông dịch bao phủ khóa có mặt và khóa thiếu, thay thế vô hướng
qua `get_mut`, và đột biến bên trong các giá trị biến thể lồng nhau. Một lời gọi `get`
kế tiếp quan sát được mục đã đổi. Điều này chưa thiết lập sự hỗ trợ đầy đủ cho `Map`.

Các phương thức trong mã nguồn và biểu diễn lúc chạy không dùng chung một
bố cục mục: mã nguồn dùng các khe chứa khóa, giá trị, giá trị băm và khoảng cách dò,
trong khi trình thông dịch lưu các cặp khóa/giá trị.

API entry và các phương thức khác truy cập bố cục mã nguồn, bao gồm
`get_key_value` và `remove_entry`, vẫn chưa hoàn chỉnh. Lỗi không chỉ
giới hạn ở ánh xạ rỗng. Một lời gọi `get` thành công không bảo đảm rằng các phương thức này
có thể đọc đúng cùng một bảng đó. Các hàm hỗ trợ trình duyệt và phép sao chép ánh xạ
cũng có các giới hạn riêng được liệt kê tại [các lỗi đang mở](#open-defects-in-collections).

Hãy dùng `get` hoặc `get_or` theo sau bởi `insert` cho mã chèn-hoặc-cập nhật;
[sổ tay](../cookbook/collections.md#the-entry-api) trình bày mẫu này.
Các kết quả trình thông dịch này không thiết lập hỗ trợ AOT gốc, hỗ trợ API entry tổng quát,
hay việc cưỡng chế mọi quy tắc làm mất hiệu lực lượt mượn.

### API Entry — chèn hoặc cập nhật không cần tra cứu hai lần {#entry-api-insert-or-update-without-double-lookup}

```verum
type MapEntry<K: Hash + Eq, V> is
    | Occupied(OccupiedEntry<K, V>)
    | Vacant(VacantEntry<K, V>);

m.entry(key) -> MapEntry<K, V>

entry.or_insert(default) -> &mut V
entry.or_insert_with(|| compute()) -> &mut V
entry.or_insert_with_key(|k| compute(k)) -> &mut V
entry.or_default() -> &mut V           // V: Default
entry.and_modify(|v| mutate(v)) -> MapEntry<K, V>
entry.key() -> &K

// Chỉ trên Occupied:
occ.get() / occ.get_mut() / occ.into_mut()
occ.insert(value) -> V             // trả về giá trị cũ
occ.remove() -> V
occ.remove_entry() -> (K, V)
```

### Duyệt {#iteration-1}

| Phương thức | Trình duyệt | Phần tử |
|---|---|---|
| `iter()` | `MapIter<K, V>` | `(&K, &V)` |
| `iter_mut()` | `MapIterMut<K, V>` | `(&K, &mut V)` |
| `into_iter()` | `MapIntoIter<K, V>` | `(K, V)`; tiêu thụ ánh xạ |
| `keys()` | `MapKeys<K, V>` | `&K` |
| `values()` | `MapValues<K, V>` | `&V` |
| `values_mut()` | `MapValuesMut<K, V>` | `&mut V` |
| `drain()` | `MapDrain<K, V>` | `(K, V)`; tiêu thụ các mục |

Mỗi lần gọi `next()` trên một trình rút của ánh xạ sẽ di chuyển một khóa và giá trị đang chiếm chỗ cho bên gọi. Hủy trình rút sớm sẽ hủy các mục còn lại. Ánh xạ rỗng giữ nguyên dung lượng cho các lần chèn sau.

`keys()` và `values()` trả về các trình duyệt. Gọi `next()` để tiến lên;
khi cạn sẽ trả về `Maybe.None`. `keys_list()` và `values_list()` thu thập
các giá trị sở hữu vào danh sách và yêu cầu `Clone` cho kiểu phần tử tương ứng.
Đối với trình duyệt khóa hoặc giá trị, `len()` đếm số mục vẫn còn khả dụng.
Một lần gọi `next()` thành công làm giảm số đếm này đi một. Trình duyệt trên ánh xạ rỗng
có độ dài bằng không.
Các phép toán này có độ bao phủ trình thông dịch cho cả ánh xạ có dữ liệu lẫn ánh xạ rỗng.

Trình thông dịch đọc cả hai trường tại chỗ và tính ra 76 trong ví dụ này.
Trên macOS, chương trình gốc kết thúc với lỗi phân đoạn bộ nhớ.

```verum
fn main() {
    let mut scores: Map<Int, Int> = Map.new();
    scores.insert(3, 7);
    scores.insert(5, 11);

    let mut entries = scores.iter();
    let mut total = 0;
    while let Maybe.Some((key, score)) = entries.next() {
        total += *key * *score;
    }
    assert(total == 76);
}
```

**Thứ tự duyệt KHÔNG ĐƯỢC XÁC ĐỊNH.** `Map` dùng địa chỉ mở với
bia mộ (tombstone) và `resize` làm dịch chuyển các mục, nên thứ tự phụ thuộc vào
giá trị băm và lịch sử chèn — ví dụ, chèn
`zebra, apple, mango, kiwi` rồi duyệt các khóa có thể cho ra
`mango kiwi apple zebra`. Không có gì trong `core/collections/map.vr` hứa hẹn
khác đi, và phần cài đặt `Hash` bên dưới cố ý không phụ thuộc thứ tự
cũng vì lý do này. Hãy sắp xếp các khóa khi bạn cần thứ tự, và đừng bao giờ
so sánh thứ tự duyệt của một `Map` với một danh sách hằng trong bài kiểm thử.

Việc duyệt dùng chung giữ quyền sở hữu trong ánh xạ. Các khóa và giá trị affine có thể được
kiểm tra qua các tham chiếu trả về, kể cả khi nhiều khóa có cùng
giá trị băm. `into_iter()` chuyển giao quyền sở hữu từng khóa và giá trị cho bên gọi.

`iter_mut()` mượn ánh xạ độc quyền và trả về khóa dùng chung cùng giá trị
khả biến. Một lần ghi qua giá trị trả về sẽ làm thay đổi mục mà `get()` nhìn thấy.
`values_mut()` chỉ trả về giá trị khả biến. Hãy giữ ánh xạ còn sống cho đến khi trình duyệt
và các mục được mượn của nó kết thúc. `drain()` xóa các mục
và trả về các cặp có sở hữu.

```verum
let mut scores: Map<Int, Int> = Map.new();
scores.insert(3, 37);
scores.insert(5, 41);
for value in scores.values_mut() { *value = *value * 10; }
for (key, value) in scores.iter_mut() { *value = *value + *key; }
assert(scores.get(3) is Maybe.Some(373));
assert(scores.get(5) is Maybe.Some(415));
```

### Phác thảo API Entry {#entry-api-sketches}

Các phác thảo tham chiếu này mô tả API entry đã khai báo và vẫn giữ nguyên
[giới hạn của trình thông dịch](#map-support) ở trên.

```verum
// đếm từ
let mut freq: Map<Text, Int> = Map.new();
for w in text.split_whitespace() {
    *freq.entry(w.to_string()).or_insert(0) += 1;
}

// nhóm theo khóa
let mut groups: Map<Int, List<User>> = Map.new();
for u in users {
    groups.entry(u.dept).or_insert_with(List.new).push(u);
}

// chèn hoặc cập nhật
match map.entry(key) {
    MapEntry.Occupied(mut e) => *e.get_mut() += 1,
    MapEntry.Vacant(e) => { e.insert(1); }
}
```

### Cạm bẫy — đột biến khi đang duyệt {#pitfall-mutating-while-iterating}

Không chèn, xóa, dọn sạch hoặc đổi kích thước ánh xạ khi trình duyệt của nó đang
được sử dụng. Hãy thu thập các thay đổi rồi áp dụng sau khi duyệt, hoặc dùng `retain`.

---

## `Set<T>` — tập hợp băm {#set-hash-set}

`T: Hash + Eq`.

### Khởi tạo {#construction-2}

| Hàm tạo | Kết quả |
|---|---|
| `Set.new()` | Một tập hợp rỗng |
| `Set.with_capacity(cap)` | Một tập hợp rỗng có chỗ cho ít nhất `cap` phần tử |
| `Set.from(values)` | Một tập hợp chứa các giá trị phân biệt từ mảng |

### Kích thước & truy cập {#size-access}

```verum
s.len()  s.is_empty()  s.capacity()
s.contains(v) -> Bool
s.get(&v) -> Maybe<&T>         // trả về giá trị đang lưu
```

`s.iter()` mượn tập hợp và có kiểu phần tử `&T`. Cả `s.into_iter()`
và `s.drain()` đều trả về các phần tử có sở hữu. Chèn một phần tử trùng lặp trả về `false`
và giữ nguyên khóa đang lưu. Sao chép (`clone`) một tập hợp có phần tử cài đặt `Clone`
sẽ tạo ra một tập hợp độc lập. Trên macOS, các chương trình gốc tạo và
sao chép `Set<Text>` hoặc lưu các khóa có hàm hủy tùy chỉnh có thể bị dừng đột ngột
trong khi thực thi.

Một trình rút của tập hợp sẽ bỏ qua các khóa đã bị xóa. Sau khi cạn, các lần gọi `next()` tiếp theo trả về `Maybe.None`.

`find(predicate)` trả về `Maybe.Some` chứa khóa khớp đầu tiên theo thứ tự duyệt, hoặc `Maybe.None` khi vị từ không khớp khóa nào. Tham chiếu trả về mượn khóa đang lưu từ tập hợp.

### Đột biến {#mutation-2}

```verum
s.insert(value) -> Bool        // true nếu là phần tử mới
s.remove(value) -> Bool
s.take(value) -> Maybe<T>     // xóa + trả về giá trị đang lưu
s.replace(value) -> Maybe<T>   // thay thế nếu đã có mặt
s.clear()
s.retain(|v| pred(v))
```

`replace(value)` chèn một khóa còn thiếu và trả về `Maybe.None`. Với một khóa bằng nhau, tập hợp lưu khóa mới đưa vào và trả về khóa trước đó trong `Maybe.Some`.
`into_list()` tiêu thụ tập hợp và trả về các khóa theo thứ tự không xác định. Danh sách giữ quyền sở hữu của mọi khóa đã lưu.
Cả hai phép toán đều chấp nhận các khóa affine cài đặt `Hash` và `Eq`.

### Đại số tập hợp {#set-algebra}

```verum
a.union(&b)                 // Set<T>   — một tập hợp MỚI, không phải trình duyệt
a.intersection(&b)          // Set<T>
a.difference(&b)            // Set<T>
a.symmetric_difference(&b)  // Set<T>

a.is_disjoint(&b)   a.is_subset(&b)   a.is_superset(&b)   // Bool
```

**Cả bốn đều trả về ngay một `Set<T>`**, được dựng háo hức — `union` sao chép (`clone`)
`self` và chèn các phần tử của phía bên kia. Chúng không phải là góc nhìn lười,
không có gì để `.collect()`, và `Set<T>` không có `.copied()`. Do đó mỗi phép toán
đều yêu cầu `T: Clone`.

`a.extend_from_set(&b)` thêm các khóa và giữ nguyên phần tử đại diện trong `a` khi hai tập hợp chứa các khóa bằng nhau. `a.remove_from_set(&b)` xóa các khóa chung của chúng. `a.symmetric_difference_update(&b)` xóa các khóa chung và thêm các khóa chỉ có trong `b`. Mỗi phép cập nhật mượn tập hợp nguồn trong suốt thời gian lời gọi.

Phép giao tại chỗ `a.retain_from_set(&b)` xóa mọi khóa của `a` không có khóa bằng nó trong `b`. Mỗi khóa còn lại giữ nguyên giá trị gốc trong tập hợp nhận. Phép toán này cũng chấp nhận khóa affine.

### Ví dụ {#example-1}

```verum
let a: Set<Int> = Set.from([1, 2, 3, 4]);
let b: Set<Int> = Set.from([3, 4, 5, 6]);

let union: Set<Int>      = a.union(&b);                 // {1,2,3,4,5,6}
let intersect: Set<Int>  = a.intersection(&b);          // {3,4}
let diff: Set<Int>       = a.difference(&b);            // {1,2}
```

### Cài đặt giao thức {#protocol-implementations}

```verum
implement<T: Hash + Eq + Clone>     Clone        for Set<T>;
implement<T: Hash + Eq>             Default      for Set<T>;
implement<T: Hash + Eq>             PartialEq    for Set<T>;
implement<T: Hash + Eq>             Eq           for Set<T>;
implement<T: Hash + Eq>             Hash         for Set<T>;  // không phụ thuộc thứ tự
implement<T: Hash + Eq + Debug>     Debug        for Set<T>;  // {a, b, c}
implement<T: Hash + Eq + Display>   Display      for Set<T>;  // {a, b, c}
implement<T: Hash + Eq>             IntoIterator for Set<T>;
implement<T: Hash + Eq>             FromIterator<T> for Set<T>;
implement<T: Hash + Eq>             Extend<T>    for Set<T>;
implement<T: Hash + Eq>             From<List<T>> for Set<T>;
implement<T: Hash + Eq>             Length       for Set<T>;
// Cộng thêm các toán tử tập hợp trên &Set<T>: BitOr (|), BitAnd (&), Sub (-), BitXor (^)
// và các toán tử tại chỗ BitOrAssign, BitAndAssign, SubAssign, BitXorAssign.
```

Các cài đặt `Eq` và `Hash` không phụ thuộc thứ tự — hai tập hợp có cùng
phần tử nhưng thứ tự chèn khác nhau vẫn so sánh bằng và có giá trị băm
giống hệt nhau. Phần cài đặt ủy quyền cho `Map<T, ()>` nền
nên ngữ nghĩa tập hợp tự động thừa hưởng các bất biến không phụ thuộc thứ tự của ánh xạ.

---

## `Multiset<T>` — túi băm kèm bội số {#multiset-hash-bag-with-multiplicities}

`T: Hash + Eq`. Tổng quát hóa của `Set<T>`: mỗi phần tử mang
một **bội số** nguyên ≥ 1. Chèn một giá trị đã có mặt →
bội số tăng lên; xóa → giảm đi; chạm mốc 0 sẽ đẩy
mục đó ra ngoài.

Được hỗ trợ bởi `Map<T, Int>` hệt như cách `Set<T>` được hỗ trợ bởi
`Map<T, ()>` — cùng phép băm Robin-Hood, cùng chi phí khấu hao O(1) cho mỗi
thao tác phần tử.

### Hai kích thước phân biệt {#two-distinct-sizes}

Multiset có hai khái niệm "kích thước" tự nhiên, cả hai đều được phơi bày:

| Phương thức | Trả về | Chi phí |
|---|---|---|
| `distinct_len()` | số lượng phần tử duy nhất (= \|tập nền\|) | O(1) |
| `cardinality()` | tổng các bội số (Σ số đếm) | O(1) — được lưu đệm |

Phương thức `len()` cũ **không** được cung cấp để buộc phải chọn rõ ràng —
`Set.len()` chỉ có một câu trả lời, còn `Multiset.len()` sẽ có hai; buộc
bên gọi phải chọn giúp ngăn ngừa lỗi sai kích thước âm thầm.

### Khởi tạo {#construction-3}

| Hàm tạo | Hành vi |
|---|---|
| `Multiset.new()` | Tạo một túi rỗng. |
| `Multiset.with_capacity(cap)` | Cấp phát trước các ngăn (bucket) cho các khóa phân biệt. |
| `Multiset.try_with_capacity(cap)` | Trả về túi hoặc một `AllocError`. Lỗi tràn dung lượng giữ lại kích thước được yêu cầu. |
| `Multiset.from(values)` | Nhận một mảng khóa và đếm số lần xuất hiện của mỗi khóa. |
| `Multiset.from_counts(pairs)` | Nhận một mảng các cặp khóa và số đếm. Số đếm dương được cộng dồn. Số đếm bằng 0 và âm không đóng góp gì. |

Cả hai hàm tạo từ mảng đều nhận quyền sở hữu các khóa của chúng. Khóa cần `Hash + Eq`. Các phép tra cứu và xóa dạng mượn cũng hoạt động cho khóa không cài đặt `Clone`.

```verum
let mut bag: Multiset<Int> = Multiset.from_counts([(2, 3), (2, 2), (7, 0)]);
assert_eq(bag.cardinality(), 5);
assert_eq(bag.distinct_len(), 1);
assert_eq(bag.remove_n(&2, 2), 3);
```

### Truy cập {#access-2}

```verum
m.distinct_len() -> Int        // |tập nền|
m.cardinality()  -> Int        // Σ các bội số
m.is_empty()                   // cardinality == 0
m.count(&v) -> Int             // bội số của v (0 nếu vắng mặt)
m.contains(&v) -> Bool         // count(v) > 0
```

### Đột biến {#mutation-3}

```verum
m.insert(value)            -> Int      // trả về bội số mới
m.insert_n(value, n)       -> Int      // tăng thêm n; n ≤ 0 là không làm gì
m.remove(&value)           -> Int      // giảm đi 1; bão hòa ở 0
m.remove_n(&value, n)      -> Int      // giảm đi n; bão hòa ở 0
m.remove_all(&value)       -> Int      // đẩy ra hoàn toàn; trả về số lượng đã đẩy
m.clear()
m.retain(|v, count| pred(v, count))    // giữ `cardinality` nhất quán
```

Các hàm tương ứng có thể thất bại (`try_insert`, `try_insert_n`, `try_reserve`)
trả về `Result<_, AllocError>` thay vì panic khi tăng trưởng.

### Phép toán đại số {#algebraic-operations}

Đại số multiset chuẩn (Knuth TAOCP §4.6.3) trên (ℕ, +, max, min):

| Phép toán | Ngữ nghĩa theo từng phần tử | Ký hiệu |
|---|---|---|
| `union(&other)` | max(count_a, count_b) | A ∪ B |
| `intersection(&other)` | min(count_a, count_b) | A ∩ B |
| `sum(&other)` | count_a + count_b | A ⊎ B (tổng rời rạc multiset) |
| `difference(&other)` | max(0, count_a − count_b) | A − B |

`is_subset / is_superset / is_disjoint` tuân theo các định nghĩa multiset
(lần lượt là bội số mọi phần tử ≤, ≥, không có tập nền chung).

### Duyệt {#iteration-2}

```verum
m.iter()                       // Iterator<(&T, Int)>           — phân biệt + bội số
m.distinct_iter()              // Iterator<&T>                  — chỉ phần tử phân biệt
m.to_list()       -> List<T>   // khai triển theo bội số (số mục = cardinality)
m.to_count_list() -> List<(T, Int)>   // (phần tử, số đếm) không khai triển
```

Cả hai con trỏ duyệt đều cho mượn các khóa đang lưu. Tạo một túi sở hữu khác bằng các phép toán đại số hoặc khai triển nội dung bằng `to_list` hay `to_count_list` yêu cầu `T: Clone`.

Nếu một vị từ `retain` ném ngoại lệ, các mục đã bị từ chối vẫn bị xóa. Túi vẫn giữ tổng bội số chính xác của các khóa còn sống sót.

Trên macOS, việc thêm ba lần xuất hiện của một khóa affine vốn đã có mặt hai lần có thể trả về bội số sai trong tệp thực thi gốc. Trình thông dịch trả về năm.

### Thống kê {#statistics}

```verum
m.mode() -> Maybe<&T>          // phần tử có bội số lớn nhất (phá hòa tùy ý)
```

### Khi nào chọn Multiset so với Set {#when-to-choose-multiset-vs-set}

* **Set** — chỉ danh tính / tư cách thành viên; "x có mặt không?".
* **Multiset** — đếm tần suất; "x đã xuất hiện bao nhiêu lần?". Tổng hợp thống kê, khử trùng lặp kèm số đếm, ngữ nghĩa túi MVCC, cấu trúc đa tạp đơn hình (simplicial-multiset), multiset holon con kiểu phân dạng.

### Cài đặt giao thức {#protocol-implementations-1}

```verum
implement<T: Hash + Eq + Clone> Clone     for Multiset<T>;
implement<T: Hash + Eq>         PartialEq for Multiset<T>;
implement<T: Hash + Eq>         Eq        for Multiset<T>;   // mọi phần tử cùng bội số
implement<T: Hash + Eq + Debug> Debug     for Multiset<T>;   // Multiset {a×2, b×3}
```

Phép bằng của Multiset là theo cấu trúc — cùng tập nền, cùng bội số
trên từng phần tử. Hai multiset có cùng phần tử nhưng thứ tự
chèn khác nhau vẫn so sánh bằng nhau.

---

## `Deque<T>` — hàng đợi hai đầu {#deque-double-ended-queue}

Bộ đệm vòng. Đẩy/lấy ở cả hai đầu tốn O(1).

| Hàm tạo | Hành vi |
|---|---|
| `Deque.new()` | Tạo một hàng đợi hai đầu rỗng. |
| `Deque.with_capacity(cap)` | Cấp phát trước chỗ cho ít nhất `cap` phần tử (panic nếu cấp phát thất bại). |
| `Deque.try_with_capacity(cap)` | Cấp phát trước có thể thất bại, trả về `Maybe<Deque<T>>`. |
| `Deque.from(list)` | Di chuyển các phần tử từ một `List<T>` có sở hữu (`From<List<T>>`). |
| `Deque.from_list(&list)` | Sao chép (`clone`) các phần tử từ một `List<T>` mượn (`T: Clone`). |
| `Deque.from_iter(iter)` | Xây dựng hàng đợi hai đầu bằng cách tiêu thụ bất kỳ `Iterator<Item = T>` nào. |
| `deque(&[1, 2, 3])` | Hàm trợ giúp tiện lợi (tái xuất tại `core.collections`) sao chép từ một lát cắt (`T: Clone`). |

```verum
q.len()  q.is_empty()  q.capacity()
q.push_front(v)   q.push_back(v)
q.pop_front() -> Maybe<T>
q.pop_back()  -> Maybe<T>
q.front() / q.back() -> Maybe<T>
q.front_mut() / q.back_mut() -> Maybe<&mut T>

q.get(i) / q.get_mut(i)   // 0 = đầu trước
q[i]                      // panic khi ngoài biên
q.iter() / q.iter_mut() / q.into_iter() / q.drain()
q.rotate_left(n)  q.rotate_right(n)
q.clear()  q.retain(|x| pred(x))  q.extend(iter)
```

`Deque<T>` cài đặt `Drop`, `Clone`, `IntoIterator`, `Default`, `Ord`,
`Hash`, `PartialEq`, `Eq`, `Debug`, `Display`, `FromIterator`, `Extend`,
`Index<Int>`, `IndexMut<Int>`, `From<List<T>>`, và `Length`.

Dùng làm FIFO (`push_back` + `pop_front`) hoặc LIFO (`push_back` + `pop_back`).

Việc xóa một phần tử ở đầu trước của `Deque<&Int>` sẽ trả về tham chiếu
đang lưu. Tham chiếu đó có thể sống lâu hơn hàng đợi khi đối tượng được tham chiếu của nó sống lâu hơn.
Việc trả về tham chiếu tới một số nguyên cục bộ từng đi vào hàng đợi sẽ bị từ chối.

`Deque.from_iter(cursor)` tiêu thụ con trỏ duyệt và nối từng phần tử theo thứ tự
được trả về bởi `next()`. Một hàng đợi có thể giữ các tham chiếu mà con trỏ nắm tới các giá trị
bên ngoài. Một tham chiếu trỏ vào con trỏ đã bị tiêu thụ sẽ sống quá vùng lưu trữ của nó và bị
từ chối.

`q.split_off(at)` di chuyển phần hậu tố sang một hàng đợi mới theo đúng thứ tự gốc.
`at` phần tử đầu tiên ở lại trong `q`. Phép tách hỗ trợ các phần tử affine và
panic nếu `at` âm hoặc vượt quá `q.len()`.

`q.truncate(n)` hủy các phần tử dư ở phía sau và giữ nguyên dung lượng
đã cấp phát. Độ dài âm làm rỗng hàng đợi.

`q.resize(n, &value)` gọi `value.clone()` một lần cho mỗi phần tử được thêm. Thu hẹp
sẽ hủy các phần tử từ phía sau. `q.intersperse(&separator)` sao chép (`clone`) các phần tử
vào một hàng đợi mới và chèn một bản sao của dấu phân cách vào giữa mỗi cặp.
Một bản sao có thể giữ tham chiếu tới nguồn của nó, nên mẫu vật được mượn phải
sống lâu hơn bất kỳ tham chiếu nào như vậy trong kết quả.

`q.fold(seed, step)` thăm các phần tử từ đầu đến cuối. Mỗi lần gọi `step`
nhận bộ tích lũy trước theo giá trị và mượn phần tử hiện tại.
Hàng đợi rỗng trả về `seed`. Các tham chiếu do `seed` mang theo, mượn
từ một phần tử hoặc bị hàm gọi lại bắt giữ đều giữ nguyên thời gian sống gốc của chúng.

`q.is_sorted()` so sánh các phần tử liền kề theo thứ tự logic. Hàm so sánh
truyền cho `is_sorted_by` và hàm khóa truyền cho
`is_sorted_by_key` mượn các phần tử gốc. Các phép toán này cũng hoạt động
với phần tử affine.

`q.extract_if(predicate)` thăm từng phần tử từ đầu đến cuối. Nó di chuyển
các phần tử khớp vào một danh sách và giữ các phần tử khác trong hàng đợi. Cả hai đều giữ
nguyên thứ tự ban đầu. Nếu vị từ ném ngoại lệ, mọi phần tử vẫn nằm nguyên tại
vị trí ban đầu của nó.

`q.dedup()` giữ lại phần tử đầu tiên trong mỗi chuỗi giá trị bằng nhau và trả về
số phần tử đã xóa. `dedup_by` cung cấp phép kiểm tra bằng nhau, và `dedup_by_key`
so sánh khóa của phần tử được giữ lại cuối cùng và phần tử hiện tại.
Nếu một hàm so sánh hoặc hàm khóa ném ngoại lệ, hàng đợi giữ nguyên toàn bộ các phần tử
gốc theo đúng thứ tự.

---

## `BinaryHeap<T>` / `MinHeap<T>` — hàng đợi ưu tiên {#binaryheap-minheap-priority-queue}

Max-heap: `BinaryHeap<T>`. Min-heap: `MinHeap<T>`. `T: Ord`.

```verum
let mut heap: BinaryHeap<Int> = BinaryHeap.new();
heap.push(8);
heap.push(5);
assert_eq(heap.push_pop(4), 8);
assert_eq(heap.replace(6).unwrap(), 5);
assert_eq(heap.pop().unwrap(), 6);
assert_eq(heap.pop().unwrap(), 4);
```

```verum
BinaryHeap.new()  BinaryHeap.with_capacity(cap)
BinaryHeap.from_list(list)   // heap hóa trong O(n)

h.len()  h.is_empty()  h.capacity()
h.push(v)       h.pop() -> Maybe<T>
h.peek() -> Maybe<&T>
h.peek_mut() -> Maybe<PeekMut<T>>
h.clear()
h.drain()                 // rút không thứ tự; HeapDrain
h.drain_sorted()          // trả về theo thứ tự heap; HeapDrainSorted
h.into_sorted_list() -> List<T>   // tăng dần; `to_list` giữ thứ tự heap
h.iter()                  // không thứ tự
```

`push_pop(value)` trả về đầu vào khi heap rỗng hoặc đầu vào xếp hạng ít nhất
cao bằng giá trị lớn nhất hiện tại của nó. Ngược lại nó trả về giá trị lớn nhất cũ và
giữ lại đầu vào. `replace(value)` luôn giữ đầu vào và trả về giá trị lớn nhất
trước đó dưới dạng `Maybe<T>`. Trên một heap không rỗng, `PeekMut.replace(value)` tiêu thụ
bộ bảo vệ và trả về trực tiếp giá trị lớn nhất cũ. Cả ba phép toán đều chuyển giao
quyền sở hữu phần tử trả về và chấp nhận các giá trị affine cài đặt `Ord`.

`BinaryHeap.from_list(items)` tiêu thụ danh sách và dựng heap ngay trong
vùng cấp phát sẵn có của nó với thời gian tuyến tính. `into_sorted_list()` trả về các phần tử
theo thứ tự tăng dần ngay trong vùng cấp phát đó. Các phép toán này và
`heap.extract_if(predicate)` di chuyển phần tử, bao gồm cả giá trị affine.
Phép trích xuất khôi phục thứ tự heap cho các phần tử được giữ lại. Nếu vị từ
panic, heap giữ lại toàn bộ phần tử.

`BinaryHeap.from_iter(cursor)` thu thập các mục và dựng heap trong thời gian
tuyến tính. `extend` và `try_extend` chèn các mục vào heap hiện có. Các mục bằng nhau
vẫn giữ nguyên bội số khi được lấy ra.

`heap.iter()` thăm các phần tử theo thứ tự heap. Lần gọi `next()` đầu tiên trên một
max-heap không rỗng trả về tham chiếu tới phần tử lớn nhất của nó. Tham chiếu này
mượn heap và có thể sống lâu hơn con trỏ cục bộ đã sinh ra nó.

`heap.top_k(k)` sao chép (`clone`) các phần tử lớn nhất theo thứ tự giảm dần.
`heap.bottom_k(k)` sao chép các phần tử nhỏ nhất theo thứ tự tăng dần. Cả hai đều trả về
danh sách rỗng khi `k <= 0` và có bao gồm các phần tử trùng lặp.

```verum
let items: List<Int> = [4, 1, 5, 2, 5, 3];
let mut heap = BinaryHeap.from_list(items);
let high = heap.top_k(3);
assert_eq(high[0], 5);
assert_eq(high[2], 4);
let removed = heap.extract_if(|item: &Int| *item % 2 == 0);
assert_eq(removed.len(), 2);
assert_eq(heap.pop().unwrap(), 5);
```

### Min-heap qua phép bọc {#min-heap-via-wrapping}

Cho nhu cầu "min theo khóa tùy chỉnh", hãy bọc giá trị trong `Reverse<T>`:

```verum
let mut h: BinaryHeap<Reverse<(Int, Text)>> = BinaryHeap.new();
h.push(Reverse.new((3, "three".to_string())));
h.push(Reverse.new((1, "one".to_string())));
let (k, v) = h.pop().unwrap().into_inner();  // (1, "one")
```

### Cài đặt giao thức {#protocol-implementations-2}

| ràng buộc | giao thức | kiểu | |
|---|---|---|---|
| `implement<T: Ord>` | `IntoIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Eq>` | `PartialEq` / `Eq` | `BinaryHeap<T>` | so sánh phần tử theo thứ tự ưu tiên |
| `implement<T: Ord + Clone>` | `Clone` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Default` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Debug>` | `Debug` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Display>` | `Display` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Hash>` | `Hash` | `BinaryHeap<T>` | băm phần tử theo thứ tự tăng dần |
| `implement<T: Ord>` | `FromIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Extend` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `From<List<T>>` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Length` | `BinaryHeap<T>` |  |

Phép bằng và phép băm xếp hạng vị trí của các phần tử và giữ nguyên các heap
không thay đổi. Các heap có cùng phần tử và bội số so sánh bằng nhau và
tạo ra cùng giá trị băm dù thứ tự chèn khác nhau.

---

## `BTreeMap<K, V>` / `BTreeSet<T>` — có thứ tự {#btreemap-btreeset-ordered}

B-tree giữ các khóa theo thứ tự xác định bởi `K: Ord`. Mỗi nút chứa tối đa mười một khóa. Khi một nút đầy, phép chèn sẽ tách nó ra và đưa khóa trung vị cùng giá trị của nó lên nút cha.

Phép chèn và xóa di chuyển khóa và giá trị. Một khóa affine cần có cài đặt `Ord` và giá trị cũng có thể là affine. Một khóa bằng nhau sẽ thay thế giá trị đang lưu. `insert` trả về giá trị trước đó trong `Maybe.Some` và giữ nguyên số lượng mục. Chèn một khóa mới trả về `Maybe.None`. `get(&key)` dùng cùng thứ tự đó và trả về `Maybe.None` khi khóa vắng mặt.

`get_mut(&key)` trả về tham chiếu khả biến tới giá trị cho một khóa đang tồn tại. Đột biến giá trị mượn sẽ cập nhật mục tại chỗ. `remove_entry(&key)` xóa mục có khóa so sánh bằng đối số. Cặp trả về chứa khóa đang lưu và giá trị của nó. Cả hai phép toán đều trả về `Maybe.None` khi khóa vắng mặt. `pop_first()` xóa mục nhỏ nhất và `pop_last()` xóa mục lớn nhất.

`iter_mut()` thăm các mục theo thứ tự khóa. Mỗi cặp mượn khóa dùng chung và giá trị khả biến từ cùng một nút cây. Việc cập nhật giá trị được nhìn thấy qua một lần `get` sau đó, kể cả khi khóa chỉ sắp xếp dựa trên một trường của nó.

`keys_list()` sao chép khóa, `values_list()` sao chép giá trị, và `to_entries()` sao chép cả hai trường của mỗi cặp. Cả ba danh sách đều tuân theo thứ tự của khóa. Một bản sao có thể mượn một trường của mục đang lưu. Cây phải còn sống trong khi tham chiếu đó đang được sử dụng.

`filter` và `partition` gọi vị từ một lần cho mỗi mục theo thứ tự khóa. Phép lọc chỉ sao chép những mục vượt qua vị từ. `fold` thăm các mục theo cùng thứ tự. Một giá trị được ánh xạ có thể mượn một trường của mục gốc. Hãy giữ cây còn sống khi sử dụng trường đó.

`into_iter()` tiêu thụ cây và trả về các mục đang lưu theo thứ tự khóa. Ánh xạ trả về `(K, V)` và tập hợp trả về `T`. Hủy trình duyệt sẽ hủy các mục còn lại của nó. Một tham chiếu đang lưu vẫn dùng được khi đối tượng được tham chiếu của nó còn sống. Hãy dùng `iter()` để mượn các mục và giữ lại cây cho các phép toán sau.

`drain()` làm rỗng ánh xạ và trả về các cặp khóa-giá trị đang lưu theo thứ tự khóa. Ánh xạ có thể nhận các mục mới trong khi trình rút vẫn đang được sử dụng. `into_keys()` và `into_values()` tiêu thụ ánh xạ và trả về các khóa hoặc giá trị đang lưu theo cùng thứ tự. `destination.append(&mut source)` di chuyển các mục vào đích và làm rỗng nguồn. Với các khóa bằng nhau, đích giữ khóa đang lưu của mình và lấy giá trị từ nguồn.

```verum
let mut prices: BTreeMap<Int, Int> = BTreeMap.new();
prices.insert(11, 34);
let previous = prices.insert(11, 73);
let current = prices.get(&11);
```

Ở đây `previous` là `Maybe.Some(34)`, `current` là `Maybe.Some(73)`, và `prices.len()` là `1`.

### Các phép toán chung (cả BTreeMap/BTreeSet) {#common-operations-btreemap-btreeset-both}

| | |
|---|---|
| `.new() / .from_iter(iter)` |  |
| `.len()` |  |
| `.is_empty()` |  |
| `.insert(k, v) / .insert(v)` |  |
| `.remove(&k) -> Maybe<V>` / `BTreeSet.remove(&v) -> Bool` | `BTreeSet.remove` yêu cầu `T: Clone` |
| `.get(&k) -> Maybe<V>` / `BTreeSet.get(&v) -> Maybe<&T>` | `BTreeMap` cũng cung cấp `.get_mut(&k) -> Maybe<&mut V>` |
| `.contains_key(&k) / .contains(&v)` |  |
| `.iter()` | sắp xếp tăng dần |
| `.keys() / .values() / .values_mut()` | chỉ dành cho map |
| `.into_iter()` | tiêu thụ cây và trả về các mục có sở hữu |
| `.drain()` | rút toàn bộ các mục (`K: Clone, V: Clone` trên map; `T: Clone` trên set) |
| `.retain(\|k, v\| pred) / \|v\| pred` | yêu cầu `Clone` cho các khóa/giá trị được giữ lại |
| `.clear()` |  |

### Các phép toán có thứ tự {#ordered-operations}

```verum
m.first_key_value() -> Maybe<(&K, &V)>    // nhỏ nhất
m.last_key_value()  -> Maybe<(&K, &V)>    // lớn nhất
m.pop_first() -> Maybe<(K, V)>            // K: Clone (BTreeSet -> Maybe<T>, T: Clone)
m.pop_last()  -> Maybe<(K, V)>            // K: Clone (BTreeSet -> Maybe<T>, T: Clone)

m.range(lo..hi)                  // trình duyệt trong khoảng (tham chiếu dùng chung)
m.iter_mut()  m.values_mut()     // duyệt khả biến áp dụng cho toàn bộ map
m.split_off(&key) -> BTreeMap<K,V>   // tách thành hai nửa (K: Clone, V: Clone)
```

### API Entry {#entry-api}

Cùng hình dạng với API entry của `Map` (`or_insert`, `or_insert_with`,
`and_modify`, `or_default`), với `where K: Clone, V: Clone` trên
các phương thức đột biến của `BTreeEntry`.

### Ví dụ — số liệu theo cửa sổ thời gian {#example-windowed-metrics}

```verum
let mut by_ts: BTreeMap<Instant, Metric> = BTreeMap.new();
// … điền dữ liệu …

let now = Instant.now();
let last_minute: List<&Metric> = by_ts
    .range((now - 1.mins())..=now)
    .map(|(_, m)| m)
    .collect();

let recent_total: Float = last_minute.iter().map(|m| m.value).sum();
```

### Hướng dẫn lựa chọn {#choice-guide}

| Nhu cầu | Dùng |
|---|---|
| tra cứu khóa, thứ tự bất kỳ | `Map<K,V>` (băm) |
| tra cứu khóa **+** duyệt có thứ tự | `BTreeMap<K,V>` |
| kiểm tra thành viên tập hợp, thứ tự bất kỳ | `Set<T>` |
| kiểm tra thành viên tập hợp **+** duyệt có thứ tự / truy vấn khoảng | `BTreeSet<T>` |
| hàng đợi FIFO/LIFO | `Deque<T>` |
| hàng đợi ưu tiên | `BinaryHeap<T>` (hoặc bọc trong `Reverse` cho min-heap) |
| "chỉ là một danh sách" | `List<T>` |

---

## Tiện ích lát cắt (`slice.vr`) {#slice-utilities-slice-vr}

> **Trạng thái: một phần (partial)**.
> `&[T]` là kiểu ở mức mã nguồn cho góc nhìn mượn của một đoạn liên tiếp
> các `T`, nhưng tại runtime VBC các bộ nhận lát cắt dùng chung loại runtime `List`,
> nên các phương thức khai báo trong `implement<T> [T] { ... }` mà không đồng thời
> có mặt trên `List<T>` sẽ điều phối qua `CallM` và có thể thất bại với lỗi
> `method 'List.<name>' not found`. Bề mặt đang hoạt động — các phương thức
> có cài đặt `List<T>` song song — đã được kiểm thử tuân thủ
> dưới `--interp`:
>
> | Phương thức | Tuân thủ |
> |---|---|
> | `len`, `is_empty`, `first`, `last`, `get` | được hỗ trợ |
> | `slice(a,b)`, `slice_from`, `slice_to`, `split_at` | được hỗ trợ |
> | `min`, `max`, `contains` | được hỗ trợ |
> | `iter()` → `SliceIter.next()` | được hỗ trợ |
>
> Các phương thức chỉ có trên lát cắt — `eq_slice`, `cmp_slice`, `to_list`,
> `binary_search`, `partition_point`, `position` / `rposition`,
> `is_sorted`, `starts_with` / `ends_with` — vẫn bị hạn chế vì `&[T]`
> dùng chung loại điều phối runtime `List` tại các vị trí gọi đó.

`&[T]` là kiểu dùng chung cho "góc nhìn mượn của một đoạn liên tiếp các
`T`". Mọi phép `.iter()` và lập chỉ mục của bộ sưu tập đều trả về lát cắt khi
phù hợp.

```verum
s.len()  s.is_empty()
s.first() / s.last() / s.split_first() / s.split_last()
s.iter() / s.iter_mut()
s.chunks(n) / s.chunks_exact(n)
s.windows(n)                     // trượt, kích thước n, Windows<T>
s.split_at(i) -> (&[T], &[T])
s.split(|x| pred(x))             // trình duyệt các lát cắt con
s.partition_point(|x| pred(x))
s.binary_search(&v)              // T: Ord
s.contains(&v) -> Bool           // T: Eq
s.starts_with(prefix) / s.ends_with(suffix)     // prefix/suffix: &[T]
s.as_ptr() -> &unsafe T          // cầu nối unsafe (không có as_mut_ptr trên [T])
```

`List<T>.as_slice()` và `List<T>.as_mut_slice()` cho bạn `&[T]` /
`&mut [T]` để tương tác với các hàm nhận lát cắt.

### Hoán đổi phần tử qua một phép tách {#exchanging-elements-across-a-split}

Đối với một lát cắt khả biến, `split_at_mut(middle)` trả về phần đứng trước `middle`
và phần bắt đầu từ đó. Hai phần đều mượn cùng một đối tượng sở hữu. Một phần tử
từ mỗi phần có thể được truyền vào `swap` trong cùng một lời gọi. Tách tại 0
làm phần đầu rỗng. Tách tại độ dài làm phần thứ hai rỗng.

```verum
mount core.base.memory.{swap as exchange};
mount core.collections.slice;

fn exchange_elements(values: &mut [Int], middle: Int, left_index: Int, right_index: Int) {
    let (left, right) = values.split_at_mut(middle);
    exchange(&mut left[left_index], &mut right[right_index]);
}
```

Một lát cắt cũng có phương thức `swap(a, b)`. Cả hai chỉ mục đều tính tương đối theo
lát cắt đó. Hai chỉ mục bằng nhau giữ nguyên phần tử tại chỗ, và bất kỳ chỉ mục nào nằm ngoài
lát cắt sẽ kích hoạt một khẳng định biên.

### Tìm kiếm và sắp xếp các lát cắt mượn {#searching-and-ordering-borrowed-slices}

`binary_search_by_key` nhận một truy vấn mượn và một hàm trích xuất
một khóa có thứ tự từ mỗi phần tử. Lát cắt phải được sắp xếp sẵn theo khóa đó.
Một kết quả khớp trả về `Result.Ok(index)` tại một phần tử khớp. Một kết quả trượt
trả về `Result.Err(index)` tại vị trí chèn, bao gồm cả hai đầu mút.

`sort_by` và `sort_by_key` bảo toàn thứ tự ban đầu của các phần tử bằng nhau.
Chúng so sánh các phần tử mượn và di chuyển chúng bằng cách hoán đổi, nên các phần tử
và khóa affine có thể tham gia. Vùng lưu trữ tạm thời của chúng tỷ lệ thuận với
độ dài lát cắt và lưu giữ các vị trí số nguyên.

```verum
mount core.collections.slice.*;

fn decade(element: &Int) -> Int { *element / 10 }

fn main() -> Int {
    let mut rows: List<Int> = [31, 9, 30, 51];
    rows.as_mut_slice().sort_by_key(decade);
    let values = rows.as_slice();
    let target = 3;
    match values.binary_search_by_key(&target, decade) {
        Result.Ok(index) => {
            if (index == 1 || index == 2) && values[1] == 31 && values[2] == 30 {
                0
            } else { 1 }
        },
        Result.Err(_) => 1,
    }
}
```

`fill` mượn nguồn cho của nó và sao chép (`clone`) nó vào từng phần tử. Một số nguyên như
`fill(42)` được mượn tự động. `copy_from` và `copy_from_slice`
yêu cầu độ dài lát cắt bằng nhau và các phần tử `Copy`.

`rows.as_slice().chunks(2)` mượn từ `rows`. Với `[11, 13, 17]`,
các lần gọi `next()` liên tiếp trả về `[11, 13]`, rồi `[17]`, rồi `Maybe.None`.
Bạn vẫn có thể đọc khối đầu tiên sau khi đã lấy khối thứ hai trong khi `rows`
vẫn còn sống. Trình thông dịch cũng trả về khối chính xác đầu tiên, cửa sổ
trượt đầu tiên hoặc mảnh phân tách bởi vị từ đầu tiên.
Trên macOS, quá trình biên dịch gốc cũng có thể từ chối đích phương thức lát cắt cho
`binary_search_by_key` hoặc lời gọi bộ so sánh trong `sort_by`.

---

## Tóm tắt cài đặt {#implementation-summary}

| Bộ sưu tập | Cài đặt mặc định | Ghi chú |
|---|---|---|
| `List<T>` | bộ đệm liên tiếp có thể tăng trưởng, hệ số = 2 | có thể ghi đè bằng `@repr(contiguous, growth = N)` |
| `Map<K,V>` | dò tìm Robin Hood trong mã nguồn; vùng lưu trữ trình thông dịch riêng | Xem [Hỗ trợ Map](#map-support); mã nguồn và trình thông dịch dùng biểu diễn mục khác nhau. |
| `Set<T>` | `Map<T, ()>` dò tìm Robin Hood | lớp bọc mỏng trên `Map<T, ()>`; kế thừa `Eq` và `Hash` không phụ thuộc thứ tự |
| `Multiset<T>` | `Map<T, Int>` dò tìm Robin Hood | lưu đệm tổng `cardinality()` và số lượng phân biệt `distinct_len()` |
| `BTreeMap<K,V>` | B-tree bậc tối thiểu 6 | tối đa mười một khóa mỗi nút |
| `BTreeSet<T>` | `BTreeMap<T, ()>` | sắp xếp theo `T: Ord` |
| `BinaryHeap<T>` | heap nhị phân lưu trên mảng | bố cục nhị phân |
| `Deque<T>` | bộ đệm vòng | phép xoay chỉ cập nhật con trỏ |

## So sánh độ phức tạp {#complexity-comparison}

| Bộ sưu tập | Tra cứu / Truy cập | Chèn | Xóa | Đẩy / Lấy hai đầu | Duyệt có thứ tự |
|---|---|---|---|---|---|
| `List<T>` | `O(1)` theo chỉ mục; `O(n)` tìm kiếm | `O(1)`* cuối, `O(n)` giữa | `O(1)` cuối / `swap_remove`, `O(n)` giữ thứ tự | `O(1)`* cuối, `O(n)` đầu | Thứ tự chỉ mục |
| `Deque<T>` | `O(1)` theo chỉ mục | `O(1)`* đầu/cuối, `O(n)` giữa | `O(1)` đầu/cuối, `O(n)` giữa | `O(1)`* cả hai đầu | Thứ tự chèn / hàng đợi |
| `Map<K, V>` | `O(1)` trung bình | `O(1)`* trung bình | `O(1)` trung bình | — | Không xác định |
| `Set<T>` | `O(1)` trung bình | `O(1)`* trung bình | `O(1)` trung bình | — | Không xác định |
| `Multiset<T>` | `O(1)` trung bình | `O(1)`* trung bình | `O(1)` trung bình | — | Không xác định |
| `BTreeMap<K, V>` / `BTreeSet<T>` | `O(log n)` | `O(log n)` | `O(log n)` | `O(log n)` nhỏ nhất/lớn nhất (`pop_first`/`pop_last`) | Thứ tự `Ord` tăng dần |
| `BinaryHeap<T>` / `MinHeap<T>` | `O(1)` xem phần tử lớn nhất/nhỏ nhất | `O(log n)` | `O(log n)` lấy phần tử lớn nhất/nhỏ nhất | `O(log n)` | Qua `drain_sorted` / `into_sorted_list` (`O(n log n)`) |
| `LruCache<K, V>` | `O(1)` trung bình | `O(1)` trung bình | `O(1)` trung bình | `O(1)` đẩy ra theo LRU | Thứ tự vừa dùng gần nhất |
| `Trie<V>` | `O(\|key\|)` byte | `O(\|key\|)` byte | `O(\|key\|)` byte | — | Duyệt tiền tố |
| `UnionFindInt` / `UnionFind<T>` | `O(α(n))`* (`find`), `O(log n)` (`representative`) | `O(1)` | — | — | — |
| `AliasSampler` | `O(1)` mỗi lượt rút có trọng số | `O(n)` dựng bảng (`from_weights`) | — | — | — |

*\* Độ phức tạp khấu hao qua các lần đổi kích thước hoặc các bước nén đường đi.*

---

## Bộ nhớ đệm {#caches}

### `LruCache<K, V>` {#lrucache}

Chèn một khóa bằng nhau sẽ thay thế giá trị của nó và trả về giá trị trước đó.
`get(&mut self, key: &K) -> Maybe<V>` đưa mục khớp lên vị trí vừa sử dụng gần
nhất và trả về một bản sao có sở hữu (yêu cầu `V: Clone`).
`get_mut(&mut self, @noescape key: &K) -> Maybe<&mut V>` tương tự đánh dấu một
khóa có mặt là vừa sử dụng gần nhất và cập nhật `hits()` / `misses()`, nhưng
mượn khả biến trực tiếp giá trị đang lưu tại chỗ mà không cần `V: Clone` —
phù hợp cho việc cập nhật tại chỗ hoặc các giá trị có trạng thái không phải `Clone`
(ràng buộc `@noescape` trên khóa giữ cho `&mut V` trả về chỉ gắn với `&mut self`;
hãy kết thúc phép mượn trước khi đột biến bộ nhớ đệm qua `insert`, `remove`
hoặc `clear`).
`peek` giữ nguyên vị trí của mục và trả về một bản sao có sở hữu (`V: Clone`).
Khóa yêu cầu `Hash + Eq`. `remove` chuyển giao giá trị đang lưu cho bên gọi,
bao gồm cả các giá trị affine.

```verum
mount core.collections.lru.LruCache;

fn main() -> Int {
    let mut cache: LruCache<Int, Int> = LruCache.new(2);
    cache.insert(10, 100);
    cache.insert(20, 200);
    if let Maybe.Some(slot) = cache.get_mut(&10) {
        *slot += 5;
    }
    let value = cache.get(&10).unwrap_or(-1);
    cache.insert(30, 300);
    if value == 105 && !cache.contains(&20) && cache.stats().evicted() == 1_u64 {
        0
    } else { 1 }
}
```

`stats()` cung cấp các bộ đếm chỉ đọc `size()`, `hits()`, `misses()` và
`evicted()`. Cả hai bộ nhớ đệm đều kẹp dung lượng nhỏ hơn một lên thành một
và bảo toàn bộ đếm của chúng qua `clear()`.

### `TtlCache<K, V>` {#ttlcache}

`TtlCacheConfig.new(capacity, default_ttl)` thiết lập dung lượng và
thời gian sống mặc định. `insert_with_ttl` thiết lập thời gian sống riêng cho từng mục.
`get` kiểm tra mốc hết hạn đơn điệu và trả về tham chiếu tới giá trị đang lưu
trong khi mục còn sống. Hãy gán truy vấn vào biến trước khi giữ một `Maybe<&V>` có kiểu
tường minh, và kết thúc việc dùng tham chiếu trước khi đột biến bộ nhớ đệm.

```verum
mount core.collections.ttl_cache.{TtlCache, TtlCacheConfig};
mount core.time.duration.Duration;

fn main() -> Int {
    let config = TtlCacheConfig.new(2, Duration.from_secs(300));
    let mut cache: TtlCache<Int, Int> = TtlCache.new(config);
    cache.insert(10, 100);
    cache.insert_with_ttl(20, 200, Duration.zero());
    let removed = cache.purge_expired();
    let query = 10;
    let found = match cache.get(&query) {
        Maybe.Some(value) => *value,
        Maybe.None => -1,
    };
    if removed == 1 && found == 100 { 0 } else { 1 }
}
```

`purge_expired()` trả về số mục đã bị xóa. Một lần tra cứu hoặc
dọn sạch xóa một mục hết hạn sẽ tăng `expired()`. Việc đẩy ra do đầy dung lượng
sẽ tăng `evicted()`. Các thống kê còn lại dùng cùng các
bộ truy cập như `LruCache`.

Trên bản dựng gốc macOS, lần `insert(5, 19)` đầu tiên hoàn tất ở cả hai
bộ nhớ đệm và LRU báo kích thước bằng một. Lần `get(&5)` kế tiếp có thể
cho kết quả sai ở một trong hai bộ nhớ đệm. Trình thông dịch lấy lại được 19
từ cả hai.

---

## Phác thảo xác suất {#probabilistic-sketches}

Bộ ba Bloom / HLL / Count-Min — câu trả lời dùng bộ nhớ giới hạn cho
"X có ở đó không?", "có bao nhiêu phần tử phân biệt?", "bao nhiêu lần?". Mỗi phác thảo dùng
hàm băm có khóa HMAC-SHA256 được gieo mầm bằng khóa CSPRNG riêng cho từng bộ lọc thông qua
`core.random.secure.fill_secure`, nên đầu vào đối kháng không thể làm sai lệch vượt quá
cận sai số lý thuyết.

### `BloomFilter` {#bloomfilter}

```verum
let mut bf = BloomFilter.with_target(
    100_000,   // số mục kỳ vọng
    1000,      // tỷ lệ dương tính giả mục tiêu × 1,000,000 (0.1%)
);

bf.insert(key);
if bf.contains(key) { ... }
let was_present = bf.check_and_set(key);   // kiểm tra và đặt nguyên tử
bf.clear();                                 // tạo khóa HMAC mới
```

Băm kép Kirsch-Mitzenmacher: một lời gọi HMAC → hai nửa 64-bit
→ k vị trí dò qua `h1 + i × h2 mod m`. Thao tác
điển hình: ~150 ns đầu-cuối.

### `HyperLogLog` {#hyperloglog}

```verum
let mut hll = HyperLogLog.new(DEFAULT_PRECISION);   // p=14 ≈ 12 KiB, sai số 0.81%
hll.add(b"user:alice");
hll.add(b"user:bob");
let approx_distinct: UInt64 = hll.estimate();

// Các phác thảo có thể gộp giữa nhiều tiến trình dùng chung một khóa 32-byte.
let merged = HyperLogLog.new_with_key(p, shared_key);
merged.merge(&other)?;
```

Flajolet và cộng sự 2007 kèm hiệu chỉnh đếm tuyến tính ở dải nhỏ.
Độ chính xác `p ∈ [MIN_PRECISION, MAX_PRECISION]` (`4..=16`) điều khiển
bộ nhớ và độ chính xác; `DEFAULT_PRECISION` (`14`) khớp với mặc định
`PFCOUNT` của Redis.

### `CountMinSketch` {#countminsketch}

```verum
let mut cms = CountMinSketch.with_target(0.001, 0.001);
// ≤ 0.1% sai số (ε) ở độ tin cậy 99.9% (1 - δ) — 76 KiB.

cms.add(b"user:alice");
cms.add_n(b"bulk-import", 500);
let upper_bound = cms.estimate(b"user:alice");   // có thể báo dư nhưng không bao giờ báo thiếu
```

Cormode & Muthukrishnan 2005. Độ rộng w = ⌈e / ε⌉, độ sâu d =
⌈ln(1/δ)⌉. Các ô `UInt32` bão hòa — không tràn số quay vòng ngay cả với các mục
nóng vượt quá 4 tỷ lượt quan sát.

### `Reservoir<T>` {#reservoir}

`Reservoir.new(k)` kẹp dung lượng lên tối thiểu là một. `offer(item)` giữ lại
`capacity()` mục đầu tiên. Khi đã đầy, nó rút một hạng không thiên lệch từ
nguồn ngẫu nhiên của hệ điều hành. Khi hạng nhỏ hơn dung lượng, mục mới
thay thế khe đó. Giá trị trả về cho biết lượt chào này có giữ lại
mục hay không. Sau khi quan sát `n` mục, mỗi mục có xác suất được giữ là
`min(1, capacity / n)`.

```verum
mount core.collections.reservoir.Reservoir;

fn main() -> Int {
    let mut sample: Reservoir<Int> = Reservoir.new(1);
    if !sample.offer(17) { return 1; }
    let retained = sample.offer(33);
    let rows = sample.take();
    if (retained && rows[0] == 33) || (!retained && rows[0] == 17) { 0 } else { 1 }
}
```

`len()` đếm số mẫu đang giữ lại và `seen()` đếm số lần gọi được chấp nhận tới
`offer`, bao gồm cả các lần gọi đã loại bỏ đầu vào. Bộ đếm hỗ trợ
toàn bộ dải `UInt64`. Việc đưa thêm một mục sau `UInt64.MAX` lượt quan sát
sẽ panic trước khi mẫu thay đổi.

`reset()` hủy các phần tử đang giữ, bảo toàn dung lượng và đặt lại bộ đếm
về không. `take()` tiêu thụ bể chứa và chuyển các mẫu của nó, bao gồm
cả các bản ghi affine, vào một `List<T>` có sở hữu. Các phần tử mẫu không cần `Clone`.

---

## `ConsistentHashRing` {#consistenthashring}

```verum
let mut ring = ConsistentHashRing.new();    // mặc định 160 nút ảo (Ketama)
ring.add_node(Text.from("cache-a"));
ring.add_node(Text.from("cache-b"));
ring.add_node(Text.from("cache-c"));

let primary: Maybe<Text> = ring.node_for_key(b"session:42");
let replicas: List<Text> = ring.nodes_for_key(b"key", 3);
```

Suy dẫn vị trí tương thích Ketama — các vị trí nút ảo
là `sha256(node_name + "-" + decimal(vnode_idx))[..8]` dưới dạng `UInt64`
little-endian. Tương thích mức dây truyền với memcached Ketama, Redis ring_hash,
bộ cân bằng tải `ring_hash` của Envoy.

Thêm/xóa một nút chỉ làm dịch chuyển `key_count / node_count`
mục (tính chất băm nhất quán). `nodes_for_key(key, N)`
trả về N nút phân biệt theo thứ tự ưu tiên — nút chính trước,
rồi đến các bản sao.

---

## `AliasSampler` — lấy mẫu có trọng số O(1) (`core.collections.alias_sampler`) {#aliassampler-o-1-weighted-sampling-core-collections-aliassampler}

Phương pháp bí danh Walker (được dựng bằng thuật toán hai hàng đợi `O(n)` của Vose) rút các chỉ mục rời rạc từ những trọng số không âm hữu hạn tùy ý trong thời gian `O(1)` cho mỗi lượt rút bằng entropy CSPRNG (`random_u64` kèm lấy mẫu loại bỏ để triệt tiêu độ lệch modulo). Hãy mount tường minh từ `core.collections.alias_sampler` (không tái xuất tại `core.collections`).

```verum
public type AliasError is
    | EmptyWeights
    | NonFiniteWeight(Int)
    | NegativeWeight(Int);

public type AliasSampler is { /* bảng xác suất + bảng bí danh */ };

implement AliasSampler {
    public fn from_weights(weights: &[Float]) -> Result<AliasSampler, AliasError>;
    public fn sample(&self) -> Int;                           // chỉ mục trong 0..self.len()
    public fn sample_from<T: Clone>(&self, items: &[T]) -> T; // bản sao của phần tử được rút
    public fn len(&self) -> Int;
}
```

`AliasError` cài đặt `Display`, `Debug`, `PartialEq`, và `Eq`. Các trọng số có thể chưa chuẩn hóa; trọng số bằng 0 không bao giờ được rút, trong khi lát cắt rỗng hoặc véc-tơ toàn trọng số 0 trả về `AliasError.EmptyWeights`.

```verum
mount core.collections.alias_sampler.{AliasSampler, AliasError};

fn pick_backend() -> Result<Text, AliasError> {
    let weights: [Float; 3] = [1.0, 3.0, 6.0];
    let sampler = AliasSampler.from_weights(&weights[..])?;
    let backends: [Text; 3] = ["canary".clone(), "eu-west".clone(), "us-east".clone()];
    Result.Ok(sampler.sample_from(&backends[..]))
}
```

:::note{title="Trạng thái tuân thủ hiện tại"}
`core.collections.alias_sampler` mang trạng thái **partial** trong danh mục tuân thủ: các bộ kiểm thử đơn vị, thuộc tính, tích hợp và hồi quy vượt qua dưới trình thông dịch (các biến thể `AliasError` và siêu dữ liệu bộ lấy mẫu), trong khi tính tương đương AOT gốc rộng hơn vẫn được theo dõi riêng.
:::

---

## `UnionFindInt` và `UnionFind<T>` — Tập hợp rời rạc {#unionfindint-and-unionfind-disjoint-set-union}

Dùng rừng tập hợp rời rạc để theo dõi các thành phần liên thông khi các cạnh xuất hiện. Một phép hợp nhất thành công sẽ gộp hai thành phần. Lặp lại phép hợp nhất đó trả về `false`. Các truy vấn có thể xác định tư cách thành viên, kích thước thành phần, hoặc phần tử đại diện chung của mọi thành viên.

### Khóa số nguyên dày đặc {#dense-integer-keys}

`UnionFindInt.new(n)` tạo một thành phần cho mỗi số nguyên trong `0..n`. Một lượt mượn dùng chung có thể kiểm tra rừng bằng `representative`. Với một lượt mượn độc quyền, `find` cũng nén đường đi, giúp các truy vấn sau rẻ hơn.

```verum
mount core.collections.union_find.UnionFindInt;

fn connected(forest: &UnionFindInt, left: Int, right: Int) -> Bool {
    forest.representative(left) == forest.representative(right)
}

fn main() -> Int {
    let mut forest = UnionFindInt.new(4);
    assert(forest.union(0, 1));
    assert(forest.union(2, 3));
    assert(!connected(&forest, 0, 3));
    assert(forest.union(1, 2));
    assert(connected(&forest, 0, 3));
    assert(forest.component_size(3) == 4);
    forest.clear();
    assert(forest.component_count() == 4);
    0
}
```

### Khóa tổng quát {#generic-keys}

`UnionFind<T>` chấp nhận các khóa cài đặt `Hash` và `Eq`. Nó lưu mỗi khóa phân biệt một lần và giải quyết xung đột giá trị băm bằng phép bằng. Một rừng số nguyên dày đặc theo dõi các thành phần. Chỉ có `find`, vốn trả về khóa có sở hữu, mới yêu cầu `T: Clone`.

```verum
mount core.collections.union_find.UnionFind;

fn main() -> Int {
    let mut forest: UnionFind<Int> = UnionFind.new();
    forest.make(41);
    forest.make(41);
    assert(forest.len() == 1);
    assert(forest.union(41, 93));
    assert(forest.same_set(&41, &93));
    assert(forest.component_count() == 1);
    assert(forest.find(&41) == forest.find(&93));
    assert(forest.component_size(&500) == 1);
    assert(forest.len() == 2);
    0
}
```

`make` đăng ký một khóa và `union` đăng ký cả hai đầu mút. Các truy vấn coi một khóa chưa đăng ký là một tập đơn của chính nó và giữ nguyên số lượng khóa đã đăng ký không đổi. Phần tử đại diện có thể thay đổi sau một phép hợp nhất. Hãy dùng `same_set` để kiểm tra cùng tập hợp.

### Chi phí phép toán {#operation-costs}

| Phép toán | Rừng dày đặc |
| --- | --- |
| `representative` qua lượt mượn dùng chung | Trường hợp xấu nhất `O(log n)` nhờ hợp nhất theo hạng |
| `find`, `union`, `same_set`, `component_size` | Khấu hao `O(α(n))` với nén đường đi |
| `len`, `component_count` | `O(1)` |
| `clear` trên `UnionFindInt` | `O(n)` |

Các phép toán tổng quát cũng băm từng khóa được truy vấn và so sánh các khóa có cùng giá trị băm. Khi mọi khóa có cùng giá trị băm, một lần tra cứu có thể phải kiểm tra toàn bộ các khóa đã đăng ký.

---

## Các lỗi đang mở trong collections {#open-defects-in-collections}

Các kiểm chứng đối chứng đã ghi nhận trên ánh xạ có dữ liệu xác định ba họ lỗi.
Những kết quả này áp dụng cho bề mặt trình thông dịch đã kiểm thử; chúng không
thiết lập phạm vi hỗ trợ gốc hoàn chỉnh.

| Lỗi | Nơi biểu hiện | Bằng chứng |
|---|---|---|
| Truy cập theo bố cục mã nguồn có thể thất bại: `entry`, `get_key_value`, `get_or_default`, `remove_entry`, `into_keys`, `into_values`, `invert` | bao gồm cả ánh xạ có dữ liệu; phương thức và nhánh thực thi đều có ảnh hưởng | lỗi truy cập trường; xem [Hỗ trợ Map](#map-support) |
| `clone` và `partition` có thể bẫy lỗi (trap) | sao chép và phân hoạch một ánh xạ | giải tham chiếu null tại `Map.clone` và `Map.partition` |
| `extend` hoàn toàn không tìm thấy `next` trên bộ nhận của nó | gộp một ánh xạ vào ánh xạ khác | ánh xạ đi vào vị trí vốn kỳ vọng một trình duyệt |

`entry` cũng có một kiểm chứng thất bại trên ánh xạ có dữ liệu. Ánh xạ rỗng không phải
là lời giải thích đầy đủ cho lỗi này.

Các phép tra cứu và cập nhật cơ bản có độ bao phủ của trình thông dịch. Điều này không
thiết lập tính đúng đắn cho mọi phép toán entry, hàm hỗ trợ trình duyệt,
thay đổi dung lượng hoặc đường dẫn thực thi gốc; hãy tham khảo [Hỗ trợ Map](#map-support).

Các trình duyệt khóa và giá trị, bao gồm `keys_list()` và `values_list()`,
có độ bao phủ thực thi dưới trình thông dịch. Việc sao chép ánh xạ vẫn là một giới hạn
riêng: `Data.merge` trong `core.base.data` gọi `Map.clone` và có thể
gặp phải lỗi của nó.

### Giải pháp thay thế tạm thời {#workarounds}

`to_entries()` hoạt động bình thường, nên một phép tra cứu trả về cặp có thể là một phép lọc trên đó.
Với mã theo mẫu `entry`, hãy dùng `get` rồi `insert` khi việc tra cứu và cập nhật
tách rời phù hợp với phép toán.

### Các kiểm chứng đang hoạt động có trọng tâm {#focused-working-controls}

Những hành vi sau có các kiểm chứng thực thi riêng lẻ:

* **`Map.get` khi trượt** trả về `Maybe.None`.
* **`Map.get_mut`** trả về `Maybe.None` khi trượt và trả về tham chiếu khả biến
  khi khớp. Thay thế vô hướng và đột biến biến thể lồng nhau đều quan sát được
  qua một lần tra cứu kế tiếp dưới trình thông dịch.
* **`Map.contains_key`** trả lời `true` cho khóa có mặt và `false` cho
  khóa vắng mặt.
* **Phép bằng `Text`** trên các hằng giống hệt từng byte là `true`, và `false`
  trên các hằng khác nhau.
* **`Text.from_utf8_unchecked`** dựng một `Text` có `as_bytes().len()`
  khớp với `len()` — hai byte vào, hai byte ra.
* **`Reservoir.offer`** sử dụng entropy từ hệ điều hành do `random_u64` cung cấp.

Hãy dùng các kiểm chứng chạy được và các báo cáo kiểm toán theo từng mô-đun được liên kết để đánh giá
API và backend thực thi liên quan.

## Kiến trúc bộ sưu tập {#collection-architecture}

Độ bao phủ khác nhau giữa các mô-đun bộ sưu tập dưới trình thông dịch; bảng sau
tóm tắt các bề mặt được hỗ trợ và những giới hạn đã biết.

| Mô-đun | Trạng thái | Giới hạn đã biết |
|---|---|---|
| `lru` | ổn định | — |
| `deque` | ổn định | — |
| `reservoir` | dùng được | [Reservoir](#reservoir) mô tả việc thay thế, chuyển giao và tràn bộ đếm. |
| `toposort` | một phần | [Bộ sưu tập đồ thị](#graph-collections) mô tả thứ tự và độ bao phủ gốc trên macOS. |
| `heap` | dùng được | `Heap.into_inner` không điều phối trên bộ nhận tổng quát |
| `set` | dùng được | `into_list` và `extract_if` |
| `map` | một phần | [Hỗ trợ Map](#map-support) mô tả các giới hạn về tra cứu, đột biến, entry và trình duyệt. |
| `list` | dùng được | `List.of`, `from_elem`, `fill` và các hàm hỗ trợ xáo trộn |
| `slice` | dùng được | `position` điều phối tới sai phương thức |
| `multiset` | hạn chế | `iter()` không điều phối qua lớp bọc |
| `trie` | một phần | Trình thông dịch hỗ trợ các phép toán chính xác và tiền tố. Thực thi gốc trên macOS có giới hạn với khóa mảng cố định và tra cứu tiền tố dài nhất. [Trie byte](#byte-trie) |
| `btree` | một phần | Trình thông dịch hỗ trợ chèn, tra cứu khả biến, xóa các mục đang lưu và trích xuất ở cả hai đầu qua các lần tách và gộp nút. Thực thi gốc trên macOS có thể lỗi bộ nhớ trong chương trình làm tăng trưởng ánh xạ qua nhiều lần tách nút. |
| `bloom` / `hyperloglog` / `count_min` | hạn chế | hàm hỗ trợ băm mà chúng dùng chung không phân giải được qua ranh giới mô-đun |
| `alias_sampler` | hạn chế | việc khởi tạo bị chặn bởi cùng lỗi phân giải đó |

Ba cấu trúc xác suất và `alias_sampler` dùng chung một nguyên nhân:
một lời gọi vượt qua ranh giới mô-đun được phân giải bằng mã số định danh trong nội bộ
mô-đun tạo ra nó, nên một thân hàm thư viện chuẩn được chạm tới gián tiếp — một mô-đun gốc
mà chương trình không bao giờ `mount` trực tiếp — có thể rơi nhầm vào một hàm
không liên quan. Cả bốn đều có chung giới hạn phân giải lời gọi liên mô-đun đó.

---

## Xem thêm {#see-also}

- **[base](/vi/docs/stdlib/base)** — giao thức `Iterator` và các bộ thích ứng.
- **[text](/vi/docs/stdlib/text)** — `Text` (về ngữ nghĩa là "bộ sưu tập các vô hướng Unicode").
- **[math](/vi/docs/stdlib/math)** — véc-tơ bit độ rộng cố định (`core.math.bitvec.BitVec`) và các bộ sưu tập toán học.
- **[sync](/vi/docs/stdlib/sync)** — các lớp bọc có khóa (`Mutex<List<T>>`, v.v.).
- **[Ngôn ngữ → mẫu](/vi/docs/language/patterns)** — mẫu lát cắt, mẫu bản ghi, mẫu phần còn lại trên các kiểu này.
