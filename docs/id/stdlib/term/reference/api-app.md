---
sidebar_position: 2
title: "Referensi API — kerangka kerja aplikasi"
description: "Model, Command, Subscription, run, dan run_async."
locale: "id"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "48b344811306606c"
slug: "/id/docs/stdlib/term/reference/api-app"
---

# Referensi API — kerangka kerja aplikasi {#api-reference-application-framework}

Semua simbol berada di `core.term.app`; sebagian besar diekspor ulang dari
`core.term.app.*`.

## Protokol `Model` {#model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(&self) -> Command<Self.Msg> { none() }
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg> { None }
    fn subscriptions(&self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(&mut self) {}
};
```

## `Command<Msg>` {#command}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)
    | Async(Heap<dyn AppFuture<Msg>>)
    | Batch(List<Command<Msg>>)
    | Sequence(List<Command<Msg>>)
    | Tick(Duration, fn() -> Msg)
    | Quit;

// pembangun
public fn none<Msg>() -> Command<Msg>
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>
public fn task<Msg, F: AppFuture<Msg>>(fut: F) -> Command<Msg>
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>
public fn quit<Msg>() -> Command<Msg>

// kombinator
implement<Msg> Command<Msg> {
    fn is_noop(&self) -> Bool
    fn and(self, other: Command<Msg>) -> Command<Msg>    // sebar paralel; menyerap Noop
    fn then(self, other: Command<Msg>) -> Command<Msg>   // berurutan; meratakan Sequence
}
```

## `Subscription<Msg>` {#subscription}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);

public fn none<Msg>() -> Subscription<Msg>
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>
public fn from_stream<Msg>(s: Heap<dyn AppStream<Msg>>) -> Subscription<Msg>
public fn batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>
```

## Titik masuk {#entry-points}

```verum
/// Titik masuk sinkron — memblokir pada runtime asinkron secara internal.
public fn run<M: Model>(model: M) -> IoResult<()>;

/// Titik masuk asinkron — terintegrasi dengan future pengguna melalui select / join.
public async fn run_async<M: Model>(model: M) -> IoResult<()>;
```

## Prompt {#prompts}

```verum
public fn confirm(message: Text) -> IoResult<Bool>;
public fn select(message: Text, options: &List<Text>) -> IoResult<Maybe<Int>>;
public fn input(message: Text) -> IoResult<Text>;
public fn multi_select(message: Text, options: &List<Text>) -> IoResult<List<Int>>;
public fn password(message: Text) -> IoResult<Text>;
```

Prompt interaktif merender satu frame sebelum membaca peristiwa tombol berikutnya
dari masukan standar. Saat keluar, ia mencoba memulihkan terminal. Kegagalan
penyiapan, penggambaran, dan masukan merambat melalui `IoResult`. Jika jawaban
diterima atau dibatalkan, kegagalan pemulihan dikembalikan kepada pemanggil.

Kedua fungsi seleksi mengembalikan indeks berbasis nol. Opsi kosong segera
menghasilkan `Maybe.None` atau daftar kosong. Escape mengembalikan nilai yang
sama. Pada `confirm`, Enter, Escape, dan `n` menjawab `false`, sedangkan `y`
menjawab `true`. Kedua huruf tersebut juga menerima huruf kapital.

`input` dan `password` menggunakan aproksimasi batas grafem dari widget teks.
Misalnya, keduanya memindahkan dan menghapus huruf beserta aksen penggabungnya
secara bersamaan, dan `password` menampilkan satu glif topeng untuk pasangan
tersebut. Enter mengembalikan teks yang telah diedit dan peristiwa Escape
mengembalikan teks kosong.

Terminal dapat mengirim byte awal yang sama untuk tombol Escape, Alt, dan panah.
Pembaca peristiwa menunggu hingga 30 milidetik untuk byte berikutnya. Menekan
Escape sendirian akan membatalkan prompt setelah interval tersebut.

## Aksesibilitas {#accessibility}

```verum
public type SemanticZone is
    | Prompt
    | CommandInput
    | CommandOutput
    | CommandEnd { exit_code: Int }
    | Region { role: Text, label: Text }
    | Live { politeness: Politeness };

public type Politeness is Off | Polite | Assertive;

public fn write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>;
public fn mark_prompt_start(writer: &mut (dyn EscapeWriter))      -> IoResult<()>;
public fn mark_command_input(writer: &mut (dyn EscapeWriter))     -> IoResult<()>;
public fn mark_command_output(writer: &mut (dyn EscapeWriter))    -> IoResult<()>;
public fn mark_command_end(writer: &mut (dyn EscapeWriter), exit_code: Int) -> IoResult<()>;
```

Fungsi-fungsi ini memancarkan urutan OSC 133; shell yang terintegrasi (`iTerm`,
`WezTerm`, `Ghostty`, `Kitty`) menggunakannya untuk semantik scrollback dan
integrasi pembaca layar.
