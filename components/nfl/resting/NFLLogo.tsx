import { nflLogoFor } from '@/lib/utils/nflOneSeeds';

/** Team logo slot keyed by abbreviation; falls back to the abbreviation in a badge. */
export default function NFLLogo({
  abbr,
  year,
  size = 24,
  className = '',
}: {
  abbr: string;
  year?: number;
  size?: number;
  className?: string;
}) {
  const src = nflLogoFor(abbr, year);
  if (!src) {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex flex-shrink-0 items-center justify-center rounded-full bg-[#ebebea] font-bold text-[#5c5c5c] ${className}`}
        style={{ width: size, height: size, fontSize: Math.max(8, Math.round(size * 0.36)) }}
      >
        {abbr}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      className={`flex-shrink-0 object-contain ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
