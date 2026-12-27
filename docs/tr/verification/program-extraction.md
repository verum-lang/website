---
sidebar_position: 14
title: "Program çıkarımı"
description: "Yapıcı kanıtların Curry-Howard yükseltmesiyle çalıştırılabilir koda (Verum / OCaml / Lean / Coq) dönüştürülmesi ve realize= üzerinden yerel bağlama sarmalayıcıları."
locale: "tr"
canonicalId: "verification/program-extraction"
canonicalSha256: "138abd368521dffd"
slug: "/tr/docs/verification/program-extraction"
---

# Program çıkarımı {#program-extraction}

`verum extract`, projenizdeki her `@extract` / `@extract_witness` /
`@extract_contract` işaretçisini tarar ve işaretlenen her bildirimin
**hesaplama içeriğini** çalıştırılabilir hedef dil kodu olarak yayar.
`typed-ir` ve `owl2-fs` dışa aktarırken dış kanıt yardımcısı sertifika
biçimlerini çıkış kodu `106` ile reddeden `verum export` komutunun
işlemsel tamamlayıcısıdır (bkz. [Kanıt dışa aktarımı](./proof-export.md)).

## Hızlı başlangıç {#quick-start}

Kanıt yükümlülükleri çalışma zamanında silinen biçimsel olarak doğrulanmış
saf bir işlevden doğrudan çalıştırılabilir kod çıkarın:

```verum
@verify(formal)
pure fn min_pair(a: Int, b: Int) -> Int
    where ensures result <= a,
          ensures result <= b
{
    if a <= b { a } else { b }
}

fn main() {
    assert_eq(min_pair(14, 9), 9);
    assert_eq(min_pair(-3, 5), -3);
    print(f"extraction ok: {min_pair(14, 9)}");
}
```

## 1. Kuramsal temel — Curry-Howard karşılığı {#1-theoretical-underpinning-the-curry-howard-correspondence}

Tür kuramının *kanıtları* *programlarla* özdeşleştiren temel yaklaşımı,
çıkarımı anlamlı kılan şeydir:

```text
                  Mantık tarafı                  Hesaplama tarafı
      ----------------------------       ------------------------------
      Önerme              A              Tür                       A
      A'nın kanıtı        a : A          A türünde terim           a : A
      Gerektirme          A → B          İşlev türü                A → B
      Tümel-evetleme      A ∧ B          Çarpım türü               A × B
      Tikel-evetleme      A ∨ B          Toplam türü               A + B
      Evrensel nic.       ∀ x:A. P(x)    Bağımlı işlev        Π x:A. P(x)
      Varoluşsal nic.     ∃ x:A. P(x)    Bağımlı çift         Σ x:A. P(x)
      Değilleme           ¬A             ⊥'a işlev            A → Empty
      Eşitlik (HoTT)      a = b          Yol türü             Path<A>(a,b)
      İyileştirme         {x:A | P(x)}   Bool üzerinde Sigma  Σ x:A. P(x)
```

Dolayısıyla `∀x. ∃y. P(x, y)` önermesinin bir kanıtı, verilen her `x`
için hem bir `y` hem de `P(x, y)`'nin sağlandığına dair bir kanıt
üreten bir işlevdir. *Hesaplama içeriği* `λ x → y` işlevinin
kendisidir; geri kalan her şey doğrulayıcının kanıtıdır.

`verum extract` kanıtı atar (`@extract` / `@extract_witness`) veya
bunu bir çalışma zamanı sözleşmesi olarak korur (`@extract_contract`),
ardından işlevi seçtiğiniz hedefte üretir.

### Bunun pratikte önemi {#why-this-matters-in-practice}

- Üretime çıkan kod Verum'un doğrulayıcısında *zaten doğru olduğu
  kanıtlanmış* koddur. Çıkarım ayrı bir kanıt adımı değildir —
  doğrulanmış terimin çalıştırılabilir bir yüzeye izdüşümüdür.
- Çıkarılan kod çalışma zamanında Verum'a bağımlı değildir; onu
  OCaml / Lean / Coq derleyen ya da doğrudan Verum çalıştıran herhangi
  bir ortama gönderebilirsiniz.
- Hata yüzeyi *indirgeyici* (lowerer), *hedef derleyici* ve *çalışma
  zamanı* ile daralır — bunların hiçbiri kanıt TCB'sinin (güvenilir
  hesaplama tabanının) içinde değildir.

## 2. Üç çıkarım kipi {#2-the-three-extraction-modes}

