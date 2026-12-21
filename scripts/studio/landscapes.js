// Each cover is built on a 240 × 130 grid. All dimensions below are art pixels.
window.landscape = function landscape(k, phase) {
  const can = document.createElement("canvas"),
    w = 240,
    h = 130;
  can.width = w;
  can.height = h;
  const ctx = can.getContext("2d");
  let seed = 341 * k + 927;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const r = (x, y, b, d, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.floor(x), Math.floor(y), Math.round(b), Math.round(d));
  };
  function dot(x, y, a, c) {
    for (let t = -a; t <= a; t++) {
      const d = Math.round(Math.sqrt(a * a - t * t));
      r(x - d, y + t, d * 2 + 1, 1, c);
    }
  }
  function line(x1, y1, x2, y2, c) {
    const d = Math.hypot(x2 - x1, y2 - y1);
    for (let t = 0; t <= d; t += 0.65) r(x1 + ((x2 - x1) * t) / d, y1 + ((y2 - y1) * t) / d, 1, 1, c);
  }
  function blend(a, b, c) {
    let g = ctx.createLinearGradient(0, 0, 0, h * 0.84);
    g.addColorStop(0, a);
    g.addColorStop(0.64, b);
    g.addColorStop(1, c);
    r(0, 0, w, h, g);
  }
  function stars() {
    for (let j = 0; j < 125; j++) {
      let x = rand() * w,
        y = rand() * 93;
      if (phase === 2) continue;
      r(x, y, 1, 1, "#fff6d985");
      if (j % 18 === 1) {
        r(x - 1, y, 3, 1, "#fff9d6");
        r(x, y - 1, 1, 3, "#fff9d6");
      }
    }
  }
  function birds(x, y) {
    for (let i = 0; i < 4; i++) {
      let px = x + i * 8,
        py = y + [0, 3, -4, -1][i];
      r(px, py, 2, 1, "#252843");
      r(px + 2, py + 1, 2, 1, "#252843");
      r(px + 4, py, 1, 1, "#252843");
    }
  }
  function clouds(x, y, s, c, bright) {
    for (let i = 0; i < 14; i++) {
      let t = s * (0.25 + rand() * 0.65),
        xx = x + i * s * 0.72;
      dot(xx, y - t * 0.51, Math.round(t), bright);
      dot(xx, y - t * 0.45 + 2, Math.round(t), c);
    }
    r(x - 1, y, s * 10, s * 0.65, c);
    r(x - s * 2, y + 2, 14 * s, 2, bright);
  }
  function pine(x, y, H, c) {
    r(x - 1, y - H, H > 28 ? 2 : 1, H + 2, c);
    for (let j = 1; j <= H * 0.88; j++) {
      let b = Math.round(j * (0.09 + rand() * 0.104 + 0.037 * Math.sin(0.53 * j)));
      r(x - b, y - H + j, b * 2 + 1, 1, c);
    }
  }
  function ridge(y, p, a, c, t = 0) {
    let b = 0;
    for (let x = 0; x < w; x++) {
      b = (b + (rand() - 0.5) * 1.9) * 0.86;
      const Y =
        y + b + a * (Math.sin(x * 0.041 + p) + 0.5 * Math.sin(x * 0.063 - p * 4) + 0.26 * Math.cos(x * 0.17 + p));
      r(x, Y, 1, h, c);
      if (t > 0 && rand() < 0.52) pine(x, Y + 1, rand() * t + 2, c);
    }
  }
  function reflection(Y, c, glint, x) {
    r(0, Y, w, h, c);
    for (let j = 0; j < 470; j++) {
      let yy = Y + rand() * (h - Y);
      r(rand() * w, yy, rand() * 18, 1, "#0e132b45");
      if (j % 3 === 0) r(x + (rand() - 0.6) * (12 + (yy - Y) * 1.3), yy, rand() * 13, 1, glint);
    }
  }
  if (k === 0 || k === 1 || k === 5 || k === 7) {
    let [a, b, c, m, f, l, t] = [
      ["#294e5a", "#a7c7a2", "#f6df92", "#719580", "#43756a", "#244e49", "#132c32"],
      ["#26254e", "#c26172", "#f8a365", "#86445d", "#4b3454", "#35243e", "#1a192d"],
      [],
      [],
      [],
      ["#151638", "#4e4c92", "#c36d96", "#52396f", "#302956", "#282049", "#181635"],
      [],
      ["#24577d", "#80bdca", "#ffd9ab", "#438688", "#2d626b", "#244d56", "#173440"],
    ][k];
    if (phase === 1) {
      [a, b, c, m, f, l, t] =
        k === 0
          ? ["#091632", "#246184", "#7ab9b6", "#23637b", "#233e62", "#142946", "#091a2e"]
          : ["#0b1130", "#323d78", "#996da7", "#4c4578", "#312956", "#201b3f", "#11132b"];
    } else if (phase === 2) {
      [a, b, c, m, f, l, t] =
        k === 1
          ? ["#408dbc", "#f9d496", "#ffe2ab", "#a88c76", "#69555a", "#493846", "#213447"]
          : ["#427cc0", "#99dae8", "#fff5dc", "#87bcb9", "#458882", "#286875", "#153c48"];
    }
    blend(a, b, c);
    stars();
    const x = k === 1 ? 162 : k === 5 ? 61 : 154;
    if (phase === 1 || (k === 5 && phase === 0)) {
      // Draw the crescent in horizontal spans without masking the stars.
      const radius = k === 1 ? 13 : 17,
        cy = k === 1 ? 36 : 48;
      for (let y = -radius; y <= radius; y++) {
        const edge = Math.round(Math.sqrt(radius ** 2 - y ** 2));
        const inner = radius ** 2 - (y + 5) ** 2;
        const stop = inner > 0 ? Math.min(edge, 7 - Math.round(Math.sqrt(inner))) : edge;
        if (stop >= -edge) r(x - edge, cy + y, edge + stop + 1, 1, "#fff2c7");
      }
    } else dot(x, 48, 20, "#fff2b5");
    for (let i = 0; i < 28; i++) r(rand() * w, 24 + rand() * 44, rand() * 60 + 6, rand() * 2 + 1, "#fff3d330");
    ridge(65, 0.3, 11, m);
    ridge(78, 2.1, 10, f, 4);
    ridge(90, 4.6, 13, l, 9);
    if (k === 1 || k === 7)
      reflection(85, phase ? m : k === 1 ? "#884969" : "#327984", k === 1 ? "#ffad784e" : "#ffeba058", x);
    if (k === 0 || k === 5) ridge(113, -1.7, 13, t, 19);
    for (let j = 0; j < 18; j++) {
      let u = rand() * 40;
      pine(u, 132, rand() * 60 + 54 - u, t);
      pine(w - u, 135, rand() * 76 + 50 - u, t);
    }
    if (k === 0) birds(72, 40);
    if (k === 1) {
      for (let i = 0; i < 13; i++) r(i * 19, 113 - 9 * Math.cos(i * 0.68) + rand() * 3, 24, 44, t);
      // An open tent with a lantern.
      for (let i = 0; i < 41; i++) {
        r(71 - i * 0.73, 65 + i, 1.43 * i + 1, 1, "#f8bc58");
        r(71 + i * 0.69, 65 + i, 25 - i * 0.055, 1, "#db592a");
        if (i > 10) r(71 - (i - 10) * 0.47, 66 + i, (i - 10) * 0.95 + 1, 1, "#592039");
      }
      line(71, 61, 23, 110, "#271931");
      line(71, 61, 104, 109, "#331c30");
      r(77, 95, 5, 7, "#ffec87");
      r(77, 94, 5, 1, "#8e3c33");
      for (let j = 0; j < 22; j++) {
        let x = 117 + rand() * 32;
        r(x, 104 + rand() * 8, rand() * 6 + 2, 2, "#9b4c37");
      }
      let glow = ctx.createRadialGradient(131, 99, 1, 131, 99, 43);
      glow.addColorStop(0, "#ffb20bab");
      glow.addColorStop(1, "#f7330600");
      r(88, 56, 86, 86, glow);
      for (let d = 0; d < 18; d++) {
        const width = 10 - Math.round(d * 0.52);
        r(131 - width + 2 * Math.sin(d * 0.5), 105 - d, width * 2, 1, "#ff7313");
        if (d < 12) r(131 - width * 0.6, 105 - d, width * 1.12, 1, "#ffed68");
      }
    }
    if (k === 5) {
      // A platformer skyline with four masonry towers.
      r(98, 73, 71, 48, "#221b40");
      for (let [a, y, d] of [
        [96, 63, 16],
        [138, 37, 19],
        [157, 59, 17],
        [118, 46, 15],
      ]) {
        r(a, y, d, 101, "#1b1736");
        r(a, y, 3, 65, "#624172");
        for (let i = 0; i < 20; i++) {
          r(a - 2 + i * 0.33, y - i, d + 4 - i * 0.64, 1, "#bf456c");
          r(a - 2 + i * 0.33, y - i, 4, 1, "#ffa466");
        }
        for (let i = 0; i < 3; i++) {
          r(a + 4 + i * 4, y + 6, 2, 6, "#ffd46f");
          r(a + 6, y + 23, 3, 6, "#ffc359");
        }
        r(a + 5, y - 26, 1, 8, "#efd1a0");
        r(a + 5, y - 26, 10, 4, "#ed4668");
      }
      for (let i = 0; i < 6; i++) dot(86 + i * 19, 122, 19, t);
      for (let i = 0; i < 4; i++) {
        let x = 36 + i * 12;
        dot(x, 89 - 8 * Math.sin(i), 4, "#ffa228");
        r(x - 2, 86 - 8 * Math.sin(i), 2, 5, "#fff689");
      }
    }
    if (k === 7) {
      birds(137, 32);
      for (let i = 0; i < 138; i++) {
        let Y = 74 + 3 * Math.sin(i * 0.17) + 13 * Math.floor(i / 65) + rand() * 3;
        r(i, Y, 1, 66, "#30434f");
        r(i, Y, 1, 6, "#9db05c");
      }
      for (let i = 0; i < 46; i++) r(68 - i * 0.11, 37 + i, 10 + i * 0.22, 1, i % 20 < 11 ? "#ffefd1" : "#df4933");
      r(63, 35, 20, 3, t);
      r(67, 27, 12, 8, "#ffca65");
      r(65, 24, 16, 4, "#d7482d");
      r(70, 21, 6, 3, t);
    }
  } else if (k === 8) {
    if (phase === 1) {
      blend("#172350", "#414d83", "#ac8db7");
      stars();
    } else if (phase === 2) blend("#5e97ce", "#8de0e5", "#fff7cc");
    else blend("#8267a1", "#ffa78b", "#ffcf9c");
    dot(149, 41, 23, "#fff2be");
    for (let i = 0; i < 32; i++) r(rand() * w, rand() * 76, rand() * 45, 1, "#ffecbb5e");
    for (let i = 0; i < 58; i++) {
      let x = 9 + i * 0.84 + i * i * 0.017;
      r(106 - x, 32 + i, 2 * x, 1, i < 17 ? "#fcf1da" : "#495078");
      r(106 - x * 0.37 + Math.cos(i * 0.5) * 2, 32 + i, 1.37 * x, 1, i < 13 ? "#dfddee" : "#33365a");
    }
    ridge(84, 3.8, 8, "#533f67", 4);
    reflection(90, "#ac6376", "#ffce89", 142);
    birds(47, 30);
    for (let i = 0; i < 2; i++) {
      let x = 160 + i * 32;
      r(x, 60, 2, 43, "#361e37");
      r(x, 59, 2, 5, "#c64438");
    }
    r(153, 59, 47, 5, "#be3c31");
    r(151, 57, 51, 3, "#271b30");
    r(154, 70, 44, 3, "#b8363e");
    r(176, 63, 3, 9, "#36243a");
    ridge(121, 0.4, 8, "#272038", 4);
    for (let i = 0; i < 11; i++) {
      let x = rand() * 51;
      pine(x, 135, rand() * 69 + 31 - x, "#241f36");
    }
  } else if (k === 2) {
    if (phase === 1) {
      blend("#122044", "#403c7a", "#b985aa");
      stars();
      clouds(-20, 47, 10, "#505580", "#9684b0");
      clouds(139, 36, 13, "#635e94", "#bfbada");
      clouds(-40, 122, 22, "#363464", "#9389bb");
      clouds(125, 132, 19, "#41396c", "#ac91bb");
    } else {
      blend(phase === 2 ? "#5ea1d8" : "#426dbe", "#79cbe4", "#ffe2bd");
      clouds(-20, 47, 10, "#b2d4eb", "#fff0e4");
      clouds(139, 36, 13, "#c7e2f1", "#fff5dc");
      clouds(-40, 122, 22, "#95b8e4", "#fff4eb");
      clouds(125, 132, 19, "#9ab5d9", "#fff1d2");
    }
    for (let j = 0; j < 12; j++) r(rand() * w, rand() * 120, rand() * 51 + 5, 1, "#fff6dd7a");
  } else if (k === 3) {
    blend("#1c244b", "#5b5073", "#fa996e");
    stars();
    dot(165, 55, 23, "#ffdb93");
    for (let i = 0; i < 26; i++) {
      let y = rand() * 38 + 88;
      r(i * 10, y, 12, h, "#192339");
      for (let j = 0; j < 7; j++) r(i * 10 + rand() * 8, y + 5 + rand() * 26, 2, 2, "#ffc788");
    }
    for (let x = 5; x < 240; x += 4) r(x, 64 - 6 * Math.cos(x * 0.15), 2, 9 * Math.sin(x * 0.4) + 11, "#ffdfaa9a");
  } else {
    let palette = [
      "#bd7f41",
      "#417165",
      "#465985",
      "#94503d",
      "#636389",
      "#41607c",
      "#885b64",
      "#b3834d",
      "#325971",
    ][k % 9];
    blend("#1c2438", palette, palette);
    for (let i = 0; i < w; i += 12) r(i, 0, 1, h, "#fff3cd19");
    for (let i = 0; i < h; i += 12) r(0, i, w, 1, "#fff3cd19");
    for (let i = 0; i < 16; i++) {
      let x = 12 * Math.floor(rand() * 20),
        y = 12 * Math.floor(rand() * 10);
      r(x - 2, y, 5, 1, "#fff5dc66");
      r(x, y - 2, 1, 5, "#fff5dc66");
    }
  }
  return can.toDataURL();
}
window.windowLedge = function windowLedge(tabbyOnly = false, awake = false) {
  const canvas = document.createElement("canvas"),
    c = canvas.getContext("2d");
  canvas.width = 198;
  canvas.height = 114;
  function r(x, y, w, h, b) {
    c.fillStyle = b;
    c.fillRect(Math.round(x), Math.round(y), w, h);
  }
  const dark = "#171828",
    oak = "#593745",
    warm = "#da784c",
    shade = "#833f36",
    cream = "#ffdb9a",
    black = "#121323";
  r(0, 81, 198, 33, oak);
  r(0, 81, 198, 2, "#ee9463");
  r(0, 84, 198, 4, "#a35748");
  r(0, 94, 198, 20, dark);
  r(0, 93, 198, 1, shade);
  r(0, 96, 198, 2, "#472d3c");
  for (let j = 0; j < 30; j++)
    r(83 + Math.sin(j * 24) * 81, 84 + (j % 9), 6 + ((j * 83) % 28), 1, j % 2 ? "#42293b70" : "#f3a15660");
  // books and the little plant
  for (let j = 0; j < 3; j++) {
    const x = [-5, 0, -8][j],
      y = 85 - j * 8;
    r(x, y, 58, 8, black);
    r(x, y, 56, 7, ["#9d4246", "#325567", "#d68549"][j]);
    r(x + 4, y + 1, 51, 5, "#e7b577");
    r(x + 3, y + 3, 51, 1, "#b17f65");
    r(x, y, 57, 1, cream);
  }
  function leaf(x, y, dir, len, col) {
    for (let j = 0; j < len; j++) {
      let w = Math.round(4 * Math.sin((j / len) * Math.PI));
      r(x + j * dir - w, y - j, 2 * w + 1, 1, col);
    }
  }
  for (let i = 0; i < 8; i++)
    leaf(
      24,
      56,
      Math.sin(i * 2.6) * 1.3,
      12 + ((i * 29) % 18),
      ["#356054", "#738858", "#a1b969", "#435544"][i % 4],
    );
  r(12, 48, 25, 5, black);
  r(14, 53, 21, 15, shade);
  r(14, 53, 6, 14, warm);
  r(12, 48, 25, 2, "#ffc079");
  r(13, 50, 24, 2, "#e98254");
  if (tabbyOnly) c.clearRect(0, 0, 198, 114);
  // curled orange tabby
  function oval(x, y, rx, ry, col) {
    for (let j = -ry; j <= ry; j++) {
      const w = Math.round(rx * Math.sqrt(1 - (j * j) / (ry * ry)));
      r(x - w, y + j, 2 * w + 1, 1, col);
    }
  }
  oval(125, 87, 56, 5, "#301e31");
  oval(140, 72, 37, 15, shade);
  oval(140, 70, 37, 15, cream);
  oval(140, 72, 36, 15, warm);
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 10; i++)
      r(128 + j * 12 + i * 0.22, 57 + (j === 2 ? 1 : 0) + i, 6 - Math.floor(i / 2), 1, shade);
  c.save();
  if (awake) c.translate(0, -6);
  for (let j = 0; j < 14; j++) {
    r(87 - j * 0.25, 53 + j, 1 + j, 1, cream);
    r(114 - j * 0.7, 50 + j, 1 + j, 1, cream);
    r(88 - j * 0.25, 55 + j, j, 1, warm);
    r(114 - j * 0.7, 52 + j, j, 1, warm);
  }
  oval(101, 73, 21, 14, warm);
  oval(98, 80, 14, 7, cream);
  for (let x of [88, 103]) {
    if (awake) {
      oval(x + 3, 72, 2, 3, dark);
      r(x + 3, 71, 1, 1, cream);
      continue;
    }
    r(x, 73, 7, 1, dark);
    r(x + 1, 74, 5, 1, dark);
  }
  r(97, 77, 4, 2, shade);
  r(98, 79, 2, 1, shade);
  for (let x of [94, 100, 106]) r(x, 60, 3, 6, shade);
  c.restore();
  oval(88, 86, 10, 3, cream);
  oval(107, 86, 10, 3, cream);
  for (let j = 0; j < 18; j++)
    oval(170 - j * 3, 80 + Math.round(6 * Math.sin(j * 0.16)), 6, 4, j > 14 ? cream : j % 5 < 2 ? shade : warm);
  if (tabbyOnly) {
    let crop = document.createElement("canvas");
    crop.width = 110;
    crop.height = 50;
    crop.getContext("2d").drawImage(canvas, -72, -43);
    return crop.toDataURL();
  }
  return canvas.toDataURL();
}
