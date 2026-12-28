---
sidebar_position: 18
title: Higiene de Articulação
description: "Documentação do Verum: Higiene de Articulação."
locale: "pt-br"
canonicalId: "verification/articulation-hygiene"
canonicalSha256: "adb2182ea3755c0d"
slug: "/pt-br/docs/verification/articulation-hygiene"
---

# Higiene de Articulação {#articulation-hygiene}

> Toda superfície «self-X» em Verum fatora-se como `(Φ, Φ^κ, t)`, em que
> Φ é um endofuntor explícito, Φ^κ é sua κ-iteração e t é um objeto
> terminal ou fixo. A testemunha de profundidade bloqueia o esquema de paradoxo
> de Yanofsky em tempo de compilação sem exigir truques por paradoxo.

A Higiene de Articulação é a companheira na sintaxe de superfície para a
verificação de profundidade [`K-Refine`](trusted-kernel.md) do núcleo. Onde `K-Refine` impõe
estratificação estrita de profundidade de M-iteração no nível de `CoreTerm`s,
a Higiene de Articulação eleva a mesma disciplina até a sintaxe de superfície
do Verum: todo tipo recursivo, observação correcursiva, célula de caminho de
HIT, função recursiva ou corpo de protocolo portador de `self` deve
admitir uma fatoração `(Φ, κ, t)`, em que Φ é um endofuntor explícito
e κ é uma testemunha de profundidade.

Esta página é normativa para [VVA](../architecture/verification-pipeline.md)
§13.

---

## Início rápido {#quick-start}

Use tipos encapsuladores nominais distintos para preservar fronteiras conceituais em vez de colapsar estratos independentes em inteiros brutos:

```verum
/// Distinct domain types keep conceptual layers explicit instead of collapsing them to raw Ints.
type LayerRank is (Int);
type StratumRank is (Int);

fn describe_coordinate(layer: LayerRank, stratum: StratumRank) -> Text {
    f"L{layer.0}/S{stratum.0}"
}

fn main() {
    let coord = describe_coordinate(LayerRank(2), StratumRank(1));
    assert_eq(coord, "L2/S1");
    print(f"articulation-hygiene coordinate = {coord}");
}
```

## 1. Princípio (NO-19) {#1-principle-no-19}

O princípio de higiene é uma única lei de reescrita:

> **NO-19.** Toda forma de superfície em Verum que nomeia a si mesma reflexivamente
> (`Self`, `This`, `Same`, `Own`, o próprio nome do tipo em um
> argumento de construtor, marcadores `@recursive` / `@corecursive`,
> variantes de célula de caminho de HITs, sintaxe de citação dentro de `meta`) deve ser
> redutível a uma tripla `(Φ, Φ^κ, t)` em que:
>
> - **Φ** é um endofuntor *explícito* sobre a categoria portadora;
> - **Φ^κ** é sua κ-iteração com κ um ordinal definido (1, ω,
>   ω^op, …);
> - **t** é um objeto terminal ou fixo *nomeado* alcançado pela
>   iteração.

