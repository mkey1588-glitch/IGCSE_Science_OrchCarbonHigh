import React from 'react';
import { SimulationGraph } from '../types/science';

interface LiveTelemetryChartProps {
  graph: SimulationGraph;
  accentColor?: string;
}

export const LiveTelemetryChart: React.FC<LiveTelemetryChartProps> = ({
  graph,
  accentColor = '#38bdf8',
}) => {
  const width = 360;
  const height = 160;
  const padL = 40;
  const padR = 14;
  const padT = 14;
  const padB = 26;

  const xs = graph.points.map((p) => p.x).concat(graph.markerX);
  const ys = graph.points.map((p) => p.y).concat(graph.markerY);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs) === minX ? minX + 1 : Math.max(...xs);
  const rawMinY = Math.min(...ys);
  const rawMaxY = Math.max(...ys);
  const minY = rawMinY > 0 && rawMinY < rawMaxY * 0.2 ? 0 : rawMinY;
  const maxY = rawMaxY === minY ? minY + 1 : rawMaxY;

  const mapX = (x: number) => padL + ((x - minX) / (maxX - minX)) * (width - padL - padR);
  const mapY = (y: number) => height - padB - ((y - minY) / (maxY - minY)) * (height - padT - padB);

  const polylinePts = graph.points.map((p) => `${mapX(p.x).toFixed(1)},${mapY(p.y).toFixed(1)}`).join(' ');
  const areaPts =
    `${mapX(graph.points[0]?.x ?? minX).toFixed(1)},${height - padB} ` +
    polylinePts +
    ` ${mapX(graph.points[graph.points.length - 1]?.x ?? maxX).toFixed(1)},${height - padB}`;

  const mx = mapX(graph.markerX);
  const my = mapY(graph.markerY);

  const formattedMarkerX =
    graph.xDecimals !== undefined ? graph.markerX.toFixed(graph.xDecimals) : String(graph.markerX);
  const formattedMarkerY =
    graph.yDecimals !== undefined ? graph.markerY.toFixed(graph.yDecimals) : String(graph.markerY);

  return (
    <div className="glass-card rounded-xl p-3">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
          {graph.title}
        </span>
        <span className="font-mono-tech text-[10px] text-sky-400">
          ({formattedMarkerX}, {formattedMarkerY})
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-36 overflow-visible">
        <defs>
          <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={accentColor} stopOpacity="0.35" />
            <stop offset="100%" stopColor={accentColor} stopOpacity="0.0" />
          </linearGradient>
        </defs>
        {/* Grid lines */}
        {[0, 0.5, 1].map((f) => {
          const y = padT + f * (height - padT - padB);
          const val = maxY - f * (maxY - minY);
          return (
            <g key={f}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="rgba(148,163,184,0.16)" strokeDasharray="3 3" />
              <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="9" fill="#94a3b8" className="font-mono-tech">
                {val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val.toFixed(val < 10 ? 1 : 0)}
              </text>
            </g>
          );
        })}
        {/* Axes */}
        <line x1={padL} y1={height - padB} x2={width - padR} y2={height - padB} stroke="rgba(148,163,184,0.35)" />
        <line x1={padL} y1={padT} x2={padL} y2={height - padB} stroke="rgba(148,163,184,0.35)" />

        {/* Curve */}
        <polygon points={areaPts} fill="url(#chartGrad)" />
        <polyline fill="none" stroke={accentColor} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" points={polylinePts} />

        {/* Live Marker */}
        <line x1={mx} y1={padT} x2={mx} y2={height - padB} stroke="rgba(250,204,21,0.35)" strokeDasharray="3 3" />
        <circle cx={mx} cy={my} r="6.5" fill={accentColor} fillOpacity="0.28" />
        <circle cx={mx} cy={my} r="4" fill="#facc15" stroke="#0f172a" strokeWidth="1.5" />

        {/* Axis Titles */}
        <text x={(padL + width - padR) / 2} y={height - 5} textAnchor="middle" fontSize="9.5" fill="#94a3b8">
          {graph.xLabel}
        </text>
        <text
          x={10}
          y={(padT + height - padB) / 2}
          textAnchor="middle"
          fontSize="9.5"
          fill="#94a3b8"
          transform={`rotate(-90 10 ${(padT + height - padB) / 2})`}
        >
          {graph.yLabel}
        </text>
      </svg>
    </div>
  );
};
