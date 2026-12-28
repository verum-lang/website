---
sidebar_position: 10
title: "Corpus — cog'lar arası ilkeler"
description: "ATS-V'nin corpus tarafı: CorpusInvariant varyantları, @arch_corpus bildirimleri, geçişli eş gezgini (AP-019 / AP-024) ve temeller arası köprüler. Cog başına Shape düzeyinin bir üst katmanında yer alan mimari ilke."
slug: "/tr/docs/architecture-types/primitives/corpus"
locale: "tr"
canonicalId: "architecture-types/primitives/corpus"
canonicalSha256: "9cfd290d8d8a4f87"
---

# Corpus — cog'lar arası ilkeler {#corpus-cross-cog-primitives}

Cog başına tanımlanan sekiz ilke ([Capability](./capability.md),
[Boundary](./boundary.md), [Composition](./composition.md),
[Lifecycle](./lifecycle.md), [Foundation](./foundation.md),
[Tier](./tier.md), [Stratum](./stratum.md), [Shape](./shape.md))
*tek bir cog'un* mimari amacını betimler. Bazı mimari kusurlar cog
düzeyinde değildir: yalnızca iki veya daha fazla cog bileştiğinde ortaya
çıkarlar. **Corpus ilkeleri**, bu cog'lar arası denetimlerin
mekanizmasıdır.

Bu sayfa ilke kataloğunu tamamlar. Cog başına ilkeler "*bu* cog nasıl
görünüyor?" sorusunu yanıtlarken, corpus ilkeleri "*cog'ların tüm çizgesi
birlikte* nasıl görünüyor?" sorusunu yanıtlar.

## 1. Neden ayrı bir ilke {#1-why-a-separate-primitive}

Cog başına `@arch_module(...)` denetimleri cog'un kendi derlemesi
sırasında tetiklenir — yetenek disiplini, yaşam döngüsü bütünlüğü ve
46 örüntülük (`AP-001`..`AP-046`) mimari kusur kataloğu. Ancak bir cog
tek başına şunları bilemez:

- `composes_with` zincirinin çok adımlı bir döngü oluşturup oluşturmadığını.
- İddia ettiği temelin, geçişli olarak ulaştığı her cog ile *tutarlı*
  olup olmadığını.
- Gereksinim duyduğu (`requires`) yeteneklerin corpus içindeki başka bir
  cog tarafından *sunulup sunulmadığını* (`exposes`) veya dışsal olarak
  kaydedilip kaydedilmediğini.
- İki veya daha fazla adım ötedeki bir cog'un, yaşam döngüsünü bu cog'un
  iddia ettiği derecenin altına düşürüp düşürmediğini.

