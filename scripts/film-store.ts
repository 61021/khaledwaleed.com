/** The film log from a terminal: D1, R2, TMDB and IMDb's ratings file. */
import { execFile } from 'node:child_process'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import process from 'node:process'
import { createInterface } from 'node:readline'
import { promisify } from 'node:util'
import { createGunzip } from 'node:zlib'

const run = promisify(execFile)

const ROOT = path.resolve(import.meta.dirname, '..')
const WRANGLER = path.join(ROOT, 'node_modules/.bin/wrangler')
const DATABASE = 'khaledwaleed'
const BUCKET = 'khaledwaleed-posters'
const WIDTHS = [185, 342, 500, 780] as const
const RATINGS_URL = 'https://datasets.imdbws.com/title.ratings.tsv.gz'
const RATINGS_FILE = path.join(ROOT, 'node_modules/.cache/imdb/title.ratings.tsv.gz')
const DAY = 86_400_000
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789'

export type MediaType = 'movie' | 'tv'

export interface Title {
	tmdbId: number
	type: MediaType
	title: string
	year: number
	format: string
	runtime: number
	genres: string[]
	directors: string[]
	posterPath: string
	imdbId: string
}

export interface Candidate {
	tmdbId: number
	type: MediaType
	title: string
	year: number
}

export interface ImdbRating {
	rating: number
	votes: number
}

type Json = Record<string, unknown>

export function loadEnv(): void {
	const file = path.join(ROOT, '.env')
	if (existsSync(file))
		process.loadEnvFile(file)
	for (const name of ['TMDB_API_KEY', 'CLOUDFLARE_ACCOUNT_ID']) {
		if (!process.env[name])
			throw new Error(`${name} is missing: set it in .env`)
	}
}

export function quote(value: string | number): string {
	return typeof value === 'number'
		? String(value)
		: `'${value.replaceAll('\'', '\'\'')}'`
}

export function newId(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(15))
	return Array.from(bytes, b => ALPHABET[b % ALPHABET.length]).join('')
}

/** Cloudflare's API drops a request now and then ("fetch failed"): try three times. */
async function wrangler(args: string[], attempt = 1): Promise<string> {
	try {
		const { stdout } = await run(WRANGLER, args, { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 })
		return stdout
	}
	catch (err) {
		if (attempt === 3)
			throw err
		await new Promise(resolve => setTimeout(resolve, 2000 * attempt))
		return wrangler(args, attempt + 1)
	}
}

/** Run SQL on the live database; rows of the last statement come back. */
export async function d1<T = Json>(sql: string): Promise<T[]> {
	const out = await wrangler([
		'd1',
		'execute',
		DATABASE,
		'--remote',
		'--json',
		'--command',
		sql,
	])
	const blocks = JSON.parse(out.slice(out.indexOf('['))) as { results?: T[] }[]
	return blocks.at(-1)?.results ?? []
}

/** Many statements at once, as a file import: nothing comes back. */
export async function d1Batch(statements: string[]): Promise<void> {
	const file = path.join(tmpdir(), `film-log-${newId()}.sql`)
	await writeFile(file, statements.join('\n'))
	try {
		await wrangler([
			'd1',
			'execute',
			DATABASE,
			'--remote',
			'--yes',
			'--file',
			file,
		])
	}
	finally {
		await rm(file, { force: true })
	}
}

async function tmdb(route: string): Promise<Json> {
	const join = route.includes('?')
		? '&'
		: '?'
	const r = await fetch(`https://api.themoviedb.org/3${route}${join}api_key=${process.env.TMDB_API_KEY}`)
	if (!r.ok)
		throw new Error(`TMDB answered ${r.status} for ${route.split('?')[0]}`)
	return (await r.json()) as Json
}

function names(list: unknown): string[] {
	return Array.isArray(list)
		? list.map(x => (x as Json).name as string).filter(Boolean)
		: []
}

