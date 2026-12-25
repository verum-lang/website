---
sidebar_position: 26
title: "core.shell — tür güvenli kabuk betikleme"
description: "Verum'un kabuk betikleme çerçevesi — sh#\"...\" etiketli değişmezler, tür güvenli Pipeline / Transducer, GitCmd / DockerCmd DSL'leri, CBGR yönetimli dosya tanımlayıcıları, izin türlendirilmiş kabuk bağlamı."
status: regression-only
slug: "/tr/docs/stdlib/shell"
locale: "tr"
canonicalId: "stdlib/shell"
canonicalSha256: "fe06e76bc5e63d33"
---

# `core.shell` — tür güvenli kabuk betikleme {#core-shell-typed-shell-scripting}

`core.shell`, Verum'un kabuk betikleme çerçevesidir. `bash` / `zsh` / `fish`
kabuklarının pratik karşılığı olmasının yanında Verum'un sistem görevlerine
getirdiği tür disiplinini sunar: her komut türlendirilmiş bir `ShellResult`
döndürür, her dosya tanımlayıcısı CBGR (yetki tabanlı nesil referansları)
yönetimli bir kaynaktır, her izin türlendirilmiş bir yetkinliktir ve her
dış komut testler için bir `MockLayer` kabul eder.

Çerçeve, Verum'u bir sistem dili olarak öne çıkaran doğrulama
güvencelerinden ödün vermeden kabuk düzeyindeki betikleri (`bash` yerine
geçen işleri) hedefler. 20 satırlık bir `core.shell` betiği, alışıldık
kabuk ergonomisinin yanı sıra iyileştirme türleri, yetkinlik disiplini ve
isteğe bağlı biçimsel doğrulama kazanır.

## 1. Tek içe aktarma yüzeyi {#1-single-import-surface}

```verum
mount core.shell.*;
```

Bu tek içe aktarma satırının ardından çağıran şunlara erişim kazanır:

- `sh#"..."` — etiketli değişmez kabuk yürütümü (ayrıştırıcı düzeyinde)
- `sh()` / `sh_check()` / `run()` — işlev düzeyinde yürütücüler
- `Executor` — zaman aşımı / yeniden deneme / iptal farkında komut çalıştırıcısı
- `background()` / `parallel()` / `fanout()` / `fail_fast()` — eşzamanlılık
- `stream_lines()` / `stream_lines_bounded()` / `LineStream` — akış
- `Pipeline<A,B>` — akıcı ardışık düzenler için tür güvenli oluşturucu
- `Transducer<A,B>` — birleştirilebilir akış işleçleri
- `GitCmd` / `DockerCmd` — tür güvenli komut DSL'leri
- `cp` / `mv` / `rm` / `mkdir_p` / `cat` / `write` / `which` — yerleşikler
- `ShellFd` / `TempFile` / `FileLock` / `SharedFd` — CBGR yönetimli kaynaklar
- `ShellContext` / `PermissionSet` / `MockLayer` — bağımlılık enjeksiyonu ilkelleri
- `Escaper` / `ShellEscape` / `ShellRaw` — kaçış protokolü
- `ShellResult` / `ShellError` — dönüş / hata türleri

## 2. Üç yürütücü işlev {#2-the-three-executor-functions}

| İşlev | Dönüş | Davranış |
| --- | --- | --- |
| `sh(&command).await` | `ShellResult` | Kabuk metnini çalıştırır ve stdout, stderr ile çıkış durumunu yakalar. Bir gönderim hatası 255 çıkış koduna sahip bir sonuç üretir. |
| `sh_check(&command).await` | `Result<ShellResult, ShellError>` | Kabuk metnini çalıştırır ve gönderim hatalarını çağırana döndürür. Tamamlanan bir alt süreç kendi çıkış durumunu korur. |
| `run(&program, args).await` | `Result<ShellResult, ShellError>` | `List<Text>` türündeki argümanları doğrudan programa iletir ve çıktısını yakalar. |