| İşaretçi | Ne üretilir | Tipik kullanım |
|----------|-------------|----------------|
| `@extract` | tam işlev gövdesi veya kanıt terimi | doğrulanmış ön/son koşullara sahip somut algoritmalar |
| `@extract_witness` | yalnızca varoluşsal tanık (witness) | yapıcı varlık kanıtları (karar yordamları) |
| `@extract_contract` | işlev gövdesi + iyileştirmeden türetilen çalışma zamanı sözleşmesi | FFI / daha az türlenmiş sınırları geçen kod |

Her işaretçi şunları kabul eder:

- İsteğe bağlı konumsal **hedef**: `verum` (varsayılan), `ocaml`,
  `lean` veya `coq`.
- Gövdeyi sentezlemek yerine elle yazılmış bir yerel işleve devreden
  isteğe bağlı **`realize="<fn_name>"`** anahtar sözcüğü.

Tek bir bildirim birden fazla `@extract` işaretçisi taşıyabilir; her
biri kendi hedefinin dizininde ayrı bir dosya üretir.

### 2.1 `@extract` — tam gövde çıkarımı {#2-1-extract-full-body-extraction}

İşlevin veya teoremin çalıştırılabilir kod olarak anlamlı bir
hesaplama içeriğine sahip olduğu durumlarda kullanın:

```verum
@extract
public fn factorial(n: Int { self >= 0 }) -> Int
    ensures result >= 1
{
    if n == 0 { 1 } else { n * factorial(n - 1) }
}
```

`verum extract` sonrasında `extracted/factorial.vr` dosyası
`verum check` üzerinden yeniden doğrulanır; hedefi `lean` olarak
değiştirirseniz `lake` altında yeniden denetlenebilen bir Lean 4
dosyası elde edersiniz.

### 2.2 `@extract_witness` — yalnızca tanık çıkarımı {#2-2-extractwitness-witness-only-extraction}

Bir değerin *varlığının* kanıt olduğu ve alt akışta yalnızca değerin
kendisine ihtiyaç duyulduğu durumlarda kullanın. Kanıt yükümlülükleri
hedef dosyada yeniden yayılmaz, Verum doğrulama merdiveninde
çözümlenir.

```verum
@extract_witness(coq)
public theorem isqrt(n: Int { self >= 0 }) -> Int
    ensures result * result <= n
    ensures (result + 1) * (result + 1) > n
{
    proof by induction n
}
```

Coq çıktısı tamsayı karekökü döndüren tek bir `Definition`
bildirimidir; `ensures` yan tümcesi yükümlülükleri Verum kanıt
derleminde kalır.

### 2.3 `@extract_contract` — sözleşme koruyucu çıkarım {#2-3-extractcontract-contract-preserving-extraction}

İyileştirmenin çalışma zamanında yük taşıdığı durumlarda — tipik olarak
bir FFI sınırında veya tüketicinin doğrulayıcıyı çalıştıramadığı bir
ortamda — kullanın:

```verum
@extract_contract(ocaml)
public fn safe_divide(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

OCaml çıktısı gövdeyi, sözleşme ihlalinde tetiklenen bir doğrulama
(assertion) ile korur. `@extract` (`_contract` olmadan) üretiminde
iyileştirme silinirdi; `_contract` biçimi güvenlik ağını korur.

## 3. Hedefler ve hedefe özel kurallar {#3-targets-and-per-target-conventions}

| Hedef | Uzantı | Yorum | Blok sözdizimi | Modül biçimi |
|-------|--------|-------|----------------|--------------|
| `verum` | `.vr` | `//` | `{ … }` | `verum check` ile yeniden denetleyin |
| `ocaml` | `.ml` | `(* … *)` | `let x () = …` | `dune build` / OCaml 5.x |
| `lean` | `.lean` | `--` / `/-- … -/` | `def x : Unit := …` | `lake build` / Lean 4 |
| `coq` | `.v` | `(* … *)` | `Definition x := … .` | `coqc` / Coq 8.x |

Çıktı yolları varsayılan olarak `<project>/extracted/<decl-name>.<ext>`
konumundadır; `--output <dir>` ile geçersiz kılabilirsiniz.

### 3.1 Kapsama matrisi {#3-1-coverage-matrix}

OCaml / Lean / Coq indirgeyicileri *tasarım gereği kısmi kapsamlıdır* —
saf işlevsel çekirdeği deyimsel olarak çevirirler ve sözcük dağarcıklarının
dışındaki biçimler için meta veri-yorum iskelesine geri çekilirler.
`verum` hedefi yapısaldır (imza + gövde birebir) ve `verum check`
komutunun kabul ettiği her şeyi kapsar.

