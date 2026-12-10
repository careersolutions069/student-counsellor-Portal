export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="32" height="32" rx="8" fill="#5B3FD6" />
      <path d="M8 0H24A8 8 0 0 1 32 8V9C22 9 10 16 0 26V8A8 8 0 0 1 8 0Z" fill="#FFFFFF" fillOpacity=".1" />
      {/* A rising career path: two steps reached, flag at the goal. */}
      <path
        d="M7 24.5C11.5 24.5 11.5 18 16 18C20.5 18 20 11.5 24 9.5"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="7" cy="24.5" r="2.3" fill="#FFFFFF" />
      <circle cx="16" cy="18" r="2.3" fill="#FFFFFF" />
      <path d="M24 5.5V10" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M24.4 5.5H28.5L27.2 7.25L28.5 9H24.4Z" fill="#FF8A6E" />
    </svg>
  );
}
/** Decorative admission-journey artwork; `compact` is the small path-and-cap version. */
export function CollegeIllustration({
  className = "",
  alt = "",
  width = 280,
  height = 190,
  compact = false,
}: {
  className?: string;
  alt?: string;
  width?: number;
  height?: number;
  compact?: boolean;
}) {
  return (
    // Decorative SVG served from /public; next/image adds nothing for a vector.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={compact ? "/illustrations/admission-journey-mini.svg" : "/illustrations/admission-journey.svg"}
      alt={alt}
      width={width}
      height={height}
      className={className}
    />
  );
}
