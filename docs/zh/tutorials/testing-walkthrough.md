---
sidebar_position: 12
title: 测试实战演练
description: "Verum 文档：测试实战演练。"
locale: "zh"
canonicalId: "tutorials/testing-walkthrough"
canonicalSha256: "1f0f236a473554a3"
slug: "/zh/docs/tutorials/testing-walkthrough"
---

# 测试实战演练——从零到成熟的测试套件 {#testing-walkthrough-from-zero-to-a-mature-suite}

这是一篇手把手的实战教程：我们将构建一个小型文本工具包 cog，并把它的测试套件从一条最简单的断言逐步扩展至基于属性的测试、参数化用例、回归锁定、基准测试以及 CI 输出。其中的每一段代码都能通过当前发布的 `verum` 二进制直接编译——没有任何假设语法。

如果你想直接查阅参考文档而非跟随演练过程，请跳转到 **[工具链 → 测试](/zh/docs/tooling/testing)**。

## 环境搭建 {#setup}

```bash
verum new tx --profile application
cd tx
```

我们将实现一个微型文本处理库：`reverse`、`is_palindrome`、`title_case`。将 `src/lib.vr` 替换为（或新建为）如下内容：

```verum
// src/lib.vr
module tx;

public fn reverse(s: &Text) -> Text {
    let mut chars: List<Char> = [];
    for c in s.chars() {
        chars.push(c);
    }
    chars.reverse();
    let mut out = Text.with_capacity(s.len());
    for c in chars.iter() {
        out.push(*c);
    }
    out
}

public fn is_palindrome(s: &Text) -> Bool {
    let r = reverse(s);
    *s == r
}

public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push(c);
            start_of_word = true;
        } else if start_of_word {
            for cu in c.to_uppercase() { out.push(cu); }
            start_of_word = false;
        } else {
            for cl in c.to_lowercase() { out.push(cl); }
        }
    }
    out
}
```

我们还需要一个简单的 `main` 函数，以便 `verum build` 能够顺利构建：

```verum
// src/main.vr
fn main() {
    print("tx — text utilities\n");
}
```

## 第 1 步 — 第一个 `@test` {#step-1-the-first-test}

创建 `tests/reverse.vr`：

```verum
// tests/reverse.vr
mount tx.{reverse};

@test
fn reverse_hello() {
    assert_eq(reverse(&"hello"), "olleh");
}
```

运行测试：

```bash
$ verum test
     Testing tx v0.1.0 (aot)

running 1 test (tier=aot, parallel=false)
test reverse.reverse_hello ... ok (210ms)

test result: ok. 1 passed; 0 failed; 0 ignored; 1 total; finished in 220ms
```

需要了解两点：

- 测试运行器凭借 `@test` 属性发现了 `reverse_hello`，并将其命名为 `reverse.reverse_hello`（即 `文件.函数`）。
- `(210ms)` 是**包含 AOT 编译在内的总挂钟时间**。在日常快速迭代的内部循环中，请使用 `--interp`：

```bash
$ verum test --interp
test reverse.reverse_hello ... ok (0.21ms)
```

对于小型测试而言速度快了两个数量级——在开发过程中可以充分利用这一点。

## 第 2 步 — 使用 `@test_case` 编写多组用例 {#step-2-many-cases-with-testcase}

我们当然可以把 `reverse_world`、`reverse_empty` 等写成多个独立函数。但更好的做法是把多个 `@test_case` 堆叠在同一个函数上，让测试运行器自动展开：

```verum
@test
@test_case("",        "")
@test_case("a",       "a")
@test_case("ab",      "ba")
@test_case("hello",   "olleh")
@test_case("racecar", "racecar")
fn reverse_table(input: Text, expected: Text) {
    assert_eq(reverse(&input), expected);
}
```

每一组用例都会生成独立的测试名称：

