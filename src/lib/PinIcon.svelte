<script lang="ts">
  import {
    Lighthouse,
    Waves,
    Landmark,
    Castle,
    Anchor,
    Tent,
    Trees,
    Skull,
    Star,
    Flag,
    Gem,
    MapPin
  } from '@lucide/svelte';
  import type { SymbolName } from './atlas.ts';
  const icons = {
    Lighthouse,
    Waves,
    Landmark,
    Castle,
    Anchor,
    Tent,
    Trees,
    Skull,
    Star,
    Flag,
    Gem,
    MapPin
  };
  let { name, size = 20 }: { name: SymbolName; size?: number } = $props();
  const Icon = $derived(icons[name]);
</script>

<Icon {size} strokeWidth={1.8} />
