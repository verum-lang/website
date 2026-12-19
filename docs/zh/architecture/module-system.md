---
title: "模块系统"
description: "加载器、注册表与 ID 分配器如何协同工作"
locale: "zh"
canonicalId: "architecture/module-system"
canonicalSha256: "882a7b2788debb5b"
slug: "/zh/docs/architecture/module-system"
---

# 模块系统 {#module-system}

模块子系统是将诸如 `core.mesh.xds.resources` 这样的点分路径
解析为（a）磁盘上的具体文件，以及（b）对导入方可见的稳定导出项集合的
唯一事实来源。为此，必须同时满足三条相互咬合的不变量：

1. **每个模块拥有唯一的规范键。** 无论通过何种导入形式到达，
   给定的源文件在规范化之后都必须能由唯一一个点分路径寻址。
2. **每个模块拥有唯一的 `ModuleId`。** 即使多个子系统独立请求
   解析同一个模块，它们也必须对同一个数值型 `ModuleId` 达成一致。
3. **每次编译拥有唯一的 `ModuleRegistry`。** 可以存在指向注册表的
   多个*视图*（通过 `Shared<RwLock<…>>` 句柄），但其背后的状态
   必须是同一份权威记录。

违反其中任何一条都会引发同一类症状：
`Conflicting export: 'X' already exported from ModuleId(Y)` 警告，
表现为同一个名称和同一个源文件在不同 ID 下重复出现。

## 三个子系统 {#the-three-subsystems}

| 子系统 | Crate | 职责 |
|--------|-------|------|
| `ModuleLoader` | `verum_modules` | 在磁盘上查找 `.vr` 文件、解析并缓存 AST |
| `ModuleRegistry` | `verum_modules` | 持有已加载的 `ModuleInfo` 并负责 ID 分配 |
| `Session` | `verum_compiler` | 持有权威注册表与 ID 分配器 |

每次编译都锚定于单个 `Session`。每一个加载器以及每一个下游消费者
（类型推导、VBC（Verum 字节码）代码生成、验证）都通过该会话的句柄
进行读取。

## 规范化 —— 保证不变量 #1 {#canonicalisation-ensuring-invariant-1}

同一个文件可能会以两种点分路径出现：

- 源码中声明的*绝对*形式：
  `module core.mesh.xds.resources;`
- 从文件系统推导出的*相对*形式（加载器的根目录为 `core/`，
  因此文件系统推导键为 `mesh.xds.resources`）。

两者必须解析到同一个键。这正是 `ModuleLoader` 和 `ModuleRegistry` 上的
`cog_name` 所起的作用：设置该属性后，任何首段与 cog 名称匹配的路径都会
通过剥离该首段来进行规范化。`Pipeline::new_core` 和 `Pipeline::new` 都会将
整个会话的注册表以及从该会话派生的每一个加载器的 `cog_name` 固定为 `"core"`。

当设置该字段后，加载器与会话级注册表都会通过剥离首段的方式，
对首段与 cog 名称匹配的路径进行规范化。`Pipeline::new_core` 与
`Pipeline::new` 各自将 `core` 固定为会话的 cog 名称，从而保证
从会话派生的每个加载器看到的规范化规则完全一致。

## 统一 ID 分配 —— 保证不变量 #2 与 #3 {#unified-id-allocation-ensuring-invariants-2-and-3}

在完成统一之前，曾有三个单调计数器各自独立地分发
`ModuleId` 值：

- `Session::next_file_id`（一个在某些路径下还*兼作*
  `ModuleId` 的 `FileId` 计数器）
- `ModuleRegistry::next_id`
- `ModuleLoader::next_file_id`（同一个字段既充当 `FileId`
  分配器又充当 `ModuleId` 分配器——这是另一个独立缺陷）

由于三个计数器各自独立递增，由其中一个分配的 `ModuleId`
很容易与另一个计数器已分配的 `ModuleId` 发生冲突。修复方案如下：

