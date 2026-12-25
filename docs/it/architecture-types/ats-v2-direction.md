---
sidebar_position: 90
title: "ATS-V-2 — Architettura inference-first"
description: "Tipizzazione architetturale inference-first: righe di capability calcolate, intento fissato, giudizio bidirezionale, confini di protocollo delimitati e il contratto verum arch query."
locale: "it"
canonicalId: "architecture-types/ats-v2-direction"
canonicalSha256: "5949aad80f6b36bd"
slug: "/it/docs/architecture-types/ats-v2-direction"
---

# ATS-V-2 — Inference-First {#ats-v-2-inference-first}

ATS-V-1, documentato in questa sezione, è un sistema *dichiarativo*:
l'autore scrive `@arch_module(...)` e il compilatore verifica la
dichiarazione asserita. L'esperienza con le annotazioni dichiarative mostra
la modalità di fallimento a cui questa direzione espone: uno strato di
annotazioni che non viene confrontato continuamente con il codice effettivo
accumula falsità sicure di sé (si veda la nota di aggiornamento nel
[post sul blog Architecture-as-Types](/it/blog/architecture-as-types)).

ATS-V-2 inverte la direzione della verità: il compilatore inferisce prima
i fatti sulle capability direttamente dal codice e confronta tali fatti
inferiti con qualsiasi vincolo `@arch_module(...)` scritto dall'autore.

## La legge a due livelli {#the-two-layer-law}

1. **Shape inferita.** Il compilatore raccoglie i fatti sulle capability per
   le operazioni riconosciute e li propaga attraverso le chiamate risolte,
   inclusi gli helper mutuamente ricorsivi. Una sessione di compilazione può
   fornire i riepiloghi dei moduli compilati in precedenza. Una query su
   singolo file elenca i chiamati montati che non è riuscita a risolvere. Un
   riepilogo di ordine superiore può mantenere una riga aperta per una
   callback finché il chiamante non fornisce un argomento.
2. **Shape fissata.** Un modulo può vincolare le capability richieste con
   `requires`. Il confronto identifica le capability inferite al di fuori di
   tale vincolo (`escalations`). Quando tutti gli archi tracciati e le
   variabili di riga sono risolti, identifica anche i diritti dichiarati
   assenti dai fatti estratti (`dead_rights`). L'omissione di `requires` non
   vincola questa superficie; `requires: []` non consente esplicitamente alcuna
   capability richiesta. `exposes` dichiara in modo indipendente la superficie
   offerta e non concede il permesso di esercitare tali capability nel corpo.

Ogni fatto porta con sé la propria provenienza. Un fatto `computed` proviene
direttamente dall'analisi del corpo. Un fatto `cited` si basa su un limite
dichiarato (ad esempio, un `@max_shape` di protocollo o un'annotazione FFI).
Una citazione incontrata in qualsiasi punto di una catena di chiamate ricorsiva
si propaga ai chiamanti che ne dipendono. Un argomento callback assente
mantiene aperta la propria riga; per chiudere una callback come pura, il suo
argomento effettivo deve fornire una riga vuota.

## Confini delimitati {#bounded-seams}

- **I protocolli dichiarano `@max_shape(...)`** — il limite superiore delle
  loro implementazioni (ad esempio,
  `@max_shape(requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])`).
  Una chiamata attraverso un parametro tipizzato a protocollo contribuisce con
  il limite come fatto citato (`cited`) e mantiene chiuso il riepilogo del
  chiamante. La cancellazione del tipo non ricicla capability: la
  memorizzazione in uno slot tipizzato a protocollo è giudicata secondo lo
  stesso limite.
- **Extern / FFI** non viene mai inferito oltre il confine esterno: reca un
  vincolo obbligatorio, registrato come `cited` sotto l'autorità dell'autore.

## Confine di applicazione a livello di processo {#process-level-enforcement-boundary}

Un ulteriore obiettivo progettuale per ATS-V-2 è compilare le shape di
capability dichiarate in meccanismi di applicazione a livello di sistema
operativo: filtri di syscall di processo derivati dalla Shape, abbinati a un
controllo statico del flusso di valori tra domini che rifiuti a tempo di
compilazione i payload recanti diritti non consentiti dal dominio di
destinazione. Poiché i filtri di syscall del sistema operativo possono solo
restringere, l'ampliamento dei diritti richiede un nuovo confine di processo
anziché la mutazione di un filtro esistente.

**Limitazione attuale:** l'emissione di filtri di syscall a livello di
processo e l'applicazione del flusso di capability tra domini sono specifiche
di progettazione e non sono ancora emesse dal compilatore. L'inferenza
statica, i confini `@max_shape` dei protocolli e il confronto tramite
`verum arch query` costituiscono la superficie implementata.

## Superficie attuale di query e inferenza {#what-ships-today}

- **`verum arch query --at FILE [--json]`** — riporta la superficie di
  capability inferita, il vincolo fissato dall'autore, la provenienza per
  atomo (`computed` o `cited: <source>`), i riepiloghi per funzione (`function`,
  `atoms`, `open_over`) e `unresolved_calls`. Nell'output JSON:
  - `comparison` distingue `unpinned`, `partial`, `ground_match` e
    `ground_difference`.
  - Un risultato `partial` mantiene gli `escalations` noti e lascia
    `dead_rights` a `null` (righe aperte o chiamate non risolte impediscono di
    affermare che un diritto sia morto).
  - `pinned` riporta il vincolo `requires` scritto dall'autore;
    `pinned_exposes` riporta `exposes` separatamente. In entrambi i campi,
    `null` indica omissione e `[]` indica esplicitamente vuoto. I soli metadati
    non relativi alle capability non creano un vincolo vuoto.
  - Dichiarazioni `@arch_module(...)` non valide fanno fallire la query.
  - Un `ground_match` confronta i fatti sulle capability estratti con il
    vincolo `requires`; non stabilisce l'equivalenza comportamentale né
    verifica la superficie `exposes`.
- **Inferenza transitiva tra moduli** nella fase ATS-V del compilatore
  (`crates/verum_compiler/src/pipeline/ats_v_phase.rs`), che alimenta le
  stesse diagnostiche `ATS-V-AP-001` (`CapabilityEscalation`) documentate in
  questa sezione.
- **Dichiarazioni `@max_shape` dei protocolli**, raccolte per modulo nella
  sessione del compilatore e applicate attraverso i confini di chiamata
  tipizzati a protocollo.
