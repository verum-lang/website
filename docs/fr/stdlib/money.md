---
sidebar_position: 18
title: "Money — valeur monétaire sensible à la devise"
description: "Descripteurs de devises ISO 4217 Currency et valeurs Money adossées à BigDecimal avec arithmétique contrôlée par devise, arrondi explicite et partage équitable préservant les restes."
status: partial
status_detail: "core-tests/money/currency et core-tests/money/money assurent une couverture dans l'interpréteur pour les descripteurs Currency ISO 4217, l'ADT MoneyError, ainsi que les constructeurs Money adossés à BigDecimal, l'arithmétique contrôlée par devise, l'arrondi explicite, le partage préservant le reste, les comparaisons et le formatage ISO ; la parité AOT native nécessite une validation distincte."
slug: "/fr/docs/stdlib/money"
locale: "fr"
canonicalId: "stdlib/money"
canonicalSha256: "82579d831bc0e8bd"
---

# `core.money` — Valeurs monétaires sensibles à la devise {#core-money-currency-aware-monetary-values}

`core.money` fournit une arithmétique financière exacte et étiquetée par devise à
l’**Anneau 5 (domaine)**. Chaque valeur `Money` associe un montant `BigDecimal`
à précision arbitraire à un descripteur `Currency` ISO 4217, en garantissant que
l’échelle décimale est toujours égale à la précision en unités divisionnaires de
la devise (par exemple, `2` décimales pour `USD`, `0` pour `JPY` et `3` pour
`BHD`).

Importez les types et constructeurs de devises prédéfinis directement depuis la
racine du module (`mount core.money.{Money, MoneyError, Currency, usd, eur};`)
ou depuis les sous-modules de définition `core.money.currency` et
`core.money.money`.

## Choisir une API monétaire ou numérique {#choosing-a-monetary-or-numeric-api}

| Besoin | Utiliser | Module |
| --- | --- | --- |
| Montants comptables exacts, prix, factures et soldes avec devise et échelle d’unités divisionnaires imposées | `Money` (`from_minor_units`, `from_amount`, `add`, `sub`) | `core.money.money` (réexporté depuis `core.money`) |
| Métadonnées de devises ISO 4217 et 25 fabriques prédéfinies à zéro, deux ou trois décimales | `Currency`, `usd()`, `eur()`, `jpy()`, `bhd()`, etc. | `core.money.currency` (réexporté depuis `core.money`) |
| Application de taxes/taux avec arrondi explicite et partage de montants préservant le reste | `mul_scalar`, `div_scalar`, `split`, `RoundingMode` | `core.money` + `core.text.numeric` |
| Taux sans dimension, pourcentages, points de base et formules intermédiaires à précision arbitraire | `Decimal`, `BigDecimal`, `Rational` ([`core.text`](./text)) | `core.text.numeric` |
| Calculs scientifiques ou géométriques en virgule flottante non financiers | `Float` / `Float32` | `core.base` / `core.math` |

## Démarrage rapide {#quick-start}

Cet exemple calcule le sous-total d’une facture, applique une taxe de vente de
8,25 % avec arrondi bancaire (`RoundingMode.HalfEven`) et partage le total final
entre trois payeurs sans perdre ni fabriquer un centime :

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

    // 108.25 USD = 10825 cents = 3 * 3608 + 1 cent de reste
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

## Organisation du module {#module-layout}

| Module | Exportations |
| --- | --- |
| `core.money` | Réexportations racine de `Currency`, des 25 fabriques de devises ISO 4217 prédéfinies, de `Money` et de `MoneyError`. |
| `core.money.currency` | Type descripteur `Currency`, méthodes inhérentes, implémentations de protocoles et les 25 fabriques de devises prédéfinies. |
| `core.money.money` | Type valeur `Money`, constructeurs, prédicats, arithmétique, partage équitable, comparaisons, rendu et `MoneyError`. |

## `Currency` {#currency}

`Currency` stocke un code de devise et sa précision décimale en unités
divisionnaires dans des champs privés. Le clonage est peu coûteux car `Text`
est compté par références. `Currency` implémente `Clone`, `Display` (affichant
uniquement le code ISO tel que `"USD"`), `Debug`, `PartialEq` et `Eq`.

