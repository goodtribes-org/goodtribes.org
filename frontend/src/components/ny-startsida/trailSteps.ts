// Where the start page's footprints go (#1018). Pure, so the walk can be tested.
type Point = [number, number];
/** A cubic Bézier curve: start, two handles, end. */
export type Curve = [Point, Point, Point, Point];

const SAMPLES = 400;

function pointAt(c: Curve, t: number): Point {
  const axis = (i: 0 | 1) => (1 - t) ** 3 * c[0][i] + 3 * (1 - t) ** 2 * t * c[1][i] + 3 * (1 - t) * t * t * c[2][i] + t ** 3 * c[3][i];
  return [axis(0), axis(1)];
}

/** One SVG transform per footprint, left and right in turn, for one of several
 *  people walking the curve side by side and out of step with each other. */
export function stepsAlong(curve: Curve, { walker, walkers, scale }: { walker: number; walkers: number; scale: number }): string[] {
  const size = scale * (walkers > 1 ? 0.88 : 1);
  const stride = 27 * size;
  const aside = (walker - (walkers - 1) / 2) * 33 * size;
  const steps: string[] = [];
  let walked = stride * ((walker * 0.45) % 1);
  let last: Point | null = null;
  for (let i = 1; i <= SAMPLES; i++) {
    const [px, py] = pointAt(curve, (i - 1) / SAMPLES);
    const [x, y] = pointAt(curve, i / SAMPLES);
    const d = Math.hypot(x - px, y - py) || 1;
    const here: Point = [x - ((y - py) / d) * aside, y + ((x - px) / d) * aside];
    if (last) walked += Math.hypot(here[0] - last[0], here[1] - last[1]);
    last = here;
    if (walked < stride) continue;
    walked = 0;
    const turn = (Math.atan2(y - py, x - px) * 180) / Math.PI + 90;
    const foot = steps.length % 2 ? size : -size;
    steps.push(`translate(${here[0].toFixed(1)} ${here[1].toFixed(1)}) rotate(${turn.toFixed(0)}) scale(${foot.toFixed(2)} ${size.toFixed(2)}) translate(8 0) rotate(7)`);
  }
  return steps;
}

/** When a step in a tall drawing appears: as it comes a bit up in the window.
 *  `height` is the drawing's, `screen` the window's, in the same pixels. The
 *  very last ones are held back from the end, which a page's bottom never reaches. */
export function showsAt(step: string, height: number, screen: number): string {
  const y = Number(step.match(/translate\(\S+ (\S+?)\)/)?.[1] ?? 0);
  const last = Math.max(1, (height / (height + screen)) * 100 - 4);
  const start = Math.min(last, Math.max(1, ((y + screen * 0.22) / (height + screen)) * 100));
  return `cover ${start.toFixed(1)}% cover ${(start + 1.5).toFixed(1)}%`;
}
