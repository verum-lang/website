---
sidebar_position: 1
title: base
description: "Verum başlangıç yüklemesi (prelude) — Maybe, Result, Iterator, işleç protokolleri, panic, env ve hücreler."
status: partial
status_detail: "Yorumlayıcı uyumluluk paketleri core.base alt modülleri genelinde geçer (INVENTORY.md içinde base/env ve base/coercion complete, çekirdek türler ise partial olarak işaretlenmiştir); yerel AOT denkliği ile kalan yineleyici/veri/görüntüleme uç durumları alt modül bazında izlenmektedir."
locale: "tr"
canonicalId: "stdlib/base"
canonicalSha256: "20eebb6f19d05e6e"
slug: "/tr/docs/stdlib/base"
---

# `core.base` — Temel türler ve protokoller {#core-base-foundational-types-and-protocols}

`core.base`, temel söz dağarcığını, işleç ve yetenek protokollerini, yineleme modelini, içsel değiştirilebilirlik hücrelerini, akıllı işaretçileri, panik/doğrulama yardımcılarını, ortam erişimini, dinamik JSON verisini, serileştirme sözleşmelerini, günlüklemeyi, sürümlemeyi, örüntü eşlemeyi, yeniden deneme birleştiricilerini ve dizge uzaklığı algoritmalarını sağlar.

### Çekirdek ilkel seçimi {#choosing-a-core-primitive}

| İhtiyaç | Tür / Alt modül | Neden |
|---|---|---|
| İsteğe bağlı değer | `Maybe<T>` (`core.prelude`) | Boş işaretçiler olmadan açık varlık (`Some(v)`) veya yokluk (`None`) |
| Kurtarılabilir hata | `Result<T, E>` (`core.prelude`) | `?` ve `try { ... } recover` ile tipli hata yayılımı |
| Tek sahipli heap kutusu veya paylaşılan tutamaç | `Heap<T>`, `Shared<T>`, `Weak<T>` (`core.prelude`) | Belirlenimci heap sahipliği veya başvuru sayımlı paylaşım |
| Tek iş parçacıklı içsel değiştirilebilirlik | `Cell<T>`, `RefCell<T>`, `OnceCell<T>`, `LazyCell<T>` (`core.prelude`) | Denetimli değişiklik veya tembel tek seferlik ilklendirme |
| Dinamik JSON değer ağacı | `Data`, `parse_json`, `to_json` (`core.base.data`) | Şemasız JSON ayrıştırma, oluşturma ve yol dolaşımı |
| Yeniden denemeler, günlükleme, semver, glob'lar, bulanık eşleştirme | `core.base.{retry, log, semver, glob, string_distance}` | Gerektiğinde açıkça bağlanan Halka 2 yardımcıları |

## Hızlı başlangıç {#quick-start}

```verum
mount core.base.semver.SemVer;

fn parse_port(raw: &Text) -> Result<Int, Text> {
    let n = raw.parse_int().map_err(|_| "invalid port".clone())?;
    if n > 0 && n <= 65535 { Result.Ok(n) } else { Result.Err("port out of range".clone()) }
}

fn main() {
    // Maybe, Result, Ordering, List ve assert core.prelude içindedir;
    // core.base.semver gibi üst halka alt modülleri açıkça bağlanır.
    let port: Maybe<Int> = parse_port(&"8080").ok();
    assert_eq(port.unwrap_or(80), 8080);

    let current = SemVer.parse(&"1.2.0").unwrap();
    let target  = SemVer.parse(&"1.3.0").unwrap();
    assert(current.cmp(&target) is Ordering.Less);
}
```

### Çok halkalı düzen ve `core.prelude` {#multi-ring-layout-and-core-prelude}

`core.base`, `core/rings.toml` içinde dört bağımlılık halkasına yayılır:

| Halka | Katman | `core.base` üyeleri |
|---|---|---|
| **0** | `primitive` | `maybe`, `result`, `ordering`, `ops`, `protocols`, `iterator`, `cell`, `memory`, `panic`, `error`, `primitives`, `coercion` |
| **0.5** | `contract` | `base.serde` (bağımlılıksız serileştirme protokolleri) |
| **1** | `platform` | `base.env` (süreç argümanları, ortam değişkenleri, işletim sistemi sorguları) |
| **2** | `data` | `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` |

:::info{title="core.prelude neleri otomatik olarak içe aktarır"}
`core.prelude` (`core/mod.vr` içinde satır içi tanımlıdır) Dil Dahil Etme Yasası (Language Inclusion Law) uyarınca **titizlikle seçilmiştir** — `core.base.*` için bir dizin glob'u **değildir**. Kapsama yalnızca dilbilgisinin, tür denetleyicisinin ve `@derive(...)` yapısının gerektirdiği öğeleri otomatik olarak getirir: `maybe`, `result`, `ordering`, `protocols`, `ops`, `error`, çekirdek `iterator` protokolleri/aralıkları/kurucuları (tüm bağdaştırıcı yapı adları değil), `panic`, `memory`, `cell`, `primitives`, `coercion` ve ayrıca Halka 0 tanımlayıcı modüllerinden `Text`, `List`, `Map` ile `Set`. Halka 0 dışındaki alt modüller (`base.serde`, `base.env`, `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive`) kullanım noktasında açıkça bağlanır (`mount`).
:::

### `Result` ve `Maybe` birleştirici özet tablosu {#result-maybe-cheat-sheet}

| İşlem | `Maybe<T>` | `Result<T, E>` | Amaç |
|---|---|---|---|
| İç değeri dönüştürme | `m.map(f)` | `r.map(f)` | `Some`/`Ok` üzerinde `f` uygular, `None`/`Err` değerine dokunmaz |
| Hata değerini dönüştürme | — | `r.map_err(f)` | `E` hata türünü `E2` türüne dönüştürür |
| Başarısız olabilen adımı zincirleme | `m.and_then(f)` | `r.and_then(f)` | Başka bir `Maybe`/`Result` döndüren flat-map |
| Yedekle kurtarma | `m.or_else(f)` | `r.or_else(f)` | `None`/`Err` durumunda yedek `Maybe`/`Result` hesaplar |
| Varsayılanla çıkarma | `m.unwrap_or(v)` / `m.unwrap_or_else(f)` | `r.unwrap_or(v)` / `r.unwrap_or_else(f)` | Paniklemeden `T` üretir |
| `Maybe` ↔ `Result` köprüsü | `m.ok_or(err)` / `m.ok_or_else(f)` | `r.ok()` / `r.err()` | Eksik değer ile türlenmiş hata arasında dönüşüm yapar |
| Erken dönüş yayılımı | `m?` | `r?` | `None` veya `Err(e)` değerini çevreleyen işleve yayar |
| Kapsamlı kurtarma | `match m { ... }` | `try { ... } recover \|e\| { ... }` | Yapılandırılmış hataları bir blok boyunca işler |

### Alt modül dizini {#submodule-index}

| Dosya | Halka | İçeriği |
|---|---|---|
| `maybe.vr` | 0 | `Maybe<T>`, `MaybeIter<T>`, `collect_maybe`, `flatten_maybe`, `flatten_maybe_iter` |
| `result.vr` | 0 | `Result<T, E>`, `ResultIter<T>`, `Error` |
| `ordering.vr` | 0 | `Ordering` (`Less`, `Equal`, `Greater`) |
| `ops.vr` | 0 | `ControlFlow<B, C>`, `Try`, `FromResidual`, `Never`, `Residual`, `Drop` |
| `protocols.vr` | 0 | İşleç, karşılaştırma, biçimlendirme, sayısal, atomik ve yetenek protokolleri (`Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Send`, `Sync`, `Add`..`Shr`, `From`/`Into`, `Deref`/`AsRef`, `Numeric`, `Atomic`, `Formatter`, …) |
| `iterator.vr` | 0 | `Iterator`, `DoubleEndedIterator`, `ExactSizeIterator`, `FusedIterator`, `IntoIterator`, `FromIterator`, `Extend`, tembel bağdaştırıcılar, aralıklar ve dönüştürücüler (`Transducer`, `StatefulTransducer`, `Reducer`, `ReduceResult`) |
| `cell.vr` | 0 | `Cell`, `RefCell`, `OnceCell`, `LazyCell`, `Ref`, `RefMut`, `BorrowError`, `BorrowMutError` |
| `memory.vr` | 0 | `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>`, `Pin<T>`, `ManuallyDrop<T>`, `MaybeUninit<T>`, ham işaretçi ve bellek ayırma yardımcıları |
| `panic.vr` | 0 | `panic`, `abort`, `exit`, `assert*`, `debug_assert*`, `unreachable`, `todo`, `catch_unwind`, `catch_unwind_async`, `PanicInfo`, `Location` |
| `error.vr` | 0 | `StackFrame`, `Backtrace`, `ErrorProtocol`, `ErrorChain`, `format_error_chain` |
| `primitives.vr` | 0 | `Int`, `Float`, `Bool`, `Char`, `Byte` ve boyutlandırılmış tamsayı/kayan nokta ilkel türleri üzerindeki içkin sabitler ve yöntemler |
| `coercion.vr` | 0 | Birleştirici zorlama işaretçi protokolleri (`IntCoercible`, `TensorLike`, `Indexable`, `RangeLike`, `BytewiseFfi`, `SizedNumeric`, `ArrayCoercible`) |
| `serde.vr` | 0.5 | `Serialize`, `Deserialize`, `Serializer`, `Deserializer`, `SerdeError`, `SerdeResult<T>` |
| `env.vr` | 1 | Süreç argümanları, ortam değişkenleri (`var`, `set_var`, `VarError`), çıkış durumu, platform sorguları ve standart konumlar |
| `data.vr` | 2 | `Data` dinamik JSON benzeri değer ağacı, `DataBuilder`, `DataError`, `parse_json`, `to_json` |
| `log.vr` | 2 | `LogLevel`, `Logger` bağlam protokolü, `LogRecord`, `LogRecordBuilder`, `NullLogger`, `trace`/`debug`/`info`/`warn`/`error` |
| `retry.vr` | 2 | `RetryBackoff`, `RetryOptions<E>`, `retry_with_strategy`, `retry`, `retry_linear`, `retry_immediate`, `retry_jittered` |
| `semver.vr` | 2 | Anlamsal Sürümleme 2.0.0 `SemVer` ayrıştırıcısı ve öncelik karşılaştırıcısı |
| `semver_constraint.vr` | 2 | `SemVerConstraint`, `parse_cargo`, `parse_extended`, `parse`, ön sürüme duyarlı aralık eşleştirme |
| `glob.vr` | 2 | Kabuk tarzı glob örüntü eşleme (`compile`, `compile_with`, `matches`, `GlobPattern`, `GlobError`) |
| `string_distance.vr` | 2 | `levenshtein`, `levenshtein_bounded`, `jaro`, `jaro_winkler`, `closest`, `closest_text`, `closest_n` |
| `coinductive.vr` | 2 | Eş-özyinelemeli üretkenlik ve eşbenzerlik analizi (`CorecursiveCall`, `check_productivity`, `ObservationTrace`, `bisimilar_up_to`) |
| *(tanımlayıcılar)* | 2 | Benzersiz tanımlayıcı üreteçleri (`Uuid`, `Ulid`, `NanoId`, `Snowflake`) [`core.id`](/tr/docs/stdlib/id) içinde yer alır. |

## Modül durumu {#module-status}

