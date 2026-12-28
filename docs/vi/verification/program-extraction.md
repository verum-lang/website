---
sidebar_position: 14
title: "Trích xuất chương trình"
description: "Ánh xạ Curry-Howard chuyển chứng minh kiến thiết thành mã thực thi được (Verum / OCaml / Lean / Coq), cùng các lớp bọc liên kết gốc qua realize=."
locale: "vi"
canonicalId: "verification/program-extraction"
canonicalSha256: "2464196067b288f7"
slug: "/vi/docs/verification/program-extraction"
---

# Trích xuất chương trình {#program-extraction}

`verum extract` duyệt qua mọi đánh dấu `@extract` / `@extract_witness` /
`@extract_contract` trong dự án của bạn và phát sinh **nội dung tính toán**
của từng khai báo được đánh dấu dưới dạng mã chạy được ở ngôn ngữ đích. Đây là
phần bổ sung về mặt vận hành cho `verum export` (xuất ra `typed-ir` và
`owl2-fs`, trong khi từ chối các định dạng chứng chỉ trợ lý chứng minh bên
ngoài với mã thoát `106`; xem [Xuất chứng minh](./proof-export.md)).

## Bắt đầu nhanh {#quick-start}

Trích xuất mã thực thi trực tiếp từ một hàm thuần túy đã được kiểm chứng hình thức với
các nghĩa vụ chứng minh được xóa bỏ ở thời điểm chạy:

```verum
@verify(formal)
pure fn min_pair(a: Int, b: Int) -> Int
    where ensures result <= a,
          ensures result <= b
{
    if a <= b { a } else { b }
}

fn main() {
    assert_eq(min_pair(14, 9), 9);
    assert_eq(min_pair(-3, 5), -3);
    print(f"extraction ok: {min_pair(14, 9)}");
}
```

## 1. Nền tảng lý thuyết — tương ứng Curry-Howard {#1-theoretical-underpinning-the-curry-howard-correspondence}

Sự đồng nhất nền tảng của lý thuyết kiểu giữa *chứng minh* và *chương trình* là
điều khiến việc trích xuất trở nên có nghĩa:

```text
                  Phía logic                   Phía tính toán
      ----------------------------       ------------------------------
      Mệnh đề             A              Kiểu                      A
      Chứng minh của A    a : A          Hạng tử kiểu A            a : A
      Kéo theo            A → B          Kiểu hàm                  A → B
      Hội                 A ∧ B          Kiểu tích                 A × B
      Tuyển               A ∨ B          Kiểu tổng                 A + B
      Lượng từ phổ quát   ∀ x:A. P(x)    Hàm phụ thuộc        Π x:A. P(x)
      Lượng từ tồn tại    ∃ x:A. P(x)    Cặp phụ thuộc        Σ x:A. P(x)
      Phủ định            ¬A             Hàm về ⊥             A → Empty
      Đẳng thức (HoTT)    a = b          Kiểu đường dẫn       Path<A>(a,b)
      Tinh chỉnh          {x:A | P(x)}   Sigma trên Bool      Σ x:A. P(x)
```

Do đó, một chứng minh cho `∀x. ∃y. P(x, y)` là một hàm mà với bất kỳ `x` nào,
nó tạo ra cả một `y` lẫn bằng chứng rằng `P(x, y)` đúng. *Nội dung tính toán*
chính là bản thân hàm `λ x → y`; mọi thứ còn lại là bằng chứng dành cho bộ kiểm
chứng.

`verum extract` gắn thẻ loại trích xuất trong bình luận phần đầu được phát sinh
(`@extract` / `@extract_witness` / `@extract_contract`) và phát sinh một giàn
giáo cho ngôn ngữ đích bạn chọn. (Trong bộ phát sinh hiện tại, cả ba đánh dấu
đều dùng cùng quy trình hạ bậc thân hàm `emit_scaffold` và chưa tổng hợp khẳng
định hợp đồng lúc chạy cho `@extract_contract` hoặc trích xuất thân chứng minh
cho `@extract_witness`.)

### Tại sao điều này quan trọng trong thực tế {#why-this-matters-in-practice}

