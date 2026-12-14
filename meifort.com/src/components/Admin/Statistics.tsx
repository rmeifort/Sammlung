import { useState, useEffect, useMemo } from 'react';
import { BarChart3, Users, Eye, Clock, TrendingUp, Globe, Calendar, RefreshCw, Link2, Search, Share2, ExternalLink, Smartphone, Tablet, Monitor, Chrome, MapPin, Laptop, Apple, Terminal, Music, Play, Disc3, Image, Folder, BookOpen, FileText } from 'lucide-react';
import FileboxStatistics from '@/components/Admin/FileboxStatistics';
import CloudflareStatistics from '@/components/Admin/CloudflareStatistics';
import StorageUsage from '@/components/Admin/StorageUsage';

import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from '@/lib/fetchAllRows';



// OS Icon component
const OSIcon = ({ os }: {os: string;}) => {
  const iconClass = "w-4 h-4";

  switch (os.toLowerCase()) {
    case 'windows':
      return (
        <svg data-ev-id="ev_ee3a199535" className={iconClass} viewBox="0 0 24 24" fill="currentColor">
          <path data-ev-id="ev_7729df426b" d="M0 3.449L9.75 2.1v9.451H0m10.949-9.602L24 0v11.4H10.949M0 12.6h9.75v9.451L0 20.699M10.949 12.6H24V24l-12.9-1.801" />
        </svg>);

    case 'macos':
      return <Apple className={iconClass} />;
    case 'ios':
      return <Apple className={iconClass} />;
    case 'android':
      return (
        <svg data-ev-id="ev_4f6ae9951d" className={iconClass} viewBox="0 0 24 24" fill="currentColor">
          <path data-ev-id="ev_5b6c085f50" d="M17.523 15.341c-.582 0-1.055-.474-1.055-1.055s.473-1.055 1.055-1.055 1.055.474 1.055 1.055-.473 1.055-1.055 1.055m-11.046 0c-.582 0-1.055-.474-1.055-1.055s.473-1.055 1.055-1.055 1.055.474 1.055 1.055-.473 1.055-1.055 1.055m11.405-6.02l1.959-3.392c.109-.189.045-.43-.144-.538-.189-.109-.431-.045-.54.144l-1.984 3.436c-1.501-.677-3.184-1.055-4.973-1.055s-3.472.378-4.973 1.055L5.368 5.535c-.109-.189-.351-.253-.54-.144-.189.108-.253.349-.144.538l1.959 3.392C3.5 11.171 1.2 14.5 1.2 18.4h21.6c0-3.9-2.3-7.229-5.518-9.079" />
        </svg>);

    case 'linux':
      return <Terminal className={iconClass} />;
    case 'chrome os':
      return <Chrome className={iconClass} />;
    default:
      return <Monitor className={iconClass} />;
  }
};

interface PageStats {
  page_path: string;
  visit_count: number;
}

interface DailyStats {
  date: string;
  visits: number;
  unique_visitors: number;
}

interface ReferrerStats {
  source: string;
  count: number;
  percentage: number;
  icon: 'direct' | 'search' | 'social' | 'external';
}

interface TopReferrer {
  domain: string;
  count: number;
}

interface DeviceStats {
  device: string;
  count: number;
  percentage: number;
  icon: 'mobile' | 'tablet' | 'desktop' | 'other';
}

interface BrowserStats {
  browser: string;
  count: number;
  percentage: number;
}

interface OSStats {
  os: string;
  count: number;
  percentage: number;
}

interface CountryStats {
  country: string;
  count: number;
  percentage: number;
}

interface MusicTrackStats {
  track_id: string;
  title: string;
  artist: string | null;
  album_title: string | null;
  play_count: number;
}

interface PhotoViewStats {
  photo_id: string;
  photo_url: string;
  album_title: string | null;
  album_id: string | null;
  view_count: number;
}

interface AlbumViewStats {
  album_id: string;
  album_name: string;
  total_views: number;
  photo_count: number;
}

interface SectionViewStats {
  section_id: string;
  section_name: string;
  page_path: string;
  view_count: number;
  avg_duration_ms: number;
  unique_viewers: number;
}

