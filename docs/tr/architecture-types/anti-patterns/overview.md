---
sidebar_position: 1
title: "Anti-kalıp kataloğu — genel bakış"
description: "ATS-V'nin beş bantta tespit ettiği kırk altı kanonik mimari kusur: çekirdek, ontoloji, MTAC, CVE ifade hijyeni ve kanıt dürüstlüğü."
slug: "/tr/docs/architecture-types/anti-patterns"
locale: "tr"
canonicalId: "architecture-types/anti-patterns/overview"
canonicalSha256: "99c69018e900d95e"
---

# Anti-kalıp kataloğu — genel bakış {#anti-pattern-catalog-overview}

Verum için Mimari Tür Sistemi (ATS-V), her biri
`crates/verum_kernel/src/arch_anti_pattern.rs` içinde denetlenen birer
yüklem olarak kayıtlı ve `core/architecture/anti_patterns.vr` içinde
yansıtılan **46 mimari kusurluk kanonik bir katalog** tutar. Bu sayfa
kataloğu dizinler, kanıt dürüstlüğü bandını (`AP-041` .. `AP-046`)
belgeler ve banda özel başvuru sayfalarına bağlantı verir.

Kapalı `AntiPatternCode` numaralandırması tek doğruluk kaynağıdır;
belgeler doğrudan kataloğu takip eder. Katalog `verum audit --arch-discharges`
aracılığıyla *listelenebilir* (enumerable) ve *yalnızca eklemeli*dir
(append-only): gelecek sürümler yeni kodlar ekleyebilir, ancak mevcut
kodlar hiçbir zaman yeniden numaralandırılmaz veya yeniden kullanılmaz.

## Bir `AP-001` ihlalini tanılama ve düzeltme {#diagnose-and-fix-ap-001}

