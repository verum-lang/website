---
sidebar_position: 2
title: "Từ khóa"
description: "Tài liệu tham chiếu đầy đủ 3 tầng về các từ khóa dành riêng, không thể gán ràng buộc và theo ngữ cảnh của Verum."
locale: "vi"
canonicalId: "reference/keywords"
canonicalSha256: "d34372ffb1a2f2de"
slug: "/vi/docs/reference/keywords"
---

# Từ khóa {#keywords}

Verum giữ cho văn phạm cốt lõi gọn nhẹ đồng thời tạo không gian rộng rãi cho
các định danh thông dụng hằng ngày. Việc xác định từ nào có thể dùng làm tên
biến gói gọn trong **ba tầng**:

1. **Từ khóa dành riêng cốt lõi (3)** — `let`, `fn`, `is`. Được dành riêng ở mọi nơi.
2. **Bị từ chối ở vị trí gán ràng buộc (thêm 51; tổng cộng 54 từ không thể gán)** —
   các token không thể gán làm biến thông thường trong `let <name> = ...`,
   tham số hàm hoặc gán ràng buộc mẫu (thêm `45` từ khóa `E071` nữa cùng với
   `mut`, `ref`, `true`, `false`, `self`, `Self`).
3. **Từ khóa theo ngữ cảnh** — các từ chỉ mang ý nghĩa đặc biệt ở những vị trí
   văn phạm cụ thể và vẫn là định danh hợp lệ ở mọi nơi khác.

```verum
// Tầng 1 & Tầng 2 — bị từ chối ở vị trí gán ràng buộc
// let fn = 1;           // error<E071>: 'fn' is a reserved keyword
// let view = 5;         // error<E071>: 'view' is a reserved keyword
// let async = 42;       // error<E071>: 'async' is a reserved keyword
// let checked = true;   // error<E071>: 'checked' is a reserved keyword
// let match = 0;        // error<E071>: 'match' is a reserved keyword

// Tầng 3 — từ khóa theo ngữ cảnh dùng được như biến thông thường
let protocol = 6;        // hợp lệ
let result = protocol + 1;
let meta = "header";
let default = 42;
print(f"{protocol}, {result}, {meta}, {default}");
```

:::tip{title="Khớp toàn bộ token"}
Từ khóa được khớp theo toàn bộ token. Mọi định danh dài hơn bắt đầu bằng một
từ khóa — chẳng hạn như `fn_pointer`, `is_valid`, `view_id` hoặc `match_count` —
đều là định danh thông thường ở mọi nơi.
:::

---

## Bắt đầu nhanh {#quick-start}

Xem ba từ khóa dành riêng cốt lõi của Verum (`let`, `fn`, `is`) cùng với
khớp kiểu tổng (sum-type matching) và các định danh theo ngữ cảnh
(`status`, `ready`):

```verum
type Status is Ready | Busy(Int);

fn describe(s: &Status) -> Text {
    match s {
        Status.Ready => "ready",
        Status.Busy(n) => f"busy:{n}",
    }
}

fn main() {
    // Only let, fn, and is are core vocabulary; contextual names remain usable
    let status = Status.Busy(3);
    let ready = status is Status.Ready;
    assert(!ready);
    assert_eq(describe(&status), "busy:3");
    print(f"keywords ok: {describe(&status)}");
}
```

## Tầng 1 — Từ khóa dành riêng cốt lõi (3) {#tier-1-core-reserved-keywords-3}

Ba token này tạo thành xương sống cấu trúc của cú pháp Verum và **không bao giờ**
được phép xuất hiện dưới dạng định danh ở bất kỳ vị trí nào:

| Từ khóa | Vai trò |
|---|---|
| `let` | Gán ràng buộc biến và mẫu (`let x = ...;`). |
| `fn` | Định nghĩa hàm và hàm sinh (`fn foo() { ... }`, `fn* gen() { ... }`). |
| `is` | Dấu phân cách định nghĩa kiểu thống nhất (`type T is ...;`) và toán tử kiểm tra mẫu (`x is Some(v)`). |

