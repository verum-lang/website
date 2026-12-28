---
sidebar_position: 9
title: Örüntüler
description: "Verum dokümantasyonu: Örüntüler."
locale: "tr"
canonicalId: "language/patterns"
canonicalSha256: "a78a727750eca339"
slug: "/tr/docs/language/patterns"
---

# Örüntüler {#patterns}

Örüntüler `match` kollarında, `let` bağlamalarında, işlev parametrelerinde,
`if let`, `while let` ve `for` ifadelerinde görünür.

## Basit örüntüler {#simple-patterns}

| Örüntü | Eşlediği |
|--------|----------|
| `42`, `"str"`, `true`, `'c'` | tam sabit değer |
| `x`, `name` | değeri bağlar |
| `_` | herhangi bir değer, bağlama yok |
| `..` | geri kalanı (demetlerde / dizilerde / kayıtlarda) |
| `mut x` | bağlar ve değiştirilebilir olarak işaretler |
| `ref x` | eşlenen değeri değiştirilemez biçimde ödünç alır |
| `ref mut x` | eşlenen değeri değiştirilebilir biçimde ödünç alır |

## Varyant yüklerini ödünç alma {#borrowing-variant-payloads}

Özgün değeri incelemeniz mi yoksa değiştirmeniz mi gerektiğine göre eşleme
girdisini seçin. `&value` eşlemek yüklerini değiştirilemez biçimde ödünç alır;
`&mut value` eşlemek ise onları değiştirilebilir biçimde ödünç alır.
Değiştirilebilir bir yük bağlaması üzerinde çağrılan bir yöntem, varyant bir
kayıt alanı olduğunda dahil olmak üzere özgün yükü günceller.

Bir yük referansı `match` ifadesinin sonucu da olabilir. Örüntünün kapsamı
sona erdikten sonra kaynağını ödünç almaya devam eder: bu referans canlı
kaldığı sürece özgün varyant değiştirilemez. Devamlılığa ulaşan her kol olası
kaynağına katkıda bulunur; işlevden dönen bir kol oraya hiçbir sonuç
katkısı yapmaz. Yerel depolamaya bir referans döndürmek o depolamanın yaşam
süresini uzatmaz.

Bazı ödünç almalar, kapsayan blokları sona erene kadar ihtiyatlı bir şekilde
tutulur. Sonraki kodun incelemeden sonra özgün değeri değiştirmesi
gerektiğinde, sahipli bir sonuç döndüren bir blok kullanın.

```verum
fn main() {
    let mut description: Maybe<Text> = Maybe.Some("A cog");
    match &mut description {
        Maybe.Some(text) => text.push_str(&" for image processing"),
        Maybe.None => {},
    }
    match description {
        Maybe.Some(text) => assert_eq(text, "A cog for image processing"),
        Maybe.None => panic("expected a description"),
    }
}
```

Açık bir `ref mut` örüntüsü tek bir yük alanını ödünç alır. Bu hem demet
varyantlarıyla hem de adlandırılmış-alan varyantlarıyla çalışır. Referans
üzerinden `*binding = value` ile atama yapın:

```verum
type Counter is Value { amount: Int, untouched: Int } | Empty;

fn main() {
    let mut counter = Counter.Value { amount: 1, untouched: 7 };
    match counter {
        Counter.Value { amount: ref mut value, .. } => { *value = *value + 2; },
        Counter.Empty => {},
    }
    match counter {
        Counter.Value { amount, untouched } => {
            assert_eq(amount, 3);
            assert_eq(untouched, 7);
        },
        Counter.Empty => panic("expected a counter"),
    }
}
```

`mut binding` yerel bağlamayı atanabilir yapar; özgün alan için
değiştirilebilir bir ödünç alma istemez. Değişikliğin özgün değere ulaşması
gerektiğinde `ref mut` veya değiştirilebilir bir eşleme girdisi kullanın.
Değiştirilemez bir ödünç alma değiştirmeye izin vermez. Yukarıdaki örnekler
yorumlayıcı üzerinden yürütülür.

