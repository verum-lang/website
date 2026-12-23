---
sidebar_position: 13
title: "Flux de travail CLI"
description: "Documentation Verum : Flux de travail CLI."
locale: "fr"
canonicalId: "verification/cli-workflow"
canonicalSha256: "a73a2b4987d92038"
slug: "/fr/docs/verification/cli-workflow"
---

# Flux de travail CLI {#cli-workflow}

> Chaque capacité de vérification documentée dans cette section est
> accessible depuis la ligne de commande. Cette page constitue la
> référence unique : chaque drapeau, chaque sous-commande et chaque
> interaction entre eux.

Si vous découvrez la CLI de Verum, lisez d'abord
[Outillage → CLI](../tooling/cli.md) pour obtenir une vue d'ensemble des
commandes. Cette page suppose que vous savez exécuter `verum` et se
concentre sur le **sous-ensemble dédié à la vérification**.

---

## 1. Aperçu des commandes {#1-command-overview}

Les points d'entrée CLI qui concernent la vérification :

| Commande           | Rôle                                                           | Couverte ici ? |
|-------------------|----------------------------------------------------------------|---------------|
| `verum check`     | Vérification de types uniquement (sans génération de code, vérification optionnelle des raffinements). | §2 |
| `verum verify`    | Vérification complète ; la commande phare.                    | §3, §4        |
| `verum analyze`   | Suite d'analyses statiques (échappement, contextes, couverture des raffinements). | §5 |
| `verum smt-stats` | Extraction de télémétrie depuis le cache des statistiques de session. | §6 |
| `verum smt-info`  | Rapport de liaison / version / capacités du moteur SMT.        | §7            |
| `verum audit`     | Énumération de la frontière de confiance (axiomes de cadre, admits, règles du noyau). | §8 |
| `verum extract`   | Extraction de programmes Curry-Howard depuis des preuves constructives vers Verum/OCaml/Lean/Coq. | [Extraction de programmes](./program-extraction.md) |
| `verum export`    | Export de certificats de preuve vers des prouveurs externes (Lean / Coq / Dedukti / Metamath). | [Export de preuves](./proof-export.md) |

Chaque drapeau, sous-commande et format de sortie décrit dans ce
document fait partie de la surface CLI effectivement livrée.

---

## 2. `verum check` — vérification de types avec raffinement optionnel {#2-verum-check-type-check-with-optional-refinement}

```bash
verum check [FILE] [OPTIONS]
```

### Drapeaux {#flags}

| Drapeau           | Par défaut | Effet                                                                     |
|-------------------|------------|---------------------------------------------------------------------------|
| `--workspace`     | inactif    | Vérifier chaque cog de l’espace de travail.                               |
| `--parse-only`    | inactif    | Analyser la syntaxe sans exécuter la vérification des types.              |
| `--no-refinement` | inactif    | Désactiver la vérification par raffinement (outrepasse `[types].refinement`). |
| `--verbose`       | inactif    | Afficher les temps par module et les détails de diagnostic.               |

`verum check` n’accepte ni `--strict` ni `--no-stdlib` ; utilisez `verum verify` pour exécuter le pipeline complet de vérification.

### Codes de sortie {#exit-codes}

| Code | Signification                  |
|------|--------------------------------|
| 0    | Vérification des types réussie. |
| 1    | Erreur de syntaxe ou de type.  |

`check` est nettement plus rapide que `verify` car il contourne le pipeline
complet de vérification formelle. Utilisez-le dans les boucles rapides de CI
et lancez `verum verify` pour décharger les obligations de preuve.

---

## 3. `verum verify` — vérification phare {#3-verum-verify-flagship-verification}

```bash
verum verify [FILE] [OPTIONS]
```

Indiquez un seul fichier source avec `FILE` ou omettez cet argument pour vérifier le projet du répertoire courant.

### Drapeaux de mode (couche 1 : `VerificationLevel`) {#mode-flags-layer-1-verificationlevel}

| Drapeau               | Correspond à           | Signification                                                |
|-----------------------|------------------------|---------------------------------------------------------------|
| `--mode runtime`      | `Runtime`              | Pas de SMT ; compile des assertions à l'exécution. (`check` est généralement préférable.) |
| `--mode static`       | `Static` (défaut)      | SMT ; échoue la compilation sur les obligations non prouvables. |
| `--mode proof`        | `Proof`                | SMT + rejeu par le noyau ; émet des certificats dans `target/proofs/`. |
| `--mode cubical`      | règles noyau cubiques  | Active les règles noyau HComp / Transp / Glue / PathTy pour le raisonnement sur les types de chemins. |
| `--mode dependent`    | tactiques Π/Σ          | Active les tactiques de types dépendants sur les types Π / Σ / inductifs. |

