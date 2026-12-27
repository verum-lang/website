---
title: 正则表达式匹配
description: 使用 core.text.regex 处理正则表达式——匹配、查找、捕获组、替换、拆分与受支持的语法。
locale: "zh"
canonicalId: "cookbook/regex"
canonicalSha256: "d6dddd2a6f34073d"
slug: "/zh/docs/cookbook/regex"
---

# 正则表达式 {#regex}

Verum 中的正则表达式位于 `core.text.regex`。使用 `Regex.new(pattern)` 构造编译后的模式，它会一次性校验语法并编译出可复用的 `RxProg` 匹配程序，返回 `Result<Regex, RegexError>`。

:::caution{title="在可执行代码中请使用 Regex.new 而非 rx# 字面量"}

`rx#"..."` 标签字面量在类型检查阶段被视为 `Regex`，但在运行时会降级为普通的 `Text` 常量，而不会调用 `Regex.new`。因此，对 `rx#"..."` 字面量调用 `.find` 会分派至 `Text.find`（在模式串中搜索目标文本），调用 `.is_match` 则会在运行时失败。

在可运行的代码中，请始终使用 `Regex.new` 构造模式：

```verum
mount core.text.regex.{Regex};

fn check_email(input: Text) {
    match Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$") {
        Result.Ok(rx) => {
            if rx.is_match(input) {
                print("valid");
            }
        }
        Result.Err(e) => {
            print(f"bad pattern: {e}");
        }
    }
}
```

