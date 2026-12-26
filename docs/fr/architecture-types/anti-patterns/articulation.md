---
sidebar_position: 3
title: "Ontologie frontière / cycle de vie / capacité + hygiène d'articulation CVE (AP-011..AP-026 + AP-033..AP-040)"
description: "Anti-patrons d'ontologie frontière, cycle de vie et capacité (AP-011..AP-026) plus la bande d'hygiène d'articulation CVE (AP-033..AP-040) : admissibilité de strate, invariants de frontière, déclarations de messages, authentification, déterminisme, variantes de capacités, transitivité du cycle de vie, dérive de déclaration, alignement de fondation et discipline d'articulation CVE."
slug: "/fr/docs/architecture-types/anti-patterns/articulation"
locale: "fr"
canonicalId: "architecture-types/anti-patterns/articulation"
canonicalSha256: "1ddb5d6f5c568d50"
---

# Ontologie frontière / cycle de vie / capacité + hygiène d'articulation CVE (AP-011..AP-026 + AP-033..AP-040) {#boundary-lifecycle-capability-ontology-cve-articulation-hygiene-ap-011-ap-026-ap-033-ap-040}

Cette page couvre **24 anti-patrons** issus de deux bandes :

- **AP-011..AP-026 (16 patrons)** — ontologie frontière, cycle de vie et
  capacité. Ils couvrent **l'ontologie des capacités** (variantes linéaire /
  affine / pertinente / sans restriction), la **discipline des frontières**
  (déclarations de messages, authentification, invariants) et la **transitivité
  du cycle de vie / des fondations** (chaînes de citations transitives, dérive
  entre déclaration et corps, alignement entre fondation et contenu).
- **AP-033..AP-040 (8 patrons)** — hygiène d'articulation CVE. Ils couvrent la
  façon dont les cogs *articulent* leur décharge Constructive / Vérifiable /
  Exécutable : usage d'une citation rétractée, hypothèse sans plan de
  maturation, interprétation dans un corpus mature, usurpation d'observateur,
  audit sans bornes, substrat implicite, surextension d'ancrage et autoréférence
  sans témoin d'opérateur explicite.

Les patrons de cette page se déclenchent soit lors de **arch-check** (prédicats
par cog portant sur `Shape` et [`DiagnosticContext`](../../reference/glossary)),
soit lors de **post-arch** (prédicats transitifs qui parcourent le graphe des
cogs).

Chaque entrée paraphrase le prédicat appliqué dans
`crates/verum_kernel/src/arch_anti_pattern.rs`. Pour l'index complet du
catalogue à 46 patrons, voir [Vue d'ensemble des anti-patrons](./overview.md) et
[Index du catalogue](./coherence.md).

---

## AP-011 — AbsoluteBoundaryAttempt {#ap-011}

**Sévérité :** erreur · **Phase :** arch-check · **Bande :** ontology

**Prédicat.** `Shape.stratum ≠ MsfsStratum.LAbs`. Un cog déclarant
`stratum: MsfsStratum.LAbs` viole AFN-T α (théorème 5.1 de MSFS) : la strate de
fondation absolue est uniformément vide par construction.

**Pourquoi c'est important.** `LAbs` est le marqueur « hors hiérarchie » de la
hiérarchie MSFS ; un cog qui *revendique* son appartenance à `LAbs` affirme
quelque chose que AFN-T α réfute. Cette vérification protège la
[tour de réflexion](../../verification/reflection-tower) contre une corruption
silencieuse de strate.

**Remédiation.** Changez la strate pour l'une de `{LFnd, LCls, LClsTop}` selon
la position réelle du cog dans l'espace des modules.

---

## AP-012 — InvariantViolation {#ap-012}

**Sévérité :** erreur · **Phase :** post-arch · **Bande :** ontology

**Prédicat.** `forall (boundary, invariant, holds) ∈
DiagnosticContext.boundary_invariant_status. holds == true`. Chaque
`BoundaryInvariant` déclaré (`AllOrNothing`, `DeterministicSerialisation`,
`AuthenticatedFirst`, `BackpressureHonoured`, `CustomInvariant(Text)`) dans
`preserves` doit être préservé par l'implémentation du cog.

**Pourquoi c'est important.** Les invariants de frontière forment le contrat
auquel les deux parties s'arriment. Une frontière qui *déclare* `AllOrNothing`
mais admet du trafic à état partiel présente une sémantique transactionnelle non
valide — les consommateurs en aval comptent sur le respect du contrat.

**Remédiation.** Soit retirez l'invariant de `preserves` (assumez le contrat
assoupli), soit restructurez le corps pour le respecter (par exemple en
enveloppant les mises à jour d'état dans un coordinateur ou une validation en
deux phases).