- Mã được đưa vào vận hành thực tế đã *được chứng minh tính đúng đắn từ trước*
  trong bộ kiểm chứng của Verum. Trích xuất không phải một bước chứng minh
  riêng biệt — nó là phép chiếu hạng tử đã được kiểm chứng lên một bề mặt có thể
  thực thi.
- Mã được trích xuất không phụ thuộc vào Verum lúc chạy; bạn có thể đưa nó sang
  bất kỳ môi trường nào biên dịch được OCaml / Lean / Coq hoặc chạy trực tiếp
  bằng Verum.
- Bề mặt lỗi thu hẹp chỉ còn *bộ hạ tầng hạ bậc (lowerer)*, *trình biên dịch
  đích*, và *môi trường thực thi (runtime)* — không thành phần nào trong số đó
  nằm trong TCB chứng minh.

## 2. Ba chế độ trích xuất {#2-the-three-extraction-modes}

| Đánh dấu | Thành phần được phát sinh | Công dụng điển hình |
|--------|-------------------|-------------|
| `@extract` | thân khai báo (lõi thuần đã hạ bậc hoặc giàn giáo) | các thuật toán cụ thể với tiền/hậu điều kiện đã kiểm chứng |
| `@extract_witness` | biểu thức mệnh đề của khai báo (được gắn thẻ `@extract_witness` ở phần đầu) | các đặc tả tồn tại kiến thiết |
| `@extract_contract` | thân khai báo được gắn thẻ `@extract_contract` ở phần đầu (chưa phát sinh tổng hợp khẳng định hợp đồng lúc chạy) | các khai báo ranh giới được đánh dấu để bảo toàn hợp đồng |

Mỗi đánh dấu chấp nhận:

- Một **đích (target)** theo vị trí tùy chọn: `verum` (mặc định), `ocaml`,
  `lean`, hoặc `coq`.
- Một từ khóa tùy chọn **`realize="<fn_name>"`** ủy thác cho một hàm gốc viết
  tay thay vì tổng hợp thân hàm.

Một khai báo đơn lẻ có thể mang nhiều đánh dấu `@extract`; mọi đích đều ghi vào
cùng một thư mục đầu ra phẳng duy nhất (`extracted/<decl>.<ext>`).

### 2.1 `@extract` — trích xuất toàn bộ thân hàm {#2-1-extract-full-body-extraction}

Dùng khi hàm hoặc định lý có nội dung tính toán có nghĩa mà bạn muốn lấy ra làm
mã chạy được:

```verum
@extract
public fn factorial(n: Int { self >= 0 }) -> Int
    ensures result >= 1
{
    if n == 0 { 1 } else { n * factorial(n - 1) }
}
```

Sau `verum extract`, `extracted/factorial.vr` phát sinh giàn giáo đích Verum.
Đối với các đích không phải Verum (`ocaml`, `lean`, `coq`), `emit_scaffold`
hiện phát sinh các giàn giáo đơn vị không đối số (`let factorial () = …`,
`def factorial : Unit := …`, `Definition factorial := … .`) mà không hạ bậc
danh sách tham số hay kiểu trả về, do đó các khai báo có tham số cần nối tham
số trước khi biên dịch dưới `dune`, `lake`, hoặc `coqc`.

### 2.2 `@extract_witness` — trích xuất chỉ nhân chứng {#2-2-extractwitness-witness-only-extraction}

Dùng để đánh dấu các định lý kiến thiết cho trích xuất nhân chứng. Trong bộ
phát sinh hiện tại, `collect_extract_requests` hạ bậc biểu thức `proposition`
của định lý thành một giàn giáo không đối số gắn thẻ `@extract_witness` thay vì
tổng hợp một nhân chứng thực thi được từ thân `proof`:

```verum
@extract_witness(coq)
public theorem isqrt(n: Int { self >= 0 }) -> Int
    ensures result * result <= n
    ensures (result + 1) * (result + 1) > n
{
    proof by induction n
}
```

### 2.3 `@extract_contract` — trích xuất bảo toàn hợp đồng {#2-3-extractcontract-contract-preserving-extraction}

Đánh dấu một khai báo có kiểu tinh chỉnh dự kiến được kiểm tra tại ranh giới
FFI hoặc ranh giới ít định kiểu hơn:

