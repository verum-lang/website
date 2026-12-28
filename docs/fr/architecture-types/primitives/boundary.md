---
sidebar_position: 3
title: "Boundary — trafic typé inter-cogs"
description: "La primitive Boundary : chaque message qui franchit le bord d’un cog passe par une discipline typée de sortes de messages, d’invariants, d’encodage filaire et de couche physique."
slug: "/fr/docs/architecture-types/primitives/boundary"
locale: "fr"
canonicalId: "architecture-types/primitives/boundary"
canonicalSha256: "ac4162aa954df659"
---

# Boundary — trafic typé inter-cogs {#boundary-typed-cross-cog-traffic}

Une **frontière** (*boundary*) dans ATS-V est le bord d’un cog : le point
où les données passent de l’intérieur du cog vers l’extérieur (ou
réciproquement). L’enregistrement `Boundary` décrit *ce qui* traverse le
bord et *selon quelle discipline*. Là où la [primitive Capability](./capability.md)
répond à « que peut *faire* ce cog ? », la primitive Boundary répond à
« qu’est-ce qui traverse les *bords* du cog, et comment ? ».

Les frontières sont typées et vérifiées à travers la bande d’anti-patrons
d’ontologie : [`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012)
(invariant déclaré dans `preserves` non respecté),
[`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)
(type de message inter-modules non déclaré), et
[`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014)
(frontière réseau sans `AuthenticatedFirst`).

## 1. L’enregistrement Boundary {#1-the-boundary-record}

```verum
public type Boundary is {
    messages_in:        List<MessageType>,
    messages_out:       List<MessageType>,
    capability_handoff: List<Capability>,
    invariants:         List<BoundaryInvariant>,
    wire_encoding:      WireEncoding,
    physical_layer:     BoundaryPhysicalLayer,
};
```

Six champs dans `core.architecture.types.Boundary` (reflétant
`verum_kernel::arch::Boundary`), chacun portant une facette distincte de la
discipline de franchissement de frontière.

## 2. `MessageType` — quelles sortes de messages traversent {#2-messagetype-what-kinds-of-message-cross}

```verum
public type MessageType is
    | TypedMessage(Text, Text)
    | CapabilityTransfer(Text)
    | ControlFrame(Text)
    | RawMessage;
```

Quatre variantes (reflétées côté noyau sous les formes
`Typed { name, schema_hash }`, `CapabilityTransfer { capability_tag }`,
`Control { kind }` et `Raw`) :

- **`TypedMessage(name, schema_hash)`** — une valeur structurée dotée d’un
  nom stable et d’un identifiant de schéma (par ex.,
  `("UserCreated", "user_v3.proto")`). Le cas standard pour les messages
  applicatifs.
- **`CapabilityTransfer(capability_tag)`** — une capacité transmise à travers
  la frontière. Les capacités franchissant une frontière sont suivies
  séparément des données et exposées dans les audits architecturaux.
- **`ControlFrame(kind)`** — trames de niveau protocole (`ack`, `ping`,
  poignée de main, battement de cœur) qui transportent des signaux de contrôle
  dans le protocole.
- **`RawMessage`** — octets opaques ; utilisé pour les protocoles étrangers
  dont le schéma est inconnu du vérificateur.

Une `Boundary` qui liste `RawMessage` dans son `messages_in` accepte des
octets opaques et renonce à une vérification de schéma plus stricte sur ces
messages. Envoyer ou recevoir un type de message non déclaré à travers une
frontière déclenche
[`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013).

## 3. `BoundaryInvariant` — ce qui doit tenir à travers la frontière {#3-boundaryinvariant-what-must-hold-across-the-edge}

```verum
public type BoundaryInvariant is
    | AllOrNothing
    | DeterministicSerialisation
    | AuthenticatedFirst
    | BackpressureHonoured
    | CustomInvariant(Text);
```

Cinq invariants canoniques :

- **`AllOrNothing`** — atomique : soit le message entier traverse le bord,
  soit rien ne le traverse. Les lectures partielles de messages entrants ou
  les écritures partielles de messages sortants violent cet invariant.
- **`DeterministicSerialisation`** — la même valeur se sérialise toujours en
  les mêmes octets. Les encodages non canoniques (par exemple, un ordre
  d’itération non ordonné de `Map` dans une charge utile sérialisée) violent
  cet invariant.
- **`AuthenticatedFirst`** — l’authentification s’achève avant que le moindre
  octet de charge utile ne soit traité. Dans le vérificateur d’anti-motifs
  du noyau (`verum_kernel::arch_anti_pattern`), une frontière réseau qui omet
  `AuthenticatedFirst` déclenche
  [`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014),
  et une entrée d’invariant en échec déclenche
  [`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012).
  (Aujourd’hui, ces trois vérifications de frontière — `AP-012`, `AP-013`,
  `AP-014` — sont exercées via `arch_probe` et les tests unitaires du
  noyau ; `phase_ats_v` et `verum audit --arch-corpus` n’alimentent pas
  encore leurs entrées `DiagnosticContext` à partir des parcours de corps de
  fonctions.)
