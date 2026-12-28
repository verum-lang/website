---
sidebar_position: 5
title: "CVE — yedi katman (L0 .. L6)"
description: "Aynı üç CVE sorusu nesne, kanıt, yöntem, temel, biçim, iletişim ve çerçeve katmanlarında farklı yanıtlar verir. Yedi katmanlı katmanlaştırma Verum'un denetim kapılarını düzenler."
slug: "/tr/docs/architecture-types/cve/seven-layers"
locale: "tr"
canonicalId: "architecture-types/cve/seven-layers"
canonicalSha256: "d907d5cf43c9d317"
---

# CVE — yedi katman (L0 .. L6) {#cve-seven-layers-l0-l6}

## Belge CVE öz-uygulaması {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "stratification of CVE application into seven layers + Verum-to-spec mapping",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: Yedi katmanlı katmanlaştırma `[D]` Tanımı (katmanlar burada
tanımlanır; gözden geçirme
[mimari revizyonlar kroniği](./architectural-revisions.md) üzerinden yapılır).

CVE çerçevesi üç soru sorar: *yapıcı mı? doğrulanabilir mi?
yürütülebilir mi?* Bu soruları *aynı yapıta* farklı soyutlama
katmanlarında sormak farklı yanıtlar üretir — ve kategori hatalarından
kaçınmak için katmanlar ayrı tutulmalıdır.

Katmanlaştırmanın işlemsel bir anlamı vardır: bir katmandaki CVE kapanışı
denetimi bir araç kümesi kullanırken, başka bir katmandaki denetim farklı
bir araç kümesi kullanır. **Katmanları karıştırmak**, bir savın *hangi
düzeyde* yer aldığındaki belirsizliğe gizlenen yakalanması güç kusurların
tipik bir kaynağıdır. Yedi katmanlı küme, her işlemsel aracın hitap
ettiği yapıt türleri arasında temiz bir ayrım sağlayan bir **çalışma
kümesidir**; daha kaba katmanlaştırmalar araç sınıflarını tek bir
katmanda karıştırır, daha ince katmanlaştırmalar ise katmanlar arası
yinelemeler üretir. Bu seçim dogmatik değil işlemseldir; sistematik
gözlemler mevcut katmanlaştırmanın katmanlar arası sızıntılar veya araç
yinelemeleri ürettiğini gösterdiğinde, katman sayısının gözden
geçirilmesi [mimari revizyonlar kroniği](./architectural-revisions.md)
üzerinden kaydedilir.

Verum, CVE uygulamasını L0'dan L6'ya kadar **yedi katmana** ayırır. Her
denetim kapısı belirli bir katmanı hedefler; `verum audit --bundle`
yapılandırılmış kapıları düzenler ve katmana özgü yükümlülükleri
birbirine karıştırmadan kapı bazında yürütme tanılamalarını kaydeder
(bkz. aşağıdaki §9).

Bu sayfa yedi katmanı, her katmanın ne sorduğunu ve her katmanda hangi
denetim kapısının çalıştığını ortaya koyar.

## 1. Bir bakışta yedi katman {#1-the-seven-layers-at-a-glance}

| Katman | CVE sorusunun öznesi | Örnek soru |
|---|---|---|
| **L0** | Nesnenin kendisi — kod, değer, teorem ifadesi | "`add(2, 3) = 5` C-V-E midir?" |
| **L1** | Kanıt — kanıt terimi veya sertifikası | "`add(2, 3) = 5`'in *kanıtı* C-V-E midir?" |
| **L2** | Kanıt yöntemi — taktik / doğrulama stratejisi | "Kullanılan *taktik* C-V-E midir?" |
| **L3** | Kanıt yönteminin temeli — meta-kuram | "ZFC + 2-erişilmez (2-inacc) C-V-E midir?" |
| **L4** | Kanıtı taşıyan mimari biçim | "Cog'un `Shape` bildirimi C-V-E midir?" |
| **L5** | Kanıtın bir okuyucuya iletilmesi | "Denetim raporu C-V-E midir?" |
| **L6** | Çerçevenin kendisi — CVE'nin CVE'ye uygulanması | "CVE, C-V-E midir?" |

