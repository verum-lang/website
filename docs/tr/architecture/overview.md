---
sidebar_position: 1
title: Mimariye Genel Bakış
description: "Verum derleyicisinin katmanlı mimarisi — VBC (Verum bayt kodu) öncelikli yapı, yetenek yönlendirmeli SMT ve «katman» sözcüğünün birbirinden ayrı tutulan iki anlamı."
locale: "tr"
canonicalId: "architecture/overview"
canonicalSha256: "ab425ce41984bd90"
slug: "/tr/docs/architecture/overview"
---

# Mimariye Genel Bakış {#architecture-overview}

Verum, **VBC (Verum bayt kodu) öncelikli** bir derleyicidir: her program
Verum Bayt Koduna (VBC) indirgenir ve VBC **iki üretim yürütme katmanı**
üzerinden yürütülür — **Katman 0 VBC yorumlayıcısı** veya **Katman 1 LLVM
AOT yerel kodu**. Eşlik eden bir **MLIR AOT** yolu ise `@device(gpu)`
çekirdeklerini önceden derleyerek son yürütülebilir dosyanın içine gömülen
GPU ikililerine dönüştürür. Etkileşimli geliştirme ve sıcak yeniden yükleme
(hot-reload) için deneysel JIT giriş noktaları (`verum_compiler::pipeline`
içindeki `CompilationMode::Jit` ve `CompilationMode::MlirJit` arkasına
yerleştirilmiş `execute_llvm_jit` ve `run_mlir_jit`) mevcuttur, ancak JIT
bir üretim yürütme katmanı değildir.

**Bu kod tabanında «katman» (tier) iki farklı anlama gelir ve bunları
birbirine karıştırmak bu sayfanın en sık yapılan yanlış okumasıdır.**
Yürütme katmanları Katman 0 (VBC yorumlayıcısı) ve Katman 1'dir (LLVM
AOT yerel derleyicisi). CBGR (yetki tabanlı nesil referansları) katmanları
ise üç referans türüdür — `&T` (çalışma zamanında denetlenir), `&checked T`
ve `&unsafe T` (AOT altında sıfır referans çözme denetimi yükü) — ve
`verum_vbc` içindeki `CbgrTier::Tier0/1/2` bunları adlandırır. Derleyici,
beş katman halinde düzenlenmiş 43 üyeli bir Rust çalışma alanıdır; buna ek
olarak tür sistemi ile SMT arka ucu arasında döngüsel bir bağımlılık
oluşmasını önlemek amacıyla paylaşılan protokol türü tanımlarından oluşan
ince bir Katman 1.5 bulunur.

## Hızlı başlangıç {#quick-start}

Tam derleyici yığınından — sözlüksel çözümleyici, ayrıştırıcı, iyileştirme tür denetleyicisi, CBGR ödünç alma denetimi ve VBC yürütmesi — geçen kısa ve kendi kendine yeten bir programı çalıştırın:

```verum
/// Compact end-to-end sample exercising parser, type checker, refinement, CBGR borrow, and VBC interpreter.
type Score is Int{>= 0 && <= 100};

fn average_score(scores: &List<Score>) -> Int {
    if scores.is_empty() { return 0; }
    let mut sum = 0;
    for s in scores {
        sum = sum + *s;
    }
    sum / scores.len()
}

fn main() {
    let scores: List<Score> = [80, 90, 100];
    let avg = average_score(&scores);
    assert_eq(avg, 90);
    print(f"pipeline overview avg={avg}");
}
```

## Okuma yolları {#reading-paths}

Burada bulunma nedeninize bağlı olarak:

- **Yalnızca Verum kullanmak mı istiyorsunuz?** Bu bölümü atlayın.
  [language/overview](/tr/docs/language/overview) sayfasına gidin.
- **İç yapıyı mı merak ediyorsunuz?** Bu sayfayı, ardından
  [derleme ardışık düzeni](/tr/docs/architecture/compilation-pipeline)
  sayfasını, sonra da [VBC bayt kodu](/tr/docs/architecture/vbc-bytecode)
  sayfasını okuyun.
- **Derleyiciye katkıda mı bulunuyorsunuz?** Bu sayfayı, ardından
  [crate haritası](/tr/docs/architecture/crate-map) sayfasını, sonra da
  dokunduğunuz alana karşılık gelen crate'i okuyun.
