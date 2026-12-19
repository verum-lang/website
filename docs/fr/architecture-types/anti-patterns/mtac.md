---
sidebar_position: 5
title: "Anti-patrons modaux-temporels (AP-027 .. AP-032)"
description: "La bande MTAC : incohérence temporelle, fragilité contrefactuelle, adjoint manquant, violation de propriété universelle, évolution fantôme, refactorisation non équivalente au sens de Yoneda."
slug: "/fr/docs/architecture-types/anti-patterns/mtac"
locale: "fr"
canonicalId: "architecture-types/anti-patterns/mtac"
canonicalSha256: "17c16c0fdacbb116"
---

# Anti-patrons modaux-temporels (AP-027 .. AP-032) {#modal-temporal-anti-patterns-ap-027-ap-032}

La bande 3 couvre les défauts architecturaux du **calcul architectural
modal-temporel** (selon la spécification §20–§23). Les patrons de cette
bande requièrent des entrées supplémentaires au-delà de la `Shape` du
cog — spécifiquement les champs de
[`DiagnosticContext`](../../reference/glossary) `temporal_samples`,
`counterfactual_pairs`, `refactorings_without_adjoint`,
`claimed_universal_property` / `uniqueness_witness`,
`declared_evolutions` et `yoneda_observer_diff`.

Ces patrons se déclenchent donc lors de la phase **bundle**, lorsque la
porte d'audit a accès au projet complet ainsi qu'aux échantillons
modaux-temporels fournis par le développeur / harnais d'audit.

