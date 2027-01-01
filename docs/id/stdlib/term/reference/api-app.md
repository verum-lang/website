---
sidebar_position: 2
title: "Referensi API — kerangka kerja aplikasi"
description: "Model, Command, Subscription, run, run_async, prompt interaktif, dan penanda aksesibilitas OSC 133."
status: partial
status_detail: "core-tests/term/app/accessibility berstatus complete dan core-tests/term/app/command berstatus stable di bawah interpreter; core-tests/term/app/{app, prompt, subscription} memiliki cakupan interpreter partial, sementara eksekusi loop event TTY aktif dan paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "6ee9891e9412f363"
slug: "/id/docs/stdlib/term/reference/api-app"
---

# Referensi API — kerangka kerja aplikasi {#api-reference-application-framework}

Semua tipe dan fungsi Lapisan 6 berada di `core.term.app` (diimplementasikan di
seluruh `core.term.app.{app, command, subscription, prompt, accessibility}`).

## Mulai cepat {#quick-start}

Bangun dan gabungkan nilai `Command<Msg>` dan `Subscription<Msg>` bertipe dengan `none()`, `quit()`, `.and(...)`, `interval(...)`, dan `sub_batch(...)`:

```verum
mount core.time.Duration;
mount core.term.app.command.{Command, none, quit};
mount core.term.app.subscription.{
    Subscription, none as sub_none, interval, batch as sub_batch,
};

type Msg is Inc | Tick | Stop;

fn emit_tick() -> Msg { Msg.Tick }

fn main() {
    let c0: Command<Msg> = none();
    let c1: Command<Msg> = quit();
    let combined = c0.and(c1);
    assert(none<Msg>().is_noop());
    assert(!combined.is_noop());

    let sub: Subscription<Msg> = sub_batch([
        sub_none(),
        interval(Duration.from_millis(250), emit_tick),
    ]);
    assert(sub is Subscription.Batch(_));
    print("term app command + subscription ok\n");
}
```

## Protokol `Model` {#model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(@noescape &self) -> Command<Self.Msg> { Command.Noop }
    fn update(@noescape &mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(@noescape &self, @noescape frame: &mut Frame);
    fn handle_event(@noescape &self, event: Event) -> Maybe<Self.Msg> { Maybe.None }
    fn subscriptions(@noescape &self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(@noescape &mut self) {}
};
```

## `AppMessage<Msg>` {#appmessage}

Amplop pesan internal yang dikirimkan ke loop runtime (implementasi `Model`
pengguna hanya mengamati `Self.Msg`):

```verum
public type AppMessage<Msg> is
    | User(Msg)
    | TermEvent(Event)
    | Tick(Instant)
    | Quit;
```

## `Command<Msg>` {#command}

```verum
public type AppFuture<Msg> is protocol {
    fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>;
};

public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)
    | Async(Heap<dyn AppFuture<Msg>>)
    | Batch(List<Command<Msg>>)
    | Sequence(List<Command<Msg>>)
    | Tick(Duration, fn() -> Msg)
    | Quit;

// Pembangun fungsi bebas (diekspor ulang oleh core.term.app)
public fn none<Msg>() -> Command<Msg>;
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>;
public fn task<Msg, F: AppFuture<Msg>>(fut: F) -> Command<Msg>;
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>;
public fn quit<Msg>() -> Command<Msg>;

// Kombinator
implement<Msg> Command<Msg> {
    public fn is_noop(&self) -> Bool;
    public fn and(self, other: Command<Msg>) -> Command<Msg>;   // fan-out; menyerap Noop
    public fn then(self, other: Command<Msg>) -> Command<Msg>;  // serial; meratakan Sequence
}
```

## `Subscription<Msg>` {#subscription}

```verum
public type AppStream<Msg> is protocol {
    fn poll_msg_next(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Maybe<Msg>>;
};

public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);

// Pembangun fungsi bebas yang diekspor ulang oleh `core.term.app`:
public fn sub_none<Msg>() -> Subscription<Msg>;
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>;
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn sub_from_stream<Msg>(s: Heap<dyn AppStream<Msg>>) -> Subscription<Msg>;
public fn sub_batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>;
```

:::note{title="Alias pembangun langganan di core.term.app"}
`core.term.app.subscription` mendefinisikan `none`, `from_stream`, dan `batch`.
Modul payung `core.term.app` mengekspor ulang ketiganya sebagai
**`sub_none`**, **`sub_from_stream`**, dan **`sub_batch`** agar tidak
bertabrakan dengan `core.term.app.command.{none, batch}`.
:::

## Titik masuk {#entry-points}

```verum
/// Titik masuk sinkron — menjalankan loop polling `AppPlan` kooperatif
/// (`noop_context()`) bersama masukan `EventStream` sinkron.
public fn run<M: Model>(model: M) -> IoResult<()>;

/// Titik masuk asinkron — pembungkus `async fn` yang mendelegasikan ke loop
/// polling sinkron yang sama (saat ini memblokir thread pemanggil tanpa menyerahkan kontrol).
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

Prompt interaktif merender sebuah frame sebelum membaca kejadian tombol dari
masukan standar dan memulihkan terminal saat keluar. Kegagalan penyiapan,
penggambaran, masukan, dan pemulihan terminal merambat melalui `IoResult`.

- `select` dan `multi_select` mengembalikan indeks berbasis nol; daftar opsi kosong langsung mengembalikan `Maybe.None` atau daftar kosong tanpa membuka terminal. Menekan Escape membatalkan dengan hasil kosong yang sama.
- Di `confirm`, Enter, Escape, `n`, dan `N` menjawab `false`; `y` dan `Y` menjawab `true`.
- `input` dan `password` menggunakan pendekatan batas grafem (memindahkan dan menghapus karakter dasar bersama tanda penggabungnya, serta menampilkan satu glif topeng per klaster pada `password`). Enter menerima; Escape mengembalikan teks kosong.
- Karena Escape, akor Alt, dan urutan panah berbagi byte awalan `0x1B`, pembaca prompt menunggu hingga 30 ms untuk byte lanjutan sebelum memperlakukan Escape tunggal sebagai pembatalan.

## Aksesibilitas (`core.term.app.accessibility`) {#accessibility-core-term-app-accessibility}

`core.term.app` mengekspor ulang `SemanticZone`, `Politeness`, dan
`write_semantic_zone`. Keempat pembantu praktis `mark_*` di-mount langsung dari
`core.term.app.accessibility`:

```verum
public type SemanticZone is
    | Prompt
    | CommandInput
    | CommandOutput
    | CommandEnd { public exit_code: Int }
    | Region { public role: Text, public label: Text }
    | Live { public politeness: Politeness };

public type Politeness is Off | Polite | Assertive;

public fn write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>;
public fn mark_prompt_start(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_input(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_output(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_end(writer: &mut (dyn EscapeWriter), exit_code: Int) -> IoResult<()>;
```

Fungsi-fungsi ini memancarkan urutan OSC 133 yang dikonsumsi oleh shell dan
emulator terminal (iTerm2, WezTerm, Ghostty, Kitty) untuk pelompatan prompt,
pemilihan keluaran perintah, dan navigasi pembaca layar.
