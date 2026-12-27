---
title: "篩型による入力バリデーション"
description: "散在する if/else の束ではなく、バリデーションを型の一部にする。"
locale: "ja"
canonicalId: "cookbook/validation"
canonicalSha256: "34e84b2e176d8b56"
slug: "/ja/docs/cookbook/validation"
---

# 篩型による入力バリデーション {#validate-input-with-refinement-types}

入力バリデーションは、プログラムに `if some_check(x) { return Error; }` というノイズが蓄積しがちな典型的な箇所です。篩型と検証済みニュータイプを使えば、不変条件を型そのものに一度だけ取り込むことができます。

## クイックスタート {#quick-start}

検証済みニュータイプ（`Email`）、アプリカティブな `Validated` 境界チェック、および篩付きスカラー（`Age`）を、自己完結した実行可能な例に組み合わせます：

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

決定可能な範囲制約には篩型（`Age`、`NonEmptyName`）を使用し、実行時のパターンマッチングを要する検証には名前付きニュータイプ（`Email`）を使用します：

```verum
type Age          is Int  { 0 <= self && self <= 150 };
type NonEmptyName is Text { self.len() > 0 };
type Email        is (Text);          // parse_email を経由してのみ構築される

fn register(email: Email, age: Age, name: NonEmptyName) -> User { ... }
```

これにより `register` は不正なデータを受け取れなくなります。システム境界で生の入力を篩付きの値や検証済みの値へ変換します — バリデーションが存在するのは、まさにその 1 か所だけです。

### パース境界 {#the-parsing-boundary}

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
        Result.Ok(n)                      // 分岐の事実が 0 <= n && n <= 150 を証明する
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

この時点で `Email`、`Age`、`NonEmptyName` は確立されているため、下流のコードは再チェックなしでこれらを信頼できます。

### バリデーションの合成 — 複数エラーの同時収集 {#composing-validations-multiple-errors-at-once}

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

### 境界でのレコードのバリデーション {#validating-records-at-the-boundary}

Verum は `@derive(Validate)` マクロやジェネリックな `parse_json<T>` デシリアライザを提供していません。ワイヤーペイロードを `core.encoding.json.parse_strict` で明示的にパースし、得られた `JsonValue` を境界デコーダに渡してください：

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

構文エラー（`JsonError`）はスキーマエラーおよびドメインバリデーションエラー（`List<ValidationError>`）から分離されたまま維持され、`Registration` のすべてのフィールドが検証済みの不変条件を保持します。

### 他のフィールドに依存する篩 {#refinements-that-depend-on-other-fields}

```verum
type Event is {
    start: Instant,
    end:   Instant,
} where self.start < self.end;

// レコードレベルの篩は構築時に検証される。
```

結び付いたフィールドを更新するときは、1 つのフィールドをその場でミューテーションするのではなく新しい値を構築してください。これにより、観測可能なすべての状態において不変条件が維持されます。

### バリデーションが高コストな場合 {#when-validation-is-expensive}

`is_valid_checksum(&bytes)` が `O(n)` の計算量を要する場合、それを篩述語に入れないでください — 変換のたびに再検証が強制されてしまいます。代わりに、そのコンストラクタだけが値を生成できる名前付きニュータイプでペイロードをラップします：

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

`type Checksummed is (Text);` は（透過的なエイリアス `type Checksummed is Text;` とは異なり）独立したニュータイプであるため、チェックを再実行することなく呼び出し側が必ず `checksum` を経由することを型システムが強制します。

### 関連項目 {#see-also}

- **[篩パターン](/ja/docs/cookbook/refinements)** — よくある篩のイディオム。
- **[JSON のパースと検証](/ja/docs/cookbook/json)** — 厳格な JSON パースと明示的なレコードデコード。
- **[正規表現マッチング](/ja/docs/cookbook/regex)** — `core.text.regex` を使ったパターンのコンパイルとマッチング。
- **[言語 → 篩型](/ja/docs/language/refinement-types)** — 構文リファレンス。
- **[検証 → 篩リフレクション](/ja/docs/verification/refinement-reflection)** — 述語にリフレクションが必要な場合。