`src/fetcher.vr` dosyasının `@arch_module` `requires` listesinde `Capability.Network` bildirmeden giden bir TCP bağlantısı açtığını varsayalım:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    requires:   [],
)
module app.fetcher;
```

1. **Modülü denetleyin:** gövdeden çıkarılan yetenek yüzeyini yazılmış `@arch_module(...)` sabitiyle karşılaştırmak için `verum arch query --at src/fetcher.vr --json` komutunu çalıştırın veya derleme zamanı `ATS-V-AP-NNN` tanılamalarını üretmek için `verum check` / `verum build` (`phase_ats_v`) çalıştırın (`verum arch check src/fetcher.vr` gövde yetenek çıkarsaması yapmadan yalnızca `@arch_module(...)` öznitelik tutarlılığını denetler).
2. **Tanılamayı okuyun:** ATS-V, çıkarılan gövde `requires` içinde bulunmayan `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` yeteneğini kullandığı için **`AP-001` (`CapabilityEscalation`)** hatasını raporlar.
3. **İki yoldan biriyle düzeltin:**
   - `requires: [...]` içine `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` ekleyerek **yeteneği yetkilendirin** (ve bir ağ sınırından geçiliyorsa `AP-014` hatasından kaçınmak için `preserves: [...]` içine `BoundaryInvariant.AuthenticatedFirst` ekleyin).
   - Gövdenin `requires: []` ile eşleşmesi için **istenmeyen çağrıyı kaldırın** (örneğin testlerde salt okunur bir sahte bağlam enjekte edin).
4. Sıfır ihlal olduğunu doğrulamak için `verum arch query --at src/fetcher.vr --json` ve `verum check` (ayrıca katalog/içsel öz-denetimi için `verum audit --arch-discharges`) komutlarını **yeniden çalıştırın**.

## 1. Beş bant {#1-the-four-bands}

46 kalıp, `verum_kernel::arch_anti_pattern::AntiPatternBand` ile eşleşen
beş banda ayrılır:

| Bant | Aralık | İlgi Alanı | Sayfa |
|---|---|---|---|
| **Yetenek / bileşim çekirdeği** (`Core`) | AP-001 .. AP-010 | Yetenek disiplini, bileşim cebiri, yaşam döngüsü sıralaması, temel kayması, kayıt karıştırma, işlem / kaynak taşması, CVE-kapanış tamlığı | [classical](./classical.md) |
| **Sınır / yaşam döngüsü / yetenek ontolojisi** (`Base`) | AP-011 .. AP-026 | Katman kabul edilebilirliği, sınır değişmezleri, ileti bildirimleri, kimlik doğrulama, `@deterministic` disiplini, doğrusal / afin / ilgili yetenek türleri, kalıcılık ve süre sınırlı sözleşmeler, geçişli yaşam döngüsü, bildirim ile gövde sapması, temel-içerik hizalaması | [ontology](./articulation.md) |
| **Modal-zamansal mimari kalkülüs** (`Mtac`) | AP-027 .. AP-032 | Zamansal kararlılık, karşı-olgusal kırılganlık, yeniden düzenleme eklenimleri (adjunctions), evrensel-özellik tekliği, evrim-tetikleyici sağlanabilirliği, Yoneda gözlemci-işlevselliği değişmezliği | [mtac](./mtac.md) |
| **CVE ifade hijyeni** (`CveAh`) | AP-033 .. AP-040 | [CVE-mimarisi](../cve/overview.md) ilkellerini işlevselleştirir: geri çekilmiş atıf kullanımı, olgunlaşma planı olmayan hipotez, olgun külliyatta yorumlama, gözlemci taklidi, sınırsız denetim, örtük alt katman, aşırı dayanaklandırma, operatör + sabit nokta olmadan özyineleme | [cve-ah](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040) |
| **Kanıt dürüstlüğü ve ödül istismarına karşı koruma** (`ProofHonesty`) | AP-041 .. AP-046 | Kanıt dürüstlüğü değişmezlerini işlevselleştirir: boş (vacuous) sözleşmeler, sessiz `admit`/`sorry` sızıntıları, çıplak `bool` tanık alanları, eksik boş-olmama tanıkları, sertifikasız yerleşikler/aksiyomlar, eksik anlamsal negatif kontroller | [proof-honesty](#proof-honesty-band-ap-041--ap-046) |

`Core` ve `Base` bantları, cog başına şekillerden ve cog'lar arası eş
çizgelerinden karar verilebilir statik mimari kusurlarını kapsar.
`Mtac` bandı modal-zamansal yüzeyi (doğrusal olmayan zaman kafesi,
karşı-olgusal çiftler, yeniden düzenleme eklenimleri, Yoneda
gözlemcileri) kapsar. `CveAh` bandı CVE açıklama ve ifade kurallarını
(bildirilmiş `Purpose`, `CognitiveSubstrate`, `FormalAnchoring`,
`SelfReferenceWitness` ve `[I]` / `[H]` / `[✗]` yaşam döngüsü hijyeni)
zorunlu kılar. `ProofHonesty` bandı ise boş belirtimlere, izlenmeyen
kabullere ve yanlışlanamaz doğrulama iddialarına karşı koruma sağlar.

## 2. Bir bakışta katalog {#2-the-catalog-at-a-glance}

| Kod | Ad | Bant | Tetikleyici |
|---|---|---|---|
| AP-001 | CapabilityEscalation | core | gövde, yazılmış `requires` içinde bildirilmeyen bir yetenek kullanır |
| AP-002 | CapabilityLeak | core | doğrusal / afin yetenek, bildirilen kapsamının dışına geçirilir |
| AP-003 | DependencyCycle | core | `composes_with` çizgesi bir döngü içerir |
| AP-004 | TierMixing | core | N katmanlı cog, köprü olmadan uyumsuz M katmanına çağrı yapar |
| AP-005 | FoundationDrift | core | uyumsuz temellere sahip cog'ların köprüsüz birleştirilmesi |
| AP-006 | RegisterMixing | core | kanıt / ibra yasaklı bir kayıt düzeyine atıf yapar |
| AP-007 | TxStraddling | core | afin işlem, kapsam olmadan bir `await` sınırı boyunca yaşar |
| AP-008 | ResourceStraddling | core | doğrusal kaynak (dosya tanıtıcısı, veritabanı bağlantısı) kapsamını aşar |
| AP-009 | LifecycleRegression | core | doğrudan atıf kesinlikle daha düşük bir yaşam döngüsü derecesine geriler |
| AP-010 | CveIncomplete | core | katı kipte veya `Lifecycle.Theorem` cog'unda bir CVE-kapanış ekseni eksiktir |
| AP-011 | AbsoluteBoundaryAttempt | ontology | cog `MsfsStratum.LAbs` bildirir (AFN-T α ihlali) |
| AP-012 | InvariantViolation | ontology | `preserves` içinde bildirilen `BoundaryInvariant` korunmaz |
| AP-013 | DanglingMessageType | ontology | modüller arası ileti türü `messages_in` / `messages_out` içinde bildirilmez |
| AP-014 | UnauthenticatedCrossing | ontology | `BoundaryInvariant.AuthenticatedFirst` olmadan ağ sınırı |
| AP-015 | DeterministicViolation | ontology | `@deterministic` işlev belirlenimci olmayan ilkelleri çağırır |
| AP-016 | CapabilityDuplication | ontology | doğrusal (`@quantity(1)`) yetenek birden fazla kez tüketilir |
| AP-017 | OrphanCapability | ontology | ilgili yetenek `requires` içinde bildirilir ancak hiç kullanılmaz |
| AP-018 | MissingHandoff | ontology | `composes_with` içindeki eş, `exposes` içinde olmayan bir yetenek gerektirir |
| AP-019 | FoundationDowngrade | ontology | güçlü temel, köprü olmadan daha zayıf bir temele düşürülür |
| AP-020 | TimeBoundLeakage | ontology | `Capability.TimeBound` bildirilen TTL süresi dolduktan sonra kullanılır |
| AP-021 | PersistenceMismatch | ontology | kalıcı olmayan bir işlem için `Capability.Persist` bildirilir |
| AP-022 | CapabilityLaundering | ontology | çok atlamalı ayrıcalık yükseltme zinciri (`chain_length >= 2`) |
| AP-023 | FoundationForgery | ontology | bildirilen temel, atıf yapılan `@framework` külliyatıyla çelişir |
| AP-024 | TransitiveLifecycleRegression | ontology | çok atlamalı geçişli atıf daha düşük bir yaşam döngüsü derecesine ulaşır |
| AP-025 | DeclarationDrift | ontology | bildirilen `@arch_module` şekli çıkarılan şekilden sapar (veya hatalı biçimlendirilmiş `consumes`) |
| AP-026 | FoundationContentMismatch | ontology | kod gövdesi köprü olmadan yabancı bir temelden yapılar kullanır |
| AP-027 | TemporalInconsistency | mtac | temel, örneklenen zaman noktaları boyunca kayar |
| AP-028 | CounterfactualBrittleness | mtac | `CounterfactualPair`, `stability_invariants` alanını atlar |
| AP-029 | MissedAdjoint | mtac | yeniden düzenleme, ters eklenim (adjoint) karşılığı olmadan bildirilir |
| AP-030 | UniversalPropertyViolation | mtac | `uniqueness_witness` olmadan evrensel-özellik tekliği iddiası |
| AP-031 | PhantomEvolution | mtac | bildirilen `ArchEvolution` boş veya `"never"` tetikleyicisine sahiptir |
| AP-032 | YonedaInequivalentRefactor | mtac | yeniden düzenleme kanonik bir gözlemci izdüşümünü değiştirir veya kanonik gözlemcileri atlar |
| AP-033 | RetractedCitationUse | cve-ah | etkin cog, `[✗]` `Lifecycle.Retracted` bir yapıta atıf yapar |
| AP-034 | HypothesisWithoutMaturationPlan | cve-ah | `@plan(...)` olmadan `[H]` `Lifecycle.Hypothesis` cog'u |
| AP-035 | InterpretationInMatureCorpus | cve-ah | katı kipte veya olgun bir külliyatta `[I]` `Lifecycle.Interpretation` |
| AP-036 | ObserverImpersonation | cve-ah | gözlemci rolü, kronik metnindeki iddia kayıt düzeyiyle uyuşmaz |
| AP-037 | BoundlessAudit | cve-ah | bildirilmiş bir `Purpose` sonlandırma ölçütü olmayan katı kip cog'u |
| AP-038 | ImplicitSubstrate | cve-ah | bildirilmiş `CognitiveSubstrate` olmayan katı `[T]` `Lifecycle.Theorem` cog'u |
| AP-039 | AnchoringOverextension | cve-ah | bildirilmiş `FormalAnchoring` olmadan CHL dışı bir temel altındaki `[T]` cog'u |
| AP-040 | SelfReferenceWithoutOperator | cve-ah | bildirilmiş `SelfReferenceWitness` olmadan öz-gönderimli `Shape` |
| AP-041 | VacuousContract | proof-honesty | sözleşme, teorem veya aksiyom boştur (`ensures true`), varsayım tekrarlar (`requires == ensures`) ya da sağlanamaz öncüllere sahiptir |
| AP-042 | SilentAdmitLeak | proof-honesty | kanıt hedefi, doğrulama sonucuna veya denetim yüzeyine kanıt eksikliği kaydedilmeden `admit` / `sorry` ile kapatılır |
| AP-043 | BareBoolWitnessField | proof-honesty | denetlenmiş bir çekirdek kanıt terimi yerine çıplak `Bool` tanık alanı kullanılır |
| AP-044 | MissingNonVacuityWitness | proof-honesty | belirtim veya doğrulama kapısı, boş-olmama sağlanabilirlik tanığından yoksundur |
| AP-045 | UncertifiedBuiltinOrAxiom | proof-honesty | sertifikasız yerleşik, içsel (intrinsic) veya aksiyom, çekirdek yeniden oynatması olmadan kanıt otoritesi olarak iddia edilir |
| AP-046 | MissingNegativeControl | proof-honesty | doğrulama iddiası veya test paketi, yanlışlanabilirliği kanıtlayan bir anlamsal negatif kontrolden yoksundur |

## Kanıt dürüstlüğü ve ödül istismarına karşı koruma bandı (AP-041 .. AP-046) {#proof-honesty-band-ap-041--ap-046}

`AP-041` .. `AP-046` kalıpları belirtimler, kanıt terimleri ve
doğrulama kapıları genelinde makine doğrulama dürüstlüğünü zorunlu
kılar. Altısının tamamı `arch-check` / `ats_v_phase` analizi sırasında
`Error` önem düzeyinde tetiklenir (ayrıca bkz.
[Kanıt dürüstlüğü denetimi](../../verification/proof-honesty.md)).

### AP-041 — VacuousContract {#ap-041}

**Önem düzeyi:** error · **Aşama:** arch-check · **Bant:** proof-honesty

**Yüklem.** `DiagnosticContext.vacuous_contracts.is_empty()`. Sonkoşulu
önemsiz biçimde doğru olan (`ensures true`, `x == x`, `x - x == 0`), kendi
önkoşulunu tekrarlayan (`requires == ensures`) veya sağlanamaz bir
önkoşul varsayan (`requires false`, `P && !P`) sözleşmeleri, teoremleri
ya da aksiyomları işaretler.

**Giderim.** Boş hükümleri girdileri, ön durumu ve çıktıları
ilişkilendiren özlü bir belirtimle değiştirin ve önkoşul
sağlanabilirliğini doğrulayın.

### AP-042 — SilentAdmitLeak {#ap-042}

**Önem düzeyi:** error · **Aşama:** arch-check · **Bant:** proof-honesty

**Yüklem.** `DiagnosticContext.silent_admit_leaks.is_empty()`. Doğrulama
sonucuna veya denetim yüzeyine kanıt eksikliğini kaydetmeden `admit`
veya `sorry` aracılığıyla kapatılan kanıt yükümlülüklerini işaretler.

**Giderim.** Kanıt gövdesini `admit`/`sorry` olmadan tamamlayın veya
değerlendiricinin `allow_admits = false` ile çalıştığından ve
tamamlanmamış hedefleri açıkça kaydettiğinden emin olun.

### AP-043 — BareBoolWitnessField {#ap-043}

**Önem düzeyi:** error · **Aşama:** arch-check · **Bant:** proof-honesty

**Yüklem.** `DiagnosticContext.bare_bool_witness_fields.is_empty()`.
Çekirdek tarafından doğrulanmış kanıt terimleri yerine denetlenmemiş
`Bool` bayrakları (`has_universal_property: Bool` gibi) taşıyan kanıt
veya kategorik tanık yapılarını işaretler.

**Giderim.** Çıplak boole tanık alanlarını türlenmiş ve çekirdekçe
denetlenebilir bir kanıt terimiyle değiştirin veya modülü açıkça
`verum_kernel::mechanisation_roadmap::MechanisationStatus::SkeletonOnly`
olarak sınıflandırın.

### AP-044 — MissingNonVacuityWitness {#ap-044}

**Önem düzeyi:** error · **Aşama:** arch-check · **Bant:** proof-honesty

**Yüklem.** `DiagnosticContext.missing_non_vacuity_witnesses.is_empty()`.
Öncüllerinin birlikte sağlanabilir olduğunu gösteren bir boş-olmama
tanığından yoksun belirtimleri, önkoşulları veya doğrulama kapılarını
işaretler.

**Giderim.** Belirtilen önkoşulların en az bir geçerli örneği (inhabitant)
kabul ettiğini gösteren somut bir model veya sağlanabilirlik tanığı
sağlayın.

### AP-045 — UncertifiedBuiltinOrAxiom {#ap-045}

**Önem düzeyi:** error · **Aşama:** arch-check · **Bant:** proof-honesty

**Yüklem.** `DiagnosticContext.uncertified_builtins_or_axioms.is_empty()`.
İfadeye bağlı çekirdek doğrulaması veya yeniden oynatma olmaksızın kanıt
otoritesi olarak dayanılan yerleşikleri, çekirdek içsellerini veya
çerçeve aksiyomlarını işaretler.

**Giderim.** Kanıt terimini `verum_kernel::verify_full` aracılığıyla
yeniden oynatın veya bağımlılığı
`verum_kernel::intrinsic_dispatch::Evidence::Computed` yerine açıkça
doğrulanmamış bir atıf olarak kaydedin.

### AP-046 — MissingNegativeControl {#ap-046}

**Önem düzeyi:** error · **Aşama:** arch-check · **Bant:** proof-honesty

**Yüklem.** `DiagnosticContext.missing_negative_controls.is_empty()`.
Geçersiz veya boş girdilerin reddedildiğini kanıtlayan bir anlamsal
negatif kontrolden yoksun doğrulama iddialarını, anti-kalıp
denetleyicilerini veya test paketlerini işaretler.

**Giderim.** Pozitif kontrolleri, denetleyicinin geçersiz veya boş bir
girdiyi reddettiğini doğrulayan yanlışlayıcı bir karşı-örnek testiyle
eşleştirin.


## 3. Bir anti-kalıbın anatomisi {#3-the-anatomy-of-an-anti-pattern}

Katalogdaki her girdi aynı şekilde yapılandırılmıştır. Her kalıp
iyileştirme düzeyinde bir yüklemdir ve her tanı yapılandırılmış bir
karşı-örnektir.

```text
┌─ AP-NNN — ad ────────────────────────────────────────────────────┐
│                                                                  │
│  Önem düzeyi: error / warning / hint                             │
│  Bant:        core | ontology | mtac | cve-ah | proof-honesty    │
│  Aşama:       arch-check | post-arch | bundle                    │
│  Kararlı:     evet (RFC kilitli)                                 │
│                                                                  │
│  Yüklem:      forall Shape s, DiagnosticContext ctx.             │
│               P(s, ctx) → kusur                                  │
│                                                                  │
│  Tanı:        [özet + human_message + auto_fix_suggestion]       │
│                                                                  │
│  Giderim:     [kanonik düzeltme reçetesi]                        │
│                                                                  │
│  Yoklama:     en küçük yapay Shape + ctx karşı-örneği            │
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
```

Üç özellik yük taşıyıcıdır:

1. **RFC kodu kararlıdır.** `ATS-V-AP-001` her zaman
   `CapabilityEscalation`ı tanımlar. Denetim raporlarını tüketen
   araçlar bu koda kalıcı bir tanımlayıcı olarak güvenebilir.
2. **Yüklem yayımlanmıştır.** `check_all_anti_patterns` tarafından
   çağrılan her denetim,
   `verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()`
   içindeki kayıtlı bir girdiyle eşleşir.
3. **Her kalıbın yürütülebilir bir yoklaması (probe) vardır.**
   `verum_kernel::arch_probe`, sessiz denetleyici kaldırma veya ayrım
   gözetmeden tetiklenme durumlarını önlemek için her kodu hem ihlal
   eden bir karşı-örnekle (pozitif kontrol) hem de temiz varsayılan
   taban çizgisiyle (negatif kontrol) eşleştirir.

## 4. Önem düzeyleri {#4-severity-levels}

`Severity` üç tanı düzeyi tanımlar:

- **Error** — derleyici/denetim hatası olarak raporlanan sert ihlal.
- **Warning** — derleyici ve `verum audit` tarafından yüzeye çıkarılan
  engelleyici olmayan tanı. Yumuşak kip yükseltmeleri (`strict: false`
  iken `AP-001`, `AP-034`, `AP-039`, `AP-040`) ve danışma denetimleri
  (`AP-017`, `AP-021`, `AP-025`, `AP-028`, `AP-029`, `AP-031`) için
  kullanılır.
- **Hint** — düşük öncelikli öneriler için `Severity` içinde
  tanımlanmıştır (`Error | Warning | Hint`).

Önem düzeyi seçimi `verum_kernel::arch_anti_pattern` içindeki her
`check_*` işlevinde kodlanmıştır. `@arch_module(strict: true)`
ayarlandığında dört denetim (`AP-001`, `AP-034`, `AP-039`, `AP-040`)
`Warning` düzeyinden `Error` düzeyine yükselir. `AP-010`
(`CveIncomplete`) ek olarak
`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`
aracılığıyla karşılanmamış bir yükümlülük olarak sınıflandırılır:
olağan derleme, ödenmemiş kanıt borcunun bağımlı modüller boyunca
zincirleme yayılmaması için bunu aynı kararlı kodla bir uyarı olarak
yüzeye çıkarırken, `verum arch check --strict` ve `verum audit` bunu
başarısızlıkla sonuçlanan bir hata olarak ele alır.

## 5. Aşamalar {#5-phases}

Kalıplar üç mimari denetim aşamasında tetiklenir:

- **arch-check** — `phase_ats_v`
  (`verum_compiler::pipeline::ats_v_phase`, her modül `on_module_parsed`
  aracılığıyla ayrıştırıldıktan sonra ve kod üretimi/yürütmeden önce
  çağrılır) sırasında cog bazında. Çekirdek yetenek/CVE denetimleri,
  ontoloji denetimleri, yerel CVE-AH denetimleri ve kanıt dürüstlüğü
  denetimleri burada tetiklenir.
- **post-arch** — cog'lar arası eş kayıt defteri ve geçişli bağımlılık
  çizgesi üzerinde gezinirken (`AP-003`, `AP-005`, `AP-009`, `AP-012`,
  `AP-018`, `AP-019`, `AP-022`, `AP-023`, `AP-024`, `AP-033`, `AP-036`).
- **bundle** — denetim zamanında, `verum audit --bundle` proje çapında
  modal-zamansal girdileri çalıştırdığında
  (`verum_kernel::arch_anti_pattern::DiagnosticContext` alanları
  `temporal_samples`, `counterfactual_pairs`,
  `refactorings_without_adjoint`, `claimed_universal_property`,
  `declared_evolutions` ve `yoneda_observer_diff` üzerinden `AP-027` ..
  `AP-032`).

## 6. Açık köprüler ve tanıklar (sessiz bastırma yok) {#6-suppressions-and-exceptions}

ATS-V'de küresel bir bastırma bayrağı ve `@allow(...)` kaçış kapağı
yoktur; mimari kusurlar derleyici ve denetim çıktısında gözlemlenebilir
kalır. Bir geçiş veya yapısal kalıp kasıtlı olduğunda, yazar tanıyı
susturmak yerine ilgili türlenmiş köprüyü veya tanığı bildirir:

- **Temeller arası bileşim** (`AP-005`, `AP-019`, `AP-023`, `AP-026`)
  — `@framework(bridge_corpus, ...)` veya
  `@arch_corpus(foundation_bridges: [...])` aracılığıyla bir köprü
  bildirin.
- **Katmanlar arası çağrılar** (`AP-004`) —
  `@bridge_tier(from: Tier.X, to: Tier.Y)` bildirin veya izin verilen
  katmanları `at_tier: Tier.MultiTier([...])` içinde listeleyin.
- **Kasıtlı öz-gönderim** (`AP-040`) —
  `@arch_module(declarations: ShapeDeclarations { ... })` içinde bir
  `SelfReferenceWitness` sağlayın.
- **Aşamalı benimseme** — bir cog'u uyumlu hale getirirken katı kipte
  yükseltilen denetimlerin (`AP-001`, `AP-034`, `AP-039`, `AP-040`)
  hata yerine uyarı üretmesi için `strict: true` ayarını atlayın.

## 7. Katalog büyümesi {#7-catalog-growth}

Katalog yalnızca eklemelidir:

- Yeni kalıplar bir sonraki kullanılmayan RFC koduna (`ATS-V-AP-NNN`)
  eklenir.
- Mevcut kodlar hiçbir zaman yeniden kullanılmaz; bir kalıbı kaldırmak
  veya kullanımdan kaldırmak en az iki küçük sürüm süren bir
  kullanımdan kaldırma döngüsü gerektirir.
- Yeni bir kod eklemek, aynı değişiklik içinde
  `verum_kernel::arch_anti_pattern::AntiPatternCode`u, `check_*`
  işlevini, `verum_kernel::arch_probe` içindeki yoklamasını,
  `core/architecture/anti_patterns.vr` dosyasını ve taraflar arası
  hizalama testi `crates/verum_kernel/tests/k_arch_v_alignment.rs`yi
  güncellemeyi gerektirir.

## 8. Denetim kapısı {#8-the-audit-gate}

`verum audit --arch-discharges` ATS-V çekirdek ibra içsellerini
dağıtır, `verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()`i
listeler ve `target/audit-reports/arch-discharges.json` dosyasını yazar:

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_architectural_type_system",
  "spec": "ats-v spec",
  "load_bearing": true,
  "intrinsics": [
    {
      "intrinsic": "kernel_arch_capability_discipline",
      "description": "Capability discipline (AP-001 + AP-002)",
      "holds": true,
      "reason": "..."
    }
  ],
  "anti_pattern_catalog": {
    "patterns": [
      {
        "code": "ATS-V-AP-001",
        "name": "CapabilityEscalation",
        "docs_url": "https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001",
        "is_mtac": false,
        "stability": "v1.0"
      }
    ]
  }
}
```

