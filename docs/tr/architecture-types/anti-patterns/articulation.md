---
sidebar_position: 3
title: "Sınır / yaşam döngüsü / yetkinlik ontolojisi + CVE ifade hijyeni (AP-011..AP-026 + AP-033..AP-040)"
description: "Sınır, yaşam döngüsü ve yetkinlik ontolojisi anti-kalıpları (AP-011..AP-026) ile CVE ifade hijyeni bandı (AP-033..AP-040): tabaka kabul edilebilirliği, sınır değişmezleri, ileti bildirimleri, kimlik doğrulama, belirlenimlilik, yetkinlik türleri, yaşam döngüsü geçişliliği, bildirim kayması, temel hizalaması ve CVE ifade disiplini."
slug: "/tr/docs/architecture-types/anti-patterns/articulation"
locale: "tr"
canonicalId: "architecture-types/anti-patterns/articulation"
canonicalSha256: "1ddb5d6f5c568d50"
---

# Sınır / yaşam döngüsü / yetkinlik ontolojisi + CVE ifade hijyeni (AP-011..AP-026 + AP-033..AP-040) {#boundary-lifecycle-capability-ontology-cve-articulation-hygiene-ap-011-ap-026-ap-033-ap-040}

Bu sayfa iki banttan derlenen **24 anti-kalıbı** kapsar:

- **AP-011..AP-026 (16 kalıp)** — sınır, yaşam döngüsü ve yetkinlik
  ontolojisi. Bunlar **yetkinlik ontolojisini** (doğrusal / afin /
  ilgili / kısıtlanmamış türler), **sınır disiplinini** (ileti
  bildirimleri, kimlik doğrulama, değişmezler) ve **yaşam döngüsü / temel
  geçişliliğini** (geçişli atıf zincirleri, bildirim ile gövde arasındaki
  kayma, temel-içerik hizalaması) kapsar.
- **AP-033..AP-040 (8 kalıp)** — CVE ifade hijyeni. Bunlar cog'ların
  Constructive / Verifiable / Executable giderimlerini nasıl *ifade
  ettiğini* kapsar: geri çekilmiş atıf kullanımı, olgunlaşma planı
  olmayan hipotez, olgun külliyatta yorum, gözlemci taklidi, sınırsız
  denetim, örtük bilişsel dayanak, dayanaklandırma aşırı genişletmesi ve
  açık bir operatör tanığı olmayan öz-gönderim.

Bu sayfadaki kalıplar ya **arch-check** (`Shape` ve
[`DiagnosticContext`](../../reference/glossary) üzerinde cog başına
yüklemler) ya da **post-arch** (cog grafını dolaşan geçişli yüklemler)
aşamasında tetiklenir.

Her girdi `crates/verum_kernel/src/arch_anti_pattern.rs` içinde
uygulanan yüklemi özetler. 46 kalıplık tam katalog dizini için
[Anti-kalıp genel bakışı](./overview.md) ve
[Katalog dizini](./coherence.md) sayfalarına bakın.

---

## AP-011 — AbsoluteBoundaryAttempt {#ap-011}

**Önem derecesi:** hata · **Evre:** arch-check · **Bant:** ontology

**Yüklem.** `Shape.stratum ≠ MsfsStratum.LAbs`.
`stratum: MsfsStratum.LAbs` bildiren bir cog AFN-T α'yı (MSFS Teoremi 5.1)
ihlal eder: mutlak temel tabakası kuruluşu gereği tekdüze biçimde boştur.

**Neden önemlidir.** `LAbs`, MSFS hiyerarşisinin "hiyerarşi dışı"
işaretçisidir; `LAbs` üyeliği *iddia eden* bir cog, AFN-T α'nın
çürüttüğü bir şeyi ileri sürer. Bu denetim
[yansıma kulesini](../../verification/reflection-tower) sessiz tabaka
bozulmasına karşı korur.

**Giderme.** Tabakayı cog'un modüli uzayındaki gerçek konumuna göre
`{LFnd, LCls, LClsTop}` seçeneklerinden biriyle değiştirin.

---

## AP-012 — InvariantViolation {#ap-012}

**Önem derecesi:** hata · **Evre:** post-arch · **Bant:** ontology

**Yüklem.** `forall (boundary, invariant, holds) ∈
DiagnosticContext.boundary_invariant_status. holds == true`. `preserves`
içinde bildirilen her `BoundaryInvariant` (`AllOrNothing`,
`DeterministicSerialisation`, `AuthenticatedFirst`,
`BackpressureHonoured`, `CustomInvariant(Text)`), cog'un uygulaması
tarafından korunmalıdır.

**Neden önemlidir.** Sınır değişmezleri iki tarafın sabitlediği
sözleşmedir. `AllOrNothing` *bildiren* ancak kısmi-durum trafiğine izin
veren bir sınırın işlem semantiği sağlam değildir — aşağı akış
tüketicileri sözleşmeye uyulmasına güvenir.

