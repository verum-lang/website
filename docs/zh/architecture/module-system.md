---
sidebar_position: 17
title: 模块系统
description: 加载器、注册表、ID 分配器、关键字规则与方法解析如何在 Verum 编译过程中协同工作。
locale: "zh"
canonicalId: "architecture/module-system"
canonicalSha256: "bd37b9d6deb31930"
slug: "/zh/docs/architecture/module-system"
---

# 模块系统 {#module-system}

模块子系统是将诸如 `core.mesh.xds.resources` 这样的点分路径解析为（a）磁盘上的具体文件，以及（b）对导入方可见的一组稳定导出项的唯一事实来源。要使这一过程正确无误，必须同时满足三个相互关联的不变量：

1. **每个模块对应唯一的规范键。** 无论通过哪种导入形式到达，给定源文件在规范化后都必须能够由唯一一个点分路径寻址。
2. **每个模块对应唯一的 `ModuleId`。** 即使多个子系统各自独立请求解析同一个模块，它们也必须对同一个数字 `ModuleId` 达成一致。
3. **每次编译对应唯一的 `ModuleRegistry`。** 注册表可以有多个*视图*（通过 `Shared<RwLock<…>>` 句柄），但其背后的状态必须是唯一的权威记录。

违反其中任何一条都会产生同一类症状：`Conflicting export: 'X' already exported from ModuleId(Y)` 警告，即同一个名称和同一个源文件在不同的 ID 下出现了两次。

## 快速开始 {#quick-start}

显式挂载 `core.collections.map.Map`，并运行一个通过 Verum 规范模块注册表解析的自包含词频统计器：

```verum
/// Explicit `mount` resolution against `core/` without hidden wildcard imports.
mount core.collections.map.Map;

fn count_words(words: &List<Text>) -> Map<Text, Int> {
    let mut counts: Map<Text, Int> = Map.new();
    let mut i = 0;
    while i < words.len() {
        let w = &words[i];
        let prev: Int = match counts.get(w) {
            Maybe.Some(n) => *n,
            Maybe.None => 0,
        };
        let next: Int = prev + 1;
        counts.insert(w.clone(), next);
        i = i + 1;
    }
    counts
}

fn main() {
    let words: List<Text> = ["cog", "mount", "cog"];
    let counts = count_words(&words);
    let key = "cog";
    assert_eq(*counts.get(&key).unwrap(), 2);
    print(f"module-system count(cog) = {*counts.get(&key).unwrap()}");
}
```

## 三个子系统 {#the-three-subsystems}

| 子系统 | Crate | 职责 |
|---|---|---|
| `ModuleLoader` | `verum_modules` | 在磁盘上查找 `.vr` 文件、解析并缓存 AST |
| `ModuleRegistry` | `verum_modules` | 拥有已加载的 `ModuleInfo` 以及 ID 分配 |
| `Session` | `verum_compiler` | 拥有权威注册表及 ID 分配器 |

每次编译都锚定在一个单一的 `Session` 上。每个加载器以及每个下游消费者（类型推断、VBC（Verum 字节码）代码生成、验证）都通过该会话的句柄进行读取。

## 规范化 —— 确保不变量 #1 {#canonicalisation-ensuring-invariant-1}

同一个文件可能会以两种点分路径形式出现：

- 源码中声明的*绝对*形式：
  `module core.mesh.xds.resources;`
- 从文件系统推导出的*相对*形式（加载器的根目录是 `core/`，因此从文件系统推导出的键是 `mesh.xds.resources`）。

两者必须解析为同一个键。在 `ModuleLoader` 和 `ModuleRegistry` 上设置 `cog_name` 即可强制执行这一点：任何首段与 cog 名称匹配的路径都会通过剥离该首段来进行规范化。`CompilationPipeline::new_core` 和 `CompilationPipeline::new` 均在会话级注册表以及从该会话派生的每个加载器上固定 `cog_name = "core"`，因此每个加载器看到的规范化规则都是相同的。