Cette page paraphrase le prédicat de chaque entrée d'après le catalogue
canonique des anti-patrons et ses prédicats par patron. Pour la
structure générale du catalogue, voir
[Vue d'ensemble des anti-patrons](./overview.md). Pour les primitives MTAC
elles-mêmes, voir [la page d'architecture MTAC](../mtac.md).

---

## AP-027 — TemporalInconsistency {#ap-027}

**Sévérité :** erreur · **Phase :** bundle · **Stable depuis :** v0.2

**Prédicat.** `forall (t1, shape1), (t2, shape2) ∈
DiagnosticContext.temporal_samples.
shape1.foundation == shape2.foundation`. À travers chaque paire
d'instants échantillonnés, la fondation du cog doit rester stable.

**Pourquoi c'est important.** Un invariant MTAC `Always(Φ)` exige que
`Φ` tienne à tout instant futur. La stabilité de la fondation en est
l'instance canonique pour l'architecture : un cog qui est en HoTT à t₀
et en Cubical à t₁ possède de fait deux architectures distinctes, et
tout théorème cité à travers la frontière temporelle perd sa force
méta-théorique.

**Diagnostic.**
```text
ATS-V-AP-027 [error] in cog `my_app.alpha`:
  Foundation drifts across time samples (detected at Future(1735689600))
  An MTAC `Always(Φ)` invariant requires the foundation to be stable across
  all time points. This cog's temporal samples show foundation drift
  between time points.
```

**Remédiation.** Soit alignez la fondation sur toute la trajectoire
(choisissez une fondation et tenez-vous-y), soit ajoutez un attribut
explicite `@arch_corpus(foundation_bridge, ...)` qui prouve que le
changement de fondation préserve le sens.

---

## AP-028 — CounterfactualBrittleness {#ap-028}

**Sévérité :** erreur · **Phase :** bundle · **Stable depuis :** v0.2

**Prédicat.** `forall pair ∈
DiagnosticContext.counterfactual_pairs.
forall inv ∈ pair.stability_invariants. holds(inv, pair.base) ∧
holds(inv, pair.alternative)`. Les invariants de stabilité de chaque
paire contrefactuelle doivent tenir sous la décision de base comme sous
la décision alternative.

**Pourquoi c'est important.** La fragilité contrefactuelle est
l'analogue architectural du « cela ne fonctionne que parce que nous
avons choisi X » — le système passe ses tests en raison d'une décision
arbitraire, et une décision alternative (un choix de framework
différent, une topologie différente) briserait silencieusement des
invariants que l'audit croyait structurels.

**Remédiation.** Soit généralisez le cog afin que les invariants tiennent
sous les deux décisions (le correctif architectural), soit retirez
l'invariant du contrat de la paire contrefactuelle (le correctif de
déclaration — admettre honnêtement la fragilité).

---

## AP-029 — MissedAdjoint {#ap-029}

**Sévérité :** erreur · **Phase :** bundle · **Stable depuis :** v0.2

**Prédicat.** `forall refactor ∈
DiagnosticContext.refactorings_without_adjoint.
exists adjoint(refactor)`. Chaque refactorisation revendiquée doit avoir
sa paire adjointe inverse déclarée (selon `AdjunctionWitness` dans
[`arch_mtac`](../mtac.md)).

**Pourquoi c'est important.** Les refactorisations sont des foncteurs
`F: Old → New`. Une refactorisation sans son adjoint droit
`G: New → Old` ne peut pas être annulée — l'architecture perd son
optionalité. Chaque refactorisation canonique (`Inline ⊣ Extract`,
`Specialise ⊣ Generalise`, `Decompose ⊣ Compose`,
`Strengthen ⊣ Weaken`) est une paire adjointe ; n'en déclarer qu'une
moitié est un oubli.

**Remédiation.** Ajoutez le foncteur inverse à la déclaration de
refactorisation. [`AdjunctionWitness`](../adjunctions) porte
`forward_name`, `backward_name`, ainsi que les listes de propriétés
`preserved` / `gained`.

---

## AP-030 — UniversalPropertyViolation {#ap-030}

**Sévérité :** indication · **Phase :** bundle · **Stable depuis :** v0.2

**Prédicat.** `DiagnosticContext.claimed_universal_property.is_some() ⇒
DiagnosticContext.uniqueness_witness.is_some()`. Toute unicité de
propriété universelle revendiquée doit porter un témoin.

**Pourquoi c'est important.** Les assertions de propriété universelle
(« ceci est L'unique cog satisfaisant X ») sont plus fortes que les
assertions existentielles ; sans témoin d'unicité, l'assertion est une
erreur de catégorie.

**Remédiation.** Soit fournissez le témoin d'unicité (un terme de
preuve ou un argument structurel), soit affaiblissez l'assertion en une
assertion existentielle.

---

## AP-031 — PhantomEvolution {#ap-031}

**Sévérité :** erreur · **Phase :** bundle · **Stable depuis :** v0.2

**Prédicat.** `forall e : ArchEvolution ∈
DiagnosticContext.declared_evolutions.
satisfiable(e.trigger)`. Chaque chemin d'évolution déclaré doit avoir un
déclencheur satisfiable.

**Pourquoi c'est important.** Une évolution fantôme est un chemin
d'évolution que l'architecture *promet* mais ne peut pas déclencher. La
chronique d'audit verrait l'évolution comme portante pour la feuille de
route du projet ; en réalité, le système n'atteint jamais le
déclencheur, de sorte que l'évolution est du code mort.

**Remédiation.** Soit supprimez l'évolution fantôme de la déclaration,
soit modifiez le déclencheur pour qu'il soit satisfiable dans un état
réaliste.

---

## AP-032 — YonedaInequivalentRefactor {#ap-032}

**Sévérité :** indication · **Phase :** bundle · **Stable depuis :** v0.2

**Prédicat.** `forall refactor.
yoneda_equivalent(refactor.before, refactor.after) ∨
declared_observer_change(refactor)`. Une refactorisation revendiquée
« équivalente au sens de Yoneda » doit effectivement préserver chaque
projection d'observateur (selon
[`yoneda_equivalent`](../../verification/proofs)) — ou, si le foncteur
d'observateur change réellement, la refactorisation doit déclarer ce
changement explicitement.

**Pourquoi c'est important.** La non-équivalence de Yoneda est la forme
la plus forte de changement architectural observable : le cog *apparaît
différent* à au moins un consommateur en aval. Une refactorisation
revendiquée « sûre » mais non équivalente au sens de Yoneda est un
changement cassant dissimulé.

**Remédiation.** Soit rétablissez l'équivalence de Yoneda (typiquement
en préservant les cinq observateurs canoniques — `EndUser`, `PeerCog`,
`Stakeholder`, `Auditor`, `Adversary`), soit annotez la refactorisation
comme modifiant l'observateur et notifiez les consommateurs en aval.

---

## Voir aussi {#see-also}

- [Vue d'ensemble du catalogue des anti-patrons](./overview.md) — la page
  d'indexation avec le tableau complet des 32 entrées.
- [Noyau capacité / composition (AP-001..AP-010)](./classical.md)
- [Ontologie frontière / cycle de vie / capacité (AP-011..AP-026)](./articulation.md)
- [Page d'architecture MTAC](../mtac.md) — les primitives
  modales-temporelles que cette bande étend.
- [Adjonctions](../adjunctions.md) — le fondement formel de
  AP-029 `MissedAdjoint`.
- [Raisonnement contrefactuel](../counterfactual.md) — le fondement
  formel de AP-028 `CounterfactualBrittleness`.
