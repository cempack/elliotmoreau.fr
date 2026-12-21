/** Rebuild the browser fallback from the same artwork as the tab icon. */
import { writeFile } from "node:fs/promises";
import { createElement } from "react";
import { ImageResponse } from "next/og";
import { DeskMark } from "../../src/components/os/DeskMark";

async function print() {
  const sizes = [16, 32, 48];
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  const images: Buffer[] = [];
  let offset = header.length;
  for (const [i, size] of sizes.entries()) {
    const png = new ImageResponse(createElement(DeskMark, { size, small: true }), { width: size, height: size });
    const data = Buffer.from(await png.arrayBuffer());
    const pos = 6 + 16 * i;
    header[pos] = header[pos + 1] = size;
    header.writeUInt16LE(1, pos + 4);
    header.writeUInt16LE(32, pos + 6);
    header.writeUInt32LE(data.length, pos + 8);
    header.writeUInt32LE(offset, pos + 12);
    offset += data.length;
    images.push(data);
  }
  await writeFile("src/app/favicon.ico", Buffer.concat([header, ...images]));
}
void print();
