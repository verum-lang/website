---
sidebar_position: 3
title: "Boundary — trafic typé inter-cogs"
description: "La primitive Boundary : chaque message qui franchit la frontière d’un cog passe par une discipline typée de sortes de messages, d’invariants, d’encodage filaire et de couche physique."
slug: "/fr/docs/architecture-types/primitives/boundary"
locale: "fr"
canonicalId: "architecture-types/primitives/boundary"
canonicalSha256: "997d1f596cb042a5"
---

# Boundary — trafic typé inter-cogs {#boundary-typed-cross-cog-traffic}

Une **frontière** (*boundary*) dans ATS-V est le bord d’un cog : le point
où les données passent de l’intérieur du cog vers l’extérieur (ou
réciproquement). L’enregistrement `Boundary` décrit *ce qui* traverse le
bord et *selon quelle discipline*. Là où la [primitive Capability](./capability.md)
répond à « que peut *faire* ce cog ? », la primitive Boundary répond à
« qu’est-ce qui traverse les *bords* du cog, et comment ? ».

Les frontières sont typées, vérifiées à la compilation, et porteuses
dans l’anti-patron [`AP-002 BoundaryViolation`](../anti-patterns/classical.md#ap-002).
Toute fonction publique qui accepte des arguments provenant de l’extérieur
du cog ou renvoie des valeurs vers l’extérieur passe par la vérification
Boundary.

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

Six champs, chacun portant une facette distincte de la discipline de
franchissement de frontière.

## 2. `MessageType` — quelles sortes de messages traversent {#2-messagetype-what-kinds-of-message-cross}

```verum
public type MessageType is
    | TypedMessage(name: Text, schema: Text)
    | CapabilityTransfer(cap: Text)
    | ControlFrame(name: Text)
    | RawMessage;
```

Quatre sortes :

- **TypedMessage(name, schema)** — une valeur dotée d’un schéma stable
  (par ex., `("UserCreated", "user_v3.proto")`). Le cas le plus courant
  pour les messages applicatifs.
- **CapabilityTransfer(cap)** — une capacité transmise à travers la
  frontière. Les capacités franchissant une frontière sont suivies
  séparément des données ; une chronique d’audit des transferts de
  capacités est énumérable via `verum audit --arch-discharges`.
- **ControlFrame(name)** — trames de niveau protocole (poignée de main,
  acquittement, battement de cœur) qui ne transportent pas de charge
  utile mais participent au protocole.
- **RawMessage** — octets opaques ; utilisé pour les protocoles étrangers
  dont le schéma est inconnu du vérificateur.

Une `Boundary` qui liste `RawMessage` dans son `messages_in` déclare
« j’accepte des octets opaques » et renonce à une vérification plus
stricte sur ces messages.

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

- **AllOrNothing** — atomique : soit le message entier traverse le bord,
  soit rien ne le traverse. Le compilateur rejette les lectures partielles
  de messages entrants et les écritures partielles de messages sortants.
- **DeterministicSerialisation** — la même valeur se sérialise toujours en
  les mêmes octets. Le compilateur rejette les encodages non canoniques
  (par ex., l’ordre d’itération d’une HashMap dans une charge utile
  sérialisée).
- **AuthenticatedFirst** — le premier octet traité doit participer à
  l’authentification. Un corps de fonction qui lit des octets de charge
  utile avant d’achever la poignée de main d’authentification déclenche
  `AP-002 BoundaryViolation`.
- **BackpressureHonoured** — la fonction respecte les signaux de contrôle
  de flux ; un corps qui écrit en sortie sans vérifier le drapeau de
  contre-pression du récepteur déclenche `AP-002`.
- **CustomInvariant(name)** — invariant spécifique au projet ; la décharge
  de l’invariant relève de la responsabilité du projet.

## 4. `WireEncoding` — comment les octets sont disposés {#4-wireencoding-how-bytes-are-laid-out}

```verum
public type WireEncoding is
    | VerumNative
    | ProtoBuf(Text)
    | JsonEncoding(Text)
    | MsgPack
    | RawBytes;
```

Cinq encodages :

- **VerumNative** — l’encodage binaire canonique de Verum. La valeur par
  défaut pour le trafic intra-Verum.
- **ProtoBuf(schema)** — Google Protocol Buffers avec le schéma nommé. Le
  vérificateur lit le schéma et confirme que les types de messages du cog
  sont cohérents avec le schéma.
- **JsonEncoding(schema)** — JSON accompagné d’un JSON-Schema ou d’une
  déclaration TypeScript. Même vérification de schéma que ProtoBuf.
- **MsgPack** — encodage canonique MessagePack.
- **RawBytes** — octets opaques ; le vérificateur ne vérifie pas la
  cohérence du schéma.

L’encodage filaire conditionne quels `BoundaryInvariant` sont admissibles.
L’encodage `VerumNative` satisfait `DeterministicSerialisation` par
construction ; `JsonEncoding` ne le satisfait pas (l’ordre des clés
d’objet dépend de l’implémentation) sans une étape explicite de
canonisation.

## 5. `BoundaryPhysicalLayer` — où réside la frontière {#5-boundaryphysicallayer-where-the-boundary-lives}

```verum
public type BoundaryPhysicalLayer is
    | Intracrate
    | Intracess
    | Ipc
    | NetworkLayer;
```

Quatre couches physiques :

- **Intracrate** — la frontière se situe à l’intérieur d’une seule unité de
  compilation Verum. Franchir la frontière est un appel de fonction.
- **Intracess** — la frontière se situe à l’intérieur d’un même processus
  OS, potentiellement entre fils d’exécution. Franchir la frontière peut
  impliquer une opération sur canal.
- **Ipc** — la frontière sépare deux processus OS sur le même hôte. Le
  franchissement implique des sockets de domaine Unix, de la mémoire
  partagée ou équivalent.
- **NetworkLayer** — la frontière traverse des hôtes. Le franchissement
  implique un appel TCP / UDP / socket Unix / TLS / QUIC / HTTP / gRPC.

La couche physique contraint quels `WireEncoding` et quels
`BoundaryInvariant` ont du sens. Les frontières `Intracrate` utilisent
typiquement `VerumNative` et `AllOrNothing` ; les frontières `NetworkLayer`
utilisent typiquement un format de sérialisation et une contre-pression
explicite.

## 6. Le champ `Shape.preserves` {#6-the-shape-preserves-field}

L’annotation `@arch_module(...)` d’un cog ne déclare pas explicitement un
enregistrement `Boundary` complet. À la place, elle déclare les
*invariants* que la surface publique du cog préserve :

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

Le compilateur synthétise la `Boundary` complète à partir des signatures
de fonctions publiques du cog (types de messages), de la configuration
d’encodage filaire à l’échelle du projet et de la couche physique du cog.
Le champ `preserves` est l’*assertion vérifiable* — les invariants que les
fonctions publiques affirment respecter.

## 7. La vérification de frontière en action {#7-the-boundary-check-in-action}

Un exemple commenté avec diagnostics. Le cog déclare
`AuthenticatedFirst` :

```verum
@arch_module(preserves: [BoundaryInvariant.AuthenticatedFirst])
module my_app.api.handler;

public fn handle_request(req: &Request) -> Response {
    log.info(f"received: {req.body}");           // <-- lit le corps
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {                    // <-- contrôle auth APRÈS lecture
        return Response.new(StatusCode.new(401));
    }
    process(req)
}
```

Le compilateur parcourt le corps dans l’ordre :

1. `log.info(f"received: {req.body}")` — lit `req.body`. Le compilateur
   enregistre ceci comme la première observation du contenu du message
   entrant.
2. `validate_auth(auth)` — serait l’authentificateur. Mais le compilateur
   a déjà enregistré une lecture de contenu à l’étape 1.

Diagnostic :

```text
error[ATS-V-AP-002]: boundary violation
  --> src/handler.vr:8:5
   |
 8 |     log.info(f"received: {req.body}");
   |     ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ first byte of inbound
   |                                     message is consumed
   |                                     BEFORE validate_auth.
   |
note: cog declares preserves [AuthenticatedFirst, ...]
help: move authentication BEFORE any access to req.body.
```

Code corrigé :

```verum
public fn handle_request(req: &Request) -> Response {
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {
        return Response.new(StatusCode.new(401));
    }
    log.info(f"received: {req.body}");           // désormais après authentification
    process(req)
}
```

La vérification de frontière parcourt les corps de fonctions dans l’ordre
du source ; le diagnostic localise la *première* opération qui enfreint
l’invariant, généralement la plus simple à corriger.

## 8. Transfert de capacité à travers la frontière {#8-capability-transfer-across-the-boundary}

Une capacité est autorisée à franchir une frontière explicitement via
l’emplacement `capability_handoff`. Cet emplacement fait du transfert un
événement typé :

```verum
@arch_module(
    preserves: [BoundaryInvariant.AllOrNothing],
    // implicite : capability_handoff liste chaque Capability
    // apparaissant dans les signatures publiques en tant que MessageType.CapabilityTransfer
)
module my_app.session_factory;

public fn create_session(...) -> SessionToken {
    SessionToken { capability: Capability.Read(ResourceTag.Database("user_data")) }
}
```

Le compilateur lit le type de retour de la fonction, y détecte une valeur
`Capability` et ajoute le `CapabilityTransfer` correspondant au
`messages_out` effectif du cog. La chronique d’audit consigne chaque
remise de capacité.

[`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
se déclenche lorsqu’une capacité est *effacée* par transit à travers une
frontière non marquée — le `messages_out` du cog ne liste pas le
`CapabilityTransfer` correspondant, mais le corps retourne une valeur
`Capability`. Le compilateur détecte l’omission.

## 9. Frontières inter-formats — l’attribut pont {#9-cross-format-boundaries-the-bridge-attribute}

Lorsque deux cogs utilisent des `WireEncoding` différents, leur
composition requiert un pont explicite :

```verum
@arch_module(wire_encoding: WireEncoding.VerumNative)
module my_app.internal;

@arch_module(wire_encoding: WireEncoding.ProtoBuf("api_v1.proto"))
module my_app.external;

@bridge_encoding(from: WireEncoding.VerumNative,
                 to:   WireEncoding.ProtoBuf("api_v1.proto"))
public fn translate(internal: InternalMsg) -> ExternalMsg;
```

La fonction pont est elle-même un artéfact architectural et est auditée
en tant que citation dans l’inventaire `--framework-axioms`.

## 10. Le rendu `[I]` de la frontière {#10-the-boundary-s-i-rendering}

Comme toute autre primitive, `Boundary` apparaît dans la chronique
d’audit. La `Boundary` d’un cog est rendue sous la forme :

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
- [Shape](./shape.md) — le porteur agrégé.
- [Anti-patron AP-002 BoundaryViolation](../anti-patterns/classical.md#ap-002).
- [Anti-patron AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022).
- [Trois axes orthogonaux](../orthogonality.md) — frontière vs propriété
  vs contexte.