JSON raporunu doğrudan standart çıktıya (stdout) yazdırmak için
`--format json` geçirin. Listelenen herhangi bir çekirdek içseli
dağıtılamazsa komut sıfırdan farklı bir çıkış koduyla sonlanır.

## 9. Bir bakışta varsayılan önem düzeyleri {#9-default-severity-at-a-glance}

`strict: true` kipinde, `crates/verum_kernel/src/arch_anti_pattern.rs`
içindeki 46 `check_*` işlevi şu şekilde dağılır:

| Önem Düzeyi | Sayı | Kalıplar |
|---|---|---|
| Error | 40 | `AP-001`..`AP-010` (core), `AP-011`..`AP-016`, `AP-018`..`AP-020`, `AP-022`..`AP-024`, `AP-026` (ontology), `AP-027`, `AP-030`, `AP-032` (mtac), `AP-033`..`AP-040` (cve-ah), `AP-041`..`AP-046` (proof-honesty) |
| Warning | 6 | `AP-017` (`OrphanCapability`), `AP-021` (`PersistenceMismatch`), `AP-025` (`DeclarationDrift`, ancak `Error` üreten AT-5 hatalı biçimlendirilmiş `consumes` hariç), `AP-028` (`CounterfactualBrittleness`), `AP-029` (`MissedAdjoint`), `AP-031` (`PhantomEvolution`) |
| Hint | 0 | `Severity.Hint` numaralandırmada tanımlıdır; 46 varsayılan denetimden hiçbiri `Hint` üretmez |

