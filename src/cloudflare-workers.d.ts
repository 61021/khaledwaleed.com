// The Worker's bindings (wrangler.jsonc); the secrets come from $app/env/private.
declare module 'cloudflare:workers' {
	export const env: {
		DB?: import('@cloudflare/workers-types').D1Database
		POSTERS?: import('@cloudflare/workers-types').R2Bucket
		ACCESS_TEAM_DOMAIN?: string
		ACCESS_AUD?: string
	}
	export function waitUntil(promise: Promise<unknown>): void
}