```text
test reverse.reverse_table[0] ... ok
test reverse.reverse_table[1] ... ok
test reverse.reverse_table[2] ... ok
test reverse.reverse_table[3] ... ok
test reverse.reverse_table[4] ... ok
```

如果第 3 行失败，你会直接看到 `reverse_table[3] ... FAILED`——不用翻看失败详情就能立刻知道哪一行坏了。对比一下写在一个大 `for` 循环里的反模式：第一次失败就会中止循环，并掩盖后面所有用例的结果。

按预期只筛选某一行来运行也很简单：

```bash
verum test --filter "reverse_table\[3\]" --exact
```

## 第 3 步 — 第一个属性测试 {#step-3-the-first-property-test}

我们注意到*对于任意 `Text`*，都满足 `reverse(reverse(x)) == x`。这就是一条性质——让测试框架自动生成 100 个随机输入来验证它：

```verum
mount tx.{reverse};

@property
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

```bash
$ verum test --interp --filter reverse_is_involutive
test reverse.reverse_is_involutive ... ok (0.94ms)
```

一百组输入在不到一毫秒内完成。测试框架从 `Text` 生成器中抽取了随机字符串（包含 ASCII 可打印字符与各类 Unicode 特殊字符——emoji、组合变音标记、BMP 字符）。

如果你想进行更深入的探索：

```verum
@property(runs = 10_000)
fn reverse_is_involutive(s: Text) { … }
```

## 第 4 步 — 用 PBT 发现 Bug {#step-4-find-a-bug-with-pbt}

现在来测试 `is_palindrome` 和 `title_case`。添加以下测试：

```verum
mount tx.{is_palindrome, title_case};

@property
fn palindrome_after_reverse(s: Text) {
    if is_palindrome(&s) {
        assert_eq(reverse(&s), s);
    }
}