| Yapı | Verum | OCaml | Lean 4 | Coq |
|------|:-----:|:-----:|:------:|:---:|
| Değişmezler (Int, Bool, Char, Text, Float) | ✓ | ✓ | ✓ | ✓ |
| Değişkenler / yollar | ✓ | ✓ (bozulmuş / mangled) | ✓ | ✓ |
| İkili işlemler (+ − * / %) | ✓ | ✓ | ✓ | ✓ (mod) |
| Karşılaştırma (== != < ≤ > ≥) | ✓ | ✓ | ✓ | ✓ (`=?`,`<?`) |
| Bit düzeyinde (&, \|, ^, <<, >>) | ✓ | `land` / `lor` / vb. | `&&&` / `\|\|\|` | ✗ (yalnızca önek) |
| Mantıksal && / \|\| | ✓ | ✓ | ✓ | `andb` / `orb` |
| Birleştirme `++` | ✓ | `@` | `++` | `++` |
| Tekli `-` / `!` | ✓ | ✓ | ✓ | `negb` |
| `let x = e in body` | ✓ | ✓ | `let x := e; body` | `let x := e in body` |
| `if-then-else` | ✓ | ✓ | ✓ | ✓ |
| İşlev çağrıları | ✓ | ✓ | ✓ | ✓ |
| Yöntem çağrıları `recv.m(args)` | ✓ | `(m recv args)` | `(recv.m args)` | `(m recv args)` |
| Alan erişimi `recv.field` | ✓ | `recv.field` | `recv.field` | `(field recv)` |
| Ardışık düzen `\|>` | ✓ | ✓ (yerel) | ✓ (yerel) | `(f x)` (yeniden yazım) |
| Demetler `(a, b)` | ✓ | ✓ | ✓ | ✓ |
| TupleIndex `t.0` / `t.1` | ✓ | `fst`/`snd` | `t.fst`/`t.snd` | `fst`/`snd` |
| Dizin `arr[i]` | ✓ | `Array.get` | `arr[i]!` | ✗ (varsayılan gerekli) |
| NullCoalesce `a ?? b` | ✓ | Option eşlemesi | `some` eşlemesi | `Some` eşlemesi |
| Match ifadeleri | ✓ | ✓ | ✓ | ✓ |
| Kapanışlar (Closures) `\|x, y\| e` | ✓ | `fun x y -> e` | `fun x y => e` | `fun x y => e` |
| Match kolu korumaları (guards) | ✓ | ✗ | ✗ | ✗ |
| `async` / `move` / bağlam içeren kapanışlar | ✓ | ✗ | ✗ | ✗ |
| `<T>` içeren genel yöntemler | ✓ | ✗ | ✗ | ✗ |
| `for` / `while` / `loop` | ✓ | ✗ | ✗ | ✗ |
| Değiştirme (mutation), async, await | ✓ | ✗ | ✗ | ✗ |
| Kayıt örüntüleri / dilim / aralık | ✓ | ✗ | ✗ | ✗ |

Bir alt biçim desteklenmediğinde indirgeyici `None` döndürür ve yayıcı,
elle çeviri için özgün Verum kaynağını içeren bir meta veri yorumuna
geri döner:

```ocaml
(* @extracted body (Verum source — lowering pending):
public fn run(state: &mut State) {
    state.tick();
    if state.done() { return; }
    run(state)
}
*)
let run () = (* body pending *) ()
```

Bu, sessizce yanlış kod üretmeden dosyanın yapısal olarak iyi biçimli
kalmasını (bir taslak olarak derlenmesini) sağlar.

### 3.2 Tanımlayıcı düzenleme (mangling) {#3-2-identifier-mangling}

OCaml, Verum'a göre daha katı tanımlayıcı kurallarına sahiptir:

- Verum tanımlayıcıları alfasayısal + alt çizgiden oluşur — OCaml'da
  zaten geçerlidir.
- Rakamla başlayan Verum adlarının önüne `_` getirilir
  (örneğin `1foo` → `_1foo`).
- Kullanıcı tanımlı adlardaki alfasayısal olmayan karakterler `_` ile
  eşlenir (örneğin `plus.comm` → `plus_comm`).
- Büyük harfle başlayan adlar korunur (OCaml bunları varyant
  yapıcıları olarak kabul eder).

