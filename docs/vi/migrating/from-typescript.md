---
sidebar_position: 2
title: "Từ TypeScript"
description: "Dành cho lập trình viên web — ánh xạ tổng quan các khái niệm TS sang Verum."
locale: "vi"
canonicalId: "migrating/from-typescript"
canonicalSha256: "d6c2d05b10002493"
slug: "/vi/docs/migrating/from-typescript"
---

# Chuyển đổi từ TypeScript {#migrating-from-typescript}

Verum chia sẻ cùng bản năng ưu tiên kiểu tĩnh của TypeScript, nhưng tiến
xa hơn: các kiểu được kiểm tra bởi trình giải SMT, không chỉ là một hệ thống kiểu
cấu trúc, và chúng không để lại gì khi chạy — chúng bị xóa hoàn toàn
sau bước kiểm chứng.

:::tip{title="5 lỗi trình biên dịch đầu tiên lập trình viên TypeScript hay gặp"}
1. **Tham số mượn `&Text` (`E400`):** `"hello"` là kiểu `Text` sở hữu; hãy truyền `&"hello"` khi chữ ký hàm kỳ vọng `&Text`.
2. **Không có `null` hay `undefined`:** giá trị tùy chọn dùng `Maybe.Some(v)` / `Maybe.None`, và các lời gọi có thể lỗi trả về `Result.Ok(v)` / `Result.Err(e)` kèm `?`.
3. **Tên định danh ngắn bị đặt trước (`E071`):** các từ như `view`, `checked`, `is` và `match` không thể gắn làm tên biến.
4. **Import tường minh cho trợ giúp OS / env:** `List`, `Map`, `Set`, `Text`, `Maybe` và `Result` có sẵn trong prelude, trong khi đối số CLI nằm trong `mount core.base.env;`.
5. **Chạy kiểm chứng SMT:** `verum check` chỉ kiểm tra kiểu; hãy chạy `verum verify` để chứng minh các kiểu tinh chỉnh và hợp đồng.
:::

## Bắt đầu nhanh {#quick-start}

Chạy ví dụ này để thấy các kiểu tổng định danh (nominal sum types) và `Maybe<T>` của Verum thay thế cho discriminated union và `T | null | undefined` trong TypeScript:

```verum
/// Nominal discriminated unions (`type ... is A | B`) and `Maybe<T>` replacing `T | null | undefined`.
type AuthState is Anonymous | SignedIn { user: Text, role: Text };

fn describe_session(state: &AuthState) -> Text {
    match state {
        AuthState.Anonymous => "guest",
        AuthState.SignedIn { user, role } => f"{user} ({role})",
    }
}

fn lookup_header(headers: &Map<Text, Text>, key: &Text) -> Maybe<Text> {
    match headers.get(key) {
        Maybe.Some(v) => Maybe.Some(v.clone()),
        Maybe.None => Maybe.None,
    }
}

fn main() {
    let s = AuthState.SignedIn { user: "ada", role: "admin" };
    let mut headers: Map<Text, Text> = Map.new();
    headers.insert("x-env", "prod");
    let key = "x-env";
    assert_eq(describe_session(&s), "ada (admin)");
    assert_eq(lookup_header(&headers, &key), Maybe.Some("prod"));
    print(f"session={describe_session(&s)}");
}
```

## Tra cứu nhanh {#quick-reference}

