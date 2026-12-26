---
sidebar_position: 5
title: Kiểu phụ thuộc
description: "Tài liệu Verum: Kiểu phụ thuộc."
locale: "vi"
canonicalId: "language/dependent-types"
canonicalSha256: "093fa3fb48e8283a"
slug: "/vi/docs/language/dependent-types"
---

# Kiểu phụ thuộc {#dependent-types}

Verum hỗ trợ kiểu phụ thuộc đầy đủ — những kiểu dữ liệu phụ thuộc vào giá trị.
Các ứng dụng thực tế bao gồm mảng được đánh chỉ số theo độ dài, API mang theo chứng minh,
và các kiểu quy nạp bậc cao lập phương (cubical higher-inductive types).

:::caution{title="Phần kiểu đường đi (path-type) là bề mặt dự kiến, chưa phải bề mặt hoạt động hoàn chỉnh"}

Các kiểu Σ, kiểu Π và những ví dụ đánh chỉ số độ dài
trên trang này đều hoạt động. Khối **đường đi / HoTT** ở phần dưới gặp hai
vấn đề mà người đọc sẽ vấp phải ngay lập tức.

**Đưa thư viện đi kèm vào sẽ dừng lại ở bộ kiểm tra kiểu.**
`core/math/hott.vr` gọi kiểu này là `HottPath`, chứ không phải `Path`:

```
mount core.math.hott.{ HottPath, refl };
fn same_value<T>(x: T) -> HottPath<T>(x, x) { refl(x) }

error<E400>: Type mismatch: expected '@builtin_path', found 'Unit'
```

**Tự viết lại các khai báo đó thì biên dịch và chạy được — nhưng lại không kiểm tra gì cả.** Các lời gọi `@builtin_*` thực sự đi tới mã byte `CubicalExtended` thật, vì vậy một chương trình xây dựng theo cách này có tạo ra giá trị. Tuy nhiên, kiểu mà nó tạo ra lại hợp nhất với mọi thứ:

```verum
public type MyPath<A>(a: A, b: A) is @builtin_path;
public fn myrefl<A>(x: A) -> MyPath<A>(x, x) { @builtin_refl(x) }

fn main() { let x: Int = myrefl(7); }
```

Tệp đó kiểm tra kiểu sạch sẽ, chạy được và in ra `x=nil` — một kiểu đường đi được chấp nhận
ở nơi đòi hỏi `Int`, và không trả về gì cả. Không phải là bộ kiểm tra
không nhìn thấy hình thái này; một kiểu thông thường ở cùng vị trí đó sẽ bị
từ chối:

```verum
public type Wrapped is { v: Int };
public fn wrap(x: Int) -> Wrapped { Wrapped { v: x } }

fn main() { let x: Int = wrap(7); }
// error<E400>: Type mismatch: expected 'Int', found 'Wrapped'
//   — this block is a counter-example; the refusal IS the point.
```

Việc từ chối bị mất riêng đối với một kiểu được khai báo thông qua
`@builtin_path`, và nguyên nhân nằm ở bộ kiểm tra kiểu chứ không phải ở
khâu sinh mã. `@builtin_*` là một không gian tên mở mà ý nghĩa của nó nằm tại
vị trí khai báo trong thư viện chuẩn, nên bước suy luận cấp cho mọi tên nằm dưới nó một *biến
kiểu mới* — và biến kiểu này hợp nhất với `Int`, với `Wrapped`, với bất kỳ thứ gì
mà chữ ký bao quanh vô tình khai báo.

Mặc dù `@builtin_refl(x)` biên dịch thành nhánh mã byte `CubicalExtended` mà không phát ra `E0410`, bước suy luận vẫn gán cho các lời gọi `@builtin_*` biến kiểu mới đó — vì vậy một chữ ký không khớp như `let x: Int = myrefl(7);` không bị từ chối ở thời điểm kiểm tra kiểu. Hãy xem các bảo đảm ở mức kiểu trong các ví dụ HoTT dưới đây là ý định thiết kế cho đến khi việc định kiểu `@builtin_*` được nối kết với các khai báo trong thư viện chuẩn của chúng.
:::

## Kiểu Sigma (cặp phụ thuộc) {#sigma-types-dependent-pairs}

```verum
// Một vector có độ dài là một phần của kiểu dữ liệu.
type Vec is n: Int, data: [Int; n];

fn push(v: Vec, x: Int) -> Vec {
    (v.n + 1, v.data.push(x))
}
```

