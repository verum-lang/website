---
sidebar_position: 3
title: Operadores
description: Tabela completa de operadores — precedência, associatividade e protocolo de sobrecarga.
locale: "pt-br"
canonicalId: "reference/operators"
canonicalSha256: "aee6969a32f2a1a2"
slug: "/pt-br/docs/reference/operators"
---

# Operadores {#operators}

Todos os operadores em Verum, por categoria, com precedência, associatividade
e o protocolo que você sobrecarrega para alterar seu comportamento.

## Início rápido {#quick-start}

Exercite a precedência aritmética, máscaras bit a bit, coalescência nula (`??`) e
intervalos inclusivos (`..=`) em um único exemplo executável:

```verum
fn main() {
    // Arithmetic, bitwise, range, pipe, and null-coalescing operators
    let sum = (3 + 4) * 6;
    assert_eq(sum, 42);
    assert_eq((0x0F & 0x33) | 0x40, 0x43);

    let fallback = Maybe.None ?? 99;
    let present = Maybe.Some(7) ?? 99;
    assert_eq(fallback, 99);
    assert_eq(present, 7);

    let mut total = 0;
    for i in 1..=5 {
        total += i;
    }
    assert_eq(total, 15);
    print(f"operators ok: sum={sum}, total={total}");
}
```

## Tabela de precedência {#precedence-table}

Da ligação **mais forte** (avaliada primeiro) para a **mais fraca**.

| Prec. | Operadores                                                       | Associatividade | Protocolo de sobrecarga   |
|------:|------------------------------------------------------------------|-----------------|---------------------------|
| 1     | `.field`, `.method()`, `?.`, `[idx]`, `()`, `?`, `.await`        | esquerda        | `Index`, `IndexMut`       |
| 2     | `-x`, `!x`, `~x`, `&x`, `&mut x`, `&checked x`, `&checked mut x`, `&unsafe x`, `&unsafe mut x`, `*x` | prefixo | `Neg`, `Not`, `Deref` |
| 3     | `as` (conversão)                                                 | esquerda        | — (conversão verificada pelo compilador) |
| 4     | `**` (exponenciação)                                             | direita         | — (numérico embutido)     |
| 5     | `*`, `/`, `%`                                                    | esquerda        | `Mul`, `Div`, `Rem`       |
| 6     | `+`, `-`                                                         | esquerda        | `Add`, `Sub`              |
| 7     | `<<`, `>>`                                                       | esquerda        | `Shl`, `Shr`              |
| 8     | `&` (AND bit a bit)                                              | esquerda        | `BitAnd`                  |
| 9     | `^` (XOR bit a bit)                                              | esquerda        | `BitXor`                  |
| 10    | `\|` (OR bit a bit)                                              | esquerda        | `BitOr`                   |
| 11    | `==`, `!=`, `<`, `<=`, `>`, `>=`, `in`, `is` / `is not`          | esquerda        | `Eq` / `PartialEq`, `Ord` / `PartialOrd` |
| 12    | `&&` (AND lógico)                                                | esquerda        | curto-circuito            |
| 13    | `\|\|` (OR lógico)                                               | esquerda        | curto-circuito            |
| 14    | `..`, `..=` (intervalo)                                          | esquerda        | —                         |
| 15    | `??` (coalescência nula), `->` / `implies`, `=>`, `<->` (implicação / bicondicional) | direita | —               |
| 16    | `=`, `+=`, `-=`, `*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=` | direita       | `AddAssign`, `SubAssign`, … |
| 17    | `\|>` (pipe)                                                     | esquerda        | —                         |

**Número menor = ligação mais forte.** `a + b * c` é analisado como
`a + (b * c)` porque `*` (5) liga mais forte que `+` (6).

**Intervalos ligam mais forte que `??` e implicação, enquanto `??` e os
operadores de implicação compartilham o nível 15**: `..` / `..=` é associativo
à esquerda no nível 14, e `??`, `->` / `implies`, `=>` e `<->` compartilham o
nível 15 associativo à direita (`a ?? b implies c` se agrupa como
`a ?? (b implies c)`, `a ?? b ?? c` se agrupa como `a ?? (b ?? c)` e
`P implies Q implies R` se agrupa como `P implies (Q implies R)`). A palavra
`iff` é aceita apenas como uma relação de passo dentro de cadeias de prova
`calc { ... }`, não como um operador de expressão geral.

**Os três operadores bit a bit têm três níveis distintos, não um só** — `&`
mais forte que `^`, mais forte que `|`, como em C. Portanto, `a | b & c` é
`a | (b & c)`, e `diff | a ^ b` acumula `a ^ b` em `diff`
em vez de aplicar XOR em `diff | a`.

