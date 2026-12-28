---
sidebar_position: 19
title: "Libreria standard duale OC / DC (Actic)"
description: "Documentazione di Verum: libreria standard duale OC / DC (Actic)."
locale: "it"
canonicalId: "verification/actic-dual"
canonicalSha256: "07849019cb695f89"
slug: "/it/docs/verification/actic-dual"
---

# Centrato sugli oggetti vs centrato sulle dipendenze — la libreria standard duale {#object-centric-vs-dependency-centric-the-dual-stdlib}

> Secondo Diakrisis 108.T (dualità di Morita AC/OC), ogni articolazione
> α possiede un'attuazione canonica ε(α). Verum fornisce il duale come
> livello di libreria standard di prima classe: `core.math.*` (OC, articolazioni) e
> `core.action.*` (DC, attuazioni). L'aggiunzione α ⊣ ε è
> realizzata dalla coppia `epsilon` / `alpha_of`, con l'identità
> di unità imposta dal kernel e l'identità di counit
> testimoniata fino alla canonicalizzazione di gauge.

---

## 1. La dualità, in breve {#1-the-duality-briefly}

Una **teoria matematica** può essere presentata in due modi
complementari:

- **Centrato sugli oggetti (OC)** — ciò che *esiste*: gli oggetti, i morfismi,
  gli assiomi, l'universo del discorso.
- **Centrato sulle dipendenze (DC)** — ciò che *viene fatto*: le pratiche,
  i passi compiuti da un agente, la traccia operativa di una derivazione.

Gli assistenti alla dimostrazione classici (Coq, Lean, Agda, F\*, …) forniscono il lato
OC: teoremi, tipi, tattiche. Il lato DC — la traccia di quale
primitiva ε (math, compute, observe, prove, decide, translate,
construct) sia stata attivata per quale articolazione — è lasciato
all'utente / IDE / tooling. Diakrisis 108.T (il teorema di dualità di Morita
AC/OC) dimostra che i due lati sono categorialmente equivalenti:
ogni articolazione auto-induce un'attuazione canonica e ogni
attuazione porta con sé un'articolazione unica.

Verum è il primo assistente alla dimostrazione a fornire **entrambe** le metà della
dualità come libreria standard. Il lato DC abilita:

- Audit delle coordinate ε per singola funzione (`verum audit --epsilon`).
- Proiezione delle coordinate MSFS `(Framework, ν, τ)` per singolo teorema.
- Ragionamento composizionale su *quale* primitiva ε sia stata attivata
  a quale passo di una catena — una granularità indisponibile nei
  sistemi puramente OC.

---

## 2. Le otto primitive ε {#2-the-eight-ε-primitives}

`core.action.primitives` fornisce sette atti primitivi canonici di Diakrisis
più l'estensione di catalogo `ε_classify` per la classificazione ontologica
e i controlli di sussunzione. Tutte e otto sono foglie del
duale Actic:

| Primitiva | Nome superficiale | Intento Diakrisis |
|---|---|---|
| `EpsilonMath` | `ε_math` | Ragionamento matematico puro (intuizionistico, proposizioni-come-tipi). |
| `EpsilonCompute` | `ε_compute` | Valutazione di funzioni computabili totali. |
| `EpsilonObserve` | `ε_observe` | Osservazione in sola lettura di uno stato esterno. |
| `EpsilonProve` | `ε_prove` | Produzione di un testimone di prova tramite tattica / riverifica del kernel. |
| `EpsilonDecide` | `ε_decide` | Diramazione su un predicato decidibile. |
| `EpsilonTranslate` | `ε_translate` | Traduzione di articolazioni tra framework (estensione di Kan). |
| `EpsilonConstruct` | `ε_construct` | Dimostrazione costruttiva di esistenza che produce un testimone. |
| `EpsilonClassify` | `ε_classify` | Classificazione ontologica / sussunzione / controllo d'istanza (l'estensione per la superficie di verifica). |

I predicati classificatori (`is_observational`, `is_constructive`,
`is_proof_producing`, `is_decision_point`, `is_translation`,
`is_classification`) elevano ciascuna primitiva a un `Bool` così che il codice utente possa
eseguire pattern matching sul *tipo* di ε senza enumerare tutti gli otto casi.

