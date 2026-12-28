---
sidebar_position: 2
title: Derleme Hattı
description: "Verum'un VBC öncelikli derleyicisinin uçtan uca aşamaları — doğrudan AST'ye ayrıştırma, meta kaydı, doğrulama, anlamsal analiz, VBC alçaltma, tekbiçimlendirme, yürütme ve bağlama."
locale: "tr"
canonicalId: "architecture/compilation-pipeline"
canonicalSha256: "7c64b6fb07dd72ae"
slug: "/tr/docs/architecture/compilation-pipeline"
---

# Derleme Hattı {#compilation-pipeline}

Derleyici **VBC öncelikli bir mimariye** sahiptir: her program
VBC (Verum bayt kodu) biçimine alçaltılır ve VBC ya yorumlanır (Katman 0)
ya da LLVM aracılığıyla yerel koda derlenir (Katman 1). Orkestrasyon
`verum_compiler::pipeline::CompilationPipeline` içinde yer alır.

## Hızlı başlangıç {#quick-start}

Her derleme hattı aşamasının — ayrıştırma, çözümleme, tür denetimi, doğrulama, VBC alçaltma ve yürütme — uçtan uca çalışması için iyileştirme türü içeren tek dosyalık bir modülü derleyip çalıştırın:

```verum
/// Single-file target exercising all compiler phases: lex, parse, resolve, typecheck, verify, lower, execute.
type NonZero is Int{!= 0};

fn checked_div(a: Int, b: NonZero) -> Int {
    a / b
}

fn main() {
    let q = checked_div(84, 2);
    assert_eq(q, 42);
    print(f"compilation-pipeline ok: 84 / 2 = {q}");
}
```

## Aşamaya göre hata ayıklama {#debugging-by-phase}

| Hata belirtisi | Derleme hattı aşaması | Sorumlu sandık (crate) | Tanılama komutu / bayrağı |
|---|---|---|---|
| Sözdizimi / beklenmeyen belirteç / ayrılmış sözcük (`E071`) | Aşama 1 (Sözlüksel ve Ayrıştırma) | `verum_lexer`, `verum_fast_parser` | `verum check --parse-only` |
| Bilinmeyen `@macro`, meta değerlendirmesi veya etiketli sabit | Aşamalar 2–3 (Meta) | `verum_compiler::meta` | `verum check` + `CompileDiag` |
| İyileştirme / `requires` / `ensures` hatası (`E500`) | Aşama 3a (Doğrulama) | `verum_verification`, `verum_smt` | `verum verify --dump-smt <DIR>` / `--profile-obligation` |
| Tür uyuşmazlığı (`E400`), protokol (`E405`) veya ödünç alma (`E312`) | Aşama 4 (Anlamsal) | `verum_types`, `verum_cbgr` | `verum check` / `verum explain E####` |
| `&checked T` kaçış hatası (`E310`) veya beklenmeyen CBGR denetimi | Aşama 4 (CBGR kaçış) | `verum_cbgr` | `verum analyze --escape` |
| Tanımsız bağlam (`E605`) veya `Send`/`Sync` reddi | Aşamalar 4b–4c | `verum_types` | `verum check` |
| VBC alçaltma / yorumlayıcı tuzağı veya AOT LLVM kod üretimi | Aşamalar 5–7 (Arka Uç) | `verum_vbc`, `verum_codegen` | `verum run --interp` vs `verum build --timings` |

## Üst düzey yapı {#high-level-shape}

