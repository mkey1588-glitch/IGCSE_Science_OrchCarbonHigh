import React, { useMemo, useRef, useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Info, Search, X } from 'lucide-react';
import { ALL_MODULES, DISTRICT_MAP } from '../data';
import { AssessmentTier, Discipline } from '../types/science';
import { useAccessibleDialog } from './useAccessibleDialog';

interface SyllabusCodexModalProps {
  completedModules: string[];
  coreCompletedModules: string[];
  suspended?: boolean;
  onLaunchModule: (moduleId: string, tier: AssessmentTier) => void;
  onClose: () => void;
}

export const SyllabusCodexModal: React.FC<SyllabusCodexModalProps> = ({
  completedModules,
  coreCompletedModules,
  suspended = false,
  onLaunchModule,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [filterDisc, setFilterDisc] = useState<'all' | Discipline>('all');
  const [tierFilter, setTierFilter] = useState<'all' | 'Core' | 'Extended'>('all');

  const dialogRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useAccessibleDialog({
    dialogRef,
    isOpen: true,
    suspended,
    onClose,
    initialFocusRef: searchRef,
    fallbackReturnFocusSelector: '#hud-open-codex, #title-open-codex',
  });

  const launchTier: AssessmentTier = tierFilter === 'Core' ? 'Core' : 'Extended';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_MODULES.filter((m) => {
      if (filterDisc !== 'all' && m.discipline !== filterDisc) return false;
      if (tierFilter !== 'all' && !m.objectives.some((o) => o.tier === tierFilter)) return false;
      if (!q) return true;
      return (
        m.id.toLowerCase().includes(q) ||
        m.code.toLowerCase().includes(q) ||
        m.title.toLowerCase().includes(q) ||
        m.questTitle.toLowerCase().includes(q) ||
        m.everydayScenario.toLowerCase().includes(q) ||
        m.objectives.some((o) => o.text.toLowerCase().includes(q) || (o.syllabusRef?.toLowerCase().includes(q) ?? false)) ||
        (m.keyFacts?.some((f) => f.toLowerCase().includes(q)) ?? false)
      );
    });
  }, [query, filterDisc, tierFilter]);

  return (
    <div
      hidden={suspended}
      className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 md:p-6"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="codex-modal-title"
        tabIndex={-1}
        className="glass-panel w-full max-w-6xl h-[92vh] md:h-[90vh] rounded-3xl overflow-hidden flex flex-col"
      >
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-700/60 flex items-center justify-between gap-3 bg-slate-900/60 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <BookOpen className="w-5 h-5 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <h2 id="codex-modal-title" className="text-sm sm:text-base md:text-lg font-bold text-white truncate">
                Cambridge IGCSE Science Module Catalogue (45/45 Game Modules)
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-400 truncate">
                Game inventory mapped to Co-ordinated Sciences 0654 (2025–2027) &amp; 0610 / 0620 / 0625 (2026–2028) — selected pilot objectives &amp; quests
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close IGCSE Module Catalogue"
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search & Filter Controls */}
        <div className="px-4 sm:px-6 py-3 border-b border-slate-700/50 space-y-2.5 bg-slate-900/30 shrink-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <label htmlFor="codex-search-input" className="sr-only">
                Search IGCSE module catalogue by topic, code, equation, or everyday scenario
              </label>
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchRef}
                id="codex-search-input"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search topic, equation, scenario, or code (e.g. photosynthesis, titration, Boyle)..."
                aria-label="Search IGCSE module catalogue"
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950/70 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by discipline">
              {(['all', 'biology', 'chemistry', 'physics'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={filterDisc === d}
                  onClick={() => setFilterDisc(d)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                    filterDisc === d ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {d === 'all' ? 'All (45)' : d}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Select syllabus tier view and launch assessment track">
              {(
                [
                  { id: 'all', label: 'All Tiers' },
                  { id: 'Core', label: 'Core' },
                  { id: 'Extended', label: 'Supplement (Extended)' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={tierFilter === t.id}
                  onClick={() => setTierFilter(t.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                    tierFilter === t.id ? 'bg-purple-500 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-start gap-2 px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-700/60 text-[11px] text-slate-300">
            <Info className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
            <span>
              {tierFilter === 'Core' ? (
                <>
                  <strong className="text-sky-300">Core Track Active:</strong> launching a module here assesses <strong className="text-white">Core objectives and Core quiz items only</strong> and records Core completion without granting Supplement/Extended credit.
                </>
              ) : (
                <>
                  <strong className="text-purple-300">Full Mastery Track Active (Core + Supplement):</strong> launching a module assesses both <strong className="text-white">Core and Supplement (Extended)</strong> mastery questions. Select <em>Core</em> above to launch a Core-only assessment.
                </>
              )}
            </span>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto custom-scroll p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((mod) => {
            const fullDone = completedModules.includes(mod.id);
            const coreOnlyDone = !fullDone && coreCompletedModules.includes(mod.id);
            const dist = DISTRICT_MAP[mod.districtId];
            const visibleObjectives =
              tierFilter === 'all'
                ? mod.objectives
                : mod.objectives.filter(
                    (o) =>
                      o.tier === tierFilter ||
                      (o.tierBadgeLabel?.includes(tierFilter === 'Core' ? 'Core' : 'Supplement') ?? false)
                  );

            return (
              <div
                key={mod.id}
                className={`glass-card rounded-2xl p-4 flex flex-col justify-between border ${
                  fullDone ? 'border-emerald-400/40' : coreOnlyDone ? 'border-sky-400/40' : 'border-slate-700/60'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono-tech text-xs px-2 py-0.5 rounded bg-slate-800 text-sky-300 font-bold shrink-0">
                        {mod.id}
                      </span>
                      <span className="text-[11px] text-slate-400 truncate">
                        {dist.name} · {mod.code}
                      </span>
                    </div>
                    {fullDone ? (
                      <span className="text-xs text-emerald-400 flex items-center gap-1 font-semibold shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Mastered (Full)
                      </span>
                    ) : coreOnlyDone ? (
                      <span className="text-[11px] text-sky-300 flex items-center gap-1 font-semibold shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Core Only
                      </span>
                    ) : null}
                  </div>

                  <h3 className="text-sm font-bold text-white">{mod.title}</h3>
                  <p className="text-xs text-slate-300 mt-1 mb-2.5">{mod.everydayScenario}</p>

                  {mod.syllabusMappingNote && (
                    <p className="text-[10px] font-mono-tech text-sky-300/85 mb-2">
                      {mod.syllabusMappingNote}
                    </p>
                  )}

                  <div className="space-y-1 mb-3">
                    {visibleObjectives.map((o) => (
                      <div key={o.code} className="text-[11px] text-slate-400 flex items-start gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${
                            o.tierBadgeLabel?.includes('Core') && o.tierBadgeLabel?.includes('Supplement')
                              ? 'bg-amber-500/20 text-amber-200 border border-amber-400/30'
                              : o.tier === 'Extended'
                              ? 'bg-purple-500/20 text-purple-300'
                              : 'bg-sky-500/20 text-sky-300'
                          }`}
                        >
                          {o.tierBadgeLabel ?? (o.tier === 'Extended' ? 'Supplement' : 'Core')}
                        </span>
                        <span>
                          {o.syllabusRef && (
                            <span className="font-mono-tech text-[10px] text-slate-500 mr-1">
                              [{o.syllabusRef}]
                            </span>
                          )}
                          {o.text}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <button
                  id={`codex-launch-${mod.id}`}
                  type="button"
                  onClick={() => onLaunchModule(mod.id, launchTier)}
                  className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-sky-500 hover:text-slate-950 text-sky-200 font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <span className="truncate">
                    Launch {tierFilter === 'Core' ? 'Core Path' : '3D Lab'}: {mod.questTitle}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
