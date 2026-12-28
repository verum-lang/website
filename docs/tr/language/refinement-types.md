---
sidebar_position: 4
title: İyileştirme Türleri
description: "Verum dokümantasyonu: İyileştirme Türleri."
locale: "tr"
canonicalId: "language/refinement-types"
canonicalSha256: "028137b4615b80f1"
slug: "/tr/docs/language/refinement-types"
---

# İyileştirme Türleri {#refinement-types}

Bir **iyileştirme türü**, o türdeki her değerin sağlaması gereken bir
yüklemle birlikte bir türdür. Yüklemler Verum’un iyileştirme parçasında —
SMT katmanının doğrudan akıl yürütebildiği karar verilebilir bir alt
kümede — yazılır.

## Hızlı Başlangıç {#quick-start}

Pozitiflik ve sıfırdan farklı bölme ön koşullarını doğrudan derleme zamanında doğrulanan iyileştirme türleri (`Positive`, `NonZero`) olarak kodlayın:

```verum
type Positive is Int { self > 0 };
type NonZero is Int { self != 0 };

fn safe_div(a: Int, b: NonZero) -> Int {
    a / b
}

fn main() {
    let n: Positive = 24;
    let d: NonZero = 6;
    assert_eq(safe_div(n, d), 4);
    print(f"refinement-types ok: {safe_div(n, d)}");
}
```

## Sözdizimi {#syntax}

Üç eşdeğer biçim:

```verum
// 1. Satır içi, bir tür tanımında
type Positive is Int { self > 0 };

// 2. Bir tür ifadesinde
fn square_area(side: Float { self >= 0.0 }) -> Float { side * side }

// 3. Bir alanda
type User is {
    age: Int { 0 <= self && self <= 150 },
};
```

Üçü de aynı çekirdek yapıya indirgenir: bir taban türü `B` artı
literatürde `{x: B | P(x)}` olarak yazılan `P(x)` yüklemi.

## Bir yüklemde neler yer alabilir {#what-can-go-in-a-predicate}

İyileştirme dili kasıtlı olarak küçük ve karar verilebilirdir:

- **Karşılaştırmalar**: `==`, `!=`, `<`, `<=`, `>`, `>=`.
- **Mantıksal bağlaçlar**: `&&`, `||`, `!`.
- **Aritmetik**: `+`, `-`, `*`, `/`, `%` (doğrusalsızlık, daha güçlü doğrusalsız çekirdeğe sahip arka uca yönlendirilir).
- **Bit düzeyinde**: `&`, `|`, `^`, `<<`, `>>`.

:::info{title="Değeri ne adlandırır ve bir yazım hatasında ne olur"}
Yüklemin biçimi, değeri hangi adların bağlayacağını belirler:

- Satır içi bir iyileştirme, `Int{ it >= 0 }` örneğinde olduğu gibi `self`
  veya `it` adlarını kabul eder.
- Satır içi bir meta tanım kümesi parametre adını da kabul eder:
  `N: meta USize {N > 0}`.
- `T where |x| x > 0` gibi açık bir bağlayıcı yalnızca `x`’i bağlar.
  Ayrıca `it` veya `self`’i bağlamaz.

**Yüklemdeki diğer tüm adlar kapsam içinde olmalıdır.** Bilinmeyen bir ad
`error<E100>: unbound variable in refinement predicate` hatası üretir.
Örneğin, `type P is Int { slef > 0 };` reddedilir çünkü `slef` iyileştirilen
değeri adlandırmaz.

Bu denetim bir **tür bildiriminin kendi** yüklemine uygulanır. Bir
parametre üzerindeki iyileştirme bir kardeş parametreyi adlandırabilir —
`fn combinations(n: Int{>= 0}, k: Int{>= 0, <= n})` doğrudur — ve bu adlar
işlev yerelindedir; dolayısıyla bu konum tahmin edilmek yerine
yargılanmadan bırakılır.
:::

- **Alan erişimi**: `self.field`, `self.field.subfield`.
- **Dizinleme**: `xs[i]`, `xs[i..j]`.
- **Yansıtılan işlevlere çağrılar**: saf, tek ifadeli bir kullanıcı işlevi
  çözücüye bir tanım olarak yansıtılır (bkz.
  [İyileştirme yansıması](/tr/docs/verification/refinement-reflection)).
