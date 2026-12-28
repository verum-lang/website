---
title: "Appeler une bibliothèque C"
description: "Blocs extern \"C\", contrats de frontière, conversion de types."
locale: "fr"
canonicalId: "cookbook/ffi"
canonicalSha256: "d606dae6148ff2d9"
slug: "/fr/docs/cookbook/ffi"
---

# Appeler une bibliothèque C {#calling-into-a-c-library}

Verum parle C. Pas de bindgen, pas d'enveloppes générées automatiquement — vous écrivez
le contrat de frontière une fois, le compilateur le fait respecter.

## Démarrage rapide {#quick-start}

Définissez un enregistrement `@repr(C)` compatible avec l'ABI C (`CPoint`), prêt à
traverser une frontière `extern "C"`, et testez-le directement en Verum :

```verum
@repr(C)
type CPoint is {
    x: Float64,
    y: Float64,
};

fn dot_c(a: &CPoint, b: &CPoint) -> Float64 {
    a.x * b.x + a.y * b.y
}

fn main() {
    let p = CPoint { x: 3.0, y: 4.0 };
    let q = CPoint { x: 2.0, y: 5.0 };
    assert_eq(dot_c(&p, &q), 26.0);
    print(f"ffi ok: dot={dot_c(&p, &q)}");
}
```

### La frontière {#the-boundary}

Soit une bibliothèque C `libfoo.so` exposant :

```c
int  foo_init(void);
int  foo_compute(const double *xs, int len, double *out);
void foo_shutdown(void);
```

Une enveloppe Verum :

`src/foo_bindings.vr` :

```verum
@ffi("libfoo.so")
extern "C" {
    fn foo_init() -> Int32;
    fn foo_compute(xs: *const Float, len: Int32, out: *mut Float) -> Int32;
    fn foo_shutdown();
}

ffi FooC {
    @extern("libfoo.so")
    fn compute(xs: &[Float]) -> Result<Float, Error>;

    requires       xs.len() > 0;
    memory_effects = Reads(xs) + Allocates;
    thread_safe    = true;
    errors_via     = ReturnCode(result < 0);
    @ownership(borrow)

    @extern("libfoo.so")
    fn init() -> Result<(), Error>;
    @extern("libfoo.so")
    fn shutdown();
}
```

Le bloc `ffi FooC { ... }` est l'enveloppe **typée** ; le bloc
`extern "C"` est la liaison brute. Chaque point d'entrée nomme la
bibliothèque dont il provient avec `@extern`, et les clauses de contrat qui
suivent une fonction lui appartiennent : `requires` / `ensures`,
`memory_effects`, `thread_safe`, `errors_via` et `@ownership`
(`grammar/verum.ebnf`, *2.7 FFI Boundary Declarations*).

Les clauses se rattachent à la fonction qui les précède, de sorte qu'un bloc qui s'ouvre
sur une clause sans fonction ne s'analyse pas. Leurs valeurs sont vérifiées :
`thread_safe = 42` est rejeté avec « expected 'true' or 'false' », et
`memory_effects = Zzz` avec « expected memory effect ». Combinez les effets avec
`+`, pas avec une virgule.

### Forme plus simple pour les petites bibliothèques {#simpler-form-for-small-libraries}

```verum
@ffi("libfoo.so")
extern "C" {
    fn foo_init() -> Int32;
    fn foo_shutdown();
    fn foo_compute(xs: *const Float, len: Int32, out: *mut Float) -> Int32;
}

public fn foo_init_safe() -> Result<(), Error> {
    let rc = unsafe { foo_init() };
    if rc == 0 { Result.Ok(()) }
    else { Result.Err(Error.new(f"foo_init failed: {rc}")) }
}

public fn foo_compute_safe(xs: &[Float]) -> Result<Float, Error> {
    let mut out = 0.0;
    let rc = unsafe {
        foo_compute(
            xs.as_ptr() as *const Float,
            xs.len() as Int32,
            &mut out as *mut Float,
        )
    };
    match rc {
        0 => Result.Ok(out),
        n => Result.Err(Error.new(f"foo_compute: {n}")),
    }
}
```

### Conversion de types {#type-marshalling}

