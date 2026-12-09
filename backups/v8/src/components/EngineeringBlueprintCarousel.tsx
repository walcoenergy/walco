import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface BlueprintSlide {
  id: string;
  sheet: string;
  typeBadge: 'UNIFILAR' | 'MULTIFILAR';
  title: string;
  standard: string;
  caption: string;
}

const BLUEPRINT_SLIDES: BlueprintSlide[] = [
  {
    id: 'solar-unifilar',
    sheet: 'PRANCHA 01/04',
    typeBadge: 'UNIFILAR',
    title: 'Usina Solar Fotovoltaica + BESS',
    standard: 'ABNT NBR 16690 / 5410',
    caption: 'Arranjo FV, String Box CC, Inversor Híbrido, Banco BESS e interligação CA.',
  },
  {
    id: 'solar-multifilar',
    sheet: 'PRANCHA 02/04',
    typeBadge: 'MULTIFILAR',
    title: 'Usina Solar Fotovoltaica (3Ø + N + PE)',
    standard: 'CIRCUITO CA TRIFÁSICO',
    caption: 'Condutores CC (+/-), conversão e saída trifásica L1, L2, L3, Neutro e Terra PE.',
  },
  {
    id: 'subestacao-unifilar',
    sheet: 'PRANCHA 03/04',
    typeBadge: 'UNIFILAR',
    title: 'Subestação MT/BT (13,8 kV → 380/220V)',
    standard: 'ABNT NBR 14039',
    caption: 'Ramal MT, seccionadora, proteção 50/51, transformador Δ-Y e barramento QGBT.',
  },
  {
    id: 'subestacao-multifilar',
    sheet: 'PRANCHA 04/04',
    typeBadge: 'MULTIFILAR',
    title: 'Subestação & Barramento QGBT Trifásico',
    standard: 'DISTRIBUIÇÃO BT 380/220V',
    caption: 'Secundário trifásico R-S-T, medição via TCs, disjuntor geral e barras N/PE.',
  },
];

const ROTATE_INTERVAL_MS = 5500;