Her denetim kapısının bir katmanı vardır. Bir kapının kararını
normalleştirmeden farklı katmanlardaki kapılarla birleştirmek bir
kategori hatasıdır.

## 2. L0 — nesne {#2-l0-the-object}

**Özne:** doğruluğu söz konusu olan yapıt — bir fonksiyon gövdesi, bir
değer, bir teorem ifadesi, bir yapılandırma sabiti.

**C sorusu:** yapıtın bir kurucusu var mı — onu üreten bir yordam mevcut mu?

**V sorusu:** yapıtın bir denetimi var mı — onu doğrulayan bir yordam mevcut mu?

**E sorusu:** yapıt çalıştırılabilir koda indirgeniyor mu?

**Bu katmandaki denetim kapısı:** `verum check` ve `verum verify` L0
üzerinde çalışır. Tür denetleyicisi C'yi doğrular; biçimsel doğrulama
motoru V'yi denetler; AOT derleyicisi E'yi doğrular.

**Örnek:** bir ödeme işleme cog'undaki `@verify(formal)` fonksiyonu. L0
şunu sorar: *bu fonksiyon yapıcı olarak tanımlanmış, biçimsel olarak
denetlenebilir ve AOT ile derlenebilir mi?* Derleyici her üçünü de yanıtlar.

## 3. L1 — kanıt {#3-l1-the-proof}

**Özne:** yapıtın kendisi değil, onun kanıtı — kanıt terimi, kanıt
sertifikası, çekirdek boşaltım (discharge) tanığı.

**C sorusu:** kanıtın yapıcı bir kanıt terimi var mı?

**V sorusu:** kanıt terimi yeniden denetlenebilir mi?

**E sorusu:** kanıt terimi (tipik olarak etkisiz / no-op) bir hesaplama
yapıtına indirgeniyor mu?

**Bu katmandaki denetim kapısı:** `verum audit --kernel-recheck`, proje
modül kümesindeki çekirdekçe yeniden denetlenebilir her öğeyi gezer ve
kanıt terimini güvenilir tabana karşı yeniden denetler.

**Bu katman L0'dan neden ayrıdır:** bir fonksiyon, açık bir kanıt teslim
edilmeden (L1) doğru (L0) olabilir. Bir fonksiyonun, çekirdeğin yeniden
denetlemediği (L1 V-yok) bir kanıtı (L1 C-pozitif) bulunabilir.

## 4. L2 — kanıt yöntemi {#4-l2-the-proof-method}

**Özne:** kanıtın *nasıl* üretildiği — taktik, doğrulama arka ucu veya
sentez araması.

**C sorusu:** taktik yapıcı mı?

**V sorusu:** taktiğin çıktısı, belirli arama motorundan bağımsız olarak
yeniden denetlenebilir mi?

**E sorusu:** taktik yürütülüyor mu?

**Bu katmandaki denetim kapısı:** `verum audit --kernel-soundness`
kural listesi sapmasını denetler ve `target/audit-reports/kernel-soundness/`
altında **Coq** (`kernel_soundness.v`) ve **Lean 4** (`KernelSoundness.lean`)
için soyut kural modeli dosyaları üretir (ayrı `--external-prover-replay`
harici kanıtlayıcıları sürer); `verum smt-stats`, `verum build` tarafından kalıcı hâle getirilen
oturum yönlendirme telemetrisini (`smt-stats.json`) okur (`check` ve
`verify` alt komutları şu anda `smt_stats::persist_stats` çağrısı
yapmamaktadır) ve hedef sayılarını, sonuçları,
anonimleştirilmiş strateji dağıtımını (`Single-engine routing`,
`Parallel (thorough)`, `Cross-validated`) ve kuram bazlı dökümleri raporlar.

**Bu katman L1'den neden ayrıdır:** bir kanıt sertifikası (L1), kaynak
doğrulama arka ucunun (L2 E-pozitif) hala kullanılabilir olup
olmadığından bağımsız olarak yeniden denetlenebilir (L1 V-pozitif)
olabilir. Arama arka ucu değişirse L2 kararı değişirken L1 kararı
bundan etkilenmez.

## 5. L3 — meta-kuram {#5-l3-the-meta-theory}

