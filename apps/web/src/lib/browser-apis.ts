// Browser features that the DOM types promise to everyone, but that some visitors do not have.

/** Missing on plain http, e.g. the dev server opened from a phone. */
export function getClipboard(): Clipboard | undefined {
    return navigator.clipboard;
}

/** Missing where the CSS Font Loading API is switched off. */
export function getFonts(): FontFaceSet | undefined {
    return document.fonts;
}

/** Missing in browsers without view transitions, or whose transitions have no types. */
export function hasTypedViewTransitions(): boolean {
    const css = globalThis.CSS as typeof CSS | undefined;
    return css?.supports("selector(:active-view-transition-type(any))") ?? false;
}