Cú pháp `name: Type` ở vị trí `type ... is` giới thiệu một
gắn kết phụ thuộc. Thành phần thứ hai và các thành phần sau đó có thể tham chiếu tới các tên
đứng trước.

## Kiểu Pi (hàm phụ thuộc) {#pi-types-dependent-functions}

```verum
// Một hàm có kiểu trả về phụ thuộc vào đối số của nó.
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}

// Bên tiêu thụ
fn main() {
    let xs: [Int; 10] = replicate(10, 0);
}
```

Kiểu Π phát sinh tự nhiên từ các kiểu tinh chỉnh: kiểu trả về `[T; n]`
phụ thuộc vào _giá trị_ `n`, chứ không phải một chữ số ở mức kiểu.

### Hai dạng bề mặt của Π {#the-two-surface-forms-of-π}

Verum cho phép bạn viết một hàm phụ thuộc theo hai cách tương đương nhau.
Cả hai đều được tinh chế (elaborate) thành cùng một kiểu hàm phụ thuộc lõi (`Π`) trong
nhân.

**1. Chữ ký `fn` phụ thuộc giá trị** — dạng dùng hằng ngày:

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}
```

**2. Mệnh đề hợp đồng `requires` / `ensures`** — được ưu tiên khi quan hệ
phức tạp hoặc khi bạn muốn liên hệ đầu vào và đầu ra một cách tường minh:

```verum
fn push<T: Clone>(v: &List<T>, x: T) -> List<T>
    ensures result.len() == v.len() + 1
{
    let mut out = v.clone();
    out.push(x);
    out
}
```

:::caution{title="Không có cú pháp bề mặt `Pi` tường minh"}
`Π` là tên gọi của nhân dành cho kiểu hàm phụ thuộc, không phải
thứ bạn tự viết ra. `type ReplicateOf<T> is Pi (n: Int) . [T; n];`
là một lỗi phân tích cú pháp — bộ phân tích dừng lại ở dấu `.`. Hãy tự viết
hàm phụ thuộc theo một trong hai dạng trên, và để nó tự tinh chế.

Điều tương tự cũng áp dụng cho cách viết gắn kết ẩn được mô tả bên dưới:
`Pi { k: K } (m: Map<K, V>) . Maybe<V>` cũng không phân tích được.
Các tham số ẩn được viết ngay trên danh sách kiểu tổng quát của chính hàm đó. Trong chữ ký
định lý được tinh chế theo `verum-source-pi-id/1`, các giả thiết quy luật phụ thuộc bậc cao
cũng có thể được viết dưới dạng kiểu hàm hạng 2 chỉ dành cho meta
`fn<i: meta X>() -> E(...)` và được cụ thể hóa qua phép áp dụng hạng thức tường minh
`law(j)`, khớp với `forall i: X. ...` khi phát lại bản địa.
:::

### Tham số ẩn {#implicit-parameters}

Một bộ gắn kết Π viết với cặp ngoặc nhọn là **ẩn (implicit)** — được điền tự động bởi
suy luận tại vị trí gọi, theo cách Agda và Lean xử lý:

Trong Verum, bộ gắn kết đó chính là danh sách tham số tổng quát của chính hàm —
không có cách viết `Pi` tách biệt nào để ghi nó:

```verum
fn lookup<K, V>(m: Map<K, V>) -> Maybe<V> { Maybe.None }
```

Bên gọi viết `lookup(my_map)` và trình biên dịch tổng hợp `K`
và `V` từ đối số. Hãy dùng tham số ẩn cho các chỉ số mang chứng minh
vốn không nên làm rối vị trí gọi.

### Vũ trụ của một Π {#universe-of-a-π}

Một kiểu Π mặc định sống trong `max(u_domain, u_codomain)`, trong đó các
vũ trụ (universe) là vũ trụ của bộ gắn kết và phần thân. Nếu phần thân rơi vào
`Prop`, thì Π cũng rơi vào `Prop` — đây là quy tắc `imax` giúp các
mệnh đề có tính phi vị từ (impredicative). Xem [Vũ trụ (Universes)](./universes.md) để biết
toàn bộ câu chuyện.

### Mối liên hệ với kiểu tinh chỉnh {#relationship-to-refinement-types}

Một tinh chỉnh `T { P(self) }` chính xác là một Σ (cặp phụ thuộc)
`Σ (x: T) . P(x)` với `P(x) : Prop`. Đối ngẫu của nó, một tinh chỉnh trên *đầu ra*
của hàm, chính xác là một Π: `Π (x: A) . { y: B | Q(x, y) }`.
Cả hai được viết ở đây bằng ký hiệu toán học, không phải cú pháp Verum.
Kiểu tinh chỉnh và kiểu phụ thuộc là **hai cú pháp cho cùng một bộ máy**.

## Tính toán ở mức kiểu {#type-level-computation}

```verum
type Apply<F<_>, A> is F<A>;

