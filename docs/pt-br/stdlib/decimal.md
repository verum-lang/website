---
sidebar_position: 17
title: "core.text.numeric — Decimal, BigInt, BigDecimal, Rational e Modular"
description: "Aritmética numérica exata na biblioteca padrão: Decimal de precisão fixa, BigInt e BigDecimal de precisão arbitrária, frações canônicas Rational e primitivas de teoria dos números modular."
status: partial
status_detail: "A conformidade no interpretador cobre todos os cinco submódulos: bigint, rational e modular são estáveis; decimal e bigdecimal são parciais (com cobertura de regressão no interpretador e nativa em bigdecimal)."
slug: "/pt-br/docs/stdlib/decimal"
locale: "pt-br"
canonicalId: "stdlib/decimal"
canonicalSha256: "ac2e541ca9136215"
---

# `core.text.numeric` — Aritmética numérica exata {#core-text-numeric-exact-numeric-arithmetic}

`core.text.numeric` é a família numérica exata do Anel 2 (`data` em
`core/rings.toml`) do Verum para cargas de trabalho em que ponto flutuante
binário IEEE 754 (`Float`) introduz erro de representação. Todos os cinco
submódulos são implementados em Verum puro sem intrínsecos do compilador nem
extensões de AST, e seus itens principais são reexportados a partir de
`core.text.numeric`:

- **`Decimal`** (`core.text.numeric.decimal`) — decimal de coeficiente de 64
  bits com precisão fixa ($\text{coefficient} \times 10^{-\text{scale}}$,
  $0 \le \text{scale} \le 18$), zero alocação no heap.
- **`BigInt`** (`core.text.numeric.bigint`) — inteiro com sinal de precisão
  arbitrária em armazenamento little-endian na base $10^9$ com divisão pelo
  Algoritmo D de Knuth e serialização em bytes sem sinal.
- **`BigDecimal`** (`core.text.numeric.bigdecimal`) — decimal de precisão
  arbitrária apoiado em um coeficiente `BigInt` ($0 \le \text{scale} \le 1024$),
  usado para `NUMERIC` do PostgreSQL, `DECIMAL` do MySQL e `core.money.Money`.
- **`Rational`** (`core.text.numeric.rational`) — frações reduzidas exatas
  `numerator / denominator` sobre `BigInt` em que a divisão nunca perde
  precisão ($1/3 + 1/3 + 1/3 = 1$).
- **`modular`** (`core.text.numeric.modular`) — primitivas de teoria dos
  números sobre `BigInt`: `gcd`, `lcm`, `ext_gcd`, `mod_pow`, `mod_inverse`,
  `mod_sqrt` (Tonelli-Shanks), `is_probable_prime` de Miller-Rabin e Teorema
  Chinês dos Restos (`crt`, `crt2`).

## Escolhendo o tipo numérico adequado {#choosing-the-right-numeric-type}

| Carga de trabalho | Tipo recomendado | Por quê |
|---|---|---|
| Decimais exatos rápidos dentro de ~18 dígitos significativos | `core.text.numeric.Decimal` | Coeficiente `Int` de 64 bits sem alocação, com verificação de overflow e `RoundingMode` explícito |
| Inteiros de precisão arbitrária, contadores grandes, teoria dos números | `core.text.numeric.BigInt` | Inteiro com sinal ilimitado em blocos na base $10^9$ com `div_rem` e conversão de bytes |
| Decimais de alta precisão, multiplicadores financeiros encadeados, `NUMERIC` do PostgreSQL | `core.text.numeric.BigDecimal` | Coeficiente `BigInt` ilimitado com escala até `1024`; sem overflow intermediário de coeficiente |
| Divisão sem perda, razões exatas de reconciliação | `core.text.numeric.Rational` | Fração `BigInt` canônica reduzida; adia o arredondamento até a exibição via `to_bigdecimal` |
| Valores monetários com segurança de moeda | [`core.money.Money`](/pt-br/docs/stdlib/money) | Associa `BigDecimal` a uma `Currency` ISO 4217, impondo escala de subunidade e rejeitando incompatibilidades de moeda |
| Aritmética modular, primalidade, CRT, raízes quadradas modulares | `core.text.numeric.modular` | Implementações puras em `BigInt` de `gcd`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt`, `crt`, Miller-Rabin |
| Membros de bytes RSA / chave pública multiprecisão sem sinal | `core.math.big_uint.BigUint` | Membros sem sinal na base $2^{32}$ otimizados para layouts de bytes RFC 8017 e exponenciação modular |
| Laços científicos, tensores de ML, estatística | `Float` | Vazão de hardware IEEE 754 `f64` quando o arredondamento binário é aceitável |
| Carimbos de tempo, deslocamentos de bytes, contadores exatos | `Int` | Inteiro exato de 64 bits sem arredondamento nem alocação no heap |

## Início rápido {#quick-start}

```verum
mount core.text.numeric.{
    Decimal, BigInt, BigDecimal, Rational, RoundingMode,
    parse_decimal, parse_bigdecimal, parse_rational,
    mod_pow, mod_inverse,
};

