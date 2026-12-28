---
sidebar_position: 2
title: "Stil kılavuzu"
description: "Adlandırma, biçimlendirme, içe aktarmalar, deyimler — standart kütüphanenin izlediği kurallar."
locale: "tr"
canonicalId: "guides/style-guide"
canonicalSha256: "ad008d407bb423d9"
slug: "/tr/docs/guides/style-guide"
---

# Stil kılavuzu {#style-guide}

`core/` ve derleyicinin kendisi tarafından kullanılan kurallar.
`verum fmt` tarafından uygulanır; `verum lint` tarafından (geçersiz
kılmalarla) zorunlu tutulur.

## Hızlı başlangıç {#quick-start}

Bu kılavuzdaki tüm adlandırma ve biçimlendirme kurallarına (`SCREAMING_SNAKE_CASE`
sabitler, `UpperCamelCase` türler ve varyantlar, `snake_case` işlevler ve
nitelenmiş varyant eşleme) uyan referans kod parçası:

```verum
const MAX_RETRIES: Int = 3;

type JobId is (Int);

type JobStatus is Queued | Running | Completed(Int);

fn format_job(id: JobId, status: &JobStatus) -> Text {
    match status {
        JobStatus.Queued => f"job#{id.0}:queued",
        JobStatus.Running => f"job#{id.0}:running",
        JobStatus.Completed(ms) => f"job#{id.0}:done({ms}ms)",
    }
}

fn main() {
    let id = JobId(42);
    let summary = format_job(id, &JobStatus.Completed(18));
    assert_eq(MAX_RETRIES, 3);
    assert_eq(summary, "job#42:done(18ms)");
    print(f"style-guide ok: {summary}");
}
```

## Bir bakışta hızlı başvuru {#style-cheat-sheet}

| Öğe | Kural | Örnek |
|---|---|---|
| Türler, kayıtlar, toplam varyantları, protokoller | `UpperCamelCase` | `type UserId is (Int);`, `Maybe.Some(v)` |
| İşlevler, yöntemler, yerel değişkenler, alanlar, modüller | `snake_case` | `fn parse_header(&self)`, `core.net.http` |
| Sabitler ve statikler | `SCREAMING_SNAKE_CASE` | `const MAX_RETRIES: Int = 5;` |
| Görünürlük | `public`, `public(cog)`, `public(super)`, varsayılan özel | `public fn open(...)` |
| Biçimlendirme (`verum.toml` `[fmt]`) | 4 boşluk, `max_width = 100`, sondaki virgüller, sıralı `mount`'lar | `verum fmt --check` |
| Testler | `tests/*.vr` altında üst düzey `@test` / `@property` | `verum test` |

## Adlandırma {#naming}

### Türler {#types}

`UpperCamelCase`. Tür kurucuları (varyantlar) aynı harf düzenini
kullanır.

```verum
type User is { id: UserId, name: Text };
type Shape is Circle | Square | Triangle;
type HttpError is Timeout | ConnectionReset | InvalidStatus(Int);
```

### Protokoller {#protocols}

`UpperCamelCase`, genellikle bir fiil veya sıfat.

```verum
type Serializable is protocol { ... };
type Ord          is protocol { ... };
type IntoIterator is protocol { ... };
```

### İşlevler, yöntemler, değişkenler {#functions-methods-variables}

`snake_case`.

```verum
fn build_query(filter: &Filter) -> Query { ... }
let request_count = 0;
```

### Sabitler ve statikler {#constants-statics}

`UPPER_SNAKE_CASE`.

```verum
const MAX_RETRIES: Int = 3;
const DEFAULT_BUF_CAPACITY: Int = 8192;
static mut COUNTER: AtomicU64 = AtomicU64.new(0);
```

### Modüller {#modules}

`lower_snake_case`; kavramlar için tekil, modül örnekleri topluyorsa
çoğul.

```
core.net.tcp           // kavram
core.collections       // tür koleksiyonu
core.math.linalg       // alt alan
```

### Jenerik parametreler {#generic-parameters}

Tek harf, büyük harf, mümkün olduğunda anlamlı. Tek tür parametresi
için `T`, anahtarlar/değerler için `K`/`V`, hatalar için `E`, işlevler
için `F`, durum için `S`, yineleyiciler için `I` kullanın.

```verum
fn fold<I, T, B, F>(iter: I, init: B, f: F) -> B
    where I: Iterator<Item = T>, F: fn(B, T) -> B
```

### Yaşam süreleri {#lifetimes}

