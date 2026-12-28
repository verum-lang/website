---
sidebar_position: 36
title: Recettes pour le linter
description: "Documentation Verum : Recettes pour le linter."
locale: "fr"
canonicalId: "cookbook/linter-recipes"
canonicalSha256: "4ebb9511484db5e5"
slug: "/fr/docs/cookbook/linter-recipes"
---

# Recettes pour le linter {#linter-recipes}

Extraits prêts à copier-coller pour intégrer `verum lint` dans le flux
de travail quotidien des développeurs. Pour le schéma `[lint]`, consultez
**[Référence → Configuration du lint](/fr/docs/reference/lint-configuration)** ;
pour la sémantique de chaque règle, consultez
**[Référence → Règles de lint](/fr/docs/reference/lint-rules)**.

## Démarrage rapide {#quick-start}

Partez d'un module Verum exempt d'avertissements de lint utilisant des
raffinements explicites, des branches exhaustives et aucune liaison inutilisée
avant d'exécuter `verum lint` :

```verum
type LintScore is Int { 0 <= self && self <= 100 };

fn grade(score: LintScore) -> Text {
    if score >= 90 {
        "pass"
    } else if score >= 70 {
        "warn"
    } else {
        "fail"
    }
}

fn main() {
    let clean: LintScore = 98;
    let borderline: LintScore = 75;
    assert_eq(grade(clean), "pass");
    assert_eq(grade(borderline), "warn");
    print(f"linter ok: {grade(clean)}");
}
```

## Vérifier localement « ce qui est cassé en ce moment » {#local-what-s-broken-right-now}

```bash
verum lint                        # exécute toutes les règles intégrées avec la sévérité par défaut
verum lint --format human         # soulignement d'étendue, couleurs, lisible par l'humain
verum lint --format json | jq .   # NDJSON pour analyse ad hoc
verum lint --explain todo-in-code # documentation complète d'une règle
verum lint --explain todo-in-code --open  # ouvre la page de doc dans un navigateur
verum lint --list-rules           # toutes les règles connues du binaire
verum lint --list-groups          # verum::strict / verum::nursery / verum::pedantic / ...
verum lint --watch                # relance le lint à l'enregistrement (anti-rebond 300 ms)
```

Le format `--format human` est celui que les utilisateurs de rust / clippy / ruff
connaissent déjà — code de règle entre crochets, chemin de fichier avec `--> `,
ligne source soulignée par des accents circonflexes, suggestion d’aide. Définissez
`NO_COLOR=1` dans les journaux CI.

## Adopter le mode strict progressivement avec une baseline — `verum lint` {#adopting-strict-mode-incrementally-with-a-baseline}

Activer un préréglage de lint plus strict sur une base de code contenant 200
avertissements existants est le problème classique du *« bonne idée, jamais appliqué »*.
`--write-baseline` capture l’état actuel dans un fichier JSON versionné dans le
dépôt ; les exécutions suivantes n’échouent que sur les problèmes qui ne figurent
*pas* dans la baseline.

```bash
# 1. Capture les N problèmes actuels. Commitez le fichier.
verum lint --write-baseline
git add .verum/lint-baseline.json
git commit -m "chore: seed lint baseline"

# 2. Désormais, la CI échoue uniquement sur les NOUVEAUX problèmes. Les 200
#    avertissements existants sont mis en sourdine jusqu'à ce que l'équipe s'en occupe.
verum lint --severity warn --max-warnings 0
```

Lorsqu’un développeur corrige un ancien avertissement, la règle ne se déclenche
plus, donc l’exécution suivante de `--write-baseline` le supprime de la baseline
(les entrées qui n’apparaissent plus dans l’exécution courante sont automatiquement
élaguées).

Politique de correspondance :
- `(rule, file, message_hash)` doivent correspondre exactement.
- La position de ligne peut dériver de ±5 lignes — déplacer un commentaire TODO
  de trois lignes vers le bas ne réactive pas l’alerte. Au-delà de ±5 lignes,
  le problème est traité comme un nouveau déclenchement.

Options CLI :

