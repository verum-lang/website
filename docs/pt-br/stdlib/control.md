---
sidebar_position: 4
title: controle
description: Continuações delimitadas — álgebra de termos shift / reset.
status: partial
status_detail: "Os testes de conformidade no interpretador em core-tests/control/continuation cobrem construção de CcTerm, análise de variáveis livres, substituição com prevenção de captura, redução de passos pequenos, normalização com orçamento e alfa-equivalência. A elevação geral de shift em contextos de avaliação e a paridade AOT nativa são acompanhadas separadamente."
locale: "pt-br"
canonicalId: "stdlib/control"
canonicalSha256: "48a9c6456d5ee581"
slug: "/pt-br/docs/stdlib/control"
---

# `core.control` — Continuações Delimitadas {#core-control-delimited-continuations}

Álgebra de termos e redutor de passos pequenos para **continuações delimitadas**
via `shift` e `reset`.

O módulo expõe o cálculo de continuações como uma estrutura de dados
juntamente com análise de variáveis livres, substituição com prevenção
de captura, redução de passos pequenos, normalização com orçamento de
passos e α-equivalência. As próprias primitivas de concorrência do Verum —
`async fn`, funções geradoras (`fn*`) e a escada de erros `Result` — não
usam continuações de primeira classe; elas são compiladas diretamente. O
que este módulo oferece é uma forma de **modelar**, **provar propriedades
de** ou **traduzir** código de linguagens que usam shift/reset:
manipuladores de efeitos em OCaml, `call/cc` delimitado em Scheme, prompts
delimitados em Racket, expressões de computação em F\# e sistemas de
efeitos algébricos.

Use este módulo quando quiser:

- Estudar operacionalmente um cálculo de continuações delimitadas.
- Traduzir um programa baseado em manipuladores de efeitos para código
  Verum sem um shift/reset em tempo de execução.
- Verificar propriedades de programas com fluxo de controle de ordem superior.

## Escolhendo um mecanismo de fluxo de controle {#choosing-a-control-flow-mechanism}

| Necessidade | Use | Por quê |
|---|---|---|
| Erros recuperáveis e retorno antecipado | `Result<T, E>` + `?` ([`core.base`](./base.md)) | Compilado diretamente sem alocação de continuações |
| Concorrência cooperativa e cancelamento estruturado | `async fn` + `Nursery` ([`core.async`](./async.md)) | Rebaixamento para máquina de estados integrado ao executor |
| Fluxos pull preguiçosos e corrotinas | Funções geradoras (`fn*`) + `Iterator` | Rebaixamento direto para máquina de estados sem captura no heap |
| Modelar, provar ou traduzir cálculos `shift` / `reset` | `core.control.continuation` | AST `CcTerm` em Verum puro, substituição com prevenção de captura e redutor de passos pequenos com orçamento |

## Estrutura do módulo {#module-shape}

| Arquivo | O que contém |
|---|---|
| `continuation.vr` | `CcTerm`, `CcStep`, construtores inteligentes, `cc_is_value`, `cc_occurs_free`, `cc_substitute`, `cc_step`, `cc_normalise`, `cc_alpha_eq` |

`core.control.continuation` é o espelho em nível de código-fonte do
núcleo de análise `verum_types::continuation_calculus` do compilador,
fornecendo tanto a álgebra de termos quanto um redutor executável de
passos pequenos em Verum puro.

## Início rápido {#quick-start}

```verum
mount core.control.continuation.{
    cc_app, cc_const, cc_lam, cc_var, cc_reset, cc_shift,
    cc_normalise, cc_alpha_eq,
};

fn main() {
    // 1. Reduz um β-redex dentro de reset: reset ((λx. x) "ok") -> "ok"
    let id = cc_lam("x", cc_var("x"));
    let beta_term = cc_reset(cc_app(id, cc_const("ok")));
    let (nf, steps) = cc_normalise(beta_term, 16);
    assert(steps >= 1);
    assert(cc_alpha_eq(nf, cc_const("ok")));

    // 2. Captura de shift de disparo único: reset (shift k. k "yielded") -> "yielded"
    let shift_term = cc_reset(cc_shift("k", cc_app(cc_var("k"), cc_const("yielded"))));
    let (shifted, _) = cc_normalise(shift_term, 32);
    assert(cc_alpha_eq(shifted, cc_const("yielded")));
    print("control quick start ok\n");
}
```

