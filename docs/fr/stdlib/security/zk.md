---
sidebar_position: 9
title: "zk — preuves à divulgation nulle de connaissance Halo2 + STARK"
description: "Halo2 + KZG10 (de style Plonk sur BLS12-381) et STARK + FRI (sécurité post-quantique, configuration transparente). Deux systèmes complémentaires de preuves à divulgation nulle de connaissance partageant une conception par DSL de circuits."
status: partial
status_detail: "Anneau 5 (domain). Moteurs Halo2 + KZG10 et STARK + FRI en pur Verum ; core-tests/security/zk/halo2/{circuit, prover, srs, verifier} et core-tests/security/zk/stark/{air, prover} réussissent sous l’interpréteur, tandis que core-tests/security/zk/stark/verifier reste non vérifié et que la parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/security/zk"
canonicalSha256: "8234ff952a254806"
slug: "/fr/docs/stdlib/security/zk"
---

# `core.security.zk` — systèmes de preuves à divulgation nulle de connaissance {#core-security-zk-zero-knowledge-proof-systems}

**Anneau 5 (`domain`) — moteurs de preuve Halo2 + KZG10 et STARK + FRI en pur Verum**

Le module embarque les moteurs **Halo2 + KZG10** et **STARK + FRI** en Verum pur (`core/security/zk/halo2/engine.vr` et `core/security/zk/stark/engine.vr`), sans couche intermédiaire C/C++ et sans intrinsèques d’exécution non enregistrées. Tous deux fournissent des constructeurs de circuits/AIR, des évaluateurs itératifs, la génération de preuves et la vérification. Le tableau présente les caractéristiques des systèmes de preuve sous-jacents.

| Système | Configuration | Résistant au post-quantique | Taille de preuve | Temps de vérification | Idéal pour |
|---|---|:---:|---|---|---|
| **Halo2 + KZG10** | SRS universel (une cérémonie, tout circuit) | ✗ (BLS12-381 + DLog) | ~1–2 Ko | ~3–5 ms | preuves de rollup, agrégation récursive, preuves à courte durée de vie |
| **STARK + FRI** | transparente (seul choix du corps et du hachage) | ✓ (résistance aux collisions uniquement) | ~50–200 Ko | ~5–15 ms | attestations à longue durée de vie, déploiements post-quantiques |

Les deux systèmes partagent le **modèle de conception par DSL de circuits** : l’utilisateur construit une description immuable de la relation à prouver (`Circuit` pour Halo2, `Air` pour STARK), puis invoque le prouveur avec les entrées témoins. Les artefacts côté vérifieur (`VerifyingKey` / `AirVk`) sont adressés par leur contenu.

---

## Quand choisir lequel {#choosing-a-proof-system}

### Choisir Halo2 si {#choose-halo2-if}

* Vous avez besoin de **preuves minuscules** sur le fil (1–2 Ko contre 50–200 Ko).
* Vous avez besoin de **composition récursive de preuves** — prouver N preuves en une seule preuve externe succincte, utilisée par les agrégateurs de rollup.
* Votre modèle de confiance accepte une cérémonie SRS universelle unique.
* Vous avez besoin d’une vitesse maximale de vérification pour un volume élevé de preuves.

### Choisir STARK si {#choose-stark-if}

* Vous avez besoin d’une **sécurité post-quantique** native. STARK repose uniquement sur la résistance aux collisions de la fonction de hachage sous-jacente ; les hypothèses de réseaux euclidiens et de couplages ne s’appliquent pas.
* Vous avez besoin d’une **configuration transparente** — pas de cérémonie, pas de déchet toxique.
* Vous optimisez le débit du prouveur sur des GPU grand public.
* Votre vérifieur peut absorber 50–200 Ko par preuve.

Les deux systèmes ne sont pas mutuellement exclusifs — un déploiement hybride utilise Halo2 pour les chemins chauds de rollup et STARK pour les attestations d’archivage à longue durée de vie.

---

## Agencement des circuits Halo2 {#halo2-circuit-layout}

`core.security.zk.halo2` exporte `CircuitColumnType`, `GateConstraint`, `ConfigureContext`, `Circuit`, `ProvingKey`, `VerifyingKey` et `precompute`. La configuration attribue des indices consécutifs indépendamment aux colonnes advice, instance, fixed et selector. `build(k)` consomme la configuration et renvoie ses colonnes, sélecteurs, portes et recherches (lookups) dans l’ordre de déclaration. Le nombre de lignes vaut `2^k` et doit tenir dans un `Int` signé.