| Option | Effet |
|--------|-------|
| `--baseline FILE` | Lit les suppressions depuis FILE (par défaut `.verum/lint-baseline.json` s’il existe). |
| `--no-baseline` | Désactive la consultation de la baseline pour cette exécution. |
| `--write-baseline` | Capture l’ensemble des problèmes de l’exécution courante dans FILE ; code de retour 0 même s’il y a des problèmes. |

Le chemin de baseline par défaut est détecté automatiquement — si
`.verum/lint-baseline.json` existe, il est utilisé sans aucune option. Ainsi,
`verum lint` après initialisation de la baseline produit déjà le comportement attendu.

## Hook de pré-commit {#pre-commit-hook}

La voie rapide — une seule commande, sans copier-coller :

```bash
verum hooks install
```

Cette commande écrit `.git/hooks/pre-commit` qui exécute
`verum lint --since HEAD --severity error` et `verum fmt --check`.
Le script comporte un marqueur d’en-tête afin que `verum hooks uninstall` ne
supprime que les hooks que nous avons écrits — un hook rédigé manuellement n’est
jamais écrasé silencieusement.

```bash
verum hooks status            # le hook est-il installé ? est-il géré par verum ?
verum hooks install --force   # écrase un hook existant
verum hooks uninstall         # supprime (uniquement s'il nous appartient)
```

Lorsque vous avez besoin d’un hook personnalisé (vérifications supplémentaires,
contrôles spécifiques au projet), voici la recette manuelle :

```bash
#!/usr/bin/env bash
set -euo pipefail

# Quitte rapidement avec 0 si aucun fichier .vr n'a changé
if ! git diff --cached --name-only | grep -q '\.vr$'; then
    exit 0
fi

# 1. Validation du schéma — échec rapide si verum.toml est invalide
verum lint --validate-config

# 2. Exécute le linter au niveau error uniquement — warn / info ne bloquent
#    pas les commits, mais restent visibles dans l'éditeur.
verum lint --severity error

# 3. Optionnel : budget d'avertissements pour un nettoyage progressif
verum lint --severity warn --max-warnings 50
```

Enregistrez ce script sous `.git/hooks/pre-commit` et rendez-le exécutable avec `chmod +x`.

## Fixer un projet en mode « strict » {#pin-a-project-to-strict-mode}

`verum.toml` :

```toml
[lint]
extends = "strict"

# Autorise quelques exceptions ciblées pour des motifs connus.
[lint.severity]
todo-in-code = "warn"        # ne pas faire échouer la CI sur les TODO

[lint.per_file_overrides]
"tests/**"   = { allow = ["unused-result", "todo-in-code"] }
"benches/**" = { allow = ["redundant-clone"] }
```

`extends = "strict"` promeut chaque avertissement de sûreté ou de vérification
en erreur. Les surcharges excluent `tests/` et `benches/` afin que les motifs
propres aux tests ne cassent pas le build.

## Signalement des problèmes limité aux PR {#pr-only-issue-reporting}

`--since GIT_REF` analyse uniquement les fichiers modifiés depuis REF, mais
signale *tous* les problèmes présents dans ces fichiers — les défauts préexistants
apparaissent aussi. Pour des contrôles visant à *« garder cette PR propre »*,
vous souhaitez généralement n’afficher que les NOUVEAUX problèmes introduits par
le diff. C’est le rôle de `--new-only-since` :

```yaml
# .github/workflows/lint-pr.yml
- name: Lint NEW issues only
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human
```

Fonctionnement :

1. Analyse HEAD (la branche de la PR) → ensemble A.
2. Crée un `git worktree add --detach <REF>` dans un répertoire temporaire et l’analyse → ensemble B.
3. Signale A − B (mis en correspondance sur la règle, le fichier, la ligne et le hachage du message).
4. Nettoie le worktree.

L’approche par worktree garantit que l’index / la zone de staging de l’utilisateur
n’est jamais perturbée, et qu’une modification concurrente sur l’arborescence active
ne peut pas fausser le résultat en cours d’exécution. Mutuellement exclusif avec `--since`.

