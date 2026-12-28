---
sidebar_position: 19
title: "OC / DC İkili Standart Kütüphanesi (Actic)"
description: "Verum belgeleri: OC / DC İkili Standart Kütüphanesi (Actic)."
locale: "tr"
canonicalId: "verification/actic-dual"
canonicalSha256: "07849019cb695f89"
slug: "/tr/docs/verification/actic-dual"
---

# Nesne Merkezli ve Bağımlılık Merkezli — İkili Standart Kütüphane {#object-centric-vs-dependency-centric-the-dual-stdlib}

> Diakrisis 108.T (AC/OC Morita-ikiliği) uyarınca, her α artikülasyonunun
> kanonik bir ε(α) icrası vardır. Verum, bu ikiliği birinci sınıf bir
> standart kütüphane katmanı olarak sunar: `core.math.*` (OC, artikülasyonlar)
> ve `core.action.*` (DC, icralar). α ⊣ ε eklenimi `epsilon` / `alpha_of`
> çifti ile gerçekleştirilir; birim özdeşliği çekirdek tarafından zorunlu
> kılınır ve eşbirim özdeşliği ayar kanonikleştirmesine (gauge canonicalisation)
> kadar tanıklanır.

---

## 1. Kısaca ikilik {#1-the-duality-briefly}

Bir **matematiksel kuram**, birbirini tamamlayan iki biçimde
sunulabilir:

- **Nesne merkezli (OC)** — neyin *var olduğu*: nesneler, morfizmler,
  aksiyomlar, söylem evreni.
- **Bağımlılık merkezli (DC)** — neyin *yapıldığı*: pratikler,
  bir etmenin attığı adımlar, bir türetmenin işlemsel kaydı.

Klasik kanıt yardımcıları (Coq, Lean, Agda, F\*, …) OC tarafını
sunar: teoremler, türler, taktikler. DC tarafı — hangi artikülasyon
için hangi ε-ilkelinin (math, compute, observe, prove, decide,
translate, construct) etkinleştirildiğinin izi — kullanıcıya / IDE'ye /
araçlara bırakılır. Diakrisis 108.T (AC/OC Morita-ikiliği teoremi),
iki tarafın kategorik olarak eşdeğer olduğunu gösterir: her artikülasyon
kendiliğinden kanonik bir icra türetir ve her icra benzersiz bir
artikülasyon taşır.

Verum, ikiliğin **her iki** yarısını da standart kütüphane olarak sunan
ilk kanıt yardımcısıdır. DC tarafı şunları mümkün kılar:

- İşlev başına ε-koordinat denetimi (`verum audit --epsilon`).
- Teorem başına MSFS koordinatı `(Framework, ν, τ)` izdüşümü.
- Bir zincirin hangi adımında *hangi* ε-ilkelinin etkinleştirildiği
  üzerine bileşimsel akıl yürütme — salt OC sistemlerinde bulunmayan
  bir ayrıntı düzeyi.

---

## 2. Sekiz ε-ilkeli {#2-the-eight-ε-primitives}

`core.action.primitives`, yedi kanonik Diakrisis ilkel eylemini ve
ontoloji sınıflandırması ile kapsama (subsumption) denetimleri için
katalog uzantısı olan `ε_classify` ilkelini sunar. Sekizinin tamamı
Actic ikilinin yapraklarıdır:

| İlkel | Yüzey adı | Diakrisis amacı |
|---|---|---|
| `EpsilonMath` | `ε_math` | Salt matematiksel akıl yürütme (sezgisel, tür-olarak-önermeler). |
| `EpsilonCompute` | `ε_compute` | Tam hesaplanabilir işlev değerlendirmesi. |
| `EpsilonObserve` | `ε_observe` | Dış bir durumun salt okunur gözlemi. |
| `EpsilonProve` | `ε_prove` | Taktik / çekirdek yeniden denetimi yoluyla kanıt tanığı üretimi. |
| `EpsilonDecide` | `ε_decide` | Karar verilebilir bir yüklem üzerinde dallanma. |
| `EpsilonTranslate` | `ε_translate` | Çerçeveler arası artikülasyon çevirisi (Kan uzantısı). |
| `EpsilonConstruct` | `ε_construct` | Bir tanık üreten yapıcı varlık kanıtı. |
| `EpsilonClassify` | `ε_classify` | Ontoloji sınıflandırması / kapsama / örnek denetimi (doğrulama yüzeyi uzantısı). |

