import { roomPainter, type Frame } from "./painter";

const paint = roomPainter();
self.onmessage = ({ data }: MessageEvent<Frame>) => {
  const picture = paint(data);
  self.postMessage(picture, { transfer: [picture.buffer] });
};
