import React, { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Search, X } from 'lucide-react';
import { ALL_MODULES, DISTRICT_MAP } from '../data';
import { Discipline } from '../types/science';

interface SyllabusCodexModalProps {
  completedModules: string[];
  onLaunchModule: (moduleId: string) => void;
  onClose: () => void;
}

export const SyllabusCodexModal: React.FC<SyllabusCodexModalProps> = ({
  completedModules,
  onLaunchModule,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [filterDisc, setFilterDisc] = useState<'all' | Discipline>('all');
  const [tierFilter, setTierFilter] = useState<'all' | 'Core' | 'Extended'>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_MODULES.filter((m) => {
      if (filterDisc !== 'all' && m.discipline !== filterDisc) return false;
      if (tierFilter !== 'all' && !m.objectives.some((o) => o.tier === tierFilter)) return false;
      if (!q) return true;
      return (
        m.id.toLowerCase().includes(q) ||
        m.title.toLowerCase().includes(q) ||
        m.questTitle.toLowerCase().includes(q) ||
        m.everydayScenario.toLowerCase().includes(q) ||
        m.objectives.some((o) => o.text.toLowerCase().includes(q)) ||
        (m.keyFacts?.some((f) => f.toLowerCase().includes(q)) ?? false)
      );
    });
  }, [query, filterDisc, tierFilter]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-3 md:p-6">
      <div className="glass-panel w-full max-w-6xl h-[90vh] rounded-3xl overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-slate-700/60 flex items-center justify-between gap-4 bg-slate-900/60">
          <div className="flex items-center gap-3 min-w-0">
            <BookOpen className="w-5 h-5 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base md:text-lg font-bold text-white truncate">
                Complete Cambridge IGCSE Science Syllabus Codex (45/45 Modules)
              </h2>
              <p className="text-xs text-slate-400 truncate">
                Co-ordinated Sciences (0654) + Biology (0610) + Chemistry (0620) + Physics (0625) · Core & Extended
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search & Filter Controls */}
        <div className="px-6 py-3 border-b border-slate-700/50 flex flex-wrap items-center gap-3 bg-slate-900/30">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search topic, equation, everyday scenario, or code (e.g. osmosis, Haber, Redshift)..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950/70 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-400"
            />
          </div>

          <div className="flex items-center gap-1.5">
            {(['all', 'biology', 'chemistry', 'physics'] as const).map((d) => (
              <button
                key={d}
                onClick={() => setFilterDisc(d)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                  filterDisc === d ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {d === 'all' ? 'All (45)' : d}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {(['all', 'Core', 'Extended'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTierFilter(t)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  tierFilter === t ? 'bg-purple-500 text-white' : 'bg-slate-800 text-slate-400'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto custom-scroll p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((mod) => {
            const done = completedModules.includes(mod.id);
            const dist = DISTRICT_MAP[mod.districtId];
            return (
              <div
                key={mod.id}
                className={`glass-card rounded-2xl p-4 flex flex-col justify-between border ${
                  done ? 'border-emerald-400/40' : 'border-slate-700/60'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tech text-xs px-2 py-0.5 rounded bg-slate-800 text-sky-300 font-bold">
                        {mod.id}
                      </span>
                      <span className="text-[11px] text-slate-400">{dist.name}</span>
                    </div>
                    {done && (
                      <span className="text-xs text-emerald-400 flex items-center gap-1 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Mastered
                      </span>
                    )}
                  </div>

                  <h3 className="text-sm font-bold text-white">{mod.title}</h3>
                  <p className="text-xs text-slate-300 mt-1 mb-2.5">{mod.everydayScenario}</p>

                  <div className="space-y-1 mb-3">
                    {mod.objectives.map((o) => (
                      <div key={o.code} className="text-[11px] text-slate-400 flex items-start gap-1.5">
                        <span
                          className={`px-1 rounded text-[9px] font-bold mt-0.5 ${
                            o.tier === 'Extended' ? 'bg-purple-500/20 text-purple-300' : 'bg-sky-500/20 text-sky-300'
                          }`}
                        >
                          {o.tier[0]}
                        </span>
                        <span>{o.text}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <button
                  onClick={() => onLaunchModule(mod.id)}
                  className="w-full py-2 rounded-xl bg-slate-800 hover:bg-sky-500 hover:text-slate-950 text-sky-200 font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <span>Launch 3D Lab: {mod.questTitle}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
