/**
 * 内置美术资源（手绘风格扁平 SVG → dataURL）。
 * 产品设计者后续提供正式美术资源时，只需替换此注册表中的键值或种子数据中的 URL。
 */

const svgUrl = (svg: string): string =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

const wrap = (w: number, h: number, body: string, viewBox = `0 0 ${w} ${h}`) =>
  svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${w}" height="${h}">${body}</svg>`,
  );

/* ------------------------------ Room artwork ------------------------------ */

function roomBackground(): string {
  const clouds = `
    <g fill="#FFF9EE" opacity=".92">
      <ellipse cx="1420" cy="190" rx="46" ry="18"/><ellipse cx="1462" cy="176" rx="38" ry="22"/><ellipse cx="1500" cy="192" rx="34" ry="14"/>
      <ellipse cx="1540" cy="250" rx="26" ry="10" opacity=".7"/>
    </g>`;
  const stripes = Array.from({ length: 32 }, (_, i) =>
    i % 2 === 0
      ? `<rect x="${i * 60}" y="0" width="30" height="760" fill="#EADAC2" opacity=".55"/>`
      : "",
  ).join("");
  return wrap(
    1920,
    1080,
    `
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#BFD3D8"/><stop offset=".65" stop-color="#E7DCC8"/><stop offset="1" stop-color="#F3DFC4"/>
      </linearGradient>
      <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#D9B896"/><stop offset="1" stop-color="#C9A17B"/>
      </linearGradient>
      <linearGradient id="wallShade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#F5EBDD"/><stop offset="1" stop-color="#EFE0CA"/>
      </linearGradient>
    </defs>
    <rect width="1920" height="1080" fill="url(#wallShade)"/>
    ${stripes}
    <rect x="0" y="748" width="1920" height="20" fill="#E4CFB2"/>
    <rect x="0" y="768" width="1920" height="312" fill="url(#floor)"/>
    <g stroke="#BC9270" stroke-width="3" opacity=".55">
      <path d="M0 850 H1920 M0 950 H1920 M0 1040 H1920"/>
      <path d="M260 768 V850 M760 768 V850 M1220 768 V850 M1700 768 V850"/>
      <path d="M140 850 V950 M560 850 V950 M1010 850 V950 M1480 850 V950 M1830 850 V950"/>
      <path d="M380 950 V1040 M900 950 V1040 M1340 950 V1040 M1760 950 V1040"/>
    </g>
    <ellipse cx="960" cy="900" rx="560" ry="112" fill="#B9816A" opacity=".35"/>
    <ellipse cx="960" cy="900" rx="500" ry="92" fill="#D8A68B" opacity=".55"/>
    <ellipse cx="960" cy="900" rx="390" ry="64" fill="#E7BDA6" opacity=".55"/>
    <!-- window -->
    <g>
      <rect x="1310" y="78" width="330" height="356" rx="14" fill="#B08968"/>
      <rect x="1326" y="94" width="298" height="324" rx="8" fill="#8E6C50"/>
      <rect x="1338" y="106" width="274" height="300" rx="4" fill="url(#sky)"/>
      ${clouds}
      <rect x="1470" y="106" width="10" height="300" fill="#B08968"/>
      <rect x="1338" y="248" width="274" height="10" fill="#B08968"/>
      <!-- curtains -->
      <path d="M1298 74 H1352 Q1362 220 1338 436 H1288 Q1310 250 1298 74Z" fill="#A8B99D"/>
      <path d="M1648 74 H1594 Q1584 220 1608 436 H1658 Q1636 250 1648 74Z" fill="#A8B99D"/>
      <rect x="1278" y="64" width="392" height="14" rx="7" fill="#8E6C50"/>
      <rect x="1288" y="426" width="376" height="18" rx="8" fill="#C89B7B"/>
    </g>
    <!-- little wall dots -->
    <g fill="#D8A68B" opacity=".45">
      <circle cx="80" cy="120" r="6"/><circle cx="120" cy="160" r="4"/><circle cx="1550" cy="520" r="6"/><circle cx="1600" cy="470" r="4"/><circle cx="640" cy="110" r="5"/>
    </g>
    <rect width="1920" height="1080" fill="#3B2A1E" opacity=".03"/>
  `,
  );
}

function deskArt(): string {
  return wrap(
    520,
    380,
    `
    <rect x="58" y="72" width="404" height="34" rx="12" fill="#B9896A"/>
    <rect x="30" y="44" width="460" height="36" rx="14" fill="#D2A583"/>
    <rect x="30" y="44" width="460" height="14" rx="7" fill="#E0B999" opacity=".7"/>
    <rect x="70" y="104" width="22" height="270" rx="8" fill="#B9896A"/>
    <rect x="428" y="104" width="22" height="270" rx="8" fill="#B9896A"/>
    <rect x="330" y="116" width="112" height="56" rx="8" fill="#C99C7B"/>
    <circle cx="386" cy="144" r="8" fill="#8E6C50"/>
    <rect x="96" y="150" width="150" height="70" rx="8" fill="#E9D9C2" opacity=".45"/>
    <path d="M220 48 L232 20 L244 48Z" fill="#6C7864"/>
    <rect x="226" y="44" width="12" height="10" fill="#B9896A"/>
  `,
  );
}

function bookshelfArt(): string {
  const bookColors = ["#D8A68B", "#A8B99D", "#E3C98F", "#8E9CC4", "#C98F86", "#6C7864"];
  const rows = [0, 1, 2].map((row) => {
    const y = 92 + row * 190;
    let books = "";
    for (let i = 0; i < 8; i++) {
      const h = 86 + ((i * 37 + row * 23) % 44);
      const w = 18 + ((i * 11 + row * 7) % 12);
      const x = 42 + i * 30;
      books += `<rect x="${x}" y="${y + 128 - h}" width="${w}" height="${h}" rx="4" fill="${bookColors[(i + row * 2) % bookColors.length]}"/>`;
    }
    return `<rect x="24" y="${y + 128}" width="252" height="16" rx="6" fill="#93694C"/>${books}`;
  });
  return wrap(
    300,
    770,
    `
    <rect x="10" y="14" width="280" height="742" rx="16" fill="#B08968"/>
    <rect x="30" y="34" width="240" height="702" rx="10" fill="#7E5B43"/>
    ${rows.join("")}
    <rect x="18" y="740" width="264" height="18" rx="8" fill="#93694C"/>
    <rect x="10" y="14" width="280" height="24" rx="12" fill="#C79B77"/>
    <rect x="10" y="14" width="24" height="742" rx="10" fill="#C79B77" opacity=".45"/>
  `,
  );
}

function showcaseArt(): string {
  return wrap(
    300,
    430,
    `
    <rect x="18" y="16" width="264" height="398" rx="18" fill="#8FA58A"/>
    <rect x="36" y="34" width="228" height="276" rx="10" fill="#DCE6D6"/>
    <rect x="42" y="40" width="216" height="264" rx="8" fill="#C9D8C2"/>
    <rect x="42" y="40" width="216" height="120" fill="#E6EFE1" opacity=".7"/>
    <rect x="42" y="164" width="216" height="10" rx="4" fill="#8FA58A"/>
    <rect x="144" y="40" width="8" height="264" fill="#A9BBA3" opacity=".7"/>
    <rect x="36" y="318" width="228" height="82" rx="12" fill="#7C9177"/>
    <circle cx="150" cy="359" r="12" fill="#E9D9C2"/>
    <rect x="18" y="398" width="30" height="24" rx="8" fill="#6C7864"/>
    <rect x="252" y="398" width="30" height="24" rx="8" fill="#6C7864"/>
  `,
  );
}

function cameraWallArt(): string {
  return wrap(
    220,
    220,
    `
    <rect x="14" y="14" width="192" height="192" rx="20" fill="#B08968"/>
    <rect x="30" y="30" width="160" height="160" rx="12" fill="#F2E6D3"/>
    <rect x="52" y="82" width="116" height="78" rx="14" fill="#6C7864"/>
    <rect x="86" y="64" width="48" height="24" rx="8" fill="#6C7864"/>
    <circle cx="110" cy="122" r="30" fill="#F2E6D3"/>
    <circle cx="110" cy="122" r="20" fill="#65574D"/>
    <circle cx="103" cy="114" r="6" fill="#F9F2E6" opacity=".8"/>
    <rect x="142" y="92" width="18" height="10" rx="4" fill="#D8A68B"/>
    <path d="M14 54 L14 34 Q14 14 34 14 L54 14" stroke="#8E6C50" stroke-width="8" fill="none" stroke-linecap="round"/>
    <path d="M206 166 L206 186 Q206 206 186 206 L166 206" stroke="#8E6C50" stroke-width="8" fill="none" stroke-linecap="round"/>
  `,
  );
}

function mirrorWallArt(): string {
  return wrap(
    200,
    260,
    `
    <rect x="12" y="12" width="176" height="236" rx="16" fill="#D8A68B"/>
    <rect x="28" y="28" width="144" height="204" rx="10" fill="#E9DCC8"/>
    <ellipse cx="100" cy="112" rx="52" ry="64" fill="#D3E0DC"/>
    <ellipse cx="100" cy="112" rx="44" ry="56" fill="#E8F0EC" opacity=".8"/>
    <path d="M66 170 Q68 142 100 142 Q132 142 134 170 Z" fill="#A8B99D"/>
    <circle cx="100" cy="108" r="26" fill="#F1E2CE"/>
    <path d="M74 100 Q80 70 100 70 Q122 70 126 100 Q112 86 100 88 Q86 88 74 100Z" fill="#65574D"/>
    <rect x="72" y="196" width="56" height="16" rx="8" fill="#D8A68B"/>
    <path d="M12 44 L12 28 Q12 12 28 12 L44 12" stroke="#C38F73" stroke-width="7" fill="none"/>
  `,
  );
}

function doorArt(): string {
  return wrap(
    190,
    500,
    `
    <rect x="8" y="8" width="174" height="492" rx="14" fill="#9A7559"/>
    <path d="M28 500 V120 Q28 34 95 34 Q162 34 162 120 V500 Z" fill="#C89B7B"/>
    <path d="M46 500 V130 Q46 60 95 60 Q144 60 144 130 V500 Z" fill="#B9896A"/>
    <rect x="62" y="120" width="66" height="96" rx="8" fill="#DCE8E4"/>
    <rect x="62" y="252" width="66" height="130" rx="8" fill="#AD7F62"/>
    <rect x="62" y="406" width="66" height="70" rx="8" fill="#AD7F62"/>
    <circle cx="146" cy="300" r="10" fill="#E3C98F"/>
    <rect x="146" y="284" width="8" height="32" rx="4" fill="#E3C98F"/>
    <circle cx="95" cy="86" r="8" fill="#E9D9C2"/>
  `,
  );
}