---

## AP-013 — DanglingMessageType {#ap-013}

**Sévérité :** erreur · **Phase :** arch-check · **Bande :** ontology

**Prédicat.** `DiagnosticContext.dangling_message_types.is_empty()`. Chaque type
de message inter-modules envoyé ou reçu par le corps du cog doit être déclaré
dans la liste `messages_in` ou `messages_out` de la frontière.

**Pourquoi c'est important.** Un trafic inter-modules non déclaré provoque une
dérive silencieuse de schéma : les consommateurs ne peuvent pas valider ce qui
traverse l'arête, et l'auditeur ne peut pas vérifier la compatibilité entre
l'émetteur et le récepteur.

**Remédiation.** Ajoutez chaque type traversant la frontière à la liste
`messages_in` / `messages_out` en tant que `MessageType` déclaré (par exemple
`MessageType.TypedMessage(name, schema_hash)` dans `core.architecture.types`)
apparié à un `WireEncoding` typé (`VerumNative`, `ProtoBuf(Text)`,
`JsonEncoding(Text)` ou `MsgPack` ; évitez `RawBytes` sans justification).

---

## AP-014 — UnauthenticatedCrossing {#ap-014}

**Sévérité :** erreur · **Phase :** arch-check · **Bande :** ontology

**Prédicat.** `boundary.physical_layer == BoundaryPhysicalLayer.NetworkLayer ⇒
BoundaryInvariant.AuthenticatedFirst ∈ boundary.invariants` (vérifié via
`DiagnosticContext.network_boundaries_without_auth`). Toute frontière réseau
doit déclarer `BoundaryInvariant.AuthenticatedFirst`.

**Pourquoi c'est important.** Le trafic réseau sans authentification préalable
admet des commandes non authentifiées à travers des frontières de confiance. La
vérification fait de l'authentification du pair avant le traitement de la charge
utile une exigence architecturale explicite.

**Remédiation.** Ajoutez `BoundaryInvariant.AuthenticatedFirst` à la liste
`invariants` de la frontière et câblez le mécanisme d'authentification
correspondant (mTLS, certificats client TLS, jetons bearer OAuth2 ou identités
SPIFFE).

---

## AP-015 — DeterministicViolation {#ap-015}

**Sévérité :** erreur · **Phase :** arch-check · **Bande :** ontology

**Prédicat.** `DiagnosticContext.deterministic_violations.is_empty()`. Aucune
fonction annotée avec `@deterministic` ne doit invoquer de primitives non
déterministes (heure système, génération de nombres aléatoires, date de
modification du système de fichiers ou ordonnancement réseau).

**Pourquoi c'est important.** Les fonctions `@deterministic` soutiennent la
vérification par rejeu et les tests par simulation déterministe (DST) : leur
sortie doit être une fonction pure de leurs entrées et de leur graine à travers
les exécutions, les hôtes et les domaines d'horloge.

**Remédiation.** Soit retirez `@deterministic`, soit injectez explicitement la
dépendance non déterministe comme un
[contexte](../../language/context-system) (`using [Clock, Rng]`) ou comme
paramètre et fournissez une implémentation déterministe dans les tests.

---

## AP-016 — CapabilityDuplication {#ap-016}

**Sévérité :** erreur · **Phase :** arch-check · **Bande :** ontology

**Prédicat.** `forall c : Linear ∈ Shape.requires.
multiplicity(c, Shape.exposes ∪ uses(cog)) ≤ 1` (vérifié via
`DiagnosticContext.linear_capability_duplications`). Une capacité linéaire
(`@quantity(1)`) peut être consommée au plus une fois par liaison.

**Pourquoi c'est important.** La linéarité correspond à une multiplicité de 1 ;
utiliser une capacité linéaire deux fois équivaut à fabriquer une nouvelle
capacité et viole la discipline de logique sous-structurelle qui sous-tend la
comptabilité des ressources d'ATS-V.

**Remédiation.** Consommez la capacité une seule fois, passez la liaison de
`@quantity(1)` à `@quantity(omega)` lorsque la duplication est acceptable, ou
utilisez un combinateur de séparation explicite si la ressource prend en charge
le partitionnement.

---

## AP-017 — OrphanCapability {#ap-017}

