---
sidebar_position: 1
title: Dile Genel Bakış
description: "Verum dil yüzeyinin haritası — sözlüksel yapı, türler, bellek, bağlamlar, hesaplama özellikleri, metaprogramlama ve kanıtlar."
locale: "tr"
canonicalId: "language/overview"
canonicalSha256: "3a5cc3262e843e16"
slug: "/tr/docs/language/overview"
---

# Dil Başvurusu — Genel Bakış {#language-reference-overview}

Bu bölüm, Verum dil yüzeyinin **normatif tanımıdır**. Bu bölüm ile
[dilbilgisi başvurusu](/tr/docs/reference/grammar-ebnf) arasında bir uyuşmazlık
olduğunda dilbilgisi geçerlidir — burada belgelenen her şey dilbilgisindeki
bir üretim kuralına karşılık gelir.

Verum'a yeni başlıyorsanız, temel paradigma değişimlerinin 5 dakikalık yan yana
haritası için **[Zihinsel Model ve Rosetta Taşı](/tr/docs/getting-started/mental-model)**
sayfasını okuyun veya uygulamalı **[Başlarken → Tur](/tr/docs/getting-started/tour)**
bölümüne göz atın. Bir özelliğin arkasındaki kesin kurallara ihtiyaç duyduğunuzda
buraya geri dönebilirsiniz.

## Dilin yedi eşmerkezli katmanı {#the-seven-concentric-layers-of-the-language}

Verum'un somut sözdizimi **yedi** kavramsal katman halinde (Katman 0'dan
Katman 6'ya kadar) üst üste dizilir. Her katman dikgen (ortogonal) bir yapıdadır
ve her katman kesin bir anlam türü ekler.

| Katman | Ad                                  | Temsili biçimler                                                     |
|--------|-------------------------------------|----------------------------------------------------------------------|
| **6**  | Kanıt DSL'si                        | `theorem`, `lemma`, `tactic`, `calc`, `forall`, `exists`             |
| **5**  | Meta                                | `meta fn`, `quote { … }`, `@`-makroları, `@cfg`, eklemeler (splices) |
| **4**  | Bağlamlar, Özellikler ve Yetkiler   | `using [...]`, `provide`, `with [...]`, `throws(...)`, `pure fn`, `@verify` |
| **3**  | Bellek                              | değer kopyalama varsayılanları, `affine` / `linear`, `&T`, `&checked T`, `&unsafe T`, CBGR |
| **2**  | Türler                              | iyileştirme, bağımlı, protokol, HKT, soysal türler (generics)        |
| **1**  | İfadeler                            | kontrol akışı, örüntü eşleme, kapanışlar (closures), kavrayışlar (comprehensions) |
| **0**  | Sözlüksel                           | sabit değerler, tanımlayıcılar, işleçler, 3 çekirdek ayrılmış anahtar sözcük |