- **Niceleyiciler** (sınırlı): `forall i in 0..n. P(i)`, `exists i in xs. P(i)`.
- **Yerleşik yüklemler**: `self.is_sorted()`, `self.is_empty()`,
  `self.contains(x)` vb.

Genel işlev çağrıları, özyineleme, mutasyon ve G/Ç yüklemlerde
**yasaktır**.

### Bağımlı çağrılar sözcüksel kapsamı korur {#dependent-calls-preserve-lexical-scope}

Bir yüklem daha önceki işlev parametrelerine bağlı olabilir. Bir çağrıda bu
parametreler eşzamanlı olarak yerine konur: çağıran taraftaki bir ifade,
değişken adları çağrılan tarafta da geçse bile anlamını korur. Yüklemin
kendi öznesi ayrı olarak bağlı kalır. Yerel `let`, kapanış, eşleme
(`match`) ve niceleyici bağlamaları çağıranın değişkenlerini yakalayamaz;
bu ayrımı korumak için içsel bir bağlayıcı yeniden adlandırılabilir.

Desteklenmeyen bir kapsam veya bağımlı tür taşıma kuralı gerektiren bir
yapı derleyici hatası üretir. Kapsamın korunması tek başına yüklemin doğru
olduğunu kanıtlamaz. Özellikle `W0500`, yükümlülüğün doğrulanmadığı ve o
noktada zorunlu kılınmadığı anlamına gelir; bu uyarıyla başarılı bir
derleme bir kanıt ya da çalışma zamanı denetimi vaadi değildir.

## İyileştirmelerin denetlendiği yerler {#where-refinements-get-checked}

