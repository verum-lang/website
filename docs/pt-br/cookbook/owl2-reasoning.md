---
title: "Raciocínio OWL 2 — classificação, consistência, subsunção"
description: "Uma pequena ontologia no estilo Pizza em Verum. Classifique a hierarquia, verifique consistência e consulte subsunção — tudo a partir do mesmo código-fonte que o núcleo confiável reverifica."
locale: "pt-br"
canonicalId: "cookbook/owl2-reasoning"
canonicalSha256: "0278f80774409dc2"
slug: "/pt-br/docs/cookbook/owl2-reasoning"
---

# Raciocínio OWL 2 — ontologia Pizza de ponta a ponta {#owl-2-reasoning-pizza-ontology-end-to-end}

Esta receita apresenta toda a pilha OWL 2 aplicada a uma pequena ontologia
concreta — o equivalente em Verum à Ontologia Pizza de Manchester que
usuários de Protégé / Pellet / HermiT conhecem de materiais de treinamento.
A ontologia cabe em um único arquivo, passa por `verum audit --owl2-classify`
para produzir uma hierarquia de classes e é consumida por `@verify(formal)`
para raciocínio subsequente.

Para o arcabouço subjacente, consulte
**[Verificação → Integração OWL 2](/pt-br/docs/verification/owl2)**;
para a família completa de atributos, consulte
**[stdlib → interoperabilidade de teorias](/pt-br/docs/stdlib/theory-interop)**.

## Início rápido {#quick-start}

Declare classes de domínio anotadas em OWL 2 (`@owl2_class`, `@owl2_subclass_of`) e
execute um predicado de domínio sobre instâncias concretas em `fn main()`:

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

## Resumo de atributos OWL 2 {#owl2-attribute-summary}

| Atributo | Alvo | Significado |
|---|---|---|
| `@owl2_class` | declaração `type` | Declara uma classe nomeada OWL 2 na ontologia |
| `@owl2_subclass_of(Parent)` | declaração `type` | Afirma subsunção de classe (`SubClassOf(Child, Parent)`) |
| `@owl2_disjoint_with([Other, ...])` | declaração `type` | Afirma disjunção mútua (`DisjointClasses`) |
| `@owl2_property(domain = D, range = R, characteristic = [...])` | declaração `fn` | Declara uma propriedade de objeto/dado com domínio, imagem e características algébricas (`Functional`, `InverseFunctional`, `Transitive`, `Symmetric`, …) |
| `@owl2_has_key([...])` | declaração `type` | Declara um axioma de chave OWL 2 que identifica instâncias por valores de propriedade |

## 1. A ontologia {#1-the-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// =================================================================
// Hierarquia de classes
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
// Disjunção
// =================================================================

@owl2_class
@owl2_subclass_of(Pizza)
@owl2_disjoint_with([VegetarianPizza])
public type MeatPizza is { base: Text, toppings: List<Text> };

// =================================================================
// Propriedades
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
// Chave de identificação
// =================================================================

@owl2_class
@owl2_has_key(name)
public type NamedThing is { name: Text };
```

## 2. Executar o classificador {#2-run-the-classifier}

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

O fechamento de ancestrais de `Margherita` inclui `VegetarianPizza` *e*
`CheesyPizza` porque ambas foram declaradas como pais diretos — o
classificador percorre o fechamento transitivo de forma determinística
(ordenação por `BTreeMap` / `BTreeSet` para diffs amigáveis ao CI). Passe
`--format json` para obter saída legível por máquina.

## 3. Verificação de consistência {#3-consistency-check}

Uma violação de disjunção/subclasse ou um ciclo de subclasse faz
`verum audit --owl2-classify` falhar diretamente. Por exemplo, se uma
classe declarar a si mesma tanto como subclasse de `VegetarianPizza` quanto
como disjunta dela:

```verum
@owl2_class
@owl2_subclass_of(VegetarianPizza)
@owl2_disjoint_with([VegetarianPizza])
public type ContradictoryPizza is { base: Text, toppings: List<Text> };
```

…o classificador sinaliza a inconsistência e sai com código diferente de
zero:

```text
warning: 1 disjoint/subclass violation(s) — the ontology is inconsistent:
    · ContradictoryPizza disjoint from VegetarianPizza but ContradictoryPizza ⊑* VegetarianPizza