```mermaid
flowchart BT
    L0["Katman 0 — Sözlüksel<br/><i>sabit değerler · tanımlayıcılar · 3 çekirdek ayrılmış anahtar sözcük</i>"]
    L1["Katman 1 — İfadeler<br/><i>kontrol akışı · örüntü eşleme · kapanışlar</i>"]
    L2["Katman 2 — Türler<br/><i>iyileştirme · bağımlı · protokol · HKT</i>"]
    L3["Katman 3 — Bellek<br/><i>değerle kopyalama · &T · &checked T · &unsafe T · CBGR</i>"]
    L4["Katman 4 — Bağlamlar, Özellikler ve Yetkiler<br/><i>using · provide · with · throws · pure · @verify</i>"]
    L5["Katman 5 — Meta<br/><i>meta fn · quote · @-makroları · @cfg</i>"]
    L6["Katman 6 — Kanıt DSL'si<br/><i>theorem · lemma · tactic · calc</i>"]
    L0 --> L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

Herhangi bir katmanda üretken Verum kodu yazabilirsiniz. Katman 0–1 size ilk
günden ödünç alma denetleyicisiyle (borrow-checker) boğuşmadan, değer kopyalama
varsayılanlarına sahip temiz, ifade odaklı bir sistem dili sunar. Daha güçlü
değişmezler için Katman 2'yi, sıfır maliyetli referans denetimi ve
`affine`/`linear` kaynaklar için Katman 3'ü, açık çalışma zamanı bağımlılık
enjeksiyonu (`using [...]`) ve yetki daraltma (`with [...]`) için Katman 4'ü
ekleyin. Katman 5–6 isteğe bağlıdır — yalnızca kullandığınız kadarının bedelini
ödersiniz.

## Doğru soyutlamayı seçme {#choosing-the-right-abstraction}

| Gereksinim | Yapı | Sözdizimi örneği |
|---|---|---|
| Adlandırılmış veri alanları (struct) | Kayıt türü | `type User is { id: Int, name: Text };` |
| Kapalı seçenek kümesi (enum / ADT) | Toplam türü | `type State is Idle \| Running(Int);` |
| Sıfır maliyetli ayrı alan sarmalayıcısı | Yeni tür (Newtype) | `type UserId is (Int);` |
| Bir yüklemle kısıtlanmış değer | İyileştirme türü | `type Port is Int { self >= 1 && self <= 65535 };` |
| Sessizce çoğaltılamayan veya düşürülemeyen kaynak | `affine` / `linear` türü | `type affine FileHandle is { fd: Int };` |
| Çok biçimli davranış sözleşmesi | Protokol | `type Hash is protocol { fn hash(&self) -> Int; };` |
| Çalışma zamanı bağımlılık enjeksiyonu (taklit edilebilir, kapsamlı) | Bağlam + `using` / `provide` | `fn load() using [Database, Logger]` |
| Derleme zamanı yöntem/yetki daraltma | Yetki kısıtlaması | `conn: Connection with [Read]` |

:::info{title="Bağlamlar ve Hesaplama Özellikleri (cebirsel efektler yoktur)"}
Verum, **çalışma zamanı bağımlılık enjeksiyonu** ile **derleme zamanı yan etki
takibini** bilinçli olarak birbirinden ayırır ve cebirsel efektler
**kullanmaz**:

| Mekanizma | Sözdizimi | Ne modeller | Evre |
|-----------|-----------|-------------|------|
| **Bağlam Sistemi** | `context`, `provide`, `using [...]` | Değiştirilebilir çalışma zamanı bağımlılıkları (`Database`, `Logger`, `FileSystem`, `Clock`) | Çalışma zamanı (açık DI) |
| **Hesaplama Özellikleri** | Otomatik çıkarılır (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, …); `pure fn` ile denetlenir | Bir işlev gövdesinde ve çağırdığı işlevlerde gözlemlenen yan etkiler | Derleme zamanı (`0 ns`) |

İkisini asla birbirine karıştırmayın: `using [...]` *çalışma zamanında hangi
hizmetlerin sağlanması gerektiğini* listelerken, hesaplama özellikleri *derleyicinin
bir işlevin gerçekleştirdiğini çıkarsadığı işlemleri* tanımlar.
:::

## Bu bölümdeki sayfalar {#pages-in-this-section}

### Sözlüksel ve sözdizimsel yapı {#lexical-syntactic-structure}

- **[Sözdizimi](/tr/docs/language/syntax)** — bir Verum programının sözlüksel ve
  sözdizimsel biçimi: anahtar sözcükler, sabit değerler, işleçler, yollar,
  sözleşmeler ve üst düzey öğeler.
- **[Etiketli Sabit Değerler](/tr/docs/language/tagged-literals)** — `sql#`,
  `json#`, `rx#` ve derleme zamanı dilbilgisi doğrulamasına sahip diğer etiketler.

### Tür sistemi {#the-type-system}

- **[Türler](/tr/docs/language/types)** — birleşik `type ... is` dilbilgisi:
  ilkel türler, kayıtlar, varyantlar, demetler, diziler, dilimler, işlevler,
  soysal türler ve yetki türleri.
- **[İyileştirme Türleri](/tr/docs/language/refinement-types)** — derleme
  zamanında SMT tarafından denetlenen yüklem alt türlemesi.
- **[Bağımlı Türler](/tr/docs/language/dependent-types)** — Σ-türleri, bağımlı
  işlev parametreleri, kübik yol türleri ve değer indisli tür aileleri.
- **[Doğrusallık](/tr/docs/language/linearity)** — tam olarak bir kez ve en
  fazla bir kez kullanılan kaynaklar için sıfır çalışma zamanı maliyetiyle
  derleme zamanında zorlanan `linear` ve `affine` türler.
- **[Evrenler](/tr/docs/language/universes)** — `Type(n)` / `Prop`
  hiyerarşisi, kanıt ilgisizliği, evren çokbiçimliliği ve düzey aritmetiği (`max`).
