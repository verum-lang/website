---
sidebar_position: 8
title: Verifica differenziale dei kernel
description: Verifica diretta delle prove e tramite NbE, un wrapper di policy basato su manifest e ambito della verifica incrociata tra implementazioni.
slug: "/it/docs/verification/two-kernel-architecture"
locale: "it"
canonicalId: "verification/two-kernel-architecture"
canonicalSha256: "9c5c17d3f51316e3"
---

# Verifica differenziale dei kernel {#differential-kernel-verification}

Il registro di Verum esegue più meccanismi di verifica sullo stesso
certificato. Il verificatore diretto e il verificatore NbE impiegano
algoritmi diversi. Lo slot `kernel_v0` incapsula il verificatore diretto
aggiungendo controlli sul manifest e sulle policy metateoriche. Questa
distinzione determina quali categorie di difetti condivisi un confronto
possa far emergere.

## Avvio rapido {#quick-start}

Verifica un'identità aritmetica chiusa che sia il verificatore a sostituzione sia il verificatore NbE di Verum convalidano in modo identico:

```verum
/// Closed arithmetic claim checked identically by both the substitution and NbE checkers.
theorem add_zero_left_right(n: Int)
    ensures 0 + n == n + 0
{
    proof by auto
}

fn main() {
    assert_eq(0 + 73, 73 + 0);
    print("two-kernel-architecture identity verified: 0 + 73 == 73 + 0");
}
```

## 1. Perché più kernel? {#1-why-multiple-kernels}

Implementazioni indipendenti possono divergere a causa di un difetto nella
sostituzione, nella conversione, nella tipizzazione o nella gestione degli
universi. Confrontarle su certificati validi e non validi rende tali
discrepanze riproducibili. L'accordo non esclude un errore condiviso nella
specifica, un bug in un helper condiviso o un caso non esercitato.

L'unità di confronto è un certificato nel frammento supportato, non ogni
funzionalità rappresentata dal più ampio crate `verum_kernel`. Un risultato
deve identificare le implementazioni partecipanti e indicare se le loro
verifiche si sono concluse entro i limiti selezionati.

## 2. Il kernel della base fidata — Algoritmo A {#2-the-trusted-base-kernel-algorithm-a}

`verum_kernel::proof_checker` verifica un linguaggio `Term` con indici di
de Bruijn dotato di funzioni dipendenti, coppie dipendenti, espressioni
di livello di universo e tipi identità con l'eliminatore di trasporto
implementato. Esegue esplicitamente lo shifting, la sostituzione e il
controllo di conversione.

Un `Certificate` chiuso contiene il termine e il tipo dichiarato.
`Certificate::verify` verifica il tipo dichiarato e il termine nel contesto
vuoto. Nodi arbitrari SMT, di raffinamento, cubici e di assiomi di
framework non fanno parte di questo linguaggio. Si veda il
[riferimento delle regole](./trusted-kernel.md).

## 3. Il kernel NbE — Algoritmo B {#3-the-nbe-kernel-algorithm-b}

`verum_kernel::proof_checker_nbe` verifica lo stesso linguaggio di termini
mediante Normalisation by Evaluation (NbE). I termini vengono valutati in
valori e chiusure; la quotatura ricostruisce le forme normali per il
confronto.

Gli algoritmi di valutazione e di gestione dei binder differiscono da quelli
del verificatore diretto. Le implementazioni condividono la sintassi, le
rappresentazioni dei livelli e i tipi di errore, inclusi gli helper per i
livelli. Pertanto un difetto nella normalizzazione condivisa degli universi
può colpire entrambi. «Algoritmo diverso» è una proprietà ingegneristica
utile, non una dichiarazione di completa indipendenza implementativa.

## 4. Il verificatore di manifest `kernel_v0` — Algoritmo C {#4-the-kernelv0-manifest-verifier-algorithm-c}

`KernelV0Kernel::verify` esegue queste operazioni:

1. Invoca `Certificate::verify`, il verificatore diretto.
2. Verifica la policy sullo stato di scaricamento del manifest di bootstrap.
3. Verifica i requisiti metateorici dichiarati rispetto a un limite superiore configurato.
4. Verifica i corrispondenti risultati di dispatch strict-intrinsic.

Questo wrapper può rilevare una deriva del manifest o delle policy. Non può
confutare autonomamente un verdetto errato su un termine già condiviso con il
suo primo passo. Né compila ed esegue il corpus di bootstrap in linguaggio
Verum come un verificatore di prove separato. L'etichetta «Algoritmo C»
designa uno slot del registro, non una terza implementazione indipendente
della conversione.

