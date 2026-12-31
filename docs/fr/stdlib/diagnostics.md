---
sidebar_position: 3
title: core.diagnostics
description: "Surface d’introspection d’exécution en lecture seule — PanicReport, vues d’allocation CBGR, anneau d’audit des capacités, trames d’appel et instantanés de tâches asynchrones."
status: partial
status_detail: "core-tests/diagnostics dispose d'une couverture partielle dans l'interpréteur sur PanicReport, la composition de Location et le formatage du contexte de panique ; les constructeurs d'exécution asynchrones TaskInfo et MemHeaderView restent suivis."
locale: "fr"
canonicalId: "stdlib/diagnostics"
canonicalSha256: "4d9a0e270849fc1a"
slug: "/fr/docs/stdlib/diagnostics"
---

# `core.diagnostics` {#core-diagnostics}

`core.diagnostics` est le module faîtier d’observabilité destiné aux utilisateurs de Verum (anneau 4, `language-services`, défini dans `core/diagnostics.vr`). Il réunit les surfaces d’introspection en lecture seule issues de trois couches inférieures en une cible d’importation stable unique et y ajoute `PanicReport` pour l’assemblage de vidages de panique multicouches :

| Module source | Anneau | Surface réexportée par `core.diagnostics` |
| --- | --- | --- |
| `core.base.panic` | 0 (`primitive`) | `PanicInfo`, `Location` |
| `core.mem.diagnostics` | 1 (`platform`) | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count`, `CallFrame`, `current_call_stack` |
| `core.mem.cap_audit` / `core.mem.cap_audit_ring` | 1 (`platform`) | `CapEvent`, `CapEventKind`, `CAP_AUDIT_RING_CAPACITY`, assistants `record_*`, fonctions de validation/interrogation/bascule de l’anneau |
| `core.async.diagnostics` | 3 (`runtime`) | `TaskInfo`, `TaskLifecycleState` |

Importez avec `mount` depuis `core.diagnostics` plutôt que d’accéder directement aux modules locaux de chaque couche, afin que le code applicatif et les crochets de panique restent isolés des changements d’organisation interne.

## Garanties de conception {#design-guarantees}

- **Instantanés en lecture seule.** Chaque type de diagnostic est un instantané de métadonnées passé par valeur. Aucun n’expose d’état d’exécution mutable, de continuation de tâche brute, de future ou de pointeur de charge utile `&unsafe T` susceptible de contourner le CBGR (références générationnelles à capacités) ou l’annulation asynchrone.
- **Sûr entre fils d’exécution.** Les valeurs d’instantané ne contiennent aucune référence empruntée vers une pile en panique ou une trame d’exécuteur active ; les rapports peuvent donc franchir les frontières de fils d’exécution et être sérialisés dans les journaux en toute sécurité.
- **Coût d’exécution optionnel.** Les réexportations ne coûtent rien lorsqu’elles ne sont pas référencées, et l’anneau d’audit des capacités démarre désactivé derrière une porte atomique (`enable_cap_audit` / `disable_cap_audit`) afin que le chemin critique CBGR conserve son budget de validation inférieur à 15 ns.

## Choisir une primitive de diagnostic {#choosing-a-diagnostic-primitive}

| Besoin | Primitive | Notes |
| --- | --- | --- |
| Assembler un vidage au site de panique combinant contexte de fil d’exécution, de tâche et CBGR | `PanicReport` (`PanicReport.from_info`, `format_panic_context`) | `Display` compact sur une seule ligne pour les chemins OOM ; vidage multi-sections pour les journaux de plantage |
| Inspecter les en-têtes d’allocation CBGR ou le nombre d’allocations actives | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count` | Instantanés en lecture seule par valeur sans exposer de pointeurs de charge utile `&unsafe` |
| Auditer à la demande les vérifications de capacité CBGR | `CapEvent`, `CapEventKind`, `enable_cap_audit` / `disable_cap_audit` | Désactivé par défaut derrière une porte atomique afin de préserver le chemin critique inférieur à 15 ns |
| Capturer les trames d’appel de la plus interne à la plus externe | `CallFrame`, `current_call_stack(skip)` | Passez `1` pour ignorer la trame du crochet de panique ou `0` pour commencer au site de capture |
| Prendre un instantané des métadonnées de tâche d’exécuteur asynchrone | `TaskInfo`, `TaskLifecycleState` | Instantané de métadonnées sûr entre fils d’exécution sans emprunter de continuations actives |
| Compteurs de production continus, histogrammes ou spans distribués | [`core.metrics`](/fr/docs/stdlib/metrics) / [`core.tracing`](/fr/docs/stdlib/tracing) | Utilisez des modules de télémétrie opérationnelle plutôt que des instantanés de diagnostic au plantage |