- **[Satır Çokbiçimliliği](/tr/docs/language/row-polymorphism)** — açık kayıt
  türleri `{ x: Int | r }` ve mevcut gerçekleştirim sınırları.
- **[Tensör Türleri](/tr/docs/language/tensor-types)** — derleme zamanında
  şekil ve yayınım (broadcast) denetimi yapan şekil-türlü CPU tensörleri
  (`tensor<3, 224, 224> Float32`) ile `core.math.tensor` içinde dinamik
  çalışma zamanı şekilli `Tensor<Float32>`.
- **[Protokoller](/tr/docs/language/protocols)** — Verum'un arayüzleri:
  yöntemler, ilişkili türler, GAT'ler, özelleştirme ve olumsuz sınırlar.
- **[Soysal Türler](/tr/docs/language/generics)** — tür parametreleri, sınırlar,
  çeşit (kind) ek açıklamaları, derece-2 işlevler, HKT ve evren çokbiçimliliği.
- **[Tür Özellikleri](/tr/docs/language/type-properties)** — derleme zamanı tür
  üstverisi: `T.size`, `T.alignment`, `T.stride`, `T.name`.
- **[Yetki Türleri](/tr/docs/language/capability-types)** —
  `Database with [Read]`, tür düzeyinde erişim denetimi daraltması.

### Kod düzenleme {#code-organisation}

- **[İşlevler](/tr/docs/language/functions)** — tanımlar, niteleyiciler (`pure`,
  `meta`, `async`, `cofix`, `unsafe`), hesaplama özellikleri, üreteçler
  (`fn*`), `throws(...)`, `using [...]` ve sözleşme yan tümceleri (`requires`,
  `ensures`, `where ensures`).
- **[Örüntüler](/tr/docs/language/patterns)** — tam örüntü dilbilgisi: sabit
  değerler, joker karakterler, varyantlar, kayıtlar, dilimler, aralıklar, `is`
  tür sınamaları, veya/ve örüntüleri ve korumalı örüntüler.
- **[Etkin Örüntüler](/tr/docs/language/active-patterns)** — kullanıcı tanımlı
  örüntü eşleyiciler: tam `Even()`, parametreli `InRange(0, 100)()`, kısmi
  `ParseInt()(n)`.
- **[Yapıbozumu](/tr/docs/language/destructuring)** — `let`, atama ve
  parametrelerin solundaki örüntüler; `let else` ve `if let` zincirleri.
- **[Kavrayışlar](/tr/docs/language/comprehensions)** — birleşik yan tümce
  sözdizimiyle liste, akış, harita, küme ve üreteç kavrayışları.
- **[Niceleyiciler](/tr/docs/language/quantifiers)** — belirtimler ve kanıtlar
  için `forall` ve `exists` ifadeleri.
- **[Eşörüntüler ve Eş-tümevarım](/tr/docs/language/copatterns)** — `cofix`
  işlevleri, gözlemler yoluyla sonsuz veriler ve üretkenlik.

### Bellek {#memory}

- **[Bellek Modeli](/tr/docs/language/memory-model)** — değerle kopyalama
  varsayılanları, `Heap<T>` / `Shared<T>`, `affine` / `linear` sahiplik,
  değer kopyalama derinliği ve ayırıcı mimarisi.
- **[Referanslar](/tr/docs/language/references)** — üç katmanlı referans
  sistemi: `&T`, `&checked T`, `&unsafe T`.
- **[CBGR](/tr/docs/language/cbgr)** — Yetki Tabanlı Nesil Referansları (CBGR):
  Katman 0'ın arkasındaki çalışma zamanı mekanizması.

### Modüller ve bağlamlar {#modules-contexts}

- **[Modüller](/tr/docs/language/modules)** — `mount`, görünürlük düzeyleri,
  tutarlılık ve cog'lar.
- **[Bağlam Sistemi](/tr/docs/language/context-system)** — `context`, `provide`,
  `layer` ve `using [...]` bağımlılık enjeksiyonu: olumsuz, koşullu,
  dönüştürülmüş ve takma adlı bağlamlar; bağlam grupları.

### Hesaplama {#computation}

- **[Eşzamansızlık ve Eşzamanlılık](/tr/docs/language/async-concurrency)** —
  `async` / `.await`, `select`, `nursery`, `spawn`, `yield`, `for await`, akış
  birleştiricileri ve yapısal eşzamanlılık.