| TypeScript | Verum |
|---|---|
| `interface Foo { x: number }` | `type Foo is { x: Int };` |
| `type Foo = { x: number }` | `type Foo is { x: Int };` (cùng dạng cú pháp) |
| `type Status = "ok" \| "error"` | `type Status is Ok \| Error;` — kiểu tổng thực thụ |
| `class Foo { constructor(x) {} greet() {} }` | `type Foo is { x: Int }; implement Foo { fn new(x: Int) -> Foo; fn greet(&self); }` |
| `interface Greeter { greet(): void }` | `type Greeter is protocol { fn greet(&self); };` |
| `class Impl implements Greeter` | `implement Greeter for Impl` |
| `array.map(f)`, `array.filter(p)` | `xs.iter().map(f).collect()`, `xs.iter().filter(p).collect()` |
| `async function / await` | `async fn` / `.await` (tương tự) |
| `Promise<T>` | `Future<Output=T>` |
| `Promise.all(p)` | `join_all(futures).await` |
| `Promise.race(p)` | `race(f1, f2).await` |
| `Map<K, V>` | `Map<K, V>` (tương tự) |
| `Set<T>` | `Set<T>` (tương tự) |
| `Array<T>`, `T[]` | `List<T>`, `[T; N]` cho mảng kích thước cố định |
| `string`, `number`, `boolean` | `Text`, `Int` / `Float`, `Bool` |
| `null`, `undefined` | không có `null`; dùng `Maybe<T>` |
| `T \| null`, `T \| undefined` | `Maybe<T>` |
| `any` | `unknown` — kiểu đỉnh (top type), phải thu hẹp kiểu trước khi dùng |
| `unknown` | `unknown` (cùng mục đích) |
| `never` | `!` — kiểu never |
| `keyof T`, `T[K]` | phản xạ tại thời điểm biên dịch qua `core.meta.contexts.TypeInfo` trong `meta fn` |
| `as const` | `const NAME: T = ...;` tại vị trí gắn kết |
| `readonly` | `&T` — tham chiếu mặc định là bất biến; dùng `&mut T` để thay đổi |
| `throw new Error("msg")` | `throw Error.new("msg")` (trong một hàm khai báo `throws`) |
| `try / catch / finally` | `try { } recover { } finally { }` |
| `import { foo } from "bar"` | `mount bar.foo` (hoặc `mount bar.{foo, baz}`) |
| `export default` | `public fn / type / const` |
| `JSON.parse(s)` | `json.parse(&s) -> Result<JsonValue, JsonError>` (hoặc `parse_json(s) -> Result<Data, DataError>` với `Text` sở hữu) |
| `JSON.stringify(v)` | `json.stringify(&v)` (hoặc `json.stringify_pretty(&v)` / `data.to_json()`) |
| template literal `` `hi ${x}` `` | `f"hi {x}"` (literal định dạng) |

---

## Kiểu không chỉ là tài liệu {#types-aren-t-just-documentation}

Trong TypeScript, `x: number` là một gợi ý được trình biên dịch kiểm tra dựa trên
cách sử dụng. Trong Verum, `x: Int { self > 0 }` là một **mệnh đề** mà trình giải SMT
chứng minh luôn đúng tại mọi điểm gọi. Chi phí khi chạy là
như nhau (bằng không — mọi thứ đều bị xóa), nhưng các đảm bảo lại mạnh hơn nhiều.

Ví dụ:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, x);                            // lỗi: không thể chứng minh x != 0
    if x != 0 {
        divide(10, x);                        // Hợp lệ; phân tích luồng thu hẹp kiểu của x
    }
}
```

---

## Không có `null` / `undefined` {#no-null-undefined}

Dùng `Maybe<T>`:

```verum
type User is { id: UserId, name: Text, email: Maybe<Text> };

match user.email {
    Maybe.Some(e) => send_to(&e),
    Maybe.None    => skip(),
}
```

Nối chuỗi tùy chọn `?.` hoạt động theo cách tương tự:

```verum
let city = user.address?.city?.name;           // Maybe<Text>
let city_or_default = city.unwrap_or_default();
```

---

## Union phân biệt ↔ kiểu tổng {#discriminated-unions-sum-types}

TypeScript:

```ts
type Shape =
  | { kind: "circle"; radius: number }
  | { kind: "square"; side: number };
```

Verum:

```verum
type Shape is
    | Circle { radius: Float }
    | Square { side:   Float };

match shape {
    Shape.Circle { radius } => 3.14 * radius * radius,
    Shape.Square { side }   => side * side,
}
```

Các biến thể Verum luôn có thể khớp mẫu đầy đủ (không cần
kiểm tra chuỗi `.kind`) và trình biên dịch sẽ từ chối
các phép khớp không đầy đủ.

---

## Lớp (Class) ↔ type + implement {#classes-type-implement}

Không có khái niệm lớp (class). Hãy dùng kiểu bản ghi + khối `implement`:

```verum
type Counter is { value: Int };

implement Counter {
    fn new() -> Counter { Counter { value: 0 } }
    fn inc(&mut self) { self.value += 1; }
    fn get(&self) -> Int { self.value }
}
```

`self` là tường minh (`&self`, `&mut self`, `self`) — không có `this` ẩn.

---

## Interface ↔ giao thức {#interfaces-protocols}

```verum
type Serializable is protocol {
    fn serialize(&self) -> Text;
};

