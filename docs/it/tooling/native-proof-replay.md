---
sidebar_position: 21
title: Replay nativo delle prove
description: "Documentazione Verum: Replay nativo delle prove."
locale: "it"
canonicalId: "tooling/native-proof-replay"
canonicalSha256: "ef1fabdbd9761853"
slug: "/it/docs/tooling/native-proof-replay"
---

# Replay nativo delle prove {#native-proof-replay}

`verum_proof` è l'implementazione portabile del verificatore nativo di termini di
Verum. Il kernel del compilatore riesporta questa implementazione, in modo che le
integrazioni embedded e i fruitori del compilatore utilizzino le stesse regole.
Il pacchetto non richiede il compilatore, LLVM o un risolutore SMT.

## Avvio rapido {#quick-start}

Esegui la controparte Verum eseguibile del giudizio di identità polimorfa verificato da `verum_proof` sotto `verum-native/1`:

```verum
/// Polymorphic identity — the executable counterpart to the `verum-native/1`
/// judgment `Pi(Type_0, Pi(x: Var 0, Var 1))`.
fn identity<A>(x: A) -> A {
    x
}

theorem additive_identity_right(n: Int)
    ensures n + 0 == n
{
    proof by auto
}

fn main() {
    assert_eq(identity(42), 42);
    assert_eq(identity("verum-native/1"), "verum-native/1");
    print(f"native proof term identity(42) = {identity(42)}");
}
```

## Giudizio esatto {#exact-judgment}

Il profilo `verum-native/1` ammette un giudizio chiuso `term : statement`. I suoi
termini supportano funzioni dipendenti, coppie dipendenti, universi e tipi di
identità con eliminazione. Le variabili utilizzano indici di de Bruijn. Le
variabili di universo nominate sono parametri formali; nessun assioma arbitrario
sui termini viene importato dai metadati.

Un giudizio contiene uno `statement` fornito in modo indipendente e un
`certificate` con `term`, `claimed_type` e `metadata` inerti. Lo `statement`
deve corrispondere esattamente al tipo dichiarato decodificato. Sia il
verificatore a sostituzione sia il verificatore per normalizzazione mediante
valutazione devono accettarlo. La verifica include la buona formazione del tipo
dichiarato, non solo il confronto con il tipo inferito.

Questo esempio completo dimostra che ogni tipo nel primo universo possiede una
funzione identità:

```json
{
  "profile": "verum-native/1",
  "statement": {"Pi": [{"Universe": 0}, {"Pi": [{"Var": 0}, {"Var": 1}]}]},
  "certificate": {
    "term": {"Lam": [{"Universe": 0}, {"Lam": [{"Var": 0}, {"Var": 0}]}]},
    "claimed_type": {"Pi": [{"Universe": 0}, {"Pi": [{"Var": 0}, {"Var": 1}]}]},
    "metadata": {}
  }
}
```

Salvarlo come `identity.json`, quindi eseguire dall'albero dei sorgenti Verum:

```sh
cargo run -p verum_proof --features process --bin verum-proof < identity.json
```

Il processo emette un unico report JSON. Un report riuscito presenta
`outcome: "accepted"`, `accepted: true`, `diagnostic: null`, il profilo logico e
un'identità derivata dai sorgenti esatti della verifica. I report registrano
inoltre i limiti di ammissione selezionati e, per il replay isolato, la policy di
processo richiesta e i limiti massimi installati dal sistema operativo. Un
fallimento termina con codice di uscita diverso da zero. L'identità del
verificatore supporta la riproducibilità; non costituisce una firma digitale né
una prova della correttezza (soundness) del verificatore.

## Uguaglianza definizionale {#definitional-equality}

Per una funzione dipendente, la conversione confronta i due lati rispetto allo
stesso argomento legato fresco. Ad esempio, se `g c` è una funzione, allora
`λx. g ((λy. c) x) x` e `g c` sono definizionalmente uguali. L'applicazione
interna si riduce a `c`. Sostituirla con `x` preserva una dipendenza reale,
quindi la sola riflessività non può stabilire tale uguaglianza per un `g`
arbitrario. Il profilo intensionale ammette la prima uguaglianza per
riflessività.

I parametri di universo variano in modo indipendente sui numeri naturali. Due
espressioni di livello sono uguali esattamente quando ogni assegnazione
attribuisce loro lo stesso valore. Ad esempio, `max(u, u + 1)` è uguale a
`u + 1`. Le espressioni `max(u, v)` e `u` differiscono quando `v > u`. Gli
offset compatti mantengono il proprio valore matematico attraverso il confine
degli interi su filo (wire).

## Estensionalità delle funzioni {#function-extensionality}

Il profilo separato `verum-native-funext/1` aggiunge l'estensionalità delle
funzioni dipendenti. Un termine `FunExt` fornisce `function_type`, `lhs`, `rhs` e
`pointwise`. Per un tipo funzione Π(x : A). B(x), il verificatore richiede che
entrambe le funzioni abbiano quel tipo e una prova di Id(B(x), lhs(x), rhs(x))
per ogni x. Produce quindi Id(Π(x : A). B(x), lhs, rhs). Sono supportati domini
arbitrari e famiglie di codominio dipendenti; testare un numero finito di input
non può fornire questa premessa.

Il verificatore deve selezionare esplicitamente il fondamento e il giudizio
deve nominare esattamente quel profilo:

```sh
cargo run -p verum_proof --features process --bin verum-proof -- \
  --foundation function-extensionality < extensional-judgment.json
```

I chiamanti embedded selezionano `Foundation::FunctionExtensionality` tramite
`process::replay_with_foundation`. Le API predefinite di replay e certificato
restano intensionali. I metadati e il nome di un profilo inviato non possono
abilitare da soli il principio aggiuntivo. Un report riuscito registra il profilo
selezionato.

Le prove di estensionalità rimangono opache: non si riducono alla riflessività,
nemmeno per estremi identici. La regola non aggiunge né la riflessione
dell'uguaglianza né l'irrilevanza delle prove. Sia gli algoritmi nativi sia il
verificatore Lean indipendente convalidano la premessa dipendente. La
formulazione diretta in Lean utilizza `funext`, il cui audit dei fondamenti
segnala `Quot.sound`. Questa è un'assunzione fondazionale esplicita, non un
assioma specifico del progetto né una prova della correttezza dell'intero
verificatore. L'elaborazione dai sorgenti sotto `verum-source-pi-id/1` rimane
intensionale; questa capacità nativa non aggiunge una tattica `funext` a
livello di codice sorgente.

## Contratti finiti per funzioni sorgente {#finite-source-function-contracts}

Il profilo esplicito `verum-source-finite/1` collega i corpi ordinari delle
funzioni alle rispettive clausole `requires` ed `ensures`. Ammette valori
booleani e tipi variante chiusi senza campi, variabili locali immutabili,
`match` completi senza guardie, condizionali e chiamate acicliche ad helper
locali, inclusi helper con contratto. I costruttori devono essere qualificati
dal rispettivo tipo dichiarante. Gli operatori di uguaglianza in questo profilo
confrontano booleani; le relazioni tra varianti possono utilizzare il pattern
matching.

