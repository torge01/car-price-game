import { useId } from "react";

// The owner's v0 design (branch v0/guess-screen-gearbox, "exposed gate" concept in bronze): a gated 5-speed shifter seen
// from the rear and above. One gear per car; the stick, selector rail and hub move to the gear's slot, and the plate's
// edges glow like heated steel as `heat` goes from 0 to 1. Gear numbers in Arial (v0 used a display font; Arial is
// the owner's rule).

const GEARS = [1, 2, 3, 4, 5] as const;
const GAUGE_FONT = "Arial, Helvetica, sans-serif";
const GOLD = "#facc15";

function useSvgId(prefix: string) {
  return `${prefix}${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
}

type Props = { gear: number; height?: number; className?: string; heat?: number };

const W = 120
const H = 100

/* Plate top surface seen from the rear and above: the far edge is narrower and higher. */
const PLATE = { farY: 22, nearY: 58, farL: 20, farR: 100, nearL: 6, nearR: 114 }
const FRONT_DEPTH = 4
const COLS = [0.28, 0.5, 0.72] as const
const ROW = { top: 0.22, neutral: 0.5, bottom: 0.78 }
const PIVOT = { x: 60, y: 130 }
const STICK = 19

function project(u: number, v: number) {
  const left = PLATE.farL + (PLATE.nearL - PLATE.farL) * v
  const right = PLATE.farR + (PLATE.nearR - PLATE.farR) * v
  return { x: left + (right - left) * u, y: PLATE.farY + (PLATE.nearY - PLATE.farY) * v }
}

function slotOf(gear: number) {
  const col = Math.floor((gear - 1) / 2)
  const isBottom = (gear - 1) % 2 === 1
  return { col, isBottom, u: COLS[col], v: isBottom ? ROW.bottom : ROW.top }
}

function seg(u1: number, v1: number, u2: number, v2: number) {
  const a = project(u1, v1)
  const b = project(u2, v2)
  return `M${a.x.toFixed(2)} ${a.y.toFixed(2)}L${b.x.toFixed(2)} ${b.y.toFixed(2)}`
}

const GATE_PATH = [
  seg(COLS[0], ROW.top, COLS[0], ROW.bottom),
  seg(COLS[1], ROW.top, COLS[1], ROW.bottom),
  seg(COLS[2], ROW.top, COLS[2], ROW.neutral),
  seg(COLS[0], ROW.neutral, COLS[2], ROW.neutral),
].join('')

const pt = (u: number, v: number) => {
  const p = project(u, v)
  return `${p.x},${p.y}`
}
const PLATE_TOP = [pt(0, 0), pt(1, 0), pt(1, 1), pt(0, 1)].join(' ')
const PLATE_FRONT = `${PLATE.nearL},${PLATE.nearY} ${PLATE.nearR},${PLATE.nearY} ${PLATE.nearR},${PLATE.nearY + FRONT_DEPTH} ${PLATE.nearL},${PLATE.nearY + FRONT_DEPTH}`
const SCREWS = [
  [0.05, 0.12],
  [0.95, 0.12],
  [0.05, 0.88],
  [0.95, 0.88],
].map(([u, v]) => project(u, v))

const LEFT_ARCH = 'M17 96C17 80 28 67 44 63'
const RIGHT_ARCH = 'M103 96C103 80 92 67 76 63'
const HUB = { x: 60, y: 79 }
const SPRING = 'M66 85l3 1.6-2.4 2 3.6 1.2-2.4 2 3.6 1.2-2.4 2 3 1'

export function GateShifter({ gear, height, className, heat = 0 }: Props) {
  const id = useSvgId('eg')
  const slot = slotOf(gear)
  const base = project(slot.u, slot.v)
  const angle = (Math.atan2(base.x - PIVOT.x, PIVOT.y - base.y) * 180) / Math.PI
  const railShift = (slot.col - 1) * 3.5
  const hubTurn = slot.isBottom ? 22 : -22

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      height={height}
      className={className}
      style={{ fontFamily: GAUGE_FONT }}
      role="img"
      aria-label={`Vites ${gear}`}
    >
      <defs>
        <linearGradient id={`${id}-top`} x1="0" y1={PLATE.farY} x2="0" y2={PLATE.nearY} gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#e9ecf1" />
          <stop offset="0.5" stopColor="#c4c8d0" />
          <stop offset="1" stopColor="#9a9fa9" />
        </linearGradient>
        <linearGradient id={`${id}-front`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7d828d" />
          <stop offset="1" stopColor="#3d4049" />
        </linearGradient>
        <pattern id={`${id}-brush`} width="4" height="1.4" patternUnits="userSpaceOnUse">
          <rect width="4" height="0.45" fill="#ffffff" opacity="0.14" />
        </pattern>
        <clipPath id={`${id}-clip`}>
          <polygon points={PLATE_TOP} />
        </clipPath>
        <linearGradient id={`${id}-gun`} x1="0" y1="60" x2="0" y2="98" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#e6cf9f" />
          <stop offset="0.45" stopColor="#9c7a4a" />
          <stop offset="1" stopColor="#3d2c17" />
        </linearGradient>
        <linearGradient id={`${id}-rod`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fbeccb" />
          <stop offset="0.5" stopColor="#c9a670" />
          <stop offset="1" stopColor="#4a3720" />
        </linearGradient>
        <linearGradient id={`${id}-stick`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#4a4e57" />
          <stop offset="0.35" stopColor="#f4f6f9" />
          <stop offset="0.6" stopColor="#9a9fa9" />
          <stop offset="1" stopColor="#2c2f36" />
        </linearGradient>
        <radialGradient id={`${id}-hub`} cx="0.4" cy="0.32" r="0.8">
          <stop offset="0" stopColor="#f4e2bb" />
          <stop offset="0.5" stopColor="#a5804c" />
          <stop offset="1" stopColor="#3a2a16" />
        </radialGradient>
        <radialGradient id={`${id}-knob`} cx="0.38" cy="0.3" r="0.78">
          <stop offset="0" stopColor="#55565f" />
          <stop offset="0.55" stopColor="#18181d" />
          <stop offset="1" stopColor="#030304" />
        </radialGradient>
        <filter id={`${id}-soft`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="1.4" />
        </filter>
      </defs>

      {/* Base plate */}
      <polygon points="12,93 108,93 112,97 8,97" fill="#a8865a" />
      <rect x="8" y="97" width="104" height="2.5" fill="#3a2a17" />
      <line x1="12.5" x2="107.5" y1="93.5" y2="93.5" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="0.75" />
      {[20, 100].map((x) => (
        <ellipse key={x} cx={x} cy="95" rx="2" ry="1" fill="#4a3720" />
      ))}

      {/* Arched side frames */}
      {[LEFT_ARCH, RIGHT_ARCH].map((d) => (
        <g key={d}>
          <path d={d} stroke="#1c140b" strokeWidth="6.5" fill="none" strokeLinecap="butt" />
          <path d={d} stroke={`url(#${id}-gun)`} strokeWidth="5" fill="none" strokeLinecap="butt" />
          <path d={d} stroke="#ffffff" strokeOpacity="0.55" strokeWidth="0.75" fill="none" transform="translate(0 -1.8)" />
        </g>
      ))}

      {/* Mounting bridge under the plate */}
      <rect x="40" y="62" width="40" height="5" fill="#3d2c17" />
      <rect x="40" y="62" width="40" height="1" fill="#c9a670" />
      <rect x="58.5" y="66" width="3" height="6" fill={`url(#${id}-rod)`} />

      {/* Selector rail: slides sideways per gate column */}
      <g className="gear-part" style={{ transform: `translateX(${railShift}px)` }}>
        <rect x="24" y={HUB.y - 1.3} width="72" height="2.6" fill={`url(#${id}-rod)`} />
        {[27, 90].map((x) => (
          <g key={x}>
            <rect x={x} y={HUB.y - 3} width="3" height="6" fill="#6e5330" />
            <rect x={x} y={HUB.y - 3} width="3" height="1" fill="#f1dcb0" />
          </g>
        ))}
      </g>

      <path d={SPRING} stroke="#d2b27c" strokeWidth="0.9" fill="none" strokeLinejoin="bevel" />

      {/* Selector hub: turns fore and aft per gate row */}
      <g className="gear-part" style={{ transform: `translate(${HUB.x}px, ${HUB.y}px) rotate(${hubTurn}deg)` }}>
        <circle r="8.5" fill="#1c140b" />
        <circle r="7.5" fill={`url(#${id}-hub)`} />
        <circle r="5" fill="none" stroke="#3d2c17" strokeWidth="1" />
        <rect x="-0.75" y="-7.5" width="1.5" height="3.2" fill="#1c140b" />
        <polygon points="2.6,0 1.3,2.25 -1.3,2.25 -2.6,0 -1.3,-2.25 1.3,-2.25" fill="#4a3720" stroke="#f1dcb0" strokeWidth="0.5" />
      </g>

      {/* Pivot caps where the rail meets the frames */}
      {[22, 98].map((x) => (
        <g key={x}>
          <circle cx={x} cy={HUB.y} r="3.6" fill="#1c140b" />
          <circle cx={x} cy={HUB.y} r="2.9" fill={`url(#${id}-hub)`} />
          <circle cx={x} cy={HUB.y} r="1" fill="#3d2c17" />
        </g>
      ))}

      {/* Gate plate */}
      <polygon points={PLATE_FRONT} fill={`url(#${id}-front)`} />
      <polygon points={PLATE_TOP} fill={`url(#${id}-top)`} />
      <polygon points={PLATE_TOP} fill={`url(#${id}-brush)`} />
      <line x1={PLATE.nearL} x2={PLATE.nearR} y1={PLATE.nearY + 0.4} y2={PLATE.nearY + 0.4} stroke="#ffffff" strokeWidth="0.9" />
      <line x1={PLATE.farL} x2={PLATE.farR} y1={PLATE.farY + 0.4} y2={PLATE.farY + 0.4} stroke="#ffffff" strokeOpacity="0.8" strokeWidth="0.75" />
      <polygon points={PLATE_TOP} fill="none" stroke="#2b2e36" strokeWidth="0.75" />

      <g clipPath={`url(#${id}-clip)`}>
        <path d={GATE_PATH} stroke="#ffffff" strokeOpacity="0.7" strokeWidth="7" strokeLinecap="square" fill="none" transform="translate(0 0.9)" />
        <path d={GATE_PATH} stroke="#3a3d45" strokeWidth="7" strokeLinecap="square" fill="none" />
        <path
          d={GATE_PATH}
          className="gear-heat"
          style={{ opacity: heat }}
          stroke="#ff8a3d"
          strokeWidth="7"
          strokeLinecap="square"
          fill="none"
        />
        <path d={GATE_PATH} stroke="#0a0a0d" strokeWidth="5.4" strokeLinecap="square" fill="none" transform="translate(0 0.6)" />
      </g>

      {/* Heated steel: edges glow first, like a plate near its tempering colour */}
      <g className="gear-heat" style={{ opacity: heat }} pointerEvents="none">
        <polygon points={PLATE_TOP} fill="none" stroke="#ff7a1f" strokeWidth="2.4" filter={`url(#${id}-soft)`} />
        <polygon points={PLATE_TOP} fill="none" stroke="#ffc48a" strokeWidth="0.75" />
        <polygon points={PLATE_FRONT} fill="#ff6a1a" opacity="0.45" />
        <line x1={PLATE.nearL} x2={PLATE.nearR} y1={PLATE.nearY + 0.4} y2={PLATE.nearY + 0.4} stroke="#ffd2a1" strokeWidth="0.9" />
      </g>

      {SCREWS.map(({ x, y }) => (
        <g key={`${x}-${y}`}>
          <ellipse cx={x} cy={y + 0.5} rx="2.1" ry="1.5" fill="#ffffff" opacity="0.5" />
          <ellipse cx={x} cy={y} rx="2.1" ry="1.5" fill="#5d626d" />
          <line x1={x - 1.4} x2={x + 1.4} y1={y} y2={y} stroke="#2b2e36" strokeWidth="0.7" />
        </g>
      ))}

      {GEARS.map((n) => {
        const s = slotOf(n)
        const p = project(s.u - 0.1, s.isBottom ? ROW.bottom - 0.04 : ROW.top + 0.06)
        const isCurrent = n === gear
        return (
          <g key={n} fontSize={s.isBottom ? 7 : 6} textAnchor="middle">
            <text x={p.x} y={p.y + 0.7} fill="#ffffff" opacity="0.65">
              {n}
            </text>
            <text x={p.x} y={p.y} fill={isCurrent ? GOLD : '#555a65'} stroke={isCurrent ? '#5a4300' : 'none'} strokeWidth="0.35">
              {n}
            </text>
          </g>
        )
      })}

      {/* Stick base shadow and stick: pivots low under the mechanism, passes through the slot */}
      <g className="gear-part" style={{ transform: `translate(${base.x}px, ${base.y}px)` }}>
        <ellipse cx="0.6" cy="0.6" rx="3.2" ry="1.5" fill="#000000" opacity="0.55" />
      </g>
      <g className="gear-part" style={{ transform: `translate(${base.x}px, ${base.y}px) rotate(${angle}deg)` }}>
        <rect x="-1.3" y={-STICK} width="2.6" height={STICK} fill={`url(#${id}-stick)`} />
        <rect x="-2.3" y={-STICK + 1} width="4.6" height="2.2" fill={`url(#${id}-stick)`} />
        <g className="gear-part" style={{ transform: `translate(0px, ${-STICK - 5}px) rotate(${-angle}deg)` }}>
          <ellipse cx="1.6" cy="3" rx="7" ry="6" fill="#000000" opacity="0.35" filter={`url(#${id}-soft)`} />
          <circle r="6.8" fill={`url(#${id}-knob)`} />
          <circle r="6.8" fill="none" stroke="#000000" strokeWidth="0.6" />
          <ellipse cx="-2.2" cy="-2.8" rx="2.8" ry="1.6" fill="#ffffff" opacity="0.25" />
          <path d="M-5.2 3.6A6.8 6.8 0 0 0 5.2 3.6" stroke="#ffffff" strokeOpacity="0.12" strokeWidth="0.75" fill="none" />
        </g>
      </g>
    </svg>
  )
}
