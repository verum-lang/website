---
sidebar_position: 14
title: 程序提取
description: 将构造性证明通过 Curry-Howard 提升为可运行代码（Verum / OCaml / Lean / Coq），并通过 realize= 提供原生绑定包装器。
locale: "zh"
canonicalId: "verification/program-extraction"
canonicalSha256: "138abd368521dffd"
slug: "/zh/docs/verification/program-extraction"
---

# 程序提取 {#program-extraction}

`verum extract` 会遍历项目中的每一个 `@extract` / `@extract_witness` /
`@extract_contract` 标记，并将每个被标记声明的**计算内容**生成为可运行的目标语言代码。
它是 `verum export`（导出 `typed-ir` 与 `owl2-fs`，而对外部证明助手证书格式以退出码 `106` 拒绝；参见[证明导出](./proof-export.md)）在操作层面上的互补工具。

## 快速开始 {#quick-start}

直接从经过形式化验证且证明义务在运行时被擦除的纯函数中提取可执行代码：

```verum
@verify(formal)
pure fn min_pair(a: Int, b: Int) -> Int
    where ensures result <= a,
          ensures result <= b
{
    if a <= b { a } else { b }
}

fn main() {
    assert_eq(min_pair(14, 9), 9);
    assert_eq(min_pair(-3, 5), -3);
    print(f"extraction ok: {min_pair(14, 9)}");
}
```

## 1. 理论基础——Curry-Howard 对应 {#1-theoretical-underpinning-the-curry-howard-correspondence}

类型论将*证明*与*程序*视为同一事物的奠基性等价关系，正是程序提取之所以成立的原因：

```text
                  逻辑侧                         计算侧
      ----------------------------       ------------------------------
      命题                A              类型                      A
      A 的证明            a : A          类型为 A 的项             a : A
      蕴涵                A → B          函数类型                  A → B
      合取                A ∧ B          积类型                    A × B
      析取                A ∨ B          和类型                    A + B
      全称量词            ∀ x:A. P(x)    依值函数             Π x:A. P(x)
      存在量词            ∃ x:A. P(x)    依值对               Σ x:A. P(x)
      否定                ¬A             到 ⊥ 的函数          A → Empty
      相等性 (HoTT)       a = b          路径类型             Path<A>(a,b)
      精化                {x:A | P(x)}   Bool 上的 Sigma       Σ x:A. P(x)
```

因此，`∀x. ∃y. P(x, y)` 的证明就是一个函数：给定任意 `x`，
它同时产生一个 `y` 以及 `P(x, y)` 成立的证据。
其中的*计算内容*就是函数 `λ x → y` 本身；其余部分则属于验证器的证据。

`verum extract` 会丢弃这些证据（`@extract` / `@extract_witness`），
或将其保留为运行时契约（`@extract_contract`），随后按你选择的目标语言生成函数。

### 这在实践中的意义 {#why-this-matters-in-practice}

- 发布到生产环境的代码在 Verum 验证器中*已经被证明正确*。
  提取并不是一个独立的证明步骤——它是将已验证项投影到可运行表面。
- 提取出的代码在运行时不依赖 Verum；你可以将其部署到任何能够编译
  OCaml / Lean / Coq 或直接运行 Verum 的环境中。
- 缺陷面缩减为*降级器（lowerer）*、*目标编译器*和*运行时*——
  它们都不在证明可信计算基（TCB）之内。

## 2. 三种提取模式 {#2-the-three-extraction-modes}

| 标记 | 生成内容 | 典型用途 |
|------|----------|----------|
| `@extract` | 完整函数体或证明项 | 带有已验证前/后置条件的具体算法 |
| `@extract_witness` | 仅存在性见证 | 构造性存在证明（判定过程） |
| `@extract_contract` | 函数体 + 来自精化的运行时契约 | 跨越 FFI / 弱类型边界的代码 |

每个标记都接受：

- 一个可选的位置参数**目标**：`verum`（默认）、`ocaml`、`lean` 或 `coq`。
- 一个可选的 **`realize="<fn_name>"`** 关键字，用于委托给手写的原生函数，而非合成函数体。

单个声明可以携带多个 `@extract` 标记；每个标记会在各自目标的目录中生成一个独立文件。

### 2.1 `@extract` —— 完整函数体提取 {#2-1-extract-full-body-extraction}