## 统一 ID 分配 —— 确保不变量 #2 和 #3 {#unified-id-allocation-ensuring-invariants-2-and-3}

`FileId` 和 `ModuleId` 的分配由 `Session` 集中拥有，从而避免独立加载器生成冲突的 ID：

- `Session` 拥有：
  - `next_file_id: Shared<AtomicU32>` —— 权威的 `FileId` 分配器。
  - 权威的 `ModuleRegistry` 句柄，该句柄拥有用于 `ModuleId` 分配的 `ModuleRegistry::next_id: Shared<AtomicU32>`。
- `ModuleLoader` 维护独立的 `next_file_id` 和 `next_module_id` 计数器，并通过 `set_file_id_allocator` 和 `set_module_id_allocator` 接受共享分配器。
- `Session::create_module_loader` 会将两个共享分配器接入它创建的每一个加载器。
- `Session::module_id_allocator()` 和 `Session::file_id_allocator()` 会将 `Shared<AtomicU32>` 句柄分发给在其他地方创建的次级加载器（例如 `CompilationPipeline::new` 中的 `lazy_resolver`）。

实践规则是：**编译期间创建的每一个 `ModuleLoader` 都必须通过 `session.create_module_loader()` 构造，或者必须通过 setter 显式挂载两个分配器**。孤立地调用 `ModuleLoader::new(path)` 会创建私有计数器，从而违反不变量 #2。

## 单一注册表而非克隆 —— 不变量 #3 {#one-registry-not-a-clone-invariant-3}

`TypeChecker::module_registry` 的类型为 `Shared<parking_lot::RwLock<ModuleRegistry>>` —— 与 `Session` 所拥有的句柄类型相同。`TypeChecker::set_module_registry` 会克隆共享句柄（一次引用计数递增），而不是克隆注册表内容，因此通过会话注册的延迟加载模块会立即对类型检查可见，而不会出现快照漂移。

## 导出去重 —— 另一半机制 {#export-deduplication-the-other-half}

在不变量 #1–#3 成立的前提下，`ExportTable::add_export` 才能正确执行去重。其规则为：

- 相同名称 + 相同种类 + 相同 `source_module` → 无操作（重新导出去重）。
- 相同名称 + 一个 `Module` 与一个非 `Module` → 非模块胜出（例如 `public module panic;` + `public mount .panic.panic;`）。
- 相同名称 + `Type` 与 `Function` + **相同** `source_module` → 同一模块内的*变体与类型命名空间冲突*。发出定向诊断信息：

  > variant constructor `Cluster` clashes with the `type Cluster` declared in the same module — variants flatten into the parent module's namespace; rename the variant or the type

- 其他情况 → **真正的**冲突。相同名称和种类但不同的 `source_module`，意味着两个确实不同的模块导出了同一个名称；导入方作用域无法消除歧义。发出诊断：

  > conflicting export: `Cluster` already exported as type from `ModuleId(N)`; both sides resolve to the same name in the importing scope — rename one or scope one behind a non-public re-export

:::caution{title="此规则未覆盖的情况"}

请按字面意思理解最后一句：*both sides resolve to the same name in the **importing scope***（双方在**导入方作用域**中都解析为同一个名称）。只有当某个导入方会出现歧义时才会触发该冲突——而不是当两个模块仅仅各自声明了相同名称时。

在一个包含三个模块的标准库上进行的检查中，其中两个模块各自声明了 `public type S`，第三个模块直接使用该裸名称而未挂载其中任何一个：烘焙（bake）过程产生了**零条**导出冲突诊断并顺利完成。声明层对此没有任何异议。

相反，问题发生在向下一层的类型表中，而且它是静默发生的。该表以*(简单名称, 种类)*二元组作为标识键——它自身的一致性检查规定，具有相同名称和种类的两个条目必须共享同一个 ID——因此两个同名的记录类型在那里并不构成冲突，而是同一个类型被注册了两次。最终哪一个声明胜出，取决于类型不同部分所采用的不同规则：ID 由最后一次声明决定，而字段布局则由首次注册决定。某个模块可能会拿到它自己的构造函数，却发射出另一个模块的字段数量。

