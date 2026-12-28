---
sidebar_position: 12
title: Quy tắc lint
description: "Tài liệu Verum: Quy tắc lint."
locale: "vi"
canonicalId: "reference/lint-rules"
canonicalSha256: "2c3c10c6d8c3156f"
slug: "/vi/docs/reference/lint-rules"
---

# Danh mục quy tắc lint {#lint-rules-catalogue}

Các quy tắc lint được nhóm tại đây thuộc bốn danh mục — **safety** (an toàn),
**verification** (kiểm chứng), **performance** (hiệu năng) và **style** (phong cách) —
mỗi danh mục mang một ý nghĩa riêng khi bạn chọn bộ cấu hình dựng sẵn (preset):

- Bộ cấu hình `strict` nâng mọi cảnh báo thuộc **safety** và **verification**
  lên thành *error* (lỗi). Các cổng kiểm tra CI muốn áp dụng ranh giới cứng "không bỏ lọt"
  thường dùng bộ cấu hình này.
- Bộ cấu hình `relaxed` hạ các cảnh báo xuống *info* (thông tin) và các thông tin xuống
  *hint* (gợi ý). Đây là chế độ gợi ý thân thiện với IDE, không bao giờ làm hỏng quá trình build.
- Bộ cấu hình `recommended` (mặc định) giữ nguyên mức độ nghiêm trọng tích hợp sẵn của từng
  quy tắc. Đây là lựa chọn cân bằng ở mức trung dung.

Mỗi quy tắc có một tên dạng kebab-case ổn định. Tên đó là giá trị bạn truyền
vào `[lint.severity]`, vào các thuộc tính `@allow / @deny / @warn`, và vào
bộ lọc `--severity` — trình lint không bao giờ buộc bạn phải viết cùng một
khái niệm theo hai cách khác nhau.

Để kiểm tra hoặc in danh sách quy tắc ngay từ tệp nhị phân mà không cần rời
khỏi terminal:

```bash
verum lint --list-rules                # xuất danh sách theo bảng chữ cái kèm danh mục
verum lint --explain unused-import     # tài liệu đầy đủ + ví dụ của một quy tắc
```

Để xem cấu hình, hãy tham khảo **[Tham chiếu → Cấu hình lint](/vi/docs/reference/lint-configuration)**.
Để xem cách dùng CLI, hãy tham khảo **[Tham chiếu → Lệnh CLI → `verum lint`](/vi/docs/reference/cli-commands#verum-lint)**.

:::tip{title="Mẫu tài liệu quy tắc"}
Mỗi mục quy tắc dưới đây tuân theo cùng một cấu trúc:

- Tiêu đề `` ### `<rule-name>` — *<level>* [— <category>] ``.
- Dòng tóm tắt một câu mô tả dạng lỗi mà quy tắc bắt được.
- Ví dụ **kích hoạt (fires-on)** — đoạn mã nhỏ nhất gây kích hoạt quy tắc.
- Ví dụ **im lặng (silent-on)** — cho thấy dạng mã đã được sửa đúng.
- Các tùy chọn cấu hình (khi quy tắc có hỗ trợ) dưới `[lint.<section>]`.
- Tham chiếu chéo tới các quy tắc liên quan.

Khi bạn tự viết một quy tắc tùy chỉnh, hãy tuân theo đúng mẫu này — trang
tài liệu được sinh ra sẽ đồng bộ tự nhiên với phần còn lại của danh mục.
:::

## Kiểm chứng {#verification}

Đặc trưng riêng của Verum. Các quy tắc này bao phủ kiểu tinh chỉnh, kiểm chứng hình thức
và các lỗ hổng về tính đúng đắn của chứng minh mà không trình lint nào khác có thể diễn đạt
vì không ngôn ngữ nào khác có tầng này.

### `unchecked-refinement` — *warn* {#unchecked-refinement-warn}

Hàm có tham số hoặc giá trị trả về thuộc kiểu tinh chỉnh nhưng thiếu chú thích
`@verify`. Kiểu tinh chỉnh mô tả một nghĩa vụ chứng minh; một hàm không bao giờ
chứng minh nghĩa vụ đó đang đẩy công việc kiểm tra sang thời điểm chạy (runtime).

```verum
// kích hoạt
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}

// làm im lặng cảnh báo lint — nghĩa vụ giờ đây được kiểm tra hình thức.
@verify(formal)
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}
```

### `redundant-refinement` — *hint* — Dựa trên AST {#redundant-refinement-hint-ast-driven}

Một vị từ tinh chỉnh luôn đánh giá thành `true` không bổ sung thêm thông tin gì
so với kiểu cơ sở chưa tinh chỉnh — hãy bỏ phần `{ … }` để đơn giản hóa.

```verum
// kích hoạt (vị từ luôn đúng)
type Always is Int{ true };

// đã im lặng — ràng buộc có ý nghĩa
type Pos is Int{ it > 0 };
```

### `empty-refinement-bound` — *error* — Dựa trên AST {#empty-refinement-bound-error-ast-driven}

Một ràng buộc tinh chỉnh **không có phần tử nào thỏa mãn (no inhabitants)** — kiểu này
không bao giờ có thể mang một giá trị hợp lệ. Hầu như luôn là lỗi sao chép-dán. Thông báo
chẩn đoán sẽ in ra khoảng rỗng:

```verum
type Empty is Int{ it > 100 && it < 50 };
//   ^^^^^ refinement predicate has no inhabitants:
//         bound `101..=49` is empty
```

### `unrefined-public-int` — *warn* {#unrefined-public-int-warn}

Hàm công khai (public) nhận hoặc trả về tham số `Int` / `Text` thô mà không có
tinh chỉnh. Hệ thống kiểu không thể diễn đạt các ràng buộc sử dụng, nên mọi nơi gọi
đều được phép truyền bất kỳ giá trị nào; lỗi chỉ bị phát hiện ở thời điểm chạy.
Mặc định tắt; bật bằng cách cấu hình:

```toml
[lint.refinement_policy]
public_api_must_refine_int  = true
public_api_must_refine_text = false
```

```verum
// kích hoạt (tham số Int thô)
public fn add(a: Int, b: Int) -> Int { a + b }

// đã im lặng — cách sử dụng được tường minh ở cấp độ kiểu
public fn add(a: Int{ it > 0 }, b: Int{ it > 0 }) -> Int { a + b }
```

### `verify-implied-by-refinement` — *warn* {#verify-implied-by-refinement-warn}

Một hàm sử dụng kiểu tinh chỉnh ở bất kỳ vị trí chữ ký nào nhưng thiếu
`@verify(...)`. Khi đó, nghĩa vụ ở cấp độ kiểu chỉ được kiểm tra tại thời điểm
chạy, làm mất đi giá trị kiểm chứng tĩnh của kiểu tinh chỉnh.
Bật bằng cách cấu hình:

```toml
[lint.refinement_policy]
require_verify_on_refined_fn = true
```

```verum
// kích hoạt
public fn pos_only(x: Int{ it > 0 }) -> Int { x }

// đã im lặng — có @verify (bất kỳ chiến lược nào)
@verify(formal)
public fn pos_only(x: Int{ it > 0 }) -> Int { x }
```

### `public-must-have-verify` — *hint* {#public-must-have-verify-hint}

Mọi hàm công khai nên khai báo chiến lược kiểm chứng của nó —
`runtime`, `static`, `formal`, v.v. Mức mặc định là `hint` vì không phải
dự án nào cũng muốn mọi hàm công khai đều được kiểm chứng hình thức. Bật bằng:

```toml
[lint.verification_policy]
public_must_have_verify = true
```

Đối với các cơ sở mã nguồn trọng yếu về bảo mật, tùy chọn này biến việc
"bạn quên gắn @verify" thành một lỗi build.

## An toàn {#safety}

### `parse-error` — *error* {#parse-error-error}

Siêu quy tắc (meta-rule). Đưa các lỗi phân tích cú pháp lên thành chẩn đoán có cấu trúc
để người dùng biết nửa xử lý AST của pipeline lint đã bị bỏ qua đối với tệp đó.
Các quy tắc quét văn bản ở trên vẫn chạy; các lượt phân tích dựa trên AST
(tinh chỉnh / quyền năng / ngữ cảnh / tuyến tính / liên tệp) thì KHÔNG chạy,
vì chúng cần một `Module` đã được phân tích cú pháp.

Mỗi lỗi phân tích cú pháp phát ra một vấn đề (trình phân tích có thể báo cáo một
danh sách nhỏ khi nó phục hồi được). Chẩn đoán mang theo khoảng vị trí (span)
và thông điệp của chính trình phân tích; trường `suggestion`, khi có mặt, là
gợi ý phục hồi của trình phân tích.

```text
// kích hoạt — dấu ngoặc nhọn không cân xứng
fn main() { let x = 1;
            ^                   // parser error: expected `}` before EOF

// đã im lặng — đúng cú pháp
fn main() { let x = 1; }
```

