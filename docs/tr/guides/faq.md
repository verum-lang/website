---
sidebar_position: 1
title: "SSS"
description: "Kurulumdan önce sorduğunuz soruların yanıtları."
locale: "tr"
canonicalId: "guides/faq"
canonicalSha256: "6693dc85d640b143"
slug: "/tr/docs/guides/faq"
---

# Sıkça Sorulan Sorular {#frequently-asked-questions}

## Hızlı Başlangıç {#quick-start}

Bir iyileştirme türünü (`MetricValue`), anlamsal koleksiyonları (`List<T>`)
ve varsayılan Katman 0 ödünç alınmış referansları (`&List<MetricValue>`)
minimal ve çalıştırılabilir bir örnekte birleştirin:

```verum
type MetricValue is Int { self >= 0 };

fn total_cost(items: &List<MetricValue>) -> Int {
    let mut sum = 0;
    for item in items {
        sum += *item;
    }
    sum
}

fn main() {
    let items: List<MetricValue> = List.from([10, 20, 12]);
    assert_eq(total_cost(&items), 42);
    print(f"faq ok: total={total_cost(&items)}");
}
```

## Dil {#language}

### Mevcut kararlılık durumu nedir? {#what-is-the-current-stability}

Belgelenen çekirdek özellik kümesi uygulanmıştır ve uyumluluk paketi
tarafından sınanmaktadır: iyileştirme türleri, bağımlı türler, kübik
HoTT, SMT doğrulaması, VBC (Verum bayt kodu) yorumlayıcısı ve LLVM AOT
tek bir `verum` ikili dosyasında sunulur. Daha yeni özellikler (kübik
normalleştirme, MLIR GPU) çevresinde hâlâ pürüzler bulunmaktadır. Erken
benimseyen pürüzleri bekleyin.

### Ne kadar hızlı? {#how-fast-is-it}

LLVM-AOT derlemeleri **yerel C eşitlik çıtasını (1×)** korur — eşitliğin
altında çalışan bir iş yükü kabul edilecek bir aralık olarak değil,
kapatılması gereken bir hata olarak ele alınır.
[CBGR referans modeli](/tr/docs/language/cbgr), yükseltilmemiş Katman 0
referans çözmeleri için **< 15 ns** tasarım hedefi taşır — çoğu kodda
görünmezdir ve kaçış analizinin referansları `&checked T`’ye yükselttiği
durumlarda tamamen ortadan kalkar (`0 ns`).

### Gömülü / çıplak donanım (bare-metal) işler için kullanabilir miyim? {#can-i-use-it-for-embedded-bare-metal-work}