function plantDecorArt(): string {
  return wrap(
    170,
    230,
    `
    <ellipse cx="85" cy="214" rx="52" ry="12" fill="#8E6C50" opacity=".25"/>
    <path d="M56 142 H114 L104 212 Q85 220 66 212 Z" fill="#D8A68B"/>
    <rect x="52" y="130" width="66" height="18" rx="9" fill="#E0B190"/>
    <path d="M85 130 Q80 84 52 62" stroke="#6C7864" stroke-width="7" fill="none" stroke-linecap="round"/>
    <path d="M85 130 Q88 76 120 52" stroke="#6C7864" stroke-width="7" fill="none" stroke-linecap="round"/>
    <ellipse cx="46" cy="58" rx="24" ry="14" transform="rotate(-32 46 58)" fill="#A8B99D"/>
    <ellipse cx="124" cy="48" rx="26" ry="15" transform="rotate(30 124 48)" fill="#93A889"/>
    <ellipse cx="84" cy="40" rx="20" ry="12" transform="rotate(-4 84 40)" fill="#B7C6AC"/>
  `,
  );
}

function notebookArt(): string {
  return wrap(
    300,
    220,
    `
    <ellipse cx="150" cy="198" rx="112" ry="14" fill="#65574D" opacity=".14"/>
    <g transform="rotate(-6 150 110)">
      <rect x="54" y="48" width="196" height="130" rx="14" fill="#7A5A42"/>
      <rect x="62" y="40" width="188" height="130" rx="14" fill="#8E6C50"/>
      <rect x="62" y="40" width="24" height="130" rx="12" fill="#7A5A42"/>
      <path d="M234 56 V156 M240 58 V154 M246 60 V152" stroke="#F6EDDD" stroke-width="3.5"/>
      <path d="M84 42 Q142 96 208 168" stroke="#C98F86" stroke-width="8" fill="none" stroke-linecap="round"/>
      <path d="M156 88 L162 104 L178 110 L162 116 L156 132 L150 116 L134 110 L150 104 Z" fill="#E3C98F"/>
    </g>
  `,
  );
}

function photoWallArt(): string {
  const scenes: string[] = [
    `<circle cx="46" cy="16" r="8" fill="#E3C98F" opacity=".8"/><path d="M4 56 L24 30 L38 46 L48 36 L60 56 Z" fill="#A8B99D"/>`,
    `<rect width="64" height="64" rx="3" fill="#DCE5E8" opacity=".55"/><path d="M0 42 Q16 36 32 42 T64 42" stroke="#8E9CC4" stroke-width="4" fill="none"/><circle cx="48" cy="16" r="7" fill="#F3E3CF"/>`,
    `<path d="M32 58 V36" stroke="#6C7864" stroke-width="4"/><circle cx="32" cy="26" r="8" fill="#C98F86"/><circle cx="22" cy="34" r="6" fill="#E8B4C8"/><circle cx="42" cy="34" r="6" fill="#E8B4C8"/><circle cx="26" cy="44" r="5" fill="#E8B4C8"/><circle cx="38" cy="44" r="5" fill="#E8B4C8"/>`,
    `<path d="M0 64 Q20 34 40 52 Q52 40 64 50 V64 Z" fill="#A8B99D" opacity=".8"/><circle cx="16" cy="18" r="7" fill="#E3C98F" opacity=".7"/>`,
    `<rect width="64" height="36" rx="3" fill="#EFD9C4" opacity=".7"/><rect y="36" width="64" height="28" fill="#9FB6BC" opacity=".7"/><circle cx="32" cy="30" r="9" fill="#D8A68B"/>`,
    `<rect width="64" height="64" rx="3" fill="#8E9CC4" opacity=".3"/><g fill="#F6EDDD"><circle cx="16" cy="18" r="3"/><circle cx="40" cy="12" r="2.5"/><circle cx="50" cy="32" r="3"/><circle cx="26" cy="36" r="2"/></g><path d="M6 58 L26 42 L42 52 L58 40 V64 H6 Z" fill="#6C7864" opacity=".75"/>`,
  ];
  const photo = (x: number, y: number, rot: number, s: string): string => `
    <g transform="rotate(${rot} ${x + 42} ${y + 50})">
      <rect x="${x + 34}" y="${y - 12}" width="14" height="20" rx="4" fill="#8E6C50"/>
      <rect x="${x}" y="${y}" width="84" height="100" rx="5" fill="#FBF5EA" stroke="#E4D6C0" stroke-width="3"/>
      <rect x="${x + 10}" y="${y + 10}" width="64" height="64" rx="3" fill="#EFE6D4"/>
      <g transform="translate(${x + 10} ${y + 10})">${s}</g>
    </g>`;
  return wrap(
    420,
    420,
    `
    <path d="M210 42 L215 56 L229 61 L215 66 L210 80 L205 66 L191 61 L205 56 Z" fill="#E3C98F"/>
    <path d="M8 120 Q210 142 412 120" stroke="#B9896A" stroke-width="5" fill="none"/>
    <path d="M8 280 Q210 302 412 280" stroke="#B9896A" stroke-width="5" fill="none"/>
    ${photo(40, 128, -6, scenes[0])}
    ${photo(168, 132, 5, scenes[1])}
    ${photo(296, 126, -8, scenes[2])}
    ${photo(96, 290, 7, scenes[3])}
    ${photo(224, 286, -5, scenes[4])}
    ${photo(330, 292, 4, scenes[5])}
  `,
  );
}

function characterArt(): string {
  return wrap(
    280,
    184,
    `
    <ellipse cx="140" cy="168" rx="76" ry="11" fill="#65574D" opacity=".14"/>
    <path d="M204 142 Q246 140 240 108 Q236 86 214 92" stroke="#F6EDDD" stroke-width="16" fill="none" stroke-linecap="round"/>
    <path d="M212 138 Q242 136 238 110" stroke="#E8DCC8" stroke-width="6" fill="none" stroke-linecap="round" opacity=".8"/>
    <path d="M70 112 Q70 52 140 52 Q210 52 210 112 V134 Q210 160 184 160 H96 Q70 160 70 134 Z" fill="#F6EDDD"/>
    <path d="M142 52 Q140 28 162 22 Q163 44 145 53 Z" fill="#A8B99D"/>
    <path d="M110 106 Q118 98 126 106" stroke="#65574D" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M154 106 Q162 98 170 106" stroke="#65574D" stroke-width="5" fill="none" stroke-linecap="round"/>
    <circle cx="102" cy="120" r="9" fill="#E8B4C8" opacity=".6"/>
    <circle cx="178" cy="120" r="9" fill="#E8B4C8" opacity=".6"/>
    <path d="M135 118 L145 118 L140 126 Z" fill="#C98F86"/>
    <ellipse cx="116" cy="150" rx="17" ry="10" fill="#F6EDDD" stroke="#E0D2BC" stroke-width="3"/>
    <ellipse cx="164" cy="150" rx="17" ry="10" fill="#F6EDDD" stroke="#E0D2BC" stroke-width="3"/>
  `,
  );
}

function iconBirdsArt(): string {
  return wrap(
    64,
    64,
    `
    <ellipse cx="32" cy="56" rx="24" ry="5" fill="#65574D" opacity=".12"/>
    <circle cx="22" cy="34" r="14" fill="#5B7BA6"/>
    <path d="M10 30 L2 26 L9 36 Z" fill="#5B7BA6"/>
    <path d="M14 32 Q22 26 30 33 Q22 40 14 32Z" fill="#47648C"/>
    <circle cx="27" cy="30" r="2.2" fill="#65574D"/>
    <path d="M35 31 L44 34 L35 38 Z" fill="#E3C98F"/>
    <circle cx="46" cy="44" r="9" fill="#C97B5A"/>
    <path d="M39 41 L33 38 L38 47 Z" fill="#C97B5A"/>
    <circle cx="49" cy="41" r="1.8" fill="#65574D"/>
    <path d="M54 42 L61 44 L54 47 Z" fill="#E3C98F"/>
  `,
  );
}

function iconFlowersArt(): string {
  return wrap(
    64,
    64,
    `
    <path d="M20 58 V30" stroke="#6C7864" stroke-width="4" stroke-linecap="round"/>
    <path d="M20 48 Q10 44 8 33 Q18 37 20 46Z" fill="#6C7864"/>
    <path d="M20 52 Q30 48 32 37 Q22 41 20 50Z" fill="#6C7864"/>
    <path d="M12 30 Q12 14 20 11 Q28 14 28 30 Q24 25 20 30 Q16 25 12 30Z" fill="#D98E8E"/>
    <g fill="#E8B4C8">
      <circle cx="46" cy="12" r="4"/><circle cx="52" cy="17" r="4"/><circle cx="50" cy="24" r="4"/><circle cx="42" cy="24" r="4"/><circle cx="40" cy="17" r="4"/>
    </g>
    <circle cx="46" cy="18" r="3" fill="#E3C98F"/>
    <g fill="#E8B4C8">
      <circle cx="50" cy="38" r="3.5"/><circle cx="55" cy="42" r="3.5"/><circle cx="53" cy="48" r="3.5"/><circle cx="46" cy="48" r="3.5"/><circle cx="44" cy="42" r="3.5"/>
    </g>
    <circle cx="49" cy="43" r="2.5" fill="#E3C98F"/>
  `,
  );
}

function iconStarsArt(): string {
  return wrap(
    64,
    64,
    `
    <path d="M28 14 A18 18 0 1 0 42 41 A15 15 0 1 1 28 14 Z" fill="#E8DCC0" stroke="#C9A66B" stroke-width="2"/>
    <path d="M48 6 L51 14 L59 17 L51 20 L48 28 L45 20 L37 17 L45 14 Z" fill="#E3C98F"/>
    <circle cx="14" cy="50" r="2.5" fill="#E3C98F"/>
    <circle cx="52" cy="46" r="2" fill="#E3C98F"/>
  `,
  );
}

