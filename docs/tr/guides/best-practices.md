---
sidebar_position: 3
title: "En iyi uygulamalar"
description: "Standart kütüphanenin ve üretim düzeyindeki Verum kodlarının üzerinde birleştiği örüntüler."
locale: "tr"
canonicalId: "guides/best-practices"
canonicalSha256: "f44188e3f432defa"
slug: "/tr/docs/guides/best-practices"
---

# En iyi uygulamalar {#best-practices}

Deneyimli kullanıcıların üzerinde birleştiği deyimler ve düzenleme
ilkeleri. Kısa, net ve gerekçeli.

## Hızlı başlangıç {#quick-start}

Sınır değişmezlerini küçük bir iyileştirmeyle (`PositiveLimit`) modelleyin,
türlenmiş bir alan hatası toplamı (`ParseFailure`) döndürün ve hataları panik
atmadan açıkça ele alın:

```verum
type PositiveLimit is Int { self > 0 };

type ParseFailure is EmptyInput | TooLarge(Int);

fn parse_limit(raw: &Text, max_allowed: PositiveLimit) -> Result<Int, ParseFailure> {
    if raw.is_empty() {
        return Result.Err(ParseFailure.EmptyInput);
    }
    let n = raw.parse_int().unwrap_or(0);
    if n <= 0 {
        Result.Err(ParseFailure.EmptyInput)
    } else if n > max_allowed {
        Result.Err(ParseFailure.TooLarge(n))
    } else {
        Result.Ok(n)
    }
}

fn main() {
    let cap: PositiveLimit = 100;
    let limit = match parse_limit(&"64", cap) {
        Result.Ok(v) => v,
        Result.Err(_) => 1,
    };
    assert_eq(limit, 64);
    assert(parse_limit(&"250", cap) is Result.Err(ParseFailure.TooLarge(_)));
    print(f"best-practices ok: limit={limit}");
}
```

## Sorundan Verum deyimine {#problem-to-idiom}

| Sorun | Deyimsel Verum yapısı | Daha fazla bilgi |
|---|---|---|
| Sınırlarda alan değişmezlerini zorunlu kılmak | İyileştirme türleri (`Int { self > 0 }`) + yeni türler | [Tarifler → İyileştirmeler](/tr/docs/cookbook/refinements) |
| Türlenmiş hataları temiz biçimde yaymak | `Result<T, E>` + `?` + `throws(...)` | [Dil → Hata işleme](/tr/docs/language/error-handling) |
| Taklit edilebilir (mock) DB / Logger / Clock enjekte etmek | `context` + `using [...]` + `provide` | [Dil → Bağlam sistemi](/tr/docs/language/context-system) |
| Eşzamanlı görevleri garantili temizlikle çalıştırmak | `nursery { spawn ... }` + `join_all` | [Stdlib → `core.async`](/tr/docs/stdlib/async) |
| Yaşam süreleri olmadan paylaşılan durumu güvenli tutmak | `&T` (CBGR), `&checked T`, `Mutex<T>`, `Shared<T>` | [Tarifler → Referanslar](/tr/docs/cookbook/references) |
| Yasaları ve sınır durumlarını sistematik test etmek | `tests/` altında `@test`, `@test_case`, `@property` | [Araçlar → Test etme](/tr/docs/tooling/testing) |
| Kritik değişmezleri kapsamlı biçimde kanıtlamak | `requires` / `ensures` / `invariant` + `verum verify` | [Doğrulama → Sözleşmeler](/tr/docs/verification/contracts) |

## Önce alanınızı, ardından verinizi modelleyin {#model-your-domain-then-your-data}

Verum size iyileştirme türleri, toplam türleri, kayıtlar ve yeni türler
(newtypes) sunar. Yeni bir alanı şekillendirirken bunları bu sırayla
kullanın.

1. **İyileştirme türleri** değişmezleri yakalar:
   `type Port is Int { 1 <= self && self <= 65535 };`,
   `type NonEmpty<T> is List<T> { self.len() > 0 };`.
2. **Toplam türleri** kapsamlı biçimde ele alınması gereken seçenekleri
   yakalar: `type Outcome is Success(Data) | Failure(Reason);`.
3. **Kayıtlar** adlandırılmış alanları bir araya getirir:
   `type User is { id: UserId, name: Text, email: Text };`.
4. **Yeni türler (newtypes)** yapısal olarak özdeş ilkel türleri ayırt eder:
   `type UserId is (Int) { self > 0 };`.

Bir yeni tür iş görüyorken düz `Int` / `Text` kullanmayın.

## Geçersiz durumları temsil edilemez hale getirin {#make-invalid-states-unrepresentable}

Derleyici yalnızca tür sistemine yazdığınız hataları önleyebilir.
Savunmacı çalışma zamanı denetimlerini tür düzeyinde kodlamayla
değiştirin:

```verum
// Zayıf — her çağıran denetlemeyi hatırlamak zorundadır
fn process(user: User, is_authenticated: Bool) { ... }

// Güçlü — tür, denetimin yapıldığını söyler
fn process(user: AuthenticatedUser) { ... }
```