## Termos {#terms}

```verum
public type CcTerm is
    | Const { payload: Text }                                       // valor atômico
    | Var   { name: Text }                                          // x
    | Lam   { param: Text, body: Heap<CcTerm> }                     // λx. body
    | App   { func: Heap<CcTerm>, arg: Heap<CcTerm> }               // f arg
    | Reset { inner: Heap<CcTerm> }                                 // reset M
    | Shift { binder: Text, body: Heap<CcTerm> };                   // shift k. M
```

- `Const` — uma carga útil de valor atômico. O campo `Text` é um rótulo
  de formato livre; o cálculo é polimórfico sobre o domínio de valores.
- `Var`, `Lam`, `App` — o núcleo comum do cálculo lambda.
- `Reset` — um **delimitador**. Avaliar `reset M` avalia `M`
  completamente, e qualquer `shift` dentro de `M` captura até essa
  fronteira.
- `Shift` — **captura de continuação**. Dentro de `reset`, `shift k. M`
  captura a computação envolvente como `k` (um valor de continuação) e
  avalia `M` com `k` vinculado.

`CcTerm` implementa `PartialEq`, `Eq`, `Display` e `Debug`.
`PartialEq` / `Eq` verificam igualdade sintática (`λx. x` e `λy. y` são
avaliados como diferentes); use `cc_alpha_eq` para α-equivalência.

### Estrutura dos campos {#field-shape}

Os filhos de `Lam`, `App`, `Reset` e `Shift` são mantidos em `Heap<T>`
porque `CcTerm` é recursivo. A indireção no heap fornece uma
representação com tamanho conhecido para uma árvore sintática ilimitada.

## Construtores inteligentes {#smart-constructors}

```verum
public fn cc_const(payload: Text) -> CcTerm;                 // constante atômica
public fn cc_var(name: Text) -> CcTerm;                      // variável livre
public fn cc_lam(param: Text, body: CcTerm) -> CcTerm;       // abstração λ
public fn cc_app(f: CcTerm, x: CcTerm) -> CcTerm;            // aplicação
public fn cc_reset(m: CcTerm) -> CcTerm;                     // reset M
public fn cc_shift(binder: Text, body: CcTerm) -> CcTerm;    // shift k. M
```

Use os construtores inteligentes em vez de literais brutos de variantes: todos os campos das variantes de `CcTerm` são privados ao módulo em `core.control.continuation`, e os construtores inteligentes cuidam do encapsulamento em `Heap<T>`.

## Predicados {#predicates}

### `cc_is_value(t: CcTerm) -> Bool` {#ccisvalue-t-ccterm-bool}

Um termo é um **valor** se não puder ser reduzido além por conta própria.
Neste cálculo, apenas `Const` e `Lam` são valores. Variáveis, aplicações,
`reset` e `shift` não são valores.

```verum
assert(cc_is_value(cc_const("42")));
assert(cc_is_value(cc_lam("x", cc_var("x"))));
assert(!cc_is_value(cc_app(cc_lam("x", cc_var("x")), cc_const("y"))));
```

### `cc_occurs_free(t: CcTerm, name: Text) -> Bool` {#ccoccursfree-t-ccterm-name-text-bool}

Retorna `true` se `name` aparecer livre em `t` — isto é, não vinculado
por um `Lam` ou `Shift` envolvente com o mesmo nome. Usado internamente
pela substituição com prevenção de captura para decidir quando a
α-renomeação é necessária.

```verum
assert(cc_occurs_free(cc_var("x"), "x"));
assert(!cc_occurs_free(cc_lam("x", cc_var("x")), "x"));
assert(!cc_occurs_free(cc_shift("k", cc_var("k")), "k"));
```

## Substituição com prevenção de captura {#capture-avoiding-substitution}

### `cc_substitute(t: CcTerm, from: Text, to: CcTerm) -> CcTerm` {#ccsubstitute-t-ccterm-from-text-to-ccterm-ccterm}

