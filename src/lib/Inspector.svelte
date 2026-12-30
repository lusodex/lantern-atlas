<script lang="ts">
  import { tick } from 'svelte';
  import {
    EyeOff,
    Eye,
    LockKeyhole,
    Pencil,
    MoreHorizontal,
    Trash2,
    MapPinPlus,
    Search,
    X,
    Plus,
    ScrollText,
    Check,
    LocateFixed
  } from '@lucide/svelte';
  import { title, symbols, type Pin } from './atlas.ts';
  import PinIcon from './PinIcon.svelte';
  import lighthouse from '../assets/light.png';
  import cove from '../assets/cove.png';
  import harbor from '../assets/bellwater.png';

  interface Props {
    pins: Pin[];
    pin?: Pin;
    focusPin: (pin: Pin) => void;
    add: () => void;
    edit: (pin: Pin, changes: Partial<Pin>, field?: string) => void;
    remove: (pin: Pin) => void;
  }
  let { pins, pin, focusPin, add, edit, remove }: Props = $props();
  let renaming = $state(false),
    more = $state(false),
    searching = $state(false),
    query = $state('');
  let nameInput = $state<HTMLInputElement>(),
    searchInput = $state<HTMLInputElement>(),
    panel: HTMLElement;
  const results = $derived(
    pins.filter((p) => !searching || title(p).toLowerCase().includes(query.trim().toLowerCase()))
  );

  export async function rename() {
    renaming = true;
    more = false;
    await tick();
    nameInput?.focus();
    nameInput?.select();
  }
  export function reset() {
    more = false;
    renaming = false;
    query = '';
    searching = false;
    if (panel) panel.scrollTop = 0;
  }
  function outside(e: PointerEvent) {
    if (!(e.target as Element)?.closest('.pin-actions')) more = false;
  }
  async function search() {
    searching = !searching;
    query = '';
    if (searching) {
      await tick();
      searchInput?.focus();
    }
  }
</script>

<svelte:window
  onpointerdown={outside}
  onkeydown={(e) => {
    if (e.key === 'Escape') {
      more = false;
      searching = false;
      renaming = false;
    }
  }}
/>
<aside bind:this={panel} aria-label="Location details">
  {#if pin}
    {const active = $derived(pin)}
    <div class={['scene', { custom: pin.id !== 'old-light' && pin.id !== 'hidden-cove' }]}>
      <img
        alt=""
        src={pin.id === 'old-light' ? lighthouse : pin.id === 'hidden-cove' ? cove : harbor}
      />
      <div class="pin-actions">
        <button
          class="icon"
          aria-label="Pin options"
          title="Pin options"
          aria-expanded={more}
          onclick={() => (more = !more)}
        >
          <MoreHorizontal size={21} />
        </button>
        {#if more}
          <div class="menu">
            <span class="eyebrow">Pin icon</span>
            <div class="icons">
              {#each symbols as symbol}
                <button
                  title={symbol}
                  aria-label={symbol}
                  class={{ active: pin.icon === symbol }}
                  onclick={() => {
                    edit(active, { icon: symbol });
                    more = false;
                  }}
                >
                  <PinIcon name={symbol} />
                </button>
              {/each}
            </div>
            <button onclick={() => rename()}><Pencil size={16} />Rename pin</button>
            <button
              onclick={() => {
                more = false;
                focusPin(active);
              }}
            >
              <LocateFixed size={16} />Find on map
            </button>
            <button
              class="danger"
              onclick={() => {
                more = false;
                remove(active);
              }}
            >
              <Trash2 size={16} />Delete pin
            </button>
          </div>
        {/if}
      </div>
      <div class={['visibility', { visible: pin.revealed }]}>
        {#if pin.revealed}<Eye size={14} />Revealed{:else}<EyeOff size={14} />Hidden{/if}
      </div>
      {#if renaming}
        <div class="name-edit">
          <input
            bind:this={nameInput}
            aria-label="Pin name"
            placeholder="Name this pin"
            maxlength="60"
            value={pin.name}
            oninput={(e) => edit(active, { name: e.currentTarget.value }, 'name')}
            onblur={() => (renaming = false)}
            onkeydown={(e) => {
              if (e.key === 'Enter' || e.key === 'Escape') renaming = false;
            }}
          />
          <button class="icon" aria-label="Finish naming" onclick={() => (renaming = false)}>
            <Check size={18} />
          </button>
        </div>
      {:else}
        <h2>
          <button class="pin-name" aria-label="Rename pin" onclick={rename} title={title(pin)}>
            <span>{title(pin)}</span><Pencil size={16} />
          </button>
        </h2>
      {/if}
    </div>
    <div class="details">
      <button
        class={['reveal', { public: pin.revealed }]}
        onclick={() => edit(active, { revealed: !active.revealed })}
      >
        {#if pin.revealed}<EyeOff size={18} />Hide from players{:else}<Eye size={19} />Reveal to
          players{/if}
      </button>
      <label class="field">
        <span><ScrollText size={17} /> Public caption</span>
        <textarea
          aria-label="Public caption"
          maxlength="400"
          rows="2"
          placeholder="What do the players discover?"
          value={pin.caption}
          oninput={(e) => edit(active, { caption: e.currentTarget.value }, 'caption')}></textarea>
      </label>
      <label class="field private">
        <span><LockKeyhole size={16} /> Private note <small>GM only</small></span>
        <textarea
          aria-label="Private note"
          maxlength="4000"
          rows="4"
          placeholder="Secrets, routes, and clues for you…"
          value={pin.note}
          oninput={(e) => edit(active, { note: e.currentTarget.value }, 'note')}></textarea>
      </label>
    </div>
  {:else}
    <div class="no-pins">
      <MapPinPlus size={32} />
      <h2>Mark a discovery</h2>
      <p>Place a hidden pin on Bellwater to start a location.</p>
      <button class="reveal" onclick={add}><Plus size={18} />Add pin</button>
    </div>
  {/if}
  <section class="locations" aria-label="Locations">
    <div class="list-head">
      {#if searching}
        <input
          type="search"
          placeholder="Find a location"
          aria-label="Find a location"
          bind:this={searchInput}
          bind:value={query}
        />
        <button class="icon" aria-label="Close search" onclick={search}><X size={18} /></button>
      {:else}
        <h3>Locations</h3>
        <span class="count">{pins.length}</span>
        <button class="icon" title="Find a location" aria-label="Search locations" onclick={search}>
          <Search size={17} />
        </button>
        <button class="icon" title="Add pin" aria-label="Add a location" onclick={add}>
          <Plus size={19} />
        </button>
      {/if}
    </div>
    {#if searching && !results.length}<p>No matching locations.</p>{/if}
    <div class="entries">
      {#each results as item (item.id)}
        <div class={['entry', { chosen: item.id === pin?.id }]}>
          <button
            class="item"
            title={title(item)}
            aria-pressed={item.id === pin?.id}
            onclick={() => focusPin(item)}
          >
            <PinIcon name={item.icon} size={19} /><span>{title(item)}</span>
          </button>
          <button
            class={['icon', { seen: item.revealed }]}
            aria-label={(item.revealed ? 'Hide ' : 'Reveal ') + title(item)}
            title={item.revealed ? 'Hide from players' : 'Reveal to players'}
            onclick={() => edit(item, { revealed: !item.revealed })}
          >
            {#if item.revealed}<Eye size={17} />{:else}<EyeOff size={17} />{/if}
          </button>
        </div>
      {/each}
    </div>
  </section>
</aside>
