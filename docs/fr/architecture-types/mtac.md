---
sidebar_position: 12
title: "Calcul architectural modal-temporel (MTAC)"
description: "Raisonner sur QUAND les décisions architecturales sont prises, QUI les observe et sous QUELLE modalité elles tiennent. Six opérateurs modaux, cinq rôles d'observateurs, six anti-patrons."
slug: "/fr/docs/architecture-types/mtac"
locale: "fr"
canonicalId: "architecture-types/mtac"
canonicalSha256: "25f5111d951d49d6"
---

# Calcul architectural modal-temporel (MTAC) {#modal-temporal-architectural-calculus-mtac}

Le typage architectural statique répond à *ce qui est permis à l’instant présent*.
Les systèmes réels nécessitent aussi des réponses à *quand cela a-t-il été décidé ?*, *qui
l’a vu ?*, et *sous quelle modalité cela tient-il ?*. Le
**Calcul architectural modal-temporel (MTAC)** est l’extension
d’ATS-V vers le temps, les rôles d’observateurs et la qualification modale.

MTAC ajoute des primitives que le vérificateur statique utilise pour imposer une *nouvelle
classe* d’anti-patrons — des défauts qui mettent en jeu *quand* et *par
qui* plutôt que *quoi*. Les six anti-patrons MTAC
(AP-027 .. AP-032) résident dans cette couche.

Cette page couvre les primitives, les opérateurs modaux, les cinq
rôles canoniques d’observateurs et la manière dont les seuils d’audit les consomment.

## 1. Pourquoi une couche temporelle et modale ? {#1-why-a-temporal-modal-layer}

Trois classes de bogues concrètes que le typage statique pur ne peut pas détecter :

### 1.1 Incohérence temporelle {#1-1-temporal-inconsistency}

Un invariant architectural échoue à tenir entre deux instants
échantillonnés. Les propriétés déclarées du cog ne sont pas stables dans
le temps ; ce qui était vrai à `t₀` ne tient plus à `t₁`.

Exemple : l’ensemble `requires` d’un cog au début d’une session
inclut `Read(Session)`, mais en fin de session le même cog
lit `Persist(Session)` — l’invariant « ce cog ne lit que
l’état éphémère » était vrai à `t₀`, faux à `t₁`.

