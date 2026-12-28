---
sidebar_position: 11
title: Protokoller
description: "Küçük bir Serialize/Deserialize çatısı oluşturun ve Verum'un arayüz sistemini uygulamalı olarak öğrenin."
locale: "tr"
canonicalId: "tutorials/protocols"
canonicalSha256: "33dc0835eb1dad6f"
slug: "/tr/docs/tutorials/protocols"
---

# Eğitim: Protokoller {#tutorial-protocols}

Protokoller Verum'un arayüzleridir — Rust'taki trait'lere veya Haskell'deki
tür sınıflarına (type classes) eşdeğerdir. Bu eğitim sıfırdan **küçük bir
serileştirme çatısı** oluşturur: protokolü tanımlayın, çekirdek türler için
gerçekleştirin, kullanıcı türleri için türetin ve soysal (generic) türler +
protokol kısıtlarının nasıl birleştiğini görün.

**Süre: 45 dakika.**

**Ön koşullar:** soysal türler ([dil turundan](/tr/docs/getting-started/tour)),
temel desen eşleme.

## Adım 1 — Protokolü tanımlayın {#step-1-define-the-protocol}

```verum
// src/serialize.vr
public type Serialize is protocol {
    fn write(&self, out: &mut SerializeBuf);
};

public type SerializeBuf is { bytes: List<Byte> };

implement SerializeBuf {
    public fn new() -> Self {
        Self { bytes: List.new() }
    }

    public fn push_byte(&mut self, b: Byte) {
        self.bytes.push(b);
    }

    public fn push_bytes(&mut self, b: &[Byte]) {
        self.bytes.extend_from_slice(b);
    }

    public fn into_bytes(self) -> List<Byte> {
        self.bytes
    }
}
```

Bir `Serialize` gerçekleştiriminin tek görevi baytlarını tampona yazmaktır.
Tampon API'si basitlik için somuttur (çıktı üzerinde soysal değildir);
gerçek bir çatı bir `Write` protokolü kullanırdı. Oraya geleceğiz.

## Adım 2 — İlkel türler için gerçekleştirin {#step-2-implement-for-primitives}

```verum
// src/impls.vr
mount self.serialize.*;

implement Serialize for Int {
    fn write(&self, out: &mut SerializeBuf) {
        let bytes = self.to_le_bytes();       // little-endian, 8 bayt
        out.push_bytes(&bytes[..]);
    }
}

implement Serialize for Bool {
    fn write(&self, out: &mut SerializeBuf) {
        out.push_byte(if *self { 1 } else { 0 });
    }
}

implement Serialize for Text {
    fn write(&self, out: &mut SerializeBuf) {
        let bytes = self.as_bytes();
        let len = bytes.len();
        (len as Int).write(out);              // uzunluk ön eki
        out.push_bytes(bytes);
    }
}
```

Her gerçekleştirim bir tariftir. `Text` içindeki özyinelemeye dikkat
edin — `(len as Int).write(out)`, `Int` gerçekleştirimini çağırır.

## Adım 3 — Bir demet (tuple) için gerçekleştirin {#step-3-implement-for-a-tuple}

Protokoller soysal türlerle birleşir:

```verum
implement<A: Serialize, B: Serialize> Serialize for (A, B) {
    fn write(&self, out: &mut SerializeBuf) {
        self.0.write(out);
        self.1.write(out);
    }
}
```

Artık `(42, "hello")`, `(true, false)` ve bileşenleri `Serialize` olan
herhangi bir çift otomatik olarak çalışır.

## Adım 4 — Protokolü kullanın {#step-4-use-the-protocol}

```verum
// src/main.vr
mount self.serialize.*;
mount self.impls.*;

fn main() {
    let mut out = SerializeBuf.new();
    42.write(&mut out);
    "hello".write(&mut out);
    (true, 100).write(&mut out);

    let bytes = out.into_bytes();
    print(f"wrote {bytes.len()} bytes: {bytes:?}");
}
```

```bash
$ verum run
wrote 30 bytes: [42, 0, 0, 0, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 104, 101, 108, 108, 111, 1, 100, 0, 0, 0, 0, 0, 0, 0]
```

## Adım 5 — `List<T>` için gerçekleştirin {#step-5-implement-for-list}

```verum
implement<T: Serialize> Serialize for List<T> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);        // uzunluk ön eki
        for item in self.iter() {
            item.write(out);
        }
    }
}
```

Bununla birlikte `List<Int>`, `List<Text>` ve `List<(Bool, Int)>` türlerinin
tümü serileştirilebilir — derleyici doğru gerçekleştirim zincirini kurar.

## Adım 6 — Kullanıcı türleri için türetin (`@derive`) {#step-6-derive-for-user-types}

