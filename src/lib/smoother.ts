// The glide: GSAP's ScrollSmoother carrying the museum's and the
// showcase's scroll on a short catch-up (0.5s), subtle enough to read as
// weight rather than syrup. Desktop pointers only: touch compositors
// already glide, and pinning the wrapper on phones buys jank for
// nothing; reduced-motion visitors are never smoothed at all. GSAP
// loads on demand so no first paint carries it.
import type { ScrollSmoother } from 'gsap/ScrollSmoother'

let smoother: ScrollSmoother | undefined
let refreshTriggers: (() => void) | undefined
let epoch = 0

/**
 * Mounts the glide over a frame. Returns its disposer; call it when
 * the wrapper leaves the DOM (the layout's effect does).
 */
export function mountSmoother(wrapper: HTMLElement, content: HTMLElement): () => void {
	const token = ++epoch
	const wants
		= matchMedia('(pointer: fine)').matches
			&& !matchMedia('(prefers-reduced-motion: reduce)').matches
	if (wants) {
		void (async () => {
			const [{ gsap }, { ScrollTrigger }, { ScrollSmoother: Smoother }] = await Promise.all([
				import('gsap'),
				import('gsap/ScrollTrigger'),
				import('gsap/ScrollSmoother'),
			])
			// A navigation into /studies can outrun the import.
			if (token !== epoch || !wrapper.isConnected)
				return
			gsap.registerPlugin(ScrollTrigger, Smoother)
			// Before create(), not after: app.css flips scroll-behavior to
			// auto under this attribute, and ScrollTrigger caches the
			// computed value at init — registered against `smooth`, it
			// re-stamps an inline `smooth` after every refresh, a second
			// clock under the same wheel.
			document.documentElement.setAttribute('data-smoother', '')
			smoother = Smoother.create({
				wrapper,
				content,
				smooth: 0.5,
				effects: false,
			})
			refreshTriggers = () => ScrollTrigger.refresh()
		})()
	}
	// A section link or a find in page scrolls the pinned wrapper itself,
	// which the window's bar can't undo: the top of the room goes out of
	// reach. Same spot, handed over to the smoother.
	const reclaim = (): void => {
		if (!smoother || !wrapper.scrollTop)
			return
		const top = smoother.scrollTop() + wrapper.scrollTop
		const end = document.documentElement.scrollHeight - window.innerHeight
		wrapper.scrollTop = 0
		smoother.scrollTop(Math.min(top, end))
	}
	wrapper.addEventListener('scroll', reclaim)
	return () => {
		wrapper.removeEventListener('scroll', reclaim)
		if (token !== epoch)
			return
		epoch++
		document.documentElement.removeAttribute('data-smoother')
		smoother?.kill()
		smoother = undefined
		refreshTriggers = undefined
		// kill() can leave the body's synthetic height and the inline
		// scroll-behavior GSAP stamps on the body; the next world scrolls
		// its own content under its own CSS. The root's inline `auto`
		// stays: the navigation unmounting this frame set it for its jump
		// to the top and clears it itself (+layout onNavigate); dropped
		// here, html's smooth turns that jump into a glide.
		document.body.style.removeProperty('height')
		document.body.style.removeProperty('scroll-behavior')
	}
}

/**
 * Squares the glide with the router's scroll reset: re-measures the new
 * room, then snaps the content transform to wherever the native bar
 * landed (0 forward, the restored seat on back/forward). Without this
 * the transform eases toward the reset, an eased scroll still running
 * when the new room appears. Call it while the old room's copy still
 * covers the stage.
 */
export function snapSmoother(): void {
	if (!smoother)
		return
	refreshTriggers?.()
	smoother.scrollTop(window.scrollY)
}

/**
 * Lands an element at the top of the window, scroll margin included, at
 * once or on the page's own easing. scrollIntoView alone moves nothing
 * under the glide: its wrapper is pinned, and only the smoother can move
 * what is inside.
 */
export function jumpTo(el: HTMLElement, eased = false): void {
	if (!smoother) {
		el.scrollIntoView({
			block: 'start',
			behavior: eased
				? 'auto'
				: 'instant',
		})
		return
	}
	refreshTriggers?.()
	const top = smoother.offset(el, `top ${getComputedStyle(el).scrollMarginTop}`)
	if (eased)
		window.scrollTo(0, top)
	else smoother.scrollTop(top)
}
