---
sidebar_position: 18
title: "Money — valor monetário com reconhecimento de moeda"
description: "Descritores de Currency ISO 4217 e valores Money apoiados em BigDecimal com aritmética verificada por moeda, arredondamento explícito e divisão que preserva o resto."
status: partial
status_detail: "core-tests/money/currency e core-tests/money/money possuem cobertura no interpretador sobre descritores de Currency ISO 4217, o ADT MoneyError e construtores de Money apoiados em BigDecimal, aritmética verificada por moeda, arredondamento explícito, divisão que preserva o resto, comparações e formatação ISO; a paridade com AOT nativo exige validação separada."
slug: "/pt-br/docs/stdlib/money"
locale: "pt-br"
canonicalId: "stdlib/money"
canonicalSha256: "82579d831bc0e8bd"
---

# `core.money` — Valores monetários com reconhecimento de moeda {#core-money-currency-aware-monetary-values}

`core.money` fornece aritmética financeira exata e marcada com moeda no **Anel 5
(domain)**. Cada valor `Money` associa um montante `BigDecimal` de precisão
arbitrária a um descritor `Currency` ISO 4217, impondo que a escala decimal
sempre seja igual à precisão de menor unidade da moeda (por exemplo, `2` casas
decimais para `USD`, `0` para `JPY` e `3` para `BHD`).

Monte os tipos e construtores predefinidos de moeda diretamente da raiz do
módulo (`mount core.money.{Money, MoneyError, Currency, usd, eur};`) ou dos
submódulos definidores `core.money.currency` e `core.money.money`.

## Escolhendo uma API monetária ou numérica {#choosing-a-monetary-or-numeric-api}

| Necessidade | Use | Módulo |
| --- | --- | --- |
| Lançamentos contábeis exatos, preços, faturas e saldos com moeda e escala de subunidade impostas | `Money` (`from_minor_units`, `from_amount`, `add`, `sub`) | `core.money.money` (reexportado em `core.money`) |
| Metadados de moeda ISO 4217 e 25 fábricas predefinidas de zero/duas/três casas decimais | `Currency`, `usd()`, `eur()`, `jpy()`, `bhd()`, etc. | `core.money.currency` (reexportado em `core.money`) |
| Escalonamento por alíquota/taxa com arredondamento explícito e divisão de contas que preserva o resto | `mul_scalar`, `div_scalar`, `split`, `RoundingMode` | `core.money` + `core.text.numeric` |
| Taxas adimensionais, percentuais, pontos-base e fórmulas intermediárias de precisão arbitrária | `Decimal`, `BigDecimal`, `Rational` ([`core.text`](./text)) | `core.text.numeric` |
| Matemática de ponto flutuante científica ou geométrica não financeira | `Float` / `Float32` | `core.base` / `core.math` |

## Início rápido {#quick-start}

Este exemplo calcula o subtotal de uma fatura, aplica um imposto de venda de
8,25% com arredondamento bancário (`RoundingMode.HalfEven`) e divide o total
final entre três pagadores sem perder nem fabricar um centavo:

```verum
mount core.money.{Money, MoneyError, usd};
mount core.text.numeric.{BigInt, RoundingMode, parse_bigdecimal};

fn invoice_per_person() -> Result<List<Money>, MoneyError> {
    let subtotal = Money.from_minor_units(BigInt.from_int(10000), usd())?;
    let tax_rate = parse_bigdecimal(&"0.0825").unwrap();

    let tax = subtotal.mul_scalar(&tax_rate, RoundingMode.HalfEven)?;
    let total = subtotal.add(&tax)?;
    assert_eq(total.currency().code(), &"USD");
    assert_eq(total.to_text(), "108.25 USD");

    // 108.25 USD = 10825 centavos = 3 * 3608 + 1 centavo de resto
    let shares = total.split(3)?;
    assert_eq(shares[0].to_text(), "36.09 USD");
    assert_eq(shares[1].to_text(), "36.08 USD");
    assert_eq(shares[2].to_text(), "36.08 USD");
    Result.Ok(shares)
}

fn main() {
    let shares = invoice_per_person().unwrap();
    print(f"shares: {shares[0].to_text()}, {shares[1].to_text()}, {shares[2].to_text()}\n");
}
```