```verum
@extract_contract(ocaml)
public fn safe_divide(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

Trong bộ phát sinh hiện tại (`emit_scaffold`), `@extract_contract` ghi lại
loại đánh dấu trong bình luận phần đầu tệp và phát sinh cùng một giàn giáo
thân hàm đã hạ bậc như `@extract` — việc chèn khẳng định lúc chạy tự động hiện
chưa được sinh ra.

## 3. Các đích và quy ước theo từng đích {#3-targets-and-per-target-conventions}

| Đích | Phần mở rộng | Bình luận | Cú pháp khối | Dạng mô-đun |
|--------|-----------|---------|--------------|--------------|
| `verum` | `.vr` | `//` | `{ … }` | kiểm tra lại bằng `verum check` |
| `ocaml` | `.ml` | `(* … *)` | `let x () = …` | `dune build` / OCaml 5.x |
| `lean` | `.lean` | `--` / `/-- … -/` | `def x : Unit := …` | `lake build` / Lean 4 |
| `coq` | `.v` | `(* … *)` | `Definition x := … .` | `coqc` / Coq 8.x |

Đường dẫn đầu ra mặc định là `<project>/extracted/<decl-name>.<ext>`; ghi đè
bằng `--output <dir>`.

### 3.1 Ma trận độ bao phủ {#3-1-coverage-matrix}

Các bộ hạ bậc OCaml / Lean / Coq được *thiết kế với độ bao phủ từng phần* —
chúng dịch phần lõi hàm thuần một cách tự nhiên theo chuẩn ngôn ngữ đích và lùi
về giàn giáo bình luận siêu dữ liệu cho các cấu trúc nằm ngoài từ vựng của
chúng. Đích `verum` mang tính cấu trúc (chữ ký + thân hàm nguyên văn) và bao
phủ mọi thứ `verum check` chấp nhận.

| Cấu trúc | Verum | OCaml | Lean 4 | Coq |
|-----------|:-----:|:-----:|:------:|:---:|
| Hằng nguyên thủy (Int, Bool, Char, Text, Float) | ✓ | ✓ | ✓ | ✓ |
| Biến / đường dẫn | ✓ | ✓ (đã biến đổi tên) | ✓ | ✓ |
| Toán tử hai ngôi (+ − * / %) | ✓ | ✓ | ✓ | ✓ (mod) |
| So sánh (== != < ≤ > ≥) | ✓ | ✓ | ✓ | ✓ (`=?`,`<?`) |
| Thao tác bit (&, \|, ^, <<, >>) | ✓ | `land` / `lor` / v.v. | `&&&` / `\|\|\|` | ✗ (chỉ tiền tố) |
| Logic && / \|\| | ✓ | ✓ | ✓ | `andb` / `orb` |
| Nối chuỗi/danh sách `++` | ✓ | `@` | `++` | `++` |
| Toán tử một ngôi `-` / `!` | ✓ | ✓ | ✓ | `negb` |
| `let x = e in body` | ✓ | ✓ | `let x := e; body` | `let x := e in body` |
| `if-then-else` | ✓ | ✓ | ✓ | ✓ |
| Lời gọi hàm | ✓ | ✓ | ✓ | ✓ |
| Lời gọi phương thức `recv.m(args)` | ✓ | `(m recv args)` | `(recv.m args)` | `(m recv args)` |
| Truy cập trường `recv.field` | ✓ | `recv.field` | `recv.field` | `(field recv)` |
| Đường ống `\|>` | ✓ | ✓ (bản địa) | ✓ (bản địa) | `(f x)` (viết lại) |
| Bộ (Tuples) `(a, b)` | ✓ | ✓ | ✓ | ✓ |
| Chỉ mục bộ `t.0` / `t.1` | ✓ | `fst`/`snd` | `t.fst`/`t.snd` | `fst`/`snd` |
| Truy cập chỉ mục `arr[i]` | ✓ | `Array.get` | `arr[i]!` | ✗ (cần giá trị mặc định) |
| Kết hợp rỗng `a ?? b` | ✓ | match-on-Option | match-on-`some` | match-on-`Some` |
| Biểu thức match | ✓ | ✓ | ✓ | ✓ |
| Bao đóng `\|x, y\| e` | ✓ | `fun x y -> e` | `fun x y => e` | `fun x y => e` |
| Mệnh đề bảo vệ nhánh match | ✓ | ✗ | ✗ | ✗ |
| Bao đóng có `async` / `move` / ngữ cảnh | ✓ | ✗ | ✗ | ✗ |
| Phương thức tổng quát với `<T>` | ✓ | ✗ | ✗ | ✗ |
| `for` / `while` / `loop` | ✓ | ✗ | ✗ | ✗ |
| Đột biến, async, await | ✓ | ✗ | ✗ | ✗ |
| Mẫu bản ghi / lát cắt / khoảng | ✓ | ✗ | ✗ | ✗ |

