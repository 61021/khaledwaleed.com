import type { D1Database, R2Bucket } from '@cloudflare/workers-types'
import { error } from '@sveltejs/kit'
import { env } from 'cloudflare:workers'

export interface Bindings {
	db: D1Database
	posters: R2Bucket
}

/** The worker's D1 + R2 bindings; a 503 when the Worker is missing them. */
export function bindings(): Bindings {
	const db = env.DB
	const posters = env.POSTERS
	if (!db || !posters)
		error(503, 'Storage bindings are missing.')
	return { db, posters }
}