Evet. Standart kütüphane bağımsız (freestanding) ve en küçük hedefleri
`@cfg(runtime = "embedded")` (yalnızca yığın, heap yok) ve
`@cfg(runtime = "none")` (çalışma zamansız, `core/sys/no_runtime.vr`)
ile ayırır; `verum.toml` içinde `[runtime]`, bir `runtime = "..."` dizgesi
almak yerine çalışma zamanı davranışını (`cbgr_mode`, `async_scheduler`,
`heap_policy` vb.) yapılandırır — kesin profil matrisi ve geçerli CLI
seçici sınırlamaları için
[Çalışma zamanı katmanları ve profilleri](/tr/docs/architecture/runtime-tiers#axis-3-runtime-profiles)
sayfasına bakın. Üretilen AOT programları Linux/FreeBSD’de doğrudan
sistem çağrıları, macOS’ta libSystem, Windows’ta kernel32/ntdll ve
gömülü hedefler için çıplak donanım olanakları gerektirir. Yerel
uygulama boşlukları devam etmektedir; bağımsız dağıtım için bir çıktıya
güvenmeden önce
[AOT libc’siz durum](/tr/docs/architecture/no-libc-architecture)
sayfasına başvurun. Ana bilgisayar CLI’si ve yorumlayıcısı ayrı bir temiz
işletim sistemi uyumluluk gereksinimine sahiptir ve libc kullanabilir.

### Çöp toplayıcısı (garbage collection) var mı? {#does-it-have-garbage-collection}

Hayır. Bellek modeli CBGR (yetki tabanlı nesil referansları) sistemidir:
tekil sahiplik (`Heap<T>`), atomik başvuru sayımlı paylaşım (`Shared<T>`)
ve referans çözmede denetlenen bir nesil sayacı taşıyan ödünç alınmış
referanslar (`&T`, `< 15 ns` tasarım hedefi veya kaçış analizi tarafından
yükseltildiğinde `0 ns`). Çöp toplayıcı duraklaması yoktur.

### Eşzamansızlık (async) durumu nedir? {#what-about-async}

Birinci sınıf destektir: `async fn`, `.await`, iş çalan (work-stealing)
yürütücü, eşzamansız kanallar, yayın (broadcast) ve semaforlar, `nursery`
üzerinden yapılandırılmış eşzamanlılık ve anahtar sözcük ifadesi olarak
`select` (`core.sync` içindeki eşzamanlı `Mutex` ve `RwLock` ile birlikte).
Bkz. [async](/tr/docs/stdlib/async).

### Windows / macOS / Linux üzerinde çalışıyor mu? {#does-it-work-on-windows-macos-linux}

Üçünde de, ayrıca WASM, gömülü ve çalışma zamansız (no-runtime)
hedeflerde çalışır. iOS ve Android hedefleri henüz desteklenmemektedir.

---

## Doğrulama {#verification}

### Bu bir teorem kanıtlayıcı mı? {#is-this-a-theorem-prover}

Teorem kanıtlayıcı düzeyinde kanıtlar *yapabilmektedir* (bkz.
[kanıtlar](/tr/docs/verification/proofs)), ancak bunu kullanmak zorunda
değilsiniz. Kodların çoğu [iyileştirme türleri](/tr/docs/language/refinement-types) +
`@verify(formal)` kullanır; bu da "teorem kanıtlama" gibi değil, "çok
güçlü tür denetimi" gibi hissedilir.

### Her şeyi kanıtlamak zorunda mıyım? {#do-i-have-to-prove-everything}

Hayır. Doğrulama bir [yelpazedir](/tr/docs/foundations/gradual-verification).
`application` ve `systems` profilleri varsayılan olarak `runtime` kullanır
(`research` profili ise `dev`/`test` içinde `formal`, `release` içinde
`certified` varsayar ve `[verify].default_strategy` varsayılan olarak
`"formal"` değerindedir). Yalnızca önemli olduğu yerlerde
`@verify(static)`, `@verify(formal)` veya daha güçlü düzeyleri seçersiniz.

### Hangi SMT çözücüyü kullanıyor? {#which-smt-solver-does-it-use}

Dil katmanı arka uçtan bağımsızdır. Araç zinciri, yetenek yönlendiricisinin
arkasında çözücü bağdaştırıcıları paketler — farklı kuramlar (metinler,
doğrusal olmayan aritmetik, SyGuS, sonlu model bulmaya karşılık LIA /
bit vektörleri / diziler) farklı bağdaştırıcılara yönlendirilir;
`@verify(thorough)` bunlar arasında çapraz doğrulama yapar.
Bkz. [SMT yönlendirmesi](/tr/docs/verification/smt-routing).

### Çözücü zaman aşımına uğradığında ne olur? {#what-happens-when-the-solver-times-out}

Yükümlülük başına varsayılan süre 10 sn’dir (`solver_timeout_ms = 10000`).
Zaman aşımında yedekleme mekanizması farklı bir çözücüyle yeniden dener.
`verum.toml [verify]` içinde `solver_timeout_ms` ve adlandırılmış
`[verify.profiles.<name>]` profilleriyle yapılandırılabilir
(`--verify-profile <name>` ile seçilir; `[verify.modules.*]` bölümünün
ileriye dönük olarak ayrıştırıldığını ve henüz yönlendirmeye (dispatch)
bağlanmadığını unutmayın).

### Harici bir kütüphanenin kanıtlarını yeniden doğrulamadan denetleyebilir miyim? {#can-i-check-proofs-of-an-external-library-without-re-verifying}

Evet — kanıt taşıyan kod (proof-carrying code). Bir VBC arşivi
yükümlülükleri için `ProofCertificate`’ler gömer; bir tüketici, tam
derleyiciyi çalıştırmadan paketi çevrimdışı doğrular. Bkz.
[kanıt → PCC](/tr/docs/stdlib/proof#proof-carrying-code-pcc-vr).

---

## Türler {#types}

### İyileştirme türlerinin gerçekten sıfır çalışma zamanı maliyeti mi var? {#do-refinement-types-really-have-zero-runtime-cost}

Evet. Her iyileştirme tür denetiminin ardından silinir. Değer çalışma
zamanında yalnızca bir `Int`’tir (veya temel tür her neyse odur).

### Bunları alan modellemesi için kullanabilir miyim? {#can-i-use-them-for-domain-modelling}

Başlıca kullanım amacı budur:

```verum
type Port        is Int     { 1 <= self && self <= 65535 };
type AsciiToken  is Text    { self.len() > 0 && self.is_ascii() };
type NonEmpty<T> is List<T> { self.len() > 0 };
```

E-posta adresleri gibi tam düzenli ifade biçimleri için sınırda
`core.text.regex.Regex.new` ile doğrulayın ve sonucu bir yeni tür
(newtype) içine sarın. Bkz. [iyileştirme örüntüleri](/tr/docs/cookbook/refinements).

### `List<T>` ile `Vec<T>` arasındaki fark nedir? {#what-s-the-difference-between-list-and-vec}

`Vec` yoktur. [Anlamsal dürüstlük](/tr/docs/foundations/semantic-honesty):
türler bellek yerleşimini değil anlamı tanımlar. `List<T>`, sıralı
koleksiyon anlamıdır. Varsayılan uygulama bitişik, büyüyebilir bir
arabellektir; yarınki farklı olabilir — kaynak kod değişikliği olmadan.

### Yine de güvensiz alt düzey işler yapabilir miyim? {#can-i-still-do-unsafe-low-level-stuff}

Evet: `&unsafe T`, `*const T`, `*mut T`, `*volatile T`, `unsafe fn`,
`extern "C"` blokları. FFI, bellek eşlemeli G/Ç, ayırıcı uygulamaları ve
`core.mem` içindeki ilkeller için kullanılır.

---

## Araçlar {#tooling}

### IDE desteği? {#ide-support}

Tam LSP 3.17. VS Code eklentisi ([Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode)), Neovim yapılandırması,
Emacs `lsp-mode` yapılandırması [Kurulum](/tr/docs/getting-started/installation)
sayfasındadır. Özellikler: karşı örneklerle gerçek zamanlı tanılamalar,
tamamlama, satır içi tür ipuçları, CBGR referans katmanı ipuçları,
iyileştirme ipuçları, hızlı düzeltmeler.

### Hata ayıklayıcı? {#debugger}

`verum dap`, Debug Adapter Protocol’ü uygular. DAP uyumlu herhangi bir
ön uçla (VS Code, nvim-dap, IntelliJ) çalışır.

### Paket kayıt defteri? {#package-registry}

`verum package publish`, `search` ve `install` komutları projenin
`[registry].index` URL’sini kullanır. Kayıt defteri hizmeti ve eksiksiz
yayından derlemeye iş akışı geliştirme aşamasındadır. Kaynak yayını
sürümlendirilmiş kayıt defteri bağımlılıklarını kabul eder; yerel ve Git
bağımlılıkları yayımlamadan önce açıkça değiştirilmelidir. CLI bildirim
dosyası IPFS bağımlılık alanlarını reddeder. Desteklenen komutlar ve
sınırlamalar için bkz. [Cog paketleri](/tr/docs/tooling/cog-packages).

### C’ye çağrı yapan tek bir ikili dosya yazabilir miyim? {#can-i-write-one-binary-that-calls-out-to-c}

Evet. Sınır sözleşmesiyle (ön koşullar, bellek etkileri, iş parçacığı
güvenliği, sahiplik aktarımı, hata protokolü) birlikte `extern "C"` bloğu.
Bkz. [FFI](/tr/docs/language/ffi).

### `cargo add` nerede? {#where-s-cargo-add}

`verum deps add <dep>`. Tüm araç zinciri komutları için bkz.
[CLI başvurusu](/tr/docs/reference/cli-commands).

---

## Öğrenme {#learning}

### Nereden başlamalıyım? {#where-do-i-start}

1. [Kurulum](/tr/docs/getting-started/installation) (`curl ... | sh`).
2. [Merhaba, Dünya](/tr/docs/getting-started/hello-world) (5 dakika).
3. [Dil turu](/tr/docs/getting-started/tour) (10 dakika).
4. Görevinize benzeyen bir [el kitabı tarifi](/tr/docs/cookbook) seçin.
5. *Neden* sorusunu anlamak istediğinizde
   [felsefe](/tr/docs/foundations/principles) bölümünü okuyun.

### Rust / TypeScript / Go biliyorum. Hızlı başvuru tablosu nerede? {#i-know-rust-typescript-go-where-s-the-quick-reference-table}

- [Rust’tan Geçiş](/tr/docs/migrating/from-rust)
- [TypeScript’ten Geçiş](/tr/docs/migrating/from-typescript)
- [Go’dan Geçiş](/tr/docs/migrating/from-go)

### İleri düzey özellikler için önerilen çalışma sırası nedir? {#what-s-the-recommended-study-order-for-the-advanced-features}

1. **İyileştirme türleri** — her yerde kullanılır; buradan başlayın.
2. **Bağlam sistemi** — `using [...]` genel değişkenlerin yerini alır.
3. **Yapılandırılmış eşzamanlılık** — `nursery`, `select`.
4. **Üç katmanlı referanslar** — CBGR ilk başta görünmezdir; performans
   önemli olduğunda `&checked T`’ye yükseltin.
5. **`@verify(formal)`** — kritik bir işlevi işaretleyin; çözücünün
   size ne söylediğine bakın.
6. **Bağımlı türler / kübik** — somut bir nedeniniz olduğunda bunlara
   başvurun.

---

## Tasarım {#design}

### Neden `null` yok? {#why-no-null}

Çünkü varsayılan olarak boş olabilirlik (nullable-by-default) milyar
dolarlık hatalara yol açar. `Maybe<T>`, yokluğu derleyicinin ele almanızı
zorunlu kıldığı açık bir duruma dönüştürür.

### Neden üç referans katmanı var? {#why-three-reference-tiers}

Çünkü tek bir katman ya denetimi her zaman öder (`< 15 ns` tasarım
hedefi — küçük, ama sıcak bir döngüde ücretsiz değil) ya da her zaman
sıfır öder (varsayılan için fazla güvensiz). Kaçış analizi (escape analysis),
güvenli olduğu kanıtlanabildiğinde `&T`’yi otomatik olarak
`&checked T`’ye yükseltir; ergonomiyi siz korursunuz, işi derleyici
yapar.

### Makrolar için neden `!` değil `@`? {#why-not-for-macros}

`!` işareti mantıksal DEĞİL ve never türü için ayrıldığından Verum,
derleme zamanı yapıları (`@derive`, `@cfg`, `@verify` ve `@sql_query`
gibi kullanıcı tanımlı makrolar) için tekdüze biçimde `@` ön ekini
kullanır; `print(...)` ve `assert(...)` gibi yerleşik işlemler ise
olağan işlevlerdir ve `f"..."` bir biçim değişmezidir.

### Paket yöneticisine neden `cog` adı verildi? {#why-name-the-package-manager-cog}

Çünkü "package" aşırı yüklenmiş bir terimdir, "crate" alınmıştır ve
bir **cog** (dişli), daha büyük bir makineyi sürmek için diğerleriyle
kenetlenen bir parçadır. Bu metafor yerini hak etti.

### Neden Latince? {#why-latin}

*Verum* "hakikat" anlamına gelir. Dil, program hakikatlerini mekanik
olarak denetlenebilir kılmak üzerine kuruludur. Ve bulabildiğimiz en
kısa ayırt edici addı.

---

## Ayrıca bakınız {#see-also}

- **[Sorun giderme](/tr/docs/guides/troubleshooting)** — işler ters
  gittiğinde.
- **[En iyi uygulamalar](/tr/docs/guides/best-practices)** — deneyimli
  kullanıcıların kodu nasıl yapılandırdığı.
- **[Felsefe](/tr/docs/foundations/principles)** — tasarım gerekçesi.