- `Session` 持有：
  - `next_file_id: Shared<AtomicU32>` —— 权威的 `FileId`
    分配器。
  - 间接地，持有 `ModuleRegistry::next_id: Shared<AtomicU32>`
    分配器（因为 `Session` 拥有注册表句柄）。
- `ModuleLoader` 提供 `set_file_id_allocator` 与
  `set_module_id_allocator` —— 两者均为可选；一旦挂载，
  加载器便会使用共享计数器而非其本地计数器。
- `Session::create_module_loader` 会将两个分配器同时接入
  其创建的每一个加载器。
- `Session::module_id_allocator()` 与 `Session::file_id_allocator()`
  将 `Shared<AtomicU32>` 句柄分发给在其他位置创建的次级加载器
  （例如 `Pipeline::new` 的 `lazy_resolver`）。
- `ModuleLoader::next_file_id` 被拆分为两个字段：
  `next_file_id`（`FileId`）与 `next_module_id`（`ModuleId`）。
  先前的混用本身就是一处缺陷。

实践原则：**编译期间创建的每一个 `ModuleLoader`，都必须通过
`session.create_module_loader()` 构造，或者必须通过 setter 方法
手动挂载两个分配器**。仅靠 `ModuleLoader::new(path)` 绕过约束的
加载器会使用各自的私有计数器，从而破坏不变量 #2。

## 单一注册表，而非克隆 —— 不变量 #3 {#one-registry-not-a-clone-invariant-3}

`TypeChecker::set_module_registry` 过去会调用 `.read().clone()`，
将会话注册表的内容复制到第二个 `Shared<ModuleRegistry>` 中。
这两份副本随之发生状态漂移：延迟加载的模块落入了会话注册表，
而类型检查器的本地快照却保留着陈旧状态。

如今，`TypeChecker::module_registry` 字段的类型已是
`Shared<parking_lot::RwLock<ModuleRegistry>>` —— 与 `Session`
所持有的**同一**类型及**同一**句柄。`set_module_registry` 仅克隆
句柄（增加引用计数），而不克隆内容。`self.module_registry` 与
`self.session_registry` 现在都指向唯一的权威注册表。

## 导出去重 —— 另一半机制 {#export-deduplication-the-other-half}

在不变量 #1–#3 成立的前提下，`ExportTable::add_export` 即可
正确地执行去重。其规则如下：

- 同名 + 同种类 + 相同 `source_module` → 无操作（重导出去重）。
- 同名 + 一个为 `Module`、另一个为非 `Module` → 非模块项胜出
  （例如 `public module panic;` + `public mount .panic.panic;`）。
- 同名 + `Type` 与 `Function` + **相同** `source_module` →
  同一模块内的*变体与类型命名空间冲突*。
  发出针对性诊断信息：

  > variant constructor `Cluster` clashes with the `type Cluster`
  > declared in the same module — variants flatten into the
  > parent module's namespace; rename the variant or the type

- 其他情况 → **真正的**冲突。相同名称与相同种类但不同的
  `source_module`，意味着两个确实不同的模块导出了同名项；
  导入方作用域无法消歧。发出：

  > conflicting export: `Cluster` already exported as type from
  > `ModuleId(N)`; both sides resolve to the same name in the
  > importing scope — rename one or scope one behind a non-public
  > re-export

:::caution{title="该规则未覆盖的情况"}

请照字面理解最后半句：*双方在**导入方作用域**中解析为同一名称*。
冲突是在导入方会产生歧义时才抛出的——而不是两个模块仅仅声明了同名项就会报错。

在一个三模块标准库中已验证：若两个模块各自声明 `public type S`，
而第三个模块在未挂载任一模块的情况下使用裸名称，烘焙（bake）过程会发出
**零条**冲突导出诊断并顺利完成。声明层对此毫无异议。

