---
title: Girdiyi iyileştirme türleriyle doğrulama
description: "Doğrulamayı dağınık bir if/else yığını yerine türün parçası haline getirin."
locale: "tr"
canonicalId: "cookbook/validation"
canonicalSha256: "34e84b2e176d8b56"
slug: "/tr/docs/cookbook/validation"
---

# Girdiyi iyileştirme türleriyle doğrulama {#validate-input-with-refinement-types}

Girdi doğrulaması, programların genellikle `if some_check(x) { return Error; }`
gürültüsü biriktirdiği yerdir. İyileştirme türleri ve doğrulanmış yeni
türler (newtypes) değişmezi bir kez, doğrudan türün içinde yakalar.

## Hızlı Başlangıç {#quick-start}

Doğrulanmış bir yeni türü (`Email`), uygulamalı (applicative) bir `Validated`
sınır denetimini ve iyileştirilmiş bir skaleri (`Age`) kendi kendine yeten
çalıştırılabilir bir örnekte birleştirin:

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

### Alışılmış sorun {#the-usual-problem}

```verum
// Dağınık, unutulması kolay
fn register(email: Text, age: Int) -> Result<User, Error> {
    if !email.contains(&"@") { return Result.Err(...); }
    if age < 0 || age > 150  { return Result.Err(...); }
    // ... doğrulamayla karışmış iş mantığı
    ...
}
```

### İyileştirmeli sürüm {#refinement-version}

Karar verilebilir sınırlar için (`Age`, `NonEmptyName`) iyileştirme türlerini,
doğrulama çalışma zamanı örüntü eşlemesi gerektirdiğinde (`Email`) ise
ada dayalı bir yeni tür (nominal newtype) kullanın:

```verum
type Age          is Int  { 0 <= self && self <= 150 };
type NonEmptyName is Text { self.len() > 0 };
type Email        is (Text);          // yalnızca parse_email üzerinden oluşturulur

fn register(email: Email, age: Age, name: NonEmptyName) -> User { ... }
```

`register` artık geçersiz veri alamaz. Sistem sınırında ham girdiyi
iyileştirilmiş ve doğrulanmış değerlere dönüştürürsünüz — doğrulama
yalnızca orada, bir kez yaşar.

### Ayrıştırma sınırı {#the-parsing-boundary}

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
        Result.Ok(n)                      // dal olgusu 0 <= n && n <= 150 olduğunu kanıtlar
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

Bu noktada `Email`, `Age` ve `NonEmptyName` kesinleşmiştir — alt
akış kodu yeniden denetlemeden onlara güvenir.

### Doğrulamaları bileştirme — aynı anda birden fazla hata {#composing-validations-multiple-errors-at-once}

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

### Kayıtları sınırda doğrulama {#validating-records-at-the-boundary}

Verum bir `@derive(Validate)` makrosu veya genel bir `parse_json<T>`
seri çözücüsü sağlamaz. İletim yükünü `core.encoding.json.parse_strict`
ile açıkça ayrıştırın ve `JsonValue` değerini sınır çözücünüze besleyin:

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

Sözdizimi hataları (`JsonError`), şema ve alan doğrulama hatalarından
(`List<ValidationError>`) ayrı kalır ve `Registration` içindeki her
alan doğrulanmış değişmezini taşır.

### Başka alanlara bağlı iyileştirmeler {#refinements-that-depend-on-other-fields}

```verum
type Event is {
    start: Instant,
    end:   Instant,
} where self.start < self.end;

// Kayıt düzeyindeki iyileştirme oluşturma anında doğrulanır.
```

Birbirine bağlı alanları güncellerken bir alanı yerinde değiştirmek
yerine yeni bir değer oluşturun; böylece değişmez her gözlemlenebilir
durum boyunca korunur.

### Doğrulama pahalı olduğunda {#when-validation-is-expensive}

`is_valid_checksum(&bytes)` `O(n)` ise bunu bir iyileştirme yüklemine
koymayın — bu, her dönüşümde yeniden doğrulamayı zorunlu kılar. Bunun
yerine yükü, kurucusu onu üretmenin tek yolu olan ada dayalı bir yeni
türün içine sarın:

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

`type Checksummed is (Text);` ayrı bir yeni tür olduğu için (saydam
bir `type Checksummed is Text;` takma adının aksine), tür sistemi
çağıranların denetimi yeniden çalıştırmadan `checksum` üzerinden
geçmesini zorunlu kılar.

### Ayrıca bkz. {#see-also}

- **[İyileştirme örüntüleri](/tr/docs/cookbook/refinements)** — yaygın
  iyileştirme deyimleri.
- **[JSON ayrıştırma ve doğrulama](/tr/docs/cookbook/json)** — sıkı JSON
  ayrıştırma ve açık kayıt çözme.
- **[Düzenli ifade eşleme](/tr/docs/cookbook/regex)** — `core.text.regex`
  ile örüntü derleme ve eşleme.
- **[Dil → iyileştirme türleri](/tr/docs/language/refinement-types)** —
  sözdizimi başvurusu.
- **[Doğrulama → iyileştirme yansıtması](/tr/docs/verification/refinement-reflection)**
  — bir yüklem yansıtmaya ihtiyaç duyduğunda.
