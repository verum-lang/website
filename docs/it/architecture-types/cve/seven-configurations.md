---
sidebar_position: 3
title: "CVE — sette configurazioni"
description: "La tavola di verità sugli assi C/V/E che produce esattamente i sette simboli canonici CVE. Perché nessun'altra cella corrisponde a uno stato stabile."
slug: "/it/docs/architecture-types/cve/seven-configurations"
locale: "it"
canonicalId: "architecture-types/cve/seven-configurations"
canonicalSha256: "d031fc76c6d717e2"
---

# CVE — sette configurazioni {#cve-seven-configurations}

## Auto-applicazione CVE del documento {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "C/V/E truth-table specification + deciding rule + universal-removal predicate",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[T]` Teorema della chiusura a sette celle — lo spazio
di configurazione a 27 celle $\mathcal{M}^3$, dove
$\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$, collassa
sotto la mappa di migrazione nelle configurazioni produttive del §1
(sei glifi produttivi, più il meta-stato `[✗]` Ritrattato al di fuori
di $\mathcal{M}^3$). Testimone costruttivo: il §9 seguente enumera
tutte le 27 celle con i rispettivi bersagli espliciti di migrazione.
Verificatore: il pin trasversale `pin_seven_configurations_closure_exhaustive`
in `crates/verum_kernel/tests/k_arch_v_alignment.rs` riesegue
l'analisi per casi al momento dei test. Eseguibile: la funzione
testimone `seven_configurations_closure_witness(c, v, e)` in
`core/architecture/types.vr` (rispecchiata in
`crates/verum_kernel/src/arch.rs`) restituisce il glifo produttivo
canonico per qualsiasi cella in ingresso.

I tre assi C / V / E assumono ciascuno tre valori (presente /
parziale-o-condizionale / assente), generando uno spazio di 27 celle.
Di queste 27 celle, solo **sette sono produttive** nella pratica —
le restanti risultano incoerenti (un'asserzione verificabile priva di
costruttore è degenere) oppure instabili (un'asserzione eseguibile
priva di costruttore è operativamente uno stub).

Le sette celle produttive costituiscono le sette configurazioni
canoniche CVE. Questa pagina espone la semantica della tavola di
verità, mostra perché le celle non produttive vengono filtrate e
fornisce un esempio svolto per ciascuna cella produttiva.

## 1. Le sette configurazioni produttive {#1-the-seven-productive-configurations}

| # | C | V | E | Glifo | Stato |
|---|---|---|---|---|---|
| 1 | presente | presente | presente | `[T]` | Teorema |
| 2 | presente | banale | presente | `[D]` | Definizione |
| 3 | condizionale | condizionale | condizionale | `[C]` | Condizionale |
| 4 | presente | esterna | presente | `[P]` | Postulato |
| 5 | parziale | assente | assente | `[H]` | Ipotesi |
| 6 | assente | assente | assente | `[I]` | Interpretazione |
| 7 | n/d | n/d | n/d | `[✗]` | Ritrattato |

Ciascuna cella produttiva risponde a una distinta *domanda ingegneristica*.

## 2. Cella 1 — C∧V∧E = `[T]` Teorema {#2-cell-1-c-v-e-t-theorem}

**Domanda:** *questo artefatto è portante (load-bearing)?*

Un Teorema `[T]` rappresenta lo stato più forte possibile. Tutti e
tre gli assi sono positivi: esiste un costruttore, esiste un controllo
e l'artefatto si riduce a codice eseguibile. Gli artefatti di classe
Teorema possono essere citati da qualsiasi contesto ed estratti verso
qualsiasi target.

**Esempio svolto:** un'implementazione `@verify(certified)`
dell'inversione in-place o funzionale di `List<T>` (come `List.reverse`
abbinata a contratti `ensures` che dimostrano la conservazione della
lunghezza e l'inversione dell'ordine degli elementi) che compila in un
binario AOT eseguibile conforme a entrambe le proprietà.

## 3. Cella 2 — C∧trivial(V)∧E = `[D]` Definizione {#3-cell-2-c-trivial-v-e-d-definition}