## Estrutura do módulo {#module-layout}

| Módulo | Exportações |
| --- | --- |
| `core.money` | Reexportações na raiz de `Currency`, todas as 25 fábricas predefinidas de moeda ISO 4217, `Money` e `MoneyError`. |
| `core.money.currency` | Tipo descritor `Currency`, métodos inerentes, implementações de protocolo e as 25 fábricas predefinidas de moeda. |
| `core.money.money` | Tipo de valor `Money`, construtores, predicados, aritmética, divisão justa, comparações, renderização e `MoneyError`. |

## `Currency` {#currency}

`Currency` armazena um código de moeda e sua precisão decimal de subunidade em
campos privados. Clonar é barato porque `Text` possui contagem de referências.
`Currency` implementa `Clone`, `Display` (renderizando apenas o código ISO como
`"USD"`), `Debug`, `PartialEq` e `Eq`.

| Método | Assinatura | Descrição |
| --- | --- | --- |
| `Currency.new` | `fn new(code: Text, minor_units: Int) -> Currency` | Constrói um descritor de moeda personalizado. O chamador é responsável pela validade do código ISO e pela precisão de subunidade. |
| `code` | `fn code(&self) -> &Text` | Toma emprestado o código de moeda ISO 4217. |
| `minor_units` | `fn minor_units(&self) -> Int` | Retorna a precisão decimal (número de dígitos fracionários em uma menor unidade). |
| `eq` | `fn eq(&self, other: &Currency) -> Bool` | Compara duas moedas apenas pelo código ISO (corresponde a `PartialEq` / `==`). |

### Fábricas ISO 4217 predefinidas {#predefined-iso-4217-factories}

Todas as 25 funções de fábrica sem argumentos retornam um valor `Currency` e
são reexportadas em `core.money`:

| Unidades menores | Construtores |
| --- | --- |
| `0` (sem subunidade fracionária) | `jpy` (JPY), `krw` (KRW), `vnd` (VND), `clp` (CLP), `isk` (ISK) |
| `2` (centavos / padrão) | `usd` (USD), `eur` (EUR), `gbp` (GBP), `cad` (CAD), `aud` (AUD), `nzd` (NZD), `chf` (CHF), `cny` (CNY), `inr` (INR), `brl` (BRL), `mxn` (MXN), `zar` (ZAR), `sek` (SEK), `nok` (NOK), `dkk` (DKK) |
| `3` (fils / millimes) | `bhd` (BHD), `kwd` (KWD), `omr` (OMR), `jod` (JOD), `tnd` (TND) |

## `Money` {#money}

`Money` armazena seu montante `BigDecimal` e sua `Currency` de forma privada e
preserva o invariante `money.amount().scale() == money.currency().minor_units()`
em todo construtor e operação. Usar `BigDecimal` em vez de `Decimal` de largura
fixa de 64 bits evita overflow silencioso em grandes livros-razão ou produtos
intermediários de alta precisão.

### Construtores e acessores {#constructors-and-accessors}

