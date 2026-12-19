---
sidebar_position: 11
title: Vérificateur différentiel Lean
description: "Porte d'accord certificat par certificat entre le noyau de confiance de Verum et un exécutable Lean indépendant (`verum_replay_checker`). Une batterie canonique de 24 certificats est exécutée sur les deux ; les verdicts doivent concorder certificat par certificat. Là où le rejeu tri-prouveur vérifie la forme métathéorique de l'export de sûreté, cette porte vérifie le noyau opérationnel — mêmes jugements d'acceptation/rejet qu'une réimplémentation."
locale: "fr"
canonicalId: "architecture/differential-lean-checker"
canonicalSha256: "af94458ade3c550b"
slug: "/fr/docs/architecture/differential-lean-checker"
---

# Vérificateur différentiel Lean {#differential-lean-checker}

> Statut : porte CI critique. La batterie canonique de 24 certificats est
> exécutée via le noyau de confiance et le `ReferenceChecker` Lean à
> chaque version ; tout désaccord de verdict certificat par certificat fait échouer l'audit.

## 1. Pourquoi cette porte existe {#1-why-this-gate-exists}

L'audit de schémas vérifie l'inventaire des règles déclarées et exporte des
jugements de typage abstraits. Lean et Coq peuvent rejouer les schémas de règles
pris en charge. Isabelle vérifie le fragment structurel. Agda consigne l'inventaire.
[Vérification par prouveur externe](./external-prover-verification.md)

Le vérificateur différentiel détermine si le vérificateur natif et son
homologue Lean acceptent ou rejettent le même certificat.

Un bogue dans l'un des deux noyaux qui ne se manifeste pas par une divergence
de forme métathéorique — un mauvais décalage de de Bruijn, un cas êta manqué,
une substitution incorrecte, une erreur de décalage d'un rang dans l'arithmétique
des univers — est exactement le type de bogue que le vérificateur métathéorique
ne peut pas détecter. Le correctif structurel consiste à **exécuter le même
certificat dans les deux implémentations et comparer leurs verdicts**.

