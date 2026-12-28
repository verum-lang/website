---
sidebar_position: 6
title: "DSL de Táticas"
description: "Documentação do Verum: DSL de Táticas."
locale: "pt-br"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "8288e313aa223c03"
slug: "/pt-br/docs/verification/tactic-dsl"
---

# DSL de Táticas {#tactic-dsl}

> Uma tática é uma estratégia de prova estruturada que transforma ou fecha
> um objetivo de prova. A DSL de táticas do Verum é integrada diretamente à
> gramática por meio da palavra-chave `tactic`, compõe-se através de uma
> camada algébrica de combinadores e fornece uma biblioteca padrão com 56
> táticas distribuídas em oito módulos específicos por tema sob
> `core.proof.tactics`.

As táticas embutidas descritas em [Provas](./proofs.md) formam as
primitivas da DSL; bibliotecas de usuário e a biblioteca padrão constroem
estratégias de mais alto nível exatamente sobre a mesma superfície. Esta
página cobre declarações personalizadas de `tactic`, tipos de estado de
prova, álgebra de combinadores, primitivas de metaprogramação e a
organização da biblioteca padrão.

:::note{title="Formas de superfície e fronteira de confiança"}
Táticas personalizadas são declaradas com a palavra-chave `tactic`
(`tactic name(...) { ... }`), não como atributos. Todas as táticas —
embutidas, da biblioteca padrão e de autoria do usuário — vivem fora da
base de computação confiável do Verum: qualquer termo de prova que uma
tática construa é reverificado por `verum_kernel`, e táticas apoiadas em
SMT permanecem sujeitas à fronteira de confiança do solucionador
(`replay_smt_cert` retorna `Err(KernelError.UnsupportedSmtCertificate)` em
vez de admitir rastros opacos de solucionadores como derivações do
núcleo).
:::

---

## Início rápido — táticas personalizadas e teoremas verificados {#quick-start}

Declare combinadores de tática reutilizáveis com a palavra-chave `tactic` ao lado
de teoremas `@verify(formal)` descarregados por táticas embutidas (`auto`,
`omega`, `cases`, `refl`, `apply`):

```verum
tactic arith_close() {
    first {
        refl;
        ring;
        omega;
        auto
    }
}

@verify(formal)
theorem conjunction_product(n: Int)
    requires n == 7
    ensures n * 6 == 42 && n - 1 == 6
    proof by auto;
```

Execute `verum verify` para verificar os tipos da declaração de tática e descarregar
o teorema por meio do solucionador e do núcleo de prova:

```bash
$ verum verify src/identities.vr
  Finished Verification complete
```

:::note{title="Limite atual de expansão de táticas"}
Declarações `tactic` definidas pelo usuário são analisadas sintaticamente, verificadas quanto aos tipos e compiladas por
`compile_tactic` / `tactic_laws::normalize()`. O despacho direto na busca de provas
de táticas nomeadas personalizadas a partir de `proof by custom_tactic()` ainda está
sendo conectado ao `verum verify`; use táticas embutidas (`auto`, `omega`,
`cases`, `refl`, `apply`) para descarregar obrigações de ponta a ponta hoje.
:::

---

### Exemplo executável de tática {#runnable-tactic-example}

Execute um arquivo autônomo cujo teorema é fechado pela tática embutida `auto` ao lado de uma função `main` executável:

```verum
/// A theorem closed by the built-in `auto` tactic alongside an executable check.
theorem sum_triangle_bound(a: Int, b: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000
    ensures a + b >= a && a + b >= b
{
    proof by auto
}

fn bounded_add(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let s = bounded_add(120, 80);
    assert_eq(s, 200);
    print(f"tactic-dsl verified sum: {s}");
}
```

## 1. O modelo de execução {#1-the-execution-model}

Uma tática executa durante a fase de busca de provas de `verum verify`,
depois que o verificador de tipos elaborou o enunciado do teorema e antes
da validação do termo de prova.

