---
id: "page:/it/blog/verum-examined"
slug: "/it/blog/verum-examined"
title: "Perché Verum accetta la porta zero in un punto e la rifiuta in un altro"
description: "Confronta due chiamate della libreria standard, individua un errore a 65535 e scopri perché un verificatore può accettare una funzione che rifiuta ogni porta."
publishedAt: "2026-04-17"
authors: ["Verum Team"]
cover: { src: "/img/blog/verum-examined.svg", width: 960, height: 540 }
tags: ["scripting", "testing", "contracts", "verification"]
locale: "it"
canonicalId: "page:/blog/verum-examined"
canonicalSha256: "d9c57ff91a5882ba"
---

# Perché Verum accetta la porta zero in un punto e la rifiuta in un altro {#verum-examined-making-program-intent-checkable}

[Blog di ingegneria Verum](/it/blog) · 1 / 3 · *Pubblicato il 2026-04-17 · Verum Team*

Lo zero funziona in una parte della libreria standard di Verum e fallisce in un'altra. Costruisci un indirizzo socket IPv4 con porta zero e potrai rileggere zero. Passa lo stesso intero al parser di configurazione della shell e otterrai un errore. Quale dei due comportamenti dovrebbe seguire un validatore?

Vogliamo un campo di configurazione che indichi una **porta fissa**. Questo ci dà una regola precisa: accettare ogni intero da 1 a 65535 inclusi e rifiutare tutto il resto. Confronteremo una piccola implementazione con la libreria, introdurremo un errore di una sola cifra e poi forniremo al verificatore un'implementazione molto peggiore che riesce comunque a dimostrare corretta.

## Quale operazione accetta lo zero? {#a-language-surface-that-exposes-intent}

