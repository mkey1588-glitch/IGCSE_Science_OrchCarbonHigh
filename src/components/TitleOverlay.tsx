import React from 'react';
import { Atom, Compass, Dna, Flame, Network, Sparkles, Zap } from 'lucide-react';

interface TitleOverlayProps {
  hasProgress: boolean;
  completedCount: number;
  onStart: () => void;
  onOpenCodex: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  hasProgress,
  completedCount,
  onStart,
  onOpenCodex,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-6">
      <div className="glass-panel max-w-4xl w-full rounded-3xl p-8 md:p-10 relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-sky-500/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />

        <div className="flex items-center gap-3 text-sky-400 text-xs font-semibold tracking-[0.22em] uppercase mb-3">
          <Sparkles className="w-4 h-4" />
          <span>Cambridge IGCSE Science · 0654 / 0610 / 0620 / 0625</span>
        </div>

        <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-white mb-3">
          SYNAPSE: <span className="bg-gradient-to-r from-emerald-400 via-sky-400 to-purple-400 bg-clip-text text-transparent">Chronicles of Veridia</span>
        </h1>

        <p className="text-slate-300 text-base md:text-lg leading-relaxed max-w-2xl mb-7">
          Explore the living 3D coastal town of <strong className="text-white">Veridia Harbor</strong>, solve everyday citizen quests inside interactive 3D virtual laboratories, and weave <strong className="text-sky-300">72 cross-disciplinary Synapse bridges</strong> linking Biology, Chemistry, and Physics.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          <div className="glass-card rounded-2xl p-4 border-emerald-500/25">
            <div className="flex items-center gap-2 text-emerald-400 font-semibold text-sm mb-1.5">
              <Dna className="w-4 h-4" />
              <span>21 Biology Quests</span>
            </div>
            <p className="text-xs text-slate-400">
              Enzymes at the Eco-Laundromat, photosynthesis in vertical strawberry farms, beating hearts, nephrons, DNA & river conservation.
            </p>
          </div>
          <div className="glass-card rounded-2xl p-4 border-sky-500/25">
            <div className="flex items-center gap-2 text-sky-400 font-semibold text-sm mb-1.5">
              <Atom className="w-4 h-4" />
              <span>12 Chemistry Quests</span>
            </div>
            <p className="text-xs text-slate-400">
              Airbag stoichiometry, sacrificial ship anodes, precision burette titrations, Haber reactors, chromatography & hydrogen fuel cells.
            </p>
          </div>
          <div className="glass-card rounded-2xl p-4 border-purple-500/25">
            <div className="flex items-center gap-2 text-purple-400 font-semibold text-sm mb-1.5">
              <Zap className="w-4 h-4" />
              <span>12 Physics Quests</span>
            </div>
            <p className="text-xs text-slate-400">
              Tram braking, crane moments, optical fibres, LDR dusk streetlights, 132 kV offshore wind grids, Tc-99m decay & cosmic Redshift.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-700/50 pt-6">
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
            <span className="flex items-center gap-1.5"><Compass className="w-3.5 h-3.5 text-sky-400" /> WASD / Click to Explore</span>
            <span className="flex items-center gap-1.5"><Flame className="w-3.5 h-3.5 text-amber-400" /> 12 Multi-Science Crises</span>
            <span className="flex items-center gap-1.5"><Network className="w-3.5 h-3.5 text-purple-400" /> 3D Synapse Nexus</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onOpenCodex}
              className="px-4 py-3 rounded-xl border border-slate-600/60 hover:border-sky-400/60 bg-slate-900/60 text-slate-200 text-sm font-medium transition cursor-pointer"
            >
              View IGCSE Syllabus Matrix
            </button>
            <button
              onClick={onStart}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-sky-500 via-cyan-500 to-emerald-500 hover:brightness-110 text-slate-950 font-bold text-sm shadow-lg shadow-sky-500/25 transition cursor-pointer"
            >
              {hasProgress ? `Continue Journey (${completedCount}/45)` : 'Enter Veridia Harbor'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
