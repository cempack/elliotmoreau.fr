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
export const mono = localFont({src:"../assets/fonts/mono.woff2", variable:"--font-jetbrains", weight:"100 800", display:"swap"});