**Giderme.** Ya değişmezi `preserves` alanından çıkarın (gevşetilmiş
sözleşmeyi kabul edin) ya da gövdeyi değişmeze uyacak biçimde yeniden
yapılandırın (örneğin durum güncellemelerini bir koordinatör veya iki
aşamalı kesinleştirme içine sararak).

---

## AP-013 — DanglingMessageType {#ap-013}

**Önem derecesi:** hata · **Evre:** arch-check · **Bant:** ontology

**Yüklem.** `DiagnosticContext.dangling_message_types.is_empty()`.
Cog gövdesi tarafından gönderilen veya alınan her modüller arası ileti
türü, sınırın `messages_in` veya `messages_out` listesinde bildirilmelidir.

**Neden önemlidir.** Bildirilmemiş modüller arası trafik sessiz şema
kaymasına yol açar: tüketiciler sınırı neyin geçtiğini doğrulayamaz ve
denetçi gönderici ile alıcı arasındaki uyumluluğu doğrulayamaz.

**Giderme.** Sınırı geçen her türü, tiplenmiş bir `WireEncoding`
(`VerumNative`, `ProtoBuf(Text)`, `JsonEncoding(Text)` veya `MsgPack`;
gerekçesiz `RawBytes` kullanımından kaçının) ile eşleştirilmiş,
bildirilmiş bir `MessageType` (örneğin `core.architecture.types` içinde
`MessageType.TypedMessage(name, schema_hash)`) olarak sınırın
`messages_in` / `messages_out` listesine ekleyin.

---

## AP-014 — UnauthenticatedCrossing {#ap-014}

**Önem derecesi:** hata · **Evre:** arch-check · **Bant:** ontology

**Yüklem.** `boundary.physical_layer == BoundaryPhysicalLayer.NetworkLayer ⇒
BoundaryInvariant.AuthenticatedFirst ∈ boundary.invariants`
(`DiagnosticContext.network_boundaries_without_auth` üzerinden denetlenir).
Her ağ sınırı `BoundaryInvariant.AuthenticatedFirst` bildirmelidir.

**Neden önemlidir.** Önce kimlik doğrulama olmayan ağ trafiği, güven
sınırları boyunca kimliği doğrulanmamış komutların geçmesine yol açar.
Bu denetim, yük işlemeden önce eş kimlik doğrulamasını açık bir mimari
gereksinim hâline getirir.

**Giderme.** Sınırın `invariants` listesine
`BoundaryInvariant.AuthenticatedFirst` ekleyin ve karşılık gelen kimlik
doğrulama mekanizmasını (mTLS, TLS istemci sertifikaları, OAuth2 taşıyıcı
belirteçleri veya SPIFFE kimlikleri) bağlayın.

---

## AP-015 — DeterministicViolation {#ap-015}

**Önem derecesi:** hata · **Evre:** arch-check · **Bant:** ontology

**Yüklem.** `DiagnosticContext.deterministic_violations.is_empty()`.
`@deterministic` ile ek açıklanmış her işlev, belirlenimli olmayan
ilkelleri (sistem saati, rastgele sayı üretimi, dosya sistemi mtime veya
ağ sıralaması) çağırmamalıdır.

**Neden önemlidir.** `@deterministic` işlevler yeniden oynatma
doğrulamasını ve belirlenimli benzetim testlerini (DST) destekler:
çıktıları çalıştırmalar, konaklar ve saat etki alanları boyunca
girdilerinin ve tohum değerlerinin saf bir işlevi olmalıdır.

**Giderme.** Ya `@deterministic` ek açıklamasını kaldırın ya da
belirlenimli olmayan bağımlılığı bir
[bağlam](../../language/context-system) (`using [Clock, Rng]`) veya
parametre olarak açıkça enjekte edip testlerde belirlenimli bir uygulama
sağlayın.

---

## AP-016 — CapabilityDuplication {#ap-016}

**Önem derecesi:** hata · **Evre:** arch-check · **Bant:** ontology

**Yüklem.** `forall c : Linear ∈ Shape.requires.
multiplicity(c, Shape.exposes ∪ uses(cog)) ≤ 1`
(`DiagnosticContext.linear_capability_duplications` üzerinden denetlenir).
Doğrusal bir yetkinlik (`@quantity(1)`) bağlama başına en fazla bir kez
tüketilebilir.

**Neden önemlidir.** Doğrusallık çokluk-1 demektir; doğrusal bir
yetkinliği iki kez kullanmak yeni bir yetkinlik uydurmaya eşdeğerdir ve
ATS-V kaynak muhasebesini destekleyen alt-yapısal mantık disiplinini
ihlal eder.

**Giderme.** Yetkinliği bir kez tüketin, çoğaltma kabul edilebilirse
bağlamayı `@quantity(1)` yerine `@quantity(omega)` düzeyine yükseltin ya
da kaynak bölümlemeyi destekliyorsa açık bir bölme birleştiricisi (split
combinator) kullanın.

