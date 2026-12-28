---
sidebar_position: 19
title: FFI
description: "Documentation Verum : FFI."
locale: "fr"
canonicalId: "language/ffi"
canonicalSha256: "6f0d9ad132fe5ddd"
slug: "/fr/docs/language/ffi"
---

# Interface de fonctions étrangères (FFI) {#foreign-function-interface}

Verum parle C. Chaque frontière FFI utilise l’ABI C — pas C++, pas
l’`extern "Rust"` de Rust, ni une liaison de plus haut niveau qui masque le
marshalling. C’est l’**honnêteté sémantique** appliquée à l’interopérabilité :
la frontière est un contrat au niveau système, et Verum refuse de faire
semblant qu’il en soit autrement.

## Démarrage rapide {#quick-start}

Définissez un enregistrement `@repr(C)` compatible avec l’ABI C (`CMetrics`),
doté de champs FFI de largeur fixe (`Int64`, `Float64`) prêts à franchir une
frontière `extern "C"` :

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

## Blocs `extern "C"` {#extern-c-blocks}

```verum
extern "C" {
    fn malloc(size: Int) -> *mut Byte;
    fn free(ptr: *mut Byte);
    fn printf(fmt: *const Byte, ...) -> Int;
}
```

Déclare les fonctions C accessibles depuis Verum. Ces déclarations ne génèrent
pas de code — elles décrivent la signature du symbole étranger.

:::caution{title="Un Text n’est pas une chaîne C"}

Un appel variadique fonctionne — `snprintf(buf, 32, fmt, 42)` renvoie 2 et
écrit `42` aux deux niveaux — mais l’argument de format ci-dessus est un
`const char *` en C, et `Text.as_ptr()` ne vous en fournit pas un. `Text` est
préfixé par sa longueur sans terminateur nul, de sorte que l’appelé lit au-delà
de la fin jusqu’à trouver un octet nul quelque part dans le tas.

L’échec dépend de la mémoire adjacente sur le tas, ce qui le rend facile à
manquer. Des chaînes de longueur identique peuvent se comporter différemment
selon l’octet qui se trouve par hasard juste après elles en mémoire :

```
"%ld"      réussit si suivi de 0      "%d"       réussit si suivi de 0
"%ld-x"    réussit si suivi de 0      "abcde"    réussit si suivi de 0
"%ld-%ld"  lit au-delà de la fin dans les octets adjacents
```

Construisez la chaîne C vous-même avec un octet `0` explicite, ou
passez une tranche d’octets accompagnée de sa longueur lorsque l’appelé en
accepte une.

:::

:::note{title="Largeurs dans la queue variadique"}

Les arguments de la queue variadique n’ont pas de types déclarés, ils
voyagent donc aux largeurs propres à Verum : `Int` sur 64 bits, `Float` sur
64 bits. Cela correspond à ce que lisent `%ld`, `%lld`, `%f` et `%p`. Cela ne
correspond **pas** à `%d`, qui lit 32 bits — et la troncature est silencieuse :

```
%d   avec 4294967338   affiche 42
%ld  avec 4294967338   affiche 4294967338
```

Utilisez le spécificateur 64 bits, ou rétrécissez la valeur vous-même avant
l’appel.

:::

## Convention d’appel {#calling-convention}

```verum
@extern("C", calling_convention = "stdcall")
fn win_api_call(x: Int) -> Int;
```

Conventions d’appel : `C`, `stdcall`, `fastcall`, `sysv64`, `system`,
`interrupt` et `naked` (pour l’interopérabilité en assembleur).

## Exposer Verum au C {#exposing-verum-to-c}

```verum
@extern("C")
public fn verum_add(a: Int, b: Int) -> Int {
    a + b
}
```

Une fonction `@extern("C") public fn` est émise avec une liaison C. Son nom doit
être un identifiant C valide.

## Contrats de frontière {#boundary-contracts}

Chaque frontière FFI doit déclarer un contrat de frontière — pas seulement des
types, mais des garanties :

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