Sınıflandırıcı yüklemler (`is_observational`, `is_constructive`,
`is_proof_producing`, `is_decision_point`, `is_translation`,
`is_classification`), her ilkeli bir Bool değerine yükselterek
kullanıcı kodunun sekiz durumu tek tek saymadan ε *türü* üzerinde
örüntü eşlemesi yapmasına olanak tanır.

```verum
mount core.action.primitives.{
    EpsilonProve,
    EpsilonObserve,
    EpsilonMath,
    primitive_as_text,
    is_proof_producing,
    is_observational,
    is_constructive,
};

fn check_primitives() {
    assert(primitive_as_text(EpsilonProve) == "ε_prove");
    assert(is_proof_producing(EpsilonProve));
    assert(is_observational(EpsilonObserve));
    assert(is_constructive(EpsilonMath));
}
```

---

## 3. Articulation türü {#3-the-articulation-type}

`core.action.articulation`, bir Artikülasyonun sözdizimsel izdüşümünü —
çerçeve adını, atfı ve soy kütüğünü taşıyan düz bir kayıt olarak — sunar:

```verum
@derive(Clone)
public type Articulation is {
    framework: Text,
    citation:  Text,
    lineage:   Text,
};
```

Etkisiz eleman olan `raw_actic_articulation()`, doğrudan çıplak bir
ε-ilkelinden yükseltilen icralar tarafından kullanılır — "bu Diakrisis
Actic §1'dir (kanonik ilkel), henüz belirli bir temel seçilmedi"
anlamını yakalar. `primitive_articulation(p)` ilkel başına Actic
artikülasyonunu üretir; `articulation_eq(a, b)` ise yapısal eşitliktir.

Bu, Diakrisis 2-kategorik kavramının *sözdizimsel* bir izdüşümüdür:
gerçek bir Artikülasyon, `⟨⟨·⟩⟩` (Zengin temellerin sınıflandırıcı
2-yığını `𝔐`, MSFS) içinde bir nesnedir. Düz kayıt, standart kütüphane
düzeyindeki aritmetik için yeterlidir; tam 2-kategorik yapı
[`core.theory_interop`](msfs-coord.md) içinde yer alır.

---

## 4. İcralar {#4-enactments}

`core.action.enactments`, `Enactment` türünü — icra ettiği
Articulation'a bağlı, ε-ilkellerinden oluşan bir dizi ile bir A-kipi
etkinleştirme derecesini — sunar:

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### 4.1 Yapıcılar ve temel işlemler {#4-1-constructors-and-elementary-operations}

| İşlem | Diakrisis-kanonik takma ad | Anlambilim |
|---|---|---|
| `primitive_enact(p)` | — | Tek bir ε-ilkelini `articulation = primitive_articulation(p)` ile bir Enactment'a yükseltir. |
| `identity_enact()` | — | Boş icra; etkinleştirme derecesi 0; `articulation = raw_actic_articulation()`. |
| `compose(a, b)` | `enact_then(a, b)` | Ardışık bileşim `a then b`. Adım listeleri birleşir; etkinleştirme derecesi = maksimum; artikülasyon soğurur (ham olan ham olmayana soğurulur; ham olmayanların uyuşmazlığı bir ayar çatışmasını işaretlemek için ham olana geri döner). |
| `enact_par(a, b)` | — | Paralel bileşim `a ‖ b`. Standart kütüphane katmanında gözlemsel olarak `compose` ile özdeştir; gelecekteki CCS tarzı paralelliğin çağrı noktalarını bozmadan özelleşebilmesi için ayrı bir genel yüzey olarak tutulur. |
| `activation(e)` | `activate(e)` | A-kipi bir kez uygulanır; `activation_rank` değerini 1 artırır. |
| `activation_iterate(e, n)` | `activate_n(e, n)` | A-kipinin sonlu n ile sınırlı yinelenmesi. |
| `is_autopoietic(e)` | — | Yüklem: `activation_rank ≥ AUTOPOIETIC_THRESHOLD = 64`. |
| `autopoiesis(e)` | — | Kapanış işlemi: otopoietik ise `canonicalise(e)`, aksi halde değiştirilmeden `e`. |