Verum imzalarda yaşam süresi ek açıklamaları gerektirmez — referans
güvenliğini CBGR ve kaçış analizi (escape analysis) yönetir. Yaşam
süresi belirteçleri (`'a`, `'b`) okunabilirlik veya diğer dillerden
geçiş amacıyla ayrıştırıcı tarafından kabul edilir, ancak atılırlar ve
ödünç alma kısıtları uygulamazlar. Deyimsel Verum kodunda bunları
kullanmayın.

## Biçimlendirme {#formatting}

Hakem `verum fmt`’dir. Uyguladığı temel kurallar:

- **4 boşluk girintileme.** Sekme karakteri yok.
- **Satır genişliği 100 karakter.** URL’ler ve uzun değişmezler için
  istisnalar.
- Çok satırlı listelerde / demetlerde / kayıtlarda **sonda virgül**.
- **Satır başına bir deyim.** İstisna: 80 karaktere kadar tek satırlık
  denetim akışı (`if x { foo() } else { bar() }`).
- **Tür atamaları bağlamayla birlikte gider**: `let x = 42 : Int;`
  değil `let x: Int = 42;`.

### Küme parantezleri {#braces}

Açılış parantezi bildirimle aynı satırda:

```verum
fn foo(x: Int) -> Int {
    x + 1
}
```

Asla:

```verum
fn foo(x: Int) -> Int
{
    x + 1
}
```

### Alan başlatıcıları {#field-initialisers}

```verum
let u = User {
    id: UserId(42),
    name: "Alice",
    email: "alice@example.com",
};
```

Kayıt güncellemesi için `..other` sonda yer alır ve ardından virgül
gelmez:

```verum
let v2 = User { name: "Bob", ..user };
```

## İçe aktarmalar {#imports}

### Sıralama {#ordering}

1. Standart kütüphane (`mount core.*`).
2. Harici cog’lar.
3. Mevcut cog (`mount self.*`, `mount super.*`, `mount cog.*` veya alt modüle göreli `mount .submod.*`).

Gruplar arasında bir boş satır. Grup içinde alfabetik sıra.

```verum
mount core.collections.{List, Map};
mount core.io.*;
mount core.time.Duration;

// Örnek harici cog'lar
mount http.{Request, Response};
mount serde.Deserialize;

mount self.config.Config;
mount self.util.*;
```

### Glob içe aktarmalar {#glob-imports}

Başlangıç (prelude) tarzı modüller için izin verilir (`mount core.*`).
Başka yerlerde kaçının; içeri ne aldığınız konusunda açık olun.

## Görünürlük {#visibility}

- Varsayılan olarak özeldir. Dışa aktarılan API için `public` (`pub`
  kabul edilen bir eşanlamlıdır) kullanın.
- Cog kapsamlı erişimi ifade etmek için `public(cog)` (veya `pub(cog)`)
  kullanın. `internal` ayrı bir niteleyicidir ve erişim denetleyicisinde
  tanımlayan modülle sınırlı kalır.