```verum
mount core.action.primitives.{
    EpsilonProve,
    EpsilonObserve,
    EpsilonMath,
    primitive_as_text,
    is_proof_producing,
    is_observational,
    is_constructive,
};

fn check_primitives() {
    assert(primitive_as_text(EpsilonProve) == "ε_prove");
    assert(is_proof_producing(EpsilonProve));
    assert(is_observational(EpsilonObserve));
    assert(is_constructive(EpsilonMath));
}
```

---

## 3. Il tipo Articulation {#3-the-articulation-type}

`core.action.articulation` fornisce la proiezione sintattica di un'Articulation
— un tipo record piatto che contiene il nome del framework,
la citazione e la discendenza:

```verum
@derive(Clone)
public type Articulation is {
    framework: Text,
    citation:  Text,
    lineage:   Text,
};
```

L'elemento neutro `raw_actic_articulation()` è utilizzato dalle
attuazioni elevate direttamente da una nuda primitiva ε — cattura
«questo è Diakrisis Actic §1 (primitiva canonica), nessun fondamento specifico
ancora scelto». `primitive_articulation(p)` produce l'articolazione Actic
per singola primitiva; `articulation_eq(a, b)` è
l'uguaglianza strutturale.

Questa è una proiezione *sintattica* della nozione 2-categoriale di Diakrisis:
una vera Articulation è un oggetto di `⟨⟨·⟩⟩` (il
2-stack classificante `𝔐` dei fondamenti ricchi, MSFS). Il record piatto
è sufficiente per l'aritmetica a livello di libreria standard; la struttura
2-categoriale completa risiede in [`core.theory_interop`](msfs-coord.md).

---

## 4. Attuazioni {#4-enactments}

`core.action.enactments` fornisce il tipo Enactment — una sequenza di
primitive ε più un rango di attivazione di modalità A, associata
all'Articulation che attua:

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### 4.1 Costruttori e operazioni elementari {#4-1-constructors-and-elementary-operations}

| Operazione | Alias canonico Diakrisis | Semantica |
|---|---|---|
| `primitive_enact(p)` | — | Eleva una primitiva ε in un `Enactment` con `articulation = primitive_articulation(p)`. |
| `identity_enact()` | — | Attuazione vuota; rango di attivazione 0; `articulation = raw_actic_articulation()`. |
| `compose(a, b)` | `enact_then(a, b)` | Composizione sequenziale `a then b`. Le liste di passi si concatenano; rango di attivazione = max; l'articolazione assorbe (raw si assorbe in non-raw; una discordanza tra non-raw ricade su raw per segnalare un conflitto di gauge). |
| `enact_par(a, b)` | — | Composizione parallela `a ‖ b`. Al livello di libreria standard osservazionalmente identica a `compose`; mantenuta come superficie pubblica separata affinché un futuro parallelismo in stile CCS possa specializzarla senza rompere i siti di chiamata. |
| `activation(e)` | `activate(e)` | Modalità A applicata una volta; incrementa `activation_rank` di 1. |
| `activation_iterate(e, n)` | `activate_n(e, n)` | Iterazione limitata della modalità A per un `n` finito. |
| `is_autopoietic(e)` | — | Predicato: `activation_rank ≥ AUTOPOIETIC_THRESHOLD = 64`. |
| `autopoiesis(e)` | — | Operazione di chiusura: `canonicalise(e)` se autopoietico, altrimenti `e` invariato. |

Sia i nomi canonici Diakrisis (`enact_then`, `enact_par`,
`activate`, `activate_n`, `autopoiesis`) sia i nomi storici Verum
(`compose`, `activation`, `activation_iterate`, `is_autopoietic`)
sono pubblici e stabili; il codice utente può scegliere indifferentemente.

### 4.2 L'aggiunzione α ⊣ ε {#4-2-the-α-ε-adjunction}

```verum
public fn epsilon(alpha: Articulation) -> Enactment {
    Enactment {
        name:            "ε(".concat(articulation_as_text(alpha.clone())).concat(")"),
        steps:           List.new(),
        activation_rank: 0,
        articulation:    alpha,
    }
}

public fn alpha_of(e: Enactment) -> Articulation {
    e.articulation
}

public fn is_adjoint(alpha: Articulation, e: Enactment) -> Bool {
    articulation_eq(alpha, alpha_of(e))
}
```

L'aggiunzione `α ⊣ ε` è realizzata a livello dei *dati fondamentali*:

- **Identità di unità** `η_α : α ≡ alpha_of(epsilon(α))` è **definizionale**
  — il kernel emette un'uguaglianza dopo la canonicalizzazione. La regola
  di tipizzazione `K-Adj-Unit` conferisce questo stato:

  ```
    Γ ⊢ α : Articulation
    ─────────────────────────────────────── (K-Adj-Unit)
    Γ ⊢ alpha_of(epsilon(α)) ≡ α
  ```

- **Identità di counit** `ε_e : epsilon(alpha_of(e)) ↦ canonicalise(e)`
  è una **2-cella lasca propria** per un `e` generico — `epsilon(alpha_of(e))`
  è l'auto-attuazione sintattica dell'articolazione di `e`, priva di
  passi; un `e` generico possiede passi propri. I due sono
  *gauge-equivalenti* se e solo se `e` è gauge-equivalente al proprio
  corrispettivo sintattico (deciso da `gauge_equivalent`). Quando concordano:

  ```
    Γ ⊢ e : Enactment    gauge_equivalent(epsilon(alpha_of(e)), e)
    ─────────────────────────────────────────────────────────────── (K-Adj-Counit)
    Γ ⊢ canonicalise(epsilon(alpha_of(e))) ≡ canonicalise(e)
  ```

Diakrisis 108.T enuncia la dualità come un'equivalenza (∞, ∞)-categoriale
stretta; la realizzazione nella libreria standard di Verum è fedele nella direzione
dell'unità (uguaglianza stretta) e lasca nella direzione della counit (equivalenza
di gauge). La counit lasca è esattamente ciò che uno strato dati di libreria standard può
testimoniare senza uscire dai tipi del primo ordine — rafforzarla alla
forma stretta richiederebbe un apparato di 2-funtori a livello di kernel, da cui
questo strato resta deliberatamente escluso.

### 4.3 Canonicalizzazione di gauge {#4-3-gauge-canonicalisation}

`core.action.gauge` fornisce la canonicalizzazione che decide quali
attuazioni sono «le stesse a meno di gauge»:

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
```

`canonicalise` comprime sequenze adiacenti di osservazioni (idempotenza di
`ε_observe ∘ ε_observe = ε_observe`), preserva `activation_rank` quando
`steps` non è vuoto (reimpostando `activation_rank = 0` quando `steps` è
vuoto) e preserva l'articolazione. `gauge_equivalent` decide
l'equivalenza riducendo entrambi i lati alla forma canonica.

### 4.4 Audit ε {#4-4-ε-audit}

`core.action.verify` fornisce l'audit ε operativo:

```verum
public type AuditVerdict is
    Consistent | TooWeak | TooStrong | GaugeMismatch;

public fn verify_epsilon(declared: Primitive, observed: Enactment) -> AuditVerdict;

public type ConsistencyReport is {
    epsilon: Text,
    declared_count: Int,
    consistent_count: Int,
    divergent_count: Int,
};

public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport;
```

`verify_epsilon` verifica se la coordinata ε *dichiarata*
(ciò che l'utente ha contrassegnato con `@enact(epsilon = "ε_prove")`) sia
coerente con l'attuazione *osservata* (la catena effettiva di
primitive eseguite). Ad esempio, dichiarare `ε_prove` senza mai
produrre un testimone di prova restituisce `TooStrong`; dichiarare
`ε_observe` eseguendo una primitiva costruttiva restituisce
`TooWeak`. L'audit è collegato alla CLI tramite `verum audit --epsilon`.

---

## 5. L'annotazione `@enact` {#5-the-enact-annotation}

```verum
@enact(epsilon: "ε_prove")
public fn prove_yoneda() -> Proven<Yoneda> using [Theorem];

@enact(epsilon: "ε_observe")
public fn read_state() -> State using [Database];