`strict: false` olduğunda, dört katı kip hatası (`AP-001`, `AP-034`,
`AP-039`, `AP-040`) `Warning` düzeyine yumuşar ve `AP-010`
(`CveIncomplete`) yalnızca `lifecycle` değeri `Lifecycle.Theorem(...)`
olduğunda (AT-2 kapanış denetimi aracılığıyla) tetiklenir.

## 10. Verum tarafı yüzeyi {#10-verum-side-surface}

46 kalıplık katalog, Verum tarafında `core.architecture.anti_patterns`
içinde birinci sınıf bir toplam türü olarak sunulur:

```verum
public type AntiPatternCode is
    | CapabilityEscalation       // AP-001
    | CapabilityLeak             // AP-002
    // ... 43 more variants
    | MissingNegativeControl;    // AP-046

public fn anti_pattern_code_str(c: AntiPatternCode) -> Text;      // "ATS-V-AP-NNN"
public fn anti_pattern_name(c: AntiPatternCode) -> Text;          // "PascalCase"
public fn anti_pattern_full_roster() -> List<AntiPatternCode>;    // all 46
public fn anti_pattern_roster_size_invariant() -> Bool;           // pin: == 46
public fn anti_pattern_is_proof_honesty(c: AntiPatternCode) -> Bool;
```