| Type C | Équivalent Verum |
|---|---|
| `int`, `int32_t` | `Int32` |
| `long`, `int64_t` | `Int64` |
| `unsigned`, `uint32_t` | `UInt32` |
| `size_t` | `USize` |
| `float` | `Float32` |
| `double` | `Float` (ou `Float64`) |
| `bool` / `_Bool` | `Bool` |
| `char *` (chaîne C) | `*const Byte` + longueur explicite ; convertir en `Text` via `Text.from_utf8` |
| `const T *` (tableau) | `*const T` + longueur séparée |
| `T *` (paramètre de sortie) | `*mut T` |
| `void *` | `*const Byte` ou type opaque |
| `struct Foo { ... }` | `@repr(C) type Foo is { ... };` |
| `enum Foo { A = 0, B = 1 }` | `@repr(C)` / `@repr(Int32)` `type Foo is \| A \| B;` (les discriminants explicites `= N` sont analysés puis ignorés ; utilisez des constantes `Int32` pour les valeurs d'enum C personnalisées) |

### Chaînes de caractères {#strings}

Les chaînes C sont terminées par un octet nul. Pour en passer une :

Il n'existe pas d'assistant `to_c_string` — la bibliothèque standard construit le
tampon à la main, et `core/sys/fs_watch.vr` sert de modèle :

```verum
fn nul_terminate(t: &Text) -> List<Byte> {
    let mut out = List.with_capacity(t.len() + 1);
    for b in t.clone().into_bytes().iter() { out.push(*b); }
    out.push(0);
    out
}

let c_string = nul_terminate(&"hello");
unsafe { c_fn(c_string.as_ptr()); }
```

Pour en recevoir une :

```verum
unsafe {
    let ptr = c_fn_returning_string();
    // Vous devez connaître la longueur : le C vous donne un pointeur, pas une tranche.
    // `strlen` si la bibliothèque ne vous l'indique pas, puis décodez.
    // core.intrinsics.memory.slice_from_raw_parts
    let bytes = slice_from_raw_parts(ptr, len);
    let text  = Text.from_utf8(bytes)?;
    // ptr est emprunté ; si le C en est propriétaire, ne le libérez pas.
}
```

### Structures — `@repr(C)` {#structs-repr-c}

```verum
@repr(C)
type CPoint is {
    x: Float64,
    y: Float64,
};

@ffi("libgeom.so")
extern "C" {
    fn distance(a: *const CPoint, b: *const CPoint) -> Float64;
}

let a = CPoint { x: 0.0, y: 0.0 };
let b = CPoint { x: 3.0, y: 4.0 };
let d = unsafe { distance(&a as *const CPoint, &b as *const CPoint) };     // 5.0
```

`@repr(C)` garantit :
- Ordre des champs = ordre de déclaration.
- Remplissage (padding) conforme à l'ABI C.
- Aucun bit d'étiquette pour les types `Copy`.

Pour les nouveaux types transparents au-dessus de primitives, utilisez `@repr(transparent)`.

### Rappels (callbacks) {#callbacks}

Sur macOS, `bsearch` dans libSystem prend un comparateur portant sur deux adresses d'éléments. Déclarez le type du rappel sur la fonction étrangère et passez le nom du comparateur Verum. Chargez chaque élément selon sa largeur déclarée.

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

Ces deux appels appartiennent à la même fonction afin que la clé et le stockage du tableau restent vivants pendant toute la recherche.

```verum
let sorted: [Byte; 4] = [3, 17, 41, 101];
let needle: Byte = 41;
let missing: Byte = 32;
let base = &sorted[0] as *const Byte;
let present = unsafe { bsearch(&needle as *const Byte, base, 4, 1, compare_bytes) };
let absent = unsafe { bsearch(&missing as *const Byte, base, 4, 1, compare_bytes) };
```

La première recherche renvoie un pointeur vers l'élément de valeur 41. La seconde renvoie un pointeur nul car 32 est absent. Le comparateur s'exécute de manière synchrone durant chaque appel.

### Édition de liens {#linking}

Les noms de bibliothèque sur `@ffi("libfoo.so")` et `@extern("libfoo.so")` identifient la
bibliothèque étrangère au site de déclaration. `verum.toml` ne dispose pas de
table `[ffi.<name>]` — passez les chemins de recherche de bibliothèques natives
supplémentaires et les arguments d'édition de liens sous `[linker]` dans `verum.toml`
(ou via l'environnement de l'éditeur de liens de la plateforme lors de `verum build`).

### Handles opaques {#opaque-handles}

API C qui distribuent des pointeurs `void *` opaques enveloppant `*mut Byte`
dans un newtype `@repr(transparent)` :

```verum
@repr(transparent)
type FooHandle is (*mut Byte);

@ffi("libfoo.so")
extern "C" {
    fn foo_new() -> FooHandle;
    fn foo_free(h: FooHandle);
    fn foo_use(h: FooHandle, x: Int) -> Int;
}

public type Foo is { h: FooHandle };

implement Foo {
    public fn new() -> Foo { Foo { h: unsafe { foo_new() } } }
    public fn use_(&self, x: Int) -> Int { unsafe { foo_use(self.h, x) } }
}

implement Drop for Foo {
    fn drop(&mut self) { unsafe { foo_free(self.h); } }
}
```

### Pièges courants {#pitfalls}

- **Ne paniquez pas à travers la frontière FFI.** Enveloppez les corps
  `extern "C" fn` dans `try { ... } recover { _ => sentinel_error_code }`.
- **Ne stockez pas de références dans du code C.** Le C ignore tout du CBGR ;
  toute référence Verum que vous passez devient effectivement `&unsafe T` du
  côté C.
- **Pointeurs nuls** : vérifiez toujours. Utilisez `ptr.is_null()` avant de déréférencer.
- **Tailles** : `Int` en Verum est sur 64 bits par défaut ; `int` en C est sur 32 bits.
  Utilisez `Int32` explicitement dans les signatures.
- **Alignement et compactage** : `@repr(packed)` si la structure C est
  compactée ; sinon supposez l'alignement standard.

### Voir aussi {#see-also}

- **[Langage → FFI](/fr/docs/language/ffi)** — grammaire complète des contrats de
  frontière.
- **[intrinsics → memory](/fr/docs/stdlib/intrinsics#memory)** — opérations
  sur pointeurs bruts.
- **[sys](/fr/docs/stdlib/sys)** — la couche d'appels système V-LLSI (un
  exemple FFI plus vaste).
