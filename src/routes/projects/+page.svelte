<script lang='ts'>
	import { Container, Fleuron, PageHeader, SchemaOrg, Seo, site } from '#lib'
	import { formatDate } from '#lib/posts.ts'
	import { reveal } from '#lib/reveal.ts'

	const lastUpdated = '2026-11-15'

	type Project = {
		name: string
		url?: string
		/** short right-hand catalogue label, a number where one exists */
		measure: string
		note: string
	}

	type Section = {
		id: string
		name: string
		/** one plain attribution line under the heading, where the items alone don't say it */
		intro?: string
		items: Project[]
		/** trailing miscellany line for the works that need no plate of their own */
		outro?: string
	}

	const sections: Section[] = [
		{
			id: 'products',
			name: 'Products',
			items: [
				{
					name: 'Auction Key',
					url: 'https://auctionkey.app',
					measure: '$3M+ monthly',
					note: 'Car-auction brokerage software. Al-Nejoum Al-Zahera runs 1,000+ cars a month through it.',
				},
				{
					name: 'Rocca Menu',
					url: 'https://roccamenu.com',
					measure: '20+ venues',
					note: 'QR menus for restaurants and cafés.',
				},
			],
		},
		{
			id: 'enjaz',
			name: 'Enjaz',
			intro: 'Built in-house at Enjaz, where I lead frontend.',
			items: [
				{
					name: 'enjaz.tech',
					url: 'https://enjaz.tech',
					measure: 'solo build',
					note: 'The website of Qi’s e-government arm, designed and built by me alone.',
				},
			],
		},
		{
			id: 'commissions',
			name: 'Commissions',
			intro: 'Client work through Vitex, my studio.',
			items: [
				{
					name: 'Iraq Loto',
					url: 'https://loto.iq',
					measure: '590K+ users',
					note: 'Iraq’s national lottery, built entirely by me, sold on the web, in Super Qi and on POS terminals in shops.',
				},
				{
					name: 'Quick EV',
					url: 'https://quickev.net',
					measure: 'since 2026',
					note: 'The website of Quick, Iraq’s first EV charging network.',
				},
				{
					name: 'Risha',
					url: 'https://rishaiq.com',
					measure: '25K+ downloads',
					note: 'E-learning for Iraq’s sixth-preparatory year, I designed it and built the frontend of its app, dashboard and website.',
				},
				{
					name: 'Amanat Baghdad',
					url: 'https://www.amanatbaghdad.gov.iq',
					measure: 'gov.iq',
					note: 'The official website of the Mayoralty of Baghdad, built in partnership with UoITC-BIC.',
				},
				{
					name: 'Ishtar Center',
					url: 'https://ishtarcenter.com',
					measure: 'since 2024',
					note: 'Websites for the democracy NGO where I direct technology.',
				},
			],
			outro:
				'Around these: platforms for seven of <a href="https://afaqalobaidi.com" target="_blank" rel="noopener" class="link">Afaq Al-Obaidi’s</a> companies, <a href="https://auto-zone.co/" target="_blank" rel="noopener" class="link">Auto Zone</a> among them, an archiving system for the Al-Amal Association, and 20+ client deployments I operate.',
		},
		{
			id: 'government',
			name: 'Government platforms',
			intro: 'From the Enjaz and Digital Logic years.',
			items: [
				{
					name: 'The seven oil platforms',
					measure: '4M+ users',
					note: 'The state’s oil distribution across Iraq, rebuilt and redesigned within a year as Enjaz’s only frontend engineer.',
				},
				{
					name: 'Oil Coupon',
					url: 'https://link.qi.iq/app/3488020204538547',
					measure: '3M+ families',
					note: 'The national fuel-coupon mini app, the most used in Super Qi.',
				},
				{
					name: 'Iraqi Electronic Passport',
					url: 'https://epp.iq',
					measure: 'national',
					note: 'The public website and appointment booking, after I left they moved the booking to a low-code platform and it got worse.',
				},
			],
			outro:
				'From the same years: frontends for the General Company for Ports of Iraq and the Shipping Agencies systems.',
		},
		{
			id: 'earlier',
			name: 'Earlier & elsewhere',
			items: [
				{
					name: 'Morshed',
					url: 'https://morshed-bdc.com',
					measure: '2024',
					note: 'A business-development firm’s website, accounting ERP and internal systems.',
				},
			],
		},
		{
			id: 'open-source',
			name: 'Open source',
			items: [
				{
					name: 'Nuxt',
					url: 'https://nuxt.com',
					measure: 'merged',
					note: 'Contributions to the Vue framework’s core.',
				},
				{
					name: 'Nuxt UI',
					url: 'https://ui.nuxt.com',
					measure: 'merged',
					note: 'Contributions to the official Nuxt component library.',
				},
				{
					name: 'khaledwaleed.com',
					url: 'https://github.com/61021/khaledwaleed.com',
					measure: 'this site',
					note: 'Hand-built, one painting to a page. The paintings are public domain; the rest is mine.',
				},
			],
		},
	]

	const description = `Everything Khaled Waleed has built and shipped: Iraq Loto, Quick EV, the Enjaz website, Auction Key, Rocca Menu, Risha, seven government oil platforms serving 4+ million users, open-source work, and this site. Updated ${lastUpdated}.`

	const [products, enjaz, commissions, government, earlier, openSource] = sections

	const schema = {
		'@context': 'https://schema.org',
		'@type': 'CollectionPage',
		'@id': `${site.url}/projects#page`,
		'url': `${site.url}/projects`,
		'name': `${site.name}'s Projects`,
		description,
		'dateModified': lastUpdated,
		'isPartOf': { '@id': `${site.url}/#website` },
		'about': { '@id': `${site.url}/#person` },
		'mainEntity': {
			'@type': 'ItemList',
			'itemListElement': sections
				.flatMap(s => s.items)
				.map((p, i) => ({
					'@type': 'ListItem',
					'position': i + 1,
					'item': {
						'@type': 'CreativeWork',
						'name': p.name,
						...(p.url
							? { url: p.url }
							: {}),
						'author': { '@id': `${site.url}/#person` },
					},
				})),
		},
		'breadcrumb': {
			'@type': 'BreadcrumbList',
			'itemListElement': [
				{
					'@type': 'ListItem',
					'position': 1,
					'name': 'Home',
					'item': site.url,
				},
				{
					'@type': 'ListItem',
					'position': 2,
					'name': 'Projects',
					'item': `${site.url}/projects`,
				},
			],
		},
	}
