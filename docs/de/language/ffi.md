---
sidebar_position: 19
title: FFI
description: "Verum-Dokumentation: FFI."
locale: "de"
canonicalId: "language/ffi"
canonicalSha256: "6f0d9ad132fe5ddd"
slug: "/de/docs/language/ffi"
---

# Foreign Function Interface {#foreign-function-interface}

Verum spricht C. Jede FFI-Grenze verwendet die C-ABI – kein C++, kein
`extern "Rust"` wie in Rust und keine höherrangige Anbindung, die das
Marshalling verbirgt. Das ist **semantische Ehrlichkeit**, angewendet auf
Interoperabilität: Die Grenze ist ein Vertrag auf Systemebene, und Verum
weigert sich, etwas anderes vorzutäuschen.

## Schnellstart {#quick-start}

Definieren Sie einen C-ABI-kompatiblen `@repr(C)`-Record (`CMetrics`) mit
FFI-Feldern fester Breite (`Int64`, `Float64`), bereit für den Übergang über
eine `extern "C"`-Grenze:

```verum
@repr(C)
type CMetrics is {
    samples: Int64,
    sum: Float64,
};

fn mean_c(m: &CMetrics) -> Float64 {
    if m.samples == 0 { 0.0 } else { m.sum / (m.samples as Float64) }
}

fn main() {
    let m = CMetrics { samples: 4, sum: 10.0 };
    assert_eq(mean_c(&m), 2.5);
    print(f"ffi-lang ok: mean={mean_c(&m)}");
}
```

## `extern "C"`-Blöcke {#extern-c-blocks}

```verum
extern "C" {
    fn malloc(size: Int) -> *mut Byte;
    fn free(ptr: *mut Byte);
    fn printf(fmt: *const Byte, ...) -> Int;
}
```

Deklariert C-Funktionen, die in Verum verfügbar sind. Diese Deklarationen
erzeugen keinen Code – sie beschreiben die Signatur des fremden Symbols.

:::caution{title="Ein Text ist kein C-String"}

Ein variadischer Aufruf funktioniert – `snprintf(buf, 32, fmt, 42)` gibt
2 zurück und schreibt auf beiden Stufen `42` –, aber das Formatargument
oben ist ein C-`const char *`, und `Text.as_ptr()` liefert keinen solchen
Zeiger. `Text` ist längenpräfigiert und besitzt keinen Null-Terminator,
sodass der Aufgerufene über das Ende hinausliest, bis er irgendwo auf
dem Heap ein Nullbyte findet.

Ob ein Fehler auftritt, hängt vom angrenzenden Heap-Speicher ab, weshalb er
leicht übersehen wird. Zeichenketten identischer Länge können sich
unterschiedlich verhalten, je nachdem, welches Byte im Speicher zufällig
dahinter liegt:

```
"%ld"      gelingt, falls 0 folgt         "%d"       gelingt, falls 0 folgt
"%ld-x"    gelingt, falls 0 folgt         "abcde"    gelingt, falls 0 folgt
"%ld-%ld"  liest über das Ende hinaus in angrenzende Bytes
```

Erstellen Sie den C-String selbst mit einem expliziten `0`-Byte oder
übergeben Sie einen Byte-Slice zusammen mit seiner Länge, sofern der
Aufgerufene dies akzeptiert.

:::

:::note{title="Bitbreiten im variadischen Endteil"}

Die Argumente des Endteils haben keine deklarierten Typen, daher
werden sie in Verums eigenen Bitbreiten übergeben: `Int` als 64-Bit,
`Float` als 64-Bit. Das entspricht dem, was `%ld`, `%lld`, `%f` und `%p`
lesen. Es entspricht **nicht** `%d`, das 32 Bit liest – und die
Abschneidung erfolgt stillschweigend:

```
%d   with 4294967338   prints 42
%ld  with 4294967338   prints 4294967338
```

Verwenden Sie den 64-Bit-Formatspezifizierer oder verengen Sie den Wert
vor dem Aufruf selbst.

:::

## Aufrufkonvention {#calling-convention}

```verum
@extern("C", calling_convention = "stdcall")
fn win_api_call(x: Int) -> Int;
```

Aufrufkonventionen: `C`, `stdcall`, `fastcall`, `sysv64`, `system`,
`interrupt` und `naked` (für Assembly-Interoperabilität).

