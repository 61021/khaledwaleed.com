import { defineEnvVars } from '@sveltejs/kit/env'

// All optional: without them /music shows its empty state and /manage
// can't fetch TMDB metadata.
const optional = (value: string | undefined): string | undefined => value

export const variables = defineEnvVars({
	SPOTIFY_CLIENT_ID: { schema: optional },
	SPOTIFY_CLIENT_SECRET: { schema: optional },
	SPOTIFY_REFRESH_TOKEN: { schema: optional },
	TMDB_API_KEY: { schema: optional },
})
