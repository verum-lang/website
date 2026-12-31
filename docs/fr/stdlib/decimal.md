---
sidebar_position: 17
title: "core.text.numeric — Decimal, BigInt, BigDecimal, Rational et Modular"
description: "Arithmétique numérique exacte dans la bibliothèque standard : Decimal à précision fixe, BigInt et BigDecimal à précision arbitraire, fractions canoniques Rational et primitives d'arithmétique modulaire."
status: partial
status_detail: "La conformité sous l'interpréteur couvre les cinq sous-modules : bigint, rational et modular sont stables ; decimal et bigdecimal sont partiels (avec couverture de régression sous l'interpréteur et en natif pour bigdecimal)."
slug: "/fr/docs/stdlib/decimal"
locale: "fr"
canonicalId: "stdlib/decimal"
canonicalSha256: "add4bba3430df62d"
---

# `core.text.numeric` — Arithmétique numérique exacte {#core-text-numeric-exact-numeric-arithmetic}

`core.text.numeric` est la famille numérique exacte de l’Anneau 2 (`data` dans
`core/rings.toml`) de Verum pour les charges de travail où la virgule flottante
binaire IEEE 754 (`Float`) introduit une erreur de représentation. Les cinq
sous-modules sont implémentés en pur Verum sans intrinsèques du compilateur ni
extensions d’AST, et leurs éléments principaux sont réexportés depuis
`core.text.numeric` :

- **`Decimal`** (`core.text.numeric.decimal`) — décimal à précision fixe sur
  coefficient de 64 bits ($\text{coefficient} \times 10^{-\text{scale}}$,
  $0 \le \text{scale} \le 18$), sans aucune allocation sur le tas.
- **`BigInt`** (`core.text.numeric.bigint`) — entier signé à précision
  arbitraire en stockage petit-boutiste en base $10^9$ avec division par
  l’algorithme D de Knuth et sérialisation en octets non signés.
- **`BigDecimal`** (`core.text.numeric.bigdecimal`) — décimal à précision
  arbitraire adossé à un coefficient `BigInt` ($0 \le \text{scale} \le 1024$),
  utilisé pour PostgreSQL `NUMERIC`, MySQL `DECIMAL` et `core.money.Money`.
- **`Rational`** (`core.text.numeric.rational`) — fractions réduites exactes
  `numerator / denominator` sur `BigInt` où la division ne perd jamais de
  précision ($1/3 + 1/3 + 1/3 = 1$).
- **`modular`** (`core.text.numeric.modular`) — primitives de théorie des
  nombres sur `BigInt` : `gcd`, `lcm`, `ext_gcd`, `mod_pow`, `mod_inverse`,
  `mod_sqrt` (Tonelli-Shanks), `is_probable_prime` de Miller-Rabin et théorème
  des restes chinois (`crt`, `crt2`).

## Choisir le bon type numérique {#choosing-the-right-numeric-type}

| Charge de travail | Type recommandé | Raison |
|---|---|---|
| Décimaux exacts rapides jusqu’à ~18 chiffres significatifs | `core.text.numeric.Decimal` | Coefficient `Int` sur 64 bits sans allocation avec débordement vérifié et `RoundingMode` explicite |
| Entiers à précision arbitraire, grands compteurs, théorie des nombres | `core.text.numeric.BigInt` | Entier signé non borné par blocs en base $10^9$ avec `div_rem` et conversion en octets |
| Décimaux haute précision, multiplicateurs financiers chaînés, `NUMERIC` PostgreSQL | `core.text.numeric.BigDecimal` | Coefficient `BigInt` non borné avec échelle jusqu’à `1024` ; aucun dépassement intermédiaire de coefficient |
| Division sans perte, ratios exacts de rapprochement | `core.text.numeric.Rational` | Fraction `BigInt` canonique réduite ; reporte l’arrondi à l’affichage via `to_bigdecimal` |
| Montants monétaires sûrs vis-à-vis de la devise | [`core.money.Money`](./money.md) | Associe `BigDecimal` à une `Currency` ISO 4217, imposant l’échelle d’unité divisionnaire et rejetant les incompatibilités de devises |
| Arithmétique modulaire, primalité, CRT, racines carrées modulaires | `core.text.numeric.modular` | Implémentations pures `BigInt` de `gcd`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt`, `crt`, Miller-Rabin |
| Membres d’octets non signés multi-précision RSA / clé publique | `core.math.big_uint.BigUint` | Membres non signés en base $2^{32}$ optimisés pour les agencements d’octets RFC 8017 et l’exponentiation modulaire |
| Boucles scientifiques, tenseurs ML, statistiques | `Float` | Débit matériel IEEE 754 `f64` lorsque l’arrondi binaire est acceptable |
| Horodatages, décalages en octets, compteurs exacts | `Int` | Entier exact sur 64 bits sans arrondi ni allocation sur le tas |

## Démarrage rapide {#quick-start}

```verum
mount core.text.numeric.{
    Decimal, BigInt, BigDecimal, Rational, RoundingMode,
    parse_decimal, parse_bigdecimal, parse_rational,
    mod_pow, mod_inverse,
};