**A comparação é um único nível associativo à esquerda**, portanto `a == b < c`
se agrupa como `(a == b) < c`. Comparações encadeadas são analisadas pela gramática
e depois rejeitadas pelo verificador de tipos (um `Bool` comparado a um número);
escreva `a < b && b < c` em vez disso. `is` e `in` também ficam neste nível.

**A atribuição consome todo o lado direito**: `x = a ?? b` é
`x = (a ?? b)`. Apenas o pipeline `|>` (nível 17) é mais fraco, portanto
`x = a |> f` se agrupa como `(x = a) |> f` — use parênteses se quiser enviar
o valor pelo pipe: `x = (a |> f)`.

**Um operador prefixo liga mais forte que `as`**: `-a as Int` é
`(-a) as Int`, e `-2 ** 2` é `(-2) ** 2`.

## Operadores sobrecarregáveis {#overloadable-operators}

Implemente o protocolo listado para fazer um operador funcionar no seu tipo.

| Operador       | Protocolo                | Assinatura do método                                  |
|----------------|--------------------------|-------------------------------------------------------|
| `a + b`        | `Add<Rhs = Self>`        | `fn add(self, rhs: Rhs) -> Self.Output`               |
| `a - b`        | `Sub`                    | `fn sub(self, rhs: Rhs) -> Self.Output`               |
| `a * b`        | `Mul`                    | `fn mul(self, rhs: Rhs) -> Self.Output`               |
| `a / b`        | `Div`                    | `fn div(self, rhs: Rhs) -> Self.Output`               |
| `a % b`        | `Rem`                    | `fn rem(self, rhs: Rhs) -> Self.Output`               |
| `-a`           | `Neg`                    | `fn neg(self) -> Self.Output`                         |
| `!a`, `~a`     | `Not`                    | `fn not(self) -> Self.Output`                         |
| `a & b`        | `BitAnd`                 | `fn bitand(self, rhs: Rhs) -> Self.Output`            |
| `a \| b`       | `BitOr`                  | `fn bitor(self, rhs: Rhs) -> Self.Output`             |
| `a ^ b`        | `BitXor`                 | `fn bitxor(self, rhs: Rhs) -> Self.Output`            |
| `a << b`       | `Shl`                    | `fn shl(self, rhs: Rhs) -> Self.Output`               |
| `a >> b`       | `Shr`                    | `fn shr(self, rhs: Rhs) -> Self.Output`               |
| `a += b`       | `AddAssign`              | `fn add_assign(&mut self, rhs: Rhs)`                  |
| `a -= b`       | `SubAssign`              | `fn sub_assign(&mut self, rhs: Rhs)`                  |
| (de modo semelhante para `*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=`) |  |  |
| `a == b`       | `Eq`, `PartialEq`        | `fn eq(&self, other: &Self) -> Bool`                  |
| `a < b`        | `Ord`, `PartialOrd`      | `fn cmp(&self, other: &Self) -> Ordering` / `fn partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `a[i]`         | `Index<Idx>`             | `fn index(&self, i: Idx) -> &Self.Output`             |
| `a[i] = v`     | `IndexMut<Idx>`          | `fn index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `*a`           | `Deref<Target = T>`      | `fn deref(&self) -> &Self.Target`                     |

Para `T: Neg<Output = Int>`, `-value` retorna um `Int` mesmo quando `value`
é um registro do tipo `T`. Uma restrição `Neg` herdada fornece o mesmo tipo de
resultado. Um protocolo separado em `T` pode declarar seu próprio `Output`.

Operadores binários nominais importados (`==`, `!=`, `<`, `<=`, `>`, `>=`, `-` e
`Ord.cmp` — incluindo construtores de soma simples e aplicados como
`Device.CPU == Device.CPU`, `GPUBackend.Metal` e invólucros de variantes genéricas)
são resolvidos por meio do proprietário nominal canônico do operando tanto no
Nível 0 quanto no Nível 1 AOT. Um tipo com o mesmo nome em outro módulo não
pode sequestrar a implementação de operador de um módulo irmão.

## Restrições de chamáveis {#closure-protocols}

Verum **não** define protocolos `Fn` / `FnMut` / `FnOnce` no estilo de Rust.
Em vez disso, funções de ordem superior restringem chamáveis diretamente com a
sintaxe de tipo de função:

```verum
fn apply<A, B>(f: fn(A) -> B, x: A) -> B {
    f(x)
}

fn run_with_log<T>(f: fn() -> T using [Logger]) -> T using [Logger] {
    f()
}
```

