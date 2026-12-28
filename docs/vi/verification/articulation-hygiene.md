---
sidebar_position: 18
title: "Vệ sinh biểu đạt"
description: "Tài liệu Verum: Vệ sinh biểu đạt."
locale: "vi"
canonicalId: "verification/articulation-hygiene"
canonicalSha256: "adb2182ea3755c0d"
slug: "/vi/docs/verification/articulation-hygiene"
---

# Vệ sinh biểu đạt {#articulation-hygiene}

> Mọi bề mặt "tự-X" (self-X) trong Verum đều phân rã được thành `(Φ, Φ^κ, t)`,
> trong đó Φ là một nội hàm tử (endofunctor) tường minh, Φ^κ là phép lặp
> bậc κ của nó, và t là một đối tượng tận cùng hoặc bất động. Chứng kiến
> độ sâu chặn đứng lược đồ nghịch lý Yanofsky ngay tại thời điểm biên dịch
> mà không cần các mẹo xử lý riêng cho từng nghịch lý.

Vệ sinh biểu đạt (Articulation Hygiene) là thành phần đồng hành ở cú pháp
bề mặt cho kiểm tra độ sâu [`K-Refine`](trusted-kernel.md) của nhân. Trong
khi `K-Refine` cưỡng chế phân tầng độ sâu lặp M nghiêm ngặt ở mức
`CoreTerm`, Vệ sinh biểu đạt nâng chính kỷ luật đó lên bề mặt cú pháp của
Verum: mọi kiểu đệ quy, quan sát đồng đệ quy, ô đường dẫn HIT, hàm đệ
quy hoặc thân giao thức có chứa `self` đều bắt buộc phải cho phép một
phân rã `(Φ, κ, t)`, trong đó Φ là một nội hàm tử tường minh và κ là
một chứng kiến độ sâu.

Trang này mang tính quy chuẩn cho [VVA](../architecture/verification-pipeline.md)
§13.

---

## Bắt đầu nhanh {#quick-start}

Sử dụng các kiểu bao bọc định danh riêng biệt để bảo toàn ranh giới khái niệm thay vì gộp chung các tầng độc lập thành số nguyên thô:

```verum
/// Distinct domain types keep conceptual layers explicit instead of collapsing them to raw Ints.
type LayerRank is (Int);
type StratumRank is (Int);

fn describe_coordinate(layer: LayerRank, stratum: StratumRank) -> Text {
    f"L{layer.0}/S{stratum.0}"
}

fn main() {
    let coord = describe_coordinate(LayerRank(2), StratumRank(1));
    assert_eq(coord, "L2/S1");
    print(f"articulation-hygiene coordinate = {coord}");
}
```

## 1. Nguyên lý (NO-19) {#1-principle-no-19}

Nguyên lý vệ sinh là một quy luật viết lại duy nhất:

> **NO-19.** Mọi dạng bề mặt Verum tự gọi tên chính nó một cách phản xạ
> (`Self`, `This`, `Same`, `Own`, tên của chính kiểu đó trong đối số hàm
> tạo, các đánh dấu `@recursive` / `@corecursive`, các biến thể ô đường
> dẫn của HIT, cú pháp trích dẫn bên trong meta) phải quy giản được về
> một bộ ba `(Φ, Φ^κ, t)` trong đó:
>
> - **Φ** là một nội hàm tử *tường minh* trên phạm trù nền (carrier category);
> - **Φ^κ** là phép lặp bậc κ của nó với κ là một số thứ tự xác định (1, ω,
>   ω^op, …);
> - **t** là một đối tượng tận cùng hoặc bất động *được đặt tên* đạt tới
>   bởi phép lặp.

