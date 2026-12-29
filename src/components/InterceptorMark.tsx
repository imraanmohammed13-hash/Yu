interface InterceptorMarkProps {
  className?: string;
}

export function InterceptorMark({ className = 'w-6 h-6' }: InterceptorMarkProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="8"
        className="fill-blue-600 dark:fill-blue-500"
      />
      <path
        d="M9 21L16 8L23 21L16 17.2L9 21Z"
        fill="white"
        fillOpacity="0.96"
      />
      <path
        d="M16 17.2V23.5"
        stroke="white"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeOpacity="0.85"
      />
    </svg>
  );
}