**Özne:** kanıt yönteminin altında sağlam olduğu meta-kuramsal taban —
ZFC, ZFC + N erişilmez, HoTT vb.

**C sorusu:** meta-kuramın kendisi yapıcı mı (örneğin CIC) yoksa klasik
mi (örneğin ZFC + LEM)?

**V sorusu:** meta-kuramın tutarlılığı daha güçlü bir sistemden
kanıtlanabilir mi?

**E sorusu:** meta-kuram program çıkarımına izin veriyor mu?

**Bu katmandaki denetim kapısı:** `verum audit --reflection-tower` dört
adlandırılmış yansıtma aşamasını (`Base`, `StableUnderUniverseAscent`,
`BoundedByOneInaccessible`, `AbsoluteBoundaryEmpty`) inceler ve yapısal
tanılamalar üretir (`proof_status: "structural_only"`, `load_bearing: false`,
sıfır kanıt boşaltımı — teorem kanıtları ifadeye bağlı yeniden oynatma
gerektirir). `verum audit --framework-axioms` harici külliyatlara
yapılan her `@framework(...)` alıntısını sıralar.

**Bu katman L2'den neden ayrıdır:** bir taktik (L2) dahili olarak LEM
kullanabilir; LEM'in sağlamlığı bir L2 sorusu (taktik yürütülüyor mu?)
değil, bir L3 sorusudur (meta-kuram bunu kabul ediyor mu?).

## 6. L4 — mimari biçim {#6-l4-the-architectural-shape}

**Özne:** cog'un `@arch_module(...)` Shape bildirimi — yetenekleri, yaşam
döngüsü, temeli, katmanı, tabakası ve CVE bildirimleri.

**C sorusu:** Shape yapıcı olarak gerçekleştirilmiş mi?

**V sorusu:** mimari tür denetleyicisi Shape'i gövdeye karşı kabul
ediyor mu?

**E sorusu:** Shape derleme zamanında çalışma zamanı yapıtları bırakmadan
temiz bir şekilde siliniyor mu?

**Bu katmandaki denetim kapıları:**

- `verum audit --arch-discharges`, `audit.rs` içindeki 20 ATS-V çekirdek
  içsel işlevini (intrinsic) dağıtır (28 girdili `ARCH_CLAIMS`
  listesine ve 46 örüntülü `AP-001`..`AP-046` kataloğuna karşılık
  gelir).
- `verum audit --arch-corpus` ve derleyicinin `phase_ats_v` aşaması,
  proje genelindeki açıklamalı cog'ları 46 örüntülü kataloğun bağlı
  alt kümesine karşı denetler (cog başına bildirimler, çıkarılan
  yetenekler, mount-kenar döngüleri, eş temel/yaşam döngüsü denetimleri
  ve kanıt-dürüstlüğü kuralları; bağlı olmayan çekirdek yüklemleri
  `arch_probe` ve çekirdek testleri aracılığıyla sınanmaya devam eder).
- `verum audit --counterfactual`, 11 metriklik taban çizgisi üzerinde beş
  girdili karşı-olgusal sağlamlık bataryasını çalıştırır.
- `verum audit --adjunctions`, dört kanonik yeniden düzenleme (refactoring)
  ekleşim (adjunction) tanıyıcısını doğrular.

**L4 neden ayrıdır:** L4, mimari taahhütlerin cog gövdesiyle buluştuğu
yerdir. L4 yapısal denetimlerinden geçmek, bildirilen biçimlerin ve
anti-örüntü yüklemlerinin hizalandığını doğrular — L0/L1 teorem kanıt
yükümlülüklerini boşaltmaz ve `verum audit --bundle` açıkça
`l4_load_bearing: false` ayarlar (bkz. aşağıdaki §9).

## 7. L5 — iletişim {#7-l5-the-communication}

**Özne:** kararın bir okuyucuya nasıl iletildiği — denetim JSON çıktısı,
LSP üzerine gelme (hover) metni, tanılama iletisi.

**C sorusu:** rapor yapıcı olarak üretilebilir mi?

**V sorusu:** rapor kendi içinde tutarlı mı (şema geçerli, alanlar
çapraz referanslı)?

