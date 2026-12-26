---
sidebar_position: 2
title: "Yetkinlik / bileşim çekirdeği (AP-001 .. AP-010)"
description: "İlk on ATS-V anti-kalıbı: yetkinlik disiplini, bileşim cebiri, yaşam döngüsü sıralaması, temel kayması, ifade düzeyi karıştırma, işlem / kaynak taşması ve CVE-kapanışı tamlığı."
slug: "/tr/docs/architecture-types/anti-patterns/classical"
locale: "tr"
canonicalId: "architecture-types/anti-patterns/classical"
canonicalSha256: "3b834e9daff1f655"
---

# Yetkinlik / bileşim çekirdeği (AP-001 .. AP-010) {#capability-composition-core-ap-001-ap-010}

1. Bant, doğrudan sekiz [ATS-V ilkelinden](../primitives/overview.md) ve
[CVE-kapanışı](../cve/overview.md) disiplininden türeyen on temel mimari
kusuru kapsar. Bu banttaki kalıplar ya **arch-check** (cog bazında) ya da
**post-arch** (cog'lar arası eş çözümlemesi) sırasında tetiklenir ve her
birinin hedefli bir giderme yöntemi vardır.

Bu sayfa işlemsel başvuru kaynağıdır: her madde
`crates/verum_kernel/src/arch_anti_pattern.rs` tarafından denetlenen yüklemi,
neden önemli olduğunu, temsili tanılama çıktısını ve kanonik giderme
yöntemini belirtir.

Kataloğun genel yapısı için
[Anti-kalıp genel bakışına](./overview.md) bakın. Yüklem düzeyindeki
biçimselleştirme için
[doğrulama → sağlamlık kapıları](../../verification/soundness-gates.md) sayfasına bakın.

---

## AP-001 — CapabilityEscalation {#ap-001}

**Önem derecesi:** katı kipte hata, yumuşak kipte uyarı · **Evre:** arch-check · **Bant:** core

**Yüklem.** `@arch_module(requires: [...])` yazıldığında,
`forall c ∈ inferred_used_capabilities(cog). c ∈ Shape.requires`.
Belirtilmemiş bir `requires` alanı boş bir kısıt olarak ele alınmaz;
`requires` açıkça bildirildiğinde, cog gövdesi bunun dışındaki hiçbir
yetkinliği çağıramaz.

**Neden önemlidir.** Yetkinlik bildirimleri mimarinin denetim
izidir: *bildirmediği* bir şeyi *kullanan* bir cog denetlenmemiş bir
yüzey oluşturur. `@arch_module` özniteliğini okuyan denetçi cog'un
zararsız olduğu sonucuna varır; çalışma zamanı ise buna katılmaz.

**Tanılama.**
```text
ATS-V-AP-001 [error] in cog `my_app.checkout`:
  Capability/ies not declared in @arch_module(requires): network, persist
  Cog uses 2 capability/ies that are not declared in its
  @arch_module(requires). Add them to the requires list, or remove the usage.
```

**Giderme.** Çıkarılan yetkinlikleri `requires` listesine ekleyin
veya gövdedeki kullanımı kaldırın.

```verum
// Önce — gövde veritabanı okumasını kullanıyor, öznitelik yalnızca günlük okumasını bildiriyor.
@arch_module(requires: [Capability.Read(ResourceTag.Logger)])
module my_app.checkout;

// Sonra — bildirim çıkarılan yetkinlik yüzeyiyle eşleşir.
@arch_module(requires: [
    Capability.Read(ResourceTag.Database("main")),
    Capability.Read(ResourceTag.Logger),
])
module my_app.checkout;
```

---

## AP-002 — CapabilityLeak {#ap-002}

**Önem derecesi:** hata · **Evre:** arch-check · **Bant:** core

**Yüklem.** `forall c : Linear ∈ uses(cog). c.scope ⊆ cog.scope`.
Doğrusal / afin yetkinlikler (`@quantity(1)` altında) dışarı
sızmadan verildiği kapsam içinde tüketilmelidir.

**Neden önemlidir.** Doğrusal yetkinlikler çoğaltılmaması gereken
kaynakları kodlar (tek kullanımlık bir belirteç, kapatılması gereken
bir dosya tanıtıcısı, kullanılması gereken bir yetkilendirme). Bunlardan
birinin verildiği kapsam dışına kaçmasına izin vermek çokluk
sözleşmesini bozar — çağıran istemeden çift harcama yapabilir.

**Tanılama.**
```text
ATS-V-AP-002 [error] in cog `my_app.payment`:
  3 linear/affine capability/ies escape their scope
  A capability marked linear or affine via @quantity(1) was passed beyond
  its declared scope. Linear capabilities must be consumed exactly once
  within their issuing scope.
```

**Giderme.** Yetkinliği kapsam içinde tüketin veya çoğaltma kabul
edilebilirse `@quantity(1)` değerini `@quantity(omega)` ile
değiştirin.

---

## AP-003 — DependencyCycle {#ap-003}

**Önem derecesi:** hata · **Evre:** post-arch · **Bant:** core

**Yüklem.** `acyclic(composes_with_graph)`. Cog,
`@arch_module(composes_with: [...])` bildirimlerinden oluşan hiçbir
döngüde yer almamalıdır.

**Neden önemlidir.** Mimari bileşim bir graf değil, bir ormandır.
Bir döngü, mimarinin iyi temellendirilmiş bir inşa sırasına sahip
olmadığı anlamına gelir — cog'lar bir temel durum olmaksızın
karşılıklı olarak birbirine bağımlıdır. Bu durum genellikle döngüyü
kırması gereken eksik bir protokol sınırına işaret eder.

**Algılama.** Cog'u içeren herhangi bir döngü (kendi kendine döngü veya
güçlü bağlı bir bileşen oluşturan iki ya da daha fazla cog) tetikler.
Aşağı akıştaki *herhangi bir* döngüsel bileşene salt erişilebilirlik
**tetiklemez** — denetim, bu cog'un aşağı akışta bir döngüye ulaşıp
ulaşmadığını değil, bir döngüde yer alıp almadığını sorar.