Quy tắc này luôn được bật. Không thể tắt nó thông qua `[lint.severity]` hoặc
`@allow` vì việc mất độ phủ AST không bao giờ là lựa chọn của người dùng —
nó luôn phản ánh một tệp bị hỏng cú pháp. Hãy sửa lỗi phân tích cú pháp để làm im lặng quy tắc.

### `missing-context-decl` — *error* {#missing-context-decl-error}

Hàm sử dụng một ngữ cảnh (ví dụ `Logger.info(...)`) mà không có khai báo
`using [Logger]` tương ứng trong phạm vi. Thời điểm chạy sẽ thất bại với lỗi
hoảng loạn thiếu ngữ cảnh (missing-context panic); quy tắc này bắt lỗi đó ngay lúc lint.

```verum
// kích hoạt — Database chưa được khai báo
fn save(user: &User) {
    Database.execute("INSERT …", List.new());
}

// đã im lặng
fn save(user: &User) using [Database] {
    Database.execute("INSERT …", List.new());
}
```

### `mutable-capture-in-spawn` — *error* {#mutable-capture-in-spawn-error}

Một biến `mut` bị bắt (capture) bởi một closure `spawn`. Đây là nguy cơ tranh chấp
dữ liệu (data race) — cả tác vụ cha và tác vụ được sinh ra đều có thể ghi vào cùng một vùng nhớ.

```verum
let mut counter: Int = 0;
spawn { counter = counter + 1 };   // kích hoạt
```

### `missing-error-context` — *warn* {#missing-error-context-warn}

Lan truyền lỗi mà thiếu ngữ cảnh — toán tử `?` ném lại lỗi bên trong mà không
nói rõ *thao tác nào đang được thực hiện*. Hãy thêm `.context("…")` để thông điệp
kết quả mang tính hành động rõ ràng.

```verum
let bytes = fs.read("config.json")?;            // kích hoạt
let bytes = fs.read("config.json").context("loading project config")?;
```

### `unused-result` — *warn* {#unused-result-warn}

Kết quả của một hàm trả về `Result<T, E>` (hoặc bất kỳ kiểu `@must_use` nào)
bị bỏ qua mà không kiểm tra. Lỗi sẽ âm thầm biến mất.

```verum
// kích hoạt — lỗi bị vứt bỏ
write_to_disk(&buf);

// đã im lặng — xử lý tường minh
let _ = write_to_disk(&buf);          // cố ý bỏ qua
write_to_disk(&buf)?;                 // lan truyền lỗi
```

### `missing-cleanup` — *warn* {#missing-cleanup-warn}

Một kiểu định nghĩa các phương thức giải phóng tài nguyên thủ công (`close()`
hoặc `free()`) nhưng thiếu triển khai hàm hủy tự động. Việc trông chờ bên gọi
tự nhớ gọi `close()` tường minh sẽ làm rò rỉ tài nguyên trên các nhánh trả về
sớm hoặc nhánh lỗi.

Giao thức hàm hủy trong thư viện chuẩn của Verum tại `core.base.protocols` là
`Drop` (`fn drop(&mut self)`), được môi trường chạy tự động gọi khi một giá trị
có sở hữu ra khỏi phạm vi:

```verum
// kích hoạt — close() thủ công không có giao thức hàm hủy
type FileHandle is { fd: Int };

implement FileHandle {
    public fn close(&mut self) { close_fd(self.fd); }
}

// dọn dẹp theo kiểu RAII chuẩn mực dùng core.base.protocols.Drop
type FileHandle is { fd: Int };

implement Drop for FileHandle {
    fn drop(&mut self) { close_fd(self.fd); }
}
```

