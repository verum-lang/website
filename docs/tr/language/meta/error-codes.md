---
sidebar_position: 9
title: Meta Tanılamaları
description: "Meta sistem hata kodlarının (M0xx–M6xx), ifade konumu meta-fonksiyon hatalarının (E0410, E0441–E0446), öznitelik uyarılarının (W0400–W0403), aşama uyarılarının (W1000–W1002) ve meta-denetçi önerilerinin tam başvurusu."
locale: "tr"
canonicalId: "language/meta/error-codes"
canonicalSha256: "612e7e3ea94f4c53"
slug: "/tr/docs/language/meta/error-codes"
---

# Meta alt sistemi tanılamaları {#meta-subsystem-diagnostics}

Metaprogramlama alt sistemi, standart derleyici tanılama ardışık düzeni
(`verum build`, `verum check` ve LSP) aracılığıyla yapılandırılmış
tanılamalar yayar.

Bu sayfa şunlar tarafından yayılan her kodu belgeler:

1. **Meta-fonksiyon ve öznitelik doğrulaması**
   (`crates/verum_error/src/registry.rs`, `verum_fast_parser::attr_validation`,
   `verum_types::infer`) — `E0410`, `E0441`–`E0446`, `W0400`–`W0403`, `W0507`,
   `W1000`–`W1002`.
2. **Meta değerlendirici, korumalı alan (sandbox), alıntılama ve hijyen**
   (`crates/verum_compiler/src/meta/error.rs::MetaError`) — `M001`–`M607`.
3. **Meta denetçisi (linter)** (`crates/verum_compiler/src/meta/linter/`) —
   `meta fn` gövdeleri üzerinde güvenlik ve emniyet denetimleri.

## Hızlı Başlangıç {#quick-start}

Kesin eşlikleri (arity) derleyici kayıt defteri tarafından doğrulanan,
uygulanmış ifade konumu meta-fonksiyonlarını (`@file()`, `@stringify(...)`) çağırın:

```verum
fn main() {
    let src_file = @file();
    let label = @stringify(meta_ok);
    assert(src_file.len() > 0);
    assert_eq(label, "meta_ok");
    print(f"meta-errors ok: {label} in {src_file}");
}
```

## İfade konumu meta-fonksiyon hataları (`E0410`, `E0441`–`E0446`) {#expression-position-meta-function-errors-e0410-e0441-e0446}

Tür çıkarımından önce tek `verum_ast::meta_fn::REGISTRY` otoritesine karşı
doğrulanır:

| Kod | Koşul |
|-----|-------|
| `E0410` | Bilinmeyen meta-fonksiyon: `@name(...)` ne kayıtlı bir derleyici meta-fonksiyonunu, ne `@builtin_*`'ı ne de kapsamdaki bir `meta` bildirimini adlandırıyor. |
| `E0441` | `@name(...)` kapsamda bildirilen bir `meta` makrosunu adlandırıyor, ancak ifade düzeyinde makro genişletmesi henüz indirilmemiştir (lowered). |
| `E0442` | `@name(...)`, `Status::Unimplemented` ile kayıtlı (dil tarafından ayrılmış, hiçbir indirme yok). |
| `E0443` | Meta-fonksiyon yanlış sayıda argümanla çağrıldı (`Arity` ihlali). |
| `E0444` | Meta-fonksiyon argümanı kendi `ArgKind` kuralını (`TextLiteral`, `Ident`, `Numeric`, `Float`, `Interval`) ihlal ediyor veya değer konumunda bir kübik (cubical) tür işaretçisi kullanılmış. |
| `E0445` | Programın kendi `@error("...")` çağrısı tarafından yükseltilen derleme zamanı hatası. |
| `E0446` | Sıfır olmayan eşliğe (arity) sahip meta-fonksiyon parantezsiz çıplak adlandırılmış (değer olarak geçirilemez; bir lambda içine sarın). |
| `E0000` / `W0000` | Bir `meta fn` içinde `compile_error` / `compile_warning` yerleşik işlevleriyle (`using [CompileDiag]`) yükseltilen tanılama; ifade konumunda `@error("...")` (`E0445`) veya `@warning("...")` kullanın. |

## Bildirim özniteliği, türetme ve aşama uyarıları {#declaration-attribute-derive-and-stage-warnings}