Khi một dạng con không được hỗ trợ, bộ hạ bậc trả về `None` và bộ phát sinh lùi
về một bình luận siêu dữ liệu chứa mã nguồn Verum gốc để dịch thủ công:

```ocaml
(* @extracted body (Verum source — lowering pending):
public fn run(state: &mut State) {
    state.tick();
    if state.done() { return; }
    run(state)
}
*)
let run () = (* body pending *) ()
```

Cách này giữ cho tệp hợp lệ về mặt cấu trúc (biên dịch được như một stub) mà
không âm thầm phát sinh mã sai.

### 3.2 Biến đổi tên định danh {#3-2-identifier-mangling}

OCaml có quy tắc định danh chặt chẽ hơn Verum:

- Các định danh Verum gồm chữ-số + dấu gạch dưới — vốn đã hợp lệ trong OCaml.
- Các tên Verum bắt đầu bằng chữ số được thêm tiền tố `_` (ví dụ `1foo` →
  `_1foo`).
- Các ký tự không phải chữ-số trong tên do người dùng định nghĩa được ánh xạ
  thành `_` (ví dụ `plus.comm` → `plus_comm`).
- Tên gắn kết OCaml mức đỉnh (`mangle_ocaml_ident`) thêm tiền tố `_` vào các
  tên bắt đầu bằng chữ hoa ASCII và chuyển chữ cái đầu thành chữ thường (ví dụ
  `Foo` → `_foo`), trong khi `ocaml_lower::mangle_ident` ở mức biểu thức giữ
  nguyên các hàm tạo biến thể viết hoa.

Các bộ phát sinh Lean và Coq không biến đổi tên định danh.

### 3.3 Thoát ký tự trong chuỗi {#3-3-string-escaping}

Quy ước dấu ngoặc kép và ký tự thoát của từng đích đều được tôn trọng:

| Đích | `"` | `\` | xuống dòng | không phải ASCII |
|--------|-----|-----|---------|-----------|
| OCaml  | `\"` | `\\` | `\n` | giữ nguyên truyền thẳng (UTF-8) |
| Lean   | `\"` | `\\` | `\n` | giữ nguyên truyền thẳng (UTF-8) |
| Coq    | `""` | giữ nguyên truyền thẳng | giữ nguyên truyền thẳng | giữ nguyên truyền thẳng |

## 4. Chỉ thị `realize="<fn_name>"` {#4-the-realize-directive}

`realize=` ngắt mạch đường dẫn tổng hợp thân hàm: thay vì hạ bậc hạng tử chứng
minh, bộ phát sinh tạo ra một lớp bọc mỏng ủy thác cho hàm gốc có tên được chỉ
định. Chữ ký bề mặt đã kiểm chứng được bảo toàn; thân hàm trở thành một lời gọi
ủy thác duy nhất.

Đây là mẫu chuẩn mực để gắn kết một đặc tả đã kiểm chứng vào một hàm nội tại
lúc chạy (runtime intrinsic), lớp bọc lời gọi hệ thống ngoại lai, hoặc hàm cơ
sở SIMD/hợp ngữ viết tay — mà không làm mất các kiểu đã được kiểm tra chứng
minh ở ranh giới.

### 4.1 Khi nào nên dùng {#4-1-when-to-use-it}