fn main() {
    // Decimal à précision fixe avec arrondi bancaire
    let price = parse_decimal(&"19.95").unwrap();
    let qty = Decimal.from_int(3);
    let total = price.mul(&qty).unwrap();
    assert_eq(total.to_text(), "59.85");

    let share = total.div_round(&Decimal.from_int(2), 2).unwrap();
    assert_eq(share.to_text(), "29.92"); // HalfEven : 29.925 -> 29.92

    // Arithmétique Rational sans perte
    let third = parse_rational(&"1/3").unwrap();
    let whole = third.add(&third).add(&third);
    assert_eq(whole.to_text(), "1");

    // BigDecimal à précision arbitraire -> Rational exact -> BigDecimal arrondi
    let big = parse_bigdecimal(&"-12.340").unwrap();
    let frac = Rational.from_bigdecimal(&big);
    assert_eq(frac.to_text(), "-617/50");
    let approx = third.to_bigdecimal(4, RoundingMode.HalfEven).unwrap();
    assert_eq(approx.to_text(), "0.3333");

    // Arithmétique modulaire sur BigInt
    let inv = mod_inverse(&BigInt.from_int(3), &BigInt.from_int(11)).unwrap();
    assert_eq(inv.to_text(), "4"); // 3 * 4 = 12 == 1 (mod 11)
    let pow = mod_pow(&BigInt.from_int(2), &BigInt.from_int(10), &BigInt.from_int(1000)).unwrap();
    assert_eq(pow.to_text(), "24");
    print(f"total={total.to_text()}, inv={inv.to_text()}, pow={pow.to_text()}\n");
}
```

---

## Décimal à précision fixe (`core.text.numeric.decimal`) {#fixed-precision-decimal-core-text-numeric-decimal}

`Decimal` stocke une valeur exacte en base 10 $\text{coefficient} \times 10^{-\text{scale}}$
dans deux entiers sur 64 bits. Chaque opération vérifie le dépassement de
capacité et les bornes d’échelle et retourne `Result<Decimal, DecimalError>`.

### Types et constantes {#types-and-constants}

```verum
public const MAX_SCALE: Int = 18;