:::note{title="Kiểm tra quét văn bản hiện tại"}
Lượt quét văn bản `missing-cleanup` hiện tại kiểm tra phần đầu
`implement Cleanup for <Type>` thay vì `implement Drop for <Type>`.
Nếu một kiểu tài nguyên đã triển khai `Drop` mà vẫn kích hoạt
`missing-cleanup`, hãy tắt cảnh báo trên khai báo đó bằng
`@allow("missing-cleanup", reason = "implements Drop")`.
:::

### `missing-timeout` — *warn* {#missing-timeout-warn}

Một lời gọi chặn (`recv`, `await`, `join`) không có thời gian chờ tối đa (timeout).
Một đầu bên kia bị kẹt có thể làm bên gọi treo vĩnh viễn; hãy chỉ định thời hạn.

```verum
let v = rx.recv();                              // kích hoạt — chặn vĩnh viễn
let v = timeout(5.secs(), rx.recv_fut()).await; // đã im lặng
```

Không có hàm `recv_with_timeout`. Một `Receiver` cung cấp các phương thức đồng bộ
`recv` / `try_recv` và phương thức có thể await `recv_fut()`; thời hạn đến từ
bộ tổ hợp tổng quát `timeout(duration, future)` trong `core.async.timer`.
(`send_timeout` có tồn tại và là nửa bất đối xứng — chính chú thích tài liệu của nó
có nhắc tới một `recv_timeout` nhưng hàm đó chưa bao giờ được viết.)

### `unsafe-ref-in-public` — *warn* {#unsafe-ref-in-public-warn}

Một hàm công khai để lộ `&unsafe T` trong API của nó. Tầng không an toàn (unsafe)
có chi phí phụ trợ bằng 0 nhưng đòi hỏi chứng minh an toàn thủ công tại mọi điểm gọi;
việc giữ nó ra khỏi bề mặt công khai buộc phần chứng minh phải nằm trong mã của
người triển khai, chứ không phải của từng người tiêu dùng API.

```verum
// kích hoạt
public fn raw_buffer(buf: &unsafe [Byte]) -> Int { /* ... */ }

// đã im lặng — bọc phần nội bộ unsafe sau bề mặt đã kiểm tra
public fn raw_buffer(buf: &checked [Byte]) -> Int {
    // Tầng là một phần của THAM CHIẾU, không phải phương thức ép kiểu: `&unsafe x`,
    // không bao giờ là `x.as_unsafe()` — hàm đó không được khai báo ở đâu và cũng
    // không nằm trong ngữ pháp.
    let n = unsafe { raw_len(&unsafe buf) };
    /* ... */
}
```

### `unsafe-without-capability` — *warn* {#unsafe-without-capability-warn}

Hàm khai báo các khối `unsafe { ... }` nhưng không mang thuộc tính `@cap(...)`.
Hệ thống quyền năng của Verum làm cho mọi sự nới lỏng an toàn trở nên tường minh
ở cấp độ kiểu; quy tắc này biến quy ước đó thành một kiểm tra tĩnh. (Lưu ý: `@cap(...)`
hiện chưa được đăng ký trong bộ xác thực thuộc tính của trình biên dịch và phát ra `W0400`;
xem [bộ đăng ký thuộc tính](/vi/docs/reference/attribute-registry).)

```toml
[lint.capability_policy]
require_cap_for_unsafe = true
```

```verum
fn raw_unsafe() -> Int { unsafe { 42 } }            // kích hoạt

@cap(name = "memory.unsafe", domain = "low_level")
fn declared_unsafe() -> Int { unsafe { 42 } }       // đã im lặng
```

### `ffi-without-capability` — *warn* {#ffi-without-capability-warn}

Ý tưởng tương tự cho các khai báo FFI. Các mục được chú thích `@ffi(...)` hoặc
`@extern(...)` cũng nên khai báo `@cap(...)` để quyền năng tại ranh giới ngoại lai
luôn có thể truy vết được.

```toml
[lint.capability_policy]
require_cap_for_ffi = true
```

```verum
@ffi("libc")
fn raw_ffi() -> Int { 0 }                           // kích hoạt

@cap(name = "ffi.libc", domain = "ffi")
@ffi("libc")
fn declared_ffi() -> Int { 0 }                      // đã im lặng
```

### `forbidden-context` — *error* {#forbidden-context-error}

Hàm sử dụng một ngữ cảnh (`using [X]`) bị `[lint.context_policy.modules]` của
dự án cấm trong đường dẫn mô-đun của hàm đó. Mặc định tắt; bật tùy chọn bằng cách
khai báo các quy tắc:

```toml
[lint.context_policy.modules]
"core.*"        = { forbid     = ["Database", "Logger"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow      = ["Database", "Logger"] }
```

Mẫu khớp cụ thể nhất sẽ thắng (`"core.math.*"` thắng `"core.*"`).
Thông báo chẩn đoán nêu tên đường dẫn mô-đun, ngữ cảnh vi phạm, mẫu glob
đã khớp và lý do:

```text
error: module `core.math.linalg` may not use context `Database`
       (matched pattern `core.math.*`, forbid_all = true)
       [forbidden-context]
```

## Hiệu năng {#performance}

### `large-copy` — *warn* {#large-copy-warn}

Một bản ghi có kích thước ≥ 256 byte (mặc định) được truyền theo giá trị thay vì
theo tham chiếu, sao chép nhiều byte mỗi lần gọi.

```verum
fn render(scene: Scene) { … }         // kích hoạt (Scene có kích thước lớn)
fn render(scene: &Scene) { … }        // đã im lặng
```

### `cbgr-hotspot` — *info* {#cbgr-hotspot-info}

Một vòng lặp chặt có nhiều thao tác giải tham chiếu (dereference) tham chiếu được
quản lý bởi CBGR (tham chiếu thế hệ dựa trên quyền năng). Mỗi lần giải tham chiếu
tốn chi phí mục tiêu `< 15 ns`; việc nâng cấp lên `&checked` (được trình biên dịch
chứng minh an toàn) kéo chi phí xuống 0 ns.

