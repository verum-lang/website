---
sidebar_position: 5
title: "Profilo di verifica per sistemi di conoscenza"
description: "Un profilo riproducibile per termini di prova e un contratto di integrazione esplicito per Noesis e altri sistemi che gestiscono teorie, assunzioni ed evidenze di verifica."
locale: "it"
canonicalId: "verification/knowledge-systems"
canonicalSha256: "15687d25f755d284"
slug: "/it/docs/verification/knowledge-systems"
---

# Profilo di verifica per sistemi di conoscenza {#knowledge-system-verification-profile}

Un sistema di conoscenza richiede più di un campo booleano «verificato». Deve
conservare che cosa è stato verificato, sotto quali assunzioni, tramite quale meccanismo
e se tale verifica sia stata portata a termine. Questa pagina definisce un profilo Verum
ristretto e riproducibile e i requisiti di interfaccia per utilizzarlo in Noesis.
Il verificatore nativo portatile e l'elaboratore dei sorgenti con scoping sono disponibili.
Noesis li integra tramite worker limitati; i flag di successo memorizzati non
sostituiscono mai il replay dell'artefatto esatto.

## Avvio rapido {#quick-start}

Modella il report strutturato `Accepted` / `Rejected` restituito durante la validazione di un enunciato chiuso per termini di prova:

```verum
/// Structured verdict envelope mirroring accepted vs rejected proof-term reports.
type KernelVerdict is Accepted | Rejected(Text);

fn check_nonempty(label: &Text) -> KernelVerdict {
    if label.is_empty() {
        KernelVerdict.Rejected("empty statement")
    } else {
        KernelVerdict.Accepted
    }
}

fn main() {
    let stmt = "Pi(Type_0, Pi(x: Var 0, Var 1))";
    let v = check_nonempty(&stmt);
    assert(v is KernelVerdict.Accepted);
    print("knowledge-systems verdict: Accepted");
}
```

## Il profilo minimale per termini di prova {#the-minimal-proof-term-profile}

L'input è un certificato JSON `.vproof` chiuso contenente `term` e
`claimed_type`. L'autorità è
`verum_proof::proof_checker::Certificate::verify` (riesportato da
`verum_kernel`), esposto da
`verum check-proof`. Il suo calcolo include funzioni dipendenti, coppie
dipendenti e tipi identità con induzione completa sull'identità basata sul punto base. Non dispone di alcun costruttore
arbitrario di assiomi o testimoni di solutore.

A livello di termine di prova, le assunzioni supportate possono essere leganti Π espliciti
in un teorema condizionale. Un fondamento o una costruzione non supportati richiedono
un diverso profilo di verificatore dichiarato; un tag di fondamento non può estendere le
regole di inferenza di questo profilo.

### Profilo sorgente esatto di Verum {#exact-verum-source-profile}

`verum_source_proof` utilizza il FastParser di produzione e un'interpretazione logica
esplicita, `verum-source-pi-id/1`. Conserva un contesto ordinato e tipizzato di
leganti con identità stabili prima dell'abbassamento a termini nativi di de Bruijn.
Tipi, valori, premesse esplicite e nomi di universo restano distinti. Lo
enunciato chiuso include **tutti** i parametri: accettare `Π(h : P). P`
non stabilisce `P` senza `h`.

Il trasporto è una busta JSON rigorosa contenente `profile`, `source` (testo
UTF-8 effettivo di Verum) e `declaration` (la dichiarazione di primo livello selezionata).
Si tratta di un vettore di sorgente, non di un secondo linguaggio per teoremi. Un piccolo esempio:

```verum
public theorem composition(a: Type, b: Type, c: Type,
    f: fn(a) -> b, g: fn(b) -> c, x: a): c proof = g(f(x));
```

