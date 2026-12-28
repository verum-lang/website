---
sidebar_position: 4
title: Vertrauenswürdiger Kernel
description: "Verum-Dokumentation: Vertrauenswürdiger Kernel."
locale: "de"
canonicalId: "verification/trusted-kernel"
canonicalSha256: "cbc89a65ee4ff435"
slug: "/de/docs/verification/trusted-kernel"
---

# Der vertrauenswürdige Kernel {#the-trusted-kernel}

Verum verfügt über einen kleinen Beweisterm-Prüfer und eine umfassendere
Verifikationsinfrastruktur in derselben Crate. Diese Seite beschreibt den
minimalen Zertifikatskalkül sowie die zugehörigen Audit-Mechanismen. Ein
akzeptiertes Zertifikat etabliert das formale Urteil, das durch diesen
Einstiegspunkt geprüft wird — vorbehaltlich seiner Implementierung und
Ausführungsumgebung.

| Oberfläche | Rolle |
|---|---|
| `proof_checker` | Direkte Prüfung geschlossener Zertifikate für abhängige Typen und gewöhnliche Induktion |
| `proof_checker_nbe` | Alternativer Konversions- und Prüfalgorithmus für dasselbe Fragment |
| `kernel_v0` und `KernelRuleId` | Bootstrap-Beschreibungen, Regel-Manifeste und deklarierte Metatheorie-Anforderungen |

Die [Architekturgrenze](../architecture/trusted-kernel.md) grenzt diese
Komponenten vom umfassenderen `CoreTerm`-Kalkül und von SMT-Attestierungen ab.
Das [Verifikationsprofil für Wissenssysteme](./knowledge-systems.md)
beschreibt die reproduzierbare Zulassung und Nutzung in Noesis.

---

## Schnellstart {#quick-start}

Führen Sie ein begrenztes Mittelpunkt-Lemma und eine passende ausführbare Funktion durch die Beweisverpflichtungs-Pipeline:

```verum
/// Minimal checked lemma exercising the kernel-verifiable proof obligation pipeline.
lemma midpoint_in_bounds(lo: Int, hi: Int)
    requires lo >= 0 && lo <= hi && hi <= 1_000_000
    ensures lo + (hi - lo) / 2 >= lo && lo + (hi - lo) / 2 <= hi
{
    proof by auto
}

fn midpoint(lo: Int, hi: Int) -> Int
    requires lo >= 0 && lo <= hi && hi <= 1_000_000
    ensures result >= lo && result <= hi
{
    lo + (hi - lo) / 2
}

fn main() {
    let m = midpoint(10, 30);
    assert_eq(m, 20);
    print(f"trusted-kernel midpoint(10, 30) = {m}");
}
```

## 1. Warum LCF und warum so klein {#1-why-lcf-and-why-so-small}

Der Beweisterm-Pfad folgt dem Prinzip des kleinen vertrauenswürdigen Prüfers,
das auch bei LCF-artigen Systemen und modernen Beweisassistenten zentral ist.
Die Beweiskonstruktion darf komplex sein; über die Annahme entscheiden
explizite Prüfregeln.

1. Ein fester Kalkül spezifiziert die Terme, Urteile und Konversionsregeln.
2. Taktiken oder andere Erzeuger schlagen Terme in diesem Kalkül vor.
3. Der Prüfer validiert jeden Term gegen seinen vollständigen beanspruchten Typ.

Die bedingte Begründung ist präzise: Wenn diese Prüfregeln korrekt sind und
ihre Implementierung sowie Ausführung sie bewahren, etabliert ein akzeptierter
Term sein formales Urteil unter den genannten Annahmen. Diese Begründung
zertifiziert weder eine Quellcode-Übersetzung noch ersetzt sie ein
Solver-Zeugnis durch eine native Ableitung. Die umfassenderen SMT- und
Registry-Pfade besitzen zusätzliche Vertrauensabhängigkeiten, die in der
[Referenz zur Kernel-Grenze](../architecture/trusted-kernel.md) beschrieben sind.

Der minimale Prüfer unterstützt bewusst eine kleinere Sprache als der
umfassendere Compiler. Dies erleichtert die Inspektion seines Vertrags,
begründet aber keinen Größen- oder Korrektheitsvorteil gegenüber anderen
Beweisassistenten. Verfeinerungs-, kubische, modale und SMT-Axiom-Terme werden
nicht allein dadurch zulässig, dass sich ihre Implementierungen die Crate
`verum_kernel` teilen.

---

## 2. Schicht A — `kernel_v0` (Verum-seitiger Bootstrap, 10 Regeln) {#2-layer-a-kernelv0-verum-side-bootstrap-10-rules}

`kernel_v0` ist das **in Verum geschriebene** Gegenstück zum Prüfer der
vertrauenswürdigen Basis. Es liegt unter `core/verify/kernel_v0/` und liefert:

- Ein kanonisches 10-Regel-Manifest (eine `.vr`-Datei pro Regel unter
  `rules/`).
- Korrektheitslemmata unter `lemmas/` (eine Datei pro abgeleitetem
  Strukturlemma: `beta.vr`, `eta.vr`, `sub.vr`, `subst.vr`, `cartesian.vr`).
