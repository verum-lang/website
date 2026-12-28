---
title: "OWL 2 akıl yürütme — sınıflandırma, tutarlılık, kapsama"
description: "Verum'da küçük bir Pizza tarzı ontoloji. Hiyerarşiyi sınıflandırın, tutarlılığı denetleyin, kapsamayı sorgulayın — tümü güvenilir çekirdeğin yeniden denetlediği aynı kaynaktan."
locale: "tr"
canonicalId: "cookbook/owl2-reasoning"
canonicalSha256: "0278f80774409dc2"
slug: "/tr/docs/cookbook/owl2-reasoning"
---

# OWL 2 akıl yürütme — baştan sona Pizza ontolojisi {#owl-2-reasoning-pizza-ontology-end-to-end}

Bu tarif, küçük ve somut bir ontoloji üzerinde tam OWL 2 yığınını gösterir —
Protégé / Pellet / HermiT kullanıcılarının eğitim materyallerinden tanıdığı
Manchester Pizza Ontolojisi'nin Verum'daki karşılığı. Ontoloji tek bir
dosyaya sığar, sınıf hiyerarşisi üretmek için `verum audit --owl2-classify`
üzerinden çalışır ve aşağı akış akıl yürütmesi için `@verify(formal)`
tarafından tüketilir.

Altta yatan çerçeve için bkz.
**[Doğrulama → OWL 2 entegrasyonu](/tr/docs/verification/owl2)**;
tüm öznitelik ailesi için bkz.
**[stdlib → teori birlikte çalışabilirliği](/tr/docs/stdlib/theory-interop)**.

## Hızlı Başlangıç {#quick-start}

OWL 2 ek açıklamalı alan sınıfları (`@owl2_class`, `@owl2_subclass_of`) bildirin ve
`fn main()` içinde somut örnekler üzerinde bir alan yüklemi çalıştırın:

```verum
@owl2_class
type FoodItem is { name: Text };

@owl2_class
@owl2_subclass_of(FoodItem)
type PizzaItem is { base: Text, toppings: List<Text> };

@owl2_class
type ToppingItem is { name: Text };

fn has_topping(p: &PizzaItem, t: &ToppingItem) -> Bool {
    p.toppings.contains(&t.name)
}

fn main() {
    let margherita = PizzaItem {
        base: "thin",
        toppings: List.from(["tomato", "mozzarella", "basil"]),
    };
    let basil = ToppingItem { name: "basil" };
    let anchovy = ToppingItem { name: "anchovy" };
    assert(has_topping(&margherita, &basil));
    assert(!has_topping(&margherita, &anchovy));
    print(f"owl2 ok: base={margherita.base}");
}
```

## OWL 2 öznitelik özeti {#owl2-attribute-summary}

| Öznitelik | Hedef | Anlamı |
|---|---|---|
| `@owl2_class` | `type` bildirimi | Ontolojide adlandırılmış bir OWL 2 sınıfı bildirir |
| `@owl2_subclass_of(Parent)` | `type` bildirimi | Sınıf kapsamasını (`SubClassOf(Child, Parent)`) öne sürer |
| `@owl2_disjoint_with([Other, ...])` | `type` bildirimi | Karşılıklı ayrıklığı (`DisjointClasses`) öne sürer |
| `@owl2_property(domain = D, range = R, characteristic = [...])` | `fn` bildirimi | Alan (domain), değer kümesi (range) ve cebirsel özelliklerle (`Functional`, `InverseFunctional`, `Transitive`, `Symmetric`, …) bir nesne/veri özelliği bildirir |
| `@owl2_has_key([...])` | `type` bildirimi | Örnekleri özellik değerleriyle tanımlayan bir OWL 2 anahtar aksiyomu bildirir |

## 1. Ontoloji {#1-the-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// =================================================================
// Sınıf hiyerarşisi
// =================================================================

@owl2_class
public type Food is { name: Text };

@owl2_class
@owl2_subclass_of(Food)
public type Pizza is { base: Text, toppings: List<Text> };

@owl2_class
@owl2_subclass_of(Pizza)
public type VegetarianPizza is { base: Text, toppings: List<Text> };

@owl2_class
@owl2_subclass_of(Pizza)
public type CheesyPizza is { base: Text, toppings: List<Text> };

@owl2_class
@owl2_subclass_of(VegetarianPizza)
@owl2_subclass_of(CheesyPizza)
public type Margherita is { base: Text, toppings: List<Text> };

// =================================================================
// Ayrıklık
// =================================================================

