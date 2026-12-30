---
sidebar_position: 6
title: logic
description: "Logic hình thái (Kripke), logic tuyến tính và logic phân tách — siêu lý thuyết đằng sau kiểu phiên, quyền năng, bổ từ affine và suy luận hình dạng heap."
status: partial
status_detail: "core-tests/logic/linear ổn định dưới trình thông dịch; core-tests/logic/kripke và core-tests/logic/separation có độ bao phủ trình thông dịch một phần; tính tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/logic"
canonicalSha256: "9f6bde067f14e3fc"
slug: "/vi/docs/stdlib/logic"
---

# `core.logic` — Logic hình thái, tuyến tính và phân tách {#core-logic-modal-and-linear-logic}

Các đại số hạng thức cho ba hệ thống logic được dùng làm siêu lý thuyết của Verum:

- **Logic hình thái Kripke** (`kripke.vr`) — các thế giới, quan hệ khả đạt,
  các toán tử hình thái `□ / ◇`. Được dùng để suy luận về các thuộc tính phụ thuộc trạng thái
  và bởi bộ kiểm chứng bảo mật/quyền năng.
- **Logic tuyến tính** (`linear.vr`) — các phép nối nhân / cộng /
  mũ. Được dùng cho các phân tích tính tuyến tính, kiểu phiên
  và các bổ từ affine / tuyến tính.
- **Logic phân tách** (`separation.vr`) — các mệnh đề có hình dạng heap,
  phép hội phân tách, bộ ba Hoare và các tầng quyền năng heap cho
  kiểm chứng có trạng thái.

Hầu hết mã người dùng không bao giờ nhập trực tiếp mô-đun này. Các mô-đun này tồn tại
để chính các *đặc tả* mà trình biên dịch Verum dựa vào được
biểu diễn bằng Verum, có thể được trình biên dịch chứng minh và sẵn sàng cho
mã người dùng nặng về chứng minh muốn suy luận về các hệ thống này.

| Tệp             | Nội dung bên trong                                                                                |
|-----------------|---------------------------------------------------------------------------------------------------|
| `kripke.vr`     | `World`, `KripkeEdge`, `KripkeFrame`, `ModalForm`, `WorldFact`, `Valuation`, `evaluate`, các vị từ khung, các hàm trợ giúp góc nhìn đồ thị |
| `linear.vr`     | `LinForm`, các hàm tạo thông minh, các vị từ cấu trúc, bộ chuẩn hóa NNF, các tiện ích cấu trúc    |
| `separation.vr` | `HeapPredicate`, `HoareTriple`, `Capability`, các hàm tạo thông minh, các vị từ phân loại         |

### Chọn mô-đun con logic {#choosing-a-logic}

| Mô-đun con | Phép nối / Đối tượng cốt lõi | Mục đích sử dụng chính trong Verum |
|---|---|---|
| `core.logic.kripke` | `World`, `KripkeFrame`, `□` (`modal_box`), `◇` (`modal_diamond`) | Các thuộc tính phụ thuộc trạng thái, khả năng truy cập quyền năng, các tiên đề khung hình thái |
| `core.logic.linear` | `LinForm` (`⊗`, `⅋`, `&`, `⊕`, `!`, `?`, phủ định tuyến tính) | Tiêu thụ tài nguyên, suy luận `affine`/`linear`, kiểu phiên |
| `core.logic.separation` | `HeapPredicate` (`emp`, `↦`, `∗`), `HoareTriple`, `Capability` | Các vùng heap rời nhau, quyền sở hữu con trỏ, kiểm chứng có trạng thái |

## Bắt đầu nhanh {#quick-start}

```verum
mount core.logic.kripke.{
    world, edge, frame, world_fact, valuation,
    modal_atom, modal_box, modal_diamond, evaluate,
};

fn main() {
    let w0 = world("w0");
    let w1 = world("w1");
    let f = frame([w0.clone(), w1.clone()], [edge(w0.clone(), w1.clone())]);
    let v = valuation([world_fact(&w1, "p", true)]);

    assert(evaluate(&modal_diamond(modal_atom("p")), &f, &v, &w0));
    assert(evaluate(&modal_box(modal_atom("p")), &f, &v, &w0));
}
```

---

## Ngữ nghĩa Kripke — `kripke.vr` {#kripke-semantics-kripke-vr}

### Khung {#frames}

