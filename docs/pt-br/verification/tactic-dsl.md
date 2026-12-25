---
sidebar_position: 6
title: DSL de Táticas
description: "Documentação do Verum: DSL de Táticas."
locale: "pt-br"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "2625c56638b7ed1a"
slug: "/pt-br/docs/verification/tactic-dsl"
---

# DSL de Táticas {#tactic-dsl}

> Uma tática é um pequeno programa que recebe um objetivo de prova e
> produz um termo do núcleo — ou zero ou mais objetivos menores. A DSL
> de táticas do Verum é de primeira classe e reflexiva: as táticas são
> escritas no próprio Verum (como `@tactic meta fn`), enxergam os
> objetivos como dados introspectáveis e emitem valores `CoreTerm` que o
> núcleo valida.

As táticas embutidas descritas em [Provas](./proofs.md) são apenas o
núcleo da DSL; qualquer coisa que um usuário possa escrever, a stdlib
também pode escrever. Esta página destina-se a autores de táticas
personalizadas — desenvolvedores de bibliotecas, integradores de
frameworks e qualquer pessoa que precise de um padrão de prova que não
esteja no conjunto padrão.

:::note
A DSL de táticas é composicional em múltiplas granularidades: expressões
de tática de superfície (`auto; simp`), declarações `@tactic` para
táticas nomeadas reutilizáveis e `@tactic meta fn` para táticas
metaprogramadas que inspecionam e manipulam a forma do objetivo. A ida e
volta quote/unquote é imposta estruturalmente para termos proposicionais
e de primeira ordem; uma citação mais rica para termos dependentes
(Π/Σ/Path) é a extensão natural.
:::

---

## 1. O modelo de execução {#1-the-execution-model}

Uma tática executa no **estágio 1** — estágio de metaprogramação. Ela
roda durante a fase de busca de provas de `verum verify`, depois que o
verificador de tipos elaborou o enunciado do teorema e antes que o núcleo
valide o termo de prova.

```mermaid
flowchart LR
    A["Enunciado do teorema<br/>AST elaborada"] --> B["Orquestrador de busca de provas"]
    B --> C["Ambiente de execução da DSL de táticas"]
    C --> D{"Saída da tática"}
    D -->|um subobjetivo| B
    D -->|vários subobjetivos| B
    D -->|fechada| E["Valor CoreTerm"]
    E --> F["Validação pelo núcleo"]
    F --> G["Teorema admitido"]
```

O ambiente de execução de táticas fornece a cada tática:

- **Objetivo (`Goal`).** A obrigação de prova atual: uma `Proposition`
  mais uma lista de suposições `Hypothesis`.
- **Contexto.** Informações de escopo — parâmetros de tipo em escopo,
  predicados refletidos disponíveis, axiomas de framework enumeráveis.
- **Cache.** Uma tabela de memoização para subobjetivos previamente
  provados (com escopo restrito a esta busca de provas).

A tática retorna um dentre quatro resultados:

| Resultado     | Semântica                                                          |
|---------------|--------------------------------------------------------------------|
| `Closed(ct)`  | A tática encontrou uma prova. `ct` é um `CoreTerm` que o núcleo valida. |
| `Subgoals(g)` | A tática decompôs o objetivo em zero ou mais subobjetivos.         |
| `Unknown`     | A tática não se aplica a este objetivo. Tente a próxima.           |
| `Failed(r)`   | A tática se aplica, mas não consegue prosseguir. `r` é um diagnóstico. |

---

## 2. Escrevendo uma tática {#2-writing-a-tactic}

```verum
@tactic
meta fn my_tactic(goal: &Goal) -> TacticResult {
    // inspecionar; emitir Subgoals ou Closed
}
```

`meta fn` marca a função como um metaprograma de estágio 1. `@tactic` a
registra no orquestrador de busca de provas para que se torne
endereçável pelo nome em `proof by my_tactic`.

### 2.1 Introspecção de objetivo {#2-1-goal-introspection}

Um `Goal` possui três acessores:

```verum
// Fonte: `core/math/tactics.vr`.
public type Goal is {
    /// A proposição a ser provada.
    proposition: TacticProp,
    /// Hipóteses locais em escopo, indexadas por nome.
    hypotheses:  List<Hypothesis>,
    /// Uma dica de exibição opcional usada pelo modo interativo.
    label:       Maybe<Text>,
};

public type Hypothesis is { name: Text, hyp: TacticProp };

public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };
```