@property
fn title_case_idempotent(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

运行：

```bash
$ verum test --interp
running 7 tests (tier=interpret, parallel=false)
test reverse.reverse_hello                    ... ok
test reverse.reverse_table[0]                 ... ok
test reverse.reverse_table[1]                 ... ok
test reverse.reverse_table[2]                 ... ok
test reverse.reverse_table[3]                 ... ok
test reverse.reverse_table[4]                 ... ok
test reverse.reverse_is_involutive            ... ok
test props.palindrome_after_reverse           ... ok
test props.title_case_idempotent              ... FAILED (3ms)

failures:

  --- props.title_case_idempotent ---
  property failed after 7 iterations
    seed: 0xa1b2c3d4e5f6a7b8
    original: ("É̀😀a")           ← 随机 Unicode 暴露了该 Bug
    shrunk: ("É̀")                ← 收缩为两个组合标记码点
    error: AssertionFailed { message: "assertion failed", pc: 73 }
    replay: verum test --filter 'props.title_case_idempotent' \
            -Z test.property_seed=0xa1b2c3d4e5f6a7b8

test result: FAILED. 8 passed; 1 failed; 0 ignored; 9 total
```

测试框架依次完成了以下操作：

1. 不断抽取随机字符串，直到在第 7 次迭代触发属性失败。
2. 将输入收缩为一个仅含 2 个码点的大小写映射边界用例。
3. 把对应的种子保存到 `target/test/pbt-regressions.json`。
4. 打印出一条单行重放命令。

查看保存下来的种子文件：

```bash
$ cat target/test/pbt-regressions.json
{
  "schema": "verum-pbt-regressions/v1",
  "entries": [
    {
      "test": "props::title_case_idempotent",
      "seed": "0xa1b2c3d4e5f6a7b8",
      "first_seen": "2026-04-25T08:11:33Z",
      "shrunk_input": "(\"É̀\")"
    }
  ]
}
```

请提交这个文件。从今往后，每一次 CI 运行都会**优先重放这个种子**；只要该 Bug 将来再次出现，你的测试套件就会立刻捕获它。

## 第 5 步 — 修复 Bug 并观察回归库自动清理 {#step-5-fix-the-bug-watch-the-db-prune}

收缩后的输入把问题精准指向了 `to_lowercase().next()` 调用——`É̀`（带抑音符的 E 加上组合抑音符）由两个码点组成，而 `to_lowercase()` 返回的迭代器可能会产出多个字符。修复代码如下：

```verum
public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push_char(c);
            start_of_word = true;
        } else if start_of_word {
            for cu in c.to_uppercase() { out.push_char(cu); }
            start_of_word = false;
        } else {
            for cl in c.to_lowercase() { out.push_char(cl); }
        }
    }
    out
}
```

重新运行：

```bash
$ verum test --interp --filter title_case
test props.title_case_idempotent ... ok (1ms)
```

回归库中的种子被优先重放（仍固定在原先触发 Bug 的输入上），修复后的代码通过了验证，该条目随即被**自动清理**：

```bash
$ cat target/test/pbt-regressions.json
{ "schema": "verum-pbt-regressions/v1", "entries": [] }
```

回归库只记录*当前仍在失败*的种子。修复 Bug 后无需任何手动维护。

## 第 6 步 — 基于有界精化类型的生成器 {#step-6-bounded-refinement-driven-generators}

添加一个保持长度的属性测试：

```verum
@property
fn reverse_preserves_length(s: Text) {
    assert_eq(reverse(&s).len(), s.len());
}
```

这已经很简洁了。但假设你想测试一个*要求*输入必须足够小的函数，精化类型可以直接驱动生成器：

```verum
fn fast_path_only(n: Int{ it >= 1 && it <= 64 }) -> Int {
    // … 针对小规模 n 手工调优；边界由类型系统保证
    n * n
}

@property
fn small_squares_in_bound(n: Int{ it >= 1 && it <= 64 }) {
    let y = fast_path_only(n);
    assert_between(y, 1, 4096);
}
```

生成器会读取 `Int{ it >= 1 && it <= 64 }` 并只生成该边界内的值；收缩器（shrinker）同样会始终保持在边界内。零样板代码。

## 第 7 步 — 使用 `seed` 锁定历史回归用例 {#step-7-locking-down-a-regression-with-seed}

假设那个标题大小写转换的 Bug 在一次重构中再次出现。修复之后，你希望将这个*精确的*历史输入永久固化进测试套件：

```verum
// issue #1234 回归测试 — title_case 中的组合标记
@property(seed = 0xa1b2c3d4e5f6a7b8)
fn title_case_idempotent_for_combining_marks(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

设置 `seed` 后，测试框架会针对该种子执行*恰好一次迭代*。它本质上就是一个带有记录在案的历史输入的 `@test`。

## 第 8 步 — 有意识地选择执行层级 {#step-8-pick-a-tier-on-purpose}

默认执行层级为 AOT。开发时使用 `--interp` 获取快速反馈，在构建 CI 流程中运行 `--aot`：

```bash
verum test --interp                       # 开发迭代周期
verum test --interp --filter title_case   # 聚焦单个模块
verum test --aot                          # 合并前健全性检查
verum test --aot --coverage               # 生成 profraw 覆盖率文件
```

无论 `--tier` 设置为何，属性测试**始终**通过解释器运行——参见 **[工具链 → 属性测试](/zh/docs/tooling/property-testing#how-a-property-is-run)**。

## 第 9 步 — 接入 CI {#step-9-wire-it-into-ci}

```yaml
# .github/workflows/test.yml
name: tests
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: verum-lang/setup-verum@v1
      - run: verum test --aot --format junit > target/test/results.xml
      - uses: dorny/test-reporter@v1
        if: always()
        with:
          name: Verum tests
          path: target/test/results.xml
          reporter: java-junit
```

用于代码扫描（Code Scanning，失败会直接内联标注在 PR diff 上）：

```yaml
      - run: verum test --aot --format sarif > results.sarif
      - uses: github/codeql-action/upload-sarif@v3
        with: { sarif_file: results.sarif }
```

用于支持 TAP 的基础设施：

```bash
verum test --aot --format tap | prove -e cat -
```

别忘了提交 `target/test/pbt-regressions.json`——它是一个体积很小的 JSON 文件，能把每一次历史 PBT 失败永久锁定在测试套件中。

## 第 10 步 — 编写基准测试 {#step-10-write-a-benchmark}

为了衡量 `reverse` 的开销，在相同输入上反复运行它，并在代码改动前后对比结果。

```verum
// benches/reverse_bench.vr
mount tx.{reverse};

const ITERS: Int = 10_000;

@bench
fn reverse_short() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = reverse(&"hello");
        n = n + 1;
    }
}