`src/serialize.vr` içindeki özel `Serialize` protokolümüz için, bir kayıt
türü adına bunu gerçekleştirmek bildirim sırasıyla alan
gerçekleştirimlerini bileştirir:

```verum
type User is {
    id:    Int,
    name:  Text,
    admin: Bool,
};

implement Serialize for User {
    fn write(&self, out: &mut SerializeBuf) {
        self.id.write(out);
        self.name.write(out);
        self.admin.write(out);
    }
}

fn main() {
    let u = User { id: 42, name: "Alice", admin: true };
    let mut out = SerializeBuf.new();
    u.write(&mut out);
    print(f"{out.into_bytes().len()} bytes");
}
```

Her kayıt için bu basmakalıp kodu elle yazmak yorucu olurdu. Standart
kütüphanenin `core.base.serde.Serialize` protokolü için derleyici yerleşik
bir `@derive(Serialize)` makrosu sunar:

```verum
mount core.base.serde.{Serialize as StdSerialize, Serializer};

@derive(Serialize)
type ApiUser is {
    id:    Int,
    name:  Text,
    admin: Bool,
};
```

Yerleşik `@derive(Serialize)` makrosu `core.base.serde.Serialize`
protokolünü hedefler — şunu üretir:

```verum
// Yerleşik @derive(Serialize) tarafından genişletildi:
implement StdSerialize for ApiUser {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S.Ok, S.Error> {
        let mut state = serializer.serialize_struct("ApiUser", 3)?;
        state.serialize_field("id", &self.id)?;
        state.serialize_field("name", &self.name)?;
        state.serialize_field("admin", &self.admin)?;
        state.end()
    }
}
```

Toplam türleri için yerleşik `@derive(Serialize)` varyant etiketini ve
yükünü serileştirici arayüzü üzerinden yayar. `core.base.serde.Serialize`
protokolünü hedeflediğinden (ve özel bir `write(&mut SerializeBuf)`
yöntemini hedeflemediğinden), Adım 1–5'teki gibi *özel* bir kablo
protokolünü türetmek kullanıcı tanımlı bir `@derive_macro("Name")` işleyicisi
kullanır.

Kendi türetme makronuzu nasıl yazacağınızı görmek için
[cookbook/write-a-derive](/tr/docs/cookbook/write-a-derive) sayfasına
bakın — aynı mekanizmadır.

## Adım 7 — İkinci bir protokol ekleyin (`Deserialize`) {#step-7-add-a-second-protocol-deserialize}

```verum
public type Deserialize is protocol {
    fn read(input: &mut DeserializeBuf) -> Result<Self, DeserializeError>;
};

public type DeserializeBuf is {
    bytes: List<Byte>,
    pos:   Int,
};

implement DeserializeBuf {
    public fn new(bytes: List<Byte>) -> Self {
        Self { bytes, pos: 0 }
    }

    public fn read_byte(&mut self) -> Result<Byte, DeserializeError> {
        if self.pos >= self.bytes.len() {
            return Result.Err(DeserializeError.Eof);
        }
        let b = self.bytes[self.pos];
        self.pos += 1;
        Result.Ok(b)
    }

    public fn read_bytes(&mut self, n: Int) -> Result<&[Byte], DeserializeError> {
        if self.pos + n > self.bytes.len() {
            return Result.Err(DeserializeError.Eof);
        }
        let slice = &self.bytes[self.pos..self.pos + n];
        self.pos += n;
        Result.Ok(slice)
    }
}

type DeserializeError is Eof | InvalidData(Text);
```

Ve gidiş-dönüş (round-trip):

```verum
implement Deserialize for Int {
    fn read(input: &mut DeserializeBuf) -> Result<Self, DeserializeError> {
        let b = input.read_bytes(8)?;
        Result.Ok(Int.from_le_bytes([b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7]]))
    }
}
```

## Adım 8 — Protokol genişletme (`extends`) {#step-8-protocol-extension-extends}

Protokolleri `extends` ile birleştirin:

```verum
public type Serde is protocol extends Serialize + Deserialize {};

// `extends` yukarı yönlü üst protokol gereksinimini bildirir; bu kapsayıcı
// gerçekleştirim her ikisini de gerçekleştiren her türe `Serde` kazandırır.
implement<T: Serialize + Deserialize> Serde for T {}

fn roundtrip<T: Serde>(value: &T) -> Result<T, DeserializeError> {
    let mut out = SerializeBuf.new();
    value.write(&mut out);
    let mut input = DeserializeBuf.new(out.into_bytes());
    T.read(&mut input)
}
```