Bunların her biri tüm bileşim çizgesinin ortaya çıkan (emergent) bir
özelliğidir. ATS-V bunları, tüm corpus CLI gezgini `verum audit --arch-corpus`
ile birlikte `@arch_corpus(...)` öznitelik şeması ve
`verum_kernel::arch_corpus::verify_corpus` (çekirdek testleri ve
`arch_probe` aracılığıyla `verum audit --arch-discharges` tarafından
çalıştırılır) ile modeller. (Bugün `parse_arch_corpus` henüz derleyici/CLI
çağırıcılarına sahip değildir ve `verum audit --arch-corpus`, doğrudan
`verify_corpus` çağırmak yerine ek açıklamalı modüller üzerinde cog başına
anti-örüntü motorunu çalıştırır.) Verum tarafı yüzeyi
[`core.architecture.corpus`](https://github.com/verum-lang/verum/blob/main/core/architecture/corpus.vr)
içinde; çekirdek tarafı gerçeklenimi ise
[`crates/verum_kernel/src/arch_corpus.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_corpus.rs)
içinde yer alır.

## 2. Dört kanonik corpus değişmezi {#2-the-four-canonical-corpus-invariants}

```verum
public type CorpusInvariant is
    | NoCircularDependencies
    | FoundationConsistency
    | NoLAbsClaim
    | CapabilityClosure;
```

Liste boyutu tam olarak **4** olarak sabitlenmiştir (Verum tarafında
`corpus_invariant_roster_size_invariant()` ve çekirdekte
`architectural_pin_4_invariants_in_canonical_list` tarafından zorunlu
kılınır; bkz. [cross-side-pin](../cross-side-pin.md)).

### 2.1 `NoCircularDependencies` {#2-1-nocirculardependencies}

`composes_with` kenarlarının geçişli kapanışı bir DAG'dır. Döngü
algılama tam çizgeyi gerektirdiğinden bu cog başına değil corpus başına
bir özelliktir: `A` cog'unun `B` ile bileştiğine dair yerel bildirimi,
`B`'nin (veya `B`'nin geçişli kapanışının) `A`'ya ulaşıp ulaşmadığına
dair bilgi taşımaz.

Çekirdek, her cog'dan başlayarak `composes_with` çizgesi üzerinde
derinlik öncelikli döngü algılama (`check_no_circular_dependencies`)
çalıştırır ve `affected_cogs` içinde bir döngüye katılan her cog'u
listeleyen bir `CorpusViolation` raporlar (hem doğrudan öz-döngüleri hem
de çok adımlı halkaları kapsar).

**Not**: cog başına kusur [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003),
sağlanan `composes_graph` karşısında tek bir cog için döngü katılımını
denetler; `NoCircularDependencies` ise corpus genelindeki tüm döngüsel
cog'ları tek bir corpus düzeyinde raporda toplar.

### 2.2 `FoundationConsistency` {#2-2-foundationconsistency}

Corpus içindeki her `(A, B)` cog çifti uyumlu temellerde yer almalıdır:

- `A.foundation == B.foundation` ise çift aşikar biçimde tutarlıdır.
- `A.foundation`, kanonik `Mltt → Cic` ve `Hott → Cubical` kapsamaları
  altında doğrudan `B.foundation` tarafından kapsanıyorsa (veya tersi),
  çift bir köprü olmaksızın tutarlıdır.
- Aksi halde `check_foundation_consistency` bir `CorpusViolation` raporlar
  (`foundation_bridges` veya `@framework(...)` işaretçilerine danışmadan
  corpus şekilleri boyunca eşitliği ve doğrudan kapsamayı denetler; açık
  köprüler, insan ve çerçeve-aksiyom denetimleri için sınırı belgeler).

Bir köprü olmaksızın, `A`'nın temelinde geçerli olan iyileştirmeler `B`'nin
temelinde uyumsuz değerlendirilebilir. Doğrudan eş uyuşmazlıkları
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005)
tetikler; çok adımlı zincirler ise geçişli eş gezgini (§5) aracılığıyla
[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)
tetikler.

### 2.3 `NoLAbsClaim` {#2-3-nolabsclaim}

Corpus içindeki hiçbir cog `stratum: MsfsStratum.LAbs` bildiremez.
`LAbs`, AFN-T α (MSFS Teoremi 5.1) tarafından dışlanan boş mutlak
sınırdır — üretken bir cog tarafından asla iddia edilemez. Cog başına
kusur [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
yerel bildirimi yakalar; `NoLAbsClaim` ise kayıt defterindeki her cog
üzerinde çalışan corpus kapısı güvenlik ağı yansımasıdır.

### 2.4 `CapabilityClosure` {#2-4-capabilityclosure}

Corpus içindeki her `A` cog'u için, `A.requires` öğesinin her girdisi
şunlardan en az birini sağlamalıdır:

- Corpus içindeki bir `B` cog'u eşleşen yeteneği sunar (`B.exposes` bunu
  içerir).
- Yetenek, etiketi temel kanonik yetenek ontolojisinde
  [`core.architecture.capability_ontology`](https://github.com/verum-lang/verum/blob/main/core/architecture/capability_ontology.vr)
  (`ATS_V_CANONICAL_CAPABILITIES`, 7 temel girdi: `logger`, `metrics`,
  `tracing`, `config_read`, `config_admin`, `supervisor_spawn`,
  `kernel_intrinsic`; bunlardan `config_admin` ve `kernel_intrinsic`,
  `transfers_privilege: true` ayarlar) içinde yer alan özel bir
  yetenektir.

Kapanış olmadan corpus'ta *karşılanmamış gereksinimler* vardır — bir cog,
ne herhangi bir eş cog'un sunduğu ne de temel ontolojinin dışsal olarak
kaydettiği bir yeteneği istemektedir.

## 3. Yapılandırılmış tanılama türleri {#3-the-structured-diagnostic-types}

```verum
public type CorpusViolation is {
    kind:           CorpusInvariant,
    summary:        Text,
    human_message:  Text,
    affected_cogs:  List<Text>,
};

public type CorpusReport is {
    total_cogs: Int,
    violations: List<CorpusViolation>,
};
```

Rust çekirdek tarafında (`verum_kernel::arch_corpus::CorpusViolation`),
ilk alan `invariant: CorpusInvariant` olarak adlandırılır. `CorpusReport`
birleştirilmiş sonuçtur. Boş bir `violations` listesi, corpus'un dört
değişmezin tümünden geçtiği anlamına gelir:

```verum
public fn corpus_report_is_load_bearing(r: CorpusReport) -> Bool {
    r.violations.len() == 0
}
```

`core.architecture.corpus` içindeki eşlik eden saf-veri yardımcıları
arasında `corpus_invariant_tag`, `corpus_invariant_name`,
`corpus_invariant_full_list`, `corpus_invariant_roster_size_invariant`
ve `corpus_report_empty` yer alır. CLI'da `verum audit --arch-corpus`,
tüm corpus cog'lar arası çözümlemesini çalıştırır ve ihlaller
bulunduğunda sıfır olmayan çıkış koduyla sonlanır.

## 4. Açıklama — `@arch_corpus(...)` {#4-the-annotation-archcorpus}

`@arch_module(...)` tek bir cog'a ek açıklama eklerken, `@arch_corpus(...)`
çoklu cog'lu bir ikili dosyanın veya kütüphanenin kök düzeyindeki öznitelik
şemasıdır. Çekirdek ayrıştırıcısı
(`verum_kernel::arch_parse::parse_arch_corpus` — şu anda çekirdek birim
testleri tarafından çalıştırılmaktadır ve henüz derleyici veya CLI
sürücüsüne bağlanmamıştır) iki isteğe bağlı adlandırılmış alanı
`verum_kernel::arch::ArchCorpusAttr` içine ayrıştırır:

- **`invariants`** — hangi değişmezlerin denetleneceğini seçen
  `List<CorpusInvariant>` (atlamak veya `[]` geçmek dört temel değişmezin
  tümünü varsayılan olarak seçer).
- **`foundation_bridges`** — adlandırılmış eş için temeller arası
  bileşime izin veren iki öğeli `(peer_cog, framework_corpus_label)`
  demetleri listesi.

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.external_oidc", "zfc_to_cic_bridge"),
    ],
)
module my_app.root;
```

`@arch_corpus(...)` özniteliğine tanınmayan alan adları geçirmek
`ArchParseError.UnknownField` üretir. `invariants` atlandığında,
varsayılan olarak tam kanonik 4 değişmezlik liste uygulanır.

## 5. Geçişli eş gezgini (AP-019 / AP-024) {#5-transitive-peer-walker-ap-019-ap-024}

46 örüntülük katalogdaki iki anti-örüntü **çok adımlı** corpus
çözümlemesi yapar — tek adımlı `AP-005` ve `AP-009` denetimlerini
tamamlayarak, uzunluğu `≥ 2` olan bir `composes_with` zinciri yüklemi
ihlal eden bir cog'a ulaştığında tetiklenirler:

| Anti-örüntü | Yüklem (derinlik ≥ 2) | Çözümleyici |
|---|---|---|
| AP-019 `FoundationDowngrade` | `start.foundation ≠ peer.foundation` ve hiçbiri diğerini doğrudan kapsamaz | `resolve_transitive_foundation_downgrades` |
| AP-024 `TransitiveLifecycleRegression` | zincir boyunca `peer.lifecycle.rank() < start.lifecycle.rank()` | `resolve_transitive_lifecycle_regressions` |

Ortak çizge-kuramsal ilkel, `for_each_transitive_peer` işlevini sunan
derinlik öncelikli bir gezgin olarak
[`crates/verum_kernel/src/arch_transitive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_transitive.rs)
içinde yer alır:

| Parametre | Rol |
|-----------|-----|
| `start`    | Başlangıç cog adı (`&str`). |
| `registry` | Ada göre anahtarlanmış cog şekil kayıt defteri (`&BTreeMap<String, Shape>`). |
| `visit`    | Erişilebilir her eş için bir kez çağrılan ve `ControlFlow<()>` döndüren geri çağırım. |

Gezgin, derinlik `≥ 1` düzeyindeki her erişilebilir cog için
`PeerVisit { path, shape }` yayar (`start`'ın kendisi yayımlanmaz);
`path`, `start`'tan ziyaret edilen cog dahil olmak üzere zinciri kaydeder.
AP başına çözümleyiciler `visit.depth() >= 2` koşuluna göre filtreler
(derinlik 1 zaten `AP-005` ve `AP-009` tarafından kapsandığından
`path.len() >= 3` ile eşdeğerdir).

### 5.1 Neden ortak bir gezgin {#5-1-why-a-shared-walker}

DFS gezinmesini, döngü tekilleştirmeyi ve derinlik sınırlandırmasını tek
bir çekirdek modülünde toplamak, çok adımlı denetimler arasındaki kaymayı
önler:

- **Tutarlı döngü anlambilimi** — her geçişli denetleyici aynı
  ziyaret-edilmiş küme tekilleştirmesini paylaşır.
- **Ortak derinlik sınırı** — tek bir `MAX_TRANSITIVE_DEPTH` sabiti tüm
  geçişli gezintileri sınırlar.
- **Tek yeniden kullanım noktası** — ek çok adımlı denetimler (çok
  adımlı `AP-022 CapabilityLaundering` çözümlemesi gibi) DFS mantığını
  kopyalamak yerine `for_each_transitive_peer` üzerine kurulur.

### 5.2 Döngü önleme {#5-2-cycle-prevention}

`composes_with` çizgeleri döngüsüz olmalıdır (`AP-003` ve
`NoCircularDependencies` döngüsüzlüğü zorunlu kılar). Gezgin yine de
`AP-003` henüz tetiklenmediğinde veya kayıt defteri kısmen doldurulduğunda
döngülere karşı savunma yapar: ziyaret edilen her cog adı bir
`BTreeSet<String>` içinde kaydedilir ve görülmüş herhangi bir cog'u
yeniden ziyaret etmek kısa devre yapar.

### 5.3 Derinlik sınırı {#5-3-depth-bound}

`MAX_TRANSITIVE_DEPTH = 32`, hasmane veya yozlaşmış çizgelerde özyineleme
derinliğini sınırlar. `path.len() >= MAX_TRANSITIVE_DEPTH` olduğunda
gezgin o dal boyunca daha derine inmeyi durdurur ve daha derin
ziyaretler yaymadan kalan gezintiye devam eder.

## 6. Temeller arası köprüler — `@framework(...)` {#6-cross-foundation-bridges-framework}

Bir corpus kanonik kapsama ilişkisi içinde yer almayan temelleri
karıştırdığında (örneğin `Foundation.ZfcTwoInacc` ve `Foundation.Cic`),
köprü alıntısı `@framework(bridge_corpus, "...")` ile köprüleme bildirimi
üzerine kaydedilirken, katmanlar arası geçişler özel
`@bridge_tier(from: ..., to: ...)` özniteliğini kullanır:

```verum
@framework(bridge_corpus, "ZfcTwoInacc → Cic via Curry-Howard interpretation")
public axiom bridge_zfc_to_cic() -> Bool;

@framework(ats_v, "ATS-V kernel discharge citation for corpus verification")
@kernel_discharge("kernel_arch_corpus_verify")
public axiom kernel_arch_corpus_verify() -> Bool;

@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn inspect_in_interpreter() -> ();
```

| Öznitelik / çeşit | Boşaltır / işaretler | Notlar |
|---|---|---|
| `@framework(bridge_corpus, "...")` | Temel köprü alıntısı | `verum audit --framework-axioms` tarafından listelenir; alıntılanan yorumlama funktorunu çekirdekte yeniden kanıtlamadan adlandırır (`AP-005` / `FoundationConsistency` hatalarını bastırmaz) |
| `@arch_corpus(foundation_bridges: [...])` | Corpus düzeyinde `(peer_cog, corpus_label)` köprü listesi | `verum_kernel::arch_parse::parse_arch_corpus` tarafından ayrıştırılır (çekirdek birim testleriyle sınanmıştır; henüz derleyici/CLI denetimlerine bağlanmamıştır) |
| `@bridge_tier(from: Tier.X, to: Tier.Y)` | Katmanlar arası çağrı ek açıklaması | `verum_kernel::arch_parse::parse_bridge_tier` tarafından ayrıştırılır (henüz `check_tier_mixing` tarafından başvurulmamaktadır) |
| `@framework(ats_v, "...")` | ATS-V çekirdek boşaltma alıntısı | Çekirdek tarafı boşaltma sözleşmesini belgeler |

`@framework(...)` işaretçileri güvenilir sınırı şeffaf biçimde kaydeder;
böylece denetçiler (veya
[`verification/external/`](https://github.com/verum-lang/verum/blob/main/verification/external/)
altındaki harici kanıt yapıtları) `verum audit --framework-axioms` ve
`verum audit --foundation-profiles` aracılığıyla her temeller arası
taahhüdü gözden geçirebilir.

## 7. Corpus'u kapatan cog başına disiplin {#7-per-cog-discipline-that-closes-the-corpus}

Cog başına tanımlanan birkaç ATS-V ek açıklaması, her ne kadar cog
başına olguları bildirseler de corpus denetimleri için yük taşıyıcıdır:

| Cog başına bildirim | Onu tüketen corpus kapanışı |
|---|---|
| `composes_with: [...]` | `NoCircularDependencies` çizge kenarı + geçişli eş gezgini |
| `foundation: F` | `FoundationConsistency` çift başına denetim + `AP-019` |
| `stratum: S` | `NoLAbsClaim` filtresi (`LAbs` reddeder) |
| `requires: [...]` / `exposes: [...]` | `CapabilityClosure` üretici/tüketici eşleştirmesi |
| `lifecycle: L` | `AP-024` geçişli yaşam döngüsü gerilemesi zincir çözümlemesi |

ATS-V'nin kaldıracı budur: cog başına her iddia doğrudan corpus
düzeyindeki değişmezlere beslenir. Tekil cog'lar yalnızca yerel
`ModuleShape` değerlerini bildirir; corpus denetleyicisi kayıt
defterinden cog'lar arası özellikleri türetir.

## 8. @arch_module ile bileşim {#8-composition-with-archmodule}

Çoklu cog'lu bir corpus'taki her cog, cog başına amacını
`@arch_module(...)` aracılığıyla bildirir; corpus kökü ise cog'lar arası
disiplini `@arch_corpus(...)` aracılığıyla bildirir. İkisi *biriktirme
(aggregation) yoluyla* bileşir:

```verum
// cog başına (corpus'taki her cog'da bir tane bulunur)
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.Database("postgres"))],
    requires:   [],
)
module my_app.persistence.users;

