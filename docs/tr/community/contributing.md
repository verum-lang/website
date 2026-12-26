---
sidebar_position: 1
title: Katkıda Bulunma
description: Değişiklik önerme, hata kaydı açma ve çekme isteği gönderme rehberi.
locale: "tr"
canonicalId: "community/contributing"
canonicalSha256: "3b6f45d07563e925"
slug: "/tr/docs/community/contributing"
---

# Verum'a Katkıda Bulunma {#contributing-to-verum}

Yardım etmek istediğiniz için teşekkürler. Verum projesi; belgelendirme
düzeltmeleri, hata bildirimleri, uyumluluk testleri, derleyici ve standart
kütüphane uygulamaları ile araştırma prototipleri dahil her ölçekteki
katkıyla büyür.

## Nereden başlamalı {#where-to-start}

### Verum kullanırken bir hata bulduysanız {#using-verum-and-found-a-bug}

Proje deposunda aşağıdakileri içeren bir hata kaydı (issue) açın:

- `verum --version` çıktısı.
- En küçük yeniden üretici örnek (mümkünse 20 satırın altında).
- Beklediğiniz sonuç ile gerçekleşen durum.
- Derleme komutu, işletim sistemi, CPU mimarisi.

**Derleyicinin kendisi çöktüyse (panic veya `segmentation fault`),**
araç zinciri `~/.verum/crashes/` altında yapılandırılmış bir raporu
zaten yazmıştır. Şu komutla ekleyin:

```bash
verum diagnose bundle --scrub-paths     # paylaşmaya uygun tar.gz
# veya `gh` CLI yapılandırılmışsa:
verum diagnose submit --dry-run         # önizleme yapın, ardından --dry-run bayrağını kaldırın
```

Rapor; derleyicinin içinde bulunduğu aşamayı, bir geri izlemeyi (backtrace),
tam komutu ve filtrelenmiş bir ortam bilgisini içerir (gizli anahtar görünümlü
ortam değişkenleri otomatik olarak sansürlenir; `--scrub-paths` ayrıca `$HOME`
değerini `~` ile, kullanıcı adını da `<user>` ile değiştirir). Tam iş akışı
için **[Araçlar → Çökme tanılama](/tr/docs/tooling/diagnostics)** sayfasına
bakın.

### Bir özellik önermek istiyorsanız {#want-to-suggest-a-feature}

Küçük eklemeler: kullanım senaryosunu açıklayan bir hata kaydı açın.

Dil yüzeyine, tür sistemine, doğrulama modeline veya standart kütüphane
ABI'sine dokunan her şey için: gerekçeyi, dilbilgisi etkisini, tür sistemi
kurallarını ve alternatifleri açıklayan bir tasarım kaydı veya çekme isteği
olarak önce **bir RFC önerin**.

RFC'ler birleştirilmeden önce **iki haftalık bir yorum süresinden** geçer.
Daha büyük öneriler (tür sistemi değişiklikleri, doğrulama modeli) daha
uzun sürebilir.

### Bir şey geliştirmek istiyorsanız {#want-to-implement-something}

