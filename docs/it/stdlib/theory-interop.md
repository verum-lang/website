---
sidebar_position: 3
title: Interoperabilità tra teorie
description: Registro delle teorie, traduzione mediante estensione di Kan, audit di coerenza della discesa, protocollo di interscambio JSON-RPC, coordinate MSFS, chiusura di congruenza di Nieuwenhuis-Oliveras e bridge di Morita cross-framework.
status: partial
status_detail: "I test di conformità dell'interprete passano su tutti i 5 sottomoduli in core-tests/theory_interop: bridges è complete (con oc_dc_bridge che dispone di una propria suite parziale), mentre core, protocol, congruence_closure, coord e coord_ordinal dispongono di copertura partial; la parità AOT nativa e le suite MsfsCoord/MsfsTheoremCoord sono tracciate separatamente."
locale: "it"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "106d56406d514ec7"
slug: "/it/docs/stdlib/theory-interop"
---

# `core.theory_interop` — primitive di interscambio tra teorie {#core-theoryinterop-theory-interchange-primitives}

`core.theory_interop` organizza, traduce e sottopone ad audit **teorie
rappresentate formalmente** come oggetti in un ∞-topos. È destinato
all'infrastruttura di prova e agli strumenti esterni (bridge per dimostratori di
teoremi, plugin per IDE e traduttori assistiti da LLM) che scambiano o
confrontano teorie formali tra sistemi diversi.

- **Livello di anello:** Anello 5 (`domain`) in `core/rings.toml`; il
  sottomodulo leggero `core.theory_interop.coord` risiede più in basso nell'**Anello
  3 (`runtime`)** affinché `core.math.frameworks.registry` e gli strumenti di
  audit possano risolvere le coordinate senza trascinare l'intero ∞-topos o il
  livello JSON-RPC.
- **Percorso di mount:** `core.theory_interop` (sottomoduli `core`, `protocol`,
  `coord`, `congruence_closure` e `bridges`).

:::caution{title="Destinatari"}
Se stai scrivendo normale codice applicativo non hai bisogno di questo modulo.
Se invece stai costruendo strumenti di verifica, bridge per assistenti alla
dimostrazione o servizi automatizzati di confronto tra teorie sopra Verum,
continua a leggere.
:::

## Struttura del modulo {#module-layout}

| Sottomodulo | Anello | Operazioni |
| --- | --- | --- |
| `core.theory_interop.core` | Anello 5 | Caricamento di teorie, traduzione di asserzioni (manuale o assistita da oracolo), controllo di coerenza della discesa, audit dei grafi delle dipendenze e classificazione dei verdetti |
| `core.theory_interop.protocol` | Anello 5 | Tipi wire JSON-RPC 2.0, parser dei parametri tipizzati, server stateful e dispatcher dei metodi |
| `core.theory_interop.coord` | Anello 3 | Classificazione dei verdetti di ostruzione (`TranslationVerdict`), algebra degli `Ordinal` numerabili e coordinate MSFS `(framework, ν, τ)` |
| `core.theory_interop.congruence_closure` | Anello 5 | Chiusura di congruenza di Nieuwenhuis–Oliveras su DAG finiti di termini ground |
| `core.theory_interop.bridges` | Anello 5 | Registro dei bridge di Morita cross-framework (`MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT`) e marcatori direzionali di traduzione |

## Stack architetturale {#architecture-stack}

`core.theory_interop` è il **livello applicativo** sopra il fondamento
matematico in [`core.math`](/it/docs/stdlib/math). Gli altri consumatori di
`core.math` — verifica, metateoremi di correttezza del kernel e logica di
separazione — non pagano il costo di importazione di un server JSON-RPC o di un
registro di bridge.

```text
Livello applicativo di interoperabilità tra teorie (core.theory_interop)
 ├── core.vr               — load_theory, translate, translate_with_oracle, check_coherence, audit
 ├── protocol.vr           — server JSON-RPC (theory/list, theory/load, claim/translate, …)
 ├── coord.vr              — TranslationVerdict, Ordinal, MsfsCoord, MsfsTheoremCoord (Anello 3)
 ├── congruence_closure.vr — chiusura di congruenza di Nieuwenhuis-Oliveras su termini ground
 └── bridges/              — owl2_to_htt, htt_to_owl2, oc_dc_bridge, registro MoritaBridgePair
        │
        ▼
Fondamento matematico (core.math)
 ├── epistemic.vr       — EpistemicStatus, Theory, Claim, propagazione dello stato
 ├── infinity_topos.vr  — ∞-topos, discesa, violazioni di coerenza
 ├── kan_extension.vr  — Lan/Ran, categorie comma, ostruzione
 ├── quantum_logic.vr   — stati epistemici quantistici, matrici densità
 ├── giry.vr            — monade di Giry, LlmOracle, sample_above
 ├── cohesive.vr        — modalità coesive (Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — Day ⊗, estensione cognitiva
 └── hott.vr            — HoTT cubica, tipi di cammino, equivalenze
```

