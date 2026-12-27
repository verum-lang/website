---
title: "解析與驗證 JSON"
description: "將執行期文字解析為 JsonValue、驗證應用程式欄位，以及建置 JSON 輸出。"
locale: "zh-tw"
canonicalId: "cookbook/json"
canonicalSha256: "bfc9486a0adf8294"
slug: "/zh-tw/docs/cookbook/json"
---

# 解析與驗證 JSON {#parse-and-validate-json}

`core.encoding.json` 會將執行期文字解析為 `JsonValue`，這是一個由 null、布林值、數值、字串、陣列與物件構成的顯式樹狀結構。請透過檢查所需欄位的方式，將該樹狀結構解碼為你的應用程式記錄型別。

`parse` 與 `parse_strict` 並非泛型反序列化器。兩者皆不接受型別參數，也不會因型別標註而直接回傳你的記錄型別。`Serialize` 與 `Deserialize` 協定描述的是另一組獨立的序列化介面；為型別衍生（derive）這些協定，並不會將 `json.parse(&text)` 變成記錄轉換函式。

## 快速入門 {#quick-start}

以位元組大小上限嚴格解析 JSON、透過 `stringify` 確認往返序列化，並驗證重複的物件鍵會遭到拒絕：

```verum
mount core.encoding.json.{parse_strict, stringify};

fn main() {
    let raw = "{\"host\": \"127.0.0.1\", \"port\": 8080}";
    let parsed = parse_strict(&raw, 64 * 1024).unwrap();
    let compact = stringify(&parsed);
    assert(compact.contains(&"8080"));

    // Duplicate keys are rejected by parse_strict
    let dup = "{\"k\": 1, \"k\": 2}";
    assert(parse_strict(&dup, 64 * 1024).is_err());
    print(f"json ok: {compact}");
}
```

## 解析文件 {#parse-a-document}

當輸入契約要求限制文件大小並拒絕重複的物件鍵時，請使用 `parse_strict`：

```verum
mount core.encoding.json.{JsonError, parse_strict, stringify};

fn compact_json(source: &Text) -> Result<Text, JsonError> {
    let value = parse_strict(source, 64 * 1024)?;
    Result.Ok(stringify(&value))
}
```

此上限以位元組計算完整的 UTF-8 原始文字長度，包含空白字元與跳脫序列。剖析器會在建構 JSON 字串與容器之前先行拒絕過大的文件；但這無法限制輸入層在提供 `Text` 之前所進行的記憶體配置。

重複鍵偵測會比較同一物件內解碼後的鍵值。例如 `{"name": 1, "\u006eame": 2}` 會遭到拒絕；而相同的鍵出現在兩個並列（sibling）物件中則是允許的。巢狀物件同樣會受到檢查。兩個完整文件進入點皆會拒絕尾隨多餘內容、註解以及尾隨逗號（trailing commas）。

相容性進入點 `parse(source: &Text)` 沒有呼叫端提供的文件位元組上限，且針對重複鍵會保留最後一個值。`decode` 也採用相同的行為。所有這些進入點仍會保留實作本身的巢狀深度、字串長度與集合大小限制。

對於以 `&[Byte]` 形式傳入的有界線路輸入，請使用 `decode_bytes_strict(bytes, max_bytes)` — 它會在無效 UTF-8 出現的原始位元組位置加以拒絕、強制執行 `max_bytes` 上限，並拒絕重複的解碼後物件鍵。你也可以在呼叫 `parse_strict` 之前，先透過 `Text.from_utf8(bytes)` 預先驗證 UTF-8。相較之下，`decode_bytes` 採用有損（lossy）的 UTF-8 轉換與相容性剖析器。

## 明確解碼具型別記錄 {#decode-a-typed-record-explicitly}

以下解碼器要求 `host` 必須為字串，且 `port` 必須為 1 到 65535 之間的整數。它會將語法錯誤與結構（schema）錯誤分開處理。此範例會忽略額外的物件欄位；若你的輸入契約禁止未知欄位，請額外加入允許鍵名的檢查。