**E sorusu:** rapor, alt akış araçları tarafından ayrıştırılabilir olma
anlamında yürütülüyor mu?

**Bu katmandaki denetim kapısı:** her denetim alt komutu
`target/audit-reports/` altında sürümlenmiş bir JSON raporu üretir; alt
akış tüketicileri her raporun açık `schema_version` ve kanıt-yetkisi
(proof-authority) alanlarına göre dağıtım yapar.

**Bu katman neden önemlidir:** bir proje L4 denetimlerini geçebilir ancak
yine de tutarsız denetim JSON'ı üretebilir (eksik alanlar, düşürülmüş
kapsam niteleyicileri). L5, nesne düzeyi hatalardan ziyade raporlama ve
şema hatalarını yakalar.

## 8. L6 — çerçevenin kendisi {#9-l6--the-frame-itself}

**Özne:** CVE'nin CVE'ye uygulanması. *CVE çerçevesi C-V-E midir?*

**C sorusu:** çerçeve kodda gerçekleştirilebilir mi? (Evet — Verum'un
`Lifecycle` numaralandırması, denetim dağıtıcısı, kapı çalıştırıcısı.)

**V sorusu:** çerçeve yeniden denetlemeye elverişli mi? (Evet — taraflar
arası sabitleme testleri `core/architecture/*.vr` ile
`crates/verum_kernel/src/arch*.rs` arasındaki varyant, glif ve yardımcı
hizalamasını denetler.)

**E sorusu:** çerçeve yürütülüyor mu? (Evet — her denetim kapısı
çalıştırılabilir bir alt komuttur.)