export default function Statistics() {
  const [loading, setLoading] = useState(true);
  const [totalVisits, setTotalVisits] = useState(0);
  const [uniqueVisitors, setUniqueVisitors] = useState(0);
  const [todayVisits, setTodayVisits] = useState(0);
  const [pageStats, setPageStats] = useState<PageStats[]>([]);
  const [dailyStats, setDailyStats] = useState<DailyStats[]>([]);
  const [referrerStats, setReferrerStats] = useState<ReferrerStats[]>([]);
  const [entryVisits, setEntryVisits] = useState(0);
  const [topReferrers, setTopReferrers] = useState<TopReferrer[]>([]);
  const [deviceStats, setDeviceStats] = useState<DeviceStats[]>([]);
  const [browserStats, setBrowserStats] = useState<BrowserStats[]>([]);
  const [osStats, setOSStats] = useState<OSStats[]>([]);
  const [countryStats, setCountryStats] = useState<CountryStats[]>([]);
  const [timeRange, setTimeRange] = useState<'7d' | '30d' | 'all'>('7d');

  // Music stats
  const [musicTrackStats, setMusicTrackStats] = useState<MusicTrackStats[]>([]);
  const [totalPlays, setTotalPlays] = useState(0);
  const [uniqueListeners, setUniqueListeners] = useState(0);

  // Photo stats
  const [photoViewStats, setPhotoViewStats] = useState<PhotoViewStats[]>([]);
  const [totalPhotoViews, setTotalPhotoViews] = useState(0);
  const [uniquePhotoViewers, setUniquePhotoViewers] = useState(0);
  const [albumViewStats, setAlbumViewStats] = useState<AlbumViewStats[]>([]);
  const [totalPhotosTracked, setTotalPhotosTracked] = useState(0);

  // Section stats
  const [sectionStats, setSectionStats] = useState<SectionViewStats[]>([]);
  const [totalSectionViews, setTotalSectionViews] = useState(0);
  const [hourlyStats, setHourlyStats] = useState<number[]>(Array(24).fill(0));



  const fetchStats = async () => {
    if (!supabase) return;
    setLoading(true);

    try {
      // Calculate date range
      const now = new Date();
      let startDate: Date | null = null;

      if (timeRange === '7d') {
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      } else if (timeRange === '30d') {
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      }

      // Build query
      const { data: visits, error } = await fetchAllRows((from, to) => {
        let q = supabase!.from('page_visits').select('*').order('id').range(from, to);
        if (startDate) q = q.gte('created_at', startDate.toISOString());
        return q;
      });

      if (error) {
        console.error('Error fetching stats:', error);
        return;
      }

      if (!visits) return;

      // Calculate total visits
      setTotalVisits(visits.length);

      // Calculate unique visitors
      const uniqueIds = new Set(visits.map((v) => v.visitor_id));
      setUniqueVisitors(uniqueIds.size);

      // Calculate today's visits
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const todayCount = visits.filter((v) => new Date(v.created_at) >= todayStart).length;
      setTodayVisits(todayCount);

      // Calculate page stats
      const pageCounts: Record<string, number> = {};
      visits.forEach((v) => {
        pageCounts[v.page_path] = (pageCounts[v.page_path] || 0) + 1;
      });
      const sortedPages = Object.entries(pageCounts).
      map(([page_path, visit_count]) => ({ page_path, visit_count })).
      sort((a, b) => b.visit_count - a.visit_count);
      setPageStats(sortedPages);

      // Calculate daily stats (last 7 or 30 days)
      const days = timeRange === '7d' ? 7 : timeRange === '30d' ? 30 : 30;
      const dailyData: DailyStats[] = [];

      for (let i = days - 1; i >= 0; i--) {
        const date = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
        date.setHours(0, 0, 0, 0);
        const nextDate = new Date(date.getTime() + 24 * 60 * 60 * 1000);

        const dayVisits = visits.filter((v) => {
          const visitDate = new Date(v.created_at);
          return visitDate >= date && visitDate < nextDate;
        });

        const uniqueDay = new Set(dayVisits.map((v) => v.visitor_id));

        dailyData.push({
          date: date.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }),
          visits: dayVisits.length,
          unique_visitors: uniqueDay.size
        });
      }

      setDailyStats(dailyData);

      // Calculate referrer stats
      const searchEngines = ['google', 'bing', 'yahoo', 'duckduckgo', 'ecosia', 'baidu', 'yandex'];
      const socialMedia = ['facebook', 'twitter', 'instagram', 'linkedin', 'tiktok', 'youtube', 'pinterest', 'reddit', 'x.com', 't.co'];

      // Eigene Adressen = Seitenwechsel innerhalb der Website, keine Herkunft von außen
      const ownHosts = new Set([window.location.host, 'localhost', '127.0.0.1', 'meifort.com', 'www.meifort.com']);
      const isInternal = (u: URL) => ownHosts.has(u.host) || ownHosts.has(u.hostname);
      let internalCount = 0;
      let directCount = 0;
      let searchCount = 0;
      let socialCount = 0;
      let externalCount = 0;
      const referrerDomains: Record<string, number> = {};

      visits.forEach((v) => {
        const referrer = v.referrer;

        if (!referrer || referrer === '' || referrer === 'null') {
          directCount++;
        } else {
          try {
            const url = new URL(referrer);
            if (isInternal(url)) {
              internalCount++;
              return;
            }
            const domain = url.hostname.toLowerCase().replace(/^www\./, '');

            // Count domain occurrences for top referrers
            if (domain) {
              referrerDomains[domain] = (referrerDomains[domain] || 0) + 1;
            }

            // Categorize
            if (searchEngines.some((se) => domain.includes(se))) {
              searchCount++;
            } else if (socialMedia.some((sm) => domain.includes(sm))) {
              socialCount++;
            } else {
              externalCount++;
            }
          } catch {
            directCount++;
          }
        }
      });

      // Anteile beziehen sich auf Einstiege (ohne interne Seitenwechsel)
      setEntryVisits(visits.length - internalCount);
      const entryTotal = visits.length - internalCount || 1;
      const total = visits.length || 1;
      setReferrerStats([
      { source: 'Direkt', count: directCount, percentage: Math.round(directCount / entryTotal * 100), icon: 'direct' },
      { source: 'Suchmaschinen', count: searchCount, percentage: Math.round(searchCount / entryTotal * 100), icon: 'search' },
      { source: 'Social Media', count: socialCount, percentage: Math.round(socialCount / entryTotal * 100), icon: 'social' },
      { source: 'Andere Websites', count: externalCount, percentage: Math.round(externalCount / entryTotal * 100), icon: 'external' }]
      );

      // Top referrers (excluding direct)
      const sortedReferrers = Object.entries(referrerDomains).
      map(([domain, count]) => ({ domain, count })).
      sort((a, b) => b.count - a.count).
      slice(0, 10);
      setTopReferrers(sortedReferrers);

      // Parse user agents for device and browser stats
      let mobileCount = 0;
      let tabletCount = 0;
      let desktopCount = 0;
      const browserCounts: Record<string, number> = {};

      visits.forEach((v) => {
        const ua = (v.user_agent || '').toLowerCase();

        // Detect device type
        if (/ipad|tablet|playbook|silk/.test(ua) || /android/.test(ua) && !/mobile/.test(ua)) {
          tabletCount++;
        } else if (/mobile|iphone|ipod|android|blackberry|opera mini|iemobile|wpdesktop/.test(ua)) {
          mobileCount++;
        } else {
          desktopCount++;
        }

        // Detect browser
        let browser = 'Andere';
        if (/edg\//.test(ua)) {
          browser = 'Edge';
        } else if (/opr\/|opera/.test(ua)) {
          browser = 'Opera';
        } else if (/chrome|crios/.test(ua) && !/edg/.test(ua)) {
          browser = 'Chrome';
        } else if (/safari/.test(ua) && !/chrome|crios/.test(ua)) {
          browser = 'Safari';
        } else if (/firefox|fxios/.test(ua)) {
          browser = 'Firefox';
        } else if (/msie|trident/.test(ua)) {
          browser = 'Internet Explorer';
        } else if (/samsung/.test(ua)) {
          browser = 'Samsung Internet';
        }
        browserCounts[browser] = (browserCounts[browser] || 0) + 1;
      });

      // Build device stats array, sort by count, and group small categories
      const allDevices = [
      { device: 'Desktop', count: desktopCount, icon: 'desktop' as const },
      { device: 'Smartphone', count: mobileCount, icon: 'mobile' as const },
      { device: 'Tablet', count: tabletCount, icon: 'tablet' as const }].
      sort((a, b) => b.count - a.count);

      // Take top 2 devices, group rest into "Andere"
      const top2Devices = allDevices.slice(0, 2).filter((d) => d.count > 0);
      const restDevices = allDevices.slice(2);
      const otherDeviceCount = restDevices.reduce((sum, d) => sum + d.count, 0);

      const finalDeviceStats: DeviceStats[] = top2Devices.map((d) => ({
        device: d.device,
        count: d.count,
        percentage: Math.round(d.count / total * 100),
        icon: d.icon
      }));

      if (otherDeviceCount > 0) {
        finalDeviceStats.push({
          device: 'Andere',
          count: otherDeviceCount,
          percentage: Math.round(otherDeviceCount / total * 100),
          icon: 'other'
        });
      }
      setDeviceStats(finalDeviceStats);

      const sortedBrowsers = Object.entries(browserCounts).
      map(([browser, count]) => ({
        browser,
        count,
        percentage: Math.round(count / total * 100)
      })).
      sort((a, b) => b.count - a.count);

      // Take top 3 and group rest into "Andere"
      const top3 = sortedBrowsers.slice(0, 3);
      const rest = sortedBrowsers.slice(3);
      const otherCount = rest.reduce((sum, b) => sum + b.count, 0);

      const finalBrowserStats = [...top3];
      if (otherCount > 0) {
        finalBrowserStats.push({
          browser: 'Andere',
          count: otherCount,
          percentage: Math.round(otherCount / total * 100)
        });
      }
      setBrowserStats(finalBrowserStats);

      // Parse OS from user agent
      const osCounts: Record<string, number> = {};
      visits.forEach((v) => {
        const ua = (v.user_agent || '').toLowerCase();
        let os = 'Andere';

        if (/windows/.test(ua)) {
          os = 'Windows';
        } else if (/macintosh|mac os x/.test(ua)) {
          os = 'macOS';
        } else if (/iphone|ipad|ipod/.test(ua)) {
          os = 'iOS';
        } else if (/android/.test(ua)) {
          os = 'Android';
        } else if (/linux/.test(ua)) {
          os = 'Linux';
        } else if (/cros/.test(ua)) {
          os = 'Chrome OS';
        }
        osCounts[os] = (osCounts[os] || 0) + 1;
      });

      const sortedOS = Object.entries(osCounts).
      map(([os, count]) => ({
        os,
        count,
        percentage: Math.round(count / total * 100)
      })).
      sort((a, b) => b.count - a.count);

      // Top 3 OS + Andere
      const top3OS = sortedOS.slice(0, 3);
      const restOS = sortedOS.slice(3);
      const otherOSCount = restOS.reduce((sum, o) => sum + o.count, 0);

      const finalOSStats = [...top3OS];
      if (otherOSCount > 0) {
        finalOSStats.push({
          os: 'Andere',
          count: otherOSCount,
          percentage: Math.round(otherOSCount / total * 100)
        });
      }
      setOSStats(finalOSStats);

      // Parse country stats
      const countryCounts: Record<string, number> = {};
      visits.forEach((v) => {
        const country = v.country || 'Unbekannt';
        countryCounts[country] = (countryCounts[country] || 0) + 1;
      });

      const sortedCountries = Object.entries(countryCounts).
      map(([country, count]) => ({
        country,
        count,
        percentage: Math.round(count / total * 100)
      })).
      sort((a, b) => b.count - a.count);

      // Top 5 countries + Andere
      const top5Countries = sortedCountries.slice(0, 5);
      const restCountries = sortedCountries.slice(5);
      const otherCountryCount = restCountries.reduce((sum, c) => sum + c.count, 0);

      const finalCountryStats = [...top5Countries];
      if (otherCountryCount > 0) {
        finalCountryStats.push({
          country: 'Andere',
          count: otherCountryCount,
          percentage: Math.round(otherCountryCount / total * 100)
        });
      }
      setCountryStats(finalCountryStats);

      // Fetch music play statistics
      const { data: playsData } = await fetchAllRows((from, to) => {
        let q = supabase!.from('music_plays').select('track_id, user_id, played_at').order('id').range(from, to);
        if (startDate) q = q.gte('played_at', startDate.toISOString());
        return q;
      });

      if (playsData && playsData.length > 0) {
        setTotalPlays(playsData.length);

        // Unique listeners
        const uniqueUserIds = new Set(playsData.map((p) => p.user_id).filter(Boolean));
        setUniqueListeners(uniqueUserIds.size);

        // Count plays per track
        const trackPlayCounts: Record<string, number> = {};
        playsData.forEach((p) => {
          trackPlayCounts[p.track_id] = (trackPlayCounts[p.track_id] || 0) + 1;
        });

        // Fetch track details
        const trackIds = Object.keys(trackPlayCounts);
        const { data: tracksData } = await supabase.
        from('music_tracks').
        select('id, title, artist, album_id').
        in('id', trackIds);

        // Fetch album titles
        const albumIds = [...new Set((tracksData || []).map((t) => t.album_id).filter(Boolean))] as string[];
        const { data: albumsData } = albumIds.length > 0 ?
        await supabase.from('music_albums').select('id, title').in('id', albumIds) :
        { data: [] };
        const albumMap = new Map((albumsData || []).map((a) => [a.id, a.title]));

        // Build track stats
        const trackStats: MusicTrackStats[] = (tracksData || []).map((track) => ({
          track_id: track.id,
          title: track.title,
          artist: track.artist,
          album_title: track.album_id ? albumMap.get(track.album_id) || null : null,
          play_count: trackPlayCounts[track.id] || 0
        })).sort((a, b) => b.play_count - a.play_count);

        setMusicTrackStats(trackStats);
      } else {
        setTotalPlays(0);
        setUniqueListeners(0);
        setMusicTrackStats([]);
      }

      // Fetch photo view statistics
      const { data: photoViewsData } = await fetchAllRows((from, to) => {
        let q = supabase!.from('photo_views').select('photo_id, user_id, viewed_at').order('id').range(from, to);
        if (startDate) q = q.gte('viewed_at', startDate.toISOString());
        return q;
      });

      if (photoViewsData && photoViewsData.length > 0) {
        setTotalPhotoViews(photoViewsData.length);

        // Unique viewers
        const uniqueViewerIds = new Set(photoViewsData.map((p) => p.user_id).filter(Boolean));
        setUniquePhotoViewers(uniqueViewerIds.size);

        // Count views per photo
        const photoViewCounts: Record<string, number> = {};
        photoViewsData.forEach((p) => {
          photoViewCounts[p.photo_id] = (photoViewCounts[p.photo_id] || 0) + 1;
        });

        // Fetch photo details
        const photoIds = Object.keys(photoViewCounts);
        const { data: photosData } = await supabase.
        from('photos').
        select('id, file_path, album_id').
        in('id', photoIds);

        // Fetch album names for photos
        const photoAlbumIds = [...new Set((photosData || []).map((p) => p.album_id).filter(Boolean))] as string[];
        const { data: photoAlbumsData } = photoAlbumIds.length > 0 ?
        await supabase.from('photo_albums').select('id, name').in('id', photoAlbumIds) :
        { data: [] };
        const photoAlbumMap = new Map((photoAlbumsData || []).map((a) => [a.id, a.name]));

        // Generate signed URLs for photos
        const photosWithUrls = await Promise.all(
          (photosData || []).map(async (photo) => {
            const { data: urlData } = await supabase.storage.
            from('photos').
            createSignedUrl(photo.file_path, 3600);
            return {
              ...photo,
              signed_url: urlData?.signedUrl || ''
            };
          })
        );

        // Build photo stats
        const photoStats: PhotoViewStats[] = photosWithUrls.map((photo) => ({
          photo_id: photo.id,
          photo_url: photo.signed_url,
          album_id: photo.album_id || null,
          album_title: photo.album_id ? photoAlbumMap.get(photo.album_id) || null : null,
          view_count: photoViewCounts[photo.id] || 0
        })).sort((a, b) => b.view_count - a.view_count);

        setPhotoViewStats(photoStats);
        setTotalPhotosTracked(photoStats.length);

        // Build album stats
        const albumViewCounts: Record<string, {views: number;photos: Set<string>;}> = {};
        photoStats.forEach((photo) => {
          if (photo.album_id) {
            if (!albumViewCounts[photo.album_id]) {
              albumViewCounts[photo.album_id] = { views: 0, photos: new Set() };
            }
            albumViewCounts[photo.album_id].views += photo.view_count;
            albumViewCounts[photo.album_id].photos.add(photo.photo_id);
          }
        });

        const albumStats: AlbumViewStats[] = Object.entries(albumViewCounts).
        map(([albumId, data]) => ({
          album_id: albumId,
          album_name: photoAlbumMap.get(albumId) || 'Unbekannt',
          total_views: data.views,
          photo_count: data.photos.size
        })).
        sort((a, b) => b.total_views - a.total_views);

        setAlbumViewStats(albumStats);
      } else {
        setTotalPhotoViews(0);
        setUniquePhotoViewers(0);
        setPhotoViewStats([]);
        setAlbumViewStats([]);
        setTotalPhotosTracked(0);
      }

      // Fetch section view statistics
      const { data: sectionViewsData } = await fetchAllRows((from, to) => {
        let q = supabase!.from('section_views').select('*').order('id').range(from, to);
        if (startDate) q = q.gte('created_at', startDate.toISOString());
        return q;
      });

      if (sectionViewsData && sectionViewsData.length > 0) {
        setTotalSectionViews(sectionViewsData.length);

        // Aggregate by section
        const sectionAggregates: Record<string, {
          section_name: string;
          page_path: string;
          views: number;
          total_duration: number;
          visitors: Set<string>;
        }> = {};

        sectionViewsData.forEach((sv) => {
          const key = `${sv.page_path}:${sv.section_id}`;
          if (!sectionAggregates[key]) {
            sectionAggregates[key] = {
              section_name: sv.section_name,
              page_path: sv.page_path,
              views: 0,
              total_duration: 0,
              visitors: new Set()
            };
          }
          sectionAggregates[key].views++;
          sectionAggregates[key].total_duration += sv.view_duration_ms || 0;
          sectionAggregates[key].visitors.add(sv.visitor_id);
        });

        const sectionStatsArray: SectionViewStats[] = Object.entries(sectionAggregates).
        map(([key, data]) => ({
          section_id: key.split(':')[1],
          section_name: data.section_name,
          page_path: data.page_path,
          view_count: data.views,
          avg_duration_ms: Math.round(data.total_duration / data.views),
          unique_viewers: data.visitors.size
        })).
        sort((a, b) => b.view_count - a.view_count);

        setSectionStats(sectionStatsArray);

        // Calculate hourly distribution
        const hourlyCounts = Array(24).fill(0);
        sectionViewsData.forEach((sv) => {
          const hour = new Date(sv.created_at).getHours();
          hourlyCounts[hour]++;
        });
        setHourlyStats(hourlyCounts);
      } else {
        setTotalSectionViews(0);
        setSectionStats([]);
        setHourlyStats(Array(24).fill(0));
      }
    } catch (err) {
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeRange]);

  const getPageName = (path: string): string => {
    const names: Record<string, string> = {
      '/': 'Startseite',
      '/lebenslauf': 'Lebenslauf',
      '/fotoalbum': 'Fotoalbum',
      '/kontakt': 'Kontakt',
      '/musikbox': 'Musikbox',
      '/filebox': 'Filebox',
      '/anmelden': 'Anmelden'
    };
    return names[path] || path;
  };

  const maxVisits = Math.max(...dailyStats.map((d) => d.visits), 1);

  if (loading) {
    return (
      <div data-ev-id="ev_d308bebccc" className="flex items-center justify-center py-12">
        <RefreshCw className="w-8 h-8 animate-spin text-primary" />
      </div>);

  }

  return (
    <div data-ev-id="ev_5d2eb056f0" className="flex flex-col gap-6">
      {/* Time Range Selector */}
      <div data-ev-id="ev_ac37278225" className="flex items-center justify-between">
        <h2 data-ev-id="ev_d6ac71d2d6" className="text-xl font-semibold text-text flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-primary" />
          Website-Statistiken
        </h2>
        <div data-ev-id="ev_b9909d0ce6" className="flex items-center gap-2">
          <button data-ev-id="ev_2d5d47c47a"
          onClick={() => setTimeRange('7d')}
          className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${
          timeRange === '7d' ?
          'bg-primary text-primary-foreground' :
          'bg-surface text-text-muted hover:bg-muted'}`
          }>

            7 Tage
          </button>
          <button data-ev-id="ev_f00a376958"
          onClick={() => setTimeRange('30d')}
          className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${
          timeRange === '30d' ?
          'bg-primary text-primary-foreground' :
          'bg-surface text-text-muted hover:bg-muted'}`
          }>

            30 Tage
          </button>
          <button data-ev-id="ev_5eeb8dde02"
          onClick={() => setTimeRange('all')}
          className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${
          timeRange === 'all' ?
          'bg-primary text-primary-foreground' :
          'bg-surface text-text-muted hover:bg-muted'}`
          }>

            Gesamt
          </button>
          <button data-ev-id="ev_87126c1596"
          onClick={fetchStats}
          className="p-2 text-text-muted hover:text-primary hover:bg-primary/10 rounded-lg transition-colors ml-2"
          title="Aktualisieren">

            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Overview Cards */}
      <div data-ev-id="ev_422bec78a8" className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div data-ev-id="ev_4e8df9044d" className="bg-surface border border-border rounded-xl p-4">
          <div data-ev-id="ev_ee30cb19f2" className="flex items-center gap-3">
            <div data-ev-id="ev_124114cc6e" className="p-2 bg-primary/10 rounded-lg">
              <Eye className="w-5 h-5 text-primary" />
            </div>
            <div data-ev-id="ev_b5a470068a">
              <p data-ev-id="ev_af55c4f3d5" className="text-text-muted text-sm">Seitenaufrufe</p>
              <p data-ev-id="ev_17be6849cd" className="text-2xl font-bold text-text">{totalVisits.toLocaleString('de-DE')}</p>
            </div>
          </div>
        </div>

        <div data-ev-id="ev_d12df501d6" className="bg-surface border border-border rounded-xl p-4">
          <div data-ev-id="ev_2c72f15d7d" className="flex items-center gap-3">
            <div data-ev-id="ev_23f07c344c" className="p-2 bg-green-500/10 rounded-lg">
              <Users className="w-5 h-5 text-green-500" />
            </div>
            <div data-ev-id="ev_a5ef4d32dd">
              <p data-ev-id="ev_07e3a7869a" className="text-text-muted text-sm">Eindeutige Besucher</p>
              <p data-ev-id="ev_7a75d521d2" className="text-2xl font-bold text-text">{uniqueVisitors.toLocaleString('de-DE')}</p>
            </div>
          </div>
        </div>

        <div data-ev-id="ev_27e4cdb882" className="bg-surface border border-border rounded-xl p-4">
          <div data-ev-id="ev_74517b7a01" className="flex items-center gap-3">
            <div data-ev-id="ev_08ad6ed061" className="p-2 bg-blue-500/10 rounded-lg">
              <Clock className="w-5 h-5 text-blue-500" />
            </div>
            <div data-ev-id="ev_62ce3245d3">
              <p data-ev-id="ev_5554f72c59" className="text-text-muted text-sm">Heute</p>
              <p data-ev-id="ev_fd086e0e39" className="text-2xl font-bold text-text">{todayVisits.toLocaleString('de-DE')}</p>
            </div>
          </div>
        </div>

        <div data-ev-id="ev_9321732a75" className="bg-surface border border-border rounded-xl p-4">
          <div data-ev-id="ev_b44c56ffcf" className="flex items-center gap-3">
            <div data-ev-id="ev_e4f0c3c08d" className="p-2 bg-purple-500/10 rounded-lg">
              <TrendingUp className="w-5 h-5 text-purple-500" />
            </div>
            <div data-ev-id="ev_844049a1e2">
              <p data-ev-id="ev_0579db631a" className="text-text-muted text-sm">Ø pro Tag</p>
              <p data-ev-id="ev_64655387db" className="text-2xl font-bold text-text">
                {dailyStats.length > 0 ?
                Math.round(totalVisits / dailyStats.length).toLocaleString('de-DE') :
                '0'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Charts Section */}
      <div data-ev-id="ev_624987a2c4" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Daily Visits Chart */}
        <div data-ev-id="ev_16b2acd359" className="bg-surface border border-border rounded-xl p-4">
          <h3 data-ev-id="ev_b33f1edb63" className="text-lg font-medium text-text mb-4 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-primary" />
            Besuche pro Tag
          </h3>
          <div data-ev-id="ev_3b40321bc4" className="flex flex-col gap-2">
            {dailyStats.length === 0 ?
            <p data-ev-id="ev_e1f277b2fc" className="text-text-muted text-center py-8">Keine Daten vorhanden</p> :

            <div data-ev-id="ev_292bba2ad9" className="flex items-end gap-1 h-40">
                {dailyStats.map((day, i) =>
              <div data-ev-id="ev_da261d32c3" key={i} className="flex-1 flex flex-col items-center gap-1">
                    <div data-ev-id="ev_c6516b6166"
                className="w-full bg-primary/80 rounded-t transition-all hover:bg-primary"
                style={{ height: `${day.visits / maxVisits * 100}%`, minHeight: day.visits > 0 ? '4px' : '0' }}
                title={`${day.date}: ${day.visits} Besuche`} />

                    {dailyStats.length <= 14 &&
                <span data-ev-id="ev_ce84a67267" className="text-[10px] text-text-muted rotate-0">{day.date}</span>
                }
                  </div>
              )}
              </div>
            }
          </div>
        </div>

        {/* Top Pages */}
        <div data-ev-id="ev_2855146eae" className="bg-surface border border-border rounded-xl p-4">
          <h3 data-ev-id="ev_022ea6e86f" className="text-lg font-medium text-text mb-4 flex items-center gap-2">
            <Globe className="w-4 h-4 text-primary" />
            Beliebte Seiten
          </h3>
          <div data-ev-id="ev_abb8957cad" className="flex flex-col gap-3">
            {pageStats.length === 0 ?
            <p data-ev-id="ev_5047c22865" className="text-text-muted text-center py-8">Keine Daten vorhanden</p> :

            pageStats.slice(0, 5).map((page, i) =>
            <div data-ev-id="ev_1e3a9b822d" key={page.page_path} className="flex items-center gap-3">
                  <span data-ev-id="ev_fa5c5f0d61" className="w-6 h-6 flex items-center justify-center bg-primary/10 text-primary text-sm font-medium rounded">
                    {i + 1}
                  </span>
                  <div data-ev-id="ev_b5d0994628" className="flex-1">
                    <div data-ev-id="ev_259c195e80" className="flex items-center justify-between mb-1">
                      <span data-ev-id="ev_83506629bb" className="text-text font-medium">{getPageName(page.page_path)}</span>
                      <span data-ev-id="ev_96818dd0bd" className="text-text-muted text-sm">{page.visit_count.toLocaleString('de-DE')}</span>
                    </div>
                    <div data-ev-id="ev_c52dab1bff" className="h-2 bg-muted rounded-full overflow-hidden">
                      <div data-ev-id="ev_3488fb77a9"
                  className="h-full bg-primary rounded-full transition-all"
                  style={{ width: `${page.visit_count / (pageStats[0]?.visit_count || 1) * 100}%` }} />

                    </div>
                  </div>
                </div>
            )
            }
          </div>
        </div>
      </div>

      {/* Traffic Sources Section */}
      <div data-ev-id="ev_a94d7cf668" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Traffic Sources Overview */}
        <div data-ev-id="ev_3983784738" className="bg-surface border border-border rounded-xl p-4">
          <h3 data-ev-id="ev_bc9a79a853" className="text-lg font-medium text-text mb-4 flex items-center gap-2">
            <Share2 className="w-4 h-4 text-primary" />
            Traffic-Quellen
          </h3>
          <p className="text-xs text-text-muted -mt-3 mb-3">Bezogen auf {entryVisits} Einstiege – Seitenwechsel innerhalb der Website zählen nicht als Quelle.</p>
          <div data-ev-id="ev_17a15572ca" className="flex flex-col gap-3">
            {referrerStats.map((stat) => {
              const IconComponent = stat.icon === 'direct' ? Link2 :
              stat.icon === 'search' ? Search :
              stat.icon === 'social' ? Share2 :
              ExternalLink;
              const colors = {
                direct: 'bg-blue-500/10 text-blue-500',
                search: 'bg-green-500/10 text-green-500',
                social: 'bg-pink-500/10 text-pink-500',
                external: 'bg-orange-500/10 text-orange-500'
              };
              return (
                <div data-ev-id="ev_96af4a8b31" key={stat.source} className="flex items-center gap-3">
                  <div data-ev-id="ev_ea55fd1faf" className={`p-2 rounded-lg ${colors[stat.icon]}`}>
                    <IconComponent className="w-4 h-4" />
                  </div>
                  <div data-ev-id="ev_c3cf7dac9d" className="flex-1">
                    <div data-ev-id="ev_1685e637e6" className="flex items-center justify-between mb-1">
                      <span data-ev-id="ev_0d475b9581" className="text-text font-medium">{stat.source}</span>
                      <span data-ev-id="ev_c11fe8c639" className="text-text-muted text-sm">
                        {stat.count.toLocaleString('de-DE')} ({stat.percentage}%)
                      </span>
                    </div>
                    <div data-ev-id="ev_f06b9cd2ef" className="h-2 bg-muted rounded-full overflow-hidden">
                      <div data-ev-id="ev_63e0138f14"
                      className={`h-full rounded-full transition-all ${
                      stat.icon === 'direct' ? 'bg-blue-500' :
                      stat.icon === 'search' ? 'bg-green-500' :
                      stat.icon === 'social' ? 'bg-pink-500' :
                      'bg-orange-500'}`
                      }
                      style={{ width: `${stat.percentage}%` }} />

                    </div>
                  </div>
                </div>);

            })}
          </div>
        </div>

        {/* Top Referrers */}
        <div data-ev-id="ev_a12c0a3bde" className="bg-surface border border-border rounded-xl p-4">
          <h3 data-ev-id="ev_8d41913184" className="text-lg font-medium text-text mb-4 flex items-center gap-2">
            <ExternalLink className="w-4 h-4 text-primary" />
            Top Referrer
          </h3>
          <div data-ev-id="ev_264f6b1809" className="flex flex-col gap-2">
            {topReferrers.length === 0 ?
            <p data-ev-id="ev_81b33130b5" className="text-text-muted text-center py-8">Keine externen Referrer vorhanden</p> :

            topReferrers.map((ref, i) =>
            <div data-ev-id="ev_f2f725d3d2" key={ref.domain} className="flex items-center gap-3 py-2 border-b border-border last:border-0">
                  <span data-ev-id="ev_8e482ceb25" className="w-6 h-6 flex items-center justify-center bg-primary/10 text-primary text-xs font-medium rounded">
                    {i + 1}
                  </span>
                  <span data-ev-id="ev_194d177ad7" className="flex-1 text-text truncate" title={ref.domain}>
                    {ref.domain}
                  </span>
                  <span data-ev-id="ev_60457e5241" className="text-text-muted text-sm">
                    {ref.count.toLocaleString('de-DE')}
                  </span>
                </div>
            )
            }
          </div>
        </div>
      </div>

      {/* Device & Browser Stats Section */}
      <div data-ev-id="ev_1ed5ccb7f2" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Device Stats */}
        <div data-ev-id="ev_9f9294bdaa" className="bg-surface border border-border rounded-xl p-4">
          <h3 data-ev-id="ev_99560b1723" className="text-lg font-medium text-text mb-4 flex items-center gap-2">
            <Monitor className="w-4 h-4 text-primary" />
            Geräte
          </h3>
          <div data-ev-id="ev_b243fca871" className="flex flex-col gap-3">
            {deviceStats.map((stat) => {
              const IconComponent = stat.icon === 'mobile' ? Smartphone :
              stat.icon === 'tablet' ? Tablet :
              stat.icon === 'other' ? BarChart3 :
              Monitor;
              const colors: Record<string, string> = {
                desktop: 'bg-blue-500/10 text-blue-500',
                mobile: 'bg-green-500/10 text-green-500',
                tablet: 'bg-purple-500/10 text-purple-500',
                other: 'bg-gray-500/10 text-gray-500'
              };
              const barColors: Record<string, string> = {
                desktop: 'bg-blue-500',
                mobile: 'bg-green-500',
                tablet: 'bg-purple-500',
                other: 'bg-gray-500'
              };
              return (
                <div data-ev-id="ev_56fc3d3a48" key={stat.device} className="flex items-center gap-3">
                  <div data-ev-id="ev_191405b152" className={`p-2 rounded-lg ${colors[stat.icon]}`}>
                    <IconComponent className="w-4 h-4" />
                  </div>
                  <div data-ev-id="ev_3d8405ceb3" className="flex-1">
                    <div data-ev-id="ev_c56f63431a" className="flex items-center justify-between mb-1">
                      <span data-ev-id="ev_0fac58b99a" className="text-text font-medium">{stat.device}</span>
                      <span data-ev-id="ev_21bf07bb79" className="text-text-muted text-sm">
                        {stat.count.toLocaleString('de-DE')} ({stat.percentage}%)
                      </span>
                    </div>
                    <div data-ev-id="ev_9e8b3be115" className="h-2 bg-muted rounded-full overflow-hidden">
                      <div data-ev-id="ev_fa22b209fc"
                      className={`h-full rounded-full transition-all ${barColors[stat.icon]}`}
                      style={{ width: `${stat.percentage}%` }} />

                    </div>
                  </div>
                </div>);

            })}
          </div>
        </div>

        {/* Browser Stats */}
        <div data-ev-id="ev_c6e9398f53" className="bg-surface border border-border rounded-xl p-4">
          <h3 data-ev-id="ev_925ae99efc" className="text-lg font-medium text-text mb-4 flex items-center gap-2">
            <Chrome className="w-4 h-4 text-primary" />
            Browser
          </h3>
          <div data-ev-id="ev_0ae86059d2" className="flex flex-col gap-2">
            {browserStats.length === 0 ?
            <p data-ev-id="ev_4cfa0cb555" className="text-text-muted text-center py-8">Keine Daten vorhanden</p> :

            browserStats.map((stat, i) => {
              const barColors = [
              'bg-blue-500',
              'bg-green-500',
              'bg-orange-500',
              'bg-purple-500',
              'bg-pink-500',
              'bg-cyan-500'];

              return (
                <div data-ev-id="ev_eefd3006b3" key={stat.browser} className="flex items-center gap-3">
                    <span data-ev-id="ev_1592235ddb" className="w-6 h-6 flex items-center justify-center bg-primary/10 text-primary text-xs font-medium rounded">
                      {i + 1}
                    </span>
                    <div data-ev-id="ev_6fc67285e8" className="flex-1">
                      <div data-ev-id="ev_1aeeb6d5f6" className="flex items-center justify-between mb-1">
                        <span data-ev-id="ev_fec57b6d47" className="text-text font-medium">{stat.browser}</span>
                        <span data-ev-id="ev_de6da67581" className="text-text-muted text-sm">
                          {stat.count.toLocaleString('de-DE')} ({stat.percentage}%)
                        </span>
                      </div>
                      <div data-ev-id="ev_94f8c7ec78" className="h-2 bg-muted rounded-full overflow-hidden">
                        <div data-ev-id="ev_9af07da0ec"
                      className={`h-full rounded-full transition-all ${barColors[i % barColors.length]}`}
                      style={{ width: `${stat.percentage}%` }} />

                      </div>
                    </div>
                  </div>);

            })
            }
          </div>
        </div>
      </div>

      {/* OS Stats */}
      <div data-ev-id="ev_51a1ec064f" className="bg-surface border border-border rounded-xl p-4">
        <h3 data-ev-id="ev_fdf98de297" className="text-lg font-medium text-text mb-4 flex items-center gap-2">
          <Laptop className="w-4 h-4 text-primary" />
          Betriebssystem
        </h3>
        <div data-ev-id="ev_d7be28e32e" className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {osStats.length === 0 ?
          <p data-ev-id="ev_679c4a8933" className="text-text-muted text-center py-8 col-span-full">Keine Daten vorhanden</p> :

          osStats.map((stat, i) => {
            const bgColors = [
            'bg-blue-500/10 border-blue-500/30',
            'bg-green-500/10 border-green-500/30',
            'bg-orange-500/10 border-orange-500/30',
            'bg-purple-500/10 border-purple-500/30',
            'bg-gray-500/10 border-gray-500/30'];

            const textColors = [
            'text-blue-500',
            'text-green-500',
            'text-orange-500',
            'text-purple-500',
            'text-gray-500'];

            return (
              <div data-ev-id="ev_e98a57b7aa"
              key={stat.os}
              className={`flex flex-col items-center p-4 rounded-xl border ${bgColors[i % bgColors.length]}`}>

                  <div data-ev-id="ev_ae09679058" className={`mb-2 ${textColors[i % textColors.length]}`}>
                    <OSIcon os={stat.os} />
                  </div>
                  <span data-ev-id="ev_ec4a6bbcb3" className="text-text font-medium text-sm">{stat.os}</span>
                  <span data-ev-id="ev_97dcb999fb" className="text-xl font-bold text-text">{stat.percentage}%</span>
                  <span data-ev-id="ev_a9862d8d84" className="text-text-muted text-xs">
                    {stat.count.toLocaleString('de-DE')} Besuche
                  </span>
                </div>);

          })
          }
        </div>
      </div>

      {/* Country Stats with Map */}
      <div data-ev-id="ev_62a2e0208d" className="bg-surface border border-border rounded-xl p-4">
        <h3 data-ev-id="ev_ed54872459" className="text-lg font-medium text-text mb-4 flex items-center gap-2">
          <MapPin className="w-4 h-4 text-primary" />
          Land / Region
        </h3>
        <div data-ev-id="ev_fa414d4e65">
          {/* Country List */}
          <div data-ev-id="ev_03a2a80947" className="flex flex-col gap-2">
            {countryStats.length === 0 ?
            <p data-ev-id="ev_657420a2e8" className="text-text-muted text-center py-8">Keine Daten vorhanden</p> :

            countryStats.map((stat, i) => {
              const barColors = [
              'bg-blue-500',
              'bg-green-500',
              'bg-orange-500',
              'bg-purple-500',
              'bg-pink-500',
              'bg-gray-500'];

              return (
                <div data-ev-id="ev_931c2c155a" key={stat.country} className="flex items-center gap-3">
                    <span data-ev-id="ev_e3f08cfe92" className="w-6 h-6 flex items-center justify-center bg-primary/10 text-primary text-xs font-medium rounded">
                      {i + 1}
                    </span>
                    <div data-ev-id="ev_2c23bcea47" className="flex-1">
                      <div data-ev-id="ev_00df3d34d1" className="flex items-center justify-between mb-1">
                        <span data-ev-id="ev_f3db38f10b" className="text-text font-medium">{stat.country}</span>
                        <span data-ev-id="ev_d12ad6eb49" className="text-text-muted text-sm">
                          {stat.count.toLocaleString('de-DE')} ({stat.percentage}%)
                        </span>
                      </div>
                      <div data-ev-id="ev_2bb0b34f56" className="h-2 bg-muted rounded-full overflow-hidden">
                        <div data-ev-id="ev_65edc55112"
                      className={`h-full rounded-full transition-all ${barColors[i % barColors.length]}`}
                      style={{ width: `${stat.percentage}%` }} />

                      </div>
                    </div>
                  </div>);

            })
            }
          </div>
        </div>
      </div>

      {/* Photo Statistics */}
      <div data-ev-id="ev_84902cdb7b" className="bg-surface border border-border rounded-xl p-6">
        <h3 data-ev-id="ev_e4dbf58cd3" className="text-lg font-semibold text-text mb-6 flex items-center gap-2">
          <Image className="w-5 h-5 text-primary" />
          Fotoalbum-Statistiken
        </h3>
        
        {/* Photo Stats Summary - 4 Cards */}
        <div data-ev-id="ev_e9bc2efbf5" className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <div data-ev-id="ev_67b998093a" className="bg-gradient-to-br from-primary/10 to-primary/5 rounded-xl p-5 border border-primary/20">
            <div data-ev-id="ev_8abdefab6a" className="flex items-center gap-3">
              <div data-ev-id="ev_27fe55e799" className="w-12 h-12 bg-primary/20 rounded-xl flex items-center justify-center">
                <Eye className="w-6 h-6 text-primary" />
              </div>
              <div data-ev-id="ev_0a2f03b7c5">
                <p data-ev-id="ev_59da82bf69" className="text-3xl font-bold text-text">{totalPhotoViews.toLocaleString('de-DE')}</p>
                <p data-ev-id="ev_132c930be9" className="text-text-muted text-sm">Ansichten gesamt</p>
              </div>
            </div>
          </div>
          <div data-ev-id="ev_20e50281f0" className="bg-gradient-to-br from-blue-500/10 to-blue-500/5 rounded-xl p-5 border border-blue-500/20">
            <div data-ev-id="ev_b026108ad8" className="flex items-center gap-3">
              <div data-ev-id="ev_739bf15ce3" className="w-12 h-12 bg-blue-500/20 rounded-xl flex items-center justify-center">
                <Users className="w-6 h-6 text-blue-500" />
              </div>
              <div data-ev-id="ev_749f1f79ec">
                <p data-ev-id="ev_135e730d91" className="text-3xl font-bold text-text">{uniquePhotoViewers.toLocaleString('de-DE')}</p>
                <p data-ev-id="ev_c1d2bba7f1" className="text-text-muted text-sm">Betrachter</p>
              </div>
            </div>
          </div>
          <div data-ev-id="ev_b3aff90a3a" className="bg-gradient-to-br from-emerald-500/10 to-emerald-500/5 rounded-xl p-5 border border-emerald-500/20">
            <div data-ev-id="ev_013a3dbe8e" className="flex items-center gap-3">
              <div data-ev-id="ev_72bfe5f79e" className="w-12 h-12 bg-emerald-500/20 rounded-xl flex items-center justify-center">
                <Image className="w-6 h-6 text-emerald-500" />
              </div>
              <div data-ev-id="ev_68fdbddb41">
                <p data-ev-id="ev_6dc49feff7" className="text-3xl font-bold text-text">{totalPhotosTracked.toLocaleString('de-DE')}</p>
                <p data-ev-id="ev_518f18242c" className="text-text-muted text-sm">Fotos angesehen</p>
              </div>
            </div>
          </div>
          <div data-ev-id="ev_109c9b0df8" className="bg-gradient-to-br from-amber-500/10 to-amber-500/5 rounded-xl p-5 border border-amber-500/20">
            <div data-ev-id="ev_d707ca9d28" className="flex items-center gap-3">
              <div data-ev-id="ev_cb96acb18f" className="w-12 h-12 bg-amber-500/20 rounded-xl flex items-center justify-center">
                <Folder className="w-6 h-6 text-amber-500" />
              </div>
              <div data-ev-id="ev_dea19c5cca">
                <p data-ev-id="ev_d4f3e3efd3" className="text-3xl font-bold text-text">{albumViewStats.length.toLocaleString('de-DE')}</p>
                <p data-ev-id="ev_d606b22433" className="text-text-muted text-sm">Alben mit Views</p>
              </div>
            </div>
          </div>
        </div>

        {/* Two Column Layout: Albums + Top Photos */}
        <div data-ev-id="ev_fbb2647e15" className="grid lg:grid-cols-3 gap-6">
          {/* Most Viewed Albums */}
          <div data-ev-id="ev_6c2c6f6372" className="lg:col-span-1">
            <h4 data-ev-id="ev_640d8fd3fc" className="text-md font-semibold text-text mb-4 flex items-center gap-2">
              <Folder className="w-4 h-4 text-primary" />
              Beliebteste Alben
            </h4>
            
            {albumViewStats.length === 0 ?
            <div data-ev-id="ev_8a9caf40b9" className="text-center py-8 text-text-muted bg-muted/30 rounded-xl">
                <Folder className="w-10 h-10 mx-auto mb-2 opacity-50" />
                <p data-ev-id="ev_e3f2aea222" className="text-sm">Keine Album-Daten</p>
              </div> :

            <div data-ev-id="ev_58709caf44" className="flex flex-col gap-3">
                {albumViewStats.slice(0, 5).map((album, index) => {
                const maxViews = albumViewStats[0]?.total_views || 1;
                const percentage = Math.round(album.total_views / maxViews * 100);
                const medals = ['🥇', '🥈', '🥉'];

                return (
                  <div data-ev-id="ev_59f8d759f1" key={album.album_id} className="bg-muted/30 rounded-xl p-4 hover:bg-muted/50 transition-colors">
                      <div data-ev-id="ev_b1574f34c5" className="flex items-center gap-3 mb-2">
                        <span data-ev-id="ev_da8bd59de0" className="text-lg">{medals[index] || `#${index + 1}`}</span>
                        <div data-ev-id="ev_ce6b4d6f02" className="flex-1 min-w-0">
                          <p data-ev-id="ev_cf51a5812d" className="font-medium text-text truncate">{album.album_name}</p>
                          <p data-ev-id="ev_b24b1699c8" className="text-text-muted text-xs">{album.photo_count} Fotos</p>
                        </div>
                        <div data-ev-id="ev_6376b67fdd" className="text-right">
                          <p data-ev-id="ev_0e3abcafef" className="font-bold text-text">{album.total_views.toLocaleString('de-DE')}</p>
                          <p data-ev-id="ev_8afff956a3" className="text-text-muted text-xs">Views</p>
                        </div>
                      </div>
                      <div data-ev-id="ev_8315ae0adc" className="h-2 bg-muted rounded-full overflow-hidden">
                        <div data-ev-id="ev_e595e8e4b4"
                      className="h-full bg-gradient-to-r from-primary to-primary/70 rounded-full transition-all"
                      style={{ width: `${percentage}%` }} />

                      </div>
                    </div>);

              })}
              </div>
            }
          </div>

          {/* Top Photos Gallery */}
          <div data-ev-id="ev_c28aa50625" className="lg:col-span-2">
            <h4 data-ev-id="ev_1312d0c9ad" className="text-md font-semibold text-text mb-4 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-primary" />
              Meistgesehene Fotos (Top 10)
            </h4>
            
            {photoViewStats.length === 0 ?
            <div data-ev-id="ev_c049cfde7c" className="text-center py-12 text-text-muted bg-muted/30 rounded-xl">
                <Image className="w-16 h-16 mx-auto mb-3 opacity-50" />
                <p data-ev-id="ev_71b2fe36b0">Noch keine Fotoansichten erfasst.</p>
              </div> :

            <div data-ev-id="ev_507d828eb0" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {photoViewStats.slice(0, 10).map((photo, index) => {
                const maxViews = photoViewStats[0]?.view_count || 1;
                const percentage = Math.round(photo.view_count / maxViews * 100);
                const isTop3 = index < 3;

                return (
                  <div data-ev-id="ev_fef2d7ebf6"
                  key={photo.photo_id}
                  className={`relative rounded-xl overflow-hidden group transition-all hover:scale-105 hover:shadow-xl ${
                  isTop3 ? 'ring-2 ring-primary/50' : ''}`
                  }>

                      <div data-ev-id="ev_7d36b752b4" className="aspect-square">
                        <img data-ev-id="ev_a9bc044170"
                      src={photo.photo_url}
                      alt={`Foto ${index + 1}`}
                      className="w-full h-full object-cover"
                      loading="lazy" />

                        {/* Gradient Overlay */}
                        <div data-ev-id="ev_e289e48ea5" className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                        
                        {/* Rank Badge */}
                        <div data-ev-id="ev_51cf94718f" className={`absolute top-2 left-2 w-8 h-8 rounded-full flex items-center justify-center shadow-lg ${
                      index === 0 ? 'bg-amber-500' :
                      index === 1 ? 'bg-gray-400' :
                      index === 2 ? 'bg-amber-700' : 'bg-primary'}`
                      }>
                          <span data-ev-id="ev_8987877e31" className="text-white font-bold text-sm">{index + 1}</span>
                        </div>
                        
                        {/* View Count Badge */}
                        <div data-ev-id="ev_bb162fd28b" className="absolute top-2 right-2 px-2 py-1 bg-black/60 backdrop-blur-sm rounded-lg flex items-center gap-1">
                          <Eye className="w-3 h-3 text-white" />
                          <span data-ev-id="ev_bd0c3c1730" className="text-white font-semibold text-xs">{photo.view_count.toLocaleString('de-DE')}</span>
                        </div>
                        
                        {/* Album Name */}
                        <div data-ev-id="ev_8a6a876b18" className="absolute bottom-0 left-0 right-0 p-3">
                          <p data-ev-id="ev_004a23b927" className="text-white text-xs font-medium truncate drop-shadow-lg">
                            {photo.album_title || 'Kein Album'}
                          </p>
                          {/* Progress Bar */}
                          <div data-ev-id="ev_b91837a241" className="h-1 bg-white/30 rounded-full overflow-hidden mt-2">
                            <div data-ev-id="ev_8f41ec5856"
                          className="h-full bg-white rounded-full transition-all"
                          style={{ width: `${percentage}%` }} />

                          </div>
                        </div>
                      </div>
                    </div>);

              })}
              </div>
            }
          </div>
        </div>
      </div>

      {/* Music Statistics */}
      <div data-ev-id="ev_cdc26294c2" className="bg-surface border border-border rounded-xl p-6">
        <h3 data-ev-id="ev_e11b255c24" className="text-lg font-semibold text-text mb-4 flex items-center gap-2">
          <Music className="w-5 h-5 text-primary" />
          Musikbox-Statistiken
        </h3>
        
        {/* Music Stats Summary */}
        <div data-ev-id="ev_10542598fb" className="grid grid-cols-2 gap-4 mb-6">
          <div data-ev-id="ev_f45241c154" className="bg-muted/50 rounded-lg p-4">
            <div data-ev-id="ev_4bb97eb1a8" className="flex items-center gap-3">
              <div data-ev-id="ev_c9905573ba" className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                <Play className="w-5 h-5 text-primary" />
              </div>
              <div data-ev-id="ev_043f0295c1">
                <p data-ev-id="ev_330bb2d8b6" className="text-2xl font-bold text-text">{totalPlays.toLocaleString('de-DE')}</p>
                <p data-ev-id="ev_038e3dfc27" className="text-text-muted text-sm">Wiedergaben gesamt</p>
              </div>
            </div>
          </div>
          <div data-ev-id="ev_a66ab387ee" className="bg-muted/50 rounded-lg p-4">
            <div data-ev-id="ev_23dde203fa" className="flex items-center gap-3">
              <div data-ev-id="ev_00c81689e8" className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                <Users className="w-5 h-5 text-primary" />
              </div>
              <div data-ev-id="ev_b9137c9369">
                <p data-ev-id="ev_8edd810110" className="text-2xl font-bold text-text">{uniqueListeners.toLocaleString('de-DE')}</p>
                <p data-ev-id="ev_7d2a1ee437" className="text-text-muted text-sm">Verschiedene Hörer</p>
              </div>
            </div>
          </div>
        </div>
        
        {/* Top Tracks */}
        <h4 data-ev-id="ev_f20a63aacf" className="text-md font-medium text-text mb-3 flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-primary" />
          Meistgespielte Titel
        </h4>
        
        {musicTrackStats.length === 0 ?
        <div data-ev-id="ev_f2cee42ba1" className="text-center py-8 text-text-muted">
            <Disc3 className="w-12 h-12 mx-auto mb-2 opacity-50" />
            <p data-ev-id="ev_b5a63427c8">Noch keine Wiedergaben erfasst.</p>
          </div> :

        <div data-ev-id="ev_b65728e815" className="flex flex-col gap-3">
            {musicTrackStats.slice(0, 10).map((track, index) => {
            const maxPlays = musicTrackStats[0]?.play_count || 1;
            const percentage = Math.round(track.play_count / maxPlays * 100);

            return (
              <div data-ev-id="ev_357eeca99e" key={track.track_id} className="bg-muted/30 rounded-lg p-3">
                  <div data-ev-id="ev_40fef75141" className="flex items-center gap-3">
                    <div data-ev-id="ev_8219cca8fb" className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center flex-shrink-0">
                      <span data-ev-id="ev_248dbc9511" className="text-primary font-bold text-sm">{index + 1}</span>
                    </div>
                    <div data-ev-id="ev_f2c502dfad" className="flex-1 min-w-0">
                      <div data-ev-id="ev_5a66f9c51d" className="flex items-center justify-between mb-1">
                        <div data-ev-id="ev_6223c3e845" className="min-w-0 flex-1">
                          <p data-ev-id="ev_32ac0e2285" className="text-text font-medium truncate">{track.title}</p>
                          <p data-ev-id="ev_ece3c732eb" className="text-text-muted text-sm truncate">
                            {track.artist || 'Unbekannter Künstler'}
                            {track.album_title && <span data-ev-id="ev_28459b19b5" className="text-text-subtle"> • {track.album_title}</span>}
                          </p>
                        </div>
                        <div data-ev-id="ev_196b176772" className="flex items-center gap-1 ml-3 flex-shrink-0">
                          <Play className="w-4 h-4 text-primary" />
                          <span data-ev-id="ev_5875ed4e9a" className="text-text font-semibold">{track.play_count.toLocaleString('de-DE')}</span>
                        </div>
                      </div>
                      <div data-ev-id="ev_4b1acea260" className="h-1.5 bg-muted rounded-full overflow-hidden">
                        <div data-ev-id="ev_7807ed9088"
                      className="h-full bg-primary rounded-full transition-all"
                      style={{ width: `${percentage}%` }} />

                      </div>
                    </div>
                  </div>
                </div>);

          })}
          </div>
        }
      </div>

      {/* Speicherbelegung (Free-Tier-Kontingent) */}
      <StorageUsage />

      {/* Filebox Statistics */}
      <FileboxStatistics />

      {/* Cloudflare: gesamter Datenverkehr inkl. Bots und Firewall */}
      <CloudflareStatistics days={timeRange === '7d' ? 7 : timeRange === '30d' ? 30 : 365} />

      {/* Section Analytics */}
      {sectionStats.length > 0 &&
      <div data-ev-id="ev_b0010ba397" className="bg-surface border border-border rounded-xl p-4">
          <h3 data-ev-id="ev_e7a362c75e" className="text-lg font-medium text-text mb-4 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-primary" />
            Gelesene Abschnitte
          </h3>
          <p data-ev-id="ev_007eeafd08" className="text-text-muted text-sm mb-4">
            Zeigt, welche Seitenabschnitte tatsächlich gelesen wurden (min. 1 Sekunde sichtbar)
          </p>
          
          <div data-ev-id="ev_4db033d9ee" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {sectionStats.map((section, index) => {
            const maxViews = sectionStats[0]?.view_count || 1;
            const percentage = Math.round(section.view_count / maxViews * 100);
            const avgSeconds = Math.round(section.avg_duration_ms / 1000);

            const pageNames: Record<string, string> = {
              '/lebenslauf': 'Lebenslauf',
              '/': 'Startseite',
              '/fotoalbum': 'Fotoalbum',
              '/kontakt': 'Kontakt',
              '/musikbox': 'Musikbox'
            };

            return (
              <div data-ev-id="ev_542cf34830"
              key={`${section.page_path}:${section.section_id}`}
              className="bg-muted/30 rounded-xl p-4 hover:bg-muted/50 transition-colors">

                  <div data-ev-id="ev_58050c30a3" className="flex items-start justify-between mb-3">
                    <div data-ev-id="ev_c62f6b1672">
                      <p data-ev-id="ev_4407ab0f73" className="font-medium text-text">{section.section_name}</p>
                      <p data-ev-id="ev_cb0d36b5c3" className="text-text-muted text-xs flex items-center gap-1">
                        <FileText className="w-3 h-3" />
                        {pageNames[section.page_path] || section.page_path}
                      </p>
                    </div>
                    <span data-ev-id="ev_986cade2e5" className="text-lg font-bold text-primary">
                      #{index + 1}
                    </span>
                  </div>
                  
                  <div data-ev-id="ev_50580ba073" className="grid grid-cols-3 gap-2 text-center mb-3">
                    <div data-ev-id="ev_34aee1ed5e" className="bg-background/50 rounded-lg p-2">
                      <p data-ev-id="ev_2d3bb6af04" className="text-lg font-bold text-text">{section.view_count}</p>
                      <p data-ev-id="ev_29111266fe" className="text-text-muted text-xs">Aufrufe</p>
                    </div>
                    <div data-ev-id="ev_b3b771c106" className="bg-background/50 rounded-lg p-2">
                      <p data-ev-id="ev_0ba7a32a0e" className="text-lg font-bold text-text">{section.unique_viewers}</p>
                      <p data-ev-id="ev_961dc960c6" className="text-text-muted text-xs">Besucher</p>
                    </div>
                    <div data-ev-id="ev_3d3ac76411" className="bg-background/50 rounded-lg p-2">
                      <p data-ev-id="ev_e53cd1763d" className="text-lg font-bold text-text">{avgSeconds}s</p>
                      <p data-ev-id="ev_21c735b166" className="text-text-muted text-xs">Ø Lesezeit</p>
                    </div>
                  </div>
                  
                  <div data-ev-id="ev_f6f3956aae" className="h-2 bg-muted rounded-full overflow-hidden">
                    <div data-ev-id="ev_05554cad31"
                  className="h-full bg-gradient-to-r from-primary to-primary/70 rounded-full transition-all"
                  style={{ width: `${percentage}%` }} />

                  </div>
                </div>);

          })}
          </div>
          
          <div data-ev-id="ev_5eb95d29ec" className="mt-4 pt-4 border-t border-border text-center">
            <p data-ev-id="ev_83110d6eb3" className="text-text-muted text-sm">
              Insgesamt <span data-ev-id="ev_3c2f1c5b50" className="font-semibold text-text">{totalSectionViews}</span> Abschnitts-Aufrufe erfasst
            </p>
          </div>

          {/* Hourly Heatmap */}
          {hourlyStats.some((h) => h > 0) &&
        <div data-ev-id="ev_25898457c4" className="mt-6 pt-6 border-t border-border">
              <h4 data-ev-id="ev_ccdecf857d" className="text-md font-medium text-text mb-4 flex items-center gap-2">
                <Clock className="w-4 h-4 text-primary" />
                Leseaktivität nach Tageszeit
              </h4>
              <div data-ev-id="ev_94eb769b6a" className="grid grid-cols-12 gap-1">
                {hourlyStats.map((count, hour) => {
              const maxCount = Math.max(...hourlyStats, 1);
              const intensity = count / maxCount;
              const bgColor = intensity === 0 ?
              'bg-muted/30' :
              intensity < 0.25 ?
              'bg-primary/20' :
              intensity < 0.5 ?
              'bg-primary/40' :
              intensity < 0.75 ?
              'bg-primary/60' :
              'bg-primary/80';

              return (
                <div data-ev-id="ev_3d25796bf9"
                key={hour}
                className={`relative group cursor-pointer rounded-md aspect-square ${bgColor} transition-colors hover:ring-2 hover:ring-primary/50`}
                title={`${hour}:00 - ${hour + 1}:00 Uhr: ${count} Aufrufe`}>

                      <div data-ev-id="ev_ca40cb57f0" className="absolute -top-8 left-1/2 -translate-x-1/2 bg-surface border border-border rounded px-2 py-1 text-xs text-text opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-10 shadow-lg pointer-events-none">
                        {hour}:00 Uhr: {count}
                      </div>
                    </div>);

            })}
              </div>
              <div data-ev-id="ev_a568b1595d" className="flex justify-between mt-2 text-[10px] text-text-muted">
                <span data-ev-id="ev_9d2b52b4b0">0:00</span>
                <span data-ev-id="ev_1bf97a6098">6:00</span>
                <span data-ev-id="ev_6fa3b9e7c9">12:00</span>
                <span data-ev-id="ev_9717a948b4">18:00</span>
                <span data-ev-id="ev_7038a632b9">24:00</span>
              </div>
              <div data-ev-id="ev_bef419caf0" className="flex items-center justify-center gap-2 mt-3 text-xs text-text-muted">
                <span data-ev-id="ev_0bd76dff9d">Weniger</span>
                <div data-ev-id="ev_e8c188f6f5" className="flex gap-1">
                  <div data-ev-id="ev_84a9e62e29" className="w-3 h-3 rounded bg-muted/30" />
                  <div data-ev-id="ev_e903d4a5a2" className="w-3 h-3 rounded bg-primary/20" />
                  <div data-ev-id="ev_dcf10614f1" className="w-3 h-3 rounded bg-primary/40" />
                  <div data-ev-id="ev_c080334e38" className="w-3 h-3 rounded bg-primary/60" />
                  <div data-ev-id="ev_4cae9bda02" className="w-3 h-3 rounded bg-primary/80" />
                </div>
                <span data-ev-id="ev_b11b95f22e">Mehr</span>
              </div>

              {/* Peak Hours Summary */}
              {(() => {
            const maxCount = Math.max(...hourlyStats);
            const peakHours = hourlyStats.
            map((count, hour) => ({ hour, count })).
            filter((h) => h.count >= maxCount * 0.75 && h.count > 0).
            sort((a, b) => b.count - a.count);

            const totalViews = hourlyStats.reduce((a, b) => a + b, 0);
            const morningViews = hourlyStats.slice(6, 12).reduce((a, b) => a + b, 0);
            const afternoonViews = hourlyStats.slice(12, 18).reduce((a, b) => a + b, 0);
            const eveningViews = hourlyStats.slice(18, 24).reduce((a, b) => a + b, 0);
            const nightViews = hourlyStats.slice(0, 6).reduce((a, b) => a + b, 0);

            const timeSlots = [
            { name: 'Morgens (6-12)', views: morningViews, emoji: '🌅' },
            { name: 'Nachmittags (12-18)', views: afternoonViews, emoji: '☀️' },
            { name: 'Abends (18-24)', views: eveningViews, emoji: '🌆' },
            { name: 'Nachts (0-6)', views: nightViews, emoji: '🌙' }].
            sort((a, b) => b.views - a.views);

            const topSlot = timeSlots[0];

            return totalViews > 0 ?
            <div data-ev-id="ev_88a0e3eed0" className="mt-4 p-4 bg-muted/30 rounded-xl">
                    <div data-ev-id="ev_c72de41d92" className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div data-ev-id="ev_0ba5e0628d">
                        <p data-ev-id="ev_02ccc12a99" className="text-sm font-medium text-text mb-1">
                          📊 Zusammenfassung
                        </p>
                        <p data-ev-id="ev_7f0dee2be2" className="text-text-muted text-xs">
                          Stärkste Stunde{peakHours.length > 1 ? 'n' : ''}: {' '}
                          <span data-ev-id="ev_251beda945" className="text-primary font-semibold">
                            {peakHours.slice(0, 3).map((h) => `${h.hour}:00`).join(', ')} Uhr
                          </span>
                          {' '}({peakHours[0]?.count || 0} Aufrufe)
                        </p>
                      </div>
                      <div data-ev-id="ev_1060836831" className="flex flex-wrap gap-2">
                        {timeSlots.slice(0, 2).map((slot, i) =>
                  <div data-ev-id="ev_283275d1a1"
                  key={slot.name}
                  className={`px-3 py-1.5 rounded-lg text-xs ${i === 0 ? 'bg-primary/20 text-primary font-semibold' : 'bg-surface border border-border text-text-muted'}`}>

                            {slot.emoji} {slot.name.split(' ')[0]}: {slot.views}
                          </div>
                  )}
                      </div>
                    </div>
                  </div> :
            null;
          })()}
            </div>
        }
        </div>
      }

      {/* Info */}
      <div data-ev-id="ev_1d54f37910" className="text-center text-text-muted text-sm">
        <p data-ev-id="ev_4ac1f41d4e">Statistiken werden bei jedem Seitenaufruf automatisch erfasst.</p>
        <p data-ev-id="ev_ee3bcd2bc0">Admin-Seiten werden nicht getrackt. Musikwiedergaben und Fotoansichten werden automatisch erfasst.</p>
      </div>
    </div>);

}