Her `core.base.*` modülü, nelerin doğrulandığını ve nelerin kısmi kaldığını gösteren açık bir uyumluluk durumu taşır. Bu durum, `core-tests/base/<module>/` tarafından hem `verum test --interp` (Katman 0 VBC (Verum bayt kodu) yorumlayıcısı) hem de `verum test --aot` (Katman 1 LLVM AOT) altında çalıştırılan modülün genel API yüzeyi üzerindeki doğruluk tablosudur. Aynı kaynak dosyasının her ikisinden de geçmesi ZORUNLUDUR — yorumlayıcı/AOT ayrışması başlı başına bir test başarısızlığıdır (keşif sözleşmesi için [`core-tests/`](https://github.com/verum-lang/verum/tree/main/core-tests) bağlantısına bakın).

| Durum | Anlamı |
|---|---|
| **complete** | **stable** durumunun gerektirdiği her şey, artı uyumluluk envanterinin en yüksek derecesi için belirlediği kapsam eşiği: özellik testleriyle sabitlenmiş cebirsel yasalar, doğrulanmış standart kütüphane çapraz tümleşimi ve modülün denetim bulgularının tamamlanması veya yönlendirilmesi. Bir **stable** modül bunlar tamamlandığında **complete** durumuna yükselir — bu ikisi eşanlamlı değildir. |
| **stable** | Her genel yöntem `--interp` ve `--aot` altında uyumluluk testinden geçmiştir. Cebirsel yasalar kapsamlı veya büyük tanım kümesine sahip özellik testleriyle sabitlenmiştir. Standart kütüphane çapraz tümleşimi doğrulanmıştır. Üretimde güvenle bağımlı olunabilir. |
| **partial** | Genel API’nin bir alt kümesi uyumluluk testinden geçmiş ve kararlıdır. Geri kalanı, kapsamı engelleyen belirli kusurları sabitleyen `@ignore` ek açıklamalı testler aracılığıyla `regression_test.vr` içinde çalıştırılır. Yoksayılmamış API yüzeyi güvenlidir; diğer her şey modül bazında "Açık kusurlar" altında belgelenmiştir. |
| **regression-only** | Modül, üst düzey standart kütüphane / dil düzeyindeki kusurlar tarafından engellenmektedir (işlev kimliği yeniden eşleme, arşiv tabanlı varsayılan yöntem yönlendirmesi, döndürülen `&Text` üzerinde CBGR nesil izleme, …). Genel API testleri geçmez — yalnızca hata biçimlerini sabitlemek için `@ignore` ek açıklamalı regresyonlar mevcuttur. Yükseltilene kadar üretimde kullanmaktan kaçının. |
| **undocumented** | Bu başvurudaki belgeler yetkilidir, ancak modül `core-tests/` uyumluluk paketinden geçirilmemiştir. Sayfa kaynağın en iyi çabayla alınmış bir anlık görüntüsüdür; çalışma zamanı davranışından sapabilir. |
| **unverified** | Uyumluluk paketi bu modül üzerinde çalıştırılmamıştır; dolayısıyla bu satırdaki hiçbir şey bir ölçüm değildir. **undocumented** durumundan farklıdır: modül `core-tests/` içine YÖNLENDİRİLMİŞTİR, ancak bir sonuç talep etmeye başlayan canlılık denetiminden bu yana hiçbir sonuç kaydedilmemiştir. |

| Modül | Durum | Uyumluluk paketi |
|---|---|---|
| `maybe.vr`           | **partial** | [core-tests/base/maybe](https://github.com/verum-lang/verum/tree/main/core-tests/base/maybe) — birim, özellik ve tümleştirme paketleri `--interp` altında geçmektedir. `Maybe<T>`, `Deref` protokolünü uygular ve yalın `None`, ilk kaydedilen üst türe göre değil beklenen türe göre çözümlenir. |
| `result.vr`          | **partial** | [core-tests/base/result](https://github.com/verum-lang/verum/tree/main/core-tests/base/result) — birim, özellik, tümleştirme, `try` bloğu ve `try` protokolü paketleri `--interp` altında geçmektedir. |
| `ordering.vr`        | **partial** | [core-tests/base/ordering](https://github.com/verum-lang/verum/tree/main/core-tests/base/ordering) — yönlendirici `Int.cmp`, `Float.cmp` (NaN değerleri `Equal` olarak karşılaştırılır), `Bool.cmp` (false &lt; true) ve `Text.cmp` işlemlerini satır içi açar (inline). Bir referans üzerinden yapılan karşılaştırmalar — `xs[0].cmp(&xs[1])`, `a.cmp(&record.f)` — değerler üzerindeki karşılaştırmalarla aynı yoldan geçer. `f"{x}"`, mevcut olduğunda kullanıcı tanımlı `implement Display for T` üzerinden yönlendirilir. |
| `ops.vr`             | **partial** | [core-tests/base/ops](https://github.com/verum-lang/verum/tree/main/core-tests/base/ops) — birim, özellik, tümleştirme ve regresyon paketleri `--interp` altında geçer ve `ControlFlow<B, C>` / `Try` / `FromResidual` / `Never` / `Drop` yüzeyini kapsar. |
| `protocols.vr`       | **partial** | [core-tests/base/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/base/protocols) — birim, özellik, tümleştirme ve protokolden bağımsız paketler `--interp` altında geçer; `Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `From`, `Into` ve `Add`’dan `Shr`’ye kadar olan protokolleri kapsar. |
| `iterator.vr`        | **partial** | [core-tests/base/iterator](https://github.com/verum-lang/verum/tree/main/core-tests/base/iterator) — temel, özellik, tümleştirme, protokolden bağımsız ve regresyon paketleri `--interp` altında geçer; birim paketi belgelenmiş ertelenmiş durumlardan oluşan bir kuyruk barındırır. **Dönüştürücüler (transducers) uçtan uca çalışır:** `Transducer.map`, `.filter`, `.filter_map`, `.take_while`, `.identity`, `.inspect` ve `.compose2` `.transduce(…)` üzerinden, `.take`, `.drop`, `.drop_while` ve `.dedupe` ise `.transduce_stateful(…)` üzerinden yürütülür. `Range.reduce_with` doğrudan çalışır; **sınırlama:** modüller arası `Iterator` alıcıları (`xs.iter()`, `xs.into_iter()`, `Deque.iter()`, `"ab".chars()`) üzerindeki `reduce_with` çağrıları ara bir bağdaştırıcı (`.map`, `.take`, `.rev` veya `.filter` gibi) gerektirir. |
| `cell.vr`            | **partial** | [core-tests/base/cell](https://github.com/verum-lang/verum/tree/main/core-tests/base/cell) — `Cell`, `RefCell`, `OnceCell` ve `LazyCell` `--interp` altında geçer. Bir `RefCell` korumasını (`*rc.borrow()`) ve bir `LazyCell`’i (`*cell`) dereferanslamak doğrudan iç değeri verir; bir `Ref` / `RefMut` koruması üzerinden iç değerin yöntemlerini çağırmak açık bir `*` dereferansı gerektirir. |
| `memory.vr`          | **partial** | Yorumlayıcı ve yerel arka uç; `Heap<T>` oluşturma, yük ödünç alma ve değiştirme, ham sahiplik aktarımları ve yok etme işlemlerini çalıştırır. [Heap yaşam döngüsü testleri](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/tests/heap_lifecycle.rs) · [Bellek uyumluluk paketi](https://github.com/verum-lang/verum/tree/main/core-tests/base/memory) |
| `panic.vr`           | **partial** | [core-tests/base/panic](https://github.com/verum-lang/verum/tree/main/core-tests/base/panic) — birim, özellik, tümleştirme ve regresyon paketleri `--interp` altında geçer; `panic`, `abort`, `exit`, `unreachable`, `todo`, `assert*` ailesi, `Location`, `PanicInfo`, `catch_unwind`, `CatchResult` ve `PanicHook` öğelerini kapsar. |
| `env.vr`             | **complete** | [core-tests/base/env](https://github.com/verum-lang/verum/tree/main/core-tests/base/env) — birim, özellik, tümleştirme ve regresyon paketleri `--interp` altında geçer; süreç argümanlarını (`args`, `arg`, `args_count`), ortam değişkenlerini (`var`, `var_opt`, `set_var`, `remove_var`, `VarError`), çıkış durumu yardımcılarını ve standart dizin erişimcilerini (`home_dir`, `user`, `path`, `temp_dir`, `shell`, `locale`) kapsar. |
| `data.vr`            | **partial** | [core-tests/base/data](https://github.com/verum-lang/verum/tree/main/core-tests/base/data) — birim, özellik, tümleştirme ve regresyon paketleri `--interp` altında geçer; yedi varyantlı `Data` cebirsel veri türünü (`Null`/`Bool`/`Int`/`Float`/`Text`/`Array`/`Object`), `DataBuilder`, `parse_json`, `to_json` ve yol gezinmesini kapsar. Zincirlenmiş `.new().set(...).build()` dönüş değeri yöntem çözümlemesi kısmi kalmaktadır; gerektiğinde oluşturulan `Data` değerini türlenmiş bir yerel değişkene bağlayın. |
| `serde.vr`           | **partial** | [core-tests/base/serde](https://github.com/verum-lang/verum/tree/main/core-tests/base/serde) — birim, özellik, tümleştirme ve regresyon paketleri `--interp` altında geçer; `SerdeError` fabrikalarını, `SerdeResult<T>` türünü ve `Serialize` / `Deserialize` / `Serializer` / `Deserializer` protokollerini kapsar. İletim biçimi (wire-format) gidiş-dönüşleri `core-tests/encoding/` altında çalıştırılır. |
| `error.vr`           | **partial** | [core-tests/base/error](https://github.com/verum-lang/verum/tree/main/core-tests/base/error) — `StackFrame.new`, eşitlik ve biçimlendirme geçer; varyant yükü biçimlendirmesi ve `f"{...}"` üzerinden `Display`/`Debug` biçimlendirici yönlendirmesi kısmi kalmaktadır. |
| `log.vr`             | **partial** | [core-tests/base/log](https://github.com/verum-lang/verum/tree/main/core-tests/base/log) — birim, özellik, tümleştirme ve regresyon paketleri `--interp` altında geçer; `LogLevel` (`Trace`..`Error`), `level_*()` kurucuları, `LogRecord`, `LogRecordBuilder` ve `NullLogger` öğelerini kapsar. Zincirlenmiş bir `LogRecordBuilder.new()...build()` dönüş değerindeki alanlara doğrudan erişim kısmi kalmaktadır; önce oluşturulan kaydı türlenmiş bir yerel değişkene bağlayın. |
| `coinductive.vr`     | **partial** | [core-tests/base/coinductive](https://github.com/verum-lang/verum/tree/main/core-tests/base/coinductive) — birim, özellik, tümleştirme ve regresyon paketleri `--interp` altında geçer; `CorecursiveCall`, `ProductivityResult`, `Observation` ve `ObservationTrace` öğelerini kapsar. `t.steps[i].payload` üzerinden iç içe bir alana doğrudan erişmek için önce `t.steps[i]` öğesini türlenmiş bir yerel değişkene bağlamak gerekir. |
| `primitives.vr`      | **partial** | [core-tests/base/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/base/primitives) — `Int.checked_add` / `checked_sub`, `wrapping_*` ve `saturating_*` aileleri ve sayısal sabitler (`Int.MAX`, `Int.BITS`, `Float.BITS`, `Float.NAN`, `Float.INFINITY`, `Float.PI`, `Float.MAX`, `Float.MIN`, `Float.EPSILON`, `Float.NEG_INFINITY`) geçer. Tür dönüştürülmüş (cast) bir alıcı üzerinde çağrılan bir yöntem, `(n as Byte).count_ones()`, dönüştürülen türün anlambilimini korur. **Sınırlamalar:** endian dönüşümü AOT eşliği [bayt dönüşüm sınırlamalarına](/tr/docs/stdlib/intrinsics#byte-conversion-limitations) tabi kalmayı sürdürür; boyutlandırılmış tamsayılarda `saturating_add` üzerinden genişlik yayılımı ve `let` ile bağlanmış dönüşümlerin katlanması kısmi kalmaktadır. |
| `glob.vr`            | **partial** | [core-tests/base/glob](https://github.com/verum-lang/verum/tree/main/core-tests/base/glob) — birim, özellik, tümleştirme ve regresyon paketleri `--interp` altında geçer; `*`, `**`, `?`, karakter sınıfları (`[abc]`, `[a-z]`, `[!abc]`), kaçışlar ve büyük/küçük harf duyarlılığı kipleri genelinde `compile`, `compile_with` ve `GlobPattern.matches_path` işlevlerini kapsar. |
| `coercion.vr`        | **complete** | [core-tests/base/coercion](https://github.com/verum-lang/verum/tree/main/core-tests/base/coercion) — birim, özellik ve tümleştirme paketleri `--interp` altında geçer; `IntCoercible`, `Indexable`, `RangeLike`, `TensorLike` ve `BytewiseFfi` işaretçi protokollerini ve sayısal/sarmalayıcı zorlama (coercion) kafesini kapsar. |
| `mod.vr`             | **partial** | [core-tests/base/mod](https://github.com/verum-lang/verum/tree/main/core-tests/base/mod) — birim, özellik, tümleştirme, başlangıç yüklemesi (prelude) ve regresyon paketleri `--interp` altında geçer; başlangıç yüklemesi yeniden dışa aktarımlarını (`Maybe`, `Result`, `Ordering`, `List`, `Map`, `Set`, `Heap`), tür takma adlarını (`Byte`, `Bytes`, `TextResult`), sürüm sabitlerini ve `Eq`/`Ord`/`Clone` erişilebilirliğini kapsar. Bilinen sınırlamalar: kapsayıcı `(1..=10).sum()` ve `take(&mut x)` sıfırlama anlambilimi kısmi kalmaktadır. |
| `string_distance.vr` | **partial** | [core-tests/base/string_distance](https://github.com/verum-lang/verum/tree/main/core-tests/base/string_distance) — birim, özellik, tümleştirme ve regresyon paketleri `--interp` altında geçer; tam ve sınırlı Levenshtein uzaklığını, Jaro ve Jaro-Winkler benzerliğini ve `closest_text` / `closest_n` işlevlerini kapsar. `List<(Text, Int)>[i].0` üzerinden demet bileşenlerine doğrudan erişmek için önce türlenmiş bir yerel değişken üzerinden yapıyı çözmek gerekir. |
| `semver.vr`          | **partial** | [core-tests/base/semver](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver) — [Sürüm önceliği](#semver-semantic-versioning-2-0-0) ve sürüm bileşenlerine salt okunur erişim. |
| `semver_constraint.vr` | **partial** | [core-tests/base/semver_constraint](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver_constraint) — Yayınlama ve genişletilmiş ifadeler için [Sürüm gereksinimleri](#version-requirements). `SemVerConstraint.Comparator` hangi bileşenlerin atlandığını kaydeder. |
| `retry.vr`           | **partial** | [Yeniden deneme uyumluluk testleri](https://github.com/verum-lang/verum/tree/main/core-tests/base/retry). Yeniden deneme yardımcıları ilk başarıyı veya işlemi durduran denemenin hatasını döndürür. Hata türleri bir `Clone` uygulaması olmadan kullanılabilir. |

Durum tablosu çalışma zamanı uyumluluk kapsamını yansıtırken, her modülün kaynak üstverisi (`lifecycle: Lifecycle.Definition`) standart kütüphanedeki bildirim yaşam döngüsünü kaydeder. Güncel arka uç kapsamı için yukarıdaki tabloya başvurun.

## Geri çekilmeli yeniden deneme (`core.base.retry`) {#retry-behavior}

Halka 2 (`data`). `mount core.base.retry.{...};` ile açıkça bağlayın.

### `RetryBackoff` {#retrybackoff}

```verum
public type RetryBackoff is
    | None
    | Linear { delay_ms: Int }
    | Exponential { initial_ms: Int, max_ms: Int, multiplier: Float }
    | ExponentialJitter { initial_ms: Int, max_ms: Int, multiplier: Float, jitter_factor: Float }
    | Immediate
    | Jittered { base_ms: Int, max_ms: Int };

implement RetryBackoff {
    public fn delay_for_attempt(&self, attempt: Int) -> Int;  // 0-indexed attempt
}
```

| Varyant | Gecikme formülü (milisaniye) |
|---|---|
| `None` / `Immediate` | `0` (denemeler arasında bekleme yok) |
| `Linear { delay_ms }` | Sabit `delay_ms` |
| `Exponential { initial_ms, max_ms, multiplier }` | `min(initial_ms * multiplier^attempt, max_ms)` |
| `ExponentialJitter { initial_ms, max_ms, multiplier, jitter_factor }` | `min(base + base * jitter_factor * random_float(), max_ms)` |
| `Jittered { base_ms, max_ms }` | `max_ms` ile sınırlandırılmış, `0.5` titreşim çarpanlı `2.0^attempt` üstel geri çekilme |

### `RetryOptions<E>` ve birleştiriciler {#retryoptions-and-combinators}

```verum
public type RetryOptions<E> is {
    max_attempts: Int,
    strategy: RetryBackoff,
    should_retry: fn(&E) -> Bool,
};

implement<E> RetryOptions<E> {
    public fn simple(max_attempts: Int) -> RetryOptions<E>;
    public fn exponential(max_attempts: Int, initial_delay_ms: Int, max_delay_ms: Int) -> RetryOptions<E>;
    public fn linear(max_attempts: Int, delay_ms: Int) -> RetryOptions<E>;
    public fn with_should_retry(self, predicate: fn(&E) -> Bool) -> RetryOptions<E>;
}

public fn retry_with_strategy<T, E, F: fn() -> Result<T, E>>(operation: F, config: RetryOptions<E>) -> Result<T, E>;
public fn retry<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, operation: F, initial_delay_ms: Int = 100, max_delay_ms: Int = 5000) -> Result<T, E>;
public fn retry_linear<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, delay_ms: Int, operation: F) -> Result<T, E>;
public fn retry_immediate<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, operation: F) -> Result<T, E>;
public fn retry_jittered<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, initial_delay_ms: Int, max_delay_ms: Int, operation: F) -> Result<T, E>;
```

```verum
mount core.base.retry.{RetryOptions, retry_with_strategy};

type RpcError is Transient | Fatal;

fn fetch_with_retry(mut remaining_failures: Int) -> Result<Int, RpcError> {
    let opts: RetryOptions<RpcError> = RetryOptions.linear(4, 10)
        .with_should_retry(|err: &RpcError| *err is RpcError.Transient);
    retry_with_strategy(|| {
        if remaining_failures > 0 {
            remaining_failures -= 1;
            Result.Err(RpcError.Transient)
        } else {
            Result.Ok(200)
        }
    }, opts)
}
```

`max_attempts` argümanı ilk çağrıyı da içerir ve en az bir olmalıdır (girişte doğrulanır).
`retry_with_strategy`, başka bir deneme mevcut olduğunda `should_retry` işlevini geçerli hataya bir referansla çağırır. Yanlış (`false`) bir sonuç uyumadan o hatayı hemen döndürür. Doğru (`true`) bir sonuç (`0` numaralı deneme dizininden başlayarak) `delay_for_attempt(attempt)` milisaniye uyur ve işlemi yeniden çağırır. Başarısız olan son denemede yardımcı, doğrudan o denemenin hatasını döndürür; `E` türünün `Clone` uygulaması gerekmez.

Derleyici özelleştirme sırasında geri çağrının çağrı kuralını (calling convention) kaybettiğinde, bir yeniden deneme işleminin yerel derlemesi başarısız olabilir.

## Gözlem izleri {#observation-traces}

`ObservationTrace.prefix(n)`, en fazla ilk `n` gözlemi içeren sahipli bir iz döndürür. Seçilen her gözlemin kendi etiketi ve yük metni vardır. Önek kullanımda kalırken kaynak iz yeniden okunabilir veya kapsam dışına çıkabilir. Sıfır uzunluğundaki bir önek hiç gözlem içermez.

## Yöntem yönlendirme yüzeyi {#method-dispatch-surface}

Yorumlayıcının yöntem yönlendirme akışı birkaç mekanizmayı birleştirir — her biri kullanıcı kodunun dayandığı bir davranış sınıfına katkıda bulunur. Belirli bir çağrı noktası için hangi mekanizmanın devreye girdiğini bilmek, çalışma zamanındaki "yöntem bulunamadı" tanılarını daraltmaya yardımcı olur.

| Katman | Yönlendirdiği | Örnek |
|---|---|---|
| **Bildirilmiş sayısal gövde** | Kaynak gövdesine sahip tam olarak çözümlenmiş bir sayısal yöntem, ilkel genişlik yönlendirmesinden önce kendi bildiriminin sözleşmesini korur. | `USize` ve `UInt64` aynı yöntem adı için farklı dönüş türleri bildirebilir. |
| **Katman-0 satır içi** | Seçilmiş bir sayısal kaynak gövdesi öncelik almadığında yorumlayıcı tarafından işlenen yerleşik ilkel yöntemler (`Int.cmp`, `Bool.lt`, `Float.partial_cmp`, `Text.eq`, `List.len`, `Map.get`, ...). | `42.cmp(&43) == Less` |
| **Alıcı türü nitelemeli arama** | İşlev tablosuna karşı `<TypeName>.<method>`; tür adını kurtarmak için alıcı yığın başlığının `TypeId` değerini kullanır. | `MyError.message(&err)` |
| **Yerleşik TypeId → kurallı ad geri dönüşü** | Alıcı sabit kodlanmış bir yerleşik `TypeId` (Range/List/Map/Set/Maybe/Result/...) taşıdığında ancak `self.types` içinde bir `TypeDescriptor` bulunmadığında, yönlendirici `TypeId` değerini kurallı ada (`TypeId(517)` için `Range` vb.) eşler ve aramayı yeniden dener. | `range` değerinin aralık `TypeId`’sini taşıdığı `range.collect()` |
| **Alıcı türü geçersiz kılma (nitelemeli uyuşmazlık)** | Kod üretimi `T.method` ürettiğinde ancak çalışma zamanı alıcısı gerçekte farklı bir tür olduğunda (takma ad/çıkarım kayması), yönlendirici `<actual>.<bare>` ile yeniden dener. | Bir `Result` alıcısı üzerinde `Text.is_err` olarak üretilmiş `r.is_err()` |
| **Protokol varsayılan yöntem geri dönüşü** | Alıcının `TypeDescriptor.protocols` listesini gezer; her uygulama için protokolün varsayılan gövdesini (`<ProtocolName>.<method>`) dener. | `message` yöntemini geçersiz kılmadan `implement ErrorProtocol` yapan kullanıcı tanımlı bir `MyError` üzerinde `err.message()` |
| **Deref protokolü otomatik dereferansı** | Bir yığın alıcısı üzerinde yöntem yönlendirmesi başarısız olduğunda, iç değerleri açmak için `deref()` çağırarak `Deref` zincirini (sınırlı derinlik 4) gezer, ardından nitelemeli adla yönlendirmeyi yeniden dener. | `RefMut<List<T>>` üzerinde `refmut.push(item)` |
| **Hedef türüne duyarlı `.into()` yeniden yazımı** | Kod üretimi zamanında `let x: T = expr.into()` ifadesi, işlev tablosunda `T.from` mevcut olduğunda `T.from(expr)` olarak yeniden yazılır. | `let opt: Maybe<Int> = 42.into()` → `Some(42)` |
| **Benzersiz yalın son ek eşleşmesi** | Yalın ad yöntemi işlev tablosu genelinde benzersiz olduğunda (`*.<name>` ile biten tek işlev) son çare; belirsizlikte atlanır. | Benzersiz bir `*.next` işlevine çözümlenen nitelemesiz `it.next()` |

Bir sayısal türün depolama genişliği yöntem bildirimini belirlemez. Örneğin `USize.to_be_bytes`, `List<Byte>` bildirirken `UInt64.to_be_bytes`, `[Byte; 8]` bildirir. Kaynak gövdesi olmayan bir ileri bildirim, mevcut yerleşik geri dönüşü korur. Bu bildirim kuralları seçilen her çağrının dönüş sözleşmesini korur. Kaynak ve çözülmüş bayt kodu LLVM/JIT denetimleri hem büyüyebilir listeleri hem de paketlenmiş sabit dizileri kapsar; olağan AOT desteği [bayt dönüşüm sınırlamalarına](/tr/docs/stdlib/intrinsics#byte-conversion-limitations) tabi olmaya devam eder.

Tablo yönlendirme mekanizmalarını özetler; sıraları ayrıca alıcıya ve derleyici tarafından seçilen çağrıya da bağlıdır. Protokol varsayılanları ve `Deref` yönlendirmesi çözümlenmemiş çağrıları işler. "Yöntem bulunamadı" tanısı, gerekli bir modülün yüklenmediğini, bir protokol uygulamasının eksik olduğunu veya çağrının adının arşivlenmiş bildirimle uyuşmadığını gösterebilir.

---

## `Maybe<T>` — isteğe bağlı değer {#maybe-optional-value}

```verum
type Maybe<T> is None | Some(T);
```

`Option` türünün Verum karşılığıdır. Bir değerin mevcut olmayabileceği her yerde kullanılır.

### Oluşturma {#constructing}

```verum
let a: Maybe<Int> = Maybe.Some(42);
let b: Maybe<Int> = Maybe.None;

let parsed: Result<Int, ParseError> = "42".parse_int();  // Result<Int, ParseError>
let maybe_n: Maybe<Int> = "42".parse_int().ok();         // or "42".try_to_int()
```

### İnceleme {#inspecting}

```verum
m.is_some() -> Bool
m.is_none() -> Bool
m.contains(&value) -> Bool                 // requires T: Eq
m.is_some_and(f: fn(&T) -> Bool) -> Bool
m.is_none_or(f: fn(&T) -> Bool) -> Bool
```

### Paketten çıkarma {#unwrapping}

```verum
m.unwrap()                 // panics if None
m.expect("must exist")     // panics with message
m.unwrap_or(default)
m.unwrap_or_else(|| compute())
m.unwrap_or_default()      // requires T: Default
```

Bir `Maybe<&T>` bir referans içeriyorsa, `expect` o referansı döndürür. Yaşam süresi depolanan değerden gelir; `expect` ileti parametresini `@noescape msg: &Text` olarak işaretler, bu nedenle yerel bir `Text` hata iletisi, çağıran döndürülen referansı kullanmadan önce kapsam dışına çıkabilir.

### Dönüştürme {#transforming}

| | |
|---|---|
| `m.map(\|x\| x + 1)` | Maybe<U> |
| `m.and_then(\|x\| if x > 0 { Some(x) } else { None })` | monadik bağlama (`flat_map` takma ad olarak sağlanır) |
| `m.or_else(\|\| compute_fallback())` |  |
| `m.map_or(default, \|x\| x + 1)` |  |
| `m.map_or_else(\|\| default(), \|x\| x + 1)` |  |
| `m.filter(\|x\| *x > 0)` |  |
| `m.flatten()` | `Maybe<Maybe<T>> → Maybe<T>`. Eksik katmanlardan herhangi biri `None` üretir. |

### Birleştirme {#combining}

```verum
m.and(other)     // Maybe<U>: Some(_).and(x) = x; None.and(_) = None
m.or(other)      // Maybe<T>: Some(x).or(_) = Some(x); None.or(y) = y
m.xor(other)     // exclusive: Some/None or None/Some
m.zip(other)     // Maybe<(T, U)>
m.zip_with(other, |a, b| a + b)
```

### Result birlikte çalışabilirliği {#result-interop}

```verum
m.ok_or(error)           // Maybe<T> -> Result<T, E>
m.ok_or_else(|| make_error())
```

### Değiştirme {#mutating}

```verum
m.take()                       // -> Maybe<T>, leaves *self = None
m.replace(value)               // -> Maybe<T>, sets *self = Some(value)
m.insert(value)                // -> &mut T
m.get_or_insert(value)         // -> &mut T
m.get_or_insert_with(|| compute())
m.get_or_insert_default()      // T: Default
m.take_if(|x| should_take(x))
```

Depolanan bir referans, `take()` boyunca özgün hedefini (referent) korur. Yuvaya afin bir kaynak geri koyarsanız, `Maybe` değerini düşürmek o kaynağın yıkıcısını bir kez çalıştırır.

### Yineleme {#iteration}

```verum
for x in m.iter() { ... }       // 0 or 1 element
for x in m.iter_mut() { ... }
```

### Modül düzeyinde yardımcılar {#module-level-helpers}

`collect_maybe`, `ConsumingIterator<Item = Maybe<T>>` türünde bir imleci tüketir. İlk eksik öğede `None` döndürür. Boş bir imleç, boş bir listeyle `Some` üretir. `flatten_maybe_iter`, aynı türdeki imleci tükenene kadar tüketir, eksik öğeleri atlar ve mevcut değerlerin sırasını korur. Herhangi bir yardımcıya liste aktarmak için `items.into_iter()` geçirin.

`flatten_maybe(&items)`, bir `List<Maybe<T>>` listesini ödünç alır ve mevcut her öğeyi çıktı listesine klonlar. `T: Clone` gerektirir.

### `?` işleci {#operator}

Yerel bir `try` bloğu dışında `?`, en yakın `Maybe` döndüren işlevden veya kapanıştan (closure) `None` yayar:

```verum
fn first_word(text: &Text) -> Maybe<Text> {
    let space = text.find(" ")?;       // returns None early
    Maybe.Some(text.slice(0, space))
}
```

### Tuzak — kazara yutma {#pitfall-accidental-swallowing}

`m.unwrap_or(default)`, değerin mevcut olmadığı bilgisini atar. Yokluğun bir hataya işaret edebileceği durumlarda, panik anının tanı değeri taşıması için (kesin bir iletiyle) `expect` kullanmayı tercih edin.

---

## `Result<T, E>` — hata verebilen değer {#result-fallible-value}

```verum
type Result<T, E> is Ok(T) | Err(E);
```

Kurallı hata türüdür. Kural gereği `E`, adanmış bir hata toplam türüdür (`type ParseError is …`) veya hızlı kodlarda `Text` kullanılır.

### Oluşturma {#constructing-1}

```verum
let r: Result<Int, Text> = Result.Ok(42);
let r: Result<Int, Text> = Result.Err("bad");
```

### İnceleme {#inspecting-1}

```verum
type FetchError is NotFound | Timeout;

fn inspect(r: &Result<Int, FetchError>) {
    let _ok: Bool = r.is_ok();
    let _err: Bool = r.is_err();
    let _pos: Bool = r.is_ok_and(|v| *v > 0);
    let _timed_out: Bool = r.is_err_and(|e| *e is FetchError.Timeout);
}
```

### Dönüşüm {#conversion}

```verum
r.ok()       // Result<T,E> -> Maybe<T>
r.err()      // Result<T,E> -> Maybe<E>
```

### Paketten çıkarma {#unwrapping-1}

| | |
|---|---|
| `r.unwrap()` | E: Debug; Err üzerinde panikler |
| `r.unwrap_err()` | T: Debug; Ok üzerinde panikler |
| `r.expect("must succeed")` | `@noescape msg: &Text`; döndürülen ödünç almaları `msg` ile bağlamaz |
| `r.expect_err("must fail")` | `@noescape msg: &Text`; döndürülen ödünç almaları `msg` ile bağlamaz |
| `r.unwrap_or(default)` |  |
| `r.unwrap_or_else(\|e\| recover(e))` |  |
| `r.unwrap_or_default()` | T: Default |

### Dönüştürme {#transforming-1}

```verum
r.map(|t| t + 1)                       // Result<U,E>
r.map_err(|e| ApiError.wrap(e))       // Result<T,F>
r.map_or(default, |t| t + 1)
r.map_or_else(|e| handle_err(e), |t| t + 1)
r.and_then(|t| further(t))             // flatmap on Ok (alias: r.flat_map(...))
r.or_else(|e| recover(e))              // flatmap on Err
r.and(other)                           // (Ok(_), x) -> x; (Err(e), _) -> Err(e)
r.or(other)
r.flatten()                            // Result<Result<T,E>,E> -> Result<T,E>
```

`flatten()` çağrısı yapabilmek için iç içe `Result`’ın her iki katmanı da aynı hata türünü kullanmalıdır. Herhangi bir katmandan gelen hata değişmeden geçer.

### Ödünç alma ve inceleme {#borrowing-inspection}

```verum
r.as_ref()         // Result<T,E> -> Result<&T, &E>
r.as_mut()         // -> Result<&mut T, &mut E>
r.inspect(|t| log(t))      // pass-through with side effect on Ok
r.inspect_err(|e| log(e))  // pass-through with side effect on Err
```

### Yineleme {#iteration-1}

```verum
for v in r.iter() { ... }       // 0 elements on Err, 1 on Ok
for v in r.iter_mut() { ... }
```

### `Error` (hafif genel hata türü) {#error-lightweight-catch-all}

```verum
type Error is { message: Text };
let e = Error.new("something broke");
```

`Debug + Display + Describable + Eq + Clone` protokollerini uygular. Türlenmiş bir hata hiyerarşisi tanımlamadan önce kullanışlıdır. Başarısızlık kipleri kararlı hâle geldiğinde adanmış bir hata toplam türüyle (`type MyError is | NotFound | Timeout(Duration)`) değiştirin.

### `?` işleci {#operator-1}

`Result<_, E>` döndüren bir işlev veya kapanış içinde `?`, bir `Ok` değerini paketten çıkarır veya yerel bir `try` dışında hatayı erken döndürür. `F` hata türüne sahip bir işlenen, dönüşüm gerektiğinde `E: From<F>` gerektirir; döndürülen hata `E.from(error)` olur. Kayıt alanı ve diğer ifade türü ipuçları, kapsayan çağrılabilirin dönüş türünü değiştirmez.

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

### Tuzak — kütüphanelerde `unwrap` {#pitfall-unwrap-in-libraries}

`unwrap`, testlerde ve prototiplerde uygundur. Kütüphane kodunda `?` kullanmayı tercih edin ve kararı çağırana bırakın. Paniğin tek makul yanıt olduğunu açıkça ifade edebildiğinizde `expect("invariant: …")` kabul edilebilir.

---

## `Ordering` {#ordering}

```verum
type Ordering is Less | Equal | Greater;
```

`cmp` işleminin sonucu. Tam sıralama ilkel öğeleri.

```verum
o.is_less() / o.is_equal() / o.is_greater()
o.is_le() / o.is_ge()
o.reverse()                 // Less <-> Greater
o.then(other)               // lexicographic chain
o.then_with(|| compute())   // lazy chain
o.to_int()                  // -1 / 0 / 1
Ordering.from_int(n)        // parse from -1/0/1
```

Sözlüksel (lexicographic) karşılaştırma deyimi:

```verum
fn cmp(a: &Person, b: &Person) -> Ordering {
    a.last.cmp(&b.last)
        .then_with(|| a.first.cmp(&b.first))
        .then_with(|| a.age.cmp(&b.age))
}
```

---

## `ControlFlow<B, C>` ve `Try` {#controlflow-and-try}

```verum
type ControlFlow<B, C> is Continue(C) | Break(B);
```

`?` arkasındaki protokoldür. Doğrudan yazmanız nadiren gerekir, ancak özel erken dönüş türlerine güç verir:

```verum
type Try is protocol {
    type Output;
    type Residual;
    fn from_output(output: Output) -> Self;
    fn branch(self) -> ControlFlow<Residual, Output>;
};

type FromResidual<R> is protocol {
    fn from_residual(residual: R) -> Self;
};
```

`Try.branch` başarılı bir çıktıyı bir başarısızlık kalıntısından (residual) ayırır. Erken dönüş için en yakın kapsayan işlevin veya kapanışın dönüş türü eşleşen `FromResidual` dönüşümünü sağlamalıdır. Yalnızca bir işlenen için `Try` uygulamak bu dönüşümü sağlamaz.

Standart kütüphane bu başarısızlık dönüşümlerini [`maybe.vr`](https://github.com/verum-lang/verum/blob/main/core/base/maybe.vr) ve [`result.vr`](https://github.com/verum-lang/verum/blob/main/core/base/result.vr) dosyalarında bildirir:

| İşlenen | Çağrılabilir dönüş türü | Yayılan başarısızlık | Gerekli kısıt |
|---|---|---|---|
| `Maybe<_>` | `Maybe<_>` | `Maybe.None` | — |
| `Result<_, E>` | `Result<_, E>` | `Result.Err(error)` | — |
| `Result<_, F>` | `Result<_, E>` | `Result.Err(E.from(error))` | `E: From<F>` |
| `Maybe<_>` | `Result<_, E>` | `Result.Err(E.default())` | `E: Default` |
| `Result<_, E>` | `Maybe<_>` | `Maybe.None`; hata atılır | — |

Aynı çağrılabilir içindeki bir `try`, yerel bir kurtarma sınırı sağlar. İç içe kapanışlar kendi dönüş türlerini ve işleyicilerini korur; kapsayan çağrılabilirin kurtarma kapsamını miras almazlar. Bkz. [iç içe çağrılabilirler ve kurtarma](/tr/docs/language/error-handling#nested-callables-and-recovery).

`Never` (takma ad `!`) dip türdür; herhangi bir türe zorlanabilir (coerce). `panic`, `exit`, sonsuz döngüler vb. tarafından döndürülür.

---

## İşleç protokolleri {#operator-protocols}

Bunları uygulamak, türünüzün karşılık gelen sözdizimiyle çalışmasını sağlar. `protocols.vr` dosyasından:

| Protokol | Sözdizimi | Yöntemler |
|---|---|---|
| `PartialEq` | `==`, `!=` | `eq(&self, other: &Self) -> Bool` |
| `Eq` | (işaretçi) | `PartialEq` protokolünü genişletir |
| `PartialOrd` | `<`, `<=`, `>`, `>=` | `partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `Ord` | (sıralanabilir) | `cmp(&self, other: &Self) -> Ordering`; `min`, `max`, `clamp` |
| `Hash` | özetleme (hashing) | `hash<H: Hasher>(&self, h: &mut H)` |
| `Clone` | `.clone()` | `clone(@noescape &self) -> Self` |
| `Copy` | örtük kopya | `Clone` protokolünü genişletir; yalnızca işaretçi |
| `Default` | `T.default()` | `default() -> Self` |
| `Debug` | `{:?}` | `fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>` |
| `Display` | `{}` | `fmt(&self, f: &mut Formatter) -> Result<(), FormatError>` |
| `Drop` | kapsam çıkışı | `drop(&mut self)` |
| `Add<Rhs>` | `a + b` | `add(self, rhs: Rhs) -> Self.Output` |
| `Sub`, `Mul`, `Div`, `Rem`, `Neg` | aritmetik | benzer şekilde |
| `BitAnd`, `BitOr`, `BitXor`, `Not`, `Shl`, `Shr` | bit düzeyinde | benzer şekilde |
| `AddAssign`, `SubAssign`, `MulAssign`, `DivAssign`, `RemAssign`, `BitAndAssign`, `BitOrAssign`, `BitXorAssign`, `ShlAssign`, `ShrAssign` | `a += b`, `a -= b`, … | yerinde bileşik atama |
| `Length` | `len(x)`, `is_empty(x)` | kapsayıcı uzunluk protokolü + UFCS yardımcıları |
| `Index<Idx>` | `xs[i]` | `index(&self, i: Idx) -> &Self.Output` |
| `IndexMut<Idx>` | `xs[i] = …` | `index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `Deref` | otomatik dereferans | `deref(&self) -> &Self.Target` |
| `DerefMut` | değiştirilebilir otomatik dereferans | `deref_mut(&mut self) -> &mut Self.Target` |
| `From<T>` | `T.from(x)` | `from(x: T) -> Self` |
| `Into<T>` | `x.into()` | `into(self) -> T` |
| `TryFrom<T>` / `TryInto<T>` | hata verebilen varyantlar | `Error` ilişkili türü ile |
| `AsRef<T>` | `&Self -> &T` | `as_ref(&self) -> &T` |
| `AsMut<T>` | `&mut Self -> &mut T` | `as_mut(&mut self) -> &mut T` |
| `Borrow<B>` / `BorrowMut<B>` | özet anahtarı ödünç alma | `borrow(&self) -> &B` |

`target = source.clone()` gibi bir atama, önceki değerin atılıp atılamayacağını denetler. Bu değerin sahipliğini korumak için `core.base.memory.replace(&mut target, replacement)` çağırın ve sonucu kullanın; doğrudan `@intrinsic("replace", slot, replacement)` çağrıları da aynı denetlenen yuva yazma kökeni, münhasır değiştirilebilir yuva, yerine koyma türlemesi, çağrı ödünç vermesi, afin tüketim ve eski yük kökeni denetimlerini uygular. Mevcut bir `Text` arabelleği için `target.clone_from(&source)`, kapasite yeterli olduğunda tahsisini yeniden kullanır.

Bir `TypeId` değerini klonlamak 64 bitlik tanımlayıcının tamamını korur. Ayrıca `List<TypeId>` türünün `Clone` öğe kısıtını da karşılar.
2, 3 ve 4 öğeli demetler — `(A, B)`, `(A, B, C)` ve `(A, B, C, D)` — tüm bileşen türleri bunları uyguladığında `PartialEq`, `Eq` ve `Clone` protokollerini uygular.

### Sayısal protokoller {#numeric-protocols}

| Protokol | Üst protokoller | Anlamı |
|---|---|---|
| `Zero` | — | Toplama etkisiz elemanı: `zero()` ve `is_zero()` |
| `One` | — | Çarpma etkisiz elemanı: `one()` ve `is_one()` |
| `Numeric` | `Copy + Sized` | İlkel tamsayı ve kayan noktalı aritmetik |
| `SignedNumeric` | `Numeric` | İşaretli aritmetik |
| `Integer` | `Numeric` | 128 bitlik tamsayılar dahil tamsayı aritmetiği |
| `SignedInteger` | `Integer` | İşaretli tamsayı aritmetiği |
| `Atomic` | `Copy + Sized` | Atomik işlemler tarafından kabul edilen gösterimler |

`Integer`, `Atomic` protokolünü ima etmez. Genel atomik aritmetik ve bit düzeyinde işlemler her iki kısıtı da gerektirir: `T: Atomic + Integer`. Hedef desteği ayrı kalır: seçilen yürütme hedefi için `target_has_atomic<T>()` kullanın.

### Yetenek protokolleri {#capability-protocols}

| Protokol | Anlamı |
|---|---|
| `Sized` | Açık sabit yerleşimli yetenek |
| `Send` | İş parçacıkları arasında taşınması güvenli |
| `Sync` | İş parçacıkları arasında `&Self` paylaşımı güvenli |
| `Unpin` | Yapısal olarak sabitlenmemiş |
| `Any` | `type_id(&self) -> TypeId` üzerinden çalışma zamanı tür kimliği |

`Send` ve `Sync` otomatik olarak türetilir; genel kısıtlarda `!Send` / `!Sync` ile kapsam dışı bırakılabilir (`fn f<T: Send + !Sync>(x: T)`).

`Sized` uygulamaları ilkel türlerin yanında bildirilir. Bir kayıt türü, yalnızca alanlarının boyutları bilindiği için bu protokolü kendiliğinden kazanmaz.

### Hata protokolleri {#error-protocols}

```verum
type Describable is protocol { fn description(&self) -> Text; }
type ErrorSource is protocol extends Describable {
    fn source(&self) -> Maybe<&dyn ErrorSource>;
}
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
type FromStr  is protocol {
    type ParseError;
    fn from_str(s: &Text) -> Result<Self, Self.ParseError>;
}
type ToString is protocol { fn to_string(&self) -> Text; }
```

### Standart kütüphanenin sağladığı uygulamalar {#implementations-the-stdlib-provides}

| Protokol | Türler |
|---|---|
| `Numeric` | her ilkel tamsayı + her `Float*` |
| `Integer` | her ilkel tamsayı |
| `SignedInteger` | `Int8..Int128`, `Int`, `ISize` |
| `Atomic` | 8, 16, 32 ve 64 bitlik ilkel tamsayılar, bunların takma adları ve `Bool`; 128 bitlik tamsayılar hariç |
| `Hasher` | `DefaultHasher` (FxHash tabanlı, `wrapping_mul` çekirdeği) |

Özel bir `Hasher`, durumunu güncellemek için `write_byte` yöntemini ve özeti okumak için `finish` yöntemini uygular. Varsayılan `write`, bir bayt dilimini sırayla işler. Varsayılan `write_int`, sekiz baytın tamamını küçük endian (little-endian) sırada besler. Toplu bir uygulama, ardışık `write_byte` çağrılarının sonucunu koruyarak `write` yöntemini özelleştirebilir.

### Display + Debug + Eq üçlüsü — hata türü sözleşmesi {#the-display-debug-eq-triple-error-type-contract}

Adı `Error` ile biten her genel standart kütüphane türü (ve değerleri modül sınırlarını aşan her durum makinesi / durum / sonuç türü) `Display`, `Debug` ve `Eq` protokollerinin **her üçünü de** uygular. Sözleşme; `async`, `base`, `collections`, `compress`, `database/{common,sqlite,mysql,postgres}`, `encoding`, `intrinsics`, `io`, `mem`, `mesh/{k8s,xds}`, `meta`, `net/{dns,h3,http,http2,http3,proxy,quic,tls,tls13,url,websocket}`, `runtime`, `security`, `sys/{common,linux,darwin,windows,signal}`, `text` ve `time` modüllerini kapsayan ~280 standart kütüphane hata türünde zorunlu tutulur.

Neden her üçü de gerekir:

  * **`Display`** — `print(...)`, `panic(...)`, hata işleyici, günlük satırları ve ağ protokolü hata gövdeleri üzerinden yönlendirilen kullanıcıya dönük ileti. Küçük harfli / cümle düzeninde ileti; iç sembol adları içermez. Örneğin `"connection refused: 127.0.0.1:5432"`.

  * **`Debug`** — `core.base.log.{trace,debug,info,warn,error}`, `f"{:?}"`, anlık görüntü serileştiricileri ve gdb uyumlu dökümler üzerinden yönlendirilen yapılandırılmış günlük yükü. Kaynak kurucu değişmezine geri dönen sembol biçimli gösterim. Örneğin `"DbError.ConnectionRefused { host: \"127.0.0.1\", port: 5432 }"`.

  * **`Eq`** — örüntü testi disiplini: testlerde `assert_eq(err, ExpectedKind)`, yeniden deneme mantığında `if err == NetworkError.Timeout { … }`, tekilleştirme iş akışlarında `Set<MyError>`.

Hata türü şekline göre tarif (dört kurallı örüntü):

```verum
// Pattern 1 — All-unit variants.  Tag-int helper avoids the
// path-type confusion that bites pair-form match on single-variant
// types.
fn my_err_tag(e: &MyError) -> Int {
    match e {
        Foo => 0,
        Bar => 1,
        Baz => 2,
    }
}
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        my_err_tag(self) == my_err_tag(other)
    }
}