function iconCardsArt(): string {
  return wrap(
    64,
    64,
    `
    <ellipse cx="32" cy="57" rx="20" ry="4" fill="#65574D" opacity=".12"/>
    <g transform="rotate(-26 32 52)">
      <rect x="22" y="20" width="20" height="30" rx="4" fill="#FBF5EA" stroke="#D8A68B" stroke-width="2.5"/>
      <circle cx="32" cy="34" r="4" fill="#D8A68B"/>
    </g>
    <g transform="rotate(26 32 52)">
      <rect x="22" y="20" width="20" height="30" rx="4" fill="#FBF5EA" stroke="#A8B99D" stroke-width="2.5"/>
      <path d="M32 29 L36 34 L32 39 L28 34 Z" fill="#A8B99D"/>
    </g>
    <g>
      <rect x="22" y="16" width="20" height="34" rx="4" fill="#FBF5EA" stroke="#E3C98F" stroke-width="2.5"/>
      <path d="M32 25 L34.2 30.8 L40 33 L34.2 35.2 L32 41 L29.8 35.2 L24 33 L29.8 30.8 Z" fill="#E3C98F"/>
    </g>
    <circle cx="9" cy="12" r="2" fill="#E3C98F" opacity=".8"/>
    <circle cx="56" cy="10" r="1.6" fill="#E3C98F" opacity=".7"/>
  `,
  );
}

/* --------------------------- Collectible artwork --------------------------- */

type IconKind =
  | "mug"
  | "lamp"
  | "plant"
  | "telescope"
  | "map"
  | "brush"
  | "camera"
  | "ticket"
  | "polaroid"
  | "envelope"
  | "umbrella"
  | "photoDuo"
  | "compass"
  | "monument"
  | "scroll"
  | "cabin"
  | "sparrow"
  | "swallow"
  | "owl"
  | "robin"
  | "tulip"
  | "sunflower"
  | "sakura"
  | "lavender"
  | "moon"
  | "comet"
  | "meteor"
  | "planet"
  | "card_focus"
  | "card_diligence"
  | "card_inspiration"
  | "card_perseverance"
  | "furn_desk"
  | "furn_chair"
  | "furn_bed"
  | "furn_window"
  | "furn_vase"
  | "furn_books";

