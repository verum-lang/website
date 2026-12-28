---
sidebar_position: 6
title: "CVE — ifade hijyeni (L6)"
description: "CVE çerçevesini felsefi tuzaklardan koruyan disiplin: ifade düzeyi yasakları, öz-uygulama denetimi ve çerçevenin kendisine karşı denetlendiği L6 katmanı."
slug: "/tr/docs/architecture-types/cve/articulation-hygiene"
locale: "tr"
canonicalId: "architecture-types/cve/articulation-hygiene"
canonicalSha256: "98d532ff264ec4eb"
---

# CVE — ifade hijyeni (L6) {#cve-articulation-hygiene-l6}

## Belge CVE öz-uygulaması {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "CVE-L6 articulation-hygiene discipline — register prohibitions + self-reference operator",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.Some(SelfReferenceWitness {
        operator:       "the CVE-L6 hygiene check applied to this very page",
        fixed_point:    "this page surviving its own three register prohibitions",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §6.10 self-application — the framework survives its own articulation hygiene"
        ),
    }),
}
```

`Lifecycle`: `[T]` L6 öz-sağkalım teoremi (kendisine uygulanan
çerçeve üç ifade düzeyi yasağını sağlar — aşağıda §4’e bakınız).
`self_reference` alanı `None` değildir çünkü bu sayfa kendisini
denetleyen kontrolün bizzat kendisini belgeler.

CVE çerçevesi özyinelemeli olarak öz-uygulamalıdır: diğer her yapıta
sorduğu aynı üç soruyu *kendisine* de sorar. Çerçeveye taşıyıcı
statüsünü veren şey bu özyinelemeli uygulamadır — kendi söz dağarcığı
içinde kendisini ifade edemeyen bir çerçeve, yapısı gereği,
sınıflandırdığını iddia ettiği yapıtlardan daha zayıftır.

**İfade hijyeni**, öz-uygulamayı küçük ama iyi bilinen bir felsefi
tuzaklar sınıfından koruyan disiplindir. Hijyen, CVE katmanı **L6**
düzeyinde — çerçevenin kendisine karşı denetlendiği katmanda — işler.

Bu sayfa ifade düzeyi yasaklarını, öz-uygulama denetimini ve
Verum’un ihlalleri nasıl ortaya çıkardığını belgeler.

## 1. Neden bir ifade disiplini? {#1-why-an-articulation-discipline}

CVE çerçevesi bir meta-disiplindir. Şunlara uygulanır:

- sıradan kod (L0),
- kanıt terimleri (L1),
- kanıt yöntemleri (L2),
- meta-kuramlar (L3),
- mimari şekiller (L4),
- denetim raporları (L5),
- çerçevenin kendisi (L6).

L6’da çerçeve, *çerçevenin kendisine* uygulanmaktadır. Bu özyineleme,
dil felsefesinden bilinen iyi tanımlanmış anti-kalıplara yol açar:

- **Operatörsüz öz-gönderim.** Önermenin *hangi ifade düzeyinde*
  yer aldığını belirtmeden "bu cümle yapıcıdır" iddiasında bulunmak.
- **İfade düzeyi çakışması.** Tek bir önermede nesne düzeyi ve
  meta-düzey söz dağarcığını karıştırmak.
- **Dayanaksız evrensellik.** Evrenselliğin hangi katmana
  uygulandığını belirtmeden "her iddia C-tiplidir" demek.

Bu tuzaklar incedir. Geliştirme sırasında bariz hatalar olarak
ortaya çıkmazlar; *denetim güncesinde mantıksal tutarsızlık* olarak
belirirler. İfade hijyeni onları ortaya çıkmadan yakalar.

## 2. İfade düzeyi yasağı disiplini {#2-the-register-prohibition-discipline}

Verum’un ifade hijyeni L6’da üç ifade düzeyi yasağını zorunlu kılar:

### 2.1 Yasak 1 — operatörsüz öz-gönderim yasaktır {#2-1-prohibition-1-no-self-reference-without-operator}

Denetim güncesindeki her CVE ifadesi uygulandığı katmanı BELİRTMEK
ZORUNDADIR. "Bu yapıt C-V-E’dir" biçimindeki bir ifade yalnızca
katman açık olduğunda kabul edilir:

- Geçerli: "CVE-L0’da `add(2, 3) = 5` C-V-E’dir."
- Geçerli: "CVE-L4’te `payment.checkout` Shape’i C-V-E’dir."
- Geçersiz: "X, C-V-E’dir." (hangi katman? nesne? kanıt? çerçeve?)

İfade düzeyi karıştırma ve gözlemci/düzey uyuşmazlıkları tip sistemi
düzeyinde
[`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006)
ve
[`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
ile yakalanırken, açık bir operatör tanığı olmayan öz-gönderimli
şekiller
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
anti-kalıbını tetikler.

### 2.2 Yasak 2 — nesne düzeyi ile meta-düzeyi karıştırmak yasaktır {#2-2-prohibition-2-no-mixing-object-level-and-meta-level}

Tek bir önerme içinde tüm terimler aynı katmanda bulunmalıdır. L0 söz
dağarcığını L4 söz dağarcığıyla birleştiren bir cümle bir ifade
düzeyi çakışmasıdır:

- Geçerli: "`f` işlevi (L0) `Int { self > 0 }` iyileştirme türüne sahiptir."
- Geçerli: "`payment.checkout` cog’u (L4) `Theorem` Lifecycle değerine sahiptir."
- Geçersiz: "`f` işlevi `Theorem` Lifecycle değerine sahiptir." —
  `f` L0’dır; `Lifecycle` L4’tür. İfade bir düzey çakışmasıdır.

### 2.3 Yasak 3 — dayanaksız evrensellik yasaktır {#2-3-prohibition-3-no-ungrounded-universality}

Evrensel nicelemeler (∀, "her", "her zaman") üzerlerinden
nicelendikleri katmanı belirtmelidir:

- Geçerli: "Açıklamalı her cog (L4) bir Lifecycle taşır."
- Geçerli: "Her çekirdek kuralı (L1/L2) MSFS yansıma kulesinin BoundedByOneInaccessible aşamasında (L3) kabul edilebilir."
- Geçersiz: "Her iddia C-tiplidir." (hangi katman üzerinde? yalnız L0 mı? tüm katmanlar mı?)

Dayanaksız evrensellik üçü arasında en ince olanıdır: dayanaksız
ifade her katmanda doğru *olabilir*, ancak niceleme aralığı tanımlı
olmadığı için denetim bunu mekanik olarak doğrulayamaz.

## 3. L6 denetim kapısı {#3-the-l6-audit-gate}

Bunlar denetim iddiaları için inceleme ölçütleridir. Mevcut
`verum audit --bundle`, tüm tanılar, atıflar ve rapor alanları
üzerinde evrensel bir L6 öz-uygulama denetimi gerçekleştirmez.
`l4_load_bearing: false` ile yürütme tanıları üretir; bu durum, her
ifade kuralının denetlendiğinin kanıtı olarak sunulmamalıdır. Bkz.
[denetim protokolü](../audit-protocol.md).

CVE ifade hijyeni bandındaki (`AP-033`..`AP-040`) yapısal tip
düzeyindeki yüklemler `crates/verum_kernel/src/arch_anti_pattern.rs`
içinde gerçekleştirilmiştir. Derleyicinin ATS-V aşaması (`phase_ats_v`)
sırasında `AP-033`, `AP-035` (`strict: true` aracılığıyla), `AP-037` ve
`AP-038` doğrudan ayrıştırılmış `@arch_module` biçimlerine bağlıdır;
`has_plan_attribute` (`AP-034`), `in_mature_corpus` (`AP-035` külliyat
bayrağı), `observer_role_register_mismatches` (`AP-036`) ve
`self_module_path` (`AP-040`) henüz `phase_ats_v` tarafından
doldurulmamaktadır (ve `parse_foundation` yalnızca altı CHL temelini
kabul ettiğinden `AP-039` şu anda programatik çekirdek bağlamları ve
birim/sonda testleri aracılığıyla sınanmaktadır).

## 4. Öz-uygulama — çerçeve sağ kalıyor mu? {#4-self-application-does-the-frame-survive}

İfade hijyeninin belirleyici sınaması, CVE çerçevesinin kendisine
uygulandığında üç ifade düzeyi yasağını *sağlayıp sağlamadığıdır*.
Yanıt **evet**tir — tasarım gereği.

Çerçevenin öz-uygulaması:

- *"CVE çerçevesi yapıcı mıdır?"* — Evet, CVE-L6’da. Çerçeve Verum
  türleri ve denetim yönlendiricileri olarak gerçekleştirilmiştir.
- *"CVE çerçevesi doğrulanabilir midir?"* — Evet, CVE-L6’da.
  CVE-glifi-kural manifestosu sayılabilir ve denetlenmiştir.
- *"CVE çerçevesi yürütülebilir midir?"* — Evet, CVE-L6’da. Her
  denetim kapısı çalıştırılabilir bir alt komuttur.

Her yanıt kendi katmanını (CVE-L6) belirtir. Her yanıtın söz dağarcığı
L6 içinde kalır. Evrensellik belirli katmana dayandırılmıştır.

Dolayısıyla çerçeve kendi ifade hijyeninden *sağ çıkar*. CVE’yi
bir uzlaşımdan ziyade bir temel olmaya elverişli kılan özellik budur.

## 5. Yasaklar neden gereklidir {#5-why-the-prohibitions-are-necessary}

Doğal bir kuşkuculuk: *"çerçeve dikkatli uygulamayla sağ kalıyorsa,
yasakları neden açıkça ortaya koyalım?"*

Yanıt: yasaklar çerçevenin *tasarlanan* kullanımını değil, *amaçlanmayan*
kullanımını korur. CVE’yi benimseyen bir kod tabanı, düzyazısı hijyen
disiplinini ihlal eden denetim raporları üretebilir. L6 inceleme
ölçütleri olmadan ifade düzeyi ihlalleri denetim güncesine sessizce
yayılır.

Dolayısıyla yasaklar, tip denetleyicisinin kaynak kod üzerinde bir
kalite kapısı olmasına benzer biçimde *denetim güncesi üzerindeki
kalite ölçütleridir*. İkisi de sessizce hatalı olan yapıtların
üretime ulaşmasını önler.

## 6. Yaygın L6 ifade düzeyi yasağı tetikleyicileri {#6-common-l6-register-prohibition-triggers}

Üç örüntü L6 inceleme ölçütlerini en sık ihlal eder:

**Tetikleyici 1.** Mimari bir kavramı betimlemek için nesne düzeyi
söz dağarcığı kullanan bir tanı iletisi:

- Geçersiz: "Bu *işlev* Theorem Lifecycle değerine sahip."
- Geçerli: "Bu *cog* Theorem Lifecycle değerine sahip."

**Tetikleyici 2.** Katmanı belirtmeden katmanlar arasında toplama
yapan bir denetim özeti:

- Geçersiz: "Toplam yapıcı yapıt: 1024."
- Geçerli: "Toplam CVE-L0 yapıcı yapıt: 1024. Toplam CVE-L4 yapıcı yapıt: 64."

**Tetikleyici 3.** Katman geçişini belgelemeden bir sonucu yükselten
çerçeve atfı:

- Geçersiz: "`@framework(joux_2009, "Theorem 4.2")` altında atıf yapıldı."
- Geçerli: "`@framework(joux_2009, "Theorem 4.2 — generic group lower bound")` altında atıf yapıldı."
  (atıf *hangi tür* teoremin *hangi katmanda* olduğunu belirtir)

Her tetikleyici için düzeltmeler günce incelemesi ve tanı yazımı
sırasında mekaniktir.

## 7. L6 ↔ CVE-AH bağlantısı {#7-the-l6-cve-ah-connection}

L6’daki ifade hijyeni, dört taşıyıcı anti-kalıp üzerinden CVE ifade
hijyeni bandına bağlanır:

- [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
  — gözlemci rolü, önerme içeriğinin ifade düzeyiyle uyuşmaz.
  MTAC’ın [`AP-029 MissedAdjoint`](../anti-patterns/mtac.md#ap-029)
  anti-kalıbından farklıdır: `AP-029` mimari kararlarda (ters ekleniği
  olmadan iddia edilen bir yeniden düzenleme) tetiklenir; `AP-036`
  gözlemci düzeyinin ve önerme içeriğinin çeliştiği denetim güncesi
  düzyazısında tetiklenir.
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  — beyan edilmiş `CognitiveSubstrate` içermeyen katı kip `[T]` cog.
  Dayanağın öz-beyanı L6 hijyeninin parçasıdır; bkz.
  [genel bakış §4.1 dayanak beyanı](./overview.md#substrate-disclosure).
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  — beyan edilmiş `FormalAnchoring` içermeyen CHL dışı temel
  (`CustomFoundation`) altındaki `[T]` cog. Mimari yasa yalnızca
  paralel temellendirme açıkça adlandırıldığında alanlar arasına
  genişler; bkz.
  [genel bakış §4.2 biçimsel temellendirme sınırı](./overview.md#anchoring-disclosure).
- [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
  — beyan edilmiş `SelfReferenceWitness` içermeyen öz-gönderimli
  `Shape` örüntüsü. Aşağıdaki
  [öz-gönderim disiplinini](#self-reference-spec) ("asla öz-X değil,
  her zaman operatör + sabit nokta") işlevselleştirir. Mimari
  revizyon açık değişmezi **R4**’ü kapatır.

Birlikte ele alındığında, L6 günce inceleme kuralları düzyazı düzeyindeki
ifade düzeyi çakışmalarını kapsarken `AP-036`, `AP-038`, `AP-039` ve
`AP-040` tip sistemi düzeyindeki düzey çakışmalarını ve tanıksız
öz-gönderimli yapıları yakalar.

## 8. Öz-gönderim: tip düzeyinde bir disiplin olarak operatör + sabit nokta {#self-reference-spec}

> **Bölüm bildirimleri.**
> `FormalAnchoring`: `CurryHowardLawvere` — Banach / Tarski / Adamek
> tümü CHL temellendirmesi içinde yer alır (kategorik sabit nokta
> teoremleri). `Substrate`: `AnalyticDecompositional`. `Lifecycle`:
> `[T]` Mimari yasa teoremi
> ([`AP-040`](../anti-patterns/articulation.md#ap-040) üzerinden
> işlevselleştirilir).

İfade hijyeni ilkesi, CVE kapanışının **öz-gönderimli yapılara**
özelleştirilmesidir; CVE-L4’te (mimari yasa) ifade edilir ve CVE-L0’da
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
aracılığıyla işlevselleştirilir:

> **İlke (CVE-L4).** CVE-L0’da kabul edilen her öz-gönderimli $X$
> yapısı için yapının kimliği, çıplak "$X$, $X$’tir" iddiası değil,
> CVE-L4 tarafından atıf yapılan bir sabit nokta teoremi altında
> açıkça adlandırılmış bir $\mathcal{T}_X$ operatörünün
> $\mathrm{Fix}(\mathcal{T}_X)$ sabit noktasıdır.

CVE ayrışımı:

| Eksen | Gerçekleştirim |
|---|---|
| **C** | $\mathcal{T}_X$ operatörü **yapıcı** olarak verilir — argüman üzerinde açık bir dönüşüm kuralı |
| **V** | sabit noktanın varlığı bir sabit nokta teoremiyle **kanıtlanır**: daraltıcı operatörler için Banach, monotonlar için Tarski–Knaster, eş-tam kategorilerdeki sürekli funktorlar için Adamek |
| **E** | sabit nokta **hesaplanır** — $x_{n+1} = \mathcal{T}_X(x_n)$, $x = \lim x_n$ yinelemeleri bir programdır |

İlke, öz-gönderimin ortaya çıktığı her alanda geçerlidir:

| Alan | Öz-X biçimi | İfade hijyeni |
|---|---|---|
| Matematik | "kendisini içermeyen tüm kümelerin kümesi" | böyle bir noktanın var ve tek olduğu bir kategoride operatör + sabit nokta |
| Yazılım mühendisliği | kendi kodunu değiştiren kod | tip güvenli meta-programlama ortamı; önce dönüşüm operatörünü kur, sonra kararlı noktayı bul |
| Hukuk sistemi | kendi değişikliğini düzenleyen bir anayasa | biçimsel bir değişiklik prosedürü (operatör) + değişiklik yinelemelerinden sağ çıkan kararlı anayasa olarak sabit nokta |
| Yapay zekâ mimarisi | kendi eğitim sürecini değiştiren süreç | meta-öğrenme operatörü + meta-eğitimden sağ çıkan kararlı mimari olarak sabit nokta |
| Örgütsel yapı | kendisini yeniden yapılandıran bir örgüt | biçimsel yeniden yapılandırma prosedürü (operatör) + kararlı yapı olarak sabit nokta |

İfade hijyeni tekniği, imkânsızlık (no-go) teoremleri ailesinin
(Russell, Gödel, Tarski, Lawvere ve genellemeleri) **yapıcı
aşımıdır**. Bu teoremler şunu gösterir: tam bir sistemde her
"öz-X" formülasyonu bir paradoksa yol açar. Hijyen, paradoksa
düşmeden öz-gönderimli yapılarla çalışmanın işlemsel bir yolunu
sunar: "öz-X" yerine uygun bir kategoride bir operatör ve onun
sabit noktası. Yalnızca matematikte değil, bu imkânsızlık
teoremlerinin benzerlerinin işlediği her alanda (hesaplanabilirlik
kuramı üzerinden yazılım sistemleri, bütünsel öz-doğrulama üzerine
imkânsızlık teoremleri üzerinden hukuk sistemleri vb.) uygulanabilir.

İşlemsel okuma: **CVE-L0’da (nesne düzeyi), öz-gönderimli bir iddia
yalnızca bir CVE-L4 sabit-nokta-sınıfı teoremi altında açıkça
adlandırılmış bir operatörün sabit noktası olarak yeniden ifade
edildiğinde kabul edilebilir.** Açık bir `SelfReferenceWitness`
olmadan her CVE-L0 öz-gönderimli `Shape` bildirimi işlemsel olarak
bir Russell paradoksu inşasından ayırt edilemez; çıplak "X, X’tir"
iddiası (veya onun CVE-L0 benzerleri — `composes_with` içinde
kendisine atıf yapan bir cog, cog’un kendi holonunu hedefleyen bir
yetki, kendi değişiklik sürecini onaylayan bir anayasa)
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
anti-kalıbını tetikler (katı kipte `Error`, aksi durumda `Warning`).

Verum bu disiplini iki birinci sınıf tür ve bir özel anti-kalıp
aracılığıyla işlevselleştirir.

### 8.1 İki birinci sınıf tür {#8-1-the-two-new-types}

#### Evrensel-özellik sınıflandırıcısı {#fixpoint-class-universal}

Kategorik olarak bir sabit nokta teoremi, seçilen bir $\mathcal{C}$
kategorisi ve seçilen bir $\mathcal{E} \subseteq \mathrm{End}(\mathcal{C})$
endomorfizm sınıfı için her $\mathcal{T} \in \mathcal{E}$
operatörünün bir $\mathrm{Fix}(\mathcal{T})$ sabit noktasına sahip
olduğu — ve uygulanabilir olduğunda bu sabit noktanın tek olduğu —
iddiasıdır. Dolayısıyla sabit nokta tanıklarının türü
$(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ üçlüsüyle
indekslenir:

$$
\mathrm{FixpointClass} \;\cong\;
  \sum_{\mathcal{C} : \mathrm{Cat}}
    \sum_{\mathcal{E} : \mathrm{Sub}(\mathrm{End}(\mathcal{C}))}
      \mathrm{Theorem}\bigl(\forall\, \mathcal{T} \in \mathcal{E}.\;
        \exists\, \mathrm{Fix}(\mathcal{T})\bigr).
$$

Verum tarafındaki `FixpointClass`
(`core.architecture.types.FixpointClass`, karşılığı
`verum_kernel::arch::FixpointClass`) bu evrensel sınıflandırıcıyı
doğrudan gerçekleştirir: her bileşenin ayrı bir enum olduğu
$(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$
kayıt türüdür:

```verum
public type FixpointCategory is
    | CompleteMetricSpace
    | CompleteLattice
    | CocompleteCategory
    | CustomCategory(Text);

public type EndomorphismClass is
    | Contracting
    | Monotone
    | ContinuousFunctor
    | CustomEndomorphismClass(Text);

public type FixpointTheorem is
    | Banach
    | Tarski
    | Adamek
    | Custom(Text);

public type FixpointClass is {
    category: FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem: FixpointTheorem,
};
```

Adlandırılmış üç teorem — Banach, Tarski–Knaster, Adamek — kanonik
$(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ üçlülerini
sabitleyen **akıllı kurucular** tarafından üretilir:

| Akıllı kurucu | $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ | Teklik |
|---|---|---|
| `fixpoint_class_banach()` | (`CompleteMetricSpace`, `Contracting`, `Banach`) | tek |
| `fixpoint_class_tarski()` | (`CompleteLattice`, `Monotone`, `Tarski`) | varlık garantili; teklik koşullu |
| `fixpoint_class_adamek()` | (`CocompleteCategory`, `ContinuousFunctor`, `Adamek`) | kanonik izomorfizme kadar tek (başlangıç cebiri) |
| `fixpoint_class_custom_fixpoint(citation)` | (`CustomCategory(citation)`, `CustomEndomorphismClass(citation)`, `Custom(citation)`) | atıf yapıldığı gibi |

Bir tanık, `fixpoint_class_banach()` çağrılarak ergonomik biçimde
oluşturulur (çekirdek tarafındaki `verum_kernel::arch::FixpointClass::banach()` ile
eşleşir) ve kategori ile endomorfizm sınıfını düz bir etiketin
içine gizlemek yerine birinci sınıf sorgulanabilir alanlar olarak
dışa açar.

Üçlü **açıktır**: diğer adlandırılmış teoremler (Knaster–Tarski
kafes varyantı, dcpo’lar üzerinde Kleene sabit noktası, kompakt
dışbükey kümelerin sürekli öz-gönderimleri için Brouwer, cebirsel-topolojik
gönderimler için Lefschetz, ...) bir `@framework(...)` atfı taşıyan
`fixpoint_class_custom_fixpoint(citation)` aracılığıyla kabul
edilir ve `verum audit --framework-axioms` üzerinden listelenebilir.
Bir projenin çerçeve kayıt defterine yeni sabit nokta teoremleri
eklendikçe evrensel sınıflandırıcı hiçbir enum değiştirilmeden
genişler.

Çift taraflı eşlik: her akıllı kurucu ve her bileşen enum varyantı
`crates/verum_kernel/tests/k_arch_v_alignment.rs` içindeki
`pin_fixpoint_class_four_canonical` tarafından sabitleme testine
tabi tutulur.

**`SelfReferenceWitness`**
(`core.architecture.types.SelfReferenceWitness`), operatör + sabit
nokta çiftini ve atıf yapılan sabit nokta sınıfını paketler:

```verum
public type SelfReferenceWitness is {
    operator: Text,        // T_X’i uygulayan cog’a giden yol
    fixed_point: Text,     // Fix(T_X)’i uygulayan cog’a giden yol
    fixpoint_class: FixpointClass,
};
```

Tanık, `purpose`, `substrate`, `anchoring` ve `e_sense` ile
birlikte `ShapeDeclarations.self_reference: Maybe<SelfReferenceWitness>`
(`core.architecture.types.ShapeDeclarations`) içinde yer alır.
`AP-040`’ın `crates/verum_kernel/src/arch_anti_pattern.rs` içindeki
`check_self_reference_without_operator` yüklemi, `Shape`’i bir öz-X
örüntüsü sergileyen herhangi bir cog’un `None` olmayan bir tanık
taşımasını zorunlu kılar.

### 8.2 Algılama kuralı (AP-040) {#8-2-the-detection-rule-ap-040}

`verum_kernel::arch_anti_pattern::check_self_reference_without_operator`
içinde (çekirdek birim testleri ve `arch_probe` tarafından sınanır;
`ctx.self_module_path` henüz `phase_ats_v` veya `verum audit --arch-corpus`
tarafından doldurulmamaktadır), bir cog’un `Shape`’i `self_path` boş
olmadığında ve şu koşullardan en az biri sağlandığında bir **öz-X
örüntüsü** sergiler:

1. Cog’un kendi modül yolu (`self_path`) `composes_with` içinde yer
   alır (en yaygın varyant).
2. `exposes` veya `requires` içindeki bir `Capability.Read` veya
   `Capability.Write` girdisi, etiket dizgesi `self_path` içeren bir
   kaynağı hedefler (örneğin `synarc.governance.constitution` cog’undan
   `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`).
3. `exposes` veya `requires` içinde etiketi `self_path` içeren bir
   `Capability.CustomCapability(tag)` bulunur (örneğin `synarc:holon/<self>`).

Öz-X mevcut olduğunda, `Shape.declarations.self_reference` açık
bir tanık taşımadığı sürece `AP-040` tetiklenir (katı kipte
`Error`, aksi durumda `Warning`).

### 8.3 İşlenmiş örnek — bir anayasa değişikliği cog’u {#8-3-worked-example-a-constitution-amendment-cog}

**Tanıksız (`self_module_path` sağlandığında AP-040 tetikler):**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // SELF
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    // bildirimler atlanmış: katı kip AP-037/AP-038’i tetikler ve AP-040
    // self_module_path denetlendiğinde tanıksız öz-gönderimi reddeder
)
module synarc.governance.constitution;
```

Cog `composes_with` içinde kendisine atıf yapmaktadır (Russell
paradoksu biçimi: "anayasa, anayasadan oluşur").
`check_self_reference_without_operator` kapsamında katı kip bildirimi
`Error` şiddetinde reddeder.

**Tanıklı (AP-037, AP-038 ve AP-040 tarafından kabul edilir):**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // SELF, tanıklı
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Constitutional amendment ratification fixed point",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: fixpoint_class_banach(),
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

Tanık çıplak öz-X’i şöyle yeniden ifade eder: *anayasa, Banach
teoremi altında değişiklik operatörünün tek sabit noktasıdır*.
`self_reference` mevcut olduğu için `AP-040` cog’u kabul eder;
`fixpoint_class_custom_fixpoint(citation)` aracılığıyla sağlanan
herhangi bir özel sabit nokta teoremi, `verum audit --framework-axioms`
komutunun atıf yapılan temeli listeleyebilmesi için bir
`@framework(...)` işaretçisiyle eşleştirilir.

### 8.4 Mevcut zincir özelliklerine uygulanan disiplin {#8-4-the-discipline-applied-to-existing-chain-features}

Öz-gönderime benzeyen çeşitli zincir düzeyi kavramlar operatör + sabit
nokta olarak ifade edilir. Aşağıdaki yollar Verum derleyici/stdlib
ağacındaki değil, **chain** projesindeki modülleri adlandırır —
hiçbiri `core/` veya `crates/` altında çözümlenmez ve açıklayıcı dış
örneklerdir:

| Kavram | Operatör | Sabit nokta | Sınıf |
|---|---|---|---|
| Doğrulayıcı kümesi rotasyonu (§A2.6) | `synarc.consensus.rotation_operator` | etkin doğrulayıcı kümesi | `fixpoint_class_tarski()` (pay ağırlıklı kafes üzerinde monoton) |
| Holon eş-tümevarımsal korunaklılık (§L6) | `synarc.cognition.holon_operator` | N derinliğinde öz-benzer holon | `fixpoint_class_adamek()` (eş-cebir üzerinde sürekli funktor) |
| Diakrisis kanonik ifadesi (§A1.1) | `core.math.diakrisis.canonicalize` | tek kanonik biçim | `fixpoint_class_banach()` (Bures metriğinde daraltıcı) |
| Denetim paketi öz-uygulaması (§L4) | `chain.audit.self_audit` | `[T]`-statülü denetim cog’u | `fixpoint_class_custom_fixpoint("CVE chronicle self-application")` |

Bunların her biri meşru bir öz-gönderimdir çünkü cog operatörü ve
sabit noktayı açıkça beyan eder. `AP-040`, tanık beyan etmeden
öz-gönderim sergileyen cog’ları yakalar.

## 9. Uygulanan disiplin — bir günce inceleme örneği {#8-the-discipline-applied-a-real-example}

Günce düzyazısı üzerinde kısa bir işlenmiş L6 inceleme örneği. Bir
denetim güncesi notunun şunları içerdiğini varsayalım:

```text
gate: counterfactual
verdict: "every counterfactual scenario is HoldsBoth"
```

Yasak 3’e göre yapılan inceleme *dayanaksız evrenselliği* işaretler
— hangi senaryolar üzerinde? Tüm olası senaryolar mı, beş girdili
varsayılan batarya mı, yoksa özel çiftler mi?

Açık kapsamla yeniden yazılmış hâli:

```text
gate: counterfactual
verdict: "the identity_holds_both entry in the five-entry default battery reports HoldsBoth"
```

Kapsamlandırılmış ifade tam girdiyi ve karar dalını adlandırır,
böylece bir denetçi iddiayı doğrudan
`target/audit-reports/counterfactual.json` üzerinden doğrulayabilir.

## 10. Çapraz referanslar {#9-cross-references}

[Üç eksen §5](./three-axes.md#5-cross-references) içinde tanıtılan
uzlaşıma göre ilişki işaretçileri:

- *çerçeve:* [CVE genel bakış](./overview.md) — evrensel CVE
  mimari yasası (bu sayfa L6’yı işlevselleştirir).
- *çerçeve:* [Üç eksen](./three-axes.md) — bu sayfanın L6
  öz-uygulamasını denetlediği C/V/E eksenleri.
- *çerçeve:* [Yedi katman](./seven-layers.md) — L6’nın katmanlaşmada
  bulunduğu yer.
- *işlevselleştirme:* [`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006)
  ve [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
  — ifade düzeyi çakışmaları için tip sistemi karşılıkları.
- *işlevselleştirme:* [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  — dayanak öz-beyanı (bkz.
  [genel bakış §4.1](./overview.md#substrate-disclosure)).
- *işlevselleştirme:* [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  — biçimsel temellendirme sınırı (bkz.
  [genel bakış §4.2](./overview.md#anchoring-disclosure)).
- *işlevselleştirme:* [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
  — öz-gönderim operatör+sabit-nokta disiplini (bkz.
  [yukarıda §8](#self-reference-spec)).
- *işlevselleştirme:* [Denetim protokolü](../audit-protocol.md) —
  kapı çalıştırıcısı ve `--bundle` tanılarının kapsamı.
