---
sidebar_position: 17
title: "core.text.numeric.decimal — arithmétique décimale à précision fixe"
description: "Type fondamental Decimal à précision fixe pour les traitements monétaires, financiers et numériques sans perte. Analyse, rendu, addition, soustraction, multiplication, division et comparaison avec sémantique d'arrondi bancaire."
status: undocumented
slug: "/fr/docs/stdlib/decimal"
locale: "fr"
canonicalId: "stdlib/decimal"
canonicalSha256: "ee5e03876dc8249d"
---

# `core.text.numeric.decimal` {#core-text-numeric-decimal}

`Decimal` est un type fondamental de la bibliothèque standard destiné aux cas d'usage où le flottant binaire (`Float = f64`) est inadapté : montants monétaires, calculs financiers, relevés d'instruments scientifiques et liaison de paramètres `NUMERIC` pour PostgreSQL. Les valeurs sont représentées exactement par :

```text
value = coefficient × 10^(-scale)
```

L'implémentation relève **purement de la bibliothèque standard** — aucun nouveau nœud d'AST, aucune nouvelle intrinsèque du compilateur. Chaque opération est vérifiée contre le dépassement de capacité et remonte une variante précise de `DecimalError` lorsque la représentation ne peut pas contenir le résultat.

## Quand utiliser Decimal {#when-to-use-decimal}

| Charge de travail                              | Utiliser       | Raison |
|------------------------------------------------|----------------|--------|
| Monnaie (USD, EUR, JPY, …)                     | `Decimal`      | L'arrondi en virgule flottante engendre des pertes financières réelles à grande échelle. |
| Liaison de paramètres PG `NUMERIC`             | `Decimal`      | L'encodage binaire passe désormais par `encode_numeric_from_decimal`. |
| Relevés scientifiques à échelle connue         | `Decimal`      | Préservation exacte de la résolution de l'instrument. |
| Statistiques, boucles rapides, apprentissage automatique | `Float` | `Decimal` est plus lent par opération ; n'y recourez que lorsque l'exactitude l'exige. |
| Horodatages inférieurs à la nanoseconde        | `Int` ns       | Le temps ne doit pas être arrondi. |

## Surface des types {#type-surface}

```verum
public type Decimal is {
    coefficient: Int,    // i64 signé ; le signe de la valeur suit celui du coefficient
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
      HalfEven    // arrondi bancaire (par défaut IEEE 754 ; élimine le biais +0,5)
    | HalfUp      // moitiés arrondies à l'opposé de zéro
    | HalfDown    // moitiés arrondies vers zéro
    | Truncate;   // troncature inconditionnelle vers zéro
```

`MAX_SCALE = 18` — la plus grande échelle pouvant tenir dans un coefficient `i64` avec au moins un chiffre significatif. Toute construction au-delà de cette limite lève `ScaleOutOfRange { scale }`.

## Constructeurs {#constructors}

```verum
implement Decimal {
    public fn zero()                             -> Decimal;
    public fn one()                              -> Decimal;
    public fn from_int(n: Int)                   -> Decimal;
    public fn from_parts(c: Int, s: Int)         -> Result<Decimal, DecimalError>;
}
```

`zero` et `one` sont canoniques : `(coefficient: 0, scale: 0)` et `(coefficient: 1, scale: 0)`. `from_int` est infaillible. `from_parts` rejette `scale ∉ [0, 18]`.

## Composantes exactes et conversions {#exact-components-and-conversions}

`coefficient()` renvoie l'entier signé et `scale()` renvoie le nombre de décimales, zéros finaux inclus. Par exemple, les composantes de `-12.340` sont `-12340` et `3`. Les deux méthodes empruntent le décimal. Un `Decimal` fixe renvoie un coefficient `Int`, et un `BigDecimal` renvoie une référence partagée `&BigInt`.

`BigDecimal.from_decimal(&value)` préserve les deux composantes. Dans l'autre sens, `try_to_decimal()` renvoie `Maybe.Some` lorsque le coefficient tient dans `Int` et que l'échelle est comprise dans `0..=18`. Elle renvoie `Maybe.None` pour un coefficient ou une échelle plus grands, y compris zéro à l'échelle 19. `Rational.from_decimal` et `Rational.from_bigdecimal` construisent exactement la fraction réduite. Par exemple, `-12.340` donne `-617/50`.

## Prédicats {#predicates}

```verum
public fn is_zero(&self)     -> Bool;
public fn is_negative(&self) -> Bool;
public fn is_positive(&self) -> Bool;
public fn abs(&self)         -> Decimal;
public fn neg(&self)         -> Decimal;
```

## Arithmétique {#arithmetic}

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

`add` / `sub` alignent les échelles via la table `POW10` à 19 entrées, puis additionnent ou soustraient les coefficients avec `checked_add` / `checked_sub`. `mul` utilise un intermédiaire `i128` pour le produit des coefficients avant de le rétrécir.