export async function search(query: string, type?: MediaType): Promise<Candidate[]> {
	const data = await tmdb(`/search/multi?query=${encodeURIComponent(query)}&include_adult=false`)
	return ((data.results as Json[]) ?? [])
		.filter(x => (x.media_type === 'movie' || x.media_type === 'tv') && (!type || x.media_type === type))
		.map(x => ({
			tmdbId: x.id as number,
			type: x.media_type as MediaType,
			title: String(x.title ?? x.name ?? ''),
			year: Number(String(x.release_date ?? x.first_air_date ?? '').slice(0, 4)) || 0,
		}))
}

export async function imdbIdOf(type: MediaType, tmdbId: number): Promise<string> {
	const ids = await tmdb(`/${type}/${tmdbId}/external_ids`)
	return String(ids.imdb_id ?? '')
}

/** The same snapshot /manage stores, plus the IMDb id. */
export async function details(type: MediaType, tmdbId: number): Promise<Title> {
	const extra = type === 'movie'
		? 'credits,external_ids'
		: 'external_ids'
	const d = await tmdb(`/${type}/${tmdbId}?append_to_response=${extra}`)
	const crew = ((d.credits as Json | undefined)?.crew as Json[] | undefined) ?? []
	const movie = type === 'movie'
	return {
		tmdbId,
		type,
		title: String((movie ? d.title : d.name) ?? ''),
		year: Number(String((movie ? d.release_date : d.first_air_date) ?? '').slice(0, 4)) || 0,
		format: movie
			? 'Movie'
			: /miniseries/i.test(String(d.type ?? ''))
				? 'TV Mini Series'
				: 'TV Series',
		runtime: Number(movie ? d.runtime : (d.episode_run_time as number[] | undefined)?.[0]) || 0,
		genres: names(d.genres),
		directors: movie
			? crew.filter(c => c.job === 'Director').map(c => String(c.name))
			: names(d.created_by),
		posterPath: String(d.poster_path ?? ''),
		imdbId: String((d.external_ids as Json | undefined)?.imdb_id ?? ''),
	}
}

/** Copy a TMDB poster into the bucket at every stored width; returns the filename. */
export async function storePoster(recordId: string, posterPath: string): Promise<string> {
	const file = posterPath.slice(1)
	const dir = path.join(tmpdir(), `film-log-${recordId}`)
	await mkdir(dir, { recursive: true })
	try {
		await Promise.all(WIDTHS.map(async (width) => {
			const r = await fetch(`https://image.tmdb.org/t/p/w${width}${posterPath}`)
			if (!r.ok)
				throw new Error(`TMDB answered ${r.status} for w${width}${posterPath}`)
			const local = path.join(dir, `w${width}-${file}`)
			await writeFile(local, new Uint8Array(await r.arrayBuffer()))
			await wrangler([
				'r2',
				'object',
				'put',
				`${BUCKET}/films/${recordId}/w${width}/${file}`,
				'--file',
				local,
				'--content-type',
				r.headers.get('content-type') ?? 'image/jpeg',
				'--cache-control',
				'public, max-age=31536000, immutable',
				'--remote',
			])
		}))
	}
	finally {
		await rm(dir, { recursive: true, force: true })
	}
	return file
}

/** IMDb's daily ratings file, kept for a day; only the asked-for ids are read out. */
export async function imdbRatings(ids: Iterable<string>): Promise<Map<string, ImdbRating>> {
	const wanted = new Set([...ids].filter(Boolean))
	const found = new Map<string, ImdbRating>()
	if (!wanted.size)
		return found
	if (!existsSync(RATINGS_FILE) || Date.now() - statSync(RATINGS_FILE).mtimeMs > DAY) {
		const r = await fetch(RATINGS_URL)
		if (!r.ok)
			throw new Error(`IMDb answered ${r.status} for the ratings file`)
		await mkdir(path.dirname(RATINGS_FILE), { recursive: true })
		await writeFile(RATINGS_FILE, new Uint8Array(await r.arrayBuffer()))
	}
	const lines = createInterface({
		input: createReadStream(RATINGS_FILE).pipe(createGunzip()),
	})
	for await (const line of lines) {
		const [id, rating, votes] = line.split('\t')
		if (wanted.has(id)) {
			found.set(id, {
				rating: Number(rating),
				votes: Number(votes),
			})
		}
	}
	return found
}
