'use client';

import { useState, useRef, useEffect, useLayoutEffect } from 'react';
import Hero from './Hero';
import HomeOverview from './HomeOverview';
import BuildPanel from './BuildPanel';
import InsidePanel from './InsidePanel';
import PatternPanel from './PatternPanel';
import Footer from '../layout/Footer';
import MobileHeader from '../layout/MobileHeader';
import { SectionContent } from '@/lib/content';
import { useAppStore } from '@/store/useAppStore';
import { captureEvent } from '@/lib/posthogEvents';

type TabType = 'hero' | 'build' | 'inside' | 'pattern';

interface RightPanelProps {
  initialTab?: TabType;
  buildContent: SectionContent;
  patternContent: SectionContent;
  insideContent: SectionContent;
}

const TAB_PATHS: Record<TabType, string> = {
  hero: '/',
  build: '/build',
  pattern: '/pattern',
  inside: '/inside',
};

function tabFromPath(pathname: string): TabType {
  // /inside also carries a build id when a pin on the map is open
  // (/inside/<build-id>), so match the prefix rather than the exact path.
  if (pathname === '/inside' || pathname.startsWith('/inside/')) return 'inside';
  switch (pathname) {
    case '/build':
      return 'build';
    case '/pattern':
      return 'pattern';
    default:
      return 'hero';
  }
}