- **`BackpressureHonoured`** — les écritures sortantes respectent les signaux
  de contrôle de flux sans files non bornées ; le violer déclenche
  `AP-012 InvariantViolation`.
- **`CustomInvariant(name)`** — invariant nommé propre au projet, résolu au
  moment de l’audit.

## 4. `WireEncoding` — comment les octets sont disposés {#4-wireencoding-how-bytes-are-laid-out}

```verum
public type WireEncoding is
    | VerumNative
    | ProtoBuf(Text)
    | JsonEncoding(Text)
    | MsgPack
    | RawBytes;
```

Cinq encodages (reflétés côté noyau sous les formes `VerumNative`,
`ProtoBuf { schema_path }`, `Json { schema_url }`, `MsgPack` et
`RawBytes`) :

- **`VerumNative`** — l’encodage binaire canonique de Verum ; la valeur par
  défaut pour le trafic intra-Verum.
- **`ProtoBuf(schema_path)`** — Protocol Buffers référençant un chemin de
  schéma `.proto`.
- **`JsonEncoding(schema_url)`** — JSON référençant une URL ou une
  spécification JSON Schema.
- **`MsgPack`** — encodage MessagePack.
- **`RawBytes`** — octets opaques ; signalés sauf justification explicite.

L’encodage filaire interagit avec `BoundaryInvariant` : `VerumNative` prend
directement en charge la sérialisation déterministe, tandis que `JsonEncoding`
exige une étape explicite de canonisation (telle que le tri des clés) pour
respecter `DeterministicSerialisation`.

## 5. `BoundaryPhysicalLayer` — où réside la frontière {#5-boundaryphysicallayer-where-the-boundary-lives}

```verum
public type BoundaryPhysicalLayer is
    | Intracrate
    | Intracess
    | Ipc
    | NetworkLayer;
```

Quatre couches physiques (le côté noyau nomme la quatrième variante
`BoundaryPhysicalLayer::Network`) :

- **`Intracrate`** — à l’intérieur d’une seule unité de compilation Verum.
  Franchir la frontière est un appel direct.
- **`Intracess`** — à l’intérieur d’un même processus OS, entre cogs ou fils
  d’exécution (par exemple via des canaux).
- **`Ipc`** — entre deux processus OS sur le même hôte (sockets de domaine
  Unix, mémoire partagée ou tubes).
- **`NetworkLayer`** — entre hôtes sur un protocole réseau (TCP, UDP, TLS,
  QUIC, HTTP, gRPC, WebSocket, MQTT, AMQP). Les frontières réseau requièrent
  `BoundaryInvariant.AuthenticatedFirst` (`AP-014`).

La couche physique contraint quels `WireEncoding` et quels
`BoundaryInvariant` sont appropriés. Les frontières `Intracrate` utilisent
typiquement `VerumNative` et `AllOrNothing` ; les frontières `NetworkLayer`
exigent une discipline explicite de sérialisation, d’authentification et de
contre-pression.

## 6. Le champ `Shape.preserves` {#6-the-shape-preserves-field}

Dans `@arch_module(...)`, un cog déclare les invariants de frontière que sa
surface publique préserve via le champ `preserves` :

```verum
@arch_module(
    preserves: [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
)
module my_app.api.handler;
```

Le champ `preserves` est l’affirmation vérifiable d’invariant portée sur
`ModuleShape` (`Shape.preserves` côté noyau). Les enregistrements `Boundary`
complets (incluant `messages_in`, `messages_out`, `capability_handoff`,
`wire_encoding` et `physical_layer`) résident dans
`core.architecture.types.Boundary` et alimentent les vérifications de
frontière de `DiagnosticContext` côté noyau (`boundary_invariant_status`,
`dangling_message_types` et `network_boundaries_without_auth`).

## 7. La vérification de frontière en action {#7-the-boundary-check-in-action}

Un exemple détaillé du contrat `AP-012 InvariantViolation` appliqué par
`verum_kernel::arch_anti_pattern` (notez que `phase_ats_v` et
`verum audit --arch-corpus` n’alimentent pas encore
`boundary_invariant_status` à partir des parcours de corps — aujourd’hui ce
prédicat est exercé via `arch_probe` et les tests unitaires du noyau). Le
cog déclare `AuthenticatedFirst` :

```verum
@arch_module(preserves: [BoundaryInvariant.AuthenticatedFirst])
module my_app.api.handler;

public fn handle_request(req: &Request) -> Response {
    log.info(f"received: {req.body}");           // lit le corps avant auth
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {                    // contrôle auth APRÈS lecture
        return Response.new(StatusCode.new(401));
    }
    process(req)
}
```

L’inspection du gestionnaire révèle un accès à la charge utile avant
l’authentification :

1. `log.info(f"received: {req.body}")` observe `req.body` avant la fin de
   l’authentification.
2. `validate_auth(auth)` ne s’exécute qu’après coup.

