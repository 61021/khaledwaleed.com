<script lang='ts'>
	import type { FilmInput, FilmMetaFields, FilmRecord } from '#lib/films.ts'
	import type { FilmMeta, MediaType, SearchResult } from '#lib/tmdb.ts'
	import { afterNavigate, beforeNavigate } from '$app/navigation'
	import { onMount } from 'svelte'
	import { Container } from '#lib'
	import Poster from '#lib/components/Poster.svelte'
	import { formatDate } from '#lib/dates.ts'
	import { metaToFields } from '#lib/films.ts'
	import { posterRef, tmdbRef } from '#lib/posters.ts'

	// --- Session --------------------------------------------------------
	// Cloudflare Access signs you in before this page loads; the API behind it
	// checks the same token. When that session lapses, Access answers API calls
	// with a redirect to its login page, which a manual-redirect fetch sees as
	// an opaque response.
	let sessionLost = $state(false)

	class ApiError extends Error {
		status: number
		constructor(status: number, message: string) {
			super(message)
			this.status = status
		}
	}

	async function api<T>(path: string, init: { method?: string, body?: unknown } = {}): Promise<T> {
		const r = await fetch(`/api/manage/films${path}`, {
			method: init.method ?? 'GET',
			redirect: 'manual',
			headers: init.body === undefined
				? undefined
				: { 'content-type': 'application/json' },
			body: init.body === undefined
				? undefined
				: JSON.stringify(init.body),
		})
		if (!r.ok) {
			const message = r.type === 'opaqueredirect'
				? ''
				: await r.json().then(b => (b as { message?: string }).message ?? '', () => '')
			throw new ApiError(r.type === 'opaqueredirect'
				? 401
				: r.status, message || `Request failed (${r.status}).`)
		}
		return (r.status === 204
			? undefined
			: await r.json()) as T
	}

	const live = (): boolean => !sessionLost

	onMount(loadFilms)

	/** A 401 means the Access session lapsed; say so instead of failing quietly. */
	function expired(err: unknown): boolean {
		if (!(err instanceof ApiError) || err.status !== 401)
			return false
		sessionLost = true
		return true
	}

	// --- Search ----------------------------------------------------------
	let query = $state('')
	// API responses that are only ever reassigned: raw state, no deep proxy.
	let results = $state.raw<SearchResult[]>([])
	let searching = $state(false)
	let searchTimer: ReturnType<typeof setTimeout>
	let searchCtl: AbortController | null = null

	function onQuery() {
		clearTimeout(searchTimer)
		const q = query.trim()
		if (!q) {
			searchCtl?.abort()
			searching = false
			results = []
			return
		}
		searchTimer = setTimeout(runSearch, 300, q)
	}

	async function runSearch(q: string) {
		// Abort the in-flight request so a slow response can never overwrite a
		// newer one (the classic stale-search race).
		searchCtl?.abort()
		const ctl = (searchCtl = new AbortController())
		searching = true
		try {
			const r = await fetch(`/api/tmdb/search?q=${encodeURIComponent(q)}`, { signal: ctl.signal })
			if (ctl !== searchCtl)
				return
			results = r.ok
				? ((await r.json()).results ?? [])
				: []
		}
		catch (err) {
			if ((err as Error).name !== 'AbortError')
				results = []
		}
		finally {
			if (ctl === searchCtl)
				searching = false
		}
	}

	function onSearchSubmit(e: Event) {
		e.preventDefault()
		if (results.length)
			pick(results[0])
	}

	const focusField = (el: HTMLElement): void => el.focus({ preventScroll: true })

	// The router hands focus to <body> once the page is in; take it back.
	afterNavigate(() => document.getElementById('mg-search')?.focus({ preventScroll: true }))

	// --- The sheet: one title, its details, and the score keys -------------
	// A score key is the save: tapping one writes everything on the sheet.
	const SCORES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

	let selected = $state<SearchResult | null>(null)
	let editing = $state<FilmRecord | null>(null)
	let rating = $state(0)
	let watched = $state(1)
	let watchedOn = $state(day(0))
	let notes = $state('')
	let privateNotes = $state('')
	let notesOpen = $state(false)
	let savingScore = $state(0)
	let saveError = $state('')
	let saved = $state<FilmRecord | null>(null)
	/** The sheet's values as they were loaded, for the unsaved-work guard. */
	let baseline = $state('')

	function formSnapshot(): string {
		return JSON.stringify([
			watched,
			watchedOn,
			notes,
			privateNotes,
		])
	}

	const dirty = $derived(!!selected && formSnapshot() !== baseline)

	beforeNavigate((nav) => {
		// eslint-disable-next-line no-alert
		if (dirty && !confirm('Leave without saving your changes?'))
			nav.cancel()
	})

	function onBeforeUnload(e: BeforeUnloadEvent) {
		if (dirty)
			e.preventDefault()
	}

	/** A local calendar day as yyyy-mm-dd; `back` days before today. */
	function day(back: number): string {
		const d = new Date(Date.now() - back * 86_400_000)
		return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
	}

	const DAYS = [
		{
			label: 'Today',
			value: day(0),
		},
		{
			label: 'Yesterday',
			value: day(1),
		},
	]

	/** The record already holding this search result, if any. */
	const existing = (r: SearchResult): FilmRecord | undefined =>
		films.find(f => f.tmdbId === r.tmdbId && f.type === r.mediaType)

	function open(r: SearchResult, record: FilmRecord | null) {
		selected = r
		editing = record
		rating = record?.rating ?? 0
		watched = record?.watched ?? 1
		watchedOn = record?.watchedOn?.slice(0, 10) || day(0)
		notes = record?.notes ?? ''
		privateNotes = record?.privateNotes ?? ''
		notesOpen = false
		saveError = ''
		saved = null
		results = []
		query = ''
		baseline = formSnapshot()
	}

	function pick(r: SearchResult) {
		const record = existing(r)
		if (!record)
			return open(r, null)
		// Searching for a title that is already logged means watching it again.
		open(r, record)
		watched = record.watched + 1
		watchedOn = day(0)
		baseline = formSnapshot()
	}

	function edit(f: FilmRecord) {
		open({
			tmdbId: f.tmdbId,
			mediaType: f.type,
			title: f.title || `#${f.tmdbId}`,
			year: f.year ?? 0,
			posterPath: f.posterPath || null,
		}, f)
		window.scrollTo({ top: 0 })
	}

	function close() {
		selected = null
		editing = null
		saveError = ''
	}

	/** Fetch the TMDB snapshot for one title; null when TMDB is unreachable. */
	async function fetchMeta(type: MediaType, tmdbId: number): Promise<FilmMeta | null> {
		try {
			const r = await fetch(`/api/tmdb/${type}/${tmdbId}`)
			return r.ok
				? ((await r.json()) as FilmMeta)
				: null
		}
		catch {
			return null
		}
	}

	/**
	 * Have the server copy the TMDB image into R2 as the record's own poster.
	 * Quietly returns null on failure: the record is fine, and the poster
	 * banner catches it later.
	 */
	async function ensurePoster(id: string, posterPath: string | null | undefined): Promise<FilmRecord | null> {
		if (!posterPath)
			return null
		try {
			return await api<FilmRecord>(`/${id}/poster`, {
				method: 'POST',
				body: { posterPath },
			})
		}
		catch (err) {
			expired(err)
			return null
		}
	}

	async function save(score: number) {
		if (!selected || savingScore)
			return
		savingScore = score
		saveError = ''
		// Denormalize the TMDB snapshot into the record, so the public page
		// renders everything from D1 in one query.
		const m = await fetchMeta(selected.mediaType, selected.tmdbId)
		const snapshot: Partial<FilmMetaFields> = m
			? metaToFields(m)
			: editing
			? {} // TMDB is down; keep the stored snapshot rather than degrade it
			: {
				// TMDB is down: keep the essentials from the search pick;
						// the refresh action can fill in directors/genres later.
				title: selected.title,
				year: selected.year,
				format: selected.mediaType === 'tv'
					? 'TV Series'
					: 'Movie',
				runtime: 0,
				genres: [],
				directors: [],
				posterPath: selected.posterPath ?? '',
			}
		const data: FilmInput = {
			tmdbId: selected.tmdbId,
			type: selected.mediaType,
			rating: score,
			watched,
			watchedOn,
			notes,
			privateNotes,
			...snapshot,
		}
		try {
			const rec = editing
				? await api<FilmRecord>(`/${editing.id}`, { method: 'PATCH', body: data })
				: await api<FilmRecord>('', { method: 'POST', body: data })
			// The image becomes ours at save time; skip only when the stored
			// file already matches this TMDB poster.
			const stored = data.posterPath && (!rec.poster || data.posterPath !== editing?.posterPath)
				? await ensurePoster(rec.id, data.posterPath)
				: null
			const record = stored ?? rec
			films = [
				record,
				...films.filter(f => f.id !== record.id),
			]
			close()
			saved = record
		}
		catch (err) {
			if (!expired(err))
				saveError = (err as Error).message || 'Could not save.'
		}
		finally {
			savingScore = 0
		}
	}

	// --- The log -----------------------------------------------------------
	// Reassigned wholesale on every change (see refreshMeta), so raw state
	// skips proxying a few hundred records.
	const RECENT = 8

	let films = $state.raw<FilmRecord[]>([])
	let loading = $state(true)
	let listError = $state('')
	let find = $state('')
	let showAll = $state(false)

	// Latest first: the title to fix is almost always the one just logged.
	const recent = $derived(
		films.toSorted((a, b) => (b.watchedOn ?? '').localeCompare(a.watchedOn ?? '')),
	)
	const matching = $derived.by(() => {
		const q = find.trim().toLowerCase()
		return q
			? recent.filter(f => f.title.toLowerCase().includes(q))
			: recent
	})
	const shown = $derived(showAll || find.trim()
		? matching
		: matching.slice(0, RECENT))

	async function loadFilms() {
		listError = ''
		try {
			films = (await api<{ films: FilmRecord[] }>('')).films
		}
		catch (err) {
			if (!expired(err))
				listError = (err as Error).message || 'Could not load the log.'
		}
		finally {
			loading = false
		}
	}

	async function remove(f: FilmRecord) {
		// eslint-disable-next-line no-alert
		if (!confirm(`Remove ${f.title} from the log?`))
			return
		try {
			await api(`/${f.id}`, { method: 'DELETE' })
			films = films.filter(x => x.id !== f.id)
			close()
		}
		catch (err) {
			if (!expired(err))
				saveError = (err as Error).message || 'Could not remove.'
		}
	}

	// --- TMDB snapshot sync ----------------------------------------------
	// Records saved before snapshots existed (or while TMDB was down) have no
	// title; fill them in with a small worker pool.
	const missing = $derived(films.filter(f => !f.title))
	let syncing = $state(false)
	let syncDone = $state(0)
	let syncTotal = $state(0)

	async function syncMissing() {
		const targets = [...missing]
		syncing = true
		syncTotal = targets.length
		syncDone = 0
		let next = 0
		async function worker() {
			while (next < targets.length && live()) {
				const f = targets[next++]
				const m = await fetchMeta(f.type, f.tmdbId)
				if (m) {
					try {
						await api(`/${f.id}`, {
							method: 'PATCH',
							body: metaToFields(m),
						})
					}
					catch (err) {
						expired(err)
					}
				}
				syncDone++
			}
		}
		await Promise.all(Array.from({ length: 6 }, worker))
		syncing = false
		if (!sessionLost)
			await loadFilms()
	}

	// --- Poster files ------------------------------------------------------
	// Records whose image still lives only on TMDB: added before posters were
	// stored here, or saved while the image fetch failed.
	const missingPosters = $derived(films.filter(f => f.posterPath && !f.poster))
	let postering = $state(false)
	let posterDone = $state(0)
	let posterTotal = $state(0)

	async function storeMissingPosters() {
		const targets = [...missingPosters]
		postering = true
		posterTotal = targets.length
		posterDone = 0
		let next = 0
		async function worker() {
			while (next < targets.length && live()) {
				const f = targets[next++]
				await ensurePoster(f.id, f.posterPath)
				posterDone++
			}
		}
		await Promise.all(Array.from({ length: 4 }, worker))
		postering = false
		if (!sessionLost)
			await loadFilms()
	}

	// Re-fetch one title's snapshot (poster swaps, corrected credits, …).
	let refreshing = $state(false)
	async function refreshMeta(f: FilmRecord) {
		refreshing = true
		saveError = ''
		const m = await fetchMeta(f.type, f.tmdbId)
		if (m) {
			const fields = metaToFields(m)
			try {
				await api(`/${f.id}`, { method: 'PATCH', body: fields })
				// A swapped TMDB poster (or a record still missing its file)
				// gets re-stored so the site keeps serving our own copy.
				const stored
					= fields.posterPath && (fields.posterPath !== f.posterPath || !f.poster)
						? await ensurePoster(f.id, fields.posterPath)
						: null
				const next = {
					...f,
					...fields,
					...(stored
						? { poster: stored.poster }
						: {}),
				}
				films = films.map(x => (x.id === f.id
					? next
					: x))
				if (editing?.id === f.id)
					editing = next
			}
			catch (err) {
				if (!expired(err))
					saveError = (err as Error).message || 'Could not refresh.'
			}
		}
		else {
			saveError = 'TMDB is unreachable. Try again shortly.'
		}
		refreshing = false
	}

	const kind = (t: MediaType) => (t === 'tv'
		? 'Series'
		: 'Film')

	const rowLine = (f: FilmRecord): string =>
		[
			f.year || '',
			f.imdbRating
				? `IMDb ${f.imdbRating.toFixed(1)}`
				: '',
			f.watched > 1
				? `${f.watched} viewings`
				: '',
			f.watchedOn
				? formatDate(f.watchedOn)
				: '',
		].filter(Boolean).join(' · ')