- **Bir derleyici sorununu mu ayıklıyorsunuz?**
  [crate haritası](/tr/docs/architecture/crate-map) içinde olası crate'i
  bulun ve `Key files` sütununu izleyin.
- **Bir araç mı yazıyorsunuz (fuzzer, linter, çevirmen)?**
  [VBC bayt kodu](/tr/docs/architecture/vbc-bytecode) sayfasını okuyun —
  VBC kararlı ara temsildir.

## Büyük resim {#the-big-picture}

```mermaid
flowchart TD
    SRC[["Kaynak (.vr)"]]

    subgraph L0["Katman 0 — Temel"]
        L0A["verum_common · verum_error"]
    end

    subgraph L1["Katman 1 — Ayrıştırma"]
        L1A["Derleme yolu: verum_lexer (yerel tarayıcı) → verum_fast_parser → verum_ast"]
        L1B["IDE yolu: verum_parser · verum_syntax (kayıpsız kırmızı-yeşil ağaç)"]
    end

    subgraph L15["Katman 1.5 — Paylaşılan protokol türleri"]
        L15A["verum_protocol_types<br/>paylaşılan tür tanımları (mantık yok)"]
    end

    subgraph L2["Katman 2 — Tür sistemi + doğrulama"]
        L2A["verum_types<br/>infer · unify · refinement · cubical"]
        L2B["verum_cbgr<br/>referans analizi paketi (escape · NLL · Polonius · …)"]
        L2C["verum_smt<br/>yetenek yönlendirmeli SMT katmanı"]
        L2D["verum_verification<br/>VCGen · Hoare · taktikler"]
        L2E["verum_modules<br/>çözümleyici · tutarlılık · paralel yükleyici"]
        L2F["verum_proof · verum_kernel · verum_source_proof<br/>taşınabilir verum-native/1 denetleyicileri · LCF güvenilir çekirdek"]
        L2G["verum_core<br/>türlendirilmiş ardışık düzen ara temsili (IR)"]
    end

    subgraph L3["Katman 3 — Yürütme (VBC öncelikli)"]
        L3A["verum_vbc<br/>bayt kodu · Katman 0 yorumlayıcısı · kod üretimi"]
        L3B["verum_codegen<br/>Katman 1 LLVM AOT (CPU) · MLIR AOT (GPU)"]
    end

    subgraph L4["Katman 4 — Orkestrasyon ve araçlar"]
        L4A["verum_compiler<br/>ardışık düzen · türetmeler · hijyen"]
        L4B["verum_cli · verum_lsp · verum_dap"]
        L4C["verum_workbench<br/>Studio çalışma alanı · ajan araçları"]
        L4D["verum_stdlib_precompiler<br/>derleme zamanı standart kütüphane arşivi"]
    end

    OUT[["Yürütülebilir dosya / yorumlanmış sonuç"]]

    SRC --> L0 --> L1A --> L15 --> L2
    SRC -.-> L1B -.-> L4B
    L2 -- "türlendirilmiş IR" --> L3
    L3 --> L4 --> OUT
```

## Bir bakışta temel crate'ler {#key-crates-at-a-glance}

