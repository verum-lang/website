---
sidebar_position: 8
title: 函数
description: "Verum 文档：函数。"
locale: "zh"
canonicalId: "language/functions"
canonicalSha256: "59f72f6eb206215e"
slug: "/zh/docs/language/functions"
---

# 函数 {#functions}

## 快速开始 {#quick-start}

在一个可运行示例中组合使用 `pure fn`、高阶函数参数（`fn(Int) -> Int`）以及 `&mut` 参数更新：

```verum
pure fn square(n: Int) -> Int {
    n * n
}

fn apply_twice(f: fn(Int) -> Int, x: Int) -> Int {
    f(f(x))
}

fn bump(counter: &mut Int, delta: Int) -> Int {
    *counter += delta;
    *counter
}

fn main() {
    assert_eq(apply_twice(square, 3), 81);
    let mut n = 10;
    assert_eq(bump(&mut n, 5), 15);
    assert_eq(n, 15);
    print(f"functions ok: {apply_twice(square, 3)}, n={n}");
}
```

## 基本结构 {#anatomy}

```verum
public async fn invoke(callback: async fn(&mut Int) -> Int,
                       counter: &mut Int) -> Int {
    callback(counter)
}
```

从外到内依次为：

- `public`——可见性；也接受简写 `pub`。
- `async`——允许异步操作；调用会及早执行（eagerly）并返回其声明的结果。
- `fn`——函数声明关键字。
- `callback: async fn(&mut Int) -> Int`——带有显式异步契约的可调用参数。
- `counter: &mut Int`——可变引用参数。
- `-> Int`——返回类型，不带隐式的 future 包装。
- `{ ... }`——函数体；其最后一个表达式提供返回值。

泛型参数、`using [...]` 上下文要求、带类型的错误边界以及前置/后置条件各自是独立的签名组成部分。上下文提供运行时依赖；计算属性描述从函数体推断出的操作特征。可调用类型标注本身并不确立纯度（purity）。参见[上下文注入](./context-system.md)、[错误处理](./error-handling.md)以及[异步与并发](./async-concurrency.md)。

## 函数修饰符 {#function-modifiers}

可见性位于函数修饰符之前（`visibility` 与 `function_modifiers` 在 `verum.ebnf` 中是两个独立的产生式）。可见性形式包括 `public`（或其简写 `pub`）、`public(cog)`、`public(super)`、`public(in path)`、`internal`（目前仅限定义模块内部）、`protected` 以及 `private`（省略时的默认值）。

`function_modifiers` 的顺序很重要：

| 修饰符 | 含义 | 蕴含语义 |
|----------|---------|---------|
| `pure` | 请求检查推断出的计算属性 | 不展开上下文子句；参见下文限制 |
| `meta` / `meta(N)` | 可在编译期第 N 阶段执行 | `pure`；仅可 `using` 元上下文（meta contexts） |
| `async` | 及早执行并返回声明的结果 | 若需独立任务请使用 `spawn`；显式 future 拥有独立的轮询契约 |
| `cofix` | 余归纳不动点（余递归，corecursive） | 必须满足能产性（productivity）检查 |
| `unsafe` | 可执行未经检查的操作 | 调用方需要 `unsafe { ... }` 块 |

修饰符与上下文要求表达的是不同的契约。特别是，`async` 并不请求纯度，而 `using [...]` 声明的是运行时依赖，而非一组计算属性。

### 签名顺序模板 {#signature-order-template}

每个 Verum 函数签名都遵循统一且规范的子句顺序（见 `grammar/verum.ebnf`）：

```verum
@verify(formal)                                 // 1. 属性（attributes）
public                                          // 2. 可见性（public | pub | public(cog) | ...）
pure async unsafe                               // 3. 修饰符（pure -> meta -> async -> cofix -> unsafe）
fn process<T: Ord>(items: &List<T>) -> Int      // 4. fn name<generics>(params) -> ReturnType
    using [Logger, Database]                    // 5. 运行时 DI 上下文
    where T: Display                            // 6. 泛型约束
    requires items.len() > 0                    // 7. 前置条件
    ensures result >= 0                         // 8. 后置条件
{
    items.len()
}
```

### 纯度与计算属性 {#purity-and-computational-properties}

