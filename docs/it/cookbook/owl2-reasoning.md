---
title: Ragionamento OWL 2 — classificazione, coerenza, sussunzione
description: Una piccola ontologia in stile Pizza in Verum. Classificare la gerarchia, verificare la coerenza, interrogare la sussunzione — tutto dalla stessa sorgente riverificata dal kernel fidato.
locale: "it"
canonicalId: "cookbook/owl2-reasoning"
canonicalSha256: "0278f80774409dc2"
slug: "/it/docs/cookbook/owl2-reasoning"
---

# Ragionamento OWL 2 — ontologia Pizza end-to-end {#owl-2-reasoning-pizza-ontology-end-to-end}

Questa ricetta mostra l'intero stack OWL 2 applicato a una piccola ontologia
concreta — l'analogo Verum della Manchester Pizza Ontology che gli utenti di
Protégé / Pellet / HermiT conoscono dai materiali di formazione. L'ontologia
sta in un unico file, viene elaborata tramite `verum audit --owl2-classify` per
produrre una gerarchia di classi ed è consumata da `@verify(formal)` per il
ragionamento a valle.

Per il framework sottostante consulta
**[Verifica → Integrazione OWL 2](/it/docs/verification/owl2)**;
per la famiglia completa degli attributi consulta
**[stdlib → interoperabilità tra teorie](/it/docs/stdlib/theory-interop)**.

## Avvio rapido {#quick-start}

Dichiara classi di dominio annotate OWL 2 (`@owl2_class`, `@owl2_subclass_of`)
ed esegui un predicato di dominio su istanze concrete in `fn main()`:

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

## Riepilogo degli attributi OWL 2 {#owl2-attribute-summary}

| Attributo | Target | Significato |
|---|---|---|
| `@owl2_class` | Dichiarazione `type` | Dichiara una classe nominata OWL 2 nell'ontologia |
| `@owl2_subclass_of(Parent)` | Dichiarazione `type` | Afferma la sussunzione di classe (`SubClassOf(Child, Parent)`) |
| `@owl2_disjoint_with([Other, ...])` | Dichiarazione `type` | Afferma la disgiunzione reciproca (`DisjointClasses`) |
| `@owl2_property(domain = D, range = R, characteristic = [...])` | Dichiarazione `fn` | Dichiara una proprietà oggetto/dati con dominio, codominio e caratteristiche algebriche (`Functional`, `InverseFunctional`, `Transitive`, `Symmetric`, …) |
| `@owl2_has_key([...])` | Dichiarazione `type` | Dichiara un assioma chiave OWL 2 che identifica le istanze mediante i valori delle proprietà |

## 1. L'ontologia {#1-the-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// =================================================================
// Gerarchia delle classi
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
// Disgiunzione
// =================================================================

@owl2_class
@owl2_subclass_of(Pizza)
@owl2_disjoint_with([VegetarianPizza])
public type MeatPizza is { base: Text, toppings: List<Text> };

// =================================================================
// Proprietà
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
// Chiave di identificazione
// =================================================================

@owl2_class
@owl2_has_key(name)
public type NamedThing is { name: Text };
```

## 2. Eseguire il classificatore {#2-run-the-classifier}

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

La chiusura degli antenati di `Margherita` include sia `VegetarianPizza` *sia*
`CheesyPizza` perché entrambe sono state dichiarate come genitori diretti — il
classificatore percorre la chiusura transitiva in modo deterministico
(ordinamento `BTreeMap` / `BTreeSet` per diff compatibili con la CI). Passa
`--format json` per ottenere un output leggibile dalle macchine.

## 3. Verifica di coerenza {#3-consistency-check}

Una violazione di disgiunzione/sottoclasse o un ciclo di sottoclassi fa fallire
direttamente `verum audit --owl2-classify`. Ad esempio, se una classe si
dichiara contemporaneamente sottoclasse di `VegetarianPizza` e disgiunta da essa:

```verum
@owl2_class
@owl2_subclass_of(VegetarianPizza)
@owl2_disjoint_with([VegetarianPizza])
public type ContradictoryPizza is { base: Text, toppings: List<Text> };
```

…il classificatore segnala l'incoerenza ed esce con codice non nullo:

```text
warning: 1 disjoint/subclass violation(s) — the ontology is inconsistent:
    · ContradictoryPizza disjoint from VegetarianPizza but ContradictoryPizza ⊑* VegetarianPizza