public type Decimal is {
    coefficient: Int,    // entier signé sur 64 bits ; porte le signe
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
    | HalfEven    // arrondi bancaire (défaut IEEE 754 ; élimine le biais +0.5)
    | HalfUp      // moitiés éloignées de zéro
    | HalfDown    // moitiés vers zéro
    | Truncate;   // troncature inconditionnelle vers zéro
```

- `Decimal` implémente `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` et `Ord` (`Display` écrit `to_text()`, `Debug` écrit `Decimal(<value>)`, et l’égalité/l’ordre comparent numériquement via `compare`).
- `RoundingMode` implémente `Clone`, `Copy`, `Display`, `Debug`, `PartialEq` et `Eq`.
- `DecimalError` implémente `Clone`, `Display`, `Debug`, `PartialEq` et `Eq`.

### Constructeurs, composantes et prédicats {#constructors-components-and-predicates}

| Méthode | Signature | Notes |
|---|---|---|
| `Decimal.zero` / `Decimal.one` | `fn() -> Decimal` | Valeurs canoniques `(0, 0)` et `(1, 0)` |
| `Decimal.from_int` | `fn(n: Int) -> Decimal` | Infaillible `(n, 0)` |
| `Decimal.from_parts` | `fn(coefficient: Int, scale: Int) -> Result<Decimal, DecimalError>` | Rejette `scale < 0` ou `scale > 18` avec `ScaleOutOfRange` |
| `coefficient` / `scale` | `fn(&self) -> Int` | Coefficient signé exact et nombre de chiffres fractionnaires (y compris les zéros finaux conservés, par ex. `-12.340` → `-12340` et `3`) |
| `is_zero` / `is_negative` / `is_positive` | `fn(&self) -> Bool` | Classification de signe |
| `abs` / `neg` | `fn(&self) -> Decimal` | Magnitude et négation de signe (en préservant l’échelle) |

### Arithmétique et arrondi {#arithmetic-and-rounding}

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

- `add` et `sub` alignent l’opérande de plus petite échelle via une table de
  correspondance `10^k` à 19 entrées et effectuent une arithmétique 64 bits
  vérifiée, retournant `DecimalError.Overflow` si l’alignement ou l’addition
  dépasse la plage signée sur 64 bits.
- `mul` additionne les échelles (rejetant `scale > 18` avec `ScaleOutOfRange`)
  et vérifie le dépassement de multiplication signée sur 64 bits (rejetant
  `Int64.MIN * k` pour `k` hors de `{0, 1}`).
- `div` aligne les échelles des opérandes, extrait `precision + 1` chiffres de
  division longue avec un bit persistant pour tout reste résiduel, et arrondit
  selon `mode`. La division tient compte du signe (`(-7) / 2` avec
  `precision = 1` donne `-3.5`).
- `div_round` utilise `RoundingMode.HalfEven` par défaut ; `div_trunc` calcule
  le quotient entier à `scale = 0` avec `RoundingMode.Truncate`.

Pour le cas canonique d’égalité à moitié `5 / 2 = 2.5` avec `precision = 0` :

| Mode | Résultat | Règle de départage |
|---|---|---|
| `RoundingMode.HalfEven` | `2` | Arrondit les égalités exactes vers le chiffre final pair (`2.5 -> 2`, `3.5 -> 4`) |
| `RoundingMode.HalfUp` | `3` | Arrondit les moitiés en les éloignant de zéro |
| `RoundingMode.HalfDown` | `2` | Arrondit les moitiés vers zéro (incrémente uniquement lorsque le bit persistant est armé) |
| `RoundingMode.Truncate` | `2` | Supprime inconditionnellement le chiffre d’arrondi |

### Comparaison, analyse et rendu {#comparison-parsing-and-rendering}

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

- `compare` emprunte un chemin rapide sur les signes lorsqu’ils diffèrent et
  aligne les échelles lorsque les signes concordent, en se repliant sur une
  comparaison textuelle si l’alignement d’échelle lui-même devait déborder.
- `parse_decimal` accepte des espaces blancs ASCII optionnels en tête et en
  queue (`' '`, `'\t'`, `'\n'`, `'\r'`), un `+` ou `-` optionnel, les chiffres
  entiers et un `.` optionnel suivi de chiffres fractionnaires. Il admet
  `Int64.MIN` en accumulant vers la borne négative, préserve les zéros
  fractionnaires finaux (`"1.50"` → `coefficient: 150, scale: 2`) et rejette
  la notation scientifique (`e`/`E`) avec `ParseInvalidShape`.
- `to_text` effectue un aller-retour exact pour tout `Decimal` valide :
  `parse_decimal(&d.to_text()) == Result.Ok(d)`.

---

## Entiers à précision arbitraire (`core.text.numeric.bigint`) {#arbitrary-precision-integers-core-text-numeric-bigint}

`BigInt` représente des entiers signés arbitrairement grands sous forme d’un
drapeau de signe et d’une `List<Int>` petit-boutiste de blocs en base $10^9$
(`BIGINT_BASE = 1_000_000_000`, `BIGINT_DIGITS_PER_CHUNK = 9`). Des invariants
canoniques sont maintenus sur chaque point d’entrée public : aucun bloc de tête
nul, chaque bloc dans `[0, 999_999_999]`, et zéro représenté par `sign = false`,
`digits = []`.

### Types et surface d’erreur {#types-and-error-surface}

```verum
public const BIGINT_BASE: Int = 1_000_000_000;
public const BIGINT_DIGITS_PER_CHUNK: Int = 9;

public type BigInt is {
    public sign:   Bool,       // vrai ssi négatif ; zéro a toujours sign = false
    public digits: List<Int>,  // blocs en base 10^9 en ordre petit-boutiste
};

public type BigIntError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | DivByZero;
```

- `BigInt` implémente `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` et `Ord` (`Display` écrit `to_text()`, `Debug` écrit `BigInt(<value>)`, et l’égalité/l’ordre délèguent à `compare`).
- `BigIntError` implémente `Clone`, `Display`, `Debug`, `PartialEq` et `Eq`.

### Résumé de l’API {#api-summary}

| Catégorie | Signatures | Notes |
|---|---|---|
| Constructeurs | `BigInt.zero()`, `BigInt.one()`, `BigInt.from_int(n: Int)`, `parse_bigint(text: &Text) -> Result<BigInt, BigIntError>` | `parse_bigint` autorise les espaces blancs ASCII en tête/queue et `+`/`-` optionnel ; rejette les points décimaux et les exposants |
| Prédicats et unaires | `is_zero()`, `is_negative()`, `is_positive()`, `is_even()`, `is_odd()`, `abs()`, `neg()`, `clone()` | `is_even()` n’inspecte que le bloc de poids faible ($10^9$ est pair) |
| Arithmétique | `add(&other)`, `sub(&other)`, `mul(&other)`, `div_rem(&other) -> Result<(BigInt, BigInt), BigIntError>`, `div(&other)`, `rem(&other)` | Multiplication scolaire en `O(N·M)` ; chemin rapide à un seul bloc ou algorithme D de Knuth pour la division multi-blocs. `div_rem` utilise la convention de signe tronquée vers zéro (`rem` prend le signe de `self`) |
| Comparaison | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge` | Chemin rapide par signe, puis comparaison du nombre de blocs et de la magnitude |
| Conversion scalaire et textuelle | `to_text() -> Text`, `to_int() -> Maybe<Int>` | `to_int()` retourne `Maybe.Some(n)` ssi la valeur tient dans un `Int` signé 64 bits (y compris `Int64.MIN`) |
| Interopérabilité en octets non signés | `bit_length() -> Int`, `byte_length() -> Int`, `to_unsigned_bytes_be() -> List<Byte>`, `to_unsigned_bytes_be_padded(length: Int) -> List<Byte>`, `to_unsigned_bytes_le() -> List<Byte>`, `to_unsigned_bytes_le_padded(length: Int) -> List<Byte>`, `BigInt.from_unsigned_bytes_be(bytes: &List<Byte>) -> BigInt`, `BigInt.from_unsigned_bytes_le(bytes: &List<Byte>) -> BigInt` | Opère sur la magnitude (signe ignoré) ; `0` s’encode en liste vide ; les encodeurs avec bourrage retournent une liste vide si `byte_length() > length` |

### Exemple {#example}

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

## Décimaux à précision arbitraire (`core.text.numeric.bigdecimal`) {#arbitrary-precision-decimals-core-text-numeric-bigdecimal}

`BigDecimal` associe un coefficient `BigInt` à une échelle entière allant
jusqu’à `MAX_SCALE_BIG = 1024`. Il partage exactement la sémantique et le
`RoundingMode` de `Decimal` sans le plafond de 64 bits sur le coefficient,
éliminant tout débordement intermédiaire de coefficient dans les calculs
financiers chaînés ou de bases de données.

### Types et constantes {#types-and-constants-1}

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

Remarquez que `BigDecimalError` n’a pas de variante `Overflow` car le
coefficient `BigInt` est non borné ; `mul` et `div` ne retournent
`ScaleOutOfRange` que lorsque l’échelle résultante dépasse `MAX_SCALE_BIG`.

- `BigDecimal` implémente `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` et `Ord` (`Display` écrit `to_text()`, `Debug` écrit `BigDecimal(<value>)`, et l’égalité/l’ordre comparent numériquement à travers les échelles via `compare`).
- `BigDecimalError` implémente `Clone`, `Display`, `Debug`, `PartialEq` et `Eq`.

### Résumé de l’API {#api-summary-1}

| Catégorie | Signatures | Notes |
|---|---|---|
| Constructeurs | `BigDecimal.zero()`, `BigDecimal.one()`, `BigDecimal.from_int(n)`, `BigDecimal.from_bigint(b: &BigInt)`, `BigDecimal.from_decimal(d: &Decimal)`, `BigDecimal.from_parts(coefficient: BigInt, scale: Int) -> Result<BigDecimal, BigDecimalError>`, `parse_bigdecimal(text: &Text) -> Result<BigDecimal, BigDecimalError>` | `from_decimal` préserve sans perte à la fois le coefficient et l’échelle |
| Composantes et prédicats | `coefficient(&self) -> &BigInt`, `scale(&self) -> Int`, `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()` | Emprunte le coefficient exact `&BigInt` sans rétrécissement |
| Arithmétique | `add(&other)`, `sub(&other)`, `mul(&other)`, `div(&other, precision: Int, mode: RoundingMode)`, `div_round(&other, precision: Int)`, `div_trunc(&other)` | Toutes retournent `Result<BigDecimal, BigDecimalError>` ; `div` gère le signe du quotient exact même lorsque les chiffres conservés sont nuls |
| Comparaison et conversion | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `try_to_decimal(&self) -> Maybe<Decimal>` | `try_to_decimal()` retourne `Maybe.Some` ssi `coefficient` tient dans `Int` et `scale` est dans `0..=18` (retournant `Maybe.None` pour zéro à l’échelle `19`) |

---

## Rationnels exacts (`core.text.numeric.rational`) {#exact-rationals-core-text-numeric-rational}

`Rational` représente les nombres rationnels exacts sous forme de fractions
canoniques réduites `numerator / denominator` sur `BigInt` :

- `denominator > 0` toujours (le signe vit dans `numerator`).
- `gcd(|numerator|, denominator) == 1` après chaque opération.
- Zéro est canoniquement `0 / 1`.

### Types et surface d’erreur {#types-and-error-surface-1}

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

- `Rational` implémente `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` et `Ord` (`Display` écrit `to_text()`, `Debug` écrit `Rational(<value>)`, et l’égalité/l’ordre délèguent à `compare`).
- `RationalError` implémente `Clone`, `Display`, `Debug`, `PartialEq` et `Eq`.

### Résumé de l’API {#api-summary-2}

| Catégorie | Signatures | Notes |
|---|---|---|
| Constructeurs | `Rational.zero()`, `Rational.one()`, `Rational.from_int(n)`, `Rational.from_bigint(b: &BigInt)`, `Rational.from_decimal(d: &Decimal)`, `Rational.from_bigdecimal(bd: &BigDecimal)`, `Rational.from_parts(num: BigInt, den: BigInt) -> Result<Rational, RationalError>`, `parse_rational(text: &Text) -> Result<Rational, RationalError>` | `parse_rational` accepte la forme fractionnaire (`"3/4"`, `"-22/7"`), entière (`"-7"`) ou décimale (`"-12.340"` → `-617/50`) ; rejette `"x/0"` avec `DenominatorIsZero` |
| Prédicats et unaires | `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()`, `reciprocal() -> Result<Rational, RationalError>` | `reciprocal()` échoue avec `DenominatorIsZero` sur `0` |
| Arithmétique exacte | `add(&other) -> Rational`, `sub(&other) -> Rational`, `mul(&other) -> Rational`, `div(&other) -> Result<Rational, RationalError>` | Les quatre opérations sont exactes et automatiquement réduites via le PGCD euclidien |
| Comparaison, rendu et arrondi | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `to_bigdecimal(precision: Int, mode: RoundingMode) -> Result<BigDecimal, BigDecimalError>` | `to_text()` rend `"num"` quand `denominator == 1`, sinon `"num/den"` ; `to_bigdecimal` fixe une échelle finie à la frontière |

### Conversions exactes entre types {#exact-cross-type-conversions}

- `Decimal` → `BigDecimal` : `BigDecimal.from_decimal(&d)` préserve
  exactement le coefficient et l’échelle.
- `BigDecimal` → `Decimal` : `bd.try_to_decimal()` réussit ssi le coefficient
  tient dans `Int` et `scale` est dans `0..=18`.
- `Decimal` / `BigDecimal` → `Rational` : `Rational.from_decimal(&d)` et
  `Rational.from_bigdecimal(&bd)` construisent exactement la fraction réduite
  (par exemple, `-12.340` devient `-617/50`).
- `Rational` → `BigDecimal` : `r.to_bigdecimal(precision, mode)` arrondit la
  fraction exacte à l’échelle décimale demandée.

---

## Arithmétique modulaire et théorie des nombres (`core.text.numeric.modular`) {#modular-arithmetic-and-number-theory-core-text-numeric-modular}

`core.text.numeric.modular` fournit des algorithmes de théorie des nombres sur
`BigInt` utilisant la réduction euclidienne mathématique dans `[0, m)` (résidus
non négatifs).

### Taxonomie des erreurs {#error-taxonomy}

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

`ModularError` implémente `Clone`, `Display`, `Debug`, `PartialEq` et `Eq`.

### Fonctions {#functions}

| Fonction | Signature | Sémantique et conditions d’erreur |
|---|---|---|
| `gcd` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | Plus grand commun diviseur euclidien non négatif ; `gcd(0, b) == \|b\|`, `gcd(0, 0) == 0` |
| `lcm` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | Plus petit commun multiple non négatif `\|a * b\| / gcd(a, b)` ; retourne `0` si l’un des opérandes est `0` |
| `ext_gcd` | `fn(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)` | Algorithme d’Euclide étendu itératif retournant `(g, s, t)` tel que `a * s + b * t == g` |
| `mod_pow` | `fn(base: &BigInt, exp: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | Exponentiation rapide $base^{exp} \bmod m$ ; `m == 1` donne `0`, `exp == 0` donne `1` (pour `m > 1`) ; rejette `m == 0` (`ZeroModulus`) et `exp < 0` (`NegativeExponent`) |
| `mod_inverse` | `fn(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | Unique $x \in [0, m)$ avec $a \cdot x \equiv 1 \pmod m$ via `ext_gcd` ; rejette `m == 0` (`ZeroModulus`) ou $\gcd(a, m) \ne 1$ (`NoInverse`) |
| `mod_sqrt` | `fn(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>` | Racine carrée modulaire de Tonelli-Shanks ($x^2 \equiv a \pmod p$ pour `p` premier impair), avec chemin rapide analytique pour $p \equiv 3 \pmod 4$. Rejette $p < 3$ ou `p` pair (`NotPrime`) ainsi que les non-résidus via le critère d’Euler (`NotQuadraticResidue`). L’appelant doit s’assurer que `p` est premier |
| `is_probable_prime` | `fn(n: &BigInt, witnesses: &List<BigInt>) -> Bool` | Test déterministe de primalité de Miller-Rabin sur des témoins fournis par l’appelant (les témoins hors de `[2, n - 2]` sont ignorés). L’ensemble `{2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37}` est déterministe pour $n < 3\,317\,044\,064\,679\,887\,385\,961\,981$ |
| `crt` | `fn(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>` | Théorème des restes chinois constructif retournant l’unique $x \in [0, \prod m_i)$ ; rejette les longueurs distinctes (`LengthMismatch`), listes vides (`EmptyInput`), module nul (`ZeroModulus`) ou modules non premiers entre eux (`NotCoprime`) |
| `crt2` | `fn(a1: &BigInt, n1: &BigInt, a2: &BigInt, n2: &BigInt) -> Result<BigInt, ModularError>` | Enveloppe pratique à deux modules sur `crt` |

### Exemple : CRT, Tonelli-Shanks et Miller-Rabin {#example-crt-tonelli-shanks-and-miller-rabin}

```verum
mount core.text.numeric.bigint.BigInt;
mount core.text.numeric.modular.{
    ext_gcd, crt2, mod_sqrt, is_probable_prime,
};

fn modular_example() {
    // Identité d'Euclide étendue : 240*s + 46*t == gcd(240, 46) == 2
    let a = BigInt.from_int(240);
    let b = BigInt.from_int(46);
    let (g, s, t) = ext_gcd(&a, &b);
    assert_eq(g.to_text(), "2");
    assert(a.mul(&s).add(&b.mul(&t)).eq(&g));

    // Théorème des restes chinois : x ≡ 2 (mod 3), x ≡ 3 (mod 5) => x = 8 (mod 15)
    let x = crt2(
        &BigInt.from_int(2), &BigInt.from_int(3),
        &BigInt.from_int(3), &BigInt.from_int(5),
    ).unwrap();
    assert_eq(x.to_text(), "8");

    // Racine carrée modulaire : r^2 ≡ 10 (mod 13) => r = 6 ou 7
    let p = BigInt.from_int(13);
    let root = mod_sqrt(&BigInt.from_int(10), &p).unwrap();
    assert(root.mul(&root).rem(&p).unwrap().eq(&BigInt.from_int(10)));

    // Test déterministe de Miller-Rabin
    let witnesses: List<BigInt> = [
        BigInt.from_int(2), BigInt.from_int(3),
        BigInt.from_int(5), BigInt.from_int(7),
    ];
    assert(is_probable_prime(&BigInt.from_int(1_000_000_007), &witnesses));
}
```

---

## Implémentations des protocoles standard {#standard-protocol-implementations}

Chaque type de valeur numérique et chaque type d’erreur dans `core.text.numeric` implémente les protocoles standard de formatage, de clonage et d’égalité (avec `Ord` sur toutes les valeurs numériques ordonnées et `Copy` sur les types alloués sur la pile) :

| Type | Protocoles implémentés | Notes |
|---|---|---|
| `Decimal` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | `PartialEq`/`Eq`/`Ord` comparent numériquement à travers les échelles via `compare` ; `Display` écrit `to_text()`, `Debug` écrit `Decimal(<value>)` |
| `RoundingMode` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` | `Display` et `Debug` écrivent le nom de la variante (`HalfEven`, `HalfUp`, `HalfDown`, `Truncate`) |
| `BigInt` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Adossé à `List<Int>` sur le tas (non `Copy`) ; `Display` écrit `to_text()`, `Debug` écrit `BigInt(<value>)` |
| `BigDecimal` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Adossé à `BigInt` (non `Copy`) ; `PartialEq`/`Eq`/`Ord` comparent numériquement à travers les échelles via `compare` |
| `Rational` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Adossé à `BigInt` (non `Copy`) ; `Display` écrit `to_text()`, `Debug` écrit `Rational(<value>)` |
| `DecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Égalité structurelle sur les variantes et les champs |
| `BigIntError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Égalité structurelle sur les variantes et les champs |
| `BigDecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Égalité structurelle sur les variantes et les champs |
| `RationalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Égalité structurelle sur les variantes et les champs |
| `ModularError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Égalité structurelle sur les variantes et les champs |

---

## Intégration avec `NUMERIC` PostgreSQL {#integration-with-postgresql-numeric}

Le codec filaire binaire PostgreSQL dans `core.database.postgres.wire.codec`
relie à la fois `Decimal` et `BigDecimal` à précision arbitraire directement au
format filaire en base 10000 `NUMERIC` de PostgreSQL :

```verum
mount core.database.postgres.wire.codec.{
    encode_numeric_from_int,
    encode_numeric_from_decimal,
    encode_numeric_from_bigdecimal,
    encode_numeric_from_text,
    decode_numeric_to_bigdecimal,
};

// Chemin rapide entier sans allocation :
public fn encode_numeric_from_int(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: Int,
) -> Bool;

// Encodeur Decimal à précision fixe (délègue via BigDecimal à l'encodeur base-10000 partagé) :
public fn encode_numeric_from_decimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &Decimal,
) -> Bool;

// Encodeur BigDecimal à précision arbitraire (plage complète NUMERIC PostgreSQL) :
public fn encode_numeric_from_bigdecimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &BigDecimal,
) -> Bool;

// Encodeur textuel pratique (analyse via parse_bigdecimal, supprimant la limite de 18 chiffres) :
public fn encode_numeric_from_text(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    text:  &Text,
) -> Bool;

// Décodeur filaire binaire vers BigDecimal (rejette NaN et ±Infinity PostgreSQL) :
public fn decode_numeric_to_bigdecimal(
    slice: &ArenaSlice,
    arena: &SpindleArena,
) -> Result<BigDecimal, DbError>;
```

## Limites actuelles {#v0-boundaries-and-v1-follow-ups}

| Surface | Comportement actuel | Notes |
|---|---|---|
| Précision et échelle de `Decimal` | Coefficient `Int` sur 64 bits (~18 chiffres significatifs), échelle `0..=18` | Utilisez `BigDecimal` lorsque les valeurs dépassent la plage 64 bits ou l’échelle `18` |
| Précision et échelle de `BigDecimal` | Coefficient `BigInt` non borné, échelle `0..=1024` (`MAX_SCALE_BIG`) | Plafonne l’échelle pour prévenir une croissance mémoire incontrôlée dans les chaînes de multiplications |
| Opérations mixtes `Decimal` / `BigDecimal` | Conversion explicite requise | Convertissez via `BigDecimal.from_decimal(&d)` ou `bd.try_to_decimal()` |
| Division et arrondi | Pris en charge via `div(&other, precision, mode)`, `div_round` (`HalfEven`) et `div_trunc` | Disponible sur `Decimal` et `BigDecimal` ; `Rational.div` est exact |
| Analyse en notation scientifique | Non prise en charge dans `parse_decimal` / `parse_bigdecimal` | Fournissez la forme décimale standard (par ex. `"1500"` au lieu de `"1.5e3"`) |
| Racine carrée et transcendantes | Non prises en charge sur `Decimal` / `BigDecimal` | La racine carrée modulaire (`mod_sqrt`) est prise en charge sur `BigInt` pour des nombres premiers impairs |
| Multiplication `BigInt` et interopérabilité d’octets | Multiplication scolaire en `O(N·M)` ; conversion base $10^9$ ↔ base 256 en `O(N^2)` | Utilisez `core.math.big_uint.BigUint` pour les grands membres cryptographiques non signés en base $2^{32}$ |
| `mod_sqrt` et `is_probable_prime` | `mod_sqrt` suppose `p` premier impair (plafonne la recherche de non-résidu à `10_000` et les itérations de boucle à `1_024`) ; `is_probable_prime` prend des témoins explicites | Validez `p` avec `is_probable_prime` lorsque la primalité n’est pas déjà garantie |

## Statut de conformité {#conformance-status}

| Sous-module | Statut | Suite de conformité |
|---|---|---|
| `core.text.numeric.decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) |
| `core.text.numeric.bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) |
| `core.text.numeric.bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) |
| `core.text.numeric.rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) |
| `core.text.numeric.modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) |

## Voir aussi {#see-also}

- **[Stdlib → money](./money.md)** — `Money` sensible à la devise construit sur `BigDecimal`.
- **[Stdlib → PostgreSQL](./database-postgres.md)** — codec filaire binaire `NUMERIC` utilisant `Decimal` et `BigDecimal`.
- **[Stdlib → text](./text.md)** — `Text`, formatage et utilitaires d’analyse.
- **[Stdlib → math](./math.md)** — mathématiques en virgule flottante et `core.math.big_uint.BigUint`.
