---
sidebar_position: 33
title: script
description: "Scriptage embarqué — un programme hôte Verum compile et exécute des scripts Verum à l’exécution, dans le même processus, sur le même interpréteur VBC."
status: partial
status_detail: "Les tests de régression de l’interpréteur couvrent les rappels hôtes capturés et génériques, l’identité de l’hôte et la durée de vie du handle Engine. Session, Outcome et World conservent d’anciens chemins à handles bruts ; cela n’établit ni un bac à sable complet ni une parité avec le mode natif."
locale: "fr"
canonicalId: "stdlib/script"
canonicalSha256: "0f2aada33186dd21"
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

En code natif, le moteur bas niveau `core.intrinsics.runtime.scripting` peut
signaler cet échec. `script_engine_eval` produit un résultat (`outcome`) pour
lequel `script_outcome_is_ok` vaut `false` et `script_engine_last_error_kind`
sur le moteur renvoie 4. Chaque résultat en échec reste lisible après la
libération du moteur. Libérez chaque résultat avec `script_outcome_free` et
chaque moteur avec `script_engine_free`. Passer un handle expiré ou un handle
de mauvais type déclenche une erreur d’exécution.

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

`Engine`, `Session` et `World` sont déclarés affines. `Engine` constitue
l’interface de compilation et d’exécution. `Session`, obtenue via `load`,
`link` ou `link2`, conserve un script compilé et son état d’un appel à
l’autre. `World` fournit un environnement partagé.

Ces déclarations n’établissent pas à elles seules la sûreté des handles à
l’exécution. Le registre de handles vérifiés couvre actuellement `Engine` ; les
interfaces `Session`, `World` et de résultat (`outcome`) contiennent encore des
chemins à handles bruts nécessitant une validation distincte de durée de vie.

## Frontières de valeurs et portée de validation {#value-boundaries-and-validation-scope}

Les rappels hôtes s’exécutent sur l’état de leur hôte d’origine. L’évaluation de
script utilise son propre état d’interpréteur ; un modèle d’exécution partagé
n’implique pas que toute valeur puisse traverser les tas sans conversion.

`Engine.call_args` prend actuellement en charge les arguments scalaires
autonomes. Les arguments `Text`, `List` et `Map` nécessitent une reconstruction
côté script. Les valeurs visibles à travers un `World` partagé relèvent d’une
interface distincte et n’établissent pas la prise en charge de ces arguments
d’appel.

L’application des capacités dépend également du point d’entrée. Le chemin
d’exécution des résultats du moteur installe sa politique de capacités ; les
sessions compilées et les mondes imbriqués n’héritent pas encore uniformément
de cette autorité. Réutiliser l’interpréteur ne suffit pas à établir
l’isolation en bac à sable. Voir
[les limites d’application du mode script](/fr/docs/getting-started/script-mode#enforcement-limits).

Les tests de régression de l’interpréteur sur les rappels et les handles se
trouvent dans
[`script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs).
Ils couvrent le wrapper `Engine` réel, les rappels génériques capturés et
imbriqués, la propriété invalide de l’hôte, les échecs de rappel et les handles
périmés. Ils n’établissent ni la conformité complète du module, ni l’isolation
de scripts non fiables, ni la parité avec l’embarquement en mode natif.
