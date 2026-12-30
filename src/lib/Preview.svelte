<script lang="ts">
  import { handout } from './handout.ts';
  import type { PublicPin } from './atlas.ts';
  import { ZoomIn, ZoomOut } from '@lucide/svelte';
  let { locations, split = false }: { locations: PublicPin[]; split?: boolean } = $props();
  let enlarged = $state(false),
    error = $state(''),
    container: HTMLDivElement;
  const signature = $derived(JSON.stringify(locations));
  $effect(() => {
    const current: PublicPin[] = JSON.parse(signature);
    let stale = false;
    error = '';
    container.replaceChildren();
    handout(current)
      .then((canvas) => {
        if (stale) return;
        canvas.setAttribute('role', 'img');
        canvas.setAttribute(
          'aria-label',
          'Bellwater player handout. ' +
            current.map((p) => p.number + '. ' + p.name + ' ' + p.caption).join(' ')
        );
        container.replaceChildren(canvas);
      })
      .catch((reason) => {
        if (!stale) error = String(reason);
      });
    return () => {
      stale = true;
    };
  });
</script>

<section aria-label="Player handout" class={['preview', { split }]}>
  <div class="preview-heading">
    <h2>Player handout</h2>
    <span>{locations.length} revealed</span>
    <button
      class="icon"
      aria-label={enlarged ? 'Fit preview' : 'Enlarge preview'}
      title={enlarged ? 'Fit preview' : 'Enlarge preview'}
      onclick={() => (enlarged = !enlarged)}
    >
      {#if enlarged}<ZoomOut size={19} />{:else}<ZoomIn size={19} />{/if}
    </button>
  </div>
  {#if error}<p role="alert">{error}</p>{/if}
  <div class={['sheet', { enlarged }]} bind:this={container}></div>
  {#if !locations.length}<p>No locations revealed yet.</p>{/if}
</section>
