---
sidebar_position: 2
title: Derleme Modeli
description: "Verum derleyicisinin metaprogramlamayı nasıl zamanladığı — çok geçişli mimari, meta korumalı alanı (sandbox), belirlenimlilik garantileri ve kaynak sınırları."
locale: "tr"
canonicalId: "language/meta/compilation-model"
canonicalSha256: "6a920236c2dfa04c"
slug: "/tr/docs/language/meta/compilation-model"
---

# Metaprogramlama derleme modeli {#the-metaprogramming-compilation-model}

Metaprogramlama, bir metin önişlemcisi olarak sonradan eklenmek yerine
Verum'un derleme ardışık düzeninin içine yerleştirilmiştir. Bu sayfa, derleme
zamanı kodunun **ne zaman** çalıştığını, korumalı alanın (sandbox) **nelere**
izin verip neleri yasakladığını ve her değerlendirmeyi **hangi** kaynak
sınırlarının koruduğunu açıklar.

## Hızlı Başlangıç {#quick-start}

Derleme zamanı değerlendirmesi sırasında hizalanmış bir yerleşim sabiti hesaplayın
ve aynı `@const` fonksiyonunu çalışma zamanında yeniden kullanın:

```verum
@const
fn align_up(size: Int, align: Int) -> Int {
    ((size + align - 1) / align) * align
}

const HEADER_ALIGNED: Int = align_up(20, 8);

fn main() {
    assert_eq(HEADER_ALIGNED, 24);
    assert_eq(align_up(16, 8), 16);
    print(f"meta-compilation ok: aligned={HEADER_ALIGNED}");
}
```

## Tavuk-yumurta sorunu {#the-chicken-and-egg-problem}

Naif bir tek geçişli ardışık düzende, ad çözümlemesi çalıştırılmadan önce
üretilen her öğenin var olmasını isterken; makro genişletmesi, genişletme
öncesinde bildirilen türlerin ve dosyalar arası öğelerin görünür olmasını ister.

Verum, genişletme veya anlamsal denetim çalıştırmadan önce tüm modüllerdeki
bildirimleri kaydeden **çok geçişli derleme modeli** ile bu çakışmayı önler.

### 1. Geçiş — Ayrıştırma + Kayıt {#pass-1-parse-register}

Cog içindeki kaynak dosyalar AST'lere ayrıştırılır ve meta-kayıt aşaması
(`crates/verum_compiler/src/phases/meta_registry_phase.rs`), herhangi bir
makro genişletmesi çalışmadan önce üst düzey bildirimleri tarar:

- `meta fn` bildirimlerini, `@derive_macro("Name")` işleyicilerini,
  `@tagged_literal("tag")` işleyicilerini, `@interpolation_handler("name")`
  işleyicilerini ve `@differentiable` bildirimlerini `MetaRegistry` ve
  `LiteralRegistry` içine kaydeder.
- Meta korumalı alanının yabancı fonksiyonlara derleme zamanı çağrılarını
  engelleyebilmesi için `extern` FFI bildirimlerini kaydeder.
- Meta fonksiyonlar arasındaki döngüsel bağımlılıkları denetler (`M005`).

1. Geçişin sonunda derleyici, dosya veya bildirim sırasından bağımsız olarak
kayıtlı tüm işleyicilerin dosyalar arası bir görünümüne sahip olur.

### 2. Geçiş — Makroları Genişletme {#pass-2-expand-macros}

1. Geçiş kayıtlarını kullanan `MacroExpansionPhase`
(`crates/verum_compiler/src/phases/macro_expansion.rs`,
`verum_compiler::api::compile_with_config` içine bağlanmıştır),
derleme zamanı yapılarını genişletir:

1. Yerleşik türetmeler sıradan `implement` blokları üretir (`verum_compiler::api::compile_with_config`
   işlevi 1. Geçişten önce `Clone`, `PartialEq`, `Eq`, `Hash`, `TypedRow` ve `MysqlTypedRow`
   için `expand_source_derives` işlevini çalıştırır; `MacroExpansionPhase` bu
   altısının yanında `Debug`, `Default`, `Serialize`, `Deserialize`, `Display`,
   `Error`, `Builder`, `ShellRender` ve `Command` türetmelerini kapsayan
   `DeriveRegistry::new()` yapısını kullanırken, `Ord` ise
   `pipeline/derive_inject.rs` içindeki proje ayrıştırma yolunda enjekte edilir).