// Pattern 2 — Mixed unit + payload variants.  Direct match-pair
// with field renaming on payload arms; cross-variant fall-through.
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        match (self, other) {
            (MyError.Timeout, MyError.Timeout) => true,
            (MyError.Other(a), MyError.Other(b)) => a == b,
            _ => false,
        }
    }
}

// Pattern 3 — Single-variant unit type.  Trivial Eq; deliberately
// avoids `(SoleVariant, SoleVariant) => true` form that the type
// checker reads as a path-type lookup for the bare variant name.
implement Eq for MyError {
    fn eq(&self, _other: &MyError) -> Bool { true }
}

// Pattern 4 — Record-form error with multiple fields.  Compare
// every field; structural equality.
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        self.code == other.code
            && self.message == other.message
            && self.span    == other.span
    }
}
```

Ne zaman `Eq` **eklenmemelidir**:

  * Hata bir protokol nesnesi (`Heap<dyn Error>`, `List<Heap<dyn Error>>`) sarmalıyorsa. `Error` protokolü bilinçli olarak `Eq` genişletmez — iki protokol nesnesini `.message()` metni üzerinden karşılaştırmak, yapısal eşitlik kılığına girmiş bir kâhin sızıntısı olur. `Eq` uygulamasını satır içi bir gerekçe yorumuyla erteleyin.

  * Hata, `Span` türünde (veya `Eq` uygulaması kararsız / konuma bağımlı olan başka bir türde) bir yük taşıyorsa ve yapısal aralık (span) karşılaştırması yeniden ayrıştırmalar arasında yanlış negatifler üretecekse. Yalnızca anlamlı alanları karşılaştırın ve bu çıkarmayı belgeleyin.

---

## `Iterator` ve bağdaştırıcılar {#iterator-and-adapters}

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
    fn size_hint(&self) -> (Int, Maybe<Int>);
    // ... 60+ default methods
}
```