关于标签字面量的词法文法，请参阅 [language/tagged-literals](/zh/docs/language/tagged-literals#pattern-matching)。
:::

## 快速开始 {#quick-start}

使用 `Regex.new` 编译正则表达式，并检查输入字符串是否匹配：

```verum
mount core.text.regex.{Regex};

fn main() {
    let email = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    assert(email.is_match("dev@verum-lang.org"));
    assert(!email.is_match("not-an-email"));

    let digits = Regex.new("^[0-9]+$").unwrap();
    assert(digits.is_match("2026"));
    assert(!digits.is_match("2026a"));
    print("regex ok");
}
```

## 基本匹配 {#basic-match}

`is_match` 用于测试模式是否在输入 `Text` 的任意位置匹配。如需匹配整个字符串，请使用 `^` 和 `$` 进行锚定。

```verum
mount core.text.regex.{Regex};

fn check_lines(line: Text) -> Result<Bool, Text> {
    let anywhere = Regex.new("error").map_err(|e| e.message)?;
    let at_start = Regex.new("^error").map_err(|e| e.message)?;
    let at_end = Regex.new("error$").map_err(|e| e.message)?;
    let exact = Regex.new("^error$").map_err(|e| e.message)?;

    let _a = anywhere.is_match(line.clone());  // 如果该行包含 "error" 则为 true
    let _b = at_start.is_match(line.clone());  // 如果该行以 "error" 开头则为 true
    let _c = at_end.is_match(line.clone());    // 如果该行以 "error" 结尾则为 true
    Result.Ok(exact.is_match(line))            // 仅当该行恰好等于 "error" 时为 true
}
```

## 查找 —— 首个匹配 {#find-first-match}

`find` 返回 `Maybe<Text>`，包含首个匹配到的子串；当不存在匹配时返回 `Maybe.None`：

```verum
mount core.text.regex.{Regex};

fn first_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(matched) = date.find(text) {
        print(f"matched date: {matched}");
    }
}
```

## 捕获组 {#captures}

`captures` 在 `text` 上运行模式，并针对首个匹配返回 `Maybe<List<Text>>`：

- `caps[0]` —— 整个完整匹配。
- `caps[i]`（`i >= 1`）—— 第 *i* 个位置捕获组（从 1 开始编号）。
- 未参与匹配的可选分组表现为空 `Text` 值（`""`）。

```verum
mount core.text.regex.{Regex};

fn parse_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(caps) = date.captures(text) {
        let year = caps[1];   // 例如 "2026"
        let month = caps[2];  // 例如 "04"
        let day = caps[3];    // 例如 "15"
        print(f"{year}/{month}/{day}");
    }
}
```

## 命名捕获组 {#named-captures}

命名捕获组（`(?<name>...)` 与 `(?P<name>...)`）会被模式解析器拒绝。该引擎仅支持位置捕获组，第 `0` 组表示完整匹配，`1..N` 表示圆括号分组，需从 `captures` 返回的 `List<Text>` 中按索引读取。

## 迭代所有匹配 {#iterate-all-matches}

`find_all` 会急切扫描整个输入，并将所有互不重叠的匹配结果以 `List<Text>` 形式返回：

```verum
mount core.text.regex.{Regex};

fn print_tokens(text: Text) {
    let tokens = Regex.new("\\w+").unwrap();
    for token in tokens.find_all(text) {
        print(f"token: {token}");
    }
}
```

`Regex` 暴露九个方法：`new`、`is_match`、`find`、`find_all`、`captures`、`replace`、`replace_all`、`split` 与 `as_str`。`find_all` 和 `split` 均会急切分配 `List<Text>`，而 `captures` 仅返回首个匹配的捕获组。若需提取每个匹配的捕获组，请先运行 `find_all`，再对每个匹配到的子串调用 `captures`。

## 替换 {#replace}

`replace` 重写首个匹配，`replace_all` 重写所有互不重叠的匹配。两者均接受替换 `Text`，支持从 1 开始编号的位置捕获组反向引用（`$1`、`$2`、...）：

```verum
mount core.text.regex.{Regex};

fn rewrite_examples(input: Text, date_text: Text) {
    let word = Regex.new("foo").unwrap();
    let _first = word.replace(input.clone(), "bar");
    let _all = word.replace_all(input, "bar");

    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    let _reformatted = date.replace_all(date_text, "$3/$2/$1");
}
```

### 自定义替换逻辑 {#custom-replacement-logic}

`Regex` 仅提供基于字符串的替换（`replace` 与 `replace_all`），不提供基于闭包的替换回调。若需对每个匹配动态计算重写内容，请遍历 `find_all`（或 `captures`）返回的匹配结果，并在 Verum 代码中自行组装输出字符串。

## 拆分 {#split}

`split` 在每个匹配位置切分输入并返回 `List<Text>`：

```verum
mount core.text.regex.{Regex};

fn split_fields(text: Text) -> List<Text> {
    let sep = Regex.new("[\\s,]+").unwrap();
    let mut tokens: List<Text> = List.new();
    for part in sep.split(text) {
        if !part.is_empty() {
            tokens.push(part);
        }
    }
    tokens
}
```

## 校验输入字符串 {#validating-input-strings}

`Text.matches` 用于迭代字面量 `Text` 的出现位置而非求值正则表达式谓词，且编译期精化检查不会在谓词中消解任意运行时函数调用。请在程序边界处使用 `Regex.new` 构造 `Regex` 并调用 `is_match` 来校验结构化字符串：

```verum
mount core.text.regex.{Regex};

fn is_valid_slug(candidate: Text) -> Bool {
    let slug = Regex.new("^[a-z0-9]+(-[a-z0-9]+)*$").unwrap();
    slug.is_match(candidate)
}
```

## 支持的模式语法与标志 {#supported-pattern-syntax-and-flags}

`core.text.regex_engine` 中的模式解析器接受以下语法：

- 字面量与转义字面量（`\.`、`\$`、`\\`、`\n`、`\t`、`\r`）。
- 字符类 `[a-z]` 与否定字符类 `[^...]`，支持范围与类内转义。
- ASCII 简写字符类 `\d`、`\w`、`\s` 及其否定形式 `\D`、`\W`、`\S`。
- `.`，匹配除 `\n` 以外的任意字节。
- 作用于任意原子（含捕获组）的贪婪量词 `*`、`+`、`?`、`{m}`、`{m,}`、`{m,n}`（具有末次重复捕获语义与零宽重复保护）。
- 顶层及分组内的分支选择 `|`（最左优先）。
- 行锚点 `^` 与 `$`。
- 位置捕获组 `(...)`。

格式错误或不受支持的构造会返回 `Result.Err(RegexError)`，并报告解析停止处的字节偏移量。

:::caution{title="不支持内联标志"}

内联标志指令（`(?i)`、`(?m)`、`(?s)`、`(?x)`、`(?-u)`）会被 `Regex.new` 拒绝：

| 模式 | 结果 |
|---|---|
| `(?i)hello` | `Result.Err`（被拒绝） |
| `(?m)^start` | `Result.Err`（被拒绝） |
| `(?s).` | `Result.Err`（被拒绝） |
| `(?x)a b` | `Result.Err`（被拒绝） |
| `(?-u)\d+` | `Result.Err`（被拒绝） |
| `hello` | `Result.Ok`（匹配） |

若需大小写不敏感匹配，请在匹配前先规范化输入的大小写，或在字符类中枚举大小写备选项，例如 `[Hh]ello`。
:::

## Unicode 支持 {#unicode-support}

纯 Verum 正则引擎是**面向字节**的，其简写字符类（`\d`、`\w`、`\s`、`\D`、`\W`、`\S`）仅支持 **ASCII**。Unicode 属性类（`\p{...}`、`\P{...}`）会被 `Regex.new` 拒绝，且 `.` 匹配除 `\n` 以外的任意单个字节。

```verum
mount core.text.regex.{Regex};

fn ascii_demo() {
    let word = Regex.new("\\w+").unwrap();
    assert(!word.is_match("привет"));
    assert(word.is_match("abc"));
}
```

对于非 ASCII 匹配，请直接匹配显式字面量，或在调用正则引擎前先对字符进行规范化或分类处理。

## 非捕获组 {#non-capturing-groups}

非捕获组 `(?:...)` 会被模式解析器拒绝。当你不需要捕获值而只需为分支选择或量词分组时，请使用普通圆括号分组 `(...)`：

```verum
mount core.text.regex.{Regex};

let words = Regex.new("(word1|word2|word3)").unwrap();
```

## 环视 {#lookaround}

前瞻与后顾断言（`(?=...)`、`(?!...)`、`(?<=...)`、`(?<!...)`）会被 `Regex.new` 拒绝。请将周边上下文作为匹配本身的一部分并提取内部捕获组，或将检查拆分为两次匹配。

## 性能说明 {#performance-notes}

- **在 `Regex.new` 中一次性编译。** `Regex.new` 会将模式一次性解析为内部的 `RxProg` 程序；所有方法均借用 `&self.program` 而不会重复解析。请构造一次 `Regex` 值并在多次搜索间复用。
- **回溯时间复杂度。** 该引擎是一个回溯匹配器，在包含嵌套或歧义量词的模式上最坏情况具有指数级时间复杂度。避免对不受信任的输入运行来自不受信任来源的模式或嵌套量词。
- **面向字节的 ASCII 匹配。** 简写字符类仅匹配 ASCII 字节范围。
- **优先使用字面量 `Text` 操作。** 若只需检查固定子串或前缀，优先使用 `Text.contains`、`Text.starts_with` 或 `Text.ends_with`，而非构造正则表达式。

## 常见陷阱 {#pitfalls}

### 元字符转义 {#metacharacter-escaping}

在普通字符串字面量（`"..."`）中，反斜杠遵循字符串转义规则，因此正则转义需要双写反斜杠（`"\\d+"`、`"\\s+"`、`"\\."`）。

### 锚定 {#anchoring}

- `Regex.new("\\d+")` 在字符串**任意位置**出现数字即匹配。
- `Regex.new("^\\d+$")` **仅当**整个字符串全部为数字时匹配。
- `Regex.new("^\\d+")` 仅当数字出现在开头时匹配。

### 结构化格式 {#structured-formats}

切勿使用正则表达式解析嵌套的 HTML、JSON 或 SQL。对于递归文法，请使用专用解析器或标准库提供的结构化解码器。

### 贪婪量词 {#greedy-quantifiers}

量词（`*`、`+`、`?`、`{m,n}`）默认采用贪婪匹配——`"<.+>"` 在 `"<a><b>"` 中会从第一个 `<` 一直匹配到最后一个 `>`。请改用受限字符类，例如 `"<[^>]+>"`。

## 另请参阅 {#see-also}

- **[language/tagged-literals](/zh/docs/language/tagged-literals)** —— 包括 `rx#` 在内的标签字面量词法语法。
- **[`stdlib/text`](/zh/docs/stdlib/text)** —— `Text` 操作与 `Regex`。
- **[校验](/zh/docs/cookbook/validation)** —— 边界校验模式。
- **[精化模式](/zh/docs/cookbook/refinements)** —— 用于已校验领域值的精化类型。
