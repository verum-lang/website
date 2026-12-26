---
sidebar_position: 3
title: "Ontologia di confine / ciclo di vita / capability + igiene dell'articolazione CVE (AP-011..AP-026 + AP-033..AP-040)"
description: "Anti-pattern di ontologia di confine, ciclo di vita e capability (AP-011..AP-026) più la banda di igiene dell'articolazione CVE (AP-033..AP-040): ammissibilità di strato, invarianti di confine, dichiarazioni di messaggi, autenticazione, determinismo, tipologie di capability, transitività del ciclo di vita, deriva delle dichiarazioni, allineamento del fondamento e disciplina dell'articolazione CVE."
slug: "/it/docs/architecture-types/anti-patterns/articulation"
locale: "it"
canonicalId: "architecture-types/anti-patterns/articulation"
canonicalSha256: "1ddb5d6f5c568d50"
---

# Ontologia di confine / ciclo di vita / capability + igiene dell'articolazione CVE (AP-011..AP-026 + AP-033..AP-040) {#boundary-lifecycle-capability-ontology-cve-articulation-hygiene-ap-011-ap-026-ap-033-ap-040}

Questa pagina copre **24 anti-pattern** tratti da due bande:

- **AP-011..AP-026 (16 pattern)** — ontologia di confine, ciclo di vita e
  capability. Coprono l'**ontologia delle capability** (tipologie
  lineare / affine / rilevante / illimitata), la **disciplina di confine**
  (dichiarazioni di messaggi, autenticazione, invarianti) e la
  **transitività di ciclo di vita / fondamento** (catene di citazioni
  transitive, deriva tra dichiarazione e corpo, allineamento tra
  fondamento e contenuto).
- **AP-033..AP-040 (8 pattern)** — igiene dell'articolazione CVE. Coprono
  il modo in cui i cog *articolano* il proprio scarico Costruttivo /
  Verificabile / Eseguibile: uso di citazioni ritrattate, ipotesi senza
  piano di maturazione, interpretazione in corpus maturo, impersonazione
  dell'osservatore, audit illimitato, substrato implicito, sovraestensione
  dell'ancoraggio e autoreferenzialità senza un testimone di operatore
  esplicito.

I pattern di questa pagina si attivano durante **arch-check** (predicati
per singolo cog su `Shape` e [`DiagnosticContext`](../../reference/glossary))
oppure **post-arch** (predicati transitivi che attraversano il grafo dei
cog).

Ciascuna voce parafrasa il predicato applicato in
`crates/verum_kernel/src/arch_anti_pattern.rs`. Per l'indice completo
del catalogo a 46 pattern si veda
[Panoramica sugli anti-pattern](./overview.md) e
[Indice del catalogo](./coherence.md).

---

## AP-011 — AbsoluteBoundaryAttempt {#ap-011}

**Severità:** errore · **Fase:** arch-check · **Banda:** ontology

**Predicato.** `Shape.stratum ≠ MsfsStratum.LAbs`. Un cog che dichiara
`stratum: MsfsStratum.LAbs` viola AFN-T α (Teorema MSFS 5.1): lo strato
di fondamento assoluto è uniformemente vuoto per costruzione.

**Perché è importante.** `LAbs` è il marcatore "fuori dalla gerarchia"
della gerarchia MSFS; un cog che *rivendica* l'appartenenza a `LAbs`
asserisce qualcosa che AFN-T α confuta. Il controllo protegge la
[torre di riflessione](../../verification/reflection-tower) da una
corruzione silenziosa dello strato.

**Remediazione.** Cambiare lo strato in uno tra `{LFnd, LCls, LClsTop}`
secondo la posizione effettiva del cog nello spazio dei moduli.

---

## AP-012 — InvariantViolation {#ap-012}

**Severità:** errore · **Fase:** post-arch · **Banda:** ontology

**Predicato.** `forall (boundary, invariant, holds) ∈
DiagnosticContext.boundary_invariant_status. holds == true`. Ogni
`BoundaryInvariant` dichiarato (`AllOrNothing`,
`DeterministicSerialisation`, `AuthenticatedFirst`,
`BackpressureHonoured`, `CustomInvariant(Text)`) in `preserves` deve
essere preservato dall'implementazione del cog.