## İyileştirmeleri küçük tutun {#keep-refinements-small}

Kısa ve karar verilebilir bir yüklem SMT çözücüye milisaniyelere mal
olur; niceleyiciler, metin işleme ve parametreler arası referanslar
içeren karmaşık bir yüklem ise saniyeler sürebilir. Bir iyileştirme
büyürse, adlandırılmış saf bir yardımcı yükleme ayırın — bu, kanıt
parçalarını yeniden kullanır ve çözücüyü hızlandırır.

## `@verify(static)` ile başlayın, karşılığını aldığı yerde yükseltin {#start-with-verify-static-upgrade-where-it-pays}

`application` ve `systems` profilleri varsayılan olarak `@verify(runtime)`
kullanır (ve `verum verify` çalıştırdığınızda `[verify].default_strategy`
varsayılan olarak `"formal"` değerindedir), bu nedenle SMT olmadan hızlı
derleme zamanı veri akışı/CBGR denetimleri istediğiniz yerlerde
`@verify(static)` seçeneğini tercih edin. Sözleşmelerin değerler
üzerinde gerçekten akıl yürüttüğü işlevlerde `@verify(formal)`
kullanın ve güvenlik açısından kritik kodlar — kriptografi, protokol
değişmezleri ve çekirdekler — için `@verify(thorough)` tercih edin.

## Yapılandırılmış eşzamanlılığı tercih edin {#prefer-structured-concurrency}

Çağıran dönmeden önce tamamlanması gereken her `spawn`, bir `nursery`
içine aittir. Başlat-ve-unut görevleri (metrik yayıncıları, uzun
süreli döngüler) bir `Supervisor` altına aittir. Yalın `spawn` yalnızca
çok kısa ömürlü "bunu şimdi çalıştır, sonucunu önemsemiyoruz" işleri
içindir.

## Bağlamları tür imzasının parçası yapın {#make-contexts-part-of-the-type-signature}

İşleviniz `Database` kullanıyorsa bunu açıkça belirtin: `using [Database]`.
Bunu bir "genel yapılandırma" arkasına gizlemeyin. Derleyici bu bildirimi
`spawn` ve `.await` sınırları boyunca taşır; testler herhangi bir taklit
(mocking) çatısı olmadan sahte bir uygulama `provide` edebilir.

Ortak kümeleri `using Name = [...]` altında gruplayın:

```verum
using WebRequest = [Database, Logger, Cache, Clock, Metrics];

fn handle(req: Request) -> Response using [WebRequest] { ... }
```

## `&T`’yi `&checked T`’ye, `&checked T`’yi `&unsafe T`’ye tercih edin {#prefer-t-to-checked-t-to-unsafe-t}

- **Varsayılan olarak `&T` kullanın.** Kaçış analizi (escape analysis)
  çoğunu otomatik olarak yükseltir.
- **`< 15 ns`’lik bir CBGR denetiminin bile önemli olduğu** ve derleyicinin
  denetimi atlayabileceğinizi kanıtlamasını istediğiniz durumlarda açıkça
  `&checked T` isteyin.
- **Yalnızca FFI veya ilkel yapılar gerektiğinde `&unsafe T`’ye
  başvurun**; yanına mutlaka bir `// SAFETY: ...` yorumu ekleyin.

## `Result<T, E>` döndürün, `?` ile yayın {#return-result-propagate-with}

Kurtarılabilir hatalarda panik yapmayın. Geçersiz girdide panikleyen
bir kütüphane, `Result` döndüren bir kütüphaneye göre daha zor
birleştirilir.

## Kütüphane sınırları için türlendirilmiş hata toplam türleri kullanın {#use-typed-error-enums-for-library-boundaries}

```verum
type ApiError is
    | NotFound
    | Unauthorized
    | RateLimited { retry_after: Duration }
    | Upstream(Error);
```

Çağıranlar kesin biçimde `match` yapabilir; alt bileşenlerdeki
değişiklikler çağrı noktası işlemeyi bozmaz.

## Nöbetçi değerler yerine `Maybe`’yi benimseyin {#embrace-maybe-over-sentinel-values}

Yer tutucu değerler olarak `-1`, `""` veya `List.new()` yerine
`Maybe.None` çok daha açıktır. Derleyici işlemeyi zorunlu kılar;
nöbetçi değerler ise zamanla bozulur.

## İşlevleri kısa tutun; acımasızca ayırın {#keep-functions-short-extract-ruthlessly}

Verum’un ayrıntılı tür imzaları uzun işlevleri zahmetli kılar. Bu bir
özelliktir — sizi küçük, birleştirilebilir birimlere yönlendirir.
Sözleşmeleri açık işlevler hedefleyin; bırakın tür sistemi onları
belgelesin.

## Dizin tabanlı döngüler yerine yineleyicileri tercih edin {#prefer-iterators-to-index-based-loops}

