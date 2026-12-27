---
title: 使用精化型別驗證輸入
description: "讓驗證成為型別的一部分 — 而非散落各處的 if/else 雜訊。"
locale: "zh-tw"
canonicalId: "cookbook/validation"
canonicalSha256: "34e84b2e176d8b56"
slug: "/zh-tw/docs/cookbook/validation"
---

# 使用精化型別驗證輸入 {#validate-input-with-refinement-types}

輸入驗證往往是程式裡累積大量 `if some_check(x) { return Error; }` 雜訊的地方。精化型別與經驗證的新型別（newtype）能一次性地將不變量直接捕捉於型別本身之中。

## 快速入門 {#quick-start}

在一個獨立可執行的範例中，結合經驗證的新型別（`Email`）、應用函式型（applicative）`Validated` 邊界檢查，以及精化純量型別（`Age`）：

```verum
mount core.base.result.{Validated};

type Age is Int { 0 <= self && self <= 150 };
type Email is (Text);

fn parse_email(raw: Text) -> Result<Email, Text> {
    if raw.contains(&"@") && raw.len() >= 3 {
        Result.Ok(Email(raw))
    } else {
        Result.Err("invalid email")
    }
}

fn check_age_bounds(n: Int) -> Validated<Text, Int> {
    if 0 <= n && n <= 150 {
        Validated.Valid(n)
    } else {
        Validated.Invalid(List.from(["age must be in 0..=150"]))
    }
}

fn years_to_century(age: Age) -> Int {
    100 - age
}

fn main() {
    let email = parse_email("ada@verum-lang.org").unwrap();
    assert_eq(email.0, "ada@verum-lang.org");
    assert(parse_email("invalid").is_err());

    let valid_age: Age = 32;
    assert_eq(years_to_century(valid_age), 68);
    assert(check_age_bounds(32).is_valid());
    assert(check_age_bounds(200).is_invalid());
    print(f"validation ok: {email.0}, remaining={years_to_century(valid_age)}");
}
```

### 常見問題 {#the-usual-problem}

```verum
// 散落各處，容易遺漏
fn register(email: Text, age: Int) -> Result<User, Error> {
    if !email.contains(&"@") { return Result.Err(...); }
    if age < 0 || age > 150  { return Result.Err(...); }
    // ... 商業邏輯與驗證邏輯混雜在一起
    ...
}
```

### 精化型別版本 {#refinement-version}

對於可判定的邊界（`Age`、`NonEmptyName`）使用精化型別，而當驗證需要執行期模式比對（`Email`）時，則使用具名新型別：

```verum
type Age          is Int  { 0 <= self && self <= 150 };
type NonEmptyName is Text { self.len() > 0 };
type Email        is (Text);          // 僅能透過 parse_email 建構

fn register(email: Email, age: Age, name: NonEmptyName) -> User { ... }
```

`register` 再也不會收到無效資料。在系統邊界處，你會將原始輸入轉換為經過精化與驗證的值 — 驗證邏輯就只存在於該邊界一處。

### 剖析邊界 {#the-parsing-boundary}

```verum
mount core.text.regex.{Regex};

fn parse_email(raw: &Text) -> Result<Email, ValidationError> {
    let pattern = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    if pattern.is_match(raw.clone()) {
        Result.Ok(Email(raw.clone()))
    } else {
        Result.Err(ValidationError.InvalidEmail(raw.clone()))
    }
}

fn parse_age(raw: &Text) -> Result<Age, ValidationError> {
    let n: Int = raw.parse_int()
        .map_err(|_| ValidationError.NotANumber(raw.clone()))?;
    if n < 0 || n > 150 {
        Result.Err(ValidationError.AgeOutOfRange(n))
    } else {
        Result.Ok(n)                      // 分支事實證明 0 <= n && n <= 150
    }
}

fn parse_name(raw: &Text) -> Result<NonEmptyName, ValidationError> {
    if raw.len() > 0 {
        Result.Ok(raw.clone())
    } else {
        Result.Err(ValidationError.EmptyField("name"))
    }
}
```

到了這個階段，`Email`、`Age` 與 `NonEmptyName` 都已確立 — 下游程式碼可以直接信任它們，無須重複檢查。

### 組合驗證 — 一次回報多個錯誤 {#composing-validations-multiple-errors-at-once}

