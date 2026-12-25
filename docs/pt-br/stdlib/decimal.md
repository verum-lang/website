---
sidebar_position: 17
title: "core.text.numeric.decimal — aritmética decimal de precisão fixa"
description: "Tipo Decimal fundamental de precisão fixa para cargas de trabalho monetárias, financeiras e numéricas sem perda. Análise / renderização / adição / subtração / multiplicação / divisão / comparação com semântica de arredondamento bancário."
status: partial
slug: "/pt-br/docs/stdlib/decimal"
locale: "pt-br"
canonicalId: "stdlib/decimal"
canonicalSha256: "d8e2af3e56f2a031"
---

# `core.text.numeric.decimal` {#core-text-numeric-decimal}

`Decimal` é um tipo fundamental da biblioteca padrão para casos de uso em que
ponto flutuante binário (`Float = f64`) é inadequado: valores monetários,
cálculos financeiros, leituras de instrumentos científicos e vinculação de
parâmetros `NUMERIC` do PostgreSQL. Os valores são representados
exatamente como

```text
value = coefficient × 10^(-scale)
```

A implementação é **pura da biblioteca padrão** — sem novos nós da AST, sem
novas intrínsecas de compilador. Cada operação é verificada contra estouro
(overflow) e expõe uma variante precisa de `DecimalError` quando a
representação não comporta o resultado.

## Quando usar Decimal {#when-to-use-decimal}

| Carga de trabalho                     | Usar           | Motivo |
|---------------------------------------|----------------|--------|
| Dinheiro (USD, EUR, JPY, …)           | `Decimal`      | O arredondamento de ponto flutuante produz perda real de dinheiro em escala. |
| Vinculação de parâmetros PG `NUMERIC` | `Decimal`      | A codificação binária agora faz ponte por meio de `encode_numeric_from_decimal`. |
| Leituras científicas com escala conhecida | `Decimal`  | Preservação exata da resolução do instrumento. |
| Estatística, laços rápidos, ML        | `Float`        | `Decimal` é mais lento por operação; recorra a ele apenas quando a corretude exigir. |
| Timestamps sub-nanossegundos          | `Int` ns       | Tempo não deve sofrer arredondamento. |

## Superfície do tipo {#type-surface}

```verum
public type Decimal is {
    coefficient: Int,    // i64 com sinal; o sinal do valor acompanha o sinal do coeficiente
    scale:       Int,    // 0 ≤ scale ≤ 18
};

public type DecimalError is
      ParseEmpty
    | ParseInvalidChar { byte_offset: Int, byte: Int }
    | ParseInvalidShape { reason: Text }
    | ScaleOutOfRange   { scale: Int }
    | Overflow          { op: Text }
    | DivByZero;

public type RoundingMode is
      HalfEven    // arredondamento bancário (padrão IEEE 754; elimina viés de +0.5)
    | HalfUp      // metades afastando-se de zero
    | HalfDown    // metades em direção a zero
    | Truncate;   // truncamento incondicional em direção a zero
```

`MAX_SCALE = 18` — a maior escala que cabe dentro de um coeficiente `i64`
com pelo menos um dígito significativo. A construção além desse limite
expõe `ScaleOutOfRange { scale }`.

## Construtores {#constructors}

```verum
implement Decimal {
    public fn zero()                             -> Decimal;
    public fn one()                              -> Decimal;
    public fn from_int(n: Int)                   -> Decimal;
    public fn from_parts(c: Int, s: Int)         -> Result<Decimal, DecimalError>;
}
```

`zero` e `one` são canônicos: `(coefficient: 0, scale: 0)` e
`(coefficient: 1, scale: 0)`. `from_int` não pode falhar.
`from_parts` rejeita `scale ∉ [0, 18]`.

## Componentes exatos e conversões {#exact-components-and-conversions}

`coefficient()` retorna o inteiro com sinal e `scale()` retorna o número de casas decimais, incluindo zeros à direita. Por exemplo, os componentes de `-12.340` são `-12340` e `3`. Ambos os métodos tomam o decimal por empréstimo. Um `Decimal` fixo retorna um coeficiente `Int`, e um `BigDecimal` retorna um `&BigInt` compartilhado.

`BigDecimal.from_decimal(&value)` preserva ambos os componentes. Na outra direção, `try_to_decimal()` retorna `Maybe.Some` quando o coeficiente cabe em `Int` e a escala está em `0..=18`. Retorna `Maybe.None` para um coeficiente ou escala maiores, incluindo zero na escala 19. `Rational.from_decimal` e `Rational.from_bigdecimal` constroem a fração reduzida exatamente. Por exemplo, `-12.340` resulta em `-617/50`.

## Predicados {#predicates}

```verum
public fn is_zero(&self)     -> Bool;
public fn is_negative(&self) -> Bool;
public fn is_positive(&self) -> Bool;
public fn abs(&self)         -> Decimal;
public fn neg(&self)         -> Decimal;
```

## Aritmética {#arithmetic}

```verum
public fn add(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
public fn sub(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
public fn mul(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
public fn div(
    &self,
    other:     &Decimal,
    precision: Int,
    mode:      RoundingMode,
) -> Result<Decimal, DecimalError>;
public fn div_round(&self, other: &Decimal, precision: Int) -> Result<Decimal, DecimalError>;
public fn div_trunc(&self, other: &Decimal)                  -> Result<Decimal, DecimalError>;
```

`add` / `sub` alinham escalas por meio da tabela `POW10` de 19 entradas e
então somam ou subtraem coeficientes com `checked_add` / `checked_sub`.
`mul` usa intermediário `i128` para o produto dos coeficientes antes de
reestreitar.