:::caution{title="Este bloco não correspondia à biblioteca em todos os campos"}
Ele listava `prop: Proposition`, `hyps: List<Hypothesis>` e
`scope: ScopeInfo`. Os nomes declarados são `proposition`, `hypotheses`
e `label`; o tipo declarado é `TacticProp` (um newtype sobre `Int`, e
não o tipo soma rico `Proposition` descrito abaixo); e **`ScopeInfo` não
é declarado em lugar algum** — nem em `core/` nem nesta página — de modo
que um leitor que copiasse o bloco teria um campo referenciando um tipo
que não existe. `Hypothesis` igualmente possui dois campos (`name`,
`hyp`), não três, e não existe `HypSource`.

O tipo soma `Proposition` mostrado no próximo bloco é um ESBOÇO DE
PROJETO de uma visão de proposição mais rica, não o tipo que `Goal`
carrega atualmente. Leia-o como a forma para a qual a DSL está evoluindo;
`TacticProp` é o que uma tática recebe hoje.
:::

`Proposition` é uma visão discriminada sobre `CoreTerm`:

```verum
public type Proposition is
    | Eq(Proposition, Proposition)         // igualdade proposicional
    | And(List<Proposition>)
    | Or(List<Proposition>)
    | Imp(Proposition, Proposition)
    | ForAll(Text, Ty, Proposition)
    | Exists(Text, Ty, Proposition)
    | Atomic(CoreTerm);                    // válvula de escape
```

`@quote` eleva uma expressão Verum para um `CoreTerm`:

```verum
@tactic
meta fn refl_if_identical(goal: &Goal) -> TacticResult {
    match goal.prop {
        Eq(lhs, rhs) if prop_eq(lhs, rhs) => {
            TacticResult.Closed(quote { refl(?{goal.ty}) })
        }
        _ => TacticResult.Unknown
    }
}
```

`quote { expr }` constrói um `CoreTerm` que representa `expr` com as
interpolações `?{…}` substituídas. `prop_eq` é um auxiliar da stdlib
para igualdade estrutural em `Proposition`.

### 2.2 Emissão de subobjetivos {#2-2-subgoal-emission}

Táticas estruturais decompõem o objetivo:

```verum
@tactic
meta fn split_conjunction(goal: &Goal) -> TacticResult {
    match goal.prop {
        And(conjuncts) => {
            let subgoals = conjuncts.iter().map(|p| Goal {
                prop: p.clone(),
                hyps: goal.hyps.clone(),
                scope: goal.scope.clone(),
            }).collect();
            TacticResult.Subgoals(subgoals)
        }
        _ => TacticResult.Unknown
    }
}
```

A lista de subobjetivos é consumida pelo orquestrador; cada subobjetivo é
então provado pelo restante do script de tática.

### 2.3 Composição {#2-3-composition}

Táticas se compõem por meio de combinadores:

```verum
// Tenta cada tática em ordem; o primeiro sucesso vence.
proof by first(refl_if_identical, split_conjunction, smt)

// Aplica a primeira e depois aplica a segunda a cada subobjetivo resultante.
proof by split_conjunction; auto

// Aplica até não haver mais progresso.
proof by repeat(split_conjunction)

// Aplica no máximo N vezes.
proof by repeat(n: 5, simp)
```

Combinadores são eles próprios táticas. O conjunto embutido (consulte
[Provas](./proofs.md) §"Combinators") pode ser estendido.

### 2.4 Reescrita {#2-4-rewriting}

Uma tática de reescrita aplica um lema como reescrita da esquerda para
a direita:

```verum
@tactic
meta fn rewrite_with(goal: &Goal, lemma_name: &Text) -> TacticResult {
    // Consulta o enunciado do lema.
    let lemma_prop = goal.scope.lookup_lemma(lemma_name)?;
    // Espera que seja uma igualdade l == r.
    let (lhs, rhs) = match lemma_prop {
        ForAll(_, _, Eq(l, r)) => (l, r),
        Eq(l, r) => (l, r),
        _ => return TacticResult.Failed("lemma_name is not an equality"),
    };
    // Encontra ocorrências de lhs no objetivo; substitui por rhs.
    let rewritten = goal.prop.replace(lhs, rhs);
    if rewritten == goal.prop {
        TacticResult.Unknown   // nada para reescrever
    } else {
        TacticResult.Subgoals([Goal { prop: rewritten, ..goal.clone() }])
    }
}
```

