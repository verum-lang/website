---
sidebar_position: 20
title: "Coordonnée MSFS (Framework, ν, τ)"
description: "Documentation Verum : Coordonnée MSFS (Framework, ν, τ)."
locale: "fr"
canonicalId: "verification/msfs-coord"
canonicalSha256: "c10ad16c124fab5f"
slug: "/fr/docs/verification/msfs-coord"
---

# Coordonnée MSFS — Treillis `(Framework, ν, τ)` pour les théorèmes {#msfs-coordinate-framework-ν-τ-lattice-for-theorems}

> Chaque théorème en Verum possède une coordonnée MSFS canonique
> `(Framework, ν, τ)` : de quelles fondations Rich il dépend, à
> quelle strate ν de Diakrisis il vit, et si sa preuve est
> intensionnelle (τ=1) ou extensionnelle (τ=0). La coordonnée est
> calculée au moment de l’audit et projette le théorème dans la
> 2-pile classifiante `𝔐` de MSFS.


---

## Démarrage rapide {#quick-start}

Représentez un triplet de coordonnée ordinale finie et comparez lexicographiquement les positions de strates MSFS :

```verum
/// Finite ordinal coordinate triple modeling an MSFS stratum position.
type Coord is { foundation: Int, stratum: Int, level: Int };

fn coord_le(a: &Coord, b: &Coord) -> Bool {
    if a.foundation != b.foundation { return a.foundation < b.foundation; }
    if a.stratum != b.stratum { return a.stratum < b.stratum; }
    a.level <= b.level
}

fn main() {
    let c0 = Coord { foundation: 0, stratum: 1, level: 0 };
    let c1 = Coord { foundation: 0, stratum: 2, level: 1 };
    assert(coord_le(&c0, &c1));
    print(f"msfs-coord ordered: ({c0.foundation},{c0.stratum},{c0.level}) <= ({c1.foundation},{c1.stratum},{c1.level})");
}
```

## 1. Le classificateur MSFS {#1-the-msfs-classifier}

`𝔐` est l’espace des modules des systèmes formels — la 2-pile
classifiante de MSFS ([Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)) :
ses points sont des classes d’équivalence de Morita de *fondations Rich*
(théories formelles satisfaisant (R1)–(R5)), et ses k-morphismes sont
des interprétations fidèles et des équivalences naturelles prouvables.

Un théorème T possède une *coordonnée* `(Fw, ν, τ)` dans `𝔐` :

- **Fw** — l’empreinte de cadre : l’ensemble des axiomes `@framework(name,
  citation)` dont T dépend. Calculée en parcourant le CoreTerm de T
  et en extrayant chaque nœud `FrameworkAxiom`.
- **ν** — l’ordinal de stratification en profondeur de Diakrisis : le degré
  de M-itération du raisonnement de T. Fini pour les preuves inductives
  ordinaires ; ω pour les preuves invoquant l’infrastructure ∞-catégorique ;
  ω·n+k pour les preuves qui composent plusieurs dépendances de strate ω.
- **τ** — le drapeau d’intensionnalité : `true` (intensionnel, tranche MLTT)
  pour les preuves qui respectent l’égalité intensionnelle ; `false`
  (extensionnel, tranche ETT) pour les preuves qui dépendent d’un effondrement
  algébrique d’opérateurs ou définitionnel (par ex. reconstruction de Connes,
  classification de Petz).

La coordonnée est calculée et exposée via :

```bash
verum audit --coord               # sortie brute
verum audit --coord --format json # compatible CI
```

La commande parcourt chaque fichier `.vr` sous le répertoire du manifeste du
projet courant (aucun argument positionnel de chemin n’est accepté).

---

## 2. Le type Ordinal {#2-the-ordinal-type}

ν est un *ordinal dénombrable* ; `core.theory_interop.coord` embarque un
encodage qui couvre tout ce qui se trouve sous ε₀ — bien plus que ce dont
le six-pack standard a besoin. L’encodage est le préfixe canonique en forme
normale de Cantor sous ε₀ :