C'est le rôle de `--differential-lean-checker`. Voir la
[§5](#5-bug-class-this-gate-is-designed-to-catch) pour la classe de bogues
représentative que ce motif de conception met en évidence.

## 2. Les deux noyaux {#2-the-two-kernels}

| Noyau | Implémentation |
|--------|----------------|
| **Noyau de confiance** | Le vérificateur de types bidirectionnel du noyau sur un calcul `Term` de de Bruijn. L'autorité de verdict. |
| **Référence Lean** | Réimplémentation indépendante en Lean 4 (`verification/external/lean/VerumExternalReplay/ReferenceChecker.lean`) sur un ADT `Term` structurellement identique. Reflète les quatre correctifs DEFECT (complétude-η, garde de débordement d'univers, plafond de carburant whnf, validation que le type revendiqué est un type). |

Les deux implémentations ont été rédigées séparément à partir de la même
spécification abstraite (les règles de typage dans
`docs/research/proof-tree-formalization.md`, un document qui n'existe dans aucun
des deux dépôts — la spécification est portée par
`crates/verum_kernel/src/proof_tree.rs` à la place) — elles ne sont censées
diverger que lorsque l'une d'elles contient un bogue.

## 3. La batterie canonique de 24 certificats {#3-the-24-cert-canonical-battery}

La batterie
(`canonical_battery` dans le crate du noyau)
est conçue à la main pour exercer chaque chemin critique du noyau et réside
dans le crate du noyau comme source unique de vérité : les mêmes 24 certificats
passent par cette porte (inter-langages Rust↔Lean) **et** par la porte
N-noyaux en processus
([différentiel à trois noyaux](./three-kernel-differential.md)).
La modification de la batterie s'effectue à un seul endroit ; les deux portes
héritent automatiquement de la nouvelle couverture.

Elle couvre quatre axes orthogonaux :

### Fragment structurel (les parties que les deux noyaux doivent accepter) {#structural-fragment-the-parts-both-kernels-must-accept}

| ID du certificat | Terme | Type revendiqué | Raison |
|---------|------|--------------|-----|
| `univ-0-in-1` | `Universe(0)` | `Universe(1)` | T-Univ au plus bas univers |
| `univ-3-in-4` | `Universe(3)` | `Universe(4)` | T-Univ au milieu de la tour |
| `id-at-univ0` | `λ.0` | `Π Universe(0). Universe(0)` | Identité au type 0 |
| `id-at-univ1` | `λ.0` | `Π Universe(1). Universe(1)` | Identité au type 1 |
| `polymorphic-id-shape` | `λ. λ. 0` | `Π Universe(0). Π 0. 0` | Identité polymorphe |
| `pi-form-univ0` | `Π Universe(0). Universe(0)` | `Universe(1)` | T-Pi-Form |
| `app-elim-correct` | `(λ.0) Universe(0)` | `Universe(0)` | T-App-Elim avec argument correct |
| `nested-binders-deep4` | λ imbriqué sur 4 niveaux | chaîne Π correspondante | Décalage de de Bruijn profond |
| `const-function` | `λ. λ. 1` | type de fonction constante | Masquage de variable |
| `eta-redex-via-app` | `(λ.0) (λ.0)` à `Π U(0).U(0)` | forme `λ.0` | Équivalence η |

### Cas négatifs (les deux noyaux doivent rejeter) {#negative-cases-both-kernels-must-reject}

| ID du certificat | Raison du rejet |
|---------|-------------|
| `univ-mismatch` | T-Univ violée : `Universe(0) : Universe(2)` (saute un niveau) |
| `app-on-non-function` | T-App appliquée à une non-fonction |
| `app-elim-domain-mismatch` | T-App-Elim avec mauvais type de domaine |
| `unbound-var-deep` | Indice de de Bruijn au-delà de la longueur de Γ |
| `claimed-not-a-type` | `claimed_type` n'a pas lui-même une sorte d'univers |

### Certificats d'ancrage aux limites (batterie de non-régression) {#boundary-pin-certs-regression-battery}

| ID du certificat | Ce qu'il verrouille |
|---------|---------------|
| `defect-1-mirror` | capture de substitution dans un codomaine dépendant |
| `defect-2-univ-max-overflows` | débordement d'univers à `u32::MAX` |
| `defect-2-univ-max-minus-one-ok` | borne supérieure de la tour : `MAX-1 : MAX` accepté |
| `defect-3-mirror` | introduction de Pi sans vérification de sorte du type du lieur |
| `defect-4-claimed-is-value` | validation de `claimed_type` : doit être lui-même un type |
| `defect-4-claimed-is-pi-of-value` | validation de `claimed_type`, cas imbriqué |

### Formes polymorphes / d'instanciation croisée {#polymorphic-cross-instantiation-shapes}

| ID du certificat | Raison |
|---------|-----|
| `polymorphic-id-applied` | identité instanciée à `Universe(0)` |
| `polymorphic-id-instantiated-at-univ1` | identité instanciée à `Universe(1)` |
| `nested-app-pipeline` | App imbriquée sur 3 niveaux à travers le fragment structurel |

Total : 24 certificats. La batterie est fermée sous régression — tout nouveau
défaut découvert contre le noyau ajoute un certificat `defect-N-mirror`.

## 4. Le protocole {#4-the-protocol}

```
    ┌──────────────────────────────────────────────────────────┐
    │   verum audit --differential-lean-checker                │
    └────────────────────┬─────────────────────────────────────┘
                         │
                         ▼
        ┌──────────────────────────────────┐
        │  load_differential_battery()     │
        │  → 24 structures BatteryCert     │
        └────────────────────┬─────────────┘
                             │
            ┌────────────────┴────────────────┐
            │                                 │
            ▼                                 ▼
  ┌──────────────────┐             ┌────────────────────┐
  │  noyau de        │             │  Sérialiser la     │
  │  confiance       │             │  batterie → JSON   │
  │                  │             └─────────┬──────────┘
  │  Certificate::   │                       │
  │  verify(cert)    │                       ▼
  │  pour chaque     │             ┌────────────────────┐
  │  certificat      │             │  lake build        │
  │                  │             │  verum_replay_     │
  │  → Vec<Verdict>  │             │  checker (exe Lean)│
  └────────┬─────────┘             └─────────┬──────────┘
           │                                 │
           │                                 ▼
           │                       ┌────────────────────┐
           │                       │  Exécuter exe Lean │
           │                       │    chemin binaire :│
           │                       │    .lake/build/    │
           │                       │    bin/verum_      │
           │                       │    replay_checker  │
           │                       │  → verdicts JSON   │
           │                       └─────────┬──────────┘
           │                                 │
           └─────────────────┬───────────────┘
                             ▼
                  ┌──────────────────────┐
                  │  Vérification        │
                  │  croisée de parité   │
                  │  du champ ok par     │
                  │  certificat          │
                  └──────────┬───────────┘
                             │
                             ▼
                ┌──────────────────────────┐
                │  Total: 24, Agreements:  │
                │  24, Disagreements: 0    │
                └──────────────────────────┘
```

L'exécutable Lean (`verum_replay_checker`) est une cible Lake définie dans
`verification/external/lean/lakefile.toml`. Le harnais d'audit Rust le compile
à la demande (mis en cache après la première compilation), puis l'invoque avec
le chemin JSON de la batterie en tant que `argv[0]`. La sortie est lue depuis
`stdout`, analysée et comparée aux verdicts Rust.

Les verdicts ne sont comparés que sur le champ `ok : Bool` — les étiquettes
d'erreur sont enregistrées à des fins de diagnostic mais **ne sont pas**
tenues de correspondre entre les implémentations (des catégories d'erreur
différentes relèvent d'un choix d'implémentation, non d'une propriété de
correction).

## 5. Classe de bogues que cette porte est conçue pour détecter {#5-bug-class-this-gate-is-designed-to-catch}

Le motif différentiel détecte des divergences algorithmiques visibles
uniquement lorsque deux noyaux structurellement différents divergent sur une
même entrée. Un cas représentatif dans la batterie de non-régression : la
limite supérieure de la tour d'univers. Lorsque le vérificateur de certificats
du noyau infère la sorte de `claimed_type`, un `Universe(u32::MAX)` déclenche
`UniverseOverflow` sur son successeur — alors même que `claimed_type` *est*
un type valide au sommet de la tour d'univers. Le type `Nat` de Lean étant non
borné, une implémentation Lean naïve accepte le certificat tandis que le noyau
de confiance le rejette à tort.

Résolution dans Verum : la vérification de certificats traite `UniverseOverflow`
issu de l'étape de vérification de sorte comme « `claimed_type` réside au
sommet de la tour d'univers — c'est toujours un type ». La vérification
ultérieure d'égalité définitionnelle entre le type inféré et le type revendiqué
détecte toute véritable discordance de type en aval. Le certificat de borne
(`defect-2-univ-max-minus-one-ok`) fait partie de façon permanente de la
batterie de non-régression.

## Certificats de trace généraux {#general-trace-certificates}

Le vérificateur portable prend en charge les déclarations complètes de types
de données du premier ordre, les constructeurs possédés, les champs de
constructeurs dépendants, les familles indexées, l'induction dépendante et les
définitions locales vérifiées. Les domaines d'indices forment un télescope
dépendant ; les indices de résultat de constructeur et les indices de champs
récursifs doivent être vérifiés par rapport à lui.
`verification/certificates/check_indexed_induction.py` rejoue un théorème
général de longueur de vecteur indexé et rejette les indices ou preuves
d'induction modifiés. Le vérificateur de référence Lean indépendant consomme le
même certificat sérialisé ; il ne sélectionne pas une règle de preuve à partir
du nom du théorème ou des métadonnées.

`verification/certificates/generate_conservative_refinement.py` construit des
preuves générales closes d'exécution finie et de préservation d'observation.
Elles quantifient sur les types d'état et d'action, les fonctions de transition,
le relèvement et la projection d'action dépendant de l'état. La commutation de
pas est requise à chaque action admissible exécutée. La conclusion préserve les
états visités et les issues distinctes de continuation, d'arrêt et de refus, y
compris les charges utiles terminales et de refus. La préservation
d'observation requiert en outre la commutation d'observation point par point.

Exécutez la vérification d'acceptation depuis la racine du dépôt Verum :

```bash
cargo build --release -p verum_proof --features process --bin verum-proof
(cd verification/external/lean && lake build verum_replay_checker)
python3 verification/certificates/check_conservative_refinement.py \
  --native target/release/verum-proof \
  --lean verification/external/lean/.lake/build/bin/verum_replay_checker \
  --report conservative-refinement-acceptance.json
```

Le lanceur utilise le véritable processus natif borné et le rejeu Lean
indépendant. Les contrôles modifient l'état de continuation, la classification
des issues, les charges utiles, l'admissibilité récursive et les preuves
d'observation tout en conservant l'énoncé formel d'origine. Le rejet doit
atteindre la vérification de preuve ; une erreur de décodage ou un budget de
ressources épuisé ne compte pas comme un contrôle négatif réussi.

Ces preuves sont des lois d'exécution conditionnelles. Elles n'établissent ni
la qualité d'apprentissage, de recherche ou de sélection, ni la disponibilité
universelle d'un état initial relevé, ni l'implémentation par un runtime
particulier des prémisses de transition et de livraison. L'accord avec un
vérificateur de référence indépendant ne constitue pas non plus une preuve de
correction de l'implémentation du vérificateur Rust.

## 6. Exécution locale {#6-running-locally}

Exécutez les commandes depuis la racine du dépôt Verum.
`verification/external/lean/lean-toolchain` sélectionne la version exacte de
Lean ; utilisez cet épinglage pour les vérifications locales et la CI plutôt
que de maintenir une seconde version.


```bash
# Par défaut — exécute le noyau de confiance + l'exécutable Lean, rapporte les verdicts par certificat.
verum audit --differential-lean-checker

# Sortie JSON pour exploitation automatique. La batterie + les verdicts Rust sont
# enregistrés dans target/audit-reports/differential-lean/battery.json ;
# les verdicts Lean et le verdict final vont sur stdout.
verum audit --differential-lean-checker --format json
```

Prérequis :
- Lean 4 via elan : <https://leanprover.github.io/get_started/>
- L'étape de compilation Lake est incrémentale — le premier lancement prend ~30 s, les suivants ~1 s.

## 7. Intégration dans la CI {#7-wiring-in-ci}

La porte fait partie de `verum audit --bundle` (l'audit global).
À ajouter à la matrice GitHub Actions aux côtés du rejeu tri-prouveur :

```yaml
- name: Differential Lean checker
  run: |
    # elan + lake (requis pour les deux portes)
    curl -sSf https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh \
      | sh -s -- -y --default-toolchain "$(cat verification/external/lean/lean-toolchain)"
    source $HOME/.elan/env
    verum audit --differential-lean-checker
```

Mode d'échec en CI : si un certificat diverge, le harnais quitte avec un code
non nul et affiche les identifiants des certificats en désaccord ainsi que les
deux verdicts. La démarche d'investigation est la suivante :

1. Lire `term` et `claimed_type` du certificat dans le fichier JSON de la batterie.
2. Exécuter pas à pas les deux implémentations (le noyau via `cargo test
   -p verum_kernel proof_checker -- --nocapture` ; Lean via la REPL
   `lake env lean` sur `ReferenceChecker.lean`).
3. Le noyau qui produit le *mauvais* verdict selon les règles de typage de
   `docs/research/proof-tree-formalization.md` est celui qui contient le bogue.

## 8. Maintenance {#8-maintenance}

Lors de **l'ajout d'un nouveau certificat** à la batterie :

1. Ajoutez un `BatteryCert` à `load_differential_battery()`. Utilisez un
   identifiant stable pour toute référence future dans la bibliographie de non-régression.
2. Exécutez `verum audit --differential-lean-checker`. Le nouveau certificat
   doit atteindre un accord unanime 24+1 avant la fusion.

Lors de la **découverte d'un désaccord de noyau** (c.-à-d. échec de la porte) :

1. Ajoutez à la batterie un certificat `defect-N-mirror` qui capture la forme
   minimale défaillante.
2. Corrigez le(s) noyau(x). Documentez le défaut dans le registre d'audit
   (`docs/architecture/verum-kernel-audit-2026.md`).
3. Confirmez que le certificat passe à un accord unanime.

## 9. Références croisées {#9-cross-references}

- La portée et les hypothèses des schémas de règles générés sont décrites dans [Vérification par prouveur externe](./external-prover-verification.md).
- [Noyau de confiance](./trusted-kernel.md) — la TCB dont cette porte constitue une couche de contre-expertise différentielle.
- [Surface CLI `verum audit`](../tooling/cli.md#kernel-soundness-band-13-gates)
  — tableau complet des options d'audit.
