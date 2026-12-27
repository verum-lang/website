---
sidebar_position: 3
title: 从 Go 迁移
description: 面向 Go 开发者的指南 —— 将惯用法映射到 Verum。
locale: "zh"
canonicalId: "migrating/from-go"
canonicalSha256: "db85ac330a147445"
slug: "/zh/docs/migrating/from-go"
---

# 从 Go 迁移 {#migrating-from-go}

Go 与 Verum 都偏好精简的核心与显式的依赖。但在类型系统维度上，Verum 走得更远（泛型是一等公民，和类型是原生支持的，错误同样作为值处理但表达力更强）。

:::tip{title="Go 开发者最常遇到的前 5 个编译器错误"}
1. **字符串字面量与 `&Text`（`E400`）：** `"hello"` 的类型为 `Text`；当函数期望 `&Text` 时，请传入 `&"hello"`。
2. **没有隐式零值或 `nil`：** 必须显式初始化每一个记录字段，并使用 `Maybe<T>`（`Maybe.Some(v)` / `Maybe.None`）表示可能缺失的值。
3. **保留短词（`E071`）：** `view`、`checked`、`is`、`match` 等名称不能用作局部变量标识符。
4. **显式的错误与依赖签名：** 在 `Result<T, E>` 上使用 `?` 传播错误，并通过 `using [Logger, Database]` 声明运行时依赖，而不是依赖隐式全局状态。
5. **测试与验证：** 将 `@test` 函数放在 `tests/*.vr` 中（`verum test`），并运行 `verum verify` 证明精化类型与契约子句。
:::

## 快速开始 {#quick-start}

运行以下示例，将 Verum 的和类型、`Result<T, E>` 以及穷尽 `match` 与 Go 的 `(T, error)` 返回值进行对比：

```verum
/// Sum types, `Result`, and pattern matching replacing Go's `(T, error)` pairs and sentinel errors.
type ParseErr is Empty | OutOfRange(Int);

fn validate_port(port: Int) -> Result<Int, ParseErr> {
    if port == 0 {
        return Result.Err(ParseErr.Empty);
    }
    if port < 1 || port > 65535 {
        return Result.Err(ParseErr.OutOfRange(port));
    }
    Result.Ok(port)
}

fn main() {
    let ok = validate_port(8080);
    let bad = validate_port(70000);
    assert(bad is Result.Err(ParseErr.OutOfRange(70000)));
    match ok {
        Result.Ok(port) => {
            assert_eq(port, 8080);
            print(f"validated port={port}");
        }
        Result.Err(_) => panic("unexpected error"),
    }
}
```

## 速查表 {#quick-reference}

| Go | Verum |
|---|---|
| `type Foo struct { X int }` | `type Foo is { x: Int };` |
| `type Foo interface { Bar() }` | `type Foo is protocol { fn bar(&self); };` |
| `type MyInt int`（命名类型） | `type MyInt is (Int);`（newtype） |
| `[]T`，切片 | `List<T>` —— 动态列表；`&[T]` 借用切片 |
| `[N]T`，数组 | `[T; N]` |
| `map[K]V` | `Map<K, V>` |
| `chan T`（带缓冲） | `let (tx, rx) = bounded<T>(N)` |
| `chan T`（无缓冲） | 最接近的是 `bounded<T>(1)` —— 容量必须为正数 |
| `go f()` | `spawn f()` |
| `select { case ... }` | `select { v = arm.await => ... }`（关键字表达式） |
| `sync.Mutex`, `sync.RWMutex` | `Mutex<T>`, `RwLock<T>` |
| `sync.WaitGroup` | `WaitGroup` |
| `sync.Once` | `Once`, `OnceLock<T>` |
| `ctx.Done()` | 通过 `nursery` 实现任务取消 |
| `defer` | `defer`（相同）；另加仅在出错时执行的 `errdefer` |
| `panic` / `recover` | `try` 内部的 `panic` / `recover` 代码块 |
| `func f() (int, error)` | `fn f() -> Result<Int, Error>` |
| `if err != nil { return err }` | `?` 运算符 |
| `errors.Is` / `errors.As` | 对错误和类型进行模式匹配 |
| `fmt.Printf("x=%d", x)` | `print(f"x={x}")` |
| `fmt.Sprintf(...)` | `f"..."` 格式化字面量 |
| `import "foo/bar"` | `mount foo.bar` |
| `package foo` | 由目录结构决定模块路径 |
| `unsafe.Pointer` | `&unsafe T` 或 `*const Byte` |

