---
sidebar_position: 31
title: 解构
description: 在 let、赋值与函数参数中进行元组、数组、记录及嵌套解构。
locale: "zh"
canonicalId: "language/destructuring"
canonicalSha256: "d91ddff7a08cd72e"
slug: "/zh/docs/language/destructuring"
---

# 解构 {#destructuring}

Verum 允许在 `let` 绑定、赋值、复合赋值以及函数参数的左侧使用模式。本页提供完整的语法和语义参考；关于模式本身的各类形式，请参阅[模式](/zh/docs/language/patterns)。

它们的共同性质是：凡是可以书写绑定名称的地方，都可以书写结构化模式。

## 快速开始 {#quick-start}

在一个独立程序中解构元组、带 `..` 的定长数组、`let ... else` 变体以及具名记录：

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

## 解构 `let` {#destructuring-let}

### 元组 {#tuples}

```verum
let (a, b) = (1, 2);
let (x, y, z) = get_xyz();

// 忽略部分分量：
let (first, _, _, fourth) = four_tuple();

// 单元素元组需要尾部逗号：
let (a,) = (5,);
```

对具名的自有仿射或线性元组进行解构（包括函数参数、`let (key, _) = entry;` 等部分模式以及透明类型别名）会直接转移每个绑定分量的所有权而不进行克隆，并在作用域退出时回收被跳过的分量；该行为在 Tier 0 与 Tier 1 AOT 下均生效：

```verum
fn take_first(entry: (Handle, Handle)) -> Handle {
    let (first, _) = entry;    // 移动 `first`；回收被跳过的第二个元素
    first
}
```

无约束元组仍按常规方式复制；试图通过解引用借用移出仿射或线性元素会被拒绝。

### 数组与切片 {#arrays-and-slices}

```verum
let [head, ..tail] = list;                  // head : T, tail : &[T]
let [first, second, ..] = list;             // 丢弃其余部分
let [.., last] = list;                      // 仅取最后一个元素
let [a, b, .., y, z] = list;                // 前缀与后缀

// 精确大小——类型注解指定长度：
let [x, y, z]: [Int; 3] = fixed_three();
```

:::note{title="长度检查与初始化"}
**长度会受检查。** 若模式长度与 `[T; N]` 不一致，编译器会报错 `error<E400>: this pattern binds 2 element(s), but the type is [_; 3]`。

固定大小数组的类型注解会保留初始化表达式，包括函数调用返回的值。

切片模式表示一个**下界**，因此只有元素过多时才会报错：针对 `[Int; 3]` 使用 `[first, ..]`、`[.., last]` 和 `[a, .., z]` 均可正常工作，而 `[a, b, c, d, ..]` 则会报错 `error<E400>: this pattern binds at least 4 element(s), but the type is [_; 3]`。
:::

`..` 在每个模式中最多出现**一次**。`..tail` 将剩余部分绑定为切片；单独的 `..` 则直接丢弃。

### 记录 {#records}

```verum
type Point is { x: Float, y: Float, z: Float };

let Point { x, y, z } = origin();            // 绑定同名字段
let Point { x, y, .. } = origin();           // 取前两个，丢弃 z
let Point { x: px, y: py, .. } = origin();   // 绑定时重命名
```

记录解构需要写出指向该类型的路径：

```verum
let Circle { center: Point { x, y, .. }, radius } = disc();
```

### 变体 {#variants}

变体解构结合了记录形式与元组形式。由于多变体和类型是**可反驳的（refutable）**，裸 `let` 会被拒绝——请使用 `let ... else`、`if let` 或 `match`：

```verum
type Event is
    | Click(pos: Point)
    | Keypress { code: Int, modifiers: Modifiers }
    | Tick;

let Event.Click(pos) = ev else { return; };  // 可反驳元组变体

match ev {
    Event.Click(pos)                   => handle_click(pos),
    Event.Keypress { code, modifiers } => handle_key(code, modifiers),
    Event.Tick                         => handle_tick(),
}
```

仅当类型是不可反驳的单变体类型时，才允许使用裸 `let`。

## 解构赋值 {#destructuring-assignment}

左侧已有的绑定可以使用相同的模式进行**重新赋值**：

```verum
let mut a = 1;
let mut b = 2;

(a, b) = (b, a);                             // 并行交换

let mut xs = [0, 0, 0, 0];
[xs[0], xs[1]] = [42, 43];                   // 数组位置赋值
```

记录解构赋值会为模式中命名的已有可变变量重新赋值：

```verum
let mut cfg = Config.default();
let mut timeout = cfg.timeout;
Config { timeout, .. } = load_override();    // 为局部 `timeout` 重新赋值
cfg.timeout = timeout;
```

### 带解构的复合赋值 {#compound-assignment-with-destructuring}

复合赋值运算符按分量逐一应用：

```verum
let mut position = (0, 0);
(position.0, position.1) += (1, 2);          // → (1, 2)

let mut scores = [10, 20, 30];
[scores[0], scores[1], scores[2]] *= 2;      // → [20, 40, 60]
```

