import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { dateiUrl, useStore } from "../store";

/** Rendert Markdown mit KaTeX. Relative Links/Bilder werden relativ zur Datei im Modulordner aufgelöst. */
export function Markdown({ text, modul, basisPfad }: { text: string; modul: string; basisPfad: string }) {
  const { zeige } = useStore();
  const dir = basisPfad.includes("/") ? basisPfad.slice(0, basisPfad.lastIndexOf("/")) : "";
  const aufloesen = (href: string) => {
    if (/^[a-z]+:/i.test(href) || href.startsWith("#")) return null;
    const teile = [...(dir ? dir.split("/") : []), ...href.split("#")[0].split("/")];
    const out: string[] = [];
    for (const t of teile) {
      if (t === "..") out.pop();
      else if (t && t !== ".") out.push(decodeURIComponent(t));
    }
    return out.join("/");
  };
  return (
    <div className="lesetext">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, [remarkMath, { singleDollarTextMath: true }]]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: false }]]}
        components={{
          a: ({ href, children }) => {
            const rel = href ? aufloesen(href) : null;
            if (rel) {
              const seite = /#page=(\d+)/.exec(href ?? "")?.[1];
              return (
                <a
                  href={dateiUrl(modul, rel)}
                  onClick={(e) => {
                    e.preventDefault();
                    zeige([{ modul, pfad: rel, seite: seite ? Number(seite) : undefined }]);
                  }}
                >
                  {children}
                </a>
              );
            }
            return (
              <a href={href} target="_blank" rel="noreferrer">
                {children}
              </a>
            );
          },
          img: ({ src, alt }) => {
            const s = typeof src === "string" ? src : "";
            const rel = s ? aufloesen(s) : null;
            return <img src={rel ? dateiUrl(modul, rel) : s} alt={alt ?? ""} className="max-w-full" />;
          },
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