Tipos de função também se compõem com `async fn(...) -> ...`, cláusulas de
contexto `using [...]` e vinculadores polimórficos de rank-2 (`fn<R>(...) -> ...`).

## Operadores não sobrecarregáveis {#non-overloadable-operators}

Estes operadores possuem semântica fixa:

| Operador  | Significado                                                           |
|-----------|-----------------------------------------------------------------------|
| `&&`      | AND lógico, curto-circuito (lado direito ignorado se o esquerdo for falso). |
| `\|\|`    | OR lógico, curto-circuito.                                            |
| `**`      | Exponenciação (operação numérica embutida; associativa à direita).    |
| `=`       | Atribuição.                                                           |
| `..`      | Intervalo exclusivo.                                                  |
| `..=`     | Intervalo inclusivo.                                                  |
| `?`       | Propagar `Result.Err` / `Maybe.None`.                                 |
| `.await`  | Suspensão de future.                                                  |
| `is`      | Teste de padrão (`value is Pattern`, `x is Type`).                    |
| `as`      | Conversão de tipo (`x as Int`, `&x as *mut T`).                       |
| `\|>`     | Pipe — `a \|> f(args)` é dessugarado para `f(a, args)`.               |
| `??`      | Coalescência nula — `a ?? b` = `a.unwrap_or(b)`.                      |
| `.`       | Acesso a campo / método.                                              |
| `?.`      | Encadeamento opcional — `a?.b` = `a.and_then(\|x\| x.b)`.             |
| `..`      | Resto / atualização de registro (em padrões e expressões de registro).|
| `@`       | Ligação de apelido de padrão; `x @ Pattern` liga `x` *e* testa.       |
| `->`      | Seta de tipo de função / tipo de retorno.                             |
| `=>`      | Seta de ramo de match / closure / lambda.                             |

## Operadores de intervalo {#range-operators}

Ambos os operadores limitados constroem um `core.base.iterator.Range<T>`. O valor
registra se a iteração inclui o limite superior. Uma função que aceita
`Range<Int>` pode receber qualquer uma das duas formas.

| Expressão  | Valores produzidos |
|------------|--------------------|
| `1..4`     | 1, 2, 3            |
| `1..=4`    | 1, 2, 3, 4         |
| `2..2`     | Vazio              |

Em um índice de fatia você pode omitir qualquer um dos limites. Por exemplo, `&bytes[1..]`
empresta o sufixo a partir do deslocamento 1 e `&bytes[0..=1]` empresta os
dois primeiros bytes. Iterar um intervalo requer uma implementação de iterador para
seu tipo de elemento.

## Operadores unários de referência {#unary-reference-operators}

```verum
&x              // nível 0 gerenciada (meta CBGR < 15 ns)
&checked x      // nível 1 comprovada pelo compilador (0 ns)
&unsafe x       // nível 2 comprovada pelo programador (0 ns), requer bloco `unsafe`
&mut x          // referência mutável
&checked mut x
&unsafe mut x
*x              // desreferenciação — segura para &T/&checked T; insegura para &unsafe T e ponteiros brutos
```

Veja [language/references](/pt-br/docs/language/references).

## Atribuição composta {#compound-assignment}

`a += b` é açúcar sintático para `a = a + b`, mas o compilador chama o
protocolo `AddAssign` quando implementado, evitando uma cópia temporária:

```verum
let mut total = 10;
total += 4;                     // dessugarado para total.add_assign(4)

let mut label = "hello";
label += " world";              // Text implementa AddAssign<Text>
```

Todo operador aritmético/bit a bit binário tem uma contraparte `*Assign`.

## O operador `is` {#the-is-operator}

```verum
if value is Maybe.Some(x)    { ... }                 // teste de padrão, liga x
while result is Pending()    { poll(); }             // condição de laço
if x is not None             { use(x); }             // negação
```

`is` tem a mesma precedência que `==`/`<`/`>` (nível 11). Ele é um
**teste** de padrão; ligações introduzidas pelo padrão têm escopo fora
da expressão de teste onde acessíveis.

:::note{title="is não aceita guarda, e o teste de tipo é um padrão"}

**Uma guarda após o padrão é um erro de análise sintática.** Não existe `is P if cond`;
um teste de padrão com guarda deve ser escrito como um `match` com um ramo com guarda.

    if v is Some2(n) if n > 0 { ... }
    error<E018>: Parse error: unexpected keyword `if`, expected `{`

**O teste de tipo é um PADRÃO, não uma expressão.** `let flag = value is Int;`
é recusado — "Pattern 'Int' is not a defined constant" — porque a gramática
coloca `x is Type` sob padrões. Em posição de padrão ele funciona:

    let v: Int = 7;
    match v { x is Int => "Int", _ => "other" }     // "Int"

