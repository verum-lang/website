---
sidebar_position: 2
title: "Nucleo capability / composizione (AP-001 .. AP-010)"
description: "I primi dieci anti-pattern ATS-V: disciplina delle capability, algebra di composizione, ordinamento del ciclo di vita, deriva del fondamento, commistione dei registri, attraversamento asincrono/risorse, completezza della chiusura CVE."
slug: "/it/docs/architecture-types/anti-patterns/classical"
locale: "it"
canonicalId: "architecture-types/anti-patterns/classical"
canonicalSha256: "3b834e9daff1f655"
---

# Nucleo capability / composizione (AP-001 .. AP-010) {#capability-composition-core-ap-001-ap-010}

La Banda 1 copre i dieci difetti architetturali fondamentali che discendono
direttamente dalle otto [primitive ATS-V](../primitives/overview.md) e
dalla disciplina della [chiusura CVE](../cve/overview.md). I pattern di
questa banda si attivano durante **arch-check** (cog per cog) oppure
**post-arch** (risoluzione dei peer tra cog), e ciascuno ha una
remediazione mirata.

Questa pagina è il riferimento operativo: ciascuna voce indica il
predicato verificato da `crates/verum_kernel/src/arch_anti_pattern.rs`,
perché è importante, un output diagnostico rappresentativo e la
remediazione canonica.

Per la struttura complessiva del catalogo si veda
[Panoramica sugli anti-pattern](./overview.md). Per la formalizzazione a
livello di predicato si veda
[verification → gate di solidità](../../verification/soundness-gates.md).

---

## AP-001 — CapabilityEscalation {#ap-001}

**Severità:** errore in modalità strict, avviso in modalità soft · **Fase:** arch-check · **Banda:** core

**Predicato.** Quando `@arch_module(requires: [...])` è dichiarato,
`forall c ∈ inferred_used_capabilities(cog). c ∈ Shape.requires`. Un campo
`requires` omesso non viene trattato come vincolo vuoto; una volta che
`requires` è dichiarato esplicitamente, il corpo del cog non deve invocare
alcuna capability al di fuori di esso.

**Perché è importante.** Le dichiarazioni di capability sono la traccia di
audit dell'architettura: un cog che *usa* qualcosa che non ha *dichiarato*
costituisce una superficie non sottoposta ad audit. Un revisore che legge
l'attributo `@arch_module` concluderebbe che il cog è innocuo; il runtime
non sarebbe d'accordo.

**Diagnostica.**
```text
ATS-V-AP-001 [error] in cog `my_app.checkout`:
  Capability/ies not declared in @arch_module(requires): network, persist
  Cog uses 2 capability/ies that are not declared in its
  @arch_module(requires). Add them to the requires list, or remove the usage.
```

**Remediazione.** Aggiungere le capability inferite alla lista `requires`,
oppure rimuoverne l'utilizzo nel corpo.

```verum
// Prima — il corpo usa la lettura dal database, l'attributo dichiara solo la lettura del logger.
@arch_module(requires: [Capability.Read(ResourceTag.Logger)])
module my_app.checkout;

// Dopo — la dichiarazione corrisponde alla superficie di capability inferita.
@arch_module(requires: [
    Capability.Read(ResourceTag.Database("main")),
    Capability.Read(ResourceTag.Logger),
])
module my_app.checkout;
```

---

## AP-002 — CapabilityLeak {#ap-002}

**Severità:** errore · **Fase:** arch-check · **Banda:** core

**Predicato.** `forall c : Linear ∈ uses(cog). c.scope ⊆ cog.scope`.
Le capability lineari / affini (sotto `@quantity(1)`) devono essere
consumate all'interno dell'ambito che le emette senza sfuggirne.