**Perché è importante.** Gli invarianti di confine sono il contratto
fissato tra le due parti. Un confine che *dichiara* `AllOrNothing` ma
ammette traffico in stato parziale possiede una semantica transazionale
non valida — i consumatori a valle fanno affidamento sul rispetto del
contratto.

**Remediazione.** Rimuovere l'invariante da `preserves` (ammettendo il
contratto rilassato), oppure ristrutturare il corpo per rispettarlo (ad
esempio racchiudendo gli aggiornamenti di stato in un coordinatore o in
un commit a due fasi).

---

## AP-013 — DanglingMessageType {#ap-013}

**Severità:** errore · **Fase:** arch-check · **Banda:** ontology

**Predicato.** `DiagnosticContext.dangling_message_types.is_empty()`.
Ogni tipo di messaggio inter-modulo inviato o ricevuto dal corpo del cog
deve essere dichiarato nella lista `messages_in` o `messages_out` del
confine.

**Perché è importante.** Il traffico inter-modulo non dichiarato provoca
deriva silenziosa dello schema: i consumatori non possono validare ciò
che attraversa il bordo, e il revisore non può verificare la
compatibilità tra mittente e destinatario.

**Remediazione.** Aggiungere ogni tipo che attraversa il confine alla
lista `messages_in` / `messages_out` come `MessageType` dichiarato (ad
esempio `MessageType.TypedMessage(name, schema_hash)` in
`core.architecture.types`) abbinato a una `WireEncoding` tipizzata
(`VerumNative`, `ProtoBuf(Text)`, `JsonEncoding(Text)` o `MsgPack`;
evitare `RawBytes` ingiustificati).

---

## AP-014 — UnauthenticatedCrossing {#ap-014}

**Severità:** errore · **Fase:** arch-check · **Banda:** ontology

**Predicato.** `boundary.physical_layer == BoundaryPhysicalLayer.NetworkLayer ⇒
BoundaryInvariant.AuthenticatedFirst ∈ boundary.invariants` (verificato
tramite `DiagnosticContext.network_boundaries_without_auth`). Ogni
confine di rete deve dichiarare `BoundaryInvariant.AuthenticatedFirst`.

**Perché è importante.** Il traffico di rete senza `AuthenticatedFirst`
ammette comandi non autenticati attraverso confini di fiducia. Il
controllo rende l'autenticazione del peer prima dell'elaborazione del
payload un requisito architetturale esplicito.

**Remediazione.** Aggiungere `BoundaryInvariant.AuthenticatedFirst` alla
lista `invariants` del confine e collegare il meccanismo di
autenticazione corrispondente (mTLS, certificati client TLS, token
bearer OAuth2 o identità SPIFFE).

---

## AP-015 — DeterministicViolation {#ap-015}

**Severità:** errore · **Fase:** arch-check · **Banda:** ontology

**Predicato.** `DiagnosticContext.deterministic_violations.is_empty()`.
Ogni funzione annotata con `@deterministic` non deve invocare primitive
non deterministiche (ora di sistema, generazione di numeri casuali, mtime
del filesystem o ordinamento di rete).

**Perché è importante.** Le funzioni `@deterministic` sostengono la
verifica tramite replay e il deterministic simulation testing (DST): il
loro output deve essere una funzione pura dei rispettivi input e del
seme attraverso esecuzioni, host e domini di clock diversi.

**Remediazione.** Rimuovere `@deterministic`, oppure iniettare
esplicitamente la dipendenza non deterministica come
[contesto](../../language/context-system) (`using [Clock, Rng]`) o
parametro e fornire un'implementazione deterministica nei test.

---

## AP-016 — CapabilityDuplication {#ap-016}

**Severità:** errore · **Fase:** arch-check · **Banda:** ontology

**Predicato.** `forall c : Linear ∈ Shape.requires.
multiplicity(c, Shape.exposes ∪ uses(cog)) ≤ 1` (verificato tramite
`DiagnosticContext.linear_capability_duplications`). Una capability
lineare (`@quantity(1)`) può essere consumata al massimo una volta per
binding.

**Perché è importante.** La linearità equivale a molteplicità 1; usare
due volte una capability lineare equivale a fabbricare una nuova
capability e viola la disciplina della logica substrutturale su cui si
basa la contabilità delle risorse ATS-V.

**Remediazione.** Consumare la capability una sola volta, promuovere il
binding da `@quantity(1)` a `@quantity(omega)` quando la duplicazione è
accettabile, oppure usare un combinatore di suddivisione esplicito se la
risorsa supporta il partizionamento.

