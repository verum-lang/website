---
sidebar_position: 22
title: "Kiểu định lượng (Atkey QTT)"
description: "Tài liệu Verum: Kiểu định lượng (Atkey QTT)."
locale: "vi"
canonicalId: "verification/quantitative-types"
canonicalSha256: "1d5cce058c71187d"
slug: "/vi/docs/verification/quantitative-types"
---

# Kiểu định lượng — Atkey QTT trong Verum {#quantitative-types-atkey-qtt-in-verum}

> Mọi biến ràng buộc (binder) trong Verum đều có thể khai báo một **số lượng** `q ∈ {0, 1, ω}`
> để kiểm soát số lần phần thân được phép sử dụng biến bị ràng buộc đó.
> Ba mức — *bị xóa* (erased, 0), *tuyến tính* (linear, 1), *không hạn chế* (unrestricted, ω) —
> tạo thành một hệ thống kiểu thống nhất bao quát cả chỉ số ma (phantom indices),
> theo dõi quyền năng (capability tracking), tính tuyến tính của file-handle,
> và trạng thái ma không chi phí (zero-cost ghost state).


---

## Bắt đầu nhanh {#quick-start}

Mô hình hóa quyền sở hữu tài nguyên dùng một lần bằng cách di chuyển một giá trị vào hàm tiêu thụ để trả về một biên nhận mới:

```verum
/// Linear-style single-consumption token: consuming `Ticket` yields a receipt once.
type Ticket is { id: Int };
type Receipt is { ticket_id: Int };

fn redeem(ticket: Ticket) -> Receipt {
    Receipt { ticket_id: ticket.id }
}

fn main() {
    let t = Ticket { id: 701 };
    let r = redeem(t);
    assert_eq(r.ticket_id, 701);
    print(f"quantitative token redeemed: receipt #{r.ticket_id}");
}
```

## 1. Ba giá trị số lượng {#1-the-three-quantities}

Lý thuyết Kiểu Định Lượng (Quantitative Type Theory) của Atkey 2018 / McBride 2016
phân chia các biến ràng buộc thành ba **lớp tài nguyên**:

| Số lượng | Cú pháp bề mặt | Số lần sử dụng | Hiện diện khi chạy | Trường hợp sử dụng |
|---|:-:|:-:|:-:|---|
| `Zero` | `@quantity(0)` | đúng 0 lần | bị xóa | chỉ số ma, trạng thái ma, tham số chỉ phục vụ đặc tả |
| `One` | `@quantity(1)` | đúng 1 lần | hiện diện khi chạy | file handle, mutex, quyền năng (capability), giao dịch |
| `Many` | `@quantity(omega)` | tùy ý (≥0) | hiện diện khi chạy | mặc định chuẩn của lập trình hàm |

Mặc định trong nhân của Verum là `Many` — nếu không có chú thích số lượng tường minh,
một biến ràng buộc là không hạn chế, nhờ đó mọi mã hiện có vẫn tiếp tục hoạt động.
Số lượng là *tùy chọn tham gia* (opt-in); người dùng không cần tính tuyến tính
không phải chịu bất kỳ gánh nặng cú pháp nào.

---

## 2. Các dạng cú pháp bề mặt {#2-surface-forms}

### 2.1 Thuộc tính định kiểu `@quantity(...)` {#2-1-quantity-typed-attribute}

Dạng chuẩn tắc là thuộc tính `@quantity(...)`, gắn trước một tham số:

```verum
public fn consume_handle(@quantity(1) handle: FileHandle) -> Result<Bytes, IoError>;
public fn fixed_width(@quantity(0) width: Int, value: Int) -> List<Int>;
public fn read_freely(@quantity(omega) x: Int) -> Int;
```

Ba dạng cú pháp bề mặt được bộ phân tích thuộc tính `@quantity` chấp nhận:

| Dạng | Ví dụ | Hạ thấp (Lowering) |
|---|---|---|
| Hằng nguyên | `@quantity(0)` / `@quantity(1)` | `Quantity.Zero` / `Quantity.One` |
| Định danh đường dẫn | `@quantity(omega)`, `@quantity(linear)`, `@quantity(erased)` | phân tích qua `Quantity.parse` |
| Hằng chuỗi | `@quantity("omega")` | phân tích qua `Quantity.parse` |

Các bí danh được `Quantity.parse` nhận diện:

| Cách viết | Ánh xạ tới |
|---|---|
| `0`, `Zero`, `zero`, `erased` | `Quantity.Zero` |
| `1`, `One`, `one`, `linear` | `Quantity.One` |
| `omega`, `ω`, `Many`, `many`, `unrestricted` | `Quantity.Many` |

