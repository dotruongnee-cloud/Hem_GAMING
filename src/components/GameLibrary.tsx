"use client";

import { Gamepad2, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { contact, games } from "@/data/hemData";

const categories = ["Tất cả", "FPS", "MOBA", "RPG", "Khác"];

function categoryFor(genre: string) {
  if (genre.includes("FPS")) return "FPS";
  if (genre.includes("MOBA")) return "MOBA";
  if (genre.includes("RPG")) return "RPG";
  return "Khác";
}

export function GameLibrary() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("Tất cả");
  const filtered = useMemo(() => games.filter((game) => {
    const matchesText = `${game.name} ${game.genre} ${game.keywords}`.toLocaleLowerCase("vi").includes(query.trim().toLocaleLowerCase("vi"));
    return matchesText && (category === "Tất cả" || categoryFor(game.genre) === category);
  }), [category, query]);

  return (
    <section id="kho-game" className="border-y border-violet-100 bg-white py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-[.2em] text-violet-600">14 tựa game · Cài sẵn</p>
            <h2 className="font-display mt-2 text-3xl font-bold uppercase text-purple-950 sm:text-4xl">GAME Plug &amp; Play</h2>
          </div>
          <label className="relative block w-full lg:max-w-sm">
            <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-violet-400" aria-hidden="true" />
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm tựa game..." aria-label="Tìm nhanh tựa game cài sẵn" className="min-h-11 w-full border border-violet-200 bg-white pl-10 pr-3 text-sm outline-none placeholder:text-violet-300 focus:border-violet-600" />
          </label>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-2" role="group" aria-label="Lọc game theo thể loại">
          {categories.map((item) => (
            <button type="button" key={item} onClick={() => setCategory(item)} aria-pressed={category === item} className={`min-h-9 border px-3 text-xs font-bold transition ${category === item ? "border-violet-700 bg-violet-700 text-white" : "border-violet-200 bg-white text-violet-800 hover:border-violet-400"}`}>
              {item}
            </button>
          ))}
          <span className="ml-auto text-xs font-semibold text-violet-500">{filtered.length} tựa game</span>
        </div>
        {filtered.length > 0 ? (
          <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {filtered.map((game, index) => (
              <li key={game.name} className="group flex min-h-[5.5rem] items-center gap-3 border border-violet-100 bg-white p-3.5 transition hover:-translate-y-0.5 hover:border-violet-300 hover:bg-violet-50/60">
                <span className="grid h-10 w-10 shrink-0 place-items-center bg-violet-50 text-violet-700 transition group-hover:bg-violet-700 group-hover:text-white">
                  <Gamepad2 size={20} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-extrabold text-purple-950">{game.name}</span>
                  <span className="mt-1 block truncate text-[10px] font-semibold uppercase tracking-wide text-violet-500">{game.genre}</span>
                </span>
                <span className="sr-only">Game số {index + 1}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p role="status" className="mt-8 border border-dashed border-violet-200 bg-violet-50 px-4 py-8 text-center text-sm text-violet-800">
            Không tìm thấy game này. Gọi <a className="font-extrabold underline" href={`tel:${contact.phoneCompact}`}>{contact.phone}</a> để nhờ cài thêm nhé.
          </p>
        )}
      </div>
    </section>
  );
}
