---
sidebar_position: 8
title: Tipos de Dados Algébricos
description: "Documentação do Verum: Tipos de Dados Algébricos."
locale: "pt-br"
canonicalId: "verification/adt-encoding"
canonicalSha256: "24bfc98ec70b2be0"
slug: "/pt-br/docs/verification/adt-encoding"
---

# Tipos de Dados Algébricos {#algebraic-data-types}

A camada de verificação do Verum codifica tipos variantes declarados
(`type T is A | B | C;`) com duas famílias complementares de axiomas
SMT: **disjunção par a par** e **exaustividade**. Juntas,
elas fornecem à camada SMT informações completas sobre os habitantes do
gênero da variante sem introduzir um tipo de dado ADT dedicado ao
contexto do solucionador — a codificação apoia-se inteiramente em constantes
inteiras não interpretadas, mantendo toda consulta SMT em uma combinação de teorias
com a qual os backends lidam bem.

Esta página descreve a codificação, as afirmações que ela suporta e os
axiomas que o verificador emite em seu nome.

## Início rápido {#quick-start}

Defina um tipo soma (`Shape`) e uma correspondência exaustiva pura (`shape_weight`) cujos
construtores e projeções se traduzem de forma limpa para tipos de dados algébricos SMT:

```verum
type Shape is Circle(Int) | Rect(Int, Int);

pure fn shape_weight(s: &Shape) -> Int {
    match s {
        Shape.Circle(r) => r * r,
        Shape.Rect(w, h) => w * h,
    }
}

fn main() {
    let c = Shape.Circle(5);
    let r = Shape.Rect(4, 6);
    assert_eq(shape_weight(&c), 25);
    assert_eq(shape_weight(&r), 24);
    print(f"adt-encoding ok: c={shape_weight(&c)}, r={shape_weight(&r)}");
}
```

## O contrato de codificação {#the-encoding-contract}

Para cada declaração de variante no escopo de módulo

```verum
public type Color is Red | Green | Blue;
```

o verificador emite — antes de verificar qualquer teorema no módulo —
duas famílias de fatos:

### 1. Disjunção par a par {#1-pairwise-disjointness}

Um axioma por par distinto de construtores:

```
Color.Red   != Color.Green
Color.Red   != Color.Blue
Color.Green != Color.Blue
```

*N* construtores geram *N·(N−1)/2* axiomas. Eles são afirmados no
solucionador em `ProofSearchEngine::try_smt_discharge` juntamente com
cláusulas `requires` em nível de usuário e invariantes da biblioteca padrão.

### 2. Exaustividade {#2-exhaustiveness}

Para cada parâmetro de teorema `p: Color`, a hipótese

```
p == Color.Red || p == Color.Green || p == Color.Blue
```

é adicionada ao conjunto de hipóteses da obrigação antes de o objetivo ser
enviado ao solucionador. Combinado com a disjunção par a par, isso
significa que o solucionador sabe que:

* `p` assume exatamente um dos valores de construtor declarados, e
* esses valores são mutuamente distintos.

A exaustividade é emitida por parâmetro — parâmetros
tipados com tipos não variantes não recebem nada adicional.

## O que você pode provar {#what-you-can-prove}

A codificação suporta toda afirmação expressável sobre variantes
nulárias (enums):

### Reflexividade e identidade {#reflexivity-and-identity}

```verum
theorem ctor_reflex(): Color.Red == Color.Red { proof by auto }
```

### Distinção {#distinctness}

```verum
theorem red_ne_green(): Color.Red != Color.Green { proof by auto }
```

Usa um axioma de disjunção.

### Exaustividade {#exhaustiveness}

```verum
theorem color_enum(c: Color):
    c == Color.Red || c == Color.Green || c == Color.Blue
{ proof by auto }
```

Usa a hipótese de exaustividade para `c`.

### Eliminação de casos baseada em negação {#negation-based-case-elimination}

```verum
theorem non_red_implies(c: Color) requires c != Color.Red:
    c == Color.Green || c == Color.Blue
{ proof by auto }
```

Deriva da exaustividade somada ao `requires`.

### Casamento de padrões sobre variantes {#pattern-matching-over-variants}

```verum
fn color_to_int(c: Color) -> Int
    ensures result == 1 || result == 2 || result == 3
{
    match c {
        Color.Red => 1,
        Color.Green => 2,
        Color.Blue => 3,
    }
}
```

O tradutor de `match` rebaixa para uma cadeia `ite` usando os
axiomas de disjunção para propagar a identidade do construtor por
cada ramo.

## Escopo e limites {#scope-and-limits}

**Dentro do escopo** (automação completa):

* Variantes nulárias — `type T is A | B | C;` sem carga útil.
* Afirmações de igualdade / distinção par a par.
* Afirmações de exaustividade sobre construtores declarados.
* Expressões `match` com discriminadores literais ou de referência a
  construtor.
