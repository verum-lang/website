---
sidebar_position: 4
title: "Điều khiển (control)"
description: "Phần tiếp tục có giới hạn — đại số hạng tử shift / reset."
status: partial
status_detail: "Các kiểm thử tuân thủ trên trình thông dịch trong core-tests/control/continuation bao phủ việc khởi tạo CcTerm, phân tích biến tự do, phép thế tránh bắt giữ biến, rút gọn từng bước nhỏ, chuẩn hóa có ngân sách và tương đương alpha. Phép nâng shift tổng quát qua ngữ cảnh đánh giá và tính tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/control"
canonicalSha256: "48a9c6456d5ee581"
slug: "/vi/docs/stdlib/control"
---

# `core.control` — Phần tiếp tục có giới hạn {#core-control-delimited-continuations}

Đại số hạng tử và bộ rút gọn từng bước nhỏ cho **phần tiếp tục có giới hạn (delimited continuations)** thông qua
`shift` và `reset`.

Mô-đun này phơi bày phép tính phần tiếp tục dưới dạng một cấu trúc dữ liệu
cùng với phân tích biến tự do, phép thế tránh bắt giữ biến,
rút gọn từng bước nhỏ, chuẩn hóa có ngân sách và tương đương α.
Các thành phần gốc đồng thời riêng của Verum — `async fn`, hàm sinh
(`fn*`), và thang lỗi `Result` — không sử dụng phần tiếp tục bậc nhất;
chúng được biên dịch trực tiếp. Những gì mô-đun này mang lại cho bạn
là một cách để **mô hình hóa**, **chứng minh các thuộc tính của**, hoặc **chuyển dịch** mã
từ các ngôn ngữ có sử dụng shift/reset: trình xử lý hiệu ứng trong OCaml, `call/cc`
có giới hạn của Scheme, dấu nhắc có giới hạn (delimited prompts) của Racket, biểu thức tính toán
của F\# và các hệ thống hiệu ứng đại số.

Hãy sử dụng mô-đun này khi bạn muốn:

- Nghiên cứu phép tính phần tiếp tục có giới hạn về mặt vận hành.
- Chuyển dịch một chương trình dùng trình xử lý hiệu ứng sang mã Verum mà không cần
  shift/reset tại thời điểm chạy.
- Kiểm chứng các thuộc tính của các chương trình luồng điều khiển bậc cao.

## Chọn cơ chế luồng điều khiển {#choosing-a-control-flow-mechanism}

| Nhu cầu | Sử dụng | Lý do |
|---|---|---|
| Lỗi có thể phục hồi và trả về sớm | `Result<T, E>` + `?` ([`core.base`](./base.md)) | Biên dịch trực tiếp mà không cấp phát phần tiếp tục |
| Đồng thời hợp tác và hủy có cấu trúc | `async fn` + `Nursery` ([`core.async`](./async.md)) | Hạ bậc sang máy trạng thái tích hợp với bộ thực thi |
| Luồng kéo lười biếng và coroutine | Hàm sinh (`fn*`) + `Iterator` | Hạ bậc trực tiếp sang máy trạng thái mà không bắt giữ trên heap |
| Mô hình hóa, chứng minh hoặc chuyển dịch phép tính `shift` / `reset` | `core.control.continuation` | Cây cú pháp `CcTerm` thuần Verum, phép thế tránh bắt giữ biến và bộ rút gọn từng bước nhỏ có ngân sách |

## Cấu trúc mô-đun {#module-shape}

| Tệp | Nội dung bên trong |
|---|---|
| `continuation.vr` | `CcTerm`, `CcStep`, các hàm tạo thông minh, `cc_is_value`, `cc_occurs_free`, `cc_substitute`, `cc_step`, `cc_normalise`, `cc_alpha_eq` |