</script>

<Seo title='Projects' {description} />

<SchemaOrg {schema} />

{#snippet measureLine(p: Project, heading: boolean)}
	<div class='flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-4'>
		{#if heading}
			<h3>
				{#if p.url}
					<a href={p.url} target='_blank' rel='noopener' class='link'>{p.name}</a>
				{:else}{p.name}{/if}
			</h3>
		{:else if p.url}
			<a href={p.url} target='_blank' rel='noopener' class='link w-fit italic'>{p.name}</a>
		{:else}
			<span class='text-[var(--ink)] italic'>{p.name}</span>
		{/if}
		<span class='leader hidden sm:block' aria-hidden='true'></span>
		<span class='smallcaps measure shrink-0'>{p.measure}</span>
	</div>
{/snippet}

{#snippet plateRow(p: Project)}
	<li>
		{@render measureLine(p, true)}
		<p class='mt-2 leading-relaxed text-[var(--ink-muted)]'>{p.note}</p>
	</li>
{/snippet}

{#snippet indexRow(p: Project)}
	<li class='py-3'>
		{@render measureLine(p, false)}
		<p class='mt-2 text-sm leading-relaxed text-[var(--ink-muted)]'>{p.note}</p>
	</li>
{/snippet}

{#snippet intro(s: Section)}
	{#if s.intro}
		<p class='mt-2 text-sm text-[var(--ink-muted)] italic'>{s.intro}</p>
	{/if}
{/snippet}

{#snippet outro(s: Section)}
	{#if s.outro}
		<!-- eslint-disable-next-line svelte/no-at-html-tags -- outros are literals in this file -->
		<p class='mt-4 text-sm leading-relaxed text-[var(--ink-muted)] italic'>{@html s.outro}</p>
	{/if}
{/snippet}

<PageHeader room='projects' title='Projects'>
	{#snippet lede()}
		<p>What I have shipped, with the numbers. Clips of the details are on <a href='/showcase' class='link'>Showcase</a>.</p>
	{/snippet}
</PageHeader>

<Container size='prose'>
	<div class='smallcaps mt-10'>
		updated <time datetime={lastUpdated}>{formatDate(lastUpdated)}</time>
	</div>

	<Fleuron />

	<div class='space-y-16'>
		<!-- Products, Enjaz and the commissions hang as full plates -->
		<section id={products.id} class='scroll-mt-20' {@attach reveal}>
			<h2>{products.name}</h2>
			{@render intro(products)}
			<ul class='mt-5 space-y-10'>
				{#each products.items as p (p.name)}
					{@render plateRow(p)}
				{/each}
			</ul>
			{@render outro(products)}
		</section>

		<div class='rule-fine'></div>

		<section id={enjaz.id} class='scroll-mt-20' {@attach reveal}>
			<h2>{enjaz.name}</h2>
			{@render intro(enjaz)}
			<ul class='mt-5 space-y-10'>
				{#each enjaz.items as p (p.name)}
					{@render plateRow(p)}
				{/each}
			</ul>
		</section>

		<div class='rule-fine'></div>

		<section id={commissions.id} class='scroll-mt-20' {@attach reveal}>
			<h2>{commissions.name}</h2>
			{@render intro(commissions)}
			<ul class='mt-5 space-y-10'>
				{#each commissions.items as p (p.name)}
					{@render plateRow(p)}
				{/each}
			</ul>
			{@render outro(commissions)}
		</section>

		<div class='rule-fine'></div>

		<!-- The government work reads as a register: dense, ruled -->
		<section id={government.id} class='scroll-mt-20' {@attach reveal}>
			<h2>{government.name}</h2>
			{@render intro(government)}
			<ul class='mt-5 divide-y divide-[var(--rule)]'>
				{#each government.items as p (p.name)}
					{@render indexRow(p)}
				{/each}
			</ul>
			{@render outro(government)}
		</section>

		<div class='rule-fine'></div>

		<!-- Two closing wings share a row on wide screens -->
		<div class='grid grid-cols-1 gap-y-12 sm:grid-cols-2 sm:gap-x-14'>
			{#each [earlier, openSource] as s (s.id)}
				<section id={s.id} class='wing scroll-mt-20' {@attach reveal}>
					<h2>{s.name}</h2>
					{@render intro(s)}
					<ul class='mt-3'>
						{#each s.items as p (p.name)}
							{@render indexRow(p)}
						{/each}
					</ul>
					{@render outro(s)}
				</section>
			{/each}
		</div>
	</div>

	<Fleuron />

	<p class='text-center' {@attach reveal}>
		<a href='/story' class='link'>All of this as a work history: Story →</a>
	</p>

	<Fleuron />

	<figure class='mx-auto max-w-md text-center' {@attach reveal}>
		<blockquote class='text-[var(--ink)] italic' style='font-size: 1.35rem; line-height: 1.5;'>
			Software, pretty and perfect.
		</blockquote>
		<figcaption class='smallcaps mt-4'>Vitex’s motto, since 2021</figcaption>
	</figure>
</Container>

<style>
	/* The numbers are this page's gilding; everything else stays ink.
	   (.smallcaps colors itself outside Tailwind's layers, hence a class.) */
	.measure {
		color: color-mix(in oklab, var(--accent) 72%, var(--ink-muted));
	}

	/* Wing headings step down so Products and the register keep the lead
	   voice (the app.css h2 clamp is un-layered, so no utility can). */
	.wing h2 {
		font-size: 1.4rem;
	}
</style>