## `let else` {#let-else}

当解构可能失败（即可反驳模式，refutable pattern）时，使用 `let else` 强制提供一个发散（diverging）的后备分支：

```verum
let Maybe.Some(user) = registry.find(id) else {
    return Response.not_found();
};

let [first, ..rest] = items else {
    panic("items must be non-empty");
};

// `else` 块必须发散（return、continue、break、panic 等）
```

经过 `let else` 之后，绑定即进入作用域，并且类型为**收窄后**的类型：`user: User`（而不是 `Maybe<User>`）。

`let ... else` 中的临时待匹配值在整个匹配过程中保持所有权，如果执行进入发散的 `else` 块（包括栈展开期间），也会被干净地析构。当 `let ... else` 模式从即将结束生命周期的临时值或仿射／线性待匹配值（例如仿射记录中存储的变体载荷）中提取嵌套的拥有型、仿射、实现 `Drop` 或泛型字段时，所有权会一次性转移给局部绑定，既不会重复析构也不会触发非法克隆；而未匹配或被跳过的同级字段则在 Tier 0 与 Tier 1 AOT 上均于作用域退出时析构一次。

## If-let 链 {#if-let-chains}

多个可反驳模式可以在 `if`/`while` 中用 `&&` 串联：

```verum
if let Maybe.Some(a) = ra
   && let Maybe.Some(b) = rb
   && a + b > threshold
{
    process(a, b);
}
```

绑定会逐步累积：`a` 在求值 `b` 的模式时已在作用域内，二者在主分支体中均可见。`else` 分支**无法**访问其中任何绑定。

`while let` 的工作方式相同：

```verum
while let Maybe.Some(line) = reader.next_line()
      && !line.starts_with("# ")
{
    process(line);
}
```

## `for` 中的解构 {#destructuring-in-for}

循环变量支持完整的模式语法：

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

## 函数参数中的解构 {#destructuring-in-function-parameters}

函数参数的模式可以是任意**不可反驳**模式（元组、记录、定长数组）：

```verum
fn manhattan((x, y): (Int, Int)) -> Int {
    x.abs() + y.abs()
}

fn area(Rect { width, height }: &Rect) -> Float {
    width * height
}

// 被拒绝——多变体和类型的变体是可反驳的：
// fn handle(Event.Keypress { code, .. }: &Event) { ... }
```

参数上的模式必须是**不可反驳的（irrefutable）**——它们必须总是能够匹配成功。在参数位置使用可反驳模式（例如多变体和类型的变体）会导致编译错误。当需要匹配可反驳形状时，请改为在函数体内使用 `match`。

## 剩余与忽略 {#rest-and-ignore}

| 构造       | 在元组/数组中      | 在记录中           |
|------------|-------------------|-------------------|
| `_`        | 忽略单个槽位       | 忽略单个字段       |
| `..`       | 忽略中间部分       | 忽略其余字段       |
| `..name`   | 将剩余部分绑定为切片 | —（在记录中无效）  |

```verum
let [_, _, x, ..] = items;             // 忽略前两个，绑定第三个
let [a, _, b, _, c] = five_slot();     // 跳过偶数槽位
let Point { x, .. } = pt;              // 记录使用 .. 跳过其余字段
```

## 嵌套模式 {#nested-patterns}

模式可以嵌套任意深度：

```verum
let Shape {
    kind: Kind.Rectangle {
        width,
        height: Height { millimetres, .. },
    },
    position: (x, y),
} = shape;
```

解构、赋值以及 `let else` 均支持嵌套形式。

## 模式上的属性 {#attributes-on-patterns}

函数参数模式可以携带适用于参数的合法属性，例如 `@unused`、`@noescape` 或 `@no_alias`：

```verum
@must_use
fn process(@unused x: Int, @noescape input: &Buffer) -> Out { ... }

@cold
fn disaster_path() -> (Fallback, Recovery) { ... }
```

诸如 `@must_use` 和 `@cold` 这样作用于函数或类型的属性，应附加到函数或类型声明上，而不是单个参数（`W0401`）或 `let` 绑定上（`let` 语句不接受在 `let` 与模式之间放置属性）。

## 语法 {#grammar}

```ebnf
destructuring_target = '(' , expression_list , ')'           (* tuple *)
                     | '[' , expression_list , ']'           (* array *)
                     | path , '{' , field_expr_list , '}'    (* record *)
                     | '(' , destructuring_target , ')' ;

destructuring_assign = destructuring_target , assign_op , assignment_expr ;
let_stmt        = 'let' , pattern , [ ':' , type_expr ] , [ '=' , expression ] , ';' ;
let_else_stmt   = 'let' , pattern , [ ':' , type_expr ] , '=' , expression , 'else' , block_expr ;
```

## 延伸阅读 {#see-also}

- **[模式](/zh/docs/language/patterns)** —— 模式语法与 `match` 分支。
- **[主动模式](/zh/docs/language/active-patterns)** —— 用户自定义的模式匹配器。
- **[基础语法](/zh/docs/language/syntax)** —— 表达式与语句。