```verum
public type World       is { public id: Text };
public type KripkeEdge  is { public from: World, public to: World };
public type KripkeFrame is { public worlds: List<World>, public edges: List<KripkeEdge> };

// Các hàm tạo thông minh
public fn world(id: Text) -> World;
public fn edge(from: World, to: World) -> KripkeEdge;
public fn frame(worlds: List<World>, edges: List<KripkeEdge>) -> KripkeFrame;
public fn accessible(f: &KripkeFrame, w: &World) -> List<World>;
```

Một **khung Kripke** là một tập các thế giới cùng với một quan hệ khả đạt
hai ngôi. `World`, `KripkeEdge` và `KripkeFrame` đều triển khai
`Clone`. Các công thức hình thái được đánh giá **tại một thế giới**. Mô-đun cũng
cung cấp các hàm trợ giúp chuyển đổi sang góc nhìn đồ thị (`kripke_edge_to_graph`,
`kripke_edges_as_graph` và `kripke_out_edges`) để chiếu các cạnh Kripke
thành `core.collections.graph.Edge<World, ()>`.

### Định giá {#valuations}

```verum
public type WorldFact  is { public world_id: Text, public atom: Text, public truth: Bool };
public type Valuation  is { public facts: List<WorldFact> };

public fn world_fact(w: &World, atom: Text, truth: Bool) -> WorldFact;
public fn valuation(facts: List<WorldFact>) -> Valuation;
public fn lookup(v: &Valuation, w: &World, atom: &Text) -> Bool;
```

Dùng `world_fact` để gán một giá trị chân lý cho một nguyên tử tại một thế giới cụ thể.
Một sự kiện vắng mặt được đánh giá là `false`.

### Công thức {#formulas}

```verum
public type ModalForm is
    | True
    | False
    | Atom    { public name: Text }                               // nguyên tử mệnh đề p
    | Not     { public inner: Heap<ModalForm> }                   // ¬φ
    | And     { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Or      { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Implies { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Box     { public inner: Heap<ModalForm> }                   // □φ — tất yếu
    | Diamond { public inner: Heap<ModalForm> };                  // ◇φ — khả thể

// Các hàm tạo thông minh — bọc các nút con trong Heap<ModalForm>
public fn modal_atom(name: Text) -> ModalForm;
public fn modal_not(inner: ModalForm) -> ModalForm;
public fn modal_and(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_or(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_implies(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_box(inner: ModalForm) -> ModalForm;
public fn modal_diamond(inner: ModalForm) -> ModalForm;
```

### Đánh giá {#evaluation}

```verum
public fn evaluate(
    formula: &ModalForm,
    f:       &KripkeFrame,
    v:       &Valuation,
    w:       &World,
) -> Bool;
```

- `□φ` đúng tại `w` khi và chỉ khi φ đúng tại **mọi** thế giới khả đạt từ
  `w`.
- `◇φ` đúng tại `w` khi và chỉ khi φ đúng tại **một số** thế giới khả đạt từ
  `w`.

### Các lớp khung {#frame-classes}

| Lớp | Tiên đề        | Ràng buộc khả đạt                        |
|-----|----------------|------------------------------------------|
| K   | (không có)     | Không có ràng buộc — logic hình thái cơ sở. |
| D   | □p → ◇p        | Nối tiếp — mọi thế giới đều nhìn thấy ít nhất một thế giới. |
| T   | □p → p         | Phản xạ — mọi thế giới đều tự nhìn thấy chính mình. |
| B   | p → □◇p        | Đối xứng.                                |
| 4   | □p → □□p       | Bắc cầu. S4 = T + 4.                     |
| 5   | ◇p → □◇p       | Euclid.                                  |
| S5  | (T + B + 4)    | Quan hệ tương đương — phổ quát.          |

Bộ kiểm chứng quyền năng của Verum dùng **S4** để suy luận về
bằng chứng tăng đơn điệu.

### Ví dụ {#example}

```verum
mount core.logic.kripke.{
    world, edge, frame, valuation, world_fact, modal_atom, modal_box, evaluate,
};

fn main() {
    let source = world("w0");
    let target = world("w1");
    let model = frame(
        [source.clone(), target.clone()],
        [edge(source.clone(), target.clone())],
    );
    let v = valuation([world_fact(&target, "p", true)]);
    let atom = modal_atom("p");
    let necessary = modal_box(modal_atom("p"));

    assert(evaluate(&necessary, &model, &v, &source));
    assert(!evaluate(&atom, &model, &v, &source));
    assert(evaluate(&atom, &model, &v, &target));
}
```

