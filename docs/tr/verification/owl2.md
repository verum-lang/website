---
sidebar_position: 21
title: OWL 2 Entegrasyonu
description: "Verum belgeleri: OWL 2 Entegrasyonu."
locale: "tr"
canonicalId: "verification/owl2"
canonicalSha256: "65e01ff4efd7c498"
slug: "/tr/docs/verification/owl2"
---

# OWL 2 — Doğrudan Anlambilim + İşlevsel Biçim Sözdizimi {#owl-2-direct-semantics-functional-style-syntax}

> Verum, OWL 2 Doğrudan Anlambilimini birinci sınıf bir çerçeve
> aksiyomu paketi olarak sunar. Protégé / HermiT / Pellet / FaCT++ /
> ELK / Konclude araçlarının sunduğu OWL 2 DL yüzeyi, bir Verum
> stdlib vatandaşıdır — W3C OWL 2 İşlevsel Biçim (Functional Style)
> önerisindeki her işleç,
> `@framework(owl2_fs, "Shkotin 2019. ...")` aksiyomu olarak yaşar ve
> `verum audit --framework-axioms` tarafından `owl2_fs` çerçeve grubu
> altında listelenir.

Bu sayfa, OWL 2 yığınının kapsamlı başvuru yüzeyidir.
(Güvenilir sınır disiplinini sağlayan) [çerçeve-aksiyom sistemi](framework-axioms.md)
ile (OWL 2’yi Diakrisis kafesinde `ν=1, τ=intensional` konumuna
yerleştiren) [MSFS koordinat izdüşümünü](msfs-coord.md) eşleştirir.

---

## Hızlı başlangıç {#quick-start}

Çalıştırılabilir Verum içinde açık bir TBox alt kümeleme aksiyomu listesi modelleyin ve doğrudan sınıf hiyerarşisi üyeliğini denetleyin:

```verum
/// Open-world concept subsumption check: every verified subclass relation preserves hierarchy depth.
type Subsumption is { sub_class: Text, super_class: Text };

fn is_direct_parent(axioms: &List<Subsumption>, child: &Text, parent: &Text) -> Bool {
    let mut i = 0;
    while i < axioms.len() {
        if axioms[i].sub_class == *child && axioms[i].super_class == *parent {
            return true;
        }
        i = i + 1;
    }
    false
}

fn main() {
    let tbox: List<Subsumption> = [
        Subsumption { sub_class: "Square", super_class: "Rectangle" },
        Subsumption { sub_class: "Rectangle", super_class: "Polygon" },
    ];
    let c = "Square";
    let p = "Rectangle";
    assert(is_direct_parent(&tbox, &c, &p));
    print("verification-owl2 TBox subsumption Square <= Rectangle verified");
}
```

## 1. Verum’da Neden OWL 2? {#1-why-owl-2-in-verum}

OWL 2, ontoloji mühendisliği için W3C standardıdır — SNOMED-CT (tıp),
Gene Ontology (biyoloji), DBpedia (ansiklopedik bilgi), SUMO / Cyc
(genel amaçlı sağduyulu akıl yürütme), DOLCE / BFO (varlık felsefesi)
ve FIBO’nun (finansal düzenleme) biçimsel omurgasıdır. Her ana akım
bilgi çizgesi ya doğal olarak OWL 2 uyumludur ya da bir OWL 2 dışa
aktarımına sahiptir.

Bir OWL 2 derlemini Verum olmadan türlendirilmiş bir doğrulayıcıya
aktarmak, *elle yazılmış bir çeviri* (kayıplı) ile *türlendirilmiş
çekirdekle biçimsel bağlantısı olmayan bir kara kutu DL çıkarsayıcısı*
(doğrulanamaz) arasında seçim yapmaya zorlar. Verum’un yığını her
iki boşluğu da kapatır:

- **Sadık çeviri (Faithful translation)** — her W3C OWL 2 DS
  türetimi, [Shkotin 2019 (DS2HOL)](https://github.com/ashkotin/ds2hol)
  Tablo 1–10’un doğrudan satır satır kodlanması sayesinde bir Verum
  türetimidir.
- **Güvenilir sınır** — herhangi bir derlemin OWL 2 bağımlılık ayak
  izi, diğer tüm Verum çerçevelerinde olduğu gibi
  `verum audit --framework-axioms` komutuyla `owl2_fs` altında listelenir.
- **MSFS koordinatı** — OWL 2 teoremleri Diakrisis kafesinde
  `(owl2_fs, ν=1, τ=intensional)` konumuna yerleşir; çerçeveler arası
  bileşim (örneğin, Lurie HTT ∞-kategorisel altyapısını çağıran tıbbi
  SNOMED-CT alt kümeleme kanıtları) tek bir
  `core.theory_interop.translate` çağrısı uzağındadır.

Birbirini tamamlayan iki karşılıklılık iddiası aynı anda geçerlidir:

| İddia | Yön | Nasıl tesis edildiği |
|---|---|---|
| **Sadık çeviri** | her OWL 2 DS türetimi ⇒ Verum türetimi | birebir Shkotin kodlaması (`core/theory_interop/bridges/mod.vr` içindeki `bridge_round_trip_property` ifadesinin kanıtlanmış bir teorem değil, varsayılan bir `public axiom` olduğuna dikkat edin) |
| **Morita-denkliği** | OWL 2 DS ↔ Verum-kodlu OWL 2 *her iki* yönde | birleşik Morita köprü çifti `(owl2_to_htt, htt_to_owl2)` |

Çoğu kullanıcının ihtiyaç duyduğu şey sadık çeviridir — Verum’da
kanıtlanan her OWL 2 olgusu, OWL 2’de de bir olgudur.
Morita-denkliği, `core.theory_interop.bridges` içindeki birleşik
Morita-çifti altyapısı aracılığıyla iddiayı *"Verum’un OWL 2’si,
kategorisel denkliğe kadar OWL 2’nin **kendisidir**"* düzeyine
taşır: ileri köprü (`owl2_to_htt.vr`) ters köprü (`htt_to_owl2.vr`)
ile eşleştirilir, her iki yönde 31 işaretçi içerir,
`MORITA_PAIR_OWL2_HTT` olarak kaydedilir ve her Morita çiftinin
paylaştığı tek genel `bridge_round_trip_property` aksiyomu üzerinden
denetlenir.

---

## 2. Kapsam — RDF Tabanlı Anlambilim Değil, Doğrudan Anlambilim {#2-scope-direct-semantics-not-rdf-based-semantics}

W3C iki OWL 2 anlambilimi sunar:

- **OWL 2 Doğrudan Anlambilimi (DS)** — tüm ana akım
  çıkarsayıcıların (HermiT, Pellet, FaCT++, ELK, Konclude) kullandığı
  model-kuramsal anlambilim. DS, W3C profili başına bilinen karmaşıklık
  profillerine sahip (EL: P, QL: NL, RL: P, tam DL: 2NEXPTIME)
  SROIQ betimleme mantığının karar verilebilir bir parçasıdır.
- **OWL 2 RDF Tabanlı Anlambilim (RBS)** — RDF üçlüleri üzerindeki
  çizge tabanlı anlambilim. Karar verilemezdir; birincil olarak SPARQL
  birlikte çalışabilirliği için kullanılır.

Verum **yalnızca DS**’yi hedefler. Üç nedeni vardır:

- DS karar verilebilirlik sağlar ve strateji başına öngörülebilir
  karmaşıklık bekleyen Verum doğrulama merdiveniyle örtüşür.
- RBS üçlüleri, `core.collections.Map<Text, Set<Text>>` yapısını
  yineleyecek bir çizge modelleme katmanı olmadan Verum’un
  türlendirilmiş iyileştirme yapısına temiz biçimde eşlenmez.
- Verum’un içe aktardığı biçimsel köprü olan Shkotin 2019 yalnızca
  DS’yi biçimselleştirir; RBS’nin çekirdek içi eşdeğer bir
  biçimselleştirmesi yoktur.

RBS’ye (örneğin SPARQL birlikte çalışabilirliğine) ihtiyaç duyan bir
kullanıcı, DS üzerine ayrı bir `core.math.frameworks.owl2_rbs` paketi
katmanlayabilir; buradaki kodlama bunu engellemez, yalnızca iki
anlambilimi ayrı modül giriş noktalarının arkasında tutar.

---

## 3. Üç katmanlı mimari {#3-three-layer-architecture}

OWL 2 entegrasyonu, her biri mevcut bir Verum mimari yuvasına
eşlenen üç temiz katmana ayrılır. OWL 2, yeni bir altyapı getirmek
yerine **mevcut yüzeylere yükseltilir**.

| Katman | Modül | Rol |
|---|---|---|
| **L1 — Anlambilimsel çerçeve** | `core.math.frameworks.owl2_fs` | Shkotin Tablo 1–10'u kapsayan 65 güvenilir `@framework(owl2_fs, ...)` aksiyomu (Shkotin Tablo 1–10'u kapsayan 64 W3C OWL 2 FS işleci ve `count_o_spec`) ile `count_o` nicelik niceleyicisi ilkeli |
| **L2 — Sözcük dağarcığı öznitelikleri** | yedi türlendirilmiş `Owl2*Attr` özniteliği | harici çıkarsayıcılarla bayt düzeyinde özdeş gidiş-dönüş (round-trip) için kaynakta OWL 2 sözcük dağarcığını korur |
| **L3 — Doğrulama yükümlülükleri** | `theorem` bildirimleri + `@verify(...)` merdiveni | alt kümeleme, sınıflandırma, tutarlılık görevlerini kurallı yönlendirme tablosuna göre dağıtır |

### 3.1 Katman 1 — anlambilimsel çerçeve paketi {#3-1-layer-1-semantic-framework-package}

`core.math.frameworks.owl2_fs`, W3C OWL 2 FS önerisindeki her işleci
adlandırılmış bir aksiyom olarak sunar:

| Alt modül | Shkotin §X.Y / Tablo | İşleçler |
|---|---|---|
| `types` | §Notation | Individual (tür `o`), Literal (tür `d`), `count_o_spec` aksiyomu (1) |
| `count` | §21.5 | `count_o` işlevi + `E_OWL2_UNBOUNDED_COUNT` tanılaması |
| `object_property` | §2.2.1 Tablo 1 | `ObjectInverseOf` (1) |
| `data_range` | §2.2.2 Tablo 3 | `DataIntersectionOf`, `DataUnionOf`, `DataComplementOf`, `DataOneOf`, `DatatypeRestriction` (5) |
| `class_expr` | §2.2.3 Tablo 4 | `ObjectIntersectionOf`, `ObjectUnionOf`, `ObjectComplementOf`, `ObjectOneOf`; 8 nesne-özelliği kısıtı; 9 veri-özelliği kısıtı; 4 negatif aralık kısıtı (25) |
| `class_axiom` | §2.3.1 Tablo 5 | `SubClassOf`, `EquivalentClasses`, `DisjointClasses`, `DisjointUnion` (4) |
| `object_property_axiom` | §2.3.2 Tablo 6 | hiyerarşi + zincir (3) + denklik/ayrıklık (2) + tanım/değer kümesi (2) + 7 karakteristik bayrağı = 14 |
| `data_property_axiom` | §2.3.3 Tablo 7 | Sub / Equivalent / Disjoint / Domain / Range / Functional (6) |
| `datatype_definition` | §2.3.4 Tablo 8 | `DatatypeDefinition` (1) |
| `key` | §2.3.5 Tablo 9 | NAMED kısıtlı `HasKey` (1) |
| `assertion` | §2.3.6 Tablo 10 | Same / Different + 4 ABox + 2 negatif ABox (7) |

Her aksiyom bir **güvenilir sınır işaretçisidir**:

```verum
@framework(owl2_fs, "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf")
public axiom SubClassOf() -> Bool ensures true;
```

Aksiyom gövdesi bir atıf disiplinidir: `verum audit --framework-axioms`
komutu, herhangi bir derlemin `owl2_fs` ayak izini her aksiyomun Shkotin
tablo atfının yanında listeler (ve `--format json` çerçeve adına göre
filtreleme için yapılandırılmış JSON raporu yayar). Denetim günlüğü
(audit chronicle), bir derlemin tam olarak hangi OWL 2 işleçlerine
dayandığını kaydeder — gizli bir bağımlılık yoktur.

### 3.2 Katman 2 — türlendirilmiş öznitelik ailesi (`Owl2*Attr`) {#3-2-layer-2-typed-attribute-family-owl2attr}

Yedi türlendirilmiş öznitelik, `verum export --to owl2-fs`
komutunun Protégé / HermiT / Pellet ile temiz bir gidiş-dönüş
yapabilmesi için kaynakta OWL 2 sözcük dağarcığını korur:

```verum
@owl2_class
public type Person is { name: Text };

@owl2_subclass_of(Animal)
public type Mammal is { ... };

@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ... };

@owl2_property(domain = Person, range = Person,
               characteristic = [Symmetric, Transitive],
               inverse_of = knownBy)
public fn knows(a: Person, b: Person) -> Bool { ... }

@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

@owl2_has_key(ssn, birth_date)
public type Citizen is { ... };

@owl2_characteristic("Transitive")
public fn ancestor_of(a: Person, b: Person) -> Bool { ... }
```

| Öznitelik | Amaç | Ret koşulları |
|---|---|---|
| `@owl2_class` | Bir türü OWL 2 Sınıfı olarak işaretler (W3C §5.6 uyarınca OWA — semantics argümanı kabul edilmez) | herhangi bir argüman reddedilir |
| `@owl2_subclass_of(C)` | Alt sınıf ilişkisi | yanlış argüman sayısı |
| `@owl2_disjoint_with([...])` / `@owl2_disjoint_with(...)` | Ayrıklık | boş liste |
| `@owl2_characteristic(F)` | Yedi bayraktan biri | bilinmeyen bayrak (ör. `Idempotent`) |
| `@owl2_property(domain, range, …)` | Nesne/veri özelliği | eksik domain veya range; bilinmeyen adlandırılmış argüman anahtarı |
| `@owl2_equivalent_class(C)` | Denklik | yanlış argüman sayısı |
| `@owl2_has_key(p, …)` | Anahtar kısıtı (NAMED) | boş liste |

Her öznitelik ayrıştırıcısı, yazım hatalarını sessizce göz ardı etmek
yerine **reddeder** — `@owl2_property(domian = Person, ...)` (`domain`
yazım hatası) öznitelik ayrıştırıcısından `Maybe.None` döndürür.
Ayrıntılandırma (elaboration) geçişi bu `None` değerini ayrıştırma
zamanı tanılaması olarak yüzeye çıkarır. Bu kuraldan ödün verilmez:
bir yazım hatasının sessizce kabul edilmesi, hatalı bir ontolojinin
derlenmesine yol açabilirdi.

### 3.3 Katman 3 — doğrulama yükümlülükleri {#3-3-layer-3-verification-obligations}

`@verify` merdiveni, OWL 2 akıl yürütme görevlerini uygun stratejiye
eşler:

| OWL 2 görevi | Strateji | ν-ordinali | Gerekçe |
|---|---|---|---|
| Bir ontolojinin tutarlılığı | `@verify(formal)` | ω | Birleşik iyileştirme üzerinde SMT doyurulabilirliği |
| Sınıflandırma (EL/QL/RL) | `@verify(fast)` | 2 | Polinom zamanlı profil; sınırlı SMT zaman aşımı |
| Sınıflandırma (tam DL) | `@verify(thorough)` | ω·2 | 2NEXPTIME; portföy dağıtımı |
| Alt kümeleme `C ⊑ D` | `@verify(formal)` | ω | Kapalı hedefli SMT yükümlülüğü |
| Örnek denetimi `a : C` | çalışma zamanında `@verify(fast)` / derlemede `@verify(formal)` | değişken | Olağan iyileştirme denetimi |
| NAMED kısıtlı HasKey | `@verify(proof)` | ω + 1 | Shkotin §2.3.5 uyarınca DL-çıkarsayıcı durumu |
| Ontoloji hizalaması | `@verify(reliable)` | ω·2 + 1 | çoklu arka uç mutabakatı gerekir |
| Federasyon tutarlılığı (Noesis) | `@verify(certified)` | ω·2 + 2 | sertifika somutlaştırma + dışa aktarım |

Bu, kullanıcı kodunun sabit bir hedefe sahip olması için dağıtım
anlambilimini kesinleştirir.

---

## 4. Açık Dünya Varsayımı — tek anlambilim {#4-open-world-assumption-the-only-semantics}

OWL 2 Doğrudan Anlambilimi tanımı gereği **açık dünyalıdır (open-world)**
(W3C OWL 2 Direct Semantics §5.6): bir `I` yorumlaması, ancak ve ancak
belirtilen her aksiyomu sağlarsa bir modeldir; belirtilmeyen olgular
hakkında tamlık dayatması *gerekmez*.

`owl2_fs` çerçevesi **yalnızca OWA’dır (OWA-only)**:

- `@owl2_class` **hiçbir** `semantics` argümanı kabul etmez. Öznitelik
  yalnızca işaretçiyi taşır; herhangi bir `semantics = ...` argümanı
  ayrıştırma hatasıdır.
- `@owl2_property` de benzer şekilde bir anlambilim bayrağı taşımaz.
- Denetim JSON çıktısı (`verum audit --owl2-classify --format json`),
  sınıf başına **hiçbir** `"semantics"` alanı üretmez.

### 4.1 Kapalı dünya akıl yürütmesi bunun yerine nerede yer alır {#4-1-where-closed-world-reasoning-lives-instead}

Sonlu ve adlandırılmış bir tanım kümesi üzerinde kapalı dünya akıl
yürütmesi olağan bir Verum yeteneğidir — ancak OWL 2 öznitelik
katmanında değil, **iyileştirme türü / değer** katmanında yer alır:

- **Sonlu tanıklı iyileştirme türü.** Bir kullanıcı
  `type FinitePerson is List<Person> { is_canonical_universe(self) }`
  bildirimi yapabilir ve OWA sorgularını bu türün iyileştirmesi
  üzerinden yönlendirebilir. Kapanış açıktır, tanıklanmıştır ve
  denetimle kontrol edilebilir.
- **`count_o` + `assert_finite_domain`.**
  `core.math.frameworks.owl2_fs.count` modülü, her nicelik sorgusu
  için açık bir sonlu tanım kümesi tanığı (`List<Individual>`) taşır.
  `|{y : I | P(y)}|` HOL kavrayışı, ancak ve ancak tanık sağlandığında
  iyi tanımlıdır; eksik bir tanık, dünyayı sessizce kapatmak yerine
  sessizce kapatmak yerine `E_OWL2_UNBOUNDED_COUNT` hatası yükseltir.

Her iki yüzey de öznitelik katmanında OWL 2 OWA tutumunu korurken,
kullanıcının açıkça sonlu bir evren iddia ettiği yerlerde kapalı
tanım kümesi akıl yürütmesine izin verir.

