import { INK, V, tone } from './iso';

// A person drawn to be looked at: dressed for what they do, in their house's colours, lit from the left like
// everything else in the pictures. Drawn a hundred units tall with the feet at the origin, then set to size.

export interface Look { kind: string; glass: string; glass2: string; race: string; wounds: number; name: string; captive?: boolean }

const BUILD: Record<string, [number, number]> = { marchfolk: [1, 1], durn: [1.2, 0.86], sylren: [0.92, 1.04], tidekin: [0.98, 0.97], orrok: [1.16, 1.02] };
const HAIR = ['#5a3d28', '#2b2320', '#8a6a3a', '#b9a06a', '#7b7f86', '#6e3a22'];
const ROBED = ['staff', 'sun', 'quill', 'coin'];
const CLOAKED = ['crown', 'staff', 'dagger', 'bow'];
// where the thing in the right hand sits, so the hand closes on it
const HOLD: Record<string, string> = { sword: '-3 -6', crown: '-3 -6', staff: '-3 0', sun: '-3 0', bow: '-3 0', hammer: '-3 -8', coin: '-3 -4', quill: '-3 -7' };

/** A person standing at a point of the picture, `h` high. */
export function person(key: string | number, sx: number, sy: number, h: number, L: Look) {
  const k = h / 100, [bx, by] = BUILD[L.race] || BUILD.marchfolk, seed = [...L.name].reduce((a, c) => a + c.charCodeAt(0), 0), sw = 1.25 / k;
  const skin = L.race === 'orrok' ? '#a3b48c' : L.race === 'tidekin' ? tone(V('skin'), -8) : V('skin'), hair = L.race === 'durn' && seed % 3 === 0 ? '#b9623a' : HAIR[seed % HAIR.length];
  const free = !L.captive, robe = ROBED.includes(L.kind), raised = free && L.kind in HOLD;
  const tunic = L.captive ? tone(V('plaster'), -22) : L.kind === 'sun' ? V('plaster') : L.kind === 'hammer' ? tone(V('wood'), 18) : L.glass;
  const cloak = L.kind === 'crown' ? tone(L.glass, -26) : L.kind === 'dagger' ? tone(V('door'), 14) : L.kind === 'bow' ? tone(V('pine'), -8) : tone(L.glass2, -22);
  const hose = tone(V('wood'), -24), boot = V('door'), steel = tone(V('stone'), 14), gold = V('gold'), S = { stroke: INK, 'stroke-width': sw, 'stroke-linejoin': 'round' as const };
  const item = () => {
    switch (L.kind) {
      case 'sword': return <g><path d="M22.6,-53 V-96 L24,-102 L25.4,-96 V-53 Z" fill={steel} {...S} /><path d="M24,-96 V-55" stroke={INK} stroke-width={sw * 0.6} opacity="0.3" /><rect x="19.4" y="-55.2" width="9.2" height="2.4" rx="0.8" fill={gold} {...S} /><rect x="23" y="-52.8" width="2" height="6.4" fill={boot} {...S} /><circle cx="24" cy="-45.4" r="1.6" fill={gold} {...S} /></g>;
      case 'crown': return <g><path d="M23.2,-44 V-92 h1.6 V-44 Z" fill={gold} {...S} /><circle cx="24" cy="-95" r="3.4" fill={L.glass2} {...S} /><path d="M24,-101.4 v4.4 M21.8,-99.4 h4.4" stroke={gold} stroke-width={sw * 1.5} /></g>;
      case 'staff': return <g><path d="M23,1 V-104 h2 V1 Z" fill={tone(V('wood'), -6)} {...S} /><circle class="orb-halo" cx="24" cy="-109" r="9" fill={V('glow')} /><circle cx="24" cy="-109" r="4.6" fill={V('glow')} {...S} /></g>;
      case 'sun': return <g><path d="M23.1,1 V-100 h1.8 V1 Z" fill={tone(V('wood'), 14)} {...S} /><g class="rays">{[0, 45, 90, 135, 180, 225, 270, 315].map(a => <path key={a} transform={`rotate(${a} 24 -109)`} d="M24,-118.4 l1.4,3.8 h-2.8 Z" fill={gold} {...S} />)}</g><circle cx="24" cy="-109" r="4.6" fill={gold} {...S} /></g>;
      case 'bow': return <g><path d="M24,-97 Q38,-58 24,-19" fill="none" stroke={INK} stroke-width={2.2 + sw} stroke-linecap="round" /><path d="M24,-97 Q38,-58 24,-19" fill="none" stroke={tone(V('wood'), -4)} stroke-width="2.2" stroke-linecap="round" /><path d="M24,-97 V-19" stroke={INK} stroke-width={sw * 0.6} /></g>;
      case 'hammer': return <g><path d="M23,-40 V-88 h2 V-40 Z" fill={tone(V('wood'), -6)} {...S} /><rect x="17.5" y="-95" width="13" height="7.6" rx="0.8" fill={V('stone2')} {...S} /></g>;
      case 'coin': return <g><circle cx="24" cy="-57.6" r="3.4" fill={gold} {...S} /><path d="M24,-59.4 v3.6" stroke={INK} stroke-width={sw * 0.7} /></g>;
      case 'quill': return <path d="M23.4,-50 Q30,-66 29,-82 Q23.4,-70 21.8,-54 Z" fill={V('plaster')} {...S} />;
      default: return null;
    }
  };
  const hat = () => {
    switch (L.kind) {
      case 'crown': return <g><path d="M-6.4,-95.4 V-102.4 L-3.2,-98.8 L0,-104.2 L3.2,-98.8 L6.4,-102.4 V-95.4 Z" fill={gold} {...S} />{[-3.2, 0, 3.2].map(x => <circle key={x} cx={x} cy="-96.9" r="0.75" fill={L.glass2} />)}</g>;
      case 'sword': return <g><path d="M-6.9,-91.4 Q-7.3,-99.8 0,-99.8 Q7.3,-99.8 6.9,-91.4 Z" fill={steel} {...S} /><rect x="-0.8" y="-92.4" width="1.6" height="5.4" fill={steel} {...S} /><path d="M-7,-92.2 H7" stroke={INK} stroke-width={sw * 0.7} opacity="0.5" /></g>;
      case 'staff': case 'dagger': return <path d="M-8.4,-83 Q-10,-101.4 0,-101.4 Q10,-101.4 8.4,-83 Q6.4,-93.8 0,-94.4 Q-6.4,-93.8 -8.4,-83 Z" fill={cloak} {...S} />;
      case 'bow': return <g><path d="M-7,-93.2 Q-6,-100 1.2,-99.6 Q7.8,-99 6.9,-93.4 Q0,-95.8 -7,-93.2 Z" fill={tone(V('pine'), 6)} {...S} /><path d="M4,-98.8 Q8.8,-105.8 10.6,-100.6 Q7.2,-101 5.6,-98.2 Z" fill={V('roof1')} {...S} /></g>;
      case 'sun': return <g><path d="M-6.2,-93.6 Q0,-95.8 6.2,-93.6" fill="none" stroke={gold} stroke-width="1.5" /><circle cx="0" cy="-95.2" r="1.2" fill={gold} {...S} /></g>;
      case 'hammer': return <path d="M-6.8,-92 Q-7.1,-99 0,-99 Q7.1,-99 6.8,-92 Q0,-94 -6.8,-92 Z" fill={tone(V('wood'), -8)} {...S} />;
      default: return <path d="M-7.8,-93.6 Q-6,-101 2,-99.8 Q8.8,-98.6 7,-93.4 Q0,-96 -7.8,-93.6 Z" fill={tone(L.glass2, -6)} {...S} />;
    }
  };
  return (
    <g key={key} transform={`translate(${sx.toFixed(1)} ${sy.toFixed(1)}) scale(${(k * bx).toFixed(3)} ${(k * by).toFixed(3)})`}>
      <ellipse cx="4" cy="0" rx="18" ry="4.6" fill={V('shade')} opacity="0.26" />
      {free && CLOAKED.includes(L.kind) && <path class="sway" style="transform-origin:0px -78px" d="M-12.5,-78 Q-21,-45 -19,-4 Q0,0 19,-4 Q21,-45 12.5,-78 Z" fill={cloak} {...S} />}
      {free && L.kind === 'bow' && <g><path d="M-10.4,-97 l4,-1.5 l4.4,18 l-4,1.5 Z" fill={tone(V('wood'), -6)} {...S} /><path d="M-9.6,-97.2 l-1.4,-4.6 M-7.8,-97.8 l-0.6,-4.9" stroke={V('roof1')} stroke-width={sw * 1.4} stroke-linecap="round" /></g>}
      {robe
        ? <g><ellipse cx="-5.6" cy="-1.6" rx="4.6" ry="1.9" fill={boot} {...S} /><ellipse cx="6" cy="-1.6" rx="4.6" ry="1.9" fill={boot} {...S} /><path d="M-11.5,-55 L-15.6,-3.4 Q0,0.6 15.6,-3.4 L11.5,-55 Z" fill={tunic} {...S} /><path d="M-15,-9.4 Q0,-5.6 15,-9.4" fill="none" stroke={L.kind === 'sun' ? gold : L.glass2} stroke-width="1.9" opacity="0.9" /><path d="M0,-55 L11.5,-55 L15.6,-3.4 Q8,-0.6 0,-0.4 Z" fill={V('shade')} opacity="0.15" /></g>
        : <g><path d="M-9.5,-40 L-1.8,-40 L-2.6,-9 L-8.6,-9 Z M1.8,-40 L9.5,-40 L8.6,-9 L2.6,-9 Z" fill={hose} {...S} /><path d="M-9.2,-13 L-2,-13 L-1.8,-1.4 Q-1.8,0 -3.4,0 L-12.4,0 Q-13,-2.6 -9.6,-4 Z M9.2,-13 L2,-13 L1.8,-1.4 Q1.8,0 3.4,0 L12.4,0 Q13,-2.6 9.6,-4 Z" fill={boot} {...S} /><path d="M-12,-55 L-14.4,-33.4 Q0,-30.4 14.4,-33.4 L12,-55 Z" fill={tunic} {...S} /><path d="M0,-55 L12,-55 L14.4,-33.4 Q7,-31.2 0,-30.9 Z" fill={V('shade')} opacity="0.15" /></g>}
      <g class="breathe">
        <path d="M-13,-77 Q-19,-66 -18.6,-50 L-14,-49.4 Q-14,-62 -9.5,-74 Z" fill={tone(tunic, -8)} {...S} />
        {free && L.kind === 'sword' && <g><path d="M-30,-70 h18 v11 q0,9 -9,13 q-9,-4 -9,-13 Z" fill={L.glass2} {...S} /><path d="M-21,-70 v24 q-9,-4 -9,-13 v-11 Z" fill={L.glass} /><path d="M-30,-70 h18 v11 q0,9 -9,13 q-9,-4 -9,-13 Z" fill="none" {...S} /></g>}
        {free && L.kind === 'quill' && <g><rect x="-23" y="-57" width="10" height="13" rx="0.8" fill={V('roof1')} {...S} /><path d="M-21.2,-53.6 h6.4 M-21.2,-50.4 h6.4" stroke={gold} stroke-width={sw} /></g>}
        <path d="M-12.5,-78 Q0,-81.6 12.5,-78 L12,-52 H-12 Z" fill={tunic} {...S} />
        {free && L.kind === 'hammer' && <path d="M-7.5,-75 h15 l1.5,30 h-18 Z" fill={tone(V('wood'), -14)} {...S} />}
        {free && L.kind === 'crown' && <path d="M-13,-78.4 Q0,-83 13,-78.4 L12,-72 Q0,-76.4 -12,-72 Z" fill={V('plaster')} {...S} />}
        {free && L.kind === 'sword' && <path d="M-12.5,-78 Q0,-81.6 12.5,-78 L12.3,-70 Q0,-74 -12.3,-70 Z" fill={steel} {...S} />}
        <path d="M0,-79.6 V-56" stroke={V('lit')} stroke-width={sw} opacity="0.35" />
        <rect x="-12.3" y="-55.4" width="24.6" height="3.8" fill={boot} {...S} /><rect x="-2.1" y="-56" width="4.2" height="5" rx="0.6" fill={gold} {...S} />
        {free && (L.kind === 'dagger' || L.kind === 'coin') && (L.kind === 'coin'
          ? <path d="M5,-51.6 q-3.4,7 2.6,9.6 q6,-2.6 2.6,-9.6 Z" fill={tone(V('wood'), 6)} {...S} />
          : <g><path d="M7.6,-50 L9.4,-35 L11.2,-50 Z" fill={steel} {...S} /><rect x="6.4" y="-52" width="6" height="2" rx="0.8" fill={gold} {...S} /></g>)}
        <path d="M0,-80.6 L12.5,-78 L12,-52 H0 Z" fill={V('shade')} opacity="0.15" />
        {raised
          ? <path d="M13,-77 Q20.5,-70 22.8,-59.6 L18.4,-57.4 Q15.4,-65 9.5,-74 Z" fill={tone(tunic, -16)} {...S} />
          : <path d="M13,-77 Q19,-66 18.6,-50 L14,-49.4 Q14,-62 9.5,-74 Z" fill={tone(tunic, -16)} {...S} />}
        {free && <g transform={`translate(${HOLD[L.kind] || '0 0'})`}>{item()}</g>}
        <circle cx="-16.4" cy="-47.8" r="2.9" fill={skin} {...S} /><circle cx={raised ? 20.8 : 16.4} cy={raised ? -57.2 : -47.8} r="2.9" fill={skin} {...S} />
        {L.captive && <g><rect x="-19.2" y="-52" width="5.6" height="2.8" rx="0.8" fill={steel} {...S} /><rect x="13.6" y="-52" width="5.6" height="2.8" rx="0.8" fill={steel} {...S} /><path d="M14.4,-49.6 Q0,-36 -14.4,-49.6" fill="none" stroke={INK} stroke-width={sw * 1.7} stroke-dasharray="2.2 1.7" /></g>}
        {L.wounds > 0 && <path d="M-18.2,-66.4 l5.6,-1.2 l0.7,3.6 l-5.6,1.2 Z" fill={V('plaster')} {...S} />}
        <rect x="-2.7" y="-84.4" width="5.4" height="6.4" fill={tone(skin, -14)} {...S} />
        {L.race === 'sylren' && <path d="M-5.8,-91 l-3.8,-4.6 l2.6,6.2 Z M5.8,-91 l3.8,-4.6 l-2.6,6.2 Z" fill={skin} {...S} />}
        {seed % 2 === 0 && <path d="M-6.4,-92 Q-8.6,-86 -6.6,-80.6 L-4.6,-84 Z M6.4,-92 Q8.6,-86 6.6,-80.6 L4.6,-84 Z" fill={hair} {...S} />}
        <ellipse cx="0" cy="-90" rx="6.2" ry="7.4" fill={skin} {...S} />
        <path d="M0,-97.4 A6.2,7.4 0 0 1 0,-82.6 Z" fill={V('shade')} opacity="0.13" />
        <path d="M-6.3,-91 Q-6.9,-98.6 0,-98.2 Q6.9,-98.6 6.3,-91 Q3.4,-95.4 0,-95 Q-3.4,-95.4 -6.3,-91 Z" fill={hair} {...S} />
        {L.race === 'durn' && <path d="M-5.7,-88 Q0,-70 5.7,-88 Q0,-84 -5.7,-88 Z" fill={hair} {...S} />}
        <path d="M-3.5,-90.3 h2 M1.5,-90.3 h2" stroke={INK} stroke-width={sw * 1.15} stroke-linecap="round" />
        <path d="M0.3,-89.6 L1.1,-86.9 L0.1,-86.7" fill="none" stroke={INK} stroke-width={sw * 0.6} opacity="0.5" stroke-linecap="round" />
        {L.race !== 'durn' && <path d="M-1.5,-84.8 h3" stroke={INK} stroke-width={sw * 0.7} opacity="0.5" stroke-linecap="round" />}
        {L.race === 'orrok' && <path d="M-2.6,-84.4 l0.6,-2.2 l0.6,2.2 Z M1.4,-84.4 l0.6,-2.2 l0.6,2.2 Z" fill={V('plaster')} {...S} />}
        {free && hat()}
        {L.wounds >= 50 && <g><path d="M-6.3,-93.6 Q0,-96.2 6.3,-92.6 L6.3,-90.4 Q0,-94 -6.3,-91.4 Z" fill={V('plaster')} {...S} /><circle cx="3.2" cy="-93" r="0.9" fill={V('roof1')} /></g>}
      </g>
    </g>
  );
}

let busts = 0;
/** The head and shoulders of a person in a round window of lead: a face to put beside what they say. */
export function Bust(p: { look: Look; size?: number; title?: string }) {
  const s = p.size ?? 34, [, by] = BUILD[p.look.race] || BUILD.marchfolk, cy = -86 * by, id = `bu${++busts}`;
  return (
    <svg class="bust" width={s} height={s} viewBox={`-17 ${(cy - 17).toFixed(1)} 34 34`} role="img" aria-label={p.title || p.look.name}>
      {p.title && <title>{p.title}</title>}
      <defs><clipPath id={id}><circle cx="0" cy={cy} r="15.4" /></clipPath></defs>
      <circle cx="0" cy={cy} r="17" fill={V('lead')} />
      <circle cx="0" cy={cy} r="15.4" fill={V('sky2')} />
      <g clip-path={`url(#${id})`}>{person('b', 0, 0, 100, p.look)}</g>
    </svg>
  );
}