Ad esempio, il ramo in `publish` stabilisce il requisito di `finish`:

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn publish(ready: Bool, accepted: Bool) -> Bool
    ensures result == (ready && accepted)
{
    if ready { finish(ready, accepted) } else { false }
}
```

Il produttore traduce ciascun corpo effettivo di funzione e ne associa il valore
calcolato a `result` nelle postcondizioni. Per ciascuna funzione con contratto
costruisce una prova che, per ogni combinazione di costruttori in ingresso, la
congiunzione delle precondizioni implica la congiunzione delle postcondizioni.
Ogni chiamata a un helper dotato di precondizione contribuisce con una prova
separata che il requisito vale ogniqualvolta quella chiamata viene eseguita.
Tali obblighi includono sia le chiamate nei contratti sia le chiamate nei corpi
delle funzioni.

Gli obblighi seguono la valutazione: `if`, `match`, `&&` e `||` proteggono i
rami che selezionano; gli argomenti delle funzioni e gli inizializzatori locali
restano eager anche se i loro valori non sono utilizzati. Le clausole di
contratto formano una congiunzione ordinata in corto circuito. Una chiamata usata
per valutare una precondizione non può assumere tale precondizione né una
clausola successiva. Un helper privo di `requires` deve giustificare le proprie
chiamate per ogni input, anche quando il chiamante fornisce un argomento
costante.

L'induzione dipendente completa fornisce tutti i casi di input; entrambi i
verificatori nativi convalidano le foglie per riduzione. I contratti degli
helper, i requisiti delle chiamate e il contratto della funzione selezionata
formano un unico pacchetto di prova bilanciato a coppie dipendenti. Ogni
componente deve superare la verifica: `ensures true` non può nascondere una
chiamata non valida o una promessa falsa di un helper. Né un risultato booleano
sull'host né un campo di stato di un obbligo sostituisce l'evidenza. Il replay
indipendente in Lean verifica lo stesso certificato e la traduzione diretta in
Lean verifica i termini di prova emessi.

Inviare l'esempio completo come `source` in una richiesta con
`"profile": "verum-source-finite/1"` e `"declaration": "publish"`:

```sh
cargo build --locked -p verum_source_proof --bin verum-source-replay
target/debug/verum-source-replay --worker < request.json
```

Per verificare se le precondizioni ammettono un qualsiasi input, usare
`verum-source-replay --check-requires < request.json` con un worker che supporti
questa opzione. Selezionare `finish` nell'esempio sopra. Un testimone deve avere
`ready = true`. Leggere `implementation.requires_evidence.status` separatamente
dal verdetto sul contratto. Il valore `inhabited` include una tupla di
argomenti verificata, `empty` dimostra che nessuna tupla soddisfa il requisito e
`inconclusive` lascia la questione aperta. La selezione di `publish` produce
`unconditional` poiché non ha una precondizione in ingresso.

Un report riuscito include il giudizio chiuso, la funzione tradotta e il suo
tipo, gli hash esatti di sorgente e dichiarazione, e gli hash delle
dichiarazioni di helper e tipi usati dalla prova. Le voci di
`implementation.obligations` localizzano ciascun componente del pacchetto per
proprietario, tipo e, per gli obblighi di chiamata, intervallo esatto della
chiamata e chiamato. Un componente fallito identifica la chiamata o il contratto
della funzione nell'intervallo sorgente diagnostico. La funzione selezionata
deve avere una postcondizione esplicita. I costrutti non supportati vengono
rifiutati anche in argomenti inutilizzati o rami irraggiungibili. L'esaurimento
di un budget di input, di prova, di processo o di output è inconcludente; non
stabilisce mai né una prova né un controesempio.

Eseguire `verum-source-replay --supervised < request.json` per monitorare il tempo trascorso e la memoria residente del processo figlio. Usare `--supervised --check-requires` per verificare anche le precondizioni. La ricevuta `verum-source-supervised/1` riporta i limiti richiesti in `worker.requested` e quelli confermati dal sistema operativo in `worker.installed`. In assenza di conferma, `worker.installed` vale `null`.

Consultare prima il risultato complessivo in `outcome`. Il supervisore distingue tra esaurimento delle risorse (`resource_exhausted`), rifiuto (`rejected`) e mancato supporto (`unsupported`). Una verifica incompleta delle precondizioni esclude `accepted` anche se il contratto è dimostrato. Il campo `report` contiene il risultato diretto quando disponibile. La verifica nativa avviene nel processo che verifica il codice sorgente, quindi `report.native.worker` vale `null`. Per ottenere una ricevuta nativa separata, inviare `report.judgment` a `verum-proof`.

La [fixture di transizione](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/finite_transition.vr)
esprime la preservazione dell'invariante e il raffinamento puntuale come
ordinarie funzioni Verum. La [fixture con chiamate contrattate](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr)
aggiunge helper annidati e chiamate protette da guardia. Entrambe includono
verifiche eseguibili su tutti gli input che soddisfano le rispettive
precondizioni al punto di ingresso.

La prova stabilisce i contratti sorgente tradotti sotto precondizioni esplicite.
Non stabilisce che tali precondizioni siano soddisfacibili né che i contratti
catturino ogni requisito desiderato. Le definizioni degli helper restano nella
computazione tradotta; non si tratta di riutilizzo opaco di prove tra moduli.
L'elaboratore dei sorgenti fa parte del confine di fiducia; l'abbassamento del
compilatore, il comportamento eseguibile, la proprietà sullo heap, lo scheduling
e la liveness richiedono argomenti di corrispondenza separati. Il profilo
rifiuta aritmetica, mutazione, ricorsione, chiamate esterne e dichiarazioni con
attributi o dipendenti dal contesto. Le specifiche circolari vengono rifiutate
insieme ai corpi ricorsivi. In Studio, aprire **Opzioni di esecuzione**,
selezionare **Contratto di funzione finita** sotto **Ambito di prova** e
inserire il nome della funzione sotto **Dichiarazione di prova**.
**Verifica una dichiarazione** utilizza esattamente quel profilo;
**Teorema logico** seleziona il profilo separato per i teoremi intensionali.
Gli strumenti agente revisionati accettano la stessa selezione esplicita
`proof_profile`.

## Osservazioni reversibili e letture {#reversible-observations-and-readouts}

La batteria di replay `verification/certificates/check_adaptive_observation.py`
verifica leggi universali per aggiungere un'osservazione XOR conservandone la
sorgente, recuperare lo stato originale applicando due volte il sollevamento
(lift) e trasportare una lettura attraverso un raffinamento dimostrato. Le
letture parziali preservano l'intero valore Option, inclusa l'assenza. Un
teorema a fibre separate dimostra perché un'osservazione che fonde target
distinti non può ricostruirli entrambi.

Queste prove quantificano su tipi e funzioni arbitrari con livelli di universo
indipendenti. Le leggi sul sollevamento a valori di funzione utilizzano il
fondamento estensionale esplicito; le altre leggi rimangono intensionali. I
controlli rifiutano la cancellazione della sorgente, la ricostruzione di bit
arbitrari tramite una lettura costante e l'omissione dell'evidenza richiesta. Il
corrispondente sorgente Lean è `VerumExternalReplay/AdaptiveObservation.lean`.
Nessuno dei due replay stabilisce una traduzione di codice a runtime, un
registro fisico finito, il costo di esecuzione o garanzie di rischio statistico.

## Fattori osservazionali condizionati dalle azioni {#action-conditioned-observational-factors}

Il modulo Lean di replay [ActionQuotient](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ActionQuotient.lean)
verifica una proiezione da stati concreti a stati astratti. Il suo contratto
`Factor` preserva il risultato di ogni azione e di ogni interrogazione, inclusa
l'indefinitezza semantica. Queste leggi a un passo preservano il comportamento
sotto ogni sequenza finita di azioni. Gli stati concreti possono essere infiniti:
una proiezione di contatore dimostrata universalmente può comunque avere uno
spazio degli stati astratto finito.

`check_sound` richiede la copertura completa di stati concreti, azioni e
interrogazioni. Una verifica riuscita su righe campionate non fornisce tale
copertura. Per un dominio infinito, il contratto necessita di una prova
universale o di una restrizione giustificata a un invariante chiuso.
L'esaurimento del verificatore e la sospensione per risorse restano
inconcludenti; non possono sostituire l'indefinitezza semantica.

Uno spazio degli stati finito non implica un orologio finito autonomo. Un
trasduttore a un solo stato può fare eco a un'età esterna illimitata.
`Separating` richiede inoltre che stati astratti distinti abbiano un
comportamento futuro distinguibile; identifica classi comportamentali
nell'immagine della proiezione, senza dimostrare la raggiungibilità di tutti gli
stati astratti. La divisibilità dell'orologio necessita di un'azione di fase
commutante e di un orologio del mondo chiuso dimostrato. Collegarne il periodo
all'ordine di un gruppo di unità richiede un argomento separato di teoria dei
gruppi e corrispondenza dell'implementazione.

[WorldDescent](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WorldDescent.lean)
include l'ambiente sorgente nello stato concreto. Un testimone richiede la
copertura del mondo dichiarato, la concordanza delle azioni completate con le sue
transizioni e la preservazione di ogni lettura. Trasporta quindi tutte le
relazioni di azione del mondo, incluse le azioni identità, verso l'osservatore.
La dipendenza da input esterni può essere valida quando tali input rispettano
questo contratto. Una lettura dell'età assoluta non può discendere a una fase
periodica se due età con quella fase hanno valori di lettura diversi. La
divisibilità dell'orologio richiede inoltre un incremento di fase dimostrato e la
chiusura effettiva del mondo; un ciclo interno del programma da solo non
fornisce nessuno dei due.

Queste sono prove su modelli Lean. Non certificano un eseguibile arbitrario, una
rappresentazione appresa, l'acquisizione entro un budget né la corrispondenza
con un mondo esterno. Non sono tattiche aggiuntive di prova sui sorgenti né un
passo automatico di verifica da Rust a Verum.

## Riutilizzo dell'evidenza di esecuzione {#reusing-execution-evidence}

Il modulo Lean [ReadEvidence](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ReadEvidence.lean)
dimostra la concordanza completa del report per l'esistente modello finito di
esecuzione di primitive/chiamate. A parità di codice, semantica delle primitive,
limiti e utilizzo iniziale, gli input devono concordare soltanto sull'impronta
conservativa degli input del modello. Tale impronta include gli operandi in
ingresso di ogni istruzione, incluse le chiamate eager e le istruzioni i cui
risultati non sono utilizzati. Gli input mancanti restano distinti dai valori
presenti. Il teorema preserva gli arresti, tutti i registri conservati,
l'utilizzo e i diagnostici, anziché il solo output selezionato.

Il modello utilizza il proprio contatore limitato specificato e non copre
istruzioni native di salto o fold. Una traccia a runtime che registri l'intero
ambiente di input necessita di una concordanza più forte di quella fornita da
questa impronta. Il riutilizzo nativo richiede inoltre proprietà semantica
immutabile, controlli di interfaccia e ciclo di vita specifici del destinatario e
selezione riuscita della radice. Riutilizzare evidenza di esecuzione storica non
conta come eseguire nuovamente il programma: un adattatore deve contabilizzare
separatamente l'effettiva esecuzione condivisa e il lavoro di ammissione del
destinatario. Queste prove non installano una cache a runtime né certificano un
adattatore esterno arbitrario.

[ReadReuse](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ReadReuse.lean)
collega questa impronta alla semantica esistente di binding degli input. Il
certificato calcolato può escludere stato o porte esterne selezionate soltanto
quando nessun operando in ingresso eseguito in modo eager vi fa riferimento.
Un'istruzione inutilizzata che può fallire contribuisce comunque all'impronta.
Una lettura a un taglio e a un'interrogazione fissi può mantenere il proprio
valore mentre una porta esclusa di prefisso rivelato cambia; le letture
dipendenti dal prefisso non soddisfano quel certificato. Slot di binding validi
rispetto ai costruttori e la larghezza di input verificata implicano il successo
del binding nel modello puro di valori; il successo del binding non deve essere
assunto separatamente. Tutte le porte rilevanti devono concordare, incluso il
fatto che un valore sia presente. Con larghezze di input uguali, stessa
interfaccia e stesso budget iniziale, il modello preserva anche l'intero
risultato di ammissione, il report di esecuzione e il budget risultante, inclusi
i rifiuti. Il completamento riuscito e l'output selezionato dimostrano quindi lo
stesso valore nell'esistente abbassamento tipizzato puro.

Questo modello di binding proietta valori; non esegue codice di clonazione
esterno. Un'implementazione nativa può clonare ogni slot di binding, incluse le
porte inutilizzate. Un'implementazione arbitraria di `Clone` in Rust può andare
in panic o alterare stato osservabile, e un solo vincolo `Copy` non impedisce
un'implementazione personalizzata di `Clone`. L'indipendenza delle istruzioni
non stabilisce pertanto la piena indipendenza delle chiamate native. Clonazione,
confronto delle interfacce, allocazione e tracce catturate richiedono una propria
corrispondenza di implementazione.

Ciò consente di ragionare sulla condivisione di un valore letto con successo
tra candidati osservatori distinti. Ciascun candidato mantiene il proprio
dominio di aggiornamento, taglio, nome, prezzo ed evidenza. Valori letti uguali
non trasferiscono una capability `Reading` tra tagli, e un fallimento di
aggiornamento successivo appartiene al proprio candidato. Il rifiuto per risorse
non può essere memorizzato nella cache come indefinitezza semantica. Il teorema
non fornisce alcuna cache a runtime né il permesso di aggirare l'ammissione del
destinatario; implementare il riutilizzo richiede comunque proprietà nativa e
corrispondenza contabile.

## Supporto di dominio e scansioni mantenute {#domain-support-and-retained-scans}

[DomainSupport](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/DomainSupport.lean)
separa le leggi generali sul supporto da un modello finito esportato di
transizione memoizzata. Le leggi generali preservano il supporto sotto output
puntualmente uguali, combinano predicati di caso separati per congiunzione e
compongono una scansione parzialmente accumulata con il suffisso rimanente. Il
riutilizzo richiede una chiave di dominio esatta e una voce mantenuta il cui
valore sia il supporto degli stessi output figli immutabili.

Intersecare **supporti di caso** è diverso dall'intersecare bitset di dominio.
Un bitset di output pari a `3` interseca sia il dominio `1` sia il dominio `2`,
mentre quei due domini hanno intersezione vuota. Sostituire i due controlli di
supporto con un unico controllo sul dominio intersecato scarterebbe un caso
valido.

Il replay congelato `synarc-domain-support-native-v1` verifica passi memoizzati
unari catturati, variazioni locali del conteggio delle celle, rifiuti addebitati
e stati di continuazione. Mantiene l'ambito di quel formato di esportazione; non
certifica progetti sostitutivi del produttore. I totali per corsie di produttore
non registrate sono verificati per coerenza aritmetica, non ricostruiti
dall'esecuzione. Il controllo sul proprietario esterno riguarda il confine
esistente di appiattimento. Queste osservazioni finite e leggi algebriche
generali non stabiliscono lo scheduling, il comportamento di allocazione né un
raffinemento universale del codice Rust.

L'adattatore `synarc-domain-incidence-native-v2` verifica una rappresentazione
diversa: gruppi immutabili di posizioni originali dei costruttori, indicizzati
per dominio esatto dell'argomento. [DomainIncidence](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/DomainIncidence.lean)
dimostra che il raggruppamento preserva ogni posizione indicizzata e la sua
molteplicità. Il piano catturato deve essere uguale al raggruppamento canonico
delle posizioni originali consumate, incluso il loro ordine. Il replay
dell'espansione verifica maschere di caso parziali e complete, il salto di gruppi
vuoti, le continuazioni figlie possedute, i rifiuti addebitati e le variazioni
locali delle celle mantenute.

Questa esportazione descrive costruttori unari. Registra cursori di espansione e
conteggi di celle, ma non il contenuto dello slab accodato da Rust. Tali
osservazioni non dimostrano pertanto la scrittura di pubblicazione, il
comportamento ad arità superiore né implementazioni sostitutive del produttore.
Le leggi generali di raggruppamento e le osservazioni native finite mantengono
questi ambiti distinti.

## Osservazioni su commit di accodamento e passaggio di consegne {#append-commitment-and-handoff-observations}

L'[adattatore di append-handoff](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_append_handoff_export.py)
verifica i formati di osservazione espliciti
`synarc-causal-constructor-native-v4` e `synarc-causal-constructor-native-v5`.
Verifica che l'indice del catalogo sia consolidato (committed) prima che
un'espressione venga consegnata, che una transazione pendente mantenga la
propria identità e i normali cursori di scheduling e che i passi rifiutati
preservino ogni campo di snapshot registrato. Il proprietario e gli output emessi
devono corrispondere allo stesso arrivo osservato in precedenza
dall'indicizzatore. L'uguaglianza degli snapshot utilizza dati esatti, non
l'uguaglianza dei digest né un flag di successo fornito dal produttore.

Le [leggi generali sul passaggio di consegne](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/AppendHandoff.lean)
enunciano le condizioni della funzione di passaggio di consegne proiettata. Il
formato più vecchio registra un flag `append_ready` senza il cursore necessario
per derivarlo. Il formato più nuovo esporta sia il cursore grezzo di risveglio
sia il proprietario pendente del catalogo. Il suo [modello di risveglio](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WakeHandoff.lean)
deriva la prontezza dall'indice pendente, dalla lunghezza consolidata del
catalogo e dall'attraversamento completato dei costruttori. Il replay verifica
l'azzeramento del cursore al commit, ogni visita pagata e aggiornamento di
costruttore e la sequenza ordinata completa delle visite prima del passaggio di
consegne. L'induzione dimostra che una sequenza completata visita esattamente gli
indici dei costruttori in ordine, senza visite saltate o ripetute.

Il proprietario pendente deve concordare con lo stesso arrivo indicizzato e con
il proprietario emesso. Durante l'indicizzazione, la registrazione visualizzata
di un costruttore può cambiare perché è una ricerca nella banca delle
registrazioni in crescita. Il replay verifica tale ricerca rispetto alla banca
registrata separatamente dai campi mantenuti del costruttore.

Entrambi i formati descrivono osservazioni finite congelate. Il replay conserva le
identità di sorgente, binario, esportazione e ricevuta e verifica controlli di
mutazione indipendenti. Non produce un certificato nativo Verum né dimostra
esecuzioni arbitrarie di Rust. Stato di runtime nascosto, comportamento di
allocazione, semantica delle espressioni e corrispondenza universale
dell'implementazione richiedono evidenza aggiuntiva. Il successo per questa
esportazione limitata non implica che gli altri test dello stesso produttore
superino la verifica. Implementazioni modificate del produttore restano
obiettivi di verifica separati.

La [prova di fusione derivata dai sorgenti](https://github.com/verum-lang/verum/blob/main/verification/external/rust_mir/check_constructor_merge.py)
va oltre queste osservazioni per l'effettivo metodo `merge` del costruttore.
Compila dichiarazioni invariate di metodi e tipi dai sorgenti nativi conservati.
I metadati di rustdoc vengono verificati rispetto a testimoni esaustivi di campi
e varianti compilati con la configurazione MIR nativa: il `cfg(doc)` implicito
di rustdoc non deve alterare il layout ammesso. Il MIR del metodo selezionato
deve rimanere identico quando questi testimoni sono presenti. Lean verifica
l'uguaglianza completa dei record per input arbitrari e campi mantenuti. Lo
stesso modello di risveglio accetta un frame mantenuto arbitrario, quindi la
prova collega l'azzeramento dell'implementazione al modello quando la sua
condizione abilitante è soddisfatta. Nessuna premessa assume che i campi non
toccati siano stati preservati.

Il profilo del biglietto di nascita estrae anche l'effettivo getter condiviso
`idle`. Il suo risultato è il flag esplicito di riposo; il solo nome della fase
non stabilisce l'idoneità. La prova compone quel getter con l'azzeramento e
preserva l'intero frame di biglietto di costruzione, biglietto ammesso, biglietto
attivo, heap e tupla. Questo è un risultato di primitiva per singola visita. Il
completamento del ciclo di risveglio Rust circostante resta un obbligo di
corrispondenza separato.

I campi portatori di proprietà restano valori arbitrari, anziché sostituti di
contenitori vuoti. Il frontend rifiuta operazioni su campi non interpretati e
conserva le scritture precedenti a un panic di aritmetica controllata. Le
mutazioni semantiche compilate devono produrre controesempi. Questa prova di
primitiva assume un riferimento esclusivo valido e ripone fiducia nella
selezione dei sorgenti revisionata, nel compilatore Rust e nel traduttore MIR,
inclusi i suoi controlli nativi sui metadati. Questo adattatore di estrazione
sperimentale è uno strumento di verifica esterno, non il kernel di prova di
Verum né un certificato nativo Verum. Non dimostra ancora l'indicizzazione sullo
heap circostante, il conteggio dei riferimenti, il ciclo di risveglio, lo
scheduler o il codice macchina. I controlli nativi sull'allocazione sono controlli
finiti separati; non stabiliscono tali affermazioni universali.

## Valori condivisi nelle esportazioni esterne {#shared-values-in-foreign-exports}

Il [codec dell'osservatore acquisito](https://github.com/verum-lang/verum/blob/main/verification/external/lean/acquired_export_codec.py)
accetta alberi di valori storici e il formato esplicito a grafo
`synarc.value-dag.v1`. Un `ValueDag` ha radice zero e una tabella dei nodi non
vuota. I figli delle coppie fanno riferimento a indici interi locali dei nodi;
gli altri nodi usano i codec esistenti rigorosi per le foglie. Ogni nodo deve
essere raggiungibile. Cicli, indici esterni, indici booleani, nodi grafo
annidati e campi inattesi vengono rifiutati. I riferimenti in avanti e
all'indietro sono validi quando il grafo è aciclico.

L'estrazione utilizza un attraversamento iterativo ed emette un binding Lean
condiviso per nodo, evitando l'espansione in un albero esponenzialmente più
grande. Gli indici dei nodi e la condivisione dell'allocazione non sono identità
semantiche: condividere una foglia e allocare due foglie uguali può rappresentare
lo stesso valore. L'uguaglianza dei valori è verificata nel modello Lean, non
inferita dall'uguaglianza JSON. L'estrazione compatta non limita il costo della
successiva normalizzazione o delle prove di uguaglianza. In particolare, un grafo
condiviso profondo può superare la convalida strutturale mentre la definizione
Lean emessa eccede il budget di ricorsione o di memoria. Un tale replay è
inconcludente: l'accettazione strutturale, la riesportazione identica byte per
byte e prove di uguaglianza riuscite più piccole non possono sostituire la
verifica semantica incompiuta.

Il verificatore periodico del confine dell'incumbent convalida la codifica del
valore di ciascun taglio mentre ne verifica il confine e la proiezione di
proprietà. Non esegue il replay delle transizioni di valore della VM. Una
verifica strutturale riuscita non fornisce pertanto alcuna prova di tali
transizioni né dell'intera implementazione nativa.

## Continuazione esatta del banco dei conteggi {#exact-count-bank-continuation}

Il modulo Lean [CountBank](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/CountBank.lean)
dimostra che l'accodamento di righe accettate concorda con la somma dei
relativi banchi dei conteggi etichettati. Collega tali banchi allo scorer
categorico esistente, sicché calcolare il punteggio dei conteggi fusi concorda
con il calcolo del punteggio delle righe concatenate. Un censimento completo
delle celle può cambiare ordine; etichette, molteplicità e l'alfabeto dichiarato
devono rimanere esatti. Il supporto delle celle distinte si combina tramite
unione insiemistica, non sommando le cardinalità.

I rapporti finali sono insufficienti per la continuazione: due prefissi con lo
stesso punteggio possono ottenere punteggi diversi dopo la stessa osservazione
successiva. Il modello include controesempi per identità di cella perse,
evidenza duplicata e predittori azzerati indipendentemente. Il suo teorema di
corrispondenza per passo riuscito accetta qualsiasi rappresentazione di
archiviazione che dimostri la legge di ricerca-aggiornamento.

[CountBankOwnership](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/CountBankOwnership.lean)
aggiunge una giunzione controllata per riepiloghi di intervalli fisici di
osservazione. Entrambi i riepiloghi devono avere lo stesso proprietario, che
identifica un registro immutabile di input e una revisione compatibile di
partizione/classificatore. Ogni intervallo deve essere disgiunto, inclusi gli
intervalli già presenti in uno dei due input. Due rami contenenti lo stesso
prefisso non vuoto vengono rifiutati; valori uguali in posizioni fisiche diverse
contribuiscono comunque separatamente. Le suddivisioni controllate rifiutano
tagli esterni all'intervallo originale, e la giunzione di banchi prefisso/delta
validi recupera il banco non suddiviso.

Il teorema sulla giunzione accettata preserva conteggi esatti e molteplicità
fisica delle osservazioni quando i riepiloghi in ingresso corrispondono a quel
registro e a quel classificatore. La giunzione conserva l'ordine fornito degli
intervalli; l'equivalenza delle tabelle dei conteggi non autorizza a riordinare
gli eventi fisici né a trattare il replay come esecuzione originale. Un
adattatore esterno deve stabilire l'effettiva identità del proprietario, la
corrispondenza degli input, la gestione dell'overflow dei contatori finiti, la
precedenza tra allocazione e rifiuto e la durata di vita dell'evidenza. Lo
stato di esecuzione pendente rimane un obbligo separato. Queste sono leggi di
replay in Lean, non tattiche aggiuntive di prova sui sorgenti Verum né una cache
a runtime.

Per un massimo esatto sulle partizioni che preservano un istogramma completo
degli esiti, consultare [Massimo KT a conteggio fisso](../architecture/verification-pipeline.md#fixed-count-kt-maximum).
I suoi certificati nativi universali e il replay indipendente dei termini in
Lean sono distinti dalle verifiche su esportazioni finite congelate e dalle
prove di implementazioni esterne.

## Aggiornamenti esatti online del punteggio {#online-exact-score-updates}

[OnlineScore](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/OnlineScore.lean)
dimostra gli aggiornamenti incrementali direttamente dall'esistente scorer
categorico finito. Per un alfabeto fisso di dimensione `K`, totale di contesto
precedente `N` e conteggio del simbolo selezionato precedente `n`, il
moltiplicatore KT è `(2n + 1) / (2N + K)`. Il moltiplicatore empirico di
verosimiglianza del genitore è
`((n + 1)^(n + 1) / n^n) × (N^N / (N + 1)^(N + 1))`, con `0^0 = 1`. Di
conseguenza, una prima osservazione ha moltiplicatore di verosimiglianza del
genitore pari a uno e moltiplicatore KT pari a `1 / K`.

Lo stesso moltiplicatore può essere fattorizzato come `(n + 1) / (N + 1)` per
`((n + 1) / n)^n` per `(N / (N + 1))^N`. L'uguaglianza esatta e la positività
delle sue fasi sono dimostrate. Un esponente zero salta la propria fase prima di
costruire la base: `n = 0` creerebbe altrimenti un denominatore nullo, e `N = 0`
un numeratore nullo che un cursore a rapporto positivo deve rifiutare. La
fattorizzazione specifica un valore, non un limite sul lavoro aritmetico o
sull'archiviazione.

Entrambi i punteggi mantengono il KT del figlio al numeratore. La compressione
moltiplica per il fattore KT del figlio selezionato diviso per il fattore KT del
suo genitore; il punteggio predittivo divide invece per il fattore di
verosimiglianza del genitore. I conteggi selezionati vengono letti prima
dell'incremento. Il teorema sull'intero banco preserva ogni altra cella, e un
figlio vuoto appena allocato contribuisce uno prima della sua prima
osservazione. Una legge multiriga trasporta la corrispondenza attraverso un
aggiornamento ammesso esistente, preservando denominatori positivi. I rifiuti
restano permanenti (sticky) attraverso la semantica di continuazione condivisa;
scartare una riga rifiutata non può produrre un punteggio riuscito.

Queste leggi razionali esatte consentono a un'implementazione nativa di evitare
la copia dell'intero banco semplicemente per ricalcolare un punteggio. Non
eliminano i conteggi mantenuti, non stabiliscono un limite di memoria né
certificano una migrazione nativa. Un adattatore deve preservare l'alfabeto
congelato, l'associazione figlio-genitore, i vecchi conteggi, la molteplicità
dei campioni e il comportamento di ammissione. L'overflow degli interi macchina,
i costi dell'aritmetica a precisione arbitraria, la sospensione e l'allocazione
restano obblighi separati. Il comparatore finito rimane un oracolo di
convalida indipendente.

[ExactPackets](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ExactPackets.lean)
dimostra che le molteplicità complete dei fattori possono essere raggruppate in
potenze razionali esatte. Il raggruppamento deve preservare ogni fattore
originale e la sua molteplicità. Esponenti comuni possono essere semplificati in
un quoziente quando il fattore condiviso è strettamente positivo; le probabilità
assolute restano separate. Queste leggi assumono un unico modello fisso lungo
l'intero calcolo. Fattori di probabilità uguali non rendono intercambiabili le
posizioni di osservazione: gli aggiornamenti del banco dei conteggi devono
conservare le loro chiavi complete. L'enumerazione nativa, i limiti interi, i
costi di esecuzione e la pubblicazione dopo il completamento riuscito richiedono
verifiche di corrispondenza separate.

## Traduzione di programmi e budget di risorse {#program-translation-and-resource-budgets}

`verification/certificates/check_resource_transfer.py` verifica traduzioni
esatte tra semantiche parziali di programmi. Gli embedding di programma, input e
output hanno tipi indipendenti. La composizione preserva l'assenza semantica e i
risultati riusciti; riflettere un particolare valore riuscito richiede un
embedding di output iniettivo. L'assenza semantica è distinta dalla sospensione
operativa.

Una mappa monotona del budget trasporta un limite di costo esplicito. Le mappe
scalari del budget si compongono solo quando entrambi i contratti usano la stessa
semantica di costo accumulato, inclusi gli addebiti dichiarati per traduzione,
ricerca, acquisizione di librerie ed esecuzione. Una mappa decrescente non può
giustificare lo scarto di lavoro già pagato.

Il modello separato del lavoro pagato trasporta una coppia `(A, B)`: lavoro di
acquisizione già pagato e budget di esecuzione residuo. Passi successivi con
overhead `a`, `b` e mappe di esecuzione `f`, `g` producono
`(A + a + b, g(f(B)))`. Il lavoro pagato non diminuisce mai e l'esecuzione entro
il budget finale fornisce un limite sull'intera vita pari a
`A + a + b + g(f(B))`. Questa contabilità additiva non descrive il picco di
memoria; ciascuna dimensione di risorsa necessita della propria legge di
composizione.

Sia i verificatori nativi sia il replay indipendente in Lean verificano i
termini. Il sorgente corrispondente è
`VerumExternalReplay/ResourceTransfer.lean`. Il trasporto puntuale della perdita
richiede perdite compatibili sugli esiti terminali esatti. Un'aggregazione fissa
di tali perdite è preservata sotto il fondamento esplicito di estensionalità
delle funzioni. Questi contratti non stabiliscono misure di costo a runtime,
ricerca ottimale, approssimazione probabilistica o validità statistica. I
controlli di corruzione rifiutano overhead cancellato, lavoro pagato scartato e
sostituzione dell'assenza con il successo.

## Proprietà condivisa delle allocazioni {#shared-allocation-ownership}

`VerumExternalReplay/ResourceLedger.lean` è un modello esterno in Lean della
contabilità delle allocazioni condivise. Uno slot denota un'allocazione; gli
alias modificano il suo conteggio dei riferimenti senza duplicarne l'addebito in
byte. Il rilascio finale rimuove l'addebito. La memoria sostitutiva coesiste con
la vecchia allocazione fino al rilascio, sicché il rollback preserva il picco
registrato. Il poisoning blocca nuove ammissioni pur mantenendo l'autorità
esistente di alias e rilascio. La ripresa preserva l'identità della computazione
fornita quando valgono le sue condizioni di conto e capacità.

`VerumExternalReplay/ResourceWake.lean` modella il consumo di un'attesa idonea
prima del lavoro ripreso. Successive variazioni di capacità non possono
riattivare quel gate consumato. Le attese di allocazione ancora bloccate e i
confini invariati di sola evidenza restano bloccati. La prontezza non riserva
capacità né garantisce il progresso: un altro proprietario o la continuazione
ripresa può consumarla, richiedendo un nuovo rifiuto.

`VerumExternalReplay/AdmissionRound.lean` separa le visite in coda dallo slot
attivo. Il suo debito matematico esatto può superare una parola macchina di uno
senza causare wrapping nei contatori memorizzati. Le prove stabiliscono la
contabilizzazione delle visite e somme diagnostiche controllate; la copertura
FIFO dei proprietari resta un obbligo separato del chiamante.

`VerumExternalReplay/PaidPrefix.lean` traccia la successiva identità esatta in
un prefisso congelato di membri append-only. Il completamento implica una visita
con pagamento positivo per ogni identità catturata. Visite non pagate, duplicate
e fuori ordine non possono soddisfare identità non visitate. Il chiamante nativo
deve preservare tali identità e fornire effettivi dispatch pagati; la prova non
implica progresso semantico né che lo scheduler effettuerà eventualmente il
dispatch di ogni membro.

Il modello mantiene esplicito il massimo di byte rappresentabile. L'adattatore
di esportazione nativa
`verification/external/lean/check_resource_ledger_export.py` confronta snapshot
congelati dei conti con operazioni dimostrate di prenotazione, concessione,
alias e rilascio. Verifica quota, byte trattenuti, picco, addebiti di classe e
conteggio delle prenotazioni, mantenendo l'esatto massimo senza segno a 64 bit.
Il gate di regressione ricompila il modello in isolamento, esegue l'audit degli
assiomi dei teoremi e richiede il rifiuto semantico delle osservazioni alterate.
L'esaurimento del verificatore non conta come un'affermazione falsa rifiutata.

Queste sono leggi del modello e verifiche finite di corrispondenza, non
certificati portabili nativi di Verum né una prova dell'intera implementazione
esterna. Contatori diagnostici dei rifiuti, metadati dell'allocatore,
archiviazione dei payload annidati, memoria totale di processo e liveness dello
scheduler sono al di fuori di questa proiezione contabile. L'unboxing descrive
il payload dopo che il suo predicato di prontezza ritorna; non assume la purezza
della callback. Nuove modifiche a runtime richiedono nuove esportazioni legate
ai sorgenti prima di rivendicare la corrispondenza.

## Limitazione dell'informazione da una partizione binaria finita {#bounding-information-from-a-finite-binary-partition}

`VerumExternalReplay/BinaryPartitionKT.lean` modella la predizione binaria
fissa di Krichevsky–Trofimov con probabilità razionali esatte. Per qualsiasi
partizione finita di osservazioni, dimostra che la verosimiglianza
condizionata divisa per la verosimiglianza del genitore è al più il coefficiente
binomiale `C(n, k)`, dove `n` conta tutte le osservazioni e `k` conta gli esiti
positivi. La separazione degli esiti in celle pure raggiunge il limite. Il
modello dimostra anche la ricorrenza della predizione e la positività della
probabilità del genitore.

I soli esiti positivi non limitano il guadagno informativo. Quattro osservazioni
positive e quattro negative suddivise in celle pure danno un rapporto di
verosimiglianza pari a 70; mescolare gli stessi conteggi in due celle bilanciate
dà 18/35. I costi di denominazione restano parte del confronto: moltiplicare un
fattore di prezzo pari a 20 per otto nomi lo porta oltre 70. Controesempi esatti
e controlli semantici di rifiuto verificano queste distinzioni senza logaritmi
in virgola mobile.

Queste sono prove di un modello matematico finito verificate da Lean. Non
dimostrano una garanzia statistica anytime, la corrispondenza con uno scorer
nativo né l'acquisizione riuscita da una traccia a runtime i cui conteggi
effettivi non siano stati esportati. L'esecuzione nativa e i termini di prova
portabili Verum hanno requisiti di evidenza distinti.

## Costruzione di numeri senza letterali {#constructing-numbers-without-literals}

`verification/certificates/check_numeral_programs.py` verifica l'iterazione
parziale: zero iterazioni preservano il risultato iniziale, un'ulteriore
iterazione applica il successore parziale e un risultato indefinito resta
indefinito. L'induzione dimostra che lo zero seguito da successori esprime ogni
numero naturale matematico. Sia i verificatori nativi sia il replay indipendente
in Lean verificano questo nucleo strutturale.

`VerumExternalReplay/NumeralPrograms.lean` collega il risultato ai programmi a
registri intrinsecamente tipizzati esistenti e al loro teorema di composizione.
Il programma chiuso non ha input e il suo tipo di letterale è vuoto.
Un'interpretazione limitata separata restituisce un numero esattamente quando
rientra nell'intervallo dichiarato; il successore al valore massimo è indefinito.
Per un intervallo senza segno a 64 bit ciò significa che l'overflow viene
rifiutato, anziché avvolgersi a zero o produrre un valore illimitato. Il
collegamento ai programmi tipizzati e l'aritmetica limitata sono teoremi Lean,
non primitive native aggiuntive né una prova che un enumeratore a runtime emetta
ogni tale programma in tempo o memoria finiti.
`VerumExternalReplay/CheckedNumerals.lean` collega il successore controllato
del modello VM dell'osservatore a tale interpretazione limitata, includendo la
classificazione dell'overflow, gli errori di arità e di tipo. Il decodificatore
esteso delle esportazioni a runtime ammette esplicitamente questa istruzione;
il decodificatore legacy mantiene il proprio vocabolario originale.

`verification/external/lean/check_numeral_export.py` verifica programmi numerali
nativi congelati, chiamate annidate e report di esecuzione al contorno rispetto al
modello VM. Il confronto include ogni registro mantenuto, contatori di dispatch
e di chiamata, completamento o rifiuto e l'esatta posizione e ragione
dell'arresto. Verifica inoltre che gli alberi di programma originali esportati e
decodificati concordino. Gli esempi congelati coprono numerali chiusi, il più
grande successore rappresentabile, overflow, arità errata e tipo di argomento
errato; report alterati devono fallire la verifica del kernel. Queste sono
verifiche finite di corrispondenza. Decodifica portabile dei byte, binding e
contabilizzazione delle celle sintattiche, comportamento di allocazione e
completezza dell'enumerazione a runtime richiedono evidenza separata.

## Storie fisiche e scheduling {#physical-histories-and-scheduling}

`verification/certificates/check_physical_transducers.py` verifica leggi
universali per una macchina a stati in cui le osservazioni fisiche aggiornano lo
stato e gli eventi di servizio lo lasciano invariato. Cancellare gli eventi di
servizio preserva lo stato finale completo. Due storie con le stesse
osservazioni fisiche ordinate, avviate dal medesimo stato, producono quindi lo
stesso risultato. I payload delle osservazioni possono conservare identità della
sorgente e identificatori degli eventi fisici; né l'ordine né l'identità del
payload vengono scartati.

I termini quantificano su tipi arbitrari di stato, osservazione e servizio a
livelli di universo indipendenti. Sia i verificatori nativi sia il replay
indipendente in Lean convalidano le prove induttive. I controlli rifiutano la
modifica dello stato durante il servizio, la cancellazione di un'osservazione e
lo scambio di osservazioni. Il sorgente corrispondente è
`VerumExternalReplay/PhysicalTransducers.lean`. Lo stuttering di servizio fa
parte di questo modello matematico: applicare il teorema a un runtime richiede
evidenza separata per le sue transizioni effettive, inclusi capacità, overflow e
comportamento di rifiuto. Non certifica un algoritmo di calibrazione né una
garanzia statistica.

## Tempo fisico posseduto e riavvio {#owned-physical-time-and-restart}

`VerumExternalReplay/PhysicalClock.lean` modella un orologio di dispatch con
fasi ready, in-flight e pending-terminal. Una ricevuta deve corrispondere a
origine, episodio ed età pre-azione dell'orologio. Un passo osservato o un
rifiuto avanza l'età di uno; un terminale azzera l'età mantenendo il vecchio
episodio fino alla chiusura terminale. Una consegna sconosciuta lascia la
proprietà pendente. Pubblicare una voce di journal non rende eliminabile la sua
ricevuta temporale non consolidata, e un dispatch non tracciato continua a
bloccare il riavvio mentre è pendente. Un riavvio rifiutato preserva l'orologio e
lo stato locale all'episodio del chiamante. L'esaurimento controllato degli
episodi non avvolge mai a zero.

`verification/external/lean/check_physical_clock_export.py` confronta passaggi di
consegne nativi congelati rispetto a queste operazioni. Verifica la continuità
dello stato, le ricevute trattenute, il consumo, le nuove origini di riavvio e
lo stato di riavvio proiettato. Il corpus conservato include esecuzione ordinaria
e limiti aritmetici iniettati etichettati esplicitamente all'esatto limite senza
segno a 64 bit. Le regressioni sulle prove eseguono l'audit degli assiomi e
richiedono il rifiuto semantico di osservazioni alterate.

L'esportatore Lean fornisce evidenza finita di corrispondenza nativa. Verifiche
Rust complementari legate ai sorgenti eseguono i metodi dell'orologio in
produzione tramite [Kani](https://model-checking.github.io/kani/usage.html),
utilizzando interi simbolici a larghezza piena e identità `Arc` reali della
libreria standard. Verificano la proprietà delle primitive, la preservazione dei
riavvii rifiutati, le origini fresche, le ricevute rifiutate trattenute e
l'overflow terminale su tutti gli input ammessi dai rispettivi harness. I casi
di raggiungibilità richiesti esercitano limiti aritmetici e rami di rifiuto;
guardie deliberatamente danneggiate, controlli di origine e comportamenti di
overflow devono produrre controesempi.

La [regressione eseguibile dell'orologio nativo](https://github.com/verum-lang/verum/blob/main/verification/external/kani/check_native_clock.py)
verifica inoltre che il consumo riuscito mantenga l'arco esatto in `Applied`,
che l'evidenza terminale non possa produrre un successore di tick e che un
riavvio ammesso invalidi i punti mantenuti dalla vecchia origine. I byte del
sorgente di produzione corrispondono alla stessa ricevuta di build nativa
utilizzata dal corpus di tracce.

`verification/external/kani/rust_replay.py` conserva i byte esatti del
sorgente, le selezioni esplicite dei sorgenti, gli harness, le identità della
toolchain e i risultati grezzi della verifica. Rifiuta obblighi mancanti,
asserzioni di contratto irraggiungibili e coperture richieste non soddisfatte.
Questo risultato simbolico esterno è distinto da un certificato del kernel Verum
o Lean. La selezione dei sorgenti e le assunzioni dell'harness restano parti
revisionabili del contratto; un hash del sorgente non dimostra che una specifica
sia adeguata.

Queste verifiche sulle primitive utilizzano la semantica sequenziale di Rust e
ripongono fiducia nel compilatore, nel modello della libreria standard e
dell'allocatore e nel risolutore. Non verificano interleaving concorrenti, la
composizione completa dei chiamanti dell'organismo né l'autenticità della
cattura. La disciplina affine dell'API privata delle ricevute è imposta dal type
checker di Rust. Una nuova esecuzione dichiarata non certifica che il mondo
esterno si sia azzerato, e queste leggi non stabiliscono né un periodo finito né
una rappresentazione a fattore finito di quel mondo.

## Cicli dell'osservatore attraverso transizioni fisiche {#observer-cycles-across-physical-transitions}

[SourceCycle](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/SourceCycle.lean)
collega i modelli di proprietà dell'osservatore e dell'orologio fisico. Un
fattore di fase finito deve avanzare a ogni aggiornamento ammesso all'interno
del suo invariante e determinare le letture per ogni interrogazione. Fare eco a
un'età esterna di interrogazione non soddisfa questo contratto di autonomia. Il
fattore non deve necessariamente avere un periodo minimo né accettare ogni
possibile input.

Un passo accoppiato lega entrambe le ricevute a una singola identità di dispatch
mantenuta, all'input effettivo, al taglio esatto dell'osservatore e alla
transizione fisica consolidata. Un tick preserva lo scarto relativo di fase
rispetto allo stato e all'età trattenuti dall'ancora. L'età fisica non deve
necessariamente uguagliare la fase dell'osservatore modulo il periodo. Un passo
terminale consolida comunque l'aggiornamento dell'osservatore, quindi invalida
l'ancora di età. Una nuova esecuzione ammessa cambia l'origine dell'orologio e
invalida tale ancora pur preservando lo stato dell'osservatore; un riavvio
rifiutato preserva entrambi. Il riancoraggio utilizza la fase effettiva dello
stato mantenuto e non può fabbricare la fase zero.

Queste sono leggi di modello condizionali universali, con controlli semantici di
rifiuto per successori contraffatti, dispatch esterni, allocazioni obsolete e
azzeramenti inventati. L'adattatore nativo deve stabilire che le identità
private di dispatch autentichino entrambe le ricevute e il relativo input, e che
la valutazione effettiva dell'osservatore implementi il fattore di fase. Gli
esempi congelati da soli non possono assolvere tali obblighi. Le leggi non
stabiliscono né un periodo fisico del mondo né la scoperta automatica di un
fattore idoneo.

`verification/external/lean/check_source_cycle_export.py` unisce le ricevute
native di preparazione e commit della VM con il dispatch catturato, la ricevuta
fisica consumata e la transizione applicata dell'orologio. Verifica i valori
completi dei carrier e i report di esecuzione, le identità esatte di
allocazione, l'ispezione pubblica, le metà pendenti e la preservazione del
riavvio. Un'azione errata non può diventare una coppia valida semplicemente
perché un aggiornamento autonomo produce lo stesso valore successore.

Per i programmi supportati con primitive e chiamate lessicali, l'adattatore
verifica in modo indipendente l'intera impronta degli input eager e dimostra la
concordanza dell'esecuzione al variare degli input esterni esclusi. Una lettura
esterna inutilizzata impedisce comunque questo certificato. Il solo flag di
autonomia esportato non fornisce alcuna prova. L'argomento utilizza semantica
fissa delle primitive e binding validi in modo indipendente; effetti esterni,
autenticità della cattura e copertura completa dei chiamanti restano obblighi di
implementazione.

Il replay dell'appartenenza ritardata deriva gli aggiornamenti trascorsi dalla
catena di commit registrata e ne verifica il riepilogo limitato e l'indice finale
del carrier. Non inferisce la storia dal riepilogo. Le ricevute native di lavoro
devono conservare la propria concessione; i report di esecuzione usano budget
espliciti di verifica, senza pretendere di ricostruire l'addebito nativo delle
risorse. Prefissi omessi e controlli sintetici rimangono ambiti di evidenza
espliciti.

[BoundedLasso](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/BoundedLasso.lean)
dimostra come un risultato ritardato di appartenenza possa seguire un grafo
deterministico chiuso delle transizioni con un percorso iniziale e un ciclo
ripetuto. Per un carrier di dimensione `N` il cui stato finale ritorna
all'indice `c`, rappresenta qualsiasi numero `k` di aggiornamenti con
`min(k, N)` e `k mod (N - c)`. La legge di trasporto preserva il percorso
iniziale prima di applicare il modulo del ciclo, funziona da ogni indice del
carrier e dimostra l'esatta composizione incrementale. L'aritmetica controllata
limita i valori memorizzati ed evita di sommare due residui a larghezza piena.

Questo riepilogo rappresenta una funzione di transizione, non una storia unica né
un conteggio dei commit: giri completi del ciclo possono avere lo stesso
riepilogo. I controlli effettivi di proprietà e revisione devono comunque
imporre un incremento per aggiornamento consolidato. La prova fornisce un
contratto aritmetico per il trasporto dell'analisi ritardata; non stabilisce
progresso nello scheduling nativo, corrispondenza dell'implementazione né un
ciclo fisico del mondo.

Il [replay aritmetico supportato dal compilatore](https://github.com/verum-lang/verum/blob/main/verification/external/rust_mir/README.md)
collega un'implementazione nativa congelata di trasporto a questo modello.
Compila il sorgente Rust effettivamente selezionato in MIR, ne traduce le
operazioni senza segno e il flusso di controllo supportati e verifica
l'aritmetica risultante con Lean. La prova copre tutti gli stati a 64 bit che
soddisfano l'invariante del lasso e conteggi logici trascorsi arbitrari. Guardie
di overflow, controlli di divisione per zero e il fallimento originale di
appartenenza restano espliciti. Verifiche native ai limiti e mutazioni
semantiche compilate separatamente integrano la prova universale.

Questo adattatore supporta un sottoinsieme scalare aciclico ristretto e rifiuta
le istruzioni non supportate. Il compilatore Rust, la selezione revisionata dei
sorgenti e il traduttore MIR restano componenti fidati di frontend; il kernel
Lean verifica la prova tradotta. Questo risultato supplementare non possiede
ancora un certificato nativo Verum. Non certifica il codice macchina Rust,
programmi esterni generici né i chiamanti che fanno avanzare e consumano il
riepilogo. Timeout e guasti degli strumenti restano inconcludenti e non possono
soddisfare un controllo semantico di rifiuto.

## Partizioni canoniche di costruzione {#canonical-construction-partitions}

`VerumExternalReplay/ArrivalSlabs.lean` partiziona ogni tupla finita non vuota
di ID di arrivo figli in base al suo ID massimo e alla prima posizione che
raggiunge tale massimo. Le posizioni precedenti l'ancora variano strettamente al
di sotto del massimo; le posizioni successive possono eguagliare il massimo. Il
selettore costruttivo dimostra copertura completa e disgiunzione per arità
arbitraria, inclusi massimi ripetuti.

Un predicato esatto di ammissione, come un limite alla dimensione dell'albero,
preserva questa partizione unica per le tuple ammesse. Ciò consente di
pianificare incrementalmente regioni cartesiane finite senza richiedere prima un
intero strato di dimensione. Le leggi riguardano ID immutabili e la partizione
matematica; non stabiliscono gestione nativa dell'overflow, equità dello
scheduler, limiti di risorse né correttezza dei programmi generati. Le tuple
vuote richiedono un caso separato per il costruttore nullario.

[WeightedOrdinals](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WeightedOrdinals.lean)
dimostra i ranghi per blocchi ordinati di alternative e parole di istruzione
cartesiane. Un'alternativa occupa `pool^arity × product(child cardinalities)`
nomi. Le alternative primitive e le chiamate già catturate hanno peso figlio
pari a uno; una famiglia di figli vuota rende vuoto l'intero blocco di
alternative. La selezione di un solo sottoinsieme piatto preserva le radici
pesate complete del catalogo originale.

Le leggi stabiliscono copertura, iniettività e limiti sui ranghi, il passo
aritmetico `rank′ = rank × radix + digit` e blocchi cumulativi disgiunti di
lunghezza inclusa la selezione dell'output. Gli indirizzi precedenti non devono
essere enumerati. I conteggi dei figli devono essere esatti: limiti inferiori
saturati non determinano un ordinale. Applicare queste leggi a un runtime
richiede inoltre lo stesso catalogo immutabile, la stessa proprietà dei fattori
e lo stesso ordinamento della sua enumerazione e codifica nativa.

## Servizio FIFO con lavoro riprendibile {#fifo-service-with-resumable-work}

`VerumExternalReplay/ResumableFifo.lean` estende il modello condiviso di
servizio FIFO con micropassi a testa trattenuta. Gli arrivi si accodano mentre
il proprietario selezionato resta in testa; un quanto completato rimuove quel
proprietario o lo riaccoda dopo gli arrivi già ammessi. Il rifiuto per lavoro o
memoria preserva la coda e non conta come servizio completato.

Un proprietario già presente in una coda finita riceve servizio completato
entro un quanto per ogni predecessore iniziale più il proprio, purché ciascun
quanto intermedio disponga di un testimone finito di completamento. Applicare
questa premessa richiede memoria trattenuta, concessioni di lavoro e memoria
eventualmente utilizzabili, input finiti congelati e callback di primitive
terminanti. Prefissi di pausa arbitrari non forniscono alcuna garanzia di
servizio. Il limite conta i quanti completati; non fornisce latenza fissa,
accettazione garantita dei candidati, ritenzione illimitata in memoria fissa né
raffinamento di Rust.

`VerumExternalReplay/WorkDrain.lean` dimostra la contabilizzazione di una visita
di servizio esterna utilizzando la concessione di lavoro esistente della
callback. Una concessione positiva viene passata invariata alla callback; il suo
lavoro residuo non deve aumentare. Se non spende nulla, il passaggio di consegne
consuma un'unità. Altrimenti non vi è alcun addebito aggiuntivo. Il costo esatto
della visita è `max(1, lavoro nativo speso)`, con un resto strettamente minore e
non negativo. Questo addebito esterno non riaddebita cambi di fase non pagati
all'interno di una callback.

Per qualsiasi sequenza finita ammessa, i costi delle visite più il resto finale
eguagliano la concessione originale. Sia la loro somma sia il numero di visite
sono limitati da tale concessione; l'aggiunta di turni adiacenti preserva
l'uguaglianza. Concessioni nulle non ammettono visite. L'overhead
amministrativo può variare con il partizionamento della concessione. Queste
leggi aritmetiche non stabiliscono terminazione della callback, preservazione
della proprietà né corrispondenza dell'implementazione nativa.

## Prenotazione dell'evidenza prima della computazione {#reserving-evidence-before-computation}

Una computazione differita deve conservare la dichiarazione che ne ha
determinato il budget di evidenza.
`verification/certificates/check_predeclared_evidence.py` verifica leggi del
modello per indici di prenotazione crescenti e iniettivi, prenotazioni
invariate al completamento e rifiuto senza rimborso di un indice. La
dichiarazione è un valore immutabile: può contenere sorgente, origine, fine
della calibrazione, firma, indirizzo della famiglia e criterio. Completare le
computazioni in un ordine diverso non assegna loro nuovi indici di prenotazione.

I buffer ordinati conservano la propria prenotazione e l'esatta sequenza di righe.
Accodare lotti si compone per concatenazione; la messa in pausa lascia invariato
il prefisso e il trasferimento conserva tale prefisso. Un buffer di convalida
separato inizia vuoto a un confine di selezione fornito. Queste leggi
strutturali possiedono termini di prova portabili verificati sia dai verificatori
nativi sia dal replay indipendente in Lean.

`VerumExternalReplay/PredeclaredEvidence.lean` dimostra inoltre leggi esatte di
ammissione e contabilizzazione del rischio. La sua transizione legata alla
sorgente rifiuta sorgenti esterne, ordinali di riga non crescenti e capacità
esaurita. La calibrazione registra l'ultima riga consumata, sicché le righe di
prova devono avere ordinali strettamente maggiori. La selezione registra il
successivo ordinale fisico: la convalida ammette quell'ordinale e i successivi,
mantenendo le stesse verifiche di sorgente, ordinamento e capacità.
L'allocazione razionale `1 / ((j + 1) * (j + 2))` ha massa totale su prefisso
finito al più uno, inclusi prefissi con prenotazioni saltate. Queste estensioni
aritmetiche e di ammissione sono prove Lean; non sono primitive aritmetiche
aggiuntive nel verificatore nativo di termini.

`verification/external/lean/check_predeclared_export.py` verifica snapshot
congelati di dichiarazione e selezione rispetto a queste leggi. Confronta
identità della dichiarazione, ordinali nativi pagati, sorgente e origine
trattenuti, prefissi ordinati di campioni, capacità, input in cache rispetto a
quelli derivati indipendentemente e ammissione alla convalida. Per una riga di
preselezione rifiutata verifica che le normali guardie di sorgente, ordine e
capacità la ammetterebbero, mentre la frontiera di selezione la rifiuta e
preserva il buffer. La prima riga fresca deve superare le stesse guardie con la
frontiera applicata. Una firma mancante resta mancante; campi null
corrispondenti non possono stabilire una firma. Il report elenca gli obblighi
non verificati, inclusi testo diagnostico del rifiuto, sorgenti sostitutive tra
epoche, semantica del criterio e cardinalità esatta della grammatica.

Applicare il modello a un programma richiede testimoni esportati per
l'effettiva dichiarazione congelata, la provenienza delle righe, i rifiuti per
risorse e il confine di selezione. Il modello da solo non stabilisce il consumo
singolo di una risorsa a runtime, l'indipendenza statistica né che la convalida
sia iniziata dopo la selezione fisica.

## Input non attendibili e limiti {#untrusted-inputs-and-limits}

Utilizzare l'adattatore di processo per artefatti non attendibili. Avvia un
processo figlio fresco prima di analizzare i termini, cancella le variabili
d'ambiente ereditate e raccoglie il figlio al completamento, in caso di errore o
di timeout. Il genitore convalida il profilo logico del worker, l'identità del
verificatore, la policy sulle risorse e la coerenza dell'esito. I metadati della
prova non possono selezionare né ampliare il budget del verificatore.

La policy di ammissione predefinita consente 1 MiB di input, 65.536 nodi di
termine e universo e profondità strutturale logica 128. Un controllo iterativo
dell'involucro JSON limita l'annidamento fisico prima della decodifica; i limiti
logici sono verificati separatamente. `verum_source_proof` applica lo stesso
controllo iterativo dell'involucro JSON in stack `O(1)`
(`REPORT_JSON_NESTING_LIMIT` / `RECEIPT_JSON_NESTING_LIMIT`) insieme ai limiti
strutturali di `AdmissionLimits` in `SourceReport::decode_bounded` e
`SourceReport::decode_for`, in modo che report di prova serializzati validi e
ricevute persistenti di Studio più profonde di 128 contenitori JSON vengano
decodificati correttamente su stack ordinari senza incorrere in un limite fisso
del parser a 128 contenitori. La policy predefinita del worker consente cinque
secondi di wall time, tre secondi di tempo CPU, uno stack di 16 MiB, 64 KiB di
output e una soglia di terminazione di memoria di 512 MiB. Questi sono valori
predefiniti del verificatore, non limiti alla dimensione dei teoremi matematici.

I chiamanti selezionano una policy esplicitamente. Per l'esempio dell'identità
sopra:

```sh
cargo run -p verum_proof --features process --bin verum-proof -- \
  --max-nodes 4096 --wall-ms 2000 < identity.json