Hem Diakrisis-kanonik adlar (`enact_then`, `enact_par`, `activate`,
`activate_n`, `autopoiesis`) hem de Verum-tarihsel adlar (`compose`,
`activation`, `activation_iterate`, `is_autopoietic`) genel ve
kararlıdır; kullanıcı kodu her ikisini de seçebilir.

### 4.2 α ⊣ ε eklenimi {#4-2-the-α-ε-adjunction}

```verum
public fn epsilon(alpha: Articulation) -> Enactment {
    Enactment {
        name:            "ε(".concat(articulation_as_text(alpha.clone())).concat(")"),
        steps:           List.new(),
        activation_rank: 0,
        articulation:    alpha,
    }
}

public fn alpha_of(e: Enactment) -> Articulation {
    e.articulation
}

public fn is_adjoint(alpha: Articulation, e: Enactment) -> Bool {
    articulation_eq(alpha, alpha_of(e))
}
```

`α ⊣ ε` eklenimi *çekirdek veri* düzeyinde gerçekleştirilir:

- **Birim özdeşliği** `η_α : α ≡ alpha_of(epsilon(α))` **tanımsaldır**
  — çekirdek, kanonikleştirmeden sonra bir eşitlik üretir. `K-Adj-Unit`
  türleme kuralı bu durumu verir:

  ```
    Γ ⊢ α : Articulation
    ─────────────────────────────────────── (K-Adj-Unit)
    Γ ⊢ alpha_of(epsilon(α)) ≡ α
  ```

- **Eşbirim özdeşliği** `ε_e : epsilon(alpha_of(e)) ↦ canonicalise(e)`
  genel `e` için **gerçek bir gevşek 2-hücredir** — `epsilon(alpha_of(e))`,
  `e`'nin artikülasyonunun hiçbir adımı olmayan sözdizimsel öz-icrasıdır;
  genel bir `e`'nin ise kendine özgü adımları vardır. İkisi, ancak ve ancak
  `e` kendi sözdizimsel karşılığıyla *ayar-eşdeğerse* (`gauge_equivalent`
  ile karar verilir) ayar-eşdeğerdir. Uyuştuklarında:

  ```
    Γ ⊢ e : Enactment    gauge_equivalent(epsilon(alpha_of(e)), e)
    ─────────────────────────────────────────────────────────────── (K-Adj-Counit)
    Γ ⊢ canonicalise(epsilon(alpha_of(e))) ≡ canonicalise(e)
  ```

Diakrisis 108.T ikiliği katı bir (∞, ∞)-kategorik eşdeğerlik olarak
ifade eder; Verum'un standart kütüphane gerçekleştirmesi birim yönünde
sadık (katı eşitlik) ve eşbirim yönünde gevşektir (ayar eşdeğerliği).
Gevşek eşbirim, birinci dereceden türlerden ayrılmadan bir standart
kütüphane veri katmanının tanıklayabileceği tam düzeydir — bunu katı
biçime güçlendirmek çekirdek düzeyinde 2-funktör mekanizması gerektirirdi;
bu katman ise bilinçli olarak bunun dışında kalır.

### 4.3 Ayar kanonikleştirmesi {#4-3-gauge-canonicalisation}

