---
sidebar_position: 4
title: Sorun giderme
description: "Yaygın hatalar ve çözüm yolları."
locale: "tr"
canonicalId: "guides/troubleshooting"
canonicalSha256: "3ae344cde9971f0e"
slug: "/tr/docs/guides/troubleshooting"
---

# Sorun giderme {#troubleshooting}

Yaygın hatalar için kısa çözüm reçeteleri. Belirli bir tanılama kodu
için `verum explain E####` komutunu çalıştırın (örneğin,
`verum explain E310` veya `verum explain E0601`).

## Hızlı başlangıç {#quick-start}

Derleyicinin hiçbir zaman `E0601` üretmemesi için `match` ifadelerini bir
toplam türünün her varyantını kapsayacak şekilde eksiksiz tutun:

```verum
type Mode is Fast | Safe | Strict;

fn timeout_ms(mode: Mode) -> Int {
    match mode {
        Mode.Fast => 50,
        Mode.Safe => 500,
        Mode.Strict => 5000,
    }
}

fn main() {
    assert_eq(timeout_ms(Mode.Fast), 50);
    assert_eq(timeout_ms(Mode.Safe), 500);
    assert_eq(timeout_ms(Mode.Strict), 5000);
    print(f"troubleshooting ok: strict={timeout_ms(Mode.Strict)}ms");
}
```

## Hızlı ön inceleme — belirtiden komuta {#symptom-to-command}

| Belirti | Çalıştırılacak ilk komut | Size ne söyler |
|---|---|---|
| Sözdizimi, `mount` veya tür hatası | `verum check` | Kod üretimi veya bağlama olmadan hızlı ön uç tanıları |
| Tanıdık olmayan hata kodu (`E####` / `W####`) | `verum explain E####` | Kural açıklaması, en küçük yineleyici örnek ve çözüm örüntüsü |
| İyileştirme / `requires` / `ensures` hatası | `verum verify` (veya `verum verify --dump-smt <DIR>`) | Somut çözücü karşı örneklerini yazdırır ve isteğe bağlı olarak `.smt2` sorgularını döker |
| `&checked T` kaçış hatası (`E310`) veya beklenmeyen CBGR denetimi | `verum analyze --escape` | Bir referansın neden Katman 0'da kaldığını gösteren kaçış analizi raporu |
| Derleyici çökmesi veya iç hata raporu | `verum diagnose show` | Yakalanan yerel çökme paketini ve iz sürme kırıntılarını inceler |
| Araç zinciri, bağlayıcı veya hedef ortam sorunu | `verum doctor` | Araç zinciri sağlığını, hedefleri ve ortam yollarını denetler |

## Derleme hataları {#build-errors}

### İyileştirme veya sözleşme ihlali {#refinement-or-contract-violation}