`pure fn` 会检查其自身函数体以及所调用可调用对象的计算要求。其属性规则排除了 `IO`、`Async`、`Mutates`、`ReadsExternal`、`WritesExternal`、`FFI` 和 `Spawns`，同时允许 `Fallible`、`Divergent` 和 `Allocates`：纯度并不保证一定会终止或不会失败。特定资源的属性变体并非全部涵盖在此排除规则内；参见[属性要求实现](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/computational_properties.rs)。

纯函数可以更新其自身拥有的记录的字段。而通过可变引用向同一字段赋值会修改调用方的记录，因此会引入 `Mutates` 属性。通过 `DerefMut` 进行的隐式字段访问遵循同样规则。仅读取字段则保持纯度边界。

默认参数表达式和 `requires`/`ensures` 子句同样会计入被检查函数的属性边界。这些表达式中的未知操作在经过转发包装器时仍保持未知状态。

当编译器能够追踪每一条可达调用并排除挂起（suspension）时，递归函数可以满足同步回调要求。这也适用于跨不同模块的互递归函数。若存在可达的异步调用或未解析调用，该边界就会保持开放。同步递归函数依然可能无限运行下去。

调用要求来自所选可调用对象的类型。已知的函数体足迹（footprint）或声明的限制条件可以确立所需属性；缺失信息则无法确立纯度。特别是，`fn(A) -> B` 与 `async fn(A) -> B` 单独出现时均不承诺传入的是纯回调。

类型为 `pure fn(A) -> B` 的参数要求同步回调的操作必须满足纯度边界。同样的边界也适用于局部全称量化的回调，例如 `pure fn<T>(T) -> T`。

```verum
pure fn difference(a: Int, b: Int) -> Int { a * 2 - b }

fn apply(f: pure fn(Int, Int) -> Int, a: Int, b: Int) -> Int {
    f(a, b)
}

fn forward() -> Int { apply(difference, 27, 11) } // 43
fn reverse() -> Int { apply(difference, 11, 27) } // -5
```

调用借用的纯函数会检查其调用本身。如果接管所有权，还需要计入对其捕获值的清理开销。在类型索引中，将无上下文的纯回调应用于稳定输入时，会保留该回调的身份及其参数顺序。例如，给定 `p: C.at(f(x))`，若要将其作为 `C.at(g(x))` 返回，则需要提供证据证明这两个索引值一致。

当闭包或具名函数的具体源方法调用了其他同步操作时，它可以满足同步回调参数的要求。当函数体遍历一个拥有所有权的值时，检查器会追踪所选的 `into_iter` 和 `next` 方法，并检查游标及其元素的清理操作。函数或闭包在返回时会释放其仍然拥有的按值传递参数。将整个参数直接返回会把所有权移交给调用方。回调可以将两个仿射（affine）记录的唯一字段传递给同步函数。例如，在 `sink(left.take(), right.take())` 中，每次 `take` 都会消费其记录并返回其字段。如果记录拥有自己的析构函数，或提前返回导致其未被消费，那么它的清理操作仍会计入回调的属性边界。在返回记录中保存回调副本的记录构造器会让该回调的捕获值继续存活。如果输入记录有自己的 `Drop` 实现，当原始副本离开作用域时仍可能运行该析构函数。上述任意路径中的未知操作都会导致回调边界保持开放。例如，回调可以用 `parse_int()` 解析 `Text`，用 `Result.map` 变换成功值，再用 `Result.map_err` 变换错误值。这两种变换都必须满足各自声明的同步回调类型。如果在需要同步变换的位置传入异步变换，调用处就会报错。

同样的规则也适用于 `@intrinsic(...)`：检查其操作数并不能确立该操作本身的计算属性。在没有已知操作契约的情况下，检查器会保留无限制的足迹，并拒绝将其用作纯度证据。降级为常量的操作会从规范的 VBC（Verum 字节码）注册表中获取纯度契约；但这并不会赋予运行时操作或其参数纯度。带检查的标量加法、减法、乘法和有符号除法具有值构造边界（value-construction bound）：它们可能为其 `Maybe` 结果分配内存并可能分配失败，但不会调用用户代码或访问外部状态。算术溢出由 `Maybe.None` 表示。这一边界也适用于特定的数据构造器，且独立于其参数的属性要求。被编译目标的 `@cfg` 谓词排除的语句不贡献任何属性。

