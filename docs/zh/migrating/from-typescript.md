---
sidebar_position: 2
title: 从 TypeScript 迁移
description: 面向 Web 开发者 —— TS 概念到 Verum 的高层映射指南。
locale: "zh"
canonicalId: "migrating/from-typescript"
canonicalSha256: "d6c2d05b10002493"
slug: "/zh/docs/migrating/from-typescript"
---

# 从 TypeScript 迁移 {#migrating-from-typescript}

Verum 与 TypeScript 一样崇尚借助静态类型来保障工程质量，但走得更远：类型不仅由结构化类型系统检查，更由 SMT 求解器验证；并且这些约束在运行时不留任何残留 —— 验证完成后即被完全擦除。

:::tip{title="TypeScript 开发者最常遇到的前 5 个编译器错误"}
1. **借用型 `&Text` 参数（`E400`）：** `"hello"` 是拥有所有权的 `Text`；当函数签名期望 `&Text` 时，请传入 `&"hello"`。
2. **没有 `null` 或 `undefined`：** 可选值请使用 `Maybe.Some(v)` / `Maybe.None`，可能失败的调用请返回 `Result.Ok(v)` / `Result.Err(e)` 并配合 `?` 使用。
3. **保留短标识符（`E071`）：** `view`、`checked`、`is`、`match` 等词在变量位置不可绑定。
4. **OS / 环境辅助函数需显式导入：** `List`、`Map`、`Set`、`Text`、`Maybe` 与 `Result` 位于 prelude 中，而 CLI 参数位于 `mount core.base.env;`。
5. **运行 SMT 验证：** `verum check` 仅做类型检查；请运行 `verum verify` 证明精化类型与契约。
:::

## 快速开始 {#quick-start}

运行以下示例，了解 Verum 如何用名义和类型与 `Maybe<T>` 取代 TypeScript 的可辨识联合类型及 `T | null | undefined`：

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

## 速查表 {#quick-reference}

| TypeScript | Verum |
|---|---|
| `interface Foo { x: number }` | `type Foo is { x: Int };` |
| `type Foo = { x: number }` | `type Foo is { x: Int };`（相同语法形式） |
| `type Status = "ok" \| "error"` | `type Status is Ok \| Error;` —— 原生和类型 |
| `class Foo { constructor(x) {} greet() {} }` | `type Foo is { x: Int }; implement Foo { fn new(x: Int) -> Foo; fn greet(&self); }` |
| `interface Greeter { greet(): void }` | `type Greeter is protocol { fn greet(&self); };` |
| `class Impl implements Greeter` | `implement Greeter for Impl` |
| `array.map(f)`, `array.filter(p)` | `xs.iter().map(f).collect()`, `xs.iter().filter(p).collect()` |
| `async function / await` | `async fn` / `.await`（相同） |
| `Promise<T>` | `Future<Output=T>` |
| `Promise.all(p)` | `join_all(futures).await` |
| `Promise.race(p)` | `race(f1, f2).await` |
| `Map<K, V>` | `Map<K, V>`（相同） |
| `Set<T>` | `Set<T>`（相同） |
| `Array<T>`, `T[]` | `List<T>`，定长数组使用 `[T; N]` |
| `string`, `number`, `boolean` | `Text`, `Int` / `Float`, `Bool` |
| `null`, `undefined` | 没有 `null`；请使用 `Maybe<T>` |
| `T \| null`, `T \| undefined` | `Maybe<T>` |
| `any` | `unknown` —— 顶层类型，必须收窄后才能使用 |
| `unknown` | `unknown`（相同意图） |
| `never` | `!` —— never 类型 |
| `keyof T`, `T[K]` | 在 `meta fn` 中通过 `core.meta.contexts.TypeInfo` 实现编译期反射 |
| `as const` | 在绑定位置使用 `const NAME: T = ...;` |
| `readonly` | `&T` —— 引用默认不可变；可变引用使用 `&mut T` |
| `throw new Error("msg")` | `throw Error.new("msg")`（在声明了 `throws` 的函数内） |
| `try / catch / finally` | `try { } recover { } finally { }` |
| `import { foo } from "bar"` | `mount bar.foo`（或 `mount bar.{foo, baz}`） |
| `export default` | `public fn / type / const` |
| `JSON.parse(s)` | `json.parse(&s) -> Result<JsonValue, JsonError>`（或使用带所有权 `Text` 的 `parse_json(s) -> Result<Data, DataError>`） |
| `JSON.stringify(v)` | `json.stringify(&v)`（或 `json.stringify_pretty(&v)` / `data.to_json()`） |
| 模板字面量 `` `hi ${x}` `` | `f"hi {x}"`（格式化字面量） |