implement Serializable for User {
    fn serialize(&self) -> Text {
        f"""{{"id": {self.id}, "name": "{self.name}"}}"""
    }
}
```

Các giao thức có thể kế thừa các giao thức khác — `extends Base1 + Base2`.

---

## Generic và kiểu tiện ích {#generics-utility-types}

- `<T>` — hoạt động theo cách tương tự.
- Ràng buộc: `<T extends Serializable>` → `<T: Serializable>`.
- `<T extends Serializable & Clone>` → `<T: Serializable + Clone>`.
- **Ràng buộc phủ định**: `<T: Send + !Sync>` — không có tương đương trong TS.
- **Bậc cao (Higher-kinded)**: `<F<_>: Functor>` — TS có thể phần nào làm điều này với
  kiểu điều kiện; Verum hỗ trợ trực tiếp.
- `keyof`, `typeof`, mapped type → dùng phản xạ tại thời điểm biên dịch thông qua
  `core.meta.contexts.TypeInfo` (`TypeInfo.fields_of<T>()`,
  `TypeInfo.name_of<T>()`, v.v.) bên trong một `meta fn`. (Các cú pháp
  rút gọn ở vị trí biểu thức `@type_fields` và `@type_name` hiện chưa
  được triển khai và bị từ chối tại thời điểm biên dịch.)

---

## Bất đồng bộ (Async) {#async}

Gần như giống hệt:

- `async function` → `async fn`.
- `await` → `.await` (hậu tố).
- `Promise<T>` → `Future<Output = T>`.
- `Promise.all([p1, p2])` → `join_all([p1, p2]).await` hoặc
  `join(p1, p2).await` (trả về một tuple).
- `Promise.race([p1, p2])` → `race(p1, p2).await`.

**Mới**: đồng thời có cấu trúc qua `nursery { ... }` — không còn
cảnh báo «unhandled rejection» vì phạm vi `nursery` đảm bảo
mọi tác vụ con đều được await hoặc hủy bỏ.

---

## Mô-đun {#modules}

TypeScript ESM:

```ts example
import { foo, bar } from "./util";
export default class Foo { }
export const bar = 42;
```

Verum:

```verum
mount self.util.{foo, bar};

public type Foo is { ... };
public const BAR: Int = 42;
```

Không có export mặc định — chỉ có export đặt tên. `self` trỏ đến mô-đun hiện tại;
`super` trỏ đến mô-đun cha; `cog` trỏ đến gốc cog hiện tại.

---

## Xử lý lỗi {#error-handling}

Không dùng ngoại lệ làm cơ chế xử lý lỗi chính:

```ts
// TypeScript
try {
    const x = JSON.parse(input);
    return process(x);
} catch (e) {
    return handleError(e);
}
```

```verum
// Verum: Result + `?`
fn load(input: &Text) -> Result<Output, JsonError> {
    let x = json.parse(input)?;
    process(x)
}

// Hoặc dùng try/recover khi kết hợp với `throws`:
fn load_or_default(input: &Text) -> Output {
    try { load(input)? }
    recover { _ => Output.default() }
}
```

---

## Công cụ {#tooling}

| TypeScript | Verum |
|---|---|
| `npm init` / `npm create` | `verum new` |
| `npm install` | `verum deps add <dep>` |
| `tsc --watch` | `verum watch` |
| `tsc` / `tsc --noEmit` | `verum build` / `verum check` |
| `jest` / `vitest` | `verum test` (bộ cờ kiểu libtest) |
| `fast-check` | `@property` (tích hợp sẵn — kiểu tinh chỉnh cấp dữ liệu cho bộ sinh) |
| `jest --coverage` | `verum test --coverage` (chèn bộ đếm hàm; xuất ra đĩa chưa được triển khai) |
| `jest-junit` | `verum test --format junit` (tích hợp sẵn) |
| `eslint` | `verum lint` |
| `prettier` | `verum fmt` |
| `tsconfig.json` | `Verum.toml` (cũng chấp nhận `verum.toml`) |
| `package.json` | `Verum.toml` (cùng một tệp) |

---

## Kiểm thử {#testing}

Các bài kiểm thử nằm trong `tests/`, không bao giờ nằm cạnh mã nguồn. Trình chạy
duyệt thư mục, điều phối theo thuộc tính (`@test`, `@property`,
`@test_case`), và báo cáo từng mục như một bài kiểm thử rời rạc:

```typescript
// jest
import { add } from './math';
import fc from 'fast-check';

