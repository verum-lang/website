---
sidebar_position: 33
title: script
description: "Scriptage embarqué — un programme hôte Verum compile et exécute des scripts Verum à l’exécution, dans le même processus, sur le même interpréteur VBC."
status: partial
status_detail: "Les tests de régression de l’interpréteur couvrent les rappels hôtes capturés et génériques, l’identité de l’hôte et la durée de vie du handle Engine. Session, Outcome et World conservent d’anciens chemins à handles bruts ; cela n’établit ni un bac à sable complet ni une parité avec le mode natif."
locale: "fr"
canonicalId: "stdlib/script"
canonicalSha256: "ecb42bd2b82df6a2"
slug: "/fr/docs/stdlib/script"
---

# `core.script` — Verum en tant que son propre langage de script {#core-script-verum-as-its-own-scripting-language}

Un programme hôte Verum peut compiler et exécuter des **scripts** Verum à
l’exécution, dans le même processus, sur le même interpréteur VBC que celui
sur lequel s’exécute l’hôte lui-même.

`Engine` compile le code source via le point d’extension du compilateur installé
sur l’hôte et l’exécute dans un interpréteur. Sans ce point d’extension,
l’évaluation de code source signale `CompilerUnavailable` ; l’exécution d’un
module déjà compilé constitue une opération distincte. L’embarquement en mode
natif requiert sa propre intégration compilateur/runtime.

En code natif, le moteur bas niveau `core.intrinsics.runtime.scripting` signale
directement cet échec. `script_engine_eval` produit un résultat (`outcome`) pour
lequel `script_outcome_is_ok` vaut `false` et `script_engine_last_error_kind`
sur le moteur renvoie `4` (`ErrorKind.Unavailable`). Chaque résultat en échec
reste lisible après la libération du moteur. Libérez chaque résultat avec
`script_outcome_free` et chaque moteur avec `script_engine_free`. Passer un
handle expiré ou un handle de mauvais type déclenche une erreur d’exécution.

```verum
mount core.script.{Engine, ScriptValue, ScriptResult};

fn main() {
    let engine = Engine.new();
    match engine.eval("fn main() -> Int { 42 }") {
        ScriptResult.Ok(ScriptValue.Int(value)) => assert(value == 42),
        _ => panic("script failed"),
    }
}
```

## Surface de l’API publique {#public-api-surface}

`core.script` réexporte six types principaux depuis `core.script.engine` :

| Type | Rôle |
|---|---|
| `Engine` | Interface hôte affine de compilation et d’exécution (`new`, `sandboxed`, `set_*`, `register`, `eval`, `call`, `call_args`, `load`, `link`, `link2`, `stdout`, `last_error`, `last_error_kind`). |
| `Session` | Handle affine compilé une fois sur un ou plusieurs scripts liés partageant un tas (`Session.call(fn_name)`). |
| `World` | Environnement d’évaluation affine persistant dont la table et le tas partagés se conservent entre les appels `World.eval(source)` (`World.new`, `World.eval`). |
| `ScriptValue` | Valeur sérialisée à la frontière hôte/script : `Nil`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `Text(Text)`, `List(List<ScriptValue>)`, `Map(List<(ScriptValue, ScriptValue)>)`, `Unknown`. |
| `ScriptResult` | Résultat d’évaluation : `Ok(ScriptValue)` ou `Err(Text)`. |
| `ErrorKind` | Catégorie d’échec structurée renvoyée par `Engine.last_error_kind()` : `NoError`, `Compile`, `Runtime`, `NotFound`, `Unavailable`, `Internal`. |

Créez un moteur à ressources bornées avec
`Engine.sandboxed(memory_limit, instruction_limit, time_limit_ms)` (passer `0`
laisse une limite individuelle non bornée). Transmettez des valeurs de l’hôte
à un script avant `eval` ou `call` à l’aide de `set_int`, `set_text`,
`set_bool`, `set_float`, `set_list` et `set_map`, et inspectez la sortie
capturée du script via `engine.stdout()`.

## Rappels hôtes {#host-callbacks}

