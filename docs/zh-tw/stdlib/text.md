---
sidebar_position: 3
title: "text（文字處理）"
description: "Text、Char、格式化字串、正規表示式、標籤常值、大小寫摺疊、TextBuilder 與數值文字表示法。"
status: partial
status_detail: "文字與字元 API 在直譯器與原生後端上具備部分涵蓋範圍。已涵蓋的模組控制項包含核心文字、字元、大小寫摺疊、建構器、格式化、正規表示式、標籤常值、位元組、寫入時複製與儲存機制。數值格式化與跨行程共用的迴歸測試案例仍有其限制。"
status_defects:
  - area: "text（文字）"
    summary: "仍保留兩個釘選項目，且兩者皆僅在多個測試共用同一個行程時出現：透過回傳 Less 的比較進行排序，以及建構格式化字串的摺疊操作。兩者在獨立執行的程式中皆不會重現。"
  - area: "char（字元）"
    summary: "保留兩個探針項目，分別對應不區分大小寫的 ASCII 比較，以及一項通用類別（general-category）分類。"
  - area: "numeric（數值）"
    summary: "decimal 是目前樹狀結構中最薄弱的模組——對整數接收者取負號無法正確分派，其下游的失敗皆源自於此。bigint 則已完整。"
locale: "zh-tw"
canonicalId: "stdlib/text"
canonicalSha256: "bfc921436386c28b"
slug: "/zh-tw/docs/stdlib/text"
---

# `core.text` — UTF-8 文字、Char、格式化與正規表示式 {#core-text-utf-8-text-char-formatting-regex}