**Sévérité :** avertissement · **Phase :** arch-check · **Bande :** ontology

**Prédicat.** `forall c : Relevant ∈ Shape.requires.
exercised(c, body(cog))` (vérifié via
`DiagnosticContext.relevant_capability_orphans`). Une capacité pertinente
(relevant) déclarée dans `requires` doit être exercée au moins une fois dans le
corps du cog.

**Pourquoi c'est important.** Les capacités pertinentes portent un contrat
d'utilisation « au moins une fois ». Une capacité pertinente inutilisée signale
soit du code mort, soit une déclaration `requires` obsolète qui surestime ce
dont le cog a réellement besoin.

**Remédiation.** Soit retirez la capacité orpheline de `requires`, soit ajoutez
le site de consommation manquant dans le corps.

---

## AP-018 — MissingHandoff {#ap-018}

**Sévérité :** erreur · **Phase :** post-arch · **Bande :** ontology

**Prédicat.** Pour toute composition `A ⊗ B`, `B.requires ⊆ A.exposes` (vérifié
via `DiagnosticContext.composition_handoff_gaps`). Chaque capacité requise par
un cog pair dans `composes_with` doit être exposée dans la transmission.

**Pourquoi c'est important.** La composition `A ⊗ B` ne peut pas passer la
vérification de types lorsqu'un pair requiert des capacités que le cog émetteur
n'expose pas ; les transmissions non consignées dissimulent le flux de capacités
à l'auditeur.

**Remédiation.** Ajoutez la capacité manquante à `exposes`, ou retirez le pair
de `composes_with` et faites passer le flux par un cog intermédiaire qui assure
la transmission.

---

## AP-019 — FoundationDowngrade {#ap-019}

**Sévérité :** erreur · **Phase :** post-arch · **Bande :** ontology

**Prédicat.** `forall (A → ... → B) ∈ proof_chain.
A.foundation.strength ≥ B.foundation.strength ∨
exists bridge(A, B)` (vérifié via `DiagnosticContext.foundation_downgrades`).
Une chaîne de preuves — directe ou transitive — ne doit pas rétrograder
silencieusement la fondation entre deux étapes sans un pont fonctoriel
explicite.

**Pourquoi c'est important.** Composer avec un pair dont la fondation est
strictement plus faible rétrograde silencieusement des preuves portantes. Dans
le cas transitif, une chaîne multi-sauts telle que `Cubical → HoTT → ZFC` peut
sembler localement plausible tout en affaiblissant néanmoins les fondations de
bout en bout.

**Implémentation.** La vérification s'exécute à la fois sur la surface d'arête
directe à un saut et sur la couche transitive adossée à
`verum_kernel::arch_transitive::for_each_transitive_peer`. Les violations
indirectes remontent dans `PhaseInputs.foundation_downgrades` avec `depth ≥ 2` ;
le vérificateur AP-019 consomme les deux sources. Voir
[Protocole d'audit → Couche de résolution transitive des pairs](../audit-protocol#10-the-transitive-peer-resolution-layer).

**Remédiation.** Ajoutez un pont fonctoriel cité via
`@framework(bridge_corpus, ...)` ou `@arch_corpus(foundation_bridges: [...])`,
ou alignez la chaîne de preuves sur une fondation compatible de bout en bout.

---

## AP-020 — TimeBoundLeakage {#ap-020}

**Sévérité :** erreur · **Phase :** arch-check · **Bande :** ontology

**Prédicat.** `forall c : TimeBound ∈ Shape.requires.
exercised_within(c.until, c)` (vérifié via
`DiagnosticContext.time_bound_leaks`). Une `Capability.TimeBound` ne doit pas
être utilisée au-delà de son TTL déclaré.

**Pourquoi c'est important.** Utiliser une capacité bornée dans le temps après
son expiration déclarée est l'équivalent en durée de vie des capacités d'un
accès après libération (use-after-free) : l'émetteur supposait que le droit
expirerait avant l'exécution du site d'appel.

**Remédiation.** Soit resserrez la portée d'émission ou ajustez le TTL afin
qu'il couvre la fenêtre d'utilisation, soit isolez l'opération tardive dans un
cog distinct qui acquiert une nouvelle capacité bornée dans le temps.

---

## AP-021 — PersistenceMismatch {#ap-021}

**Sévérité :** avertissement · **Phase :** arch-check · **Bande :** ontology

**Prédicat.** `forall c : Persist ∈ Shape.requires.
durable(operations_under(c))` (vérifié via
`DiagnosticContext.persistence_mismatches`). Une déclaration
`Capability.Persist` doit correspondre à des opérations possédant une sémantique
durable.

**Pourquoi c'est important.** Déclarer
`Capability.Persist(PersistenceMedium.Disk(path))` (ou
`capability_persist_disk(path)`) pour une écriture dans un tampon en mémoire
surestime la garantie de durabilité : la chronique d'audit consigne une
persistance durable alors même que l'état s'évapore à la fin du processus.

**Remédiation.** Soit ajoutez la barrière de durabilité (`fsync`, validation en
base de données ou ajout dans un journal durable) à l'opération, soit remplacez
`Persist` par une capacité non durable telle que `Write`.

---

## AP-022 — CapabilityLaundering {#ap-022}

**Sévérité :** erreur · **Phase :** post-arch · **Bande :** ontology

**Prédicat.** `DiagnosticContext.capability_laundering_chain_length < 2`. Les
chaînes d'élévation de privilèges multi-sauts (telles que
`Escalate → Persist → Network`) passant par des cogs intermédiaires sans
justification explicite à chaque saut sont rejetées.