```verum
@derive(Clone)
public type Ordinal is {
    omega_coefficient: Int,   // 0 ⇒ fini ; 1 ⇒ ω ; 2 ⇒ ω·2 ; …
    finite_offset:     Int,   // reste additif
};
```

La paire `(omega_coefficient, finite_offset)` encode l’ordinal
`ω·omega_coefficient + finite_offset`, donc :

| Ordinal | `omega_coefficient` | `finite_offset` |
|---|---|---|
| 0 | 0 | 0 |
| 1, 2, 3, … | 0 | 1, 2, 3, … |
| ω | 1 | 0 |
| ω + 1, ω + 2 | 1 | 1, 2 |
| ω·2 | 2 | 0 |
| ω·2 + 1 | 2 | 1 |
| ω·n + k | n | k |

Constructeurs :

```verum
ord_zero()                   // 0
ord_finite(n)                // n
ord_omega()                  // ω
ord_omega_plus(k)            // ω + k
ord_omega_times(n)           // ω · n
ord_omega_times_plus(n, k)   // ω·n + k
```

La comparaison `ord_lt(a, b)` est lexicographique sur la paire —
strictement fidèle à la relation ordinale `<` jusqu’à ε₀ :
`ω·a₁ + b₁ < ω·a₂ + b₂  ⇔  a₁ < a₂ ∨ (a₁ = a₂ ∧ b₁ < b₂)`.
`ord_max` renvoie le maximum lexicographique ; `ord_eq` est l’égalité structurelle.

Le même encodage vit dans `crates/verum_cli/src/commands/audit.rs`
(`CliOrdinal`) afin que la bibliothèque standard `.vr` et la CLI concordent
octet pour octet sur le rendu de ν. L’encodage partagé est la source unique de
vérité.

---

## 3. La table ν du six-pack standard {#3-the-standard-six-pack-ν-table}

`core.theory_interop.coord.coord_for_framework` (consommé par
`core.theory_interop.coord.coord_of`) fournit la table de correspondance
curatée `(framework, ν, τ)` pour les paquets fondationnels standard
([la surface de vérification](framework-axioms.md)) plus `owl2_fs` et
l’articulation neutre Actic :

| Framework | ν | Justification |
|---|---|---|
| `actic.raw` | 0 | Aucune fondation ; élément neutre du treillis. |
| `lurie_htt` | ω | Complétions ∞-cat, infrastructure de strate ω. |
| `schreiber_dcct` | ω + 2 | Un ∞-topos cohésif étend `lurie_htt` avec `∫ ⊣ ♭ ⊣ ♯` (deux modalités supplémentaires). |
| `connes_reconstruction` | ω | ∞-présentation algébrique d’opérateurs ; même profondeur que Lurie HTT. |
| `petz_classification` | 2 | Métriques matricielles de dimension finie ; analyse bornée. |
| `arnold_catastrophe` | 2 | Classificateur de formes normales codim ≤ 4 ; codimension bornée. |
| `baez_dolan` | ω + 1 | n-catégories avec hypothèse de stabilisation. |
| `owl2_fs` | 1 | Fragment décidable DL SROIQ ; premier ordre à profondeur modale bornée. |

Les cadres inconnus / définis par l’utilisateur correspondent à `MsfsCoordOrigin.Unregistered`
(et `"diakrisis"` correspond à `MsfsCoordOrigin.MetaClassifier`), pour lesquels
`coord_label()` renvoie `Maybe.None` plutôt qu’un tuple `(0, intensional)`
par défaut. Le catalogue curaté dans `core/theory_interop/coord.vr` couvre
actuellement 28 entrées de cadres plus `"diakrisis"`.

---

## 4. Le drapeau τ {#4-the-τ-flag}

