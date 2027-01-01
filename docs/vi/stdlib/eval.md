---
sidebar_position: 3
title: eval
description: "Đại số biểu thức Call-by-push-value — nền tảng cho các thuộc tính tính toán và chiến lược đánh giá."
status: partial
status_detail: "Các kiểm thử tuân thủ trên trình thông dịch trong core-tests/eval/cbpv bao phủ đại số CbpvTerm, phân loại kind, vị từ giá trị chuẩn tắc, phép thế tránh bắt giữ biến, rút gọn từng bước nhỏ, chuẩn hóa có ngân sách và tương đương alpha. Tính tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/eval"
canonicalSha256: "bdf2b62c9f8fcfb1"
slug: "/vi/docs/stdlib/eval"
---

# `core.eval` — Call-by-Push-Value {#core-eval-call-by-push-value}

Đại số biểu thức và bộ rút gọn từng bước nhỏ cho **Call-by-Push-Value** (CBPV) — khuôn khổ thống nhất của Levy nằm giữa truyền theo giá trị (call-by-value) và truyền theo tên (call-by-name). Mô-đun này là bản phản chiếu hướng tới người dùng của lõi phân tích CBPV trong [`verum_types::cbpv`](/vi/docs/architecture/crate-map), cung cấp đại số cú pháp, phân loại phạm trù cú pháp, phép thế tránh bắt giữ biến, rút gọn từng bước nhỏ, chuẩn hóa có ngân sách và tương đương α bằng Verum thuần túy.

Sử dụng mô-đun này để:

- Nghiên cứu CBPV như một phép tính hình thức.
- Chuyển đổi qua lại giữa các chương trình CBV và CBN.
- Xây dựng các biểu diễn trung gian (IR) cần xử lý bài bản các tính toán bị trì hoãn (thunked) / cưỡng bức thực thi (forced).
- Kiểm chứng các tính chất của phép dịch chiến lược đánh giá.

## Vì sao chọn CBPV? {#why-cbpv}

CBPV tách cú pháp thành **giá trị** (values) và **tính toán** (computations):

- Một **giá trị** là thuần khiết, sao chép được và xóa bỏ được — biến, lambda và thunk.
- Một **tính toán** là một hành động có khả năng gây tác dụng phụ. Nó **phải** được tuần tự hóa để sinh ra một giá trị; nó không thể bị nhân bản tùy tiện.

Sự phân tách này mang lại một nền tảng rõ ràng cho chiến lược đánh giá. Cả truyền theo giá trị (call-by-value) và truyền theo tên (call-by-name) đều biểu diễn được trong CBPV:

- CBV = đánh giá đối số trước thông qua `SeqTo`, sau đó truyền giá trị.
- CBN = tạm hoãn đối số thành giá trị `thunk (return V)` và gọi `force` tại mỗi điểm sử dụng.

CBPV là biểu diễn trung gian được lựa chọn khi lập luận đồng thời về cả tính lười biếng (laziness) và tính nghiêm ngặt (strictness), đó là lý do trình biên dịch Verum sử dụng nó để phân tích các hàm `pure`, hạ tầng mã meta theo giai đoạn và kiểm tra sự tách biệt `Async` / `IO`.

## Chọn mô hình đánh giá {#choosing-an-evaluation-model}

| Mô hình | Biểu diễn trong `core.eval.cbpv` | Mục đích sử dụng tiêu biểu |
|---|---|---|
| **Truyền theo giá trị (CBV)** | Tuần tự hóa đối số qua `SeqTo`, sau đó truyền các biểu thức `CbpvKind.Value` | Ngữ nghĩa đánh giá nóng (eager) và hạ tầng IR nghiêm ngặt |
| **Truyền theo tên (CBN)** | Tạm hoãn đối số bằng `Thunk(Return(V))` và gọi `Force` tại mỗi điểm sử dụng | Ngữ nghĩa đánh giá lười và chứng minh phép dịch không nghiêm ngặt |
| **Call-by-push-value (CBPV)** | Tách biệt tường minh `CbpvKind.Value` và `CbpvKind.Computation` | Phân tích thống nhất việc kết hợp nghiêm ngặt/lười biếng, tính thuần khiết và thực thi theo giai đoạn |
| **Phần tiếp tục có giới hạn** | [`core.control.continuation`](./control.md) (`shift` / `reset`) | Mô hình hóa các trình xử lý hiệu ứng và các phép tính luồng điều khiển bậc cao |

## Cấu trúc mô-đun {#module-shape}

