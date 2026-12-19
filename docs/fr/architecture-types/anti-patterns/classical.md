---
sidebar_position: 2
title: "Noyau capacité / composition (AP-001 .. AP-010)"
description: "Les dix premiers anti-patrons ATS-V : discipline des capacités, algèbre de composition, ordonnancement du cycle de vie, dérive de fondation, mélange de registres, chevauchement de transactions / ressources, complétude de la fermeture CVE."
slug: "/fr/docs/architecture-types/anti-patterns/classical"
locale: "fr"
canonicalId: "architecture-types/anti-patterns/classical"
canonicalSha256: "0d81ed9a9e7166f5"
---

# Noyau capacité / composition (AP-001 .. AP-010) {#capability-composition-core-ap-001-ap-010}

La bande 1 couvre les défauts architecturaux qui découlent directement
des huit [primitives ATS-V](../primitives/overview.md) et de la
discipline de [fermeture CVE](../cve/overview.md). Chaque patron de
cette bande se déclenche durant la phase **arch-check** (cog par cog,
avant que la composition ne soit considérée), et chacun possède une
remédiation qui ne nécessite pas de reconcevoir l'architecture
environnante.

Cette page constitue la référence opérationnelle : chaque entrée
comporte un prédicat précis paraphrasé d'après le catalogue canonique des
anti-patrons et ses prédicats par patron, un exemple concret, le
diagnostic émis par le compilateur et la remédiation canonique.