### 4.2 Bu yaklaşımın neden yük taşıyıcı olduğu {#4-2-why-this-stance-is-load-bearing}

Üç bağımsız neden birlikte yalnızca-OWA tutumunu sabitler:

1. **Belirtim uyumu.** Bir `@verify(certified)` iddiası, teoremin
   yorumlamasının atıf yapılan anlambilim çerçevesiyle eşleşmesini
   gerektirir. Herhangi bir CWA varsayılanı bunu bozar: CWA altında
   kabul edilen bir Verum taraflı `subClassOf(C, D)` kanıtı,
   Pellet/HermiT OWA çalıştırdığı için bir Pellet/HermiT kararına
   aktarılamaz. Gidiş-dönüş özdeşliği başarısız olur.
2. **Sağlamlık günlüğü.** `verum audit --owl2-classify` çıkarımları
   raporlar. CWA varsayılanlı bir sunum, herhangi bir harici OWL 2
   çıkarsayıcısına aktarılamayan çıkarımları doğru olarak etiketler —
   bu da denetim günlüğü üzerinden yüzeye çıkan mekanik bir yalandır.
3. **Mimari ayrım.** Öznitelik başına bir anlambilim bayrağı, aynı
   kapalı tanım kümesi akıl yürütmesi için Verum’un mevcut
   iyileştirme türü mekanizmasıyla rekabet ederdi. Bunları ayrı tutmak,
   katmanı tek rolüyle hizalar: sadık bir OWL 2 DS ön ucu.

---

## 5. `count_o` nicelik niceleyicisi {#5-the-counto-quantifier-of-quantity}

Shkotin 2019, P koşulunu sağlayan OWL 2 Bireylerinin sayısı olan bir
nicelik niceleyicisi `#y:o P(y)` tanımlar. Verum bunu
`core.math.frameworks.owl2_fs.count` konumunda sunar:

```verum
public fn count_o<I: Individual>(
    domain: List<I>,
    pred:   fn(I) -> Bool,
) -> Int;
```

Çerçeve, kara kutu karar verilebilirliği yerine yapıcı doğruluğu
(kapalı tanım kümesini kullanıcı sağlar) seçer:

```verum
let people: List<Person> = [alice, bob, carol, dave];
let proven_count: Int = count_o(people, |p| has_passed_exam(p));
// proven_count tamdır — tanım kümesi yapısı gereği sonludur.
```

Sınırsız sorgular (açık tanım kümesi tanığı olmayanlar) için eşlikçi
`count_o_unbounded` işlevi `Maybe<Int>` döndürür:

```verum
match count_o_unbounded(maybe_domain, pred) {
    Maybe.Some(n) => print(f"count = {n}"),
    Maybe.None    => panic(E_OWL2_UNBOUNDED_COUNT),
}
```

`Maybe.None` dalı otomatik olarak yükseltilebilir: açık bir nicelik
sınırı taşıyan bir iyileştirme türü içinde bir `count_o_unbounded`
çağrısı göründüğünde, doğrulayıcı `Maybe.None` döndürmek yerine
Sonlu Model Bulma (Finite Model Finding) mekanizmasına yönlendirir.

### 5.1 Sonlu Model Bulma yönlendirmesi — `count_o_dispatch` {#5-1-finite-model-finding-dispatch-countodispatch}

`count_o_unbounded`, *açık bir nicelik sınırı taşıyan bir iyileştirme
türü içinde* `Maybe.None` ile çağrıldığında — kurallı biçim
`{ x : Int | x ≤ K ∧ x = count_o(_, P) }` şeklindedir — doğrulayıcı,
SMT katmanındaki odaklı bir yönlendirici aracılığıyla Sonlu Model
Bulma (FMF) mekanizmasına yönlendirme yapar.

Yönlendirici şu alanları taşıyan bir `CountOQuery` oluşturur:

| Alan | Anlam |
|---|---|
| `individual_sort` | yorumlanmamış tür adı (tipik olarak `Individual`) |
| `predicate_body` | `pred(y)` yükleminin SMT-LIB gövdesi |
| `predicate_var` | parametre değişkeni adı (tipik olarak `y`) |
| `bound` | nicelik sınırı — `LessEq` / `Equal` / `GreaterEq` / `Range` seçeneklerinden biri |
| `timeout_ms` | çözücü zaman aşımı |

Sorguyu, niceliği ≤ K olan yorumlanmamış bir `Individual` türü
üzerindeki bir Sonlu-Model-Bulma sorgusuna çevirir:

```smtlib
(declare-sort Individual 0)
(declare-fun pred_o (Individual) Bool)
(assert (forall ((y Individual)) (= (pred_o y) <predicate_body>)))
```

SMT arka ucu sağlayan yorumlamaları sıralar; yönlendirici, modelin
`pred_o` tanımından sayımı çıkarır (`(= y @Individual_<n>)` ayrık
terimlerini sayar; `true` / `false` kısaltmalarını işler; keşfedilen
tanım kümesi boyutunda kırpar).

Sonuç dört ortogonal çıktıya sınıflandırılır:

| Çıktı | Anlam |
|---------|---------|
| `Decided { count, model_smtlib, elapsed_ms }` | Sonlu bir yorumlama bulundu; `count` yük taşıyıcıdır. |
| `BoundExceeded { bound, elapsed_ms }` | Hiçbir model nicelik sınırını sağlamıyor — iyileştirme türünün iddiası yapısal olarak yanlıştır; kesin bir hataya yükseltilir. |
| `Unsupported { reason }` | FMF arka ucu kullanılabilir değildir veya yüklem FMF kodlamasının dışındadır. Çağıran, `Maybe.None` anlambilimine geri döner. |
| `Timeout { elapsed_ms }` | FMF çağrısı zaman bütçesini tüketti. |

Yetenek-yönlendirici entegrasyonu: hedefin özelliklerindeki bir bayrak
"sonlu model bulma gerekli" işaretini verir ve sorguyu yetenek profili
FMF’yi kapsayan bir arka uca yönlendirir. Yönlendirici, SMT
altyapısının mevcut her parçasını yeniden kullanır — asıl çözücü
çağrısı için FMF sorgu türünü ve `find_finite_model`’i, saplama modu
(stub-mode) geri dönüşü için standart "arka uç bağlı değil" hatasını
ve yönlendirme için mevcut yetenek yönlendiricisini kullanır.