当函数或定理具有你希望作为可运行代码使用的实质性计算内容时使用：

```verum
@extract
public fn factorial(n: Int { self >= 0 }) -> Int
    ensures result >= 1
{
    if n == 0 { 1 } else { n * factorial(n - 1) }
}
```

运行 `verum extract` 后，`extracted/factorial.vr` 可通过 `verum check` 重新校验；
将目标切换为 `lean`，即可得到可在 `lake` 下重新检查的 Lean 4 文件。

### 2.2 `@extract_witness` —— 仅见证提取 {#2-2-extractwitness-witness-only-extraction}

当值的*存在性*即证明本身、而下游只需要该值本身时使用。
证明义务在 Verum 验证阶梯上消解，不会在目标文件中重新输出。

```verum
@extract_witness(coq)
public theorem isqrt(n: Int { self >= 0 }) -> Int
    ensures result * result <= n
    ensures (result + 1) * (result + 1) > n
{
    proof by induction n
}
```

Coq 输出是一个返回整数平方根的单个 `Definition`；
`ensures` 子句的义务则保留在 Verum 证明语料库中。

### 2.3 `@extract_contract` —— 保留契约的提取 {#2-3-extractcontract-contract-preserving-extraction}

当精化在运行时具有实质约束作用时使用——通常位于 FFI 边界，
或者处于使用方无法运行验证器的环境中：

```verum
@extract_contract(ocaml)
public fn safe_divide(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

OCaml 输出会用一条在违反契约时触发的断言来保护函数体。
在普通的 `@extract`（不带 `_contract`）生成中，精化会被擦除；
而 `_contract` 形式保留了这一安全网。

## 3. 目标与各目标约定 {#3-targets-and-per-target-conventions}

| 目标 | 扩展名 | 注释 | 块语法 | 模块形式 |
|------|--------|------|--------|----------|
| `verum` | `.vr` | `//` | `{ … }` | 使用 `verum check` 重新检查 |
| `ocaml` | `.ml` | `(* … *)` | `let x () = …` | `dune build` / OCaml 5.x |
| `lean` | `.lean` | `--` / `/-- … -/` | `def x : Unit := …` | `lake build` / Lean 4 |
| `coq` | `.v` | `(* … *)` | `Definition x := … .` | `coqc` / Coq 8.x |

输出路径默认为 `<project>/extracted/<decl-name>.<ext>`；
可通过 `--output <dir>` 覆盖。

### 3.1 覆盖矩阵 {#3-1-coverage-matrix}

OCaml / Lean / Coq 降级器在设计上是*部分覆盖*的——
它们会地道地转换纯函数式核心，而对于超出其词汇表的形式则退回到元数据注释脚手架。
`verum` 目标则是结构性的（原样保留签名 + 函数体），覆盖 `verum check` 所接受的一切构造。

| 构造 | Verum | OCaml | Lean 4 | Coq |
|------|:-----:|:-----:|:------:|:---:|
| 字面量（Int, Bool, Char, Text, Float） | ✓ | ✓ | ✓ | ✓ |
| 变量 / 路径 | ✓ | ✓（经重整） | ✓ | ✓ |
| 二元运算（+ − * / %） | ✓ | ✓ | ✓ | ✓（mod） |
| 比较运算（== != < ≤ > ≥） | ✓ | ✓ | ✓ | ✓（`=?`,`<?`） |
| 按位运算（&, \|, ^, <<, >>） | ✓ | `land` / `lor` 等 | `&&&` / `\|\|\|` | ✗（仅前缀） |
| 逻辑运算 && / \|\| | ✓ | ✓ | ✓ | `andb` / `orb` |
| 拼接 `++` | ✓ | `@` | `++` | `++` |
| 一元 `-` / `!` | ✓ | ✓ | ✓ | `negb` |
| `let x = e in body` | ✓ | ✓ | `let x := e; body` | `let x := e in body` |
| `if-then-else` | ✓ | ✓ | ✓ | ✓ |
| 函数调用 | ✓ | ✓ | ✓ | ✓ |
| 方法调用 `recv.m(args)` | ✓ | `(m recv args)` | `(recv.m args)` | `(m recv args)` |
| 字段访问 `recv.field` | ✓ | `recv.field` | `recv.field` | `(field recv)` |
| 管道 `\|>` | ✓ | ✓（原生） | ✓（原生） | `(f x)`（重写） |
| 元组 `(a, b)` | ✓ | ✓ | ✓ | ✓ |
| 元组索引 `t.0` / `t.1` | ✓ | `fst`/`snd` | `t.fst`/`t.snd` | `fst`/`snd` |
| 索引 `arr[i]` | ✓ | `Array.get` | `arr[i]!` | ✗（需要默认值） |
| 空值合并 `a ?? b` | ✓ | 对 Option 模式匹配 | 对 `some` 模式匹配 | 对 `Some` 模式匹配 |
| Match 表达式 | ✓ | ✓ | ✓ | ✓ |
| 闭包 `\|x, y\| e` | ✓ | `fun x y -> e` | `fun x y => e` | `fun x y => e` |
| Match 分支守卫 | ✓ | ✗ | ✗ | ✗ |
| 带 `async` / `move` / 上下文的闭包 | ✓ | ✗ | ✗ | ✗ |
| 带 `<T>` 的泛型方法 | ✓ | ✗ | ✗ | ✗ |
| `for` / `while` / `loop` | ✓ | ✗ | ✗ | ✗ |
| 可变状态、async、await | ✓ | ✗ | ✗ | ✗ |
| 记录模式 / 切片 / 区间 | ✓ | ✗ | ✗ | ✗ |