- Kısıtlı erişime güvenmeden önce
  [içe aktarma görünürlük sınırlamalarını](/tr/docs/language/modules#visibility)
  kontrol edin: kaynak içe aktarmaları bu öğeleri reddedebilir ve bazı
  proje yükleme yolları kısıtlamalarını korumaz.
- Belgelenen genel öğelere `///` belge yorumları eklenir.

## Belgelendirme {#documentation}

- `///` belge yorumları kendisinden sonraki öğeye bağlanır.
- `//!` iç belge yorumları çevreleyen modüle bağlanır.
- Örnek ağırlıklı belge yorumlarını tercih edin; standart kütüphane
  bunları yoğun biçimde kullanır.

```verum
/// Değeri iki katına çıkarır, `Int.MAX` değerinde doygunluğa ulaşır.
///
/// # Examples
///
/// ```verum
/// assert_eq(double_sat(5), 10);
/// assert_eq(double_sat(Int.MAX), Int.MAX);
/// ```
fn double_sat(x: Int) -> Int { x.saturating_add(x) }
```

## Hatalar {#errors}

- Sıradan olmayan işlevler için metin hataları yerine türlendirilmiş bir
  hata toplam türünü tercih edin:

  ```verum
  type ParseError is
      | UnexpectedEof
      | InvalidToken(Text, Int)
      | UnclosedDelimiter(Char);
  ```

- `core.base.Error`’u (metin tabanlı genel yakalayıcı) hızlı betikler
  ve en içteki sarmalayıcı için ayırın.
- Hata zincirlerinin açıkça işlenmesi için hata türlerinize `Display` (ve
  gerektiğinde `Debug`) gerçeklenimini açıkça ekleyin, yapısal eşitlik ve
  kopyalama için `@derive(Clone, Eq)` kullanın (olağan kaynak yolunda `W0507`
  üreten `@derive(Debug, Display, Error)` kullanımından kaçının).

## İyileştirme kuralları {#refinement-conventions}

- İyileştirmeleri kısa ve karar verilebilir tutun. Uzun olanlar,
  adlandırılmış bir yüklemle saf yardımcılara aittir.

  ```verum
  // İyi
  type Positive is Int { self > 0 };

  // Yeniden düzenleyin
  public pure fn is_valid_checksum(xs: &List<Byte>) -> Bool { ... }
  type Validated is List<Byte> { is_valid_checksum(&self) };
  ```

- Süs olsun diye iyileştirme yapmayın. Hiçbir çağıran veya çağrılan
  fayda sağlamıyorsa iyileştirmeyi kaldırın.

## Referanslar {#references}

- Varsayılan olarak `&T` kullanın. Kaçış analizinin yükseltmesine izin
  verin.
- Denetimin elendiğine dair derleme zamanı garantisi istediğinizde
  (kritik sıcak yollar) `&checked T` kullanın.
- `&unsafe T`’yi yalnızca yükümlülüğü açıklayan bir `// SAFETY: ...`
  yorumuyla birlikte kullanın.

## Bağlam yan tümceleri {#context-clauses}

- Enjekte edilen bağımlılıkları mantıksal sırayla listeleyin: önce veri
  kaynakları, ikinci olarak günlükleme veya bildirim bağlamları, üçüncü
  olarak enstrümantasyon/metrikler. (Bağlamlar `using [...]` aracılığıyla
  çalışma zamanı bağımlılık enjeksiyonunu bildirir; `Pure`, `IO`, `Async`
  veya `Mutates` gibi derleyici tarafından çıkarılan hesaplama özellikleri
  ayrı izlenir ve hiçbir zaman `using` içinde yer almaz.)

  ```verum
  fn handle(req: Request) using [Database, Logger, Metrics] { ... }
  ```

- Tam olarak ne kullandığınızı bildirin — "her ihtimale karşı" bir
  bağlam eklemeyin. Statik çözümleyici kullanılmayan bağlamları
  işaretler.

## Eşzamansızlık (async) {#async}

- Eşzamansız gelecekleri (futures) duruma göre değil göreve göre
  adlandırın: `user_future` değil `fetch_user`.
- `Poll` üzerinde derin iç içe `match` yerine kısa `.await` zincirlerini
  tercih edin.
- Çağıran dönmeden önce tamamlanması gereken eşzamanlı işler için
  bağımsız `spawn` yerine `nursery { }` tercih edin.

## Testler {#tests}

- Testleri `src/`’den ayrı olarak `tests/` altında tutun — `verum test`,
  `tests/` altındaki `.vr` dosyalarını özyinelemeli olarak keşfeder.
- Birim ve entegrasyon durumları için `@test`, parametreli durumlar
  için `@test_case(...)` ve özellik tabanlı testler için `@property`
  kullanın.
- Testleri `fn test_<neyi>_<koşulu>()` veya `fn <neyi>_should_<sonucu>()`
  biçiminde adlandırın.

```verum
@test
fn test_divide_rejects_zero_denominator() {
    assert(divide(10, 0).is_err());
}
```

## İşleme (commit) iletileri (cog genelinde kural) {#commit-messages-cog-wide-convention}

```
feat(area): ...       - yeni özellik
fix(area): ...        - hata düzeltmesi
perf(area): ...       - performans iyileştirmesi
refactor(area): ...   - işlevsel değişiklik yok
docs(area): ...       - yalnızca belgelendirme
test(area): ...       - yalnızca testler
build(area): ...      - derleme sistemi
```

## Biçimlendirici yapılandırması {#formatter-configuration}

`verum fmt`’yi `verum.toml` (veya `.verum.toml`) içinde yapılandırın:

```toml
[fmt]
max_width = 100
indent_size = 4
use_spaces = true
trailing_comma = true
sort_imports = true

[fmt.policy]
on_parse_error = "error"     # fallback | skip | error
```

CI’da `verum fmt --check` ve düzenleyici kaydetmede-biçimlendir
entegrasyonları için `verum fmt --stdin` kullanın. `fmt: off` gibi
satır içi yorum işaretçileri `verum fmt` tarafından tanınmaz;
çalıştırma başına ayrıştırma hatası yönetimini
`--on-parse-error fallback|skip|error` ile geçersiz kılın.

## Ayrıca bakınız {#see-also}

- **[En iyi uygulamalar](/tr/docs/guides/best-practices)** — daha büyük
  ölçekli örüntüler.
- **[SSS](/tr/docs/guides/faq)** — sık sorulan sorulara hızlı yanıtlar.
