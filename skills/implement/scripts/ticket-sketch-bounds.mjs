const argCounts = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
const turn = 2 * Math.PI;
const normalize = angle => (angle % turn + turn) % turn;

function includeArc(include, start, end, [rx, ry, rotation, large, sweep]) {
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  if (!rx || !ry || (start[0] === end[0] && start[1] === end[1])) return;

  // Convert SVG endpoint parameters to center form, enlarging radii if needed.
  const angle = rotation % 360 * Math.PI / 180;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const dx = (start[0] - end[0]) / 2, dy = (start[1] - end[1]) / 2;
  const x = cos * dx + sin * dy, y = -sin * dx + cos * dy;
  const scale = Math.max(1, Math.hypot(x / rx, y / ry));
  rx *= scale;
  ry *= scale;
  const distance = (x / rx) ** 2 + (y / ry) ** 2;
  const factor = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, 1 / distance - 1));
  const cx = factor * rx * (y / ry), cy = -factor * ry * (x / rx);
  const centerX = cos * cx - sin * cy + (start[0] + end[0]) / 2;
  const centerY = sin * cx + cos * cy + (start[1] + end[1]) / 2;
  const from = Math.atan2((y - cy) / ry, (x - cx) / rx);
  const to = Math.atan2((-y - cy) / ry, (-x - cx) / rx);
  const offset = theta => normalize(sweep ? theta - from : from - theta);

  // Include each rotated ellipse extremum that lies on the arc.
  const xExtremum = Math.atan2(-ry * sin, rx * cos);
  const yExtremum = Math.atan2(ry * cos, rx * sin);
  for (const theta of [xExtremum, xExtremum + Math.PI, yExtremum, yExtremum + Math.PI]) {
    if (offset(theta) <= offset(to) + 1e-10) {
      include([centerX + rx * cos * Math.cos(theta) - ry * sin * Math.sin(theta),
        centerY + rx * sin * Math.cos(theta) + ry * cos * Math.sin(theta)]);
    }
  }
}

function includePath(include, data) {
  const separator = /[ \t,]*/y;
  const number = /[+-]?(?:\d+\.?\d*|\.\d+)/y;
  let index = 0, command;
  let point = [0, 0], subpath = point, previous = '', control;
  function skipSeparators() {
    separator.lastIndex = index;
    separator.exec(data);
    index = separator.lastIndex;
  }
  function readArgument(flag) {
    skipSeparators();
    if (flag && (data[index] === '0' || data[index] === '1')) return Number(data[index++]);
    number.lastIndex = index;
    const match = flag ? null : number.exec(data);
    if (!match || !Number.isFinite(Number(match[0]))) throw new Error('Invalid SVG path argument.');
    index = number.lastIndex;
    return Number(match[0]);
  }

  while (index < data.length) {
    skipSeparators();
    if (index === data.length) break;
    if (/[A-Za-z]/.test(data[index])) command = data[index++];
    const type = command?.toUpperCase();
    if (!Object.hasOwn(argCounts, type)) throw new Error('Invalid SVG path command.');
    const args = Array.from({ length: argCounts[type] }, (_, i) => readArgument(type === 'A' && (i === 3 || i === 4)));
    const [baseX, baseY] = command === type ? [0, 0] : point;
    const pair = i => [args[i] + baseX, args[i + 1] + baseY];
    const reflected = () => [2 * point[0] - control[0], 2 * point[1] - control[1]];
    let end = args.length >= 2 ? pair(args.length - 2) : subpath;

    // Bézier curves stay inside the bounds of their endpoints and control points.
    if (type !== 'M') include(point);
    switch (type) {
      case 'M':
        subpath = end;
        command = command === type ? 'L' : 'l';
        break;
      case 'H':
        end = [args[0] + baseX, point[1]];
        break;
      case 'V':
        end = [point[0], args[0] + baseY];
        break;
      case 'C':
        include(pair(0));
        control = pair(2);
        include(control);
        break;
      case 'S':
        if (previous === 'C' || previous === 'S') include(reflected());
        control = pair(0);
        include(control);
        break;
      case 'Q':
        control = pair(0);
        include(control);
        break;
      case 'T':
        control = previous === 'Q' || previous === 'T' ? reflected() : point;
        include(control);
        break;
      case 'A':
        includeArc(include, point, end, args);
        break;
      case 'Z':
        command = undefined;
        break;
    }
    if (type !== 'M') include(end);
    point = end;
    previous = type;
  }
}

export function sketchViewBox(paths) {
  // Preserve the original framing for drawings that already fit.
  let left = 0, top = 0, right = 140, bottom = 100;
  const padding = 7.5; // Six units of margin plus half the three-unit round stroke.
  const include = ([x, y]) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Invalid sketch bounds.');
    left = Math.min(left, Math.floor(x - padding));
    top = Math.min(top, Math.floor(y - padding));
    right = Math.max(right, Math.ceil(x + padding));
    bottom = Math.max(bottom, Math.ceil(y + padding));
  };
  for (const data of paths) includePath(include, data);
  const width = right - left, height = bottom - top;
  if (!Number.isFinite(width) || !Number.isFinite(height)) throw new Error('Invalid sketch dimensions.');
  return `${left} ${top} ${width} ${height}`;
}
