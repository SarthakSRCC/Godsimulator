import { drawExpedition } from "./expedition-sprites";
import {
  bodies,
  climateAt,
} from "../../../../../packages/sim/src/experiment-rules";
import { useEffect, useRef } from "react";
import {
  columns,
  rows,
  seats,
  noise,
  type EmpireWorld,
} from "../../../../../packages/sim/src/empires";

const cell = 28,
  width = columns * cell,
  height = rows * cell;
const banners = ["#327366", "#ae543d"] as const;
const pos = (i: number) => ({
  x: (i % columns) * cell,
  y: Math.floor(i / columns) * cell,
});

function paintAtlas(
  ctx: CanvasRenderingContext2D,
  w: EmpireWorld,
  borders: boolean,
) {
  const rect = (x: number, y: number, a: number, b: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, a, b);
  };
  const climate = climateAt(w.rules, w.tick);
  for (const [i, d] of w.districts.entries()) {
    const { x, y } = pos(i),
      n = noise(w.seed, i, 13);
    if (d.height <= 0) {
      rect(
        x,
        y,
        cell,
        cell,
        d.height > -0.17 ? "#6ca9a3" : d.height > -0.4 ? "#528e93" : "#427a84",
      );
      if (n > 0.47) rect(x + 4 + n * 9, y + 9, 7 + n * 5, 1, "#83b9b4");
      continue;
    }
    const shore = d.height < 0.105,
      forest = d.fertility > 0.7,
      hill = d.height > 0.67;
    const hue = shore ? 47 : hill ? 78 : forest ? 92 : 73;
    rect(
      x,
      y,
      cell,
      cell,
      `hsl(${hue} ${shore ? 46 : 26}% ${(shore ? 70 : hill ? 46 : forest ? 53 : 62) + n * 6}%)`,
    );
    const tint = {
      Temperate: "",
      Snow: "rgba(227,243,245,.78)",
      Scorching: "rgba(213,152,73,.64)",
      Infernal: "rgba(154,67,58,.71)",
      Crystal: "rgba(167,126,207,.57)",
    }[climate];
    if (tint) rect(x, y, cell, cell, tint);
    if (climate === "Crystal" && n > 0.5) {
      rect(x + 5, y + 9, 4, 7, "#947cb5");
      rect(x + 6, y + 6, 2, 6, "#dbc6f0");
    }
    if (borders && d.owner !== null)
      rect(
        x,
        y,
        cell,
        cell,
        d.owner === 0 ? "rgba(29,101,92,.29)" : "rgba(196,83,46,.28)",
      );
    for (let j = 0; j < 4; j++) {
      const a = x + 2 + noise(i, j, 9) * 21,
        b = y + 3 + noise(i, j, 2) * 21;
      rect(a, b, 3, 1, "rgba(255,247,173,.46)");
      rect(a + 1, b - 2, 1, 2, "rgba(79,94,51,.28)");
    }
    if (d.owner !== null) {
      for (const [delta, dx, dy, rw, rh] of [
        [-columns, 0, 0, cell, 1.8],
        [columns, 0, cell - 2, cell, 1.8],
        [-1, 0, 0, 1.8, cell],
        [1, cell - 2, 0, 1.8, cell],
      ] as const) {
        if (borders && w.districts[i + delta]?.owner !== d.owner)
          rect(x + dx, y + dy, rw, rh, banners[d.owner]);
      }
    }
    const capital = seats.some((s) => s === i);
    if (capital || (d.owner !== null && n > 0.63)) {
      const owner = d.owner;
      if (owner === null) continue;
      if (capital) {
        rect(x + 1, y + 19, 27, 6, "#687552");
        rect(x + 3, y + 8, 22, 13, "#d2bf93");
        rect(x + 5, y + 13, 4, 8, "#645d48");
        for (const offset of [1, 19]) {
          rect(x + offset, y + 5, 8, 16, "#efe0b5");
          rect(x + offset - 1, y + 3, 10, 5, banners[owner]);
        }
        rect(x + 13, y - 5, 1.5, 15, "#614d37");
        rect(x + 15, y - 5, 9, 5, banners[owner]);
      } else {
        rect(x + 9, y + 15, 14, 6, "#707751");
        rect(x + 7, y + 12, 14, 8, "#e2d2a8");
        rect(x + 5, y + 10, 18, 4, banners[owner]);
        rect(x + 8, y + 7, 12, 4, banners[owner]);
        rect(x + 13, y + 15, 3, 5, "#655945");
      }
    } else if (d.owner !== null && d.fertility > 0.65) {
      rect(x + 5, y + 6, 18, 16, "#a08e54");
      for (let k = 0; k < 4; k++)
        rect(
          x + 7 + 4 * k,
          y + 7,
          2,
          13,
          w.tick < w.droughtUntil ? "#c2a063" : "#d8c474",
        );
    } else if (forest && !shore) {
      for (let j = 0; j < 2; j++) {
        const a = x + 5 + noise(i, j, 6) * 13,
          b = y + 9 + noise(i, j, 5) * 11;
        rect(a + 2, b + 4, 7, 2, "#79854f");
        rect(a, b, 2, 6, "#755e42");
        rect(a - 4, b - 4, 10, 6, "#3d6951");
        rect(a - 2, b - 8, 6, 7, "#58805a");
        rect(a, b - 10, 3, 5, "#799060");
      }
    } else if (hill) {
      rect(x + 8, y + 12, 14, 8, "#848675");
      rect(x + 11, y + 8, 9, 7, "#b2b09a");
      rect(x + 13, y + 6, 5, 3, "#d2ccb4");
    }
  }
  if (!w.open) {
    ctx.strokeStyle = "#fff0be";
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(width / 2, cell * 4);
    ctx.lineTo(width / 2, cell * 13);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.font = "bold 13px Georgia";
  ctx.textAlign = "center";
  for (const id of [0, 1] as const) {
    const { x, y } = pos(seats[id]);
    const label = w.rules.factions[id].name;
    const length = ctx.measureText(label).width + 16;
    rect(x + 14 - length / 2, y + 30, length, 19, "#263f3c");
    ctx.fillStyle = "#fff4d2";
    ctx.fillText(label, x + 14, y + 44);
  }
}

