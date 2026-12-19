---
sidebar_position: 5
title: concurrency
description: π-Kalkül-Prozesse und Session-Typen — formale Grundlagen der Nebenläufigkeit.
status: regression-only
locale: "de"
canonicalId: "stdlib/concurrency"
canonicalSha256: "2f753be395ade1f7"
slug: "/de/docs/stdlib/concurrency"
---

# `core.concurrency` — Prozessalgebra & Session-Typen {#core-concurrency-process-algebra-session-types}

Formale Modelle für nebenläufige Berechnungen: der **π-Kalkül** (für
Prozesssemantik) und **Session-Typen** (für strukturierte
Protokollbeschreibungen). Wird intern vom Compiler für
Deadlock-Freiheits-Analysen sowie von Benutzercode verwendet, der auf
Typebene über Protokolle argumentiert.

| Datei | Inhalt |
|---|---|
| `process.vr` | `Process` (π-Kalkül), `substitute` |
| `session.vr` | `Protocol` (Session-Typen), `dual`, `compatible` |

Für Laufzeit-Nebenläufigkeit (Threads, Tasks, Channels) siehe
[`async`](/de/docs/stdlib/async) und [`sync`](/de/docs/stdlib/sync).

---

## π-Kalkül — `process.vr` {#π-calculus-process-vr}

### Termalgebra `Process` {#process-term-algebra}

```verum
type Process is
    | Zero                                                               // 0 — inerter Prozess
    | Par      { left: Heap<Process>, right: Heap<Process> }             // P | Q   — parallel
    | Restrict { name: Text, body: Heap<Process> }                       // (νx) P  — Namenseinschränkung
    | Send     { channel: Text, message: Text, cont: Heap<Process> }     // x⟨y⟩. P — auf x senden, Wert y
    | Recv     { channel: Text, binder: Text, cont: Heap<Process> }      // x(z). P — auf x empfangen, z binden
    | Replicate{ inner: Heap<Process> };                                 // !P      — unendliche Replikation
```

### Smart-Konstruktoren {#smart-constructors}

```verum
proc_zero() -> Process
proc_par(p: Process, q: Process) -> Process
proc_restrict(name: Text, body: Process) -> Process
proc_send(channel: Text, message: Text, cont: Process) -> Process
proc_recv(channel: Text, binder: Text, cont: Process) -> Process
proc_replicate(inner: Process) -> Process
```

### Substitution {#substitution}

```verum
substitute(p: Process, from: Text, to: Text) -> Process   // Capture-vermeidend
```

### COMM-Regel {#comm-rule}

Die charakteristische π-Kalkül-Reduktion:

```
x⟨y⟩. P  |  x(z). Q   →   P  |  Q[y/z]
```

Wird direkt übersetzt: `proc_par(proc_send("x", "y", P), proc_recv("x", "z", Q))`
reduziert sich bei übereinstimmenden Channel-Namen zu `proc_par(P, substitute(Q, "z", "y"))`.

---

## Session-Typen — `session.vr` {#session-types-session-vr}

Beschreiben Kommunikationsprotokolle auf Typebene. Ein Session-Typ ist
ein „Vertrag“, an den sich ein Channel zu halten verspricht.

### `Protocol` {#protocol}

```verum
type Protocol is
    | Send   { payload: Text, rest: Heap<Protocol> }       // !T. Rest — T senden, dann Rest
    | Recv   { payload: Text, rest: Heap<Protocol> }       // ?T. Rest — T empfangen, dann Rest
    | Offer  { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ & S₂ — Auswahl anbieten
    | Select { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ ⊕ S₂ — Auswahl treffen
    | End;                                                  // Protokollende
```

### Smart-Konstruktoren {#smart-constructors-1}

```verum
send(payload: Text, rest: Protocol) -> Protocol
recv(payload: Text, rest: Protocol) -> Protocol
offer(left: Protocol, right: Protocol) -> Protocol
select(left: Protocol, right: Protocol) -> Protocol
end() -> Protocol
```

### Dualität und Kompatibilität {#duality-and-compatibility}

```verum
dual(p: Protocol) -> Protocol
    // send ↔ recv, offer ↔ select, end ↔ end
compatible(a: Protocol, b: Protocol) -> Bool
    // genau dann kompatibel, wenn b == dual(a)
protocols_equal(a: Protocol, b: Protocol) -> Bool
```

### Beispiel — Login-dann-Abfrage-Protokoll {#example-login-then-query-protocol}

```verum
// Sicht des Clients
let client = send("Credentials",
               offer(
                 recv("UserData", end()),         // Erfolgszweig
                 recv("ErrorCode", end())));       // Fehlerzweig

// Die Sicht des Servers muss exakt dual(client) sein:
let server = recv("Credentials",
               select(
                 send("UserData", end()),
                 send("ErrorCode", end())));

assert(compatible(client, server));
```

Der Compiler nutzt Session-Typen im Modul `verum_types.session_types`,
um die Channel-Nutzung in `async`-Code typzuprüfen — und erkennt dabei
Deadlocks, vergessene Handshakes und Protokollverletzungen bereits zur
Kompilierzeit.

---

## Warum formale Modelle hier liegen {#why-formal-models-live-here}

Der π-Kalkül und Session-Typen sind **semantische Grundlagen**, keine
Laufzeitprimitive. Sie sind als Verum-Datentypen offengelegt, damit Sie:

- nebenläufige Systeme symbolisch **modellieren** können, bevor Sie sie implementieren;
- **verifizieren** können, dass eine konkrete Implementierung ihre Spezifikation verfeinert;
- zwischen Systemen **übersetzen** können, die unterschiedliche Nebenläufigkeitskalküle
  verwenden (CSP ↔ π-Kalkül ↔ Aktoren);