---

## Logic tuyến tính — `linear.vr` {#linear-logic-linear-vr}

### Các phép nối {#connectives}

```verum
public type LinForm is
    | Atom     { name: Text }                                          // nguyên tử mệnh đề
    | MTensor  { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊗ B   — hội nhân ("MTensor" để tránh đụng độ với `math.tensor.Tensor`)
    | Par      { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⅋ B   — tuyển nhân
    | With     { left: Heap<LinForm>, right: Heap<LinForm> }           // A & B   — hội cộng ("chọn một")
    | Plus     { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊕ B   — tuyển cộng ("một trong các")
    | OfCourse { inner: Heap<LinForm> }                                // !A      — hàm mũ (tái sử dụng được)
    | WhyNot   { inner: Heap<LinForm> }                                // ?A      — đối ngẫu hàm mũ
    | One                                                               // 1       — đơn vị nhân
    | Bottom                                                            // ⊥       — đơn vị của ⅋
    | Top                                                               // ⊤       — đơn vị của &
    | Zero                                                              // 0       — đơn vị của ⊕
    | Dual     { inner: Heap<LinForm> };                               // A^⊥     — phủ định tự nghịch đảo
```

---

## Hàm tạo thông minh {#smart-constructors}

```verum
public fn lin_atom(name: Text) -> LinForm;

public fn lin_tensor(a: LinForm, b: LinForm) -> LinForm;
public fn lin_par(a: LinForm, b: LinForm) -> LinForm;
public fn lin_with(a: LinForm, b: LinForm) -> LinForm;
public fn lin_plus(a: LinForm, b: LinForm) -> LinForm;

public fn lin_of_course(a: LinForm) -> LinForm;
public fn lin_why_not(a: LinForm) -> LinForm;

public fn lin_dual(a: LinForm) -> LinForm;

// Phép nối suy xuất: A ⊸ B := A^⊥ ⅋ B (kéo theo tuyến tính)
public fn lin_lolli(a: LinForm, b: LinForm) -> LinForm;
```

---

## Vị từ {#predicates}

```verum
// Đúng khi và chỉ khi f là OfCourse (!A), WhyNot (?A), hoặc Top (⊤) — cho phép
// cả làm yếu (weakening) lẫn co rút (contraction) trong logic tuyến tính cổ điển.
public fn is_unrestricted(f: LinForm) -> Bool;

// Ủy quyền cho is_unrestricted(f); phân loại cùng ba dạng đó.
public fn is_weakenable(f: LinForm) -> Bool;
```

Mặc định, một mệnh đề là **tuyến tính** (phải được dùng đúng một lần).
Trong `core.logic.linear`, cả `is_unrestricted` và `is_weakenable`
đều trả về `true` cho cùng ba dạng:
- `!A` (`OfCourse`) — hình thái mũ cho phép làm yếu và co rút.
- `?A` (`WhyNot`) — hình thái mũ đối ngẫu cho phép làm yếu và co rút.
- `⊤` (`Top`) — chân lý cộng, vốn hấp thụ mọi ngữ cảnh xung quanh.

`One` (`1`), `Bottom` (`⊥`), `Zero` (`0`), nguyên tử trần và mọi
phép nối khác đều trả về `false`.

---

## Đối ngẫu De Morgan {#de-morgan-dualities}

Logic tuyến tính có tính đối ngẫu hoàn hảo qua `(·)^⊥`:

```
(A ⊗ B)^⊥  =  A^⊥ ⅋ B^⊥
(A ⅋ B)^⊥  =  A^⊥ ⊗ B^⊥
(A & B)^⊥  =  A^⊥ ⊕ B^⊥
(A ⊕ B)^⊥  =  A^⊥ & B^⊥
(!A)^⊥     =  ?(A^⊥)
(?A)^⊥     =  !(A^⊥)
1^⊥        =  ⊥
⊥^⊥        =  1
⊤^⊥        =  0
0^⊥        =  ⊤
A^⊥⊥       =  A
```

## Bộ chuẩn hóa NNF + tiện ích cấu trúc {#nnf-normaliser-structural-utilities}

```verum
public fn lin_to_nnf(f: LinForm) -> LinForm;
public fn lin_is_nnf(f: LinForm) -> Bool;
public fn lin_eq(a: LinForm, b: LinForm) -> Bool;
public fn lin_size(f: LinForm) -> Int;
public fn lin_atom_count(f: LinForm) -> Int;
```