```verum
let n = vec.len();
for i in 0..n {
    process(&data[i]);   // kích hoạt — &data là tham chiếu được quản lý
}
// sau khi nâng cấp:
let data: &checked List<Item> = make_checked(&data);
```

### `unbounded-channel` — *warn* {#unbounded-channel-warn}

`unbounded_channel()` không có giới hạn sức chứa có thể phình to đến mức hết bộ nhớ (OOM)
khi tốc độ sản xuất không cân bằng. Hãy chỉ định một giới hạn tường minh.

```verum
let (tx, rx) = unbounded_channel();              // kích hoạt
let (tx, rx) = bounded(1024);       // đã im lặng
```

### `redundant-clone` — *warn* {#redundant-clone-warn}

Gọi `.clone()` trên một giá trị không còn được dùng sau điểm này — di chuyển (move)
vốn hoàn toàn miễn phí. Thường gặp khi tái cấu trúc để bỏ bớt việc mượn (borrow).

```verum
// kích hoạt — `name` được tiêu thụ ở lần dùng cuối, không cần clone
fn greet(name: Text) {
    print(f"hello, {name.clone()}");
}

// đã im lặng — phiên bản di chuyển ngắn hơn và nhanh hơn
fn greet(name: Text) {
    print(f"hello, {name}");
}
```

Cờ `--fix` tự động gỡ bỏ `.clone()` ở cuối; tải trọng `fix.edits` của công cụ
mang phạm vi byte chính xác phục vụ cho các thao tác sửa mã nguồn của LSP.

### `cbgr-budget-exceeded` — *warn* {#cbgr-budget-exceeded-warn}

Áp đặt ngân sách chi phí giải tham chiếu CBGR (tham chiếu thế hệ dựa trên quyền năng)
theo từng mô-đun được khai báo dưới `[lint.cbgr_budgets]`. Một tham chiếu CBGR
được quản lý (`&` / `&mut`) bên trong một mô-đun có ngân sách `max_check_ns` thấp
hơn chi phí thực tế cho mỗi lần giải tham chiếu sẽ kích hoạt quy tắc này; hãy
nâng cấp các tham chiếu nóng lên `&checked` (được trình biên dịch chứng minh, 0 ns)
hoặc `&unsafe` (chứng minh an toàn thủ công, 0 ns).

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"   # JSON hồ sơ tùy chọn

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }         # 0 = cấm tham chiếu được quản lý
```

Cơ chế phân giải chọn mẫu mô-đun cụ thể nhất và quay về `default_check_ns` nếu
không khớp. Khi `measurements` trỏ tới một hồ sơ JSON đọc được và khớp với lược
đồ bên dưới, giá trị `deref_ns_p99` được ghi nhận của mô-đun sẽ được so sánh với
`max_check_ns` (kích hoạt khi `max_check_ns < deref_ns_p99`):

```json
{
  "schema_version": 1,
  "modules": {
    "app.handlers": { "deref_ns_p99": 25 }
  }
}
```

Khi `measurements` bị bỏ qua, bị thiếu hoặc không phân tích cú pháp được, hệ thống
sẽ áp dụng ước lượng tĩnh 15 ns cho mỗi lần giải tham chiếu (và phát ra một cảnh
báo trên stderr nếu tệp được cấu hình phân tích cú pháp thất bại): mọi mô-đun có
ngân sách dưới 15 ns đều gắn cờ mọi tham chiếu `&` / `&mut` được quản lý ở chế độ tĩnh.

## Phong cách mã nguồn {#style}

### `unused-import` — *warn* {#unused-import-warn}

Một câu lệnh `mount` mà các mục được nhập vào không bao giờ được sử dụng trong tệp.
Dựa trên AST khi tệp phân tích cú pháp được; ngược lại sẽ quay về quét văn bản.

### `deprecated-syntax` — *error* {#deprecated-syntax-error}

Các cú pháp kiểu Rust hoặc các cú pháp đã lỗi thời không biên dịch thành Verum
hợp lệ hoặc từng hợp lệ nhưng đã bị loại bỏ. Thông báo chẩn đoán sẽ in ra
cú pháp thay thế đúng:

| Kiểu Rust (Rust-ism) | Verum |
|---------|-------|
| `Box::new(x)` | `Heap.new(x)` |
| `Vec<T>` | `List<T>` |
| `String` | `Text` |
| `struct Name { … }` | `type Name is { … };` |
| `enum Name { A, B }` | `type Name is A \| B;` |
| `impl Trait for T` | `implement Trait for T` |
| `::` dấu phân cách đường dẫn | `.` |

Đối với `Box::new(x)`, hãy tự áp dụng thay đổi được gợi ý. Các phát hiện khác,
chẳng hạn như `Vec<T>`, đều có bản chỉnh sửa mà `verum lint --fix` có thể tự động áp dụng.

### `empty-match-arm` — *warn* {#empty-match-arm-warn}

Một nhánh `match` có phần thân rỗng hoặc chỉ có `()`. Hãy xóa nhánh đó
(để nhánh bắt tất cả `_` xử lý) hoặc thêm phần thân thực sự.

### `todo-in-code` — *warn* {#todo-in-code-warn}

Chú thích `TODO` / `FIXME` / `HACK` nằm trong mã nguồn sản xuất (tức là không nằm
trong `tests/` / `benches/`). Cấu hình mức độ nghiêm trọng hoặc tắt theo từng
đường dẫn qua `[lint.severity]` hoặc `[lint.per_file_overrides]`.

### `single-variant-match` — *hint* {#single-variant-match-hint}

Một biểu thức `match` chỉ có một nhánh khác `_`. Dùng `if let` sẽ ngắn gọn và
rõ ràng hơn.

```verum
// kích hoạt
match maybe_value {
    Some(v) => use_value(v),
    _ => {},
}
// nên dùng
if let Some(v) = maybe_value {
    use_value(v);
}
```

### `missing-type-annotation` — *hint* {#missing-type-annotation-hint}

Một biểu thức phức tạp (chuỗi lời gọi phương thức nối tiếp, lời gọi generic)
không có chú thích kiểu tường minh. Chú thích kiểu giúp người đọc nhìn thấy ngay
kiểu được suy luận.

### `shadow-binding` — *info* {#shadow-binding-info}

Một ràng buộc `let` che khuất (shadow) một ràng buộc ở phạm vi bên ngoài.
Tắt cục bộ bằng `@allow("shadow-binding")` hoặc điều chỉnh mức độ nghiêm trọng
dưới `[lint.severity]`.

```verum
let x = 1;
{
    let x = 2;     // kích hoạt
}
```

### `naming-convention` — *warn* {#naming-convention-warn}

Định danh không khớp với quy ước `[lint.naming]` của dự án.
Áp dụng theo từng thành phần: `fn`, `type`, `const`, `variant`, `field`, `module`,
`generic`. Các giá trị được nhận diện:

`snake_case | kebab-case | PascalCase | camelCase | SCREAMING_SNAKE_CASE | lowercase | UPPERCASE`.

```toml
[lint.naming]
fn       = "snake_case"
type     = "PascalCase"
const    = "SCREAMING_SNAKE_CASE"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]    # ngoại lệ cho FFI / quy ước
type = ["I32", "F64"]
```

```verum
fn camelFn() { … }       // kích hoạt (fn phải là snake_case)
type bad_type is Int;    // kích hoạt (type phải là PascalCase)
```

### `max-line-length` — *hint* {#max-line-length-hint}

Dòng mã nguồn vượt quá số ký tự `[lint.style].max_line_length`.
Đếm theo *ký tự* UTF-8, không phải theo byte. Mặc định là 100; đặt thành 0 để tắt.

```toml
[lint.style]
max_line_length = 100
```

### `max-fn-lines` — *hint* {#max-fn-lines-hint}

Thân hàm vượt quá `[lint.style].max_fn_lines`. Độ dài được tính từ khoảng
vị trí nguồn của mục — từ từ khóa `fn` cho đến dấu ngoặc nhọn đóng.
Mặc định là 80.

```toml
[lint.style]
max_fn_lines = 80
```

### `max-fn-params` — *hint* {#max-fn-params-hint}

Hàm khai báo nhiều tham số hơn `[lint.style].max_fn_params`.
Mặc định là 5.

```toml
[lint.style]
max_fn_params = 5
```

### `max-match-arms` — *hint* {#max-match-arms-hint}

Một biểu thức `match` có nhiều nhánh hơn `[lint.style].max_match_arms`.
Quy tắc duyệt theo cây AST, nên các biểu thức `match` lồng nhau được kiểm tra
độc lập. Mặc định là 12.

```toml
[lint.style]
max_match_arms = 12
```

### `public-must-have-doc` — *hint* {#public-must-have-doc-hint}

Hàm hoặc kiểu công khai thiếu chú thích tài liệu `///`. Cơ chế phát hiện quét
các dòng mã nguồn ngay phía trên mục, bỏ qua dòng trống và các thuộc tính `@`,
cho đến khi gặp `///` (đã im lặng) hoặc bất kỳ nội dung nào khác (kích hoạt).

