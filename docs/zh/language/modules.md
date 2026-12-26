---
sidebar_position: 13
title: 模块
description: "Verum 文档：模块。"
locale: "zh"
canonicalId: "language/modules"
canonicalSha256: "d338e9cce382e97a"
slug: "/zh/docs/language/modules"
---

# 模块 {#modules}

默认情况下，Verum 的模块路径遵循目录结构：每个 `.vr` 文件是一个模块；每个包含 `mod.vr` 的目录是一个模块；导入通过 `mount` 显式进行。

## 文件即模块 {#file-module}

```
src/
├── main.vr           // 模块 `my_cog.main`（应用入口）
├── lib.vr            // 模块 `my_cog.lib`
├── util.vr           // 模块 `my_cog.util`
├── http/
│   ├── mod.vr        // 模块 `my_cog.http`
│   ├── client.vr     // 模块 `my_cog.http.client`
│   └── server.vr     // 模块 `my_cog.http.server`
```

清单中的 cog 名称提供命名空间前缀，其中的连字符会转换为下划线。除非文件名为 `mod.vr`（此时由所在目录提供模块路径），否则文件以其主干名作为模块路径段。入口函数会在其自身文件的模块中进行检查，适用与同级模块相同的可见性规则。[演练一个双文件示例](/zh/docs/getting-started/project-structure#mounting-modules)。

请在 `src/http.vr` 和 `src/http/mod.vr` 中任选一个文件定义 `my_cog.http`。如果两个文件都定义了该模块，`verum check` 和 `verum run` 会报告 `E_MODULE_PATH_COLLISION` 错误并停止执行。只保留一处定义，或将另一处移到不同的模块路径下。

显式的全限定 `module` 声明提供该文件所声明的命名空间。入口文件会在导入与协议一致性检查中一致地使用该标识。它不能替换同一已声明模块标识下的另一份已加载源码。

源码类型检查对标准库与项目代码采用相同规则。将文件置于 `core/` 下（包括带有 `mod.vr` 的目录）并不会抑制类型错误，也不会放行未解析的方法与字段。依赖项必须先解析到其声明，之后才能对其使用进行检查。单个源码文件通过检查，并不证明整个库归档文件已经完成构建与验证。

## `mount` — 导入 {#mount-import}

具名 mount 从模块中选取声明。在名为 `my-project` 的 cog 中，`mount my_project.model.{read};` 会使 model 的 `read` 函数对调用方可见。mount 一个函数时还会保留其签名中的类型；这些类型会在声明该函数的文件中（包括通过该文件自身的 mount）进行解析。调用方中的同名类型不能替代该返回类型。

用户模块会收到一个私有的隐式 `mount core.prelude.*;`。这会在入口文件以及被导入的项目模块中同时提供诸如 `Result` 等名称，但不会重新导出它们。若要为某个文件禁用隐式 mount，请直接在其模块头上方放置 `@no_implicit_prelude`：

```verum
@no_implicit_prelude
module example;

fn answer() -> Int { 42 }
```

在该模块中，显式 mount 依然有效。对于其他库声明项，请从其所属模块 mount 该声明。诸如 `mount core.*;` 这样的通配导入会请求整个根模块的导出内容，可能显著增加编译工作量。

打包后的检查器还可以解析 prelude 之外的部分公开归档常量。例如，`fn main() { print(WAL_MAGIC_LE); }` 无需 mount 即可通过检查。当依赖关系需要显式表达时，请使用具名 mount；仅查看文件的 mount 列表可能会遗漏这些环境名称。

## 可见性 {#visibility}

源码中定义的关联常量在经过导入与重命名绑定后仍保留其声明类型与可见性。导入一个类型并不会暴露其私有常量。与类型同名的局部值优先；此时成员访问使用的是该值，而非类型构造器。

每个[记录字段](/zh/docs/language/types#field-visibility)都有自己的可见性。类型别名、模块别名和工厂返回的值都保留字段原有的访问权限。`pub(in path)` 中的相对路径以声明该字段的模块为起点。

可见性修饰符作用于单个声明。`public` 与 `pub` 是等价拼写；未标注的声明默认为私有。文法还接受受限的公开形式：`internal`、`protected` 以及显式的 `private`。

当导出项到达模块访问检查器时，当前检查器会应用如下规则：

| 修饰符 | 模块访问检查器中的规则 |
|--------|------------------------|
| （无）或 `private` | 仅限定义所在模块。 |
| `pub(super)` | 仅限直接父模块；不授予同级模块或更远祖先模块的访问权限。 |
| `pub(in path)` | 指定模块及其子树。 |
| `pub(cog)` | 同一 cog 中的模块。 |
| `public` 或 `pub` | 任意模块。 |
| `internal` | 当前实现中仅限定义所在模块。 |
| `protected` | 当前实现中仅限定义所在模块。 |

**实现限制：** `internal` 在解析时是一个独立修饰符，而非 `pub(cog)` 的别名。尽管它表达了在 cog 内可见的设计意图，但模块检查器并未赋予它与 `pub(cog)` 相同的访问权限。同样地，`protected` 在此检查中也不会向子模块或实现类型授予访问权限。参见[可见性解析器](https://github.com/verum-lang/verum/blob/main/crates/verum_fast_parser/src/decl.rs)、[声明模型](https://github.com/verum-lang/verum/blob/main/crates/verum_ast/src/decl.rs)与 [`VisibilityChecker`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/visibility.rs)。

:::caution{title="导入可见性在不同编译器路径之间并不一致"}

常规的源码导出提取会保留受限声明及其访问策略。具名导入与直接通配导入会将这些策略应用于导入模块：一个 `public(cog)` 辅助函数在其 cog 内部可用，而在另一个 cog 中仍不可访问。导入某个公开函数并不会将其所在模块的私有函数引入调用方的裸名作用域。

已编译的库也会保留名义类型与类型别名的已声明作用域。`core` 下的同级模块可以通过限定路径命名一个 `public(in core)` 类型，或通过局部别名将其 mount 进来；而 `core` 之外的模块无论采用哪种拼写，都会收到可见性或导入错误。

编译器对源码 cog 依赖与跨文件模块注册采用了这种保留声明信息的提取方式。然而，另一条项目文件加载路径会把原本非公开的声明当作公开声明放入其导出表中。因此，某条路径接受了一次导入，并不意味着私有辅助函数在所有编译路径下都保持隐藏。这些都是当前的实现限制。

相关边界位于 [`extract_exports_with_policy`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/exports.rs)、[依赖与项目文件加载](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/loading.rs)以及[跨文件注册](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/cross_file.rs)。

此外，在[代码生成器](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/mod.rs)中还存在一条单独的名称解析回退路径：失败的限定查找可能会转而绑定一个裸名。`[mount-fallback]` 警告用于标识这一路径。通过该路径调用成功，并不证明所写的模块路径或其可见性得到了遵守。

:::

## 协议一致性 {#protocol-coherence}

对于任意 `implement P for T`，`P` 和 `T` 中至少有一个必须定义在提供该实现的 cog 中。这就是**孤儿规则（orphan rule）**。如果没有该规则，两个 cog 可能都会提供 `implement Display for ThirdPartyType`，下游用户将无法消除到底调用哪一个实例的歧义。

Verum 的 `CoherenceChecker` 在 `[protocols].coherence`（默认为 `strict`，另提供 `lenient` 与 `unchecked`）控制下，于编译期检查四项保证：

1. **孤儿检查（Orphan）** — 上述 `P`/`T` 同置规则。目前，不重叠的孤儿实现会报告 `[coherence]` 警告，而不是使编译失败。
2. **重叠检测（Overlap detection）** — 若两个不带 `@specialize` 的 `implement` 块可作用于同一具体类型，则在默认的 `strict` 模式下会被以 `error<E405>` 拒绝（在 `lenient` 模式下则降级为警告）。
3. **特化检查（Specialisation checking）** — `implement<T: A> P for List<T>` 与更具体的 `implement<T: A + B> P for List<T>` 构成良基层次结构；菱形重叠将被标出。
4. **跨 cog 冲突检测（Cross-cog conflict detection）** — 当两个依赖 cog 都提供了实现时，链接器会标出冲突，而不是静默择一。

如果你需要用外部协议扩展外部类型，请将该类型包装在一个新类型（newtype）中：

```verum
mount third_party.some.Foreign;
mount third_party.other.Protocol;

type MyWrapper is (Foreign);

implement Protocol for MyWrapper {
    /* ... */
}
```

## 重导出 {#re-exports}

```verum
public mount .self.internal.Tool;    // 使 `Tool` 成为本模块 API 的一部分
public mount .self.util.*;            // 重导出 `util` 中的所有公开项
```

重导出使你能够从更深层的内部结构构建出扁平的公开 API。

重导出会保留原始的名义类型标识，包括其泛型参数。在 VBC（Verum 字节码）源码编译中，命名空间 mount 或命名空间别名可以限定通过该公开 API 暴露出的类型。重命名导入不会改变类型本身，也不会将私有声明变成公开声明。即使另一个模块声明了相同的短名称，缺失或存在歧义的导出类型也会被拒绝。库元数据会在具名导入、通配导入与重导出链中保留规范的声明模块。重新加载声明时会使用这些绑定，而不是在调用方重新解析其类型名称。未解析的显式重导出不能由第二个通配导入中的同名类型替代。前文所述的特定加载器可见性限制在此依然适用。

通配导入（glob）——无论是 mount 还是重导出——都会携带目标模块的公开类型、协议、常量与自由函数：

* `mount core.prelude.*` 后调用 `range(0, 5)` —— 可行；
* `mount core.base.iterator.*` 后调用 `range(0, 5)` —— 可行；
* `mount core.text.format.*` 后调用 `println_empty()` —— 可行。

前文所述的特定加载器可见性限制在此依然适用。

## 不经 mount 直接使用名称 {#using-a-name-without-mounting-it}

全限定路径本身是一个表达式，因此可以单次使用某个名称，而完全无需将其引入当前作用域：

```verum
print(core.hash.crypto.sha256.OUTPUT_SIZE);   // 32
```

这与 `mount` 所执行的是同一种解析过程，只是仅针对这一次出现运行：模块会被加载，声明项会像使用 mount 一样被解析，但短名称**不会**在之后保留绑定。写一次 `core.a.b.NAME` 并不会让 `NAME` 在下一行可见——若需要这样，请将其 mount 进来。

当某个名称会被多次使用时，优先使用 `mount`；而当某处仅需引用一次、若写导入语句反而像文件实际上并不具备的依赖时，限定形式就能派上用场。

两种写法加载的模块相同、编译耗时也相同，因此如何选择仅关乎可读性。

```verum
mount core.base.iterator.*;

fn main() {
    let r = range(0, 5);      // 自由函数，通过通配导入进入作用域
    let e: Range<Int> = r;    // 类型亦然
}
```

固有方法（`List.push`）不是模块级名称，也绝不会由 mount 引入——它们通过其接收者访问。

## 模块级声明项 {#module-level-items}

以下声明项在模块作用域中合法：

- `type T is ...` — 类型定义。
- `fn ...` — 函数。
- `const X: T = v;` — 常量。
- `static X: T = v;` — 静态变量（`mut` 需要 `unsafe`）。
- `implement ...` — 协议实现。
- `module M { ... }` — 内联子模块。
- `extern "C" { ... }` — FFI 声明。
- `context ...` — 上下文定义。
- `mount ...` — 导入。
- `public mount ...` — 重导出。

## 循环模块 {#cyclic-modules}

允许循环 `mount`——编译器通过声明顺序推理与延迟繁饰（delayed elaboration）来消解循环。实际限制在于：循环**类型**定义需要一层间接引用（`Heap<T>` 或 `Shared<T>`）以打破无限大小的循环：

```verum
type Tree is
    | Leaf
    | Node { left: Heap<Tree>, right: Heap<Tree>, value: Int };
```

当循环无法消解时，诊断信息会包含一份基于实际依赖图生成的、按优先级排序的**破环策略**列表：

| 策略 | 编译器建议采取的做法 |
|------|----------------------|
| `ExtractInterface` | 将共享协议提升到一个双方都依赖的新模块中。 |
| `InvertDependency` | 改为传入回调或提供者，而非直接导入。 |
| `LazyInit` | 将初始化推迟到首次使用的辅助函数中。 |
| `MergeModules` | 将两个紧耦合的模块合并为一个。 |
| `MoveItems` | 迁移引发依赖边的声明项以打破循环。 |
| `RuntimeDependency` | 通过运行时分发（dyn / `@injectable`）接受该循环。 |

策略按重构复杂度从 1 到 4 排序（`MoveItems` 为 1；`LazyInit` 与 `MergeModules` 为 2；`ExtractInterface` 与 `InvertDependency` 为 3；`RuntimeDependency` 为 4），以便你选择最合适且成本最低的方案。

## 条件模块 {#conditional-modules}

模块可以通过 `@cfg` 属性进行门控；当谓词求值为 false 时，加载器会跳过受门控的模块并且完全不解析它，从而使依赖图保持最小。

```verum
@cfg(feature = "gpu")
module gpu_backend;

@cfg(target_os = "linux")
module linux_specific;

@cfg(all(feature = "async", not(runtime = "embedded")))
module async_runtime;
```

你可以借此实现可选后端、平台特定代码以及特定于运行时层级的实现，而无需 IFDEF 式的杂乱写法。

## 语言配置文件 {#language-profiles}

每个 cog 都会选择一个**配置文件（profile）**，用于约束适用的语言特性与默认验证设置。配置文件在 `Verum.toml`（同样接受历史小写文件名 `verum.toml`）的 `[language]` 节中声明，并传播到该 cog 的每个模块。

| 配置文件 | `unsafe` | 默认验证设置 | 典型目标 |
|----------|----------|--------------|----------|
| `application` | 默认禁止 | 运行时检查 + 精化类型 | 服务、CLI 工具、应用 |
| `systems` | 允许 | 运行时检查 + 精化类型 | 分配器、驱动、引擎 |
| `research` | 默认禁止 | 启用形式化验证 | 依赖类型、使用 `cubical` 与 `hott` 的重证明代码 |

裸机与无运行时目标通过独立的目标／运行时设置以及诸如 `@cfg(runtime = "embedded")` 的条件编译属性来配置，而不是作为第四种 `[language]` 配置文件值。

## 增量与并行加载 {#incremental-and-parallel-loading}

模块加载器会缓存已解析的源码；编译器分析则会单独追踪模块依赖与声明项哈希。标准库编译可以使用由 `verum stdlib precompile --threads N` 指定的有界工作池来检查相互独立的源码模块。在输出归档文件之前，所有选定的源码都必须通过检查，且最终诊断信息保留源码顺序。

这些属于不同阶段：并行加载并不意味着每一个编译器遍（pass）都会并行执行，也不代表固定的加速比。有关缓存边界、工作线程控制与性能剖析，请参阅[增量编译](/zh/docs/architecture/incremental-compilation)。

## 私有性按声明项而非按文件划分 {#privacy-is-by-item-not-by-file}

`public` 标记声明的预期导出 API。模块也必须能够解析，且声明项必须进入其导出表。关于源码导入与项目文件加载之间当前的差异，请参阅[可见性限制](#visibility)；仅靠修饰符本身并不能保证每一条限定访问路径都强制执行相同的边界。

## `cog` — 包 {#cog-the-package}

cog 是分发的基本单元。cog 在 `Verum.toml`（同样接受历史小写文件名 `verum.toml`）中描述；请参阅 **[Cog 包](/zh/docs/tooling/cog-packages)** 与 **[verum.toml 参考](/zh/docs/reference/verum-toml)**。

在限定路径中，`cog` 从当前包的根路径开始。例如，`cog.api` 指代其 `api` 项。而在值表达式中的裸 `cog` 会读取该名称的局部绑定，因此 `&cog` 会借用该局部变量。同样的区分也适用于裸 `super` 与从父模块开始的路径（例如 `super.api`）。

## 保留模块名 {#reserved-module-names}

- `core` — 内建标准库。
- `std` — 编译期 `core` 的别名。
- `meta` — 编译期标准库。
- `intrinsics` — 编译器内建原语（intrinsics）。

这些名称不可被遮蔽。

## 遮蔽与弃用警告 {#shadowing-and-deprecation-warnings}

| 错误码 | 含义 |
|--------|------|
| W001 | `PreludeShadowing` — 局部声明遮蔽了同名的 prelude 项 |
| W002 | `UnusedImport` — 导入项未被任何代码使用 |
| W003 | `GlobImportShadowing` — 两个通配 mount 引入了同一个名称 |
| W004 | `DeprecatedItem` — 导入的项带有 `@deprecated` |
| W005 | `SelfShadowing` — 定义遮蔽了外层作用域中的同名定义 |
| W006 | `ModuleNameCollision` — 同一个模块名既由文件声明又由内联模块声明 |

每个警告码都可以通过在触发警告的模块或声明项上标注 `@allow(W0NN)` 单独抑制。

## 另请参阅 {#see-also}

- **[工具链 → cog 包](/zh/docs/tooling/cog-packages)** — 模块如何映射到分发单元。
- **[参考 → verum.toml](/zh/docs/reference/verum-toml)** — 配置文件声明、特性门控与依赖语法。
- **[架构 → 增量编译](/zh/docs/architecture/incremental-compilation)** — 缓存与并行加载机制。
- **[实践指南 → 添加验证](/zh/docs/cookbook/adding-verification)** — 跨模块精化契约。