## Démarrage rapide {#quick-start}

Construisez un `PanicReport` à partir d’un `PanicInfo`, ajoutez-y le contexte de fil d’exécution, de tâche, de CBGR ou de pile d’appels disponible, puis formatez-le soit comme entrée de journal compacte sur une seule ligne (`Display`), soit comme vidage détaillé multi-sections (`format_panic_context`) :

```verum
mount core.diagnostics.{PanicReport, PanicInfo, Location};

fn main() {
    let info = PanicInfo {
        message: "index out of bounds".clone(),
        location: Maybe.Some(Location.new("src/buffer.vr".clone(), 42, 13)),
    };

    let report = PanicReport.from_info(info)
        .with_thread_name("worker-3".clone());

    // Résumé sur une seule ligne via Display :
    // [FATAL] panic[msg=index out of bounds,thread=worker-3]
    print(f"[FATAL] {report}");

    // Vidage indenté multi-sections :
    print(report.format_panic_context());
}
```

## `PanicReport` {#panicreport}

`PanicReport` est l’enregistrement d’assemblage du module faîtier pour les vidages au site de panique. Seul `info` est obligatoire ; chaque autre champ reflète un contexte qui peut exister ou non au site de panique (code synchrone vs tâche d’exécuteur vs violation de pointeur CBGR).

```verum
public type PanicReport is {
    public info: PanicInfo,
    public task: Maybe<TaskInfo>,
    public header: Maybe<MemHeaderView>,
    public call_stack: List<CallFrame>,
    public thread_name: Text,
};
```

| Champ | Signification |
| --- | --- |
| `info` | Toujours présent. Message de panique et `Location` source optionnelle. |
| `task` | Instantané de tâche asynchrone lorsque la panique s’est produite dans une tâche pilotée par l’exécuteur avec diagnostics de tâche disponibles. |
| `header` | Instantané d’allocation CBGR lorsqu’une opération sur pointeur (utilisation après libération, violation de capacité) a déclenché la panique et disposait d’un accès à `AllocationHeader`. |
| `call_stack` | Trames d’appel dans l’ordre de la plus interne à la plus externe (correspondant à `current_call_stack`). Vide lorsque le parcours de trames est indisponible ou ignoré. |
| `thread_name` | Étiquette du fil d’exécution du système d’exploitation lorsqu’elle est définie. Un `Text` vide est considéré comme sans nom. |

### Constructeurs, monteurs et prédicats {#constructors-builders-and-predicates}

```verum
implement PanicReport {
    public fn from_info(info: PanicInfo) -> PanicReport;

    public fn with_task(mut self, task: TaskInfo) -> PanicReport;
    public fn with_header(mut self, header: MemHeaderView) -> PanicReport;
    public fn with_call_stack(mut self, frames: List<CallFrame>) -> PanicReport;
    public fn with_thread_name(mut self, name: Text) -> PanicReport;

    public fn has_task(&self) -> Bool;
    public fn has_header(&self) -> Bool;
    public fn has_thread_name(&self) -> Bool;
    public fn has_call_stack(&self) -> Bool;

    public fn format_panic_context(&self) -> Text;
}
```

- `from_info(info)` crée un rapport minimal où `task` et `header` valent `Maybe.None`, `call_stack` est vide et `thread_name` est vide (`has_*()` retournent tous `false`).
- `with_thread_name("")` laisse `has_thread_name()` retourner `false`.
- `with_call_stack(current_call_stack(1))` ignore la trame du crochet de panique elle-même ; passez `0` pour commencer à l’appel de capture.

### Protocoles de formatage {#formatting-protocols}