问题实际发生在下一层的类型表中，而且是静默发生的。该表以
*(简单名称, 种类)* 二元组作为实体键——其自身的一致性检查规定
具有相同名称和种类的两个条目必须共享同一个 id——因此两个同名的记录
在那里并不构成冲突，而是同一个类型被注册了两次。最终由哪一份声明胜出，
类型的两个半边却遵循不同规则：id 由最后一次声明决定，字段布局则由
首次注册决定。某个模块可能会得到自己的构造器，却发射出另一个模块的字段数量。

要在标准库各模块间排查重复的类型名，可运行：

```
python3 -c "
import re,pathlib,collections
D=re.compile(r'^\s*(?:public\s+)?type\s+(?:(?:affine|linear|unique|shared)\s+)*([A-Z]\w*)\s*(?:<[^>]*>)?\s+is\b',re.M)
n=collections.Counter(m.group(1) for f in pathlib.Path('core').rglob('*.vr') for m in D.finditer(f.read_text(errors='replace')))
d={k:v for k,v in n.items() if v>1}
print(len(d),'names,',sum(d.values()),'definitions')
"
```

该正则表达式中有三处关键设计，在加入它们之前每一处都曾导致计数失真。
`type affine SqliteTxScope` 在关键字与名称之间插入了一个修饰符，
因此直接取下一个单词的正则会把 `affine` 统计 41 次。要求匹配 `is`
则排除了 `type Item;` —— 这是协议内部的关联类型而非类型定义 ——
否则它会以 326 次高居榜首。而将首字母限定为大写，则能彻底排除小写修饰符。

因此这是常见情形而非边缘角落。如果碰撞的两个声明没有任何共同字段名，
代码发射点会响亮地报错失败——`FIELD-GUESS-HARD-1` 会拒绝猜测偏移量。
而共享了某字段名的碰撞则属于静默出错的子集，因为该名称*确实*存在于
幸存布局中，只是位于错误的索引位置。

:::

## AST 遍历回退时的可见性检查 {#privacy-at-ast-walk-fallback}

`find_type_declaration_in_module` 过去仅按名称匹配遍历模块 AST，
而忽略了可见性。因此，当导入方的导出表遗漏该条目时，私有类型会
泄漏给导入方，随后导入方会尝试在自己（错误的）作用域中解析该
私有类型的传递类型依赖——进而产生误导性的 `"type not found: X"` 错误。

如今该检查会遵守 `Visibility::Public`：私有声明对导入方不可见，
与显式导出表保持一致。

## 已消除的故障模式 {#failure-modes-we-no-longer-see}

| 观测到的症状 | 根本原因 | 修复措施 |
|--------------|----------|----------|
| `Conflicting export: 'X' from ModuleId(N)`（多个不同的 N） | 并行 ID 分配器 | 统一计数器 |
| 同一文件被注册两次 | 路径规范化遗漏 | `cog_name` 剥离 |
| 解析导入的 `type X { Y }` 时报 `type not found: Y` | 私有类型泄漏 | 仅限公共可见性的 AST 遍历 |
| 延迟加载后类型检查器看到陈旧模块集 | 注册表克隆漂移 | 共享句柄去重 |

## 公共类型名唯一性 —— 变体表契约 {#public-type-name-uniqueness-variant-table-contract}

支撑每一次和类型模式匹配的变体构造器表，是按**简单名称**而非
限定路径进行索引的。在同一构建配置下同时激活的两个
`public type Foo is …` 声明，会将其变体注册在同一个 `Foo` 键下；
第二次注册会静默遮蔽第一次注册的变体，随后在远离重声明位置的
运行时表现为 *“method `Foo.X` not found”* 的 panic。

一项覆盖全标准库的棘轮检查（ratchet）在 `core/` 范围内强制要求唯一性。
该检查能感知 `@cfg`——位于互斥 `@cfg(...)` 属性（`target_os`、
`target_arch`、`runtime`）背后的类型**不会**发生碰撞，可以共享同一个
简单名称。当跨 cfg 变体确实需要并行实现时，请将各自置于独立的
`@cfg(...)` 之后并复用相同的简单名称。

