import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import App from './App';
import { AppProviders } from './providers';
import { installErrorLog } from './lib/errorLog';
import ErrorBoundary from './components/Site/ErrorBoundary';
// Schriften lokal ausliefern (keine Verbindung zu Google Fonts)
import '@fontsource-variable/inter';
import '@fontsource-variable/playfair-display';
import './index.css';

/**
 * ⚠️ ROUTER LIVES HERE — Do NOT add <BrowserRouter>, <Router>, or <MemoryRouter> anywhere else.
 * All route definitions go in App.tsx using <Routes> and <Route>.
 * @version 1.0.0
 */
installErrorLog();

createRoot(document.getElementById('root')!).render(
	<StrictMode>
		<ErrorBoundary>
			<AppProviders>
				<BrowserRouter>
					<App />
				</BrowserRouter>
			</AppProviders>
		</ErrorBoundary>
	</StrictMode>,
);