- **`format_panic_context(&self) -> Text`** produit un vidage multi-sections commençant par `PanicReport at panic site:`, avec des sections indentées de deux espaces dans l’ordre : `panic`, `at` (lorsque `info.location()` vaut `Some`), `thread`, `task` (via `TaskInfo.format_panic_context`), `header` (via `MemHeaderView.format_panic_context`) et `call stack` (`#0`, `#1`, …). Comme il construit un `Text` possédé, les gestionnaires de panique sur chemin de rupture mémoire (OOM) doivent préférer `Display` ou les formateurs individuels de composants.
- **`Display`** émet une ligne unique adaptée aux journaux : `panic[msg=<msg>,thread=<name>,task=<id>,alloc_gen=<gen>]`, en omettant tout segment optionnel absent.
- **`Debug`** émet un vidage structuré multiligne déléguant à l’implémentation `Debug` de chaque composant présent.

## Identité de panique (`PanicInfo` et `Location`) {#panic-identity-panicinfo-and-location}

Réexportés depuis `core.base.panic` :

```verum
public type Location is {
    public file: Text,
    public line: Int,
    public column: Int,
};

public type PanicInfo is {
    public message: Text,
    public location: Maybe<Location>,
};
```

| Type / Méthode | Signature / Comportement |
| --- | --- |
| `Location.new` | `fn new(file: Text, line: Int, column: Int) -> Location` |
| `Location` (`Display`, `Debug`) | Formate sous la forme `file:line:column`. |
| `PanicInfo.new` | `fn new(message: Text, location: Maybe<Location>) -> PanicInfo` |
| `PanicInfo.message` | `fn message(&self) -> &Text` |
| `PanicInfo.location` | `fn location(&self) -> Maybe<&Location>` |
| `PanicInfo` (`Debug`) | Formate sous la forme `PanicInfo { message: ..., at file:line:column }` (en omettant `at` lorsque `location` vaut `Maybe.None`). |

## Introspection d’allocation CBGR (`MemHeaderView`) {#cbgr-allocation-introspection-memheaderview}

Réexporté depuis `core.mem.diagnostics`, `MemHeaderView` capture un instantané cohérent avec ordonnancement Acquire d’un `AllocationHeader` CBGR de 32 octets sans exposer aucun pointeur brut vers les données utilisateur.

```verum
public type MemHeaderView is {
    public generation: UInt32,
    public epoch: UInt16,
    public capabilities: UInt16,
    public size: UInt32,
    public alignment: UInt32,
    public type_id: UInt32,
    public flags: UInt32,
    public ref_count: UInt32,
};
```

| Élément | Signature / Comportement |
| --- | --- |
| `MemHeaderView.from_header` | `fn from_header(header: &AllocationHeader) -> MemHeaderView` — charge `generation`/`epoch` via le chemin rapide Acquire et capture les capacités, champs de disposition, drapeaux et compteur de références. |
| `MemHeaderView.from_user_ptr` | `unsafe fn from_user_ptr(ptr: &unsafe Byte) -> MemHeaderView` — remonte de `HEADER_SIZE` (32 octets) depuis un pointeur utilisateur géré par CBGR. |
| `header_view_of` | `unsafe fn header_view_of(ptr: &unsafe Byte) -> Maybe<MemHeaderView>` — retourne `Maybe.None` pour un pointeur nul ; sinon capture l’en-tête associé à `ptr`. Point d’entrée recommandé pour les crochets de panique. |
| `generation(&self)` / `flags(&self)` | Accesseurs retournant `UInt32`. |
| `can_read(&self)` / `can_write(&self)` / `can_mutate(&self)` / `can_revoke(&self)` | Prédicats sur les bits de capacité (`CAP_READ`, `CAP_WRITE`, `CAP_MUTABLE`, `CAP_REVOKE`). |
| `total_bytes(&self)` | `HEADER_SIZE + self.size as Int` (octets d’en-tête plus charge utile). |
| `format_panic_context(&self)` | Bloc d’en-tête CBGR indenté de deux espaces pour les vidages de panique. |
| `Display` / `Debug` | Ligne unique `alloc[gen=...,epoch=...,size=...,cap=0x...,refs=...]` (`Display`) et détail multiligne des champs (`Debug`). |
| `live_allocations()` | `fn live_allocations() -> List<MemHeaderView>` — frontière d’énumération au format stable. |
| `live_allocation_count()` | `fn live_allocation_count() -> Int` — frontière de comptage des allocations actives au format stable. |

