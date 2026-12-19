---
title: 使用精化类型校验输入
description: 让校验成为类型的一部分——而非四处散落的 if/else。
locale: "zh"
canonicalId: "cookbook/validation"
canonicalSha256: "152fa1f89c40f775"
slug: "/zh/docs/cookbook/validation"
---

# 使用精化类型校验输入 {#validate-input-with-refinement-types}

输入校验是程序中最容易堆积 `if some_check(x) { return Error; }` 噪音的地方。精化类型将校验逻辑直接固化在类型本身之中，一处定义，处处受用。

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

```verum
type Email is Text { self.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") };
type Age   is Int  { 0 <= self && self <= 150 };

fn register(email: Email, age: Age) -> User { ... }
```

`register` 再也不可能收到无效数据。不过在系统边界的某处，你仍需要将原始输入转换为经过精化的值——那里就是唯一需要编写校验逻辑的地方。

### 解析边界 {#the-parsing-boundary}

```verum
fn parse_email(raw: &Text) -> Result<Email, ValidationError> {
    if raw.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") {
        Result.Ok(raw.to_string())        // 类型检查将其提升为 Email
    } else {
        Result.Err(ValidationError.InvalidEmail(raw.to_string()))
    }
}

fn parse_age(raw: &Text) -> Result<Age, ValidationError> {
    let n: Int = raw.parse_int()
        .map_err(|_| ValidationError.NotANumber(raw.to_string()))?;
    if n < 0 || n > 150 {
        Result.Err(ValidationError.AgeOutOfRange(n))
    } else {
        Result.Ok(n)
    }
}
```

过了这一边界之后，`Email` 和 `Age` 就已得到证明——下游代码无需重复检查即可信任它们。

### 组合校验——一次收集多个错误 {#composing-validations-multiple-errors-at-once}

```verum
type ValidationError is
    | InvalidEmail(Text)
    | NotANumber(Text)
    | AgeOutOfRange(Int)
    | MissingField(Text);

fn parse_form(raw: &Data) -> Result<Registration, List<ValidationError>> {
    let mut errors = [];
    let email = match raw.get(&"email").and_then(Data.as_text) {
        Maybe.Some(e) => parse_email(e).map_err(|err| { errors.push(err); }),
        Maybe.None    => { errors.push(ValidationError.MissingField("email".to_string())); Result.Err(()) }
    };
    let age = match raw.get(&"age").and_then(Data.as_text) {
        Maybe.Some(a) => parse_age(a).map_err(|err| { errors.push(err); }),
        Maybe.None    => { errors.push(ValidationError.MissingField("age".to_string())); Result.Err(()) }
    };

    if !errors.is_empty() { return Result.Err(errors); }
    Result.Ok(Registration {
        email: email.unwrap(),
        age:   age.unwrap(),
    })
}
```

### 为记录类型使用 `@derive(Validate)` {#derive-validate-for-records}

```verum
@derive(Deserialize, Validate)
type Registration is {
    @validate(email) email: Text,
    @validate(min = 0, max = 150) age: Int,
    @validate(min_length = 1) name: Text,
    @validate(url) homepage: Maybe<Text>,
};
```

调用 `parse_json<Registration>(&raw)` 时，反序列化与校验会在同一次遍历中完成。

### 依赖于其他字段的精化约束 {#refinements-that-depend-on-other-fields}

```verum
type Event is {
    start: Instant,
    end:   Instant,
} where self.start < self.end;

// 记录级精化约束会在构造时进行验证。
```

### 当校验代价高昂时 {#when-validation-is-expensive}

如果 `is_valid_checksum(&bytes)` 的时间复杂度为 O(n)，请不要把它写进精化谓词——否则每次类型转换都会触发重新验证。替代做法如下：

```verum
type Checksummed is Text;          // 仅作为标记类型
fn checksum(raw: &Text) -> Result<Checksummed, ChecksumError> {
    if is_valid_checksum(raw.as_bytes()) { Result.Ok(raw.to_string()) }
    else { Result.Err(ChecksumError.Invalid) }
}
```

类型系统会跟踪我们已完成校验的事实，而无需重复执行校验。

### 延伸阅读 {#see-also}

- **[精化模式](/zh/docs/cookbook/refinements)** — 常见精化惯用法。
- **[语言 → 精化类型](/zh/docs/language/refinement-types)** — 语法参考。
- **[验证 → 精化反射](/zh/docs/verification/refinement-reflection)** — 当谓词需要反射时如何处理。
