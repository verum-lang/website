---
sidebar_position: 2
title: "Reflexão de Refinamento"
description: "Funções puras tornam-se definições SMT, de modo que refinamentos e teoremas possam usar o vocabulário que o programa já utiliza."
locale: "pt-br"
canonicalId: "verification/refinement-reflection"
canonicalSha256: "a1d0957597ec9ee6"
slug: "/pt-br/docs/verification/refinement-reflection"
---

# Reflexão de Refinamento {#refinement-reflection}

Predicados de refinamento e objetivos de teoremas podem chamar suas
próprias funções — mas o motor de verificação só sabe o que uma chamada
*significa* se a função tiver sido **refletida** na lógica SMT. A reflexão
é a forma como o Verum estende o vocabulário de refinamento com os
predicados que um programa já define.

Esta página explica o que é refletido, no que uma função refletida se
transforma e onde se situa a fronteira da reflexão.

## Início rápido {#quick-start}

Defina um predicado puro e livre de contextos (`is_even`) e use-o diretamente em uma
pós-condição `@verify(formal)` (`where ensures is_even(result)`):

```verum
public pure fn is_even(n: Int) -> Bool {
    n % 2 == 0
}

@verify(formal)
fn make_even(n: Int) -> Int
    where ensures is_even(result)
{
    if is_even(n) { n } else { n + 1 }
}

fn main() {
    assert(is_even(make_even(7)));
    assert_eq(make_even(7), 8);
    assert_eq(make_even(10), 10);
    print(f"reflection ok: {make_even(7)}");
}
```

## O problema {#the-problem}

A linguagem de refinamento é decidível de propósito: aritmética,
booleanos, comparações. É por isso que `self.len() > 0` não precisa de
anotações extras.

Invariantes realistas precisam de predicados de domínio. Uma testemunha
está completa? Uma árvore está balanceada? Uma configuração satisfaz suas
condições de camada? Esses predicados são seus; o motor de verificação não
os conhece a menos que seja informado.

O *como* informar importa. Um `p(w)` não refletido chega ao motor de
verificação como uma aplicação opaca sem axioma definidor: objetivos que
o mencionam não são nem verdadeiros nem falsos, ficam sem restrição — o
que aparece como um objetivo não provado mesmo quando o fato está
disponível literalmente como hipótese.

## O que é refletido {#what-gets-reflected}

A reflexão é automática — não há nenhum atributo a escrever. Toda função
no módulo é oferecida ao refletor, e recebe um axioma definidor quando é:

- **Livre de contextos** — não declara contextos (`using [...]` torna uma
  função inelegível; seu resultado pode depender de estado injetado).
- **Parametrizada com um corpo** — funções nulárias são constantes em vez
  de definições desdobradas, e declarações sem corpo não têm nada a
  desdobrar.
- **Dobrável em uma única expressão** — o corpo é uma expressão, ou um
  bloco terminado em uma expressão final cujas instruções consistem em
  vinculações `let`, reatribuições simples `=` a variáveis introduzidas
  localmente, guardas de retorno antecipado (`if c { return e; }`) e laços
  `while` de contagem de iterações constante (desenrolados dentro dos
  orçamentos da dobra de 256 instruções e de contagem de nós
  `VERUM_FOLD_TERM_BUDGET`, com padrão de 200.000 nós).
- **Expressível** — o corpo dobrado traduz-se para o fragmento SMT-LIB
  abaixo.

Quando uma função declarada `pure` (e que não é `async`, geradora,
`extern` nem `throws`) tem um corpo que não pode ser dobrado ou traduzido
— por exemplo, um laço com limite dinâmico ou um operador não suportado —
a reflexão emite uma **declaração opaca** `(declare-fun f (S…) R)` sem
axioma definidor. Isso preserva a congruência (`f(x) == f(x)`) e mantém
bem-formados os objetivos que nomeiam `f` sem arriscar um axioma
incorreto. Funções não-`pure`, nulárias, sem corpo ou com contextos são
recusadas completamente. Nenhum axioma incorreto jamais é emitido — o
tradutor recusa ou permanece opaco em vez de aproximar.