error: OWL 2 classification graph is inconsistent — 0 cycle(s), 1 disjoint/subclass violation(s).
```

Lo stesso passaggio sul grafo controlla le catene transitive di sottoclassi
(per esempio, `A ⊑ B ⊑ C` dove `A` è disgiunta da `C`) così come i cicli di
sottoclassi (`A ⊑* A`). Non viene generato alcun controllo a runtime.

## 4. Query di sussunzione {#4-subsumption-query}

Poiché `x is Ident` in Verum è un pattern match (per cui un identificatore non
qualificato su un tipo record lega una variabile anziché verificare
l'appartenenza nominale a una classe OWL 2), esprimi i controlli di classe OWL 2
tramite predicati espliciti o varianti di tipi somma:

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

La dimostrazione `@verify(formal)` consulta gli assiomi del framework OWL 2
(la codifica SMT di `subClassOf` / `disjointClasses`) insieme al type checker
a livello di valore di Verum.

## 5. count_o su un dominio finito {#5-counto-on-a-finite-domain}

Quando l'universo è piccolo ed esplicito, `count_o` viene eseguito in fase di
verifica:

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

`count_o<I: Individual>(domain: List<I>, pred: fn(I) -> Bool) -> Int`
richiede il testimone di dominio finito (`pizzas`) al punto di chiamata — la
Semantica Diretta di OWL 2 è open-world secondo W3C §5.6, quindi Verum non
chiude implicitamente l'universo per eseguire ragionamenti di cardinalità. Usa
`assert_finite_domain` dallo stesso modulo quando un testimone mancante deve
fallire in modo esplicito con `E_OWL2_UNBOUNDED_COUNT`.

Per le query non limitate `count_o_unbounded` restituisce `Maybe.None` con
`E_OWL2_UNBOUNDED_COUNT` come diagnostica — *a meno che* il tipo di
raffinamento circostante non porti un limite esplicito di cardinalità (es.
`{x : Int | x ≤ K ∧ x = count_o(_, P)}`), nel qual caso il verificatore
instrada la richiesta a SMT Finite Model Finding e recupera il conteggio dal
modello finito trovato. Vedi
[Verifica → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)
per il contratto del dispatcher e i quattro possibili esiti
(`Decided` / `BoundExceeded` / `Unsupported` / `Timeout`).

## 6. Round-trip con Protégé / HermiT / Pellet {#6-round-trip-with-protégé-hermit-pellet}

Le dichiarazioni `@owl2_*` del progetto si esportano in OWL 2 Functional-Style
Syntax (il percorso di output predefinito è `certificates/owl2-fs/export.ofn`;
passa `-o` per scegliere un percorso file):

```bash
verum export --to owl2-fs -o pizza.ofn
```

Il file `pizza.ofn` generato è utilizzabile da Protégé, HermiT, Pellet, ELK,
FaCT++, Konclude — qualsiasi ragionatore compatibile con OWL 2 FS.
La reimportazione è simmetrica (il file predefinito è `<input>.vr`, oppure
passa `-o`):

```bash
$ verum import --from owl2-fs pizza.ofn
imported → pizza.vr
```

Dopo la reimportazione, esegui `verum audit --owl2-classify` (opzionalmente con
`--format json`) per verificare che la gerarchia di classificazione e i
controlli di coerenza corrispondano, e `verum audit --framework-axioms` per
elencare l'impronta delle dipendenze `@framework(owl2_fs, ...)` del progetto.

## 7. Riferimenti incrociati {#7-cross-references}

- **[Verifica → Integrazione OWL 2](/it/docs/verification/owl2)** —
  il pacchetto completo degli assiomi del framework + la traduzione DS2HOL-1.
- **[Verifica → Assiomi del framework](/it/docs/verification/framework-axioms)**
  — l'inventario degli assiomi di framework nella stdlib sotto
  `core/math/frameworks/` a cui partecipa `owl2_fs`.
- **[stdlib → interoperabilità tra teorie](/it/docs/stdlib/theory-interop)** —
  la traduzione cross-framework `bridges/owl2_to_htt.vr`.
- **[Ricettario → Strumento CLI](/it/docs/cookbook/cli-tool)** — impacchettare
  un'app Verum in un binario CLI.
