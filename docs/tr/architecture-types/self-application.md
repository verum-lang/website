---
sidebar_position: 15
title: "Öz-uygulama — ATS-V tarafından ek açıklanan ATS-V"
description: "ATS-V kendi kendini türler. Mimari tür sisteminin her bir ilkeli, kendi ModuleShape'i aynı mimari tür denetleyicisi tarafından denetlenen bir Verum cog içinde bildirilir."
slug: "/tr/docs/architecture-types/self-application"
locale: "tr"
canonicalId: "architecture-types/self-application"
canonicalSha256: "a4b641d7a7935b9e"
---

# Öz-uygulama — ATS-V tarafından ek açıklanan ATS-V {#self-application-ats-v-annotated-by-ats-v}

Başkalarını sınıflandıran bir sistemdeki sağlamlık iddiası,
*sistem kendi sınıflandırmasından sağ çıktığında* daha güçlüdür. Kendi
ilkellerine ek açıklama ekleyemeyen bir mimari tür sistemi, yönettiğini
iddia ettiği yapılardan daha zayıftır.

ATS-V **öz-uygulanabilirdir**. Mimari tür sisteminin her bir ilkeli —
`Capability`, `Boundary`, `Composition`, `Lifecycle`, `Foundation`, `Tier`,
`MsfsStratum` ve `CveClosure`, `ModuleShape` içinde bir araya getirilmiş
olarak (çekirdek `verum_kernel::arch::Shape`'i yansıtır) — kendi
`@arch_module(...)` şekilleri aynı mimari tür denetleyicisi tarafından
denetlenen Verum modüllerinde bildirilir.

Bu sayfa öz-uygulamayı belgeler: hangi cog'un ATS-V türlerini
bildirdiğini, şeklinin ne iddia ettiğini, özyinelemenin döngüsellik
olmadan nasıl temellendirildiğini ve `verum audit --arch-corpus`
komutunun neleri kaydettiğini.

## 1. ATS-V'yi bildiren cog {#1-the-cog-that-declares-ats-v}

ATS-V'nin ilkelleri `core.architecture.types` içinde yer alır.
`core/architecture/types.vr` içindeki gerçek `@arch_module(...)`
bildirimi ve `mount` ifadeleri şöyledir:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;

mount core.prelude.{Maybe, List, Text};
mount core.io.{File};

public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);

public type Boundary is {
    messages_in: List<MessageType>,
    messages_out: List<MessageType>,
    capability_handoff: List<Capability>,
    invariants: List<BoundaryInvariant>,
    wire_encoding: WireEncoding,
    physical_layer: BoundaryPhysicalLayer,
};

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

`core.architecture.types` — `core/architecture/` altındaki kardeş
modüller gibi (`mod`, `types`, `capability_ontology`, `mtac`,
`counterfactual`, `adjunction`, `yoneda`, `composition`, `corpus`,
`phase`, `parse`) — kendini `Lifecycle.Definition`,
`Foundation.ZfcTwoInacc` ve `MsfsStratum.LFnd` olarak bildirir
(`anti_patterns`, `@arch_module(lifecycle = Lifecycle.Definition)`
yazar ve varsayılan `Foundation.ZfcTwoInacc` ile `MsfsStratum.LFnd`
değerlerini `Shape::default_for_unannotated()` üzerinden devralır). Bu
öz-doğrulama disiplini tüm standart kütüphaneye yayılır: `core/` altındaki
modül barındıran `.vr` dosyalarının **%100**'ü `@arch_module(...)`
bildirimleri taşır ve bu durum
`crates/verum_kernel/tests/k_arch_v_alignment.rs` içindeki
`pin_universal_arch_module_coverage_in_core` tarafından yapısal olarak
zorunlu kılınır. Derleyici bu iddiaları her modüle karşı, ek açıklamalı
herhangi bir başka cog'u denetlediği gibi denetler.

## 2. Disiplin — ayrıcalıklı kaçış yok {#2-the-discipline-no-privileged-escape}

**Ayrıcalıklı bir kaçış kapısı yoktur**. Uygulama kodunu doğrulayan
mimari tür denetleyicisi, `core.architecture.types` ve kardeş
`core.architecture.*` modüllerini de doğrular. Standart kütüphanenin
ATS-V modüllerindeki herhangi bir şekil ihlali, kullanıcı koduyla aynı
tanılama hattı üzerinden yüzeye çıkar.

Üç somut sonuç:

1. **Tanım düzeyinde yaşam döngüsü dürüstlüğü.**
   `core.architecture.types`, harici bir kanıt gövdesi üzerinde bağımsız
   bir teorem iddia etmek yerine türler ve saf-veri yardımcı fonksiyonları
   tanımladığı için `Lifecycle.Definition` (`[D]`) bildirir — bu da
   tanımların yapıcı ve önemsiz doğrulamayla yürütülebilir olduğu CVE
   taksonomisiyle örtüşür.
