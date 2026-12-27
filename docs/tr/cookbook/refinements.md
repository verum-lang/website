---
title: Gerçekten kullanacağınız iyileştirme örüntüleri
description: "İyileştirme türleriyle alan modelleme — yaygın deyimler ve ödünleşimleri."
locale: "tr"
canonicalId: "cookbook/refinements"
canonicalSha256: "b2c5f61abf7c5ecb"
slug: "/tr/docs/cookbook/refinements"
---

# İyileştirme örüntüleri {#refinement-patterns}

İyileştirme türleri (refinement types), bir türe bir yüklem ekler:
iyileştirme türünün her değeri bu yüklemi sağlamak zorundadır. Biçimsel
doğrulama motoru bunu derleme zamanında denetler; iyileştirme dinamik
bir sınırda (seri durumdan çıkarma, FFI) doğrulanmadığı sürece çalışma
zamanı maliyeti yoktur.

Dilbilgisi ve biçimsel ayrıntılar için
[language/refinement-types](/tr/docs/language/refinement-types)
sayfasına bakın. Bu sayfa tariflerin menüsüdür.

## Hızlı Başlangıç {#quick-start}

Doğrudan tür sistemi tarafından denetlenen sınırlı alan takma adları (`Port`,
`Percentage`) ve iyileştirilmiş bir parametre yüklemi tanımlayın:

```verum
type Port is Int { 1 <= self && self <= 65535 };
type Percentage is Float { 0.0 <= self && self <= 100.0 };

fn double_pos(n: Int { self > 0 }) -> Int {
    n * 2
}

fn main() {
    let port: Port = 8080;
    let pct: Percentage = 99.5;
    let doubled = double_pos(21);
    assert_eq(port, 8080);
    assert(pct > 99.0);
    assert_eq(doubled, 42);
    print(f"refinements ok: port={port}, doubled={doubled}");
}
```

## İyileştirme biçimi seçme {#choosing-a-refinement-form}

| Biçim | Sözdizimi | Kapsam | En uygun kullanım |
|---|---|---|---|
| Satır içi tür iyileştirmesi | `Int { self > 0 }` | Tek değer veya takma ad | Yeniden kullanılabilir alan skalerleri (`Port`, `Percentage`, `NonEmpty<T>`) |
| Tüm kayıt `where` | `type R is { ... } where self.head < self.capacity;` | Alanlar arası değişmez | Alanları birbirini kısıtlayan kayıtlar (halka arabellekler, aralıklar) |
| Fonksiyon `requires` | `fn f(a: Int, b: Int) where requires b != 0` | Parametreler arası önkoşul | İki veya daha fazla argüman arasındaki ilişkiler |
| Fonksiyon `ensures` | `where ensures result >= lo && result <= hi` | `result` üzerinde sonkoşul | Aşağı akış çağıranları için çıktı özelliklerini garanti etme |
| Bağımlı `meta` parametresi | `type ExactLen<T, N: meta Int> is List<T> { self.len() == N };` | Derleme zamanı boyut parametresi | Sabit diziler olmadan parametreleştirilmiş uzunluk/boyut sınırları |

## Sayısal sınırlar {#numeric-bounds}

```verum
type Positive<T: Numeric + Zero + Ord> is T { self > T.zero() };
type NonZero<T: Numeric + Zero + Eq>   is T { self != T.zero() };
type NonNeg<T: Numeric + Zero + Ord>   is T { self >= T.zero() };
type Negative<T: Numeric + Zero + Ord> is T { self < T.zero() };

type Percentage            is Float { 0.0 <= self && self <= 100.0 };
type UnitInterval          is Float { 0.0 <= self && self <= 1.0 };
type Probability           is UnitInterval;
type Octet                 is Int   { 0 <= self && self <= 255 };
type Port                  is Int   { 1 <= self && self <= 65535 };
type HttpStatus            is Int   { 100 <= self && self <= 599 };
type UnixTimestamp         is Int   { 0 <= self && self <= 253_402_300_799 };
```

Doğrulama motorunun kanıtlayabildiği yerlerde aritmetik işlemler
iyileştirmeleri korur:

```verum
fn double(p: Positive<Int>) -> Positive<Int> {
    p * 2                                // hâlâ pozitif; derleyici doğrular
}
```