### Drapeaux de stratégie (couche 2 : `VerifyStrategy`) {#strategy-flags-layer-2-verifystrategy}

:::caution{title="`verum verify` n’expose pas d’option `--strategy`"}
`verum verify` sélectionne le comportement de vérification via `--mode` (`runtime` / `static` / `proof` / `cubical` / `dependent`), `--solver`, `--timeout`, `--budget` et `--ladder` (passer `--strategy` échoue avec une erreur d’argument inattendu). Les stratégies ci-dessous se choisissent par déclaration à l’aide d’attributs `@verify(...)` ou via `verum build --verify <STRATEGY>`.
:::

| Attribut | Correspond à           | Délai   | Extras                              |
|-------------------------------|------------------------|---------|-------------------------------------|
| `@verify(fast)`             | `Fast`                 | 3 s     | Encodage statique uniquement.       |
| `@verify(static)` (défaut)  | `Static`               | 30 s    | Appel unique au solveur.            |
| `@verify(formal)`           | `Formal`               | 60 s    | Bibliothèque complète de tactiques. |
| `@verify(thorough)`         | `Thorough`             | 300 s   | Course en portefeuille entre adaptateurs de solveurs. |
| `@verify(certified)`        | `Certified`            | 300 s   | Portefeuille + rejeu par le noyau + validation croisée. |
| `@verify(synthesize)`       | `Synthesize`           | 600 s   | Synthèse de corps SyGuS (nécessite `synth-fun` dans l'obligation). |

### Sélection du solveur {#solver-selection}

| Drapeau             | Signification                                               |
|---------------------|-------------------------------------------------------------|
| `--solver auto`     | Le routeur de capacités décide (par défaut).                |
| `--solver portfolio`| Course parallèle entre stratégies de vérification, le premier `unsat` l'emporte. |
| `--solver capability`| Invocation explicite du routeur de capacités (diagnostic). |

### Délai et budget {#timeout-and-budget}

| Drapeau                  | Signification                                                |
|--------------------------|---------------------------------------------------------------|
| `--timeout 60`           | Délai maximal par obligation (secondes). Remplace le défaut de la stratégie. |
| `--budget 5m`            | Fixe le budget du projet (`120s`, `2m`, `1h` ou un nombre de secondes). Avec `FILE`, la commande signale que ce budget sera ignoré. |

Exécutez `verum verify --budget 5m` dans le répertoire du projet. Une requête en cours peut se terminer après épuisement du budget. Utilisez `--timeout` pour limiter la durée de chaque requête.

### Contre-exemples {#counterexamples}

Voir aussi [Contre-exemples](./counterexamples.md). La production de contre-exemples s’exécute automatiquement sur les obligations de vérification en échec et se configure sous `[verify]` dans `verum.toml`. `verum verify` n’expose pas d’options CLI distinctes `--counterexample` ni `--minimize-timeout` ; utilisez `--dump-smt <DIR>` ou `--solver-protocol` pour inspecter les requêtes brutes du solveur.

### Profilage {#profiling}

| Drapeau               | Signification                                                                  |
|-----------------------|--------------------------------------------------------------------------------|
| `--profile`           | Affiche la durée de l’analyse, de la préparation des preuves et de la vérification. |
| `--show-cost`         | Émet le coût de taxonomie de théorie par obligation. (Singulier — `--show-costs` est rejeté.) |
| `--profile-obligation` | Active `--profile` et affiche jusqu’à dix des vérifications les plus lentes, y compris celles qui ont échoué. |
| `--export PATH` | Active `--profile` et enregistre un rapport JSON. Pour un seul fichier, utilisez `verum verify src/main.vr --export report.json`. |

### Export {#export}

| Drapeau                           | Signification                                            |
|-----------------------------------|----------------------------------------------------------|
| `verum export --to lean -o PATH`  | Certificats Lean 4 contenant uniquement les énoncés (`axiom` / `theorem … := sorry`). |
| `verum export --to coq -o PATH`   | Certificats Coq contenant uniquement les énoncés (`Axiom` / `Theorem … Admitted.`). |
| `verum export --to dedukti -o PATH` | Énoncés au format d'échange neutre `name : type.`.     |
| `verum export --to metamath -o PATH` | Squelette Metamath `$a` / `$p … $= ? $.`.              |
| `verum export-proofs --to FMT`    | Alias de `verum export --to FMT`.                        |

La re-vérification inter-outils s'exécute chaque semaine via le flux de
travail GitHub Actions `cert-interop.yml` — exporte les quatre formats,
les passe dans `lean4` / `coqc` / `dkcheck` / `mmverify.py`, et publie
un résumé matriciel en Markdown.

### Comparaison et modes interactifs {#comparison-and-interactive-modes}

| Drapeau             | Signification                                               |
|---------------------|-------------------------------------------------------------|
| `--compare-modes`   | Exécute Fast/Static/Formal/Thorough côte à côte ; signale les écarts. |
| `--interactive`     | Ouvre le REPL après le premier échec ; utilisez `help` pour les commandes. |

### Répartition en échelle (`--ladder`) {#ladder-dispatch-ladder}

Achemine chaque annotation `@verify(strategy)` du projet via le
répartiteur typé à 13 stratégies en échelle
(`verum_verification::ladder_dispatch::DefaultLadderDispatcher`).

| Drapeau | Signification |
|---|---|
| `--ladder` | Court-circuite la vérification standard et émet les verdicts en échelle par théorème. |
| `--ladder-format plain\|json` | Format de sortie (`plain` par défaut). |

Verdicts par théorème :

- **Closed** — accepté par le noyau à la stratégie demandée.
- **Open** — rejeté par le noyau ; cite une raison d'échec concrète.
- **DispatchPending** — la stratégie est annotée mais le répartiteur V0
  ne dispose pas encore de moteur (informatif ; sortie non fatale).
- **Timeout** — la stratégie a dépassé son budget temps (échec strict).

Le code de sortie n'est non nul qu'en cas de Open / Timeout —
DispatchPending est attendu pour les 11 stratégies encore en montée en
charge dans le cadre actuel (Fast, Formal, Proof, Thorough, Reliable,
Certified, CoherentStatic, CoherentRuntime, Coherent, ComplexityTyped,
Synthesize). V0 n'implémente que Runtime + Static de bout en bout ; le
contrat d'acquittement typé est ce que l'échelle vous apporte aujourd'hui.

Sortie brute :

```
Ladder dispatch — per-theorem @verify(strategy) verdicts

  Theorem / lemma / corollary       Strategy            Verdict             Detail
  ─────────────────────────────────  ──────────────────  ──────────────────  ────────────────────
  ring_add_comm                      formal              dispatch_pending    V1: portfolio SMT
  cbgr_check_runtime                 runtime             closed              runtime-assertion: cbgr_check_runtime (CBGR check fires at call site) (0ms)

  Verdict totals:
    closed              2
    open                0
    dispatch_pending    8
    timeout             0
    total              10

  Files: 14 scanned, 14 parsed, 0 skipped
```

Forme JSON :

```json
{
  "schema_version": 1,
  "theorem_count": 10,
  "totals": { "closed": 2, "open": 0, "dispatch_pending": 8, "timeout": 0 },
  "files": { "scanned": 14, "parsed": 14, "skipped": 0 },
  "theorems": [
    { "kind": "theorem", "name": "ring_add_comm",
      "file": "src/algebra.vr", "strategy": "formal",
      "verdict": "dispatch_pending",
      "detail": "V1: portfolio SMT via verum_smt::backend_switcher" }
  ]
}
```

L'invariant de ν-monotonie (le long de l'épine dorsale monotone, les
stratégies `Implemented` forment un segment initial clos vers le bas)
est appliqué au moment de l'audit via
`verum_verification::ladder_dispatch::verify_monotonicity`.

