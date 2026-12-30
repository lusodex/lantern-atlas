<script lang="ts">
  import { onMount, tick } from 'svelte';
  import {
    Eye,
    EyeOff,
    Map as MapIcon,
    ChevronDown,
    Download,
    Check,
    CircleCheck,
    Columns2,
    RotateCcw,
    Keyboard,
    X,
    PenLine,
    TriangleAlert,
    LoaderCircle,
    LockKeyhole
  } from '@lucide/svelte';
  import MapEditor from './lib/MapEditor.svelte';
  import Preview from './lib/Preview.svelte';
  import Inspector from './lib/Inspector.svelte';
  import {
    bellwater,
    forPlayers,
    newPin,
    title,
    type Editor,
    type Pin,
    type Point
  } from './lib/atlas.ts';
  import { Autosave, load, download, desktop } from './lib/storage.ts';
  import { handout } from './lib/handout.ts';

  let editor = $state.raw<Editor>({ pins: [], selected: '' });
  const pin = $derived(editor.pins.find((p) => p.id === editor.selected));
  const locations = $derived(forPlayers(editor.pins));
  let view = $state<'editor' | 'player' | 'compare'>('editor');
  let atlasMenu = $state(false),
    ready = $state(false),
    busy = $state(false),
    exporting = $state(false);
  let failure = $state(''),
    loadError = $state(''),
    message = $state(''),
    exportError = $state('');
  let timer: ReturnType<typeof setTimeout>;
  let map: MapEditor | undefined = $state(),
    panel: Inspector | undefined = $state();
  let dialog: HTMLDialogElement,
    modal = $state<'reset' | 'shortcuts' | 'delete'>('shortcuts');
  let past = $state.raw<Editor[]>([]),
    future = $state.raw<Editor[]>([]);
  let lastEdit = { key: '', time: 0 };
  const store = new Autosave((err) => {
    busy = false;
    failure = err ?? '';
  });
  onMount(() => {
    let unbind: (() => void) | undefined;
    async function start() {
      try {
        const saved = await load();
        store.revision = saved.revision;
        const pins = saved.revision === 0 ? bellwater() : saved.pins;
        editor = { pins, selected: pins[0]?.id ?? '' };
        unbind = await store.protectClose();
        if (!saved.revision) persist();
        ready = true;
      } catch (err) {
        loadError = String(err);
      }
    }
    void start();
    return () => {
      unbind?.();
      clearTimeout(timer);
    };
  });

  function persist() {
    busy = true;
    store.queue(editor.pins);
  }
  function update(pins: Pin[], selected = editor.selected, field = '') {
    const now = Date.now();
    if (!field || lastEdit.key !== field || now - lastEdit.time > 1200)
      past = [...past.slice(-79), editor];
    lastEdit = { key: field, time: now };
    future = [];
    editor = { pins, selected };
    persist();
  }
  function changeHistory(back: boolean) {
    const from = back ? past : future;
    const next = from.at(-1);
    if (!next) return;
    if (back) {
      past = from.slice(0, -1);
      future = [...future, editor];
    } else {
      past = [...past, editor];
      future = from.slice(0, -1);
    }
    editor = next;
    lastEdit.key = '';
    panel?.reset();
    persist();
  }
  function edit(item: Pin, changes: Partial<Pin>, field = '') {
    update(
      editor.pins.map((p) => (p.id === item.id ? { ...p, ...changes } : p)),
      editor.selected,
      field ? item.id + field : ''
    );
  }
  function move(id: string, point: Point) {
    update(
      editor.pins.map((p) => (p.id === id ? { ...p, ...point } : p)),
      id
    );
  }
  function select(id: string) {
    if (editor.selected !== id) panel?.reset();
    editor = { ...editor, selected: id };
  }
  function focusPin(pin: Pin) {
    select(pin.id);
    map?.showPin(pin);
  }
  async function add(point: Point) {
    const created = newPin(point);
    update([...editor.pins, created], created.id);
    view = 'editor';
    await tick();
    panel?.reset();
    await panel?.rename();
  }
  function show(kind: typeof modal) {
    atlasMenu = false;
    modal = kind;
    dialog.showModal();
  }
  function confirmChange() {
    const pins =
      modal === 'reset' ? bellwater() : editor.pins.filter((p) => p.id !== editor.selected);
    update(pins, pins[0]?.id ?? '');
    if (modal === 'reset') view = 'editor';
    panel?.reset();
    dialog.close();
  }
  async function output() {
    exporting = true;
    exportError = '';
    try {
      const file = await download(await handout(locations));
      if (file) {
        message = desktop ? 'Saved ' + file : 'Downloaded ' + file;
        clearTimeout(timer);
        timer = setTimeout(() => (message = ''), 3200);
      }
    } catch (error) {
      exportError = String(error);
    } finally {
      exporting = false;
    }
  }
  function key(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      atlasMenu = false;
      exportError = '';
    }
    if (dialog.open || view === 'player' || (e.target as HTMLElement).matches('textarea,input'))
      return;
    if (e.key === '?') show('shortcuts');
    if ((e.ctrlKey || e.metaKey) && ['z', 'y'].includes(e.key.toLowerCase())) {
      e.preventDefault();
      changeHistory(e.key.toLowerCase() === 'z' && !e.shiftKey);
    }
  }
</script>

<svelte:window
  onkeydown={key}
  onpointerdown={(e) => {
    if (!(e.target as HTMLElement).closest('.atlas')) atlasMenu = false;
  }}
/>