@enact("ε_construct")
public fn build_witness() -> Witness;
```

Tre forme superficiali equivalenti:

| Forma | Abbassamento |
|---|---|
| `@enact(epsilon: "...")` | argomento con nome e due punti ⇒ `Binary { op: Assign, left: Path("epsilon"), right: Literal }` |
| `@enact(epsilon: "...")` | argomento con nome e uguale ⇒ stessa forma `Binary` di assegnazione |
| `@enact("...")` | posizionale ⇒ semplice letterale stringa |

Il parser `EnactAttr::from_attribute` accetta tutte e tre le forme.
La canonicalizzazione accetta sia gli otto nomi di primitive (mappando le
forme di ripiego ASCII come `epsilon_prove` ed `epsilon_decide` su `ε_prove`,
`ε_decide`, …) sia le coordinate ordinali in forma normale di Cantor (`"0"`,
`"ω"`, `"ω+k"`, `"ω·n+k"`, `"ω²"`, `"Ω"`, oltre alle grafie ASCII come
`"omega"` e `"omega^2"`).

`verum audit --epsilon` (facoltativamente con `--format json`) percorre il
progetto radicato in `verum.toml` e stampa la distribuzione ε: quante
dichiarazioni risiedono in ciascun bucket ε. I marcatori malformati (primitiva
o ordinale sconosciuto, argomento mancante) vengono segnalati insieme alla lista delle
primitive canoniche per suggerire la correzione.

---

## 6. Verifica incrociata rispetto alla specifica Diakrisis {#6-cross-checking-against-the-diakrisis-specification}

La specifica Diakrisis dello strato DC è strutturata in sei
capitoli: primitiva duale di base (Cap. 02), le sette operazioni
canoniche (Cap. 03–05), i teoremi del lato Actic (Cap. 06), l'argomento
di correttezza (Cap. 07–08) e una mappatura verso la libreria standard di Verum (Cap. 09).
L'implementazione di Verum corrisponde parola per parola alla mappatura del Cap. 09 per le
sette primitive e i nomi delle operazioni canoniche; diverge in
tre punti:

| Aspetto | Abbozzo Diakrisis | Implementazione Verum |
|---|---|---|
| `activate_n(e, n: Ordinal)` | `n` è un ordinale transfinito | `n` è un `Int` finito |
| Semantica di `enact_par` | «vera composizione parallela» (in stile CCS) | osservazionalmente identica a `compose` (sequenziale) — stessa traccia osservabile, nessuno strato di scheduling CCS |
| Identità di counit α ⊣ ε | equivalenza (∞, ∞)-categoriale stretta secondo 108.T | 2-cella lasca fino alla canonicalizzazione di gauge |

Queste divergenze rappresentano una stratificazione intenzionale: lo strato della libreria standard
fornisce quanta più dualità possa essere testimoniata in tipi del primo ordine
e aritmetica finita, mentre lo strato del kernel ospita
l'apparato per le forme strette / transfinite.

---

## 7. Esempio svolto — l'attuazione `prove_yoneda` {#7-worked-example-the-proveyoneda-enactment}

```verum
mount core.action.primitives.{EpsilonObserve, EpsilonMath, EpsilonProve};
mount core.action.articulation.{Articulation, articulation_new};
mount core.action.enactments.{Enactment, compose, primitive_enact, epsilon, is_adjoint};
mount core.action.verify.{verify_epsilon, verdict_as_text, Consistent};