Tamamlanan bir süreci incelemek için `result.code()`, `result.stdout()` ve
`result.stderr()` yöntemlerini kullanın. `result.ok()` çağrısı, başarısız
bir çıkışı komut, durum ve stderr bilgilerini içeren bir
`ShellError.NonZeroExit` hatasına dönüştürür.

### Bir komutu yeniden deneme {#retrying-a-command}

`Executor.new().sh(&command).await` ve `Executor.new().run(&program, args).await`
çağrıları, sıfır olmayan bir çıkış da dahil olmak üzere tamamlanan alt
sürecin durumunu döndürür. Bu çıkışı bir `ShellError.NonZeroExit` olarak
ele almak için `with_retry(policy)` yapılandırın. Başka bir deneme hakkı
varken yüklem (predicate) hatayı alır. İlk gönderim sınıra dahil edilir.
Sonraki başarılı bir deneme kendi çıktısını döndürür. Reddedilen veya
tükenen bir yeniden deneme son hatayı döndürür.

`with_timeout(duration)`, denemeler ve geri çekilme (backoff) süreleri
boyunca tek bir son teslim süresi uygular. `with_cancel(token)` da
çağırandan gelen iptali kabul eder. Her ikisi de yeniden deneme
gecikmesini kesintiye uğratabilir. Çalışan bir komut iptal edildiğinde,
yürütücü alt süreci durdurur ve `ShellError.Cancelled` döndürür.

Başka bir modüldeki çağıran, bir `ShellError` varyantı oluşturabilir veya
bir `match` içinde onun adlandırılmış alanlarını bağlayabilir. Her varyant,
ilişkili komutu herkese açık `command: Text` alanında belirtir.

| Varyant | Diğer herkese açık alanlar |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### Dosya sistemi glob eşleştirme {#filesystem-globbing}

`core.shell.glob.glob_in(base, pattern, include_hidden)`, açık bir temel
dizinin altındaki eşleşmeler için sıralanmış `PathBuf` değerleri döndürür.
`glob`, `glob_files` ve `glob_dirs` sürecin çalışma dizinini kullanır ve
nokta ile başlayan adları hariç tutar. `glob_with_hidden`, çağıranın
bunları dahil etmesine olanak tanır. `glob_files` normal dosyaları,
`glob_dirs` ise dizinleri seçer. Bir bağlantı, hedefinin türüyle eşleşebilir.
Gezinme gerçek dizinlere girer ve atalara giden bağlantılar da dahil olmak
üzere bağlantılar üzerinden inişi atlar. Geçersiz bir örüntü
`ShellError.SpawnFailed` döndürür.

`*` tek bir yol bileşeni içinde kalır. Sonda yer alan `**`, ayırıcılar
dahil kalan yolun tamamını tüketebilir. `**/file` içinde önek, sıfır
veya daha fazla tam dizin bileşeniyle eşleşir. Örüntü `file` ve `src/file`
ile eşleşir ve `profile` adını hariç tutar. `?` joker karakteri tek bir
baytla eşleşir.

## 3. Etiketli değişmez kabuk yürütümü {#3-tagged-literal-shell-dispatch}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."`, hemen çalıştırmadan bir `ShellCommand` değeri oluşturur;
yürütmek için `.run().await` veya `.run_check().await?` çağırın. Her
`${expr}` aradeğerlemesi (interpolation), gömülü değerlerin tek ve
güvenli kabuk belirteçleri olarak kalması için `Escaper` / `ShellEscape`
aracılığıyla otomatik olarak kaçışlanır. Güvenilen kabuk sözdizimini
bilinçli olarak eklerken yalnızca bir `unsafe` bloğu içinde
`$unsafe{expr}` kullanın.

## 4. Tür güvenli ardışık düzenler ve dönüştürücüler {#4-typed-pipelines-transducers}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with("#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()`, komut aşamalarının kabuk borularıyla (`|`) birleştirildiği
ve satır aşamalarının (`with_filter`, `with_map`, `with_take`,
`with_drop`, `with_transducer`) yakalanan stdout üzerinde bildirilen
sırada çalıştığı bir `Pipeline<Text, Text>` döndürür. Bir
`core.base.iterator.Transducer<A, B>`, `B` üzerindeki bir indirgeyiciyi
`A` üzerindeki bir indirgeyiciye dönüştürür. Her çağrı kendi biriktirici
(accumulator) türünü seçer.

