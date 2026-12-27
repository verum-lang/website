---
sidebar_position: 22
title: Danh mục Cubical / HoTT
description: "Tài liệu Verum: Danh mục Cubical / HoTT."
locale: "vi"
canonicalId: "tooling/cubical"
canonicalSha256: "cd155daaf509088e"
slug: "/vi/docs/tooling/cubical"
---

# `verum cubical` — Lý thuyết kiểu khối lập phương + Danh mục nguyên thủy HoTT {#verum-cubical-cubical-type-theory-hott-primitive-catalogue}

Verum trung lập về nền tảng: logic cổ điển, lý thuyết kiểu khối lập phương (cubical type theory),
và HoTT cùng tồn tại dưới các nút bật/tắt theo từng kho ngữ liệu. Trang này trình bày
**kho nguyên thủy có kiểu** cho tầng cubical / HoTT —
những viên gạch xây dựng mà nhân kiểm tra và các chứng minh trích dẫn
khi cần quy nạp đường (path induction), vận chuyển (transport), dán (glue), hoặc đơn giá trị (univalence).

## Bắt đầu nhanh {#quick-start}

Xây dựng một bằng chứng phản xạ `refl(x)` có kiểu `HottPath<T>(x, x)` từ
`core.math.hott` trong một mô-đun có thể chạy được:

```verum
mount core.math.hott.{HottPath, refl};

fn self_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = self_path("cubical");
    assert_eq(1 + 1, 2);
    print("tooling-cubical ok");
}
```

## Mô hình tư duy {#mental-model}

Lý thuyết kiểu khối lập phương thay thế đẳng thức mệnh đề bằng **các đường có kiểu (typed paths)**.
Một đường giữa `x` và `y` trong `A` là một đối tượng có kiểu thuộc kiểu `Path A x y`.
Các hàm tác động lên đường theo kiểu hàm tử (`ap`),
các đường có thể đảo ngược (`sym`) và hợp thành (`trans`), và một
bộ loại trừ phổ quát (`J` / quy nạp đường) cho phép bạn quy giản
các động cơ (motive) tùy ý trên các đường về trường hợp phản xạ.

Trên nền các đường, tầng cubical bổ sung:

- **Vận chuyển (Transport)** (`transp` / `coe` / `subst`) — di chuyển các hạng từ qua một
  dải kiểu. Nguyên thủy tính toán nền tảng.
- **Hợp thành (Composition)** (`hcomp` / `comp`) — điền đầy khối lập phương;
  cấu trúc Kan-fibrancy giúp các đường hành xử tốt
  về mặt tính toán.
- **Dán (Glue)** (`Glue` / `unglue`) — ghép các kiểu bộ phận dọc theo một mặt.
  Đây là nguyên thủy làm cho **đơn giá trị trở nên kiến thiết được (constructive)**.
- **Đơn giá trị (Univalence)** (`ua : Equiv A B → Path U A B`) — các kiểu tương đương
  thì bằng nhau (trong `U`). Có thể suy ra một cách kiến thiết từ `Glue`.

Verum phân phối các thành phần này thành một danh mục có kiểu duy nhất; IDE / tài liệu / CI
đều tiêu thụ cùng một dữ liệu đó.

## Tham chiếu lệnh con {#subcommand-reference}

```bash
verum cubical primitives [--category <C>] [--output plain|json|markdown]
verum cubical explain    <name>           [--output plain|json|markdown]
verum cubical rules                       [--output plain|json|markdown]
verum cubical face       <formula>        [--output plain|json|markdown]
```

### `primitives` {#primitives}

Liệt kê mọi mục trong danh mục kèm một dòng tóm tắt ngữ nghĩa.
`--category` lọc theo nhóm khái niệm; các giá trị hợp lệ gồm
`identity`, `path_ops`, `induction`, `transport`, `composition`,
`glue`, `universe`.

```bash
$ verum cubical primitives
Cubical primitive catalogue (17):

  Name           Category       Semantics
  ────────────── ────────────── ────────────────────────────────────────────────────────────
  path           identity       Typed equality.  `Path A x y` is the type of paths from `x` to `y` in `A`.  ...
  path_over      identity       Heterogeneous path: equality between terms in fibres over a path.
  refl           identity       Reflexivity.  Identity path on `x`.
  sym            path_ops       Path symmetry; reverse direction.
  trans          path_ops       Path transitivity / composition.  ...
  ap             path_ops       Functorial action of a function on paths (congruence).
  apd            path_ops       Dependent functorial action — produces a `PathOver` rather than a flat `Path`.
  j_rule         induction      Path induction.  Eliminator for `Path` types — ...
  transp         transport      Transport along a line of types.  ...
  coe            transport      Coerce a term across a path of types.  ...
  subst          transport      Substitute `x` for `y` along `p`.  ...
  hcomp          composition    Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: ...
  comp           composition    Heterogeneous composition.  Dependent generalisation of `hcomp` — ...
  glue           glue           Glue at face φ.  The univalence-enabling primitive: ...
  unglue         glue           Destructor for glue terms — extract the underlying A-term.
  equiv          universe       Type of typed equivalences.  ...
  univalence     universe       Univalence.  Constructively derivable from `Glue`: ...

Total: 17 primitive(s).  Inspect a single entry with `verum cubical explain <name>`.
```