@bench
fn reverse_long() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = reverse(&"a long enough string that the inner loop dominates");
        n = n + 1;
    }
}
```

```bash
$ verum bench --aot --warm-up-time 0.5 --measurement-time 1.5
```

在优化前保存基线：

```bash
verum bench --aot --save-baseline pre-opt
```

完成修改后，与基线进行对比：

```bash
verum bench --aot --baseline pre-opt --noise-threshold 5.0
```

仅当性能变化超过 5% **且**当前结果与基线的 95% 置信区间互不重叠时，测试框架才会标记为性能退化——必须同时满足这两个条件，因此单次噪声波动不会触发误报。

## 第 11 步 — 调试特定失败用例 {#step-11-debugging-a-specific-failure}

每次失败时打印的种子让复现与调试只需一行命令：

```bash
verum test --filter 'props.title_case_idempotent' \
  -Z test.property_seed=0xa1b2c3d4e5f6a7b8
```

借助交互式解释器进一步排查——打印中间值，缩小问题范围：

```verum
@property(seed = 0xa1b2c3d4e5f6a7b8)
fn title_case_idempotent_repro(s: Text) {
    let t1 = title_case(&s);
    print(f"first pass: {t1:?}\n");          // 单次迭代 → 可安全打印
    let t2 = title_case(&t1);
    print(f"second pass: {t2:?}\n");
    assert_eq(t1, t2);
}
```

```bash
verum test --interp --filter repro --nocapture
```

`--nocapture` 可以让打印输出直接显示在终端上。

## 第 12 步 — 常用命令速查 {#step-12-summary-of-muscle-memory}

| 任务 | 命令 |
|------|------|
| 本地快速反馈 | `verum test --interp` |
| 仅运行单个测试 | `verum test --interp --filter foo` |
| 仅重放单个属性失败 | `verum test --filter foo -Z test.property_seed=0x…` |
| 合并前检查 | `verum test --aot` |
| 列出已发现的测试 | `verum test --list` |
| 仅运行已忽略测试 | `verum test --ignored` |
| 运行全部（含已忽略） | `verum test --include-ignored` |
| CI：JUnit | `verum test --aot --format junit > results.xml` |
| CI：SARIF | `verum test --aot --format sarif > results.sarif` |
| 覆盖率 | `verum test --aot --coverage` |
| 保存基准测试基线 | `verum bench --aot --save-baseline main` |
| 与基线对比 | `verum bench --aot --baseline main` |

## 下一步 {#what-next}

- **[工具链 → 测试](/zh/docs/tooling/testing)**——完整参考文档。
- **[工具链 → 属性测试](/zh/docs/tooling/property-testing)**——生成器与收缩器深度解析。
- **[指南 → 测试最佳实践](/zh/docs/guides/testing-best-practices)**——设计规范与反模式。
- **[参考 → CLI 命令](/zh/docs/reference/cli-commands#verum-test)**——全部命令行选项。
- **[参考 → 属性注册表](/zh/docs/reference/attribute-registry#testing)**——全部测试属性。