## Demetler ve diziler {#tuples-and-arrays}

```verum
match point {
    (0, 0)       => "origin",
    (0, _)       => "on y-axis",
    (_, 0)       => "on x-axis",
    (x, y) if x == y => "diagonal",
    _            => "elsewhere",
}

match items {
    []             => "empty",
    [only]         => f"one: {only}",
    [first, ..]    => f"first is {first}",
    [first, .., last] => f"{first}..{last}",
}
```

## Kayıtlar {#records}

```verum
match user {
    User { age: 0..18, .. }           => "minor",
    User { email, age: 18..=120, .. } => f"adult: {email}",
    User { .. }                       => "other",
}

// Ayrıca kullanılabilir: alan kısaltması
let User { id, email, .. } = user;
```

## Varyantlar {#variants}

```verum
match shape {
    Shape.Circle   { radius }       => 3.14 * radius * radius,
    Shape.Square   { side }         => side * side,
    Shape.Triangle (a, b, c)        => heron(a, b, c),
}
```

## Aralıklar {#ranges}

```verum
match code {
    0..100     => "low",
    100..=999  => "mid",
    _          => "high",
}
```

`..` dışlayıcıdır; `..=` kapsayıcıdır.

## Veya-örüntüleri {#or-patterns}

```verum
match event {
    Key.Up | Key.W     => move_up(),
    Key.Down | Key.S   => move_down(),
    Key.Q | Key.Escape => quit(),
    _ => (),
}
```

## Ve-örüntüleri {#and-patterns}

`&`, her bileşen örüntünün eşleşmesini gerektirir. Bir bağlama, başka bir
bileşenin kısıtlamasını kaldırmaz:

```verum
fn small_positive(value: Int) -> Int {
    match value {
        (n & 1..100) => n,
        _ => 0,
    }
}
```

## Korumalar {#guards}

Koruma (guard), örüntüsü eşleştikten sonra değerlendirilen bir mantıksal
koşuldur:

```verum
fn sign(value: Int) -> Int {
    match value {
        n if n < 0 => -1,
        0 => 0,
        _ => 1,
    }
}
```

Koşullu bir kol koşulsuz kapsam sağlamaz. Olağan kaynak denetleyicisi keyfi
koruma ifadelerini otomatik olarak kanıtlamaz: matematiksel olarak birbirini
tamamlayan koşullar bile, kapsamları desteklenen bir kanıt yoluyla bağımsız
olarak belirlenmedikçe koşulsuz kapsayan bir kol gerektirir.

## Kapsam denetimi {#coverage-checking}

Derleyici, hem ek açıklamalı hem de çıkarsanmış ifadelerde mantıksal
değerler (`Bool`), toplam türler, `Int` ve `Float` için kapsamı denetler.
`Int` aralıkları tam işaretli 64-bit tanım kümesi üzerinde, kesin kapsayıcı
ve dışlayıcı uç noktalarla denetlenir. Örneğin, bu bölümleme için joker
karakter gerekmez:

```verum
fn side(value: Int) -> Int {
    match value {
        ..0 => -1,
        0.. => 1,
    }
}
```

Tamsayı iyileştirmeleri kapsanması gereken tanım kümesini kısıtlayabilir.
Kaynak denetleyicisi, bildirilen özne ile tamsayı sabit değerleri arasındaki,
iç içe iyileştirmeler dahil `&&`, `||` ve `!` ile birleştirilmiş
karşılaştırmaları tanır:

```verum
fn bounded(value: Int{it >= 0 && it <= 100}) -> Int {
    match value {
        0..=100 => value + 1,
    }
}
```

Desteklenmeyen yüklemler daha dar bir tanım kümesi belirlemez veya bir karşı
örneği haklı çıkarmaz. Örneğin, kapsam denetleyicisi kabul edilebilir
değerlerini belirleyemediğinde bir modülo kısıtı koşulsuz kapsam gerektirir.
Bir aralıktan birkaç değeri denetlemek hiçbir zaman tüm aralığın kapsamını
belirlemez.