Verum cog'ları çalışma zamanı gezinmeleri oluşturmak için
`anti_pattern_full_roster()` üzerinde yineleme yapabilir. Liste boyutu
`crates/verum_kernel/tests/k_arch_v_alignment.rs`
(`pin_anti_pattern_code_count_canonical`) ve `verum_kernel::arch_probe`
içindeki yürütülebilir yoklamalarla sabitlenmiştir
(`every_roster_code_has_a_probe` yanlışlanamayan herhangi bir liste
girdisini reddeder).

Eşlik eden türler:

```verum
public type Severity is | Error | Warning | Hint;
public fn severity_tag(s: Severity) -> Text;

public type AntiPatternViolation is {
    code: AntiPatternCode,
    severity: Severity,
    summary: Text,
    human_message: Text,
    auto_fix_suggestion: Maybe<Text>,
};

public type DiagnosticContext is {
    cog_name: Text,
    parent_module: Maybe<Text>,
};

public fn diagnostic_context_default() -> DiagnosticContext;
```

`AntiPatternViolation`, ATS-V aşaması tarafından yapılandırılmış bir
derleyici tanısı olarak yüzeye çıkarılan çift hedef kitleli yükü (hem
insan tarafından okunabilir açıklama hem de makine tarafından okunabilir
RFC kodu) taşır.

