import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Crosshair,
  Grid3X3,
  ScatterChart,
  TableProperties,
} from 'lucide-react';
import type { AppState, StarWarsTheme } from '../types';
import { AllTimeTablesView } from './AllTimeTablesView';
import {
  CupVsLeagueDnaPanel,
  DominanceScatterPanel,
  SeasonFinishHeatmapPanel,
} from './ArchiveGraphsLab';
import { BarChartRaceView } from './BarChartRaceView';

export type AllTimeHubSubTab = 'standings' | 'race' | 'scatter' | 'heatmap' | 'dna';

interface AllTimeHubViewProps {
  state: AppState;
  theme: StarWarsTheme;
  compactTables?: boolean;
  isMobile?: boolean;
  initialSubTab?: AllTimeHubSubTab;
  onInspectClub: (clubName: string) => void;
  onOpenSeasonSummary: (seasonIndex: number) => void;
}

const SUB_TABS: {
  id: AllTimeHubSubTab;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'standings',
    label: 'Standings & Trends',
    mobileLabel: 'Standings',
    icon: TableProperties,
  },
  {
    id: 'race',
    label: 'Bar Chart Race',
    mobileLabel: 'Bar Race',
    icon: BarChart3,
  },
  {
    id: 'scatter',
    label: 'Dominance Scatter',
    mobileLabel: 'Scatter',
    icon: ScatterChart,
  },
  {
    id: 'heatmap',
    label: 'Finish Heatmap',
    mobileLabel: 'Heatmap',
    icon: Grid3X3,
  },
  {
    id: 'dna',
    label: 'Trophy vs Grid DNA',
    mobileLabel: 'Trophy vs Grid',
    icon: Crosshair,
  },
];

export const AllTimeHubView: React.FC<AllTimeHubViewProps> = ({
  state,
  theme,
  compactTables = false,
  isMobile = false,
  initialSubTab = 'standings',
  onInspectClub,
  onOpenSeasonSummary,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<AllTimeHubSubTab>(initialSubTab);

  useEffect(() => {
    setActiveSubTab(initialSubTab);
  }, [initialSubTab]);

  return (
    <div className="space-y-4">
      {/* Unified Sub-Tab Bar */}
      <div className="sw-panel p-2">
        <div
          className={
            isMobile
              ? 'grid grid-cols-2 gap-1.5'
              : 'flex flex-wrap items-center gap-1'
          }
          role="tablist"
          aria-label="All-Time and Graphs views"
        >
          {SUB_TABS.map((tab, idx) => {
            const Icon = tab.icon;
            const active = activeSubTab === tab.id;
            const spanFullOnOddMobile = isMobile && idx === SUB_TABS.length - 1;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveSubTab(tab.id)}
                className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-[1px] transition-colors whitespace-nowrap ${
                  spanFullOnOddMobile ? 'col-span-2' : ''
                } ${
                  active
                    ? 'bg-white text-[var(--sw-on-primary)]'
                    : 'text-white/75 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{isMobile ? tab.mobileLabel : tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Sub-View */}
      {activeSubTab === 'standings' && (
        <AllTimeTablesView
          state={state}
          theme={theme}
          compactTables={compactTables}
          isMobile={isMobile}
          onInspectClub={onInspectClub}
          onOpenSeasonSummary={onOpenSeasonSummary}
        />
      )}

      {activeSubTab === 'race' && (
        <BarChartRaceView
          state={state}
          theme={theme}
          isMobile={isMobile}
          onInspectClub={onInspectClub}
          onOpenSeasonSummary={onOpenSeasonSummary}
        />
      )}

      {activeSubTab === 'scatter' && (
        <DominanceScatterPanel
          state={state}
          isMobile={isMobile}
          onInspectClub={onInspectClub}
          onOpenSeasonSummary={onOpenSeasonSummary}
        />
      )}

      {activeSubTab === 'heatmap' && (
        <SeasonFinishHeatmapPanel
          state={state}
          isMobile={isMobile}
          onInspectClub={onInspectClub}
          onOpenSeasonSummary={onOpenSeasonSummary}
        />
      )}

      {activeSubTab === 'dna' && (
        <CupVsLeagueDnaPanel
          state={state}
          isMobile={isMobile}
          onInspectClub={onInspectClub}
          onOpenSeasonSummary={onOpenSeasonSummary}
        />
      )}
    </div>
  );
};
