---
sidebar_position: 6
title: Lý thuyết kiểu lập phương & HoTT
description: "Tài liệu Verum: Lý thuyết kiểu lập phương & HoTT."
locale: "vi"
canonicalId: "verification/cubical-hott"
canonicalSha256: "9efc95f8a7766588"
slug: "/vi/docs/verification/cubical-hott"
---

# Lý thuyết kiểu lập phương và HoTT {#cubical-type-theory-and-hott}

Hệ thống kiểu của Verum bao gồm một phân mảnh **lập phương** (cubical)
— các kiểu đường dẫn (path types), các kiểu quy nạp bậc cao
(higher-inductive types) và tính đơn trị tính toán (computational
univalence). Điều này cho phép lập luận đẳng thức mà SMT thông thường
không thể diễn đạt.

:::caution{title="Chạy các phép toán đường dẫn"}

Trình thông dịch mã byte định giá một đường dẫn phản xạ tại cả hai đầu
mút của khoảng. Với một điểm kiểu số nguyên, hàm này trả về `54`.

```verum
mount core.math.hott.refl;

public fn probe_scalar_point() -> Int {
    @builtin_path_app(refl(54), @builtin_i0)
}
```

Nếu bản thân điểm đó là một hàm, việc gọi kết quả của phép áp dụng
đường dẫn trong trình thông dịch sẽ phát sinh lỗi
`callable ownership requires a declared function carrier`. Dưới quá trình
hạ tầng AOT bản địa (`crates/verum_codegen/src/llvm/instruction.rs`),
`CubicalSubOpcode::PathRefl` hạ tầng trực tiếp xuống IR bản địa
(`lower_value_identity`), trong khi `CubicalSubOpcode::PathApp` thất bại
tường minh trong quá trình hạ tầng LLVM với `LlvmLoweringError::unsupported`
thay vì phát sinh các ký hiệu liên kết chưa được phân giải.

Trình kiểm tra mã nguồn xem xét các toán hạng của biểu thức
`@builtin_*`, bao gồm cả thân bao đóng (closure). Nó theo dõi các phép
mượn mà một kết quả có thể mang ra khỏi bên gọi. Ví dụ, việc trả về
`@builtin_refl(&x)` như một tham chiếu đến biến cục bộ `x` sẽ bị từ
chối.

Trình kiểm tra mã nguồn vẫn có thể chấp nhận một đầu vào kiểu
`HottPath<Int>(2, 5)` làm kết quả kiểu `HottPath<Int>(5, 2)`. Một phép
chứng minh tính đối xứng đòi hỏi phải đảo ngược đường dẫn.
:::

Hàm `core.math.hott.happly<A: Copy, B>(f, g, p, x)` nhận một đường dẫn
giữa hai hàm và áp dụng nó tại một điểm `x` kiểu `A`. Việc định giá
đường dẫn có thể dùng điểm đó lặp đi lặp lại. Ràng buộc `Copy` ngăn
không cho một tham chiếu độc quyền bị nhân bản thông qua các kết quả.

Các đối số của `core.math.cubical.Square<A>` bắt đầu bằng bốn góc
`a00, a01, a10, a11`. Cạnh trên đi từ `a00` đến `a01`, cạnh dưới đi từ
`a10` đến `a11`, cạnh trái đi từ `a00` đến `a10`, và cạnh phải đi từ
`a01` đến `a11`. Trình kiểm tra mã nguồn chấp nhận một cạnh bị đảo
ngược tại ranh giới này.

## Bắt đầu nhanh {#quick-start}

Xây dựng một đường dẫn phản xạ (`refl(x)`) làm chứng cho `HottPath<T>(x, x)` từ
`core.math.hott`:

```verum
mount core.math.hott.{HottPath, refl};

fn identity_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = identity_path(42);
    assert_eq(42, 42);
    print("cubical ok");
}
```