A tripla é uma *testemunha de profundidade*: a existência de `(Φ, κ, t)` significa
que a autorreferência passa por um número definido de passos de
M-iteração, e o núcleo pode recusar qualquer uso reflexivo que forçaria
`dp(self) ≥ dp(carrier) + 1`. Esta é exatamente a desigualdade que
[Yanofsky 2003](https://arxiv.org/abs/math/0305282) mostra ser necessária
para o esquema universal de paradoxos; bloqueá-la na superfície fecha
Russell, Curry, Cantor, Burali-Forti, Tarski, Lawvere, Girard,
diagonais no estilo de Gödel, Löb, Grelling–Nelson — todos de uma só vez.

O Verum situa-se entre dois extremos aqui:

- **Coq / Lean / Agda**: proíbem a impredicatividade com uma verificação
  estrita de positividade em construtores indutivos e depois remendam os
  problemas restantes caso a caso (a alternância `Set` impredicativo-`Prop` do Coq,
  a prova de solidez do axioma de quociente do Lean, `--without-K` do Agda).
  Cada sistema internaliza um conjunto *diferente* de bloqueadores de paradoxos.
- **Haskell / OCaml**: não bloqueiam paradoxos de forma alguma (System F admite
  tipagem de Russell se `forall a. a` for habitado; a solidez vem
  do tempo de execução).

A posição do Verum: uma única regra (`K-Refine` + Higiene de Articulação como
sua elevação de superfície) fecha todos os esquemas de paradoxo simultaneamente, e
o custo de implementação é limitado pelo tamanho da tabela de fatoração da
§13.2 — oito linhas.

---

## 2. A tabela de higiene (§13.2) {#2-the-hygiene-table-13-2}

| Forma de superfície | Fatoração `(Φ, κ, t)` |
|---|---|
| `Self` (em corpo de protocolo) | `(Id, 1, receiver_object)` |
| `Self.Item` | `(AssocProj<Item>, 1, receiver_type)` |
| `@recursive fn f(... -> Self) ...` | `(unfold_f, ω, fix_f)` |
| `&mut self` mutável | `(Id_via_write, 1, current)` |
| Indutivo `Rec(...)` em `type T is Base \| Rec(T)` | `(T_succ, ω, least_fp)` |
| Coindutivo `type Stream<A> is coinductive { ... }` | `(T_prod_A, ω^op, greatest_fp)` |
| HIT `S1` com `Loop() = Base..Base` | `(loop_action, ω, base)` |
| Citação `quote { expr }` (meta) | `(Meta_lift, 1, expr_ast)` |

**Leitura das triplas.** Cada tripla deve ser lida como: a forma de
superfície denota o κ-ésimo iterado de Φ aplicado a t.

- `(Id, 1, receiver_object)` — a fatoração trivial: `self`
  em um corpo de protocolo é o receptor, após uma aplicação do
  funtor identidade.
- `(T_succ, ω, least_fp)` — o tipo indutivo é o menor
  ponto fixo do *funtor sucessor* `T_succ(X) = Base + Rec(X)`,
  alcançado após ω iterações a partir de `Base`.
- `(T_prod_A, ω^op, greatest_fp)` — o tipo coindutivo é o
  *maior* ponto fixo (ω^op = construção de limite inverso) de
  `T_prod_A(X) = A × X`.
- `(loop_action, ω, base)` — uma variante de célula de caminho de HIT `Loop() =
  Base..Base` denota a ação de um laço `Loop : base = base` após
  ω iterações.
- `(Meta_lift, 1, expr_ast)` — citar uma expressão no
  metassistema é uma aplicação de `Meta_lift`, o funtor de promoção de
  sintaxe para AST.

As fatorações importam em dois lugares: **como documentação**, permitem
ao leitor compreender a estrutura categórica de cada construto;
**como disciplina de compilador**, fornecem ao núcleo um κ definido para
substituir no cálculo de `dp` de `K-Refine`.

---

## 3. Imposição pelo compilador {#3-compiler-enforcement}

A higiene é escalonada em duas camadas — um *relator* que expõe o
perfil de um corpus e uma *passagem vinculante do núcleo* que transforma
autorreferências não fatoráveis em erros em tempo de compilação.

### 3.1 O relator de auditoria {#3-1-the-audit-reporter}

```bash
verum audit --hygiene
verum audit --hygiene --format json   # amigável para CI
```

O relator percorre todo arquivo `.vr` sob o diretório do manifesto do
projeto atual (nenhum argumento posicional de caminho é aceito),
inspecionando declarações de tipo e função e classificando cada forma de
superfície autorreferente conforme a tabela §13.2. Ele é não vinculante
— seu objetivo é expor o perfil de higiene do corpus para que os autores
possam revisá-lo.

Superfícies reconhecidas:

| Superfície detectada | Classe de higiene | Fatoração |
|---|---|---|
| `type T is Base \| Rec(T)` (autorreferência de Path) | `inductive` | `(T_succ, ω, least_fp)` |
| `type Tree<A> is Branch(Tree<A>, Tree<A>)` (autorreferência genérica) | `inductive` | como acima |
| `type Stream<A> is coinductive { ... }` | `coinductive` | `(T_prod, ω^op, greatest_fp)` |
| `type S1 is Base \| Loop() = Base..Base` (variante de célula de caminho) | `higher-inductive` | `(path_action, ω, base)` |
| `type X is (Y)` (corpo newtype) | `newtype` | `(Id, 1, base)` |
| `@recursive fn f(...) -> Self` | `recursive-fn` | `(unfold_f, ω, fix_f)` |
| `@corecursive fn g(...)` | `corecursive-fn` | `(corec_g, ω^op, fix_g)` |

O caminhante de recursão é deliberadamente conservador: ele desce
por `TypeKind::{Path, Generic, Tuple, Array, Slice, Function,
Reference, DependentApp, PathType}` para que a recursão através de qualquer
posição de tipo aninhada seja detectada, mas não segue aliases de
tipo. O conservadorismo nessa direção (falsos negativos) é
aceitável; a direção oposta (sinalização excessiva) bloquearia
código válido.

**Exemplo de saída:**

```text
Articulation Hygiene factorisations 
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 7 self-referential surface(s) across 5 hygiene class(es):

  ▸ coinductive  factorisation=(T_prod, ω^op, greatest_fp)
    · Stream  —  src/lib.vr

  ▸ corecursive-fn  factorisation=(corec_g, ω^op, fix_g)
    · naturals  —  src/lib.vr

  ▸ higher-inductive  factorisation=(path_action, ω, base)
    · S1  —  src/lib.vr

  ▸ inductive  factorisation=(T_succ, ω, least_fp)
    · Nat  —  src/lib.vr
    · IntList  —  src/lib.vr
    · Tree  —  src/lib.vr

  ▸ recursive-fn  factorisation=(unfold_f, ω, fix_f)
    · ackermann  —  src/lib.vr
```

A saída JSON espelha os mesmos dados com `schema_version: 1` para
consumo determinístico em CI.

### 3.2 A porta estrita de higiene {#3-2-the-strict-hygiene-gate}

```bash
verum audit --hygiene-strict
verum audit --hygiene-strict --format json
```

A porta estrita promove a verificação de higiene de relato consultivo
a uma falha vinculante de CI. Ela percorre todo arquivo `.vr` sob o
diretório do manifesto do projeto e inspeciona corpos de função:

1. Métodos com um parâmetro receptor `self` (onde `self` e projeções
   associadas como `Self.Item` ou `&mut self` são legitimamente
   vinculados pela declaração envolvente) são permitidos.
2. Funções livres são verificadas recursivamente em suas árvores de
   expressões quanto a ocorrências brutas e não fatoradas de `self`.
3. Qualquer `self` bruto em um corpo de função livre é relatado com o
   código `E_HYGIENE_UNFACTORED_SELF`, fazendo com que
   `verum audit --hygiene-strict` encerre com código diferente de zero.

Quando a higiene estrita está habilitada na CI, referências a `self` não
fatoradas falham a compilação mecanicamente; `--hygiene` fornece o
perfil consultivo complementar entre superfícies indutivas, coindutivas,
HIT, newtype, recursivas e correcursivas.

---

## 4. Exemplos práticos {#4-worked-examples}

### 4.1 `Nat` — o indutivo canônico {#4-1-nat-the-canonical-inductive}

```verum
public type Nat is Zero | Succ(Nat);
```

Classificação do relator: `inductive`, fatoração `(T_succ, ω,
least_fp)`. O funtor sucessor `T_succ(X) = 1 + X` tem seu menor
ponto fixo em ω iterações a partir de `Zero` — a conhecida
construção de ℕ como a álgebra inicial da mônada maybe.

Em termos de `K-Refine`: `dp(Nat) = 1` (um passo de M-iteração além do
universo de seus construtores), portanto qualquer predicado sobre `Nat` deve
satisfazer `dp(P) < 2` — isto é, `P` reside em universo ≤ 1. Um predicado
como `Nat.eq` reside no universo 0 e satisfaz a desigualdade;
o predicado diagonal `λ n. ¬(P_n n)` (estilo Russell) empurraria
`dp(P)` além do limiar e é rejeitado.

### 4.2 `Stream<A>` — o coindutivo canônico {#4-2-stream-the-canonical-coinductive}

```verum
public type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};
```

Classificação do relator: `coinductive`, fatoração `(T_prod,
ω^op, greatest_fp)`. O funtor `T_prod_A(X) = A × X` tem seu
maior ponto fixo como o limite inverso — o dual categórico do
caso indutivo. A produtividade (cada passo de observação termina)
é o lado da correcursão de `K-Refine`.

### 4.3 `S1` — um círculo (HIT) {#4-3-s1-a-circle-hit}

```verum
public type S1 is Base | Loop() = Base..Base;
```

Classificação do relator: `higher-inductive`, fatoração
`(path_action, ω, base)`. A variante de célula de caminho `Loop() =
Base..Base` denota a ação de um laço no portador — o
conteúdo homotópico-teórico que distingue um HIT de um
tipo indutivo comum. A fatoração κ = ω indica que
arbitrariamente muitas iterações da ação do laço são admissíveis
(`Loop ∘ Loop ∘ Loop = Loop` em homotopia).

### 4.4 Funções `@recursive` e `@corecursive` {#4-4-recursive-and-corecursive-functions}

```verum
@recursive
public fn ackermann(m: Int, n: Int) -> Int { ... }

@corecursive
public fn naturals() -> Stream<Int> { ... }
```

`@recursive` fatora-se como `(unfold_f, ω, fix_f)` — desdobramento
explícito da função até seu ponto fixo. `@corecursive`
fatora-se dualmente como `(corec_g, ω^op, fix_g)`. O atributo é o
marcador de superfície que o relator classifica; a passagem do núcleo
verifica adicionalmente terminação / produtividade dentro do corpo.

---

## 5. Relação com outros sistemas {#5-relation-to-other-systems}

| Sistema | Como bloqueia o esquema de paradoxo de Yanofsky |
|---|---|
| Coq | Verificação estrita de positividade em `Inductive`; alternância de `Prop` impredicativo; revisão de solidez por axioma (`Acc` para recursão bem-fundada). |
| Lean 4 | Positividade estrita; solidez do axioma de quociente incorporada ao núcleo; sem `Type` impredicativo. |
| Agda | Flag `--without-K`; verificador de positividade; sem impredicatividade; tipos dimensionados como opção. |
| Idris 2 | Teoria de Tipos Quantitativa; verificador de totalidade rejeita correcursão não produtiva. |
| F* | Subtipos de refinamento com descarga SMT; sem suporte integrado a HIT. |
| Verum (este) | Única regra de núcleo `K-Refine` (`dp(P) < dp(A) + 1`) + Higiene de Articulação como sua elevação de superfície. A tabela §13.2 é a enumeração *completa* das formas de superfície autorreferentes; toda forma mapeia para uma tripla que o núcleo pode substituir na verificação de profundidade. |

A escolha de compromisso do Verum é *uniformidade em vez de amplitude*: uma única regra
cobre todas as formas de paradoxo, ao custo de exigir que todo
construto autorreferente possua uma entrada na §13.2. Novos construtos
autorreferentes precisam de uma extensão da tabela de higiene antes de poderem
ser legalizados na sintaxe de superfície.

---

## 6. Onde procurar na base de código {#6-where-to-look-in-the-codebase}

| Superfície | Origem |
|---------|--------|
| Relator — `verum audit --hygiene` | `crates/verum_cli/src/commands/audit.rs` (`audit_hygiene_with_format`) |
| Porta estrita — `verum audit --hygiene-strict` | `crates/verum_cli/src/commands/audit.rs` (`audit_hygiene_strict_with_format`), controlada por `crates/verum_cli/src/commands/audit_gate.rs` |
| Diagnóstico `E_HYGIENE_UNFACTORED_SELF` | `crates/verum_cli/src/commands/audit.rs` |
| Suíte de regressão de formas de superfície | `vcs/specs/L1-core/hygiene/articulation_hygiene_classes.vr` |
| Primitivas no lado do núcleo | `crates/verum_kernel/src/{factorisation,depth,truncation}.rs` |

---

## 7. Superfície de implementação — as primitivas do lado do núcleo {#7-implementation-surface-the-kernel-side-primitives}

A disciplina de higiene de articulação reside em três módulos do
núcleo (catalogados em [mapa de módulos do núcleo](./kernel-module-map.md)):

| Módulo | Papel |
|--------|------|
| `verum_kernel::factorisation` | Tipos de dados `FactorisationSystem` + `Factorisation`, predicado decidível `is_orthogonal`, construtor algorítmico `factorise`, `build_epi_mono_factorisation` (HTT 5.2.8.4), `build_n_truncation_factorisation` (HTT 5.2.8.16), `build_localisation_factorisation` (HTT 5.2.7.5), `factorisation_uniqueness`, `closure_under_composition` |
| `verum_kernel::depth` | `m_depth(term)` para profundidade finita de M-iteração (Diakrisis T-2f*); `m_depth_omega(term) -> OrdinalDepth` para profundidade modal com valor ordinal (estratificação transfinita do Teorema 136.T); ponto de entrada da regra do núcleo `check_refine_omega` controlando a formação de tipos de refinamento em `md^ω(P) < md^ω(A) + 1` |
| `verum_kernel::truncation` | n-truncamento `τ_{≤n}` (Lurie HTT 5.5.6) usado na fatoração de célula de caminho de HIT `(loop_action, ω, base)` |

A tripla `(Φ, κ, t)` da §1 corresponde diretamente a:
- `Φ` ↔ um gerador da classe `FactorisationSystem.left_class_name` / `Factorisation.left_factor`,
- `κ` ↔ um valor na forma normal de Cantor `OrdinalDepth`,
- `t` ↔ um registro `truncation::Truncation` (carregando `level: Ordinal`).

As passagens `verum audit --hygiene` e `--hygiene-strict` da CLI são
percursos de AST sobre declarações do projeto que rejeitam referências
`self` brutas não fatoradas com `E_HYGIENE_UNFACTORED_SELF`
(separadamente das primitivas internas ao núcleo
`verum_kernel::{factorisation, depth, truncation}`).

## 8. Leitura complementar {#8-further-reading}

- [Mapa de módulos do núcleo](./kernel-module-map.md) — inventário completo
  dos módulos do núcleo usados por esta disciplina.
- [Núcleo confiável](./trusted-kernel.md) — a regra `K-Refine` e sua
  metateoria.
- [Introdução a Cubical / HoTT](./cubical-hott.md) — células de caminho de HIT, a
  origem da fatoração `(loop_action, ω, base)`.
- [Axiomas de arcabouço](./framework-axioms.md) — como superfícies vinculadas a axiomas
  interagem com a verificação de higiene.
- [Torre de reflexão](./reflection-tower.md) — a camada de metassolidez
  fundamentada em MSFS sob a qual reside a disciplina de higiene.
- Yanofsky N.S. 2003. *A Universal Approach to Self-Referential
  Paradoxes, Incompleteness and Fixed Points.* Bulletin of Symbolic
  Logic 9(3):362–386. <https://arxiv.org/abs/math/0305282>