```

La CLI accetta anche `--max-bytes`, `--max-depth`, `--cpu-seconds`,
`--memory-bytes`, `--stack-bytes` e `--output-bytes`. Le integrazioni embedded
usano `process::replay_with_limits` con un valore `limits::ReplayLimits`. Il
replay fidato diretto usa `admission::replay_with_limits` con
`limits::AdmissionLimits`. Le policy esplicite non vengono silenziosamente
troncate ai valori predefiniti. I limiti ereditati dal sistema operativo possono
imporre tetti più restrittivi, che il worker registra. Le configurazioni di
limiti di processo non supportate non ripiegano sul replay illimitato.

I report distinguono `accepted`, `rejected`, `unsupported`,
`resource_exhausted` e `inconclusive`. Un esaurimento strutturale o di un budget
noto di processo è `resource_exhausted`; un worker non disponibile, un crash o
una risposta non valida del worker è `inconclusive`. I codici di uscita sono 0
per accettazione, 1 per rifiuto, 2 per richiesta non supportata o errore d'uso, 3
per esaurimento delle risorse e 4 per risultato inconcludente. Né l'esaurimento
né un risultato inconcludente stabilisce che il teorema sia falso. Aumentare un
budget autorizza più lavoro di verifica; non fornisce l'evidenza di prova
mancante.

I sistemi Unix che supportano limiti sullo spazio degli indirizzi impongono il
limite selezionato. macOS utilizza il monitoraggio campionario della memoria
residente: la soglia può essere superata tra un campione e l'altro e non
costituisce una garanzia istantanea di allocazione. I deployment che richiedono
un confine rigido di memoria aggregata devono vincolare ulteriormente il
servizio worker a livello di sistema operativo o di container.

Il replay nativo verifica prima un giudizio mediante sostituzione esplicita,
quindi mediante normalizzazione per valutazione. Ciascun algoritmo traccia le
premesse di tipizzazione che deve ancora stabilire su uno stack esplicito di
lavoro. Se una derivazione esaurisce il proprio budget di premesse, il report
riporta `resource_exhausted` con codice diagnostico `derivation_limit`. Il
verificatore a sostituzione segnala separatamente `normalization_limit` quando la
riduzione in forma normale debole di testa esaurisce i passi. Entrambi gli esiti
lasciano il giudizio aperto.

Il replay indipendente in Lean esegue le proprie regole di tipizzazione e
segnala i propri limiti di risorse. Il suo budget di profondità di ricorsione e i
budget di premesse e riduzione dei verificatori nativi contano operazioni
diverse. Usare il replay isolato per input non attendibili per limitare anche
tempo CPU e memoria.

I controlli sui certificati portabili richiedono verdetti semantici completati
sia dalla verifica nativa sia da quella indipendente. Batterie vuote, risultati
non supportati, verifiche esaurite e report incoerenti fanno fallire il gate. Le
campagne differenziali richiedono inoltre lavoro non vuoto e almeno due
verificatori registrati distinti. La concordanza tra algoritmi è evidenza di
regressione, non una prova della correttezza del kernel.

Le ricevute portabili di replay legano un UUID di invocazione fresco alla
batteria esatta, agli esiti attesi, ai fondamenti, ai sorgenti del produttore e
agli hash dell'eseguibile del verificatore. Usare `--run-id` con un UUID fresco
generato dal chiamante per i flussi automatizzati; non riutilizzarlo mai in un
nuovo tentativo. La pubblicazione utilizza sostituzione atomica. Il lavoro
interrotto rimane `running` o `failed`, e le ricevute per singola esecuzione
risiedono accanto al report nella rispettiva directory `.runs`. I fruitori usano
`certificate_runner.require_replay_report` con l'ID di esecuzione atteso, il
manifest della richiesta e il codice di uscita del processo. Il confronto della
richiesta preserva i valori JSON esatti a ogni profondità: `true`, `1` e `1.0`
non possono sostituirsi a vicenda. Un percorso, una vecchia ricevuta o un codice
di uscita da soli non possono stabilire che il replay richiesto sia stato
completato.

Gli artefatti legacy di audit della CLI non hanno alcun legame di questo tipo
tra input ed esecuzione. `verum audit --bundle` registra lo stato corrente di
esecuzione dei gate e l'identità dell'eseguibile, e non carica tali file come
evidenza. Il suo campo `checks_passed` descrive l'esecuzione configurata dei
gate; `l4_load_bearing` è falso. L'ammissione indipendente delle prove richiede
ancora uno statement esatto, le assunzioni e un certificato verificato.

I livelli di universo usano interi limitati per la serializzazione compatta e
successori strutturati per valori più grandi. La larghezza dell'intero non pone
un tetto alla gerarchia degli universi. Sia gli algoritmi nativi sia il replay
indipendente in Lean verificano la formazione ordinaria a questi livelli, incluso
il kind del tipo dichiarato, senza esenzioni di overflow. Il teorema Lean sul
successore dimostra incremento esatto e crescita stretta. L'effettiva
implementazione con offset compatto è strutturalmente totale; Lean dimostra
denotazione esatta, preservazione dei letterali su filo limitati e cancellazione
di un offset comune sotto le condizioni dichiarate del dominio su filo. Anche
l'estrazione e la rimozione del prefisso sono strutturalmente totali. Lean
dimostra che rimuovere un prefisso disponibile sottrae esattamente quella
quantità, preserva letterali su filo validi e ripristina la denotazione
originale quando il prefisso viene riaggiunto. La condizione di disponibilità è
essenziale: una rimozione in eccesso non è giustificata dalla sottrazione
troncata sui numeri naturali. L'appiattimento e la ricomposizione del massimo
sono funzioni totali nel verificatore Lean. Le loro prove preservano il massimo
finito completo, inclusi input vuoto e rimozione dello zero, e mantengono
sintassi su filo valida sotto condizioni di input valido. Queste leggi non
stabiliscono la correttezza dell'intero normalizzatore dei livelli o del type
checker.

## Ambito dell'evidenza {#scope-of-the-evidence}

L'accettazione riguarda esattamente il giudizio formale fornito. Non certifica
che un teorema in prosa sia stato tradotto correttamente, che un programma a
runtime implementi un modello matematico né che citazioni esterne e archi del
grafo siano premesse valide. L'elaborazione dai sorgenti e le teorie importate
richiedono contratti ed evidenza separati.

Un sistema di conoscenza dovrebbe legare i risultati del replay esattamente
all'artefatto sorgente, alla revisione e al verificatore. Byte modificati
richiedono un altro replay. Un JSON importato che dichiara una verifica riuscita
non deve mai essere ritenuto affidabile al posto dell'esecuzione del verificatore.
L'attualità delle dipendenze e la validità della prova sono proprietà separate:
una prova di un enunciato esatto non ne giustifica uno modificato.