- Urteilsformen pro Regel in `judgment.vr` (auf oberster Ebene neben
  `context.vr` und `core_term.vr`).

Die zehn Regeln:

| Datei | Regel | Aufgabe |
|-------|-------|---------|
| `rules/k_var.vr` | `K-Var` | Variablenabfrage `Γ, x:A ⊢ x : A` |
| `rules/k_univ.vr` | `K-Univ` | Universenbildung `Γ ⊢ Universe(n) : Universe(n+1)` |
| `rules/k_pi_form.vr` | `K-Pi-Form` | Π-Typbildung `Γ ⊢ A : U`, `Γ, x:A ⊢ B : U` ⊢ `Π x:A.B : U` |
| `rules/k_lam_intro.vr` | `K-Lam-Intro` | λ-Abstraktion-Einführung |
| `rules/k_app_elim.vr` | `K-App-Elim` | Applikation-Elimination |
| `rules/k_sub.vr` | `K-Sub` | Universenkumulativität |
| `rules/k_beta.vr` | `K-Beta` | β-Konversion `(λx:A. b) a ↝ b[x ↦ a]` |
| `rules/k_eta.vr` | `K-Eta` | η-Äquivalenz `λx. f x ≡ f` |
| `rules/k_pos.vr` | `K-Pos` | Strikte Positivität (Berardi 1998) |
| `rules/k_fwax.vr` | `K-FwAx` | Zulassung von Framework-Axiomen |

Das Quellmodell stellt rohe Terme der Objektsprache über `core_term` bereit.
Das Modul `judgment` besitzt die privaten Nutzdaten von `Derivation`.
Regelfunktionen prüfen Kontexte und Typen ihrer Prämissen, bevor sie ein
Ergebnis konstruieren. Verwenden Sie `extend_context` mit einer Ableitung,
deren Term ein Typ ist. Die Variablenabfrage hebt den gespeicherten Bindertyp
in den aktuellen Kontext. Die Universeneinführung liefert `None`, wenn das
nächste Universen-Level `Int.MAX` überschreitet. Die Applikation substituiert
das Argument für den Binder im Kodomänen-Typ und weist einen nicht
darstellbaren Index ab. Die Konversion spielt gerichtete Zeugenschritte gegen
den von der ursprünglichen Ableitung getragenen Typ ab.

`term_of` und `type_of` liefern optionale Werte. Ein Positivitätszeugnis
beschreibt eine Konstruktordeklaration und besitzt weder einen Term noch einen
Typ. Ein Forward-Axiom besitzt einen deklarierten Typ und erfordert eine
versiegelte, kontextgebundene Autorisierung. Die Quellbibliothek stellt keinen
öffentlichen Aussteller für solche Autorisierungen bereit. Der native
Beweisprüfer und das Manifest-Audit liefern eigenständige Nachweise, getrennt
von der Typprüfung dieser Quellmodule.

Das Audit-Gate `verum audit --kernel-v0-roster` durchläuft das Manifest und
bestätigt, dass jede Regel ihre zugehörige `.vr`-Datei besitzt. Eine
Abweichung zwischen Manifest und Dateisystem führt zu einem Build-Fehler.

`kernel_v0` ist bewusst in Verum-Quellcode verfasst, nicht in der
Host-Implementierungssprache. Das unter `core/verify/kernel_v0/` verfasste
Manifest wird von `KernelV0Kernel` konsumiert — dem manifestgestützten
Wrapper-Slot im [differentiellen Kernel-Gate](./two-kernel-architecture.md). Der
Slot verankert die strukturelle Typprüfung, die Sauberkeit des Manifest-Audits,
den Meta-Korrektheits-Fußabdruck sowie den strikten Intrinsic-Dispatch pro
Regel; künftige Revisionen können darüber hinaus das Verum-Manifest selbst in
einen selbstgehosteten Prüfer kompilieren.

---

## 3. Schicht B — `proof_checker` (die vertrauenswürdige Basis) {#3-layer-b-proofchecker-the-trusted-base}

Die vertrauenswürdige Basis liegt im Modul `proof_checker` und implementiert
einen erweiterten Calculus of Constructions: abhängige Funktionen (Π), abhängige
Paare (Σ) und intensionale Identitätstypen (Id), induktive Typen erster
Ordnung sowie transparente lokale Definitionen mit universenpolymorphen
Level-Ausdrücken.

Die Prüfregeln lauten:

| # | Regel | Signatur (informell) |
|---|-------|----------------------|
| 1 | T-Var | `Γ, x:A ⊢ x : A` |
| 2 | T-Univ | `Γ ⊢ Universe(l) : Universe(succ l)` |
| 3 | T-Pi-Form | `Γ ⊢ A : U_i`, `Γ, x:A ⊢ B : U_j` ⟹ `Γ ⊢ Π x:A.B : U_max(i,j)` |
| 4 | T-Lam-Intro | `Γ, x:A ⊢ t : B` ⟹ `Γ ⊢ λx:A.t : Π x:A.B` |
| 5 | T-App-Elim | `Γ ⊢ f : Π x:A.B`, `Γ ⊢ a : A` ⟹ `Γ ⊢ f a : B[x ↦ a]` |
| 6 | T-Sigma-Form | `Γ ⊢ A : U_i`, `Γ, x:A ⊢ B : U_j` ⟹ `Γ ⊢ Σ x:A.B : U_max(i,j)` |
| 7 | T-Pair-Intro | `Γ ⊢ a : A`, `Γ ⊢ b : B[x ↦ a]` ⟹ `Γ ⊢ (a, b) : Σ x:A.B` |
| 8 | T-Fst-Elim | `Γ ⊢ p : Σ x:A.B` ⟹ `Γ ⊢ fst p : A` |
| 9 | T-Snd-Elim | `Γ ⊢ p : Σ x:A.B` ⟹ `Γ ⊢ snd p : B[x ↦ fst p]` |
| 10 | T-Id-Form | `Γ ⊢ A : U_i`, `Γ ⊢ a, b : A` ⟹ `Γ ⊢ Id(A, a, b) : U_i` |
| 11 | T-Refl-Intro | `Γ ⊢ a : A` ⟹ `Γ ⊢ refl a : Id(A, a, a)` |
| 12 | T-J-Elim | `Γ ⊢ P : Π_:A. U_i`, `Γ ⊢ h : P a`, `Γ ⊢ p : Id(A, a, b)` ⟹ `Γ ⊢ J(P, h, p) : P b` |
| 13 | T-Conv | `Γ ⊢ t : A`, `A ≡ B` ⟹ `Γ ⊢ t : B` |
| 14 | T-Data | Indexdomänen und Konstruktorfelder sind wohlgeformt; Felder liegen im deklarierten Universum; rekursive Indizes und Ergebnisindizes werden gegen das Index-Teleskop geprüft |
| 15 | T-Construct | Der Konstruktor gehört zur vollständigen Deklaration; seine Argumente werden gegen abhängige Felder geprüft und bestimmen die Ergebnisindizes |
| 16 | T-Induct | Das Motiv erstreckt sich über alle Indizes und den indizierten Wert; jeder Zweig wird gegen sein erzeugtes Teleskop einschließlich rekursiv indizierter Hypothesen geprüft |
| 17 | T-Let | Prüft den Wert und anschließend den Rumpf mit dieser transparenten Definition im Geltungsbereich |

Die definitorische Gleichheit (T-Conv) prüft `α + β + η + level-eq + ι`, wobei
`ι` die β-Regel der Pfadinduktion `J(_, h, refl) → h` sowie die β-Projektion
`fst(a, _) → a` / `snd(_, b) → b` ist. Gewöhnliche Induktion reduziert an einem
Konstruktor und fügt rekursive Aufrufe nur an deklarierten rekursiven Feldern
ein. Eine lokale Definition wird durch einfangsichere Substitution entfaltet.
Abhängiges-Paar-η identifiziert `(fst(p), snd(p))` mit `p` zu ihrem geprüften
gemeinsamen Typ; es identifiziert keine vertauschten oder duplizierten
Komponenten.

Die Sprache `Term` trägt folgende Varianten:

| Variante | Enthält | Rolle |
|---|---|---|
| `Var(i)` | De-Bruijn-Index `i` | Abfrage gebundener Variablen |
| `Universe(l)` | Level-Ausdruck `l` | ein Universum; lebt in `Universe(succ l)` |
| `Pi(A, B)` | Domäne + Kodomäne | abhängiger Funktionstyp `Π x:A. B` |
| `Lam(A, b)` | typannotierter Rumpf | typisierte λ-Abstraktion |
| `App(f, x)` | Funktion + Argument | Applikation |
| `Sigma(A, B)` | Domäne + Kodomäne | abhängiger Paartyp `Σ x:A. B` |
| `Pair(a, b)` | beide Komponenten | Paarkonstruktor `(a, b)` |
| `Fst(p)` | das Paar | erste Projektion |
| `Snd(p)` | das Paar | zweite Projektion |
| `Id { ty, lhs, rhs }` | Trägertyp + Endpunkte | Identitätstyp `Id(A, a, b)` |
| `Refl(value)` | der Wert | Reflexivitätsbeweis `refl a` |
| `J { motive, base, scrutinee }` | Prädikat + Basisfall + Pfad | endpunktabhängiger Gleichheitstransport |
| `IdElim { motive, base, scrutinee }` | pfadabhängiges Motiv + Basisfall + Pfad | basierte Identitätsinduktion (`motive(b, scrutinee)`) |
| `Data { name, level, indices, constructors }` | vollständige Deklaration und Index-Teleskop | Identität eines indizierten Datentyps |
| `Construct { data, constructor, args }` | Deklaration + Konstruktorindex + Felder | Konstruktorapplikation im Eigentum des Typs |
| `Induct { scrutinee, motive, cases }` | Wert + Ergebnisfamilie + Zweige | gewöhnliche abhängige Induktion |
| `Let { value, body }` | geprüfter Wert + Rumpf mit Bindung auf Index Null | transparente lokale Definition |