```mermaid
flowchart TD
    SRC[["Kaynak (.vr)"]]

    subgraph FE["ÖN UÇ · aşamalar 0–4"]
        direction TB
        F0["0 · stdlib hazırlığı<br/><i>gömülü VBC, derlemeler arasında önbellekli</i>"]
        F1["1 · sözlüksel çözümleme → ayrıştırma<br/><i>verum_fast_parser</i>"]
        F2["2 · meta kayıt defteri + AST kaydı"]
        F29["2.9 · güvenlik kapısı<br/><i>[safety] unsafe/ffi/yetenek</i>"]
        F3["3 · makro genişletme + değişmez işleme"]
        F3A["3a · sözleşme doğrulaması (SMT)"]
        F3B["3b · güvenlik kapısı yeniden denetimi"]
        F4["4 · anlamsal analiz<br/><i>tür çıkarımı · CBGR</i>"]
        F4A["4a · otomatik türevleme derlemesi"]
        F4B["4b · bağlam sistemi doğrulaması"]
        F4C["4c · Send/Sync doğrulaması"]
        F4D["4d · bağımlılık analizi"]
        F4E["4e · FFI sınırı doğrulaması"]
        F0 --> F1 --> F2 --> F29 --> F3 --> F3A --> F3B --> F4 --> F4A --> F4B --> F4C --> F4D --> F4E
    end

    subgraph BE["VBC ARKA UÇ · aşamalar 5–7"]
        direction TB
        B5["5 · VBC kod üretimi<br/><i>verum_vbc::codegen</i>"]
        B6["6 · VBC tekbiçimlendirmesi"]
        B7{{"7 · yürütme (iki kip)"}}
        B7A["Yorumlayıcı<br/><i>verum_vbc::interpreter</i>"]
        B7B["AOT<br/><i>VBC → LLVM IR → yerel<br/>VBC → MLIR → GPU</i>"]
        B75["7.5 · son bağlama (yalnızca AOT)"]
        B5 --> B6 --> B7
        B7 --> B7A
        B7 --> B7B
        B7B --> B75
    end

    OUT[["Çalıştırılabilir dosya (AOT) / yorumlanmış sonuç"]]

    SRC --> FE
    FE -- "TypedAST" --> BE
    BE --> OUT
```

## Aşama haritası {#phase-map}

| # | Aşama | Paralel mi? | Temel dosyalar |
|---|---|---|---|
| 0   | Standart kütüphane hazırlığı           | derleme başına bir kez | `phases/phase0_stdlib.rs` |
| 1   | Sözlüksel çözümleme ve ayrıştırma      | dosya başına           | `verum_lexer`, `verum_fast_parser` |
| 2   | Meta kayıt defteri ve AST kaydı        | sıralı                 | `phases/meta_registry_phase.rs` |
| 2.9 | Güvenlik kapısı                        | modül başına           | `phases/safety_gate.rs` — `[safety]` yapılandırmasına göre `unsafe` / `@ffi` kullanımını reddeder |
| 3   | Makro genişletme ve değişmez işleme    | sıralı                 | `phases/macro_expansion.rs` |
| 3a  | Sözleşme doğrulaması (SMT)             | yükümlülük başına      | `phases/contract_verification.rs` (+ `contract_verification_diagnostics.rs`) |
| 3b  | Güvenlik kapısı yeniden denetimi       | modül başına           | 2.9 ile aynı kapı, derinlemesine savunma için `phase_type_check` içinde yeniden çalıştırılır |
| 4   | Anlamsal analiz (türler + CBGR)        | modül başına           | `verum_types::infer`, `phases/semantic_analysis.rs` |
| 4 (ATS-V) | Mimari tür denetimi              | modül başına           | `pipeline/ats_v_phase.rs` (`CompilationPipeline::phase_ats_v`) — `@arch_module(...)` bildirimlerini `verum_kernel::arch_phase` aracılığıyla denetler |
| 4a  | Otomatik türevleme derlemesi           | `@differentiable` başına | `phases/autodiff_compilation.rs` |
| 4b  | Bağlam sistemi doğrulaması             | işlev başına           | `phases/context_validation.rs` — `[context].enabled` ile kapılıdır |
| 4c  | Send/Sync doğrulaması                  | modül başına           | `phases/send_sync_validation.rs` |
| 4d  | Bağımlılık analizi                     | modül başına           | `phases/dependency_analysis.rs` — hedef profili zorunluluğu (`no_std` / `no_alloc`) |
| 4e  | FFI sınırı doğrulaması                 | modül başına           | `phases/ffi_boundary.rs` — `[safety].ffi` ile kapılıdır |
| 4f  | Giriş noktası algılama                 | derleme başına bir kez | `phases/entry_detection.rs` — `fn main` veya betik sarmalayıcısını seçer |
| 4g  | Doğrulanmış sözleşme kaydı             | derleme başına bir kez | `phases/verified_contract.rs` (kanıt tarafı için + `phases/proof_verification.rs` / `proof_erasure.rs`) |
| 4h  | Köprü kapama denetimi                  | köprü başına           | `phases/bridge_discharge_check.rs` — Diakrisis IOU aksiyomlarını kapatır |
| 5   | VBC kod üretimi                        | işlev başına           | `phases/vbc_codegen.rs`, `verum_vbc::codegen` |
| 5a  | CFG oluşturma                          | işlev başına           | `phases/cfg_constructor.rs` (yalnızca doğrulama yolu) |
| 5b  | Temsilci (delegate) genişletme         | işlev başına           | `phases/delegate_expansion.rs` (derleme yolu) |
| 6   | VBC tekbiçimlendirmesi (monomorphization) | özelleştirme başına | `phases/vbc_mono.rs` |
| 6a  | Eniyileme (doğrulama yolu)             | işlev başına           | `phases/mir_lowering.rs` MIR üzerinde `phases/optimization.rs` — sınır eleme / CBGR eleme / SMT-VC yükümlülükleri burada yer alır, ana yolda DEĞİLDİR |
| 6b  | Doğrulama aşaması                      | yükümlülük başına      | `phases/verification_phase.rs` — kademeli doğrulama gradyanını + yetenek yönlendirici dağıtımını sürer |
| 7   | Yürütme — Katman 0 (yorumlama)         | hedef başına           | `CompilationPipeline::phase_interpret` (`pipeline/interpreter.rs`) |
| 7   | Yürütme — Katman 1 (AOT)               | hedef başına           | `CompilationPipeline::run_native_compilation` (`pipeline/interpreter.rs`), `phases/codegen_tiers.rs` |
| 7.5 | Son bağlama                            | sıralı                 | `phases/linking.rs` + gömülü LLD |

