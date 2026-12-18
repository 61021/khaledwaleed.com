import adapter from '@sveltejs/adapter-cloudflare'
import { sveltekit } from '@sveltejs/kit/vite'
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { mdsvex } from 'mdsvex'
import { defineConfig } from 'vite'

// Vite+ keys: `vp check`/`vp check --fix` would otherwise run oxfmt/oxlint
// against a tree whose only formatter is eslint --fix. Spread because plain
// Vite's config types don't know these keys.
const vitePlus = {
	check: { fmt: false, lint: false },
}

interface ProseNode { attrs: Record<string, unknown>, href?: string }

function untranslatable(node: ProseNode): void {
	node.attrs.translate = 'no'
}

const prose = {
	name: 'prose',
	parse: {
		// Browser translation happily rewrites `pnpm add` into the reader's
		// own language. Mark every code element as untranslatable.
		code_span: { parse: untranslatable },
		code_fence: { parse: untranslatable },
		// mdsvex 0.x put rel=nofollow on every link off the site; keep it.
		link: {
			parse: (node: ProseNode) => () => {
				if (/^https?:\/\//.test(node.href ?? ''))
					node.attrs.rel = 'nofollow'
			},
		},
	},
}

export default defineConfig({
	plugins: [
		tailwindcss(),
		mdsvex({
			extensions: ['.svx'],
			// 0.x curled quotes and dashes by default; the essays are written for it.
			smart_punctuation: true,
			plugins: [prose],
		}),
		sveltekit({
			preprocess: [
				vitePreprocess(),
			],
			extensions: ['.svelte', '.svx'],
			// A phone tab outlives deploys, and with every chunk immutable-cached
			// nothing ever fails loudly enough for SvelteKit's own fallback: the
			// tab kept hanging retired canvases for days. Poll for new builds;
			// the layout hard-navigates once `updated` flips.
			version: { pollInterval: 300_000 },
			adapter: adapter(),
		}),
	],
	...vitePlus,
})