当某个子形式不受支持时，降级器会返回 `None`，
生成器会回退到包含原始 Verum 源码的元数据注释，以便人工转换：

```ocaml
(* @extracted body (Verum source — lowering pending):
public fn run(state: &mut State) {
    state.tick();
    if state.done() { return; }
    run(state)
}
*)
let run () = (* body pending *) ()
```

这使文件在结构上保持良构（可作为桩代码编译），而不会悄然生成错误代码。

### 3.2 标识符重整 {#3-2-identifier-mangling}

OCaml 对标识符的规则比 Verum 更严格：

- Verum 标识符由字母数字和下划线组成——这在 OCaml 中本身就是合法的。
- 以数字开头的 Verum 名称会加上 `_` 前缀（例如 `1foo` → `_1foo`）。
- 用户自定义名称中的非字母数字字符映射为 `_`（例如 `plus.comm` → `plus_comm`）。
- 首字母大写的名称保持不变（OCaml 将其接受为变体构造子）。

对于 Verum 词法分析器所允许的标识符，Lean 和 Coq 无需重整。

### 3.3 字符串转义 {#3-3-string-escaping}

各目标语言的引号与转义约定均会得到遵守：

| 目标 | `"` | `\` | 换行符 | 非 ASCII |
|------|-----|-----|--------|----------|
| OCaml | `\"` | `\\` | `\n` | 透传（UTF-8） |
| Lean | `\"` | `\\` | `\n` | 透传（UTF-8） |
| Coq | `""` | 透传 | 透传 | 透传 |

## 4. `realize="<fn_name>"` 指令 {#4-the-realize-directive}

`realize=` 会短路函数体合成路径：生成器不再降级证明项，
而是生成一个薄包装器，委托给所命名的原生函数。
已验证的接口签名得以保留；函数体则变为单次委托调用。

这是将已验证规范绑定到运行时内建函数（intrinsic）、外部系统调用包装器
或手写 SIMD/汇编原语的标准模式——同时在边界处不丢失经过证明检查的类型。

### 4.1 何时使用 {#4-1-when-to-use-it}

- 证明捕获了另一个运行时中已经存在的原语（libc、OpenSSL、硬件内建指令）的*契约*。
- Verum 函数体只是一个占位符或伪代码，并非预期的运行时路径。
- 你希望验证器在调用点强制执行精化约束，但实际计算必须命中手工调优的实现。

### 4.2 各目标的包装器形式 {#4-2-per-target-wrapper-shapes}

| 目标 | 包装器 |
|------|--------|
| Verum | `@extracted public fn name(...) { native_fn() }` |
| OCaml | `let name () = native_fn ()` |
| Lean | `def name : Unit := native_fn ()` |
| Coq | `Definition name := native_fn tt.` |

### 4.3 实战示例——X25519 绑定 {#4-3-worked-example-x25519-binding}