要检查标准库各模块中重复的类型名称：

```
python3 -c "
import re,pathlib,collections
D=re.compile(r'^\s*(?:public\s+)?type\s+(?:(?:affine|linear|unique|shared)\s+)*([A-Z]\w*)\s*(?:<[^>]*>)?\s+is\b',re.M)
n=collections.Counter(m.group(1) for f in pathlib.Path('core').rglob('*.vr') for m in D.finditer(f.read_text(errors='replace')))
d={k:v for k,v in n.items() if v>1}
print(len(d),'names,',sum(d.values()),'definitions')
"
```

该模式会跳过类型名称前的可选类型修饰符（`affine`、`linear`、`unique`、`shared`），要求存在 `is` 从而排除协议关联类型声明（`type Item;`），并匹配首字母大写的类型标识符。

若两个冲突声明没有任何共同的字段名，则在代码发射点会响亮地失败，因为编译器拒绝猜测未知的字段偏移量。而共享了字段名的冲突则属于静默的那一类子集，因为该名称*确实*存在于幸存下来的布局中，只是位于错误的索引处。

:::

## AST 遍历回退时的私有性检查 {#privacy-at-ast-walk-fallback}

当在导出表回退时遍历模块 AST，`find_type_declaration_in_module` 会强制检查 `Visibility::Public`。私有声明对导入方仍然不可见，这与显式导出表保持一致，并防止对私有类型的传递性引用泄漏到导入方作用域中。

## 不变量汇总 {#invariant-summary}

| 预防的故障模式 | 根本原因 | 强制执行机制 |
|---|---|---|
| 跨不同 ID 出现 `Conflicting export: 'X' from ModuleId(N)` | 并行的 ID 分配器 | 统一的 `Session` 计数器 |
| 同一文件被注册两次 | 未规范化的 cog 前缀 | `cog_name` 剥离 |
| 解析导入的 `type X { Y }` 时出现 `type not found: Y` | 私有类型可见性泄漏 | 仅公开（Public-only）的 AST 遍历 |
| 延迟加载后类型检查器中的模块集过期 | 克隆的注册表快照 | 共享的 `RwLock<ModuleRegistry>` 句柄 |

## 公共类型名唯一性 —— 变体表契约 {#public-type-name-uniqueness-variant-table-contract}

支撑每一个和类型模式匹配的变体构造函数表是以**简单名称**而非限定路径作为键的。如果在同一个构建配置中同时激活了两个 `public type Foo is …` 声明，两者都会将各自的变体注册在同一个 `Foo` 键下；第二次注册会静默遮蔽第一次注册的变体，随后在运行时以远离重声明位置的 *"method `Foo.X` not found"* panic 形式暴露出来。

整个 `core/` 范围内有一项标准库级棘轮检查（ratchet）强制执行唯一性。该检查能感知 `@cfg`——位于互斥 `@cfg(...)` 属性（`target_os`、`target_arch`、`runtime`）背后的类型**不会**发生冲突，可以共享同一个简单名称。当确实需要在不同 cfg 变体之间提供并行实现时，请将每个实现放在各自的 `@cfg(...)` 之后，并复用同一个简单名称。