| Crate | Görev |
|-------|-------|
| `verum_common`         | Anlamsal tür ilkelleri (`List`, `Text`, `Map`, …) ve paylaşılan yerleşim sabitleri. |
| `verum_fast_parser`    | Ana özyinelemeli iniş (recursive-descent) ayrıştırıcısı — derleme yolunda doğrudan AST'ye. |
| `verum_ast`            | AST düğüm tanımları ve meta-fonksiyon kayıt defteri. |
| `verum_syntax`         | Biçimlendirici ve IDE için kayıpsız kırmızı-yeşil ağaç (derleme yolunda yer almaz). |
| `verum_protocol_types` | Paylaşılan protokol / GAT / CBGR yüklem türü tanımları (mantık içermez). |
| `verum_types`          | Çıkarım, birleştirme, iyileştirme türleri, kübik, bağımlı türler, kapsayıcılık, hesaplama özellikleri. |
| `verum_cbgr`           | Referans katmanı analiz paketi (kaçış analizi, NLL, Polonius, points-to, SMT-alias, …). |
| `verum_smt`            | Yetenek yönlendirmeli SMT katmanı — çözücü bağdaştırıcıları arasında çapraz doğrulamalı portföy yürütücüsü. |
| `verum_verification`   | Hoare mantığı, VCGen, taktik değerlendiricisi, bağımlı doğrulayıcı, sertifika yeniden oynatma. |
| `verum_proof`          | Bağımsız `#![forbid(unsafe_code)]` taşınabilir `verum-native/1` ikili ikame + NbE sertifika denetleyicileri. |
| `verum_kernel`         | `verum_proof` ile birlikte meta-denetleyici, aksiyomlar ve kanıtlayıcı dışa aktarıcılarını saran LCF tarzı güvenilir kanıt çekirdeği özü. |
| `verum_source_proof`   | Süreç dışı kaynak-kanıt detaylandırması ve sınırlı yeniden oynatma işçisi (`verum-source-replay`). |
| `verum_core`           | Türlendirilmiş ardışık düzen ara temsili — AST ile çekirdek arasındaki kararlı sözleşme. |
| `verum_modules`        | Modül çözümleme, tutarlılık, paralel yükleyici, cog çözümleyicisi. |
| `verum_vbc`            | Bayt kodu, yorumlayıcı (Katman 0), VBC kod üretimi, tektipleştirme (monomorphisation), arşiv biçimi. |
| `verum_codegen`        | LLVM AOT (CPU, Katman 1) + MLIR AOT (GPU) arka uçları. |
| `verum_compiler`       | Aşama orkestrasyonu, türetmeler, hijyen, gömülü standart kütüphane, artımlı derleyici. |
| `verum_lsp`            | LSP 3.17 sunucusu. |
| `verum_dap`            | Debug Adapter Protocol sunucusu. |
| `verum_workbench`      | Studio konağı, paylaşılan proje analizi ve gözden geçirilmiş ajan işlemleri. |
| `verum_cli`            | Komut satırı ön yüzü (`verum` ikilisi). |

Tablo birincil bileşenleri öne çıkarmaktadır. Destekleyici crate'ler şunları içerir:

- `verum_lexer`, `verum_ast_derive` ve `verum_stdlib_precompiler`;
- `verum_error` ve `verum_diagnostics` — hata ve tanılama türleri;
- `verum_parser` — `verum_lsp`, `vtest` ve tümleştirme testleri tarafından
  tüketilen kayıpsız, artımlı IDE ayrıştırıcısı (doğrudan `verum_fast_parser`
  üzerinden ilerleyen derleme yolunda yer almaz);
- `verum_test_support`, `verum_integration_tests`;
- `crates/llvm/` altındaki yedi ağaç-içi LLVM / MLIR bağlama crate'i
  (`verum_llvm{,_sys,_derive}`, `verum_mlir{,_sys,_macro}`,
  `verum_tblgen`) — proje `inkwell` veya `melior` kullanmaz;
- `verum_smt` arkasındaki iki iç SMT çözücü bağlama crate'i (`cvc5-sys`,
  `z3-src`);
- `vcs/` altındaki beş çalıştırıcı crate: `vtest`, `vbench`, `verum_vfuzz`
  (`vfuzz`), `isabelle_graph_import`, `meta_engines`.

Anahtar dosyalar ve giriş noktalarıyla birlikte tüm çalışma alanı crate
haritası için **[crate haritası](/tr/docs/architecture/crate-map)** sayfasına
bakın.

## Ardışık düzen özeti {#pipeline-summary}

```mermaid
flowchart TD
    P0["0 · standart kütüphane"]
    P1["1 · ayrıştırma (verum_fast_parser)"]
    P2["2 · meta kayıt defteri"]
    P3["3 · genişletme"]
    P3A["3a · sözleşmeler (SMT)"]
    P4["4 · anlamsal + CBGR"]
    P4A["4a · otomatik türev"]
    P4B["4b · bağlam"]
    P5["5 · VBC kod üretimi"]
    P6["6 · tektipleştirme"]
    P7["7 · yürütme<br/>Katman 0 yorumlayıcı · Katman 1 AOT"]
    P75["7.5 · bağlama (yalnızca AOT)"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A --> P4B --> P5 --> P6 --> P7 --> P75
```

MIR ana ardışık düzende **yer almaz** — yalnızca SMT doğrulayıcısına ve
ileri düzey eniyileme geçişlerine hizmet etmek için mevcuttur. Aşamaların tam
ayrıntısı için: **[derleme ardışık düzeni](/tr/docs/architecture/compilation-pipeline)**.

## Yetenek olgunluğu {#capability-maturity}

### Üretim {#production}