**Domanda:** *si tratta di un confine o di un teorema?*

Una Definizione `[D]` stabilisce un confine per stipulazione. Non vi è
alcun teorema da dimostrare (l'asse V è *banale* — l'artefatto è il
proprio controllo). Il costruttore è presente (la definizione stessa).
L'asse E è presente in senso banale (le definizioni si riducono a se
stesse).

**Esempio svolto:** `type Probability is Float { 0.0 <= self &&
self <= 1.0 };`. Il tipo di raffinamento stabilisce il confine; a questo
livello non viene asserito alcun teorema.

La cella «banale» sull'asse V è ciò che distingue le definizioni dai
teoremi. Il verificatore di una definizione è «la definizione
corrisponde alla propria forma dichiarata» — una tautologia. Il
verificatore di un teorema è una procedura di decisione non banale.

## 4. Cella 3 — cond(C)∧cond(V)∧cond(E) = `[C]` Condizionale {#4-cell-3-cond-c-cond-v-cond-e-c-conditional}

**Domanda:** *sotto quali assunzioni vale l'artefatto?*

Un Condizionale `[C]` è di classe `[T]` *relativamente alle assunzioni
elencate*. Al di fuori delle assunzioni, l'artefatto è indefinito; al
loro interno, si legge come un Teorema `[T]`.

**Esempio svolto:** `fn realpath(path: &Text) -> Result<Text,
Error>` è un artefatto di classe Teorema *condizionato al fatto che* il
sistema operativo host soddisfi la semantica POSIX `realpath(3)`. Al di
fuori di POSIX, l'artefatto è indefinito.

La cronaca di audit registra le condizioni testualmente, così che un
auditor che verifichi esternamente le condizioni possa promuovere il
verdetto del cog da `[C]` a `[T]` per l'ambito specifico di quell'audit.

## 5. Cella 4 — C∧external(V)∧E = `[P]` Postulato {#5-cell-4-c-external-v-e-p-postulate}

**Domanda:** *è dimostrato internamente o citato esternamente?*

