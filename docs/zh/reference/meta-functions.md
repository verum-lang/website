---
sidebar_position: 9
title: 元函数
description: "`@` 前缀编译期函数的完整注册表。"
locale: "zh"
canonicalId: "reference/meta-functions"
canonicalSha256: "f07059fd05e73d0b"
slug: "/zh/docs/reference/meta-functions"
---

# 元函数 {#meta-functions}

Verum 一致地使用 `@` 前缀表示**编译期**构造：属性（`@derive(Debug)`）、用户定义宏（`@sql_query("...")`），以及本文档介绍的一组编译器内置**元函数（meta functions）**。语言中任何地方都不存在 Rust 风格的 `!` 后缀。

每个元函数：

- 在**编译期**而非运行时执行。
- 具有**零运行时开销**——其结果会直接折叠进输出中。
- 可以出现在**任何预期表达式的位置**（其中一部分也可出现在属性位置）。

文法：

```ebnf
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

:::info{title="超出该产生式的名称会怎样"}

上述产生式是文法中的枚举列表。编译器识别的范围更广——包括数值家族（`@abs`、`@sqrt`、`@min`、`@max`、`@clamp`、`@pow` 等）、后端底层通道（`@intrinsic`、`@vbc`、`@asm`）以及少量运行时辅助项——并且**所有不被识别的名称都会在调用处按名称被拒绝。**

```verum
let v = @zzznotathing(1);
// error<E0410>: unknown meta-function `@zzznotathing`: no compiler builtin
//               and no `meta` declaration of that name is in scope
```

参数个数与参数类型同样会接受检查：

```verum
@abs(1, 2, 3)   // error<E0443>: `@abs` takes exactly 1 argument, but 3 were given
@abs()          // error<E0443>: `@abs` takes exactly 1 argument, but 0 were given
@sqrt("text")   // error<E0444>: `@sqrt` argument 1 must be a number, but it is `Text`
```

语言保留但编译器尚未实现降级（lowering）的名称同样会被拒绝，并说明属于这两种情况中的哪一种：

```verum
@type_name(Int)
// error<E0442>: `@type_name` is not implemented: the grammar's
//               `meta_function_name` production lists it, but no lowering
//               exists, so the call has no value to produce
```

:::

:::note{title="它过去的行为，以及为何这一改动至关重要"}

在此问题修复之前，上述四个调用都不会中止构建。解析器只发出 `warning<E0410>: unknown meta-function`，该表达式取类型为 `Unit`，而调用会被降级为 `nil`。

`nil` 与合法结果无法区分，因此只有在 `Unit` 恰好不匹配时失败才会显式暴露：

```verum
const REV: Text = @project_git_revision();
// warning: unknown meta-function `@project_git_revision`
// error<E400>: Type mismatch: expected 'Text', found 'Unit'
```

这还只是会报错的一半。沉默的那一半甚至连第二行报错都没有——在*语句*位置，`Unit` 恰好就是该位置所需类型，因此不会产生任何不匹配，也不会报告任何错误：

```verum
// Open-coded Linux syscalls for yielding the current thread:
@cfg(target_arch = "x86_64")  { @syscall(24); }
@cfg(target_arch = "aarch64") { @syscall(124); }
// warning: unknown meta-function `@syscall`
// ……此外没有任何其他信息。两个分支都编译为空，于是调用 yield_now 的
// 自旋循环永远不会让出调度器——没有崩溃、没有错误返回值，也没有任何人会读的诊断。
```

同样的沉默还让 `File.size()` 失去了结果：`core/io/file.vr` 使用 `@zeroed()` 构造 `fstat(2)` 缓冲区，而 `@zeroed()` 并不是一个元函数，于是传给 FFI 的缓冲区成了一个零字节对象。

:::

下文标有**尚未可调用**的小节正处于这种状态：编译器中已实现该内置函数，但尚无语法拼写能够触达它。如今调用这类名称会报错并指出该名称，而不再静默得到 `nil`。

:::

## 求值与诊断 {#evaluation-and-diagnostics}

### `@const(expr)` {#const-expr}

强制在编译期对表达式求值。当编译器在要求常量的上下文（例如数组大小、精化类型）中未能自动常量折叠某个调用时非常有用。

```verum
const MAX_WINDOW: Int = @const(compute_max_window(128, 16));