```mermaid
flowchart LR
    A[Enunciado do teorema<br/>AST elaborada] --> B[Analisador de táticas<br/>TacticExpr]
    B --> C[compile_tactic +<br/>tactic_laws::normalize]
    C --> D[Executor de<br/>TacticCombinator]
    D -->|subobjetivos| D
    D -->|termo de prova| E[Validação pelo núcleo]
    E --> F[Teorema verificado]
```

Expressões de tática de superfície (`tactic_expr` em `grammar/verum.ebnf`)
são analisadas em `verum_ast::decl::TacticExpr` (distinta da representação
interna `verum_smt::user_tactic::TacticExpr`), compiladas em árvores
`TacticCombinator` via `compile_tactic` e normalizadas por
`verum_smt::tactic_laws::normalize()` antes da execução.

No nível da biblioteca padrão do Verum (`core.math.tactics`), a execução
de táticas é modelada por meio de `ProofState` e `TacticResult`:

| Variante | Semântica |
|---|---|
| `TacticResult.Success { remaining_goals }` | A tática teve sucesso; uma lista `remaining_goals` vazia fecha a prova, enquanto entradas não vazias representam subobjetivos em aberto. |
| `TacticResult.Failure { reason }` | A tática não conseguiu fechar ou avançar o objetivo; `reason` carrega o texto de diagnóstico. |

---

## 2. Escrevendo uma tática {#2-writing-a-tactic}

### 2.1 Gramática de declaração {#2-1-declaration-grammar}

Táticas personalizadas são declaradas com a palavra-chave `tactic`
(`tactic_decl` em `grammar/verum.ebnf`):

```verum
tactic name<T: Bound>(param: Type = default) {
    // vinculações let, if/else, match, fail(...) e expressões de tática
}
```

Os parâmetros aceitam tanto tipos da DSL de táticas (`Expr`, `Type`,
`Tactic`, `Hypothesis`, `Int`, `Prop`) quanto tipos Verum concretos
arbitrários (como `Float`, `Text`, `List<Expr>`, `Maybe<TacticProp>`), com
valores padrão opcionais.

```verum
tactic trivial_close() {
    first {
        refl;
        assumption;
        simp
    }
}

tactic rewrite_then_smt(eq: Expr) {
    rewrite(eq);
    try { simp } else { skip };
    smt
}
```

Táticas polimórficas parametrizadas podem restringir parâmetros de tipo e
compor outras táticas nomeadas:

```verum
tactic category_law<C: Category>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}
```

Dentro do bloco de prova de um teorema, invoque táticas personalizadas pelo
nome (com argumentos de tipo opcionais e parênteses):

```verum
tactic ring_law() {
    ring
}

theorem add_mul_comm(a: Int, b: Int, c: Int):
    a * (b + c) == a * b + a * c
{
    proof by ring_law()
}
```

### 2.2 Estado de prova e tipos de objetivo (`core.math.tactics`) {#2-2-proof-state-and-goal-types-core-math-tactics}

A biblioteca padrão expõe o modelo de dados de estado de prova em
`core/math/tactics.vr`:

```verum
// Fonte: `core/math/tactics.vr`
public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };

public type Hypothesis is {
    name: Text,
    hyp:  TacticProp,
};

public type Goal is {
    proposition: TacticProp,
    hypotheses:  List<Hypothesis>,
    label:       Maybe<Text>,
};

public type ProofState is {
    goals:       List<Goal>,
    focus_depth: Int,
    dirty:       Bool,
};

public type ProofContext is {
    module_path: Text,
    verbosity:   Int,
    auto_smt:    Bool,
};
```

Funções auxiliares em `core.math.tactics` manipulam `ProofState`
diretamente:

- `new_proof_state(goals: List<TacticProp>) -> ProofState` — constrói um
  estado de prova inicial a partir de proposições de nível superior.
- `apply_tactic(state: ProofState, tactic_fn: fn(ProofState) -> TacticResult) -> TacticResult`
  — aplica uma função de tática que transforma o estado.
- `all_solved(state: ProofState) -> Bool` — retorna `true` quando
  `state.goals` está vazia.
- `push_hypothesis(state: ProofState, name: Text, hyp: TacticProp) -> ProofState`
  — prefixa uma hipótese local ao objetivo em foco.