fn main() {
    // Decimal de precisão fixa com arredondamento bancário
    let price = parse_decimal(&"19.95").unwrap();
    let qty = Decimal.from_int(3);
    let total = price.mul(&qty).unwrap();
    assert_eq(total.to_text(), "59.85");

    let share = total.div_round(&Decimal.from_int(2), 2).unwrap();
    assert_eq(share.to_text(), "29.92"); // HalfEven: 29.925 -> 29.92

    // Aritmética Rational sem perda
    let third = parse_rational(&"1/3").unwrap();
    let whole = third.add(&third).add(&third);
    assert_eq(whole.to_text(), "1");

    // BigDecimal de precisão arbitrária -> Rational exato -> BigDecimal arredondado
    let big = parse_bigdecimal(&"-12.340").unwrap();
    let frac = Rational.from_bigdecimal(&big);
    assert_eq(frac.to_text(), "-617/50");
    let approx = third.to_bigdecimal(4, RoundingMode.HalfEven).unwrap();
    assert_eq(approx.to_text(), "0.3333");

    // Aritmética modular sobre BigInt
    let inv = mod_inverse(&BigInt.from_int(3), &BigInt.from_int(11)).unwrap();
    assert_eq(inv.to_text(), "4"); // 3 * 4 = 12 == 1 (mod 11)
    let pow = mod_pow(&BigInt.from_int(2), &BigInt.from_int(10), &BigInt.from_int(1000)).unwrap();
    assert_eq(pow.to_text(), "24");
    print(f"total={total.to_text()}, inv={inv.to_text()}, pow={pow.to_text()}\n");
}
```

---

## Decimal de precisão fixa (`core.text.numeric.decimal`) {#fixed-precision-decimal-core-text-numeric-decimal}

`Decimal` armazena um valor exato na base 10
$\text{coefficient} \times 10^{-\text{scale}}$ em dois inteiros de 64 bits. Toda
operação verifica overflow e limites de escala e retorna
`Result<Decimal, DecimalError>`.

### Tipos e constantes {#types-and-constants}

```verum
public const MAX_SCALE: Int = 18;

public type Decimal is {
    coefficient: Int,    // inteiro com sinal de 64 bits; carrega o sinal
    scale:       Int,    // 0 <= scale <= MAX_SCALE (18)
};

public type DecimalError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | ScaleOutOfRange   { public scale: Int }
    | Overflow          { public op: Text }
    | DivByZero;

public type RoundingMode is
    | HalfEven    // arredondamento bancário (padrão IEEE 754; elimina viés de +0.5)
    | HalfUp      // metades para longe de zero
    | HalfDown    // metades em direção a zero
    | Truncate;   // truncamento incondicional em direção a zero