Các cách viết không xác định (`@quantity(2)`, `@quantity(affine)`,
`@quantity(infinity)`) bị `QuantityAttr::from_attribute` **từ chối**
(trả về `Maybe.None`) thay vì âm thầm ép sang một số lượng khác.

### 2.2 Các nhánh bị từ chối {#2-2-reject-paths}

| Đầu vào | Kết quả |
|---|---|
| `@quantity(2)` | bị từ chối — `2` không thuộc `{0, 1, omega}` |
| `@quantity(affine)` | bị từ chối — `affine` là một bộ bổ nghĩa *cấp kiểu* (xem §6) chứ không phải số lượng biến ràng buộc trong Atkey QTT |
| `@quantity` (không có đối số) | bị từ chối — thiếu đối số bắt buộc |
| `@quantity(0, 1)` | bị từ chối — yêu cầu đúng một đối số |
| `@inline(0)` | không tác động — `from_attribute` trả về `Maybe.None` vì tên thuộc tính không phải là `quantity` |

Mọi nhánh từ chối ở trên đều được bao phủ bởi các mẫu kiểm thử phân tích cú pháp
trong bộ kiểm thử xử lý thuộc tính của trình biên dịch, vì vậy việc thêm một
bí danh mới (hoặc chấp nhận một dạng mới) đòi hỏi cả thay đổi mã nguồn lẫn
bài kiểm thử đi kèm.

---

## 3. Ví dụ minh họa {#3-worked-examples}

### 3.1 Tính tuyến tính của file-handle (q=1) {#3-1-file-handle-linearity-q-1}

```verum
public fn consume_file(@quantity(1) f: FileHandle) -> Bytes {
    let bytes = read_all(f);   // f được dùng đúng một lần — HỢP LỆ
    bytes
}

// Bị bộ kiểm tra mức sử dụng QTT gắn cờ (`ViolationKind::OverUse`):
public fn double_use(@quantity(1) f: FileHandle) -> (Bytes, Bytes) {
    let a = read_all(f.clone());
    let b = read_all(f);          // OverUse — f bị dùng hai lần
    (a, b)
}

// Bị bộ kiểm tra mức sử dụng QTT gắn cờ (`ViolationKind::UnderUse`):
public fn never_use(@quantity(1) f: FileHandle) -> Int {
    42                            // UnderUse — f không bao giờ được tham chiếu
}
```

### 3.2 Độ rộng ma (q=0) {#3-2-phantom-width-q-0}

```verum
public fn fixed_width<Width: meta Int>(buf: [Byte; Width]) -> Hash {
    // Width là tham số `meta` ở thời điểm biên dịch (tự động là Quantity::Zero) —
    // dùng trong kiểu, bị xóa hoàn toàn khỏi mã sinh ra.
    sha256_of(buf)
}

// Bị bộ kiểm tra mức sử dụng QTT gắn cờ (`ViolationKind::ErasedUsedAtRuntime`):
public fn leak_width<Width: meta Int>(buf: [Byte; Width]) -> Int {
    Width                          // ErasedUsedAtRuntime — Width có q=0
                                   // và không thể xuất hiện ở vị trí cấp giá trị
                                   // (mang tính tính toán).
}
```

### 3.3 Mặc định (q=ω) {#3-3-default-q-ω}

```verum
// Không hạn chế — tương đương với không chú thích gì cả.
public fn add_self(@quantity(omega) x: Int) -> Int { x + x }

// Mặc định (không chú thích) cũng là q=ω. Các hàm hiện có vẫn hợp lệ:
public fn id<T>(x: T) -> T { x }    // x ngầm định có q=ω
```

### 3.4 Số lượng hỗn hợp {#3-4-mixed-quantities}

```verum
public fn protocol_step(
    @quantity(0) state_invariant: Int,        // bị xóa
    @quantity(1) capability:      Capability, // tuyến tính
    @quantity(omega) message:     Message,    // không hạn chế
) -> NewState {
    consume(capability);                       // tuyến tính: dùng một lần
    log(message);                              // ω: số lần tùy ý
    log(message);                              // (vẫn hợp lệ)
    next(message)                              // (và thêm lần nữa)
}
```

---

## 4. Thực thi kiểm soát và hành vi tầng đầu {#4-enforcement-current-behavior-and-design}

:::warning{title="Đăng ký ở tầng đầu và kiểm tra sử dụng mang tính khuyến nghị"}

`@quantity` được đăng ký trong bảng thuộc tính đã biết của bộ phân tích cú pháp
(`crates/verum_fast_parser/src/attr_validation.rs`), nên `@quantity(...)` không
kích hoạt cảnh báo thuộc tính lạ (`W0400`). Các ranh giới thực thi gồm:

- **Vị trí gắn không bị giới hạn trong `attr_validation.rs`.** Việc đặt
  `@quantity(...)` lên một mục không phải tham số không bị bước xác thực thuộc
  tính từ chối.