:::note{title="MIR ana hatta *yer almaz*"}
Derleyici MIR altyapısını içerir, ancak yalnızca **doğrulama** ve
**ileri eniyileme** alt sistemleri (SMT yükümlülük üretimi,
iyileştirme türü farkındalıklı sınır eleme) tarafından kullanılır. Ana
derleme yolu **TypedAST → VBC → yürütme** sırasını izler, hiçbir zaman
MIR üzerinden geçmez.
:::

## Aşama 0 — Standart kütüphane hazırlığı {#phase-0-stdlib-preparation}

Normal derleme, tür denetimi için gömülü standart kütüphane üstverisini
ve kod üretimi için önceden derlenmiş bir VBC arşivini kullanır. Arşiv
tabanlı eksiksiz modül kayıt defterleri derleyici süreci içinde yeniden
kullanılabilir; tek bir içe aktarma kapanışıyla sınırlandırılmış bir
kayıt defteri eksiksiz olarak önbelleğe alınmaz.

Açıkça seçilmiş bir standart kütüphane kaynak ağacı mevcut derleme
oturumunda ayrıştırılır ve kaydedilir; böylece kaynak dosya kimlikleri
korunur. `verum check`, VBC üretmeden veya yürütmeden standart
kütüphane bildirimlerini yükler ve türleri denetler.

## Aşama 1 — Sözlüksel çözümleme ve ayrıştırma {#phase-1-lexical-parsing}

- O(1) sınırlı yığın çerçevelerine sahip, bağımlılıksız elle yazılmış yerel
  tarayıcı olan `verum_lexer` ile simgeleme (tokenisation).
- `verum_fast_parser` üzerinden doğrudan derleyici AST'sine (`verum_ast::Module`)
  öngörülü özyinelemeli iniş (recursive-descent) ayrıştırması.
- Giriş noktası keşfi (`main`, `@test`, `@bench`).

Dosya düzeyinde ayrıştırma çekirdekler arasında paralelleştirilir.

:::note{title="Derleme yolu AST'si ve IDE kayıpsız sözdizimi ağacı"}
`verum_fast_parser` doğrudan derleyici AST'sine ayrıştırır ve kayıpsız
bir kırmızı-yeşil sözdizimi ağacı **oluşturmaz**. Kayıpsız, artımlı
kırmızı-yeşil ağaçlar (`LosslessParser` ve `IncrementalDocument`
aracılığıyla `verum_parser` / `verum_syntax`) yalnızca IDE/LSP içindir
(`verum_lsp`) ve derleme hattının bir parçası değildir.
:::

## Aşama 2 — Meta kayıt defteri ve AST kaydı {#phase-2-meta-registry-ast-registration}

Her `@derive`, etiketli değişmez işleyicisi, `@verify` özniteliği ve
kullanıcı tanımlı `meta fn` küresel bir `MetaRegistry` içine kaydedilir.
Bu, Aşama 3'ü sıradan bağımsız hâle getirir — bir makro aynı dosyada
daha sonra tanımlanan bir türe başvurabilir.

