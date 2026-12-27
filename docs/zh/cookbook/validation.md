---
title: 使用精化类型校验输入
description: 让校验成为类型的一部分——而非四处散落的 if/else。
locale: "zh"
canonicalId: "cookbook/validation"
canonicalSha256: "34e84b2e176d8b56"
slug: "/zh/docs/cookbook/validation"
---

# 使用精化类型校验输入 {#validate-input-with-refinement-types}

输入校验是程序中最容易堆积 `if some_check(x) { return Error; }` 噪音的地方。精化类型与经校验的新类型将不变量一次性固化在类型本身之中。

## 快速开始 {#quick-start}

在一个自包含的可运行示例中，结合使用经校验的新类型（`Email`）、应用式 `Validated` 边界检查以及精化标量（`Age`）：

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

### 常见痛点 {#the-usual-problem}

```verum
// 四处散落，极易遗漏
fn register(email: Text, age: Int) -> Result<User, Error> {
    if !email.contains(&"@") { return Result.Err(...); }
    if age < 0 || age > 150  { return Result.Err(...); }
    // ... 业务逻辑与校验逻辑混杂在一起
    ...
}
```

### 精化类型版本 {#refinement-version}

对于可判定的范围约束（`Age`、`NonEmptyName`）使用精化类型；当校验需要运行期模式匹配（`Email`）时，则使用名义新类型：

```verum
type Age          is Int  { 0 <= self && self <= 150 };
type NonEmptyName is Text { self.len() > 0 };
type Email        is (Text);          // 仅通过 parse_email 构造

fn register(email: Email, age: Age, name: NonEmptyName) -> User { ... }
```

`register` 再也不可能收到无效数据。在系统边界处，你将原始输入转换为经精化与校验的值——校验逻辑就集中写在那里，且仅此一处。

### 解析边界 {#the-parsing-boundary}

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
        Result.Ok(n)                      // 分支事实证明 0 <= n && n <= 150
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

至此，`Email`、`Age` 与 `NonEmptyName` 均已确立——下游代码无需重复检查即可信任它们。

### 组合校验——一次收集多个错误 {#composing-validations-multiple-errors-at-once}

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

### 在边界处校验记录 {#validating-records-at-the-boundary}

Verum 不提供 `@derive(Validate)` 宏，也不提供泛型的 `parse_json<T>` 反序列化器。请使用 `core.encoding.json.parse_strict` 显式解析传输载荷，再将得到的 `JsonValue` 传入边界解码器：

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

语法错误（`JsonError`）与模式及领域校验错误（`List<ValidationError>`）保持分离，而 `Registration` 中的每一个字段都携带了已验证的不变量。

### 依赖于其他字段的精化约束 {#refinements-that-depend-on-other-fields}

```verum
type Event is {
    start: Instant,
    end:   Instant,
} where self.start < self.end;

// 记录级精化约束会在构造时进行验证。
```

更新相互关联的字段时，请构造一个新值而非就地修改单个字段，以确保不变量在每一个可观察状态中都始终成立。

### 当校验代价高昂时 {#when-validation-is-expensive}

如果 `is_valid_checksum(&bytes)` 的时间复杂度为 `O(n)`，请不要把它放进精化谓词——否则每次类型转换都会被迫重新验证。相反，请将载荷包装在一个名义新类型中，使其构造器成为生成该值的唯一入口：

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

由于 `type Checksummed is (Text);` 是一个独立的新类型（不同于透明别名 `type Checksummed is Text;`），类型系统会强制调用方经过 `checksum` 校验，且无需重复运行检查。

### 延伸阅读 {#see-also}

- **[精化模式](/zh/docs/cookbook/refinements)** — 常见精化惯用法。
- **[解析与验证 JSON](/zh/docs/cookbook/json)** — 严格 JSON 解析与显式记录解码。
- **[正则表达式匹配](/zh/docs/cookbook/regex)** — 使用 `core.text.regex` 编译并匹配模式。
- **[语言 → 精化类型](/zh/docs/language/refinement-types)** — 语法参考。
- **[验证 → 精化反射](/zh/docs/verification/refinement-reflection)** — 当谓词需要反射时如何处理。