```toml
[lint.documentation]
public_must_have_doc = true
```

```verum
public fn no_doc() -> Int { 0 }    // kích hoạt

/// Returns zero.
public fn yes_doc() -> Int { 0 }   // đã im lặng
```

### `architecture-violation` — *error* {#architecture-violation-error}

Một lệnh `mount` vượt qua ranh giới tầng kiến trúc (không nằm trong `allow_imports`)
hoặc khớp với một lệnh cấm tường minh. Mặc định tắt; bật tùy chọn bằng cách khai báo
các tầng (layers) và/hoặc các lệnh cấm (bans):

```toml
[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.architecture.bans]
"core.crypto" = ["core.testing"]
"app.ui"      = ["app.persistence", "app.network"]
```

Cơ chế phân giải tầng: khớp tiền tố đoạn đầu (top-segment-prefix) cụ thể nhất.
Cơ chế phân giải lệnh cấm: một khóa như `"core.crypto"` bao phủ `core.crypto` và
mọi đường dẫn lồng bên dưới nó (`core.crypto.sign`, …); các mẫu glob cũng hoạt
động (`"core.*"`).

```text
error: module `core.util` (layer `core`) may not import `domain.users`
       — not in `allow_imports`
       [architecture-violation]
error: module `core.crypto.sign` may not import `core.testing`
       — explicit ban (matched `core.crypto`)
       [architecture-violation]
```

### `custom-ast-rule` — *warn* {#custom-ast-rule-warn}

Siêu quy tắc bao phủ mọi mục do người dùng tự định nghĩa trong `[[lint.custom]]`
sử dụng khối `[lint.custom.ast_match]` thay vì biểu thức chính quy `pattern`.
Mỗi quy tắc của người dùng phát ra chẩn đoán dưới `name` riêng và tham gia vào
luồng mức độ nghiêm trọng chuẩn (`[lint.severity]`, ghi đè theo tệp, `@allow(...)`
trong mã nguồn, bộ lọc `--severity`).

Trình khớp AST hỗ trợ bốn dạng — bao phủ toàn diện các mẫu mà hầu hết các nhóm
muốn diễn đạt mà không cần viết một pass bằng Rust:

| `kind` | Bộ chọn | Kích hoạt trên |
|--------|-----------|----------|
| `method_call` | `method = "<name>"` | Các lời gọi `recv.method(args)` |
| `call` | `path = "<a.b.c>"` | Các lời gọi hàm tự do dạng đường dẫn chấm (`a.b.c(args)`) |
| `attribute` | `name = "<attr>"` | Các mục được chú thích bằng `@attr` |
| `unsafe_block` | (không có) | Mọi khối `unsafe { … }` |

