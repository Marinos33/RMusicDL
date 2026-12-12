import type { Progress } from '../types';

const HUB = 7;
const FULL = 17;

// the tape keeps its length: what leaves one reel is wound on the other
const radius = (share: number) =>
  Math.sqrt(HUB ** 2 + share * (FULL ** 2 - HUB ** 2));

const Reel = ({ x, share }: { x: number; share: number }) => (
  <g transform={`translate(${x} 20)`}>
    <circle className="tape" r={radius(share)} />
    <g className="hub">
      <circle r={HUB} />
      <path d="M0-6V-3M5.2 3 2.6 1.5M-5.2 3-2.6 1.5" />
    </g>
  </g>
);

/** Tape winds from the left reel to the right one as tracks come in. */
const Reels = ({ progress }: { progress?: Progress }) => {
  const done = progress ? (progress.track - 1) / progress.total : 0;
  return (
    <svg className="reels" viewBox="0 0 88 40" aria-hidden="true">
      <Reel x={22} share={1 - done} />
      <Reel x={66} share={done} />
    </svg>
  );
};

export default Reels;