| Kod | Kategori | Anlam |
|-----|----------|-------|
| `W0400` | Öznitelik | Bilinmeyen öznitelik (varsayılan doğrulama kipinde etkisiz uyarı olarak kabul edilir). |
| `W0401` | Öznitelik | Geçerli öznitelik desteklenmeyen bir hedefe yerleştirilmiş (not: bir fonksiyon üzerindeki `@repr` koşulsuz bir derleme hatasıdır). |
| `W0402` | Öznitelik | Tek bir öğede çakışan öznitelikler (ör. `@cold` + `@hot`) veya katı kipte (`allow_unknown = false`) reddedilen bilinmeyen öznitelik. |
| `W0403` | Öznitelik | Tek bir öğede yinelenemeyen özniteliğin tekrarı (ör. iki `@verify` veya iki `@inline` özniteliği). |
| `W0507` | Türetme | `@derive(...)` sözdizimsel olarak kabul edildi ancak bu tür üzerinde istenen protokol için hiçbir uygulama üretmiyor. |
| `W1000` | Aşamalandırma | Bir `quote` ifadesinde aşama uyumsuzluğu. |
| `W1001` | Aşamalandırma | Kullanılmayan meta aşaması. |
| `W1002` | Aşamalandırma | Aşama düşürme uyarısı. |

## Meta-değerlendirici hata kodları (`M0xx`–`M6xx`) {#meta-evaluator-error-codes-m0xx-m6xx}

`MetaError` (`crates/verum_compiler/src/meta/error.rs`) derleme zamanı
değerlendirme hatalarını numaralandırılmış yedi ailede gruplar. Seçili kodlar,
araç uyumluluğu için eşdeğer bir standart `E`-kodu eki de taşır (parantez
içinde belirtilmiştir).

### `M0xx` — Temel meta hataları {#m0xx-core-meta-errors}

| Kod | Varyant | Anlam |
|-----|---------|-------|
| `M001` | `MetaFunctionNotFound` (`E100`) | Meta fonksiyon kapsamda bulunamadı |
| `M002` | `MetaArityMismatch` | Bir meta fonksiyona yanlış sayıda argüman verildi |
| `M003` | `TypeMismatch` (`E101`) | Bir meta ifadesinde tür uyumsuzluğu |
| `M004` | `MetaEvaluationFailed` | Genel derleme zamanı değerlendirme hatası |
| `M005` | `CircularDependency` | Meta fonksiyonlar arasında döngüsel çağrı bağımlılığı |
| `M006` | `InvalidMetaStage` | `meta(N)` veya `quote(M)` içinde geçersiz aşama düzeyi |
| `M007` | `MetaStageMismatch` | Aşama tutarlılığı ihlali (`current` vs `target`) |
| `M008` | `MetaFunctionNotPure` | Meta fonksiyonun derleme zamanında izin verilmeyen yan etkileri var |

### `M1xx` — Meta yerleşik işlev hataları {#m1xx-meta-builtin-errors}

| Kod | Varyant | Anlam |
|-----|---------|-------|
| `M101` | `UnknownBuiltin` | Bilinmeyen meta yerleşik işlev adı |
| `M102` | `ArityMismatch` | Bir meta yerleşik işlevine yanlış sayıda argüman verildi |
| `M103` | `TypeMismatchBuiltin` (`E101`) | Argüman türü yerleşik işlev imzasıyla eşleşmiyor |
| `M104` | `BuiltinEvalError` | Meta yerleşik işlev yürütmesi başarısız oldu |
| `M105` | `BuiltinNotAvailable` | Yerleşik işlev geçerli aşamada kullanılamıyor |
| `M106` | `AssertionFailed` | Derleme zamanı yürütmesi sırasında doğrulama (assertion) başarısız oldu |

### `M2xx` — Meta bağlam hataları {#m2xx-meta-context-errors}

| Kod | Varyant | Anlam |
|-----|---------|-------|
| `M201` | `MissingContext` (`E100/E101`) | Yerleşik işlev, `using [...]` içinde bildirilmemiş bir bağlam gerektiriyor |
| `M202` | `UnknownContext` (`E100`) | Bir `using` tümceciğinde bilinmeyen bağlam adı |
| `M203` | `ContextCapabilityDenied` | İşlem etkin bağlamın yetenekleri tarafından reddedildi |
| `M204` | `ContextScopeViolation` | Meta bağlam geçerli kapsamı dışında kullanıldı |
| `M205` | `DuplicateContext` | Aynı bağlam `using [...]` içinde birden fazla kez listelendi |

### `M3xx` — Korumalı alan ve kaynak sınırı hataları {#m3xx-sandbox-and-resource-limit-errors}

