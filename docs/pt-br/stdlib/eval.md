---
sidebar_position: 3
title: eval
description: "Álgebra de termos Call-by-Push-Value — fundamentos para propriedades computacionais e estratégias de avaliação."
status: partial
status_detail: "Os testes de conformidade no interpretador em core-tests/eval/cbpv cobrem a álgebra CbpvTerm, classificação de kinds, predicado de valor canônico, substituição que evita captura, redução de passo pequeno, normalização com orçamento e alfa-equivalência. A paridade AOT nativa é acompanhada separadamente."
locale: "pt-br"
canonicalId: "stdlib/eval"
canonicalSha256: "bdf2b62c9f8fcfb1"
slug: "/pt-br/docs/stdlib/eval"
---

# `core.eval` — Call-by-Push-Value {#core-eval-call-by-push-value}

Álgebra de termos e redutor de passo pequeno (small-step) para **Call-by-Push-Value** (CBPV) —
o arcabouço unificador de Levy que se situa entre chamada por valor (call-by-value) e
chamada por nome (call-by-name). Este módulo é o espelho voltado ao usuário do núcleo
de análise CBPV em [`verum_types::cbpv`](/pt-br/docs/architecture/crate-map),
fornecendo a álgebra sintática, classificação de categoria sintática,
substituição que evita captura (capture-avoiding substitution), redução de passo pequeno,
normalização com orçamento e α-equivalência em Verum puro.

Use este módulo para:

- Estudar CBPV como um cálculo.
- Traduzir entre programas CBV e CBN.
- Construir IRs que precisem de um tratamento fundamentado de computações suspensas (thunked) / forçadas.
- Verificar propriedades de traduções de estratégias de avaliação.

## Por que CBPV? {#why-cbpv}

CBPV separa a sintaxe em **valores** e **computações**:

- Um **valor** é puro, copiável e apagável — variáveis, lambdas e
  thunks.
- Uma **computação** é uma ação potencialmente com efeitos. Ela **deve** ser
  sequenciada para produzir um valor; não pode ser duplicada casualmente.

Essa divisão dá à estratégia de avaliação um lar bem definido. Chamada por valor e
chamada por nome são ambas codificáveis em CBPV:

- CBV = avaliar os argumentos primeiro via `SeqTo` e depois passar valores.
- CBN = suspender os argumentos como valores `thunk (return V)` e aplicar `force`
  em cada ponto de uso.

CBPV é a representação intermediária preferida ao raciocinar sobre
avaliação preguiçosa (laziness) e estrita (strictness) juntas, razão pela qual o compilador
do Verum a utiliza para analisar funções `pure`, rebaixar código meta em estágios e verificar
a separação entre `Async` / `IO`.

## Escolhendo um modelo de avaliação {#choosing-an-evaluation-model}

| Modelo | Representação em `core.eval.cbpv` | Uso típico |
|---|---|---|
| **Chamada por valor (CBV)** | Sequencia os argumentos via `SeqTo` e depois passa termos `CbpvKind.Value` | Semântica de avaliação ansiosa (eager) e rebaixamento estrito de IR |
| **Chamada por nome (CBN)** | Suspende os argumentos com `Thunk(Return(V))` e aplica `Force` em cada ponto de uso | Semântica de avaliação preguiçosa e provas de tradução não estrita |
| **Call-by-push-value (CBPV)** | Separação explícita entre `CbpvKind.Value` e `CbpvKind.Computation` | Análise unificada da mistura estrito/preguiçoso, pureza e execução em estágios |
| **Continuações delimitadas** | [`core.control.continuation`](./control.md) (`shift` / `reset`) | Modelagem de manipuladores de efeitos e cálculos de fluxo de controle de ordem superior |

## Estrutura do módulo {#module-shape}

| Arquivo | O que contém |
|---|---|
| `cbpv.vr` | `CbpvKind`, `CbpvTerm`, `CbpvStep`, construtores inteligentes, `cbpv_kind_of`, `cbpv_is_canonical`, `cbpv_occurs_free`, `cbpv_substitute`, `cbpv_step`, `cbpv_normalise`, `cbpv_alpha_eq` |