`core.control.continuation` là bản phản chiếu ở mức mã nguồn của nhân phân tích
`verum_types::continuation_calculus` trong trình biên dịch, cung cấp cả
đại số hạng tử lẫn một bộ rút gọn từng bước nhỏ có thể thực thi viết bằng Verum thuần túy.

## Bắt đầu nhanh {#quick-start}

```verum
mount core.control.continuation.{
    cc_app, cc_const, cc_lam, cc_var, cc_reset, cc_shift,
    cc_normalise, cc_alpha_eq,
};

fn main() {
    // 1. Rút gọn một β-redex bên trong reset: reset ((λx. x) "ok") -> "ok"
    let id = cc_lam("x", cc_var("x"));
    let beta_term = cc_reset(cc_app(id, cc_const("ok")));
    let (nf, steps) = cc_normalise(beta_term, 16);
    assert(steps >= 1);
    assert(cc_alpha_eq(nf, cc_const("ok")));

    // 2. Bắt giữ shift một lần: reset (shift k. k "yielded") -> "yielded"
    let shift_term = cc_reset(cc_shift("k", cc_app(cc_var("k"), cc_const("yielded"))));
    let (shifted, _) = cc_normalise(shift_term, 32);
    assert(cc_alpha_eq(shifted, cc_const("yielded")));
    print("control quick start ok\n");
}
```

## Hạng tử {#terms}

```verum
public type CcTerm is
    | Const { payload: Text }                                       // giá trị nguyên tử
    | Var   { name: Text }                                          // x
    | Lam   { param: Text, body: Heap<CcTerm> }                     // λx. body
    | App   { func: Heap<CcTerm>, arg: Heap<CcTerm> }               // f arg
    | Reset { inner: Heap<CcTerm> }                                 // reset M
    | Shift { binder: Text, body: Heap<CcTerm> };                   // shift k. M
```

- `Const` — một tải trọng giá trị nguyên tử. Trường `Text` là một nhãn
  dạng tự do; phép tính này đa hình trên miền giá trị.
- `Var`, `Lam`, `App` — phần lõi lambda-calculus thông thường.
- `Reset` — một **bộ phân giới (delimiter)**. Đánh giá `reset M` sẽ đánh giá đầy đủ `M`,
  và bất kỳ `shift` nào bên trong `M` đều bắt giữ đến ranh giới này.
- `Shift` — **bắt giữ phần tiếp tục**. Bên trong `reset`, `shift k. M`
  bắt giữ phép tính bao quanh dưới dạng `k` (một giá trị phần tiếp tục)
  và đánh giá `M` với `k` đã được gắn kết.

`CcTerm` triển khai `PartialEq`, `Eq`, `Display` và `Debug`.
`PartialEq` / `Eq` kiểm tra tính bằng nhau cú pháp (`λx. x` và `λy. y`
so sánh là khác nhau); hãy dùng `cc_alpha_eq` cho tương đương α.

### Cấu trúc trường {#field-shape}

Các nút con của `Lam`, `App`, `Reset` và `Shift` được giữ trong `Heap<T>`
vì `CcTerm` có tính đệ quy. Tham chiếu gián tiếp trên heap cung cấp một biểu diễn
có kích thước xác định cho một cây cú pháp không bị chặn trên.

## Hàm tạo thông minh {#smart-constructors}

```verum
public fn cc_const(payload: Text) -> CcTerm;                 // hằng số nguyên tử
public fn cc_var(name: Text) -> CcTerm;                      // biến tự do
public fn cc_lam(param: Text, body: CcTerm) -> CcTerm;       // trừu tượng hóa λ
public fn cc_app(f: CcTerm, x: CcTerm) -> CcTerm;            // áp dụng hàm
public fn cc_reset(m: CcTerm) -> CcTerm;                     // reset M
public fn cc_shift(binder: Text, body: CcTerm) -> CcTerm;    // shift k. M
```

