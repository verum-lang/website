---
sidebar_position: 5
title: concurrency
description: π-Kalkül-Prozesse und Session-Typen — formale Grundlagen der Nebenläufigkeit.
status: partial
status_detail: "Interpreter-Konformitätstests bestehen für core-tests/concurrency/{process,session} und decken Pi-Kalkül-Terme, freie Namen, Capture-vermeidende Substitution, Alpha-Äquivalenz, Clone/Eq, Session-Protocol-Dualität, Kompatibilität und strukturelle Gleichheit ab. Native AOT-Parität wird gesondert verfolgt."
locale: "de"
canonicalId: "stdlib/concurrency"
canonicalSha256: "f4ba07ebacb86dc8"
slug: "/de/docs/stdlib/concurrency"
---

# `core.concurrency` — Prozessalgebra & Session-Typen {#core-concurrency-process-algebra-session-types}

Formale Modelle für nebenläufige Berechnungen: der **π-Kalkül** (für
Prozesssemantik) und **Session-Typen** (für strukturierte
Protokollbeschreibungen). Beide Module sind das benutzerseitige Spiegelbild der
Compilerkerne `verum_types::pi_calculus` und `verum_types::session_types` und
stellen algebraische Datentypen bereit, um nebenläufige Protokolle direkt in
Verum zu modellieren und über sie zu argumentieren.

| Datei | Inhalt |
|---|---|
| `process.vr` | `Process` (π-Kalkül), Smart-Konstruktoren, `free_names`, `substitute`, `alpha_eq` |
| `session.vr` | `Protocol` (Session-Typen), Smart-Konstruktoren, `dual`, `compatible`, `protocols_equal` |

Für Laufzeit-Nebenläufigkeit (Threads, Tasks, Channels) siehe
[`async`](/de/docs/stdlib/async) und [`sync`](/de/docs/stdlib/sync).

## Ein Nebenläufigkeitsmodul wählen {#choosing-a-concurrency-module}

| Ziel | Modul | Leistungsumfang |
|---|---|---|
| Asynchrone Tasks starten, strukturierter Abbruch, Channels, select | [`core.async`](./async.md) | `Nursery`, `Future`, `Stream`, begrenzte/unbegrenzte Channels, `select` |
| OS-Thread-Sperren, Atomics, Barrieren, wartefreie Primitive | [`core.sync`](./sync.md) | `Mutex`, `RwLock`, `AtomicInt`, `Once`, `Barrier`, `Condvar` |
| Nebenläufige π-Kalkül-Prozesse modellieren und vergleichen | `core.concurrency.process` | `Process`-AST, `free_names`, Capture-vermeidendes `substitute`, `alpha_eq` |
| Zwei-Parteien-Kommunikationsprotokolle spezifizieren und verifizieren | `core.concurrency.session` | Session-`Protocol`-AST, `dual`, `compatible`, strukturelles `protocols_equal` |

## Schnellstart {#quick-start}

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};
mount core.concurrency.session.{Protocol, send, recv, end, dual, compatible};

fn client_proto() -> Protocol {
    send("Request", recv("Reply", end()))
}

fn main() {
    // 1. π-Kalkül-α-Äquivalenz ignoriert gebundene Channel-Schreibweisen
    let p = proc_restrict("x", proc_send("x", "ping", proc_zero()));
    let q = proc_restrict("y", proc_send("y", "ping", proc_zero()));
    assert(alpha_eq(&p, &q));

    // 2. Session-Typ-Dualität prüft komplementäre Client-/Server-Protokolle
    let server = dual(client_proto());
    assert(compatible(client_proto(), server));
}
```

---

## π-Kalkül — `process.vr` {#π-calculus-process-vr}

### Termalgebra `Process` {#process-term-algebra}

```verum
public type Process is
    | Zero                                                               // 0 — inerter Prozess
    | Par       { left: Heap<Process>, right: Heap<Process> }            // P | Q   — parallel
    | Restrict  { name: Text, body: Heap<Process> }                      // (νx) P  — Namenseinschränkung
    | Send      { channel: Text, message: Text, cont: Heap<Process> }    // x⟨y⟩. P — auf x senden, Wert y
    | Recv      { channel: Text, binder: Text, cont: Heap<Process> }     // x(z). P — auf x empfangen, z binden
    | Replicate { inner: Heap<Process> };                                // !P      — unendliche Replikation
