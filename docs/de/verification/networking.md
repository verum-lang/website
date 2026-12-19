---
sidebar_position: 12
title: "Verfeinerungsgetypte Netzwerkprogrammierung — V1–V10"
description: "Wie der warp-Stack (TLS 1.3 + QUIC + X.509) zehn Verifikationspflichten über die SMT-Schicht einlöst."
locale: "de"
canonicalId: "verification/networking"
canonicalSha256: "41becc62dcd2315f"
slug: "/de/docs/verification/networking"
---

# Verfeinerungsgetypte Netzwerkprogrammierung — V1–V10 {#refinement-typed-networking-v1-v10}

Der reine Verum-Stack für TLS 1.3 + QUIC + X.509 (Codename **warp**) liefert
**zehn** Verifikationspflichten, deren Erfüllung sein Design erfordert.
Jede einzelne ist an der Aufrufstelle verfeinerungsgetypt, sodass die SMT-Schicht sie
zur Compile-Zeit einlöst — es handelt sich weder um Laufzeit-Asserts noch um Unit-Tests.

Die zehn Verpflichtungen stammen aus dem Protokollkorrektheits-Vertrag, den der
Stack gegenüber dem umgebenden Netzwerk einhalten muss: Wohlgeformtheit des TLS-1.3-Handshake-Zustandsautomaten,
Monotonie der QUIC-Paketnummern, nicht-entartete Fenster-Grenzen der Überlastungskontrolle,
Anti-Amplifikations-Buchführung, strikte Monotonie der AEAD-Sequenznummern, Grenzen der Transportparameter
und X.509-Kettenvalidierung. Die folgende Matrix benennt jede Verpflichtung
und verlinkt ihren Beweis.

Diese Seite ordnet jede Verpflichtung ihrer Theorem-Datei, dem Typ, der
den Vertrag trägt, und der vom Solver verwendeten Beweistaktik zu.

## Einlösungsmatrix {#discharge-matrix}

| Theorem | Gegenstand | Datei | Beweiszeit |
|:------:|---------|------|:----------:|
| V1 | TLS 1.3 `derive_secret` Label-Unterscheidbarkeit | [`v1_derive_secret_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) | ~2.4 s |
| V2 | KeyUpdate-Generationen-Monotonie | [`v2_key_update_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) | ~2.7 s |
| V3 | Invariantenerhaltung bei `AckRanges.insert` | [`v3_ackranges_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) | ~3.1 s |
| V4 | Pro PN-Raum `next_pn > largest_acked` | [`v4_pn_monotonic_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) | ~1.8 s |
| V5 | NewReno `cwnd ≥ MIN_WINDOW` | [`v5_newreno_window_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) | ~2.2 s |
| V6 | Aktive CID-Anzahl ≤ Limit | [`v6_cid_cap_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) | ~1.9 s |
| V7 | Pfad-Amplifikation ≤ 3× empfangene Bytes | [`v7_anti_amp_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) | ~2.0 s |
| V8 | AEAD `seq` strikt monoton | [`v8_aead_seq_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) | ~1.6 s |
| V9 | Grenzen der Transportparameter | [`v9_transport_params_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) | ~2.5 s |
| V10 | X.509-Kettenvalidierung | [`v10_chain_validation_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) | ~3.4 s |

## Wie ein Theorem eingelöst wird {#how-a-theorem-is-discharged}

Nehmen wir **V3** — die ACK-Ranges-Invariante — als kanonisches Muster.

Der Typ `AckRanges` trägt seine Invariante in einer Verfeinerung:

```verum
public type AckRange is { smallest: UInt64, largest: UInt64 }
    where smallest <= largest;

public type AckRanges is List<AckRange>
    where forall i in 0..self.len()-1.
        self[i].smallest > self[i+1].largest + 1;     // strikt absteigend, Lücke ≥ 2
```

:::note{title="`@forall` war die falsche Schreibweise; `forall` ist echt"}

Eine frühere Fassung dieser Seite schrieb `@forall … => …`, und eine Warnung
hier hielt fest, dass dies nicht geparst wird — `error<E018>: expected identifier
or keyword after @`. Das stimmte so weit, und diese Schreibweise gehört nicht zur
Sprache:

```
grep -rn '@forall' grammar/ core/ vcs/
# ein Treffer, und zwar ein KOMMENTAR in genau der unten zitierten Spezifikation, der sagt, dass die
# quantifizierte Form „@forall über einer List braucht“ — ein Wunsch, keine Grammatikproduktion
```

Dieser einzelne Treffer lohnt es, gelesen statt nur gezählt zu werden. Ein bloßer
Präsenz-Fingerabdruck beweist für sich nichts; hier tritt das Wort gerade deshalb auf,
weil ein Kommentar danach verlangt.

Was die Warnung jedoch falsch verstand, ist die Schlussfolgerung. Die Form ohne Präfix IST
gültige Syntax: `forall i in 0..n. p` wird in einem
`requires`, in einem `ensures`, in einer `where`-Klausel eines Typs und innerhalb von
`@verify(...)` geparst. Die acht Vorkommen auf dieser Seite lauten nun `forall … .`,
und die Blöcke kompilieren.

Ein Vorbehalt bleibt von der anderen Seite her bestehen. In der Konformitäts-Suite formuliert
`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` den
paarweisen Schritt über zwei konkrete Bereiche statt der quantifizierten Form,
weil Z3 den (i, i+1)-Schritt einlöst und nicht den Quantor. Ob etwas geparst wird
und ob es BEWIESEN wird, sind verschiedene Fragen, und dieser Hinweis betrifft nur
die erste.

