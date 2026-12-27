---
title: "Predicados amigáveis à reflexão"
description: "Escrevendo funções puras que o solucionador consegue desdobrar, e o que fazer quando um predicado sai do fragmento."
locale: "pt-br"
canonicalId: "cookbook/logic-functions"
canonicalSha256: "c402ad6b2a1f970e"
slug: "/pt-br/docs/cookbook/logic-functions"
---

# Predicados amigáveis à reflexão {#reflection-friendly-predicates}

Tipos de refinamento e objetivos de teoremas são mais úteis quando podem
chamar os predicados que o seu programa já define. Isso funciona quando o
predicado é **refletido** — convertido em uma definição SMT que o
solucionador desdobra. A reflexão é automática: não há nenhum atributo para
escrever. O que você controla é se uma função se *qualifica*.

O mecanismo, o fragmento exato traduzido e o SMT-LIB emitido estão
documentados em
**[Verificação → Reflexão de refinamento](/pt-br/docs/verification/refinement-reflection)**.
Esta página trata de escrever código que caia do lado certo desse
mecanismo.

## Início rápido {#quick-start}

Defina predicados puros e livres de contextos que se qualificam para a reflexão
de refinamento SMT e avalie-os diretamente em tempo de execução:

```verum
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}

public pure fn in_bounds(lo: Int, hi: Int, x: Int) -> Bool {
    lo <= x && x <= hi
}

fn main() {
    assert(is_positive(42));
    assert(!is_positive(0));
    assert(in_bounds(1, 65535, 443));
    assert(!in_bounds(1, 65535, 70000));
    print("logic-functions ok");
}
```

## O formato que se qualifica {#the-shape-that-qualifies}

```verum
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}
```

Quatro requisitos, todos verificados mecanicamente:

- **Livre de contextos** — sem contextos `using [...]`. Uma função cujo
  resultado pode depender de estado injetado não tem um significado fixo
  para axiomatizar.
- **Parametrizada com um corpo** — uma função nulária é uma constante em
  vez de uma definição desdobrada, e uma declaração sem corpo não tem o que
  desdobrar.
- **Dobrável em uma expressão** — o corpo é uma única expressão, ou um
  bloco que termina em uma expressão final cujas instruções consistem em
  vinculações `let` lineares, reatribuições simples com `=` a variáveis
  introduzidas localmente, guardas de retorno antecipado
  (`if c { return e; }`) e laços `while` com contagem de iterações
  constante (desenrolados dentro dos orçamentos limitados de instruções e
  nós da dobragem).
- **Dentro do fragmento** — aritmética, operações bit a bit em inteiros de
  64 bits (`&`, `|`, `^`), comparações, conectivos booleanos, `if`/`else`,
  chamadas a outras funções refletidas, `match` sem guarda sobre variantes
  nulárias e com carga útil, coerções de alargamento (*widening casts*),
  acesso a campos de registro, acesso posicional de tupla/newtype (`a.0`),
  indexação (`xs[i]`) e chamadas de métodos de protocolo/implementação.

Uma função declarada `pure` (e não `async`, geradora, `extern` ou `throws`)
que possui parâmetros e um corpo fora desse fragmento não é rejeitada — ela
recebe uma **declaração opaca** `(declare-fun f …)` sem axioma definidor,
de modo que a congruência (`f(x) == f(x)`) continua válida e os objetivos
que a nomeiam permanecem bem formados, embora seu corpo não seja
desdobrado. Funções não-`pure`, nulárias, sem corpo ou com contextos são
recusadas completamente. Esse silêncio é o que exige atenção.

Vinculações `let` lineares e guardas de retorno antecipado são dobrados
automaticamente na expressão final:

```verum
public pure fn doubled_differs(n: Int) -> Bool {
    let d = n + n;
    d != n + 1
}
```

## Predicados sobre registros {#predicates-over-records}

O acesso a campos é refletido, portanto o predicado de um registro
testemunha é uma função comum:

```verum
type Witness is { pnt_asymptotic: Bool, zeta_bridge: Bool };

public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

Ambas são refletidas: a primeira por meio de uma projeção de campo, a
segunda por meio dessa projeção mais uma chamada à primeira.

## Predicados sobre receptores de protocolo {#predicates-over-protocol-receivers}

Chamadas de método também são refletidas, incluindo encadeamentos — o tipo
receptor de uma chamada externa é o tipo de retorno da chamada interna:

```verum
public pure fn admissible(c: &Candidate) -> Bool {
    c.cond_F_S().has_phi_X()
}
```

## Composição {#composing}

Componha livremente; cada função refletida é uma definição independente e
uma função composta é apenas uma chamada do ponto de vista do solucionador.

```verum
public pure fn layer_predicate(p: &RefinedPrimitive) -> Bool {
    base_layer(p) && realisation_layer(p) && extension_layer(p)
}
```

Mantenha as folhas pequenas. Uma folha que sai do fragmento leva todos os
seus chamadores consigo — veja abaixo.

## Quando uma folha falha, o agregado é reportado {#when-a-leaf-fails-the-aggregate-is-reported}

O registro de reflexão faz o fechamento sob seu grafo de chamadas: se uma
folha não for refletível, toda função que a chama também é descartada,
porque um bloco que nomeia um símbolo não declarado faz o solucionador
rejeitar o bloco inteiro. O aviso nomeia a **folha**:

```
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

Leia isso como um apontamento para `helper`, e não como um veredito sobre
`chain_predicate`. Faça a folha se qualificar e o agregado se qualifica em
seguida.

## Recursão {#recursion}

Predicados recursivos **não** são refletidos hoje: não há codificação
recursiva verificada por `decreases`, portanto uma função que chama a si
mesma permanece não interpretada. Propriedades estruturais sobre dados
recursivos (ordenação de uma lista encadeada, balanceamento de árvore) são,
portanto, expressas como métodos de protocolo ou campos de registro e
raciocinadas por meio de suas projeções.

Quando a formulação recursiva for o que você precisa, mantenha a função não
refletida e declare o que ela garante como `requires` / `ensures`
explícitos no teorema que a consome. Isso é honesto: a obrigação passa para
um lugar visível ao leitor, em vez de depender de um desdobramento que
nunca acontece.

## Quando um objetivo não fecha {#when-a-goal-will-not-close}

Pergunte ao provador o que ele fez:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify path/to/file.vr
```

O rastreamento nomeia cada tática, o objetivo que enfrentou, como um lema
foi instanciado e ambos os lados de uma unificação que falhou. Duas falhas
parecem idênticas por fora e são opostas por dentro: um predicado que nunca
foi refletido (objetivo sem restrições) e uma premissa que genuinamente não
está entre as hipóteses. Execute com `VERUM_LOG=debug` para ver qual portão
de reflexão recusou uma função ou a declarou opaca.

## Armadilhas {#pitfalls}

- **A função em tempo de execução e a definição são a mesma coisa.**
  Como a reflexão é automática e lê o corpo que você escreveu, elas não
  podem divergir — mas isso também significa que editar uma `pure fn`
  edita um axioma. Trate essas edições como alterações que afetam provas.
- **Predicados de ordem superior.** Uma função refletida não pode receber
  um argumento de função; especialize-a.
- **Existenciais não limitados em posição negativa.** `!exists x: Int.
  P(x)` pede ao solucionador que prove ausência em todos os inteiros;
  limite a busca ou forneça uma prova.
- **Aritmética não linear sob quantificadores.** Escale a estratégia —
  consulte **[verificação gradual](/pt-br/docs/verification/gradual-verification)**
  para ver a escada e o custo de cada degrau.

## Veja também {#see-also}

- **[Verificação → reflexão de refinamento](/pt-br/docs/verification/refinement-reflection)**
  — o fragmento, os tipos de ordenação, o SMT-LIB emitido, o portão de fechamento.
- **[Honestidade de prova](/pt-br/docs/verification/proof-honesty)** — o que
  um veredito pode afirmar e como ele deve indicar de onde veio.
- **[proof](/pt-br/docs/stdlib/proof#refinement-reflection-reflection-vr)** —
  os tipos de dados internos.