- Veri akışına duyarlı daraltma ile çift yönlü tür çıkarımı.
- SMT ile çözülen iyileştirme türleri. `@verify(...)`, üç düzeye —
  `runtime`, `static` ve `proof` — yansıyan 27 yazım biçimini kabul eder.
  `formal`, `thorough`, `certified`, `fast`, `synthesize`,
  `complexity_typed` ve üç `coherent_*` varyantının tümü `proof` düzeyine
  indirgenir; adlandırdıkları daha ince strateji, düzey tarafından değil, alt
  aşamada `VerifyStrategy` tarafından yönlendirilir
  (`verum_verification::level`, `VerificationLevel::from_annotation`).
- Bağımlı türler — Π, Σ, yol türleri, hesaplamalı tekdeğerlik (computational univalence).
- HoTT ilkelleri ve HIT'ler ile kübik normalleştirici.
- Yükümlülükleri teori imzasına göre sınıflandıran ve en uygun çözücü
  bağdaştırıcısını seçen yetenek yönlendirmeli SMT katmanı; yüksek güvenceli
  olarak işaretlenen yükümlülükler birden fazla bağdaştırıcı paralel
  çalıştırılarak çapraz doğrulanabilir.
- Gönderim tablosu (dispatch-table) tabanlı Katman 0 yorumlayıcısıyla
  VBC bayt kodu.
- Katman duyarlı CBGR indirgemesi (`Ref` / `RefChecked` / `RefUnsafe`) ve
  sıfır proje kaynaklı C/C++ ara katmanıyla doğrudan LLVM IR / `.ll`
  içsel modülleri içeren Katman 1 LLVM AOT kod üretimi.
- CBGR bellek güvenliği — referans başına katman kararlarını besleyen çok
  modüllü bir analiz paketi (kaçış analizi, NLL, Polonius, points-to,
  SMT-alias, sahiplik, yaşam süresi, eşzamanlılık, …).
- Modül sistemi: yedi görünürlük — `public`, `public(cog)`,
  `public(super)`, `public(in path)`, `internal`, `protected` ve varsayılan
  olarak özel (`verum_ast::decl::Visibility`) — ayrıca tutarlılık (yetim +
  örtüşme + özelleştirme), döngü kırma stratejisi sıralaması ve paralel
  yükleme.
- Yapılandırılmış eşzamanlılık: `async`, `await`, `spawn`, `nursery`, iş
  çalma (work-stealing) yürütücüsü.
- Derleyicinin saydığı kaynak türleri: `type affine T` (en fazla bir kez)
  ve `type linear T` (tam olarak bir kez). Tam olarak bir kez
  yükümlülüğü gövdenin sonunda olduğu gibi her `return` noktasında da
  denetlenir; bir fonksiyonun kendi parametreleri muaftır, çünkü bir
  parametre içeri taşınarak gelir ve kapsamının sonu yok edildiği yerdir.
- Tür olarak yetki zayıflatma (capability attenuation): `T with [Read]`
  gereken yere `T with [Read, Write]` geçirilebilir, ancak tersi
  geçirilemez (`error<E411>`). Kısıtlanmamış bir `T` her kısıtı karşılar —
  hiçbir kısıt bildirmediğinden onu geçirmek başlı başına bir zayıflatmadır.
  Buradaki «capability» (yetki) sözcüğünün, SMT çözücü teori
  yönlendirmesine atıfta bulunan «yetenek yönlendirmeli SMT» ifadesindeki
  kullanımdan ayrı olduğunu unutmayın.
- LSP 3.17 sunucusu, DAP hata ayıklama sunucusu, Studio çalışma alanı, REPL.
- Tüm proje yaşam döngüsünü kapsayan bir CLI (build, run, test, check,
  lint, fmt, audit, bench, doc, doctor, publish, …).

### Doğrulanmış {#validated}

- `@device(gpu)` tarafından tetiklenen MLIR GPU AOT yolu (`verum.tensor`
  → `linalg` → `gpu` → PTX / HSACO / SPIR-V / Metal).
- `verum-native/1` ikili ikame + NbE yeniden oynatmasına (`verum_proof`)
  sahip kanıt taşıyan VBC arşivleri. `verum export`, `typed-ir` ve `owl2-fs`
  biçimlerini destekler ve dış kanıt yardımcısı teorem dışa aktarımını
  başarısız-kapalı (fail-closed) olarak reddeder (`106` çıkış kodu);
  `verum audit --kernel-soundness` ve `--external-prover-replay` ise
  Lean, Coq, Isabelle (yapısal parça) ve Agda (envanter) için soyut
  38 kurallı çekirdek sağlamlığı şema kataloğunu dışa aktarır.