C’est [`AP-027 TemporalInconsistency`](./anti-patterns/mtac.md#ap-027).

### 1.2 Fragilité contrefactuelle {#1-2-counterfactual-brittleness}

Un verdict est fragile face à un échange de décision contrefactuel. Le
même scénario avec une décision différente inverse le verdict ;
l’architecture n’est pas robuste face à de petites variations dans la
prise de décision.

Exemple : « l’audit passe si nous choisissons AES-256, mais échoue si
nous choisissons AES-128 avec le même modèle de menaces » — le verdict est
fragile par rapport à un paramètre que le modèle de menaces traite comme
libre.

C’est [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028).

### 1.3 Violation de propriété universelle {#1-3-universal-property-violation}

Une affirmation d’unicité liée à une propriété universelle est émise sans
témoin d’unicité. « Il existe un unique X satisfaisant P » —
sans exhiber le témoin, l’affirmation est invérifiable.

Exemple : un cog affirme « l’adjonction de Frobenius possède des témoins
d’unité et de co-unité uniques pour notre catégorie » sans exhiber
les transformations naturelles.

C’est [`AP-030 UniversalPropertyViolation`](./anti-patterns/mtac.md#ap-030).

## 2. L’ensemble des primitives MTAC {#2-the-mtac-primitive-set}

Le noyau de Verum fournit sept primitives MTAC :

```verum
public type TimePoint is { value: Int };

public type Decision is {
    point:           TimePoint,
    by_observer:     Observer,
    proposition:     ArchProposition,
    modality:        ModalAssertion,
};

public type Observer is
    | Architect
    | Auditor
    | Developer
    | Operator
    | Adversary;

public type ModalAssertion is
    | Necessarily(prop: ArchProposition)        // □ P
    | Possibly(prop: ArchProposition)           // ◇ P
    | Before(point: TimePoint, prop: ArchProposition)
    | After(point: TimePoint, prop: ArchProposition)
    | Counterfactually(prop: ArchProposition)
    | Intentionally(prop: ArchProposition);

public type ArchProposition is
    | InvariantHolds(name: Text)
    | CapabilityGranted(cap: Capability)
    | LifecycleAt(stage: Lifecycle)
    | Composes(a: Text, b: Text);

public type ArchEvolution is {
    decisions: List<Decision>,
};

public type CounterfactualPair is {
    base:           ArchEvolution,
    counterfactual: ArchEvolution,
};

public type AdjunctionWitness is {
    left:  Text,
    right: Text,
    proof: Text,
};
```

Sept primitives — ensemble, elles forment le vocabulaire permettant
d’exprimer *quand, par qui, sous quelle modalité*.

## 3. L’ensemble à cinq rôles d’observateurs {#3-the-five-roster-observer-set}

Les cinq rôles canoniques d’observateurs de MTAC sont exhaustifs. Toute
décision architecturale est attribuable à exactement l’un d’entre eux :

| Observateur | Ce qu’il fait |
|-------------|---------------|
| **Architect** | Prend les décisions architecturales de haut niveau ; définit la politique canonique de `Shape`. |
| **Auditor** | Vérifie les décisions par rapport au protocole d’audit ; produit les chroniques de validation. |
| **Developer** | Implémente le code sous l’architecture ; raffine les invariants dans le périmètre de travail. |
| **Operator** | Exploite le système déployé ; observe l’état à l’exécution. |
| **Adversary** | Tente de violer les invariants ; la persona du modèle de menaces. |

Les rôles ne sont *pas* un système de permissions — ils forment une
discipline *narrative*. Une décision étiquetée « par Operator » est
distinguable d’une décision étiquetée « par Architect » même lorsqu’elles
énoncent la même proposition ; la chronique d’audit enregistre
*qui* a effectué chaque choix afin que les relecteurs puissent attribuer la responsabilité.

Les discordances de rôle d’observateur sont interceptées par
[`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036) de la bande CVE-AH,
qui se déclenche lorsqu’un rôle A affirme dans le registre du rôle B — par
exemple, lorsqu’une décision de niveau Developer revendique une autorité
de niveau Architect sans promotion explicite. À distinguer de
[`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029) : AP-029
se déclenche sur les décisions architecturales (refactorisation revendiquée sans son
adjoint inverse), AP-036 sur la prose de la chronique d’audit où le
registre de l’observateur et le contenu de l’assertion divergent.

## 4. Les six opérateurs modaux {#4-the-six-modal-operators}

Les six opérateurs modaux correspondent à un petit fragment de logique
modale augmenté de deux opérateurs propres au domaine architectural :

| Opérateur | Lecture | Signification opérationnelle |
|-----------|---------|------------------------------|
| `Necessarily(P)` (□P) | « P doit tenir dans tout monde » | Invariant fort ; porteur sur tous les chemins d’exécution. |
| `Possibly(P)` (◇P) | « P tient dans un certain monde » | Atteignabilité ; utile pour « cette conception admet X ». |
| `Before(t, P)` | « P tient avant l’instant t » | Précédence temporelle. |
| `After(t, P)` | « P tient après l’instant t » | Successeur temporel. |
| `Counterfactually(P)` | « P tiendrait sous le contrefactuel » | Fait le pont avec le [moteur contrefactuel](./counterfactual.md). |
| `Intentionally(P)` | « P tient par conception » | Distingue les propriétés intentionnelles des propriétés incidentes. |

Les quatre premiers relèvent de la logique modale standard. Les deux derniers sont
spécifiques au domaine : `Counterfactually` intègre MTAC au
moteur contrefactuel, et `Intentionally` distingue
la « conception délibérée » de l’« observation accidentelle ».

## 5. Le contexte de diagnostic {#5-the-diagnostic-context}

`DiagnosticContext` de Verum porte sept champs spécifiques à MTAC
aux côtés de l’état de diagnostic existant :

| Champ | Ce qu’il suit |
|-------|---------------|
| `current_observer` | Quel observateur pilote actuellement le diagnostic. |
| `time_point_lower_bound` | Instant le plus tôt auquel le diagnostic s’applique. |
| `time_point_upper_bound` | Instant le plus tard auquel le diagnostic s’applique. |
| `modal_assertion` | La qualification modale active à ce site. |
| `proposition` | La proposition concernée par le diagnostic. |
| `arch_evolution` | La séquence de décisions en cours de vérification. |
| `counterfactual_pair` | La paire (base, contrefactuel) le cas échéant. |

Ces champs sont consommés par les six vérifications d’anti-patrons MTAC :

| Anti-patron | Champs consommés |
|-------------|------------------|
| AP-027 TemporalInconsistency | `current_observer`, `time_point_*`, `proposition` |
| AP-028 CounterfactualBrittleness | `counterfactual_pair`, `modal_assertion` |
| AP-029 MissedAdjoint | `arch_evolution` |
| AP-030 UniversalPropertyViolation | `modal_assertion`, `proposition` |
| AP-031 PhantomEvolution | `arch_evolution`, `time_point_*` |
| AP-032 YonedaInequivalentRefactor | `counterfactual_pair`, `proposition`, `current_observer` |
| AP-036 ObserverImpersonation (CVE-AH) | `current_observer` |

## 6. Adjonctions — `Counterfactually` systématisé {#6-adjunctions-counterfactually-made-systematic}

L’opérateur modal `Counterfactually(P)` est le point d’entrée vers
l’[analyseur d’adjonctions](./adjunctions.md), qui reconnaît
**quatre adjonctions architecturales canoniques** et rapporte leurs
manifestes de préservation/gain :

- **Inline ⊣ Extract** — déplier une fonction en ligne (adjoint à gauche)
  vs extraire une méthode dans son propre module (adjoint à droite).
- **Specialise ⊣ Generalise** — rendre concrète une interface générique
  (gauche) vs élever une interface concrète au rang générique (droite).
- **Decompose ⊣ Compose** — scinder un cog en sous-cogs (gauche)
  vs fusionner des sous-cogs en un seul (droite).
- **Strengthen ⊣ Weaken** — resserrer une précondition (gauche) vs
  relâcher une précondition (droite).

Pour chaque paire reconnue, l’analyseur produit un
**manifeste de préservation/gain** : quels invariants sont conservés
à travers le mouvement, quelles obligations sont levées, lesquelles sont
acquises. Les chroniques d’audit archivent ces manifestes afin que l’historique
d’évolution architecturale du projet soit lui-même auditable.

## 7. La bande d’anti-patrons MTAC {#7-the-mtac-anti-pattern-band}

Les six anti-patrons MTAC (AP-027 .. AP-032) se déclenchent tous à la
**phase de bundle** — ils exigent comme entrée le graphe complet du projet,
y compris l’ordre temporel des décisions dans la chronique d’audit.
Ils ne peuvent pas se déclencher durant la compilation incrémentale.

En résumé :

- **AP-027 TemporalInconsistency** — un invariant architectural
  échoue à tenir entre deux instants échantillonnés ; les propriétés
  déclarées du cog ne sont pas stables dans le temps.
- **AP-028 CounterfactualBrittleness** — un verdict est fragile
  face à un échange de décision contrefactuel (le même scénario avec
  une décision différente inverse le verdict).
- **AP-029 MissedAdjoint** — une refactorisation est revendiquée sans
  que sa paire adjointe inverse soit documentée ; le mouvement est irréversible.
- **AP-030 UniversalPropertyViolation** — une affirmation d’unicité
  liée à une propriété universelle est émise sans témoin d’unicité.
- **AP-031 PhantomEvolution** — le chemin d’évolution déclaré
  passe par un déclencheur insatisfiable (une étape dépend de
  conditions qui ne peuvent pas être atteintes).
- **AP-032 YonedaInequivalentRefactor** — une refactorisation prétendument
  équivalente pour l’observateur selon Yoneda modifie en réalité le
  foncteur d’observateur ; les formes paraissent identiques mais les observateurs
  divergent.

Les discordances de registre de rôle d’observateur (un Developer affirmant dans le
registre de l’Architect, etc.) sont interceptées par
[`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036) de la bande CVE-AH,
et non par un anti-patron MTAC — cette distinction importe parce que
AP-036 se déclenche sur des collisions de registres au niveau de la prose tandis que la bande
MTAC se déclenche sur des décisions architecturales.

Chacun est entièrement spécifié dans [Anti-patrons modaux-temporels](./anti-patterns/mtac.md).

## 8. Exemple travaillé — un contrat temporel {#8-worked-example-a-temporal-contract}

Un exemple réel : un système de rotation de clés déclare que *toute clé
doit être renouvelée dans les 90 jours suivant sa création*. L’encodage
MTAC :

```verum
@arch_module(lifecycle: Lifecycle.Theorem("v1.0"))
@mtac(
    decision: Decision {
        point:       TimePoint { value: 0 },           // instant de création
        by_observer: Observer.Operator,
        proposition: ArchProposition.InvariantHolds("key_rotated"),
        modality:    ModalAssertion.Before(
            point: TimePoint { value: 90 * 86400 },    // 90 jours plus tard
            prop:  ArchProposition.InvariantHolds("key_rotated"),
        ),
    }
)
module my_app.crypto.key_rotation;
```

L’annotation se lit ainsi : *l’Operator est responsable de garantir
que l’invariant `key_rotated` tienne avant l’échéance des 90 jours*.
Le seuil d’audit vérifie :

- La `Decision` possède un `by_observer` (c’est le cas — `Operator`). ✓
  AP-028 ne se déclenche pas.
- La modalité est `Before(90d, P)` — temporellement bien fondée. ✓
  AP-031 ne se déclenche pas.
- La proposition est cohérente à travers le projet. ✓
  AP-030 ne se déclenche pas.

Si l’Operator ne procède pas à la rotation dans les 90 jours, l’observation
à l’exécution montrera l’invariant violé *après* l’échéance — mais le
système de types architecturaux aura déjà documenté l’obligation. Le contrat
temporel fait partie de la chronique d’audit.

## 9. Pourquoi MTAC fait partie d’ATS-V, et non du système de propriétés {#9-why-mtac-is-part-of-ats-v-not-the-property-system}

Une question naturelle : *pourquoi MTAC est-il architectural plutôt que par
fonction ?* Deux raisons :

1. **Granularité.** MTAC suit les décisions tout au long de la *durée de vie
   du projet* — une décision prise en v1.0 peut encore être portante
   en v3.5. Des annotations modales par fonction multiplieraient la
   charge d’annotation sans ajouter de précision.
2. **Attribution à l’observateur.** L’ensemble à cinq rôles d’observateurs est un
   concept narratif qui s’applique au niveau du *cog* (ou
   du projet), et non au niveau de la fonction. Le rôle Architect ne
   varie pas d’une fonction à l’autre.

MTAC vit donc dans la surface architecturale, où les
décisions sont *déclarées une fois par cog* et *attribuées une fois par
décision*. La discipline narrative passe à l’échelle.

## 10. Références croisées {#10-cross-references}

- [Anti-patrons MTAC (AP-027 .. AP-032)](./anti-patterns/mtac.md)
- [Raisonnement contrefactuel](./counterfactual.md) — le moteur
  qu’alimente la modalité `Counterfactually`.
- [Adjonctions](./adjunctions.md) — les quatre adjonctions
  architecturales canoniques.
- [Protocole d’audit](./audit-protocol.md) — le seuil qui consomme
  les primitives MTAC.
- [Trois axes orthogonaux](./orthogonality.md) — pourquoi MTAC est
  architectural, et non par fonction.
