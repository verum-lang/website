---
sidebar_position: 5
title: 脚本模式
description: "通过 shebang 编写单文件 Verum 脚本，支持顶层语句、退出码传播以及解释器或原生执行。"
locale: "zh"
canonicalId: "getting-started/script-mode"
canonicalSha256: "1f23e3bcf6dbfbe5"
slug: "/zh/docs/getting-started/script-mode"
---

# 脚本模式 {#script-mode}

Verum 脚本是包含顶层语句的单个 `.vr` 文件。无需 `verum.toml` 或显式的 `fn main()`，即可使用该语言的类型系统、内存模型和标准库。

本页是脚本模式功能、当前如何编写 Verum 脚本，以及解析器、CLI 和运行时所强制执行的精确契约的权威参考。

---

## 源码形式与执行后端 {#two-execution-roles-three-invocation-modes}

Verum 对 `.vr` 源码可以承担的两种**角色**划定了严格界限。具体角色由文件内容决定：

- **Verum 应用程序**声明 `fn main()`。它既可以由解释器执行，也可以通过 AOT 编译为原生二进制文件——两条路径共用同一个 `main` 入口。没有 shebang。

- **Verum 脚本**在字节偏移 0 处以 `#!` shebang 开头，且**没有 `fn main()`**——顶层语句本身就是程序。写在脚本内部的 `fn main` 只是一个普通函数，而非程序入口。程序入口始终是围绕顶层语句合成的包装函数。

源码形式决定了入口点；执行后端则决定了该入口是在解释器中运行还是在原生二进制文件中运行：

| 后端 | 源码形式 | 调用方式 | 所需的源码信号 |
|---|---|---|---|
| **解释器** | 应用程序 | `verum run file.vr [-- args…]` | `fn main()`（同步或异步） |
| **AOT** | 应用程序 | `verum run --aot file.vr` | `fn main()` |
| **解释器** | 脚本 | `verum file.vr [args…]` *或* `./file.vr` | 字节 0 处的 `#!` shebang |
| **解释器** | 脚本 | `verum run --interp file.vr [-- args…]` | 字节 0 处的 `#!` shebang |
| **AOT** | 脚本 | `verum run --aot file.vr [-- args…]` | 字节 0 处的 `#!` shebang |

shebang 行是区分脚本与库/可执行程序源码的**唯一**信号。没有 shebang 的 `.vr` 文件必须通过 `verum run` 调用；若对其直接尝试简化调用形式，系统会给出精确的提示：

```text
$ verum hello.vr
error: `hello.vr` looks like a Verum source file but is missing a `#!` shebang line.

The bare `verum hello.vr` shorthand is reserved for **scripts**, which must
declare a shebang at byte 0 (e.g. `#!/usr/bin/env verum`). Choose one of:

  • Run as a library/binary entry point:  verum run hello.vr
  • Convert to a script:                  add `#!/usr/bin/env verum` as the first line
```

该提示在任何子命令分发之前触发，因此误输入的调用能得到一行即可修复的指引，而不是令人困惑的“unknown subcommand”错误。

---

## 你的第一个脚本 {#your-first-script}

将以下代码保存为 `hello.vr` 并赋予可执行权限：

```verum
#!/usr/bin/env verum
print("hello from Verum");
```

```bash
chmod +x hello.vr
./hello.vr            # 通过操作系统 shebang 执行
verum hello.vr        # 简化调用
verum run hello.vr    # 显式调用，同样有效
```

以上三种形式产生完全相同的输出。Unix 上的内核级 shebang 执行与简化形式 `verum hello.vr` 最终都会进入编译器内部的同一个脚本入口。

### 幕后发生了什么 {#what-happens-behind-the-scenes}

当源码以 `#!` 开头时（兼容 BOM——支持编辑器前置 UTF-8 BOM），编译器会在常规声明之外一并接受顶层语句，并将它们包装进一个隐式入口函数中。后续每个阶段——类型检查、精化验证、内存分析、代码生成——都会像对待普通 `fn main()` 程序一样对待该脚本。脚本模式只是文件顶部的一个信号；下游一切都经过构建二进制文件所用的同一套编译器处理。

---

## 顶层语句 {#top-level-statements}

在脚本模式下，在库模块顶层会导致解析错误的语句都可以正常使用。完整支持的形式如下：

```verum
#!/usr/bin/env verum

// 1. let 绑定——作用域限定在包装函数内的 Python 风格局部变量。
let greeting = "hello";
let target = "world";

// 2. 表达式语句——调用任意函数、print 等。
print(f"{greeting}, {target}!");

// 3. defer / errdefer——在脚本结束时执行 RAII 清理。
defer print("(cleanup ran)");

// 4. 与顶层声明混用——在此声明，在下方调用。
fn shout(s: Text) -> Text {
    return s.to_uppercase();
}

print(shout("done"));
```