| Método | Assinatura | Comportamento |
| --- | --- | --- |
| `Money.from_amount` | `fn from_amount(amount: BigDecimal, currency: Currency) -> Result<Money, MoneyError>` | Encapsula um `BigDecimal` existente. Rejeita qualquer divergência de escala com `MoneyError.ScaleMismatch { expected, actual }`. |
| `Money.from_minor_units` | `fn from_minor_units(units: BigInt, currency: Currency) -> Result<Money, MoneyError>` | Constrói um montante exato a partir de uma contagem inteira com sinal de subunidades. Rejeita escalas fora do intervalo `0..=1024` de `BigDecimal` via `MoneyError.Underlying`. |
| `Money.zero` | `fn zero(currency: Currency) -> Result<Money, MoneyError>` | Constrói um montante zero na escala `currency.minor_units()`. |
| `amount` | `fn amount(&self) -> &BigDecimal` | Toma emprestado o montante `BigDecimal` subjacente exato. |
| `currency` | `fn currency(&self) -> &Currency` | Toma emprestado o descritor `Currency` anexado. |

### Predicados, operações de sinal e renderização {#predicates-sign-operations-and-rendering}

Estas operações nunca falham e preservam a moeda e a escala:

| Método | Assinatura | Descrição |
| --- | --- | --- |
| `is_zero` | `fn is_zero(&self) -> Bool` | `true` sse o montante é igual a zero. |
| `is_negative` | `fn is_negative(&self) -> Bool` | `true` sse o montante é estritamente menor que zero. |
| `is_positive` | `fn is_positive(&self) -> Bool` | `true` sse o montante é estritamente maior que zero. |
| `abs` | `fn abs(&self) -> Money` | Retorna a magnitude não negativa na mesma moeda. |
| `neg` | `fn neg(&self) -> Money` | Retorna o montante negado na mesma moeda. |
| `to_text` | `fn to_text(&self) -> Text` | Formata como `"<amount> <ISO_CODE>"` (por exemplo, `"12.34 USD"`, `"100 JPY"`, `"1.235 BHD"`, `"-0.50 EUR"`), mantendo zeros fracionários finais. |

### Aritmética e divisão justa {#arithmetic-and-fair-splitting}

