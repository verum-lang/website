---
title: 正则表达式匹配
description: 编译期检查的正则表达式——匹配、捕获、替换、迭代、标志与 Unicode。
locale: "zh"
canonicalId: "cookbook/regex"
canonicalSha256: "b86931339ec79336"
slug: "/zh/docs/cookbook/regex"
---

# 正则表达式 {#regex}

:::danger{title="rx#&quot;...&quot; 目前无法正常工作——请改用 Regex.new"}

已在同一个程序中用同一模式的两种写法实测验证：

```verum
Regex.new("abc")?.find("xabcy")     // Some(abc)   正确
rx#"abc".find("xabcy")              // None        错误，且静默失败
rx#"abc".is_match("xabcy")          // 崩溃：空指针解引用
```

该字面量在类型检查阶段被视为 `Regex`，但在运行时却是一个普通的 `Text`，因此 `.find` 解析为 `Text.find`，变成在**模式串**中搜索**目标文本**。最明显的破绽是把两者对调后它反而“能工作”：`rx#"xabcy".find("abc")` 返回 `Some(1)`，与普通字符串 `"xabcy".find("abc")` 的结果逐字节一致。

**它在常见调用上表现为静默错误。** 针对不应匹配的输入测试模式时，它会出于错误的原因返回看似正确的答案；只有在应当匹配的输入上才会暴露故障。

在该问题修复之前，请通过构造函数创建正则表达式，它会返回一个 `Result`：

```verum
mount core.text.regex.{Regex};

match Regex.new("^[^@\s]+@[^@\s]+\.[^@\s]+$") {
    Result.Ok(rx)  => { if rx.is_match(input) { print("valid"); } }
    Result.Err(e)  => { print("bad pattern"); }
}
```

本页后续所有 `rx#` 代码块均按设计意图中的语法书写并予以保留；请将它们理解为 API 期望呈现的形态，并在实际运行的代码中改用 `Regex.new`。
:::

Verum 中所有正则表达式的设计初衷都是放在 `rx#` 标签字面量之后，由编译器在**编译期**校验模式。无效的正则表达式会直接报编译错误，而不是运行时异常。

