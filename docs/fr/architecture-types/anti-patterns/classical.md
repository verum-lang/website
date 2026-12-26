---
sidebar_position: 2
title: "Noyau capacité / composition (AP-001 .. AP-010)"
description: "Les dix premiers anti-patrons ATS-V : discipline des capacités, algèbre de composition, ordonnancement du cycle de vie, dérive de fondation, mélange de registres, chevauchement de transactions / ressources, complétude de la fermeture CVE."
slug: "/fr/docs/architecture-types/anti-patterns/classical"
locale: "fr"
canonicalId: "architecture-types/anti-patterns/classical"
canonicalSha256: "3b834e9daff1f655"
---

# Noyau capacité / composition (AP-001 .. AP-010) {#capability-composition-core-ap-001-ap-010}

La bande 1 couvre les dix défauts architecturaux fondamentaux qui découlent
directement des huit [primitives ATS-V](../primitives/overview.md) et de la
discipline de [fermeture CVE](../cve/overview.md). Les patrons de cette bande se
déclenchent soit durant la phase **arch-check** (cog par cog), soit durant
**post-arch** (résolution des pairs inter-cogs), et chacun possède une
remédiation ciblée.

Cette page constitue la référence opérationnelle : chaque entrée énonce le
prédicat vérifié par `crates/verum_kernel/src/arch_anti_pattern.rs`, explique
pourquoi il compte, présente un diagnostic représentatif et donne la remédiation
canonique.

Pour la structure générale du catalogue, voir
[Vue d'ensemble des anti-patrons](./overview.md). Pour la formalisation au
niveau des prédicats, voir
[vérification → portes de validité](../../verification/soundness-gates.md).

---

## AP-001 — CapabilityEscalation {#ap-001}

**Sévérité :** erreur en mode strict, avertissement en mode souple · **Phase :** arch-check · **Bande :** core

**Prédicat.** Lorsque `@arch_module(requires: [...])` est renseigné,
`forall c ∈ inferred_used_capabilities(cog). c ∈ Shape.requires`. Un champ
`requires` omis n'est pas traité comme une contrainte vide ; dès que `requires`
est explicitement déclaré, le corps du cog ne doit invoquer aucune capacité en
dehors de celui-ci.

**Pourquoi c'est important.** Les déclarations de capacités constituent la piste
d'audit de l'architecture : un cog qui *utilise* quelque chose qu'il n'a pas
*déclaré* forme une surface non auditée. L'auditeur lisant l'attribut
`@arch_module` conclurait que le cog est inoffensif ; l'exécution le
contredirait.

**Diagnostic.**
```text
ATS-V-AP-001 [error] in cog `my_app.checkout`:
  Capability/ies not declared in @arch_module(requires): network, persist
  Cog uses 2 capability/ies that are not declared in its
  @arch_module(requires). Add them to the requires list, or remove the usage.
```

**Remédiation.** Ajoutez les capacités inférées à la liste `requires`, ou
supprimez l'utilisation dans le corps.

```verum
// Avant — le corps utilise la lecture base de données, l'attribut ne déclare que la lecture logger.
@arch_module(requires: [Capability.Read(ResourceTag.Logger)])
module my_app.checkout;

// Après — la déclaration correspond à la surface de capacités inférée.
@arch_module(requires: [
    Capability.Read(ResourceTag.Database("main")),
    Capability.Read(ResourceTag.Logger),
])
module my_app.checkout;
```

---

## AP-002 — CapabilityLeak {#ap-002}

**Sévérité :** erreur · **Phase :** arch-check · **Bande :** core

**Prédicat.** `forall c : Linear ∈ uses(cog). c.scope ⊆ cog.scope`. Les
capacités linéaires / affines (sous `@quantity(1)`) doivent être consommées dans
la portée émettrice sans s'en échapper.

**Pourquoi c'est important.** Les capacités linéaires encodent des ressources
qui ne doivent pas être dupliquées (un jeton à usage unique, un descripteur de
fichier qui doit être fermé, une autorisation qui doit être exercée). Laisser
l'une d'elles s'échapper de sa portée émettrice rompt le contrat de multiplicité
— l'appelant pourrait involontairement la dépenser deux fois.

**Diagnostic.**
```text
ATS-V-AP-002 [error] in cog `my_app.payment`:
  3 linear/affine capability/ies escape their scope
  A capability marked linear or affine via @quantity(1) was passed beyond
  its declared scope. Linear capabilities must be consumed exactly once
  within their issuing scope.
```

**Remédiation.** Consommez la capacité dans sa portée, ou remplacez
`@quantity(1)` par `@quantity(omega)` si la duplication est acceptable.

---

## AP-003 — DependencyCycle {#ap-003}

**Sévérité :** erreur · **Phase :** post-arch · **Bande :** core

**Prédicat.** `acyclic(composes_with_graph)`. Le cog ne doit participer à aucun
cycle de déclarations `@arch_module(composes_with: [...])`.

**Pourquoi c'est important.** La composition architecturale est une forêt, pas
un graphe. Un cycle signifie que l'architecture n'a pas d'ordre de construction
bien fondé — les cogs dépendent mutuellement les uns des autres sans cas de
base. Cela indique souvent une frontière de protocole manquante qui devrait
briser le cycle.

**Détection.** Tout cycle impliquant le cog (boucle sur soi-même, ou deux cogs
ou plus formant une composante fortement connexe) déclenche l'erreur. La simple
accessibilité à *une* composante cyclique en aval ne se déclenche **pas** — la
vérification demande si ce cog participe à un cycle, et non s'il en atteint un
en aval.

**Diagnostic.**
```text
ATS-V-AP-003 [error] in cog `my_app.alpha`:
  Cog my_app.alpha participates in a dependency cycle
  Cog my_app.alpha appears in a cycle of @arch_module(composes_with)
  declarations. Architectural composition graphs must be acyclic.
```

**Remédiation.** Brisez le cycle en introduisant une frontière de protocole (un
`type ... is protocol { ... }` que les deux cogs utilisent) ou en extrayant la
préoccupation partagée dans un troisième cog.

---

## AP-004 — TierMixing {#ap-004}

**Sévérité :** erreur · **Phase :** arch-check · **Bande :** core

**Prédicat.** `forall callee_tier. caller.at_tier.compatible_with(callee_tier)`.
Compatibilité des niveaux (selon `tier_compatible_with` et `verum_kernel::arch::Tier::compatible_with` dans le noyau) :

- Les compositions de même niveau sont toujours compatibles.
- Un `MultiTier(allowed)` est compatible avec chaque niveau figurant dans
  `allowed`.
- Le niveau `Check` est incompatible avec tout niveau d'exécution (`Interp`,
  `Aot`, `Gpu`), car il sert uniquement à la vérification de types.