### 5.2 Tanıyıcı + doğrulayıcı ön geçişi {#5-2-recognizer-verifier-pre-pass}

Yönlendirici, iyileştirme türü doğrulayıcısına salt AST gezen bir
tanıyıcı aracılığıyla bağlanır. Doğrulayıcıdan geçen her iyileştirme
yüklemi, önce kurallı birleşik biçim (iyileştirme değişkeni üzerinde
bir nicelik karşılaştırması + bir `count_o_unbounded(_, |y| pred(y))`
çağrısı) için incelenir. Eşleşme olduğunda tanıyıcı, kapanış gövdesini
mevcut ifadeden-SMT-LIB’e çevirici üzerinden çevirir ve bir
`CountOQuery` oluşturur; yönlendiricinin kararı doğrulama sonucuna
eşlenir:

| Tanıyıcı / yönlendirici çıktısı | `verify_refinement` eylemi |
|---|---|
| Örüntü eşleşir → `Decided { count, … }` | `count_o_fmf: count=N` kanıt notuyla `Ok(ProofResult)` döndürür. |
| Örüntü eşleşir → `BoundExceeded` | `Err(SolverError("count_o_fmf: bound K cannot be satisfied — no finite model exists"))` döndürür. |
| Örüntü eşleşir → `Unsupported` / `Timeout` | Standart SMT yoluna düşer (tamamen eklemelidir — mevcut akışı asla engellemez). |
| Örüntü eşleşmez | Standart SMT yoluna düşer. |