`core.shell.transducer.transduce_into(xs, transform, initial, sink)`
listeyi girdi sırasıyla tüketir. Birim dönüşüm her öğeyi alıcıya (`sink`)
iletir. `ReduceResult.Reduced(acc)` döndürmek bir sonraki öğeden önce
durur. Boş bir liste alıcıyı çağırmadan başlangıç biriktiricisini döndürür.

Bir başlangıç tamsayısından öğeleri saymak için alıcı olarak `counter` geçin.

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`drain((), item)` öğeyi serbest bırakır ve `ReduceResult.Continue(())`
döndürür. Eşzamanlı bir indirgeyici, girdi türü için eşzamanlı temizleme
gerektirir.

Durumlu bir katlama (fold) için, işlemi ve çağıranın durumunu ayrı ayrı
`transduce_stateful(inputs, operation, &mut state, initial, sink)` işlevine
geçirin. İşlem, ilk öğeden önce alıcıyı ve değişebilir durumu bir kez alır.
Döndürülen indirgeyici öğeleri sırayla işler ve `Reduced` üzerinde durur.
`StatefulTransducer.new(initial_state, operation)` bunları saklama için
eşler. Her ikisini de değer olarak geri almak ve katlama sonrasında durumu
incelemek için `let (mut state, operation) = stage.into_parts();` kullanın.
Biriktirici bir referans tutuyorsa, sonuç kullanımda olduğu sürece
referans verilen değer canlı kalmalıdır.

## 5. Tür güvenli komut DSL'leri — `GitCmd`, `DockerCmd` {#5-typed-command-dsls-gitcmd-dockercmd}

`GitCmd` ve `DockerCmd`, akıcı oluşturucular değil, kayıt varyantlarına
sahip TOPLAM TÜRLERDİR: alt komutu adlandırır ve alanlarını doldurursunuz.
Ayrıca yürütme yapmazlar — `render()` alıntılanmış komut metnini üretir
ve `sh` bunu çalıştırır. İki türde de `.run()` yoktur ve
`GitCmd.log()` / `DockerCmd.build(..)` oluşturucusu bulunmaz.

```verum
mount core.shell.{GitCmd, GitLogFormat, DockerCmd, DockerImage, sh};

let cmd = GitCmd.Log {
    format:    GitLogFormat.Oneline,   // Oneline | Short | Medium | Full | Custom(Text)
    max_count: Maybe.None,
    author:    Maybe.Some("alice"),
    since:     Maybe.Some("1 week ago"),
    until:     Maybe.None,
    path:      Maybe.None,
};
let log = sh(&cmd.render()).await.ok()?;

let build = DockerCmd.Build {
    context:    PathBuf.from("."),
    tag:        DockerImage.parse("myapp:latest")?,
    file:       Maybe.Some(PathBuf.from("./Dockerfile")),
    target:     Maybe.None,
    no_cache:   false,
    build_args: [("VERSION", "1.2.3")],   // bir `.build_arg` adımı değil, bir ALAN
};
let img = sh(&build.render()).await.ok()?;
```

DSL'nin değeri İŞLEME (RENDERING) aşamasındadır: her alan konağın
alıntılama kurallarından geçer (`render_for(flav)` farklı bir
`ShellFlavour` seçer); bu nedenle boşluk veya tırnak içeren bir dal adı
ya da etiket kendi argümanının dışına taşamaz.
Her varyant alanı türlendirilmiş bir bayrağa veya işlenene karşılık
gelir; dolayısıyla yanlış yazılmış adlar derleme zamanı hatası olarak
ortaya çıkar.

## 6. CBGR yönetimli kaynaklar {#6-cbgr-managed-resources}

