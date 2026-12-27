---
sidebar_position: 22
title: Catálogo cúbico / HoTT
description: "Documentação do Verum: Catálogo cúbico / HoTT."
locale: "pt-br"
canonicalId: "tooling/cubical"
canonicalSha256: "cd155daaf509088e"
slug: "/pt-br/docs/tooling/cubical"
---

# `verum cubical` — Teoria de tipos cúbica + catálogo de primitivas HoTT {#verum-cubical-cubical-type-theory-hott-primitive-catalogue}

O Verum é neutro em relação a fundamentos: lógica clássica, teoria de tipos cúbica
e HoTT coexistem sob alternâncias por corpus. Esta página aborda
o **inventário tipado de primitivas** da camada cúbica / HoTT —
os blocos de construção que o núcleo verifica e que as provas citam
quando precisam de indução de caminhos, transporte, colagem ou univalência.

## Início rápido {#quick-start}

Construa uma testemunha de reflexividade `refl(x)` do tipo `HottPath<T>(x, x)` de
`core.math.hott` em um módulo executável:

```verum
mount core.math.hott.{HottPath, refl};

fn self_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = self_path("cubical");
    assert_eq(1 + 1, 2);
    print("tooling-cubical ok");
}
```

## Modelo mental {#mental-model}

A teoria de tipos cúbica substitui a igualdade proposicional por **caminhos
tipados**. Um caminho entre `x` e `y` em `A` é um objeto tipado de
tipo `Path A x y`. Funções atuam sobre caminhos de forma funtorial (`ap`),
caminhos podem ser invertidos (`sym`) e compostos (`trans`), e um
eliminador universal (`J` / indução de caminhos) permite reduzir
motivos arbitrários sobre caminhos ao caso reflexivo.

Sobre os caminhos, a camada cúbica acrescenta:

- **Transporte** (`transp` / `coe` / `subst`) — move termos ao longo de uma
  linha de tipos. Primitiva computacional fundamental.
- **Composição** (`hcomp` / `comp`) — preenche o cubo; a estrutura
  de fibrância de Kan que torna os caminhos bem-comportados
  computacionalmente.
- **Colagem** (`Glue` / `unglue`) — cola tipos parciais ao longo de uma face.
  Essa é a primitiva que torna a **univalência construtiva**.
- **Univalência** (`ua : Equiv A B → Path U A B`) — tipos equivalentes
  são iguais (em `U`). Construtivamente derivável a partir de `Glue`.

O Verum distribui tudo isso como um único catálogo tipado; o IDE / a documentação / a CI
consomem todos os mesmos dados.

## Referência de subcomandos {#subcommand-reference}

```bash
verum cubical primitives [--category <C>] [--output plain|json|markdown]
verum cubical explain    <name>           [--output plain|json|markdown]
verum cubical rules                       [--output plain|json|markdown]
verum cubical face       <formula>        [--output plain|json|markdown]
```

### `primitives` {#primitives}

Lista cada entrada do catálogo com um resumo semântico de uma linha.
`--category` filtra por grupo conceitual; os valores válidos são
`identity`, `path_ops`, `induction`, `transport`, `composition`,
`glue`, `universe`.

```bash
$ verum cubical primitives
Cubical primitive catalogue (17):

  Name           Category       Semantics
  ────────────── ────────────── ────────────────────────────────────────────────────────────
  path           identity       Typed equality.  `Path A x y` is the type of paths from `x` to `y` in `A`.  ...
  path_over      identity       Heterogeneous path: equality between terms in fibres over a path.
  refl           identity       Reflexivity.  Identity path on `x`.
  sym            path_ops       Path symmetry; reverse direction.
  trans          path_ops       Path transitivity / composition.  ...
  ap             path_ops       Functorial action of a function on paths (congruence).
  apd            path_ops       Dependent functorial action — produces a `PathOver` rather than a flat `Path`.
  j_rule         induction      Path induction.  Eliminator for `Path` types — ...
  transp         transport      Transport along a line of types.  ...
  coe            transport      Coerce a term across a path of types.  ...
  subst          transport      Substitute `x` for `y` along `p`.  ...
  hcomp          composition    Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: ...
  comp           composition    Heterogeneous composition.  Dependent generalisation of `hcomp` — ...
  glue           glue           Glue at face φ.  The univalence-enabling primitive: ...
  unglue         glue           Destructor for glue terms — extract the underlying A-term.
  equiv          universe       Type of typed equivalences.  ...
  univalence     universe       Univalence.  Constructively derivable from `Glue`: ...

Total: 17 primitive(s).  Inspect a single entry with `verum cubical explain <name>`.
```

