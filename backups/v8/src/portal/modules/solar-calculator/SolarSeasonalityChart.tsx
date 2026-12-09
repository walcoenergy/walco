import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { MonthlyGenerationPoint } from './solarMath';

interface SolarSeasonalityChartProps {
  data: MonthlyGenerationPoint[];
  averageMonthlyKwh: number;
}

interface ChartTooltipPayloadItem {
  payload?: MonthlyGenerationPoint;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: ChartTooltipPayloadItem[];
}

function getBarColor(season: MonthlyGenerationPoint['season']): string {
  switch (season) {
    case 'seco':
      return '#10B981'; // Emerald highlight for dry peak months
    case 'chuvoso':
      return '#0A2A5E'; // Walco Navy for rainy months
    default:
      return '#004B9B'; // Technical blue for transition months
  }
}

function formatCompactKwh(value: number): string {
  if (value >= 1000) {
    return `${(value / 1000).toFixed(1).replace('.', ',')}k`;
  }
  return Math.round(value).toString();
}

function CustomChartTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) {
    return null;
  }

  const point = payload[0].payload;
  const formattedKwh = new Intl.NumberFormat('pt-BR', {
    maximumFractionDigits: 0,
  }).format(point.generationKwh);
  const formattedSavings = new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(point.savingsBrl);
  const deltaText =
    point.deltaPercent > 0 ? `+${point.deltaPercent}%` : `${point.deltaPercent}%`;

  return (
    <div className="rounded-xl border border-slate-200 bg-walco-navy-950 px-3.5 py-2.5 text-xs text-white shadow-xl">
      <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-1.5">
        <span className="font-bold text-white">{point.fullLabel}</span>
        <span
          className={`font-bold ${
            point.deltaPercent >= 0 ? 'text-emerald-400' : 'text-amber-300'
          }`}
        >
          {deltaText} vs média
        </span>
      </div>
      <div className="mt-1.5 space-y-0.5">
        <div>
          Geração: <strong className="text-walco-green-400">{formattedKwh} kWh</strong>
        </div>
        <div className="text-slate-300">
          Economia est.: <strong className="text-white">{formattedSavings}</strong>
        </div>
      </div>
    </div>
  );
}

export function SolarSeasonalityChart({
  data,
  averageMonthlyKwh,
}: SolarSeasonalityChartProps) {
  const avgLabel = new Intl.NumberFormat('pt-BR', {
    maximumFractionDigits: 0,
  }).format(averageMonthlyKwh);

  return (
    <div className="w-full">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-walco-graphite-600">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
            <span>Período seco (+10% a +14%)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#004B9B]" />
            <span>Transição</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-walco-navy-800" />
            <span>Período chuvoso (-10% a -12%)</span>
          </span>
        </div>
        <span className="font-semibold text-walco-navy-900">
          Média mensal: {avgLabel} kWh
        </span>
      </div>

      <div className="h-72 w-full sm:h-80">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 12, right: 12, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
            <XAxis
              dataKey="shortLabel"
              tick={{ fill: '#4B5563', fontSize: 12, fontWeight: 600 }}
              axisLine={{ stroke: '#CBD5E1' }}
              tickLine={false}
            />
            <YAxis
              tickFormatter={formatCompactKwh}
              tick={{ fill: '#4B5563', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={46}
            />
            <Tooltip content={<CustomChartTooltip />} cursor={{ fill: 'rgba(10, 42, 94, 0.05)' }} />
            {averageMonthlyKwh > 0 && (
              <ReferenceLine
                y={averageMonthlyKwh}
                stroke="#F59E0B"
                strokeDasharray="5 4"
                strokeWidth={1.6}
              />
            )}
            <Bar dataKey="generationKwh" radius={[6, 6, 0, 0]} maxBarSize={38}>
              {data.map((entry) => (
                <Cell key={entry.monthIndex} fill={getBarColor(entry.season)} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
