---
sidebar_position: 7
title: 测试最佳实践
description: "Verum 文档：测试最佳实践。"
locale: "zh"
canonicalId: "guides/testing-best-practices"
canonicalSha256: "adf314482f8984ee"
slug: "/zh/docs/guides/testing-best-practices"
---

# 测试最佳实践 {#testing-best-practices}

一份在 Verum 中编写可维护、高速且*值得信赖*的测试套件的全面指南。本页的每条建议均与测试运行器保持一致——示例中展示的所有属性、断言与 CLI 标志均受 `verum test` 和 `verum bench` 支持。

:::tip{title="以 verum 测试运行器为依据"}
下文展示的所有断言调用、属性与 CLI 标志均对应于 `test.rs`、`property.rs` 和 `bench.rs` 中的运行器实现及 `core/base/panic.vr`。基于上下文的 mock 使用标准的 `provide` 绑定配合用户自定义的伪造实现。
:::

有关面向用户的命令表面（命令、输出格式、回归数据库），请参见 **[工具链 → 测试](/zh/docs/tooling/testing)** 与 **[工具链 → 属性测试](/zh/docs/tooling/property-testing)**。本页聚焦于*如何用好它们*。

## 快速开始 {#quick-start}

使用 Verum 内置的 `assert_eq` 与 `assert_ne` 函数，让单元测试保持确定性与表驱动风格：

```verum
fn normalize_tag(raw: &Text) -> Text {
    raw.trim().to_lowercase()
}

fn main() {
    // Table-driven cases verify boundary inputs deterministically
    let cases = List.from([
        ("  Alpha ", "alpha"),
        ("BETA", "beta"),
        ("v1.0", "v1.0"),
    ]);
    for pair in &cases {
        assert_eq(normalize_tag(&pair.0), pair.1);
    }
    assert_ne(normalize_tag(&"alpha"), "beta");
    print(f"testing-bp ok: cases={cases.len()}");
}
```

## 速览要点 {#tl-dr}

1. 只要函数接收带类型的输入，默认优先选择 `@property` 而非 `@test`——精化驱动的生成器能免费提供极高的覆盖率。
2. 每条测试路径只测一个断言；让测试框架的逐项报告告诉你究竟是哪条路径失败了。
3. 使用 `@ignore("…")` 标记慢速测试，而不是将其注释掉——`--include-ignored` 可使它们保持可运行状态。
4. 使用 `@test_case` 编写表驱动测试；避免在单个测试内部写 `for` 循环——`[N]` 后缀能提供精确的失败定位。
5. 浮点数比较务必使用 `assert_approx_eq`。毫无例外。
6. 将 `target/test/pbt-regressions.json` 提交到版本库——它能固化偶发问题，让 CI 持续替你拦截历史复现。
7. 默认执行层级是 AOT，这自有道理；用 `--interp` 做内循环快速迭代，用 `--aot` 验证最终交付给用户的构建。
8. CI 中优先使用 `--format junit`；人类阅读用 pretty/terse。仅在需要构建定制仪表盘时使用 JSON。

## 命名、目录布局与作用域 {#naming-layout-scope}

### 文件存放位置 {#where-files-live}

```
my_cog/
├── src/
│   └── lib.vr           # 生产代码
├── tests/
│   ├── arith.vr         # 每个内聚领域一个 .vr 文件
│   ├── parser.vr
│   └── fixtures/        # 黄金文件、快照与 JSON 测试夹具
└── verum.toml
```

`verum test` 会递归扫描 `tests/*.vr`。每个文件独立解析与编译。文件的基本名会成为测试输出中的模块标签：`tests/arith.vr` → `arith::test_name`。

### 测试命名 {#naming-tests}

选择读起来像*关于系统行为的陈述句*的名称，而不是*对测试运行器发出的指令*：

```verum
// 良好 —— 读起来像一条断言命题
@test fn empty_list_has_length_zero() { … }
@test fn cache_invalidates_on_write() { … }

// 避免 —— 只复述了显而易见的动作
@test fn test_list() { … }
@test fn check_thing() { … }
```

将相关命题归拢在同一文件中。混杂在大量无关测试中的单个测试名日后很难定位。

### 每个文件只关注一件事 {#one-concern-per-file}

