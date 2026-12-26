---
sidebar_position: 4
title: "Hello, World（你好，世界）"
description: 你的第一个 Verum 程序——经典的打印输出、精化类型以及 SMT 求解实战。
locale: "zh"
canonicalId: "getting-started/hello-world"
canonicalSha256: "4f2acd12efc3ca86"
slug: "/zh/docs/getting-started/hello-world"
---

# Hello, World（你好，世界） {#hello-world}

这是一份五分钟的上手练习。完成后，你将：

- 创建一个项目。
- 运行一个 Verum 程序。
- 亲眼看到精化类型与 SMT 求解器的实际运作。
- 了解一个典型 Verum 文件的整体结构。

**前置条件：**[安装](/zh/docs/getting-started/installation)——你需要确保 `verum --version` 能够正常运行。

## 创建项目 {#create-a-project}

`verum new` 会询问要使用哪种语言配置文件（language profile）——Verum 提供三种配置文件（`application`、`systems`、`research`），用于选择不同的默认验证与安全设置。传入 `--profile` 可提前直接指定：

```bash
$ verum new hello --profile application
         --> Creating binary project: hello (Application)
         --> Initializing git repository

    Finished Created hello project

Project configuration:
  Language profile: Application
  Profile details:  No unsafe, refinements + runtime checks (80% users)
  Template:         binary

Next steps:
  cd hello
  verum build
  verum run

$ cd hello
$ ls
benches  examples  README.md  src  tests  verum.toml
```

脚手架为你生成了以下内容：

- **`verum.toml`**——包清单文件（也支持 `Verum.toml`）。包含 cog 名称、版本、依赖项、默认验证策略、构建配置以及运行时设置。
- **`src/main.vr`**——入口文件（用于二进制项目），或 **`src/lib.vr`**（用于库项目）。
- **`tests/`**、**`benches/`**、**`examples/`**——构建系统会自动识别的标准子目录。

根据你的项目需求选择合适的配置文件：

| 配置文件 | 默认设置 |
|----------|----------|
| `application` | 禁止 `unsafe` 代码块，精化类型 + 运行时检查，默认安全（推荐） |
| `systems` | 允许 `unsafe` 代码块和 `&unsafe T`，支持手动内存控制，启用 FFI |
| `research` | 依赖类型 + 形式化证明 + SMT 验证 |

完整的清单配置规范请参阅[项目结构](/zh/docs/getting-started/project-structure)。

## 默认程序 {#the-default-program}

`src/main.vr`（由 `application` 配置文件生成）：

```verum
// hello — Verum 应用程序
// 配置文件：application（默认安全，禁止 @unsafe）

mount core.base.{List, Text, Maybe};

fn main() {
    let greeting: Text = "Hello from hello!";
    print(greeting);

    // 语义类型：List（而非 Vec）、Text（而非 String）、Maybe（而非 Option）
    let items: List<Int> = [1, 2, 3, 4, 5];
    let sum = items.fold(0, |acc, x| acc + x);
    print(f"Sum: {sum}");
}
```

有两点值得注意：

1. **`print` 是一个函数**，而非宏。没有 `!`，也没有 `println!`。标准输出属于少数不需要显式上下文的内置操作之一——完整列表请参阅 [reference/builtins](/zh/docs/reference/builtins)。
2. **上下文依赖是显式的。**当你的函数需要数据库、日志记录器、时钟或内置操作之外的任何依赖时，必须显式声明：`fn handle(...) using [Database, Logger, Clock]`。没有全局隐式状态，也没有 `@Autowired`。完整的传播规则将在[上下文系统](/zh/docs/language/context-system)一章中介绍。

## 构建与运行 {#build-and-run}

```bash
$ verum run --interp
Interpreting /path/to/hello/src/main.vr
Hello from hello!
Sum: 15
```

`--interp`（`--tier interpret` 的简写）会将代码编译为 VBC（Verum 字节码）并立即执行，无需链接原生可执行文件。尽管 `verum new` 将 `verum build` 和 `verum run` 列为后续步骤，但当你只想快速获得反馈时，从 `--interp` 起步可以跳过首次 LLVM AOT 编译。CLI 还会报告执行耗时，具体数值取决于你的机器和程序。