## Scegliere un sottomodulo di interoperabilità tra teorie {#choosing-a-theory-interop-submodule}

| Esigenza | Usa | Superficie principale |
| --- | --- | --- |
| Caricare grafi delle asserzioni, eseguire traduzioni manuali o assistite da oracolo, verificare la coerenza della discesa e sottoporre ad audit cicli e collegamenti pendenti | `core.theory_interop.core` | `TheoryRegistry`, `load_theory`, `translate`, `translate_with_oracle`, `check_coherence`, `audit_theory` |
| Esporre registro delle teorie, traduzione, audit e controlli di coerenza attraverso un confine JSON-RPC 2.0 rigoroso | `core.theory_interop.protocol` | `TheoryInteropServer`, `JsonRpcRequest`, `handle_request`, `serve_request` |
| Risolvere coordinate MSFS `(framework, ν, τ)`, confrontare ordinali numerabili o classificare verdetti di ostruzione nell'Anello 3 | `core.theory_interop.coord` | `Ordinal`, `MsfsCoord`, `MsfsTheoremCoord`, `TranslationVerdict`, `verdict_of` |
| Decidere l'uguaglianza di termini ground su DAG finiti con terminazione garantita | `core.theory_interop.congruence_closure` | `Term`, `EquationSet`, `congruence_close`, `closure_merged`, `closure_representative` |
| Ispezionare registri bidirezionali di bridge di Morita (`OC ↔ DC`, `OWL 2 ↔ HTT`) o eseguire decisioni costruttive di gauge | `core.theory_interop.bridges` | `MoritaBridgePair`, `registered_morita_pairs`, `owl2_to_htt`, `htt_to_owl2`, `oc_dc_bridge` |
| Usare le primitive matematiche sottostanti o la risoluzione autonoma delle prove nel kernel senza JSON-RPC o bridge | [`core.math`](/it/docs/stdlib/math), [`core.proof`](/it/docs/stdlib/proof) | `epistemic`, `infinity_topos`, `kan_extension`, `ProofCertificate` |

## Avvio rapido {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new(
        "point",
        ClaimType.Concept,
        "An object in the plane",
        EpistemicStatus.Definition,
    )));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## Operazioni principali (`core.theory_interop.core`) {#core-operations-core-theoryinterop-core}

### Registro e caricamento delle teorie {#registry-and-theory-loading}

`new_registry()` restituisce un `TheoryRegistry` vuoto. `list_theories(&registry)`
restituisce i nomi registrati in ordine di caricamento. `find_theory(&registry, &name)`
restituisce `Maybe<&LoadedTheory>`. `load_theory(&mut registry, theory)` restituisce
`Maybe.None` per un nome vuoto o duplicato senza consumare alcun handle; ogni
teoria accettata riceve l'handle intero sequenziale successivo a partire da `1`.

`Theory.new(name)` crea un grafo delle asserzioni vuoto con nome. `add_claim(claim)`
accetta ogni identificatore di asserzione non vuoto una sola volta in ordine di
inserimento (che definisce gli indici interi usati nelle mappature tra asserzioni).
`add_dependency(source, target)` registra un arco prerequisito da un'asserzione
nota, rifiutando target vuoti e archi duplicati ma conservando i target mancanti
così che il revisore possa segnalarli come riferimenti pendenti.

| Tipo / Funzione | Firma | Semantica |
| --- | --- | --- |
| `TheoryRegistry` | `{ theories: List<LoadedTheory>, translations: List<TranslationRecord>, next_handle: Int }` | Registro in memoria delle teorie caricate e delle traduzioni registrate |
| `new_registry` | `fn() -> TheoryRegistry` | Crea un registro vuoto (`next_handle: 1`) |
| `LoadedTheory` | `{ theory: Theory, registry_handle: Int, claim_count: Int, dependency_count: Int }` | Metodi: `handle(&self) -> Int`, `claim_count(&self) -> Int`, `dependency_count(&self) -> Int`, `snapshot(&self) -> Theory` |
| `load_theory` | `fn(registry: &mut TheoryRegistry, theory: Theory) -> Maybe<LoadedTheory>` | Registra un nome di teoria univoco e non vuoto |
| `find_theory` | `fn(registry: &TheoryRegistry, name: &Text) -> Maybe<&LoadedTheory>` | Prende in prestito una voce di teoria registrata per nome |
| `list_theories` | `fn(registry: &TheoryRegistry) -> List<Text>` | Nomi registrati in ordine di ammissione |
| `TheoryRegistry.has_translation` | `fn(&self, source: &Text, target: &Text) -> Bool` | `true` sse esiste un record di traduzione per `(source, target)` |
| `TheoryRegistry.translate_claims` | `fn(&mut self, source: &Text, target: &Text, mapping: &List<(Int, Int)>) -> Maybe<TranslationResult>` | Convalida e registra (o sostituisce atomicamente) una mappatura di asserzioni; mappature non valide preservano qualsiasi record precedente |

### Traduzione e mappatura assistita da oracolo {#translation-and-oracle-assisted-mapping}

