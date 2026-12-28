---
title: "Suy luận OWL 2 — phân loại, nhất quán, bao hàm"
description: "Một bản thể học kiểu Pizza nhỏ bằng Verum. Phân loại hệ thống phân cấp, kiểm tra tính nhất quán, truy vấn quan hệ bao hàm — tất cả từ cùng một nguồn mã mà nhân tin cậy kiểm tra lại."
locale: "vi"
canonicalId: "cookbook/owl2-reasoning"
canonicalSha256: "0278f80774409dc2"
slug: "/vi/docs/cookbook/owl2-reasoning"
---

# Suy luận OWL 2 — Bản thể học Pizza từ đầu đến cuối {#owl-2-reasoning-pizza-ontology-end-to-end}

Công thức này trình bày toàn bộ ngăn xếp OWL 2 trên một bản thể học cụ thể
nhỏ gọn — phiên bản tương ứng trong Verum của Manchester Pizza Ontology mà
người dùng Protégé / Pellet / HermiT đã quen thuộc từ tài liệu đào tạo. Bản
thể học nằm gọn trong một tệp, chạy qua `verum audit --owl2-classify` để
tạo ra hệ thống phân cấp lớp, và được `@verify(formal)` tiêu thụ cho các suy luận tiếp theo.

Để xem khuôn khổ nền tảng, hãy tham khảo
**[Kiểm chứng → Tích hợp OWL 2](/vi/docs/verification/owl2)**;
để xem đầy đủ họ thuộc tính, hãy tham khảo
**[stdlib → tương tác lý thuyết](/vi/docs/stdlib/theory-interop)**.

## Bắt đầu nhanh {#quick-start}

Khai báo các lớp miền được chú thích OWL 2 (`@owl2_class`, `@owl2_subclass_of`) và
chạy một vị từ miền trên các thực thể cụ thể trong `fn main()`:

```verum
@owl2_class
type FoodItem is { name: Text };

@owl2_class
@owl2_subclass_of(FoodItem)
type PizzaItem is { base: Text, toppings: List<Text> };

@owl2_class
type ToppingItem is { name: Text };

fn has_topping(p: &PizzaItem, t: &ToppingItem) -> Bool {
    p.toppings.contains(&t.name)
}

fn main() {
    let margherita = PizzaItem {
        base: "thin",
        toppings: List.from(["tomato", "mozzarella", "basil"]),
    };
    let basil = ToppingItem { name: "basil" };
    let anchovy = ToppingItem { name: "anchovy" };
    assert(has_topping(&margherita, &basil));
    assert(!has_topping(&margherita, &anchovy));
    print(f"owl2 ok: base={margherita.base}");
}
```

## Tóm tắt thuộc tính OWL 2 {#owl2-attribute-summary}

| Thuộc tính | Đối tượng áp dụng | Ý nghĩa |
|---|---|---|
| `@owl2_class` | Khai báo `type` | Khai báo một lớp có tên OWL 2 trong bản thể học |
| `@owl2_subclass_of(Parent)` | Khai báo `type` | Khẳng định quan hệ bao hàm lớp (`SubClassOf(Child, Parent)`) |
| `@owl2_disjoint_with([Other, ...])` | Khai báo `type` | Khẳng định tính rời nhau tương hỗ (`DisjointClasses`) |
| `@owl2_property(domain = D, range = R, characteristic = [...])` | Khai báo `fn` | Khai báo thuộc tính đối tượng/dữ liệu kèm miền xác định, miền giá trị và đặc trưng đại số (`Functional`, `InverseFunctional`, `Transitive`, `Symmetric`, …) |
| `@owl2_has_key([...])` | Khai báo `type` | Khai báo tiên đề khóa OWL 2 định danh các thực thể theo giá trị thuộc tính |

## 1. Bản thể học {#1-the-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// =================================================================
// Hệ thống phân cấp lớp
// =================================================================

@owl2_class
public type Food is { name: Text };

@owl2_class
@owl2_subclass_of(Food)
public type Pizza is { base: Text, toppings: List<Text> };

@owl2_class
@owl2_subclass_of(Pizza)
public type VegetarianPizza is { base: Text, toppings: List<Text> };

@owl2_class
@owl2_subclass_of(Pizza)
public type CheesyPizza is { base: Text, toppings: List<Text> };

@owl2_class
@owl2_subclass_of(VegetarianPizza)
@owl2_subclass_of(CheesyPizza)
public type Margherita is { base: Text, toppings: List<Text> };

// =================================================================
// Tính rời nhau (Disjointness)
// =================================================================