无函数体的内建声明（intrinsic declaration）仅继承其所选 VBC 降级操作确立的边界，通过导入别名使用时也是如此。源码函数体上的内建标注不会替代对该函数体的检查。同步边界只排除挂起，既不确立纯度，也不消除参数表达式的要求。未分类的操作保持无限制。

文本字节长度与字节视图、切片长度以及内置切片/数组指针视图都具有值构造边界。它们会读取提供的输入并可能分配内存或失败；其操作数计算仍保留各自的属性要求。

在完整函数体被检查之前，如果一个仅传递引用的包装器将声明的参数直接转发给所选操作，它可以保留该内建操作的边界。泛型参数必须属于该声明，参数类型必须完全一致，任何标量转换都必须通过常规的类型转换检查。额外的可执行工作、隐藏输入或未经证明的转换都不会继承这一证据。

方法体检查完成后，推断出的边界会继续附着在该方法上，供直接调用及作为函数值使用时参考。同名的另一个方法不能提供该证据。

当记录字段与实例方法同名时，成员表达式读取的是字段。否则，诸如 `counter.read` 这样选中的方法在成为可调用对象时会保留具体的接收者类型。其普通参数、返回值和异步边界依然适用。例如，`async fn read(&self, n: Int) -> Int` 方法可以存储为 `async fn(Int) -> Int`，而需要 `fn(Int) -> Int` 的使用方会拒绝它。即使实现体不可用，导入的 `pure fn` 签名也能提供同步边界。

对于前向调用和导入的声明，推断出的属性信息有时可能不可用。因此，即使某函数的实现本身是纯的，在纯函数内部调用它时仍可能因缺乏足够证据而被拒绝。编译器并不普遍保证声明顺序无关的属性推断，也不保证编译后库之间能完整传递属性信息。

上下文要求是另一回事。`using [C]` 声明的是运行时依赖，在纯函数中不允许使用。`using [!C]` 并不是纯度标注，而且函数体中对上下文使用的排除并未被完全强制执行。诸如 IO 之类的计算属性也不是隐式可用的上下文声明。关于受支持的上下文检查，参见[上下文注入](./context-system.md)。

## 参数 {#parameters}

参数位置可以使用模式，而不仅仅是名称：

```verum
fn area(Rect { width, height }: &Rect) -> Float {
    width * height
}

fn process((head, tail): &(Item, List<Item>)) { ... }
```

接收者参数使用专门的形式：

```verum
fn method(&self) { ... }               // 不可变借用
fn mutate(&mut self) { ... }           // 可变借用
fn consume(self) { ... }               // 按值传递
fn read_checked(&checked self) { ... } // 已证明安全的借用
```

在安全的同步函数中，具名 `&T` 或 `&mut T` 参数上的 `@noescape` 会将借用限制在本次调用之内。实现可以读取被引用对象，并通过可变引用修改它。将该借用返回、存入存活的对象中，或将其捕获到返回的闭包里，都会导致生命周期错误。已经存储在被引用对象内部的引用在被复制时保留其自身的生命周期。

`move` 闭包可以拥有一个记录，并在每次调用时将其传递给带作用域限制的函数。如果该函数从记录中复制一个共享引用到其返回值中，则该返回值借用的是原始被引用对象。对捕获物自身字段的引用则停留在该次调用之内。

`&self` 或 `&mut self` 上的同一属性会将接收者的借用范围限制在本次调用之内。当此前存储在接收者中的引用其所指对象存活得足够久时，方法可以返回该引用。借用接收者自身的存储并将其返回会导致生命周期错误。诸如 `pair.exchange(first, last)` 这样的方法可以返回两个旧值并存入两个新引用。在调用方使用对应存储引用的期间，每个新的被引用对象都必须保持存活。

协议实现会在接收者或参数位置继承这一要求，即使实现中使用了不同的参数名也不例外。调用方可以通过泛型协议约束或动态协议接收者传入局部缓冲区。

### 默认参数值 {#default-parameter-values}