- `@differentiable` fonksiyonlar için otomatik türev (VJP) üretimi.
- Üretkenlik analizli eş-tümevarımlı (coinductive) türler.

### Deneysel {#experimental}

- Etkileşimli sıcak yeniden yükleme iş akışları için deneysel JIT yürütme
  kipleri (LLVM `ExecutionEngine` üzerinden `CompilationMode::Jit` ve MLIR
  `ExecutionEngine` üzerinden `CompilationMode::MlirJit`) — üretim yürütme
  katmanları değildir.
- MLIR üzerinden CPU yolu (üretim CPU arka ucu LLVM olmaya devam etmektedir).
- Niceleyici örnekleme ipuçlarıyla gelişmiş iyileştirme yansıması.
- `verum_verification` içinde ayrım mantığı (separation logic) uzantıları.

## Sistemin değişmezleri {#invariants-of-the-system}

Bu değişmezler her kod yolunda ve her aşamada geçerlidir. Bir istisna
bulursanız, bu neredeyse kesinlikle bir hatadır:

### 1. VBC tek ara temsildir {#1-vbc-is-the-single-intermediate}

Her kaynak program VBC'ye derlenir. Ne Katman 0 yorumlayıcısı ne de
Katman 1 LLVM AOT arka ucu bir programı yürütmek için doğrudan ham AST
tüketir. VBC'yi atlamak anlambilimi katmanlar arasında parçalayacaktır ve
yasaklanmış bir tasarım yönüdür.

### 2. Doğrulama merdivende yukarı doğru monotondur {#2-verification-is-monotone-up-the-ladder}

Bir fonksiyon `@verify(proof)` aşamasını geçerse her daha gevşek düzeyi
(`static`, `runtime`) de geçer. Bir düzeyi yükseltmek bir fonksiyonu
asla aniden geçerli yapmaz — yalnızca geçersiz yapabilir — böylece
çağırıcılar çağırdıkları fonksiyonların daha sıkı garantilerine
güvenebilirler.

Bu bir çalışma zamanı yeniden denetimi değil, bir tasarım özelliğidir.
`VerificationLevel` (`Runtime`, `Static`, `Proof`) `Ord` türetmez ve
ardışık düzendeki hiçbir şey çıkarımı doğrulamak için bir fonksiyonu daha
gevşek bir düzeyde yeniden çalıştırmaz. Düzeyler kurguları gereği iç içe
geçtiği — daha gevşek analizler aynı doğrulama koşulları üzerinde kesin
biçimde daha zayıf yükümlülükler olduğu — ve her doğrulama geçişi bu
monotonluğu koruduğu için geçerlidir.

### 3. CBGR indirgemeleri açıktır {#3-cbgr-demotions-are-explicit}

Derleyici, kaçış analizi başarılı olduğunda `&T` türünü sessizce
`&checked T` düzeyine **yükseltebilir (promote)**. Asla sessizce
**indiremez (demote)** — 2. katman `&unsafe T` her zaman kaynak düzeyinde
bir `unsafe` bloğu gerektirir.

`fn read(r: &unsafe Cell) -> Int { r.n }` işlevini derleyip bunu bir
`unsafe` bloğu dışında `read(&unsafe c)` biçiminde çağırmak reddedilir:

```text
error: unsafe reference requires unsafe block: `unsafe { &unsafe expr }`
```

### 4. Bağlamlar yayılır; asla örtük ortam değildir {#4-contexts-propagate-they-are-never-ambient}

Bir fonksiyonun `using [...]` tümceciği yetkilidir. Çağrılan bir
fonksiyon, çağırıcının sağlamadığı bir bağlamı edinemez. Başlatılan
(spawn edilen) bir görev varsayılan olarak üst görevin bağlam yığınını
devralırken, açık yönlendirme (`spawn using [...]`) diğer her şeyi
düşürür.

### 5. Gizli bellek ayırma yoktur {#5-no-hidden-allocation}

Tekil bir sahip için `Heap.new(value)` ve referans sayımlı bir sahip için
`Shared.new(value)` kullanın. Koleksiyonlar `with_capacity(n)` ile yer
ayırabilir. Arena havuzları kendi bellek ayırma API'lerini sunar.

