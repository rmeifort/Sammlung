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
  <button data-ev-id="ev_66cd6cb889"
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

      <span data-ev-id="ev_654d06421f" className="w-4 h-4 shrink-0" aria-hidden="true">
        {tab.icon}
      </span>
      <span data-ev-id="ev_66e7e0904a" className="whitespace-nowrap">{tab.label}</span>
      {tab.badge !== undefined && tab.badge > 0 &&
    <span data-ev-id="ev_e8db1a48a6"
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
  <div data-ev-id="ev_a0d5f27881" className="flex items-center gap-1">
      {groupTabs.map(renderTab)}
    </div>;


  return (
    <div data-ev-id="ev_2f17ab4901" className="bg-surface border border-border rounded-xl p-2">
      <nav data-ev-id="ev_48c7046457"
      role="tablist"
      aria-label="Admin-Bereiche"
      className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">

        {mainTabs.length > 0 && renderGroup(mainTabs, 'Haupt')}
        {mainTabs.length > 0 && contentTabs.length > 0 &&
        <div data-ev-id="ev_c5b88a113e" className="hidden sm:block w-px h-6 bg-border" />
        }
        {contentTabs.length > 0 && renderGroup(contentTabs, 'Inhalte')}
        {contentTabs.length > 0 && systemTabs.length > 0 &&
        <div data-ev-id="ev_a152448f55" className="hidden sm:block w-px h-6 bg-border" />
        }
        {systemTabs.length > 0 && renderGroup(systemTabs, 'System')}
      </nav>
    </div>);


}