| Méthode | Signature | Description |
| --- | --- | --- |
| `Currency.new` | `fn new(code: Text, minor_units: Int) -> Currency` | Construit un descripteur de devise personnalisé. L’appelant est responsable de la validité du code ISO et de la précision des unités divisionnaires. |
| `code` | `fn code(&self) -> &Text` | Emprunte le code de devise ISO 4217. |
| `minor_units` | `fn minor_units(&self) -> Int` | Retourne la précision décimale (nombre de chiffres fractionnaires dans une unité divisionnaire). |
| `eq` | `fn eq(&self, other: &Currency) -> Bool` | Compare deux devises uniquement selon le code ISO (correspond à `PartialEq` / `==`). |

### Fabriques ISO 4217 prédéfinies {#predefined-iso-4217-factories}

Les 25 fonctions fabriques sans argument retournent une valeur `Currency` et
sont réexportées dans `core.money` :

| Unités divisionnaires | Constructeurs |
| --- | --- |
| `0` (aucune sous-unité fractionnaire) | `jpy` (JPY), `krw` (KRW), `vnd` (VND), `clp` (CLP), `isk` (ISK) |
| `2` (centimes / standard) | `usd` (USD), `eur` (EUR), `gbp` (GBP), `cad` (CAD), `aud` (AUD), `nzd` (NZD), `chf` (CHF), `cny` (CNY), `inr` (INR), `brl` (BRL), `mxn` (MXN), `zar` (ZAR), `sek` (SEK), `nok` (NOK), `dkk` (DKK) |
| `3` (fils / millimes) | `bhd` (BHD), `kwd` (KWD), `omr` (OMR), `jod` (JOD), `tnd` (TND) |

## `Money` {#money}

`Money` stocke son montant `BigDecimal` et sa `Currency` de manière privée et
préserve l’invariant `money.amount().scale() == money.currency().minor_units()`
à travers chaque constructeur et chaque opération. Utiliser `BigDecimal` plutôt
que `Decimal` de largeur fixe 64 bits évite les dépassements silencieux sur les
grands livres comptables ou les produits intermédiaires haute précision.

### Constructeurs et accesseurs {#constructors-and-accessors}

| Méthode | Signature | Comportement |
| --- | --- | --- |
| `Money.from_amount` | `fn from_amount(amount: BigDecimal, currency: Currency) -> Result<Money, MoneyError>` | Encapsule un `BigDecimal` existant. Rejette toute divergence d’échelle avec `MoneyError.ScaleMismatch { expected, actual }`. |
| `Money.from_minor_units` | `fn from_minor_units(units: BigInt, currency: Currency) -> Result<Money, MoneyError>` | Construit un montant exact à partir d’un nombre entier signé d’unités divisionnaires. Rejette les échelles hors de la plage `0..=1024` de `BigDecimal` via `MoneyError.Underlying`. |
| `Money.zero` | `fn zero(currency: Currency) -> Result<Money, MoneyError>` | Construit un montant nul à l’échelle `currency.minor_units()`. |
| `amount` | `fn amount(&self) -> &BigDecimal` | Emprunte le montant exact sous-jacent `BigDecimal`. |
| `currency` | `fn currency(&self) -> &Currency` | Emprunte le descripteur `Currency` attaché. |

### Prédicats, opérations de signe et rendu {#predicates-sign-operations-and-rendering}

Ces opérations n’échouent jamais et préservent la devise ainsi que l’échelle :

| Méthode | Signature | Description |
| --- | --- | --- |
| `is_zero` | `fn is_zero(&self) -> Bool` | `true` ssi le montant vaut zéro. |
| `is_negative` | `fn is_negative(&self) -> Bool` | `true` ssi le montant est strictement inférieur à zéro. |
| `is_positive` | `fn is_positive(&self) -> Bool` | `true` ssi le montant est strictement supérieur à zéro. |
| `abs` | `fn abs(&self) -> Money` | Retourne la magnitude non négative dans la même devise. |
| `neg` | `fn neg(&self) -> Money` | Retourne le montant opposé dans la même devise. |
| `to_text` | `fn to_text(&self) -> Text` | Formate en `"<amount> <ISO_CODE>"` (par exemple `"12.34 USD"`, `"100 JPY"`, `"1.235 BHD"`, `"-0.50 EUR"`), en conservant les zéros fractionnaires finaux. |

### Arithmétique et partage équitable {#arithmetic-and-fair-splitting}