### Vérification incrémentale par cache de clôture (`--closure-cache`) {#closure-cache-incremental-verification-closure-cache}

Cache de verdicts par théorème. Les preuves de théorèmes dont le hash de
clôture + le verdict Ok sont déjà en cache sont ignorées sans invoquer
de re-vérification SMT/noyau.

| Drapeau | Signification |
|---|---|
| `--closure-cache` | Active le cache (désactivé par défaut). |
| `--closure-cache-root PATH` | Remplace le chemin par défaut `<input.parent>/target/.verum_cache/closure-hashes/`. Implique `--closure-cache`. |

La ligne de résumé de l'exécution de `verify` inclut la télémétrie
succès/échecs du cache :

```
Theorem verification: 142/142 verified, 0 failed, 0 axioms (search: 142 attempts, 142 hits)
Closure cache: 138 hit(s), 4 miss(es), 97.2% hit-ratio
```

La clé de cache inclut `verum_kernel::VVA_VERSION` — toute modification
d'une règle du noyau invalide TOUTES les entrées en cache sans
condition. Voir **[Outillage → Cache incrémental](/fr/docs/tooling/incremental-cache)**
pour la référence complète (organisation du stockage, schéma JSON,
schémas CI distribués, surface des traits).

### Drapeaux de débogage {#debug-flags}