当两个实现需要在同一概念名称下使用不同类型时，`core/` 中采用如下命名规范：

  * 为更局部或非规范的实现加上**领域前缀**；覆盖范围更广的实现保留裸名称。例如：跨厂商的 `core.database.common.error.DbError` 保留 `DbError`；而 `core.database.sqlite.native.l7_api.database` 中原生 SQLite 的对应类型则成为 `SqliteApiDbError`。

  * 线协议使用**厂商前缀**：`Pg…`（Postgres）、`My…`（MySQL）。例如：`PgFrame` / `MyFrameError` / `MySimpleQueryResult`。

  * sqlite 原生类型使用**层级前缀**：高层 API 表面使用 `Sqlite…`（例如作为单元类型的 `SqliteValue`），C-API 表面使用 `SqliteApi…`（例如 `SqliteApiValue`、`SqliteApiDbError`），`sqlite3_stmt_status` / 计数器种类使用 `SqliteStat…`（例如 `SqliteStatStmtKind`）。

  * 标记类型使用**功能后缀**：事务模式标记使用 `…Mode`（`SessionMode`、`TransactionMode`、`StatementMode`）。

  * **规范名称**留给覆盖面更广的类型：`Frame` → `core.term.render.frame`（TUI 渲染 Frame，处于终端 Layer 3 的核心位置）；`core.database.postgres.wire.frame` 则成为 `PgFrame`。

## 保留关键字与参数名 {#reserved-keywords-and-parameter-names}

在 `grammar/verum.ebnf` 中，整个文法层面无条件保留的只有 **3 个核心关键字**：`let`、`fn` 和 `is`。

在**绑定和参数位置**（`let <name> = ...`、`fn f(<name>: T)` 以及模式绑定），解析器（`verum_fast_parser::pattern`）共拒绝 **54 个关键字词元**：这 **3 个核心保留关键字**（`let`、`fn`、`is`）外加 **51 个额外关键字**：

- **被 `is_reserved_keyword_token` 以 `E071` 拒绝的 45 个额外词元**：
  控制流关键字（`if`、`else`、`match`、`for`、`while`、`loop`、`return`、`break`、`continue`）、声明与修饰符关键字（`type`、`mount`、`where`、`async`、`const`、`static`、`public`、`private`、`pub`、`unsafe`、`extern`、`ffi`、`defer`、`errdefer`、`try`、`throw`、`throws`、`finally`、`affine`、`linear`、`tensor`、`decreases`）以及词法分析器保留词（`as`、`in`、`checked`、`cofix`、`coinductive`、`inductive`、`inject`、`lift`、`move`、`quote`、`typeof`、`unknown`、`view`、`with`）。在绑定位置使用其中任何一个都会发出定向诊断：

  > `'mount' is a reserved keyword and cannot be used as an identifier here — rename to \`mount_\` or similar`

- **在模式位置具有固定非绑定含义的 6 个词元**：
  `mut`、`ref`、`true`、`false`、`self` 和 `Self`。

其余上下文关键字（如 `module`、`protocol`、`implement`、`meta`、`context`、`provide`、`using`、`spawn`、`select`、`await`、`stream`、`set`、`gen`、`requires`、`ensures`、`invariant` 以及证明 DSL 关键字）在不产生歧义的情况下均允许用作绑定与参数标识符。完整的关键字分类请参阅**[参考 → 关键字](/zh/docs/reference/keywords)**。

## 模式中的字节字符串字面量 {#byte-string-literals-in-patterns}

`match buf { b"GET" => ..., b"POST" => ... }` 可直接支持：词法分析器生成 `TokenKind::ByteString`，模式解析器在 `parse_literal_pattern` 及字面量或范围分发逻辑中对其进行处理。

## 赋值目标上的智能指针自动解引用 {#smart-pointer-auto-deref-on-assignment-target}

通过智能指针接收者进行的字段赋值（例如 `g.val = 100`，其中 `g: MutexGuard<Inner>`）遵循与字段读取相同的自动解引用规则。

`assignment_target_type` 的字段分支（`crates/verum_types/src/infer/env.rs`）通过 `protocol_checker.try_find_associated_type(ty, "Target")` 沿着 `Deref.Target` 关联类型链向上查找，直到出现包含所请求字段的类型（或不再定义 `Target` 为止），最多追溯 8 跳。标准库的 `Deref`/`DerefMut` 协议声明是唯一的事实来源——没有任何硬编码的智能指针列表。引用链可以自然组合：`Shared<Mutex<T>>` → `Mutex<T>` → `T`。