Bir değerin iyileştirilmemiş bir türden iyileştirilmiş bir türe aktığı her yer.

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, 2);      // somut bir sıfır olmayan bölen
    if x != 0 {
        divide(10, x);  // TAMAM: akışa duyarlı iyileştirme x'i güçlendirir
    }
}
```

Derleyicinin akışa duyarlı analizi `if` dalı içinde `x`’i `Int` türünden
`Int { self != 0 }` türüne daraltır, böylece ikinci çağrı başarılı olur.

### Hangi konumlar denetim taşır {#which-positions-carry-a-check}

"Bir değerin iyileştirilmiş bir türe aktığı her yer" amaçlanan davranıştır.
Bugün bunu taşıyan konumlar şunlardır:

| İyileştirmenin yazıldığı yer | Denetleniyor |
|---|---|
| Bir parametrenin türü | evet |
| Bir dönüş türü | evet |
| Bir kayıt alanının türü | evet |
| Parçalama (destructuring) dahil bir `let` ek açıklaması | evet |
| Bir varyant yükü — `Consistent(Int{it >= 0})` | evet |
| **Adlandırılmış bir türün** arkasında — `type Positive is Int{it > 0}` | evet |
| Bir **jenerik argümanın** içinde — `Result<Int{it >= 0}, E>`, `List<Int{it > 0}>` | **hayır** |

Adlandırılmış tür satırı açıkça belirtilmeye değer çünkü programların
gerçekte kullandığı yazım budur — alan türünü bir kez adlandırırsınız
(`Positive`, `Port`, `NonEmpty`) ve sonrasında her yerde o adı
yazarsınız. Derleyicinin çürütebildiği bir değer derleme zamanında
reddedilir (`error<E500>: refinement constraint failed`); çözülmemiş bir
yükümlülük ise tanılama çıktısının ve doğrulama kipinin incelenmesini
gerektirir; çalışma zamanı denetimine sahip olduğu varsayılmamalıdır.

Bir kütüphane arşivi, adlandırılmış bir iyileştirmenin hem bildirilen taban
temsilini hem de özgün yüklemini saklar. Bellek yerleşimi ve sahiplik tabanı
kullanır; türleme ve üretilen çalışma zamanı denetimleri ise seçilen
bildirimin yüklemini kullanır. Nitelemeli ve yeniden adlandırılmış içe
aktarmalar, başka bir modül aynı tür adını bildirse bile bu sahibi korur.
Taban temsil ne yüklemi kanıtlar ne de taban türle anlamsal eşitlik kurar.
VBC tür kimliği sorguları, yüklemi temsil edilemediğinde taban türün
kimliğini döndürmek yerine iyileştirilmiş taşıyıcıları reddeder.

Bayt kodu üretimi bir çalışma zamanı yüklemi seçtiğinde, bunun çözümlenememesi
veya derlenememesi bir hatadır; derleyici doğrulamasını sessizce atlayamaz.
Varyant yükü denetimleri de benzer şekilde seçilen türün bildirimini
gerektirir: yalnızca bir kurucu adı ve etiketi yeterli değildir. Çalışma
zamanı denetimleri her iki örtük özne adını (`it` ve `self`) veya açıkça
bir bağlayıcı bildirildiğinde yalnızca onu korur.

Adlandırılmış parametre, dönüş ve bağlama ek açıklamaları için çalışma zamanı
indirgemesi bildirilen takma ad zincirini izler ve her yüklemi kendi modülünde,
bildirilen tür ve değer argümanları altında denetler. Tüketici yerel
değişkenleri ve aynı adlı yardımcı işlevler veya sabitler bu bağlamaların
yerini alamaz. Derlenen bir yüklem `Bool` üretmelidir; bir tamsayı veya
yineleyici doğruluk değeri değildir. Jenerik olmayan varyant yükü yüklemleri
de bildirim modüllerini korur.

Bileşik atama dahil olmak üzere kayıt oluşturma ve alan ataması, alanı
tam bildirilen kayıt uygulamasından seçer. Bunların çalışma zamanı denetimleri,
sahip modüldeki iyileştirilmiş alan takma adlarını izler. Derlenen kütüphaneler,
yeni bir tüketicide bu denetimleri gerçekleştirmek için gereken bildirimleri
ve yardımcı bağımlılıkları saklar; erişilemeyen bir bildirim veya yüklem
bayt kodu üretimini engeller.

Diğer saklanan alan değerlerine bağlı yüklemler ve tam olarak örneklenmiş
jenerik varyant yükleri hâlâ tam bildirim kapsamı aktarımından yoksundur.
Adlandırılmış ek açıklamaların desteklenmesi bu garantileri sağlamaz.

Son satır bilinmesi gereken satırdır çünkü bildirimde bunu işaret eden
hiçbir şey yoktur: iyileştirme kabul edilir, bir garanti gibi okunur ve
hiçbir denetim üretilmez. Bunun nedeni, kendi bildirimi (`Result<T, E>`)
hiçbir iyileştirme taşımayan bir jeneriğin *örneklenmesidir*; dolayısıyla
yüklemi tutan bir bildirim yeri yoktur.

Orada bu garantiye ihtiyacınız varsa, onu taşındığı yere koyun —
iyileştirilmiş bir alana sahip adlandırılmış bir türe veya değeri üreten
işlevin iyileştirilmiş dönüş türüne:

```verum
// Denetlenmez: iyileştirme bir tür argümanı üzerinde taşınır.
fn stored() -> Result<Int{it >= 0}, Text> { Result.Ok(0) }

// İyileştirme dönüş türüdür.
fn count() -> Int{it >= 0} { 0 }
```

### Bileşik değerleri okuma ve değiştirme {#reading-and-replacing-compound-values}

Bir iyileştirme, taşıyıcısının okunabilir yapısını korur. `.0` ve `.1` gibi
demet yansıtmaları, adlandırılmış iyileştirmeler, takma adlar ve her üç
katmandaki referanslar üzerinden çalışır. Dizin ve sonuç türü taşıyıcıya
göre denetlenir; bir skalerin iyileştirilmesi o skaleri demet yapmaz.

Bir alanı okumak, kapsayan değeri değiştirme izni vermez. Yansıtmalı atama
ve değiştirilebilir alan ödünç alma, iyileştirilmiş bir taşıyıcının bir
parçasını mutasyona açacaksa reddedilir. Bunun yerine bütün değeri,
bildirilen türünü sağlayan başka bir değerle değiştirin. Bu kısıtlama,
işlevler tarafından döndürülen takma adlar ve referanslar üzerinden de
geçerlidir; derleyici henüz keyfi alan güncellemeleri için değişmez
korumasını kanıtlamamaktadır.

Takma adlar üzerinden seçilen metotlar, bildirilen hesaplama özelliklerini
ve jenerik yükümlülüklerini korur. Saf bir çağıran, bir takma ad üzerinden
giderek saf olmayan bir metodu çağırma izni elde edemez.

## Yaygın örüntüler {#common-patterns}

### Sıfır olmayan / pozitif {#nonzero-positive}

```verum
type NonZero<T: Numeric>  is T { self != T.zero() };
type Positive<T: Numeric> is T { self > T.zero() };
type NonNeg<T: Numeric>   is T { self >= T.zero() };
```

### Sınırlı aralıklar {#bounded-intervals}

```verum
type Percentage   is Float { 0.0 <= self && self <= 100.0 };
type Probability  is Float { 0.0 <= self && self <= 1.0 };
type Octet        is Int   { 0 <= self && self <= 255 };
```

### Uzunluk iyileştirmeli koleksiyonlar {#length-refined-collections}

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };
```