Hãy dùng các hàm tạo thông minh thay vì các literal biến thể thô: mọi trường trong các biến thể của `CcTerm` đều mang tính riêng tư trong mô-đun `core.control.continuation`, và các hàm tạo thông minh sẽ xử lý việc bọc `Heap<T>`.

## Vị từ {#predicates}

### `cc_is_value(t: CcTerm) -> Bool` {#ccisvalue-t-ccterm-bool}

Một hạng tử là một **giá trị** nếu nó không thể tự rút gọn thêm nữa. Trong phép tính
này, chỉ `Const` và `Lam` là giá trị. Biến, phép áp dụng hàm,
`reset` và `shift` không phải là giá trị.

```verum
assert(cc_is_value(cc_const("42")));
assert(cc_is_value(cc_lam("x", cc_var("x"))));
assert(!cc_is_value(cc_app(cc_lam("x", cc_var("x")), cc_const("y"))));
```

### `cc_occurs_free(t: CcTerm, name: Text) -> Bool` {#ccoccursfree-t-ccterm-name-text-bool}

Trả về `true` nếu `name` xuất hiện tự do trong `t` — tức là không bị ràng buộc bởi một
`Lam` hoặc `Shift` bao quanh có cùng tên. Được dùng nội bộ bởi
phép thế tránh bắt giữ biến để quyết định khi nào cần đổi tên α.

```verum
assert(cc_occurs_free(cc_var("x"), "x"));
assert(!cc_occurs_free(cc_lam("x", cc_var("x")), "x"));
assert(!cc_occurs_free(cc_shift("k", cc_var("k")), "k"));
```

## Phép thế tránh bắt giữ biến {#capture-avoiding-substitution}

### `cc_substitute(t: CcTerm, from: Text, to: CcTerm) -> CcTerm` {#ccsubstitute-t-ccterm-from-text-to-ccterm-ccterm}

Thế `to` cho mọi lần xuất hiện **tự do** của biến có tên
`from` trong `t`. Tôn trọng phạm vi của các biến ràng buộc — bỏ qua các hạng tử con bị che khuất
dưới một `Lam` hoặc `Shift` ràng buộc lại `from`, và đổi tên α cho bất kỳ biến ràng buộc nào
có nguy cơ bắt giữ một biến tự do của `to`.

```verum
let e = cc_lam("y", cc_app(cc_var("x"), cc_var("y")));
// e = λy. x y
let e_sub = cc_substitute(e, "x", cc_const("hello"));
// e_sub = λy. "hello" y
```

## Các quy tắc rút gọn {#reduction-rules}

Ngữ nghĩa vận hành gồm ba quy tắc của shift/reset:

```
(λx. M) N                  ↦ M[x := N]                      (β)
reset V                    ↦ V                              (khi V là một giá trị)
reset (E[shift k. M])      ↦ reset (M[k := λx. reset E[x]]) (shift-capture)
```

**Rút gọn β** là phép áp dụng hàm thông thường.

**reset-value** phát biểu rằng: một khi phép tính con có giới hạn đạt tới một
giá trị, bộ phân giới sẽ bị loại bỏ.

**shift-capture** là quy tắc tạo nên sự khác biệt. `E` là ngữ cảnh đánh giá —
mọi thứ nằm hoàn toàn bên ngoài `shift` nhưng bên trong `reset`. Phần tiếp tục
được bắt giữ là `λx. reset E[x]`: một hàm mà khi được gọi với `x`, sẽ lắp `x`
trở lại vào lỗ trống trong `E` và đặt lại phép tính kết quả để bất kỳ `shift` nào
tiếp theo bên trong `E[x]` đều gắn vào `reset` *này*, chứ không phải một `reset` bên ngoài.
Trong `cc_step`, quy tắc dấu nhắc tức thì (immediate-prompt) kích hoạt dưới dạng
`reset (shift k. M) ↦ reset (M[k := λx. reset x])`.

### Điều gì làm nên sức mạnh của `shift`/`reset` {#what-makes-shift-reset-powerful}

