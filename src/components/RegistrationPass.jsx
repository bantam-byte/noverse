import { passMatrix } from '../utils/booking';

/* Decorative registration pass — not a scannable / payment QR. */
export default function RegistrationPass({ seed }) {
  const { N, grid } = passMatrix(seed);
  const rects = [];
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (grid[r][c]) rects.push(<rect key={r + '-' + c} x={c + 2} y={r + 2} width="1" height="1" />);
    }
  }
  return (
    <svg viewBox={'0 0 ' + (N + 4) + ' ' + (N + 4)} xmlns="http://www.w3.org/2000/svg" shapeRendering="crispEdges" role="img" aria-label="Your registration pass">
      <rect width={N + 4} height={N + 4} fill="#ffffff" />
      <g fill="#0d0405">{rects}</g>
    </svg>
  );
}