源码顺序会原样保留：在 AST 中各项声明位于包装函数之前，但包装函数体内的语句严格保持你编写的顺序，因此 `let x = …` 可以直接引用上方声明的 `fn`，无需任何额外仪式。

非脚本的 `.vr` 文件（无 shebang）**不**接受这些顶层形式——`let user = "x"` 会被解析为库模式的常量简写，而 `print(user); defer cleanup()` 会因不是声明而失败。严格的 shebang 要求消除了两种语法之间的歧义，确保同一文件绝不会在两种模式之间静默切换。

---

## 退出码 {#exit-codes}

脚本模式与 Verum 类型系统结合带来的独特优势在于：**脚本的值就是它的退出码**。以下三条规则覆盖所有情况：

### 规则 1 — 尾表达式成为退出码 {#rule-1-tail-expression-becomes-the-exit-code}

如果最后一条顶层语句是一个*没有*尾部 semicolon（分号）的表达式，解析器会将其提升到包装函数的尾部位置并返回它的值。`Int` 值即为进程退出状态码：

```verum
#!/usr/bin/env verum
print("doing work");
42
```

```bash
$ ./script.vr; echo "exit=$?"
doing work
exit=42
```

这是标准的 Verum 块即表达式语义——与使 `fn f() -> Int { print("x"); 7 }` 返回 `7` 的规则完全相同——直接应用于隐式脚本包装函数。没有新语法，没有繁琐的 `return` 技巧，也没有特殊处理的“最后一个值”启发式规则。

### 规则 2 — `Bool` 遵循 Unix 约定 {#rule-2-bool-follows-unix-convention}

`Bool` 类型的尾部值映射到 Unix 退出码约定：`true` → 0（成功），`false` → 1（失败）：

```verum
#!/usr/bin/env verum
let ok = check_thing();
ok    // 若 check_thing() 返回 true 则退出码为 0，否则为 1
```

### 规则 3 — 其他所有类型均视为成功 {#rule-3-anything-else-is-success}

`Unit`（`()`）、`Nil`、`Float`、`Text`、对象、指针——这些类型都没有退出码语义。除非发生 panic 或返回了非零 `Int`/`false`，否则脚本一律以 0 退出。因此，只执行打印操作的脚本会成功结束：

```verum
#!/usr/bin/env verum
print("done");        // 退出码 0
```

### 与 `fn main()` 的分层一致性 {#tier-parity-with-fn-main}

当显式的 `fn main() -> Int` 在解释器下运行时，也会触发相同的传播规则——它的返回值会成为退出码，与 AOT 编译结果保持一致（AOT 下由 C 运行时将 `main` 的返回值作为 `_exit` 的参数）。因此：

```verum
fn main() -> Int {
    print("checking…");
    if check_failed() { return 2; }
    return 0;
}
```

```bash
$ verum run main.vr; echo "exit=$?"
checking…
exit=2
```

解释器路径与 AOT 路径产生完全相同的退出码——Tier 0 与 Tier 1 之间的任何行为分歧都属于严重的契约违规。

---

## 命令行参数 {#arguments}

脚本通过标准库读取命令行参数——`core.base.env.args()` 会以 `List<Text>` 形式返回参数列表，其中索引 0 为程序名称：

```verum
#!/usr/bin/env verum
mount core.base.env;

let args = env.args();
if args.len() < 2 {
    print("usage: greet.vr <name>");
    2
} else {
    print("hello, ");
    print(args[1]);
    0
}
```

```bash
$ ./greet.vr Alice
hello, Alice!
$ ./greet.vr; echo "exit=$?"
usage: greet.vr <name>
exit=2
```

脚本不得声明 `fn main`。如果你发现自己需要编写 `fn main`，说明这个文件不是脚本，而是应用程序；请移除 shebang 并通过 `verum run file.vr` 运行它。

---
## 为什么在经过验证的语言中使用脚本 {#why-scripts-in-a-verified-language}

大多数“脚本”语言之所以采用动态类型是有原因的：它们优先考虑迭代速度而非正确性。Verum 的押注在于：只要类型系统的推导能力足够强、冷启动延迟足够低、编译器增量编译能力足够好，这两者实际上并不冲突。

具体来说，Verum 脚本能够获得：