## 11. Uygulama durumu {#11-implementation-status}

Kanonik 46 kalıplık listedeki her kodun
`crates/verum_kernel/src/arch_anti_pattern.rs` içinde karşılık gelen
bir `pub fn check_*` gerçeklemesi vardır:

| AP kodu | Denetim işlevi | Bant |
|---|---|---|
| AP-001 | `check_capability_escalation` | core |
| AP-002 | `check_capability_leak` | core |
| AP-003 | `check_dependency_cycle` | core |
| AP-004 | `check_tier_mixing` | core |
| AP-005 | `check_foundation_drift` | core |
| AP-006 | `check_register_mixing` | core |
| AP-007 | `check_tx_straddling` | core |
| AP-008 | `check_resource_straddling` | core |
| AP-009 | `check_lifecycle_regression` | core |
| AP-010 | `check_cve_incomplete` | core |
| AP-011 | `check_stratum_admissible` | ontology |
| AP-012 | `check_invariant_violation` | ontology |
| AP-013 | `check_dangling_message_type` | ontology |
| AP-014 | `check_unauthenticated_crossing` | ontology |
| AP-015 | `check_deterministic_violation` | ontology |
| AP-016 | `check_capability_duplication` | ontology |
| AP-017 | `check_orphan_capability` | ontology |
| AP-018 | `check_missing_handoff` | ontology |
| AP-019 | `check_foundation_downgrade` | ontology |
| AP-020 | `check_time_bound_leakage` | ontology |
| AP-021 | `check_persistence_mismatch` | ontology |
| AP-022 | `check_capability_laundering` | ontology |
| AP-023 | `check_foundation_forgery` | ontology |
| AP-024 | `check_transitive_lifecycle_regression` | ontology |
| AP-025 | `check_declaration_drift` | ontology |
| AP-026 | `check_foundation_content_mismatch` | ontology |
| AP-027 | `check_temporal_inconsistency` | mtac |
| AP-028 | `check_counterfactual_brittleness` | mtac |
| AP-029 | `check_missed_adjoint` | mtac |
| AP-030 | `check_universal_property_violation` | mtac |
| AP-031 | `check_phantom_evolution` | mtac |
| AP-032 | `check_yoneda_inequivalent_refactor` | mtac |
| AP-033 | `check_retracted_citation_use` | cve-ah |
| AP-034 | `check_hypothesis_without_maturation_plan` | cve-ah |
| AP-035 | `check_interpretation_in_mature_corpus` | cve-ah |
| AP-036 | `check_observer_impersonation` | cve-ah |
| AP-037 | `check_boundless_audit` | cve-ah |
| AP-038 | `check_implicit_substrate` | cve-ah |
| AP-039 | `check_anchoring_overextension` | cve-ah |
| AP-040 | `check_self_reference_without_operator` | cve-ah |
| AP-041 | `check_vacuous_contract` | proof-honesty |
| AP-042 | `check_silent_admit_leak` | proof-honesty |
| AP-043 | `check_bare_bool_witness_field` | proof-honesty |
| AP-044 | `check_missing_non_vacuity_witness` | proof-honesty |
| AP-045 | `check_uncertified_builtin_or_axiom` | proof-honesty |
| AP-046 | `check_missing_negative_control` | proof-honesty |

