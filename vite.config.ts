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

// Browser translation happily rewrites `pnpm add` into the reader's own
// language. Mark every code element in the prose as untranslatable.
function untranslatableCode() {
	return (tree) => {
		const walk = (node) => {
			if (node.type === 'element' && (node.tagName === 'code' || node.tagName === 'pre'))
				node.properties = { ...node.properties, translate: 'no' }

			node.children?.forEach(walk)
		}

		walk(tree)
	}
}

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			// Consult https://svelte.dev/docs/kit/integrations
			// for more information about preprocessors
			preprocess: [
				vitePreprocess(),
				mdsvex({
					rehypePlugins: [untranslatableCode],
				}),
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