`ShellFd`, `TempFile`, `FileLock` ve `SharedFd` işletim sistemi
tutamaçlarının sahipliğini üstlenir ve bunları `defer` zahmeti olmadan
bırakılma anında otomatik olarak serbest bırakır (`close`, `unlink`,
önerisel kilit açma).

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    // `lock` ömrü boyunca münhasır kilit tutulur
    do_critical_work();
}  // kilit burada otomatik olarak serbest bırakılır
```

## 7. Kabuk izinleri {#7-shell-permissions}

Bir `PermissionSet`, program başlatma, yolları okuma ve yazma, konaklarla
iletişim kurma ve ortam değişkenlerine erişme için ayrı kurallar tutar.
`PermissionSet.deny_all()` ile bir ilke oluşturun ve gereken her
yetkinliği etkinleştirin. Her `with_*` yöntemi o yetkinliğin izin
listesini değiştirir. Boş bir liste o yetkinlik için tüm istekleri
reddeder.

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env("REGION").is_ok());
    assert(policy.check_env("MODE").is_err());
    assert(policy.check_run("/tools/build").is_ok());
}
```

İlkeyi `ShellContext.with_permissions` yöntemine geçin. Komut
çalıştırıcısı programı başlatmadan önce denetler ve denetim başarısız
olursa `ShellError.PermissionDenied` döndürür. Program kuralları tam bir
komutu veya temel adını kabul eder. Ortam kuralları tam değişken adıyla
eşleşir.

Yol kuralları için `with_fs_read` ve `with_fs_write` kullanın. İki denetim,
sözlüksel normalleştirmenin ardından mutlak bir yolu karşılaştırır. Sabit
bir dizin kendi alt öğelerini kapsar. `/project/out/*.log` gibi glob
örüntüleri eşleşen yolları seçer. Çağıran yolu kullandığında sembolik
bağlantılar dosya sistemi tarafından çözümlenir.

Tam konaklar, joker etki alanları ve IPv4 veya IPv6 ağları için `with_net`
kullanın. Bir kuralı kısıtlamak için örneğin `*.example.invalid:443` veya
`[::1]:22` gibi bir bağlantı noktası ekleyin. Sıfır bağlantı noktası
geçen bir çağıran yalnızca konak denetimi ister.