```verum
let fn_pointer = compute;   // hợp lệ — chỉ khớp toàn bộ token
let is_ready = true;        // hợp lệ
```

---

## Tầng 2 — Bị từ chối ở vị trí gán ràng buộc (thêm 51; tổng cộng 54 từ không thể gán) {#tier-2-refused-in-binding-position-51-additional-54-total-unbindable}

Bên cạnh `let`, `fn` và `is`, bộ phân tích cú pháp hiện hành
(`crates/verum_fast_parser/src/pattern.rs`) từ chối **51 token bổ sung** ở vị trí
gán ràng buộc biến (`let <name> = ...`, tham số hàm và gán ràng buộc mẫu phân rã),
tạo thành **tổng cộng 54 định danh không thể gán**.

### 45 từ khóa `E071` bổ sung {#45-additional-e071-keywords}

Mọi nỗ lực gán ràng buộc bất kỳ từ nào trong 45 từ sau đây (hoặc 3 từ khóa
Tầng 1 ở trên — **tổng cộng 48 từ `E071`**) sẽ thất bại với lỗi
`error<E071>: '<name>' is a reserved keyword and cannot be used as an identifier here`:

| Nhóm | Từ khóa |
|---|---|
| **Điều khiển luồng (9)** | `if`, `else`, `match`, `return`, `for`, `while`, `loop`, `break`, `continue` |
| **Gán ràng buộc, ép kiểu & mẫu (6)** | `as`, `in`, `move`, `checked`, `view`, `with` |
| **Khai báo & phạm vi hiển thị (8)** | `type`, `where`, `mount`, `const`, `static`, `pub`, `public`, `private` |
| **Bất đồng bộ, lỗi & dọn dẹp (7)** | `async`, `try`, `throw`, `throws`, `defer`, `errdefer`, `finally` |
| **An toàn, FFI & chèn phụ thuộc (4)** | `unsafe`, `ffi`, `extern`, `inject` |
| **Kiểu, tính tuyến tính & đệ quy (8)** | `affine`, `linear`, `tensor`, `inductive`, `coinductive`, `cofix`, `unknown`, `typeof` |
| **Kiểm chứng & phân tầng biên dịch (3)** | `decreases`, `quote`, `lift` |

:::warning{title="Các từ tiếng Anh thông dụng dễ kích hoạt E071"}
Hãy lưu ý các danh từ và tính từ tiếng Anh ngắn trong bảng trên khi đặt tên
biến hoặc biến lặp: `view`, `checked`, `match`, `in`, `as`, `async`, `move`,
`type`, `where`, `with`, `try`, `mount`, `lift`, `quote`, `linear`, `unknown`
và toàn bộ các từ khóa điều khiển luồng (`if`, `else`, `for`, `while`, `loop`,
`break`, `continue`, `return`) đều gây ra lỗi `E071` ở vị trí gán ràng buộc.
Hãy đổi tên chúng bằng một danh từ mô tả cụ thể hoặc thêm hậu tố (ví dụ:
`view_slice`, `is_checked`, `entry`, `kind`).
:::

### 6 token gán ràng buộc, hằng nguyên thủy và đối tượng nhận đặc biệt {#6-special-binding-literal-and-receiver-tokens}

Sáu token bộ từ vựng bổ sung không thể gán làm biến thông thường vì chúng mang
ý nghĩa dành riêng cho mẫu, hằng nguyên thủy hoặc đối tượng nhận:

| Token | Lý do không thể gán làm biến thông thường |
|---|---|
| `mut` | Bổ từ gán ràng buộc khả biến (`let mut x = 1;`); yêu cầu một định danh theo sau. |
| `ref` | Bổ từ gán ràng buộc theo tham chiếu (`let ref x = v;`); yêu cầu một định danh theo sau. |
| `true` | Hằng nguyên thủy kiểu logic; được phân tích như mẫu hằng thay vì gán ràng buộc biến. |
| `false` | Hằng nguyên thủy kiểu logic; được phân tích như mẫu hằng thay vì gán ràng buộc biến. |
| `self` | Giá trị đối tượng nhận phương thức và phân đoạn đường dẫn mô-đun hiện tại; không phải mẫu gán `let`. |
| `Self` | Kiểu đang cài đặt bên trong các khối `protocol` và `implement`; không phải mẫu gán `let`. |

```verum
// Cả 6 đều thất bại ở vị trí gán `let` thông thường:
// let mut = 1;     // yêu cầu tên ràng buộc sau `mut`
// let ref = 1;     // yêu cầu tên ràng buộc sau `ref`
// let true = 1;    // mẫu hằng có thể bác bỏ (E429)
// let self = 1;    // `self` không mong đợi trong mẫu
// let Self = 1;    // `Self` không mong đợi trong mẫu
```

---

## Tầng 3 — Từ khóa theo ngữ cảnh {#tier-3-contextual-keywords}

Từ khóa theo ngữ cảnh chỉ nhận ý nghĩa từ khóa tại những vị trí văn phạm mong
đợi chúng. Chúng chia thành hai nhóm: các token bộ từ vựng riêng biệt mà bộ
phân tích mẫu chấp nhận làm tên ràng buộc, và các định danh theo ngữ cảnh chỉ
xử lý ở bộ phân tích cú pháp (vốn là các token `Ident` thông thường đối với bộ
từ vựng).

### Từ khóa bộ từ vựng theo ngữ cảnh (58 token) {#contextual-lexer-keywords-58-tokens}

58 token này được khai báo trong `crates/verum_lexer/src/token.rs` và được
`crates/verum_fast_parser/src/pattern.rs` chấp nhận ở vị trí gán ràng buộc:

| Nhóm | Từ khóa |
|---|---|
| **Phạm vi hiển thị (2)** | `internal`, `protected` |
| **Mô-đun & khai báo (12)** | `module`, `link`, `implement`, `protocol`, `extends`, `context`, `using`, `provide`, `layer`, `pattern`, `cog`, `super` |
| **Bổ từ & phân tầng biên dịch (4)** | `pure`, `volatile`, `meta`, `stage` |
| **Bất đồng bộ, luồng dữ liệu & biểu thức gộp (9)** | `await`, `spawn`, `select`, `nursery`, `recover`, `yield`, `stream`, `set`, `gen` |
| **Hợp đồng & kiểm chứng (4)** | `requires`, `ensures`, `invariant`, `result` |
| **DSL chứng minh & lượng từ (18)** | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `implies` |
| **Chiến thuật chứng minh tích hợp sẵn (9)** | `auto`, `blast`, `simp`, `smt`, `ring`, `field`, `omega`, `trivial`, `assumption` |

:::note{title="Lưu ý ở vị trí biểu thức đối với các từ mở đầu câu lệnh và mệnh đề"}
Mặc dù toàn bộ 58 token trên đều vượt qua bước phân tích mẫu trong
`pattern.rs`, một tập con các từ mở đầu khai báo và mệnh đề — `await`, `axiom`,
`corollary`, `implement`, `lemma`, `module`, `provide`, `pure`, `theorem` và
`using` — **không** được phân tích như các biểu thức sơ cấp đứng độc lập, còn
`spawn`, `yield`, `forall` và `exists` sẽ khởi tạo dạng biểu thức tương ứng khi
xuất hiện ở đầu một biểu thức. Tránh dùng 14 từ này làm tên biến cục bộ; các
tên theo ngữ cảnh thông dụng như `protocol`, `context`, `meta`, `result`,
`layer`, `pattern`, `field`, `stage`, `link`, `set`, `gen`, `stream`, `select`,
`nursery`, `recover`, `internal`, `protected`, `volatile`, `cases`, `proof`,
`ring`, `auto` và `requires` đều hoạt động trơn tru ở cả vai trò ràng buộc lẫn
biểu thức.
:::

