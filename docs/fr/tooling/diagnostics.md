---
sidebar_position: 8
title: "Diagnostics de plantage"
description: "Comment la chaîne d’outils Verum capture les paniques et les signaux fatals, et comment inspecter les rapports de plantage structurés qu’elle produit."
locale: "fr"
canonicalId: "tooling/diagnostics"
canonicalSha256: "7b05d54b226b97d9"
slug: "/fr/docs/tooling/diagnostics"
---

# Diagnostics de plantage {#crash-diagnostics}

Le binaire `verum` installe un collecteur de rapports de plantage au
démarrage du processus. Chaque panique et chaque signal fatal
(`SIGSEGV`, `SIGBUS`, `SIGILL`, `SIGFPE`, `SIGABRT` sous Unix ;
`SetUnhandledExceptionFilter` sous Windows) produit sur disque un
rapport structuré contenant :

- la commande exécutée par l’utilisateur, son répertoire de travail
  courant (`cwd`) et une vue filtrée de l’environnement du processus
  (les clés d’apparence confidentielle sont caviardées) ;
- l’identité figée de la compilation — version de `verum`, SHA Git,
  profil de compilation, triplet cible, `rustc --version` ;
- la phase du compilateur où la défaillance s’est produite, via un
  **fil d’Ariane** RAII (*breadcrumb trail*) maintenu par le pipeline ;