Les composants du contrat :

- **`requires`** — préconditions que l’appelant doit garantir.
- **`ensures`** — postconditions que la bibliothèque promet.
- **`memory_effects`** — ce que l’appel lit, écrit, alloue ou désalloue.
  Options :
  - `Pure` — aucun effet de bord mémoire (aucune lecture, écriture, allocation ni désallocation).
  - `Reads(path, ...)` — lit dans la ou les régions mémoire données (l’analyseur syntaxique actif accepte des chemins séparés par des virgules ; `grammar/verum.ebnf` répertorie la forme de base à un seul chemin).
  - `Writes(path, ...)` — écrit dans la ou les régions mémoire données.
  - `Allocates` — alloue de la nouvelle mémoire sur le tas (l’appelant en
    prend la propriété).
  - `Deallocates(path)` — libère la mémoire à l’adresse `path`.
  - Combinés avec `+` : `Reads(input) + Writes(out) + Allocates`.
- **`thread_safe`** — Booléen. Indique si l’appel peut être invoqué de manière
  concurrente sans synchronisation externe.
- **`errors_via`** — manière dont les erreurs sont signalées :
  - `None` — infaillible.
  - `Errno` — `errno` local au thread.
  - `ReturnCode(pattern)` — valeur de retour sentinelle. L’analyseur syntaxique actif accepte également des expressions de comparaison telles que `ReturnCode(result < 0)` (« les valeurs de retour négatives sont des erreurs ») en plus des formes de motifs issues de `grammar/verum.ebnf`.
  - `ReturnValue(expr)` — l’appel renvoie une valeur distinguée ; si elle est
    égale à `expr`, l’erreur a été signalée. Le suffixe optionnel `with Errno`
    indique qu’`errno` porte le code d’erreur :
    `ReturnValue(0) with Errno` (ou vérification de `result.is_null()` pour les retours de pointeur).
  - `Exception` — frontière de déroulement/d’exception étrangère dans la
    grammaire du protocole d’erreurs FFI (`extern "C++"` lui-même n’est pas
    pris en charge ; enveloppez les bibliothèques C++ dans un shim `extern "C"`).
- **`@ownership(...)`** — déclare un unique mode de propriété pour la
  frontière :
  - `transfer_to = "caller"` — l’appel renvoie une ressource possédée ;
    l’appelant doit la libérer.
  - `transfer_from = "caller"` — l’appel prend la propriété d’un argument ;
    l’appelant ne doit plus l’utiliser.
  - `borrow` — aucun changement de propriété ; l’appelant conserve la
    propriété.
  - `shared` — les deux côtés conservent une vue à comptage de références.

Ces contrats deviennent des obligations SMT à chaque site d’appel.

## Pointeurs bruts {#raw-pointers}

```verum
*const T            // pointeur brut immuable
*mut T              // pointeur brut mutable
*volatile T         // lecture volatile
*volatile mut T     // écriture volatile
```

- Le déréférencement est `unsafe`.
- Un pointeur brut peut être nul — construisez-en un avec `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()` et testez avec `ptr.is_null()` (Verum n’a pas de mot-clé `null`).
- Aucune protection CBGR — ce sont de pures adresses.
- **Paramètres de sortie mutables sur alias de pointeurs** : prendre
  `&mut handle as *mut Handle` sur une variable locale ou un paramètre mutable
  dont le type est un alias de pointeur brut (comme `type Handle is *mut Byte;`
  ou `PthreadT`) adresse l’emplacement de pile de la liaison plutôt que la
  valeur de pointeur stockée. Les fonctions C qui remplissent un paramètre de
  sortie (`*mut Handle`) écrivent directement le nouveau descripteur dans la
  liaison de l’appelant en Niveau 0 comme en Niveau 1 AOT, tandis que les
  emprunts immuables (`&ptr`) continuent d’imposer l’accès en lecture seule.

## Disposition mémoire {#layout}