### `explain` {#explain}

Tài liệu có cấu trúc đầy đủ cho một nguyên thủy đơn lẻ: chữ ký, ngữ nghĩa,
ví dụ chuẩn tắc, các quy tắc tính toán mà nó tham gia, và một
neo tài liệu ổn định.

```bash
$ verum cubical explain hcomp
hcomp — composition category
────────────────────────────────────────

Signature : hcomp {A: U} {φ: 𝔽} (u: I → Partial φ A) (a: A[φ ↦ u i0]) : A
Semantics : Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: glue partial compositions across the cube to a fresh face.

Example:
    hcomp (λ i [(j = 0) → p i, (j = 1) → q i]) (refl A x i)

Computation rules:
  • hcomp-id-when-empty-system
      hcomp {φ = ⊥} u a ↪ a
  • hcomp-id-when-φ-equals-1
      hcomp {φ = ⊤} u a ↪ u i1 1=1

Doc anchor: #cubical-hcomp
```

Các bí danh: `transport` → `transp`, `ua` → `univalence`, `J` /
`path_induction` → `j_rule`, `coercion` → `coe`, v.v. Tên không rõ
sẽ tạo ra mã thoát khác 0.

### `rules` {#rules}

Toàn bộ kho quy tắc tính toán — mọi quy tắc rút gọn mà
danh mục lập tài liệu. Danh mục lập tài liệu cho **32 quy tắc chuẩn tắc** bao phủ
đồng nhất thức (`path-refl`, `path-J`, `path-J-refl-elim`), phép toán trên đường (`sym-sym-id`,
`sym-refl`, `trans-assoc`, `ap-trans`, `apd-refl`), vận chuyển (`transp-const`,
`transp-fill`, `coe-uncurry`, `subst-refl`), hợp thành (`hcomp-id-when-empty-system`,
`comp-collapses-to-hcomp`), dán (`glue-on-true-face`, `glue-on-false-face`,
`glue-equiv`, `unglue-glue`), tương đương (`equiv-id`, `equiv-trans`, `equiv-sym`),
và đơn giá trị (`ua-id`, `ua-trans`, `ua-sym`, `ua-unique`).

```bash
$ verum cubical rules --output markdown
# Cubical computation rules

| Name | LHS ↪ RHS | Rationale |
|---|---|---|
| `path-refl` | `refl A x` ↪ `λ i → x` | Reflexivity is the constant path … |
| `path-J` | `J A C base p` ↪ `case p of refl ⇒ base x` | Path induction reduces … |
…
```

### `face` {#face}

Phân tích cú pháp + xác thực một công thức mặt CCHM — các điều kiện biên
điều khiển `hcomp` / `comp` / `Glue`.

```bash
$ verum cubical face "i = 0 ∧ (j = 1 ∨ k = 0)"
Face formula
  input         : i = 0 ∧ (j = 1 ∨ k = 0)
  canonical     : (i = 0 ∧ (j = 1 ∨ k = 0))
  free vars     : i, j, k
```