## 协议方法级类型参数作用域 {#protocol-method-level-type-param-scoping}

像下面这样的协议声明：

```verum
type Iterator is protocol {
    fn map<B, F: fn(Self.Item) -> B>(self, f: F) -> MappedIter<Self, F>;
    ...
};
```

在实现（impl）注册时涉及两层泛型：

- impl 级参数（例如 `implement<T, F: fn() -> T> Iterator for OnceWith<T, F>`）
- 方法级参数（`map` 上的 `B`、`F`）

如果这两层共享同一个拼写（`F` 就是一个常见例子），则必须由三道保护机制协同配合，使它们在结构上保持截然区分：

1. **在协议注册时**，每个方法级泛型都在一个专用作用域中绑定到一个新鲜的 `TypeVar`。如果不这样做，`fn map<B, F>` 就会降级为 `Type::Named("B")` / `Type::Named("F")`，而非 `Type::Var(fresh)`——随后便无法与 impl 作用域中同名的独立引用区分开来。

2. **`ProtocolMethod.type_param_names`** 记录方法级泛型名称列表。协议定义本身的线级表示不使用它，但后续对该方法签名执行任何替换时都会读取它。

3. **`lookup_all_protocol_methods`** 在调用 `substitute_type_params` 之前，会从 impl 级的 `subst_map` 中剪除方法级名称。这可以防止以 Named 为键的 impl 级绑定捕获具有相同拼写的、以 Named 为键的方法级引用。

`generalize_ordered` 也做了类似加固：新增的 `generalize_with_vars` 变体直接接收有序的 `TypeVar` 列表，不进行基于名称的查找，适用于调用方（如 `register_impl_block`）已经同时持有 impl 级与方法级 `TypeVar` 并需要位置对齐保证的场景。

### 位置对齐重排 {#positional-alignment-reordering}

当一个 impl 声明的类型参数多于 `for_type` 所提及的参数时，多余的参数必须放在位置对齐槽位**之后**。例如：

```verum
implement<I: Iterator, B, F: fn(I.Item) -> B> Iterator for MappedIter<I, F>
```

- 声明顺序：`[I, B, F]`。
- `for_type = MappedIter<I, F>` —— 只有 2 个槽位。
- 任意调用点上的 `receiver.args.len()` = 2。

如果 `scheme.vars` 按声明顺序存储，`bind_limit = 2` 会将 `receiver.args[0]` 绑定到 `I`，并将 `receiver.args[1]` 绑定到 `B`——这完全错了：`F` 的槽位被跳过，而 `B` 被闭包类型污染。随后 `Maybe<B>` 会在 `.next()` 调用处表现为 `Maybe<fn(Int) -> Int>`，用户代码也会因误导性的“expected Int, found fn(Int) -> Int”而失败。

修复方案：在形成类型方案（scheme）时，按是否出现在 `for_type.free_vars()` 中对 impl 级 `TypeVar` 进行分区：

1. **第一块** —— 出现在 `for_type` 中的 impl `TypeVar`，按声明顺序排列。`receiver.args` 按位置绑定到此块。
2. **第二块** —— 未出现在 `for_type` 中的 impl `TypeVar`。保持自由，在实际调用期间通过约束或合一（unification）进行推断。
3. **第三块** —— 方法级 `TypeVar`（方法自身的 `<U>`）。

`impl_var_count` 存储第一块的大小——因此 `bind_limit = impl_var_count` 与 `receiver.args.len()` 保持对齐。该逻辑同时应用于 `register_impl_block_inner` 的固有（Inherent）分支与协议（Protocol）分支。

回归覆盖：`vcs/specs/L2-standard/iterator/impl_param_reorder.vr` —— `once_with(|| 5).map(|x| x*10).next()` 复现用例。

## 智能指针接收者调用协议方法 {#smart-pointer-receivers-calling-protocol-methods}

### 方法解析入口处的自动解引用级联 {#auto-deref-cascade-at-method-resolution-entry}