</script>

<svelte:head>
	<title>Manage · Khaled Waleed</title>
	<meta name='robots' content='noindex, nofollow' />
</svelte:head>

<svelte:window onbeforeunload={onBeforeUnload} />

{#snippet star(size: number)}
	<svg xmlns='http://www.w3.org/2000/svg' width={size} height={size} viewBox='0 0 256 256' aria-hidden='true'
	><!-- Icon from Phosphor by Phosphor Icons - https://github.com/phosphor-icons/core/blob/main/LICENSE --><path
		fill='currentColor'
		d='m234.29 114.85l-45 38.83L203 211.75a16.4 16.4 0 0 1-24.5 17.82L128 198.49l-50.53 31.08A16.4 16.4 0 0 1 53 211.75l13.76-58.07l-45-38.83A16.46 16.46 0 0 1 31.08 86l59-4.76l22.76-55.08a16.36 16.36 0 0 1 30.27 0l22.75 55.08l59 4.76a16.46 16.46 0 0 1 9.37 28.86Z'
	/></svg
	>
{/snippet}

<Container size='prose'>
	{#if sessionLost}
		<section class='signin'>
			<h1 class='m-title'>Manage</h1>
			<p class='muted mt-2'>Your sign-in has lapsed. Reload to sign in again; unsaved changes on this page are lost.</p>
			<button class='btn mt-6' type='button' onclick={() => location.reload()}>Reload</button>
		</section>
	{:else}
		<section class='pt-24'>
			<div class='flex items-baseline justify-between gap-4'>
				<h1 class='m-title'>Log a film</h1>
				<a class='link-quiet' href='/cdn-cgi/access/logout' data-sveltekit-reload>Sign out</a>
			</div>

			<p class='sr-only' role='status'>{saved
				? `Saved ${saved.title}, ${saved.rating} out of 10.`
				: ''}</p>

			{#if !selected}
				<form class='mt-5' role='search' onsubmit={onSearchSubmit}>
					<label class='sr-only' for='mg-search'>Search a film or series</label>
					<input
						id='mg-search'
						name='q'
						class='field'
						type='search'
						placeholder='Search a film or series'
						autocomplete='off'
						autocapitalize='off'
						spellcheck='false'
						enterkeyhint='search'
						bind:value={query}
						oninput={onQuery}
						{@attach focusField}
					/>
				</form>

				{#if saved && !query}
					<div class='saved mt-3'>
						<span class='saved-text'>
							Saved <b>{saved.title}</b>
							<span class='saved-score'>{@render star(12)}{saved.rating}</span>
						</span>
						<button class='link-quiet' type='button' onclick={() => saved && edit(saved)}>Edit</button>
					</div>
				{/if}

				{#if results.length}
					<ul class='results mt-2'>
						{#each results as r (r.mediaType + r.tmdbId)}
							{@const dupe = existing(r)}
							<li>
								<button class='result' type='button' onclick={() => pick(r)}>
									<Poster poster={tmdbRef(r.posterPath)} alt="" width={44} />
									<span class='result-main'>
										<span class='result-title'>{r.title}</span>
										<span class='muted'>{r.year || 'No year'} · {kind(r.mediaType)}</span>
									</span>
									{#if dupe}
										<span class='result-mine'>{@render star(12)}{dupe.rating}</span>
									{/if}
								</button>
							</li>
						{/each}
					</ul>
				{:else if searching}
					<ul class='results mt-2' aria-hidden='true'>
						{#each { length: 4 }, i (i)}
							<li class='ghost-row'><span class='ghost-poster'></span><span class='ghost-line'></span></li>
						{/each}
					</ul>
				{:else if query.trim()}
					<p class='muted mt-4'>Nothing on TMDB matches “{query.trim()}”. Try the original title or add the year.</p>
				{/if}
			{:else}
				<div class='sheet mt-5'>
					<div class='sheet-head'>
						<Poster
							poster={(editing && posterRef(editing)) || tmdbRef(selected.posterPath)}
							alt=""
							width={56}
							vivid
						/>
						<div class='min-w-0 flex-1'>
							<div class='result-title'>{selected.title}</div>
							<div class='muted'>{selected.year || 'No year'} · {kind(selected.mediaType)}</div>
						</div>
						<button class='link-quiet' type='button' onclick={close}>Cancel</button>
					</div>

					<fieldset class='group mt-5'>
						<legend class='lbl'>Watched</legend>
						<div class='days'>
							{#each DAYS as d (d.value)}
								<button
									type='button'
									class={['chip', watchedOn === d.value && 'on']}
									aria-pressed={watchedOn === d.value}
									onclick={() => (watchedOn = d.value)}
								>{d.label}</button>
							{/each}
							<label class='date'>
								<span class='sr-only'>Another date</span>
								<input type='date' bind:value={watchedOn} max={day(0)} />
							</label>
						</div>
					</fieldset>

					{#if editing}
						<div class='group mt-4'>
							<span class='lbl' id='mg-viewings'>Viewings</span>
							<div class='stepper' role='group' aria-labelledby='mg-viewings'>
								<button type='button' class='chip' aria-label='One viewing fewer' disabled={watched <= 1} onclick={() => watched--}>−</button>
								<output class='stepper-n'>{watched}</output>
								<button type='button' class='chip' aria-label='One more viewing' onclick={() => watched++}>+</button>
							</div>
						</div>
					{/if}

					{#if notesOpen}
						<label class='lbl mt-4'
						>Note, shown on the site
							<textarea class='field' rows='2' bind:value={notes}></textarea>
						</label>
						<label class='lbl mt-4'
						>Private note, never shown
							<textarea class='field' rows='2' bind:value={privateNotes}></textarea>
						</label>
					{:else}
						<button class='link-quiet mt-4' type='button' onclick={() => (notesOpen = true)}>
							{notes || privateNotes
								? 'Edit the notes'
								: 'Add a note'}
						</button>
					{/if}

					<fieldset class='group mt-6' disabled={!!savingScore}>
						<legend class='lbl'>{editing ? 'Tap a score to save' : 'Tap your score to save'}</legend>
						<div class='keys'>
							{#each SCORES as n (n)}
								<button
									type='button'
									class={['key', rating === n && 'on', savingScore === n && 'busy']}
									aria-label={`${n} out of 10${rating === n
										? ', the current score'
										: ''}`}
									onclick={() => save(n)}
								>{n}</button>
							{/each}
						</div>
					</fieldset>

					{#if saveError}<p class='err mt-3' role='alert'>{saveError}</p>{/if}
					<p class='muted mt-3' role='status'>{savingScore ? 'Saving…' : ''}</p>

					{#if editing}
						{@const record = editing}
						<div class='sheet-foot'>
							<button class='link-quiet' type='button' disabled={refreshing} onclick={() => refreshMeta(record)}>
								{refreshing ? 'Refreshing…' : 'Refresh from TMDB'}
							</button>
							<button class='link-quiet del' type='button' onclick={() => remove(record)}>Remove from the log</button>
						</div>
					{/if}
				</div>
			{/if}

			{#if syncing || missing.length}
				<div class='banner mt-6'>
					{#if syncing}
						<span class='muted'>Syncing TMDB snapshots… {syncDone}/{syncTotal}</span>
					{:else}
						<span class='muted'
						>{missing.length} title{missing.length === 1
							? ' is'
							: 's are'} missing the TMDB snapshot.</span
						>
						<button class='btn-sm' type='button' onclick={syncMissing}>Sync now</button>
					{/if}
				</div>
			{/if}
			{#if postering || missingPosters.length}
				<div class='banner mt-3'>
					{#if postering}
						<span class='muted'>Storing posters… {posterDone}/{posterTotal}</span>
					{:else}
						<span class='muted'
						>{missingPosters.length} poster{missingPosters.length === 1
							? ' is'
							: 's are'} not stored here yet.</span
						>
						<button class='btn-sm' type='button' onclick={storeMissingPosters}>Store now</button>
					{/if}
				</div>
			{/if}

			<div class='log-head mt-8'>
				<h2 class='m-sub'>{find.trim() || showAll
					? 'The log'
					: 'Latest'}</h2>
				{#if films.length > RECENT}
					<label class='log-find'>
						<span class='sr-only'>Find in the log</span>
						<input class='field field-sm' type='search' placeholder='Find in the log' autocomplete='off' bind:value={find} />
					</label>
				{/if}
			</div>
			{#if listError}
				<div class='banner mt-3' role='alert'>
					<span class='err'>{listError}</span>
					<button class='btn-sm' type='button' onclick={loadFilms}>Try again</button>
				</div>
			{:else if loading}
				<ul class='mt-2' aria-hidden='true'>
					{#each { length: 5 }, i (i)}
						<li class='ghost-row'><span class='ghost-poster'></span><span class='ghost-line'></span></li>
					{/each}
				</ul>
			{:else if !films.length}
				<p class='muted mt-3'>Nothing logged yet. Search a title above, tap a score, and it lands here.</p>
			{:else if !shown.length}
				<p class='muted mt-3'>Nothing in the log matches “{find.trim()}”.</p>
			{:else}
				<ul class='mt-2 divide-y divide-[var(--rule)]'>
					{#each shown as f (f.id)}
						<li>
							<button class='row' type='button' onclick={() => edit(f)}>
								<Poster poster={posterRef(f) ?? tmdbRef(f.posterPath)} alt="" width={40} />
								<span class='row-main'>
									<span class='result-title'>{f.title || `#${f.tmdbId}`}</span>
									<span class='muted'>{rowLine(f)}</span>
								</span>
								<span class='result-mine'>{@render star(12)}{f.rating}</span>
							</button>
						</li>
					{/each}
				</ul>
				{#if !showAll && !find.trim() && films.length > RECENT}
					<button class='link-quiet mt-4' type='button' onclick={() => (showAll = true)}>
						Show all {films.length}
					</button>
				{/if}
			{/if}
		</section>
	{/if}
</Container>

<style>
	.signin {
		max-width: 22rem;
		margin: 7rem auto 0;
	}

	.m-title {
		font-family: var(--font-display);
		font-weight: 400;
		font-size: clamp(1.9rem, 4vw + 1rem, 2.6rem);
		color: var(--ink);
		margin: 0;
	}

	.m-sub {
		font-family: var(--font-display);
		font-size: 1.4rem;
		color: var(--ink);
	}

	.muted {
		color: var(--ink-muted);
		font-size: 0.9rem;
	}

	.err {
		color: color-mix(in oklab, var(--danger) 78%, var(--ink));
		font-size: 0.9rem;
	}

	/* 16px keeps iOS from zooming the page when a field takes focus. */
	.field {
		width: 100%;
		padding: 0.75rem 0.9rem;
		border: 1px solid var(--rule);
		border-radius: 0.6rem;
		background: var(--bg-soft);
		color: var(--ink);
		font-family: var(--font-body);
		font-size: 1rem;
		font-weight: 400;
		letter-spacing: 0;
		text-transform: none;
		transition: border-color var(--dur-quick) var(--ease-out);
	}
	.field:focus {
		outline: none;
		border-color: var(--accent);
	}
	.field-sm {
		padding: 0.45rem 0.7rem;
	}

	.lbl {
		display: flex;
		flex-direction: column;
		gap: 0.45rem;
		padding: 0;
		font-family: var(--font-body);
		font-size: 0.78rem;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		font-weight: 600;
		color: var(--ink-muted);
	}

	.group {
		display: flex;
		flex-direction: column;
		gap: 0.45rem;
		min-width: 0;
		margin-inline: 0;
		padding: 0;
		border: 0;
	}

	.group > legend {
		margin-bottom: 0.45rem;
	}

	.btn {
		align-self: flex-start;
		padding: 0.6rem 1.4rem;
		border-radius: 0.7rem;
		background: var(--accent);
		color: var(--bg);
		font-family: var(--font-body);
		font-weight: 600;
		letter-spacing: 0.02em;
		cursor: pointer;
		transition: opacity var(--dur-quick) var(--ease-out);
	}
	.btn:hover {
		opacity: 0.9;
	}

	/* ---------- The sheet ---------- */
	.sheet {
		padding: 1rem;
		border: 1px solid var(--rule);
		border-radius: 1rem;
		background: var(--bg-soft);
	}

	.sheet-head {
		display: flex;
		align-items: flex-start;
		gap: 0.9rem;
	}

	.sheet-foot {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		margin-top: 1rem;
		padding-top: 0.9rem;
		border-top: 1px solid var(--rule);
	}

	.days,
	.stepper {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}

	.chip,
	.key,
	.date input {
		min-height: 2.75rem;
		border: 1px solid var(--rule);
		border-radius: 0.6rem;
		background: var(--bg);
		color: var(--ink);
		font-family: var(--font-body);
		font-size: 1rem;
		font-variant-numeric: tabular-nums;
		cursor: pointer;
		transition:
			border-color var(--dur-quick) var(--ease-out),
			background-color var(--dur-quick) var(--ease-out),
			color var(--dur-quick) var(--ease-out),
			scale var(--dur-quick) var(--ease-out);
	}

	.chip {
		padding: 0 0.95rem;
	}

	.date input {
		padding: 0 0.7rem;
		color-scheme: dark;
	}

	.chip:active,
	.key:active {
		scale: 0.97;
	}

	.chip.on,
	.key.on {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--bg);
		font-weight: 600;
	}

	.chip:disabled {
		color: var(--ink-dim);
		cursor: default;
	}

	.stepper-n {
		min-width: 2rem;
		text-align: center;
		font-family: var(--font-body);
		font-size: 1.05rem;
		font-variant-numeric: tabular-nums;
		color: var(--ink);
	}

	.keys {
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		gap: 0.5rem;
	}

	.key {
		min-height: 3.25rem;
		font-size: 1.15rem;
	}

	fieldset:disabled .key:not(.busy) {
		color: var(--ink-dim);
		cursor: default;
	}

	.key.busy {
		border-color: var(--accent);
		color: var(--accent);
	}

	@media (hover: hover) {
		.chip:not(.on):not(:disabled):hover,
		.key:not(.on):hover,
		.date input:hover {
			border-color: var(--accent);
		}
	}

	.chip:focus-visible,
	.key:focus-visible,
	.date input:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	/* ---------- Saved line ---------- */
	.saved {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.6rem 0.9rem;
		border: 1px solid color-mix(in oklab, var(--accent) 32%, var(--rule));
		border-radius: 0.6rem;
		background: color-mix(in oklab, var(--accent) 7%, var(--bg-soft));
	}

	.saved-text {
		min-width: 0;
		font-size: 0.95rem;
		color: var(--ink-muted);
	}

	.saved-text b {
		font-weight: 600;
		color: var(--ink);
	}

	.saved-score,
	.result-mine {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		gap: 0.25rem;
		color: var(--accent);
		font-family: var(--font-body);
		font-size: 0.95rem;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}

	.saved-score {
		margin-left: 0.35rem;
		vertical-align: -0.1em;
	}

	/* ---------- Search results and log rows ---------- */
	.results {
		display: flex;
		flex-direction: column;
	}

	.result,
	.row {
		display: flex;
		align-items: center;
		gap: 0.9rem;
		width: 100%;
		min-height: 3.5rem;
		padding: 0.5rem;
		border-radius: 0.6rem;
		text-align: left;
		cursor: pointer;
		transition: background-color var(--dur-quick) var(--ease-out);
	}

	.row {
		padding: 0.65rem 0.25rem;
	}

	@media (hover: hover) {
		.result:hover,
		.row:hover {
			background: var(--bg-soft);
		}
	}

	.result:focus-visible,
	.row:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: -2px;
	}

	.result-main,
	.row-main {
		display: flex;
		min-width: 0;
		flex: 1;
		flex-direction: column;
		gap: 0.15rem;
	}

	.result-title {
		font-family: var(--font-display);
		font-size: 1.1rem;
		color: var(--ink);
		line-height: 1.2;
	}

	.ghost-row {
		display: flex;
		align-items: center;
		gap: 0.9rem;
		padding: 0.5rem 0.25rem;
	}

	.ghost-poster,
	.ghost-line {
		background: var(--bg-soft);
		border-radius: 0.3rem;
	}

	.ghost-poster {
		width: 44px;
		height: 66px;
	}

	.ghost-line {
		width: min(14rem, 55%);
		height: 1rem;
	}

	/* ---------- The log ---------- */
	.log-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
	}

	.log-find {
		width: min(13rem, 55%);
	}

	.banner {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.7rem 1rem;
		border: 1px solid color-mix(in oklab, var(--accent) 32%, var(--rule));
		border-radius: 0.7rem;
		background: color-mix(in oklab, var(--accent) 7%, var(--bg-soft));
	}

	.btn-sm {
		flex-shrink: 0;
		padding: 0.4rem 0.9rem;
		border-radius: 0.6rem;
		background: var(--accent);
		color: var(--bg);
		font-family: var(--font-body);
		font-size: 0.8rem;
		font-weight: 600;
		letter-spacing: 0.02em;
		cursor: pointer;
		transition: opacity var(--dur-quick) var(--ease-out);
	}
	.btn-sm:hover {
		opacity: 0.9;
	}

	.del {
		color: var(--ink-dim);
	}
	.del:hover {
		color: color-mix(in oklab, var(--danger) 78%, var(--ink));
	}
</style>