Les types qui traversent la frontière FFI doivent avoir une disposition
stable. Utilisez `@repr(C)` :

```verum
@repr(C)
type CStruct is {
    id:      Int32,
    name:    *const Byte,   // UTF-8 terminé par un octet nul
    padding: [UInt8; 4],
};
```

Les champs tableaux de taille fixe en ligne `[T; N]` dans les enregistrements
`@repr(C)` et les enregistrements référencés par des déclarations externes
portent exactement la dimension, l’alignement et le stockage des éléments de
l’ABI C, tant à la compilation du source que dans le format filaire VBC
sérialisé, y compris pour les tableaux d’enregistrements et les tableaux
imbriqués. La résolution de disposition se déploie à travers les alias de types
déclarés (tels que `type CcBytes is [Byte; 20];`), les newtypes transparents à
champ unique (`type Handle is (*mut Byte);`), les énumérations unitaires
portant une représentation entière explicite (`@repr(UInt8)`, `@repr(Int32)` et
autres représentations entières de largeur fixe), les modules imbriqués en ligne
et les déclarations de fonction unique `@ffi("...") extern fn` en plus des blocs
`extern "C"` et `ffi`.

L’interpréteur effectue le marshalling dans les deux sens entre la disposition C
déclarée et le stockage réel des éléments Verum ; un tableau fixe en ligne est
disposé directement au sein de l’enregistrement plutôt que remplacé par un
pointeur.

La validation de la disposition échoue de manière fermée à la compilation au
lieu de fabriquer silencieusement des champs de taille pointeur :

- Les dimensions de tableau doivent se résoudre en constantes positives dans la
  limite de taille de disposition, et l’imbrication d’agrégats ainsi que
  l’expansion d’alias sont bornées en profondeur (au plus 8 niveaux).
- Les types de champs non C non pris en charge — `Tuple`, `Slice` non
  dimensionné, `Text`, types génériques, chemins de types non résolus, types
  sommes sans `@repr(...)` entier explicite, alias de types cycliques ou trop
  profonds, et enregistrements récursifs passés par valeur — constituent des
  erreurs de compilation.
- Les tableaux fixes `[T; N]` (directement ou via un alias de type) ne peuvent
  être ni passés ni renvoyés par valeur dans les signatures de fonctions
  étrangères. Passez plutôt un pointeur ou une référence : `&[T; N]`,
  `&mut [T; N]`, `&unsafe [T; N]`, `*const [T; N]` et `*mut [T; N]` restent des
  paramètres pointeurs valides.

Sur les cibles ARM et x86 64 bits, un appelant AOT peut prêter un
enregistrement `@repr(C)` plat construit localement, composé de champs
booléens et entiers, à une fonction étrangère à signature fixe. Le compilateur
dispose chaque champ à son décalage C déclaré. Pour un paramètre mutable, il
recopie les champs après l’appel. Par exemple, `kevent` sous Darwin signale
quatre octets disponibles pour un tube contenant quatre octets. Son filtre
signé et la valeur utilisateur complète de taille pointeur parviennent à
l’appelant.

Le backend AOT natif doit pouvoir identifier l’allocation de l’enregistrement et
faire correspondre ses noms et types de champs déclarés. L’abaissement natif
échoue de manière fermée — plutôt que de passer des en-têtes d’objets Verum
bruts — sur les retours d’agrégats par valeur, les paramètres d’agrégats par
valeur nécessitant une adaptation de champs, les appels variadiques ou indirects
sur agrégats non adaptés, les enregistrements dont le stockage est inconnu, et
les dispositions contenant des tableaux en ligne ou des enregistrements imbriqués
nécessitant une conversion.

`@repr(transparent)` pour les enveloppes newtype :

```verum
@repr(transparent)
type Handle is (*mut Byte);
```

## Interopérabilité des chaînes {#string-interop}