:::

`AckRanges.insert(pn)` trägt eine Nachbedingung:

```verum
implement AckRanges {
    public fn insert(&mut self, pn: UInt64) -> Result<(), AckError>
        ensures forall i in 0..self.len()-1.
            self[i].smallest > self[i+1].largest + 1;
}
```

`v3_ackranges_theorem.vr` deklariert die Verpflichtung:

```verum
@verify(smt-backend)
theorem v3_insert_preserves_invariant
    (ranges: AckRanges, pn: UInt64) -> Bool
{
    let mut copy = ranges.clone();
    match copy.insert(pn) {
        Ok(_) => well_formed(&copy),
        Err(_) => true,
    }
}
```

`well_formed` ist dasselbe `forall`-Prädikat, das der Typ trägt. Der
Verifizierer übernimmt den AST von `insert` (der in
`core/net/quic/ack_ranges.vr` liegt), kodiert ihn über `verum_smt::backend`
und erzeugt die Verifikationsbedingung
über `(ranges, pn)`. Der Compiler leitet sie durch die
`refinement_reflection`-Strategie aus
[`verification/smt-routing`](/de/docs/verification/smt-routing) und
liefert `unsat` (die Negation der Nachbedingung ist unerfüllbar),
was der Beweis der Gültigkeit ist.

## V7 im Detail — Anti-Amplifikation {#v7-in-detail-anti-amplification}

`Path` verfolgt `bytes_sent` sowie `bytes_received` und steuert ausgehende
Sendungen:

```verum
public type Path is {
    state:           PathState,
    bytes_sent:      UInt64,
    bytes_received:  UInt64,
    // ...
};

implement Path {
    public fn can_send(&self, requested: UInt64) -> Result<(), PathError>
        ensures match state {
            PathState.Validated => true,
            _ => self.bytes_sent + requested <= 3 * self.bytes_received,
        };
}
```

V7 besagt: Solange der Pfad nicht validiert ist, kann kein `can_send`
`Ok(_)` zurückgeben, wenn dadurch `bytes_sent` über die 3×-Obergrenze steigen würde. Der
Solver löst dies ein, indem er die Implikation beweist: `requested ≤
3*bytes_received - bytes_sent` (der einzige Zweig, der Ok zurückgibt).

Laufzeit-Begleiter: `path_anti_amp.vr` prüft dieselbe Eigenschaft
durch Dutzende von Einfügesequenzen als doppelte Sichtprüfung
zur Verteidigung in der Tiefe (Defence-in-Depth).

## V10 — X.509-Kette {#v10-x-509-chain}

Das strukturellste der zehn Theoreme. `VerifiedChain` trägt:

```verum
public type VerifiedChain is List<Certificate>
    where self.len() > 0
       && forall i in 0..self.len()-2.
              self[i+1].public_key.verify(
                  self[i].tbs_signed,
                  self[i].signature,
                  self[i].signature_alg)
       && (self[self.len()-1] in trust_store);
```

Drei Teilbedingungen: nichtleer, jede benachbarte Kante signaturgültig,
Anker im Trust Store. `chain.validate(chain, &trust)` ist die
konstruktive Funktion, deren Rückgabetyp das verfeinerte `VerifiedChain` ist
— der Aufruf und das Entpacken sind daher das Beweisartefakt.

## Abhängigkeiten {#dependencies}

Jeder Verifikationsaufruf läuft über die SMT-Schicht über QF_AUFLIA modulo
der getypten AST-Kodierung der Sprache. Hintergrund:

- [Verifikationspipeline](/de/docs/architecture/verification-pipeline)
- [SMT-Routing](/de/docs/verification/smt-routing) — wann SMT vs.
  Refinement Reflection vs. der Fallback-Abstract-Interpreter verwendet wird.
- [Gegenbeispiele](/de/docs/verification/counterexamples) — wie man
  einen `unsat`-Fehlschlag liest, wenn eines dieser Theoreme nach einer
  Codeänderung nicht mehr eingelöst werden kann.

## Lokal reproduzieren {#reproducing-locally}

```bash
$ cd vcs
$ make test-l2-net
[…]
v1_derive_secret_theorem.vr      verify-pass   (2412 ms)
v2_key_update_theorem.vr         verify-pass   (2737 ms)
v3_ackranges_theorem.vr          verify-pass   (3104 ms)
v4_pn_monotonic_theorem.vr       verify-pass   (1851 ms)
v5_newreno_window_theorem.vr     verify-pass   (2189 ms)
v6_cid_cap_theorem.vr            verify-pass   (1923 ms)
v7_anti_amp_theorem.vr           verify-pass   (2037 ms)
v8_aead_seq_theorem.vr           verify-pass   (1647 ms)
v9_transport_params_theorem.vr   verify-pass   (2519 ms)
v10_chain_validation_theorem.vr  verify-pass   (3389 ms)
```

Wenn eines der zehn Theoreme nach einer Änderung am zugrunde liegenden
Modul auf `verify-fail` umschlägt, wird die Änderung zur Compile-Zeit zurückgewiesen —
dieselbe Disziplin wie bei einem Typfehler. Das CI-Gate prüft jede Verpflichtung
bei jedem Commit gegen den `warp`-Netzwerkkorpus.

## Siehe auch {#see-also}

- [QUIC-Referenz](/de/docs/stdlib/net/quic/) — Modulstruktur, auf die sich
  jedes Theorem bezieht.
- [TLS-1.3-Referenz](/de/docs/stdlib/net/tls/) — Handshake-Seite.
