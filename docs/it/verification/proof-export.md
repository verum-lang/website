---
sidebar_position: 9
title: "Esportazione delle prove"
description: "Documentazione di Verum: Esportazione delle prove."
locale: "it"
canonicalId: "verification/proof-export"
canonicalSha256: "f1d710e5d2eacbc7"
slug: "/it/docs/verification/proof-export"
---

# Esportazione delle prove {#proof-export}

Attualmente `verum export` **rifiuta** i target di prova Lean, Coq,
Dedukti, Metamath e Agda prima di creare file di output. L'esportatore di
progetto non trasporta ancora l'esatto enunciato sorgente tipizzato fino
a questi renderer. Stampare `axiom name : Prop`, `sorry`, `Admitted` oppure
un corpo di prova sconosciuto non stabilirebbe quell'enunciato. Una
citazione del sorgente o un file accessorio di provenienza non possono
rimediare a questa traduzione mancante.

Il rifiuto preserva l'output esistente selezionato dall'utente ed emette
una diagnostica esplicita di non supporto. Ripetere il comando non
sovrascrive un vecchio artefatto né lo sostituisce silenziosamente con uno
scaffold. Gli scaffold storici rimangono input di migrazione incompleti
ovunque siano stati memorizzati in precedenza.

## Artefatti distinti {#distinct-artifacts}

| Artefatto | Significato |
|---|---|
| Giudizio `verum-native/1` | Enunciato nativo esatto e certificato rieseguito dal controllore portabile |
| Giudizio `verum-native-funext/1` | Replay nativo sotto estensionalità funzionale dipendente selezionata esplicitamente |
| Portatore `verum-source-pi-id/1` | Sorgente effettivo più dichiarazione selezionata, elaborati sotto un profilo logico esplicito |
| Portatore `verum-source-finite/1` | Corpo della funzione finita effettiva e contratti, elaborati in un giudizio nativo su tutti gli input |
| `.vproof` | Certificato chiuso minimo accettato da `check-proof` secondo il proprio contratto di input |
| `SmtCertificate` | Busta del solver con un confine di fiducia di replay separato; il replay strutturale non è autorità di prova |
| IR tipizzato | Rappresentazione del programma, non prova di un teorema esterno |
| Output OWL 2 | Rappresentazione di ontologia, non automaticamente una prova dei contratti sorgente |
| Sidecar storico di provenienza | Attribuzione del sorgente, non certificato di un teorema |

I renderer esterni mantenuti sono componenti implementativi, non percorsi
abilitati di ammissione delle prove di progetto. Le applicazioni supportate
preservano ogni argomento esplicito. Un renderer rifiuta proposizioni
intermedie, legami con scope o istanziazioni generiche che non riesce a
tradurre fedelmente; non può omettere tali passi e dimostrare soltanto la
conclusione finale. I soli test di formattazione non stabiliscono
l'accettazione da parte del controllore target. Un controllo mirato
indipendente in Lean verifica un'applicazione effettivamente renderizzata e
rifiuta la stessa applicazione con un argomento errato. Ciò non stabilisce
la correttezza generale della traduzione. Per il controllo sorgente/nativo
oggi, usa il [profilo del sistema di conoscenza](./knowledge-systems.md) o
l'esplicito [profilo delle funzioni sorgente finite](../tooling/native-proof-replay.md#finite-source-function-contracts).

## Condizioni per abilitare un target di prova {#conditions-for-enabling-a-proof-target}

Una traduzione completata deve preservare l'intero enunciato sorgente:
legami, universi, tipi dipendenti, premesse, definizioni e assiomi ammessi.
Un termine di prova deve abitare il proprio enunciato tradotto; una
proposizione da sola non è la propria prova. Il controllore target deve
eseguire il replay di quel termine senza alcuna assunzione non dichiarata
o buco ammesso. Le identità di sorgente/target e gli esiti del controllore
devono essere conservati.

La preservazione delle prove è più debole rispetto a conservatività,
fedeltà o equivalenza dei fondamenti. Tali proprietà richiedono prove
proprie. Una singola etichetta di framework non può stabilirne alcuna.

Il gate di ammissione del progetto si trova in
[`commands/export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/export.rs).
L'elaboratore indipendente del sorgente si trova in
[`verum_source_proof`](https://github.com/verum-lang/verum/tree/main/crates/verum_source_proof).