function collectibleSvg(kind: IconKind, accent: string, bg = "#F8F0E3"): string {
  const ink = "#65574D";
  const motifs: Record<IconKind, string> = {
    mug: `
      <ellipse cx="128" cy="198" rx="58" ry="12" fill="${ink}" opacity=".12"/>
      <path d="M186 112 Q222 112 222 144 Q222 176 186 176" stroke="#D8A68B" stroke-width="16" fill="none" stroke-linecap="round"/>
      <rect x="64" y="92" width="124" height="104" rx="26" fill="#F3E3CF"/>
      <rect x="64" y="92" width="124" height="22" rx="11" fill="#E9C9AE"/>
      <rect x="78" y="126" width="96" height="34" rx="8" fill="#D8A68B"/>
      <path d="M100 76 Q94 58 104 44 M128 76 Q122 56 134 42 M156 76 Q150 58 160 46" stroke="#B9A28C" stroke-width="7" fill="none" stroke-linecap="round"/>
    `,
    lamp: `
      <ellipse cx="128" cy="206" rx="58" ry="12" fill="${ink}" opacity=".12"/>
      <rect x="116" y="128" width="24" height="74" rx="10" fill="#8E9CC4"/>
      <ellipse cx="128" cy="202" rx="46" ry="12" fill="#6C7864"/>
      <path d="M72 120 L92 54 H164 L184 120 Z" fill="#E3C98F"/>
      <path d="M92 54 H164 L158 76 H98 Z" fill="#EFDCA9"/>
      <rect x="68" y="116" width="120" height="16" rx="8" fill="#D2B46F"/>
      <circle cx="128" cy="138" r="9" fill="#FFF3CF"/>
      <path d="M128 150 L108 180 H148 Z" fill="#FFF3CF" opacity=".5"/>
    `,
    plant: `
      <ellipse cx="128" cy="208" rx="54" ry="12" fill="${ink}" opacity=".12"/>
      <path d="M92 148 H164 L152 208 Q128 218 104 208 Z" fill="#D8A68B"/>
      <rect x="86" y="136" width="84" height="20" rx="10" fill="#E4B596"/>
      <path d="M128 136 Q122 92 86 66" stroke="#6C7864" stroke-width="9" fill="none" stroke-linecap="round"/>
      <path d="M128 136 Q132 84 170 58" stroke="#6C7864" stroke-width="9" fill="none" stroke-linecap="round"/>
      <ellipse cx="82" cy="62" rx="30" ry="17" transform="rotate(-32 82 62)" fill="#A8B99D"/>
      <ellipse cx="174" cy="54" rx="32" ry="18" transform="rotate(30 174 54)" fill="#8FA889"/>
      <ellipse cx="126" cy="40" rx="24" ry="14" fill="#B9C8AE"/>
    `,
    telescope: `
      <ellipse cx="128" cy="208" rx="60" ry="12" fill="${ink}" opacity=".12"/>
      <path d="M128 120 L98 204 M128 120 L158 204 M128 120 L128 200" stroke="#8E6C50" stroke-width="10" stroke-linecap="round"/>
      <g transform="rotate(-32 128 112)">
        <rect x="58" y="92" width="144" height="40" rx="18" fill="#8C9BB5"/>
        <rect x="50" y="84" width="34" height="56" rx="12" fill="#6F7F9B"/>
        <rect x="180" y="98" width="30" height="28" rx="8" fill="#E3C98F"/>
        <rect x="100" y="132" width="40" height="16" rx="8" fill="#6F7F9B"/>
      </g>
      <g fill="#E3C98F"><circle cx="42" cy="48" r="5"/><circle cx="200" cy="44" r="4"/><circle cx="214" cy="86" r="3"/></g>
      <path d="M36 80 L42 64 L48 80 L64 86 L48 92 L42 108 L36 92 L20 86 Z" fill="#FFF3CF"/>
    `,
    map: `
      <ellipse cx="128" cy="206" rx="62" ry="12" fill="${ink}" opacity=".12"/>
      <path d="M52 78 L104 58 L152 78 L204 58 V178 L152 198 L104 178 L52 198 Z" fill="#F1E2C8"/>
      <path d="M104 58 V178 M152 78 V198" stroke="#D3B892" stroke-width="7"/>
      <path d="M70 156 Q96 120 128 138 Q158 154 184 108" stroke="#6C7864" stroke-width="8" fill="none" stroke-dasharray="12 10" stroke-linecap="round"/>
      <path d="M176 110 L190 102 L186 118 Z" fill="#D8A68B"/>
      <circle cx="84" cy="104" r="8" fill="#D8A68B"/>
      <circle cx="150" cy="112" r="6" fill="#A8B99D"/>
    `,
    brush: `
      <ellipse cx="128" cy="206" rx="58" ry="12" fill="${ink}" opacity=".12"/>
      <path d="M84 168 Q44 160 48 118 Q52 74 98 70 Q150 64 176 96 Q198 122 172 158 Q148 186 112 174 Z" fill="#F1E2C8" stroke="#D8A68B" stroke-width="8"/>
      <circle cx="86" cy="108" r="10" fill="#D8A68B"/><circle cx="122" cy="94" r="10" fill="#A8B99D"/><circle cx="148" cy="124" r="10" fill="#8E9CC4"/><circle cx="112" cy="142" r="9" fill="#E3C98F"/>
      <g transform="rotate(36 178 92)">
        <rect x="168" y="34" width="16" height="80" rx="8" fill="#B9896A"/>
        <rect x="166" y="108" width="20" height="18" rx="4" fill="#8E6C50"/>
        <path d="M168 126 H184 Q188 160 176 178 Q164 160 168 126Z" fill="#D8A68B"/>
      </g>
    `,
    camera: `
      <ellipse cx="128" cy="206" rx="64" ry="12" fill="${ink}" opacity=".12"/>
      <rect x="42" y="88" width="172" height="102" rx="20" fill="#B5A48F"/>
      <rect x="42" y="88" width="172" height="34" rx="17" fill="#C9B9A4"/>
      <rect x="88" y="68" width="52" height="28" rx="10" fill="#8E7F6C"/>
      <circle cx="128" cy="140" r="40" fill="#F1E6D4"/>
      <circle cx="128" cy="140" r="30" fill="#65574D"/>
      <circle cx="118" cy="130" r="9" fill="#F9F2E6" opacity=".75"/>
      <circle cx="188" cy="106" r="20" fill="#E3C98F"/>
      <rect x="58" y="104" width="26" height="12" rx="6" fill="#8E7F6C"/>
      <path d="M50 88 L58 60" stroke="#D8A68B" stroke-width="7" stroke-linecap="round"/>
    `,
    ticket: `
      <g transform="rotate(-10 128 128)">
        <path d="M42 92 H214 V112 Q196 118 196 128 Q196 138 214 144 V164 H42 V144 Q60 138 60 128 Q60 118 42 112 Z" fill="#E9B4A2"/>
        <path d="M42 92 H214 V112 H42 Z" fill="#D99C8E"/>
        <path d="M168 96 V160" stroke="#F6E4D8" stroke-width="5" stroke-dasharray="8 8"/>
        <circle cx="128" cy="128" r="22" fill="#F6E4D8"/>
        <path d="M128 114 L132 124 L143 124 L134 131 L137 142 L128 135 L119 142 L122 131 L113 124 L124 124 Z" fill="#D8A68B"/>
        <rect x="58" y="106" width="44" height="8" rx="4" fill="#F6E4D8" opacity=".8"/>
        <rect x="58" y="142" width="60" height="8" rx="4" fill="#F6E4D8" opacity=".6"/>
      </g>
    `,
    polaroid: `
      <g transform="rotate(6 128 128)">
        <rect x="62" y="38" width="132" height="170" rx="10" fill="#FBF5EA" stroke="#DCCDB8" stroke-width="5"/>
        <rect x="76" y="52" width="104" height="104" rx="4" fill="#9FB3A8"/>
        <circle cx="106" cy="82" r="14" fill="#F3DFC4"/>
        <path d="M76 142 L112 106 L138 128 L156 112 L180 138 V156 H76 Z" fill="#6C7864"/>
        <rect x="92" y="172" width="72" height="10" rx="5" fill="#D8A68B"/>
        <path d="M138 48 L136 36 L148 40 L150 52Z" fill="#D8A68B"/>
      </g>
    `,
    envelope: `
      <ellipse cx="128" cy="206" rx="62" ry="12" fill="${ink}" opacity=".12"/>
      <g transform="rotate(-4 128 128)">
        <rect x="46" y="78" width="164" height="108" rx="14" fill="#F3E3CF" stroke="#D8A68B" stroke-width="7"/>
        <path d="M52 86 L128 140 L204 86" stroke="#D8A68B" stroke-width="7" fill="none" stroke-linejoin="round"/>
        <path d="M56 180 L104 132 M200 180 L152 132" stroke="#E4C7A8" stroke-width="6"/>
        <circle cx="128" cy="140" r="20" fill="#D8A68B"/>
        <path d="M128 132 Q123 126 118 132 Q114 140 128 148 Q142 140 138 132 Q133 126 128 132Z" fill="#FBEFE2"/>
      </g>
    `,
    umbrella: `
      <ellipse cx="128" cy="210" rx="54" ry="12" fill="${ink}" opacity=".12"/>
      <path d="M42 126 Q42 52 128 50 Q214 52 214 126 Q188 108 162 126 Q145 108 128 126 Q111 108 94 126 Q68 108 42 126Z" fill="#8FA7B8"/>
      <path d="M128 50 Q100 70 94 126 M128 50 Q156 70 162 126" stroke="#B5C8D4" stroke-width="6" fill="none"/>
      <path d="M128 126 V192 Q128 210 110 206" stroke="#8E6C50" stroke-width="10" fill="none" stroke-linecap="round"/>
      <circle cx="128" cy="48" r="8" fill="#E3C98F"/>
    `,
    photoDuo: `
      <g transform="rotate(-5 128 128)">
        <rect x="52" y="52" width="152" height="152" rx="16" fill="#FBF5EA" stroke="#CBA6B8" stroke-width="7"/>
        <rect x="66" y="66" width="124" height="100" rx="8" fill="#F1DDE6"/>
        <circle cx="104" cy="112" r="20" fill="#F3E3CF"/>
        <circle cx="152" cy="112" r="20" fill="#EFD9C4"/>
        <path d="M82 166 Q84 140 104 140 Q124 140 126 166Z" fill="#A8B99D"/>
        <path d="M130 166 Q132 140 152 140 Q172 140 174 166Z" fill="#D8A68B"/>
        <path d="M96 92 Q104 78 118 88 Q108 96 96 92Z" fill="#65574D"/>
        <path d="M160 92 Q152 78 138 88 Q148 96 160 92Z" fill="#8E6C50"/>
        <circle cx="128" cy="104" r="6" fill="#E3C98F"/>
        <rect x="94" y="176" width="68" height="10" rx="5" fill="#CBA6B8"/>
      </g>
    `,
    compass: `
      <ellipse cx="128" cy="208" rx="58" ry="12" fill="${ink}" opacity=".12"/>
      <circle cx="128" cy="120" r="70" fill="#C9A66B"/>
      <circle cx="128" cy="120" r="56" fill="#F6ECDA"/>
      <circle cx="128" cy="120" r="48" fill="none" stroke="#DCCDB8" stroke-width="4" stroke-dasharray="4 8"/>
      <path d="M156 88 L134 134 L100 152 L122 106 Z" fill="#D8A68B"/>
      <path d="M100 152 L122 106 L134 134 Z" fill="#8E6C50"/>
      <circle cx="128" cy="120" r="8" fill="#65574D"/>
      <path d="M128 42 V32 M198 120 H208 M128 198 V208 M48 120 H58" stroke="#C9A66B" stroke-width="8" stroke-linecap="round"/>
      <circle cx="128" cy="30" r="8" fill="#6C7864"/>
    `,
    monument: `
      <ellipse cx="128" cy="208" rx="70" ry="12" fill="${ink}" opacity=".12"/>
      <rect x="76" y="182" width="104" height="22" rx="6" fill="#8F8A80"/>
      <rect x="92" y="164" width="72" height="22" rx="6" fill="#A6A096"/>
      <path d="M104 164 V96 Q104 52 128 42 Q152 52 152 96 V164 Z" fill="#B8B1A5"/>
      <path d="M128 66 L134 82 L151 82 L138 93 L142 110 L128 101 L114 110 L118 93 L105 82 L122 82 Z" fill="#E3C98F"/>
      <path d="M104 140 H152" stroke="#8F8A80" stroke-width="6"/>
      <path d="M82 182 Q76 140 62 128 M174 182 Q180 140 194 128" stroke="#6C7864" stroke-width="7" fill="none" stroke-linecap="round"/>
    `,
    scroll: `
      <ellipse cx="128" cy="208" rx="62" ry="12" fill="${ink}" opacity=".12"/>
      <rect x="44" y="72" width="168" height="112" rx="10" fill="#F3E7D4" stroke="#8E9CC4" stroke-width="7"/>
      <rect x="34" y="58" width="26" height="140" rx="12" fill="#C9A66B"/>
      <rect x="196" y="58" width="26" height="140" rx="12" fill="#C9A66B"/>
      <path d="M82 142 L112 104 L138 126 L176 86" stroke="#8E9CC4" stroke-width="6" fill="none" stroke-linecap="round"/>
      <g fill="#E3C98F"><circle cx="112" cy="104" r="7"/><circle cx="138" cy="126" r="6"/><circle cx="176" cy="86" r="8"/><circle cx="82" cy="142" r="5"/></g>
      <circle cx="152" cy="112" r="5" fill="#D8A68B"/>
    `,
    cabin: `
      <ellipse cx="128" cy="208" rx="72" ry="12" fill="${ink}" opacity=".12"/>
      <rect x="58" y="114" width="140" height="82" rx="6" fill="#D8B48F"/>
      <path d="M40 118 L128 52 L216 118 Z" fill="#A3B58C"/>
      <path d="M40 118 L128 52 L128 118 Z" fill="#B4C39E"/>
      <rect x="112" y="144" width="32" height="52" rx="4" fill="#8E6C50"/>
      <rect x="72" y="134" width="28" height="28" rx="4" fill="#F3E3CF"/>
      <rect x="156" y="134" width="28" height="28" rx="4" fill="#F3E3CF"/>
      <path d="M86 134 V162 M72 148 H100 M170 134 V162 M156 148 H184" stroke="#B9896A" stroke-width="4"/>
      <rect x="152" y="74" width="20" height="36" rx="4" fill="#C98F86"/>
      <path d="M162 62 Q170 50 162 38 Q176 48 168 62" fill="#DFE6D6" opacity=".8"/>
      <path d="M206 196 Q222 172 236 196" stroke="#6C7864" stroke-width="7" fill="none" stroke-linecap="round"/>
      <circle cx="38" cy="196" r="18" fill="#A8B99D"/><rect x="34" y="192" width="8" height="26" rx="4" fill="#8E6C50"/>
    `,
    sparrow: `
      <ellipse cx="128" cy="206" rx="58" ry="12" fill="${ink}" opacity=".12"/>
      <path d="M48 188 Q128 200 208 184" stroke="#8E6C50" stroke-width="9" fill="none" stroke-linecap="round"/>
      <path d="M84 160 L58 182 L92 176 Z" fill="#8E6C50"/>
      <ellipse cx="126" cy="142" rx="40" ry="34" fill="#A89987"/>
      <circle cx="156" cy="112" r="24" fill="#8E6C50"/>
      <circle cx="162" cy="106" r="4.5" fill="${ink}"/>
      <path d="M178 112 L194 118 L178 124 Z" fill="#C98F86"/>
      <path d="M100 138 Q126 124 150 142 Q126 156 100 138Z" fill="#8E6C50"/>
      <path d="M112 174 L110 188 M138 174 L140 188" stroke="#8E6C50" stroke-width="5" stroke-linecap="round"/>
    `,
    swallow: `
      <ellipse cx="128" cy="208" rx="54" ry="12" fill="${ink}" opacity=".12"/>
      <g transform="rotate(-10 128 122)">
        <path d="M98 116 Q58 82 36 88 Q64 104 80 126 Z" fill="#5B7BA6"/>
        <path d="M158 116 Q198 82 220 88 Q192 104 176 126 Z" fill="#5B7BA6"/>
        <ellipse cx="128" cy="124" rx="46" ry="26" fill="#5B7BA6"/>
        <ellipse cx="132" cy="134" rx="32" ry="14" fill="#F3E3CF"/>
        <path d="M86 132 L46 154 L74 138 Z" fill="#5B7BA6"/>
        <path d="M94 142 L68 178 L102 148 Z" fill="#5B7BA6"/>
        <circle cx="160" cy="114" r="4.5" fill="${ink}"/>
        <path d="M172 118 L186 122 L172 127 Z" fill="#C98F86"/>
      </g>
    `,
    owl: `
      <ellipse cx="128" cy="206" rx="58" ry="12" fill="${ink}" opacity=".12"/>
      <path d="M70 194 Q128 202 186 192" stroke="#8E6C50" stroke-width="9" fill="none" stroke-linecap="round"/>
      <ellipse cx="128" cy="126" rx="60" ry="64" fill="#8C6B4F"/>
      <path d="M80 78 L94 38 L108 72 Z M176 78 L162 38 L148 72 Z" fill="#8C6B4F"/>
      <ellipse cx="128" cy="150" rx="38" ry="34" fill="#C9AE8C"/>
      <circle cx="106" cy="102" r="19" fill="#F6EDDD"/>
      <circle cx="150" cy="102" r="19" fill="#F6EDDD"/>
      <circle cx="106" cy="102" r="8" fill="${ink}"/>
      <circle cx="150" cy="102" r="8" fill="${ink}"/>
      <circle cx="109" cy="99" r="2.5" fill="#F6EDDD"/>
      <circle cx="153" cy="99" r="2.5" fill="#F6EDDD"/>
      <path d="M128 118 L121 131 H135 Z" fill="#D9A66A"/>
      <path d="M110 144 L117 154 L124 144 Z M132 144 L139 154 L146 144 Z M121 160 L128 170 L135 160 Z" fill="#F6EDDD" opacity=".85"/>
    `,
    robin: `
      <ellipse cx="128" cy="206" rx="58" ry="12" fill="${ink}" opacity=".12"/>
      <path d="M52 190 H204" stroke="#8E6C50" stroke-width="8" stroke-linecap="round"/>
      <path d="M92 158 L66 180 L100 176 Z" fill="#8E6C50"/>
      <ellipse cx="118" cy="140" rx="38" ry="36" fill="#8E6C50"/>
      <ellipse cx="126" cy="150" rx="24" ry="22" fill="#C97B5A"/>
      <circle cx="140" cy="108" r="22" fill="#8E6C50"/>
      <circle cx="146" cy="102" r="4.5" fill="${ink}"/>
      <path d="M160 108 L176 114 L160 120 Z" fill="#D9A66A"/>
      <path d="M96 136 Q120 124 142 140 Q118 152 96 136Z" fill="#7A5A42"/>
      <g fill="${ink}">
        <circle cx="188" cy="76" r="6"/>
        <path d="M194 76 V46 Q204 50 208 58" stroke="${ink}" stroke-width="4" fill="none"/>
        <circle cx="212" cy="106" r="5"/>
        <path d="M217 106 V82 Q226 86 229 92" stroke="${ink}" stroke-width="4" fill="none"/>
      </g>
      <path d="M108 174 L106 190 M130 174 L132 190" stroke="#8E6C50" stroke-width="5" stroke-linecap="round"/>
    `,
    tulip: `
      <ellipse cx="128" cy="208" rx="54" ry="12" fill="${ink}" opacity=".12"/>
      <path d="M98 154 H158 L148 206 Q128 214 108 206 Z" fill="#D8A68B"/>
      <rect x="92" y="144" width="72" height="16" rx="8" fill="#E4B596"/>
      <path d="M128 144 Q126 110 128 88" stroke="#6C7864" stroke-width="8" fill="none" stroke-linecap="round"/>
      <path d="M126 138 Q94 128 86 94 Q118 102 126 130 Z" fill="#A8B99D"/>
      <path d="M130 138 Q162 128 170 94 Q138 102 130 130 Z" fill="#6C7864"/>
      <path d="M102 92 Q96 52 118 44 Q124 68 120 92 Z" fill="#D98E8E"/>
      <path d="M154 92 Q160 52 138 44 Q132 68 136 92 Z" fill="#C97B7B"/>
      <path d="M118 92 Q118 50 128 44 Q138 50 138 92 Q128 82 118 92Z" fill="#E8AFA9"/>
    `,
    sunflower: `
      <ellipse cx="128" cy="208" rx="54" ry="12" fill="${ink}" opacity=".12"/>
      <path d="M128 120 V202" stroke="#6C7864" stroke-width="9" stroke-linecap="round"/>
      <path d="M128 172 Q96 164 88 136 Q120 142 128 164Z" fill="#A8B99D"/>
      <path d="M128 186 Q160 178 168 150 Q136 156 128 178Z" fill="#6C7864"/>
      <g fill="#E3B23C">
        <ellipse cx="128" cy="64" rx="13" ry="27"/>
        <ellipse cx="128" cy="64" rx="13" ry="27" transform="rotate(45 128 120)"/>
        <ellipse cx="128" cy="64" rx="13" ry="27" transform="rotate(90 128 120)"/>
        <ellipse cx="128" cy="64" rx="13" ry="27" transform="rotate(135 128 120)"/>
        <ellipse cx="128" cy="64" rx="13" ry="27" transform="rotate(180 128 120)"/>
        <ellipse cx="128" cy="64" rx="13" ry="27" transform="rotate(225 128 120)"/>
        <ellipse cx="128" cy="64" rx="13" ry="27" transform="rotate(270 128 120)"/>
        <ellipse cx="128" cy="64" rx="13" ry="27" transform="rotate(315 128 120)"/>
      </g>
      <circle cx="128" cy="120" r="30" fill="#8E6C50"/>
      <circle cx="119" cy="113" r="4" fill="#65574D"/>
      <circle cx="136" cy="122" r="4" fill="#65574D"/>
      <circle cx="124" cy="130" r="3.5" fill="#65574D"/>
      <circle cx="138" cy="108" r="3" fill="#65574D"/>
    `,
    sakura: `
      <ellipse cx="128" cy="208" rx="54" ry="12" fill="${ink}" opacity=".12"/>
      <path d="M44 196 Q104 158 152 122 Q192 92 216 56" stroke="#8E6C50" stroke-width="9" fill="none" stroke-linecap="round"/>
      <g fill="#E8B4C8">
        <circle cx="86" cy="158" r="11"/><circle cx="98" cy="166" r="11"/><circle cx="94" cy="180" r="11"/><circle cx="80" cy="180" r="11"/><circle cx="76" cy="166" r="11"/>
        <circle cx="140" cy="112" r="11"/><circle cx="152" cy="120" r="11"/><circle cx="148" cy="134" r="11"/><circle cx="134" cy="134" r="11"/><circle cx="130" cy="120" r="11"/>
        <circle cx="192" cy="66" r="10"/><circle cx="203" cy="73" r="10"/><circle cx="199" cy="86" r="10"/><circle cx="186" cy="86" r="10"/><circle cx="182" cy="73" r="10"/>
      </g>
      <g fill="#C97B8C">
        <circle cx="87" cy="170" r="4"/><circle cx="141" cy="123" r="4"/><circle cx="193" cy="76" r="3.5"/>
      </g>
      <path d="M52 84 Q62 70 72 84 Q62 94 52 84Z" fill="#E8B4C8"/>
      <path d="M196 168 Q206 154 216 168 Q206 178 196 168Z" fill="#E8B4C8" opacity=".85"/>
    `,
    lavender: `
      <ellipse cx="128" cy="208" rx="54" ry="12" fill="${ink}" opacity=".12"/>
      <path d="M96 200 Q92 150 86 104 M128 202 Q128 148 128 96 M160 200 Q164 150 170 104" stroke="#6C7864" stroke-width="6" fill="none" stroke-linecap="round"/>
      <path d="M112 196 Q88 188 80 166 Q104 172 112 190Z" fill="#A8B99D"/>
      <path d="M144 196 Q168 188 176 166 Q152 172 144 190Z" fill="#6C7864"/>
      <g>
        <circle cx="86" cy="98" r="8" fill="#9B8EC4"/><circle cx="94" cy="86" r="7" fill="#7C6FA8"/><circle cx="84" cy="76" r="8" fill="#9B8EC4"/><circle cx="92" cy="64" r="7" fill="#7C6FA8"/><circle cx="86" cy="52" r="6" fill="#9B8EC4"/>
        <circle cx="128" cy="90" r="8" fill="#7C6FA8"/><circle cx="120" cy="78" r="7" fill="#9B8EC4"/><circle cx="128" cy="66" r="8" fill="#7C6FA8"/><circle cx="120" cy="54" r="7" fill="#9B8EC4"/><circle cx="128" cy="42" r="6" fill="#7C6FA8"/>
        <circle cx="170" cy="98" r="8" fill="#9B8EC4"/><circle cx="162" cy="86" r="7" fill="#7C6FA8"/><circle cx="172" cy="76" r="8" fill="#9B8EC4"/><circle cx="164" cy="64" r="7" fill="#7C6FA8"/><circle cx="170" cy="52" r="6" fill="#9B8EC4"/>
      </g>
    `,
    moon: `
      <ellipse cx="128" cy="208" rx="54" ry="12" fill="${ink}" opacity=".12"/>
      <path d="M146 56 A74 74 0 1 0 186 174 A64 64 0 1 1 146 56 Z" fill="#E8DCC0"/>
      <circle cx="88" cy="110" r="8" fill="#D8C9A8"/>
      <circle cx="76" cy="140" r="5.5" fill="#D8C9A8"/>
      <circle cx="94" cy="166" r="4.5" fill="#D8C9A8"/>
      <path d="M196 54 L200 66 L212 70 L200 74 L196 86 L192 74 L180 70 L192 66 Z" fill="#E3C98F"/>
      <path d="M56 52 L59 61 L68 64 L59 67 L56 76 L53 67 L44 64 L53 61 Z" fill="#E3C98F"/>
    `,
    comet: `
      <ellipse cx="128" cy="208" rx="54" ry="12" fill="${ink}" opacity=".12"/>
      <path d="M126 122 Q164 148 198 190" stroke="#8FB6C9" stroke-width="12" fill="none" stroke-linecap="round" opacity=".85"/>
      <path d="M112 138 Q142 168 166 202" stroke="#A9C6D4" stroke-width="8" fill="none" stroke-linecap="round" opacity=".8"/>
      <path d="M98 150 Q118 176 134 204" stroke="#C4D8E0" stroke-width="5" fill="none" stroke-linecap="round" opacity=".8"/>
      <circle cx="104" cy="102" r="26" fill="#8FB6C9"/>
      <circle cx="104" cy="102" r="17" fill="#F6EDDD"/>
      <g fill="#E3C98F">
        <circle cx="56" cy="56" r="4"/><circle cx="182" cy="52" r="3.5"/><circle cx="48" cy="150" r="3"/><circle cx="204" cy="118" r="3.5"/>
      </g>
    `,
    meteor: `
      <ellipse cx="128" cy="208" rx="54" ry="12" fill="${ink}" opacity=".12"/>
      <path d="M56 36 L134 80" stroke="#D9A66A" stroke-width="7" stroke-linecap="round" opacity=".55"/>
      <path d="M74 26 L140 72" stroke="#E3C98F" stroke-width="4" stroke-linecap="round" opacity=".5"/>
      <path d="M150 56 L158 82 L184 90 L158 98 L150 124 L142 98 L116 90 L142 82 Z" fill="#D9A66A"/>
      <circle cx="150" cy="90" r="8" fill="#F3E3CF"/>
      <path d="M70 148 V172 M58 160 H82" stroke="#E3C98F" stroke-width="5" stroke-linecap="round"/>
      <path d="M192 150 V168 M183 159 H201" stroke="#E3C98F" stroke-width="4" stroke-linecap="round"/>
    `,
    planet: `
      <ellipse cx="128" cy="208" rx="54" ry="12" fill="${ink}" opacity=".12"/>
      <g transform="rotate(-14 128 122)">
        <path d="M42 122 A86 27 0 0 1 214 122" stroke="#E3C98F" stroke-width="9" fill="none"/>
      </g>
      <circle cx="128" cy="122" r="52" fill="#C98F6B"/>
      <circle cx="110" cy="104" r="9" fill="#B07A56"/>
      <circle cx="146" cy="142" r="7" fill="#B07A56"/>
      <path d="M96 138 Q112 148 130 142" stroke="#B07A56" stroke-width="5" fill="none" stroke-linecap="round" opacity=".7"/>
      <g transform="rotate(-14 128 122)">
        <path d="M42 122 A86 27 0 0 0 214 122" stroke="#E3C98F" stroke-width="9" fill="none"/>
      </g>
    `,
    card_focus: `
      <ellipse cx="128" cy="206" rx="52" ry="11" fill="${ink}" opacity=".12"/>
      <rect x="82" y="50" width="92" height="16" rx="8" fill="${accent}"/>
      <rect x="82" y="190" width="92" height="16" rx="8" fill="${accent}"/>
      <path d="M94 66 H162 L136 124 L162 190 H94 L120 124 Z" fill="#F6EDDD" stroke="${ink}" stroke-opacity=".4" stroke-width="4" stroke-linejoin="round"/>
      <path d="M104 74 H152 L133 114 H123 Z" fill="#E3C98F"/>
      <path d="M128 124 V166" stroke="#E3C98F" stroke-width="5" stroke-linecap="round"/>
      <path d="M102 188 Q128 158 154 188 Z" fill="#E3C98F"/>
      <circle cx="118" cy="150" r="2.5" fill="#E3C98F"/>
      <circle cx="137" cy="143" r="2" fill="#E3C98F"/>
      <path d="M190 62 L193 71 L202 74 L193 77 L190 86 L187 77 L178 74 L187 71 Z" fill="#E3C98F" opacity=".85"/>
      <circle cx="64" cy="88" r="3" fill="#E3C98F" opacity=".7"/>
    `,
    card_diligence: `
      <ellipse cx="128" cy="206" rx="58" ry="11" fill="${ink}" opacity=".12"/>
      <rect x="70" y="172" width="116" height="26" rx="9" fill="#8E9CC4"/>
      <rect x="78" y="178" width="100" height="7" rx="3.5" fill="#F6EDDD" opacity=".85"/>
      <rect x="80" y="146" width="96" height="26" rx="9" fill="#D8A68B"/>
      <rect x="88" y="152" width="80" height="7" rx="3.5" fill="#F6EDDD" opacity=".85"/>
      <rect x="66" y="120" width="108" height="26" rx="9" fill="${accent}"/>
      <rect x="74" y="126" width="92" height="7" rx="3.5" fill="#F6EDDD" opacity=".85"/>
      <path d="M128 120 Q124 100 128 80" stroke="#6C7864" stroke-width="6" fill="none" stroke-linecap="round"/>
      <ellipse cx="102" cy="80" rx="22" ry="12" transform="rotate(-30 102 80)" fill="#A8B99D"/>
      <ellipse cx="154" cy="72" rx="23" ry="12" transform="rotate(26 154 72)" fill="#8FA889"/>
      <path d="M180 50 L183 59 L192 62 L183 65 L180 74 L177 65 L168 62 L177 59 Z" fill="#E3C98F"/>
      <circle cx="76" cy="62" r="3" fill="#E3C98F" opacity=".7"/>
    `,
    card_inspiration: `
      <ellipse cx="128" cy="206" rx="48" ry="11" fill="${ink}" opacity=".12"/>
      <path d="M128 46 V32 M92 58 L82 48 M164 58 L174 48 M72 100 H58 M184 100 H198" stroke="${accent}" stroke-width="5" stroke-linecap="round" fill="none"/>
      <rect x="112" y="136" width="32" height="18" rx="7" fill="#E3C98F"/>
      <rect x="108" y="152" width="40" height="11" rx="5.5" fill="#8E6C50"/>
      <rect x="111" y="163" width="34" height="10" rx="5" fill="#9A7559"/>
      <path d="M120 173 H136 Q135 184 128 184 Q121 184 120 173Z" fill="#8E6C50"/>
      <circle cx="128" cy="100" r="42" fill="#FBEED2"/>
      <path d="M104 84 Q98 100 104 116" stroke="#FFF9EE" stroke-width="6" fill="none" stroke-linecap="round" opacity=".9"/>
      <path d="M116 118 Q122 102 128 112 Q134 102 140 118" stroke="${accent}" stroke-width="5" fill="none" stroke-linecap="round"/>
      <path d="M198 44 L201 53 L210 56 L201 59 L198 68 L195 59 L186 56 L195 53 Z" fill="#E3C98F"/>
      <path d="M60 60 L62.5 67 L69.5 69.5 L62.5 72 L60 79 L57.5 72 L50.5 69.5 L57.5 67 Z" fill="#E3C98F" opacity=".85"/>
      <circle cx="56" cy="146" r="3" fill="#E3C98F" opacity=".75"/>
    `,
    card_perseverance: `
      <ellipse cx="128" cy="206" rx="62" ry="11" fill="${ink}" opacity=".12"/>
      <circle cx="44" cy="186" r="14" fill="#A8B99D"/>
      <rect x="41" y="194" width="7" height="16" rx="3.5" fill="#8E6C50"/>
      <path d="M52 202 V178 H80 V154 H108 V130 H136 V106 H164 V82 H192 V202 Z" fill="#E2C6A2" stroke="${ink}" stroke-opacity=".28" stroke-width="3" stroke-linejoin="round"/>
      <g fill="${accent}">
        <rect x="52" y="174" width="28" height="7" rx="3.5"/>
        <rect x="80" y="150" width="28" height="7" rx="3.5"/>
        <rect x="108" y="126" width="28" height="7" rx="3.5"/>
        <rect x="136" y="102" width="28" height="7" rx="3.5"/>
        <rect x="164" y="78" width="28" height="7" rx="3.5"/>
      </g>
      <path d="M178 78 V34" stroke="#8E6C50" stroke-width="5" stroke-linecap="round"/>
      <path d="M182 36 L212 46 L182 56 Z" fill="#D8A68B"/>
      <path d="M64 52 L67 61 L76 64 L67 67 L64 76 L61 67 L52 64 L61 61 Z" fill="#E3C98F" opacity=".85"/>
      <circle cx="210" cy="140" r="2.5" fill="#E3C98F" opacity=".7"/>
    `,
    furn_desk: `
      <ellipse cx="128" cy="207" rx="56" ry="11" fill="${ink}" opacity=".12"/>
      <rect x="58" y="150" width="14" height="54" rx="6" fill="#8E6C50" stroke="${ink}" stroke-opacity=".28" stroke-width="3" stroke-linejoin="round"/>
      <rect x="184" y="150" width="14" height="54" rx="6" fill="#8E6C50" stroke="${ink}" stroke-opacity=".28" stroke-width="3" stroke-linejoin="round"/>
      <rect x="72" y="120" width="112" height="34" rx="8" fill="#C89B72" stroke="${ink}" stroke-opacity=".3" stroke-width="3.5" stroke-linejoin="round"/>
      <circle cx="128" cy="137" r="5.5" fill="#E3C98F" stroke="${ink}" stroke-opacity=".3" stroke-width="2.5"/>
      <rect x="44" y="100" width="168" height="20" rx="9" fill="${accent}" stroke="${ink}" stroke-opacity=".35" stroke-width="4" stroke-linejoin="round"/>
      <path d="M96 100 Q112 92 128 98 L128 80 Q112 74 96 82 Z" fill="#FBF5EA" stroke="${ink}" stroke-opacity=".35" stroke-width="3" stroke-linejoin="round"/>
      <path d="M160 100 Q144 92 128 98 L128 80 Q144 74 160 82 Z" fill="#F3E3CF" stroke="${ink}" stroke-opacity=".35" stroke-width="3" stroke-linejoin="round"/>
      <path d="M104 88 Q114 83 122 86" stroke="#C9B9A4" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M134 86 Q142 83 152 88" stroke="#C9B9A4" stroke-width="3" fill="none" stroke-linecap="round"/>
    `,
    furn_chair: `
      <ellipse cx="128" cy="207" rx="52" ry="11" fill="${ink}" opacity=".12"/>
      <rect x="98" y="150" width="11" height="48" rx="5" fill="#7A5A42" stroke="${ink}" stroke-opacity=".28" stroke-width="3" stroke-linejoin="round"/>
      <rect x="147" y="150" width="11" height="48" rx="5" fill="#7A5A42" stroke="${ink}" stroke-opacity=".28" stroke-width="3" stroke-linejoin="round"/>
      <rect x="90" y="52" width="76" height="86" rx="20" fill="${accent}" stroke="${ink}" stroke-opacity=".35" stroke-width="4" stroke-linejoin="round"/>
      <circle cx="116" cy="84" r="4" fill="#FBEFE2" opacity=".9"/>
      <circle cx="140" cy="84" r="4" fill="#FBEFE2" opacity=".9"/>
      <path d="M100 108 Q128 118 156 108" stroke="${ink}" stroke-opacity=".22" stroke-width="3.5" fill="none" stroke-linecap="round"/>
      <rect x="74" y="130" width="108" height="32" rx="15" fill="#E7BC98" stroke="${ink}" stroke-opacity=".35" stroke-width="4" stroke-linejoin="round"/>
      <rect x="82" y="158" width="13" height="46" rx="6" fill="#8E6C50" stroke="${ink}" stroke-opacity=".28" stroke-width="3" stroke-linejoin="round"/>
      <rect x="161" y="158" width="13" height="46" rx="6" fill="#8E6C50" stroke="${ink}" stroke-opacity=".28" stroke-width="3" stroke-linejoin="round"/>
    `,
    furn_bed: `
      <ellipse cx="128" cy="206" rx="64" ry="11" fill="${ink}" opacity=".12"/>
      <rect x="48" y="58" width="30" height="118" rx="12" fill="#C89B72" stroke="${ink}" stroke-opacity=".35" stroke-width="4" stroke-linejoin="round"/>
      <rect x="188" y="104" width="24" height="72" rx="10" fill="#C89B72" stroke="${ink}" stroke-opacity=".35" stroke-width="4" stroke-linejoin="round"/>
      <rect x="56" y="176" width="13" height="24" rx="5" fill="#8E6C50" stroke="${ink}" stroke-opacity=".28" stroke-width="3" stroke-linejoin="round"/>
      <rect x="191" y="176" width="13" height="24" rx="5" fill="#8E6C50" stroke="${ink}" stroke-opacity=".28" stroke-width="3" stroke-linejoin="round"/>
      <rect x="60" y="148" width="140" height="28" rx="9" fill="#B9896A" stroke="${ink}" stroke-opacity=".3" stroke-width="3.5" stroke-linejoin="round"/>
      <rect x="66" y="122" width="128" height="30" rx="12" fill="#F6EDDD" stroke="${ink}" stroke-opacity=".3" stroke-width="3.5" stroke-linejoin="round"/>
      <g transform="rotate(-4 97 113)">
        <rect x="74" y="100" width="46" height="26" rx="12" fill="#FBF5EA" stroke="${ink}" stroke-opacity=".3" stroke-width="3.5" stroke-linejoin="round"/>
      </g>
      <rect x="112" y="112" width="76" height="42" rx="10" fill="${accent}" stroke="${ink}" stroke-opacity=".3" stroke-width="3.5" stroke-linejoin="round"/>
      <rect x="112" y="112" width="76" height="13" rx="6.5" fill="#C6D3CB" stroke="${ink}" stroke-opacity=".22" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M128 134 H172" stroke="#F6EDDD" stroke-opacity=".55" stroke-width="4" stroke-linecap="round"/>
    `,
    furn_window: `
      <ellipse cx="128" cy="207" rx="58" ry="11" fill="${ink}" opacity=".12"/>
      <rect x="64" y="44" width="128" height="146" rx="14" fill="${accent}" stroke="${ink}" stroke-opacity=".35" stroke-width="4.5" stroke-linejoin="round"/>
      <rect x="76" y="56" width="104" height="122" rx="6" fill="#FBEED2"/>
      <circle cx="102" cy="78" r="13" fill="#FFF3CF" opacity=".75"/>
      <rect x="124" y="56" width="8" height="122" fill="${accent}"/>
      <rect x="76" y="96" width="104" height="8" fill="${accent}"/>
      <rect x="76" y="136" width="104" height="8" fill="${accent}"/>
      <rect x="52" y="190" width="152" height="13" rx="6.5" fill="#B9896A" stroke="${ink}" stroke-opacity=".3" stroke-width="3.5" stroke-linejoin="round"/>
      <rect x="158" y="176" width="22" height="14" rx="4" fill="#D8A68B" stroke="${ink}" stroke-opacity=".3" stroke-width="3" stroke-linejoin="round"/>
      <ellipse cx="169" cy="166" rx="12" ry="8" fill="#A8B99D" stroke="${ink}" stroke-opacity=".28" stroke-width="2.5"/>
      <ellipse cx="160" cy="170" rx="7" ry="5" fill="#8FA889"/>
      <path d="M206 60 L209 69 L218 72 L209 75 L206 84 L203 75 L194 72 L203 69 Z" fill="#E3C98F" opacity=".85"/>
      <circle cx="52" cy="96" r="3" fill="#E3C98F" opacity=".7"/>
    `,
    furn_vase: `
      <ellipse cx="128" cy="205" rx="48" ry="11" fill="${ink}" opacity=".12"/>
      <path d="M124 62 Q114 42 98 32" stroke="#6C7864" stroke-width="5" fill="none" stroke-linecap="round"/>
      <path d="M132 62 Q142 38 158 30" stroke="#6C7864" stroke-width="5" fill="none" stroke-linecap="round"/>
      <ellipse cx="110" cy="46" rx="9" ry="5.5" transform="rotate(-34 110 46)" fill="#8FA889"/>
      <circle cx="96" cy="28" r="8" fill="#D98E8E" stroke="${ink}" stroke-opacity=".25" stroke-width="2.5"/>
      <circle cx="96" cy="28" r="3" fill="#E3C98F"/>
      <circle cx="160" cy="26" r="6.5" fill="#E8B4C8" stroke="${ink}" stroke-opacity=".25" stroke-width="2.5"/>
      <circle cx="160" cy="26" r="2.5" fill="#E3C98F"/>
      <path d="M110 64 Q106 90 98 106 Q74 130 80 160 Q86 192 128 198 Q170 192 176 160 Q182 130 158 106 Q150 90 146 64 Z" fill="${accent}" stroke="${ink}" stroke-opacity=".35" stroke-width="4" stroke-linejoin="round"/>
      <ellipse cx="128" cy="64" rx="19" ry="6.5" fill="#C6D3CB" stroke="${ink}" stroke-opacity=".3" stroke-width="3"/>
      <path d="M102 122 Q94 142 100 164" stroke="#F6EDDD" stroke-opacity=".7" stroke-width="5" fill="none" stroke-linecap="round"/>
      <path d="M112 178 Q128 186 144 178" stroke="#8FA889" stroke-opacity=".6" stroke-width="4" fill="none" stroke-linecap="round"/>
    `,
    furn_books: `
      <ellipse cx="128" cy="204" rx="58" ry="11" fill="${ink}" opacity=".12"/>
      <rect x="182" y="179" width="14" height="18" rx="5" fill="#F6EDDD" stroke="${ink}" stroke-opacity=".25" stroke-width="2.5"/>
      <rect x="62" y="176" width="124" height="24" rx="9" fill="#8E9CC4" stroke="${ink}" stroke-opacity=".3" stroke-width="3.5" stroke-linejoin="round"/>
      <rect x="74" y="182" width="7" height="12" rx="3" fill="#F6EDDD" opacity=".85"/>
      <rect x="174" y="155" width="14" height="18" rx="5" fill="#F6EDDD" stroke="${ink}" stroke-opacity=".25" stroke-width="2.5"/>
      <rect x="70" y="152" width="110" height="24" rx="9" fill="${accent}" stroke="${ink}" stroke-opacity=".3" stroke-width="3.5" stroke-linejoin="round"/>
      <rect x="82" y="158" width="7" height="12" rx="3" fill="#F6EDDD" opacity=".85"/>
      <rect x="166" y="131" width="14" height="18" rx="5" fill="#F6EDDD" stroke="${ink}" stroke-opacity=".25" stroke-width="2.5"/>
      <rect x="58" y="128" width="116" height="24" rx="9" fill="#A8B99D" stroke="${ink}" stroke-opacity=".3" stroke-width="3.5" stroke-linejoin="round"/>
      <rect x="70" y="134" width="7" height="12" rx="3" fill="#F6EDDD" opacity=".85"/>
      <g transform="rotate(-7 122 115)">
        <rect x="162" y="107" width="13" height="17" rx="5" fill="#F6EDDD" stroke="${ink}" stroke-opacity=".25" stroke-width="2.5"/>
        <rect x="72" y="104" width="96" height="22" rx="8" fill="#E3C98F" stroke="${ink}" stroke-opacity=".3" stroke-width="3.5" stroke-linejoin="round"/>
        <rect x="84" y="109" width="7" height="12" rx="3" fill="#F6EDDD" opacity=".85"/>
      </g>
      <path d="M196 96 L199 105 L208 108 L199 111 L196 120 L193 111 L184 108 L193 105 Z" fill="#E3C98F" opacity=".8"/>
    `,
  };

  const isCard = kind.startsWith("card_");
  const frame = isCard
    ? `
    <rect x="8" y="8" width="240" height="240" rx="44" fill="${bg}"/>
    <rect x="8" y="8" width="240" height="240" rx="44" fill="none" stroke="${accent}" stroke-opacity=".5" stroke-width="3.5"/>
    <rect x="22" y="22" width="212" height="212" rx="32" fill="none" stroke="${accent}" stroke-opacity=".32" stroke-width="2"/>
    <g fill="${accent}" opacity=".38">
      <path d="M44 37 L50 44 L44 51 L38 44 Z"/>
      <path d="M212 37 L218 44 L212 51 L206 44 Z"/>
      <path d="M44 205 L50 212 L44 219 L38 212 Z"/>
      <path d="M212 205 L218 212 L212 219 L206 212 Z"/>
    </g>
    <circle cx="128" cy="126" r="86" fill="${accent}" opacity=".14"/>
  `
    : `
    <rect x="8" y="8" width="240" height="240" rx="44" fill="${bg}"/>
    <rect x="8" y="8" width="240" height="240" rx="44" fill="none" stroke="${accent}" stroke-opacity=".35" stroke-width="3"/>
    <circle cx="128" cy="126" r="94" fill="${accent}" opacity=".16"/>
  `;

  return wrap(256, 256, `${frame}${motifs[kind]}`);
}