- `close_goal(state: ProofState) -> ProofState` — descarta o objetivo em
  foco após sua descarga.

### 2.3 Fluxo de controle dentro de blocos de tática {#2-3-control-flow-inside-tactic-blocks}

Corpos de blocos de tática (`tactic_stmt` em `grammar/verum.ebnf`) dão
suporte a vinculações `let` locais, cadeias `if`/`else`, despacho via
`match` e saídas explícitas `fail(expr)`:

```verum
tactic oracle_checked(goal: TacticProp, confidence: Float = 0.9) {
    let candidates = @llm_oracle(goal);
    let best = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            all_goals {
                try { smt } else {
                    fail("oracle candidate rejected by SMT backend")
                }
            }
        },
        Maybe.None => fail(f"oracle confidence below threshold ({confidence})"),
    }
}
```

:::warning{title="@llm_oracle não é uma metafunção registrada"}
`@llm_oracle` não está registrado em `verum_ast::meta_fn::REGISTRY`. Em posição
de expressão comum, chamar um `@name(...)` desconhecido é recusado com
`error<E0410>: unknown meta-function`. Dentro do corpo de um `tactic`, o corpo é
analisado sem verificação de metafunções em posição de expressão; leia o bloco
acima como o formato pretendido de uma tática de oráculo, e não como um oráculo
executável em tempo de execução.
:::

### 2.4 Composição e combinadores {#2-4-composition-and-combinators}

Táticas compõem-se com os combinadores em forma de bloco e de lista
definidos por `grammar/verum.ebnf` (`tactic_expr`):

```verum
// Tenta alternativas em ordem; o primeiro sucesso vence (a forma em bloco usa `;`).
tactic try_first_block() {
    first { refl; assumption; simp; smt }
}

// A forma em lista usa `,` dentro de colchetes.
tactic try_first_list() {
    first [refl, assumption, simp, smt]
}

// Composição sequencial: aplica a primeira e depois aplica a segunda aos subobjetivos.
tactic split_and_close() {
    split; auto
}

// Tenta com fallback explícito.
tactic ring_or_smt() {
    try { ring } else { smt }
}

// Repete até o ponto fixo (`repeat(n)` é reservado em grammar/verum.ebnf
// e ainda não é aceito por verum_fast_parser).
tactic simplify_loop() {
    repeat { simp }
}

// Aplica a todo objetivo restante em aberto, ou foca o objetivo ativo (`focus(n)`
// é reservado em grammar/verum.ebnf e ainda não é aceito por verum_fast_parser).
tactic finish_goals() {
    all_goals { auto };
    focus { assumption }
}
```

---

## 3. Combinadores de tática: a álgebra {#3-tactic-combinators-the-algebra}

Internamente, `compile_tactic` rebaixa expressões de tática de superfície
para árvores `TacticCombinator` (`Single`, `AndThen`, `OrElse`, `Repeat`,
`TryFor`, `WithParams`, `IfThenElse`, `ParOr`).