<header>
  <div class="brand"><img alt="" src="./lantern.svg" />Lantern Atlas</div>
  <div class="atlas">
    <button class="map-switch" aria-expanded={atlasMenu} onclick={() => (atlasMenu = !atlasMenu)}>
      <MapIcon size={17} />Bellwater<ChevronDown size={15} />
    </button>
    {#if atlasMenu}
      <div class="menu">
        <button onclick={() => show('shortcuts')}><Keyboard size={17} />Keyboard shortcuts</button>
        <button onclick={() => show('reset')} disabled={!ready}>
          <RotateCcw size={16} />Restore sample map
        </button>
      </div>
    {/if}
  </div>
  <nav aria-label="View">
    <button
      class={{ current: view === 'editor' }}
      aria-pressed={view === 'editor'}
      onclick={() => (view = 'editor')}
    >
      <PenLine size={17} />Editor
    </button>
    <button
      class={{ current: view === 'player' }}
      aria-pressed={view === 'player'}
      onclick={() => (view = 'player')}
    >
      <Eye size={18} />Player preview
    </button>
    <button
      class={{ current: view === 'compare' }}
      aria-label="Compare views"
      title="Compare editor and player handout"
      aria-pressed={view === 'compare'}
      onclick={() => (view = 'compare')}
    >
      <Columns2 size={17} />
    </button>
  </nav>
  <div class="actions">
    {#if ready && !failure}
      <span
        class="saved"
        title={desktop ? 'Stored on this computer in SQLite' : 'Saved in this browser on this device'}
      >
        {#if busy}<LoaderCircle size={16} class="spinner" />Saving…{:else}<CircleCheck
            size={16}
          />Saved locally{/if}
      </span>
    {/if}
    <button
      class="export"
      disabled={!ready || exporting}
      title="Export player handout"
      aria-label="Export PNG"
      onclick={output}
    >
      {#if exporting}<LoaderCircle class="spinner" size={18} />{:else}<Download size={18} />{/if}
      <span>Export PNG</span>
    </button>
  </div>
</header>

{#if loadError}
  <div class="failure" role="alert">
    Could not open Bellwater. {loadError}<button onclick={() => location.reload()}>Retry</button>
  </div>
{:else if ready}
  <main class={{ compare: view === 'compare', player: view === 'player' }}>
    {#if view !== 'player'}
      <div class="left">
        <MapEditor
          bind:this={map}
          pins={editor.pins}
          selected={editor.selected}
          {move}
          {add}
          {select}
          undo={() => changeHistory(true)}
          redo={() => changeHistory(false)}
          canUndo={past.length > 0}
          canRedo={future.length > 0}
        />
        {#if view === 'compare' && pin}
          {const active = $derived(pin)}
          <section class="compare-edit">
            <h2>{title(pin)}</h2>
            <button
              class={['reveal', { public: pin.revealed }]}
              onclick={() => edit(active, { revealed: !active.revealed })}
            >
              {#if pin.revealed}<EyeOff size={17} />Hide from players{:else}<Eye size={17} />Reveal to
                players{/if}
            </button>
            <p><Eye size={16} />{pin.caption || 'No public caption'}</p>
            <p><LockKeyhole size={16} />{pin.note || 'No private note'}</p>
          </section>
        {/if}
      </div>
    {/if}
    {#if view === 'editor'}
      <Inspector
        bind:this={panel}
        pins={editor.pins}
        {pin}
        {edit}
        {focusPin}
        remove={() => show('delete')}
        add={() => map?.place()}
      />
    {:else}
      <Preview {locations} split={view === 'compare'} />
    {/if}
  </main>
{:else}
  <div class="loading"><LoaderCircle class="spinner" /> Opening Bellwater…</div>
{/if}

{#if failure}
  <div class="failure" role="alert">
    <TriangleAlert size={20} />Not saved. {failure}
    <button onclick={() => store.flush()}>Retry</button>
    <button
      onclick={() => {
        if (window.confirm('Discard unsaved changes and load the saved copy?')) {
          store.pending = undefined;
          location.reload();
        }
      }}
    >
      Reload
    </button>
  </div>
{:else if exportError}
  <div class="failure" role="alert">
    Could not export. {exportError}<button aria-label="Dismiss" onclick={() => (exportError = '')}>
      <X size={18} />
    </button>
  </div>
{:else if message}
  <div class="toast" role="status"><Check size={18} />{message}</div>
{/if}
<dialog bind:this={dialog} aria-labelledby="heading">
  <button class="icon close" aria-label="Close" onclick={() => dialog.close()}>
    <X size={19} />
  </button>
  {#if modal === 'shortcuts'}
    <h2 id="heading">Keyboard shortcuts</h2>
    <dl>
      <dt>Select pins / Pan</dt>
      <dd>V / H</dd>
      <dt>Add pin at center</dt>
      <dd>P then Enter</dd>
      <dt>Zoom in / out</dt>
      <dd>+ / −</dd>
      <dt>Move focused pin</dt>
      <dd>Arrow keys</dd>
      <dt>Move faster</dt>
      <dd>Shift + arrows</dd>
      <dt>Undo / Redo</dt>
      <dd>Ctrl + Z / Y</dd>
      <dt>Cancel tool</dt>
      <dd>Esc</dd>
    </dl>
  {:else}
    <h2 id="heading">
      {modal === 'delete' ? 'Delete ' + (pin ? title(pin) : 'pin') + '?' : 'Restore Bellwater?'}
    </h2>
    <p>
      {modal === 'delete'
        ? 'This removes the pin, its caption and its private note.'
        : 'Your current pins and notes will be replaced with Old Light and Hidden Cove.'} You can undo this
      while the editor is open.
    </p>
    <div class="choices">
      <button onclick={() => dialog.close()}>Cancel</button>
      <button class="reveal" onclick={confirmChange}>
        {modal === 'delete' ? 'Delete pin' : 'Restore sample'}
      </button>
    </div>
  {/if}
</dialog>