### `explain` {#explain}

Documentação estruturada completa para uma única primitiva: assinatura, semântica,
exemplo canônico, as regras de computação das quais participa e uma
âncora estável de documentação.

```bash
$ verum cubical explain hcomp
hcomp — composition category
────────────────────────────────────────

Signature : hcomp {A: U} {φ: 𝔽} (u: I → Partial φ A) (a: A[φ ↦ u i0]) : A
Semantics : Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: glue partial compositions across the cube to a fresh face.

Example:
    hcomp (λ i [(j = 0) → p i, (j = 1) → q i]) (refl A x i)

Computation rules:
  • hcomp-id-when-empty-system
      hcomp {φ = ⊥} u a ↪ a
  • hcomp-id-when-φ-equals-1
      hcomp {φ = ⊤} u a ↪ u i1 1=1

Doc anchor: #cubical-hcomp
```

Apelidos: `transport` → `transp`, `ua` → `univalence`, `J` /
`path_induction` → `j_rule`, `coercion` → `coe`, etc. Nomes desconhecidos
produzem uma saída diferente de zero.

### `rules` {#rules}

O inventário completo de regras de computação — cada regra de redução que o
catálogo documenta. O catálogo documenta **32 regras canônicas** cobrindo
identidade (`path-refl`, `path-J`, `path-J-refl-elim`), operações de caminho (`sym-sym-id`,
`sym-refl`, `trans-assoc`, `ap-trans`, `apd-refl`), transporte (`transp-const`,
`transp-fill`, `coe-uncurry`, `subst-refl`), composição (`hcomp-id-when-empty-system`,
`comp-collapses-to-hcomp`), colagem (`glue-on-true-face`, `glue-on-false-face`,
`glue-equiv`, `unglue-glue`), equivalência (`equiv-id`, `equiv-trans`, `equiv-sym`)
e univalência (`ua-id`, `ua-trans`, `ua-sym`, `ua-unique`).

```bash
$ verum cubical rules --output markdown
# Cubical computation rules

| Name | LHS ↪ RHS | Rationale |
|---|---|---|
| `path-refl` | `refl A x` ↪ `λ i → x` | Reflexivity is the constant path … |
| `path-J` | `J A C base p` ↪ `case p of refl ⇒ base x` | Path induction reduces … |
…
```

### `face` {#face}

Analisa e valida uma fórmula de face CCHM — as condições de fronteira
que conduzem `hcomp` / `comp` / `Glue`.

```bash
$ verum cubical face "i = 0 ∧ (j = 1 ∨ k = 0)"
Face formula
  input         : i = 0 ∧ (j = 1 ∨ k = 0)
  canonical     : (i = 0 ∧ (j = 1 ∨ k = 0))
  free vars     : i, j, k
```