`div` exécute une division euclidienne classique sur les coefficients `i64` en itérant sur `precision + 1` étapes (le +1 correspond au chiffre d'arrondi), suit un bit persistant (sticky bit) à travers le reste après la boucle, et applique la politique d'arrondi sur le couple `(round_digit, sticky)`. La division **tient compte du signe** : `(-7) / 2` en mode `HalfEven` donne `-3.5`.

```verum
let a = Decimal.from_parts(50, 1)?;   // 5.0
let b = Decimal.from_parts(20, 1)?;   // 2.0
let q = a.div(&b, 2, RoundingMode.HalfEven)?;
// q = Decimal { coefficient: 250, scale: 2 }   →  "2.50"
```

### Sémantique des modes d'arrondi {#rounding-mode-semantics}

Pour le cas canonique d'égalité à mi-chemin `5/2 = 2.5` :

| Mode        | Résultat | Remarques |
|-------------|----------|-----------|
| `HalfEven`  | `2`      | dernier chiffre représentable pair (2 pair, 3 impair → 2) |
| `HalfUp`    | `3`      | arrondit les moitiés à l'opposé de zéro |
| `HalfDown`  | `2`      | arrondit les moitiés vers zéro |
| `Truncate`  | `2`      | ignore le chiffre d'arrondi |

`HalfEven` est le mode par défaut de `div_round`, car il élimine le biais systématique de `+0,5` que `HalfUp` introduit sur un grand nombre d'opérations.

## Comparaison {#comparison}

```verum
public fn compare(&self, other: &Decimal) -> Ordering;
public fn eq(&self, other: &Decimal) -> Bool;
public fn lt(&self, other: &Decimal) -> Bool;
public fn gt(&self, other: &Decimal) -> Bool;
public fn le(&self, other: &Decimal) -> Bool;
public fn ge(&self, other: &Decimal) -> Bool;
```

`compare` dispose d'un chemin rapide sur le signe : des signes différents décident de l'ordre sans toucher aux coefficients. Les valeurs de même signe alignent leurs échelles et comparent directement leurs coefficients. Dans le cas dégénéré où l'alignement d'échelle lui-même provoquerait un dépassement, `compare` se rabat sur la comparaison du texte rendu — plus lent, mais toujours exact.

## Analyse et rendu {#parse-and-render}

```verum
public fn parse_decimal(text: &Text) -> Result<Decimal, DecimalError>;
public fn to_text(&self)             -> Text;
```

`parse_decimal` accepte la grammaire décimale canonique :

```ebnf
decimal     = [sign] digit+ ['.' digit+]
sign        = '+' | '-'
```

Pas de notation scientifique en V0 — l'analyse exponentielle est prévue pour la V1. Les zéros finaux dans la partie fractionnaire sont **préservés** : `parse_decimal("1.50")` produit `(coefficient: 150, scale: 2)`, et `to_text` émet `"1.50"`.

`to_text` est exact au niveau des octets par rapport au format textuel canonique. Propriété d'aller-retour : `parse_decimal(d.to_text()) = Ok(d)` pour tout `Decimal d` bien formé.

## Intégration avec `NUMERIC` de PostgreSQL {#integration-with-postgresql-numeric}

Le codec réseau PG dans `core.db.postgres.codec` expose deux encodeurs qui passent tous deux par `Decimal` :

```verum
// Chemin rapide entier (aucune allocation Decimal, V0).
public fn encode_numeric_from_int(
    buf:   &mut WireBuf,
    arena: &Arena,
    n:     Int,
) -> Bool;

// Encodeur adossé à Decimal (V1 ; valeurs non entières).
public fn encode_numeric_from_decimal(
    buf:   &mut WireBuf,
    arena: &Arena,
    d:     &Decimal,
) -> Bool;

// Enveloppe pratique : Text → Decimal → encodage.
public fn encode_numeric_from_text(
    buf:   &mut WireBuf,
    arena: &Arena,
    s:     &Text,
) -> Bool;
```

Avant la V1, la liaison de paramètres `NUMERIC` non entiers se rabattait sur le mode `FmtText`. Depuis la V1, toute liaison `NUMERIC` emprunte le chemin binaire avec une fidélité complète côté PG.

## Limites de la V0 et suites V1 {#v0-boundaries-and-v1-follow-ups}

| Surface                      | V0                                      | Plan V1 |
|------------------------------|-----------------------------------------|---------|
| Précision du coefficient     | `Int` (i64, ~18 chiffres significatifs) | Coefficient `BigInt` |
| Plage d'échelle              | `[0, 18]`                               | Suivi conjointement avec `BigInt` |
| Analyse en notation scientifique | **hors périmètre**                  | `1.5e3` → `Decimal` |
| Racine carrée, transcendantales | **hors périmètre**                   | Nécessite un intermédiaire à précision étendue |
| Division                     | **livrée** (`HalfEven` par défaut)      | — |
| Arrondi bancaire             | **livré** (`RoundingMode.HalfEven`)     | — |

## Tests {#testing}

La suite de tests fonctionnels exhaustive se trouve dans `vcs/specs/L2-standard/text/numeric_decimal.vr`. Elle vérifie :

- Chaque constructeur et chaque chemin d'erreur.
- L'alignement d'échelle de l'addition, la soustraction et la multiplication ainsi que la détection de dépassement.
- Les quatre modes d'arrondi sur le cas canonique d'égalité à mi-chemin `5/2`.
- La propagation du signe, y compris la saturation de `i64::MIN`.
- La fidélité d'aller-retour analyse / rendu, y compris la préservation des zéros finaux.

## Références croisées {#cross-references}

- [Codec réseau PostgreSQL](./database-postgres.md) — le principal consommateur V1.
- [`stdlib/text`](./text.md) — utilitaires d'analyse de texte.
- [`stdlib/math`](./math.md) — pour les équivalents en virgule flottante.