// corpus kökü (ikili dosya/kütüphane başına bir tane)
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
)
module my_app.root;
```

Derleme sırasında ATS-V aşaması modül başına
`verum_kernel::arch_phase::run_arch_phase_one_with(...)` çalıştırır ve
kararlı `ATS-V-AP-NNN` kodları taşıyan `AntiPatternViolation` tanılamaları
üretir. Çekirdek-corpus düzeyinde `verum_kernel::arch_corpus::verify_corpus(...)`
(`verum audit --arch-discharges` altında `arch_probe` ve çekirdek birim
testleri tarafından çalıştırılır), bir şekil kayıt defteri üzerinde dört
`CorpusInvariant` denetiminin tamamını değerlendirir ve değişmez etiketini
(`"no_circular_dependencies"`, `"foundation_consistency"`,
`"no_l_abs_claim"` veya `"capability_closure"`) taşıyan yapılandırılmış
`CorpusViolation` kayıtları yayar.

## 9. Denetim paketi entegrasyonu {#9-audit-bundle-integration}

Hem cog başına hem de cog'lar arası denetimler `verum audit` üzerinden
sunulur:

- **`verum audit --arch-corpus`** ek açıklamalı her `.vr` dosyasını
  dolaşır, çözümlenen `mount` kenarlarını `composes_graph` içinde toplar,
  bağlanan eşler, eş katmanları/temelleri/yaşam döngüleri ve geçişli eş
  çözümlemesiyle anti-örüntü denetleyicisini çalıştırır (`verify_corpus`
  çağırmaz veya bağlanmamış gövde-gezinme alanlarını doldurmaz) ve
  `target/audit-reports/arch-corpus.json` dosyasına yazar.
- **`verum audit --arch-discharges`**, 20 ATS-V çekirdek boşaltma içsel
  işlevini (`arch_probe` aracılığıyla `verify_corpus` çalıştıran
  `kernel_arch_corpus_verify` dahil) dağıtır ve
  `target/audit-reports/arch-discharges.json` dosyasına yazar.
- **`verum audit --bundle`**, denetim kapısı paketini çalıştırır ve
  çalışmaya bağlı tanılamaları `target/audit-reports/bundle.json`
  dosyasına kaydeder.

Temiz bir `CorpusReport` (`corpus_report_is_load_bearing(r) == true`) ve
`verum audit --arch-corpus` içindeki sıfır ihlal, denetlenen cog'lar
arası mimari özellikleri tesis eder.

## 10. Öz-uygulama — corpus kendini tipler {#10-self-application-the-corpus-types-itself}

`core.architecture.corpus` cog'u *kendisi*
`@arch_module(foundation: Foundation.ZfcTwoInacc, stratum:
MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)` bildirimini yapar.
Corpus denetleyicisini içeren corpus, corpus denetleyicisi tarafından
denetlenir. Bu, [öz-uygulama](../self-application.md) disiplinidir:
ATS-V, kendi gerçeklenimini kullanıcı koduna sunduğu aynı mekanizmayla
tipler. Dört kanonik değişmez herhangi bir kullanıcı cog'una olduğu
kadar `core.architecture.corpus` için de geçerlidir:

- **`NoCircularDependencies`** — `core.architecture.corpus`, kendisini
  geçişli olarak yeniden içe aktaran hiçbir şeyle bileşmez.
- **`FoundationConsistency`** — `core.architecture.corpus` öğesinin her
  geçişli eşi `ZfcTwoInacc` kullanır.
- **`NoLAbsClaim`** — `core.architecture.corpus`, `LAbs` değil `LFnd`
  bildirir.
- **`CapabilityClosure`** — `core.architecture.corpus`, üretilmemiş
  hiçbir yetenek gerektirmez.

## 11. Çapraz başvuru {#11-cross-reference}

- [Anti-örüntü kataloğu genel bakışı](../anti-patterns/overview.md)
- [Capability ilkesi — AT-1 ontolojisi](./capability.md)
- [Çapraz taraf sabitleme testleri](../cross-side-pin.md)
- [İşletimselleştirme yüzeyi](../operationalisation.md)
- [Öz-uygulama](../self-application.md)
- [Hasmane tehdit modellemesi](../red-team.md)
