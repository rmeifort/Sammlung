/**
 * ⚠️ ROUTING RULES:
 * - Routes are defined here using <Routes> and <Route>.
 * - The <BrowserRouter> is in main.tsx — do NOT add another router here.
 * - Use static imports only — no React.lazy().
 */
import { Routes, Route } from 'react-router';
import Index from '@/pages/Index';
import Resume from '@/pages/Resume';
import PhotoAlbum from '@/pages/PhotoAlbum';
import Contact from '@/pages/Contact';
import MusicBox from '@/pages/MusicBox';
import Filebox from '@/pages/Filebox';
import Auth from '@/pages/Auth';
import Admin from '@/pages/Admin';
import ResetPassword from '@/pages/ResetPassword';
import ChangePassword from '@/pages/ChangePassword';
import Navbar from '@/components/Navbar';
import { usePageTracking } from '@/hooks/usePageTracking';
import { MaintenanceGate, SessionTimeout, useDocumentTitle } from '@/components/Site/SiteGuards';

export default function App() {
  usePageTracking();
  useDocumentTitle();

  return (
    <div data-ev-id="ev_7fd6a4ab1c" className="min-h-screen bg-background text-text">
			<Navbar />
			<SessionTimeout />
			<MaintenanceGate>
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
			</Routes>
			</MaintenanceGate>
		</div>);

}