Lean ve Coq, Verum'un sözcük çözümleyicisinin kabul ettiği tanımlayıcılar
için düzenleme gerektirmez.

### 3.3 Dizge kaçış dizileri {#3-3-string-escaping}

Her hedefin tırnak ve kaçış kurallarına uyulur:

| Hedef  | `"` | `\` | yeni satır | ASCII dışı |
|--------|-----|-----|------------|------------|
| OCaml  | `\"` | `\\` | `\n` | doğrudan geçiş (UTF-8) |
| Lean   | `\"` | `\\` | `\n` | doğrudan geçiş (UTF-8) |
| Coq    | `""` | doğrudan geçiş | doğrudan geçiş | doğrudan geçiş |

## 4. `realize="<fn_name>"` yönergesi {#4-the-realize-directive}

`realize=` gövde sentezleme yolunu kısa devre yapar: kanıt terimini
indirgemek yerine, yayıcı adlandırılmış yerel işleve devreden ince
bir sarmalayıcı üretir. Doğrulanmış yüzey imzası korunur; gövde tek bir
devretme çağrısına dönüşür.

Bu, başka bir çalışma zamanında zaten var olan bir ilkele doğrulanmış
bir belirtimi bağlamanın kanonik örüntüsüdür — çalışma zamanı içsel
işlevi, yabancı sistem çağrısı sarmalayıcısı veya elle yazılmış
SIMD/çevirici (assembly) ilkelini sınırda kanıtla denetlenmiş türleri
kaybetmeden bağlamak için kullanılır.

### 4.1 Ne zaman kullanılır {#4-1-when-to-use-it}

- Kanıt, başka bir çalışma zamanında (libc, OpenSSL, bir donanım
  içsel işlevi) zaten mevcut olan bir ilkelin *sözleşmesini*
  yakaladığında.
- Verum gövdesi amaçlanan çalışma zamanı yolu olmayan bir yer tutucu
  veya sözde kod olduğunda.
- Doğrulayıcının çağrı noktasında bir iyileştirmeyi zorunlu kılmasını,
  ancak gerçek hesaplamanın elle ayarlanmış bir uygulamaya gitmesini
  istediğinizde.

### 4.2 Hedef başına sarmalayıcı biçimleri {#4-2-per-target-wrapper-shapes}

| Hedef  | Sarmalayıcı |
|--------|-------------|
| Verum  | `@extracted public fn name(...) { native_fn() }` |
| OCaml  | `let name () = native_fn ()` |
| Lean   | `def name : Unit := native_fn ()` |
| Coq    | `Definition name := native_fn tt.` |

### 4.3 Uygulamalı örnek — X25519 bağlaması {#4-3-worked-example-x25519-binding}

```verum
// `core/security/ecc/x25519.vr`, X25519 skaler çarpımı için doğrulanmış
// bir yüzey sunar. Gerçek nokta aritmetiği, çalışma zamanının hedefe
// göre seçtiği `verum.x25519.scalar_mult` çalışma zamanı içsel işlevi
// tarafından sağlanır (varsayılan olarak fiat-crypto, desteklenen
// CPU'larda donanım-AES varyantları).

@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519_scalar_mult(
    scalar: [Byte; 32],
    u:      [Byte; 32]
) -> [Byte; 32] {
    // Gövde bir yer tutucudur — çıkarım zamanında realize bağlaması
    // devralır. Doğrulayıcı yine de yüzeyi tür denetiminden geçirir;
    // böylece çağıranlar Verum içi referans portun maliyetini
    // ödemeden kanıtla denetlenmiş imzayı alır.
    ...
}
```

`verum extract` sonrasında OCaml çıktısı şöyledir:

```ocaml
(* Extracted by `verum extract` (no body — signature-only scaffold) *)
(* Source declaration: x25519_scalar_mult :: src/main.vr            *)
(* Extraction kind:    @extract(verum)                              *)
(* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
(* @extracted (realize) *)
let x25519_scalar_mult () = verum_runtime_x25519_scalar_mult ()
```

Açık bir hedefi `realize=` ile birleştirebilirsiniz:

```verum
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }
```

### 4.4 Birden çok hedef, tek bağlama {#4-4-multiple-targets-one-binding}

Tek bir `realize` bağlamasını hedef ailelerine dağıtmak için
`@extract` işaretçilerini üst üste ekleyin:

```verum
@extract(ocaml, realize = "verum_runtime_blake3")
@extract(lean,  realize = "Verum.Runtime.blake3")
@extract(coq,   realize = "blake3_extern")
public fn blake3(input: List<Byte>) -> [Byte; 32] { ... }
```