2. Etiketli değişmezler (`LiteralKind::Tagged`) `LiteralRegistry` üzerinden
   ayrıştırılır ve doğrulanır.
3. `MetaLinter`, meta fonksiyonları güvensiz örüntüler (`@safe`/`@unsafe`)
   açısından analiz eder.
4. Alıntı eklemeleri (quote splices) hijyen sistemi altında genişletilir ve
   ardından kazara ad yakalamayı saptamak için ekleme sonrası hijyen denetimi
   yapılır.

:::note{title="Varsayılan CLI ardışık düzeni ile MacroExpansionPhase karşılaştırması"}

Varsayılan CLI `CompilationPipeline` (`verum check`, `verum run`,
`verum build`), etiketli değişmezler üzerinde `LiteralRegistry::parse_literal`
çağırmaz: `verum_fast_parser` yalnızca `json#` ve `sh#` için temel yapıyı
denetler, `verum_types` nominal etiket türlerini atar ve `verum_vbc` `sh#`
etiketini doğrudan `ShellCommand.new(...)` içine alçaltır. Kesin ardışık
düzen sınırı için **[Etiketli değişmezler](/tr/docs/language/tagged-literals)**
ve **[Değişmez işleyicileri](./literal-handlers)** sayfalarına bakın.

:::

### 3. Geçiş — Anlamsal Analiz {#pass-3-semantic-analysis}

Genişletmeden sonra, genişletilmiş AST üzerinde tür çıkarımı, iyileştirme
denetimi, CBGR analizi, bağlam denetimi ve doğrulama çalıştırılır. Hata
iletileri ve LSP tanılamaları, kaynak aralıkları (spans) özgün konumları
gösterecek şekilde genişletilmiş kod üzerinde çalışır.

### Uygulamada dosyalar arası çözümleme {#cross-file-resolution-in-practice}

```verum
// dosya: domain/user.vr
public type User is { id: Int, name: Text, email: Text };

// dosya: api/endpoints.vr
mount domain.user.User;

@derive(Clone, PartialEq, Hash)
public type UserRecord is {
    user: User,
    active: Bool,
};
```

1. Geçiş, 2. Geçiş öznitelikleri genişletmeden önce tüm modüllerdeki
bildirimleri kaydettiği için `UserRecord`'ın türetmeleri, el ile dosya
sıralaması veya ileriye dönük bildirim gerekmeden `User`'ı görür.

## Meta korumalı alanı (sandbox) {#the-meta-sandbox}

Bir `meta fn` derleyici içinde çalıştığı için kısıtlanmamış G/Ç, saatler,
rastgelelik veya alt süreçler yinelenebilir derlemeleri ve artımlı önbelleğe
almayı bozar. Verum; ayrıştırma, statik denetim ve değerlendirme boyunca
derleme zamanı yürütmesi üzerinde bir **korumalı alan (sandbox)** uygular.

### Korumalı alanın izin verdikleri {#what-the-sandbox-allows}

| Kategori | İzin verilen işlemler |
|----------|-----------------------|
| Saf hesaplama | Tüm aritmetik, mantık, denetim akışı, örüntü eşleme |
| Koleksiyonlar | `List`, `Map`, `Set`, `Text` |
| Alıntılama | `quote { ... }`, `QuoteBuilder`, `TokenStream` işleme |
| Yansıma (Reflection) | `TypeInfo`, `AstAccess`, `SourceMap`, `DepGraph`, `ProjectInfo`, `CodeSearch`, `Schema` |
| Tanılamalar | `CompileDiag.emit_error`, `emit_warning`, `emit_note`, `emit_help`, `diagnostic()` |
| Hijyen | `Hygiene.gensym`, `call_site`, `def_site`, `mixed_site`, `invocation_id`, `stage_unique_ident` |
| Derleme varlıkları | `BuildAssets.load`, `load_text`, `exists`, `list_dir`, `metadata` (proje kapsamlı salt okunur) |
| Önbelleğe alma | `MacroState.cache_get`, `cache_set`, `memo`, `depend_on_file`, `depend_on_type` |
| Koşut meta işi | İşlemciye (CPU) bağlı derleme zamanı işleri için `meta async fn` |

### Korumalı alanın yasakladıkları {#what-the-sandbox-forbids}