type Buffer is [Byte; @const(max_size())];
```

`@const` 只能应用于*语义上*纯洁（pure）且仅凭编译期输入即可求值的表达式。读取状态（`&mut`、IO、时钟计数器）的调用会导致编译错误。

### `@error("msg")` {#error-msg}

发出带有给定消息的编译期错误并中止编译。

```verum
@cfg(target_endian = "big")
@error("verum_foo requires little-endian");
```

常在 `@cfg(...)` 条件下使用，以阻止不受支持的构建。

### `@warning("msg")` {#warning-msg}

发出编译期警告，但继续编译。该消息会以 `[W]` 标记出现在 `verum build` 输出中。

```verum
@warning("Deprecated: use the new API");
```

## Token 操作 {#token-manipulation}

### `@stringify(tokens)` {#stringify-tokens}

接收任意词法记号（token），并将其源码形式作为 `Text` 字面量原样返回（空白符会被规范化）。

```verum
let lhs = @stringify(x + 2 * y);       // "x + 2 * y"
```

主要用于在宏内部生成可读的错误消息。

### `@concat(a, b, ...)` {#concat-a-b}

在编译期将其参数（均为字面量）拼接为单个 `Text`、`Ident` 或整数。

```verum
const GREETING: Text = @concat("Hello, ", "world!");
```

用于在宏内部合成新的标识符：

```verum
meta fn getter(name: ident) -> TokenStream {
    let g = @concat("get_", name);
    quote { fn $g(&self) -> Self.$name { self.$name } }
}
```

## 构建配置 {#build-configuration}

### `@cfg(condition)` {#cfg-condition}

求值一个**编译期**配置谓词。返回 `Bool`。

条件可以检查：

- 构建特性标志： `@cfg(feature = "async")`
- 目标平台：     `@cfg(target_os = "linux")`
- 构建配置：     `@cfg(profile = "release")`
- 组合条件：     `@cfg(all(unix, feature = "foo"))`
- 取反条件：     `@cfg(not(windows))`
- 任一条件：     `@cfg(any(debug, test))`

```verum
fn handle(duration: Int) {
    if @cfg(feature = "metrics") {
        record_metric("request", duration);
    }
}

// 编译期分支——死代码会被消除：
@cfg(target_os = "linux")
type Backend is EpollBackend;
@cfg(target_os = "macos")
type Backend is KqueueBackend;
```

作为属性使用时，`@cfg` 会筛选其所标注的声明。将其置于文件的 `module` 头部即可筛选整个文件；置于 `mount` 上的条件仅筛选该导入。筛选使用编译目标信息，包括收集签名以及编译增量函数体时。未激活的父节点无法启用子节点，且格式错误的模块条件即使出现在求值为假的条件下之后也仍会报错。

完整形式的 `@cfg` 条件请参阅 [reference/attribute-registry](/zh/docs/reference/attribute-registry)。

## 源码位置 {#source-location}

这些元函数**不带参数**，返回调用点的位置信息。

:::caution{title="`@line()` 与 `@column()` 返回 0，而 `@file()` 返回模块"}

基于已发布编译器的实测结果：`@line()` 与 `@column()` 在任何位置都返回 **0**，而 `@file()` 返回外围函数的模块前缀而非文件路径。代码生成并未为该调用携带源码位置，这三个函数背后的访问器在自身函数体中标注为 `Placeholder`。

下方的签名属于契约；返回值尚未达到契约所承诺的水平。将其记录在此处而非变更日志中，是因为记录 `@line()` 日志并看到 `0` 的读者需要知道这是编译器所致，而非自己的程序问题。

`@module()` 与 `@function()` 可以正确返回。

:::

### `@file()` {#file}

以 `Text` 形式返回源文件路径。

```verum
print(f"logged from {@file()}");       // logged from src/foo.vr
```

### `@line()` {#line}

以 `Int` 形式返回源码行号。

```verum
print(f"at line {@line()}");           // at line 42
```

### `@column()` {#column}

以 `Int` 形式返回列号（从 1 开始）。

### `@module()` {#module}

以 `Text` 形式返回当前模块的点分路径。

```verum
@module()   // "crate.net.server"
```

### `@function()` {#function}

以 `Text` 形式返回当前函数的名称。

```verum
fn handle(req: Request) -> Response {
    log(@function(), req);   // "handle"
    ...
}
```

## 数值运算 {#numeric}

十三个数值元函数各自折叠为单条 VBC（Verum 字节码）指令。它们不在文法的 `meta_function_name` 产生式中——它们通过允许任意路径的 `meta_call` 进入表达式位置——但编译器实现了其中每一个。

`@abs`、`@min`、`@max`、`@clamp` 和 `@pow` 在 `Ord` 上是多态的，因此整数参数返回整数结果。其余均为浮点输入、浮点输出。

```verum
@abs(0 - 5)          // 5
@min(3, 7)           // 3
@max(3, 7)           // 7
@clamp(9, 1, 5)      // 5
@pow(2, 3)           // 8