- Chứng minh nắm bắt *hợp đồng* của một hàm cơ sở vốn đã tồn tại trong một môi
  trường thực thi khác (libc, OpenSSL, một hàm nội tại phần cứng).
- Thân hàm Verum là phần giữ chỗ hoặc mã giả không phải là đường dẫn thực thi
  dự kiến lúc chạy.
- Bạn muốn bộ kiểm chứng thực thi một tinh chỉnh tại điểm gọi nhưng phép tính
  thực tế phải chạy vào một bản cài đặt đã tinh chỉnh thủ công.

### 4.2 Dạng lớp bọc theo từng đích {#4-2-per-target-wrapper-shapes}

| Đích | Lớp bọc |
|--------|---------|
| Verum  | `@extracted public fn name(...) { native_fn() }` |
| OCaml  | `let name () = native_fn ()` |
| Lean   | `def name : Unit := native_fn ()` |
| Coq    | `Definition name := native_fn tt.` |

### 4.3 Ví dụ thực hành — liên kết `realize` gốc {#4-3-worked-example-x25519-binding}

```verum
// Ví dụ minh họa liên kết `@extract(ocaml, realize = ...)` cho một lớp bọc
// phép nhân vô hướng X25519 (trong thư viện chuẩn, `core/security/ecc/x25519.vr`
// liên kết trực tiếp qua `@intrinsic("verum.x25519.scalar_mult")` thay vì
// `@extract`). Truyền tường minh `ocaml` sẽ chọn đầu ra `.ml`; bỏ qua đích
// sẽ mặc định là `verum` (`.vr`).

@extract(ocaml, realize = "verum_runtime_x25519_scalar_mult")
public fn x25519_scalar_mult(
    scalar: [Byte; 32],
    u:      [Byte; 32]
) -> [Byte; 32] {
    // Thân hàm là phần giữ chỗ — liên kết realize sẽ tiếp quản tại
    // thời điểm trích xuất. Bộ kiểm chứng vẫn kiểm tra kiểu bề mặt,
    // nên bên gọi nhận được chữ ký đã kiểm tra chứng minh mà không phải
    // trả chi phí cho bản chuyển ngữ tham chiếu bằng Verum.
    ...
}
```

Sau `verum extract`, đầu ra OCaml là:

```ocaml
(* Extracted by `verum extract` (no body — signature-only scaffold) *)
(* Source declaration: x25519_scalar_mult :: src/main.vr            *)
(* Extraction kind:    @extract(ocaml)                              *)
(* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
(* @extracted (realize) *)
let x25519_scalar_mult () = verum_runtime_x25519_scalar_mult ()
```

Bạn có thể kết hợp một đích tường minh với `realize=`:

```verum
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }
```

### 4.4 Nhiều đích, một liên kết {#4-4-multiple-targets-one-binding}

Xếp chồng các đánh dấu `@extract` để phân phối một liên kết realize duy nhất
ra các họ đích khác nhau:

```verum
@extract(ocaml, realize = "verum_runtime_blake3")
@extract(lean,  realize = "Verum.Runtime.blake3")
@extract(coq,   realize = "blake3_extern")
public fn blake3(input: List<Byte>) -> [Byte; 32] { ... }
```

## 5. Quy trình CLI — `verum extract` {#5-cli-workflow}

```text
verum extract [<file.vr>] [--output <dir>]
```

| Tham số | Ý nghĩa |
|----------|---------|
| (không tham số) | duyệt mọi tệp `.vr` dưới thư mục manifest |
| `<file.vr>` | chỉ quét tệp được chỉ định |
| `--output <dir>` | ghi vào `<dir>/` (mặc định `extracted/`) |

Mã thoát:

- `0` — chạy xong hoàn tất (bao gồm khi không tìm thấy đánh dấu nào hoặc khi
  từng tệp riêng lẻ không phân tích được bị đếm là `skipped`).
- khác 0 — lỗi IO hoặc lỗi tham số CLI nghiêm trọng.

`discover_vr_files` duyệt cây dự án thông qua `walkdir::WalkDir` (theo thứ tự
hệ thống tệp, không sắp xếp) và ghi một tệp cho mỗi khai báo được trích xuất
vào `<output>/<decl>.<ext>`.