```

- `Decimal` implementa `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` e `Ord` (`Display` escreve `to_text()`, `Debug` escreve `Decimal(<value>)` e igualdade/ordenação comparam numericamente via `compare`).
- `RoundingMode` implementa `Clone`, `Copy`, `Display`, `Debug`, `PartialEq` e `Eq`.
- `DecimalError` implementa `Clone`, `Display`, `Debug`, `PartialEq` e `Eq`.

### Construtores, componentes e predicados {#constructors-components-and-predicates}

| Método | Assinatura | Notas |
|---|---|---|
| `Decimal.zero` / `Decimal.one` | `fn() -> Decimal` | `(0, 0)` e `(1, 0)` canônicos |
| `Decimal.from_int` | `fn(n: Int) -> Decimal` | Infalível `(n, 0)` |
| `Decimal.from_parts` | `fn(coefficient: Int, scale: Int) -> Result<Decimal, DecimalError>` | Rejeita `scale < 0` ou `scale > 18` com `ScaleOutOfRange` |
| `coefficient` / `scale` | `fn(&self) -> Int` | Coeficiente com sinal exato e contagem de dígitos fracionários (incluindo zeros finais retidos, ex.: `-12.340` → `-12340` e `3`) |
| `is_zero` / `is_negative` / `is_positive` | `fn(&self) -> Bool` | Classificação de sinal |
| `abs` / `neg` | `fn(&self) -> Decimal` | Magnitude e negação de sinal (preservando a escala) |

### Aritmética e arredondamento {#arithmetic-and-rounding}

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
public fn div_trunc(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
```

- `add` e `sub` alinham o operando de menor escala por meio de uma tabela de
  consulta `10^k` de 19 entradas e executam aritmética verificada de 64 bits,
  retornando `DecimalError.Overflow` se o alinhamento ou a adição excederem o
  intervalo com sinal de 64 bits.
- `mul` soma as escalas (rejeitando `scale > 18` com `ScaleOutOfRange`) e
  verifica overflow na multiplicação de 64 bits com sinal (rejeitando
  `Int64.MIN * k` para `k` fora de `{0, 1}`).
- `div` alinha as escalas dos operandos, extrai `precision + 1` dígitos de
  divisão longa com um bit pegajoso (sticky bit) para qualquer resíduo restante e
  arredonda de acordo com `mode`. A divisão respeita o sinal (`(-7) / 2` com
  `precision = 1` produz `-3.5`).
- `div_round` usa `RoundingMode.HalfEven` por padrão; `div_trunc` calcula o
  quociente inteiro com `scale = 0` e `RoundingMode.Truncate`.

Para o empate canônico `5 / 2 = 2.5` com `precision = 0`:

| Modo | Resultado | Regra de desempate |
|---|---|---|
| `RoundingMode.HalfEven` | `2` | Arredonda empates exatos para o dígito final par (`2.5 -> 2`, `3.5 -> 4`) |
| `RoundingMode.HalfUp` | `3` | Arredonda metades para longe de zero |
| `RoundingMode.HalfDown` | `2` | Arredonda metades em direção a zero (incrementa apenas quando o bit pegajoso está definido) |
| `RoundingMode.Truncate` | `2` | Descarta o dígito de arredondamento incondicionalmente |

### Comparação, análise e renderização {#comparison-parsing-and-rendering}

```verum
public fn compare(&self, other: &Decimal) -> Ordering;
public fn eq(&self, other: &Decimal) -> Bool;
public fn lt(&self, other: &Decimal) -> Bool;
public fn gt(&self, other: &Decimal) -> Bool;
public fn le(&self, other: &Decimal) -> Bool;
public fn ge(&self, other: &Decimal) -> Bool;

public fn parse_decimal(text: &Text) -> Result<Decimal, DecimalError>;
public fn to_text(&self) -> Text;
```

- `compare` segue um caminho rápido por sinal para sinais distintos e alinha as
  escalas para sinais iguais, recorrendo à comparação textual caso o próprio
  alinhamento de escala causasse overflow.
- `parse_decimal` aceita espaços em branco ASCII iniciais/finais opcionais
  (`' '`, `'\t'`, `'\n'`, `'\r'`), `+` ou `-` opcional, dígitos inteiros e um
  `.` opcional com dígitos fracionários. Admite `Int64.MIN` acumulando em
  direção ao limite negativo, preserva zeros fracionários finais (`"1.50"` →
  `coefficient: 150, scale: 2`) e rejeita notação científica (`e`/`E`) com
  `ParseInvalidShape`.
- `to_text` faz ida e volta exata para todo `Decimal` válido:
  `parse_decimal(&d.to_text()) == Result.Ok(d)`.

---

## Inteiros de precisão arbitrária (`core.text.numeric.bigint`) {#arbitrary-precision-integers-core-text-numeric-bigint}

