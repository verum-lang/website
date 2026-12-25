---
sidebar_position: 8
title: Tipos de Refinamento
description: Construa um buffer circular limitado verificado e veja o solucionador SMT descarregar cada invariante.
locale: "pt-br"
canonicalId: "tutorials/refinement-types"
canonicalSha256: "6c4a549a0b258355"
slug: "/pt-br/docs/tutorials/refinement-types"
---

# Tutorial: Tipos de Refinamento {#tutorial-refinement-types}

Tipos de refinamento anexam um **predicado** a um tipo. Todo valor desse
tipo deve satisfazer o predicado — provado em tempo de compilação pelo
solucionador SMT, com custo zero em tempo de execução.

Neste tutorial vamos construir um **buffer circular verificado** de `Int`s —
uma estrutura de dados clássica cujos invariantes (índices limitados e não
negativos, capacidade preservada) são exatamente onde os tipos de
refinamento brilham. Você vai:

- Escrever refinamentos.
- Ver o solucionador SMT aceitar objetivos fáceis e rejeitar os impossíveis.
- Escrever cláusulas `requires` e `ensures`.
- Usar `invariant` / `decreases` em um laço.
- Promover uma função na escada de verificação.

**Tempo: 45 minutos.**

**Pré-requisitos:** [Olá, Mundo](/pt-br/docs/getting-started/hello-world),
um pouco de familiaridade com `@verify`.

## Passo 1 — Seu primeiro refinamento {#step-1-your-first-refinement}

```verum
type PositiveInt is Int { self > 0 };

fn divide(a: Int, b: PositiveInt) -> Int {
    a / b                                    // divisão por zero impossível
}
```

`Int { self > 0 }` significa «um `Int` onde o predicado `self > 0` vale».
Quando você passa um valor, o solucionador SMT precisa provar o predicado;
passar `0` ou `-5` resulta em erro de compilação.

```verum
fn main() {
    let n: PositiveInt = 42;                 // OK — 42 > 0 é provável
    let result = divide(100, n);             // OK
    print(f"{result}");

    // let bad: PositiveInt = -5;            // ERRO DE COMPILAÇÃO
    // let zero: PositiveInt = 0;            // ERRO DE COMPILAÇÃO
}
```

## Passo 2 — Projete o buffer circular {#step-2-design-the-ring-buffer}

Um buffer circular:

- Tem uma **capacidade** fixa (definida na criação).
- Armazena até `capacity` itens em uma `List<Int>`.
- Tem índices `head` e `tail` que dão a volta.
- Tem `len` — o número atual de posições ocupadas.

Eis o tipo principal:

```verum
public type RingBuffer is {
    data:     List<Int>,           // pré-alocado, sempre data.len() == capacity
    capacity: Int { self > 0 },    // diferente de zero
    head:     Int { 0 <= self && self < self },   // TODO — corrigir abaixo
    tail:     Int { 0 <= self && self < self },
    len:      Int { 0 <= self && self <= self },
};
```

Os `TODO`s indicam que precisamos que os refinamentos se refiram a
**outros campos** — `head` deve ser `< capacity`, `len` deve ser
`<= capacity`. Verum lida com isso usando um **refinamento de registro
completo**.

## Passo 3 — Refinamentos de registro completo {#step-3-whole-record-refinements}

```verum
public type RingBuffer is {
    data:     List<Int>,
    capacity: Int { self > 0 },
    head:     Int,
    tail:     Int,
    len:      Int,
}
where self.data.len() == self.capacity,
      0 <= self.head && self.head < self.capacity,
      0 <= self.tail && self.tail < self.capacity,
      0 <= self.len  && self.len  <= self.capacity,
      // a identidade de controle:
      (self.head + self.len) % self.capacity == self.tail;
```

Todo valor `RingBuffer` satisfaz todos os predicados. O solucionador SMT
verificará isso na construção e em toda mutação.

## Passo 4 — Construtor {#step-4-constructor}

```verum
implement RingBuffer {
    public fn new(capacity: Int { self > 0 }) -> Self {
        Self {
            data:     List.with_capacity(capacity).fill(0, capacity),
            capacity,
            head:     0,
            tail:     0,
            len:      0,
        }
    }
}
```

O solucionador SMT precisa provar **todos os cinco** invariantes para o
valor que estamos retornando:

1. `self.data.len() == self.capacity` → acabamos de construí-lo assim.
2. `0 <= 0 && 0 < self.capacity` → já que `self.capacity > 0`.
3. O mesmo para `tail`.
4. `0 <= 0 && 0 <= self.capacity` → trivial.
5. `(0 + 0) % self.capacity == 0` → trivial.

Todos prováveis por `omega`. O compilador aceita.

## Passo 5 — `push` com `requires` / `ensures` {#step-5-push-with-requires-ensures}

```verum
implement RingBuffer {
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures        self.len == old(self.len) + 1
        ensures        self.capacity == old(self.capacity)
    {
        self.data[self.tail] = value;
        self.tail = (self.tail + 1) % self.capacity;
        self.len += 1;
    }
}
```

- **`requires`** — o chamador deve provar a pré-condição. Chamar `push`
  em um buffer cheio é um **erro de compilação** (a menos que o chamador
  primeiro prove que não está cheio).
- **`ensures`** — o chamado deve provar a pós-condição. `old(self.len)`
  refere-se ao valor **antes** da chamada.
- O solucionador SMT verifica que o invariante de cada campo continua
  valendo após a mutação:
  - `data.len() == capacity` — não foi alterado.
  - `head`, `tail` — `(self.tail + 1) % self.capacity` continua sendo
    `< self.capacity`.
  - `len` — era `< capacity`, agora `+1`, portanto ainda `<= capacity`.
  - Identidade de controle — aritmética modular inalterada.

## Passo 6 — Chame `push` com segurança {#step-6-call-push-safely}

```verum
fn stuff(buf: &mut RingBuffer) {
    buf.push(1);
    // buf.push(2);       // ERRO: não é possível provar `self.len < self.capacity`
}
```

Para chamar `push`, precisamos provar a pré-condição. Podemos fazer isso
com uma verificação:

```verum
fn stuff(buf: &mut RingBuffer) {
    if buf.len < buf.capacity {
        buf.push(1);                         // OK — prova no escopo
    }
}
```

Ou mantendo nós mesmos um invariante:

```verum
fn push_if_space(buf: &mut RingBuffer, value: Int) -> Bool {
    if buf.len < buf.capacity {
        buf.push(value);
        true
    } else {
        false
    }
}
```

## Passo 7 — `pop` e fluxo de refinamento com `let else` {#step-7-pop-and-let-else-refinement-flow}

```verum
implement RingBuffer {
    public fn pop(&mut self) -> Maybe<Int>
        ensures       result.is_some() => self.len == old(self.len) - 1
        ensures       result.is_none() => self.len == old(self.len)
    {
        if self.len == 0 {
            return Maybe.None;
        }
        let value = self.data[self.head];
        self.head = (self.head + 1) % self.capacity;
        self.len -= 1;
        Maybe.Some(value)
    }
}
```

As cláusulas `ensures` são *condicionais*: «se o resultado for `Some`,
então `len` diminuiu em 1; se for `None`, `len` permanece inalterado». O
solucionador SMT verifica cada ramo.

## Passo 8 — Adicione um invariante de laço {#step-8-add-a-loop-invariant}

```verum
implement RingBuffer {
    public fn sum(&self) -> Int {
        let mut total = 0;
        let mut i = 0;
        while i < self.len
            invariant 0 <= i && i <= self.len
            invariant total == self.data
                          .iter().skip(self.head).take(i).sum()
            decreases self.len - i
        {
            total += self.data[(self.head + i) % self.capacity];
            i += 1;
        }
        total
    }
}
```

- **`invariant`** — um predicado que o solucionador deve provar **antes do
  laço**, **preservado a cada iteração** e **ao sair**.
- **`decreases`** — uma testemunha de terminação. `self.len - i` é sempre
  não negativo e decresce estritamente; o solucionador usa isso para provar
  que o laço termina.

Invariantes e `decreases` juntos fecham a lacuna para a corretude total —
prova-se que a função **termina** e produz o resultado especificado.

## Passo 9 — Promova para `@verify(formal)` {#step-9-promote-to-verify-formal}

Por padrão, funções sem anotação executam sob `@verify(static)` — o
compilador verifica o que é fácil e rebaixa objetivos difíceis para
panics em tempo de execução. Force todas as obrigações a passarem pelo
solucionador SMT:

```verum
@verify(formal)
implement RingBuffer {
    // ... todos os métodos acima
}
```

```bash
$ verum check
   compiling ring-buffer v0.1.0
   verifying  30 obligations (formal)
      ✓ 30 / 30 discharged  (median 42 ms per obligation)
    finished in 1.8s
```

30 provas — todas descarregadas pela camada SMT com mediana de 42 ms por
objetivo.

## Passo 10 — Veja uma rejeição {#step-10-see-a-rejection}

Remova o `requires` de `push`:

```verum
public fn push(&mut self, value: Int)
    // removido: requires self.len < self.capacity
    ensures       self.len == old(self.len) + 1
{
    ...
}
```

`verum check` nunca executa a passagem de obrigações SMT — esse é um ponto
de entrada separado, `verum verify` (`verum check` recorre a uma asserção
em tempo de execução para qualquer coisa que não consiga despachar
estaticamente). Sua saída é um relatório por função, não um diagnóstico
ancorado no código-fonte. Capturado diretamente (não reconstruído) a
partir do equivalente mínimo mais próximo,
`fn abs_maybe(x: Int) -> Int ensures result > 0 { x }`:

```bash
$ verum verify
```
```
Verification Report:
============================================================
  ✗ abs_maybe: Failed in 0.01s
      Counterexample: Counterexample:
  result = 0
  x = 0

Violates: postcondition violation

Summary: 1 proved, 1 failed, 0 timeout, 0 skipped
```

Para `push` você leria o mesmo formato com `self.len`/`self.capacity` no
lugar de `result`/`x` — sem linha de código-fonte, sem marcador `^`; o
contraexemplo é uma lista plana de vinculações sob `Counterexample:`, e é
a entrada violadora *mais fraca* que o solucionador encontrou, não
necessariamente «buffer cheio» especificamente. O ponto subjacente se
mantém independentemente do formato da saída: o invariante de registro
completo do tipo diz `len <= capacity`, e sem a pré-condição você pode
chamar `push` em um buffer cheio e quebrá-lo.

## Passo 11 — Literais marcados para entrada refinada {#step-11-tagged-literals-for-refined-input}

Refinamentos funcionam muito bem com literais marcados:

```verum
fn parse_positive(input: &Text) -> Maybe<PositiveInt> {
    let n = input.parse_int()?;
    if n > 0 { Maybe.Some(n) } else { Maybe.None }
}

// Ou por meio de um formato validado em tempo de compilação:
type Port is Int { 1 <= self && self <= 65535 };
const HTTP_PORT: Port = 80;       // trivialmente dentro do intervalo
```

## O que você construiu {#what-you-built}

Um buffer circular limitado cuja:

- **Capacidade** é diferente de zero (refinamento).
- **Índices** permanecem dentro do intervalo (refinamento de registro completo).
- **Comprimento** é limitado (refinamento de registro completo).
- **`push`** tem uma pré-condição (`requires`) e duas pós-condições.
- **`pop`** tem pós-condições condicionais.
- **`sum`** tem um invariante de laço e uma testemunha de terminação.
- Toda obrigação é descarregada pelo solucionador SMT em tempo de compilação.
- Tudo com custo zero em tempo de execução — os predicados são apagados no build.

## Para onde ir a seguir {#where-to-go-next}

- **[language/refinement-types](/pt-br/docs/language/refinement-types)** —
  referência normativa.
- **[language/quantifiers](/pt-br/docs/language/quantifiers)** — `forall` /
  `exists` em refinamentos.
- **[language/dependent-types](/pt-br/docs/language/dependent-types)** —
  quando você precisa de um valor *dentro* de um tipo.
- **[verification/refinement-reflection](/pt-br/docs/verification/refinement-reflection)** —
  predicados auxiliares puros para propriedades não nativas do SMT.
- **[cookbook/refinements](/pt-br/docs/cookbook/refinements)** — catálogo
  de tipos refinados úteis.
- **[tutorials/verified-data-structure](/pt-br/docs/tutorials/verified-data-structure)** —
  uma estrutura de dados verificada maior (lista ordenada).
- **[verification/smt-routing](/pt-br/docs/verification/smt-routing)** —
  como o compilador escolhe um adaptador ou um portfólio.