İfade konumundaki yerleşik `@name(...)` meta-işlevleri, her bir adın
argüman sayısını, konum başına argüman beklentisini ve gerçeklenim
durumunu kaydeden tek yetkili `verum_ast::meta_fn` kayıt defterine
karşı doğrulanır. Ayrıştırıcı (`verum_fast_parser`), tür denetleyicisi
(`verum_types`) ve VBC kod üreticisi (`verum_vbc`) aynı tabloya
başvurur; bildirim öznitelikleri ayrı olarak doğrulanır. Durumu
`Unimplemented` olan ayrılmış bir meta-işlev, türlendirilmek veya
sessizce alçaltılmak yerine çağrı noktasında reddedilir.

## Aşama 3 — Makro genişletme ve değişmez işleme {#phase-3-macro-expansion-literal-processing}

- Yordamsal makrolar (`@derive`, `meta fn` / `meta name(...)`,
  `@derive_macro`, `@tagged_literal` ve `@interpolation_handler`).
- Etiketli değişmez ayrıştırması (`json#`, `sh#`, `sql#`, `rx#`, `url#`, …).
  Varsayılan CLI hattında `json#` ve `sh#` ayrıştırma zamanı yapısal
  denetimlerinden geçer ve `sh#` otomatik kabuk argümanı kaçışıyla alçaltılır;
  diğer etiketler otomatik hat reddi yerine açık derleme zamanı işleyicileri
  veya kütüphane düzeyi ayrıştırıcılar gerektirir (bkz.
  **[etiketli değişmezler](/tr/docs/language/tagged-literals)**).
- `quote` / splice / `lift` hijyen zorlaması (bkz.
  **[meta programlama](/tr/docs/language/meta/quote-and-hygiene)**).

Sözleşme değişmezleri (`contract#"..."`) burada ayrıştırılır ve Aşama 3a'da
doğrulanır.

## Aşama 3a — Sözleşme doğrulaması {#phase-3a-contract-verification}

```
contract#"""ensures result >= 0"""  →  SMT-LIB yükümlülüğü  →  çözücü  →  doğrulandı
```

- `contract#` değişmezlerinden sözleşme yükümlülüklerini toplar.
- `verum_smt::expr_to_smtlib` aracılığıyla SMT-LIB biçimine çevirir.
- İşlevin `@verify(...)` kipine göre tek bir çözücüye veya portföy
  yürütücüsüne gönderir.
- İhlal durumunda karşıt örnekle derlemeyi başarısız kılar.

Bu aşama Aşama 3 ile Aşama 4 arasında çalışır; çünkü bir sözleşmenin
kanıtı Aşama 2'de kaydedilen yansıtılmış yüklemlere başvurabilir, ancak
tür denetleyicisi ek açıklamalı işlevi görmeden önce kapatılmalıdır.

## Aşama 4 — Anlamsal analiz {#phase-4-semantic-analysis}

Standart kütüphane kabulü ve ortak derleyici API'si sıralı bir kaynak
denetimi çalışan yürütücüsünü paylaşır. Denetim başlamadan önce eksiksiz
bildirim grafiği kaydedilir. Her kaynak sahibi kendi çıkarım ve çözücü
durumunu alır; çalışanlar çıkarılmış bağlamaları değil bildirim
grafiğini paylaşır. Bağımsız modül başarısızlıkları, denetim birden fazla
çalışan kullandığında bile kaynak sırasında toplanır.

Gömme çağırıcıları `CommonPipelineConfig.source_threads` değerini sıfır
olmayan bir çalışan sınırıyla yapılandırır. Varsayılanı birdir; bu da
bir konak uygulamanın eşzamanlı derleme isteklerini koordine etmesine
olanak tanır. Standart kütüphane üretimi `verum stdlib precompile --threads N`
komutunu kullanır. Bu denetimler kaynak denetimini paralelleştirir; VBC
alçaltma ve arşiv yayını sıralı kalır. Çalışan izleri çağırıcının izleme
abonesini korur ve kaynak modülü adlandırır.

- **Çift yönlü çıkarım** (`verum_types::infer`).
- **İyileştirme türleri (refinement types)** — mümkün olan yerlerde
  akış analiziyle daraltılır; çözümlenemeyen yüklemler bu aşamada SMT
  yükümlülüklerine dönüşür. `DependentVerifier`, kendi başına sonraki
  bir aşama olarak değil, anlamsal analizin bir alt adımı olarak burada
  çalışır.