τ sépare les fondations *intensionnelles* (Per Martin-Löf — les types
sont des propositions, l’égalité est un chemin) des fondations *extensionnelles*
(Bishop — les types sont des ensembles, l’égalité est décidable). Le noyau de Verum
est τ=1 (intensionnel, référence cubique CCHM) ; un paquet d’axiomes de cadre
est τ=1 si son corps parle de structure intensionnelle
(équivalence, chemins, homotopie) et τ=0 s’il parle de
structure extensionnelle (algèbres d’opérateurs, projections sur espace de Hilbert,
métriques matricielles bornées).

| Framework | τ | Notes |
|---|---|---|
| `actic.raw` | extensional | Trivialement extensionnel — aucune fondation. |
| `lurie_htt` | intensional | Quasi-catégories, équivalence ∞-catégorique. |
| `schreiber_dcct` | intensional | Les primitives d’∞-topos cohésif sont des chemins. |
| `connes_reconstruction` | extensional | Effondrement définitionnel de triplet spectral. |
| `petz_classification` | extensional | Fonctions monotones d’opérateurs décidées à égalité définitionnelle près. |
| `arnold_catastrophe` | intensional | Formes normales de catastrophes topologiques. |
| `baez_dolan` | intensional | L’infrastructure n-catégorique est intensionnelle. |
| `owl2_fs` | intensional | L’arbre syntaxique DL transporte une information de chemin intensionnelle. |

La fonction `coord_of(α)` renvoie un `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }`
où `origin` est `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier` ;
appelez `coord_label(c)` pour projeter le `Maybe<MsfsLabel>` (`{ ordinal, tau }`).

---

## 5. La projection `theorem_coord` {#5-the-theoremcoord-projection}

Un théorème dépend généralement de **plusieurs** axiomes de cadre.
`theorem_coord` replie une liste de coordonnées MSFS en un
`MsfsTheoremCoord` :

```verum
public type MsfsLabel is {
    public ordinal: Ordinal,
    public tau:     Bool,      // true = intensionnel, false = extensionnel
};

public type MsfsTheoremCoord is {
    dependencies:   List<MsfsCoord>,
    dependency_max: Maybe<MsfsLabel>,
};

public fn theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord;
public fn dependency_coords(t: MsfsTheoremCoord) -> List<MsfsCoord>;
public fn dependency_label(t: MsfsTheoremCoord) -> Maybe<MsfsLabel>;
```

Sémantique de treillis :

- **`dependencies`** (`dependency_coords`) — préserve chaque `MsfsCoord`
  d’entrée dans l’ordre avec son `MsfsCoordOrigin`.
- **`dependency_max.ordinal`** — supremum (max lexicographique) des ordinaux
  par axiome lorsque chaque dépendance possède une étiquette valide. Un théorème
  invoquant `lurie_htt` (ω) et `petz_classification` (2) a ν = ω ; un théorème
  invoquant `schreiber_dcct` (ω+2) et `lurie_htt` (ω) a ν = ω+2.
- **`dependency_max.tau`** — *conjonctif* : un théorème n’est intensionnel
  que si chaque dépendance est intensionnelle. Une seule dépendance extensionnelle
  bascule tout le théorème vers l’extensionnel — l’extensionnalité est l’élément
  *absorbant* de la conjonction τ.

Les entrées vides — ou toute liste d’entrée contenant une entrée `Unregistered`,
`MetaClassifier`, ou d’ordinal invalide — renvoient
`dependency_max: Maybe.None` (`"Empty inputs have no maximum"`).

### 5.1 Exemple détaillé {#5-1-worked-example}

```verum
mount core.action.articulation;
mount core.theory_interop.coord;

let mut deps: List<MsfsCoord> = List.new();
deps.push(coord_of(articulation_new("lurie_htt", "Lurie 2009", "yoneda")));
deps.push(coord_of(articulation_new("schreiber_dcct", "Schreiber 2013", "shape")));
deps.push(coord_of(articulation_new("petz_classification", "Petz 1996", "monotone")));

let agg: MsfsTheoremCoord = theorem_coord(deps);

// sup sur { ω, ω+2, 2 } = ω+2, et petz_classification est extensionnel (tau = false)
match dependency_label(agg.clone()) {
    Maybe.Some(label) => {
        assert(ord_eq(label.ordinal, ord_omega_plus(2)));
        assert(!label.tau);
    },
    Maybe.None => panic("expected complete dependency label"),
}

// Trois dépendances enregistrées.
assert(dependency_coords(agg).len() == 3);
```