`Float` sabit değer örüntüleri IEEE eşitliğini kullanır. Bir geri dönüş kolu
ekleyin: `NaN` hiçbir kayan noktalı sabit değere eşit değildir. Veya-örüntüleri
kapsamı birleştirir; ve-örüntüleri kesiştirir.

Belirlenmiş eksik bir durum `E0601` üretir. Koşullu kollar kapsamın
belirlenmesini engellediğinde, tanı mesajı **kapsamın belirlenmediğini**
söyler; kanıtlanmamış bir adayı karşı örnek olarak sunmaz. Studio ve LSP bu
ayrımı korur.

Kapsam analizi tüm bileşik örüntüler için tam değildir. Bazı iç içe kayıt,
dizi, tür sınaması ve görünüm (view) örüntüleri kapsam belirlenemediğinde
`W0601` üretir. Bu uyarı tamlığı onaylamaz. Çalışma zamanında hiçbir kol
eşleşmezse, yorumlayıcı kapsamlı olmayan bir eşleme bildirir; son kolu
koşulsuz olarak yürütmez.

## Tür sınamaları {#type-tests}

```verum
match value {
    x is Int   => process_int(x),
    x is Text  => process_text(x),
    _          => reject(),
}
```

`x is T`, çalışma zamanı türü `T` olan değerlerle eşleşen ve bağlamayı
daraltan bir örüntüdür. Mantıksal yüklemler için bir ifade olarak da mevcuttur:

```verum
if value is Maybe.Some(x) && x > 0 { ... }
```

## Referans örüntüleri {#reference-patterns}

```verum
match &pair {
    &(a, b)      => ...,     // referansı çöz ve ardından yapıbozumuna uğrat
    &(ref a, _)  => ...,     // `a`'yı referans olarak tut
}
```

## Etkin örüntüler {#active-patterns}

Etkin örüntüler, adlandırılmış, kullanıcı tanımlı eşleyicilerdir. İki biçimde
gelirler:

### Tam (mantıksal dönüş) {#total-boolean-return}

```verum
fn is_even(n: Int) -> Bool { n % 2 == 0 }
pattern Even(n: Int) -> Bool = is_even(n);

match n {
    Even()  => "even",
    _       => "odd",
}
```

### Kısmi (`Maybe` dönüşü — bir değer çıkarır) {#partial-maybe-return-extracts-a-value}

```verum
fn parse_int(s: Text) -> Maybe<Int> { ... }
pattern ParseInt(s: Text) -> Maybe<Int> = parse_int(s);

match input {
    ParseInt()(n) => f"got {n}",
    _             => "not a number",
}
```

## Geri kalanı {#rest}

`..` alanları veya öğeleri atlar:

```verum
let Point { x, .. } = p;              // diğer alanları yoksay
let [first, .., last] = xs;           // ilk ve son, ortayı yoksay
match tuple { (a, _, _, d) => ..., }  // konum tabanlı (demetler için)
```

## Kapsamlılık {#exhaustiveness}