* Combinações dos itens acima — cadeias de `requires`/`ensures`,
  conjunções, disjunções, implicações.

**Limitações atuais** (não tratadas pela codificação de construtores nulários):

* Variantes com argumentos de carga útil — `Maybe.Some(T)`, `Cons(T, List<T>)`.
  A codificação atual consegue afirmar `Maybe.None != Maybe.Some` porque as
  referências de construtor são símbolos SMT distintos, mas não consegue
  decompor um termo `Maybe.Some(v)` e raciocinar sobre `v`.
* Igualdade estrutural módulo argumentos de construtor — dois
  termos `Cons(1, [2,3])` sendo iguais porque seus componentes
  são.
* Princípios de recursão indutiva — `∀c: T. P(c)` reduzido a
  raciocínio caso a caso.

Para essas afirmações, use a estratégia `@verify(certified)` ou um
corpo `proof by induction` com corpos de caso explícitos; a
camada subjacente do solucionador tem suporte nativo a tipos de dados ADT
(ativado pelo caminho SyGuS em `@verify(synthesize)`). O Verum
também emite tipos de dados SMT reais para `Type::Variant` por meio do tradutor
de tipos — cada variante torna-se um construtor com
campos tipados pela carga útil, e tipos variantes estruturalmente idênticos
são armazenados em cache sob o mesmo gênero.

## Como o registro é populado {#how-the-registry-is-populated}

No início de cada passagem de verificação de prova,
`proof_verification::variants::ProofVariants::collect` percorre declarações
`ItemKind::Type` locais e montadas publicamente com um corpo
`TypeDeclBody::Variant`, e então `ProofVariants::register_theorems`
popula o `ProofSearchEngine`:

1. **Variantes nulárias finitas locais** (`FiniteVariant::from_declaration`
   com `constructors.len() > 1`) são registradas via
   `engine.register_local_variant(finite)`, fornecendo disjunção entre
   pares de construtores e exaustividade fechada em todo contexto de
   solucionador `try_smt_discharge`.
2. **Outros tipos variantes** são registrados via
   `engine.register_variant_type(name, constructors)` e consultados pela
   passagem de elaboração de hipóteses quando um parâmetro de teorema é
   tipado como uma variante.

Nenhuma codificação fixa da biblioteca padrão — o mesmo maquinário aplica-se
indistintamente a tipos definidos pelo usuário, tipos da biblioteca padrão
(`Maybe`, `Result`) e tipos de corpus externos.

## Solidez {#soundness}

A codificação é conservadora por construção:

* Axiomas de disjunção afirmam `T.A != T.B` — isso é sólido para
  qualquer interpretação que use valores distintos para construtores
  sintáticos distintos, que é a semântica declarada da linguagem.
* Axiomas de exaustividade afirmam uma disjunção sobre os construtores
  declarados — sólido para qualquer tipo variante fechado. O Verum não
  possui variantes abertas/extensíveis nesta camada.
* Afirmações falsas falham:
  `theorem missing_blue(c: Color): c == Color.Red || c == Color.Green { proof by auto }`
  (omitindo `Color.Blue`) relata corretamente um contraexemplo `c = Color.Blue`.

Testes de regressão de solidez de teorema falso verificam que omitir
qualquer construtor declarado faz com que a obrigação seja rejeitada com a
variante ausente como contraexemplo.

## Ponteiros de implementação {#implementation-pointers}

* Módulo `proof_verification::variants` (`crates/verum_compiler/src/phases/proof_verification/variants.rs`):
  * `ProofVariants::collect(module, mounted)` — coleta declarações variantes locais e montadas.
  * `ProofVariants::register_theorems(engine)` — registra variantes locais finitas e tipos variantes no motor de busca de provas.
  * `ProofVariants::register_reflection(registry)` — registra nomes de tipos variantes para reflexão de refinamento.
* Módulo `proof_search`:
  * `ProofSearchEngine::register_local_variant` — registro de disjunção e exaustividade de variantes finitas.
  * `ProofSearchEngine::register_variant_type` — registro de variantes.
  * `try_smt_discharge` — local de afirmação.
* Módulo `translate`:
  * O ramo de acesso a campo desambigua `Type.Variant` (receptor
    em maiúscula) do acesso a campo de registro, de modo que ambos os lados de
    `c == Color.Red` denotem o mesmo símbolo SMT.

## Leitura complementar {#further-reading}

* [Roteamento SMT](smt-routing.md) — como adaptadores de solucionador são despachados.
* [Reflexão de refinamento](refinement-reflection.md) — desdobramento de funções
  de usuário no nível do solucionador.
* [Provas](proofs.md) — superfície de táticas e formas de corpo de prova.
