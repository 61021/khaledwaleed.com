import { render } from 'svelte/server'
import { loadPostComponent, posts } from '#lib/posts.ts'
import { site } from '#lib/site.ts'

export const prerender = true

function escape(s: string) {
	return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

// The essay as a feed reader wants it: no hydration comments, no
// site-relative links.
async function essayHtml(slug: string): Promise<string> {
	const Content = await loadPostComponent(slug)
	if (!Content)
		return ''
	return render(Content).body.replace(/<!--.*?-->/gs, '').replace(/(href|src)="\/(?!\/)/g, `$1="${site.url}/`).trim()
}

export async function GET() {
	const lastBuild = new Date(posts[0]?.date ?? Date.now()).toUTCString()

	const bodies = await Promise.all(posts.map(p => essayHtml(p.slug)))
	const items = posts
		.map((p, i) => {
			const url = `${site.url}/writing/${p.slug}`
			return `
		<item>
			<title>${escape(p.title)}</title>
			<description>${escape(p.description)}</description>
			<content:encoded>${escape(bodies[i])}</content:encoded>
			<link>${url}</link>
			<guid isPermaLink="true">${url}</guid>
			<pubDate>${new Date(p.date).toUTCString()}</pubDate>
			${p.tags.map(t => `<category>${escape(t)}</category>`).join('\n\t\t\t')}
		</item>`
		})
		.join('')

	const xml = `<?xml version="1.0" encoding="UTF-8" ?>
<?xml-stylesheet href="/rss.xsl" type="text/xsl"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">
	<channel>
		<title>${escape(site.name)} · Writing</title>
		<link>${site.url}/writing</link>
		<atom:link href="${site.url}/rss.xml" rel="self" type="application/rss+xml" />
		<description>${escape(site.tagline)}</description>
		<language>en</language>
		<lastBuildDate>${lastBuild}</lastBuildDate>
		${items}
	</channel>
</rss>`

	return new Response(xml, {
		headers: {
			'Content-Type': 'application/xml; charset=utf-8',
			'Cache-Control': 'public, max-age=0, s-maxage=3600',
		},
	})
}