`core.shell.permissions.parse_frontmatter`, tümünü reddeden bir ilkeyle
başlayıp listelenen izinleri toplayarak `// !@permission(...)`
yönergelerini okur. Yönergesi olmayan bir betik `PermissionSet.unrestricted()`
alır. Katman 0 ve Katman 1 AOT genelinde CLI tarafından zorlanan betik
izinleri için `// /// script` TOML `permissions = [...]` ön bilgisini ve
`verum run --allow` / `--deny-all` bayraklarını kullanın (bkz.
[Betik kipi](../getting-started/script-mode.md#frontmatter)).

## 8. MockLayer — test edilebilir kabuk betikleri {#8-mocklayer-testable-shell-scripts}

Taklit katmanı bir `MockResponse` listesinden oluşturulur ve statik bir
oluşturucuyla bir `ShellContext` değerine verilir — zincirlenebilir bir
`.mock(pattern, output)` oluşturucusu yoktur:

```verum
mount core.shell.context.{ShellContext, MockResponse};

let ctx = ShellContext.mock([
    MockResponse.success("git status".into(),
                         "On branch main\nnothing to commit\n".into()),
    MockResponse.success("docker ps".into(), "".into()),
]);
```

`MockResponse.success(pattern, stdout)` ve
`MockResponse.failure(pattern, stderr, code)` iki oluşturucudur. Bir
örüntü önce tam olarak, ardından alt dizeye göre eşleşir; `"*"` her şeyi
yakalar. `ShellContext.lenient_mock([..])`, `strict_no_match` kapalı
olacak şekilde aynı işi yapar; böylece eşleşmeyen bir komut hata
fırlatmak yerine gerçek bir kabuğa düşer.

:::caution{title="Henüz bağlam sistemine bağlanmadı"}
`provide ShellContext = ctx;` henüz `sh()` / `sh_check()` işlevlerine
ulaşmaz. İkisi de bağlamlarını DAHİLİ olarak `ShellContext.default()`
çağırarak (`core/shell/exec.vr`) çözümler; bu nedenle sağlanan bir
taklit bağlam oluşturulur ve ardından yok sayılır — komut yine de
gerçekten başlatılır.

`vcs/specs/L2-standard/shell/mock_context_integration.vr` kendi yorumunda
aynı şeyi söyler ve tam da bu nedenle bir `typecheck-pass` belirtimidir:
sunulmuş OLAN oluşturma yüzeyini sabitler ve henüz sunulmamış olan
gönderimi iddia etmez.

Bu bağlantı tamamlanana kadar, taklit katmanını açıkça geçirdiğiniz bir
`ShellContext` üzerinden kullanın ve sonuçları `ShellResult` üzerinden
okuyun — `.stdout()`, `.text()`, `.lines()`, `.code()`, `.success()`.
:::

## 9. Arka plan işleri {#9-background-jobs}

Çalışan bir eşzamansız görev içinde `background(command)` veya
`background_with_grace(command, grace)` çağırın. İş, komut metninin
sahipliğini alır ve hemen bir `JobHandle` döndürür. Gönderilen komutu
incelemek için `command()`, durumunu denetlemek için `is_finished()`
kullanın.

```verum
mount core.shell.jobs.{JobWait, background_with_grace};
mount core.time.duration.Duration;

fn start_background(command: Text, grace: Duration, cancel: Bool) -> JobWait {
    let job = background_with_grace(command, grace);
    if cancel { job.kill() } else { job.wait() }
}
```

Hem `wait()` hem de `kill()` tutamacı tüketir ve bir `JobWait` geleceği
(`future`) döndürür. `Result<ShellResult, ShellError>` almak için onu
bekleyin (`await`). Normal bir çıkış, stdout ve stderr ile birlikte sıfır
olmayan bir kod da dahil olmak üzere süreç çıkış kodunu korur. İptal,
istendiğinde yürürlüğe girer. Çalışan bir süreç, çalışma zamanı
sonlandırmayı zorlayıp onu toplamadan (reap) önce belirtilen ek süre
(`grace`) boyunca sonlanmaya fırsat bulur.

`parallel(commands).await` her komutun sonucunu girdi sırasıyla
döndürür. `parallel_bounded(commands, limit).await`, sınır pozitif
olduğunda en fazla `limit` komutu aynı anda çalışır durumda tutar. Her
ikisi de tamamlanan her sürecin çıkış durumunu korur.

`fail_fast(commands).await` başarılı sonuçları girdi sırasıyla döndürür.
Daha önceki bir komut hâlâ çalışırken bir komut başarısız olursa, grup
eşlerini iptal eder ve ilk gözlenen hatayı döndürmeden önce temizlenmelerini
bekler. Sıfır olmayan bir çıkış, özgün durum ve stderr ile birlikte
`ShellError.NonZeroExit` üretir.

`fanout(commands, NurseryErrorBehavior.WaitAll).await` komutları bir
kreşte (nursery) çalıştırır ve girdi başına bir sonuç döndürür.
Başarısızlıkla çıkan bir komut kendi konumunda bir
`ShellError.NonZeroExit` katkısı yapar. Kreş kendi görev hatalarını dış
`Result` aracılığıyla bildirir.

## 10. Akış — sınırlı satır okuyucuları {#10-streaming-bounded-line-readers}

Etkin bir `AsyncRuntime` içinden
`core.shell.stream.stream_lines_bounded(&command, config).await` çağırın.
Kabuk komutunu başlatır ve `Result<LineStream, ShellError>` döndürür.
Alıcı, stdout satırlarını UTF-8 olarak üretir. Satır sonları kaldırılır ve
son satır EOF ile bitebilir. Geçersiz UTF-8, komutu taşıyan bir
`ShellError.SpawnFailed` üretir.

`StreamConfig.default()` en fazla 256 satırı arabelleğe alır, tek seferde
en fazla 8192 bayt okur ve satır sonları dahil toplam stdout'u 16 MiB ile
sınırlar. Dolu bir arabellek üreticiyi bekletir. `StreamConfig.lossy(capacity)`
dolduğunda en eski arabelleğe alınmış satırı atar.
`StreamConfig.sampled(capacity, interval)` ilk satırı ve ardından her
`interval` konumunda bir satırı tutar. Kapasite ve aralık pozitif
olmalıdır.

`stream.collect().await` bir `LineStream` akışını
`Result<List<Text>, ShellError>` içine boşaltır. Komutun çıkış durumu için
`stream.job.wait()` çağrısını bekleyin. `stream_lines(&command)`
eşzamansız üreteci sınırlı ön getirme kullanır ve toplam bayt sınırına
sahip değildir.

### Yolları izleme {#watching-paths}

`core.shell.watch.watch(pattern)` geçerli dizini her 200 ms'de bir yoklar.
Aralığı değiştirmek veya bir `WatchFilter` yapılandırmak için
`watch_with(pattern, interval, filter)` kullanın. Birincil glob ve tüm
süzgeç örüntüleri izlenen dizine göreli yollarla eşleşir. Bir glob içinde
bileşenler arasında `/` kullanın.

`WatchFilter.default()` mevcut yolları atlar ve 100 ms'lik bir sıçrama
önleme (debounce) penceresi kullanır. `with_initial(true)` mevcut
eşleşmeleri `Created` olarak bildirir. `with_pattern(pattern)` eşleşmeleri
daha da daraltır. `with_debounce(window)` net değişiklikleri pencere
dolduğunda veya sonrasında gerçekleşen ilk taramada yayımlar. Bu taramadan
önce geri alınan bir değişiklik olay üretmez. Sıfır pencere, değişiklikleri
onları gözlemleyen taramada yayımlar. Yoklama, değişiklik zamanlarını bir
saniye çözünürlükle karşılaştırır.

İzleyiciyi etkin bir `AsyncRuntime` içinde başlatın. macOS'ta
`watch_native(pattern)`, başlangıçta eşleşen yollara abone olmak için
kqueue kullanır. Yerel bir yeniden adlandırma işletim sistemi tarafından
bildirilen yolu taşır. Yerel değişiklikler her iki zaman damgası için de
`Maybe.None` taşır. Yoklama değişiklikleri önceki ve geçerli Unix zaman
damgalarıyla `Maybe.Some` taşır.

`handle.receiver.recv_fut().await` ile bir olay okuyun.
`handle.job.kill()` öğesini beklemek iptal ister ve işçi durduktan sonra
`ShellError.Cancelled` döndürür. İşçi çıktığında olay alıcısı kapanır.
Bir kayıt veya dosya sistemi hatasını gözlemlemek için
`handle.job.wait()` öğesini bekleyin.

Linux yerel arka ucu inotify'ı seçer ve şu anda derlenememektedir.
Windows'ta `watch_native`, yerel Windows dizin arama tutamaçları ve dosya
bilgisi sorgularıyla desteklenen `core.io.fs.read_dir` ve
`core.io.fs.metadata` işlevlerini kullanan yoklama izleyicisine geri döner.

## 11. Çapraz başvurular {#11-cross-references}

- [Tarif Kitabı → CLI aracı](../cookbook/cli-tool.md) — `core.shell` ile
  eksiksiz bir CLI uygulaması oluşturma.
- [Tarif Kitabı → Kabuk betikleme](../cookbook/shell-scripting.md) —
  `core.shell` tarifleri.
- [Eğiticiler → CLI aracı](../tutorials/cli-tool.md) — rehberli
  uygulama.
- [Standart Kütüphane → io](./io.md) — dosya G/Ç temeli.
- [Standart Kütüphane → context](./context.md) — `ShellContext` için
  bağımlılık enjeksiyonu mekanizması.
- [Dil → bağlam sistemi](../language/context-system.md) — altta yatan
  dil yüzeyi.
- [Mimari türler → Capability](../architecture-types/primitives/capability.md)
  — `PermissionSet` türünün mimari karşılığı.