- Des niveaux d'exécution différents sans pont de niveau explicite sont
  incompatibles.

**Pourquoi c'est important.** Le Niveau 0 (`Interp`), le Niveau 1 (`Aot`) et le
Niveau 2 (`Gpu`) ont des sémantiques d'exécution, des conventions d'appel et des
invariants d'exécution distincts. Traverser les niveaux sans pont explicite
rompt l'isolation des niveaux.

**Remédiation.** Soit changez `at_tier` en `MultiTier` en y incluant les niveaux
appelés, soit introduisez une annotation explicite
`@bridge_tier(from: Tier.X, to: Tier.Y)` (analysée par
`verum_kernel::arch_parse::parse_bridge_tier`) décrivant la frontière de
traversée entre niveaux.

---

## AP-005 — FoundationDrift {#ap-005}

**Sévérité :** erreur · **Phase :** post-arch · **Bande :** core

**Prédicat.**
`forall (A, B) ∈ composes. A.foundation = B.foundation ∨ A.foundation ⊑ B.foundation ∨ B.foundation ⊑ A.foundation`.
Deux cogs ne peuvent se composer que lorsque leurs fondations sont identiques,
ou que l'une est *directement subsumée* par l'autre (inclusions canoniques
uniquement : `Mltt → Cic` et `Hott → Cubical`). Une composition inter-paradigmes
nécessite un pont fonctoriel explicite cité via
`@framework(bridge_corpus, ...)` ou `@arch_corpus(foundation_bridges: [...])`.