```verum
mount core.encoding.json.{JsonError, parse_strict};

type ServerConfig is {
    host: Text,
    port: Int,
};

type ConfigError is Syntax(JsonError) | Schema(Text);

fn parse_config(source: &Text) -> Result<ServerConfig, ConfigError> {
    let value = match parse_strict(source, 64 * 1024) {
        Result.Ok(value) => value,
        Result.Err(error) => return Result.Err(ConfigError.Syntax(error)),
    };
    let fields = match value.as_object() {
        Maybe.Some(fields) => fields,
        Maybe.None => return Result.Err(ConfigError.Schema("expected an object")),
    };
    let host = match fields.get("host") {
        Maybe.Some(item) => match item.as_string() {
            Maybe.Some(text) => text,
            Maybe.None => return Result.Err(ConfigError.Schema("host must be a string")),
        },
        Maybe.None => return Result.Err(ConfigError.Schema("host is required")),
    };
    let port = match fields.get("port") {
        Maybe.Some(item) => match item.as_int() {
            Maybe.Some(number) => number,
            Maybe.None => return Result.Err(ConfigError.Schema("port must be an integer")),
        },
        Maybe.None => return Result.Err(ConfigError.Schema("port is required")),
    };
    if port < 1 || port > 65535 {
        return Result.Err(ConfigError.Schema("port must be between 1 and 65535"));
    }
    Result.Ok(ServerConfig { host: host, port: port })
}
```

舉例來說，`{"host":"localhost","port":8080}` 符合預期格式。`{"host":"localhost","port":"8080"}` 會在整數檢查失敗，而缺少 `port` 則會產生另一種結構錯誤。數值範圍檢查屬於 `parse_config` 的責任；JSON 剖析器並不知道應用程式的連接埠規則。

請在你的解碼器中自行決定預設值、重新命名的鍵、巢狀記錄以及未知欄位的處理方式。單靠 JSON 解析成功本身並不會建立任何這些原則。

## 讀取動態值 {#read-dynamic-values}

當值的結構必須在執行期才能決定時，請保留為 `JsonValue`。其存取子會回傳 `Maybe`（而 `is_null()` 則回傳 `Bool`），讓你能明確處理缺漏或型別不符的值：

| 存取子 | 回傳結果 |
|---|---|
| `is_null()` | `Bool` |
| `as_bool()` | `Maybe<Bool>` |
| `as_int()` | `Maybe<Int>`；僅限整數變體 |
| `as_float()` | `Maybe<Float>`；同時會轉換整數變體 |
| `as_string()` | `Maybe<Text>`；會複製字串負載 |
| `as_array()` | `Maybe<&List<JsonValue>>` |
| `as_object()` | `Maybe<&Map<Text, JsonValue>>` |

模組亦匯出了可變存取子 `as_array_mut()` 與 `as_object_mut()`，以及代表 `Map<Text, JsonValue>` 的型別別名 `JsonMap`。

`core.base.data.parse_json(input: Text)` 是另一個獨立的剖析器，回傳 `Result<Data, DataError>`。`Data` 與 `JsonValue` 擁有不同的變體與存取子。JSON 剖析器並不提供 `Data.try_into<User>()` 這類記錄轉換函式；請使用上方的明確解碼方式或另行實作的反序列化器。

## 建置 JSON 輸出 {#build-json-output}

建構一個 `JsonValue`，再將其傳給 `stringify`、`encode`（`stringify` 的別名）或 `stringify_pretty`。延續上方的 `ServerConfig` 範例：

```verum
mount core.collections.Map;
mount core.encoding.json.{JsonValue, json_int, json_string, json_object, stringify};

fn config_json(config: &ServerConfig) -> Text {
    let mut fields: Map<Text, JsonValue> = Map.new();
    fields.insert("host", json_string(config.host.clone()));
    fields.insert("port", json_int(config.port));
    let value = json_object(fields);
    stringify(&value)
}
```

建構函式 `json_null`、`json_bool`、`json_int`、`json_float`、`json_string`、`json_array` 與 `json_object` 用於包裝對應的值變體。`json_number` 則是浮點數建構函式的另一個名稱。