Pour la structure générale du catalogue, voir
[Vue d'ensemble des anti-patrons](./overview.md). Pour la formalisation
au niveau des prédicats, voir
[vérification → portes de validité](../../verification/soundness-gates.md).

---

## AP-001 — CapabilityEscalation {#ap-001}

**Sévérité :** erreur en mode strict, avertissement en mode souple · **Phase :** arch-check · **Stable depuis :** v0.1

**Prédicat.** `forall c ∈ inferred_used_capabilities(cog).
c ∈ Shape.requires`. Le corps du cog ne doit invoquer aucune capacité
qui ne soit déclarée dans `@arch_module(requires: [...])`.

**Pourquoi c'est important.** Les déclarations de capacités sont la
piste d'audit de l'architecture : un cog qui *utilise* quelque chose
qu'il n'a pas *déclaré* constitue une surface non auditée. L'auditeur
qui lit l'attribut `@arch_module` conclurait que le cog est inoffensif ;
l'exécution le contredirait.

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
// Avant — le corps utilise Database, l'attribut ne le déclare pas.
@arch_module(requires: [Logger])
module my_app.checkout;
fn process() -> Bool using [Database, Logger] { ... }

// Après — la déclaration correspond à la surface inférée.
@arch_module(requires: [Database, Logger])
module my_app.checkout;
```

---

## AP-002 — CapabilityLeak {#ap-002}

**Sévérité :** erreur · **Phase :** arch-check · **Stable depuis :** v0.1

**Prédicat.** `forall c : Linear ∈ uses(cog). c.scope ⊆ cog.scope`.
Les capacités linéaires / affines (sous `@quantity(1)`) doivent être
consommées exactement une fois dans la portée émettrice.

**Pourquoi c'est important.** Les capacités linéaires encodent des
ressources qui ne doivent pas être dupliquées (un jeton à usage unique,
un descripteur de fichier qui doit être fermé, une autorisation qui doit
être exercée). Laisser l'une d'elles s'échapper de sa portée émettrice
rompt le contrat de multiplicité — l'appelant pourrait involontairement
la dépenser deux fois.

**Diagnostic.**
```text
ATS-V-AP-002 [error] in cog `my_app.payment`:
  3 linear/affine capability/ies escape their scope
  A capability marked linear or affine via @quantity(1) was passed beyond
  its declared scope. Linear capabilities must be consumed exactly once
  within their issuing scope.
```

**Remédiation.** Consommez la capacité dans la portée, ou remplacez
`@quantity(1)` par `@quantity(omega)` si la duplication est acceptable.

---

## AP-003 — DependencyCycle {#ap-003}

**Sévérité :** erreur · **Phase :** post-arch · **Stable depuis :** v0.1

**Prédicat.** `acyclic(composes_with_graph)`. Le cog ne doit participer
à aucun cycle de déclarations `@arch_module(composes_with: [...])`.

**Pourquoi c'est important.** La composition architecturale est une
forêt, pas un graphe. Un cycle signifie que l'architecture n'a pas
d'ordre de construction bien fondé — les cogs dépendent mutuellement les
uns des autres sans cas de base. Cela indique souvent une frontière de
protocole manquante qui devrait briser le cycle.

**Détection.** De type Tarjan : tout cycle impliquant le cog (boucle sur
soi-même, ou deux cogs ou plus formant une composante fortement connexe)
déclenche l'erreur. La simple accessibilité à *une* composante cyclique
en aval ne se déclenche **pas** — la question est « ce cog
participe-t-il à un cycle ? », et non « en observe-t-il un en aval ? ».

**Diagnostic.**
```text
ATS-V-AP-003 [error] in cog `my_app.alpha`:
  Cog my_app.alpha participates in a dependency cycle
  Cog my_app.alpha appears in a cycle of @arch_module(composes_with)
  declarations. Architectural composition graphs must be acyclic.
```

**Remédiation.** Brisez le cycle en introduisant une frontière de
protocole (un `type ... is protocol { ... }` que les deux cogs utilisent)
ou en extrayant la préoccupation partagée dans un troisième cog.

---

## AP-004 — TierMixing {#ap-004}

**Sévérité :** erreur · **Phase :** arch-check · **Stable depuis :** v0.1

**Prédicat.** `forall callee_tier. caller.at_tier.compatible_with(callee_tier)`.
Compatibilité des niveaux (selon `Tier::compatible_with`) :

- Les compositions de même niveau sont toujours compatibles.
- Un `MultiTier { allowed }` est compatible avec chaque niveau figurant
  dans `allowed`.
- Le niveau `Check` est incompatible avec tout niveau d'exécution réel
  (il est uniquement destiné à la vérification de types — rien ne
  s'exécute).
- Des niveaux différents sans `@arch_tier_bridge` sont incompatibles.

**Pourquoi c'est important.** Le Niveau 0 (interpréteur), le Niveau 1
(AOT) et le Niveau 2 (GPU) ont des sémantiques d'exécution, des
conventions d'appel et des invariants d'exécution distincts. Traverser
les niveaux sans pont produit silencieusement un comportement indéfini.

**Remédiation.** Soit changez `at_tier` en `MultiTier` en y incluant les
niveaux appelés, soit introduisez une annotation explicite
`@arch_tier_bridge` décrivant le contrat de préservation du pont.

---

## AP-005 — FoundationDrift {#ap-005}

**Sévérité :** erreur · **Phase :** post-arch · **Stable depuis :** v0.1

**Prédicat.**
`forall (A, B) ∈ composes. A.foundation = B.foundation ∨ A.foundation ⊑ B.foundation ∨ B.foundation ⊑ A.foundation`.
Deux cogs ne peuvent se composer que lorsque leurs fondations sont
identiques, ou que l'une est *directement subsumée* par l'autre
(inclusions canoniques uniquement : CIC ⊃ MLTT, Cubical ⊃ HoTT). Une
composition inter-paradigmes nécessite un pont fonctoriel explicite cité
via `@framework(bridge_corpus, ...)`.

**Pourquoi c'est important.** Les fondations portent des hypothèses de
force méta-théorique. Composer un cog HoTT avec un cog uniquement ZFC
mélange des disciplines d'ascension d'univers / de cumulativité qui sont
manifestement distinctes ; sans pont, les théorèmes prouvés dans une
fondation ne peuvent pas être cités dans l'autre.

**Remédiation.** Soit alignez les fondations (déplacez le cog composant
dans la même fondation), soit ajoutez une déclaration de pont fonctoriel
qui traduit fidèlement les prédicats.

---

## AP-006 — RegisterMixing {#ap-006}

**Sévérité :** erreur · **Phase :** arch-check · **Stable depuis :** v0.2

**Prédicat.** `forall citation ∈ proof_body(cog). citation.register ∉ Forbidden`.
Selon CVE §6.7 (invariant antiphilosophique L6), les théorèmes formels
ne doivent pas citer de sources d'appel à l'autorité, phénoménologiques,
traditionnelles, interprétatives ou de déclaration ontologique comme
justification portante. La taxonomie des registres interdits est
[`ForbiddenRegisterKind`](../../reference/glossary).

**Pourquoi c'est important.** La justification portante d'une preuve
formelle doit être structurelle / déchargée par le noyau / formellement
citée. Un appel à l'autorité (« X l'a dit ») est un défaut architectural
au niveau de la preuve : il ne se compose pas sous la discipline de
citation transitive.

**Remédiation.** Remplacez la citation de registre interdit par une
référence structurelle / déchargée par le noyau / formellement citée. Le
rapport `verum audit --arch-discharges` de l'auditeur indique
l'emplacement exact de la citation.

---

## AP-007 — TxStraddling {#ap-007}

**Sévérité :** erreur · **Phase :** arch-check · **Stable depuis :** v0.2

**Prédicat.** `forall tx : Affine. !crosses_async(tx)`. Une transaction
affine (détenue sous `@quantity(1)`) ne doit pas survivre à sa portée
asynchrone.

**Pourquoi c'est important.** Une transaction conservée au-delà d'un point
`await` devient ambiguë — la tâche suspendue détient-elle toujours le
verrou de la transaction ? Différents runtimes asynchrones répondent
différemment ; la règle architecturale élimine l'ambiguïté par une
interdiction structurelle.

**Remédiation.** Soit validez (`commit`) / annulez (`rollback`) avant le
point d'attente, soit restructurez le bloc portant la transaction à
l'intérieur d'un `nursery { ... }` afin que la concurrence structurée
applique la portée.

---

## AP-008 — ResourceStraddling {#ap-008}

**Sévérité :** erreur · **Phase :** arch-check · **Stable depuis :** v0.2

**Prédicat.** `forall h : LinearResource. !escapes_scope(h)`.
Descripteurs de fichiers, connexions aux bases de données, mutex —
chaque ressource linéaire doit être libérée dans sa portée émettrice
(soit explicitement fermée, soit détruite à la sortie de portée).

**Pourquoi c'est important.** Les ressources linéaires ont des invariants
suivis par le système de types : un descripteur de fichier fermé ne doit
pas être lisible, un mutex libéré ne doit pas être détenu deux fois.
Laisser une ressource s'échapper de sa portée signifie que ces invariants
fuient vers un contexte qui ne peut pas les faire respecter.

**Remédiation.** Enveloppez la ressource dans `using { ... }` (la forme
RAII de Verum), ou restructurez le code pour que chaque chemin réussi
libère la ressource.

---

## AP-009 — LifecycleRegression {#ap-009}

**Sévérité :** erreur · **Phase :** post-arch · **Stable depuis :** v0.1

**Prédicat.** `forall (citing, cited) ∈ citations. citing.lifecycle.rank() ≥ cited.lifecycle.rank()`.
Un artefact plus mature ne doit pas citer un artefact moins mature. Le
classement est fixe (selon `Lifecycle::rank`) :
`[T] > [D] = [C] > [P] > [H] > [I] > [✗] > Obsolete`.

**Pourquoi c'est important.** La citation transporte la force portante :
un théorème `[T]` citant une hypothèse `[H]` rend le théorème seulement
aussi fort que l'hypothèse. Les documents qui prétendent constituer un
corpus mature ne doivent pas s'affaiblir silencieusement par une
citation rétrograde.

**Diagnostic.**
```text
ATS-V-AP-009 [error] in cog `my_app.checkout`:
  Lifecycle regression: Theorem("v1.0") cites Hypothesis(Medium)
  cited cog `my_app.experimental.zk_proof` lifecycle is below citing.
  Maturity rank diff = 4 (Theorem ranks 6, Hypothesis ranks 2).
```

**Remédiation.** Soit amenez l'artefact cité à maturation au moins au
rang de l'artefact citant, soit rétrogradez explicitement l'artefact
citant. La chronique d'audit enregistre chaque rétrogradation
consciente.

---

## AP-010 — CveIncomplete {#ap-010}

**Sévérité :** erreur en mode strict et pour `Lifecycle.Theorem`, avertissement en mode souple · **Phase :** arch-check · **Stable depuis :** v0.2

**Prédicat.** `Shape.strict ⇒ Shape.cve_closure.is_fully_closed()`,
et inconditionnellement
`Shape.lifecycle = Theorem(…) ⇒ Shape.cve_closure.is_fully_closed()`.
Un cog soumis à l'une ou l'autre prémisse doit déclarer les trois axes de
fermeture CVE :

- **C** — Témoin constructif (fonction ou chemin de constructeur).
- **V** — Stratégie de vérification (l'un des neuf échelons de `@verify(...)`).
- **E** — Artefact exécutable (point d'entrée ou commande d'audit).

Les cogs en mode souple peuvent avoir des axes manquants (avertissement)
— **à moins** qu'ils ne déclarent `Lifecycle.Theorem(…)`. Le statut
`[T]` est par définition un engagement CVE⁺ (voir
[Cycle de vie §4.1](../primitives/lifecycle.md)), si bien qu'un théorème
auquel il manque un axe quelconque est une **erreur quel que soit le
drapeau `strict`** (la [clôture red-team AT-2](../red-team.md)). Une
assertion portante reposant sur des fondations absentes est précisément
ce que la vérification existe pour refuser ; un cog qui n'en est pas
encore là l'indique plutôt avec `Definition`, `Conditional(…)` ou
`Postulate(…)`.

**Pourquoi c'est important.** La fermeture CVE est le contrat
d'ingénierie opérationnel : chaque assertion possède un témoin
constructif, un mécanisme de vérification et un artefact exécutable.
L'absence d'un axe signifie que l'assertion ne se compose pas sous la
discipline CVE.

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
Certified, cve_closure_E: "…"` (les deux syntaxes alimentent le même
triplet) — **ou** rétrogradez le cycle de vie vers le statut honnête
(`Definition` / `Conditional` / `Postulate` / `Plan` / `Hypothesis`) ;
pour les cogs non-Theorem qui sont intentionnellement partiels,
`strict: false` conserve le régime d'avertissement.

---

## Voir aussi {#see-also}

- [Vue d'ensemble du catalogue des anti-patrons](./overview.md) — la page
  d'indexation avec le tableau complet des 32 entrées.
- [Ontologie frontière / cycle de vie / capacité (AP-011..AP-026)](./articulation.md)
- [Anti-patrons modaux-temporels (AP-027..AP-032)](./mtac.md)
- [Fermeture CVE à trois axes](../cve/overview.md)
- [Primitives ATS-V — capacité, fondation, niveau, cycle de vie](../primitives/overview.md)