**Tanılama.**
```text
ATS-V-AP-003 [error] in cog `my_app.alpha`:
  Cog my_app.alpha participates in a dependency cycle
  Cog my_app.alpha appears in a cycle of @arch_module(composes_with)
  declarations. Architectural composition graphs must be acyclic.
```

**Giderme.** Her iki cog'un da kullandığı bir protokol sınırı
(`type ... is protocol { ... }`) tanımlayarak veya paylaşılan
sorumluluğu üçüncü bir cog'a çıkararak döngüyü kırın.

---

## AP-004 — TierMixing {#ap-004}

**Önem derecesi:** hata · **Evre:** arch-check · **Bant:** core

**Yüklem.** `forall callee_tier. caller.at_tier.compatible_with(callee_tier)`.
Katman uyumluluğu (`tier_compatible_with` ve çekirdek `verum_kernel::arch::Tier::compatible_with` uyarınca):

- Aynı katmanlı bileşimler her zaman uyumludur.
- Bir `MultiTier(allowed)`, `allowed` içindeki her katmanla uyumludur.
- `Check` katmanı yalnızca tür denetimine özel olduğu için hiçbir
  çalışma zamanı katmanıyla (`Interp`, `Aot`, `Gpu`) uyumlu değildir.
- Açık bir katman köprüsü olmayan farklı çalışma zamanı katmanları
  uyumsuzdur.

**Neden önemlidir.** Katman 0 (`Interp`), Katman 1 (`Aot`) ve Katman 2 (`Gpu`)
farklı yürütme semantiklerine, çağrı uzlaşımlarına ve çalışma zamanı
değişmezlerine sahiptir. Açık bir köprü olmadan katmanları aşmak katman
yalıtımını bozar.

**Giderme.** Ya `at_tier` değerini çağrılan katmanları içerecek
biçimde `MultiTier` olarak değiştirin ya da katman geçiş sınırını
açıklayan açık bir `@bridge_tier(from: Tier.X, to: Tier.Y)` ek açıklaması
(`verum_kernel::arch_parse::parse_bridge_tier` tarafından ayrıştırılır)
ekleyin.

---

## AP-005 — FoundationDrift {#ap-005}

**Önem derecesi:** hata · **Evre:** post-arch · **Bant:** core

**Yüklem.**
`forall (A, B) ∈ composes. A.foundation = B.foundation ∨ A.foundation ⊑ B.foundation ∨ B.foundation ⊑ A.foundation`.
İki cog yalnızca temelleri aynı olduğunda veya biri diğeri tarafından
*doğrudan kapsandığında* (yalnızca kanonik kapsama ilişkileri:
`Mltt → Cic` ve `Hott → Cubical`) bileşebilir. Paradigmalar arası bileşim,
`@framework(bridge_corpus, ...)` veya `@arch_corpus(foundation_bridges: [...])`
aracılığıyla atıf yapılan açık bir funktor-köprüsü gerektirir.