@owl2_class
@owl2_subclass_of(Pizza)
@owl2_disjoint_with([VegetarianPizza])
public type MeatPizza is { base: Text, toppings: List<Text> };

// =================================================================
// Thuộc tính
// =================================================================

@owl2_property(domain = Pizza, range = Topping,
               characteristic = [InverseFunctional])
public fn has_topping(p: Pizza, t: Topping) -> Bool {
    p.toppings.contains(&t.name)
}

@owl2_class
public type Topping is { name: Text };

@owl2_class
@owl2_subclass_of(Topping)
public type VegetarianTopping is { name: Text };

@owl2_class
@owl2_subclass_of(Topping)
@owl2_disjoint_with([VegetarianTopping])
public type MeatTopping is { name: Text };

// =================================================================
// Khóa định danh
// =================================================================

@owl2_class
@owl2_has_key(name)
public type NamedThing is { name: Text };
```

## 2. Chạy bộ phân loại {#2-run-the-classifier}

```bash
verum audit --owl2-classify
```

```text
OWL 2 classification hierarchy
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 10 class(es) and 1 property(ies).

  ▸ Classes (with full ancestor closure)
    · CheesyPizza  ⊑ Food, Pizza  — src/pizza.vr
    · Food  — src/pizza.vr
    · Margherita  ⊑ CheesyPizza, Food, Pizza, VegetarianPizza  — src/pizza.vr
    · MeatPizza  ⊑ Food, Pizza  — src/pizza.vr
    · MeatTopping  ⊑ Topping  — src/pizza.vr
    · NamedThing  HasKey=(name)  — src/pizza.vr
    · Pizza  ⊑ Food  — src/pizza.vr
    · Topping  — src/pizza.vr
    · VegetarianPizza  ⊑ Food, Pizza  — src/pizza.vr
    · VegetarianTopping  ⊑ Topping  — src/pizza.vr

  ▸ Properties
    · has_topping: Pizza → Topping  [InverseFunctional]  — src/pizza.vr
```

Bao đóng tổ tiên của `Margherita` bao gồm cả `VegetarianPizza` *lẫn*
`CheesyPizza` vì cả hai đều được khai báo là lớp cha trực tiếp — bộ
phân loại duyệt bao đóng bắc cầu một cách tất định (sắp xếp theo `BTreeMap` /
`BTreeSet` để diff thân thiện với CI). Truyền `--format json` để nhận
đầu ra có thể đọc bằng máy.

## 3. Kiểm tra tính nhất quán {#3-consistency-check}

Một vi phạm tính rời nhau/lớp con hoặc một chu trình lớp con sẽ khiến `verum audit
--owl2-classify` thất bại trực tiếp. Ví dụ, nếu một lớp tự khai báo mình
vừa là lớp con của `VegetarianPizza` vừa rời nhau với nó:

```verum
@owl2_class
@owl2_subclass_of(VegetarianPizza)
@owl2_disjoint_with([VegetarianPizza])
public type ContradictoryPizza is { base: Text, toppings: List<Text> };
```

…bộ phân loại sẽ gắn cờ mâu thuẫn và thoát với mã khác không:

```text
warning: 1 disjoint/subclass violation(s) — the ontology is inconsistent:
    · ContradictoryPizza disjoint from VegetarianPizza but ContradictoryPizza ⊑* VegetarianPizza

error: OWL 2 classification graph is inconsistent — 0 cycle(s), 1 disjoint/subclass violation(s).
```

Cùng một lượt duyệt đồ thị đó kiểm tra các chuỗi lớp con bắc cầu (ví dụ,
`A ⊑ B ⊑ C` trong đó `A` rời nhau với `C`) cũng như các chu trình lớp con
(`A ⊑* A`). Không có kiểm tra thời điểm chạy nào được sinh ra.

## 4. Truy vấn quan hệ bao hàm {#4-subsumption-query}

Vì `x is Ident` trong Verum là một phép khớp mẫu (nên một định danh không định danh
đầy đủ trên kiểu bản ghi sẽ ràng buộc một biến thay vì kiểm tra tư cách thành viên
lớp danh nghĩa OWL 2), hãy diễn đạt các kiểm tra lớp OWL 2 thông qua các vị từ
tường minh hoặc các biến thể kiểu tổng:

```verum
pure fn has_only_veg_toppings(p: &Pizza) -> Bool {
    !p.toppings.iter().any(|t| *t == "pepperoni" || *t == "ham")
}