末尾参数可以声明默认值表达式，当调用方省略对应实参时对这些表达式求值：

```verum
const seed: Int = 42;

fn with_seed(value: Int = seed) -> Int {
    value
}

fn caller() -> Int {
    let seed = 7;
    with_seed()   // 使用声明模块中的 seed，求值结果为 42
}
```

默认参数求值强制执行四项编译期契约：

- **词法作用域隔离。** 被省略的默认表达式在其声明模块的词法作用域内求值（解析声明模块的常量、辅助函数、类型与接收者作用域），绝不会捕获调用方的局部变量、调用方模块的绑定、调用方的返回类型提示或调用方的泛型绑定。
- **循环与深度拒绝。** 直接或相互循环的默认参数链会在编译期被拒绝，且嵌套默认参数展开（elaboration）的最大嵌套深度上限为 8。
- **声明的标量载体。** 序列化的字面量默认值依据参数声明的语义标量载体进行校验，而非依据擦除后的指针 ABI 槽位或文本形式的类型提示。指针宽度的整数别名（`USize`、`UIntSize`、`usize`、`ISize`、`IntSize`、`isize` 以及基于它们的透明类型别名）保留其有符号性与完整的 64 位值域（`USize` 为 `0..=18446744073709551615`；`ISize` 为 `-9223372036854775808..=9223372036854775807`）。整数字面量后缀必须与所声明的载体匹配；越界字面量、不匹配的后缀，以及裸指针或不安全引用（`*const T`、`*mut T`、`&unsafe T`）上的标量字面量默认值均会被拒绝。
- **从归档导入的默认值。** 标量字面量默认值会序列化到模块元数据中，并在跨越已编译归档边界时伴随完整的载体检查重放。非字面量默认表达式依赖于其定义处的词法作用域；在调用从归档导入的函数时若省略此类参数，编译器会发出明确的诊断错误予以拒绝，而不是静默失败或报告参数个数错误。

### 函数类型中的名称 {#names-in-function-types}

函数类型中具名的输入参数可以出现在后续输入类型以及返回类型中。每次调用都会按传入顺序替换参数。在此例中，结果类型由传给 `op` 的两个值进行索引：

```verum
type IndexedResult is protocol {
    pure fn at(first: Int, second: Int) -> Type;
};

fn apply_at<C: IndexedResult>(
    op: fn(left: Int, right: Int) -> C.at(left, right)
) -> C.at(11, 27) {
    op(11, 27)
}
```

无上下文的 `pure fn` 声明可以作为索引提供方。例如，`difference(left, right)` 与 `difference(right, left)` 会选择不同的索引。导入别名会保留原函数的身份。

```verum
pure fn difference(left: Int, right: Int) -> Int { left - right }

fn keep<C: IndexedResult>(
    left: Int, right: Int, value: C.at(difference(left, right), left)
) -> C.at(difference(left, right), left) {
    value
}
```

嵌套的函数类型可以使用外层输入参数。同名的内层输入参数会遮蔽它。而在精化类型（例如 `Int where |x| true`）内部引入的名称仅在其谓词内局部有效。

## 返回值 {#return}

函数体中的最后一个表达式即为返回值。`return expr;` 是用于提前返回的控制流运算符。

省略的返回类型标注可以根据函数体推断得出。请在公共边界处显式写出返回类型；不返回任何值的函数其类型为 `()`。

泛型函数可以返回对其拥有的参数调用借用方法后的结果。在下面的示例中，当 `take_first` 返回时游标会被消费。由具体选中的 `next` 实现决定其产出的元素能否比游标存活得更久。

```verum
mount core.base.iterator.Iterator;
mount core.base.maybe.Maybe;

fn take_first<I: Iterator>(mut cursor: I) -> Maybe<I.Item> {
    cursor.next()
}
```

产出整数的游标可以按值返回它。从字段中复制共享引用的游标可以返回该引用，只要其原始目标依然存活。而返回指向游标内部所存整数的引用会产生 `E312`，因为游标的存储将在返回时结束。同样的检查也适用于经由转发函数或导入声明的调用。

