---
title: "Razonamiento OWL 2 — clasificación, consistencia y subsunción"
description: "Una pequeña ontología estilo Pizza en Verum. Clasifica la jerarquía, comprueba la consistencia y consulta la subsunción: todo desde el mismo código fuente que el núcleo confiable vuelve a verificar."
locale: "es"
canonicalId: "cookbook/owl2-reasoning"
canonicalSha256: "0278f80774409dc2"
slug: "/es/docs/cookbook/owl2-reasoning"
---

# Razonamiento OWL 2 — ontología Pizza de extremo a extremo {#owl-2-reasoning-pizza-ontology-end-to-end}

Esta receta muestra la pila completa de OWL 2 sobre una pequeña
ontología concreta — el análogo en Verum de la ontología Pizza de
Manchester que los usuarios de Protégé / Pellet / HermiT conocen de sus
materiales de formación. La ontología cabe en un archivo, se ejecuta
mediante `verum audit --owl2-classify` para producir una jerarquía de
clases y se consume mediante `@verify(formal)` para el razonamiento
posterior.

Para el marco subyacente, véase
**[Verificación → Integración OWL 2](/es/docs/verification/owl2)**;
para la familia completa de atributos, véase
**[stdlib → interoperabilidad de teorías](/es/docs/stdlib/theory-interop)**.

## Inicio rápido {#quick-start}

Declara clases de dominio anotadas con OWL 2 (`@owl2_class`, `@owl2_subclass_of`) y
ejecuta un predicado de dominio sobre instancias concretas en `fn main()`:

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

## Resumen de atributos OWL 2 {#owl2-attribute-summary}

| Atributo | Objetivo | Significado |
|---|---|---|
| `@owl2_class` | Declaración `type` | Declara una clase con nombre OWL 2 en la ontología |
| `@owl2_subclass_of(Parent)` | Declaración `type` | Afirma la subsunción de clases (`SubClassOf(Child, Parent)`) |
| `@owl2_disjoint_with([Other, ...])` | Declaración `type` | Afirma la disyunción mutua (`DisjointClasses`) |
| `@owl2_property(domain = D, range = R, characteristic = [...])` | Declaración `fn` | Declara una propiedad de objeto o de datos con dominio, rango y características algebraicas (`Functional`, `InverseFunctional`, `Transitive`, `Symmetric`, …) |
| `@owl2_has_key([...])` | Declaración `type` | Declara un axioma de clave OWL 2 que identifica instancias por valores de propiedades |

## 1. La ontología {#1-the-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// =================================================================
// Jerarquía de clases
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
// Disyunción
// =================================================================

@owl2_class
@owl2_subclass_of(Pizza)
@owl2_disjoint_with([VegetarianPizza])
public type MeatPizza is { base: Text, toppings: List<Text> };

// =================================================================
// Propiedades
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
// Clave de identificación
// =================================================================

@owl2_class
@owl2_has_key(name)
public type NamedThing is { name: Text };
```

## 2. Ejecutar el clasificador {#2-run-the-classifier}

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

El cierre de ancestros de `Margherita` incluye `VegetarianPizza` *y*
`CheesyPizza` porque ambas se declararon como padres directos — el
clasificador recorre el cierre transitivo de forma determinista
(ordenamiento con `BTreeMap` / `BTreeSet` para diffs amigables con CI).
Pasa `--format json` para obtener una salida legible por máquinas.

## 3. Comprobación de consistencia {#3-consistency-check}

Una violación de disyunción/subclase o un ciclo de subclases hace fallar
directamente `verum audit --owl2-classify`. Por ejemplo, si una clase se
declara a la vez subclase de `VegetarianPizza` y disjunta de ella:

```verum
@owl2_class
@owl2_subclass_of(VegetarianPizza)
@owl2_disjoint_with([VegetarianPizza])
public type ContradictoryPizza is { base: Text, toppings: List<Text> };
```

…el clasificador señala la inconsistencia y sale con un código distinto
de cero:

```text
warning: 1 disjoint/subclass violation(s) — the ontology is inconsistent:
    · ContradictoryPizza disjoint from VegetarianPizza but ContradictoryPizza ⊑* VegetarianPizza