---

## 类型不仅仅是文档 {#types-aren-t-just-documentation}

在 TypeScript 中，`x: number` 是编译器用来对照用法进行检查的提示。在 Verum 中，`x: Int { self > 0 }` 是一个**命题**，SMT 求解器会在每一处调用点证明其成立。运行时代价完全相同（零开销 —— 验证后全部擦除），但提供的保证要强得多。

示例：

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, x);                            // 错误：无法证明 x != 0
    if x != 0 {
        divide(10, x);                        // 通过；控制流分析已收窄 x
    }
}
```

---

## 没有 `null` / `undefined` {#no-null-undefined}

请使用 `Maybe<T>`：

```verum
type User is { id: UserId, name: Text, email: Maybe<Text> };

match user.email {
    Maybe.Some(e) => send_to(&e),
    Maybe.None    => skip(),
}
```

可选链 `?.` 的工作方式相同：

```verum
let city = user.address?.city?.name;           // Maybe<Text>
let city_or_default = city.unwrap_or_default();
```

---

## 可辨识联合 ↔ 和类型 {#discriminated-unions-sum-types}

TypeScript：

```ts
type Shape =
  | { kind: "circle"; radius: number }
  | { kind: "square"; side: number };
```

Verum：

```verum
type Shape is
    | Circle { radius: Float }
    | Square { side:   Float };

match shape {
    Shape.Circle { radius } => 3.14 * radius * radius,
    Shape.Square { side }   => side * side,
}
```

Verum 的变体始终支持穷尽模式匹配（无需再检查 `.kind` 字符串），编译器会拒绝非穷尽的匹配。

---

## 类 ↔ `type` + `implement` {#classes-type-implement}

Verum 中没有类（class）。请使用记录类型 + `implement` 代码块：

```verum
type Counter is { value: Int };

implement Counter {
    fn new() -> Counter { Counter { value: 0 } }
    fn inc(&mut self) { self.value += 1; }
    fn get(&self) -> Int { self.value }
}
```

`self` 总是显式声明（`&self`、`&mut self`、`self`）—— 不存在隐式的 `this`。

---

## 接口 ↔ 协议 {#interfaces-protocols}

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

协议可以扩展其他协议 —— `extends Base1 + Base2`。

---

## 泛型与工具类型 {#generics-utility-types}

- `<T>` —— 用法相同。
- 约束：`<T extends Serializable>` → `<T: Serializable>`。
- `<T extends Serializable & Clone>` → `<T: Serializable + Clone>`。
- **否定约束**：`<T: Send + !Sync>` —— TS 中没有等价特性。
- **高阶类型**：`<F<_>: Functor>` —— TS 只能借助条件类型勉强模拟；Verum 原生支持。
- `keyof`、`typeof`、映射类型 → 在 `meta fn` 内部通过 `core.meta.contexts.TypeInfo`（`TypeInfo.fields_of<T>()`、`TypeInfo.name_of<T>()` 等）使用编译期反射。（表达式位置的 `@type_fields` 和 `@type_name` 简写形式目前尚未实现，会在编译期被拒绝。）

---

## 异步 {#async}

几乎完全一致：

- `async function` → `async fn`。
- `await` → `.await`（后缀形式）。
- `Promise<T>` → `Future<Output = T>`。
- `Promise.all([p1, p2])` → `join_all([p1, p2]).await` 或 `join(p1, p2).await`（返回元组）。
- `Promise.race([p1, p2])` → `race(p1, p2).await`。

**新特性**：通过 `nursery { ... }` 实现结构化并发 —— 不会再出现“unhandled rejection”警告，因为 `nursery` 作用域保证每个子任务都会被等待完成或取消。

---

## 模块 {#modules}

TypeScript ESM：

```ts example
import { foo, bar } from "./util";
export default class Foo { }
export const bar = 42;
```

Verum：

```verum
mount self.util.{foo, bar};

