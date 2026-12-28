---
sidebar_position: 35
title: 测试实战配方
description: "Verum 文档：测试实战配方。"
locale: "zh"
canonicalId: "cookbook/testing-recipes"
canonicalSha256: "64ea0a0976ba797d"
slug: "/zh/docs/cookbook/testing-recipes"
---

# 测试实战配方 {#testing-recipes}

针对最常见测试模式的简短、可复制粘贴代码片段。更详尽的阐述请参见**[指南 → 测试最佳实践](/zh/docs/guides/testing-best-practices)**。

## 快速开始 {#quick-start}

使用 Verum 内置的 `assert`、`assert_eq` 和 `assert_ne` 函数（无 `!` 宏后缀）验证编码/解码往返不变量：

```verum
fn encode_pair(a: Int, b: Int) -> Text {
    f"{a}:{b}"
}

fn decode_pair(s: &Text) -> Maybe<(Int, Int)> {
    let parts = s.split(":");
    if parts.len() != 2 {
        return Maybe.None;
    }
    let a = parts[0].parse_int().ok()?;
    let b = parts[1].parse_int().ok()?;
    Maybe.Some((a, b))
}

fn main() {
    let encoded = encode_pair(7, 42);
    assert_eq(encoded, "7:42");
    assert_ne(encoded, "42:7");
    let decoded = decode_pair(&encoded).unwrap();
    assert_eq(decoded.0, 7);
    assert_eq(decoded.1, 42);
    assert(decode_pair(&"invalid").is_none());
    print(f"testing ok: {encoded}");
}
```

## 属性与断言速查表 {#testing-cheat-sheet}

| 语法结构 | 用途 |
|---|---|
| `@test` | 在 `tests/*.vr` 下发现的单元测试或集成测试 |
| `@test_case(a, b, expected)` | 参数化表驱动测试行 |
| `@property` | 随机属性测试（默认 `256` 组用例 + 收缩缩减） |
| `@should_panic` / `@ignore("reason")` | 预期 panic 检查 / 暂时挂起的测试 |
| `assert(cond)` / `assert_eq(a, b)` / `assert_ne(a, b)` | 内置断言（无 `!` 后缀） |
| `assert_approx_eq(left, right, eps)` | 基于位置参数的浮点数容差断言 |

## 往返属性（编码 → 解码 = 恒等） {#round-trip-property-encode-decode-identity}

```verum
mount tx.{encode, decode};

@property
fn encode_decode_round_trip(v: Int) {
    let bytes = encode(v);
    let back = decode(&bytes).unwrap();
    assert_eq(back, v);
}
```

对每一个序列化器都应使用此模式：JSON、BSON、Protobuf 以及你自己的二进制格式。测试框架会自动向你投喂负数、MAX、MIN 以及各类边界值。

## 代数定律 {#algebraic-laws}

```verum
@property fn add_commutative(a: Int, b: Int)              { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int)      { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                         { assert_eq(a + 0, a); }
@property fn mul_distributes(a: Int, b: Int, c: Int)      { assert_eq(a * (b + c), a * b + a * c); }
```

代数恒等式是世界上成本最低的属性测试——并且能立刻捕获重构引入的回归问题。

## 参考模型差分测试 {#reference-model-differential}

```verum
mount my_sort.{quicksort};
mount core.collections.{List};

@property
fn matches_stdlib_sort(xs: List<Int>) {
    let mine = quicksort(xs.clone());
    let mut expected = xs.clone();
    expected.sort();                    // 标准库——受信任的基准（原地排序）
    assert_eq(mine, expected);
}
```

将你的代码与一个较慢但显而易见正确的参考实现进行对比测试。两者的差异就是 bug；该属性会覆盖整个输入空间。

## 基于有界精化类型的输入生成 {#bounded-refinement-driven-inputs}

```verum
mount core.base.Bytes;

fn buffer_for(len: Int{ 0 <= it && it <= 8192 }) -> Bytes {
    let mut buf: List<Byte> = List.with_capacity(len);
    for _ in 0..len {
        buf.push(0 as Byte);
    }
    buf
}

@property
fn buffer_size_matches_request(len: Int{ 0 <= it && it <= 8192 }) {
    let buf = buffer_for(len);
    assert_eq(buf.len(), len);
    assert(buf.capacity() >= len);
}
```

