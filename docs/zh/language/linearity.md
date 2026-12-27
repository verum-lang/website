---
sidebar_position: 8
title: 线性类型与仿射类型
description: 在类型层面上实现精确一次和至多一次的资源约束，在编译期强制执行且零运行时开销。
locale: "zh"
canonicalId: "language/linearity"
canonicalSha256: "3f383a4678353520"
slug: "/zh/docs/language/linearity"
---

# 线性性——线性类型与仿射类型 {#linearity-linear-and-affine-types}

> **概要。** *线性（linear）* 值必须被**精确消耗一次**。*仿射（affine）* 值可以被**至多消耗一次**。普通值则是**无限制的（unrestricted）**（可使用零次或多次）。线性性是一种编译期属性——它在运行时完全消失。

```verum
type affine FileHandle is { fd: Int };   // 可被丢弃，但不可被复制
type linear Promise<T> is { pending: Shared<Cell<T>> }; // 必须被兑现（resolved）
type Point is { x: Int, y: Int };        // 普通类型——可自由复制/丢弃
```

:::caution{title="资源清理"}
资源修饰符约束值的使用方式，但修饰符本身并不保证其析构函数在每条执行路径上都能正确运行。解释器和原生 AOT 均支持自有仿射与线性元组的解构（`let (key, value) = entry;`，包括部分模式 `(key, _)`），解释器还支持将已解析的仿射局部变量转移到记录和变体中。原生程序中的泛型调用、池所有权（pool ownership）和通用自动析构仍未完善。在依赖作用域退出自动关闭句柄或释放锁之前，请先查看相关 API 的清理契约。参见[实现状态](#implementation-status)。
:::

## 快速开始 {#quick-start}

声明一个 `affine` 资源（在作用域退出时安全丢弃），以及一个必须由 `redeem` 精确消耗一次的 `linear` 资源（`OneTimeTicket`）：

```verum
type affine SessionLease is { id: Int };
type linear OneTimeTicket is { code: Int };

fn redeem(ticket: OneTimeTicket) -> Int {
    ticket.code
}

fn main() {
    let lease = SessionLease { id: 7 };
    assert_eq(lease.id, 7);

    let ticket = OneTimeTicket { code: 9001 };
    let code = redeem(ticket);
    assert_eq(code, 9001);
    print(f"linearity ok: code={code}");
}
```

## 为什么需要线性性？ {#why-linearity}

大多数类型系统追踪的是值**是什么**。线性性增加了一个正交维度：**可以使用多少次**。当一个值代表某种*资源*时，这正是你需要追问的问题：

| 资源 | 没有线性性时的问题 | 预期的资源契约 |
|---|---|---|
| 文件句柄 | 重复关闭 / 泄漏 | 关闭操作**精确**（线性）或**至多**（仿射）执行一次 |
| 锁守卫（Lock guard） | 解锁两次 / 从未解锁 | `MutexGuard` 无法逃逸出获取锁的区域 |
| 网络连接 | 套接字泄漏 | 每个 `Connection` 都必须以 `.close()` 结束——静态保证 |
| 数据库事务 | 意外重复提交 | `Tx` 被 `commit()` 或 `rollback()` 消耗，绝不会两者兼有 |
| 密码学随机数（Nonce） | Nonce 重用 | `Nonce` 是线性的——重用即为类型错误 |
| 物理能力令牌 | 意外复制 | `AdminToken` 每次操作仅使用一次 |
| GPU 缓冲区 | 取消映射后释放（Free-after-unmap） | 映射消耗缓冲区，取消映射恢复缓冲区 |
| 一次性发送端 | 发送两次 | `oneshot.Sender<T>` 移入 `.send(v)` 后即消失 |

Verum 的方案——受**亚结构类型论（substructural type theory）**（Girard, Wadler）和 **Linear Haskell** 启发——是将线性性作为类型定义上的一等属性。编译器会据此拒绝让你复制或丢弃不应被复制或丢弃的值。

### 与替代方案的比较 {#compared-with-alternatives}

| 方案 | 局限 | Verum |
|---|---|---|
| Rust 移动/借用 | 线性性是隐式的——每个非 `Copy` 类型都是仿射的，无法禁止丢弃。`Drop` trait 会在作用域退出时运行。 | 显式 `linear` 强制要求消耗；`affine` 则对应 Rust 的默认行为。 |
| C++ `unique_ptr` | 不可复制，但编译器插入的析构函数意味着你**总是**会自动丢弃——没有“必须被消耗”的检查。 | `linear` 静态证明值一定被消耗。 |
| Haskell `LinearTypes` | 线性性标记在函数箭头（`a %1 -> b`）而非类型上，向上传递十分繁琐。 | 线性性标记在**类型**上——通过记录/变体自动传播。 |
| 会话类型（如 `session-haskell`） | 独立的 DSL，难以与普通代码混用。 | 会话类型直接成为普通的线性值——统一模型。 |
| 运行时资源管理器 | 重复关闭即便能被捕获，也只能在运行时发现。 | 在程序运行前由类型检查器捕获。 |

## 三种资源类别 {#the-three-resource-kinds}

Verum 中的每个类型都有一个**资源类别（resource kind）**——由编译器根据类型定义推导出的分类。

```
ResourceKind = Copy      // 无限制使用
             | Affine    // 至多一次
             | Linear    // 精确一次
```

规则：

- 普通值具有**无限制**使用权限。对于 `T: Copy` 约束，检查器会根据存储字段和变体载荷验证规范的 `Copy` 实现。不可变引用可以被复制。排他引用以及仿射或线性载荷会被拒绝。类型为 `T` 的泛型字段需要提供 `T: Copy` 的证据。当 `Drop` 特化的类型参数排除了 `Copy` 覆盖的所有情形时，它可以与之共存。
- 如果类型声明为 `affine`，**或者**其任意字段为 Affine，则该类型为 **Affine**。
- 如果类型声明为 `linear`，**或者**其任意字段为 Linear，则该类型为 **Linear**。

这就是*传染规则（contagion rule）*：结构容器会自动**继承**其任意载荷中最严格的资源约束。正是这一规则使线性性无需额外注解即可组合。

```verum
type affine FileHandle is { fd: Int };

type MaybeFile is
    | None
    | Some(FileHandle);
// MaybeFile 自动成为 Affine——因为 Some 的载荷是 Affine
```

## 语法 {#syntax}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;

type_def        = visibility , 'type' , [ linearity_qualifier ] , identifier , [ generics ]
                , [ meta_where_clause ]
                , [ '(' , [ param_list ] , ')' ]
                , 'is' , type_definition_body ;
```

尽管 Verum 仅将 `let`、`fn` 和 `is` 指定为其核心词汇表关键字，但 `linear` 和 `affine` 均属于词法分析器中的保留词法单元，在变量绑定位置会被拒绝（`E071`）。

### 语法示例 {#worked-syntax}

```verum
type affine File is {
    fd: Int,
    path: Text,
};

type linear Connection<S: ProtocolState> is {
    socket: FileHandle,
    state: S,
};

// 包含可感知线性性内容的泛型
type Wrapper<T> is { inner: Heap<T> };
// 根据传染规则，Wrapper<Connection<..>> 自动成为 Linear。
```

## 第一个示例——不可遗漏关闭的文件 {#a-first-example-unclosable-files}

```verum
type affine File is { fd: Int };

fn open(path: Text) -> File using [FileSystem] {
    let fd = fs_open(path);
    File { fd: fd }
}

fn close(f: File) using [FileSystem] {
    fs_close(f.fd)
    // f 已被移入此次调用；它已被消耗。
}

fn read_all(f: &File) -> Text using [FileSystem] { ... }
```

使用方式：

```verum
fn example() using [FileSystem] {
    let f = open("/etc/hosts");
    let content = read_all(&f);  // 借用，不消耗
    close(f);                    // 精确在此处消耗
    // close(f); // 错误：f 已被消耗
}
```

如果你忘记调用 `close(f)`，`f` 只会被*丢弃（drop）*——这在 `affine` 下是允许的。如果你想让关闭成为**强制性**要求，请将其声明为 linear：

```verum
type linear File is { fd: Int };

fn example() using [FileSystem] {
    let f = open("/etc/hosts");
    let _ = read_all(&f);
    // 作用域结束处报错：f 是线性值，尚未被消耗
}
```

现在，同一段程序会拒绝编译，直到你在每条控制流路径上都调用 `close(f)`。

## 移动、借用与消耗 {#moving-borrowing-consuming}

对任意值都存在三种操作；线性性会改变哪些操作是被允许的。

| 操作 | Copy | Affine | Linear |
|---|---|---|---|
| 隐式复制 `let b = a; use(a); use(b)` | ✓ | ✗ | ✗ |
| 移动 `let b = a; use(b)` | ✓ | ✓ | ✓ |
| 丢弃（作用域结束，无消费者） | ✓ | ✓ | ✗ |
| 借用 `&a` / `&mut a` | ✓ | ✓ | ✓ |
| 不带绑定的模式匹配 | ✓ | ✓ | ✗ |

无论线性性如何，借用**始终**被允许。引用永远不会消耗其目标：

```verum
fn peek(c: &Connection<Open>) -> Text using [Net] { ... }
```

`peek` 接受一个共享引用；调用返回后，调用方依然拥有该线性连接。

## 通过模式匹配消耗 {#consuming-by-pattern-matching}

解构线性记录会消耗该记录，并分别产出其各个字段，每个字段保有各自的资源类别：

```verum
type linear Oneshot<T> is { slot: Heap<Cell<T>> };

fn take<T>(o: Oneshot<T>) -> T {
    let Oneshot { slot } = o;   // o 被消耗；slot 为 Linear
    slot.take().unwrap()         // slot 在此处被消耗
}
```

对于线性*变体*类型，匹配的每一条分支都必须消耗载荷：

```verum
type linear Session is
    | Awaiting(OpenSocket)
    | Live(Connection<Open>)
    | Closed;

match s {
    Awaiting(sock)  => sock.close(),     // 消耗 sock
    Live(conn)      => conn.shutdown(),  // 消耗 conn
    Closed          => {},                // 无需消耗任何内容
}
```

编译器会验证**每一条**分支都妥善处理了载荷。未消耗载荷而直接穿透分支将产生类型错误（linear）或警告（affine + `@must_use`）。

## 拆分线性值 {#splitting-a-linear-value}

有时需要将一个线性值拆分为两个，例如将全双工连接拆分为读取端和写入端：

```verum
type linear Duplex is { rx: Reader, tx: Writer };

fn split(d: Duplex) -> (Reader, Writer) {
    let Duplex { rx, tx } = d;
    (rx, tx)
}
```

返回的两半都会继承线性性，因此调用方仍然必须分别消耗它们。

对具名的自有仿射或线性元组进行解构（`let (key, value) = entry;`，包括 `let (key, _) = entry;` 等部分模式及透明类型别名）会直接转移每个绑定分量的所有权而不进行克隆，并在作用域退出时回收被跳过的分量；该行为在 Tier 0 与 Tier 1 AOT 下均生效。从解引用借用中移出仿射或线性分量或执行未授权字段移动仍会被拒绝。

## 借用线性值 {#borrowing-a-linear-value}

线性性并**不会**破坏引用。指向线性类型 `T` 的 `&T` 或 `&mut T` 在其生命周期内依然是可以自由复制的借用：

```verum
type linear Db is { conn: Connection };

fn query_count(db: &Db, sql: Text) -> Int using [SQL] { ... }

fn example(db: Db) {
    let n1 = query_count(&db, "SELECT count(*) FROM users");
    let n2 = query_count(&db, "SELECT count(*) FROM orders");
    // db 依然存活且为线性；必须在下方被消耗
    db.close();
}
```

经验法则：**线性性管理所有权，引用管理生命周期。** 两者正交组合，而 CBGR（基于能力与代际的引用系统）在无需 GC 的情况下保证了生命周期侧的安全。

## 线性函数箭头 {#linear-function-arrows}

Verum 使用类型级线性性，而非箭头级线性性。但有一种情况箭头会起作用：**高阶消费者（higher-order consumers）**。消耗线性参数的闭包本身不能被复制，否则它的单个参数会被消耗两次。编译器会自动推导这一点：

```verum
fn use_once<T>(f: fn(Linear) -> T) -> T { f(make()) }
// 如果传入的闭包将线性值移入其环境，则该闭包会被视为线性捕获闭包。
```

你很少需要显式考虑这一点；闭包捕获规则会自动推导出正确的类别。

## 线性性与 async {#linearity-and-async}

接受线性参数的 `async fn` 会在调用时消耗该参数一次。派生（spawn）一个捕获线性数据的任务会产生一个只能被 await 或使用一次而不能被复制的任务句柄：

```verum
type linear AuthToken is { bytes: List<Byte> };

async fn fetch(tok: AuthToken) -> Response using [Net] {
    http_get_with(tok).await
}

async fn bad(t: AuthToken) using [Net] {
    let task = spawn fetch(t);
    let r1 = task.await;
    // let r2 = task.await; // 错误：task 捕获了线性数据且已被 await
}
```

捕获了线性数据的任务或 `Future<T>` 会继承线性性，必须被消费一次。

## 模式：规范的线性 API {#patterns-canonical-linear-apis}

### 通过线性 self 参数实现类型状态 {#typestate-via-linear-self-parameters}

```verum
type linear Pending  is { socket: Socket };
type linear Open     is { socket: Socket, session: Session };
type linear Closed   is {};

implement Pending {
    fn handshake(self) throws(HandshakeError) -> Open {
        let session = negotiate(&self.socket)?;
        Open { socket: self.socket, session: session }
    }
}

implement Open {
    fn send(&mut self, msg: Message) throws(IoError) { ... }
    fn close(self) -> Closed {
        self.socket.shutdown();
        Closed {}
    }
}
```

每一次状态转换都会**消耗**旧状态并**产出**新状态。编译器证明你绝不会向已关闭的连接发送消息，也绝不会关闭两次。

### 具备编译期完整性的构建器 {#builder-with-compile-time-completeness}

```verum
type linear BuilderEmpty    is { url: Text };
type linear BuilderWithHost is { url: Text, host: Text };
type linear BuilderWithAuth is { url: Text, host: Text, auth: Auth };

fn start(url: Text) -> BuilderEmpty { BuilderEmpty { url } }

implement BuilderEmpty {
    fn host(self, h: Text) -> BuilderWithHost { ... }
}
implement BuilderWithHost {
    fn auth(self, a: Auth) -> BuilderWithAuth { ... }
}
implement BuilderWithAuth {
    fn build(self) -> Request { ... }
}
```

只有在调用 `.host(..)` 和 `.auth(..)` 之后才能调用 `.build()`。中间状态的构建器都是线性的，因此你无法半途丢弃它们。

### 一次性通道 {#one-shot-channels}

```verum
type linear Sender<T>   is { ... };
type linear Receiver<T> is { ... };

fn oneshot<T>() -> (Sender<T>, Receiver<T>) { ... }

implement<T> Sender<T> {
    fn send(self, value: T) { ... }  // 消耗 Sender，无法发送两次
}
implement<T> Receiver<T> {
    async fn recv(self) -> T { ... }
}
```

### 能力令牌 {#capability-tokens}

```verum
type linear Nonce is { bytes: [Byte; 12] };

fn encrypt(n: Nonce, plaintext: &[Byte], key: &Key) -> List<Byte> {
    // n 已被消耗；不可能被重用
    ...
}
```

Nonce 重用——这一经典的密码学陷阱——由此变成了一个*类型错误*。无需运行时检查，也无需依赖代码审查纪律。

## 与其他特性的交互 {#interaction-with-other-features}

### 与精化类型的交互 {#with-refinement-types}

线性性与精化类型是正交的。你可以定义一个精化的线性类型：

```verum
type linear Buffer is { data: Heap<[Byte]>, len: Int }
    where self.len <= self.data.len();
```

精化约束由 SMT 检查；线性性由资源追踪器检查。两者互不替代。

### 与上下文系统的交互 {#with-context-system}

跨越上下文边界流动的线性值依然保持线性：

```verum
fn run<T, E, using C>(action: fn(Tx) -> Result<T, E> using C) -> Result<T, E>
    using [Database, C]
{
    let tx = db_begin();
    action(tx)  // tx 被 action 消耗，或 action 报错
}
```

### 与 CBGR（三层引用）的交互 {#with-cbgr-three-tier-references}

无论处于哪一层，引用都不会消耗值：

| 引用 | 与线性类型 `T` 的交互 |
|---|---|
| `&T` | 借用线性类型 `T` 而不消耗它。生命周期由 CBGR 管理。 |
| `&mut T` | 排他借用；借用结束后，调用方重新取回所有权。 |
| `&checked T` | 语义相同；编译期证明生命周期安全。 |
| `&unsafe T` | 调用方必须手动在文档中说明为何该借用不会破坏线性性。 |

### 与余模式（copattern）的交互 {#with-copatterns}

如果消费者以线性方式驱动 `cofix` 流，该流就可以产出线性值。这正是 `async` 生成器维持一次性（one-shot）语义的原理。

## 常见陷阱 {#common-pitfalls}

### “我无法使用 `match`，因为每个分支都会移动该值” {#i-can-t-use-match-because-every-arm-moves-the-value}

这正是设计的本意。只要每一条分支都将线性值移出并消耗，编译器就会通过。如果某些分支没有消耗，你就会得到一个错误——而这正是一个真实的 bug：该路径上存在资源泄漏。

### “我需要在任务之间共享线性值” {#i-need-to-share-a-linear-value-between-tasks}

你无法这样做——那会违反单一消耗原则。请将其包装在 `Shared<Cell<T>>` 中，或者通过通道将其传递给消费者任务。“共享所有权”与“线性性”是互相矛盾的；线性值只属于唯一一个消费者。

### “我想要线性类型，但我的字段是 `Copy` 的 `Int`” {#i-want-linear-but-my-field-is-int-which-is-copy}

线性性是**向上**传播，而非**向下**传播。一个线性记录可以包含 `Copy` 字段；通过模式匹配读取这些字段会消耗该记录并释放其中的基础类型值，随后这些基础类型值便可自由使用。

### “Rust 中 `Drop` 会自动帮我运行析构函数，为什么 Verum 不同？” {#drop-runs-destructors-for-me-in-rust-why-is-verum-different}

Verum 的 `linear` 明确禁止这种便利，因为**静默丢弃会掩盖 bug**。如果你希望在作用域退出时自动清理，请使用 `affine` 配合 `@must_use` 属性——编译器会发出警告，但不会阻止编译。

### “我忘记在 `if` 的某条分支中消耗资源” {#i-forgot-to-consume-in-one-branch-of-an-if}

资源检查器要求线性值在**每条**可达控制流路径上都得到消耗。若某条分支消耗了 `tx`（例如调用 `tx.commit()`）而另一条分支未消耗即离开，编译器会拒绝该函数。请在所有分支上分别消耗 `tx`（`tx.commit()` 或 `tx.rollback()`），或将消耗调用移至 `if` 表达式之后。

## 线性性与泛型 {#linearity-and-generics}

无论 `T` 的资源类别是什么，都允许对 `T: Any` 进行泛型化，但编译器会传播类别约束：

```verum
fn store<T>(slot: &mut Maybe<T>, v: T) {
    *slot = Some(v);
}
```

如果以线性类型 `T` 调用该函数，参数 `v` 必须恰好流入一处使用——在此例中即进入 `Some(v)`，恰好是一次使用。泛型代码本身不关心具体类别，实例化处才关心。

若要显式要求某种类别，请使用**线性性约束（linearity bound）**：

```verum
fn drop_silently<T: Affine>(_: T) {}
// 仅当 T 为 Copy 或 Affine 时可调用，绝不允许 Linear
```

需要对未知参数进行隐式复制的函数可以要求 `T: Copy`。调用方必须提供匹配的声明。

已编译的声明接口会独立于擦除后的调用约定保留源参数类型和结果类型。因此，构造函数结果与可调用约束在序列化、链接和特化之后依然能够提供泛型所有权见证（generic ownership witness）。缺失的声明证据仍保持未知状态；擦除后的返回类型或文本形式的类型提示不能授权所有权转移。这种元数据保留并不代表已实现完整的泛型清理或原生析构函数覆盖。

## 线性性与协议 {#linearity-and-protocols}

协议方法可以接收 `self`、`&self` 或 `&mut self`。在线性类型上，`fn(self)` 会**消耗**接收者：

```verum
type linear File is { fd: Int };

implement File {
    fn close(self) { fs_close(self.fd) }     // 消耗
    fn size(&self) -> Int { fs_size(self.fd) } // 借用
    fn write(&mut self, bytes: &[Byte]) { ... }
}
```

希望能够被线性类型实现的协议必须谨慎声明接收者——否则实现者将无法提供该方法。

## 实现状态 {#implementation-status}

| 特性 | 状态 | 说明 |
|---|---|---|
| `linear` / `affine` 类型定义 | **稳定（Stable）** | 在类型层面声明 |
| 资源类别追踪 | **稳定（Stable）** | 三种类别：Copy / Affine / Linear |
| 传染规则（由字段驱动的类别） | **稳定（Stable）** | 记录继承其最严格字段的类别 |
| 线性 `self` 上的单次消耗 | **稳定（Stable）** | 在类型推导中强制执行 |
| 跨 `if`/`match` 分支的 Drop 检查 | **趋于成熟（Maturing）** | 每条分支必须以等价方式消耗/移动 |
| 跨循环的 Drop 检查 | **实验性（Experimental）** | 由线性性测试套件覆盖 |
| 泛型中的 `Linear` / `Affine` 类别约束 | **实验性（Experimental）** | 解析器已支持，推导部分实现 |
| 仿射与线性元组解构 | **已支持（Supported）** | Tier 0 与 Tier 1 AOT 下的具名自有局部变量、参数、部分 `(k, _)` 与透明别名 |
| 向记录和变体中的仿射转移 | 部分支持（Partial） | 解释器中支持已解析的局部声明；泛型所有权仍不完整 |
| 自动原生析构 | 未完成（Incomplete） | 资源修饰符不保证原生析构函数一定执行 |
| 线性多态函数箭头 | 不支持（Not supported） | — |

一致性测试用例位于 `vcs/specs/L0-critical/memory-safety/`（包括 `cbgr-analysis/linear_types.vr` 与 `linear_unconsumed_on_one_branch.vr`）。编译期使用检查与运行时清理是相互独立的要求；通过其中一项并不意味着另一项也已满足。

## 常见问题解答 {#faq}

**`&T` 会继承线性性吗？** 不会。引用始终是无限制的；只有底层的拥有者会被追踪。

**我可以为线性类型实现 `Clone` 吗？** 可以。显式的 `clone` 可以构造一个全新的资源，并由其自身承担独立的消耗义务。在同一线性存储上声明规范的 `Copy` 标记会触发 E405。

**线性性会影响运行时性能吗？** 不会。它是一种编译期约束。生成的机器码与 Rust 程序员手写的等效代码完全一致。

**`Shared<T>` 和 `Heap<T>` 情况如何？** `Shared<T>` 是引用计数的，因此可复制，故不能直接包裹线性载荷。`Heap<T>` 是具有唯一所有权的堆分配装箱类型，可以自由承载线性载荷。

**这与 Rust 的所有权有何区别？** Rust 中非 `Copy` 的类型本质上就已经是仿射的——仅支持移动且可被丢弃。Verum 额外增加了**线性（linear）**层级用于必须被消耗的类型，并将这两个层级都作为类型上的一等声明。

**可以混用线性和非线性的字段吗？** 可以。记录的类别取其所有字段中最严格的那一个。通过模式匹配读取非线性字段同样会消耗该记录。

## 另请参阅 {#see-also}

- [引用与 CBGR](./references.md)——借用如何与线性性交互。
- [内存模型](./memory-model.md)——Verum 中的移动/复制/丢弃语义。
- [类型状态实战示例](../cookbook/shape-safe.md)——一个完整的类型状态示例。
- [上下文系统](./context-system.md)——对线性性友好的依赖注入。