**Perché è importante.** Le capability lineari codificano risorse che non
devono duplicarsi (un token monouso, un handle di file che deve essere
chiuso, un'autorizzazione che deve essere esercitata). Lasciarne sfuggire
una dal proprio ambito di emissione viola il contratto di molteplicità —
il chiamante potrebbe involontariamente spenderla due volte.

**Diagnostica.**
```text
ATS-V-AP-002 [error] in cog `my_app.payment`:
  3 linear/affine capability/ies escape their scope
  A capability marked linear or affine via @quantity(1) was passed beyond
  its declared scope. Linear capabilities must be consumed exactly once
  within their issuing scope.
```

**Remediazione.** Consumare la capability all'interno dell'ambito, oppure
cambiare `@quantity(1)` in `@quantity(omega)` se la duplicazione è
accettabile.

---

## AP-003 — DependencyCycle {#ap-003}

**Severità:** errore · **Fase:** post-arch · **Banda:** core

**Predicato.** `acyclic(composes_with_graph)`. Il cog non deve
partecipare ad alcun ciclo di dichiarazioni
`@arch_module(composes_with: [...])`.

**Perché è importante.** La composizione architetturale è una foresta, non
un grafo ciclico. Un ciclo significa che l'architettura non possiede un
ordine ben fondato di costruzione — i cog dipendono reciprocamente senza
un caso base. Ciò indica spesso l'assenza di un confine di protocollo che
dovrebbe spezzare il ciclo.

**Rilevamento.** Si attiva per qualsiasi ciclo che coinvolge il cog
(auto-anello, oppure due o più cog che formano una componente fortemente
connessa). La semplice raggiungibilità verso *una* componente ciclica a
valle **non** attiva il controllo — la verifica chiede se questo cog
partecipa a un ciclo, non se ne raggiunge uno a valle.

**Diagnostica.**
```text
ATS-V-AP-003 [error] in cog `my_app.alpha`:
  Cog my_app.alpha participates in a dependency cycle
  Cog my_app.alpha appears in a cycle of @arch_module(composes_with)
  declarations. Architectural composition graphs must be acyclic.
```

**Remediazione.** Spezzare il ciclo introducendo un confine di protocollo
(un `type ... is protocol { ... }` utilizzato da entrambi i cog) oppure
estraendo l'aspetto condiviso in un terzo cog.

---

## AP-004 — TierMixing {#ap-004}

**Severità:** errore · **Fase:** arch-check · **Banda:** core

**Predicato.** `forall callee_tier. caller.at_tier.compatible_with(callee_tier)`.
Compatibilità dei livelli (secondo `tier_compatible_with` e `verum_kernel::arch::Tier::compatible_with` del kernel):

- Le composizioni sullo stesso livello sono sempre compatibili.
- Un `MultiTier(allowed)` è compatibile con ogni livello in `allowed`.
- Il livello `Check` è incompatibile con qualsiasi livello di runtime
  (`Interp`, `Aot`, `Gpu`), poiché è destinato al solo type-checking.
- Livelli di runtime diversi senza un ponte di livello esplicito sono
  incompatibili.

**Perché è importante.** Livello 0 (`Interp`), Livello 1 (`Aot`) e
Livello 2 (`Gpu`) hanno semantiche di esecuzione, convenzioni di chiamata
e invarianti di runtime distinti. Attraversare i livelli senza un ponte
esplicito viola l'isolamento dei livelli.

**Remediazione.** Modificare `at_tier` in `MultiTier` includendo i
livelli chiamati, oppure introdurre un'annotazione esplicita
`@bridge_tier(from: Tier.X, to: Tier.Y)` (analizzata da
`verum_kernel::arch_parse::parse_bridge_tier`) che descriva il confine di
attraversamento dei livelli.

---

## AP-005 — FoundationDrift {#ap-005}

**Severità:** errore · **Fase:** post-arch · **Banda:** core

**Predicato.**
`forall (A, B) ∈ composes. A.foundation = B.foundation ∨ A.foundation ⊑ B.foundation ∨ B.foundation ⊑ A.foundation`.
Due cog possono comporsi solo quando i rispettivi fondamenti coincidono,
oppure uno è *direttamente sussunto* dall'altro (solo inclusioni
canoniche: `Mltt → Cic` e `Hott → Cubical`). La composizione
cross-paradigma richiede un ponte funtoriale esplicito citato tramite
`@framework(bridge_corpus, ...)` oppure
`@arch_corpus(foundation_bridges: [...])`.