```verum
// Refletida: pura, uma expressão, parametrizada.
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}

// Refletida: vinculações `let` dobram-se na expressão final.
public pure fn doubled_differs(n: Int) -> Bool {
    let d = n + n;
    d != n + 1
}

// Refletida: guardas de retorno antecipado tornam-se `if … else` aninhados,
// que é como uma comparação lexicográfica é escrita.
public pure fn older(a: &Version, b: &Version) -> Bool {
    if a.major != b.major {
        return a.major < b.major;
    }
    if a.minor != b.minor {
        return a.minor < b.minor;
    }
    a.patch < b.patch
}

// Refletida: acesso a campo sobre uma testemunha de registro.
public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

// Refletida: um agregado sobre outras funções refletidas.
public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

## O que o tradutor expressa {#what-the-translator-expresses}

`verum_smt::expr_to_smtlib` cobre:

| Verum | SMT-LIB |
|---|---|
| literais inteiros / booleanos / ponto flutuante | `42`, `true`, `3.5` |
| parâmetros e variáveis | símbolos simples |
| `+ - * / %` | `+ - * div mod` |
| `& \| ^` em inteiros | ida e volta `int2bv` / `bv2nat` de 64 bits com sinal |
| `== != < <= > >=` | `= (not (= …)) < <= > >=` |
| `&& \|\| ! =>` | `and or not =>` |
| `if c { t } else { e }` | `(ite c t e)` |
| `f(a, b)` | `(f a b)` |
| `match k { K.A => …, K.B => … }` sobre variantes nulárias | cadeia `ite` da direita para a esquerda guardada por `(= k path_K.A)` |
| `match r { K.A(x) => … }` vinculando uma carga útil | guardada por `(Verum!is!K!A r)`, com `x` vinculado a `(Verum!payload!K!A!0 r)` |
| `let x = e; …` e reatribuição local simples `x = e;` | substituídos no que se segue |
| `if c { return t; } rest` | `(ite c t rest)` |
| laço `while` com contagem de iterações constante | desenrolado dobrando em constante a condição contra as vinculações atuais |
| `w.field` | `(Verum!proj!W!field w)` |
| `a.0` (acesso posicional de tupla ou newtype) | `(Verum!tuple!Verum!<T>!0 a)` |
| `xs[i]` (indexação) | `(Verum!index!<Sort> xs i)` |
| `p.method(args)`, incluindo encadeamentos | `(Verum!method!P!method p args…)` |
| `e as T` (conversão de alargamento) | traduz `e` diretamente |

Um construtor que carrega uma carga útil não é uma constante, portanto seu
ramo não pode testar igualdade com uma constante. Ele recebe um
**discriminante** — um predicado sobre o escrutínio — e cada posição da
carga útil recebe uma **projeção**, ao lado de três fatos: algum
construtor é válido, nenhum par é válido ao mesmo tempo, e o discriminante
de um construtor nulário é exatamente a igualdade com sua constante. Esse
último fato é o que permite que um `match` que mistura os dois tipos de
ramo concorde consigo mesmo.

As linhas de registro, posicional, índice e método são o que permitem que
um predicado sobre uma **testemunha de tipo registro**, **newtype** ou
**receptor de protocolo** seja refletido. Elas são rebaixadas para
símbolos de projeção não interpretados sobre o sort do receptor: o motor
de verificação não aprende nada sobre o *valor* do campo, apenas que um
receptor sempre se projeta para um único valor — que é exatamente o que
um corpo de conjunção de campos e uma hipótese sobre o mesmo receptor
precisam para se encontrar.

Qualquer coisa fora desse fragmento — laços `while` cuja contagem de
iterações não é constante, atribuições compostas (`+=`), escritas em
campos ou índices, padrões `let` de desestruturação, ramos `match` com
guarda, um `if` cujo bloco faz mais do que retornar um valor, ou um corpo
que excede os orçamentos de dobra — recai em uma declaração opaca (para
funções `pure`) ou recusa a reflexão em vez de traduzir incorretamente.
Execute com `VERUM_LOG=debug` para ver qual barreira uma função atingiu:

```text
reflection declared `dynamic_sum` OPAQUE: body has a statement that is neither a `let`, an assignment to a local, nor an early-return guard — signature only, no body axiom
```

As linhas de `let`, reatribuição local e guarda são substituições em um
corpo no qual o motor de verificação passa a confiar, portanto a ORDEM
delas faz parte do contrato: uma guarda é dobrada com as vinculações
escritas antes dela e com nenhuma das posteriores, porque uma vinculação
que segue uma guarda só é alcançada quando a guarda não disparou — que é
exatamente o ramo `else` no qual essa guarda se transforma.

## Sorts {#sorts}

Uma assinatura refletida deve nomear os mesmos sorts que o lado do
objetivo nomeia, caso contrário os dois emitem símbolos conflitantes e o
motor de verificação os trata como não relacionados. Ambos os tradutores,
portanto, respondem a partir de uma única autoridade:

| Tipo Verum | Sort |
|---|---|
| `Int` e a família inteira | `Int` |
| família `Float` | `Real` |
| `Bool` | `Bool` |
| `Text` | `String` |
| `&T`, `&checked T`, `&unsafe T` | o sort de `T` — todos os três níveis de referência carregam os fatos de seu referente |
| tipos refinados `T{ ... }` | o sort de `T` |
| um registro, variante, newtype ou instanciação genérica (`Witness`, `Hash<32>`, `List<T>`) | `Verum!<Name>`, não interpretado |
| uma constante de variante `K.A` | `Verum!K` — o mesmo sort que seus parâmetros carregam |
| o próprio parâmetro de tipo nu da função `T` em `fn f<T>(x: T)` | `Int` |
| qualquer outro tipo estrutural sem nome | `Verum!<Tag>` — tag de forma compartilhada com o tradutor do objetivo |

Um tipo declarado pelo programa é opaco **sob seu próprio nome**, nunca um
escalar. Essa distinção é estrutural: substituir `Int` por um registro
transforma uma projeção em aritmética que não significa nada, e um motor
de descarga pode então "provar" coisas sem relação sobre ela.
Instanciações genéricas como `Hash<32>` ou `List<Authority>` compartilham
o sort opaco de seu construtor base (`Verum!Hash`, `Verum!List`) para que
projeções de campos e métodos se resolvam entre instanciações.

O próprio parâmetro de tipo nu de uma função (`T` em `fn ident<T>(x: T) -> T`)
é a outra metade: ele representa o tipo do chamador, em vez de um tipo
nominal declarado no módulo, então tanto a assinatura refletida quanto o
lado do objetivo o mapeiam para `Int` para que os dois concordem em cada
local de chamada.

Tipos que um módulo MONTA contam como declarados: as formas vêm de cada
módulo que a verificação carregou, não apenas do arquivo que está sendo
verificado.

## No que uma função refletida se transforma {#what-a-reflected-function-becomes}

Duas linhas por função, além de quaisquer declarações de que seu corpo
precise:

```smt2
; declarações das quais o corpo depende
(declare-sort Verum!Witness 0)
(declare-fun Verum!proj!Witness!pnt_asymptotic (Verum!Witness) Bool)