export const COLLECTIBLE_ART_KINDS: Record<string, IconKind> = {
  c_mug: "mug",
  c_lamp: "lamp",
  c_plant: "plant",
  c_telescope: "telescope",
  c_map: "map",
  c_brush: "brush",
  c_camera: "camera",
  c_ticket: "ticket",
  c_polaroid: "polaroid",
  c_envelope: "envelope",
  c_umbrella: "umbrella",
  c_photo_duo: "photoDuo",
  c_compass: "compass",
  c_monument: "monument",
  c_scroll: "scroll",
  c_cabin: "cabin",
  c_bird_sparrow: "sparrow",
  c_bird_swallow: "swallow",
  c_bird_owl: "owl",
  c_bird_robin: "robin",
  c_flower_tulip: "tulip",
  c_flower_sunflower: "sunflower",
  c_flower_sakura: "sakura",
  c_flower_lavender: "lavender",
  c_star_moon: "moon",
  c_star_comet: "comet",
  c_star_meteor: "meteor",
  c_star_planet: "planet",
  c_card_focus: "card_focus",
  c_card_diligence: "card_diligence",
  c_card_inspiration: "card_inspiration",
  c_card_perseverance: "card_perseverance",
  c_furn_desk: "furn_desk",
  c_furn_chair: "furn_chair",
  c_furn_chair2: "furn_chair",
  c_furn_chair3: "furn_chair",
  c_furn_table: "furn_desk",
  c_furn_bed: "furn_bed",
  c_furn_window: "furn_window",
  c_furn_vase: "furn_vase",
  c_furn_books: "furn_books",
};