Ogni asserzione target riceve uno slot in `TranslationResult`.
`optimistic_rank(index)` restituisce il rango di stato sorgente più forte
mappato su quel target, mentre `conservative_rank(index)` restituisce il più
debole (entrambi restituiscono `Maybe.None` per target non mappati o indici fuori
intervallo). `target_count()` conta tutte le asserzioni target, incluse quelle
non mappate.

Per ogni target mappato, l'ostruzione locale è
`min(|conservative - original| / max(original, 1), 1.0)`. Ogni target non
mappato contribuisce con `1.0`. `quality()` è uguale a `1.0 - average_obstruction()`,
e una teoria target vuota ha qualità `1.0`.

| Tipo / Funzione | Firma | Semantica |
| --- | --- | --- |
| `TranslationRecord` | `{ source_name: Text, target_name: Text, mapping: List<(Text, Text)>, deviation: Float }` | Corrispondenza memorizzata tra due teorie con nome |
| `TranslationResult` | Metodi: `target_count(&self) -> Int`, `optimistic_rank(&self, index: Int) -> Maybe<Int>`, `conservative_rank(&self, index: Int) -> Maybe<Int>`, `average_obstruction(&self) -> Float`, `maximum_obstruction(&self) -> Float`, `quality(&self) -> Float` | Limiti di stato per singolo target e statistiche aggregate di ostruzione |
| `translate` | `fn(source: &LoadedTheory, target: &LoadedTheory, partial_map: &List<(Int, Int)>) -> Maybe<TranslationResult>` | Valuta una funzione parziale di coppie `(source_idx, target_idx)`; restituisce `Maybe.None` su indici sorgente ripetuti o indici fuori intervallo |
| `translate_with_oracle` | `fn<C: InfinityCategory, D: InfinityCategory>(source: &LoadedTheory, target: &LoadedTheory, oracle: &LlmOracle<C, D>, confidence: Float{> 0.0 && <= 1.0}) -> Maybe<TranslationResult>` | Interroga `sample_above(oracle, &ctx, confidence)` per ogni asserzione sorgente usando un `ContextEmbedding` derivato dall'ID dell'asserzione, risolve gli ID delle asserzioni target corrispondenti, salta le voci fuori vocabolario o a bassa confidenza e delega a `translate` |
| `translation_verdict` | `fn(result: &TranslationResult) -> TranslationVerdict` | Classifica `result.average_obstruction()` tramite `verdict_of` |
| `translation_admits` | `fn(result: &TranslationResult) -> Bool` | `true` per ogni verdetto diverso da `TranslationVerdict.Untranslatable` |

### Verifica di coerenza {#coherence-checking}

`check_coherence(&registry, &pairs)` ispeziona le traduzioni registrate per le
coppie ordinate di nomi di teorie fornite. I record mancanti producono
violazioni; per le coppie componibili verifica che le asserzioni mappate
proseguano nella teoria successiva e confronta le traduzioni dirette con le
traduzioni composte e le relative deviazioni.

`CoherenceResult` implementa `Display` e `Debug` (`Eq` è intenzionalmente omesso
perché `Obstruction` trasporta una `List<CoherenceViolation>`).

| Tipo / Funzione | Firma | Semantica |
| --- | --- | --- |
| `CoherenceResult` | `Coherent { global_quality: Float } \| Obstruction { violations: List<CoherenceViolation>, severity: Float }` | Metodi: `violation_count(&self) -> Int`, `obstruction_severity(&self) -> Maybe<Float>` |
| `check_coherence` | `fn(registry: &TheoryRegistry, translation_pairs: &List<(Text, Text)>) -> CoherenceResult` | Controllo di coerenza della discesa sulle traduzioni registrate |
| `is_coherent` | `fn(result: &CoherenceResult) -> Bool` | `true` per `Coherent`, `false` per `Obstruction` (anche se `severity == 0.0`) |
| `coherence_quality` | `fn(result: &CoherenceResult) -> Float` | Restituisce `global_quality` se `Coherent`, oppure `max(0.0, 1.0 - severity)` se `Obstruction` |

### Audit delle dipendenze (`AuditResult`) {#dependency-auditing-auditresult}

`audit_theory(&mut theory)` propaga gli stati lungo il grafo delle asserzioni
(declassando le asserzioni i cui prerequisiti hanno stati più deboli) ed esplora
il grafo in modo iterativo per rilevare cicli e riferimenti pendenti. La salute
è calcolata come `1.0 - min(total_issues / claim_count, 1.0)` (oppure `1.0`
quando `claim_count == 0`). `audit_meta()` sottopone ad audit la meta-teoria
integrata a tre asserzioni `T_meta`.

```verum
public type AuditResult is {
    theory_name:           Text,
    claim_count:           Int,
    dependency_count:      Int,
    status_changes:        List<StatusChange>,
    circular_dependencies: List<List<Text>>,
    dangling_references:   List<(Text, Text)>,
    health:                Float,
};
```