test('add is commutative', () => {
    fc.assert(fc.property(fc.integer(), fc.integer(), (a, b) =>
        add(a, b) === add(b, a)
    ));
});

test.each([
    [0, 0, 0],
    [1, 2, 3],
])('%i + %i = %i', (a, b, expected) => {
    expect(add(a, b)).toBe(expected);
});
```

```verum
// Verum
@property
fn add_is_commutative(a: Int, b: Int) {
    assert_eq(add(a, b), add(b, a));
}

@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
fn add_table(a: Int, b: Int, expected: Int) {
    assert_eq(add(a, b), expected);
}
```

Các ánh xạ đáng chú ý:

- **Các khối `describe`** → tách thành các tệp `tests/*.vr` riêng biệt.
- **`expect(...).toBe(...)`** → `assert_eq(left, right)`.
- **`expect(...).toBeCloseTo(x, digits)`** → `assert_approx_eq(a, b, tol)`.
- **`expect(fn).toThrow()`** → `catch_unwind(|| f())` và khẳng định `Result` là `Result.Err`. (`assert_panics` đọc có vẻ sát nghĩa hơn nhưng hiện chưa hoạt động — xem hướng dẫn kiểm thử.)
- **`test.each(...)`** → `@test_case(...)` (mỗi dòng một thuộc tính).
- **`fc.assert(fc.property(...))`** → `@property` trên một hàm `fn` có định kiểu.
- **`it.skip` / `xit`** → `@ignore(reason = "…")`.
- **`it.only`** → `verum test --filter <name> --exact`.

Đầu ra cho CI: `verum test --format junit > results.xml` là giải pháp thay thế trực tiếp
cho `jest-junit`. SARIF được tích hợp sẵn cho GitHub Code Scanning.

Tham chiếu đầy đủ: **[Công cụ → Kiểm thử](/vi/docs/tooling/testing)**.
Hướng dẫn thực hành: **[Hướng dẫn → Thực hành kiểm thử](/vi/docs/tutorials/testing-walkthrough)**.

---

## Những bỡ ngỡ thường gặp ban đầu {#common-first-pain-points}

1. **«Tại sao phải biên dịch làm gì?»** — Verum biên dịch ra tệp nhị phân gốc để đạt
   hiệu năng có thể dự đoán và cho phép các đảm bảo tĩnh mạnh mẽ.
2. **«`any` đâu rồi?»** — `unknown` là kiểu đỉnh; các giá trị phải được
   thu hẹp qua `match` hoặc `is` trước khi dùng. Việc không có `any` là
   có chủ đích — nó sẽ phá vỡ hệ thống kiểu.
3. **«Định kiểu cấu trúc (structural typing) đâu?»** — Verum dùng định kiểu danh định (nominal typing) để đảm bảo
   an toàn. Hai kiểu bản ghi giống hệt nhau về cấu trúc vẫn là hai kiểu khác nhau.
   Hãy viết một khối `implement From<A> for B { fn from(value: A) -> B { ... } }`
   tường minh để chuyển đổi rõ ràng (cũng tự động cung cấp `Into<B>` thông qua
   triển khai bao phủ chuẩn).
4. **«Nối chuỗi phương thức trên chuỗi ký tự ở đâu?»** — `s.trim().to_uppercase().replace(&"A", &"B")`.
   Cùng cấu trúc; một số phương thức nhận `&Text` ở nơi TS nhận chuỗi thường.
5. **«Tại sao là `List<T>` chứ không phải `T[]`?»** — `[T; N]` là mảng kích thước cố định;
   `List<T>` là mảng động. Sự phân biệt rạch ròi («mảng so với tuple»)
   rõ nét hơn nhiều so với trong TS.

---

## Xem thêm {#see-also}

- **[Dạo quanh ngôn ngữ](/vi/docs/getting-started/tour)** — 10 phút.
- **[Triết lý → trung thực ngữ nghĩa](/vi/docs/foundations/semantic-honesty)**
  — tại sao là `List` và `Text`, chứ không phải `Vec` và `String`.
- **[Kiểu tinh chỉnh](/vi/docs/language/refinement-types)** — tính năng mà
  TS luôn thầm ao ước.
