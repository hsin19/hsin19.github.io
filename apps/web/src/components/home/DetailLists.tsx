export function Highlights({ items }: { items: string[] }) {
    return (
        <ul className="space-y-2.5 text-sm leading-relaxed text-white/80">
            {items.map((item) => (
                <li key={item} className="flex gap-2.5">
                    <span
                        className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-aether"
                        aria-hidden="true"
                    />
                    <span>{item}</span>
                </li>
            ))}
        </ul>
    );
}

export function Stack({ items }: { items: string[] }) {
    return (
        <div className="flex flex-wrap gap-2">
            {items.map((tech) => (
                <span
                    key={tech}
                    className="rounded-full border border-white/15 bg-white/[0.05] px-3 py-1 font-mono text-xs tracking-[0.06em] text-white/80 uppercase"
                >
                    {tech}
                </span>
            ))}
        </div>
    );
}
