---
sidebar_position: 2
title: "Hello, World"
description: "你的第一个 Verum 程序——经典的打印示例、精化类型以及实战中的 SMT 求解。"
locale: "zh"
canonicalId: "getting-started/hello-world"
canonicalSha256: "c3433ac50fb8608c"
slug: "/zh/docs/getting-started/hello-world"
---

# Hello, World {#hello-world}

这是一项耗时约五分钟的练习。完成后，你将：

- 创建一个项目。
- 运行一个 Verum 程序。
- 亲眼看到精化类型和 SMT 求解器的实际运行效果。
- 了解典型 Verum 文件的结构形态。

**前置条件：**[安装](/zh/docs/getting-started/installation)——你需要确保 `verum --version` 能够正常运行。

## 创建项目 {#create-a-project}

`verum new` 会询问要使用哪种语言配置（profile）——Verum 提供三种配置（`application`、`systems`、`research`），用于选择不同的默认验证与安全设置。传入 `--profile` 可直接指定配置：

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

- **`verum.toml`** — 包清单文件（也接受 `Verum.toml`）。包含 cog 名称、版本、依赖项、默认验证配置、构建配置和运行时设置。
- **`src/main.vr`** — 入口文件（用于可执行程序）或 `src/lib.vr`（用于库）。
- **`tests/`**、**`benches/`**、**`examples/`** — 构建系统会自动识别的标准子目录。

选择适合项目的配置：

| 配置           | 默认行为                                              |
|----------------|-------------------------------------------------------|
| `application`  | 禁用 `@unsafe`，精化检查 + 运行时检查，默认安全（推荐） |
| `systems`      | 允许 `@unsafe`，支持手动内存控制，启用 FFI            |
| `research`     | 依赖类型 + 形式化证明 + SMT 验证                      |

完整清单结构请参阅[项目结构](/zh/docs/getting-started/project-structure)。

## 默认程序 {#the-default-program}

`src/main.vr`（由 `application` 配置生成）：

```verum
// hello — Verum 应用程序
// 配置：application（默认安全，禁用 @unsafe）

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

1. **`print` 是一个函数**，而不是宏。没有 `!`，也没有 `println!`。标准输出属于少数不需要显式上下文的内置操作之一——完整列表请参阅 [reference/builtins](/zh/docs/reference/builtins)。
2. **上下文依赖是显式的。** 当你的函数需要数据库、日志记录器、时钟或除内置操作之外的任何依赖时，必须显式声明：`fn handle(...) using [Database, Logger, Clock]`。没有全局隐式状态，也没有 `@Autowired`。完整的传播规则请参见[上下文系统](/zh/docs/language/context-system)一章。

## 构建与运行 {#build-and-run}

```bash
$ verum run --interp
Interpreting /path/to/hello/src/main.vr
Hello from hello!
Sum: 15
```

`--interp` 会将代码编译为 VBC（Verum 字节码）并直接执行，无需链接原生可执行文件。CLI 还会报告耗时，具体时间取决于你的机器和程序。

若未显式指定模式，项目执行将遵循清单中的 `[codegen].tier`，其默认值为 `"aot"`。使用 `verum run --aot` 可编译并执行原生二进制文件，也可以先构建再运行：

```bash
$ verum build --release
$ ./target/release/hello
Hello from hello!
Sum: 15
```

release 配置默认启用优化并禁用调试断言。如需从可执行文件中移除符号表，请显式请求剥离符号：

```bash
verum build --release --strip
```

二进制文件大小和执行时间取决于你的程序、目标平台和构建配置。请针对你计划部署的工作负载进行实测。

## 体验格式化字符串 {#play-with-a-format-string}

格式化字符串使用 `f"..."`：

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

`f"..."` 内的插值会对每个表达式执行类型检查；`{name}` 和 `{version}` 都会被推断并通过各自的 `Display` 实现进行转换。完整的格式字面量语法（包括 `{value:04}` 风格的格式说明符）请参阅 [language/tagged-literals](/zh/docs/language/tagged-literals)。

## 添加精化类型 {#adding-a-refinement-type}

精化类型会将一个谓词附加到类型上。每个值都必须满足该谓词——在编译期完成检查。

更新 `src/main.vr`：

```verum
type Greeting is Text { !self.is_empty() && self.len() < 100 };

