---
sidebar_position: 7
title: Axiomes de cadre
description: "Postuler des résultats mathématiques externes en tant qu'axiomes de confiance avec attribution explicite, et énumérer la frontière de confiance résultante via verum audit --framework-axioms."
locale: "fr"
canonicalId: "verification/framework-axioms"
canonicalSha256: "ea2e2a129fcd7a03"
slug: "/fr/docs/verification/framework-axioms"
---

# Axiomes de cadre {#framework-axioms}

> Certains théorèmes proviennent du reste des mathématiques. Verum vous permet de
> les postuler comme axiomes tout en gardant la frontière de confiance
> **absolument explicite** — chaque résultat externe sur lequel repose une preuve
> apparaît par son nom et sa citation dans `verum audit --framework-axioms` et
> `verum audit --coord`.

## Démarrage rapide {#quick-start}

Gardez les hypothèses de domaine explicites dans les clauses `requires` plutôt que de les dissimuler sous forme d’axiomes non vérifiés :

```verum
/// Explicit assumption hygiene: keep every hypothesis visible in `requires` rather than hidden.
theorem guarded_increment(n: Int, cap: Int)
    requires n >= 0 && n < cap && cap <= 1_000_000
    ensures n + 1 <= cap
{
    proof by auto
}

fn step_up(n: Int, cap: Int) -> Int
    requires n >= 0 && n < cap && cap <= 1_000_000
    ensures result <= cap
{
    n + 1
}

fn main() {
    let next = step_up(4, 10);
    assert_eq(next, 5);
    print(f"framework-axioms explicit guard ok: {next}");
}
```

## Pourquoi les axiomes de cadre existent {#why-framework-axioms-exist}

Tous les théorèmes ne peuvent pas, et ne doivent pas, être redémontrés à partir des premiers principes.

- **HTT 6.2.2.7** (*Higher Topos Theory* de Lurie) énonce que
  l’∞-catégorie des faisceaux sur un petit ∞-site est un ∞-topos. Aucune
  preuve mécanisée de HTT n’existe dans aucun assistant de preuve.
- **L’axiome (vii) de Connes 2008** (la condition du premier ordre dans
  le théorème de reconstruction des triplets spectraux de Connes–Chamseddine) est un
  ensemble bien connu de 7 axiomes ; personne n’a non plus mécanisé la
  preuve de reconstruction environnante.
- **Petz 1996** classifie les métriques monotones sur les espaces de matrices — là encore
  connu mais non mécanisé.

Refuser de poursuivre tant que chaque résultat de ce type n’est pas redémontré à partir de la théorie des types nue
rendrait la formalisation de la physique ou des mathématiques non triviales
irréalisable. Prétendre que ces résultats sont locaux à la preuve rendrait
la frontière de confiance invisible aux relecteurs externes.

La solution de Verum est un attribut typé : **déclarer la dépendance
explicitement, sur l’axiome, avec une citation consultable.**

## Déclarer un axiome de cadre {#declaring-a-framework-axiom}

La syntaxe est un attribut ordinaire sur un `axiom` (ou tout théorème /
lemme / corollaire que vous souhaitez marquer comme dépendant transitivement d’un
résultat externe) :

```verum
type SheafInfinityTopos is protocol { fn is_infinity_topos(&self) -> Bool; };
type SpectralTriple is protocol { fn first_order_holds(&self) -> Bool; };

@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos<C: Site>(c: C) -> Bool
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

@framework(connes_reconstruction, "Connes 2008 axiom (vii)")
axiom first_order_condition<A: SpectralTriple>(spectral_triple: A) -> Bool
    ensures spectral_triple.first_order_holds();

@framework(petz_classification, "Petz 1996 monotone metrics")
axiom petz_monotone<N: Nat>(rho: DensityMatrix<N>) -> Bool
    ensures rho.is_monotone_under_cptp();
```

Deux arguments, toujours dans cet ordre :

