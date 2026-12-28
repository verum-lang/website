---
sidebar_position: 8
title: Tipos de Refinamento
description: Construa um buffer circular limitado verificado e veja o solucionador SMT descarregar cada invariante.
locale: "pt-br"
canonicalId: "tutorials/refinement-types"
canonicalSha256: "5b3b737100e6341d"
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

## Configuração do projeto {#project-setup}

```bash
verum new ring-buffer --profile application
cd ring-buffer
```

Coloque as definições abaixo em `src/main.vr` e, em seguida, execute `verum verify` para verificar os contratos e `verum run --interp src/main.vr` para executar o driver.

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
            data:     List.from_elem(0, capacity),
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

1. `self.data.len() == self.capacity` → `List.from_elem(0, capacity)` aloca uma lista de comprimento `capacity`.
2. `0 <= 0 && 0 < self.capacity` → já que `self.capacity > 0`.
3. O mesmo para `tail`.
4. `0 <= 0 && 0 <= self.capacity` → trivial.
5. `(0 + 0) % self.capacity == 0` → trivial.

Todos os cinco objetivos são aritmética inteira linear e são descarregados automaticamente.

## Passo 5 — `push` com `requires` / `ensures` {#step-5-push-with-requires-ensures}

```verum
implement RingBuffer {
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures  self.len == old(self.len) + 1
        ensures  self.capacity == old(self.capacity)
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

Ou retornando um booleano:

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

## Passo 7 — `pop` e pós-condições condicionais {#step-7-pop-and-conditional-postconditions}

```verum
implement RingBuffer {
    public fn pop(&mut self) -> Maybe<Int>
        ensures result.is_some() implies self.len == old(self.len) - 1
        ensures result.is_none() implies self.len == old(self.len)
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

As cláusulas `ensures` usam o operador de implicação de especificação
`implies`: «se o resultado for `Some`, então `len` diminuiu em 1; se for
`None`, `len` permanece inalterado». O solucionador SMT verifica cada ramo.

## Passo 8 — Adicione um invariante de laço {#step-8-add-a-loop-invariant}

```verum
implement RingBuffer {
    /// Soma lógica dos primeiros `count` elementos em ordem circular.
    pure fn sum_prefix(&self, count: Int { 0 <= self && self <= self.len }) -> Int
        decreases count
    {
        if count == 0 {
            0
        } else {
            self.sum_prefix(count - 1)
                + self.data[(self.head + count - 1) % self.capacity]
        }
    }

    public fn sum(&self) -> Int
        ensures result == self.sum_prefix(self.len)
    {
        let mut total = 0;
        let mut i = 0;
        while i < self.len
            invariant 0 <= i && i <= self.len
            invariant total == self.sum_prefix(i)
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

Por padrão, `verum check` executa a verificação de tipos e recorre a
verificações em tempo de execução para obrigações que não possam ser
descarregadas estaticamente. Para forçar todas as obrigações através do solucionador SMT, anote cada método
(ou o próprio tipo `RingBuffer` — `@verify(formal)` se aplica a funções,
métodos e tipos em vez de blocos `implement`) e execute `verum verify`:

```verum
implement RingBuffer {
    @verify(formal)
    public fn new(capacity: Int { self > 0 }) -> Self {
        // ... corpo do Passo 4
    }

    @verify(formal)
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures  self.len == old(self.len) + 1
        ensures  self.capacity == old(self.capacity)
    {
        // ... corpo do Passo 5
    }

    // Anote `pop` e `sum` com `@verify(formal)` da mesma forma.
}
```

```bash
$ verum verify

Verification Report:
============================================================
  ✓ method RingBuffer.new: Proved in 12.400ms
  ✓ method RingBuffer.push: Proved in 38.100ms
  ✓ method RingBuffer.pop: Proved in 24.700ms
  ✓ method RingBuffer.sum: Proved in 51.200ms

Summary: 4 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations
```

`verum verify` relata cada item verificado e resume a execução.

## Passo 10 — Veja uma rejeição {#step-10-see-a-rejection}

Remova o `requires` de `push`:

```verum
public fn push(&mut self, value: Int)
    // removido: requires self.len < self.capacity
    ensures  self.len == old(self.len) + 1
{
    ...
}
```

Executar `verum verify` imprime um relatório por função com um
contraexemplo concreto quando uma obrigação falha. Para uma função
mínima que viola o contrato, como `fn abs_maybe(x: Int) -> Int ensures result > 0 { x }`,
o relatório tem este formato:

```bash
$ verum verify

Verification Report:
============================================================
  ✗ abs_maybe: Failed in 10.000ms
      Counterexample:
        result = 0
        x = 0

      Violates: postcondition violation

Summary: 0 proved, 0 tactic-checked, 0 assumed, 0 admitted, 1 failed, 0 timeout, 0 skipped, 0 without obligations
```

Para `push` sem sua pré-condição, o relatório imprime a mesma estrutura
com vinculações `self.len` e `self.capacity` mostrando um buffer cheio
(`self.len == self.capacity`) que viola o invariante de registro
completo `self.len <= self.capacity` após incrementar `self.len`. O
contraexemplo lista a atribuição violadora mais fraca que o solucionador
encontrou, para que você veja imediatamente qual pré-condição está
faltando.

## Passo 11 — Literais marcados para entrada refinada {#step-11-tagged-literals-for-refined-input}

Valide texto não confiável na fronteira antes de construir um valor
refinado:

```verum
fn parse_positive(input: &Text) -> Maybe<PositiveInt> {
    // `Text.parse_int()` retorna `Result<Int, ParseError>`; `.ok()?`
    // converte-o para `Maybe<Int>`.
    let n = input.parse_int().ok()?;
    if n > 0 { Maybe.Some(n) } else { Maybe.None }
}

// Constantes de tempo de compilação são verificadas diretamente contra o refinamento:
type Port is Int { 1 <= self && self <= 65535 };
const HTTP_PORT: Port = 80;       // trivialmente dentro do intervalo
```

## O que você construiu {#what-you-built}

Um buffer circular limitado cuja:

- **Capacidade** é diferente de zero (refinamento).
- **Índices** permanecem dentro do intervalo (refinamento de registro completo).
- **Comprimento** é limitado (refinamento de registro completo).
- **`push`** tem uma pré-condição (`requires`) e duas pós-condições.
- **`pop`** tem pós-condições condicionais usando `implies`.
- **`sum`** tem um invariante de laço e uma testemunha de terminação.
- Toda obrigação é descarregada pelo solucionador SMT via `verum verify`.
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