**Neden önemlidir.** Temeller meta-kuramsal güç varsayımları
taşır. Bir HoTT cog'unu yalnızca ZFC olan bir cog ile bileştirmek,
kanıtlanabilir biçimde farklı olan evren yükselişi / kümülatiflik
disiplinlerini karıştırır; bir köprü olmaksızın bir temelde kanıtlanan
teoremlere diğerinde atıf yapılamaz.

**Giderme.** Ya temelleri hizalayın (birleşen cog'u aynı temele
taşıyın) ya da yüklemleri sadık biçimde çeviren bir funktor-köprüsü
bildirimi ekleyin.

---

## AP-006 — RegisterMixing {#ap-006}

**Önem derecesi:** hata · **Evre:** arch-check · **Bant:** core

**Yüklem.** `forall citation ∈ proof_body(cog). citation.register ∉ Forbidden`.
CVE §6.7 (L6 anti-felsefi değişmez) uyarınca, biçimsel teoremler yük
taşıyıcı gerekçe olarak otoriteye başvuru, görüngübilimsel, geleneksel,
yorumlayıcı veya ontolojik-bildirim kaynaklarına atıf yapamaz. Yasaklı
ifade düzeyi (register) taksonomisi
[`ForbiddenRegisterKind`](../../reference/glossary)
(`AuthoritativeAppeal`, `Phenomenological`, `Traditional`,
`Interpretive`, `OntologicalDeclaration`) ile tanımlanır.

**Neden önemlidir.** Biçimsel bir kanıtın yük taşıyıcı gerekçesi
yapısal / çekirdekçe giderilmiş / biçimsel olarak atıflanmış olmalıdır.
Otoriteye başvuru ("X böyle dedi") kanıt düzeyinde bir mimari
kusurdur: geçişli atıf disiplini altında bileşmez.

**Giderme.** Yasaklı ifade düzeyi atıfını yapısal / çekirdekçe
giderilmiş / biçimsel olarak atıflanmış bir başvuruyla değiştirin.

---

## AP-007 — TxStraddling {#ap-007}

**Önem derecesi:** hata · **Evre:** arch-check · **Bant:** core

**Yüklem.** `forall tx : Affine. !crosses_async(tx)`. Bir afin
işlem (`@quantity(1)` altında tutulan), eşzamansız (async) kapsamını
aşmamalıdır.

**Neden önemlidir.** Bir `await` noktası boyunca tutulan işlem
belirsizleşir — askıya alınan görev hâlâ işlemin kilidini tutuyor
mudur? Farklı eşzamansız çalışma zamanları farklı yanıtlar verir;
mimari kural bu belirsizliği yapısal yasaklama yoluyla ortadan kaldırır.

**Giderme.** Ya `await` noktasından önce işlemi kesinleştirin (commit) /
geri alın (rollback) ya da yapılandırılmış eşzamanlılığın kapsamı
zorlaması için işlem taşıyan bloğu bir `nursery { ... }` içine yeniden
yapılandırın.

---

## AP-008 — ResourceStraddling {#ap-008}

**Önem derecesi:** hata · **Evre:** arch-check · **Bant:** core

**Yüklem.** `forall h : LinearResource. !escapes_scope(h)`.
Dosya tanıtıcıları, veritabanı bağlantıları, muteksler — her doğrusal
kaynak, verildiği kapsam içinde serbest bırakılmalıdır (açıkça
kapatılmalı veya kapsam çıkışında düşürülmelidir).

**Neden önemlidir.** Doğrusal kaynakların tür sisteminin izlediği
değişmezleri vardır: kapalı bir dosya tanıtıcısı okunabilir olmamalıdır,
serbest bırakılmış bir muteks iki kez tutulmamalıdır. Bir kaynağın
kapsam dışına kaçmasına izin vermek bu değişmezlerin, onları
zorlayamayacak bir bağlama sızması anlamına gelir.

**Giderme.** Her çıkış yolunun tanıtıcıyı kapsam içinde serbest
bırakması için `defer resource.close()` kullanın veya sahipliği
`@quantity(1)` aracılığıyla açıkça çağırana döndürün.

---

## AP-009 — LifecycleRegression {#ap-009}

**Önem derecesi:** hata · **Evre:** post-arch · **Bant:** core

**Yüklem.** `forall (citing, cited) ∈ citations. citing.lifecycle.rank() ≤ cited.lifecycle.rank()`.
Daha yüksek dereceli bir eser kesinlikle daha düşük dereceli bir esere
atıf yapmamalıdır (`citing.lifecycle.rank() > cited.lifecycle.rank()`
olduğunda bir ihlal tetiklenir). Sıralama sabittir
(`lifecycle_rank` ve çekirdek `verum_kernel::arch::Lifecycle::rank` uyarınca):

`Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3) > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)`.

**Neden önemlidir.** Atıf yük taşıyıcı güç aktarır: bir Hipoteze `[H]`
atıf yapan bir Teorem `[T]`, teoremi ancak o hipotez kadar güçlü
kılar. Olgun külliyat olduğunu öne süren belgeler geriye dönük atıflar
yoluyla kendilerini sessizce zayıflatmamalıdır.

**Tanılama.**
```text
ATS-V-AP-009 [error] in cog `my_app.checkout`:
  Lifecycle theorem cog cites lower-rank: my_app.experimental.zk_proof (hypothesis)
  A cog at lifecycle stage [theorem] cites cogs at lower stages.
  Higher-confidence artifacts must not depend on lower-confidence ones.
```

**Giderme.** Ya atıf yapılan eseri en az atıf yapan eserin
derecesine olgunlaştırın ya da atıf yapan eserin derecesini
açıkça düşürün.

---

## AP-010 — CveIncomplete {#ap-010}

**Önem derecesi:** katı kipte ve `Lifecycle.Theorem` için hata (karşılanmamış yükümlülük) · **Evre:** arch-check · **Bant:** core

**Yüklem.** `Shape.strict ⇒ Shape.cve_closure.is_fully_closed()`
ve koşulsuz olarak
`Shape.lifecycle = Theorem(…) ⇒ Shape.cve_closure.is_fully_closed()`.
Her iki öncülden biri altındaki bir cog, üç CVE-kapanışı ekseninin tamamını
bildirmelidir:

- **C** — Kurucu tanık (işlev veya kurucu yolu).
- **V** — Doğrulama stratejisi (dokuz `@verify(...)` merdiven
  basamağından biri).
- **E** — Yürütülebilir eser (giriş noktası veya denetim komutu).

`arch_anti_pattern.rs` içinde `check_cve_incomplete`, `strict: true`
olduğunda `Error` yayar (katı olmayan cog'lar için `None` döndürür) ve
eşlik eden AT-2 kapanışı denetimi `check_theorem_cve_required_v`, `strict`
değerinden bağımsız olarak `Lifecycle.Theorem(…)` için `Error` önem
derecesinde `CveIncomplete` yayar (bkz. [Lifecycle §4.1](../primitives/lifecycle.md) ve
[Kırmızı takım kapanışı](../red-team.md)). `AntiPatternCode.CveIncomplete`
karşılanmamış bir yükümlülük (`is_unmet_obligation()`) olarak sınıflandırıldığından,
sıradan derleme bunu aynı kararlı kodla bir uyarı olarak yüzeye çıkarırken,
`verum arch check --strict` ve `verum audit` bunu başarısız kılan bir hata
olarak ele alır. Ayrıca `@arch_module(strict: true)` özniteliğinin ayrıştırma
zamanında üç CVE ekseninin tamamını gerektirdiğini (`ArchParseError.MissingRequired`)
unutmayın.

**Neden önemlidir.** CVE-kapanışı işlemsel mühendislik
sözleşmesidir: her iddianın bir kurucu tanığı, bir doğrulama
mekanizması ve yürütülebilir bir eseri vardır. Bir eksenin eksik olması,
iddianın CVE disiplini altında bileşmediği anlamına gelir.

**Giderme.** Eksik eksenleri ekleyin — ya kayıt yazımıyla

```verum
@arch_module(
    cve_closure: CveClosure {
        constructive:        Maybe.Some("explicit_constructor_path"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum extract --target=rust"),
    },
)
module my_app.checkout;
```

ya da düz alanlarla `cve_closure_C: "…", cve_closure_V_strategy: Certified, cve_closure_E: "…"`
(her iki yazım da aynı üçlüyü besler) — **veya** yaşam döngüsünü
dürüst durumuna (`Definition` / `Conditional` / `Postulate` / `Plan` /
`Hypothesis`) indirin.

---

## Ayrıca bkz. {#see-also}

- [Anti-kalıp kataloğu genel bakışı](./overview.md) — 46 girdilik tam
  tabloyu ve kanıt dürüstlüğü bandını (AP-041..AP-046) içeren dizin sayfası.
- [Sınır / yaşam döngüsü / yetkinlik ontolojisi + CVE ifade hijyeni (AP-011..AP-026 + AP-033..AP-040)](./articulation.md)
- [Kipli-zamansal anti-kalıplar (AP-027..AP-032)](./mtac.md)
- [CVE üç eksenli kapanış](../cve/overview.md)
- [ATS-V ilkeleri — yetkinlik, temel, katman, yaşam döngüsü](../primitives/overview.md)