```

`Process` implementiert `PartialEq`, `Eq`, `Clone`, `Display` und `Debug`. Beachten Sie,
dass `PartialEq` / `Eq` **strukturelle (syntaktische)** Gleichheit prüfen:
`(νx) P` und `(νy) P[x:=y]` sind unter `==` ungleich. Verwenden Sie `alpha_eq`
für α-Äquivalenz.

### Smart-Konstruktoren {#smart-constructors}

```verum
public fn proc_zero() -> Process;
public fn proc_par(p: Process, q: Process) -> Process;
public fn proc_restrict(name: Text, body: Process) -> Process;
public fn proc_send(channel: Text, message: Text, cont: Process) -> Process;
public fn proc_recv(channel: Text, binder: Text, cont: Process) -> Process;
public fn proc_replicate(inner: Process) -> Process;
```

### Freie Namen, Substitution und α-Äquivalenz {#free-names-substitution-and-α-equivalence}

```verum
public fn free_names(p: &Process, out: &mut Set<Text>);
public fn substitute(p: Process, from: Text, to: Text) -> Process; // Capture-vermeidend
public fn alpha_eq(p: &Process, q: &Process) -> Bool;              // α-Äquivalenz auf De-Bruijn-Ebene
```

- `free_names` sammelt jeden Channel-, Nachrichten- oder Objektnamen, der
  außerhalb des Geltungsbereichs eines umschließenden `Restrict`- oder
  `Recv`-Binders auftritt.
- `substitute` ersetzt freie Vorkommen von `from` durch `to` und benennt jeden
  Binder (`Restrict` oder `Recv`) per α-Umbenennung um, der andernfalls `to`
  einfangen würde.
- `alpha_eq` vergleicht zwei Prozesse bis auf konsistente Umbenennung
  gebundener Namen, indem beide Bäume parallel mit De-Bruijn-Ebenen durchlaufen
  werden.

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};

let p = proc_restrict("x", proc_send("x", "msg", proc_zero()));
let q = proc_restrict("y", proc_send("y", "msg", proc_zero()));
assert(alpha_eq(&p, &q));
assert(p != q); // strukturelles Eq vergleicht Binder-Schreibweisen wörtlich
```

### COMM-Regel {#comm-rule}

Die charakteristische π-Kalkül-Reduktion:

```
x⟨y⟩. P  |  x(z). Q   →   P  |  Q[y/z]
```

Wird direkt übersetzt: `proc_par(proc_send("x", "y", p), proc_recv("x", "z", q))`
reduziert sich bei übereinstimmenden Channel-Namen zu `proc_par(p, substitute(q, "z", "y"))`.

---

## Session-Typen — `session.vr` {#session-types-session-vr}

Beschreiben Kommunikationsprotokolle auf Typebene. Ein Session-Typ ist ein
Vertrag, den ein Channel-Endpunkt einzuhalten verspricht.

### `Protocol` {#protocol}

```verum
public type Protocol is
    | Send   { payload: Text, rest: Heap<Protocol> }          // !T. Rest — T senden, dann Rest
    | Recv   { payload: Text, rest: Heap<Protocol> }          // ?T. Rest — T empfangen, dann Rest
    | Offer  { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ ⊕ S₂ — Auswahl anbieten
    | Select { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ & S₂ — Auswahl treffen
    | End;                                                    // Protokollende
```

`Protocol` implementiert `PartialEq`, `Eq`, `Clone`, `Display` und `Debug`.

### Smart-Konstruktoren {#smart-constructors-1}