- **精化类型。** `let port: Int{1024..=65535} = …` 会在脚本加载时进行检查。错误的字面量会在进程执行任何 I/O 之前失败。
- **内存安全。** 三层 CBGR（基于能力与代际的引用）。默认的 `&T` 每次解引用开销为 **1.2–1.7 ns**；`&checked T` 在编译期证明安全且零开销。用于替代 shell 的脚本也能获得与长期运行服务相同的 `O(1)` 无泄漏保障。
- **计算属性。** 函数的返回类型已经声明了它是否可能失败、分配内存或执行 I/O。跨越意外副作用边界的脚本会在编译期失败，而不是在部署三分钟后才出错。
- **完整的标准库。** HTTP 客户端、SQLite、JSON、并发结构化作用域（nursery）——让一个二进制程序值得发布的原语，同样也让一个 30 行的脚本值得长期维护。
- **相同的 SMT 求解器。** 为脚本中的某个函数加上 `@verify(formal)`，审计协议库所用的同一套 SMT 路由就会检查该脚本的契约。

对于不使用脚本模式的用户，它的成本为**零**。不带 shebang 的 `.vr` 文件会按脚本模式出现之前的方式原样编译，而只包含声明的脚本模式源码也不会生成任何包装函数。

---

## 使用权限沙箱化脚本 {#sandboxing-scripts-with-permissions}

CLI 接受显式的权限授予，并在受支持的运行时和原生权限门控处加以应用。这是一种部分强制执行机制，而非针对不受信任代码的完整隔离。未声明权限且未传入运行器标志的源码将保留传统的无限制模式。显式设置 `permissions = []`、`default-permissions = []` 或 `--deny-all` 会安装一个不包含任何授予的策略；空策略绝不会退回到无限制执行。

### 声明权限授予 {#declaring-grants}

权限位于脚本的 frontmatter 中，即由 `// /// script` 行定界的内联元数据块。Frontmatter 紧跟在 shebang 之后：

```verum
// /// script
// permissions = []
// ///
fn main() -> Int { 42 }
```

每条权限授予都包含一个**类别（kind）**和一个可选的**目标（target）**：

| 类别         | 含义                                            | 可指定目标               |
|--------------|-------------------------------------------------|--------------------------|
| `fs:read`    | 读取文件                                        | 是（`fs:read=./data`）  |
| `fs:write`   | 写入/创建/删除文件                              | 是                       |
| `net`        | TCP/UDP/HTTP 出站连接与监听                     | 是（`net=host:port`）    |
| `run`        | 生成子进程、发送信号、非零退出                  | 是（程序路径）           |
| `ffi`        | 原始 FFI / 内联汇编                             | 是（符号名称）           |
| `time`       | 读取挂钟时间 / 单调时钟                         | 否                       |
| `random`     | 宿主 CSPRNG 种子生成                            | 否                       |
| `env`        | 读写进程环境变量                                | 否                       |

仅写类别名称会授予该作用域的**通配符**权限：`permissions = ["net"]` 允许任意 host:port 组合，而 `permissions = ["net=internal.svc:5432"]` 则声明了列出的目标。实际的目标强制执行取决于携带该目标标识的门控；请参阅下文限制说明。同一声明中的多个目标会以累加方式组合（`["net=a:80", "net=b:80"]` 同时允许两者）。

### CLI 覆盖选项 {#cli-overrides}

你也可以通过命令行选择权限：

```bash
$ verum run --allow=fs:read=./logs script.vr  # 添加一条文件系统权限授予
$ verum run --deny-all script.vr            # 拒绝所有权限授予
$ verum run --allow-all script.vr           # 授予所有作用域权限
$ verum script.vr                          # 使用 frontmatter 中的策略
```

CLI 标志会**增强** frontmatter 中的权限授予：声明了 `["net"]` 的 frontmatter 加上 `--allow=fs:read=./tmp`，最终会同时拥有这两项权限。`--deny-all` 表示空集合；`--allow-all` 表示全集。这两个标志互斥，并且会覆盖单个 `--allow` 授予。即使源码没有 frontmatter（包括普通 `.vr` 文件），任一标志也都会安装权限策略。

请使用 `verum run` 传入运行器选项。直接调用 `verum script.vr ...` 会将文件名之后的参数转发给脚本本身，包括看起来像权限标志的参数。

权限模式和运行器授予会与源码、编译器以及其他执行标志一同参与计算 VBC（Verum 字节码）和 AOT 缓存标识。受限请求无法复用在无限制执行下缓存的二进制文件。

### 强制执行：同一门控，双层一致 {#enforcement-same-gate-both-tiers}

两个策略构建器使用同一套已解析的 CLI 权限授予和作用域映射。这使匹配门控处的决策保持一致；但这并不保证两个执行层中的所有操作都会经过门控。其机制如下：

* **解释器（Tier 0）。** 运行时 `PermissionRouter` 位于分派循环内部。每个受控 FFI 调用（`open`、`connect`、`socket`、`exit` / `_exit`、`mmap`……）以及每个原始系统调用门控都会检查该路由器。被拒绝的调用会以 `permission denied: <scope>(<target>)` 触发 panic 并以退出码 143 终止（SIGTERM 风格，以区分于逻辑 panic 的退出码 1）。