### Sıralılık / yapı {#sortedness-structure}

```verum
type Sorted<T: Ord> is List<T> { self.is_sorted() };
type Unique<T: Eq>  is List<T> {
    forall i in 0..self.len().
        forall j in (i + 1)..self.len().
            self[i] != self[j]
};
type Palindrome     is Text    { self == self.reverse() };
```

### Metinsel biçim {#textual-shape}

`Bool` döndüren açık bir doğrulayıcı kullanın. `Text.matches` bir düzenli
ifade yüklemi değil, bir alt dizge yineleyicisidir ve bir metin iyileştirmesi
kuramaz. Standart kütüphanenin
[yapılandırma tanımlayıcıları](/tr/docs/stdlib/configuration#error-taxonomy)
sınırlı bir ASCII adlandırma dil bilgisi için bayt tabanlı bir doğrulayıcı
kullanır.

## Oluşturma anında iyileştirmenin kanıtlanması {#proving-the-refinement-at-construction}

İyileştirilmiş bir değer oluşturduğunuzda, SMT çözücüsü yüklemin
sağlandığını kanıtlamalıdır.

```verum
fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]   // güvenli: xs.len() > 0, dolayısıyla xs[0] iyi tanımlıdır
}

fn try_first<T: Copy>(xs: &List<T>) -> Maybe<T> {
    if xs.len() > 0 {
        // Bu dal içinde xs'in iyileştirmesi yükseltilir.
        let nonempty: &NonEmpty<T> = xs;  // boşaltma: xs.len() > 0 ✓
        Maybe.Some(first(nonempty))
    } else {
        Maybe.None
    }
}
```

## İyileştirmeler olarak sonkoşullar {#postconditions-as-refinements}

`where ensures P`, dönüş türü üzerindeki bir iyileştirmedir:

```verum
fn abs(x: Int) -> Int { self >= 0 }
    where ensures result == if x >= 0 { x } else { -x }
{
    if x >= 0 { x } else { -x }
}
```

Dönüş türü iyileştirmesindeki `self` dönüş değerine başvurur; `ensures`
tümcesinde `result` da kullanılabilir.

## Otomatik gerektirme denetimleri {#automatic-implication-checks}

Alt tür denetleyicisi, bir çözücüyü çağırmadan doğrudan `Int`
iyileştirmeleri arasındaki gerektirmeleri kanıtlayabilir. Mantıksal
değişmezleri, tümellemeleri (`&&`), tikellemeleri (`||`) ve iyileştirme
öznesinin `Int` ile temsil edilebilen eksiksiz bir tamsayı değişmeziyle
karşılaştırmalarını destekler. Kayıtlı bağlamayı korur: `self` ve `it`
örtük özneyi adlandırırken, açık bir bağlayıcı yalnızca kendi öznesini
adlandırır.

Baştaki bir karşılaştırma özneyi atlayabilir. Alışılmış işleç önceliği
geçerlidir; dolayısıyla `== 1 || == 2 && > 1`, `it == 1 || (it == 2 && it > 1)`
anlamına gelir. `1` değeri ilk seçeneği sağlar.

```verum
fn keep(x: Int { self == 1 }) -> Int { == 1 || == 2 && > 1 } { x }
```

Bu denetleyici sınırlı bir mantıksal türetme kurar ve sertifikasını tam
ifadelere ve gerektirme yönüne göre denetler. Sayısal zayıflatma, uç
nokta değerlerinde taşma yapmadan tamsayı karşılaştırma kurallarını
kullanır. Çağrılar, serbest değişkenler, özne üzerindeki aritmetik, özel
karşılaştırmalar ve kayan noktalı yüklemler başka doğrulama mekanizmaları
gerektirir; kaynak metinleri benzer göründüğü için geçerli hâle gelmezler.

Kanıtlanmamış bir gerektirme veya tükenmiş bir arama bütçesi hiçbir kanıt
sağlamaz. Özellikle bir değerin `Int` türünde olduğunu bilmek, `Int`’in
keyfi bir iyileştirmesini kurmaz. Bu otomatik yol SMT destekli
yükümlülüklerden ayrıdır ve her dil konumunun iyileştirmelerini zorunlu
kıldığını kanıtlamaz; aşağıdaki sınırlamalar hâlâ geçerlidir.

## Protokol kanıtı {#protocol-evidence}

Bir protokol uygulaması tam olarak kendi alıcı türüne aittir. Bir
iyileştirmeden taşıyıcısına yapılan bir değer dönüşümü bir protokol
tanığını aktarmaz. Tersine, taşıyıcı için bir uygulama üreticilerin veya
mutasyon yapan metotların bir iyileştirmeyi koruduğunu kanıtlamaz.
Gerekli uygulamayı iyileştirilmiş türün kendisi için bildirin ve
denetleyin.

Taşıyıcı ve iyileştirilmiş uygulamalar farklı ilişkili çıktılara sahip
olabilir; bir yükümlülük eşleşen uygulamanın çıktısını denetler. Sembolik
bir alıcı, kendi sınırlarından kanıt olmaksızın somut bir iyileştirilmiş
tanığı ödünç alamaz.

## SMT ile ilişkisi {#relation-to-smt}

İyileştirmeler:
- Verum’un ifade sözdiziminde **yazılır**;
- Derleme zamanında SMT-LIB’e **çevrilir**;
- SMT katmanı tarafından **boşaltılır** (yetenek yönlendiricisi bağdaştırıcıyı seçer);
- Son ikili dosyadan **silinir**.

Derleyici doğrudan bir iyileştirmeyi statik olarak bilinen bir değere
karşı çürüttüğünde (örneğin `b: Int { self != 0 }` parametresine `0`
geçirmek gibi), `verum check` çağrıyı `error<E500>: refinement constraint failed`
ile reddeder. İşlev sözleşmesi tümceleri (`requires` / `ensures`)
`verum verify` tarafından boşaltılır; bu araç işlev başına kararları
bildirir ve başarısızlık durumunda ihlal edilen yükümlülüğü tanımlar —
örneğin `requires b != 0` koşuluna sahip bir işlevi `0` ile çağırmak
`verum verify` aracında `Violates: call to '...' requires b != 0 (precondition)`
ile başarısız olur.

## Sınırlamalar {#limitations}

- **Karar verilebilir parçanın dışındaki yüklemler reddedilmez, bildirilir.**
  Derleyici yüklemi ayrıştırır, kısıtlamanın o noktada zorunlu kılınmadığını
  belirtmek için `warning<W0500>` yayar ve devam eder — bu Verum’un
  kademeli doğrulama modeliyle uyumludur. Karar verilen denetimlerin
  kararsız yüklemlerden ayırt edilebilmesi için hem ihlal eden hem de
  sağlayan değerler aşağıda gösterilmiştir:

  | yüklem | ihlal | sağlama |
  |---|---|---|
  | `Int{it >= 10}` | `error<E500>` | temiz |
  | `Int{it * 2 >= 10}` | `error<E500>` | temiz |
  | `Int{(it, 0).0 >= 10}` | `error<E500>` | temiz |
  | `Int{f"{it}" == "…"}` | `error<E500>` | temiz |
  | `Int{[it][0] >= 10}` | `warning<W0500>` | `warning<W0500>` |
  | `Int{twice(it) >= 10}` | `warning<W0500>` | `warning<W0500>` |

  İlk dört yüklem kararlıdır: kendilerini ihlal eden bir değeri reddeder,
  sağlayan bir değeri kabul ederler. Son ikisi ise öyle değildir ve tahmin
  yürütmek yerine her iki kutuplulukta da uyarı verir — çözücünün açamadığı
  bir işlevi çağıran veya bir listeyi dizinleyen bir yüklem ayrıştırılır
  ve zorunlu kılınmadan bırakılır. Aynı `W0500` uyarısı negatif veya
  parantezlenmiş derleme zamanı değerleri (`-5`, `(5)`) ve yalın yüklem
  adları (`Int{is_positive}` veya `Int where is_positive`) için de
  tetiklenir.

  Uyarı yüklemi adlandırır ve ne yapılması gerektiğini söyler:

  > `{… >= 10}` iyileştirmesi derleme zamanında bilinen bir değere karşı
  > doğrulanmadı (SMT çözücüsü `unknown` döndürdü), bu nedenle kısıtlama
  > burada zorunlu kılınmıyor — yüklemi çözücünün karar verdiği terimlerle
  > (karşılaştırmalar, aritmetik, `&&`/`||`/`!`) ifade edin veya kodda
  > açıkça denetleyin

  Bir iyileştirmeye güvenen herkes için bundan iki sonuç çıkar. Temiz
  derlenen bir yüklem *denetlenmiştir*; `W0500` ile derlenen bir yüklem
  *ayrıştırılmıştır*. Ayrıca uyarı yalnızca değerin derleme zamanında
  bilindiği yerlerde tetiklenir — çözücü henüz görmediği bir değer
  üzerindeki herhangi bir yüklem için `unknown` yanıtını verir, bu nedenle
  bir işlev parametresi üzerindeki iyileştirme bildirim noktasında böyle
  bir sinyal taşımaz.

- **Özyinelemeli yüklemler yansıtılmaz**: `decreases` ile denetlenen
  özyinelemeli bir kodlama yoktur; bu nedenle kendi kendini çağıran bir
  işlev yorumlanmamış kalır ve hedefleri kısıtlanmamış olarak kalır.
- **Mutasyon ifade edilemez**: iyileştirme yüklemleri saftır;
  `self.is_sorted()` devam eden bir değişmezden değil, bir anlık
  görüntüden söz eder.

Mutasyonu kapsayan değişmezler için **[Sözleşmeler](/tr/docs/verification/contracts)**
sayfasına ve **[İşlevler](/tr/docs/language/functions)** sayfasındaki döngü
değişmezlerine bakın.

## İşlenmiş örnekler {#worked-examples}

### İyileştirilmiş bir banka hesabı kaydı (sistem sınırları) {#a-refined-bank-account-record-system-boundaries}

```verum
type Positive  is Float { self >= 0.0 };
type BankAccount is {
    balance: Positive,
    account_number: Text { self.len() == 10 },
    owner: Text { !self.is_empty() },
};

fn transfer(from: &mut BankAccount, to: &mut BankAccount, amount: Positive)
    requires from != to
    requires from.balance >= amount
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

SMT çözücüsü sonkoşulları boşaltır — yeter ki çağıran `from != to` ve
`from.balance >= amount` koşullarını sağlasın.

### Doğrulanmış bir sıralı liste değişmezi {#a-verified-sorted-list-invariant}

```verum
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

type Sorted<T: Ord> is List<T> { is_sorted(&self) };

@verify(formal)
fn insert<T: Ord>(xs: Sorted<T>, x: T) -> Sorted<T>
    where ensures is_sorted(&result)
{
    let mut out = xs.clone();
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

[Doğrulanmış veri yapısı eğitimi](/tr/docs/tutorials/verified-data-structure)
bu örneğin tamamını döngü değişmezleri ve birleştirme ile adım adım inceler.

## Güvenilir çekirdekle ilişkisi {#relation-to-the-trusted-kernel}

İyileştirme türleri çekirdeğe `verum_kernel::CoreTerm` içindeki
`Refine { base, binder, predicate }` kurucusu olarak ulaşır. Çekirdeğin
kuralı şudur:

> `base` bir `Universe(u)` içinde yer alır; `predicate`, genişletilmiş
> bağlam ctx ∪ `binder : base` altında iyi türlenmiştir; iyileştirme de
> `Universe(u)` içinde yaşar.

Yüklem sözdizimsel olarak önemsiz olmadığında, SMT boşaltması TCB dışında
çalışır. `SmtCertificate`, `verum_kernel::cert` içinde tanımlanır
(`verum_verification::cert_replay` içinde eşlik eden bir sertifika kaydı
ile birlikte); `verum_kernel` içindeki `replay_smt_cert`, çözücü
çıktısına sessizce güvenmek veya harici bir SMT kanıtından bir `CoreTerm`
tanığı yeniden kurmak yerine şu anda kapalı biçimde başarısız olur
(`Err(KernelError::UnsupportedSmtCertificate)`).

`Refine` kuralı ve çevresindeki güven öyküsü için
**[Mimari → güvenilir çekirdek](/tr/docs/architecture/trusted-kernel)**
sayfasına bakın.

## Derleyici yapılandırma düğmeleri (Rust sandığı iç yapısı) {#configuration-knobs}

Derleyicinin `verum_types` sandığında `RefinementConfig` (`RefinementChecker::new` işlevine geçirilir) dört yapılandırma alanı sunar ve bunların tamamı denetleyici tarafından dikkate alınır:

| Alan             | Varsayılan | Neyi denetler                                           |
|------------------|------------|---------------------------------------------------------|
| `enable_smt`     | `true`     | SMT tabanlı kapsama (subsumption) için ana anahtar. `false` olduğunda yalnızca sözdizimsel denetleyici çalışır; yalnızca SMT’lik yükümlülükler `Unknown` döndürür. |
| `timeout_ms`     | `100`      | Sorgu başına SMT zaman aşımı; her `check` çağrısından **önce** `SmtBackend::set_timeout_ms(ms)` aracılığıyla arka uca iletilir. Arka uçlar sorgu başına zaman aşımı bütçesini alttaki çözücüye yayar. |
| `enable_cache`   | `true`     | Doğrulama koşulu (VC) önbelleklemesi. Önbellek anahtarı `hash(predicate, value)` değeridir; özdeş yükümlülükler kısa devre yapar. |
| `max_cache_size` | `10000`    | Önbellek bu girdi sayısına ulaştığında en düşük 1/10’luk kısmı çıkarır (LRU tarzı kırpma). |

Derleyici içindeki özel çözücü bağdaştırıcıları `verum_smt` içindeki Rust `SmtBackend` niteliğini uygular ve sorgu başına bütçeyi iletmek için `set_timeout_ms` metodunu geçersiz kılabilir (aksi takdirde kaynak uyumlu etkisiz (no-op) bir varsayılanı devralır).

## Çapraz başvurular {#cross-references}

- **[Yemek Kitabı → iyileştirme örüntüleri](/tr/docs/cookbook/refinements)** —
  gerçekte kullanacağınız deyimler.
- **[Yemek Kitabı → doğrulama](/tr/docs/cookbook/validation)** — sistem
  sınırlarında iyileştirmeler.
- **[Yemek Kitabı → yansıma dostu yüklemler](/tr/docs/cookbook/logic-functions)**
  — iyileştirme sözlüğünü genişletme.
- **[Yemek Kitabı → SMT hata ayıklama](/tr/docs/cookbook/smt-debug)** —
  çözücü yükümlülüğünüzü kanıtlayamadığında.
- **[Doğrulanmış veri yapısı eğitimi](/tr/docs/tutorials/verified-data-structure)**
  — döngü değişmezleriyle uçtan uca kullanım.
- **[Doğrulama → kademeli doğrulama](/tr/docs/verification/gradual-verification)**
  — dokuz işlemsel strateji (`runtime`, `static`, `formal`, `proof`,
  `fast`, `thorough`, `reliable`, `certified`, `synthesize`) ve iki
  katmanlı dağıtım mimarisi.
- **[Doğrulama → iyileştirme yansıması](/tr/docs/verification/refinement-reflection)**
  — yansıtılan parça ve kötü bir yaprağın modülü zehirlemesini önleyen
  kapanış geçidi.
- **[Doğrulama → çerçeve aksiyomları](/tr/docs/verification/framework-axioms)**
  — dış matematikten iyileştirme açısından ilgili sonuçları varsayma
  (Petz kuantum-metrik monotonluğu, Bures sınırları, ...).
- **[Mimari → güvenilir çekirdek](/tr/docs/architecture/trusted-kernel)**
  — `Refine` kuralı ve SMT boşaltmasının TCB dışında nasıl tutulduğu.