生成器会读取精化约束并始终保持在 `[0, 8192]` 范围内；收缩器（shrinker）同样会遵守该边界。无需编写 `gen_len_in_range(...)` 辅助函数。

## 幂等性 {#idempotence}

```verum
@property
fn normalize_is_idempotent(s: Text) {
    let n1 = normalize(&s);
    let n2 = normalize(&n1);
    assert_eq(n1, n2);
}
```

适用于任何应收敛到规范形式的操作：大小写折叠、URL 规范化、JSON 规范化、AST 化简。

## 互逆函数对 {#inverse-pairs}

```verum
@property fn parse_unparse(t: Text) {
    if let Result.Ok(ast) = parse(&t) {
        // parse(unparse(parse(t))) == parse(t) — 通过 AST 往返
        let again = parse(&unparse(&ast)).unwrap();
        assert_eq(ast, again);
    }
}
```

每当你拥有 `f` 和 `f_inv` 时，属性 `f_inv(f(x)) == x`（或 `f(f_inv(y)) == y`）都能免费提供极佳的覆盖率。

## 带超时的异步测试 {#async-test-with-timeout}

```verum
mount core.async.timer.{timeout};

@test
async fn fetch_completes_quickly() {
    let result = timeout(100.millis(), fetch_user(42)).await;
    let user = assert_ok(result);
    assert_eq(user.name, "Alice");
}
```

测试运行器会自动处理 `async fn`；清单文件中的 `[test].timeout_secs` 配置充当外层安全护栏。

## Mock 上下文（依赖注入） {#mocked-context-di}

```verum
mount core.base.result.Error;
mount core.context.standard.{Database, Logger, QueryRow};

type Order is { id: OrderId, customer: Text };

implement Order {
    fn from_row(row: &QueryRow) -> Result<Order, Error> {
        let raw_id = row.get_index(0)
            .ok_or_else(|| Error.new("missing order id column"))?;
        let id_num = raw_id.parse_int()
            .map_err(|e| Error.new(f"invalid order id: {e}"))?;
        let customer = row.get_index(1)
            .ok_or_else(|| Error.new("missing customer column"))?;
        Result.Ok(Order { id: OrderId(id_num), customer: customer.clone() })
    }
}

fn process_order(id: OrderId) -> Result<Order, Error> using [Database, Logger] {
    Logger.info(f"processing {id}");
    let result = Database.query(
        "select id, customer from orders where id = ?",
        [f"{id}"],
    ).map_err(Error.new)?;
    let row = result.rows.first()
        .ok_or_else(|| Error.new(f"order {id} not found"))?;
    Order.from_row(&row)
}

@test
fn process_logs_and_returns_order() {
    let mock_db  = FakeDatabase.with_rows([("0042", "alice")]);
    let mock_log = RecordingLogger.new();
    provide Database = mock_db, Logger = &mock_log {
        let o = process_order(OrderId(42)).unwrap();
        assert_eq(o.id, OrderId(42));
        assert_contains(&mock_log.entries(), &"processing");
    }
}
```

`provide Ctx = value { ... }` 代码块限定了 mock 的作用域；退出代码块后即恢复生产环境的依赖绑定。生产代码中所有声明为 `using [X]` 的依赖在测试中都可直接注入替换。

## 测试 Panic 路径 {#testing-a-panic-path}

```verum
mount core.base.panic.{catch_unwind, PanicInfo};

fn withdraw(balance: Int, amount: Int) -> Int {
    if amount > balance { panic("insufficient funds"); }
    balance - amount
}

@test
fn withdrawing_more_than_the_balance_panics() {
    let r: Result<Int, PanicInfo> = catch_unwind(|| withdraw(50, 100));
    assert(r.is_err());

    // 在同一个测试中验证相反极性：合法取款绝不能被捕获为错误。
    // 单侧检查对于总是返回 `Err` 的 `catch_unwind` 实现也能侥幸通过。
    let ok: Result<Int, PanicInfo> = catch_unwind(|| withdraw(100, 40));
    assert(ok.is_ok());
}
```

