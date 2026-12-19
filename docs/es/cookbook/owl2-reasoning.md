---
title: "Razonamiento OWL 2 — clasificación, consistencia y subsunción"
description: "Una pequeña ontología estilo Pizza en Verum. Clasifica la jerarquía, comprueba la consistencia y consulta la subsunción: todo desde el mismo código fuente que el núcleo confiable vuelve a verificar."
locale: "es"
canonicalId: "cookbook/owl2-reasoning"
canonicalSha256: "257f3de6b609f8f5"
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
public fn has_topping(p: Pizza, t: Topping) -> Bool { ... }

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
$ verum audit --owl2-classify
        --> Computing OWL 2 classification hierarchy

  ▸ Classes (with full ancestor closure)
    · Food
    · Pizza            ⊑ Food
    · VegetarianPizza  ⊑ Pizza, Food
    · CheesyPizza      ⊑ Pizza, Food
    · Margherita       ⊑ VegetarianPizza, CheesyPizza, Pizza, Food
    · MeatPizza        ⊑ Pizza, Food
    · Topping
    · VegetarianTopping ⊑ Topping
    · MeatTopping      ⊑ Topping
    · NamedThing       (key: [name])

  ▸ Disjointness pairs
    · MeatPizza        ⊥ VegetarianPizza
    · MeatTopping      ⊥ VegetarianTopping

  ▸ Object properties
    · has_topping  Pizza → Topping  [InverseFunctional]

  10 classes  ·  1 property  ·  2 disjointness pairs
  graph audit: load-bearing
```

El cierre de ancestros de `Margherita` incluye `VegetarianPizza` *y*
`CheesyPizza` porque ambas se declararon como padres directos — el
clasificador recorre el cierre transitivo de forma determinista
(ordenamiento con `BTreeSet` para diffs amigables con CI).

## 3. Comprobación de consistencia {#3-consistency-check}

Una violación de consistencia aflora en tiempo de compilación. Si
añadimos:

```verum
@owl2_class
@owl2_subclass_of(MeatPizza)
@owl2_subclass_of(VegetarianPizza)
public type Paradox is { ... };
```

…la auditoría informa:

```text
error[ATS-V-AP-023]: framework-axiom collision
  --> Paradox.vr:1
   |
   | Paradox is declared as subclass of both MeatPizza and
   | VegetarianPizza, which are explicitly Disjoint.
   | The class extension would be empty under any model that
   | satisfies the disjointness assertion, contradicting the
   | implicit non-emptiness of any declared class.
   |
help: drop one of the parent declarations or remove the
      DisjointClasses assertion if both pizza kinds are
      meant to overlap.
```

La violación es detectada por [`AP-023
FoundationForgery`](/es/docs/architecture-types/anti-patterns/articulation#ap-023);
no se genera ninguna comprobación en tiempo de ejecución.

## 4. Consulta de subsunción {#4-subsumption-query}

```verum
@verify(formal)
public fn is_vegetarian(p: Pizza) -> Bool
    where ensures (result == true => p is VegetarianPizza)
{
    p is VegetarianPizza
}
```

La descarga de `@verify(formal)` consulta los axiomas del marco OWL 2
(la codificación SMT de `subClassOf` / `disjointClasses`) más el
comprobador de tipos a nivel de valor de Verum. La poscondición `result ==
true => p is VegetarianPizza` es admitida por la capa SMT porque
`VegetarianPizza ⊏ Pizza` está en el paquete de axiomas del marco — la
prueba consiste en dos líneas de consulta en la jerarquía de clases.

## 5. `count_o` sobre un dominio finito {#5-counto-on-a-finite-domain}

Cuando el universo es pequeño y explícito, `count_o` se ejecuta en
tiempo de verificación:

```verum
mount core.math.frameworks.owl2_fs.count;

let pizzas: List<Pizza> = [margherita, four_cheese, pepperoni];

let veg_count: Int = count_o(pizzas, |p| p is VegetarianPizza);
// → 2 (margherita + four_cheese)
```

El testigo (`pizzas`) es obligatorio en el punto de llamada — la
Semántica Directa de OWL 2 es de mundo abierto según W3C §5.6, por lo
que Verum no cierra implícitamente el universo para realizar
razonamiento de cardinalidad.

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

El mismo código fuente se exporta a OWL 2 Functional-Style Syntax:

```bash
$ verum export --to owl2-fs pizza.vr
exported → pizza.ofn
```

El archivo `pizza.ofn` emitido puede consumirse en Protégé, HermiT,
Pellet, ELK, FaCT++ y Konclude — cualquier razonador que hable OWL 2 FS.
La importación de vuelta es simétrica:

```bash
$ verum import --from owl2-fs pizza.ofn
imported → pizza.vr
```

La identidad de ida y vuelta se verifica en tiempo de auditoría mediante
`verum audit --round-trip --by-lineage owl2_fs`. Un ciclo de ida y
vuelta fiel es la premisa de solidez para el acuerdo de inferencia entre
herramientas; la crónica de auditoría registra el veredicto por cada
ontología.

## 7. Referencias cruzadas {#7-cross-references}

- **[Verificación → Integración OWL 2](/es/docs/verification/owl2)** —
  el paquete completo de axiomas de marco + traducción DS2HOL-1.
- **[Verificación → Axiomas de marco](/es/docs/verification/framework-axioms)**
  — el inventario de 11 paquetes / 71 axiomas en el que participa `owl2_fs`.
- **[stdlib → interoperabilidad de teorías](/es/docs/stdlib/theory-interop)** —
  la traducción entre marcos `bridges/owl2_to_htt.vr`.
- **[ATS-V → AP-023 FoundationForgery](/es/docs/architecture-types/anti-patterns/articulation#ap-023)**
  — la violación de consistencia que demuestra esta receta.
- **[Recetario → Herramienta CLI](/es/docs/cookbook/cli-tool)** —
  empaquetar una aplicación Verum en un binario CLI.