Trình phân tích cú pháp chấp nhận văn phạm Unicode chuẩn tắc (`∧` / `∨` /
`⊤` / `⊥`) và các thay thế ASCII (`/\` / `\/` / `top` / `bot` /
`and` / `or`). Độ ưu tiên: `∧` gắn kết chặt hơn `∨`; ngoặc đơn
ghi đè độ ưu tiên. Hằng số: `0` / `1` / `⊤` / `⊥` / `top` / `bot`.

Đầu ra JSON xuất ra AST đã phân tích cú pháp + biểu diễn chuẩn tắc + các biến
tự do — hữu ích cho các tích hợp IDE cần kiểm tra
cấu trúc biên khối lập phương bằng lập trình.

## 17 nguyên thủy chuẩn tắc {#the-17-canonical-primitives}

### Đồng nhất thức (3) {#identity-3}

- **`path`** — đẳng thức có kiểu. `Path A x y` là kiểu của các đường
  từ `x` đến `y` trong `A`.
- **`path_over`** — đường không đồng nhất trên một đường cơ sở. Dùng trong
  tính hàm tử phụ thuộc.
- **`refl`** — tính phản xạ. `refl A x : Path A x x`.

### Phép toán trên đường (4) {#path-operations-4}

- **`sym`** — tính đối xứng của đường. Đẳng hợp (involutive): `sym (sym p) ≡ p`.
- **`trans`** — nối đường. Kết hợp; đơn vị trái + phải
  là `refl`.
- **`ap`** — tác động hàm tử trên đường.
- **`apd`** — tác động hàm tử phụ thuộc.

### Quy nạp (1) {#induction-1}

- **`j_rule`** (bí danh: `j`, `path_induction`) — quy tắc J.
  Quy nạp đường; rút gọn bộ loại trừ trên `refl` về trường hợp
  cơ sở.

### Vận chuyển (3) {#transport-3}

- **`transp`** (bí danh: `transport`) — vận chuyển dọc theo một dải
  kiểu. Nguyên thủy HoTT.
- **`coe`** (bí danh: `coercion`) — ép kiểu qua một đường. Có thể định nghĩa
  bằng `transp`.
- **`subst`** — thế dọc theo một đường.

### Hợp thành (2) {#composition-2}

- **`hcomp`** — hợp thành đồng nhất. Nguyên thủy CCHM
  điều khiển Kan-fibrancy.
- **`comp`** — hợp thành không đồng nhất. Dạng tổng quát hóa của
  `hcomp` trên một dải kiểu biến thiên.

### Dán (2) {#glue-2}

- **`glue`** — dán các kiểu bộ phận dọc theo một mặt.
  Nguyên thủy cho phép đơn giá trị.
- **`unglue`** — hàm hủy cho các hạng từ dán.

### Vũ trụ (2) {#universe-2}

- **`equiv`** — kiểu của các tương đương có kiểu.
- **`univalence`** (bí danh: `ua`) — `Equiv A B → Path U A B`.
  Có thể suy ra một cách kiến thiết từ `Glue`. `ua-unique` thực thi
  tính duy nhất sai khác một đường chuẩn tắc.

## Ranh giới hiện thực {#implementation-boundaries}

CLI phơi bày danh mục nguyên thủy, các quy tắc tính toán có tên và một
trình phân tích cú pháp công thức mặt với cú pháp Unicode và ASCII, độ ưu tiên, dấu ngoặc đơn
và theo dõi biến tự do. Việc phân tích cú pháp và kết xuất một mặt không chứng nhận một
chứng minh khối lập phương.

Người dùng thư viện có thể dùng `FaceFormula::lower_scoped` từ
`verum_verification::cubical` để kiểm tra một phạm vi chiều tường minh và hạ bậc
vào đại số mặt chuẩn tắc của nhân. Các chiều không xác định bị từ chối
trước khi đơn giản hóa. Phép chuẩn hóa bảo toàn sự phân biệt giữa
hai mặt đầu mút và toàn bộ khoảng.

Nhân được nêu hỗ trợ vận chuyển đường thông thường và tạo lập
đường phụ thuộc. `CoreTerm::HComp` tổng quát, `CoreTerm::Glue` tùy ý, và phép loại trừ
kiểu quy nạp bậc cao bị `verum_kernel::infer` từ chối cho tới khi
đầy đủ các phán quyết biên và tính mạch lạc của chúng được hiện thực hóa, trong khi
`verum_kernel::total_glue` cung cấp các quy tắc Glue đẳng cấu nghiêm ngặt được suy dẫn
(`TotalGlue`, `PartialGlue`, `GlueCover`) trên các mặt toàn phần và các phủ
bộ phận hữu hạn. Các quy tắc toán học của danh mục mô tả đầy đủ
các phép toán khối lập phương; chúng không phải bằng chứng cho thấy mọi phép toán đều
được hiện thực hóa ở dạng tổng quát. Xem
[ranh giới chứng minh khối lập phương](/vi/docs/verification/cubical-hott#computational-univalence).

## Sử dụng trong CI {#ci-usage}

Ghim hình dạng của danh mục để bất kỳ commit nào trong tương lai thêm /
xóa một nguyên thủy mà không cập nhật các thành phần tiêu thụ xuôi dòng sẽ thất bại:

```bash
verum cubical primitives --output json | jq '.count' | grep -q '^17$'
verum cubical rules      --output json | jq '.count' | grep -q '^32$'
```

## Tham chiếu chéo {#cross-references}

- **[Danh mục chiến thuật](/vi/docs/tooling/tactic-catalogue)** —
  bề mặt tổ hợp tử điều khiển các thân chứng minh; các nguyên thủy khối lập phương
  là các phép toán cấp nhân mà các chiến thuật thao tác.
- **[Kiểm chứng → cubical-hott](/vi/docs/verification/cubical-hott)**
  — phần tích hợp phía kiểm chứng: cách các nguyên thủy khối lập phương
  tham gia vào `@verify(formal)`.
- **[Trình tạo bài báo tự động](/vi/docs/tooling/auto-paper)** — `doc_anchor`
  của mỗi nguyên thủy được tiêu thụ để tạo siêu liên kết liên định dạng
  ổn định trong các bài báo được kết xuất.
