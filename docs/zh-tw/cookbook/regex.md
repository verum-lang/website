---
title: 正規表示式比對
description: "使用 core.text.regex 處理正規表示式 — 比對、搜尋、擷取群組、取代、分割與支援的語法。"
locale: "zh-tw"
canonicalId: "cookbook/regex"
canonicalSha256: "d6dddd2a6f34073d"
slug: "/zh-tw/docs/cookbook/regex"
---

# 正規表示式 {#regex}

Verum 的正規表示式位於 `core.text.regex`。使用 `Regex.new(pattern)` 建構已編譯的模式，它會驗證語法並將其編譯為可重複使用的 `RxProg` 比對程式，回傳 `Result<Regex, RegexError>`。

:::caution{title="在可執行程式碼中使用 Regex.new 而非 rx# 字面值"}

`rx#"..."` 標籤字面值在型別檢查時屬於 `Regex`，但在執行期會降階為普通的 `Text` 常數，而非呼叫 `Regex.new`。因此，對 `rx#"..."` 字面值呼叫 `.find` 實際上會分派到 `Text.find`（在模式字串中搜尋目標文字），而呼叫 `.is_match` 則會在執行期失敗。

在可執行程式碼中，請務必使用 `Regex.new` 建構模式：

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

關於標籤字面值的詞法語法，請參閱 [language/tagged-literals](/zh-tw/docs/language/tagged-literals#pattern-matching)。
:::

## 快速入門 {#quick-start}

使用 `Regex.new` 編譯正規表示式，並檢查輸入字串是否比對成功：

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

## 基本比對 {#basic-match}

`is_match` 用於測試模式是否比對輸入 `Text` 中的任何位置。若要強制要求整段字串完全比對，請加上錨點 `^` 與 `$`。

```verum
mount core.text.regex.{Regex};

fn check_lines(line: Text) -> Result<Bool, Text> {
    let anywhere = Regex.new("error").map_err(|e| e.message)?;
    let at_start = Regex.new("^error").map_err(|e| e.message)?;
    let at_end = Regex.new("error$").map_err(|e| e.message)?;
    let exact = Regex.new("^error$").map_err(|e| e.message)?;

    let _a = anywhere.is_match(line.clone());  // 若 line 包含 "error" 則為 true
    let _b = at_start.is_match(line.clone());  // 若 line 以 "error" 開頭則為 true
    let _c = at_end.is_match(line.clone());    // 若 line 以 "error" 結尾則為 true
    Result.Ok(exact.is_match(line))            // 僅當 line 等於 "error" 時為 true
}
```

## Find — 尋找第一個比對項 {#find-first-match}

`find` 會回傳包含第一個比對子字串的 `Maybe<Text>`，若沒有找到比對項則回傳 `Maybe.None`：

```verum
mount core.text.regex.{Regex};

fn first_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(matched) = date.find(text) {
        print(f"matched date: {matched}");
    }
}
```

## 擷取群組 {#captures}

`captures` 會對 `text` 執行模式比對，並針對第一個比對項回傳 `Maybe<List<Text>>`：

- `caps[0]` — 完整的比對結果。
- `caps[i]`（其中 `i >= 1`）— 第 *i* 個位置擷取群組（從 1 開始編號）。
- 未參與比對的選擇性群組會呈現為空的 `Text` 值（`""`）。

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

## 具名擷取群組 {#named-captures}

模式解析器會拒絕具名擷取群組（`(?<name>...)` 與 `(?P<name>...)`）。引擎僅支援位置擷取群組，其中群組 `0` 代表完整比對結果，而 `1..N` 則為括號群組，需透過索引從 `captures` 回傳的 `List<Text>` 中讀取。

## 疊代所有比對項 {#iterate-all-matches}

`find_all` 會積極（eagerly）掃描整段輸入，並以 `List<Text>` 回傳每一個不重疊的比對項：

```verum
mount core.text.regex.{Regex};

fn print_tokens(text: Text) {
    let tokens = Regex.new("\\w+").unwrap();
    for token in tokens.find_all(text) {
        print(f"token: {token}");
    }
}
```

`Regex` 公開了九個方法：`new`、`is_match`、`find`、`find_all`、`captures`、`replace`、`replace_all`、`split` 與 `as_str`。`find_all` 與 `split` 都會積極配置一個 `List<Text>`，而 `captures` 僅會回傳第一個比對項的群組。若要擷取每個比對項的群組，請執行 `find_all` 後再對每個比對到的子字串呼叫 `captures`。

## 取代 {#replace}

`replace` 會改寫第一個比對項，而 `replace_all` 則會改寫每一個不重疊的比對項。兩者皆接受一個取代用的 `Text`，並支援從 1 開始索引的位置擷取反向參考（`$1`、`$2`、...）：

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

### 自訂取代邏輯 {#custom-replacement-logic}

`Regex` 僅提供基於字串的取代（`replace` 與 `replace_all`），不提供基於閉包的取代回呼函式。若需要針對每個比對項進行動態計算改寫，請疊代 `find_all`（或 `captures`）回傳的結果，並在 Verum 程式碼中組裝輸出字串。

## 分割 {#split}

`split` 會在每個比對項處切割輸入文字，並回傳 `List<Text>`：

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

## 驗證輸入字串 {#validating-input-strings}

`Text.matches` 疊代的是字面 `Text` 出現次數，而非求值正規表示式述詞，且編譯期精化檢查並不會消解述詞中任意的執行期函式呼叫。請在程式邊界處透過 `Regex.new` 建構 `Regex` 並呼叫 `is_match` 來驗證結構化字串：

```verum
mount core.text.regex.{Regex};

fn is_valid_slug(candidate: Text) -> Bool {
    let slug = Regex.new("^[a-z0-9]+(-[a-z0-9]+)*$").unwrap();
    slug.is_match(candidate)
}
```

## 支援的模式語法與旗標 {#supported-pattern-syntax-and-flags}

`core.text.regex_engine` 中的模式解析器接受以下語法：

- 字面值與跳脫字面值（`\.`、`\$`、`\\`、`\n`、`\t`、`\r`）。
- 字元類別 `[a-z]` 與否定類別 `[^...]`，支援字元範圍與類別內跳脫字元。
- ASCII 簡寫類別 `\d`、`\w`、`\s` 及其否定形式 `\D`、`\W`、`\S`。
- `.` 比對除 `\n` 以外的任意位元組。
- 貪婪量詞 `*`、`+`、`?`、`{m}`、`{m,}`、`{m,n}`，可用於任何原子（atom）包含擷取群組（具備最後一次重複的擷取語意與零寬度重複保護）。
- 頂層與群組內的交替運算 `|`（最左優先）。
- 行錨點 `^` 與 `$`。
- 位置擷取群組 `(...)`。

格式錯誤或不支援的結構會回傳 `Result.Err(RegexError)`，並回報解析停止的位元組偏移量。

:::caution{title="不支援內嵌旗標"}

`Regex.new` 會拒絕內嵌旗標指令（`(?i)`、`(?m)`、`(?s)`、`(?x)`、`(?-u)`）：

| 模式 | 結果 |
|---|---|
| `(?i)hello` | `Result.Err`（遭拒絕） |
| `(?m)^start` | `Result.Err`（遭拒絕） |
| `(?s).` | `Result.Err`（遭拒絕） |
| `(?x)a b` | `Result.Err`（遭拒絕） |
| `(?-u)\d+` | `Result.Err`（遭拒絕） |
| `hello` | `Result.Ok`（比對成功） |

若需要不分大小寫的比對，請在比對前先正規化輸入的大小寫，或在字元類別中列舉選項，例如 `[Hh]ello`。
:::

## Unicode 支援 {#unicode-support}

純 Verum 實作的正規表示式引擎是**以位元組為導向**的，且其簡寫類別（`\d`、`\w`、`\s`、`\D`、`\W`、`\S`）**僅限 ASCII**。Unicode 屬性類別（`\p{...}`、`\P{...}`）會被 `Regex.new` 拒絕，且 `.` 會比對除 `\n` 以外的任意單一位元組。

```verum
mount core.text.regex.{Regex};

fn ascii_demo() {
    let word = Regex.new("\\w+").unwrap();
    assert(!word.is_match("привет"));
    assert(word.is_match("abc"));
}
```

若要進行非 ASCII 比對，請明確比對字面值，或在呼叫正規表示式引擎之前先將字元正規化／分類。

## 非擷取群組 {#non-capturing-groups}

模式解析器會拒絕非擷取群組 `(?:...)`。當你只需要將交替運算或量詞分組而不需要擷取值時，請直接使用普通的括號群組 `(...)`：

```verum
mount core.text.regex.{Regex};

let words = Regex.new("(word1|word2|word3)").unwrap();
```

## 環顧斷言 {#lookaround}

`Regex.new` 會拒絕前瞻（lookahead）與後顧（lookbehind）斷言（`(?=...)`、`(?!...)`、`(?<=...)`、`(?<!...)`）。請將周圍上下文表達為比對模式的一部分並擷取內部群組，或將檢查拆分為兩次比對。

## 效能說明 {#performance-notes}

- **在 `Regex.new` 中單次編譯。** `Regex.new` 會將模式一次性解析為內部的 `RxProg` 程式；每個方法都是借用 `&self.program`，不會重新解析。請建構一次 `Regex` 值，並在重複搜尋中重複使用。
- **回溯複雜度。** 本引擎為回溯式比對器，在包含巢狀或具歧義量詞的模式上，最壞情況可能達到指數級時間複雜度。請避免對不受信任的輸入執行不受信任的模式或巢狀量詞。
- **位元組導向的 ASCII 比對。** 簡寫類別僅比對 ASCII 位元組範圍。
- **優先使用字面 `Text` 操作。** 當只需檢查固定子字串或前綴時，請優先使用 `Text.contains`、`Text.starts_with` 或 `Text.ends_with`，而非建構正規表示式。

## 常見陷阱 {#pitfalls}

### 中繼字元跳脫 {#metacharacter-escaping}

在一般字串字面值（`"..."`）中，反斜線會遵循字串跳脫規則，因此正規表示式跳脫需要雙反斜線（`"\\d+"`、`"\\s+"`、`"\\."`）。

### 錨點設定 {#anchoring}

- `Regex.new("\\d+")` 會比對字串中**任何位置**的數字。
- `Regex.new("^\\d+$")` **僅在**整段字串皆為數字時才比對成功。
- `Regex.new("^\\d+")` 僅在數字出現於開頭時才比對成功。

### 結構化格式 {#structured-formats}

切勿使用正規表示式解析巢狀 HTML、JSON 或 SQL。對於遞迴文法，請使用專用解析器或標準程式庫的結構化解碼器。

### 貪婪量詞 {#greedy-quantifiers}

量詞（`*`、`+`、`?`、`{m,n}`）預設皆為貪婪模式 — 針對 `"<a><b>"`，`"<.+>"` 會從第一個 `<` 一直比對到最後一個 `>`。請改用受限的字元類別，例如 `"<[^>]+>"`。

## 延伸閱讀 {#see-also}

- **[language/tagged-literals](/zh-tw/docs/language/tagged-literals)** — 包含 `rx#` 在內的標籤字面值詞法語法。
- **[`stdlib/text`](/zh-tw/docs/stdlib/text)** — `Text` 操作與 `Regex`。
- **[驗證](/zh-tw/docs/cookbook/validation)** — 邊界驗證模式。
- **[精化模式](/zh-tw/docs/cookbook/refinements)** — 用於已驗證領域值的精化型別。