**Pourquoi c'est important.** Les fondations portent des hypothèses de force
méta-théorique. Composer un cog HoTT avec un cog uniquement ZFC mélange des
disciplines d'ascension d'univers / de cumulativité qui sont manifestement
distinctes ; sans pont, les théorèmes prouvés dans une fondation ne peuvent pas
être cités dans l'autre.

**Remédiation.** Soit alignez les fondations (déplacez le cog composant dans la
même fondation), soit ajoutez une déclaration de pont fonctoriel qui traduit
fidèlement les prédicats.

---

## AP-006 — RegisterMixing {#ap-006}

**Sévérité :** erreur · **Phase :** arch-check · **Bande :** core

**Prédicat.** `forall citation ∈ proof_body(cog). citation.register ∉ Forbidden`.
Selon CVE §6.7 (invariant antiphilosophique L6), les théorèmes formels ne
doivent pas citer de sources d'appel à l'autorité, phénoménologiques,
traditionnelles, interprétatives ou de déclaration ontologique comme
justification portante. La taxonomie des registres interdits est
[`ForbiddenRegisterKind`](../../reference/glossary) (`AuthoritativeAppeal`,
`Phenomenological`, `Traditional`, `Interpretive`, `OntologicalDeclaration`).

**Pourquoi c'est important.** La justification portante d'une preuve formelle
doit être structurelle / déchargée par le noyau / formellement citée. Un appel à
l'autorité (« X l'a dit ») est un défaut architectural au niveau de la preuve :
il ne se compose pas sous la discipline de citation transitive.

**Remédiation.** Remplacez la citation de registre interdit par une référence
structurelle / déchargée par le noyau / formellement citée.

---

## AP-007 — TxStraddling {#ap-007}

**Sévérité :** erreur · **Phase :** arch-check · **Bande :** core

**Prédicat.** `forall tx : Affine. !crosses_async(tx)`. Une transaction affine
(détenue sous `@quantity(1)`) ne doit pas survivre à sa portée asynchrone.

**Pourquoi c'est important.** Une transaction conservée au-delà d'un point
`await` devient ambiguë — la tâche suspendue détient-elle toujours le verrou de
la transaction ? Différents runtimes asynchrones répondent différemment ; la
règle architecturale élimine l'ambiguïté par une interdiction structurelle.

**Remédiation.** Soit validez (`commit`) / annulez (`rollback`) avant le point
d'attente, soit restructurez le bloc portant la transaction à l'intérieur d'un
`nursery { ... }` afin que la concurrence structurée applique la portée.

---

## AP-008 — ResourceStraddling {#ap-008}

**Sévérité :** erreur · **Phase :** arch-check · **Bande :** core

**Prédicat.** `forall h : LinearResource. !escapes_scope(h)`. Descripteurs de
fichiers, connexions aux bases de données, mutex — chaque ressource linéaire
doit être libérée dans sa portée émettrice (soit explicitement fermée, soit
détruite à la sortie de portée).

**Pourquoi c'est important.** Les ressources linéaires ont des invariants suivis
par le système de types : un descripteur de fichier fermé ne doit pas être
lisible, un mutex libéré ne doit pas être détenu deux fois. Laisser une
ressource s'échapper de sa portée signifie que ces invariants fuient vers un
contexte qui ne peut pas les faire respecter.

**Remédiation.** Utilisez `defer resource.close()` afin que chaque chemin de
sortie libère le descripteur dans sa portée, ou retournez explicitement la
propriété à l'appelant via `@quantity(1)`.

---

## AP-009 — LifecycleRegression {#ap-009}

**Sévérité :** erreur · **Phase :** post-arch · **Bande :** core

**Prédicat.** `forall (citing, cited) ∈ citations. citing.lifecycle.rank() ≤ cited.lifecycle.rank()`.
Un artefact de rang supérieur ne doit pas citer un artefact de rang strictement
inférieur (une violation se déclenche dès que
`citing.lifecycle.rank() > cited.lifecycle.rank()`). Le classement est fixe
(selon `lifecycle_rank` et `verum_kernel::arch::Lifecycle::rank` dans le noyau) :

`Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3) > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)`.

