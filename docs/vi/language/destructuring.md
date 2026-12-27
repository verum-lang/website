---
sidebar_position: 31
title: Giải cấu trúc
description: "Giải cấu trúc bộ, mảng, bản ghi và cấu trúc lồng nhau trong let, phép gán và tham số."
locale: "vi"
canonicalId: "language/destructuring"
canonicalSha256: "d91ddff7a08cd72e"
slug: "/vi/docs/language/destructuring"
---

# Giải cấu trúc {#destructuring}

Verum cho phép dùng mẫu (pattern) ở vế trái của gắn kết `let`,
phép gán, phép gán kết hợp và tham số hàm. Trang này
là tài liệu tham khảo đầy đủ về văn phạm và ngữ nghĩa; để xem bản thân các dạng
mẫu, hãy xem [Mẫu](/vi/docs/language/patterns).

Tính chất chung: bất kỳ nơi nào một tên gắn kết hợp lệ, một mẫu có cấu trúc
cũng hợp lệ.

## Bắt đầu nhanh {#quick-start}

Giải cấu trúc bộ, mảng kích thước cố định với `..`, biến thể `let ... else`, và
bản ghi định danh trong cùng một chương trình độc lập:

```verum
type Coord2D is { x: Int, y: Int };

fn manhattan(pt: Coord2D) -> Int {
    let Coord2D { x, y } = pt;
    let ax = if x < 0 { -x } else { x };
    let ay = if y < 0 { -y } else { y };
    ax + ay
}

fn main() {
    let (a, b) = (10, 32);
    assert_eq(a + b, 42);

    let [first, second, ..] = [100, 200, 300, 400];
    assert_eq(first + second, 300);

    let Maybe.Some(port) = Maybe.Some(8080) else { panic("missing") };
    assert_eq(port, 8080);

    assert_eq(manhattan(Coord2D { x: -3, y: 4 }), 7);
    print(f"destructuring ok: manhattan={manhattan(Coord2D { x: -3, y: 4 })}");
}
```

## Giải cấu trúc với `let` {#destructuring-let}

### Bộ {#tuples}

```verum
let (a, b) = (1, 2);
let (x, y, z) = get_xyz();

// Bỏ qua các thành phần:
let (first, _, _, fourth) = four_tuple();

// Bộ một phần tử yêu cầu dấu phẩy ở cuối:
let (a,) = (5,);
```

Giải cấu trúc một bộ có tên thuộc kiểu affine hoặc tuyến tính được sở hữu (bao gồm tham số
hàm, mẫu bán phần như `let (key, _) = entry;`, và bí danh kiểu
trong suốt) sẽ chuyển giao trực tiếp quyền sở hữu của từng thành phần được gắn kết mà không
sao chép, đồng thời thu hồi các thành phần bị bỏ qua khi thoát khỏi phạm vi trên cả Tầng 0
lẫn Tầng 1 AOT:

```verum
fn take_first(entry: (Handle, Handle)) -> Handle {
    let (first, _) = entry;    // di chuyển `first`; thu hồi phần tử thứ hai bị bỏ qua
    first
}
```

Các bộ không giới hạn vẫn tiếp tục sao chép bình thường; mọi nỗ lực di chuyển một phần tử affine hoặc
tuyến tính ra ngoài thông qua tham chiếu mượn đã giải tham chiếu đều bị từ chối.

### Mảng và lát cắt {#arrays-and-slices}

```verum
let [head, ..tail] = list;                  // head : T, tail : &[T]
let [first, second, ..] = list;             // bỏ qua phần còn lại
let [.., last] = list;                      // chỉ lấy phần tử cuối
let [a, b, .., y, z] = list;                // tiền tố và hậu tố

// Kích thước chính xác — chú thích kiểu nêu rõ độ dài:
let [x, y, z]: [Int; 3] = fixed_three();
```

:::note{title="Kiểm tra độ dài và khởi tạo"}
**Độ dài được kiểm tra.** Một mẫu có độ dài không khớp với
`[T; N]` sẽ gây ra lỗi `error<E400>: this pattern binds 2 element(s), but the type is [_; 3]`.

Chú thích mảng kích thước cố định bảo toàn biểu thức khởi tạo, bao gồm các giá trị
trả về bởi lời gọi hàm.

Một mẫu lát cắt là **cận dưới**, vì vậy chỉ trường hợp vượt quá độ dài mới là lỗi:
`[first, ..]`, `[.., last]` và `[a, .., z]` đối với `[Int; 3]` đều
hợp lệ, trong khi `[a, b, c, d, ..]` bị báo lỗi `error<E400>: this pattern binds at least 4 element(s), but the type is [_; 3]`.
:::