`core.action.gauge`, hangi icraların "ayara kadar aynı" olduğuna karar
veren kanonikleştirmeyi sunar:

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
```

`canonicalise`, bitişik gözlem dizilerini daraltır
(`ε_observe ∘ ε_observe = ε_observe` eşgüçlülüğü), `steps` boş
olmadığında `activation_rank` değerini korur (`steps` boş olduğunda
`activation_rank = 0` olarak sıfırlar) ve artikülasyonu korur.
`gauge_equivalent`, her iki tarafı da kanonik biçime indirgeyerek
eşdeğerliğe karar verir.

### 4.4 ε-Denetimi {#4-4-ε-audit}

`core.action.verify`, işlemsel ε-denetimini sunar:

```verum
public type AuditVerdict is
    Consistent | TooWeak | TooStrong | GaugeMismatch;

public fn verify_epsilon(declared: Primitive, observed: Enactment) -> AuditVerdict;

public type ConsistencyReport is {
    epsilon: Text,
    declared_count: Int,
    consistent_count: Int,
    divergent_count: Int,
};

public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport;
```

`verify_epsilon`, *bildirilen* ε-koordinatının (kullanıcının
`@enact(epsilon = "ε_prove")` ile işaretlediği değerin) *gözlemlenen*
icrayla (yürütülen gerçek ilkeller zinciriyle) tutarlı olup olmadığını
denetler. Örneğin `ε_prove` bildirip hiç kanıt tanığı üretmemek
`TooStrong` sonucunu verir; yapıcı bir ilkel çalıştırırken `ε_observe`
bildirmek ise `TooWeak` verir. Denetim, CLI'a `verum audit --epsilon`
aracılığıyla bağlanmıştır.

---

## 5. `@enact` ek açıklaması {#5-the-enact-annotation}

```verum
@enact(epsilon: "ε_prove")
public fn prove_yoneda() -> Proven<Yoneda> using [Theorem];

@enact(epsilon: "ε_observe")
public fn read_state() -> State using [Database];

@enact("ε_construct")
public fn build_witness() -> Witness;
```

Üç eşdeğer yüzey biçimi:

| Biçim | İndirgeme |
|---|---|
| `@enact(epsilon: "...")` | adlandırılmış argüman iki nokta ⇒ `Binary { op: Assign, left: Path("epsilon"), right: Literal }` |
| `@enact(epsilon: "...")` | adlandırılmış argüman eşittir ⇒ aynı Binary Assign biçimi |
| `@enact("...")` | konumsal ⇒ çıplak metin sabiti |

`EnactAttr::from_attribute` ayrıştırıcısı üçünü de kabul eder.
Kanonikleştirme hem sekiz ilkel adını (`epsilon_prove` ve
`epsilon_decide` gibi ASCII yedeklerini `ε_prove`, `ε_decide`, …
biçimlerine eşleyerek) hem de Cantor normal biçimli sıral sayı
koordinatlarını (`"0"`, `"ω"`, `"ω+k"`, `"ω·n+k"`, `"ω²"`, `"Ω"`, ayrıca
`"omega"` ve `"omega^2"` gibi ASCII yazımlarını) kabul eder.

`verum audit --epsilon` (isteğe bağlı olarak `--format json` ile)
kökü `verum.toml` olan projeyi dolaşır ve ε-dağılımını yazdırır: her
ε-kovasında kaç bildirimin yer aldığını gösterir. Hatalı biçimlendirilmiş
işaretçiler (bilinmeyen ilkel veya sıral sayı, eksik argüman) düzeltme
önerisi için kanonik ilkel listesiyle birlikte işaretlenir.

---

## 6. Diakrisis belirtimiyle çapraz denetim {#6-cross-checking-against-the-diakrisis-specification}

DC katmanının Diakrisis belirtimi altı bölümden oluşur: temel ikili
ilkel (Blm 02), yedi kanonik işlem (Blm 03–05), Actic tarafı teoremleri
(Blm 06), sağlamlık argümanı (Blm 07–08) ve bir Verum standart
kütüphane eşlemesi (Blm 09). Verum'un uygulaması yedi ilkel ve kanonik
işlem adları için Blm 09 eşlemesiyle birebir örtüşür; üç noktada ayrışır:

| Yön | Diakrisis taslağı | Verum uygulaması |
|---|---|---|
| `activate_n(e, n: Ordinal)` | n sonluötesi bir Sıral Sayıdır (Ordinal) | n sonlu bir `Int` değeridir |
| `enact_par` anlambilimi | "gerçek paralel bileşim" (CCS tarzı) | `compose` (ardışık) ile gözlemsel olarak özdeştir — aynı gözlemlenebilir iz, CCS zamanlama katmanı yok |
| α ⊣ ε eşbirim özdeşliği | 108.T uyarınca katı (∞, ∞)-kategorik eşdeğerlik | ayar kanonikleştirmesine kadar gevşek 2-hücre |

Bu ayrışmalar bilinçli bir katmanlaşmadır: standart kütüphane katmanı
ikiliğin birinci dereceden türler ve sonlu aritmetik içinde
tanıklanabilen kısmını sunar, çekirdek katmanı ise katı / sonluötesi
biçimler için gereken mekanizmayı taşır.

---

## 7. Çözümlü örnek — `prove_yoneda` icrası {#7-worked-example-the-proveyoneda-enactment}

```verum
mount core.action.primitives.{EpsilonObserve, EpsilonMath, EpsilonProve};
mount core.action.articulation.{Articulation, articulation_new};
mount core.action.enactments.{Enactment, compose, primitive_enact, epsilon, is_adjoint};
mount core.action.verify.{verify_epsilon, verdict_as_text, Consistent};