export function EmpireMap({
  world,
  borders,
  selected,
  onSelect,
  playing,
}: {
  world: EmpireWorld;
  borders: boolean;
  selected: number;
  onSelect: (i: number) => void;
  playing: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const clock = useRef(0);
  useEffect(() => {
    const screen = canvas.current;
    if (!screen) return;
    const ctx = screen.getContext("2d");
    if (!ctx || !ctx.save) return;
    const layer = document.createElement("canvas");
    layer.width = width;
    layer.height = height;
    const base = layer.getContext("2d");
    if (!base) return;
    paintAtlas(base, world, borders);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0,
      last = performance.now();
    const arrived = performance.now();
    function draw(now: number) {
      if (!ctx || !screen) return;
      if (playing && !motion.matches)
        clock.current += Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.setTransform(
        screen.width / width,
        0,
        0,
        screen.height / height,
        0,
        0,
      );
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(layer, 0, 0);
      for (const [i, d] of world.districts.entries()) {
        if (d.height < 0 && i % 5 === 0) {
          const { x, y } = pos(i);
          const phase = clock.current * 0.8 + i;
          ctx.fillStyle =
            "rgba(201,235,221," + (0.16 + 0.12 * Math.sin(phase)) + ")";
          ctx.fillRect(
            x + 9 + Math.sin(phase) * 4,
            y + 17,
            6 + 2 * Math.sin(phase),
            1,
          );
        }
      }
      const t =
        playing && !motion.matches ? Math.min(1, (now - arrived) / 150) : 1;
      for (const p of world.lives.living) {
        const start = pos(p.origin),
          end = pos(p.site);
        const x = start.x + (end.x - start.x) * t,
          y = start.y + (end.y - start.y) * t;
        const scale =
          world.rules.factions[p.realm].trait === "Giant" ? 1.5 : 0.85;
        const phase = clock.current * 3 + p.id;
        const a = x + 4 + ((p.id * 17) % 21),
          b =
            y +
            7 +
            ((p.id * 11) % 17) +
            (p.activity === "Rest" ? 0 : Math.sin(phase));
        ctx.fillStyle = "#43513d";
        ctx.fillRect(a, b + 1, 4, 1);
        ctx.fillStyle = banners[p.realm];
        ctx.fillRect(a, b - 4 * scale, 3 * scale, 5 * scale);
        ctx.fillStyle = "#eed2a2";
        ctx.fillRect(a, b - 6 * scale, 3 * scale, 2 * scale);
        ctx.fillStyle = "#3e4c3e";
        ctx.fillRect(a + (Math.sin(phase * 7) > 0 ? 0 : 2), b, 1, 2);
      }
      if (world.expeditions)
        for (const id of [0, 1] as const) {
          const party = world.expeditions[id];
          if (!party.hp) continue;
          const f = world.rules.factions[id],
            body = bodies[f.species];
          const t =
            playing && !motion.matches ? Math.min(1, (now - arrived) / 90) : 1;
          const a = pos(party.origin),
            b = pos(party.site),
            x = a.x + (b.x - a.x) * t + cell / 2,
            y = a.y + (b.y - a.y) * t + cell / 2;
          const size = Math.min(
            15,
            4 + body.health * 0.05 + (f.trait === "Giant" ? 3 : 0),
          );
          ctx.fillStyle = "rgba(28,40,37,.4)";
          ctx.beginPath();
          ctx.ellipse(x + 2, y + 4, size * 1.2, size * 0.4, 0, 0, Math.PI * 2);
          ctx.fill();
          drawExpedition(
            ctx,
            f.species,
            banners[id],
            x,
            y,
            size,
            id === 0 ? 1 : -1,
            clock.current * 4,
          );
          ctx.fillStyle = "#263c38";
          const cap = party.headcount * body.health;
          ctx.fillRect(x - size, y - size * 2.2, size * 2, 2);
          ctx.fillStyle = "#edd99d";
          ctx.fillRect(
            x - size,
            y - size * 2.2,
            size * 2 * (party.hp / cap),
            2,
          );
        }
      if (world.incidentSite !== null) {
        const { x, y } = pos(world.incidentSite);
        const px = x + cell / 2,
          py = y + cell / 2;
        ctx.fillStyle = "rgba(71,29,46,.35)";
        ctx.beginPath();
        ctx.arc(px, py, cell * 0.8, 0, 2 * Math.PI);
        ctx.fill();
        ctx.strokeStyle = "#ffd986";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.font = "bold 12px Georgia";
        ctx.textAlign = "center";
        ctx.fillStyle = "#fff7dc";
        ctx.fillText(world.rules.incident, px, py + 3);
      }
      const { x, y } = pos(selected);
      ctx.strokeStyle = "#fff4c4";
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x + 2, y + 2, cell - 4, cell - 4);
      if (playing && !motion.matches) raf = requestAnimationFrame(draw);
    }
    const redraw = () => {
      cancelAnimationFrame(raf);
      draw(performance.now());
    };
    const resize = () => {
      const scale = Math.min(devicePixelRatio, 2);
      screen.width = Math.max(1, Math.round(screen.clientWidth * scale));
      screen.height = Math.max(1, Math.round(screen.clientHeight * scale));
      redraw();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(screen);
    resize();
    motion.addEventListener("change", redraw);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
      motion.removeEventListener("change", redraw);
    };
  }, [world, borders, selected, playing]);
  return (
    <canvas
      ref={canvas}
      className="empire-atlas"
      aria-label="Twin Crowns island map. Use arrow keys to inspect districts."
      tabIndex={0}
      onKeyDown={(e) => {
        const x = selected % columns,
          y = Math.floor(selected / columns);
        const key = e.key;
        if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(key))
          return;
        e.preventDefault();
        onSelect(
          Math.max(
            0,
            Math.min(
              columns - 1,
              x + Number(key === "ArrowRight") - Number(key === "ArrowLeft"),
            ),
          ) +
            columns *
              Math.max(
                0,
                Math.min(
                  rows - 1,
                  y + Number(key === "ArrowDown") - Number(key === "ArrowUp"),
                ),
              ),
        );
      }}
      onClick={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        onSelect(
          Math.min(
            columns - 1,
            Math.floor(((e.clientX - box.left) / box.width) * columns),
          ) +
            columns *
              Math.min(
                rows - 1,
                Math.floor(((e.clientY - box.top) / box.height) * rows),
              ),
        );
      }}
    />
  );
}