- `lin_to_nnf` viết lại mọi công thức về **dạng chuẩn phủ định (NNF)** —
  mọi hàm tạo `Dual` chỉ bọc một `Atom`; mọi phép nối khác
  chỉ xuất hiện với các đối số dương (không bị đối ngẫu hóa). Hàm
  áp dụng các quy tắc viết lại De Morgan / tự nghịch đảo ở trên.
  Lũy đẳng: `lin_to_nnf(lin_to_nnf(g))` ≡ `lin_to_nnf(g)`.
- `lin_is_nnf` là vị từ hậu điều kiện.
- `lin_eq` là phép bằng **cấu trúc** trên cây hàm tạo
  (`LinForm` không có biến ràng buộc). Để kiểm tra tương đương ngữ nghĩa, hãy chuẩn hóa
  cả hai vế bằng `lin_to_nnf` trước.
- `lin_size` đếm số phép nối không phải lá (mỗi phép nối hai ngôi
  đóng góp 1; mỗi hình thái một ngôi đóng góp 1; các nguyên tử /
  đơn vị đóng góp 0). Dùng làm thước đo dừng cho tìm kiếm
  chứng minh.
- `lin_atom_count` — số lượng lá `Atom`.

```verum
mount core.logic.linear.{
    lin_atom, lin_tensor, lin_dual, lin_to_nnf, lin_is_nnf,
};

fn main() {
    let f = lin_dual(lin_tensor(lin_atom("A"), lin_atom("B")));
    let g = lin_to_nnf(f);
    // g bằng lin_par(lin_dual(lin_atom("A")), lin_dual(lin_atom("B")))
    assert(lin_is_nnf(g));
}
```

## Tính hợp lệ trên khung + các vị từ tương ứng tiên đề (Kripke) {#frame-validity-axiom-correspondence-predicates-kripke}

```verum
public fn valid_in_frame(
    f: &KripkeFrame, v: &Valuation, formula: &ModalForm
) -> Bool;
public fn semantically_equivalent(
    f: &KripkeFrame, v: &Valuation, a: &ModalForm, b: &ModalForm
) -> Bool;

public fn is_serial(f: KripkeFrame) -> Bool;       // tiên đề D
public fn is_reflexive(f: KripkeFrame) -> Bool;    // tiên đề T
public fn is_transitive(f: KripkeFrame) -> Bool;   // tiên đề 4
public fn is_symmetric(f: KripkeFrame) -> Bool;    // tiên đề B
public fn is_euclidean(f: KripkeFrame) -> Bool;    // tiên đề 5
public fn is_s5(f: KripkeFrame) -> Bool;           // T + 4 + B
```

`evaluate`, `valid_in_frame` và `semantically_equivalent` mượn
công thức và mô hình (`&KripkeFrame`, `&Valuation`, `&ModalForm`), nhờ đó
cùng một công thức có thể được kiểm tra trên nhiều thế giới và so sánh với các
công thức khác. Phép bằng cấu trúc (`PartialEq` / `Eq` trên `ModalForm`)
so sánh các toán tử, nguyên tử và các nút con theo thứ tự. Tương đương
ngữ nghĩa kiểm tra các giá trị chân lý tại mọi thế giới trong mô hình được cung cấp.

`valid_in_frame` nâng phép `evaluate` theo từng thế giới thành một phán đoán
"đúng tại mọi thế giới" ở mức khung. Các vị từ thuộc tính khung
(`is_serial`, `is_reflexive`, `is_transitive`, `is_symmetric`,
`is_euclidean` và `is_s5`) nhận `KripkeFrame` theo giá trị và
tương ứng với các tiên đề hình thái trong bảng trên — kiểm tra
`is_s5(f)` (phản xạ, bắc cầu và đối xứng) xác định một mô hình
S5.

---

## Logic phân tách — `separation.vr` {#separation-logic-separation-vr}

`core.logic.separation` cung cấp bề mặt mệnh đề cho
suy luận hình dạng heap: heap rỗng (`emp`), trỏ tới đơn tử
(`addr ↦ value`), phép hội phân tách (`P ∗ Q`), phép hội
bền vững trên heap (`P ∧ Q`), mệnh đề thuần túy, vị từ đặt tên, bộ ba
Hoare và các tầng quyền năng heap.