Die Datentyp-Identität umfasst die vollständige Deklaration, nicht nur ihren
Namen. Ein Konstruktorfeld ist `Value(type)`, `Dependent(type)`, `Recursive`
oder `RecursiveAt(indices)`. `Value`-Typen verwenden den umgebenden Kontext;
`Dependent`-Typen sehen zusätzlich einen Binder für jedes vorangehende Feld,
mit dem jüngsten Feld auf Index Null. `Recursive` bezeichnet dieselbe
unindizierte Deklaration; `RecursiveAt` wendet die umschließende Familie auf
Indizes im Kontext der vorangehenden Felder an. Jeder Konstruktor liefert zudem
seine Ergebnisindizes im Kontext aller seiner Felder. Indexdomänen dürfen von
früheren Indizes abhängen. Die Konstruktion prüft jedes Argument und leitet das
Ergebnis aus diesen Indizes ab; sie vertraut keinem bloß beanspruchten
Ergebnisindex. Alle Feldtypen müssen innerhalb des Universums der Deklaration
wohlgeformt sein. Zweige binden jedes Feld in Deklarationsreihenfolge, direkt
gefolgt von seiner Induktionshypothese, sofern das Feld rekursiv ist. Spätere
abhängige Felder beziehen sich auf Feldwerte, nicht auf die eingefügten
Hypothesen. Diese Repräsentation prüft Positivität durch Konstruktion und
lässt keine Vorwärtsnamen-Aliase zu.

Transparente lokale Definitionen behalten ihre geprüften Typen. Die
Wiederverwendung einer Definition prüft die Konversion gegen diesen Typ, bevor
ihr Rumpf betrachtet wird; erwartete abhängige Paarfamilien können weiterhin
die Prüfung der ursprünglichen Einführung erfordern. Der Substitutionsprüfer
hält azyklische Definitionen und deren Typen in ihrem ursprünglichen
Binderrahmen gemeinsam genutzt. Weak-Head-Reduktion entfaltet eine Definition
nur dann, wenn ihr Wert benötigt wird; die Konversion verfolgt jeden
zusätzlichen Teleskop-Binder. Dadurch wird vermieden, ganze Beweisbibliotheken
bei jeder Verwendung zu expandieren, während lexikalischer Geltungsbereich und
das bestehende Reduktionsbudget erhalten bleiben. Der Normalisierungsprüfer
erfasst nur referenzierte Umgebungsslots und bewahrt lokale Teleskop-Binder.
Die Lambda-Inferenz prüft jede Domäne der Reihe nach und normalisiert die
endgültige abhängige Signatur einmalig, was wiederholte Normalisierungen bei
jedem umgebenden Binder vermeidet.

Die native Zulassung begrenzt Eingabegröße, logische Knoten und Bindertiefe
getrennt von der physischen JSON-Verschachtelung. Der isolierte Worker
erzwingt außerdem CPU- und Wall-Clock-Budgets sowie einen Schwellenwert für die
Speicherterminierung. Das Überschreiten eines Ressourcenbudgets führt zu einer
nicht abschließenden Ablehnung, niemals zu einem akzeptierten Beweis oder einem
Gegenbeispiel.

### 3.0 Universenpolymorphismus — Level-Ausdrücke {#3-0-universe-polymorphism-level-expressions}

Universen sind keine flache 32-Bit-Leiter; der Träger ist ein strukturierter
`Level`-Ausdruck, der universenpolymorphe Schemata unterstützt. Ein Level hat
folgende Formen:

- **`Concrete(n)`** — ein geschlossenes Level `Type@n` für eine natürliche Zahl `n`.
- **`Var(u)`** — eine Level-Variable `Type@u`, verwendet von polymorphen
  Schemata.
- **`Succ(l)`** — der Nachfolger `l + 1`.
- **`Max(a, b)`** — die Verbindung `max(a, b)` zweier Level.
- **`Offset(l, n)`** — exakte Addition `l + n`, kompakt gespeichert statt
  einen Nachfolgerknoten pro Einheit zu allozieren.

Die Gleichheit auf Leveln nutzt die algebraische Normalisierung von
Nachfolgern und Maxima. Geschlossene Ausdrücke, deren Werte in den konkreten
Träger passen, können auf ein `Concrete`-Level reduziert werden. Ein
Nachfolger jenseits dieses Trägers muss seine exakte symbolische Struktur
behalten; eine Sättigung auf das größte konkrete Level würde verschiedene
Universen miteinander identifizieren. Der direkte Prüfer und der NbE-Prüfer
teilen sich diese Level-Algebra, sodass ein Vergleich zwischen beiden allein
nicht jeden Fehler darin aufdecken kann. Der unabhängige Lean-Referenzprüfer
dekodiert und normalisiert ebenfalls kompakte `Offset`-Ausdrücke. Seine
Replay-Kontrollen decken große und verschachtelte Verschiebungen, das
Ausklammern gemeinsamer Präfixe, konkreten Überlauf sowie veränderte
Level-Grenzen ab. Beide Wire-Decoder weisen ganzzahlige Felder außerhalb des
zulässigen Bereichs sowie mehrdeutige Konstruktorobjekte zurück. Die kompakte
Repräsentation vermeidet Aufwand proportional zur numerischen Verschiebung;
Gleichheit bleibt für symbolisch verschiedene Ausdrücke konservativ.