## Tại sao dùng lập phương {#why-cubical}

Đẳng thức truyền thống hoặc là:
- **Mệnh đề (Propositional)**: `a == b` là một mệnh đề; các chứng minh
  sống trong một vũ trụ tách biệt.
- **Định nghĩa (Definitional)**: `a ≡ b` nếu chúng rút gọn về cùng dạng
  chuẩn; quá thô.

**Đẳng thức đường dẫn** tốt hơn: `HottPath<A>(a, b)` là một _đường dẫn
liên tục_ từ `a` đến `b` trong kiểu `A`. Các đường dẫn hợp thành được,
nghịch đảo được và vận chuyển được giá trị — và chúng có tính chất tính
toán, nghĩa là `transport refl x` thực sự rút gọn về `x`.

## Các kiểu đường dẫn {#path-types}

`core/math/hott.vr` của thư viện chuẩn khai báo kiểu này cùng các dạng
nhập / khử của nó. Đây là các chữ ký chuẩn tắc — trình biên dịch gắn mỗi
`@builtin_*` với một toán tử con VBC `CubicalExtended` thông qua các
nhánh `@builtin_refl` / `@builtin_transport` / `@builtin_sym` /
`@builtin_trans` trong
`verum_vbc::codegen::expressions::try_compile_builtin`.

```verum
// Path in type A from a to b. Conceptually a function from the
// interval [0, 1] to A such that p(i0) = a and p(i1) = b.
public type HottPath<A>(a: A, b: A) is @builtin_path;

// Reflexivity
public pure fn refl<A>(x: A) -> HottPath<A>(x, x) {
    @builtin_refl(x)
}

// Inverse (symmetry)
public pure fn sym<A>(a: A, b: A, p: HottPath<A>(a, b)) -> HottPath<A>(b, a) {
    @builtin_sym(p)
}

// Concatenation (transitivity)
public pure fn trans<A>(a: A, b: A, c: A, p: HottPath<A>(a, b), q: HottPath<A>(b, c)) -> HottPath<A>(a, c) {
    @builtin_trans(p, q)
}
```

Một khai báo `@builtin_path` gắn kết một kiểu mang (carrier type) và hai
đầu mút. Cả hai kiểu đầu mút phải phân giải về kiểu mang đó trong mô-đun
khai báo. Một bí danh kiểu trong suốt có thể đặt tên cho kiểu mang.

Cả hai dạng đều đi tới các nhánh sinh mã của chúng và phát sinh toán tử
con `CubicalExtended` tương ứng. Trình kiểm tra kiểu chấp nhận không
gian tên `builtin_`; quá trình hạ tầng phải bảo toàn phép toán đã chọn.

## Khoảng `I` {#the-interval-i}

`core.math.hott` cung cấp hai đầu mút đóng `i0` và `i1`. Phép đảo ngược
hoán đổi chúng. Phép giao (meet) chọn đầu mút thấp hơn và phép hợp (join)
chọn đầu mút cao hơn. Mỗi phép toán này nhận các tọa độ kiểu `I`.

```verum
mount core.math.hott.{I, i0, i1};
mount core.math.cubical.{interval_eq, join as interval_join, meet, rev};

fn endpoint_laws() -> Bool {
    interval_eq(rev(i0), i1) && interval_eq(meet(i1, i0), i0)
        && interval_eq(interval_join(i0, i1), i1)
}
```

`interval_eq` so sánh hai đầu mút và trả về `Bool`.

## Vận chuyển {#transport}

Phép vận chuyển (transport) di chuyển một giá trị dọc theo một đường dẫn
ở cấp độ kiểu:

```verum
public pure fn transport<A, B>(p: HottPath<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

Tính chất then chốt: `transport(refl(A), x) ≡ x` rút gọn theo định
nghĩa. Phép vận chuyển dọc theo một đường dẫn không phải `refl` thực
hiện phép tính được mã hóa trong đường dẫn đó — đối với các đường dẫn
đơn trị, đó chính là hàm tương đương.

## Các kiểu quy nạp bậc cao {#higher-inductive-types}

HIT cho phép các hàm tạo đường dẫn:

```verum
// Circle: one point and one non-trivial loop.
type Circle is
    | Base
    | Loop() = Base..Base;

// Interval: two endpoints and one path between them.
type Interval is
    | Zero
    | One
    | Seg() = Zero..One;

// Propositional truncation: any two elements are path-equal.
type Truncate<A> is
    | inj(A)
    | squash(x: Truncate<A>, y: Truncate<A>) = x..y;
```

Việc khớp mẫu trên một HIT phải xử lý cả hàm tạo giá trị lẫn hàm tạo
đường dẫn; trình biên dịch kiểm tra tính nhất quán.

```verum
fn circle_map<B>(base: B, loop_proof: HottPath<B>(base, base), c: Circle) -> B {
    match c {
        Circle.Base   => base,
        Circle.Loop() => loop_proof,
    }
}
```

## Tính đơn trị tính toán {#computational-univalence}

Tiên đề đơn trị phát biểu rằng: _tương đương kiểu kéo theo đẳng thức
kiểu_. Bộ chuẩn tắc hóa lập phương của Verum triển khai điều này về mặt
tính toán. `ua` được khai báo như một tiên đề Verum trong
`core/math/hott.vr`:

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> HottPath<Type>(A, B)
    ensures forall x: A. transport(result, x) == (e.forward)(x);
```

Vì `ua` được khai báo trong `core/math/hott.vr` mà không có thuộc tính
`@framework(...)`, nó không được báo cáo bởi `verum audit --framework-axioms`
(công cụ vốn liệt kê các khai báo có chú thích `@framework`). Với một
tương đương cụ thể, phép vận chuyển dọc theo `ua(e)` rút gọn theo các quy
tắc của bộ chuẩn tắc hóa lập phương (được triển khai trong
`verum_smt/src/cubical_tactic.rs`):

```verum
let p = ua(int_to_nat_equiv);
let n: Nat = transport(p, 42);
// 1. transport(refl, x)        ↦ x
// 2. transport(ua(e), x)       ↦ e.fwd(x)
// 3. transport(sym(ua(e)), x)  ↦ e.bwd(x)
// 4. hcomp(base, refl(sides))  ↦ base
// 5. (λi. body) @ endpoint     ↦ body[i := endpoint]
// 6. refl(x) @ _               ↦ x
// 7. sym(refl(x))              ↦ refl(x)
// 8. ua(id_equiv)              ↦ refl(Type)
```

Nhân có tên triển khai `Transport` thông thường trên tính phản xạ và phép
rút gọn `PathOver` phản xạ trong
`crates/verum_kernel/src/support.rs::normalize_core`. Các quy tắc này
không thiết lập đầy đủ các nghĩa vụ sợi Kan (Kan-fibrancy).

Các biểu thức thô có tên `CoreTerm::HComp` và `CoreTerm::Glue` bị từ
chối với lỗi `UnsupportedCubical`. Cú pháp của chúng được giữ lại cho
mục đích chẩn đoán, nhưng cả định kiểu lẫn chuẩn tắc hóa đều không diễn
giải tên biến như bằng chứng mặt (face evidence) hay gán quy tắc tổng
quát cho các biểu thức `CoreTerm::HComp` hoặc `CoreTerm::Glue` tùy ý.
Một lược đồ quy tắc trừu tượng được xuất ra hay một mục trong danh mục
không xác lập việc được nhân có tên chấp nhận.

