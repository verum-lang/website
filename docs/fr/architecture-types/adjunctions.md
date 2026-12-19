---
sidebar_position: 12
title: "Adjonctions architecturales"
description: "Quatre adjonctions canoniques reconnues par l'analyseur dans les mouvements de conception : Inline ⊣ Extract, Specialise ⊣ Generalise, Decompose ⊣ Compose, Strengthen ⊣ Weaken."
slug: "/fr/docs/architecture-types/adjunctions"
locale: "fr"
canonicalId: "architecture-types/adjunctions"
canonicalSha256: "7faa7b8403c3c4e9"
---

# Adjonctions architecturales {#architectural-adjunctions}

Une **adjonction** au sens architectural est une paire de mouvements de
conception qui sont *inverses à un manifeste de préservation/gain près*.
L'analyseur d'adjonctions d'ATS-V reconnaît quatre paires canoniques
dans le graphe de conception du projet et rapporte chaque instance avec
les invariants qu'elle conserve et les obligations qu'elle lève.

L'analyseur fait partie du pipeline d'audit (`verum audit
--adjunctions`) et produit un rapport structuré listant chaque paire
reconnue, les cogs impliqués et le manifeste de préservation/gain. Les
adjonctions sont des *contrefactuels récupérables* — elles identifient
les mouvements de conception que le projet pourrait annuler ou refaire
sans rompre le verdict d'audit portant la charge.

## 1. Les quatre adjonctions canoniques {#1-the-four-canonical-adjunctions}

| Adjoint gauche | Adjoint droit | Ce que le mouvement exprime |
|----------------|---------------|-----------------------------|
| **Inline** | **Extract** | Inliner une fonction vs extraire une méthode vers son propre module |
| **Specialise** | **Generalise** | Concrétiser une interface générique vs élever une interface concrète au rang générique |
| **Decompose** | **Compose** | Scinder un cog en sous-cogs vs fusionner des sous-cogs en un seul |
| **Strengthen** | **Weaken** | Resserrer une précondition vs l'assouplir |

Chaque paire satisfait la propriété d'adjonction : l'adjoint gauche
suivi de l'adjoint droit ramène à une `Shape` *équivalente modulo
préservation/gain*. La partie « modulo » — ce qui est préservé, ce qui
est gagné, ce qui est perdu — constitue la sortie de l'analyseur.

## 2. Le manifeste de préservation/gain {#2-the-preservation-gain-manifest}

Pour chaque instance d'adjonction reconnue, l'analyseur rapporte :

- **Invariants préservés** — les invariants architecturaux qui
  tiennent également des deux côtés de l'adjonction.
- **Obligations levées** — les obligations de preuve qu'un côté
  porte mais pas l'autre.
- **Obligations acquises** — les nouvelles obligations de preuve
  introduites par le mouvement.
- **Delta net** — la différence entre les obligations levées et les
  obligations acquises.

Une adjonction « libre » (sans delta net) est la classification la plus
forte — le mouvement est réversible sans modifier le verdict du projet.
Une adjonction « avec perte » (delta net positif dans l'une ou l'autre
direction) identifie un mouvement qui modifie la surface portante du
projet.

## 3. Inline ⊣ Extract {#3-inline-extract}

L'adjonction Inline / Extract est la plus familière :

- **Inline** (adjoint gauche) — replier le corps d'une fonction dans
  son site d'appel. Supprime un niveau d'indirection ; la fonction
  cesse d'être une unité de compilation distincte.
- **Extract** (adjoint droit) — promouvoir un fragment de code en une
  fonction autonome dans son propre cog. Ajoute un niveau
  d'indirection ; introduit une nouvelle unité de compilation.

La propriété d'adjonction : *inliner puis extraire* ramène la fonction à
sa forme d'origine, modulo toute variable libre capturée lors de
l'inlining qui nécessite une reliaison lors de l'extraction.

**Invariants préservés** : comportement, type de retour, ensemble de
capacités (l'inlining n'introduit pas de nouvelles capacités ;
l'extraction n'en supprime pas).

**Obligations acquises/levées** : l'extraction acquiert des arêtes
`composes_with` et une déclaration `Lifecycle` ; l'inlining les lève.

**Exemple concret** :

```verum
// AVANT — extrait
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.format.user;

public fn format_user(u: &User) -> Text {
    f"User({u.id}, {u.email})"
}

// APRÈS — inliné dans l'unique site d'appel
fn render_dashboard(users: &List<User>) -> Text {
    users.iter()
         .map(|u| f"User({u.id}, {u.email})")     // <-- inliné
         .collect<Text>()
         .join("\n")
}
```

L'analyseur reconnaît le mouvement et rapporte :

```
adjunction: Inline ⊣ Extract
  left  (inline):  my_app.dashboard
  right (extract): my_app.format.user

  preserved: [behaviour, return_type, capabilities]
  lifted:   [composes_with("my_app.format.user"),
             lifecycle("my_app.format.user", Definition)]
  acquired: []
  net delta: -2 (move reduces audit surface)
```

## 4. Specialise ⊣ Generalise {#4-specialise-generalise}

L'adjonction Specialise / Generalise :

- **Specialise** (gauche) — instancier un générique sur un type
  concret spécifique, produisant un cog spécialisé non générique.
- **Generalise** (droite) — abstraire sur un paramètre de type concret,
  produisant un cog générique.

La propriété d'adjonction : *généraliser puis spécialiser* sur le type
concret d'origine ramène à un cog équivalent en comportement, modulo le
surcoût de dispatch supplémentaire de la version générique à
l'exécution.