1. Un **identifiant de cadre** — court, lisible par machine, en `snake_case`.
   Convention : correspondre au fichier sous `core/math/frameworks/<name>.vr`
   où réside l’ensemble complet d’axiomes du cadre. La bibliothèque standard
   fournit onze ensembles canoniques ; la colonne de droite indique le nombre
   d’axiomes dans chacun :

   | Identifiant               | Source                                                    | Fichier stdlib                                       | Axiomes |
   |---------------------------|-----------------------------------------------------------|------------------------------------------------------|--------:|
   | `lurie_htt`               | Lurie, *Higher Topos Theory* (2009)                       | `core/math/frameworks/lurie_htt.vr`                  | 7       |
   | `schreiber_dcct`          | Schreiber, *Differential Cohomology in a Cohesive ∞-Topos* (arXiv:1310.7930) | `core/math/frameworks/schreiber_dcct.vr`             | 5       |
   | `connes_reconstruction`   | Connes (2008) + Connes 2013 Theorem 1.1                   | `core/math/frameworks/connes_reconstruction.vr`      | 8       |
   | `petz_classification`     | Petz, *Monotone metrics on matrix spaces* (1996)          | `core/math/frameworks/petz_classification.vr`        | 4       |
   | `arnold_catastrophe`      | Arnold (1972) + Arnold–Mather (1974) codim ≤ 4            | `core/math/frameworks/arnold_catastrophe.vr`         | 8       |
   | `baez_dolan`              | GPS (1995), Baez–Dolan (1995), Lurie (2009)               | `core/math/frameworks/baez_dolan.vr`                 | 4       |
   | `diakrisis`               | Théorèmes fondationnels de Diakrisis (noyau de dualité 108.T α/ε) | `core/math/frameworks/diakrisis.vr`                  | 5       |
   | `diakrisis_acts`          | Répertoire des Actes de Diakrisis (actions du calcul d’articulation) | `core/math/frameworks/diakrisis_acts.vr`             | 16      |
   | `diakrisis_biadjunction`  | Théorèmes de biadjonction de Diakrisis                    | `core/math/frameworks/diakrisis_biadjunction.vr`     | 2       |
   | `diakrisis_extensions`    | Extensions fondationnelles de Diakrisis                   | `core/math/frameworks/diakrisis_extensions.vr`       | 4       |
   | `diakrisis_stack_model`   | Théorèmes de modèle en champs de Diakrisis                | `core/math/frameworks/diakrisis_stack_model.vr`      | 5       |

   La bibliothèque standard fournit **68 axiomes de cadre répartis sur 11 cadres monofichiers**
   sous `core/math/frameworks/` (plus 2 axiomes dans
   `core/math/frameworks/registry.vr`), aux côtés de paquets de cadres
   multimodules (`owl2_fs/`, `msfs/` et `bounded_arithmetic/`).
   Ajouter un nouveau cadre consiste simplement à déposer un nouveau fichier dans
   `core/math/frameworks/` et à le citer depuis les preuves. L’outil CLI d’audit
   les découvre automatiquement ; `verum audit --framework-axioms`
   énumère l’inventaire complet.

   Chaque fichier de la bibliothèque standard suit une structure commune :

   - un protocole porteur (par ex. `Site`, `InfinityTopos`, `SpectralTriple`,
     `OperatorMonotoneFunction`, `FunctionGerm`, `Tricategory`) qui
     témoigne des données algébriques minimales dont traitent les axiomes ;
   - un axiome `@framework(name, "citation")` par théorème nommé dans
     l’ouvrage source ;
   - des clauses `requires` / `ensures` portant la précondition et la
     conclusion de chaque théorème afin que les preuves en aval basées sur `apply` puissent
     effectivement les consommer.

2. Une **citation** — une chaîne littérale libre. Soyez suffisamment précis pour
   qu’un auditeur puisse retrouver le résultat exact : numéro de section, numéro
   de théorème, nom d’axiome, référence de page. Chaque axiome fourni par la bibliothèque standard
   suit le motif `"<réf-courte> (<description-courte>)"`, par ex.
   `"HTT 6.2.2.7"`, `"DCCT §3.9 (cohesive hexagon)"`, `"Connes 2008
   axiom (vii) — Poincaré duality"`.