### 6. Kapsayıcılık karar verilebildiği yerde denetlenir {#6-exhaustiveness-is-checked-where-it-can-be-decided}

Hiçbir kolunda koruma (guard) bulunmayan, bir varyant türü veya `Bool`
üzerindeki `match` ifadesi her durumu kapsamalıdır; eksik bir durum çalışma
zamanı paniği değil, `error<E0601>` üretir. Etkin örüntüler (active
patterns) opaktır — tek seçenekler onlarsa genel yakalayıcı `_ => …`
gereklidir.

Kapsayıcılık açısından kasıtlı olarak denetlenmeyen durumlar:

```verum
type Shade is Red | Green | Blue;

fn pick(c: Shade, n: Int) -> Int {
    match c {
        Shade.Red   if n > 0 => 1,
        Shade.Green          => 2,
    }                        // kabul edilir — bir kol koruma taşır
}                            // ve Shade.Blue hiç kapsanmamıştır

fn small(n: Int) -> Int {
    match n {
        0 => 1,
        1 => 2,
    }                        // kabul edilir — Int'in kapsayıcı olunacak
}                            // sonlu bir kurucu kümesi yoktur
```

Bir koruma statik kapsamı belirsizleştirir (denetleyici genel olarak
`Red if n > 0` ifadesinin `Red` durumunu kapsayıp kapsamadığına karar
veremez) ve `Int`, `Float` ile `Text` türlerinin sıralanabilecek sonlu
bir kurucu kümesi yoktur. Kapsayıcılık denetimi özellikle sonlu toplam
türleri ve `Bool` üzerindeki korumasız eşleşmelere uygulanır.

### 7. Hesaplama özellikleri ve bağlamlar türde görünürdür {#7-computational-properties-and-contexts-are-visible-in-the-type}

Verum iki dikey (orthogonal) mekanizmayı birbirinden ayırır ve her
ikisini de her fonksiyon imzasında görünür kılar:

- **Bağlam Sistemi (çalışma zamanı bağımlılık enjeksiyonu)** — `context`
  ile bildirilir, `provide` ile kurulur ve `using [Logger, Database, ...]`
  aracılığıyla istenir. `core/context/standard.vr` içindeki standart
  kütüphane bağlamları (`Logger`, `Database`, `Auth`, `Config`, `Cache`,
  `Metrics`, `Tracer`, `Clock`, `FileSystem`, ayrıca `core/context/random.vr`
  modülünden yeniden dışa aktarılan `Random`) ve kullanıcı tanımlı
  bağlamlar asla örtük ortam değildir; bir çağrı noktası gerekli tüm
  çalışma zamanı bağımlılıklarını imzada görür.
- **Hesaplama Özellikleri (derleme zamanı yan etki izleme)** — `Pure`,
  `IO`, `Async`, `Fallible` ve `Mutates` derleme zamanında sıfır çalışma
  zamanı yüküyle izlenir (`verum_types/src/computational_properties.rs`)
  ve `async fn` ile `throws(E)` gibi imzalarda yüzeye çıkarılır.

`print`, `assert` ve `panic` gibi yerleşik ilkeller `using [...]` tümceciği
gerektirmezken, kullanıcı tanımlı ve standart kütüphane bağlamları her
zaman gerektirir.

### 8. Bir kaynak yükümlülüğü sayılır, önerilmez {#8-a-resource-obligation-is-counted-not-suggested}

`type affine T` en fazla bir kez ve `type linear T` tam olarak bir kez
anlamına gelir; her ikisi de bir lint aracı yerine derleyici tarafından
zorunlu kılınır. Bir `linear` değeri düşürmek — elinizde hâlâ bir tane
varken bir fonksiyonun sonuna veya bir `return` noktasına ulaşmak —
`error<E303>: linear value '...' must be consumed exactly once` hatasını
üretir. Bir fonksiyonun kendi parametreleri muaftır: bir parametre içeri
taşınarak gelmiştir ve kapsamının sonu yok edildiği yerdir; bu da
`fn close(h: Handle) { }` gibi kanonik tüketicilere olanak tanır.

Bir değeri bir `match` ifadesinin her kolunda tüketmek, tam olarak bir
kol çalıştığı için kabul edilir; bir kolda tüketip `match` sonrasında
yeniden kullanmak reddedilir.

### 9. Bir yetki devredilebilir, asla sonradan edinilemez {#9-a-capability-may-be-given-away-never-acquired}