Ví dụ minh họa:

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
exclude     = ["src/legacy/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

```text
error: use `?` or `expect("why")` instead of unwrap() [no-unwrap-in-prod]
  --> src/main.vr:8:13
```

Các quy tắc mẫu AST chính xác hơn hẳn so với các quy tắc regex — chúng duyệt qua
mô-đun đã phân tích cú pháp thông qua `verum_ast.Visitor`, nên sẽ không kích hoạt
nhầm trên văn bản nằm trong chuỗi ký tự hay chú thích. Lược đồ đầy đủ được mô tả tại
[`[[lint.custom]]` · Quy tắc mẫu AST](/vi/docs/reference/lint-configuration#ast-pattern-rules).

## Quy tắc liên tệp {#cross-file-rules}

Các quy tắc này vận hành trên toàn bộ tập mã nguồn đã tổng hợp, chứ không phải
từng tệp riêng lẻ. Chúng chạy ở pha hậu tổng hợp sau khi mọi lượt phân tích theo
từng tệp đã hoàn tất, vì vậy chúng thấy được toàn bộ đồ thị `mount` + toàn bộ tập
ký hiệu công khai + mã nguồn của mọi tệp. Rất hữu ích cho các quy tắc đòi hỏi
góc nhìn toàn dự án: phát hiện chu trình, tìm mã chết, tính nhất quán của API công khai.

### `circular-import` — *error* {#circular-import-error}

Tìm kiếm theo chiều sâu (DFS) trên đồ thị `mount`; báo cáo mỗi chu trình một lần
tại nút vào của nó, kèm theo chuỗi đầy đủ trong thông điệp (`a → b → c → a`).
Chỉ kích hoạt với các chu trình nằm hoàn toàn trong tập mã nguồn dự án —
`mount-cycle-via-stdlib` bắt biến thể khó hơn khi chu trình đi vòng qua một
lần xuất lại (re-export) của thư viện chuẩn.

```verum
// kích hoạt — src/a.vr ↔ src/b.vr
// src/a.vr
mount b;          // a phụ thuộc vào b
public fn from_a() { b.from_b(); }

// src/b.vr
mount a;          // và b phụ thuộc vào a — tạo thành chu trình
public fn from_b() { a.from_a(); }
```

Cách sửa chuẩn: tách các kiểu dùng chung sang một mô-đun lá thứ ba mà cả hai
đều có thể `mount`.

### `orphan-module` — *hint* {#orphan-module-hint}

Một tệp `.vr` dưới `src/` không được bất kỳ tệp nào khác `mount`. Quy tắc bỏ qua
các quy ước điểm vào (`main.vr` / `lib.vr` / `mod.vr`) và bất kỳ tệp nào có tên
dạng dấu chấm mà tiền tố của nó đã được `mount` — `mount foo` bao phủ `foo.bar`
một cách ngầm định.

### `dead-module` — *hint* {#dead-module-hint}

Một tệp không thể đi tới được từ bất kỳ điểm vào nào dọc theo đồ thị `mount`.
Khác với `orphan-module`: `orphan-module` là *"không có ai mount nó"*; còn
`dead-module` là *"không có chuỗi mount nào từ một điểm vào dẫn tới được nó"* —
một tệp có thể vẫn được mount nhưng không thể chạm tới khi chính chuỗi đó bị chết.

### `unused-public` — *hint* — bật tùy chọn {#unused-public-hint-opt-in}

Ký hiệu công khai có tên không xuất hiện dưới dạng một định danh độc lập ở bất kỳ
tệp nào khác. Đây là phân tích heuristic — việc đổi tên có định danh đầy đủ và
sử dụng qua phản chiếu (reflection) nằm ngoài phạm vi; mặc định tắt để tránh
báo động giả phiền phức trên các dự án thư viện có bên tiêu thụ nằm ngoài workspace.
Bật tùy chọn qua:

```toml
[lint.rules.unused-public]
enabled = true
```

### `unused-private` — *hint* {#unused-private-hint}

Ký hiệu không công khai (private) không có nơi nào gọi trong chính tệp của nó.
Bổ trợ cho `unused-public`; cả hai cùng nhau bao phủ mã chết ở cả hai phía của
ranh giới hiển thị. Bỏ qua `main` / `init` / `_start` — các điểm vào runtime
được tham chiếu từ bên ngoài.

```verum
// kích hoạt — helper là private và không bao giờ được gọi
fn helper() -> Int { 0 }
fn main() {}
```

```verum
// đã im lặng — main gọi helper
fn helper() -> Int { 0 }
fn main() { let _ = helper(); }
```

Dùng `@allow("unused-private")` trên khai báo khi ký hiệu được cố ý giữ lại
cho mục đích sử dụng sau này; quy tắc sẽ giữ im lặng cho riêng mục đó mà không
tắt chính nó trên toàn tệp.

### `inconsistent-public-doc` — *hint* — bật tùy chọn {#inconsistent-public-doc-hint-opt-in}

Một mô-đun xuất khẩu K ký hiệu công khai, trong đó có M ký hiệu có chú thích
tài liệu `///`. Quy tắc kích hoạt khi 0 < M < K — trường hợp thiếu nhất quán.
Các trường hợp có tất cả hoặc không có mục nào được bỏ qua (một số mô-đun thực sự
không cần tài liệu; đó là quyền lựa chọn của người dùng). Bật tùy chọn qua:

```toml
[lint.rules.inconsistent-public-doc]
enabled = true
```

### `mount-cycle-via-stdlib` — *warn* {#mount-cycle-via-stdlib-warn}

Một tệp trong tập mã nguồn người dùng `mount` một đường dẫn thư viện chuẩn
(`core.X`, hoặc dạng cũ `stdlib.X`) có đoạn đầu tiên sau tiền tố trùng với
một không gian tên cấp cao nhất của người dùng. Quy tắc bắt chu trình đi vòng mà
`circular-import` bỏ sót vì thư viện chuẩn là một hộp đen theo góc nhìn của trình
lint. Dương tính giả rất hiếm nhưng có thể xảy ra — hãy tắt bằng
`@allow("mount-cycle-via-stdlib")` khi đường dẫn đó là một chuyển
tiếp hợp lệ của một tên khác.

### `pub-exports-unsafe` — *warn* {#pub-exports-unsafe-warn}

Chữ ký của ký hiệu công khai nhắc tới `&unsafe` hoặc `unsafe fn`.
Quy tắc bắt tình trạng vô tình làm rò rỉ bề mặt không an toàn tại ranh giới
API công khai của dự án. Quét chữ ký được thực hiện ở mức văn bản trên mã nguồn
của khai báo; tỷ lệ dương tính giả rất thấp vì các token này về cơ bản không bao
giờ xuất hiện trong mã an toàn.

### `bool-eq-in-conjunction` — *warn*

Một lượt kiểm chứng dựa trên AST (`BoolEqInConjunctionPass` trong
`lint_engine.rs`) gắn cờ các phép kiểm tra bằng boolean bên trong phép hội
logic (ví dụ `flag == true && ...` hoặc `a == false && ...`), nơi một vị từ
boolean trực tiếp hoặc phép phủ định rõ ràng hơn và tránh mã hóa SMT dư thừa.

## Bảng tham chiếu chéo mức độ nghiêm trọng / danh mục {#severity-category-cross-reference}

| Quy tắc | Danh mục | Mặc định | Cách triển khai |
|------|------|---------|----------------|
| `missing-context-decl` | safety | error | quét văn bản |
| `deprecated-syntax` | style | error | quét văn bản + tự động sửa |
| `mutable-capture-in-spawn` | safety | error | quét văn bản |
| `empty-refinement-bound` | verification | error | **AST** (lint_engine.rs) |
| `unchecked-refinement` | verification | warn | quét văn bản |
| `bool-eq-in-conjunction` | verification | warn | **AST** (lint_engine.rs) |
| `unused-import` | style | warn | quét văn bản |
| `missing-error-context` | safety | warn | quét văn bản |
| `large-copy` | performance | warn | quét văn bản |
| `unused-result` | safety | warn | quét văn bản |
| `missing-cleanup` | safety | warn | quét văn bản |
| `unbounded-channel` | performance | warn | quét văn bản |
| `missing-timeout` | safety | warn | quét văn bản |
| `redundant-clone` | performance | warn | quét văn bản |
| `empty-match-arm` | style | warn | quét văn bản |
| `todo-in-code` | style | warn | quét văn bản |
| `unsafe-ref-in-public` | safety | warn | quét văn bản |
| `cbgr-hotspot` | performance | info | quét văn bản |
| `single-variant-match` | style | hint | quét văn bản |
| `missing-type-annotation` | style | hint | quét văn bản |
| `redundant-refinement` | verification | hint | **AST** (lint_engine.rs) |
| `unrefined-public-int` | verification | warn | **AST**  |
| `verify-implied-by-refinement` | verification | warn | **AST**  |
| `public-must-have-verify` | verification | hint | **AST**  |
| `unsafe-without-capability` | safety | warn | **AST**  |
| `ffi-without-capability` | safety | warn | **AST**  |
| `forbidden-context` | safety | error | **AST**  |
| `architecture-violation` | style | error | **AST**  |
| `cbgr-budget-exceeded` | performance | warn | **AST**  |
| `naming-convention` | style | warn | **AST**  |
| `max-line-length` | style | hint | **AST**  |
| `max-fn-lines` | style | hint | **AST**  |
| `max-fn-params` | style | hint | **AST**  |
| `max-match-arms` | style | hint | **AST**  |
| `public-must-have-doc` | style | hint | **AST**  |
| `circular-import` | style | error | **AST** (tập mã nguồn) |
| `orphan-module` | style | hint | **AST** (tập mã nguồn) |
| `unused-public` | style | hint | **AST** (tập mã nguồn, bật tùy chọn) |
| `unused-private` | style | hint | **AST** (tập mã nguồn) |
| `dead-module` | style | hint | **AST** (tập mã nguồn) |
| `inconsistent-public-doc` | style | hint | **AST** (tập mã nguồn, bật tùy chọn) |
| `mount-cycle-via-stdlib` | style | warn | **AST** (tập mã nguồn) |
| `pub-exports-unsafe` | safety | warn | quét văn bản |
| `parse-error` | safety | error | siêu quy tắc bộ phân tích cú pháp |
| `custom-ast-rule` | style | warn | **AST** (do người dùng viết) |
| `shadow-binding` | style | info | quét văn bản |

Các quy tắc dựa trên AST (xây dựng trên `verum_ast.Visitor`) đạt tỷ lệ dương tính giả
bằng 0 đối với phạm vi kiểm tra của chúng — `redundant-refinement` không thể bị đánh lừa
bởi một `{ true }` nằm trong chuỗi ký tự hay chú thích như cách một quy tắc quét văn bản
có thể gặp phải. Hai bộ máy bổ trợ cho nhau: quy tắc AST đọc *cấu trúc*, quy tắc quét văn
bản đọc *chuỗi*, và mỗi bộ máy là công cụ phù hợp cho một dạng bằng chứng riêng.

## Các nhóm lint nội bộ trình biên dịch {#compiler-internal-lint-families}

Các quy tắc `verum lint` độc lập ở trên dùng định danh dạng **kebab-case** và
được liệt kê bởi `verum lint --list-rules`. Một tập hợp các lint nội bộ trình
biên dịch tách biệt (được định nghĩa trong `verum_compiler::lint`) kích hoạt trong
quá trình biên dịch (`verum build`) để bắt sự sai lệch trong các hệ thống con
intrinsic, staged-meta và thư viện chuẩn. Các quy tắc này dùng định danh dạng
**snake_case** cùng các mã `Wxxxx` / `Exxxx` lấy từ ba dải mã:

* `09xx` — chẩn đoán lời gọi nội tại (`W0900`–`W0903`, `E0900`–`E0906`).
* `10xx` — chẩn đoán đánh giá siêu lập trình theo giai đoạn (`W1000`–`W1002`, `E1000`–`E1005`).
* `05xx` — rủi ro API thư viện chuẩn (`W0505` / `E0500`).

Trên `verum build`, các cờ `-D <name>`, `-W <name>`, `-A <name>` và `-F <name>`
cấu hình các lint khi dựng được chấp nhận bởi `verum_compiler::lint::LintConfig`
(tất cả các quy tắc `intrinsic_*` / `missing_intrinsic`, `missing_docs`,
`missing_param_docs`, `doc_integrity`, và `warnings`). Các nhóm nội bộ trình
biên dịch này tách biệt khỏi danh mục `verum lint` và không xuất hiện trong
`verum lint --list-rules`.

### `intrinsic_*` — chẩn đoán lời gọi nội tại (intrinsic) {#intrinsic-intrinsic-call-diagnostics}

Kích hoạt khi một hàm được chú thích `@intrinsic("name")` được tham chiếu
theo cách không khớp với cấu trúc trong sổ đăng ký (registry).

| Quy tắc                         | Mặc định | Mã Warn / Error | Kích hoạt trên                                                             |
|------------------------------|---------|-------------------|----------------------------------------------------------------------|
| `missing_intrinsic`          | warn    | `W0901` / `E0901` | Tham chiếu tới `@intrinsic("name")` không có mục tương ứng trong sổ đăng ký. |
| `intrinsic_arg_count`        | error   | `W0900` / `E0902` | Sai số lượng đối số tại một điểm gọi intrinsic đã đăng ký.       |
| `intrinsic_arg_type`         | error   | `W0900` / `E0903` | Sai kiểu đối số — bước kiểm tra kiểu intrinsic từ chối dạng lời gọi này.   |
| `intrinsic_protocol_bound`   | error   | `W0900` / `E0904` | Kiểu đối số không thỏa mãn ràng buộc giao thức của intrinsic (ví dụ `Add` cho `+`). |
| `intrinsic_platform`         | error   | `W0900` / `E0905` | Intrinsic không khả dụng trên nền tảng đích hiện tại.           |
| `intrinsic_const_eval`       | error   | `W0900` / `E0906` | Lời gọi intrinsic được đánh giá ở `@const` phân kỳ hoặc sinh ra lỗi có kiểu. |
| `intrinsic_deprecated`       | warn    | `W0902` / `E0900` | Tham chiếu tới intrinsic đã đăng ký nhưng lỗi thời; gợi ý hàm thay thế. |
| `intrinsic_unstable`         | warn    | `W0903` / `E0900` | Tham chiếu tới intrinsic chưa ổn định; cho phép tường minh sẽ tắt cảnh báo này. |

### Chẩn đoán siêu lập trình theo giai đoạn (staged-meta) {#staged-meta-diagnostics}

Kích hoạt từ trình đánh giá siêu lập trình theo giai đoạn (các lượt đánh giá ở thời điểm
`meta fn` / `meta(N)` / `@const` / `@derive` / `@cfg`) khi kỷ luật phân giai đoạn bị vi phạm.

| Quy tắc                    | Mặc định | Mã Warn / Error | Kích hoạt trên                                                                                     |
|-------------------------|---------|-------------------|----------------------------------------------------------------------------------------------|
| `stage_mismatch`        | error   | `W1000` / `E1001` | `quote { ... }` trong hàm `meta` / `meta(N)` sinh mã cho sai giai đoạn (Giai đoạn N phải sinh Giai đoạn N−1). |
| `cross_stage_call`      | error   | `W1000` / `E1002` | Hàm `meta` bậc cao hơn gọi trực tiếp một hàm bậc thấp hơn thay vì sinh mã gọi nó. |
| `stage_overflow`        | error   | `W1000` / `E1003` | Hàm khai báo một giai đoạn vượt quá `max_stage_level` được cấu hình trong `Verum.toml`.            |
| `cyclic_stage`          | error   | `W1000` / `E1004` | Đồ thị lời gọi giai đoạn giữa các hàm `meta` chứa chu trình (sẽ không dừng tại thời điểm biên dịch). |
| `invalid_stage_escape`  | error   | `W1000` / `E1005` | Phép thoát giai đoạn `$(stage N){ expr }` (hoặc `lift(expr)`) chỉ định một giai đoạn không hợp lệ hoặc chưa ràng buộc. |
| `unused_stage`          | warn    | `W1001` / `E1000` | Một hàm `meta(N)` được định nghĩa nhưng không bao giờ được gọi trong quá trình biên dịch.                        |
| `stage_downgrade`       | warn    | `W1002` / `E1000` | Một hàm `meta(N)` chỉ sinh mã cho Giai đoạn N−2 trở xuống và có thể hạ xuống một giai đoạn thấp hơn. |

### Rủi ro API thư viện chuẩn {#stdlib-api-hazards}

| Quy tắc              | Mặc định | Mã Warn / Error | Kích hoạt trên                                                                                        |
|-------------------|---------|-------------------|-------------------------------------------------------------------------------------------------|
| `map_get_hazard`  | warn    | `W0505` / `E0500` | Dùng `Map.get(key)` ở nơi mà `Map.get_or(key, default)` hoặc khớp mẫu trên giá trị trả về `Maybe` là cách viết được khuyến nghị. |

## Cách điều khiển mức độ nghiêm trọng của quy tắc {#how-to-control-rule-severity}

Ba cách, từ chi tiết nhất đến tổng quát nhất:

```toml
# 1. Theo từng quy tắc, bằng tên (chính xác nhất)
[lint.severity]
deprecated-syntax = "off"
todo-in-code = "warn"

# 2. Theo bộ cấu hình dựng sẵn (preset)
[lint]
extends = "strict"           # nâng các cảnh báo safety/verification thành lỗi

# 3. Theo danh mục — ngầm định thông qua bảng preset ở trên.
```

Ngoài ra còn có điều khiển ngay tại điểm gọi bên trong mã nguồn — tên quy tắc
kebab-case phải được bọc trong dấu ngoặc kép như chuỗi ký tự (nếu không có
ngoặc kép, `unused-import` sẽ được phân tích cú pháp thành phép trừ). Phạm vi mã
nguồn cụ thể nhất sẽ thắng khi chồng lấn, và `@allow` triệt tiêu các chẩn đoán
khớp trước khi quá trình tra cứu mức độ nghiêm trọng từ cấu hình chạy:

```verum
@allow("unused-import", reason = "needed by derive macro to see it")
mount core.base.protocols.*;

@deny("unused-result")
fn must_use_result() -> Result<Int, Error> { /* ... */ }

@warn("redundant-clone")
type LegacyShim is { /* opt this type back into stricter checking */ };
```

Tên quy tắc truyền vào `@allow` / `@deny` / `@warn` chính là định danh
kebab-case hiển thị trong `verum lint --list-rules`.

## Xem thêm {#see-also}

- **[Tham chiếu → Cấu hình lint](/vi/docs/reference/lint-configuration)** — lược đồ đầy đủ.
- **[Tham chiếu → Lệnh CLI → `verum lint`](/vi/docs/reference/cli-commands#verum-lint)** — các cờ dòng lệnh.
- **[Tham chiếu → Sổ đăng ký thuộc tính](/vi/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`.