---

## 结构体与接口 {#structs-interfaces}

```go
// Go
type User struct {
    ID    int
    Name  string
    Email string
}

type Stringer interface {
    String() string
}

func (u User) String() string {
    return fmt.Sprintf("User(%d, %s)", u.ID, u.Name)
}
```

```verum
// Verum
type User is { id: Int, name: Text, email: Text };

type Stringer is protocol { fn to_string(&self) -> Text; };

implement Stringer for User {
    fn to_string(&self) -> Text {
        f"User({self.id}, {self.name})"
    }
}
```

**显式的 `implement`** —— Verum 不会仅凭方法集形状就自动满足协议。这能捕获拼写错误、明确表达意图，并使工具链的分析速度大幅提升。

---

## 和类型（Go 所欠缺的特性） {#sum-types-the-thing-go-lacks}

在 Go 中，带标签的联合体只能用接口或 `interface{}` 载荷来模拟。而在 Verum 中，和类型是一等公民：

```verum
type Shape is
    | Circle { radius: Float }
    | Rectangle { w: Float, h: Float };

fn area(s: Shape) -> Float {
    match s {
        Shape.Circle { radius }     => 3.14 * radius * radius,
        Shape.Rectangle { w, h }    => w * h,
    }
}
```

模式匹配是**穷尽的** —— 编译器会拒绝非穷尽的 `match`。

---

## Goroutine → 任务 {#goroutines-tasks}

```go
go func() { work() }()
```

```verum
spawn async { work() };
```

`spawn` 返回一个 `JoinHandle<T>`（类似于容量为 1 的带缓冲 Go channel），你可以对其进行 `.await` —— 同时取回返回值和 panic 信息。

### 结构化并发 {#structured-concurrency}

这是最显著的升级。Go 的 `go f()` 采用“发射后不管”（fire-and-forget）的语义；而 Verum 的 `nursery` 会限定任务的生命周期作用域：

```verum
async fn do_all(items: &List<T>) -> List<U> {
    nursery {
        let handles = items.iter()
            .map(|x| spawn process(x.clone()))
            .collect();
        join_all(handles).await
    }
    // ^ 保证：执行到此处时，所有派生出的任务均已完成。
}
```

无需手动层层传递“context”—— 取消信号会自动沿 `nursery` 作用域传播。

---

## 通道（Channel） {#channels}

```go
ch := make(chan int, 10)
go func() { ch <- 42 }()
val := <-ch
```

```verum
let (tx, mut rx) = bounded<Int>(10);
spawn { tx.send(42).unwrap(); };
let val = rx.recv().unwrap();
```

与 Go 不同，阻塞形式与挂起形式是**不同的方法** —— 没有任何操作是隐式异步的。`send` / `recv` 会像 Go channel 操作阻塞 goroutine 那样阻塞当前线程；而 `send_async(v).await` 和 `recv_fut().await` 则是将控制权让渡给执行器的异步形式：

```verum
spawn async move { tx.send_async(42).await.unwrap(); };
let val = rx.recv_fut().await.unwrap();
```

通道构造器包括：

- 多生产者单消费者（MPSC） —— 有界通道 `bounded<T>(N)`，无界通道 `channel<T>()`。两者都返回 `(Sender<T>, Receiver<T>)`；`bounded_channel` 和 `unbounded_channel` 是它们的别名。
- 扇出广播（Fan-out） —— `broadcast_channel<T>(N)` 返回 `(BroadcastSender<T>, BroadcastReceiver<T>)`；调用 `tx.subscribe()` 可分发出更多接收端。
- 单次通道（Single-use） —— `oneshot<T>()` 返回 `(OneshotSender<T>, OneshotReceiver<T>)`。

