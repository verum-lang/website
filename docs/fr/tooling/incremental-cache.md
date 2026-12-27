---
sidebar_position: 14
title: "Cache de vérification incrémental"
description: "Documentation Verum : Cache de vérification incrémental."
locale: "fr"
canonicalId: "tooling/incremental-cache"
canonicalSha256: "d1d98445c791b085"
slug: "/fr/docs/tooling/incremental-cache"
---

# `verum cache-closure` — Cache de vérification incrémental par théorème {#verum-cache-closure-per-theorem-incremental-verification-cache}

Pour les corpus comptant des centaines de théorèmes (un corpus de
recherche typique comporte de 30 à plus de 1 000 théorèmes), une
revérification complète à chaque enregistrement est inacceptable. Le
**cache incrémental par empreinte de fermeture** de Verum stocke des
enregistrements `(empreinte → verdict)` par théorème sur disque ;
lorsqu’une passe de vérification constate une correspondance
d’empreinte pour un verdict `Ok`, elle évite entièrement la
revérification par le noyau / SMT.

## Démarrage rapide {#quick-start}

Calculez une constante d’empreinte déterministe à la compilation via `@const fn` et
confirmez des résultats identiques à l’exécution :

```verum
@const
fn fingerprint_seed(a: Int, b: Int) -> Int {
    a * 31 + b
}

const CACHE_TAG: Int = fingerprint_seed(17, 42);

fn main() {
    assert_eq(CACHE_TAG, 569);
    assert_eq(fingerprint_seed(17, 42), CACHE_TAG);
    print(f"incremental-cache ok: tag={CACHE_TAG}");
}
```

## Modèle mental {#mental-model}

Chaque théorème possède une **empreinte de fermeture** typée :

```text
ClosureFingerprint = blake3(
    kernel_version       // figée par version du noyau Verum
    +  signature         // charge utile de la signature du théorème
    +  body              // charge utile du corps de preuve
    +  citations         // citations @framework triées et dédupliquées
)
```

L’empreinte change lorsque :

- La signature du théorème change (renommage, ajout d’une clause
  `requires`, modification d’un type de retour).
- Le corps de la preuve change (ajout d’une tactique, changement
  d’une cible `apply`).
- L’ensemble transitif de citations `@framework(name, "citation")` change (tri +
  déduplication avant le hachage — l’ordre est sans importance).
- **La version du noyau change.** Toute modification des règles du noyau
  change la version figée du noyau, ce qui invalide TOUS les caches
  sans condition — la frontière de confiance a bougé.

La consultation du cache renvoie une **décision** typée :

| Décision | Signification |
|---|---|
| `Skip` | L’empreinte correspond, le verdict en cache était Ok — ignorer entièrement la revérification par le noyau. |
| `Recheck (no_cache_entry)` | Première rencontre avec ce théorème. |
| `Recheck (fingerprint_mismatch)` | Le théorème a changé depuis l’écriture du cache. |
| `Recheck (kernel_version_changed)` | Dérive de version du noyau — cache entièrement invalidé. |
| `Recheck (previous_verdict_failed)` | Le verdict en cache était un échec ; doit être reconfirmé (le noyau a peut-être acquis de nouvelles règles). |

Chaque revérification est **traçable jusqu’à une cause précise** — il
n’y a aucun repli silencieux. C’est le cœur du contrat.

## Intégration en production {#production-wiring}

Le cache est branché dans le pipeline de preuve de théorèmes de
`verum verify`. Deux drapeaux le contrôlent :

```bash
verum verify --closure-cache [--closure-cache-root <PATH>]
```

- `--closure-cache` — active le cache. Désactivé par défaut.
- `--closure-cache-root <PATH>` — remplace la racine du cache. Implique
  `--closure-cache`. L’usage standard en CI consiste à pointer vers un
  chemin NFS partagé afin que plusieurs agents réutilisent les verdicts
  mis en cache.

Lorsqu’elle n’est pas définie, la racine du cache vaut par défaut :

```
<input.parent>/target/.verum_cache/closure-hashes/
```

— reflétant la structure de sortie de compilation `target/` de Verum.