Substitui `to` em cada ocorrência **livre** da variável chamada `from` em
`t`. Respeita o escopo dos vinculadores — ignora subtermos sombreados sob
um `Lam` ou `Shift` que revincula `from` e α-renomeia qualquer vinculador
que capturaria uma variável livre de `to`.

```verum
let e = cc_lam("y", cc_app(cc_var("x"), cc_var("y")));
// e = λy. x y
let e_sub = cc_substitute(e, "x", cc_const("hello"));
// e_sub = λy. "hello" y
```

## Regras de redução {#reduction-rules}

A semântica operacional de três regras de shift/reset:

```
(λx. M) N                  ↦ M[x := N]                      (β)
reset V                    ↦ V                              (quando V é um valor)
reset (E[shift k. M])      ↦ reset (M[k := λx. reset E[x]]) (shift-capture)
```

A **redução β** é a aplicação comum de função.

**reset-value** diz: assim que a subcomputação delimitada atinge um
valor, o delimitador é removido.

**shift-capture** é a regra distintiva. `E` é o contexto de avaliação —
tudo o que está estritamente fora de `shift`, mas dentro de `reset`. A
continuação capturada é `λx. reset E[x]`: uma função que, quando chamada
com `x`, insere `x` de volta na lacuna em `E` e reinicia o delimitador na
computação resultante de modo que qualquer `shift` adicional dentro de
`E[x]` se vincule a *este* `reset`, não a um externo. Em `cc_step`, a
regra de prompt imediato dispara como
`reset (shift k. M) ↦ reset (M[k := λx. reset x])`.

### O que torna `shift`/`reset` poderoso {#what-makes-shift-reset-powerful}

Uma continuação capturada é um **valor de primeira classe**:

- Ela pode ser **chamada zero vezes** (abortar a continuação).
- Ela pode ser **chamada uma vez** (o caso usual — comportamento no
  estilo de `yield`).
- Ela pode ser **chamada muitas vezes** (busca não determinística,
  backtracking, corrotinas).

Quase toda construção de controle de ordem superior reduz-se a um desses
padrões.

## Codificação de operadores de controle {#encoding-control-operators}

Os três padrões abaixo ilustram as codificações padrão de shift/reset na álgebra de termos. Observe que o redutor de passos pequenos de `cc_step` atualmente dispara a captura de shift apenas diretamente sob um `Reset` (`reset (shift k. M) ↦ reset (M[k := λx. reset x])`) com redução β call-by-name em `App(Lam, arg)`, em vez de elevar `shift` através de um contexto de avaliação envolvente arbitrário `E[...]`.

### `yield` (captura de disparo único) {#yield-one-shot-capture}

Um termo usando `shift` diretamente sob `reset` invoca `k` uma vez para retomar com um valor produzido:

```verum
// reset (shift k. k "yield-value")
let producer =
    cc_reset(
        cc_shift("k", cc_app(cc_var("k"), cc_const("yield-value")))
    );
```

Sob `cc_normalise(producer, 100)`, `k` é vinculado a `λx. reset x` e o termo reduz-se diretamente a `cc_const("yield-value")`.

### Tratamento de exceções (captura de disparo zero) {#exception-handling-zero-shot-capture}

Um `shift` abortivo ignora a continuação capturada `k`:

```verum
// reset (shift k. "error!")   (o corpo ignora k)
let with_exception =
    cc_reset(
        cc_shift("k", cc_const("error!"))
    );
```

Como `k` não é utilizado, a continuação capturada é descartada e `cc_normalise(with_exception, 100)` reduz-se diretamente a `cc_const("error!")`.

### Escolha não determinística (captura de múltiplos disparos) {#non-deterministic-choice-multi-shot-capture}

```verum
// reset (shift k. pair (k "left") (k "right"))
let non_det =
    cc_reset(
        cc_shift("k",
            cc_app(
                cc_app(cc_var("pair"),
                       cc_app(cc_var("k"), cc_const("left"))),
                cc_app(cc_var("k"), cc_const("right"))
            )
        )
    );
```