@verify(formal)
public fn is_vegetarian(p: Pizza) -> Bool
    where ensures (result == has_only_veg_toppings(&p))
{
    has_only_veg_toppings(&p)
}
```

Lượt giải tỏa `@verify(formal)` tham vấn các tiên đề khuôn khổ OWL 2
(mã hóa SMT cho `subClassOf` / `disjointClasses`) cùng với
bộ kiểm tra kiểu mức giá trị của Verum.

## 5. `count_o` trên một miền hữu hạn {#5-counto-on-a-finite-domain}

Khi vũ trụ dữ liệu nhỏ và tường minh, `count_o` chạy tại
thời điểm kiểm chứng:

```verum
mount core.math.frameworks.owl2_fs.count.{count_o};
mount core.math.frameworks.owl2_fs.types.{Individual};

implement Individual for Pizza {
    fn is_named(self) -> Bool { true }
}

let pizzas: List<Pizza> = [margherita, four_cheese, pepperoni];

let veg_count: Int = count_o(pizzas, |p| has_only_veg_toppings(&p));
// → 2 (margherita + four_cheese)
```

`count_o<I: Individual>(domain: List<I>, pred: fn(I) -> Bool) -> Int`
yêu cầu chứng nhân miền hữu hạn (`pizzas`) tại điểm gọi — Ngữ nghĩa trực tiếp OWL 2
theo chuẩn W3C §5.6 là thế giới mở (open-world), nên Verum không
ngầm đóng vũ trụ để thực hiện suy luận lực lượng tập hợp. Hãy dùng
`assert_finite_domain` từ cùng mô-đun khi việc thiếu chứng nhân
cần thất bại rõ ràng với `E_OWL2_UNBOUNDED_COUNT`.

Đối với các truy vấn không giới hạn, `count_o_unbounded` trả về `Maybe.None`
với mã chẩn đoán `E_OWL2_UNBOUNDED_COUNT` — *trừ khi*
kiểu tinh chỉnh bao quanh mang một cận lực lượng tường minh
(ví dụ `{x : Int | x ≤ K ∧ x = count_o(_, P)}`), trong trường hợp đó
bộ kiểm chứng điều phối sang Tìm kiếm Mô hình Hữu hạn SMT (SMT Finite Model Finding) và
khôi phục số đếm từ mô hình hữu hạn tìm được. Xem
[Kiểm chứng → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)
để biết hợp đồng bộ điều phối và bốn biến thể kết quả
(`Decided` / `BoundExceeded` / `Unsupported` / `Timeout`).

## 6. Khứ hồi với Protégé / HermiT / Pellet {#6-round-trip-with-protégé-hermit-pellet}

Các khai báo `@owl2_*` của dự án có thể xuất ra Cú pháp kiểu hàm OWL 2 (OWL 2 Functional-Style Syntax)
(đường dẫn đầu ra mặc định là `certificates/owl2-fs/export.ofn`; truyền `-o` để chọn đường dẫn tệp khác):

```bash
verum export --to owl2-fs -o pizza.ofn
```

Tệp `pizza.ofn` được phát ra có thể dùng trực tiếp với Protégé, HermiT, Pellet,
ELK, FaCT++, Konclude — mọi bộ suy luận hỗ trợ OWL 2 FS.
Việc nhập ngược lại mang tính đối xứng (mặc định là `<input>.vr`, hoặc truyền `-o`):

```bash
$ verum import --from owl2-fs pizza.ofn
imported → pizza.vr
```

Sau khi nhập lại, hãy chạy `verum audit --owl2-classify` (tùy chọn kèm
`--format json`) để xác minh rằng hệ thống phân cấp phân loại và
các kiểm tra tính nhất quán khớp nhau, và chạy `verum audit --framework-axioms` để
liệt kê dấu chân phụ thuộc `@framework(owl2_fs, ...)` của dự án.

## 7. Tham chiếu chéo {#7-cross-references}

- **[Kiểm chứng → Tích hợp OWL 2](/vi/docs/verification/owl2)** —
  toàn bộ gói tiên đề khuôn khổ + bản dịch DS2HOL-1.
- **[Kiểm chứng → Tiên đề khuôn khổ](/vi/docs/verification/framework-axioms)**
  — bảng kiểm kê tiên đề khuôn khổ thư viện chuẩn dưới `core/math/frameworks/`
  mà `owl2_fs` tham gia.
- **[stdlib → tương tác lý thuyết](/vi/docs/stdlib/theory-interop)** —
  bản dịch liên khuôn khổ `bridges/owl2_to_htt.vr`.
- **[Cookbook → Công cụ CLI](/vi/docs/cookbook/cli-tool)** — đóng gói một
  ứng dụng Verum thành tệp thực thi CLI.