## 5. CLI iş akışı — `verum extract` {#5-cli-workflow}

```text
verum extract [<file.vr>] [--output <dir>]
```

| Argüman | Anlamı |
|---------|--------|
| (argümansız) | bildirim dizini altındaki her `.vr` dosyasını tarar |
| `<file.vr>` | yalnızca adlandırılmış dosyayı tarar |
| `--output <dir>` | `<dir>/` içine yazar (varsayılan `extracted/`) |

Çıkış kodları:

- `0` — tamamlandı (hiç işaretçi bulunmasa bile; bu durumda
  `info: no @extract markers found` iletisini alırsınız).
- sıfır dışı — G/Ç hatası, ayrıştırma hatası veya sert CLI argüman hatası.

CLI artımlı derleme dostudur: değişmemiş bir kaynak üzerinde yeniden
çalıştırmak bayt düzeyinde özdeş çıktı üretir (hem dosya taraması hem de
üretilen iskele için belirlenimci sıralama). Bunu normal bir `make` tarzı
bağımlılık olarak derleme grafiğinize bağlayabilirsiniz.

## 6. Denetim izi ve güvenilir sınır {#6-audit-trail-and-trusted-boundary}

Üretilen her dosya şunları adlandıran bir üstbilgi taşır:

1. Çıkarım türü (`@extract` / `@extract_witness` / `@extract_contract`).
2. Hedef.
3. Bildirimin geldiği kaynak `.vr` dosyası.
4. Bir `realize=` bağlamasının etkin olup olmadığı ve bağlanan yerel
   işlevin adı.
5. Gövde indirgemesinin başarılı olup olmadığı veya meta veri-yorum
   iskelesine düşüp düşmediği.

Bu beş satır kararlı, makine tarafından okunabilir ve alt akış
denetçileri tarafından `grep` ile aranabilir olacak şekilde tasarlanmıştır:

```text
$ grep -r "Realize binding:" extracted/
extracted/x25519_scalar_mult.ml: (* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
extracted/blake3.lean:           -- Realize binding: delegates to native `Verum.Runtime.blake3`.
```

`Realize` bağlamaları güvenilir sınırın parçasıdır — doğrulayıcı yerel
uygulamayı değil *yüzeyi* kanıtlamıştır. Bunları tedarik zinciri
denetiminizde açıkça takip edin.

## 7. Karşılaştırma — extract ve export {#7-comparison-extract-vs-export}

| Eksen | `verum extract` | `verum export` |
|-------|-----------------|----------------|
| Çıktı | çalıştırılabilir kod / iskeleler | sürümlü türlendirilmiş IR (`typed-ir`) veya OWL 2 İşlevsel Sözdizim ontolojisi (`owl2-fs`) |
| Varsayılan hedef | Verum (yeniden denetlenebilir) | yok (`--to` geçilmelidir) |
| Desteklenen hedefler | `verum` / `ocaml` / `lean` / `coq` | `typed-ir` / `owl2-fs` (dış kanıt yardımcısı biçimleri `dedukti`, `coq`, `lean`, `agda`, `metamath` yazmadan önce çıkış kodu `106` ile reddedilir) |
| Bildirim başına sürücü | `@extract*` türlenmiş öznitelikler | tek denetlenmiş dosya (`typed-ir`) veya proje `@owl2_*` öznitelikleri (`owl2-fs`) |
| Varsayılan çıktı yolu | `extracted/<decl>.<ext>` | `<source>.vtir` (`typed-ir`) veya `certificates/owl2-fs/export.ofn` (`owl2-fs`) |
| `realize=` desteği | evet | hayır |

Doğrulanmış bildirimlerden türetilen **çalıştırılabilir kod** istediğinizde
`verum extract` kullanın. Türlendirilmiş AST veya OWL 2 ontoloji yapıtları
için `verum export --to typed-ir` veya `--to owl2-fs` kullanın; denetlenmiş
yerel kanıt sertifikaları (`verum-native/1` / `.vproof`) için
[Kanıt dışa aktarımı](./proof-export.md) ve
[Yerel kanıt yeniden oynatma](../tooling/native-proof-replay.md)
sayfalarına bakın.

## 8. Yaygın örüntüler ve reçeteler {#8-common-patterns-and-recipes}

### 8.1 Çok hedefli çıkarım {#8-1-multi-target-extraction}