`..` có thể xuất hiện **một lần** trong mỗi mẫu. `..tail` gắn kết phần lát cắt
còn lại; một dấu `..` trần dùng để loại bỏ.

### Bản ghi {#records}

```verum
type Point is { x: Float, y: Float, z: Float };

let Point { x, y, z } = origin();            // gắn kết các trường cùng tên
let Point { x, y, .. } = origin();           // lấy hai trường, bỏ z
let Point { x: px, y: py, .. } = origin();   // đổi tên khi gắn kết
```

Giải cấu trúc bản ghi yêu cầu đường dẫn tới kiểu:

```verum
let Circle { center: Point { x, y, .. }, radius } = disc();
```

### Biến thể {#variants}

Giải cấu trúc biến thể kết hợp dạng bản ghi và dạng bộ. Vì một kiểu tổng nhiều biến thể có tính **khả bác (refutable)**, lệnh `let` trần sẽ bị từ chối — hãy dùng `let ... else`, `if let`, hoặc `match`:

```verum
type Event is
    | Click(pos: Point)
    | Keypress { code: Int, modifiers: Modifiers }
    | Tick;

let Event.Click(pos) = ev else { return; };  // biến thể bộ khả bác

match ev {
    Event.Click(pos)                   => handle_click(pos),
    Event.Keypress { code, modifiers } => handle_key(code, modifiers),
    Event.Tick                         => handle_tick(),
}
```

Lệnh `let` trần chỉ hợp lệ đối với một kiểu đơn biến thể bất khả bác.

## Phép gán giải cấu trúc {#destructuring-assignment}

Các gắn kết sẵn có ở vế trái có thể được **gán lại** với cùng các mẫu
đó:

```verum
let mut a = 1;
let mut b = 2;

(a, b) = (b, a);                             // hoán đổi song song

let mut xs = [0, 0, 0, 0];
[xs[0], xs[1]] = [42, 43];                   // gán theo vị trí mảng
```

Phép gán giải cấu trúc bản ghi gán lại các biến khả biến có sẵn được nêu tên trong mẫu:

```verum
let mut cfg = Config.default();
let mut timeout = cfg.timeout;
Config { timeout, .. } = load_override();    // gán lại biến cục bộ `timeout`
cfg.timeout = timeout;
```

### Phép gán kết hợp với giải cấu trúc {#compound-assignment-with-destructuring}

Các toán tử kết hợp được áp dụng theo từng thành phần:

```verum
let mut position = (0, 0);
(position.0, position.1) += (1, 2);          // → (1, 2)

let mut scores = [10, 20, 30];
[scores[0], scores[1], scores[2]] *= 2;      // → [20, 40, 60]
```

## `let else` {#let-else}

Khi một phép giải cấu trúc có thể thất bại — một mẫu khả bác (refutable pattern) — hãy dùng `let else`
để bắt buộc có một nhánh dự phòng phân kỳ:

```verum
let Maybe.Some(user) = registry.find(id) else {
    return Response.not_found();
};

let [first, ..rest] = items else {
    panic("items must be non-empty");
};

// Khối `else` bắt buộc phải phân kỳ (return, continue, break, panic, v.v.)
```

Sau `let else`, gắn kết nằm trong phạm vi và mang kiểu **đã được thu hẹp**:
`user: User` (không phải `Maybe<User>`).

Các giá trị kiểm tra tạm thời (temporary scrutinees) trong `let ... else` được sở hữu xuyên suốt phép khớp và
được hủy (drop) sạch sẽ nếu luồng thực thi đi vào khối `else` phân kỳ
(bao gồm cả khi giải phóng ngăn xếp lúc ngoại lệ). Khi một mẫu `let ... else` trích xuất các trường lồng nhau
được sở hữu, mang tính affine, có hàm hủy hoặc tổng quát từ một giá trị tạm thời đang kết thúc vòng đời
hoặc một giá trị kiểm tra affine/tuyến tính (như tải trọng biến thể
lưu trong một bản ghi affine), quyền sở hữu được chuyển giao một lần cho các biến cục bộ
được gắn kết mà không hủy kép các trường đã trích xuất hay kích hoạt một phép sao chép
bất hợp pháp, trong khi mọi trường anh em không khớp hoặc bị bỏ qua sẽ được hủy một lần
khi thoát khỏi phạm vi trên cả Tầng 0 lẫn Tầng 1 AOT.

## Chuỗi `if let` {#if-let-chains}

Nhiều mẫu khả bác có thể nối chuỗi với `&&` trong `if`/`while`:

```verum
if let Maybe.Some(a) = ra
   && let Maybe.Some(b) = rb
   && a + b > threshold
{
    process(a, b);
}
```