[`SocketAddrV4.new`](https://github.com/verum-lang/verum/blob/main/core/net/addr.vr) costruisce un indirizzo. Il suo intervallo include lo zero. [`PortNumber.parse`](https://github.com/verum-lang/verum/blob/main/core/shell/verify.vr) accetta un intero e restituisce un `Result`. Il suo limite inferiore è uno. Possiamo chiamare entrambe le operazioni senza aprire alcun socket.

Salva questo codice come `ports.vr`. La prima riga imposta il file in [modalità script](/it/docs/getting-started/script-mode), così le chiamate possono stare accanto alle dichiarazioni delle funzioni.

```verum
#!/usr/bin/env verum
mount core.shell.verify.{PortNumber};
mount core.net.addr.{Ipv4Addr, SocketAddrV4};

fn valid_port(n: Int) -> Bool { n > 0 && n < 65536 }

fn sample(n: Int, expected: Bool) {
    let parsed = PortNumber.parse(n).is_ok();
    let ours = valid_port(n);
    print(f"{n} parser={parsed} policy={ours}");
    assert(parsed == expected);
    assert(ours == expected);
}

let addr = SocketAddrV4.new(Ipv4Addr.localhost(), 0);
assert(addr.port() == 0);
sample(443, true);
sample(-1, false);
sample(0, false);
sample(1, true);
sample(65534, true);
sample(65535, true);
sample(65536, false);
```

```sh
verum check ports.vr
verum run --interp ports.vr
```

L'asserzione sull'indirizzo ha successo. L'interprete stampa queste righe e termina con successo.

```text
443 parser=true policy=true
-1 parser=false policy=false
0 parser=false policy=false
1 parser=true policy=true
65534 parser=true policy=true
65535 parser=true policy=true
65536 parser=false policy=false
```

Perché passare `expected` quando abbiamo già due implementazioni da confrontare? Se entrambe accettassero lo zero, concorderebbero tra loro pur violando la regola di configurazione. Ogni asserzione confronta la propria risposta con la decisione scritta nel caso di test.

## L'ultima riga prima che l'asserzione fallisca {#verification-results-have-different-meanings}

Solo in `valid_port`, modifica `n < 65536` in `n < 65535`. Esegui gli stessi comandi. Entrambe le espressioni hanno tipo `Bool`, quindi `check` continua ad avere successo. L'interprete arriva fino a questa coppia di righe.

```text
65534 parser=true policy=true
65535 parser=true policy=false
```

La seconda asserzione in `sample` fallisce e il processo termina con codice 1. La riga mancante per 65536 è importante quando si legge un report di test: quel caso è presente nel file, ma questa esecuzione non lo ha mai raggiunto. Ripristina il confronto originale.

## Chiedere l'input che viola la regola {#types-and-contracts-make-requirements-inspectable}

Metti il predicato in un file separato, `policy.vr`. Scrivi la [postcondizione](/it/docs/verification/contracts) usando i limiti inclusivi del requisito e mantieni il limite superiore esclusivo nel corpo.

```verum
fn valid_port(n: Int) -> Bool
    ensures result == (1 <= n && n <= 65535)
{
    n > 0 && n < 65536
}
```

```sh
verum check policy.vr
verum verify policy.vr
```

Il report di verifica mostra `1 proved`. Per cercare una violazione, il verificatore ha bisogno di un intero per cui il corpo e la postcondizione siano in disaccordo. Sugli interi, il valore più grande strettamente inferiore a 65536 è 65535. All'estremo opposto, il più piccolo intero maggiore di zero è uno. Le espressioni concordano in tutto l'intervallo e anche al di fuori di esso.

Applica la stessa modifica nel corpo di `policy.vr`, lasciando intatto `ensures`. Questa volta `verify` termina con un fallimento e restituisce il seguente controesempio.

```text
n = 65535
result = false
```

Il verificatore non ha ricevuto alcun elenco di porte di esempio. Il suo input era una funzione e un'affermazione sul valore che restituisce. Un timeout o un report privo di obblighi lascerebbero tale affermazione irrisolta.

## Una funzione verificata che rifiuta ogni porta {#packages-and-foundations-need-an-auditable-trust-boundary}

Un commento plausibile in fase di revisione è «assicurati che ogni porta accettata rientri nell'intervallo». Prova esattamente questo requisito in `weak.vr`.

```verum
fn valid_port(n: Int) -> Bool
    ensures !result || (1 <= n && n <= 65535)
{
    false
}
```

```sh
verum verify weak.vr
```

Il report indica nuovamente `1 proved`. Leggi `!result || …` da sinistra a destra: ogni volta che la funzione rifiuta una porta, il primo termine è già vero. Non esiste alcun input su cui il secondo termine debba fare alcun lavoro.

Sostituisci solo `!result ||` con `result ==` e verifica di nuovo il file. Con la regola bidirezionale originale, la nostra esecuzione ha trovato `n = 1` e `result = false`. Qualsiasi intero nell'intervallo consentito esporrebbe lo stesso difetto.

## Cosa mantenere nella suite di test {#dependencies-computation-and-architecture-answer-different-questions}

Mantieni il caso zero accanto alle due chiamate di libreria: registra quale API corrisponde a questo campo. Mantieni il caso 65535 perché distingue i due limiti superiori. E quando esamini un nuovo contratto, prova a sostituire il corpo con una costante: se la dimostrazione continua a passare, controlla quale direzione del requisito hai scritto.

La dimostrazione per `policy.vr` copre il predicato sugli interi. Lo script verifica il parser su sette input. Nessuno dei due esercizi analizza una stringa di configurazione né tenta di effettuare il bind di un indirizzo. Un controllo in fase di deployment deve comunque tentare il bind effettivo e gestire il caso di una porta occupata.

[L'articolo successivo](/it/blog/architecture-as-types) si chiede quando uno scrittore può confermare una modifica. [Il terzo](/it/blog/ai-agents-tests-and-proofs) esamina una modifica che preserva ogni output violando al contempo una condizione su una chiamata.