@owl2_class
@owl2_subclass_of(Pizza)
@owl2_disjoint_with([VegetarianPizza])
public type MeatPizza is { base: Text, toppings: List<Text> };

// =================================================================
// Özellikler
// =================================================================

@owl2_property(domain = Pizza, range = Topping,
               characteristic = [InverseFunctional])
public fn has_topping(p: Pizza, t: Topping) -> Bool {
    p.toppings.contains(&t.name)
}

@owl2_class
public type Topping is { name: Text };

@owl2_class
@owl2_subclass_of(Topping)
public type VegetarianTopping is { name: Text };

@owl2_class
@owl2_subclass_of(Topping)
@owl2_disjoint_with([VegetarianTopping])
public type MeatTopping is { name: Text };

// =================================================================
// Tanımlama anahtarı
// =================================================================

@owl2_class
@owl2_has_key(name)
public type NamedThing is { name: Text };
```

## 2. Sınıflandırıcıyı çalıştırma {#2-run-the-classifier}

```bash
verum audit --owl2-classify
```

```text
OWL 2 classification hierarchy
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 10 class(es) and 1 property(ies).

  ▸ Classes (with full ancestor closure)
    · CheesyPizza  ⊑ Food, Pizza  — src/pizza.vr
    · Food  — src/pizza.vr
    · Margherita  ⊑ CheesyPizza, Food, Pizza, VegetarianPizza  — src/pizza.vr
    · MeatPizza  ⊑ Food, Pizza  — src/pizza.vr
    · MeatTopping  ⊑ Topping  — src/pizza.vr
    · NamedThing  HasKey=(name)  — src/pizza.vr
    · Pizza  ⊑ Food  — src/pizza.vr
    · Topping  — src/pizza.vr
    · VegetarianPizza  ⊑ Food, Pizza  — src/pizza.vr
    · VegetarianTopping  ⊑ Topping  — src/pizza.vr

  ▸ Properties
    · has_topping: Pizza → Topping  [InverseFunctional]  — src/pizza.vr
```

`Margherita` sınıfının ata kapanımı hem `VegetarianPizza` *hem de*
`CheesyPizza` sınıflarını içerir çünkü her ikisi de doğrudan üst sınıf
olarak bildirilmiştir — sınıflandırıcı geçişli kapanımı deterministik
biçimde yürür (CI dostu farklar için `BTreeMap` / `BTreeSet` sıralaması).
Makine tarafından okunabilir çıktı için `--format json` geçirin.

## 3. Tutarlılık denetimi {#3-consistency-check}

Bir ayrıklık/alt sınıf ihlali veya alt sınıf döngüsü doğrudan `verum audit
--owl2-classify` komutunun başarısız olmasına yol açar. Örneğin bir sınıf
kendisini hem `VegetarianPizza` alt sınıfı hem de ondan ayrık olarak
bildirirse:

```verum
@owl2_class
@owl2_subclass_of(VegetarianPizza)
@owl2_disjoint_with([VegetarianPizza])
public type ContradictoryPizza is { base: Text, toppings: List<Text> };
```

…sınıflandırıcı tutarsızlığı işaretler ve sıfır olmayan bir çıkış koduyla çıkar:

```text
warning: 1 disjoint/subclass violation(s) — the ontology is inconsistent:
    · ContradictoryPizza disjoint from VegetarianPizza but ContradictoryPizza ⊑* VegetarianPizza

error: OWL 2 classification graph is inconsistent — 0 cycle(s), 1 disjoint/subclass violation(s).
```

Aynı çizge geçişi geçişli alt sınıf zincirlerini (örneğin `A` sınıfının
`C` ile ayrık olduğu `A ⊑ B ⊑ C` durumu) ve alt sınıf döngülerini
(`A ⊑* A`) denetler. Hiçbir çalışma zamanı denetimi üretilmez.

## 4. Kapsama sorgusu {#4-subsumption-query}

Verum'da `x is Ident` bir örüntü eşlemesi olduğundan (dolayısıyla bir kayıt
türü üzerindeki nitelenmemiş bir tanımlayıcı, nominal OWL 2 sınıf üyeliğini
test etmek yerine bir değişken bağlar), OWL 2 sınıf denetimlerini açık
yüklemler veya toplam-tür (sum-type) varyantları aracılığıyla ifade edin:

```verum
pure fn has_only_veg_toppings(p: &Pizza) -> Bool {
    !p.toppings.iter().any(|t| *t == "pepperoni" || *t == "ham")
}