---

## AP-017 — OrphanCapability {#ap-017}

**Severità:** avviso · **Fase:** arch-check · **Banda:** ontology

**Predicato.** `forall c : Relevant ∈ Shape.requires.
exercised(c, body(cog))` (verificato tramite
`DiagnosticContext.relevant_capability_orphans`). Una capability rilevante
dichiarata in `requires` deve essere esercitata almeno una volta nel
corpo del cog.

**Perché è importante.** Le capability rilevanti portano con sé un
contratto di utilizzo almeno una volta. Una capability rilevante
inutilizzata segnala codice morto oppure una dichiarazione `requires`
obsoleta che sovrastima ciò di cui il cog ha effettivamente bisogno.

**Remediazione.** Rimuovere la capability orfana da `requires` oppure
aggiungere il sito di consumo mancante nel corpo.

---

## AP-018 — MissingHandoff {#ap-018}

**Severità:** errore · **Fase:** post-arch · **Banda:** ontology

**Predicato.** Per ogni composizione `A ⊗ B`, `B.requires ⊆ A.exposes`
(verificato tramite `DiagnosticContext.composition_handoff_gaps`). Ogni
capability richiesta da un cog peer in `composes_with` deve essere
esposta nel passaggio di consegne.

**Perché è importante.** La composizione `A ⊗ B` non può superare il
type-checking quando un peer richiede capability che il cog mittente non
espone; i passaggi di consegne non registrati nascondono il flusso delle
capability al revisore.

**Remediazione.** Aggiungere la capability mancante a `exposes`, oppure
rimuovere il peer da `composes_with` e instradare tramite un cog
intermedio che fornisca il passaggio di consegne.

---

## AP-019 — FoundationDowngrade {#ap-019}

**Severità:** errore · **Fase:** post-arch · **Banda:** ontology

**Predicato.** `forall (A → ... → B) ∈ proof_chain.
A.foundation.strength ≥ B.foundation.strength ∨
exists bridge(A, B)` (verificato tramite
`DiagnosticContext.foundation_downgrades`). Una catena di prove — diretta
o transitiva — non deve declassare silenziosamente il fondamento tra un
passo e l'altro senza un ponte funtoriale esplicito.

**Perché è importante.** Comporre con un peer il cui fondamento è
strettamente più debole declassa silenziosamente le prove portanti. Nel
caso transitivo, una catena multi-salto come `Cubical → HoTT → ZFC` può
apparire localmente plausibile pur facendo comunque decadere i fondamenti
da un capo all'altro.