## Contrôle CI (GitHub Actions) {#ci-gate-github-actions}

```yaml
- name: Verify lint config
  run: verum lint --validate-config

- name: Run linter (annotations on PR)
  run: verum lint --format github-actions

- name: SARIF for code-scanning
  if: github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

`--format github-actions` émet des annotations `::error file=…,line=N,col=M,title=<rule>::<msg>`
qui s’affichent *en ligne sur le diff de la PR* dans l’interface GitHub —
aucune étape de rapport supplémentaire n’est nécessaire.

## Contrôle CI (GitLab) {#ci-gate-gitlab}

```yaml
lint:
  script:
    - verum lint --validate-config
    - verum lint --format json > lint.json
  artifacts:
    when: always
    reports:
      codequality: lint.json
```

## Recette CI complète (production) {#comprehensive-ci-recipe-production}

Ce pipeline combine toutes les options stables dans l’ordre recommandé pour
une CI de production exigeante :

```yaml
- name: Validate the lint config itself
  run: verum lint --validate-config

- name: PR-only gate — fail on NEW issues only
  if: github.event_name == 'pull_request'
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human

- name: Full corpus warning budget
  run: |
    verum lint --severity warn \
               --max-warnings 50 \
               --baseline .verum/lint-baseline.json \
               --format human

- name: SARIF upload for code-scanning
  if: always() && github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: always() && github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

Ce que chaque étape vous apporte :

- **validate-config** — échec rapide sur un `verum.toml` mal formé. Coût négligeable.
- **--new-only-since** — ne fait échouer la PR que sur les NOUVEAUX problèmes afin
  que la baseline de dette héritée ne bloque pas chaque modification.
- **--max-warnings + --baseline** — vérification du corpus complet après le contrôle
  de PR. La baseline met en sourdine les 200 anciens avertissements ; le budget
  garantit que l’équipe n’en ajoute pas davantage.
- **SARIF upload** — s’exécute même en cas d’échec (`if: always()`) afin que
  GitHub Code Scanning reçoive le rapport quel que soit le résultat du build.

## Migrer une base de code existante {#migrating-a-legacy-codebase}

Étape 1 — commencez par `minimal` afin que seules les erreurs strictes remontent :

```toml
[lint]
extends = "minimal"
```

Étape 2 — activez les règles une par une :

```toml
[lint]
extends = "minimal"

[lint.severity]
unused-import          = "warn"        # à activer quand vous êtes prêt à nettoyer les imports
deprecated-syntax      = "error"       # déjà au niveau error dans minimal
empty-refinement-bound = "error"       # piloté par l'AST, zéro faux positif
```

Étape 3 — une fois la base de code assainie, passez à `recommended` :

```toml
[lint]
extends = "recommended"
```

## Corriger automatiquement les cas simples {#auto-fix-the-easy-wins}

```bash
verum lint --fix                  # applique toutes les suggestions des règles corrigibles
verum lint --fix && git diff      # examine le résultat
```

Par exemple, `--fix` peut remplacer `Vec<T>` par `List<T>`. Pour un appel Rust
`Box::new(x)`, le diagnostic `deprecated-syntax` suggère la modification manuelle
`Heap.new(x)`.

## Supprimer un avertissement ponctuel {#suppressing-one-issue}

Utilisez `@allow / @deny / @warn` dans le code source au niveau du site d’appel —
lorsque la suppression appartient *au code* qu’elle explique, et non à un fichier
de configuration distant :

```verum
@allow("unused-import", reason = "needed by derive macro to see it")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn release_critical_path() { /* … */ }

@warn("deprecated-syntax")
fn experimental_path() { /* … */ }
```