; a própria função
(declare-fun pnt_predicate (Verum!Witness) Bool)
(assert (forall ((w Verum!Witness))
  (= (pnt_predicate w) (Verum!proj!Witness!pnt_asymptotic w))))
```

Declarações de sort são emitidas antes das funções que as utilizam, e
declarações idênticas vindas de várias funções são emitidas uma única vez.
Uma função `pure` opaca emite apenas sua linha `(declare-fun …)` e
quaisquer linhas `(declare-sort …)` necessárias, sem axioma
`(assert (forall …))`.

## A barreira de fechamento {#the-closure-gate}

Um corpo que nomeia um símbolo nunca declarado pelo bloco faz o motor de
verificação rejeitar o bloco **inteiro** — toda reflexão no módulo, não
apenas a infratora. O registro, portanto, fecha a si mesmo sob seu grafo
de chamadas: uma entrada cujo corpo referencia algo que não foi declarado
nem refletido é descartada, iterando até um ponto fixo porque descartar
uma entrada pode abrir seus chamadores.

Cada descarte é relatado, nunca silencioso:

```text
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

Ler esse aviso como "o agregado não é refletível" é a conclusão errada —
ele nomeia a *folha* que falhou. Torne a folha refletível (ou marque-a
como `pure` para que receba uma declaração opaca) e o agregado vem em
seguida.

## Vendo o que aconteceu {#seeing-what-happened}

Quando um objetivo não fecha, o provador se explica:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/witness.vr
[proof-trace] apply_with lemma=`grounding` args=["w"] goal=`pnt_predicate(w)`
[proof-trace] instantiate_lemma `grounding` args=["w"] targets=["w"]: premises=0 conclusion=`pnt_predicate(w)`
[proof-trace] apply_with unified; emitting 0 premise subgoal(s)
[proof-trace] tactic Apply { … } on `pnt_predicate(w)` -> OK, 0 subgoal(s)
```

O rastreamento nomeia a tática, o objetivo que ela enfrentou, como um
lema foi instanciado e — quando a unificação falha — ambos os lados da
falha. Veja **[Honestidade de provas](/pt-br/docs/verification/proof-honesty)**
para a disciplina mais ampla à qual isso pertence.

## Fronteira da reflexão {#current-boundary}

A reflexão é **não recursiva**: uma função cujo corpo chama a si mesma
não é desdobrada, e não há codificação recursiva verificada por
`decreases`. Predicados estruturais sobre dados recursivos (balanceamento
de árvore, ordenação de uma lista cons) são, portanto, enunciados como
métodos de protocolo ou campos de registro e raciocinados por meio de suas
projeções, em vez de desdobrados.

Laços com contagens de iterações não constantes, ramos `match` com guarda,
atribuições compostas, escritas em campos ou índices e conversões de
estreitamento de inteiros também estão fora do fragmento desdobrado. Onde
um predicado precisar deles, mantenha a função não refletida (ou opaca
sob `pure`) e enuncie os fatos que ela garante como contratos explícitos
`requires` / `ensures` na função ou no teorema que a utiliza.

## Relacionados {#related}

- **[Verificação gradual](/pt-br/docs/verification/gradual-verification)** —
  as treze estratégias e onde a camada SMT se situa na escada.
- **[Roteamento SMT](/pt-br/docs/verification/smt-routing)** — como o
  roteamento de verificação despacha uma obrigação e por quê.
- **[Honestidade de provas](/pt-br/docs/verification/proof-honesty)** — o
  que um veredicto tem permissão para afirmar e como ele deve dizer de
  onde veio.