```verum
public fn send(payload: Text, rest: Protocol) -> Protocol;
public fn recv(payload: Text, rest: Protocol) -> Protocol;
public fn offer(left: Protocol, right: Protocol) -> Protocol;
public fn select(left: Protocol, right: Protocol) -> Protocol;
public fn end() -> Protocol;
```

### Dualität und Kompatibilität {#duality-and-compatibility}

```verum
public fn dual(p: Protocol) -> Protocol;
    // send ↔ recv, offer ↔ select, end ↔ end
public fn compatible(a: Protocol, b: Protocol) -> Bool;
    // genau dann kompatibel, wenn protocols_equal(dual(a), b)
public fn protocols_equal(a: Protocol, b: Protocol) -> Bool;
```

### Beispiel — Login-dann-Abfrage-Protokoll {#example-login-then-query-protocol}

```verum
mount core.concurrency.session.{send, recv, offer, select, end, compatible};

// Sicht des Clients
let client = send("Credentials",
               offer(
                 recv("UserData", end()),         // Erfolgszweig
                 recv("ErrorCode", end())));       // Fehlerzweig

// Sicht des Servers ist dual(client):
let server = recv("Credentials",
               select(
                 send("UserData", end()),
                 send("ErrorCode", end())));

assert(compatible(client, server));
```

Das Compilermodul `verum_types::session_types` nutzt diese Session-Typ-Algebra,
um Channel-Protokolle zu analysieren — und erkennt dabei Deadlocks, vergessene
Handshakes und Protokollabweichungen statisch.

---

## Warum formale Modelle hier liegen {#why-formal-models-live-here}

Der π-Kalkül und Session-Typen sind **semantische Grundlagen**, keine
Laufzeitprimitive. Sie sind als Verum-Datentypen offengelegt, damit Sie:

- nebenläufige Systeme symbolisch **modellieren** können, bevor Sie sie implementieren;
- **verifizieren** können, dass eine konkrete Implementierung ihre Spezifikation verfeinert;
- zwischen Systemen **übersetzen** können, die unterschiedliche Nebenläufigkeitskalküle
  verwenden (CSP ↔ π-Kalkül ↔ Aktoren);
- **Eigenschaften beweisen** können (Deadlock-Freiheit, keine Channel-Nutzung nach dem Schließen,
  Fortschritt) mithilfe der Termalgebra und gängiger Bisimulationstechniken.

## Häufige Muster {#common-patterns}

### Ein Client-Server-Protokoll mit endlicher Entfaltung {#a-client-server-protocol-with-finite-unfolding}

```verum
mount core.concurrency.session.{Protocol, send, recv, end};

// Entfaltetes endliches Präfix eines Echo-Servers: Int empfangen, Int zurücksenden, wiederholen.
fn echo_protocol() -> Protocol {
    recv("Int", send("Int", recv("Int", send("Int", end()))))
}
```

### Verzweigung: „entweder Erfolg oder Fehler“ {#branching-either-succeed-or-fail}

```verum
mount core.concurrency.session.{Protocol, send, recv, offer, end, dual, compatible};

fn login_client() -> Protocol {
    send("Credentials",
        offer(
            recv("UserData", end()),
            recv("ErrorCode", end()),
        ))
}

let server = dual(login_client());
assert(compatible(login_client(), server));
```

`offer` vs. `select`:

- **`offer(a, b)`** (`S₁ ⊕ S₂`) — „der Gegenseite eine Auswahl anbieten; ich
  behandle jeden Zweig, den sie wählt“ (externe Auswahl).
- **`select(a, b)`** (`S₁ & S₂`) — „ich wähle den Zweig; die Gegenseite
  behandelt jeden Zweig, den ich wähle“ (interne Auswahl).

`dual` vertauscht `offer` ↔ `select` und `send` ↔ `recv`, passend zur
Richtungsumkehr, und `dual(dual(p)) == p`.

### Linearitätsprüfung {#linearity-checking}