| Kod | Varyant | Anlam |
|-----|---------|-------|
| `M301` | `ForbiddenOperation` (`E103`) | Meta korumalı alanında yasaklanmış işlem (saat, RNG, süreç başlatma, FFI, değiştirilebilir genel) |
| `M302` | `MemoryLimitExceeded` | Bellek bütçesi aşıldı (korumalı alan varsayılanı: `100 MB`) |
| `M303` | `RecursionLimitExceeded` | Özyineleme derinliği aşıldı (korumalı alan varsayılanı: `1_000`) |
| `M304` | `IterationLimitExceeded` | Döngü yineleme bütçesi aşıldı (korumalı alan varsayılanı: `1_000_000`) |
| `M305` | `TimeoutExceeded` | Yürütme süresi bütçesi aşıldı (korumalı alan varsayılanı: `30_000 ms`) |
| `M306` | `IONotAllowed` (`E103`) | Meta bağlamında dosya veya ağ G/Ç girişimi |
| `M307` | `UnsafeNotAllowed` (`E103`) | Meta bağlamında `unsafe` yapısı girişimi |
| `M308` | `PathTraversalBlocked` | `BuildAssets` içinde mutlak yol, `..` geçişi veya dışarı kaçan sembolik bağlantı engellendi |

`M301` veya `M306` ile karşılaştığınızda onaylanmış derleme zamanı alternatifine
geçin: proje kapsamlı salt okunur dosyalar için `BuildAssets.load_text` /
`BuildAssets.load`, belirlenimli derleme üstverisi için
`ProjectInfo.package_version()` / `ProjectInfo.target_triple()` ve benzersiz
tanıtıcılar için `Hygiene.gensym(...)`.

### `M4xx` — Alıntılama ve hijyen hataları {#m4xx-quote-and-hygiene-errors}

| Kod | Varyant | Anlam |
|-----|---------|-------|
| `M400` | `InvalidQuoteSyntax` | Bir `quote { ... }` bloğu içinde hatalı sözdizimi |
| `M401` | `UnquoteOutsideQuote` | `$` eklemesi kapsayan herhangi bir `quote` bloğu dışında kullanıldı |
| `M402` | `HygieneViolation` | Hijyen denetimi tarafından kazara ad yakalama saptandı |
| `M403` | `GensymCollision` | İçsel üretilmiş sembol çakışması |
| `M404` | `ScopeResolutionFailed` | Üretilen kodda bağlama çözümlenemiyor |
| `M405` | `QuoteStageError` | Geçersiz hedef aşama (`target >= current` olan `quote(target)`) |
| `M406` | `LiftTypeMismatch` | Derleme zamanı belirteç gösterimi olmayan bir tür üzerinde `lift(...)` çağrıldı |
| `M407` | `InvalidTokenTree` | Bir alıntı içinde hatalı belirteç ağacı |
| `M408` | `CaptureNotDeclared` | Tanıtıcı açık bir bağlama veya parametre eklemesi olmadan yakalandı |
| `M409` | `RepetitionMismatch` | `$[for ...]` genişletmesinde uyumsuz dizi uzunlukları |

### `M5xx` — Tür düzeyi hesaplama hataları {#m5xx-type-level-computation-errors}

| Kod | Varyant | Anlam |
|-----|---------|-------|
| `M501` | `TypeReductionFailed` | Tür düzeyi hesaplama indirgenemedi |
| `M502` | `NormalizationDiverged` | Tür normalleştirme yineleme sınırını aştı |
| `M503` | `SMTVerificationFailed` | SMT çözücüsü bir tür kısıtını doğrulayamadı |
| `M504` | `ProofConstructionFailed` | Hedef için kanıt terimi oluşturulamadı |
| `M505` | `RefinementViolation` | İyileştirme yüklemi derleme zamanında ihlal edildi |
| `M506` | `MetaWhereUnsatisfied` | `where meta` kısıtı sağlanmadı |

### `M6xx` — Sabit değerlendirme (const evaluation) hataları {#m6xx-const-evaluation-errors}

| Kod | Varyant | Anlam |
|-----|---------|-------|
| `M601` | `NonConstExpression` | İfade derleme zamanında değerlendirilemez |
| `M602` | `ConstOverflow` | Sabit değerlendirmesi sırasında tamsayı taşması |
| `M603` | `DivisionByZero` | Sabit değerlendirmesi sırasında sıfıra bölme |
| `M604` | `ConstTypeMismatch` | Sabit ifadesinde tür uyumsuzluğu |
| `M605` | `IndexOutOfBounds` | Sabit değerlendirmesinde dizi veya dilim dizini sınır dışı |
| `M606` | `PatternNotExhaustive` | Sabit `match` içinde kapsayıcı olmayan örüntüler |
| `M607` | `NoMatchingArm` | Sabit `match` içinde eşleşen dal yok |