L'autorità è visibile in
[`kernel_registry.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/kernel_registry.rs).

## 5. Il gate differenziale {#5-the-differential-gate}

Eseguire da un checkout di Verum con il binario desiderato selezionato:

```bash
verum audit --differential-kernel --format json
```

L'audit utilizza la batteria canonica di `verum_kernel::canonical_battery`.
Il registro segnala accettazione unanime, rifiuto unanime oppure disaccordo
con la diagnostica dei verificatori partecipanti. La batteria include casi di
rifiuto atteso: accettare ogni input è un difetto, non un audit riuscito.

`verum check-proof file.vproof` utilizza il verificatore diretto. Non
esegue implicitamente l'intero registro. I consumatori che richiedono più
verifiche devono invocare il profilo di confronto selezionato e conservarne
il risultato.

Un errore restituito da un verificatore può riflettere un input non
supportato, un limite di risorse o una restrizione di policy. Prima di
affermare che un altro verificatore abbia accettato un teorema non valido,
occorre esaminare l'esito concreto. Anche un certificato malformato e una
proposizione matematica falsa sono affermazioni distinte.

## 6. Strato di fuzzing per mutazione {#6-mutation-fuzz-layer}

```bash
verum audit --differential-kernel-fuzz --format json
```

L'audit per mutazione esplora modifiche ai certificati seed e conserva i
controesempi all'accordo. La copertura dipende dal corpus di seed, dalle
operazioni di mutazione e dal budget. Un disaccordo minimizzato costituisce
un'evidenza di regressione utile; l'assenza di disaccordo non equivale a una
verifica esaustiva del calcolo o delle sue implementazioni.

Per il confronto cross-linguaggio:

```bash
verum audit --differential-lean-checker --format json
```

Questo comando esegue un verificatore di riferimento Verum eseguibile
scritto in Lean. Ciò è diverso dal dimostrare in Lean la correttezza del
verificatore, ed è nuovamente diverso dall'esportare ogni prova Verum come
derivazione nella teoria dei tipi propria di Lean. Si veda
[il protocollo di confronto Lean](../architecture/differential-lean-checker.md).

## 7. Perno di liveness — la verifica del meccanismo di audit {#7-liveness-pin-the-audit-s-own-check}

Un verificatore intenzionalmente sempre-accettante è un utile test double:
deve risultare in disaccordo sui controlli di rifiuto. Questo verifica che
l'harness confronti effettivamente gli esiti. I controlli positivi
impediscono inoltre che un'implementazione difettosa che rifiuta tutto
appaia riuscita.

Mantenere questi controlli separati dall'autorità di produzione. Un test
double può esercitare l'audit; non deve mai contribuire con un voto che
autorizza un teorema.

## 8. Perché questo conta nella pratica {#8-why-this-matters-in-practice}

Per un sistema di gestione delle teorie, una ricevuta di confronto
identifica un artefatto, i meccanismi che lo hanno verificato, i loro
risultati e qualsiasi eventuale disaccordo. Supporta segnalazioni di
regressione precise e la riverifica dopo un aggiornamento del verificatore.
Il [profilo Noesis](./knowledge-systems.md) mantiene questa evidenza separata
dalle assunzioni fondazionali e dalle dichiarazioni di traduzione.

Questa tecnica ha dei precedenti. La documentazione stessa di Lean descrive
implementazioni indipendenti del verificatore; il contributo di Verum va
giudicato in base alla copertura implementata e all'integrazione effettiva,
piuttosto che sull'affermazione che altri sistemi siano privi di verifica
indipendente.
[Documentazione del kernel di Lean](https://lean-lang.org/doc/reference/latest/Elaboration-and-Compilation/).

## 9. La delega di fiducia {#9-the-trust-delegation}

Ogni certificato accettato resta subordinato alla correttezza del
verificatore selezionato, del decoder e dell'ambiente di esecuzione.
Confrontare gli algoritmi riduce l'esposizione ad alcuni errori
implementativi. Non elimina le dipendenze da codice condiviso, compilatore o
hardware, e non dimostra la corrispondenza tra l'enunciato formale e
l'affermazione esterna intesa.

Le voci del manifest e le citazioni di framework documentano assunzioni
aggiuntive; non possono sostituire una derivazione mancante. Mantenere
distinti la verifica delle prove, gli inventari delle assunzioni e le
evidenze di preservazione della compilazione.

## 10. Contratto di self-hosting {#10-self-hosting-contract}

Un verificatore self-hosted richiederebbe un'implementazione eseguibile in
Verum, un percorso di bootstrap/compilatore fissato e test di confronto sullo
stesso linguaggio di certificati. Anche la sua compilazione e la sua
metateoria richiederebbero un argomento esplicito di fiducia. L'attuale
wrapper basato su manifest non stabilisce tali proprietà limitandosi a
leggere dichiarazioni scritte in Verum.

## 11. Riferimenti incrociati {#11-cross-references}

- [Regole dei termini di prova](./trusted-kernel.md)
- [Confini di fiducia del kernel](../architecture/trusted-kernel.md)
- [Protocollo differenziale in-process](../architecture/three-kernel-differential.md)
- [Replay su prover esterni](../architecture/external-prover-verification.md)
- [Profilo di verifica per sistemi di conoscenza](./knowledge-systems.md)