- **[Hata Yönetimi](/tr/docs/language/error-handling)** — `Result<T, E>`, türlü
  `throws(...)`, `try` / `recover` / `finally`, `defer` / `errdefer` ve
  `let else`.
- **[Metaprogramlama](/tr/docs/language/meta/overview)** — `meta fn`,
  `quote { ... }`, N-aşamalı ekleme, belirteç ağaçları ve `@`-önekiyle
  kullanıcı tanımlı makrolar.
- **[Kanıt DSL'si](/tr/docs/language/proof-dsl)** — teoremler, yardımcı
  teoremler, taktikler, hesaplamalı kanıtlar ve `by auto` / `by smt`.

### Sınırlar {#boundaries}

- **[Öznitelikler](/tr/docs/language/attributes)** — `@derive`, `@verify`,
  `@repr`, `@cfg`, `@specialize` ve tam öznitelik sözlüğü.
- **[FFI](/tr/docs/language/ffi)** — bellek erişim sözleşmeleri
  (`memory_effects`), iş parçacığı güvenliği, hata protokolleri ve sahiplik
  içeren `extern "C"` blokları ve `ffi { ... }` sınırları.

## Sayfaların dilbilgisiyle ilişkilendirilmesi {#relating-pages-to-grammar}

Bu bölümdeki her sayfa [dilbilgisi başvurusundaki](/tr/docs/reference/grammar-ebnf)
üretim kurallarına karşılık gelir:

| Özellik                               | Sayfa                        | Dilbilgisi bölümü ve üretim kuralları |
|---------------------------------------|------------------------------|---------------------------------------|
| Sözlüksel katman                      | Sözdizimi, Etiketli Sabit Değerler | §1 (sözlüksel dilbilgisi) |
| Çekirdek türler                       | Türler                       | §2.3 (`type_def`), §2.8 (`type_expr`) |
| İyileştirme yüklemleri                | İyileştirme Türleri          | §2.3 (`type_refinement`) |
| Σ-türleri, bağımlı param., yollar     | Bağımlı Türler               | §2.3 (`sigma_bindings`), §2.8 (`callable_input`, `path_type_expr`, `dependent_app_type`) |
| Doğrusallık (`linear`, `affine`)      | Doğrusallık                  | §2.3 (`linearity_qualifier`) |
| Evren hiyerarşisi                     | Evrenler                     | §2.4.1 (`universe_type`, `universe_level_expr`) |
| Satır çokbiçimliliği                  | Satır Çokbiçimliliği         | §2.8 (`record_type`) |
| Tensör türleri ve sabit değerleri     | Tensör Türleri               | §2.8 (`generic_type`), §2.12 (`tensor_literal_expr`) |
| Protokoller                           | Protokoller                  | §2.3 (`protocol_def`), §2.5, §2.18 |
| Soysal türler, sınırlar               | Soysal Türler                | §2.4, §2.4.1–2.4.8 |
| `T with [Read]`                       | Yetki Türleri                | §2.8 (`capability_type`) |
| İşlevler                              | İşlevler                     | §2.4 (`function_def`, `throws_clause`, `function_contract_clause`) |
| Örüntü dilbilgisi                     | Örüntüler                    | §2.14 |
| Etkin örüntüler                       | Etkin Örüntüler              | §2.14 (`active_pattern`), §2.14.1 (`pattern_def`) |
| `forall` / `exists`                   | Niceleyiciler                | §2.19.9 |
| Kavrayışlar ve akışlar                | Kavrayışlar                  | §2.11 (`stream_expr`), §2.12 (`comprehension_expr`) |
| Eşörüntüler                           | Eşörüntüler                  | §2.4 (`copattern_body`) |
| Üç katmanlı referanslar               | Referanslar, CBGR            | §2.8 (`managed_reference_type`, `checked_reference_type`, `unsafe_reference_type`) |
| Modüller ve görünürlük                | Modüller                     | §2.1, §2.2 |
| Bağlam sistemi                        | Bağlam Sistemi               | §2.1 (`layer_def`), §2.4 (`context_clause`), §2.6 |
| Async, nursery, select                | Eşzamansızlık ve Eşzamanlılık | §2.12.1.1, §2.12.2, §2.12.3 |
| `try` / `recover` / `finally`         | Hata Yönetimi                | §2.12.1, §2.13 |
| `meta fn`, `quote`, eklemeler         | Metaprogramlama              | §2.4, §2.12.0.1, §2.16 |
| Teoremler, taktikler, calc            | Kanıt DSL'si                 | §2.19 |
| `@derive`, `@verify`, vb.             | Öznitelikler                 | §2.1 (`attribute_item`) |
| FFI                                   | FFI                          | §2.7 (`ffi_declaration`, `extern_block`) |

## Temel sözlük {#core-vocabulary}

| Terim                      | Anlam |
|----------------------------|-------|
| **Öğe (Item)**             | Üst düzey bildirim: işlev, tür, `implement`, `const`, `static`, `module`, `context`, `layer`, `ffi`, `pattern`, `theorem`, `axiom` veya öznitelikli öğe. |
| **İyileştirme (Refinement)** | Bir türe eklenen yüklem (`Int { self >= 0 }`). Türün her değeri bunu sağlamalıdır; doğrulandığında SMT tarafından statik olarak denetlenir. |
| **Protokol**               | Bir arayüz: yöntem, ilişkili tür, sabit ve aksiyom imzaları kümesi. `implement ... for ...` ile gerçekleştirilir. |
| **Bağlam**                 | `context` ile bildirilen ve `provide` / `using [...]` aracılığıyla enjekte edilen türlü bir çalışma zamanı bağımlılığı. Açıktır; gizli genel değişken yoktur. |
| **Hesaplama özelliği**     | `0 ns` çalışma zamanı maliyetiyle izlenen, derleme zamanında çıkarsanan bir yan etki sınıflandırması (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Divergent`, …). Bağlam Sisteminden ayrıdır. |
| **Yetki (Capability)**     | Tekdüze daraltma (monotonic attenuation) yoluyla bir değer üzerinde hangi yöntemlerin çağrılabileceğini sınırlayan tür düzeyinde bir izin (`Database with [Read, Write]`). |
| **Cog**                    | Bir paket — `verum.toml` bildirimine sahip dağıtılabilir bir Verum kodu birimi. |
| **Katman (Tier)**          | Üç katmanlı referans modelindeki bir düzey: `&T` (Katman 0), `&checked T` (Katman 1), `&unsafe T` (Katman 2). |
| **CBGR**                   | Yetki Tabanlı Nesil Referansları — Verum'un varsayılan bellek güvenliği mekanizması (`< 15 ns` hedef denetim bütçesi; kaçış analizi (escape analysis) `&checked T` düzeyine yükselttiğinde `0 ns`'ye elenir). |
| **VBC**                    | Verum Bayt Kodu — dilin birleşik ara temsili; doğrudan yorumlanır veya LLVM aracılığıyla yerel makine koduna indirgenir. |
| **Aşama (Stage)**          | Metaprogramlama katmanı: `0` = çalışma zamanı, `1` = `meta fn`, `N` = `meta(N) fn`. Her `quote`, `N − 1` aşamasını hedefler. |
| **Çerçeve aksiyomu**       | `@framework(identifier, "citation")` aracılığıyla varsayılan dışsal bir sonuç. Her kullanım `verum audit --framework-axioms` içinde görünür — gizli aksiyom yoktur. |
| **Çekirdek (Kernel)**      | `verum_kernel` — LCF tarzı güvenilir kanıt denetleyicisi. Her taktik, SMT arka ucu ve detaylandırma adımı, çekirdeğin yeniden denetlediği bir kanıt terimi üretir. Konak araç zinciri ve kayıtlı çerçeve aksiyomları dışında **Verum'un güvenilir bilgi işlem tabanındaki tek doğrulayıcıdır**. |
| **TCB**                    | Güvenilir Bilgi İşlem Tabanı (Trusted Computing Base) — hatalarının yanlış teoremleri kabul etmesine yol açabileceği bileşenler kümesi: konak araç zinciri + `verum_kernel` + kayıtlı çerçeve aksiyomları (`verum audit --framework-axioms` ile listelenebilir). |

## Okuma kuralları {#reading-conventions}

- `verum` kod blokları açıklayıcıdır — bazıları kısalık uğruna çevreleyen
  bildirimleri veya bağlam yan tümcelerini atlar. Tam örnekler `// complete`
  olarak işaretlenmiştir.
- Dilbilgisi parçacıkları (EBNF biçiminde), [dilbilgisi başvurusundan](/tr/docs/reference/grammar-ebnf)
  alınan kesitlerdir.
- `→` derleme veya değerlendirme yönünü gösterir.
- `⊢` bir tür denetimi yargısını gösterir.
- Katman ek açıklamaları `(layer 2)`, bir özelliğin yedi katmanlı yığında
  nerede yer aldığını belirtir.

## Bölüme girmenin üç yolu {#three-ways-to-enter-the-section}

- **Sistem odaklı okuyucu**:
  **[Zihinsel Model ve Rosetta Taşı](/tr/docs/getting-started/mental-model)**
  → **[Sözdizimi](/tr/docs/language/syntax)** → **[Türler](/tr/docs/language/types)**
  → **[Bellek Modeli](/tr/docs/language/memory-model)** → **[Referanslar](/tr/docs/language/references)**
  ile başlayın.
- **Tür kuramı odaklı okuyucu**:
  **[Türler](/tr/docs/language/types)** → **[İyileştirme Türleri](/tr/docs/language/refinement-types)**
  → **[Bağımlı Türler](/tr/docs/language/dependent-types)** → **[Kanıt DSL'si](/tr/docs/language/proof-dsl)**
  ile başlayın.
- **Eşzamanlılık odaklı okuyucu**:
  **[Eşzamansızlık ve Eşzamanlılık](/tr/docs/language/async-concurrency)** →
  **[Bağlam Sistemi](/tr/docs/language/context-system)** →
  **[Eşörüntüler ve Eş-tümevarım](/tr/docs/language/copatterns)**
  ile başlayın.

Sayfalar birbirine çapraz başvuru yapar; kesin bir doğrusal sıra yoktur.

## Katman başına en küçük geçerli program {#a-smallest-well-formed-program-per-layer}

### Katman 0–1 — ifadeler ve yerleşikler {#layers-0-1-expressions-and-built-ins}

```verum
fn main() {
    print("hello, world");
}
```

`print` bağlam gerektirmeyen yerleşik bir işlevdir; çalışma zamanı
bağımlılıkları (`Database`, `Logger`, `Clock`, …) `using [...]` yan tümcelerinde
açıkça bildirilir — aşağıdaki Katman 4'e bakın.

### Katman 2 ekleyin — iyileştirilmiş türler {#add-layer-2-refined-types}

```verum
type NonNegative is Int { self >= 0 };

fn double(n: NonNegative) -> NonNegative { n * 2 }
```

### Katman 3 ekleyin — referanslar {#add-layer-3-references}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut acc = 0;
    for x in xs { acc += x; }
    acc
}
```

### Katman 4 ekleyin — bağlamlar ve yetkiler {#add-layer-4-contexts-and-capabilities}

```verum
fn read_config(path: &Path) throws(IoError) -> Config
    using [FileSystem]
{
    let text = FileSystem.read_to_string(path)?;
    Config.parse(&text)
}
```

Burada `using [FileSystem]` çalışma zamanı bağımlılığını (Bağlam Sistemi),
`throws(IoError)` türlü hata sınırını bildirir ve derleyici sıfır çalışma zamanı
ek yüküyle derleme zamanı hesaplama özelliklerini (`IO`, `Fallible`) ayrı
olarak çıkarsar.

### Katman 5 ekleyin — meta {#add-layer-5-meta}

```verum
meta fn derive_serialize<T>() -> TokenStream using TypeInfo {
    let type_ident = Token.ident(TypeInfo.simple_name_of<T>());
    let fields = TypeInfo.fields_of<T>();
    quote {
        implement Serialize for $type_ident {
            fn write(&self, out: &mut Writer) {
                $[for f in fields {
                    let fname = Token.ident(f.name.clone());
                    out.write(self.$fname);
                }]
            }
        }
    }
}
```

### Katman 6 ekleyin — kanıt {#add-layer-6-proof}

```verum
theorem double_monotone(a: Int, b: Int)
    requires a <= b
    ensures  2 * a <= 2 * b
{
    proof by omega
}
```

`print("hi")` programından biçimsel olarak doğrulanmış bir sisteme kadar her
program, bu yedi katmanın bir alt kümesinin bileşimidir. Bunları projenizin
gereksinim duyduğu sırayla öğrenin.

## Hazır mısınız? {#ready}

**[Zihinsel Model ve Rosetta Taşı](/tr/docs/getting-started/mental-model)**
bölümündeki hızlı sözdizimi haritasını gözden geçirin veya doğrudan
**[Sözdizimi](/tr/docs/language/syntax)** sayfasına geçin.
