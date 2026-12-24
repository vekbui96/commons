/** The faint lines on the table behind the hand. */
export function TableLines() {
  return (
    <svg
      className="table-lines"
      viewBox="0 0 1000 500"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M500 500V-60M500 500 180-60M500 500 820-60M500 500-60 120M500 500 1060 120" />
      <circle cx="500" cy="500" r="190" />
      <circle cx="500" cy="500" r="330" />
      <circle cx="500" cy="500" r="470" />
    </svg>
  );
}