## Verum für C bereitstellen {#exposing-verum-to-c}

```verum
@extern("C")
public fn verum_add(a: Int, b: Int) -> Int {
    a + b
}
```

Ein `@extern("C") public fn` wird mit C-Linkage ausgegeben. Sein Name muss
ein gültiger C-Bezeichner sein.

## Schnittstellenverträge {#boundary-contracts}

Jede FFI-Grenze muss einen Schnittstellenvertrag deklarieren – nicht nur
Typen, sondern Garantien:

```verum
ffi MyLib {
    @extern("C")
    fn my_lib_process(
        input: *const Byte,
        len:   Int,
        out:   *mut Byte,
    ) -> Int;

    requires      len >= 0 && len <= 1024;
    requires      !out.is_null();
    ensures       result >= 0 => bytes_written_up_to(out, result);
    memory_effects = Reads(input);
    memory_effects = Writes(out);
    thread_safe   = true;
    errors_via    = ReturnCode(result < 0);
    @ownership(transfer_to = "caller")
}
```

Die Vertragsbestandteile:

- **`requires`** – Vorbedingungen, die der Aufrufer garantieren muss.
- **`ensures`** – Nachbedingungen, die die Bibliothek zusichert.
- **`memory_effects`** – was der Aufruf liest, schreibt, allokiert oder
  freigibt. Optionen:
  - `Pure` – keine Speicher-Nebeneffekte (weder Lese-, noch Schreibvorgänge, Allokationen oder Freigaben).
  - `Reads(path, ...)` – liest aus dem bzw. den angegebenen Speicherbereich(en) (der aktuelle Parser akzeptiert kommagetrennte Pfade; `grammar/verum.ebnf` führt die Einzelpfad-Grundform auf).
  - `Writes(path, ...)` – schreibt in den bzw. die angegebenen Speicherbereich(e).
  - `Allocates` – allokiert neuen Heap-Speicher (der Aufrufer übernimmt
    die Eigentümerschaft).
  - `Deallocates(path)` – gibt den Speicher bei `path` frei.
  - Mit `+` kombinierbar: `Reads(input) + Writes(out) + Allocates`.
- **`thread_safe`** – Boolescher Wert. Ob der Aufruf ohne externe
  Synchronisation nebenläufig ausgeführt werden darf.
- **`errors_via`** – wie Fehler gemeldet werden:
  - `None` – unfehlbar.
  - `Errno` – thread-lokales `errno`.
  - `ReturnCode(pattern)` – Sentinel-Rückgabewert. Der aktuelle Parser akzeptiert neben Musterformen aus `grammar/verum.ebnf` auch Vergleichsausdrücke wie `ReturnCode(result < 0)` („negative Rückgabewerte sind Fehler“).
  - `ReturnValue(expr)` – der Aufruf gibt einen ausgezeichneten Wert
    zurück; stimmt er mit `expr` überein, wurde ein Fehler signalisiert.
    Das optionale Suffix `with Errno` besagt, dass `errno` den Fehlercode
    trägt: `ReturnValue(0) with Errno` (oder die Prüfung `result.is_null()` bei Zeigerrückgaben).
  - `Exception` – fremde Unwind-/Ausnahmegrenze in der Grammatik für
    FFI-Fehlerprotokolle (`extern "C++"` selbst wird nicht unterstützt;
    wrappen Sie C++-Bibliotheken in einen `extern "C"`-Shim).
- **`@ownership(...)`** – deklariert einen einzigen Eigentümermodus für
  die Grenze:
  - `transfer_to = "caller"` – der Aufruf gibt eine eigene Ressource
    zurück; der Aufrufer muss sie freigeben.
  - `transfer_from = "caller"` – der Aufruf übernimmt die Eigentümerschaft
    eines Arguments; der Aufrufer darf es nicht mehr verwenden.
  - `borrow` – kein Eigentümerwechsel; der Aufrufer behält die
    Eigentümerschaft.
  - `shared` – beide Seiten behalten eine referenzgezählte Sicht.

Diese Verträge werden an jeder Aufrufstelle zu SMT-Verpflichtungen.

## Rohe Zeiger {#raw-pointers}

```verum
*const T            // unveränderlicher roher Zeiger
*mut T              // veränderlicher roher Zeiger
*volatile T         // volatiles Lesen
*volatile mut T     // volatiles Schreiben
```

