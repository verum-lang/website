---
sidebar_position: 5
title: "Anti-patrons modaux-temporels (AP-027 .. AP-032)"
description: "La bande MTAC : incohérence temporelle, fragilité contrefactuelle, adjoint manquant, violation de propriété universelle, évolution fantôme, refactorisation non équivalente au sens de Yoneda."
slug: "/fr/docs/architecture-types/anti-patterns/mtac"
locale: "fr"
canonicalId: "architecture-types/anti-patterns/mtac"
canonicalSha256: "fd3e684d0a69595b"
---

# Anti-patrons modaux-temporels (AP-027 .. AP-032) {#modal-temporal-anti-patterns-ap-027-ap-032}

La bande 3 couvre les défauts architecturaux du **calcul architectural
modal-temporel** (selon la spécification §20–§23). Les patrons de cette bande
requièrent des entrées supplémentaires au-delà de la `Shape` du cog —
spécifiquement les champs de [`DiagnosticContext`](../../reference/glossary)
`temporal_samples`, `counterfactual_pairs`, `refactorings_without_adjoint`,
`claimed_universal_property` / `uniqueness_witness`, `declared_evolutions` et
`yoneda_observer_diff`.

Ces patrons se déclenchent donc lors de la phase **bundle**, lorsque la porte
d'audit a accès au projet complet ainsi qu'aux échantillons modaux-temporels
fournis par le harnais d'audit.

