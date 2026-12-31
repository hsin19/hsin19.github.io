import type { ExperienceEntry } from "@hsin19/content";
import type { ReactNode } from "react";
import { useEscape } from "../../lib/use-escape.ts";
import { Highlights, Stack } from "./DetailLists.tsx";
import Details, { CloseButton } from "./Details.tsx";

function EntryHeading({ entry, closeButton }: { entry: ExperienceEntry; closeButton: ReactNode }) {
    return (
        <div>
            <div className="flex items-center justify-between gap-3">
                <p data-fades className="font-mono text-xs tracking-[0.16em] text-aether uppercase">
                    {entry.start} — {entry.end ?? "Present"}
                </p>
                {closeButton}
            </div>
            <h3
                data-heading
                className="mt-3 w-fit font-sans text-2xl font-semibold tracking-tight text-white sm:text-3xl"
            >
                {entry.org}
            </h3>
            <p data-fades className="mt-2 font-mono text-xs leading-relaxed text-white/80">
                {entry.role}
                {entry.location ? ` · ${entry.location}` : ""}
            </p>
        </div>
    );
}

function EntryBody({ entry }: { entry: ExperienceEntry }) {
    return (
        <>
            <p className="text-base leading-relaxed font-medium text-white/95">{entry.summary}</p>

            {entry.highlights && <Highlights items={entry.highlights} />}

            {entry.stack && entry.stack.length > 0 && <Stack items={entry.stack} />}

            {import.meta.env.DEV && entry.todo && (
                <p className="border-t border-dashed border-seal/40 pt-3 font-mono text-xs text-seal">
                    DEV TODO: {entry.todo}
                </p>
            )}
        </>
    );
}

/** Takes the place of the list, where there is no room for both. */
export function ExperienceDialog({
    entry,
    onClose,
}: {
    entry: ExperienceEntry;
    onClose: () => void;
}) {
    return (
        <Details
            label={entry.org}
            side="left"
            from={`#experience-${entry.id} [data-heading]`}
            leaving="#path .path-list"
            heading={(closeButton) => <EntryHeading entry={entry} closeButton={closeButton} />}
            onClose={onClose}
        >
            <EntryBody entry={entry} />
        </Details>
    );
}

/** Lies beside the list, which stays as it is: a click on another entry shows that one, and the page still scrolls. */
export function ExperiencePanel({
    entry,
    open,
    onClose,
}: {
    /** Stays while the panel closes. */
    entry: ExperienceEntry | null;
    open: boolean;
    onClose: () => void;
}) {
    useEscape(() => {
        // Escape is for the portal while that is open on top.
        if (open && !document.querySelector('[role="dialog"]')) onClose();
    });

    return (
        // Under the list, so that the shade can fade out behind its cards.
        <div className="past-bars relative -z-10">
            <div
                data-side="right"
                data-open={open || undefined}
                className="path-panel fixed inset-x-0 -top-(--bleed-top) -bottom-(--bleed-bottom) flex justify-end overflow-hidden"
            >
                <div className="details-shade" aria-hidden="true" />
                {entry && (
                    <section
                        key={entry.id}
                        aria-label={entry.org}
                        className="details-text path-panel-entry pointer-events-auto relative flex h-full flex-col"
                    >
                        <EntryHeading
                            entry={entry}
                            closeButton={<CloseButton onClick={onClose} />}
                        />
                        <div
                            data-own-scroll
                            className="details-body min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain pt-6 pb-[calc(2.5rem+var(--bleed-bottom))]"
                        >
                            <EntryBody entry={entry} />
                        </div>
                    </section>
                )}
            </div>
        </div>
    );
}