@verify(formal)
public fn is_vegetarian(p: Pizza) -> Bool
    where ensures (result == has_only_veg_toppings(&p))
{
    has_only_veg_toppings(&p)
}
```

`@verify(formal)` doğrulaması, OWL 2 çerçeve aksiyomlarına (`subClassOf` /
`disjointClasses` SMT kodlaması) ek olarak Verum'un değer düzeyi tür
denetleyicisine danışır.

## 5. Sonlu bir tanım kümesinde `count_o` {#5-counto-on-a-finite-domain}

Evren küçük ve açık olduğunda `count_o` doğrulama zamanında çalışır:

```verum
mount core.math.frameworks.owl2_fs.count.{count_o};
mount core.math.frameworks.owl2_fs.types.{Individual};

implement Individual for Pizza {
    fn is_named(self) -> Bool { true }
}

let pizzas: List<Pizza> = [margherita, four_cheese, pepperoni];

let veg_count: Int = count_o(pizzas, |p| has_only_veg_toppings(&p));
// → 2 (margherita + four_cheese)
```

`count_o<I: Individual>(domain: List<I>, pred: fn(I) -> Bool) -> Int`,
çağrı noktasında sonlu tanım kümesi tanığını (`pizzas`) gerektirir — OWL 2
Doğrudan Anlambilimi W3C §5.6 uyarınca açık dünyalıdır, bu nedenle Verum
niceliksel akıl yürütme yapmak için evreni örtük olarak kapatmaz. Eksik bir
tanığın `E_OWL2_UNBOUNDED_COUNT` ile yüksek sesle başarısız olması
gerektiğinde aynı modülden `assert_finite_domain` kullanın.

Sınırsız sorgular için `count_o_unbounded`, tanılama olarak
`E_OWL2_UNBOUNDED_COUNT` ile `Maybe.None` döndürür — *ancak* çevreleyen
iyileştirme türü açık bir nicelik sınırı taşıyorsa (ör.
`{x : Int | x ≤ K ∧ x = count_o(_, P)}`), doğrulayıcı SMT Sonlu Model
Bulma'ya (Finite Model Finding) sevk eder ve bulunan sonlu modelden
sayıyı geri alır. Sevk sözleşmesi ve dört varyantlı sonuç (`Decided` /
`BoundExceeded` / `Unsupported` / `Timeout`) için
[Doğrulama → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)
bölümüne bakın.

## 6. Protégé / HermiT / Pellet ile gidiş-dönüş (round-trip) {#6-round-trip-with-protégé-hermit-pellet}

Projenin `@owl2_*` bildirimleri OWL 2 Functional-Style Syntax biçimine
dışa aktarılır (varsayılan çıktı yolu `certificates/owl2-fs/export.ofn`;
bir dosya yolu seçmek için `-o` geçirin):

```bash
verum export --to owl2-fs -o pizza.ofn
```

Üretilen `pizza.ofn` dosyası Protégé, HermiT, Pellet, ELK, FaCT++, Konclude
— yani OWL 2 FS konuşan her akıl yürütücü — tarafından tüketilebilir.
Geri içe aktarma simetriktir (varsayılan `<input>.vr` veya `-o` geçirin):

```bash
$ verum import --from owl2-fs pizza.ofn
imported → pizza.vr
```

Yeniden içe aktardıktan sonra sınıflandırma hiyerarşisinin ve tutarlılık
denetimlerinin eşleştiğini doğrulamak için `verum audit --owl2-classify`
(isteğe bağlı olarak `--format json` ile) ve projenin
`@framework(owl2_fs, ...)` bağımlılık ayak izini listelemek için
`verum audit --framework-axioms` çalıştırın.

## 7. Çapraz başvurular {#7-cross-references}

- **[Doğrulama → OWL 2 entegrasyonu](/tr/docs/verification/owl2)** —
  tam çerçeve-aksiyom paketi + DS2HOL-1 çevirisi.
- **[Doğrulama → çerçeve aksiyomları](/tr/docs/verification/framework-axioms)**
  — `owl2_fs` modülünün katıldığı `core/math/frameworks/` altındaki stdlib
  çerçeve-aksiyom envanteri.
- **[stdlib → teori birlikte çalışabilirliği](/tr/docs/stdlib/theory-interop)** —
  `bridges/owl2_to_htt.vr` çerçeveler arası çevirisi.
- **[Tarif Kitabı → CLI aracı](/tr/docs/cookbook/cli-tool)** — bir Verum
  uygulamasını CLI ikilisine sarma.
