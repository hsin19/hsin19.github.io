import type { preferVitePlusImportsRule } from "vite-plus/oxlint-plugin";

type Rule = typeof preferVitePlusImportsRule;

const COPY_MESSAGE =
    "Site copy lives in packages/content/data/*.json, where the PDF resume and other readers can use it too. Move this sentence there (site.json holds section headings and intros) and render the field instead.";

const SMOOTH_SCROLL_MESSAGE =
    'Browsers play a scripted smooth scroll even when the visitor prefers reduced motion. Use "behavior: scrollBehavior()" from apps/web/src/lib/scroll-behavior.ts.';

export const USE_MOTION_MESSAGE =
    "Animate with useMotion() from apps/web/src/lib/use-motion.ts: it cleans up on unmount and never runs for visitors who prefer reduced motion.";

const GSAP_MODULE = /^(?:gsap|@gsap\/react)(?:\/|$)/;

const countWords = (text: string) => text.match(/[A-Za-z][\w'’-]*/g)?.length ?? 0;

/** "Copied" and "Open portal" are labels; "Off the map." is copy. A trailing "..." is a loading or placeholder label. */
const isSentence = (text: string) =>
    /^[^a-z]*[A-Z]/.test(text) && /(?<!\.\.)[.!?]$/.test(text) && countWords(text) >= 2;

/** Prose split up by {expressions} may not end in a full stop. */
const isParagraph = (text: string) => countWords(text) >= 8;

const noHardcodedCopy: Rule = {
    create(context) {
        return {
            JSXText(node) {
                const text = node.value.replace(/\s+/g, " ").trim();
                if (isSentence(text) || isParagraph(text))
                    context.report({ node, message: COPY_MESSAGE });
            },
            Literal(node) {
                // `new Error("...")` speaks to developers.
                if (node.parent.type === "NewExpression" || typeof node.value !== "string") return;
                if (isSentence(node.value.trim())) context.report({ node, message: COPY_MESSAGE });
            },
            TemplateLiteral(node) {
                if (node.parent.type === "NewExpression") return;
                const text = node.quasis.map((quasi) => quasi.value.cooked).join("_");
                if (isSentence(text.trim())) context.report({ node, message: COPY_MESSAGE });
            },
        };
    },
};

/** With the "exempt" option the file may import GSAP, and has to: an exemption nobody needs is reported too. */
const noRawGsap: Rule = {
    meta: { schema: [{ enum: ["exempt"] }] },
    create(context) {
        const exempt = context.options.includes("exempt");
        let used = false;
        return {
            ImportDeclaration(node) {
                if (!GSAP_MODULE.test(node.source.value)) return;
                used = true;
                if (!exempt) context.report({ node, message: USE_MOTION_MESSAGE });
            },
            ImportExpression(node) {
                if (node.source.type !== "Literal" || !GSAP_MODULE.test(String(node.source.value)))
                    return;
                used = true;
                if (!exempt) context.report({ node, message: USE_MOTION_MESSAGE });
            },
            "Program:exit"(node) {
                if (exempt && !used)
                    context.report({
                        node,
                        message:
                            "This file no longer imports GSAP. Remove it from the site/no-raw-gsap exemptions in vite.config.ts.",
                    });
            },
        };
    },
};

const noForcedSmoothScroll: Rule = {
    create(context) {
        return {
            Property(node) {
                const isBehavior =
                    (node.key.type === "Identifier" && node.key.name === "behavior") ||
                    (node.key.type === "Literal" && node.key.value === "behavior");
                if (isBehavior && node.value.type === "Literal" && node.value.value === "smooth")
                    context.report({ node, message: SMOOTH_SCROLL_MESSAGE });
            },
        };
    },
};

/** Rules of this repo that no built-in Oxlint rule covers. Enabled in vite.config.ts. */
export default {
    meta: { name: "site" },
    rules: {
        "no-hardcoded-copy": noHardcodedCopy,
        "no-raw-gsap": noRawGsap,
        "no-forced-smooth-scroll": noForcedSmoothScroll,
    },
};