In questo **profilo logico**, i tipi funzione denotano funzioni dipendenti totali.
Ciò non certifica la terminazione né i contratti di funzioni eseguibili arbitrarie.
Il frammento supportato include tipi/universi espliciti, famiglie di funzioni
dipendenti, ipotesi di legge dipendenti di rango 2 solo meta (`fn<i: meta X>() -> E(...)`,
istanziate direttamente tramite applicazione esplicita di termine `law(j)` senza un argomento
fittizio a runtime ed elaborate nello stesso prodotto dipendente di
`forall i: X. ...`), applicazione, tipi di uguaglianza/identità e costruttori di prova
supportati. Per esempio:

```verum
theorem apply_even(
    X: Type,
    Y: Type,
    r: fn(X) -> X,
    w: fn(X) -> Y,
    E: fn(Y, Y) -> Type,
    even: fn<i: meta X>() -> E(w(r(i)), w(i)),
    j: X
): E(w(r(j)), w(j))
proof = even(j);
```

I nomi sconosciuti vengono rifiutati; importazioni e assiomi di primo livello non correlati non vengono
ammessi silenziosamente nel contesto del teorema selezionato. Importazioni di librerie, effetti,
definizioni ricorsive e sintassi non supportata necessitano delle proprie estensioni verificate.

### Trasporto dell'uguaglianza e tattiche con scoping {#equality-transport-and-scoped-tactics}

Il profilo supporta `intro`, `rewrite`, `cases` e `induction` sull'identità,
`exact`, `assumption`, `reflexivity` e composizione sequenziale con `;`. Ogni prova riuscita produce un normale
certificato nativo, verificato sia per sostituzione sia per normalization by evaluation.
Per esempio, l'uguaglianza di due indici trasporta un valore tra i tipi
corrispondenti in una famiglia dipendente:

```verum
public theorem transport(a: Type, p: fn(a) -> Type,
    x: a, y: a, equality: Path<a>(x, y), value: p(x)): p(y)
proof by rewrite < equality; exact(value);
```

`rewrite(h)` sostituisce nel goal le occorrenze dell'estremo sinistro di `h` con
il suo estremo destro; `rewrite < h` inverte questa direzione. Il matching utilizza la
struttura del termine con scoping, incluse le identità dei leganti, piuttosto che il testo dell'identificatore.
`intro(name)` introduce un legante di funzione dipendente; `intro(x, y)` ne introduce
due. Un `intro` senza nome crea un legante anonimo utilizzabile da `assumption`.
Le sequenze annidate preservano questo scope. Una prova deve chiudere il proprio goal residuo;
sequenze incomplete e tattiche successive a una prova completata vengono rifiutate.

Le annotazioni dei quantificatori condividono il parser regolare dei tipi, incluse le famiglie
dipendenti e i tipi identità. Ciò consente a una prova di introdurre un'ipotesi di uguaglianza
direttamente dal suo enunciato quantificato:

```verum
public theorem symmetry(a: Type, x: a):
    forall y: a. forall equality: Path<a>(x, y). y == x
proof by intro(y, equality); rewrite(equality); reflexivity;
```

Si racchiuda tra parentesi il legame quando il suo tipo contiene un nome qualificato: fuori da tali
parentesi, il primo punto chiude l'annotazione e avvia il corpo quantificato.
I punti all'interno di argomenti di tipo delimitati restano parte dei rispettivi nomi qualificati.

La riscrittura costruisce una famiglia di tipi e trasporta l'evidenza attraverso l'eliminatore
nativo dell'identità. I cammini inversi vengono derivati utilizzando la stessa regola, senza un
assioma di simmetria. La famiglia costruita deve essere essa stessa ben tipizzata: cambiare un
indice non può ritipizzare silenziosamente un valore locale che dipende dall'indice originale.
La riscrittura delle ipotesi con `at` e il matching implicito per conversione restano fuori da
questo profilo. I controlli finali del kernel continuano a utilizzare l'uguaglianza definizionale.

### Induzione sull'identità dipendente dalla prova {#proof-dependent-identity-induction}

Una prova di uguaglianza può occorrere nella proprietà che si sta dimostrando. Per un cammino
`path: Path<a>(x, y)`, l'induzione sull'identità basata sul punto base verifica una famiglia che dipende
sia dall'estremo `y` sia dal cammino stesso. L'evidenza nel punto base, con
riflessività, si estende a ogni estremo e cammino:

```verum
public theorem identity_induction(a: Type, x: a,
    family: fn<y: meta a>(Path<a>(x, y)) -> Type,
    base: family(x, @builtin_refl(x)),
    y: a, path: Path<a>(x, y)): family(y, path)
proof by induction path; exact(base);
```

`@builtin_refl(x)` costruisce la prova di riflessività di `Path<a>(x, x)` in questo
profilo logico. Non introduce alcuna assunzione. `induction path` astrae il
cammino e il suo estremo destro dal goal e riduce l'obbligo residuo
al caso riflessivo. Qui `exact(base)` fornisce tale evidenza. `cases path`
è equivalente per le prove di identità; entrambi si compongono con `intro` e le altre tattiche
supportate. La stessa regola supporta famiglie in universi espliciti distinti.

Il certificato nativo contiene `IdElim(motive, base, path)`. Il suo motivo ha tipo
`Π(y : A). Π(p : Id(A, x, y)). Type(v)`, la sua base ha tipo
`motive(x, Refl(x))` e il suo risultato ha tipo `motive(y, path)`.
Si riduce alla base soltanto quando il cammino si riduce alla riflessività. Avere semplicemente
estremi uguali non rende riflessiva una prova neutra, e la regola non
afferma che tutte le prove di un'uguaglianza coincidano. Il costruttore di certificati `J`
esistente conserva la sua semantica di trasporto dipendente dagli estremi.

### Ipotesi locali dipendenti {#dependent-local-hypotheses}

L'induzione sull'identità generalizza automaticamente le ipotesi locali i cui tipi dipendono
dall'estremo o dalla prova di uguaglianza, inclusi ulteriori locali che dipendono da tali
ipotesi. Ciò funziona per i parametri della dichiarazione e per i locali introdotti da `intro`,
anche quando un valore dipendente occorre prima del cammino nell'elenco dei parametri:

```verum
public theorem transport_local(a: Type, p: fn(a) -> Type,
    x: a, y: a, value: p(y), path: Path<a>(x, y)): p(x)
proof by induction path; exact(value);
```

Il motivo di induzione quantifica `value` in corrispondenza di ciascun estremo. Nel ramo riflessivo,
`value` ha tipo `p(x)`, quindi `exact(value)` completa quel ramo. Il certificato
generato astrae il valore del ramo con una lambda, esegue l'induzione sull'identità
e applica la funzione risultante al valore originale `value: p(y)`. Il teorema
conserva tutti i suoi parametri e le sue assunzioni originali; nessun valore esistente viene convertito (cast)
a un tipo diverso.

La generalizzazione preserva l'ordine delle dipendenze, lo shadowing lessicale e i parametri di universo
espliciti. Gestisce inoltre ipotesi i cui tipi menzionano la prova di uguaglianza
stessa, e si compone con ulteriori induzioni sull'identità. I nomi locali si riferiscono ai rispettivi
valori di ramo reintrodotti. I parametri dell'estremo e del cammino stessi restano
disponibili con i loro tipi originali; si usino `x` e `@builtin_refl(x)` quando si esprimono
l'estremo riflessivo e la prova riflessiva in un termine di ramo.

Il supporto del cammino, l'origine fissa e i parametri da essi richiesti restano fissi.
L'astrazione del goal utilizza un matching strutturale con scoping e deve produrre una famiglia
ben tipizzata per un estremo e un cammino arbitrari. Una famiglia mal tipizzata viene rifiutata;
la generalizzazione non giustifica l'eliminazione di cicli fissi né identifica prove
arbitrarie. Riscrivere un'ipotesi nominata con `rewrite ... at ...` rimane un'operazione separata,
non supportata in questo profilo. Sia i verificatori nativi sia il replay indipendente dei certificati
Lean convalidano le funzioni dipendenti e gli eliminatori di identità generati
utilizzando le regole esistenti.

Si compili il worker host standalone senza LLVM:

```sh
VERUM_NO_AUTO_PRECOMPILE=1 cargo build -p verum_source_proof --bin verum-source-replay
```

È richiesta la toolchain Rust configurata nel repository. Un host fidato esegue
`verum-source-replay --worker` con una busta sorgente su stdin, tramite il
supervisore condiviso `verum_proof::process::run_worker`. L'esecuzione del worker prevede
limiti di input/output, tempo reale (wall time), CPU, stack e memoria. L'uso diretto del worker
è un'interfaccia a basso livello; il supervisore host fornisce il limite di tempo reale.

Un report riuscito contiene lo SHA-256 completo del sorgente, lo span in byte e il digest della
dichiarazione, l'identità dell'elaboratore, il telescopio ordinato, la conclusione con scoping,
la corrispondenza degli universi e il giudizio nativo. L'identità dell'elaboratore copre
il parser e l'implementazione della traduzione; il verificatore nativo ha un'identità
separata. Sia il replay a sostituzione sia quello tramite normalization-by-evaluation devono concordare
(sotto `verum-native/1` o `verum-native-funext/1` esplicitamente selezionato).
I consumatori decodificano l'output del worker tramite `SourceReport::decode_bounded` o
`SourceReport::decode_for`, che applicano un controllo iterativo a stack `O(1)` sulla busta
del contenitore JSON (`REPORT_JSON_NESTING_LIMIT`) insieme ai limiti strutturali
`AdmissionLimits`, così che report di prova validi più profondi di 128 contenitori JSON vengano decodificati
senza problemi su stack di thread ordinari.
L'hashing del sorgente identifica l'input; non prova la correttezza della traduzione.
Oracoli indipendenti enunciato/termine e test avversariali di scope esercitano tale
confine aggiuntivo.

Noesis ammette questo vettore come `application/vnd.verum.source+json`. Solo la configurazione
fidata di avvio seleziona `--verum-source-checker /absolute/path`; i contenuti del corpus
e le richieste remote non possono scegliere un programma. Il motore verifica le identità di sorgente
e span, ricostruisce l'enunciato completo dal telescopio, ne verifica
l'uguaglianza rispetto al tipo rivendicato dal certificato e ripete il replay nativo utilizzando
il proprio verificatore installato. Un disaccordo tra elaboratore e verificatore nativo è inconcludente.

Le dipendenze Exact Source preservano le citazioni e le revisioni dei lavori. **Non**
certificano l'equivalenza semantica tra prosa e formalizzazione. Il ripristino
dell'archivio preserva tali byte e collegamenti e la verifica viene rieseguita.
Un report per una revisione non può certificare una prova modificata né una revisione futura
attraverso uno snapshot storico.

### Localizzazione degli errori nei sorgenti {#locating-source-errors}

Un report sorgente non riuscito può includere `diagnostic_span`: un intervallo semiaperto
di byte UTF-8 e lo SHA-256 di quell'esatto frammento. L'hash completo del sorgente e la
dichiarazione selezionata ne vincolano il contesto. L'intervallo è indipendente dallo span
della dichiarazione selezionata; un errore di parsing del modulo può occorrere fuori da tale dichiarazione.
Un intervallo vuoto marca un punto di inserimento, inclusa la fine dell'input.

Un consumatore verifica i limiti, i confini UTF-8 ed entrambi gli hash prima dell'evidenziazione.
Le textarea utilizzano coordinate UTF-16 e possono normalizzare CRLF in LF: la navigazione deve
tenere conto di tale proiezione senza modificare il sorgente memorizzato. Se il testo,
la dichiarazione o la proiezione non corrispondono più, il client richiede un nuovo controllo
anziché cercare una parola simile altrove. Un ispettore di grafo legge l'esatta
revisione verificata e non sostituisce mai silenziosamente quella più recente.

Il report conserva la diagnostica primaria del parser o l'intervallo di elaborazione noto più interno.
Non è un elenco esaustivo degli errori. I report storici privi di questo campo
opzionale restano leggibili; i report riusciti lo omettono. Le coordinate non forniscono
autorità di prova. Le parentesi raggruppano espressioni senza aggiungere una regola
logica: il termine racchiuso deve superare gli stessi controlli nativi.