2. **Mount edilenlerle temel tutarlılığı.**
   `Foundation.ZfcTwoInacc` bildirimi, yine `ZfcTwoInacc` içinde yer
   alan mount ettiği eş modülüne (`core.io`) karşı denetlenir.
3. **Cog'lar arası çizge disiplini.** `core.architecture` içindeki alt
   akış modülleri — `anti_patterns`, `composition`, `corpus`, `phase`,
   `mtac`, `counterfactual`, `adjunction` ve `yoneda` dahil —
   `core.architecture.types` modülünü döngüler (`AP-003`) veya yaşam
   döngüsü gerilemeleri (`AP-009`) olmadan temiz bir şekilde mount eder.

## 3. Öz-uygulama neden estetikten fazlasıdır {#3-why-self-application-is-more-than-aesthetics}

ATS-V'nin kendisinin ihtiyaç duyduğu ancak kendi yüzeyinde ifade edemediği
bir ilkel, eksik bir sözcük dağarcığına işaret ederdi. Öz-uygulama,
kanonik ilkellerin ATS-V'nin kendi modüllerini tanımlamak için yeterli
olduğunu test eder.

Üç somut denetim:

### 3.1 Test: ATS-V kendi temel karakterini ifade edebilir mi? {#3-1-test-can-ats-v-express-its-own-foundational-character}

`core.architecture.types`, `Foundation.ZfcTwoInacc` ve
`MsfsStratum.LFnd` bildirir. ATS-V'nin kendi modüllerini türlemek için
özel durumlu bir temel veya katman varyantı gerekmez.

### 3.2 Test: ATS-V kendi yetenek disiplinini ifade edebilir mi? {#3-2-test-can-ats-v-express-its-own-capability-discipline}

`core.architecture.types`, ortam yetenekleri açığa çıkarmadan veya
gerektirmeden saf veri türleri ve toplam yardımcı fonksiyonlar
(`tier_tag`, `tier_compatible_with`, `lifecycle_rank`,
`stratum_is_admissible`, `foundation_directly_subsumed_by` ve sağlamlık
sabitleri) tanımlar. `exposes` ve `requires` alanlarının atlanması
(`CapabilityFieldPresence` içinde yazılmamış varlık bayraklarıyla boş
listelere varsayılan olarak atanması) bunu doğrudan ifade eder.

### 3.3 Test: ATS-V kendi bileşim kurallarını ifade edebilir mi? {#3-3-test-can-ats-v-express-its-own-composition-rules}

`core.architecture.types`, `core.io` modülünü mount eder ve diğer
`core.architecture.*` alt modülleri tarafından mount edilir. Standart
döngüsüz bileşim çizgesi, temel uyumluluğu ve yaşam döngüsü sıralama
kuralları bu ilişkileri muafiyet olmaksızın türler.

## 4. Özyinelemeyi döngüsellik olmadan temellendirmek {#4-the-recursion-grounded-by-lifecycle-theorem}

Denetleyicinin sağlamlığı tam da denetlenen Verum tanımlarının
yürütülmesine dayansaydı öz-uygulama döngüsel olurdu. Özyineleme iki
yapısal sınırla temellendirilir:

1. **`Lifecycle.Definition` döngüsel kanıt iddialarından kaçınır.**
   `core.architecture.types`, temelsiz bir kendi kendine göndermeli
   `[T]` Teorem yerine `[D]` Tanım bildirir. Saf-veri sağlamlık
   sabitleri (`lifecycle_rank_strict_order_holds`,
   `stratum_l_abs_unique_inadmissible`,
   `foundation_canonical_inclusions_hold`, `tier_check_runs_nothing`)
   bu tanımlar üzerinde karar verilebilir toplam fonksiyonlardır.
2. **Güvenilir denetleyici tabanı bağımsızdır.** ATS-V'nin yüzey türleri
   Verum'da (`core/architecture/*.vr`) yer alırken mimari ayrıştırıcı,
   bileşim cebiri ve anti-kalıp denetleyicisi
   `crates/verum_kernel/src/arch*.rs` içinde Rust ile uygulanmıştır.
   Rust çekirdeği bağımsız olarak denetlenebilir durumdadır ve Verum
   modülleri onun türlerini yansıtır.

Dolayısıyla özyineleme, döngüsel bir *önyükleme* (çekirdeğin kendini
doğrulamak için Verum yansımasına dayanması) değil, bir *öz-tanımlama*
(ATS-V'nin yüzey modüllerinin derleyici tarafından denetlenen geçerli
ATS-V ek açıklamaları taşıması) özyinelemesidir.

