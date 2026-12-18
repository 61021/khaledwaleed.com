<script lang='ts'>
	import type { FlowItem } from '#lib/types.ts'
	import { Container, Fleuron, FlowList, PageHeader, SchemaOrg, Seo, site } from '#lib'
	import { formatDate } from '#lib/posts.ts'
	import { reveal } from '#lib/reveal.ts'

	const lastUpdated = '2026-12-18'

	const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-')

	type Section = {
		name: string
		items: FlowItem[]
		link?: { href: string, label: string }
	}

	const sections: Section[] = [
		{
			name: 'Desk',
			items: [
				{
					label: 'ASUS ROG Zephyrus G14',
					note: 'GA403WR, Ryzen AI 9 HX 370, RTX 5070 Ti. Hostname: runa.',
				},
				'Logitech MX Master mouse',
				'Logitech MX Keys keyboard',
			],
		},
		{
			name: 'Everyday',
			items: [
				'Samsung Galaxy S24 Ultra',
				{
					label: 'Timex Marlin chronograph',
					note: 'On a black leather strap.',
				},
				'Samsung Galaxy SmartTag2',
				{
					label: 'Glasses',
					note: 'Zeiss DuraVision Platinum grayscale lenses in a silver Ray-Ban frame.',
				},
				'A black leather bag',
				'A Lumberjack wallet',
				{
					label: 'A USB stick with Arch on it',
					note: 'In case anything happens.',
				},
			],
		},
		{
			name: 'Home & hobby',
			items: [
				{
					label: 'LG 55-inch 4K OLED TV',
					note: 'With a soundbar, and the sofa pulled close, exactly as the likes page prescribes.',
				},
				{ label: 'Nikon D7200', note: 'Photos get processed in darktable.' },
			],
			link: { href: '/films', label: 'What the TV is for →' },
		},
		{
			name: 'Road & ritual',
			items: [
				{
					label: '2022 Toyota Corolla Hybrid',
					note: 'The dream garage stays on the likes page. This one starts every morning.',
				},
				{ label: 'Hario V60', note: 'Iced, mostly.' },
			],
		},
		{
			name: 'System',
			items: [
				'Arch Linux',
				'Hyprland',
				'kitty',
				'fish',
				'paru',
				{ label: 'Quickshell', note: 'The status bar is hand-built.' },
				'VS Code',
				'Claude Code',
				'Firefox',
				'mpv',
				{ label: 'restic', note: 'I back the laptop up to R2 with it.' },
				{ label: 'Syncthing', note: 'Phone screenshots land on the laptop seconds after I take them.' },
				{ label: 'KDE Connect', note: 'One clipboard across the phone and the laptop.' },
				{
					label: 'IBM Plex everywhere',
					note: 'Forced system-wide through fontconfig; JetBrains Mono in the terminal.',
				},
			],
			link: { href: 'https://github.com/61021/dots', label: 'The dotfiles are public →' },
		},
		{
			name: 'Stack',
			items: [
				'TypeScript',
				'Svelte & SvelteKit',
				'Vue & Nuxt',
				'Go',
				'Tailwind',
				'Vite+',
				'pnpm',
				'PocketBase',
				'Figma',
			],
		},
		{
			name: 'Services',
			items: [
				{ label: 'Cloudflare Workers', note: 'This site and most of the client sites.' },
				'Cloudflare D1',
				'Cloudflare R2',
				'Cloudflare Access',
				{ label: 'Jellyfin', note: 'The home media server.' },
				'GitHub',
				'Spotify',
			],
		},
	]

	const description = `The hardware, software, and services Khaled Waleed works with, physical and digital: the desk, the system, the stack, and where it all runs. Updated ${lastUpdated}.`

	const schema = {
		'@context': 'https://schema.org',
		'@type': 'CollectionPage',
		'@id': `${site.url}/tools#page`,
		'url': `${site.url}/tools`,
		'name': `${site.name}'s Tools`,
		description,
		'dateModified': lastUpdated,
		'isPartOf': { '@id': `${site.url}/#website` },
		'about': { '@id': `${site.url}/#person` },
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
					'name': 'Tools',
					'item': `${site.url}/tools`,
				},
			],
		},
	}
</script>

<Seo title='Tools' {description} />

<SchemaOrg {schema} />

<PageHeader room='tools' title='Tools'>
	{#snippet lede()}
		<p>Everything I work with, physical and digital.</p>
	{/snippet}
</PageHeader>

<Container size='prose'>
	<div class='smallcaps mt-10'>
		updated <time datetime={lastUpdated}>{formatDate(lastUpdated)}</time>
	</div>

	<!-- Section index -->
	<nav aria-label='Sections' class='mt-8'>
		<ul class='smallcaps flex flex-wrap justify-center gap-x-6 gap-y-2'>
			{#each sections as s (s.name)}
				<li>
					<a href={`#${slug(s.name)}`} class='link-quiet'>{s.name}</a>
				</li>
			{/each}
		</ul>
	</nav>

	<Fleuron />

	<div>
		{#each sections as s (s.name)}
			<section
				id={slug(s.name)}
				class='grid scroll-mt-20 gap-x-8 gap-y-1.5 border-t border-[var(--rule)] py-[1.4rem] sm:grid-cols-[9.5rem_minmax(0,1fr)]'
				{@attach reveal}
			>
				<h2 class='self-start text-[1.6rem]! leading-[1.2]!'>{s.name}</h2>
				<div class='[&>ul]:mt-[0.2rem]'>
					<FlowList items={s.items} />
					{#if s.link}
						<p class='mt-5'>
							{#if s.link.href.startsWith('http')}
								<a href={s.link.href} class='link' target='_blank' rel='noopener noreferrer'>{s.link.label}</a>
							{:else}
								<a href={s.link.href} class='link'>{s.link.label}</a>
							{/if}
						</p>
					{/if}
				</div>
			</section>
		{/each}
	</div>
</Container>