### Confine tra sorgente e obiettivo {#source-to-goal-boundary}

Una dichiarazione sorgente e un termine del kernel correttamente tipizzato sono input diversi.
Il vecchio ponte compilatore/tattiche è un'API distinta rispetto al profilo sorgente con scoping
visto sopra. I suoi limiti di ammissione restano:

| Punto di ingresso | Input accettato o rifiuto esplicito |
|---|---|
| `from_theorem_decl` | Proposizioni di teoremi/lemmi prive di parametri e prive di premesse nel vocabolario proposizionale supportato; parametri generici, parametri di valore e clausole `requires` restituiscono `UnsupportedExpression` |
| `elaborate_theorem` | Utilizza la stessa conversione dell'obiettivo e richiede un corpo di prova supportato; una traduzione non supportata dell'obiettivo non produce alcun certificato |
| `from_fn_decl` | La conversione dei contratti di funzione sorgente restituisce `UnsupportedExpression`; firma, risultato, relazione del corpo e semantica dei connettivi non sono forniti da questo ponte |
| `from_refined_type` | La conversione dei tipi di raffinamento sorgente restituisce `UnsupportedExpression`; il suo tipo base effettivo e il legante non vengono sostituiti da `Universe(0)` |
| `VerificationGoal` / `from_refinement` | La costruzione formale esplicita dell'obiettivo rimane disponibile; `from_refinement` richiede un `Term` del kernel fornito dal chiamante per il tipo base e un predicato/contesto supportato |

Le API a basso livello richiedono input formali con scoping corretto. Non
stabiliscono una traduzione di una dichiarazione sorgente arbitraria, e costruire
un obiettivo non lo dimostra. Il controllo dei contratti lato compilatore a runtime e SMT
costituisce percorsi distinti con evidenze e confini di fiducia propri.

Le proposizioni con letterali booleani restano al di fuori della codifica supportata dal traduttore
sorgente. La CLI segnala l'elaborazione non supportata come `Skipped`; un'esecuzione in
cui ogni teorema viene saltato fallisce a meno che non venga richiesto `--allow-empty`.
Un profilo di ammissione non deve utilizzare tale override per rivendicare copertura di prova.

Gli atomi proposizionali liberi possono essere generalizzati come parametri formali opachi;
ciò è distinto dal tradurre il tipo di un parametro sorgente dichiarato.
Noesis deve associare l'esatto `claimed_type` formale al proprio enunciato inteso.
L'etichetta «verificato» di un produttore non stabilisce tale corrispondenza. L'[esportatore
di prove esterne](./proof-export.md) rifiuta gli obiettivi di prova finché non può
preservare l'esatto enunciato sorgente tipizzato.

Il confine dei sorgenti è implementato in
[`verification_goal.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/verification_goal.rs)
e [`tactic_elaborator.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/tactic_elaborator.rs).

`Certificate.metadata` non viene ispezionato per l'accettazione logica. Un nome di
teorema, un percorso sorgente, un'etichetta di fondamento o un conteggio dichiarato di risorse inseriti lì
non devono conferire autorità a un consumatore.

## Riprodurre accettazione e rifiuto {#reproduce-acceptance-and-rejection}

Da un checkout del linguaggio Verum, si selezioni esplicitamente il binario:

```bash
VERUM_BIN="$(command -v verum)"
"$VERUM_BIN" --version
shasum -a 256 "$VERUM_BIN"
"$VERUM_BIN" check-proof \
  core/verify/proof_term_examples/identity_at_universe_0.vproof
"$VERUM_BIN" check-proof \
  core/verify/proof_term_examples/adversarial/reject_free_variable.vproof
```

