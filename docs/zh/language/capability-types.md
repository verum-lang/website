---
sidebar_position: 28
title: 能力类型
description: "使用 T with [Read, Write, ...] 实现类型安全的能力衰减。"
locale: "zh"
canonicalId: "language/capability-types"
canonicalSha256: "52d226786bd59cd2"
slug: "/zh/docs/language/capability-types"
---

# 能力类型 {#capability-types}

Verum 提供了两种互补的依赖注入与权限控制机制：

- **上下文（Contexts）**（`using [Database, Logger]`）—— 函数需要*哪些*资源。
- **能力（Capabilities）**（`Database with [Read]`）—— 允许函数对已持有的资源执行*什么*操作。

能力类型在任何调用点之前，就在类型层面上收窄了某个类型的有效 API。一个 `Database with [Read]` **无法**调用 `.write(...)`——并非依赖运行时检查，而是因为方法解析根本不会查找该符号。

## 快速开始 {#quick-start}

现在即可使用 `context`、`using [...]` 和 `provide` 来表达显式的能力边界：

```verum
/// Explicit context capability boundary using `context`, `using [...]`, and `provide`.
context ReadStore {
    fn get_flag(&self, key: &Text) -> Bool;
}

type StaticFlags is { enabled: Bool };

implement StaticFlags {
    fn get_flag(&self, _key: &Text) -> Bool { self.enabled }
}

fn is_feature_on(name: &Text) -> Bool using [ReadStore] {
    ReadStore.get_flag(name)
}

fn main() {
    provide ReadStore = StaticFlags { enabled: true };
    let key = "fast_path";
    assert(is_feature_on(&key));
    print("capability-types explicit context check: enabled");
}
```

## 三层能力机制对比 {#three-capability-layers-compared}

| 机制 | 语法 / 模块 | 何时强制执行 | 控制范围 |
|---|---|---|---|
| **上下文系统（DI）** | `using [Database, Logger]` + `provide` | 编译期连线 + 任务局部查找 | 函数可以触及*哪些*服务依赖 |
| **能力类型** | `Database with [Read]` | 编译期方法解析（0 ns） | 作用域内已有句柄上*哪些操作*可见（仅做权限衰减） |
| **CBGR `epoch_caps` 与 `PermissionRouter`** | `ThinRef` 能力位 / `core.security.permission` | 运行时内存/操作系统边界检查 | 指针读写/委托权限与宿主操作系统资源策略 |

## 语法 {#syntax}

```ebnf
capability_type = path_type , 'with' , capability_list ;
capability_list = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item = capability_name | capability_or_expr ;
capability_or_expr = capability_name , '|' , capability_name , { '|' , capability_name } ;
```

示例：

```verum
fn stats(db: Database with [Read]) -> Stats {
    // db.query(...) 可以工作（Read 能力提供了 .query）
    // db.write(...) 在类型检查阶段即被拒绝
}
```

## 内置能力词汇表 {#the-built-in-capability-vocabulary}

根据语法定义：

```
Read | Write | ReadWrite | Admin | Transaction
Network | FileSystem | Query | Execute
Logging | Metrics | Config | Cache | Auth
```

任何 `identifier` 都可以用作自定义能力，因此用户代码并不局限于内置列表——这些内置名称只是标准库所采用、且为编译器所熟知的约定。

## 子类型化 {#subtyping}

拥有能力**超集**的能力类型，是拥有较少能力类型的子类型：

```
T with [A, B, C]  <:  T with [A, B]  <:  T with [A]
```

能力列表必须至少包含一项能力——空的 `T with []` 会被解析器以 `error<E076>` 拒绝（当不需要能力限定符时，直接使用普通的 `T` 即可）。

这是调用点实现**自动衰减**（automatic attenuation）的基础。你无需编写任何转换——编译器会检查被调用方所要求的能力是否是调用方所提供能力的子集。