function BlueprintDiagram({ slideId }: { slideId: string }) {
  switch (slideId) {
    case 'solar-unifilar':
      return (
        <svg
          viewBox="0 0 420 185"
          className="h-full w-full"
          role="img"
          aria-label="Diagrama Unifilar de Usina Solar Fotovoltaica com BESS"
        >
          {/* Main horizontal single-line bus */}
          <line x1="74" y1="74" x2="128" y2="74" stroke="#93C5FD" strokeWidth="1.6" />
          <line x1="176" y1="74" x2="218" y2="74" stroke="#93C5FD" strokeWidth="1.6" />
          <line x1="274" y1="74" x2="322" y2="74" stroke="#6EC414" strokeWidth="1.8" />
          <line x1="354" y1="74" x2="388" y2="74" stroke="#6EC414" strokeWidth="1.8" />

          {/* Wire count slash marks (DC // and 3-phase ///) */}
          <line x1="97" y1="68" x2="103" y2="80" stroke="#93C5FD" strokeWidth="1.2" />
          <line x1="103" y1="68" x2="109" y2="80" stroke="#93C5FD" strokeWidth="1.2" />
          <line x1="292" y1="68" x2="297" y2="80" stroke="#6EC414" strokeWidth="1.2" />
          <line x1="298" y1="68" x2="303" y2="80" stroke="#6EC414" strokeWidth="1.2" />
          <line x1="304" y1="68" x2="309" y2="80" stroke="#6EC414" strokeWidth="1.2" />

          {/* PV Array symbol */}
          <rect x="20" y="50" width="54" height="48" rx="3" fill="#0A2A5E" stroke="#E2E8F0" strokeWidth="1.4" />
          <line x1="38" y1="50" x2="38" y2="98" stroke="#60A5FA" strokeWidth="0.9" />
          <line x1="56" y1="50" x2="56" y2="98" stroke="#60A5FA" strokeWidth="0.9" />
          <line x1="20" y1="66" x2="74" y2="66" stroke="#60A5FA" strokeWidth="0.9" />
          <line x1="20" y1="82" x2="74" y2="82" stroke="#60A5FA" strokeWidth="0.9" />
          <text x="47" y="114" textAnchor="middle" fill="#CBD5E1" fontSize="8.5" fontFamily="monospace">
            ARRANJO FV
          </text>

          {/* String Box CC */}
          <rect x="128" y="56" width="48" height="36" rx="3" fill="#071F42" stroke="#93C5FD" strokeWidth="1.3" />
          <text x="152" y="72" textAnchor="middle" fill="#E2E8F0" fontSize="8" fontFamily="monospace">
            STRING
          </text>
          <text x="152" y="83" textAnchor="middle" fill="#93C5FD" fontSize="7.5" fontFamily="monospace">
            BOX CC
          </text>
          <text x="152" y="106" textAnchor="middle" fill="#94A3B8" fontSize="7.5" fontFamily="monospace">
            DPS + SECC.
          </text>

          {/* Hybrid Inverter (DC/AC) */}
          <rect x="218" y="48" width="56" height="52" rx="4" fill="#0A2A5E" stroke="#6EC414" strokeWidth="1.6" />
          <line x1="218" y1="100" x2="274" y2="48" stroke="#6EC414" strokeWidth="1" strokeDasharray="3 2" />
          <text x="232" y="68" fill="#E2E8F0" fontSize="12" fontFamily="monospace">
            =
          </text>
          <text x="255" y="90" fill="#8CE000" fontSize="13" fontFamily="monospace">
            ~
          </text>
          <text x="246" y="40" textAnchor="middle" fill="#8CE000" fontSize="8.5" fontFamily="monospace" fontWeight="bold">
            INVERSOR
          </text>

          {/* BESS Battery branch downward */}
          <line x1="246" y1="100" x2="246" y2="128" stroke="#6EC414" strokeWidth="1.5" />
          <rect x="206" y="128" width="80" height="34" rx="4" fill="#071F42" stroke="#6EC414" strokeWidth="1.4" />
          {/* Battery cells icon */}
          <line x1="222" y1="138" x2="222" y2="152" stroke="#8CE000" strokeWidth="1.8" />
          <line x1="227" y1="141" x2="227" y2="149" stroke="#8CE000" strokeWidth="1.2" />
          <line x1="232" y1="138" x2="232" y2="152" stroke="#8CE000" strokeWidth="1.8" />
          <text x="260" y="148" textAnchor="middle" fill="#E2E8F0" fontSize="9" fontFamily="monospace" fontWeight="bold">
            BESS
          </text>
          <text x="246" y="174" textAnchor="middle" fill="#94A3B8" fontSize="7.5" fontFamily="monospace">
            ARMAZENAMENTO LFP
          </text>

          {/* AC Breaker */}
          <rect x="322" y="62" width="32" height="24" rx="2" fill="#071F42" stroke="#E2E8F0" strokeWidth="1.3" />
          <path d="M330 78 L346 68" stroke="#8CE000" strokeWidth="1.5" />
          <circle cx="330" cy="78" r="2" fill="#E2E8F0" />
          <circle cx="346" cy="68" r="2" fill="#E2E8F0" />
          <text x="338" y="100" textAnchor="middle" fill="#CBD5E1" fontSize="7.5" fontFamily="monospace">
            DJ CA
          </text>

          {/* Grid / QGBT bus */}
          <line x1="388" y1="42" x2="388" y2="108" stroke="#E2E8F0" strokeWidth="3" />
          <text x="388" y="34" textAnchor="middle" fill="#E2E8F0" fontSize="8.5" fontFamily="monospace" fontWeight="bold">
            QGBT
          </text>
          <text x="388" y="122" textAnchor="middle" fill="#94A3B8" fontSize="7.5" fontFamily="monospace">
            380/220V
          </text>
        </svg>
      );

    case 'solar-multifilar':
      return (
        <svg
          viewBox="0 0 420 185"
          className="h-full w-full"
          role="img"
          aria-label="Diagrama Multifilar Trifásico de Usina Solar Fotovoltaica"
        >
          {/* DC + / - lines */}
          <line x1="68" y1="68" x2="146" y2="68" stroke="#F87171" strokeWidth="1.5" />
          <line x1="68" y1="98" x2="146" y2="98" stroke="#93C5FD" strokeWidth="1.5" />
          <text x="106" y="63" textAnchor="middle" fill="#FCA5A5" fontSize="8" fontFamily="monospace">
            CC (+)
          </text>
          <text x="106" y="111" textAnchor="middle" fill="#93C5FD" fontSize="8" fontFamily="monospace">
            CC (-)
          </text>

          {/* PV Strings */}
          <rect x="18" y="54" width="50" height="58" rx="3" fill="#0A2A5E" stroke="#E2E8F0" strokeWidth="1.3" />
          <text x="43" y="80" textAnchor="middle" fill="#E2E8F0" fontSize="8.5" fontFamily="monospace">
            FV
          </text>
          <text x="43" y="92" textAnchor="middle" fill="#93C5FD" fontSize="7.5" fontFamily="monospace">
            STRINGS
          </text>

          {/* 3-Phase Inverter */}
          <rect x="146" y="42" width="64" height="86" rx="4" fill="#0A2A5E" stroke="#6EC414" strokeWidth="1.5" />
          <text x="178" y="78" textAnchor="middle" fill="#FFFFFF" fontSize="8.5" fontFamily="monospace" fontWeight="bold">
            INVERSOR
          </text>
          <text x="178" y="92" textAnchor="middle" fill="#8CE000" fontSize="8" fontFamily="monospace">
            3Ø + N + PE
          </text>

          {/* 5 Explicit Conductors (L1, L2, L3, N, PE) */}
          {[
            { y: 52, label: 'L1', color: '#E2E8F0', dash: '' },
            { y: 70, label: 'L2', color: '#CBD5E1', dash: '' },
            { y: 88, label: 'L3', color: '#94A3B8', dash: '' },
            { y: 106, label: 'N', color: '#38BDF8', dash: '' },
            { y: 124, label: 'PE', color: '#6EC414', dash: '5 3' },
          ].map((wire) => (
            <g key={wire.label}>
              <line
                x1="210"
                y1={wire.y}
                x2="368"
                y2={wire.y}
                stroke={wire.color}
                strokeWidth="1.5"
                strokeDasharray={wire.dash}
              />
              <text x="224" y={wire.y - 3} fill={wire.color} fontSize="7.5" fontFamily="monospace">
                {wire.label}
              </text>
              <circle cx="368" cy={wire.y} r="2.2" fill={wire.color} />
            </g>
          ))}

          {/* 3-Pole AC Breaker across L1, L2, L3 */}
          <rect x="266" y="44" width="38" height="52" rx="3" fill="#051C3D" stroke="#E2E8F0" strokeWidth="1.2" />
          <line x1="274" y1="52" x2="296" y2="52" stroke="#8CE000" strokeWidth="1.4" />
          <line x1="274" y1="70" x2="296" y2="70" stroke="#8CE000" strokeWidth="1.4" />
          <line x1="274" y1="88" x2="296" y2="88" stroke="#8CE000" strokeWidth="1.4" />
          <line x1="285" y1="52" x2="285" y2="88" stroke="#8CE000" strokeWidth="1" strokeDasharray="2 2" />
          <text x="285" y="37" textAnchor="middle" fill="#CBD5E1" fontSize="7.5" fontFamily="monospace">
            DJ 3P
          </text>

          {/* DPS Block */}
          <rect x="320" y="136" width="36" height="22" rx="2" fill="#071F42" stroke="#6EC414" strokeWidth="1.1" />
          <line x1="338" y1="124" x2="338" y2="136" stroke="#6EC414" strokeWidth="1.2" />
          <text x="338" y="150" textAnchor="middle" fill="#8CE000" fontSize="7.5" fontFamily="monospace">
            DPS II
          </text>

          {/* Busbar terminal block */}
          <rect x="368" y="42" width="34" height="92" rx="3" fill="#0A2A5E" stroke="#E2E8F0" strokeWidth="1.3" />
          <text
            x="385"
            y="92"
            textAnchor="middle"
            fill="#E2E8F0"
            fontSize="8"
            fontFamily="monospace"
            transform="rotate(-90 385 92)"
          >
            BARRA CA
          </text>
        </svg>
      );

    case 'subestacao-unifilar':
      return (
        <svg
          viewBox="0 0 420 185"
          className="h-full w-full"
          role="img"
          aria-label="Diagrama Unifilar de Subestação Média para Baixa Tensão"
        >
          {/* MV Incoming line 13.8kV */}
          <line x1="18" y1="78" x2="88" y2="78" stroke="#FBBF24" strokeWidth="1.8" />
          <line x1="42" y1="72" x2="47" y2="84" stroke="#FBBF24" strokeWidth="1.2" />
          <line x1="48" y1="72" x2="53" y2="84" stroke="#FBBF24" strokeWidth="1.2" />
          <line x1="54" y1="72" x2="59" y2="84" stroke="#FBBF24" strokeWidth="1.2" />
          <text x="48" y="62" textAnchor="middle" fill="#FDE68A" fontSize="8" fontFamily="monospace" fontWeight="bold">
            13,8 kV
          </text>

          {/* Surge arrester branch */}
          <line x1="72" y1="78" x2="72" y2="112" stroke="#FBBF24" strokeWidth="1.2" />
          <rect x="65" y="112" width="14" height="18" fill="#071F42" stroke="#FBBF24" strokeWidth="1.2" />
          <line x1="72" y1="130" x2="72" y2="142" stroke="#6EC414" strokeWidth="1.2" />
          <line x1="64" y1="142" x2="80" y2="142" stroke="#6EC414" strokeWidth="1.3" />
          <line x1="67" y1="146" x2="77" y2="146" stroke="#6EC414" strokeWidth="1.1" />
          <text x="72" y="159" textAnchor="middle" fill="#94A3B8" fontSize="7" fontFamily="monospace">
            P-RAIOS
          </text>

          {/* Disconnect switch */}
          <circle cx="88" cy="78" r="2.2" fill="#FBBF24" />
          <line x1="88" y1="78" x2="112" y2="66" stroke="#FBBF24" strokeWidth="1.6" />
          <circle cx="114" cy="78" r="2.2" fill="#FBBF24" />
          <line x1="114" y1="78" x2="142" y2="78" stroke="#FBBF24" strokeWidth="1.8" />
          <text x="101" y="96" textAnchor="middle" fill="#CBD5E1" fontSize="7.5" fontFamily="monospace">
            SECC.
          </text>

          {/* MV Circuit Breaker 52 + Relay 50/51 */}
          <rect x="142" y="64" width="32" height="28" rx="3" fill="#0A2A5E" stroke="#FBBF24" strokeWidth="1.5" />
          <text x="158" y="81" textAnchor="middle" fill="#FFFFFF" fontSize="9" fontFamily="monospace" fontWeight="bold">
            52
          </text>
          <line x1="158" y1="92" x2="158" y2="118" stroke="#93C5FD" strokeWidth="1.1" strokeDasharray="2 2" />
          <circle cx="158" cy="130" r="12" fill="#071F42" stroke="#93C5FD" strokeWidth="1.2" />
          <text x="158" y="133" textAnchor="middle" fill="#93C5FD" fontSize="7.5" fontFamily="monospace">
            50/51
          </text>

          <line x1="174" y1="78" x2="206" y2="78" stroke="#FBBF24" strokeWidth="1.8" />

          {/* Delta-Wye Transformer symbol */}
          <circle cx="222" cy="78" r="16" fill="#0A2A5E" stroke="#FBBF24" strokeWidth="1.5" />
          <circle cx="242" cy="78" r="16" fill="none" stroke="#6EC414" strokeWidth="1.6" />
          <text x="219" y="81" textAnchor="middle" fill="#FDE68A" fontSize="9" fontFamily="monospace">
            Δ
          </text>
          <text x="245" y="81" textAnchor="middle" fill="#8CE000" fontSize="9" fontFamily="monospace">
            Y
          </text>
          <text x="232" y="52" textAnchor="middle" fill="#E2E8F0" fontSize="8" fontFamily="monospace" fontWeight="bold">
            TRAFO MT/BT
          </text>
          <text x="232" y="110" textAnchor="middle" fill="#94A3B8" fontSize="7.5" fontFamily="monospace">
            13,8kV / 380V
          </text>

          {/* LV Output to QGBT */}
          <line x1="258" y1="78" x2="294" y2="78" stroke="#6EC414" strokeWidth="1.8" />
          <rect x="294" y="66" width="28" height="24" rx="2" fill="#071F42" stroke="#6EC414" strokeWidth="1.4" />
          <text x="308" y="81" textAnchor="middle" fill="#8CE000" fontSize="8" fontFamily="monospace">
            DJ
          </text>
          <line x1="322" y1="78" x2="352" y2="78" stroke="#6EC414" strokeWidth="1.8" />

          {/* QGBT Vertical Busbar + 3 Feeders */}
          <line x1="352" y1="36" x2="352" y2="128" stroke="#E2E8F0" strokeWidth="3.2" />
          <text x="352" y="27" textAnchor="middle" fill="#E2E8F0" fontSize="8.5" fontFamily="monospace" fontWeight="bold">
            QGBT
          </text>
          {[
            { y: 50, label: 'ALIM. 01' },
            { y: 82, label: 'ALIM. 02' },
            { y: 114, label: 'ALIM. 03' },
          ].map((f) => (
            <g key={f.label}>
              <line x1="352" y1={f.y} x2="396" y2={f.y} stroke="#6EC414" strokeWidth="1.4" />
              <polygon points={`396,${f.y - 3} 402,${f.y} 396,${f.y + 3}`} fill="#8CE000" />
              <text x="376" y={f.y - 5} textAnchor="middle" fill="#CBD5E1" fontSize="7" fontFamily="monospace">
                {f.label}
              </text>
            </g>
          ))}
        </svg>
      );

    default:
      return (
        <svg
          viewBox="0 0 420 185"
          className="h-full w-full"
          role="img"
          aria-label="Diagrama Multifilar de Subestação e Barramento QGBT Trifásico"
        >
          {/* Transformer LV Secondary */}
          <rect x="16" y="34" width="54" height="106" rx="4" fill="#0A2A5E" stroke="#6EC414" strokeWidth="1.4" />
          <text x="43" y="82" textAnchor="middle" fill="#FFFFFF" fontSize="8.5" fontFamily="monospace" fontWeight="bold">
            SEC.
          </text>
          <text x="43" y="95" textAnchor="middle" fill="#8CE000" fontSize="7.5" fontFamily="monospace">
            380/220V
          </text>

          {/* 5 Horizontal Busbars R, S, T, N, PE */}
          {[
            { y: 46, label: 'R', color: '#E2E8F0', dash: '' },
            { y: 66, label: 'S', color: '#CBD5E1', dash: '' },
            { y: 86, label: 'T', color: '#94A3B8', dash: '' },
            { y: 106, label: 'N', color: '#38BDF8', dash: '' },
            { y: 126, label: 'PE', color: '#6EC414', dash: '5 3' },
          ].map((bar) => (
            <g key={bar.label}>
              <line
                x1="70"
                y1={bar.y}
                x2="396"
                y2={bar.y}
                stroke={bar.color}
                strokeWidth="1.7"
                strokeDasharray={bar.dash}
              />
              <text x="82" y={bar.y - 4} fill={bar.color} fontSize="7.5" fontFamily="monospace" fontWeight="bold">
                {bar.label}
              </text>
            </g>
          ))}

          {/* Current Transformers (TCs) on R, S, T */}
          {[46, 66, 86].map((y) => (
            <circle key={y} cx="122" cy={y} r="5.5" fill="none" stroke="#FBBF24" strokeWidth="1.3" />
          ))}
          <text x="122" y="33" textAnchor="middle" fill="#FDE68A" fontSize="7.5" fontFamily="monospace">
            TCs
          </text>

          {/* Main 3P Circuit Breaker */}
          <rect x="156" y="38" width="44" height="58" rx="3" fill="#051C3D" stroke="#E2E8F0" strokeWidth="1.3" />
          <line x1="164" y1="46" x2="192" y2="46" stroke="#8CE000" strokeWidth="1.6" />
          <line x1="164" y1="66" x2="192" y2="66" stroke="#8CE000" strokeWidth="1.6" />
          <line x1="164" y1="86" x2="192" y2="86" stroke="#8CE000" strokeWidth="1.6" />
          <line x1="178" y1="46" x2="178" y2="86" stroke="#8CE000" strokeWidth="1" strokeDasharray="2 2" />
          <text x="178" y="31" textAnchor="middle" fill="#CBD5E1" fontSize="7.5" fontFamily="monospace">
            DJ GERAL
          </text>

          {/* Vertical Tap-offs to Load Circuits */}
          {[
            { x: 256, label: 'QD-01' },
            { x: 316, label: 'QD-02' },
            { x: 372, label: 'CARGA 3Ø' },
          ].map((tap) => (
            <g key={tap.label}>
              <circle cx={tap.x - 8} cy="46" r="2.2" fill="#E2E8F0" />
              <circle cx={tap.x} cy="66" r="2.2" fill="#CBD5E1" />
              <circle cx={tap.x + 8} cy="86" r="2.2" fill="#94A3B8" />
              <line x1={tap.x - 8} y1="46" x2={tap.x - 8} y2="152" stroke="#E2E8F0" strokeWidth="1" />
              <line x1={tap.x} y1="66" x2={tap.x} y2="152" stroke="#CBD5E1" strokeWidth="1" />
              <line x1={tap.x + 8} y1="86" x2={tap.x + 8} y2="152" stroke="#94A3B8" strokeWidth="1" />
              <rect
                x={tap.x - 18}
                y="152"
                width="36"
                height="18"
                rx="2"
                fill="#071F42"
                stroke="#6EC414"
                strokeWidth="1.1"
              />
              <text x={tap.x} y="164" textAnchor="middle" fill="#E2E8F0" fontSize="6.8" fontFamily="monospace">
                {tap.label}
              </text>
            </g>
          ))}
        </svg>
      );
  }
}