* **AOT（Tier 1）。** CLI 将解析后的策略传递给 LLVM 降级器，由后者**在编译期将权限授予固化到生成的二进制文件中**。字节码中的每条 `PermissionAssert` 操作码都会降级为四种形态之一——在编译期按调用点选择，而非在运行时判断：

  | 该作用域的策略状态                        | 生成的 IR                                        |
  |-------------------------------------------|--------------------------------------------------|
  | 无条件允许（通配符 / 始终允许）           | **无代码**（断言被完全消除；LLVM 看到零开销）    |
  | 完全拒绝（没有任何形式的授予）            | 无条件的 `puts("permission denied …") + _exit(143) + unreachable`（LLVM 通过 DCE 移除受控内置函数体） |
  | 列出了特定目标                            | `switch i64 %target_id { T1 => ok, T2 => ok, default => panic }`（LLVM 将 switch 编译为紧凑的相等分支序列） |
  | 未安装脚本模式策略（受信任的应用路径）    | **无代码**（所有门控均被消除；与解释器的默认全部允许一致） |

  拒绝分支会在每个权限断言处生成，从而允许 LLVM 合并等价分支。这不提供操作系统级隔离，也不保护没有权限断言的操作。

* **构建期封装。** AOT 缓存键包含权限模式和授予列表，因此为一个策略缓存的二进制文件绝不会被另一个策略复用。脚本编译出的 `.bin` 始终反映其构建时生效的策略。

### 强制执行的限制 {#enforcement-limits}

CLI 当前将文件系统读写授予映射到同一个运行时作用域。某些 FFI 边界携带的是占位目标而非实际路径或主机名，因此细粒度的目标授予尚无法统一强制执行。未分类的 FFI 符号会绕过当前的边界表。无论声明的授予如何，内存与加密操作仍保持允许状态。

嵌入式 `Engine`、已编译 `Session` 以及嵌套 `World` 执行也各自拥有不同的能力继承路径。切勿将 CLI 策略或 `Engine.sandboxed()` 视为对第三方代码的完全隔离。相关实现边界位于 [`file.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/file.rs)、[`ffi_extended.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs) 和 [`script_engine.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/script_engine.rs)。

### 线格式契约 {#wire-format-contract}

解释器与 AOT 降级器就线编码的 `PermissionAssert` 操作码（紧随操作码之后的单字节立即数）达成了一套稳定的**作用域标签**映射：

| 字节 | 作用域       |
|------|--------------|
| 0    | Syscall      |
| 1    | FileSystem   |
| 2    | Network      |
| 3    | Process      |
| 4    | Memory       |
| 5    | Cryptography |
| 6    | Time         |

未知字节会折叠为 **Syscall**——限制最严格的作用域——因此格式错误或带有未来标签的调用点总是偏向更严格的门控，而绝不会变弱。

### 诊断信息 {#diagnostics}

被拒绝的调用会报告类型化错误。解释器输出：

```text
permission denied: Network(0xDEADBEEF)
```

若使用标准 panic 前导代码编译，AOT 二进制文件会输出：

```text
permission denied: script lacks `network` grant for this operation
```

并以 143 退出。工具链（测试运行器、值班监控面板）可以通过退出码区分能力违规与逻辑 panic：143 = 能力违规，1 = 逻辑错误。

---

## 契约保证 {#the-contract}

你可以信赖以下不变量：

1. **字节 0 处的 `#!` shebang 是唯一的脚本信号。** 不是 `.vr` 扩展名，也不是目录布局约定。要么前两个字节是 `#!`（或 `EF BB BF` BOM 后紧跟 `#!`），要么该文件就是普通的库/可执行程序源码。

2. **角色互不重叠。** 应用程序有 `fn main()` 且没有 shebang；脚本有 shebang 且没有 `fn main()`。在带脚本标签的源码中声明的 `fn main` 只是一个普通函数——它不是程序入口。要将脚本升级为应用程序，请移除 shebang 并添加 `fn main()`；要将应用程序降级为脚本，则执行相反操作。

3. **纯库源码不受影响。** 不带 shebang 且没有顶层语句的 `.vr` 文件会按一贯方式原样编译，没有额外包装函数，也没有运行时开销。

4. **缺少入口即报错。** 既没有 shebang **又**没有 `fn main()` 的 `.vr` 文件会产生一条清晰的 “No entry point found” 诊断信息，并列出两条恢复路径（添加 shebang，或定义 `fn main()`）。

5. **解释器与 AOT 的退出码一致。** 无论你是通过解释器运行脚本还是提前编译运行（`verum run --aot script.vr`），进程退出码完全相同：尾部整数 / `fn main` 返回值通过两个执行层以完全一致的方式传递给操作系统。