public type Foo is { ... };
public const BAR: Int = 42;
```

不支持默认导出 —— 仅支持具名导出。`self` 表示当前模块；`super` 表示父模块；`cog` 表示当前 cog 根模块。

---

## 错误处理 {#error-handling}

不将异常作为主要错误处理机制：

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
// Verum：Result + `?`
fn load(input: &Text) -> Result<Output, JsonError> {
    let x = json.parse(input)?;
    process(x)
}

// 或者在与 `throws` 混用时采用 try/recover：
fn load_or_default(input: &Text) -> Output {
    try { load(input)? }
    recover { _ => Output.default() }
}
```

---

## 工具链 {#tooling}

| TypeScript | Verum |
|---|---|
| `npm init` / `npm create` | `verum new` |
| `npm install` | `verum deps add <dep>` |
| `tsc --watch` | `verum watch` |
| `tsc` / `tsc --noEmit` | `verum build` / `verum check` |
| `jest` / `vitest` | `verum test`（libtest 风格的标志集） |
| `fast-check` | `@property`（内置 —— 精化类型直接驱动生成器） |
| `jest --coverage` | `verum test --coverage`（对函数计数器进行插桩；磁盘导出尚未实现） |
| `jest-junit` | `verum test --format junit`（内置） |
| `eslint` | `verum lint` |
| `prettier` | `verum fmt` |
| `tsconfig.json` | `Verum.toml`（也接受 `verum.toml`） |
| `package.json` | `Verum.toml`（同一文件） |

---

## 测试 {#testing}

测试存放在 `tests/` 目录下，从不与源码并列。测试运行器会遍历该目录，按属性（`@test`、`@property`、`@test_case`）调度执行，并将每条用例作为独立条目报告：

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

常见对应关系：

- **`describe` 块** → 拆分为独立的 `tests/*.vr` 文件。
- **`expect(...).toBe(...)`** → `assert_eq(left, right)`。
- **`expect(...).toBeCloseTo(x, digits)`** → `assert_approx_eq(a, b, tol)`。
- **`expect(fn).toThrow()`** → 使用 `catch_unwind(|| f())` 并断言返回的 `Result` 为 `Result.Err`。（`assert_panics` 看上去更像直接对应，但目前尚未生效 —— 请参阅测试指南。）
- **`test.each(...)`** → `@test_case(...)`（每行一个属性）。
- **`fc.assert(fc.property(...))`** → 在带类型的函数上使用 `@property`。
- **`it.skip` / `xit`** → `@ignore(reason = "…")`。
- **`it.only`** → `verum test --filter <name> --exact`。

CI 输出：`verum test --format junit > results.xml` 可直接替代 `jest-junit`。此外还内置了对 GitHub Code Scanning 的 SARIF 输出支持。

完整参考：**[工具链 → 测试](/zh/docs/tooling/testing)**。
实战演练：**[教程 → 测试实战](/zh/docs/tutorials/testing-walkthrough)**。

---

## 常见初期困惑 {#common-first-pain-points}

1. **“为什么非要编译不可？”** —— Verum 编译为原生二进制文件，以获得可预测的性能并支撑强静态保证。
2. **“`any` 去哪了？”** —— `unknown` 是顶层类型；值必须先通过 `match` 或 `is` 收窄后才能使用。故意不提供 `any` —— 它会破坏整个类型系统。
3. **“结构化类型去哪了？”** —— Verum 出于安全性采用名义类型（nominal typing）。两个结构完全相同的记录仍是不同的类型。如需显式转换，请编写显式的 `implement From<A> for B { fn from(value: A) -> B { ... } }` 代码块（同时还会通过标准 blanket 实现自动提供 `Into<B>`）。
4. **“字符串上的方法链怎么写？”** —— `s.trim().to_uppercase().replace(&"A", &"B")`。写法一致，只是在 TS 中接收普通字符串的位置，Verum 中的部分方法接收 `&Text`。
5. **“为什么是 `List<T>` 而不是 `T[]`？”** —— `[T; N]` 是定长数组；`List<T>` 是动态列表。“数组 vs. 元组”这一对概念的区分在 Verum 中比在 TS 中更加严格。

---

## 延伸阅读 {#see-also}

- **[语言概览](/zh/docs/getting-started/tour)** —— 10 分钟速览。
- **[设计哲学 → 语义诚实](/zh/docs/foundations/semantic-honesty)** —— 为什么使用 `List` 和 `Text`，而不是 `Vec` 和 `String`。
- **[精化类型](/zh/docs/language/refinement-types)** —— TypeScript 一直默默期待的能力。