- Das Dereferenzieren ist `unsafe`.
- Ein roher Zeiger kann null sein — erzeugen Sie einen mit `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()` und prüfen Sie mit `ptr.is_null()` (Verum besitzt kein Schlüsselwort `null`).
- Kein CBGR-Schutz – dies sind reine Adressen.
- **Veränderliche Ausgabeparameter bei Zeigeraliasen**: `&mut handle as *mut Handle`
  auf einer veränderlichen lokalen Variablen oder einem Parameter, deren Typ ein
  Rohzeigeralias ist (wie `type Handle is *mut Byte;` oder `PthreadT`), adressiert
  den Stack-Slot der Bindung statt des gespeicherten Zeigerwerts. C-Funktionen,
  die einen Ausgabeparameter (`*mut Handle`) befüllen, schreiben das neue Handle
  sowohl in Stufe 0 als auch in Stufe-1-AOT direkt in die Bindung des Aufrufers
  zurück, während unveränderliche Ausleihen (`&ptr`) weiterhin Nur-Lese-Zugriff
  durchsetzen.

## Speicherlayout {#layout}

Typen, die die FFI-Grenze überschreiten, müssen ein stabiles
Speicherlayout haben. Verwenden Sie `@repr(C)`:

```verum
@repr(C)
type CStruct is {
    id:      Int32,
    name:    *const Byte,   // nullterminiertes UTF-8
    padding: [UInt8; 4],
};
```

Inline-Array-Felder fester Größe `[T; N]` innerhalb von `@repr(C)`-Records und
extern referenzierten Records tragen exakte C-ABI-Ausdehnung, Ausrichtung und
Elementspeicherung sowohl bei der Quellcode-Kompilierung als auch im
serialisierten VBC-Wire-Format, einschließlich Arrays von Records und
verschachtelter Arrays. Die Layout-Auflösung expandiert über deklarierte
Typaliase (wie `type CcBytes is [Byte; 20];`), transparente Einzelfeld-Newtypes
(`type Handle is (*mut Byte);`), Unit-Enums mit expliziter Ganzzahlrepräsentation
(`@repr(UInt8)`, `@repr(Int32)` und andere Ganzzahlrepräsentationen fester
Breite), verschachtelte Inline-Module sowie Einzelfunktions-Deklarationen der
Form `@ffi("...") extern fn` zusätzlich zu `extern "C"`- und `ffi`-Blöcken.

Der Interpreter führt das Marshalling zwischen dem deklarierten C-Layout und dem
aktiven Verum-Elementspeicher in beide Richtungen durch; ein Inline-Array fester
Größe wird direkt im Record abgelegt und nicht durch einen Zeiger ersetzt.

Die Layout-Validierung bricht zur Kompilierzeit sicher ab (*fail-closed*), statt
stillschweigend zeigergroße Felder zu erzeugen:

- Array-Ausdehnungen müssen zu positiven Konstanten innerhalb des
  Layout-Größenlimits aufgelöst werden, und Aggregatverschachtelung sowie
  Alias-Expansion sind tiefenbeschränkt (höchstens 8 Ebenen).
- Nicht unterstützte Nicht-C-Feldtypen — `Tuple`, `Slice` ohne feste Größe,
  `Text`, generische Typen, unaufgelöste Typpfade, Summentypen ohne explizites
  Ganzzahl-`@repr(...)`, zyklische oder zu tief verschachtelte Typaliase sowie
  rekursive Wert-Records — sind Kompilierzeitfehler.
- Feste Arrays `[T; N]` (direkt oder über einen Typalias) können in
  Fremdfunktionssignaturen nicht per Wert übergeben oder zurückgegeben werden.
  Übergeben Sie stattdessen einen Zeiger oder eine Referenz: `&[T; N]`,
  `&mut [T; N]`, `&unsafe [T; N]`, `*const [T; N]` und `*mut [T; N]` bleiben
  gültige Zeigerparameter.