Yüklemi açıkça koruduğu belli olmayan işlemler için derleyici bir kanıt
ister — genellikle `@verify(formal)` veya açık bir `ensures` ifadesi.

## Uzunluk indisli koleksiyonlar {#length-indexed-collections}

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type AtMost<T, N: meta Int>   is List<T> { self.len() <= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };

fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]                                // indeksleme güvenli — iyileştirme bunu kanıtlar
}

fn average(xs: &NonEmpty<Float>) -> Float {
    let total: Float = xs.sum();
    total / (xs.len() as Float)          // bölme güvenli — len > 0
}
```

### Uzunluk indisli vektörler {#length-indexed-vectors}

Statik boyutlu vektörler için iyileştirilmiş bir liste değil, dizi türü
kullanın:

```verum
type Vec3 is [Float; 3];

fn dot(a: &Vec3, b: &Vec3) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]   // uzunluk denetimi yok
}
```

`[Float; 3]`, `List<Float>` türünden ayrı bir türdür; uzunluk bir
yüklemde değil, türün kendisindedir.

## Yapısal değişmezler {#structural-invariants}

```verum
type Sorted<T: Ord> is List<T> { self.is_sorted() };
type Unique<T: Eq>  is List<T> {
    forall i in 0..self.len(), j in (i + 1)..self.len(). self[i] != self[j]
};
type Palindrome     is Text { self == self.reverse() };
type UpperCase      is Text { self == self.to_upper() };
type NoWhitespace   is Text { !self.chars().any(|c| c.is_whitespace()) };
type AsciiOnly      is Text { self.is_ascii() };
```

Yerleşik aritmetik veya sınırlı niceleyiciler yerine kullanıcı tanımlı
fonksiyonlar üzerinden ifade edilen yüklemler yansıma (reflection)
gerektirir; bkz.
[verification/refinement-reflection](/tr/docs/verification/refinement-reflection).

## Örüntü ile doğrulanmış metin {#pattern-validated-text}

Uzunluk ve karakter sınıfı değişmezleri için `Text` türünü doğrudan
karar verilebilir yüklemlerle iyileştirin:

```verum
type NonEmptyText is Text { self.len() > 0 };
type AsciiToken   is Text {
    self.len() > 0 && self.is_ascii() && !self.chars().any(|c| c.is_whitespace())
};
type Hex64        is Text {
    self.len() == 16 && self.chars().all(|c| c.is_ascii_hexdigit())
};
```

Tam düzenli ifade biçimleri (e-postalar, kısa adlar, UUID’ler) için bir
iyileştirme yükleminde `self.matches(...)` **çağırmayın**: `Text.matches`
düzenli bir ifadeyi değerlendirmek yerine düz alt dizgi geçişlerini
yineler ve derleme zamanı iyileştirme denetimi rastgele çalışma zamanı
regex çağrılarını çözümlemez. Bu biçimleri sistem sınırında bir kez
`core.text.regex.Regex.new` ile doğrulayın ve doğrulanan değeri nominal
bir yeni tür (newtype) içine sarın:

```verum
mount core.text.regex.{Regex};

type Email is (Text);

fn parse_email(raw: Text) -> Maybe<Email> {
    let pattern = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    if pattern.is_match(raw.clone()) {
        Maybe.Some(Email(raw))
    } else {
        Maybe.None
    }
}
```

Eksiksiz sınır doğrulama örüntüleri için
[cookbook/regex](/tr/docs/cookbook/regex) ve
[cookbook/validation](/tr/docs/cookbook/validation) sayfalarına bakın.

## Parametreler arası iyileştirmeler {#cross-parameter-refinements}

Bir parametre diğerini kısıtladığında:

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { self >= lo && self <= hi } {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

`hi: Int { self >= lo }` ifadesi "`hi`, `lo` değerinden küçük olmamalıdır"
anlamına gelir. Dönüş iyileştirmesi ise sınırlandırılmış sonuçtur.

Karmaşık parametreler arası kısıtlamalar için `requires` kullanın:

```verum
fn slice_range(s: &Text, start: Int, len: Int) -> Text
    requires 0 <= start
    requires 0 <= len
    requires start + len <= s.len()
{
    s.substring(start, start + len)
}
```

Her çağrı noktasındaki doğrulama yükümlülüğü
`0 <= start && 0 <= len && start + len <= s.len()` koşuludur; herhangi
bir koşul sağlanmazsa derleme çağrıyı reddeder.

## Kayıt düzeyinde değişmezler {#record-level-invariants}

Bir kayıt türü (record type) üzerindeki iyileştirme, alanları birbirine
bağlayarak değerin bütününü kısıtlar:

```verum
type BankAccount is {
    balance:        Float { self >= 0.0 },
    account_number: Text  { self.len() == 10 },
    owner:          Text  { self.len() > 0 },
    last_activity:  Maybe<Instant>,
}
where self.balance == 0.0 || self.last_activity.is_some();
```

Sondaki `where`, tüm kaydı kapsayan bir yüklemdir: "`balance` sıfırdan
farklı olduğunda bir `last_activity` zaman damgası kaydedilmiş
olmalıdır" — yalnızca birden çok alan arasında ifade edilebilen türden
bir değişmez.

### Demet iyileştirmeleri {#tuple-refinements}

```verum
type TimeRange is (Instant, Instant) { self.0 <= self.1 };