## Início rápido {#quick-start}

```verum
mount core.eval.cbpv.{
    CbpvKind, cbpv_force, cbpv_kind_of, cbpv_normalise,
    cbpv_return, cbpv_seq_to, cbpv_thunk, cbpv_var, cbpv_alpha_eq,
};

fn main() {
    // 1. force (thunk (return x)) reduz em um passo para return x
    let probe = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    assert(cbpv_kind_of(probe) is CbpvKind.Computation);

    let term = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    let (nf, steps) = cbpv_normalise(term, 16);
    assert_eq(steps, 1);
    assert(cbpv_alpha_eq(nf, cbpv_return(cbpv_var("x"))));

    // 2. Vinculação sequencial: (return v) to y. return y -> return v
    let seq = cbpv_seq_to(cbpv_return(cbpv_var("v")), "y", cbpv_return(cbpv_var("y")));
    let (seq_nf, seq_steps) = cbpv_normalise(seq, 16);
    assert_eq(seq_steps, 1);
    assert(cbpv_alpha_eq(seq_nf, cbpv_return(cbpv_var("v"))));
    print("eval quick start ok\n");
}
```

## Kinds {#kinds}

```verum
public type CbpvKind is
    | Value
    | Computation;
```

Todo termo CBPV tem uma categoria sintática única (`CbpvKind.Value` ou
`CbpvKind.Computation`). `CbpvKind` implementa `PartialEq`, `Eq`,
`Display` e `Debug`.

## Termos {#terms}

```verum
public type CbpvTerm is
    | Var    { name: Text }                                   // x              (V)
    | Lam    { param: Text, body: Heap<CbpvTerm> }            // λx. body       (V)
    | Thunk  { inner: Heap<CbpvTerm> }                        // thunk C        (V)
    | Return { value: Heap<CbpvTerm> }                        // return V       (C)
    | SeqTo  { producer: Heap<CbpvTerm>, binder: Text,
               body: Heap<CbpvTerm> }                         // V to x. C      (C)
    | Force  { value: Heap<CbpvTerm> }                        // force V        (C)
    | App    { func: Heap<CbpvTerm>, arg: Heap<CbpvTerm> };   // V₁ V₂          (C)
```

Na codificação unificada de `core.eval.cbpv`, ambas as categorias sintáticas compartilham
um único ADT classificado por `cbpv_kind_of`:

- `Var` — referência de variável (**valor**).
- `Lam` — **valor** lambda cujo corpo é uma computação.
- `Thunk` — computação suspensa, empacotada como um **valor**.
- `Return` — eleva um valor a uma **computação** trivial.
- `SeqTo` — **computação** de sequenciamento: executa o produtor, vincula o
  valor retornado a `binder` e continua com `body`.
- `Force` — **computação** que executa uma computação em thunk.
- `App` — **computação** que aplica um termo de função a um argumento de valor.

`CbpvTerm` implementa `PartialEq`, `Eq`, `Display` e `Debug`.
`PartialEq` / `Eq` verificam igualdade sintática; use `cbpv_alpha_eq` para
α-equivalência.

## Construtores inteligentes {#smart-constructors}

Prefira estes aos construtores brutos de variantes — eles encapsulam os filhos em
`Heap<T>`:

```verum
public fn cbpv_var(name: Text) -> CbpvTerm;
public fn cbpv_lam(param: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_thunk(c: CbpvTerm) -> CbpvTerm;
public fn cbpv_return(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_seq_to(producer: CbpvTerm, binder: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_force(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_app(f: CbpvTerm, x: CbpvTerm) -> CbpvTerm;
```

## Predicados {#predicates}

### `cbpv_kind_of(t: CbpvTerm) -> CbpvKind` {#cbpvkindof-t-cbpvterm-cbpvkind}