Session-Typen kodieren **Linearität** — jedes Channel-Handle wird pro Schritt
genau einmal verwendet, bevor zum Fortsetzungsprotokoll übergegangen wird:

- Kein Channel wird nach `End` verwendet.
- Kein Channel bleibt ungenutzt, solange noch Schritte offen sind.
- Kein doppeltes Senden oder doppeltes Empfangen auf einem einzelnen Schritt-Handle.

## Zusammenspiel mit der Laufzeit {#interaction-with-the-runtime}

Zur Laufzeit wird Session-typisierter Code zu gewöhnlichen Channel-Operationen
kompiliert — `send`, `recv` und Pattern-Matching auf `Select`/`Offer`-Tags.
Der Session-Typ wird **gelöscht (erased)**; übrig bleibt ein typisiertes
Channel-Protokoll ohne zusätzlichen Overhead über ein gewöhnliches Paar
(`Sender<T>`, `Receiver<T>`) hinaus.

Siehe [`stdlib/async`](/de/docs/stdlib/async) für die Laufzeitschicht und
[cookbook/channels](/de/docs/cookbook/channels) für die alltägliche Verwendung.

## Erweiterte Formen {#extended-forms}

### π-Kalkül-Kongruenzen {#π-calculus-congruences}

Die COMM-Regel ist die zentrale strukturelle Reduktion; Standard-Kongruenzen
erweitern sie:

```
P | 0 ≡ P                                (Identität)
P | Q ≡ Q | P                            (Kommutativität)
(P | Q) | R ≡ P | (Q | R)                (Assoziativität)
(νx)(P | Q) ≡ (νx)P | Q       wenn x ∉ fv(Q)   (Skopus-Extrusion)
(νx)(νy)P ≡ (νy)(νx)P                    (Einschränkungen kommutieren)
!P ≡ P | !P                              (Replikation entfaltet sich)
```

Diese Kongruenzen sind definitorisch. `core.concurrency.process` stellt die
Termalgebra, `free_names`, das Capture-vermeidende `substitute` und `alpha_eq`
bereit; bauen Sie Reduzierer oder Kongruenzprüfungen durch Pattern-Matching auf
`Process` auf diesen Primitiven auf.

### Binäre vs. Multi-Party-Session-Typen {#binary-vs-multi-party-session-types}

`core.concurrency.session` modelliert **binäre** (Zwei-Parteien-)Session-Typen,
bei denen einseitige Dualität (`dual`) die Kompatibilität bestimmt.
Multi-Party-(N-Parteien-)Protokolle werden behandelt, indem eine globale
Protokollspezifikation auf lokale Session-Typen pro Rolle projiziert wird.

## Status {#status}

| Datei | Status | Konformitätssuite |
|---|---|---|
| `mod.vr` | **partial** | — (Dach-Re-Exporte) |
| `process.vr` | **partial** | [core-tests/concurrency/process](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/process) |
| `session.vr` | **partial** | [core-tests/concurrency/session](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/session) |

## Querverweise {#cross-references}

- **[async](/de/docs/stdlib/async)** — die Laufzeitimplementierung von
  Channels (`Sender`/`Receiver`).
- **[sync](/de/docs/stdlib/sync)** — Synchronisationsprimitive auf
  niedrigerer Ebene.
- **[logic](/de/docs/stdlib/logic)** — lineare Logik, die Metatheorie hinter
  Session-Typen (Session-Typen entsprechen Propositionen der linearen Logik
  unter der Curry–Howard-Korrespondenz).
- **[control](/de/docs/stdlib/control)** — abgegrenzte Fortsetzungen (Delimited Continuations); können
  zur Kodierung von Session-Protokollen verwendet werden.
- **[cookbook/channels](/de/docs/cookbook/channels)** — alltägliche
  Channel-Verwendung.
- **[language/async-concurrency](/de/docs/language/async-concurrency)** —
  Laufzeitoberfläche.