Bộ ba này là một *chứng kiến độ sâu*: sự tồn tại của `(Φ, κ, t)` có
nghĩa là tự tham chiếu đi qua một số bước lặp M xác định, và nhân có thể
từ chối bất kỳ việc dùng phản xạ nào ép buộc `dp(self) ≥ dp(carrier) + 1`.
Đây chính xác là bất đẳng thức mà
[Yanofsky 2003](https://arxiv.org/abs/math/0305282) chứng minh là điều
kiện cần cho lược đồ nghịch lý phổ dụng; việc chặn nó ngay ở bề mặt sẽ
đóng lại đồng thời các nghịch lý Russell, Curry, Cantor, Burali-Forti,
Tarski, Lawvere, Girard, các phép chéo kiểu Gödel, Löb, Grelling–Nelson —
tất cả cùng một lúc.

Ở đây Verum nằm giữa hai thái cực:

- **Coq / Lean / Agda**: cấm tính phi vị từ (impredicativity) bằng kiểm
  tra tính dương nghiêm ngặt (strict positivity check) trên các hàm tạo
  quy nạp, rồi vá víu các vấn đề còn lại theo từng trường hợp (nút bật/tắt
  `Set` phi vị từ trong `Prop` của Coq, chứng minh tính đúng đắn tiên đề
  thương của Lean, cờ `--without-K` của Agda). Mỗi hệ thống nội tại hóa
  một tập hợp bộ chặn nghịch lý *khác nhau*.
- **Haskell / OCaml**: không chặn nghịch lý chút nào (System F chấp nhận
  định kiểu kiểu Russell nếu `forall a. a` có phần tử; tính đúng đắn đến
  từ môi trường thực thi).

Lập trường của Verum: một quy tắc duy nhất (`K-Refine` + Vệ sinh biểu đạt
như phép nâng bề mặt của nó) đóng mọi lược đồ nghịch lý cùng một lúc, và
chi phí hiện thực hóa bị chặn bởi kích thước của bảng phân rã §13.2 — tám
hàng.

---

## 2. Bảng vệ sinh (§13.2) {#2-the-hygiene-table-13-2}

| Dạng bề mặt | Phân rã `(Φ, κ, t)` |
|---|---|
| `Self` (trong thân giao thức) | `(Id, 1, receiver_object)` |
| `Self.Item` | `(AssocProj<Item>, 1, receiver_type)` |
| `@recursive fn f(... -> Self) ...` | `(unfold_f, ω, fix_f)` |
| Khả biến `&mut self` | `(Id_via_write, 1, current)` |
| Quy nạp `Rec(...)` trong `type T is Base \| Rec(T)` | `(T_succ, ω, least_fp)` |
| Đồng quy nạp `type Stream<A> is coinductive { ... }` | `(T_prod_A, ω^op, greatest_fp)` |
| HIT `S1` với `Loop() = Base..Base` | `(loop_action, ω, base)` |
| Trích dẫn `quote { expr }` (meta) | `(Meta_lift, 1, expr_ast)` |

**Cách đọc các bộ ba.** Mỗi bộ ba được đọc là: dạng bề mặt biểu thị phép
lặp bậc κ của Φ áp dụng lên t.

- `(Id, 1, receiver_object)` — phân rã tầm thường: `self` trong thân
  giao thức là đối tượng nhận, sau một lần áp dụng hàm tử đồng nhất.
- `(T_succ, ω, least_fp)` — kiểu quy nạp là điểm bất động *nhỏ nhất* của
  *hàm tử kế tiếp* `T_succ(X) = Base + Rec(X)`, đạt được sau ω lần lặp
  từ `Base`.
- `(T_prod_A, ω^op, greatest_fp)` — kiểu đồng quy nạp là điểm bất động
  *lớn nhất* (ω^op = cấu trúc giới hạn ngược) của `T_prod_A(X) = A × X`.
- `(loop_action, ω, base)` — một biến thể ô đường dẫn HIT `Loop() =
  Base..Base` biểu thị tác động của một vòng lặp `Loop : base = base` sau
  ω lần lặp.
- `(Meta_lift, 1, expr_ast)` — trích dẫn một biểu thức trong hệ meta là
  một lần áp dụng `Meta_lift`, hàm tử nâng cú pháp thành AST.

Các phép phân rã này có ý nghĩa ở hai nơi: **như tài liệu** chúng giúp
người đọc hiểu cấu trúc phạm trù của từng cấu kiện; **như kỷ luật trình
biên dịch** chúng cấp cho nhân một κ xác định để thế vào phép tính `dp`
của `K-Refine`.

---

## 3. Cưỡng chế trong trình biên dịch {#3-compiler-enforcement}

Vệ sinh biểu đạt được phân tầng qua hai lớp — một *bộ báo cáo* (reporter)
đưa ra hồ sơ của một kho ngữ liệu và một *lượt nhân* (kernel pass) mang
tính ràng buộc biến các tự tham chiếu không thể phân rã thành lỗi thời
điểm biên dịch.

### 3.1 Bộ báo cáo kiểm toán {#3-1-the-audit-reporter}

```bash
verum audit --hygiene
verum audit --hygiene --format json   # Thân thiện với CI
```

Bộ báo cáo duyệt qua mọi tệp `.vr` nằm dưới thư mục manifest của dự án
hiện tại (không chấp nhận đối số đường dẫn theo vị trí), kiểm tra các khai báo
kiểu và hàm rồi phân loại từng dạng bề mặt tự tham chiếu theo bảng §13.2. Nó
không mang tính ràng buộc — mục tiêu của nó là phơi bày hồ sơ vệ sinh của kho
ngữ liệu để tác giả xem xét.

Các bề mặt được nhận diện:

| Bề mặt được phát hiện | Lớp vệ sinh | Phân rã |
|---|---|---|
| `type T is Base \| Rec(T)` (tự tham chiếu Path) | `inductive` | `(T_succ, ω, least_fp)` |
| `type Tree<A> is Branch(Tree<A>, Tree<A>)` (tự tham chiếu Generic) | `inductive` | như trên |
| `type Stream<A> is coinductive { ... }` | `coinductive` | `(T_prod, ω^op, greatest_fp)` |
| `type S1 is Base \| Loop() = Base..Base` (biến thể ô đường dẫn) | `higher-inductive` | `(path_action, ω, base)` |
| `type X is (Y)` (thân newtype) | `newtype` | `(Id, 1, base)` |
| `@recursive fn f(...) -> Self` | `recursive-fn` | `(unfold_f, ω, fix_f)` |
| `@corecursive fn g(...)` | `corecursive-fn` | `(corec_g, ω^op, fix_g)` |

Bộ duyệt đệ quy chủ ý thận trọng: nó đi xuống qua
`TypeKind::{Path, Generic, Tuple, Array, Slice, Function, Reference,
DependentApp, PathType}` để phát hiện đệ quy qua mọi vị trí kiểu lồng
nhau, nhưng không đi theo các bí danh kiểu (type alias). Tính thận trọng
theo hướng này (âm tính giả) là chấp nhận được; hướng ngược lại (gắn cờ
quá mức) sẽ chặn mất mã hợp lệ.

**Kết quả mẫu:**

```text
Articulation Hygiene factorisations 
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 7 self-referential surface(s) across 5 hygiene class(es):

  ▸ coinductive  factorisation=(T_prod, ω^op, greatest_fp)
    · Stream  —  src/lib.vr

  ▸ corecursive-fn  factorisation=(corec_g, ω^op, fix_g)
    · naturals  —  src/lib.vr

  ▸ higher-inductive  factorisation=(path_action, ω, base)
    · S1  —  src/lib.vr

  ▸ inductive  factorisation=(T_succ, ω, least_fp)
    · Nat  —  src/lib.vr
    · IntList  —  src/lib.vr
    · Tree  —  src/lib.vr

  ▸ recursive-fn  factorisation=(unfold_f, ω, fix_f)
    · ackermann  —  src/lib.vr
```

Đầu ra JSON phản chiếu chính dữ liệu đó với `schema_version: 1` để CI
tiêu thụ một cách tất định.

### 3.2 Cổng vệ sinh nghiêm ngặt {#3-2-the-strict-hygiene-gate}

```bash
verum audit --hygiene-strict
verum audit --hygiene-strict --format json
```

Cổng nghiêm ngặt nâng kiểm tra vệ sinh từ báo cáo tư vấn thành một lỗi CI
mang tính ràng buộc. Nó duyệt qua mọi tệp `.vr` nằm dưới thư mục manifest
của dự án và kiểm tra phần thân các hàm:

1. Các phương thức có tham số tiếp nhận `self` (nơi `self` và các phép chiếu
   liên kết như `Self.Item` hoặc `&mut self` được ràng buộc hợp lệ bởi khai báo
   bao quanh) được cho phép.
2. Các hàm tự do được kiểm tra đệ quy xuyên suốt cây biểu thức của chúng để tìm
   các lần xuất hiện `self` thô, chưa được phân rã.
3. Mọi `self` thô trong thân hàm tự do đều được báo cáo với mã
   `E_HYGIENE_UNFACTORED_SELF`, khiến `verum audit --hygiene-strict` thoát với
   mã khác 0.

Khi chế độ vệ sinh nghiêm ngặt được bật trong CI, các tham chiếu `self` chưa
được phân rã sẽ làm thất bại bản dựng một cách máy móc; `--hygiene` cung cấp
hồ sơ tư vấn đi kèm trên các bề mặt quy nạp, đồng quy nạp, HIT, newtype,
đệ quy và đồng đệ quy.

---

## 4. Ví dụ minh họa {#4-worked-examples}

### 4.1 `Nat` — kiểu quy nạp chính tắc {#4-1-nat-the-canonical-inductive}

```verum
public type Nat is Zero | Succ(Nat);
```

Phân loại của bộ báo cáo: `inductive`, phân rã `(T_succ, ω, least_fp)`.
Hàm tử kế tiếp `T_succ(X) = 1 + X` có điểm bất động nhỏ nhất tại ω lần
lặp từ `Zero` — cấu trúc quen thuộc của ℕ như đại số khởi đầu của
maybe-monad.

Theo ngôn ngữ `K-Refine`: `dp(Nat) = 1` (một bước lặp M vượt lên trên
vũ trụ của các hàm tạo của nó), do đó mọi vị từ trên `Nat` phải thỏa mãn
`dp(P) < 2` — tức là `P` sống ở vũ trụ ≤ 1. Một vị từ như `Nat.eq` sống
ở vũ trụ 0 và thỏa mãn bất đẳng thức; vị từ đường chéo `λ n. ¬(P_n n)`
(kiểu Russell) sẽ đẩy `dp(P)` vượt quá ngưỡng và bị từ chối.

### 4.2 `Stream<A>` — kiểu đồng quy nạp chính tắc {#4-2-stream-the-canonical-coinductive}

```verum
public type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};
```

Phân loại của bộ báo cáo: `coinductive`, phân rã `(T_prod, ω^op,
greatest_fp)`. Hàm tử `T_prod_A(X) = A × X` có điểm bất động lớn nhất
là giới hạn ngược — đối ngẫu phạm trù của trường hợp quy nạp. Tính sinh
sản (productivity — mỗi bước quan sát đều dừng) là phía đồng đệ quy của
`K-Refine`.

### 4.3 `S1` — một hình tròn (HIT) {#4-3-s1-a-circle-hit}

```verum
public type S1 is Base | Loop() = Base..Base;
```

Phân loại của bộ báo cáo: `higher-inductive`, phân rã `(path_action, ω,
base)`. Biến thể ô đường dẫn `Loop() = Base..Base` biểu thị tác động của
một vòng lặp trong giá mang — nội dung lý thuyết đồng luân (homotopy)
phân biệt một HIT với một kiểu quy nạp thông thường. Phép phân rã κ = ω
chỉ ra rằng số lần lặp tùy ý của tác động vòng lặp đều hợp lệ
(`Loop ∘ Loop ∘ Loop = Loop` trong đồng luân).

### 4.4 Các hàm `@recursive` và `@corecursive` {#4-4-recursive-and-corecursive-functions}

```verum
@recursive
public fn ackermann(m: Int, n: Int) -> Int { ... }

@corecursive
public fn naturals() -> Stream<Int> { ... }
```

`@recursive` phân rã thành `(unfold_f, ω, fix_f)` — khai triển tường minh
của hàm tới điểm bất động của nó. `@corecursive` phân rã đối ngẫu thành
`(corec_g, ω^op, fix_g)`. Thuộc tính là dấu hiệu bề mặt mà bộ báo cáo
phân loại; lượt nhân còn kiểm tra thêm tính dừng / tính sinh sản bên
trong thân hàm.

---

## 5. Quan hệ với các hệ thống khác {#5-relation-to-other-systems}

| Hệ thống | Cách chặn lược đồ nghịch lý Yanofsky |
|---|---|
| Coq | Kiểm tra tính dương nghiêm ngặt trên `Inductive`; nút bật/tắt `Prop` phi vị từ; rà soát tính đúng đắn theo từng tiên đề (`Acc` cho đệ quy có nền). |
| Lean 4 | Tính dương nghiêm ngặt; tính đúng đắn tiên đề thương được đúc sẵn trong nhân; không có `Type` phi vị từ. |
| Agda | Cờ `--without-K`; bộ kiểm tra tính dương; không có tính phi vị từ; kiểu có kích thước (sized types) dạng tùy chọn bật. |
| Idris 2 | Lý thuyết kiểu định lượng (Quantitative Type Theory); bộ kiểm tra tính toàn phần từ chối đồng đệ quy không sinh sản. |
| F* | Kiểu con tinh chỉnh với giải tỏa SMT; không hỗ trợ HIT tích hợp sẵn. |
| Verum (tài liệu này) | Một quy tắc nhân duy nhất `K-Refine` (`dp(P) < dp(A) + 1`) + Vệ sinh biểu đạt như phép nâng bề mặt của nó. Bảng §13.2 là phép liệt kê *đầy đủ* các dạng bề mặt tự tham chiếu; mọi dạng đều ánh xạ tới một bộ ba mà nhân có thể thế vào kiểm tra độ sâu. |

Sự đánh đổi của Verum là *tính đồng nhất thay cho độ rộng*: một quy tắc
duy nhất bao trùm mọi hình thái nghịch lý, đổi lại mọi cấu kiện tự tham
chiếu phải có một mục trong bảng §13.2. Các cấu kiện tự tham chiếu mới
cần được mở rộng vào bảng vệ sinh trước khi trở thành hợp lệ ở cú pháp
bề mặt.

---

## 6. Vị trí trong mã nguồn {#6-where-to-look-in-the-codebase}

| Bề mặt | Nguồn |
|---------|--------|
| Bộ báo cáo — `verum audit --hygiene` | `crates/verum_cli/src/commands/audit.rs` (`audit_hygiene_with_format`) |
| Cổng nghiêm ngặt — `verum audit --hygiene-strict` | `crates/verum_cli/src/commands/audit.rs` (`audit_hygiene_strict_with_format`), được kiểm soát qua `crates/verum_cli/src/commands/audit_gate.rs` |
| Chẩn đoán `E_HYGIENE_UNFACTORED_SELF` | `crates/verum_cli/src/commands/audit.rs` |
| Bộ kiểm thử hồi quy dạng bề mặt | `vcs/specs/L1-core/hygiene/articulation_hygiene_classes.vr` |
| Các nguyên thủy phía nhân | `crates/verum_kernel/src/{factorisation,depth,truncation}.rs` |

---

## 7. Bề mặt hiện thực hóa — các nguyên thủy phía nhân {#7-implementation-surface-the-kernel-side-primitives}

Kỷ luật vệ sinh biểu đạt nằm trong ba mô-đun nhân
(được lập danh mục trong [bản đồ mô-đun nhân](./kernel-module-map.md)):

| Mô-đun | Vai trò |
|--------|------|
| `verum_kernel::factorisation` | Các kiểu dữ liệu `FactorisationSystem` + `Factorisation`, vị từ khả quyết `is_orthogonal`, bộ dựng thuật toán `factorise`, `build_epi_mono_factorisation` (HTT 5.2.8.4), `build_n_truncation_factorisation` (HTT 5.2.8.16), `build_localisation_factorisation` (HTT 5.2.7.5), `factorisation_uniqueness`, `closure_under_composition` |
| `verum_kernel::depth` | `m_depth(term)` cho độ sâu lặp M hữu hạn (Diakrisis T-2f*); `m_depth_omega(term) -> OrdinalDepth` cho độ sâu mô-đun nhận giá trị số thứ tự (phân tầng siêu hạn Định lý 136.T); điểm vào quy tắc nhân `check_refine_omega` chốt việc hình thành kiểu tinh chỉnh trên điều kiện `md^ω(P) < md^ω(A) + 1` |
| `verum_kernel::truncation` | phép cắt bậc n `τ_{≤n}` (Lurie HTT 5.5.6) dùng trong phân rã ô đường dẫn HIT `(loop_action, ω, base)` |

Bộ ba `(Φ, κ, t)` từ §1 tương ứng trực tiếp với:
- `Φ` ↔ một bộ sinh lớp `FactorisationSystem.left_class_name` / `Factorisation.left_factor`,
- `κ` ↔ một giá trị dạng chuẩn Cantor `OrdinalDepth`,
- `t` ↔ một bản ghi `truncation::Truncation` (mang `level: Ordinal`).

Các lượt `verum audit --hygiene` và `--hygiene-strict` của CLI là
các bộ duyệt AST trên các khai báo của dự án, từ chối các tham chiếu `self`
thô chưa được phân rã với mã `E_HYGIENE_UNFACTORED_SELF` (tách biệt với các
nguyên thủy trong nhân `verum_kernel::{factorisation, depth, truncation}`).

## 8. Đọc thêm {#8-further-reading}

- [Bản đồ mô-đun nhân](./kernel-module-map.md) — bảng kê đầy đủ các
  mô-đun nhân được kỷ luật này sử dụng.
- [Nhân tin cậy](./trusted-kernel.md) — quy tắc `K-Refine` và siêu lý
  thuyết của nó.
- [Nhập môn Cubical / HoTT](./cubical-hott.md) — các ô đường dẫn HIT,
  nguồn gốc của phép phân rã `(loop_action, ω, base)`.
- [Tiên đề khung](./framework-axioms.md) — cách các bề mặt gắn tiên đề
  tương tác với kiểm tra vệ sinh.
- [Tháp phản chiếu](./reflection-tower.md) — lớp siêu đúng đắn đặt nền
  trên MSFS mà kỷ luật vệ sinh nằm bên dưới.
- Yanofsky N.S. 2003. *A Universal Approach to Self-Referential
  Paradoxes, Incompleteness and Fixed Points.* Bulletin of Symbolic
  Logic 9(3):362–386. <https://arxiv.org/abs/math/0305282>