Konkrete Universen-Inferenz kann einen Nachfolger weiterhin ablehnen, der
durch ihre begrenzte API nicht darstellbar ist. Exakte symbolische
Normalisierung begründet weder Vollständigkeit für beliebig große Level noch
hebt sie Ressourcenlimits auf. Der Decoder akzeptiert Legacy-Zahlenlevel und
die unterstützten strukturierten Formen. Ein Konsument, der `Offset` nicht
implementiert, muss diesen Konstruktor ablehnen; er darf ihn nicht als
gesättigtes konkretes Level uminterpretieren. Prüfer- und
Zertifikatsformat-Identitäten gehören in das Verifikationsprofil.

Ein polymorphes Schema `λ(A : Type@u). λ(x : A). x` prüft typkorrekt zu
`Π(A : Type@u). Π(_ : A). A` für jede Level-Variable `u` —
der Kernel muss `u` niemals instanziieren.

Ein maximal gesättigtes `Concrete(MAX)` besitzt keinen darstellbaren
konkreten Nachfolger, sodass `Universe(Concrete(MAX))` mit `UniverseOverflow`
abgewiesen wird, statt auf `Universe(Concrete(0))` umzubrechen, wodurch die
strikte Universenstratifizierung gewahrt bleibt.

Der Kernel stellt eine bidirektionale API bereit: `infer` synthetisiert einen
Typ für einen Term in einem Kontext; `check` verifiziert, dass ein Term einen
gegebenen Typ besitzt. Zusammen implementieren sie die vollständige
Typprüfungsdisziplin der siebzehn Regeln.

### 3.1 Was diese Schicht NICHT tut {#3-1-what-this-layer-does-not-do}

Eine bewusste Begrenzung des Geltungsbereichs. Die vertrauenswürdige Basis
leistet NICHT:

- Typprüfung von Verfeinerungstypen (`Int { p }` erfordert SMT — dies übernimmt
  die umfassendere Infrastruktur, nicht die vertrauenswürdige Basis).
- Entscheidung beliebiger Aussagen oder Gleichheiten jenseits der
  implementierten Konversionsregeln.
- Typprüfung kubischer Primitive (HComp / Transp / Glue) — diese liegen über
  der vertrauenswürdigen Basis über das Regelwerk des umfassenderen Kernels.
- Inspektion `@framework`-zitierter Axiome (diese sind Blätter, die das
  Apply-Graph-Audit behandelt).
- Gegenseitig rekursive Datentypen sowie verschachtelte oder funktionswertige
  rekursive Felder. Datentypen erster Ordnung und indizierte Familien,
  einschließlich längenindizierter Vektoren, werden direkt unterstützt.
  Ein `kernel_v0`-Axiom erweitert `proof_checker::Term` nicht.

Der Kompromiss ist beabsichtigt. Ein breiterer Kernel lässt mehr Programme
direkt zu; ein schmalerer Kernel hält die *Oberfläche, die ein Prüfer auditieren
muss*, kleiner. Verum balanciert diesen Kompromiss durch die Aufnahme von
Π / Σ / Id sowie struktureller Induktion erster Ordnung. Kubische Operationen,
Verfeinerungen und reichhaltigere Datentypsignaturen bleiben von diesem
portablen Zertifikatsfragment getrennt. Weder ein Regel-Manifest noch ein
Audit-Label liefern fehlende Beweise.

### 3.1a Abgeleitete Konstruktionen in der vertrauenswürdigen Basis {#3-1a-derived-constructions-in-the-trusted-base}

Da Π / Σ / Id vollständig vom Kernel prüfbar sind, lassen sich die folgenden
Konstruktionen ohne weitere Regelergänzungen ableiten:

- **Konjunktion** als `Σ x:A. B` (nicht-abhängiges Σ)
- **Existenzquantor** als `Σ x:A. P x` (abhängiges Σ)
- **Symmetrie** der Gleichheit: `J(λx. Id(A, x, a), refl_a, p)` besitzt den
  Typ `Id(A, b, a)` gegeben `p : Id(A, a, b)`
- **Transitivität** als verschachteltes `J`
- **Transport** entlang eines Pfades: `J(λx. P x, h, p)` überführt
  `h : P a` in einen Wert vom Typ `P b`
- **Kongruenz** von `f`: Motiv `λx. Id(B, f(a), f(x))`, entladen
  durch `J` an `refl_(f(a))`

Diese Ableitungen werden vom Kernel geprüft, sobald die Benutzerin oder der
Benutzer sie benennt; die vertrauenswürdige Basis muss sie syntaktisch nicht
erkennen.