fn main() {
    let alpha: Articulation = articulation_new(
        "lurie_htt",
        "Lurie 2009 — HTT 6.2.2.7",
        "yoneda_embedding_fully_faithful",
    );

    // Costruisce un'attuazione che produce una prova sull'articolazione Lurie HTT.
    let e: Enactment = compose(
        primitive_enact(EpsilonObserve),    // osserva il diagramma
        compose(
            primitive_enact(EpsilonMath),   // passo di ragionamento matematico
            primitive_enact(EpsilonProve),  // produce il testimone
        ),
    );

    // alpha_of restituisce "actic.raw" perché la catena è stata costruita da
    // primitive grezze — per associare l'articolazione Lurie HTT, comporre con
    // epsilon(alpha):
    let attached: Enactment = compose(epsilon(alpha.clone()), e);

    // Unità dell'aggiunzione: alpha_of restituisce invariata l'articolazione.
    assert(is_adjoint(alpha.clone(), attached.clone()));

    // Audit ε: il valore dichiarato ε_prove deve corrispondere alla catena osservata.
    match verify_epsilon(EpsilonProve, attached) {
        Consistent => print("ok"),
        other      => panic(verdict_as_text(other)),
    }
}
```

L'esempio illustra i tre livelli operativi:

1. **Composizione di primitive** — concatenamento sequenziale `then` delle
   primitive ε.
2. **Associazione dell'articolazione** — `compose(epsilon(α), e)` eleva una
   catena grezza a una catena associata a uno specifico fondamento ricco.
3. **Audit** — `verify_epsilon` decide se l'intento dichiarato
   (`ε_prove`) sia coerente con la catena osservata.

---

## 8. Dove cercare nella libreria standard {#8-where-to-look-in-the-standard-library}

| Superficie | Sorgente |
|---------|--------|
| Scheletro di `core.action.*` — tipi, costruttori, attraversamento | `core/action/` |
| Articulation + coppia α ⊣ ε (`epsilon`, `alpha_of`) | `core/action/articulation.vr`, `core/action/enactments.vr` |
| Attributo `@enact` e `verum audit --epsilon` | modulo `audit` |
| `core.theory_interop` Yoneda / Kan / discesa — vedere anche [Coordinata MSFS](msfs-coord.md) | `core/theory_interop/` |
| Alias canonici Diakrisis (`enact_then`, `enact_par`, `activate`, `activate_n`, `autopoiesis`) | `core/action/enactments.vr` |

---

## 9. Letture ulteriori {#9-further-reading}

- [Coerenza operativa](coherence.md) — `core/verify/coherence.vr`:
  il protocollo portatore `CoherenceCert` che rende operativa la dualità
  AC/OC al livello della strategia `@verify(coherent)`. Fornisce il
  testimone bidirezionale α-cert ⟺ ε-cert utilizzato da
  `verum audit --coherent`.
- [Audit di coerenza delle coordinate + correttezza dei framework](coord-consistency-audit.md)
  — attraversatori di audit che verificano in modo incrociato le citazioni di Articulation al
  momento dell'audit del corpus.
- [Coordinata MSFS](msfs-coord.md) — `core.theory_interop` e la
  proiezione su reticolo `(Framework, ν, τ)` che utilizza le Articulation.
- [Igiene dell'articolazione](articulation-hygiene.md) — il controllo
  di igiene superficiale che si affianca alla libreria standard OC/DC a livello di tipi.
- [Assiomi di framework](framework-axioms.md) — come gli assiomi `@framework(name,
  citation)` installano le Articulation nel kernel.

## Superficie implementativa — moduli del kernel {#implementation-surface-kernel-modules}

Il sistema bidirezionale α/ε risiede in tre moduli del kernel
(vedere [mappa dei moduli del kernel](./kernel-module-map.md) per la disposizione
completa della fiducia):

| Modulo | Ruolo |
|--------|------|
| `verum_kernel::eps_mu` | Meccanismo di coerenza in stile ε-μ; fornisce i predicati `check_eps_mu_coherence` (strettamente fail-closed), `check_eps_mu_coherence_with_witness` e `check_eps_mu_coherence_v3_final` (con registrazione dell'audit) invocati dalle strategie `@verify(coherent_*)`. |
| `verum_kernel::diakrisis_bridge` | Confine fidato per il `canonicalize` universale di K-Round-Trip. Ciascuna ammissione `BridgeId` nomina uno specifico risultato del preprint Diakrisis (paragrafo + numero di teorema) — ad es. `BridgeId::ConfluenceOfModalRewrite` cita il Teorema 16.10 di Diakrisis. Quando il preprint si risolve e il risultato approda come algoritmo strutturale, la corrispondente ammissione viene rimossa e i siti di chiamata vengono riverificati rispetto al lemma ora derivabile. |
| `verum_kernel::adjoint_functor` | Coppie aggiunte L ⊣ R — l'infrastruttura categoriale che la coppia α ⊣ ε istanzia. |

Il gate `verum audit --bridge-admits` enumera ogni ammissione
`BridgeId` attiva (`verum_kernel::round_trip::enumerate_bridge_admits`),
esponendo il manifesto degli IOU per ogni rilascio così che gli utenti
possano seguire quali risultati del preprint Diakrisis siano ancora ammessi
rispetto a quelli scaricati. Separatamente,
`verum audit --bridge-discharge` attraversa i siti di chiamata
`apply kernel_*_strict(args)` e riesegue le chiamate con argomenti letterali tramite
`verum_kernel::dispatch_intrinsic`. Vedere
[Protocollo di audit](../architecture-types/audit-protocol.md).

- Diakrisis Cap. 12-actic — la specifica a monte implementata da questo
  strato. Capitoli chiave: Cap. 02 (la primitiva AC e la lista
  delle primitive ε), Cap. 04 (il teorema di dualità 108.T), Cap. 09
  (la prescrizione di mappatura nella libreria standard Verum seguita da questo modulo
  parola per parola).
