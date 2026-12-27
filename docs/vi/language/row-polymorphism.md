---
sidebar_position: 10
title: "Đa hình hàng"
description: "Cú pháp kiểu bản ghi mở, cập nhật bản ghi theo kiểu hàm, và các giới hạn kiểm tra kiểu hiện tại."
locale: "vi"
canonicalId: "language/row-polymorphism"
canonicalSha256: "09150d52da09b373"
slug: "/vi/docs/language/row-polymorphism"
---

# Đa hình hàng {#row-polymorphism}

> **Tóm tắt.** Kiểu **bản ghi mở** `{ x: Int | r }` — "một bản ghi có ít nhất `x: Int`, trong đó `r` đại diện cho phần còn lại" — là một phần của văn phạm và được phân tích cú pháp ở các vị trí kiểu. Trình kiểm tra kiểu **chưa** thực thi các ràng buộc hàng: một bản ghi không có `x` vẫn được chấp nhận ở nơi yêu cầu trường này. Nửa ở cấp độ biểu thức (literal bản ghi ẩn danh, cập nhật kiểu pipe-splat, và vị từ lacks) chưa được triển khai.

:::warning{title="Các giới hạn kiểm tra kiểu hiện tại"}
Mỗi giới hạn trong bảng dưới đây có thể được tái lập trực tiếp bằng cách chạy `verum check` trên đoạn mã tương ứng trong trang này. Hãy đọc bảng trạng thái trước khi dựa vào kiểu bản ghi mở để đảm bảo an toàn cấu trúc.
:::

## Bắt đầu nhanh {#quick-start}

Sử dụng phép chiếu giao thức hẹp ngay hôm nay để chấp nhận bất kỳ bản ghi nào công khai một trường dùng chung trong khi các bản ghi mở đa hình hàng hoàn thiện thêm:

```verum
/// Protocol-based structural projection today alongside Verum's row-polymorphism roadmap.
type HasId is protocol {
    fn id(&self) -> Int;
};

type UserRow is { id: Int, name: Text };
type SessionRow is { id: Int, token: Text };

implement HasId for UserRow {
    fn id(&self) -> Int { self.id }
}

implement HasId for SessionRow {
    fn id(&self) -> Int { self.id }
}

fn read_id<R: HasId>(row: &R) -> Int {
    row.id()
}

fn main() {
    let u = UserRow { id: 101, name: "ada" };
    let s = SessionRow { id: 202, token: "tok" };
    assert_eq(read_id(&u), 101);
    assert_eq(read_id(&s), 202);
    print(f"row-polymorphism projection ok: user={read_id(&u)}, session={read_id(&s)}");
}
```

## Ý tưởng {#the-idea}

Một kiểu bản ghi đóng `{ x: Int, y: Int }` định danh chính xác hai trường. Một kiểu **mở**, `{ x: Int | r }`, nhằm diễn đạt "ít nhất có `x: Int`; `r` bắt lấy bất kỳ phần nào khác có ở đó", nhờ vậy một hàm phục vụ được mọi bản ghi mang các trường mà nó thực sự đọc:

```verum
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }
```

Đó là thiết kế. Phần tiếp theo trình bày hiện trạng triển khai.

## Những gì phân tích cú pháp và hoạt động {#what-parses-and-works}

**Kiểu bản ghi mở trong chữ ký hàm.** `grammar/verum.ebnf` (quy tắc sinh `record_type`) quy định

```ebnf
record_type = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;
```

nên `{ x: Float, y: Float | r }` hợp lệ về mặt văn phạm ở mọi vị trí kiểu, và trình phân tích cú pháp tạo ra cấu trúc tương ứng (`TypeKind::Record { fields, row_var }`). Một hàm khai báo theo cách đó biên dịch thành công, và một `Point` truyền vào nó được chấp nhận.

Lưu ý rằng văn phạm chỉ chấp nhận **một** biến hàng, không phải một danh sách: `{ x: Int | r, s }` không thuộc ngôn ngữ.