/* ----------------------------- Project covers ---------------------------- */

export type CoverKey = "hill" | "sea" | "forest" | "city" | "desert" | "night";

function projectCover(key: CoverKey): string {
  const scenes: Record<CoverKey, string> = {
    hill: `<rect width="400" height="240" fill="#DCE6D6"/><circle cx="318" cy="58" r="30" fill="#F1DDB5"/><path d="M0 200 Q110 110 200 180 Q300 120 400 190 V240 H0Z" fill="#A8B99D"/><path d="M0 222 Q140 170 260 214 Q340 190 400 214 V240 H0Z" fill="#6C7864"/><path d="M200 131 V108" stroke="#6C7864" stroke-width="5"/><path d="M200 108 L226 118 L200 128Z" fill="#D8A68B"/>`,
    sea: `<rect width="400" height="240" fill="#DCE5E8"/><circle cx="96" cy="64" r="26" fill="#F3E3CF"/><rect y="138" width="400" height="102" fill="#9FB6BC"/><path d="M0 160 Q50 148 100 160 T200 160 T300 160 T400 160" stroke="#F4EFE6" stroke-width="5" fill="none"/><path d="M250 84 L304 120 H196Z" fill="#D8A68B"/><rect x="244" y="60" width="8" height="38" fill="#8E6C50"/><path d="M252 62 L286 86 H252Z" fill="#F5EBDD"/>`,
    forest: `<rect width="400" height="240" fill="#E7E3D2"/><g fill="#8FA58A"><path d="M70 190 L104 80 L138 190Z"/><path d="M120 190 L150 100 L180 190Z"/><path d="M260 190 L300 64 L340 190Z"/></g><g fill="#6C7864"><path d="M40 196 L70 112 L100 196Z"/><path d="M300 196 L334 100 L368 196Z"/></g><rect y="196" width="400" height="44" fill="#A8B99D"/>`,
    city: `<rect width="400" height="240" fill="#E9DCC8"/><circle cx="82" cy="58" r="24" fill="#E3C98F"/><g fill="#B5A48F"><rect x="40" y="110" width="64" height="130"/><rect x="122" y="80" width="56" height="160"/><rect x="200" y="128" width="70" height="112"/><rect x="290" y="96" width="66" height="144"/></g><g fill="#F6ECDA"><rect x="52" y="126" width="14" height="16"/><rect x="78" y="126" width="14" height="16"/><rect x="52" y="158" width="14" height="16"/><rect x="78" y="158" width="14" height="16"/><rect x="136" y="98" width="12" height="14"/><rect x="154" y="98" width="12" height="14"/><rect x="136" y="128" width="12" height="14"/><rect x="154" y="128" width="12" height="14"/><rect x="304" y="112" width="14" height="16"/><rect x="326" y="112" width="14" height="16"/><rect x="304" y="146" width="14" height="16"/><rect x="326" y="146" width="14" height="16"/></g>`,
    desert: `<rect width="400" height="240" fill="#F3E1C4"/><circle cx="300" cy="64" r="34" fill="#E8B58C"/><path d="M0 178 Q110 120 220 172 Q320 132 400 168 V240 H0Z" fill="#D8A68B"/><path d="M0 218 Q150 160 400 210 V240 H0Z" fill="#C08C6B"/><path d="M86 190 V150 M86 164 L74 154 M86 172 L98 160" stroke="#6C7864" stroke-width="7" stroke-linecap="round" fill="none"/>`,
    night: `<rect width="400" height="240" fill="#6F7C92"/><rect y="160" width="400" height="80" fill="#566178"/><circle cx="310" cy="64" r="26" fill="#F3E6C8"/><circle cx="300" cy="56" r="24" fill="#6F7C92"/><g fill="#F3E6C8"><circle cx="64" cy="52" r="3"/><circle cx="122" cy="86" r="2.5"/><circle cx="180" cy="40" r="3"/><circle cx="238" cy="96" r="2"/><circle cx="356" cy="110" r="3"/><circle cx="38" cy="118" r="2"/></g><path d="M0 190 Q110 150 210 190 Q300 158 400 184 V240 H0Z" fill="#3F4B60"/>`,
  };
  return wrap(400, 240, scenes[key]);
}