---

## AP-017 — OrphanCapability {#ap-017}

**Önem derecesi:** uyarı · **Evre:** arch-check · **Bant:** ontology

**Yüklem.** `forall c : Relevant ∈ Shape.requires.
exercised(c, body(cog))` (`DiagnosticContext.relevant_capability_orphans`
üzerinden denetlenir). `requires` içinde bildirilen ilgili (relevant) bir
yetkinlik, cog gövdesinde en az bir kez kullanılmalıdır.

**Neden önemlidir.** İlgili yetkinlikler en-az-bir-kez sözleşmesi taşır.
Kullanılmayan bir ilgili yetkinlik ya ölü koda ya da cog'un gerçekte
gereksinim duyduğundan fazlasını belirten bayat bir `requires`
bildirimine işaret eder.

**Giderme.** Ya sahipsiz yetkinliği `requires` içinden kaldırın ya da
gövdede eksik olan tüketim noktasını ekleyin.

---

## AP-018 — MissingHandoff {#ap-018}

**Önem derecesi:** hata · **Evre:** post-arch · **Bant:** ontology

**Yüklem.** Her `A ⊗ B` bileşimi için `B.requires ⊆ A.exposes`
(`DiagnosticContext.composition_handoff_gaps` üzerinden denetlenir).
`composes_with` içindeki bir eş cog'un gerektirdiği her yetkinlik, devir
teslimde dışa açılmış olmalıdır.

**Neden önemlidir.** Bir eş, gönderen cog'un dışa açmadığı yetkinlikleri
gerektirdiğinde `A ⊗ B` bileşimi tür denetiminden geçemez; kaydedilmemiş
devir teslimler yetkinlik akışını denetçiden gizler.

**Giderme.** Eksik yetkinliği `exposes` içine ekleyin ya da eşi
`composes_with` listesinden çıkarıp devir teslimi sağlayan bir ara cog
üzerinden yönlendirin.

---

## AP-019 — FoundationDowngrade {#ap-019}

**Önem derecesi:** hata · **Evre:** post-arch · **Bant:** ontology

**Yüklem.** `forall (A → ... → B) ∈ proof_chain.
A.foundation.strength ≥ B.foundation.strength ∨
exists bridge(A, B)` (`DiagnosticContext.foundation_downgrades` üzerinden
denetlenir). Bir kanıt zinciri — doğrudan veya geçişli — açık bir
funktor-köprüsü olmadan adımlar arasında temeli sessizce düşürmemelidir.

**Neden önemlidir.** Temeli kesinlikle daha zayıf olan bir eş ile
bileşim yapmak, yük taşıyıcı kanıtları sessizce alt düzeye indirir.
Geçişli durumda `Cubical → HoTT → ZFC` gibi çok atlamalı bir zincir
yerel olarak makul görünüp uçtan uca temel düşüşüne yol açabilir.