### Tüketici yöntemler (sonlandırıcı) {#consuming-methods-terminal}

Varsayılan `collect<C>()` imleci tüketir ve seçilen `C.from_iter` uygulamasını çağırır. Bir çift uçlu kuyruk (deque), imlecin öğelerini ürettiği sırayı korur. Örneğin, 12, 40 ve 21 değerlerini `Deque<Int>` içine toplamak bu değerleri aynı sırada verir. Özgün hedefleri canlı kaldığı sürece bir referans koleksiyonu kendi imlecinden daha uzun yaşayabilir. Bir öğeyi saklayan bir fabrika, tüketilen imlecin bir alanına referans döndüremez. İmleci yok sayan bir fabrika kendi boş koleksiyonunu döndürebilir.

`last()` imlecini tüketir. Boş bir imleç `Maybe.None` döndürür. `[8, 13]` gibi bir liste için `list.iter().last()`, son öğe olan 13’e bir referans döndürür. Bu referans kullanımda olduğu sürece liste canlı kalmalıdır. Özel bir imleç de aynı şekilde çağırandan aldığı bir referansı döndürebilir. Tüketilen imlecin sahip olduğu depolamaya yönelik bir referans çağrının ötesinde yaşayamaz. Genel bir işlev bu işlemi bir modül sınırı boyunca iletebilir. Çağıran, son öğeyi sağlayan depolamayı canlı tutmalıdır.

```verum
fn last_item<I: Iterator>(cursor: I) -> Maybe<I.Item> { cursor.last() }
fn forward_last<I: Iterator>(cursor: I) -> Maybe<I.Item> { last_item(cursor) }
```

Varsayılan `fold(initial, step)`, boş bir imleç için `initial` döndürür. Her öğe için geçerli biriktirici ve öğe ile `step` işlevini çağırır, ardından döndürülen değeri bir sonraki çağrıya taşır. Dolayısıyla bir `fold`, ilk biriktiriciden, bir öğeden veya geri çağrının yakaladığı değerlerden bir referans döndürebilir. Bu referansı sağlayan depolama, sonuç kullanımda olduğu sürece canlı kalmalıdır.

Çağıran tarafından sağlanan bir referansı üreten `OneItem` türünde bir imleç için bu katlama işlemi son öğeyi seçer.

```verum
fn latest(acc: &Int, item: &Int) -> &Int { item }

fn from_item(initial: &Int, item: &Int) -> &Int {
    OneItem { item: item, emitted: false }.fold(initial, latest)
}
```

Varsayılan `reduce(step)`, `next()` yöntemini bir kez çağırır. İmleç boşsa sonuç `Maybe.None` olur. Aksi takdirde ilk öğeyi ve `step` işlevini imlecin `fold` yöntemine geçirir ve sonucun `Maybe.Some` sarmalanmış hâlini döndürür. Kendi `fold` yöntemini uygulayan bir imleç, kalan öğelerin nasıl birleştirileceğini denetler.

```verum
fn reduce_item(item: &Int) -> Maybe<&Int> {
    let cursor = OneItem { item: item, emitted: false };
    cursor.reduce(latest)
}
```

Varsayılan `try_fold(initial, step)`, boş bir imleç için `Result.Ok(initial)` döndürür. Başarılı bir adım bir sonraki biriktiriciyi sağlar. İlk `Result.Err` durumunda yöntem başka bir öğe istemeden hemen bu hatayı döndürür. Bir hata, hedefi döndürülen sonuçtan daha uzun yaşadığında bir öğeden gelen bir referansı taşıyabilir.

Varsayılan `partition(predicate)`, `Default.default()` ile iki biriktirici oluşturur. İlk biriktirici yüklemi sağlayan öğeleri alır. İkincisi kalan öğeleri alır. Kabul edilen her öğe `extend_one` ile eklenir.

Varsayılan `unzip()`, `Default.default()` ile iki biriktirici başlatır. Her çift için ilk değerle sol biriktirici üzerinde ve ikinci değerle sağ biriktirici üzerinde `extend_one` çağırır. Her iki biriktirici de öğelerini imleç sırasıyla alır.

Serbest `unzip(cursor)` işlevi iki liste döndürür. İmleci doğrudan yoklar ve her bileşeni giriş sırasıyla kendi listesine taşır. `cursor.unzip()` çağrısı o imleç için seçilen uygulamayı kullanır. `(Int, &Int)` gibi çiftler üzerinde çalışan sahipli bir liste imleci için ilk liste tamsayıları, ikincisi ise özgün referansları içerir. Bu referanslar kullanıldığı sürece hedefleri canlı kalmalıdır.

Varsayılan `try_collect()`, her `Result.Ok` öğesi için `extend_one` çağırır ve imleç tükendiğinde biriktiriciyi `Result.Ok` içinde döndürür. Toplama ilk hatada durur. Değeri `Result.Err` içinde döndürülür.

Varsayılan `sum()`, `Self.Item.zero()` ile başlar ve her öğeyi sırayla toplar. Varsayılan `product()`, `Self.Item.one()` ile başlar ve her öğeyi sırayla çarpar. Boş bir imleç karşılık gelen etkisiz elemanı döndürür. Her iki yöntem de `fold` yöntemini geçersiz kılan imleçler dahil olmak üzere doğrudan `next()` çağırır.

Varsayılan `sum_by(map)` ve `product_by(map)`, imleç sırasıyla her öğeye paylaşılan bir referansla `map` işlevini bir kez çağırır. Sonuç türünün toplama veya çarpma etkisiz elemanıyla başlarlar. 4, 3, 2, 1 üreten bir imleç için aşağıdaki eşleyici 14 toplamını ve 120 çarpımını verir. Boş bir tamsayı imleci sırasıyla 0 ve 1 verir.

```verum
fn next_value(item: &Int) -> Int { *item + 1 }
```

Bir eşleyici, hedefi sonuçtan daha uzun yaşadığında öğede zaten depolanan bir referansı iletebilir. Geçici bir öğenin kendi alanına yönelik bir referans çağrı dışına kaçamaz. Paylaşılan bir referans taşıyan özel bir biriktirici kaydı, `sum_by` sırasında yorumlayıcıda türlenmiş bir yok etme hatası yükseltebilir.

```verum
.count()                 // -> Int
.last()                  // -> Maybe<Item>
.nth(n)                  // -> Maybe<Item>
.advance_by(n)           // -> Result<(), Int>
.collect<C>()          // -> any C: FromIterator<Item>
.fold(init, |acc, x| ...)   // -> B
.reduce(|a, b| max(a,b))    // -> Maybe<Item>
.try_fold(init, |acc, x| ...)
.scan(state, |st, x| ...)
.all(|x| pred(x))        // -> Bool (short-circuits on false)
.any(|x| pred(x))        // -> Bool (short-circuits on true)
.find(|x| pred(x))       // -> Maybe<Item>
.find_map(|x| ...)       // -> Maybe<U>
.position(|x| pred(x))   // -> Maybe<Int>
.sum()                   // -> Item: Add + Zero
.product()               // -> Item: Mul + One
.min() / .max()          // -> Maybe<Item> (Item: Ord)
.min_by_key(|x| key(x)) / .max_by_key
.min_by(|a,b| cmp) / .max_by
```

`try_find` yöntemine geçirilen yüklem, giriş sırasıyla her öğeyi bir kez ödünç alır. Doğru (`true`) bir sonuç `Result.Ok(Maybe.Some(item))` döndürür. İmleç tükendiğinde sonuç `Result.Ok(Maybe.None)` olur. İlk hata aramayı durdurur. Bir hata, hedefi canlı kaldığı sürece öğede zaten depolanan bir referansı taşıyabilir. Çağıran hatayı hemen okusa bile, derleyici geçici öğenin satır içi bir alanını ödünç alan bir hatayı reddeder.

Tek sonuçlu uç değer yöntemleri, kazanan değere veya anahtara sahip ilk öğeyi döndürür. Boş bir imleç `Maybe.None` döndürür. Tek öğeli bir imleç, karşılaştırıcıyı veya anahtar işlevini çağırmadan öğesini döndürür. Sonraki her öğede `min_by` ve `max_by`, önce adayı, ikinci olarak geçerli kazananı geçirir. Anahtarlı yöntemler, karşılaştırma için bu iki öğenin her birinin anahtarını hesaplar.

Örneğin, sırasıyla 2, 1, 4, 1, 4 anahtarlarına sahip beş kayıt ele alalım. Olağan sıralama olarak bu anahtarlarla `min()` ikinci kaydı, `max()` ise üçüncü kaydı döndürür. Anahtarları büyükten küçüğe sıralayan bir karşılaştırıcı bu sonuçları tersine çevirir. Karşılaştırıcı bu beş kayıt üzerinde dört kez çalışır.

Bir imleç dış verilere bir referans içeren bir kayıt üretebilir. Hedef sonuçtan daha uzun yaşadığında bir uç değer yöntemi bu kaydı döndürebilir. Tür denetleyicisi, tüketilen imlecin kendi bir alanını ödünç alan bir öğenin döndürülmesini reddeder.

`List<Int>.iter()` türü `&Int` üretir; dolayısıyla bu imleç için bir anahtar işlevi `&&Int` alır. Tamsayıları karşılaştırmak için iki kez dereferanslayın. Aşağıdaki listede `low` 1 ve `high` 3 değerini alır.

```verum
let l: List<Int> = List.from([3, 1, 2]);
let low = match l.iter().min_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
let high = match l.iter().max_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
```

Aynı imleç için bir karşılaştırıcı iki `&&Int` argümanı alır. Örneğin `l.iter().min_by(|a, b| (*(*a)).cmp(*b))` alttaki tamsayıları karşılaştırır ve `l` içine bir referans döndürür. Liste bu referanstan daha uzun yaşamalıdır.

Çift uçlu bir yineleyicide `items.rev().fold(initial, combine)`, `items.rfold(initial, combine)` çağırır. Ters yönde `items.rev().rfold(initial, combine)`, `items.fold(initial, combine)` çağırır. Ters yineleyici başlangıç değerini ve geri çağrıyı seçilen yönteme geçirir. Varsayılan katlamalarla 1, 2, 3 rakamları üzerindeki bir yineleyici için, ters yineleyiciyi 0 başlangıç değeri ve `|acc, digit| acc * 10 + digit` geri çağrısıyla katlamak 321 üretir.