`T with [Read, Write]`, `T with [Read]` gereken yere geçirilebilir.
Tersi, değerin ne taşıdığını ve neyin istendiğini adlandıran `error<E411>`
hatasını üretir. Kısıtlanmamış bir `T` her kısıtı karşılar — hiçbir
kısıt bildirmez, yani tam haklara sahiptir; dolayısıyla onu geçirmek
başlı başına bir zayıflatmadır.

Bir yetki bir değerle neler yapılabileceğini kısıtlar; değerin ne olduğunu
değiştirmez, bu nedenle kısıtlanmış bir kayıt hâlâ bir kayıttır ve
alanlarına erişilebilir — `fn narrow(s: Store with [Read]) -> Int { s.n }`
derlenir ve ister `Store with [Read, Write]` ister kısıtlanmamış bir
`Store` geçiren çağırıcılar bunu sorunsuzca karşılar.

## Katmanlar arası veri akışı {#data-flow-across-layers}

```mermaid
flowchart TD
    SRC[".vr kaynağı"]
    RG["Kırmızı-yeşil ağaç<br/>kayıpsız sözdizimi (verum_parser · verum_syntax)"]
    AST["Soyut sözdizimi ağacı<br/>(verum_lexer · verum_fast_parser)"]
    NR["Ad çözümlemeli AST"]
    TA[TypedAST]
    VA[VerifiedAST]
    EA["Genişletilmiş AST"]
    VBC["VBC modülleri"]
    OUT["Yürütülebilir dosya / .cog arşivi"]
    LSP[["verum_lsp · yeniden adlandırma · biçimlendirme ·<br/>yapısal düzenlemeler"]]
    CBGR[["CBGR analizi<br/>(paralel)"]]
    MONO[["tektipleştirme<br/>(paralel)"]]
    T0[["Katman 0: VBC yorumlayıcısı"]]
    T1[["Katman 1 AOT: LLVM IR → yerel · MLIR → GPU"]]

    SRC -- "doğrudan AST ayrıştırma (derleme yolu)" --> AST
    SRC -. "kayıpsız artımlı ayrıştırma (IDE yolu)" .-> RG
    RG -.-> LSP
    AST -- "çözümleme + modüller" --> NR
    NR -- "tür çıkarımı" --> TA
    TA -.-> CBGR
    TA -- "iyileştirme + SMT" --> VA
    VA -- "makro genişletme<br/>+ hijyen" --> EA
    EA -.-> MONO
    EA -- "VBC indirgeme" --> VBC
    VBC --> T0
    VBC --> T1
    T0 --> OUT
    T1 --> OUT
```

Derleme yolu `.vr` kaynağını hiçbir kırmızı-yeşil ağaç ayırması olmadan
`verum_lexer` ve `verum_fast_parser` üzerinden doğrudan AST'ye ayrıştırır.
Kayıpsız kırmızı-yeşil ağaç (`verum_parser` / `verum_syntax`), `verum_lsp`,
biçimlendirme ve artımlı düzenleyici işlemlerine adanmış ayrı bir IDE dalı
üzerinde çalışır. Derleme ardışık düzeni içindeki kesikli oklar,
indirgemeye beslenen paralel geçişleri işaretler.

## Temel tasarım kararları (ve nedenleri) {#key-design-decisions-and-why}

### Neden kararlı ara temsil olarak VBC? {#why-vbc-as-the-stable-ir}

Kararlı bir bayt kodu şunları sağlar:
- Kaynaktan yürütmeye **tek bir indirgeme**; yorumlanan ve derlenen
  yollar arasında çatallanma olmaz.
- İnceleyiciler, tersine çeviriciler (disassembler), bulanıklaştırıcılar
  ve cog'lar arası önbellekler için **bir araç yüzeyi**.
- **Kanıt taşıyan dağıtım** — cog'lar VBC artı isteğe bağlı kanıt
  sertifikalarını içeren `.cog` arşivleri olarak dağıtılır; doğrulayıcılar
  Verum kaynağını yeniden ayrıştırmadan yeniden denetleyebilir.

### Neden yetenek yönlendirmeli SMT? {#why-capability-routed-smt}

