---
sidebar_position: 18
title: "Money — valeur monétaire sensible à la devise"
description: "Type Currency avec unités divisionnaires ISO 4217, type Money avec arithmétique respectueuse de la devise, partage équitable et erreurs explicites pour les devises incompatibles."
status: regression-only
slug: "/fr/docs/stdlib/money"
locale: "fr"
canonicalId: "stdlib/money"
canonicalSha256: "e475893ef2a9ae7b"
---

# `core.money` {#core-money}

`Money` associe un montant `BigDecimal` à une devise. Chaque montant possède
l’échelle de la plus petite unité de sa devise.

## Devise {#currency}

`Currency.code()` emprunte le code de la devise sous forme de `&Text`.
`Currency.minor_units()` renvoie sa précision décimale sous forme d’`Int`.
`Currency.eq(&other)` (et `==`) compare uniquement les codes ISO. Utilisez les
fabriques prédéfinies ci-dessous, ou appelez `Currency.new(code, minor_units)`
pour un descripteur personnalisé. `core.money` réexporte `Currency`, les 25
fabriques prédéfinies, `Money` et `MoneyError` à la racine du module.

### Devises prédéfinies {#predefined-currencies}

| Groupe | Constructeurs | Unités divisionnaires |
|---|---|---|
| Zéro décimale | `jpy`, `krw`, `vnd`, `clp`, `isk` | 0 |
| Deux décimales | `usd`, `eur`, `gbp`, `cad`, `aud`, `nzd`, `chf`, `cny`, `inr`, `brl`, `mxn`, `zar`, `sek`, `nok`, `dkk` | 2 |
| Trois décimales | `bhd`, `kwd`, `omr`, `jod`, `tnd` | 3 |

## Construire une valeur monétaire {#constructing-money}

`Money.from_minor_units(units, currency)` accepte un nombre signé `BigInt`
d’unités divisionnaires. `Money.zero(currency)` construit zéro à la même
échelle. Les deux renvoient `Result<Money, MoneyError>`. Si une devise
personnalisée demande une échelle en dehors de `0..=1024`, l’erreur est
`MoneyError.Underlying` portant `BigDecimalError.ScaleOutOfRange` et l’échelle
demandée.

`Money.from_amount(amount, currency)` accepte un `BigDecimal` existant et
vérifie que son échelle correspond à `currency.minor_units()`. Une
incompatibilité renvoie `MoneyError.ScaleMismatch` avec les échelles attendue
et réelle. `money.amount()` emprunte le montant exact pour inspection.
`is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()` et `to_text()`
(au format `"<amount> <CODE>"`) fonctionnent sans échec sur toute valeur
`Money`.

## Arithmétique et partage {#arithmetic-and-splitting}

`add`, `sub`, `compare` ainsi que les utilitaires de comparaison `eq`, `lt`,
`gt`, `le` et `ge` exigent des codes de devise et des précisions d’unités
divisionnaires identiques. Des codes différents produisent
`MoneyError.CurrencyMismatch`. Des descripteurs ayant le même code et des
précisions différentes produisent `MoneyError.ScaleMismatch`. Pour la conversion
de devise, l’appelant fournit un taux de change.

`mul_scalar` et `div_scalar` acceptent un `BigDecimal` et un `RoundingMode`.
Ils arrondissent le résultat à la précision de la devise. La division par zéro
produit `MoneyError.DivByZero`.

`split(n)` divise un montant signé en `n` parts. Chacune des premières parts
reçoit une unité divisionnaire supplémentaire en valeur absolue jusqu’à
épuisement du reste. Cela préserve le total exact pour les montants positifs
et négatifs. Un nombre de parts non positif produit `MoneyError.InvalidSplit`.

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

## Renvois {#cross-references}

- [Arithmétique décimale et conversions exactes](./decimal.md)