工作对象（worker）可以在一次挂起的轮询（poll）期间保留对调用方所拥有数据的引用。例如，包装器可以调用 `self.work.read(&mut self.clock)` 并将该工作对象返回给调用方。如果所选的 `read` 在返回的工作对象中存储了指向包装器 `clock` 的引用，该调用就会产生 `E312`，因为 `clock` 会随包装器一同被销毁。当调用方从归档文件中导入该实现时，同样的检查也会生效。

当函数从可变的 `Maybe<F>` 槽位中取出一个工作对象时，同样的规则也适用。它可以在遇到 `Pending` 时将工作对象放回，并在下一次轮询时从调用方拥有的数据中读取结果。即使函数最终只返回一个布尔值，在工作对象中存储指向该次轮询临时上下文的引用仍会产生 `E312`。

静态方法也可以返回同类结果。例如，`Source<T>` 的实现可以声明 `origin<I: Feed<Item = T>>(input: I) -> T`。如果所选的 `read` 方法从 `input` 中复制了一个既有引用，则 `Source<&Int>.origin(input)` 会返回指向原始整数的引用。该整数必须比结果存活得更久。当 `origin` 将 `input` 转发给调用 `read` 的泛型辅助函数时，同样的要求也适用。

元组可以将方法结果与其原始输入一并携带返回。在此处，`pair(73)` 返回 `(73, 73)`。对于包含共享引用字段的记录，当其目标比返回的二元组存活更久时，所选的 `clone` 可以复制该字段既有的引用。

```verum
mount core.base.protocols.Clone;

fn pair<T: Clone>(value: T) -> (T, T) {
    let other = value.clone();
    (other, value)
}
```