@sqrt(4.0)           // 2.0
@floor(1.7)          // 1.0
@ceil(1.2)           // 2.0
@round(1.5)          // 2.0
@sin(x) @cos(x) @tan(x) @log(x) @exp(x)
```

多态返回类型使得常见写法自然成立——在 `Int` 上的动态规划递推仍保持为 `Int`：

```verum
dp[i][j] = @max(dp[i - 1][j], dp[i][j - 1]);
```

每个名称的参数个数是固定的且会接受检查：`@pow(2)` 和 `@clamp(9, 1)` 会报错，而不是静默使用默认参数。

元函数不能作为值传递——`integrate(@sin, a, b, n)` 会被拒绝。请将其包装在 lambda 中，诊断信息也会提示你这一点：

```verum
integrate(|x| @sin(x), 0.0, 3.14159265, 100000)
```

零参数名称是例外，因为对它们而言裸写形式*就是*调用：`@file` 与 `@file()` 含义相同。

## 类型自省 {#type-introspection}

:::caution{title="尚未可调用"}

本节中的每一个名称均**已被保留并被拒绝**。编译器认识它们——它们位于文法自身的 `meta_function_name` 产生式中——但尚未对其中任何一个实现降级（lowering），因为降级需要把类型检查器对参数的视图一路传入代码生成阶段，而该路径目前尚未建立。

```verum
@type_name(Int)
// error<E0442>: `@type_name` is not implemented: the grammar's
//               `meta_function_name` production lists it, but no lowering
//               exists, so the call has no value to produce
```

下文签名描述了预期行为，是实现必须满足的契约。在此之前，指名拒绝是诚实的回应——它们过去曾静默求值为 `nil`。

:::

编译期类型自省让宏可以检查类型结构。所有这些函数都返回用于 `meta fn` 函数体内部的编译期值。

### `@type_name<T>()` {#typename}

以 `Text` 形式返回 `T` 的规范名称。等价于 `T.name`（参阅 [类型属性](/zh/docs/language/type-properties)）。

```verum
@type_name<User>()            // "crate.models.User"
@type_name<List<Int>>()       // "core.collections.List<core.base.Int>"
```

### `@type_of(expr)` {#typeof-expr}

以编译期类型值形式返回 `expr` 的类型。

```verum
let t = @type_of(user.email);       // Text
if @is_struct(@type_of(x)) { ... }
```

### `@type_fields<T>()` {#typefields}

返回描述 `T` 各字段（名称、类型、偏移量、属性）的编译期 `List<FieldDescriptor>`。

```verum
meta fn describe<T>() {
    for field in @type_fields<T>() {
        @println(f"  {field.name}: {field.type_name}");
    }
}
```

### `@field_access<T>(instance, field_name)` {#fieldaccess-instance-fieldname}

生成一个在类型为 `T` 的值上访问指定字段的表达式。等价于 `instance.field_name`，但可在宏内部于编译期计算。

### `@fields_of<T>()` {#fieldsof}

按声明顺序以编译期 `List<Text>` 形式返回 `T` 的字段名称。适用于记录类型与类元组类型。

### `@variants_of<T>()` {#variantsof}

以编译期 `List<Text>` 形式返回变体（和类型）类型的各个变体名称。

```verum
type Event is Click | Keypress | Tick;

