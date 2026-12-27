---
title: Validasi masukan dengan tipe penyempurnaan
description: "Jadikan validasi sebagai bagian dari tipe — bukan tumpukan if/else yang tersebar."
locale: "id"
canonicalId: "cookbook/validation"
canonicalSha256: "34e84b2e176d8b56"
slug: "/id/docs/cookbook/validation"
---

# Validasi masukan dengan tipe penyempurnaan {#validate-input-with-refinement-types}

Validasi masukan adalah tempat umum di mana program menumpuk derau
`if some_check(x) { return Error; }`. Tipe penyempurnaan dan
newtype tervalidasi menangkap invarian di dalam tipenya sendiri, cukup sekali.

## Mulai cepat {#quick-start}

Gabungkan newtype tervalidasi (`Email`), pemeriksaan batas `Validated`
aplikatif, dan skalar yang disempurnakan (`Age`) dalam contoh mandiri yang
dapat dijalankan:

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

### Masalah yang biasa terjadi {#the-usual-problem}

```verum
// Tersebar, mudah terlupakan
fn register(email: Text, age: Int) -> Result<User, Error> {
    if !email.contains(&"@") { return Result.Err(...); }
    if age < 0 || age > 150  { return Result.Err(...); }
    // ... logika bisnis bercampur dengan validasi
    ...
}
```

### Versi penyempurnaan {#refinement-version}

Gunakan tipe penyempurnaan untuk batas yang dapat diputuskan (`Age`, `NonEmptyName`), dan
newtype nominal ketika validasi membutuhkan pencocokan pola saat runtime
(`Email`):

```verum
type Age          is Int  { 0 <= self && self <= 150 };
type NonEmptyName is Text { self.len() > 0 };
type Email        is (Text);          // hanya dibangun melalui parse_email

fn register(email: Email, age: Age, name: NonEmptyName) -> User { ... }
```

`register` tidak lagi dapat menerima data yang tidak valid. Pada batas sistem
Anda mengonversi masukan mentah menjadi nilai yang disempurnakan dan tervalidasi — di situlah
validasi berada, cukup sekali.

### Batas penguraian {#the-parsing-boundary}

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
        Result.Ok(n)                      // fakta cabang membuktikan 0 <= n && n <= 150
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

Pada titik ini `Email`, `Age`, dan `NonEmptyName` sudah terjamin —
kode di hilir memercayainya tanpa memeriksa ulang.

### Menyusun validasi — banyak kesalahan sekaligus {#composing-validations-multiple-errors-at-once}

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

### Memvalidasi rekaman di batas sistem {#validating-records-at-the-boundary}

Verum tidak menyediakan makro `@derive(Validate)` atau deserialisator generik
`parse_json<T>`. Urai payload jaringan secara eksplisit dengan
`core.encoding.json.parse_strict` lalu umpankan `JsonValue` ke dekoder
batas Anda:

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

Kesalahan sintaks (`JsonError`) tetap terpisah dari kesalahan validasi skema dan domain
(`List<ValidationError>`), dan setiap bidang di dalam
`Registration` membawa invarian terverifikasinya.

### Penyempurnaan yang bergantung pada bidang lain {#refinements-that-depend-on-other-fields}

```verum
type Event is {
    start: Instant,
    end:   Instant,
} where self.start < self.end;

// Penyempurnaan tingkat rekaman diverifikasi saat konstruksi.
```

Bangun nilai baru saat memperbarui bidang-bidang yang saling terkait alih-alih
memutasi satu bidang di tempat, sehingga invarian tetap berlaku di setiap
keadaan yang dapat diamati.

### Ketika validasi mahal {#when-validation-is-expensive}

Jika `is_valid_checksum(&bytes)` berorde `O(n)`, jangan letakkan di dalam predikat
penyempurnaan — itu memaksa verifikasi ulang pada setiap konversi. Sebaliknya,
bungkus payload di dalam newtype nominal yang konstruktornya menjadi satu-satunya cara
untuk menghasilkannya:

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

Karena `type Checksummed is (Text);` adalah newtype yang berbeda (tidak seperti
alias transparan `type Checksummed is Text;`), sistem tipe memaksakan
bahwa pemanggil harus melewati `checksum` tanpa menjalankan ulang pemeriksaannya.

### Lihat juga {#see-also}

- **[Pola penyempurnaan](/id/docs/cookbook/refinements)** — idiom
  penyempurnaan yang umum.
- **[Mengurai dan memvalidasi JSON](/id/docs/cookbook/json)** — penguraian JSON
  ketat dan pendekodean rekaman eksplisit.
- **[Pencocokan ekspresi reguler](/id/docs/cookbook/regex)** — mengompilasi
  dan mencocokkan pola dengan `core.text.regex`.
- **[Bahasa → Tipe penyempurnaan](/id/docs/language/refinement-types)** —
  referensi sintaks.
- **[Verifikasi → Refleksi penyempurnaan](/id/docs/verification/refinement-reflection)**
  — kapan suatu predikat memerlukan refleksi.