**Bu katmandaki yönetişim:** L6 söylem düzlemi yasakları, denetim
savları ve kronikleri üzerinde ifade gözden geçirme ölçütleri olarak
hizmet eder ve tür sistemi düzeyinde CVE ifade hijyeni bandı
(`AP-033`..`AP-040`) ile tamamlanır. `verum audit --bundle`
yapılandırılmış yürütme tanılamalarını çalıştırır (`l4_load_bearing: false`)
ve otomatikleştirilmiş evrensel bir L6 öz-uygulama kanıtı uygulamaz
(bkz. [İfade hijyeni §3](./articulation-hygiene.md#3-the-l6-audit-gate)).

## 9. L4 taşıyıcı olma iddiası {#9-the-l4-load-bearing-claim}

Yedi katman farklı yükümlülükleri tanımlar; başarılı bir süreç çıkışı
bunları boşaltmaz. `verum audit --bundle` çalıştırmaya bağlı yürütme
tanılamaları üretir ve `l4_load_bearing` değerini false olarak ayarlar.
Ne eski yapıtları güncel kanıt olarak içe aktarır ne de tüm külliyat
katmanları hakkında evrensel bir savı kanıtlar. Kanıt kabulü, her
yükümlülük için kesin ifadeyi, varsayımları ve denetlenmiş tanığı
gerektirir. Bkz. [yerel yeniden oynatma](../../tooling/native-proof-replay.md).

## 10. Neden katmanlaştırma yapılır? {#10-why-a-stratification-at-all}

Doğal bir itiraz: *"her katman aynı üç soruyu soruyorsa neden
düzleştirmiyoruz?"* Nedenleri:

1. **Farklı katmanlarda farklı kararlar.** Bir fonksiyon L0'da sağlam
   olabilir (gövde doğrudur), ancak L1'de yeniden denetlenmiş bir kanıt
   sertifikasından yoksun olabilir. Düzleştirmek bu ayrımı ortadan
   kaldırırdı.
2. **Farklı katmanlarda farklı kapılar.** Her kapının girdisi ve çıktısı
   katmana özgüdür. Düzleştirilmiş bir çerçeve, `--kernel-recheck` (L1)
   ile `--arch-discharges` (L4) komutlarını nasıl birleştireceğini
   bilemezdi.
3. **Farklı katmanlarda farklı sorumluluk.** L0 geliştiricinin
   sorumluluğundadır; L1 doğrulayıcının; L3 meta-kuramın; L6 çerçeve
   tasarımcısının. Düzleştirmek sorumlulukları birbirine karıştırırdı.

Giriş bölümünde belirtildiği ve
[mimari revizyonlar kroniğinin 6. Kusurunda](./architectural-revisions.md#first-entry)
kaydedildiği üzere, yedi katmanlı katmanlaştırma dogmadan ziyade
işlemsel bir **çalışma kümesidir**: bu araç sınıflarını ve sorumlulukları
temiz bir biçimde ayrı tutar ve sistematik katmanlar arası sızıntılar
veya araç yinelemeleri gözlemlenirse katman sayısı kronik aracılığıyla
gözden geçirilebilir olmayı sürdürür.

## 11. Evrensel CVE-mimarisi katmanlaştırmasıyla eşleme {#11-mapping-to-the-universal-cve-architecture-stratification}

> **Bölüm bildirimleri.** `FormalAnchoring`: `CurryHowardLawvere` —
> evrensel katmanlaştırma CHL-kategorik terimlerle çerçevelenmiştir.
> `Substrate`: `AnalyticDecompositional`. `Lifecycle`: `[D]` Tanım
> (eşlemeyi tanımlar; bir teorem değildir).

Verum'un yukarıdaki yedi katmanı, evrensel yedi katmanlı CVE-mimarisi
katmanlaştırmasının **işlemsel bir iyileştirmesidir**. Her bilgi
sistemine (matematiksel kuramlar, bilimsel külliyatlar, hukuk sistemleri,
sinir ağı mimarileri) uygulanabilen evrensel katmanlaştırma, soyutlama
düzeyine göre yedi nesne sınıfını ayırt eder:

| Evrensel CVE katmanı | Nesne sınıfı | Burada ne yer alır |
|---|---|---|
| **CVE-L0 — Nesne** | konu içeriğine sahip somut savlar | teoremler, tanımlar, denetlenmiş belirtimlere sahip yürütülebilir programlar, belirtilmiş öngörülere sahip fiziksel modeller, işleyen yasalar, sabit ağırlıklara sahip eğitilmiş modeller |
| **CVE-L1 — Meta-dil** | L0 nesneleri HAKKINDA savlar | metateoremler (Gödel, Tarski, Lawvere), biçimsel sistem sınıflandırmaları, imkansızlık (no-go) teoremleri, algoritmik öğrenmenin sınırları üzerine teoremler |
| **CVE-L2 — Yöntembilimsel** | L0/L1 üretme protokolleri | [yedi sembollü durum taksonomisi](./seven-symbols.md), ifade hijyeni, bildirilen amaç disiplini, kod gözden geçirme protokolleri, hakemli değerlendirme standartları |
| **CVE-L3 — Meta-yöntembilimsel** | L2'yi inşa etme disiplini | mimari revizyon yordamı, revizyonlar kroniği, henüz var olmayan disiplinler için öngörülü belirtimler |
| **CVE-L4 — Mimari** | CVE'nin kendi biçimsel dayanağı | [Curry-Howard-Lawvere](./overview.md#anchoring-disclosure), Yoneda-değişmezliği, paralel alan dayanakları (otomatlar kuramı, denetim kuramı, dağıtık protokoller, işlevsel sistemler, kurumsal tasarım) |
| **CVE-L5 — Yapısal** | külliyat düzeyi değişmezler | yeniden üretilebilirlik, anti-kırılganlık, minimallik, katmanlı erişim, bir külliyat özelliği olarak denetim kroniği |
| **CVE-L6 — Felsefe-karşıtı** | yapısal söylem düzlemi yasakları | onto-bildirimler, gerekçe olarak geleneksel başvurular, fenomenolojik başvurular, otorite başvuruları, yorumlayıcı jestler (bkz. [ifade hijyeni](./articulation-hygiene.md)) |

İki katmanlaştırma, aynı mimari yasanın **uyumlu iyileştirmeleridir**:

| Verum katmanı | İçinde çalıştığı evrensel CVE katmanı | İlişki |
|---|---|---|
| Verum L0 (nesne — kod, değer, teorem ifadesi) | CVE-L0 | somut sav iyileştirmesi |
| Verum L1 (kanıt terimi / sertifikası) | CVE-L0 | somut sav iyileştirmesi (kanıt da bir nesnedir) |
| Verum L2 (kanıt yöntemi — taktik / doğrulama stratejisi) | CVE-L2 (yöntembilimsel) | Verum'un taktiği BİR yöntembilimsel protokoldür |
| Verum L3 (meta-kuram) | CVE-L4 (mimari) | meta-kuram, biçimsel dayanağın bir parçasıdır |
| Verum L4 (mimari biçim) | CVE-L4 (mimari) | ad eşleşmesi: Verum'un biçimi işlemselleştirilmiş mimari yasadır |
| Verum L5 (denetim raporu) | CVE-L5 (yapısal) | rapor, külliyat düzeyinde yapısal BİR yapıttır |
| Verum L6 (çerçevenin kendisi) | CVE-L6 (felsefe-karşıtı) | ad eşleşmesi: CVE'nin kendi kendine uygulanması |

Her iki katmanlaştırma da *mimari biçim* katmanı olarak L4'te hizalanır;
kapı bazlı mimari tanılamalar L4 biçim denetimlerini L0/L1 kanıt
yeniden oynatmadan ayrı raporlar ve `verum audit --bundle`, tanılama
özetlerinin hiçbir zaman biçimsel kanıtlarla karıştırılmaması için
`l4_load_bearing: false` değerini korur. Diğer yerlerdeki farklılıklar
mimari anlaşmazlık değil, sunum uzlaşımlarıdır.

Çoğu Verum mühendisliği çalışması için yerel katmanlaştırma işlemsel
söz dağarcığıdır; alanlar arası CVE-mimarisi çalışmaları için (örneğin,
CVE'yi Verum dışı bir bilgi sistemine uygulamak) evrensel eşleme
kanoniktir.

## 12. ATS-V'nin kendi L0..L7 alt katmanları — netleştirme {#12-ats-v-s-own-l0-l7-sub-layers-clarification}

ATS-V, kendi gerçekleştirimini düzenlemek için *dahili alt katmanlar*
L0..L7 kullanır (örneğin, L0 mimari ilkelleri, L1 cog düzeyi
açıklamaları, L2 cog'lar arası denetimler, L3 katalog örüntüleri, ...).
Bu alt katmanlar *tamamen CVE-L4 içinde* yaşar — mimari biçim katmanı
için gerçekleştirim düzeyi ayrıntı düzeyidirler.

Ad çakışması önek ile giderilir:

- Evrensel CVE çerçevesini tartışırken `CVE-Ln` öneki kullanın:
  CVE-L0, CVE-L4, CVE-L6.
- Verum'un doğrulama yığınını tartışırken (bu sayfanın birincil
  katmanlaştırması) `Verum-Ln` öneki kullanın: Verum-L0, Verum-L4
  (ad olarak CVE-L4 ile eşleşir).
- ATS-V'nin dahili düzenlemesini tartışırken (Verum-L4 = CVE-L4
  içindeki alt katmanlar) `ATS-V-Ln` öneki kullanın: ATS-V-L0,
  ATS-V-L4.

Uzlaşımları önek olmadan karıştıran belgeler, CVE ifade hijyeni
(`CveAh`) bandındaki L6 ifade hijyeni denetimi —
[`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
— için adaydır.

## 13. Çapraz başvurular {#13-cross-references}

[Three-axes §5](./three-axes.md#5-cross-references) içinde tanıtılan
uzlaşım uyarınca ilişki belirteçleri:

- *çerçeve:* [CVE genel bakışı](./overview.md) — evrensel CVE mimari
  yasası.
- *çerçeve:* [Üç eksen](./three-axes.md) — bu katmanlaştırmanın
  düzenlediği C/V/E eksenleri.
- *iyileştirme:* [Yedi yapılandırma](./seven-configurations.md) — aynı
  eksenleri özelleştiren doğruluk tablosu.
- *iyileştirme:* [Yedi kanonik sembol](./seven-symbols.md) — aynı
  eksenleri özelleştiren glif taksonomisi.
- *özelleştirme:* [İfade hijyeni](./articulation-hygiene.md) — en üst
  katmanda CVE-L6 söylem düzlemi yasakları disiplini.
- *işlemselleştirme:* [Denetim protokolü](../audit-protocol.md) —
  katmanlar arasında tanılamaları birleştiren kapı çalıştırıcısı.