Metodi di accesso su `AuditResult` (i cui campi sono privati al modulo): `name(&self) -> Text`,
`claim_count(&self) -> Int`, `dependency_count(&self) -> Int`,
`status_change_count(&self) -> Int`, `cycle_count(&self) -> Int`,
`dangling_count(&self) -> Int` e `health(&self) -> Float`.

Teoremi formali interni dimostrati (`@verify(formal)`, `proof by auto`,
privati al modulo in `core.theory_interop.core`): `yoneda_fully_faithful`,
`translation_quality_bounded`, `coherent_translations_compose`,
`meta_audit_succeeds` e `zero_obstruction_exact`.

## Protocollo wire JSON-RPC (`core.theory_interop.protocol`) {#json-rpc-wire-protocol-core-theoryinterop-protocol}

### Tipi di busta ed helper di risposta {#envelope-types-and-response-helpers}

| Tipo / Funzione | Firma / Campi | Semantica |
| --- | --- | --- |
| `JsonRpcRequest` | `{ id: Int, method: Text, params: Text }` *(campi privati)* | Costruttore `JsonRpcRequest.new(id, method, params)`; `id = -1` contrassegna le notifiche |
| `JsonRpcResponse` | `{ id: Int, result: Maybe<Text>, error: Maybe<JsonRpcError> }` *(campi privati)* | Accessor `id(&self) -> Int`, `result(&self) -> Maybe<Text>`; esattamente uno tra `result` ed `error` è popolato |
| `JsonRpcError` | `{ code: Int, message: Text }` *(campi privati)* | Implementa `Display`, `Debug`, `PartialEq`, `Eq` |
| `make_request` | `fn(method: Text, params: Text) -> JsonRpcRequest` | Costruttore di comodità che assegna `id = 1` |
| `is_ok` | `fn(resp: &JsonRpcResponse) -> Bool` | `true` sse `resp.result` è `Maybe.Some(_)` |
| `is_err` | `fn(resp: &JsonRpcResponse) -> Bool` | `true` sse `resp.error` è `Maybe.Some(_)` |
| `error_code` | `fn(resp: &JsonRpcResponse) -> Int` | Restituisce il codice di errore numerico, oppure `0` quando non è presente alcun errore |

### Record e parser tipizzati dei parametri {#typed-parameter-records-and-parsers}

I decoder dei parametri eseguono il parsing di un documento JSON completo tramite
parsing JSON rigoroso (`core.encoding.json.parse_strict`) e rifiutano chiavi di
oggetto duplicate, campi sconosciuti all'interno dei corpi delle teorie o
identificatori vuoti. Un `body` di caricamento o un array di coppie (`map` /
`pairs`) può essere passato direttamente come JSON oppure annidato come stringa
codificata in JSON.

| Record | Campi | Funzione parser |
| --- | --- | --- |
| `LoadParams` | `{ theory: Theory }` *(campo privato)* | `parse_load_params(params: &Text) -> Maybe<LoadParams>` — attende `name` e `body` (`claims` e/o `dependencies`) |
| `TranslateParams` | `{ source: Text, target: Text, mapping: List<(Int, Int)> }` *(campi privati)* | `parse_translate_params(params: &Text) -> Maybe<TranslateParams>` — attende `source`, `target` e `map` opzionale |
| `AuditParams` | `{ theory_name: Text }` *(campo privato)* | `parse_audit_params(params: &Text) -> Maybe<AuditParams>` — attende `theory` |
| `CoherenceParams` | `{ pairs: List<(Text, Text)> }` *(campo privato)* | `parse_coherence_params(params: &Text) -> Maybe<CoherenceParams>` — attende `pairs` |

Ogni oggetto claim in `body.claims` deve contenere esattamente quattro campi:
`id`, `claim_type` (il nome di una variante di `ClaimType`), `content` e `status`
(il nome di una variante di `EpistemicStatus`).

### Server e catalogo dei metodi {#server-and-method-catalogue}