Her denetim `Option<AntiPatternViolation>` döndürür — `None` yüklemin
sağlandığı (ihlal olmadığı) anlamına gelir ve `Some(v)` yapılandırılmış
tanıyı taşır. `check_all_anti_patterns` 46 denetleyicinin tamamını artı
dört çekişmeli kapatma denetimini çalıştırır ve ihlalleri toplar.
`crates/verum_kernel/tests/k_arch_v_alignment.rs::pin_all_canonical_codes_have_check_function`
hizalama testi, `AntiPatternCode` içindeki her varyantın karşılık gelen
bir `pub fn check_*` gerçeklemesine sahip olduğunu doğrular.

## 12. Bir kalıp nasıl ibra edilir {#12-how-a-pattern-is-discharged}

Bir `@kernel_discharge("kernel_arch_…")` atıfı, `verum_kernel::arch_probe`
içinde o kalıp için çekirdek yoklamasını çağırır. Çekirdek, kalıbın
kanonik karşı-örneğini her iki kontrolle birlikte canlı sürücü
`check_all_anti_patterns` üzerinde yürütür:

- ihlal eden karşı-örnek o kalıbın koduyla raporlanmalıdır; böylece
  silinmiş, bağlanmamış veya boş bir denetim başarısız olur
  (`CheckerSilent`);
