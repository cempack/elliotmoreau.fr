/** Drawn at the same pixel scale as the desktop icons. */
export function RecordDeck({ live }: { live: boolean }) {
  return (
    <svg
      className="rx-deck"
      viewBox="0 0 146 116"
      shapeRendering="crispEdges"
      aria-hidden="true"
      data-live={live}
    >
      <path fill="#101017" d="M4 3H142V6H145V111H140V115H6V111H1V6H4Z" />
      <path fill="#76513e" d="M3 5H143V110H3Z" />
      <path fill="#bf8153" d="M3 2H143V106H3Z" />
      <path fill="#e7ae77" d="M4 2H142V4H4ZM3 104H143V106H3Z" />
      <path fill="#302b32" d="M6 5H140V103H6Z" />
      <path fill="#666369" d="M8 7H138V101H8Z" />
      <path fill="#514f57" d="M8 8H138V100H8Z" />
      <circle cx="60" cy="55" r="48" fill="#25252b" />
      <circle cx="60" cy="53" r="47" fill="#aaa397" />
      <circle cx="60" cy="53" r="46" fill="#191820" />
      <circle cx="60" cy="53" r="45" fill="none" stroke="#ded4bb" strokeDasharray="1 2" />
      <circle cx="60" cy="53" r="44" fill="#101018" />
      <path fill="#25242e" d="M60 53L27 25Q36 14 53 11ZM60 53L94 80Q82 93 66 95Z" />
      {[41, 38, 35, 32, 28, 25, 22, 19].map((r) => (
        <circle key={r} cx="60" cy="53" r={r} fill="none" stroke="#42404c" opacity=".66" />
      ))}
      <circle cx="60" cy="53" r="15" fill="#ed9562" />
      <g className="rx-label">
        <path fill="#ffce88" d="M47 48H49V45H52V42H56V40H65V42H69V45H71V48H73V53H47Z" />
        <path
          fill="#b95140"
          d="M46 54H51V50H53V48H55V50H57V55H60V52H64V54H67V48H69V51H71V56H74V58H46ZM51 60H66V61H51ZM58 63H65V64H58Z"
        />
      </g>
      <circle cx="60" cy="53" r="2" fill="#231c25" />
      <path fill="#fff5ce" d="M59 51H61V53H59Z" />
      <path fill="#37353e" d="M111 12H133V36H111ZM111 45H126V50H111Z" />
      <circle cx="121" cy="24" r="10" fill="#16151e" />
      <circle cx="121" cy="23" r="8" fill="#beb6a9" />
      <circle cx="121" cy="23" r="6" fill="#47444c" />
      <path
        d="M124 15L115 54L94 76"
        stroke="#0a0913"
        strokeWidth="5"
        fill="none"
        transform="translate(2 2)"
      />
      <path d="M124 15L115 54L94 76" stroke="#b3ada4" strokeWidth="4" fill="none" />
      <path d="M123 15L114 54L93 76" stroke="#fff3d4" fill="none" />
      <g transform="rotate(43 94 76)">
        <path fill="#14141b" d="M89 69H99V83H89Z" />
        <path fill="#e9dcc4" d="M90 69H98V78H90Z" />
        <path fill="#df6143" d="M90 78H98V82H90Z" />
      </g>
      <path fill="#ded5bd" d="M119 10H130V18H119Z" />
      <path fill="#16161c" d="M128 50H131V86H128ZM108 90H120V97H108Z" />
      <path fill="#efe2c8" d="M125 66H134V70H125ZM109 90H119V95H109Z" />
      <path fill={live ? "#99ecaf" : "#ff9b61"} d="M128 91H132V95H128Z" />
    </svg>
  );
}
