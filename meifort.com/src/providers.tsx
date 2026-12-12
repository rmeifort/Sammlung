import { ReactNode } from 'react';
import { AuthProvider } from '@/contexts/AuthContext';
import { MusicProvider } from '@/contexts/MusicContext';
import { SiteConfigProvider } from '@/contexts/SiteConfigContext';

/**
 * ⚠️ App-wide providers. Add new providers here — they'll be available in all routes.
 *
 * Wrap the router in main.tsx with <AppProviders>.
 * Do NOT place providers inside routes or component files.
 */
export function AppProviders({ children }: { children: ReactNode }) {
	return (
		<SiteConfigProvider>
			<AuthProvider>
				<MusicProvider>
					{children}
				</MusicProvider>
			</AuthProvider>
		</SiteConfigProvider>
	);
}