如果 `tests/parser.vr` 膨胀到超过约 20 个涵盖互不相关关注点的测试（例如词法分析器 + 解析器 + AST 差异比对），请将其拆分。测试运行器以文件为粒度进行编译；更小的文件在修改时迭代更快。

## 断言——选用恰当的那一个 {#assertions-pick-the-right-one}

| 场景 | 断言 |
|------|------|
| 布尔谓词 | `assert(cond, "msg")` |
| `Eq` 类型的相等性检查 | `assert_eq(left, right)` |
| 不等性检查 | `assert_ne(a, b)` |
| 浮点数比较 | `assert_approx_eq(a, b, tol)` |
| 区间范围检查 | `assert_between(v, lo, hi)` |
| 列表升序检查 | `assert_is_sorted(&xs)` |
| 成员包含检查 | `assert_contains(&xs, &needle)` |
| 预期发生 panic | `catch_unwind(\|\| risky())`（来自 `core.base.panic`） |
| Optional/Result 成功 | `assert_some(opt)`, `assert_ok(res)` |
| Optional/Result 失败 | `assert_none`, `assert_err` |

为 `assert_eq` 或 `assert_ne` 传入第三个字符串字面量参数，可在失败时提供针对当前测试的诊断消息。

### 浮点数比较——绝不该写的 Bug {#float-comparison-the-one-bug-to-never-write}

```verum
// 错误。在 IEEE 754 下 0.1 + 0.2 != 0.3。该测试在真实 CPU 上会失败。
@test fn add() { assert_eq(0.1 + 0.2, 0.3); }

// 正确。
@test fn add() { assert_approx_eq(0.1 + 0.2, 0.3, 1e-12); }
```

默认容差为 `1e-9`；请根据具体运算的预期误差在每个测试中收紧或放宽。

### 自定义消息——说明出了什么错，而非重复失败事实 {#custom-messages-say-what-s-wrong-not-what-failed}

```verum
// 噪音 —— 断言宏本身已经告诉我们 X != Y 了
assert_eq(a, b, "values not equal");

// 有效信号 —— 现在我立刻知道问题可能出在哪里
assert_eq(a, b, f"after compaction we expected idempotent merge: {a} vs {b}");
```

## `@test` 与 `@property`——一棵决策树 {#test-vs-property-a-decision-tree}

```
函数是否接收可映射到 PBT 生成器的带类型参数
（Bool、Int、精化 Int、Float、Text、Maybe、Result、List、Ordering、元组）？
├── 是
│   ├── 性质是否为“对域 X 中的所有输入，P 均成立”？   →  @property
│   ├── 仅需少量特定用例？                            →  @test_case（参数化）
│   └── 单个手动挑选的用例？                          →  @test
└── 否（变更状态、IO 密集、异步、或 PBT 不支持的自定义类型）
    └── @test
```

**示例：**

```verum
// 关于所有整数的命题 —— @property
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}

// 手动挑选的边界用例 —— @test_case 接收标量字面量（Int、Float、Bool、Text）
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(9223372036854775807, 1, -9223372036854775808)   // Int.MAX + 1 溢出回绕为 Int.MIN
fn wrapping_add_cases(a: Int, b: Int, expected: Int) {
    assert_eq(a.wrapping_add(b), expected);
}

// 修改状态、无参数 —— 普通 @test
@test
fn cache_grows_with_writes() {
    let mut c: LruCache<Text, Int> = LruCache.new(16);
    c.insert("a", 1);
    c.insert("b", 2);
    assert_eq(c.len(), 2);
}
```

## 属性测试——为反例缩减而设计 {#property-tests-designing-for-shrinking}

测试框架会将每一个反例缩减（shrink）到最小规模。为了得到有用的缩减结果，编写属性时应确保**更小的失败输入仍然是有效输入**：

```verum
// 良好 —— 每个 Int 都是有效输入，可自由缩减。
@property fn double_is_even(x: Int) { assert((x * 2) % 2 == 0); }

// 糟糕 —— 该属性仅对非空列表触发；缩减器无法将 xs 缩减为 []
// 因为存在提前返回，导致失败停留在随机数生成器碰巧抽出的长度上，
// 而不是最小的失败输入。
@property fn first_unique(xs: List<Int>) {
    if xs.is_empty() { return; }
    let head = xs[0];
    assert_eq(xs.iter().filter(|x| *x == head).count(), 1);
}

// 良好 —— 由独立的首元素与尾部列表构造非空列表，使每个生成输入均有效，
// 且 `tail` 可自由缩减至 []。
@property fn first_unique(head: Int, tail: List<Int>) {
    let mut xs = [head];
    for x in tail.iter() { xs.push(*x); }
    assert_eq(xs[0], head);
}
```