`new_server()` restituisce un `TheoryInteropServer` vuoto.
`handle_request(&mut server, req)` (avvolta da `serve_request`, che è
riesportata alla radice dell'ombrello `core.theory_interop`) smista una
richiesta e restituisce la relativa risposta.

| Metodo | Parametri | Risultato JSON in caso di successo |
| --- | --- | --- |
| `theory/list` | Oggetto JSON (`{}`) | Array dei nomi di teorie registrate in ordine di caricamento |
| `theory/load` | `name`, `body` | `{ "loaded": true, "name": "...", "handle": <Int> }` |
| `theory/audit` | `theory` | `theory`, conteggi (`claims`, `dependencies`, `status_changes`, `circular_dependencies`, `dangling_references`) e `health` (esegue l'audit su uno snapshot di proprietà) |
| `claim/translate` | `source`, `target`, `map` opzionale | `optimistic_count`, `conservative_count`, `obstruction_avg`, `obstruction_max`, `quality` |
| `theory/coherence` | `pairs` | `{ "coherent": true, "global_quality": ..., "violations": [] }` oppure `{ "coherent": false, "severity": ..., "violation_count": ... }` |
| `meta/audit` | Oggetto JSON (`{}`) | Risultato dell'audit della `T_meta` integrata |

**Codici di errore restituiti dal dispatcher:**

| Codice | Significato |
| --- | --- |
| `-32601` | Metodo sconosciuto |
| `-32602` | Parametri non validi o malformati, nome di teoria duplicato o mappatura di asserzioni fuori intervallo |
| `1001` | Teoria con nome non trovata nel registro |
| `1002` | La coppia di teorie richiesta non ha alcuna traduzione registrata durante `theory/coherence` |

Esempio di payload di parametri per `theory/load`:

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## Bridge cross-framework (`core.theory_interop.bridges`) {#cross-framework-bridges-core-theoryinterop-bridges}

`core.theory_interop.bridges` registra pacchetti di marcatori di traduzione
direzionati come voci `MoritaBridgePair` unificate sottoposte ad audit da
`verum audit --bridge-discharge`.

| Elemento | Firma / Valore | Semantica |
| --- | --- | --- |
| `MoritaBridgePair` | `{ public forward_framework, public inverse_framework, public verdict: TranslationVerdict, public forward_markers: Int, public inverse_markers: Int }` | Record di metadati per una coppia di bridge bidirezionale |
| `is_morita_equivalent` | `fn(pair: MoritaBridgePair) -> Bool` | `true` sse `pair.verdict` è `TranslationVerdict.Morita` |
| `bridge_admits_round_trip` | `fn(pair: MoritaBridgePair) -> Bool` | Delega a `verdict_admits(pair.verdict)` |
| `marker_pairing_balanced` | `fn(pair: MoritaBridgePair) -> Bool` | `true` sse `pair.forward_markers == pair.inverse_markers` |
| `bridge_round_trip_property` | `axiom` `@framework(diakrisis, ...)` | Asserzione generica di correttezza che afferma accoppiamento bilanciato e round-trip ammissibile |
| `MORITA_PAIR_OC_DC` | `forward: "oc_articulation"`, `inverse: "dc_enactment"`, marcatori `1` / `1` | Coppia Morita AC/OC registrata |
| `MORITA_PAIR_OWL2_HTT` | `forward: "owl2_fs"`, `inverse: "lurie_htt"`, marcatori `31` / `31` | Coppia Morita OWL 2 ↔ HTT registrata per il frammento decidibile DL |
| `registered_morita_pairs` | `fn() -> List<MoritaBridgePair>` | Restituisce `[MORITA_PAIR_OC_DC, MORITA_PAIR_OWL2_HTT]` |

### `bridges.owl2_to_htt` e `bridges.htt_to_owl2` {#bridges-owl2tohtt-and-bridges-htttoowl2}

Il bridge diretto (`owl2_to_htt.vr`) mappa gli operatori OWL 2 Direct Semantics
(`core.math.frameworks.owl2_fs`) alle immagini categoriali Lurie HTT (prefasci,
monomorfismi, coppie aggiunte, limiti/colimiti e funtori arricchiti), mentre il
bridge inverso (`htt_to_owl2.vr`) mappa tali immagini HTT di ritorno alle
pre-immagini OWL 2 per il frammento decidibile DL. Entrambi i bridge
dichiarano **31 assiomi pubblici di traduzione accoppiati** corrispondenti a
`MORITA_PAIR_OWL2_HTT` (`forward_markers: 31`, `inverse_markers: 31`) su sei
livelli: 5 assiomi a livello di classe, 6 assiomi sulle proprietà d'oggetto,
8 assiomi sui flag caratteristici, 7 assiomi sulle espressioni di classe,
2 assiomi sugli individui e 3 assiomi sulle proprietà dati (`DataProperty`,
`DataSomeValuesFrom` e `DataAllValuesFrom`).

Ogni assioma sia in `owl2_to_htt.vr` sia in `htt_to_owl2.vr` è
parametrizzato da testimoni sul protocollo `Interpretation` di OWL 2 e sulle
espressioni sorgente, con clausole `ensures` non vacue vincolate da
`Interpretation`.

:::note{title="Ambito del frammento OWL 2 ↔ HTT"}
L'equivalenza di Morita è fedele per il frammento OWL 2 DL Direct Semantics
senza introdurre un'ipotesi di mondo chiuso; gli oggetti HTT superiori al di
fuori del frammento decidibile DL sono solo approssimati.
:::

### `bridges.oc_dc_bridge` {#bridges-ocdcbridge}

Opera su `Articulation` ed `Enactment` da `core.action`:

| Elemento | Tipo / Firma | Semantica |
| --- | --- | --- |
| `translate` | `fn(alpha: Articulation) -> Enactment` | Aggiunto sinistro `epsilon(alpha)` |
| `inverse` | `fn(e: Enactment) -> Articulation` | Aggiunto destro `alpha_of(e)` |
| `canonicalize` | `fn(alpha: Articulation) -> Articulation` | Rappresentante canonico identità sul frammento corrente |
| `GaugeDecision` | `Equivalent { canonical_rep } \| Distinct { left_normal, right_normal }` | Testimone costruttivo di equivalenza/separazione |
| `decide_gauge_on_fragment` | `fn(alpha_1: Articulation, alpha_2: Articulation) -> GaugeDecision` | Confronta articolazioni canonicalizzate in modo costruttivo |
| `GaugeVerdict` | `Decidable \| SemiDecidable \| Undecidable` | Classificazione operativa di decidibilità |
| `gauge_verdict_for` | `fn(_alpha_1: &Articulation, _alpha_2: &Articulation) -> GaugeVerdict` | Attualmente restituisce conservativamente `GaugeVerdict.SemiDecidable` per ogni coppia |
| `RoundTripCertificate`, `Sigma1Certificate`, `UndecidabilityReduction` | Record testimoni | Testimoni strutturati per gli assiomi del Capitolo 16 di Diakrisis (`round_trip_property`, `gauge_decidability_finite`, `gauge_semi_decidability_recursive`, `gauge_undecidable_general`) |

## Coordinate MSFS e algebra degli ordinali (`core.theory_interop.coord`) {#msfs-coordinates-and-ordinal-algebra-core-theoryinterop-coord}

### `Ordinal` {#ordinal}

`Ordinal` codifica ordinali numerabili della forma `ω · n + k` sotto `ε_0`
usando `{ public omega_coefficient: Int, public finite_offset: Int }`, ordinati
lessicograficamente. Entrambi i componenti devono essere non negativi; i
costruttori preservano gli input `Int` grezzi per la diagnostica, mentre le
coppie negative non valide non hanno né un ordine ordinale né un'etichetta valida.

| Funzione | Firma | Semantica |
| --- | --- | --- |
| `ord_zero` | `fn() -> Ordinal` | `0` (`omega_coefficient: 0, finite_offset: 0`) |
| `ord_finite` | `fn(n: Int) -> Ordinal` | Ordinale finito `n` |
| `ord_omega` | `fn() -> Ordinal` | `ω` (`omega_coefficient: 1, finite_offset: 0`) |
| `ord_omega_plus` | `fn(k: Int) -> Ordinal` | `ω + k` |
| `ord_omega_times` | `fn(n: Int) -> Ordinal` | `ω · n` |
| `ord_omega_times_plus` | `fn(n: Int, k: Int) -> Ordinal` | `ω · n + k` |
| `ord_lt` | `fn(a: Ordinal, b: Ordinal) -> Bool` | Ordine stretto lessicografico (`omega_coefficient` poi `finite_offset`); `false` se uno dei due operandi ha un componente negativo |
| `ord_eq` | `fn(a: Ordinal, b: Ordinal) -> Bool` | Uguaglianza strutturale per componenti (comprese le coppie non valide) |
| `ord_max` | `fn(a: Ordinal, b: Ordinal) -> Ordinal` | Massimo lessicografico; propaga un operando non valido se un lato non è valido |
| `ord_is_finite` | `fn(o: Ordinal) -> Bool` | `true` sse `o` è valido e `o.omega_coefficient == 0` |
| `ord_is_transfinite` | `fn(o: Ordinal) -> Bool` | `true` sse `o` è valido e `o.omega_coefficient > 0` |
| `ord_as_text` | `fn(o: Ordinal) -> Text` | Rende `"0"`, `"2"`, `"12"`, `"ω"`, `"ω+1"`, `"ω·2+1"`, ecc., oppure `"invalid"` quando uno dei due componenti è negativo |

### `MsfsLabel`, `MsfsCoordOrigin`, `MsfsCoord` e `MsfsTheoremCoord` {#msfslabel-msfscoordorigin-msfscoord-and-msfstheoremcoord}

Le dichiarazioni di coordinate distinguono la provenienza dell'etichetta
`(ν, τ)` di un framework (`tau == true` per intensionale, `false` per
estensionale) invece di fabbricare un'etichetta di fallback per i framework
sconosciuti:

- `MsfsLabel { public ordinal: Ordinal, public tau: Bool }` — un'etichetta di
  coordinata `(ν, τ)` valida.
- `MsfsCoordOrigin` — `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`.
- `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }` — associa un nome di
  framework alla sua provenienza (`msfs_coord(framework, ordinal, tau)`
  costruisce una voce `MsfsCoordOrigin.Supplied`; `coord_of(articulation)`
  cerca il framework dell'articolazione nel catalogo integrato).
- Funzioni di accesso: `coord_framework(c) -> Text`,
  `coord_origin(c) -> MsfsCoordOrigin`,
  `coord_label(c) -> Maybe<MsfsLabel>` (restituisce `Maybe.None` per
  `Unregistered`, `MetaClassifier` o ordinali negativi non validi forniti),
  `coord_as_text(c) -> Text` e `coord_eq(a, b) -> Bool`.
- `auto_induced_epsilon_coord(c)` preserva lo stesso `MsfsCoord`
  (verificato da `auto_induced_epsilon_coord_preserves(c)`).

| Framework | Origine / ν | τ |
| --- | --- | --- |
| `diakrisis` | `MetaClassifier` (etichetta non applicabile) | — |
| `actic.raw`, `zfc_two_inacc`, `hott`, `cubical`, `mltt`, `cic`, `eff`, `diakrisis_*`, `msfs_*` | `Catalogue(0)` | estensionale (`false`) |
| `bounded_arithmetic_v_0` .. `bounded_arithmetic_i_delta_0` | `Catalogue(0)` .. `Catalogue(5)` | estensionale (`false`) |
| `owl2_fs` | `Catalogue(1)` | intensionale (`true`) |
| `petz_classification` | `Catalogue(2)` | estensionale (`false`) |
| `arnold_catastrophe` | `Catalogue(2)` | intensionale (`true`) |
| `lurie_htt` | `Catalogue(ω)` | intensionale (`true`) |
| `connes_reconstruction` | `Catalogue(ω)` | estensionale (`false`) |
| `baez_dolan` | `Catalogue(ω + 1)` | intensionale (`true`) |
| `schreiber_dcct` | `Catalogue(ω + 2)` | intensionale (`true`) |
| Qualsiasi altro nome di framework | `Unregistered` (`coord_label` restituisce `Maybe.None`) | — |

`MsfsTheoremCoord { dependencies: List<MsfsCoord>, dependency_max: Maybe<MsfsLabel> }`
aggrega le dipendenze multi-framework di un teorema tramite
`theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord` e le rende tramite
`theorem_coord_as_text(t)`:

- `dependency_coords(t) -> List<MsfsCoord>` restituisce le coordinate di input
  in ordine (incluse ripetizioni e provenienza).
- `dependency_label(t) -> Maybe<MsfsLabel>` restituisce `Maybe.Some` con
  il massimo ordinale (`ord_max`) e la congiunzione di `tau` su tutti gli
  input quando `coords` non è vuoto e ogni dipendenza ha una `coord_label`
  valida; input vuoti o qualsiasi dipendenza priva di etichetta/non valida
  producono `Maybe.None`. Questo fold calcola un limite superiore delle
  dipendenze e non stabilisce mai un minimo di giudizio (`minimum_status=unproven`).

### `TranslationVerdict` {#translationverdict}

`TranslationVerdict` (`Morita`, `Strong`, `Moderate`, `Weak`,
`Untranslatable`; implementa `PartialEq`, `Eq`, `Clone`, `Copy`, `Display`,
`Debug`) classifica un punteggio di ostruzione tramite `verdict_of(obstruction: Float)`.
`verdict_as_text` rende tag in minuscolo (`"morita"`, `"strong"`, `"moderate"`,
`"weak"`, `"untranslatable"`), mentre `verdict_admits` restituisce `true` per
ogni variante eccetto `Untranslatable`.

| Ostruzione | `TranslationVerdict` | `verdict_admits` |
| --- | --- | --- |
| `<= 0.0` | `TranslationVerdict.Morita` | `true` |
| `(0.0, 0.05]` | `TranslationVerdict.Strong` | `true` |
| `(0.05, 0.20]` | `TranslationVerdict.Moderate` | `true` |
| `(0.20, 0.50]` | `TranslationVerdict.Weak` | `true` |
| `> 0.50` | `TranslationVerdict.Untranslatable` | `false` |

## Chiusura di congruenza (`core.theory_interop.congruence_closure`) {#congruence-closure-core-theoryinterop-congruenceclosure}

`core.theory_interop.congruence_closure` implementa la procedura di chiusura di
congruenza su termini ground di **Nieuwenhuis–Oliveras** sopra
`core.collections.union_find.UnionFindInt`. Il completamento di Knuth–Bendix è
evitato intenzionalmente perché può divergere; la chiusura di congruenza a
tabella delle firme su un DAG finito di termini ground termina sempre in al più
`O(|terms|)` round (ogni round calcola l'hash delle firme dei termini non
costanti `"symbol|c0,c1,..."` in `O(|terms| · α(|terms|) · arity_avg · log|terms|)`).

### Riferimento API {#api-reference}

| Tipo / Funzione | Firma / Campi | Semantica |
| --- | --- | --- |
| `Term` | `{ id: Int, symbol: Text, args: List<Int>, arity: Int }` *(campi privati)* | Nodo in un DAG di termini ground indicizzato da interi (`0..n`) |
| `term_new` | `fn(id: Int, symbol: Text, args: List<Int>) -> Term` | Costruisce un termine e memorizza `arity` nella cache |
| `term_is_constant` | `fn(t: Term) -> Bool` | `true` sse `t.arity == 0` |
| `term_syntactic_eq` | `fn(a: Term, b: Term) -> Bool` | Uguaglianza sintattica pre-chiusura su `symbol`, `arity` e `args` |
| `Equation` | `{ lhs: Int, rhs: Int }` *(campi privati)* | Uguaglianza in input `lhs ≡ rhs` su ID di termini |
| `equation_new` | `fn(lhs: Int, rhs: Int) -> Equation` | Costruisce un'equazione |
| `EquationSet` | `{ terms: List<Term>, equations: List<Equation> }` *(campi privati)* | Universo completo finito di termini ed equazioni da chiudere |
| `equation_set_new` | `fn(terms: List<Term>, equations: List<Equation>) -> EquationSet` | Costruisce un insieme di equazioni |
| `CongruenceClosure` | `{ uf: UnionFindInt, iterations_to_fixpoint: Int }` *(campi privati)* | Classi di equivalenza finali e conteggio delle iterazioni alla convergenza |
| `congruence_close` | `fn(eqs: EquationSet) -> CongruenceClosure` | Inizializza `UnionFindInt` con `eqs.equations` e itera le fusioni della tabella delle firme fino al punto fisso |
| `closure_representative` | `fn(c: &CongruenceClosure, t_id: Int) -> Int` | ID rappresentante canonico della classe di equivalenza di `t_id` |
| `closure_merged` | `fn(c: &CongruenceClosure, t1_id: Int, t2_id: Int) -> Bool` | `true` sse `t1_id` e `t2_id` condividono un rappresentante |

Assiomi `@framework(diakrisis, ...)` al confine fidato in `congruence_closure.vr`:
`congruence_close_terminates`, `congruence_close_sound`,
`congruence_close_complete` e `gauge_decidability_via_congruence_closure`.

### Esempio: derivazione di `f(a) ≡ f(b)` da `a ≡ b` {#example-deriving-f-a-f-b-from-a-b}

```verum
mount core.theory_interop.congruence_closure.{
    closure_merged,
    congruence_close,
    equation_new,
    equation_set_new,
    term_new,
};

fn main() {
    let t_a  = term_new(0, "a", []);
    let t_b  = term_new(1, "b", []);
    let t_fa = term_new(2, "f", [0]);
    let t_fb = term_new(3, "f", [1]);

    let eqs = equation_set_new([t_a, t_b, t_fa, t_fb], [equation_new(0, 1)]);
    let closure = congruence_close(eqs);
    assert(closure_merged(&closure, 2, 3));
}
```

## Stato {#status}

| File | Stato | Note |
| --- | --- | --- |
| `core.vr` | **partial** | [core-tests/theory_interop/core](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/core) copre `TheoryRegistry`, `load_theory`, `translate`, `check_coherence`, `audit_theory`, `audit_meta` e gli helper di verdetto |
| `protocol.vr` | **partial** | [core-tests/theory_interop/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/protocol) copre i parser dei parametri JSON-RPC 2.0, tutti e sei i metodi del server e i percorsi di errore `-32601`/`-32602`/`1001`/`1002` |
| `congruence_closure.vr` | **partial** | [core-tests/theory_interop/congruence_closure](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/congruence_closure) copre i costruttori `Term`, l'uguaglianza sintattica, la propagazione della congruenza di Nieuwenhuis–Oliveras e la convergenza al punto fisso |
| `coord.vr` | **partial** | `TranslationVerdict` ([core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord)) e `Ordinal` ([core-tests/theory_interop/coord_ordinal](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord_ordinal)) passano sotto l'interprete; le suite `MsfsCoord` / `MsfsTheoremCoord` sono tracciate separatamente |
| `bridges/` | **complete** | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) copre `MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT` e `registered_morita_pairs()`, e [core-tests/theory_interop/bridges/oc_dc_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges/oc_dc_bridge) copre `translate`, `inverse`, `canonicalize` e `decide_gauge_on_fragment`; `htt_to_owl2` è fedele sul frammento decidibile DL con 31 marcatori inversi parametrizzati da testimoni accoppiati 1-a-1 con `owl2_to_htt` |

## Vedi anche {#see-also}

- **[Stdlib → math](/it/docs/stdlib/math)** — le costruzioni sottostanti di ∞-topos, estensione di Kan, epistemiche e di Giry.
- **[Stdlib → action](/it/docs/stdlib/action)** — i tipi `Articulation` ed `Enactment` consumati da `oc_dc_bridge` e `coord`.
- **[Stdlib → proof](/it/docs/stdlib/proof)** — certificati di prova per i teoremi tradotti.
- **[Verifica → prove](/it/docs/verification/proofs)** — come i teoremi tradotti emergono come dichiarazioni `theorem` di Verum.
- **[Verifica → coordinate MSFS](/it/docs/verification/msfs-coord)** — audit operativi di coerenza delle coordinate.
- **[Verifica → OWL 2](/it/docs/verification/owl2)** — il lato OWL 2 del bridge `owl2_to_htt`.
- **[Verifica → assiomi di framework](/it/docs/verification/framework-axioms)** — audit dei confini `@framework` e `@framework_translate`.
- **[Verifica → actic-dual](/it/docs/verification/actic-dual)** — la dualità AC/OC realizzata da `oc_dc_bridge`.
- **[Ricettario → ragionamento OWL 2](/it/docs/cookbook/owl2-reasoning)** — esempio end-to-end di ragionamento ontologico.
