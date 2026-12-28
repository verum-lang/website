---
sidebar_position: 21
title: Integrazione OWL 2
description: "Documentazione Verum: integrazione OWL 2."
locale: "it"
canonicalId: "verification/owl2"
canonicalSha256: "65e01ff4efd7c498"
slug: "/it/docs/verification/owl2"
---

# OWL 2 — Direct Semantics + Functional Style Syntax {#owl-2-direct-semantics-functional-style-syntax}

> Verum distribuisce OWL 2 Direct Semantics come pacchetto di assiomi di
> framework di prima classe. La superficie OWL 2 DL esposta da Protégé /
> HermiT / Pellet / FaCT++ / ELK / Konclude è un cittadino della libreria
> standard di Verum: ogni operatore della raccomandazione W3C OWL 2
> Functional Style risiede come assioma nominato
> `@framework(owl2_fs, "Shkotin 2019. ...")` che
> `verum audit --framework-axioms` enumera sotto il gruppo di framework
> `owl2_fs`.

Questa pagina presenta la superficie completa dello stack OWL 2. Abbina il
[sistema degli assiomi di framework](framework-axioms.md) (che fornisce la
disciplina del confine fidato) alla [proiezione delle coordinate MSFS](msfs-coord.md)
(che posiziona OWL 2 a `ν=1, τ=intensional` nel reticolo Diakrisis).

---

## Avvio rapido {#quick-start}

Modella un elenco esplicito di assiomi di sussunzione TBox e verifica l'appartenenza diretta alla gerarchia di classi in Verum eseguibile:

```verum
/// Open-world concept subsumption check: every verified subclass relation preserves hierarchy depth.
type Subsumption is { sub_class: Text, super_class: Text };

fn is_direct_parent(axioms: &List<Subsumption>, child: &Text, parent: &Text) -> Bool {
    let mut i = 0;
    while i < axioms.len() {
        if axioms[i].sub_class == *child && axioms[i].super_class == *parent {
            return true;
        }
        i = i + 1;
    }
    false
}

fn main() {
    let tbox: List<Subsumption> = [
        Subsumption { sub_class: "Square", super_class: "Rectangle" },
        Subsumption { sub_class: "Rectangle", super_class: "Polygon" },
    ];
    let c = "Square";
    let p = "Rectangle";
    assert(is_direct_parent(&tbox, &c, &p));
    print("verification-owl2 TBox subsumption Square <= Rectangle verified");
}
```

## 1. Perché OWL 2 in Verum? {#1-why-owl-2-in-verum}

OWL 2 è lo standard W3C per l'ingegneria delle ontologie: la spina dorsale
formale di SNOMED-CT (medicina), Gene Ontology (biologia), DBpedia
(conoscenza enciclopedica), SUMO / Cyc (ragionamento di senso comune di uso
generale), DOLCE / BFO (ontologia filosofica) e FIBO (regolamentazione
finanziaria). Ogni grafo di conoscenza diffuso è nativo in OWL 2 oppure
dispone di un'esportazione in OWL 2.

Importare un corpus OWL 2 in un verificatore tipizzato senza Verum costringe
a scegliere tra *una traduzione scritta a mano* (con perdita di informazione)
e *un ragionatore DL a scatola nera privo di collegamento formale con il nucleo
tipizzato* (non verificabile). Lo stack di Verum colma entrambe le lacune:

- **Traduzione fedele** — ogni derivazione W3C OWL 2 DS è una derivazione
  Verum, mediante codifica diretta riga per riga delle Tabelle 1–10 di
  [Shkotin 2019 (DS2HOL)](https://github.com/ashkotin/ds2hol).
- **Confine fidato** — l'impronta delle dipendenze OWL 2 di qualsiasi corpus
  è enumerata sotto `owl2_fs` da `verum audit --framework-axioms`,
  esattamente come per qualsiasi altro framework Verum.
- **Coordinata MSFS** — i teoremi OWL 2 atterrano in
  `(owl2_fs, ν=1, τ=intensional)` nel reticolo Diakrisis; la composizione
  cross-framework (ad es. prove di sussunzione medica SNOMED-CT che invocano
  l'infrastruttura ∞-categoriale di Lurie HTT) dista una sola chiamata a
  `core.theory_interop.translate`.

Valgono simultaneamente due affermazioni di corrispondenza complementari:

| Affermazione | Direzione | Come viene stabilita |
|---|---|---|
| **Traduzione fedele** | ogni derivazione OWL 2 DS ⇒ derivazione Verum | la codifica letterale secondo Shkotin (si noti che `bridge_round_trip_property` in `core/theory_interop/bridges/mod.vr` è un `public axiom` postulato, non un teorema dimostrato) |
| **Equivalenza di Morita** | OWL 2 DS ↔ OWL 2 codificato in Verum in *entrambe* le direzioni | coppia unificata di ponti di Morita `(owl2_to_htt, htt_to_owl2)` |

La traduzione fedele è ciò di cui ha bisogno la maggior parte degli utenti:
ogni fatto OWL 2 dimostrato in Verum è un fatto in OWL 2. L'equivalenza di
Morita eleva l'affermazione a *"l'OWL 2 di Verum **è** OWL 2 fino
all'equivalenza categoriale"* tramite l'infrastruttura unificata delle coppie
di Morita in `core.theory_interop.bridges`: il ponte in avanti
(`owl2_to_htt.vr`) è accoppiato al ponte inverso (`htt_to_owl2.vr`), con 31
marcatori in ciascuna direzione, registrati come `MORITA_PAIR_OWL2_HTT` e
sottoposti ad audit tramite l'unico assioma generico
`bridge_round_trip_property` condiviso da ogni coppia di Morita.

---

## 2. Ambito — Direct Semantics, non RDF-Based Semantics {#2-scope-direct-semantics-not-rdf-based-semantics}

Il W3C pubblica due semantiche per OWL 2:

- **OWL 2 Direct Semantics (DS)** — la semantica model-teorica utilizzata da
  tutti i principali ragionatori (HermiT, Pellet, FaCT++, ELK, Konclude). DS
  è un frammento decidibile della logica descrittiva SROIQ con profili di
  complessità noti per ciascun profilo W3C (EL: P, QL: NL, RL: P, DL completo:
  2NEXPTIME).
- **OWL 2 RDF-Based Semantics (RBS)** — semantica basata su grafi su triple
  RDF. Indecidibile; usata principalmente per l'interoperabilità SPARQL.

Verum supporta **solo DS**. Tre motivi:

- DS garantisce la decidibilità, allineandosi alla scala di verifica di Verum
  che richiede una complessità prevedibile per ciascuna strategia.
- Le triple RBS non mappano in modo pulito sulla struttura a tipi di
  raffinamento di Verum senza un livello di modellazione a grafo che
  duplicherebbe `core.collections.Map<Text, Set<Text>>`.
- Shkotin 2019 — il ponte formale importato da Verum — formalizza soltanto DS;
  RBS non ha una formalizzazione equivalente in-kernel.

Un utilizzatore che necessiti di RBS (ad es. interoperabilità SPARQL)
sovrapporrebbe un pacchetto separato `core.math.frameworks.owl2_rbs` sopra
DS; la codifica qui presentata non lo preclude, ma mantiene semplicemente le
due semantiche dietro punti di ingresso di modulo distinti.

---

## 3. Architettura a tre livelli {#3-three-layer-architecture}

L'integrazione OWL 2 si scompone in tre livelli netti, ciascuno mappato su uno
slot architetturale esistente di Verum. OWL 2 è **sollevato nelle superfici
esistenti** anziché introdurre nuova infrastruttura.

| Livello | Modulo | Ruolo |
|---|---|---|
| **L1 — Framework semantico** | `core.math.frameworks.owl2_fs` | 65 assiomi fidati `@framework(owl2_fs, ...)` (64 operatori W3C OWL 2 FS che coprono le Tabelle 1–10 di Shkotin più `count_o_spec`) e la primitiva quantificatore-di-quantità `count_o` |
| **L2 — Attributi del vocabolario** | sette attributi tipizzati `Owl2*Attr` | preservano il vocabolario OWL 2 nel sorgente per un round-trip identico al byte con i ragionatori esterni |
| **L3 — Obblighi di verifica** | dichiarazioni `theorem` + scala `@verify(...)` | sussunzione, classificazione, consistenza instradate secondo la tabella di instradamento canonica |

### 3.1 Livello 1 — pacchetto del framework semantico {#3-1-layer-1-semantic-framework-package}

`core.math.frameworks.owl2_fs` distribuisce ogni operatore della
raccomandazione W3C OWL 2 FS come assioma nominato:

| Sotto-modulo | Shkotin §X.Y / Tabella | Operatori |
|---|---|---|
| `types` | §Notation | Individual (sort `o`), Literal (sort `d`), assioma `count_o_spec` (1) |
| `count` | §21.5 | funzione `count_o` + diagnostica `E_OWL2_UNBOUNDED_COUNT` |
| `object_property` | §2.2.1 Tabella 1 | `ObjectInverseOf` (1) |
| `data_range` | §2.2.2 Tabella 3 | `DataIntersectionOf`, `DataUnionOf`, `DataComplementOf`, `DataOneOf`, `DatatypeRestriction` (5) |
| `class_expr` | §2.2.3 Tabella 4 | `ObjectIntersectionOf`, `ObjectUnionOf`, `ObjectComplementOf`, `ObjectOneOf`; 8 restrizioni di object-property; 9 restrizioni di data-property; 4 vincoli di intervallo negativi (25) |
| `class_axiom` | §2.3.1 Tabella 5 | `SubClassOf`, `EquivalentClasses`, `DisjointClasses`, `DisjointUnion` (4) |
| `object_property_axiom` | §2.3.2 Tabella 6 | gerarchia + catena (3) + equivalenza/disgiunzione (2) + dominio/codominio (2) + 7 flag caratteristici = 14 |
| `data_property_axiom` | §2.3.3 Tabella 7 | Sub / Equivalent / Disjoint / Domain / Range / Functional (6) |
| `datatype_definition` | §2.3.4 Tabella 8 | `DatatypeDefinition` (1) |
| `key` | §2.3.5 Tabella 9 | `HasKey` con restrizione NAMED (1) |
| `assertion` | §2.3.6 Tabella 10 | Same / Different + 4 ABox + 2 ABox negativi (7) |

Ogni assioma è un **marcatore del confine fidato**:

```verum
@framework(owl2_fs, "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf")
public axiom SubClassOf() -> Bool ensures true;
```

Il corpo dell'assioma è una disciplina di citazione: `verum audit --framework-axioms`
enumera l'impronta `owl2_fs` di qualsiasi corpus insieme alla citazione nella
tabella di Shkotin di ciascun assioma (e `--format json` emette il report JSON
strutturato per il filtraggio per nome di framework). La cronaca di audit
registra esattamente da quali operatori OWL 2 dipende un corpus: non esistono
dipendenze nascoste.

### 3.2 Livello 2 — famiglia di attributi tipizzati (`Owl2*Attr`) {#3-2-layer-2-typed-attribute-family-owl2attr}

Sette attributi tipizzati preservano il vocabolario OWL 2 nel sorgente in
modo che `verum export --to owl2-fs` effettui un round-trip pulito verso
Protégé / HermiT / Pellet:

```verum
@owl2_class
public type Person is { name: Text };

@owl2_subclass_of(Animal)
public type Mammal is { ... };

@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ... };

@owl2_property(domain = Person, range = Person,
               characteristic = [Symmetric, Transitive],
               inverse_of = knownBy)
public fn knows(a: Person, b: Person) -> Bool { ... }

@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

@owl2_has_key(ssn, birth_date)
public type Citizen is { ... };

@owl2_characteristic("Transitive")
public fn ancestor_of(a: Person, b: Person) -> Bool { ... }
```

| Attributo | Scopo | Condizioni di rifiuto |
|---|---|---|
| `@owl2_class` | Marca un tipo come OWL 2 Class (OWA per W3C §5.6 — nessun argomento `semantics` ammesso) | qualsiasi argomento viene rifiutato |
| `@owl2_subclass_of(C)` | Relazione di sottoclasse | numero di argomenti errato |
| `@owl2_disjoint_with([...])` / `@owl2_disjoint_with(...)` | Disgiunzione | lista vuota |
| `@owl2_characteristic(F)` | Uno dei sette flag | flag sconosciuto (ad es. `Idempotent`) |
| `@owl2_property(domain, range, …)` | Object/data property | `domain` o `range` mancante; chiave di argomento nominato sconosciuta |
| `@owl2_equivalent_class(C)` | Equivalenza | numero di argomenti errato |
| `@owl2_has_key(p, …)` | Vincolo di chiave (NAMED) | lista vuota |

Ogni parser degli attributi **rifiuta** gli errori di battitura anziché
scartarli silenziosamente: `@owl2_property(domian = Person, ...)` (errore di
battitura su `domain`) restituisce `Maybe.None` dal parser degli attributi.
Il passo di elaborazione espone il `None` come diagnostica in fase di
parsing. Questo è non negoziabile: l'accettazione silenziosa di un refuso
lascerebbe compilare un'ontologia difettosa.

### 3.3 Livello 3 — obblighi di verifica {#3-3-layer-3-verification-obligations}

La scala `@verify` mappa i compiti di ragionamento OWL 2 sulla strategia
appropriata:

| Compito OWL 2 | Strategia | Ordinale ν | Motivazione |
|---|---|---|---|
| Consistenza di un'ontologia | `@verify(formal)` | ω | Soddisfacibilità SMT sul raffinamento congiunto |
| Classificazione (EL/QL/RL) | `@verify(fast)` | 2 | Profilo in tempo polinomiale; timeout SMT limitato |
| Classificazione (DL completo) | `@verify(thorough)` | ω·2 | 2NEXPTIME; instradamento a portfolio |
| Sussunzione `C ⊑ D` | `@verify(formal)` | ω | Obbligo SMT con obiettivo chiuso |
| Verifica di istanza `a : C` | `@verify(fast)` a runtime / `@verify(formal)` a compilazione | variabile | Ordinario controllo di raffinamento |
| HasKey con restrizione NAMED | `@verify(proof)` | ω + 1 | Caso del ragionatore DL secondo Shkotin §2.3.5 |
| Allineamento di ontologie | `@verify(reliable)` | ω·2 + 1 | richiesto accordo multi-backend |
| Coerenza di federazione (Noesis) | `@verify(certified)` | ω·2 + 2 | materializzazione del certificato + esportazione |

Ciò vincola la semantica di instradamento in modo che il codice utente abbia
un bersaglio fisso.

---

## 4. Open World Assumption — l'unica semantica {#4-open-world-assumption-the-only-semantics}

OWL 2 Direct Semantics è **a mondo aperto** (open-world) per definizione
(W3C OWL 2 Direct Semantics §5.6): un'interpretazione `I` è un modello sse
soddisfa ogni assioma dichiarato; *non* è tenuta a imporre completezza sui
fatti non dichiarati.

Il framework `owl2_fs` è **esclusivamente OWA**:

- `@owl2_class` non ammette **alcun** argomento `semantics`. L'attributo
  porta solo il marcatore; qualsiasi argomento `semantics = ...` costituisce
  un errore di parsing.
- Analogamente `@owl2_property` non porta alcun flag di semantica.
- Il JSON di audit (`verum audit --owl2-classify --format json`) non emette
  **alcun** campo `"semantics"` per classe.

### 4.1 Dove risiede invece il ragionamento a mondo chiuso {#4-1-where-closed-world-reasoning-lives-instead}

Il ragionamento a mondo chiuso su un dominio finito e nominato è una normale
capacità di Verum — ma risiede al livello di **tipo di raffinamento / valore**,
non al livello degli attributi OWL 2:

- **Tipo di raffinamento con testimone finito.** Un utente può dichiarare
  `type FinitePerson is List<Person> { is_canonical_universe(self) }` e
  instradare le query OWA attraverso il raffinamento di quel tipo. La
  chiusura è esplicita, provata da un testimone e verificabile tramite audit.
- **`count_o` + `assert_finite_domain`.** Il modulo
  `core.math.frameworks.owl2_fs.count` trasporta un testimone esplicito di
  dominio finito (`List<Individual>`) per ogni query di cardinalità. La
  comprensione HOL `|{y : I | P(y)}|` è ben definita sse il testimone viene
  fornito; un testimone assente solleva `E_OWL2_UNBOUNDED_COUNT` anziché
  chiudere silenziosamente il mondo.

Entrambe le superfici preservano l'impostazione OWA di OWL 2 a livello di
attributi ammettendo al contempo il ragionamento a dominio chiuso laddove
l'utente dichiara esplicitamente un universo finito.

### 4.2 Perché questa posizione è portante {#4-2-why-this-stance-is-load-bearing}

Tre motivi indipendenti fissano congiuntamente la posizione esclusivamente OWA:

1. **Conformità alle specifiche.** Una dichiarazione `@verify(certified)`
   richiede che l'interpretazione del teorema corrisponda al frame semantico
   citato. Qualsiasi impostazione predefinita CWA violerebbe ciò: una prova
   lato Verum di `subClassOf(C, D)` ammessa sotto CWA non si trasferisce a
   un verdetto di Pellet/HermiT, poiché Pellet/HermiT operano in OWA.
   L'identità di round-trip fallisce.
2. **Cronaca di correttezza.** `verum audit --owl2-classify` segnala
   inferenze. Un rendering predefinito CWA etichetterebbe come corrette
   inferenze che non sono trasferibili ad alcun ragionatore OWL 2 esterno —
   una menzogna meccanica esposta attraverso la cronaca di audit.
3. **Separazione architetturale.** Un flag di semantica per attributo
   entrerebbe in competizione con i meccanismi esistenti dei tipi di
   raffinamento di Verum per lo stesso ragionamento a dominio chiuso. Tenerli
   separati allinea il livello al suo unico ruolo: un frontend fedele per
   OWL 2 DS.

---

## 5. Il quantificatore di quantità `count_o` {#5-the-counto-quantifier-of-quantity}

Shkotin 2019 introduce un quantificatore di quantità `#y:o P(y)` — il numero
di individui OWL 2 che soddisfano P. Verum lo distribuisce in
`core.math.frameworks.owl2_fs.count`:

```verum
public fn count_o<I: Individual>(
    domain: List<I>,
    pred:   fn(I) -> Bool,
) -> Int;
```

Il framework sceglie la correttezza costruttiva (l'utente fornisce il
dominio chiuso) rispetto alla decidibilità a scatola nera:

```verum
let people: List<Person> = [alice, bob, carol, dave];
let proven_count: Int = count_o(people, |p| has_passed_exam(p));
// proven_count è totale — il dominio è finito per costruzione.
```

Per le query non limitate (nessun testimone esplicito del dominio), la
funzione gemella `count_o_unbounded` restituisce `Maybe<Int>`:

```verum
match count_o_unbounded(maybe_domain, pred) {
    Maybe.Some(n) => print(f"count = {n}"),
    Maybe.None    => panic(E_OWL2_UNBOUNDED_COUNT),
}
```

Il ramo `Maybe.None` può essere promosso automaticamente: quando una chiamata
a `count_o_unbounded` compare all'interno di un tipo di raffinamento che
porta un limite esplicito di cardinalità, il verificatore instrada verso la
Ricerca di Modelli Finiti (Finite Model Finding) invece di restituire
`Maybe.None`.

### 5.1 Instradamento per la Ricerca di Modelli Finiti — `count_o_dispatch` {#5-1-finite-model-finding-dispatch-countodispatch}

Quando `count_o_unbounded` viene chiamata con `Maybe.None` *all'interno di
un tipo di raffinamento che porta un limite esplicito di cardinalità* — la
forma canonica è `{ x : Int | x ≤ K ∧ x = count_o(_, P) }` — il verificatore
instrada verso la Ricerca di Modelli Finiti (Finite Model Finding, FMF)
tramite un dispatcher dedicato nel livello SMT.

Il dispatcher costruisce una `CountOQuery` contenente:

| Campo | Significato |
|---|---|
| `individual_sort` | nome del sort non interpretato (tipicamente `Individual`) |
| `predicate_body` | corpo SMT-LIB del predicato `pred(y)` |
| `predicate_var` | nome della variabile parametro (tipicamente `y`) |
| `bound` | limite di cardinalità — uno tra `LessEq` / `Equal` / `GreaterEq` / `Range` |
| `timeout_ms` | timeout del solutore |

Traduce la query in una query di Ricerca di Modelli Finiti su un sort non
interpretato `Individual` con cardinalità ≤ K:

```smtlib
(declare-sort Individual 0)
(declare-fun pred_o (Individual) Bool)
(assert (forall ((y Individual)) (= (pred_o y) <predicate_body>)))
```

Il backend SMT enumera le interpretazioni soddisfacenti; il dispatcher estrae
il conteggio dalla definizione di `pred_o` del modello (conta i disgiunti
`(= y @Individual_<n>)`; gestisce le abbreviazioni `true` / `false`; limita
alla dimensione del dominio scoperta).

Il risultato si classifica in quattro esiti ortogonali:

| Esito | Significato |
|---------|---------|
| `Decided { count, model_smtlib, elapsed_ms }` | È stata trovata un'interpretazione finita; `count` è portante. |
| `BoundExceeded { bound, elapsed_ms }` | Nessun modello soddisfa il limite di cardinalità — l'asserzione del tipo di raffinamento è strutturalmente falsa; promosso a errore bloccante. |
| `Unsupported { reason }` | Il backend FMF non è disponibile, oppure il predicato è al di fuori della codifica di FMF. Il chiamante ripiega sulla semantica `Maybe.None`. |
| `Timeout { elapsed_ms }` | La chiamata FMF ha esaurito il proprio budget temporale. |

Integrazione con il router delle capacità: un flag sulle caratteristiche
dell'obiettivo segnala «ricerca di modelli finiti richiesta», instradando la
query verso un backend il cui profilo di capacità copre FMF. Il dispatcher
riutilizza ogni componente esistente dell'infrastruttura SMT: il tipo di
query FMF e `find_finite_model` per la chiamata effettiva al solutore,
l'errore standard «backend non collegato» per il fallback in modalità stub e il
router delle capacità esistente per l'instradamento.

### 5.2 Riconoscitore + pre-passo del verificatore {#5-2-recognizer-verifier-pre-pass}

Il dispatcher è collegato al verificatore dei tipi di raffinamento tramite
un riconoscitore puro che percorre l'AST. Ogni predicato di raffinamento che
fluisce attraverso il verificatore viene prima ispezionato per individuare la
forma congiuntiva canonica (un confronto di cardinalità sulla variabile di
raffinamento + una chiamata `count_o_unbounded(_, |y| pred(y))`). Quando
corrisponde, il riconoscitore traduce il corpo della closure attraverso il
traduttore espressione-a-SMT-LIB esistente e costruisce una `CountOQuery`;
il verdetto del dispatcher si mappa sul risultato della verifica:

| Esito riconoscitore / dispatcher | Azione di `verify_refinement` |
|---|---|
| Il pattern corrisponde → `Decided { count, … }` | Restituisce `Ok(ProofResult)` con nota di prova `count_o_fmf: count=N`. |
| Il pattern corrisponde → `BoundExceeded` | Restituisce `Err(SolverError("count_o_fmf: bound K cannot be satisfied — no finite model exists"))`. |
| Il pattern corrisponde → `Unsupported` / `Timeout` | Prosegue nel percorso SMT standard (puramente additivo — non blocca mai il flusso esistente). |
| Il pattern non corrisponde | Prosegue nel percorso SMT standard. |

`@verify(runtime)` salta interamente il pre-passo (preservando la semantica
«nessun SMT, solo controlli a runtime»).

La matrice dei pattern del riconoscitore supporta:

- Clausole di limite sulla variabile di raffinamento in qualsiasi forma di
  confronto: `it ≤ K`, `it < K`, `it ≥ K`, `it > K`, `it = K`. I limiti `Lt` /
  `Gt` si normalizzano in `LessEq(K-1)` / `GreaterEq(K+1)`.
- Entrambi gli ordini degli argomenti: sia `it ≤ K` sia `K ≥ it` sono
  riconosciuti.
- Sia i percorsi di chiamata non qualificati (`count_o_unbounded(...)` dopo
  `mount core.math.frameworks.owl2_fs.count`) sia quelli completamente
  qualificati (`core.math.frameworks.owl2_fs.count.count_o_unbounded(...)`).
- Congiunzioni annidate — `(it ≤ K ∧ B) ∧ count_call`.

I rifiuti sono classificati per la telemetria: `NotCountOPredicate` (nessuna
chiamata a `count_o_unbounded`), `NoBoundClause` (nessun confronto che vincoli
la variabile di raffinamento), `UnsupportedClosure` (il secondo argomento non
è una closure a singolo identificatore) o `UnsupportedPredicateBody` (il
corpo non può essere tradotto in SMT-LIB).

Il limite di cardinalità è un'asserzione a livello di tipo di raffinamento
Verum, distinta da qualsiasi flag CWA a livello OWL (che il framework non
ammette per il [§4](#4-open-world-assumption-the-only-semantics)). OWL 2
Direct Semantics rimane a mondo aperto.

---

## 6. Esempio pratico — una piccola ontologia {#6-worked-example-a-small-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// Gerarchia di classi: Animal > Mammal > Person.
@owl2_class
public type Animal is { name: Text };

@owl2_class
@owl2_subclass_of(Animal)
public type Mammal is { name: Text };

@owl2_class
@owl2_subclass_of(Mammal)
public type Person is { name: Text, ssn: Text };

// Disgiunzione: una Salad non è né Pizza né IceCream.
@owl2_class
@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ingredients: List<Text> };

// Object property simmetrica + transitiva.
@owl2_property(
    domain = Person,
    range  = Person,
    characteristic = [Symmetric, Transitive],
)
public fn knows(a: Person, b: Person) -> Bool { ... }

// Data property funzionale.
@owl2_characteristic("Functional")
public fn ssn_of(p: Person) -> Text { ... }

// HasKey: un Citizen è identificato da (ssn, birth_date).
@owl2_class
@owl2_has_key(ssn, birth_date)
public type Citizen is { ssn: Text, birth_date: Text, ... };

// Equivalenza.
@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

// Una verifica di sussunzione.
@verify(formal)
public theorem person_is_animal(p: Person)
    ensures p is Animal
{
    proof by simp
}
```

Il compilatore:

1. Installa ogni assioma `@framework(owl2_fs, ...)` referenziato dagli
   attributi tipizzati.
2. Emette obblighi di sussunzione / disgiunzione / flag caratteristici
   secondo la scala di verifica.
3. Instrada ciascun obbligo verso il backend SMT appropriato.
4. Registra l'insieme degli assiomi di framework nella ricevuta di build per
   `verum audit --framework-axioms` e `verum audit --coord`.

---

## 7. Semantica dell'audit su grafo — `verum audit --owl2-classify` {#7-graph-audit-semantics-verum-audit-owl2-classify}

`verum audit --owl2-classify` è un audit **consapevole del grafo**, non una
semplice enumerazione piatta di marcatori. Scorre ogni `Owl2*Attr` nel
progetto, costruisce il grafo canonico di classificazione OWL 2, esegue su
di esso quattro algoritmi di teoria dei grafi e termina con uno stato di
uscita diverso da zero in presenza di qualsiasi condizione di insoddisfacibilità
DL.

Il tipo del grafo è il canonico `Owl2Graph` — un'unica fonte di verità
condivisa con l'esportatore in OWL 2 Functional-Syntax
([§8](#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs)). Entrambi
i consumatori analizzano il progetto una sola volta e leggono lo stesso
grafo canonico.

### 7.1 Costruzione del grafo {#7-1-graph-construction}

`Owl2Graph` è un record piatto composto da quattro componenti:

| Campo | Contiene |
|---|---|
| `entities` | `Map<Text, Owl2Entity>` — ogni classe / proprietà dichiarata |
| `subclass_edges` | `Set<(Text, Text)>` — relazioni dirette di sottoclasse |
| `equivalence_pairs` | `Set<(Text, Text)>` — coppie di equivalenza simmetrizzate |
| `disjoint_pairs` | `Set<(Text, Text)>` — coppie di disgiunzione simmetrizzate |

Le coppie di equivalenza e le coppie disgiunte vengono memorizzate
**simmetrizzate**: quando l'utente scrive
`@owl2_disjoint_with([Pizza, IceCream])` su `Salad`, il grafo memorizza sia
`(Salad, Pizza)` sia `(Pizza, Salad)`. Ciò mantiene i walker di chiusura
indipendenti dall'orientamento.

Ogni entità è una Class oppure una Property. L'unione di più attributi è
integrata: quando una singola dichiarazione porta `@owl2_class` *e*
`@owl2_subclass_of` *e* `@owl2_disjoint_with` *e* `@owl2_has_key`, tutti e
quattro confluiscono nello stesso record `Owl2Entity` senza sovrascrivere i
metadati precedenti. Gli attributi di proprietà fondono analogamente i flag
caratteristici da un blocco solo-flag `@owl2_characteristic` in un blocco più
ricco `@owl2_property` sulla stessa `fn`.

### 7.2 Chiusura di sottoclasse {#7-2-subclass-closure}

`subclass_closure()` calcola l'insieme degli antenati **riflessivo-transitivo**
di ogni classe mediante punto fisso iterativo — il reticolo dei possibili
insiemi di antenati è finito (limitato superiormente dal quadrato del numero
di entità), quindi la terminazione è garantita.

Ogni passaggio propaga di un livello in profondità; il punto fisso viene
raggiunto dopo al più `depth(graph)` iterazioni. Per l'ontologia canonica
Pizza (~200 classi, profondità ~5) la chiusura converge in microsecondi.

### 7.3 Rilevamento dei cicli {#7-3-cycle-detection}

Qualsiasi classe C con `C ⊑* C` (transitivamente) è insoddisfacibile in DL.
`detect_cycles` percorre gli archi di sottoclasse e segnala entrambe le metà
di ogni ciclo:

- I cicli diretti su se stessi (`@owl2_subclass_of(self)`) vengono rilevati
  tramite semplice uguaglianza sugli estremi dell'arco.
- I cicli transitivi vengono rilevati tramite la chiusura: se `parent` è
  nella chiusura degli antenati di `child` e `child` è in quella di
  `parent`, entrambi vengono aggiunti all'insieme ciclico.

Sia `child` sia `parent` vengono aggiunti quando si rileva un ciclo
transitivo, così l'utente vede l'intero anello anziché un solo arco. La
lunghezza dell'anello è implicita nella chiusura — ogni membro del ciclo
ottiene lo stesso insieme di chiusura.

### 7.4 Partizione di equivalenza {#7-4-equivalence-partition}

Le equivalenze in OWL 2 sono a coppie; l'oggetto matematico canonico è la
*partizione in classi di equivalenza*. `equivalence_partition` la calcola
tramite union-find:

1. Inizializza `parent[c] = c` per ogni classe menzionata in una coppia di
   equivalenza.
2. Per ciascuna coppia `(a, b)` in `equivalence_pairs`, unisce le due radici.
3. Raggruppa per radice finale; emette i gruppi di dimensione ≥ 2.

L'output è `List<Set<Text>>` — ogni insieme è una classe di equivalenza.
L'esportatore OWL 2 FS a valle usa questa proiezione per emettere
esattamente un assioma `EquivalentClasses(...)` per partizione, invece di un
arco ridondante a coppie per ciascuna dichiarazione.

### 7.5 Rilevamento dei conflitti disgiunzione/sottoclasse {#7-5-disjoint-subclass-conflict-detection}

L'inconsistenza DL canonica: una classe C dichiarata *disgiunta da* D E C è
anche una *sottoclasse di* D (direttamente o transitivamente). Un'ontologia
simile non ha alcun modello.

`detect_disjoint_violations` restituisce ogni coppia irregolare — emergono
sia le forme di disgiunzione con se stessa sia i conflitti di sottoclasse.
Vengono controllate entrambe le direzioni (la disgiunzione è simmetrica); ogni
violazione viene segnalata esattamente una volta.

### 7.6 Politica sull'inconsistenza {#7-6-inconsistency-policy}

`audit --owl2-classify` propaga cicli e violazioni di disgiunzione come
**codice di uscita diverso da zero**. La CLI è rigorosa: qualsiasi
inconsistenza fa fallire la build. Le dashboard CI che consumano l'output
JSON vedono gli stessi array `cycles[]` e `disjoint_violations[]`, così le
dashboard possono respingere le PR che introducono difetti ontologici senza
dover rieseguire autonomamente l'audit.

---

## 8. Esportazione in OWL 2 Functional-Syntax — `verum export --to owl2-fs` {#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs}

`verum export --to owl2-fs` percorre lo stesso `Owl2Graph` condiviso con
l'audit ([§7](#7-graph-audit-semantics-verum-audit-owl2-classify)) ed emette
un file `.ofn` compatibile con Pellet / HermiT / Protégé / FaCT++ / ELK /
Konclude secondo la W3C OWL 2 Functional-Style Syntax Recommendation (Second
Edition, 11 December 2012).

### 8.1 Struttura dell'output {#8-1-output-structure}

```text
# Exported by `verum export --to owl2-fs`.
# OWL 2 Functional-Style Syntax — round-trips through Pellet, HermiT,
# Protégé, FaCT++, ELK, Konclude. Sorted output for byte-deterministic
# CI diffs.

Prefix(:=<http://verum-lang.org/ontology/<package-name>#>)
Prefix(owl:=<http://www.w3.org/2002/07/owl#>)
Prefix(rdf:=<http://www.w3.org/1999/02/22-rdf-syntax-ns#>)
Prefix(rdfs:=<http://www.w3.org/2000/01/rdf-schema#>)
Prefix(xsd:=<http://www.w3.org/2001/XMLSchema#>)

Ontology(<http://verum-lang.org/ontology/<package-name>>
  Declaration(Class(:Animal))
  Declaration(Class(:Mammal))
  Declaration(ObjectProperty(:knows))
  …
  SubClassOf(:Mammal :Animal)
  EquivalentClasses(:HumanBeing :Person2)
  DisjointClasses(:Mammal :Mineral)
  HasKey(:Citizen (:ssn :dob) ())
  ObjectPropertyDomain(:knows :Person)
  ObjectPropertyRange(:knows :Person)
  TransitiveObjectProperty(:knows)
  SymmetricObjectProperty(:knows)
  InverseObjectProperties(:knows :knownBy)
  …
)
```

L'IRI di base deriva dal campo `name = "..."` in `Verum.toml`
(tipicamente sotto `[cog]`, ripiegando su `"verum-export"`) —
`http://verum-lang.org/ontology/<cog-name>`. Una dichiarazione di prefisso
`:` mappa il namespace locale su quella base IRI, in modo che tutti i
riferimenti a nomi locali nel corpo (`:Animal`, `:knows`) si risolvano
correttamente senza ripetere l'IRI per ogni assioma.

### 8.2 Determinismo al byte {#8-2-byte-determinism}

Ogni collezione che contribuisce al corpo è ordinata alfabeticamente. Lo
stesso progetto produce gli stessi byte tra esecuzioni, file system e
piattaforme — rendendo l'esportazione un artefatto adatto alla CI. Per
impostazione predefinita `verum export --to owl2-fs` scrive in
`certificates/owl2-fs/export.ofn`; passa `-o <PATH>` per selezionare un
percorso di file esplicito:

```bash
verum export --to owl2-fs -o old.ofn
# ... modifica le dichiarazioni dell'ontologia ...
verum export --to owl2-fs -o new.ofn
diff old.ofn new.ofn
```

Ciò produce un diff minimale che evidenzia esattamente la modifica dell'utente.

Merita una nota il passo di de-simmetrizzazione nell'emissione di
`DisjointClasses`: il grafo memorizza simmetricamente sia `(Pizza, IceCream)`
sia `(IceCream, Pizza)`; l'esportatore conserva soltanto l'ordinamento
lessicografico minimo (`(IceCream, Pizza)` poiché `IceCream < Pizza`), così
l'output contiene esattamente un assioma `DisjointClasses(...)` per coppia
dichiarata, non due.

### 8.3 Mappatura per attributo {#8-3-per-attribute-mapping}

| Attributo Verum | Assioma OWL 2 FS |
|---|---|
| `@owl2_class` | `Declaration(Class(:Name))` |
| `@owl2_property(...)` | `Declaration(ObjectProperty(:Name))` + `ObjectPropertyDomain` + `ObjectPropertyRange` + assioma per flag |
| `@owl2_subclass_of(C)` | `SubClassOf(:Self :C)` |
| `@owl2_equivalent_class(...)` | `EquivalentClasses(...)` per partizione |
| `@owl2_disjoint_with([...])` | `DisjointClasses(...)` per coppia, in ordine lessicografico minimo |
| `@owl2_characteristic(F)` | `<F>ObjectProperty(:Name)` per flag |
| `@owl2_has_key(p, ...)` | `HasKey(:Self (:p1 :p2 ...) ())` |

I flag caratteristici mappano direttamente sui rispettivi nomi canonici
degli assiomi W3C: `Symmetric` → `SymmetricObjectProperty`,
`Transitive` → `TransitiveObjectProperty`, `Functional` →
`FunctionalObjectProperty`, ecc. (sette in totale secondo la Tabella 6 di
Shkotin).

### 8.4 Round-trip con strumenti esterni {#8-4-round-trip-with-external-tools}

La coppia `verum export --to owl2-fs` / `verum import --from owl2-fs <file.ofn>`
effettua un round-trip attraverso ogni principale ragionatore OWL 2. Il
contratto per l'identità di round-trip: un file `foaf.owl` compatibile con
Pellet importato tramite `verum import` e riesportato tramite `verum export`
produce un output identico al byte rispetto all'input. `verum audit --round-trip`
esegue l'audit dei marcatori di round-trip a livello di corpus insieme ai
controlli di esportazione/importazione OWL 2 del progetto.

---

## 9. Flusso di lavoro CLI {#9-cli-workflow}

```bash
verum audit --framework-axioms                        # Impronta OWL 2 (sotto owl2_fs)
verum audit --coord                                    # Proiezione delle coordinate MSFS
verum audit --owl2-classify                            # Classificazione consapevole del grafo (§7)
verum audit --hygiene                                  # Igiene di articolazione
verum audit --epsilon                                  # Distribuzione ε attica (incl. ε_classify)
verum audit --hygiene-strict                           # Igiene di binding (CI)
verum verify --mode proof                              # Sussunzione / classificazione
verum export --to owl2-fs                              # Emettitore OWL 2 FS (§8)
verum import --from owl2-fs ontology.ofn               # Importatore OWL 2 FS
```

`verum audit --epsilon` riconosce `ε_classify` come l'ottava primitiva attica
— una funzione decorata con `@enact(epsilon: "ε_classify")` viene
classificata come lavoro di classificazione ontologica e compare nel proprio
bucket della distribuzione ε. Consulta
[Stdlib duale OC/DC](actic-dual.md#2-the-eight-ε-primitives) per la tabella
completa delle primitive.

`verum audit --coord` proietta ogni teorema `owl2_fs` sulla sua coordinata
MSFS `(owl2_fs, ν=1, τ=intensional)` — il frammento decidibile SROIQ DL.
Consulta [Coordinata MSFS](msfs-coord.md) per l'aritmetica completa del
reticolo.

---

## 10. Composizione cross-framework {#10-cross-framework-composition}

Un ponte canonico `owl2_fs → lurie_htt` trasporta i fatti OWL 2 nel mondo
∞-topos / categoriale tramite la famiglia di assiomi `@framework_translate`:

| Operatore OWL 2 | Immagine HTT |
|---|---|
| Class | Prefascio sulla categoria discreta degli individui (HTT 1.2.1) |
| ObjectProperty | Funtore tra prefasci di classe |
| SubClassOf | Monomorfismo nel topos di prefasci |
| EquivalentClasses | Isomorfismo |
| ObjectPropertyChain | Composizione di funtori |
| HasKey | Condizione di prefascio rappresentabile (HTT 5.1) |

Lo stesso schema di ponte si estende al resto del six-pack fondazionale
standard (`baez_dolan`, `schreiber_dcct`, `connes_reconstruction`,
`petz_classification`) — ciascun nuovo ponte contribuisce i propri assiomi
`@framework_translate` e un corpus OWL 2 diventa interpretabile nel framework
di destinazione.

### Accoppiamento di Morita — `MORITA_PAIR_OWL2_HTT` {#morita-pairing-moritapairowl2htt}

Il ponte in avanti `owl2_to_htt.vr` è accoppiato a `htt_to_owl2.vr` (31
marcatori in ciascuna direzione). La coppia è registrata come
`MORITA_PAIR_OWL2_HTT` in `core/theory_interop/bridges/mod.vr` e consumata
dall'**unico assioma unificato** `bridge_round_trip_property` che sostiene
ogni coppia di Morita distribuita da Verum. Non esiste un classificatore di
fedeltà per singolo ponte né un modulo di round-trip per singolo ponte:
l'enum canonico `TranslationVerdict` di `core.theory_interop.coord`
(`Morita | Strong | Moderate | Weak | Untranslatable`) classifica in modo
uniforme ogni coppia di ponti. Aggiungere una nuova coppia di Morita richiede
una voce in `registered_morita_pairs()` più i due file direzionali dei
marcatori di traduzione — nessun codice boilerplate.

---

## 11. Garanzie operative {#11-operational-guarantees}

Lo stack OWL 2 fornisce i seguenti contratti osservabili:

1. **Esportazione deterministica canonica.** `verum export --to owl2-fs`
   emette OWL 2 Functional-Style Syntax ordinata e deterministica al byte
   con commenti di intestazione Verum,
   `Prefix(:=<http://verum-lang.org/ontology/<name>#>)`, dichiarazioni
   `ObjectProperty` e assiomi normalizzati `HasKey(:C (:p) ())`
   (normalizzando i file OWL esterni anziché riprodurre byte per byte file
   di input arbitrari).
2. **Controlli di classificazione a livello di grafo.**
   `verum audit --owl2-classify` calcola la chiusura riflessiva-transitiva
   `SubClassOf`, le partizioni di equivalenza (union-find), il rilevamento
   dei cicli di sottoclasse e il rilevamento delle inconsistenze
   disgiunzione/sottoclasse direttamente su `Owl2Graph` (è un classificatore
   rapido su grafo anziché un ragionatore DL/EL completo come HermiT per
   espressioni di classe complesse o catene di ruoli).
3. **Completezza della cronaca di audit.**
   `verum audit --framework-axioms` (con `--format json` per il filtraggio
   automatico su `owl2_fs`) enumera ogni operatore OWL 2 utilizzato con la
   relativa citazione a tabella/riga di Shkotin 2019. (`verum audit --round-trip`
   esegue separatamente l'audit delle citazioni di dualità AC/OC di Diakrisis
   anziché dell'esportazione/importazione OWL 2.)
4. **Non interferenza cross-framework.** Un corpus Verum che mescola teoremi
   `@framework(lurie_htt, …)` e ontologie `@framework(owl2_fs, …)` compila e
   verifica in modo pulito.
5. **Traduzione cross-teoria.**
   `core.theory_interop.translate(&owl2_ontology, &lurie_htt_target, &partial_map)`
   (3 argomenti: sorgente, destinazione e mappatura parziale esplicita
   `List<(Int, Int)>`) produce `Maybe<TranslationResult>`.

---

## 12. Letture di approfondimento {#12-further-reading}

- [Assiomi di framework](framework-axioms.md) — il sistema
  `@framework(name, citation)` che produce il confine fidato abitato da
  OWL 2.
- [Coordinata MSFS](msfs-coord.md) — la proiezione sul reticolo che posiziona
  OWL 2 a `ν=1, τ=intensional`.
- [Igiene di articolazione](articulation-hygiene.md) — l'igiene di superficie
  che interagisce con le espressioni di classe autoreferenziali di OWL 2.
- [Kernel fidato](trusted-kernel.md) — le regole del kernel (`K-FwAx`,
  `K-Refine`) che consumano gli assiomi OWL 2.
- Shkotin 2019 *DS2HOL-1: OWL 2 Functional Style operators from HOL point of
  view* — il ponte formale tra OWL 2 Direct Semantics e Higher-Order Logic
  seguito dalla codifica di questo modulo.
- W3C OWL 2 Direct Semantics (Second Edition) Recommendation, 11 December
  2012. <https://www.w3.org/TR/owl2-semantics/>
- W3C OWL 2 Functional-Style Syntax (Second Edition) Recommendation.
  <https://www.w3.org/TR/owl2-syntax/>
- W3C OWL 2 Primer (Second Edition).
  <https://www.w3.org/TR/owl2-primer/>