若有疑问，连续运行两次 `verum test --filter your_prop` 并观察回归数据库中的种子。如果重复失败都能缩减到相同的最小值，说明你的属性定义良好。

### 选择 `runs` 与 `seed` {#picking-runs-and-seed}

```verum
// 默认值 —— 运行 `[test].proptest_cases`（默认为 256）。
@property fn fast(x: Int) { … }
```

请在 `verum.toml` 中配置用例数量与确定性重放种子（`[test].proptest_cases` 与 `[test].property_seed = "0x..."`），或通过 CLI 覆盖参数指定（`-Z test.proptest_cases=10000`、`-Z test.property_seed=0xDEADBEEFCAFEBABE`）。（诸如 `@property(runs = ...)` 或 `@property(seed = ...)` 等按测试传入的具名参数目前不会被属性参数处理器解析，在运行时会被忽略。）

## `@test_case`——表驱动测试的正确打开方式 {#testcase-table-driven-tests-done-right}

每条 `@test_case` 声明都会生成一个独立的 `name[N]` 测试。运行器会分别报告每一项——失败时能精确指向具体哪一行。

```verum
@test
@test_case("",        0)
@test_case("a",       1)
@test_case("ab",      2)
@test_case("abc",     3)
@test_case("ąść",     3)        // Unicode —— 按字符计数而非字节计数
@test_case("a\u{0301}", 2)      // 组合字符：a + 组合重音符
fn char_count(s: Text, expected: Int) {
    assert_eq(s.chars().count(), expected);
}
```

输出：

```text
test text::char_count[0] ... ok
test text::char_count[1] ... ok
test text::char_count[2] ... ok
test text::char_count[3] ... ok
test text::char_count[4] ... ok
test text::char_count[5] ... FAILED  ← 组合字符所在行
```

**反模式：在单个测试内写 `for` 循环：**

```verum
@test
fn char_counts() {
    let cases = [("", 0), ("a", 1), ("ab", 2), ("ąść", 3)];
    for (s, expected) in &cases {
        assert_eq(s.chars().count(), *expected);
    }
}
```

第一次失败就会中断整个循环；在修好第一条之前，你无法得知后续行是否也有问题。使用 `@test_case` 时每一行都会独立执行，一次运行即可看清完整的失败全貌。

## 忽略测试——留下可追溯记录 {#ignoring-tests-leave-a-paper-trail}

```verum
@test
@ignore("requires external platform fixture")
fn deletes_directory_recursively() { … }
```

运行包括被忽略测试在内的全部测试：
```bash
verum test --include-ignored
```

*仅*运行被忽略的测试（例如你在集中排查不稳定测试列表时）：
```bash
verum test --ignored
```

`reason` 参数为可选的说明性文字；请务必填写，以保持被跳过测试的自文档化。

## 过滤、精确匹配与 `--skip` 逃生舱 {#filtering-exact-match-and-the-skip-escape-hatch}

```bash
# 子串匹配 —— 快速但较宽泛
verum test --filter parser

# 精确匹配 —— 当子串过滤过于宽泛时使用
verum test --filter "parser::handles_empty_input" --exact

# 反向过滤 —— 排除被子串匹配过度命中的测试。可重复指定。
verum test --filter parser --skip slow_parse --skip wip_parser
```

过滤逻辑：
1. `--filter` 保留名称中包含指定字符串的测试（若配合 `--exact` 则精确匹配）。
2. `--skip <PAT>` 移除剩余测试中名称包含 `PAT` 的项。
3. `--ignored` / `--include-ignored` 进一步筛选最终生效的测试集。

## 执行层级选择——何时使用哪一种 {#tier-choice-when-to-use-which}

`verum test --interp`（Tier 0）：

| 适用场景 | 不适用场景 |
|----------|------------|
| 开发期间的内循环快速迭代 | 需要启动子进程的集成测试 |
| 带完整诊断信息地复现 `@property` 失败 | 覆盖率插桩（`--coverage` 仅面向 AOT 构建） |
| 密集触发 FFI 原语的测试 | 合入前的最终全面校验 |