`div` executa divisão longa clássica sobre os coeficientes `i64`,
iterando `precision + 1` passos de divisão longa (o `+1` é o dígito de
arredondamento), rastreia um bit sticky pelo resto pós-laço e aplica a
política de arredondamento na tupla `(round_digit, sticky)`. A divisão é
**sensível ao sinal**: `(-7) / 2` em `HalfEven` resulta em `-3.5`.

```verum
let a = Decimal.from_parts(50, 1)?;   // 5.0
let b = Decimal.from_parts(20, 1)?;   // 2.0
let q = a.div(&b, 2, RoundingMode.HalfEven)?;
// q = Decimal { coefficient: 250, scale: 2 }   →  "2.50"
```

### Semântica dos modos de arredondamento {#rounding-mode-semantics}

Para o empate canônico de metade `5/2 = 2.5`:

| Modo        | Resultado | Notas |
|-------------|-----------|-------|
| `HalfEven`  | `2`       | último dígito representável par (2 par, 3 ímpar → 2) |
| `HalfUp`    | `3`       | arredonda metades afastando-se de zero |
| `HalfDown`  | `2`       | arredonda metades em direção a zero |
| `Truncate`  | `2`       | descarta o dígito de arredondamento |

`HalfEven` é o padrão para `div_round` porque elimina o viés sistemático
de `+0.5` que `HalfUp` simples introduz ao longo de muitas operações.

## Comparação {#comparison}

```verum
public fn compare(&self, other: &Decimal) -> Ordering;
public fn eq(&self, other: &Decimal) -> Bool;
public fn lt(&self, other: &Decimal) -> Bool;
public fn gt(&self, other: &Decimal) -> Bool;
public fn le(&self, other: &Decimal) -> Bool;
public fn ge(&self, other: &Decimal) -> Bool;
```

`compare` segue um caminho rápido por sinal: sinais distintos decidem a
ordenação sem tocar nos coeficientes. Valores com o mesmo sinal alinham
escalas e comparam coeficientes diretamente. No caso degenerado em que o
próprio alinhamento de escala causaria estouro, `compare` recorre à
comparação do texto renderizado — lento, mas sempre correto.

## Análise e renderização {#parse-and-render}

```verum
public fn parse_decimal(text: &Text) -> Result<Decimal, DecimalError>;
public fn to_text(&self)             -> Text;
```

`parse_decimal` aceita a gramática decimal canônica:

```ebnf
decimal     = [sign] digit+ ['.' digit+]
sign        = '+' | '-'
```

Notação científica não é aceita atualmente por `parse_decimal`.
Zeros à direita na parte fracionária são **preservados**:
`parse_decimal("1.50")` produz `(coefficient: 150, scale: 2)`, e
`to_text` emite `"1.50"`.

`to_text` é exato em bytes em relação ao formato de texto canônico.
Propriedade de ida e volta (round-trip):
`parse_decimal(d.to_text()) = Ok(d)` para todo `Decimal d` bem-formado.

## Integração com PostgreSQL `NUMERIC` {#integration-with-postgresql-numeric}

O codec de rede do PG em `core.db.postgres.codec` expõe dois
codificadores que fazem ponte por meio de `Decimal`:

```verum
// Caminho rápido para inteiros (sem alocação de Decimal).
public fn encode_numeric_from_int(
    buf:   &mut WireBuf,
    arena: &Arena,
    n:     Int,
) -> Bool;

// Codificador apoiado por Decimal (valores não inteiros).
public fn encode_numeric_from_decimal(
    buf:   &mut WireBuf,
    arena: &Arena,
    d:     &Decimal,
) -> Bool;

// Invólucro de conveniência: Text → Decimal → encode.
public fn encode_numeric_from_text(
    buf:   &mut WireBuf,
    arena: &Arena,
    s:     &Text,
) -> Bool;
```

Toda vinculação de parâmetro `NUMERIC` usa o caminho binário de rede com
fidelidade completa no lado do PostgreSQL.

## Limites atuais {#v0-boundaries-and-v1-follow-ups}

| Superfície | Comportamento atual | Notas |
|---|---|---|
| Precisão do coeficiente | `Int` (i64, ~18 dígitos significativos) | Coeficientes `BigInt` de precisão arbitrária não estão implementados |
| Intervalo de escala | `[0, 18]` | Limitado pelo intervalo de coeficiente de 64 bits |
| Análise de notação científica | Não suportada | Use a forma decimal (ex.: `"1500"` em vez de `"1.5e3"`) |
| Raiz quadrada, transcendentais | Não suportadas | Requer representação intermediária de precisão estendida |
| Divisão | Suportada (`RoundingMode.HalfEven` padrão) | Modos de arredondamento explícitos via `div_rounded` |
| Arredondamento bancário | Suportado (`RoundingMode.HalfEven`) | Modo padrão de desempate |

## Testes {#testing}

O conjunto de testes funcionais exaustivos reside em
`vcs/specs/L2-standard/text/numeric_decimal.vr`. Ele exercita:

- Todo construtor + todo caminho de erro.
- Alinhamento de escala em adição / subtração / multiplicação + detecção de estouro.
- Todos os quatro modos de arredondamento no empate canônico de metade `5/2`.
- Propagação de sinal incluindo saturação de `i64::MIN`.
- Fidelidade de ida e volta na análise / renderização incluindo preservação de
  zeros à direita.

## Referências cruzadas {#cross-references}

- [Codec de rede do PostgreSQL](./database-postgres.md) — o principal
  consumidor V1.
- [`stdlib/text`](./text.md) — utilitários de análise de texto.
- [`stdlib/math`](./math.md) — para equivalentes em ponto flutuante.