Le résumé d’exécution de `verify` inclut une ligne de taux de succès du
cache :

```
Theorem verification: 142/142 verified, 0 failed, 0 axioms
                       (search: 142 attempts, 142 hits)
Closure cache: 138 hit(s), 4 miss(es), 97.2% hit-ratio
```

Le cache de fermeture se configure via des drapeaux CLI (`--closure-cache`
et `--closure-cache-root` sur `verum verify`, et `--root` sur
`verum cache-closure`). La section `[verify]` de `verum.toml` ne définit
**pas** de clés `closure_cache_*` ; ses clés `cache_dir`, `cache_max_size`,
`cache_ttl`, `distributed_cache` et `distributed_cache_trust` configurent
le cache général de vérification distinct (voir
[Référence → verum.toml](/fr/docs/reference/verum-toml)).

## Référence des sous-commandes {#subcommand-reference}

La sous-commande `verum cache-closure` est l’interface d’inspection et
de contrôle du cache :

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

`--root` remplace l’emplacement par défaut du cache (même valeur par
défaut que le drapeau côté `verify`). Chaque sous-commande crée
automatiquement le répertoire racine s’il est absent.

### `stat` {#stat}

Statistiques récapitulatives :

```bash
$ verum cache-closure stat
Closure cache statistics
  root          : /path/to/project/target/.verum_cache/closure-hashes
  entries       : 142
  size_bytes    : 56814
  hits          : 0
  misses        : 0
  hit_ratio     : 0.0000
```

`hits` et `misses` sont des compteurs en direct gérés par l’instance de
cache en processus ; la sous-commande `stat` rapporte l’état **sur
disque** ainsi que les compteurs stockés (qui démarrent à 0 pour des
descripteurs neufs — ils sont destinés à la télémétrie par exécution du
pipeline de vérification).

### `list` {#list}

Chaque nom de théorème actuellement en cache, un par ligne.

### `get <theorem>` {#get}

Affiche un enregistrement unique (empreinte + verdict). Texte brut :

```bash
$ verum cache-closure get thm.example
Theorem      : thm.example
Recorded at  : 1714478400
Fingerprint:
  kernel_version  : 2.6.0
  signature_hash  : 5e9c1c…
  body_hash       : a04c8d…
  citations_hash  : 21f4e3…
  closure_hash    : 7b2a90…
Verdict:
  status  : ok
  elapsed : 142ms
```

Renvoie un code de sortie non nul si le nom de théorème est manquant.

### `clear` {#clear}

Supprime toutes les entrées. Idempotente (vider un cache vide se termine
avec le code 0 et `cleared: 0`).

### `decide <theorem> --signature <s> --body <s> --cite <c>… --kernel-version <v>` {#decide-signature-body-cite-kernel-version}

Interroge le cache : signale `Skip` / `Recheck` pour l’empreinte donnée
sans invoquer le noyau. Les charges utiles signature / corps / citations
sont hachées avec blake3 pour produire l’empreinte. N’importe quelle
sérialisation stable du théorème élaboré convient (le pipeline de
vérification le fait automatiquement) ; pour un usage ponctuel en CLI,
fournissez simplement des chaînes canoniques.

`--kernel-version` utilise par défaut la version du noyau en cours
d’exécution.

```bash
$ verum cache-closure decide thm.example \
    --signature "forall x. x > 0 -> succ(x) > 0" \
    --body "apply succ_pos" \
    --cite "framework_msfs"
Theorem        : thm.example
Closure hash   : 7b2a90c4…
Kernel version : 2.6.0

Decision : skip   (cache hit)
  cached_at      : 1714478400
  cached_elapsed : 142ms
```

## Contrat de validation {#validation-contract}

<!-- Deliberately not attributed to one command: the rules below
     span several subcommands of this family, so the CLI-flag gate
     cannot read them as one command's option table. -->