Đại số mặt (face algebra) trong `crates/verum_kernel/src/cofibration.rs`
cung cấp các phép hợp hữu hạn, giao, kéo theo và thu hẹp đầu mút chuẩn
tắc. Các dạng chuẩn bất biến của nó loại bỏ mâu thuẫn, mệnh đề trùng lặp
và mệnh đề bị hấp thụ. Trình phân tích cú pháp kiểm chứng hạ tầng vào
đại số dùng chung này chỉ sau khi kiểm tra mọi chiều được nhắc đến với
một phạm vi tường minh, bao gồm cả các chiều mà sự xuất hiện của chúng
biến mất trong quá trình đơn giản hóa. Bước này kiểm tra công thức mặt;
nó không giải quyết các nghĩa vụ còn lại của biểu thức lập phương. Đặc
biệt, `(i = 0) ∨ (i = 1)` không phải là toàn bộ khoảng.

`crates/verum_kernel/src/interval.rs` cung cấp một đại số khoảng
De Morgan tách biệt: đầu mút, chiều, phép giao, phép hợp, phép nghịch
đảo và phép thế. Các biểu thức chuẩn tắc của nó bảo toàn `i ∧ ~i ≠ 0`
và `i ∨ ~i ≠ 1`; việc coi các khoảng như giá trị Boolean sẽ làm mất
hiệu lực lập luận lập phương. Phép chiếu đầu mút ánh xạ một biểu thức
khoảng vào đại số mặt dùng chung. `Context::extend_dimension` và
`Context::check_interval` kiểm tra một không gian tên chiều riêng biệt
trong `crates/verum_kernel/src/ctx.rs`. `Context::assume_face` thêm các
giả định mặt có phạm vi; `entails_face` kiểm tra độ bao phủ và
`intervals_equal` kiểm tra đẳng thức khoảng dưới mọi hội tuyển (disjunct)
của giả định. Các chiều tự do giữ nguyên cấu trúc De Morgan đầy đủ của
chúng: chỉ khớp tại các đầu mút thôi là không đủ. Lỗi phạm vi bị từ
chối ngay cả dưới các giả định mâu thuẫn. Phép thế khoảng tổng quát trên
các mặt giao hoán với phép chiếu đầu mút.

Tách biệt khỏi `CoreTerm::Glue` thô,
`crates/verum_kernel/src/total_glue.rs` cung cấp **các quy tắc strict-Glue
suy xuất** trên phân mảnh `Pi`/`Sigma`/`Path` giới nội (tối đa 256 nút
AST và độ sâu lồng nhau 16 cho mỗi đầu vào, sổ đăng ký tiên đề rỗng, và
các tầng vũ trụ đóng khớp nhau):

- **Mặt toàn phần (`GlueIndex` / `TotalGlue`):** `GlueIndex::introduce`
  kiểm tra một đẳng cấu nghiêm ngặt (`f : T → A`, `g : A → T`, lát cắt
  định nghĩa, co rút, và tính nhất quán tam giác) trên một mặt được kéo
  theo trong một `Context` không mâu thuẫn, trả về một chứng kiến đồ thị
  `Sigma` đã kiểm tra mà `TotalGlue::unglue` và `GlueIndex::unglue_function`
  của nó phát lại thông qua các phán đoán `Pi`/`Sigma`/`Path` thông
  thường. `GlueIndex::unglue_from_equivalence` xác thực mọi trường của một
  `GlueEquivalence` chuyên biệt (`forward`, `backward`, `fwd`, `bwd`, và
  `proof` `GlueHalfAdjoint` lồng bên trong) đối chiếu với các đường dẫn
  định nghĩa nghiêm ngặt trước khi suy xuất `T → A`.