`BigInt` representa inteiros com sinal arbitrariamente grandes como um indicador
de sinal mais uma `List<Int>` little-endian de blocos na base $10^9$
(`BIGINT_BASE = 1_000_000_000`, `BIGINT_DIGITS_PER_CHUNK = 9`). Invariantes
canônicos são mantidos em todo ponto de entrada público: sem blocos zero à
esquerda, cada bloco em `[0, 999_999_999]`, e zero é representado como
`sign = false`, `digits = []`.

### Tipos e superfície de erro {#types-and-error-surface}

```verum
public const BIGINT_BASE: Int = 1_000_000_000;
public const BIGINT_DIGITS_PER_CHUNK: Int = 9;

public type BigInt is {
    public sign:   Bool,       // true sse negativo; zero sempre tem sign = false
    public digits: List<Int>,  // blocos little-endian na base 10^9
};

public type BigIntError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | DivByZero;
```

- `BigInt` implementa `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` e `Ord` (`Display` escreve `to_text()`, `Debug` escreve `BigInt(<value>)` e igualdade/ordenação delegam a `compare`).
- `BigIntError` implementa `Clone`, `Display`, `Debug`, `PartialEq` e `Eq`.

### Resumo da API {#api-summary}

| Categoria | Assinaturas | Notas |
|---|---|---|
| Construtores | `BigInt.zero()`, `BigInt.one()`, `BigInt.from_int(n: Int)`, `parse_bigint(text: &Text) -> Result<BigInt, BigIntError>` | `parse_bigint` permite espaços em branco ASCII iniciais/finais e `+`/`-` opcional; rejeita pontos decimais e expoentes |
| Predicados e unários | `is_zero()`, `is_negative()`, `is_positive()`, `is_even()`, `is_odd()`, `abs()`, `neg()`, `clone()` | `is_even()` inspeciona apenas o bloco menos significativo (`10^9` é par) |
| Aritmética | `add(&other)`, `sub(&other)`, `mul(&other)`, `div_rem(&other) -> Result<(BigInt, BigInt), BigIntError>`, `div(&other)`, `rem(&other)` | Multiplicação escolar `O(N·M)`; caminho rápido de bloco único ou Algoritmo D de Knuth para divisão multibloco. `div_rem` usa convenção de sinal truncada em direção a zero (`rem` assume o sinal de `self`) |
| Comparação | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge` | Caminho rápido de sinal, seguido de comparação por quantidade de blocos e magnitude |
| Conversão escalar e de texto | `to_text() -> Text`, `to_int() -> Maybe<Int>` | `to_int()` retorna `Maybe.Some(n)` sse o valor couber em `Int` de 64 bits com sinal (incluindo `Int64.MIN`) |
| Interoperação de bytes sem sinal | `bit_length() -> Int`, `byte_length() -> Int`, `to_unsigned_bytes_be() -> List<Byte>`, `to_unsigned_bytes_be_padded(length: Int) -> List<Byte>`, `to_unsigned_bytes_le() -> List<Byte>`, `to_unsigned_bytes_le_padded(length: Int) -> List<Byte>`, `BigInt.from_unsigned_bytes_be(bytes: &List<Byte>) -> BigInt`, `BigInt.from_unsigned_bytes_le(bytes: &List<Byte>) -> BigInt` | Opera sobre a magnitude (sinal ignorado); `0` codifica para uma lista vazia; codificadores com padding retornam uma lista vazia se `byte_length() > length` |

### Exemplo {#example}

```verum
mount core.text.numeric.bigint.{BigInt, parse_bigint};

fn bigint_example() {
    let a = parse_bigint(&"123456789012345678901234567890").unwrap();
    let b = BigInt.from_int(987654321);
    let (q, r) = a.div_rem(&b).unwrap();
    assert(q.mul(&b).add(&r).eq(&a));

    let bytes = BigInt.from_int(0x0102).to_unsigned_bytes_be_padded(4);
    assert_eq(bytes.len(), 4);
    assert(BigInt.from_unsigned_bytes_be(&bytes).eq(&BigInt.from_int(0x0102)));
}
```

---

## Decimais de precisão arbitrária (`core.text.numeric.bigdecimal`) {#arbitrary-precision-decimals-core-text-numeric-bigdecimal}

`BigDecimal` associa um coeficiente `BigInt` a uma escala inteira de até
`MAX_SCALE_BIG = 1024`. Ele compartilha a semântica exata e o `RoundingMode` de
`Decimal` sem o teto de coeficiente de 64 bits, eliminando overflow
intermediário de coeficiente em cálculos financeiros ou de banco de dados
encadeados.

### Tipos e constantes {#types-and-constants-1}

```verum
public const MAX_SCALE_BIG: Int = 1024;