**Perché è importante.** I fondamenti portano con sé assunzioni di forza
meta-teorica. Comporre un cog HoTT con un cog esclusivamente ZFC mescola
discipline di ascesa degli universi / cumulatività che sono
dimostrabilmente distinte; senza un ponte, i teoremi dimostrati in un
fondamento non possono essere citati nell'altro.

**Remediazione.** Allineare i fondamenti (spostando il cog composto nello
stesso fondamento), oppure aggiungere una dichiarazione di ponte
funtoriale che traduca fedelmente i predicati.

---

## AP-006 — RegisterMixing {#ap-006}

**Severità:** errore · **Fase:** arch-check · **Banda:** core

**Predicato.** `forall citation ∈ proof_body(cog). citation.register ∉ Forbidden`.
Secondo CVE §6.7 (invariante antifilosofico L6), i teoremi formali non
devono citare fonti di appello all'autorità, fenomenologiche,
tradizionali, interpretative o di dichiarazione ontologica come
giustificazione portante. La tassonomia dei registri vietati è
[`ForbiddenRegisterKind`](../../reference/glossary)
(`AuthoritativeAppeal`, `Phenomenological`, `Traditional`,
`Interpretive`, `OntologicalDeclaration`).

**Perché è importante.** La giustificazione portante di una prova formale
deve essere strutturale / scaricata dal kernel / formalmente citata. Un
appello all'autorità ("lo ha detto X") è un difetto architetturale a
livello di prova: non compone sotto la disciplina delle citazioni
transitive.

**Remediazione.** Sostituire la citazione dal registro vietato con un
riferimento strutturale / scaricato dal kernel / formalmente citato.

---

## AP-007 — TxStraddling {#ap-007}

**Severità:** errore · **Fase:** arch-check · **Banda:** core

**Predicato.** `forall tx : Affine. !crosses_async(tx)`. Una transazione
affine (detenuta sotto `@quantity(1)`) non deve sopravvivere al proprio
ambito asincrono.

**Perché è importante.** Una transazione mantenuta attraverso un punto
`await` diventa ambigua — il task sospeso detiene ancora il lock della
transazione? Runtime asincroni diversi rispondono in modo diverso; la
regola architetturale elimina l'ambiguità mediante proibizione
strutturale.

**Remediazione.** Eseguire commit / rollback prima del punto `await`,
oppure ristrutturare il blocco che detiene la transazione dentro un
`nursery { ... }` in modo che la concorrenza strutturata imponga l'ambito.

---

## AP-008 — ResourceStraddling {#ap-008}

**Severità:** errore · **Fase:** arch-check · **Banda:** core

**Predicato.** `forall h : LinearResource. !escapes_scope(h)`.
Handle di file, connessioni al database, mutex — ogni risorsa lineare
deve essere rilasciata all'interno del proprio ambito di emissione (chiusa
esplicitamente oppure rilasciata all'uscita dall'ambito).

**Perché è importante.** Le risorse lineari hanno invarianti tracciati dal
sistema dei tipi: un handle di file chiuso non dovrebbe essere leggibile,
un mutex rilasciato non dovrebbe essere acquisito due volte. Lasciare
che una risorsa sfugga al proprio ambito significa far filtrare tali
invarianti in un contesto che non può farli rispettare.

**Remediazione.** Usare `defer resource.close()` in modo che ogni percorso
di uscita rilasci l'handle entro l'ambito, oppure restituire esplicitamente
la proprietà al chiamante tramite `@quantity(1)`.

---

## AP-009 — LifecycleRegression {#ap-009}

**Severità:** errore · **Fase:** post-arch · **Banda:** core

**Predicato.** `forall (citing, cited) ∈ citations. citing.lifecycle.rank() ≤ cited.lifecycle.rank()`.
Un artefatto di rango superiore non deve citare un artefatto di rango
strettamente inferiore (una violazione si attiva ogniqualvolta
`citing.lifecycle.rank() > cited.lifecycle.rank()`).
La classifica è fissa (secondo `lifecycle_rank` e `verum_kernel::arch::Lifecycle::rank` del kernel):

`Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3) > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)`.

**Perché è importante.** La citazione trasporta forza portante: un
Teorema `[T]` che cita un'Ipotesi `[H]` rende il teorema forte solo
quanto l'ipotesi. I documenti che si presentano come corpus maturo non
devono indebolirsi silenziosamente attraverso citazioni all'indietro.

**Diagnostica.**
```text
ATS-V-AP-009 [error] in cog `my_app.checkout`:
  Lifecycle theorem cog cites lower-rank: my_app.experimental.zk_proof (hypothesis)
  A cog at lifecycle stage [theorem] cites cogs at lower stages.
  Higher-confidence artifacts must not depend on lower-confidence ones.
```

**Remediazione.** Far maturare l'artefatto citato almeno fino al rango
dell'artefatto citante, oppure declassare esplicitamente l'artefatto
citante.

---

## AP-010 — CveIncomplete {#ap-010}

**Severità:** errore in modalità strict e per `Lifecycle.Theorem` (obbligo non soddisfatto) · **Fase:** arch-check · **Banda:** core

**Predicato.** `Shape.strict ⇒ Shape.cve_closure.is_fully_closed()`,
e incondizionatamente
`Shape.lifecycle = Theorem(…) ⇒ Shape.cve_closure.is_fully_closed()`.
Un cog sotto una qualsiasi delle due premesse deve dichiarare tutti e tre
gli assi di chiusura CVE:

- **C** — Testimone costruttivo (funzione o percorso di costruttore).
- **V** — Strategia di verifica (uno dei nove gradini della scala
  `@verify(...)`).
- **E** — Artefatto eseguibile (punto di ingresso o comando di audit).

In `arch_anti_pattern.rs`, `check_cve_incomplete` emette `Error` quando
`strict: true` (restituendo `None` per i cog non strict), e il controllo
di chiusura complementare AT-2 `check_theorem_cve_required_v` emette
`CveIncomplete` con severità `Error` per `Lifecycle.Theorem(…)`
indipendentemente da `strict` (si veda
[Ciclo di vita §4.1](../primitives/lifecycle.md) e
[Chiusura red-team](../red-team.md)). Poiché `AntiPatternCode.CveIncomplete`
è classificato come obbligo non soddisfatto (`is_unmet_obligation()`), la
compilazione ordinaria lo espone come avviso con lo stesso codice
stabile, mentre `verum arch check --strict` e `verum audit` lo trattano
come errore bloccante. Si noti inoltre che `@arch_module(strict: true)`
richiede tutti e tre gli assi CVE al momento del parsing
(`ArchParseError.MissingRequired`).

**Perché è importante.** La chiusura CVE è il contratto ingegneristico
operativo: ogni asserzione dispone di un testimone costruttivo, di un
meccanismo di verifica e di un artefatto eseguibile. L'assenza di un asse
implica che l'asserzione non compone sotto la disciplina CVE.

**Remediazione.** Aggiungere gli assi mancanti — con la sintassi a record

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

oppure con i campi piatti `cve_closure_C: "…", cve_closure_V_strategy:
Certified, cve_closure_E: "…"` (entrambe le forme alimentano la stessa
tripla) — **oppure** declassare il ciclo di vita allo stato onesto
(`Definition` / `Conditional` / `Postulate` / `Plan` / `Hypothesis`).

---

## Vedi anche {#see-also}

- [Panoramica del catalogo degli anti-pattern](./overview.md) — la pagina
  indice con la tabella completa delle 46 voci e la banda di onestà
  delle prove (AP-041..AP-046).
- [Ontologia di confine / ciclo di vita / capability + igiene dell'articolazione CVE (AP-011..AP-026 + AP-033..AP-040)](./articulation.md)
- [Anti-pattern modali-temporali (AP-027..AP-032)](./mtac.md)
- [Chiusura a tre assi CVE](../cve/overview.md)
- [Primitive ATS-V — capability, fondamento, livello, ciclo di vita](../primitives/overview.md)