## Piles d’appels (`CallFrame` et `current_call_stack`) {#call-stacks-callframe-and-currentcallstack}

Réexporté depuis `core.mem.diagnostics`, `CallFrame` représente une trame passée par valeur dans une pile d’appels ordonnée de la plus interne à la plus externe :

```verum
public type CallFrame is {
    public function: Text,
    public file: Text,
    public line: Int,
    public column: Int,
    public instruction_pointer: UInt64,
};
```

| Élément | Signature / Comportement |
| --- | --- |
| `CallFrame.from_ip` | `fn from_ip(ip: UInt64) -> CallFrame` — construit une trame non symbolisée à partir d’une adresse de retour brute ou d’un décalage d’instruction VBC (`0` est réservé comme sentinelle d’absence de trame). |
| `CallFrame.new` | `fn new(function: Text, file: Text, line: Int, column: Int, instruction_pointer: UInt64) -> CallFrame` — construit une trame symbolisée. |
| `is_symbolicated(&self)` | Retourne `true` lorsque `function` est non vide. |
| `Display` / `Debug` | `Display` formate `function (file:line:column)` lorsque la trame est symbolisée, ou `<unsymbolicated 0xIP>` sinon. |
| `current_call_stack(skip)` | `fn current_call_stack(skip: Int) -> List<CallFrame>` — capture les trames de la plus interne à la plus externe en ignorant les `skip` premières trames. |

:::note{title="Fonctions frontières en attente de producteurs d’exécution"}
`live_allocations()`, `live_allocation_count()` et `current_call_stack(skip)` sont des frontières d’API au format stable dont les crochets d’exécution côté producteur ne sont pas encore câblés. Tant que l’index auxiliaire global d’allocations et les parcours de trames VBC (Verum Bytecode) Niveau 0 / DWARF Niveau 1 ne sont pas intégrés, `live_allocations()` et `current_call_stack(_)` retournent une `List` vide, et `live_allocation_count()` retourne `0`. Un résultat vide signifie donc que le producteur est inactif, et non qu’il n’existe aucune allocation ni aucune trame.
:::

## Anneau d’audit des capacités CBGR (`CapEvent` et `CapEventKind`) {#cbgr-capability-audit-ring-capevent-and-capeventkind}

Là où `MemHeaderView` capture l’état courant d’une allocation, l’anneau d’audit des capacités enregistre un historique borné des transitions d’état CBGR validées pour le débogage forensique des bogues d’utilisation après libération, de double révocation, de restriction de capacité et de comptage de références.

### `CapEventKind` {#capeventkind}

```verum
public type CapEventKind is
    | Revoke
    | Attenuate
    | RefIncr
    | RefDecr
    | GenBump
    | EpochAdvance;
```

Implémente `Display` (noms en snake-case : `revoke`, `attenuate`, `ref_incr`, `ref_decr`, `gen_bump`, `epoch_advance`), `Debug`, `PartialEq` et `Eq`.

| Variante | Transition enregistrée |
| --- | --- |
| `Revoke` | CAS `try_revoke` réussi (génération incrémentée ; les accès concurrents échoués n’émettent rien). |
| `Attenuate` | Restriction monotone de capacité via `attenuate_capabilities`. |
| `RefIncr` | Incrémentation du compteur de références sur chemin lent (les emprunts `&checked` ne modifient pas `ref_count`). |
| `RefDecr` | Décrémentation du compteur de références. |
| `GenBump` | `increment_generation` explicite lors de la réutilisation d’un segment. |
| `EpochAdvance` | Avance globale d’époque lors du bouclage de génération (`ptr_id == 0` ; le delta d’époque est porté dans les champs `capabilities_before` / `capabilities_after`). |

### `CapEvent` {#capevent}