```verum
// Yapmayın
let mut i = 0;
while i < xs.len() {
    process(&xs[i]);
    i += 1;
}

// Yapın
for x in xs.iter() {
    process(x);
}
```

Yineleyiciler birleştirilebilir, sınır güvenlidir ve yeniden düzenleme
gerektirmeden paralel / tembel varyantları mümkün kılar.

## `@test` paketlerini `tests/` altında düzenleyin {#write-test-near-the-code-under-test}

`verum test`, `tests/` altındaki `.vr` dosyalarında üst düzey `@test`,
`@test_case` ve `@property` işlevlerini özyinelemeli olarak keşfeder
(`src/` içindeki satır içi `@cfg(test)` modülleri `verum test` tarafından
keşfedilmez). Üretim kaynaklarına yalnızca teste özgü yardımcılar
karıştırmadan birim testlerinin yerini kolayca bulabilmek için `src/`
modül yapınızı `tests/` içinde yansıtın — örneğin `src/date.vr` ile
eşleşen `tests/date_test.vr`:

```verum
// tests/date_test.vr
mount my_cog.date.{parse_date};

@test
fn parses_iso_8601() { ... }

@test
fn rejects_invalid() { ... }
```

## Cebirsel olan her şey için özellik testleri {#property-tests-for-anything-algebraic}

```verum
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

@property
fn reverse_reverse_is_identity(xs: List<Int>) {
    let mut ys = xs.clone();
    ys.reverse();
    ys.reverse();
    assert_eq(ys, xs);
}
```

Verum’un test çalıştırıcısı yerleşik özellik tabanlı test desteği sunar.
Bunu veri yapısı değişmezleri, ayrıştırıcı gidiş-dönüşleri ve belirtimi
matematiksel bir özdeşlik olan her şey için kullanın.

## `@bench` donanımlarını odaklı tutun {#keep-bench-harnesses-focused}

`verum bench`, `benches/`, `tests/` ve `src/` altındaki sıfır argümanlı
`@bench` işlevlerini keşfeder (bunları `benches/` içinde tutmak
karşılaştırma kurulumunu kütüphane kodundan ayırır):

```verum
// benches/fib_bench.vr
mount my_cog.fib.{fibonacci_iterative};

const ITERS: Int = 1_000;

@bench
fn bench_fibonacci_iter() {
    let mut i = 0;
    while i < ITERS {
        let _ = fibonacci_iterative(30);
        i += 1;
    }
}
```

`verum bench` ile çalıştırın. Karşılaştırmaları anlamlı tutun:
ölçtüğünüz şey bu değilse kurucu ağırlıklı kodları kıyaslamayın.

## Belgelendirme birinci sınıf bir çıktıdır {#documentation-is-a-first-class-deliverable}

Her `public` öğenin üzerinde `///` kullanın. İmza tek başına açıklayıcı
değilse kısa bir örnek ekleyin. Belge üreteci (`verum doc`) bunları
gezinilebilir bir siteye dönüştürür.

## Bir cog’u düzenleme {#organising-a-cog}

```
my-cog/
├── verum.toml
├── README.md
├── src/
│   ├── lib.vr             # genel API yeniden dışa aktarımları
│   ├── types.vr           # çekirdek türler
│   ├── parser.vr          # dosya başına bir kavram
│   ├── serde.vr
│   └── internal/          # genel olmayan yardımcılar
│       ├── mod.vr
│       └── util.vr
├── tests/
│   └── integration.vr
├── benches/
│   └── perf.vr
└── examples/
    └── quickstart.vr
```

## Adlandırma yüzeyi — sırayla {#naming-surface-in-order}

1. **İsimler** — `User`, `Request`, `Connection`.
2. **Sıfatlar** — `Sorted<T>`, `Validated`, `NonEmpty<T>`.
3. **Fiiller** — `process`, `validate`, `connect`.
4. **Zarflar** (nadir) — `eagerly_collect`, `lazily_map`. Yalnızca hem
   ucuz hem maliyetli bir varyantı tutmaya değer olduğunda.

## Aşırı parametrelendirmeyin {#don-t-over-parameterise}

`Collection<Display + Hash + Ord>` alan bir işlev muhtemelen çok fazla
iş yapıyordur. Çok biçimlilik kendini amorti edene kadar somut türlere
eğilim gösterin. İki somut çağıranınız olduğunda jenerikler ekleyin.

## Profil çıkardıktan sonra optimize edin {#optimise-after-profiling}

`verum profile` ve `verum bench` doğruluk kaynaklarınızdır. Ölçmeden
önce elle optimize etmeyin — CBGR kaçış analizi şaşırtıcı derecede
iyidir, LLVM ise daha da iyidir. Bu ikisinin birleşimi çoğu zaman elle
yazılmış "hızlı" kodu geride bırakır.

## Ayrıca bakınız {#see-also}

- **[Stil kılavuzu](/tr/docs/guides/style-guide)** — daha alt düzey
  kurallar.
- **[İyileştirme örüntüleri](/tr/docs/cookbook/refinements)**.
- **[Nursery](/tr/docs/cookbook/nursery)**.