Varsayılan `is_sorted()`, `is_sorted_by(compare)` ve `is_sorted_by_key(key)` yöntemleri sırasız ilk çiftte durur. Boş bir yineleyici sıralıdır. Karşılaştırıcı önce daha önceki öğeyi alır. Anahtar işlevi her bitişik çiftin her iki öğesi üzerinde çalışır; bu nedenle `1, 3, 2` girdisi için `1, 3, 3, 2` değerlerini görür. Varsayılan `is_partitioned(predicate)` ise eşleşmeyen bir öğeyi izleyen ilk eşleşen öğede durur.

Varsayılan `min_max_by_key(f)` önbelleğe alınmış anahtarları `Ord.cmp` yöntemleri üzerinden karşılaştırır. Eşit anahtarlar giriş sırasındaki ilk öğeyi korur. Boş olmayan bir imleç için ilk öğede `f` işlevini iki kez, sonraki her öğede bir kez çağırır. Boş bir imleç `f` üzerinde hiç çağrı yapmaz. Önbelleğe alınmış bir anahtardaki herhangi bir referans imleç ilerlerken geçerli kalmalıdır. `score: &Int` ve `serial: Int` alanlarına sahip bir kayıt için `reading.score` içeren bir anahtar özgün referansı korur. Arama, öğe düşürüldükten sonra bu anahtarı tutabileceği için `&reading.serial` içeren bir anahtarı reddeder.

Varsayılan `min_max()` tek bir geçişte her iki uç değeri bulur. 7, 2, 6, 9, 1, 4 tamsayıları için `Maybe.Some((1, 9))` döndürür. Yalnızca 7 içeren bir imleç `Maybe.Some((7, 7))`, boş bir imleç ise `Maybe.None` döndürür.

```verum
.min_max()               // -> Maybe<(Item, Item)>
```

### Bağdaştırıcı yöntemler (tembel — yeni yineleyiciler döndürür) {#adapter-methods-lazy-return-new-iterators}

Bir döngü (`cycle`) oluşturmak imlecin `clone()` yöntemini çağırır ve kopyayla birlikte özgün imleci depolar. Bir imleç dış verilere yönelik bir referansı kopyalayabilir. Klonlama işlemi özgün imlecin satır içi bir alanının adresini alırsa derleyici oluşturmayı reddeder. Genel yeniden başlatma adımı, etkin imleci değiştirdiğinde sıkı tür denetiminde başarısız olur.

```verum
.map(|x| f(x))                // MappedIter
.filter(|x| pred(x))          // FilterIter
.filter_map(|x| ...)          // FilterMapIter
.flat_map(|x| produce_seq(x)) // FlatMapIter
.flatten()                    // FlattenIter — outer items implement IntoIterator
.take(n)                      // TakeIter
.skip(n)                      // SkipIter
.take_while(|x| pred(x))      // TakeWhileIter
.skip_while(|x| pred(x))      // SkipWhileIter
.chain(other_iter)            // ChainIter
.zip(other_iter)              // ZipIter
.enumerate()                  // EnumerateIter — yields (Int, Item)
.peekable()                   // PeekableIter — adds .peek()
.dedup()                      // DedupIter — removes consecutive equals
.interleave(other_iter)       // InterleaveIter
.step_by(stride)              // StepByIter
.inspect(|x| log(x))          // InspectIter — pass-through with side effect
.fuse()                       // FuseIter — None stays None
.cycle()                      // CycleIter
.cloned() / .copied()         // Iter<&T> -> Iter<T>
.chunks(n)                    // ChunksIter — non-overlapping groups of up to n
.windows(n)                   // WindowsIter — sliding window
.intersperse(separator)       // IntersperseIter
.intersperse_with(|| sep())   // IntersperseWithIter
.pairwise()                   // PairwiseIter — yields (Item, Item)
.zip_longest(other)           // ZipLongestIter
.map_while(|x| ...)           // MapWhileIter — stops on None
.by_ref()                     // ByRef — iterate without consuming
```

`take_while`, yüklemini sağlamayan ilk öğeyi düşürür ve orada sonlanır. Kaynağı `Maybe.None` döndürürse de sonlanır. `skip_while`, yüklemini sağlamayan ilk öğeyi ve ardından gelen her öğeyi üretir. Atlama sırasındaki geçici bir sonlanma yüklemi etkin bırakır.

`successors(first, f)`, `first` ile başlayarak öğeleri üretir. Her adımda geçerli öğeye paylaşılan bir referansla `f` işlevini bir kez çağırır, ardılı kaydeder ve geçerli öğeyi değer olarak üretir. Boş bir tohum hiç öğe üretmez. Tükenmiş bir imlecin sonraki yoklamaları geri çağrıyı çağırmaz. Kısmen tüketilmiş bir imleci düşürmek bekleyen öğesini düşürür. Bir ardıl, hedefi canlı olduğu sürece öncülünde zaten depolanan bir referansı taşıyabilir.

`dedup()`, art arda gelen eşit değer serilerinin her birinin ilk öğesini üretir. Karşılaştırma için bir klon saklar ve atlanan her öğeyi düşürür. Bir öğe üretildikten sonra kalan her öğe saklanan öğeye eşit olabileceğinden alt boyut sınırı sıfır olur.

`pairwise()`, oluşturulurken kaynağını bir kez yoklar. Her çift saklanan önceki öğeyi ve kaynaktan gelen sonraki öğeyi içerir. İmleç bir sonraki çift için o sonraki öğenin bir klonunu saklar. Boş ve tek öğeli kaynaklar hiç çift üretmez.

`map_while(f)`, kaynaktan veya geri çağrıdan gelen ilk boş sonuçta sonlanır. Sonraki yoklamalar boş kalır ve bir daha ne kaynağı ne de geri çağrıyı çağırır.

`chain`, ileri doğru ilerlerken ilk imlecinin sonuna ulaştığında o imleci düşürür ve ikinciyle devam eder. Arkadan ise önce ikinci imleci yoklar. `fuse`, her iki uçtan gelen ilk boş yoklamada iç imlecini düşürür. Sonraki yoklamalar boş kalır.

`peekable().peek()` bir sonraki öğeyi ödünç alır ve `peek_mut()` çağıranın onu değiştirmesine olanak tanır. Yinelenen göz atmalar aynı öğeyi yeniden kullanır. Bir sonraki `next()` çağrısı önbelleğe alınmış öğeyi geçerli değeriyle alır. Boş bir yoklama da önbelleğe alınır. `next()` bu boş sonucu teslim ettikten sonra sonraki bir yoklama alttaki imleci sürdürür. Bağdaştırıcıyı düşürmek önbelleğinde hâlâ duran öğeyi düşürür.

`chunks(n)`, ardışık öğeleri en fazla `n` öğeli listelere taşır. Son kısmi grubu bir kez üretir. Kaynak ilk kez `Maybe.None` döndürdükten sonra imleç tükenmiş kalır. Boyut pozitif olmalıdır.

Öğe türü `Clone` uygulayan bir imleçten `n` öğeli örtüşen gruplar okumak için `windows(n)` kullanın. Her tam pencere öğelerini yeni bir listeye klonlar. İlk pencereden sonra her yeni kaynak öğesi pencereyi bir konum ilerletir. Pencereden daha kısa bir kaynak `Maybe.None` üretir.

`zip_longest(other)` iki imleci bağımsız olarak yoklar. Bir taraf bittiğinde sonraki her çiftteki yeri `Maybe.None` olur. Fermuarlanmış imleç her iki taraf da bittiğinde sonlanır.

`step_by(n)` ilk öğeyi üretir ve üretimler arasında atladığı öğeleri düşürür. `inspect(f)` üretilen her öğeyi çağıranın okuduğu sırayla geri çağrıya bir kez ödünç verir. Geri çağrı döndükten sonra çağıran aynı öğeyi alır.

`cloned()`, her iki uçtan üretilen her referans için öğenin `Clone.clone` yöntemini bir kez çağırır. Boş bir yoklama klonlamayı atlar. `cycle()` başlangıç imlecinin bir klonunu saklar. Geçerli imleç bittiğinde o imleci düşürür ve taze bir klonu bir kez yoklar. Bu yoklama boşsa çağrı `Maybe.None` döndürür.

`enumerate().next_back()`, boş bir imleç dahil olmak üzere arkasını yoklamadan önce iç imlecin tam uzunluğunu okur. Geriye doğru okumalar, ileriye doğru okumalarla aynı sıfır tabanlı dizinleri korur.

`scan(state, f)`, iç imleç bir öğe ürettiğinde `f` işlevini çağırır. Geri çağrı depolanan durumu değiştirebilir ve `Maybe.None` döndürebilir. Sonraki bir yoklama güncellenen durumdan devam eder.

`filter(predicate)`, üretilecek bir öğe bulana kadar öğeleri sınar. Yüklem ziyaret ettiği her öğeye paylaşılan bir referans alır. Çift uçlu bir imleçte `next_back()` öğeleri ters sırada sınar.

İç imleç çift uçlu ve kesin boyutlu olduğunda `take(n).next_back()`, ilk `n` öğe içinde kalan son öğeyi üretir. Dönmeden önce bu önekin ötesindeki tüm öğeleri düşürür. `skip(n)` atlarken `Maybe.None` ile karşılaşırsa bu yoklama `n` sayısına dahil edilir. Sonraki bir çağrı kalan atlama sayısıyla devam eder.

`flat_map(f)`, `f` tarafından döndürülen her imleci sırayla okur. Geri çağrı ulaşılan her dış öğe için bir kez çalışır. Geçerli iç imleç ilk kez `Maybe.None` döndürdükten sonra bir sonraki dış öğeyi okur. Dış imleç kaynaştırılmış (fused) olduğunda oluşan imleç de kaynaştırılmış olur.

`flatten()` her dış öğe üzerinde `into_iter()` çağırır ve iç öğeleri sırayla üretir. Bir iç imleçten gelen ilk `Maybe.None` o imleci sonlandırır. Kaynaştırılmış bir dış imleç, iç imleçleri `Maybe.None` sonrasında devam edebilse bile düzleştirilmiş imleci kaynaştırılmış yapar.

`intersperse(separator)` tarafından döndürülen imleç, depolanan ayırıcısını her ardışık öğe çifti arasında bir kez klonlar. `intersperse_with(make_separator)` ise aynı konumlarda sağlanan fabrikayı çağırır. Boş ve tek öğeli girdiler hiç ayırıcı kullanmaz. Her iki bağdaştırıcı da bir ayırıcı üretmeden önce sonraki öğeyi okur ve bu öğeyi bir sonraki çağrı için saklar.

`interleave`, her ikisi de öğe ürettiği sürece dönüşümlü olarak önce ilk imleçten, ardından ikincisinden okur. Bir imleç tükendiğinde diğeri kalan öğeleri sağlar. Aynı öğe türüne sahip iki kaynaştırılmış imleç kaynaştırılmış bir imleç üretir. Örneğin `1, 2, 3` ile `7` değerlerini araya serpiştirmek `1, 7, 2, 3` üretir.

### Deyimsel zincirler {#idiomatic-chains}

```verum
// sum of squares of odd numbers in 0..100
let s: Int = (0..100).filter(|x| x % 2 == 1).map(|x| x * x).sum();

// first prime > 1000
let p = count_from(1001).find(|n| is_prime(n));

// dedupe a sorted list and join with commas
let csv: Text = sorted.iter().dedup().map(|x| x.to_string())
    .intersperse(",".to_string()).collect();

// produce a Map<Int, List<Text>> grouped by length
let by_len: Map<Int, List<Text>> = words.iter()
    .fold(Map.new(), |mut m, w| {
        m.entry(w.len()).or_insert_with(List.new).push(w.clone());
        m
    });
```

### Dönüştürücüler (`Transducer`, `StatefulTransducer`, `Reducer`, `ReduceResult`) {#transducers-transducer-statefultransducer-reducer-reduceresult}

Dönüştürücüler, dizi dönüşümlerini alttaki kaynaktan veya biriktiriciden bağımsız olarak birleştirir ve rank-2 çok biçimli adım işlevleriyle (`fn<R>(...)`) tek geçişte yürütür. Dört türün tamamı — artı `Continue` ve `Reduced` kurucuları — `core.base` içinden yeniden dışa aktarılır.

```verum
public type Reducer<A, R> is fn(R, A) -> ReduceResult<R>;

public type ReduceResult<R> is Continue(R) | Reduced(R);
// Methods: unwrap(self) -> R, is_reduced(&self) -> Bool, map<S>(self, f: fn(R) -> S) -> ReduceResult<S>

public type Transducer<A, B> is { /* rank-2 polymorphic step transformation */ };
public type StatefulTransducer<A, B, S> is { /* initial state + stateful rank-2 transform */ };
```

#### Durumsuz ve durumlu dönüştürücü fabrikaları (`Transducer` modülü) {#stateless-and-stateful-transducer-factories-transducer-module}

| Fabrika | Sonuç türü | Davranış |
|---|---|---|
| `Transducer.new(transform)` | `Transducer<A, B>` | Özel bir rank-2 adım dönüşümünü sarmalar. |
| `Transducer.identity()` | `Transducer<A, A>` | Tüm öğeleri değiştirmeden geçirir. |
| `Transducer.map(f)` | `Transducer<A, B>` | Her öğeye `f: fn(A) -> B` uygular. |
| `Transducer.filter(pred)` | `Transducer<A, A>` | `pred(&item)` değerinin `true` olduğu öğeleri tutar. |
| `Transducer.filter_map(f)` | `Transducer<A, B>` | `f: fn(A) -> Maybe<B>` ile eşler ve `Maybe.None` değerlerini atar. |
| `Transducer.take_while(pred)` | `Transducer<A, A>` | `pred(&item)` sağlandığı sürece öğeleri geçirir, ardından `ReduceResult.Reduced` bildirir. |
| `Transducer.inspect(f)` | `Transducer<A, A>` | Akışı değiştirmeden `f(&item)` çağırır. |
| `Transducer.compose2(first, second)` | `Transducer<A, C>` | Önce `first: Transducer<A, B>`, ardından `second: Transducer<B, C>` uygular. |
| `Transducer.compose(transducers)` | `Transducer<A, A>` | Bir `List<Transducer<A, A>>` listesini soldan sağa katlar. |
| `Transducer.take(n)` | `StatefulTransducer<A, A, Int>` | En fazla `n` öğe üretir ve erken durur. |
| `Transducer.drop(n)` | `StatefulTransducer<A, A, Int>` | İlk `n` öğeyi atlar. |
| `Transducer.drop_while(pred)` | `StatefulTransducer<A, A, Bool>` | `pred` koşulunu sağlayan baştaki öğeleri atlar. |
| `Transducer.dedupe()` | `StatefulTransducer<A, A, Maybe<A>>` | Ardışık yinelenenleri düşürür (`A: Eq + Clone`). |
| `Transducer.enumerate()` | `StatefulTransducer<A, (Int, A), Int>` | Her öğeyi sıfır tabanlı diziniyle eşler. |

Özel durumlu dönüştürücüler `StatefulTransducer.new(initial, transform)` ile oluşturulabilir ve `into_parts()` ile açılabilir. Dönüştürücüleri `Iterator` üzerinden sürün:

- `iter.transduce(xform: Transducer<Self.Item, B>) -> TransducedIter<Self, B>`
- `iter.transduce_stateful(xform: StatefulTransducer<Self.Item, B, S>) -> StatefulTransducedIter<Self, B, S>`
- `iter.reduce_with(init: R, reducer: fn(R, Self.Item) -> ReduceResult<R>) -> R` (`ReduceResult.Reduced` üzerinde kısa devre yapar; modüller arası `Iterator` alıcılarının şu anda `reduce_with` çağrısından önce ara bir bağdaştırıcı gerektirdiğine dikkat edin)

```verum
mount core.base.iterator.{Transducer, ReduceResult};

fn main() {
    let pipeline = Transducer.compose2(
        Transducer.filter(|x: &Int| *x % 2 == 0),
        Transducer.map(|x: Int| x * 10),
    );
    let out: List<Int> = (1..7).transduce(pipeline).collect();
    assert_eq(out, [20, 40, 60]);

    let first_two: List<Int> = (10..20).transduce_stateful(Transducer.take(2)).collect();
    assert_eq(first_two, [10, 11]);
}
```

### Tuzak — tüketilmiş bir yineleyiciyi yeniden kullanma {#pitfall-re-using-a-consumed-iterator}

Yineleyiciler `Clone` uygulamadıkları sürece tek kullanımlıktır. Bir yineleyicinin yalnızca bir kısmını tüketmek ve daha sonra yinelemeye devam etmek istediğinizde `.by_ref()` kullanın.

### Yineleyici kurucuları ve ters çevirme bağdaştırıcısı {#iterator-constructors-and-reverse-adapter}

`core.base`, `core.base.iterator` modülünden bağımsız yineleyici
kurucularını ve türlerini yeniden dışa aktarır: `range`, `range_inclusive`,
`empty`, `once`, `once_with` (`OnceWith`), `repeat`, `repeat_n`,
`repeat_with` (`RepeatWith`), `count_from`, `from_fn`, `unfold`,
`successors` ve çift uçlu ters çevirme bağdaştırıcısı `Rev`.

---

## Hücreler (içsel değiştirilebilirlik) {#cells-interior-mutability}

### `Cell<T>` — kopya tabanlı, `!Sync` {#cell-copy-based-sync}

```verum
let c = Cell.new(0);
c.set(42);
c.get();             // requires T: Clone
c.replace(100);      // returns old value
c.take();            // returns value, leaves Default (T: Default)
c.update(|v| v + 1); // apply function in-place
```

### `RefCell<T>` — çalışma zamanı ödünç alma denetimli, `!Sync` {#refcell-runtime-borrow-checked-sync}