Doze leis semânticas governam esses combinadores. A lista completa reside
no [catálogo de táticas](/pt-br/docs/tooling/tactic-catalogue#the-12-algebraic-laws),
respaldada por `crates/verum_smt/src/tactic_laws.rs` — a fonte única da
verdade lida pelo simplificador, pela CLI `verum tactic laws` e por
`verum_verification::tactic_combinator`.

Duas identidades algébricas são especialmente importantes:

- O elemento identidade para composição sequencial (`;`) é **`skip`**
  (uma repetição de zero iterações de `Simplify`: tem sucesso sem efeito).
- O elemento identidade para alternância (`|`) é **`fail`**
  (`Single(Custom("fail"))`: sempre falha).

A composição sequencial `(; , skip)` e a alternância `(| , fail)` formam,
cada uma, um monoide, possibilitando a normalização canônica sem alterar
a semântica da prova.

---

## 4. Leis algébricas e normalização {#4-algebraic-laws-and-normalization}

`verum_smt::tactic_laws::normalize()` é um simplificador de ponto fixo
invocado sobre toda saída `Ok` de `compile_tactic`. Quando uma tática
compilada chega ao executor, a associação à direita e a eliminação de
identidades já foram executadas.

### 4.1 Leis centrais de reescrita {#4-1-core-rewrite-laws}

| Lei | Enunciado |
|---|---|
| L1 Identidade à esquerda de AndThen | `skip ; t ≡ t` |
| L2 Identidade à direita de AndThen | `t ; skip ≡ t` |
| L3 Associatividade de AndThen | `(a ; b) ; c ≡ a ; (b ; c)` (forma canônica associada à direita) |
| L4 Identidade à esquerda de OrElse | `fail \| t ≡ t` |
| L5 Identidade à direita de OrElse | `t \| fail ≡ t` |
| L6 Associatividade de OrElse | `(a \| b) \| c ≡ a \| (b \| c)` (forma canônica associada à direita) |
| L7 Desdobramento zero de Repeat | `Repeat(t, 0) ≡ skip` |
| L8 Desdobramento um de Repeat | `Repeat(t, 1) ≡ t` |
| L9 Idempotência de OrElse (Single) | `Single(k) \| Single(k) ≡ Single(k)` |

**Não** simplificada: `t ; t ≡ t`. Efeitos colaterais no rastro do
solucionador e contadores de estatísticas podem diferir entre invocações
repetidas, portanto a idempotência de `AndThen` é deliberadamente
omitida. L9 aplica-se apenas a táticas folha `Single`, em que o
curto-circuito garante que o segundo ramo nunca executa se o primeiro
tiver sucesso.

### 4.2 Por que a normalização importa {#4-2-why-normalization-matters}

Nós de metaprogramação como `Quote` e `GoalIntro` compilam para passos
`skip` na camada de combinadores. Executar `normalize()` dentro de
`compile_tactic` elimina invólucros redundantes `AndThen(skip, body)` e
produz árvores canônicas determinísticas de combinadores, de modo que
táticas estruturalmente equivalentes se comparem como iguais entre
pacotes.

---

## 5. Primitivas de metaprogramação {#5-meta-programming-primitives}

Quatro metatáticas da biblioteca padrão residem em
`core/proof/tactics/meta.vr` e mapeiam para as variantes `Quote`,
`Unquote` e `GoalIntro` de `verum_smt::user_tactic::TacticExpr`:

### 5.1 `quote { ... }` {#5-1-quote}

```verum
tactic defer_auto() {
    let handle = quote { auto; simp };
    unquote(handle)
}
```

`quote { ... }` captura uma expressão de tática como um valor de primeira
classe sem executá-la. (Não há abreviação com crase no analisador léxico;
`quote { ... }` é a forma da gramática.) Na compilação, `Quote(t)` é
rebaixado para `skip()` — os efeitos da tática interna não disparam até
que um `unquote` correspondente a execute.

### 5.2 `unquote(handle)` {#5-2-unquote-handle}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { unquote(handle) } else { smt }
}
```

`unquote(handle)` enxerta uma tática citada no contexto de prova atual e
a executa. A invariante de ida e volta `Unquote(Quote(t)) ≡ t` é imposta
estruturalmente por `compile_tactic`, que remove diretamente invólucros
redundantes de quote/unquote.

### 5.3 `goal_intro` e `hypotheses_intro` {#5-3-goalintro-and-hypothesesintro}

```verum
tactic dispatch_by_shape() {
    let g = goal_intro;
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(0)
    } else {
        smt
    }
}
```

`goal_intro` captura um instantâneo do objetivo de prova atual em um
identificador local que pode ser inspecionado ou passado para táticas
auxiliares; `hypotheses_intro` captura um instantâneo da lista de
hipóteses locais. Táticas subsequentes que transformam o estado de prova
não modificam retroativamente um instantâneo anterior.

---

## 6. Provas e táticas conscientes de axiomas de framework {#6-framework-axiom-aware-tactics}

Coloque atributos `@framework(id, "citation")` em declarações `axiom`,
`theorem`, `lemma` ou `corollary` (`verum_fast_parser` atualmente descarta
atributos externos em itens `tactic`, e `verum audit --framework-axioms`
inspeciona declarações `Theorem`, `Lemma`, `Corollary` e `Axiom`):

```verum
@framework(baez_dolan, "HDA §4.2")
axiom baez_dolan_aut_g2() -> Bool;