- temiz taban çizgisi
  (`verum_kernel::arch::Shape::default_for_unannotated()` ve boş bir
  `verum_kernel::arch_anti_pattern::DiagnosticContext`) sessiz kalmalıdır;
  böylece ayrım gözetmeyen bir denetim başarısız olur
  (`CheckerIndiscriminate`).

Bu nedenle 46 kalıbın tamamı ayrı ayrı yanlışlanabilir tanı
yoklamalarıdır. Karar, *hesaplanan* tanı denetimlerini biçimsel kanıt
yeniden oynatmadan ayırır — kanıt türlerinin nasıl kaydedildiği ve
denetlendiği için bkz.
[kanıt dürüstlüğü](/tr/docs/verification/proof-honesty#evidence-not-just-a-count).

### Çekişmeli kapatma aksiyomları {#adversarial-closure-axioms}

46 bildirimsel kalıbın ötesinde `core.architecture.anti_patterns`,
bildirimsel yüzeye yönelik bilinen saldırı vektörlerini kapatan çekirdek
ibra aksiyomları bildirir:

- `kernel_arch_capability_ontology_check` (AT-1) —
  `Capability.CustomCapability(Text)` (`core/architecture/types.vr`)
  için kayıt defteri doğrulaması.
- `kernel_arch_theorem_cve_required` (AT-2) — `Lifecycle.Theorem(...)`,
  `strict`ten bağımsız olarak tam CVE-kapanışı gerektirir.
- `kernel_arch_yoneda_canonical_roster_complete` (AT-3) — Yoneda
  denkliği kararları beş kanonik gözlemcinin tamamını kapsamalıdır.
- `kernel_arch_consumes_format_check` (AT-5) — `consumes` girdileri
  `<resource>/<positive_int> <unit>` biçimiyle eşleşmelidir.

CVE ifade hijyeni bandı (`AP-033` .. `AP-040`) bireysel ibra uç
noktaları sunar: `kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check` ve
`kernel_arch_self_reference_check`.

Saldırı vektörü analizi için bkz.
[çekişmeli tehdit modellemesi](../red-team.md).

## 13. Çapraz başvurular {#13-cross-references}

- [Yetenek / bileşim çekirdeği (AP-001 .. AP-010)](./classical.md)
- [Sınır / yaşam döngüsü / yetenek ontolojisi + CVE ifade hijyeni (AP-011 .. AP-026 + AP-033 .. AP-040)](./articulation.md)
- [Modal-zamansal anti-kalıplar (AP-027 .. AP-032)](./mtac.md)
- [Tam kalıp dizini (AP-001 .. AP-046)](./coherence.md)
- [Kanıt dürüstlüğü denetimi](../../verification/proof-honesty.md) —
  sözdizimsel kanıt gövdesi denetimi ve kanıt sınıflandırması.
- [Denetim protokolü](../audit-protocol.md) — kapıları çalıştırma.
- [Çekişmeli tehdit modellemesi](../red-team.md) — saldırı vektörleri
  ve bunların kapatma aksiyomları.
- [İşlevselleştirme yüzeyi](../operationalisation.md) — anti-kalıp
  listelenebilir yüzeyi dahil salt-veri yardımcıları kataloğu.
- [Taraflar arası sabitleme testleri](../cross-side-pin.md) — 46
  kalıplık listeyi sabitleyen çekirdek ↔ Verum hizalama disiplini.
- [Üç dikey eksen](../orthogonality.md) — `AP-001`in neden hesaplama
  özelliği sisteminden farklı bir kusur sınıfını yakaladığı.