## Meta fonksiyonlardan tanılama yayma (`CompileDiag`) {#emitting-diagnostics-from-meta-functions-compilediag}

Meta yazarları, çağırıcıya dönük tanılamaları `core.meta.contexts.CompileDiag`
aracılığıyla bildirir:

```verum
CompileDiag.emit_error(message, span);
CompileDiag.emit_warning(message, span);
CompileDiag.emit_note(message, span);
CompileDiag.emit_help(message, span);
CompileDiag.emit_error_with_code(code, message, span);
CompileDiag.emit_warning_with_code(code, message, span);
```

`abort` yöntemi yoktur: derlemenin tüm bulguları tek geçişte bildirebilmesi
için tanılamaları yayın ve `TokenStream.empty()` döndürün.
`CompileDiag.has_errors()`, `.error_count()` ve `.warning_count()` biriken
sayıları inceler.

Düzeltme önerileri içeren çok aralıklı tanılamalar için `DiagnosticBuilder`
kullanın:

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record or write an explicit implement block")
    .emit();
```

## Meta denetçisi önerileri (`MetaLinter`) {#meta-linter-advisories-metalinter}

`MetaLinter` (`crates/verum_compiler/src/meta/linter/patterns.rs`), `meta fn`
gövdelerini on sekiz güvenlik ve emniyet örüntüsüne karşı denetler:

- **Güvenlik hataları (her zaman `error`):** SQL enjeksiyonu, komut
  enjeksiyonu, yol geçişi (path traversal), dinamik kod yürütme, güvensiz
  bellek erişimi, gizli G/Ç, genel durum değiştirme ve hassas veri ifşası.
- **Emniyet ve başarım uyarıları (varsayılan `warning`):** dış girdilerle dize
  birleştirme, güvensiz biçim ara yerleştirmesi, tür karmaşası, denetlenmemiş
  tür dönüştürmeler, olası derleme zamanı panikleri (`panic` / `unwrap`),
  sınırsız özyineleme, sınırsız döngüler, çalışma zamanı API erişimi,
  belirlenimli olmayan işlemler, aşırı kaynak kullanımı ve eşiğin üzerinde
  döngüsel karmaşıklık.
- **Ek açıklama yaptırımı:** `@safe` ile işaretlenmiş ve herhangi bir güvensiz
  örüntüyü tetikleyen bir fonksiyon denetim hatasıyla başarısız olur; güvensiz
  örüntülere sahip işaretlenmemiş bir fonksiyon uyarı alır ve otomatik olarak
  `@unsafe` işaretlenir.

## Bir tanılamayı okuma {#reading-a-diagnostic}

Her tanılama önem derecesini, kodu, iletiyi, birincil aralığı ve isteğe bağlı
ikincil aralıkları, notları ve yardım satırlarını bildirir:

```text
error[M402]: Hygiene violation for 'x': accidental capture of caller binding
  --> src/macros.vr:24:17
   |
24 |         let y = x + 1;
   |                 ^ resolves to caller's `x` without being spliced
   |
   = help: pass `x` as a parameter to the meta function and splice it with `$x`
```

`verum build` ve `verum check` tanılamaları stderr üzerinde insan tarafından
okunabilir biçimde işler (her iki komut da şu anda `--format json` bayrağını
kabul etmez). Makine tarafından okunabilir JSON tanılamaları LSP üzerinden
ve `verum lint --format json`, `verum test --format json`,
`verum bench --format json`, `verum audit --format json` ve
`verum verify --lsp-mode` gibi JSON çıktısını destekleyen komutlarda
kullanılabilir.

## Ayrıca bkz. {#see-also}

- **[Derleme modeli](./compilation-model)** — korumalı alan kuralları ve kaynak
  bütçeleri.
- **[Alıntılama ve hijyen](./quote-and-hygiene)** — kapsam kümeleri hijyeni ve
  `M400`–`M409`.
- **[Aşamalandırma](./staging)** — aşama aritmetiği ve `M006` / `M007` /
  `M405` / `M406`.
- **[Başvuru → meta fonksiyonlar](/tr/docs/reference/meta-functions)** —
  `E0410` ve `E0441`–`E0446`.
- **[stdlib → meta](/tr/docs/stdlib/meta)** — `CompileDiag` API başvurusu.