当两个实现需要在同一概念名称下拥有不同类型时，`core/` 采用以下
命名规范：

  * **域前缀**：为更局部、非规范的实现添加域前缀；覆盖面更广的
    实现保留裸名称。示例：跨厂商的 `core.database.common.error.DbError`
    保留 `DbError`；而 `core.database.sqlite.native.l7_api.database` 中
    原生 SQLite 的版本则命名为 `SqliteApiDbError`。

  * **厂商前缀**：用于线协议（wire protocol）：`Pg…`（Postgres）、
    `My…`（MySQL）。示例：`PgFrame` / `MyFrameError` /
    `MySimpleQueryResult`。

  * **层级前缀**：用于 sqlite 原生类型：
    `Sqlite…` 用于高层 API 界面（例如 `SqliteValue`——
    单元格类型），`SqliteApi…` 用于 C-API 界面
    （例如 `SqliteApiValue`、`SqliteApiDbError`），
    `SqliteStat…` 用于 `sqlite3_stmt_status` / 计数器种类
    （例如 `SqliteStatStmtKind`）。

  * **功能后缀**：用于标记类型：事务模式标记使用 `…Mode`
    （`SessionMode`、`TransactionMode`、`StatementMode`）。

  * **规范名称**：保留给适用范围更广的类型：
    `Frame` → `core.term.render.frame`（终端第 3 层的核心 TUI 渲染
    Frame）；`core.database.postgres.wire.frame` 则改为 `PgFrame`。

## 保留关键字与参数名 {#reserved-keywords-and-parameter-names}

此前：使用关键字作为参数名（`fn f(mount: Text)`、
`fn f(fn: Int)`）只会产生一条泛化的 `expected pattern` 解析错误。

现在，解析器的词法分析器拥有统一的 `is_reserved_keyword_token`
检查；任何出现在需要标识符位置的关键字都会发出：

> 'mount' cannot be used as an identifier here — rename to
> `mount_` or similar

Verum 仅无条件保留三个词：`let`、`fn`、`is`
（见 `grammar/verum.ebnf` 中的 "Reserved"）。其余所有词——`type`、`match`、
`mount`、`where`、控制流关键字以及 109 词清单中的其他词——都是**上下文相关**的：
在语法期待它们的上下文中作为关键字，在其他位置则作为普通标识符。
仅当在特定位置接受上下文关键字会产生歧义时，解析器的标识符位置检查
才会拒绝它，并给出上述诊断信息。

## 模式中的字节字符串字面量 {#byte-string-literals-in-patterns}

`match buf { b"GET" => ..., b"POST" => ... }` —— 此前会在
模式解析器中因 `expected pattern` 而报错。词法分析器早已生成
`TokenKind::ByteString`；如今解析器在 `parse_literal_pattern`
与字面量/范围分派中均已接受该记号。

## 赋值目标上的智能指针自动解引用 {#smart-pointer-auto-deref-on-assignment-target}

当 `g: MutexGuard<Inner>` 时，`g.val = 100` 过去会失败并提示
`"field 'val' not found in type 'MutexGuard'"`。读取模式下的字段访问
（`let x: Int = g.val`）早已能够自动解引用智能指针接收者，而赋值模式尚未支持。

如今 `check_expr_assignment_target` 的 `Field` 分支会通过
`protocol_checker.try_find_associated_type(ty, "Target")` 沿
`Deref::Target` 链逐层步进，直到找到包含目标字段的类型（或不再
定义更深层的 `Target`）。步进深度上限为 8 跳。标准库的
`Deref`/`DerefMut` 协议声明是唯一的事实来源——没有任何硬编码的
智能指针列表。解引用链自然组合：`Shared<Mutex<T>>` → `Mutex<T>` → `T`。

## 协议方法级类型参数作用域 {#protocol-method-level-type-param-scoping}

诸如以下声明的协议：