**Uygulama.** Denetim hem doğrudan tek atlamalı kenar yüzeyinde hem de
`verum_kernel::arch_transitive::for_each_transitive_peer` tarafından
desteklenen geçişli katmanda çalışır. Dolaylı ihlaller
`PhaseInputs.foundation_downgrades` içinde `depth ≥ 2` ile yüzeye çıkar;
AP-019 denetleyicisi her iki kaynağı da tüketir. Bkz.
[Denetim protokolü → Geçişli eş çözümleme katmanı](../audit-protocol#10-the-transitive-peer-resolution-layer).

**Giderme.** `@framework(bridge_corpus, ...)` veya
`@arch_corpus(foundation_bridges: [...])` aracılığıyla atıf yapılan bir
funktor-köprüsü ekleyin ya da kanıt zincirini baştan sona uyumlu bir
temele hizalayın.

---

## AP-020 — TimeBoundLeakage {#ap-020}

**Önem derecesi:** hata · **Evre:** arch-check · **Bant:** ontology

**Yüklem.** `forall c : TimeBound ∈ Shape.requires.
exercised_within(c.until, c)` (`DiagnosticContext.time_bound_leaks`
üzerinden denetlenir). Bir `Capability.TimeBound`, bildirilen TTL
süresini aşarak kullanılmamalıdır.

**Neden önemlidir.** Süre sınırlı bir yetkinliği bildirilen son kullanma
süresinden sonra kullanmak, yetkinlik yaşam süresi bakımından serbest
bırakma sonrası kullanıma (use-after-free) eşdeğerdir: veren taraf,
çağrı noktası yürütülmeden önce hakkın sona ereceğini varsaymıştır.

**Giderme.** Ya veren kapsamı daraltıp TTL'yi kullanım penceresini
kapsayacak biçimde ayarlayın ya da geç işlemi yeni bir süre sınırlı
yetkinlik edinen ayrı bir cog'a ayırın.

---

## AP-021 — PersistenceMismatch {#ap-021}

**Önem derecesi:** uyarı · **Evre:** arch-check · **Bant:** ontology

**Yüklem.** `forall c : Persist ∈ Shape.requires.
durable(operations_under(c))` (`DiagnosticContext.persistence_mismatches`
üzerinden denetlenir). Bir `Capability.Persist` bildirimi, kalıcı
semantiğe sahip işlemlere karşılık gelmelidir.

**Neden önemlidir.** Bellek içi bir arabellek yazma işlemi için
`Capability.Persist(PersistenceMedium.Disk(path))` (veya
`capability_persist_disk(path)`) bildirmek kalıcılık güvencesini
abartır: süreç çıkışında durum buharlaşsa bile denetim günlüğü kalıcı
saklama kaydeder.

**Giderme.** Ya işleme kalıcılık bariyerini (fsync, veritabanı
kesinleştirme veya kalıcı günlük ekleme) ekleyin ya da `Persist` yerine
`Write` gibi kalıcı olmayan bir yetkinlik kullanın.

---

## AP-022 — CapabilityLaundering {#ap-022}

**Önem derecesi:** hata · **Evre:** post-arch · **Bant:** ontology

**Yüklem.** `DiagnosticContext.capability_laundering_chain_length < 2`.
Ara cog'lar üzerinden her atlama için açık gerekçe olmaksızın
gerçekleştirilen çok atlamalı ayrıcalık yükseltme zincirleri (örneğin
`Escalate → Persist → Network`) reddedilir.

**Neden önemlidir.** Yetkinlik aklama, çok atlamalı ayrıcalık yükseltmenin
mimari karşılığıdır: zincirin sonunda kullanılan etkin ayrıcalık, tek
bir bildirimin açıkça gerekçelendirdiğinin ötesine geçer.

**Giderme.** Ayrıcalık yükselten her atlamayı gönderen cog'un
`composes_with` / `exposes` listelerinde ve alıcı cog'un `requires`
listesinde açık hâle getirin ya da zinciri incelenebilir tek bir
yükseltme noktasına indirin.

---

## AP-023 — FoundationForgery {#ap-023}

**Önem derecesi:** hata · **Evre:** post-arch · **Bant:** ontology

**Yüklem.** `DiagnosticContext.foundation_forgeries.is_empty()` —
`Shape.foundation`, cog içindeki `@framework(...)` bildirimleri
tarafından atıf yapılan aksiyom külliyatıyla eşleşmelidir.

**Neden önemlidir.** ZFC gerektiren aksiyomlara atıf yaparken
`foundation: Foundation.Hott` bildiren bir cog, yanlış meta-kuramsal
evrenden varsayımlar içe aktararak yerel kanıt külliyatını tutarsız hâle
getirir.

**Giderme.** Ya atıf yapılan külliyatı bildirilen temelle hizalayın,
`Shape.foundation` değerini atıf yapılan külliyata uyacak biçimde
değiştirin ya da açık bir temel köprüsü ekleyin.

---

## AP-024 — TransitiveLifecycleRegression {#ap-024}

**Önem derecesi:** hata · **Evre:** post-arch · **Bant:** ontology

**Yüklem.** `forall path = (A_1 → ... → A_n) ∈ citation_chain.
A_1.lifecycle.rank() ≤ A_n.lifecycle.rank()`. Bir cog, geçişli olarak
kesinlikle daha düşük yaşam döngüsü derecesine sahip bir esere atıf
yapmamalıdır (`lc.rank() < self_rank` koşulunu sağlayan herhangi bir
erişilebilir uç cog bulunduğunda ihlal tetiklenir). Bu kural
[AP-009 LifecycleRegression](./classical.md#ap-009) kalıbını çok atlamalı
zincirlere yükseltir.

**Neden önemlidir.** Doğrudan atıf zararsız görünse bile bir hipoteze
`[H]` veya yoruma `[I]` atıf yapan bir koşulluya `[C]` atıf yapan bir
teorem `[T]`, hâlâ kanıtlanmamış temellere dayanır.

**Uygulama.** Döngü önlemeli ve `MAX_TRANSITIVE_DEPTH = 32` sınırına
sahip, `Session.arch_shape_registry` üzerinde derinlik öncelikli bir
gezgin olan
`verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`
aracılığıyla denetlenir. Derinlik-1 gerilemeleri AP-009 tarafından
yakalanır; çok atlamalı zincirler (`depth ≥ 2`) ara cog yolu korunarak
`PhaseInputs.transitive_lifecycle_regressions` içinde yüzeye çıkar.

**Giderme.** Zincirdeki her halkayı en az atıf yapan eserin derecesine
olgunlaştırın ya da atıf yapan bağımlılığı geri çekin / derecesini
düşürün.

---

## AP-025 — DeclarationDrift {#ap-025}

**Önem derecesi:** uyarı (AT-5 hatalı biçimlendirilmiş `consumes` girdileri için hata) · **Evre:** arch-check · **Bant:** ontology

**Yüklem.** `Shape == infer_shape(body(cog))`
(`DiagnosticContext.declaration_drift` üzerinden denetlenir) ve
`Shape.consumes` içindeki her girdi `unit ∈ {bytes, ops, ms, ns}` olmak
üzere `<resource>/<positive_int> <unit>` biçimiyle eşleşmelidir (`Error`
önem derecesinde `AP-025` yayan `check_consumes_format_v` tarafından
denetlenir).

**Neden önemlidir.** Bildirim kayması, `@arch_module(...)` parmak izinin
gövdenin gerçekte yaptığıyla uyuşmadığı anlamına gelir — ya kullanılan
yetkinlikleri dışarıda bırakır (gizli yüzey) ya da kullanılmayanları
iddia eder (bayat ayak izi). Serbest biçimli `consumes` dizeleri ayrıca
aşağı akış kaynak muhasebesini bozar.

**Giderme.** `@arch_module(...)` özniteliğini çıkarılan şekle uyacak
biçimde güncelleyin (veya gövdeyi bildirime uyacak biçimde ayarlayın) ve
tüm `consumes` girdilerini kanonik biçime yeniden yazın (örneğin
`"randomness/16384 bytes"` veya `"compute/1000000 ops"`).

---

## AP-026 — FoundationContentMismatch {#ap-026}

**Önem derecesi:** hata · **Evre:** arch-check · **Bant:** ontology

**Yüklem.** `forall (construct, f) ∈
DiagnosticContext.foreign_foundation_constructs.
f.directly_subsumed_by(&Shape.foundation)`. Gövdede kullanılan temele
özgü her yapı, cog'un bildirilen temeline veya onun tarafından doğrudan
kapsanan bir temele (özdeşlik, `Mltt → Cic`, `Hott → Cubical`) ait
olmalıdır.

**Neden önemlidir.** AP-023 bildirim-külliyat düzeyinde temel
sahteciliğini denetlerken, AP-026 doğrudan gövde içindeki yabancı temel
yapılarını yakalar (örneğin köprüsü olmayan HoTT bildirimli bir cog
içinde yalnızca CIC'e özgü eleyicilerin kullanılması).

**Giderme.** Ya yapı için bir temel köprüsü ekleyin, `Shape.foundation`
değerini onu kapsayan bir temele değiştirin ya da gövdeyi bildirilen
temele özgü yapıları kullanarak yeniden yazın.

---

## CVE ifade hijyeni bandı (AP-033 .. AP-040) {#cve-articulation-hygiene-band-ap-033--ap-040}

CVE ifade hijyeni bandı, [CVE-mimarisi](../cve/overview.md) içindeki yük
taşıyıcı kavramları işler hâle getirir:
[E ekseninin üç anlamı](../cve/three-axes.md#three-senses),
[yedi simgeli ifade disiplini](../cve/seven-symbols.md),
[bilişsel dayanak açıklaması](../cve/overview.md#substrate-disclosure),
[biçimsel dayanaklandırma sınırı](../cve/overview.md#anchoring-disclosure),
[bildirilen amaç yoluyla denetim sonlandırması](../cve/overview.md#purpose-disclosure),
L6 ifade düzeyi disiplini ve öz-gönderim için
operatör-artı-sabit-nokta kuralı. AP-040,
[mimari revizyon değişmezi **R4**](../cve/architectural-revisions.md)
kuralını zorunlu kılar.

Bu banttaki kalıplar ya **arch-check** (`Shape.lifecycle` ve
`Shape.declarations` alanlarını inceleyen cog başına yüklemler) ya da
**post-arch** (graf ve denetim günlüğü denetimleri) aşamasında tetiklenir.

---

## AP-033 — RetractedCitationUse {#ap-033}

**Önem derecesi:** hata · **Evre:** post-arch · **Bant:** cve-ah

**Yüklem.** `¬ matches(Shape.lifecycle, Lifecycle.Retracted(..)) ⇒
forall (_, lc) ∈ DiagnosticContext.cited_lifecycles.
¬ matches(lc, Lifecycle.Retracted(..))`. Etkin (geri çekilmemiş)
hiçbir cog, `[✗]` `Lifecycle.Retracted` durumundaki bir cog'a atıf
yapamaz.

**Neden önemlidir.**
[AP-009 LifecycleRegression](./classical.md#ap-009) kalıbından
farklıdır: AP-009 genel olarak derece gerilemesinde tetiklenir; AP-033
ise atıf yapan dereceden bağımsız olarak özellikle `[✗]` atfında
tetiklenir. Geri çekme kaydının gerekçe alanı yük taşıyıcıdır — sessiz
atıf, [cve-architecture belirtimi §3.5](../cve/seven-symbols.md#37-retracted--withdrawn)
uyarınca denetim günlüğündeki olumsuz örnek rolünü boşa çıkarır.

**Giderme.** Atfı kaldırın veya geri çekme kaydında bildirilen ikame
esere geçin.

---

## AP-034 — HypothesisWithoutMaturationPlan {#ap-034}

**Önem derecesi:** katı kipte hata, aksi hâlde uyarı · **Evre:** arch-check · **Bant:** cve-ah

**Yüklem.**
`matches(Shape.lifecycle, Lifecycle.Hypothesis(..)) ⇒
DiagnosticContext.has_plan_attribute`.

**Neden önemlidir.**
[cve-architecture belirtimi §3.5](../cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan)
uyarınca bir `[H]` Hipotez, ifade edilmiş bir olgunlaşma yoluna yönelik
yapısal bir taahhüt taşır. `@plan(...)` olmadan cog işlemsel olarak
`[I]` Yorum düzeyine — yani kabul edilmemiş bir CVE ihlalcisine — düşer.

**Giderme.** Cog'a `@plan(target: "...", milestones: [...])` ekleyin
veya açıkça `Lifecycle.Interpretation("...")` düzeyine indirin.

---

## AP-035 — InterpretationInMatureCorpus {#ap-035}

**Önem derecesi:** hata · **Evre:** arch-check · **Bant:** cve-ah

**Yüklem.**
`matches(Shape.lifecycle, Lifecycle.Interpretation(..)) ⇒
¬ Shape.strict ∧ ¬ DiagnosticContext.in_mature_corpus`.

**Neden önemlidir.**
[cve-architecture belirtimi §3.4 + §6.7 L6](../cve/seven-layers.md#9-l6--the-frame-itself)
uyarınca olgun veya katı külliyatlar sıfır `[I]` girdisi içermelidir.
`[I]` durumu, üç CVE ekseninin tamamının biçimselleştirme planı
olmaksızın eksik olduğunu işaretler. Her `[I]` girdisini kanıtlayarak
(`[T]`/`[C]`), `@plan(...)` ile `[H]` düzeyine indirerek veya cog'u
kaldırarak kapatın.

**Giderme.** `[I]` girdilerini katı veya olgun külliyatlar içinde
bırakmak yerine yukarıdaki üç dönüşümden birini uygulayın.

---

## AP-036 — ObserverImpersonation {#ap-036}

**Önem derecesi:** hata · **Evre:** post-arch · **Bant:** cve-ah

**Yüklem.** `DiagnosticContext.observer_role_register_mismatches.is_empty()`.
Denetim günlüğündeki gözlemci etiketli her yayımın ileri sürdüğü ifade
düzeyi, bildirilen gözlemci rolüyle eşleşmelidir.

**Neden önemlidir.**
[cve-architecture belirtimi §6.7 L6 + §16](../cve/articulation-hygiene.md)
uyarınca gözlemci rolleri arasındaki bir ifade düzeyi çarpışması
(örneğin `Auditor` veya `Architect` ifade düzeyindeki bir mimari şekil
iddiasına eklenmiş bir `EndUser` savı) denetim günlüğüne sessiz bir
kusur sokar. [AP-029 MissedAdjoint](./mtac.md#ap-029) kalıbından
farklıdır: AP-029 eşleşmemiş yeniden düzenlemelerde tetiklenir; AP-036 ise
günlük metnindeki gözlemci/ifade düzeyi uyumsuzluklarında tetiklenir.

**Giderme.** Ya gözlemci rolünü sav içeriğiyle eşleşecek biçimde
daraltın ya da savı kapsadığı katmanı belirtecek şekilde nitelendirin.
Bu bir ifade inceleme ölçütüdür; `verum audit --bundle` bu özellik için
evrensel bir L6 kanıtı kurmaz.

---

## AP-037 — BoundlessAudit {#ap-037}

**Önem derecesi:** hata · **Evre:** arch-check · **Bant:** cve-ah

**Yüklem.**
`Shape.strict ⇒ Shape.declarations.is_some() ∧ Shape.declarations.purpose.is_some()`.

**Neden önemlidir.**
[cve-architecture belirtimi §14.6](../audit-protocol.md#purpose-termination)
uyarınca bir denetim, bildirilen bir `Purpose` (Amaç) temelinde
sonlanır. Bir amaç olmaksızın protokolün durma ölçütü yoktur ve ucu açık
cilalamaya yozlaşır.

**Giderme.** `@arch_module(declarations: ...)` içine bir `Purpose`
ekleyin:

```verum
@arch_module(
    strict: true,
    cve_closure_C: "my_app.service.new",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum test",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "order_validation",
            k_min: CveThresholdK.FullWitness,        // veya TypedSchema, ReferenceImplBounded
            v_min: CveThresholdV.TypecheckPlusTests, // veya FullFormalProof, NamedCertification
            e_min: CveThresholdE.StructurallyReady,  // veya DeployedInOneEnv, FunctorialOnly
        }),
        ..shape_declarations_empty()
    },
)
module my_app.service;
```

---

## AP-038 — ImplicitSubstrate {#ap-038}

**Önem derecesi:** hata · **Evre:** arch-check · **Bant:** cve-ah

**Yüklem.**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ Shape.strict) ⇒
Shape.declarations.substrate.is_some()`.

**Neden önemlidir.**
[cve-architecture belirtimi §1.5](../cve/overview.md#substrate-disclosure)
uyarınca bilişsel dayanağın bildirilmesi işlemsel hijyenin bir
parçasıdır — CVE, kendisini yansız evrensel bir aygıt gibi sunmak
yerine çözümleme kipini açıkça bildirir.

**Giderme.** `@arch_module(declarations: ...)` içine `substrate` ekleyin:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "my_app.proof.witness",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        // ... veya HolisticRelational, ActionCentric, TraditionTransmitting
        ..shape_declarations_empty()
    },
)
module my_app.proof;
```

---

## AP-039 — AnchoringOverextension {#ap-039}

**Önem derecesi:** katı kipte hata, aksi hâlde uyarı · **Evre:** arch-check · **Bant:** cve-ah

**Yüklem.**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ ¬ in_chl_domain(Shape.foundation))
⇒ Shape.declarations.anchoring.is_some()`.

CHL tanım kümesi `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}` kümesidir;
`CustomFoundation(name, corpus)` CHL tanım kümesinin **dışındadır**.

**Neden önemlidir.**
[cve-architecture belirtimi §4.5](../cve/overview.md#anchoring-disclosure)
uyarınca CVE yasasını Curry-Howard-Lawvere dayanaklandırmasının ötesine
(otomatlar kuramı, denetim kuramı, dağıtık protokoller, işlevsel
sistemler, kurumsal tasarım) genişletmek, eserin sağlamadığı CHL
semantiğini sessizce devralmaması için açık bildirim gerektirir.

**Giderme.** Bir `Lifecycle.Theorem(...)` cog'u CHL dışı özel bir temel
altında çalıştığında `ShapeDeclarations` içinde `anchoring` sağlayın.
`verum_kernel::arch_parse::parse_foundation` şu anda
`@arch_module(foundation: ...)` içinde yalnızca altı kanonik CHL yalın
varyantını (`ZfcTwoInacc`, `Hott`, `Cubical`, `Cic`, `Mltt`, `Eff`)
kabul edip `CustomFoundation(...)` varyantını
`ArchParseError.UnknownVariant` ile reddettiğinden, özel bir temel
programatik olarak `ModuleShape` üzerinde kurulur (veya öznitelik
bildirimi yanında `@framework(<corpus>, "<citation>")` ile atıf yapılır):

```verum
mount core.architecture.types.{
    FormalAnchoring, Foundation, Lifecycle, ModuleShape,
    ShapeDeclarations, shape_declarations_empty,
    shape_default_for_unannotated,
};

public fn automaton_shape() -> ModuleShape {
    ModuleShape {
        lifecycle:  Lifecycle.Theorem("v1.0"),
        foundation: Foundation.CustomFoundation("automata", "dfa_corpus"),
        declarations: Maybe.Some(ShapeDeclarations {
            anchoring: Maybe.Some(FormalAnchoring.AutomataTheory),
            // ... veya ControlTheory, DistributedProtocols, FunctionalSystems,
            //     InstitutionalDesign, CustomAnchoring("...")
            ..shape_declarations_empty()
        }),
        ..shape_default_for_unannotated()
    }
}
```

Harici külliyatı CHL dışında bulunan bir modülde `@arch_module(...)`
kullanırken, doğrudan öznitelik üzerine `@framework(dfa_corpus, "...")`
ekleyin ve `declarations: ShapeDeclarations { anchoring: Maybe.Some(FormalAnchoring.AutomataTheory), ..shape_declarations_empty() }`
bildirin.

---

## AP-040 — SelfReferenceWithoutOperator {#ap-040}

**Önem derecesi:** katı kipte hata, aksi hâlde uyarı · **Evre:** arch-check · **Bant:** cve-ah

**Yüklem.**
`(self_path ∈ shape.composes_with
   ∨ ∃ c ∈ shape.exposes ∪ shape.requires.
       capability_target_text(c) ⊇ self_path)
⟹ shape.declarations.self_reference.is_some()`,
burada `self_path` cog'un tam nitelikli modül yoludur
(`DiagnosticContext.self_module_path`; boş olduğunda algılama atlanır).

**Neden önemlidir.**
[cve-architecture belirtimi §16](../cve/articulation-hygiene.md#self-reference-spec)
ifade hijyeni uyarınca her öz-X iddiası, atıf yapılan bir sabit-nokta
sınıfı teoremiyle `(operator T_X, fixed point Fix(T_X))` olarak yeniden
ifade edilmelidir. Yalın bir öz-X savı (`composes_with` içinde kendisine
atıf yapan veya bir yetkinlikte kendi yolunu hedefleyen bir cog), tanık
olmadan sağlam olmayan döngüsel bir kuruluştan ayırt edilemez. AP-040,
[mimari revizyon değişmezi **R4**](../cve/architectural-revisions.md#7-open-invariants)
kuralını zorunlu kılar.

**Algılama kapsamı.** Denetim üç metinsel yüzeyi inceler:

1. `shape.composes_with` — doğrudan öz-atıf.
2. `shape.exposes` ve `shape.requires` — hedef metni `self_path` içeren
   `Read`/`Write` kaynak etiketleri ve `CustomCapability` etiketleri:
   - `synarc.governance.constitution` tarafından bildirilen
     `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`.
   - Yolu `<self>` ile eşleşen cog tarafından bildirilen
     `Capability.CustomCapability("synarc:holon/<self>")`.
3. Denetim semantik değil **dize düzeyindedir**; çoklu cog döngüleri
   [AP-003 `DependencyCycle`](./classical.md#ap-003) tarafından yakalanır.

**Giderme.** `core.architecture.types` içindeki
(`verum_kernel::arch_parse::parse_fixpoint_class` tarafından
ayrıştırılan) `FixpointClass` akıllı kurucularından birini kullanarak
`@arch_module(...)` içine `declarations.self_reference: Maybe.Some(...)`
ekleyin:

```verum
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "path.to.operator_cog",     // T_X
            fixed_point:    "path.to.fixed_point_cog",  // Fix(T_X)
            fixpoint_class: fixpoint_class_banach(),
            // veya fixpoint_class_tarski() / fixpoint_class_adamek()
            // veya fixpoint_class_custom_fixpoint("citation")
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

`FixpointClass`, akıllı kurucuları `Fix(T_X)` varlığını (ve uygun
olduğunda tekilliğini) gideren teoremi seçen `{ category: FixpointCategory,
endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }`
kaydıdır:

| Akıllı kurucu | `FixpointTheorem` | Kategori ve endomorfizma sınıfı |
|---|---|---|
| `fixpoint_class_banach()` | `Banach` | `CompleteMetricSpace` · `Contracting` |
| `fixpoint_class_tarski()` | `Tarski` | `CompleteLattice` · `Monotone` |
| `fixpoint_class_adamek()` | `Adamek` | `CocompleteCategory` · `ContinuousFunctor` |
| `fixpoint_class_custom_fixpoint(citation)` | `Custom(citation)` | Kullanıcı atıflı teorem (`@framework(...)` gerektirir) |

Operatör cog'unun yaşam döngüsü ≥ `Conditional` olmalı ve atıf yapılan
sabit-nokta sınıfı yükümlülüğünü gidermelidir.

**İşlenmiş örnek.** Tanıksız bir anayasa değişikliği cog'una karşı
tanıklı bir cog:

```verum
// Katı kipte AP-040 tetikler:
@arch_module(
    composes_with: ["synarc.governance.constitution"],  // ÖZ-GÖNDERİM
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    // declarations eksik bırakılmış
)
module synarc.governance.constitution;
```

```verum
// Kabul edilir (değişiklik operatörünün sabit noktası olarak anayasa):
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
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

İkinci biçim, yalın öz-X ifadesini Banach sabit nokta teoremi altında
`synarc.governance.amendment_operator` operatörünün tekil sabit noktası
olarak yeniden ifade eder. Değişiklik-operatörü cog'u büzülme katsayısı
sınırını giderir; tanık mevcut olduğu için AP-040 cog'u kabul eder.

---

## Ayrıca bkz. {#see-also}

- [Anti-kalıp kataloğu genel bakışı](./overview.md) — 46 girdilik tam
  tabloyu ve kanıt dürüstlüğü bandını (AP-041..AP-046) içeren dizin
  sayfası.
- [Yetkinlik / bileşim çekirdeği (AP-001..AP-010)](./classical.md)
- [Kipli-zamansal anti-kalıplar (AP-027..AP-032)](./mtac.md)
- [Yansıma kulesi](../../verification/reflection-tower) — AP-011
  (`LAbs`) için MSFS Teoremi 5.1 dayanağı.
- [Üç katmanlı başvuru modeli](../../language/memory-model) — AP-016
  `CapabilityDuplication` ile ilgili alt-yapısal disiplin.
- [CVE genel bakışı](../cve/overview.md) — CVE-AH bandı
  (AP-033..AP-040) tarafından işler hâle getirilen ilkeller.
- [Denetim protokolü — Amaç yoluyla sonlandırma](../audit-protocol.md#purpose-termination)
  — AP-037 için sonlandırma disiplini.
- [İfade hijyeni — öz-gönderim](../cve/articulation-hygiene.md#self-reference-spec)
  — AP-040 arkasındaki operatör+sabit-nokta disiplini.
- [Mimari revizyonlar günlüğü — R4 kapanışı](../cve/architectural-revisions.md)
  — AP-040 tarafından zorunlu kılınan değişmez.