| Tệp | Nội dung bên trong |
|---|---|
| `cbpv.vr` | `CbpvKind`, `CbpvTerm`, `CbpvStep`, các hàm tạo thông minh, `cbpv_kind_of`, `cbpv_is_canonical`, `cbpv_occurs_free`, `cbpv_substitute`, `cbpv_step`, `cbpv_normalise`, `cbpv_alpha_eq` |

## Bắt đầu nhanh {#quick-start}

```verum
mount core.eval.cbpv.{
    CbpvKind, cbpv_force, cbpv_kind_of, cbpv_normalise,
    cbpv_return, cbpv_seq_to, cbpv_thunk, cbpv_var, cbpv_alpha_eq,
};

fn main() {
    // 1. force (thunk (return x)) rút gọn trong một bước thành return x
    let probe = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    assert(cbpv_kind_of(probe) is CbpvKind.Computation);

    let term = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    let (nf, steps) = cbpv_normalise(term, 16);
    assert_eq(steps, 1);
    assert(cbpv_alpha_eq(nf, cbpv_return(cbpv_var("x"))));

    // 2. Ràng buộc tuần tự (sequence-bind): (return v) to y. return y -> return v
    let seq = cbpv_seq_to(cbpv_return(cbpv_var("v")), "y", cbpv_return(cbpv_var("y")));
    let (seq_nf, seq_steps) = cbpv_normalise(seq, 16);
    assert_eq(seq_steps, 1);
    assert(cbpv_alpha_eq(seq_nf, cbpv_return(cbpv_var("v"))));
    print("eval quick start ok\n");
}
```

## Các loại (Kinds) {#kinds}

```verum
public type CbpvKind is
    | Value
    | Computation;
```

Mọi biểu thức CBPV đều có một phạm trù cú pháp duy nhất (`CbpvKind.Value` hoặc `CbpvKind.Computation`). `CbpvKind` cài đặt `PartialEq`, `Eq`, `Display` và `Debug`.

## Các biểu thức (Terms) {#terms}

```verum
public type CbpvTerm is
    | Var    { name: Text }                                   // x              (V)
    | Lam    { param: Text, body: Heap<CbpvTerm> }            // λx. body       (V)
    | Thunk  { inner: Heap<CbpvTerm> }                        // thunk C        (V)
    | Return { value: Heap<CbpvTerm> }                        // return V       (C)
    | SeqTo  { producer: Heap<CbpvTerm>, binder: Text,
               body: Heap<CbpvTerm> }                         // V to x. C      (C)
    | Force  { value: Heap<CbpvTerm> }                        // force V        (C)
    | App    { func: Heap<CbpvTerm>, arg: Heap<CbpvTerm> };   // V₁ V₂          (C)
```

Trong phép mã hóa thống nhất của `core.eval.cbpv`, cả hai phạm trù cú pháp dùng chung một ADT duy nhất được phân loại bởi `cbpv_kind_of`:

- `Var` — tham chiếu biến (**giá trị**).
- `Lam` — **giá trị** lambda có thân là một tính toán.
- `Thunk` — tính toán bị tạm hoãn, đóng gói dưới dạng một **giá trị**.
- `Return` — nâng một giá trị thành một **tính toán** tầm thường.
- `SeqTo` — **tính toán** tuần tự hóa: chạy bộ sinh (`producer`), ràng buộc giá trị trả về vào `binder`, rồi tiếp tục với `body`.
- `Force` — **tính toán** chạy một tính toán đã bị đóng gói trong thunk.
- `App` — **tính toán** áp dụng một biểu thức hàm lên một đối số giá trị.

`CbpvTerm` cài đặt `PartialEq`, `Eq`, `Display` và `Debug`.
`PartialEq` / `Eq` kiểm tra bằng nhau theo cú pháp; hãy dùng `cbpv_alpha_eq` cho tương đương α.

## Các hàm tạo thông minh {#smart-constructors}

Hãy ưu tiên các hàm này thay cho hàm tạo biến thể thô — chúng bọc các nút con trong `Heap<T>`:

```verum
public fn cbpv_var(name: Text) -> CbpvTerm;
public fn cbpv_lam(param: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_thunk(c: CbpvTerm) -> CbpvTerm;
public fn cbpv_return(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_seq_to(producer: CbpvTerm, binder: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_force(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_app(f: CbpvTerm, x: CbpvTerm) -> CbpvTerm;
```

## Các vị từ {#predicates}

### `cbpv_kind_of(t: CbpvTerm) -> CbpvKind` {#cbpvkindof-t-cbpvterm-cbpvkind}

