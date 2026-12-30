<script lang="ts">
  import {
    MousePointer2,
    Hand,
    MapPinPlus,
    Minus,
    Plus,
    Scan,
    Layers,
    Undo2,
    Redo2,
    EyeOff,
    Eye,
    X,
    Check
  } from '@lucide/svelte';
  import { clamp, title, type Point, type Pin } from './atlas.ts';
  import PinIcon from './PinIcon.svelte';
  import Compass from './Compass.svelte';
  import map from '../assets/bellwater.png';

  interface Props {
    pins: Pin[];
    selected: string;
    canUndo: boolean;
    canRedo: boolean;
    select: (id: string) => void;
    add: (position: Point) => void;
    move: (id: string, point: Point) => void;
    undo: () => void;
    redo: () => void;
  }
  let { pins, selected, select, add, move, undo, redo, canUndo, canRedo }: Props = $props();
  let viewport: HTMLDivElement;
  let width = $state(0),
    height = $state(0),
    zoom = $state(1);
  let focus = $state({ x: 0.457, y: 0.5 });
  let tool = $state<'select' | 'pan' | 'add'>('select');
  let layers = $state(false),
    labels = $state(true),
    grid = $state(false),
    showHidden = $state(true);
  let drag = $state<{ pointer: number; start: Point; origin: Point; pin?: Pin; moving?: Point }>();
  // Frame both starter landmarks even on tall or ultrawide screens.
  const cover = $derived(Math.min(Math.max(width, height * 1.5), width * 1.5, height * 1.95));
  const fit = $derived(Math.min(width, height * 1.5));
  const mapWidth = $derived(cover * zoom),
    mapHeight = $derived(mapWidth / 1.5);
  const left = $derived(offset(width, mapWidth, focus.x));
  const top = $derived(offset(height, mapHeight, focus.y));
  function offset(view: number, span: number, center: number) {
    return span < view ? (view - span) / 2 : clamp(view / 2 - center * span, view - span, 0);
  }

  export function showPin(pin: Pin) {
    showHidden = true;
    const x = left + pin.x * mapWidth,
      y = top + pin.y * mapHeight;
    if (x < 85 || x > width - 85 || y < 130 || y > height - 60) focus = { x: pin.x, y: pin.y };
  }
  export function place() {
    tool = tool === 'add' ? 'select' : 'add';
    layers = false;
    viewport.focus({ preventScroll: true });
    viewport.scrollIntoView({ block: 'nearest' });
  }
  function begin(event: PointerEvent, pin?: Pin) {
    if (event.button !== 0 || drag) return;
    layers = false;
    const { clientX: x, clientY: y, pointerId: pointer } = event;
    drag = {
      pointer,
      start: { x, y },
      origin: { x: left, y: top },
      pin: tool === 'select' ? pin : undefined
    };
    if (drag.pin) select(drag.pin.id);
    viewport.setPointerCapture(pointer);
  }
  function update(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.pointer) return;
    const dx = event.clientX - drag.start.x,
      dy = event.clientY - drag.start.y;
    if (!drag.moving && Math.hypot(dx, dy) < 4) return;
    const pin = drag.pin;
    if (pin) {
      drag.moving = { x: clamp(pin.x + dx / mapWidth), y: clamp(pin.y + dy / mapHeight) };
    } else {
      drag.moving = { x: dx, y: dy };
      focus = {
        x: (width / 2 - drag.origin.x - dx) / mapWidth,
        y: (height / 2 - drag.origin.y - dy) / mapHeight
      };
    }
  }
  function finish(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.pointer) return;
    if (drag.moving && drag.pin) move(drag.pin.id, drag.moving);
    else if (!drag.moving && tool === 'add') {
      const rect = viewport.getBoundingClientRect();
      const x = (event.clientX - rect.left - left) / mapWidth,
        y = (event.clientY - rect.top - top) / mapHeight;
      if (x >= 0 && y >= 0 && x <= 1 && y <= 1) create({ x, y });
    }
    drag = undefined;
  }
  function create(point: Point) {
    showHidden = true;
    tool = 'select';
    add(point);
  }
  function zoomTo(level: number, x = width / 2, y = height / 2) {
    if (!width || !height) return;
    const scale = clamp(level, fit / cover, 4);
    const next = cover * scale;
    focus = {
      x: (x - left) / mapWidth + (width / 2 - x) / next,
      y: (y - top) / mapHeight + ((height / 2 - y) * 1.5) / next
    };
    zoom = scale;
  }
  function wheelZoom(node: HTMLElement) {
    node.addEventListener('wheel', wheel, { passive: false });
    return () => node.removeEventListener('wheel', wheel);
  }
  function wheel(e: WheelEvent) {
    if (e.ctrlKey) return;
    e.preventDefault();
    const bounds = viewport.getBoundingClientRect();
    zoomTo(
      zoom * Math.exp(-clamp(e.deltaY, -200, 200) * 0.0017),
      e.clientX - bounds.left,
      e.clientY - bounds.top
    );
  }
  function keys(e: KeyboardEvent, pin?: Pin) {
    const delta = e.shiftKey ? 25 : 5;
    const dx = (e.key === 'ArrowRight' ? delta : e.key === 'ArrowLeft' ? -delta : 0) / mapWidth;
    const dy = (e.key === 'ArrowDown' ? delta : e.key === 'ArrowUp' ? -delta : 0) / mapHeight;
    if (dx || dy) {
      e.preventDefault();
      e.stopPropagation();
      if (pin) move(pin.id, { x: clamp(pin.x + dx), y: clamp(pin.y + dy) });
      else
        focus = {
          x: (width / 2 - left) / mapWidth + dx * 5,
          y: (height / 2 - top) / mapHeight + dy * 5
        };
    } else if (e.key === 'Enter' && tool === 'add') {
      e.preventDefault();
      create({ x: (width / 2 - left) / mapWidth, y: (height / 2 - top) / mapHeight });
    }
  }
  function shortcut(event: KeyboardEvent) {
    if (
      (event.target as HTMLElement).matches('input,textarea') ||
      document.querySelector('dialog[open]') ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey
    )
      return;
    if (event.key === 'Escape') {
      layers = false;
      tool = 'select';
      drag = undefined;
    }
    if (event.key === '+' || event.key === '=') zoomTo(zoom * 1.25);
    if (event.key === '-') zoomTo(zoom / 1.25);
    if (event.key.toLowerCase() === 'p') place();
    if (event.key.toLowerCase() === 'h') tool = 'pan';
    if (event.key.toLowerCase() === 'v') tool = 'select';
  }