export default function RightPanel({ initialTab = 'hero', buildContent, patternContent, insideContent }: RightPanelProps) {
  const [activeTab, setActiveTab] = useState<TabType>(initialTab);
  const [buildPanelKey, setBuildPanelKey] = useState(0);
  const contentRef = useRef<HTMLElement>(null);
  const activeTabRef = useRef<TabType>(initialTab);
  const homeScrollTop = useRef(0);

  // Apply a tab change to local + global state (no URL update).
  const applyTab = (nextTab: TabType) => {
    const prevTab = activeTabRef.current;
    if (prevTab === nextTab) return;

    // A photo on the home page opens Inside through popstate. Save the
    // reader's place here, before the long home panel folds away.
    if (prevTab === 'hero') {
      homeScrollTop.current = window.matchMedia('(max-width: 900px)').matches
        ? window.scrollY
        : contentRef.current?.scrollTop ?? 0;
    }

    if (prevTab === 'build' && nextTab !== 'build') {
      const store = useAppStore.getState();
      store.setBuildStep(0);
      store.setExplode(1);
      setBuildPanelKey((key) => key + 1);
    }
    // Leaving Inside drops the open pin, so the tab's URL goes back to plain
    // /inside and reopening it does not restore a stale selection.
    if (prevTab === 'inside' && nextTab !== 'inside') {
      useAppStore.getState().setSelectedBuildId(null);
    }
    activeTabRef.current = nextTab;
    setActiveTab(nextTab);
  };

  const handleTabClick = (tab: TabType) => {
    const prevTab = activeTab;
    const nextTab: TabType = activeTab === tab ? 'hero' : tab;

    applyTab(nextTab);

    // Reflect the active tab in the URL without a full navigation, so the
    // viewer/3D scene never remounts but the link stays shareable.
    if (typeof window !== 'undefined' && window.location.pathname !== TAB_PATHS[nextTab]) {
      window.history.pushState(null, '', TAB_PATHS[nextTab]);
    }

    captureEvent('section_tab_opened', {
      from_section: prevTab,
      to_section: nextTab,
      surface: 'right_panel_nav',
    });
  };

  // Keep the active tab in sync with browser back/forward navigation.
  useEffect(() => {
    const handlePopState = () => {
      applyTab(tabFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);

  }, []);

  // Tab changes use pushState so the 3D scene never remounts, which means the
  // Next router never learns about them: its cache entry for a pushed URL still
  // holds whichever page was rendered before the push. Leaving for a real route
  // and coming back then restores that stale entry, and the panel disagrees
  // with the address bar — /inside showing the hero, and so on. The URL is the
  // truth here, so re-derive the tab from it once on mount.
  useEffect(() => {
    const fromUrl = tabFromPath(window.location.pathname);
    if (fromUrl !== activeTabRef.current) applyTab(fromUrl);

  }, []);

  // Mirror the active tab into the store so the sibling 3D viewer panel knows
  // whether it should be visible (it "drops down" on mobile when a tab opens).
  useEffect(() => {
    useAppStore.getState().setHomeTab(activeTab);
  }, [activeTab]);

  // Restore the home panel once it has its height back, before it paints.
  // On a phone the document scrolls. On a desktop only the right column does.
  useLayoutEffect(() => {
    const panel = contentRef.current;
    if (!panel) return;
    const top = activeTab === 'hero' ? homeScrollTop.current : 0;
    if (!window.matchMedia('(max-width: 900px)').matches) {
      panel.scrollTop = top;
      return;
    }

    // BuildCard takes a picked pin straight to its photos. On a direct
    // visit BuildRouteSync hasn't copied the slug into the store yet.
    if (activeTab === 'inside' && window.location.pathname.startsWith('/inside/')) return;
    window.scrollTo({ top, behavior: 'auto' });
  }, [activeTab]);

  return (
    <div className="right-panel-layout">
      {/* The desktop column. It carries the phone bar's label: CSS shows one
          of the two, so a screen reader meets one Sections nav either way. The
          open tab is pressed, as on the phone, and its ✕ is only drawn. */}
      <nav className="vertical-nav" aria-label="Sections">
        <button 
          className={`v-tab-btn ${activeTab === 'build' ? 'active' : ''}`}
          aria-pressed={activeTab === 'build'}
          onClick={() => handleTabClick('build')}
        >
          {activeTab === 'build' && <span className="close-icon" aria-hidden="true">✕</span>}
          <span className="tab-text" data-mobile-label="1. Build">Build</span>
        </button>

        <button 
          className={`v-tab-btn ${activeTab === 'pattern' ? 'active' : ''}`}
          aria-pressed={activeTab === 'pattern'}
          onClick={() => handleTabClick('pattern')}
        >
          {activeTab === 'pattern' && <span className="close-icon" aria-hidden="true">✕</span>}
          <span className="tab-text" data-mobile-label="2. Play">Pattern</span>
        </button>
        <button 
          className={`v-tab-btn ${activeTab === 'inside' ? 'active' : ''}`}
          aria-pressed={activeTab === 'inside'}
          onClick={() => handleTabClick('inside')}
        >
          {activeTab === 'inside' && <span className="close-icon" aria-hidden="true">✕</span>}
          <span className="tab-text" data-mobile-label="3. Inside">Inside</span>
        </button>
      </nav>

      {activeTab === 'hero' && <MobileHeader />}

      <main className={`content-panel ${activeTab !== 'hero' ? 'bg-white viewer-open' : ''}`} ref={contentRef}>
        <div className="deck-content">
          {/* The panels not on screen are only faded and folded away, so they
              are inert too: out of the tab order and the accessibility tree.
              Otherwise a keyboard could reach the Build panel's case switch
              from the Pattern tab and change the case under the preview.
              Inert takes the hero's h1 with it, so each tab's title is an h1
              of its own. */}
          <div className={`panel-wrapper ${activeTab === 'hero' ? 'active' : ''}`} inert={activeTab !== 'hero'}>
            <Hero />
            <HomeOverview />
            <Footer />
          </div>
          <div className={`panel-wrapper ${activeTab === 'build' ? 'active' : ''}`} inert={activeTab !== 'build'}>
            <BuildPanel key={buildPanelKey} content={buildContent} isActive={activeTab === 'build'} />
          </div>
          <div className={`panel-wrapper ${activeTab === 'pattern' ? 'active' : ''}`} inert={activeTab !== 'pattern'}>
            <PatternPanel content={patternContent} isActive={activeTab === 'pattern'} />
          </div>
          <div className={`panel-wrapper ${activeTab === 'inside' ? 'active' : ''}`} inert={activeTab !== 'inside'}>
            <InsidePanel content={insideContent} />
          </div>
        </div>
      </main>

      {/* Mobile-only bottom nav. Tapping a section drops the 3D viewer down from
          the top; tapping the active one again returns to the full-screen hero.
          Nothing on the bar said so, and the hero is where the phone's links
          to Guide, Journal and Community are. The open tab carries the ✕ the
          desktop column's does, drawn only. */}
      <nav className={`mobile-bottom-nav ${activeTab !== 'hero' ? 'is-open' : ''}`} aria-label="Sections">
        {(['build', 'pattern', 'inside'] as const).map((tab) => (
          <button
            key={tab}
            className={`mb-tab ${activeTab === tab ? 'active' : ''}`}
            aria-pressed={activeTab === tab}
            onClick={() => handleTabClick(tab)}
          >
            {activeTab === tab && <span className="mb-close" aria-hidden="true">✕</span>}
            {tab === 'build' ? 'Build' : tab === 'pattern' ? 'Play' : 'Inside'}
          </button>
        ))}
      </nav>
    </div>
  );
}