Trả về phạm trù cú pháp của `t`. Không bao giờ thất bại — mọi biểu thức hợp lệ đều có một loại duy nhất (`Var`, `Lam`, `Thunk` → `CbpvKind.Value`; `Return`, `SeqTo`, `Force`, `App` → `CbpvKind.Computation`).

```verum
assert_eq(cbpv_kind_of(cbpv_var("x")), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_lam("x", cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_thunk(cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_return(cbpv_var("x"))), CbpvKind.Computation);
```

### `cbpv_is_canonical(t: CbpvTerm) -> Bool` {#cbpviscanonical-t-cbpvterm-bool}

Trả về `true` nếu `t` là một **giá trị chuẩn tắc** — cụ thể là `Lam` hoặc `Thunk` (không phải `Var` chưa được thể hiện hóa và không phải nút tính toán như `Return`, `SeqTo`, `Force`, hay `App`).

```verum
assert(!cbpv_is_canonical(cbpv_var("x")));
assert(cbpv_is_canonical(cbpv_lam("x", cbpv_return(cbpv_var("x")))));
assert(cbpv_is_canonical(cbpv_thunk(cbpv_return(cbpv_var("x")))));
assert(!cbpv_is_canonical(cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))))));
```

## Quy tắc rút gọn {#reduction-rules}

```
force (thunk C)               ↦   C                                  (force-thunk)
(return V) to x. C            ↦   C[x := V]                          (sequence-bind)
(λx. C) V                     ↦   C[x := V]                          (β)
```

Ba quy tắc này là đầy đủ cho CBPV thuần túy. `cbpv_step` áp dụng chúng ở mức đỉnh và bên dưới các ngữ cảnh đồng dư (bên dưới `Force`, bên dưới bộ sinh của `SeqTo`, bên dưới các toán hạng của `App` và bên dưới `Return`).

## Bề mặt phép thế và rút gọn {#substitution-reduction-surface}

```verum
public fn cbpv_occurs_free(t: CbpvTerm, name: Text) -> Bool;
public fn cbpv_substitute(t: CbpvTerm, from: Text, to: CbpvTerm) -> CbpvTerm;

public type CbpvStep is
    | Stepped { next: CbpvTerm }
    | Normal  { term: CbpvTerm };

public fn cbpv_step(t: CbpvTerm) -> CbpvStep;
public fn cbpv_normalise(t: CbpvTerm, gas: Int) -> (CbpvTerm, Int);
public fn cbpv_alpha_eq(a: CbpvTerm, b: CbpvTerm) -> Bool;
```

`CbpvStep` cài đặt `PartialEq`, `Eq`, `Display` và `Debug`.

- `cbpv_occurs_free` kiểm tra xem `name` có xuất hiện tự do trong `t` hay không (tức không bị ràng buộc bởi một `Lam.param` hoặc `SeqTo.binder` bao ngoài).
- `cbpv_substitute` **tránh bắt giữ biến**: khi đi xuống dưới một bộ ràng buộc có thể bắt giữ một biến tự do của biểu thức thay thế, bộ ràng buộc đó được đổi tên theo α sang một tên mới.
- `cbpv_step` trả lại biểu thức trong cả hai nhánh (`Stepped` / `Normal`) để vòng lặp không phải sao chép — ADT chứa các nút con `Heap<CbpvTerm>` và quyền sở hữu được luân chuyển xuyên suốt vòng lặp.
- `cbpv_normalise(t, gas)` điều khiển bộ rút gọn từng bước nhỏ tới điểm bất động với một ngân sách bước cứng. Trả về `(final_term, steps_used)`; `steps_used < gas` nghĩa là đã đạt dạng chuẩn, `steps_used == gas` nghĩa là ngân sách đã cạn trên một phép rút gọn không dừng (ví dụ `ω = thunk (force x)`).
- `cbpv_alpha_eq` so sánh hai biểu thức sai khác việc đổi tên nhất quán các biến ràng buộc bằng một ngăn xếp phạm vi song song.

```verum
let prog = cbpv_app(cbpv_lam("x", cbpv_return(cbpv_var("x"))),
                    cbpv_var("y"));
let (norm, steps) = cbpv_normalise(prog, 100);
// norm ≡ return y; steps == 1.
```

## Ví dụ minh họa — Mã hóa CBV so với CBN {#worked-example-cbv-vs-cbn-encoding}

Xét việc áp dụng một hàm `f` lên một tính toán đối số `arg`.

### Mã hóa CBV (đánh giá `arg` trước qua `SeqTo`) {#cbv-encoding-evaluate-arg-first-via-seqto}