Một phần tiếp tục được bắt giữ là một **giá trị bậc nhất**:

- Nó có thể được **gọi không lần** (hủy bỏ phần tiếp tục).
- Nó có thể được **gọi một lần** (trường hợp thông thường — hành vi kiểu `yield`).
- Nó có thể được **gọi nhiều lần** (tìm kiếm bất định,
  quay lui, coroutine).

Hầu hết mọi cấu trúc điều khiển bậc cao đều quy giản về một trong các
mẫu này.

## Mã hóa các toán tử điều khiển {#encoding-control-operators}

Ba mẫu dưới đây minh họa các phép mã hóa shift/reset chuẩn trong đại số hạng tử. Lưu ý rằng bộ rút gọn từng bước nhỏ của `cc_step` hiện chỉ kích hoạt bắt giữ shift trực tiếp bên dưới một `Reset` (`reset (shift k. M) ↦ reset (M[k := λx. reset x])`) cùng với rút gọn β gọi-theo-tên (call-by-name) trên `App(Lam, arg)`, thay vì nâng `shift` xuyên qua một ngữ cảnh đánh giá bao quanh bất kỳ `E[...]`.

### `yield` (bắt giữ một lần) {#yield-one-shot-capture}

Một hạng tử dùng `shift` trực tiếp bên dưới `reset` sẽ gọi `k` một lần để tiếp tục với giá trị được phát ra:

```verum
// reset (shift k. k "yield-value")
let producer =
    cc_reset(
        cc_shift("k", cc_app(cc_var("k"), cc_const("yield-value")))
    );
```

Dưới `cc_normalise(producer, 100)`, `k` được gắn với `λx. reset x` và hạng tử rút gọn gọn gàng về `cc_const("yield-value")`.

### Xử lý ngoại lệ (bắt giữ không lần) {#exception-handling-zero-shot-capture}

Một `shift` hủy bỏ sẽ bỏ qua phần tiếp tục đã bắt giữ `k`:

```verum
// reset (shift k. "error!")   (phần thân bỏ qua k)
let with_exception =
    cc_reset(
        cc_shift("k", cc_const("error!"))
    );
```

Vì `k` không được sử dụng, phần tiếp tục đã bắt giữ bị loại bỏ và `cc_normalise(with_exception, 100)` rút gọn trực tiếp về `cc_const("error!")`.

### Lựa chọn bất định (bắt giữ nhiều lần) {#non-deterministic-choice-multi-shot-capture}

```verum
// reset (shift k. pair (k "left") (k "right"))
let non_det =
    cc_reset(
        cc_shift("k",
            cc_app(
                cc_app(cc_var("pair"),
                       cc_app(cc_var("k"), cc_const("left"))),
                cc_app(cc_var("k"), cc_const("right"))
            )
        )
    );
```

Phần tiếp tục `k` được gọi hai lần bên trong thân của `shift`, rút gọn cả hai nhánh (`k "left"` và `k "right"`) thành các đối số của `pair`.

## Tại sao Verum cung cấp tính năng này dưới dạng thư viện thay vì tính năng ngôn ngữ {#why-verum-ships-this-as-a-library-not-a-language-feature}

Thiết kế của Verum lựa chọn một tập hợp **nhỏ gọn, chuyên biệt** các cơ chế
điều khiển:

- `async fn` cho việc tạm dừng (giải đường cú pháp thành máy trạng thái, không dùng
  phần tiếp tục).
- `fn*` / `async fn*` cho bộ sinh (giao thức trình lặp, không dùng
  phần tiếp tục).
- `Result<T, E>` + `?` cho lỗi có thể khôi phục (kiểu tổng, không tháo ngăn xếp).
- `panic` + `recover` cho việc tháo ngăn xếp (theo từng tác vụ; không bắt giữ phần tiếp tục).