fn main() {
    let alpha: Articulation = articulation_new(
        "lurie_htt",
        "Lurie 2009 — HTT 6.2.2.7",
        "yoneda_embedding_fully_faithful",
    );

    // Lurie HTT artikülasyonu üzerinde kanıt üreten bir icra oluştur.
    let e: Enactment = compose(
        primitive_enact(EpsilonObserve),    // diyagramı gözlemle
        compose(
            primitive_enact(EpsilonMath),   // matematiksel akıl yürütme adımı
            primitive_enact(EpsilonProve),  // tanığı üret
        ),
    );

    // Zincir ham ilkellerden oluşturulduğu için alpha_of "actic.raw" döndürür —
    // Lurie HTT artikülasyonunu bağlamak için epsilon(alpha) ile bileştir:
    let attached: Enactment = compose(epsilon(alpha.clone()), e);

    // Eklenim birimi: alpha_of artikülasyonu gidiş-dönüş olarak korur.
    assert(is_adjoint(alpha.clone(), attached.clone()));

    // ε-denetimi: bildirilen ε_prove gözlemlenen zincirle eşleşmelidir.
    match verify_epsilon(EpsilonProve, attached) {
        Consistent => print("ok"),
        other      => panic(verdict_as_text(other)),
    }
}
```

Örnek, üç işlemsel katmanı gösterir:

1. **İlkel bileşimi** — ε-ilkellerinin ardışık `then` zincirlemesi.
2. **Artikülasyon bağlama** — `compose(epsilon(α), e)`, ham bir zinciri
   belirli bir Zengin temele bağlı bir zincire yükseltir.
3. **Denetim** — `verify_epsilon`, bildirilen amacın (`ε_prove`)
   gözlemlenen zincirle tutarlı olup olmadığına karar verir.

---

## 8. Standart kütüphanede nereye bakılmalı {#8-where-to-look-in-the-standard-library}

| Yüzey | Kaynak |
|---------|--------|
| `core.action.*` iskeleti — türler, yapıcılar, dolaşım | `core/action/` |
| Articulation + α ⊣ ε çifti (`epsilon`, `alpha_of`) | `core/action/articulation.vr`, `core/action/enactments.vr` |
| `@enact` özniteliği ve `verum audit --epsilon` | `audit` modülü |
| `core.theory_interop` Yoneda / Kan / descent — ayrıca bkz. [MSFS koordinatı](msfs-coord.md) | `core/theory_interop/` |
| Diakrisis-kanonik takma adlar (`enact_then`, `enact_par`, `activate`, `activate_n`, `autopoiesis`) | `core/action/enactments.vr` |

---

## 9. İleri okuma {#9-further-reading}

- [İşlemsel tutarlılık](coherence.md) — `core/verify/coherence.vr`:
  AC/OC ikiliğini `@verify(coherent)` strateji katmanında işlevselleştiren
  `CoherenceCert` taşıyıcı protokolü. `verum audit --coherent` tarafından
  tüketilen çift yönlü α-cert ⟺ ε-cert tanığını sağlar.
- [Koordinat tutarlılığı + çerçeve sağlamlığı denetimleri](coord-consistency-audit.md)
  — derlem denetimi zamanında Articulation atıflarını çapraz denetleyen
  denetim gezginleri.
- [MSFS koordinatı](msfs-coord.md) — `core.theory_interop` ve
  Artikülasyonları tüketen `(Framework, ν, τ)` kafes izdüşümü.
- [Artikülasyon Hijyeni](articulation-hygiene.md) — tür düzeyinde
  OC/DC standart kütüphanesiyle eşleşen yüzey hijyeni denetimi.
- [Çerçeve aksiyomları](framework-axioms.md) — `@framework(name, citation)`
  aksiyomlarının çekirdeğe Artikülasyonları nasıl yerleştirdiği.

## Uygulama yüzeyi — çekirdek modülleri {#implementation-surface-kernel-modules}

α/ε çift yönlü sistemi üç çekirdek modülünde yer alır (tam güven
düzeni için bkz. [kernel-module-map](./kernel-module-map.md)):

| Modül | Rol |
|--------|------|
| `verum_kernel::eps_mu` | ε-μ tarzı tutarlılık mekanizması; `@verify(coherent_*)` stratejilerinin çağırdığı `check_eps_mu_coherence` (katı biçimde hata durumunda kapalı — fail-closed), `check_eps_mu_coherence_with_witness` ve `check_eps_mu_coherence_v3_final` (denetim kaydeden) yüklemlerini sunar. |
| `verum_kernel::diakrisis_bridge` | K-Round-Trip evrensel canonicalize işlemi için güvenilir sınır. Her `BridgeId` kabulü (admit), belirli bir Diakrisis ön baskı sonucunu (paragraf + teorem numarası) adlandırır — örn. `BridgeId::ConfluenceOfModalRewrite`, Diakrisis Teorem 16.10'a atıfta bulunur. Ön baskı kesinleşip sonuç yapısal bir algoritma olarak indiğinde ilgili kabul kaldırılır ve çağrı noktaları artık türetilebilen lemma üzerinden yeniden denetlenir. |
| `verum_kernel::adjoint_functor` | Ekli çiftler L ⊣ R — α ⊣ ε çiftinin örneklediği kategorik altyapı. |

`verum audit --bridge-admits` kapısı her etkin `BridgeId` kabulünü
(`verum_kernel::round_trip::enumerate_bridge_admits`) sıralayarak
sürüm başına IOU bildirimini (manifest) ortaya çıkarır; böylece
kullanıcılar hangi Diakrisis ön baskı sonuçlarının hâlâ kabul durumunda
olduğunu, hangilerinin kapatıldığını izleyebilir. Bundan ayrı olarak
`verum audit --bridge-discharge`, `apply kernel_*_strict(args)` çağrı
noktalarını dolaşır ve sabit değerli argüman çağrılarını
`verum_kernel::dispatch_intrinsic` üzerinden yeniden oynatır. Bkz.
[Denetim protokolü](../architecture-types/audit-protocol.md).

- Diakrisis Blm 12-actic — bu katmanın uyguladığı üst belirtim.
  Temel bölümler: Blm 02 (AC ilkeli ve ε-ilkeller listesi), Blm 04
  (108.T ikilik teoremi), Blm 09 (bu modülün birebir izlediği
  Verum standart kütüphanesi eşleme reçetesi).