`Engine.register(name, callback)` accepte `fn(Int) -> Int`. Un rappel conserve
son environnement capturé ainsi que les arguments génériques lexicaux requis
par son corps, y compris les fermetures imbriquées. L’enregistrement préserve
la valeur appelable ; il ne transforme pas une fermeture en identifiant de
fonction nue.

Un rappel est lié à son interpréteur hôte et à son module d’origine. Un hôte
étranger, un hôte expiré ou une réinitialisation de l’hôte invalide cette
autorité. Les erreurs de rappel se propagent à travers l’évaluation du script.
Les opérations du moteur utilisent des handles détenus par l’interpréteur et
un bail d’exécution exclusif : les handles périmés et les accès réentrants à
un moteur actif sont refusés.

## Les trois handles affines {#the-three-affine-handles}

`Engine`, `Session` et `World` sont déclarés `affine`. `Engine` constitue
l’interface de compilation et d’exécution. `Session`, obtenue via `load`,
`link` ou `link2`, conserve les scripts compilés et leur état partagé entre les
appels `Session.call` sans recompiler. `World` fournit un environnement
d’évaluation partagé persistant d’un appel `World.eval` de script complet à
l’autre.

Ces déclarations n’établissent pas à elles seules la sûreté des handles à
l’exécution. Le registre de handles vérifiés couvre `Engine` ; les interfaces
`Session`, `World` et de résultat (`outcome`) utilisent des chemins à handles
bruts nécessitant une validation distincte de durée de vie.

## Frontières de valeurs et portée de validation {#value-boundaries-and-validation-scope}

Les rappels hôtes s’exécutent sur l’état de leur hôte d’origine. L’évaluation de
script utilise son propre état d’interpréteur ; un modèle d’exécution partagé
n’implique pas que toute valeur puisse traverser les tas sans conversion.

`Engine.call_args` prend en charge les arguments scalaires autonomes. Les
arguments `Text`, `List` et `Map` nécessitent une reconstruction côté script
(ou un passage via les accesseurs globaux de l’hôte `set_text`, `set_list` et
`set_map`). Les valeurs visibles à travers un `World` partagé utilisent une
interface distincte et n’établissent pas la prise en charge des arguments
positionnels composites dans `call_args`.

L’application des capacités dépend également du point d’entrée. Le chemin
d’exécution des résultats du moteur installe sa politique de capacités
(`ScriptCaps`) ; les sessions compilées et les mondes imbriqués n’héritent pas
uniformément de cette autorité. Réutiliser l’interpréteur ne suffit pas à
établir l’isolation en bac à sable. Voir
[les limites d’application du mode script](/fr/docs/getting-started/script-mode#enforcement-limits).

Les tests de régression de l’interpréteur sur les rappels et les handles se
trouvent dans
[`script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs).
Ils couvrent le wrapper `Engine`, les rappels génériques capturés et imbriqués,
la propriété invalide de l’hôte, les échecs de rappel et les handles périmés.
Ils n’établissent ni la conformité complète du module, ni l’isolation de
scripts non fiables, ni la parité avec l’embarquement en mode natif.

## Scripts autonomes et auxiliaires shell {#standalone-scripts-and-shell-helpers}

`core.script` embarque l’exécution de scripts au sein d’un programme hôte Verum
actif. Pour les scripts autonomes en ligne de commande — des fichiers `.vr` sans
code répétitif lancés avec un shebang `#!/usr/bin/env verum` ou un en-tête TOML
`// /// script`, exécutés dans l’interpréteur de niveau 0 ou en AOT de niveau 1
avec mise en cache adressée par le contenu via `ScriptCache`
(`~/.verum/script-cache/` et `~/.verum/script-aot-cache/`) — voir
[Mode script](/fr/docs/getting-started/script-mode).

Pour les arguments de processus, les fonctions auxiliaires de sortie et
l’amorçage des permissions d’en-tête dans les scripts shell (`args`, `arg`,
`args_count`, `exit`, `exit_success`, `exit_failure`, `die`, `bootstrap`,
`bootstrap_from_file`, `script_main`), utilisez `core.shell.script` — documenté
dans [core.shell](/fr/docs/stdlib/shell).
