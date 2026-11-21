#!/usr/bin/env node
/** Refresh every title's IMDb score from IMDb's daily ratings file. */
import type { MediaType } from './film-store.ts'
import process from 'node:process'
import { d1, d1Batch, imdbIdOf, imdbRatings, loadEnv, quote } from './film-store.ts'

interface Row {
	id: string
	tmdbId: number
	type: MediaType
	title: string
	imdbId: string
	imdbRating: number
	imdbVotes: number
}

loadEnv()

const rows = await d1<Row>('SELECT id, tmdbId, type, title, imdbId, imdbRating, imdbVotes FROM films')
const updates: string[] = []

for (const row of rows.filter(r => !r.imdbId)) {
	row.imdbId = await imdbIdOf(row.type, row.tmdbId)
	if (row.imdbId)
		updates.push(`UPDATE films SET imdbId = ${quote(row.imdbId)} WHERE id = ${quote(row.id)};`)
	else
		console.warn(`no IMDb id: ${row.title}`)
}

const ratings = await imdbRatings(rows.map(r => r.imdbId))
let changed = 0
for (const row of rows) {
	const now = ratings.get(row.imdbId)
	if (!now || (now.rating === row.imdbRating && now.votes === row.imdbVotes))
		continue
	changed += Number(now.rating !== row.imdbRating)
	updates.push(`UPDATE films SET imdbRating = ${now.rating}, imdbVotes = ${now.votes} WHERE id = ${quote(row.id)};`)
}

if (updates.length)
	await d1Batch(updates)

const unrated = rows.filter(r => !ratings.has(r.imdbId)).length
process.stdout.write(`${rows.length} titles, ${changed} scores changed, ${unrated} without a score\n`)
