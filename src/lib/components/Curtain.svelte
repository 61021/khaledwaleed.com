<script lang='ts'>
	import { onMount } from 'svelte'
	import { curtain } from '#lib/curtain.ts'

	// One performance per full arrival: the layout survives client-side
	// navigation, so this component never remounts (and never replays)
	// mid-visit. The timeline itself is pure CSS and runs from the first
	// SSR paint, before hydration; this timer only strikes the set once
	// the show is over.
	let struck = $state(false)

	// Unless the house calls for an encore (the Konami code, the palette's
	// hidden entry): the same cloth comes back for one close-and-part.
	let encore = $state(false)
	let encoreTimer: ReturnType<typeof setTimeout>

	onMount(() => {
		const timer = setTimeout(() => (struck = true), 2400)
		const unregister = curtain.register(() => {
			// The overture, or a running encore, finishes uninterrupted.
			if (!struck || encore)
				return
			encore = true
			encoreTimer = setTimeout(() => (encore = false), 2900)
		})
		return () => {
			clearTimeout(timer)
			clearTimeout(encoreTimer)
			unregister()
		}
	})
</script>

{#if !struck || encore}
	<div class={['curtain', encore && 'encore']} aria-hidden='true'>
		<div class='veil'></div>
		<div class='panel drape drape-left'></div>
		<div class='panel drape drape-right'></div>
	</div>
{/if}

<style>
	/* The overture: a short hold, part the velvet, bring the house
	   lights up. Timings come from the --curtain-* score in app.css.
	   Nothing waits behind the cloth: the room is already hung when
	   the panels part. The cloth is cut from the room's own --bg
	   (home's deep navy at the front door); no pelmet (a CSS scallop
	   row always read as cut paper) and no monogram, just two full
	   drops and the seam. */
	.curtain {
		position: fixed;
		inset: 0;
		z-index: 110;
		overflow: hidden;
		pointer-events: none;
	}

	/* House lights: the parting reveals a darkened stage that brightens
	   through the sweep rather than cutting straight to the page. */
	.veil {
		position: absolute;
		inset: 0;
		background: color-mix(in oklab, black 55%, var(--bg));
		opacity: 0.92;
		animation: house-lights var(--curtain-sweep) ease-in-out var(--curtain-hold) both;
	}

	/* The cloth itself (.drape) lives in app.css: the phone menu hangs
	   the same velvet. */
	.panel {
		animation: part var(--curtain-sweep) cubic-bezier(0.72, 0, 0.22, 1) var(--curtain-hold) both;
	}

	@keyframes part {
		to {
			transform: translateX(calc(var(--dir) * 104%));
		}
	}

	@keyframes house-lights {
		to {
			opacity: 0;
		}
	}

	/* The encore: same cloth, opposite choreography. The panels enter
	   from the wings, hold the house dark a beat, then part again; the
	   veil dims and lifts under them. One keyframe ride per panel (close
	   at 0-38%, hold to 57%, part to 100% of 2800ms), segment curves set
	   inside the keyframes, so the whole figure stays one composited
	   pass; the strike timer in the script runs 100ms past it. */
	.encore .veil {
		animation: encore-lights 2800ms linear both;
	}

	.encore .panel {
		animation: encore-part 2800ms both;
	}

	@keyframes encore-part {
		0% {
			transform: translateX(calc(var(--dir) * 104%));
			animation-timing-function: cubic-bezier(0.55, 0, 0.3, 1);
		}

		38% {
			transform: translateX(0);
			animation-timing-function: linear;
		}

		57% {
			transform: translateX(0);
			animation-timing-function: cubic-bezier(0.72, 0, 0.22, 1);
		}

		100% {
			transform: translateX(calc(var(--dir) * 104%));
		}
	}

	@keyframes encore-lights {
		0% {
			opacity: 0;
		}

		38% {
			opacity: 0.92;
		}

		57% {
			opacity: 0.92;
		}

		100% {
			opacity: 0;
		}
	}

	/* No overture for reduced motion or print. */
	@media (prefers-reduced-motion: reduce), print {
		.curtain {
			display: none;
		}
	}

	/* Nor for a reload or a back/forward return (app.html stamps
	   data-navigated before first paint); the encore still answers. */
	:global(html[data-navigated]) .curtain:not(.encore) {
		display: none;
	}
</style>