```verum
mount core.encoding.json.{JsonValue};

type ValidationError is
    | InvalidEmail(Text)
    | NotANumber(Text)
    | AgeOutOfRange(Int)
    | EmptyField(Text)
    | MissingField(Text)
    | ExpectedObject;

type Registration is {
    email: Email,
    age:   Age,
    name:  NonEmptyName,
};

fn parse_form(raw: &JsonValue) -> Result<Registration, List<ValidationError>> {
    let fields = match raw.as_object() {
        Maybe.Some(obj) => obj,
        Maybe.None      => return Result.Err([ValidationError.ExpectedObject]),
    };

    let mut errors: List<ValidationError> = List.new();

    let email = match fields.get("email").and_then(|v| v.as_string()) {
        Maybe.Some(e) => parse_email(&e).map_err(|err| { errors.push(err); }),
        Maybe.None    => { errors.push(ValidationError.MissingField("email")); Result.Err(()) }
    };
    let age = match fields.get("age").and_then(|v| v.as_string()) {
        Maybe.Some(a) => parse_age(&a).map_err(|err| { errors.push(err); }),
        Maybe.None    => { errors.push(ValidationError.MissingField("age")); Result.Err(()) }
    };
    let name = match fields.get("name").and_then(|v| v.as_string()) {
        Maybe.Some(n) => parse_name(&n).map_err(|err| { errors.push(err); }),
        Maybe.None    => { errors.push(ValidationError.MissingField("name")); Result.Err(()) }
    };

    if !errors.is_empty() { return Result.Err(errors); }
    Result.Ok(Registration {
        email: email.unwrap(),
        age:   age.unwrap(),
        name:  name.unwrap(),
    })
}
```

### 在邊界驗證記錄 {#validating-records-at-the-boundary}

Verum 並未提供 `@derive(Validate)` 巨集或通用的 `parse_json<T>` 反序列化器。請使用 `core.encoding.json.parse_strict` 明確剖析傳輸酬載，並將 `JsonValue` 送入你的邊界解碼器：

```verum
mount core.encoding.json.{JsonError, parse_strict};

type DecodeError is
    | Syntax(JsonError)
    | Invalid(List<ValidationError>);

fn decode_registration(raw: &Text) -> Result<Registration, DecodeError> {
    let doc = parse_strict(raw, 64 * 1024).map_err(DecodeError.Syntax)?;
    parse_form(&doc).map_err(DecodeError.Invalid)
}
```

語法錯誤（`JsonError`）會與結構及領域驗證錯誤（`List<ValidationError>`）保持分離，且 `Registration` 中的每一個欄位都帶有已驗證的不變量。

### 相依於其他欄位的精化型別 {#refinements-that-depend-on-other-fields}

```verum
type Event is {
    start: Instant,
    end:   Instant,
} where self.start < self.end;

// 記錄層級的精化約束會在建構時獲得驗證。
```

更新彼此相依的欄位時，請建構一個全新的值，而非就地修改單一欄位，以確保不變量在每一個可觀察狀態下都持續成立。

### 當驗證成本高昂時 {#when-validation-is-expensive}

如果 `is_valid_checksum(&bytes)` 的複雜度為 `O(n)`，切勿將它放進精化述詞中 — 那會迫使每次轉換都重新驗證。相反地，請將酬載包裝在一個具名新型別中，並讓其建構函式成為產生該型別的唯一途徑：

```verum
type Checksummed is (Text);

implement Checksummed {
    public fn as_text(&self) -> &Text { &self.0 }
}

fn checksum(raw: &Text) -> Result<Checksummed, ChecksumError> {
    if is_valid_checksum(raw.as_bytes()) {
        Result.Ok(Checksummed(raw.clone()))
    } else {
        Result.Err(ChecksumError.Invalid)
    }
}
```

由於 `type Checksummed is (Text);` 是一個獨立的新型別（不同於透明別名 `type Checksummed is Text;`），型別系統會強制呼叫端必須通過 `checksum`，而無須重新執行檢查。

### 延伸閱讀 {#see-also}

- **[精化型別模式](/zh-tw/docs/cookbook/refinements)** — 常見精化慣用語。
- **[剖析與驗證 JSON](/zh-tw/docs/cookbook/json)** — 嚴格 JSON 剖析與明確的記錄解碼。
- **[正規運算式比對](/zh-tw/docs/cookbook/regex)** — 使用 `core.text.regex` 編譯與比對樣式。
- **[語言 → 精化型別](/zh-tw/docs/language/refinement-types)** — 語法參考。
- **[驗證 → 精化反射](/zh-tw/docs/verification/refinement-reflection)** — 何時述詞需要進行反射。
