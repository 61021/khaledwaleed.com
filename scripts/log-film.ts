#!/usr/bin/env node
/**
 * Log one title: node scripts/log-film.ts "The Wild Robot" 8
 * A title already in the log gets another viewing instead.
 */
import type { Candidate, MediaType } from './film-store.ts'
import process from 'node:process'
import { parseArgs } from 'node:util'
import { d1, details, imdbRatings, loadEnv, newId, quote, search, storePoster } from './film-store.ts'

interface Existing {
	id: string
	title: string
	rating: number
	watched: number
}

const USAGE = `usage: node scripts/log-film.ts <title> <score 1-10> [options]
  --year 2024        narrow the search
  --tv | --movie     narrow the search
  --id 1184918       a TMDB id, skips the search (needs --tv for a series)
  --on 2026-11-20    watch date, today when left out
  --note "..."       shown on /films
  --private "..."    never shown on /films
  --dry              look everything up, write nothing`

function fail(message: string): never {
	process.stderr.write(`${message}\n`)
	process.exit(1)
}

function today(): string {
	const now = new Date()
	return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

const { values: opt, positionals } = parseArgs({
	allowPositionals: true,
	options: {
		year: { type: 'string' },
		tv: { type: 'boolean', default: false },
		movie: { type: 'boolean', default: false },
		id: { type: 'string' },
		on: {
			type: 'string',
			default: today(),
		},
		note: { type: 'string', default: '' },
		private: { type: 'string', default: '' },
		dry: { type: 'boolean', default: false },
	},
})

const [query, score] = positionals
const rating = Number(score)
if (!query || !Number.isInteger(rating) || rating < 1 || rating > 10)
	fail(USAGE)
if (!/^\d{4}-\d{2}-\d{2}$/.test(opt.on))
	fail('--on must be yyyy-mm-dd')

loadEnv()

const type: MediaType | undefined = opt.tv
	? 'tv'
	: opt.movie ? 'movie' : undefined

async function pick(): Promise<Candidate> {
	if (opt.id) {
		return {
			tmdbId: Number(opt.id),
			type: type ?? 'movie',
			title: query,
			year: 0,
		}
	}
	const found = (await search(query, type)).filter(c => !opt.year || c.year === Number(opt.year))
	if (!found.length)
		fail(`TMDB has nothing for "${query}"`)
	const exact = found.filter(c => c.title.toLowerCase() === query.toLowerCase())
	if (exact.length === 1 || found.length === 1)
		return exact[0] ?? found[0]
	const list = found.slice(0, 6).map(c => `  --id ${c.tmdbId}${c.type === 'tv'
		? ' --tv'
		: ''}   ${c.title} (${c.year || 'no year'}, ${c.type})`)
	fail(`More than one match for "${query}". Run again with one of:\n${list.join('\n')}`)
}

const chosen = await pick()
const [existing] = await d1<Existing>(
	`SELECT id, title, rating, watched FROM films WHERE tmdbId = ${chosen.tmdbId} AND type = ${quote(chosen.type)}`,
)

if (existing && opt.dry) {
	process.stdout.write(`dry run: ${existing.title} would get viewing ${existing.watched + 1}, ${rating}/10 on ${opt.on}\n`)
	process.exit(0)
}

if (existing) {
	const sets = [
		`rating = ${rating}`,
		'watched = watched + 1',
		`watchedOn = ${quote(opt.on)}`,
		...(opt.note
			? [`notes = ${quote(opt.note)}`]
			: []),
		...(opt.private
			? [`privateNotes = ${quote(opt.private)}`]
			: []),
		'updated = strftime(\'%Y-%m-%dT%H:%M:%fZ\', \'now\')',
	]
	await d1(`UPDATE films SET ${sets.join(', ')} WHERE id = ${quote(existing.id)}`)
	process.stdout.write(`${existing.title}: viewing ${existing.watched + 1}, ${rating}/10 on ${opt.on}\n`)
	process.exit(0)
}

const title = await details(chosen.type, chosen.tmdbId)
const imdb = (await imdbRatings([title.imdbId])).get(title.imdbId)

if (opt.dry) {
	process.stdout.write(`dry run: ${JSON.stringify({
		...title,
		rating,
		watchedOn: opt.on,
		imdb,
	})}\n`)
	process.exit(0)
}

const id = newId()
const poster = title.posterPath
	? await storePoster(id, title.posterPath)
	: ''

const row: Record<string, string | number> = {
	id,
	tmdbId: title.tmdbId,
	type: title.type,
	rating,
	watched: 1,
	watchedOn: opt.on,
	notes: opt.note,
	privateNotes: opt.private,
	title: title.title,
	year: title.year,
	format: title.format,
	runtime: title.runtime,
	genres: JSON.stringify(title.genres),
	directors: JSON.stringify(title.directors),
	posterPath: title.posterPath,
	poster,
	imdbId: title.imdbId,
	imdbRating: imdb?.rating ?? 0,
	imdbVotes: imdb?.votes ?? 0,
}
await d1(`INSERT INTO films (${Object.keys(row).join(', ')}) VALUES (${Object.values(row).map(quote).join(', ')})`)

process.stdout.write(
	`${title.title} (${title.year}): ${rating}/10 on ${opt.on}, IMDb ${imdb ? imdb.rating : 'not rated yet'}\n`,
)
