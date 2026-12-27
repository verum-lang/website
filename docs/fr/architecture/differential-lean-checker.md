---
sidebar_position: 11
title: Vérificateur différentiel Lean
description: "Porte de concordance certificat par certificat entre le noyau de confiance de Verum et un exécutable Lean indépendant (verum_replay_checker). Une batterie canonique de 24 certificats est exécutée sur les deux ; les verdicts par certificat doivent concorder. Là où le rejeu tri-prouveur vérifie la forme métathéorique de l’export de sûreté, cette porte vérifie le noyau opérationnel — mêmes jugements d’acceptation et de rejet qu’une réimplémentation."
locale: "fr"
canonicalId: "architecture/differential-lean-checker"
canonicalSha256: "2e7fe02fbe49530e"
slug: "/fr/docs/architecture/differential-lean-checker"
---

# Vérificateur différentiel Lean {#differential-lean-checker}

> Statut : porte CI structurante. La batterie canonique de 24 certificats
> est exécutée via le noyau de confiance et le `ReferenceChecker` Lean à
> chaque version ; tout désaccord de verdict certificat par certificat fait échouer l’audit.

## Démarrage rapide {#quick-start}

Exécutez une loi d’associativité bornée que des vérificateurs de preuves indépendants vérifient de manière identique en parallèle de son contrôle à l’exécution :

```verum
/// Arithmetic symmetry law checked uniformly across independent kernel backends.
theorem add_assoc_bounded(a: Int, b: Int, c: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000 && c >= 0 && c <= 1000
    ensures (a + b) + c == a + (b + c)
{
    proof by auto
}

fn main() {
    let lhs = (11 + 22) + 33;
    let rhs = 11 + (22 + 33);
    assert_eq(lhs, rhs);
    print(f"differential-lean add_assoc verified: {lhs} == {rhs}");
}
```

## 1. Pourquoi cette porte existe {#1-why-this-gate-exists}

L’audit de schéma vérifie l’inventaire des règles déclarées et exporte des
jugements de typage abstraits. Lean et Coq peuvent rejouer les schémas de
règles pris en charge. Isabelle vérifie le fragment structurel. Agda enregistre
l’inventaire.
[Vérification par prouveurs externes](./external-prover-verification.md)

Le vérificateur différentiel vérifie si le vérificateur natif et son
homologue Lean acceptent ou rejettent le même certificat.

Un bogue dans l’un ou l’autre noyau qui ne se manifeste pas par une divergence
de forme métathéorique — un décalage de de Bruijn erroné, un cas êta manqué,
une substitution incorrecte, une erreur de borne dans l’arithmétique des univers —
est exactement le type de bogue que le vérificateur de métathéorie ne peut pas
détecter. Le correctif structurant consiste à **exécuter le même certificat
dans les deux implémentations et à comparer les verdicts**.