Cette page paraphrase le prédicat de chaque entrée d'après
`crates/verum_kernel/src/arch_anti_pattern.rs`. Pour la structure générale du
catalogue, voir [Vue d'ensemble des anti-patrons](./overview.md). Pour les
primitives MTAC elles-mêmes, voir [la page d'architecture MTAC](../mtac.md).

---

## AP-027 — TemporalInconsistency {#ap-027}

**Sévérité :** erreur · **Phase :** bundle · **Bande :** mtac

**Prédicat.** `forall (t1, shape1), (t2, shape2) ∈
DiagnosticContext.temporal_samples.
shape1.foundation == shape2.foundation`. À travers chaque paire d'instants
échantillonnés (dès lors qu'au moins deux échantillons sont fournis), la
fondation du cog doit rester stable.

**Pourquoi c'est important.** Un invariant MTAC `Always(Φ)` exige que `Φ`
tienne à tout instant futur. La stabilité de la fondation en est l'instance
canonique pour l'architecture : un cog qui est en HoTT à `t₀` et en Cubical à
`t₁` possède deux fondations méta-théoriques distinctes, et tout théorème cité à
travers la frontière temporelle perd sa force méta-théorique.

**Diagnostic.**
```text
ATS-V-AP-027 [error] in cog `my_app.alpha`:
  Foundation drifts across time samples (detected at "future")
  An MTAC `Always(Φ)` invariant requires the foundation to be stable across
  all time points. This cog's temporal samples show foundation drift
  between time points.
```

**Remédiation.** Soit alignez la fondation sur toute la trajectoire (conservez
une unique fondation à travers les échantillons temporels), soit déclarez un
pont de fondation explicite via `@arch_corpus(foundation_bridges: [...])` ou
`@framework(bridge_corpus, ...)`.

---

## AP-028 — CounterfactualBrittleness {#ap-028}

**Sévérité :** avertissement · **Phase :** bundle · **Bande :** mtac

**Prédicat.** `forall pair ∈
DiagnosticContext.counterfactual_pairs.
!pair.stability_invariants.is_empty()`. Chaque paire de décisions
contrefactuelles déclarée doit spécifier au moins un invariant de stabilité
évalué à travers la décision de base et la décision alternative.

**Pourquoi c'est important.** La fragilité contrefactuelle est l'analogue
architectural d'une affirmation de stabilité tirée de l'absence de preuve : un
échange de décision dont la liste `stability_invariants` est vide n'affirme rien
sur ce qui survit lorsqu'une décision alternative est choisie.

**Remédiation.** Renseignez `stability_invariants` sur chaque
`CounterfactualPair` (par exemple `[ArchProposition.PublicApiUnchanged,
ArchProposition.FoundationStable]`) et vérifiez que chaque invariant listé tient
sous les deux décisions via l'évaluateur contrefactuel.

---

## AP-029 — MissedAdjoint {#ap-029}

**Sévérité :** avertissement · **Phase :** bundle · **Bande :** mtac

**Prédicat.** `DiagnosticContext.refactorings_without_adjoint.is_empty()`.
Chaque refactorisation déclarée doit avoir sa paire adjointe inverse déclarée
(via `AdjunctionWitness` dans [`core.architecture.mtac`](../mtac.md)).

**Pourquoi c'est important.** Les refactorisations sont des foncteurs
`F: Old → New`. Une refactorisation sans son adjoint droit `G: New → Old` ne
peut pas être annulée — l'architecture perd son optionalité. Chaque
refactorisation canonique (`Inline ⊣ Extract`, `Specialise ⊣ Generalise`,
`Decompose ⊣ Compose`, `Strengthen ⊣ Weaken`) est une paire adjointe ; n'en
déclarer qu'une moitié viole la discipline de réversibilité.

**Remédiation.** Appariez chaque refactorisation à sa contrepartie adjointe dans
[`AdjunctionWitness`](../adjunctions) (`forward_name`, `backward_name`,
`preserved` et `gained`), ou marquez explicitement l'évolution comme
irréversible (`Reversibility.Irreversible`).

---

## AP-030 — UniversalPropertyViolation {#ap-030}

**Sévérité :** erreur · **Phase :** bundle · **Bande :** mtac

**Prédicat.** `DiagnosticContext.claimed_universal_property.is_some() ⇒
DiagnosticContext.uniqueness_witness.is_some()`. Toute unicité de propriété
universelle revendiquée doit porter un témoin.

**Pourquoi c'est important.** Les assertions de propriété universelle (« ceci
est l'unique cog satisfaisant X ») sont plus fortes que les assertions
existentielles ; sans témoin d'unicité, le cog ne peut pas servir de modèle
canonique de Yoneda.

**Remédiation.** Soit fournissez `uniqueness_witness` aux côtés de la
revendication de propriété universelle, soit affaiblissez la revendication en
une assertion existentielle.

---

## AP-031 — PhantomEvolution {#ap-031}

**Sévérité :** avertissement · **Phase :** bundle · **Bande :** mtac

**Prédicat.** `forall e : ArchEvolution ∈
DiagnosticContext.declared_evolutions.
!e.trigger.is_empty() ∧ e.trigger != "never"`. Chaque chemin d'évolution déclaré
doit porter un déclencheur concret et satisfiable plutôt qu'une chaîne vide ou
`"never"`.

**Pourquoi c'est important.** Une évolution fantôme est un chemin d'évolution
que l'architecture *déclare* avec un déclencheur qui ne peut jamais se
déclencher. Elle induit en erreur les relecteurs humains et les outils
automatisés en laissant croire qu'un chemin de mise à niveau existe alors que le
système ne peut jamais atteindre le déclencheur.

**Remédiation.** Soit fournissez une condition de déclenchement concrète sur
l'entrée `ArchEvolution`, soit supprimez la déclaration d'évolution.

---

## AP-032 — YonedaInequivalentRefactor {#ap-032}

**Sévérité :** erreur · **Phase :** bundle · **Bande :** mtac

**Prédicat.** `forall (observer, equivalent) ∈
DiagnosticContext.yoneda_observer_diff. equivalent == true`, et (sous la
vérification de clôture AT-3 `check_yoneda_canonical_roster_complete_v`) chaque
verdict `equivalent: true` revendiqué dans `yoneda_verdicts_claimed` doit
couvrir l'ensemble des cinq observateurs canoniques (`EndUser`, `PeerCog`,
`Stakeholder`, `Auditor`, `Adversary`).

**Pourquoi c'est important.** Par le principe architectural de Yoneda, deux
architectures sont équivalentes au sens de Yoneda si et seulement si la
projection de chaque observateur canonique concorde (voir
[`core.architecture.yoneda`](../operationalisation.md#2-10-core-architecture-yoneda)). Une refactorisation
revendiquée équivalente au sens de Yoneda tout en modifiant la projection pour
un observateur quelconque — ou en omettant des observateurs canoniques dans la
vérification — est une affirmation d'équivalence invalide.

**Remédiation.** Soit mettez à jour la refactorisation afin que les cinq
observateurs canoniques (`observer_full_canonical_roster()`) concordent, soit
rétrogradez l'affirmation vers une relation structurelle plus faible et notifiez
les observateurs concernés.

---

## Voir aussi {#see-also}

- [Vue d'ensemble du catalogue des anti-patrons](./overview.md) — page
  d'indexation avec le tableau complet des 46 entrées et la bande d'honnêteté
  des preuves (AP-041..AP-046).
- [Noyau capacité / composition (AP-001..AP-010)](./classical.md)
- [Ontologie frontière / cycle de vie / capacité + hygiène d'articulation CVE (AP-011..AP-026 + AP-033..AP-040)](./articulation.md)
- [Page d'architecture MTAC](../mtac.md) — primitives modales-temporelles
  étendues par cette bande.
- [Adjonctions](../adjunctions.md) — fondement formel de
  AP-029 `MissedAdjoint`.
- [Raisonnement contrefactuel](../counterfactual.md) — fondement formel de
  AP-028 `CounterfactualBrittleness`.