`verum test --aot`（Tier 1，默认）：

| 适用场景 | 不适用场景 |
|----------|------------|
| CI 门禁与独立 SDK 验证 | 本地快速反馈（LLVM 预热开销真实存在） |
| 与发布版一致的原生验证 | 调试期间针对单个测试的反复复现 |
| 贴近真实场景的性能断言 | 交互式内循环修改 |

当 AOT 与解释器结果不一致时，这种不一致*本身就是 Bug*。请提交缺陷报告。

## 测试并行度 {#test-parallelism}

在 `verum.toml` 中配置：

```toml
[test]
parallel     = true        # 默认值：true（设为 false 可串行执行）
timeout_secs = 60          # 默认值：60；0 = 单个测试不设超时
```

当 `parallel = true` 时，通过 CLI 覆盖线程数（默认情况下，`--aot` 使用 2 个工作线程以限制并发 LLVM 内存占用，而 `--interp` 使用宿主机 CPU 核心数）：

```bash
verum test --test-threads 4    # 上限设为 4 个工作线程
verum test --test-threads 1    # 尽管配置了 [test].parallel，仍串行执行
```

默认启用并行执行（`parallel = true`），因此测试不应共享可变全局状态。如果某套测试依赖共享外部状态，请在 `verum.toml` 中设置 `parallel = false`（或传入 `--test-threads 1`）并注释说明原因，以便在排查问题时立即排除并发因素。

### 异步测试 {#async-tests}

请注意，`verum test` 生成的测试框架包装器会以同步方式调用每个 `@test` 函数（`public fn {runner}() -> Int { {name}(); 0 }`），因此请通过同步测试包装器或本地运行时执行器显式驱动异步逻辑，而不要指望 `@test` 自动轮询裸 `async fn`，并且需要显式断言 `Result` 值（返回 `()` 的 `@test` 无法通过 `?` 传播错误）：

```verum
type ApiClient is protocol {
    fn get_profile(&self, id: Int) -> Result<Profile, Error>;
};

@test
fn fetches_user_profile() {
    let client = FakeApiClient.with_alice();
    let profile = assert_ok(client.get_profile(42));
    assert_eq(profile.name, "Alice");
}
```

需要伪造时钟或仅限测试使用的上下文？请参阅 **[实用指南 → 韧性模式](/zh/docs/cookbook/resilience)** 获取伪造时钟的测试模式。

## CI 集成 {#ci-integration}

### GitHub Actions {#github-actions}

```yaml
- name: Run tests
  run: verum test --aot --format junit > results.xml
- name: Publish results
  if: always()
  uses: dorny/test-reporter@v1
  with:
    name: Verum tests
    path: results.xml
    reporter: java-junit
```

用于代码扫描 / SARIF：

```yaml
- run: verum test --aot --format sarif > results.sarif
- uses: github/codeql-action/upload-sarif@v3
  with:
    sarif_file: results.sarif
```

### GitLab {#gitlab}

```yaml
test:
  script:
    - verum test --aot --format junit > results.xml
  artifacts:
    reports:
      junit: results.xml
```

### 传统 / 支持 TAP 的 CI（Jenkins、BuildKite 等） {#classic-tap-aware-ci-jenkins-buildkite-etc}

```bash
verum test --aot --format tap | tee results.tap | prove -e cat -
```

### 自定义仪表盘（NDJSON） {#custom-dashboards-ndjson}

```bash
verum test --aot --format json \
  | jq -c 'select(.event == "test")' \
  > test-events.ndjson

verum bench --aot --format json > bench.json
```

JSON 模式保持稳定：回归数据库遵循 `verum-pbt-regressions/v1`，基准测试结果遵循类似的 schema。在 CI 中对比各次运行的结果，即可在合入前拦截性能回退。

## 代码覆盖率 {#coverage}

```bash
verum test --aot --coverage
```