</script>

<svelte:window onkeydown={shortcut} />

<section class="cartography" aria-label="Bellwater map editor">
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    bind:this={viewport}
    bind:clientWidth={width}
    bind:clientHeight={height}
    class={[
      'viewport',
      { adding: tool === 'add', panning: tool === 'pan', grabbing: !!drag?.moving }
    ]}
    role="application"
    aria-label="Bellwater. Use arrow keys to pan. P and Enter place a pin at center."
    tabindex="0"
    onpointerdown={(e) => begin(e)}
    onpointermove={update}
    onpointerup={finish}
    onpointercancel={() => (drag = undefined)}
    onkeydown={(e) => keys(e)}
    {@attach wheelZoom}
  >
    <div
      class="paper"
      style:width={mapWidth + 'px'}
      style:height={mapHeight + 'px'}
      style:left={left + 'px'}
      style:top={top + 'px'}
    >
      <img
        draggable="false"
        class="harbor"
        alt="Illustrated harbor of Bellwater with a walled port, sailing ships and a lighthouse"
        src={map}
      />
      {#if grid}<div class="grid"></div>{/if}
      {#each pins as pin (pin.id)}
        {const point = $derived(drag?.pin?.id === pin.id && drag.moving ? drag.moving : pin)}
        {const chosen = $derived(selected === pin.id)}
        {#if pin.revealed || showHidden}
          <button
            data-pin={pin.id}
            class={[
              'marker',
              {
                chosen,
                revealed: pin.revealed,
                below: point.y * mapHeight + top < 100,
                nearLeft: point.x * mapWidth + left < 80,
                nearRight: point.x * mapWidth + left > width - 80
              }
            ]}
            style:left={point.x * 100 + '%'}
            style:top={point.y * 100 + '%'}
            aria-label={title(pin) + (pin.revealed ? ', revealed' : ', hidden')}
            aria-pressed={chosen}
            onpointerdown={(e) => {
              e.stopPropagation();
              begin(e, pin);
            }}
            onclick={(e) => {
              if (e.detail === 0) select(pin.id);
            }}
            onkeydown={(e) => keys(e, pin)}
          >
            <span class="drop">
              <svg viewBox="0 0 48 56" aria-hidden="true">
                <path
                  d="M24 54S2 38 2 24a22 22 0 1 1 44 0c0 14-22 30-22 30Z"
                  stroke-width="2.3"
                  stroke-linejoin="round"
                />
              </svg>
              <PinIcon name={pin.icon} size={23} />
            </span>
            {#if labels}<span class="nameplate">
                {#if pin.revealed}<Eye size={14} />{:else}<EyeOff size={14} />{/if}<span>
                  {title(pin)}
                </span>
              </span>{/if}
          </button>
        {/if}
      {/each}
    </div>
  </div>
  <div class="tools">
    <div class="floating toolbar">
      <button
        class={{ active: tool === 'select' }}
        title="Select and move pins (V)"
        aria-label="Select pins"
        aria-pressed={tool === 'select'}
        onclick={() => (tool = 'select')}
      >
        <MousePointer2 size={19} fill={tool === 'select' ? 'currentColor' : 'none'} />
      </button>
      <button
        class={{ active: tool === 'pan' }}
        title="Pan (H)"
        aria-label="Pan"
        aria-pressed={tool === 'pan'}
        onclick={() => (tool = 'pan')}
      >
        <Hand size={19} />
      </button>
      <i></i>
      <button
        class={['add', { active: tool === 'add' }]}
        title="Add pin (P)"
        aria-pressed={tool === 'add'}
        onclick={place}
      >
        <MapPinPlus size={18} />Add pin
      </button>
    </div>
    <div class="floating history">
      <button title="Undo (Ctrl+Z)" aria-label="Undo" onclick={undo} disabled={!canUndo}>
        <Undo2 size={18} />
      </button>
      <button title="Redo (Ctrl+Y)" aria-label="Redo" onclick={redo} disabled={!canRedo}>
        <Redo2 size={18} />
      </button>
    </div>
  </div>
  <div class="options">
    <div class="floating">
      <button
        title="Map layers"
        aria-label="Map layers"
        class={{ active: layers }}
        aria-expanded={layers}
        onclick={() => (layers = !layers)}
      >
        <Layers size={19} />
      </button>
    </div>
    {#if layers}
      <div class="menu">
        <button onclick={() => (labels = !labels)} aria-pressed={labels}>
          Pin labels {#if labels}<Check size={16} />{/if}
        </button>
        <button onclick={() => (showHidden = !showHidden)} aria-pressed={showHidden}>
          Hidden pins {#if showHidden}<Check size={16} />{/if}
        </button>
        <button onclick={() => (grid = !grid)} aria-pressed={grid}>
          Grid {#if grid}<Check size={16} />{/if}
        </button>
      </div>
    {/if}
  </div>
  {#if tool === 'add'}
    <button class="placement floating" onclick={() => (tool = 'select')}>
      Click the map to place a pin <X size={16} />
    </button>
  {/if}
  <div class="zoom floating">
    <button
      aria-label="Zoom out"
      title="Zoom out (−)"
      disabled={zoom <= fit / cover + 0.00001}
      onclick={() => zoomTo(zoom / 1.25)}
    >
      <Minus size={18} />
    </button>
    <button
      title="Reset view"
      aria-label="Reset view"
      onclick={() => {
        zoom = 1;
        focus = { x: 0.457, y: 0.5 };
      }}
    >
      {Math.round(zoom * 100)}%
    </button>
    <button
      aria-label="Zoom in"
      title="Zoom in (+)"
      disabled={zoom >= 4}
      onclick={() => zoomTo(zoom * 1.25)}
    >
      <Plus size={18} />
    </button>
    <i></i>
    <button title="Fit entire map" aria-label="Fit entire map" onclick={() => zoomTo(fit / cover)}>
      <Scan size={18} />
    </button>
  </div>
  <Compass />
</section>
