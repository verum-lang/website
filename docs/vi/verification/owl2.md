---
sidebar_position: 21
title: "Tích hợp OWL 2"
description: "Tài liệu Verum: Tích hợp OWL 2."
locale: "vi"
canonicalId: "verification/owl2"
canonicalSha256: "65e01ff4efd7c498"
slug: "/vi/docs/verification/owl2"
---

# OWL 2 — Ngữ nghĩa trực tiếp + Cú pháp kiểu hàm {#owl-2-direct-semantics-functional-style-syntax}

> Verum cung cấp OWL 2 Direct Semantics dưới dạng một gói tiên đề
> framework hạng nhất. Bề mặt OWL 2 DL mà Protégé / HermiT /
> Pellet / FaCT++ / ELK / Konclude phơi bày là một thành phần công dân
> trong thư viện chuẩn của Verum — mọi toán tử từ khuyến nghị W3C
> OWL 2 Functional Style đều tồn tại dưới dạng tiên đề định danh
> `@framework(owl2_fs, "Shkotin 2019. ...")` được `verum audit --framework-axioms`
> liệt kê dưới nhóm khung `owl2_fs`.

Trang này trình bày toàn diện về ngăn xếp OWL 2. Tài liệu kết hợp
[hệ thống tiên đề framework](framework-axioms.md) (cung cấp kỷ luật
ranh giới tin cậy) với [phép chiếu tọa độ MSFS](msfs-coord.md) (định vị
OWL 2 tại `ν=1, τ=intensional` trong dàn Diakrisis).

---

## Bắt đầu nhanh {#quick-start}

Mô hình hóa một danh sách tiên đề bao hàm TBox tường minh và kiểm tra quan hệ phân cấp lớp trực tiếp trong mã Verum có thể chạy được:

```verum
/// Open-world concept subsumption check: every verified subclass relation preserves hierarchy depth.
type Subsumption is { sub_class: Text, super_class: Text };

fn is_direct_parent(axioms: &List<Subsumption>, child: &Text, parent: &Text) -> Bool {
    let mut i = 0;
    while i < axioms.len() {
        if axioms[i].sub_class == *child && axioms[i].super_class == *parent {
            return true;
        }
        i = i + 1;
    }
    false
}

fn main() {
    let tbox: List<Subsumption> = [
        Subsumption { sub_class: "Square", super_class: "Rectangle" },
        Subsumption { sub_class: "Rectangle", super_class: "Polygon" },
    ];
    let c = "Square";
    let p = "Rectangle";
    assert(is_direct_parent(&tbox, &c, &p));
    print("verification-owl2 TBox subsumption Square <= Rectangle verified");
}
```

## 1. Tại sao đưa OWL 2 vào Verum? {#1-why-owl-2-in-verum}

OWL 2 là tiêu chuẩn W3C cho kỹ thuật bản thể học (ontology) — xương sống
hình thức của SNOMED-CT (y học), Gene Ontology (sinh học), DBpedia
(tri thức bách khoa), SUMO / Cyc (suy luận thông thường đa dụng),
DOLCE / BFO (triết học về tồn tại) và FIBO (quy định tài chính).
Mọi đồ thị tri thức phổ biến đều sử dụng OWL 2 nguyên bản hoặc có hỗ trợ
xuất sang OWL 2.

Khi nhập một kho ngữ liệu OWL 2 vào trình kiểm chứng định kiểu mà không có
Verum, bạn buộc phải chọn giữa *một phép dịch viết tay* (mất mát thông tin)
và *một bộ suy luận DL hộp đen không có liên kết hình thức với lõi định kiểu*
(không thể kiểm chứng). Ngăn xếp của Verum lấp đầy cả hai khoảng trống đó:

