import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react-swc';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
	plugins: [tailwindcss(), react()],
	resolve: {
		alias: {
			'@': path.resolve(__dirname, './src'),
		},
		dedupe: ['react', 'react-dom', 'react-router'],
	},
	server: {
		// npm run dev → http://localhost:5173 (in Supabase als Weiterleitungs-URL hinterlegt)
		port: 5173,
		strictPort: true,
	},
	build: {
		// Kleine Assets inline einbetten – Schriften aber nie (sonst landen alle
		// Schriftschnitte/Zeichensätze im CSS, statt nur die benötigten geladen zu werden)
		assetsInlineLimit: (file: string, content: Buffer) => (/\.(woff2?|ttf|otf)$/.test(file) ? false : content.length < 100000),
		rollupOptions: {
			output: {
				// Bibliotheken in eigene Dateien: ändern sich selten und bleiben so im Browser-Cache
				manualChunks: {
					react: ['react', 'react-dom', 'react-router'],
					supabase: ['@supabase/supabase-js'],
				},
			},
		},
	},
});