Farklı çözücü gerçeklenimlerinin farklı güçlü yönleri vardır — bazıları
doğrusal aritmetik ve niceleyicisiz parçalarda daha güçlüyken, diğerleri
dizgelerde, yorumlamalı bit vektörlerinde, sonlu model bulmada veya
belirli teori birleşimlerinde daha güçlüdür. Yetenek yönlendiricisi her
yükümlülüğü teori imzasına göre sınıflandırır ve ona en uygun
bağdaştırıcıya gönderir. Portföy yürütücüsü ayrıca yüksek güvenceli
yükümlülükler için birden fazla bağdaştırıcıyı paralel çalıştırarak
çapraz doğrulama yapabilir. Arayüz çözücüden bağımsızdır, böylece
bağdaştırıcılar doğrulama ardışık düzenine dokunulmadan değiştirilebilir.

### Neden üç CBGR katmanı? {#why-three-cbgr-tiers}

Tek bir katman bir ödünleşmeye zorlar: ya her yerde referans çözme
başına denetim bedelini ödeyin ya da elle yaşam süresi güvenliğini ham
işaretçilerin üzerine yıkın. Üç katman, derleyicinin kaçış analizinin
güvenliği kanıtladığı yerlerde otomatik yükseltme yapmasına, referansların
kaçtığı yerlerde varsayılan olarak çalışma zamanı nesil denetimlerini
korumasına ve güvenlik maliyetini yalnızca gereken yerde ödemesine
olanak tanır.

### Neden birleşik `verum_compiler` aşama orkestratörü? {#why-unified-verumcompiler-phase-orchestrator}

Aşamaların önemsiz olmayan bağımlılıkları vardır — CBGR türlere gereksinim
duyar ama aynı zamanda korumalardan daraltılmış türlere de gereksinim duyar;
makro genişletme çıkarımı yeniden başlatan yeni türler üretebilir.
Bildirimsel bir aşama DAG'ına sahip tek bir orkestratör üzerinde akıl
yürütmek, crate başına aşama gerçeklenimlerinden daha kolaydır.

## Bu bölümdeki belgeler {#documents-in-this-section}

- **[Derleme ardışık düzeni](/tr/docs/architecture/compilation-pipeline)**
  — ayrıntılı olarak aşama 0'dan 7.5'e.
- **[VBC bayt kodu](/tr/docs/architecture/vbc-bytecode)** — işlem kodu
  haritası, modül biçimi, yorumlayıcı.
- **[Çalışma zamanı katmanları](/tr/docs/architecture/runtime-tiers)** —
  Katman 0 yorumlayıcısı ve Katman 1 AOT, GPU çift yolu, eşzamansız
  zamanlayıcı.
- **[CBGR iç yapısı](/tr/docs/architecture/cbgr-internals)** — üstbilgi
  yerleşimi, yetki bitleri, VBC katman işlem kodları, MLIR diyalekti.
- **[Kod üretimi](/tr/docs/architecture/codegen)** — LLVM AOT (CPU) ve
  MLIR AOT (GPU) arka uçları.
- **[İçsel ve ABI sözleşmeleri](/tr/docs/architecture/intrinsic-and-abi-contracts)**
  — VBC içsel gönderim yetkisi, sıfır-C-ara-katmanlı indirgeme,
  döndürülen referans ve FFI bayt tamponu sözleşmeleri.
- **[Standart kütüphane halka mimarisi](/tr/docs/architecture/stdlib-ring-architecture)**
  — katmanlı `core/` standart kütüphane halkaları ve bağımlılık sınırları.
- **[Libc'siz mimari](/tr/docs/architecture/no-libc-architecture)** —
  Katman 1 AOT işletim sistemi sınırları ve bağlama denetim kuralları.
- **[Güvenilir çekirdek](/tr/docs/architecture/trusted-kernel)** —
  `verum_proof`, `verum_kernel` ve TCB sınırları.
- **[SMT entegrasyonu](/tr/docs/architecture/smt-integration)** — çözücü
  bağdaştırıcılarının nasıl bağlandığı.
- **[Doğrulama ardışık düzeni](/tr/docs/architecture/verification-pipeline)**
  — Aşama 3a + Aşama 4 çözücü iç yapısı.
- **[Artımlı derleme](/tr/docs/architecture/incremental-compilation)** —
  parmak izi alma ve önbellek stratejisi.
- **[Yürütme ortamı (θ+)](/tr/docs/architecture/execution-environment)** —
  görev başına birleşik bellek / yetkiler / kurtarma / eşzamanlılık.
- **[Crate haritası](/tr/docs/architecture/crate-map)** — anahtar
  dosyalar ve derleme sırasıyla tüm 43 çalışma alanı crate'i.