### Démarrage rapide {#quick-start}

```verum
mount core.security.zk.halo2.{ConfigureContext, GateConstraint, Gate};

fn main() {
    let mut cfg = ConfigureContext.new();
    let x = cfg.alloc_advice("x");
    let expected = cfg.alloc_instance("public x");
    let selector = cfg.alloc_selector("on");
    let equation = GateConstraint.column(x).sub(GateConstraint.column(expected));
    cfg.add_gate(Gate.new("public equality", selector, [equation]));
    match cfg.build(5) {
        Result.Ok(circuit) => {
            assert(circuit.dimension_exponent() == 5);
            assert(circuit.column_count() == 3 && circuit.gate_count() == 1);
        }
        Result.Err(_) => assert(false, "agencement valide attendu"),
    }
}
```

Chaque porte nécessite au moins une contrainte. Une recherche (lookup) nécessite un sélecteur alloué et une colonne de table fixe pour chaque expression d’entrée. `set_membership_constraint` ajoute une recherche à une seule colonne et rejette une table de mauvais type. `gate_count()`, `lookup_count()`, `selector_count()` et `column_count()` inspectent l’agencement stocké.

`UniversalSrs.capacity_exponent()` donne sa dimension prise en charge. `precompute` valide cet exposant par rapport au circuit avant de dériver les clés de preuve et de vérification. Le moteur Halo2 en Verum pur (`core/security/zk/halo2/engine.vr`) implémente la NTT/INTT radix-2 de Cooley-Tukey sur `F_r` de BLS12-381 et l’extension de bas degré par classe latérale (coset LDE), la cérémonie SRS universelle KZG10 (`setup`, `setup_with_entropy`, `verify`, `serialize`, `load`) sur `G1`/`G2` de BLS12-381, un aplatisseur et évaluateur itératif (sans récursion) de `GateConstraint`, les portes personnalisées, la booléanité des sélecteurs, les arguments de permutation de contraintes de copie Plonk, les arguments de recherche Halo2, le découpage de quotient ainsi que l’ouverture multi-points par lots KZG10 et la vérification par lots.

## STARK + FRI — `core.security.zk.stark` {#stark-fri-core-security-zk-stark}

IOP de Reed-Solomon avec test de bas degré FRI. Sécurité post-quantique sous l’hypothèse de résistance aux collisions de la fonction de hachage. Configuration transparente. Utilisé par StarkWare, RISC Zero, Plonky3 et les architectures de zk-VM récursives.

### Sous-modules {#sub-modules}

```
core/security/zk/stark/
├── air.vr       — DSL AIR : Expr (polynôme sur cellules de trace) /
│                  TransitionConstraint / BoundaryConstraint /
│                  TraceLayout / AirBuilder / FieldChoice / ProofParams
├── engine.vr    — Moteur STARK + FRI en Verum pur (corps, NTT, Merkle, DEEP-ALI, FRI)
├── prover.vr    — StarkProof + prove
└── verifier.vr  — AirVk + verify + verify_batch
```

### AIR — Représentation intermédiaire algébrique {#air-algebraic-intermediate-representation}

Dans un STARK, l’affirmation du prouveur est « il existe une *trace* (une séquence de N lignes de K éléments de corps chacune) telle que :

1. chaque ligne sauf la dernière satisfait la *contrainte de transition* par rapport à son successeur ;
2. certaines cellules spécifiques satisfont les *contraintes aux bornes*. »

L’AIR est le *langage* dans lequel les deux sortes de contraintes sont exprimées : des polynômes multivariés de bas degré sur les colonnes de trace.

### Choix du corps {#field-choice}

```verum
public type FieldChoice is
    | Goldilocks    // 𝔽_p, p = 2^64 − 2^32 + 1 — Plonky2 / RISC Zero
    | Mersenne31    // 𝔽_p, p = 2^31 − 1 — adapté SIMD, famille M31
    | BabyBear      // 𝔽_p, p = 2^31 − 2^27 + 1 — adapté NTT, Plonky3
    | Custom { public modulus: List<Byte> };
```

### Surface d’API {#api-surface}