tactic g2_symmetry() {
    by_axiom("baez_dolan_aut_g2")
}
```

O identificador de framework em `@framework(id, "citation")` é um
identificador sem aspas (não um literal de string). Para inspecionar
cada citação de framework no projeto e rastrear quais teoremas dependem
de um dado axioma, execute:

```bash
verum audit --framework-axioms
verum audit --dependent-theorems baez_dolan_aut_g2
```

Consulte [Axiomas de framework](./framework-axioms.md) para o modelo de
confiança e as regras de citação.

---

## 7. Diagnósticos e perfilamento {#7-diagnostics-and-profiling}

### 7.1 Diagnósticos de falha de tática {#7-1-tactic-failure-diagnostics}

Quando uma tática falha ao fechar um objetivo, o verificador relata o
passo da tática que falhou juntamente com o objetivo residual e as
hipóteses no escopo:

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |     ensures is_sorted(result)
18 | {
19 |     proof by split; all_goals { induction_on(xs) }
   |                                 ^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }
```

### 7.2 Perfilando o tempo de verificação {#7-2-profiling-verification-time}

Use `--profile-obligation` para inspecionar o tempo de verificação por
obrigação (incluindo provas de teoremas e verificações de contratos) e
`verum smt-stats` para estatísticas agregadas do solucionador e por
teoria:

```bash
verum verify src/sort.vr --profile-obligation --export report.json
verum smt-stats
verum smt-stats --json
```

---

## 8. Empacotamento modular de táticas {#8-modular-tactic-packaging}

Para compartilhar uma família de táticas específicas de domínio entre
módulos ou cogs, declare itens `tactic` parametrizados em um módulo
dedicado e reexporte-os com `public mount`:

```verum
module my_cog.ring_tactics;

public tactic apply_ring_law(law: Expr) {
    rewrite(law);
    simp
}

public tactic ring_normalize() {
    repeat {
        first {
            rewrite(ring_add_comm);
            rewrite(ring_mul_comm);
            rewrite(ring_distributive_left);
        }
    };
    simp
}
```

Módulos a jusante montam a família inteira com
`mount my_cog.ring_tactics.*;`, exatamente como `core.proof.tactics`
reexporta seus oito submódulos.

---

## 9. Testando táticas {#9-testing-tactics}

Teste funções auxiliares de estado de prova com funções `@test` padrão e
exercite declarações `tactic` personalizadas em declarações `theorem`
representativas:

```verum
mount core.math.tactics.{
    TacticProp, TacticResult, ProofState,
    new_proof_state, close_goal, all_solved,
};

@test
fn test_close_single_goal() {
    let st = new_proof_state([TacticProp(1)]);
    assert(!all_solved(st));
    let done = close_goal(st);
    assert(all_solved(done));
}

theorem ring_smoke(a: Int, b: Int): a + b == b + a {
    proof by ring_law()
}
```

Execute testes unitários com `verum test` (filtrando com `--filter`) e
verifique teoremas descarregados por táticas com `verum verify`:

```bash
verum test --filter test_close_single_goal
verum verify src/tactics_test.vr
```

---

## 10. Diretrizes de autoria {#10-authoring-guidelines}

Mantenha táticas personalizadas previsíveis e fáceis de manter seguindo
cinco regras práticas:

1. **Proteja os laços `repeat`.** `repeat { smt }` ilimitado pode ficar em
   laço infinito em objetivos indecidíveis; prefira passos de simplificação
   que terminam ou envolva passos falíveis em `try { ... } else { ... }`
   (observe que `repeat(n)` limitado é reservado na EBNF e ainda não é
   analisado).
2. **Evite nomes de hipóteses frágeis.** Usuários renomeiam vinculações
   locais; prefira táticas que buscam pela forma da proposição
   (`assumption`, `contradiction`, `rewrite`) em vez de fixar nomes de
   variáveis locais.