| Kategori | Yasaklanan işlemler | Hata kodu |
|----------|---------------------|-----------|
| Ağ G/Ç | Soketler, HTTP istemcileri, herhangi bir ağ çağrısı | `M306` |
| Kapsam dışı dosya G/Ç | Herhangi bir dosya sistemi yazma işlemi veya `BuildAssets` / proje kökü dışından herhangi bir okuma (`..` veya mutlak yollar) | `M306`, `M308` |
| Saat ve rastgelelik | Sistem saatleri, monoton zamanlayıcılar, rastgele sayı üreteçleri (RNG) | `M301` |
| Süreç başlatma ve FFI | Alt süreç yürütme ve `extern` FFI çağrıları | `M301` |
| `unsafe` blokları | Meta kodu içinde ham işaretçi / `unsafe` yapıları | `M307` |
| Değiştirilebilir geneller | Çağrılar arasında paylaşılan değiştirilebilir genel durum | `M301` |

Yasaklanan işlemler, statik olarak veya değerlendirme girişinde bir korumalı
alan tanılamasıyla (`M301`–`M308`) reddedilir.

### Belirlenimlilik garantileri {#determinism-guarantees}

1. **Girdiye bağlı çıktı.** Aynı kaynak belirteçleri (tokens) ve `BuildAssets`
   girdileri verildiğinde, bir meta fonksiyon her derlemede özdeş çıktı üretir.
2. **Önbelleğe alınabilir.** `MacroState.cache_get` / `cache_set` ve
   derleyicinin artımlı önbelleği, sonuçları girdi parmak izlerine göre
   anahtarlar.
3. **Yinelenebilir derlemeler.** Aynı cog'un farklı makinelerde derlenmesi
   özdeş VBC (Verum bayt kodu) çıktısı ve kanıt üstverisi üretir.
4. **Güvenli cog dağıtımı.** Tüketiciler, yazarın derleme makinesine
   güvenmeden kanıt taşıyan cog'ları doğrulayabilir.

### `BuildAssets` — proje kapsamlı salt okunur dosyalar {#buildassets-project-scoped-read-only-files}

Sürüm dosyalarını, şemaları veya statik şablonları yüklemek için `BuildAssets`
bağlamı kullanılır:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{BuildAssets, CompileDiag, Hygiene};

meta fn embed_version() -> TokenStream
    using [BuildAssets, CompileDiag, Hygiene]
{
    match BuildAssets.load_text("VERSION") {
        Result.Ok(v) => quote { const VERSION: Text = ${lift(v.trim())}; },
        Result.Err(e) => {
            CompileDiag.emit_error(
                f"failed to read VERSION: {e.message()}",
                Hygiene.call_site(),
            );
            TokenStream.empty()
        }
    }
}
```

`BuildAssets` tarafından uygulanan kurallar:

- Yollar proje köküne veya yapılandırılmış varlık dizinlerine göre çözümlenir;
  mutlak yollar ve `..` geçişleri engellenir (`M308`).
- Proje kökü dışına çözümlenen sembolik bağlantılar okunmadan önce reddedilir.
- Yazma API'si yoktur; meta fonksiyonlar dosya sistemini değiştiremez.
- Varlık okumaları bağımlılık izlemeyle (`MacroState.depend_on_file`) tümleşiktir.

## Meta eşzamansız fonksiyonlar {#meta-async-functions}

`meta async fn`, işlemciye bağlı koşut derleme zamanı işlerini destekler
(örneğin bağımsız türleri veya şemaları eşzamanlı olarak işlemek):

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{TypeInfo, AstAccess};

meta async fn generate_all(names: List<Text>) -> TokenStream
    using [TypeInfo, AstAccess]
{
    let mut out = TokenStream.empty();
    for name in names {
        let part = generate_one(name).await;
        out = out.append(part);
    }
    out
}
```

Korumalı alan kuralları `meta async fn` içinde de sıkı biçimde uygulanmaya
devam eder: çalışma zamanı G/Ç bağlamları (`Http`, `FileSystem`, `Database`)
derleme zamanında hiçbir zaman kapsam içinde değildir.

## Meta denetçisi (linter) {#the-meta-linter}

Sert korumalı alan denetimlerinin ötesinde `MetaLinter`
(`crates/verum_compiler/src/meta/linter/`), güvenlik ve emniyet tehlikelerine
karşı `meta fn` gövdelerini statik olarak analiz eder:

- **Güvenlik örüntüleri (hatalar):** SQL enjeksiyonu, komut enjeksiyonu, yol
  geçişi (path traversal), dinamik kod yürütme, güvensiz bellek erişimi, gizli
  G/Ç, genel durum değiştirme ve hassas veri ifşası.
- **Emniyet ve başarım uyarıları:** dış girdilerle kaçış karakteri eklenmemiş
  dize birleştirme veya biçimlendirme, denetlenmemiş tür dönüştürmeler, olası
  derleme zamanı panikleri (`panic` / `unwrap`), sınırsız özyineleme veya
  döngüler, çalışma zamanı API erişimi, belirlenimli olmayan işlemler ve yüksek
  döngüsel karmaşıklık (cyclomatic complexity).
- **Güvenlik ek açıklamaları:** `@safe` ile işaretlenmiş bir `meta fn`,
  herhangi bir güvensiz örüntü saptanırsa denetimden (linting) kalır;
  işaretlenmemiş bir fonksiyonda güvensiz örüntüler saptanırsa uyarı verilir
  ve otomatik olarak `@unsafe` işaretlenir.

Tam tanılama kataloğu için [Tanılamalar](./error-codes) sayfasına bakın.

## Derleme zamanı kaynak sınırları {#compilation-time-resource-limits}

Her meta çağrısı, `ResourceLimiter`
(`crates/verum_compiler/src/meta/sandbox/resource_limits.rs`) tarafından
uygulanan açık kaynak sınırları altında yürütülür:

| Kaynak | Korumalı alan varsayılanı | Kısıtlayıcı profil | İzin verici profil | Hata kodu |
|--------|---------------------------|--------------------|--------------------|-----------|
| Döngü yinelemeleri | `1_000_000` | `10_000` | `100_000_000` | `M304` |
| Özyineleme derinliği | `1_000` (`core.meta` içinde `DEFAULT_RECURSION_LIMIT = 256`) | `100` | `10_000` | `M303` |
| Bellek ayırma | `100 MB` (`core.meta` içinde `DEFAULT_MEMORY_LIMIT = 64 MB`) | `10 MB` | `1 GB` | `M302` |
| Yürütme zaman aşımı | `30_000 ms` (30 sn) | `5_000 ms` (5 sn) | `300_000 ms` (5 dk) | `M305` |

Bir `meta fn`, etkin sınırlarını derleme zamanında `MetaRuntime`
(`MetaRuntime.recursion_limit()`, `iteration_limit()`, `memory_limit()`,
`timeout_ms()`) aracılığıyla veya aşama başına `StageInfo`
(`stage_recursion_limit()`, `stage_iteration_limit()`, `stage_memory_limit()`,
`stage_timeout_ms()`) aracılığıyla inceleyebilir.

Bir makro kaynak bütçesine yaklaştığında, daha yüksek sınırlara güvenmek yerine
yinelenen alt hesaplamaları `MacroState.memo` / `MacroState.cache_set` ile
önbelleğe alın.

## Gözlemlenebilirlik {#observability}

`CompileDiag` üzerinden yayılan derleme zamanı tanılamaları doğrudan
`verum build`, `verum check` ve LSP içinde görünür; `MetaBench` ise meta kodu
içinde derleme zamanı zamanlayıcılarını ve bellek sayaçlarını sunar. Genişletilmiş
kaynağı dökümlemek için ayrılmış bir CLI bayrağı (örneğin `--show-expansions`)
şu anda `verum build` veya `verum check` üzerinde uygulanmamıştır.

## Ayrıca bkz. {#see-also}

- **[Makro türleri](./macro-kinds)** — türetme, öznitelik, fonksiyon benzeri
  ve bildirimsel biçimler.
- **[Alıntılama ve hijyen](./quote-and-hygiene)** — `quote { ... }`,
  `QuoteBuilder` ve kapsam kümeleri hijyeni.
- **[Aşamalandırma](./staging)** — N-aşamalı alıntılama, `lift` ve aşamalar
  arası referanslar.
- **[Belirteç akışı API'si](./token-api)** — `TokenStream`, `Token`,
  `Literal` ve `MetaSpan`.
- **[Tanılamalar](./error-codes)** — meta alt sistemi tarafından yayılan her
  `M0xx`–`M6xx`, `E0410`, `E0441`–`E0446` ve `W04xx` kodu.