Le premier argument est un **littéral chaîne** (les noms de règles utilisent le
kebab-case, qui ne peut pas être analysé comme identifiant Verum). La portée de
la suppression correspond à l’étendue source de l’élément ; en cas de chevauchement,
la correspondance la plus spécifique (la plus petite) l’emporte ; les attributs dans
le source prévalent toujours sur `[lint.severity]` et les options CLI.
Voir **[Référence → Registre d’attributs → Suppression de lint](/fr/docs/reference/attribute-registry#lint-suppression-promotion)**.

Vous pouvez aussi supprimer au niveau d’une règle via la configuration :

```toml
[lint.severity]
unused-import = "off"       # globalement
```

… ou par fichier, lorsque le bruit est concentré dans un ensemble connu de
chemins (anciens modules, code de liaison généré, tests d’intégration) :

```toml
[lint.per_file_overrides]
"src/legacy/**"  = { allow = ["unused-import", "deprecated-syntax"] }
"tests/**"       = { allow = ["unused-result", "todo-in-code"] }
"src/codegen/glue.vr" = { allow = ["unused-import"] }
```

Les motifs glob reconnaissent `**`, `**/`, `/**`, `*` (segment unique) et un `*`
générique de sous-chaîne. Lorsque plusieurs motifs correspondent au même fichier,
le plus spécifique (le plus long) l’emporte.

## Détecter les pièges des types de raffinement {#catching-refinement-type-traps}

Deux règles pilotées par l’AST détectent des bogues qu’aucun autre linter ne voit :

```verum
type Always is Int{ true };                  // conseil : redundant-refinement
type Empty  is Int{ it > 100 && it < 50 };   // ERREUR : empty-refinement-bound
//                                              l'intervalle `101..=49` est vide
```

`Empty` n’est pas constructible — chaque site d’appel pensant détenir une valeur
de type `Empty` est du code mort. Détecter cela au moment du lint coûte bien moins
cher qu’à l’exécution.

## Écrire une règle AST locale au projet {#author-a-project-local-ast-rule}

Vous voulez interdire `.unwrap()` en code de production sans écrire de passe Rust ?
`[lint.custom.ast_match]` décrit la forme d’AST de manière déclarative :

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/"]
exclude     = ["src/legacy/"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

Autres formes disponibles directement :

```toml
# Interdire tout appel direct à `panic(...)`.
[[lint.custom]]
name        = "no-direct-panic"
severity    = "warn"
description = "panics belong behind a refinement-checked precondition"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# Faire ressortir chaque élément `@deprecated` — utile avant une mise en production.
[[lint.custom]]
name        = "no-deprecated"
severity    = "warn"
description = "@deprecated items must be removed before release"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# Interdire tout bloc `unsafe { ... }` dans la couche applicative.
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
severity    = "error"
description = "unsafe is reserved for the runtime / FFI bridges"
paths       = ["src/app/"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

Les règles à motifs AST sont strictement plus précises que les règles par regex —
elles parcourent le module analysé via `verum_ast::visitor::Visitor`, et ne se déclenchent
donc pas sur du texte à l’intérieur de littéraux chaîne ou de commentaires. Notez que `paths`
et `exclude` dans `[[lint.custom]]` font correspondre des sous-chaînes littérales de chemin
(telles que `"src/"` ou `"src/legacy/"`), contrairement à `[lint.per_file_overrides]` qui
utilise des motifs glob. Les règles personnalisées participent à `[lint.severity]`, aux
surcharges par fichier et à `@allow(...)` exactement comme les règles intégrées.

## Lire la sortie du linter par programme {#reading-lint-output-programmatically}

```bash
verum lint --format json \
  | jq -c 'select(.event == "lint" and .level == "error")' \
  | jq -s '. | length'   # nombre d'erreurs
```

Le schéma est stable d’une version à l’autre — consultez la section
[configuration du lint § formats de sortie](/fr/docs/reference/lint-configuration#severity-output-fix-policy).

## Voir aussi {#see-also}

- **[Référence → Configuration du lint](/fr/docs/reference/lint-configuration)** — schéma complet.
- **[Référence → Règles de lint](/fr/docs/reference/lint-rules)** — chaque règle et son exemple.
- **[Architecture → Moteur de lint](/fr/docs/architecture/lint-engine)** — fonctionnement interne (analyse textuelle + AST).
- **[Outillage → CLI](/fr/docs/tooling/cli)** — aide-mémoire `verum lint`.