O teste de tipo compara o tipo em tempo de execução do valor com o tipo declarado.
Ele não compara um índice de string de nome de tipo com uma tag de variante.

Veja [language/patterns](/pt-br/docs/language/patterns) e
[language/active-patterns](/pt-br/docs/language/active-patterns).

:::

## O operador `as` {#the-as-operator}

`as` realiza uma **conversão verificada pelo compilador** entre tipos primitivos,
numéricos, de caractere, booleanos, de ponteiro, de referência e de objeto de
protocolo compatíveis:

```verum
let n: Int = 3.7 as Int;        // trunca em direção a zero para 3 (com aviso de truncamento)
let code: Int = 'A' as Int;     // valor escalar Unicode (65)
let p: &unsafe Byte = slice.as_ptr();
let b: Byte = n as Byte;
```

`as` **não** despacha para os protocolos `From` / `Into` e não pode analisar
`Text` (escrever `"42" as Int` é um erro de tipo). Para análise de texto, use
`Text.parse_int()` ou `FromStr.from_str` (por exemplo `"42".parse_int()` ou
`Int.from_str(&"42")`). Para conversões de tipos definidos pelo usuário, chame
`From.from(...)`, `.into()`, `TryFrom.try_from(...)` ou `.try_into()`.

## Pipe `|>` e pipe de método `|> .method()` {#pipe-and-method-pipe-method}

```verum
let sum =
    list
    |> .filter(|x| x > 0)
    |> .map(|x| x * 2)
    |> .sum();

// equivalente a:
let sum = list.filter(|x| x > 0).map(|x| x * 2).sum();
```

Para funções comuns:

```verum
value |> transform(extra_arg)
// dessugarado para:
transform(value, extra_arg)
```

A forma pipe de método (`|> .method(args)`) é açúcar sintático em nível de gramática
para pipelines encadeáveis; veja
[language/syntax](/pt-br/docs/language/syntax).

## Encadeamento opcional `?.` {#optional-chaining}

*Equivalente a:*

| | |
|---|---|
| `user?.address?.city?.name` | retorna `Maybe.None` se qualquer etapa for None |
| `user.and_then(\|u\| u.address)` |  |
| `.and_then(\|a\| a.city)` |  |
| `.and_then(\|c\| c.name)` |  |

Cada `?.method()` entra em curto-circuito em `Maybe.None`; o tipo de resultado é
`Maybe<Final>`.

## Coalescência nula `??` {#null-coalesce}

```verum
let name = preferred ?? default ?? "anonymous";
// preferred e default são Maybe<Text>; "anonymous" é o fallback final
```

`a ?? b` retorna `a.unwrap()` se `a.is_some()`, caso contrário `b`. Encadeia-se
associativamente à direita (`a ?? b ?? c` se agrupa como `a ?? (b ?? c)`).

## Propagação de erros `?` {#error-propagation}

```verum
fn load() -> Result<Config, Error> {
    let text = read_file(path)?;                     // propaga IoError → Error
    let cfg  = parse(&text)?;                        // propaga ParseError → Error
    Result.Ok(cfg)
}
```

`?` é pós-fixo. Em `Result.Ok(v)` ele avalia para `v`; em
`Result.Err(e)` ele retorna antecipadamente com `Result.Err(From.from(e))`,
o que converte o tipo de erro interno via `From`.

Também funciona em `Maybe`:

```verum
fn first(xs: &List<Int>) -> Maybe<Int> {
    let head = xs.first()?;                          // None se propaga
    Maybe.Some(*head * 2)
}
```

## Exemplos de precedência {#precedence-examples}

```verum
a + b * c == b * c + a          // analisado como: ((a + (b * c)) == ((b * c) + a))
let v = x ?? y |> .foo();       // analisado como: let v = (x ?? y) |> .foo();
a && b || c                     // analisado como: ((a && b) || c)
match x is Some(v) && v > 0 { ... }   // analisado como: match (x is Some(v) && v > 0)
-x.y                             // analisado como: -(x.y)
```

Para código de aparência ambígua, use parênteses.

## Veja também {#see-also}

- **[Sintaxe](/pt-br/docs/language/syntax)** — como os operadores se encaixam na
  gramática.
- **[Protocolos](/pt-br/docs/language/protocols)** — `Add`, `Ord`,
  `Display`, …
- **[Padrões](/pt-br/docs/language/patterns)** — o teste de padrão `is`.
- **[Tratamento de Erros](/pt-br/docs/language/error-handling)** — `?` em
  contexto.
- **[Referências](/pt-br/docs/language/references)** — `&T` / `&checked T`
  / `&unsafe T`.