---

## 6. La CLI `verum audit --coord` {#6-the-verum-audit-coord-cli}

`verum audit --coord` parcourt chaque marqueur `@framework(name, "citation")`
du projet (théorèmes, lemmes, corollaires, axiomes) et
projette chaque cadre unique sur sa coordonnée `(Framework, ν, τ)`.
La sortie brute regroupe par cadre avec une section récapitulative par théorème ;
la sortie JSON (`schema_version: 3`) émet `parsed_files`,
`skipped_files`, `frameworks` (chacun avec `origin` et la paire structurée
`ordinal_omega_coefficient` / `ordinal_finite_offset`),
`per_theorem`, `malformed` et `invalid_verify` :

```bash
$ verum audit --coord
         --> Computing MSFS coordinate (Framework, ν, τ) per theorem

Declared MSFS framework labels (Framework, ν, τ)
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 4 theorem-level marker(s) across 4 framework(s):

  ▸ connes_reconstruction  ν=ω  τ=extensional  (1 marker)
    · axiom spectral_reconstruction  —  Connes-Chamseddine 2008  (src/lib.vr)

  ▸ lurie_htt  ν=ω  τ=intensional  (1 marker)
    · axiom yoneda_full  —  Lurie 2009 — HTT 6.2.2.7  (src/lib.vr)

  ▸ petz_classification  ν=2  τ=extensional  (1 marker)
    · axiom monotone_metrics  —  Petz 1996  (src/lib.vr)

  ▸ schreiber_dcct  ν=ω+2  τ=intensional  (1 marker)
    · axiom cohesive_modalities  —  Schreiber arXiv:1310.7930  (src/lib.vr)
```

Sortie JSON (tronquée) :

```json
{
  "schema_version": 3,
  "parsed_files": 1,
  "skipped_files": 0,
  "frameworks": [
    {
      "framework": "lurie_htt",
      "origin": "catalogue",
      "ordinal": "ω",
      "ordinal_omega_coefficient": 1,
      "ordinal_finite_offset": 0,
      "tau": true,
      "usages": [
        {
          "item_kind": "axiom",
          "item_name": "yoneda_full",
          "citation": "Lurie 2009 — HTT 6.2.2.7",
          "file": "src/lib.vr"
        }
      ]
    }
  ],
  "per_theorem": [],
  "malformed": [],
  "invalid_verify": []
}
```

La paire structurée `(ordinal_omega_coefficient,
ordinal_finite_offset)` permet aux tableaux de bord de trier
`{ω, ω+2, 2, 0}` correctement sans analyser les glyphes Unicode.

---

## 7. Les trois opérations d’interopérabilité de théories {#7-the-three-theory-interop-operations}

`core.theory_interop.core` fournit les trois opérations fondamentales
d’interopérabilité de théories :

```verum
public fn load_theory(
    registry: &mut TheoryRegistry,
    theory: Theory,
) -> Maybe<LoadedTheory>;                                    // §10.1

public fn translate(
    source: &LoadedTheory,
    target: &LoadedTheory,
    partial_map: &List<(Int, Int)>,
) -> Maybe<TranslationResult>;                               // §10.2

public fn check_coherence(
    registry: &TheoryRegistry,
    translation_pairs: &List<(Text, Text)>,
) -> CoherenceResult;                                        // §10.3
```

### 7.1 `load_theory` — Plongement de Yoneda {#7-1-loadtheory-yoneda-embedding}

Enregistre une `Theory` nommée (énoncés et graphe de dépendances) dans un
`TheoryRegistry` et renvoie `Maybe.Some(LoadedTheory)` doté d’un identifiant
monotone de registre (renvoyant `Maybe.None` si le nom est vide ou déjà
enregistré).

### 7.2 `translate` — Extension de Kan {#7-2-translate-kan-extension}

