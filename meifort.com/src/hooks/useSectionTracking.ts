import { useEffect, useRef, useCallback } from 'react';
import { useLocation } from 'react-router';
import { supabase } from '@/integrations/supabase/client';
import { getVisitorId } from '@/lib/visitorId';
import { isPrerendering } from '@/lib/tracking';
import { useAuth } from '@/contexts/AuthContext';

interface TrackedSection {
  id: string;
  name: string;
  element: HTMLElement;
  startTime: number | null;
  totalTime: number;
  hasBeenVisible: boolean;
}


export function useSectionTracking(sections: { id: string; name: string }[]) {
  const location = useLocation();
  const trackedSections = useRef<Map<string, TrackedSection>>(new Map());
  const observerRef = useRef<IntersectionObserver | null>(null);
  const hasTrackedRef = useRef<Set<string>>(new Set());
  // Eigene Besuche als Admin und das Vorrendern beim Build nicht zählen
  const { isAdmin } = useAuth();
  const skipRef = useRef(false);
  skipRef.current = isAdmin || isPrerendering();

  const saveSection = useCallback(async (section: TrackedSection) => {
    if (skipRef.current) return;
    if (hasTrackedRef.current.has(section.id)) return;
    
    // Only track if section was visible for at least 1 second
    if (section.totalTime < 1000) return;
    
    hasTrackedRef.current.add(section.id);
    
    try {
      await supabase.from('section_views').insert({
        page_path: location.pathname,
        section_id: section.id,
        section_name: section.name,
        visitor_id: getVisitorId(),
        view_duration_ms: Math.round(section.totalTime),
        scroll_depth: Math.round(section.element.getBoundingClientRect().top + window.scrollY),
      });
    } catch (err) {
      console.debug('Failed to track section view:', err);
    }
  }, [location.pathname]);

  useEffect(() => {
    if (!supabase) return;
    
    // Reset tracking on page change
    trackedSections.current.clear();
    hasTrackedRef.current.clear();
    
    // Find all tracked sections in the DOM
    sections.forEach(({ id, name }) => {
      const element = document.getElementById(id);
      if (element) {
        trackedSections.current.set(id, {
          id,
          name,
          element,
          startTime: null,
          totalTime: 0,
          hasBeenVisible: false,
        });
      }
    });
    
    if (trackedSections.current.size === 0) return;
    
    // Create Intersection Observer
    observerRef.current = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const section = trackedSections.current.get(entry.target.id);
          if (!section) return;
          
          if (entry.isIntersecting) {
            // Section became visible
            section.startTime = Date.now();
            section.hasBeenVisible = true;
          } else if (section.startTime !== null) {
            // Section left viewport - accumulate time
            section.totalTime += Date.now() - section.startTime;
            section.startTime = null;
            
            // Save if threshold reached
            saveSection(section);
          }
        });
      },
      {
        threshold: 0.3, // 30% of section must be visible
        rootMargin: '-50px 0px', // Small margin to ensure actual reading
      }
    );
    
    // Observe all sections
    trackedSections.current.forEach((section) => {
      observerRef.current?.observe(section.element);
    });
    
    // Copy ref for cleanup
    const currentSections = trackedSections.current;
    const currentObserver = observerRef.current;
    
    // Save remaining sections on unmount
    return () => {
      currentObserver?.disconnect();
      
      currentSections.forEach((section) => {
        if (section.startTime !== null) {
          section.totalTime += Date.now() - section.startTime;
        }
        if (section.hasBeenVisible) {
          saveSection(section);
        }
      });
    };
  }, [sections, saveSection]);
}