public type BigDecimal is {
    coefficient: BigInt,
    scale:       Int,       // 0 <= scale <= MAX_SCALE_BIG (1024)
};

public type BigDecimalError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | ScaleOutOfRange   { public scale: Int }
    | DivByZero;
```

Observe que `BigDecimalError` não possui variante `Overflow` porque o coeficiente
`BigInt` é ilimitado; `mul` e `div` só retornam `ScaleOutOfRange` quando a
escala resultante excede `MAX_SCALE_BIG`.

- `BigDecimal` implementa `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` e `Ord` (`Display` escreve `to_text()`, `Debug` escreve `BigDecimal(<value>)` e igualdade/ordenação comparam numericamente entre escalas via `compare`).
- `BigDecimalError` implementa `Clone`, `Display`, `Debug`, `PartialEq` e `Eq`.

### Resumo da API {#api-summary-1}

| Categoria | Assinaturas | Notas |
|---|---|---|
| Construtores | `BigDecimal.zero()`, `BigDecimal.one()`, `BigDecimal.from_int(n)`, `BigDecimal.from_bigint(b: &BigInt)`, `BigDecimal.from_decimal(d: &Decimal)`, `BigDecimal.from_parts(coefficient: BigInt, scale: Int) -> Result<BigDecimal, BigDecimalError>`, `parse_bigdecimal(text: &Text) -> Result<BigDecimal, BigDecimalError>` | `from_decimal` preserva coeficiente e escala sem perda |
| Componentes e predicados | `coefficient(&self) -> &BigInt`, `scale(&self) -> Int`, `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()` | Toma emprestado o `&BigInt` exato do coeficiente sem estreitamento |
| Aritmética | `add(&other)`, `sub(&other)`, `mul(&other)`, `div(&other, precision: Int, mode: RoundingMode)`, `div_round(&other, precision: Int)`, `div_trunc(&other)` | Todas retornam `Result<BigDecimal, BigDecimalError>`; `div` trata o sinal exato do quociente mesmo quando os dígitos retidos são zero |
| Comparação e conversão | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `try_to_decimal(&self) -> Maybe<Decimal>` | `try_to_decimal()` retorna `Maybe.Some` sse `coefficient` couber em `Int` e `scale` estiver em `0..=18` (retornando `Maybe.None` para zero na escala `19`) |

---

## Racionais exatos (`core.text.numeric.rational`) {#exact-rationals-core-text-numeric-rational}

`Rational` representa números racionais exatos como frações reduzidas canônicas
`numerator / denominator` sobre `BigInt`:

- `denominator > 0` sempre (o sinal reside em `numerator`).
- `gcd(|numerator|, denominator) == 1` após toda operação.
- Zero é canonicamente `0 / 1`.

### Tipos e superfície de erro {#types-and-error-surface-1}

```verum
public type Rational is {
    numerator:   BigInt,
    denominator: BigInt,
};