/* -------------------------------- Registry -------------------------------- */

const registry: Record<string, string> = {
  "room.bg": "/ui/room/room-bg.webp",
  "room.bg.legacy": roomBackground(),
  "furniture.desk": deskArt(),
  "furniture.bookshelf": bookshelfArt(),
  "furniture.showcase": showcaseArt(),
  "furniture.cameraWall": cameraWallArt(),
  "furniture.mirrorWall": mirrorWallArt(),
  "furniture.door": doorArt(),
  "furniture.plant": plantDecorArt(),
  "furniture.notebook": notebookArt(),
  "furniture.photoWall": photoWallArt(),
  "furniture.character": characterArt(),
  "icon.birds": iconBirdsArt(),
  "icon.flowers": iconFlowersArt(),
  "icon.stars": iconStarsArt(),
  "icon.cards": iconCardsArt(),
};

for (const [key, kind] of Object.entries(COLLECTIBLE_ART_KINDS)) {
  const accentMap: Record<string, string> = {
    c_mug: "#D8A68B",
    c_lamp: "#D9B25F",
    c_plant: "#A8B99D",
    c_telescope: "#8C9BB5",
    c_map: "#D8A68B",
    c_brush: "#C98F86",
    c_camera: "#B5A48F",
    c_ticket: "#D99C8E",
    c_polaroid: "#9FB3A8",
    c_envelope: "#D8A68B",
    c_umbrella: "#8FA7B8",
    c_photo_duo: "#CBA6B8",
    c_compass: "#C9A66B",
    c_monument: "#A9A49A",
    c_scroll: "#8E9CC4",
    c_cabin: "#A3B58C",
    c_bird_sparrow: "#A89987",
    c_bird_swallow: "#5B7BA6",
    c_bird_owl: "#8C6B4F",
    c_bird_robin: "#C97B5A",
    c_flower_tulip: "#D98E8E",
    c_flower_sunflower: "#E3B23C",
    c_flower_sakura: "#E8B4C8",
    c_flower_lavender: "#9B8EC4",
    c_star_moon: "#E8DCC0",
    c_star_comet: "#8FB6C9",
    c_star_meteor: "#D9A66A",
    c_star_planet: "#C98F6B",
    c_card_focus: "#7E9BBF",
    c_card_diligence: "#D9B25F",
    c_card_inspiration: "#E3A66A",
    c_card_perseverance: "#A8B99D",
    c_furn_desk: "#B07E4F",
    c_furn_chair: "#C98F6B",
    c_furn_chair2: "#B98A63",
    c_furn_chair3: "#A97B55",
    c_furn_table: "#B88C5E",
    c_furn_bed: "#9FB3A8",
    c_furn_window: "#8FA7B8",
    c_furn_vase: "#A8B99D",
    c_furn_books: "#D8A68B",
  };
  registry[`collectible.${key}`] = collectibleSvg(kind, accentMap[key] ?? "#D8A68B");
}