Calcule des bornes conservatrices/optimistes d’énoncés et une sévérité
d’obstruction `Obs(F) ∈ [0, 1]` à partir d’une correspondance partielle
d’indices d’énoncés `partial_map` entre `source` et `target`, renvoyant
`Maybe.Some(TranslationResult)` (ou `Maybe.None` en cas d’indices invalides ou
de sources dupliquées).

Le seuillage de verdict §10.2 (dans
`core.theory_interop.coord.TranslationVerdict`) :

| Plage | Verdict | Admet ? |
|---|---|---|
| `Obs(F) == 0` | Témoin d’équivalence de Morita | oui |
| `(0, 0.05]` | Traduction forte | oui |
| `(0.05, 0.20]` | Traduction modérée | oui |
| `(0.20, 0.50]` | Traduction faible | oui |
| `(0.50, 1]` | Intraduisible (rejet) | non |

```verum
let verdict: TranslationVerdict = verdict_of(0.10);
match verdict {
    TranslationVerdict.Moderate => print("translation admitted with caveats"),
    _                           => panic("expected Moderate"),
}
assert(verdict_admits(TranslationVerdict.Moderate));
assert(!verdict_admits(TranslationVerdict.Untranslatable));
```

### 7.3 `check_coherence` — Descente de Čech {#7-3-checkcoherence-čech-descent}

Inspecte les traductions par paires enregistrées listées dans
`translation_pairs` par rapport à `registry` et vérifie la cohérence
triangulaire/de composition sur les chevauchements, renvoyant un
`CoherenceResult` accompagné des violations consignées et de la sévérité
d’obstruction.

C’est l’**opération de descente** qui permet à un *réseau* de traductions
de théories de former une image globalement cohérente : les traductions
s’accordent sur les chevauchements triples, donc elles se recollent en une unique section
globale.

---

## 8. Où chercher dans la base de code {#8-where-to-look-in-the-codebase}

| Surface | Source |
|---------|--------|
| §10.1 `load_theory` | `core/theory_interop/core.vr` |
| §10.2 `translate` et `TranslationVerdict` | `core/theory_interop/core.vr`, `core/theory_interop/coord.vr` |
| §10.3 `check_coherence` | `core/theory_interop/core.vr` |
| §10.4 `coord_of(α)` et `msfs_coord(...)` | `core/theory_interop/coord.vr` |
| §10.4 `theorem_coord` borne supérieure multi-cadres | `core/theory_interop/coord.vr` |
| `verum audit --coord` sortie brute + JSON | `crates/verum_cli/src/commands/audit.rs` |
| Type structuré `Ordinal` (forme normale de Cantor) | `core/theory_interop/coord.vr` |
| Assistants de préservation auto-induits ε(α) | `core/theory_interop/coord.vr` (`auto_induced_epsilon_coord`, `auto_induced_epsilon_coord_preserves`) |

---

## 9. Pour aller plus loin {#9-further-reading}

- [Axiomes de cadre](framework-axioms.md) — le système `@framework(name,
  citation)` qui produit les Articulations consommées ici.
- [Bibliothèque standard duale OC / DC](actic-dual.md) — le côté centré sur les dépendances
  de la dualité ; la source de `Articulation` et `Enactment`.
- [Hygiène d’articulation](articulation-hygiene.md) — hygiène de surface
  pour les constructions auto-référentielles qui interagissent avec la
  couche d’axiomes de cadre.
- [Noyau de confiance](trusted-kernel.md) — les règles du noyau
  (`K-FwAx`, `K-Refine`) qui consomment les axiomes de cadre.
- La spécification MSFS — définit la 2-pile des modules `𝔐` et la
  projection `(Fw, ν, τ)` que l’API de ce module suit. Le
  document amont (prépublication Sereda, MSFS) est la référence
  normative pour les quatre strates `L_Fnd ⊋ L_Cls ⊋ L_Cls_top ⊋ L_Abs`
  et la preuve AFN-T que `L_Abs == ∅`.