`@verify(runtime)` ön geçişi tamamen atlar ("SMT yok, yalnızca
çalışma zamanı denetimleri" anlambilimini korur).

Tanıyıcının örüntü matrisi şunları destekler:

- `it ≤ K`, `it < K`, `it ≥ K`, `it > K`, `it = K` karşılaştırma
  biçimlerinin herhangi birinde iyileştirme değişkeni üzerinde sınır
  tümcecikleri. `Lt` / `Gt` sınırları `LessEq(K-1)` /
  `GreaterEq(K+1)` biçimine normalleştirilir.
- Her iki argüman sırası: `it ≤ K` ve `K ≥ it` biçimlerinin her
  ikisi de tanınır.
- Hem nitelenmemiş (`mount core.math.frameworks.owl2_fs.count` sonrası
  `count_o_unbounded(...)`) hem de tam nitelenmiş
  (`core.math.frameworks.owl2_fs.count.count_o_unbounded(...)`)
  çağrı yolları.
- İç içe birleşimler — `(it ≤ K ∧ B) ∧ count_call`.

Retler telemetri için sınıflandırılır: `NotCountOPredicate`
(`count_o_unbounded` çağrısı yok), `NoBoundClause` (iyileştirme
değişkenini bağlayan karşılaştırma yok), `UnsupportedClosure` (ikinci
argüman tek tanımlayıcılı bir kapanış değil) veya
`UnsupportedPredicateBody` (gövde SMT-LIB’e çevrilemiyor).

Nicelik sınırı, (çerçevenin
[§4](#4-open-world-assumption-the-only-semantics) uyarınca kabul
etmediği) herhangi bir OWL düzeyinde CWA bayrağından ayrı, Verum
iyileştirme türü düzeyinde bir iddiadır. OWL 2 Doğrudan Anlambilimi
açık dünyalı kalır.

---

## 6. Uygulamalı örnek — küçük bir ontoloji {#6-worked-example-a-small-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// Sınıf hiyerarşisi: Animal > Mammal > Person.
@owl2_class
public type Animal is { name: Text };

@owl2_class
@owl2_subclass_of(Animal)
public type Mammal is { name: Text };

@owl2_class
@owl2_subclass_of(Mammal)
public type Person is { name: Text, ssn: Text };

// Ayrıklık: Bir Salad ne Pizza ne de IceCream’dir.
@owl2_class
@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ingredients: List<Text> };

// Simetrik + geçişli nesne özelliği.
@owl2_property(
    domain = Person,
    range  = Person,
    characteristic = [Symmetric, Transitive],
)
public fn knows(a: Person, b: Person) -> Bool { ... }

// İşlevsel veri özelliği.
@owl2_characteristic("Functional")
public fn ssn_of(p: Person) -> Text { ... }

// HasKey: Bir Citizen, (ssn, birth_date) ile tanımlanır.
@owl2_class
@owl2_has_key(ssn, birth_date)
public type Citizen is { ssn: Text, birth_date: Text, ... };

// Denklik.
@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

// Bir alt kümeleme denetimi.
@verify(formal)
public theorem person_is_animal(p: Person)
    ensures p is Animal
{
    proof by simp
}
```

Derleyici:

1. Türlendirilmiş özniteliklerin atıfta bulunduğu her
   `@framework(owl2_fs, ...)` aksiyomunu yükler.
2. Doğrulama merdivenine göre alt kümeleme / ayrıklık /
   karakteristik-bayrağı yükümlülüklerini üretir.
3. Her yükümlülüğü uygun SMT arka ucuna yönlendirir.
4. Çerçeve-aksiyom kümesini `verum audit --framework-axioms` ve
   `verum audit --coord` için derleme alındısına (build receipt)
   kaydeder.

---

## 7. Çizge denetimi anlambilimi — `verum audit --owl2-classify` {#7-graph-audit-semantics-verum-audit-owl2-classify}

`verum audit --owl2-classify`, düz bir işaretçi listelemesi değil,
**çizge farkındalıklı (graph-aware)** bir denetimdir. Projedeki her
`Owl2*Attr` özniteliğini gezer, kurallı OWL 2 sınıflandırma
çizgesini kurar, üzerinde dört çizge-kuramsal algoritma çalıştırır ve
herhangi bir DL-doyurulamazlık durumunda sıfır olmayan bir çıkış
durumuyla sonlanır.

Çizge türü kurallı `Owl2Graph` türüdür — OWL 2 İşlevsel-Sözdizim
dışa aktarıcısıyla
([§8](#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs))
paylaşılan tek doğruluk kaynağıdır. Her iki tüketici de projeyi bir
kez ayrıştırır ve aynı kurallı çizgeyi okur.

### 7.1 Çizge oluşturma {#7-1-graph-construction}

`Owl2Graph` dört bileşenden oluşan düz bir kayıttır:

| Alan | Taşıdığı değer |
|---|---|
| `entities` | `Map<Text, Owl2Entity>` — bildirilen her sınıf / özellik |
| `subclass_edges` | `Set<(Text, Text)>` — doğrudan alt sınıf ilişkileri |
| `equivalence_pairs` | `Set<(Text, Text)>` — simetrikleştirilmiş denklik çiftleri |
| `disjoint_pairs` | `Set<(Text, Text)>` — simetrikleştirilmiş ayrıklık çiftleri |

Denklik çiftleri ve ayrıklık çiftleri **simetrikleştirilmiş** olarak
saklanır: kullanıcı `Salad` üzerinde `@owl2_disjoint_with([Pizza,
IceCream])` yazdığında, çizge hem `(Salad, Pizza)` hem de
`(Pizza, Salad)` çiftini saklar. Bu, kapanış gezginlerinin yönelimden
bağımsız (orientation-blind) kalmasını sağlar.

Her varlık (entity) bir Sınıf (Class) veya Özellik (Property) olur.
Çoklu öznitelik birleştirme yerleşiktir: tek bir bildirim hem
`@owl2_class`, hem `@owl2_subclass_of`, hem `@owl2_disjoint_with`
hem de `@owl2_has_key` taşıdığında, dördü de önceki üstverinin üzerine
yazmadan aynı `Owl2Entity` kaydını besler. Özellik öznitelikleri de
benzer şekilde, yalnızca bayrak içeren bir `@owl2_characteristic`
bloğundaki karakteristik bayraklarını aynı `fn` üzerindeki daha
zengin bir `@owl2_property` bloğuyla birleştirir.

### 7.2 Alt sınıf kapanışı {#7-2-subclass-closure}

`subclass_closure()`, yinelemeli sabit nokta (iterative fixed-point)
yöntemiyle her sınıfın **yansımalı-geçişli (reflexive-transitive)**
ata kümesini hesaplar — olası ata kümelerinin kafesi sonludur (varlık
sayısının karesiyle üstten sınırlıdır), dolayısıyla sonlanma
garantilidir.

Her geçiş bir seviye daha derine yayılır; sabit noktaya en fazla
`depth(graph)` yinelemede ulaşılır. Kurallı Pizza ontolojisi (~200
sınıf, derinlik ~5) için kapanış mikrosaniyeler içinde yakınsar.

### 7.3 Döngü tespiti {#7-3-cycle-detection}

Geçişli olarak `C ⊑* C` özelliğine sahip herhangi bir C sınıfı DL’de
doyurulamazdır. `detect_cycles`, alt sınıf kenarlarını gezer ve her
döngünün her iki yarısını da işaretler:

- Doğrudan öz-döngüler (`@owl2_subclass_of(self)`), kenar uç
  noktalarındaki basit eşitlik üzerinden tespit edilir.
- Geçişli döngüler kapanış üzerinden tespit edilir: `parent`,
  `child`’ın ata kapanışında ve `child` da `parent`’ın ata
  kapanışında yer alıyorsa, ikisi de döngüsel kümeye eklenir.

Geçişli bir döngü tespit edildiğinde hem `child` hem de `parent`
eklenir; böylece kullanıcı yalnızca tek bir kenar yerine tam halkayı
görür. Halka uzunluğu kapanışta örtüktür — döngünün her üyesi aynı
kapanış kümesini alır.

### 7.4 Denklik bölüntüsü {#7-4-equivalence-partition}

OWL 2 denklikleri ikilidir; kurallı matematiksel nesne ise
*denklik-sınıfı bölüntüsüdür*. `equivalence_partition` bunu
union-find ile hesaplar:

1. Bir denklik çiftinde adı geçen her sınıf için `parent[c] = c`
   olarak ilklendir.
2. `equivalence_pairs` içindeki her `(a, b)` için iki kökü birleştir
   (union).
3. Nihai köke göre grupla; boyutu ≥ 2 olan grupları üret.

Çıktı `List<Set<Text>>` türündedir — her küme bir denklik
sınıfıdır. Alt akıştaki OWL 2 FS dışa aktarıcısı, bildirim başına
gereksiz birer ikili kenar yerine bölüntü başına tam olarak bir
`EquivalentClasses(...)` aksiyomu üretmek için bu izdüşümü kullanır.

### 7.5 Ayrık/alt sınıf çakışması tespiti {#7-5-disjoint-subclass-conflict-detection}

Kurallı DL tutarsızlığı: bir C sınıfının D’den *ayrık* bildirilmesi
VE aynı zamanda C’nin (doğrudan veya geçişli olarak) D’nin *alt
sınıfı* olması. Böyle bir ontolojinin modeli yoktur.

`detect_disjoint_violations` her ihlal eden çifti döndürür — hem
kendisiyle ayrık (disjoint-with-self) hem de alt sınıf çakışması
biçimleri yüzeye çıkar. Her iki yön de denetlenir (ayrıklık
simetriktir); her ihlal tam olarak bir kez görünür.

### 7.6 Tutarsızlık politikası {#7-6-inconsistency-policy}

`audit --owl2-classify`, döngüleri ve ayrıklık ihlallerini **sıfır
olmayan çıkış kodu** olarak yayar. CLI katıdır: herhangi bir
tutarsızlık derlemeyi başarısız kılar. JSON çıktısını tüketen CI
panoları aynı `cycles[]` ve `disjoint_violations[]` dizilerini görür;
böylece panolar denetimi kendileri yeniden çalıştırmadan ontoloji
hataları getiren PR’ları başarısız kılabilir.

---

## 8. OWL 2 İşlevsel-Sözdizim dışa aktarımı — `verum export --to owl2-fs` {#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs}

`verum export --to owl2-fs`, denetimle
([§7](#7-graph-audit-semantics-verum-audit-owl2-classify)) paylaşılan
aynı `Owl2Graph` yapısını gezer ve W3C OWL 2 Functional-Style Syntax
Recommendation (Second Edition, 11 December 2012) uyarınca Pellet /
HermiT / Protégé / FaCT++ / ELK / Konclude uyumlu bir `.ofn` dosyası
üretir.

### 8.1 Çıktı yapısı {#8-1-output-structure}

```text
# Exported by `verum export --to owl2-fs`.
# OWL 2 Functional-Style Syntax — round-trips through Pellet, HermiT,
# Protégé, FaCT++, ELK, Konclude. Sorted output for byte-deterministic
# CI diffs.

Prefix(:=<http://verum-lang.org/ontology/<package-name>#>)
Prefix(owl:=<http://www.w3.org/2002/07/owl#>)
Prefix(rdf:=<http://www.w3.org/1999/02/22-rdf-syntax-ns#>)
Prefix(rdfs:=<http://www.w3.org/2000/01/rdf-schema#>)
Prefix(xsd:=<http://www.w3.org/2001/XMLSchema#>)

Ontology(<http://verum-lang.org/ontology/<package-name>>
  Declaration(Class(:Animal))
  Declaration(Class(:Mammal))
  Declaration(ObjectProperty(:knows))
  …
  SubClassOf(:Mammal :Animal)
  EquivalentClasses(:HumanBeing :Person2)
  DisjointClasses(:Mammal :Mineral)
  HasKey(:Citizen (:ssn :dob) ())
  ObjectPropertyDomain(:knows :Person)
  ObjectPropertyRange(:knows :Person)
  TransitiveObjectProperty(:knows)
  SymmetricObjectProperty(:knows)
  InverseObjectProperties(:knows :knownBy)
  …
)
```

Taban IRI, `Verum.toml` içindeki `name = "..."` alanından
(tipik olarak `[cog]` altında, varsayılan geri dönüş değeri `"verum-export"`)
türetilir — `http://verum-lang.org/ontology/<cog-name>`. Bir `:`
ön ek bildirimi yerel ad alanını bu IRI tabanına eşler; böylece
gövdedeki tüm yerel ad başvuruları (`:Animal`, `:knows`) aksiyom
başına IRI tekrarı olmadan doğru biçimde çözümlenir.

### 8.2 Bayt belirlenimliliği {#8-2-byte-determinism}

Gövdeye katkıda bulunan her koleksiyon alfabetik olarak sıralanır.
Aynı proje; çalıştırmalar, dosya sistemleri ve platformlar arasında
aynı baytları üretir — bu da dışa aktarımı CI dostu bir yapay ürüne
dönüştürür. Varsayılan olarak `verum export --to owl2-fs` komutu
`certificates/owl2-fs/export.ofn` konumuna yazar; açık bir dosya yolu
seçmek için `-o <PATH>` geçin:

```bash
verum export --to owl2-fs -o old.ofn
# ... ontoloji bildirimlerini düzenleyin ...
verum export --to owl2-fs -o new.ofn
diff old.ofn new.ofn
```

Bu, tam olarak kullanıcının yaptığı değişikliği vurgulayan en küçük
farkı (diff) üretir.

`DisjointClasses` üretimindeki simetri giderme adımı bir notu hak
eder: çizge hem `(Pizza, IceCream)` hem de `(IceCream, Pizza)`
çiftini simetrikleştirilmiş biçimde saklar; dışa aktarıcı yalnızca
sözlüksel en küçük (lex-min) sıralamayı (`IceCream < Pizza` olduğu
için `(IceCream, Pizza)`) tutar; böylece çıktıda bildirilen her çift
için iki değil, tam olarak bir `DisjointClasses(...)` aksiyomu
bulunur.

### 8.3 Öznitelik bazında eşleme {#8-3-per-attribute-mapping}

| Verum özniteliği | OWL 2 FS aksiyomu |
|---|---|
| `@owl2_class` | `Declaration(Class(:Name))` |
| `@owl2_property(...)` | `Declaration(ObjectProperty(:Name))` + `ObjectPropertyDomain` + `ObjectPropertyRange` + bayrak başına aksiyom |
| `@owl2_subclass_of(C)` | `SubClassOf(:Self :C)` |
| `@owl2_equivalent_class(...)` | Bölüntü başına `EquivalentClasses(...)` |
| `@owl2_disjoint_with([...])` | Çift başına, lex-min sıralı `DisjointClasses(...)` |
| `@owl2_characteristic(F)` | Bayrak başına `<F>ObjectProperty(:Name)` |
| `@owl2_has_key(p, ...)` | `HasKey(:Self (:p1 :p2 ...) ())` |

Karakteristik bayrakları doğrudan kurallı W3C aksiyom adlarına
eşlenir: `Symmetric` → `SymmetricObjectProperty`, `Transitive` →
`TransitiveObjectProperty`, `Functional` → `FunctionalObjectProperty`
vb. (Shkotin Tablo 6 uyarınca toplam yedi adet).

### 8.4 Harici araçlarla gidiş-dönüş (round-trip) {#8-4-round-trip-with-external-tools}

`verum export --to owl2-fs` / `verum import --from owl2-fs <file.ofn>` çifti,
tüm ana akım OWL 2 çıkarsayıcıları üzerinden gidiş-dönüş yapar.
Gidiş-dönüş özdeşliği sözleşmesi şudur: `verum import` ile alınan
Pellet uyumlu bir `foaf.owl` dosyası `verum export` ile yeniden dışa
aktarıldığında girdiyle bayt düzeyinde özdeş çıktı üretir.
`verum audit --round-trip`, projenin OWL 2 dışa aktarım/içe aktarım
denetimlerinin yanında derlem düzeyinde gidiş-dönüş işaretçilerini denetler.

---

## 9. CLI iş akışı {#9-cli-workflow}

```bash
verum audit --framework-axioms                        # OWL 2 ayak izi (owl2_fs altında)
verum audit --coord                                    # MSFS koordinat izdüşümü
verum audit --owl2-classify                            # çizge farkındalıklı sınıflandırma (§7)
verum audit --hygiene                                  # eklemleme hijyeni
verum audit --epsilon                                  # Actic ε-dağılımı (ε_classify dahil)
verum audit --hygiene-strict                           # bağlama hijyeni (CI)
verum verify --mode proof                              # alt kümeleme / sınıflandırma
verum export --to owl2-fs                              # OWL 2 FS üreticisi (§8)
verum import --from owl2-fs ontology.ofn               # OWL 2 FS içe aktarıcısı
```

`verum audit --epsilon`, `ε_classify` ilkelini sekizinci Actic ilkel
olarak tanır — `@enact(epsilon: "ε_classify")` ile süslenmiş bir
işlev ontoloji-sınıflandırma işi olarak sınıflandırılır ve
ε-dağılımında kendi kovasında görünür. Tam ilkel tablosu için
[OC/DC ikili stdlib](actic-dual.md#2-the-eight-ε-primitives)
sayfasına bakın.

`verum audit --coord`, her `owl2_fs` teoremini kendi MSFS koordinatı
olan `(owl2_fs, ν=1, τ=intensional)` konumuna — yani SROIQ DL-karar
verilebilir parçasına — izdüşürür. Tam kafes aritmetiği için
[MSFS koordinatı](msfs-coord.md) sayfasına bakın.

---

## 10. Çerçeveler arası bileşim {#10-cross-framework-composition}

Kurallı `owl2_fs → lurie_htt` köprüsü, `@framework_translate` aksiyom
ailesi aracılığıyla OWL 2 olgularını ∞-topos / kategorisel dünyaya
taşır:

| OWL 2 işleci | HTT görüntüsü |
|---|---|
| Class | Bireylerin ayrık kategorisi üzerinde ön demet (presheaf) (HTT 1.2.1) |
| ObjectProperty | Sınıf-ön demetleri arasında funktör |
| SubClassOf | Ön demet toposunda monomorfizma |
| EquivalentClasses | İzomorfizma |
| ObjectPropertyChain | Funktör bileşimi |
| HasKey | Temsil edilebilir-ön demet koşulu (HTT 5.1) |

Aynı köprü örüntüsü standart temel altılı paketin geri kalanına
(`baez_dolan`, `schreiber_dcct`, `connes_reconstruction`,
`petz_classification`) da uzanır — her yeni köprü kendi
`@framework_translate` aksiyomlarını ekler ve bir OWL 2 derlemi
hedef çerçevede yorumlanabilir hale gelir.

### Morita eşleştirmesi — `MORITA_PAIR_OWL2_HTT` {#morita-pairing-moritapairowl2htt}

İleri köprü `owl2_to_htt.vr`, `htt_to_owl2.vr` ile eşleştirilmiştir
(her iki yönde 31 işaretçi). Çift, `core/theory_interop/bridges/mod.vr`
içinde `MORITA_PAIR_OWL2_HTT` olarak kayıtlıdır ve Verum’un sunduğu
her Morita çiftini destekleyen **tek, birleşik**
`bridge_round_trip_property` aksiyomu tarafından tüketilir. Köprü
başına bir sadakat sınıflandırıcısı veya köprü başına bir
gidiş-dönüş modülü yoktur — `core.theory_interop.coord` içindeki
kurallı `TranslationVerdict` numaralandırması (`Morita | Strong |
Moderate | Weak | Untranslatable`) her köprü çiftini tekdüze biçimde
sınıflandırır. Yeni bir Morita çifti eklemek,
`registered_morita_pairs()` içine tek bir girdi ve iki yönlü
çeviri-işaretçisi dosyalarını eklemekten ibarettir — basmakalıp kod
yoktur.

---

## 11. Operasyonel garantiler {#11-operational-guarantees}

OWL 2 yığını aşağıdaki gözlemlenebilir sözleşmeleri sunar:

1. **Kanonik belirlenimci dışa aktarım.** `verum export --to owl2-fs`
   komutu Verum üstbilgi yorumları,
   `Prefix(:=<http://verum-lang.org/ontology/<name>#>)`,
   `ObjectProperty` bildirimleri ve normalleştirilmiş `HasKey(:C (:p) ())`
   aksiyomları içeren sıralı, bayt düzeyinde belirlenimci OWL 2 İşlevsel Biçim
   Sözdizimi yayar (keyfi girdi dosyalarını bayt düzeyinde birebir yeniden
   üretmek yerine harici OWL dosyalarını normalleştirir).
2. **Çizge düzeyinde sınıflandırma denetimleri.** `verum audit --owl2-classify`
   komutu doğrudan `Owl2Graph` üzerinde yansımalı-geçişli `SubClassOf`
   kapanışını, denklik bölüntülerini (union-find), alt sınıf döngüsü tespitini
   ve ayrık/alt sınıf tutarsızlığı tespitini hesaplar (karmaşık sınıf ifadeleri
   veya rol zincirleri için HermiT gibi tam bir DL/EL çıkarsayıcısı olmaktan
   ziyade hızlı bir çizge sınıflandırıcısıdır).
3. **Denetim günlüğü tamlığı.**
   `verum audit --framework-axioms` (`owl2_fs` için makine filtrelemesi
   adına `--format json` ile), kullanılan her OWL 2 işlecini Shkotin 2019
   tablo/satır atfıyla birlikte listeler. (`verum audit --round-trip`, OWL 2
   dışa aktarım/içe aktarım yerine Diakrisis AC/OC ikiliği atıflarını ayrı
   olarak denetler.)
4. **Çerçeveler arası girişimsizlik.** `@framework(lurie_htt, …)`
   teoremlerini `@framework(owl2_fs, …)` ontolojileriyle birleştiren
   bir Verum derlemi temiz biçimde derlenir ve doğrulanır.
5. **Kuramlar arası çeviri.**
   `core.theory_interop.translate(&owl2_ontology, &lurie_htt_target, &partial_map)`
   (3 argüman: kaynak, hedef ve açık `List<(Int, Int)>` kısmi eşlemesi)
   `Maybe<TranslationResult>` üretir.

---

## 12. İleri okuma {#12-further-reading}

- [Çerçeve aksiyomları](framework-axioms.md) — OWL 2’nin içinde
  yer aldığı güvenilir sınırı üreten `@framework(name, citation)`
  sistemi.
- [MSFS koordinatı](msfs-coord.md) — OWL 2’yi `ν=1, τ=intensional`
  konumuna yerleştiren kafes izdüşümü.
- [Eklemleme Hijyeni](articulation-hygiene.md) — OWL 2 öz-göndergeli
  sınıf ifadeleriyle etkileşen yüzey hijyeni.
- [Güvenilir çekirdek](trusted-kernel.md) — OWL 2 aksiyomlarını
  tüketen çekirdek kuralları (`K-FwAx`, `K-Refine`).
- Shkotin 2019 *DS2HOL-1: OWL 2 Functional Style operators from HOL
  point of view* — bu modülün kodlamasının izlediği, OWL 2 Doğrudan
  Anlambilimi ile Yüksek Mertebeli Mantık arasındaki biçimsel köprü.
- W3C OWL 2 Direct Semantics (Second Edition) Recommendation,
  11 December 2012. <https://www.w3.org/TR/owl2-semantics/>
- W3C OWL 2 Functional-Style Syntax (Second Edition)
  Recommendation. <https://www.w3.org/TR/owl2-syntax/>
- W3C OWL 2 Primer (Second Edition).
  <https://www.w3.org/TR/owl2-primer/>