- **Phép dịch trung thực** — mọi dẫn xuất W3C OWL 2 DS đều là một dẫn xuất
  Verum, nhờ mã hóa trực tiếp từng dòng từ
  [Shkotin 2019 (DS2HOL)](https://github.com/ashkotin/ds2hol), Bảng 1–10.
- **Ranh giới tin cậy** — dấu chân phụ thuộc OWL 2 của bất kỳ kho ngữ liệu
  nào đều được liệt kê dưới `owl2_fs` bằng `verum audit --framework-axioms`,
  tương tự như mọi framework khác của Verum.
- **Tọa độ MSFS** — các định lý OWL 2 nằm tại `(owl2_fs, ν=1, τ=intensional)`
  trong dàn Diakrisis; việc kết hợp liên framework (ví dụ: các chứng minh
  bao hàm SNOMED-CT y học gọi hạ tầng ∞-phạm trù Lurie HTT) chỉ cách một
  lời gọi `core.theory_interop.translate`.

Hai khẳng định tương ứng bổ trợ lẫn nhau cùng đồng thời đúng:

| Khẳng định | Chiều | Cách thiết lập |
|---|---|---|
| **Phép dịch trung thực** | mọi dẫn xuất OWL 2 DS ⇒ dẫn xuất Verum | mã hóa nguyên văn theo Shkotin (lưu ý rằng `bridge_round_trip_property` trong `core/theory_interop/bridges/mod.vr` là một `public axiom` được giả định, không phải định lý đã chứng minh) |
| **Tương đương Morita** | OWL 2 DS ↔ OWL 2 mã hóa trong Verum theo *cả hai* chiều | cặp cầu nối Morita thống nhất `(owl2_to_htt, htt_to_owl2)` |

Phép dịch trung thực là điều đa số người dùng cần — mọi sự kiện OWL 2
được chứng minh trong Verum đều là một sự kiện trong OWL 2. Tương đương
Morita nâng tầm khẳng định đó thành *"OWL 2 của Verum **chính là** OWL 2
sai khác một tương đương phạm trù"* thông qua hạ tầng cặp Morita thống nhất
trong `core.theory_interop.bridges`: cầu nối thuận (`owl2_to_htt.vr`)
được ghép cặp với cầu nối nghịch (`htt_to_owl2.vr`), gồm 31 điểm đánh dấu
ở mỗi chiều, đăng ký dưới tên `MORITA_PAIR_OWL2_HTT` và được kiểm toán
thông qua tiên đề tổng quát duy nhất `bridge_round_trip_property` mà mọi
cặp Morita đều dùng chung.

---

## 2. Phạm vi — Ngữ nghĩa trực tiếp, không phải Ngữ nghĩa dựa trên RDF {#2-scope-direct-semantics-not-rdf-based-semantics}

W3C phát hành hai ngữ nghĩa cho OWL 2:

- **OWL 2 Direct Semantics (DS)** — ngữ nghĩa lý thuyết mô hình mà mọi bộ
  suy luận phổ biến đều sử dụng (HermiT, Pellet, FaCT++, ELK, Konclude).
  DS là một phân mảnh quyết định được của logic mô tả SROIQ với hồ sơ
  độ phức tạp đã biết cho từng cấu hình W3C (EL: P, QL: NL, RL: P,
  DL đầy đủ: 2NEXPTIME).
- **OWL 2 RDF-Based Semantics (RBS)** — ngữ nghĩa dựa trên đồ thị trên các
  bộ ba RDF. Không quyết định được; chủ yếu dùng cho tương tác với SPARQL.

Verum **chỉ nhắm tới DS**. Có ba lý do:

- DS mang lại tính quyết định được, khớp với thang kiểm chứng của Verum vốn
  kỳ vọng độ phức tạp dự đoán được theo từng chiến lược.
- Các bộ ba RBS không ánh xạ gọn gàng vào cấu trúc kiểu tinh chỉnh định kiểu
  của Verum nếu thiếu một tầng mô hình hóa đồ thị sẽ trùng lặp với
  `core.collections.Map<Text, Set<Text>>`.
- Shkotin 2019 — cầu nối hình thức mà Verum nhập vào — chỉ hình thức hóa
  DS; RBS không có bản hình thức hóa tương đương trong nhân.

Người dùng cần RBS (ví dụ để tương tác với SPARQL) có thể xây dựng một gói
`core.math.frameworks.owl2_rbs` tách biệt đặt trên DS; cách mã hóa ở đây
không ngăn cản điều đó, mà chỉ giữ hai ngữ nghĩa sau các điểm vào mô-đun
riêng biệt.

---

## 3. Kiến trúc ba tầng {#3-three-layer-architecture}

Tích hợp OWL 2 tách thành ba tầng rõ ràng, mỗi tầng ánh xạ vào một vị trí
kiến trúc sẵn có của Verum. OWL 2 được **nâng vào các bề mặt hiện có**
thay vì đưa thêm hạ tầng mới.

| Tầng | Mô-đun | Vai trò |
|---|---|---|
| **L1 — Framework ngữ nghĩa** | `core.math.frameworks.owl2_fs` | 65 tiên đề tin cậy `@framework(owl2_fs, ...)` (64 toán tử W3C OWL 2 FS bao phủ Bảng 1–10 của Shkotin cộng thêm `count_o_spec`) và phép toán nguyên thủy lượng từ số lượng `count_o` |
| **L2 — Thuộc tính từ vựng** | bảy thuộc tính định kiểu `Owl2*Attr` | bảo toàn từ vựng OWL 2 ở mã nguồn để khứ hồi (round-trip) giống hệt từng byte với các bộ suy luận bên ngoài |
| **L3 — Nghĩa vụ kiểm chứng** | các khai báo `theorem` + thang `@verify(...)` | kiểm tra bao hàm, phân loại, nhất quán được điều phối theo bảng định tuyến chuẩn |

### 3.1 Tầng 1 — gói framework ngữ nghĩa {#3-1-layer-1-semantic-framework-package}

`core.math.frameworks.owl2_fs` cung cấp mọi toán tử trong khuyến nghị W3C
OWL 2 FS dưới dạng tiên đề định danh:

| Mô-đun con | Shkotin §X.Y / Bảng | Toán tử |
|---|---|---|
| `types` | §Notation | Individual (loại `o`), Literal (loại `d`), tiên đề `count_o_spec` (1) |
| `count` | §21.5 | hàm `count_o` + chẩn đoán `E_OWL2_UNBOUNDED_COUNT` |
| `object_property` | §2.2.1 Bảng 1 | `ObjectInverseOf` (1) |
| `data_range` | §2.2.2 Bảng 3 | `DataIntersectionOf`, `DataUnionOf`, `DataComplementOf`, `DataOneOf`, `DatatypeRestriction` (5) |
| `class_expr` | §2.2.3 Bảng 4 | `ObjectIntersectionOf`, `ObjectUnionOf`, `ObjectComplementOf`, `ObjectOneOf`; 8 ràng buộc thuộc tính đối tượng; 9 ràng buộc thuộc tính dữ liệu; 4 ràng buộc miền giá trị phủ định (25) |
| `class_axiom` | §2.3.1 Bảng 5 | `SubClassOf`, `EquivalentClasses`, `DisjointClasses`, `DisjointUnion` (4) |
| `object_property_axiom` | §2.3.2 Bảng 6 | phân cấp + chuỗi (3) + tương đương/rời nhau (2) + miền xác định/miền giá trị (2) + 7 cờ đặc trưng = 14 |
| `data_property_axiom` | §2.3.3 Bảng 7 | Sub / Equivalent / Disjoint / Domain / Range / Functional (6) |
| `datatype_definition` | §2.3.4 Bảng 8 | `DatatypeDefinition` (1) |
| `key` | §2.3.5 Bảng 9 | `HasKey` kèm ràng buộc NAMED (1) |
| `assertion` | §2.3.6 Bảng 10 | Same / Different + 4 ABox + 2 ABox phủ định (7) |

Mỗi tiên đề là một **điểm đánh dấu ranh giới tin cậy**:

```verum
@framework(owl2_fs, "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf")
public axiom SubClassOf() -> Bool ensures true;
```

Thân tiên đề tuân theo kỷ luật trích dẫn: `verum audit --framework-axioms`
liệt kê dấu chân `owl2_fs` của bất kỳ kho ngữ liệu nào kèm theo trích dẫn bảng
Shkotin của từng tiên đề (và `--format json` xuất ra báo cáo JSON có cấu trúc
để lọc theo tên khung). Nhật ký kiểm toán ghi lại chính xác những toán tử
OWL 2 nào mà kho ngữ liệu phụ thuộc vào — không có bất kỳ phụ thuộc ẩn nào.

### 3.2 Tầng 2 — họ thuộc tính định kiểu (`Owl2*Attr`) {#3-2-layer-2-typed-attribute-family-owl2attr}

Bảy thuộc tính định kiểu bảo toàn từ vựng OWL 2 tại mã nguồn để
`verum export --to owl2-fs` thực hiện khứ hồi sạch sẽ với Protégé /
HermiT / Pellet:

```verum
@owl2_class
public type Person is { name: Text };

@owl2_subclass_of(Animal)
public type Mammal is { ... };

@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ... };

@owl2_property(domain = Person, range = Person,
               characteristic = [Symmetric, Transitive],
               inverse_of = knownBy)
public fn knows(a: Person, b: Person) -> Bool { ... }

@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

@owl2_has_key(ssn, birth_date)
public type Citizen is { ... };

@owl2_characteristic("Transitive")
public fn ancestor_of(a: Person, b: Person) -> Bool { ... }
```

| Thuộc tính | Mục đích | Điều kiện từ chối |
|---|---|---|
| `@owl2_class` | Đánh dấu một kiểu là OWL 2 Class (OWA theo W3C §5.6 — không chấp nhận tham số ngữ nghĩa) | mọi tham số đều bị từ chối |
| `@owl2_subclass_of(C)` | Quan hệ lớp con | sai số lượng tham số |
| `@owl2_disjoint_with([...])` / `@owl2_disjoint_with(...)` | Tính rời nhau | danh sách rỗng |
| `@owl2_characteristic(F)` | Một trong bảy cờ | cờ không xác định (ví dụ `Idempotent`) |
| `@owl2_property(domain, range, …)` | Thuộc tính đối tượng/dữ liệu | thiếu domain hoặc range; khóa tham số có tên không xác định |
| `@owl2_equivalent_class(C)` | Tính tương đương | sai số lượng tham số |
| `@owl2_has_key(p, …)` | Ràng buộc khóa (NAMED) | danh sách rỗng |

Mọi bộ phân tích cú pháp thuộc tính đều **từ chối** lỗi gõ nhầm thay vì âm
thầm bỏ qua — `@owl2_property(domian = Person, ...)` (gõ nhầm từ `domain`)
trả về `Maybe.None` từ bộ phân tích thuộc tính. Lượt xử lý chi tiết hóa
(elaboration) sẽ đưa `None` đó lên thành một chẩn đoán ngay tại thời điểm
phân tích cú pháp. Đây là nguyên tắc bất di bất dịch: chấp nhận âm thầm
một lỗi gõ nhầm sẽ khiến một ontology sai sót biên dịch lọt qua.

### 3.3 Tầng 3 — nghĩa vụ kiểm chứng {#3-3-layer-3-verification-obligations}

Thang `@verify` ánh xạ các tác vụ suy luận OWL 2 tới chiến lược phù hợp:

| Tác vụ OWL 2 | Chiến lược | Thứ tự ν | Lý do |
|---|---|---|---|
| Tính nhất quán của một ontology | `@verify(formal)` | ω | Tính thỏa được SMT trên phép tinh chỉnh hợp nhất |
| Phân loại (EL/QL/RL) | `@verify(fast)` | 2 | Cấu hình thời gian đa thức; giới hạn thời gian SMT có cận |
| Phân loại (DL đầy đủ) | `@verify(thorough)` | ω·2 | 2NEXPTIME; điều phối đa chiến lược (portfolio) |
| Bao hàm `C ⊑ D` | `@verify(formal)` | ω | Nghĩa vụ SMT mục tiêu đóng |
| Kiểm tra thực thể `a : C` | `@verify(fast)` khi chạy / `@verify(formal)` khi biên dịch | tùy biến | Kiểm tra tinh chỉnh thông thường |
| HasKey kèm ràng buộc NAMED | `@verify(proof)` | ω + 1 | Trường hợp bộ suy luận DL theo Shkotin §2.3.5 |
| Căn chỉnh ontology | `@verify(reliable)` | ω·2 + 1 | yêu cầu đồng thuận đa bộ giải |
| Tính mạch lạc liên bang (Noesis) | `@verify(certified)` | ω·2 + 2 | hiện thực hóa chứng chỉ + xuất |

Điều này cố định ngữ nghĩa điều phối để mã người dùng có một đích đến ổn định.

---

## 4. Giả định Thế giới Mở — ngữ nghĩa duy nhất {#4-open-world-assumption-the-only-semantics}

OWL 2 Direct Semantics mặc định là **thế giới mở (open-world)** theo định
nghĩa (W3C OWL 2 Direct Semantics §5.6): một phép diễn giải `I` là một mô hình
khi và chỉ khi nó thỏa mãn mọi tiên đề đã phát biểu; nó *không* bị bắt buộc
phải áp đặt tính đầy đủ đối với các sự kiện chưa được nêu.

Framework `owl2_fs` **chỉ hỗ trợ OWA**:

- `@owl2_class` **không** chấp nhận tham số `semantics`. Thuộc tính này
  chỉ mang dấu hiệu đánh dấu; bất kỳ tham số `semantics = ...` nào đều là
  lỗi phân tích cú pháp.
- `@owl2_property` tương tự cũng không mang cờ ngữ nghĩa nào.
- Tệp JSON kiểm toán (`verum audit --owl2-classify --format json`)
  **không** phát ra trường `"semantics"` cho từng lớp.

### 4.1 Suy luận thế giới đóng đặt ở đâu thay vào đó {#4-1-where-closed-world-reasoning-lives-instead}

Suy luận thế giới đóng trên một miền hữu hạn có tên là một năng lực bình
thường của Verum — nhưng nó nằm ở tầng **kiểu tinh chỉnh / giá trị**, không
nằm ở tầng thuộc tính OWL 2:

- **Kiểu tinh chỉnh kèm chứng cứ hữu hạn.** Người dùng có thể khai báo
  `type FinitePerson is List<Person> { is_canonical_universe(self) }`
  và định tuyến các truy vấn OWA thông qua phép tinh chỉnh của kiểu đó.
  Bao đóng được thể hiện tường minh, có chứng cứ và kiểm tra được bằng kiểm toán.
- **`count_o` + `assert_finite_domain`.** Mô-đun
  `core.math.frameworks.owl2_fs.count` mang theo một chứng cứ miền hữu hạn
  tường minh (`List<Individual>`) cho mỗi truy vấn lực lượng. Phép bao hàm
  HOL `|{y : I | P(y)}|` chỉ xác định tốt khi và chỉ khi chứng cứ được cung
  cấp; việc thiếu chứng cứ sẽ ném ra `E_OWL2_UNBOUNDED_COUNT` thay vì âm thầm
  đóng thế giới lại.

Cả hai bề mặt đều bảo toàn lập trường OWA của OWL 2 ở tầng thuộc tính
trong khi vẫn cho phép suy luận miền đóng ở nơi người dùng khẳng định
tường minh một vũ trụ hữu hạn.

### 4.2 Tại sao lập trường này mang tính chịu tải {#4-2-why-this-stance-is-load-bearing}

Ba lý do độc lập cùng nhau cố định lập trường chỉ-OWA:

1. **Tuân thủ đặc tả.** Một khẳng định `@verify(certified)` đòi hỏi phép
   diễn giải của định lý phải khớp với khung ngữ nghĩa được trích dẫn. Mọi
   mặc định CWA sẽ phá vỡ điều này: một chứng minh phía Verum cho
   `subClassOf(C, D)` được chấp nhận dưới CWA không chuyển giao được sang
   phán quyết của Pellet/HermiT, bởi Pellet/HermiT chạy theo OWA. Tính đồng
   nhất khứ hồi sẽ thất bại.
2. **Nhật ký tính đúng đắn.** `verum audit --owl2-classify` báo cáo các
   suy diễn. Việc kết xuất theo mặc định CWA sẽ gắn nhãn là đúng cho các
   suy diễn không thể chuyển giao sang bất kỳ bộ suy luận OWL 2 bên ngoài
   nào — một sự sai lệch cơ học bị phơi bày qua nhật ký kiểm toán.
3. **Tách biệt kiến trúc.** Một cờ ngữ nghĩa trên từng thuộc tính sẽ cạnh
   tranh với bộ máy kiểu tinh chỉnh sẵn có của Verum cho cùng một tác vụ
   suy luận miền đóng. Giữ chúng tách biệt giúp tầng này đi đúng vai trò
   duy nhất của nó: một giao diện đầu cuối (frontend) OWL 2 DS trung thực.

---

## 5. Lượng từ số lượng `count_o` {#5-the-counto-quantifier-of-quantity}

Shkotin 2019 giới thiệu một lượng từ số lượng `#y:o P(y)` — số lượng các
Individual OWL 2 thỏa mãn P. Verum cung cấp nó tại
`core.math.frameworks.owl2_fs.count`:

```verum
public fn count_o<I: Individual>(
    domain: List<I>,
    pred:   fn(I) -> Bool,
) -> Int;
```

Framework lựa chọn tính đúng đắn kiến thiết (người dùng cung cấp miền
đóng) thay cho tính quyết định được dạng hộp đen:

```verum
let people: List<Person> = [alice, bob, carol, dave];
let proven_count: Int = count_o(people, |p| has_passed_exam(p));
// proven_count là toàn phần — miền là hữu hạn theo cấu trúc.
```

Đối với các truy vấn không bị chặn (không có chứng cứ miền tường minh),
hàm đi kèm `count_o_unbounded` trả về `Maybe<Int>`:

```verum
match count_o_unbounded(maybe_domain, pred) {
    Maybe.Some(n) => print(f"count = {n}"),
    Maybe.None    => panic(E_OWL2_UNBOUNDED_COUNT),
}
```

Nhánh `Maybe.None` có thể được nâng cấp tự động: khi một lời gọi
`count_o_unbounded` xuất hiện bên trong một kiểu tinh chỉnh mang cận lực
lượng tường minh, trình kiểm chứng sẽ điều phối sang Tìm kiếm Mô hình Hữu
hạn (Finite Model Finding) thay vì trả về `Maybe.None`.

### 5.1 Điều phối Tìm kiếm Mô hình Hữu hạn — `count_o_dispatch` {#5-1-finite-model-finding-dispatch-countodispatch}

Khi `count_o_unbounded` được gọi với `Maybe.None` *bên trong một kiểu
tinh chỉnh mang cận lực lượng tường minh* — dạng chuẩn là
`{ x : Int | x ≤ K ∧ x = count_o(_, P) }` — trình kiểm chứng điều phối sang
Tìm kiếm Mô hình Hữu hạn thông qua một bộ điều phối chuyên biệt ở tầng SMT.

Bộ điều phối tạo một `CountOQuery` mang theo:

| Trường | Ý nghĩa |
|---|---|
| `individual_sort` | tên loại chưa diễn giải (thường là `Individual`) |
| `predicate_body` | thân SMT-LIB của vị từ `pred(y)` |
| `predicate_var` | tên biến tham số (thường là `y`) |
| `bound` | cận lực lượng — một trong `LessEq` / `Equal` / `GreaterEq` / `Range` |
| `timeout_ms` | giới hạn thời gian của bộ giải |

Nó dịch truy vấn thành một truy vấn Tìm kiếm Mô hình Hữu hạn trên loại
chưa diễn giải `Individual` có lực lượng ≤ K:

```smtlib
(declare-sort Individual 0)
(declare-fun pred_o (Individual) Bool)
(assert (forall ((y Individual)) (= (pred_o y) <predicate_body>)))
```

Bộ giải SMT liệt kê các phép diễn giải thỏa mãn; bộ điều phối trích xuất
số đếm từ định nghĩa `pred_o` của mô hình (đếm các tuyển
`(= y @Individual_<n>)`; xử lý cách viết tắt `true` / `false`; chặn tại
kích thước miền tìm được).

Kết quả phân loại thành bốn đầu ra trực giao:

| Đầu ra | Ý nghĩa |
|---------|---------|
| `Decided { count, model_smtlib, elapsed_ms }` | Đã tìm thấy một phép diễn giải hữu hạn; `count` mang tính chịu tải. |
| `BoundExceeded { bound, elapsed_ms }` | Không có mô hình nào thỏa mãn cận lực lượng — khẳng định của kiểu tinh chỉnh là sai về mặt cấu trúc; được nâng cấp thành lỗi cứng. |
| `Unsupported { reason }` | Bộ giải FMF không khả dụng, hoặc vị từ nằm ngoài phạm vi mã hóa của FMF. Bên gọi quay về ngữ nghĩa `Maybe.None`. |
| `Timeout { elapsed_ms }` | Lời gọi FMF đã dùng hết ngân sách thời gian. |

Tích hợp bộ định tuyến năng lực: một cờ trên đặc tính của mục tiêu báo hiệu
"yêu cầu tìm kiếm mô hình hữu hạn", định tuyến truy vấn tới một bộ giải có
hồ sơ năng lực bao phủ FMF. Bộ điều phối tái sử dụng mọi thành phần sẵn có
của hạ tầng SMT — kiểu truy vấn FMF và `find_finite_model` cho lời gọi bộ
giải thực tế, lỗi chuẩn "bộ giải chưa được liên kết" cho chế độ dự phòng giả
lập (stub-mode), và bộ định tuyến năng lực hiện có cho việc định tuyến.

### 5.2 Bộ nhận diện + lượt tiền xử lý của trình kiểm chứng {#5-2-recognizer-verifier-pre-pass}

Bộ điều phối được nối vào trình kiểm chứng kiểu tinh chỉnh thông qua một bộ
nhận diện duyệt AST thuần túy. Mọi vị từ tinh chỉnh đi qua trình kiểm chứng
trước hết được kiểm tra xem có khớp với dạng hội chuẩn (một phép so sánh
lực lượng trên biến tinh chỉnh + một lời gọi `count_o_unbounded(_, |y| pred(y))`)
hay không. Khi khớp, bộ nhận diện dịch thân bao đóng thông qua bộ dịch biểu
thức sang SMT-LIB sẵn có và dựng một `CountOQuery`; phán quyết của bộ điều
phối ánh xạ vào kết quả kiểm chứng:

| Kết quả bộ nhận diện / bộ điều phối | Hành động của `verify_refinement` |
|---|---|
| Mẫu khớp → `Decided { count, … }` | Trả về `Ok(ProofResult)` kèm ghi chú chứng minh `count_o_fmf: count=N`. |
| Mẫu khớp → `BoundExceeded` | Trả về `Err(SolverError("count_o_fmf: bound K cannot be satisfied — no finite model exists"))`. |
| Mẫu khớp → `Unsupported` / `Timeout` | Rơi qua nhánh SMT tiêu chuẩn (hoàn toàn mang tính bổ sung — không bao giờ chặn luồng hiện có). |
| Mẫu không khớp | Rơi qua nhánh SMT tiêu chuẩn. |

`@verify(runtime)` bỏ qua hoàn toàn lượt tiền xử lý này (bảo toàn ngữ nghĩa
"không dùng SMT, chỉ kiểm tra lúc chạy").

Ma trận mẫu của bộ nhận diện hỗ trợ:

- Mệnh đề cận trên biến tinh chỉnh ở bất kỳ dạng so sánh nào trong
  `it ≤ K`, `it < K`, `it ≥ K`, `it > K`, `it = K`. Các cận `Lt` / `Gt` được
  chuẩn hóa về `LessEq(K-1)` / `GreaterEq(K+1)`.
- Bất kỳ thứ tự đối số nào: cả `it ≤ K` và `K ≥ it` đều được nhận diện.
- Cả đường dẫn gọi không đầy đủ (`count_o_unbounded(...)` sau khi
  `mount core.math.frameworks.owl2_fs.count`) và đường dẫn gọi đầy đủ
  (`core.math.frameworks.owl2_fs.count.count_o_unbounded(...)`).
- Các phép hội lồng nhau — `(it ≤ K ∧ B) ∧ count_call`.

Các trường hợp bị từ chối được phân loại phục vụ đo lường từ xa:
`NotCountOPredicate` (không có lời gọi `count_o_unbounded`),
`NoBoundClause` (không có phép so sánh ràng buộc biến tinh chỉnh),
`UnsupportedClosure` (đối số thứ hai không phải là một bao đóng một định danh),
hoặc `UnsupportedPredicateBody` (thân không thể dịch sang SMT-LIB).

Cận lực lượng là một khẳng định ở cấp kiểu tinh chỉnh của Verum, tách biệt
với bất kỳ cờ CWA cấp OWL nào (điều mà framework không chấp nhận theo
[§4](#4-open-world-assumption-the-only-semantics)). OWL 2 Direct Semantics
vẫn giữ nguyên thế giới mở.

---

## 6. Ví dụ minh họa — một ontology nhỏ {#6-worked-example-a-small-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// Phân cấp lớp: Animal > Mammal > Person.
@owl2_class
public type Animal is { name: Text };

@owl2_class
@owl2_subclass_of(Animal)
public type Mammal is { name: Text };

@owl2_class
@owl2_subclass_of(Mammal)
public type Person is { name: Text, ssn: Text };

// Tính rời nhau: Salad không phải Pizza cũng không phải IceCream.
@owl2_class
@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ingredients: List<Text> };

// Thuộc tính đối tượng đối xứng + bắc cầu.
@owl2_property(
    domain = Person,
    range  = Person,
    characteristic = [Symmetric, Transitive],
)
public fn knows(a: Person, b: Person) -> Bool { ... }

// Thuộc tính dữ liệu hàm (functional).
@owl2_characteristic("Functional")
public fn ssn_of(p: Person) -> Text { ... }

// HasKey: một Citizen được định danh bởi (ssn, birth_date).
@owl2_class
@owl2_has_key(ssn, birth_date)
public type Citizen is { ssn: Text, birth_date: Text, ... };

// Tính tương đương.
@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

// Một kiểm tra bao hàm.
@verify(formal)
public theorem person_is_animal(p: Person)
    ensures p is Animal
{
    proof by simp
}
```

Trình biên dịch thực hiện:

1. Cài đặt từng tiên đề `@framework(owl2_fs, ...)` được các thuộc tính định
   kiểu tham chiếu tới.
2. Phát sinh các nghĩa vụ bao hàm / rời nhau / cờ đặc trưng theo thang kiểm
   chứng.
3. Định tuyến từng nghĩa vụ tới bộ giải SMT tương ứng.
4. Ghi nhận tập tiên đề framework vào biên nhận bản dựng cho
   `verum audit --framework-axioms` và `verum audit --coord`.

---

## 7. Ngữ nghĩa kiểm toán đồ thị — `verum audit --owl2-classify` {#7-graph-audit-semantics-verum-audit-owl2-classify}

`verum audit --owl2-classify` là một phép kiểm toán **nhận thức đồ thị**
(graph-aware), không phải là phép liệt kê điểm đánh dấu phẳng. Lệnh này
duyệt qua mọi `Owl2*Attr` trong dự án, dựng đồ thị phân loại OWL 2 chuẩn,
chạy bốn thuật toán lý thuyết đồ thị trên đó, và thoát với mã trạng thái
khác 0 khi gặp bất kỳ điều kiện bất khả thỏa DL nào.

Kiểu đồ thị là `Owl2Graph` chuẩn — một nguồn chân lý duy nhất dùng chung
với trình xuất Cú pháp kiểu hàm OWL 2
([§8](#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs)). Cả hai
bộ tiêu thụ chỉ phân tích cú pháp dự án một lần và đọc cùng một đồ thị
chuẩn.

### 7.1 Dựng đồ thị {#7-1-graph-construction}

`Owl2Graph` là một bản ghi phẳng gồm bốn thành phần:

| Trường | Mang theo |
|---|---|
| `entities` | `Map<Text, Owl2Entity>` — mọi lớp / thuộc tính đã khai báo |
| `subclass_edges` | `Set<(Text, Text)>` — các quan hệ lớp con trực tiếp |
| `equivalence_pairs` | `Set<(Text, Text)>` — các cặp tương đương đã đối xứng hóa |
| `disjoint_pairs` | `Set<(Text, Text)>` — các cặp rời nhau đã đối xứng hóa |

Các cặp tương đương và các cặp rời nhau được lưu ở dạng **đã đối xứng hóa**:
khi người dùng viết `@owl2_disjoint_with([Pizza, IceCream])` trên `Salad`,
đồ thị lưu cả `(Salad, Pizza)` lẫn `(Pizza, Salad)`. Điều này giúp các bộ
duyệt bao đóng không phụ thuộc vào chiều.

Mỗi thực thể là một Lớp (Class) hoặc một Thuộc tính (Property). Cơ chế gộp
đa thuộc tính được tích hợp sẵn: khi một khai báo đơn lẻ mang đồng thời
`@owl2_class` *và* `@owl2_subclass_of` *và* `@owl2_disjoint_with` *và*
`@owl2_has_key`, cả bốn cùng đổ vào chung một bản ghi `Owl2Entity` mà không
ghi đè siêu dữ liệu trước đó. Các thuộc tính property cũng tương tự gộp các
cờ đặc trưng từ một khối `@owl2_characteristic` chỉ chứa cờ vào một khối
`@owl2_property` phong phú hơn trên cùng một `fn`.

### 7.2 Bao đóng lớp con {#7-2-subclass-closure}

`subclass_closure()` tính tập tổ tiên **phản xạ-bắc cầu** của mọi lớp
thông qua điểm bất động lặp — dàn của các tập tổ tiên khả dĩ là hữu hạn
(bị chặn trên bởi bình phương số lượng thực thể), nên quá trình dừng được
đảm bảo.

Mỗi lượt lan truyền sâu thêm một mức; điểm bất động đạt được sau tối đa
`depth(graph)` lần lặp. Đối với ontology Pizza chuẩn (~200 lớp, độ sâu ~5),
bao đóng hội tụ chỉ trong vài micro-giây.

### 7.3 Phát hiện chu trình {#7-3-cycle-detection}

Bất kỳ lớp C nào có `C ⊑* C` (bắc cầu) đều bất khả thỏa trong DL.
`detect_cycles` duyệt các cạnh lớp con và đánh dấu cả hai nửa của mọi chu
trình:

- Tự khuyên trực tiếp (`@owl2_subclass_of(self)`) được phát hiện thông qua
  phép so sánh bằng đơn giản trên hai đầu mút của cạnh.
- Chu trình bắc cầu được phát hiện thông qua bao đóng: nếu `parent` nằm
  trong bao đóng tổ tiên của `child` và `child` nằm trong bao đóng của
  `parent`, cả hai đều được thêm vào tập chu trình.

Cả `child` lẫn `parent` đều được thêm vào khi phát hiện chu trình bắc cầu,
để người dùng thấy toàn bộ vòng tròn thay vì chỉ một cạnh. Độ dài vòng nằm
ngầm định trong bao đóng — mọi thành viên của chu trình đều nhận cùng một
tập bao đóng.

### 7.4 Phân hoạch tương đương {#7-4-equivalence-partition}

Các phép tương đương OWL 2 mang tính từng cặp; đối tượng toán học chuẩn là
*phân hoạch lớp tương đương*. `equivalence_partition` tính phân hoạch này
bằng union-find:

1. Khởi tạo `parent[c] = c` cho mọi lớp được nhắc tới trong một cặp tương
   đương.
2. Với mỗi `(a, b)` trong `equivalence_pairs`, hợp nhất hai gốc.
3. Nhóm theo gốc cuối cùng; phát ra các nhóm có kích thước ≥ 2.

Đầu ra là `List<Set<Text>>` — mỗi tập là một lớp tương đương. Trình xuất
OWL 2 FS ở tuyến dưới dùng phép chiếu này để phát ra đúng một tiên đề
`EquivalentClasses(...)` cho mỗi phân hoạch, thay vì một cạnh từng cặp dư
thừa cho mỗi khai báo.

### 7.5 Phát hiện xung đột rời nhau/lớp con {#7-5-disjoint-subclass-conflict-detection}

Trường hợp bất nhất quán DL kinh điển: một lớp C được khai báo *rời nhau
với* D VÀ C đồng thời là một *lớp con của* D (trực tiếp hoặc bắc cầu). Một
ontology như vậy không có mô hình nào.

`detect_disjoint_violations` trả về mọi cặp vi phạm — cả dạng rời nhau với
chính mình lẫn dạng xung đột lớp con đều được đưa ra bề mặt. Cả hai chiều
đều được kiểm tra (tính rời nhau có tính đối xứng); mỗi vi phạm chỉ xuất
hiện đúng một lần.

### 7.6 Chính sách bất nhất quán {#7-6-inconsistency-policy}

`audit --owl2-classify` lan truyền các chu trình và vi phạm rời nhau dưới
dạng **mã thoát khác 0**. CLI áp dụng chính sách nghiêm ngặt: bất kỳ sự bất
nhất quán nào đều làm bản dựng thất bại. Các bảng điều khiển CI tiêu thụ
đầu ra JSON sẽ thấy cùng các mảng `cycles[]` và `disjoint_violations[]`
nên bảng điều khiển có thể đánh rớt các PR đưa vào khiếm khuyết ontology mà
không cần tự chạy lại kiểm toán.

---

## 8. Xuất Cú pháp kiểu hàm OWL 2 — `verum export --to owl2-fs` {#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs}

`verum export --to owl2-fs` duyệt cùng `Owl2Graph` được dùng chung với phép
kiểm toán ([§7](#7-graph-audit-semantics-verum-audit-owl2-classify)) và
phát ra một tệp `.ofn` tương thích với Pellet / HermiT / Protégé / FaCT++ /
ELK / Konclude theo Khuyến nghị W3C OWL 2 Functional-Style Syntax (Phiên
bản thứ hai, ngày 11 tháng 12 năm 2012).

### 8.1 Cấu trúc đầu ra {#8-1-output-structure}

```text
# Exported by `verum export --to owl2-fs`.
# OWL 2 Functional-Style Syntax — round-trips through Pellet, HermiT,
# Protégé, FaCT++, ELK, Konclude. Sorted output for byte-deterministic
# CI diffs.

Prefix(:=<http://verum-lang.org/ontology/<package-name>#>)
Prefix(owl:=<http://www.w3.org/2002/07/owl#>)
Prefix(rdf:=<http://www.w3.org/1999/02/22-rdf-syntax-ns#>)
Prefix(rdfs:=<http://www.w3.org/2000/01/rdf-schema#>)
Prefix(xsd:=<http://www.w3.org/2001/XMLSchema#>)

Ontology(<http://verum-lang.org/ontology/<package-name>>
  Declaration(Class(:Animal))
  Declaration(Class(:Mammal))
  Declaration(ObjectProperty(:knows))
  …
  SubClassOf(:Mammal :Animal)
  EquivalentClasses(:HumanBeing :Person2)
  DisjointClasses(:Mammal :Mineral)
  HasKey(:Citizen (:ssn :dob) ())
  ObjectPropertyDomain(:knows :Person)
  ObjectPropertyRange(:knows :Person)
  TransitiveObjectProperty(:knows)
  SymmetricObjectProperty(:knows)
  InverseObjectProperties(:knows :knownBy)
  …
)
```

IRI cơ sở được suy ra từ trường `name = "..."` trong `Verum.toml`
(thường nằm dưới `[cog]`, mặc định lùi về `"verum-export"`) —
`http://verum-lang.org/ontology/<cog-name>`. Một khai báo tiền tố `:`
ánh xạ không gian tên cục bộ tới cơ sở IRI đó, nên mọi tham chiếu tên cục
bộ trong phần thân (`:Animal`, `:knows`) đều phân giải chính xác mà không
cần lặp lại IRI ở từng tiên đề.

### 8.2 Tính tất định từng byte {#8-2-byte-determinism}

Mọi tập hợp đóng góp vào phần thân đều được sắp xếp theo thứ tự chữ cái.
Cùng một dự án sẽ tạo ra các byte giống hệt nhau qua các lần chạy, các hệ
thống tệp và các nền tảng khác nhau — biến kết quả xuất thành một tạo phẩm
thân thiện với CI. Mặc định `verum export --to owl2-fs` ghi vào
`certificates/owl2-fs/export.ofn`; truyền `-o <PATH>` để chỉ định đường dẫn
tệp tường minh:

```bash
verum export --to owl2-fs -o old.ofn
# ... chỉnh sửa các khai báo ontology ...
verum export --to owl2-fs -o new.ofn
diff old.ofn new.ofn
```

Điều này tạo ra một bản diff tối thiểu làm nổi bật chính xác thay đổi của người
dùng.

Bước khử đối xứng trong quá trình phát `DisjointClasses` đáng chú ý: đồ
thị lưu cả `(Pizza, IceCream)` và `(IceCream, Pizza)` ở dạng đối xứng; trình
xuất chỉ giữ thứ tự nhỏ nhất theo từ điển (`(IceCream, Pizza)` vì
`IceCream < Pizza`) nên đầu ra chỉ có đúng một tiên đề `DisjointClasses(...)`
cho mỗi cặp được khai báo, không phải hai.

### 8.3 Ánh xạ từng thuộc tính {#8-3-per-attribute-mapping}

| Thuộc tính Verum | Tiên đề OWL 2 FS |
|---|---|
| `@owl2_class` | `Declaration(Class(:Name))` |
| `@owl2_property(...)` | `Declaration(ObjectProperty(:Name))` + `ObjectPropertyDomain` + `ObjectPropertyRange` + tiên đề theo từng cờ |
| `@owl2_subclass_of(C)` | `SubClassOf(:Self :C)` |
| `@owl2_equivalent_class(...)` | `EquivalentClasses(...)` theo từng phân hoạch |
| `@owl2_disjoint_with([...])` | `DisjointClasses(...)` theo từng cặp, sắp xếp nhỏ nhất theo từ điển |
| `@owl2_characteristic(F)` | `<F>ObjectProperty(:Name)` theo từng cờ |
| `@owl2_has_key(p, ...)` | `HasKey(:Self (:p1 :p2 ...) ())` |

Các cờ đặc trưng ánh xạ trực tiếp tới tên tiên đề W3C chuẩn của chúng:
`Symmetric` → `SymmetricObjectProperty`, `Transitive` →
`TransitiveObjectProperty`, `Functional` → `FunctionalObjectProperty`, v.v.
(tổng cộng bảy cờ theo Shkotin Bảng 6).

### 8.4 Khứ hồi với các công cụ bên ngoài {#8-4-round-trip-with-external-tools}

Cặp lệnh `verum export --to owl2-fs` / `verum import --from owl2-fs <file.ofn>` thực
hiện khứ hồi qua mọi bộ suy luận OWL 2 phổ biến. Hợp đồng cho tính đồng
nhất khứ hồi: một tệp `foaf.owl` tương thích Pellet được nạp qua
`verum import` và xuất lại qua `verum export` tạo ra đầu ra giống hệt từng
byte với đầu vào. `verum audit --round-trip` kiểm toán các điểm đánh dấu
khứ hồi ở cấp kho ngữ liệu cùng với các phép kiểm tra xuất/nhập OWL 2 của dự án.

---

## 9. Quy trình CLI {#9-cli-workflow}

```bash
verum audit --framework-axioms                        # dấu chân OWL 2 (dưới owl2_fs)
verum audit --coord                                    # phép chiếu tọa độ MSFS
verum audit --owl2-classify                            # phân loại nhận thức đồ thị (§7)
verum audit --hygiene                                  # vệ sinh khớp nối (articulation hygiene)
verum audit --epsilon                                  # phân bố ε Actic (gồm ε_classify)
verum audit --hygiene-strict                           # vệ sinh ràng buộc (CI)
verum verify --mode proof                              # bao hàm / phân loại
verum export --to owl2-fs                              # trình phát OWL 2 FS (§8)
verum import --from owl2-fs ontology.ofn               # trình nhập OWL 2 FS
```

`verum audit --epsilon` nhận diện `ε_classify` là phép toán nguyên thủy
Actic thứ tám — một hàm được gắn `@enact(epsilon: "ε_classify")` được phân
loại là tác vụ phân loại ontology và xuất hiện trong ngăn riêng của phân
bố ε. Xem [thư viện chuẩn đối ngẫu OC/DC](actic-dual.md#2-the-eight-ε-primitives)
để biết bảng phép toán nguyên thủy đầy đủ.

`verum audit --coord` chiếu mọi định lý `owl2_fs` tới tọa độ MSFS của nó
`(owl2_fs, ν=1, τ=intensional)` — phân mảnh SROIQ DL quyết định được. Xem
[Tọa độ MSFS](msfs-coord.md) để biết số học dàn đầy đủ.

---

## 10. Kết hợp liên framework {#10-cross-framework-composition}

Một cầu nối chuẩn `owl2_fs → lurie_htt` đưa các sự kiện OWL 2 vào thế giới
∞-topos / phạm trù thông qua họ tiên đề `@framework_translate`:

| Toán tử OWL 2 | Ảnh HTT |
|---|---|
| Class | Tiền bó (presheaf) trên phạm trù rời rạc của các cá thể (HTT 1.2.1) |
| ObjectProperty | Hàm tử (functor) giữa các tiền bó lớp |
| SubClassOf | Đơn cấu (monomorphism) trong topos tiền bó |
| EquivalentClasses | Đẳng cấu (isomorphism) |
| ObjectPropertyChain | Hợp thành hàm tử |
| HasKey | Điều kiện tiền bó biểu diễn được (HTT 5.1) |

Cùng mẫu cầu nối này mở rộng ra phần còn lại của bộ sáu nền tảng tiêu chuẩn
(`baez_dolan`, `schreiber_dcct`, `connes_reconstruction`,
`petz_classification`) — mỗi cầu nối mới đóng góp các tiên đề
`@framework_translate` của nó và một kho ngữ liệu OWL 2 trở nên diễn giải
được trong framework đích.

### Ghép cặp Morita — `MORITA_PAIR_OWL2_HTT` {#morita-pairing-moritapairowl2htt}

Cầu nối thuận `owl2_to_htt.vr` được ghép cặp với `htt_to_owl2.vr` (31 điểm
đánh dấu theo mỗi chiều). Cặp này được đăng ký dưới tên
`MORITA_PAIR_OWL2_HTT` trong `core/theory_interop/bridges/mod.vr` và được
tiêu thụ bởi tiên đề **duy nhất, thống nhất** `bridge_round_trip_property`
làm nền tảng cho mọi cặp Morita mà Verum phát hành. Không có bộ phân loại
độ trung thực riêng cho từng cầu nối hay mô-đun khứ hồi riêng cho từng cầu
nối — kiểu liệt kê chuẩn `TranslationVerdict` từ `core.theory_interop.coord`
(`Morita | Strong | Moderate | Weak | Untranslatable`) phân loại đồng nhất
mọi cặp cầu nối. Việc thêm một cặp Morita mới chỉ cần một mục trong
`registered_morita_pairs()` cộng với hai tệp điểm đánh dấu dịch có hướng —
không có mã mẫu dư thừa.

---

## 11. Các đảm bảo vận hành {#11-operational-guarantees}

Ngăn xếp OWL 2 cung cấp các hợp đồng quan sát được sau đây:

1. **Xuất chuẩn tất định.** `verum export --to owl2-fs`
   phát ra Cú pháp kiểu hàm OWL 2 đã sắp xếp, tất định từng byte kèm bình
   luận phần đầu Verum, `Prefix(:=<http://verum-lang.org/ontology/<name>#>)`,
   các khai báo `ObjectProperty`, và các tiên đề `HasKey(:C (:p) ())` đã chuẩn
   hóa (chuẩn hóa các tệp OWL bên ngoài thay vì tái tạo từng byte các tệp đầu
   vào tùy ý).
2. **Kiểm tra phân loại ở mức đồ thị.** `verum audit --owl2-classify`
   tính bao đóng `SubClassOf` phản xạ-bắc cầu, các phân hoạch tương đương
   (union-find), phát hiện chu trình lớp con, và phát hiện bất nhất quán
   rời nhau/lớp con trực tiếp trên `Owl2Graph` (đây là bộ phân loại đồ thị
   nhanh thay vì bộ suy luận DL/EL đầy đủ như HermiT cho các biểu thức lớp
   hoặc chuỗi vai trò phức tạp).
3. **Tính đầy đủ của nhật ký kiểm toán.**
   `verum audit --framework-axioms` (với `--format json` để lọc tự động theo
   `owl2_fs`) liệt kê mọi toán tử OWL 2 được sử dụng kèm trích dẫn bảng/hàng
   từ Shkotin 2019. (`verum audit --round-trip` kiểm toán riêng các trích dẫn
   đối ngẫu AC/OC của Diakrisis thay vì xuất/nhập OWL 2.)
4. **Tính không can nhiễu liên framework.** Một kho ngữ liệu Verum kết hợp
   các định lý `@framework(lurie_htt, …)` với các ontology
   `@framework(owl2_fs, …)` biên dịch và kiểm chứng trơn tru.
5. **Phép dịch liên lý thuyết.**
   `core.theory_interop.translate(&owl2_ontology, &lurie_htt_target, &partial_map)`
   (3 đối số: nguồn, đích, và ánh xạ từng phần `List<(Int, Int)>` tường minh)
   tạo ra `Maybe<TranslationResult>`.

---

## 12. Đọc thêm {#12-further-reading}

- [Tiên đề framework](framework-axioms.md) — hệ thống
  `@framework(name, citation)` tạo ra ranh giới tin cậy mà OWL 2 cư ngụ.
- [Tọa độ MSFS](msfs-coord.md) — phép chiếu dàn định vị OWL 2 tại
  `ν=1, τ=intensional`.
- [Vệ sinh khớp nối](articulation-hygiene.md) — vệ sinh bề mặt tương tác
  với các biểu thức lớp tự tham chiếu của OWL 2.
- [Nhân tin cậy](trusted-kernel.md) — các quy tắc nhân (`K-FwAx`,
  `K-Refine`) tiêu thụ các tiên đề OWL 2.
- Shkotin 2019 *DS2HOL-1: OWL 2 Functional Style operators from HOL point
  of view* — cầu nối hình thức giữa OWL 2 Direct Semantics và Logic bậc cao
  mà mã hóa của mô-đun này tuân theo.
- Khuyến nghị W3C OWL 2 Direct Semantics (Phiên bản thứ hai), ngày 11 tháng
  12 năm 2012. <https://www.w3.org/TR/owl2-semantics/>
- Khuyến nghị W3C OWL 2 Functional-Style Syntax (Phiên bản thứ hai).
  <https://www.w3.org/TR/owl2-syntax/>
- W3C OWL 2 Primer (Phiên bản thứ hai).
  <https://www.w3.org/TR/owl2-primer/>
