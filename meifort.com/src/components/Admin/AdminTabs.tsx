import { ReactNode } from 'react';

interface Tab {
  id: string;
  label: string;
  icon: ReactNode;
  badge?: number;
  group?: 'main' | 'content' | 'system';
}

interface AdminTabsProps {
  tabs: Tab[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
}

export default function AdminTabs({ tabs, activeTab, onTabChange }: AdminTabsProps) {
  // Group tabs
  const mainTabs = tabs.filter((t) => t.group === 'main');
  const contentTabs = tabs.filter((t) => t.group === 'content');
  const systemTabs = tabs.filter((t) => t.group === 'system');

  const renderTab = (tab: Tab) =>
  <button
  key={tab.id}
  role="tab"
  aria-selected={activeTab === tab.id}
  aria-controls={`tabpanel-${tab.id}`}
  onClick={() => onTabChange(tab.id)}
  title={tab.label}
  className={`relative flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 ${
  activeTab === tab.id ?
  'bg-primary text-primary-foreground shadow-sm' :
  'text-text-muted hover:text-text hover:bg-muted/50'}`
  }>

      <span className="w-4 h-4 shrink-0" aria-hidden="true">
        {tab.icon}
      </span>
      <span className="whitespace-nowrap">{tab.label}</span>
      {tab.badge !== undefined && tab.badge > 0 &&
    <span
    className={`ml-0.5 px-1.5 py-0.5 text-[10px] font-bold rounded-full min-w-[1.25rem] text-center leading-none ${
    activeTab === tab.id ?
    'bg-white/25 text-white' :
    'bg-destructive text-white'}`
    }>

          {tab.badge > 99 ? '99+' : tab.badge}
        </span>
    }
    </button>;


  const renderGroup = (groupTabs: Tab[], label: string) =>
  <div className="flex items-center gap-1">
      {groupTabs.map(renderTab)}
    </div>;


  return (
    <div className="bg-surface border border-border rounded-xl p-2">
      <nav
      role="tablist"
      aria-label="Admin-Bereiche"
      className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">

        {mainTabs.length > 0 && renderGroup(mainTabs, 'Haupt')}
        {mainTabs.length > 0 && contentTabs.length > 0 &&
        <div className="hidden sm:block w-px h-6 bg-border" />
        }
        {contentTabs.length > 0 && renderGroup(contentTabs, 'Inhalte')}
        {contentTabs.length > 0 && systemTabs.length > 0 &&
        <div className="hidden sm:block w-px h-6 bg-border" />
        }
        {systemTabs.length > 0 && renderGroup(systemTabs, 'System')}
      </nav>
    </div>);


}