- **Bağlam yan tümceleri** — `using [...]` çözümlenir; yetenek alt
  türlemesi denetlenir.
- **CBGR analizi** — her `&T`, **[CBGR iç yapısı](/tr/docs/architecture/cbgr-internals#compile-time-analysis-suite)**
  bölümünde belgelenen çok modüllü referans analizi paketi aracılığıyla
  bir katman ek açıklaması (managed / checked / unsafe) alır.
- **Kübik köprü** — `Type.Eq` değerleri birleştirmeden (unification)
  önce `verum_types::cubical_bridge` aracılığıyla kübik terimlere
  çevrilir.

Sonraki aşamaları besleyen doğrulama sonuçları burada **Aşama 4
iyileştirme / DependentVerifier alt adımı** olarak üretilir; bu alt
adım, Aşama 3a sözleşme alt adımıyla birlikte SMT katmanından kapatılması
istenen her şeyi kapsar. Çözücü tarafı iç yapısı için bkz.
**[doğrulama hattı](/tr/docs/architecture/verification-pipeline)**.

## Aşama 4a — Otomatik türevleme derlemesi {#phase-4a-autodiff-compilation}

[Otomatik türevleme aşaması](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/autodiff_compilation.rs)
kaynak AST modüllerini okur, desteklenen `@differentiable` işlevler için
hesaplama grafikleri oluşturur ve türev işlevlerini AST bildirimleri
olarak üretir. Bu derleyici dönüşümü, yorumlayıcının skaler aritmetiği
çalışma zamanında kaydetmesinden ve MLIR GPU alçaltmasından ayrıdır.

API için [otomatik türevleme](/tr/docs/stdlib/math#layer-6-automatic-differentiation)
ve sınırlı çağrı davranışı için [yorumlayıcıda skaler gradyanlar](/tr/docs/stdlib/math#scalar-gradients-in-the-interpreter)
bölümlerine bakın. Bir yorumlayıcı gradyan sonucu, üretilen türev
eşlikçilerini veya yerel türevlemeyi doğrulamaz.

## Aşama 4b — Bağlam sistemi doğrulaması {#phase-4b-context-system-validation}

Her `using [...]` yan tümcesinin her çağrı yolunda eşleşen bir
`provide` ifadesine sahip olduğunu doğrular, yetenek zayıflatmayı
(capability attenuation) zorunlu kılar ve `!Context` negatif
kısıtlarıyla bildirilen yasaklı çalışma zamanı bağlamlarını (`!Network`
veya `!Database` gibi; derleme zamanı saflığı `pure fn` hesaplama
özellikleri üzerinden ayrı olarak denetlenir) reddeder.

Ayrıca `spawn` sınırını geçen değerler için Send/Sync zorlamasını
çalıştırır.

`extern "C"` / `ffi { ... }` sözleşmeleri burada doğrulanır — sınır
sözleşmeleri (`memory_effects`, `errors_via`, `@ownership`) bildirilen
imzayla tutarlı olmalıdır.

Aşama 4a ve 4b, Aşama 4'ün çekirdek tür denetiminden sonra paralel
olarak çalışır.

## Aşama 5 — VBC kod üretimi {#phase-5-vbc-code-generation}

`phases/vbc_codegen.rs`, TypedAST'yi işlev işlev VBC (Verum bayt kodu)
biçimine alçaltır. Programdaki her işlev — standart kütüphane dahil —
sonunda VBC'ye dönüşür.

- **İşlem kodları**: VBC yönerge kümesi (bkz. [VBC bayt kodu](/tr/docs/architecture/vbc-bytecode)).
- **CBGR işlem kodları**: Katman farkındalıklı alçaltma, Katman 0
  referansları için `Ref` / `RefMut`, Katman 1 (derleyici tarafından
  güvenli olduğu kanıtlanmış) için `RefChecked` ve Katman 2 için
  `RefUnsafe` üretir.
- **Kübik silme**: yol, aktarım ve tekdeğerlilik (univalence) terimleri
  özdeşlik / no-op olarak alçaltılır (kanıt silme varsayılan olarak
  `[codegen] proof_erasure = true` ile etkindir).

## Aşama 6 — VBC tekbiçimlendirmesi (monomorphization) {#phase-6-vbc-monomorphization}

Genel (generic) işlevler somut argüman türlerine göre özelleşir. Yinelenen
örneklemeler yapısal özetleme (structural hashing) ile tekilleştirilir ve
tekbiçimlendirme önbelleği (`[codegen] monomorphization_cache = true`)
artımlı derlemelerde özelleştirmeleri yeniden kullanır.

## Aşama 7 — Yürütme (iki katmanlı model) {#phase-7-execution-two-tier-model}

### Katman 0 — yorumlama {#tier-0-interpretation}

`phase_interpret`, VBC'yi tam güvenlik denetimleriyle doğrudan
çalıştırır. Tek dosyalı `verum run app.vr`, `verum run --interp`,
`verum test --interp`, `verum bench --interp`, varsayılan olarak
`@property` testleri, Verum Studio yürütmesi ve Aşama 2–4 içindeki
`meta fn` değerlendirmesi tarafından kullanılır.

### Katman 1 — AOT {#tier-1-aot}

`run_native_compilation`, `verum_codegen::llvm::VbcToLlvmLowering`
aracılığıyla VBC → LLVM IR alçaltmasını yapar, LLVM'nin eniyileme
hattını çalıştırır, nesne dosyalarını üretir ve aşağıdaki **Aşama 7.5
bağlamaya** devreder. `verum build`, `verum run --aot`, varsayılan
`verum test` ve `verum bench` çalıştırmaları veya `Verum.toml` içindeki
`[codegen] tier = "aot"` ile tetiklenir (proje yürütmesi için
varsayılan budur; bir projeyi yorumlayıcı üzerinden çalıştırmak için
`[codegen] tier = "interpret"` ayarlayın veya `--interp` bayrağını geçin;
açık CLI bayrakları bildirim ayarlarını geçersiz kılar).

:::note{title="LLVM öncesi çalışan bariyeri"}
LLVM, arka uç geçiş kayıt defterini işlev yerel statikleri aracılığıyla
tembel biçimde ilklendirir. Paralel aşama havuzu boyunca bu
ilklendirmenin yarış durumundan arınmış kalmasını sağlamak için, hat
herhangi bir çalışan başlatılmadan önce hedefi ana iş parçacığında
ilklendirir ve ardından kod üretiminden hemen önce bir dağıtma/toplama
(fan-out / fan-in) bariyeri uygular; böylece LLVM'ye dokunulduğu anda
her çalışan önceki aşamasını bitirmiş olur. Bu, tekrarlanan AOT
derlemelerini desteklenen her konakta belirlenimci tutar.
:::

### Çift yol: MLIR üzerinden GPU {#dual-path-gpu-via-mlir}

`@device(GPU)` ile ek açıklanmış (veya tensör işlemleri maliyet
eşiğini aştığında otomatik seçilen) işlevler bunun yerine
`verum_codegen::mlir::VbcToMlirGpuLowering` üzerinden geçer: VBC →
`verum.tensor` → `linalg` → `gpu` → PTX / HSACO / SPIR-V / Metal.
**MLIR yalnızca GPU için kullanılır** — CPU kodu her zaman LLVM
üzerinden geçer.

## Aşama 7.5 — Son bağlama (yalnızca AOT) {#phase-7-5-final-linking-aot-only}

Verum **gömülü LLD** içerir ve ayrıca derleyici sürücüsü bağlama
yollarına da sahiptir. Nihai bağımlılıklar seçilen yola ve hedef
girdilere bağlıdır.

- **AOT zero-libc sözleşmesi**: üretilen çalışma zamanı içsel
  işlemleri glibc, musl veya Windows CRT olmadan Linux/FreeBSD'de
  doğrudan sistem çağrıları, macOS'ta libSystem ve Windows'ta
  kernel32/ntdll kullanmalıdır. Mevcut çalışma zamanı ve bağlayıcı
  yollarının tümü bu gereksinimi karşılamamaktadır; gerçek çıktıyı
  denetleyin. Bkz. **[libc’siz mimari](/tr/docs/architecture/no-libc-architecture)**.
- **LLD çeşitleri**: ELF (Linux, FreeBSD), Mach-O (macOS), COFF
  (Windows).
- **LTO**: varsayılan olarak thin (`[linker]` / `[lto]` içinde
  yapılandırılabilir).
- **Hedefler**: x86_64, aarch64, riscv64, wasm32 ile `thumbv7em` ve
  `riscv32imac` gibi gömülü profiller.

## Paralelleştirme stratejisi {#parallelisation-strategy}

| Aşama | İş                           | Taneciklilik                         |
|-------|------------------------------|--------------------------------------|
| 0     | stdlib                       | derleme başına bir kez               |
| 1     | ayrıştırma                   | dosya başına                         |
| 2     | meta kayıt defteri           | sıralı                               |
| 3     | genişletme                   | sıralı                               |
| 3a    | sözleşme doğrulaması         | yükümlülük başına (SMT havuzu)       |
| 4     | anlamsal + CBGR              | modül başına                         |
| 4a    | otomatik türevleme           | `@differentiable` işlev başına       |
| 4b    | bağlam / ffi / Send-Sync     | işlev başına                         |
| 5     | VBC kod üretimi              | işlev başına                         |
| 6     | tekbiçimlendirme             | özelleştirme başına                  |
| 7     | yürütme (yorumlama veya AOT) | hedef başına                         |
| 7.5   | bağlama                      | sıralı (LTO tüm programı gerektirir) |

```mermaid
flowchart TD
    P0["Aşama 0 · stdlib<br/><i>bir kez</i>"]
    P1["Aşama 1 · ayrıştırma<br/><i>dosya başına</i>"]
    P2["Aşama 2 · meta kayıt defteri<br/><i>sıralı</i>"]
    P3["Aşama 3 · genişletme<br/><i>sıralı</i>"]
    P3A["Aşama 3a · sözleşme doğrulaması<br/><i>yükümlülük başına, SMT havuzu</i>"]
    P4["Aşama 4 · anlamsal + CBGR<br/><i>modül başına</i>"]
    P4A["4a · otomatik türevleme"]
    P4B["4b · bağlam / ffi / Send-Sync"]
    P5["Aşama 5 · VBC kod üretimi<br/><i>işlev başına</i>"]
    P6["Aşama 6 · tekbiçimlendirme<br/><i>özelleştirme başına</i>"]
    P7["Aşama 7 · yürütme<br/><i>hedef başına</i>"]
    P75["Aşama 7.5 · bağlama<br/><i>sıralı, tüm program</i>"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A
    P4 --> P4B
    P4A --> P5
    P4B --> P5
    P5 --> P6 --> P7 --> P75
```

## Artımlı derleme {#incremental-compilation}

Önbellek sınırları, geçersiz kılma anahtarları ve denetim komutları için
bkz. **[artımlı derleme](/tr/docs/architecture/incremental-compilation)**.
Her aşama, tek bir birleşik önbellek yerine kendi önbellek dizinini ve
geçerlilik denetimini kullanır:

- **Betik bayt kodu önbelleği** (`~/.verum/script-cache/`, `verum cache`
  ile yönetilir): derleyici ikili içerik özeti, kaynak baytları,
  bağımlılık kapanışı, derleme bayrakları ve bayt kodu şeması ile
  anahtarlanır.
- **Yerel AOT nesne önbelleği** (`target/aot-object-cache/`): derleyici
  ikili içerik özeti, kaynak içeriği, standart kütüphane girdileri,
  hedef ve alçaltma yapılandırması ile anahtarlanır; birleştirilmiş çok
  modüllü projeler, LTO veya canlı IR üretimi için atlanır.
- **SMT doğrulama önbelleği** (`.verum/verify-cache`, ayrıca `--closure-cache`
  için `target/.verum_cache/closure-hashes/`): kanonik SMT-LIB yükümlülük
  parmak izi ve çözücü sürüm demeti ile anahtarlanır.
- **Projeye yerel stdlib önbelleği** (`target/.verum-cache/core/`):
  kaynak ağacı stdlib girdilerine karşı derlerken yerel standart
  kütüphane üstverisini önbelleğe alır; normal derlemeler önceden
  derlenmiş arşivi gömer.
- **Linter özet önbelleği** (`target/lint-cache/`): `LintConfig` ve
  derleyici sürüm karma değerinin yanı sıra dosya başına kaynak yolu ve
  baytları ile anahtarlanır.

## Hat tanılamaları {#pipeline-diagnostics}

Örnek `verum build --timings` çıktı biçimi:

```bash
$ verum build --timings
phase 0   (stdlib)              0.20s  (cache hit)
phase 1   (parse)               0.25s
phase 2   (meta registry)       0.02s
phase 3   (expand)              0.14s
phase 3a  (contracts)           0.09s  (12 obligations, formal)
phase 4   (semantic + cbgr)     0.61s
phase 4a  (autodiff)            0.04s
phase 4b  (context/ffi)         0.02s
phase 5   (vbc codegen)         0.53s
phase 6   (monomorphization)    0.18s
phase 7   (aot: vbc → llvm)     2.11s
phase 7.5 (link)                0.32s
total                           4.51s
```

### Soğuk başlangıç — programınıza ait olmayan kısım {#cold-start-the-part-that-is-not-your-program}

Yukarıdaki aşama başına sayılar *sizin kodunuzun* maliyetidir. Bunlardan
ayrı olarak, her çağrı standart kütüphaneyi kullanılabilir kılmak için
sabit bir bedel öder: derleyici, tür denetimi üstverisi ve çağrı grafiği
diziniyle birlikte önceden derlenmiş bir bayt kodu arşivi sunar ve
kaynağınıza bakılmadan önce bunlar yüklenir.

Bu taban süre, dört satırlık bir programın neden dört satırlık bir
sürede derlenmediğini ve bir iş hacmi değerinin (büyük bir modülde
LOC/saniye) ile küçük bir programın duvar saati süresinin neden iki
farklı ölçüm olduğunu açıklar. İkisini de belirtin ve ayrı ayrı ölçün:
büyük bir girdi üzerinde iş hacmi, boş bir `main` üzerinde soğuk
başlangıç.

Önem sırasına göre bu tabanı değiştiren etkenler:

* **Programınızın adlandırdıkları.** Yükleyici, modülünüzün başvurduğu
  adlardan çağrı grafiğini yürür ve yalnızca ulaştığı arşiv girdilerini
  çözer. Hiçbir şeye dokunmayan bir program bir avuç girdi yükler;
  `List` oluşturan bir program daha fazlasını yükler; `mount core.*`
  çok büyük bir kısmını yükler (bkz. [modüller](/tr/docs/language/modules)).
* **Çağrı grafiği dizini derleme zamanında önceden hesaplanır** ve bayt
  olarak okunur, dolayısıyla her çağrıda yeniden oluşturulmaz.
* **Tür denetimi üstverisi dosya başına değil, ilk kullanımda çözülür.**

Yavaş bir derlemeyi iyileştirmeye çalışıyorsanız, eniyilemeden önce
ikisini ayırın: tabanı görmek için boş bir `main` derleyin, ardından
gerçek modülünüzü derleyin. Sürenin çoğu boş olandan geliyorsa, çözüm
sizin kodunuzda değildir.

### Hata durumunda iz işaretleri {#breadcrumbs-on-failure}

Her aşama bir RAII iz işareti (`verum_error::breadcrumb`) iter; böylece
hat panikle sonlanırsa veya ölümcül bir sinyalle çökerse,
`~/.verum/crashes/` altında üretilen rapor o anda çalışmakta olan son
aşamayı ve aşamaya özgü bağlamı (derlenen dosya, modül adı vb.) belirtir.
Rapor düzeni ve `verum diagnose` iş akışı için bkz.
**[Araçlar → Çökme tanılamaları](/tr/docs/tooling/diagnostics)**.

## Ayrıca bkz. {#see-also}

- **[Doğrulama hattı](/tr/docs/architecture/verification-pipeline)**
  — Aşama 3a / Aşama 4 SMT iç yapısı.
- **[Artımlı derleme](/tr/docs/architecture/incremental-compilation)**
  — parmak izi alma, önbellek stratejisi, başarım.
- **[Yürütme ortamı (θ+)](/tr/docs/architecture/execution-environment)**
  — bellek / yetenekler / kurtarma / eşzamanlılığın çalışma zamanında
  nasıl birleştiği.
- **[VBC bayt kodu](/tr/docs/architecture/vbc-bytecode)** — Aşama 5
  çıktısı.
- **[Çalışma zamanı katmanları](/tr/docs/architecture/runtime-tiers)** —
  Aşama 7'nin içine yürüttüğü Katman 0 / Katman 1 modeli.
- **[Kod üretimi](/tr/docs/architecture/codegen)** — Aşama 7 AOT
  arkasındaki LLVM / MLIR ayrıntıları.
