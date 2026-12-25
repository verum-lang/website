---
sidebar_position: 18
title: "Money — wartości pieniężne świadome waluty"
description: "Typ Currency z jednostkami zdawkowymi ISO 4217, typ Money z arytmetyką poprawną walutowo, sprawiedliwym podziałem oraz jawnymi błędami dla niezgodnych walut."
status: regression-only
slug: "/pl/docs/stdlib/money"
locale: "pl"
canonicalId: "stdlib/money"
canonicalSha256: "e475893ef2a9ae7b"
---

# `core.money` {#core-money}

`Money` łączy kwotę typu `BigDecimal` z walutą. Każda kwota ma skalę odpowiadającą najmniejszej jednostce swojej waluty.

## Waluta {#currency}

`Currency.code()` pożycza kod waluty jako `&Text`. `Currency.minor_units()` zwraca jej precyzję dziesiętną jako `Int`. `Currency.eq(&other)` (oraz `==`) porównuje wyłącznie kody ISO. Użyj predefiniowanych fabryk poniżej albo wywołaj `Currency.new(code, minor_units)` dla własnego deskryptora. `core.money` reeksportuje `Currency`, wszystkie 25 predefiniowanych fabryk, `Money` oraz `MoneyError` w katalogu głównym modułu.

### Predefiniowane waluty {#predefined-currencies}

| Grupa | Konstruktory | Jednostki zdawkowe |
|---|---|---|
| Bez miejsc dziesiętnych | `jpy`, `krw`, `vnd`, `clp`, `isk` | 0 |
| Dwa miejsca dziesiętne | `usd`, `eur`, `gbp`, `cad`, `aud`, `nzd`, `chf`, `cny`, `inr`, `brl`, `mxn`, `zar`, `sek`, `nok`, `dkk` | 2 |
| Trzy miejsca dziesiętne | `bhd`, `kwd`, `omr`, `jod`, `tnd` | 3 |

## Konstruowanie wartości pieniężnych {#constructing-money}

`Money.from_minor_units(units, currency)` przyjmuje liczbę jednostek zdawkowych ze znakiem typu `BigInt`. `Money.zero(currency)` konstruuje zero o tej samej skali. Obie funkcje zwracają `Result<Money, MoneyError>`. Jeśli własna waluta żąda skali spoza zakresu `0..=1024`, zwracanym błędem jest `MoneyError.Underlying` niosący `BigDecimalError.ScaleOutOfRange` oraz żądaną skalę.

`Money.from_amount(amount, currency)` przyjmuje istniejącą wartość `BigDecimal` i sprawdza, czy jej skala odpowiada `currency.minor_units()`. Niezgodność zwraca `MoneyError.ScaleMismatch` z oczekiwaną oraz rzeczywistą skalą. `money.amount()` pożycza dokładną kwotę do wglądu. `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()` oraz `to_text()` (formatujące `"<kwota> <KOD>"`) działają na dowolnej wartości `Money` bez możliwości błędu.

## Arytmetyka i podział {#arithmetic-and-splitting}

`add`, `sub`, `compare` oraz funkcje pomocnicze porównania `eq`, `lt`, `gt`, `le` i `ge` wymagają zgodnych kodów walut i tej samej precyzji jednostek zdawkowych. Różne kody skutkują `MoneyError.CurrencyMismatch`. Deskryptory o tym samym kodzie i różnych precyzjach zwracają `MoneyError.ScaleMismatch`. Do przewalutowania wywołujący dostarcza kurs wymiany.

`mul_scalar` oraz `div_scalar` przyjmują `BigDecimal` i `RoundingMode`. Zaokrąglają wynik do precyzji waluty. Dzielenie przez zero zwraca `MoneyError.DivByZero`.

`split(n)` dzieli kwotę ze znakiem na `n` udziałów. Każdy z pierwszych udziałów otrzymuje po jednej dodatkowej jednostce zdawkowej co do wartości bezwzględnej aż do wyczerpania reszty. Zachowuje to dokładną sumę zarówno dla kwot dodatnich, jak i ujemnych. Niedodatnia liczba udziałów skutkuje błędem `MoneyError.InvalidSplit`.

```verum
mount core.money.currency.usd;
mount core.money.money.Money;
mount core.text.numeric.bigint.BigInt;

fn main() {
    let bill = Money.from_minor_units(BigInt.from_int(10000), usd()).unwrap();
    let thirds = bill.split(3).unwrap();
    assert_eq(thirds[0].to_text(), "33.34 USD");
    assert_eq(thirds[2].to_text(), "33.33 USD");
}
```

## Odsyłacze {#cross-references}

- [Arytmetyka dziesiętna i konwersje dokładne](./decimal.md)