fn duration(r: TimeRange) -> Duration {
    r.1 - r.0                            // iyileştirme sayesinde negatif değil
}
```

## İşlemlerden sağ çıkan değişmezler {#invariants-that-survive-operations}

İyileştirmeleri korumak için durum değiştiren fonksiyonlarda `ensures`
tümcelerini kullanın:

```verum
fn insert_sorted<T: Ord>(xs: &mut Sorted<T>, x: T)
    ensures xs.is_sorted()
    ensures xs.len() == old(xs.len()) + 1
{
    let pos = xs.partition_point(|y| *y < x);
    xs.insert(pos, x);
}
```

Biçimsel doğrulama motoru sonkoşulları (postconditions) çözümler:
`partition_point` konumuna ekleme sıralılığı korur ve uzunluk 1 artar.

### Salt okunur gözlem {#read-only-observation}

İyileştirilmiş bir değeri yalnızca *gözlemleyen* yöntemler ücretsizdir:

```verum
implement<T: Ord> Sorted<T> {
    fn max(&self) -> Maybe<T>
        requires self.len() > 0
    {
        self.last()                      // son eleman maksimumdur (sıralı)
    }
}
```

## Fonksiyon sonuçlarında iyileştirme {#refinement-on-function-results}

Dönüş türünü etiketleyin:

```verum
fn abs(x: Int) -> Int { self >= 0 } {
    if x < 0 { -x } else { x }
}

fn is_valid(u: &User) -> Bool {
    u.email.is_some() && u.age >= 0
}

fn validate(u: &User) -> Bool { self implies u.email.is_some() } {
    is_valid(u)
}
```

`Bool` dönüşü üzerindeki `{ self implies u.email.is_some() }`
iyileştirmesi şunu söyler: "sonuç doğruysa, `u.email.is_some()` sağlanır."
*İyileştirilmiş yüklemler* için — bir bayrak ve bir değişmez döndürmek
amacıyla — kullanışlıdır.

## Motorun zaten anladığı iyileştirmeleri kullanma {#using-refinements-the-engine-already-understands}

Bazen yüklem doğrudan yerleşik karar verilebilir teorilerin — aritmetik,
bitsel işlemler, indeksleme, sınırlı niceleyiciler — içinde yer alır ve
hiç yansıma gerektirmez:

```verum
type NonNegative is Float { self >= 0.0 };               // karar verilebilir aritmetik
type Bounded     is Int   { 0 <= self && self <= 100 };  // karar verilebilir aritmetik
type Power2      is Int   { self > 0 && (self & (self - 1)) == 0 }; // bitsel
```

Özel yapısal yardımcılar yansıma gerektirir — yardımcıyı nitelikli
olacak biçimde yazın (saf, tek ifade):

```verum
public pure fn is_sorted_asc<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..(xs.len() - 1). xs[i] <= xs[i + 1]
}