| Método | Assinatura | Comportamento |
| --- | --- | --- |
| `add` | `fn add(&self, other: &Money) -> Result<Money, MoneyError>` | Soma exata `self + other`. Falha com `CurrencyMismatch` ou `ScaleMismatch` se as moedas não concordarem. |
| `sub` | `fn sub(&self, other: &Money) -> Result<Money, MoneyError>` | Diferença exata `self - other`. Mesmo contrato de concordância de moeda que `add`. |
| `mul_scalar` | `fn mul_scalar(&self, factor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | Multiplica por um escalar `BigDecimal` adimensional e arredonda de volta para `currency.minor_units()` usando `mode`. |
| `div_scalar` | `fn div_scalar(&self, divisor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | Divide por um escalar `BigDecimal` adimensional, arredondando para `currency.minor_units()`. Divisor zero produz `MoneyError.DivByZero`. |
| `split` | `fn split(&self, n: Int) -> Result<List<Money>, MoneyError>` | Particiona em `n` parcelas cuja soma exata é igual a `self`. `n` não positivo produz `MoneyError.InvalidSplit`. |

### Comparações {#comparisons}

Todas as operações de comparação validam a concordância de moeda e retornam
`Result` para que comparações entre moedas nunca sejam ordenadas silenciosamente:

| Método | Assinatura | Descrição |
| --- | --- | --- |
| `compare` | `fn compare(&self, other: &Money) -> Result<Ordering, MoneyError>` | Comparação de três vias (`Less`, `Equal`, `Greater`) dentro de uma única moeda. |
| `eq` | `fn eq(&self, other: &Money) -> Result<Bool, MoneyError>` | Verificação de igualdade (`compare(other)? is Equal`). |
| `lt` | `fn lt(&self, other: &Money) -> Result<Bool, MoneyError>` | Estritamente menor que. |
| `gt` | `fn gt(&self, other: &Money) -> Result<Bool, MoneyError>` | Estritamente maior que. |
| `le` | `fn le(&self, other: &Money) -> Result<Bool, MoneyError>` | Menor ou igual a. |
| `ge` | `fn ge(&self, other: &Money) -> Result<Bool, MoneyError>` | Maior ou igual a. |

## Divisão justa de resto {#fair-remainder-splitting}

`split(n)` converte o montante em sua contagem inteira com sinal de subunidades
$M$, calcula o quociente $q = M / n$ e o resto $r = M \bmod n$ via divisão
truncada e distribui as $|r|$ subunidades restantes uma por parcela entre os
primeiros $|r|$ elementos:

- Para montantes positivos, as primeiras $r$ parcelas recebem $q + 1$ subunidades
  e as restantes $n - r$ parcelas recebem $q$.
- Para montantes negativos, as primeiras $|r|$ parcelas recebem $q - 1$
  subunidades (uma unidade mais distante de zero) e as restantes $n - |r|$
  parcelas recebem $q$.

A soma das parcelas retornadas é sempre identicamente igual ao valor `Money`
original, sem desvio de arredondamento.

## Taxonomia de erros {#error-taxonomy}

`MoneyError` implementa `Display`, `Debug`, `PartialEq` e `Eq`:

| Variante | Campos públicos | Quando é retornada |
| --- | --- | --- |
| `CurrencyMismatch` | `left: Text`, `right: Text` | `add`, `sub` ou qualquer comparação recebe operandos com códigos de moeda ISO diferentes. |
| `ScaleMismatch` | `expected: Int`, `actual: Int` | `from_amount` recebe um `BigDecimal` cuja escala difere de `currency.minor_units()`, ou dois operandos compartilham um código ISO mas carregam `minor_units` personalizados distintos. |
| `DivByZero` | *(nenhum)* | `div_scalar` recebe um `divisor` zero. |
| `InvalidSplit` | `reason: Text` | `split(n)` recebe `n <= 0`. |
| `Underlying` | `source: BigDecimalError` | Uma operação subjacente em `BigDecimal` falha (como `BigDecimalError.ScaleOutOfRange` para uma moeda personalizada fora de `0..=1024`). |

:::note{title="Igualdade em MoneyError.Underlying"}
Embora `BigDecimalError` implemente `PartialEq` e `Eq`, a implementação de `PartialEq` de `MoneyError` atualmente compara quaisquer duas variantes `MoneyError.Underlying` como iguais sem inspecionar sua carga `source` encapsulada. Faça correspondência direta em `MoneyError.Underlying { source }` (e compare os valores `source` com `==`) quando precisar distinguir causas de `BigDecimalError`.
:::

## Segurança, precisão e semântica de memória {#safety-precision-and-memory-semantics}

- **Precisão ilimitada:** `Money` armazena um `BigDecimal` apoiado por `BigInt`
  em vez de um inteiro de largura fixa de 64 bits. Grandes somas de tesouraria
  e produtos escalares de alta precisão nunca dão a volta silenciosamente nem
  perdem dígitos significativos. Ao transferir valores pequenos para aritmética
  de largura fixa em caminho quente, inspecione `money.amount().try_to_decimal()`.
- **Invariante de escala:** Todo construtor e operação de `Money` garante
  `money.amount().scale() == money.currency().minor_units()`. Tanto `mul_scalar`
  quanto `div_scalar` exigem um `RoundingMode` explícito (`HalfEven`, `HalfUp`,
  `HalfDown` ou `Truncate`) para que a política de arredondamento esteja sempre
  visível no ponto de chamada.
- **Inspeção sem cópia:** `amount()`, `currency()` e `Currency.code()` retornam
  empréstimos verificados pelo CBGR (`&BigDecimal`, `&Currency`, `&Text`) sem
  clonar os buffers subjacentes. Clonar uma `Currency` apenas incrementa a
  contagem de referências de seu código `Text`.

### Conversão explícita de moeda e tratamento de erros {#explicit-currency-conversion-and-error-handling}

Como `add`, `sub` e as comparações recusam moedas incompatíveis, a conversão
entre moedas é realizada explicitamente com uma taxa de câmbio fornecida pelo
chamador:

```verum
mount core.money.{Currency, Money, MoneyError, eur, usd};
mount core.text.numeric.{BigDecimal, BigInt, RoundingMode, parse_bigdecimal};

fn convert_currency(
    source: &Money,
    fx_rate: &BigDecimal,
    target: Currency,
    mode: RoundingMode,
) -> Result<Money, MoneyError> {
    let raw = match source.amount().mul(fx_rate) {
        Result.Ok(v) => v,
        Result.Err(e) => return Result.Err(MoneyError.Underlying { source: e }),
    };
    let one = BigDecimal.one();
    let rounded = match raw.div(&one, target.minor_units(), mode) {
        Result.Ok(v) => v,
        Result.Err(e) => return Result.Err(MoneyError.Underlying { source: e }),
    };
    Money.from_amount(rounded, target)
}

fn reject_mixed_currencies() {
    let a = Money.from_minor_units(BigInt.from_int(500), usd()).unwrap();
    let b = Money.from_minor_units(BigInt.from_int(500), eur()).unwrap();
    assert(a.add(&b) is Result.Err(MoneyError.CurrencyMismatch { left: _, right: _ }));

    let rate = parse_bigdecimal(&"0.92").unwrap();
    let converted = convert_currency(&a, &rate, eur(), RoundingMode.HalfEven).unwrap();
    assert_eq(converted.to_text(), "4.60 EUR");
}
```

## Armadilhas e limitações atuais {#pitfalls-and-current-limitations}

:::warning{title="Verificações entre moedas e escalas personalizadas"}
`Currency.eq` (e `==`) compara apenas códigos ISO, enquanto as operações de
`Money` verificam **ambos** o código ISO e `minor_units()`. Dois descritores
personalizados como `Currency.new("USD", 2)` e `Currency.new("USD", 4)`
comparam iguais como valores `Currency`, mas somar valores `Money` construídos a
partir deles retorna `MoneyError.ScaleMismatch { expected: 2, actual: 4 }`.
:::

- **Implementações de protocolos em `Money`:** `Money` atualmente não implementa
  `Clone`, `PartialEq`, `Eq`, `Ord`, `Display` nem `Debug`. Use `a.eq(&b)?`,
  `a.compare(&b)?` e `a.to_text()` em vez de `==`, `<` ou interpolação direta de
  formato.
- **Sem conversão cambial integrada:** Aritmética entre moedas é sempre
  rejeitada. Para converter moedas, multiplique por uma taxa de câmbio
  `BigDecimal` explícita e construa um novo valor `Money` na moeda de destino
  em sua escala de subunidade.
- **Sem consulta ISO 4217 em tempo de execução nem formatação por localidade:**
  Existem apenas os 25 construtores predefinidos e `Currency.new`; `to_text()`
  sempre emite `"<amount> <ISO_CODE>"` sem símbolos monetários nem agrupamento
  regional.

## Status {#status}

| Arquivo | Status | Notas |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Apenas reexportações na raiz. |
| `currency.vr` | **partial** | [core-tests/money/currency](https://github.com/verum-lang/verum/tree/main/core-tests/money/currency) — fábricas ISO 4217 predefinidas, `Currency.new`, `Currency.eq` e leis de propriedade passam sob o interpretador. |
| `money.vr` | **partial** | [core-tests/money/money](https://github.com/verum-lang/verum/tree/main/core-tests/money/money) — cobre o ADT `MoneyError`; a cobertura da aritmética de `Money` depende da estabilização de `BigDecimal`. |

## Veja também {#see-also}

- [Aritmética decimal e conversões exatas](/pt-br/docs/stdlib/decimal) — `Decimal`, `BigInt`, `BigDecimal`, `Rational` e `RoundingMode`.
- [Processamento de texto](/pt-br/docs/stdlib/text) — primitivas de formatação e análise de `Text`.
