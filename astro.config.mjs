// @ts-check
import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
	output: 'server',
	adapter: vercel(),
	devToolbar: { enabled: false },
	trailingSlash: 'always',
	vite: {
		plugins: [tailwindcss()],
	},
});