声明返回 `List<T>` 时，支持将直接生成的紧致数值数组复制到新的可增长列表中，具体受限于[将数组作为列表返回的限制](./types.md#returning-an-array-as-a-list)。该转换发生在函数或闭包自身的返回边界处。

使用 `?` 进行错误传播时，会使用最近一层函数或闭包的返回边界，除非同一可调用对象内的 `try` 捕获并处理了该失败。记录字段、参数以及带类型标注的局部变量的期望类型不会替代该可调用对象的返回类型。参见[错误传播](/zh/docs/language/error-handling)。

## 生成器函数 {#generator-functions}

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

async fn* stream_events() -> Event using [Ws] {
    while let Maybe.Some(e) = Ws.next().await {
        yield e;
    }
}
```

**生成器声明的是它所产出（YIELD）的类型，而不是它返回的类型。**
`fn* fibonacci() -> Int` 表示调用方会从该函数收到一个 `Iterator<Item = Int>`；其中的 `-> Int` 描述的是单次 `yield` 的值。若写成 `-> Iterator<Int>`，则表示生成器每次产出的是整个迭代器。

- `fn*`——同步生成器；声明 `-> T`，调用方获得 `Iterator<Item = T>`。
- `async fn*`——异步生成器；声明 `-> T`，调用方获得 `AsyncIterator<Item = T>`，即 `Stream<T>`。

`grammar/verum.ebnf` 在 `yield` 产生式处规定了这一规则（`fn* range(n: Int) -> Int`），标准库也采用完全相同的写法：`core/shell/command.vr` 声明 `async fn* stream_lines(&self) -> Result<Text, ShellError>`，每次产出一条结果。

## 循环不变式与递减度量 {#loop-invariants-and-decreases}

经过验证的函数中的循环接受两个子句：

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    decreases hi - lo
{
    ...
}
```

- `invariant`——必须在进入循环前以及每次迭代结束后成立。
- `decreases`——每次迭代都严格递减的良基度量（well-founded measure），用于证明循环会终止。

## 契约 {#contracts}

### `requires`——前置条件 {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

多个前置条件既可以用逗号分隔写在同一条 `requires` 子句中，也可以在多行中重复编写 `requires` 关键字以取合取。

### `ensures`——后置条件 {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

多个后置条件既可以用逗号分隔写在同一条 `ensures` 子句中，也可以通过重复 `ensures` 关键字来连接；后置条件同样接受 `where ensures <expr>`（`where requires` 无法解析）。`result` 指代返回值。完整子句文法参见**[验证 → 契约](/zh/docs/verification/contracts)**。

### 后置条件中的 `old(expr)` {#old-expr-in-postconditions}

`old(expr)` 捕获 `expr` 在函数入口处的值——非常适合编写“增量”契约：

```verum
fn push<T>(xs: &mut List<T>, x: T)
    ensures xs.len() == old(xs.len()) + 1
{
    xs.push(x);
}
```

### `invariant` + `decreases`——循环契约 {#invariant-decreases-loop-contracts}

```verum
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()          // 每次迭代均为真
        decreases hi - lo                             // 严格递减 → 保证终止
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

`invariant` 与循环条件的否定取合取后，必须能够蕴含后置条件。`decreases` 表达式必须是一个非负的良基值，且在每次迭代中严格递减——这证明循环必然终止。

### 契约如何被消解 {#how-contracts-are-discharged}

1. `requires` / `ensures` 子句在**第 3a 阶段（Phase 3a）**（契约）和**第 4 阶段（Phase 4）**（语义分析）生成 SMT 证明义务。
2. `invariant + decreases` 在第 4 阶段生成循环局部的证明义务。
3. 每项证明义务会依据函数上的 `@verify(...)` 策略分派给单一求解器适配器或组合求解器（portfolio）。
4. 结果会以 SMT-LIB 指纹为键进行缓存，并在增量构建之间复用。

完整语义参见**[验证 → 契约](/zh/docs/verification/contracts)**，分步操作演示参见**[实践指南 → 添加验证](/zh/docs/cookbook/adding-verification)**。

## 错误处理 {#error-handling}

```verum
fn parse_port(s: Text) throws(ParseError) -> Result<Int, Error>
{
    let n = s.parse<Int>()?;
    if n < 0 || n > 65535 {
        throw ParseError.OutOfRange(n);
    }
    Ok(n)
}
```

- `?` 会通过可调用对象的返回转换或其局部 `try` 处理器来传播 `Result.Err` 或 `Maybe.None`。
- `throw E` 构造并传播错误。在 `try ... recover` 块之外，若在缺少匹配 `throws(...)` 子句的函数中使用 `throw`，编译器会发出警告（请在签名上声明 `throws(...)`，或在 `try ... recover` 中处理该错误）。

## 闭包 {#closures}

普通的 `fn(T) -> U` 值既可以表示具名函数，也可以表示带共享环境的闭包。闭包写作 `|parameters| expression`；无参数时写作 `|| expression`。

可调用契约会为省略类型的闭包参数提供类型。当你显式标注参数类型时，它必须能接受调用方传入的所有可能输入。例如，接收 `Bool` 的闭包无法填入类型为 `fn(Int) -> Int` 的参数。对于任意 `A` 选择下的 `fn<A>(A) -> A`，同样适用此规则。

向函数类型进行转换需要一个签名兼容的可调用对象。整数或裸指针即使在 `unsafe` 块内也不能充当回调。

```verum
fn probe() -> Int {
    let value: Int = 7;
    let f = || value;
    f()
}
```

该函数返回 `7`。创建闭包时会检查每一个被捕获值的原始声明类型。拥有所有权的捕获物必须具有无限制使用权：仿射（affine）或线性（linear）资源不能进入普通的共享可调用对象。缺乏类型证据意味着拒绝，而非允许复制。函数的参数类型和返回类型并不描述其捕获环境的所有权。

在解释器中，不可变捕获会按所捕获类型的常规值拷贝规则拥有一份副本。复制生成的可调用对象会继续保留同一环境。只有当最后一个可调用对象所有者被释放时，其捕获值才会被销毁。从记录字段读取并绑定一个可调用对象同样会保留一个所有者；结束该绑定不会使记录中的可调用对象失效。

泛型函数可以返回一个调用传入函数的闭包。当该函数返回其所捕获共享引用的副本时，返回的引用仍然指向原始值。在此例中，`later(4)` 返回指向 `value` 的引用，而 `probe_reference()` 读出 `73`。

```verum
fn relay_read<T>(read: fn(Int) -> T) -> fn(Int) -> T {
    move |n: Int| -> T { read(n) }
}

fn probe_reference() -> Int {
    let value = 73;
    let saved = &value;
    let read: fn(Int) -> &Int = move |_n: Int| -> &Int { saved };
    let later = relay_read(read);
    *later(4)
}
```

原始值必须存活至该引用的最后一次使用之后。如果传入的函数借用了其自身所捕获接收者的某个字段，则该接收者在结果使用期间也必须保持存活。

当返回的闭包调用纯回调时，纯回调也带有相同的存储要求。输入约束 `A: Copy` 使每次调用都能将参数传递给第一个回调并同步释放原始参数。

```verum
mount core.base.protocols.Copy;

public fn compose<A: Copy, B, C>(
    first: pure fn(A) -> B, second: pure fn(B) -> C,
) -> fn(A) -> C {
    move |value: A| -> C { second(first(value)) }
}
```

先加倍再加三的组合会将 20 映射为 43。调换两个回调的顺序则会将 20 映射为 46，将 11 映射为 28。如果泛型回调可能返回指向其自身捕获存储的引用，调用方必须确立该引用仍然有效。从已编译模块导入该组合函数时会保留此检查。

实例方法也可以保存为可调用对象。求值 `let read = make_counter().read` 会求值一次 `make_counter()`，并让所得接收者在每次调用期间保持可用。原始临时对象与可调用对象的副本各自遵循常规销毁规则。若要保存记录上接收 `&mut self` 的方法，请通过存活的可变引用进行绑定，例如 `let loan = &mut counter; let update = loan.update;`。之后通过 `update` 的调用便会修改 `counter`。如果需要一个带所有权的捕获单元（capture cell）来保存可变记录，而该单元又缺乏带类型的生命周期，则会触发诊断错误。

可变捕获使用共享单元。上述检查同样作用于该单元的内容，因此将资源装箱（box）并不能绕过其所有权限制：

```verum
fn probe() -> Int {
    let mut value: Int = 7;
    let f = || { value = value + 1; value };
    f();
    f()
}
```

该函数返回 `9`：两次调用访问的是同一个单元。共享一个可调用对象并不保证彼此状态独立或线程安全。显式引用保留其引用类型，并继续受借用与生命周期规则约束；该所有权检查本身并不证明那些规则。可变捕获单元不具备用于拥有所有权的可调用参数或被捕获可调用所有者的带类型生命周期。这些边界会拒绝不受支持的载体；局部的基于单元的调用在解释器中依然可用。

泛型闭包会独立于所捕获的值保留其创建者的精确类型实参。这些类型实参在创建者返回后依然可用，包括当该闭包又创建了另一个闭包时：

```verum
fn make<T>(value: T) -> fn() -> T {
    || { let inner = || value; inner() }
}

fn probe() -> Int {
    let f = make(7);
    f()
}
```

该函数返回 `7`。不同的实例化会各自保留不同的类型实参。调用、同步回调以及 panic 恢复都会使用闭包自身的证据。原生特化（native specialization）会追踪闭包的创建并对嵌套函数体进行特化，从而消除动态类型实参。原生执行要求降级器能够获取到该可调用对象的精确生成源。在局部构造并复制的不可变环境具有带类型的生命周期；当可调用值跨越参数、返回值、聚合存储或控制流汇合点且无法确立其生成源契约时，会被拒绝。既不是匹配的签名，也不是具有期望形状的指针，能够授予这种缺失的权限。对所有具名函数值和可变环境的完整回收不在原生降级契约范围之内。

缺失实参、未解析的关联类型以及存在歧义的旧版泛型槽位都会被拒绝。具名泛型函数值需要完整的期望可调用签名来确定其类型实参。带有捕获值但缺少声明捕获类型的旧版字节码必须重新构建。

闭包拥有自己独立的返回和恢复边界。闭包内的 `?` 使用的是其自身的返回类型，无论该类型是显式写出的，还是从其可调用签名推断出来的。包围在闭包表达式外层的 `try` 不会成为该闭包的处理器。参见[嵌套可调用对象与恢复](/zh/docs/language/error-handling#nested-callables-and-recovery)。

## 前向声明 {#forward-declarations}

在 `extern` 块和协议体中，`fn` 以 `;` 结尾，而不带函数体：

```verum
extern "C" {
    fn malloc(size: Int) -> &unsafe Byte;
    fn free(ptr: &unsafe Byte);
}

type Describable is protocol {
    fn describe(&self) -> Text;
};
```