```verum
// `core/security/ecc/x25519.vr` 提供了 X25519 标量乘法的已验证接口。
// 实际的点运算由运行时内建函数 `verum.x25519.scalar_mult` 提供，
// 运行时按目标平台进行选择（默认为 fiat-crypto，
// 在支持的 CPU 上使用硬件 AES 变体）。

@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519_scalar_mult(
    scalar: [Byte; 32],
    u:      [Byte; 32]
) -> [Byte; 32] {
    // 函数体是占位符——提取时将由 realize 绑定接管。
    // 验证器仍会对接口进行类型检查，因此调用方
    // 无需承担 Verum 参考实现的开销即可获得经过证明检查的签名。
    ...
}
```

运行 `verum extract` 后的 OCaml 输出如下：

```ocaml
(* Extracted by `verum extract` (no body — signature-only scaffold) *)
(* Source declaration: x25519_scalar_mult :: src/main.vr            *)
(* Extraction kind:    @extract(verum)                              *)
(* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
(* @extracted (realize) *)
let x25519_scalar_mult () = verum_runtime_x25519_scalar_mult ()
```

你可以将显式目标与 `realize=` 组合使用：

```verum
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }
```

### 4.4 多目标共享单一绑定 {#4-4-multiple-targets-one-binding}

堆叠 `@extract` 标记可将单个 realize 绑定扇出到多个目标家族：

```verum
@extract(ocaml, realize = "verum_runtime_blake3")
@extract(lean,  realize = "Verum.Runtime.blake3")
@extract(coq,   realize = "blake3_extern")
public fn blake3(input: List<Byte>) -> [Byte; 32] { ... }
```

## 5. CLI 工作流 —— `verum extract` {#5-cli-workflow}

```text
verum extract [<file.vr>] [--output <dir>]
```

| 参数 | 含义 |
|------|------|
| （无参数） | 遍历清单目录下的所有 `.vr` 文件 |
| `<file.vr>` | 仅扫描指定文件 |
| `--output <dir>` | 写入 `<dir>/`（默认为 `extracted/`） |

退出码：

- `0` —— 运行完成（即使未找到任何标记；在此情况下你会收到一条 `info: no @extract markers found` 消息）。
- 非零 —— IO 错误、解析错误或严重的 CLI 参数错误。

该 CLI 对增量构建友好：在未修改的源码上重新运行会生成逐字节一致的输出
（文件遍历与生成脚手架均采用确定性排序）。你可以像普通 `make` 风格依赖一样将其接入构建图。

## 6. 审计追踪与可信边界 {#6-audit-trail-and-trusted-boundary}

每个生成的文件都带有一个文件头，标明以下五项信息：

1. 提取类型（`@extract` / `@extract_witness` / `@extract_contract`）。
2. 目标语言。
3. 该声明来自哪一个源 `.vr` 文件。
4. 是否启用了 `realize=` 绑定，以及所绑定原生函数的名称。
5. 函数体降级是否成功，还是回退到了元数据注释脚手架。

这五行信息稳定、机器可读，并且设计为便于下游审计人员使用 grep 检索：

```text
$ grep -r "Realize binding:" extracted/
extracted/x25519_scalar_mult.ml: (* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
extracted/blake3.lean:           -- Realize binding: delegates to native `Verum.Runtime.blake3`.
```

realize 绑定属于可信边界的一部分——验证器证明的是*接口表面*，而非原生实现。
请在供应链审计中显式追踪它们。

## 7. 对比 —— extract 与 export {#7-comparison-extract-vs-export}

| 维度 | `verum extract` | `verum export` |
|------|-----------------|----------------|
| 输出 | 可运行代码 / 脚手架 | 带版本的类型化 IR（`typed-ir`）或 OWL 2 函数式语法本体（`owl2-fs`） |
| 默认目标 | Verum（可重新检查） | 无（必须传入 `--to`） |
| 支持目标 | `verum` / `ocaml` / `lean` / `coq` | `typed-ir` / `owl2-fs`（外部证明助手格式 `dedukti`、`coq`、`lean`、`agda`、`metamath` 会在写入前以退出码 `106` 拒绝） |
| 按声明驱动方式 | `@extract*` 类型化属性 | 单个已检查文件（`typed-ir`）或项目 `@owl2_*` 属性（`owl2-fs`） |
| 默认输出路径 | `extracted/<decl>.<ext>` | `<source>.vtir`（`typed-ir`）或 `certificates/owl2-fs/export.ofn`（`owl2-fs`） |
| `realize=` 支持 | 是 | 否 |