```verum
let rc = RefCell.new(List.new());
{
    let mut w = rc.borrow_mut();   // panics if any borrow active
    w.push(1);
}
{
    let r = rc.borrow();           // panics if mutable borrow active
    print(f"{r.len()}");
}

// Non-panicking variants:
match rc.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(2); }
    Result.Err(_)    => log("contended"),
}
```

### `OnceCell<T>` — tek yazımlık {#oncecell-write-once}

```verum
let cfg: OnceCell<Config> = OnceCell.new();
cfg.set(load_config()).unwrap();
let value = cfg.get_or_init(|| load_config());
```

### `LazyCell<T>` — tembel hesaplama {#lazycell-lazy-computation}

```verum
let computed: LazyCell<HeavyResult> = LazyCell.new(|| compute_once());
let result = computed.force();   // computes on first call, caches
```

### Protokol uygulamaları {#protocol-implementations}

| Tür | Eq | Ord | Hash | Clone | Default | Debug | Display |
|---|---|---|---|---|---|---|---|
| `Cell<T>` | `T: Clone+Eq` | `T: Clone+Ord` | — (içsel değiştirilebilirlik) | `T: Clone` | `T: Clone+Default` | `T: Clone+Debug` | `T: Clone+Display` |
| `RefCell<T>` | `T: Eq` | — | — (içsel değiştirilebilirlik) | `T: Clone` | `T: Default` | `T: Debug` | `T: Display` |
| `OnceCell<T>` | `T: Clone+Eq` | — | `T: Clone+Hash` | `T: Clone` | evet | `T: Clone+Debug` | `T: Clone+Display` |

`Cell` ve `RefCell` bilinçli olarak **`Hash` uygulamaz** — içsel değiştirilebilirlik, içerilen değerin (ve dolayısıyla özetin) bir `Map<Cell<T>, V>` içine eklemeler ve aramalar arasında değişmesine izin vererek eşlem değişmezini bozardı. `OnceCell<T>` tek yazımlıktır: `set()` bir kez başarılı olduğunda hem `Eq` hem de `Hash` sonsuza dek aynı değeri görür; dolayısıyla Hash–Eq değişmezi korunur ve `Map<OnceCell<T>, V>` sağlamdır.

`Cell` / `OnceCell` için `Display` şeffaf biçimde iç değerin `Display` uygulamasına devreder; sarmalayıcı kullanıcıya dönük işlemede görünmezdir. `RefCell` için `Display`, etkin bir değiştirilebilir ödünç alma olmadığında aynısını yapar, aksi durumda `<borrowed>` nöbetçi değerine geri döner (çünkü değiştirilebilir bir ödünç almayla eşzamanlı olarak `fmt` için paylaşılan bir ödünç alma vermek dinamik ödünç alma denetimini ihlal eder; biçimlendirici düzeneği içinde paniklemektense nöbetçi değerini yazdırmak tercih edilir).

İş parçacığı güvenli karşılıklar için [`core.sync`](/tr/docs/stdlib/sync) belgesine bakın (`AtomicInt`, `Mutex`, `RwLock`, `OnceLock`).

---

## Heap, Shared, Cow, Pin {#heap-shared-cow-pin}

| Tür | Anlambilim |
|---|---|
| `Heap<T>` | benzersiz yığın (heap) tahsisi; CBGR (yetki tabanlı nesil referansları) ile izlenir |
| `Shared<T>` | atomik referans sayımlı; `T: Send + Sync` ise `Send + Sync` |
| `Weak<T>` | bir `Shared<T>` değerine sahip olmayan referans (döngüleri kırar) |
| `Cow<T>` | yazma sırasında klonlama — `.to_mut()` çağrılana kadar ödünç alınmış `&T` |
| `Pin<T>` | bir değeri sarmalar ve ona paylaşılan erişim sağlar |
| `ManuallyDrop<T>` | otomatik düşürmeyi önlemek için `T` değerini sarmalar |
| `MaybeUninit<T>` | olası ilklendirilmemiş belleği sarmalar; güvenli ilklendirme |

### `Heap<T>` {#heap}

Bir `Heap<T>` tek bir tahsise sahip olur. Sahibini değer olarak geçirmek sahipliği aktarır. Yükü ödünç almak için `as_ref()` ve `as_mut()`, sahibin depoladığı nesil ve dönem değerlerini tahsis başlığıyla karşılaştırır. Bir uyuşmazlık panik yükseltir.

**Oluşturma**

```verum
Heap.new(value: T) -> Heap<T>                          // panics on OOM
Heap.new_default() -> Heap<T>                          // T: Default
Heap.new_zeroed() -> Heap<T>                           // bit-pattern 0
Heap.try_new(value: T) -> Result<Heap<T>, AllocError>  // non-panicking
```

`Heap.new_default()` ve `Heap<T>` için `Default` uygulaması, `T.default()` tarafından döndürülen değeri tahsis eder. Bir kayıt türü, `Default` uygulaması aracılığıyla kendi başlangıç alan değerlerini sağlayabilir.

**Dereferans (CBGR denetimli)**

```verum
h.as_ref() -> &T
h.as_mut() -> &mut T
*h            // implicit deref via Deref protocol — same CBGR check
```

**Yükü alma veya aktarma**

```verum
h.into_inner() -> T
h.into_raw() -> &unsafe mut T
Heap.from_raw(p: &unsafe mut T) -> Heap<T>
h.leak() -> &mut T
```

`into_inner()` değeri dışarı taşır ve tahsisi serbest bırakır.
`into_raw()` tahsisi canlı tutar ve sorumluluğunu çağırana aktarır. Sahipliği geri almak için `into_raw()` tarafından döndürülen işaretçiyle bir `unsafe` bloğu içinde `Heap.from_raw(p)` işlevini bir kez çağırın.
`leak()` sahibini tüketir ve değiştirilebilir bir referans döndürür. Sahip kapsam dışına çıktıktan sonra tahsis canlı kalır.

**CBGR içgözlemi**

Bir sahibi ve tahsis başlığını incelemek için aşağıdaki yöntemleri kullanın.

```verum
h.generation()         -> UInt32     // cached value from construction
h.epoch()              -> UInt16     // cached value from construction
h.is_valid()           -> Bool       // both gen + epoch agree with header
h.is_allocated()       -> Bool       // header.generation != 0
h.is_freed()           -> Bool       // header.generation != h.generation
h.header_generation()  -> UInt32     // re-read header atomically (Acquire)
h.current_epoch()      -> UInt16     // re-read epoch from header
h.header_epoch()       -> UInt32     // alias of current_epoch (UInt32 shape)
h.capabilities()       -> UInt16     // header capability bits
h.header_size()        -> Int        // CBGR header byte size (32)
```

`generation()` ve `epoch()` sahip üzerinde depolanan değerleri okur.
`header_generation()` ve `current_epoch()` karşılık gelen değerleri edinim (acquire) sıralamasıyla tahsis başlığından okur.

**Protokol uygulamaları**

| Protokol | Kısıt | Davranış |
|---|---|---|
| `Deref` / `DerefMut` | her zaman | `*h` ifadesi `as_ref` / `as_mut` çağırır (CBGR denetimli) |
| `Drop` | her zaman | Etkin bir tehlike alanı (hazard domain) olmadığında doğrudan yük düşürme ve `cbgr_dealloc` hızlı yolunu kullanır; aksi durumda `core.mem.hazard.retire_cbgr_with_drop` işlevine devrederek nesli hemen iptal eder ve herhangi bir `HazardGuard` / `ThinRefGuard<T>` bloğu sabitlediği sürece yük düşürme ile serbest bırakmayı erteler. |
| `Clone` | `T: Clone` | `Heap.new((**self).clone())` — bağımsız tahsis |
| `Debug` | `T: Debug` | `Heap(<inner>)` olarak sarmalar |
| `Display` | `T: Display` | şeffaf — `T.fmt` yöntemine devreder, sarmalayıcı görünmezdir |
| `Eq` | `T: Eq` | `**self == **other` |
| `Ord` | `T: Ord` | `(**self).cmp(&**other)` |
| `Hash` | `T: Hash` | `(**self).hash(hasher)` |
| `Default` | `T: Default` | `Heap.new_default()` |

### `Shared<T>` ve `Weak<T>` {#shared-and-weak}

```verum
// `new` is the only associated function here; the rest are METHODS.
Shared.new(value)       s.clone()          s.downgrade() -> Weak<T>
weak.upgrade() -> Maybe<Shared<T>>
s.strong_count() / s.weak_count()
```

Zayıf bir tutamacın değer kopyası ve açık bir `clone()` çağrısının her biri bir zayıf gözlemci ekler. Tutamacı bir kayıtta depolamak o kayda kendi gözlemcisini verir. Son güçlü sahip düşürüldükten sonra mevcut gözlemciler hâlâ kopyalanabilir ve `upgrade()` çağrıları `Maybe.None` döndürür.

`Weak<T>` kimlik tabanlı **`Eq`** ve **`Hash`** taşır — iki `Weak<T>`, ancak ve ancak aynı `Shared<T>` tahsisinden üretilmişlerse (eşleşen `pointer + generation + epoch`) eşit kabul edilir. Zayıf tutamaçlar için tek sağlam eşitlik budur: iç değerleri karşılaştırmak önce yükseltip sonra dereferanslamayı gerektirirdi, ancak başka bir iş parçacığı son `Shared` değerini düşürürse yükseltme karşılaştırmanın ortasında başarısız olabilir ve geçişliliği bozabilir. Kimlik eşitliği `Map<Weak<T>, V>` kullanımının çalışmasını sağlar (döngü kıran önbellekler, zayıf anahtarlı gözlemci kayıtları).
`Weak<T>` üzerindeki `Debug`, ham işaretçileri sızdırmadan ölüm sonrası dökümler için `Weak { gen: N, epoch: M, alive }` veya `… dropped }` biçiminde işler.

### `Cow<T>` {#cow}

```verum
let c: Cow<List<Int>> = Cow.Borrowed(&xs);
let owned: &mut List<Int> = c.to_mut();   // clones if Borrowed
```

### `Pin<T>` {#pin}

`Pin<T>` (`public type affine Pin<T> is { storage: Heap<T> }`), sarmalayıcının taşınmaları boyunca kararlı bir adresteki `Heap<T>` tahsisinde yükünün sahipliğini elinde tutar. `get_ref()` / `as_ref()` üzerinden paylaşılan erişim, her `T` için yükü yerinde tutar.

`pin.set(value)` yöntemi `T: Unpin` gerektirir. Yerine koyma değerini depolar ve önceki değeri döndürür. Çağıran o değerin sahipliğini alır ve `T` doğrusal olduğunda onu tüketmelidir. `pin.into_inner()` çağrısı yükü çıkarır (bu da `T: Unpin` gerektirir).

### Ham işaretçi ve bellek yardımcıları {#raw-pointer-and-memory-helpers}

```verum
ptr_read(p)        ptr_write(p, value)         // unsafe
drop_in_place(p)   forget(value)               // mem leaks
is_null(p)         null_ptr<T>()
ptr_offset(p, n)
swap(&mut a, &mut b)                           // exchange values in place
copy(dst, src, count)                          // overlap-safe copy
copy_nonoverlapping(dst, src, count)           // non-overlapping copy
memcmp(a, b, count)                            // raw byte comparison
slice_from_raw_parts(ptr, len)                 // unsafe &[T]
slice_from_raw_parts_mut(ptr, len)             // unsafe &mut [T]
try_alloc(layout)  try_alloc_zeroed(layout)    // fallible allocation
try_realloc(ptr, old_layout, new_size)
```

### Protokol uygulamaları — Display şeffaftır, Debug sarmalanır {#protocol-implementations-display-is-transparent-debug-is-wrapped}

`core.base.memory` içindeki akıllı işaretçi türleri, **Display** ve **Debug** arasında bilinçli bir asimetri izler:

| Tür | `Display<T>` | `Debug<T>` |
|---|---|---|
| `Heap<T: Display>` | `(**self).fmt(f)` — görünmez sarmalayıcı | `Heap(<inner>)` |
| `Shared<T: Display>` | `(**self).fmt(f)` — görünmez sarmalayıcı | `Shared(<inner>)` |
| `Cow<T: Clone + Display>` | `self.as_ref().fmt(f)` — görünmez | `Borrowed(<inner>)` / `Owned(<inner>)` |

**Gerekçe**:

  * `Display` **kullanıcıya dönük işleme** içindir — `print(x)`, `f"…{x}…"`, ağ protokolü hata gövdeleri, günlük satırları. Kutu tarzı işaretçiler bu katmanda kavramsal olarak görünmezdir: `print(Heap.new(42))` çıktısı `Heap(42)` değil `42` üretmelidir.

  * `Debug` **yapılandırılmış günlük yükü** içindir — `core.base.log.{trace,debug,info,warn,error}`, `f"…{x:?}…"`, gdb tarzı dökümler, anlık görüntü serileştiricileri. Burada sarmalayıcının kendisi BİLGİDİR: `Heap("hello")` ile ham `"hello"` arasındaki farkı bilmek, olay analizi sırasında "yığın üzerinde sahiplenilmiş" olanı bir yığıt değerinden ayırt eder.