> **狀態說明。** 請參閱[標準程式庫狀態標章系統](/zh-tw/docs/stdlib/overview#stdlib-status-badge-system)。
>
> `Text` 接收者是標準程式庫中僅次於 `Int` 最常使用的型別，
> 因此 `Text` 中的任何缺陷都會廣泛擴散。位於 `core-tests/text/` 的一致性測試套件
> 以 `@test` 釘選每一個公開 API 的行為、以 `@property`／窮舉掃描釘選每一項代數定律、
> 以 `@test` 驗證每項跨標準程式庫整合，並以標記 `@ignore` 的迴歸測試釘選每一個尚存的缺陷。
> 當某項缺陷修復後，移除 `@ignore` 即應能立即讓測試通過。

`Text` 是 Verum 的 UTF-8 字串型別：可透過 `&mut` 就地變更，並針對短字串提供小型字串儲存（small-string storage）。其原始碼欄位為 `{ptr: &unsafe Byte, len: Int, cap: Int}`。執行期同時會追蹤儲存空間的所有權；單憑容量（capacity）並不足以識別配置器，也無法據此釋放緩衝區。這些欄位並不構成可攜式的外部 ABI。

- **環層級配置（`core/rings.toml`）：** `text.text`、`text.char` 與 `text.binary64`（IEEE 754 十進位至 binary64 解析）位於 **Ring 0（`primitive`）**，且 `Text` 會由 `core.prelude` 自動重新匯出。`core.text` 總覽模組連同 `format`、`regex`、`builder`、`case_fold`、`tagged_literals` 與 `numeric` 位於 **Ring 2（`data`）**。
- **掛載路徑：** `Text` 無需掛載即可使用；其他輔助函式可從 `core.text.{...}`、`core.text.prelude.*` 或特定子模組（`core.text.regex`、`core.text.builder`、`core.text.case_fold`、`core.text.numeric.*`）掛載。

### 選擇文字 API {#choosing-a-text-api}

| 需求 | API／子模組 | 原因 |
|---|---|---|
| 一般 UTF-8 字串 | `Text`（`core.prelude`） | 支援 `&mut` 就地變更、小型字串儲存與完整的 UTF-8 切片及迭代器 |
| 迴圈中的漸進式組裝 | `TextBuilder`（`core.text.builder`） | 預先配置的緩衝區，避免附加時的平方級重複配置 |
| 模式比對與擷取 | `Regex`（`core.text.regex`） | 與執行層級無關的純 Verum 正規表示式引擎 |
| 字串插值與自訂格式化 | `f"..."` / `core.text.format` | 編譯期格式化常值，加上 `Formatter`、進位轉換與 `Display`／`Debug` 輔助函式 |
| 不區分大小寫的 ASCII 比較 | `core.text.case_fold` | 相容 SQLite 的 ASCII `NOCASE` 大小寫摺疊與比較 |
| 任意精度數值字串 | `core.text.numeric.{bigint, decimal, rational}` | 精確整數（`BigInt`）、小數（`Decimal`、`BigDecimal`）與有理數 |

## 快速開始 {#quick-start}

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

### 轉換速覽 {#text-conversions}

| 來源 → 目標 | 慣用運算式 | 備註 |
|---|---|---|
| `Text` → `&Text` | `&s`（或 `&"literal"`） | 零複製借用；`&Text` 參數所必需 |
| `Text` → `&[Byte]` | `s.as_bytes()` | 不經配置的 UTF-8 位元組切片 |
| `&[Byte]` → `Result<Text, Utf8Error>` | `Text.from_utf8(bytes)` | 驗證 UTF-8 編碼 |
| 重複串接 → `Text` | `TextBuilder.with_capacity(n)` → `.push(&part)` → `.into_text()` | 避免迴圈中的平方級重複配置 |
| `Text` → `Int` / `Float` | `s.parse_int()` / `s.parse_float()` | 回傳 `Result` 的受檢查解析 |
| 任意精度整數 / 小數 | `core.text.numeric.{bigint, decimal}` | `BigInt`（`complete`）與 `Decimal` |

| 檔案 | 內容 | 狀態 |
|---|---|---|
| [`text.vr`](#text) | `Text` UTF-8 API、迭代器（`Chars`、`ByteIter`、`CharIndices`、`Lines`、`TextMatches`、`TextMatchIndices`）、`Utf8Error`、`Utf16Error` | **partial** — [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) |
| [`char.vr`](#char) | `Char` 分類、UTF-16 編碼、`CharPattern`、`GeneralCategory` | **partial** — [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) |
| [`format.vr`](#formatting-write) | `Formatter`、`FormatSpec`、`TextAlignment`、`Sign`、`FmtResult`、`DebugStruct`/`Tuple`/`List`/`Map`、`WriteError`/`WriteErrorKind`、`LowerHex`/`UpperHex`/`Binary`/`Octal`/`LowerExp`/`UpperExp`、`int_to_text`/`int_to_text_radix`、`print`/`println`/`eprint`/`eprintln`、`dbg`、`format_display`、`format_debug` | **stable** — [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) |
| [`regex.vr`](#regex) | `Regex`、`RegexError` — 以純 Verum 引擎（`regex_engine.vr`）實作的七項操作，與執行層級無關 | **stable** — [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) |
| [`tagged_literals.vr`](#tagged-literals) | `validate_json` / `validate_sql` / `validate_uri` 執行期驗證器 | **stable** — [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) |
| [`case_fold.vr`](#case-folded-comparison) | `fold_char_ascii` / `fold_byte_ascii` / `fold_text_ascii` / `compare_ascii_nocase` / `equal_ascii_nocase`（僅限 ASCII 的 SQLite `NOCASE`） | **stable** — [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) |
| [`builder.vr`](#textbuilder) | `TextBuilder` — 漸進式字串建構 | **stable** — [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) |
| [`numeric/`](#numeric-text-representations) | `Decimal`、`BigInt`、`BigDecimal`、`Rational`、`modular` | **stable / partial**（`BigInt`、`modular`、`Rational` 為 stable；`Decimal`、`BigDecimal` 為 partial） — [core-tests/text/numeric](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric) |

狀態詞彙——與一致性清冊（`core-tests/INVENTORY.md`）共用；上方及[一致性與已知限制](#conformance-defects)中的每個模組列皆直接連結至其一致性測試套件資料夾：

| 狀態 | 意義 |
|---|---|
| **complete** | 涵蓋 **stable** 的所有要求，加上一致性清冊為最高評級所設定的涵蓋門檻：以性質測試（property test）釘選代數定律、驗證跨標準程式庫整合，且模組的稽核發現均已落地或完成分派。當上述條件皆到位時，**stable** 模組才會晉升為 **complete**——兩者並非同義詞。 |
| **stable** | 每個公開方法皆通過一致性測試。代數定律已由窮舉或大範圍性質測試釘選。跨標準程式庫整合已獲驗證。直譯器與 AOT 在所有測試上結果一致。可安全用於正式環境。 |
| **partial** | 公開 API 的子集已通過一致性測試且穩定。其餘部分則在 `regression_test.vr` 中透過標記 `@ignore` 的測試來釘選阻礙涵蓋率的具體缺陷。未標記忽略的 API 介面皆可安全使用；其餘部分則於各模組的「一致性與已知限制」下說明。 |
| **regression-only** | 模組受限於上游標準程式庫或語言層級的缺陷。公開 API 測試尚未通過——僅存在 `@ignore` 迴歸測試以鎖定錯誤型態。在晉升前請避免於正式環境中使用。 |
| **undocumented** | 本參考文件中的說明具有權威性，但該模組尚未納入 `core-tests/` 一致性測試套件。目前頁面為依據原始碼整理的最佳近似快照，可能與執行期行為有所落差。 |
| **unverified** | 一致性測試套件尚未針對此模組執行，因此該列上的任何狀態皆非實測結果。此狀態與 **undocumented** 不同：該模組**確實**已納入 `core-tests/`，但自開始要求實測紀錄的活性檢查（liveness check）以來，尚未錄得任何測試結果。 |

`Text` 實作了以下協定：`Clone`、`Drop`、`PartialEq`、`Eq`、`Ord`、`Hash`、`Default`、
`Length`、`Debug`、`Display`、`AsRef<[Byte]>`、`Unpin`、`Add`、`Add<&Text>`、
`AddAssign<Text>`、`AddAssign<&Text>`、`From<&Text>`、`From<Char>`、
`FromStr`（以及透過 `Text` 為每個基礎型別實作 `FromStr`）、`FromIterator<Char>`、
`Extend<Char>`、`Extend<Text>`。

---

## `Text` {#text}

### 建構 {#construction}

```verum
let s: Text = "hello";                 // 靜態常值（cap = 0）
let s2 = Text.new();                   // 空字串
let s3 = Text.with_capacity(64);       // 預先配置；len() == 0
let s4 = Text.try_with_capacity(1024); // 可失敗的對應版本
let s5 = Text.from_utf8(bytes)?;       // Result<Text, Utf8Error>
let s5a = Text.from_bytes(bytes)?;     // from_utf8 的別名（相容性別名）
let s6 = Text.from_utf8_lossy(bytes);  // 以 U+FFFD 取代格式錯誤的 UTF-8
let s7 = Text.from_utf16(units)?;      // Result<Text, Utf16Error>
let s8 = Text.from_utf16_lossy(units); // 對未配對代理字元使用 U+FFFD
let s9 = Text.from_char('A');          // 單一字元的 Text
let sa = Text.from_int(42);            // "42"
let sb = Text.from_float(3.14);        // "3.14"
let sc = Text.from_bool(true);         // "true"
let sd = f"x={x}, y={y + 1}";          // 格式化常值
```

### 長度與容量 {#length-capacity}

```verum
mount core.text.text.Text;

fn byte_extents(text: &Text) -> (Int, Int) {
    (text.len(), text.capacity())
}
```

`len()` 計算已初始化的 UTF-8 位元組數，包含內嵌的 NUL 位元組。
`char_count()` 計算 Unicode 純量值（scalar value）的數量。`as_bytes()` 借用已初始化的位元組切片。
剩餘空間（spare capacity）與結尾的 NUL 終止符不在該檢視範圍內。

#### 容量追蹤 {#capacity-tracking}

`capacity()` 是目前儲存空間可容納的位元組數。固定（常值）文字值回報其位元組長度。當 `n` 為正數時，`Text.with_capacity(n)` 會產生空文字，並至少預留 `n` 個位元組的空間；非正數的請求則會產生容量為零的空文字。

當附加資料超過預留容量時，會在同一個文字值上擴增空間。例如，將 `a` 與 `b` 的位元組推進 `Text.with_capacity(1)` 後，該值會等於 `"ab"`，且位元組長度為 2。

`Text.try_with_capacity(n)` 透過 `AllocError` 回報配置失敗。若加上終止符會導致溢位，它會在配置之前就回傳 `AllocError.CapacityOverflow { requested: n }`。`Text.with_capacity(n)` 則會在配置失敗時觸發 panic。

所有權複製（owned copy）會保留已初始化的位元組；剩餘空間屬於原本的特定緩衝區，若複本需要更多位元組的空間，請對該複本呼叫 `reserve`。

原生複製假設傳入的是存活且有效的 `Text` 記錄與後端緩衝區；它不會驗證任意的不安全指標。具備所有權的區域變數與參數會使用具型別的清理機制，其儲存空間所有權由進行配置的操作提供。對具備所有權的區域變數與記錄欄位重新賦值時，會釋放其先前的儲存空間；字串池中的常值位元組則維持共用。跨所有容器與例外離開路徑的完整回收機制目前尚未完全驗證。請參閱[複製所有權值](../language/references.md#copying-owned-values)。

### 索引（基於位元組與字元） {#indexing-byte-and-char-based}

```verum
s.byte_at(i)         -> Maybe<Byte>            // 原始位元組
s.char_at(byte_idx)  -> Maybe<Char>            // 始於 byte_idx 的字元
s.nth_char(n)        -> Maybe<Char>            // 第 n 個 Unicode 純量值
s.byte_index_of_char(n) -> Maybe<Int>          // 第 n 個字元的位元組偏移量
s.is_char_boundary(idx) -> Bool                // 安全的位元組分割點
```

`Text` **不支援**以字元為基準的索引——`s[i]` 在 UTF-8 上具有歧義，因此刻意不予提供。

### 疊代 {#iteration}

```verum
s.chars()         -> Chars         // Iterator<Char>
s.bytes()         -> ByteIter      // Iterator<Byte>
s.char_indices()  -> CharIndices   // Iterator<(Int, Char)>
s.lines()         -> Lines         // Iterator<Text>（以 '\n' 分割）
s.matches(pat)    -> TextMatches       // Iterator<Text>       — 請見下文
s.match_indices(pat) -> TextMatchIndices  // Iterator<(Int, Text)> — 請見下文
s.to_chars()     -> List<Char>     // 收集為清單的捷徑，會具體化配置
```

該清單依照來源順序包含每個 Unicode 純量值作為一個元素。例如，`"Aλ🙂".to_chars()` 會產生 `['A', 'λ', '🙂']`。空文字則產生空清單。

:::danger{title="matches 與 match_indices 在 Tier 0 會回傳空結果"}
經實測確認，這是會回傳錯誤答案而非當機的行為：

```verum
let hay = "abcabcabc";
hay.find(&"bc")                    // Some(1)
hay.contains(&"bc")                // true
for _ in hay.matches(&"bc") { … }  // 執行零次
```

手動驅動該疊代器會發現，第一次呼叫 `next()` 就直接回傳 `Maybe.None`，然而它內部執行的兩個步驟——先 `slice` 再 `find`——在同一支程式的呼叫端直接撰寫時都能成功。這會導致計算出現次數的呼叫端取得零並繼續往下執行。

在此問題修復前，請改用迴圈搭配 `find`，每次命中後手動推進偏移量。
:::

`lines`、`matches` 與 `match_indices` 產生的是具備所有權的 `Text`，而非 `&Text`——`Lines.next` 回傳的是 `Maybe<Text>`。每一行都是一次全新的記憶體配置，因此將大型檔案分割為行時，會付出相當於整份檔案大小的額外配置成本。接收者為 `&self`，在疊代器生命週期內會保持借用狀態；具備所有權的是疊代產出的**項目（items）**。

這四種核心疊代器型別（`Chars`、`ByteIter`、`CharIndices`、`Lines`）皆實作了 `Iterator`、`IntoIterator` 與 `FusedIterator`；`TextMatches` 與 `TextMatchIndices` 則實作了 `Iterator` 與 `IntoIterator`。

### 切片 {#slicing}

```verum
s.slice(start_byte, end_byte) -> Text          // 位元組範圍
s.substring(start_byte, end_byte) -> Text      // 位元組範圍（委派給 slice）
s.split_at(mid: Int) -> (Text, Text)           // 位元組分割
```

`slice(start_byte, end_byte)` 會同時驗證位元組範圍（`0 <= start <= end <= s.len()`）與兩端點的 UTF-8 字元邊界，若任一索引超出邊界或落在多位元組碼點內部則會觸發 panic：

```verum
fn main() {
    let s: Text = "hello";
    assert_eq(s.slice(1, 3), "el");
    assert_eq(s.slice(0, s.len()), "hello");
}
```

### 述詞 {#predicates}

```verum
s.starts_with(prefix: &Text) -> Bool
s.ends_with(suffix: &Text) -> Bool
s.contains(needle: &Text) -> Bool
s.contains_any(chars: &List<Char>) -> Bool
s.is_empty() -> Bool
s.is_ascii() -> Bool
s.is_numeric() -> Bool                 // 每個字元皆滿足 is_numeric
s.is_alphabetic() -> Bool              // 每個字元皆滿足 is_alphabetic
s.is_alphanumeric() -> Bool
s.is_whitespace() -> Bool              // 每個字元皆滿足 is_whitespace；"" → false
s.is_blank() -> Bool                   // 空字串或僅含空白字元
s.is_uppercase() -> Bool
s.is_lowercase() -> Bool
```

### 搜尋 {#searching}

```verum
s.find(needle: &Text) -> Maybe<Int>            // 第一個位元組索引（KMP）
s.rfind(needle: &Text) -> Maybe<Int>           // 最後一個位元組索引
s.find_char(ch: Char) -> Maybe<Int>            // 字元的第一個位元組位置
s.index_of(needle: &Text) -> Maybe<Int>        // find 的別名
s.index_of_any(chars: &List<Char>) -> Maybe<Int>
s.count(needle: &Text) -> Int                  // 不重疊的出現次數
s.count_matches(pattern: &Text) -> Int         // count 的別名
```

### 分割 {#splitting}

```verum
s.split(sep: &Text) -> List<Text>
s.splitn(n: Int, sep: &Text) -> List<Text>
s.rsplit(sep: &Text) -> List<Text>        // 由右至左排列片段
s.rsplitn(n: Int, sep: &Text) -> List<Text> // 由右至左；未分割的餘數為最後一個元素
s.split_whitespace() -> List<Text>
s.split_ascii_whitespace() -> List<Text>
s.split_inclusive(sep: &Text) -> List<Text>    // 保留分隔符號
s.split_once(sep: &Text) -> Maybe<(Text, Text)>
s.rsplit_once(sep: &Text) -> Maybe<(Text, Text)>
s.words() -> List<Text>                        // split_whitespace 的別名
s.lines() -> Lines
```

> **`rsplit` 順序合約。**
> `"a,b,c".rsplit(&",")` → `["c", "b", "a"]`，且
> `"a,b,c,d".rsplitn(2, &",")` → `["d", "a,b,c"]`——採用業界標準的由右至左順序，
> 由 `core-tests/text/text/regression_test.vr` 中的 `regression_z_rsplit*` 控制項釘選。

### 修剪與剝除 {#trimming-stripping}

```verum
s.trim() -> Text
s.trim_start() -> Text
s.trim_end() -> Text
s.trim_matches(pattern: &Text) -> Text
s.trim_start_matches(pattern: &Text) -> Text
s.trim_end_matches(pattern: &Text) -> Text
s.trim_matches_char(ch: Char) -> Text          // 單一 Char，無需配置 1 字元的 Text
s.trim_start_matches_char(ch: Char) -> Text
s.trim_end_matches_char(ch: Char) -> Text
s.strip_prefix(prefix: &Text) -> Maybe<Text>   // 符合時回傳 Some(rest)，否則回傳 None
s.strip_suffix(suffix: &Text) -> Maybe<Text>
s.remove_prefix(prefix: &Text) -> Text         // 符合時回傳 rest，否則回傳 self
s.remove_suffix(suffix: &Text) -> Text
```

### 大小寫轉換 {#case-conversion}

```verum
s.to_uppercase() -> Text                       // 完整 Unicode
s.to_lowercase() -> Text
s.to_upper() -> Text                           // 別名
s.to_lower() -> Text
s.to_ascii_uppercase() -> Text                 // 較快；僅限 ASCII
s.to_ascii_lowercase() -> Text
s.capitalize() -> Text                         // 首字元轉大寫
s.to_title_case() -> Text                      // 每個單字首字母大寫
s.swapcase() -> Text                           // 大寫↔小寫互換
s.eq_ignore_case(other: &Text) -> Bool

s.make_ascii_uppercase()                       // 就地轉換，&mut self
s.make_ascii_lowercase()
```

> **就地大小寫轉換。** `make_ascii_*` 實作為重建並指派（`*self = self.to_ascii_*()`），對於所有 `Text` 儲存形式（SSO 內嵌值、靜態常值、堆積記錄）皆正確無誤。測試涵蓋範圍透過 `regression_z_make_ascii_*` 區分每一種表示類別（每個類別皆設有一個防線測試）。

### 取代 {#replacement}

`Text.replace` 會由左至右搜尋並跳過每次比對到的區段。例如，`"ababa".replace(&"aba", &"X")` 會回傳 `"Xba"`。空模式（empty pattern）會保留原始輸入。若配置器拒絕取代後文字的大小，該呼叫會引發配置 panic。

```verum
s.replace(pattern: &Text, replacement: &Text) -> Text       // 所有符合項目
s.replacen(pattern: &Text, replacement: &Text, count: Int) -> Text
s.replace_range(start: Int, end: Int, replacement: &Text)   // &mut self
s.remove_matches(pattern: &Text)                            // &mut self
```

### 就地變更（`&mut self`） {#mutation-mut-self}

| | |
|---|---|
| `s.push(ch: Char)` |  |
| `s.push_int(n: Int)` | 將帶正負號的十進位數字附加至目前緩衝區。 |
| `s.push_byte(b: Byte)` | 假設處於有效的 UTF-8 上下文中 |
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

### 填補與置中 {#padding-centering}

`pad_left`、`pad_right` 與 `pad_center` 以 Unicode 純量值計算寬度。每個填補位置容納一個完整的 `Char`。將 `é7` 向左填補 `界` 至寬度 4 會產生 `界界é7`。

```verum
s.pad_left(width: Int, fill: Char) -> Text     // 靠右對齊，左側填補
s.pad_right(width: Int, fill: Char) -> Text    // 靠左對齊，右側填補
s.pad_start(width: Int, fill: Char) -> Text    // pad_left 的別名
s.pad_end(width: Int, fill: Char) -> Text      // pad_right 的別名
s.center(width: Int, fill: Char) -> Text
s.zfill(width: Int) -> Text                    // 數值前補零
s.expand_tabs(tab_size: Int) -> Text           // '\t' → tab_size 個空白
```

### 串接／連接／重複／反轉 {#concat-join-repeat-reverse}

```verum
s.concat(other: &Text) -> Text
Text.join(parts: &[Text], sep: &Text) -> Text
s.repeat(n: Int) -> Text
s.reverse() -> Text                            // 依 Unicode 純量值反轉
```

### 解析與轉換 {#parsing-conversion}

```verum
s.parse_int() -> Result<Int, ParseError>
s.parse_int_radix(radix: Int) -> Result<Int, ParseError>
s.parse_float() -> Result<Float, ParseError>
s.parse_bool() -> Result<Bool, ParseError>

s.try_to_int() -> Maybe<Int>
s.try_to_float() -> Maybe<Float>
s.to_int() -> Int                              // 無效時觸發 panic
s.to_float() -> Float

s.into_bytes() -> List<Byte>                   // 消耗所有權
s.encode_utf16() -> List<Int>
```

`parse_float()` 接受完整的帶正負號十進位數，可包含選用的小數點與指數。它會四捨五入至最接近的 binary64 值，在精確中點時選擇偶數有效數（even significand）。例如，`"0.75"` 會被精確表示，而 `"5e-324"` 會四捨五入為最小的正次正規數（subnormal）。超出溢位門檻的值會四捨五入為帶正負號的無窮大。

`to_float()` 會在略過前導空白後讀取十進位前綴。例如，`"  +.75tail".to_float()` 會回傳 `0.75`。相同的輸入在 `parse_float()` 下則會回傳 `ParseError`。

`FromStr` 已為以下型別實作：`Int`、`Int8`、`Int16`、`Int32`、`Int128`、`UInt8`、`UInt16`、`UInt32`、`UInt64`、`UInt128`、`Float`、`Float32`、`Bool` 與 `Text` 本身（`Int64`/`ISize`、`USize` 與 `Float64` 透過其協定一致性（protocol-coherence）別名 `Int`、`UInt64` 與 `Float` 繼承 `FromStr`）。

### 建構（漸進式） {#building-incremental}

```verum
let mut s = Text.with_capacity(128);
s.push_str(&"hello ");
s.push('w');
s.push_str(&"orld");
s += "!";                                      // 透過 AddAssign

// 大量串接：建議改用 TextBuilder（見下文）
```

### 常見陷阱 {#pitfalls}

- **位元組索引 ≠ 字元索引** — `s.find(&"…") -> Maybe<Int>` 回傳的是位元組偏移量。若要依字元偏移量切片，請搭配 `byte_index_of_char` 或 `char_indices()`。
- **常值儲存空間是共用的** — `truncate` 在縮短由常值支援的值之前，會先建立具備所有權的儲存空間。它會保留 UTF-8 字元邊界並拒絕負長度。`clear` 使用相同的截斷操作。
- **在可變 Text 上插入／彈出** — 涉及對 `&mut Char` 解參考的字元插入與移除方法，在某些分派路徑上有已知限制；在漸進式建構字串時，建議優先使用 `TextBuilder` 或基於切片的建構方式。

### 錯誤型別 {#error-types}

```verum
public type Utf8Error  is { public valid_up_to: Int }; // 實作 Display、Debug、Eq
public type Utf16Error is { index: Int };              // 實作 Display、Debug、Eq
public type ParseError is { public message: Text };    // 實作 Display、Debug、Eq
```

---

## `Char` {#char}

`Char` 是一個 Unicode 純量值（最高至 `U+10FFFF`，不包含代理字元區段）。

### ASCII 分類 {#ascii-classification}

```verum
c.is_ascii()                c.is_ascii_alphabetic()    c.is_ascii_uppercase()
c.is_ascii_lowercase()      c.is_ascii_digit()         c.is_ascii_hexdigit()
c.is_ascii_alphanumeric()   c.is_ascii_whitespace()    c.is_ascii_control()
c.is_ascii_punctuation()    c.is_ascii_graphic()
```

### Unicode 分類 {#unicode-classification}

```verum
c.is_alphabetic()      c.is_numeric()      c.is_alphanumeric()
c.is_whitespace()      c.is_control()
c.is_uppercase()       c.is_lowercase()
c.is_digit(radix)
c.is_valid_unicode()
```

### 轉換 {#conversion}

```verum
c.to_ascii_uppercase()       c.to_ascii_lowercase()
c.to_uppercase()             c.to_lowercase()                   // 完整 Unicode
c.make_ascii_uppercase()                                        // &mut self，就地轉換
c.make_ascii_lowercase()
c.eq_ignore_ascii_case(other: &Char) -> Bool

c.to_digit(radix: Int) -> Maybe<Int>
Char.from_digit(digit: Int, radix: Int) -> Maybe<Char>
```

### UTF-8／UTF-16 編碼 {#utf-8-utf-16-encoding}

```verum
c.len_utf8() -> Int                  // 1、2、3 或 4
c.len_utf16() -> Int                 // 1 或 2
c.encode_utf8(buf: &mut [Byte]) -> Int      // 回傳寫入的位元組數
c.encode_utf16(buf: &mut [Int])  -> Int     // 回傳寫入的字碼單元數
```

### Unicode 類別 {#unicode-categories}

```verum
c.general_category() -> GeneralCategory
c.escape_debug() -> Text
c.escape_unicode() -> Text
c.escape_default() -> Text
```

### `GeneralCategory` {#generalcategory}

`Char.general_category()` 會回傳 Unicode 17.0 所定義的 30 個類別之一。例如，`'ǅ'` 是首字母大寫字母（`GeneralCategory.Lt`），而 `'Ⅻ'` 是字母數字（`GeneralCategory.Nl`）。`Cs` 類別則描述代理碼位（surrogate code point），其位於有效 `Char` 值的範圍之外。[Unicode General_Category 資料](https://www.unicode.org/Public/17.0.0/ucd/extracted/DerivedGeneralCategory.txt)

```verum
type GeneralCategory is
    | Lu | Ll | Lt | Lm | Lo                      // 字母（Letter）
    | Mn | Mc | Me                                // 標記（Mark）
    | Nd | Nl | No                                // 數字（Number）
    | Pc | Pd | Ps | Pe | Pi | Pf | Po            // 標點（Punctuation）
    | Sm | Sc | Sk | So                           // 符號（Symbol）
    | Zs | Zl | Zp                                // 分隔符（Separator）
    | Cc | Cf | Cs | Co | Cn;                     // 其他（Other）
```

群組述詞（`public pure fn`）：`is_letter()`、`is_mark()`、`is_number()`、
`is_punctuation()`、`is_symbol()`、`is_separator()`、`is_other()`。
實作了 `Debug`。

### `CharPattern` — 字元述詞協定 {#charpattern-character-predicate-protocol}

`CharPattern` 由 `Char`（比對自身）、`fn(Char) -> Bool`（任意述詞）、`AnyChar`（由 `char_any_of(&[c1, c2, ...])` 建構）與 `CharRange`（由 `char_range(start, end)` 建構）實作。

```verum
type AnyChar is { chars: &[Char] };
type CharRange is { start: Char, end: Char };

public fn char_any_of(chars: &[Char]) -> AnyChar;
public fn any_of(chars: &[Char]) -> AnyChar;        // 別名
public fn char_range(start: Char, end: Char) -> CharRange;

pattern.matches(c: Char) -> Bool

// 使用 CharPattern 測試個別字元：
let ws = char_any_of(&[' ', '\t', '\n']);
assert(ws.matches('\t'));

// Text.trim_matches 接受 &Text；單一 Char 請改用 trim_matches_char：
let clean = "---hello---".trim_matches(&"-");
let trimmed = "///path///".trim_matches_char('/');
```

---

## 格式化字串 — `f"..."` {#format-strings-f}

```verum
let msg = f"x = {x}, y = {y + 1}";
let deb = f"{value:?}";                  // Debug 格式
let hex = f"{byte:02X}";                 // 2 位大寫十六進位
let pct = f"{ratio:.2%}";                // 兩位小數百分比
let pad = f"{name:>20}";                 // 靠右對齊，寬度 20
let lz  = f"{n:05}";                     // 補零至寬度 5
```

### 格式指定元文法 {#format-specifier-grammar}

```
[fill][align][sign][#][0][width][.precision][type]
```

| 欄位 | 值 |
|---|---|
| `fill` | 任意字元（預設：空白） |
| `align` | `<` 靠左、`>` 靠右、`^` 置中 |
| `sign` | `+` 總是顯示符號、`-` 僅負數顯示（預設）、空白字元表示正數前導空白 |
| `#` | 替代形式（十六進位為 `0x`、二進位為 `0b` 等） |
| `0` | 對數值進行補零 |
| `width` | 整數；或 `*` 以從下一個引數讀取 |
| `precision` | 整數；控制浮點數位數或字串截斷長度 |
| `type` | `?` Debug、`x`/`X` 十六進位、`o` 八進位、`b` 二進位、`e`/`E` 科學記號、`%` 百分比 |

### 範例 {#examples}

```verum
f"{123:+}"         // "+123"
f"{-5:+}"          // "-5"
f"{0xFF:#x}"       // "0xff"
f"{0xFF:#X}"       // "0xFF"
f"{255:08b}"       // "11111111"
f"{3.14159:.3}"    // "3.142"
f"{0.85:.1%}"      // "85.0%"
f"{42:>10}"        // "        42"
f"{name:.5}"       // 截斷至 5 個字元
```

---

## 格式化 {#formatting-write}

:::note{title="位元組接收槽 Write 協定"}
`core.text.format` 並未定義獨立的 `Write` 協定——[`core.io.protocols.Write`](/zh-tw/docs/stdlib/io) 是整個標準程式庫中唯一的位元組接收槽（byte-sink）協定。`core.text.format` 提供 `WriteError` / `WriteErrorKind`、從 `core.base.protocols` 重新匯出標準格式化型別，並定義特化的數值格式化協定與列印輔助函式。
:::

### `WriteError` 與 `WriteErrorKind` {#writeerror-writeerrorkind}

```verum
public type WriteError      is { public kind: WriteErrorKind };
public type WriteErrorKind  is Io | BufferFull | Encoding;

implement WriteError {
    public fn io()           -> WriteError;
    public fn buffer_full()  -> WriteError;
}
```

`WriteError.io()` 與 `WriteError.buffer_full()` 為公開建構函式。
`WriteErrorKind` 與 `WriteError` 皆實作 `PartialEq`、`Eq`、`Display` 與 `Debug`。

### `TextAlignment`／`Sign` {#textalignment-sign}

```verum
public type TextAlignment is Left | Center | Right;       // 預設 Left
public type Sign is Minus | Plus | Space;                 // 預設 Minus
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

| 操作 | 結果 |
|---|---|
| `FormatSpec.new()`、`FormatSpec.default()` | 靠左對齊、空白填補、負數顯示負號，以及十進位整數輸出。 |
| `spec.with_width(w)` | 設定最小欄位寬度。 |
| `spec.with_precision(p)` | 設定精確度。 |
| `spec.with_align(a)` | 選擇靠左、靠右或置中對齊。 |
| `spec.with_fill(c)` | 選擇填補字元。 |
| `spec.zero_padded()` | 選擇靠右對齊與補零。 |
| `spec.with_type(t)` | 以 `'b'`、`'o'`、`'x'` 或 `'X'` 選擇整數進位制。 |
| `spec.alternate_form()` | 包含進位制前綴，即使數值為零亦然。 |

每個建構器方法都會回傳更新後的格式規格。例如，使用 `FormatSpec.new().with_type('x').alternate_form()` 的格式化器會為零寫出 `0x0`，並為 `Int.MIN` 寫出 `-0x8000000000000000`。

### `Formatter`／`TextFormatter` {#formatter-textformatter}

每個 `Display`／`Debug` 實作中的接收者（`TextFormatter` 是 `Formatter` 的別名，定義於 `core.base.protocols` 並由 `core.text.format` 重新匯出）。`Formatter` 提供固有寫入方法（`write_str`、`write_char`、`write_bytes`、`write_int`、`write_float`）、格式規格存取子（`width`、`precision`、`align`、`fill`、`alternate`），以及結構化除錯建構器（`debug`、`debug_struct`、`debug_tuple`、`debug_list`、`debug_map`）。

```verum
implement Display for Point {
    fn fmt(&self, f: &mut Formatter) -> FmtResult {
        f.write_str(&f"({self.x}, {self.y})")
    }
}
```

### 特化格式化協定 {#specialized-formatting-protocols}

`core.text.format` 為替代的數值表示法定義了六個特化格式化協定：

| 協定 | 格式規格 | 方法 | 內建實作 |
|---|---|---|---|
| `LowerHex` | `{:x}` | `fn fmt_lower_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `UpperHex` | `{:X}` | `fn fmt_upper_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Binary` | `{:b}` | `fn fmt_binary(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Octal` | `{:o}` | `fn fmt_octal(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `LowerExp` | `{:e}` | `fn fmt_lower_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |
| `UpperExp` | `{:E}` | `fn fmt_upper_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |

`core.text.format` 中的便利格式化函式：

```verum
int_to_text(n: Int) -> Text                      // 十進位；安全處理 Int.MIN
int_to_text_radix(n: Int, radix: Int) -> Text    // 進位制 2..=36，小寫數字
format_hex(value: &Int) -> Text
format_binary(value: &Int) -> Text
format_octal(value: &Int) -> Text
format_lower_exp(value: &Float) -> Text          // 預設精度 6
format_upper_exp(value: &Float) -> Text          // 預設精度 6
```

### 除錯輔助工具 {#debug-helpers}

建構器會借用其輸出目標，直到格式化完成。對結構或元組使用 `field`，對清單或映射使用 `entry`，並呼叫 `finish()` 寫出表示結果。成員順序即為您加入值的順序。

| 建構器 | 成員 | 輸出範例 |
|---|---|---|
| `DebugStruct` | 具標籤的欄位 | `Rect { x: 12, y: 7 }` |
| `DebugTuple` | 位置欄位 | `Pair(12, 7)` |
| `DebugList` | 值 | `[start, a, bc]` |
| `DebugMap` | 鍵／值對 | `{left: 1, right: 2}` |

例如，函式可接收一個可變的元組建構器，並透過各自的 `Debug` 實作來格式化兩個座標。

```verum
mount core.base.protocols.{Formatter, FormatError};
mount core.text.format.DebugTuple;

fn pair_fields(fields: &mut DebugTuple, first: &Int, second: &Int) -> Result<(), FormatError> {
    fields.field(first).field(second).finish()
}
```

以 `let mut fields = out.debug_tuple("Pair")` 建立建構器，接著將 `&mut fields` 與兩個座標傳入 `pair_fields`。

`DebugList.entries` 接受項目實作 `Debug` 的 `Iterator`。映射建構器會先格式化每個鍵，再格式化其值。當某個成員回傳 `FormatError` 時，建構器會保留該錯誤、略過後續成員，並於 `finish()` 時回傳該錯誤。目標緩衝區會保留其先前的文字內容。若成功，目標格式化器會將其作用中的格式規格套用至所寫出的每一個元件。

### 列印函式（需要 `[IO]`） {#print-functions-require-io}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)

format_debug<T: Debug>(value: &T) -> Text             // 純函式
format_debug_text(s: &Text) -> Text                   // 純函式；帶引號與跳脫的 Text
format_display<T: Display>(value: &T) -> Text         // 純函式
dbg<T: Debug>(value: T) -> T                          // 列印至 stderr，並原樣回傳值
```

`FmtResult` 即 `Result<(), FormatError>`——這是 `Display.fmt` 與 `Debug.fmt_debug` 的標準回傳型別。

### 模組常數與 `core.text.prelude` {#module-constants-and-core-text-prelude}

定義於 `core/text/mod.vr`：

```verum
public const SSO_CAPACITY: Int = 23;                // 行內小型字串位元組容量
public const MAX_UTF8_BYTES: Int = 4;               // 每個 Char 的最大 UTF-8 位元組數
public const REPLACEMENT_CHARACTER: Char = '\u{FFFD}';
```

對於大量進行格式化與 stdout/stderr 輸出的檔案，`mount core.text.prelude.*;` 可一次將 `Text`、`Chars`、`print`、`println`、`eprint`、`eprintln`、`dbg`、`Formatter` 與 `FormatSpec` 帶入作用域。

---

## 正規表示式（Regex） {#regex}

`Regex.new(pattern)` 會將模式編譯一次，並回傳 `Result<Regex, RegexError>`。解析錯誤會回報停止解析的位元組偏移量。可保留該 `Regex` 值，以搜尋多個文字或對同一個文字套用多種操作。

| 方法 | 結果 | 意義 |
|--------|--------|---------|
| `is_match(text)` | `Bool` | 是否存在符合項目 |
| `find(text)` | `Maybe<Text>` | 第一個符合項目 |
| `find_all(text)` | `List<Text>` | 所有不重疊的符合項目 |
| `replace(text, replacement)` | `Text` | 取代第一個符合項目 |
| `replace_all(text, replacement)` | `Text` | 取代每一個符合項目 |
| `split(text)` | `List<Text>` | 符合項目之間的文字區段 |
| `captures(text)` | `Maybe<List<Text>>` | 完整符合項目後接編號擷取群組 |
| `as_str()` | `Text` | 原始模式字串 |

### 引擎 {#engine}

所有七種比對操作皆借用同一份已編譯的程式。[比對器以 Verum 撰寫](https://github.com/verum-lang/verum/blob/main/core/text/regex_engine.vr)。

此比對器支援以下語法結構：

| 功能 | 備註 |
|---------|-------|
| 字面字元、`\.` `\$` `\\` `\n` `\t` `\r` | 跳脫後的字面字元 |
| `[a-z]`、`[^…]` | 字元範圍與字元類別內的跳脫序列 |
| `\d \w \s` / `\D \W \S` | ASCII 語意 |
| `.` | 除 `\n` 以外的任意位元組 |
| `*` `+` `?` `{m}` `{m,}` `{m,n}` | 貪婪比對，適用於包含群組在內的任何原子項目 |
| `(…)` | 位置擷取群組；帶量詞的群組會使用最後一次重複的擷取結果 |
| `a\|b`（頂層與群組內） | 由左至右優先選擇（leftmost-first alternation） |
| `^` `$` | 錨點 |

此比對器採用回溯（backtracking）演算法。具歧義的重複量詞可能會在輸入長度上花費指數時間。

### 取代語法 {#replacement-syntax}

兩種取代方法皆將 `$0` 視為完整符合項目、將 `$1`、`$2` 與後續編號視為擷取群組，並將 `$$` 視為單一字面錢字號。它們會消耗群組編號中所有連續的十進位數字。缺少或未參與比對的群組會貢獻空字串。緊接一般文字的錢字號（例如 `$x`）則保持為字面文字。

### 擷取群組 {#capture-groups}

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

未參與比對的群組會貢獻空字串。

---

## 標籤常值 {#tagged-literals}

標籤字串常值的編譯期與執行期驗證器。
已識別的標籤（每個皆會編譯為一個 `validate_<tag>(literal_text)` 執行期檢查；回傳 `false` 時觸發 panic）：

```verum
json#"{ \"x\": 1 }"                            // → JsonValue
sql#"""SELECT * FROM users WHERE id = ${id}""" // → SqlQuery
html#"""<div>${content}</div>"""               // → Html（預設跳脫）
url#"https://example.com/search?q=${q}"        // → Url（URL 編碼）
yaml#"..."   toml#"..."   xml#"..."
rx#"..."     re#"..."     // Regex
```

### 執行期驗證器 {#runtime-validators}

```verum
public fn validate_json(s: Text) -> Bool   // 必須以 { } / [ ] / " " 開頭與結尾
public fn validate_sql(s: Text)  -> Bool   // 必須以 SELECT/INSERT/UPDATE/DELETE/CREATE/DROP/ALTER/WITH 開頭（不區分大小寫）；
public fn validate_uri(s: Text)  -> Bool   // 必須包含 ://；
```

這些驗證器屬於**結構形狀**檢查，並非完整的解析器——它們會拒絕明顯格式錯誤的輸入，但並不保證語法完全有效。若需完整驗證，請將該值送入專用解析器（`json.parse(&t)`、`sql.parse(&t)` 等）。

未知的標籤可透過 `@meta_macro` 由使用者自行定義——請參閱[元程式設計](/zh-tw/docs/language/meta/overview)。

---

## `TextBuilder` {#textbuilder}

無須反覆配置記憶體的漸進式文字建構。底層由單一可成長的 `Text` 緩衝區支援；每位元組的均攤成本為 O(1)。

```verum
let mut b = TextBuilder.new();
b.push(&"hello ");
b.push_char('w');
b.push(&"orld");
b.push_line(&"!");                       // 附加 '\n'

let s = b.build();                       // 複製緩衝區（建構器可重複使用）
let s2 = b.into_text();                  // 消耗建構器
```

### API {#api}

```verum
TextBuilder.new()                          -> TextBuilder
TextBuilder.with_capacity(cap: Int)        -> TextBuilder
TextBuilder.default()                      -> TextBuilder

b.push(text: &Text)                        // &mut self
b.push_char(ch: Char)
b.push_byte(b: Byte)
b.push_line(text: &Text)                   // 附加 text + '\n'
b.clear()
b.len()       -> Int
b.is_empty()  -> Bool
b.build()     -> Text                      // 複製
b.into_text() -> Text                      // 消耗
b.clone()     -> TextBuilder
```

實作了 `Debug`、`Display`、`Clone`、`Default`、`Length`。

---

## 大小寫摺疊比較 {#case-folded-comparison}

ASCII 子集的大小寫摺疊——符合 SQLite 文件所定義的 `NOCASE` 定序（collation）語意。非 ASCII 位元組會原封不動地通過；若需要完整的 Unicode 大小寫摺疊（`CaseFolding.txt`，狀態 = C+S+T），請選擇引入 `cog.verum.collation-icu` 套件。

```verum
mount core.text.case_fold.{
    fold_char_ascii, fold_byte_ascii, fold_text_ascii,
    compare_ascii_nocase, equal_ascii_nocase,
};

// 摺疊
let lower: Char = fold_char_ascii('A'.into());          // 'a'
let lb: Byte    = fold_byte_ascii(0x41 as Byte);        // 0x61
let ls: Text    = fold_text_ascii(&"Hello");     // "hello"

// 比較 — 不進行配置；逐位元組不區分大小寫
let cmp: Ordering = compare_ascii_nocase(&a, &b);
let eq:  Bool     = equal_ascii_nocase(&a, &b);
```

| 函式 | 行為 |
|----------|-----------|
| `fold_char_ascii(c)` | `A..Z` → `a..z`；其餘維持不變 |
| `fold_byte_ascii(b)` | 位元組變體 — 呼叫端需預先確認為 ASCII（`b < 0x80`） |
| `fold_text_ascii(s)` | 整段字串轉為 ASCII 小寫；非 ASCII 字元保持不動 |
| `compare_ascii_nocase(a, b)` | `Ordering` — 依摺疊後位元組進行字典序比較 |
| `equal_ascii_nocase(a, b)` | 布林相等性比較，具提前結束最佳化 |

供 `core.database.sqlite.native.l2_record.collation.NOCASE` 使用，這也是原生 SQLite 移植版開箱即提供的定序方式。

---

## 數值文字表示法 {#numeric-text-representations}

`core.text.numeric` 底下有五個子模組（完整參考請參閱 [`core.text.numeric`](./decimal.md)）：

| 模組 | 型別 | 用途 |
|---|---|---|
| `decimal` | `Decimal` *（私有 `coefficient`、`scale`）* | 定點數（小數位數 0..=18，64 位元有號 `Int` 係數）。PG `NUMERIC` 編解碼器。金融運算負載。 |
| `bigint` | `BigInt { public sign: Bool, public digits: List<Int> }` | 任意精度帶符號整數（以 `10^9` 為基底的區塊，小端序）。 |
| `bigdecimal` | `BigDecimal` *（私有 `coefficient`、`scale`）* | 使用 BigInt 係數的 Decimal 姊妹型別。小數位數最高可達 1024。 |
| `rational` | `Rational` *（私有 `numerator`、`denominator`）* | 以標準約分形式（歐幾里得最大公因數）表示的精確有理數算術。 |
| `modular` | （自由函式） | gcd、lcm、ext_gcd、mod_pow、mod_inverse、mod_sqrt、is_probable_prime、crt、crt2 |

`core.text.numeric` 整體的標準協定涵蓋範圍：

- `Decimal` 實作 `Clone`、`Copy`、`Display`、`Debug`、`PartialEq`、`Eq` 與 `Ord`。
- `RoundingMode` 實作 `Clone`、`Copy`、`Display`、`Debug`、`PartialEq` 與 `Eq`。
- `BigInt`、`BigDecimal` 與 `Rational` 各自實作 `Clone`、`Display`、`Debug`、`PartialEq`、`Eq` 與 `Ord`。
- 全部五個錯誤型別（`DecimalError`、`BigIntError`、`BigDecimalError`、`RationalError`、`ModularError`）皆實作 `Clone`、`Display`、`Debug`、`PartialEq` 與 `Eq`。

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

`MAX_SCALE = 18`。`RoundingMode` 為 `HalfEven | HalfUp | HalfDown | Truncate`。

`DecimalError` 為以下變體之一：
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

常數：`BIGINT_BASE = 10^9`，`BIGINT_DIGITS_PER_CHUNK = 9`。
乘法採用傳統直式演算法 O(N×M)；除法則使用 Knuth Algorithm D。

### `BigDecimal` {#bigdecimal}

介面與 `Decimal` 相同，但採用 `BigInt` 係數。`MAX_SCALE_BIG = 1024`。

### `Rational` {#rational}

精確有理數算術。始終維持標準約分形式（經過 gcd 約分）。API 包含 `add` / `sub` / `mul` / `div` / `reciprocal` 以及 `parse_rational`。

### `modular` {#modular}

針對 `BigInt` 的數論自由函式：

```verum
gcd(a: &BigInt, b: &BigInt) -> BigInt
lcm(a: &BigInt, b: &BigInt) -> BigInt
ext_gcd(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)   // (g, x, y)，滿足 a*x + b*y = g
mod_pow(base: &BigInt, exp: &BigInt, modulus: &BigInt) -> Result<BigInt, ModularError>
mod_inverse(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>
mod_sqrt(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>
is_probable_prime(n: &BigInt, witnesses: &List<BigInt>) -> Bool
crt(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>
crt2(r1: &BigInt, m1: &BigInt, r2: &BigInt, m2: &BigInt) -> Result<BigInt, ModularError>
```

---

## 實作註記 {#implementation-notes}

- **儲存機制**：直譯器最多可將六個 UTF-8 位元組直接編碼於數值中；較長的字串則使用描述元與位元組儲存空間。原生執行期有獨立的表示法；兩者的配置皆不屬於可攜式的原始碼層級 ABI。
- **UTF-8 解碼。** 失敗時，`from_utf8` 會回傳一個 `Utf8Error`，其 `valid_up_to()` 給出有效前綴的位元組長度。`from_utf8_lossy` 會為格式錯誤序列中的每一個最大子段（maximal subpart）輸出一個 `U+FFFD`。例如，`E2 82 41` 會解碼為 `�A`，而 `FF FF` 會解碼為 `��`。公開的 `push_byte` 方法預期呼叫端會自行維持有效的 UTF-8 編碼；任意位元組輸入請改用位元組集合。
  [Unicode 標準，§3.9](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/)
- **`&Text` 與 `Text`**：`&Text` 是借用形式（傳遞成本低）；`Text` 則具備所有權。像 `AsRef<Text>` 這類協定讓大多數 API 皆可同時接受兩者。
- **串接成本**：`s + &t` 會配置一個新的 `Text`。進行大量字串建構時，請改用 `TextBuilder`。

## 範例 — 詞頻計數器 {#example-word-frequency-counter}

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

## 一致性與已知限制 {#conformance-defects}

`core-tests/text/` 測試套件針對每一個子模組釘選了合約：

| 子模組 | 狀態 | 一致性測試套件與目前備註 |
|---|---|---|
| `text/text` | **partial** | [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) — 在 AOT 使用者程式碼中，針對 `core.text.ParseError` 與 `core.cli.error.ParseError` 的掛載作用域名稱消歧義仍有限制。 |
| `text/char` | **partial** | [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) — 核心 Unicode 分類與編碼在直譯器下皆可通過；少數邊緣案例的迴歸問題仍在追蹤中。 |
| `text/case_fold` | **stable** | [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) — 僅限 ASCII 的大小寫摺疊（SQLite `NOCASE` 語意；非 ASCII 位元組原封不動通過）在直譯器下通過。 |
| `text/builder` | **stable** | [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) — 漸進式文字建構在直譯器下通過。 |
| `text/format` | **stable** | [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) — 對 `&Primitive` 格式化輔助函式使用明確的區域解參考繫結（見下文）。 |
| `text/regex` | **stable** | [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) — 純 Verum 正規表示式編譯、搜尋、擷取、分割與取代在直譯器下通過。 |
| `text/tagged_literals` | **stable** | [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) — JSON、SQL 與 URI 標籤常值的結構驗證器在直譯器下通過。 |
| `text/numeric/decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) — 算術取負號及相依操作仍為部分支援。 |
| `text/numeric/bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) — 任意精度整數算術在直譯器下通過。 |
| `text/numeric/bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) — 建構子與符號檢查通過；加法與乘法仍為部分支援。 |
| `text/numeric/rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) — 精確約分有理數算術在直譯器下通過。 |
| `text/numeric/modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) — GCD、模指數／模反元素／模平方根、質數測試與中國剩餘定理（CRT）在直譯器下通過。 |

### 主要的編譯器與執行期限制 {#highest-leverage-open-defects}

以下兩項編譯器層級的限制會影響下游 `core.text` 的使用者：

| 領域 | 目前限制 |
|---|---|
| AOT 掛載作用域名稱解析 | 在原生 AOT 建置中，使用者程式碼內未限定路徑的 `ParseError` 可能在 `core.text.ParseError` 與 `core.cli.error.ParseError` 之間發生衝突；當同時掛載這兩個模組時，請明確寫出完整限定路徑。 |
| 基礎型別上的參考自動解參考 | 直接對 `&Primitive` 參數呼叫值接收者（value-receiver）方法（例如 `value.to_hex()`）可能會傳入參考位元而非解參考後的純量值；`core.text.format` 透過明確的區域解參考繫結來避開此問題。 |

#### 格式化合約 {#formatting-contract}

形如 `public fn f(value: &Primitive)` 且在 `value` 上呼叫值自身（value-self）方法的標準程式庫自由函式，會透過區域變數繫結將解參考具體化：

```verum
public fn format_hex(value: &Int) -> Text {
    let v: Int = *value;   // 具體化至一個全新的 Int 暫存器
    v.to_hex()
}
```

直接呼叫 `value.to_hex()` 會傳遞 CBGR 參考暫存器而非解參考後的 `Int` 值，而 `(*value).to_hex()` 在直譯器中則會摺疊回相同的分派形式。透過 `let v: Int = *value;` 進行具體化可確保純量值能乾淨地傳遞（這也是 `format_lower_exp` 與 `format_upper_exp` 透過 `float_to_exp(*value, 6, false)` 所採用的相同模式）。

#### 基礎型別方法分派合約 {#architectural-rule-pinned-by-the-b-close}

共用同一底層 NaN-boxed 執行期種類（runtime kind）的基礎型別（`Char → Int`、`Byte → Int`、`Float32 → Float`），對於帶有 `&mut` 引數且其 `@intrinsic("...")` 降階（lowering）不會在一般使用者方法呼叫點觸發的方法（例如 `ch.encode_utf8(...)`），需要明確的方法分派處理常式，因為動態方法分派是依據接收者的執行期種類進行鍵值查找。

## 延伸閱讀 {#see-also}

- [`base`](/zh-tw/docs/stdlib/base) — `Display`、`Debug`、`FromStr`、`ToString` 協定。
- [`io`](/zh-tw/docs/stdlib/io) — 用於串流文字 I/O 的 `Read`／`Write`。
- [`collections`](/zh-tw/docs/stdlib/collections) — `Map<Text, V>`、`Set<Text>`。
- [語言參考 → 精化型別](/zh-tw/docs/language/refinement-types) — 例如 `Email is Text { self.matches(rx#"^[^@]+@[^@]+$") }`。