Forme du diagnostic (`AP-012 InvariantViolation`, utilisant `help:` pour la
correction suggérée) :

```text
error: [ATS-V ATS-V-AP-012] InvariantViolation (in `my_app.api.handler`): 1 boundary invariant(s) declared but not preserved: api.handler::AuthenticatedFirst
  --> src/handler.vr:8:5
   |
 8 |     log.info(f"received: {req.body}");
   |     ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ inbound payload read before validate_auth
   |
note: A `@arch_module(preserves: [...])` declaration is a load-bearing claim.
help: Either remove the invariant from `preserves` or move authentication before any access to req.body.
```

Code corrigé :

```verum
public fn handle_request(req: &Request) -> Response {
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {
        return Response.new(StatusCode.new(401));
    }
    log.info(f"received: {req.body}");           // désormais après auth
    process(req)
}
```

## 8. Transfert de capacité à travers la frontière {#8-capability-transfer-across-the-boundary}

Une capacité traversant une frontière en tant que valeur est enregistrée dans
l’emplacement `Boundary.capability_handoff` et appariée à
`MessageType.CapabilityTransfer(tag)` :

```verum
@arch_module(
    preserves: [BoundaryInvariant.AllOrNothing],
    exposes:   [Capability.Read(ResourceTag.Database("user_data"))],
)
module my_app.session_factory;

public fn create_session(user_id: UserId) -> SessionToken {
    SessionToken {
        owner:      user_id,
        capability: Capability.Read(ResourceTag.Database("user_data")),
    }
}
```

Trois anti-patrons distincts gardent les remises aux frontières et en
composition :

- [`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)
  se déclenche lorsqu’un message franchissant la frontière est absent de
  `messages_in` / `messages_out`.
- [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018)
  se déclenche lorsqu’un pair composé requiert une capacité absente du champ
  `exposes` du fournisseur.
- [`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
  se déclenche lorsqu’une chaîne de composition multi-sauts
  (`chain_length >= 2`) élève les privilèges au-delà du périmètre déclaré par
  l’appelant.

## 9. Frontières inter-formats {#9-cross-format-boundaries}

Lorsque deux cogs communiquent à travers des valeurs `WireEncoding`
différentes (par exemple `WireEncoding.VerumNative` à l’intérieur d’un
service et `WireEncoding.ProtoBuf("api_v1.proto")` sur un bord externe),
chaque côté modélise son bord avec un enregistrement `Boundary` typé et place
la conversion dans un module explicite de traduction de frontière :

```verum
mount core.architecture.types.{
    Boundary,
    BoundaryInvariant,
    BoundaryPhysicalLayer,
    MessageType,
    WireEncoding,
};

public fn external_api_boundary() -> Boundary {
    Boundary {
        messages_in:        [MessageType.TypedMessage("Request", "api_v1.proto")],
        messages_out:       [MessageType.TypedMessage("Response", "api_v1.proto")],
        capability_handoff: [],
        invariants:         [
            BoundaryInvariant.AllOrNothing,
            BoundaryInvariant.AuthenticatedFirst,
        ],
        wire_encoding:      WireEncoding.ProtoBuf("api_v1.proto"),
        physical_layer:     BoundaryPhysicalLayer.NetworkLayer,
    }
}
```

Maintenir l’encodage filaire explicite sur `Boundary` rend auditables
l’épinglage des versions de schéma et les obligations `AuthenticatedFirst`
sans introduire de syntaxe particulière.

## 10. Rendu lisible par machine de la frontière {#10-machine-readable-boundary-rendering}

Comme toute autre primitive, `Boundary` se sérialise proprement pour les
rapports et chroniques d’audit :

```json
{
  "cog": "my_app.api.handler",
  "boundary": {
    "messages_in":  ["TypedMessage(\"Request\", \"http_v1.proto\")"],
    "messages_out": ["TypedMessage(\"Response\", \"http_v1.proto\")"],
    "capability_handoff": [],
    "invariants": ["AllOrNothing", "AuthenticatedFirst"],
    "wire_encoding": "ProtoBuf(\"http_v1.proto\")",
    "physical_layer": "NetworkLayer"
  }
}
```

C’est le type architectural du bord du cog, rendu lisible par machine.

## 11. Références croisées {#11-cross-references}

- [Primitive Capability](./capability.md) — ce qui circule *à travers*
  l’emplacement `capability_handoff` de la frontière.
- [Primitive Composition](./composition.md) — comment les frontières se
  composent entre cogs.
- [Shape](./shape.md) — le porteur agrégé (`preserves`).
- [Anti-patron AP-012 InvariantViolation](../anti-patterns/articulation.md#ap-012).
- [Anti-patron AP-013 DanglingMessageType](../anti-patterns/articulation.md#ap-013).
- [Anti-patron AP-014 UnauthenticatedCrossing](../anti-patterns/articulation.md#ap-014).
- [Anti-patron AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018).
- [Anti-patron AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022).
- [Trois axes orthogonaux](../orthogonality.md) — capacité vs propriété vs
  contexte.
