import type { Handle } from '@sveltejs/kit/hooks'
import { dev } from '$app/env'
import { env } from 'cloudflare:workers'
import { accessOwner } from '#lib/server/access.ts'
import { withEdgeCache } from '#lib/server/edge-cache.ts'
import { roomBg, roomForPath } from '#lib/site.ts'

// Gone-but-indexed URLs. Cloudflare's _redirects file never fires here
// (it only covers static assets; the worker owns every page path), so
// the 301s must come from the app itself.
const redirects: Record<string, string> = {
	// /now was removed; send old links (and indexed URLs) home.
	'/now': '/',
	// Essays that lived briefly at these slugs and were unpublished.
	'/writing/absurdism-without-nihilism': '/writing',
	'/writing/in-defense-of-melancholy': '/writing',
	'/writing/software-you-can-leave-alone': '/writing',
	'/writing/it-hasnt-happened-yet': '/writing',
	// The Bun-on-Cloudflare essay was pulled 2026-08-22; the URL is indexed.
	'/writing/bun-on-cloudflare-pages': '/writing',
	// /cv lived for an afternoon; the CV now lives on Story.
	'/cv': '/story',
	// About was renamed Story (2026-08-11); the old URL is widely indexed.
	'/about': '/story',
	// Tools lived at /uses until 2026-08-15; the old address is indexed.
	'/uses': '/tools',
	// The craft wall was renamed Showcase (2026-10-24); its old link was shared.
	'/craft': '/showcase',
	// The studies opened as the creative space (/space) and were renamed
	// 2026-09-23; every study under it moves with the prefix rule below.
	'/space': '/studies',
	// Asked for by feed readers and crawlers that never parse the <head>.
	'/favicon.ico': '/icon-192.png',
	'/feed': '/rss.xml',
	'/feed.xml': '/rss.xml',
	'/rss': '/rss.xml',
}

// Whole branches that moved; the path keeps everything past the prefix.
const movedPrefixes: [string, string][] = [
	['/space/', '/studies/'],
]

// Rooms hidden for now, links removed everywhere but the pages kept intact.
// 302 rather than 301 so nothing caches the detour while they're offstage.
const hidden: Record<string, string> = {
	'/library': '/likes',
	'/music': '/likes',
}

// Mirrors the root _headers file, which only reaches the static pipeline
// (prerendered pages, assets); worker-rendered responses (/music, /manage,
// /api/*, these 301s) must carry the security headers themselves.
const securityHeaders: Record<string, string> = {
	'X-Content-Type-Options': 'nosniff',
	'X-Frame-Options': 'SAMEORIGIN',
	'Referrer-Policy': 'strict-origin-when-cross-origin',
	'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
	'Cross-Origin-Opener-Policy': 'same-origin',
	'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
}

function withSecurityHeaders(response: Response) {
	for (const [header, value] of Object.entries(securityHeaders)) {
		if (!response.headers.has(header))
			response.headers.set(header, value)
	}
	return response
}

// Cloudflare Access fronts these paths; the worker still checks the JWT so a
// loosened Access policy (or a path it misses) never opens the film log.
function isOwnerOnly(path: string): boolean {
	return path === '/manage' || path.startsWith('/manage/') || path.startsWith('/api/manage/') || path.startsWith('/api/tmdb/')
}

// Stamp the per-page room palette into the served HTML so the first paint
// (and no-JS visitors) get the right colors instead of a navy→warm flash.
// app.html ships data-room="home" / theme-color #0a1220 as placeholders.
export const handle: Handle = async ({ event, resolve }) => {
	const path = event.url.pathname.replace(/\/+$/, '') || '/'
	if (isOwnerOnly(path)) {
		const owner = dev
			? 'dev@localhost'
			: await accessOwner(
					event.request.headers.get('cf-access-jwt-assertion') ?? event.cookies.get('CF_Authorization'),
					env.ACCESS_TEAM_DOMAIN,
					env.ACCESS_AUD,
				)
		if (!owner) {
			return withSecurityHeaders(
				new Response('Sign in required', {
					status: 401,
					headers: { 'cache-control': 'no-store' },
				}),
			)
		}
		event.locals.owner = owner
	}
	const moved = movedPrefixes.find(([from]) => path.startsWith(from))
	const target = redirects[path] ?? (moved
		? path.replace(moved[0], moved[1])
		: undefined)
	if (target) {
		return withSecurityHeaders(new Response(null, {
			status: 301,
			headers: { location: target },
		}))
	}
	const detour = hidden[path]
	if (detour) {
		return withSecurityHeaders(new Response(null, {
			status: 302,
			headers: { location: detour },
		}))
	}

	const room = event.route.id === null
		? '404'
		: roomForPath(event.url.pathname)
	const render = async (): Promise<Response> => {
		let buffer = ''
		const response = await resolve(event, {
			transformPageChunk: ({ html, done }) => {
				buffer += html
				if (!done)
					return ''
				const stamped = buffer.replace('data-room="home"', `data-room="${room}"`)
				// The showcase follows the visitor's light or dark setting,
				// and so does the browser chrome around it.
				if (room === 'showcase') {
					return stamped
						.replace('<meta name="theme-color" content="#0a1220" />', '<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0a0a0a" /><meta name="theme-color" media="(prefers-color-scheme: light)" content="#fafafa" />')
						.replace('<meta name="color-scheme" content="dark" />', '<meta name="color-scheme" content="dark light" />')
				}
				return stamped.replace('content="#0a1220"', `content="${roomBg[room] ?? '#0a1220'}"`)
			},
		})
		return withSecurityHeaders(response)
	}
	// The live rooms answer from the colo cache (see edge-cache.ts);
	// every other path renders straight through.
	return withEdgeCache(event, render)
}