Retorna a categoria sintática de `t`. Nunca falha — todo termo bem-formado
possui um kind único (`Var`, `Lam`, `Thunk` → `CbpvKind.Value`;
`Return`, `SeqTo`, `Force`, `App` → `CbpvKind.Computation`).

```verum
assert_eq(cbpv_kind_of(cbpv_var("x")), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_lam("x", cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_thunk(cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_return(cbpv_var("x"))), CbpvKind.Computation);
```

### `cbpv_is_canonical(t: CbpvTerm) -> Bool` {#cbpviscanonical-t-cbpvterm-bool}

Retorna `true` se `t` for um **valor canônico** — especificamente `Lam` ou
`Thunk` (não uma `Var` não instanciada e não um nó de computação como
`Return`, `SeqTo`, `Force` ou `App`).

```verum
assert(!cbpv_is_canonical(cbpv_var("x")));
assert(cbpv_is_canonical(cbpv_lam("x", cbpv_return(cbpv_var("x")))));
assert(cbpv_is_canonical(cbpv_thunk(cbpv_return(cbpv_var("x")))));
assert(!cbpv_is_canonical(cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))))));
```

## Regras de redução {#reduction-rules}

```
force (thunk C)               ↦   C                                  (force-thunk)
(return V) to x. C            ↦   C[x := V]                          (sequence-bind)
(λx. C) V                     ↦   C[x := V]                          (β)
```

Essas três regras são completas para o CBPV puro. `cbpv_step` aplica-as
no nível superior e sob congruências (sob `Force`, sob o produtor
de `SeqTo`, sob operandos de `App` e sob `Return`).

## Superfície de substituição e redução {#substitution-reduction-surface}

```verum
public fn cbpv_occurs_free(t: CbpvTerm, name: Text) -> Bool;
public fn cbpv_substitute(t: CbpvTerm, from: Text, to: CbpvTerm) -> CbpvTerm;

public type CbpvStep is
    | Stepped { next: CbpvTerm }
    | Normal  { term: CbpvTerm };

public fn cbpv_step(t: CbpvTerm) -> CbpvStep;
public fn cbpv_normalise(t: CbpvTerm, gas: Int) -> (CbpvTerm, Int);
public fn cbpv_alpha_eq(a: CbpvTerm, b: CbpvTerm) -> Bool;
```

`CbpvStep` implementa `PartialEq`, `Eq`, `Display` e `Debug`.

- `cbpv_occurs_free` verifica se `name` ocorre livre em `t` (não vinculado
  por um `Lam.param` ou `SeqTo.binder` envolvente).
- `cbpv_substitute` **evita captura**: ao descer sob um
  vinculador (binder) que capturaria uma variável livre da substituição, o
  vinculador é α-renomeado para um nome novo.
- `cbpv_step` retorna o termo de volta em ambos os ramos (`Stepped` /
  `Normal`) para que a iteração não exija clonagem — o ADT carrega
  filhos `Heap<CbpvTerm>` e a posse (ownership) é encadeada ao longo do laço.
- `cbpv_normalise(t, gas)` conduz o redutor de passo pequeno até um ponto
  fixo com um orçamento rígido de passos. Retorna `(final_term, steps_used)`;
  `steps_used < gas` significa que uma forma normal foi alcançada, `steps_used == gas`
  significa que o orçamento foi esgotado em uma redução não terminante (por exemplo,
  `ω = thunk (force x)`).
- `cbpv_alpha_eq` compara dois termos módulo renomeação consistente de variáveis
  vinculadas usando uma pilha paralela de escopos.

```verum
let prog = cbpv_app(cbpv_lam("x", cbpv_return(cbpv_var("x"))),
                    cbpv_var("y"));
let (norm, steps) = cbpv_normalise(prog, 100);
// norm ≡ return y; steps == 1.
```

## Exemplo prático — codificação CBV vs. CBN {#worked-example-cbv-vs-cbn-encoding}

Considere aplicar uma função `f` a uma computação de argumento `arg`.

