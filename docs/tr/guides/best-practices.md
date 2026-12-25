---
sidebar_position: 3
title: "En iyi uygulamalar"
description: "Standart kütüphanenin ve üretim düzeyindeki Verum kodlarının üzerinde birleştiği örüntüler."
locale: "tr"
canonicalId: "guides/best-practices"
canonicalSha256: "d214b10ea179bef4"
slug: "/tr/docs/guides/best-practices"
---

# En iyi uygulamalar {#best-practices}

Deneyimli kullanıcıların üzerinde birleştiği deyimler ve düzenleme
ilkeleri. Kısa, net ve gerekçeli.

## Önce alanınızı, ardından verinizi modelleyin {#model-your-domain-then-your-data}

Verum size iyileştirme türleri, toplam türleri, kayıtlar ve yeni türler
(newtypes) sunar. Yeni bir alanı şekillendirirken bunları bu sırayla
kullanın.

1. **İyileştirme türleri** değişmezleri yakalar: `Port is Int { 1..=65535 }`,
   `NonEmpty<T> is List<T> { self.len() > 0 }`.
2. **Toplam türleri** kapsamlı biçimde ele alınması gereken seçenekleri
   yakalar: `type Outcome is Success(Data) | Failure(Reason)`.
3. **Kayıtlar** adlandırılmış alanları bir araya getirir: `type User is { id, name, email }`.
4. **Yeni türler (newtypes)** yapısal olarak özdeş ilkel türleri ayırt eder:
   `type UserId is (Int) { self > 0 }`.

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

Her işlev statik doğrulamayı ücretsiz alır. Sözleşmelerin değerler
üzerinde gerçekten akıl yürüttüğü işlevlerde `@verify(formal)`
kullanın. Güvenlik açısından kritik alanlar — kriptografi, protokol
değişmezleri, çekirdekler — için `@verify(thorough)` tercih edin.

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
- **1,2–1,7 ns’nin bile önemli olduğu** ve derleyicinin denetimi
  atlayabileceğinizi kanıtlamasını istediğiniz durumlarda açıkça
  `&checked T` isteyin.
- **Yalnızca FFI veya ilkel yapılar gerektiğinde `&unsafe T`’ye
  başvurun**; yanına mutlaka bir `// SAFETY: ...` yorumu ekleyin.

## `Result<T, E>` döndürün, `?` ile yayın {#return-result-propagate-with}

Kurtarılabilir hatalarda panik yapmayın. Geçersiz girdide panikleyen
bir kütüphane, `Result` döndüren bir kütüphaneye göre daha zor
birleştirilir.

## Kütüphane sınırları için türlendirilmiş hata numaralandırmaları kullanın {#use-typed-error-enums-for-library-boundaries}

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

## `@test`’i test edilen kodun yakınına yazın {#write-test-near-the-code-under-test}

`@test` ile yazılan birim testleri test edilen kodla aynı dosyada (veya
yanındaki bir `_test.vr` dosyasında) yer alır. Entegrasyon testleri
`tests/` dizinine gider. Ana kaynak dosyada `@cfg(test)` koruması
olmadan yalnızca teste özgü kod biriktirmeyin.

```verum
public fn parse_date(s: &Text) -> Result<Date, ParseError> { ... }

@cfg(test)
module tests {
    @test fn parses_iso_8601() { ... }
    @test fn rejects_invalid() { ... }
}
```

## Cebirsel olan her şey için özellik testleri {#property-tests-for-anything-algebraic}

```verum
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

@property
fn reverse_reverse_is_identity(xs: List<Int>) {
    assert_eq(xs.reversed().reversed(), xs);
}
```

Verum’un VCS’si yerleşik bir özellik tabanlı test çatısı içerir. Bunu
veri yapısı değişmezleri, ayrıştırıcı gidiş-dönüşleri ve belirtimi
matematiksel bir özdeşlik olan her şey için kullanın.

## Karşılaştırmalar ölçtükleri kodun yanında yer alır {#benchmarks-belong-next-to-the-code-they-measure}

```verum
@bench
fn bench_fibonacci_iter(b: &mut Bencher) {
    b.iter(|| fibonacci_iterative(30));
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