- **Đối số không nhận diện được rơi về `Quantity::Omega`.**
  `QuantityAttr::from_attribute` (`crates/verum_ast/src/attr/typed.rs`) trả về
  `Maybe::None` cho các cách viết lạ hoặc sai số lượng đối số; khi suy luận kiểu
  gọi `extract_quantity_from_attrs` (`crates/verum_types/src/infer/helpers.rs`),
  một tham số không có `@quantity(...)` phân tích hợp lệ sẽ mặc định là không hạn
  chế (`Quantity::Omega`) mà không làm dừng quá trình biên dịch.
- **Các dạng số trần không phân tích được.** `@0` và `@1` thất bại trong bộ phân
  tích cú pháp với lỗi `error<E013>: invalid attribute: missing attribute name after @`;
  hãy dùng dạng thuộc tính `@quantity(...)`.
- **Kiểm tra sử dụng thân hàm phát ra cảnh báo khuyến nghị.** Sau khi suy luận kiểu
  thân hàm (`crates/verum_types/src/infer/modules/function_scope.rs`), trình biên dịch đăng ký
  các tham số tổng quát `meta` là `Quantity::Zero` và các tham số thông thường từ
  `@quantity(...)`, duyệt các câu lệnh và biểu thức đuôi
  (`walk_stmt_for_qtt_usage` và `qtt_walker::walk_expr`), rồi xác thực mức sử dụng
  bằng `verum_types::qtt_usage::check_usage`. Các vi phạm (`OverUse`, `UnderUse`,
  `BranchDisagreement`, `ErasedUsedAtRuntime`) được phát ra dưới dạng cảnh báo
  truy vết mang tính khuyến nghị thay vì lỗi biên dịch cứng.
:::

Bên trong, `verum_types::ty::Quantity` biểu diễn `Zero`, `One`, `Omega`,
`AtMost(n)`, và `Graded(n)` cùng với `Type::Quantified { inner, quantity }`.
Bộ theo dõi sử dụng độc lập trong `crates/verum_types/src/qtt_usage.rs` tuân theo
McBride 2016: ghép tuần tự cộng dồn số lần chạy quan sát được, ghép phân nhánh
(`if` / `match`) lấy giá trị cực đại trường hợp xấu nhất giữa các nhánh, và
`assert_branches_agree` kiểm tra rằng các biến ràng buộc tuyến tính (`One`) được
tiêu thụ với cùng số lần trên mọi nhánh.

---

## 5. Tương tác với các tính năng khác của hệ thống kiểu {#5-interaction-with-other-type-system-features}

### 5.1 Kiểu con tinh chỉnh {#5-1-refinement-subtypes}

Số lượng kết hợp với kiểu con tinh chỉnh một cách trực giao — số lượng
theo dõi *số lần sử dụng* trong khi kiểu tinh chỉnh theo dõi *vị từ giá trị*.
Cả hai đều có thể trang trí cho cùng một biến ràng buộc:

```verum
public fn read_bounded(@quantity(1) buf: List<Byte> { self.len() <= 4096 }) -> Bytes;
```

Bước kiểm tra tinh chỉnh (`K-Refine` trong `verum_kernel`) và bước duyệt mức
sử dụng QTT (`verum_types::qtt_usage`) vận hành trên cùng một nút AST mà không
gây xung đột lẫn nhau.

### 5.2 Tinh chỉnh quyền năng tuyến tính {#5-2-refinement-of-the-linear-capability}

Một quyền năng có `q=1` đi kèm kiểu tinh chỉnh sẽ thu hẹp điểm sử dụng
chặt chẽ hơn nữa:

```verum
public fn debit_account(
    @quantity(1) tx: Transaction { self.state == TxState.Open },
    amount: Int,
) -> Transaction { self.state == TxState.Closed };
```

Kỷ luật tuyến tính đảm bảo giao dịch được tiêu thụ *đúng một lần* (không chi
tiêu lặp); kiểu tinh chỉnh đảm bảo trạng thái là `TxState.Open` khi đi vào và
`TxState.Closed` khi đi ra. Sự kết hợp của Verum mang lại điều mà F\* hay Liquid
Haskell mỗi ngôn ngữ chỉ làm riêng lẻ.

### 5.3 An toàn bộ nhớ CBGR {#5-3-cbgr-memory-safety}

Kiểu định lượng bổ trợ cho CBGR (tham chiếu thế hệ dựa trên quyền năng) ở một
tầng khác: CBGR thực thi an toàn bộ nhớ *theo thời gian* (không use-after-free);
số lượng thực thi kỷ luật *tài nguyên* (dùng đúng một lần). Một hàm có thể nhận
cả tham chiếu CBGR lẫn một giá trị tuyến tính:

```verum
public fn write_through(
    @quantity(1) handle: FileHandle,
    buf: &checked [Byte],
) -> Result<(), IoError>;
```

### 5.4 Hệ thống ngữ cảnh {#5-4-context-system}

Số lượng **độc lập** với hệ thống ngữ cảnh `using [...]`.
Một biến ràng buộc tuyến tính có thể đến từ một lời gọi hàm gắn ngữ cảnh:

```verum
public fn dispense(@quantity(1) cap: SerialCap) -> Bytes
    using [Logger]
{
    log("dispensing");
    consume(cap)
}
```

Đồ thị ngữ cảnh lúc chạy hoàn toàn tách biệt với đồ thị tính tuyến tính
của biến ràng buộc.

---

## 6. Khác biệt so với bộ bổ nghĩa cấp kiểu `affine` / `linear` {#6-difference-from-affine-linear-type-level-modifiers}

Verum có *hai* bề mặt liên quan đến tính tuyến tính, rất dễ nhầm lẫn:

| Bề mặt | Tầng | Độ chi tiết | Theo dõi điều gì |
|---|---|---|---|
| `type affine Foo is { ... };` (hoặc `type linear`) | khai báo kiểu | theo từng kiểu | các giá trị thuộc kiểu `Foo` chỉ được tiêu thụ tối đa một lần / đúng một lần |
| `fn f(@quantity(1) x: T)` | theo biến ràng buộc | theo từng tham số | ràng buộc cụ thể này của `x` là đúng một lần |

Bộ bổ nghĩa cấp kiểu (`type affine Foo` hoặc `type linear Foo`) ràng buộc
*hợp đồng hủy của kiểu* — mọi giá trị của một kiểu affine đều mang cùng
quy tắc "tối đa một lần" xuyên suốt vòng đời của nó.

Số lượng cấp biến ràng buộc (`@quantity(N)` theo trang này) ràng buộc
*điểm sử dụng cụ thể này* — các tham số khác nhau của cùng một hàm có thể
có số lượng khác nhau ngay cả khi kiểu của chúng giống hệt nhau.

Hai bề mặt này **trực giao** — một hàm có thể nhận một đối số kiểu affine
với `q=ω` (hàm sử dụng giá trị tự do; *bên gọi* vẫn phải thỏa mãn quy tắc
tối đa một lần trên toàn cục) hoặc một kiểu không affine với `q=1` (lần xuất
hiện cụ thể này trong hàm là tuyến tính; các điểm gọi khác đối với giá trị
thuộc kiểu đó không bị ràng buộc).

---

## 7. Quy trình dòng lệnh {#7-cli-workflow}

```bash
verum check                          # phân tích @quantity(...) và chạy duyệt mức sử dụng QTT sau suy luận
verum verify                         # chạy kiểm chứng hình thức trên hợp đồng và kiểu tinh chỉnh trong dự án
verum verify src/main.vr             # kiểm chứng một tệp .vr đơn lẻ
verum audit --epsilon                # @enact (Actic) độc lập với số lượng
```

`verum audit --kernel-rules` liệt kê 38 quy tắc suy diễn được cài đặt bởi
`verum_kernel`; việc kiểm tra mức sử dụng số lượng nằm trong `verum_types::qtt_usage`
như một lượt xử lý của bộ kiểm tra kiểu thay vì một quy tắc suy diễn riêng trong nhân.

---

## 8. Tài liệu đọc thêm {#8-reading-list}

- Atkey, R. 2018. *Syntax and Semantics of Quantitative Type Theory.*
  LICS 2018. — phép tính QTT mà cú pháp bề mặt của Verum tuân theo.
- McBride, C. 2016. *I Got Plenty o' Nuttin'.* — cách xử lý vận hành của
  `q ∈ {0, 1, ω}` cùng các quy tắc ràng buộc mẫu được dùng cho việc thực thi
  tính tuyến tính ở mức thân hàm.
- Atkey & Krishnaswami 2015. *Combining Linearity and Dependency.*
  — tương tác với kiểu phụ thuộc.
- Mai, Y. 2017. *On Strict Linearity.* — kỷ luật tuyến tính
  (q=1 nghiêm ngặt, không nới lỏng thành affine) mà Verum áp dụng mặc định.

---

## 9. Tài liệu Verum liên quan {#9-further-verum-reading}

- [Nhân tin cậy](trusted-kernel.md) — tầng bất biến cấp nhân tích hợp với
  kiểm tra số lượng ở mức thân hàm.
- [Phản chiếu tinh chỉnh](refinement-reflection.md) — các kiểu con tinh chỉnh
  ghép cặp trực giao với số lượng.
- [CBGR](../language/cbgr.md) — an toàn bộ nhớ lúc chạy; bổ trợ cho số lượng
  ở một tầng khác.