## 5. CVE yedi katmanlı bakış açısı {#5-the-cve-seven-layer-perspective}

Öz-uygulama bir CVE-L6 sorusudur: *çerçeve, kendine uygulandığında C-V-E
disiplinini sağlar mı?* L6 kayıt-yasaklama kuralları için
[CVE — ifade hijyeni](./cve/articulation-hygiene.md) sayfasına bakın.

`[D]` Tanım düzeyindeki `core.architecture.types` için:

- **C (Yapıcı):** ilkeller ve saf-veri yardımcıları doğrudan Verum
  türleri ve fonksiyonları olarak gerçekleştirilir.
- **V (Doğrulanabilir):** modül derleme sırasında ATS-V tarafından
  denetlenir ve hizalama testleriyle Rust çekirdeğine karşı sabitlenir.
- **E (Yürütülebilir):** türler ve saf-veri yardımcı fonksiyonları
  standart Verum stdlib kodu olarak derlenir ve yürütülür.

## 6. Denetim günlüğünün kaydı {#6-the-audit-chronicle-s-record}

`verum audit --arch-corpus`, proje ve `core/` genelindeki her ek
açıklamalı `.vr` dosyasını dolaşır, küresel cog'lar arası mount
çizgesini oluşturur, her cog için `check_all_anti_patterns` çalıştırır ve
`target/audit-reports/arch-corpus.json` dosyasını yazar. `cogs`
içindeki her cog girdisi, `audit_arch_corpus_with_format` tarafından
üretilen şemayı taşır:

```json
{
  "cog": "core.architecture.types",
  "foundation": "zfc_two_inacc",
  "stratum": "l_fnd",
  "lifecycle_tag": "definition",
  "mount_count": 2,
  "annotated_mount_count": 1,
  "violation_count": 0,
  "violations": []
}
```

Çevreleyen rapor `schema_version`, `kernel_version`, `discipline`
(`"ats_v_arch_corpus"`), `load_bearing` (yalnızca
`total_violation_count == 0` ise `true`), `annotated_cog_count`,
`total_violation_count`, `violations_by_code` ve `cogs` alanlarını
kaydeder. Külliyat raporu `core.architecture.types` modülüne diğer her
ek açıklamalı cog ile tamamen aynı şema ve ihlal denetimleriyle muamele
eder — özel bir muafiyet bayrağı yoktur.

## 7. Çekirdek tarafındaki yansı {#7-the-kernel-side-mirror}

Verum tarafındaki `core.architecture.*` modülleri,
`crates/verum_kernel/src/arch*.rs` altındaki Rust modüllerini (`arch`,
`arch_parse`, `arch_anti_pattern`, `arch_composition`, `arch_corpus`,
`arch_phase`, `arch_mtac`, `arch_counterfactual`, `arch_adjunction`,
`arch_yoneda`) yansıtır. `crates/verum_kernel/tests/k_arch_v_alignment.rs`
içindeki çapraz taraf hizalama paketi, her iki taraftaki varyant
listelerini, yardımcı fonksiyonları, yetenek ontolojisi girdilerini ve
çekirdek boşaltım aksiyom adlarını doğrular.

Çekirdek tarafı, mimari denetimi gerçekleştiren *güvenilir taban*dır;
Verum tarafı ise Verum kütüphaneleri ve denetim araçları tarafından
kullanılabilen *öz-uygulama yüzeyi*dir. İkisi arasındaki herhangi bir
sapma `k_arch_v_alignment` içinde hata olarak yüzeye çıkar.

## 8. Son kapanış {#8-the-final-closure}

Öz-uygulama çerçevenin disiplinini kapatır: her ek açıklamalı cog
kendi `ModuleShape`'ini bildirir, çekirdek bu şekli anti-kalıp
kataloğuna karşı denetler ve ihlaller RFC kodlu tanılamalar
(`ATS-V-AP-NNN`) olarak yüzeye çıkar. ATS-V, kendi standart kütüphane
modüllerini muaf tutmak yerine bu denetime dahil eder.

## 9. Çapraz başvurular {#9-cross-references}

- [Türler Olarak Mimari genel bakışı](./index.md) — kullanıcı koduna
  uygulanan çerçeve.
- [Sekiz mimari ilkel](./primitives/overview.md) — öz-uygulamanın
  kullandığı kanonik küme.
- [CVE — ifade hijyeni](./cve/articulation-hygiene.md) —
  öz-uygulamanın sağladığı L6 kayıt-yasaklama disiplini.
- [Denetim protokolü](./audit-protocol.md) — denetim iş akışı ve
  külliyat raporları.
