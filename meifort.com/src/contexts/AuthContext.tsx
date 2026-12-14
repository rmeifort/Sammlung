import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { User, Session } from '@supabase/supabase-js';

interface AuthContextType {
	user: User | null;
	session: Session | null;
	loading: boolean;
	hasAlbumAccess: boolean;
	isAdmin: boolean;
	/** Vor- und Nachname aus dem Profil (Admin → Benutzer), falls hinterlegt */
	fullName: string | null;
	signOut: () => Promise<void>;
	checkAlbumAccess: () => Promise<void>;
	refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const ADMIN_EMAIL = 'rmeifort@hotmail.com';

export function AuthProvider({ children }: { children: ReactNode }) {
	const [user, setUser] = useState<User | null>(null);
	const [session, setSession] = useState<Session | null>(null);
	const [loading, setLoading] = useState(true);
	const [hasAlbumAccess, setHasAlbumAccess] = useState(false);
	const [isAdmin, setIsAdmin] = useState(false);
	const [fullName, setFullName] = useState<string | null>(null);
	// Für welches Konto das Profil (is_admin, Albumzugriff) geladen ist – bis dahin gilt die
	// Anmeldung noch als "lädt", damit Seiten wie /admin nicht vorschnell umleiten.
	const [profileFor, setProfileFor] = useState<string | null>(null);

	const refreshProfile = async () => {
		if (!supabase || !user) {
			setHasAlbumAccess(false);
			setIsAdmin(false);
			setFullName(null);
			return;
		}

		const { data } = await supabase
			.from('profiles')
			.select('has_album_access, is_admin, full_name')
			.eq('id', user.id)
			.single();

		setHasAlbumAccess(data?.has_album_access ?? false);
		setFullName(data?.full_name?.trim() || null);
		
		// Check if user is admin (either by database flag or by email)
		const adminByEmail = user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();
		setIsAdmin(data?.is_admin ?? adminByEmail);

		// Auto-set admin flag in database if email matches
		if (adminByEmail && !data?.is_admin) {
			await supabase
				.from('profiles')
				.update({ is_admin: true, has_album_access: true })
				.eq('id', user.id);
			setIsAdmin(true);
			setHasAlbumAccess(true);
		}
		setProfileFor(user.id);
	};

	const checkAlbumAccess = refreshProfile;

	useEffect(() => {
		if (!supabase) {
			setLoading(false);
			return;
		}

		// Get initial session
		supabase.auth.getUser().then(({ data: { user } }) => {
			setUser(user);
			setLoading(false);
		});

		supabase.auth.getSession().then(({ data: { session } }) => {
			setSession(session);
		});

		// Listen for auth changes
		const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
			setSession(session);
			setUser(session?.user ?? null);
			setLoading(false);
		});

		return () => subscription.unsubscribe();
	}, []);

	useEffect(() => {
		if (user) {
			refreshProfile();
		} else {
			setHasAlbumAccess(false);
			setIsAdmin(false);
			setFullName(null);
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [user]);

	const signOut = async () => {
		if (!supabase) return;
		await supabase.auth.signOut();
	};

	return (
		<AuthContext.Provider value={{ user, session, loading: loading || (!!user && profileFor !== user.id), hasAlbumAccess, isAdmin, fullName, signOut, checkAlbumAccess, refreshProfile }}>
			{children}
		</AuthContext.Provider>
	);
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
	const context = useContext(AuthContext);
	if (context === undefined) {
		throw new Error('useAuth must be used within an AuthProvider');
	}
	return context;
}