O analisador aceita a gramática canônica em Unicode (`∧` / `∨` /
`⊤` / `⊥`) e alternativas em ASCII (`/\` / `\/` / `top` / `bot` /
`and` / `or`). Precedência: `∧` liga mais forte que `∨`; parênteses
prevalecem. Constantes: `0` / `1` / `⊤` / `⊥` / `top` / `bot`.

A saída JSON entrega a AST analisada + renderização canônica + variáveis
livres — útil para integrações de IDE que precisam inspecionar a
estrutura de fronteira do cubo programaticamente.

## As 17 primitivas canônicas {#the-17-canonical-primitives}

### Identidade (3) {#identity-3}

- **`path`** — igualdade tipada. `Path A x y` é o tipo de caminhos
  de `x` até `y` em `A`.
- **`path_over`** — caminho heterogêneo sobre um caminho base. Usado em
  funtorialidade dependente.
- **`refl`** — reflexividade. `refl A x : Path A x x`.

### Operações de caminho (4) {#path-operations-4}

- **`sym`** — simetria de caminhos. Involutiva: `sym (sym p) ≡ p`.
- **`trans`** — concatenação de caminhos. Associativa; identidade à esquerda + direita
  é `refl`.
- **`ap`** — ação funtorial sobre caminhos.
- **`apd`** — ação funtorial dependente.

### Indução (1) {#induction-1}

- **`j_rule`** (apelidos: `j`, `path_induction`) — a regra J.
  Indução de caminhos; reduz o eliminador em `refl` ao caso
  base.

### Transporte (3) {#transport-3}

- **`transp`** (apelido: `transport`) — transporte ao longo de uma linha de
  tipos. Primitiva HoTT.
- **`coe`** (apelido: `coercion`) — coage através de um caminho. Definível
  como `transp`.
- **`subst`** — substitui ao longo de um caminho.

### Composição (2) {#composition-2}

- **`hcomp`** — composição homogênea. Primitiva CCHM que
  conduz a fibrância de Kan.
- **`comp`** — composição heterogênea. Generalização de
  `hcomp` sobre uma linha variante de tipos.

### Colagem (2) {#glue-2}

- **`glue`** — cola tipos parciais ao longo de uma face. A
  primitiva que viabiliza a univalência.
- **`unglue`** — destrutor para termos de colagem.

### Universo (2) {#universe-2}

- **`equiv`** — tipo de equivalências tipadas.
- **`univalence`** (apelido: `ua`) — `Equiv A B → Path U A B`.
  Construtivamente derivável a partir de `Glue`. `ua-unique` impõe
  unicidade até caminho canônico.

## Limites de implementação {#implementation-boundaries}

A CLI expõe o catálogo de primitivas, regras nomeadas de computação e um
analisador de fórmulas de face com sintaxe Unicode e ASCII, precedência, parênteses
e rastreamento de variáveis livres. Analisar e renderizar uma face não certifica uma
prova cúbica.

Consumidores da biblioteca podem usar `FaceFormula::lower_scoped` de
`verum_verification::cubical` para verificar um escopo explícito de dimensões e rebaixar
para a álgebra canônica de faces do núcleo. Dimensões desconhecidas são rejeitadas
antes da simplificação. A normalização preserva a distinção entre as
duas faces de extremidade e o intervalo inteiro.

O núcleo nomeado oferece suporte a transporte de caminhos comum e formação de caminhos
dependentes. `CoreTerm::HComp` geral, `CoreTerm::Glue` arbitrário e eliminação
indutiva superior são recusados por `verum_kernel::infer` até que seus
julgamentos completos de fronteira e coerência sejam implementados, enquanto
`verum_kernel::total_glue` fornece regras derivadas de Glue por isomorfismo estrito
(`TotalGlue`, `PartialGlue`, `GlueCover`) sobre faces totais e coberturas
parciais finitas. As regras matemáticas do catálogo descrevem as operações cúbicas
completas; elas não são provas de que toda operação esteja
implementada em geral. Consulte
[limites de provas cúbicas](/pt-br/docs/verification/cubical-hott#computational-univalence).

## Uso em CI {#ci-usage}

Fixe o formato do catálogo para que qualquer commit futuro que adicione /
remova uma primitiva sem atualizar os consumidores subsequentes falhe:

```bash
verum cubical primitives --output json | jq '.count' | grep -q '^17$'
verum cubical rules      --output json | jq '.count' | grep -q '^32$'
```

## Referências cruzadas {#cross-references}

- **[Catálogo de táticas](/pt-br/docs/tooling/tactic-catalogue)** — a
  superfície de combinadores que conduz corpos de prova; primitivas cúbicas
  são as operações em nível de núcleo que as táticas manipulam.
- **[Verificação → cubical-hott](/pt-br/docs/verification/cubical-hott)**
  — a integração do lado da verificação: como primitivas cúbicas
  participam de `@verify(formal)`.
- **[Gerador automático de artigos](/pt-br/docs/tooling/auto-paper)** — o
  `doc_anchor` de cada primitiva é consumido para hiperlinks estáveis
  entre formatos em artigos renderizados.