```verum
fn audit(db: Database with [Read, Write, Admin])
    using [AuditLog]
{
    log_stats(db);      // 调用 fn log_stats(db: Database with [Read])
    migrate(db);        // 调用 fn migrate(db: Database with [Read, Write])
    purge_deleted(db);  // 调用 fn purge(db: Database with [Admin])
}
```

内部的这三次调用都各自接收了其所需类型的子类型。

## 通过联合进行组合 {#composition-via-union}

单个能力项可以通过 `|` 组成**联合**（union），表示“满足其中任意一种能力即可”：

```verum
fn log_access(resource: Resource with [Read | Execute]) { ... }
```

`Read | Execute` 是一个单一的能力槽位，两者满足其一即可。能力列表中的联合与列出两个独立能力是不同的：

```verum
[Read | Execute]       // 一个槽位，要求二者之一
[Read, Execute]        // 两个槽位，要求两者兼备
```

:::caution{title="联合形式尚未支持编译"}

逗号分隔形式已经实现；联合形式尚未实现。`Resource with [Read, Execute]` 可以解析，而 `Resource with [Read | Execute]` 会报告 `unclosed delimiter ']'`——解析器在每个能力槽位中只读取一个标识符，遇到 `|` 便停止。这种析取形式已经存在于语法（`capability_or_expr`）中，因此这是解析器上的缺口，而非对该特性的否定决策。
在该支持落地之前，请写成逗号列表，或写成两个重载版本。

:::

## 声明精化后的类型 {#declaring-refined-types}

使用 `type` 为特定的能力衰减命名：

```verum
type DatabaseFull     is Database with [Read, Write, Admin];
type DatabaseReadOnly is Database with [Read];
type DatabaseTxScope  is Database with [Read, Write, Transaction];
```

:::note{title="能力衰减会被强制执行，且名称须为普通标识符"}
`with [...]` 是真实存在且**强制执行**的——调用被衰减掉的方法会被拒绝：

    fn f(x: FileRead) -> Unit { x.write_all("x") }
      -> error<E306>: capability violation: method `write_all` on
                     `File` requires `WriteOnly` capability

带有圆点分组的声明名（例如 `type File.Read is ...`）是不可用的：`type_def` 接受的是普通 `identifier`，而非路径（`grammar/verum.ebnf`），解析器也一致地报出 `error<E044>: expected `is` keyword in type definition`。请使用前缀而非圆点分组——如 `FileRead`、`DatabaseReadOnly`、`DbAdmin`——这也是 `core/` 与 `core-tests/` 中已经采用的写法。
:::

前缀仅仅是一种命名约定；它本身没有运行时含义。真正承载语义的是能力列表。

随后，函数边界便可以使用这个窄化后的名称：

```verum
public fn rates(db: DatabaseReadOnly) -> List<Rate> {
    db.query("SELECT ...").rows()
}

public fn migrate(db: &mut DatabaseFull)
    using [MigrationLog]
{
    with_transaction(db, |c| {
        c.execute(&"ALTER TABLE ...")?;
        Result.Ok(())
    })?;
}
```

## 与上下文系统的交互 {#interaction-with-the-context-system}

上下文（`using [...]`）与能力衰减类型（`T with [...]`）以正交方式进行组合：在 `using [...]` 中请求上下文（可选地通过 `Database.readonly()` 等上下文方法对其进行转换），并通过带类型标注的参数传入经过能力限定的值：

```verum
fn page(
    req: Request,
    db: Database with [Read],
) -> Response
    using [Logger, Analytics if cfg.feature_flag]
{
    // Logger 与条件化的 Analytics 通过 `using` 注入（依赖注入）
    // `db` 在类型层面上通过 `with [Read]` 收窄
}
```

请注意，`with [...]` 属于类型表达式限定符，无法直接在 `using [...]` 子句内部解析；若需收窄注入的上下文，请通过转换后的上下文方法（例如 `using [Database.readonly()]`）或传递带能力限定的类型参数来实现。

## 尊重能力的标准库协议 {#stdlib-protocols-that-respect-capabilities}

标准库中的协议对其能力要求进行了泛型化。常见模式如下：