Il certificato di identità dovrebbe essere accettato. Il certificato con variabile libera
dovrebbe essere rifiutato con una diagnostica di variabile non associata. Un errore di installazione,
di parsing o di processo non è il risultato negativo atteso. Quando si sta valutando
un verificatore appena compilato, si imposti `VERUM_BIN` su quell'esatto
binario; un eseguibile installato globalmente potrebbe non contenere le modifiche ai sorgenti.

Per la raccolta di certificati inclusa nel repository e i meccanismi di confronto:

```bash
"$VERUM_BIN" audit --proof-term-library --format json
"$VERUM_BIN" audit --differential-kernel --format json
"$VERUM_BIN" audit --differential-lean-checker --format json
```

Questi sono controlli distinti. L'audit della libreria esercita i certificati
conservati. Il confronto in-process include gli algoritmi diretto e NbE
e un wrapper supportato da manifesto attorno all'algoritmo diretto. Il confronto Lean
esegue il verificatore di riferimento di Verum scritto in Lean; non
dimostra ogni teorema Verum nella logica oggetto propria di Lean.
Strumenti esterni mancanti, input saltati e disaccordi tra verificatori devono restare
visibili nel report. Noesis dovrebbe richiedere il completamento dei controlli selezionati
prima di pubblicare una ricevuta di accettazione.