如果不显式指定运行模式，项目执行将遵循清单中的 `[codegen].tier` 设置，默认值为 `"aot"`。可以使用 `verum run --aot` 编译并运行原生二进制文件，或者先构建再执行：

```bash
$ verum build --release
$ ./target/release/hello
Hello from hello!
Sum: 15
```

release 构建配置默认启用优化并禁用调试断言。如需从可执行文件中移除符号信息，请显式指定剥离选项：

```bash
verum build --release --strip
```

二进制文件大小与执行时间取决于你的程序、目标平台和构建配置，请针对实际部署的工作负载进行实测。

## 体验格式化字符串 {#play-with-a-format-string}

格式化字符串使用 `f"..."` 语法：

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}!");
}
```

输出：

```
Hello, Verum v1!
```

`f"..."` 中的插值表达式都会经过类型检查；`{name}` 和 `{version}` 都会被推断类型并通过各自的 `Display` 实现进行转换。完整的格式字面量语法（包括 `{value:04}` 这类格式说明符）请参阅 [language/tagged-literals](/zh/docs/language/tagged-literals)。

## 添加精化类型 {#adding-a-refinement-type}

精化类型将一个谓词约束附加到类型之上。每个值都必须满足该谓词——并在编译期接受检查。

更新 `src/main.vr`：

```verum
type Greeting is Text { !self.is_empty() && self.len() < 100 };

fn greet(name: Text { self.len() <= 50 }) -> Greeting {
    let msg = f"Hello, {name}!";
    print(msg);
    msg
}

fn main() {
    greet("World");
    greet("Verum");
}
```

`Greeting` 是一个带有精化谓词约束的 `Text`，而 `name` 被限制为 `self.len() <= 50`。对输入参数施加界限正是让返回值契约可证明的关键：如果 `Text` 长度任意无界，`"Hello, " + name + "!"` 就可能超过 100 字节，任何求解器都无法证明 `Greeting`。而有了 `name.len() <= 50`，每个返回值的长度都在 8 到 58 之间，因此 `!self.is_empty() && self.len() < 100` 恒成立。

当精化条件落在求解器的可判定片段（decidable fragment）内时，SMT 后端会在静态阶段消解该验证义务，**不会生成任何运行时检查**。在 `application` 配置文件下，求解器无法在静态阶段消解的检查会回退为运行时断言。

## 观察编译器拒绝不可能满足的精化类型 {#seeing-the-compiler-reject-an-impossible-refinement}

使用 `verum verify` 通过 SMT 后端来消解精化验证义务。尝试一个编译器可以明确证伪的精化类型：

```verum
type Positive is Int { self > 0 };

fn return_zero() -> Positive {
    0            // 编译错误：0 不满足 {self > 0}
}

fn main() {
    let x: Positive = return_zero();
    print(f"x = {x}");
}
```

```bash
$ verum verify src/main.vr
         --> Verifying src/main.vr
error<E500>: refinement constraint failed: {… > 0}
  --> src/main.vr:4:5
  │
2 │ 
3 │ fn return_zero() -> Positive {
4 │     0
  │     ^
5 │ }
6 │ 
  │
error: compilation failed with 1 error
```

在 `application` 配置文件下，对于静态检查无法分派处理的精化类型，`verum build` 会回退为运行时检查。而单独的 `verum verify` 入口会运行专门的 SMT 验证管线——通过 `verum_smt::SmtBackendSwitcher` 进行路由，依据谓词涉及的理论组合来选择适配器或组合策略（portfolio）。求解器成功证明的精化约束会在运行时被擦除；在 `application` 下无法消解的精化约束则会退回到运行时断言。

对于涉及无界输入的精化约束（例如为任意 `Text` 参数拼接出的 f-string 长度设定上界），SMT 的求解能力取决于谓词是否契合所选求解器的可判定片段。完整决策矩阵请参阅 [verification/gradual-verification](/zh/docs/verification/gradual-verification)。

## 添加测试 {#adding-a-test}

`verum new` 已经生成了 `tests/main_test.vr`，其中包含两个初始测试（`test_example`、`test_semantic_types`）——它们会与你现在新增的测试一起运行，因此看到四个测试而不是两个不必惊讶。创建 `tests/greet_test.vr`。测试文件无需 `mount` 它所属的 cog；因为测试本身就是同一 cog 的一部分，`greet` 直接处于作用域内：

```verum
@test
fn greet_returns_non_empty() {
    let result = greet("Verum");
    assert(!result.is_empty());
    assert(result.len() < 100);
}