```verum
type Iterator is protocol {
    fn map<B, F: fn(Self.Item) -> B>(self, f: F) -> MappedIter<Self, F>;
    ...
}
```

在 impl 注册时会涉及两层泛型：

- impl 级参数（例如 `implement<T, F: fn() -> T> Iterator for OnceWith<T, F>`）
- 方法级参数（`map` 上的 `B`、`F`）

如果两层恰好使用了相同的拼写（`F` 便是常见例子），
则需要三道守卫协同工作以在结构上将它们区分开来：

1. **在协议注册阶段**，每个方法级泛型都在独立作用域中
   绑定到一个全新的 `TypeVar`。否则
   `fn map<B, F>` 会降阶为 `Type::Named("B")` / `Type::Named("F")`，
   而非 `Type::Var(fresh)` —— 进而无法与 impl 作用域中同名的
   自由引用区分开。

2. **`ProtocolMethod.type_param_names`** 记录了方法级泛型
   名称列表。它在协议定义本身的线级表示中并不使用，
   但会在后续对该方法签名执行任何替换操作时被读取。

3. **`lookup_all_protocol_methods`** 在调用
   `substitute_type_params` 之前，会从 impl 级的 `subst_map`
   中裁剪掉方法级名称。这可以防止以 `Named` 为键的 impl 级绑定
   捕获同名的方法级 `Named` 引用。

`generalize_ordered` 也做了相应加固：新增的
`generalize_with_vars` 变体直接接收有序的 `TypeVar` 列表
而不做基于名称的查找，专用于调用方（如 `register_impl_block`）
已经同时持有 impl 级与方法级 `TypeVar` 且需要位置对齐保证的场景。

### 位置对齐重排 {#positional-alignment-reordering}

当 impl 声明的类型参数多于 `for_type` 中实际提及的数量时，
多余的参数必须放置在位置对齐槽位**之后**。例如：

```verum
implement<I: Iterator, B, F: fn(I.Item) -> B> Iterator for MappedIter<I, F>
```

- 声明顺序：`[I, B, F]`。
- `for_type = MappedIter<I, F>` —— 仅占 2 个槽位。
- 在任意调用点处 `receiver.args.len() = 2`。

若 `scheme.vars` 按声明顺序存储，`bind_limit = 2` 会将
`receiver.args[0]` 绑定到 `I`、将 `receiver.args[1]` 绑定到 `B` ——
这完全错了：`F` 的槽位被跳过，而 `B` 被闭包类型污染。
随后 `Maybe<B>` 在调用 `.next()` 时表现为
`Maybe<fn(Int) -> Int>`，用户代码则会因误导性的
`"expected Int, found fn(Int) -> Int"` 而失败。

修复方案：在生成类型方案（scheme）时，根据 impl 级 `TypeVar`
是否出现在 `for_type.free_vars()` 中将其划分为三段：

1. **第一段** —— 出现在 `for_type` 中的 impl `TypeVar`，
   按声明顺序排列。`receiver.args` 按位置绑定于此。
2. **第二段** —— 未出现在 `for_type` 中的 impl `TypeVar`。
   保持自由，在实际调用期间由约束或合一（unification）推导得出。
3. **第三段** —— 方法级 `TypeVar`（方法自身的 `<U>`）。

`impl_var_count` 保存第一段的大小——因此
`bind_limit = impl_var_count` 与 `receiver.args.len()` 严格对齐。
该规则同时应用于 `register_impl_block_inner` 的固有实现（Inherent）
与协议实现（Protocol）两个分支。

回归测试覆盖：
`vcs/specs/L2-standard/iterator/impl_param_reorder.vr` —— 即
`once_with(|| 5).map(|x| x*10).next()` 复现用例。

## 调用协议方法的智能指针接收者 {#smart-pointer-receivers-calling-protocol-methods}

### 方法解析入口处的自动解引用级联 {#auto-deref-cascade-at-method-resolution-entry}