```verum
type Query is protocol {
    fn run<D: Database with [Read]>(&self, db: D) -> Rows;
};

type Mutation is protocol {
    fn apply<D: Database with [Write]>(&self, db: D) -> RowsAffected;
};
```

`Mutation` 无法接受 `DatabaseReadOnly`——协议约束从根源上禁止了它。

## 边界处的能力检查 {#capability-assertion-at-call-sites}

在普通的 Verum 代码内部，能力检查纯属静态行为——函数参数类型（`db: Database with [Read, Write]`）会在编译期强制执行能力衰减，无需任何运行时宏或类型转换。

在无类型边界处（例如 FFI 句柄或外部描述符），可将边界封装在一个受检构造器中，先校验权限，再返回携带收窄后能力类型的 `Result`：

```verum
type CapabilityError is
    | MissingPermission(Text);

type RawHandle is {
    can_read:  Bool,
    can_write: Bool,
};

fn from_ffi(raw: RawHandle) -> Result<Database with [Read, Write], CapabilityError> {
    if !raw.can_read || !raw.can_write {
        return Result.Err(CapabilityError.MissingPermission("Read, Write"));
    }
    Result.Ok(Database.from_raw(raw))
}
```

一旦构造完成，静态子类型关系就会自动将该能力集合一路传递到每一个下游调用中。

## 与 `&T`、`&mut T` 及引用层级的关系 {#relationship-with-t-mut-t-and-tiers}

能力衰减独立于引用层级。你可以自由地组合它们：

```verum
fn read_rows(db: &(Database with [Read])) -> List<Row> { ... }
fn cb_tx(db: &checked mut (Database with [Read, Write, Transaction])) { ... }
```

当能力列表位于引用目标上时，请加上圆括号：`&(T with [R])`。不带括号的形式 `&T with [R]` 会解析为“指向 T 的引用，再附带 [R] 扩展”——虽然最终净效果相同，但处于两个不同的语法位置，因此推荐显式使用圆括号。

## 示例 {#examples}

### 只读文件句柄 {#read-only-file-handle}

```verum
type FileRead is File with [Read];

fn count_lines(f: FileRead) -> Int {
    f.lines().count()
    // 此处调用 f.write(...) 会导致类型错误。
}
```

### 仅管理员可执行的迁移 {#admin-only-migration}

```verum
type DbAdmin is Database with [Read, Write, Admin];

public fn migrate_v3(db: DbAdmin) using [Logger] {
    db.write("CREATE TABLE ...");
    db.write("ALTER ROLE ...");
}
```

非管理员调用方如果作用域内没有 `[Read, Write, Admin]`，甚至**连该函数的参数类型都无法写出**；能力类型将权限失败直接暴露在函数边界处。

### 最小认证安全日志器 {#minimal-auth-safe-logger}

```verum
type LoggerNoAuth is Logger with [Logging];
// 假设 Logger 可能携带 [Logging, Metrics, Config, Auth]

fn fire_and_forget(msg: Text, log: LoggerNoAuth) {
    log.info(msg);
    // log.auth_token() 会产生类型错误
}
```

## 语法 {#grammar}

```ebnf
capability_type     = path_type , 'with' , capability_list ;
capability_list     = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item     = capability_name | capability_or_expr ;
capability_or_expr  = capability_name , '|' , capability_name
                    , { '|' , capability_name } ;
capability_name     = 'Read' | 'Write' | 'ReadWrite' | 'Admin' | 'Transaction'
                    | 'Network' | 'FileSystem' | 'Query' | 'Execute'
                    | 'Logging' | 'Metrics' | 'Config' | 'Cache' | 'Auth'
                    | identifier ;
```

## 另请参阅 {#see-also}

- **[上下文系统](/zh/docs/language/context-system)** —— `using [...]`、依赖注入。
- **[引用](/zh/docs/language/references)** —— 三层引用模型。
- **[类型](/zh/docs/language/types)** —— 能力类型在类型语法中的位置。
- **[`stdlib/security`](/zh/docs/stdlib/security)** —— 具备能力感知的原语。
