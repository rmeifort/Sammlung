/**
 * ⚠️ ROUTING RULES:
 * - Routes are defined here using <Routes> and <Route>.
 * - The <BrowserRouter> is in main.tsx — do NOT add another router here.
 * - Öffentliche Seiten werden statisch importiert; die großen privaten Bereiche
 *   (Admin, Filebox, Musikbox, Fotoalbum) werden erst bei Bedarf nachgeladen (React.lazy),
 *   damit die Startseite schnell lädt. (Die frühere Regel "keine React.lazy()" stammte aus
 *   der Baukasten-Sandbox und gilt für das eigene Hosting nicht.)
 */
import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router';
import { Loader2 } from 'lucide-react';
import Index from '@/pages/Index';
import Resume from '@/pages/Resume';
import Contact from '@/pages/Contact';
import Auth from '@/pages/Auth';
import ResetPassword from '@/pages/ResetPassword';
import ChangePassword from '@/pages/ChangePassword';
import Impressum from '@/pages/Impressum';
import Datenschutz from '@/pages/Datenschutz';
import NotFound from '@/pages/NotFound';
import Navbar from '@/components/Navbar';
import { usePageTracking } from '@/hooks/usePageTracking';
import { MaintenanceGate, SessionTimeout } from '@/components/Site/SiteGuards';
import { MfaGate } from '@/components/Site/MfaGate';
import { useCanonicalUrl, useDocumentTitle } from '@/hooks/useSiteMeta';

const PhotoAlbum = lazy(() => import('@/pages/PhotoAlbum'));
const MusicBox = lazy(() => import('@/pages/MusicBox'));
const Filebox = lazy(() => import('@/pages/Filebox'));
const Admin = lazy(() => import('@/pages/Admin'));

function PageLoading() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center text-text-muted">
      <Loader2 className="w-6 h-6 animate-spin" aria-label="Wird geladen" />
    </div>
  );
}

export default function App() {
  usePageTracking();
  useDocumentTitle();
  useCanonicalUrl();

  return (
    <div data-ev-id="ev_7fd6a4ab1c" className="min-h-screen bg-background text-text">
			<Navbar />
			<SessionTimeout />
			<MfaGate>
			<MaintenanceGate>
			<Suspense fallback={<PageLoading />}>
			<Routes>
				<Route path="/" element={<Index />} />
				<Route path="/lebenslauf" element={<Resume />} />
				<Route path="/fotoalbum" element={<PhotoAlbum />} />
				<Route path="/kontakt" element={<Contact />} />
				<Route path="/musikbox" element={<MusicBox />} />
				<Route path="/filebox" element={<Filebox />} />
				<Route path="/anmelden" element={<Auth />} />
				<Route path="/admin" element={<Admin />} />
				<Route path="/passwort-zuruecksetzen" element={<ResetPassword />} />
				<Route path="/passwort-aendern" element={<ChangePassword />} />
				<Route path="/impressum" element={<Impressum />} />
				<Route path="/datenschutz" element={<Datenschutz />} />
				<Route path="*" element={<NotFound />} />
			</Routes>
			</Suspense>
			</MaintenanceGate>
			</MfaGate>
		</div>);

}