### Codificação CBV (avaliar `arg` primeiro via `SeqTo`) {#cbv-encoding-evaluate-arg-first-via-seqto}

```verum
// CBV: (return arg_val) to y. (λx. return x) y
let arg = cbpv_return(cbpv_var("arg_val"));
let fn_val = cbpv_lam("x", cbpv_return(cbpv_var("x")));

let program = cbpv_seq_to(arg, "y", cbpv_app(fn_val, cbpv_var("y")));
```

O produtor do argumento executa **primeiro**, vincula seu valor retornado a `y`
e, então, passa `y` para `fn_val`.

### Codificação CBN (suspender `arg` como um `Thunk`) {#cbn-encoding-suspend-arg-as-a-thunk}

```verum
// CBN: (λx. force x) (thunk (return arg_val))
let arg = cbpv_thunk(cbpv_return(cbpv_var("arg_val")));
let fn_val = cbpv_lam("x", cbpv_force(cbpv_var("x")));

let program = cbpv_app(fn_val, arg);
```

Sob CBN, o argumento é suspenso como um thunk; cada `cbpv_force` de
`x` dentro do corpo da função executa a computação suspensa novamente.

CBPV torna ambas as formas sintaticamente explícitas para que análises possam inspecionar
e transformar a avaliação estrita e a avaliação preguiçosa de forma uniforme.

## Uso pelo compilador Verum {#use-by-the-verum-compiler}

O compilador mapeia construções no nível do usuário para CBPV em `verum_types::cbpv`
para análise de ordem de avaliação:

- Corpo de `pure fn` → uma computação CBPV pura.
- Corpo de `async fn` → uma computação CBPV com propriedades `IO`/`Async`.
- Expressões `@const` → computações CBPV avaliadas em tempo de compilação.
- Produções (yields) de geradores `fn*` → `SeqTo` CBPV com um vinculador retomável.

O rebaixamento interno do compilador não é exposto como API de usuário — este
módulo fornece a álgebra de termos e o redutor correspondentes no espaço do usuário.

## Limitações {#limitations}

O módulo é intencionalmente focado:

- Sem verificador estático de julgamentos de kind/tipo — `cbpv_kind_of` classifica
  nós individuais, enquanto a verificação completa de kind e tipo reside em
  `verum_types::cbpv`.
- Sem camada de efeitos algébricos — o Verum rastreia efeitos colaterais com
  **propriedades computacionais** inferidas a partir do código, não com operadores de efeito
  CBPV e sem um sistema de efeitos algébricos.

## Relação com `core.control` {#relationship-to-core-control}

Ambos os módulos expõem álgebras de termos e redutores de passo pequeno para
estudos de fluxo de controle e avaliação:

| Módulo | Cálculo |
|---|---|
| `core.control` | Continuações delimitadas (`shift`/`reset`). |
| `core.eval` | Call-by-push-value (CBPV). |

Eles são **ortogonais** — cada um atende a um tipo diferente de estudo semântico.
CBPV é o lar canônico para semântica monádica e análise de ordem de avaliação;
shift/reset é o lar canônico para controle delimitado expressivo
(corrotinas, backtracking, manipuladores).

## Status {#status}

| Arquivo | Status | Suíte de conformidade |
| --- | --- | --- |
| `mod.vr` | **partial** | — (reexportações guarda-chuva) |
| `cbpv.vr` | **partial** | [core-tests/eval/cbpv](https://github.com/verum-lang/verum/tree/main/core-tests/eval/cbpv) |

## Veja também {#see-also}

- **[`stdlib/control`](/pt-br/docs/stdlib/control)** — continuações
  delimitadas.
- **[Funções → modificadores](/pt-br/docs/language/functions#function-modifiers)**
  — `pure` utiliza o fragmento puro de CBPV.
- **[Arquitetura → pipeline de compilação](/pt-br/docs/architecture/compilation-pipeline)**
  — onde CBPV se encaixa no rebaixamento.
- Artigo: *Call-by-Push-Value: A Subsuming Paradigm* (Paul Blain Levy,
  2003).
