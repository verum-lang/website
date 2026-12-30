---
sidebar_position: 3
title: "文本（text）"
description: "Text、Char、格式化字符串、正则表达式、标记字面量、大小写折叠、TextBuilder 与数值文本表示。"
status: partial
status_detail: "文本与字符 API 在解释器与原生后端上具有部分覆盖率。已覆盖的模块控制项包括核心文本、字符、大小写折叠、构建器、格式化、正则表达式、标记字面量、字节、写时复制与存储。数值格式化与进程共享回归用例仍存在限制。"
status_defects:
  - area: "文本（text）"
    summary: "仍保留两个缺陷定位用例（pin），且两者仅在多个测试共享同一进程时出现：通过返回 Less 的比较进行排序，以及构建格式化字符串的折叠操作。两者均无法在独立运行的程序中复现。"
  - area: "字符（char）"
    summary: "保留两个探测用例，分别用于不区分大小写的 ASCII 比较与一项通用类别（general-category）分类。"
  - area: "数值（numeric）"
    summary: "decimal 是代码树中最薄弱的模块——整数接收器上的取反（negation）未能分派，其下游的失败均由此引发。bigint 已完整实现。"
locale: "zh"
canonicalId: "stdlib/text"
canonicalSha256: "bfc921436386c28b"
slug: "/zh/docs/stdlib/text"
---

# `core.text` — UTF-8 文本、Char、格式化与正则 {#core-text-utf-8-text-char-formatting-regex}