Un Postulato `[P]` ha gli assi C ed E positivi (esiste un costruttore,
l'artefatto viene eseguito), ma l'asse V è *esterno* — la verifica è
delegata a una base fidata esterna tramite citazione.

**Esempio svolto:** la regola del kernel della base fidata
`K-Universe-Ascent` è un Postulato `[P]` citato sotto
`@framework(verum_internal_meta, "K-Universe-Ascent")`. La verifica è
*esterna* nel senso che la correttezza della regola è ammessa dalla
metateoria anziché ri-derivata internamente.

La distinzione tra V esterno e V interno è reale. Un'asserzione
verificata *internamente* tramite replay del certificato di prova è `[T]`;
un'asserzione verificata *esternamente* tramite citazione è `[P]`. Le
due ricevono un trattamento distinto nella cronaca di audit.

## 6. Cella 5 — partial(C)∧absent(V)∧absent(E) = `[H]` Ipotesi {#6-cell-5-partial-c-absent-v-absent-e-h-hypothesis}

**Domanda:** *si tratta di speculazione, bozza o produzione?*

Un'Ipotesi `[H]` possiede solo C *parziale* — l'artefatto è *formulato*
ma non realizzato. Gli assi V ed E sono assenti. Un'Ipotesi è progettata
per recare un piano di maturazione
([`@plan(...)`](../primitives/lifecycle.md#4-6-hypothesis-confidence-confidencelevel-h)),
verificato da
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034).
(Nel passo attuale del compilatore, `@plan(...)` non è ancora analizzato
in `DiagnosticContext.has_plan_attribute`, quindi `AP-034` scatta
attualmente su ogni cog `Lifecycle.Hypothesis` indipendentemente da un
attributo `@plan(...)` allegato.)

**Esempio svolto:** un cog di ricerca `my_app.experimental.zk_proof`
formula una futura funzionalità di prova a conoscenza zero, ma non ha
implementazione, né test, né prova. Il cog è `[H]`
`Lifecycle.Hypothesis(ConfidenceLevel.High)` accompagnato dal relativo
piano di maturazione (`@plan(target: "v0.5", ...)`).

## 7. Cella 6 — absent(C)∧absent(V)∧absent(E) = `[I]` Interpretazione {#7-cell-6-absent-c-absent-v-absent-e-i-interpretation}

**Domanda:** *è qualcosa di più che semplice prosa?*

Un'Interpretazione `[I]` ha *tutti e tre gli assi assenti*. È soltanto
prosa descrittiva — messa per iscritto, ma non realizzata, verificata né
estratta.

Le Interpretazioni `[I]` sono **esclusivamente transitorie**. I corpus
maturi contengono zero voci `[I]`; in modalità `strict: true` o
all'interno di un corpus maturo, dichiarare un cog `[I]` attiva
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035).

**Perché lo stato esista:** durante l'esplorazione, alcuni artefatti
vengono annotati prima che qualsiasi parte di C/V/E sia realizzata.
Chiamare lo stato `[I]` anziché «todo» o «bozza» impone una transizione
esplicita anziché un decadimento silenzioso.

## 8. Cella 7 — n/d = `[✗]` Ritrattato {#8-cell-7-n-a-retracted}

**Domanda:** *che cosa è stato provato e scartato?*

Un Ritrattato `[✗]` non è una configurazione CVE; è la *negazione*
dello spazio di configurazione. L'artefatto è stato deliberatamente
ritirato — confutato, deprecato o rimosso dall'ambito. Il record viene
conservato come *esempio negativo* nella cronaca di audit.

Citare un cog `[✗]` costituisce
[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033).

**Esempio svolto:** un cog che implementa la cifratura legacy DES viene
ritrattato con motivazione «primitiva debole — deprecata da NIST SP
800-131A» e sostituzione `my_app.crypto.aes256_gcm`.

## 9. Teorema di chiusura — analisi esaustiva per casi {#closure-theorem}

> **Teorema (chiusura a sette celle CVE).** Sia
> $\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$ l'insieme delle
> modalità per singolo asse (`CveAxisMode.Positive`, `Partial`, `Absent`).
> Lo spazio di configurazione $\mathcal{M}^3$ ha 27 celle. Ogni cella
> migra univocamente sotto `seven_configurations_closure_witness` verso
> uno dei sei glifi produttivi del §1 (`[T]`, `[D]`, `[C]`, `[P]`,
> `[H]`, `[I]`), mentre il settimo glifo `[✗]` Ritrattato giace al di
> fuori di $\mathcal{M}^3$ come meta-stato (ritiro deliberato).

La dimostrazione procede per analisi esaustiva per casi su $\mathcal{M}^3$.
Modalità dei casi:
- $\checkmark$ (`Positive`) — asse positivo (costruttore presente,
  verificatore presente, eseguibile);
- $\blacklozenge$ (`Partial`) — asse parziale (testimone formulato,
  verifica condizionale, delega esterna oppure banale per definizione);
- $\times$ (`Absent`) — asse assente.

La mappa di migrazione è operativa: ogni cella *coincide* con una
cella produttiva oppure *migra* verso una di esse quando l'artefatto
matura (secondo la [regola risolutiva §10](#deciding-rule)).

| # | C | V | E | Glifo testimone | Motivazione |
|---|---|---|---|---|---|
| 1 | $\checkmark$ | $\checkmark$ | $\checkmark$ | `[T]` Teorema | chiusura completa — coincide con la cella 1 del §1 |
| 2 | $\checkmark$ | $\checkmark$ | $\blacklozenge$ | `[C]` Condizionale | E parziale si solleva a E-condizionale sotto l'ambiente dichiarato |
| 3 | $\checkmark$ | $\checkmark$ | $\times$ | `[C]` Condizionale | prova su carta e matita; la condizione registra l'estrattore mancante |
| 4 | $\checkmark$ | $\blacklozenge$ | $\checkmark$ | `[C]` (predefinito; si specializza in `[D]` o `[P]` in base al tipo di V-parziale) | V parziale si smista in base al tipo di parzialità — si veda la sotto-classificazione di V-parziale sotto |
| 5 | $\checkmark$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` Condizionale | sia V sia E parziali; la congiunzione si legge come chiusura condizionale |
| 6 | $\checkmark$ | $\blacklozenge$ | $\times$ | `[C]` Condizionale | chiusura condizionale che registra lo stato V-parziale ed E-assente |
| 7 | $\checkmark$ | $\times$ | $\checkmark$ | `[H]` Ipotesi | codice eseguibile senza verifica — declassato a `[H]` con piano di maturazione fino alla dimostrazione |
| 8 | $\checkmark$ | $\times$ | $\blacklozenge$ | `[H]` Ipotesi | costruttore presente, nessun V, E parziale — implementazione speculativa senza specifica |
| 9 | $\checkmark$ | $\times$ | $\times$ | `[H]` Ipotesi | costruttore senza V né E — formulazione nuda che compila |
| 10 | $\blacklozenge$ | $\checkmark$ | $\checkmark$ | `[C]` Condizionale | C parziale si legge come costruzione condizionale (schema tipizzato o implementazione di riferimento limitata) |
| 11 | $\blacklozenge$ | $\checkmark$ | $\blacklozenge$ | `[C]` Condizionale | C ed E parziali con V presente — chiusura condizionale |
| 12 | $\blacklozenge$ | $\checkmark$ | $\times$ | `[C]` Condizionale | C parziale, V presente, E assente — prova senza esecuzione |
| 13 | $\blacklozenge$ | $\blacklozenge$ | $\checkmark$ | `[C]` Condizionale | C e V parziali, E presente — prototipo funzionante sotto assunzioni |
| 14 | $\blacklozenge$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` Condizionale | tutto parziale — coincide con la cella 3 del §1 |
| 15 | $\blacklozenge$ | $\blacklozenge$ | $\times$ | `[H]` Ipotesi | C+V parziali, nessun E — una scommessa che richiede un piano di maturazione |
| 16 | $\blacklozenge$ | $\times$ | $\checkmark$ | `[H]` Ipotesi | C parziale, nessun V, E presente — prototipo funzionante senza specifica, scommessa con piano |
| 17 | $\blacklozenge$ | $\times$ | $\blacklozenge$ | `[H]` Ipotesi | C parziale, nessun V, E parziale — stato di ipotesi |
| 18 | $\blacklozenge$ | $\times$ | $\times$ | `[H]` Ipotesi | solo C parziale — coincide con la cella 5 del §1 |
| 19 | $\times$ | $\checkmark$ | $\checkmark$ | `[I]` Interpretazione *(transitoria)* | V ed E senza C è un controllo a runtime privo di testimone costruttivo; occorre aggiungere un testimone C o rimuovere |
| 20 | $\times$ | $\checkmark$ | $\blacklozenge$ | `[I]` *(transitoria)* | come la cella 19 con E più debole — deve maturare o essere rimossa |
| 21 | $\times$ | $\checkmark$ | $\times$ | `[I]` *(transitoria)* | solo V è operativamente vuoto; transitoria |
| 22 | $\times$ | $\blacklozenge$ | $\checkmark$ | `[I]` *(transitoria)* | E senza C è un artefatto a scatola nera; deve maturare in `[H]` (con piano per C) o essere rimosso |
| 23 | $\times$ | $\blacklozenge$ | $\blacklozenge$ | `[I]` *(transitoria)* | V ed E parziali senza C — solo descrittiva |
| 24 | $\times$ | $\blacklozenge$ | $\times$ | `[I]` *(transitoria)* | solo V parziale — descrittiva |
| 25 | $\times$ | $\times$ | $\checkmark$ | `[I]` *(transitoria)* | codice eseguibile senza specifica né testimone — deve maturare in `[H]` con un piano di maturazione (`@plan(...)`) |
| 26 | $\times$ | $\times$ | $\blacklozenge$ | `[I]` *(transitoria)* | solo E parziale — descrittiva |
| 27 | $\times$ | $\times$ | $\times$ | `[I]` Interpretazione | cella vuota — coincide con la cella 6 del §1 |
| $\bot$ | n/d | n/d | n/d | `[✗]` Ritrattato | meta-stato al di fuori di $\mathcal{M}^3$: ritiro deliberato; record conservato come esempio negativo |

**Sotto-classificazione di V-parziale (usata nella cella 4):**

| Modalità V-parziale | Migra verso |
|---|---|
| `trivial` (definizione per stipulazione) | `[D]` Definizione (cella 2 del §1) |
| `external` (delegata a una citazione fidata) | `[P]` Postulato (cella 4 del §1) |
| `conditional` (sotto assunzioni dichiarate) | `[C]` Condizionale (cella 3 del §1) |

**Chiusura (fine della dimostrazione).** A ogni cella di $\mathcal{M}^3$ è
stato assegnato un unico bersaglio di migrazione produttivo. I
rappresentanti diretti in $\mathcal{M}^3$ sono le celle 1 (`[T]`), 4
(`[D]` / `[P]` / `[C]` a seconda del tipo di V-parziale), 14 (`[C]`), 18
(`[H]`) e 27 (`[I]`); tutte le altre celle sono *transitorie* e la regola
risolutiva (§10) le guida verso una cella produttiva (tramite l'Azione A
— integrazione, oppure l'Azione B — declassamento) oppure verso il
ritiro/eliminazione (Azione C). Insieme al meta-stato `[✗]` Ritrattato,
le sette configurazioni del §1 costituiscono gli **attrattori stabili**
dell'intero spazio di configurazione. ∎

Il testimone di chiusura lato Verum è
`seven_configurations_closure_witness(c, v, e)` in
`core/architecture/types.vr` (restituisce il glifo produttivo più
generale — `[C]` per V-parziale — per qualsiasi cella in ingresso),
rispecchiato in
`crates/verum_kernel/src/arch.rs::seven_configurations_closure_witness`
e verificato dal test pin `pin_seven_configurations_closure_exhaustive` in
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 10. La regola risolutiva — tre azioni {#deciding-rule}

Quando la chiusura CVE è **violata rispetto allo scopo dichiarato
dell'artefatto** (si veda
[terminazione dell'audit](./overview.md#purpose-disclosure)), l'audit
applica una di tre azioni risolutive. Se lo scopo dichiarato è
soddisfatto e non vi è alcun difetto rispetto a esso, non viene applicata
alcuna azione — l'artefatto viene conservato così com'è e l'audit si
chiude (la [quarta risoluzione](./overview.md#purpose-disclosure):
conservazione senza modifiche).

### Azione A — Integrazione del componente mancante {#action-a-replenishment-of-the-missing-component}

Se il componente mancante può essere costruito in tempo ragionevole,
viene costruito.

- **Esempio matematico.** *«Esiste un punto fisso dell'operatore
  $\mathcal{T}$»* con $\mathcal{T}$ contraente soddisfa l'asse V
  (teorema di Banach) ma non l'asse C (nessun testimone esplicito).
  Integrazione: formulare la procedura iterativa
  $x_{n+1} = \mathcal{T}(x_n)$ e dimostrarne la convergenza; il punto
  limite è il testimone costruttivo e l'asse E segue automaticamente.
  Configurazione V → CVE⁺.
- **Esempio di ingegneria del software.** Una specifica asserisce
  un'API senza un'implementazione di riferimento: l'asse C è violato.
  Integrazione: scrivere un'implementazione di riferimento e convalidarla
  tramite la batteria di test. Configurazione V → CVE⁺.
- **Esempio di sistema giuridico.** Una legge dichiara un diritto senza
  una procedura di attuazione: l'asse E è violato. Integrazione:
  sviluppare una procedura applicativa e ratificarla mediante normativa
  attuativa. Configurazione CV → CVE⁺.

### Azione B — Declassamento dello stato {#action-b-status-downgrade}

Se l'integrazione non è possibile in tempo ragionevole, lo stato
dell'artefatto viene declassato a uno che rifletta la configurazione
effettiva. Un'ipotesi priva di prova o controesempio passa allo stato
`[H]` (o al suo analogo di dominio: una voce di backlog, una questione
scientifica aperta, un disegno di legge pendente).

### Azione C — Eliminazione {#action-c-deletion}

Se né l'integrazione né il declassamento producono un esito sensato,
l'artefatto viene eliminato. Il caso canonico: un'asserzione metafisica
*«X è Y»* senza specificare la categoria in cui avviene l'identificazione
e senza un funtore formale tra i concetti non possiede alcuna
configurazione CVE. Si elimina.

### Rimozione universale delle asserzioni a stato non chiaro {#universal-removal-of-unclear-status-assertions}

Ogni corpus CVE-L5 che rivendichi uno stato aggregato maturo `[T]`
elimina le asserzioni **prive di una configurazione CVE-L0 definita**.
Il meccanismo si specializza per dominio: nella teoria matematica, le
asserzioni CVE-L0 di stato `[I]` vengono rimosse prima dell'edizione
canonica; nell'ingegneria del software, i commenti *«TODO: da capire»*
vengono ripuliti prima del rilascio; nei sistemi giuridici, le norme prive
di una procedura applicativa definita vengono rimosse in sede di
codificazione; negli standard, le formulazioni vaghe vengono rimosse alla
finalizzazione. Il predicato di maturità CVE-L5 è: **ogni artefatto
CVE-L0 nel corpus ha una configurazione CVE determinata con precisione,
fissata da uno stato esplicito tratto dalla
[tassonomia a sette simboli](./seven-symbols.md)**.

### Regola risolutiva in forma tabellare {#solving-rule-in-tabular-form}

Secondo il [protocollo di audit](../audit-protocol.md#purpose-termination)
(dove `C` corrisponde a `CveThresholdK` nei tipi di soglia di
Verum/del kernel):

| Configurazione delle risposte C / V / E | Azione |
|---|---|
| Tutti e tre «sì» | Chiuso rispetto a CVE, stato maturo, conserva |
| Due «sì» + un «no» o «parziale» | Azione A (integra) o Azione B (declassa) |
| Un «sì» + due «no» o «parziale» | Azione B (declassa a ipotesi) o Azione C (elimina) |
| Tutti e tre «no» | Azione C (elimina) |

La regola risolutiva è uniforme tra i domini; variano per dominio solo i
criteri di «sì» / «parziale» / «no» per ciascun asse.

## 11. La tavola di verità è *chiusa* {#11-the-truth-table-is-closed}

L'aggiunta di una nuova configurazione produttiva richiederebbe o una
nuova combinazione di modalità C/V/E o una nuova modalità su uno degli
assi (oltre a presente / parziale / condizionale / esterna / assente).
Il vincolo progettuale di Verum è che le sette configurazioni siano
*chiuse*: nessuna nuova variante è ammessa senza una corrispondente
estensione delle modalità C/V/E.

Questa chiusura è la *positività-C del quadro a L6* — il quadro CVE,
interrogato su se stesso, risponde «le sette configurazioni canoniche
sono esattamente le celle produttive della tavola di verità». Una nuova
configurazione falsificherebbe la risposta.

## 12. Riferimenti incrociati {#12-cross-references}

Marcatori di relazione secondo la convenzione introdotta in
[tre assi §5](./three-axes.md#5-cross-references):

- *frame:* [Panoramica CVE](./overview.md) — il quadro universale.
- *frame:* [Tre assi](./three-axes.md) — le dimensioni C / V / E la cui
  tavola di verità è enumerata in questa pagina.
- *specialisation:* [Sette simboli canonici](./seven-symbols.md) —
  riferimento ai glifi per le sette celle.
- *refinement:* [Sette livelli](./seven-layers.md) — applicazione
  stratificata di CVE attraverso le medesime configurazioni.
- *refinement:* [Igiene dell'articolazione](./articulation-hygiene.md) —
  disciplina di divieto di registro CVE-L6.
- *operationalisation:* [Primitiva Lifecycle](../primitives/lifecycle.md) —
  la primitiva ATS-V che trasporta i sette glifi.