A continuação `k` é invocada duas vezes dentro do corpo de `shift`, reduzindo ambos os ramos (`k "left"` e `k "right"`) nos argumentos de `pair`.

## Por que o Verum oferece isso como biblioteca, não como recurso da linguagem {#why-verum-ships-this-as-a-library-not-a-language-feature}

O design do Verum escolhe um conjunto **pequeno e especializado** de
mecanismos de controle:

- `async fn` para suspensão (dessugarizado para uma máquina de estados,
  sem continuações).
- `fn*` / `async fn*` para geradores (protocolo iterador, sem continuações).
- `Result<T, E>` + `?` para erros recuperáveis (tipos soma, sem
  desenrolamento de pilha).
- `panic` + `recover` para desenrolamento de pilha (por tarefa; sem
  captura de continuação).

Essa pilha tem **custo zero**, é **interoperável com C** e é
**verificável**. Continuações delimitadas de primeira classe acrescentariam
um custo em tempo de execução — uma cópia da pilha de chamadas na captura
— e um ônus de verificação. Ao expor o cálculo como uma álgebra de termos
pura e um redutor, o Verum permite raciocinar sobre programas baseados em
continuações mantendo previsível o runtime da linguagem.

## Motor de redução {#reduction-engine}

As três regras de redução são fornecidas como um redutor de passos
pequenos juntamente com análise de variáveis livres, substituição e
α-equivalência:

```verum
public type CcStep is
    | Stepped { next: CcTerm }
    | Normal  { term: CcTerm };

public fn cc_step(t: CcTerm) -> CcStep;
public fn cc_normalise(t: CcTerm, gas: Int) -> (CcTerm, Int);
public fn cc_alpha_eq(a: CcTerm, b: CcTerm) -> Bool;
```

`CcStep` também implementa `PartialEq`, `Eq`, `Display` e `Debug`.

- `cc_step` dispara β no topo de `App`, as regras de valor e `Shift`
  imediato dentro de `Reset`, e reduz sob congruências (sob a cabeça e o
  argumento de `App`, e sob o corpo de `Reset`). Um `Shift` fora de
  qualquer `Reset` fica travado — correspondendo à semântica operacional
  do controle delimitado.
- A continuação capturada na regra de shift imediato é reificada como
  `λx. reset x` com um `x` fresco (escolhido de modo a não sombrear uma
  variável livre dentro de `body`).
- `cc_normalise(t, gas)` executa a redução até um ponto fixo com um
  orçamento rígido de passos, retornando `(final, steps_used)`.
  `steps_used < gas` garante que uma forma normal foi alcançada
  (alcançar uma forma normal no próprio passo `gas` retorna
  `steps_used == gas`).
- `cc_alpha_eq` compara termos a menos de renomeação consistente dos
  vinculadores `Lam` / `Shift`, por meio de travessia paralela com
  rastreamento de escopo como [`cbpv_alpha_eq`](/pt-br/docs/stdlib/eval).

```verum
// reset (shift k. k '5) ↦ reset ((λx. reset x) '5) ↦ reset (reset '5) ↦ reset '5 ↦ '5
let t = cc_reset(cc_shift("k",
    cc_app(cc_var("k"), cc_const("5"))));
let (norm, steps) = cc_normalise(t, 100);
```

## Status {#status}

| Arquivo | Status | Suíte de conformidade |
| --- | --- | --- |
| `mod.vr` | **partial** | — (reexportações guarda-chuva) |
| `continuation.vr` | **partial** | [core-tests/control/continuation](https://github.com/verum-lang/verum/tree/main/core-tests/control/continuation) |

## Veja também {#see-also}

- **[Async e Concorrência](/pt-br/docs/language/async-concurrency)** —
  a abordagem de suspensão escolhida pelo Verum.
- **[`stdlib/eval`](/pt-br/docs/stdlib/eval)** — álgebra de termos
  Call-by-Push-Value e redutor de passos pequenos.
- **[`stdlib/logic`](/pt-br/docs/stdlib/logic)** — lógica em nível de
  tipo, ortogonal a esta álgebra de controle.
- Artigo: *A Monadic Framework for Delimited Continuations* (Dybvig,
  Peyton Jones, Sabry).