## 6. Dấu vết kiểm toán và ranh giới tin cậy {#6-audit-trail-and-trusted-boundary}

Mỗi tệp được phát sinh mang một phần đầu (header) nêu rõ:

1. Loại trích xuất (`@extract` / `@extract_witness` / `@extract_contract`).
2. Đích.
3. Tệp `.vr` nguồn nơi khai báo xuất phát.
4. Có liên kết `realize=` nào đang có hiệu lực hay không, và tên hàm gốc được
   liên kết.
5. Việc hạ bậc thân hàm đã thành công hay đã lùi về giàn giáo bình luận siêu dữ
   liệu.

Năm dòng này ổn định, máy đọc được, và được thiết kế để các kiểm toán viên tuyến
sau có thể `grep` dễ dàng:

```text
$ grep -r "Realize binding:" extracted/
extracted/x25519_scalar_mult.ml: (* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
extracted/blake3.lean:           -- Realize binding: delegates to native `Verum.Runtime.blake3`.
```

Các liên kết realize là một phần của ranh giới tin cậy — bộ kiểm chứng đã
chứng minh *bề mặt*, không phải bản cài đặt gốc. Hãy theo dõi chúng một cách
tường minh trong kiểm toán chuỗi cung ứng của bạn.

## 7. So sánh — extract so với export {#7-comparison-extract-vs-export}

| Trục so sánh | `verum extract` | `verum export` |
|------|-----------------|----------------|
| Đầu ra | mã chạy được / giàn giáo | IR định kiểu có phiên bản (`typed-ir`) hoặc ontology Cú pháp kiểu hàm OWL 2 (`owl2-fs`) |
| Đích mặc định | Verum (kiểm tra lại được) | không có (bắt buộc truyền `--to`) |
| Các đích được hỗ trợ | `verum` / `ocaml` / `lean` / `coq` | `typed-ir` / `owl2-fs` (các định dạng trợ lý chứng minh bên ngoài `dedukti`, `coq`, `lean`, `agda`, `metamath` bị từ chối với mã thoát `106` trước khi ghi tệp) |
| Bộ điều khiển theo khai báo | các thuộc tính định kiểu `@extract*` | một tệp đã kiểm tra (`typed-ir`) hoặc các thuộc tính `@owl2_*` của dự án (`owl2-fs`) |
| Đường dẫn đầu ra mặc định | `extracted/<decl>.<ext>` | `<source>.vtir` (`typed-ir`) hoặc `certificates/owl2-fs/export.ofn` (`owl2-fs`) |
| Hỗ trợ `realize=` | có | không |

Dùng `verum extract` khi bạn muốn **mã chạy được** rút ra từ các khai báo đã
kiểm chứng. Dùng `verum export --to typed-ir` hoặc `--to owl2-fs` cho các tạo
tác AST định kiểu hoặc ontology OWL 2; đối với chứng chỉ chứng minh gốc đã kiểm
tra (`verum-native/1` / `.vproof`), xem [Xuất chứng minh](./proof-export.md) và
[Phát lại chứng minh gốc](../tooling/native-proof-replay.md).

## 8. Các mẫu và công thức phổ biến {#8-common-patterns-and-recipes}

### 8.1 Trích xuất đa đích {#8-1-multi-target-extraction}

Phát sinh cùng một định nghĩa đã kiểm chứng sang nhiều ngôn ngữ đích bằng cách
xếp chồng các đánh dấu `@extract`:

```verum
@extract(verum)
@extract(coq)
@extract(lean)
public fn safe_div(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

Đường ống CI (sau khi nối chữ ký tham số vào bất kỳ giàn giáo đơn vị không phải Verum nào):

```bash
verum extract --output build/extracted
verum check build/extracted/safe_div.vr
```

### 8.2 Đánh dấu xuất FFI bằng `@extract_contract` {#82-refinement-preserving-ffi-export}

Gắn thẻ các khai báo ranh giới bằng `@extract_contract` để bước rà soát và
công cụ tuyến sau biết rằng kiểu tinh chỉnh mang theo hợp đồng (lưu ý rằng
`emit_scaffold` hiện tại ghi nhận `@extract_contract` trong bình luận phần đầu
mà chưa tổng hợp các khẳng định lúc chạy):

```verum
@extract_contract(ocaml)
public fn rope_index(
    r: Rope,
    i: Int { 0 <= self && self < r.len() }
) -> Char { r.char_at(i) }
```

### 8.3 Đặc tả đã kiểm chứng, cài đặt tinh chỉnh thủ công {#8-3-verified-spec-hand-tuned-implementation}

Gắn một bề mặt đã kiểm chứng vào một thủ tục tinh chỉnh thủ công mà không làm
mất chữ ký đã kiểm tra chứng minh:

```verum
@extract(realize = "blake3_simd")
public fn blake3(input: List<Byte>) -> [Byte; 32] {
    // Thân hàm Verum chứng minh hậu điều kiện; liên kết realize
    // định tuyến các lời gọi lúc chạy tới hàm cơ sở SIMD.
    ...
}
```

### 8.4 Trích xuất chọn lọc {#8-4-selective-extraction}

Chỉ duyệt một tệp duy nhất:

```bash
verum extract src/crypto/spec.vr --output build/crypto-extracted
```

Hữu ích cho các vòng lặp CI nội bộ gọn nhẹ khi việc duyệt toàn bộ dự án là dư
thừa.

## 9. Các cạm bẫy phổ biến {#9-common-pitfalls}

- **Việc bộ hạ bậc lùi bước không phải là thất bại.** Một giàn giáo bình luận
  siêu dữ liệu trong đầu ra OCaml/Lean/Coq có nghĩa là cấu trúc đó đã vượt ra
  ngoài tập con bao phủ từng phần; mã nguồn Verum đã kiểm chứng vẫn được giữ
  nguyên trong bình luận. Bạn có thể tự dịch tay hoặc giữ đích Verum.
- **`realize=` bỏ qua hoàn toàn bước hạ bậc thân hàm.** Nếu bạn đặt
  `realize="..."` thì thân hàm sẽ bị thay thế vô điều kiện bằng lớp bọc ủy
  thác — bộ hạ bậc không bao giờ được gọi. Chỉ dùng cách này khi bạn tường minh
  *muốn* liên kết đó.
- **Cú pháp đích theo chuẩn riêng từng đích, không phải Verum nguyên văn.**
  `Eq` hạ bậc thành `=` trong OCaml, `==` trong Lean (đẳng thức lúc chạy
  Decidable), `=?` trong Coq (đẳng thức Bool của mathcomp). Hãy đọc bảng độ
  bao phủ ở §3.1 trước khi phụ thuộc vào một bề mặt cụ thể.
- **Các định danh bị biến đổi tên (chỉ OCaml).** Đầu ra OCaml mức đỉnh biến
  đổi `plus.comm` thành `plus_comm` và `Foo` bắt đầu bằng chữ hoa thành `_foo`.
  Các bộ phát sinh Lean và Coq giữ nguyên tên định danh Verum mà không biến
  đổi.
- **Các mệnh đề bảo vệ nhánh match bị bỏ qua.** Một nhánh `match` có mệnh đề
  bảo vệ `when` sẽ trả về `None` từ bộ hạ bậc (lùi bước an toàn). Hãy cấu
  trúc lại thành `if` lồng nhau bên trong thân nhánh để bộ hạ bậc từng phần xử
  lý được.

## 10. Xem thêm {#10-see-also}

- **[Tham chiếu → Sổ đăng ký thuộc tính](/vi/docs/reference/attribute-registry#program-extraction)** — bảng thuộc tính đầy đủ.
- **[Tham chiếu → Lệnh CLI](/vi/docs/reference/cli-commands#verum-extract-file-output-dir)** — tham chiếu các cờ.
- **[Kiểm chứng → Xuất chứng minh](/vi/docs/verification/proof-export)** — xuất *chứng chỉ chứng minh* (thay vì nội dung chương trình).
- **[Kiểm chứng → Quy trình CLI](/vi/docs/verification/cli-workflow)** — toàn bộ bề mặt CLI kiểm chứng.
- **[Ngôn ngữ → thuộc tính](/vi/docs/language/attributes)** — hướng dẫn sử dụng thuộc tính ở mức ứng dụng.