Funktionsextensionalität ist ein separates, explizit ausgewähltes Fundament.
Das [Profil `verum-native-funext/1`](/de/docs/tooling/native-proof-replay#function-extensionality)
prüft einen universellen punktweisen Beweis, bevor die Gleichheit abhängiger
Funktionen konstruiert wird. Das intensionale Standardprofil und
`Certificate::verify` weisen diese zusätzliche Regel ab. Ihr Beweisterm bleibt
opak; sie führt weder Gleichheitsreflexion noch Beweisirrelevanz ein.

### 3.2 Der Lebenszyklus eines `Certificate` auf dieser Schicht {#3-2-the-certificate-lifecycle-at-this-layer}

Ein `Certificate` ist das strukturierte Zeugnis, das die vertrauenswürdige
Basis konsumiert — ein Paar `(term, claimed_type)`, wobei `term` der
Beweisterm ist und `claimed_type` der Typ, von dem behauptet wird, dass der
Term ihn bewohnt.

`verum check-proof file.vproof` ruft `Certificate::verify` auf einem
geschlossenen JSON-Zertifikat auf. Dessen `metadata` sind diagnostisch, keine
Quelle zusätzlicher Axiome. `verum audit --proof-term-library` prüft die
eingecheckte Zertifikatssammlung einschließlich ablehnender Kontrollen.

Quell-Elaboration ist eine engere Schnittstelle. `from_theorem_decl` lehnt
generische/Wert-Parameter und `requires`-Klauseln ab; `from_fn_decl` und
`from_refined_type` lehnen ihre Quellformen ab. Dies belässt explizite formale
Zielkonstruktion und Beweistermprüfung verfügbar, ohne eine treue
AST-Übersetzung zu beanspruchen. Siehe die
[Quell-zu-Ziel-Grenze](./knowledge-systems.md#source-to-goal-boundary).

`verum audit --kernel-recheck` ist ein anderer Pfad: Er scannt Projektmodule
und ruft die umfassendere Fassade `KernelRecheck` für ausgewählte
Verfeinerungs-, Universen- und Kohärenzprüfungen auf. Dies ist keine Aussage
darüber, dass jedes Theorem in diesen Modulen in diesen minimalen Kalkül
übersetzt wurde. Prüfen Sie übersprungene Dateien und den tatsächlichen, in
jedem Bericht genannten Prüfer.

---

## 4. Schicht C — Audit-Registry `KernelRuleId` (7 Regeln) {#4-layer-c-kernelruleid-audit-registry-7-rules}

Die dritte Schicht ist *kein* Prüfer — sie ist eine **Audit-Registry** zur
Aufzählung des Meta-Korrektheits-Fußabdrucks. Sie lebt im Modul
`zfc_self_recognition`. Sieben kanonische Regeln tragen eine explizite
ZFC- + Unerreichbare-Kardinalzahlen-Zerlegung:

| Tag | Zweck |
|---|---|
| `K-Refine` | tiefenstrikte Komprehension |
| `K-Univ` | Universenkonsistenz |
| `K-Pos` | strikte Positivität (Berardi 1998) |
| `K-Norm` | starke Normalisierung |
| `K-FwAx` | Zulassung von Framework-Axiomen (nur Prop) |
| `K-Adj-Unit` | α ⊣ ε Unit-Identität (Diakrisis 108.T) |
| `K-Adj-Counit` | α ⊣ ε Counit-Identität |

Die Methode `required_meta_theory()` jeder Regel liefert ihre deklarierten
ZFC-Axiome (aus den 9 in `ZfcAxiom::full_list()`) sowie die unerreichbaren
Kardinalzahlen (aus `InaccessibleLevel = { Kappa1, Kappa2 }`), auf denen die
Regel beruht:

| Regel | ZFC-Axiome | Unerreichbare | Referenz |
|-------|------------|---------------|----------|
| K-Refine | Aussonderung, Ersetzung, Fundierung | — | Tiefenstratifizierung über Komprehension (Yanofsky 2003) |
| K-Univ | Ersetzung, Paarmenge, Vereinigung, Potenzmenge | κ_1 + κ_2 | Grothendieck-Universenmodell: κ_1 ⇒ Type_1, κ_2 ⇒ Type_2 (Träger für ∞-Kat.-Klassifikator) |
| K-Pos | Fundierung, Aussonderung | — | Berardi 1998: nicht-positive Rekursion ⇒ ⊥; Sperrbeweis nutzt ∈-Induktion (Fundierung) |
| K-Norm | Fundierung, Ersetzung, Aussonderung | κ_1 | Huber 2019 + Nebenbedingung K-FwAx; transfinites SN-Modell lebt in U_κ_1 |
| K-FwAx | Paarmenge, Vereinigung, Aussonderung | — | Nur-Prop-Zulassung; Paarmenge+Vereinigung bauen die Axiomenmenge, Aussonderung prüft den Rumpftyp |
| K-Adj-Unit | Ersetzung, Paarmenge, Vereinigung | κ_1 | α ⊣ ε Unit (Diakrisis 108.T); (∞,1)-kategorische Adjunktion modelliert in U_κ_1 |
| K-Adj-Counit | Ersetzung, Paarmenge, Vereinigung | κ_1 | α ⊣ ε Counit (Diakrisis 108.T); gleiche Adjunktionsform wie Unit |

Bildet man die Vereinigung über alle sieben Regeln, greift der Kernel auf
**6 der 9 ZFC-Axiome** zu — Paarmenge, Vereinigung, Aussonderung,
Ersetzung, Fundierung, Potenzmenge — sowie auf **2 stark unerreichbare
Kardinalzahlen** (κ_1 und κ_2). Extensionalität, Unendlichkeit und Auswahl
werden von keiner aktuellen Kernel-Regel verwendet. Die Vereinigung der sieben
Regeln ist daher eine echte Teilmenge der kanonischen Basis „ZFC + 2
Unerreichbare“, wodurch das Meta-Korrektheits-Urteil (siehe
[§4.1](#4-1-the-kernel-meta-soundness-predicate)) haltbar wird.

### 4.1 Das Prädikat für Kernel-Meta-Korrektheit {#4-1-the-kernel-meta-soundness-predicate}

`zfc_self_recognition` stellt ein Prädikat `kernel_meta_soundness_holds()`
bereit, das `required_meta_theory()` jeder Kernel-Regel durchläuft und
bestätigt, dass jede Anforderung durch ZFC + 2 Unerreichbare **beschränkt ist**
(Mengeninklusion, nicht Gleichheit). Die vollständige Basis aus neun Axiomen
+ zwei Unerreichbaren ist der Spielraum, auf den sich der Kernel festlegt;
der tatsächliche Fußabdruck aus sechs Axiomen + zwei Unerreichbaren ist das,
was der Audit-Akkumulator meldet.

Dies ist eine Policy-Prüfung auf der deklarierten Anforderungstabelle. Sie
leitet aus dieser Tabelle weder Normalisierung noch Konsistenz oder
semantische Korrektheit ab. Die Implementierung nutzt sie als
Basis-Audit-Bedingung für die Stufe `REF^0` des
[Reflexionsturms](./reflection-tower.md). Die Schicht
[MSFS-Theorem 9.6 / 8.2 / 5.1](./reflection-tower.md) erweitert dies auf die
höheren Stufen.

---

## 5. Die differentielle Multi-Kernel-Schicht {#5-the-multi-kernel-differential-layer}

Schicht B besitzt einen alternativen Algorithmus in `proof_checker_nbe` sowie
einen manifestgestützten Wrapper in `KernelV0Kernel`. Letzterer ruft zuerst
`Certificate::verify` auf und prüft anschließend Bootstrap-Deklarationen und
Policy. Er teilt daher das Term-Urteil des direkten Prüfers und ist keine
unabhängige dritte Implementierung von Substitution oder Konversion. Die
direkte und die NbE-Implementierung teilen sich ebenfalls die Repräsentationen
`Term`, `Level` und der Fehler; die Unabhängigkeit ist algorithmischer Natur
und besitzt einen ausgewiesenen Geltungsbereich.

Die differentielle Schicht ist im Detail unter
[Drei-Kernel-Architektur](./two-kernel-architecture.md) dokumentiert. Auf
einen Blick:

- `verum audit --differential-kernel` — führt die kanonische
  Zertifikatsbatterie (`verum_kernel::canonical_battery::canonical_battery()`,
  erstellt aus `CanonicalCert::accept`- / `CanonicalCert::reject`-Einträgen)
  durch alle drei Kernel aus.
- `verum audit --differential-kernel-fuzz` — verkettet 1–3 Mutationen pro
  Iteration über ein Fuzz-Seed-Verzeichnis (die Akzeptanz-Zertifikate der
  kanonischen Batterie + ein tieferer K-Kombinator-Seed; siehe
  `verum_kernel::differential_fuzz::seed_certificates`), schrumpft jede
  Abweichung automatisch über gieriges Entfernen einzelner Elemente auf einen
  minimalen Fehlerfall und liefert Abdeckungsinstrumentierung nach Mutation,
  Seed und Kettenlänge. Siehe
  [Property-Fuzzing](../architecture/property-fuzz.md).
- `verum audit --differential-lean-checker` — dieselbe kanonische Batterie
  durch den Rust-Kernel und eine Lean-`ReferenceChecker`-Programmdatei;
  Übereinstimmung Urteil für Urteil wird zugesichert.
- Ein *synthetischer Immer-Akzeptieren*-Slot ist als Lebendigkeitsprüfung
  registriert: Der differentielle Vergleich ist nicht-vakuos, da der
  synthetische Prüfer den echten Kerneln bei abgelehnten Zertifikaten
  widersprechen *muss*.

Übereinstimmung ist ein nützlicher Regressionsnachweis auf dem getesteten
Fragment. Sie schließt gemeinsame Fehler nicht aus und begründet keine
Vollständigkeit über alle Eingaben.

---

## 6. Das Kernel-Registry-Muster {#6-the-kernel-registry-pattern}

Die drei Regelschichten + die differentielle Schicht + der künftige
selbstgehostete Verum-Kernel arbeiten über eine **Kernel-Registry**
(Modul `kernel_registry`) zusammen. Die Registry stellt ein einheitliches
`KernelChecker`-Trait (`name()` + `description()` +
`verify(cert) -> Result<(), CheckError>`) bereit, sodass die Audit-Pipeline
jeden registrierten Kernel abfragen kann, ohne wissen zu müssen, welcher
welcher ist.

Die Urteile pro Kernel sind `Result<(), CheckError>` (Annahme = `Ok`,
Ablehnung = `Err` mit einem typisierten `CheckError`). Das differentielle Gate
ruft `KernelRegistry::verify_all(cert)` auf, das
`MultiVerdict { outcomes: Vec<KernelOutcome>, agreement: AgreementVerdict }`
zurückgibt, wobei `AgreementVerdict` vier Varianten hat: `Unanimous` (alle
Kernel haben akzeptiert), `UnanimousReject` (alle Kernel haben abgelehnt),
`Disagreement { accepting, rejecting }` (die Kernel sind gespalten) oder
`Incomplete` (keine vollständige einstimmige Entscheidung).
Uneinigkeit ist ein Untersuchungssignal. Sie kann einen Implementierungsfehler,
eine Policy-Diskrepanz oder unterschiedliche Abschlusslimits aufdecken; der
Bericht muss den Grund bewahren, statt jede Nicht-Annahme zu Falschheit
zusammenzufassen.

Das Hinzufügen eines neuen Kernels ist daher additiv — die Audit-Pipeline
muss sich nicht ändern, wenn (z. B.) der selbstgehostete Verum-Kernel
ausführbar wird; lediglich die Registry-Registrierung ändert sich.

---

## 7. Die Framework-Axiom-Schicht {#7-the-framework-axiom-layer}

Framework-Axiom-Deklarationen verknüpfen Annahmen mit Quellen. Der Befehl
`verum audit --framework-axioms` scannt Projektdeklarationen und meldet deren
Framework-Zuordnung. Seine Abdeckung entspricht der gescannten Eingabe; die
vollständige Abdeckung transitiver Abhängigkeiten muss gesondert geprüft
werden.

Ein Verweis kann ein Theorem in einem anderen Korpus identifizieren, liefert
jedoch selbst weder dessen formalen Beweis noch eine Interpretation in Verums
Kalkül. Konsumenten sollten sowohl den Verweis als auch die Art des Nachweises
aufbewahren. Die minimale Zertifikatssprache besitzt keinen Konstruktor für
Framework-Axiome; Annahmen müssen in ihrer formalen Aussage explizit gemacht
oder über ein anderes Profil geführt werden.

---

## 8. Die Codegen-Attestierungs-Schicht {#8-the-codegen-attestation-layer}

Ein Beweis über ein Quellprogramm und ein Beweis, dass dessen kompiliertes
Binary dasselbe Verhalten bewahrt, sind unterschiedliche Verpflichtungen.
`codegen_attestation` protokolliert Compiler-Durchläufe und deren deklarierte
Simulationsinvarianten. Sein `DischargeStatus` unterscheidet zwischen
strukturellem Beweis, Framework-Zuordnung, einer benannten offenen
Verpflichtung und fehlender Attestierung.

Ein Verweis auf CompCert oder Vellvm instanziiert deren Ergebnisse nicht für
Verums Implementierung. Ein abgeschlossener Erhaltungsanspruch benötigt die
tatsächliche Quell-/Zielsemantik, die implementierte Transformation sowie ein
geprüftes Simulationstheorem, das beide verbindet. Eine Audit-Policy darf einen
zitierten Status akzeptieren; Konsumenten von Wissenssystemen müssen ihn von
einem lokal wiederholten Beweis getrennt halten.

---

## 9. Zusammenfassung der Vertrauensdelegation {#9-the-trust-delegation-summary}

Ein geschlossenes minimales Zertifikat wird gegen den implementierten Kalkül,
seinen Decoder und seine Ausführungsumgebung geprüft. Seine formale Aussage
muss zudem zur beabsichtigten Behauptung passen. Dies sind die Abhängigkeiten
dieses konkreten Pfades; MSFS-Klassifikationsergebnisse und
Framework-Bibliografien werden nicht allein dadurch zu zusätzlichen
Beweisprämissen, dass sie an anderer Stelle in der Crate vorkommen.

Umfassendere Verifikationspfade behalten ihre eigenen registrierten Annahmen
sowie Solver- und Übersetzungsabhängigkeiten. Die Anforderung ist explizite
Provenienz, kein universelles „verifiziert“-Label, das sich alle Pfade teilen.
Siehe das [Noesis-Integrationsprofil](./knowledge-systems.md) für den
entsprechenden Belegvertrag.

---

## 10. Querverweise {#10-cross-references}

- [Drei-Kernel-Architektur](./two-kernel-architecture.md) — die
  differentielle Schicht, die Schicht B gegen `proof_checker_nbe` ausführt.
- [Reflexionsturm](./reflection-tower.md) — die MSFS-fundierte
  Meta-Korrektheits-Schicht oberhalb von Schicht C.
- [Framework-Axiome](./framework-axioms.md) — das Zitatinventar.
- [Korrektheits-Gates](./soundness-gates.md) — die Prädikat-Ebene-Formalisierung
  jedes Audit-Gates.
- [Audit-Protokoll](../architecture-types/audit-protocol.md) — der
  vollständige Katalog mit 52 Gates (plus die Modifikatoren `--no-coord` und
  `--docker`; 28 eingebaute `AuditGate`-Trait-Implementierungen, registriert in
  `AuditGateRegistry::with_builtin_gates`).
- [Architektur → Vertrauenswürdiger Kernel](../architecture/trusted-kernel.md)
  — die getrennten Kalkül-, Solver- und Annahmengrenzen.
- [Architektur → SMT-Integration](../architecture/smt-integration.md)
  — Integrationspunkte zum Austausch von Backends.