- **Phủ bộ phận hữu hạn (`GlueCover` / `PartialGlue`):**
  `GlueCover::introduce` kiểm tra một kiểu mang toàn cục và cơ sở với một
  hệ thống hữu hạn các vách bao phủ một mặt có phạm vi (tối đa 8 mệnh đề
  tổng cộng và 16 từ tố trên mỗi mệnh đề), xác minh độ bao phủ vách chính
  xác và sự khớp nhau từng cặp tại phần chồng lấn trên các thớ (fibers),
  cả hai ánh xạ và các điểm trên mọi giao vách khác rỗng, đồng thời hỗ
  trợ phép chiếu toàn cục (`project`), thu hẹp một vách (`restrict`),
  đánh chỉ số lại khoảng (`reindex`), trừu tượng hóa tham số
  (`unglue_function`), và cụ thể hóa biểu thức (`instantiate`) cùng các
  đường dẫn `GlueAgreement` có thể phát lại.

Biểu thức khoảng không phải là các biểu thức thông thường trong một vũ
trụ sợi (fibrant universe). Các quy tắc strict-Glue suy xuất này chỉ
bao phủ các đẳng cấu nghiêm ngặt trong phân mảnh `Pi`/`Sigma`/`Path` giới
nội; chúng không cung cấp bộ ràng buộc đường dẫn lập phương tổng quát,
phép hợp thành Kan `HComp` tổng quát, các tương đương phụ thuộc tùy ý,
hay các quy tắc định kiểu và rút gọn cho `CoreTerm::Glue` thô hoặc giá
trị lúc chạy VBC.

Biểu thức có tên `Transport(p, x)` đòi hỏi `p : Path(Type(u), A, B)` và
`x : A`, và trả về một biểu thức thuộc `B`. Nó chỉ rút gọn về `x` khi
`p` chuẩn tắc hóa thành `Refl(A)`. Các đường dẫn trung tính vẫn giữ
nguyên tường minh. Các tên cục bộ như `i1`, `true` hoặc `1` không mang
thẩm quyền tính toán nào. Biểu thức có tên được tuần tự hóa sử dụng thẻ
`Transport` với hai trường `path` và `value`; các tải trọng `Transp` cũ
có đối số chính quy (regularity) bị từ chối.

