export type Caret = { field: "subject" | "body"; offset: number };
export const COLS = 18;

// Selection offsets in the form are UTF-16 indices. Keep them separate from
// typewriter columns, where a composed accent or emoji occupies a single key.
const segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter() : null;
function characters(value: string) {
  return segmenter && /[^\x00-\xff]/.test(value)
    ? Array.from(segmenter.segment(value), (part) => part.segment)
    : Array.from(value);
}

function wrap(text: string, offset: number) {
  const lines: string[] = [];
  let row = 0;
  let col = 0;
  let start = 0;
  for (const paragraph of text.split("\n")) {
    const chars = characters(paragraph);
    let i = 0;
    do {
      let end = Math.min(chars.length, i + COLS);
      // A word that doesn't fit moves to the next line. A long address can
      // still break at a column boundary.
      if (chars[end] === " " && !/[?!;:]/.test(chars[end + 1])) {
        // Consume a separator exactly at the margin without indenting
        // the next word. Its UTF-16 position still counts in the editor.
        end++;
      } else if (end < chars.length) {
        for (let j = end - 1; j > i; j--) {
          if (chars[j] === " " && !/[?!;:]/.test(chars[j + 1])) {
            end = j + 1;
            break;
          }
        }
      }
      const line = chars.slice(i, Math.min(end, i + COLS)).join("");
      const consumed = line.length + (end - i > COLS ? 1 : 0);
      if (offset >= start && offset <= start + consumed) {
        row = lines.length;
        col = characters(line.slice(0, offset - start)).length;
      }
      lines.push(line);
      start += consumed;
      i = end;
    } while (i < chars.length);
    start++;
  }
  return { lines, row, col };
}

export function letterSheet(date: string, subject: string, body: string, caret?: Caret) {
  const field = caret?.field ?? (body ? "body" : "subject");
  const text = field === "body" ? body : subject;
  const offset = Math.min(caret?.offset ?? text.length, text.length);
  const title = wrap(subject, field === "body" ? subject.length : offset);
  const lines = [date, ...(subject ? title.lines : [])];
  let row = subject ? title.row + 1 : 0;
  let col = subject ? title.col : date.length;
  if (field === "body" && body) {
    const message = wrap(body, offset);
    row = lines.length + 1 + message.row;
    col = message.col;
    lines.push("", ...message.lines.slice(0, message.row + 1));
  } else if (subject) {
    lines.length = row + 1;
  }
  return { date, subject, body, lines, row, col, field, text, offset };
}

export type Sheet = ReturnType<typeof letterSheet>;