1. Aktif çalışmalar için **[hata takipçisini](https://github.com/verum-lang/verum/issues)** kontrol edin ve öncelikleri bakımcılarla görüşün.
2. Başlamadan önce **bir hata kaydında görevi üstlenin** — mükerrer çalışmayı önler.
3. **Erken aşamada taslak PR açın** — başlığa "WIP" ekleyin, ilk çalışmayı
   gönderin ve ince ayar yapmadan önce geri bildirim alın.
4. Önemsiz olmayan her değişiklik için **testler + belgelendirme** zorunludur.

## Geliştirme ortamı kurulumu {#development-setup}

Ön koşullar:

- **Rust araç zinciri**: `rust-toolchain.toml` ile sabitlenmiştir (Rust 2024 sürümü; `cargo` çalıştırdığınızda `rustup` sabitlenmiş nightly kanalını otomatik olarak kurar).
- **LLVM 23.1.8**: `./llvm/build.sh` aracılığıyla yerel olarak `llvm/install/` altında derlenir (`verum_llvm_sys` ve `verum_codegen` buna bağlanır).
- Varsayılan derleme, `vendor/z3` içinden Z3 5.5.0 derler. İsteğe bağlı cvc5 arka ucu cvc5 1.5.0 kullanır.
- **Ana işletim sistemi**: macOS veya Linux doğal olarak; Windows ise MSVC veya WSL2 üzerinden desteklenir.

```bash
git clone https://github.com/verum-lang/verum.git
cd verum
git submodule update --init --depth 1 -- vendor/z3
# İsteğe bağlı: cvc5 arka ucu üzerinde çalışıyorsanız alt modülünü de başlatın:
# git submodule update --init --depth 1 -- crates/cvc5-sys/cvc
./llvm/build.sh                  # llvm/install/ altında yerel LLVM 23.1.8 derler
cargo build --release -p verum_cli
./target/release/verum --version
```

LLVM kaynak kodlarını, derleme dosyalarını ve kurulumu deponun dışında tutmak
için derlemeyi çalıştırmadan önce `VERUM_LLVM_BUILD_ROOT` değişkenini mutlak
bir dizin yoluna ayarlayın. SDK sürümünü değiştirirken yeni bir dizin kullanın.

### Derleyici üzerinde çalışma {#working-on-the-compiler}

```bash
cargo build --workspace
cargo test --workspace --lib --bins
cargo test -p verum_compiler
cargo bench -p verum_compiler --bench compilation_regression
```

Çekirdek sandıklar (crate) şunları içerir: `verum_common`, `verum_lexer`,
`verum_fast_parser`, `verum_parser`, `verum_ast`, `verum_types`, `verum_cbgr`,
`verum_smt`, `verum_kernel`, `verum_vbc`, `verum_codegen`,
`verum_verification`, `verum_modules`, `verum_compiler`, `verum_cli`,
`verum_lsp`, `verum_dap` ve `verum_workbench`.

Tam çalışma alanı haritası ve her sandığın sorumlulukları için
[Mimari → Sandık haritası](/tr/docs/architecture/crate-map) sayfasına bakın.

### Standart kütüphane ve uyumluluk paketi üzerinde çalışma {#working-on-the-stdlib-and-conformance-suite}

Standart kütüphane kaynakları `core/` altında, uyumluluk paketleri ise
`core-tests/` ve `vcs/specs/` altında yer alır:

```bash
# Derleyici test paketinden core/ standart kütüphane sözleşmelerini doğrulayın
cargo test -p verum_compiler --test core_stdlib_validation_test

# Verum Uyumluluk Paketini (VCS) çalıştırın
cd vcs
make test-l0 test-l1
```

### Belgelendirme sitesi üzerinde çalışma {#working-on-the-docs-site}

Herkese açık belgeler ayrı `website` deposunda yer alır ve Node 24 ile
`pnpm` kullanılarak **Omnitron Lumen** ve **Prism** ile derlenir:

```bash
cd website
pnpm install --frozen-lockfile
pnpm start           # Canlı yeniden yüklemeli Lumen geliştirme sunucusu
pnpm check           # Lumen derlem, çeviri ve uyumluluk kapıları
pnpm build           # Tam doğrulanmış üretim derlemesi
```

Kayıt defteri kurulumu ve sürüm doğrulama kapıları için `website`
deposundaki `README.md` dosyasına bakın.

## Kod standartları {#code-standards}

### Rust (derleyici kodu) {#rust-compiler-code}

- **Biçimlendirme**: commit etmeden önce `cargo fmt --all`.
- **Uyarılar ve lint'ler**: `RUSTFLAGS="-D warnings" cargo build --workspace --locked`
  ve `cargo clippy --workspace --all-targets` temiz kalmalıdır.
- **Testler**: testleri `tests/` içine yerleştirin (satır içi `#[cfg(test)]` blokları değil).
  Her yeni `pub fn` bir rustdoc yorumu gerektirir.
- **Anlamsal türler**: Verum ile arayüz oluşturan sınırlarda ham Rust
  standart koleksiyonları yerine `verum_common::{List, Text, Map, Set, Maybe, Shared}` kullanın.
- **Sınırlı gezinim**: derin özyinelemeyi aşmak için yığın büyüten
  kütüphaneler veya artırılmış iş parçacığı yığın boyutları kullanmayın; açık
  sınırlı iş kuyrukları ve yapısal olarak sınırlı işlemler kullanın.
- **VBC içsel işlevleri**: dil ve standart kütüphane ilkel öğelerini,
  yorumlayıcıda ve yerel arka uçta doğrudan indirgenen VBC (Verum bayt kodu)
  içsel işlevleri olarak uygulayın — asla proje tarafından yazılmış C/C++
  ara katmanları üzerinden değil.
- **Panic politikası**: kütüphane sandıkları kullanıcı girdisi üzerinde
  panic **atmamalıdır** (`Result` yayın). İkili dosya sandıkları (`verum_cli`),
  kurtarılamaz sistem hatalarını açık bir mesajla bildirebilir.
- **Unsafe**: her `unsafe` bloğu, değişmezi gerekçelendiren bir
  `// SAFETY:` yorumu taşımalıdır.

### Verum (standart kütüphane + testler) {#verum-stdlib-tests}

- **Dilbilgisi**: `grammar/verum.ebnf` dosyasını harfiyen izleyin
  (`type Name is ...`, `implement`, `mount`, `Heap`, `List`, `Text`,
  `f"..."`, `@macro(...)`; Rust tarzı `!` makro sözdizimi yoktur).
- Commit etmeden önce **`verum fmt`**.
- **`verum lint --deny-warnings`** geçmelidir.
- Değişmezin taşıyıcı olduğu her yerde **iyileştirme türleri**.
- **Doğrulama ek açıklamaları**: proje profilleri varsayılan olarak
  `runtime` (`application` ve `systems`) ya da `formal` / `certified`
  (`research`) değerini alır ve `[verify].default_strategy` varsayılan
  olarak `"formal"` ayarlıdır; güvenlik açısından kritik standart
  kütüphane işlevlerine açıkça `@verify(formal)` (veya daha yüksek düzey)
  ekleyin.

### Commit mesajları {#commit-messages}

```
type(scope): <subject>

<body>

<footer>
```

Türler: `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`,
`chore`, `ci`. Örnek:

```
feat(verification): route synthesis obligations for @verify(synthesize)

Dispatch synthesis obligations to the synthesis-capable verification
adapter based on obligation classification instead of falling back to
the default refutation path.
```

### Çekme isteği akışı {#pull-request-flow}

1. Depoyu çatallayın (fork).
2. Bir dal oluşturun: `feat/short-description` veya `fix/short-description`.
3. Erken aşamada push'layın, taslak (draft) olarak işaretleyin.
4. İnceleme geri bildirimlerini ek commit'lerle ele alın; inceleyenlerin
   ilerleyişi görmesini sağlayın.
5. Uzun vadeli depo geçmişi için commit mesajlarını açık ve kendi başına
   anlaşılır tutun.

İnceleme sırasında PR dallarına **force-push yapmayın** — tartışma
bağlamını kaybettirir.

### İnceleme kontrol listesi {#review-checklist}

İnceleme istemeden önce:

- [ ] `cargo fmt --all -- --check` temiz.
- [ ] `RUSTFLAGS="-D warnings" cargo build --workspace --locked` temiz.
- [ ] `cargo clippy --workspace --all-targets` temiz.
- [ ] `cargo test --workspace --lib --bins` geçer.
- [ ] Dil veya standart kütüphane değişiklikleri için `cd vcs && make test-l0 test-l1` geçer.
- [ ] Commit mesajları biçime uygundur.
- [ ] Yeni davranışların testleri vardır.
- [ ] Herkese açık API değişiklikleri belgelenmiştir (rustdoc ve web sitesi belgeleri).

## Lisanslama {#licensing}

Verum açık kaynaklıdır (MIT / Apache-2.0 lisans koşulları için depodaki
`LICENSE` dosyasına ve çalışma alanı `Cargo.toml` dosyasına bakın). Bir
PR göndererek Developer Certificate of Origin ile uyumluluğu onaylar ve
katkınızı projenin lisansı altında lisanslamayı kabul edersiniz.

## İletişim {#communication}

- **GitHub**: hata kayıtları, çekme istekleri ve açık uçlu sorular için Discussions.
- **Zulip**: günlük teknik tartışmalar ve ofis saatleri için `verum-lang.zulipchat.com`.
- **Güvenlik**: güvenlik açıklarını herkese açık bir hata kaydı açmak yerine özel olarak `security@verum-lang.org` adresine bildirin.

## Geriye dönük uyumluluk {#backwards-compatibility}

### 1.0 öncesi {#before-1-0}

Verum henüz 1.0 öncesindedir. **Kırıcı değişiklikler meydana gelir.**
Bunları en aza indirmeye ve sürüm notlarında duyurmaya çalışıyoruz;
1.0 öncesi dönem için semver'e güvenilemez.

### 1.0 sonrası {#after-1-0}

Kararlı semver. `1.x`, en az bir ikincil (minor) sürüm boyunca kullanımdan
kaldırma (deprecation) yolu sunmadan `1.x-1` API sözleşmelerini bozmayacaktır.

## Çekirdek ekip karar süreci {#core-team-decision-process}

- Çekişmesiz değişiklikler için **tembel uzlaşı (lazy consensus)**. PR'ı 48 saat açık bırakın; itiraz yoksa → birleştirilir.
- Dil / standart kütüphane ABI değişiklikleri için çekirdek bakımcılar arasında **çoğunluk oyu**.
- Dilbilgisini, tür sistemini, doğrulama modelini veya VBC işlem kodu (opcode) kümesini değiştiren her şey için **RFC onayı** gereklidir.

## Beklentiler {#expectations}

- **İncelemelere yanıt verin**: değişiklik aktif inceleme altındaysa bir hafta içinde.
- **Açtığınız hata kayıtlarını takip edin**: çözüldükten sonra kayıtları gecikmeden kapatın; başka bir işe geçtiyseniz durumu güncelleyin.
- **Yeni katılanları sıcak karşılayın**: her Verum mühendisi bir zamanlar ilk kez katkıda bulunan biriydi.

## Takdir {#recognition}

Katkılar commit geçmişine ve sürüm notlarına kaydedilir. Önemli katkılar —
özellikle standart kütüphane modülleri veya doğrulama altyapısı üzerindeki
sürdürülebilir çabalar — sürüm blog yazılarında anılır.

## İlgili {#related}

- **[Davranış kuralları](/tr/docs/community/code-of-conduct)** — birbirimizi
  sorumlu tuttuğumuz standartlar.
- **[Mimari → sandık haritası](/tr/docs/architecture/crate-map)** — her
  sandığın ne yaptığı.