`--coverage` 会为 AOT 测试二进制文件插桩一个按函数入口计数的数组，并报告已插桩的函数数量。将这些计数器导出为外部分析格式（例如 `.profraw` / `llvm-cov`）的功能尚未实现；具体范围请参阅 **[工具链 → 测试（覆盖率）](/zh/docs/tooling/testing#coverage)**。

### 应该追踪什么指标 {#what-to-track}

在评估测试充分性时，请优先关注**分支覆盖率**而非单纯的行覆盖率：一条包含单条语句的 `match` 分支可能被单个输入覆盖，但仍可能掩盖未经测试的分支。对于注重形式化验证的项目，请将分支测试与精化契约及 `@property` 生成器结合使用。

## 基准测试——何时写、测什么、怎么写 {#benchmarking-when-what-how}

### 何时编写 `@bench` {#when-to-write-a-bench}

- 该函数是热点——它出现在 `--profile` 火焰图上，或在你关心的基准测试中占据可观比例。
- 该函数存在已知的低效替代实现，你希望证明新方案胜出（例如“字符串拼接比 Builder 慢 5×”）。
- 你希望通过 CI 基线检查，防止某条关键热路径出现性能回退。

### 何时不要编写 `@bench` {#when-not-to-write-a-bench}

- 该函数并非热点。为非热点编写基准测试纯属噪音。
- 方差过大，以至于主指标的 ±CI95 区间宽于你想检测的回归幅度。请先降低方差。
- 该函数执行 I/O 或系统调用——这些开销会彻底淹没函数体内部我们真正想测量的部分。微基准测试请只用于纯计算逻辑。

### 编写规范 {#conventions}

```verum
mount core.encoding.json;

const ITERS: Int = 10_000;       // 摊销每次迭代的框架开销

@bench
fn parse_tiny_json() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = json.decode(&"42").unwrap();
        n = n + 1;
    }
}
```

合理选择 `ITERS`，使单次 `@bench` 调用耗时在约 1–10 ms 之间。太短会被计时器噪声主导；太长则会拖慢“修改—基准测试”的迭代周期。

对于解释器模式的基准测试（`--interp`），框架会禁用 1 亿条 VBC（Verum 字节码）指令上限——参见 **[工具链 → 属性测试](/zh/docs/tooling/property-testing#gotchas)**。

### 基线对比 {#baselines}

```bash
# 提交一条基线，供所有人进行对比
verum bench --aot --save-baseline main

# 修改代码后，与已保存的基线进行对比（人类可读的差异输出；
# 请注意 `--format json` 会抑制基线对比输出，且 `BenchResult`
# 不包含 `regressed` 字段）
verum bench --aot --baseline main --noise-threshold 5.0
```

显著性检验：仅当同时满足（a）中位数变化超过噪声阈值，且（b）当前结果与基线的 95% 置信区间互不重叠时，才会标记为性能回退。两个条件必须同时成立。

## 回归数据库工作流 {#regression-db-workflow}

将 `target/test/pbt-regressions.json` 提交到版本库（它是一个体积很小、格式稳定的 JSON 文件）。在全新克隆上运行的 CI 会**优先**重放每一个历史失败种子，然后再抽取新的随机种子——你的测试套件因此*记住了*所有曾发现过的 Bug。

当回归数据库中的某个种子通过测试（因为 Bug 已被修复）时，该条目会自动剪除。修好一个 Bug = 数据库减少一行，无需人工维护。

如果某次大规模重构后数据库变得冗杂：
```bash
rm target/test/pbt-regressions.json   # 清空；下次出现失败时会自动重建
```

## Mock 与伪造实现 {#mocks-and-fakes}

Verum 的上下文系统直接负责处理依赖注入。为上下文定义一个伪造实现，并在测试期间使用 `provide` 进行绑定：

```verum
mount core.base.result.Error;
mount core.context.standard.{Database, QueryRow};

type Profile is { name: Text, age: Int };

implement Profile {
    fn from_row(row: &QueryRow) -> Result<Profile, Error> {
        let name = row.get_index(0)
            .ok_or_else(|| Error.new("missing name column"))?;
        let raw_age = row.get_index(1)
            .ok_or_else(|| Error.new("missing age column"))?;
        let age = raw_age.parse_int()
            .map_err(|e| Error.new(f"invalid age: {e}"))?;
        Result.Ok(Profile { name: name.clone(), age })
    }
}

// 生产代码
fn fetch_profile(id: UserId) -> Result<Profile, Error> using [Database] {
    let result = Database.query(
        "select name, age from users where id = ?",
        [f"{id}"],
    ).map_err(Error.new)?;
    let row = result.rows.first()
        .ok_or_else(|| Error.new(f"user {id} not found"))?;
    Profile.from_row(&row)
}

// 测试代码
@test
fn parses_full_profile() {
    let fake = FakeDatabase.with_rows([("alice", 30)]);
    provide Database = fake {
        let p = fetch_profile(UserId(1)).unwrap();
        assert_eq(p.name, "alice");
    }
}
```

带作用域的 `provide Database = fake { ... }` 代码块会在其作用域内绑定伪造上下文，退出时自动恢复外层提供者。利用这一模式可为使用 `using [Logger]`、`using [Clock]`、`using [Random]` 等类似上下文的代码编写确定性测试。

## 常见反模式 {#common-anti-patterns}

### 测试 = 把生产代码再抄一遍并撒上 `assert` {#test-production-code-with-assert-sprinkled-in}

```verum
// 糟糕 —— 高度耦合：这种与生产代码步调一致的重写无法捕获生产代码本身的那类 Bug。
@test
fn bigsum() {
    let mut total: Int = 0;
    for x in &xs { total = total + x; }
    assert_eq(total, big_sum(&xs));
}
```

测试必须*独立*于生产实现。应当对照一个**参考模型**来测试——一个虽然较慢但显而易见的参考实现、一组手工算出的预期值，或一条数学不变量。如果你发现自己在测试里重新实现了一遍生产逻辑，那你其实并没有在测试。

### 在测试中使用休眠等待 {#sleeping-in-tests}

```verum
@test async fn flushes_eventually() {
    spawn_writer();
    sleep_ms(500);
    assert_eq(read_back(), expected);
}
```

`sleep` 是绑定在你当前机器负载上的隐藏竞态条件。应当显式把系统驱动到已知状态（使用同步原语、带超时的轮询循环或伪造时钟），然后再检查状态。

### 直接删除不稳定的测试 {#disabling-a-flaky-test-by-deletion}

不稳定的测试是金丝雀（预警信号），不要杀掉它。使用 `@ignore("requires external platform fixture")` 可以让该失败项在 `--list` 和 `--include-ignored` 运行中保持可见，同时不阻塞 CI。然后去*修复那个 Bug*。

### 在测试辅助函数中隐藏分支逻辑 {#hiding-logic-in-a-test-helper}

```verum
fn make_request(...) { /* 60 行初始化配置 */ }

@test fn handles_redirect() { let r = make_request(…); assert_eq(r.status, 301); }
@test fn handles_404()      { let r = make_request(…); assert_eq(r.status, 404); }
```

辅助函数本身没问题，但把分支逻辑藏在测试体之外的辅助函数就有问题了。如果 `make_request` 自己包含了一棵决策树，那么上面两个测试测的其实是辅助函数，而不是你的系统。

## 提升测试套件自身性能的技巧 {#performance-tips-for-the-test-suite-itself}

- **每个测试文件只编译一次。** 运行器会自动做到这一点；不要为了调用一个辅助函数而 `mount` 庞大的传递依赖树。
- **仅在 `--release` 下检查的断言**应放在 `@cfg(debug_assertions)` 中，而不是普通测试里。保持开发期测试的高速运行。
- **大型测试夹具数据**应存放在 `tests/fixtures/` 中，通过 `fs.read_to_string` 加载。不要把上万行的 JSON 字面量直接粘贴进测试文件——每次重新编译时解析器都要为此付出代价。
- **将相关测试归组**，使单文件保持较少的导入数量。20 个共享同一已挂载模块的测试，其编译速度远快于 20 个各自重复挂载一份拷贝的文件。
- **合理设置 `[test].proptest_cases`。** 默认的 256 个用例适合快速开发循环；在夜间 CI 中可通过 `-Z test.proptest_cases=10000` 调高次数。

## 另请参阅 {#see-also}

- **[工具链 → 测试](/zh/docs/tooling/testing)** —— 参数标志级参考。
- **[工具链 → 属性测试](/zh/docs/tooling/property-testing)** —— PBT 深度解析。
- **[参考 → CLI 命令](/zh/docs/reference/cli-commands#verum-test)** —— 全部参数标志。
- **[参考 → 属性注册表](/zh/docs/reference/attribute-registry#testing)** —— 全部测试属性。
- **[参考 → verum.toml](/zh/docs/reference/verum-toml)** —— `[test]` 配置结构。
- **[从 Rust 迁移 → 测试](/zh/docs/migrating/from-rust#testing)** —— `cargo test` ↔ `verum test` 速查表。