`catch_unwind` 返回 `Result<T, PanicInfo>` —— 绝不是 `Result<T, Text>` —— 以便你检查捕获到的 `PanicInfo`，并同时验证发生 panic 的路径与不发生 panic 的路径。对于仅需确认是否发生了 panic 的简单 `Unit` 返回值断言，`core.base.panic.assert_panics(f)` 会直接委托给 `catch_unwind(f)`，并在 `f` 正常返回时失败。

:::caution{title="捕获 Panic 时的两个常见陷阱"}
**运行时陷阱（trap）不是 panic。** `catch_unwind(|| { let _ = 10 / 0; })` **不会**返回 `Err`——除以零会在展开（unwind）开始之前直接以 `Division by zero` 中止。只有显式的 `panic(…)`（以及构建在其上的断言辅助函数，包括 `assert` 与 `unreachable`）才是可捕获的。

**以语句结尾的闭包体。** 对于泛型 `catch_unwind<T, F: fn() -> T>`，闭包体若以分号结尾（`|| { something_bad(); }`），可能无法推导出 `T = Unit`。请以显式 `()` 结尾，或将闭包体写成表达式——`|| something_bad()`。
:::

## 参数化回归测试 {#parametrised-regression}

```verum
@test
@test_case("",        true)
@test_case("a",       true)
@test_case("ab",      false)
@test_case("aba",     true)
@test_case("racecar", true)
@test_case("hello",   false)
@test_case("É̀É̀É̀",  true)        // 历史 Unicode bug
fn is_palindrome_table(input: Text, expected: Bool) {
    assert_eq(is_palindrome(&input), expected);
}
```

每当出现 bug 时就追加一行；`[6]` 便成为历史回归记录。

## 通过标准输出进行快照测试 {#snapshot-via-stdout}

捕获渲染输出并与提交到仓库中的黄金文件（golden file）进行比对。适用于任何以*“生成这段精确文本”*为契约的代码——错误格式化器、代码生成器、美化打印器、CLI 帮助界面：

```verum
mount core.io.file;

@test
fn renders_greeting_matches_golden() {
    let out = render_greeting(&"Alice");
    let golden = file.read_to_string(&"tests/fixtures/greeting.golden").unwrap();
    assert_eq(out, golden);
}
```

当输出是有意变更时，更新黄金文件：`file.write(&"tests/fixtures/greeting.golden", &actual)`。

## 隔离不稳定测试 {#locking-down-a-flake}

```verum
@test
@ignore("depends on network — manual run only")
fn fetches_real_data() { /* 网络调用 */ }
```

```bash
verum test                          # 跳过该测试
verum test --include-ignored        # 手动运行它
verum test --ignored                # 仅运行不稳定/被跳过的测试
```

不要删除不稳定（flaky）的测试——它们是表明某处出了问题的唯一信号。标记它们，日后再修复。

## CI 中的基准测试回归检查 {#bench-regression-check-in-ci}

```bash
# 修改前：锁定当前基准数据（写入 target/bench/main.json）
verum bench --aot --save-baseline main

# 修改后：打印带显著性检验的对比表格
verum bench --aot --baseline main --noise-threshold 5.0

# 面向 CI 门禁的机器可读 JSON（verum-bench/v1），与 target/bench/main.json 对比
verum bench --aot --format json > current.json
jq -e --slurpfile base target/bench/main.json '
  ($base[0].results | map({(.name): .}) | add) as $b |
  [ .results[] | select($b[.name] != null)
    | . as $c | $b[.name] as $o
    | select((($c.median_ns - $o.median_ns) / $o.median_ns * 100) > 5.0
             and $c.ci95_lo_ns > $o.ci95_hi_ns)
  ] | length == 0
' current.json
```

回归的判定标准 = 中位数变慢幅度超过阈值 **且** 95% 置信区间互不重叠。两个条件必须同时满足。

## 延伸阅读 {#see-also}

- **[指南 → 测试最佳实践](/zh/docs/guides/testing-best-practices)** — 设计原则与反模式。
- **[教程 → 测试实战演练](/zh/docs/tutorials/testing-walkthrough)** — 完整的开发者工作流。
- **[工具链 → 属性测试](/zh/docs/tooling/property-testing)** — 生成器与收缩器参考。
- **[实战配方 → 反射友好的谓词](/zh/docs/cookbook/logic-functions)** — 基于不变量的证明与属性测试（PBT）的对比。