**Invariants préservés** : comportement au type spécialisé, ensemble de
capacités, prédicats de types de raffinement qui ne dépendent pas du
paramètre de type.

**Obligations acquises** (dans le sens de la généralisation) : le cog
générique acquiert l'obligation de satisfaire le paramètre de type sous
toutes les instanciations que le projet pourrait exercer.

## 5. Decompose ⊣ Compose {#5-decompose-compose}

L'adjonction Decompose / Compose :

- **Decompose** (gauche) — scinder un cog en sous-cogs plus petits le
  long d'une couture naturelle (frontière, capacité, cycle de vie).
- **Compose** (droite) — refusionner des sous-cogs en un seul.

La propriété d'adjonction : *décomposer puis composer* en utilisant la
même couture ramène à un cog équivalent, modulo les annotations
indépendantes des cogs intermédiaires.

**Invariants préservés** : comportement agrégé, ensemble de capacités
agrégé, invariants de frontière agrégés.

**Obligations acquises** (dans le sens de la décomposition) : chaque
sous-cog acquiert sa propre annotation `Shape` et son propre
`Lifecycle`.

**Obligations levées** (dans le sens de la composition) : la `Shape` du
cog fusionné devient une annotation unique ; les arêtes `composes_with`
intermédiaires disparaissent.

## 6. Strengthen ⊣ Weaken {#6-strengthen-weaken}

L'adjonction Strengthen / Weaken opère sur les contrats :

- **Strengthen** (gauche) — resserrer une précondition ou affaiblir une
  postcondition.
- **Weaken** (droite) — assouplir une précondition ou renforcer une
  postcondition.

La propriété d'adjonction est plus subtile ici : le mouvement n'est
valide que dans une seule direction à la fois. Renforcer la précondition
est valide (la fonction porte moins de responsabilité) ; affaiblir la
postcondition est valide (la fonction promet moins). Les mouvements
inverses sont *non valides* à moins qu'une décharge de preuve
supplémentaire ne soit fournie.

L'analyseur rapporte donc les instances Strengthen ⊣ Weaken *avec
directionnalité* — le mouvement est reconnaissable, mais le rapport
signale si le mouvement était valide dans la direction prise.

## 7. La sortie de la porte d'audit {#7-the-audit-gate-output}

`verum audit --adjunctions` produit un rapport structuré :

```json
{
  "schema_version": 1,
  "verum_version": "0.x.y",
  "instances": [
    {
      "adjunction": "Inline ⊣ Extract",
      "left_cog":  "my_app.dashboard",
      "right_cog": "my_app.format.user",
      "preservation": {
        "preserved": ["behaviour", "return_type", "capabilities"],
        "lifted":    ["composes_with", "lifecycle_definition"],
        "acquired":  [],
        "net_delta": -2
      }
    },
    ...
  ],
  "summary": {
    "total_instances":     4,
    "free_adjunctions":    2,
    "lossy_adjunctions":   1,
    "directional_only":    1
  }
}
```

Le verdict de la porte est `recognised` si l'analyseur a trouvé des
adjonctions correspondant aux schémas canoniques ; le verdict ne fait
pas réussir/échouer l'audit à lui seul (la plupart des projets ont
plusieurs adjonctions reconnaissables). La *broche de vivacité* de la
porte est une paire de `Shape` synthétique conçue pour *échouer* à la
reconnaissance ; l'analyseur rapporte le cas synthétique comme
`unrecognisable`, confirmant que le mécanisme de reconnaissance n'est
pas vide.

## 8. Chaînes d'adjonctions {#8-adjunction-chains}

Les bases de code réelles contiennent des *chaînes* d'adjonctions — des
séquences de mouvements liés. Une chaîne typique :

```
A   ─Decompose→   {A1, A2}   ─Inline→   B
                   ↑                    ↑
                   ─Compose─            ─Extract─
                       ↑                    ↑
                   {A1, A2}                A
```

L'analyseur reconnaît les chaînes et les rapporte comme une unique
entrée `adjunction_chain` avec les données de préservation/gain par
étape agrégées sur l'ensemble de la chaîne.

## 9. Pourquoi c'est important {#9-why-this-matters}

L'évolution architecturale est rarement un mouvement isolé ; c'est une
séquence de mouvements liés tout au long de la vie du projet.
L'analyseur d'adjonctions rend chaque mouvement *de première classe* —
chaque paire Inline/Extract, Specialise/Generalise, Decompose/Compose,
Strengthen/Weaken est reconnaissable, avec sa préservation et son gain
documentés.

Deux conséquences :

1. **La refactorisation devient auditable.** Une équipe qui exécute
   `--adjunctions` avant et après une refactorisation voit le delta
   architectural exact. Une refactorisation qui « devrait être libre »
   mais produit un delta net positif est une refactorisation qui a
   introduit de la dette architecturale.
2. **L'exploration de conception devient systématique.** Face au choix
   « dois-je extraire cette méthode ou l'inliner ? », l'équipe exécute
   l'analyseur sur les deux candidats et compare les manifestes de
   préservation. La décision n'est plus esthétique.

## 10. Références croisées {#10-cross-references}

- [Raisonnement contrefactuel](./counterfactual.md) — la machinerie
  sous-jacente pour une évaluation non destructive.
- [MTAC](./mtac.md) — le vocabulaire modal-temporel que
  `Counterfactually(P)` partage avec le moteur contrefactuel.
- [Protocole d'audit](./audit-protocol.md) — le lanceur de la porte
  `--adjunctions`.
- [Vue d'ensemble des anti-patrons](./anti-patterns/overview.md) — le
  catalogue avec lequel coopère l'analyseur d'adjonctions.