Ngăn xếp cơ chế này **không tốn chi phí phụ trội (zero-cost)**, **tương tác được với C**, và
**có thể kiểm chứng được**. Phần tiếp tục có giới hạn bậc nhất sẽ làm tăng chi phí
thời gian chạy — sao chép ngăn xếp gọi khi bắt giữ — và gánh nặng kiểm chứng. Bằng cách
phơi bày phép tính dưới dạng một đại số hạng tử thuần túy và bộ rút gọn, Verum cho phép bạn
suy luận về các chương trình dựa trên phần tiếp tục trong khi vẫn giữ cho runtime của ngôn ngữ
có thể dự đoán được.

## Bộ máy rút gọn {#reduction-engine}

Ba quy tắc rút gọn đi kèm như một bộ rút gọn từng bước nhỏ bên cạnh
phân tích biến tự do, phép thế và tương đương α:

```verum
public type CcStep is
    | Stepped { next: CcTerm }
    | Normal  { term: CcTerm };

public fn cc_step(t: CcTerm) -> CcStep;
public fn cc_normalise(t: CcTerm, gas: Int) -> (CcTerm, Int);
public fn cc_alpha_eq(a: CcTerm, b: CcTerm) -> Bool;
```

`CcStep` cũng triển khai `PartialEq`, `Eq`, `Display` và `Debug`.

- `cc_step` kích hoạt β ở đỉnh của `App`, các quy tắc giá trị và `Shift` tức thì
  bên trong `Reset`, và rút gọn bên dưới các đồng dư (dưới phần đầu và đối số của `App`,
  cũng như dưới phần thân của `Reset`). Một `Shift` nằm ngoài bất kỳ `Reset` nào
  sẽ bị kẹt — khớp với ngữ nghĩa vận hành của điều khiển có giới hạn.
- Phần tiếp tục được bắt giữ trong quy tắc shift tức thì được cụ thể hóa thành
  `λx. reset x` với một `x` mới (được chọn sao cho không che khuất biến tự do nào
  bên trong `body`).
- `cc_normalise(t, gas)` chạy rút gọn tới một điểm bất động với ngân sách bước
  cứng, trả về `(final, steps_used)`. `steps_used < gas` đảm bảo
  đã đạt tới dạng chuẩn (việc đạt tới dạng chuẩn tại chính bước
  `gas` trả về `steps_used == gas`).
- `cc_alpha_eq` so sánh các hạng tử sai khác đến phép đổi tên nhất quán các biến ràng buộc
  `Lam` / `Shift`, thông qua phép duyệt song song theo dõi phạm vi tương tự như
  [`cbpv_alpha_eq`](/vi/docs/stdlib/eval).

```verum
// reset (shift k. k '5) ↦ reset ((λx. reset x) '5) ↦ reset (reset '5) ↦ reset '5 ↦ '5
let t = cc_reset(cc_shift("k",
    cc_app(cc_var("k"), cc_const("5"))));
let (norm, steps) = cc_normalise(t, 100);
```

## Trạng thái {#status}

| Tệp | Trạng thái | Bộ kiểm thử tuân thủ |
|---|---|---|
| `mod.vr` | **partial** | — (tổng hợp xuất lại) |
| `continuation.vr` | **partial** | [core-tests/control/continuation](https://github.com/verum-lang/verum/tree/main/core-tests/control/continuation) |

## Xem thêm {#see-also}

- **[Bất đồng bộ & Đồng thời](/vi/docs/language/async-concurrency)** —
  cơ chế tạm dừng được Verum lựa chọn.
- **[`stdlib/eval`](/vi/docs/stdlib/eval)** — Đại số hạng tử Call-by-Push-Value
  và bộ rút gọn từng bước nhỏ.
- **[`stdlib/logic`](/vi/docs/stdlib/logic)** — logic mức kiểu,
  trực giao với đại số điều khiển này.
- Bài báo: *A Monadic Framework for Delimited Continuations* (Dybvig,
  Peyton Jones, Sabry).