**Cập nhật bản ghi, với cách viết dùng dấu phẩy.** Phép cập nhật theo kiểu hàm đã tồn tại — `field_inits` kết thúc với phần tùy chọn `'..' , expression`:

```verum
type P is { a: Int, b: Int };

let base = P { a: 1, b: 2 };
let plus = P { a: 5, ..base };     // ok: b được lấy từ base
```

Cú pháp này đòi hỏi **kiểu có tên** đứng trước và một **dấu phẩy** trước `..`.

## Các giới hạn hiện tại {#current-limitations}

**Kiểu bản ghi mở không ràng buộc gì cả.** Cả hai lời gọi sau đều được chấp nhận:

```verum
type Point is { x: Float, y: Float };
type Only  is { z: Float };

fn dist<r>(p: { x: Float, y: Float | r }) -> Float { p.x }

dist(Point { x: 3.0, y: 4.0 });   // được chấp nhận — đúng
dist(Only { z: 1.0 });            // CŨNG được chấp nhận — chưa bị từ chối
```

Lời gọi thứ hai truyền vào một bản ghi không có cả `x` lẫn `y`. Kiểu hàng hiện mới là cú pháp chưa có bước kiểm tra, nên nó chỉ ghi nhận ý định thay vì thực thi ràng buộc.

**Literal bản ghi ẩn danh chưa tồn tại.** `record_expr = path , '{' , field_inits , '}'` yêu cầu một kiểu có tên, nên với

```verum
let base = { a: 1, b: 2 };        // error<E100>: unbound variable: a
```

cặp dấu ngoặc nhọn được phân tích như một **khối lệnh (block)**, còn `a` như một biểu thức.

**Cú pháp pipe-splat không phải phép cập nhật bản ghi.** Viết `{ a: 5 | ..base }` với kiểu có tên đứng trước sẽ bị phân tích thành phép *bitwise OR* giữa `5` và *dải (range)* `..base`:

```verum
let plus = P { a: 5 | ..base };
// error<E400>: Type mismatch in field 'a' of 'P':
//              expected 'Range<P>', found 'Int'
```

Hãy dùng cách viết dấu phẩy (`P { a: 5, ..base }`) như ở trên.

**Vị từ lacks gây lỗi phân tích cú pháp.** `where r # y` không có trong văn phạm hay trình phân tích cú pháp:

```verum
fn rename<r>(p: { x: Int | r }) -> Int where r # y { p.x }
// error<E032>: Parse error: expected `{` to start function body
```

## Trạng thái {#status}

| Tính năng | Trạng thái | Hành vi |
|---|---|---|
| Kiểu bản ghi mở phân tích cú pháp được (`{ x: T \| r }`) | **Hoạt động** | được chấp nhận trong chữ ký kiểu |
| Kiểu bản ghi mở *kiểm tra kiểu* được | **Chưa triển khai** | bản ghi thiếu các trường được nêu vẫn được chấp nhận |
| Cập nhật bản ghi `P { a: 5, ..base }` | **Hoạt động** | biên dịch với 0 lỗi |
| Literal bản ghi ẩn danh `{ a: 1 }` | **Chưa triển khai** | `E100` — bị phân tích thành khối lệnh |
| Cú pháp pipe-splat `{ a: 5 \| ..base }` | **Chưa triển khai** | bị phân tích thành bitwise-OR với một dải |
| Vị từ lacks `where r # y` | **Chưa triển khai** | lỗi phân tích cú pháp `E032` |
| Hai biến hàng `{ x: T \| r, s }` | **Không có trong văn phạm** | chỉ cho phép một biến hàng |
| Điều phối giao thức dựa trên hàng | **Chưa triển khai** | — |

## Xem thêm {#see-also}

- [Kiểu dữ liệu](./types.md) — bản ghi và dạng đóng của chúng.
- [Kiểu tổng quát (Generics)](./generics.md) — tham số kiểu.
- [Tham chiếu văn phạm — Kiểu dữ liệu](../reference/grammar-ebnf.md#2-7-types) — quy tắc sinh `record_type` chính thức, vốn là nguồn chuẩn ở đây.