Les chaînes C sont des `*const Byte` (terminées par un octet nul). Verum n’a
pas de `from_c_str` : un pointeur n’est pas une tranche, vous devez donc
fournir la longueur et décoder explicitement.

```verum
mount core.intrinsics.memory.{slice_from_raw_parts};

let c: *const Byte = ...;
let bytes          = unsafe { slice_from_raw_parts(c, len) };
let text: Text     = Text.from_utf8(bytes)?;
```

`Text.from_utf8` renvoie `Result<Text, Utf8Error>` — la validation est une
valeur que vous traitez, pas quelque chose qui se produit invisiblement lors
d’une conversion. `Text.from_utf8_lossy` substitue à la place des caractères de
remplacement. Les séquences d’octets brutes non terminées par un octet nul
utilisent `&unsafe [Byte]`.

## Rappels (callbacks) {#callbacks}

Passez une fonction Verum nommée à un paramètre de type fonction d’une
déclaration `extern "C"`. Le compilateur natif utilise les types de paramètres
et de résultat pour générer le point d’entrée C. Le comparateur suivant reçoit
deux pointeurs vers des octets vivants et renvoie un `Int32` négatif, nul ou
positif.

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

Un rappel peut accepter des pointeurs bruts et des valeurs scalaires prises en
charge. Ses arguments et sa valeur de retour doivent correspondre à la
signature C déclarée. Le point d’entrée natif a la durée de vie du programme.
L’appelant doit maintenir en vie toute donnée atteinte via un pointeur pendant
chaque invocation. L’état capturé, les contextes d’exécution, les fonctions
asynchrones, les signatures levant des erreurs et les agrégats passés par
valeur nécessitent une interface différente.

## Intégration au système de compilation {#build-system-integration}

`Verum.toml` (`verum.toml` en minuscules est accepté en repli hérité) :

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

Ou utilisez un script de compilation pour les configurations complexes. Voir
**[Système de compilation](/fr/docs/tooling/build-system)**.

## Ce que Verum ne fait pas {#what-verum-does-not-do}

- **Pas de bindgen** : Verum ne génère pas automatiquement de liaisons FFI à
  partir d’en-têtes C. Lier une bibliothèque C est un acte délibéré de
  rédaction de contrat.
- **Pas d’`extern "C++"`** : C++ et sa ménagerie d’ABI sont hors périmètre.
  Enveloppez le C++ dans un shim C.
- **Pas de marshalling automatique** : `Text` ne devient pas silencieusement un
  `char*`. Vous écrivez la conversion.

## Exemple guidé — une liaison minimale à `libsodium` {#worked-example-a-minimal-libsodium-binding}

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

// Les tampons d'octets FFI DOIVENT franchir les frontières C sous forme de
// tableaux compacts `[Byte; N]` (ou sous-tranches `&[Byte]` / `&mut [Byte]`
// adossées à un stockage d'octets compact), jamais via `List<Byte>.as_mut_ptr()`,
// car `List<Byte>` stocke des emplacements NaN-boxed de 8 octets plutôt que des
// octets `uint8_t` contigus.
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

Chaque bloc `unsafe` est étroitement délimité, le contrat de frontière fixe
précisément ce que la bibliothèque lit et écrit, et SMT décharge la clause
`requires` à chaque site d’appel. Voir **[Livre de recettes → FFI](/fr/docs/cookbook/ffi)**
pour un guide complet incluant la traduction des erreurs.

## Voir aussi {#see-also}

- **[Livre de recettes → FFI](/fr/docs/cookbook/ffi)** — guide de bout en
  bout avec traduction d’erreurs à travers la frontière.
- **[Langage → attributs](/fr/docs/language/attributes)** — `@extern`, `@repr`.
- **[Stdlib → sys](/fr/docs/stdlib/sys)** — la couche d’amorçage du noyau
  V-LLSI, qui utilise le même mécanisme FFI.
- **[Architecture → génération de code](/fr/docs/architecture/codegen)** —
  comment le backend LLVM émet les trampolines FFI.