Auf 64-Bit-ARM- und x86-Zielen kann ein AOT-Aufrufer einen lokal
konstruierten, flachen `@repr(C)`-Record aus booleschen und
Ganzzahlfeldern an eine Fremdfunktion mit fester Signatur ausleihen. Der
Compiler legt jedes Feld an seinem deklarierten C-Offset ab. Bei einem
veränderlichen Parameter kopiert er die Felder nach dem Aufruf zurück.
Beispielsweise meldet Darwins `kevent` vier verfügbare Bytes für eine
Pipe mit vier Bytes. Sein vorzeichenbehafteter Filter und der
vollständige Benutzerwert in Zeigergröße erreichen den Aufrufer.

Das native AOT-Backend muss die Allokation des Records identifizieren und seine
deklarierten Feldnamen und -typen abgleichen können. Das native Lowering bricht
sicher ab — statt rohe Verum-Objekt-Header weiterzureichen — bei
Wert-Rückgaben von Aggregaten, Wert-Parametern von Aggregaten mit erforderlicher
Feldanpassung, unangepassten variadischen oder indirekten Aggregataufrufen,
Records mit unbekannter Speicherung sowie Layouts mit Inline-Arrays oder
verschachtelten Records, die eine Konvertierung erfordern.

`@repr(transparent)` für Newtype-Wrapper:

```verum
@repr(transparent)
type Handle is (*mut Byte);
```

## String-Interoperabilität {#string-interop}

C-Strings sind `*const Byte` (nullterminiert). Verum hat kein
`from_c_str`: Ein Zeiger ist kein Slice, daher geben Sie die Länge an
und dekodieren explizit.

```verum
mount core.intrinsics.memory.{slice_from_raw_parts};

let c: *const Byte = ...;
let bytes          = unsafe { slice_from_raw_parts(c, len) };
let text: Text     = Text.from_utf8(bytes)?;
```

`Text.from_utf8` gibt `Result<Text, Utf8Error>` zurück – Validierung ist
ein Wert, den Sie behandeln, und nichts, das während einer Konvertierung
unsichtbar geschieht. `Text.from_utf8_lossy` setzt stattdessen
Ersatzzeichen ein. Rohe, nicht nullterminierte Bytefolgen verwenden
`&unsafe [Byte]`.

## Callbacks {#callbacks}

Übergeben Sie eine benannte Verum-Funktion an einen funktionstypisierten
Parameter einer `extern "C"`-Deklaration. Der native Compiler verwendet
die Parameter- und Ergebnistypen, um den C-Einstiegspunkt zu erzeugen.
Der folgende Komparator erhält zwei Zeiger auf gültige Bytes und gibt ein
negatives, nullwertiges oder positives `Int32` zurück.

```verum
extern "C" {
    fn bsearch(key: *const Byte, base: *const Byte, count: USize, width: USize,
               compare: fn(*const Byte, *const Byte) -> Int32) -> *mut Byte;
}

fn compare_bytes(left: *const Byte, right: *const Byte) -> Int32 {
    let a = @intrinsic("load_byte", left as Int);
    let b = @intrinsic("load_byte", right as Int);
    if a < b { -1 } else if a == b { 0 } else { 1 }
}
```

Ein Callback kann rohe Zeiger und unterstützte Skalarwerte entgegennehmen.
Seine Argumente und sein Rückgabewert müssen mit der deklarierten
C-Signatur übereinstimmen. Der native Einstiegspunkt hat Programmlaufzeit.
Der Aufrufer muss alle über einen Zeiger erreichten Daten für jeden
Aufruf am Leben halten. Erfasster Zustand, Laufzeitkontexte, asynchrone
Funktionen, werfende Signaturen und per Wert übergebene Aggregate
erfordern eine andere Schnittstelle.

## Integration in das Build-System {#build-system-integration}

`Verum.toml` (kleingeschriebenes `verum.toml` wird als Legacy-Fallback akzeptiert):

```toml
[linker]
library_paths = ["/usr/local/lib"]
libraries = ["ssl", "crypto"]
extra_flags = ["-Wl,--as-needed"]

[linker.linux]
libraries = ["ssl", "crypto"]

[linker.macos]
extra_flags = ["-framework", "Security"]

[linker.windows]
libraries = ["kernel32", "user32"]
```

Oder verwenden Sie ein Build-Skript für komplexe Setups. Siehe
**[Build-System](/de/docs/tooling/build-system)**.

## Was Verum nicht tut {#what-verum-does-not-do}