error: OWL 2 classification graph is inconsistent — 0 cycle(s), 1 disjoint/subclass violation(s).
```

La misma pasada de grafo comprueba las cadenas transitivas de subclases
(por ejemplo, `A ⊑ B ⊑ C` donde `A` es disjunta de `C`) así como los
ciclos de subclases (`A ⊑* A`). No se genera ninguna comprobación en
tiempo de ejecución.

## 4. Consulta de subsunción {#4-subsumption-query}

Dado que `x is Ident` en Verum es una coincidencia de patrones (por lo que un identificador sin cualificar sobre un tipo de registro enlaza una variable en lugar de comprobar la pertenencia nominal a una clase OWL 2), expresa las comprobaciones de clases OWL 2 mediante predicados explícitos o variantes de tipos suma:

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

La descarga de `@verify(formal)` consulta los axiomas del marco OWL 2
(la codificación SMT de `subClassOf` / `disjointClasses`) más el
comprobador de tipos a nivel de valor de Verum.

## 5. `count_o` sobre un dominio finito {#5-counto-on-a-finite-domain}

Cuando el universo es pequeño y explícito, `count_o` se ejecuta en
tiempo de verificación:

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
exige el testigo de dominio finito (`pizzas`) en el punto de llamada — la
Semántica Directa de OWL 2 es de mundo abierto según W3C §5.6, por lo que
Verum no cierra implícitamente el universo para realizar razonamiento de
cardinalidad. Usa `assert_finite_domain` del mismo módulo cuando la falta
de testigo deba fallar explícitamente con `E_OWL2_UNBOUNDED_COUNT`.

Para consultas no acotadas, `count_o_unbounded` devuelve `Maybe.None`
con `E_OWL2_UNBOUNDED_COUNT` como diagnóstico — *salvo* que el tipo de
refinamiento circundante incluya una cota de cardinalidad explícita
(por ejemplo `{x : Int | x ≤ K ∧ x = count_o(_, P)}`), en cuyo caso el
verificador delega en la búsqueda de modelos finitos de SMT y recupera el
conteo a partir del modelo finito descubierto. Véase
[Verificación → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)
para el contrato del despachador y los cuatro resultados posibles
(`Decided` / `BoundExceeded` / `Unsupported` / `Timeout`).

## 6. Ida y vuelta con Protégé / HermiT / Pellet {#6-round-trip-with-protégé-hermit-pellet}

Las declaraciones `@owl2_*` del proyecto se exportan a OWL 2
Functional-Style Syntax (la ruta de salida predeterminada es
`certificates/owl2-fs/export.ofn`; pasa `-o` para elegir una ruta):

```bash
verum export --to owl2-fs -o pizza.ofn
```

El archivo `pizza.ofn` emitido puede consumirse en Protégé, HermiT,
Pellet, ELK, FaCT++ y Konclude — cualquier razonador que hable OWL 2 FS.
La importación de vuelta es simétrica (por defecto escribe en
`<input>.vr`, o pasa `-o`):

```bash
$ verum import --from owl2-fs pizza.ofn
imported → pizza.vr
```

Tras reimportar, ejecuta `verum audit --owl2-classify` (opcionalmente con
`--format json`) para verificar que la jerarquía de clasificación y las
comprobaciones de consistencia coinciden, y `verum audit
--framework-axioms` para enumerar la huella de dependencias
`@framework(owl2_fs, ...)` del proyecto.

## 7. Referencias cruzadas {#7-cross-references}

- **[Verificación → Integración OWL 2](/es/docs/verification/owl2)** —
  el paquete completo de axiomas de marco + traducción DS2HOL-1.
- **[Verificación → Axiomas de marco](/es/docs/verification/framework-axioms)**
  — el inventario de axiomas de marco de la biblioteca estándar en
  `core/math/frameworks/` en el que participa `owl2_fs`.
- **[stdlib → interoperabilidad de teorías](/es/docs/stdlib/theory-interop)** —
  la traducción entre marcos `bridges/owl2_to_htt.vr`.
- **[Recetario → Herramienta CLI](/es/docs/cookbook/cli-tool)** —
  empaquetar una aplicación Verum en un binario CLI.
