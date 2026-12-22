export default function Bowl() {
  return (
    <svg aria-hidden="true" viewBox="0 0 480 320" className="art">
      <defs>
        <linearGradient id="ceramic" x2="0.9" y2="0.6">
          <stop stopColor="#fffdf0" />
          <stop offset="1" stopColor="#ffc595" />
        </linearGradient>
      </defs>
      <ellipse
        cx="242"
        cy="281"
        rx="146"
        ry="17"
        fill="#a22a09"
        opacity=".33"
      />
      <g transform="rotate(-7 235 183)">
        <path
          d="M62 150 Q80 267 194 281 L278 281 Q388 260 411 150"
          fill="url(#ceramic)"
        />
        <ellipse cx="236" cy="146" rx="175" ry="73" fill="#fff9ea" />
        <ellipse cx="236" cy="146" rx="161" ry="61" fill="#aa3516" />
        <g fill="#176243">
          <path d="M136 158Q45 78 127 82Q165 16 193 130L186 158" />
          <path d="M301 131Q397 38 376 113Q437 123 343 168" />
        </g>
        <g stroke="#85c646" strokeWidth="6" fill="none">
          <path d="M93 96L163 153 143 82M376 124L332 151" />
        </g>
        <g fill="none" stroke="#ffbc28" strokeLinecap="round" strokeWidth="12">
          {[0, 1, 2, 3, 4].map((i) => (
            <path
              key={i}
              transform={"translate(0 " + i * 11 + ")"}
              d="M112 126Q152 100 219 128T349 125"
            />
          ))}
          {[0, 1, 2, 3, 4].map((i) => (
            <path
              key={i}
              transform={"translate(" + i * 12 + " 0)"}
              d="M190 180C275 171 175 102 244 58"
            />
          ))}
        </g>
        <path
          d="M229 53L440 13M229 60L452 46"
          fill="none"
          stroke="#482323"
          strokeWidth="9"
          strokeLinecap="round"
        />
        <ellipse
          cx="155"
          cy="137"
          rx="58"
          ry="42"
          fill="ivory"
          transform="rotate(-23 155 137)"
        />
        <circle cx="158" cy="138" r="25" fill="#ff8121" />
        <path
          d="M143 135q3-11 14-11"
          stroke="#ffd75b"
          strokeWidth="5"
          fill="none"
          strokeLinecap="round"
        />
        <path d="M315 169q22-38 59-18-28 29-59 18" fill="#ef3726" />
        <g stroke="#158453" strokeWidth="8">
          {[
            [192, 90],
            [305, 111],
            [218, 171],
            [312, 145],
            [173, 184],
            [356, 85],
            [288, 180],
            [115, 62],
          ].map(([x, y]) => (
            <path key={x} d={"M" + x + " " + y + "l13 -8"} />
          ))}
        </g>
        <path
          d="M89 213Q236 279 382 213"
          stroke="#ef5319"
          strokeWidth="8"
          fill="none"
        />
      </g>
      <path
        d="M54 31l5 17 17 5-17 5-5 17-5-17-17-5 17-5ZM419 197l6 20 20 5-20 6-6 20-5-20-20-6 20-5Z"
        fill="#fff5b4"
      />
    </svg>
  );
}
