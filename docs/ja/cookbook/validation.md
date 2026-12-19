---
title: "篩型による入力バリデーション"
description: "散在する if/else の束ではなく、バリデーションを型の一部にする。"
locale: "ja"
canonicalId: "cookbook/validation"
canonicalSha256: "152fa1f89c40f775"
slug: "/ja/docs/cookbook/validation"
---

# 篩型による入力バリデーション {#validate-input-with-refinement-types}

入力バリデーションは、プログラムに `if some_check(x) { return Error; }` というノイズが蓄積しがちな典型的な箇所です。篩型を使えば、チェックを型そのものに一度だけ取り込むことができます。

### よくある問題 {#the-usual-problem}

```verum
// 散在していて忘れやすい
fn register(email: Text, age: Int) -> Result<User, Error> {
    if !email.contains(&"@") { return Result.Err(...); }
    if age < 0 || age > 150  { return Result.Err(...); }
    // ... ビジネスロジックとバリデーションが混在している
    ...
}
```

### 篩型バージョン {#refinement-version}

```verum
type Email is Text { self.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") };
type Age   is Int  { 0 <= self && self <= 150 };

fn register(email: Email, age: Age) -> User { ... }
```

これにより `register` は不正なデータを受け取れなくなります。ただし、システム境界のどこかでは生の入力を篩付きの値へ変換する必要があります — バリデーションが存在するのは、まさにその 1 か所だけです。

### パース境界 {#the-parsing-boundary}

```verum
fn parse_email(raw: &Text) -> Result<Email, ValidationError> {
    if raw.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") {
        Result.Ok(raw.to_string())        // 型チェックによって Email へ昇格する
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

この時点で `Email` と `Age` は証明済みであるため、下流のコードは再チェックなしでこれらを信頼できます。

### バリデーションの合成 — 複数エラーの同時収集 {#composing-validations-multiple-errors-at-once}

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

### レコードに対する `@derive(Validate)` {#derive-validate-for-records}

```verum
@derive(Deserialize, Validate)
type Registration is {
    @validate(email) email: Text,
    @validate(min = 0, max = 150) age: Int,
    @validate(min_length = 1) name: Text,
    @validate(url) homepage: Maybe<Text>,
};
```

`parse_json<Registration>(&raw)` を呼び出すと、デシリアライズとバリデーションが 1 パスで同時に行われます。

### 他のフィールドに依存する篩 {#refinements-that-depend-on-other-fields}

```verum
type Event is {
    start: Instant,
    end:   Instant,
} where self.start < self.end;

// レコードレベルの篩は構築時に検証される。
```

### バリデーションが高コストな場合 {#when-validation-is-expensive}

`is_valid_checksum(&bytes)` が O(n) の計算量を要する場合、それを篩述語に入れないでください — 変換のたびに再検証が強制されてしまいます。代わりに次のようにします。

```verum
type Checksummed is Text;          // 単なるマーカー型
fn checksum(raw: &Text) -> Result<Checksummed, ChecksumError> {
    if is_valid_checksum(raw.as_bytes()) { Result.Ok(raw.to_string()) }
    else { Result.Err(ChecksumError.Invalid) }
}
```

これにより、チェックを再実行することなく検証済みであることを型システムで追跡できます。

### 関連項目 {#see-also}

- **[篩パターン](/ja/docs/cookbook/refinements)** — よくある篩のイディオム。
- **[言語 → 篩型](/ja/docs/language/refinement-types)** — 構文リファレンス。
- **[検証 → 篩リフレクション](/ja/docs/verification/refinement-reflection)** — 述語にリフレクションが必要な場合。