| Règle | Erreur |
|---|---|
| `--format` différent de `plain`/`json` | `--format must be 'plain' or 'json'` |
| `decide --signature` vide | `--signature must be non-empty` |
| `decide --body` vide | `--body must be non-empty` |
| `get <theorem>` manquant | ``no cache entry for theorem 'X' (run `verum cache-closure list` to see what's cached)`` |

`stat` / `list` / `clear` sont infaillibles (renvoient le code de sortie
0 même sur une racine de cache vide — elles la créent automatiquement).

## Organisation du stockage {#storage-layout}

Le cache écrit un fichier JSON par théorème sous la racine du cache :

```
target/.verum_cache/closure-hashes/
├── thm.example-7b2a90c4.json
├── thm.foo-bar-2c1f7e80.json
└── lemma.helper-9d8e2a4b.json
```

Nom de fichier = `<sanitized_name>-<short_blake3>.json`. Les noms sont
aseptisés (caractères alphanumériques / `.` / `-` / `_` préservés ; tout
le reste est remplacé par `_`) ; un suffixe blake3 de 32 bits garantit
que des noms distincts correspondent à des fichiers distincts même
lorsque les radicaux aseptisés entrent en collision.

Structure du fichier JSON :

```json
{
  "theorem_name": "thm.example",
  "fingerprint": {
    "kernel_version": "2.6.0",
    "signature_hash": "5e9c1c…",
    "body_hash":      "a04c8d…",
    "citations_hash": "21f4e3…"
  },
  "verdict": { "Ok": { "elapsed_ms": 142, "admitted": false } },
  "recorded_at": 1714478400
}
```

Les fichiers corrompus ou illisibles sont silencieusement traités comme
« aucune entrée » — les échecs d’analyse se dégradent proprement en
revérification plutôt que d’empoisonner l’exécution.

## Cache distribué (CI) {#distributed-cache-ci}

Pour les agents CI qui partagent un cache, pointez `--closure-cache-root`
vers un chemin NFS monté (ou synchronisez via `rsync` / un stockage
objet) :

```bash
# Agent CI A, exécuté à 09:00 :
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main

# Agent CI B, exécuté à 09:05 sur la même branche :
#   theorem 137 → SKIP (succès issu de l’exécution de l’agent A)
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main
```

Le modèle à racine partagée fonctionne avec tout backend de stockage qui
expose un répertoire POSIX (disque local, NFS, ZFS, EFS). Pour la mise en
cache de vérification adossée à un stockage objet ou à Redis, utilisez la
couche de cache distincte `verum verify --distributed-cache URL`
(`[verify].distributed_cache`).

## Politiques d’invalidation du cache {#cache-invalidation-policies}

Le cache invalide les entrées automatiquement — il n’y a pas d’étape
manuelle de détection « d’entrée périmée ». Les quatre déclencheurs
d’invalidation :

1. **Dérive de version du noyau** — toute entrée dont la `kernel_version`
   stockée diffère du noyau en cours d’exécution est traitée comme
   `Recheck`. Les modifications des règles du noyau incrémentent la
   version, de sorte que les utilisateurs revérifient automatiquement lors
   d’une mise à niveau de la chaîne d’outils.
2. **Discordance d’empreinte** — toute modification de la signature du
   théorème, du corps de preuve ou de l’ensemble des citations produit
   une nouvelle empreinte.
3. **Échec précédent** — un verdict `Failed` en cache est réexécuté à
   chaque vérification. C’est intentionnel : le noyau peut avoir appris
   de nouvelles règles qui ferment une obligation précédemment ouverte ;
   vous ne voulez pas continuer à croire à l’échec si la chaîne
   d’outils a évolué.
4. **Suppression manuelle (`clear`)** — `verum cache-closure clear`
   supprime toutes les entrées ; utile avant de mesurer les performances
   d’une compilation à froid.

## Références croisées {#cross-references}

- **[Vérification → flux de travail CLI](/fr/docs/verification/cli-workflow)**
  — la matrice complète des drapeaux de la commande `verum verify`, y
  compris l’intégration `--closure-cache`.
- **[Architecture → compilation incrémentale](/fr/docs/architecture/incremental-compilation)**
  — pipeline de compilation incrémentale plus large (cache de build,
  cache VBC, cache de preuves).
- **[Générateur auto-paper](/fr/docs/tooling/auto-paper)** — chaque
  théorème affiché porte la même empreinte de fermeture pour
  l’enveloppe de reproductibilité.