| Drapeau                    | Signification                                                     |
|----------------------------|-------------------------------------------------------------------|
| `--dump-smt DIR`           | Enregistre chaque requête solveur sous `DIR/<prefix>-<NNNNN>.smt2`. |
| `--check-smt-formula FILE` | Re-vérifie un fichier SMT-LIB 2 brut via le solveur courant — court-circuite le pipeline Verum. |
| `--solver-protocol`        | Affiche en continu les commandes solveur préfixées `[→]`/`[←]` + les verdicts sur stderr. |
| `--lsp-mode`               | Émet un diagnostic JSON par ligne sur stdout (consommable par LSP). |
| `--profile-obligation`     | Ventilation des temps par obligation sous le rapport de profil principal. |
| `--diff GIT_REF`           | Restreint la vérification aux fichiers `.vr` modifiés depuis `GIT_REF`. |
| `--interactive-tactic`     | Ouvre une console de tactiques par but au lieu du REPL programme entier. |
| `--verify-profile NAME`    | Applique un bloc `[verify.profiles.<name>]` issu de `verum.toml`. |
| `--smt-proof-preference`   | Format de certificat de preuve privilégié (`verum-native \| canonical \| alethe` ; par défaut `verum-native`). |

Les trois drapeaux de débogage SMT communiquent avec des canaux latéraux
par variables d'environnement (`VERUM_DUMP_SMT_DIR`,
`VERUM_SOLVER_PROTOCOL`) que les moteurs de solveur consomment à leurs
frontières `assert` / `check_sat`. `VERUM_LSP_MODE=1` est l'équivalent
en variable d'environnement de `--lsp-mode` pour les appelants hors CLI.

### Codes de sortie {#exit-codes-1}