### `select` {#select}

```go
select {
case v := <-ch1: handle(v)
case v := <-ch2: handle(v)
case <-time.After(5 * time.Second): timeout()
}
```

```verum
select {
    v = rx1.recv_fut().await => handle(v),
    v = rx2.recv_fut().await => handle(v),
    _ = sleep(5.secs()).await => timeout(),
}
```

---

## 错误即值 {#errors-are-values}

告别 `err != nil`。改用 `Result<T, E>`：

```go
// Go
file, err := os.Open(path)
if err != nil {
    return err
}
defer file.Close()
```

```verum
// Verum
let file = File.open(path)?;
// file 会在作用域结束时自动析构（即关闭文件）。
```

`?` 负责传播错误。对于在错误路径上不应触发的资源清理，使用 `defer`。仅在出错时执行的清理，则使用 `errdefer`。

---

## 错误类型 {#error-types}

```go
// Go：基于字符串或类型 switch
if errors.Is(err, ErrNotFound) { ... }
```

```verum
// Verum：对错误和类型进行模式匹配
match result {
    Result.Err(Error.NotFound(path))   => handle_not_found(path),
    Result.Err(Error.PermissionDenied) => handle_denied(),
    Result.Err(e)                      => handle_other(e),
    Result.Ok(value)                   => use_value(value),
}
```

---

## 泛型 {#generics}

Go 泛型（1.18+）与 Verum 较为接近。主要差异如下：

- 约束语法：`T Comparable` → `T: Eq + Ord`。
- 否定约束：`T: Send + !Sync` —— Go 中没有等价特性。
- 高阶类型：`<F<_>: Functor>` —— Go 中没有等价特性。
- 关联类型：在 Verum 中是一等公民。

---

## 包管理 {#packages}

| Go | Verum |
|---|---|
| `package foo` | 隐式 —— 由目录结构决定 |
| `import "foo/bar"` | `mount foo.bar` |
| `init()` 函数 | 在 `main()` 中显式调用初始化函数（或使用惰性 `OnceLock<T>`） |
| `go.mod` | `Verum.toml`（同样兼容 `verum.toml`） |
| `go.sum` | `Verum.lock` |
| `go mod tidy` | `verum deps` / 在 `verum build` 时解析锁文件 |
| `go get example.com/pkg` | `verum deps add pkg` |
| `go test` | `verum test` |
| `go build` | `verum build` |

Cog（Verum 的包单元）遵循孤儿规则（orphan rule）：协议实现应当位于定义该协议或被实现类型的 cog 中。跨 cog 粘合请使用 newtype 包装器。在默认的 `strict` 一致性模式下，未标注 `@specialize` 的重叠实现会被 `error<E405>` 拒绝；不重叠的孤儿实现目前会发出 `[coherence]` 警告。

---

## 没有 `nil` {#no-nil}

`nil` 并不存在。请使用 `Maybe<T>` 表示可选值：

```verum
type User is { id: Int, name: Text, manager: Maybe<Heap<User>> };

match user.manager {
    Maybe.Some(m) => print(f"manager: {m.name}"),
    Maybe.None    => print("top-level"),
}
```

从构造上杜绝了 `nil` 指针解引用。

---

## 性能 {#performance}

- **CBGR（基于能力与代际的引用）检查（设计预算 `< 15 ns`，每次检查通常为个位数纳秒）** 大致相当于 Go 一次边界检查的开销 —— 远低于引用计数递增。对于可提升为 `&checked T` 的引用，逃逸分析会彻底消除该检查。
- **通过 LLVM 生成原生二进制文件**并辅以激进优化 —— 目标是达到与原生 C 相当的性能。
- **无 GC。** 内存管理通过 RAII + CBGR 完成，没有 GC 停顿。
- **`Mutex<T>` 基于操作系统 futex 实现**：`core.sync.mutex.Mutex<T>` 在锁竞争时会阻塞操作系统线程，无竞争时开销低且不会忙等自旋。请避免跨 `.await` 点持有 `Mutex<T>` 守卫；非阻塞的任务协调请使用异步通道（`bounded<T>` / `channel<T>`）。