```verum
public type CapEvent is {
    public kind: CapEventKind,
    public seq: UInt64,
    public ptr_id: UInt64,
    public generation_before: UInt32,
    public generation_after: UInt32,
    public capabilities_before: UInt16,
    public capabilities_after: UInt16,
    public timestamp_ns: UInt64,
};
```

| Méthode | Signature / Comportement |
| --- | --- |
| `CapEvent.new` | `fn new(kind, ptr_id, generation_before, generation_after, capabilities_before, capabilities_after, timestamp_ns) -> CapEvent` — construit un événement non validé (`seq == 0`). |
| `sequence(&self)` | Retourne le numéro de séquence monotone attribué par l’anneau (`0` avant validation). |
| `is_committed(&self)` | Retourne `self.seq != 0`. |
| `bumped_generation(&self)` | Retourne `true` pour `CapEventKind.Revoke` et `CapEventKind.GenBump`. |
| `modified_capabilities(&self)` | Retourne `true` pour `CapEventKind.Revoke` et `CapEventKind.Attenuate`. |
| `cleared_capabilities(&self)` | Retourne `self.capabilities_before & !self.capabilities_after`. |
| `format_panic_context(&self)` | Bloc d’événement d’audit indenté de deux espaces pour les vidages de panique. |
| `Display` / `Debug` | Ligne unique `cap_event[seq=...,kind=...,ptr=0x...,gen=...->...,cap=0x...->0x...]` (`Display`) et vidage multiligne (`Debug`). |

### Contrôles, enregistreurs et lecteurs du tampon circulaire {#ring-buffer-controls-recorders-and-readers}

Réexportés sous des noms stables depuis `core.mem.cap_audit_ring` :