| Méthode | Signature | Comportement |
| --- | --- | --- |
| `add` | `fn add(&self, other: &Money) -> Result<Money, MoneyError>` | Somme exacte `self + other`. Échoue avec `CurrencyMismatch` ou `ScaleMismatch` si les devises ne concordent pas. |
| `sub` | `fn sub(&self, other: &Money) -> Result<Money, MoneyError>` | Différence exacte `self - other`. Même contrat de concordance des devises que `add`. |
| `mul_scalar` | `fn mul_scalar(&self, factor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | Multiplie par un scalaire `BigDecimal` sans dimension et arrondit vers `currency.minor_units()` selon `mode`. |
| `div_scalar` | `fn div_scalar(&self, divisor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | Divise par un scalaire `BigDecimal` sans dimension, en arrondissant à `currency.minor_units()`. Un diviseur nul produit `MoneyError.DivByZero`. |
| `split` | `fn split(&self, n: Int) -> Result<List<Money>, MoneyError>` | Partitionne en `n` parts dont la somme exacte égale `self`. Un `n` négatif ou nul produit `MoneyError.InvalidSplit`. |

### Comparaisons {#comparisons}

Toutes les opérations de comparaison valident la concordance des devises et
retournent `Result` afin que des comparaisons inter-devises ne soient jamais
ordonnées silencieusement :

| Méthode | Signature | Description |
| --- | --- | --- |
| `compare` | `fn compare(&self, other: &Money) -> Result<Ordering, MoneyError>` | Comparaison ternaire (`Less`, `Equal`, `Greater`) au sein d’une même devise. |
| `eq` | `fn eq(&self, other: &Money) -> Result<Bool, MoneyError>` | Test d’égalité (`compare(other)? is Equal`). |
| `lt` | `fn lt(&self, other: &Money) -> Result<Bool, MoneyError>` | Strictement inférieur à. |
| `gt` | `fn gt(&self, other: &Money) -> Result<Bool, MoneyError>` | Strictement supérieur à. |
| `le` | `fn le(&self, other: &Money) -> Result<Bool, MoneyError>` | Inférieur ou égal à. |
| `ge` | `fn ge(&self, other: &Money) -> Result<Bool, MoneyError>` | Supérieur ou égal à. |

## Partage équitable du reste {#fair-remainder-splitting}

`split(n)` convertit le montant en son nombre entier signé d’unités
divisionnaires $M$, calcule le quotient $q = M / n$ et le reste $r = M \bmod n$
par division tronquée, et distribue les $|r|$ unités divisionnaires restantes à
raison d’une par part sur les $|r|$ premiers éléments :

- Pour les montants positifs, les $r$ premières parts reçoivent $q + 1$ unités
  divisionnaires et les $n - r$ parts restantes reçoivent $q$.
- Pour les montants négatifs, les $|r|$ premières parts reçoivent $q - 1$ unités
  divisionnaires (une unité plus éloignée de zéro) et les $n - |r|$ parts
  restantes reçoivent $q$.

La somme des parts retournées est toujours identiquement égale à la valeur
`Money` d’origine, sans aucune dérive d’arrondi.

## Taxonomie des erreurs {#error-taxonomy}

`MoneyError` implémente `Display`, `Debug`, `PartialEq` et `Eq` :

| Variante | Champs publics | Quand elle est retournée |
| --- | --- | --- |
| `CurrencyMismatch` | `left: Text`, `right: Text` | `add`, `sub` ou toute comparaison reçoit des opérandes aux codes de devises ISO différents. |
| `ScaleMismatch` | `expected: Int`, `actual: Int` | `from_amount` reçoit un `BigDecimal` dont l’échelle diffère de `currency.minor_units()`, ou deux opérandes partagent un code ISO mais portent des `minor_units` personnalisés différents. |
| `DivByZero` | *(aucun)* | `div_scalar` reçoit un `divisor` nul. |
| `InvalidSplit` | `reason: Text` | `split(n)` reçoit `n <= 0`. |
| `Underlying` | `source: BigDecimalError` | Une opération `BigDecimal` sous-jacente échoue (par exemple `BigDecimalError.ScaleOutOfRange` pour une devise personnalisée hors de `0..=1024`). |

:::note{title="Égalité sur MoneyError.Underlying"}
Bien que `BigDecimalError` implémente `PartialEq` et `Eq`, l’implémentation de
`PartialEq` pour `MoneyError` compare actuellement deux variantes
`MoneyError.Underlying` quelconques comme égales sans inspecter leur charge
utile `source` encapsulée. Filtrez directement sur
`MoneyError.Underlying { source }` (et comparez les valeurs `source` avec
`==`) lorsque vous devez distinguer les causes de `BigDecimalError`.
:::

## Sûreté, précision et sémantique mémoire {#safety-precision-and-memory-semantics}

- **Précision non bornée :** `Money` stocke un `BigDecimal` adossé à `BigInt`
  plutôt qu’un entier à largeur fixe de 64 bits. Les grandes sommes de
  trésorerie et les produits scalaires haute précision ne bouclent jamais
  silencieusement et ne perdent jamais de chiffres significatifs. Lors du
  passage de petits montants vers une arithmétique à largeur fixe sur chemin
  critique, inspectez `money.amount().try_to_decimal()`.
- **Invariant d’échelle :** Chaque constructeur et opération de `Money` garantit
  `money.amount().scale() == money.currency().minor_units()`. `mul_scalar` comme
  `div_scalar` exigent un `RoundingMode` explicite (`HalfEven`, `HalfUp`,
  `HalfDown` ou `Truncate`) afin que la politique d’arrondi soit toujours
  visible au site d’appel.
- **Inspection sans copie :** `amount()`, `currency()` et `Currency.code()`
  retournent des emprunts vérifiés par CBGR (`&BigDecimal`, `&Currency`,
  `&Text`) sans cloner les tampons sous-jacents. Cloner une `Currency` ne fait
  qu’incrémenter le compteur de références de son code `Text`.

### Conversion explicite de devises et gestion d’erreurs {#explicit-currency-conversion-and-error-handling}

Parce que `add`, `sub` et les comparaisons refusent les devises discordantes,
la conversion entre devises s’effectue explicitement avec un taux de change
fourni par l’appelant :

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

## Pièges et limitations actuelles {#pitfalls-and-current-limitations}

:::warning{title="Contrôles inter-devises et d'échelles personnalisées"}
`Currency.eq` (et `==`) compare uniquement les codes ISO, tandis que les
opérations de `Money` vérifient **à la fois** le code ISO et `minor_units()`.
Deux descripteurs personnalisés tels que `Currency.new("USD", 2)` et
`Currency.new("USD", 4)` sont égaux en tant que valeurs `Currency`, mais
additionner des valeurs `Money` construites à partir d’eux retourne
`MoneyError.ScaleMismatch { expected: 2, actual: 4 }`.
:::

- **Implémentations de protocoles sur `Money` :** `Money` n’implémente pas
  actuellement `Clone`, `PartialEq`, `Eq`, `Ord`, `Display` ou `Debug`. Utilisez
  `a.eq(&b)?`, `a.compare(&b)?` et `a.to_text()` au lieu de `==`, `<` ou de
  l’interpolation de format directe.
- **Aucune conversion de change intégrée :** L’arithmétique inter-devises est
  toujours rejetée. Pour convertir des devises, multipliez par un taux de
  change `BigDecimal` explicite et construisez une nouvelle valeur `Money` dans
  la devise cible à son échelle d’unités divisionnaires.
- **Aucune table ISO 4217 à l’exécution ni formatage localisé :** Seuls les 25
  constructeurs prédéfinis et `Currency.new` existent ; `to_text()` émet
  toujours `"<amount> <ISO_CODE>"` sans symboles monétaires ni groupement local.

## Statut {#status}

| Fichier | Statut | Notes |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Réexportations racine uniquement. |
| `currency.vr` | **partial** | [core-tests/money/currency](https://github.com/verum-lang/verum/tree/main/core-tests/money/currency) — les fabriques ISO 4217 prédéfinies, `Currency.new`, `Currency.eq` et les lois de propriétés passent sous l’interpréteur. |
| `money.vr` | **partial** | [core-tests/money/money](https://github.com/verum-lang/verum/tree/main/core-tests/money/money) — couvre l’ADT `MoneyError` ; la couverture arithmétique de `Money` dépend de la stabilisation de `BigDecimal`. |

## Voir aussi {#see-also}

- [Arithmétique décimale et conversions exactes](./decimal.md) — `Decimal`, `BigInt`, `BigDecimal`, `Rational` et `RoundingMode`.
- [Traitement de texte](./text.md) — `Text`, formatage et primitives d’analyse.