**Pourquoi c'est important.** Le blanchiment de capacités est l'analogue
architectural de l'élévation de privilèges multi-sauts : le privilège effectif
exercé en fin de chaîne dépasse ce que toute déclaration individuelle justifie
explicitement.

**Remédiation.** Rendez chaque saut élevant les privilèges explicite dans les
listes `composes_with` / `exposes` du cog émetteur et dans la liste `requires`
du cog destinataire, ou repliez la chaîne en un unique site d'escalade
examinable.

---

## AP-023 — FoundationForgery {#ap-023}

**Sévérité :** erreur · **Phase :** post-arch · **Bande :** ontology

**Prédicat.** `DiagnosticContext.foundation_forgeries.is_empty()` —
`Shape.foundation` doit correspondre au corpus d'axiomes cité par les
déclarations `@framework(...)` à l'intérieur du cog.

**Pourquoi c'est important.** Un cog déclarant `foundation: Foundation.Hott`
tout en citant des axiomes qui requièrent ZFC importe des hypothèses issues du
mauvais univers méta-théorique, ce qui rend le corpus de preuves local
incohérent.

**Remédiation.** Soit alignez le corpus cité sur la fondation déclarée, soit
modifiez `Shape.foundation` pour qu'il corresponde au corpus cité, soit insérez
un pont de fondation explicite.

---

## AP-024 — TransitiveLifecycleRegression {#ap-024}

**Sévérité :** erreur · **Phase :** post-arch · **Bande :** ontology

