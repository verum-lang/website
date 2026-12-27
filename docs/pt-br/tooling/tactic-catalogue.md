---
sidebar_position: 11
title: Catálogo de táticas
description: "Documentação do Verum: Catálogo de táticas."
locale: "pt-br"
canonicalId: "tooling/tactic-catalogue"
canonicalSha256: "ba2483b3f0e466ad"
slug: "/pt-br/docs/tooling/tactic-catalogue"
---

# `verum tactic` — Catálogo de combinadores de táticas de nível industrial {#verum-tactic-industrial-grade-tactic-combinator-catalogue}

Esta página é a referência completa do sistema de táticas do Verum —
escrita para um desenvolvedor que nunca provou um teorema antes.
Começamos pelos primeiros princípios (o que *é* uma tática? por que
precisamos delas?), construímos o modelo mental da pilha de objetivos e
só então mergulhamos nos 15 combinadores canônicos e em suas leis
algébricas.

Ao final, você saberá:

- O que é um objetivo de prova e como o Verum o representa.
- Por que as provas são construídas uma tática por vez, com o núcleo
  verificando cada passo.
- Os 15 combinadores canônicos que se compõem em qualquer prova Verum.
- As 12 leis algébricas que o simplificador de provas usa para
  canonicalizar expressões de táticas.
- Como `verum tactic list / explain / laws` expõe o catálogo
  programaticamente.