`@extract` işaretçilerini üst üste koyarak aynı doğrulanmış tanımı
birden çok hedef dile aktarın:

```verum
@extract(verum)
@extract(coq)
@extract(lean)
public fn safe_div(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

CI ardışık düzeni:

```bash
verum extract --output build/extracted
coqc build/extracted/safe_div.v
lake build build/extracted/safe_div.lean
verum check build/extracted/safe_div.vr
```

### 8.2 İyileştirme koruyucu FFI dışa aktarımı {#8-2-refinement-preserving-ffi-export}

Tüketici doğrulayıcıyı çalıştıramadığında iyileştirmenin çalışma zamanı
denetimine dönüşmesi için `@extract_contract` kullanın:

```verum
@extract_contract(ocaml)
public fn rope_index(
    r: Rope,
    i: Int { 0 <= self && self < r.len() }
) -> Char { r.char_at(i) }
```

OCaml dosyası çalışma zamanında sınırı doğrular — daha az türlenmiş
bir ortamdan gelen çağrılar tanımsız davranış yerine temiz bir panik
alır.

### 8.3 Doğrulanmış belirtim, elle ayarlanmış uygulama {#8-3-verified-spec-hand-tuned-implementation}

Kanıtla denetlenmiş imzayı kaybetmeden doğrulanmış bir yüzeyi elle
ayarlanmış bir yordama sabitleyin:

```verum
@extract(realize = "blake3_simd")
public fn blake3(input: List<Byte>) -> [Byte; 32] {
    // Verum gövdesi son koşulu kanıtlar; realize bağlaması
    // çalışma zamanı çağrılarını SIMD ilkeline yönlendirir.
    ...
}
```

### 8.4 Seçici çıkarım {#8-4-selective-extraction}

Yalnızca tek bir dosyayı tarayın:

```bash
verum extract src/crypto/spec.vr --output build/crypto-extracted
```

Tam proje taramasının gereksiz olduğu sıkı iç CI döngüleri için
kullanışlıdır.

## 9. Yaygın tuzaklar {#9-common-pitfalls}

- **İndirgeyici geri çekilmesi başarısızlık değildir.** OCaml/Lean/Coq
  çıktısındaki bir meta veri-yorum iskelesi, yapının kısmi kapsama alt
  kümesinden çıktığı anlamına gelir; doğrulanmış Verum kaynağı yorumda
  korunur. Ya elle çevirin ya da Verum hedefine bağlı kalın.
- **`realize=` gövde indirgemesini tamamen atlar.** `realize="..."`
  ayarlarsanız gövde koşulsuz olarak devretme sarmalayıcısıyla
  değiştirilir — indirgeyiciye hiç başvurulmaz. Bunu yalnızca bağlamayı
  açıkça *istediğinizde* kullanın.
- **Hedef sözdizimi birebir Verum değil, hedefe özgü deyimseldir.**
  `Eq`, OCaml'da `=`, Lean'da `==` (Decidable çalışma zamanı eşitliği),
  Coq'ta `=?` (mathcomp Bool eşitliği) olarak indirgenir. Belirli bir
  yüzeye güvenmeden önce §3.1'deki kapsama tablosunu okuyun.
- **Düzenlenmiş tanımlayıcılar.** OCaml çıktısı `plus.comm` adını
  `plus_comm` olarak düzenler. Çıkarılan ada harici Coq/Lean'dan
  başvuruyorsanız düzenlenmiş biçimi kullanın.
- **Match korumaları (guards) geri çevrilir.** `when` korumalı bir
  `match` kolu indirgeyiciden `None` döndürür (zarif geri dönüş).
  Kısmi indirgeyicinin işleyebilmesi için gövde içinde iç içe `if`
  olarak yeniden yapılandırın.

## 10. Ayrıca bkz. {#10-see-also}

- **[Başvuru → Öznitelik kayıt defteri](/tr/docs/reference/attribute-registry#program-extraction)** — tam öznitelik tablosu.
- **[Başvuru → CLI komutları](/tr/docs/reference/cli-commands#verum-extract-file-output-dir)** — bayrak başvurusu.
- **[Doğrulama → Kanıt dışa aktarma](/tr/docs/verification/proof-export)** — (program içeriği yerine) *kanıt sertifikalarını* dışa aktarma.
- **[Doğrulama → CLI iş akışı](/tr/docs/verification/cli-workflow)** — tam doğrulama CLI yüzeyi.
- **[Dil → öznitelikler](/tr/docs/language/attributes)** — öznitelikler için kullanım düzeyi kılavuzu.
