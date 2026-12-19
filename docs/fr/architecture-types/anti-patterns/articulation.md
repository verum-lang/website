---
sidebar_position: 3
title: "Ontologie frontière / cycle de vie / capacité + hygiène d'articulation CVE (AP-011..AP-026 + AP-033..AP-040)"
description: "La bande médiane des anti-patrons ATS-V plus la bande d'hygiène d'articulation CVE : admissibilité de strate, invariants de frontière, encodage réseau, authentification, variantes de capacités, transitivité du cycle de vie, dérive de déclaration, alignement fondation-contenu, usage de citation rétractée, hypothèse sans plan, usurpation d'observateur, audit sans bornes, substrat implicite, surextension d'ancrage, autoréférence sans opérateur."
slug: "/fr/docs/architecture-types/anti-patterns/articulation"
locale: "fr"
canonicalId: "architecture-types/anti-patterns/articulation"
canonicalSha256: "d0a9e6a4873dee0e"
---

# Ontologie frontière / cycle de vie / capacité + hygiène d'articulation CVE (AP-011..AP-026 + AP-033..AP-040) {#boundary-lifecycle-capability-ontology-cve-articulation-hygiene-ap-011-ap-026-ap-033-ap-040}

Cette page couvre **24 anti-patrons** issus de deux bandes adjacentes :

  - **AP-011..AP-026 (16 patrons)** — l'ontologie frontière / cycle de
    vie / capacité proprement dite. Ils touchent à **l'ontologie des
    capacités** (variantes linéaire / affine / pertinente / sans
    restriction), à la **discipline des frontières** (encodage sur le
    fil, authentification, invariants) et à la **transitivité du cycle
    de vie / des fondations** (chaînes de citations transitives, dérive
    entre déclaration et corps, inadéquation entre fondation et
    contenu).
  - **AP-033..AP-040 (8 patrons)** — l'hygiène d'articulation CVE. Ils
    touchent à la façon dont les cogs *articulent* leur décharge
    Constructive / Vérifiable / Exécutable — usage d'une citation
    rétractée, hypothèse sans plan de maturation, interprétation dans un
    corpus mature, usurpation d'observateur, audit sans bornes, substrat
    implicite, surextension d'ancrage, autoréférence sans opérateur.

Les deux bandes ont été consolidées sur une même page parce que les
patrons d'articulation CVE décrivent comment les cogs articulent leur
décharge — ce qui est structurellement proche de la discipline
d'articulation existante de la bande AP-011..026. Voir
[anti-patterns/coherence](./coherence.md) §2 pour la note complète sur
l'historique des bandes.

Les patrons de cette bande combinée se déclenchent soit lors de
**arch-check** (prédicats par cog qui ne touchent qu'à `Shape` plus
[`DiagnosticContext`](../../reference/glossary)), soit lors de
**post-arch** (prédicats transitifs qui parcourent le graphe des cogs).

