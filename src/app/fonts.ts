import localFont from "next/font/local";

export const inter = localFont({src:"../assets/fonts/sans.woff2", variable:"--font-inter", weight:"100 900", display:"swap"});
/** what posts are set in, once one is open as a book */
export const book = localFont({
  src: [
    { path: "../assets/fonts/book.woff2", style: "normal" },
    { path: "../assets/fonts/book-italic.woff2", style: "italic" },
  ],
  variable: "--font-book",
  weight: "200 900",
  display: "swap",
  preload: false,
});
/** what letters are typed in */
export const type = localFont({
  src: [
    { path: "../assets/fonts/type.woff2", weight: "400" },
    { path: "../assets/fonts/type-bold.woff2", weight: "700" },
  ],
  variable: "--font-type",
  display: "swap",
  preload: false,
});
/** everything the site itself says: names, buttons, a sentence here and there */
export const show = localFont({ src: "../assets/fonts/show.woff2", variable: "--font-anybody", weight: "100 900", display: "swap", declarations: [{ prop: "font-stretch", value: "50% 150%" }] });
export const mono = localFont({src:"../assets/fonts/mono.woff2", variable:"--font-jetbrains", weight:"100 800", display:"swap"});