- **Eigenschaften beweisen** können (Deadlock-Freiheit, keine Channel-Nutzung nach dem Schließen,
  Fortschritt) mithilfe der Termalgebra und gängiger Bisimulationstaktiken.

Das eigene Modul `verum_types.session_types` des Compilers nutzt diese
Daten zur **Typprüfung der Channel-Nutzung** in `async`-Code — Deadlocks,
vergessene Handshakes und Protokollverletzungen werden zur Kompilierzeit
erkannt, sobald der Programmierer das Protokoll eines Channels deklariert.

## Häufige Muster {#common-patterns}

### Ein Client-Server-Protokoll mit Rekursion {#a-client-server-protocol-with-recursion}

```verum
// Echo-Server: Int empfangen, Int zurücksenden, Schleife.
fn echo_protocol() -> Protocol {
    let rec = Protocol.Recv { payload: "Int", rest: Heap.new(/* tail */) };
    // Ohne echte Rekursionsprimitive wird die Wiederholungsanzahl als
    // Replikation oder als entfaltetes endliches Präfix dargestellt.
    recv("Int", send("Int", recv("Int", send("Int", end()))))
}
```

### Verzweigung: „entweder Erfolg oder Fehler“ {#branching-either-succeed-or-fail}

```verum
// Der Client sendet Anmeldedaten, dann bietet der Server an:
//   - Erfolg: UserData senden, Ende
//   - Fehler: ErrorCode senden, Ende
let client = send("Credentials",
    offer(
        recv("UserData", end()),
        recv("ErrorCode", end()),
    ));
let server = dual(&client);
assert(compatible(&client, &server));
```

`offer` vs. `select`:

- **`offer(a, b)`** — „die Gegenseite wählt; ich behandle jede Wahl“
  (externe Auswahl).
- **`select(a, b)`** — „ich wähle; die Gegenseite behandelt jede Wahl“
  (interne Auswahl).

`dual` vertauscht `offer` ↔ `select`, passend zur Richtungsumkehr.

### Linearitätsprüfung {#linearity-checking}

Session-Typen kodieren **Linearität** — jedes Channel-Handle darf
genau einmal verwendet werden, bevor es konsumiert wird. Der Prüfer stellt sicher:

- Kein Channel wird nach `end` verwendet.
- Kein Channel bleibt ungenutzt (außer bei `End`-Protokollen).
- Kein doppeltes Senden oder doppeltes Empfangen auf demselben Handle.

## Zusammenspiel mit der Laufzeit {#interaction-with-the-runtime}

Zur Laufzeit wird Session-typisierter Code zu gewöhnlichen Channel-Operationen
kompiliert — `send`, `recv`, Pattern-Matching auf `Select`/`Offer`-Tags.
Der Session-Typ wird **gelöscht (erased)**; übrig bleibt ein geradliniges
typisiertes Channel-Protokoll ohne zusätzlichen Overhead über ein gewöhnliches
Paar (`Sender<T>`, `Receiver<T>`) hinaus.

Siehe [`stdlib/async`](/de/docs/stdlib/async) für die Laufzeitschicht und
[cookbook/channels](/de/docs/cookbook/channels) für die alltägliche Verwendung.

## Erweiterte Formen {#extended-forms}

### π-Kalkül-Reduktionen {#π-calculus-reductions}

Die COMM-Regel ist die einzige strukturelle Reduktion; Kongruenzen
erweitern sie:

```
P | 0 ≡ P                                (Identität)
P | Q ≡ Q | P                            (Kommutativität)
(P | Q) | R ≡ P | (Q | R)                (Assoziativität)
(νx)(P | Q) ≡ (νx)P | Q       wenn x ∉ fv(Q)   (Skopus-Extrusion)
(νx)(νy)P ≡ (νy)(νx)P                    (Einschränkungen kommutieren)
!P ≡ P | !P                              (Replikation entfaltet sich)
```

Diese Kongruenzen sind definitorisch. Das Modul stellt die Termalgebra
und das Capture-vermeidende `substitute` bereit; es liefert keinen Reduzierer
und kein Kongruenzorakel. Bauen Sie diese Operationen aus `substitute` und
Pattern-Matching auf `Process` auf.

### Multi-Party-Session-Typen {#multi-party-session-types}

Einseitige Dualität genügt für 2-Parteien-Protokolle; für N-Parteien-Protokolle
verwenden Sie **globale Typen** — diese projizieren auf den lokalen Typ jeder Rolle.
Das aktuelle Modell von Verum unterstützt nur binäre Session-Typen;
Multi-Party-Erweiterungen sind experimentell (siehe
`vcs/specs/L3-extended/multi_party/`).

## Querverweise {#cross-references}

- **[async](/de/docs/stdlib/async)** — die Laufzeitimplementierung von
  Channels (`Sender`/`Receiver`).
- **[sync](/de/docs/stdlib/sync)** — Synchronisationsprimitive auf
  niedrigerer Ebene.
- **[logic](/de/docs/stdlib/logic)** — lineare Logik, die Metatheorie hinter
  Session-Typen (Session-Typen sind Propositionen der linearen Logik
  unter einer Korrespondenz im Stil von Curry–Howard).
- **[control](/de/docs/stdlib/control)** — abgegrenzte Fortsetzungen (Delimited Continuations); können
  zur Kodierung von Session-Protokollen verwendet werden.
- **[cookbook/channels](/de/docs/cookbook/channels)** — alltägliche
  Channel-Verwendung.
- **[language/async-concurrency](/de/docs/language/async-concurrency)** —
  Laufzeitoberfläche.