export function EngineeringBlueprintCarousel() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % BLUEPRINT_SLIDES.length);
    }, ROTATE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [paused]);

  const current = BLUEPRINT_SLIDES[activeIndex];
  const goPrev = () =>
    setActiveIndex((prev) => (prev - 1 + BLUEPRINT_SLIDES.length) % BLUEPRINT_SLIDES.length);
  const goNext = () => setActiveIndex((prev) => (prev + 1) % BLUEPRINT_SLIDES.length);

  return (
    <div
      className="walco-grid-bg relative flex h-full flex-col overflow-hidden rounded-2xl border border-walco-navy-800 bg-walco-navy-950 text-white shadow-xl shadow-walco-navy-900/15"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Top accent line */}
      <div className="h-1 w-full bg-gradient-to-r from-walco-navy-600 via-walco-green-500 to-walco-green-400" />

      {/* CAD Title Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-5 py-3">
        <div className="flex items-center gap-2">
          <span className="rounded bg-walco-green-500/15 px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-walco-green-400">
            {current.typeBadge}
          </span>
          <span className="font-mono text-[10px] tracking-widest text-slate-400">
            {current.sheet}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Prancha anterior"
            className="rounded-md border border-white/10 bg-white/5 p-1 text-slate-300 transition-colors hover:border-walco-green-400/50 hover:text-white"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Próxima prancha"
            className="rounded-md border border-white/10 bg-white/5 p-1 text-slate-300 transition-colors hover:border-walco-green-400/50 hover:text-white"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Blueprint SVG Viewport */}
      <div className="flex flex-1 flex-col px-4 pt-3 pb-2">
        <div className="flex flex-1 flex-col rounded-xl border border-white/10 bg-[#041834]/90 p-2.5">
          <div key={current.id} className="min-h-44 w-full flex-1 transition-opacity duration-500 sm:min-h-48">
            <BlueprintDiagram slideId={current.id} />
          </div>
        </div>

        {/* Technical Stamp / Legend */}
        <div className="mt-3 flex items-start justify-between gap-3 px-1">
          <div>
            <h3 className="text-sm font-bold text-white">{current.title}</h3>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-300">{current.caption}</p>
          </div>
          <span className="shrink-0 rounded border border-white/10 bg-white/[0.04] px-2 py-1 font-mono text-[9.5px] text-slate-300">
            {current.standard}
          </span>
        </div>

        {/* Slide progress indicators */}
        <div className="mt-3.5 flex items-center gap-1.5 px-1 pb-2" role="tablist" aria-label="Selecionar diagrama técnico">
          {BLUEPRINT_SLIDES.map((slide, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={slide.title}
                onClick={() => setActiveIndex(idx)}
                className={`h-1.5 rounded-full transition-all ${
                  active ? 'w-8 bg-walco-green-400' : 'w-2.5 bg-white/20 hover:bg-white/40'
                }`}
              />
            );
          })}
        </div>
      </div>

    </div>
  );
}