**Implementazione.** Il controllo opera sia sulla superficie diretta a un
solo salto sia sullo strato transitivo supportato da
`verum_kernel::arch_transitive::for_each_transitive_peer`. Le violazioni
indirette emergono in `PhaseInputs.foundation_downgrades` con
`depth ≥ 2`; il verificatore di AP-019 consuma entrambe le fonti. Si veda
[Protocollo di audit → Strato transitivo di risoluzione dei peer](../audit-protocol#10-the-transitive-peer-resolution-layer).

**Remediazione.** Aggiungere un ponte funtoriale citato tramite
`@framework(bridge_corpus, ...)` o `@arch_corpus(foundation_bridges: [...])`,
oppure allineare l'intera catena di prove a un fondamento compatibile.

---

## AP-020 — TimeBoundLeakage {#ap-020}

**Severità:** errore · **Fase:** arch-check · **Banda:** ontology

**Predicato.** `forall c : TimeBound ∈ Shape.requires.
exercised_within(c.until, c)` (verificato tramite
`DiagnosticContext.time_bound_leaks`). Una `Capability.TimeBound` non
deve essere usata oltre il TTL dichiarato.

**Perché è importante.** Usare una capability a tempo limitato oltre la
scadenza dichiarata è l'equivalente, nella durata di vita delle
capability, di uno use-after-free: l'emittente assumeva che il diritto
sarebbe scaduto prima dell'esecuzione del sito di chiamata.

**Remediazione.** Stringere l'ambito di emissione o adeguare il TTL per
coprire la finestra di utilizzo, oppure fattorizzare l'operazione tardiva
in un cog separato che acquisisca una nuova capability a tempo limitato.

---

## AP-021 — PersistenceMismatch {#ap-021}

**Severità:** avviso · **Fase:** arch-check · **Banda:** ontology

**Predicato.** `forall c : Persist ∈ Shape.requires.
durable(operations_under(c))` (verificato tramite
`DiagnosticContext.persistence_mismatches`). Una dichiarazione
`Capability.Persist` deve corrispondere a operazioni con semantica
durevole.

**Perché è importante.** Dichiarare `Capability.Persist(PersistenceMedium.Disk(path))`
(o `capability_persist_disk(path)`) per una scrittura su buffer in
memoria sovrastima la garanzia di durabilità: la cronaca di audit
registra persistenza durevole anche se lo stato evapora all'uscita dal
processo.

**Remediazione.** Aggiungere la barriera di durabilità (fsync, commit su
database o append su log durevole) all'operazione, oppure sostituire
`Persist` con una capability non durevole come `Write`.

---

## AP-022 — CapabilityLaundering {#ap-022}

**Severità:** errore · **Fase:** post-arch · **Banda:** ontology

**Predicato.** `DiagnosticContext.capability_laundering_chain_length < 2`.
Le catene multi-salto di escalation dei privilegi (come
`Escalate → Persist → Network`) attraverso cog intermedi senza una
giustificazione esplicita per singolo salto vengono rifiutate.

**Perché è importante.** Il riciclaggio di capability è l'analogo
architetturale dell'escalation multi-salto dei privilegi: il privilegio
effettivo esercitato alla fine della catena supera ciò che qualsiasi
singola dichiarazione giustifica esplicitamente.

**Remediazione.** Rendere esplicito ogni salto che eleva i privilegi
nelle liste `composes_with` / `exposes` del cog mittente e nella lista
`requires` del cog ricevente, oppure collassare la catena in un unico
sito di escalation revisionabile.

---

## AP-023 — FoundationForgery {#ap-023}

**Severità:** errore · **Fase:** post-arch · **Banda:** ontology

**Predicato.** `DiagnosticContext.foundation_forgeries.is_empty()` —
`Shape.foundation` deve corrispondere al corpus assiomatico citato dalle
dichiarazioni `@framework(...)` all'interno del cog.

**Perché è importante.** Un cog che dichiara `foundation: Foundation.Hott`
citando al contempo assiomi che richiedono ZFC importa assunzioni
dall'universo meta-teorico sbagliato, rendendo incoerente il corpus
locale di prove.

**Remediazione.** Allineare il corpus citato al fondamento dichiarato,
modificare `Shape.foundation` affinché corrisponda al corpus citato,
oppure inserire un ponte di fondamento esplicito.

---

## AP-024 — TransitiveLifecycleRegression {#ap-024}

**Severità:** errore · **Fase:** post-arch · **Banda:** ontology

**Predicato.** `forall path = (A_1 → ... → A_n) ∈ citation_chain.
A_1.lifecycle.rank() ≤ A_n.lifecycle.rank()`. Un cog non deve citare
transitivamente un artefatto di rango di ciclo di vita strettamente
inferiore (una violazione si attiva ogniqualvolta un qualsiasi cog
terminale raggiungibile soddisfa `lc.rank() < self_rank`). Questo eleva
[AP-009 LifecycleRegression](./classical.md#ap-009) a catene multi-salto.

**Perché è importante.** Un teorema `[T]` che cita un condizionale `[C]`
il quale a sua volta cita un'ipotesi `[H]` o un'interpretazione `[I]`
poggia comunque su fondamenti non dimostrati, anche se la citazione
diretta appare innocua.

**Implementazione.** Verificato tramite
`verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`,
un attraversatore depth-first su `Session.arch_shape_registry` con
prevenzione dei cicli e `MAX_TRANSITIVE_DEPTH = 32`. Le regressioni di
profondità 1 vengono intercettate da AP-009; le catene multi-salto
(`depth ≥ 2`) emergono in `PhaseInputs.transitive_lifecycle_regressions`
conservando il percorso dei cog intermedi.

**Remediazione.** Far maturare ogni collegamento nella catena almeno fino
al rango dell'artefatto citante, oppure ritrattare / declassare la
dipendenza citante.

---

## AP-025 — DeclarationDrift {#ap-025}

**Severità:** avviso (errore per voci `consumes` malformate AT-5) · **Fase:** arch-check · **Banda:** ontology

**Predicato.** `Shape == infer_shape(body(cog))` (verificato tramite
`DiagnosticContext.declaration_drift`), e ogni voce in `Shape.consumes`
deve corrispondere a `<resource>/<positive_int> <unit>` dove
`unit ∈ {bytes, ops, ms, ns}` (verificato da `check_consumes_format_v`,
che emette `AP-025` con severità `Error`).

**Perché è importante.** La deriva delle dichiarazioni significa che
l'impronta `@arch_module(...)` è in disaccordo con ciò che il corpo fa
realmente — omettendo capability usate (superficie nascosta) oppure
dichiarandone di inutilizzate (impronta obsoleta). Stringhe `consumes` a
formato libero compromettono inoltre la contabilità delle risorse a valle.

**Remediazione.** Aggiornare `@arch_module(...)` affinché corrisponda
alla forma inferita (oppure adeguare il corpo alla dichiarazione), e
riscrivere ogni voce `consumes` nella forma canonica (ad esempio
`"randomness/16384 bytes"` o `"compute/1000000 ops"`).

---

## AP-026 — FoundationContentMismatch {#ap-026}

**Severità:** errore · **Fase:** arch-check · **Banda:** ontology

**Predicato.** `forall (construct, f) ∈
DiagnosticContext.foreign_foundation_constructs.
f.directly_subsumed_by(&Shape.foundation)`. Ogni costrutto specifico di un
fondamento utilizzato nel corpo deve appartenere al fondamento dichiarato
del cog oppure a uno direttamente sussunto da esso (identità,
`Mltt → Cic`, `Hott → Cubical`).

**Perché è importante.** Mentre AP-023 verifica la falsificazione del
fondamento a livello di dichiarazione-verso-corpus, AP-026 intercetta i
costrutti di fondamenti estranei all'interno del corpo stesso (come
eliminatori esclusivi di CIC all'interno di un cog dichiarato HoTT senza
un ponte).

**Remediazione.** Inserire un ponte di fondamento per il costrutto,
cambiare `Shape.foundation` in un fondamento che lo sussuma, oppure
riscrivere il corpo utilizzando costrutti nativi del fondamento
dichiarato.

---

## Banda di igiene dell'articolazione CVE (AP-033 .. AP-040) {#cve-articulation-hygiene-band-ap-033--ap-040}

La banda di igiene dell'articolazione CVE rende operativi i concetti
portanti di [CVE-architecture](../cve/overview.md): i
[tre sensi dell'asse E](../cve/three-axes.md#three-senses), la
[disciplina di articolazione a sette simboli](../cve/seven-symbols.md),
la [dichiarazione del substrato cognitivo](../cve/overview.md#substrate-disclosure),
il [confine di ancoraggio formale](../cve/overview.md#anchoring-disclosure),
la [terminazione dell'audit tramite scopo dichiarato](../cve/overview.md#purpose-disclosure),
la disciplina di registro L6 e la regola dell'operatore più punto fisso
per l'autoreferenzialità. AP-040 impone l'[invariante di revisione
architetturale **R4**](../cve/architectural-revisions.md).

I pattern di questa banda si attivano durante **arch-check** (predicati
per singolo cog che ispezionano `Shape.lifecycle` e `Shape.declarations`)
oppure **post-arch** (verifiche sul grafo e sulla cronaca).

---

## AP-033 — RetractedCitationUse {#ap-033}

**Severità:** errore · **Fase:** post-arch · **Banda:** cve-ah

**Predicato.** `¬ matches(Shape.lifecycle, Lifecycle.Retracted(..)) ⇒
forall (_, lc) ∈ DiagnosticContext.cited_lifecycles.
¬ matches(lc, Lifecycle.Retracted(..))`. Nessun cog attivo (non
ritrattato) può citare un cog `[✗]` `Lifecycle.Retracted`.

**Perché è importante.** Distinto da
[AP-009 LifecycleRegression](./classical.md#ap-009): AP-009 si attiva
sulla regressione di rango in generale; AP-033 si attiva specificamente
sulla citazione di `[✗]` indipendentemente dal rango citante. Il campo
della motivazione della ritrattazione è portante — la citazione silenziosa
vanifica il ruolo di controesempio negativo della cronaca di audit secondo
[cve-architecture spec §3.5](../cve/seven-symbols.md#37-retracted--withdrawn).

**Remediazione.** Rimuovere la citazione, oppure migrare all'artefatto
sostitutivo dichiarato nel record di ritrattazione.

---

## AP-034 — HypothesisWithoutMaturationPlan {#ap-034}

**Severità:** errore in modalità strict, avviso altrimenti · **Fase:** arch-check · **Banda:** cve-ah

**Predicato.**
`matches(Shape.lifecycle, Lifecycle.Hypothesis(..)) ⇒
DiagnosticContext.has_plan_attribute`.

**Perché è importante.** Secondo
[cve-architecture spec §3.5](../cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan),
un'Ipotesi `[H]` porta con sé un impegno strutturale verso un percorso di
maturazione articolato. Senza `@plan(...)` il cog degrada operativamente a
Interpretazione `[I]` — una violazione CVE non riconosciuta.

**Remediazione.** Aggiungere `@plan(target: "...", milestones: [...])` al
cog, oppure declassare esplicitamente a `Lifecycle.Interpretation("...")`.

---

## AP-035 — InterpretationInMatureCorpus {#ap-035}

**Severità:** errore · **Fase:** arch-check · **Banda:** cve-ah

**Predicato.**
`matches(Shape.lifecycle, Lifecycle.Interpretation(..)) ⇒
¬ Shape.strict ∧ ¬ DiagnosticContext.in_mature_corpus`.

**Perché è importante.** Secondo
[cve-architecture spec §3.4 + §6.7 L6](../cve/seven-layers.md#9-l6--the-frame-itself),
i corpus maturi o strict devono contenere zero voci `[I]`. Lo stato `[I]`
indica che tutti e tre gli assi CVE sono assenti senza alcun piano di
formalizzazione. Chiudere ogni `[I]` dimostrandolo (`[T]`/`[C]`),
declassandolo a `[H]` con `@plan(...)`, oppure rimuovendo il cog.

**Remediazione.** Applicare una delle tre trasformazioni sopra indicate
anziché lasciare voci `[I]` all'interno di corpus strict o maturi.

---

## AP-036 — ObserverImpersonation {#ap-036}

**Severità:** errore · **Fase:** post-arch · **Banda:** cve-ah

**Predicato.** `DiagnosticContext.observer_role_register_mismatches.is_empty()`.
Ogni emissione contrassegnata da osservatore nella cronaca di audit deve
avere il registro dell'asserzione coerente con il ruolo dell'osservatore
dichiarato.

**Perché è importante.** Secondo
[cve-architecture spec §6.7 L6 + §16](../cve/articulation-hygiene.md),
una collisione di registro tra ruoli di osservatore (ad esempio
un'asserzione `EndUser` associata a una rivendicazione di forma
architetturale nel registro `Auditor` o `Architect`) introduce un difetto
silenzioso nella cronaca di audit. Distinto da
[AP-029 MissedAdjoint](./mtac.md#ap-029): AP-029 si attiva sui
refactoring spaiati; AP-036 si attiva sulle mancate corrispondenze tra
osservatore e registro nella prosa della cronaca.

**Remediazione.** Restringere il ruolo dell'osservatore a uno coerente con
il contenuto dell'asserzione, oppure qualificare l'asserzione per
specificare lo strato su cui spazia. Questo è un criterio di revisione
dell'articolazione; `verum audit --bundle` non stabilisce una prova L6
universale di questa proprietà.

---

## AP-037 — BoundlessAudit {#ap-037}

**Severità:** errore · **Fase:** arch-check · **Banda:** cve-ah

**Predicato.**
`Shape.strict ⇒ Shape.declarations.is_some() ∧ Shape.declarations.purpose.is_some()`.

**Perché è importante.** Secondo
[cve-architecture spec §14.6](../audit-protocol.md#purpose-termination),
un audit termina rispetto a un `Purpose` dichiarato. Senza uno scopo, il
protocollo non ha alcun criterio di arresto e degenera in un
perfezionamento senza fine.

**Remediazione.** Aggiungere un `Purpose` dentro
`@arch_module(declarations: ...)`:

```verum
@arch_module(
    strict: true,
    cve_closure_C: "my_app.service.new",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum test",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "order_validation",
            k_min: CveThresholdK.FullWitness,        // oppure TypedSchema, ReferenceImplBounded
            v_min: CveThresholdV.TypecheckPlusTests, // oppure FullFormalProof, NamedCertification
            e_min: CveThresholdE.StructurallyReady,  // oppure DeployedInOneEnv, FunctorialOnly
        }),
        ..shape_declarations_empty()
    },
)
module my_app.service;
```

---

## AP-038 — ImplicitSubstrate {#ap-038}

**Severità:** errore · **Fase:** arch-check · **Banda:** cve-ah

**Predicato.**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ Shape.strict) ⇒
Shape.declarations.substrate.is_some()`.

**Perché è importante.** Secondo
[cve-architecture spec §1.5](../cve/overview.md#substrate-disclosure),
dichiarare il substrato cognitivo fa parte dell'igiene operativa — il CVE
rivela la propria modalità analitica anziché presentarsi come un apparato
universale neutro.

**Remediazione.** Aggiungere `substrate` ad
`@arch_module(declarations: ...)`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "my_app.proof.witness",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        // ... oppure HolisticRelational, ActionCentric, TraditionTransmitting
        ..shape_declarations_empty()
    },
)
module my_app.proof;
```

---

## AP-039 — AnchoringOverextension {#ap-039}

**Severità:** errore in modalità strict, avviso altrimenti · **Fase:** arch-check · **Banda:** cve-ah

**Predicato.**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ ¬ in_chl_domain(Shape.foundation))
⇒ Shape.declarations.anchoring.is_some()`.

Il dominio CHL è `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`;
`CustomFoundation(name, corpus)` si trova **al di fuori** del dominio CHL.

**Perché è importante.** Secondo
[cve-architecture spec §4.5](../cve/overview.md#anchoring-disclosure),
estendere la legge CVE oltre l'ancoraggio Curry-Howard-Lawvere (teoria
degli automi, teoria del controllo, protocolli distribuiti, sistemi
funzionali, progettazione istituzionale) richiede una dichiarazione
esplicita affinché l'artefatto non erediti silenziosamente una semantica
CHL che non soddisfa.

**Remediazione.** Fornire `anchoring` all'interno di `ShapeDeclarations`
ogniqualvolta un cog `Lifecycle.Theorem(...)` opera sotto una fondazione
personalizzata non CHL. Poiché `verum_kernel::arch_parse::parse_foundation`
accetta attualmente solo le sei varianti nude canoniche CHL (`ZfcTwoInacc`,
`Hott`, `Cubical`, `Cic`, `Mltt`, `Eff`) in `@arch_module(foundation: ...)` e
rifiuta `CustomFoundation(...)` con `ArchParseError.UnknownVariant`, una
fondazione personalizzata viene costruita programmaticamente su `ModuleShape`
(oppure citata tramite `@framework(<corpus>, "<citation>")` accanto alla
dichiarazione dell'attributo):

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
            // ... oppure ControlTheory, DistributedProtocols, FunctionalSystems,
            //     InstitutionalDesign, CustomAnchoring("...")
            ..shape_declarations_empty()
        }),
        ..shape_default_for_unannotated()
    }
}
```

Quando si usa `@arch_module(...)` su un modulo il cui corpus esterno risiede
al di fuori di CHL, associare `@framework(dfa_corpus, "...")` e dichiarare
`declarations: ShapeDeclarations { anchoring: Maybe.Some(FormalAnchoring.AutomataTheory), ..shape_declarations_empty() }`
direttamente sull'attributo.

---

## AP-040 — SelfReferenceWithoutOperator {#ap-040}

**Severità:** errore in modalità strict, avviso altrimenti · **Fase:** arch-check · **Banda:** cve-ah

**Predicato.**
`(self_path ∈ shape.composes_with
   ∨ ∃ c ∈ shape.exposes ∪ shape.requires.
       capability_target_text(c) ⊇ self_path)
⟹ shape.declarations.self_reference.is_some()`,
dove `self_path` è il percorso di modulo completamente qualificato del cog
(`DiagnosticContext.self_module_path`; il rilevamento viene saltato
quando è vuoto).

**Perché è importante.** Secondo l'igiene dell'articolazione in
[cve-architecture spec §16](../cve/articulation-hygiene.md#self-reference-spec),
ogni asserzione self-X deve essere riarticolata come
`(operator T_X, fixed point Fix(T_X))` con un teorema di classe di punto
fisso citato. Una nuda asserzione self-X (un cog che cita se stesso in
`composes_with` o che punta al proprio percorso in una capability) non
può essere distinta da una costruzione circolare non valida senza il
testimone. AP-040 impone l'[invariante di revisione architetturale
**R4**](../cve/architectural-revisions.md#7-open-invariants).

**Ambito di rilevamento.** Il controllo ispeziona tre superfici testuali:

1. `shape.composes_with` — autocitazione diretta.
2. `shape.exposes` e `shape.requires` — tag di risorsa `Read`/`Write` e
   tag `CustomCapability` il cui testo di destinazione contiene
   `self_path`:
   - `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`
     dichiarato da `synarc.governance.constitution`.
   - `Capability.CustomCapability("synarc:holon/<self>")` dichiarato dal
     cog il cui percorso corrisponde a `<self>`.
3. Il controllo è a **livello di stringa**, non semantico; i cicli
   multi-cog vengono intercettati da
   [AP-003 `DependencyCycle`](./classical.md#ap-003).

**Remediazione.** Aggiungere `declarations.self_reference: Maybe.Some(...)`
a `@arch_module(...)` utilizzando uno dei costruttori intelligenti
`FixpointClass` da `core.architecture.types` (analizzati da
`verum_kernel::arch_parse::parse_fixpoint_class`):

```verum
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "path.to.operator_cog",     // T_X
            fixed_point:    "path.to.fixed_point_cog",  // Fix(T_X)
            fixpoint_class: fixpoint_class_banach(),
            // oppure fixpoint_class_tarski() / fixpoint_class_adamek()
            // oppure fixpoint_class_custom_fixpoint("citation")
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

`FixpointClass` è un record `{ category: FixpointCategory,
endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }` i cui
costruttori intelligenti selezionano il teorema che scarica l'esistenza
(e l'unicità ove applicabile) di `Fix(T_X)`:

| Costruttore intelligente | `FixpointTheorem` | Categoria e classe di endomorfismo |
|---|---|---|
| `fixpoint_class_banach()` | `Banach` | `CompleteMetricSpace` · `Contracting` |
| `fixpoint_class_tarski()` | `Tarski` | `CompleteLattice` · `Monotone` |
| `fixpoint_class_adamek()` | `Adamek` | `CocompleteCategory` · `ContinuousFunctor` |
| `fixpoint_class_custom_fixpoint(citation)` | `Custom(citation)` | Teorema citato dall'utente (richiede `@framework(...)`) |

Il cog operatore deve avere ciclo di vita ≥ `Conditional` e scaricare
l'obbligo della classe di punto fisso citata.

**Esempio svolto.** Un cog di emendamento costituzionale senza testimone
rispetto a uno con testimone:

```verum
// Attiva AP-040 in modalità strict:
@arch_module(
    composes_with: ["synarc.governance.constitution"],  // SELF
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    // declarations omesso
)
module synarc.governance.constitution;
```

```verum
// Ammesso (costituzione come punto fisso dell'operatore di emendamento):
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

La seconda forma riarticola il nudo self-X come l'unico punto fisso di
`synarc.governance.amendment_operator` per il teorema del punto fisso di
Banach. Il cog dell'operatore di emendamento scarica il vincolo sul
coefficiente di contrazione; AP-040 ammette il cog perché il testimone è
presente.

---

## Vedi anche {#see-also}

- [Panoramica del catalogo degli anti-pattern](./overview.md) — pagina
  indice con la tabella completa delle 46 voci e la banda di onestà
  delle prove (AP-041..AP-046).
- [Nucleo capability / composizione (AP-001..AP-010)](./classical.md)
- [Anti-pattern modali-temporali (AP-027..AP-032)](./mtac.md)
- [Torre di riflessione](../../verification/reflection-tower) — Teorema
  MSFS 5.1 alla base di AP-011 (`LAbs`).
- [Modello di riferimento a tre livelli](../../language/memory-model) —
  disciplina substrutturale correlata ad AP-016 `CapabilityDuplication`.
- [Panoramica CVE](../cve/overview.md) — primitive rese operative dalla
  banda CVE-AH (AP-033..AP-040).
- [Protocollo di audit — terminazione tramite Purpose](../audit-protocol.md#purpose-termination)
  — disciplina di terminazione per AP-037.
- [Igiene dell'articolazione — autoreferenzialità](../cve/articulation-hygiene.md#self-reference-spec)
  — disciplina operatore+punto fisso alla base di AP-040.
- [Cronaca delle revisioni architetturali — chiusura R4](../cve/architectural-revisions.md)
  — invariante imposto da AP-040.