Ghi chú về các token theo ngữ cảnh quan trọng:

- **`cog`**: từ khóa mô-đun gốc chuẩn mực (`cog.math.Vector`, `public(cog)`).
  Bộ từ vựng cũng chấp nhận `crate` như một bí danh tương thích sinh ra cùng
  token `TokenKind::Cog`, tuy nhiên `cog` là cách viết chuẩn của Verum.
- **`link`**: từ đồng nghĩa được chấp nhận cho `mount` trong `mount_stmt`; nên
  ưu tiên dùng `mount` trong mã nguồn mới.
- **`layer`**: gom nhóm các câu lệnh `provide` thành các lớp ngữ cảnh có thể kết
  hợp (`layer AppLayer { provide Db = db; }`, `layer Full = DbLayer + LogLayer;`).
- **`volatile`**: bổ từ kiểu con trỏ cho I/O ánh xạ bộ nhớ (`*volatile UInt32`,
  `*volatile mut UInt32`).
- **`set`, `gen`, `stream`**: tiền tố biểu thức gộp (comprehension) và luồng dữ
  liệu (`set{x for x in xs}`, `gen{x for x in xs}`, `stream[0..100]`); dùng được
  như định danh thông thường miễn là không có `{` hoặc `[` theo sau ngay lập tức.
- **`select`, `nursery`, `calc`**: là dạng biểu thức khi có `{` (hoặc các tùy
  chọn rồi `{`) theo sau, và là định danh thông thường trong các trường hợp khác
  (ví dụ: `select(fd)`).
- **`result`**: tham chiếu đến giá trị trả về bên trong hậu điều kiện `ensures`,
  và vẫn là tên biến cục bộ hợp lệ ở mọi nơi khác.

### Định danh theo ngữ cảnh chỉ có ở bộ phân tích cú pháp {#parser-only-contextual-identifiers}

Những từ này là **định danh thông thường** (`TokenKind::Ident`) đối với bộ từ
vựng. Bộ phân tích cú pháp chỉ kiểm tra mặt chữ của chúng tại duy nhất một vị
trí cú pháp cụ thể, nên chúng hoàn toàn không bị hạn chế khi dùng làm tên biến,
tham số hay hàm ở mọi nơi khác:

| Từ | Vị trí văn phạm mà tại đó nó đóng vai trò từ khóa |
|---|---|
| `default` | Bổ từ mục có thể ghi đè bên trong khối `implement` (`default fn fmt(&self) -> Text`). |
| `codata` | Định nghĩa kiểu đồng quy nạp dạng bản ghi (`type Str<A> is codata { head: A, tail: Str<A> };`). |
| `impl` | Bí danh theo ngữ cảnh cho `implement` trong các kiểu giao thức tĩnh (`fn f(x: impl Display)`). |
| `biased` | Biểu thức `select` có thứ tự ưu tiên (`select biased { ... }`). |
| `on_cancel` | Trình xử lý hủy bỏ gắn vào khối `nursery` (`nursery { ... } on_cancel { ... }`). |
| `tactic` | Khai báo chiến thuật chứng minh tùy chỉnh (`tactic my_tactic(...) { ... }`). |
| `from` | Tiền đề hoặc nguồn chứng cứ trong `obtain`, `corollary` và hợp đồng định lý. |
| `given` | Mệnh đề giả thiết trong khai báo `theorem` và `lemma`. |
| `ghost` | Tiền tố mệnh đề hợp đồng chỉ dùng cho chứng minh (bị xóa khi chạy) trong khai báo `theorem` và `lemma`. |
| `some` | Tiền tố kiểu tồn tại (`some I: Iterator<Item = Int>`). |
| `dyn` | Tiền tố kiểu đối tượng giao thức động (`dyn Display`). |
| `universe` | Tham số cấp độ vũ trụ trong kiểu tham số hóa (`fn retain_at<universe u>(value: Type(u)) -> Type(u)`). |
| `Type` | Vũ trụ kiểu (`Type`, `Type(0)`, `Type(u)`) và chú thích kind (`F: Type -> Type`). |
| `Prop` | Vũ trụ các mệnh đề bất khả phân biệt chứng minh (`Prop : Type(1)`). |
| `Level` | Chú thích kind cho cấp độ vũ trụ (`u: Level`). |
| `max` | Giá trị lớn nhất của cấp độ vũ trụ (`Type(max(u, v))`). |