const NAMES: List<Text> = @variants_of<Event>();   // ["Click", "Keypress", "Tick"]
```

### `@is_struct<T>()` {#isstruct}

`T` 是否为记录类型？在编译期返回 `Bool`。

### `@is_enum<T>()` {#isenum}

`T` 是否为变体（和类型）类型？

### `@is_tuple<T>()` {#istuple}

`T` 是否为元组类型？

### `@implements(T, P)` {#implements-t-p}

`T` 是否实现了协议 `P`？

```verum
meta fn debug_if_possible<T>(x: T) {
    if @implements(T, Debug) {
        @println("{x:?}");
    } else {
        @println("<{@type_name<T>()}>");
    }
}
```

## 构建资产嵌入 {#build-asset-embedding}

:::caution{title="尚未可调用"}

`@embed`、`@embed_glob` 与 `@codegen` 已在编译器的内置函数注册表中实现，但尚无 `@` 拼写能够触达它们：按如下写法调用会发出 `E0410` 警告并求值为 `Unit`。本节描述的行为属于设计规范；请将代码块视为预期接口，而非可运行的示例。

这两点只需各运行一条命令即可验证，无需轻信文字：

```
grep -c '"embed"'  crates/verum_compiler/src/meta/builtins/build_assets.rs
grep -rc '"@embed"' crates/ --include='*.rs'     # 0 —— 带印记符的形式
```

第一条能找到注册项；第二条找不到任何结果。
:::

编译期文件加载被沙箱隔离在 `BuildAssets` 上下文之后。所有路径均受限于项目根目录及已配置的资产目录——绝对路径与 `..` 遍历会被元错误（meta error）拒绝。

### `@embed(path)` — 文件字节字面量 {#embed-path-file-bytes-literal}

加载位于 `path`（相对于项目根目录）的文件，并将其字节作为 `Bytes` 常量替换到 AST 中。等价于在 `meta fn` 内部调用 `include_bytes(path)`，但拼写为属性风格的宏调用，以便自然地与常量声明组合。

```verum
const ICON: Bytes = @embed("assets/icon.png");
const FONT: Bytes = @embed("fonts/Inter-Regular.ttf");
```

该宏调用在编译期求值；得到的字节会直接烘焙进二进制文件中。路径遍历（`..`）与绝对路径会产生编译错误，而不会触及文件系统。

### `@embed_glob(pattern)` — 多文件匹配字节字面量 {#embedglob-pattern-match-many-bytes-literal}

遍历项目目录树，并以相对路径为键，以 `List<(Text, Bytes)>` 形式返回所有匹配该模式的文件。

```verum
// assets/icons/ 的直接子文件
const ICONS: List<(Text, Bytes)> = @embed_glob("assets/icons/*.png");

// assets/ 下任意深度的所有 PNG 文件
const ALL_IMAGES: List<(Text, Bytes)> = @embed_glob("assets/**/*.png");