```verum
// CBV: (return arg_val) to y. (λx. return x) y
let arg = cbpv_return(cbpv_var("arg_val"));
let fn_val = cbpv_lam("x", cbpv_return(cbpv_var("x")));

let program = cbpv_seq_to(arg, "y", cbpv_app(fn_val, cbpv_var("y")));
```

Bộ sinh đối số chạy **trước**, ràng buộc giá trị trả về của nó vào `y`, rồi sau đó truyền `y` vào `fn_val`.

### Mã hóa CBN (tạm hoãn `arg` thành một `Thunk`) {#cbn-encoding-suspend-arg-as-a-thunk}

```verum
// CBN: (λx. force x) (thunk (return arg_val))
let arg = cbpv_thunk(cbpv_return(cbpv_var("arg_val")));
let fn_val = cbpv_lam("x", cbpv_force(cbpv_var("x")));

let program = cbpv_app(fn_val, arg);
```

Theo CBN, đối số được tạm hoãn thành một thunk; mỗi lần `cbpv_force` đối với `x` bên trong thân hàm sẽ chạy lại tính toán bị tạm hoãn đó.

CBPV làm rõ cả hai hình thái về mặt cú pháp để các phép phân tích có thể kiểm tra và biến đổi cách đánh giá nghiêm ngặt và lười biếng một cách đồng nhất.

## Cách trình biên dịch Verum sử dụng {#use-by-the-verum-compiler}

Trình biên dịch ánh xạ các cấu trúc mức người dùng sang CBPV trong `verum_types::cbpv` để phân tích thứ tự đánh giá:

- Thân `pure fn` → một tính toán CBPV thuần khiết.
- Thân `async fn` → một tính toán CBPV mang thuộc tính `IO`/`Async`.
- Biểu thức `@const` → các tính toán CBPV được đánh giá tại thời điểm biên dịch.
- Lệnh `yield` của trình sinh `fn*` → `SeqTo` CBPV với một bộ ràng buộc có thể phục hồi.

Quá trình hạ tầng nội bộ của trình biên dịch không được phơi bày dưới dạng API người dùng — mô-đun này cung cấp đại số biểu thức và bộ rút gọn tương ứng ở không gian người dùng.

## Hạn chế {#limitations}

Mô-đun này chủ đích giữ phạm vi tập trung:

- Không có bộ kiểm tra phán đoán loại/kiểu tĩnh — `cbpv_kind_of` phân loại từng nút riêng lẻ, còn việc kiểm chứng loại và kiểu đầy đủ nằm trong `verum_types::cbpv`.
- Không có tầng hiệu ứng đại số — Verum theo dõi tác dụng phụ bằng **thuộc tính tính toán** được suy diễn từ mã nguồn, chứ không phải bằng toán tử hiệu ứng CBPV và không phải bằng hệ thống hiệu ứng đại số.

## Quan hệ với `core.control` {#relationship-to-core-control}

Cả hai mô-đun đều cung cấp đại số biểu thức và bộ rút gọn từng bước nhỏ cho các nghiên cứu về luồng điều khiển và đánh giá:

| Mô-đun | Phép tính |
|---|---|
| `core.control` | Phần tiếp tục có giới hạn (`shift`/`reset`). |
| `core.eval` | Call-by-push-value (CBPV). |

Chúng **trực giao** với nhau — mỗi mô-đun phù hợp cho một loại nghiên cứu ngữ nghĩa khác nhau. CBPV là ngôi nhà chuẩn mực cho ngữ nghĩa đơn tử (monadic) và phân tích thứ tự đánh giá; shift/reset là ngôi nhà chuẩn mực cho điều khiển có giới hạn giàu tính biểu đạt (coroutine, quay lui, trình xử lý).

## Trạng thái {#status}

| Tệp | Trạng thái | Bộ kiểm thử tuân thủ |
|---|---|---|
| `mod.vr` | **partial** | — (tổng hợp xuất lại) |
| `cbpv.vr` | **partial** | [core-tests/eval/cbpv](https://github.com/verum-lang/verum/tree/main/core-tests/eval/cbpv) |

## Xem thêm {#see-also}

- **[`stdlib/control`](/vi/docs/stdlib/control)** — phần tiếp tục có giới hạn.
- **[Hàm → từ bổ nghĩa](/vi/docs/language/functions#function-modifiers)** — `pure` sử dụng phân mảnh thuần khiết của CBPV.
- **[Kiến trúc → đường ống biên dịch](/vi/docs/architecture/compilation-pipeline)** — vị trí của CBPV trong quá trình hạ tầng.
- Bài báo: *Call-by-Push-Value: A Subsuming Paradigm* (Paul Blain Levy, 2003).