A tática embutida `rewrite` do Verum é uma especialização desse padrão;
variantes definidas pelo usuário (unidirecionais, profundidade limitada,
condicionais) seguem a mesma receita.

---

## 3. Combinadores de táticas: a álgebra {#3-tactic-combinators-the-algebra}

O orquestrador trata táticas como valores do tipo `Tactic` com uma
pequena álgebra:

```text
Tactic ::= atomic        -- qualquer @tactic meta fn
        |  Tactic ; Tactic     -- sequência
        |  Tactic | Tactic     -- escolha (o primeiro sucesso vence)
        |  repeat(Tactic)
        |  try(Tactic)         -- nunca falha; Unknown em caso de Failed
        |  all(Tactic)         -- aplica a cada subobjetivo
        |  first(ts: List<Tactic>)
        |  then(Tactic, Tactic)
        |  orelse(Tactic, Tactic)  -- Failed → tenta a segunda
        |  fail(msg: Text)     -- nunca tem sucesso
```

Doze leis semânticas são válidas. Elas estão listadas uma única vez em
[catálogo de táticas](/pt-br/docs/tooling/tactic-catalogue#the-12-algebraic-laws),
que é gerado a partir de `crates/verum_smt/src/tactic_laws.rs` — a fonte
única de verdade a partir da qual o simplificador, a CLI
`verum tactic laws` e `verum_verification::tactic_combinator` fazem sua
leitura.

Dois pontos importantes ao ler uma tática aqui:

- O elemento identidade é **`skip`**, não `ok`. `skip` é a repetição de
  0 iterações da simplificação identidade.
- A composição sequencial e `orelse` formam, cada uma, um monoide: `;`
  com identidade `skip`, `||` com identidade `fail`. É isso que permite
  ao orquestrador içar prefixos comuns e achatar cadeias de alternância.

`tactic_laws::normalize()` é uma reescrita de ponto fixo que aplica cada
lei em `SIMPLIFIER_APPLIES`, e toda tática de usuário é normalizada por
meio dela em tempo de compilação — portanto o que executa é a forma
canônica, não o que você escreveu.

---

## 4. Táticas da stdlib {#4-stdlib-tactics}

A stdlib distribui diversas famílias de táticas. Todas estão em
`core.proof.tactics`:

| Família               | Arquivo                      | Finalidade                                   |
|-----------------------|------------------------------|----------------------------------------------|
| `basic`               | `basic.vr`                   | refl, assumption, intro, split, left, right. |
| `decision`            | `decision.vr`                | auto, smt, omega, ring, field, simp, blast.  |
| `structural`          | `structural.vr`              | exists, witness, case, induction.            |
| `cubical`             | `cubical.vr`                 | transport, path, glue, hcomp.                |
| `combinators`         | `combinators.vr`             | first, repeat, try, all, fail, orelse.       |
| `scaffolding`         | `scaffolding.vr`             | have, show, suffices, let, obtain, calc.     |
| `unfolding`           | `unfolding.vr`               | rewrite, unfold, reduce.                     |

Cada arquivo é revisável de forma independente. Táticas de autoria do
usuário ficam em cogs do usuário; táticas que merecem tornar-se «o
padrão» passam pelo processo de RFC da stdlib.

---

## 5. Táticas conscientes de axiomas de framework {#5-framework-axiom-aware-tactics}

Uma tática pode citar um axioma `@framework` como seu passo de
fechamento:

```verum
@tactic
@framework("baez_dolan", "HDA §4.2")
meta fn g2_symmetry(goal: &Goal) -> TacticResult {
    // Emite o teorema de Baez-Dolan como um axioma asserido.
    let axiom_term = quote { baez_dolan_aut_g2 };
    TacticResult.Closed(axiom_term)
}
```

O atributo `@framework` em uma tática é **herdado** por todo teorema que
a tática fecha — ou seja, qualquer teorema que termine com
`proof by g2_symmetry` carrega a dependência de framework `baez_dolan`
em seu certificado. `verum audit --framework-axioms --cone <mod>` a
detecta automaticamente.

Consulte [Axiomas de framework](./framework-axioms.md) para o modelo de
confiança.

---

## 6. Diagnósticos {#6-diagnostics}

### 6.1 Diagnóstico de falha de tática {#6-1-tactic-failure-diagnostic}

Quando `Failed(reason)` se propaga até o topo, o erro de compilação
inclui a tática que falhou e seu objetivo residual:

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |   ensures is_sorted(result)
18 | {
19 |     proof by split; all(induction_on_length)
   |                         ^^^^^^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }

Tactic stack:
    1. split               (produced 3 subgoals)
    2. all                 (applied induction_on_length to each)
    3. induction_on_length (failed at subgoal 2)

Residual goal:
    forall xs: List<Int>, x: Int.
        is_sorted(xs) -> length(xs) == 3
        -> is_sorted(insert_sorted(x, xs))

Hypotheses in scope:
    * xs: List<Int>         (from forall)
    * x: Int                (from forall)
    * h_sorted: is_sorted(xs)
    * h_len: length(xs) == 3

Suggested next tactics:
    - proof by split; cases(xs); all(auto)   (base + step manually)
    - proof by smt                           (brute force; may timeout)
    - proof by rewrite(insert_sorted_length); auto
```

As «táticas sugeridas a seguir» são heurísticas de
`tactic_heuristics.rs`; elas não têm garantia de fechar o objetivo — são
pontos de partida para o ser humano.

### 6.2 Telemetria {#6-2-telemetry}

`verum smt-stats --tactics` detalha o uso por tática:

```text
Tactic telemetry — session 2026-04-24
    auto           3,421  avg 12 ms
    smt              897  avg 847 ms
    induction        142  avg 312 ms
    rewrite          421  avg  8 ms
    simp             89   avg 4 ms
    ...
```

Útil para decidir quais táticas merecem esforço de otimização ou para
perceber quando o uso de uma nova tática indica adoção generalizada.

---

## 7. Estendendo o orquestrador {#7-extending-the-orchestrator}

Para casos raros em que uma única `@tactic meta fn` não é suficiente
(por exemplo, busca coordenada em múltiplas etapas que precisa de
retrocesso / backtracking), você pode registrar um **provedor de
táticas** — uma meta-função de estágio 1 que registra múltiplas táticas
em tempo de compilação:

```verum
@tactic_provider
meta fn register_ring_axioms() {
    for law in RING_LAWS {
        register_tactic(
            format("ring_{}", law.name),
            rewrite_one_way(law.lhs, law.rhs),
        );
    }
}
```

O provedor executa durante a fase de inicialização da busca de provas e
seus registros ficam visíveis para scripts de tática subsequentes.
Consulte [Metaprogramação → estágios](../language/meta/staging.md) para
a semântica dos estágios.

---

## 8. Testando táticas {#8-testing-tactics}

Táticas são testáveis como qualquer outro código Verum:

```verum
@test
fn test_split_conjunction() {
    let goal = Goal {
        prop: And([Atomic(quote { true }), Atomic(quote { true })]),
        hyps: List.new(),
        scope: ScopeInfo.empty(),
    };
    match split_conjunction(&goal) {
        TacticResult.Subgoals(sub) => assert_eq(sub.len(), 2),
        _ => panic("expected Subgoals"),
    }
}
```

Testes de táticas executam no estágio 1 (metaexecução) por meio de
`verum test --meta`; eles não produzem binários em tempo de execução.

---

## 9. Antipadrões {#9-anti-patterns}

Cinco padrões a evitar ao escrever táticas.

:::caution{title="Nenhum linter sinaliza isso hoje"}
Nada em `verum_smt` ou `verum_verification` inspeciona uma árvore de
táticas para detectar essas formas, e `W501` não está em nenhum registro
de códigos de erro. Toda ocorrência dessa string no compilador é um
comentário de documentação em um arquivo, e ela nomeia o aviso de
recurso alternativo suave (soft-fail-fallback) — um diagnóstico
totalmente diferente:

```
grep -rn W501 crates/ --include='*.rs'
# verum_verification/src/level.rs:181, :264, :305 — all three are ///
```
Leia a lista como orientação de autoria, não como algo que o compilador
vai capturar para você.
:::

1. **`repeat` ilimitado sem verificação de progresso** — `repeat(smt)`
   pode entrar em laço infinito em objetivos desconhecidos. Sempre limite
   com `repeat(n: 10, smt)` ou use `try(repeat(smt))`.
2. **Tática que depende de nomes absolutos de hipóteses** — usuários
   renomeiam hipóteses; a tática quebra silenciosamente. Use
   `hyps.find(|h| h.ty == expected_ty)` em vez disso.
3. **Efeitos colaterais em `@tactic meta fn`** — meta-funções devem ser
   puras por definição; qualquer E/S ou mutação é uma violação de
   estagiamento. O verificador de estágios rejeita corpos de táticas
   impuros.
4. **Tática sem diagnóstico em `Failed`** — sempre inclua uma string de
   motivo; «failed» isoladamente não ajuda.
5. **Atributo `@framework` sem citação** — citação vazia significa que a
   fronteira de confiança não é enumerável; `verum audit` sinaliza isso
   como uma regressão.

---

## 10. Primitivas de metaprogramação {#10-meta-programming-primitives}

Três variantes de expressão de tática de metaprogramação formam a base
em tempo de compilação da geração de scripts de prova no estilo Ltac2:

### 10.1 `Quote` / `` ` `` {#10-1-quote}

```verum
fn build() {
    let handle = quote { auto; simp };
}
```

Não há abreviação com crase: `` `(auto; simp) `` não é um token que o
analisador léxico conheça, e `quote { … }` é a forma que a gramática
define e que `core/` usa em 105 arquivos.

`Quote(t)` retorna um valor de primeira classe que representa `t`
*sem* executá-lo. O identificador pode ser passado como argumento para uma
tática definida pelo usuário, composto com outros identificadores ou
invocado posteriormente via `Unquote`. Na compilação, o nó `Quote`
compila para um combinador `skip_strategy()` — os efeitos colaterais da
tática interna não disparam até que um `Unquote` correspondente seja
executado.

Contrato semântico: `Quote(t)` é inerte em relação a `t`. O solucionador
não observa os efeitos de `t` até o `Unquote`.

### 10.2 `Unquote` / `$(…)` {#10-2-unquote}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { handle } else { smt }
}
```

`Unquote(handle)` enxerta a tática interna no contexto de prova atual e
a executa. A invariante de ida e volta `Unquote(Quote(t)) ≡ t` é imposta
estruturalmente — `compile_tactic` faz correspondência de padrões em
`Unquote(Quote(_))` e remove o invólucro intermediário, produzindo uma
saída na camada de combinadores idêntica à compilação direta de `t`.

### 10.3 `GoalIntro` / `goal_intro()` {#10-3-goalintro-goalintro}

```verum
tactic meta dispatch_by_shape() {
    let g = goal_intro();
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(...)
    } else {
        smt
    }
}
```

`goal_intro()` captura um instantâneo da expressão do objetivo atual e
retorna um identificador que metatáticas podem desestruturar, inspecionar
ou passar para outra metatática. Táticas subsequentes que modificam o
objetivo não atualizam retroativamente o instantâneo — trata-se de um
valor, não de uma visão.

---

## 11. Leis algébricas e normalização {#11-algebraic-laws-and-normalization}

`verum_smt::tactic_laws` fornece as leis algébricas às quais todo
combinador obedece + um simplificador de ponto fixo `normalize()` que é
canalizado através de `compile_tactic` no caminho crítico. Toda tática
compilada já está em forma canônica no momento em que chega ao executor.

### 11.1 As leis {#11-1-the-laws}

| Lei | Enunciado |
|-----|-----------|
| L1 Identidade à esquerda de AndThen  | `skip ; t ≡ t` |
| L2 Identidade à direita de AndThen | `t ; skip ≡ t` |
| L3 Associatividade de AndThen  | `(a;b);c ≡ a;(b;c)` (forma canônica: associada à direita) |
| L4 Identidade à esquerda de OrElse   | `fail \| t ≡ t` |
| L5 Identidade à direita de OrElse  | `t \| fail ≡ t` |
| L7 Desdobramento zero de Repeat     | `Repeat(t, 0) ≡ skip` |
| L8 Desdobramento um de Repeat      | `Repeat(t, 1) ≡ t` |
| L9 Idempotência de OrElse (Single) | `Single(k) \| Single(k) ≡ Single(k)` |

**Não** aplicada: `t ; t ≡ t`. Os efeitos colaterais de rastreamento do
solucionador podem diferir por invocação, portanto a idempotência de
`AndThen` não é segura. L9 aplica-se apenas a folhas `Single`, onde a
segunda invocação nunca pode executar na prática (`OrElse` entra em
curto-circuito em caso de sucesso).

### 11.2 Por que a normalização importa {#11-2-why-normalization-matters}

Uma tática escrita pelo usuário `Seq(GoalIntro, body)` compila, sem a
correção, para `AndThen(skip, body)` e o executor despacha um passo
`skip` sem efeito antes de `body`. Com `normalize` conectado, toda saída
de compilação fica associada à direita com as identidades `skip`/`fail`
removidas — a forma que o executor vê é a forma que o usuário escreveu.

### 11.3 Elementos identidade {#11-3-identity-elements}

  * `skip()` — Repeat de zero iterações de Simplify (tem sucesso, sem efeito)
  * `fail()` — `Single(Custom("fail"))` (sempre falha)

`skip` e `fail` têm formas deliberadamente diferentes porque são os
elementos absorventes (identidade) de monoides *distintos* (`AndThen` vs.
`OrElse`, respectivamente).

---

## 12. Organização da biblioteca de táticas da stdlib {#12-stdlib-tactic-library-layout}

A biblioteca padrão de táticas é organizada em sete arquivos específicos
por tema sob `core.proof.tactics`:

| Arquivo | Táticas | Quantidade |
|---------|---------|------------|
| `basic.vr`       | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr`  | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr`     | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr`  | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr`     | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic` | 10 |
| `meta.vr`        | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

Total: 51 táticas declaradas. `mount core.proof.tactics.*` traz toda a
biblioteca; `mount core.proof.tactics.arithmetic.*` específico por tema
é idiomático quando você deseja apenas um subconjunto.

---

## 13. Registro de pacotes de táticas {#13-tactic-package-registry}

O registro de pacotes de táticas em nível de cog vincula nomes de
táticas na camada de dependências, em vez de na camada de intrínsecos.
Quatro classes de consumidores:

  1. **stdlib** (escopo `Stdlib`) — `core.proof.tactics.*`
  2. **projeto do usuário** (escopo `Project`) — declarações locais `@tactic`
  3. **cogs importados** (escopo `ImportedCog`) — pacotes de táticas de terceiros
  4. **CLI verify** — consulta de nomes para toda referência da DSL

### 13.1 Sombreamento {#13-1-shadowing}

Ordem de consulta:

```
Project > ImportedCog (registration order) > Stdlib
```

A primeira correspondência vence. Uma tática local do projeto sempre
sombreia a stdlib ou um cog importado com o mesmo nome. O sombreamento é
explícito, não acidental — dois cogs importados que ambos definem `auto`
não brigam; o cog registrado primeiro vence deterministicamente.

### 13.2 Registro duplicado {#13-2-duplicate-registration}

Registrar o mesmo `(package, name)` duas vezes falha com
`E701 duplicate_tactic_registration`. Registrar um pacote sob dois escopos
diferentes (por exemplo, uma vez como `Project` e outra como `Stdlib`)
falha com `E702 package_scope_conflict` — geralmente um erro de mesclagem
de manifesto.

---

## 14. Pontos de extensão {#14-extension-points}

- **Pacotes de táticas via manifestos de cog**: `cog add @math/
  ring-proofs` conecta automaticamente um pacote de táticas importado ao
  escopo `ImportedCog`.
- **Síntese de táticas orientada por SyGuS**: a estratégia `synthesize`
  estende-se da síntese de corpos de função para propor composições
  inteiras de táticas.
- **Quote/unquote para tipos dependentes**: a citação atual oferece
  suporte a proposições e termos de primeira ordem; uma citação mais rica
  para termos Π / Σ / Path é a extensão natural.
- **Perfilamento de táticas**: grafo de chamas (flamegraph) por tática
  a partir de uma execução de prova, identificando quais táticas dominam
  o tempo de busca de provas.

---

## 11. Veja também {#11-see-also}

- [Provas](./proofs.md) — a referência de táticas embutidas.
- [Núcleo confiável](./trusted-kernel.md) — o que toda tática produz em
  última instância.
- [Axiomas de framework](./framework-axioms.md) — o sistema de marcas de
  confiança herdado pelas táticas.
- [Metaprogramação](../language/meta/overview.md) — o modelo de execução
  de estágio 1 que executa as táticas.
- [Referência → táticas](../reference/tactics.md) — referência sintática
  para blocos `proof by …`.