如今 `infer_method_call_inner_impl` 在执行方法查找前会先沿接收者的
`Deref::Target` 链步进（上限 8 跳）。一旦当前层级拥有该方法，
级联便会停止——因此 `mutex.lock()` 仍绑定到 `Mutex`，而非内部的
`T`。当解引用产生一个 `Type::DynProtocol`（本质上是非定长类型）时，
接收者会被包装为 `&dyn ...`，因为动态协议必须位于引用之后才能作为
有效的方法接收者。

辅助函数 `type_or_dyn_has_method` 在结构上回答“该类型在此处是否
拥有该方法？”，而不对任何智能指针类型做特例处理——它直接查询
固有方法表、协议实现集，以及（对于动态协议）协议声明本身。
没有任何硬编码的 `Heap`/`Shared`/`MutexGuard` 列表：整个级联完全由
标准库的 `Deref::Target` 关联类型声明驱动。

### 动态协议方法查找 {#dyn-protocol-method-lookup}

`ProtocolChecker::lookup_all_protocol_methods` 现已将
`Type::DynProtocol { bounds }` 作为一等接收者处理：当未注册具体实现时
（裸 `dyn` 始终如此），方法签名直接从各个约束协议的
`ProtocolDecl.methods` 提供。这与 `(&dyn Protocol).method(...)`
一贯的分派方式保持一致；动态协议类型如今在查找路径中成为了一等公民。

### 诊断回退 {#diagnostic-fallback}

`Heap<dyn P>.method()` 的直接分派已通过级联与级联后解析（见下文）
完整打通。保留下来的 `MethodNotFound` 提示仅作为安全网：当上游某些条件
阻止级联在特定调用点传播时，用户会得到指向显式解引用变通写法的提示，
而非冷冰冰的 `"no method named …"`：

```
error<E400>: no method named `start_span` found for type
             `Heap<dyn Tracer>`
  help: try `(&*receiver).start_span(...)` to call `start_span`
        on `dyn Tracer` directly — the auto-deref cascade should
        have reached it but did not on this call site
```

在正常情况下，该诊断不会再因 `Heap<dyn P>` / `Shared<dyn P>` 触发；
若它出现在输出中，则说明级联逻辑存在缺陷，应当提交报告。

### 级联后动态协议解析 {#post-cascade-dyn-protocol-resolution}

级联针对 `Heap<dyn P>` / `Shared<dyn P>` 最终会落在 `&dyn P` 上，
但**前置**的 `DynProtocol` 分支（仅匹配裸 `DynProtocol` 接收者）
运行在级联之前，因此包装形式原本会错过该分支。为此引入了与
前置分支镜像对称的**级联后**解析：

1. 从 `recv_ty` 剥离一层引用（`&T`、`&checked T`、`&unsafe T`、
   `Ownership<T>`）。
2. 若剥离后的类型为 `Type::DynProtocol { bounds, .. }`，
   则遍历 `bounds`，并通过
   `protocol_checker.get_method_type(protocol_name, method)` 提供方法签名。
3. 对实参进行类型检查，并返回该协议的方法类型。

结合级联机制，完整链路由此闭合：

```
Heap<dyn Tracer>       (接收者)
  ↓ Deref::Target      (标准库协议)
dyn Tracer             (非定长 —— 级联执行包装)
  ↓ 包装为 &
&dyn Tracer            (级联出口)
  ↓ 剥离引用
dyn Tracer             (级联后解析)
  ↓ protocol_checker
Tracer::start_span     ✔ 已解析
```

`type_or_dyn_has_method` 同样会剥离一层引用，从而使级联的终止条件
与级联后解析器保持一致：只要 `&dyn P` 已经拥有该方法，级联便会停止，
而不会徒劳地继续沿目标链向下步进。

回归测试覆盖：
`vcs/specs/L1-core/types/dynamic/heap_dyn_dispatch.vr` 覆盖了
全部三种形式——`Heap<dyn P>`、`Shared<dyn P>` 以及直接的 `&dyn P`。