`infer_method_call_inner_impl` 在执行方法查找之前，会先沿接收者的 `Deref.Target` 链遍历（最多 8 跳）。一旦当前层级拥有该方法，级联便会停止——因此 `mutex.lock()` 仍然绑定到 `Mutex`，而不是内部的 `T`。当解引用产生 `Type::DynProtocol`（本质上无固定大小）时，接收者会被包装在 `&dyn ...` 中，因为动态协议必须位于引用背后才能作为有效的方法接收者。

辅助函数 `type_or_dyn_has_method` 在结构上回答“该类型在此处是否拥有该方法？”而无需对任何智能指针类型作特例处理——它会查询固有方法表、协议实现集，以及（对于动态协议）协议声明。不存在硬编码的 `Heap`/`Shared`/`MutexGuard` 列表：级联完全由标准库的 `Deref.Target` 关联类型声明驱动。

### 动态协议方法查找 {#dyn-protocol-method-lookup}

`ProtocolChecker::lookup_all_protocol_methods` 现在将 `Type::DynProtocol { bounds }` 作为一等接收者处理：当没有注册具体实现时（裸 `dyn` 总是如此），方法签名直接从每个约束协议的 `ProtocolDecl.methods` 提供。这与 `(&dyn Protocol).method(...)` 一贯的分发方式相呼应；动态协议类型如今已成为查找路径中的一等公民。

### 诊断回退 {#diagnostic-fallback}

直接的 `Heap<dyn P>.method()` 分发已通过级联及级联后解析（见下文）完整打通。保留下来的 `MethodNotFound` 提示作为安全网存在：当上游条件阻止了级联在某个特定调用点传播时，用户会得到指向显式解引用变通方案的提示，而不是毫无提示的“no method named …”：

```
error<E400>: no method named `start_span` found for type
             `Heap<dyn Tracer>`
  help: try `(&*receiver).start_span(...)` to call `start_span`
        on `dyn Tracer` directly — the auto-deref cascade should
        have reached it but did not on this call site
```

在正常情况下，针对 `Heap<dyn P>` / `Shared<dyn P>` 不再会触发此诊断；如果在输出中看到它，说明级联存在缺陷，应当提交缺陷报告。

### 级联后动态协议解析 {#post-cascade-dyn-protocol-resolution}

对于 `Heap<dyn P>` / `Shared<dyn P>`，级联最终会停在 `&dyn P` 上，但**早期**的 `DynProtocol` 分支（仅匹配裸 `DynProtocol` 接收者）在级联之前运行，如果不做后续处理，被包装的形式就会错过它。**级联后**解析镜像了这一早期分支：

1. 从 `recv_ty` 剥离一层引用（`&T`、`&checked T`、`&unsafe T`、`Ownership<T>`）。
2. 如果剥离后的类型是 `Type::DynProtocol { bounds, .. }`，则遍历 `bounds` 并从 `protocol_checker.get_method_type(protocol_name, method)` 获取该方法。
3. 对参数进行类型检查并返回该协议的方法类型。

结合级联机制，这闭合了完整的调用链：

```
Heap<dyn Tracer>       (receiver)
  ↓ Deref.Target       (stdlib protocol)
dyn Tracer             (unsized — cascade wraps)
  ↓ wrap in &
&dyn Tracer            (cascade exit)
  ↓ peel reference
dyn Tracer             (post-cascade)
  ↓ protocol_checker
Tracer.start_span      ✔ resolved
```

`type_or_dyn_has_method` 同样会剥离一层引用，从而使级联的停止条件与级联后解析器保持一致：如果 `&dyn P` 已经拥有该方法，级联便会停止，而不会徒劳地继续沿目标链向下查找。

回归覆盖：`vcs/specs/L1-core/types/dynamic/heap_dyn_dispatch.vr` 覆盖了全部三种形式——`Heap<dyn P>`、`Shared<dyn P>` 以及直接的 `&dyn P`。