Per la titolarità dei sorgenti e dei test, si vedano
[`check_proof.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/check_proof.rs),
[`proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/proof_checker.rs)
e gli [esempi canonici](https://github.com/verum-lang/verum/tree/main/core/verify/proof_term_examples).

## Limiti della ricostruzione dalla diagnostica {#limits-of-reconstruction-from-diagnostics}

Se due storie producono diagnostica conservata identica ma richiedono risposte
diverse a un'interrogazione storica, nessun decodificatore totale di tale diagnostica può rispondere
correttamente per entrambe. Ciò richiede l'uguaglianza della rappresentazione conservata **completa**;
l'uguaglianza di un sottoinsieme selezionato di campi è insufficiente.
Il risultato generale è dimostrato in `VerumExternalReplay.DiagnosticFactorization`
e verificato come certificati portatili da
`verification/certificates/check_diagnostic_fibres.py`. Applicarlo a un'implementazione
di archiviazione o fusione richiede evidenze separate per la collisione della proiezione
e le risposte diverse. Non certifica tale implementazione.

## Evidenze che Noesis deve conservare {#evidence-that-noesis-must-retain}

Quanto segue è un contratto lato consumatore, separato dall'attuale formato wire
`.vproof`. Può essere implementato senza dipendere da SYNARC.

| Record | Significato richiesto |
|---|---|
| Enunciato | Enunciato formale esatto, sua codifica e collegamento stabile all'asserzione leggibile dall'uomo |
| Ambiente | Assunzioni, definizioni, importazioni e relative identità di contenuto; il fondamento logico selezionato |
| Artefatto | Byte esatti del certificato e hash del contenuto; provenienza del produttore |
| Profilo del verificatore | Identità dell'eseguibile, versione di verificatore/calcolo, policy di decodifica e invocazione |
| Policy delle risorse | Limiti dichiarati, uso osservato ove disponibile, esito di timeout o esaurimento |
| Risultato | Accettato da questo profilo, certificato rifiutato oppure verifica incompleta/non disponibile, con diagnostica |
| Traduzione | Enunciati sorgente/destinazione ed evidenza che i rispettivi significati intesi corrispondono |

Un certificato rifiutato non dimostra la negazione del teorema rivendicato.
Una verifica incompleta non dimostra né il teorema né la sua negazione. Una verifica riuscita
dimostra il giudizio formale sotto le assunzioni del profilo; non
verifica una parafrasi in linguaggio naturale né un'asserzione empirica sul mondo.

Ogni modifica delle dipendenze crea un nuovo contesto di verifica. I risultati possono essere
riutilizzati solo quando l'intero enunciato, l'ambiente e le identità di policy corrispondono ancora,
oppure un trasporto verificato stabilisce la preservazione richiesta. Un
titolo di teorema o una stringa di citazione identici sono insufficienti. Si conservi la
vecchia ricevuta per il vecchio contesto anziché riscriverne silenziosamente il significato.

## Fondamenti e traduzioni {#foundations-and-translations}

`foundation_profile::FoundationDistribution` classifica le citazioni di framework
dichiarate, segnala i nomi non risolti e verifica una raccolta finita di
incompatibilità note. In particolare, il conflitto UIP/univalenza deve
essere interpretato nello stesso ambito di tipo/universo: UIP per una famiglia ristretta
di insiemi è diverso dall'asserire UIP per tutti i tipi in un universo
univalente. Un'etichetta di categoria da sola non può dirimere tale distinzione.

Noesis dovrebbe mantenere separati gli ambienti di teoria e rendere esplicite le
interpretazioni. Per una traduzione `T` dalla teoria `A` alla teoria `B`, la preservazione
delle prove richiede una mappa giustificata da ciascuna derivazione sorgente ammessa
`A ⊢ p : P` a una derivazione destinazione `B ⊢ T(p) : T(P)`, con le assunzioni tradotte
registrate. Fedeltà, conservatività ed equivalenza sono
proprietà più forti e necessitano di argomenti propri. Un file di destinazione che
introduce `T(P)` come assioma ha registrato un'assunzione, non ha trasportato
la propria prova sorgente.

L'[esportazione delle prove](./proof-export.md) e il
[replay su dimostratori esterni](../architecture/external-prover-verification.md)
devono pertanto essere classificati in base all'artefatto che verificano effettivamente:
impalcature di enunciati, derivazioni formali ed esportazioni metateoriche
condizionali hanno forza probatoria differente.

## Disciplina delle risorse {#resource-discipline}

L'ammissione nativa dei certificati verifica lo scope dei leganti durante l'attraversamento strutturale.
Una variabile fuori scope produce `unbound_variable` nella fase `admission`,
incluse le occorrenze in argomenti scartati, campi di tipi di dati e rami di
induzione. Una convalida di scope riuscita non implica una verifica dei tipi riuscita.

Un servizio di prova accetta artefatti non fidati. I limiti dovrebbero coprire decodifica,
dimensione e profondità dei termini, conversione, allocazioni e il processo esterno. Un contatore
di fuel su una singola routine di riduzione non limita l'intera transazione di
verifica né il suo picco di RAM. Si utilizzino isolamento di processo e limiti esterni
alle risorse laddove il verificatore selezionato non fornisca tali garanzie.

Il contratto inteso è monotono rispetto all'evidenza: esaurire un budget non conferisce
alcuna nuova autorità logica. Un servizio può riprovare con un budget maggiore mantenendo
l'enunciato e l'ambiente. La sua ricevuta deve distinguere un
tentativo limitato da un rifiuto completato e non deve trasformare una forma normale
troncata in una forma normale asserita.

## Cosa rende possibile questa architettura {#what-this-architecture-makes-possible}

La direzione utile di Verum è un'interfaccia comune e ispezionabile tra
codice eseguibile, termini di prova e dipendenze tra teorie. Per Noesis, ciò
supporta diverse capacità concrete:

- **Riutilizzo della conoscenza consapevole delle assunzioni:** preservare quali risultati restano
  disponibili quando cambia un fondamento, una definizione o un teorema importato.
- **Lavoro cross-teoria verificato:** separare le traduzioni di vocabolario dalle
  interpretazioni che preservano le prove e conservare gli obblighi di ciascun ponte.
- **Produttori di prove multipli:** esseri umani, tattiche, solutori e agenti cognitivi
  possono proporre artefatti attraverso la stessa interfaccia di ammissione. La loro identità
  non altera il requisito di prova.
- **Verifica limitata e rivedibile:** mantenere il lavoro incompleto azionabile,
  riproducibile e distinto dalle asserzioni stabilite.

Questi sono requisiti architetturali con interfacce testabili. Il completamento
significa che un adattatore effettivo preserva tali distinzioni attraverso importazione, verifica,
archiviazione e recupero. Il profilo non presuppone un decisore generale di consistenza,
un fondamento universale o una traduzione automatica delle prove.