@test
fn greet_includes_name() {
    let result: Text = greet("Alice");
    assert(result.contains("Alice"));
}
```

运行测试：

```bash
$ verum test
     Testing hello v0.1.0 (aot)

running 4 tests (tier=aot, threads=2)
test greet_test::greet_returns_non_empty ... ok (…)
test greet_test::greet_includes_name ... ok (…)
test main_test::test_example ... ok (…)
test main_test::test_semantic_types ... ok (…)

test result: ok. 4 passed; 0 failed; 0 ignored; 4 total; finished in …
```

`verum test` 会将每个测试构建并运行为原生二进制文件——即标题行中的 `tier=aot`——因此首次运行需要为每个测试付出一次 AOT 编译的开销。这里省略了具体耗时，因为耗时主要取决于该次编译和你的机器性能。

:::note{title="为什么第二个测试中要写 `let result: Text`"}

`greet` 返回 `Greeting`，它是 `Text` 的精化类型。在该值上调用 `.contains` 会经过 AOT 方法分派，目前该路径会丢失底层基类型并中止执行——由于 `verum test` 默认在 `tier=aot` 下运行，该测试在 AOT 下会失败，而在解释器下则会通过。通过基类型进行绑定可以规避此问题。同一个值上的 `.len()` 和 `.is_empty()` 不受影响，这就是为什么第一个测试不需要额外类型标注。

:::

`@test` 用于将函数标记为测试函数。测试默认并行运行；测试过滤与更多选项请参阅 [tooling/cli](/zh/docs/tooling/cli)。

## 你刚才做了什么 {#what-you-just-did}

你完成了以下操作：

- 使用 `verum new` 创建了一个项目。
- 调用了编译器内置函数 `print`（不需要 `using [...]` 子句），并了解了当函数需要诸如 `FileSystem`、`Logger` 或自定义 `IO` 上下文等运行时依赖时，如何通过 `using [...]` 显式声明它们。
- 编写了一个带精化类型检查的函数，通过限制输入界限使其返回不变量可被证明。
- 观察了 `verum verify` 如何以编译期错误拒绝不可满足的精化约束。
- 编写并运行了测试。

这就是日常使用 Verum 的完整面貌。每一个程序都会：

1. 让 `print` 等内置函数保持简洁，同时通过 `using [...]` 上下文显式声明外部运行时依赖（区别于编译期推断出的计算属性，如 `IO` 或 `Pure`）。
2. 将不变量附加到类型（精化类型）和函数（`requires` / `ensures`）之上。
3. 让编译器验证静态检查器能够证明的部分；其余部分交由 SMT 求解器消解。
4. 仅在尚未编写证明的地方回退到运行时断言。

## 下一步 {#next}

- **[心智模型与对照速查表](/zh/docs/getting-started/mental-model)**——来自 Rust、TypeScript、Go 和 C++ 的对照语法映射，以及五大核心范式转变。
- **[语言导览](/zh/docs/getting-started/tour)**——十分钟掌握语言的其余特性。
- **[项目结构](/zh/docs/getting-started/project-structure)**——`verum.toml`、模块、cog 包与工作区布局。
- **[强类型 CLI 工具教程](/zh/docs/tutorials/cli-tool)**——从零开始构建一个精巧实用的真实程序（30 分钟）。
- **[工程原则](/zh/docs/foundations/principles)**——塑造 Verum 每一项决策的十大工程原则。