Se você já conhece Coq / Lean / Isabelle, vá direto para
**[Os 15 combinadores canônicos](#the-15-canonical-combinators)**.
Se você nunca escreveu uma prova, comece aqui.

---

## Início rápido {#quick-start}

Descarregue dois teoremas de identidade algébrica com `proof by auto` no mesmo
módulo que uma `fn main()` executável:

```verum
theorem add_zero_left(x: Int): 0 + x == x {
    proof by auto
}

theorem mul_one_right(x: Int): x * 1 == x {
    proof by auto
}

fn main() {
    assert_eq(0 + 19, 19);
    assert_eq(19 * 1, 19);
    print("tactic-catalogue ok");
}
```

## O que é uma tática? {#what-is-a-tactic}

Um **teorema** é uma afirmação: "para todo inteiro `x`, se `x > 0` então
`succ(x) > 0`". Uma **prova** é a construção que justifica a afirmação.

Em uma linguagem de programação sem suporte a provas, a afirmação é
apenas um comentário. Em Verum, você escreve o teorema junto de sua
prova, e o **núcleo** — o núcleo pequeno e confiável do Verum — aceita
a prova somente se cada passo de inferência for válido. Quando o núcleo
aceita, o teorema passa a fazer parte do corpus para sempre e nenhuma
edição futura pode invalidá-lo.

Mas como *construir* a prova? Você poderia escrever o termo de prova
inteiro à mão — cada vinculação de variável, cada ascensão de tipo, cada
invocação de regra do núcleo. Para um teorema de uma linha isso é
viável; para um corpus real é impraticável. Um teorema típico em Verum
produz dezenas de aplicações de regras do núcleo internamente.

Uma **tática** é uma pequena instrução que diz "execute este passo de
prova sobre o objetivo atual". Exemplos:

- `intro` — "se o objetivo é `forall x. P(x)`, introduza `x` e reduza o
  objetivo para `P(x)`."
- `apply succ_pos` — "o lema `succ_pos` prova algo cuja conclusão
  corresponde ao meu objetivo; use-o."
- `auto` — "tente a automação padrão: simplificação, reflexividade,
  procedimentos de decisão, etc."

Você escreve provas como **sequências de táticas**. O núcleo percorre
cada tática, verifica seu efeito e ou aceita (o objetivo é descarregado)
ou rejeita (um erro informa o que deu errado). Você nunca constrói
termos do núcleo diretamente — as táticas fazem isso por você.

```verum
@verify(formal)
public theorem succ_pos(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        intro                    // introduz x e a hipótese x > 0
        apply add_pos_pos        // succ(x) = x + 1; ambas as parcelas positivas
        auto                     // descarrega quaisquer objetivos triviais restantes
    };
```

Três táticas → teorema aceito pelo núcleo. Nenhum termo bruto de prova
à vista.

---

## O modelo da pilha de objetivos {#the-goal-stack-model}

Quando o núcleo começa a verificar uma prova, ele apresenta a você um
**objetivo** (*goal*): o teorema que você está tentando provar (a
cláusula `ensures` combinada com o contexto local — variáveis, hipóteses
e lemas no escopo).

Cada tática faz uma de três coisas:

1. **Fecha o objetivo** — o núcleo marca a prova como concluída para
   esse objetivo. Nenhum trabalho adicional.
2. **Substitui o objetivo por um objetivo menor** — por exemplo, `intro`
   em `P -> Q` reduz o objetivo para `Q` (com `P` movido para o contexto
   de hipóteses).
3. **Divide o objetivo em múltiplos objetivos** — por exemplo, `split`
   em `A ∧ B` produz dois objetivos: `A` e `B`. Cada um deve ser
   descarregado separadamente.

Assim, a qualquer momento o estado da sua prova é uma **pilha de
objetivos abertos**. O corpo da prova deve terminar com a pilha vazia.
Se uma tática fecha um de três objetivos, restam dois; a próxima tática
opera sobre o topo da pilha.

Esse é o fundamento dos **combinadores de foco** abaixo (`all_goals`,
`index_focus`, `named_focus`, `per_goal_split`): eles permitem
direcionar a atenção ao longo da pilha de objetivos abertos em vez de
apenas ao topo.

---

## O que significa "verificado pelo núcleo"? {#what-does-kernel-checked-mean}

Verum segue o **princípio LCF**: apenas um núcleo pequeno (o núcleo de
provas) é confiável para construir termos de prova. Toda tática, por
mais sofisticada que seja, eventualmente emite uma aplicação de regra do
núcleo que o núcleo verifica. Se o núcleo rejeitar, a tática falha — não
há como consolidar uma prova falsa.

Isso significa que:

- Uma tática definida pelo usuário com defeito pode falhar
  explicitamente, mas não consegue produzir um teorema falso.
- Um passo de prova gerado por LLM (consulte **[Protocolo de táticas
  por LLM](/pt-br/docs/tooling/llm-tactic)**) é verificado novamente pelo
  núcleo; alucinações de LLM não podem poluir o corpus.
- Uma automação mal configurada (`auto` retornando um termo errado) é
  capturada na fronteira, não depois que a prova foi consolidada.

O núcleo é pequeno (um conjunto fixo de regras de inferência — 17 regras
de tipagem e conversão no `proof_checker` nativo portável, 25 regras
auditadas expostas por `verum audit --kernel-rules` e 38 variantes tipadas
em `verum_kernel::proof_tree::KernelRule`; consulte
**[Núcleo confiável](/pt-br/docs/verification/trusted-kernel)**). Tudo
o que você lê nesta página está **fora** do núcleo: táticas, combinadores,
simplificadores, busca de provas. O núcleo não se importa com qual tática
produziu um termo; ele apenas verifica se o termo é bem formado. Essa
separação é o que torna estrita a fronteira de confiança do Verum.

---

## Por que combinadores? {#why-combinators}

Um pequeno conjunto de táticas lida com objetivos individuais, mas você
precisa compô-las: "faça isto, depois aquilo"; "tente isto; se falhar,
tente aquilo"; "repita isto até que o objetivo pare de mudar"; "faça isto
em todo objetivo restante". Essas composições são os **combinadores**.

Verum traz exatamente 15 combinadores canônicos porque eles cobrem todo
padrão de composição sem sobreposição e sem lacunas:

| Necessidade | Combinador |
|---|---|
| executar duas táticas em ordem | `seq` (`a ; b`) |
| tentar `a`; se falhar, tentar `b` | `orelse` (`a \|\| b`) |
| tentar várias alternativas, manter a primeira que funcionar | `first_of` (`first { … }`) |
| executar uma tática até um ponto fixo | `repeat` |
| o mesmo, porém limitado por uma contagem | `repeat_n` |
| tentar uma tática; não fazer nada se falhar | `try` |
| comprometer-se a fechar completamente o objetivo | `solve` |
| uma tática que sempre tem sucesso sem fazer nada | `skip` |
| uma tática que sempre falha | `fail` |
| executar uma tática em todo objetivo aberto | `all_goals` |
| focar no i-ésimo objetivo aberto | `index_focus` |
| focar em um objetivo por rótulo | `named_focus` |
| distribuir ramos um a um pelos objetivos abertos | `per_goal_split` |
| introduzir um fato intermediário em estilo direto | `have` |
| aplicar um lema com argumentos explícitos | `apply_with` |

Juntos, eles formam uma álgebra pequena e completa. O simplificador de
provas usa as leis algébricas abaixo para canonicalizar expressões de
táticas antes que o núcleo as veja — `skip ; t` torna-se `t`,
`(t || u) || v` torna-se `t || (u || v)` e assim por diante.

---

## Exemplo trabalhado de ponta a ponta {#end-to-end-worked-example}

Vamos provar um teorema do zero usando apenas os combinadores canônicos.

A afirmação: **para todo inteiro x, se x é positivo, então x + 1 também
é positivo**.

```verum
mount core.proof.tactics.*;          // traz as táticas padrão para o escopo

@verify(formal)
public theorem succ_pos_explicit(x: Int)
    requires x > 0
    ensures x + 1 > 0
    proof by {
        // Passo 1: introduz a hipótese `x > 0` no contexto local
        // como uma hipótese nomeada `h`.
        intro h

        // Passo 2: reescreve o objetivo usando aritmética simples.
        // `linarith` é um procedimento de decisão para aritmética linear
        // sobre inteiros — ele vê `h : x > 0` e prova `x + 1 > 0`.
        linarith
    };
```

Duas táticas. O núcleo as percorre:

- `intro h` — vê `forall x. x > 0 -> x + 1 > 0` (o objetivo elaborado);
  introduz `x` e vincula `x > 0` como `h`; novo objetivo: `x + 1 > 0`.
- `linarith` — vê o objetivo `x + 1 > 0` com `h : x > 0` no escopo;
  executa o procedimento de decisão de aritmética linear; produz uma
  prova fechada; a pilha de objetivos agora está vazia.

Prova concluída. O núcleo emite o certificado, o hash de fechamento é
registrado (consulte **[Cache incremental](/pt-br/docs/tooling/incremental-cache)**),
e o teorema passa a integrar permanentemente o corpus.

Se você escrever uma tática errada — digamos `apply some_nonsense_lemma`
— o núcleo produz uma rejeição estruturada informando qual passo falhou
e por quê. Consulte **[Reparo de provas](/pt-br/docs/tooling/proof-repair)**
para conhecer o mecanismo de sugestões estruturadas que transforma essas
rejeições em correções acionáveis.

---

## Os 15 combinadores canônicos {#the-15-canonical-combinators}

O catálogo é a **única fonte da verdade** para o sistema de táticas do
Verum. O autocompletar da IDE, o gerador de documentação, o
simplificador de provas e a fixação de formato na CI leem todos dele. O
subcomando `verum tactic` expõe o catálogo programaticamente.

### Categorias {#categories}

Os 15 combinadores se agrupam em 5 categorias conceituais:

| Categoria | Membros | Papel |
|---|---|---|
| **identity** | `skip`, `fail` | Elementos neutros para `seq` / `orelse` (neutralidade algébrica). |
| **composition** | `seq`, `orelse`, `first_of` | Combinam múltiplas táticas em uma só. |
| **control** | `repeat`, `repeat_n`, `try`, `solve` | Controlam o fluxo de avaliação (laços, falha suave, guarda de descarregamento total). |
| **focus** | `all_goals`, `index_focus`, `named_focus`, `per_goal_split` | Direcionam a atenção ao longo da pilha de objetivos abertos. |
| **forward** | `have`, `apply_with` | Encadeamento direto no estilo Lean / SSReflect. |

`verum tactic list --category <C>` filtra por categoria;
`verum tactic explain <name>` exibe a documentação completa de um único
combinador.

### Identidade {#identity}

#### `skip` {#skip}

Tática identidade. Sempre tem sucesso e deixa o estado da prova
inalterado. Elemento neutro de `seq`: `skip ; t ≡ t ≡ t ; skip`.

Você nunca escreveria `skip` isoladamente, mas ela é essencial em
combinadores condicionais:

```verum
if has_hypothesis(h) { intro } else { skip }
```

Se `h` estiver no escopo, `intro` é executado; caso contrário, a
condicional colapsa em uma operação nula (*no-op*).

#### `fail` {#fail}

Tática que sempre falha. Elemento neutro de `orelse`: `fail || t ≡ t`.
Força o usuário a fornecer um ramo bem-sucedido em cadeias nas quais
cair em "não fazer nada" seria um bug:

```verum
first { specialised_tactic; fail }
//      ^^^^^^^^^^^^^^^^^^  ^^^^
//      DEVE fechar o objetivo; sem fallback.
```

### Composição {#composition}

#### `seq` (`t1 ; t2`) {#seq-t1-t2}

Composição sequencial: executa `t1` e, em seguida, executa `t2` em cada
subobjetivo resultante. Associativa; o simplificador canonicaliza para
associação à direita.

```verum
intro ; split ; auto
```

Isso executa `intro`, depois em cada objetivo aberto executa `split` e,
por fim, em cada objetivo resultante executa `auto`.

#### `orelse` (`t1 || t2`) {#orelse-t1-t2}

Escolha: tenta `primary`; se falhar, tenta `fallback`. O primeiro
sucesso vence. Muito usado em cadeias de despacho:

```verum
ring || nlinarith
```

`ring` é rápido, mas lida apenas com identidades de anel; `nlinarith` é
mais lento, porém mais geral. Tenta `ring` primeiro; na falha, recorre ao
segundo.

#### `first_of` (`first { t1; t2; … }`) {#firstof-first-t1-t2}

Escolha pelo primeiro sucesso sobre uma lista. Equivalente a `orelse`
aninhados, mas lê-se melhor a partir de três alternativas. A forma
unitária colapsa: `first_of([t]) ≡ t`.

```verum
tactic pick_solver() {
    first { refl; assumption; auto; smt }
}

// Também aceita a forma de lista com vírgulas:
tactic pick_solver_list() {
    first [ refl, assumption, auto, smt ]
}
```

### Controle {#control}

#### `repeat` {#repeat}

Repetição ilimitada. Para no ponto fixo ou quando o corpo falha / não
faz progresso. A terminação é garantida pelo detector de "objetivo
inalterado" do gerenciador de estado de prova — qualquer tática que não
avance o estado interrompe o laço.

```text
repeat { simp ; rewrite_with(assoc) }
```

Isso continua simplificando e reescrevendo até o termo estabilizar.

#### `repeat_n` (`repeat_n(count, body)`) {#repeatn-repeatn-count-body}

Repetição limitada; executa `body` no máximo `count` vezes. Dois atalhos
algébricos explorados pelo simplificador:

- `repeat_n(0, t) ≡ skip` — zero iterações não podem realizar trabalho
  algum, então colapsam.
- `repeat_n(1, t) ≡ t` — uma única iteração é apenas o corpo; a
  sobrecarga do laço só é observável para `n ≥ 2`.

#### `try` (`try { t }`) {#try-try-t}

Falha suave. Executa `body`; se falhar, o estado da prova permanece
inalterado e `try` ainda tem sucesso. Dessugara para `t || skip`.

```verum
try { norm_num } ; auto
```

Executa `norm_num` se aplicável; caso contrário, deixa o estado intacto
e segue em frente. Útil como prefixo "desejável, porém opcional".

#### `solve` (`solve { t }`) {#solve-solve-t}

**Guarda de descarregamento total.** Executa `body`; se restar qualquer
objetivo aberto, FALHA a tática inteira. Este é o contrato mais forte que
um combinador pode declarar: ele se compromete a fechar totalmente o
objetivo focado.

```verum
solve { intro ; auto }   // compromete-se a fechar totalmente o objetivo
```

Lei algébrica: `solve { skip } ≡ fail` sempre que restarem objetivos
não vazios. Use `solve` nas folhas da prova onde você espera
descarregamento total — se sua "automação" deixar um objetivo aberto por
engano, `solve` o expõe em vez de deixar a prova obter sucesso parcial
silenciosamente.

### Foco {#focus}

#### `all_goals` (`all_goals { t }`) {#allgoals-allgoals-t}

Aplica `body` a cada objetivo aberto independentemente. Falha se `body`
falhar em qualquer objetivo. Frequentemente combinado com táticas de
ramificação:

```verum
split ; all_goals { auto }
```

Depois que `split` produz dois objetivos (`A` e `B`),
`all_goals { auto }` executa `auto` em cada um.

`all_goals { skip } ≡ skip` — aplicar `skip` a todo objetivo é
operacionalmente uma operação nula.

#### `index_focus` (`i: t`) {#indexfocus-i-t}

Foca no `i`-ésimo objetivo (indexado a partir de 1). Executa `body`
somente naquele objetivo; os demais objetivos são preservados para
depois.

```text
split ; 1: { auto } ; 2: { ring }
```

Depois que `split` produz dois objetivos, executa `auto` no primeiro e
`ring` no segundo.

#### `named_focus` (`case label => t`) {#namedfocus-case-label-t}

Foca no objetivo rotulado com `label`. Rótulos de objetivos vêm de
introduções com `intro_as` / `case`.

```text
destruct h ;
  case left  => { auto } ;
  case right => { contradiction }
```

Quando `destruct h` produz dois objetivos nomeados (`left` e `right`),
cada manipulador executa apenas em seu ramo rotulado.

#### `per_goal_split` (`[t1; t2; t3]`) {#pergoalsplit-t1-t2-t3}

Distribui ramos pelos objetivos abertos um a um. Falha se a contagem de
objetivos diferir da contagem de ramos — a correspondência estrita é
intencional: descartar silenciosamente um ramo quando a contagem de
objetivos é menor que a esperada esconde erros de lógica.

```verum
split ; [ auto ; ring ]
```

O primeiro ramo trata do primeiro objetivo e o segundo ramo trata do
segundo. Se `split` produziu três objetivos em vez de dois, a tática
falha imediatamente.

### Encadeamento direto {#forward}

Combinadores em estilo direto (*forward-style*) introduzem fatos
intermediários que o restante da prova pode citar pelo nome. Isso
contrasta com o encadeamento reverso (`intro` / `apply`), que trabalha
de trás para frente a partir do objetivo.

#### `have` (`have h : T := { proof }`) {#have-have-h-t-proof}

Introdução de hipótese em estilo direto. Prova `T` via `proof`,
vincula-o como `h` e continua com o objetivo original.

```text
have h : x > 0 := { norm_num } ; rewrite_with(h)
```

Depois disso, `h` é uma hipótese que você pode citar mais adiante na
prova. Falha se `proof` não descarregar `T` — o nome vinculado só entra
no escopo em caso de sucesso.

#### `apply_with` (`apply X with [a, b, …]`) {#applywith-apply-x-with-a-b}

Aplicação de lema com instanciação explícita. Usada quando a inferência
de tipos não consegue escolher a testemunha correta. Os argumentos
substituem as variáveis de tipo do lema na ordem de declaração;
aridade incompatível falha imediatamente.

```text
apply add_comm with [a, b]
```

Equivalente em espírito a `apply add_comm; instantiate(a); instantiate(b)`,
mas em uma única linha.

---

## As 12 leis algébricas {#the-12-algebraic-laws}

O simplificador de provas explora essas identidades para canonicalizar
expressões de táticas antes da avaliação. Entendê-las é útil quando
você lê ou depura um termo de prova — o simplificador pode ter reescrito
o que você escreveu.

| Lei | Enunciado |
|---|---|
| `seq-left-identity` | `skip ; t                     ≡ t` |
| `seq-right-identity` | `t ; skip                     ≡ t` |
| `seq-associative` | `(t ; u) ; v                  ≡ t ; (u ; v)` |
| `orelse-left-identity` | `fail \|\| t                  ≡ t` |
| `orelse-right-identity` | `t \|\| fail                  ≡ t` |
| `orelse-associative` | `(t \|\| u) \|\| v            ≡ t \|\| (u \|\| v)` |
| `repeat-zero-is-skip` | `repeat_n(0, t)               ≡ skip` |
| `repeat-one-is-body` | `repeat_n(1, t)               ≡ t` |
| `try-equals-orelse-skip` | `try { t }                    ≡ t \|\| skip` |
| `solve-of-skip-fails-when-open` | `solve { skip }               ≡ fail (when goals open)` |
| `first-of-singleton-collapses` | `first_of([t])                ≡ t` |
| `all-goals-of-skip-is-skip` | `all_goals { skip }           ≡ skip` |

Cada lei está vinculada aos seus combinadores participantes no esquema
JSON abaixo.

:::note{title="O que significa &quot;valer&quot; para essas leis"}
Oito das doze possuem um predicado dedicado
(`check_andthen_left_identity` e irmãos em
`crates/verum_smt/src/tactic_laws.rs`) decidindo-as por igualdade
estrutural de árvores de combinadores; as outras quatro são exercitadas
através de `normalize()`. Uma suíte de testes unitários as cobre sobre
as táticas primitivas, e dois desses testes fixam o próprio inventário —
que `SIMPLIFIER_APPLIES` tem exatamente doze entradas e que cada lei do
catálogo aparece nele — para que nenhuma lei possa se tornar apenas
documentação silenciosamente.

Elas são verificadas como **identidades de regras de reescrita na
álgebra de combinadores**, o nível em que o simplificador as consome.
Elas não são verificadas por máquina como equivalências semânticas sobre
estados de prova: os combinadores de táticas hoje não têm um corpus de
provas do lado Verum, e `core/proof/tactics/` não contém nenhum `theorem`.
:::

---

## Superfície de CLI {#cli-surface}

```bash
verum tactic list    [--category <C>] [--format plain|json]
verum tactic explain <name>           [--format plain|json]
verum tactic laws                     [--format plain|json]
```

### `verum tactic list` {#verum-tactic-list}

Imprime cada combinador do catálogo canônico com um resumo de semântica
em uma linha. A saída em JSON entrega um esquema estável:

```json
{
  "schema_version": 1,
  "count": 15,
  "entries": [
    {
      "name": "solve",
      "category": "control",
      "signature": "solve(body: Tactic)",
      "semantics": "Total-discharge guard. Runs `body`; if any open goal remains, the whole tactic FAILS.",
      "example": "solve { intro ; auto }   // commits to fully closing the goal",
      "doc_anchor": "tactic-solve",
      "laws": ["solve-of-skip-fails-when-open"]
    }
  ]
}
```

Sem `--category`, `count` é sempre 15. Com `--category <C>`, `count` é a
cardinalidade daquela categoria. As cinco categorias somam 15.

### `verum tactic explain <name>` {#verum-tactic-explain}

Documentação completa para um único combinador: assinatura, semântica,
exemplo, as leis algébricas das quais esse combinador participa (com
exibição de `lhs ≡ rhs` e justificativa) e um `doc_anchor` estável usado
pelo gerador de documentação.

```bash
$ verum tactic explain seq
seq — composition category
─────────────────────────

Signature : seq(first: Tactic, then: Tactic)
Semantics : Sequential composition: run `first`, then run `then`
            on every resulting subgoal.

Example:
    intro ; split ; auto

Algebraic laws:
  • seq-left-identity
      skip ; t ≡ t
  • seq-right-identity
      t ; skip ≡ t
  • seq-associative
      (t ; u) ; v ≡ t ; (u ; v)

Doc anchor: #tactic-seq
```

Nomes desconhecidos produzem código de saída diferente de zero:

```text
unknown tactic 'X' — run `verum tactic list` for the full catalogue
```

### `verum tactic laws` {#verum-tactic-laws}

As 12 leis algébricas canônicas em forma de lista estruturada. Toda lei
referenciada por uma entrada de combinador DEVE aparecer neste
inventário — o catálogo é a única fonte da verdade tanto para o gerador
de documentação quanto para o simplificador de provas.

```json
{
  "schema_version": 1,
  "count": 12,
  "laws": [
    {
      "name": "seq-left-identity",
      "lhs": "skip ; t",
      "rhs": "t",
      "rationale": "skip is the left identity for sequential composition...",
      "participants": ["skip", "seq"]
    }
  ]
}
```

---

## Árvore de `mount` da biblioteca padrão {#standard-library-mount-tree}

A biblioteca padrão do Verum inclui oito módulos específicos por tópico
sob `core.proof.tactics`. Cada módulo exporta declarações `tactic` que
encapsulam os combinadores canônicos em nomes específicos do domínio:

```verum
mount core.proof.tactics.basic;        // refl, assumption, trivial, exact, by_axiom
mount core.proof.tactics.arithmetic;   // omega, linarith, nlinarith, ring, field, norm_num
mount core.proof.tactics.logical;      // intro, intro_as, split, left, right, witness,
                                       // auto, smt, blast, by_contradiction
mount core.proof.tactics.structural;   // induction, destruct, destruct_as, case, cases,
                                       // induction_on
mount core.proof.tactics.rewrite;      // simp, simp_with, rewrite, rewrite_reverse,
                                       // unfold, fold, change, symm, trans, congr
mount core.proof.tactics.combinators;  // skip, fail, seq, orelse, repeat_n,
                                       // repeat_until_done, first_of, all_goals,
                                       // focus, try_tactic, solve, case_focus,
                                       // per_goal_split
mount core.proof.tactics.forward;      // have, apply_with
mount core.proof.tactics.meta;         // quote, unquote, goal_intro, hypotheses_intro
```

Um `mount` com curinga traz toda a biblioteca para o escopo:

```verum
mount core.proof.tactics.*;
```

Para cada tática encapsulada, o combinador subjacente está documentado
nesta página; para os invólucros em si, consulte a referência por módulo
em **[Referência → táticas](/pt-br/docs/reference/tactics)**.

---

## Compondo seus próprios combinadores {#composing-your-own-combinators}

Táticas definidas pelo usuário declaradas com `tactic` são de primeira
classe — elas podem receber outras táticas como argumentos e chamar
qualquer combinador do catálogo:

```verum
// Atalho específico de domínio: tenta ring, depois linarith, depois auto.
tactic algebra_try() {
    first { ring; linarith; auto }
}

// Variante resolve-ou-falha de auto.
tactic auto_solve() {
    solve { auto }
}

// Aplica um lema com até dois argumentos inferidos.
tactic apply_or_apply_with(lem: Tactic) {
    apply(lem) || try { apply_with(lem, []) }
}
```

O simplificador aplica as 12 leis algébricas a cada expressão de tática
antes da execução, então `algebra_try() ; skip` colapsa automaticamente
para apenas `algebra_try()`.

---

## Uso em CI {#ci-usage}

Fixar o formato do catálogo é o gate padrão de CI:

```bash
# Bloqueia qualquer commit futuro que adicione / remova um combinador sem
# atualizar o restante do conjunto de ferramentas.
verum tactic list --format json | jq '.count' | grep -q '^15$'
verum tactic laws --format json | jq '.count' | grep -q '^12$'
```

Isso captura uma classe de bugs em que a superfície de táticas evolui
sem que o simplificador ou os pipelines de documentação sejam
atualizados na mesma medida.

---

## Resumo do modelo mental {#mental-model-summary}

- Uma **tática** é uma pequena instrução para um passo de prova.
- Um **corpo de prova** é uma sequência de táticas que reduz a pilha de
  objetivos abertos até ficar vazia.
- O **núcleo** verifica cada passo; táticas fora do núcleo não podem
  construir teoremas falsos.
- Um **combinador** compõe táticas: sequenciamento, escolha, iteração,
  foco e encadeamento direto.
- O Verum inclui 15 combinadores canônicos e 12 leis algébricas, todos
  expostos via `verum tactic`.
- O catálogo é a única fonte da verdade — IDE / documentação /
  simplificador / CI leem todos a partir dele.

---

## Referências cruzadas {#cross-references}

- **[Verificação → DSL de táticas](/pt-br/docs/verification/tactic-dsl)** —
  sintaxe de superfície e semântica em nível de macro para *escrever*
  táticas personalizadas.
- **[Verificação → provas](/pt-br/docs/verification/proofs)** — a
  gramática do corpo de prova e como as táticas se relacionam com o
  núcleo.
- **[Referência → táticas](/pt-br/docs/reference/tactics)** — referência
  completa por tática para cada `tactic` em `core.proof.tactics.*`.
- **[Gerador automático de artigos](/pt-br/docs/tooling/auto-paper)** —
  usa o campo `doc_anchor` para hiperlinks estáveis entre formatos.
- **[Rascunho de provas](/pt-br/docs/tooling/proof-drafting)** — quando
  você travar em um objetivo, pergunte ao mecanismo de sugestão qual
  tática aplicar em seguida.
- **[Reparo de provas](/pt-br/docs/tooling/proof-repair)** — quando o
  núcleo rejeitar uma tática, peça correções estruturadas ranqueadas ao
  mecanismo de reparo.
- **[Protocolo de táticas por LLM](/pt-br/docs/tooling/llm-tactic)** —
  o laço fail-closed no estilo LCF que permite que LLMs proponham
  táticas sem comprometer a fronteira de confiança do núcleo.
- **[Cache incremental](/pt-br/docs/tooling/incremental-cache)** — uma
  vez que uma prova é aceita, seu hash de fechamento é armazenado em
  cache para que execuções subsequentes pulem a reverificação do núcleo.