fn greet(name: Text) -> Greeting {
    let msg = f"Hello, {name}!";
    print(msg);
    msg
}

fn main() {
    greet("World");
    greet("Verum");
}
```

`Greeting` 是受精化谓词约束的 `Text`。`greet` 必须返回一个 `Greeting`——编译器必须证明每条返回路径都满足 `!self.is_empty() && self.len() < 100`。

在这个例子中——字面量 `"Hello, "` 与任意短名称拼接——SMT 求解器可以轻松完成验证义务，且**不会生成任何运行时检查代码**。

## 观察编译器拒绝不可能满足的精化约束 {#seeing-the-compiler-reject-an-impossible-refinement}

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

在 `application` 配置下，`verum build` 对于静态检查无法消解的精化约束会回退到运行时检查。独立的 `verum verify` 入口则会运行专用的 SMT 流水线——通过 `verum_smt.BackendSwitcher` 路由，依据谓词的理论组合选择适配器或求解器组合策略。求解器证明成立的精化约束会在运行时擦除；无法消解的精化约束在 `application` 下会回退为运行时断言。

对于涉及无界输入的精化约束（例如为任意 `Text` 参数构造的格式化字符串设置长度上限），SMT 的求解能力取决于谓词是否落在所选求解器的可判定片段之内。完整决策矩阵请参阅 [verification/gradual-verification](/zh/docs/verification/gradual-verification)。

## 添加测试 {#adding-a-test}

`verum new` 已经生成了包含两个入门测试（`test_example`、`test_semantic_types`）的 `tests/main_test.vr`——它们会与你现在添加的测试一起运行，因此看到四个测试而不是两个不必感到意外。创建 `tests/greet_test.vr`。测试文件无需 `mount` 它所属的 cog；因为测试属于同一个 cog，所以 `greet` 直接在作用域内可用：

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

`verum test` 默认将每个测试构建并运行为原生二进制文件——也就是标题行中的 `tier=aot`——因此首次运行需要为每个测试支付一次 AOT 编译开销。这里省略了耗时数字，因为它们主要受该编译过程和你的机器性能影响。

:::note{title="为什么第二个测试中要写 `let result: Text`"}

`greet` 返回 `Greeting`，它是 `Text` 的精化类型。对该值调用 `.contains` 会经过 AOT 方法分派，当前这会丢失底层基础类型并导致中止——`verum test` 默认在 `tier=aot` 下运行，因此该测试在 AOT 下会失败，而在解释器下则会通过。通过基础类型进行绑定即可规避该问题。同一值上的 `.len()` 和 `.is_empty()` 不受影响，这就是为什么第一个测试不需要类型注解。

:::

`@test` 将函数标记为测试。测试默认并行运行；测试过滤和选项请参阅 [tooling/cli](/zh/docs/tooling/cli)。

## 你刚刚完成了什么 {#what-you-just-did}

你已经：

- 使用 `verum new` 创建了一个项目。
- 调用了带有显式 `IO` 上下文的函数。
- 编写了一个受精化类型检查的函数。
- 看到了 SMT 求解器找出反例的过程。
- 编写并运行了测试。

这就是日常使用 Verum 的完整面貌。每个程序都会：

1. 在函数签名中声明所需的上下文。
2. 将不变量附加到类型（精化类型）和函数（`requires` / `ensures`）上。
3. 让编译器验证静态检查器能够证明的部分；其余部分交由 SMT 消解。
4. 仅在尚未编写证明的地方回退到运行时断言。

## 下一步 {#next}

- **[语言概览](/zh/docs/getting-started/tour)** — 用十分钟了解语言的其余特性。
- **[项目结构](/zh/docs/getting-started/project-structure)** — `verum.toml`、模块、cog 包与工作区布局。
- **[类型化 CLI 工具教程](/zh/docs/tutorials/cli-tool)** — 从零构建一个小型真实程序（30 分钟）。
- **[设计哲学](/zh/docs/foundations/principles)** — 塑造 Verum 每项决策的六项设计原则。