type Matrix<R: meta Int, C: meta Int, T> is
    { data: [[T; C]; R] };

fn mul<A: meta Int, B: meta Int, C: meta Int, T: Numeric>(
    m1: &Matrix<A, B, T>,
    m2: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    // hình dạng được kiểm tra ở mức kiểu
    ...
}
```

Gọi `mul` với các hình dạng không tương thích là một lỗi biên dịch, không phải
lỗi hoảng loạn (panic) lúc chạy.

## Kiểu đường đi (lập phương / cubical) {#path-types-cubical}

Một `Path<A>(a, b)` là chứng minh rằng `a` và `b` bằng nhau với tư cách phần tử của
`A`. Kiểu đường đi mang ý nghĩa tính toán trong Verum — các chứng minh
đẳng thức chính là _dữ liệu_ mà bạn có thể vận chuyển (transport) dọc theo đó.

```verum
// Tính phản xạ: mọi giá trị đều bằng nhau theo đường đi với chính nó.
fn refl<A>(x: A) -> Path<A>(x, x) {
    @builtin_refl(x)
}

// Tính đối xứng: đảo ngược một đường đi.
fn sym<A>(a: A, b: A, p: Path<A>(a, b)) -> Path<A>(b, a) {
    @builtin_sym(p)
}

// Vận chuyển dọc theo một đường đi: chuyển một giá trị từ kiểu này sang kiểu bằng nhau khác.
fn transport<A, B>(p: Path<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

Giống như `@builtin_refl` ở trên, `@builtin_sym` và `@builtin_transport` đi tới các nhánh
mã byte `CubicalExtended` của chúng mà không gặp `warning<E0410>`, trong khi suy luận kiểu
hiện tại gán cho các lời gọi `@builtin_*` một biến kiểu mới — vì vậy hãy xem khối này
như bề mặt dự kiến hơn là đẳng thức đường đi được cưỡng chế bởi kiểu.

Thư viện chuẩn cung cấp các mục này trong `core/math/hott.vr` dưới tên gọi
`HottPath` — ở đây được viết là `Path` cho dễ đọc, vì vậy hãy sao chép tên
từ thư viện thay vì từ khối mã này. Các nội hàm `@builtin_*`
ở vế phải thực sự được trình biên dịch gắn kết với họ mã lệnh VBC
`CubicalExtended`, mỗi thứ một nhánh trong
`verum_vbc::codegen::expressions::try_compile_builtin`.

Điều *chưa* có mặt là KIỂU (TYPE) của chúng — và lý do cụ thể hơn
nhiều so với "chưa có nhánh xử lý". Bộ suy luận có một nhánh riêng cho toàn bộ
tiền tố `builtin_`, và thứ nhánh đó trả về là một *biến kiểu mới*:
kiểu thực sự của tên đó nằm ở vị trí khai báo trong thư viện chuẩn, chứ không nằm trong một bảng
bên trong trình biên dịch, vì vậy kiểm tra hai chiều (bidirectional checking) được kỳ vọng sẽ hợp nhất
biến đó với kiểu mà chữ ký bao quanh khai báo. Một biến mới
hợp nhất với mọi thứ, đó chính xác là lý do chữ ký được chấp nhận
mà phần thân không bao giờ mâu thuẫn với nó — hãy xem hộp ở đầu trang
này để biết điều đó khiến bạn phải trả giá gì.

## Kiểu khoảng {#interval-type}

Kiểu nguyên thủy tích hợp sẵn `Interval` (được đặt bí danh là `I` trong `core.math.hott`)
là miền xác định của các đường đi: nó có hai điểm đầu mút `i0` và `i1` cùng một
cấu trúc đại số De Morgan liên tục.

```verum
type PathLike<A> is fn(i: Interval) -> A;
// với p(i0) = a và p(i1) = b
```

Các phép toán nguyên thủy:
- `i0, i1` — hai điểm đầu mút.
- `meet(i, j)` — giá trị nhỏ nhất.
- `join(i, j)` — giá trị lớn nhất.
- `rev(i)` — phép đảo ngược (`1 - i`).

## Kiểu quy nạp bậc cao {#higher-inductive-types}

HIT cho phép bạn khai báo các **hàm tạo đường đi (path constructors)** — không chỉ các giá trị, mà còn
cả các đẳng thức giữa chúng.

Verum chấp nhận hai cách viết tương đương cho siêu dữ liệu đầu mút trên một
hàm tạo đường đi. Dạng dải rất súc tích:

```verum
type Circle is
    | Base
    | Loop() = Base..Base;   // đường đi từ Base tới Base

type Interval is
    | Zero
    | One
    | Seg()  = Zero..One;
```

**Dạng chú thích kiểu** phản ánh cách trình bày toán học `Path<C>(a, b)`
(và dùng `HottPath<...>` trong `core/math/hott.vr`, như trong `Pushout`):

```verum
type S1 is
    | base
    | loop: Path<S1>(base, base);

type Susp<A> is
    | north
    | south
    | merid(a: A): Path<Susp<A>>(north, south);

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): HottPath<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

Cả hai dạng đều hạ bậc xuống cùng một siêu dữ liệu `PathConstructor` trên
biến thể, và cả hai đều hỗ trợ tải trọng đơn vị, bộ và bản ghi trên
hàm tạo. Tên biến thể có thể được lấy từ không gian từ khóa của Verum
(`loop`, `merid`, v.v.) — hàm tạo biến thể sống trong không gian tên riêng
của chúng và không bao giờ xung đột với các định danh dành riêng.

Khớp mẫu trên một HIT phải xử lý cả hàm tạo điểm lẫn hàm tạo đường đi
(được trình biên dịch kiểm tra tính nhất quán).

## Tính đơn trị (có thể tính toán) {#univalence-computational}

Bộ chuẩn hóa lập phương của Verum triển khai **tính đơn trị có thể tính toán (computational univalence)** —
một phép tương đương giữa các kiểu trở thành một đường đi giữa chúng, và
phép vận chuyển dọc theo đường đi đó vận hành thực sự ở mức tính toán.

`ua` được đặt làm tiên đề (axiom) trong Verum (tiên đề đơn trị kinh điển)
và nằm trong `core/math/hott.vr`:

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> HottPath<Type>(A, B);
```

Vì nó là một tiên đề chứ không phải một nội hàm meta, mọi lần sử dụng `ua`
đều hiển thị rõ cho các công cụ ranh giới tin cậy ở hạ lưu. Với một phép tương đương
cụ thể, bạn có thể thực hiện vận chuyển:

```verum
// Bây giờ chúng ta có thể vận chuyển một giá trị dọc theo phép tương đương:
let p: HottPath<Type>(A, B) = ua(e);
let b: B = transport(p, a);
// Và bộ chuẩn hóa lập phương tính toán xem transport làm gì —
//   transport(ua(e), x)       ↦ e.forward(x)
//   transport(sym(ua(e)), x)  ↦ e.inverse(x)
//   transport(refl, x)        ↦ x
// — nên không có proxy lúc chạy; phép tương đương được khử về mặt tính toán
// bởi các quy tắc rút gọn lập phương trong
// verum_types::cubical và verum_smt::cubical_tactic.
```

## Xóa bỏ chứng minh {#proof-erasure}

Bộ máy kiểu phụ thuộc được **xóa bỏ** trong pha sinh mã VBC.
Giá trị đường đi, các phép áp dụng đơn trị và phép vận chuyển trở thành thao tác rỗng hoặc
thao tác đồng nhất trong mã byte. Mô hình chi phí:

- Tính toán ở mức kiểu: chỉ ở thời điểm biên dịch.
- Hạng thức chứng minh: biên dịch thành các hàm đồng nhất để bộ tối ưu
  loại bỏ.
- Khớp mẫu phụ thuộc: cùng mã với khớp mẫu thông thường.

## Khi nào nên dùng kiểu phụ thuộc {#when-to-reach-for-dependent-types}

- **Thao tác mảng mà hình dạng mang ý nghĩa quyết định**: nhân ma trận,
  đổi hình dạng tensor, quảng bá tĩnh (static broadcasting).
- **Bất biến giao thức**: "máy trạng thái này trở về `Idle`
  trước khi có thể chấp nhận một yêu cầu khác".
- **Xác thực không chi phí**: `Vec` có độ dài nằm trong kiểu đồng nghĩa với việc
  không bao giờ cần kiểm tra biên lúc chạy.
- **Lập luận kiểu HoTT**: kiểu thương (quotient types), địa phương hóa (localisations), và các cấu trúc
  đại số được biểu diễn sai khác một phép tương đương.

## Khi nào không nên dùng {#when-not-to}

- Mã CRUD thông thường. Kiểu tinh chỉnh thường là quá đủ.
- Khi mới đọc Verum lần đầu. Hãy bắt đầu với kiểu tinh chỉnh, chỉ nâng lên khi
  bạn có lý do thực sự.

## Tensor — hình dạng tĩnh và lúc chạy {#tensors-shape-in-the-type}

Verum tách biệt việc theo dõi hình dạng tại thời điểm biên dịch khỏi tính toán tensor
N chiều có hình dạng lúc chạy trên ba bề mặt:

1. **Hằng tensor CPU ở cấp độ ngôn ngữ** (`tensor<D1, D2> Float32 { ... }`) —
   các kích thước cụ thể được trình biên dịch theo dõi trực tiếp, đánh dấu lỗi
   không khớp quảng bá (broadcasting) trước khi thực thi (xem
   **[Kiểu tensor](/vi/docs/language/tensor-types)**).
2. **Mảng và ma trận có hình dạng tại thời điểm biên dịch** (`[T; N]`, cùng với
   `StaticVector<T, N>` và `StaticMatrix<T, M, N>` trong `core.math.linalg`) —
   các chiều là tham số `meta` (`N: meta USize`), và mã người dùng có thể
   xây dựng các lớp bọc có hình dạng tĩnh được tham số hóa bởi `Shape: meta [USize]`.
3. **Tensor N chiều có hình dạng lúc chạy** (`core.math.tensor`) —
   `public type Tensor<T> is DynTensor<T>;` nhận một tham số kiểu phần tử
   duy nhất và cung cấp các hàm tự do (`matmul`, `transpose`, `permute`,
   `softmax`, `reshape`) để kiểm tra hợp lệ hình dạng một cách động.

Một hạt nhân chú ý tích vô hướng có tỷ lệ (scaled dot-product attention) trên
`core.math.tensor.Tensor<T>` sử dụng các hàm tự do có hình dạng lúc chạy đó:

```verum
mount core.math.tensor.{Tensor, matmul, permute, softmax};

fn attention(
    q: &Tensor<Float>,   // hình dạng [B, H, L, D]
    k: &Tensor<Float>,   // hình dạng [B, H, L, D]
    v: &Tensor<Float>,   // hình dạng [B, H, L, D]
) -> Tensor<Float> {
    let kt = permute(k, &[0, 1, 3, 2]);          // [B, H, D, L]
    let scores = matmul(q, &kt);                 // [B, H, L, L]
    let probs = softmax(&scores, 3);             // softmax trên trục cuối
    matmul(&probs, v)                            // [B, H, L, D]
}
```

Khi bạn muốn các bất biến hình dạng được kiểm tra tĩnh trên các lớp bọc bậc N
tùy chỉnh, hãy tham số hóa kiểu lớp bọc bằng cú pháp chuẩn `name: meta Type`
và gắn ràng buộc `where meta`:

```verum
type ShapedTensor<T: Numeric, Shape: meta [USize]> is {
    inner: Tensor<T>,
};

fn reshape_static<
    T: Numeric,
    OldShape: meta [USize],
    NewShape: meta [USize],
>(t: &ShapedTensor<T, OldShape>) -> ShapedTensor<T, NewShape>
    where meta OldShape.product() == NewShape.product()
{
    ShapedTensor { inner: reshape(&t.inner, &NewShape) }
}
```

## Ví dụ minh họa — API ma trận an toàn về hình dạng {#worked-example-a-shape-safe-matrix-api}

```verum
type Matrix<R: meta Int, C: meta Int, T: Numeric> is
    { data: [[T; C]; R] };

fn zeros<R: meta Int, C: meta Int, T: Numeric>() -> Matrix<R, C, T> {
    Matrix { data: [[T.zero(); C]; R] }
}

fn identity<N: meta Int, T: Numeric>() -> Matrix<N, N, T> {
    let mut m = zeros<N, N, T>();
    for i in 0..N { m.data[i][i] = T.one(); }
    m
}

fn mul<A: meta Int, B: meta Int, C: meta Int, T: Numeric>(
    x: &Matrix<A, B, T>,
    y: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    let mut out = zeros<A, C, T>();
    for i in 0..A {
        for j in 0..C {
            let mut acc = T.zero();
            for k in 0..B { acc = acc + x.data[i][k] * y.data[k][j]; }
            out.data[i][j] = acc;
        }
    }
    out
}

fn caller() {
    let a: Matrix<3, 4, Float> = zeros();
    let b: Matrix<4, 2, Float> = zeros();
    let c: Matrix<3, 2, Float> = mul(&a, &b);   // OK
    // let d = mul(&a, &a);                     // lỗi biên dịch: 4 != 3
}
```

Lỗi hình dạng là một sự không khớp kiểu, không phải lỗi `DimensionError` lúc chạy.
Xem **[Sổ tay mẫu → tensor an toàn hình dạng](/vi/docs/cookbook/shape-safe)**
để tìm hiểu `StaticMatrix<T, M, N>` trong `core.math.linalg` bên cạnh
`DynTensor<T>` / `Tensor<T>` có hình dạng lúc chạy trong `core.math.tensor`.

## Liên hệ với nhân tin cậy {#relation-to-the-trusted-kernel}

Π, Σ, Path, `Transport` phản xạ và phép khử quy nạp đều có
quy tắc định kiểu riêng trong `verum_kernel` (trong khi `HComp` và `Glue` có tên hiện
bị từ chối với `UnsupportedCubical`), và cơ chế phát lại chứng chỉ khả chuyển `verum-native/1`
nằm trong `verum_proof`. Các chứng minh kiểu phụ thuộc đi tới
nhân dưới dạng các giá trị `CoreTerm` với cấu trúc miền xác định / miền giá trị được
bảo toàn chính xác, vì vậy quy tắc App của nhân thay thế đối số vào miền giá trị
một cách tránh bắt giữ biến và quy tắc Path kiểm tra các kiểu đầu mút đối chiếu với giá đỡ (carrier).

Nhân là bộ kiểm tra tin cậy **duy nhất** — một lỗi trong bộ
đánh giá NbE lập phương, bộ tinh chế phụ thuộc hoặc một chiến thuật đều không thể chấp nhận
một định lý sai; nó chỉ có thể thất bại trong việc dựng một hạng thức chứng minh hợp lệ
hoặc thất bại tại cổng nhân.

Xem **[Kiến trúc → nhân tin cậy](/vi/docs/architecture/trusted-kernel)**
để xem bảng quy tắc định kiểu đầy đủ.

## Xem thêm {#see-also}

- **[Cubical & HoTT](/vi/docs/verification/cubical-hott)** — trình bày sâu hơn
  về các tính năng lập phương.
- **[Chứng minh](/vi/docs/verification/proofs)** — DSL cho định lý/bổ đề/chứng minh.
- **[Tiên đề khuôn khổ](/vi/docs/verification/framework-axioms)** —
  đặt tiên đề cho các kết quả phụ thuộc từ toán học bên ngoài
  (các kết quả ∞-topos trong Lurie HTT, tái thiết Connes, v.v.) để
  các kho ngữ liệu phân tầng luôn có thể kiểm toán được.
- **[Kiến trúc → nhân tin cậy](/vi/docs/architecture/trusted-kernel)**
  — vòng lặp kiểm tra kiểu LCF, phát lại `verum-native/1` khả chuyển, và các ranh giới quy tắc nhân.
- **[Sổ tay mẫu → tensor an toàn hình dạng](/vi/docs/cookbook/shape-safe)**
- **[Sổ tay mẫu → chứng minh dạng chuỗi đẳng thức (calc)](/vi/docs/cookbook/calc-proofs)** — viết
  chứng minh đẳng thức với `Path` và DSL chứng minh.
- **[Hướng dẫn cấu trúc dữ liệu đã kiểm chứng](/vi/docs/tutorials/verified-data-structure)**
  — nơi kiểu phụ thuộc gặp gỡ các bất biến được kiểm chứng bằng SMT.