当你需要从已验证声明派生**可运行代码**时，请使用 `verum extract`。需要类型化 AST 或 OWL 2 本体产物时，请使用 `verum export --to typed-ir` 或 `--to owl2-fs`；关于经检查的原生证明证书（`verum-native/1` / `.vproof`），请参阅[证明导出](./proof-export.md)与[原生证明回放](../tooling/native-proof-replay.md)。

## 8. 常见模式与配方 {#8-common-patterns-and-recipes}

### 8.1 多目标提取 {#8-1-multi-target-extraction}

通过堆叠 `@extract` 标记，将同一条已验证定义生成到多个目标语言中：

```verum
@extract(verum)
@extract(coq)
@extract(lean)
public fn safe_div(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

CI 流水线：

```bash
verum extract --output build/extracted
coqc build/extracted/safe_div.v
lake build build/extracted/safe_div.lean
verum check build/extracted/safe_div.vr
```

### 8.2 保留精化的 FFI 导出 {#8-2-refinement-preserving-ffi-export}

当使用方无法运行验证器时，使用 `@extract_contract`，使精化成为运行时检查：

```verum
@extract_contract(ocaml)
public fn rope_index(
    r: Rope,
    i: Int { 0 <= self && self < r.len() }
) -> Char { r.char_at(i) }
```

OCaml 文件会在运行时断言边界条件——来自弱类型环境的调用方将获得干净的 panic，而非未定义行为（UB）。

### 8.3 已验证规范，手工调优实现 {#8-3-verified-spec-hand-tuned-implementation}

在不丢失经证明检查的签名的前提下，将已验证接口固定到手工调优的例程上：

```verum
@extract(realize = "blake3_simd")
public fn blake3(input: List<Byte>) -> [Byte; 32] {
    // Verum 函数体证明后置条件；realize 绑定将运行时调用路由到 SIMD 原语。
    ...
}
```

### 8.4 选择性提取 {#8-4-selective-extraction}

仅遍历单个文件：

```bash
verum extract src/crypto/spec.vr --output build/crypto-extracted
```

适用于快速迭代的内部 CI 循环，避免全项目遍历带来的开销。

## 9. 常见陷阱 {#9-common-pitfalls}

- **降级器回退并非失败。** OCaml/Lean/Coq 输出中的元数据注释脚手架意味着该构造超出了部分覆盖子集；
  已验证的 Verum 源码仍完整保留在注释中。你可以手动翻译，或改用 Verum 目标。
- **`realize=` 会完全跳过函数体降级。** 如果你设置了 `realize="..."`，
  函数体将被无条件替换为委托包装器——降级器根本不会被调用。仅当你明确*需要*该绑定时再使用它。
- **目标语法遵循各目标语言的惯用法，而非字面 Verum 语义。**
  `Eq` 在 OCaml 中降级为 `=`，在 Lean 中降级为 `==`（可判定运行时相等），在 Coq 中降级为 `=?`（mathcomp 布尔相等）。
  在依赖特定语法接口之前，请先阅读 §3.1 的覆盖矩阵表。
- **重整后的标识符。** OCaml 输出会将 `plus.comm` 重整为 `plus_comm`。
  如果你从外部 Coq/Lean 代码中引用提取出的名称，请使用重整后的形式。
- **Match 守卫会触发回退。** 带有 `when` 守卫的 `match` 分支会从降级器返回 `None`（优雅回退）。
  请将其改写为分支体内部的嵌套 `if`，以便部分覆盖降级器能够处理。

## 10. 另请参阅 {#10-see-also}

- **[参考 → 属性注册表](/zh/docs/reference/attribute-registry#program-extraction)** —— 完整属性表。
- **[参考 → CLI 命令](/zh/docs/reference/cli-commands#verum-extract-file-output-dir)** —— 标志参考。
- **[验证 → 证明导出](/zh/docs/verification/proof-export)** —— 导出*证明证书*（而非程序内容）。
- **[验证 → CLI 工作流](/zh/docs/verification/cli-workflow)** —— 完整验证 CLI 接口。
- **[语言 → 属性](/zh/docs/language/attributes)** —— 属性的使用指南。