兩種序列化函式皆會回傳完整的 `Text`。美化輸出（pretty printing）採用固定的雙空白縮排，且未提供寫入器接收端（writer-sink）或格式化選項參數。請透過你選擇的 I/O API 來寫出回傳的文字。

## 處理剖析器錯誤 {#handle-parser-errors}

`JsonError` 是一個記錄型別。你可以讀取其 `line`、`column`、`byte_offset` 與 `message` 欄位以取得診斷資訊，或比對 `kind` 來實作特定處理原則。行號與欄號從 1 開始起算（其中欄號以原始位元組數計算），而 `byte_offset` 則從輸入開頭起以 0 為基底計算。

```verum
mount core.encoding.json.parse_strict;

fn inspect_json(source: &Text) {
    match parse_strict(source, 64 * 1024) {
        Result.Ok(_) => print("valid JSON document"),
        Result.Err(error) =>
            eprint(f"bad JSON at {error.line}:{error.column}: {error.message}"),
    }
}
```

嚴格剖析器在共用的語法與限制錯誤之外，還新增了下列錯誤種類：

| 種類（Kind） | 意義 |
|---|---|
| `DuplicateKey` | 同一個物件內出現重複的解碼後鍵名 |
| `DocumentTooLarge` | 原始位元組長度超過 `max_bytes` |
| `InvalidLimit` | `max_bytes` 為負值 |

空文件仍會導致解析失敗。將位元組上限設為零則不允許任何非空 JSON 文件。諸如缺少應用程式欄位等結構錯誤，是由解碼器負責處理的（如同上方的 `ConfigError.Schema`）；它們並非 `JsonErrorKind` 的變體。

## 處理 JSON Lines {#process-json-lines}

解析動作會建構出完整的值樹，此模組不提供 JSON 事件剖析器或串流序列化器。若要處理 JSON Lines，請在輸入層切分並限制每一完整行的大小，然後一次解析一行：

```verum
mount core.encoding.json.{JsonValue, JsonError, parse_strict};

fn parse_line(line: &Text) -> Result<JsonValue, JsonError> {
    parse_strict(line, 16 * 1024)
}
```

請依據你的檔案格式處理空白行。每一筆被接受的行都會產出一個 `JsonValue`；接著再套用你的記錄解碼器。逐行解析能限制傳入剖析器的文件大小，但輸入讀取器本身也仍需要有自己的單行長度上限。

`parse_value` 會接受一個前置值後方緊接著更多輸入內容。由於其回傳結果不包含已消耗的位元組數或游標，因此無法提供漸進式串流分幀（stream framing）。

## 內部表示細節 {#representation-details}

- **記憶體：** 解析出的字串各自擁有 `Text` 儲存空間；陣列與物件則各自擁有 `List` 與 `Map` 儲存空間。請勿假設此過程為零配置（zero-allocation）解析。
- **數值：** `JsonInt` 儲存 `Int`；帶小數點或科學記號的形式則使用 `JsonFloat`。超出 `Int` 範圍的整數權杖會退回使用浮點數，這可能導致精確度遺失。若有精確數值需求，請明確進行驗證。
- **浮點數輸出：** JSON 規範中沒有 `NaN` 或無窮大（infinity）值。序列化前請先驗證數值的有限性（finiteness）；針對此類數值，`stringify` 仍會回傳 `Text` 而不會產生錯誤結果。
- **物件鍵順序：** 序列化會依照 map 的迭代順序進行，而不會對鍵進行排序。請勿將一般的 `stringify` 輸出當作數位簽章用的標準化（canonical）JSON。

這些執行期 API 定義於 [`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr)。[標記字面值（Tagged literals）](/zh-tw/docs/language/tagged-literals) 走的是另一條編譯器路徑；當解析執行期的 `Text` 時，並不會執行標記字面值的驗證邏輯。

## 延伸閱讀 {#see-also}

- [編碼參考手冊](/zh-tw/docs/stdlib/encoding) — JSON 值、進入點與其他資料格式。
- [基礎程式庫](/zh-tw/docs/stdlib/base) — 獨立的 `Data`、`Serialize` 與 `Deserialize` 介面。
- [文字輔助函式](/zh-tw/docs/stdlib/text) — 文字與 UTF-8 轉換。