- une pile d’appels Rust (*backtrace*), résolue en `fichier:ligne`
  lorsque le binaire est livré avec les tables de lignes DWARF (voir
  [profils](#debug-info-profile)).

Les métadonnées de compilation proviennent de l’exécutable qui installe
le collecteur. La CLI `verum` et sa commande `lsp` utilisent la même
identité embarquée, incluant la révision Git et l’état *dirty*, les
triplets cible et hôte de compilation, la version du compilateur, le
profil de compilation et l’horodatage. Une archive source sans
métadonnées Git signale `unknown` pour la révision et l’état *dirty*.

Les rapports sont stockés sous `~/.verum/crashes/` par paires
correspondantes `.log` (lisible par un humain) et `.json` (versionné
par schéma). Par défaut, le collecteur conserve les 50 derniers rapports
et élimine les plus anciens par rotation.

La sous-commande `verum diagnose` constitue l’interface utilisateur pour
le dépôt de rapports — lister, afficher, assainir, empaqueter et
soumettre.

## Démarrage rapide {#quick-start}

Assemblez un `PanicReport` structuré avec `Location` et les métadonnées du
thread issus de `core.diagnostics`, puis inspectez son contexte formaté
`file:line:column` :

```verum
mount core.diagnostics.{Location, PanicInfo, PanicReport};

fn main() {
    let info = PanicInfo {
        message: "index out of range",
        location: Maybe.Some(Location { file: "src/main.vr", line: 42, column: 9 }),
    };
    let report = PanicReport.from_info(info).with_thread_name("worker-1");
    let ctx = report.format_panic_context();
    assert(ctx.contains("src/main.vr:42:9"));
    assert(ctx.contains("worker-1"));
    print("tooling-diag ok");
}
```

## Organisation des rapports {#report-layout}

```
~/.verum/crashes/
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.log   ← lisible par l’humain
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.json  ← structuré (schéma v1)
```

Les noms de fichiers se trient chronologiquement (date ISO-8601 avec `-`
à la place de `:` pour la portabilité entre systèmes de fichiers).

### Exemple `.log` {#log-example}

```
=== Verum crash report ===========================================
Report ID:   1538d-19da2a45011-0
Timestamp:   1776550170641 (unix-ms)
Kind:        fatal signal SIGSEGV (11)
Thread:      verum-main
Message:     received fatal signal SIGSEGV (11)

Build:       verum 0.1.0 (release, aarch64-apple-darwin, rustc 1.93.0, git abc1234 clean)
Host:        macos aarch64 (16 cores)
PID:         86925
Cwd:         /Users/me/projects/demo
Args:        verum build ./src/main.vr

Context:
  command:    build
  input:      ./src/main.vr

Breadcrumbs (most recent last):
  [  1611ms] compiler.run_native_compilation     ./src/main.vr   [thread=verum-main]
  [   313ms] compiler.phase.generate_native      ./src/main.vr   [thread=verum-main]
  [    12ms] compiler.codegen.vbc_to_llvm        project          [thread=verum-main]

Backtrace:
   …

Environment (filtered):
  HOME=/Users/me
  LANG=en_US.UTF-8
  TMPDIR=/Users/me/.tmp
  RUST_BACKTRACE=1
===================================================================
```

### Exemple `.json` {#json-example}

```json
{
  "schema_version": 1,
  "report_id": "1538d-19da2a45011-0",
  "timestamp_ms": 1776550170641,
  "kind": { "type": "signal", "name": "SIGSEGV", "signo": 11 },
  "message": "received fatal signal SIGSEGV (11)",
  "location": null,
  "backtrace": "…",
  "thread_name": "verum-main",
  "breadcrumbs": [
    { "phase": "compiler.run_native_compilation", "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 1611 },
    { "phase": "compiler.phase.generate_native",  "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 313  }
  ],
  "context": { "command": "build", "input_file": "./src/main.vr" },
  "environment": {
    "verum_version": "0.1.0",
    "build_profile": "release",
    "build_target":  "aarch64-apple-darwin",
    "build_rustc":   "rustc 1.93.0",
    "build_git_sha": "abc1234",
    "build_git_dirty": "clean",
    "os": "macos",
    "arch": "aarch64",
    "cpu_cores": 16,
    "pid": 86925,
    "cwd": "/Users/me/projects/demo",
    "argv": ["verum", "build", "./src/main.vr"],
    "env": { "HOME": "/Users/me", "RUST_BACKTRACE": "1", … }
  }
}
```

## Fils d’Ariane {#breadcrumbs}

Le pipeline instrumente ses phases principales avec des fils d’Ariane
RAII — la trace des noms de phases et des détails par phase menant au
plantage. Phases typiques :

| Phase | Quand |
|---|---|
| `compiler.run_native_compilation` | Pilote de compilation AOT |
| `compiler.phase.stdlib_loading` | Bibliothèque standard embarquée |
| `compiler.phase.project_modules` | Modules frères |
| `compiler.phase.load_source` / `.parse` | Frontal |
| `compiler.phase.type_check` | Inférence de types |
| `compiler.phase.verify` | Raffinement / SMT |
| `compiler.phase.cbgr_analysis` | Analyse des niveaux CBGR |
| `compiler.phase.ffi_validation` | Vérifications aux frontières FFI |
| `compiler.phase.rayon_fence` | Attente des travailleurs rayon avant LLVM |
| `compiler.phase.generate_native` | Génération de code LLVM |
| `compiler.codegen.vbc_to_llvm` | Abaissement interne VBC → LLVM |
| `compiler.phase.interpret` | Niveau 0 (interpréteur VBC) |

Le code tiers qui embarque `verum_compiler` / `verum_vbc` peut ajouter
ses propres repères en acquérant une garde de portée via
`verum_error::breadcrumb::enter("mytool.stage", file_path)` (API de crate Rust du compilateur). La garde est
automatiquement dépilée à la sortie de la portée, de sorte qu’un repère
ne peut jamais survivre au travail qu’il encadre.

Le fil est borné (64 entrées) et répliqué vers un instantané
inter-threads afin que le gestionnaire de signaux puisse l’inclure même
lorsque le stockage local au thread (TLS) du thread fautif est
inaccessible.

## Données sensibles {#sensitive-data}

Le collecteur reste conservateur quant à ce qu’il capture :

- `argv`, `cwd` et les détails des fils d’Ariane sont **préservés tels
  quels** dans le rapport sur disque. Ils sont destinés au développeur
  qui a lancé la compilation — le rapport est local, jamais téléversé.
- Les variables d’environnement sont filtrées. Seules `VERUM_*`,
  `RUST*`, `CARGO*` et une liste blanche sélectionnée (`HOME`, `USER`,
  `LANG`, `TERM`, `TMPDIR`, `LLVM_*`, etc.) sont conservées. Toute
  variable dont le nom contient `PASSWORD`, `SECRET`, `TOKEN`, `APIKEY`,
  `PRIVATE`, `SESSION`, `COOKIE`, `CREDENTIAL`, `AUTH` ou `PASSPHRASE`
  est remplacée par `<redacted>`, même si son nom figure dans la liste
  blanche.

Lors du partage d’un rapport à l’extérieur, utilisez `--scrub-paths`
pour remplacer `$HOME` par `~` et le nom d’utilisateur courant par
`<user>` dans la sortie émise. Les fichiers originaux sur disque ne sont
pas modifiés.

## La commande `verum diagnose` {#the-verum-diagnose-command}

```bash
verum diagnose <subcommand> [options]
```

### `list` {#list}

Liste les rapports récents dans `~/.verum/crashes/`, du plus récent au
plus ancien, avec un résumé d’une ligne pour chacun (type, message,
compilation, dernière phase connue).

```bash
verum diagnose list                # 20 derniers
verum diagnose list --limit 50     # élargir la fenêtre
```

### `show` {#show}

Affiche le rapport complet sur stdout. Par défaut, le plus récent.

```bash
verum diagnose show                                # .log le plus récent
verum diagnose show path/to/report.log
verum diagnose show --json                         # format structuré
verum diagnose show --scrub-paths                  # rendu sûr pour le partage
```

### `bundle` {#bundle}

Empaquette les rapports récents (à la fois `.log` et `.json`) dans une
unique archive `.tar.gz` prête à être jointe à un ticket. Un fichier
README à l’intérieur de l’archive explique où la déposer.

```bash
verum diagnose bundle                              # 5 derniers → ./verum-crash-bundle-<ts>.tar.gz
verum diagnose bundle --recent 3 -o report.tgz
verum diagnose bundle --scrub-paths                # assainir chaque fichier de l’archive
```

`--scrub-paths` réécrit chaque fichier empaqueté — les originaux sous
`~/.verum/crashes` restent intacts.

### `submit` {#submit}

Ouvre un nouveau ticket GitHub via la CLI `gh`. Les chemins sont toujours
nettoyés avant l’envoi ; le chemin du fichier `.tar.gz` est affiché
afin que l’utilisateur puisse le joindre manuellement (la CLI `gh`
n’accepte pas de pièces jointes lors de la création du ticket).

```bash
verum diagnose submit                                # verum-lang/verum
verum diagnose submit --repo my/fork --recent 3
verum diagnose submit --dry-run                      # afficher l’invocation gh
```

Nécessite `gh auth login`.

### `env` {#env}

Affiche l’instantané d’environnement de compilation/hôte capturé par le
collecteur à l’installation — utile pour diagnostiquer quel binaire
`verum` est exécuté sans avoir besoin d’un plantage.

```bash
verum diagnose env
verum diagnose env --json
```

### `clean` {#clean}

Supprime tous les rapports dans `~/.verum/crashes/`.

```bash
verum diagnose clean          # demande confirmation
verum diagnose clean --yes    # sans interaction
```

## Profil d’informations de débogage {#debug-info-profile}

Le profil principal `[profile.release]` reste dépouillé des symboles
pour la taille du binaire et la stabilité d’exécution (conserver DWARF
en release réintroduit une situation de compétition lors de
l’enregistrement des passes LLVM sur macOS — voir la note ci-dessous). Un
profil dédié conserve les tables de lignes afin que les piles d’appels
des rapports de plantage se résolvent en `fichier:ligne` :

```bash
cargo build --profile release-debug-tables --bin verum
```

Cela produit `target/release-debug-tables/verum` ainsi qu’un paquet
externe `.dSYM` (macOS) ou `.dwp` (Linux) à côté du binaire. La taille
du binaire principal reste inchangée ; les données supplémentaires
résident dans le paquet externe, que la crate `backtrace` consulte
automatiquement lors de la résolution des cadres de pile.

Distribuez la compilation `debug-tables` aux utilisateurs qui trient un
bogue signalé ; conservez la compilation `release` principale pour la
production. N’**intégrez pas** `debug = "line-tables-only"` dans
`[profile.release]` — les passes d’émission DWARF supplémentaires
élargissent la surface d’initialisation paresseuse qui entre en
compétition avec les chemins de réveil des travailleurs rayon,
réintroduisant un taux de SIGSEGV d’environ 70 % à l’étape de génération
de code `phase_generate_native`.

## Chaîner votre propre hook de panique {#chaining-your-own-panic-hook}

`crash.install` s’enchaîne dans le hook configuré avant lui. Si vous
avez besoin de métriques de panique personnalisées en plus du rapport de
plantage, installez d’abord votre propre hook puis appelez
`verum_error.crash.install(...)` — le collecteur de plantage déléguera
au hook précédemment installé avant d’effectuer son propre travail.

La CLI Verum elle-même n’installe **pas** le `PanicLogger` standard de
`verum_error.panic_handler` par défaut. Les bancs d’essai ont montré que
ce hook supplémentaire déstabilisait sensiblement les compilations
release sur le chemin de compétition de la génération de code ; le
rapport structuré produit par le collecteur de plantage contient déjà
tout ce que `PanicLogger` enregistrerait, plus le fil d’Ariane et
l’instantané d’environnement.

## Précautions liées à la sûreté des signaux {#signal-safety-caveats}

Le collecteur est sûr vis-à-vis des signaux asynchrones au mieux
(*best-effort*), mais pas strictement. Il :

- s’installe sur une pile de signaux alternative (`sigaltstack`) afin
  qu’un débordement de pile atteigne tout de même le gestionnaire ;
- précrée le répertoire des rapports au moment de l’installation ;
- utilise la crate `backtrace` pour capturer les cadres depuis le chemin
  du signal (choix pragmatique — pas strictement *sig-safe*, mais
  efficace en pratique pour les outils de développement) ;
- relance le signal d’origine après l’écriture du rapport afin que le
  noyau produise tout de même un vidage mémoire (*core dump*) si
  `ulimit -c` l’autorise.

Une défaillance matérielle sévère peut laisser l’allocateur global
empoisonné ; dans ce cas, l’écriture JSON peut échouer et seule la
courte notification sur stderr subsiste. Cette notification inclut tout
de même l’identifiant du rapport afin qu’une exécution ultérieure puisse
corréler les deux événements.

## Configuration {#configuration}

Tout ce qui précède est contrôlé par
`verum_error.crash.CrashReporterConfig` :

| Champ | Défaut | Ce qu’il contrôle |
|---|---|---|
| `app_name` | `"verum"` | Chaîne de marque reprise verbatim à cinq endroits : l’en-tête de journal `=== {Titlecased} crash report ===` (première lettre mise en majuscule automatiquement), la ligne `Build: {app_name} {ver} (...)` du rapport lisible, le champ `app_name` du bloc `environment` de l’enveloppe JSON, le préfixe stderr `{app_name}: internal compiler error...`, et l’indication `` run `{app_name} diagnose bundle` `` affichée après un plantage. Les intégrateurs surchargent ce champ pour personnaliser toutes les surfaces en un seul endroit. |
| `app_version` | `env!("CARGO_PKG_VERSION")` | Répliquée dans `EnvSnapshot.verum_version` (conservé sous ce nom pour la stabilité du schéma) et affichée sur la ligne Build du rapport humain. |
| `build` | `BuildIdentity::default()` | Profil, cible, hôte de compilation, version du compilateur, révision Git, état *dirty* et horodatage de l’exécutable hôte. Les champs non fournis indiquent `not supplied` ; la CLI transmet sa propre identité embarquée. |
| `report_dir` | `None` | Non défini signifie `default_report_dir()` : `~/.verum/crashes/` lorsque `HOME` (ou `USERPROFILE`) est résolu, et `$TMPDIR/verum-crashes` sinon — un conteneur CI sans tête utilise le second. Créé à l’installation pour que le gestionnaire de signaux n’ait pas à le faire. |
| `retention` | `50` | Les rapports les plus anciens sont supprimés par rotation après chaque écriture réussie — le mécanisme de rotation efface les plus anciens en premier selon `mtime`. |
| `capture_backtrace` | `true` | Force également `RUST_BACKTRACE=1` afin que le symboliseur capture les cadres même si l’utilisateur n’a pas défini la variable d’environnement. |
| `install_signal_handlers` | `true` | Unix : `SIGSEGV` / `SIGBUS` / `SIGILL` / `SIGFPE` / `SIGABRT` sur une pile de signaux alternative via `sigaltstack`. Windows : `SetUnhandledExceptionFilter`. Définissez à `false` si un processus hôte gère son propre gestionnaire. |
| `redact_sensitive_env` | `true` | Lorsqu’il vaut `true`, les variables d’environnement dont le nom correspond à `PASSWORD`/`SECRET`/`TOKEN`/`APIKEY`/`PRIVATE`/`SESSION`/`COOKIE`/`CREDENTIAL`/`AUTH`/`PASSPHRASE` (sous-chaîne insensible à la casse) s’affichent en `<redacted>` même si elles passent la liste d’inclusion. Ne le passez à `false` que dans les environnements de développement où vous avez besoin de l’environnement brut. |
| `issue_tracker_url` | `https://github.com/verum-lang/verum/issues/new` | Affichée verbatim sous la ligne « Please file an issue at: » lors d’un plantage. Les intégrateurs l’orientent vers leur propre suivi de bogues. |

Les outils en aval qui embarquent le compilateur doivent l’installer
avec un `app_name` et une `issue_tracker_url` qui leur sont propres afin
que leurs surfaces de plantage orientent les utilisateurs vers le bon
suivi de bogues. `app_name` se propage à travers chaque surface de rendu
exposée à l’utilisateur — en-tête de journal, ligne de compilation,
enveloppe JSON, marque stderr, indication `diagnose bundle` — si bien
qu’une seule surcharge personnalise tout le collecteur sans toucher au
code de rendu :

En pratique, un intégrateur construit un `CrashReporterConfig`, définit
`app_name` et `issue_tracker_url` avec ses propres identifiants, fournit
son `BuildIdentity` embarqué via `build`, et appelle
`verum_error.crash.install(cfg)`. La bibliothèque de gestion des erreurs
ne dérive pas l’identité de l’application depuis sa propre compilation ni
depuis les variables d’environnement à l’exécution.

L’en-tête met en majuscule la première lettre, de sorte que `myapp`
s’affiche `Myapp`. Le `app_name` en minuscules est utilisé verbatim dans
le préfixe stderr et l’indication `diagnose bundle`, conformément à la
convention shell des noms d’outils en minuscules.

## Paramètres de configuration du rendu {#render-configuration-knobs}

Les intégrateurs qui pilotent `verum_diagnostics::Renderer` directement
contrôlent la forme de la sortie via `RenderConfig`. Chaque champ
documenté est honoré par le consommateur (aucune option inerte) :

| Champ                | Défaut  | Ce qu’il active                                        |
|----------------------|---------|--------------------------------------------------------|
| `colors`             | `true`  | Codes d’échappement ANSI autour de la sévérité / des plages. |
| `context_lines`      | `2`     | Lignes affichées au-dessus / au-dessous de chaque ligne étiquetée. |
| `show_line_numbers`  | `true`  | Lorsqu’il vaut `false`, la marge comble avec des espaces de même largeur afin que l’alignement des barres verticales reste cohérent pour les analyseurs en aval. |
| `max_line_width`     | `120`   | Plafonne l’affichage des lignes source. Les lignes plus longues s’affichent avec un suffixe de points de suspension (découpage par nombre de caractères sûr pour UTF-8). `0` désactive la troncature. Borne la taille des diagnostics sur les sources minifiées. |
| `show_source`        | `true`  | Interrupteur principal du bloc d’extrait de fichier. |
| `show_suggestions`   | `true`  | Active ou désactive les suggestions de correction en ligne. |
| `show_doc_urls`      | `true`  | Active ou désactive les pieds de page URL `verum-lang.org/errors/<code>`. |
| `unicode_output`     | `true`  | Glyphes de tracé de cadres et flèches vs repli ASCII. |
| `terminal_width`     | `80`    | Miroir en lecture via `Renderer::terminal_width()`. Le moteur de rendu n’effectue pas lui-même de retour à la ligne souple (les terminaux s’en chargent gratuitement) ; la valeur est exposée pour que des compositeurs externes (serveurs LSP encapsulant en JSON-RPC, formateurs CI) puissent consulter la configuration. |
| `relative_paths`     | `false` | Lorsqu’il vaut `true`, l’en-tête d’extrait de fichier retire le préfixe CWD des chemins absolus. Revient au chemin d’origine en cas d’échec (erreur de lecture du CWD, point de montage différent, chemin non inclus dans le CWD). |

## Voir aussi {#see-also}

- **[Référence → Commandes CLI — `verum diagnose`](/fr/docs/reference/cli-commands#verum-diagnose)** — référence complète des drapeaux.
- **[Guides → Dépannage](/fr/docs/guides/troubleshooting)** — recettes pour les erreurs courantes.
- **[Communauté → Contribuer](/fr/docs/community/contributing)** — comment signaler un bogue du compilateur.