`match` ifadeleri `Bool`, toplam türler (`Variant`), `Int` ve `Float`
(referanslar ve tanınan tamsayı iyileştirmeleri dahil) genelinde kapsam
açısından denetlenir. Eksik durumlar `E0601` üretir; tam matris kapsamının
belirlenemediği karmaşık iç içe örüntüler `W0601` yayar (bkz.
[Kapsam denetimi](#coverage-checking)).

### Kapsamlılığın nasıl belirlendiği {#how-exhaustiveness-is-decided}

Her kol bir kapsam matrisinde bir satır olur; her sütun incelenen değerin
(scrutinee) bir bileşenine karşılık gelir. Algoritma iki soru sorar:

1. **Her değer ulaşılabilir mi?** — incelenen türün her yapıcısı için bir
   satırın onu kapsadığını denetle. Eksik yapıcılar `E0601` üretir.
2. **Her kol yararlı mı?** — daha sonraki bir satır yalnızca önceki
   satırların hiçbirinin eşlemediği bir şeyi eşlediğinde *yararlıdır*.
   Gereksiz satırlar `W0602 unreachable pattern` üretir.

Her örüntü türü için kapsam:

| Örüntü türü | İşlem |
|-------------|-------|
| Joker karakter / tanımlayıcı | Her şeyi kapsar (analizi sonlandırır) |
| Sabit değer | Tam olarak bir değeri kapsar |
| Varyant / kayıt / demet | Özyinelemeli: çarpım veya toplam ayrıştırması |
| Aralık | Aralık aritmetiği — boşluklar ve örtüşmeler algılanır |
| Veya (`Or`) | Seçeneklerin birleşimi |
| Ve (`And`) | İhtiyatlı kesişim (ikisinin her birinden daha kısıtlayıcı) |
| Koruma (`Guard`) | **İhtiyatlı** — *başarısız olabilir* biçiminde ele alınır |
| Etkin (`Bool`) | Koruma gibi ihtiyatlı |
| Etkin (`Maybe<T>`) | `Some/None` gibi yapıcı eşlemesi |
| Etkin (varyant döndüren) | Dönüş varyantları üzerinde tam kapsamlılık |
| Tür sınaması (`x is T`) | Sınanan türün varyantları üzerinde kapsam |
| Akış (`Stream`) | Boş (`Nil`) / tek / iki veya daha fazla durum |

### Korumalar kapsamlılığı asla kanıtlamaz (varsayılan olarak) {#guards-never-prove-exhaustiveness-by-default}

Bir koruma `false` olarak değerlendirilebileceğinden, tüm kolları korumalı
olan bir `match` kapsamlı **değildir**:

```verum
match n {
    x if x > 0 => positive(),
    x if x < 0 => negative(),
    // E0601: `0` kapsanmıyor — x == 0 için her iki koruma da false olur
}
```

Eşlemeyi kapatmak için korumasız bir kol (`0 => zero()` veya `_ => other()`)
ekleyin.

### SMT ile koruma doğrulaması {#guard-verification-with-smt}

SMT koruma doğrulaması etkinleştirildiğinde, mantıksal ve aritmetik
korumaların biçimsel SMT doğrulamasına `@verify(formal)` ile katılın:

```verum
@verify(formal)
fn classify(n: Int) -> Text {
    match n {
        x if x > 0   => "pos",
        x if x < 0   => "neg",
        x if x == 0  => "zero",   // SMT üç korumanın Int'i bölümlediğini kanıtlar
    }
}
```

Çözücü, koruma ayrışımının (disjunction) incelenen türü kapsadığını
kanıtlar (veya çürütür). Kanıtlanamayan durumlar sessizce geçmek yerine
`W0603 match with all guarded patterns (may fail)` uyarısına indirgenir.

### Varyant döndüren etkin örüntüler {#variant-returning-active-patterns}

Bir *toplam tür* döndüren özel bir etkin örüntü, eşleme kullanıcı tanımlı
görünse bile derleyicinin kapsamlılığı kanıtlamasına olanak tanır:

```verum
type Parity is Even | Odd;
pattern Parity(n: Int) -> Parity =
    if n % 2 == 0 { Parity.Even } else { Parity.Odd };

match Parity(x) {
    Parity.Even => "even",
    Parity.Odd  => "odd",   // kapsamlı olduğu kanıtlandı — joker karakter gerekmez
}
```

### Aralık örtüşme algılama {#range-overlap-detection}

Örtüşen aralıklar `W0606` tetikler ve derleyici bir bölümleme önerir:

```
warning[W0606]: range patterns `1..=10` and `5..=15` overlap in `5..=10`
  --> src/main.vr:12:9
   |
11 |         1..=10  => "low",
12 |         5..=15  => "medium",
   |         ^^^^^^^
   |
   = help: consider non-overlapping ranges: 1..=4, 5..=10, 11..=15
```

### Hata ve uyarı kodları {#error-and-warning-codes}

| Kod   | Önem    | Anlam |
|-------|---------|-------|
| E0601 | hata    | kapsamlı olmayan örüntü eşleme |
| W0602 | uyarı   | ulaşılamayan örüntü |
| W0603 | uyarı   | tüm kollar korumalı — eşleme başarısız olabilir |
| E0604 | hata    | incelenen değerin türü için geçersiz örüntü |
| W0605 | uyarı   | somut bir tür üzerinde `is T` (gereksiz) |
| W0606 | uyarı   | örtüşen aralık örüntüleri |
| W0607 | uyarı   | önceki kollar tarafından tamamen kapsanan aralık |

### Yapılandırma düğmeleri {#configuration-knobs}

Kapsamlılık denetleyicisi dört yapılandırma yüzeyi sunar ve bunlardaki
her alan analiz davranışını doğrudan denetler. Ana `ExhaustivenessConfig`
ve bağımlı-örüntü varyantı aynı yayma anlambilimini paylaşır —
`warn_all_guarded` veya `max_witnesses` ayarını değiştirmek her iki
denetleyicide de aynı gözlemlenebilir davranışı üretir.

#### `ExhaustivenessConfig` (ana yol) {#exhaustivenessconfig-main-path}

| Alan              | Varsayılan | Neyi denetler                                       |
|-------------------|------------|-----------------------------------------------------|
| `max_witnesses`   | `3`        | Standart / iyileştirme-farkındalıklı denetim listeyi doldurduktan sonra kapsanmayan durumların sıralanmasını keser. `0` "sınırsız" anlamına gelir; herhangi bir pozitif değer, kardinalite patlaması yaşayan incelenen değerlerde tanı boyutunu sınırlamak için sıralamayı sınırlar. |
| `check_redundancy`| `true`     | Matris üzerindeki gereksizlik geçişini açıp kapatır. |
| `warn_all_guarded`| `true`     | Boş olmayan bir eşlemedeki her örüntü bir koruma taşıdığında, sonucun `warnings` listesine W0603 `AllGuarded` uyarısını yayar. |
| `use_refinement`  | `true`     | İyileştirilmiş türleri (`Int{x: x > 0}` vb.), imkansız durumları eleyen iyileştirme-farkındalıklı analiz üzerinden yönlendirir. |
| `use_smt_guards`  | `false`    | SMT destekli koruma doğrulama yolu üzerindeki ana anahtar. Bu yol ayrıca `guard_verifier` alanının `Some` olmasını gerektirir (çağıranlar `verum_smt::exhaustiveness_backend::SmtGuardVerifier` üzerinden enjekte eder). |
| Koruma sorgusu zaman aşımı | `100` ms | Biçimsel koruma doğrulaması çalıştığında `SmtGuardConfig.timeout_ms` içine iletilir. |
| `guard_verifier`  | `None`     | İsteğe bağlı enjekte edilmiş `&dyn GuardVerifier` (`verum_types` içindeki derleyiciye özgü Rust niteliği; somut bağdaştırıcı gerçekleştirimleri `verum_smt` içinde yer alır). |

#### `CacheConfig` {#cacheconfig}

| Alan                      | Varsayılan     | Neyi denetler                                |
|---------------------------|----------------|----------------------------------------------|
| `max_entries`             | `10_000`       | LRU tarzı çıkarma tetikleyicisi.             |
| `max_age`                 | `5 min`        | Yeniden hesaplama öncesi girdi başına süre dolumu. |
| `enable_structural_cache` | `true`         | Ana anahtar. `false` olduğunda `get` yalnızca ıskalar ve `put` etkisiz işlem (no-op) olur — doğruluk sabitleme veya önbellek değişmezlerinde hata ayıklama için kullanışlıdır. |
| `track_type_definitions`  | `true`         | Bir türü yeniden tanımlamanın bağımlı girdileri geçersiz kılması için tür tanımlarını önbellek anahtarına özetler (hash). |

#### `DependentExhaustivenessConfig` {#dependentexhaustivenessconfig}

| Alan                      | Varsayılan | Neyi denetler                                       |
|---------------------------|------------|-----------------------------------------------------|
| `max_witnesses`           | `3`        | Sıralanan kapsanmayan durum sayısını sınırlar. |
| `check_redundancy`        | `true`     | Matris üzerindeki gereksizlik geçişini açıp kapatır. |
| `warn_all_guarded`        | `true`     | Her örüntü bir koruma taşıdığında W0603 `AllGuarded` tanısını yayar. `warn_all_guarded_enabled()` ile sunulur. |
| `use_smt_for_guards`      | `false`    | `use_smt_for_guards_enabled()` ile sunulur. Denetleyiciyi bir `SmtGuardVerifier` (`verum_smt` kaynaklı) ile saran alt akış düzenleyicileri, eşlemeyi kapsamlı ilan etmeden önce korumalı örüntülerin SMT üzerinden beslenip beslenmeyeceğine karar vermek için buna başvurur. |
| `track_index_refinements` | `true`     | Bağımlı ve indisli incelenen değerler (scrutinees) için örüntü başına indis iyileştirmelerini izler. |

#### `SmtGuardConfig` (verum_types arayüzü, verum_smt gerçekleştirimi) {#smtguardconfig-verumtypes-interface-verumsmt-implementation}

| Alan                 | Varsayılan | Neyi denetler                                       |
|----------------------|------------|-----------------------------------------------------|
| `timeout_ms`         | `100`      | Etkin çözücü bağdaştırıcısına iletilen sorgu başına zaman aşımı. |
| `max_guards`         | `10`       | Koruma sayısı bunu aştığında SMT analizini atlar — `skipped: true` ile yalnızca sözdizimsel karara geri döner. |
| `extract_witnesses`  | `true`     | SAT karşı örneklerinin `SmtWitness` girdileri olarak sunulup sunulmayacağı. |
| `max_witnesses`      | `1`        | Eşleme başına çıkarılan SMT koruma karşı örneği tanıklarının sayısını sınırlar. |
| `detect_redundancy`  | `true`     | Gereksizlik geçişinin kapsamla birlikte çalışıp çalışmayacağı. |

## Tanık üretimi {#witness-generation}

Kapsam denetimi eksik durumları belirlediğinde, `E0601` kapsanmayan somut
tanık örüntülerini doğrudan bildirir (`non-exhaustive patterns: \`...\` not
covered`, `max_witnesses` ile sınırlıdır). Koşullu korumalar veya
desteklenmeyen karmaşık örüntüler somut bir karşı örnek belirlenmesini
engellediğinde, tanı mesajı bir tanık uydurmak yerine eşleme kapsamının
belirlenemediğini açıkça bildirir.

IDE, bu tanı mesajlarını LSP aracılığıyla gerçek zamanlı olarak sunar.

## Başarım {#performance}

Yararlılık algoritması tipik olarak O(n²) karmaşıklığındadır ve bir LRU
önbelleği aracılığıyla `match` ifadeleri genelinde belleklenir (memoised).
Hedef bütçeler: tipik eşlemeler için 10 ms altı, onlarca veya-örüntüsü içeren
derin iç içe eşlemeler için 100 ms altı.

## Reddedilemez örüntüler {#irrefutable-patterns}

`let` ve işlev parametrelerinde, örüntünün türün her değerini eşlemesi
gerekir (reddedilemez — irrefutable). `Point { x, y }` reddedilemezdir
(kayıtların tek bir biçimi vardır); `Shape.Circle { .. }` ise değildir
(birkaç varyanttan yalnızca biridir).

## Ayrıca bakınız {#see-also}

- **[İşlevler](/tr/docs/language/functions)** — kapsamlılığın `ensures` ve
  tamlıkla (totality) etkileşimi.
- **[İyileştirme türleri](/tr/docs/language/refinement-types)** — koruma
  örüntüsü aracılığıyla bir bağlamayı daraltma.
- **[Bağımlı türler](/tr/docs/language/dependent-types)** — uzunluk ve
  şekil indisli örüntü eşleme.
- **[Yemek Kitabı → iyileştirme örüntüleri](/tr/docs/cookbook/refinements)**.