/**
 * 收集品插画（webp，线上美术资源）：覆盖上面的默认 SVG 占位图。
 * 与线上构建中的 `__flowerCollectibleArt` 映射保持一致；未列出的 ID 仍走默认 SVG。
 */
const COLLECTIBLE_ILLUSTRATIONS: Record<string, string> = {
  c_flower_tulip: "/ui/collectibles/flowers/tulip.webp",
  c_flower_lavender: "/ui/collectibles/flowers/lavender.webp",
  c_flower_sunflower: "/ui/collectibles/flowers/sunflower.webp",
  c_flower_sakura: "/ui/collectibles/flowers/sakura.webp",
  c_star_moon: "/ui/collectibles/planets/moon.webp",
  c_star_comet: "/ui/collectibles/planets/comet.webp",
  c_star_meteor: "/ui/collectibles/planets/meteor.webp",
  c_star_planet: "/ui/collectibles/planets/planet.webp",
  c_mug: "/ui/collectibles/ordinary/mug.webp",
  c_lamp: "/ui/collectibles/ordinary/lamp.webp",
  c_plant: "/ui/collectibles/ordinary/plant.webp",
  c_telescope: "/ui/collectibles/ordinary/telescope.webp",
  c_map: "/ui/collectibles/ordinary/map.webp",
  c_brush: "/ui/collectibles/ordinary/brush.webp",
  c_camera: "/ui/collectibles/ordinary/camera.webp",
  c_ticket: "/ui/collectibles/ordinary/ticket.webp",
  c_envelope: "/ui/collectibles/ordinary/envelope.webp",
  c_umbrella: "/ui/collectibles/ordinary/umbrella.webp",
  c_compass: "/ui/collectibles/ordinary/compass.webp",
  c_scroll: "/ui/collectibles/ordinary/scroll.webp",
  c_monument: "/ui/collectibles/ordinary/monument.webp",
  c_cabin: "/ui/collectibles/ordinary/cabin.webp",
  c_bird_sparrow: "/ui/collectibles/birds/sparrow.webp",
  c_bird_swallow: "/ui/collectibles/birds/swallow.webp",
  c_bird_owl: "/ui/collectibles/birds/owl.webp",
  c_bird_robin: "/ui/collectibles/birds/robin.webp",
  c_card_focus: "/ui/collectibles/cards/focus.webp",
  c_card_diligence: "/ui/collectibles/cards/diligence.webp",
  c_card_inspiration: "/ui/collectibles/cards/inspiration.webp",
  c_card_perseverance: "/ui/collectibles/cards/perseverance.webp",
  // 房间家具（用户提供的手绘家具图，裁切透明背景后放在 /ui/room/furniture）
  c_furn_chair: "/ui/room/furniture/chair1.webp",
  c_furn_chair2: "/ui/room/furniture/chair2.webp",
  c_furn_chair3: "/ui/room/furniture/chair3.webp",
  c_furn_table: "/ui/room/furniture/table.webp",
};

for (const [key, src] of Object.entries(COLLECTIBLE_ILLUSTRATIONS)) {
  registry[`collectible.${key}`] = src;
}

export const COVER_KEYS: CoverKey[] = ["hill", "sea", "forest", "city", "desert", "night"];
export const COVER_LABELS: Record<CoverKey, string> = {
  hill: "山丘",
  sea: "海边",
  forest: "森林",
  city: "城市",
  desert: "沙漠",
  night: "星夜",
};

export function getArtwork(key: string, fallback?: string): string {
  return registry[key] ?? fallback ?? registry["collectible.c_mug"];
}

export function getProjectCover(key: string): string {
  const normalized = (COVER_KEYS as string[]).includes(key) ? (key as CoverKey) : "hill";
  return projectCover(normalized);
}

export function getCollectibleArt(templateId: string): string {
  return getArtwork(`collectible.${templateId}`);
}
