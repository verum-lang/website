---
sidebar_position: 3
title: "文本（text）"
description: "Text、Char、格式化字符串、正则表达式、带标签字面量、大小写折叠、TextBuilder 与数值文本表示。"
status: partial
status_detail: "文本与字符 API 在解释器与原生后端中均具有部分覆盖。已覆盖的模块控制项包括核心文本、字符、大小写折叠、构建器、格式化、正则表达式、带标签字面量、字节、写时复制（copy-on-write）及存储。数值格式化与进程共享的回归测试用例仍存在限制。越界切片调用会静默截断，而非强制执行声明的边界契约；请参阅“切片”一节。"
status_defects:
  - area: "文本（text）"
    summary: "仍保留两个锁定缺陷，且两者仅在多个测试共享同一进程时出现：通过返回 Less 的比较器进行排序，以及构建格式化字符串的折叠（fold）操作。两者在独立程序中均不会复现。"
  - area: "字符（char）"
    summary: "保留了两个探测项，分别针对不区分大小写的 ASCII 比较与一项通用类别（general-category）分类。"
  - area: "数值（numeric）"
    summary: "`decimal` 是模块树中最薄弱的模块——整数接收者上的取反操作无法正常派发，其下游失败均由此引发。`bigint` 已完整实现。"
locale: "zh"
canonicalId: "stdlib/text"
canonicalSha256: "1403ba6c408636d6"
slug: "/zh/docs/stdlib/text"
---

# `core.text` — UTF-8 文本、Char、格式化与正则表达式 {#core-text-utf-8-text-char-formatting-regex}