| Élément | Signature | Rôle |
| --- | --- | --- |
| `CAP_AUDIT_RING_CAPACITY` | `const CAP_AUDIT_RING_CAPACITY: Int = 256` | Capacité fixe (puissance de deux) en emplacements de l’anneau d’audit global. |
| `enable_cap_audit` | `fn enable_cap_audit()` | Positionne avec ordonnancement Release le drapeau d’enregistrement à actif (idempotent). |
| `disable_cap_audit` | `fn disable_cap_audit()` | Désactive les nouvelles validations ; les événements déjà validés restent lisibles. |
| `cap_audit_is_enabled` | `fn cap_audit_is_enabled() -> Bool` | Vérification relaxée sur chemin critique indiquant si l’enregistrement est actif. |
| `commit_cap_event` | `fn commit_cap_event(event: CapEvent) -> UInt64` | Retourne `0` lorsque désactivé ; sinon réserve un numéro de séquence monotone, publie dans l’anneau sans verrou et retourne la séquence attribuée. |
| `recent_cap_events` | `fn recent_cap_events(n: Int) -> List<CapEvent>` | Capture jusqu’à `n` (borné à `CAP_AUDIT_RING_CAPACITY`) événements validés les plus récents par ordre croissant de `seq`, en ignorant les emplacements actuellement occupés ou écrasés. |
| `cap_event_count` | `fn cap_event_count() -> UInt64` | Retourne le plus grand numéro de séquence réservé depuis le démarrage du processus. |
| `record_revoke` | `fn record_revoke(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Enregistre une transition `CapEventKind.Revoke`. |
| `record_attenuate` | `fn record_attenuate(ptr_id: UInt64, generation: UInt32, capabilities_before: UInt16, capabilities_after: UInt16, timestamp_ns: UInt64) -> UInt64` | Enregistre une transition `CapEventKind.Attenuate`. |
| `record_ref_incr` | `fn record_ref_incr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Enregistre une transition `CapEventKind.RefIncr`. |
| `record_ref_decr` | `fn record_ref_decr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Enregistre une transition `CapEventKind.RefDecr`. |
| `record_gen_bump` | `fn record_gen_bump(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Enregistre une transition `CapEventKind.GenBump`. |
| `record_epoch_advance` | `fn record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16, timestamp_ns: UInt64) -> UInt64` | Enregistre une transition globale `CapEventKind.EpochAdvance`. |

```verum
mount core.diagnostics.{
    enable_cap_audit, disable_cap_audit,
    record_attenuate, recent_cap_events,
};
mount core.mem.capability.{CAP_READ, CAP_WRITE};

fn inspect_recent_capability_events() {
    enable_cap_audit();

    let _seq = record_attenuate(
        0x1000,
        1,
        CAP_READ | CAP_WRITE,
        CAP_READ,
        0,
    );

    let events = recent_cap_events(16);
    for event in events {
        print(f"{event}");
    }

    disable_cap_audit();
}
```

## Introspection des tâches asynchrones (`TaskInfo` et `TaskLifecycleState`) {#async-task-introspection-taskinfo-and-tasklifecyclestate}

Réexportés depuis `core.async.diagnostics`, ces types fournissent une projection effacée en type de l’état des tâches de l’exécuteur, adaptée aux tables de tâches hétérogènes et aux rapports de panique.

### `TaskLifecycleState` {#tasklifecyclestate}

```verum
public type TaskLifecycleState is
    | Pending
    | Running
    | Parked
    | Completed
    | Cancelled
    | Failed;
```

Implémente `Display` (en minuscules : `pending`, `running`, `parked`, `completed`, `cancelled`, `failed`), `Debug`, `PartialEq` et `Eq`. `Completed`, `Cancelled` et `Failed` sont des états terminaux.

### `TaskInfo` {#taskinfo}

Les cinq champs de `TaskInfo` sont privés ; construisez les valeurs via `TaskInfo.new` et lisez les champs à l’aide des accesseurs publics ci-dessous :

```verum
public type TaskInfo is {
    id: TaskId,
    state: TaskLifecycleState,
    name: Text,
    poll_count: Int,
    last_error: Text,
};
```

| Méthode | Signature / Comportement |
| --- | --- |
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` |
| `id(&self)` | Retourne `&TaskId` (appelez `.as_int()` pour obtenir l’identifiant numérique de la tâche). |
| `state(&self)` | Retourne `&TaskLifecycleState` — l’état actuel du cycle de vie de la tâche. |
| `name(&self)` | Retourne `&Text` — le nom de diagnostic de la tâche (vide lorsqu’elle est sans nom). |
| `poll_count(&self)` | Retourne `Int` — le nombre total d’appels d’interrogation effectués par la tâche jusqu’ici. |
| `last_error(&self)` | Retourne `&Text` — la dernière description d’échec enregistrée (vide lorsqu’il n’y en a aucune). |
| `is_terminal(&self)` | Retourne `true` pour `Completed`, `Cancelled` ou `Failed` ; `false` pour `Pending`, `Running` ou `Parked`. |
| `format_panic_context(&self)` | Bloc de tâche asynchrone indenté de deux espaces (inclut `last_error` lorsqu’il est non vide). |
| `Display` / `Debug` | Ligne unique `task[id=...,state=...,polls=...,name=...]` (`Display`) et vidage structuré multiligne (`Debug`). |

## État de conformité {#conformance-status}

| Module | Statut | Suite de conformité |
| --- | --- | --- |
| `core/diagnostics.vr` | **partial** | [core-tests/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/diagnostics) — couvre `PanicReport.from_info`, `with_thread_name`, les prédicats `has_*`, `format_panic_context`, `Display`/`Debug` et la composition de `Location` sur l’interpréteur. Les chemins d’intégration `with_task`, `with_header` et `with_call_stack` en direct, les tests du module faîtier d’audit des capacités et la parité AOT native restent ouverts. |

Voir [la convention de statut](/fr/docs/stdlib/status-convention) pour la définition des étiquettes.

## Documentation connexe {#related-documentation}

- [`core.mem`](/fr/docs/stdlib/mem) — allocateur CBGR, `AllocationHeader` et masques de capacités.
- [`core.async`](/fr/docs/stdlib/async) — tâches, exécuteurs, nurseries et annulation.
- [`core.tracing`](/fr/docs/stdlib/tracing) — traçage distribué compatible OpenTelemetry.
- [`core.metrics`](/fr/docs/stdlib/metrics) — compteurs, jauges et histogrammes compatibles Prometheus.
- [Diagnostics de plantage](/fr/docs/tooling/diagnostics) — rapports de plantage au niveau de la chaîne d’outils et `verum diagnose`.