Phép toán này không triển khai `transp` lập phương tổng quát. Phép toán
đó đòi hỏi một khoảng có kiểu và một phán đoán tính hằng trên mặt được
chỉ định, như mô tả trong
[quy tắc vận chuyển của Cubical Agda](https://agda.readthedocs.io/en/latest/language/cubical.html#transport).
Nhân có tên không cung cấp phán đoán đó. Quy tắc phản xạ của nó thuộc về
phép khử đồng nhất thức thông thường và không được trình bày như đẳng
thức định nghĩa của Cubical Agda.

Đối với `PathOver(M, p, x, y)`, nhân có tên đòi hỏi bằng chứng
`p : Path(B, a, b)`, một họ `M : B → U`, và các đầu mút `x : M(a)` và
`y : M(b)`. Một chú thích kiểu đường dẫn không thể thay thế cho bằng
chứng đường dẫn. `PathOver(M, Refl(a), x, y)` rút gọn về đường dẫn đồng
nhất `Path(M(a), x, y)`. Các đầu mút trùng nhau của một vòng lặp trung
tính khác không cấp quyền cho phép rút gọn này. Đây là trường hợp phản
xạ của các đường dẫn phụ thuộc được mô tả trong
[A Cubical Approach to Synthetic Homotopy Theory](https://dlicata.wescreates.wesleyan.edu/pubs/lb15cubicalsynth/lb15cubicalsynth.pdf).
Phép khử quy nạp bậc cao vẫn bị từ chối cho đến khi bằng chứng nhất
quán đường dẫn của nó được kiểm tra; xem
[các giới hạn hiện tại](/vi/docs/architecture/verification-pipeline#current-limitations).

## Kiểm kê Cubical Agda {#cubical-agda-inventory}

Tạo tác được xuất `verification/external/agda/KernelSoundness.agda` mô
tả cú pháp và liệt kê các tên quy tắc được hỗ trợ cùng các phần lược bỏ.
Chế độ lập phương của Agda có thể kiểm tra các khai báo này. Tạo tác này
không chứa phép suy xuất nào cho vận chuyển, hợp thành hay dán (gluing)
dành cho trình kiểm tra của Verum. Trình kiểm tra bản địa từ chối `HComp`
và `Glue` ở những nơi đòi hỏi bằng chứng biên. CLI phát lại chạy Lean,
Coq và Isabelle. [Xác minh bằng trình chứng minh ngoài](/vi/docs/architecture/external-prover-verification)

Ứng dụng:
- **Kiểu thương (Quotient types)**: diễn đạt `Q = A / R` như một HIT,
  chứng minh tính chất phổ quát và sử dụng nó về mặt tính toán.
- **Mã hóa hiệu ứng (Effect encodings)**: các monad tự do và bộ xử lý
  hiệu ứng dưới dạng tương đương giữa các đoạn chương trình.
- **Hình thức hóa toán học**: nhóm, vành, phạm trù nơi «tương đương» và
  «bằng nhau» không nên phân kỳ.

## Xóa bỏ chứng minh {#proof-erasure}

Bộ máy lập phương bị **xóa bỏ** trong quá trình sinh mã VBC
(`verum_compiler::phases::proof_erasure`). Đường dẫn, phép vận chuyển và
các nhánh đường dẫn HIT biên dịch thành các phép toán đồng nhất / truyền
qua. Mã của bạn chạy ở tốc độ tối đa; các kiểu chỉ là công cụ tại thời
điểm biên dịch.

## `Equiv<A, B>` {#equiv}

Một tương đương là một hàm `A → B` đi cặp với một nghịch đảo hai phía
cộng với gói nhất quán HoTT đầy đủ. `core/math/hott.vr` của thư viện
chuẩn khai báo kiểu này là:

```verum
public type Equiv<A, B> is {
    forward:  pure fn(A) -> B,
    backward: pure fn(B) -> A,
    fwd:      pure fn(A) -> B,
    bwd:      pure fn(B) -> A,
    proof:    IsEquiv<A, B>,
};
```

Bản ghi lưu trữ bốn giá trị hàm thuần túy tách biệt. Bên trong `core.math.hott`,
`(e.forward)(a)` áp dụng hàm được lưu trong `e.forward` lên `a`. Một
mô-đun nhập vào không thể đọc các trường riêng tư này. Trường `proof`
mang chứng kiến tựa nghịch đảo `IsEquiv<A, B>`.

```verum
public type IsEquiv<A, B> is {
    forward:    pure fn(A) -> B,
    inverse:    pure fn(B) -> A,
    section:    pure fn(b: B) -> HottPath<B>(forward(inverse(b)), b),
    retraction: pure fn(a: A) -> HottPath<A>(inverse(forward(a)), a),
    coherence:  /* HoTT coherence — the two ways of showing
                   f(g(f(a))) = f(a) agree */
};
```

Việc kiến tạo bên trong `core.math.hott` cung cấp cả bốn hàm và bản ghi
chứng minh. Kiểu của các trường cho phép bốn hàm được cung cấp độc lập.

## Chiến thuật cho lập phương {#tactics-for-cubical}

Văn phạm phơi bày ba chiến thuật dành riêng cho lập phương trong quy tắc
sinh `tactic_name`: `cubical`, `category_simp` và `category_law`, cộng
với trình xác minh hạ bậc (descent) `descent_check`.

```verum
theorem circle_loop_squared_is_refl():
    HottPath<Circle>(trans(Base, Base, Base, Loop, Loop), refl(Base))
{
    proof by cubical
}
```

`by cubical` điều phối đến bộ chuẩn tắc hóa lập phương
(`verum_smt::cubical_tactic`), nơi chuẩn tắc hóa các đẳng thức `lhs == rhs`
trên `CubicalNorm` — bao gồm rút gọn đường dẫn (tám quy tắc ở trên) và
chuẩn tắc hóa phép vận chuyển dọc theo `refl` / `ua(e)` / `sym(ua(e))`.
Việc kiểm tra tính nhất quán nhánh trường hợp đường dẫn HIT tổng quát và
các phép rút gọn `Glue` / `Unglue` chưa được triển khai trong
`verum_smt::cubical_tactic` (các quy tắc Glue suy xuất nghiêm ngặt nằm
riêng trong `verum_kernel::total_glue`).

Xem `verum_smt/src/cubical_tactic.rs` để biết cách định tuyến.

## Giới hạn {#limitations}

- **Đẳng thức khả quyết** trong phân mảnh lập phương không mang tính phổ
  quát; một số mục tiêu đường dẫn đòi hỏi biểu thức chứng minh, chứ không
  phải `by auto`.
- **Khớp mẫu HIT** đòi hỏi chứng minh nhất quán cho các nhánh trên hàm
  tạo đường dẫn — trình biên dịch phát sinh chúng khi nghĩa vụ mang tính
  cú pháp, nếu không sẽ yêu cầu người dùng cung cấp.
- **Hiệu năng**: phép rút gọn lập phương có thể tốn kém tại thời điểm
  biên dịch đối với mã sử dụng nhiều kiểu thương. Cơ chế lưu đệm giúp
  giảm nhẹ.
- **Bề mặt thư viện chuẩn đi kèm báo cáo `Unit`.** Các khai báo ở trên
  hoạt động khi bạn tự viết ra — một `type MyPath<A>(a, b) is
  @builtin_path;` cục bộ cùng hàm tạo `@builtin_refl` của nó biên dịch
  và chạy được. Việc gọi các hàm ĐÃ ĐƯỢC LƯU TRỮ (archived) thì không:
  `mount core.math.hott.{refl}; let x: Int = refl(7);` trả lời `expected
  'Int', found 'Unit'`, do đó kho lưu trữ đã không giữ lại kiểu trả về
  đã khai báo của `refl`. Mọi thứ khác trên trang này — tiên đề, bộ
  chuẩn tắc hóa, các toán tử con — đều hiện diện và đã được kiểm tra.

## Khi nào nên sử dụng {#when-to-use}

- Hình thức hóa các cấu trúc đại số (nhóm, vị nhóm, vành).
- Các kiểu thương thực sự phải tính toán được.
- Các tương đương hiệu ứng / chương trình mà bạn muốn dùng làm quy tắc
  viết lại.
- Nghiên cứu — các ứng dụng HoTT trong lĩnh vực của bạn.

Với phần lớn mã Verum — CRUD, giao thức, logic hệ thống — các kiểu tinh
chỉnh và kiểu phụ thuộc là đủ. Lập phương luôn sẵn sàng khi bạn cần đến.

## Xem thêm {#see-also}

- **[Kiểu phụ thuộc](/vi/docs/language/dependent-types)** — Σ, Π, đường
  dẫn ở mức bề mặt; cách chúng đan xen với phần còn lại của ngôn ngữ.
- **[Chứng minh](/vi/docs/verification/proofs)** — DSL chiến thuật và
  vai trò của nhân trong việc kiểm tra lại mọi biểu thức chứng minh lập
  phương.
- **[Tiên đề khuôn khổ](/vi/docs/verification/framework-axioms)** —
  tiên đề hóa các kết quả cận kề HoTT bên ngoài (Lurie HTT ∞-topoi,
  tính nhất quán Baez–Dolan, siêu kết dính Schreiber DCCT) mà việc cơ
  giới hóa nằm ngoài phạm vi.
- **[Kiến trúc → Tích hợp SMT](/vi/docs/architecture/smt-integration)**
  — điều phối chiến thuật lập phương.
- **[Kiến trúc → Nhân tin cậy](/vi/docs/architecture/trusted-kernel)**
  — các quy tắc đường dẫn được hỗ trợ và ranh giới chấp nhận chứng minh
  bản địa.