error: OWL 2 classification graph is inconsistent — 0 cycle(s), 1 disjoint/subclass violation(s).
```

O mesmo passo de grafo verifica cadeias transitivas de subclasse (por
exemplo, `A ⊑ B ⊑ C` em que `A` é disjunta de `C`), bem como ciclos de
subclasse (`A ⊑* A`). Nenhuma verificação em tempo de execução é gerada.

## 4. Consulta de subsunção {#4-subsumption-query}

Como `x is Ident` no Verum é uma correspondência de padrões (de modo que um
identificador não qualificado em um tipo de registro vincula uma variável em vez
de testar a pertinência nominal a uma classe OWL 2), expresse verificações de
classes OWL 2 por meio de predicados explícitos ou variantes de tipos soma:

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

A descarga de `@verify(formal)` consulta os axiomas do arcabouço OWL 2 (a
codificação SMT de `subClassOf` / `disjointClasses`) mais o verificador de
tipos em nível de valor do Verum.

## 5. count_o em um domínio finito {#5-counto-on-a-finite-domain}

Quando o universo é pequeno e explícito, `count_o` executa em tempo de
verificação:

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
exige a testemunha de domínio finito (`pizzas`) no local da chamada — a
Semântica Direta do OWL 2 adota mundo aberto (*open-world*) conforme W3C
§5.6, portanto o Verum não fecha o universo implicitamente para realizar
raciocínio de cardinalidade. Use `assert_finite_domain` do mesmo módulo
quando uma testemunha ausente precisar falhar explicitamente com
`E_OWL2_UNBOUNDED_COUNT`.

Para consultas não limitadas, `count_o_unbounded` retorna `Maybe.None`
com `E_OWL2_UNBOUNDED_COUNT` como diagnóstico — *a menos* que o tipo de
refinamento ao redor carregue um limite explícito de cardinalidade (por
exemplo, `{x : Int | x ≤ K ∧ x = count_o(_, P)}`), caso em que o
verificador despacha para a Busca de Modelos Finitos (*Finite Model Finding*)
SMT e recupera a contagem a partir do modelo finito descoberto. Consulte
[Verificação → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)
para o contrato do despachante e o resultado de quatro variantes
(`Decided` / `BoundExceeded` / `Unsupported` / `Timeout`).

## 6. Ida e volta com Protégé / HermiT / Pellet {#6-round-trip-with-protégé-hermit-pellet}

As declarações `@owl2_*` do projeto são exportadas para OWL 2
Functional-Style Syntax (caminho de saída padrão
`certificates/owl2-fs/export.ofn`; passe `-o` para escolher um caminho de
arquivo):

```bash
verum export --to owl2-fs -o pizza.ofn
```

O arquivo `pizza.ofn` emitido é consumível por Protégé, HermiT, Pellet,
ELK, FaCT++, Konclude — todo raciocinador que fala OWL 2 FS. A importação
de volta é simétrica (o padrão é `<input>.vr`, ou passe `-o`):

```bash
$ verum import --from owl2-fs pizza.ofn
imported → pizza.vr
```

Após reimportar, execute `verum audit --owl2-classify` (opcionalmente com
`--format json`) para verificar se a hierarquia de classificação e as
verificações de consistência coincidem, e `verum audit --framework-axioms`
para enumerar a pegada de dependências `@framework(owl2_fs, ...)` do
projeto.

## 7. Referências cruzadas {#7-cross-references}

- **[Verificação → Integração OWL 2](/pt-br/docs/verification/owl2)** —
  o pacote completo de axiomas de arcabouço + tradução DS2HOL-1.
- **[Verificação → Axiomas de arcabouço](/pt-br/docs/verification/framework-axioms)**
  — o inventário de axiomas de arcabouço da stdlib em
  `core/math/frameworks/` do qual `owl2_fs` participa.
- **[stdlib → interoperabilidade de teorias](/pt-br/docs/stdlib/theory-interop)** —
  a tradução entre arcabouços `bridges/owl2_to_htt.vr`.
- **[Cookbook → Ferramenta CLI](/pt-br/docs/cookbook/cli-tool)** —
  empacotando uma aplicação Verum em um binário CLI.
