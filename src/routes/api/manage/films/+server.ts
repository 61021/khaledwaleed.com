import type { RequestHandler } from './$types'
import { error } from '@sveltejs/kit'
import { bindings } from '#lib/server/bindings.ts'
import { cleanInput, createFilm, FilmInputError, isDuplicate, listFilms } from '#lib/server/films.ts'

export const prerender = false

export const GET: RequestHandler = async () => {
	const { db } = bindings()
	return Response.json({ films: await listFilms(db) }, {
		headers: { 'cache-control': 'no-store' },
	})
}

export const POST: RequestHandler = async ({ request }) => {
	const { db } = bindings()
	try {
		const film = await createFilm(db, cleanInput(await request.json(), false))
		return Response.json(film, { status: 201 })
	}
	catch (err) {
		if (err instanceof FilmInputError)
			error(400, err.message)
		if (isDuplicate(err))
			error(409, 'That title is already in the collection.')
		throw err
	}
}