// 项目中任意深度的所有文件
const ALL_FILES: List<(Text, Bytes)> = @embed_glob("**");
```

模式语法：

| 记号    | 含义 |
|---------|------|
| `*`     | 单个路径分量内的零个或多个字符（不跨越 `/`） |
| `?`     | 单个路径分量内的恰好一个字符 |
| `**`    | 零个或多个路径分量——递归下降匹配。必须是独立分量（`a**b` 会被拒绝） |
| literal | 字面量精确匹配 |

输出按相对路径的字典序排序，因此无论底层 `readdir` 顺序如何，生成的字节码在各平台上都可复现。遍历深度上限为 64 层，以防止符号链接环耗尽栈空间。

沙箱机制：绝对路径与 `..` 遍历在文件系统遍历开始前即被拒绝；跨越项目根目录的符号链接会被逐文件 `resolve_path` 预检查拒绝。

### `include_bytes(path)` — meta-fn 形式 {#includebytes-path-meta-fn-form}

```verum
meta fn embed_icon(name: Text) -> Bytes using [BuildAssets] {
    let path = text_concat("icons/", name, ".png");
    include_bytes(path)
}
```

与 `@embed` 共用同一个分派器；选择更适合上下文代码的形式即可。当路径需要动态计算（循环、基于 cog 信息的前缀等）时，`meta fn` 形式是合适之选；对于字面量常量声明，则适合使用 `@embed`。

### `load_text(path)` / `include_str(path)` — UTF-8 文本 {#loadtext-path-includestr-path-utf-8-text}

以 `Text` 而非 `Bytes` 形式读取文件。两个名称注册到同一分派器；选择在调用点更易读的写法即可。

```verum
meta fn load_template(name: Text) -> Text using [BuildAssets] {
    let path = text_concat("templates/", name, ".html");
    include_str(path)
}
```

### `@codegen(path)` / `load_toml(path)` — 声明式规范解析 {#codegen-path-loadtoml-path-declarative-spec-parsing}

在编译期解析 TOML 文档，并将其提升为 `Map<Text, Any>` 供下游 `meta fn` 消费。这是用户 `meta fn` 调用 `@codegen` 的 MVP 基础：一旦 `meta fn` 能够以 `Map` 形式接收解析后的规范，就能根据数据构建所需的任何声明——由 schema 表生成记录类型、由系统调用列表生成内联原语存根（intrinsic stub）、由配置文件生成查找表。

```verum
const SPEC: Map<Text, Any> = @codegen("schemas/users.toml");
// SPEC["table"]   == Text("users")
// SPEC["columns"] == Array([Map{name=..., kind=...}, ...])
```

| TOML 形态           | `MetaValue` 形态                 |
|---------------------|----------------------------------|
| string              | `Text`                           |
| integer             | `Int`                            |
| float               | `Float`                          |
| boolean             | `Bool`                           |
| datetime (RFC 3339) | `Text`（Display 形式）           |
| array               | `Array<MetaValue>`               |
| table               | `Map<Text, MetaValue>`           |

根文档**必须**是顶层表（table）。裸值（`name = "x"` 是含有一个键的表，但将 `[42, 43]` 作为整个文档则不是）会被拒绝并给出清晰诊断。

`load_toml`（函数调用形式）与 `codegen`（宏调用属性形式）解析到同一个分派器；选择在调用点更易读的形式即可。两者均继承标准的 `BuildAssets` 沙箱：绝对路径、`..` 遍历以及跨越项目根目录的符号链接都会在触及文件系统前失败。

### 资产查询 {#asset-queries}

| 函数                    | 签名                                                 | 说明                              |
|-------------------------|------------------------------------------------------|-----------------------------------|
| `asset_exists(path)`    | `(Text) -> Bool`                                     | 若文件存在则为真                  | 尚未可调用 |
| `asset_list_dir(path)`  | `(Text) -> List<Text>`                               | 列出目录条目                      | 尚未可调用 |
| `asset_metadata(path)`  | `(Text) -> (UInt, UInt, Bool, Bool, Bool)`           | 大小、mtime 纳秒、是否目录/文件/符号链接 | 尚未可调用 |

这四个接口在 `meta fn` 中均需要 `using [BuildAssets]`；属性形式（`@embed`、`@include_str`）会自动继承同一沙箱。

### 沙箱保证 {#sandbox-guarantees}

- **拒绝绝对路径。** `/etc/passwd` 及类似路径在任何文件系统系统调用触发前就会在预检查阶段失败。
- **禁止 `..` 遍历。** 包含 `..` 的路径会返回 `MetaError.Other("Path traversal …")`。
- **禁止跨根目录边界的符号链接。** 位于项目根目录之下但解析到根目录之外的符号链接会在同一预检查阶段失败。
- **不展开环境变量。** 路径被视为字面量的源码相对路径。

## 版本标记 {#version-stamping}

:::caution{title="尚未可调用"}

`@version_stamp`、`@project_git_revision` 与 `@project_build_time_ms` 已在编译器的内置函数注册表中实现，但尚无 `@` 拼写能够触达它们：按如下写法调用会发出 `E0410` 警告并求值为 `Unit`。实测输出见本页顶部的说明框；造成这一现象的两半原因各自只需一条 grep 即可查明：

```
grep -rn '"version_stamp"\|"project_git_revision"\|"project_build_time_ms"' crates/ --include='*.rs'
# 共有三处命中，全部位于 verum_compiler/src/meta/builtins/project_info.rs
#   —— 实现确实存在