**Pourquoi c'est important.** La citation transporte la force portante : un
théorème `[T]` citant une hypothèse `[H]` rend le théorème seulement aussi fort
que l'hypothèse. Les documents qui prétendent constituer un corpus mature ne
doivent pas s'affaiblir silencieusement par une citation rétrograde.

**Diagnostic.**
```text
ATS-V-AP-009 [error] in cog `my_app.checkout`:
  Lifecycle theorem cog cites lower-rank: my_app.experimental.zk_proof (hypothesis)
  A cog at lifecycle stage [theorem] cites cogs at lower stages.
  Higher-confidence artifacts must not depend on lower-confidence ones.
```

**Remédiation.** Soit amenez l'artefact cité à maturation au moins au rang de
l'artefact citant, soit rétrogradez explicitement l'artefact citant.

---

## AP-010 — CveIncomplete {#ap-010}

**Sévérité :** erreur en mode strict et pour `Lifecycle.Theorem` (obligation non satisfaite) · **Phase :** arch-check · **Bande :** core

**Prédicat.** `Shape.strict ⇒ Shape.cve_closure.is_fully_closed()`, et
inconditionnellement
`Shape.lifecycle = Theorem(…) ⇒ Shape.cve_closure.is_fully_closed()`. Un cog
soumis à l'une ou l'autre prémisse doit déclarer les trois axes de fermeture
CVE :

- **C** — Témoin constructif (fonction ou chemin de constructeur).
- **V** — Stratégie de vérification (l'un des neuf échelons de `@verify(...)`).
- **E** — Artefact exécutable (point d'entrée ou commande d'audit).

Dans `arch_anti_pattern.rs`, `check_cve_incomplete` émet `Error` lorsque
`strict: true` (en renvoyant `None` pour les cogs non stricts), et la
vérification de clôture associée AT-2 `check_theorem_cve_required_v` émet
`CveIncomplete` avec la sévérité `Error` pour `Lifecycle.Theorem(…)`
indépendamment de `strict` (voir [Cycle de vie §4.1](../primitives/lifecycle.md)
et [Clôture red-team](../red-team.md)). Parce que
`AntiPatternCode.CveIncomplete` est classé comme une obligation non satisfaite
(`is_unmet_obligation()`), la compilation ordinaire le fait remonter sous forme
d'avertissement avec le même code stable, tandis que
`verum arch check --strict` et `verum audit` le traitent comme une erreur
bloquante. Notez également que `@arch_module(strict: true)` exige les trois axes
CVE dès l'analyse syntaxique (`ArchParseError.MissingRequired`).

**Pourquoi c'est important.** La fermeture CVE est le contrat d'ingénierie
opérationnel : chaque assertion possède un témoin constructif, un mécanisme de
vérification et un artefact exécutable. L'absence d'un axe signifie que
l'assertion ne se compose pas sous la discipline CVE.

**Remédiation.** Ajoutez les axes manquants — soit via la syntaxe
d'enregistrement

```verum
@arch_module(
    cve_closure: CveClosure {
        constructive:        Maybe.Some("explicit_constructor_path"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum extract --target=rust"),
    },
)
module my_app.checkout;
```

soit via les champs plats `cve_closure_C: "…", cve_closure_V_strategy:
Certified, cve_closure_E: "…"` (les deux syntaxes alimentent le même triplet) —
**ou** rétrogradez le cycle de vie vers le statut honnête (`Definition` /
`Conditional` / `Postulate` / `Plan` / `Hypothesis`).

---

## Voir aussi {#see-also}

- [Vue d'ensemble du catalogue des anti-patrons](./overview.md) — page
  d'indexation avec le tableau complet des 46 entrées et la bande d'honnêteté
  des preuves (AP-041..AP-046).
- [Ontologie frontière / cycle de vie / capacité + hygiène d'articulation CVE (AP-011..AP-026 + AP-033..AP-040)](./articulation.md)
- [Anti-patrons modaux-temporels (AP-027..AP-032)](./mtac.md)
- [Fermeture CVE à trois axes](../cve/overview.md)
- [Primitives ATS-V — capacité, fondation, niveau, cycle de vie](../primitives/overview.md)