```verum
public type HeapPredicate is
    | Emp
    | PointsTo { public addr: Text, public value: Text }
    | Sep { public lhs: Heap<HeapPredicate>, public rhs: Heap<HeapPredicate> }
    | And { public lhs: Heap<HeapPredicate>, public rhs: Heap<HeapPredicate> }
    | Pure { public prop: Text }
    | Named { public name: Text, public args: Text };

public type HoareTriple is {
    public pre: HeapPredicate,
    public command: Text,
    public post: HeapPredicate,
};

public type Capability is
    | Read
    | Write
    | Own
    | NoCap;

public fn emp() -> HeapPredicate;
public fn points_to(addr: Text, value: Text) -> HeapPredicate;
public fn sep_conj(lhs: HeapPredicate, rhs: HeapPredicate) -> HeapPredicate;
public fn heap_and(lhs: HeapPredicate, rhs: HeapPredicate) -> HeapPredicate;
public fn pure(prop: Text) -> HeapPredicate;
public fn named(name: Text, args: Text) -> HeapPredicate;

public fn is_emp(p: HeapPredicate) -> Bool;
public fn is_pure(p: HeapPredicate) -> Bool;
public fn is_separating_conjunction(p: HeapPredicate) -> Bool;

public fn hoare(pre: HeapPredicate, command: Text, post: HeapPredicate) -> HoareTriple;
public fn can_read(c: Capability) -> Bool;
public fn can_write(c: Capability) -> Bool;
public fn linear_to_separation(f: LinForm) -> Maybe<HeapPredicate>;
```

- `can_read` trả về `true` cho `Read`, `Write` và `Own`, và `false`
  cho `NoCap`. `can_write` chỉ trả về `true` cho `Write` và `Own`.
- `is_pure` trả về `true` cho `HeapPredicate.Pure` và đệ quy cho
  `HeapPredicate.And` khi cả hai vế hội đều thuần túy.
- `linear_to_separation` hiện là một hàm giữ chỗ (stub) luôn trả về
  `Maybe.None`.

```verum
mount core.logic.separation.{
    emp, points_to, sep_conj, hoare, is_emp, is_separating_conjunction,
};

fn main() {
    let pre = sep_conj(points_to("a", "av"), points_to("b", "bv"));
    let post = sep_conj(points_to("a", "bv"), points_to("b", "av"));
    let _spec = hoare(pre, "swap(a, b)", post);
    assert(is_emp(emp()));
    assert(is_separating_conjunction(sep_conj(points_to("a", "1"), points_to("b", "2"))));
}
```

---

## Liên hệ với hệ thống kiểu của Verum {#connection-to-verum-s-type-system}

- **Kiểu affine** (`type affine T is …`) tương ứng với các mệnh đề
  không có hình thái `!`/`?` nhưng có phép làm yếu (có thể loại bỏ).
- **Kiểu tuyến tính** (`type linear T is …`) tương ứng với các mệnh đề tuyến tính
  nghiêm ngặt (đúng một lần).
- **Kiểu phiên** được mã hóa thành các mệnh đề logic tuyến tính — `Send`
  trở thành `!`, `Recv` trở thành `?`, `Offer` trở thành `&`, `Select`
  trở thành `⊕`.
- **Quyền năng ngữ cảnh** (`Database with [Read]`) dùng thứ tự tập con
  do phép `&` của logic tuyến tính cảm sinh.

---

## Ví dụ {#example-1}

```verum
mount core.logic.linear.{lin_atom, lin_with, lin_dual};

fn main() {
    // Một tài nguyên có thể đọc hoặc ghi, nhưng chỉ một lần.
    let read_or_write = lin_with(
        lin_atom("ReadDB"),
        lin_atom("WriteDB"),
    );

    // Tương đương trong Verum:
    //   Database with [Read] & Database with [Write]

    // Đối ngẫu của nó: ReadDB^⊥ ⊕ WriteDB^⊥
    // ("cam kết đáp ứng hoặc một yêu cầu đọc hoặc một yêu cầu ghi")
    let _req = lin_dual(read_or_write);
}
```

---

## Xem thêm {#see-also}

- **[concurrency → kiểu phiên](/vi/docs/stdlib/concurrency#session-types-session-vr)** — cách diễn giải theo logic tuyến tính của các giao thức kênh.
- **[Ngôn ngữ → kiểu → affine](/vi/docs/language/types#affine-types)** — các bổ từ `affine` / `linear` ở mức người dùng.