Cette page paraphrase le prédicat de chaque entrée d'après le catalogue
canonique des anti-patrons et ses prédicats par patron. Pour la
structure générale du catalogue, voir
[Vue d'ensemble des anti-patrons](./overview.md).

---

## AP-011 — AbsoluteBoundaryAttempt {#ap-011}

**Sévérité :** erreur · **Phase :** arch-check · **Stable depuis :** v0.2

**Prédicat.** `Shape.stratum ≠ MsfsStratum::LAbs`. Un cog déclarant
`stratum: LAbs` viole AFN-T α (théorème 5.1 de MSFS) : la strate de
fondation absolue est uniformément vide par construction.

**Pourquoi c'est important.** `LAbs` est le marqueur « hors hiérarchie »
de la hiérarchie MSFS ; un algorithme qui *revendique* son appartenance
à `LAbs` revendique quelque chose que AFN-T α réfute. Cette
vérification protège la
[tour de réflexion](../../verification/reflection-tower) contre une
corruption silencieuse de strate.

**Remédiation.** Changez la strate pour l'une de `{LFnd, LCls, LClsTop}`
selon la position réelle du cog dans l'espace des modules.

---

## AP-012 — InvariantViolation {#ap-012}

**Sévérité :** erreur · **Phase :** post-arch · **Stable depuis :** v0.2

**Prédicat.** `forall b : Boundary.
forall i ∈ b.invariants. preserves(traffic(b), i)`. Chaque
`BoundaryInvariant` déclaré (`AllOrNothing`,
`DeterministicSerialisation`, `AuthenticatedFirst`,
`BackpressureHonoured`, `Custom { name }`) doit être préservé par le
trafic réel de la frontière.

**Pourquoi c'est important.** Les invariants de frontière forment le
contrat auquel les deux parties s'arriment. Une frontière qui *déclare*
`AllOrNothing` mais admet du trafic à état partiel présente une
sémantique transactionnelle non valide — les consommateurs en aval
comptent sur le respect du contrat.

**Remédiation.** Soit retirez l'invariant de la déclaration de frontière
(assumez le contrat assoupli), soit restructurez le trafic pour le
respecter (typiquement en l'enveloppant dans un coordinateur ou une
validation en deux phases).

---

## AP-013 — DanglingMessageType {#ap-013}

**Sévérité :** avertissement · **Phase :** arch-check · **Stable depuis :** v0.2

**Prédicat.** `forall m : MessageType ∈ boundary.messages.
exists e : WireEncoding ∈ boundary.wire_encoding. e.supports(m)`.
Chaque type de message transporté à travers une frontière doit disposer
d'un encodage sur le fil configuré.

**Pourquoi c'est important.** Un type de message sans encodage est
inimplémentable : à l'exécution, la frontière ne peut pas sérialiser le
message, et l'auditeur ne peut pas inspecter ce qui la traverse.

**Remédiation.** Définissez
`@arch_module(boundary: { wire_encoding: ProtoBuf { schema_path: "..." } })`
ou l'un des quatre autres encodages canoniques (`VerumNative`, `Json`,
`MsgPack`, `RawBytes` — notez que `RawBytes` est lui-même un anti-patron
à moins d'être explicitement justifié).

---

## AP-014 — UnauthenticatedCrossing {#ap-014}

**Sévérité :** erreur · **Phase :** arch-check · **Stable depuis :** v0.2

**Prédicat.** `boundary.physical_layer = Network ⇒
BoundaryInvariant::AuthenticatedFirst ∈ boundary.invariants`.
Toute frontière `Network` doit déclarer l'invariant
`AuthenticatedFirst`.

**Pourquoi c'est important.** Le trafic réseau sans authentification
préalable est l'anti-patron canonique du point de vue de l'architecture
de sécurité : il admet des commandes non authentifiées et constitue la
cause première de la plupart des catégories de failles. La vérification
rend le contrat visible à la couche architecturale.

**Remédiation.** Ajoutez `BoundaryInvariant::AuthenticatedFirst` aux
invariants de la frontière et câblez le mécanisme d'authentification
correspondant (certificat client TLS, jeton bearer OAuth2, mTLS, etc.).

---

## AP-015 — DeterministicViolation {#ap-015}

**Sévérité :** erreur · **Phase :** arch-check · **Stable depuis :** v0.2

**Prédicat.** `Shape.tag = "dst_test" ⇒ ∀ deps. deterministic(deps)`.
Un cog de test par simulation déterministe (DST) ne doit pas dépendre de
primitives non déterministes (heure système, aléatoire, ordonnancement
réseau, ordre d'énumération du système de fichiers).

**Pourquoi c'est important.** Les tests DST sont critiques pour la
reproductibilité : leur verdict doit être une fonction de la graine
seule. Un test qui utilise `Time::now()` ou `Random::default()` produit
des résultats instables auxquels la chronique d'audit ne peut pas faire
confiance.

**Remédiation.** Injectez la source de non-déterminisme comme un
[contexte](../../language/context-system) (`using [Clock, Rng]`) et
câblez une implémentation déterministe dans le harnais de test.

---

## AP-016 — CapabilityDuplication {#ap-016}

**Sévérité :** erreur · **Phase :** arch-check · **Stable depuis :** v0.2

**Prédicat.** `forall c : Linear ∈ Shape.requires.
multiplicity(c, Shape.exposes ∪ uses(cog)) ≤ 1`. Une capacité linéaire
peut être utilisée au plus une fois.

**Pourquoi c'est important.** La linéarité correspond à une multiplicité
de 1 ; utiliser une capacité linéaire deux fois viole la discipline de
logique sous-structurelle qui sous-tend les garanties de sûreté de
Verum.

**Remédiation.** Soit consommez la capacité exactement une fois, soit
affaiblissez son `@quantity(1)` en `@quantity(omega)` si la duplication
est acceptable pour cette capacité.

---

## AP-017 — OrphanCapability {#ap-017}

**Sévérité :** avertissement · **Phase :** arch-check · **Stable depuis :** v0.2

**Prédicat.** `forall c : Relevant ∈ Shape.requires.
exercised(c, body(cog))`. Une capacité pertinente (relevant) déclarée
dans `requires` doit effectivement être exercée quelque part dans le
corps du cog.

**Pourquoi c'est important.** Les capacités pertinentes (multiplicité
sous-structurelle ≥ 1) sont *tenues d'être utilisées*. Une capacité
pertinente orpheline révèle soit une surface sur-déclarée
(supprimez-la), soit une implémentation manquante (corrigez le corps).
Dans les deux cas, l'architecture ment sur ce que fait le cog.

**Remédiation.** Soit supprimez la capacité de `requires`, soit ajoutez
l'utilisation manquante dans le corps.

---

## AP-018 — MissingHandoff {#ap-018}

**Sévérité :** erreur · **Phase :** post-arch · **Stable depuis :** v0.2

**Prédicat.** `forall composition c. c.passes_capability ⇒
c.target ∈ Shape.composes_with`. Un cog qui transmet une capacité à un
autre cog doit lister ce cog dans `composes_with`.

**Pourquoi c'est important.** La transmission de capacité est une
composition à effets de bord : le cog destinataire détient désormais
quelque chose que l'auditeur ne peut pas retracer depuis la liste
`composes_with` du cog source. La vérification garantit que chaque
transmission est architecturalement visible.

**Remédiation.** Ajoutez l'identifiant du cog destinataire à la liste
`composes_with` du cog émetteur.

---

## AP-019 — FoundationDowngrade {#ap-019}

**Sévérité :** erreur · **Phase :** post-arch · **Stable depuis :** v0.2

**Prédicat.** `forall (A → ... → B) ∈ proof_chain.
A.foundation.strength ≥ B.foundation.strength ∨
exists bridge(A, B)`. Une chaîne de preuves — directe ou transitive —
ne doit pas rétrograder silencieusement la fondation entre deux étapes
sans un pont fonctoriel explicite.

**Pourquoi c'est important.** La force de fondation est monotone sous
composition de preuves : une preuve Cubical peut être importée dans un
contexte HoTT, mais l'inverse nécessite un pont qui prouve le contrat de
préservation. Une rétrogradation silencieuse dissimule le fait que la
preuve n'est plus portante dans la fondation en amont. Le cas
*transitif* est plus subtil : une chaîne `Cubical → HoTT → ZFC` peut
franchir chaque arête adjacente sous une revendication de pont locale
tandis que la composition de bout en bout chute tout de même de deux
strates.

**Implémentation.** La vérification s'exécute sur deux couches — la
surface d'arête directe à un saut (déjà présente dans la bande
`peer_resolution`) plus la couche transitive composée contre
`verum_kernel::arch_transitive::for_each_transitive_peer`. Les
violations indirectes remontent dans `PhaseInputs.foundation_downgrades`
avec `depth ≥ 2` ; l'émetteur AP-019 standard consomme les deux sources.
Voir [Protocole d'audit → Couche de résolution transitive des pairs](../audit-protocol#10-the-transitive-peer-resolution-layer).

**Remédiation.** Ajoutez un pont fonctoriel cité via
`@framework(bridge_corpus, ...)`, ou alignez la chaîne de preuves pour
travailler dans la fondation la plus faible de bout en bout.

---

## AP-020 — TimeBoundLeakage {#ap-020}

**Sévérité :** avertissement · **Phase :** arch-check · **Stable depuis :** v0.2

**Prédicat.** `forall c : TimeBound ∈ Shape.requires.
exercised_within(c.until, c)`. Une capacité bornée dans le temps doit
être exercée avant son expiration déclarée.

**Pourquoi c'est important.** Une capacité bornée dans le temps dont
l'échéance peut expirer avant son exercice est du code mort au niveau
architectural — elle consomme du budget d'audit sans protéger aucune
frontière.

**Remédiation.** Soit resserrez la portée d'émission afin que la
capacité soit exercée avant expiration, soit étendez la politique
d'expiration pour qu'elle couvre la fenêtre d'utilisation réelle.

---

## AP-021 — PersistenceMismatch {#ap-021}

**Sévérité :** avertissement · **Phase :** arch-check · **Stable depuis :** v0.2

**Prédicat.** `forall c : Persist ∈ Shape.requires.
durable(operations_under(c))`. Une capacité `Persist` doit garder des
opérations qui possèdent réellement une sémantique durable.

**Pourquoi c'est important.** Déclarer
`Persist { medium: Disk { path } }` pour une opération qui n'écrit que
dans un tampon est une erreur de catégorie : la chronique d'audit
enregistre « persisté » mais l'opération s'évapore à la sortie du
processus.

**Remédiation.** Soit déplacez l'opération vers un support durable
(écriture disque réelle, validation en base de données, ajout dans un
journal distribué), soit rétrogradez la capacité vers une variante non
persistante.

---

## AP-022 — CapabilityLaundering {#ap-022}

**Sévérité :** erreur · **Phase :** post-arch · **Stable depuis :** v0.2

**Prédicat.** `forall (A → B → C) ∈ capability_chain.
A.privilege ≤ C.privilege ⇒ visible_handoff(A, B) ∧ visible_handoff(B, C)`.
L'élévation de privilèges multi-sauts doit tracer à travers des
frontières visibles à chaque étape.

**Pourquoi c'est important.** Le blanchiment de capacités est l'analogue
architectural de l'élévation de privilèges dans un contexte de sécurité :
le cog final se retrouve avec un privilège élevé que l'auditeur ne peut
attribuer à aucune source spécifique. Chaque saut doit déclarer ce qu'il
transmet, afin que la chronique reconstruise la chaîne complète.

**Remédiation.** Rendez chaque transmission élevant les privilèges
explicite dans la liste `composes_with` du cog émetteur et dans la
liste `requires` du cog destinataire.

---

## AP-023 — FoundationForgery {#ap-023}

**Sévérité :** erreur · **Phase :** post-arch · **Stable depuis :** v0.2

**Prédicat.** `Shape.foundation.consistent_with(cited_axioms)`.
Un cog déclarant `foundation: Hott` ne doit pas citer d'axiomes
`@framework(corpus, ...)` issus d'une fondation que HoTT ne peut pas
interpréter.

**Pourquoi c'est important.** La contrefaçon de fondation est l'un des
défauts architecturaux les plus subtils : l'auditeur lisant la `Shape`
voit « ce cog utilise HoTT » mais le corps s'appuie sur des axiomes qui
requièrent ZFC + inaccessibles supplémentaires. Le verdict d'audit
serait portant sur le papier mais pas dans les faits.

**Remédiation.** Soit alignez le corpus cité sur la fondation déclarée,
soit remplacez la fondation déclarée par une fondation qui admet tous
les axiomes cités.

---

## AP-024 — TransitiveLifecycleRegression {#ap-024}

**Sévérité :** erreur · **Phase :** post-arch · **Stable depuis :** v0.2

**Prédicat.** `forall path = (A_1 → ... → A_n) ∈ citation_chain.
∀ i. A_i.lifecycle.rank() ≥ A_{i+1}.lifecycle.rank()`. La règle de
régression sur citation directe (AP-009) étendue aux chaînes
transitives.

**Pourquoi c'est important.** Un théorème `[T]` peut légitimement citer
un postulat `[P]`, qui cite légitimement un autre théorème `[T]`, mais
si la chaîne passe un jour par une hypothèse `[H]`, le théorème
d'origine hérite de la force de l'hypothèse alors même qu'aucune
citation isolée ne régresse. Le parcours transitif met cela au jour.

**Implémentation.** Le prédicat est vérifié via
`verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`
— un parcours en profondeur sur `Session.arch_shape_registry` doté d'une
prévention intégrée des cycles et de `MAX_TRANSITIVE_DEPTH = 32`. Le
filtre est `depth ≥ 2` : les régressions de profondeur 1 (directes) sont
capturées par AP-009. Les violations remontent dans
`PhaseInputs.transitive_lifecycle_regressions` avec le chemin complet
des cogs intermédiaires afin que la sortie d'audit préserve la chaîne.

**Remédiation.** Amenez chaque maillon de la chaîne à maturation au
moins au rang de l'artefact citant, ou insérez un marqueur de
rétrogradation explicite qui brise l'assertion transitive.

---

## AP-025 — DeclarationDrift {#ap-025}

**Sévérité :** erreur · **Phase :** arch-check · **Stable depuis :** v0.2

**Prédicat.** `Shape == infer_shape(body(cog))`. La forme déclarée par
`@arch_module(...)` doit correspondre à la forme inférée depuis le corps
du cog.

**Pourquoi c'est important.** La dérive de déclaration est le défaut
architectural fourre-tout : tout ce que fait le corps sans que la
déclaration le capture (et vice versa) est un mensonge au niveau
architectural. Les auditeurs qui lisent les attributs doivent lire la
vérité.

**Remédiation.** Soit mettez à jour la déclaration pour qu'elle
corresponde au corps (le correctif privilégié par l'audit), soit retirez
du corps le contenu que la déclaration n'admet pas.

---

## AP-026 — FoundationContentMismatch {#ap-026}

**Sévérité :** avertissement · **Phase :** arch-check · **Stable depuis :** v0.2

**Prédicat.** `forall construct ∈ body(cog).
construct.foundation ⊆ Shape.foundation.admitted_constructs()`.
Le corps du cog ne doit pas invoquer de constructions du langage qui
appartiennent à une autre fondation que celle déclarée.

**Pourquoi c'est important.** Des constructions propres à Cubical
(`Path`, `hcomp`, `transp`) à l'intérieur d'un cog de fondation ZFC
signifient soit que le cog est mal déclaré, soit que la construction est
utilisée de manière informelle. Dans les deux cas, le raisonnement de
l'auditeur sur la force de fondation est faux.

**Remédiation.** Soit remplacez `Shape.foundation` par une fondation qui
admet la construction, soit réécrivez le corps pour éviter la
construction étrangère à la fondation.

---

## Bande d'hygiène d'articulation CVE (AP-033 .. AP-040) {#cve-articulation-hygiene-band-ap-033--ap-040}

La bande CVE-AH opérationnalise les concepts portants de
l'[architecture CVE](../cve/overview.md) qui manquaient à ATS-V lors de
sa première version canonique : les
[trois sens de l'axe E](../cve/three-axes.md#three-senses), la
[discipline d'articulation à sept symboles](../cve/seven-symbols.md), la
[divulgation du substrat cognitif](../cve/overview.md#substrate-disclosure),
la [frontière d'ancrage formel](../cve/overview.md#anchoring-disclosure),
la [terminaison de l'audit via le but déclaré](../cve/overview.md#purpose-disclosure),
les interdictions de registre L6 (§16) et la discipline opérateur +
point fixe pour l'autoréférence (§16). AP-040 clôt
[l'invariant de révision architecturale **R4**](../cve/architectural-revisions.md).

Les patrons de cette bande se déclenchent soit lors de **arch-check**
(prédicats par cog touchant `Shape.declarations`), soit lors de
**post-arch** (prédicats transitifs qui parcourent le graphe des cogs).

---

## AP-033 — RetractedCitationUse {#ap-033}

**Sévérité :** erreur · **Phase :** post-arch · **Stable depuis :** v0.3

**Prédicat.** `forall c ∈ Shape.composes_with. ¬ matches(lifecycle(c), Lifecycle::Retracted{..})`
à moins que le cog citant ne soit lui-même `Lifecycle::Retracted`.

**Pourquoi c'est important.** Distinct d'[AP-009 LifecycleRegression](./classical.md#ap-009) :
AP-009 se déclenche sur une régression de rang en général ; AP-033 se
déclenche spécifiquement sur une citation `[✗]` quel que soit le rang
citant. Le champ `reason` de la rétractation est conçu pour être
portant — une citation silencieuse défait le rôle de **contre-exemple**
de la chronique d'audit selon
[la spécification cve-architecture §3.5](../cve/seven-symbols.md#37-retracted--withdrawn).

**Remédiation.** Soit retirez la citation, soit migrez vers l'artefact
`replacement` déclaré dans l'enregistrement de rétractation.

---

## AP-034 — HypothesisWithoutMaturationPlan {#ap-034}

**Sévérité :** erreur en mode strict, avertissement sinon · **Phase :** arch-check · **Stable depuis :** v0.3

**Prédicat.**
`matches(Shape.lifecycle, Lifecycle::Hypothesis{..}) ⇒ has_attribute(@plan(...))`.

**Pourquoi c'est important.** Selon
[la spécification cve-architecture §3.5](../cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan),
une hypothèse `[H]` constitue l'engagement structurel envers un chemin de
maturation articulé. Sans `@plan(...)`, le cog se dégrade en
interprétation `[I]` — un violateur CVE dissimulé — sans nommer la
dégradation. AP-034 clôt ce défaut de dégradation silencieuse.

**Remédiation.** Ajoutez `@plan(target: "v0.X", milestones: [...])` au
cog, ou rétrogradez explicitement vers
`Lifecycle::Interpretation { reason: "..." }`.

---

## AP-035 — InterpretationInMatureCorpus {#ap-035}

**Sévérité :** erreur · **Phase :** arch-check · **Stable depuis :** v0.3

**Prédicat.**
`matches(Shape.lifecycle, Lifecycle::Interpretation{..}) ⇒ ¬ Shape.strict ∧ ¬ in_mature_corpus(cog)`.

**Pourquoi c'est important.** Selon
[la spécification cve-architecture §3.4 + §6.7 L6](../cve/seven-layers.md#9-l6--the-frame-itself),
les corpus matures doivent contenir ZÉRO entrée `[I]`. Le statut `[I]`
est le violateur CVE canonique : les trois axes sont absents et il
n'existe aucun plan de formalisation. La pratique mature clôt chaque
`[I]` par l'une de trois transformations : prouver → `[T]`/`[C]`,
rétrograder → `[H]` avec `@plan(...)`, ou supprimer le cog.

**Remédiation.** Appliquez l'une des trois transformations ci-dessus.
Nommer le statut `[I]` plutôt que « todo » ou « brouillon » force le
choix au lieu de permettre une dérive silencieuse.

---

## AP-036 — ObserverImpersonation {#ap-036}

**Sévérité :** erreur · **Phase :** post-arch · **Stable depuis :** v0.3

**Prédicat.** Chaque émission étiquetée par un observateur dans la
chronique d'audit doit avoir un registre d'assertion correspondant au rôle
de l'observateur.

**Pourquoi c'est important.** Selon
[la spécification cve-architecture §6.7 L6 + §16](../cve/articulation-hygiene.md),
une collision de registres entre rôles d'observateur (par exemple, une
assertion `EndUser` rattachée à une revendication de forme architecturale
qui relève du registre `Architect`) est un défaut silencieux dans la
chronique d'audit. Distinct d'[AP-029 MissedAdjoint](./mtac.md#ap-029) :
AP-029 se déclenche sur des décisions architecturales ; AP-036 se
déclenche sur la prose de la chronique d'audit.

**Remédiation.** Soit restreignez le rôle de l'observateur à un rôle
correspondant au contenu de l'assertion, soit qualifiez l'assertion pour
préciser la couche sur laquelle elle porte. Il s'agit d'un critère de
revue d'articulation ; l'actuel `verum audit --bundle` n'établit pas de
preuve L6 universelle de cette propriété.

---

## AP-037 — BoundlessAudit {#ap-037}

**Sévérité :** erreur · **Phase :** arch-check · **Stable depuis :** v0.3

**Prédicat.**
`Shape.strict ⇒ Shape.declarations.is_some() ∧ Shape.declarations.purpose.is_some()`.

**Pourquoi c'est important.** Selon
[la spécification cve-architecture §14.6](../audit-protocol.md#purpose-termination),
l'audit se termine relativement à un `Purpose` déclaré. Sans lui, le
protocole n'a pas de critère d'arrêt et dégénère en polissage infini —
interdit par le théorème de Rice pour les systèmes Turing-complets, et
interdit par l'opacité naturelle des poids en haute dimension pour les
modèles entraînés.

**Remédiation.** Ajoutez à `@arch_module(...)` :

```verum
declarations: ShapeDeclarations {
    purpose: Some(Purpose {
        role: "...",
        k_min: CveThresholdK.FullWitness,        // ou TypedSchema, ReferenceImplBounded
        v_min: CveThresholdV.TypecheckPlusTests, // ou FullFormalProof, NamedCertification
        e_min: CveThresholdE.StructurallyReady,  // ou DeployedInOneEnv, FunctorialOnly
    }),
    ..ShapeDeclarations.empty()
}
```

---

## AP-038 — ImplicitSubstrate {#ap-038}

**Sévérité :** erreur · **Phase :** arch-check · **Stable depuis :** v0.3

**Prédicat.**
`(matches(Shape.lifecycle, Lifecycle::Theorem{..}) ∧ Shape.strict) ⇒ Shape.declarations.substrate.is_some()`.

**Pourquoi c'est important.** Selon
[la spécification cve-architecture §1.5](../cve/overview.md#substrate-disclosure),
déclarer le substrat cognitif fait partie de l'hygiène opérationnelle —
CVE connaît son mode et ne se déguise pas en appareil universel neutre.
Un cog `[T]` en mode strict sans substrat explicite est
opérationnellement indiscernable d'une revendication creuse
d'universalité.

**Remédiation.** Ajoutez à `@arch_module(...)` :

```verum
declarations: ShapeDeclarations {
    substrate: Some(CognitiveSubstrate.AnalyticDecompositional),
    // ... ou HolisticRelational, ActionCentric, TraditionTransmitting
    //     pour les cogs relevant de domaines de substrat non par défaut
    ..ShapeDeclarations.empty()
}
```

---

## AP-039 — AnchoringOverextension {#ap-039}

**Sévérité :** erreur en mode strict, avertissement sinon · **Phase :** arch-check · **Stable depuis :** v0.3

**Prédicat.**
`(matches(Shape.lifecycle, Lifecycle::Theorem{..}) ∧ ¬ in_chl_domain(Shape.foundation))
⇒ Shape.declarations.anchoring.is_some()`.

Le domaine CHL est `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}` ;
`CustomFoundation { ... }` est **hors** du domaine CHL.

**Pourquoi c'est important.** Selon
[la spécification cve-architecture §4.5](../cve/overview.md#anchoring-disclosure),
l'ancrage CHL est le plus développé des sept ancrages ; étendre la loi
CVE à d'autres domaines (théorie des automates, théorie du contrôle,
protocoles distribués, systèmes fonctionnels, conception
institutionnelle) exige une déclaration explicite. Sans elle, l'artefact
hérite silencieusement d'une sémantique CHL qu'il ne satisfait pas.

**Remédiation.** Ajoutez à `@arch_module(...)` :

```verum
declarations: ShapeDeclarations {
    anchoring: Some(FormalAnchoring.AutomataTheory),
    // ... ou ControlTheory, DistributedProtocols, FunctionalSystems,
    //     InstitutionalDesign, CustomAnchoring("..."), selon
    //     le domaine réel de formalisation
    ..ShapeDeclarations.empty()
}
```

---

## AP-040 — SelfReferenceWithoutOperator {#ap-040}

**Sévérité :** erreur en mode strict, avertissement sinon · **Phase :** arch-check · **Stable depuis :** v0.4

**Prédicat.**
`(self_path ∈ shape.composes_with
   ∨ ∃ c ∈ shape.exposes ∪ shape.requires.
       capability_target_text(c) ⊇ self_path)
⟹ shape.declarations.self_reference.is_some()`,
où `self_path` est le chemin de module pleinement qualifié du cog.

**Pourquoi c'est important.** Selon l'hygiène d'articulation de
[la spécification cve-architecture §16](../cve/articulation-hygiene.md#self-reference-spec),
toute assertion auto-X doit être réarticulée comme `(opérateur T_X,
point fixe Fix(T_X))` avec un théorème de classe de point fixe cité. Une
assertion auto-X nue (un cog se citant lui-même dans `composes_with`, une
capacité ciblant le propre holon du cog, une constitution ratifiant son
propre processus d'amendement) est opérationnellement indiscernable d'une
construction de paradoxe de Russell : l'auditeur de la chaîne ne peut
pas distinguer un point fixe légitime d'une autoréférence circulaire sans
le témoin. AP-040 clôt
[l'invariant ouvert de révision architecturale **R4**](../cve/architectural-revisions.md#7-open-invariants).

**Portée de détection.** La vérification inspecte trois surfaces
textuelles :

1. `shape.composes_with` — autocitation directe (cas le plus courant).
2. `shape.exposes` et `shape.requires` — cibles de capacités (étiquettes
   de ressources `Read`/`Write`, étiquettes de capacités `Custom`) dont
   le texte cible contient le propre chemin du cog. Exemples :
   - `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`
     déclaré par le cog `synarc.governance.constitution` → auto-X via
     cible de capacité.
   - `Capability.CustomCapability("synarc:holon/<self>")` déclaré par le
     cog dont le chemin correspond à `<self>` → auto-X via étiquette
     personnalisée.
3. La vérification est **au niveau textuel**, et non sémantique ; elle
   capture l'assertion nue. L'autoréférence sémantique subtile (par
   exemple, un cog qui référence un autre cog qui référence le premier)
   est bornée par AP-003 `DependencyCycle`.

**Remédiation.** Ajoutez `declarations.self_reference: Some(...)` à
`@arch_module(...)` :

```verum
declarations: ShapeDeclarations {
    self_reference: Some(SelfReferenceWitness {
        operator:       "path.to.operator_cog",     // T_X
        fixed_point:    "path.to.fixed_point_cog",  // Fix(T_X)
        fixpoint_class: FixpointClass.Banach,
        //          // ou Tarski / Adamek / CustomFixpoint("...")
    }),
    ..ShapeDeclarations.empty()
}
```

Le cog opérateur doit avoir un cycle de vie ≥ `Conditional` et
décharger l'obligation de la classe de point fixe citée. La classe de
point fixe nomme le théorème qui clôt l'existence (et l'unicité le cas
échéant) de `Fix(T_X)` :

| Classe | Théorème | Quand la citer |
|--------|----------|----------------|
| `Banach` | Point fixe de Banach | opérateur contractant sur espace métrique complet |
| `Tarski` | Tarski-Knaster | opérateur monotone sur treillis complet |
| `Adamek` | Théorème d'Adamek sur les algèbres initiales | foncteur continu sur catégorie cocomplète |
| `CustomFixpoint(citation)` | théorème cité par l'utilisateur | requiert l'attribut `@framework(...)` |

**Exemple concret.** Un cog d'amendement constitutionnel sans témoin
contre avec témoin :

```verum
// Déclenche AP-040 en mode strict :
@arch_module(
    composes_with: ["synarc.governance.constitution"],  // SOI-MÊME
    strict:        true,
    // declarations omis
)
module synarc.governance.constitution;
```

```verum
// Admis (constitution comme point fixe de l'opérateur d'amendement) :
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    strict:        true,
    declarations: ShapeDeclarations {
        self_reference: Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: FixpointClass.Banach,
        }),
        ..ShapeDeclarations.empty()
    },
)
module synarc.governance.constitution;
```

La seconde forme réarticule l'auto-X nu comme « la constitution est
l'unique point fixe de l'opérateur d'amendement selon le théorème de
Banach ». Le cog opérateur d'amendement décharge la borne du
coefficient de contraction ; AP-040 admet le cog parce que le témoin est
présent.

---

## Voir aussi {#see-also}

- [Vue d'ensemble du catalogue des anti-patrons](./overview.md) — la page
  d'indexation avec le tableau complet des 40 entrées.
- [Noyau capacité / composition (AP-001..AP-010)](./classical.md)
- [Anti-patrons modaux-temporels (AP-027..AP-032)](./mtac.md)
- [Tour de réflexion](../../verification/reflection-tower) — pour le
  fondement par le théorème 5.1 de MSFS de la revendication `LAbs`
  d'AP-011.
- [Modèle de référence à trois niveaux](../../language/memory-model) —
  pour la discipline de linéarité d'AP-016 `CapabilityDuplication`.
- [Vue d'ensemble CVE](../cve/overview.md) — les primitives de la
  spécification cve-architecture que la bande CVE-AH (AP-033..AP-040)
  opérationnalise.
- [Protocole d'audit — terminaison par Purpose](../audit-protocol.md#purpose-termination)
  — le concept portant de la bande CVE-AH pour AP-037.
- [Hygiène d'articulation §8 — autoréférence](../cve/articulation-hygiene.md#self-reference-spec)
  — la discipline opérateur + point fixe derrière AP-040.
- [Chronique des révisions architecturales §7 — clôture R4](../cve/architectural-revisions.md)
  — l'invariant ouvert que clôt AP-040.
