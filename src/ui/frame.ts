// The window is a table: the picture fills it from edge to edge, and the beams, the roster and the cards lie on top.
// Whatever has to be seen in the picture belongs in the middle of what they leave free.

export interface Free { l: number; t: number; r: number; b: number }
const boxOf = (q: string) => { const R = document.querySelector(q)?.getBoundingClientRect(); return R && R.width ? R : undefined; };
/** How much of an element is covered from each side by what lies over it. */
export function covered(el: Element): Free {
  const R = el.getBoundingClientRect(), top = boxOf('.top'), foot = boxOf('.hand.up .hand-in') || boxOf('.hand.led .talk') || boxOf('.agenda'), rail = boxOf('.rail'), sheet = boxOf('aside.course-sheet');
  const wide = rail && rail.height > rail.width; // on a phone the roster lies along the top
  return { l: Math.max(0, wide ? rail.right - R.left : 0, sheet && sheet.width < R.width * 0.6 ? sheet.right - R.left : 0), t: Math.max(0, (rail && !wide ? rail.bottom : top?.bottom ?? 0) - R.top), r: 0, b: Math.max(0, foot ? R.bottom - foot.top : 0) };
}