public type RationalError is
    | DenominatorIsZero
    | ParseEmpty
    | ParseInvalidShape { public reason: Text }
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int };
```

- `Rational` implementa `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` e `Ord` (`Display` escreve `to_text()`, `Debug` escreve `Rational(<value>)` e igualdade/ordenação delegam a `compare`).
- `RationalError` implementa `Clone`, `Display`, `Debug`, `PartialEq` e `Eq`.

### Resumo da API {#api-summary-2}

| Categoria | Assinaturas | Notas |
|---|---|---|
| Construtores | `Rational.zero()`, `Rational.one()`, `Rational.from_int(n)`, `Rational.from_bigint(b: &BigInt)`, `Rational.from_decimal(d: &Decimal)`, `Rational.from_bigdecimal(bd: &BigDecimal)`, `Rational.from_parts(num: BigInt, den: BigInt) -> Result<Rational, RationalError>`, `parse_rational(text: &Text) -> Result<Rational, RationalError>` | `parse_rational` aceita forma de barra (`"3/4"`, `"-22/7"`), forma inteira (`"-7"`) ou forma decimal (`"-12.340"` → `-617/50`); rejeita `"x/0"` com `DenominatorIsZero` |
| Predicados e unários | `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()`, `reciprocal() -> Result<Rational, RationalError>` | `reciprocal()` retorna erro `DenominatorIsZero` em `0` |
| Aritmética exata | `add(&other) -> Rational`, `sub(&other) -> Rational`, `mul(&other) -> Rational`, `div(&other) -> Result<Rational, RationalError>` | Todas as quatro operações são exatas e reduzidas automaticamente via MDC euclidiano |
| Comparação, renderização e arredondamento | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `to_bigdecimal(precision: Int, mode: RoundingMode) -> Result<BigDecimal, BigDecimalError>` | `to_text()` renderiza `"num"` quando `denominator == 1`, caso contrário `"num/den"`; `to_bigdecimal` consolida para uma escala finita na fronteira |

### Conversões exatas entre tipos {#exact-cross-type-conversions}

- `Decimal` → `BigDecimal`: `BigDecimal.from_decimal(&d)` preserva o
  coeficiente e a escala exatos.
- `BigDecimal` → `Decimal`: `bd.try_to_decimal()` é bem-sucedido sse o
  coeficiente couber em `Int` e `scale` estiver em `0..=18`.
- `Decimal` / `BigDecimal` → `Rational`: `Rational.from_decimal(&d)` e
  `Rational.from_bigdecimal(&bd)` constroem a fração reduzida exatamente (por
  exemplo, `-12.340` torna-se `-617/50`).
- `Rational` → `BigDecimal`: `r.to_bigdecimal(precision, mode)` arredonda a
  fração exata para a escala decimal solicitada.

---

## Aritmética modular e teoria dos números (`core.text.numeric.modular`) {#modular-arithmetic-and-number-theory-core-text-numeric-modular}

`core.text.numeric.modular` fornece algoritmos de teoria dos números sobre
`BigInt` usando redução euclidiana matemática em `[0, m)` (resíduos não
negativos).

### Taxonomia de erros {#error-taxonomy}

```verum
public type ModularError is
    | ZeroModulus
    | NoInverse           { reason: Text }
    | NegativeExponent    { reason: Text }
    | LengthMismatch      { residues_len: Int, moduli_len: Int }
    | EmptyInput          { what: Text }
    | NotCoprime          { reason: Text }
    | NotQuadraticResidue { reason: Text }
    | NotPrime            { reason: Text };