> **状态说明。** 请参阅[标准库状态徽章系统](/zh/docs/stdlib/overview#stdlib-status-badge-system)。
>
> `Text` 接收者是标准库中仅次于 `Int` 最常用的类型，因此 `Text` 中的任何缺陷都会广泛传播。位于 `core-tests/text/` 的一致性测试套件使用 `@test` 锁定了每一项公开 API 行为，使用 `@property`/穷举扫描锁定了每一条代数定律，使用 `@test` 锁定了每一项跨标准库集成，并使用带 `@ignore` 的回归测试锁定了每一个活跃缺陷。当某个缺陷修复后，移除 `@ignore` 即可立即使测试通过。

`Text` 是 Verum 的字符串类型：采用 UTF-8 编码，可通过 `&mut` 就地修改，并对短值提供小字符串存储（small-string storage）。其源码字段为 `{ptr: &unsafe Byte, len: Int, cap: Int}`。运行时还会追踪存储所有权；仅凭容量本身并不足以标识分配器或允许释放缓冲区。这些字段并不构成可移植的外部 ABI。

| 文件 | 包含内容 | 状态 |
|---|---|---|
| [`text.vr`](#text) | `Text` + 100 余个方法的 API 表面 | **partial** — [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) |
| [`char.vr`](#char) | `Char` + 分类、转换、`CharPattern`、`GeneralCategory` | **partial** — [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) |
| [`format.vr`](#formatting-write) | `Formatter`、`FormatSpec`、`Alignment`、`Sign`、`DebugStruct`/`Tuple`/`List`/`Map`、`Write`、`print`/`println`/`eprint`/`eprintln`、`dbg`、`format_display`、`format_debug` | **stable** — [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) |
| [`regex.vr`](#regex) | `Regex`、`RegexError` — 基于纯 Verum 引擎（`regex_engine.vr`）的 7 项操作，与执行层级无关 | **stable** — [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) |
| [`tagged_literals.vr`](#tagged-literals) | `validate_json` / `validate_sql` / `validate_uri` 运行时校验器 | **stable** — [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) |
| [`case_fold.vr`](#case-folded-comparison) | `fold_char_ascii` / `fold_byte_ascii` / `fold_text_ascii` / `compare_ascii_nocase` / `equal_ascii_nocase`（SQLite NOCASE） | **stable** — [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) |
| [`builder.vr`](#textbuilder) | `TextBuilder` — 增量字符串构建 | **stable** — [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) |
| [`numeric/`](#numeric-text-representations) | `Decimal`、`BigInt`、`BigDecimal`、`Rational`、`Modular` | **unverified** — [core-tests/text/numeric](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric) |

状态词汇表——与 `core-tests/` 所使用的一致。请注意，上表各行并未链接到一致性测试目录，因此与其他标准库页面不同，此处内容无法对照测试套件自身的记录进行核验：

| 状态 | 含义 |
|---|---|
| **complete** | 满足 **stable** 的全部要求，并达到一致性清单对其最高评级设定的覆盖标准：通过属性测试锁定代数定律、验证跨标准库集成，且该模块的审计发现已落地或已规划处理路径。**stable** 模块在这些条件落地后才会晋升为 **complete**——二者并非同义词。 |
| **stable** | 每个公开方法均经过一致性测试。代数定律通过穷举或大域属性测试锁定。跨标准库集成已验证。解释器与 AOT 在每个测试上结果一致。可在生产环境中安全依赖。 |
| **partial** | 公开 API 的一部分子集经过一致性测试且稳定。其余部分在 `regression_test.vr` 中通过带 `@ignore` 的测试锁定阻碍覆盖的具体缺陷。未被忽略的 API 表面是安全的；其余部分按模块记录在“开放缺陷”中。 |
| **regression-only** | 模块受上游标准库或语言级缺陷阻塞。公开 API 测试尚未通过——目前仅存在带 `@ignore` 的回归测试用于锁定缺陷形态。在升级前请避免在生产环境中使用。 |
| **undocumented** | 本文档具有权威性，但该模块尚未接入 `core-tests/` 一致性测试套件。当前页面是对源码的尽力快照，可能与运行时行为存在偏差。 |
| **unverified** | 一致性测试套件尚未针对该模块运行，因此其行内没有任何实测依据。与 **undocumented** 不同：该模块**已**接入 `core-tests/`，但自要求记录实测结果的活跃性检查以来尚未记录到任何结果。 |

`Text` 实现了：`Clone`、`Drop`、`Eq`、`Ord`、`Hash`、`Default`、
`Length`、`Debug`、`Display`、`AsRef<[Byte]>`、`Add`、`Add<&Text>`、
`AddAssign<Text>`、`AddAssign<&Text>`、`From<&str>`、`From<Char>`、
`FromStr`（以及通过 `Text` 为每种基本类型实现的 `FromStr`）、`FromIterator<Char>`、
`Extend<Char>`、`Extend<Text>`。

---

## `Text` {#text}

### 构造 {#construction}

```verum
let s: Text = "hello";                 // 静态字面量 (cap = 0)
let s2 = Text.new();                   // 空文本
let s3 = Text.with_capacity(64);       // 预分配；len() == 0
let s4 = Text.try_with_capacity(1024); // 可失败的对应版本
let s5 = Text.from_utf8(bytes)?;       // Result<Text, Utf8Error>
let s5a = Text.from_bytes(bytes)?;     // from_utf8 的别名（兼容别名）
let s6 = Text.from_utf8_lossy(bytes);  // 将非法 UTF-8 替换为 U+FFFD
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

`len()` 统计已初始化的 UTF-8 字节数，包括内嵌的 NUL 字节。
`char_count()` 统计 Unicode 标量值个数。`as_bytes()` 借用已初始化的字节。剩余容量和末尾的 NUL 终止符不在此视图之内。

#### 容量追踪 {#capacity-tracking}

`capacity()` 是当前存储能够容纳的字节数。固定文本值会报告其字节长度。当 `n` 为正数时，`Text.with_capacity(n)` 会生成至少可容纳 `n` 个字节的空文本。非正数请求会生成容量为零的空文本。

追加超过预留容量的内容时，会扩容同一个文本值。例如，向 `Text.with_capacity(1)` 中压入 `a` 和 `b` 的字节后，该值等于 `"ab"`，字节长度为 2。

`Text.try_with_capacity(n)` 通过 `AllocError` 报告分配失败。若加上终止符会发生溢出，它会在分配前返回 `AllocError.CapacityOverflow { requested: n }`。`Text.with_capacity(n)` 在分配失败时会直接 panic。

拥有所有权的副本会保留已初始化的字节。剩余容量属于特定缓冲区。当副本需要容纳更多字节时，请对其调用 `reserve`。

原生复制假定存在一个存活且有效的 `Text` 记录及其底层缓冲区；它不会校验任意的 `unsafe` 指针。拥有所有权的局部变量和参数使用带类型的清理机制，其存储所有权由执行分配的操作提供。对拥有所有权的局部变量和记录字段赋值时会释放其先前的存储；字面量池中的字节仍保持共享。跨所有容器及异常退出路径的完整回收机制目前尚未验证。请参阅[复制拥有所有权的值](../language/references.md#copying-owned-values)。

### 索引（基于字节与字符） {#indexing-byte-and-char-based}

```verum
s.byte_at(i)         -> Maybe<Byte>            // 原始字节
s.char_at(byte_idx)  -> Maybe<Char>            // 从 byte_idx 开始的字符
s.nth_char(n)        -> Maybe<Char>            // 第 n 个 Unicode 标量值
s.byte_index_of_char(n) -> Maybe<Int>          // 第 n 个字符的字节偏移量
s.is_char_boundary(idx) -> Bool                // 安全的字节切分点
```

`Text` **不支持**字符索引——在 UTF-8 上 `s[i]` 会产生歧义，因此刻意不予提供。

### 迭代 {#iteration}

```verum
s.chars()         -> Chars         // Iterator<Char>
s.bytes()         -> ByteIter      // Iterator<Byte>
s.char_indices()  -> CharIndices   // Iterator<(Int, Char)>
s.lines()         -> Lines         // Iterator<Text>（按 '\n' 分割）
s.matches(pat)    -> TextMatches       // Iterator<Text>       — 见下文
s.match_indices(pat) -> TextMatchIndices  // Iterator<(Int, Text)> — 见下文
s.to_chars()     -> List<Char>     // 收集为列表的快捷方式，已物化
```

该列表按源顺序包含每个 Unicode 标量值对应的一个元素。例如，`"Aλ🙂".to_chars()` 生成 `['A', 'λ', '🙂']`。空文本生成空列表。

:::danger{title="`matches` 与 `match_indices` 在 Tier 0 下返回空结果"}
已核实，该问题是返回错误结果而非崩溃：

```verum
let hay = "abcabcabc";
hay.find(&"bc")                    // Some(1)
hay.contains(&"bc")                // true
for _ in hay.matches(&"bc") { … }  // 执行零次
```

手动驱动该迭代器时，第一次 `next()` 就已经返回 `Maybe.None`，而其方法体执行的两步操作——先 `slice` 再 `find`——在同一程序中直接写在调用点时均能成功。因此统计匹配次数的调用方会得到零并继续执行。

在问题修复前，请改用循环调用 `find` 并在每次命中后向前推进。
:::

`lines`、`matches` 和 `match_indices` 产出的都是**拥有所有权**的 `Text`，而非 `&Text`——`Lines.next` 返回 `Maybe<Text>`。每一行都是一次全新的分配，因此将大文件按行分割会重新分配相当于整个文件大小的内存。接收者为 `&self` 并在迭代器的生命周期内保持借用；拥有所有权的是**产出元素**。

这四种迭代器类型均实现了 `Iterator`、`IntoIterator` 和 `FusedIterator`。

### 切片 {#slicing}

```verum
s.slice(start_byte, end_byte) -> Text          // 字节范围
s.substring(start_char, end_char) -> Text      // 字符范围
s.split_at(mid: Int) -> (Text, Text)           // 按字节分割
```

:::warning

**已知限制：** 在解释执行时，`slice` 并未强制执行其自身的边界契约。其声明的方法体中包含断言——`assert(end >= start && end <= len, "slice end out of bounds")`——但解释器会静默地进行边界截断（clamp）：

```verum
fn main() {
    let s: Text = "hello";
    print(f"1..3  -> {s.slice(1, 3)}");
    print(f"1..99 -> {s.slice(1, 99)}");
    print(f"9..99 -> {s.slice(9, 99)}");
    print(f"3..1  -> {s.slice(3, 1)}");
}
```

```text
1..3  -> el
1..99 -> ello
9..99 ->
3..1  ->
```

后三项均已越界，但没有任何一项报错。请自行对照 `s.len()` 检查索引，而不要依赖断言来捕获错误——预期出现的失败模式是切片静默返回少于请求的内容，而不是触发 panic。

:::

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
s.find(needle: &Text) -> Maybe<Int>            // 首个字节索引 (KMP)
s.rfind(needle: &Text) -> Maybe<Int>           // 最后一个字节索引
s.find_char(ch: Char) -> Maybe<Int>            // 字符的首个字节索引
s.index_of(needle: &Text) -> Maybe<Int>        // find 的别名
s.index_of_any(chars: &List<Char>) -> Maybe<Int>
s.count(needle: &Text) -> Int                  // 非重叠匹配计数
s.count_matches(pattern: &Text) -> Int         // count 的别名
```

### 分割 {#splitting}

```verum
s.split(sep: &Text) -> List<Text>
s.splitn(n: Int, sep: &Text) -> List<Text>
s.rsplit(sep: &Text) -> List<Text>        // 片段按从右到左顺序排列
s.rsplitn(n: Int, sep: &Text) -> List<Text> // 从右到左；未分割的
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
> `"a,b,c".rsplit(",")` → `["c", "b", "a"]`，且
> `"a,b,c,d".rsplitn(2, ",")` → `["d", "a,b,c"]`——遵循业界标准的从右到左顺序。由 `core-tests/text/text/regression_test.vr::regression_z_rsplit*` 锁定。

### 修剪与剥离 {#trimming-stripping}

```verum
s.trim() -> Text
s.trim_start() -> Text
s.trim_end() -> Text
s.trim_matches(pattern: &Text) -> Text
s.trim_start_matches(pattern: &Text) -> Text
s.trim_end_matches(pattern: &Text) -> Text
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

s.make_ascii_uppercase()                       // 就地修改，&mut self
s.make_ascii_lowercase()
```

> **就地大小写转换。** `make_ascii_*` 通过重建并赋值（`*self = self.to_ascii_*()`）实现，这对所有 `Text` 存储形态（SSO 内联值、静态字面量、堆记录）均正确。测试覆盖通过 `regression_z_make_ascii_*` 区分每种表示形态（每种表示类别对应一个守卫测试）。

### 替换 {#replacement}

`Text.replace` 从左向右搜索并跳过每次匹配的部分。例如，`"ababa".replace(&"aba", &"X")` 返回 `"Xba"`。空模式会原样保留输入。如果分配器拒绝替换后文本的大小，该调用将引发分配 panic。

```verum
s.replace(pattern: &Text, replacement: &Text) -> Text       // 所有匹配项
s.replacen(pattern: &Text, replacement: &Text, count: Int) -> Text
s.replace_range(start: Int, end: Int, replacement: &Text)   // &mut self
s.remove_matches(pattern: &Text)                            // &mut self
```

### 变更操作（`&mut self`） {#mutation-mut-self}

| | |
|---|---|
| `s.push(ch: Char)` |  |
| `s.push_int(n: Int)` | 将带符号十进制数字追加到当前缓冲区。 |
| `s.push_byte(b: Byte)` | 假定处于有效的 UTF-8 上下文中 |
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

`pad_left`、`pad_right` 和 `pad_center` 按 Unicode 标量值计算宽度。每个填充位置占用一个完整的 `Char`。用 `界` 将 `é7` 向左填充至宽度 4 会生成 `界界é7`。

```verum
s.pad_left(width: Int, fill: Char) -> Text     // 右对齐，左侧填充
s.pad_right(width: Int, fill: Char) -> Text    // 左对齐，右侧填充
s.pad_start(width: Int, fill: Char) -> Text    // pad_left 的别名
s.pad_end(width: Int, fill: Char) -> Text      // pad_right 的别名
s.center(width: Int, fill: Char) -> Text
s.zfill(width: Int) -> Text                    // 数值零填充
s.expand_tabs(tab_size: Int) -> Text           // '\t' → tab_size 个空格
```

### 拼接 / 连接 / 重复 / 反转 {#concat-join-repeat-reverse}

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
s.to_int() -> Int                              // 无效时触发 panic
s.to_float() -> Float

s.into_bytes() -> List<Byte>                   // 消耗所有权
s.encode_utf16() -> List<Int>
```

`parse_float()` 接受完整的带符号十进制数，可带有可选的小数点和指数。它会舍入到最接近的 binary64 值，在精确中点处选择偶数尾数。例如，`"0.75"` 可精确表示，而 `"5e-324"` 会舍入到最小的正次正规数（subnormal）。超过溢出阈值的值会舍入到带符号无穷大。

`to_float()` 在跳过前导空白后读取一个十进制前缀。例如，`"  +.75tail".to_float()` 返回 `0.75`。相同的输入在 `parse_float()` 中会返回 `ParseError`。

所有基本类型均实现了 `FromStr`：`Int`、`Int8`、`Int16`、
`Int32`、`Int64`、`Int128`、`UInt8`、`UInt16`、`UInt32`、`UInt64`、
`UInt128`、`ISize`、`USize`、`Float`、`Float32`、`Float64`、`Bool`、
以及 `Text` 本身。

### 构建（增量式） {#building-incremental}

```verum
let mut s = Text.with_capacity(128);
s.push_str(&"hello ");
s.push('w');
s.push_str(&"orld");
s += "!";                                      // 通过 AddAssign

// 大量拼接场景：建议优先使用 TextBuilder（见下文）
```

### 常见陷阱 {#pitfalls}

- **字节索引 ≠ 字符索引** — `s.find("…") -> Maybe<Int>` 返回字节偏移量。按字符偏移量切片需要使用 `byte_index_of_char` 或 `char_indices()`。
- **字面量存储是共享的** — `truncate` 在缩短由字面量支持的文本值之前会创建拥有所有权的存储。它会保留 UTF-8 字符边界并拒绝负长度。`clear` 使用相同的截断操作。
- **在可变 `Text` 上插入/弹出时会触发 `&mut Char` 解引用** — 有关该活跃缺陷类别，请参阅 `core-tests/text/char/audit.md §A`。

### 错误类型 {#error-types}

```verum
public type Utf8Error  is { valid_up_to: Int };       // 实现了 Display, Debug, Eq
public type Utf16Error is { index: Int };             // 实现了 Display, Debug, Eq
public type ParseError is { message: Text };          // 实现了 Display, Debug, Eq
```

---

## `Char` {#char}

`Char` 是一个 Unicode 标量值（最高至 `U+10FFFF`，不包含代理项）。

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
c.make_ascii_uppercase()                                        // &mut self，就地修改
c.make_ascii_lowercase()
c.eq_ignore_ascii_case(other: &Char) -> Bool

c.to_digit(radix: Int) -> Maybe<Int>
Char.from_digit(digit: Int, radix: Int) -> Maybe<Char>
```

### UTF-8 / UTF-16 编码 {#utf-8-utf-16-encoding}

```verum
c.len_utf8() -> Int                  // 1, 2, 3, 或 4
c.len_utf16() -> Int                 // 1 或 2
c.encode_utf8(buf: &mut [Byte]) -> Int      // 返回写入的字节数
c.encode_utf16(buf: &mut [Int])  -> Int     // 返回写入的码元数
```

### Unicode 类别 {#unicode-categories}

```verum
c.general_category() -> GeneralCategory
c.escape_debug() -> Text
c.escape_unicode() -> Text
c.escape_default() -> Text
```

### `GeneralCategory` {#generalcategory}

`Char.general_category()` 返回 Unicode 17.0 定义的 30 个类别之一。例如，`'ǅ'` 是首字母大写字母（`GeneralCategory.Lt`），而 `'Ⅻ'` 是字母数字（`GeneralCategory.Nl`）。`Cs` 类别描述代理码点，该范围位于有效 `Char` 值之外。
[Unicode General_Category 数据](https://www.unicode.org/Public/17.0.0/ucd/extracted/DerivedGeneralCategory.txt)

```verum
type GeneralCategory is
    | Lu | Ll | Lt | Lm | Lo                      // 字母 (Letter)
    | Mn | Mc | Me                                // 标记 (Mark)
    | Nd | Nl | No                                // 数字 (Number)
    | Pc | Pd | Ps | Pe | Pi | Pf | Po            // 标点 (Punctuation)
    | Sm | Sc | Sk | So                           // 符号 (Symbol)
    | Zs | Zl | Zp                                // 分隔符 (Separator)
    | Cc | Cf | Cs | Co | Cn;                     // 其他 (Other)
```

分组谓词：`is_letter()`、`is_mark()`、`is_number()`、
`is_punctuation()`、`is_symbol()`、`is_separator()`、`is_other()`。
实现了 `Debug`。

### `CharPattern` — 谓词特征 {#charpattern-predicate-trait}

`CharPattern` 由 `Char`（匹配自身）、`fn(Char) -> Bool`（任意谓词）、`AnyChar`（由 `char_any_of(&[c1, c2, ...])` 构建）以及 `CharRange`（由 `char_range(start, end)` 构建）实现。

```verum
type AnyChar is { chars: &[Char] };
type CharRange is { start: Char, end: Char };

public fn char_any_of(chars: &[Char]) -> AnyChar;
public fn any_of(chars: &[Char]) -> AnyChar;        // 别名
public fn char_range(start: Char, end: Char) -> CharRange;

pattern.matches(c: Char) -> Bool

// 供 Text.trim_matches、Text.split 等使用
s.trim_matches(char_any_of(&[' ', '\t', '\n']))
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
| `align` | `<` 左对齐、`>` 右对齐、`^` 居中 |
| `sign` | `+` 始终显示符号、`-` 仅负数显示（默认）、空格表示正数前导空格 |
| `#` | 替代形式（十六进制为 `0x`，二进制为 `0b` 等） |
| `0` | 数值零填充 |
| `width` | 整数；或 `*` 表示从下一个参数读取 |
| `precision` | 整数；控制浮点数小数位数或字符串截断长度 |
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
f"{name:.5}"       // 截断至 5 个字符
```

---

## 格式化与 `Write` {#formatting-write}

### `Write` 协议 {#write-protocol}

格式化输出的目标写入接口。

```verum
public type Write is protocol {
    fn write(&mut self, bytes: &[Byte]) -> IoResult<Int>;
    fn write_str(&mut self, s: &Text)   -> IoResult<()>;       // 默认实现
    fn write_char(&mut self, c: Char)   -> IoResult<()>;       // 默认实现
    fn flush(&mut self)                 -> IoResult<()>;
};
```

### `WriteError` 与 `WriteErrorKind` {#writeerror-writeerrorkind}

```verum
public type WriteError      is { kind: WriteErrorKind };
public type WriteErrorKind  is Io | BufferFull | Encoding;

WriteError.io()           -> WriteError
WriteError.buffer_full()  -> WriteError
```

`WriteErrorKind` 实现了 `Eq`、`Display`、`Debug`。`WriteError` 实现了 `Eq`、`Display`、`Debug`。

### `TextAlignment` / `Sign` {#textalignment-sign}

```verum
public type TextAlignment is Left | Center | Right;       // 默认 Left
public type Sign is Minus | Plus | Space;                 // 默认 Minus
```

### `FormatSpec` {#formatspec}

```verum
public type FormatSpec is {
    fill: Char,
    align: TextAlignment,
    sign: Sign,
    width: Maybe<Int>,
    precision: Maybe<Int>,
    alternate: Bool,
    format_type: Maybe<Char>,
};
```

| 操作 | 结果 |
|---|---|
| `FormatSpec.new()`、`FormatSpec.default()` | 左对齐、空格填充、负数显示负号以及十进制整数输出。 |
| `spec.with_width(w)` | 设置最小字段宽度。 |
| `spec.with_precision(p)` | 设置精度。 |
| `spec.with_align(a)` | 选择左对齐、右对齐或居中对齐。 |
| `spec.with_fill(c)` | 选择填充字符。 |
| `spec.zero_padded()` | 选择右对齐并使用零填充。 |
| `spec.with_type(t)` | 通过 `'b'`、`'o'`、`'x'` 或 `'X'` 选择整数进制。 |
| `spec.alternate_form()` | 包含进制前缀，即使数值为零也保留。 |

每个构建器方法都会返回更新后的格式规范。例如，使用 `FormatSpec.new().with_type('x').alternate_form()` 的格式化器会将零输出为 `0x0`，并将 `Int.MIN` 输出为 `-0x8000000000000000`。

### `Formatter` / `TextFormatter` {#formatter-textformatter}

每个 `Display` / `Debug` 实现中的接收者类型。实现了 `Write`。

```verum
implement Display for Point {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&f"({self.x}, {self.y})")
    }
}

```

### 调试辅助构建器 {#debug-helpers}

构建器在格式化完成前会借用其输出目标。使用 `field` 添加结构体或元组字段，使用 `entry` 添加列表或映射条目，并调用 `finish()` 写入最终表示。成员顺序即为添加值的顺序。

| 构建器 | 成员 | 示例输出 |
|---|---|---|
| `DebugStruct` | 带标签字段 | `Rect { x: 12, y: 7 }` |
| `DebugTuple` | 位置字段 | `Pair(12, 7)` |
| `DebugList` | 值列表 | `[start, a, bc]` |
| `DebugMap` | 键值对 | `{left: 1, right: 2}` |

例如，一个函数可以接收可变元组构建器，并通过各自的 `Debug` 实现格式化两个坐标。

```verum
mount core.base.protocols.{Formatter, FormatError};
mount core.text.format.DebugTuple;

fn pair_fields(fields: &mut DebugTuple, first: &Int, second: &Int) -> Result<(), FormatError> {
    fields.field(first).field(second).finish()
}
```

通过 `let mut fields = out.debug_tuple("Pair")` 创建构建器，然后将 `&mut fields` 和两个坐标传给 `pair_fields`。

`DebugList.entries` 接受元素实现了 `Debug` 的 `Iterator`。映射构建器会先格式化每个键再格式化其值。当某个成员返回 `FormatError` 时，构建器会保留该错误、跳过后续成员，并在 `finish()` 中返回该错误。输出目标会保留其先前的文本内容。若成功，目标格式化器会将其当前生效的格式规范应用于写入的每个组件。

### 打印函数（需要 `[IO]`） {#print-functions-require-io}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)

format_debug<T: Debug>(value: &T) -> Text             // 纯函数
format_display<T: Display>(value: &T) -> Text         // 纯函数
dbg<T: Debug>(value: T) -> T                          // 打印到 stderr 并原样透传
```

`FormatResult` 即 `Result<(), FormatError>`——它是 `Display.fmt` 和 `Debug.fmt_debug` 的规范返回类型。

---

## 正则表达式 {#regex}

`Regex.new(pattern)` 会一次性编译模式。它返回 `Result<Regex, RegexError>`。解析错误会报告解析停止处的字节偏移量。保留 `Regex` 值可用于搜索多个文本或对同一文本执行多项操作。

| 方法 | 结果 | 含义 |
|--------|--------|---------|
| `is_match(text)` | `Bool` | 是否存在匹配 |
| `find(text)` | `Maybe<Text>` | 首个匹配项 |
| `find_all(text)` | `List<Text>` | 所有不重叠的匹配项 |
| `replace(text, replacement)` | `Text` | 替换首个匹配项 |
| `replace_all(text, replacement)` | `Text` | 替换每一个匹配项 |
| `split(text)` | `List<Text>` | 匹配项之间的文本片段 |
| `captures(text)` | `Maybe<List<Text>>` | 完整匹配项后接编号捕获组 |
| `as_str()` | `Text` | 原始模式字符串 |

### 引擎 {#engine}

全部七种匹配操作共享同一份编译后的程序。[匹配器由 Verum 编写](https://github.com/verum-lang/verum/blob/main/core/text/regex_engine.vr)。

该匹配器支持以下语法构造：

| 特性 | 说明 |
|---------|-------|
| 字面量、`\.` `\$` `\\` `\n` `\t` `\r` | 转义字面量 |
| `[a-z]`、`[^…]` | 字符范围与字符类内转义 |
| `\d \w \s` / `\D \W \S` | ASCII 语义（v1） |
| `.` | 除 `\n` 外的任意字节 |
| `*` `+` `?` `{m}` `{m,}` `{m,n}` | 贪婪匹配，可作用于任意原子（含分组） |
| `(…)` | 位置捕获；分组量词使用最后一次重复的捕获 |
| `a\|b`（顶层与分组内） | 最左优先分支选择 |
| `^` `$` | 锚点 |

该匹配器使用回溯算法。存在歧义的重复量词可能会消耗与输入长度呈指数级关系的时间。

### 替换语法 {#replacement-syntax}

两个替换方法都将 `$0` 解析为完整匹配，将 `$1`、`$2` 及后续数字解析为捕获组，将 `$$` 解析为单个字面量美元符号。它们会读取组号中的所有连续十进制数字。缺失或未参与匹配的捕获组会贡献空字符串。美元符号后接普通文本（如 `$x`）时保持字面量不变。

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

## 带标签字面量 {#tagged-literals}

面向带标签字符串字面量的编译期与运行时校验器。可识别的标签（每个都会编译为 `validate_<tag>(literal_text)` 运行时检查；返回 `false` 时触发 panic）：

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
public fn validate_json(s: Text) -> Bool   // 必须以 { } / [ ] / " " 开头
public fn validate_sql(s: Text)  -> Bool   // 必须以 SELECT/INSERT/UPDATE/DELETE/CREATE/DROP/ALTER/WITH 开头（不区分大小写）；
public fn validate_uri(s: Text)  -> Bool   // 必须包含 ://；
```

这些校验器属于**结构形态**检查，而非完整解析器——它们会拒绝明显格式错误的输入，但并不保证语法完全有效。如需完整校验，请将值传入专用解析器（`json.parse(&t)`、`sql.parse(&t)` 等）。

未知标签可通过 `@meta_macro` 自定义——请参阅[元编程](/zh/docs/language/meta/overview)。

---

## `TextBuilder` {#textbuilder}

无需反复分配的增量文本构建器。底层由单个可增长的 `Text` 缓冲区支持；每字节均摊复杂度为 O(1)。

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

ASCII 子集的大小写折叠——与 SQLite 文档化的 `NOCASE` 排序规则语义一致。非 ASCII 字节将原样透传；如需完整 Unicode 大小写折叠（`CaseFolding.txt`，状态 = C+S+T），请引入 `cog.verum.collation-icu` 包。

```verum
mount core.text.case_fold.{
    fold_char_ascii, fold_byte_ascii, fold_text_ascii,
    compare_ascii_nocase, equal_ascii_nocase,
};

// 折叠转换
let lower: Char = fold_char_ascii('A'.into());          // 'a'
let lb: Byte    = fold_byte_ascii(0x41 as Byte);        // 0x61
let ls: Text    = fold_text_ascii(&"Hello".into());     // "hello"

// 比较 — 不分配内存；按字节不区分大小写
let cmp: Ordering = compare_ascii_nocase(&a, &b);
let eq:  Bool     = equal_ascii_nocase(&a, &b);
```

| 函数 | 行为 |
|----------|-----------|
| `fold_char_ascii(c)` | `A..Z` → `a..z`；其余保持不变 |
| `fold_byte_ascii(b)` | 字节版本 — 调用方需预先确保为 ASCII（`b < 0x80`） |
| `fold_text_ascii(s)` | 整串 ASCII 转小写；非 ASCII 保持原样 |
| `compare_ascii_nocase(a, b)` | `Ordering` — 基于折叠后字节的字典序比较 |
| `equal_ascii_nocase(a, b)` | 布尔相等性判断，支持短路退出 |

被 `core.database.sqlite.native.l2_record.collation.NOCASE` 使用，这是原生 SQLite 移植版开箱即用的排序规则。

---

## 数值文本表示 {#numeric-text-representations}

`core.text.numeric` 下包含五个子模块：

| 模块 | 类型 | 用途 |
|---|---|---|
| `decimal` | `Decimal { coefficient: Int, scale: Int }` | 定点数（标度 0..=18，i64 系数）。PG `NUMERIC` 编解码器。金融负载。 |
| `bigint` | `BigInt { sign: Bool, digits: List<Int> }` | 任意精度带符号整数（以 `10^9` 为基数的分块，小端序）。 |
| `bigdecimal` | `BigDecimal { coefficient: BigInt, scale: Int }` | 以 BigInt 为系数的 Decimal 姊妹类型。标度最高支持 1024。 |
| `rational` | `Rational { num: BigInt, den: BigInt }` | 规范最简形式（欧几里得 GCD）的精确有理数算术。 |
| `modular` | （自由函数） | gcd、lcm、ext_gcd、mod_pow、mod_inverse、mod_sqrt、is_probable_prime、crt、crt2 |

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

`DecimalError` 为以下之一：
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
乘法采用小学竖式算法，复杂度为 O(N×M)；除法采用 Knuth Algorithm D。

### `BigDecimal` {#bigdecimal}

接口表面与 `Decimal` 相同，但采用 `BigInt` 系数。`MAX_SCALE_BIG = 1024`。

### `Rational` {#rational}

精确有理数算术。始终保持规范形式（经最大公约数约分）。API 包括 `add` / `sub` / `mul` / `div` / `inv` 以及 `parse_rational`。

### `modular` {#modular}

基于 `BigInt` 的数论自由函数：

```verum
gcd(a: &BigInt, b: &BigInt) -> BigInt
lcm(a: &BigInt, b: &BigInt) -> BigInt
ext_gcd(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)   // (g, x, y) 满足 a*x + b*y = g
mod_pow(base: &BigInt, exp: &BigInt, modulus: &BigInt) -> Result<BigInt, ModularError>
mod_inverse(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>
mod_sqrt(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>
is_probable_prime(n: &BigInt, witnesses: &List<BigInt>) -> Bool
crt(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>
crt2(r1: &BigInt, m1: &BigInt, r2: &BigInt, m2: &BigInt) -> Result<BigInt, ModularError>
```

---

## 实现说明 {#implementation-notes}

- **存储**：解释器可以直接在值中内联编码最多六个 UTF-8 字节。更大的值使用描述符和字节存储。原生存储具有单独的表示形式；两种布局都不是可移植的源码级 ABI。
- **UTF-8 解码。** 失败时，`from_utf8` 返回一个 `Utf8Error`，其 `valid_up_to()` 给出有效前缀的字节长度。`from_utf8_lossy` 会为每个非法序列的最大子部分发出一个 U+FFFD。例如，`E2 82 41` 解码为 `�A`，而 `FF FF` 解码为 `��`。公开的 `push_byte` 方法要求调用方保持有效的 UTF-8。对于任意输入，请使用字节集合。[Unicode Standard, §3.9](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/)
- **`&Text` 与 `Text`**：`&Text` 是借用形式（传递开销低）；`Text` 是拥有所有权的形式。`AsRef<Text>` 等协议使大多数 API 可以同时接受两者。
- **拼接开销**：`s + &t` 会分配一个新的 `Text`。对于大量拼接场景，请使用 `TextBuilder`。

## 示例 — 词频计数器 {#example-word-frequency-counter}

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

## 一致性与缺陷 {#conformance-defects}

`core-tests/text/` 测试套件锁定了行为契约；每个子模块都有各自的 `audit.md`，记录了开放缺陷与偏差表面。

| 子模块 | 状态 | 阻塞原因 | 审计文档 |
|---|---|---|---|
| `text/text` | **partial** | §Y 在 Tier 1 下仍未关闭。 | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/text/audit.md) |
| `text/char` | **partial** | 两个次要 `@ignore` 锁定项——§B 遗留项与 §D 探测项。 | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/char/audit.md) |
| `text/case_fold` | **stable** | 除上游 `Text.eq` 级联问题外全部通过。 | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold/audit.md) |
| `text/builder` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder/audit.md) |
| `text/format` | **stable** | 审计文档说明了 §H 权宜方案；对应的代码生成回归测试仍处于 `@ignore` 状态。 | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/format/audit.md) |
| `text/regex` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex/audit.md) |
| `text/tagged_literals` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals/audit.md) |
| `text/numeric/decimal` | **partial** | §A `Int.neg` 派发问题，以及随后的 §B / §C 级联问题。 | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal/audit.md) |
| `text/numeric/bigint` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint/audit.md) |
| `text/numeric/bigdecimal` | **stable** | 构造函数与符号守卫均成立；add / mul 从 bigint 关闭项级联通过。 | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal/audit.md) |
| `text/numeric/rational` | **stable** | 从 bigint 关闭项级联通过。 | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational/audit.md) |
| `text/numeric/modular` | **stable** | 不受 §A 传递性阻塞影响。 | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular/audit.md) |

### 最高杠杆率的开放缺陷 {#highest-leverage-open-defects}

关闭 AOT `mount` 作用域缺陷将级联打通 AOT 路径上剩余的测试缺口：

| ID | 表面 | 预估工作量 | 可解除阻塞的测试 |
|---|---|---|---:|
| §Y | AOT 类型检查器遵循 `mount` 作用域名称，使用户代码中 `core.text.ParseError` 优先于 `core.cli.error.ParseError` | 中等（`crates/verum_types/src/infer/modules.rs`） | 1 + 其他未知测试（AOT 路径） |
| §H | `compile_method_call` 中基础性的 `(&Primitive).value_self_method()` 自动解引用（权宜方案已在标准库落地；代码生成修复作为 `regression_h_ref_int_to_hex_auto_deref_pinned` 处于 `@ignore` 状态） | 多会话 VBC（Verum 字节码）代码生成 | 1（并消除整个标准库中局部 `let` 绑定解引用的强制约定） |

解释器控制项与剩余后端限制记录于 [`core-tests/text/text/audit.md`](https://github.com/verum-lang/verum/tree/main/core-tests/text/text/audit.md)。关于 AOT `mount` 作用域假设请参阅 §Y，关于引用自动解引用缺陷请参阅 [`core-tests/text/format/audit.md`](https://github.com/verum-lang/verum/tree/main/core-tests/text/format/audit.md) §H。标准库对后者采用了局部 `let` 绑定权宜方案；但这并未关闭编译器本身的问题。

#### 格式化契约 {#formatting-contract}

标准库中每一个形如 `public fn f(value: &Primitive)` 且在 `value` 上调用值自身方法（value-self method）的自由函数，**必须**通过局部绑定物化该解引用：

```verum
public fn format_hex(value: &Int) -> Text {
    let v: Int = *value;   // 物化到新的 Int 寄存器中
    v.to_hex()
}
```

裸写的 `value.to_hex()` 形式会静默地将 CBGR（基于能力与代际的引用）指针位作为 `self: Int` 参数传递（派发器将引用寄存器当作值寄存器处理），从而产生乱码——`format_hex(&255)` 返回的是 `"-6c00000002"` 而非 `"ff"`。`(*value).to_hex()` 简写会被当前 Tier 0 代码生成折叠回裸接收者派发形式，因此**无法**生效。`format_lower_exp` / `format_upper_exp` 已建立了同类模式（它们使用了 `float_to_exp(*value, 6, false)`）。

#### 由 §B 关闭项锁定的架构规则 {#architectural-rule-pinned-by-the-b-close}

每一个 NaN 装箱（NaN-box）为异种 `Value` 类型的原语（`Char → Int`、`Byte → Int`、`Float32 → Float` 等），对于其内联特性码降级无法从普通用户侧方法调用点触发的每一个 `&mut` 参数方法，**必须**注册一条 `CallM` 路径拦截。`CharSubOpcode` / `ByteSubOpcode` / … 内联特性路径覆盖了内联降级调用形态（`@intrinsic("…")` 声明），但普通用户侧的 `ch.encode_utf8(...)` 会降级为 `CallM`，而 `CallM` 按接收者的运行时类型键控——且 `Char` 的运行时类型为 `Int`。若没有拦截，每次此类调用都会触发 panic 并报错 `"method '…' not found on receiver of runtime kind 'Int'"`。锁定方式：在 `crates/verum_vbc/src/interpreter/dispatch_table/handlers/` 中检索每一个 `<Foreign>SubOpcode::<Method>` 分支，并确保其同级分支位于 `method_dispatch::handle_call_method` 拦截链中。

## 另请参阅 {#see-also}

- [`base`](/zh/docs/stdlib/base) — `Display`、`Debug`、`FromStr`、`ToString` 协议。
- [`io`](/zh/docs/stdlib/io) — 用于流式文本 I/O 的 `Read` / `Write`。
- [`collections`](/zh/docs/stdlib/collections) — `Map<Text, V>`、`Set<Text>`。
- [语言 → 精化类型](/zh/docs/language/refinement-types) — 例如 `Email is Text { self.matches(rx#"^[^@]+@[^@]+$") }`。
