// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		interface Locals {
			/** The Cloudflare Access identity on /manage and /api/manage. */
			owner?: string
		}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}

	/** The colo-local Workers cache (see #lib/server/edge-cache). */
	interface CacheStorage {
		readonly default: Cache
	}
}

export {}
