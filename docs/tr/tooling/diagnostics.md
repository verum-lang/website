---
sidebar_position: 8
title: Çökme tanılaması
description: "Verum araç zincirinin panikleri ve ölümcül sinyalleri nasıl yakaladığı ve ürettiği yapılandırılmış çökme raporlarının nasıl inceleneceği."
locale: "tr"
canonicalId: "tooling/diagnostics"
canonicalSha256: "7b05d54b226b97d9"
slug: "/tr/docs/tooling/diagnostics"
---

# Çökme tanılaması {#crash-diagnostics}

`verum` ikili dosyası, süreç başlangıcında bir çökme raporlayıcısı kurar. Her
panik ve her ölümcül sinyal (Unix'te `SIGSEGV`, `SIGBUS`, `SIGILL`, `SIGFPE`,
`SIGABRT`; Windows'ta `SetUnhandledExceptionFilter`), disk üzerinde şunları
içeren yapılandırılmış bir rapor üretir:

- kullanıcının çalıştırdığı komut, çalışma dizini (`cwd`) ve süreç ortamının
  filtrelenmiş bir görünümü (gizli anahtar gibi görünen değişkenler sansürlenir);
- dondurulmuş derleme kimliği — `verum` sürümü, git SHA değeri, derleme
  profili, hedef üçlüsü (target triple), `rustc --version`;
- veri hattı tarafından sürdürülen bir RAII **iz kırıntısı zinciri** (breadcrumb
  trail) aracılığıyla hatanın oluştuğu derleyici aşaması;
- ikili dosya DWARF satır tablolarıyla dağıtıldığında `file:line` biçiminde
  çözümlenen bir Rust yığın izi (backtrace) (bkz. [profiller](#debug-info-profile)).

Derleme üstverisi, raporlayıcıyı kuran yürütülebilir dosyadan gelir. `verum`
CLI ve onun `lsp` komutu; Git revizyonu ve kirli (dirty) durumu, hedef ve
derleme ana bilgisayar üçlülerini, derleyici sürümünü, derleme profilini ve
zaman damgasını içeren aynı gömülü kimliği kullanır. Git üstverisi olmayan bir
kaynak arşivi, revizyon ve kirli durumu için `unknown` bildirir.

Raporlar `~/.verum/crashes/` altında eşleşen bir `.log` (insan tarafından
okunabilir) ve `.json` (şema sürümlü) çifti olarak tutulur. Raporlayıcı
varsayılan olarak son 50 raporu saklar ve daha eskilerini döndürerek siler.

`verum diagnose` alt komutu rapor deposunun kullanıcıya dönük arayüzüdür —
listeleme, gösterme, temizleme (sanitise), paketleme ve gönderme işlevlerini sunar.

## Hızlı başlangıç {#quick-start}

`core.diagnostics` modülünden `Location` ve iş parçacığı üstverisiyle
yapılandırılmış bir `PanicReport` oluşturun ve biçimlendirilmiş
`file:line:column` bağlamını inceleyin:

```verum
mount core.diagnostics.{Location, PanicInfo, PanicReport};

fn main() {
    let info = PanicInfo {
        message: "index out of range",
        location: Maybe.Some(Location { file: "src/main.vr", line: 42, column: 9 }),
    };
    let report = PanicReport.from_info(info).with_thread_name("worker-1");
    let ctx = report.format_panic_context();
    assert(ctx.contains("src/main.vr:42:9"));
    assert(ctx.contains("worker-1"));
    print("tooling-diag ok");
}
```

## Rapor düzeni {#report-layout}

```
~/.verum/crashes/
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.log   ← insan tarafından okunabilir
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.json  ← yapılandırılmış (şema v1)
```

Dosya adları kronolojik olarak sıralanır (dosya sistemi taşınabilirliği için
`:` yerine `-` içeren ISO-8601 tarihi).

### `.log` örneği {#log-example}

```
=== Verum crash report ===========================================
Report ID:   1538d-19da2a45011-0
Timestamp:   1776550170641 (unix-ms)
Kind:        fatal signal SIGSEGV (11)
Thread:      verum-main
Message:     received fatal signal SIGSEGV (11)

Build:       verum 0.1.0 (release, aarch64-apple-darwin, rustc 1.93.0, git abc1234 clean)
Host:        macos aarch64 (16 cores)
PID:         86925
Cwd:         /Users/me/projects/demo
Args:        verum build ./src/main.vr

Context:
  command:    build
  input:      ./src/main.vr

Breadcrumbs (most recent last):
  [  1611ms] compiler.run_native_compilation     ./src/main.vr   [thread=verum-main]
  [   313ms] compiler.phase.generate_native      ./src/main.vr   [thread=verum-main]
  [    12ms] compiler.codegen.vbc_to_llvm        project          [thread=verum-main]

Backtrace:
   …

Environment (filtered):
  HOME=/Users/me
  LANG=en_US.UTF-8
  TMPDIR=/Users/me/.tmp
  RUST_BACKTRACE=1
===================================================================
```

### `.json` örneği {#json-example}

```json
{
  "schema_version": 1,
  "report_id": "1538d-19da2a45011-0",
  "timestamp_ms": 1776550170641,
  "kind": { "type": "signal", "name": "SIGSEGV", "signo": 11 },
  "message": "received fatal signal SIGSEGV (11)",
  "location": null,
  "backtrace": "…",
  "thread_name": "verum-main",
  "breadcrumbs": [
    { "phase": "compiler.run_native_compilation", "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 1611 },
    { "phase": "compiler.phase.generate_native",  "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 313  }
  ],
  "context": { "command": "build", "input_file": "./src/main.vr" },
  "environment": {
    "verum_version": "0.1.0",
    "build_profile": "release",
    "build_target":  "aarch64-apple-darwin",
    "build_rustc":   "rustc 1.93.0",
    "build_git_sha": "abc1234",
    "build_git_dirty": "clean",
    "os": "macos",
    "arch": "aarch64",
    "cpu_cores": 16,
    "pid": 86925,
    "cwd": "/Users/me/projects/demo",
    "argv": ["verum", "build", "./src/main.vr"],
    "env": { "HOME": "/Users/me", "RUST_BACKTRACE": "1", … }
  }
}
```

## İz kırıntıları {#breadcrumbs}

Veri hattı, başlıca aşamalarını RAII iz kırıntılarıyla (breadcrumbs) donatır —
yani çökmeye giden aşama adları ve aşamaya özgü ayrıntıların izini tutar.
Tipik aşamalar:

| Aşama | Ne zaman |
|-------|----------|
| `compiler.run_native_compilation` | AOT derleme sürücüsü |
| `compiler.phase.stdlib_loading` | gömülü standart kütüphane |
| `compiler.phase.project_modules` | kardeş modüller |
| `compiler.phase.load_source` / `.parse` | ön uç (front-end) |
| `compiler.phase.type_check` | tür çıkarımı |
| `compiler.phase.verify` | iyileştirme / SMT |
| `compiler.phase.cbgr_analysis` | CBGR katman analizi |
| `compiler.phase.ffi_validation` | FFI sınır denetimleri |
| `compiler.phase.rayon_fence` | LLVM öncesinde rayon işçilerini bekleme |
| `compiler.phase.generate_native` | LLVM kod üretimi |
| `compiler.codegen.vbc_to_llvm` | iç VBC → LLVM indirgemesi |
| `compiler.phase.interpret` | Katman 0 (VBC yorumlayıcısı) |

`verum_compiler` / `verum_vbc` bileşenlerini gömen üçüncü taraf kodlar,
`verum_error::breadcrumb::enter("mytool.stage", file_path)` (Rust derleyici sandığı API'si) çağrısından kapsamlı
bir koruyucu (scoped guard) alarak kendi iz kırıntılarını ekleyebilir.
Koruyucu, kapsamdan çıkıldığında otomatik olarak yığından çıkarılır; bu
nedenle bir iz kırıntısı içinde bulunduğu çalışmadan daha uzun yaşayamaz.

İz zinciri sınırlıdır (64 girdi) ve iş parçacıkları arası bir anlık görüntüye
yansıtılır; böylece hatalı iş parçacığının TLS alanına erişilemediğinde bile
sinyal işleyicisi bu izi rapora ekleyebilir.

## Hassas veriler {#sensitive-data}

Raporlayıcı yakaladığı veriler konusunda ihtiyatlıdır:

- `argv`, `cwd` ve iz kırıntısı ayrıntıları diskteki raporda **olduğu gibi
  korunur**. Bunlar derlemeyi çalıştıran geliştirici içindir — rapor yereldir,
  otomatik yüklenmez.
- Ortam değişkenleri filtrelenir. Yalnızca `VERUM_*`, `RUST*`, `CARGO*` ve
  seçilmiş bir beyaz liste (`HOME`, `USER`, `LANG`, `TERM`, `TMPDIR`,
  `LLVM_*`, vb.) kalır. Adında `PASSWORD`, `SECRET`, `TOKEN`, `APIKEY`,
  `PRIVATE`, `SESSION`, `COOKIE`, `CREDENTIAL`, `AUTH` veya `PASSPHRASE`
  geçen her şey, adı beyaz listede olsa bile `<redacted>` ile değiştirilir.

Bir raporu dışarıyla paylaşırken üretilen çıktıda `$HOME` değerini `~` ile ve
mevcut kullanıcı adını `<user>` ile değiştirmek için `--scrub-paths` kullanın.
Diskteki asıl dosyalar değiştirilmez.

## `verum diagnose` komutu {#the-verum-diagnose-command}

```bash
verum diagnose <subcommand> [options]
```

### `list` {#list}

`~/.verum/crashes/` içindeki son raporları en yeniden eskiye doğru, her biri
için tek satırlık bir özetle (tür, ileti, derleme, bilinen son aşama) listeler.

```bash
verum diagnose list                # son 20
verum diagnose list --limit 50     # pencereyi genişlet
```

### `show` {#show}

Tam raporu stdout'a yazdırır. Varsayılan olarak en son raporu gösterir.

```bash
verum diagnose show                                # en yeni .log
verum diagnose show path/to/report.log
verum diagnose show --json                         # yapılandırılmış biçim
verum diagnose show --scrub-paths                  # paylaşım için güvenli çıktı
```

### `bundle` {#bundle}

Son raporları (hem `.log` hem de `.json` dosyalarını) bir hata kaydına
eklenmeye uygun tek bir `.tar.gz` arşivinde paketler. Arşivin içindeki bir
README dosyası paketin nereye yükleneceğini açıklar.

```bash
verum diagnose bundle                              # son 5 → ./verum-crash-bundle-<ts>.tar.gz
verum diagnose bundle --recent 3 -o report.tgz
verum diagnose bundle --scrub-paths                # arşivdeki her dosyayı temizle
```

`--scrub-paths` arşivlenen her dosyayı yeniden yazar — `~/.verum/crashes`
altındaki asıl dosyalar dokunulmadan kalır.

### `submit` {#submit}

`gh` CLI aracılığıyla yeni bir GitHub hata kaydı açar. Yüklemeden önce yollar
her zaman temizlenir; kullanıcının elle eklemesi için `.tar.gz` yolu ekrana
yazdırılır (`gh` CLI, hata kaydı oluşturma sırasında dosya eklemeyi desteklemez).

```bash
verum diagnose submit                                # verum-lang/verum
verum diagnose submit --repo my/fork --recent 3
verum diagnose submit --dry-run                      # gh çağrısını yazdır
```

`gh auth login` gerektirir.

### `env` {#env}

Raporlayıcının kurulum sırasında yakaladığı derleme/ana bilgisayar ortamı anlık
görüntüsünü yazdırır — bir çökme yaşamadan "hangi `verum` sürümünü
çalıştırıyorum" sorularını tanılarken kullanışlıdır.

```bash
verum diagnose env
verum diagnose env --json
```

### `clean` {#clean}

`~/.verum/crashes/` içindeki tüm raporları siler.

```bash
verum diagnose clean          # onay ister
verum diagnose clean --yes    # etkileşimsiz
```

## Hata ayıklama bilgisi profili {#debug-info-profile}

Ana `[profile.release]` profili, ikili boyutu ve çalışma zamanı kararlılığı
için ayıklanmış (stripped) olarak kalır (release profilinde DWARF bilgisini
tutmak macOS'ta bir LLVM geçiş kaydı (pass-registration) yarış durumunu yeniden
tetikler — aşağıdaki nota bakın). Özel bir profil ise çökme raporu yığın
izlerinin `file:line` olarak çözümlenebilmesi için satır tablolarını korur:

```bash
cargo build --profile release-debug-tables --bin verum
```

Bu komut `target/release-debug-tables/verum` dosyasını ve ikili dosyanın yanında
harici bir `.dSYM` (macOS) ya da `.dwp` (Linux) paketi üretir. Ana ikili
dosyanın boyutu değişmez; ek veriler paketin içinde yer alır ve `backtrace`
kasası çerçeveleri çözümlerken bu pakete otomatik olarak başvurur.

Bildirilen bir hatayı triyajlayan kullanıcılara `debug-tables` derlemesini
gönderin; üretim yollarında ise ana `release` derlemesini tutun.
`debug = "line-tables-only"` ayarını `[profile.release]` içine **katmayın** —
ek DWARF yayıcı geçişleri rayon işçi uyandırma yollarıyla yarışan tembel
başlatma (lazy-init) yüzeyini genişleterek `phase_generate_native` kod üretimi
adımında yaklaşık %70 SIGSEGV oranını yeniden ortaya çıkarır.

## Kendi panik kancanızı zincirleme {#chaining-your-own-panic-hook}

`crash.install` kendisinden önce ayarlanmış olan kancaya zincirlenir. Çökme
raporuna ek olarak özel panik ölçümlerine de ihtiyacınız varsa, önce kendi
kancanızı kurun ve ardından `verum_error.crash.install(...)` çağrısını yapın —
çökme raporlayıcısı kendi işini yapmadan önce önceden kurulu kancayı çalıştırır.

Verum CLI'ın kendisi varsayılan olarak `verum_error.panic_handler` içindeki
standart `PanicLogger` bileşenini **kurmaz**. Karşılaştırmalı ölçümler, ek
kancanın kod üretimi yarış yolunda release derlemelerini ölçülebilir biçimde
kararsızlaştırdığını göstermiştir; çökme raporlayıcısının ürettiği
yapılandırılmış rapor zaten `PanicLogger`'ın kaydedeceği her şeyi, ayrıca iz
kırıntısı zincirini ve ortam anlık görüntüsünü içerir.

## Sinyal güvenliği uyarıları {#signal-safety-caveats}

Raporlayıcı katı anlamda değil, en iyi çaba (best-effort) düzeyinde
async-signal-safe olarak çalışır. Şunları yapar:

- bir yığın taşmasının (stack overflow) yine de işleyiciye ulaşabilmesi için
  alternatif bir sinyal yığınına (`sigaltstack`) kurulur;
- kurulum sırasında rapor dizinini önceden oluşturur;
- sinyal yolundan çerçeveleri yakalamak için `backtrace` kasasını kullanır
  (pragmatik bir seçimdir — katı biçimde sig-safe değildir ancak geliştirici
  araçları için pratikte çalışır);
- `ulimit -c` izin veriyorsa çekirdeğin yine de bir core dökümü üretebilmesi
  için raporu yazdıktan sonra özgün sinyali yeniden yükseltir (re-raise).

Ağır bir hata küresel bellek ayırıcıyı (global allocator) zehirlenmiş durumda
bırakabilir; bu durumda JSON yazımı başarısız olabilir ve yalnızca stderr
üzerindeki kısa bildirim hayatta kalır. Bu bildirim yine de rapor kimliğini
içerir; böylece sonraki bir çalıştırma iki olayı ilişkilendirebilir.

## Yapılandırma {#configuration}

Yukarıdakilerin tümü `verum_error.crash.CrashReporterConfig` tarafından
denetlenir:

| Alan | Varsayılan | Denetlediği şey |
|------|------------|-----------------|
| `app_name` | `"verum"` | Beş yerde doğrudan kullanılan marka dizesi: `=== {Titlecased} crash report ===` günlük başlığı (ilk harf otomatik olarak büyük harfe çevrilir), insan raporunun `Build: {app_name} {ver} (...)` satırı, JSON zarfının `environment` bloğundaki `app_name` alanı, `{app_name}: internal compiler error...` stderr ön eki ve çökmeden sonra gösterilen `` run `{app_name} diagnose bundle` `` ipucu. Gömücüler (embedders) tek bir yerden tüm yüzeyleri yeniden markalamak için bunu geçersiz kılar. |
| `app_version` | `env!("CARGO_PKG_VERSION")` | `EnvSnapshot.verum_version` içine yansıtılır (şema kararlılığı için bu ad altında tutulur) ve insan raporunun Build satırında işlenir. |
| `build` | `BuildIdentity::default()` | Gömülü yürütülebilir dosyanın profili, hedefi, derleme ana bilgisayarı, derleyici sürümü, Git revizyonu, kirli durumu ve zaman damgası. Belirtilmeyen alanlar `not supplied` yazar; CLI kendi gömülü kimliğini geçirir. |
| `report_dir` | `None` | Ayarlanmadığında `default_report_dir()` anlamına gelir: `HOME` (veya `USERPROFILE`) çözümlenebildiğinde `~/.verum/crashes/`, çözümlenemediğinde `$TMPDIR/verum-crashes` — başsız (headless) bir CI kapsayıcısı ikinci yola düşer. Sinyal işleyicisinin uğraşmaması için kurulum sırasında oluşturulur. |
| `retention` | `50` | Her başarılı yazma işleminden sonra eski raporlar döndürülerek silinir — döndürücü mtime değerine göre en eskiden başlayarak siler. |
| `capture_backtrace` | `true` | Ayrıca kullanıcının ortam değişkenini ayarlamamış olması durumunda bile sembolleştiricinin çerçeveleri yakalayabilmesi için `RUST_BACKTRACE=1` değerini zorlar. |
| `install_signal_handlers` | `true` | Unix: `sigaltstack` üzerinden alternatif sinyal yığınında `SIGSEGV` / `SIGBUS` / `SIGILL` / `SIGFPE` / `SIGABRT`. Windows: `SetUnhandledExceptionFilter`. Ana süreç kendi işleyicisine sahipse `false` olarak ayarlayın. |
| `redact_sensitive_env` | `true` | `true` olduğunda, adı `PASSWORD`/`SECRET`/`TOKEN`/`APIKEY`/`PRIVATE`/`SESSION`/`COOKIE`/`CREDENTIAL`/`AUTH`/`PASSPHRASE` ile eşleşen (büyük/küçük harf duyarsız alt dize) ortam değişkenleri, koruma listesini geçseler bile `<redacted>` olarak işlenir. Yalnızca ham ortama ihtiyaç duyduğunuz geliştirme ortamlarında `false` olarak ayarlayın. |
| `issue_tracker_url` | `https://github.com/verum-lang/verum/issues/new` | Çökme sırasında "Please file an issue at:" satırının altında olduğu gibi işlenir. Gömücüler bunu kendi hata izleyicilerine yönlendirir. |

Derleyiciyi gömen alt akış (downstream) araçları, çökme yüzeylerinin
kullanıcıları doğru hata izleyicisine yönlendirmesi için kendilerine uygun bir
`app_name` + `issue_tracker_url` ile kurulum yapmalıdır. `app_name` değeri
kullanıcıya dönük her işleme yüzeyinden — günlük başlığı, derleme satırı, JSON
zarfı, stderr markalaması, `diagnose bundle` ipucu — geçer; böylece tek bir
geçersiz kılma, herhangi bir işleme koduna dokunmadan tüm raporlayıcıyı yeniden
markalar:

Pratikte bir gömücü bir `CrashReporterConfig` oluşturur, `app_name` ve
`issue_tracker_url` alanlarını kendi tanımlayıcılarına ayarlar, `build`
üzerinden gömülü `BuildIdentity` bilgisini sağlar ve
`verum_error.crash.install(cfg)` çağrısını yapar. Hata işleme kütüphanesi,
uygulamanın kimliğini kendi derlemesinden veya çalışma zamanı ortam
değişkenlerinden türetmez.

Başlık ilk harfi büyütür; bu nedenle `myapp` değeri `Myapp` olarak işlenir.
Küçük harfli `app_name`, kabuktaki küçük harfli araç adları geleneğine uygun
olarak stderr ön ekinde ve `diagnose bundle` ipucunda olduğu gibi kullanılır.

## İşleme yapılandırma seçenekleri {#render-configuration-knobs}

`verum_diagnostics::Renderer` bileşenini doğrudan kullanan gömücüler, çıktı
biçimini `RenderConfig` üzerinden denetler. Belgelenen her alan tüketici
tarafından dikkate alınır (etkisiz alan yoktur):

| Alan                | Varsayılan | Denetlediği şey                                         |
|---------------------|------------|---------------------------------------------------------|
| `colors`            | `true`     | Önem derecesi / aralıklar etrafındaki ANSI kaçış kodları. |
| `context_lines`     | `2`        | Etiketlenmiş her satırın üstünde / altında gösterilen satır sayısı. |
| `show_line_numbers` | `true`     | `false` olduğunda, oluk (gutter) aynı genişlikte boşluklarla doldurulur; böylece dikey çizgi hizalaması alt akış ayrıştırıcıları için tutarlı kalır. |
| `max_line_width`    | `120`      | Kaynak satırı işlemesini sınırlar. Sınırdan uzun satırlar üç nokta son ekiyle işlenir (UTF-8 güvenli karakter sayısı dilimlemesi). `0` kırpmayı devre dışı bırakır. Küçültülmüş (minified) kaynak iş yüklerinde tanılama boyutunu sınırlar. |
| `show_source`       | `true`     | Dosya parçacığı bloğu için ana anahtar. |
| `show_suggestions`  | `true`     | Satır içi düzeltme önerilerini açıp kapatır. |
| `show_doc_urls`     | `true`     | `verum-lang.org/errors/<code>` URL alt bilgilerini açıp kapatır. |
| `unicode_output`    | `true`     | ASCII geri dönüşüne karşı kutu çizim + ok glifleri. |
| `terminal_width`    | `80`       | `Renderer::terminal_width()` üzerinden salt okunur yansıtma. İşleyicinin kendisi yumuşak satır kaydırma yapmaz (uçbirimler bunu kendiliğinden yapar); bu değer harici düzenleyicilerin (JSON-RPC içine çerçeveleyen LSP sunucuları, CI güzel yazdırıcıları) yapılandırılmış duruşa danışabilmesi için dışa açılır. |
| `relative_paths`    | `false`    | `true` olduğunda, dosya parçacığı başlığı mutlak yollardan `CWD` ön ekini soyar. Herhangi bir hatada (CWD arama hatası, farklı dosya sistemi bağlaması, yolun CWD altında olmaması) özgün yola geri döner. |

## Ayrıca bakınız {#see-also}

- **[Başvuru → CLI komutları — `verum diagnose`](/tr/docs/reference/cli-commands#verum-diagnose)** — tam bayrak başvurusu.
- **[Kılavuzlar → Sorun giderme](/tr/docs/guides/troubleshooting)** — yaygın hata tarifleri.
- **[Topluluk → Katkıda bulunma](/tr/docs/community/contributing)** — derleyici hatası nasıl bildirilir.