> **状态说明。** 请参阅[标准库状态徽章体系](/zh/docs/stdlib/overview#stdlib-status-badge-system)。
>
> `Text` 接收器是标准库中仅次于 `Int` 的最常用类型，
> 因此 `Text` 中的任何缺陷都会广泛传播。位于 `core-tests/text/` 的一致性套件
> 使用 `@test` 锁定每个公开 API 行为，使用 `@property`/穷举扫描锁定每条
> 代数定律，使用 `@test` 验证每项跨标准库集成，并使用带 `@ignore` 的
> 回归测试锁定每个活跃缺陷。当缺陷修复时，移除 `@ignore` 即应
> 立即使测试变为通过。

`Text` 是 Verum 的 UTF-8 字符串类型：可通过 `&mut` 原地修改，并对短字符串提供小字符串存储（small-string storage）。其源码字段为 `{ptr: &unsafe Byte, len: Int, cap: Int}`。运行时同时追踪存储所有权；仅凭容量本身并不能标识分配器或允许释放缓冲区。这些字段并不构成可移植的外部 ABI。

- **环层级放置（`core/rings.toml`）：** `text.text`、`text.char` 和 `text.binary64`（IEEE 754 十进制到 binary64 解析）位于 **Ring 0（`primitive`）**，`Text` 由 `core.prelude` 自动重导出。`core.text` 伞状模块以及 `format`、`regex`、`builder`、`case_fold`、`tagged_literals` 和 `numeric` 位于 **Ring 2（`data`）**。
- **挂载路径：** `Text` 无需挂载即可直接使用；其他辅助项可从 `core.text.{...}`、`core.text.prelude.*` 或具体子模块（`core.text.regex`、`core.text.builder`、`core.text.case_fold`、`core.text.numeric.*`）挂载。

### 选择文本 API {#choosing-a-text-api}

| 需求 | API / 子模块 | 原因 |
|---|---|---|
| 常规 UTF-8 字符串 | `Text`（`core.prelude`） | 支持 `&mut` 原地修改、小字符串存储以及完整的 UTF-8 切片与迭代器 |
| 循环中的增量拼接 | `TextBuilder`（`core.text.builder`） | 预分配缓冲区，避免追加时的二次方重分配 |
| 模式匹配与提取 | `Regex`（`core.text.regex`） | 与执行层级无关的纯 Verum 正则表达式引擎 |
| 字符串插值与自定义格式化 | `f"..."` / `core.text.format` | 编译期格式化字面量，以及 `Formatter`、进制转换和 `Display`/`Debug` 辅助函数 |
| 不区分大小写的 ASCII 比较 | `core.text.case_fold` | 兼容 SQLite 的 ASCII `NOCASE` 大小写折叠与比较 |
| 任意精度数值字符串 | `core.text.numeric.{bigint, decimal, rational}` | 精确整数（`BigInt`）、十进制小数（`Decimal`、`BigDecimal`）与有理数 |

## 快速开始 {#quick-start}

```verum
mount core.text.builder.TextBuilder;
mount core.text.regex.Regex;

fn main() {
    let mut b = TextBuilder.with_capacity(32);
    b.push(&"hello, ");
    b.push(&"verum");
    let greeting = b.into_text();

    let re = Regex.new("v[a-z]+").unwrap();
    assert_eq(re.find(greeting), Maybe.Some("verum".clone()));
}
```

### 转换速查 {#text-conversions}

| 源类型 → 目标类型 | 惯用表达式 | 说明 |
|---|---|---|
| `Text` → `&Text` | `&s`（或 `&"literal"`） | 零拷贝借用；`&Text` 参数所必需 |
| `Text` → `&[Byte]` | `s.as_bytes()` | 无分配 UTF-8 字节切片 |
| `&[Byte]` → `Result<Text, Utf8Error>` | `Text.from_utf8(bytes)` | 校验 UTF-8 有效性 |
| 重复拼接 → `Text` | `TextBuilder.with_capacity(n)` → `.push(&part)` → `.into_text()` | 避免循环中的二次方重分配 |
| `Text` → `Int` / `Float` | `s.parse_int()` / `s.parse_float()` | 返回 `Result` 的受检解析 |
| 任意精度整数 / 十进制数 | `core.text.numeric.{bigint, decimal}` | `BigInt`（`complete`）与 `Decimal` |

| 文件 | 包含内容 | 状态 |
|---|---|---|
| [`text.vr`](#text) | `Text` UTF-8 API、迭代器（`Chars`、`ByteIter`、`CharIndices`、`Lines`、`TextMatches`、`TextMatchIndices`）、`Utf8Error`、`Utf16Error` | **partial** — [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) |
| [`char.vr`](#char) | `Char` 分类、UTF-16 编码、`CharPattern`、`GeneralCategory` | **partial** — [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) |
| [`format.vr`](#formatting-write) | `Formatter`、`FormatSpec`、`TextAlignment`、`Sign`、`FmtResult`、`DebugStruct`/`Tuple`/`List`/`Map`、`WriteError`/`WriteErrorKind`、`LowerHex`/`UpperHex`/`Binary`/`Octal`/`LowerExp`/`UpperExp`、`int_to_text`/`int_to_text_radix`、`print`/`println`/`eprint`/`eprintln`、`dbg`、`format_display`、`format_debug` | **stable** — [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) |
| [`regex.vr`](#regex) | `Regex`、`RegexError` —— 基于纯 Verum 引擎（`regex_engine.vr`）的七项操作，与执行层级无关 | **stable** — [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) |
| [`tagged_literals.vr`](#tagged-literals) | `validate_json` / `validate_sql` / `validate_uri` 运行时校验器 | **stable** — [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) |
| [`case_fold.vr`](#case-folded-comparison) | `fold_char_ascii` / `fold_byte_ascii` / `fold_text_ascii` / `compare_ascii_nocase` / `equal_ascii_nocase`（仅限 ASCII 的 SQLite `NOCASE`） | **stable** — [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) |
| [`builder.vr`](#textbuilder) | `TextBuilder` — 增量字符串构造 | **stable** — [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) |
| [`numeric/`](#numeric-text-representations) | `Decimal`、`BigInt`、`BigDecimal`、`Rational`、`modular` | **stable / partial**（`BigInt`、`modular`、`Rational` 为 stable；`Decimal`、`BigDecimal` 为 partial） — [core-tests/text/numeric](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric) |

状态词汇表 —— 与一致性清单（`core-tests/INVENTORY.md`）共用；上方及[一致性与已知限制](#conformance-defects)中的每个模块行均直接链接至其一致性测试套件目录：

| 状态 | 含义 |
|---|---|
| **complete** | 满足 **stable** 的全部要求，并达到一致性清单为其最高评级设定的覆盖标准：代数定律由基于属性的测试锁定、跨标准库集成已验证，且模块的审计发现已落地或完成分流。**stable** 模块在这些条件落地后方能晋升为 **complete**——二者并非同义词。 |
| **stable** | 每个公开方法均已通过一致性测试。代数定律由穷举或大域属性测试锁定。跨标准库集成已验证。解释器与 AOT 在每个测试上行为一致。可在生产环境中安全依赖。 |
| **partial** | 公开 API 的部分子集已通过一致性测试且稳定。其余部分在 `regression_test.vr` 中通过 `@ignore` 测试锁定阻碍覆盖的具体缺陷。未被忽略的 API 表面可安全使用；其余问题均在“一致性与已知限制”下按模块记录。 |
| **regression-only** | 模块受限于上游标准库或语言级缺陷。公开 API 测试尚不能通过——仅存在 `@ignore` 回归测试以锁定缺陷形态。在升级状态前应避免在生产中使用。 |
| **undocumented** | 本参考文档具有权威性，但该模块尚未接入 `core-tests/` 一致性测试套件。当前页面为基于源码的尽力快照，可能与运行时行为存在偏差。 |
| **unverified** | 一致性测试套件尚未针对该模块运行，因此该行不代表任何实测结果。与 **undocumented** 不同之处在于：该模块**已经**接入 `core-tests/`，但自活跃性检查开始要求记录结果以来尚未产生过测试记录。 |

`Text` 实现了：`Clone`、`Drop`、`PartialEq`、`Eq`、`Ord`、`Hash`、`Default`、
`Length`、`Debug`、`Display`、`AsRef<[Byte]>`、`Unpin`、`Add`、`Add<&Text>`、
`AddAssign<Text>`、`AddAssign<&Text>`、`From<&Text>`、`From<Char>`、
`FromStr`（以及通过 `Text` 为每个基础类型实现的 `FromStr`）、`FromIterator<Char>`、
`Extend<Char>`、`Extend<Text>`。

---

## `Text` {#text}

### 构造 {#construction}

```verum
let s: Text = "hello";                 // 静态字面量（cap = 0）
let s2 = Text.new();                   // 空文本
let s3 = Text.with_capacity(64);       // 预分配；len() == 0
let s4 = Text.try_with_capacity(1024); // 可失败的对应方法
let s5 = Text.from_utf8(bytes)?;       // Result<Text, Utf8Error>
let s5a = Text.from_bytes(bytes)?;     // from_utf8 的别名（兼容别名）
let s6 = Text.from_utf8_lossy(bytes);  // 将无效 UTF-8 替换为 U+FFFD
let s7 = Text.from_utf16(units)?;      // Result<Text, Utf16Error>
let s8 = Text.from_utf16_lossy(units); // 未配对代理项替换为 U+FFFD
let s9 = Text.from_char('A');          // 单字符 Text
let sa = Text.from_int(42);            // "42"
let sb = Text.from_float(3.14);        // "3.14"
let sc = Text.from_bool(true);         // "true"
let sd = f"x={x}, y={y + 1}";          // 格式化字面量
```

### 长度与容量 {#length-capacity}

```verum
mount core.text.text.Text;

fn byte_extents(text: &Text) -> (Int, Int) {
    (text.len(), text.capacity())
}
```

`len()` 统计已初始化的 UTF-8 字节数，包括嵌入的 NUL 字节。
`char_count()` 统计 Unicode 标量值个数。`as_bytes()` 借用已初始化的字节切片。
空闲容量和末尾 NUL 终止符均不在该视图范围内。

#### 容量追踪 {#capacity-tracking}

`capacity()` 是当前存储可容纳的字节数。定长文本值报告其字节长度。
当 `n` 为正数时，`Text.with_capacity(n)` 生成至少可容纳 `n` 字节的空文本；
非正数请求生成容量为零的空文本。

追加超过预留容量的数据时会扩展同一文本值。例如，向 `Text.with_capacity(1)`
中先后推入 `a` 与 `b` 的字节后，其值等于 `"ab"`，字节长度为 2。

`Text.try_with_capacity(n)` 通过 `AllocError` 报告分配失败。
当加上终止符会导致溢出时，它会在分配前返回
`AllocError.CapacityOverflow { requested: n }`。
`Text.with_capacity(n)` 在分配失败时会引发 panic。

拥有所有权的副本会保留已初始化的字节；空闲容量归属于特定缓冲区。
当副本需要容纳更多字节时，请对其调用 `reserve`。

原生拷贝假定 `Text` 记录及其底层缓冲区均有效且存活；它不会校验任意不安全指针。
拥有所有权的局部变量与参数使用带类型的清理逻辑，其存储所有权由执行分配的操作提供。
向拥有所有权的局部变量及记录字段赋值会释放其先前的存储；池化的字面量字节保持共享。
所有容器与异常退出路径上的完整回收目前仍未完全验证。请参阅
[复制所有权值](/zh/docs/language/references#copying-owned-values)。

### 索引（基于字节与基于字符） {#indexing-byte-and-char-based}

```verum
s.byte_at(i)         -> Maybe<Byte>            // 原始字节
s.char_at(byte_idx)  -> Maybe<Char>            // 始于 byte_idx 的字符
s.nth_char(n)        -> Maybe<Char>            // 第 n 个 Unicode 标量值
s.byte_index_of_char(n) -> Maybe<Int>          // 第 n 个字符的字节偏移
s.is_char_boundary(idx) -> Bool                // 安全的字节切分点
```

`Text` **不支持**字符索引——在 UTF-8 上 `s[i]` 语义模糊，因此刻意不予提供。

### 迭代 {#iteration}

```verum
s.chars()         -> Chars         // Iterator<Char>
s.bytes()         -> ByteIter      // Iterator<Byte>
s.char_indices()  -> CharIndices   // Iterator<(Int, Char)>
s.lines()         -> Lines         // Iterator<Text>（按 '\n' 切分）
s.matches(pat)    -> TextMatches       // Iterator<Text>       — 见下文
s.match_indices(pat) -> TextMatchIndices  // Iterator<(Int, Text)> — 见下文
s.to_chars()     -> List<Char>     // 收集到列表的快捷方法，会物化为新列表
```

该列表按源顺序包含每个 Unicode 标量值对应的元素。例如，`"Aλ🙂".to_chars()` 产生 `['A', 'λ', '🙂']`。空文本产生空列表。

:::danger{title="matches 与 match_indices 在 Tier 0 下返回空结果"}
已核实，此问题表现为返回错误结果而非崩溃：

```verum
let hay = "abcabcabc";
hay.find(&"bc")                    // Some(1)
hay.contains(&"bc")                // true
for _ in hay.matches(&"bc") { … }  // 循环体执行零次
```

手动驱动该迭代器时，第一次调用 `next()` 即返回 `Maybe.None`，
而其方法体所执行的两个步骤——先 `slice` 再 `find`——在同一程序的调用点直接编写时均能成功。
因此，统计匹配次数的调用方会得到零并继续执行。

在修复前，请在循环中使用 `find` 并手动推进至每次命中之后。
:::

`lines`、`matches` 与 `match_indices` 产出**拥有所有权**的 `Text`，而非 `&Text`——
`Lines.next` 返回 `Maybe<Text>`。每一行都是一次全新的分配，因此按行切分大文件会带来等同于整文件体积的额外开销。
接收器 `&self` 在迭代器的生命周期内保持借用状态；拥有所有权的是产出的**元素**。

四个核心迭代器类型（`Chars`、`ByteIter`、`CharIndices`、`Lines`）均实现了 `Iterator`、`IntoIterator` 与 `FusedIterator`；`TextMatches` 和 `TextMatchIndices` 实现了 `Iterator` 与 `IntoIterator`。

### 切片 {#slicing}

```verum
s.slice(start_byte, end_byte) -> Text          // 字节范围
s.substring(start_byte, end_byte) -> Text      // 字节范围（委托给 slice）
s.split_at(mid: Int) -> (Text, Text)           // 字节切分
```

`slice(start_byte, end_byte)` 会同时校验字节范围（`0 <= start <= end <= s.len()`）以及两端的 UTF-8 字符边界；如果任一索引越界或落在多字节码点内部，则会触发 panic：

```verum
fn main() {
    let s: Text = "hello";
    assert_eq(s.slice(1, 3), "el");
    assert_eq(s.slice(0, s.len()), "hello");
}
```

### 谓词 {#predicates}

```verum
s.starts_with(prefix: &Text) -> Bool
s.ends_with(suffix: &Text) -> Bool
s.contains(needle: &Text) -> Bool
s.contains_any(chars: &List<Char>) -> Bool
s.is_empty() -> Bool
s.is_ascii() -> Bool
s.is_numeric() -> Bool                 // 每个字符均满足 is_numeric
s.is_alphabetic() -> Bool              // 每个字符均满足 is_alphabetic
s.is_alphanumeric() -> Bool
s.is_whitespace() -> Bool              // 每个字符均满足 is_whitespace；"" → false
s.is_blank() -> Bool                   // 为空或仅包含空白字符
s.is_uppercase() -> Bool
s.is_lowercase() -> Bool
```

### 查找 {#searching}

```verum
s.find(needle: &Text) -> Maybe<Int>            // 首个匹配字节索引（KMP）
s.rfind(needle: &Text) -> Maybe<Int>           // 末个匹配字节索引
s.find_char(ch: Char) -> Maybe<Int>            // 字符的首个字节位置
s.index_of(needle: &Text) -> Maybe<Int>        // find 的别名
s.index_of_any(chars: &List<Char>) -> Maybe<Int>
s.count(needle: &Text) -> Int                  // 非重叠出现次数
s.count_matches(pattern: &Text) -> Int         // count 的别名
```

### 切分 {#splitting}

```verum
s.split(sep: &Text) -> List<Text>
s.splitn(n: Int, sep: &Text) -> List<Text>
s.rsplit(sep: &Text) -> List<Text>        // 各段按“从右到左”排列
s.rsplitn(n: Int, sep: &Text) -> List<Text> // 从右到左；未切分的
                                            //   剩余部分为最后一个元素
s.split_whitespace() -> List<Text>
s.split_ascii_whitespace() -> List<Text>
s.split_inclusive(sep: &Text) -> List<Text>    // 保留分隔符
s.split_once(sep: &Text) -> Maybe<(Text, Text)>
s.rsplit_once(sep: &Text) -> Maybe<(Text, Text)>
s.words() -> List<Text>                        // split_whitespace 的别名
s.lines() -> Lines
```

> **`rsplit` 顺序契约。**
> `"a,b,c".rsplit(&",")` → `["c", "b", "a"]`，且
> `"a,b,c,d".rsplitn(2, &",")` → `["d", "a,b,c"]`——遵循业界标准的
> 从右到左顺序，由 `core-tests/text/text/regression_test.vr` 中的 `regression_z_rsplit*` 控制项锁定。

### 修剪与剥离 {#trimming-stripping}

```verum
s.trim() -> Text
s.trim_start() -> Text
s.trim_end() -> Text
s.trim_matches(pattern: &Text) -> Text
s.trim_start_matches(pattern: &Text) -> Text
s.trim_end_matches(pattern: &Text) -> Text
s.trim_matches_char(ch: Char) -> Text          // 单 Char 修剪，无需分配单字符 Text
s.trim_start_matches_char(ch: Char) -> Text
s.trim_end_matches_char(ch: Char) -> Text
s.strip_prefix(prefix: &Text) -> Maybe<Text>   // 匹配时返回 Some(rest)，否则返回 None
s.strip_suffix(suffix: &Text) -> Maybe<Text>
s.remove_prefix(prefix: &Text) -> Text         // 匹配时返回 rest，否则返回 self
s.remove_suffix(suffix: &Text) -> Text
```

### 大小写转换 {#case-conversion}

```verum
s.to_uppercase() -> Text                       // 完整 Unicode
s.to_lowercase() -> Text
s.to_upper() -> Text                           // 别名
s.to_lower() -> Text
s.to_ascii_uppercase() -> Text                 // 更快；仅限 ASCII
s.to_ascii_lowercase() -> Text
s.capitalize() -> Text                         // 首字符大写
s.to_title_case() -> Text                      // 每个单词首字母大写
s.swapcase() -> Text                           // 大写↔小写互换
s.eq_ignore_case(other: &Text) -> Bool

s.make_ascii_uppercase()                       // 原地修改，&mut self
s.make_ascii_lowercase()
```

> **原地大小写转换。** `make_ascii_*` 以“重建并赋值”（`*self = self.to_ascii_*()`）实现，
> 这对每种 `Text` 表示形式（SSO 内联值、静态字面量、堆记录）均正确有效。
> 测试覆盖通过 `regression_z_make_ascii_*` 区分每种表示类别（每类表示设一个守卫用例）。

### 替换 {#replacement}

`Text.replace` 从左向右搜索，并在每次匹配后跳过该匹配区间。
例如，`"ababa".replace(&"aba", &"X")` 返回 `"Xba"`。空模式会保留原输入。
若分配器拒绝替换后文本的大小，调用将引发分配 panic。

```verum
s.replace(pattern: &Text, replacement: &Text) -> Text       // 全部匹配
s.replacen(pattern: &Text, replacement: &Text, count: Int) -> Text
s.replace_range(start: Int, end: Int, replacement: &Text)   // &mut self
s.remove_matches(pattern: &Text)                            // &mut self
```

### 原地修改（`&mut self`） {#mutation-mut-self}

| | |
|---|---|
| `s.push(ch: Char)` |  |
| `s.push_int(n: Int)` | 将带符号十进制数字追加到当前缓冲区。 |
| `s.push_byte(b: Byte)` | 假定处于有效 UTF-8 上下文中 |
| `s.push_str(other: &Text)` |  |
| `s.insert(idx: Int, ch: Char)` |  |
| `s.insert_str(idx: Int, other: &Text)` |  |
| `s.truncate(new_len: Int)` |  |
| `s.clear()` |  |
| `s.pop() -> Maybe<Char>` |  |
| `s.remove(idx: Int) -> Char` |  |
| `s.retain(predicate: fn(Char) -> Bool)` |  |
| `s.reserve(additional: Int)` |  |
| `s.shrink_to_fit()` |  |
| `s.shrink_to(min_capacity: Int)` |  |

### 填充与居中 {#padding-centering}

`pad_left`、`pad_right` 与 `pad_center` 按 Unicode 标量值计量宽度。
每个填充位容纳一个完整的 `Char`。用 `界` 将 `é7` 左侧填充至宽度 4 会生成 `界界é7`。

```verum
s.pad_left(width: Int, fill: Char) -> Text     // 右对齐，左侧填充
s.pad_right(width: Int, fill: Char) -> Text    // 左对齐，右侧填充
s.pad_start(width: Int, fill: Char) -> Text    // pad_left 的别名
s.pad_end(width: Int, fill: Char) -> Text      // pad_right 的别名
s.center(width: Int, fill: Char) -> Text
s.zfill(width: Int) -> Text                    // 数值零填充
s.expand_tabs(tab_size: Int) -> Text           // '\t' → tab_size 个空格
```

### 连接 / 拼接 / 重复 / 反转 {#concat-join-repeat-reverse}

```verum
s.concat(other: &Text) -> Text
Text.join(parts: &[Text], sep: &Text) -> Text
s.repeat(n: Int) -> Text
s.reverse() -> Text                            // 按 Unicode 标量值反转
```

### 解析与转换 {#parsing-conversion}

```verum
s.parse_int() -> Result<Int, ParseError>
s.parse_int_radix(radix: Int) -> Result<Int, ParseError>
s.parse_float() -> Result<Float, ParseError>
s.parse_bool() -> Result<Bool, ParseError>

s.try_to_int() -> Maybe<Int>
s.try_to_float() -> Maybe<Float>
s.to_int() -> Int                              // 无效时 panic
s.to_float() -> Float

s.into_bytes() -> List<Byte>                   // 消耗所有权
s.encode_utf16() -> List<Int>
```

`parse_float()` 接受带有可选小数点与指数的完整带符号十进制数。
它向最接近的 binary64 值舍入，在精确中点处选择偶数尾数（round-to-even）。
例如，`"0.75"` 可精确表示，而 `"5e-324"` 会舍入为最小的正次正规数（subnormal）。
超出溢出阈值的值会舍入为带符号无穷大。

`to_float()` 在跳过前导空白后读取一个十进制前缀。例如，
`"  +.75tail".to_float()` 返回 `0.75`。相同的输入在 `parse_float()` 中会返回 `ParseError`。

已为 `Int`、`Int8`、`Int16`、`Int32`、`Int128`、`UInt8`、`UInt16`、
`UInt32`、`UInt64`、`UInt128`、`Float`、`Float32`、`Bool`
以及 `Text` 本身实现了 `FromStr`（`Int64`/`ISize`、`USize` 和 `Float64`
通过其协议一致性别名 `Int`、`UInt64` 和 `Float` 继承了 `FromStr`）。

### 增量构建 {#building-incremental}

```verum
let mut s = Text.with_capacity(128);
s.push_str(&"hello ");
s.push('w');
s.push_str(&"orld");
s += "!";                                      // 通过 AddAssign

// 大量拼接时：请优先使用 TextBuilder（见下文）
```

### 常见陷阱 {#pitfalls}

- **字节索引 ≠ 字符索引** —— `s.find(&"…") -> Maybe<Int>` 返回字节偏移量。
  按字符偏移量切片需要使用 `byte_index_of_char` 或 `char_indices()`。
- **字面量存储是共享的** —— `truncate` 在缩短由字面量支持的文本值之前会创建拥有所有权的存储。
  它会保持 UTF-8 字符边界并拒绝负长度。`clear` 使用相同的截断操作。
- **在可变 `Text` 上插入 / 弹出字符** —— 涉及 `&mut Char` 解引用的字符插入与删除方法在某些分派路径上存在已知限制；增量构造字符串时请优先使用 `TextBuilder` 或基于切片的构造方式。

### 错误类型 {#error-types}

```verum
public type Utf8Error  is { public valid_up_to: Int }; // 实现 Display、Debug、Eq
public type Utf16Error is { index: Int };              // 实现 Display、Debug、Eq
public type ParseError is { public message: Text };    // 实现 Display、Debug、Eq
```

---

## `Char` {#char}

`Char` 是一个 Unicode 标量值（最高至 `U+10FFFF`，不含代理项）。

### ASCII 分类 {#ascii-classification}

```verum
c.is_ascii()                c.is_ascii_alphabetic()    c.is_ascii_uppercase()
c.is_ascii_lowercase()      c.is_ascii_digit()         c.is_ascii_hexdigit()
c.is_ascii_alphanumeric()   c.is_ascii_whitespace()    c.is_ascii_control()
c.is_ascii_punctuation()    c.is_ascii_graphic()
```

### Unicode 分类 {#unicode-classification}

```verum
c.is_alphabetic()      c.is_numeric()      c.is_alphanumeric()
c.is_whitespace()      c.is_control()
c.is_uppercase()       c.is_lowercase()
c.is_digit(radix)
c.is_valid_unicode()
```

### 转换 {#conversion}

```verum
c.to_ascii_uppercase()       c.to_ascii_lowercase()
c.to_uppercase()             c.to_lowercase()                   // 完整 Unicode
c.make_ascii_uppercase()                                        // &mut self，原地修改
c.make_ascii_lowercase()
c.eq_ignore_ascii_case(other: &Char) -> Bool

c.to_digit(radix: Int) -> Maybe<Int>
Char.from_digit(digit: Int, radix: Int) -> Maybe<Char>
```

### UTF-8 / UTF-16 编码 {#utf-8-utf-16-encoding}

```verum
c.len_utf8() -> Int                  // 1、2、3 或 4
c.len_utf16() -> Int                 // 1 或 2
c.encode_utf8(buf: &mut [Byte]) -> Int      // 返回写入的字节数
c.encode_utf16(buf: &mut [Int])  -> Int     // 返回写入的代码单元数
```

### Unicode 类别 {#unicode-categories}

```verum
c.general_category() -> GeneralCategory
c.escape_debug() -> Text
c.escape_unicode() -> Text
c.escape_default() -> Text
```

### `GeneralCategory` {#generalcategory}

`Char.general_category()` 返回 Unicode 17.0 定义的 30 个类别之一。
例如，`'ǅ'` 是首字母大写字母（`GeneralCategory.Lt`），而 `'Ⅻ'` 是
字母数字（`GeneralCategory.Nl`）。`Cs` 类别描述代理码位，
它们不在有效 `Char` 值的范围内。
[Unicode General_Category 数据](https://www.unicode.org/Public/17.0.0/ucd/extracted/DerivedGeneralCategory.txt)

```verum
type GeneralCategory is
    | Lu | Ll | Lt | Lm | Lo                      // 字母（Letter）
    | Mn | Mc | Me                                // 标记（Mark）
    | Nd | Nl | No                                // 数字（Number）
    | Pc | Pd | Ps | Pe | Pi | Pf | Po            // 标点（Punctuation）
    | Sm | Sc | Sk | So                           // 符号（Symbol）
    | Zs | Zl | Zp                                // 分隔符（Separator）
    | Cc | Cf | Cs | Co | Cn;                     // 其他（Other）
```

分组谓词（`public pure fn`）：`is_letter()`、`is_mark()`、`is_number()`、
`is_punctuation()`、`is_symbol()`、`is_separator()`、`is_other()`。
实现了 `Debug`。

### `CharPattern` — 字符谓词协议 {#charpattern-character-predicate-protocol}

`CharPattern` 由 `Char`（匹配自身）、`fn(Char) -> Bool`（任意谓词）、
`AnyChar`（由 `char_any_of(&[c1, c2, ...])` 构建）以及
`CharRange`（由 `char_range(start, end)` 构建）实现。

```verum
type AnyChar is { chars: &[Char] };
type CharRange is { start: Char, end: Char };

public fn char_any_of(chars: &[Char]) -> AnyChar;
public fn any_of(chars: &[Char]) -> AnyChar;        // 别名
public fn char_range(start: Char, end: Char) -> CharRange;

pattern.matches(c: Char) -> Bool

// 使用 CharPattern 测试单个字符：
let ws = char_any_of(&[' ', '\t', '\n']);
assert(ws.matches('\t'));

// Text.trim_matches 接受 &Text；单个 Char 请使用 trim_matches_char：
let clean = "---hello---".trim_matches(&"-");
let trimmed = "///path///".trim_matches_char('/');
```

---

## 格式化字符串 — `f"..."` {#format-strings-f}

```verum
let msg = f"x = {x}, y = {y + 1}";
let deb = f"{value:?}";                  // Debug 格式
let hex = f"{byte:02X}";                 // 2 位大写十六进制
let pct = f"{ratio:.2%}";                // 保留 2 位小数的百分比
let pad = f"{name:>20}";                 // 右对齐，宽度 20
let lz  = f"{n:05}";                     // 零填充，宽度 5
```

### 格式说明符语法 {#format-specifier-grammar}

```
[fill][align][sign][#][0][width][.precision][type]
```

| 字段 | 取值 |
|---|---|
| `fill` | 任意字符（默认：空格） |
| `align` | `<` 左对齐，`>` 右对齐，`^` 居中 |
| `sign` | `+` 总是显示符号，`-` 仅负数显示（默认），空格表示正数前留空格 |
| `#` | 替代形式（十六进制用 `0x`，二进制用 `0b`，等等） |
| `0` | 数值零填充 |
| `width` | 整数；或 `*` 表示从下一个参数读取 |
| `precision` | 整数；控制浮点小数位数 / 字符串截断长度 |
| `type` | `?` Debug、`x`/`X` 十六进制、`o` 八进制、`b` 二进制、`e`/`E` 科学计数法、`%` 百分比 |

### 示例 {#examples}

```verum
f"{123:+}"         // "+123"
f"{-5:+}"          // "-5"
f"{0xFF:#x}"       // "0xff"
f"{0xFF:#X}"       // "0xFF"
f"{255:08b}"       // "11111111"
f"{3.14159:.3}"    // "3.142"
f"{0.85:.1%}"      // "85.0%"
f"{42:>10}"        // "        42"
f"{name:.5}"       // 截断为 5 个字符
```

---

## 格式化 {#formatting-write}

:::note{title="字节接收器 Write 协议"}
`core.text.format` 并不单独定义 `Write` 协议 —— [`core.io.protocols.Write`](/zh/docs/stdlib/io) 是整个标准库中唯一的字节接收器协议。`core.text.format` 提供 `WriteError` / `WriteErrorKind`，从 `core.base.protocols` 重导出规范的格式化类型，并定义专用的数值格式化协议与打印辅助函数。
:::

### `WriteError` 与 `WriteErrorKind` {#writeerror-writeerrorkind}

```verum
public type WriteError      is { public kind: WriteErrorKind };
public type WriteErrorKind  is Io | BufferFull | Encoding;

implement WriteError {
    public fn io()           -> WriteError;
    public fn buffer_full()  -> WriteError;
}
```

`WriteError.io()` 与 `WriteError.buffer_full()` 是公开构造函数。
`WriteErrorKind` 与 `WriteError` 均实现了 `PartialEq`、`Eq`、`Display` 和 `Debug`。

### `TextAlignment` / `Sign` {#textalignment-sign}

```verum
public type TextAlignment is Left | Center | Right;       // 默认 Left
public type Sign is Minus | Plus | Space;                 // 默认 Minus
```

### `FormatSpec` {#formatspec}

```verum
public type FormatSpec is {
    public fill: Char,
    public align: TextAlignment,
    public sign: Sign,
    public width: Maybe<Int>,
    public precision: Maybe<Int>,
    public alternate: Bool,
    public format_type: Maybe<Char>,
};
```

| 操作 | 结果 |
|---|---|
| `FormatSpec.new()`、`FormatSpec.default()` | 左对齐、空格填充、仅负数显示负号，以及十进制整数输出。 |
| `spec.with_width(w)` | 设置最小字段宽度。 |
| `spec.with_precision(p)` | 设置精度。 |
| `spec.with_align(a)` | 选择左对齐、右对齐或居中对齐。 |
| `spec.with_fill(c)` | 选择填充字符。 |
| `spec.zero_padded()` | 选择右对齐并使用零填充。 |
| `spec.with_type(t)` | 使用 `'b'`、`'o'`、`'x'` 或 `'X'` 选择整数进制。 |
| `spec.alternate_form()` | 包含进制前缀，即使数值为零。 |

每个构建器方法均返回更新后的格式规范。例如，使用
`FormatSpec.new().with_type('x').alternate_form()` 的格式化器会为 0 输出 `0x0`，
并为 `Int.MIN` 输出 `-0x8000000000000000`。

### `Formatter` / `TextFormatter` {#formatter-textformatter}

每个 `Display` / `Debug` 实现中的接收器（`TextFormatter` 是 `Formatter` 的别名，定义于 `core.base.protocols` 并由 `core.text.format` 重导出）。`Formatter` 提供固有写入方法（`write_str`、`write_char`、`write_bytes`、`write_int`、`write_float`）、格式规范访问器（`width`、`precision`、`align`、`fill`、`alternate`）以及结构化调试构建器（`debug`、`debug_struct`、`debug_tuple`、`debug_list`、`debug_map`）。

```verum
implement Display for Point {
    fn fmt(&self, f: &mut Formatter) -> FmtResult {
        f.write_str(&f"({self.x}, {self.y})")
    }
}
```

### 专用格式化协议 {#specialized-formatting-protocols}

`core.text.format` 为替代数值表示形式定义了六个专用格式化协议：

| 协议 | 格式说明符 | 方法 | 内置实现 |
|---|---|---|---|
| `LowerHex` | `{:x}` | `fn fmt_lower_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `UpperHex` | `{:X}` | `fn fmt_upper_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Binary` | `{:b}` | `fn fmt_binary(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Octal` | `{:o}` | `fn fmt_octal(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `LowerExp` | `{:e}` | `fn fmt_lower_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |
| `UpperExp` | `{:E}` | `fn fmt_upper_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |

`core.text.format` 中的便捷格式化函数：

```verum
int_to_text(n: Int) -> Text                      // 十进制；安全处理 Int.MIN
int_to_text_radix(n: Int, radix: Int) -> Text    // 2..=36 进制，小写数字字母
format_hex(value: &Int) -> Text
format_binary(value: &Int) -> Text
format_octal(value: &Int) -> Text
format_lower_exp(value: &Float) -> Text          // 默认精度 6
format_upper_exp(value: &Float) -> Text          // 默认精度 6
```

### 调试辅助器 {#debug-helpers}

构建器会一直借用其目标直到格式化完成。使用 `field` 添加结构体或元组的字段，
使用 `entry` 添加列表或映射的条目，最后调用 `finish()` 写入表示形式。
成员顺序即为添加各值的顺序。

| 构建器 | 成员 | 输出示例 |
|---|---|---|
| `DebugStruct` | 带标签字段 | `Rect { x: 12, y: 7 }` |
| `DebugTuple` | 位置字段 | `Pair(12, 7)` |
| `DebugList` | 值 | `[start, a, bc]` |
| `DebugMap` | 键值对 | `{left: 1, right: 2}` |

例如，一个函数可以接收可变元组构建器，并通过两个坐标的 `Debug` 实现对其格式化。

```verum
mount core.base.protocols.{Formatter, FormatError};
mount core.text.format.DebugTuple;

fn pair_fields(fields: &mut DebugTuple, first: &Int, second: &Int) -> Result<(), FormatError> {
    fields.field(first).field(second).finish()
}
```

通过 `let mut fields = out.debug_tuple("Pair")` 创建构建器，然后将
`&mut fields` 与两个坐标传入 `pair_fields`。

`DebugList.entries` 接受元素实现了 `Debug` 的 `Iterator`。
映射构建器会在每个值之前先格式化其键。当某个成员返回
`FormatError` 时，构建器会保留该错误、跳过后续成员并在 `finish()` 中返回该错误，
目标仍保留其先前的文本内容。成功时，目标格式化器会将其当前生效的格式规范
应用于写入的每个组件。

### 打印函数（需要 `[IO]`） {#print-functions-require-io}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)

format_debug<T: Debug>(value: &T) -> Text             // 纯函数
format_debug_text(s: &Text) -> Text                   // 纯函数；带引号/转义的 Text
format_display<T: Display>(value: &T) -> Text         // 纯函数
dbg<T: Debug>(value: T) -> T                          // 输出到 stderr 并原样返回
```

`FmtResult` 是 `Result<(), FormatError>`——`Display.fmt` 与 `Debug.fmt_debug` 的规范返回类型。

### 模块常量与 `core.text.prelude` {#module-constants-and-core-text-prelude}

定义于 `core/text/mod.vr`：

```verum
public const SSO_CAPACITY: Int = 23;                // 内联小字符串字节容量
public const MAX_UTF8_BYTES: Int = 4;               // 每个 Char 的最大 UTF-8 字节数
public const REPLACEMENT_CHARACTER: Char = '\u{FFFD}';
```

对于大量使用格式化和标准输出/标准错误输出的文件，`mount core.text.prelude.*;` 可一次性将 `Text`、`Chars`、`print`、`println`、`eprint`、`eprintln`、`dbg`、`Formatter` 与 `FormatSpec` 引入作用域。

---

## 正则表达式 {#regex}

`Regex.new(pattern)` 将模式编译一次，返回 `Result<Regex, RegexError>`。解析错误会报告解析停止处的字节偏移量。保存该 `Regex` 值即可搜索多个文本，或对同一文本应用多种操作。

| 方法 | 结果 | 含义 |
|--------|--------|---------|
| `is_match(text)` | `Bool` | 是否存在匹配 |
| `find(text)` | `Maybe<Text>` | 首个匹配 |
| `find_all(text)` | `List<Text>` | 全部非重叠匹配 |
| `replace(text, replacement)` | `Text` | 替换首个匹配 |
| `replace_all(text, replacement)` | `Text` | 替换全部匹配 |
| `split(text)` | `List<Text>` | 匹配项之间的文本片段 |
| `captures(text)` | `Maybe<List<Text>>` | 完整匹配及随后的编号捕获组 |
| `as_str()` | `Text` | 原始模式字符串 |

### 引擎 {#engine}

全部七项匹配操作均借用同一个已编译程序。[匹配器以纯 Verum 编写](https://github.com/verum-lang/verum/blob/main/core/text/regex_engine.vr)。

匹配器支持以下语法构造：

| 特性 | 说明 |
|---------|-------|
| 字面量、`\.` `\$` `\\` `\n` `\t` `\r` | 转义字面量 |
| `[a-z]`、`[^…]` | 字符范围 + 字符类内转义 |
| `\d \w \s` / `\D \W \S` | ASCII 语义 |
| `.` | 除 `\n` 外的任意字节 |
| `*` `+` `?` `{m}` `{m,}` `{m,n}` | 贪婪匹配，可作用于任意原子（含分组） |
| `(…)` | 位置捕获组；带量词的分组取最后一次重复的捕获 |
| `a\|b`（顶层与分组内） | 最左优先分支（leftmost-first alternation） |
| `^` `$` | 锚点 |

匹配器采用回溯算法。存在歧义的重复模式可能会消耗与输入长度呈指数级关系的时间。

### 替换语法 {#replacement-syntax}

两个替换方法均将 `$0` 视为完整匹配，将 `$1`、`$2` 及后续数字视为捕获组，并将 `$$` 视为单个字面量美元符号。它们会消耗组号中连续的所有十进制数字。缺失或未参与匹配的捕获组会贡献空字符串。后跟普通文本的美元符号（如 `$x`）保持原样。

### 捕获组 {#capture-groups}

```verum
mount core.text.regex.Regex;

fn main() {
    let regex = Regex.new("(ab)+").unwrap();
    let groups = regex.captures("xabab").unwrap();
    assert_eq(groups[0], "abab");
    assert_eq(groups[1], "ab");
    assert_eq(regex.replace_all("abxab", "($1)"), "(ab)x(ab)");
}
```

未参与匹配的捕获组会贡献空字符串。

---

## 标记字面量 {#tagged-literals}

面向标记字符串字面量的编译期与运行期校验器。
已识别的标记（每个都会编译为一次 `validate_<tag>(literal_text)` 运行时检查；返回 `false` 时 panic）：

```verum
json#"{ \"x\": 1 }"                            // → JsonValue
sql#"""SELECT * FROM users WHERE id = ${id}""" // → SqlQuery
html#"""<div>${content}</div>"""               // → Html（默认转义）
url#"https://example.com/search?q=${q}"        // → Url（URL 编码）
yaml#"..."   toml#"..."   xml#"..."
rx#"..."     re#"..."     // Regex
```

### 运行时校验器 {#runtime-validators}

```verum
public fn validate_json(s: Text) -> Bool   // 必须以 { } / [ ] / " " 起止
public fn validate_sql(s: Text)  -> Bool   // 必须以 SELECT/INSERT/UPDATE/DELETE/CREATE/DROP/ALTER/WITH 开头（不区分大小写）
public fn validate_uri(s: Text)  -> Bool   // 必须包含 ://
```

这些校验器仅执行**结构形态**检查，并非完整解析器——
它们会拒绝明显格式错误的输入，但并不保证语法完全合法。
若需完整校验，请将值交由专用解析器处理（`json.parse(&t)`、`sql.parse(&t)` 等）。

未知标记可通过 `@meta_macro` 由用户自定义——请参阅
[元编程](/zh/docs/language/meta/overview)。

---

## `TextBuilder` {#textbuilder}

无需重复分配的增量文本构建器。底层由单个可增长的 `Text` 缓冲区支持；
每字节均摊时间复杂度为 O(1)。

```verum
let mut b = TextBuilder.new();
b.push(&"hello ");
b.push_char('w');
b.push(&"orld");
b.push_line(&"!");                       // 追加 '\n'

let s = b.build();                       // 克隆缓冲区（构建器可复用）
let s2 = b.into_text();                  // 消耗构建器
```

### API {#api}

```verum
TextBuilder.new()                          -> TextBuilder
TextBuilder.with_capacity(cap: Int)        -> TextBuilder
TextBuilder.default()                      -> TextBuilder

b.push(text: &Text)                        // &mut self
b.push_char(ch: Char)
b.push_byte(b: Byte)
b.push_line(text: &Text)                   // 追加 text + '\n'
b.clear()
b.len()       -> Int
b.is_empty()  -> Bool
b.build()     -> Text                      // 克隆
b.into_text() -> Text                      // 消耗所有权
b.clone()     -> TextBuilder
```

实现了 `Debug`、`Display`、`Clone`、`Default`、`Length`。

---

## 大小写折叠比较 {#case-folded-comparison}

ASCII 子集大小写折叠——与 SQLite 文档化的 `NOCASE`
排序规则语义匹配。非 ASCII 字节将原样透传；若需完整的
Unicode 大小写折叠（`CaseFolding.txt`，status = C+S+T），请引入
`cog.verum.collation-icu` 软件包。

```verum
mount core.text.case_fold.{
    fold_char_ascii, fold_byte_ascii, fold_text_ascii,
    compare_ascii_nocase, equal_ascii_nocase,
};

// 折叠
let lower: Char = fold_char_ascii('A'.into());          // 'a'
let lb: Byte    = fold_byte_ascii(0x41 as Byte);        // 0x61
let ls: Text    = fold_text_ascii(&"Hello");     // "hello"

// 比较 —— 零分配；按字节不区分大小写
let cmp: Ordering = compare_ascii_nocase(&a, &b);
let eq:  Bool     = equal_ascii_nocase(&a, &b);
```

| 函数 | 行为 |
|----------|-----------|
| `fold_char_ascii(c)` | `A..Z` → `a..z`；其余保持不变 |
| `fold_byte_ascii(b)` | 字节版本——调用方预先保证为 ASCII（`b < 0x80`） |
| `fold_text_ascii(s)` | 整串 ASCII 小写转换；非 ASCII 保持不变 |
| `compare_ascii_nocase(a, b)` | `Ordering` —— 对折叠后的字节按字典序比较 |
| `equal_ascii_nocase(a, b)` | 布尔相等性比较，支持提前退出 |

该函数族由 `core.database.sqlite.native.l2_record.collation.NOCASE` 使用，
即原生 SQLite 移植版开箱即用的默认排序规则。

---

## 数值文本表示 {#numeric-text-representations}

`core.text.numeric` 下包含五个子模块（完整参考见 [`core.text.numeric`](./decimal.md)）：

| 模块 | 类型 | 用途 |
|---|---|---|
| `decimal` | `Decimal` *(私有字段 `coefficient`、`scale`)* | 定点数（标度 0..=18，64 位有符号 `Int` 尾数）。PG `NUMERIC` 编解码器。适用于金融计算。 |
| `bigint` | `BigInt { public sign: Bool, public digits: List<Int> }` | 任意精度有符号整数（以 `10^9` 为基数的分块，小端序）。 |
| `bigdecimal` | `BigDecimal` *(私有字段 `coefficient`、`scale`)* | 采用 `BigInt` 尾数的 `Decimal` 姊妹类型。标度最高支持 1024。 |
| `rational` | `Rational` *(私有字段 `numerator`、`denominator`)* | 以规范约分形式表示的精确有理数算术（欧几里得 GCD）。 |
| `modular` | （自由函数） | `gcd`、`lcm`、`ext_gcd`、`mod_pow`、`mod_inverse`、`mod_sqrt`、`is_probable_prime`、`crt`、`crt2` |

`core.text.numeric` 跨模块的标准协议覆盖情况：

- `Decimal` 实现了 `Clone`、`Copy`、`Display`、`Debug`、`PartialEq`、`Eq` 与 `Ord`。
- `RoundingMode` 实现了 `Clone`、`Copy`、`Display`、`Debug`、`PartialEq` 与 `Eq`。
- `BigInt`、`BigDecimal` 与 `Rational` 各自实现了 `Clone`、`Display`、`Debug`、`PartialEq`、`Eq` 与 `Ord`。
- 全部五种错误类型（`DecimalError`、`BigIntError`、`BigDecimalError`、`RationalError`、`ModularError`）均实现了 `Clone`、`Display`、`Debug`、`PartialEq` 与 `Eq`。

### `Decimal` {#decimal}

```verum
mount core.text.numeric.decimal.{
    Decimal, DecimalError, RoundingMode, MAX_SCALE,
    HalfEven, HalfUp, HalfDown, Truncate,
    parse_decimal,
};

Decimal.zero()                                  // (0, 0)
Decimal.one()                                   // (1, 0)
Decimal.from_int(n)                             // (n, 0)
Decimal.from_parts(coef, scale) -> Result<Decimal, DecimalError>

d.is_zero()    d.is_negative()    d.is_positive()
d.abs()    d.neg()
d.add(other)  -> Result<Decimal, DecimalError>
d.sub(other)  -> Result<Decimal, DecimalError>
d.mul(other)  -> Result<Decimal, DecimalError>
d.div(other, precision: Int, mode: RoundingMode) -> Result<Decimal, DecimalError>

parse_decimal(text: &Text) -> Result<Decimal, DecimalError>
```

`MAX_SCALE = 18`。`RoundingMode` 为 `HalfEven | HalfUp | HalfDown | Truncate`。

`DecimalError` 为以下变体之一：
`ParseEmpty | ParseInvalidChar { byte_offset, byte } | ParseInvalidShape { reason } | ScaleOutOfRange { scale } | Overflow { op } | DivByZero`。

### `BigInt` {#bigint}

```verum
mount core.text.numeric.bigint.{
    BigInt, BigIntError, BIGINT_BASE, BIGINT_DIGITS_PER_CHUNK,
    parse_bigint,
};

BigInt.zero()                          // (sign=false, digits=[])
BigInt.one()                           // (sign=false, digits=[1])
BigInt.from_int(n)

b.is_zero()  b.is_negative()  b.is_positive()
b.is_even()  b.is_odd()
b.abs()  b.neg()
b.add(other)  b.sub(other)  b.mul(other)
b.div_rem(other) -> Result<(BigInt, BigInt), BigIntError>

parse_bigint(text: &Text) -> Result<BigInt, BigIntError>
```

常量：`BIGINT_BASE = 10^9`，`BIGINT_DIGITS_PER_CHUNK = 9`。
乘法采用教科书式 O(N×M) 算法；除法采用 Knuth Algorithm D。

### `BigDecimal` {#bigdecimal}

接口表面与 `Decimal` 相同，但采用 `BigInt` 作为尾数。`MAX_SCALE_BIG = 1024`。

### `Rational` {#rational}

精确有理数算术。始终保持规范形式（经 GCD 约分）。API 包含
`add` / `sub` / `mul` / `div` / `reciprocal` 以及 `parse_rational`。

### `modular` {#modular}

基于 `BigInt` 的数论自由函数：

```verum
gcd(a: &BigInt, b: &BigInt) -> BigInt
lcm(a: &BigInt, b: &BigInt) -> BigInt
ext_gcd(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)   // (g, x, y)，满足 a*x + b*y = g
mod_pow(base: &BigInt, exp: &BigInt, modulus: &BigInt) -> Result<BigInt, ModularError>
mod_inverse(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>
mod_sqrt(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>
is_probable_prime(n: &BigInt, witnesses: &List<BigInt>) -> Bool
crt(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>
crt2(r1: &BigInt, m1: &BigInt, r2: &BigInt, m2: &BigInt) -> Result<BigInt, ModularError>
```

---

## 实现说明 {#implementation-notes}

- **存储**：解释器可将最多 6 个 UTF-8 字节直接编码在值内部；更大的值使用
  描述符及字节存储。原生存储采用独立表示；两种布局均不构成可移植的源码级 ABI。
- **UTF-8 解码。** 失败时，`from_utf8` 返回一个 `Utf8Error`，其
  `valid_up_to()` 给出有效前缀的字节长度。
  `from_utf8_lossy` 为无效序列的每个最大子部（maximal subpart）输出一个 `U+FFFD`。
  例如，`E2 82 41` 解码为 `�A`，而 `FF FF` 解码为 `��`。
  公开方法 `push_byte` 期望调用方维护有效的 UTF-8 编码；处理任意字节输入请使用字节集合。
  [Unicode 标准，§3.9](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/)
- **`&Text` 与 `Text`**：`&Text` 是借用形式（传递开销极低）；
  `Text` 为拥有所有权的形式。诸如 `AsRef<Text>` 的协议使大多数 API 可以同时接受二者。
- **拼接成本**：`s + &t` 会分配一个新的 `Text`。对于大量拼接场景，请使用 `TextBuilder`。

## 示例——词频统计器 {#example-word-frequency-counter}

```verum
fn word_freq(text: &Text) -> Map<Text, Int> {
    let mut freq = Map.new();
    for w in text.split_whitespace() {
        let k = w.to_ascii_lowercase();
        *freq.entry(k).or_insert(0) += 1;
    }
    freq
}
```

## 一致性与已知限制 {#conformance-defects}

`core-tests/text/` 套件为每个子模块锁定了契约：

| 子模块 | 状态 | 一致性套件与当前说明 |
|---|---|---|
| `text/text` | **partial** | [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) —— AOT 用户代码中 `core.text.ParseError` 与 `core.cli.error.ParseError` 的挂载作用域名称消歧仍存在限制。 |
| `text/char` | **partial** | [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) —— 核心 Unicode 分类与编码在解释器下通过；少量边界回归仍在跟进中。 |
| `text/case_fold` | **stable** | [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) —— 仅限 ASCII 的大小写折叠（SQLite `NOCASE` 语义；非 ASCII 字节原样透传）在解释器下通过。 |
| `text/builder` | **stable** | [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) —— 增量文本构造在解释器下通过。 |
| `text/format` | **stable** | [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) —— 对 `&Primitive` 格式化辅助函数采用显式局部解引用绑定（见下文）。 |
| `text/regex` | **stable** | [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) —— 纯 Verum 正则编译、搜索、捕获、切分与替换在解释器下通过。 |
| `text/tagged_literals` | **stable** | [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) —— JSON、SQL 与 URI 标记字面量的结构校验器在解释器下通过。 |
| `text/numeric/decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) —— 算术取反及相关运算仍为部分支持。 |
| `text/numeric/bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) —— 任意精度整数算术在解释器下通过。 |
| `text/numeric/bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) —— 构造器与符号守卫通过；加法与乘法仍为部分支持。 |
| `text/numeric/rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) —— 精确约分有理数算术在解释器下通过。 |
| `text/numeric/modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) —— GCD、模幂/模逆/模平方根、素性判定与 CRT 在解释器下通过。 |

### 关键编译器与运行时限制 {#highest-leverage-open-defects}

两项编译器级限制会影响下游 `core.text` 用户：

| 领域 | 当前限制 |
|---|---|
| AOT 挂载作用域名称解析 | 在原生 AOT 构建中，用户代码里未限定的 `ParseError` 可能在 `core.text.ParseError` 与 `core.cli.error.ParseError` 之间发生冲突；同时挂载两个模块时请显式限定路径。 |
| 基础类型引用自动解引用 | 直接在 `&Primitive` 参数上调用值接收器方法（`value.to_hex()`）可能传入引用位而非解引用后的标量值；`core.text.format` 通过显式局部解引用绑定规避此问题。 |

#### 格式化契约 {#formatting-contract}

形如 `public fn f(value: &Primitive)` 且在 `value` 上调用值接收器方法的标准库自由函数，通过局部变量绑定物化该解引用：

```verum
public fn format_hex(value: &Int) -> Text {
    let v: Int = *value;   // 物化为一个新的 Int 寄存器
    v.to_hex()
}
```

直接调用 `value.to_hex()` 会传入 CBGR 引用寄存器而非解引用后的 `Int` 值，而 `(*value).to_hex()` 在解释器中会折叠回相同的分派形式。通过 `let v: Int = *value;` 物化可确保干净地传递标量值（与 `format_lower_exp` 和 `format_upper_exp` 通过 `float_to_exp(*value, 6, false)` 采用的模式相同）。

#### 基础类型方法分派契约 {#architectural-rule-pinned-by-the-b-close}

共享底层 NaN 装箱运行时种类的基础类型（`Char → Int`、`Byte → Int`、`Float32 → Float`）在动态方法分派中按接收器的运行时种类索引，因此对于在常规用户方法调用点（如 `ch.encode_utf8(...)`）不会触发 `@intrinsic("...")` 降级的 `&mut` 参数方法，需要显式的方法分派处理器。

## 另请参阅 {#see-also}

- [`base`](/zh/docs/stdlib/base) —— `Display`、`Debug`、`FromStr`、`ToString` 协议。
- [`io`](/zh/docs/stdlib/io) —— 用于流式文本 I/O 的 `Read` / `Write`。
- [`collections`](/zh/docs/stdlib/collections) —— `Map<Text, V>`、`Set<Text>`。
- [语言 → 精化类型](/zh/docs/language/refinement-types) —— 例如 `Email is Text { self.matches(rx#"^[^@]+@[^@]+$") }`。