```verum
mount core.security.zk.stark.{
    Air, AirBuilder, AirError, BoundaryConstraint, Expr,
    FieldChoice, TraceLayout, TransitionConstraint,
};

fn relation() -> Result<Air, AirError> {
    let mut builder = AirBuilder.new(FieldChoice.Goldilocks, TraceLayout.new(4, 2));
    let step = Expr.next(1).sub(Expr.cell(0).mul(Expr.cell(1)));
    builder.add_transition(TransitionConstraint.new("step", step));
    let value: List<Byte> = [0; 8];
    builder.add_boundary(BoundaryConstraint.new("initial", 1, 0, value));
    builder.with_public_input_arity(1).build()
}
```

`build()` consomme le constructeur. Il vérifie le nombre de lignes en puissance de deux, le nombre positif de colonnes, la longueur en octets représentable et l’arité d’entrée publique. Chaque transition peut référencer la ligne courante ou la ligne suivante. Les colonnes, les lignes de borne et les exposants polynomiaux sont vérifiés avant que l’AIR soit renvoyé. `prove()` vérifie le nombre d’entrées et la forme de la trace avant de demander la génération de la preuve. Une ligne finale partielle rapporte la longueur réelle de la trace en octets et le nombre d’octets requis par ligne.


### Paramètres de preuve {#proof-params}

`ProofParams.{fast, production}` sont des budgets prédéfinis pour le compromis solidité/taille :

* `fast()` — solidité 100 bits, prouveur rapide. Adapté aux réseaux de test, aux environnements de développement et aux preuves à faible enjeu.
* `production()` — solidité 128 bits, prouveur plus lent, preuves plus volumineuses.

Ou construisez directement un littéral d’enregistrement (`ProofParams { blowup_factor, num_queries, grinding_factor }` ; les trois champs sont `public`).

### Génération et vérification de preuves {#proof-generation-and-verification}

Le moteur STARK en Verum pur (`core/security/zk/stark/engine.vr`) implémente le pipeline complet de génération et de vérification de preuves directement en Verum, sans liaisons vers un prouveur externe :

- **Corps finis** : Goldilocks (`p = 2^64 - 2^32 + 1`), BabyBear (`2^31 - 2^27 + 1`), extension quadratique `F_{p^2}` de Mersenne31 (2-adicité 32) et modules premiers personnalisés arbitraires via `BigUint`.
- **Arithmétique de polynômes et de traces** : NTT/INTT radix-2 de Cooley-Tukey itérative, extension de bas degré par classe latérale, et évaluation ainsi que bornage de degré itératifs en ordre préfixe d’`AirTerm` (sans récursion).
- **Engagements et FRI** : arbres de Merkle BLAKE3 à séparation de domaine RFC 6962, transcription éponge Fiat-Shamir, polynôme de composition DEEP-ALI, repliement FRI, minage de preuve de travail et vérification unitaire ou par lots.

## Modules connexes {#related-modules}

* [`core.security.ecc.bls12_381`](/fr/docs/stdlib/security/ecc#bls12-381-pairing-friendly-threshold-signatures) — backend de couplages pour Halo2 + KZG10.
* [`core.hash.crypto.blake3`](/fr/docs/stdlib/hash#blake3) — backend d’engagement de Merkle pour STARK.

---

## Références {#references}

### Halo2 {#halo2}

* Bowe, Grigg, Hopwood, « [Halo: Recursive Proof Composition without a Trusted Setup](https://eprint.iacr.org/2019/1021) » (2019)
* [Halo2 Book](https://zcash.github.io/halo2/) — Zcash Foundation
* Kate, Zaverucha, Goldberg, « Constant-Size Commitments to Polynomials and Their Applications » (KZG10, 2010)
* Gabizon, Williamson, Ciobotaru, « [PLONK: Permutations over Lagrange-bases for Oecumenical Noninteractive arguments of Knowledge](https://eprint.iacr.org/2019/953) » (2019)

### STARK {#stark}

* Ben-Sasson, Bentov, Horesh, Riabzev, « [Scalable, transparent and post-quantum secure computational integrity](https://eprint.iacr.org/2018/046) » (2018)
* Ben-Sasson, Bentov, Horesh, Riabzev, « [Fast Reed-Solomon Interactive Oracle Proofs of Proximity](https://eccc.weizmann.ac.il/report/2017/134/) » (FRI, 2018)
* StarkWare, « [Cairo — a Turing-complete STARK-friendly CPU architecture](https://eprint.iacr.org/2021/1063) » (2021)