---

## 工具链 {#tooling}

| Go | Verum |
|---|---|
| `go test ./...` | `verum test` |
| `go build -race` | 通过 CBGR、`&mut` 独占性与 `Send`/`Sync` 在编译期静态预防数据竞争（`verum check` / `verum build`） |
| `go fmt` | `verum fmt` |
| `go vet` | `verum lint` |
| `golangci-lint` | `verum lint`（lint 检查套件） |
| `godoc -http` | `verum doc --open` |
| `pprof` | `verum profile`（编译器阶段耗时与静态 CBGR 开销模型） |
| `go test -bench` | `verum bench` |
| `testing/quick`, `gopter` | `@property`（内置） |
| `go test -coverprofile=cover.out` | `verum test --coverage`（插桩函数计数器；文件导出尚未实现） |
| `delve`（调试器） | `verum dap`（DAP 服务器） |

---

## 测试 {#testing}

Verum 的测试原语以属性（attribute）形式存在，而不依赖命名约定：

```go
// Go
package mypkg

import "testing"

func TestAddCommutes(t *testing.T) {
    if 1+2 != 2+1 { t.Errorf("not commutative") }
}

func BenchmarkParse(b *testing.B) {
    for i := 0; i < b.N; i++ { Parse("foo") }
}
```

```verum
// Verum
@test
fn add_commutes() {
    assert_eq(1 + 2, 2 + 1);
}

@bench
fn parse_short() {
    let mut n: Int = 0;
    while n < 10_000 {
        let _ = parse(&"foo");
        n = n + 1;
    }
}
```

基于属性的测试是一等公民 —— 无需 `testing/quick` 的样板代码，也无需导入 `gopter`：

```verum
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}
```

主要差异：

- **没有 `t *testing.T` 参数** —— 断言失败时会触发 panic，测试运行器负责捕获该 panic。模型更接近 libtest，而非 `testing.T`。
- **用 `@test_case(args…)` 替代表驱动循环** —— 每一行都会成为一个独立的测试条目（`name[0]`、`name[1]`……），失败时可直接定位到具体用例。
- **测试文件位于 `tests/` 目录下**，而不是以 `_test.go` 后缀与生产代码并列存放。
- **CI 输出**：内置 `verum test --format junit | tap | sarif | json`。无需 `gotestsum` 之类的适配器。

完整参考请参阅 **[工具链 → 测试](/zh/docs/tooling/testing)**；**[教程 → 测试实战](/zh/docs/tutorials/testing-walkthrough)** 中的演练则对应了 Go 开发者熟悉的测试驱动开发流程。

---

## 常见初期困惑 {#common-first-pain-points}

1. **“为什么用协议而不是鸭子类型？”** —— 显式的 `implement` 代码块能让意图更清晰，并能捕获拼写错误。
2. **“哪里去找 `context.Context`？”** —— 请使用 Verum 的上下文系统：在函数签名中声明 `using [Logger, Database, Clock]`，在调用方通过 `provide` 提供实现，无需手工层层传递。
3. **“作为第二个返回值的 `error` 去哪了？”** —— `Result<T, E>` 是单一返回值；`?` 负责错误传递。
4. **“为什么 `Sender<T>` 可以克隆？”** —— Verum 的通道是 MPSC（多生产者、单消费者）模型；克隆发送端，保留唯一的接收端。Go 的通道默认是 MPMC（不同的设计权衡）。

---

## 延伸阅读 {#see-also}

- **[语言概览](/zh/docs/getting-started/tour)**
- **[精化类型](/zh/docs/language/refinement-types)** —— 为你直接完成领域建模的类型系统。
- **[结构化并发](/zh/docs/language/async-concurrency#nursery-structured-concurrency)** —— Go 仍在通过实验性提案推进的功能，Verum 现已原生提供。