| Code | Signification                                                            |
|------|---------------------------------------------------------------------------|
| 0    | Toutes les obligations ont été déchargées (ou tous les échecs ont basculé en douceur à l'exécution, si configuré). |
| 1    | Erreur de type.                                                          |
| 2    | Au moins une obligation a échoué (politique de niveau erreur).           |
| 3    | Budget dépassé.                                                          |
| 4    | Plantage du solveur / moteur indisponible.                               |

---

## 4. Invocations typiques {#4-typical-invocations}

### 4.1 Boucle rapide CI {#4-1-ci-fast-loop}

```bash
verum check
```

Vérification de types uniquement, invocation du SMT seulement pour les
raffinements, délai de 3 s chacun.

### 4.2 Preuve complète pré-commit {#4-2-pre-commit-full-proof}

```bash
verum verify src/main.vr --timeout 60 --profile-obligation --export verify-ci.json
```

Choisissez un chemin distinct pour le rapport. La commande peut écrire le JSON même si une preuve échoue. Vérifiez le code de sortie et le champ `status` de chaque résultat.

### 4.3 Certification de niveau publication {#4-3-release-grade-certification}

```bash
verum verify --mode proof \
             --budget 30m \
             --profile --show-cost
verum export-proofs --to lean --output target/lean/export.lean
```

Rejeu complet par le noyau, course en portefeuille, validation croisée,
certificats écrits pour archivage. Plafonné par budget.

### 4.4 Débogage ciblé {#4-4-targeted-debug}

```bash
verum verify --mode static \
             core/math/arith.vr::safe_div \
             --interactive
```

Obligation unique, détail maximal, bascule dans l'explorateur interactif
en cas d'échec.

### 4.5 Audit de migration {#4-5-migration-audit}

```bash
verum verify --compare-modes core/
```

Pour chaque obligation de `core/`, exécute Fast / Static / Formal /
Thorough et signale les écarts de temps — utile pour décider à quel
niveau fixer un fichier donné.

---

## 5. `verum analyze` — suite d'analyses statiques {#5-verum-analyze-static-analysis-suite}

```bash
verum analyze [OPTIONS]
```

Séparé du chemin de vérification SMT ; ces contrôles s'exécutent sur
l'AST typé et le graphe d'accessibilité CBGR.

| Drapeau           | Défaut  | Effet                                                      |
|-------------------|---------|-------------------------------------------------------------|
| `--escape`        | on      | Analyse d'échappement pour la promotion de niveau CBGR.    |
| `--context`       | on      | Utilisation du système de contextes (`using [...]` manquant, ctx inutilisé). |
| `--refinement`    | on      | Couverture des raffinements (« quelles fonctions ont des raffinements, lesquelles n'en ont pas »). |
| `--all`           | off     | Active toutes les sous-analyses.                           |

`verum analyze` n’accepte ni `--lifetime` ni `--json`.

`analyze` complète `verify`. `verify` prouve ce que vous avez écrit ;
`analyze` signale ce que vous pourriez écrire pour obtenir de meilleures
garanties.

---

## 6. `verum smt-stats` — télémétrie {#6-verum-smt-stats-telemetry}

```bash
verum smt-stats [OPTIONS]
```

Lit depuis le cache des statistiques de session dans
`target/smt_stats.json`. Utile après une exécution CI pour voir où le
temps a été passé.

| Drapeau    | Effet                                              |
|------------|----------------------------------------------------|
| `--json`   | Sortie JSON.                                       |
| `--reset`  | Vide le cache.                                     |

`verum smt-stats` affiche directement le résumé de session (avec `--json` et `--reset` en option) et n’accepte ni `--top` ni `--by-theory`.

Exemple de sortie :

```text
SMT statistics — session 2026-04-24 11:32:17
Total obligations: 4,821
Total time:        18m 42s
Cache hits:        2,314  (48%)

By theory:
    LIA                   1,822   avg 11 ms
    nonlinear arith         412   avg 187 ms
    strings                  83   avg 402 ms
    bitvector               301   avg 9 ms
    arrays + LIA            645   avg 24 ms
    quantifiers (FMF)        89   avg 1,201 ms
    mixed theories          152   avg 88 ms

By strategy lane:
    primary engine      3,945  (82%)   avg 18 ms
    fallback engine       612  (13%)   avg 142 ms
    portfolio             264   (5%)   avg 98 ms

Top 5 slowest:
    1. core/math/real.vr::integral_convergence     12,400 ms
    2. core/math/linalg.vr::eigen_decomp             8,920 ms
    3. ...
```

---

## 7. `verum smt-info` — diagnostics du moteur {#7-verum-smt-info-backend-diagnostics}

```bash
verum smt-info [OPTIONS]
```

Affiche les versions de solveurs liées, les théories disponibles, les
tactiques et la configuration de compilation.

| Drapeau   | Effet         |
|-----------|---------------|
| `--json`  | Sortie JSON.  |

Utilisez-la lors du signalement de bogues — la version du solveur est
l'élément de contexte le plus important.

---

## 8. `verum audit` — énumération de la frontière de confiance {#8-verum-audit-trusted-boundary-enumeration}

```bash
verum audit [OPTIONS]
```

| Drapeau                     | Effet                                                     |
|-----------------------------|-----------------------------------------------------------|
| `--framework-axioms`        | Liste tous les axiomes marqués `@framework` accessibles depuis l'API publique. |
| `--kernel-rules`            | Liste les 38 règles d'inférence du noyau (pour audit). Le fragment TCB (Var/Univ/Pi/Lam/App/Sigma/Pair/Fst/Snd) est le sous-catalogue structurel ; les règles cubiques, de raffinement, de quotient, inductives, SMT/axiomes et Diakrisis se superposent par-dessus. Voir les règles d'arbre de preuve du noyau, `KernelRule`. |
| `--proof-honesty` | Auditer les corps de preuve pour détecter les obligations vides et les `admit` non vérifiés. |
| `--trust-extension-report` | Classer chaque règle de sûreté du noyau comme `proved`, `discharged-by-framework` ou `admitted`. |
| `--dependent-theorems <AXIOM>` | Lister tous les théorèmes dont la preuve dépend transitivement de `<AXIOM>`. |
| `--format {plain,json}`     | Format de sortie.                                         |

`verum audit` n’accepte ni `--admits`, ni `--cone`, ni `--since`.

Exemple :

```bash
verum audit --framework-axioms --format json | jq .
```

Émet du JSON listant chaque axiome de cadre utilisé transitivement dans
`core.math`, avec citations et identifiants de cadre. Utile pour la
revue de la chaîne d'approvisionnement.

---

## 9. Référence du fichier de configuration {#9-configuration-file-reference}

`verum.toml` à la racine du projet définit les valeurs par défaut. Tout
drapeau CLI peut être remplacé au niveau du fichier avec
`@verify(attr = value)` en haut du fichier, ou au niveau d'une
déclaration avec `@verify(...)` sur la déclaration.

```toml
[verify]
mode       = "static"
strategy   = "formal"
timeout    = 60
counterexample = "standard"
budget     = "10m"

[verify.profiles.release]
mode       = "proof"
strategy   = "certified"
timeout    = 300
counterexample = "full"
budget     = "30m"
export-proofs = "target/release/proofs/"

[verify.exclude]
paths = [ "tests/fixtures/**" ]
```

`verum verify --verify-profile release` sélectionne le bloc de surcharge
`release` ; les drapeaux CLI ajoutés par-dessus remplacent les réglages
individuels.

---

## 10. Interopérabilité {#10-interoperability}

### 10.1 Contrat des codes de sortie {#10-1-exit-code-contract}

Toutes les exécutions de `verum verify` / `verum check` respectent le
contrat de codes de sortie du §3. Les scripts CI doivent distinguer la
sortie 1 (erreur de type utilisateur, impossible de poursuivre) de la
sortie 2 (échec de preuve, peut être instable) et de la sortie 3 (budget
épuisé, réessayer avec un budget plus large).

### 10.2 Stabilité du schéma JSON {#10-2-json-schema-stability}

La sortie `--format json` comporte une version de schéma
(`"schema_version": 1`). `verum audit` accepte `--format {plain,json}` ;
un `--json` nu est rejeté. Le schéma est stable ; inspectez la structure
émise en exécutant `verum audit --format json` sur un petit projet —
`verum verify` n'a pas de `--json` qui lui soit propre. Une référence
consolidée vit sous `docs/architecture/` aux côtés des autres schémas
d'outillage.

### 10.3 LSP {#10-3-lsp}

Le [serveur LSP](../tooling/lsp.md) pilote la vérification en arrière-plan
pour les diagnostics dans l'éditeur. `verum verify` porte un drapeau
`--lsp-mode` précisément pour cet appelant. Les utilisateurs peuvent
ajuster le mode de vérification LSP dans les réglages de l'éditeur sans
toucher à `verum.toml`.

:::caution{title="Une version antérieure de cette page indiquait l'invocation LSP comme suit"}
`verify --mode static --strategy fast --counterexample=minimal --json`.
Trois de ces quatre drapeaux n'existent pas sur le `verum verify` livré ;
seul `--mode` existe.
:::

---

## 11. Tableau de dépannage rapide {#11-troubleshooting-quick-table}

Les drapeaux de ce tableau sont acceptés par la CLI.

| Symptôme                                     | Première chose à essayer                               |
|----------------------------------------------|--------------------------------------------------------|
| « Solver timeout » (dépassement de délai)    | `--timeout 120` |
| « Solver returned unknown » (statut inconnu) | `--solver portfolio` (course entre adaptateurs de solveurs) |
| « Counterexample not minimal » (contre-exemple non minimal) | Aucun drapeau ne règle cela ; `--interactive` pour l'inspecter manuellement |
| « Verification is slow » (vérification lente) | `--profile-obligation` pour les dix plus lentes, puis `verum smt-stats` |
| « Proof works locally, fails in CI » (réussit en local, échoue en CI) | `verum smt-info` des deux côtés ; vérifier la dérive de version du solveur |
| « Failure diagnostic is cryptic » (diagnostic d'échec obscur) | `--interactive` (ou `--interactive-tactic`)            |
| « Framework-axiom count rising » (nombre d'axiomes de cadre en hausse) | `verum audit --framework-axioms`                       |
| « Certificates absent after `--mode proof` » (certificats absents après `--mode proof`) | S'assurer que `target/proofs/` existe                  |

---

## 12. Voir aussi {#12-see-also}

- [Vérification graduelle](./gradual-verification.md) — les deux couches
  derrière `VerificationLevel` (`--mode`) et `VerifyStrategy` (`@verify(...)`).
- [Noyau de confiance](./trusted-kernel.md) — ce que fait la stratégie
  `Certified` sous le capot.
- [Routage SMT](./smt-routing.md) — comment `--solver auto` choisit les
  moteurs.
- [Contre-exemples](./counterexamples.md) — interpréter la sortie des contre-exemples.
- [Outillage → CLI](../tooling/cli.md) — le reste de la surface CLI de
  Verum.
