// Folded paper pocket with a receipt and two coins.
export default function PocketArt() {
  return <svg viewBox="0 0 160 140" fill="none" aria-hidden="true" className="pocket-art">
    <g transform="rotate(-13 83 83)">
      <rect x="20" y="38" width="118" height="86" rx="19" fill="#312384"/>
      <g className="receipt">
        <path d="M52 71V9l7 5 7-5 7 5 7-5 7 5 7-5 7 5 7-5v68Z" fill="#fffaf0"/>
        <path d="M62 27h34M62 35h20M62 45h34" stroke="#937ef4" strokeWidth="4" strokeLinecap="round"/>
      </g>
      <circle cx="115" cy="51" r="21" fill="#ff9662"/>
      <circle cx="118" cy="49" r="20" fill="#ffda85"/>
      <circle cx="118" cy="49" r="15" stroke="#ffac56" strokeWidth="2"/>
      <path d="m118 39 6 10-6 10-6-10Z" fill="#eb8847"/>
      <path d="M20 46q0 12 16 12h89q13 0 13 14v35q0 17-17 17H39q-19 0-19-19Z" fill="#c1b7ff"/>
      <path d="M20 53q0 8 17 9l93 39q8 4 5 15-4 8-17 8H38q-18 0-18-19Z" fill="#9481fa"/>
      <path d="M28 70v32q0 13 13 13h53" stroke="#ded8ff" strokeDasharray="4 5" strokeLinecap="round" strokeWidth="2"/>
      <rect x="99" y="76" width="46" height="27" rx="13.5" fill="#5543bb"/>
      <circle cx="114" cy="89" r="5" fill="#ffda85"/>
    </g>
    <path d="M21 10q1 12 12 13-11 1-12 13-1-12-12-13 11-1 12-13M141 4q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9" fill="#fff1c7"/>
  </svg>;
}