`Serde` bir **işaretleyici protokoldür** (marker protocol) — yöntem
eklemez ve yukarıdaki kapsayıcı gerçekleştirimle birlikte hem `Serialize`
hem de `Deserialize` protokollerini gerçekleştiren her tür `T: Serde`
koşulunu sağlar. Bir sınırda tüm gidiş-dönüşü talep etmek için
kullanışlıdır.

## Adım 9 — İlişkili türler {#step-9-associated-types}

Belirli bir tür üreten bir protokol için:

```verum
public type IntParseError is InvalidInt(Text);

public type Parser is protocol {
    type Output;
    fn parse(&self, input: &Text) -> Result<Self.Output, IntParseError>;
};

type IntParser is ();

implement Parser for IntParser {
    type Output = Int;
    fn parse(&self, input: &Text) -> Result<Int, IntParseError> {
        input.trim().parse_int().map_err(|e| IntParseError.InvalidInt(e.message))
    }
}
```

İmzadaki `Self.Output`, gerçekleştiricinin seçtiği türe başvurur.
`IntParser.parse(&"42")` çağrısı size `Result<Int, IntParseError>` verir
— tür sistemi bu seçimi yayar.

## Adım 10 — Soysal ilişkili türler (GAT'ler) {#step-10-generic-associated-types-gats}

Bir ilişkili tür kendi başına parametreler alabilir; böylece
gerçekleştirici tek bir tür yerine bir tür *kurucusu* sağlar:

```verum
public type Wrapper is protocol {
    type Wrapped<T>;
    fn wrap<T>(&self, x: T) -> Self.Wrapped<T>;
};
```

Gerçekleştirim bunu aynı sayıda parametreyle bağlamalıdır —
`type Wrapped = List<Int>;` değil, `type Wrapped<T> = List<T>;`.

GAT'ler yüksek mertebeli (higher-kinded) soyutlamalar için kullanılan
araçtır. Burada bir yaşam süresinin parametre **olmadığına** dikkat edin:
`type Iter<'a>` ayrıştırılır, ancak yaşam süresi ek açıklamaları denetleyici
tarafından atılır; dolayısıyla bu yazım hiç parametresi olmayan bir ilişkili
tür bildirir. Bkz.
[language/protocols](/tr/docs/language/protocols#generic-associated-types-gats).

## Adım 11 — Özelleştirme (`@specialize`) {#step-11-specialisation}

Daha özgü bir gerçekleştirimin daha hızlı olduğu türler için
`@specialize` kullanın:

```verum
@specialize
implement Serialize for List<Byte> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);
        out.push_bytes(self.as_slice());    // tek memcpy, öğe başına çağrı yok
    }
}
```

Soysal `implement<T: Serialize> Serialize for List<T>`, `List<Int>` veya
`List<Text>` için çalışmaya devam eder; derleyici özelleştirilmiş
sürümü yalnızca `List<Byte>` için kullanır.

## Ne inşa ettiniz {#what-you-built}

Minimal ama gerçek bir serileştirme çatısı:

- Somut bir bayt tamponu için `Serialize` / `Deserialize` protokolleri.
- İlkel türler, demetler, `List<T>` ve kullanıcı kayıtları için
  gerçekleştirimler ile yerleşik `@derive(Serialize)` makrosunun
  `core.base.serde.Serialize` protokolünü nasıl hedeflediği.
- Her ikisini de genişleten işaretleyici protokol olarak `Serde`.
- İlişkili türler (`Parser.Output`).
- `List<Byte>` için özelleştirme.

Ve bu süreçte şunları gördünüz:

- Protokol tanımları ve gerçekleştirimleri.
- Protokollerle sınırlandırılmış soysal parametreler.
- `extends` ile protokol genişletme.
- Özyinelemeli protokol çağrıları (`Text`, `Int` gerçekleştirimini çağırır).
- `@derive(...)` üzerinden türetme mekanizması.

## Sırada ne okumalı {#what-to-read-next}

- **[language/protocols](/tr/docs/language/protocols)** — GAT'ler,
  negatif kısıtlar, özelleştirme, tutarlılık (coherence).
- **[language/generics](/tr/docs/language/generics)** — tür parametreleri,
  kısıtlar, HKT'ler.
- **[cookbook/write-a-derive](/tr/docs/cookbook/write-a-derive)** —
  kendi `@derive(...)` makronuzu nasıl yazacağınız.
- **[language/metaprogramming](/tr/docs/language/meta/overview)** —
  türetmenin `meta fn` / `quote` temeli.
- **[`stdlib/base`](/tr/docs/stdlib/base)** — standart kütüphanenin
  sunduğu protokoller (Eq, Ord, Hash, Clone, Display, Debug, Default vb.).