Bu ayrım yukarıdaki daha geniş [Display + Debug + Eq üçlü sözleşmesiyle](#the-display-debug-eq-triple-error-type-contract) uyumludur — her genel standart kütüphane işaretçi türü (iç türün kısıtlarıyla kapılı olarak) `Display + Debug + Eq + Hash + Clone + Default + Ord` sağlar.

Tam bellek ilkel öğeleri için [`mem`](/tr/docs/stdlib/mem) belgesine bakın.

---

## `panic` ve doğrulamalar {#panic-and-assertions}

### Panikleme {#panicking}

```verum
panic("invariant violated") -> !
panic_at("oops", "src/foo.vr", 12, 4) -> !
abort() -> !            // immediate; no unwinding
exit(code) -> !
```

### Doğrulamalar {#assertions}

Çekirdek doğrulamalar — her zaman etkindir, başarısızlıkta panikler:

```verum
assert(cond, "message")
assert_eq(left, right, "message")     // T: Eq + Debug
assert_ne(left, right, "message")
assert_some(maybe, "expected Some")
assert_none(maybe, "expected None")
assert_ok(result, "expected Ok")
assert_err(result, "expected Err")
```

Genişletilmiş doğrulamalar (referans kalitesinde test için eklenmiştir — bkz. **[Araçlar → Test Etme](/tr/docs/tooling/testing)**):

```verum
// Float comparison with tolerance — use this INSTEAD of assert_eq
// on any Float-typed value; direct IEEE-754 equality is almost never
// what you want after arithmetic.
assert_approx_eq(left: Float, right: Float, tolerance: Float = 1e-9, msg: Text)

// Inclusive-range check: fails if v < lo or v > hi.
assert_between<T: Ord>(v: T, lo: T, hi: T, msg: Text)

// Sorted-ascending check over &List<T>. O(n).
assert_is_sorted<T: Ord>(list: &List<T>, msg: Text)

// Membership check. O(n) linear scan.
assert_contains<T: Eq>(list: &List<T>, needle: &T, msg: Text)

// Expects the closure to panic. Succeeds iff it does; fails the
// assertion if the closure returns normally. Implemented via
// catch_unwind.
assert_panics<T>(f: fn() -> T, msg: Text)
```

Yalnızca hata ayıklama varyantları — sürüm derlemelerinde çıkarılır:

```verum
debug_assert(cond, "msg")
debug_assert_eq(a, b, "msg")
debug_assert_ne(a, b, "msg")
```

### İşaretçiler {#markers}

```verum
unreachable("dead branch") -> !
unreachable_unchecked("dead in release; UB hint") -> !
unimplemented("not implemented") -> !
todo("write me") -> !
```

### Panikleri yakalama {#catch-panics}

```verum
catch_unwind(|| risky()) -> Result<T, PanicInfo>
resume_unwind(panic_info) -> !
```

Geri çağrı iş beklediğinde (`await`) `catch_unwind_async` kullanın. Normal bir dönüş `Result.Ok(value)` verir. Bu geri çağrı içinden çözülen (unwind) bir panik, eşzamanlı işlemle aynı iletiyi ve kaynak konumunu üretir.

```verum
mount core.base.panic.{catch_unwind_async, PanicInfo};

async fn sample() -> Int { 37 }

async fn checked_sample() -> Result<Int, PanicInfo> {
    catch_unwind_async(async || -> Int { sample().await }).await
}
```

### Derleme zamanı yardımcıları {#compile-time-helpers}

| | |
|---|---|
| `@file()` |  |
| `@line()` |  |
| `@column()` |  |
| `@function()` |  |
| `@module()` |  |
| `@current_location()` |  |

Geri çözme (unwinding) etkinken geri çağrı paniklediğinde `catch_unwind`, `Result.Err(PanicInfo)` döndürür. `panic_at` tarafından yükseltilen bir panik için `info.location()` kaydedilen dosya, satır ve sütunu `Maybe.Some` içinde döndürür. `panic(message)` için `Maybe.None` döndürür. `resume_unwind` özgün iletiyi ve konumu korur.

Güvenli olmayan [`core.sys.init.set_panic_handler`](./sys.md#initialization) işlevi, bir panik başladığında bir kez çalışan bir geri çağrı yükler. İletiyi, dosyayı, satırı ve sütunu `&SysInitPanicInfo` üzerinden alır. Derleyici, hem çağrının hem de yakalanan değerlerin temizlenmesinin askıya alınmadan tamamlandığını kanıtlayabilmelidir. Varsayılan işleyici panik ayrıntılarını standart hataya (`stderr`) yazar.

### `dbg` — yazdır ve geçir {#dbg-print-and-pass-through}

```verum
let total = dbg(items.iter().filter(|x| x.is_active()).count());
// stderr: [src/foo.vr:42] items.iter().filter(...).count() = 17
```

---

## `env` — süreç ortamı {#env-process-environment}

### Komut satırı argümanları {#cli-arguments}

`args()` program adını ve ardından argümanlarını bir `List<Text>` olarak döndürür. Yorumlayıcıda sıfır numaralı dizin giriş yoludur. Yerel bir çalıştırılabilir dosyada ise işletim sistemi tarafından sağlanan program adıdır. Boş argümanlar ve programa geçirilen düz `--` değerlerinin her biri bir konum kaplar.

`args_count()` girdi sayısını döndürür. `arg(i)` bir girdiyi `Maybe<Text>` olarak okur ve liste dışındaki bir dizin için `Maybe.None` döndürür. `args_os()` aynı girdiler üzerinde metin olarak yineleyen bir `Args` yineleyicisi döndürür. İşletim sistemi sınırında bozuk UTF-8, standart yerine koyma karakteriyle çözülür.

### Ortam değişkenleri {#environment-variables}

```verum
var(key) -> Result<Text, VarError>
var_opt(key) -> Maybe<Text>
set_var(key, value)
remove_var(key)
vars() -> Vars                  // iterator over (Text, Text)
vars_list() -> List<(Text, Text)>
```

`VarError` şöyledir: `NotPresent | NotUnicode(List<Byte>)`.

`vars()` süreç ortamının bir anlık görüntüsünü alır. Her çift, boş bir değer veya değer içindeki herhangi bir `=` karakteri dahil olmak üzere adı ve değerini içerir. Çağrıdan sonra yapılan değişiklikler yeni bir yineleyici tarafından görülür.

### Standart konumlar {#standard-locations}

```verum
home_dir() -> Maybe<Text>       // HOME or USERPROFILE
user() -> Maybe<Text>           // USER or USERNAME
path() -> Maybe<Text>           // PATH
shell() -> Maybe<Text>          // SHELL or COMSPEC
locale() -> Maybe<Text>         // LANG / LC_*
temp_dir() -> Text              // TMPDIR/TMP/TEMP or /tmp
```

### Platform bilgisi {#platform-info}

```verum
os_name() -> Text       // "macos", "linux", "windows"
arch() -> Text          // "aarch64", "x86_64", ...
os_family() -> Text     // "unix" or "windows"
```

### Çıkış {#exit}

```verum
exit(code) -> !
exit_success() -> !     // 0
exit_failure() -> !     // 1
```

### Yol yardımcı programları {#path-utilities}

```verum
split_paths(path_str) -> List<Text>   // splits PATH-style string
```

---

## `Data` — dinamik türlenmiş değer {#data-dynamic-typed-value}

Şemayı gerçekten bilmediğinizde (örneğin rastgele JSON yapılandırması okurken) `Data`, JSON benzeri dinamik değerdir:

```verum
type Data is
    | Null
    | Bool(Bool)
    | Int(Int)
    | Float(Float)
    | Text(Text)
    | Array(List<Data>)
    | Object(Map<Text, Data>);
```

### Oluşturma ve ayrıştırma {#construction-parsing}

| | |
|---|---|
| `Data.null()` |  |
| `Data.from_int(42)` |  |
| `Data.from_text("hi")` |  |
| `Data.empty_object()` |  |
| `Data.empty_array()` |  |
| `parse_json(input) -> Result<Data, DataError>` |  |

### Tür yüklemleri ve erişimciler {#type-predicates-and-accessors}

```verum
d.is_null()  d.is_bool()  d.is_int()  d.is_float()  d.is_text()
d.is_array()  d.is_object()  d.is_number()
d.as_bool()  d.as_int()  d.as_float()  d.as_text()
d.as_array()  d.as_object()
d.as_array_mut()  d.as_object_mut()
d.type_name() -> Text
```

### Nesne ve dizi erişimi {#object-and-array-access}

Bir nesne `Text` anahtarı, bir dizi ise `Int` dizini kullanır. Köşeli parantezler depolanan `Data` değerini seçer; bu nedenle `root["items"][0]` gibi ifadeler iç içe değerleri izleyebilir. Eksik bir anahtar, aralık dışı bir dizin veya yanlış kap türü paniğe yol açar.

macOS üzerinde yerel kod, bir dizi ve ikinci bir alan içeren bir `Data` nesnesi oluştururken ilk aramadan önce sonlandırılabilir (`abort`). Yorumlayıcı aynı nesneyi oluşturabilir ve dizinleyebilir.

| İşlem | Sonuç |
|---|---|
| `value.get(key)`, `value.at(index)` | Yuva mevcut olduğunda `Maybe.Some` içinde paylaşılan bir referans. |
| `value.get_mut(key)`, `value.at_mut(index)` | `Maybe.Some` içinde değiştirilebilir bir referans. Bunun üzerinden yazmak kabı günceller. |
| `value.keys()`, `value.values()` | Bir nesneden isteğe bağlı bir anahtar veya değer listesi. |

İsteğe bağlı aramalar eksik bir anahtar, negatif veya aralık dışı bir dizin ya da farklı bir kap türü için `Maybe.None` döndürür. `Data.Null` içeren bir yuva yine de `Maybe.Some` üretir.

### Birleştirme ve metin çıktısı {#merging-and-text-output}

`value.merge(&other)` ve `value.deep_merge(&other)` değerleri birleştirir. `value.to_json()` JSON işler ve `value.to_json_pretty()` girintileme ekler. Nesne anahtarları ve metin değerleri tırnak içine alınır ve kaçış karakterleriyle işlenir. `value.to_string()` bir metin değerinin özgün karakterlerini döndürür ve diğer varyantlar için sıkı JSON biçimini kullanır.

### `DataError` {#dataerror}

```verum
type DataError is
    | TypeMismatch { expected: Text, actual: Text }
    | KeyNotFound { key: Text }
    | IndexOutOfBounds { index: Int, length: Int }
    | ParseError { message: Text }
    | InvalidCast { from: Text, to: Text };
```

Türlenmiş şemalar için `@derive(Serialize, Deserialize)` ile adanmış kayıt türlerini tercih edin — aşağıdaki [`serde.vr`](#serialisation-serialize-deserialize) bölümüne bakın.

---

## Serileştirme — `Serialize` / `Deserialize` {#serialisation-serialize-deserialize}

```verum
type Serialize is protocol {
    fn serialize<S: Serializer>(&self, s: &mut S) -> Result<S.Ok, S.Error>;
}
type Deserialize is protocol {
    fn deserialize<D: Deserializer>(d: &mut D) -> Result<Self, D.Error>;
}
```

Biçim, ikili `Serializer` / `Deserializer` protokollerinin bir uygulaması tarafından sağlanır (biçim başına bir tane: JSON, TOML, YAML, …). Çoğu kullanıcı türü yalnızca `@derive(Serialize, Deserialize)` ekler ve [`core.encoding`](/tr/docs/stdlib/encoding) veya [`core.configuration`](/tr/docs/stdlib/configuration) içindeki bir biçim sürücüsünün serileştirmeyi yürütmesine izin verir.

Yardımcı oluşturucular:

| | |
|---|---|
| `ListSerializer.serialize_element(&value)` |  |
| `MapSerializer.serialize_key(&k)` |  |
| `MapSerializer.serialize_value(&v)` |  |
| `RecordSerializer.new(serializer, field_count)` | Bir biçim sürücüsü bir kayda başlarken etkin serileştiricisini ödünç alır. |
| `RecordSerializer.serialize_field(name, &value)` | Alan adını yazar, ardından değerden kendisini aynı biçime serileştirmesini ister. |
| `RecordSerializer.end()` | Yazıcıyı tüketir ve biçimin `serialize_none()` çıktısını döndürür. |

Bir ad hatası, biçim değerini almadan önce alan yazımını durdurur. Bir değer hatası, ad yazıldıktan sonra çağırana döndürülür. Yalnızca skaler sayaçlar depolayan bir biçim, başarılı bir alan yazımından sonra veya bir alan hatasını işledikten sonra aynı yazıcıyı `end()` ile sonlandırabilir. Biçim bir alan değerine referans tutuyorsa, o değer biçim onu kullandığı sürece yaşamalıdır.

`SerdeError` ortak hatadır: kurucular arasında `unexpected_type(expected, found)`, `missing_field(name)`, `unknown_field(name)` bulunur.

---

## `error` — yığın izleri ve zincirler {#error-backtraces-and-chains}

Bir `StackFrame`, işlev adını, dosya adını, satırını ve sütununu açığa çıkarır. Bir `Backtrace` içindeki çerçeveleri `frames()` üzerinden en içten en dışa doğru sırayla okuyun.

```verum
let frame = StackFrame.new("parse", "config.vr", 7, 3);
assert_eq(frame.function, "parse");
assert_eq(frame.line, 7);
```

| Yöntem | Sonuç |
|---|---|
| `Backtrace.capture()` | Yorumlayıcıda geçerli VBC çağrı yığınını yakalar. Yerel kod boş bir iz döndürür. |
| `Backtrace.from_frames(frames)` | Sağlanan çerçeveleri sırayla tutar. |
| `bt.frames()` | Çerçevelerin listesini ödünç alır. |
| `bt.is_empty()`, `bt.len()` | Listenin boş olup olmadığını ve kaç çerçeve içerdiğini bildirir. |

### `ErrorProtocol` {#errorprotocol}

```verum
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
```

### Zincir işleme {#chain-rendering}

`format_error_chain(&error)`, ilk açıklamayı ve ardından her kaynak için `caused by: ` ile başlayan bir satırı döndürür. `ErrorChain.new(&error)` hem `Iterator` hem de `IntoIterator` uygular ve aynı açıklamaları sırayla üretir; böylece doğrudan bir `for cause in ErrorChain.new(&error)` döngüsünde tüketebilir veya `next()` ile el ile ilerletebilirsiniz. Yineleyici bir kez `Maybe.None` döndürdükten sonra sonraki çağrılar `Maybe.None` döndürmeye devam eder.

```verum
match result {
    Result.Err(e) => eprint(format_error_chain(&e)),
    Result.Ok(_)  => (),
}
```

---

## `log` — yapılandırılmış günlük kaydı protokolü {#log-structured-logging-protocol}

```verum
type LogLevel is Trace | Debug | Info | Warn | Error;

context type Logger is protocol {
    fn log(&self, level: LogLevel, message: &Text);
    fn is_enabled(&self, level: LogLevel) -> Bool;
};

type LogRecord is {
    level: LogLevel,
    message: Text,
    fields: List<(Text, Text)>,
    module_path: Maybe<Text>,
    file: Maybe<Text>,
    line: Maybe<Int>,
};

type LogRecordBuilder is { /* opaque */ };
```

### Düzey kurucuları (serbest işlevler) {#level-constructors-free-functions}

`LogLevel.Trace` yerine serbest işlev biçimini tercih eden `mount` içe aktarma noktaları için:

```verum
mount core.base.log.{
    LogLevel, LogRecord, LogRecordBuilder,
    level_trace, level_debug, level_info, level_warn, level_error,
};

let l: LogLevel = level_warn();
```

`LogLevel` türü `Eq`, `Ord`, `Clone`, `Copy`, `Hash`, `Display`, `Debug`, `Default` (varsayılanı `Info`) protokollerini uygular; `severity()` → `0..4` ve `name()` → `"TRACE".."ERROR"` başlıca erişimcilerdir.

### `LogRecord` oluşturma {#logrecord-construction}

*Zincirlenebilir oluşturucu yöntemleri (her biri yeni bir kayıt döndürür):*

| | |
|---|---|
| `LogRecord.new(level, message, fields)` | 3 argümanlı kurallı biçim |
| `LogRecord.simple(level, message)` | kısayol, fields = [] |
| `rec.with_field(key, value)` |  |
| `rec.with_module_path(path)` |  |
| `rec.with_file(file)` |  |
| `rec.with_line(line)` |  |

### `LogRecordBuilder` — buyurgan oluşturucu {#logrecordbuilder-imperative-builder}

Bir kaydın denetim akışı yolları boyunca derlendiği yerler için (örneğin sonlandırmadan önce koşullu olarak alan ekleme):

```verum
let rec = LogRecordBuilder.new()
    .level(level_warn())
    .message("disk full".to_text())
    .field("disk".to_text(),    "/var".to_text())
    .field("free_gb".to_text(), "0".to_text())
    .module_path("daemon.disk".to_text())
    .file("disk.vr".to_text())
    .line(142)
    .build();
```

Varsayılanlar: `Info` / boş ileti / alan yok / kaynak konum yok.

### Bir sağlayıcı ile günlük kaydı {#logging-with-a-provider}

`trace`, `debug`, `info`, `warn` ve `error` düzeylerini ve iletilerini geçerli kapsamdaki günlükçüye iletir. Bu işlemleri kullanan işlevlerde `using [Logger]` bildirin ve `provide` ile bir arka uç sağlayın.

```verum
mount core.base.log.{Logger, NullLogger, info};

fn announce(message: &Text) using [Logger] {
    info(message);
}

fn main() {
    provide Logger = NullLogger.new() in {
        announce(&"ready");
    }
}
```

`NullLogger` iletileri atar. Bir uygulama arka ucu sağlamak için türü üzerinde `Logger.log` ve `Logger.is_enabled` yöntemlerini uygulayın. İç içe bir `provide Logger`, o blok için iç arka ucu seçer ve blok sona erdiğinde dış arka ucu geri yükler. [Bağlam sağlayıcıları](./context.md)

---

## `coinductive` — üretkenlik ve eşbenzerlik analizi {#coinductive-productivity-bisimulation-analysis}

Özyinelemeli bir çağrıyı ve koruma derinliğini kaydetmek için `corec_call` kullanın. `check_productivity` korunmasız çağrıların adlarını bildirir. Gözlenen davranış için `trace` ile etiketli gözlemlerden bir iz oluşturun.

`bisimilar_up_to(left, right, depth)` etiketleri ve yükleri sırayla karşılaştırır. `Distinct.divergence_at`, yalnızca bir tarafta bulunan bir gözlem dahil olmak üzere ilk farklılaşan gözlemin sıfır tabanlı dizinidir. `Bisimilar.observed_depth`, istenen sınır içinde kaç gözlemin uyuştuğunu sayar. Sıfır sınırı hiçbir izi incelemez.

```verum
module cog;
mount core.base.coinductive.{BisimulationResult, bisimilar_up_to, observation, trace};

fn probe_first_difference() -> Int {
    let left = trace([observation("read", "a"), observation("read", "b")]);
    let right = trace([observation("read", "z")]);
    match bisimilar_up_to(left, right, 2) {
        BisimulationResult.Distinct { divergence_at } => divergence_at + 1,
        BisimulationResult.Bisimilar { .. } => 0,
    }
}

fn main() { assert(probe_first_difference() == 1); }
```

---

## Zorlama işaretçi protokolleri (`core.base.coercion`) {#coercion-marker-protocols-core-base-coercion}

Halka 0 (`primitive`, `core.prelude` tarafından yeniden dışa aktarılır). `core.base.coercion`, tür denetleyicisindeki sabit kodlanmış tür adı listelerini türlerin `implement` blokları aracılığıyla dahil olduğu boş işaretçi protokolleriyle değiştirir.

| Protokol | Birleştirici zorlama kuralı | Tipik uygulayıcılar |
|---|---|---|
| `IntCoercible` | Aritmetik, karşılaştırma ve dizinleme bağlamlarında çift yönlü `Self ↔ Int` zorlaması (çalışma zamanı dönüşümü yine `Cast` / `From<Int>` uygulamasına bağlıdır). | FFI tutamaçları, `FileDesc`, `Duration`, bit bayrakları |
| `TensorLike` | Matematik ifadelerinde çift yönlü `Float ↔ Tensor<Float>` zorlaması. | `DynTensor<T>`, `Vector<T>`, `Tangent<T>`, `Cotangent<T>` |
| `Indexable` | **Yalnızca bildirimsel işaretçi** — birleştirici tarafından okunmaz; okuyucular için `[i: Int]` dizinleme desteğini belgeler. | `List<T>`, dilimler, `Range` |
| `RangeLike` | `(Maybe<USize>, Maybe<USize>)` dilim-aralık şeklinin beklendiği yerlerde aralık değerlerini kabul eder. | `Range`, `RangeInclusive`, `RangeFrom`, `RangeTo` |
| `BytewiseFfi` | İşletim sistemi/ABI sınırları boyunca çift yönlü `[Byte]` ↔ paketlenmiş FFI kaydı zorlaması. | `Sockaddr`, `SockaddrIn`, platform `sockaddr` kayıtları |
| `SizedNumeric` | Boyutlandırılmış sayısal türler ve skaler sarmalayıcılar arasında çapraz zorlama; **`Numeric` protokolünden ayrıdır** (aritmetik yöntemler gerekmez). | `UInt8`..`Int128`, `Float32`/`Float64`, `Duration`, `Instant` |
| `ArrayCoercible` | Sıralı tek parametreli bir `C<T>` kabının beklendiği yerlerde sabit boyutlu dizi değişmezlerini `[T; N]` kabul eder. | `List<T>` (sırasız kümeler/eşlemler için **uygulamayın**) |

```verum
type Port is (UInt16);
implement IntCoercible for Port {}
```

---

## İlkel yöntemler (`primitives.vr`) {#primitive-methods-primitives-vr}

Yerleşik sayısal, boole ve karakter türleri (`core/base/primitives.vr`) üzerindeki içkin yöntemler. Seçilmiş öne çıkanlar — tam boyutlandırılmış tamsayı (`Int8`..`Int128`, `UInt8`..`UInt128`, `ISize`, `USize`, `Float32`) matrisi için kaynağa bakın.

İşaretli ve işaretsiz tamsayı alıcıları için `x.min(y)` ve `x.max(y)`, alıcının tamsayı sıralamasını kullanarak daha küçük veya daha büyük işleneni seçer. `lo <= hi` koşuluyla `x.clamp(lo, hi)` aralığın altında `lo`, üstünde `hi` ve içinde `x` döndürür. Her üç yöntem de `Int128` ve `UInt128` dahil olmak üzere tam tamsayı genişliğini korur.

Sayısal `value.format_width(width, fill)` varsayılan ondalık metni işler ve soldan doldurur. İşaret de genişliğe dahildir. Örneğin `.` dolgu karakteriyle 4 genişliği `-7` değerini `..-7` olarak işler. Sayının uzunluğuna eşit veya daha küçük bir genişlik her basamağı korur.

`to_ne_bytes` ve `from_ne_bytes` sayısal yöntemleri derleme hedefinin bayt sırasını kullanır. Her değer tam depolama genişliğini kaplar. Örneğin `Int` sekiz öğeli bir `List<Byte>` ve `UInt128` 16 öğeli bir `List<Byte>` üretir. Bu listeler bağımsız olarak sahiplenilir ve değiştirilebilirdir. `Int32`, `UInt32` ve kayan noktalı türler sabit bayt dizileri kullanır. `ISize` ve `USize`, uzunluğu hedefin bayt cinsinden işaretçi genişliğiyle eşleşen bir `List<Byte>` kullanır. `from_ne_bytes` yöntemine geçirilen bir liste, alıcı türün gerektirdiği tam bayt sayısını içermelidir.

### `Int` (64 bit işaretli) {#int-64-bit-signed}

```text
constants:    Int.MIN  Int.MAX  Int.BITS
predicates:   is_positive, is_negative, is_zero, is_power_of_two, in_range
arithmetic:   abs, unsigned_abs (-> UInt64), signum, pow(exp), min, max, clamp,
              midpoint, abs_diff, ilog2, ilog10
checked:      checked_add, checked_sub, checked_mul, checked_div, checked_rem,
              checked_neg, checked_shl, checked_shr, checked_pow
wrapping:     wrapping_add, wrapping_sub, wrapping_mul, wrapping_div, wrapping_rem,
              wrapping_neg, wrapping_shl, wrapping_shr
saturating:   saturating_add, saturating_sub, saturating_mul, saturating_pow
overflowing:  overflowing_add, overflowing_sub, overflowing_mul,
              overflowing_shl, overflowing_shr (-> (Int, Bool))
bits:         leading_zeros, trailing_zeros, count_ones, count_zeros,
              swap_bytes, reverse_bits, rotate_left, rotate_right, to_bits
bytes:        to_le_bytes, to_be_bytes, from_le_bytes, from_be_bytes ([Byte; 8]),
              to_ne_bytes, from_ne_bytes (List<Byte>)
euclidean:    div_euclid, rem_euclid
conversion:   to_float, to_binary, to_hex, to_octal, to_text, format_width,
              Int.from_str_radix(&Text, radix) -> Result<Int, ParseError>
```

Büyüklüğün her `Int` için sığması gerektiğinde `n.unsigned_abs()` kullanın. `UInt64` sonucu `Int.MIN` büyüklüğünü tam olarak `9223372036854775808_u64` olarak temsil eder. 10 tabanlı metni ayrıştırmak için (`core.text` içindeki) `text.parse_int()` işlevini veya `FromStr` protokolünü kullanın.

### `Float` (64 bit IEEE 754) {#float-64-bit-ieee-754}

```text
constants:    Float.MIN  Float.MAX  Float.MIN_POSITIVE  Float.EPSILON
              Float.INFINITY  Float.NEG_INFINITY  Float.NAN  Float.BITS
              Float.PI  Float.E
constructors: Float.infinity(), Float.neg_infinity(), Float.nan()
classify:     is_nan, is_infinite, is_finite, is_normal, is_subnormal,
              is_positive, is_negative, is_sign_positive, is_sign_negative, is_zero
arithmetic:   abs, signum, recip, trunc, fract, round, ceil, floor,
              sqrt, cbrt, pow(exp), powi(n), exp, exp_m1, exp2,
              ln, ln_1p, log10, log2, log_base(base), div_euclid, rem_euclid
trig:         sin, cos, tan, asin, acos, atan, atan2, Float.from_atan2, sin_cos,
              to_degrees, to_radians
hyper:        sinh, cosh, tanh, asinh, acosh, atanh
ops:          min, max, clamp, mul_add, copysign, hypot, midpoint, lerp, total_cmp
bytes/bits:   to_bits, Float.from_bits, to_le_bytes, to_be_bytes, to_ne_bytes,
              from_le_bytes, from_be_bytes, from_ne_bytes ([Byte; 8])
conversion:   to_int, to_text, to_precision(n), format_width
```

Ondalık metni `Float` türüne ayrıştırmak için (`core.text` içindeki) `text.parse_float()` işlevini veya `FromStr` protokolünü kullanın.

`Float32`, IEEE 754 binary32 duyarlılığını kullanır. `Float` türünden bir dönüşüm, bir `_f32` değişmezi ve bir `Float32` bağlamasına atanan bir değişmez tümü o duyarlılığa yuvarlanır. Örneğin `16777217.0 as Float32` yeniden `16777216.0` değerine genişler. `Float32.to_bits()` bir `UInt32` döndürür. `1.0_f32` kodlaması `0x3f800000` olur ve `1e-40` binary32 içinde normal altı (subnormal) değerdir.

### `Bool` {#bool}

```text
and_then(other: Bool) -> Bool
or_else(other: Bool) -> Bool
xor(other: Bool) -> Bool
to_int() -> Int                        // 0 or 1
select<T>(if_true: T, if_false: T) -> T
```

`Bool`; `Display`, `Debug` ve `ToString` uygular (`"true"` / `"false"` üretir). Metinden boole ayrıştırmak için (`core.text` içindeki) `text.parse_bool()` işlevini çağırın.

### `Char` {#char}

```text
classify: is_ascii, is_alphabetic, is_numeric, is_alphanumeric, is_whitespace,
          is_control, is_digit(radix), is_uppercase, is_lowercase
case:     to_uppercase, to_lowercase
digits:   to_digit(radix) -> Maybe<Int>, Char.from_digit(digit, radix) -> Maybe<Char>
encoding: len_utf8, len_utf16, encode_utf8(&mut [Byte]) -> Int, escape_debug, to_text
```

Ek Unicode sınıflandırması (`general_category`, `GeneralCategory`, `is_valid_unicode`, `encode_utf16`, `escape_unicode`, `escape_default`, ASCII yardımcıları ve `CharPattern`) [`core.text`](/tr/docs/stdlib/text#char) içinde yer alır.

### `Byte` (`UInt8` takma adı) {#byte-alias-for-uint8}

```text
ascii:      is_ascii_alphabetic, is_ascii_digit, is_ascii_alphanumeric,
            is_ascii_whitespace, to_ascii_uppercase, to_ascii_lowercase
arithmetic: checked_add, saturating_add, wrapping_add,
            checked_sub, saturating_sub, wrapping_sub
conversion: to_int (-> Int)
```

`Byte` bir `UInt8` tür takma adı olduğundan, her `UInt8` sabiti (`MIN = 0`, `MAX = 255`, `BITS = 8`) ve sayısal/bit düzeyinde yöntemi (`min`, `max`, `clamp`, `checked_*`, `wrapping_*`, `saturating_*`, `overflowing_*`, `count_ones`, `leading_zeros`, `to_hex`, `UInt8.from_str_radix`, vb.) de kullanılabilir. `Int` türünden dönüştürmek için açık bir tür dönüştürme (`n as Byte`) veya denetlenen `TryFrom` kullanın.

---

## Sürümleme, örüntü eşleme ve dizge uzaklığı {#ids-and-versioning}

:::info{title="Benzersiz tanımlayıcılar core.id içinde yer alır"}
UUID (RFC 9562 v4/v7), ULID, NanoID ve Snowflake kimlik üreteçleri Halka 2 [`core.id`](/tr/docs/stdlib/id) modülüne aittir (`mount core.id.{uuid, ulid, nanoid, snowflake};`).
:::

### `semver` — Anlamsal Sürümleme 2.0.0 {#semver-semantic-versioning-2-0-0}

`SemVer`, `major()`, `minor()`, `patch()` (`UInt64` döndüren) ve `prerelease_identifiers()` (`&List<Text>` döndüren, yayın sürümü için boş) erişimci yöntemlerinin yanında genel alanlar da (`major: UInt64`, `minor: UInt64`, `patch: UInt64`, `pre_release: List<Text>`, `build_meta: List<Text>`) sunar. `SemVer.parse` tam bir sürüm dizesini okur. `SemVer` türü `Display` (derleme üstverisi dahil), `Debug` (`SemVer(...)`), `Eq`, `Ord`, `Clone` ve `Hash` protokollerini uygular.

```verum
mount core.base.semver.SemVer;

fn main() {
    let a = SemVer.parse(&"1.2.3-beta.1+build.5").unwrap();
    let b = SemVer.parse(&"1.2.3").unwrap();
    assert(a.major() == 1_u64);
    assert(a.prerelease_identifiers().len() == 2);
    assert(a.cmp(&b) is Ordering.Less);
}
```

`cmp` sürümleri önce major, sonra minor, ardından patch sırasıyla sıralar. Aynı numaralar için ön sürüm (prerelease), yayın sürümünden önce gelir. Ön sürüm tanımlayıcılarını sırayla, sayısal tanımlayıcılar alfasayısal olanlardan önce gelecek şekilde karşılaştırın. Ortak bir önek için daha kısa olan liste önce gelir. Derleme üstverisi önceliği etkilemez.

`compare_prerelease` yalnızca ön sürüm kısmını ayrıştırılmış bir `&List<Text>` ile karşılaştırır ve tanımlayıcıları doğrulamadan `Ordering` döndürür. Sayısal ön sürüm tanımlayıcıları `UInt64` sınırını aşabilir.

### Sürüm gereksinimleri {#version-requirements}

[Yayınlanmış bağımlılıklar](/tr/docs/reference/verum-toml#version-requirements) için `core.base.semver_constraint.parse_cargo` kullanın. `parse_extended` ve takma adı `parse`, `||` alternatiflerine ve karşılaştırmalar arasında boşluklara veya sekmelere de izin verir. Her alternatif en fazla 32 karşılaştırmaya izin verir. Tire aralıkları ve parantezler desteklenmez.

Her iki ayrıştırıcı da `Result<SemVerConstraint, SemVerConstraintError>` döndürür. Sayısal sürüm bileşenleri `UInt64` içine sığmalıdır. Bu bileşenlerde ve sayısal ön sürüm tanımlayıcılarında baştaki sıfırlar geçersizdir. Ön sürüm ve derleme son ekleri tam bir `major.minor.patch` sürümü gerektirir.

`matches_default`, bir ön sürümü yalnızca eşleşen bir alternatifin aynı major, minor ve patch değerlerine sahip bir ön sürümü açıkça belirtmesi durumunda kabul eder. `matches_allow_prerelease` bu koşulu kaldırır ancak karşılaştırmaları denetlemeye devam eder. Derleme üstverisinin eşleşme üzerinde hiçbir etkisi yoktur.

### `glob` — kabuk tarzı örüntü eşleme {#glob-shell-style-pattern-matching}

Halka 2 (`data`). `mount core.base.glob;` ile bağlayın.

```verum
mount core.base.glob;

fn main() {
    assert(glob.matches(&"src/**/*.vr", &"src/foo/bar.vr"));
    assert(!glob.matches(&"*.vr", &"src/lib.vr"));       // * does not cross /

    let pat = glob.compile(&"target/**").unwrap();
    assert(pat.matches_path(&"target/debug/verum"));

    let ci = glob.compile_with(&"README.*", false).unwrap();
    assert(ci.matches_path(&"readme.md"));
}
```

| İşlev / Tür | İmza / Varyantlar |
|---|---|
| `compile` | `fn(pattern: &Text) -> Result<GlobPattern, GlobError>` (büyük/küçük harfe duyarlı) |
| `compile_with` | `fn(pattern: &Text, case_sensitive: Bool) -> Result<GlobPattern, GlobError>` |
| `matches` | `fn(pattern: &Text, path: &Text) -> Bool` (tek seferlik derle + eşleştir; geçersiz örüntüde `false` döndürür) |
| `GlobPattern.matches_path` | `fn(&self, path: &Text) -> Bool` |
| `GlobError` | `UnclosedClass \| EmptyClass \| TrailingEscape` (`Display`, `Debug`, `Eq`) |

| Biçim | Eşleştiği |
| ---- | ------- |
| `*` | ayırıcı olmayan karakter dizisi |
| `**` | herhangi bir sayıda yol parçası |
| `?` | ayırıcı olmayan tek karakter |
| `[abc]` / `[a-z]` / `[!abc]` | sınıf / aralık / olumsuzlanmış (`^` de kabul edilir) |
| `\c` | düz `c` karakteri |

`**`, `fnmatch(FNM_PATHNAME \| FNM_LEADING_DIR)` — standart `.gitignore` / çalışma alanı bildirimi (workspace-manifest) kuralını izler. Eşleştirme, özyinelemeli geri izleme (backtracking) olmadan `O(|pattern| * |path|)` en kötü durum zamanıyla tek bir boole satırı üzerinde yinelemeli olarak çalışır.

### `string_distance` — Levenshtein ve Jaro-Winkler (`core.base.string_distance`) {#stringdistance-levenshtein-jaro-winkler-core-base-stringdistance}

Halka 2 (`data`). Yazım önerileri, bulanık arama ve kayıt eşleştirme için bayt düzeyinde düzenleme uzaklığı ve benzerlik yardımcıları. `mount core.base.string_distance;` ile bağlayın.

| İşlev | İmza | Notlar |
|---|---|---|
| `levenshtein` | `fn(a: &[Byte], b: &[Byte]) -> Int` | Tam düzenleme uzaklığı (ekleme/silme/değiştirme); kayan satır üzerinden `O(m * n)` zaman, `O(min(m, n))` alan. |
| `levenshtein_bounded` | `fn(a: &[Byte], b: &[Byte], max: Int) -> Maybe<Int>` | Bir satırdaki her hücre `max` değerini aştığında `Maybe.None` ile erken sonlanır. |
| `jaro` | `fn(a: &[Byte], b: &[Byte]) -> Float` | `[0.0, 1.0]` aralığında Jaro benzerliği. |
| `jaro_winkler` | `fn(a: &[Byte], b: &[Byte]) -> Float` | Temel benzerlik en az `0.7` olduğunda 4 bayta kadar ortak önek artırması (`0.1 * prefix * (1 - jaro)`) ile Jaro. |
| `closest` | `fn(query: &[Byte], candidates: &[&[Byte]], max_distance: Int = 3) -> Maybe<(Int, Int)>` | `max_distance` içindeki `(best_index, distance)` çiftini döndürür. |
| `levenshtein_text` | `fn(a: &Text, b: &Text) -> Int` | `levenshtein` üzerinde kullanışlı `Text` sarmalayıcısı. |
| `jaro_text` | `fn(a: &Text, b: &Text) -> Float` | `jaro` üzerinde kullanışlı `Text` sarmalayıcısı. |
| `jaro_winkler_text` | `fn(a: &Text, b: &Text) -> Float` | `jaro_winkler` üzerinde kullanışlı `Text` sarmalayıcısı. |
| `closest_text` | `fn(query: &Text, candidates: &List<Text>, max_distance: Int = 3) -> Maybe<Text>` | `max_distance` içindeki en yakın adayın bir klonunu döndürür. |
| `closest_n` | `fn(query: &Text, candidates: &List<Text>, n: Int) -> List<(Text, Int)>` | Uzaklığa göre artan sırada sıralanmış ilk `n` `(candidate, distance)` çifti (eşitlikler giriş sırasına göre bozulur). |

```verum
mount core.base.string_distance.{levenshtein_text, jaro_winkler_text, closest_text};

fn main() {
    assert_eq(levenshtein_text(&"kitten", &"sitting"), 3);
    assert(jaro_winkler_text(&"martha", &"marhta") > 0.95);

    let cmds: List<Text> = ["commit".clone(), "branch".clone(), "checkout".clone()];
    assert_eq(closest_text(&"cmmit", &cmds, 2), Maybe.Some("commit".clone()));
}
```

---

## Kök sonuç takma adları ve sürüm sabitleri {#root-result-aliases-and-version-constants}

`core.base` ayrıca kolaylık sağlayan sonuç takma adları `TextResult<T>`
(`Result<T, Text>`) ve `StdResult<T>` (`Result<T, Error>`) ile standart
kütüphane sürüm sabitleri `VERSION` (`&Text`), `VERSION_MAJOR` /
`MAJOR_VERSION`, `VERSION_MINOR` / `MINOR_VERSION` ve `VERSION_PATCH` /
`PATCH_VERSION` öğelerini de dışa aktarır.

---

## Ayrıca bkz. {#see-also}

- **[collections](/tr/docs/stdlib/collections)** — `List`, `Map`, `Set`, `Deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet`.
- **[text](/tr/docs/stdlib/text)** — `Text` (UTF-8 dizge), `Char`, biçimlendirici, düzenli ifadeler (regex), etiketli değişmezler.
- **[mem](/tr/docs/stdlib/mem)** — CBGR ayırıcısı ve `Heap` / `Shared` altındaki uygulama.
- **[sync](/tr/docs/stdlib/sync)** — `Cell` için iş parçacığı güvenli karşılıklar, atomikler, `Mutex`, `RwLock`.
- **[Dil → örüntüler](/tr/docs/language/patterns)** — `Maybe` / `Result` ile kullanılan örüntü sözdizimi.
- **[Dil → hata işleme](/tr/docs/language/error-handling)** — `Result`/`Maybe`/`?`/`throws`/`try`/`recover`.