```

`ModularError` implementa `Clone`, `Display`, `Debug`, `PartialEq` e `Eq`.

### Funções {#functions}

| Função | Assinatura | Semântica e condições de erro |
|---|---|---|
| `gcd` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | Máximo divisor comum euclidiano não negativo; `gcd(0, b) == \|b\|`, `gcd(0, 0) == 0` |
| `lcm` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | Mínimo múltiplo comum não negativo `\|a * b\| / gcd(a, b)`; retorna `0` se qualquer operando for `0` |
| `ext_gcd` | `fn(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)` | Algoritmo de Euclides estendido iterativo retornando `(g, s, t)` tal que `a * s + b * t == g` |
| `mod_pow` | `fn(base: &BigInt, exp: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | Exponenciação por quadrados $base^{exp} \bmod m$; `m == 1` produz `0`, `exp == 0` produz `1` (para `m > 1`); rejeita `m == 0` (`ZeroModulus`) e `exp < 0` (`NegativeExponent`) |
| `mod_inverse` | `fn(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | Único $x \in [0, m)$ com $a \cdot x \equiv 1 \pmod m$ via `ext_gcd`; rejeita `m == 0` (`ZeroModulus`) ou $\gcd(a, m) \ne 1$ (`NoInverse`) |
| `mod_sqrt` | `fn(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>` | Raiz quadrada modular de Tonelli-Shanks ($x^2 \equiv a \pmod p$ para primo ímpar `p`), com caminho rápido em forma fechada para $p \equiv 3 \pmod 4$. Rejeita $p < 3$ ou `p` par (`NotPrime`) e não resíduos via critério de Euler (`NotQuadraticResidue`). O chamador deve garantir que `p` seja primo |
| `is_probable_prime` | `fn(n: &BigInt, witnesses: &List<BigInt>) -> Bool` | Teste determinístico de primalidade Miller-Rabin sobre testemunhas fornecidas pelo chamador (testemunhas fora de `[2, n - 2]` são ignoradas). Usar `{2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37}` é determinístico para $n < 3{,}317{,}044{,}064{,}679{,}887{,}385{,}961{,}981$ |
| `crt` | `fn(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>` | Teorema Chinês dos Restos construtivo retornando único $x \in [0, \prod m_i)$; rejeita tamanhos incompatíveis (`LengthMismatch`), listas vazias (`EmptyInput`), módulo zero (`ZeroModulus`) ou módulos não coprimos (`NotCoprime`) |
| `crt2` | `fn(a1: &BigInt, n1: &BigInt, a2: &BigInt, n2: &BigInt) -> Result<BigInt, ModularError>` | Invólucro de conveniência para dois módulos sobre `crt` |

### Exemplo: CRT, Tonelli-Shanks e Miller-Rabin {#example-crt-tonelli-shanks-and-miller-rabin}

```verum
mount core.text.numeric.bigint.BigInt;
mount core.text.numeric.modular.{
    ext_gcd, crt2, mod_sqrt, is_probable_prime,
};

fn modular_example() {
    // Identidade de Euclides estendida: 240*s + 46*t == gcd(240, 46) == 2
    let a = BigInt.from_int(240);
    let b = BigInt.from_int(46);
    let (g, s, t) = ext_gcd(&a, &b);
    assert_eq(g.to_text(), "2");
    assert(a.mul(&s).add(&b.mul(&t)).eq(&g));

    // Teorema Chinês dos Restos: x ≡ 2 (mod 3), x ≡ 3 (mod 5) => x = 8 (mod 15)
    let x = crt2(
        &BigInt.from_int(2), &BigInt.from_int(3),
        &BigInt.from_int(3), &BigInt.from_int(5),
    ).unwrap();
    assert_eq(x.to_text(), "8");

    // Raiz quadrada modular: r^2 ≡ 10 (mod 13) => r = 6 ou 7
    let p = BigInt.from_int(13);
    let root = mod_sqrt(&BigInt.from_int(10), &p).unwrap();
    assert(root.mul(&root).rem(&p).unwrap().eq(&BigInt.from_int(10)));

    // Verificação determinística de Miller-Rabin
    let witnesses: List<BigInt> = [
        BigInt.from_int(2), BigInt.from_int(3),
        BigInt.from_int(5), BigInt.from_int(7),
    ];
    assert(is_probable_prime(&BigInt.from_int(1_000_000_007), &witnesses));
}
```

---

## Implementações de protocolos padrão {#standard-protocol-implementations}

Todo tipo de valor numérico e tipo de erro em `core.text.numeric` implementa
os protocolos padrão de formatação, clonagem e igualdade (com `Ord` em todos os
valores numéricos ordenados e `Copy` nos tipos alocados na pilha):

| Tipo | Protocolos implementados | Notas |
|---|---|---|
| `Decimal` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | `PartialEq`/`Eq`/`Ord` comparam numericamente entre escalas via `compare`; `Display` escreve `to_text()`, `Debug` escreve `Decimal(<value>)` |
| `RoundingMode` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` | `Display` e `Debug` escrevem o nome da variante (`HalfEven`, `HalfUp`, `HalfDown`, `Truncate`) |
| `BigInt` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | `List<Int>` apoiada em heap (não `Copy`); `Display` escreve `to_text()`, `Debug` escreve `BigInt(<value>)` |
| `BigDecimal` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Apoiado em `BigInt` (não `Copy`); `PartialEq`/`Eq`/`Ord` comparam numericamente entre escalas via `compare` |
| `Rational` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Apoiado em `BigInt` (não `Copy`); `Display` escreve `to_text()`, `Debug` escreve `Rational(<value>)` |
| `DecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Igualdade estrutural entre variantes e campos |
| `BigIntError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Igualdade estrutural entre variantes e campos |
| `BigDecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Igualdade estrutural entre variantes e campos |
| `RationalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Igualdade estrutural entre variantes e campos |
| `ModularError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Igualdade estrutural entre variantes e campos |

---

## Integração com `NUMERIC` do PostgreSQL {#integration-with-postgresql-numeric}

O codec binário wire do PostgreSQL em `core.database.postgres.wire.codec` faz a
ponte direta tanto de `Decimal` quanto de `BigDecimal` de precisão arbitrária
para o formato wire `NUMERIC` em base 10000 do PostgreSQL:

```verum
mount core.database.postgres.wire.codec.{
    encode_numeric_from_int,
    encode_numeric_from_decimal,
    encode_numeric_from_bigdecimal,
    encode_numeric_from_text,
    decode_numeric_to_bigdecimal,
};

// Caminho rápido para inteiros sem alocação:
public fn encode_numeric_from_int(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: Int,
) -> Bool;

// Codificador Decimal de precisão fixa (delega via BigDecimal ao codificador compartilhado em base 10000):
public fn encode_numeric_from_decimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &Decimal,
) -> Bool;

// Codificador BigDecimal de precisão arbitrária (toda a faixa NUMERIC do PostgreSQL):
public fn encode_numeric_from_bigdecimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &BigDecimal,
) -> Bool;

// Codificador de conveniência para texto (analisa via parse_bigdecimal, removendo o limite de 18 dígitos):
public fn encode_numeric_from_text(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    text:  &Text,
) -> Bool;

// Decodificador binário wire para BigDecimal (rejeita NaN e ±Infinity do PostgreSQL):
public fn decode_numeric_to_bigdecimal(
    slice: &ArenaSlice,
    arena: &SpindleArena,
) -> Result<BigDecimal, DbError>;
```

## Limites atuais {#v0-boundaries-and-v1-follow-ups}

| Superfície | Comportamento atual | Notas |
|---|---|---|
| Precisão e escala de `Decimal` | Coeficiente `Int` de 64 bits (~18 dígitos significativos), escala `0..=18` | Use `BigDecimal` quando os valores excederem a faixa de 64 bits ou a escala `18` |
| Precisão e escala de `BigDecimal` | Coeficiente `BigInt` ilimitado, escala `0..=1024` (`MAX_SCALE_BIG`) | Limita a escala para evitar crescimento descontrolado de memória em cadeias de multiplicação |
| Operações mistas `Decimal` / `BigDecimal` | Conversão explícita necessária | Converta via `BigDecimal.from_decimal(&d)` ou `bd.try_to_decimal()` |
| Divisão e arredondamento | Suportados via `div(&other, precision, mode)`, `div_round` (`HalfEven`) e `div_trunc` | Disponível em `Decimal` e `BigDecimal`; `Rational.div` é exata |
| Análise de notação científica | Não suportada em `parse_decimal` / `parse_bigdecimal` | Forneça forma decimal padrão (ex.: `"1500"` em vez de `"1.5e3"`) |
| Raiz quadrada e transcendentais | Não suportadas em `Decimal` / `BigDecimal` | Raiz quadrada modular (`mod_sqrt`) é suportada em `BigInt` sobre primos ímpares |
| Multiplicação de `BigInt` e interoperação de bytes | Multiplicação escolar `O(N·M)`; conversão `O(N^2)` base $10^9$ ↔ base 256 | Use `core.math.big_uint.BigUint` para grandes membros criptográficos sem sinal na base $2^{32}$ |
| `mod_sqrt` e `is_probable_prime` | `mod_sqrt` pressupõe primo ímpar `p` (limita busca de não resíduo a `10_000` e iterações de laço a `1_024`); `is_probable_prime` recebe testemunhas explícitas | Valide `p` com `is_probable_prime` quando a primalidade ainda não estiver garantida |

## Status de conformidade {#conformance-status}

| Submódulo | Status | Suíte de conformidade |
|---|---|---|
| `core.text.numeric.decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) |
| `core.text.numeric.bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) |
| `core.text.numeric.bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) |
| `core.text.numeric.rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) |
| `core.text.numeric.modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) |

## Veja também {#see-also}

- **[Stdlib → money](/pt-br/docs/stdlib/money)** — `Money` com reconhecimento de moeda construído sobre `BigDecimal`.
- **[Stdlib → PostgreSQL](/pt-br/docs/stdlib/database-postgres)** — codec wire binário `NUMERIC` usando `Decimal` e `BigDecimal`.
- **[Stdlib → text](/pt-br/docs/stdlib/text)** — `Text`, formatação e utilitários de análise.
- **[Stdlib → math](/pt-br/docs/stdlib/math)** — matemática em ponto flutuante e `core.math.big_uint.BigUint`.