**Prédicat.** `forall path = (A_1 → ... → A_n) ∈ citation_chain.
A_1.lifecycle.rank() ≤ A_n.lifecycle.rank()`. Un cog ne doit pas citer
transitivement un artefact de rang de cycle de vie strictement inférieur (une
violation se déclenche dès qu'un cog terminal atteignable satisfait
`lc.rank() < self_rank`). Cela généralise
[AP-009 LifecycleRegression](./classical.md#ap-009) aux chaînes multi-sauts.

**Pourquoi c'est important.** Un théorème `[T]` citant un conditionnel `[C]` qui
cite à son tour une hypothèse `[H]` ou une interprétation `[I]` repose malgré
tout sur des fondations non prouvées, même si la citation directe paraît
inoffensive.

**Implémentation.** Vérifié via
`verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`, un
parcours en profondeur sur `Session.arch_shape_registry` doté d'une prévention
des cycles et de `MAX_TRANSITIVE_DEPTH = 32`. Les régressions de profondeur 1
sont capturées par AP-009 ; les chaînes multi-sauts (`depth ≥ 2`) remontent dans
`PhaseInputs.transitive_lifecycle_regressions` en préservant le chemin des cogs
intermédiaires.

**Remédiation.** Amenez chaque maillon de la chaîne à maturation au moins au
rang de l'artefact citant, ou rétractez / rétrogradez la dépendance citante.

---

## AP-025 — DeclarationDrift {#ap-025}

**Sévérité :** avertissement (erreur pour les entrées `consumes` mal formées AT-5) · **Phase :** arch-check · **Bande :** ontology

**Prédicat.** `Shape == infer_shape(body(cog))` (vérifié via
`DiagnosticContext.declaration_drift`), et chaque entrée dans `Shape.consumes`
doit respecter `<resource>/<positive_int> <unit>` où
`unit ∈ {bytes, ops, ms, ns}` (vérifié par `check_consumes_format_v`, qui émet
`AP-025` avec la sévérité `Error`).

**Pourquoi c'est important.** La dérive de déclaration signifie que l'empreinte
`@arch_module(...)` diverge de ce que fait réellement le corps — soit en
omettant des capacités utilisées (surface cachée), soit en revendiquant des
capacités inutilisées (empreinte obsolète). Des chaînes `consumes` en format
libre cassent également la comptabilité des ressources en aval.

**Remédiation.** Mettez à jour `@arch_module(...)` pour qu'il corresponde à la
forme inférée (ou ajustez le corps pour qu'il corresponde à la déclaration), et
réécrivez toute entrée `consumes` sous forme canonique (par exemple
`"randomness/16384 bytes"` ou `"compute/1000000 ops"`).

---

## AP-026 — FoundationContentMismatch {#ap-026}

**Sévérité :** erreur · **Phase :** arch-check · **Bande :** ontology

**Prédicat.** `forall (construct, f) ∈
DiagnosticContext.foreign_foundation_constructs.
f.directly_subsumed_by(&Shape.foundation)`. Chaque construction propre à une
fondation utilisée dans le corps doit appartenir à la fondation déclarée du cog
ou à une fondation directement subsumée par celle-ci (identité, `Mltt → Cic`,
`Hott → Cubical`).

**Pourquoi c'est important.** Tandis qu'AP-023 vérifie la contrefaçon de
fondation au niveau déclaration-vers-corpus, AP-026 détecte les constructions de
fondations étrangères à l'intérieur même du corps (comme des éliminateurs
propres à CIC dans un cog déclaré en HoTT sans pont).

**Remédiation.** Soit insérez un pont de fondation pour la construction, soit
modifiez `Shape.foundation` vers une fondation qui la subsume, soit réécrivez le
corps à l'aide de constructions natives à la fondation déclarée.

---

## Bande d'hygiène d'articulation CVE (AP-033 .. AP-040) {#cve-articulation-hygiene-band-ap-033--ap-040}

La bande d'hygiène d'articulation CVE opérationnalise les concepts portants de
[l'architecture CVE](../cve/overview.md) : les
[trois sens de l'axe E](../cve/three-axes.md#three-senses), la
[discipline d'articulation à sept symboles](../cve/seven-symbols.md), la
[divulgation du substrat cognitif](../cve/overview.md#substrate-disclosure), la
[frontière d'ancrage formel](../cve/overview.md#anchoring-disclosure), la
[terminaison de l'audit via le but déclaré](../cve/overview.md#purpose-disclosure),
la discipline de registre L6 et la règle opérateur plus point fixe pour
l'autoréférence. AP-040 applique
[l'invariant de révision architecturale **R4**](../cve/architectural-revisions.md).

Les patrons de cette bande se déclenchent soit lors de **arch-check** (prédicats
par cog inspectant `Shape.lifecycle` et `Shape.declarations`), soit lors de
**post-arch** (vérifications de graphe et de chronique).

---

## AP-033 — RetractedCitationUse {#ap-033}

**Sévérité :** erreur · **Phase :** post-arch · **Bande :** cve-ah

**Prédicat.** `¬ matches(Shape.lifecycle, Lifecycle.Retracted(..)) ⇒
forall (_, lc) ∈ DiagnosticContext.cited_lifecycles.
¬ matches(lc, Lifecycle.Retracted(..))`. Aucun cog actif (non rétracté) ne peut
citer un cog `[✗]` `Lifecycle.Retracted`.

**Pourquoi c'est important.** Distinct de
[AP-009 LifecycleRegression](./classical.md#ap-009) : AP-009 se déclenche sur
une régression de rang en général ; AP-033 se déclenche spécifiquement sur une
citation `[✗]` quel que soit le rang citant. Le champ de motif de la rétractation
est portant — une citation silencieuse défait le rôle de contre-exemple de la
chronique d'audit selon
[la spécification cve-architecture §3.5](../cve/seven-symbols.md#37-retracted--withdrawn).

**Remédiation.** Retirez la citation, ou migrez vers l'artefact de remplacement
déclaré dans l'enregistrement de rétractation.

---

## AP-034 — HypothesisWithoutMaturationPlan {#ap-034}

**Sévérité :** erreur en mode strict, avertissement sinon · **Phase :** arch-check · **Bande :** cve-ah

**Prédicat.**
`matches(Shape.lifecycle, Lifecycle.Hypothesis(..)) ⇒
DiagnosticContext.has_plan_attribute`.

**Pourquoi c'est important.** Selon
[la spécification cve-architecture §3.5](../cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan),
une hypothèse `[H]` porte un engagement structurel envers un chemin de
maturation articulé. Sans `@plan(...)`, le cog se dégrade opérationnellement en
interprétation `[I]` — un violateur CVE non reconnu.

**Remédiation.** Ajoutez `@plan(target: "...", milestones: [...])` au cog, ou
rétrogradez explicitement vers `Lifecycle.Interpretation("...")`.

---

## AP-035 — InterpretationInMatureCorpus {#ap-035}

**Sévérité :** erreur · **Phase :** arch-check · **Bande :** cve-ah

**Prédicat.**
`matches(Shape.lifecycle, Lifecycle.Interpretation(..)) ⇒
¬ Shape.strict ∧ ¬ DiagnosticContext.in_mature_corpus`.

**Pourquoi c'est important.** Selon
[la spécification cve-architecture §3.4 + §6.7 L6](../cve/seven-layers.md#9-l6--the-frame-itself),
les corpus matures ou stricts doivent contenir zéro entrée `[I]`. Le statut
`[I]` signale l'absence des trois axes CVE sans plan de formalisation. Clôturez
chaque `[I]` en le prouvant (`[T]`/`[C]`), en le rétrogradant vers `[H]` avec
`@plan(...)`, ou en supprimant le cog.

**Remédiation.** Appliquez l'une des trois transformations ci-dessus plutôt que
de laisser des entrées `[I]` dans des corpus stricts ou matures.

---

## AP-036 — ObserverImpersonation {#ap-036}

**Sévérité :** erreur · **Phase :** post-arch · **Bande :** cve-ah

**Prédicat.** `DiagnosticContext.observer_role_register_mismatches.is_empty()`.
Chaque émission étiquetée par un observateur dans la chronique d'audit doit
avoir un registre d'assertion correspondant au rôle d'observateur déclaré.

**Pourquoi c'est important.** Selon
[la spécification cve-architecture §6.7 L6 + §16](../cve/articulation-hygiene.md),
une collision de registres entre rôles d'observateur (par exemple une assertion
`EndUser` rattachée à une revendication de forme architecturale relevant du
registre `Auditor` ou `Architect`) introduit un défaut silencieux dans la
chronique d'audit. Distinct de [AP-029 MissedAdjoint](./mtac.md#ap-029) : AP-029
se déclenche sur des refactorisations non appariées ; AP-036 se déclenche sur
des inadéquations observateur/registre dans la prose de la chronique.

**Remédiation.** Soit restreignez le rôle d'observateur à un rôle correspondant
au contenu de l'assertion, soit qualifiez l'assertion pour préciser la couche
sur laquelle elle porte. Il s'agit d'un critère de revue d'articulation ;
`verum audit --bundle` n'établit pas de preuve L6 universelle de cette
propriété.

---

## AP-037 — BoundlessAudit {#ap-037}

**Sévérité :** erreur · **Phase :** arch-check · **Bande :** cve-ah

**Prédicat.**
`Shape.strict ⇒ Shape.declarations.is_some() ∧ Shape.declarations.purpose.is_some()`.

**Pourquoi c'est important.** Selon
[la spécification cve-architecture §14.6](../audit-protocol.md#purpose-termination),
un audit se termine relativement à un `Purpose` déclaré. Sans lui, le protocole
n'a aucun critère d'arrêt et dégénère en polissage sans fin.

**Remédiation.** Ajoutez un `Purpose` dans `@arch_module(declarations: ...)` :

```verum
@arch_module(
    strict: true,
    cve_closure_C: "my_app.service.new",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum test",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "order_validation",
            k_min: CveThresholdK.FullWitness,        // ou TypedSchema, ReferenceImplBounded
            v_min: CveThresholdV.TypecheckPlusTests, // ou FullFormalProof, NamedCertification
            e_min: CveThresholdE.StructurallyReady,  // ou DeployedInOneEnv, FunctorialOnly
        }),
        ..shape_declarations_empty()
    },
)
module my_app.service;
```

---

## AP-038 — ImplicitSubstrate {#ap-038}

**Sévérité :** erreur · **Phase :** arch-check · **Bande :** cve-ah

**Prédicat.**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ Shape.strict) ⇒
Shape.declarations.substrate.is_some()`.

**Pourquoi c'est important.** Selon
[la spécification cve-architecture §1.5](../cve/overview.md#substrate-disclosure),
déclarer le substrat cognitif fait partie de l'hygiène opérationnelle — CVE
divulgue son mode analytique plutôt que de se présenter comme un appareil
universel neutre.

**Remédiation.** Ajoutez `substrate` à `@arch_module(declarations: ...)` :

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "my_app.proof.witness",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        // ... ou HolisticRelational, ActionCentric, TraditionTransmitting
        ..shape_declarations_empty()
    },
)
module my_app.proof;
```

---

## AP-039 — AnchoringOverextension {#ap-039}

**Sévérité :** erreur en mode strict, avertissement sinon · **Phase :** arch-check · **Bande :** cve-ah

**Prédicat.**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ ¬ in_chl_domain(Shape.foundation))
⇒ Shape.declarations.anchoring.is_some()`.

Le domaine CHL est `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}` ;
`CustomFoundation(name, corpus)` se situe **hors** du domaine CHL.

**Pourquoi c'est important.** Selon
[la spécification cve-architecture §4.5](../cve/overview.md#anchoring-disclosure),
étendre la loi CVE au-delà de l'ancrage Curry-Howard-Lawvere (théorie des
automates, théorie du contrôle, protocoles distribués, systèmes fonctionnels,
conception institutionnelle) exige une déclaration explicite afin que l'artefact
n'hérite pas silencieusement d'une sémantique CHL qu'il ne satisfait pas.

**Remédiation.** Fournissez `anchoring` dans `ShapeDeclarations` dès qu'un
cog `Lifecycle.Theorem(...)` opère sous une fondation personnalisée hors CHL.
Comme `verum_kernel::arch_parse::parse_foundation` n'accepte actuellement que
les six variantes canoniques nues du domaine CHL (`ZfcTwoInacc`, `Hott`,
`Cubical`, `Cic`, `Mltt`, `Eff`) dans `@arch_module(foundation: ...)` et
rejette `CustomFoundation(...)` avec `ArchParseError.UnknownVariant`, une
fondation personnalisée est construite par programme sur `ModuleShape` (ou
citée via `@framework(<corpus>, "<citation>")` aux côtés de la déclaration par
attribut) :

```verum
mount core.architecture.types.{
    FormalAnchoring, Foundation, Lifecycle, ModuleShape,
    ShapeDeclarations, shape_declarations_empty,
    shape_default_for_unannotated,
};

public fn automaton_shape() -> ModuleShape {
    ModuleShape {
        lifecycle:  Lifecycle.Theorem("v1.0"),
        foundation: Foundation.CustomFoundation("automata", "dfa_corpus"),
        declarations: Maybe.Some(ShapeDeclarations {
            anchoring: Maybe.Some(FormalAnchoring.AutomataTheory),
            // ... ou ControlTheory, DistributedProtocols, FunctionalSystems,
            //     InstitutionalDesign, CustomAnchoring("...")
            ..shape_declarations_empty()
        }),
        ..shape_default_for_unannotated()
    }
}
```

Lorsque vous utilisez `@arch_module(...)` sur un module dont le corpus externe
se situe hors de CHL, attachez `@framework(dfa_corpus, "...")` et déclarez
`declarations: ShapeDeclarations { anchoring: Maybe.Some(FormalAnchoring.AutomataTheory), ..shape_declarations_empty() }`
directement sur l'attribut.

---

## AP-040 — SelfReferenceWithoutOperator {#ap-040}

**Sévérité :** erreur en mode strict, avertissement sinon · **Phase :** arch-check · **Bande :** cve-ah

**Prédicat.**
`(self_path ∈ shape.composes_with
   ∨ ∃ c ∈ shape.exposes ∪ shape.requires.
       capability_target_text(c) ⊇ self_path)
⟹ shape.declarations.self_reference.is_some()`,
où `self_path` est le chemin de module pleinement qualifié du cog
(`DiagnosticContext.self_module_path` ; la détection est ignorée lorsqu'il est
vide).

**Pourquoi c'est important.** Selon l'hygiène d'articulation de
[la spécification cve-architecture §16](../cve/articulation-hygiene.md#self-reference-spec),
toute assertion auto-X doit être réarticulée comme
`(opérateur T_X, point fixe Fix(T_X))` avec un théorème de classe de point fixe
cité. Une assertion auto-X nue (un cog se citant lui-même dans `composes_with`
ou ciblant son propre chemin dans une capacité) ne peut pas être distinguée
d'une construction circulaire invalide sans le témoin. AP-040 applique
[l'invariant de révision architecturale **R4**](../cve/architectural-revisions.md#7-open-invariants).

**Portée de détection.** La vérification inspecte trois surfaces textuelles :

1. `shape.composes_with` — autocitation directe.
2. `shape.exposes` et `shape.requires` — étiquettes de ressources `Read`/`Write`
   et étiquettes `CustomCapability` dont le texte cible contient `self_path` :
   - `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`
     déclaré par `synarc.governance.constitution`.
   - `Capability.CustomCapability("synarc:holon/<self>")` déclaré par le cog
     dont le chemin correspond à `<self>`.
3. La vérification opère **au niveau textuel**, et non sémantique ; les cycles
   multi-cogs sont capturés par
   [AP-003 `DependencyCycle`](./classical.md#ap-003).

**Remédiation.** Ajoutez `declarations.self_reference: Maybe.Some(...)` à
`@arch_module(...)` en utilisant l'un des constructeurs intelligents
`FixpointClass` de `core.architecture.types` (analysés par
`verum_kernel::arch_parse::parse_fixpoint_class`) :

```verum
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "path.to.operator_cog",     // T_X
            fixed_point:    "path.to.fixed_point_cog",  // Fix(T_X)
            fixpoint_class: fixpoint_class_banach(),
            // ou fixpoint_class_tarski() / fixpoint_class_adamek()
            // ou fixpoint_class_custom_fixpoint("citation")
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

`FixpointClass` est un enregistrement `{ category: FixpointCategory,
endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }` dont les
constructeurs intelligents sélectionnent le théorème déchargeant l'existence
(et l'unicité le cas échéant) de `Fix(T_X)` :

| Constructeur intelligent | `FixpointTheorem` | Catégorie et classe d'endomorphisme |
|---|---|---|
| `fixpoint_class_banach()` | `Banach` | `CompleteMetricSpace` · `Contracting` |
| `fixpoint_class_tarski()` | `Tarski` | `CompleteLattice` · `Monotone` |
| `fixpoint_class_adamek()` | `Adamek` | `CocompleteCategory` · `ContinuousFunctor` |
| `fixpoint_class_custom_fixpoint(citation)` | `Custom(citation)` | Théorème cité par l'utilisateur (requiert `@framework(...)`) |

Le cog opérateur doit avoir un cycle de vie ≥ `Conditional` et décharger
l'obligation de la classe de point fixe citée.

**Exemple concret.** Un cog d'amendement constitutionnel sans témoin par rapport
à un cog avec témoin :

```verum
// Déclenche AP-040 en mode strict :
@arch_module(
    composes_with: ["synarc.governance.constitution"],  // SOI-MÊME
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    // declarations omis
)
module synarc.governance.constitution;
```

```verum
// Admis (constitution comme point fixe de l'opérateur d'amendement) :
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: fixpoint_class_banach(),
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

La seconde forme réarticule l'auto-X nu comme l'unique point fixe de
`synarc.governance.amendment_operator` selon le théorème du point fixe de
Banach. Le cog opérateur d'amendement décharge la borne du coefficient de
contraction ; AP-040 admet le cog parce que le témoin est présent.

---

## Voir aussi {#see-also}

- [Vue d'ensemble du catalogue des anti-patrons](./overview.md) — page
  d'indexation avec le tableau complet des 46 entrées et la bande d'honnêteté
  des preuves (AP-041..AP-046).
- [Noyau capacité / composition (AP-001..AP-010)](./classical.md)
- [Anti-patrons modaux-temporels (AP-027..AP-032)](./mtac.md)
- [Tour de réflexion](../../verification/reflection-tower) — fondement par le
  théorème 5.1 de MSFS pour AP-011 (`LAbs`).
- [Modèle de référence à trois niveaux](../../language/memory-model) —
  discipline sous-structurelle liée à AP-016 `CapabilityDuplication`.
- [Vue d'ensemble CVE](../cve/overview.md) — primitives opérationnalisées par la
  bande CVE-AH (AP-033..AP-040).
- [Protocole d'audit — terminaison par Purpose](../audit-protocol.md#purpose-termination)
  — discipline de terminaison pour AP-037.
- [Hygiène d'articulation — autoréférence](../cve/articulation-hygiene.md#self-reference-spec)
  — discipline opérateur + point fixe derrière AP-040.
- [Chronique des révisions architecturales — clôture R4](../cve/architectural-revisions.md)
  — invariant appliqué par AP-040.