`verum verify` ihlal edilmiş bir sonsöz (postcondition) veya iyileştirme
yükümlülüğü tespit ettiğinde, rustc tarzı bir derleme hatası bloğu
yerine başarısız olan yükümlülüğü ve bir karşı örneği içeren işlev
başına bir doğrulama raporu yazdırır. Tanılama çıktısının yakalanmış
bir örneği için [araçlar → LSP](/tr/docs/tooling/lsp#diagnostics)
bölümüne bakın.

Bir çağrı noktasında önsözü (precondition) veya iyileştirme
yükümlülüğünü sağlamak için:
1. Çağırmadan önce değeri bir koruma (guard) ile daraltın
   (`if input != 0 { divide(10, input) }`), *veya*
2. İyileştirmeyi çağıranın parametresinde taşıyın
   (`input: Int { self != 0 }`).

### `[E310]: borrow conflict or &checked T may escape` {#e310-borrow-conflict-or-checked-t-may-escape}

Kaçış analizi (escape analysis), bir `&checked T` referansının hedefinin
yaşam süresi içinde kaldığını kanıtlayamadı (veya çakışan bir ödünç alma
ya da taşıma sonrası kullanım tespit etti). Ya:
1. Yönetilen bir `&T` referansı kullanın ve CBGR denetimini kabul edin
   (`W1009` uyarısı Katman 0'da tutulan referansları gösterir); *ya da*
2. Referansın hedefinin kanıtlanabilir şekilde yerel ve kaçmayan
   olması için çağrıyı yeniden yapılandırın.

### `[E0601]: non-exhaustive patterns` {#e0601-non-exhaustive-patterns}

Eksik eşleşme kollarını ekleyin. Derleyici, hangi örüntülerin `match`
ifadesi tarafından kapsanmadığını raporlar.

### `[E200]` / `[E203]: import or module not found` {#e200-e203-import-or-module-not-found}

Yanlış yazılmış `mount` yolu veya bağımlılık `verum.toml` içinde
bildirilmemiş. `verum check` komutunu çalıştırın — kod üretiminden önce
içe aktarmaları ve modül çözümlemesini doğrular.

### `error: linking with `cc` failed` {#error-linking-with-cc-failed}

Platformunuzda bir bağlayıcı (linker) eksik. Debian/Ubuntu üzerinde:
`apt install build-essential`; Arch üzerinde: `pacman -S base-devel`;
macOS üzerinde: `xcode-select --install`.

## Doğrulama sorunları {#verification-issues}

### "Doğrulama motoru zaman aşımına uğradı" {#the-verification-engine-timed-out}

`verum.toml` içinde `[verify].solver_timeout_ms` varsayılan olarak
`10_000` ms (10 sn) değerindedir; strateji çarpanları (`fast` 0.3×,
`thorough` 2×, `certified` 3×, `synthesize` 5×) uygulanır. CLI
üzerinde `verum verify --timeout` varsayılan olarak `120` saniyedir.
Zaman aşımlarının yaygın nedenleri:

- Sınırsız niceleyici: `forall x: Int. P(x)` → sınırlandırın —
  `forall x in 0..n. P(x)`.
- Yoğun doğrusal olmama durumu: `@verify(thorough)` düzeyine yükseltin
  veya birden fazla doğrulama stratejisi denemek için
  `verum verify --solver portfolio` çalıştırın.
- Bayat önbellek sonucu: `verum clean` çalıştırıp yeniden deneyin.

Proje bazında `verum.toml` içinde artırın:

```toml
[verify]
solver_timeout_ms = 30_000
```

### "Doğrulama arka uçları yükümlülük üzerinde anlaşamadı" {#verification-backends-disagreed-on-obligation}

Çift motorlu bir çapraz doğrulama çalıştırması (`@verify(reliable)` veya
`@verify(certified)`) iki bağımsız arka ucun anlaşamadığını tespit etti.
Sorunun incelenebilmesi için başarısız kaynağı doğrulama izi ve dökülen
sorgularla birlikte yakalayın:

```bash
VERUM_TRACE_PROOFS=1 verum verify file.vr --dump-smt ./smt-dump --solver-protocol
```

### "Yükümlülüğümün doğru olduğunu görebiliyorum ama otomatik doğrulama göremiyor" {#i-can-see-my-obligation-is-true-but-automated-verification-can-t}

Üç çözüm yolu:
1. **Saf bir yardımcı yüklem ekleyin**: doğrulayıcının parçayı yeniden
   türetmek yerine yeniden kullanabilmesi için temel özelliği adlandırın.
2. Bir kanıt bloğu içinde **`have` aracılığıyla ipucu verin**:
   `have h: x < y by auto;`.
3. **`@verify(proof)` düzeyine yükseltin** (ayrıca dışa aktarılabilir
   bir kanıt sertifikasına ihtiyacınız varsa `@verify(certified)`) ve
   taktik kanıtını açıkça yazın.

### "Yansıtılan bir işlev yansıtılamıyor — NotReflectable" {#cannot-reflect-a-reflected-function-notreflectable}

İşlev sağlamlık kapısını (saf + tam + kapalı) ihlal etti. Kontrol edin:
- Saf (Pure): G/Ç yok, mutasyon yok, bağlam yok.
- Tam (Total): her girdiyi kapsar. Özyinelemede bir `decreases` ölçüsü
  kullanın.
- Kapalı (Closed): ortamdan yakalanan serbest değişken yok.

Bkz. [iyileştirme yansıması → sınırlamalar](/tr/docs/verification/refinement-reflection).

## Çalışma zamanı sorunları {#runtime-issues}

### "UseAfterFreeError" {#useafterfreeerror}

CBGR, sarkan (dangling) bir referans veya geçersiz bir nesil/dönem
(generation/epoch) başlığı yakaladı. `UseAfterFreeError` şunları taşır:
- Hedef tür adı (`type_name`).
- Gözlemlenen `(actual_gen, actual_epoch)` çiftine (`actual`) karşılık
  beklenen nesil ve dönem (`expected_gen`, `expected_epoch`).
- Bir tanılama açıklaması (`description`).

Bu genellikle hedefinin yaşam süresini aşmış bir `&unsafe T`
referansına, bir tutamaç (handle) hâlâ canlıyken sıfırlanan bir arenaya
veya ayırmasından (allocation) uzun yaşayan bir referansa işaret eder.
Her `&unsafe` bloğunun `SAFETY` yorumunu gözden geçirin ve iddia
edilen değişmezin (invariant) sağlandığından emin olun.

### "stack overflow" {#stack-overflow}

Derin özyineleme. Ya:
- Açık bir iş listesi (worklist) ile yineleme olarak yeniden yazın.
- `verum.toml` içinde üretilen görev yığın boyutunu artırın:
  `[runtime] task_stack_size = 4_194_304` (0, OS varsayılanını kullanır).
- Karşılıklı özyinelemeli çağrı zincirleri için bir trambolin /
  süreklilik geçirme stili (continuation-passing style) kullanın.

### "attempt to panic during panic" {#attempt-to-panic-during-panic}

Süreç zaten geri sarılırken (unwinding) bir yıkıcı (`fn drop`) panik
attı. `drop` işlevini hatasız (infallible) yapın: hataları içinde
yutun veya günlüğe kaydedin, dışarı yaymayın.

### "nursery task panicked" {#nursery-task-panicked}

```verum
NurseryError.Panic(msg)
```

`on_error: cancel_all` ile kardeş görevler iptal edilir ve nursery
`NurseryError.Panic(msg)` döndürür. Panik kurtarılabilir ise
`recover { NurseryError.Panic(msg) => ... }` ile yakalayın; aksi halde
yayılmasına izin verin.

## Başarım sorunları {#performance-issues}

### "Sıcak döngüm yavaş" {#my-hot-loop-is-slow}

CBGR terfi oranlarını incelemek ve tekil referansların neden Katman
0'da kaldığını görmek için `verum analyze --escape` çalıştırın:

```text
  ! tight_loop (src/hot.vr)
    45 ref(s) at Tier 0
      - escapes via return/storage: 45

  Summary:
    Functions analyzed: 1
    Total references:   48
    Tier 1 (0ns):       3 (6.2%)
    Tier 0 (~1.5ns):    45
```

Düşük bir terfi oranı, `&T` referanslarının çoğunun çalışma zamanı
denetimi yaptığı anlamına gelir. Seçenekler:
1. Referansların kaçmayacağı şekilde yeniden düzenleyin — örneğin yerel
   bir koleksiyon veya dilim üzerinde yineleme yapın.
2. Açıkça `&checked T` isteyin; derleyici güvenliği neden
   kanıtlayamadığını raporlayacaktır.
3. Sıcak olduğu kanıtlanmış iç döngüler için `// SAFETY: ...`
   gerekçesiyle `&unsafe T` kullanın.

### "Derleme yavaş" {#build-is-slow}

```bash
verum build --timings
```

aşama bazında süreleri yazdırır. Olağan şüpheliler:
- Çok sayıda `@verify(formal)` işlev içeren büyük bir dosyada sözleşme
  ve iyileştirme doğrulaması: biçimsel doğrulamayı kritik işlevlerle
  sınırlayın veya `verum.toml` içinde adlandırılmış
  `[verify.profiles.<name>]` profilleri tanımlayıp
  `verum verify --verify-profile <name>` ile seçin.
- Büyük bir cog üzerinde AOT LLVM kod üretimi: `[profile.release]`
  altında `codegen_units` değerini artırın (daha fazla paralellik,
  birimler arası biraz daha az satır içi yerleştirme).

### "Release ikili dosyası çok büyük" {#release-binary-too-large}

`verum.toml` içinde release eniyileme ve LTO ayarlarını yapın:

```toml
[profile.release]
opt_level = 3
lto       = true

[optimization]
level    = 3
size_opt = true

[lto]
enabled = true
mode    = "full"

[build]
panic = "abort"
```

Derleme sırasında CLI bayraklarıyla sembolleri soyun (strip):

```bash
verum build --release --lto full --strip
```

`verum build --emit-vbc` ile VBC (Verum bayt kodu) dökümünü alın ve
aşırı büyümüş işlevler için üretilen `.vbc.txt` makine dili dökümünü
inceleyin (geniş makro açılımı yaygın bir nedendir).

## Araç zinciri sorunları {#toolchain-issues}

### Kurulumdan sonra "verum: command not found" {#verum-command-not-found-after-install}

Kurulum aracı ikili dosyayı `~/.verum/bin` dizinine yerleştirir. Bunu
`PATH` değişkenine ekleyin:

```bash
echo 'export PATH="$HOME/.verum/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### "verum.toml bulunamadı" {#verum-toml-not-found}

`verum build` komutunu bir proje dizininin dışından çalıştırıyorsunuz. Ya
proje dizinine `cd` ile geçin ya da proje yolunu (veya `.vr` dosyasını)
konumsal argüman olarak verin: `verum build path/to/project`.

### "LSP yanıt vermiyor" {#lsp-not-responding}

Düzenleyicinizde Verum Dil Sunucusu (Language Server) çıktı kanalını
inceleyin (örneğin VS Code'da Çıktı → Verum Language Server veya
Neovim'de `:LspLog`). Olağan nedenler:
- `PATH` üzerinde yanlış `verum` ikili dosyası; `verum --version` ile
  kontrol edin.
- `verum.toml` içermeyen çalışma alanı; LSP bir proje köküne ihtiyaç
  duyar.
- İlk açılışta büyük proje; başlangıç dizinlemesi onlarca saniye
  sürebilir.

### "`@verify(proof)` veya `@verify(certified)` bir kanıt terimi gerektirir" {#verify-proof-or-verify-certified-needs-a-proof-term}

Çekirdek tarafından denetlenen kanıt terimleri gerektiren stratejiler,
yükümlülükleri bir kanıt gövdesi olmadan çözülemeyen bildirimleri
reddeder. Teorem veya yardımcı teorem üzerinde `proof by auto;` ile
başlayın ve taktikler (`have`, `induction`, `rewrite`, `smt`) kullanarak
adım adım iyileştirin. Bkz. [doğrulama → kanıtlar](/tr/docs/verification/proofs).

## Paketleme sorunları {#packaging-issues}

### "Yayın arşivi sağlama toplamı uyuşmazlığı" {#publication-archive-checksum-mismatch}

İstemci, bir HTTP isteği göndermeden önce tam kaynak arşiv baytlarının
özetini (hash) alır ve sonucu yayın üst verilerindeki sağlama
toplamıyla karşılaştırır. Arşivi ve üst verilerini birlikte yeniden
oluşturun ve özetinin hesaplanması ile yüklenmesi arasında arşivin
değişmediğinden emin olun.

Kayıt defteri sürüm çakışması sunucudan gelen ayrı bir yanıttır. İstemci
denetimleri ve kayıt defteri entegrasyon sınırları için
[yayınlama](/tr/docs/tooling/cog-packages#publishing) bölümüne bakın.

### "Bağımlılık sürüm çakışması" {#dependency-version-conflict}

```text
error: conflicting versions
   serde = "1.4"  (required by cog-a)
   serde = "2.0"  (required by cog-b)
```

Cog'lar arasındaki `[dependencies]` içinde sürüm kısıtlarını hizalayın
(örneğin, `cog-a` cog'unu `2.0` uyumlu bir sürüme yükseltin veya uyumlu
bir `cog-b` sürümü seçin), ardından `verum deps update` ile `Verum.lock`
dosyasını yenileyin.

## Derleyici çökmeleri (panikler, SIGSEGV, …) {#compiler-crashes-panics-sigsegv}

`verum` çökerse — panik atarsa veya `[1] … segmentation fault` ile
sonlanırsa — araç zinciri ayrıntıları zaten yakalamıştır. Özel günlük
kaydıyla yeniden çalıştırmayın; yalnızca raporlayıcının az önce yazdığı
raporu okuyun.

### Raporu bulma {#locate-the-report}

```bash
verum diagnose list
```

Her satır rapor yolunu, türünü (`panic` veya ölümcül sinyal), mesajı,
derleme kimliğini ve derleme hattının *bilinen son aşamasını* gösterir.
Bu aşama genellikle çökmeyi sınıflandırmak için yeterlidir.

### En son raporu okuma {#read-the-most-recent-report}

```bash
verum diagnose show                       # tam insan tarafından okunabilir biçim
verum diagnose show --json                # yapılandırılmış biçim
verum diagnose show --scrub-paths         # herkese açık paylaşım için güvenli
```

Rapor şunları içerir:

- tam `verum …` komutu, cwd ve filtrelenmiş ortam değişkenleri;
- derleme kimliği (`verum` sürümü, git SHA, profil, hedef, `rustc`
  sürümü) — herkesin derlemeyi yeniden üretebilmesi için yeterlidir;
- başarısız olan aşamaya kadar inen bir iz yolu (ör.
  `compiler.phase.generate_native`, `compiler.phase.verify`);
- bir Rust geri izi (backtrace).

Geri iz yalnızca bozulmuş (mangled) LLVM sembolleri gösteriyorsa,
`release-debug-tables` profiliyle yeniden derleyip tekrar deneyin —
satır tabloları harici bir `.dSYM` / `.dwp` paketine yerleşir ve
raporlayıcı bunları otomatik olarak alır:

```bash
cargo build --profile release-debug-tables --bin verum
./target/release-debug-tables/verum build …     # çökmeyi yeniden üretin
verum diagnose show                              # file:line artık çözülür
```

### Sorun bildirimi açma {#file-an-issue}

```bash
verum diagnose bundle --scrub-paths              # eklenecek tar.gz
verum diagnose submit --dry-run                  # veya gh'nin yapmasına izin verin
```

`submit`, `gh` CLI aracılığıyla en son raporun özetiyle (yollar
temizlenmiş olarak) önceden doldurulmuş bir GitHub sorunu oluşturur. Tam
iş akışı için **[Araçlar → Çökme tanılaması](/tr/docs/tooling/diagnostics)**
bölümüne bakın.

## Daha fazla yardım alma {#getting-more-help}

- `verum explain E####` — bir tanılama kodunun ayrıntılı açıklaması.
- [Çökme tanılaması](/tr/docs/tooling/diagnostics) — raporlar, iz yolları,
  sinyal işleme.
- [Sözlük](/tr/docs/reference/glossary) — tanımlanmış tüm terimler.
- [SSS](/tr/docs/guides/faq) — yaygın kavramsal sorular.
- Proje deposundaki GitHub Discussions
- IRC / Matrix: libera.chat üzerinde #verum