type SortedAsc<T: Ord> is List<T> { is_sorted_asc(self) };
```

Bkz. [verification/refinement-reflection](/tr/docs/verification/refinement-reflection).

## Dönüştürme ve zorlama {#conversion-and-coercion}

İyileştirilmiş türler, taban türlerinin **alt türleridir**.
İyileştirilmiş bir türden taban türüne genişletme otomatiktir:

```verum
fn demote(p: Positive<Int>) -> Int {
    p                                   // otomatik genişletme
}
```

Daraltmak için (`Int` → `Positive<Int>`), yüklemi kanıtlamanız gerekir:

```verum
fn try_positive(x: Int) -> Maybe<Positive<Int>> {
    if x > 0 { Maybe.Some(x) }          // dal koşulu self > 0'ı kanıtlar
    else     { Maybe.None }
}
```

`if x > 0` dalı doğrulama motoruna `x` değerinin `self > 0` koşulunu
sağladığını kanıtlamak için gereken olguyu verir. İyileştirme
denetimlerinin parametreler, dönüşler, alanlar, `let` bağlamaları,
varyant yükleri ve adlandırılmış iyileştirme türleri üzerinde
uygulandığını — genel bir tür argümanının içine yerleştirilmiş yalın
satır içi yüklemler (`Result<Int { self >= 0 }, E>` gibi) üzerinde
uygulanmadığını unutmayın. İyileştirmeyi adlandırılmış bir alan türüne
veya doğrudan dönüş türüne koyun.

## Tuzaklar {#pitfalls}

### Aşırı kısıtlama pahalıdır {#overconstraining-is-expensive}

`NonEmpty<T>` alan bir fonksiyon, her çağırandan derleme zamanında
listenin boş olmadığını kanıtlamasını talep eder. İyileştirmeleri
gerçekten yük taşıyan değişmezler için saklayın.

İyileştirmeleri şu durumlarda tercih edin:
- Değişmez, güvenlik için bir önkoşuldur (indeksleme, bölme).
- Değişmez, doğruluk için yük taşıyıcıdır (bakiye ≥ 0).
- Değişmezin önem kazandığı yer tür sınırıdır.

İyileştirmelerden şu durumlarda kaçının:
- Değişmez fırsatçıdır (performans ipucu).
- Değişmezi yerel olarak kanıtlamak kolay, küresel olarak kanıtlamak zordur.
- Denetimin çalışma zamanı maliyeti ihmal edilebilir düzeydedir (`if` + erken dönüş).

### Monoton olmayan iyileştirmeler {#non-monotone-refinements}

`Sorted<T>`, `.push` ile yalnızca yeni eleman son elemandan `>=`
olduğunda korunur. Sık sık rastgele elemanlar ekliyorsanız `List<T>`
kullanın ve yalnızca sıralılık gerektiğinde `.sort()` ile dönüştürün.

### Değişebilir paylaşılan durum üzerindeki iyileştirmeler {#refinements-on-mutable-shared-state}

`&mut T` üzerindeki iyileştirmeler gözlemler boyunca değişmezleri izler;
ancak iyileştirilmiş bir `T` tutan `Shared<Mutex<T>>`, değişmezi yalnızca
kilit sınırlarında zorlar — `lock()` ile korumayı edinmek ve `drop(guard)`
ile bırakmak arasındaki ara mutasyonlar, iç değeri geçici olarak
belirtim dışı bırakabilir. İyileştirmeleri mutasyon ortasında değil,
**serbest bırakma noktalarında** geçerli olacak şekilde tasarlayın.

### Derleme zamanı maliyeti {#cost-at-compile-time}

Ağır iyileştirmeler doğrulama süresini artırır. Derleme süreleri uzarsa
sıcak noktaları `@verify(fast)` ile açıklayın veya kritik olmayan yollarda
`@verify(runtime)` kullanın.

## Ayrıca bakınız {#see-also}

- **[language/refinement-types](/tr/docs/language/refinement-types)** —
  sözdizimi referansı.
- **[verification/refinement-reflection](/tr/docs/verification/refinement-reflection)** —
  hangi fonksiyonların yansıtıldığı ve neye dönüştükleri.
- **[language/dependent-types](/tr/docs/language/dependent-types)** —
  bir iyileştirmenin türde bir değere gereksinim duyduğu durumlar.
- **[verification/smt-routing](/tr/docs/verification/smt-routing)** —
  zor iyileştirmelerin nasıl yönlendirildiği.
- **[tutorials/refinement-types](/tr/docs/tutorials/refinement-types)** —
  çalışılmış bir örnek.
- **[tutorials/verified-data-structure](/tr/docs/tutorials/verified-data-structure)** —
  mutasyonlardan sağ çıkan iyileştirmeler.