```verum
implement Display for Item {
    default fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&self.name)
    }
}

let default = 42;       // định danh thông thường bên ngoài `implement`
let tactic = "greedy";  // định danh thông thường bên ngoài khai báo tactic
let from = 0;           // định danh thông thường bên ngoài mệnh đề chứng minh
```

---

## Các token biến thể prelude tích hợp sẵn (4) {#built-in-prelude-variant-tokens-4}

Bốn tên biến thể viết hoa trong prelude cũng được tách thành các token riêng
trong `crates/verum_lexer/src/token.rs` để các mẫu và biểu thức `Maybe<T>` cùng
`Result<T, E>` được phân tích trực tiếp mà không gây nhập nhằng:

```
Some    None    Ok    Err
```

Tổng hợp lại, kiểu liệt kê `TokenKind` của bộ từ vựng định nghĩa **116** token
từ khóa và biến thể: **3** từ khóa dành riêng cốt lõi + **51** từ không thể gán
bổ sung + **58** từ khóa bộ từ vựng theo ngữ cảnh + **4** token biến thể prelude.

---

## Các token không phải từ khóa {#tokens-that-are-not-keywords}

Một số ký hiệu và từ quen thuộc từ các ngôn ngữ khác **không phải** từ khóa
trong Verum:

- **`!`**: token toán tử (phủ định logic NOT trong biểu thức) và kiểu never/bottom
  ở vị trí kiểu (`fn diverge() -> !`). Verum không có macro hậu tố `!`.
- **`null`**: không phải từ khóa. Hãy dùng `Maybe.None` trong mã an toàn, hoặc
  `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()` cho con trỏ thô.
- **`Pi`**: không phải từ khóa. Các hàm phụ thuộc được viết như khai báo `fn`
  thông thường (`fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n]`).
- **`imax`**: không được hỗ trợ trong các biểu thức cấp độ vũ trụ (hãy dùng `max(u, v)`).
- **`struct`, `enum`, `trait`**: không phải từ khóa của Verum — Verum sử dụng
  định nghĩa thống nhất `type Name is ...;` (`type Point is { ... };`,
  `type Option<T> is None | Some(T);`, `type Display is protocol { ... };`).

---

## Tham chiếu văn phạm {#grammar-reference}

Các quy tắc sản sinh từ khóa chính thức nằm trong đặc tả
[Văn phạm (EBNF)](/vi/docs/reference/grammar-ebnf):

```ebnf
keyword = reserved_keyword | primary_keyword | control_flow
        | async_keywords | modifiers | ffi_keywords
        | module_keywords | additional_keywords | proof_keywords
        | lexer_only_reserved ;
```

## Xem thêm {#see-also}

- **[Văn phạm (EBNF)](/vi/docs/reference/grammar-ebnf)** — đầy đủ các quy tắc sản sinh từ vựng và cú pháp.
- **[Cú pháp](/vi/docs/language/syntax)** — tổng quan hướng dẫn về cú pháp Verum.
- **[Toán tử](/vi/docs/reference/operators)** — thứ tự ưu tiên và tính kết hợp của toán tử.
- **[Hàm tích hợp sẵn](/vi/docs/reference/builtins)** — các hàm do trình biên dịch cung cấp không dùng `!`.