关于 `rx#"..."` 的完整词法文法，请参阅 [language/tagged-literals](/zh/docs/language/tagged-literals#pattern-matching)。

## 基本匹配 {#basic-match}

```verum
let email = rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$";

if email.is_match(input) {
    print("valid");
}
```

`matches` 用于测试**整个**输入是否满足模式（等价于首尾锚定匹配）。若需部分匹配，请使用 `is_match`。

```verum
rx#"error".is_match(line)           // 如果该行包含 "error" 则为 true
rx#"^error".is_match(line)          // 仅当该行以 "error" 开头时为 true
rx#"error$".is_match(line)          // 仅当该行以 "error" 结尾时为 true
```

## 查找 —— 首个匹配 {#find-first-match}

```verum
let date = rx#"(\d{4})-(\d{2})-(\d{2})";

if let Maybe.Some(m) = date.find(&text) {
    print(f"match at {m.start()}..{m.end()}: {m.as_str()}");
}
```

`find` 返回 `Maybe<Match>`；`Match` 提供：

- `.start() -> Int` —— 匹配起始处的字节偏移量。
- `.end() -> Int` —— 匹配结束后的字节偏移量。
- `.as_str() -> &Text` —— 匹配到的子串。
- `.range() -> Range<Int>` —— `start()..end()` 的简写形式。

## 捕获组 {#captures}

```verum
if let Maybe.Some(caps) = date.captures(&"Event on 2026-04-15 today") {
    let year  = caps.get(1).unwrap().as_str();      // "2026"
    let month = caps.get(2).unwrap().as_str();      // "04"
    let day   = caps.get(3).unwrap().as_str();      // "15"
}
```

编号捕获组：

- `caps.get(0)` —— 整个完整匹配。
- `caps.get(n)` —— 第 *n* 个捕获组（从 1 开始编号）。
- `caps.len()` —— 捕获组数量 + 1（包含完整匹配）。

## 命名捕获组 {#named-captures}

:::danger{title="解析器不接受命名捕获组——请使用位置捕获组"}

`(?P<name>...)` 和 `(?<name>...)` 两种写法在编译期都会被拒绝，而 `([0-9]{4})` 可以被接受。该引擎仅支持位置捕获组，其中第 0 组表示完整匹配。

```verum
// 设计目标，但当前会被拒绝
let pat = rx#"(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})";

// 当前可被接受的写法
let pat = rx#"(\d{4})-(\d{2})-(\d{2})";
```

`captures` 按顺序返回各个捕获组，因此请按位置索引读取。
:::

## 迭代所有匹配 {#iterate-all-matches}

```verum
// `find_all` 直接（急切）返回 `List<Text>` —— 没有 `find_iter`，
// 且匹配结果本身就是 Text，因此无需调用 `.as_str()`。
let tokens = rx#"\w+";
for m in tokens.find_all(text) {
    print(f"token: {m}");
}

// `captures` 仅针对首个匹配返回 `Maybe<List<Text>>` ——
// 第 0 组为完整匹配，1.. 为各捕获组。没有 `captures_iter`，
// 也没有带 `.get(i)` 方法的 `Captures` 对象。
let pairs = rx#"(\w+)\s*=\s*(\w+)";
match pairs.captures(config) {
    Maybe.Some(caps) => apply(caps[1], caps[2]),
    Maybe.None       => {}
}
```

:::caution{title="两者均非惰性求值，且不存在获取所有匹配捕获组的方法"}

`Regex` 仅有 `as_str` / `captures` / `find` / `find_all` / `is_match` / `new` / `replace` / `replace_all` / `split` 方法。`find_all` 在返回前会构建完整的 `List<Text>`，因此在大输入上无论你是否消费这些结果，它都会为所有匹配分配内存——本节此前曾声称两种形式都是惰性的，那是对根本不存在的方法所作出的性能承诺。

要遍历**每个**匹配的捕获组，目前需要你自己循环：先用 `find_all` 取出匹配文本，再对每一项调用 `captures`。

:::

## 替换 {#replace}

```verum
// 替换首次出现的位置：
let first = rx#"\bfoo\b".replace(&s, "bar");

// 替换所有出现的位置：
let all = rx#"\bfoo\b".replace_all(&s, "bar");

// 替换文本中的捕获组引用（编号）：
let reformat = rx#"(\d{4})-(\d{2})-(\d{2})".replace_all(&text, "$3/$2/$1");

// 替换文本中的命名捕获组：
let rewritten = rx#"(?<year>\d{4})-(?<month>\d{2})"
    .replace_all(&text, "${month}-${year}");
```

### 使用函数进行替换 {#replace-with-a-function}

需要在替换逻辑中加入自定义计算时：

```verum
let censored = rx#"\b\w{8,}\b".replace_all_with(&text, |m| {
    m.as_str().chars().map(|_| '*').collect<Text>()
});
```

闭包接收每个 `Match` 并返回替换后的 `Text`。

## 拆分 {#split}

```verum
let sep = rx#"[\s,]+";
let tokens: List<Text> = sep
    .split(&text)
    .filter(|s| !s.is_empty())
    .map(|s| s.to_text())
    .collect();
```

`split` 返回由正则表达式分隔的子串迭代器。

### 带上限的拆分 {#split-with-a-limit}

```verum
let first_three: List<Text> = sep.splitn(&text, 3).collect();
// 最多 3 个元素；剩余所有文本都保留在最后一个元素中。
```

## 作为类型谓词 {#as-a-type-predicate}

以下是设计所期望的形态，并按此形式列出：

```verum
type Email  is Text { self.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") };
type UUIDv4 is Text { self.matches(rx#"^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$") };
type Slug   is Text { self.matches(rx#"^[a-z0-9]+(-[a-z0-9]+)*$") };
type Phone  is Text { self.matches(rx#"^\+?\d[\d\s-]{7,}$") };
```

:::warning{title="以上约束目前均未强制执行，而本页过去曾声称它们会生效"}

经核查，存在三个各自独立的原因，其中任意一条都足以导致其无法生效：

* `Text.matches(&self, pattern: &Text) -> TextMatches` 接受一个 **`Text`** 并返回一个**迭代器**，而非 `Bool`。它既不是谓词，也不接受正则表达式。
* `rx#"..."` 在运行时是 `Text`（见顶部提示框），因此传入的参数也不是正则表达式。
* 调用函数的精化谓词不会被求解器判定——编译时会发出 `W0500` 警告，说明该约束未强制执行。该警告是如实的信号；该类型依然接受任何值。

上面的 `Slug` 定义中也去掉了 `(?:`：非捕获组会被引擎解析器拒绝。在这里使用普通的 `(` 分组效果相同，且能被解析器接受。

你可以亲自验证第一条原因——声明本身就写明了它的参数与返回值：

```bash
grep -n 'public fn matches' core/text/text.vr
```

在该特性落地之前，请在代码中手动校验——在值进入程序的边界处用 `Regex.new` 构造正则表达式并检查 `is_match`。
:::

## 标志 {#flags}

:::danger{title="该引擎完全不接受任何内联标志"}

以下每一种写法都会被模式解析器拒绝——已通过 `Regex.new` 实测检查，并以无标志模式作为对照：

| 写法 | 判定结果 |
|---|---|
| `(?i)hello` | 编译时被拒绝 |
| `(?m)^start` | 编译时被拒绝 |
| `(?s).` | 编译时被拒绝 |
| `(?x)…` | 编译时被拒绝 |
| `(?-u)\d+` | 编译时被拒绝 |
| `hello`（对照组） | 匹配 |

你可以亲自运行验证——最后一行对照组用于区分“该标志不受支持”和“测试框架本身损坏”：

```verum
mount core.text.regex.{Regex};

fn probe(pat: Text, subj: Text) {
    match Regex.new(pat) {
        Result.Ok(r)  => { print(f"{pat} -> {r.is_match(subj)}"); }
        Result.Err(_) => { print(f"{pat} -> rejected at compile"); }
    }
}

fn main() {
    probe("(?i)hello", "HELLO");
    probe("hello", "hello");       // 对照组
}
```

非捕获组 `(?:…)` 同样会被拒绝；当你不需要捕获内容时，使用普通的 `(…)` 分组即可被接受，并起到相同的作用。

根据引擎自身的声明，它实际支持的语法包括：字面量与转义字面量、带范围与取反的字符类、作用于任意原子（含分组）的贪婪量词 `*` `+` `?` `{m}` `{m,}` `{m,n}`、顶层及分组内的分支选择 `|`、锚点 `^` 与 `$`，以及位置捕获组。`\d` `\w` `\s` 及其否定形式均为 **ASCII**，且 `.` 匹配除换行符以外的任意字节。

若需要忽略大小写匹配，请在匹配前将目标文本转为小写，或在字符类中显式写出大小写备选项：`[Hh]ello`。
:::

## Unicode 支持 {#unicode-support}

:::danger{title="不支持 Unicode——该引擎面向字节且字符类均为 ASCII"}

本节过去曾给出相反的说法。

```verum
Regex.new("\\w+")?.is_match("привет")   // false
Regex.new("\\w+")?.is_match("abc")      // true   — 对照组
Regex.new("\\p{L}+")                    // 编译时被拒绝
```

`\d` `\w` `\s` 及其否定形式均为 ASCII；`.` 匹配除换行符以外的任意字节。所有 `\p{...}` / `\P{...}` 形式都会被解析器拒绝，`(?-u)` 亦然——根本不存在需要关闭的 Unicode 模式。

若要匹配非 ASCII 文本，请在字符类中直接写出目标字节或字符，或在文本进入正则表达式之前先对输入进行规约处理。
:::

## 非捕获组 {#non-capturing-groups}

:::danger{title="解析器会拒绝 (?:...)"}

`(?:abc)+` 在编译期会被拒绝，而 `(abc)+` 可以被接受。在不需要捕获分组内容的场合，使用普通分组并忽略其捕获结果即可——分支选择与量词的行为完全一致。

```verum
// 设计目标，但当前会被拒绝
let words = rx#"(?:word1|word2|word3)";

// 当前可被接受的写法
let words = rx#"(word1|word2|word3)";
```
:::

## 环视 {#lookaround}

:::danger{title="不支持任何环视语法，且先前的线性时间复杂度说法也是错误的"}

`(?=...)`、`(?!...)`、`(?<=...)` 和 `(?<!...)` 在编译期都会被拒绝。

本节过去还声称无环视特性“使引擎保持线性时间复杂度（RE2 级别）——不会发生灾难性回溯”。引擎自身的声明恰恰相反：它是一个回溯匹配器（backtracking matcher），和所有回溯引擎一样，其最坏情况时间复杂度是指数级的。对不受信任的输入运行任何模式时，请务必按此前提加以防范。

这两项事实各自只需一条命令即可核实：

```bash
# 解析器的判定 —— 使用上文“标志”一节中的 probe，传入 "foo(?=bar)" 运行
# 引擎自身关于复杂度的说明：
grep -n 'backtrack' core/text/regex_engine.vr
```

请将周边上下文作为匹配本身的一部分写出并在事后裁剪，或者将判定拆分为两次独立的匹配。
:::

## 在构建器中进行替换 {#substitution-in-a-builder}

:::caution{title="不支持闭包替换"}
不存在 `RegexReplaceBuilder`、`with_closure` 或 `replace_all_with`。`Regex` 只提供两个替换方法，且两者都接受一个替换**字符串**：

```verum
rx.replace(text, replacement)        // 替换首个匹配
rx.replace_all(text, replacement)    // 替换所有匹配
```

若需要按匹配结果动态计算替换内容，请自行迭代匹配结果并构建输出——引擎不会回调你的代码。
:::

适用于大小写转换、添加外围标记或上下文敏感的重写。

## 性能说明 {#performance-notes}

已对照引擎自身声明及 `core/text/regex.vr` 进行核对。本节过去携带的五项声明中有三项是错误的，而且这三项全部朝着会让读者付出代价的方向偏离事实。

- **编译发生在每次调用时，而非只编译一次。** 每个方法都会把原始模式传给引擎，而引擎会重新解析该模式。将正则绑定到 `const` 或 `static` 只会保存模式字符串，而不会保存已编译的程序——本节过去曾推荐这样做以提速，但实际上毫无收益。
- **它是回溯匹配器，而不是 RE2。** 引擎明确声明“与所有回溯引擎一样，最坏情况呈指数级”；一致性测试语料与常见校验模式大致呈线性，但这并不是保证。**切勿运行来自不受信任来源的模式，并在处理不受信任输入时警惕嵌套量词。**
- **面向 ASCII，而非 Unicode。** 参阅上文 Unicode 支持一节。
- **优先使用字面量匹配**：如果你只需要判断“包含”或“以……开头”，请直接使用 `Text.contains` / `Text.starts_with`。这条建议依然成立；但此前紧挨着它的“快 10 倍”数据已撤回，因为仓库中没有任何基准测试测量过这一数值。

## 常见陷阱 {#pitfalls}

### 元字符转义 {#metacharacter-escaping}

在原始多行字面量（`rx#"""..."""`）中，反斜杠无需双写：

```verum
rx#"""\d+"""                   // 匹配一个或多个数字
rx#"\d+"                        // 效果相同，单行写法
```

在单引号 `rx#"..."` 中，反斜杠按常规字符串规则进行转义，因此 `\\d+` 在转义处理后会变成 `\d+`。复杂模式建议优先使用三引号写法。

### 锚定 {#anchoring}

- `rx#"\d+"` —— 在**任意位置**出现数字即匹配。
- `rx#"^\d+$"` —— **仅当**整个字符串都由数字组成时匹配。
- `rx#"^\d+"` —— 仅当数字出现在开头时匹配。

全串匹配使用 `matches()`，任意位置匹配使用 `is_match()`。

### 不要用正则表达式解析 HTML/JSON/SQL {#don-t-use-regex-for-html-json-sql-parsing}

请改用标签字面量（`html#`、`json#`、`sql#`）——它们基于真正的文法进行解析，能正确处理嵌套与注释，并提供强类型访问。正则表达式仅适用于真正的正则语言模式。

### `\b` 具有 Unicode 感知能力 {#b-is-unicode-aware}

默认情况下，`\b` 使用 Unicode 单词边界；这比纯 ASCII 模式更慢。如果你确定输入为 ASCII，请使用 `(?-u)\b`。

### 默认采用贪婪匹配 {#greedy-by-default}

`rx#"<.+>"` 会匹配*尽可能长*的内容——在 `<a><b>` 中它会匹配整个字符串。使用 `<.+?>` 进行非贪婪匹配，或使用 `<[^>]+>` 进行字符类排除。

## 另请参阅 {#see-also}

- **[language/tagged-literals](/zh/docs/language/tagged-literals)** ——
  `rx#` 标签字面量家族。
- **[`stdlib/text`](/zh/docs/stdlib/text)** —— `Regex`、`Match`、
  `Captures`、`RegexBuilder`。
- **[校验](/zh/docs/cookbook/validation)** —— 内嵌正则表达式检查的精化校验。
- **[精化模式](/zh/docs/cookbook/refinements)** —— 精化类型中的正则表达式。