- **Kein bindgen**: Verum generiert FFI-Anbindungen nicht automatisch
  aus C-Headern. Das Anbinden einer C-Bibliothek ist ein bewusster Akt
  des Verfassens von Verträgen.
- **Kein `extern "C++"`**: C++ mit seinem ABI-Zoo liegt außerhalb des
  Anwendungsbereichs. Wrappen Sie C++ in einen C-Shim.
- **Kein Auto-Marshalling**: `Text` wird nicht stillschweigend zu
  `char*`. Sie schreiben die Konvertierung.

## Durchgearbeitetes Beispiel – eine minimale `libsodium`-Anbindung {#worked-example-a-minimal-libsodium-binding}

```verum
ffi Sodium {
    @extern("C")
    fn sodium_init() -> Int;

    @extern("C")
    fn randombytes_buf(buf: *mut Byte, size: Int);

    @extern("C")
    fn crypto_secretbox_easy(
        ciphertext: *mut Byte,
        message:    *const Byte,
        message_len: Int,
        nonce:      *const Byte,
        key:        *const Byte,
    ) -> Int;

    requires      message_len >= 0;
    memory_effects = Reads(message, nonce, key);
    memory_effects = Writes(ciphertext);
    thread_safe   = true;
    errors_via    = ReturnCode(result != 0);
    @ownership(borrow)
}

const KEY_BYTES:     Int = 32;
const NONCE_BYTES:   Int = 24;
const MAC_BYTES:     Int = 16;
const MAX_MSG_BYTES: Int = 1024;

// FFI-Bytepuffer MÜSSEN C-Grenzen als gepackte `[Byte; N]`-Arrays überqueren
// (oder als Subslices `&[Byte]` / `&mut [Byte]`, die durch gepackten Byte-Speicher
// hinterlegt sind), niemals über `List<Byte>.as_mut_ptr()`, da `List<Byte>` 8-Byte-Slots
// mit NaN-Boxing speichert statt zusammenhängender `uint8_t`-Bytes.
public fn seal(message: &[Byte], key: &[Byte; 32]) -> List<Byte> {
    assert(message.len() <= MAX_MSG_BYTES);
    assert(Sodium.sodium_init() >= 0);

    let mut nonce: [Byte; NONCE_BYTES] = [0_u8; NONCE_BYTES];
    unsafe {
        Sodium.randombytes_buf((&mut nonce[..]).as_mut_ptr(), NONCE_BYTES);
    }

    let out_len = message.len() + MAC_BYTES;
    let mut out_buf: [Byte; MAX_MSG_BYTES + MAC_BYTES] = [0_u8; MAX_MSG_BYTES + MAC_BYTES];
    let rc = unsafe {
        Sodium.crypto_secretbox_easy(
            (&mut out_buf[0..out_len]).as_mut_ptr(), message.as_ptr(), message.len(),
            (&nonce[..]).as_ptr(), (&key[..]).as_ptr(),
        )
    };
    assert(rc == 0);

    let mut framed: List<Byte> = List.with_capacity(NONCE_BYTES + out_len);
    let mut i = 0;
    while i < NONCE_BYTES {
        framed.push(nonce[i]);
        i = i + 1;
    }
    let mut j = 0;
    while j < out_len {
        framed.push(out_buf[j]);
        j = j + 1;
    }
    framed
}
```

Jeder `unsafe`-Block ist eng begrenzt, der Schnittstellenvertrag legt
fest, was die Bibliothek liest und schreibt, und SMT entlädt die
`requires`-Klausel an jeder Aufrufstelle. Eine vollständige Anleitung
einschließlich Fehlerübersetzung finden Sie unter
**[Kochbuch → FFI](/de/docs/cookbook/ffi)**.

## Siehe auch {#see-also}

- **[Kochbuch → FFI](/de/docs/cookbook/ffi)** – vollständige Anleitung
  mit Fehlerübersetzung über die Schnittstellengrenze.
- **[Sprache → Attribute](/de/docs/language/attributes)** – `@extern`,
  `@repr`.
- **[Stdlib → sys](/de/docs/stdlib/sys)** – die V-LLSI-Kernel-Bootstrap-Schicht,
  die dieselbe FFI-Maschinerie verwendet.
- **[Architektur → Codegen](/de/docs/architecture/codegen)** – wie das
  LLVM-Backend FFI-Trampoline erzeugt.