3. **Mantenha as táticas puras.** Táticas executam durante a elaboração
   e busca de provas; não dependa de E/S externa ou de estado mutável
   oculto.
4. **Forneça motivos claros de falha.** Ao chamar `fail(...)`, inclua o
   pré-requisito ausente ou a forma de objetivo não suportada para que os
   chamadores possam agir sobre o diagnóstico.
5. **Sempre cite axiomas de framework.** Todo marcador
   `@framework(id, "citation")` deve carregar uma string de citação não
   vazia; marcadores malformados falham em
   `verum audit --framework-axioms`.

---

## 11. Organização da biblioteca de táticas da stdlib {#11-stdlib-tactic-library-layout}

A biblioteca padrão de táticas (`core/proof/tactics/`) é organizada em
**oito** arquivos específicos por tema declarando **56** táticas (todas
reexportadas publicamente por `core/proof/tactics/mod.vr`):

| Arquivo | Táticas | Quantidade |
|---|---|:---:|
| `basic.vr` | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr` | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr` | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr` | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr` | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic`, `solve`, `case_focus`, `per_goal_split` | 13 |
| `forward.vr` | `have`, `apply_with` | 2 |
| `meta.vr` | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

Total: **56 táticas declaradas** em **8 arquivos**.
`mount core.proof.tactics.*;` traz toda a biblioteca para o escopo;
importações específicas por tema como
`mount core.proof.tactics.arithmetic.*;` são idiomáticas quando apenas
uma família é necessária.

Táticas algébricas, categóricas e de HoTT específicas de domínio
(`ring_law`, `field_law`, `group_law`, `lattice_law`, `category_law`,
`category_simp`, `functor_law`, `cubical`, `descent_check`, `topos_simp`,
`homotopy`, `oracle`, `norm_num`, `decide`, `assumption`,
`contradiction`) também residem em `core.math.tactics`.

---

## 12. Registro de pacotes de táticas {#12-tactic-package-registry}

`verum_smt::tactic_registry::TacticPackageRegistry` vincula nomes de
táticas na camada de dependência de cog, em vez de intrínsecos fixados
no compilador. Ele atende a quatro escopos de consumidores:

1. **Stdlib (escopo `Stdlib`)** — `core.proof.tactics.*`.
2. **Projeto do usuário (escopo `Project`)** — declarações locais de
   `tactic` nos arquivos `.vr` do projeto atual.
3. **Cogs importados (escopo `ImportedCog`)** — pacotes de táticas de
   terceiros adicionados ao manifesto do projeto (por exemplo, via
   `verum deps add <package>`).
4. **CLI do verificador** — resolução de nomes para referências de tática
   em scripts de prova.

### 12.1 Sombreamento {#12-1-shadowing}

A consulta pesquisa os escopos em ordem determinística de precedência:

```text
Project > ImportedCog (ordem de registro) > Stdlib
```

A primeira correspondência vence. Uma tática local do projeto sombreia
uma tática de cog importado ou da stdlib com o mesmo nome e, entre cogs
importados, o pacote registrado anteriormente vence de forma
determinística.

### 12.2 Registro duplicado e conflitos de escopo {#12-2-duplicate-registration-and-scope-conflicts}

Registrar o mesmo par `(package, name)` duas vezes retorna
`E701 duplicate_tactic_registration`. Registrar um pacote sob dois
escopos diferentes (por exemplo, uma vez como `Project` e outra como
`Stdlib`) retorna `E702 package_scope_conflict`.

---

## 13. Veja também {#13-see-also}

- [Provas](./proofs.md) — táticas embutidas e sintaxe de prova estruturada.
- [Ferramental → Catálogo de táticas](../tooling/tactic-catalogue.md) — as 12 leis algébricas de combinadores e subcomandos da CLI `verum tactic`.
- [Núcleo confiável](./trusted-kernel.md) — as regras do núcleo que verificam termos de prova nativos.
- [Axiomas de framework](./framework-axioms.md) — citações explícitas de confiança auditadas em um corpus.
- [Referência → táticas](../reference/tactics.md) — referência sintática para blocos `proof by …`.
