<svg
  class="rose"
  aria-hidden="true"
  viewBox="-57 -69 114 126"
  fill="none"
  stroke="currentColor"
  stroke-linejoin="round"
>
  <g stroke-width="1.3">
    <circle r="38" />
    <circle r="33" stroke-width="4" stroke-dasharray="1.2 3.12" />
    <circle r="29" />
  </g>
  {#each [0, 90, 180, 270] as deg}
    <g transform={'rotate(' + deg + ')'}>
      <path d="M0 -13 24 -24 13 0Z" fill="#182724" />
      <path d="M24 -24 0 0 13 0Z" fill="currentColor" />
    </g>
  {/each}
  {#each [0, 90, 180, 270] as deg}
    <g transform={'rotate(' + deg + ')'}>
      <path d="M-8 -8 0 -52 8 -8 0 0Z" fill="#182724" stroke-width="1.4" />
      <path d="M0 -52 8 -8 0 0Z" fill="currentColor" />
    </g>
  {/each}
  <circle r="6" fill="#182724" stroke-width="2" />
  <circle r="2" fill="currentColor" />
  <text
    x="0"
    y="-55"
    text-anchor="middle"
    stroke="none"
    fill="currentColor"
    font-size="18"
    font-family="Georgia,serif"
    font-weight="bold"
  >
    N
  </text>
</svg>
