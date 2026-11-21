import type { FilmMeta, MediaType } from './tmdb'

/**
 * The TMDB snapshot denormalized onto each record. /manage writes it at save
 * time (and can re-sync it), so the public /films page renders everything from
 * D1 in one query: no TMDB calls at view time.
 */
export interface FilmMetaFields {
	title: string
	year: number
	/** Display label: 'Movie' | 'TV Series' | 'TV Mini Series'. */
	format: string
	/** Minutes; 0 = unknown. */
	runtime: number
	genres: string[]
	/** Director(s) for films; creator(s) for TV. */
	directors: string[]
	/** TMDB poster_path; '' = none. */
	posterPath: string
	/** tt-id; '' = none. The score itself arrives with scripts/imdb-ratings.ts. */
	imdbId: string
}

/** Shape a TMDB FilmMeta response into the stored snapshot columns. */
export function metaToFields(m: FilmMeta): FilmMetaFields {
	return {
		title: m.title,
		year: m.year,
		format: m.type,
		runtime: m.runtime ?? 0,
		genres: m.genres,
		directors: m.directors,
		posterPath: m.posterPath ?? '',
		imdbId: m.imdbId ?? '',
	}
}

/** One row in the `films` table: your data per title + the snapshot. */
export interface FilmRecord extends FilmMetaFields {
	id: string
	tmdbId: number
	type: MediaType
	rating: number
	watched: number
	/** yyyy-mm-dd */
	watchedOn: string
	notes: string
	/** Stored, but never rendered on the public site. */
	privateNotes: string
	/** Filename of our own copy of the poster; '' until /manage has stored it. */
	poster: string
	/** 0 = not rated yet. */
	imdbRating: number
	imdbVotes: number
}

/** Fields written when adding/updating a title. */
export type FilmInput = {
	tmdbId: number
	type: MediaType
	rating: number
	watched: number
	watchedOn: string
	notes?: string
	privateNotes?: string
} & Partial<FilmMetaFields>

/** One title as /films shows it: public columns only, never privateNotes. */
export interface PersonalFilm {
	/** Record id; half of the poster file URL. */
	id: string
	tmdbId: number
	type: MediaType
	rating: number
	watched: number
	watchedOn: string
	notes?: string
	title: string
	year: number
	format: string
	directors: string[]
	/** Filename of our stored poster; '' until /manage has uploaded one. */
	poster: string
	/** minutes; movie runtime or TV episode runtime; 0 = unknown */
	runtime: number
	genres: string[]
	imdbId: string
	/** 0 = not rated yet. */
	imdbRating: number
}