L’attribut est conforme à la grammaire via la production générique d’attribut
`identifier , [ '(' , attribute_args , ')' ]` (voir la
[Référence de grammaire — Visibilité et attributs](../reference/grammar-ebnf.md#2-2-visibility-and-attributes)),
et typé par `verum_ast::attr::FrameworkAttr`. Un `@framework(...)` mal formé
(mauvais nombre d’arguments, citation non textuelle) constitue une
erreur utilisateur signalable, jamais une acceptation silencieuse.

## Énumérer la frontière de confiance {#enumerating-the-trusted-boundary}

Avant d’accepter un corpus de preuves pour publication / audit / usage
en aval, chaque relecteur veut voir l’ensemble exact des résultats externes
dont il dépend. Verum émet cet ensemble à la demande :

```bash
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).
  Found 12 marker(s) across 4 framework(s):

  ▸ connes_reconstruction (1 marker)
    · axiom first_order_condition  —  Connes 2008 axiom (vii)  (src/physics.vr)
  ▸ lurie_htt (5 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7      (src/category.vr)
    · axiom presentable_localization —  HTT 5.5.4.15     (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9      (src/category.vr)
    · axiom kan_extension_universal  —  HTT 4.3.3.7      (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2        (src/category.vr)
  ▸ petz_classification (2 markers)
    · axiom petz_monotone           —  Petz 1996 monotone metrics (src/quantum.vr)
    · axiom uhlmann_fidelity        —  Petz–Uhlmann 1986          (src/quantum.vr)
  ▸ schreiber_dcct (4 markers)
    · axiom cohesive_hexagon         —  DCCT §3.9         (src/cohesive.vr)
    · axiom super_cohesion           —  DCCT §3.10        (src/cohesive.vr)
    · axiom rheonomy_modality        —  DCCT §3.12        (src/cohesive.vr)
    · axiom differential_cohesion    —  DCCT §4.1         (src/cohesive.vr)
```

- L’outil parcourt chaque fichier `.vr` sous la racine du projet, en ignorant
  `target/`, les répertoires cachés et `node_modules/`.
- Les marqueurs sur les déclarations `axiom`, `theorem`, `lemma` et `corollary`
  sont tous collectés.
- Tant `Item.attributes` que `{Theorem,Axiom}Decl.attributes` sont
  parcourus, de sorte que le placement de l’attribut (à l’extérieur du mot-clé ou à l’intérieur de la
  déclaration) n’affecte pas la visibilité.
- Les attributs `@framework(...)` mal formés font quitter la commande avec un code
  non nul, permettant ainsi à la CI d’exiger « aucun axiome caché » :

  ```bash
  $ verum audit --framework-axioms
  ...
  Warning: 1 malformed @framework(...) marker(s) found:
    · src/bad.vr on missing_second_arg  —  expected @framework(<ident>, "<citation>")

  Error: 1 malformed @framework(...) attribute(s) — expected
    @framework(<ident>, "<citation>")
  $ echo $?
  1
  ```

## Export et frontières des certificats {#export-and-certificate-boundaries}

`verum export` n’active actuellement que deux cibles : `--to typed-ir` (AST
typé versionné) et `--to owl2-fs` (syntaxe fonctionnelle OWL 2). Les cibles
de preuves externes (`coq`, `lean`, `dedukti`, `agda` et `metamath`) sont
refusées en mode fail-closed avec le code de sortie `106` avant d’écrire toute
sortie, et `isabelle` n’est pas une cible CLI reconnue. Consultez
[Export de preuves](./proof-export.md) pour la politique de refus exacte et les
critères d’admission.

Lors de l’exportation d’une ontologie OWL 2 avec
`verum export --to owl2-fs --with-provenance`, le fichier compagnon
`<output>.provenance.json` consigne `framework_name` et
`framework_citation` pour chaque déclaration en tant que métadonnées
d’attribution (et non en tant que certificat de preuve rejoué). Dans le calcul
minimal de certificats natifs (`.vproof` / `verum-native/1`), il n’existe
aucun constructeur d’axiome de cadre — toute prémisse supposée doit être
énoncée explicitement dans le jugement clos ou vérifiée sous un profil distinct.

## Étiquettes de théorèmes stratifiés {#stratified-theorem-tags}

Pour les corpus qui distinguent les théorèmes *rigoureux*,
*conditionnels à un cadre* et *stratifiés*, le
flux de travail est le suivant :

1. Un théorème du noyau rigoureux ne porte pas `@framework` sur lui-même et dépend
   uniquement d’axiomes marqués `@framework`. La preuve est aussi solide que les
   résultats cités.
2. Un théorème conditionnel à un cadre porte son propre marqueur `@framework`,
   de sorte que les consommateurs voient immédiatement qu’il est conditionnel à X.
3. Un théorème stratifié liste chaque marqueur pertinent et la sortie
   de l’audit transforme la stratification en un simple `grep`.

La convention : la base de confiance de chaque théorème est visible pour tout
relecteur en quelques secondes, et la provenance ne fuit jamais.

## Interaction avec le noyau de confiance {#interaction-with-the-trusted-kernel}

Dans le vérificateur natif à termes nommés, `infer` résout un `CoreTerm::Axiom` par
nom dans le `AxiomRegistry` fourni. Une recherche réussie renvoie le type
stocké par le registre. Un nom inconnu échoue. Lorsque le théorème courant
et l’axiome enregistré ont tous deux des coordonnées, le vérificateur applique également la
politique de coordonnées. L’autorisation de cet usage provient de la
déclaration enregistrée. Une citation consigne l’origine d’une hypothèse.
[API de vérification](../architecture/verification-pipeline.md#checking-apis)

## Le registre d’axiomes IOU — extension de confiance des règles du noyau {#the-iou-axiom-registry-kernel-rule-trust-extension}

Les déclarations utilisateur marquées `@framework` consignent les hypothèses formulées par une preuve.
L’inventaire des règles du noyau décrit quelles règles d’inférence disposent d’un schéma
abstrait et quelles obligations subsistent pour ces règles.
L’exportateur lit `canonical_rules()` dans `verum_kernel::soundness`.

| Statut | Ce que consigne l’inventaire |
|---|---|
| `Proved` | Une dérivation locale du schéma de règle sur la relation de typage exportée. |
| `UnverifiedFrameworkReference` | Une référence amont, avec `lemma_path`, `framework` et `citation`. Son applicabilité à l’implémentation reste ouverte. |
| `Admitted` | Une obligation de règle explicitement non résolue et sa raison. L’exportateur omet le théorème. L’inventaire nommé des IOU est accessible via `iou_axiom_specs()`. |
| `Unsupported` | Un refus exécutable ou une inférence sans règle native. |
| `ModelUnavailable` | Un jugement natif dont la preuve requise est absente de l’export. |

Par exemple, les sept règles de fonction dépendante et de paire avec références
disposent de preuves par constructeurs dans les modèles Lean et Coq. L’application d’un de ces
constructeurs prouve le schéma déclaré. Importer et instancier le
résultat amont cité pour le vérificateur concret constituerait une preuve distincte.
`K_FwAx` lui-même est `ModelUnavailable` car l’export ne dispose pas de la
consultation autoritaire du registre ni de la politique de coordonnées utilisées par le vérificateur
natif.

### L’audit `--trust-extension-report` {#the-trust-extension-report-audit}

`verum audit --trust-extension-report --format json` liste les
classifications de règles, les références et les raisons. Les 38 entrées comprennent 21 classées
`Proved`, sept références non vérifiées, cinq règles non prises en charge et cinq
jugements natifs hors du modèle. Le décompte explicite des `Admitted` et la
liste nommée des IOU sont tous deux à zéro. Ces deux décomptes ne couvrent que les
hypothèses explicites enregistrées par ce mécanisme. Le rejeu externe possède
une couverture différente selon chaque moteur. [Vérification par prouveur externe](../architecture/external-prover-verification.md)

## Exemple détaillé — relier deux systèmes de preuve {#worked-example-bridging-two-proof-systems}

```verum
// Fichier : src/categorical/grothendieck.vr
mount core.math.frameworks.lurie_htt;

/// Un site de Grothendieck au sens de HTT.
public type Site is protocol {
    fn is_presentable(self) -> Bool;
    fn sheafification(self) -> SheafInfinityTopos;
};

/// L'axiome HTT 6.2.2.7 — le résultat principal.
@framework(lurie_htt, "HTT 6.2.2.7")
axiom htt_6_2_2_7<C: Site>(c: C)
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

/// Un théorème qui consomme l'axiome. Il n'est pas lui-même marqué
/// @framework — il est rigoureux dans Verum *modulo* l'axiome
/// enregistré, et la dépendance transitive est visible par
/// `verum audit --framework-axioms`.
theorem bures_topology_is_topos(c: BuresSite) -> Bool
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos()
{
    proof {
        apply htt_6_2_2_7;
    }
}
```

`verum audit --framework-axioms` sur ce fichier affiche :

```
  ▸ lurie_htt (1 marker)
    · axiom htt_6_2_2_7  —  HTT 6.2.2.7  (src/categorical/grothendieck.vr)
```

— exactement l’information sur la frontière de confiance dont un relecteur externe a besoin
avant d’accepter `bures_topology_is_topos` comme un résultat valide.

## Voir aussi {#see-also}

- **[Vérification graduelle](/fr/docs/verification/gradual-verification#framework-axioms-making-trusted-boundaries-visible)**
  — la section qui introduit l’attribut dans le contexte du
  spectre à 13 stratégies.
- **[Architecture → noyau de confiance](/fr/docs/architecture/verification-pipeline#trusted-kernel)**
  — comment `AxiomRegistry::register` s’intègre dans la boucle de vérification LCF.
- **[Contrats](/fr/docs/verification/contracts)** — syntaxe `requires` /
  `ensures` utilisée par les déclarations d’axiomes.
- **[Preuves](/fr/docs/verification/proofs)** — appliquer des axiomes dans des
  scripts de tactiques via `apply`.