Các gắn kết tích lũy dần: `a` đã nằm trong phạm vi khi lượng giá mẫu của
`b`, và cả hai đều nằm trong phạm vi trong thân lệnh. Nhánh `else` không thấy
**bất kỳ** biến nào trong số chúng.

`while let` hoạt động theo cùng một cách:

```verum
while let Maybe.Some(line) = reader.next_line()
      && !line.starts_with("# ")
{
    process(line);
}
```

## Giải cấu trúc trong `for` {#destructuring-in-for}

Biến vòng lặp sử dụng toàn bộ văn phạm mẫu:

```verum
for (key, value) in map {
    print(f"{key}: {value}");
}

for User { id, email, .. } in users {
    notify(id, email);
}

for (i, item) in items.enumerate() {
    print(f"{i}: {item}");
}
```

## Giải cấu trúc trong tham số hàm {#destructuring-in-function-parameters}

Mẫu của một tham số có thể là bất kỳ mẫu **bất khả bác (irrefutable)** nào (bộ, bản ghi, mảng kích thước cố định):

```verum
fn manhattan((x, y): (Int, Int)) -> Int {
    x.abs() + y.abs()
}

fn area(Rect { width, height }: &Rect) -> Float {
    width * height
}

// Bị từ chối — một biến thể của kiểu tổng nhiều biến thể có tính khả bác:
// fn handle(Event.Keypress { code, .. }: &Event) { ... }
```

Mẫu trên tham số bắt buộc phải **bất khả bác** — chúng phải luôn
khớp. Một mẫu khả bác (chẳng hạn một biến thể của kiểu tổng nhiều biến thể)
ở vị trí tham số là lỗi biên dịch. Hãy dùng `match` bên trong thân hàm khi bạn
cần một hình thái khả bác.

## Phần còn lại và bỏ qua {#rest-and-ignore}

| Cấu trúc   | Trong bộ/mảng          | Trong bản ghi           |
|------------|------------------------|-------------------------|
| `_`        | bỏ qua một vị trí      | bỏ qua một trường       |
| `..`       | bỏ qua đoạn giữa       | bỏ qua phần còn lại     |
| `..name`   | gắn phần còn lại thành lát cắt | — (không hợp lệ trong bản ghi) |

```verum
let [_, _, x, ..] = items;             // bỏ qua hai phần tử đầu, gắn phần tử thứ ba
let [a, _, b, _, c] = five_slot();     // bỏ qua các vị trí chẵn
let Point { x, .. } = pt;              // bản ghi dùng .. để bỏ qua
```

## Mẫu lồng nhau {#nested-patterns}

Mẫu có thể lồng nhau tới độ sâu tùy ý:

```verum
let Shape {
    kind: Kind.Rectangle {
        width,
        height: Height { millimetres, .. },
    },
    position: (x, y),
} = shape;
```

Giải cấu trúc, phép gán và `let else` đều hỗ trợ các dạng lồng nhau.

## Thuộc tính trên mẫu {#attributes-on-patterns}

Mẫu tham số hàm có thể mang các thuộc tính hợp lệ cho tham số như
`@unused`, `@noescape`, hoặc `@no_alias`:

```verum
@must_use
fn process(@unused x: Int, @noescape input: &Buffer) -> Out { ... }

@cold
fn disaster_path() -> (Fallback, Recovery) { ... }
```

Các thuộc tính nhắm tới hàm hoặc kiểu như `@must_use` và `@cold`
gắn vào khai báo hàm hoặc kiểu thay vì gắn vào từng tham số riêng lẻ
(`W0401`) hoặc gắn kết `let` (câu lệnh `let` không chấp nhận thuộc tính
nằm giữa `let` và mẫu).

## Văn phạm {#grammar}

```ebnf
destructuring_target = '(' , expression_list , ')'           (* tuple *)
                     | '[' , expression_list , ']'           (* array *)
                     | path , '{' , field_expr_list , '}'    (* record *)
                     | '(' , destructuring_target , ')' ;

destructuring_assign = destructuring_target , assign_op , assignment_expr ;
let_stmt        = 'let' , pattern , [ ':' , type_expr ] , [ '=' , expression ] , ';' ;
let_else_stmt   = 'let' , pattern , [ ':' , type_expr ] , '=' , expression , 'else' , block_expr ;
```

## Xem thêm {#see-also}

- **[Mẫu](/vi/docs/language/patterns)** — văn phạm mẫu và các nhánh `match`.
- **[Mẫu chủ động](/vi/docs/language/active-patterns)** — bộ khớp mẫu do người dùng
  định nghĩa.
- **[Cú pháp](/vi/docs/language/syntax)** — biểu thức và câu lệnh.