C’est le rôle de `--differential-lean-checker`. Voir le
[§5](#5-bug-class-this-gate-is-designed-to-catch) pour la classe de bogues
représentative que ce modèle de conception met en évidence.

## 2. Les deux noyaux {#2-the-two-kernels}

| Noyau | Implémentation |
|-------|----------------|
| **Noyau de confiance** | Le vérificateur de types bidirectionnel du noyau sur un calcul `Term` de de Bruijn. L’autorité de verdict. |
| **Référence Lean** | Réimplémentation indépendante en Lean 4 (`verification/external/lean/VerumExternalReplay/ReferenceChecker.lean`) sur un TAD `Term` structurellement identique. Reproduit les quatre invariants durcis du noyau : complétude η, garde de débordement d’univers, plafond de carburant WHNF et validation du type revendiqué. |

Les deux implémentations ont été rédigées séparément à partir de la même
spécification des règles de typage (`crates/verum_kernel/src/proof_tree.rs` et
`crates/verum_proof/src/proof_checker.rs`) — elles ne sont censées
diverger que lorsqu’une d’elles contient un bogue.

## 3. La batterie canonique de 24 certificats {#3-the-24-cert-canonical-battery}

La batterie
(`canonical_battery()` dans `crates/verum_kernel/src/canonical_battery.rs`)
est conçue manuellement pour solliciter chaque chemin critique du noyau et
réside dans le crate du noyau en tant que source de vérité unique : les mêmes
24 certificats passent par cette porte (inter-langage Rust↔Lean) **et**
par la porte N-noyaux en processus
([vérification différentielle à trois noyaux](./three-kernel-differential.md)).
La modification de la batterie s’effectue à un seul endroit ; les deux portes
intègrent automatiquement la nouvelle couverture.

### Certificats du chemin d’acceptation (15 certificats — les deux noyaux doivent accepter) {#accept-path-certificates-15-certs-both-kernels-must-accept}

| ID du certificat | Terme | Type revendiqué | Règles du noyau exercées |
|---|---|---|---|
| `univ-0-in-1` | `Universe(0)` | `Universe(1)` | T-Univ au plus bas univers |
| `univ-5-in-6` | `Universe(5)` | `Universe(6)` | T-Univ à mi-tour |
| `id-at-univ0` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | T-Lam-Intro + T-Var à `U(0)` |
| `id-at-univ3` | `λ(_:U(3)). 0` | `Π(_:U(3)). U(3)` | T-Lam-Intro + T-Var à `U(3)` |
| `poly-id-shape` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | Identité polymorphe (profondeur 2) |
| `pi-univ-univ` | `Π(_:U(0)). U(0)` | `Universe(1)` | T-Pi-Form |
| `pi-takes-max` | `Π(_:U(2)). U(5)` | `Universe(6)` | T-Pi-Form (`max` du domaine/codomaine) |
| `defect-2-univ-max-minus-one-ok` | `Universe(u32::MAX - 1)` | `Universe(u32::MAX)` | Limite supérieure de la tour d’univers |
| `const-fn` | `λ(_:U(0)). λ(_:U(0)). 1` | `Π(_:U(0)). Π(_:U(0)). U(0)` | T-Lam-Intro + recherche de lieur externe |
| `high-pi` | `Π(_:U(2)). U(7)` | `Universe(8)` | T-Pi-Form à un univers supérieur |
| `id-arrow` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | Flèche identité à `U(0)` |
| `deep-var` | `λ(A:U(0)). λ(_:A). λ(x:A). x` | `Π(A:U(0)). Π(_:A). Π(_:A). A` | Recherche de lieur profond (profondeur 3) |
| `eta-via-id-application` | `λ(x:U(0)). (λ(y:U(0)). y) x` | `Π(_:U(0)). U(0)` | T-Conv par réduction β/η |
| `nested-pi` | `Π(_:U(0)). Π(_:U(0)). U(0)` | `Universe(1)` | T-Pi-Form imbriqué (profondeur 2) |
| `nested-lam-correct` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | T-Lam-Intro imbriqué (profondeur 2) |

### Certificats du chemin de rejet (9 certificats — les deux noyaux doivent rejeter) {#reject-path-certificates-9-certs-both-kernels-must-reject}

| ID du certificat | Terme | Type revendiqué | Raison du rejet |
|---|---|---|---|
| `univ-mismatch` | `Universe(0)` | `Universe(2)` | T-Univ violée (saute un niveau d’univers) |
| `var0-empty-ctx-fails` | `Var(0)` | `Universe(0)` | T-Var variable libre dans un contexte vide |
| `id-at-univ0-wrong-claim` | `λ(_:U(0)). 0` | `Universe(0)` | Non-concordance T-Conv (fonction revendiquée comme `U(0)`) |
| `app-domain-mismatch` | `(λ(_:U(0)). 0) U(5)` | `Universe(0)` | Non-concordance de domaine T-App-Elim (`U(5)` vs `U(0)`) |
| `app-non-function` | `U(0) U(0)` | `Universe(0)` | T-App-Elim appliqué à une non-fonction |
| `defect-2-univ-max-overflows` | `Universe(u32::MAX)` | `Universe(0)` | Le successeur exact d’univers ne doit jamais boucler à `0` |
| `defect-4-claimed-is-value` | `λ(_:U(0)). 0` | `λ(_:U(0)). 0` | Validation de `claimed_type` : doit lui-même être un type |
| `nested-app-domain-mismatch` | `(λ(_:U(0)). 0) ((λ(_:U(0)). 0) U(0))` | `Universe(0)` | Non-concordance de domaine T-App-Elim imbriquée |
| `id-claimed-as-universe` | `λ(_:U(0)). 0` | `Universe(1)` | Non-concordance T-Conv (fonction revendiquée comme `U(1)`) |

Total : 24 certificats (15 acceptations + 9 rejets). La batterie est fermée sous
régression — tout nouveau défaut découvert contre le noyau ajoute une entrée de
régression dans `canonical_battery()`.

## 4. Le protocole {#4-the-protocol}

```
    ┌──────────────────────────────────────────────────────────┐
    │   verum audit --differential-lean-checker                │
    └────────────────────┬─────────────────────────────────────┘
                         │
                         ▼
        ┌──────────────────────────────────┐
        │  canonical_battery()             │
        │  → 24 entrées CanonicalCert      │
        └────────────────────┬─────────────┘
                             │
            ┌────────────────┴────────────────┐
            │                                 │
            ▼                                 ▼
  ┌────────────────────┐           ┌────────────────────┐
  │ Noyau de confiance │           │ Sérialiser batterie│
  │                    │           │ → fichier JSON     │
  │ Certificate::      │           └─────────┬──────────┘
  │ verify(cert)       │                     │
  │ pour chaque cert   │                     ▼
  │                    │           ┌────────────────────┐
  │ → Vec<Verdict>     │           │ lake build         │
  └─────────┬──────────┘           │ verum_replay_      │
            │                      │ checker (exe Lean) │
            │                      └─────────┬──────────┘
            │                                │
            │                                ▼
            │                      ┌────────────────────┐
            │                      │ Exécuter exe Lean  │
            │                      │ .lake/build/bin/   │
            │                      │ verum_replay_      │
            │                      │ checker <json>     │
            │                      │ → verdicts JSON    │
            │                      └─────────┬──────────┘
            │                                │
            └───────────────┬────────────────┘
                            ▼
                 ┌──────────────────────┐
                 │ Contrôle croisé      │
                 │ parité du champ ok   │
                 │ cert par cert        │
                 └──────────┬───────────┘
                            │
                            ▼
               ┌──────────────────────────┐
               │ Total : 24, Accords :    │
               │ 24, Désaccords : 0       │
               └──────────────────────────┘
```

L’exécutable Lean (`verum_replay_checker`) est une cible Lake
définie dans `verification/external/lean/lakefile.toml`. Le harnais
d’audit Rust (`load_differential_battery()` dans
`crates/verum_cli/src/commands/audit.rs`) le compile à la demande (mis en cache
après la première compilation), puis l’invoque avec le chemin JSON de la
batterie comme premier argument en ligne de commande. La sortie est lue depuis
stdout, analysée, et comparée aux verdicts Rust.

Les verdicts sont comparés uniquement via le champ `ok : Bool` — les étiquettes
d’erreur sont conservées à des fins de diagnostic, mais il n’est **pas** requis
qu’elles correspondent entre les implémentations (des catégories d’erreurs
différentes relèvent d’un choix d’implémentation, non d’une garantie de correction).

## 5. Classe de bogues que cette porte est conçue pour détecter {#5-bug-class-this-gate-is-designed-to-catch}

Le modèle différentiel détecte les divergences algorithmiques visibles
uniquement lorsque deux noyaux structurellement différents divergent sur une
même entrée. Un cas représentatif dans la batterie de régression : la limite
supérieure de la tour d’univers. Lorsque le vérificateur de certificats du noyau
infère la sorte de `claimed_type`, un `Universe(u32::MAX)` déclenche
`UniverseOverflow` sur son successeur — même si le `claimed_type` *est* un
type valide au sommet de la tour d’univers. Le type `Nat` de Lean est non borné,
si bien qu’une implémentation Lean naïve accepte le certificat tandis que le
noyau de confiance le rejette correctement.

La résolution dans Verum : la vérification de certificat traite
`UniverseOverflow` issu de l’étape de vérification de sorte comme « `claimed_type`
réside au sommet de la tour d’univers — reste un type ». La vérification
ultérieure d’égalité définitionnelle entre le type inféré et le type revendiqué
intercepte en aval toute véritable non-concordance de type. Le certificat limite
(`defect-2-univ-max-minus-one-ok`) fait partie de façon permanente de la
batterie de régression.

## Certificats de trace généraux {#general-trace-certificates}

Le vérificateur portable prend en charge les déclarations complètes de types
de données du premier ordre, les constructeurs possédés, les champs de
constructeurs dépendants, les familles indexées, l’induction dépendante et les
définitions locales vérifiées. Les domaines d’indices forment un télescope
dépendant ; les indices de résultat des constructeurs et les indices des champs
récursifs doivent être vérifiés par rapport à celui-ci.
`verification/certificates/check_indexed_induction.py` rejoue un théorème général
de longueur de vecteur indexé et rejette les indices modifiés ou les preuves
d’induction altérées. Le vérificateur de référence Lean indépendant consomme le
même certificat sérialisé ; il ne sélectionne pas de règle de preuve à partir du
nom du théorème ou des métadonnées.

`verification/certificates/generate_conservative_refinement.py` construit des
preuves générales closes d’exécution finie et de préservation d’observation.
Elles quantifient sur les types d’états et d’actions, les fonctions de
transition, le relèvement d’actions dépendant de l’état et la projection. La
commutation de pas est requise pour chaque action admissible exécutée. La
conclusion préserve les états visités ainsi que les issues distinctes de
continuation, d’arrêt et de refus, y compris les charges utiles terminales et de
refus. La préservation d’observation exige en outre la commutation ponctuelle de
l’observation.

Exécutez le test d’acceptation depuis la racine du dépôt Verum :

```bash
cargo build --release -p verum_proof --features process --bin verum-proof
(cd verification/external/lean && lake build verum_replay_checker)
python3 verification/certificates/check_conservative_refinement.py \
  --native target/release/verum-proof \
  --lean verification/external/lean/.lake/build/bin/verum_replay_checker \
  --report conservative-refinement-acceptance.json
```

L’exécuteur utilise le véritable processus natif borné et le rejeu Lean
indépendant. Les contrôles modifient l’état de continuation, la classification
des issues, les charges utiles, l’admissibilité récursive et les preuves
d’observation tout en conservant l’énoncé formel d’origine. Le rejet doit
atteindre la vérification de preuve ; une erreur de décodage ou un budget de
ressources épuisé ne compte pas comme un contrôle négatif réussi.

Ces preuves sont des lois d’exécution conditionnelles. Elles n’établissent pas
la qualité de l’apprentissage, de la recherche ou de la sélection, la
disponibilité universelle d’un état relevé initial, ni l’implémentation par un
environnement d’exécution particulier des prémisses de transition et de livraison.
La concordance avec un vérificateur de référence indépendant ne constitue pas non
plus une preuve de correction de l’implémentation du vérificateur Rust.

## 6. Exécution locale {#6-running-locally}

Exécutez les commandes depuis la racine du dépôt Verum.
`verification/external/lean/lean-toolchain` sélectionne la version exacte de Lean ;
utilisez cette version épinglée pour les vérifications locales et la CI plutôt
que de maintenir une seconde version.


```bash
# Par défaut — exécute le noyau de confiance + l’exécutable Lean, rapporte les verdicts par certificat.
verum audit --differential-lean-checker

# Sortie JSON pour exploitation automatique. La batterie + les verdicts Rust
# sont enregistrés dans target/audit-reports/differential-lean/battery.json ;
# les verdicts Lean et le verdict final sont écrits sur stdout.
verum audit --differential-lean-checker --format json
```

Prérequis :
- Lean 4 via elan : <https://leanprover.github.io/get_started/>
- L’étape de compilation Lake est incrémentale : la compilation initiale compile
  `verum_replay_checker`, et les exécutions suivantes réutilisent le binaire en cache.

## 7. Intégration dans la CI {#7-wiring-in-ci}

La porte fait partie de `verum audit --bundle` (l’audit global).
Ajoutez-la à la matrice GitHub Actions aux côtés du rejeu tri-prouveur :

```yaml
- name: Differential Lean checker
  run: |
    # elan + lake (requis pour les deux portes)
    curl -sSf https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh \
      | sh -s -- -y --default-toolchain "$(cat verification/external/lean/lean-toolchain)"
    source $HOME/.elan/env
    verum audit --differential-lean-checker
```

Mode d’échec en CI : si un certificat diverge, le harnais quitte avec un code
non nul et affiche les ID des certificats en désaccord accompagnés des deux
verdicts. La démarche d’investigation de débogage est la suivante :

1. Lire le `term` et le `claimed_type` du certificat dans le fichier JSON de la
   batterie.
2. Exécuter pas à pas les deux implémentations (le vérificateur natif via
   `cargo test -p verum_proof` et `cargo test -p verum_kernel canonical_battery
   -- --nocapture` ; Lean via `lake env lean` sur `ReferenceChecker.lean`).
3. Le noyau qui produit le *mauvais* verdict selon les règles de typage dans
   `crates/verum_kernel/src/proof_tree.rs` et
   `crates/verum_proof/src/proof_checker.rs` est celui qui contient le bogue.

## 8. Maintenance {#8-maintenance}

Lors de l’**ajout d’un nouveau certificat** à la batterie :

1. Ajouter une entrée `CanonicalCert::accept(...)` ou `CanonicalCert::reject(...)`
   à `canonical_battery()` dans
   `crates/verum_kernel/src/canonical_battery.rs`. Utilisez un ID en kebab-case
   stable pour les futures références de régression ; `load_differential_battery()`
   dans `crates/verum_cli/src/commands/audit.rs` projette directement à partir de
   cette source de vérité unique.
2. Exécuter `verum audit --differential-lean-checker` et
   `verum audit --differential-kernel`. La batterie mise à jour doit atteindre
   un accord unanime avant la fusion.

Lors de la **découverte d’un désaccord entre noyaux** (c.-à-d. que la porte a échoué) :

1. Ajouter un certificat de régression minimal défaillant à `canonical_battery()`.
2. Corriger le ou les noyaux défaillants et documenter la classe de défauts dans
   les commentaires de la batterie canonique et les tests unitaires du noyau.
3. Confirmer que le certificat passe à un accord unanime sur tous les vérificateurs.

## 9. Références croisées {#9-cross-references}

- La portée et les hypothèses des schémas de règles générés sont décrites dans [Vérification par prouveurs externes](./external-prover-verification.md).
- [Noyau de confiance](./trusted-kernel.md) — la TCB sur laquelle cette porte
  apporte une couche de contre-expertise différentielle.
- [Surface CLI de `verum audit`](../tooling/cli.md#kernel-soundness-band-13-gates)
  — tableau complet des options d’audit.
