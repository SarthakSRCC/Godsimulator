import {
  bodies,
  type Species,
} from "../../../../../packages/sim/src/experiment-rules";

// Silhouettes face right. Each row is one pixel high in the source sprite.
const silhouettes: Record<Species, string[]> = {
  Colossus: [
    "      hh   ",
    "    hhbbbh ",
    "   hbbb@bbh",
    "  hbbbbbbbb",
    " hbbbbbb   ",
    "hbbbbbbabb ",
    "bbbbbbbb   ",
    "  bbb bbb  ",
    "  aa   aa  ",
  ],
  Machine: [
    "      hh    ",
    "    hbbbh   ",
    "   bbb@@bh  ",
    "   aaabbbb  ",
    "bbbabbbaaah ",
    " bbbbbbb    ",
    "   abbab    ",
    "   aa bbb   ",
    "  hhh hhh   ",
  ],
  Crab: [
    "bb       bb",
    "bb h   h bb",
    " bb@hhh@bb ",
    "  bbbbbbb  ",
    " hbbbbbbbh ",
    "b bbbbbbb b",
    " b b   b b ",
    "b b     b b",
  ],
  Ape: [
    "    hhhh ",
    "   hbb@hh",
    "  bbbbhhh",
    " bbbbbb  ",
    "bhbbbbbb ",
    "bb bbb bb",
    "ba abb ba",
    "   a  a  ",
  ],
  Treant: [
    "   hh hh   ",
    " hhbbhbbhh ",
    "hbbbbb@bbbh",
    " hbbbbbbbh ",
    "    abab   ",
    " aaaabbba  ",
    "   abba aa ",
    "  aa  aa   ",
  ],
  Fowl: [
    "     aa  ",
    "    bb@bh",
    "h  bbbbb ",
    " bhbbbb  ",
    "  bbbb   ",
    "   a a   ",
    "  aa aa  ",
  ],
  Rabbit: [
    "    hb hb",
    "    hb hb",
    "   bbbb@b",
    " hbbbbbbb",
    "bbbbbbb  ",
    "  aa  aa ",
  ],
  Hound: [
    "      hh ",
    "     bb@b",
    "h    bbbbh",
    " hbbbbbb ",
    "  bbbbbb ",
    "  aa  aa ",
  ],
  Cat: [
    "     h h ",
    " hh  bb@b",
    " h   bbbb",
    " hbbbbbb ",
    "  bbbbbb ",
    "  aa  aa ",
  ],
  Visitor: [
    "   hhhh  ",
    "  hb@@bh ",
    "   bbbb  ",
    "    aa   ",
    "  abbba  ",
    " a bbb a ",
    "   a a   ",
  ],
  Demon: [
    "  h   h  ",
    "  bh hb  ",
    "  bbb@bb ",
    "   bbbb  ",
    "h abbb a ",
    " hhbbbb a",
    "   a aa  ",
  ],
  Frostling: [
    "   h  h  ",
    "  hhbhh  ",
    "  hbb@bh ",
    "   bbbb  ",
    " aabbb aa",
    "   bbb   ",
    "   a a   ",
  ],
  Druid: [
    "     hh  ",
    "    hhh  ",
    "  hhhhhhh",
    "   bb@b a",
    "   abba a",
    "  aabbaa ",
    "   a a  a",
  ],
  Human: [
    "   hhh   ",
    "   bb@b  ",
    "    bb   ",
    "   aaaa  ",
    "  abbaa  ",
    "   aaa   ",
    "   a a   ",
  ],
  Elf: [
    "   hh h  ",
    "   bb@b  ",
    "   hbbb  ",
    "    aaa h",
    "  abbaa h",
    "   aaa h ",
    "   a a   ",
  ],
  Undead: [
    "   hhhh ",
    "   b@b@ ",
    "    bbb ",
    "   abba ",
    "  a bb a",
    "    aa  ",
    "   a a  ",
  ],
};
const sprites = new Map<string, HTMLCanvasElement>();
export function drawExpedition(
  ctx: CanvasRenderingContext2D,
  species: Species,
  accent: string,
  x: number,
  y: number,
  size: number,
  direction: number,
  phase: number,
) {
  const key = species + accent;
  let sprite = sprites.get(key);
  if (!sprite) {
    const rows = silhouettes[species];
    sprite = document.createElement("canvas");
    sprite.width = Math.max(...rows.map((r) => r.length));
    sprite.height = rows.length;
    const ink = sprite.getContext("2d");
    if (!ink) return;
    const colours: Record<string, string> = {
      h: "#c9d1ac",
      b: bodies[species].colour,
      a: accent,
      "@": "#182e31",
    };
    for (const [iy, row] of rows.entries())
      for (const [ix, pixel] of [...row].entries()) {
        if (pixel === " ") continue;
        ink.fillStyle = colours[pixel]!;
        ink.fillRect(ix, iy, 1, 1);
      }
    sprites.set(key, sprite);
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(direction, 1);
  const bob = Math.sin(phase) * size * 0.06;
  ctx.drawImage(sprite, -size, -size * 1.85 + bob, size * 2, size * 1.85);
  ctx.restore();
}