grep -c 'version_stamp\|project_git_revision\|project_build_time_ms' crates/verum_fast_parser/src/expr.rs
# 0 —— 而该文件中的 KNOWN_META_FUNCTIONS 正是解析器查阅的列表，
#     因此没有任何 `@` 拼写能够触达这三个实现
```

两个注册表，而一个名称只出现在其中一个表而未出现在另一个表中，正是这一故障的根源。请将下方的代码块视为预期接口。

:::

在编译期注入（cog 版本、git 修订版本、构建时间），而无需迫使构建引入网络或环境变量访问。管线驱动器会填充底层数据基底（`ProjectInfoData.git_revision`、`build_time_unix_ms`）；内置函数则负责读取它们。

### `@version_stamp()` — 规范三元组 {#versionstamp-canonical-triple}

```verum
const STAMP: (Text, Text, UInt) = @version_stamp();
// (cog 版本, git SHA-1, 自 unix 纪元起的构建时间毫秒数)
```

该三元组是规范形态。每个分量都有确定性的回退值，因此无论 `PATH` 中是否存在 `git`，也无论构建是否运行在 `--no-version-stamp` 可复现模式下，生成的字节码都完全一致：

| 分量 | 来源 | 回退值 |
|------|------|--------|
| version | `Verum.toml` 中的 `version` 字段 | 该字段本身（cog 必须声明版本） |
| git revision | 管线启动时的 `git rev-parse HEAD` | 空字符串 `""` |
| build time ms | 管线启动时的 `SystemTime.now()` | `0` |

### `@project_git_revision()` — 裸 SHA {#projectgitrevision-bare-sha}

```verum
const REV: Text = @project_git_revision();
```

仅返回 SHA-1（不可用时返回空字符串）。适用于日志横幅、HTTP `User-Agent`、panic 处理程序面包屑——任何只需要修订版本而引入版本号与时间戳会显得冗余的场景。

### `@project_build_time_ms()` — 裸时间戳 {#projectbuildtimems-bare-timestamp}

```verum
const BUILT_AT: UInt = @project_build_time_ms();
```

仅返回毫秒级时间戳（被抑制时返回 `0`）。

## 在宏中的用法 {#usage-in-macros}

元函数在 `meta fn` 函数体内部与 `quote { ... }` 协同工作时最能发挥威力：

```verum
meta fn derive_display<T>() -> TokenStream {
    let name = @type_name<T>();
    let fields = @type_fields<T>();

    quote {
        implement Display for $T {
            fn fmt(&self, f: &mut Formatter) -> FmtResult {
                f.write(f"{$name} {{");
                $[for field in fields {
                    f.write(f"  {${field.name}}: {self.${field.name}}");
                }]
                f.write("}")
            }
        }
    }
}
```

## 汇总 {#summary}

**状态**一列反映编译器的真实行为，而非规划：标为*已拒绝*的名称会在调用处被拒绝并给出指名诊断。

| 函数                | 返回类型                 | 阶段    | 状态 |
|---------------------|--------------------------|---------|------|
| `@const(e)`         | `e` 的值                 | 编译期  | 可用 |
| `@error(msg)`       | `!`（中止编译）          | 编译期  | 可用 |
| `@warning(msg)`     | `()`                     | 编译期  | 可用 |
| `@stringify(t)`     | `Text`                   | 编译期  | 可用 |
| `@concat(a, b, …)`  | 字面量                   | 编译期  | 可用 |
| `@cfg(cond)`        | `Bool`                   | 编译期  | 可用 |
| `@file()`           | `Text`                   | 编译期  | 返回模块名 |
| `@line()`           | `Int`                    | 编译期  | 返回 0 |
| `@column()`         | `Int`                    | 编译期  | 返回 0 |
| `@module()`         | `Text`                   | 编译期  | 可用 |
| `@function()`       | `Text`                   | 编译期  | 可用 |
| `@abs(x)`           | `Int` 或 `Float`         | 编译期  | 可用 |
| `@min(a, b)`        | `Int` 或 `Float`         | 编译期  | 可用 |
| `@max(a, b)`        | `Int` 或 `Float`         | 编译期  | 可用 |
| `@clamp(v, lo, hi)` | `Int` 或 `Float`         | 编译期  | 可用 |
| `@pow(a, b)`        | `Int` 或 `Float`         | 编译期  | 可用 |
| `@sqrt(x)` `@sin` `@cos` `@tan` `@log` `@exp` `@floor` `@ceil` `@round` | `Float` | 编译期 | 可用 |
| `@size_of(T)` / `@align_of(T)` | `Int` | 编译期 | 已拒绝；请改用类型属性 |
| `@type_name<T>()`   | `Text`                   | 编译期  | 已拒绝 |
| `@type_of(e)`       | 类型                     | 编译期  | 已拒绝 |
| `@type_fields<T>()` | `List<FieldDescriptor>`  | 编译期  | 已拒绝 |
| `@fields_of<T>()`   | `List<Text>`             | 编译期  | 已拒绝 |
| `@variants_of<T>()` | `List<Text>`             | 编译期  | 已拒绝 |
| `@is_struct<T>()`   | `Bool`                   | 编译期  | 已拒绝 |
| `@is_enum<T>()`     | `Bool`                   | 编译期  | 已拒绝 |
| `@is_tuple<T>()`    | `Bool`                   | 编译期  | 已拒绝 |
| `@implements(T,P)`  | `Bool`                   | 编译期  | 已拒绝 |
| `@field_access<T>(e, f)` | 表达式              | 编译期  | 已拒绝 |
| `@embed(path)`      | `Bytes`                  | 编译期（BuildAssets） | 尚未可调用 |
| `@embed_glob(pat)`  | `List<(Text, Bytes)>`    | 编译期（BuildAssets） | 尚未可调用 |
| `@codegen(p)` / `load_toml(p)` | `Map<Text, Any>` | 编译期（BuildAssets） | 尚未可调用 |
| `include_bytes(p)`  | `Bytes`                  | 编译期（BuildAssets，meta-fn 形式） | 尚未可调用 |
| `load_text(p)` / `include_str(p)` | `Text`     | 编译期（BuildAssets） | 尚未可调用 |
| `asset_exists(p)`   | `Bool`                   | 编译期（BuildAssets） | 尚未可调用 |
| `asset_list_dir(p)` | `List<Text>`             | 编译期（BuildAssets） | 尚未可调用 |
| `asset_metadata(p)` | `(UInt, UInt, Bool, Bool, Bool)` | 编译期（BuildAssets） | 尚未可调用 |
| `@version_stamp()`  | `(Text, Text, UInt)`     | 编译期（ProjectInfo） | 尚未可调用 |
| `@project_git_revision()` | `Text`             | 编译期（ProjectInfo） | 尚未可调用 |
| `@project_build_time_ms()` | `UInt`            | 编译期（ProjectInfo） | 尚未可调用 |

## 另请参阅 {#see-also}

- **[属性](/zh/docs/language/attributes)** — `@derive`、`@verify`、`@repr` 等。
- **[元编程](/zh/docs/language/meta/overview)** — `meta fn`、`quote`、阶段宏。
- **[内置函数](/zh/docs/reference/builtins)** — 运行时对应项（`print`、`assert`、`panic`）。
- **[类型属性](/zh/docs/language/type-properties)** — `T.name`、`T.size`、运行时反射元数据。
