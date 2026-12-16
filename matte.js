"use strict";

// MATTE: frames photos into consistent Instagram posts.
// Everything runs in the browser and no photo is ever uploaded.



// Tiny helpers
function $(selector, r = document) {
    return r.querySelector(selector);
}

function $$(selector, r = document) {
    return [...r.querySelectorAll(selector)];
}

function makeElement(tag, attrs = {}, ...kids) {
    let e = document.createElement(tag);
    for (let [k, v] of Object.entries(attrs)) {
        if (k === "class") {
            e.className = v;
        }
        else if (k === "style") {
            e.style.cssText = v;
        }
        else if (k.startsWith("on") && typeof v === "function") {
            e.addEventListener(k.slice(2), v);
        }
        else if (v === true) {
            e.setAttribute(k, "");
        }
        else if (v !== false && v != null) {
            e.setAttribute(k, v);
        }
    }
    for (let c of kids.flat()) {
        if (c == null || c === false) {
            continue;
        }
        e.append(c.nodeType ? c : document.createTextNode(c));
    }
    return e;
}

function clamp(v, a, b) {
    return Math.min(b, Math.max(a, v));
}

function clone(o) {
    return JSON.parse(JSON.stringify(o));
}

function deepMerge(target, source) {
    for (let k in source) {
        if (source[k] && typeof source[k] === "object" && !Array.isArray(source[k])) {
            if (!target[k] || typeof target[k] !== "object") {
                target[k] = {};
            }
            deepMerge(target[k], source[k]);
        }
        else {
            target[k] = source[k];
        }
    }
    return target;
}

function getPath(o, p) {
    return p.split(".").reduce((a, k) => (a == null ? a : a[k]), o);
}

function setPath(o, p, v) {
    let ks = p.split(".");
    let a = o;
    for (let i = 0; i < ks.length - 1; i++) {
        a = a[ks[i]] ?? (a[ks[i]] = {});
    }
    a[ks[ks.length - 1]] = v;
}

function uid() {
    return Math.random().toString(36).slice(2, 10);
}

function slug(text) {
    return (
        String(text || "post")
            .replace(/^@/, "")
            .replace(/[^a-z0-9._-]+/gi, "-")
            .replace(/^-+|-+$/g, "") || "post"
    );
}

function createCanvas(w, h) {
    let c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
}

function formatNumber(v) {
    return String(+(+v).toFixed(2));
}



// Constants
let RATIOS = {
    "3:4": 4 / 3,
    "4:5": 5 / 4,
    "1:1": 1,
    "1.91:1": 566 / 1080,
    "16:9": 9 / 16
};

let FONTS = [
    "Inter",
    "Space Grotesk",
    "IBM Plex Mono",
    "JetBrains Mono",
    "Instrument Serif",
    "Playfair Display",
    "Caveat",
    "Permanent Marker",
    "system-ui"
];

let TOKENS = [
    "camera",
    "lens",
    "focal",
    "aperture",
    "shutter",
    "iso",
    "exposure",
    "date",
    "time",
    "year",
    "title",
    "place",
    "handle",
    "film",
    "n",
    "total",
    "file",
    "make",
    "model",
    "focal35",
    "fnum",
    "hashtags"
];

let PREVIEW_U = 720; // preview slide width in px
let PREVIEW_MAX = 2048; // long side of the in-memory working copy
let MAX_AREA = 15.5e6; // stay under iOS Safari's canvas area cap

let TEXT_DEF = {
    on: false,
    tpl: "",
    zone: "margin",
    vert: "bottom",
    align: "left",
    place: "center",
    gap: 28,
    font: "Inter",
    weight: 400,
    italic: false,
    upper: false,
    size: 26,
    tracking: 0,
    lh: 1.4,
    color: "#161616",
    opacity: 100,
    shadow: false
};

let FRAME_DEF = {
    type: "none",
    tilt: 0,

    // Floating card
    cardColor: "#ffffff",
    cardSize: 36,
    cardBottom: 0,
    cardRadius: 18,

    // Keyline mat
    lineCount: 1,
    lineGap: 18,
    lineWidth: 2,
    lineColor: "#1a1a1a",

    // Gallery frame
    moulding: "black",
    mouldingWidth: 38,
    matColor: "#f7f5f0",
    matWidth: 64,
    matBottom: 0,
    bevel: true,
    glare: false,

    // 35mm film strip and darkroom print
    stock: "bw",
    filmSize: 74,
    filmVertical: false,
    holes: true,
    edgeText: "KODAK 400TX",
    edgeInk: "auto",
    frameNumbers: true,
    carrierSize: 34,
    carrierColor: "#0b0b0b",
    roughness: 55,
    notches: true,

    // Instant film
    instant: "600",
    instantColor: "#fbfaf6",
    instantText: "{title}",
    instantFont: "Caveat",
    instantSize: 46,
    instantInk: "#2a2a2a",
    instantFade: 0,

    // Slide mount
    slideColor: "#eeede8",
    slideTop: "{film}",
    slideBottom: "{date}  ·  {n}",
    slideInk: "#5a5852",
    slideRadius: 10,

    // Deckle-edge print
    deckleEdge: "scallop",
    deckleColor: "#f6f2e8",
    deckleSize: 44,
    deckleWave: 18,
    deckleTone: 0,

    // Scrapbook
    deco: "tape",
    paperColor: "#ffffff",
    paperSize: 30,
    decoColor: "#e9dcae",
    cornerColor: "#1b1b1b",
    pinColor: "#d23b2a",

    // Toy camera
    toySize: 34,
    toySoft: 40,
    toyVignette: 55,
    toyLeak: 35,

    // Postage stamp
    stampColor: "#fbf9f3",
    stampSize: 34,
    perfSize: 9,
    stampValue: "{n}",
    stampText: "{place}",
    stampInk: "#ffffff",

    // Museum label
    labelSide: "right",
    labelColor: "#ffffff",
    labelInk: "#1d1c1a",
    labelTitle: "{title}",
    labelBody: "{camera}, {year}\n{exposure}",
    labelWidth: 300,

    // Viewfinder
    vfColor: "#ffffff",
    vfWeight: 3,
    vfGrid: true,
    vfCenter: "box",
    vfHud: true,
    vfRec: true
};

let FRAME_TYPES = [
    ["none", "None (plain border)"],
    ["card", "Floating card"],
    ["keyline", "Keyline mat"],
    ["gallery", "Gallery frame"],
    ["film", "35mm film strip"],
    ["carrier", "Darkroom print"],
    ["instant", "Instant film"],
    ["slide", "Slide mount"],
    ["deckle", "Deckle-edge print"],
    ["scrapbook", "Scrapbook"],
    ["toy", "Toy camera (Holga / Lomo)"],
    ["stamp", "Postage stamp"],
    ["label", "Museum label"],
    ["viewfinder", "Viewfinder"]
];

let GRADE_DEF = {
    preset: "none",
    exposure: 0,
    contrast: 0,
    warmth: 0,
    tint: 0,
    saturation: 0,
    fade: 0,
    mono: false,
    vignette: 0,
    leak: 0
};

let GRADE_PRESETS = {
    none: { name: "None" },
    portra: { name: "Portra", exposure: 4, contrast: -6, warmth: 18, tint: 0, saturation: -8, fade: 8, mono: false },
    gold: { name: "Gold 200", exposure: 2, contrast: 4, warmth: 30, tint: -6, saturation: 10, fade: 5, mono: false },
    ektar: { name: "Ektar", exposure: 0, contrast: 14, warmth: 6, tint: 0, saturation: 28, fade: 0, mono: false },
    cinestill: { name: "Cinestill", exposure: 0, contrast: 8, warmth: -14, tint: 10, saturation: 4, fade: 6, mono: false },
    expired: { name: "Expired", exposure: 6, contrast: -10, warmth: 22, tint: 14, saturation: -22, fade: 20, mono: false },
    trix: { name: "Tri-X", exposure: 0, contrast: 30, warmth: 0, tint: 0, saturation: 0, fade: 0, mono: true },
    hp5: { name: "HP5", exposure: 4, contrast: 8, warmth: 0, tint: 0, saturation: 0, fade: 10, mono: true }
};

let PALETTE_DEF = {
    on: false,
    count: 5,
    size: 44,
    gap: 10,
    shape: "square",
    align: "right",
    vert: "bottom",
    offset: 28,
    hex: false
};

let WATERMARK_DEF = {
    on: false,
    version: "mark",
    pos: "br",
    zone: "canvas",
    sizeMode: "area",
    px: 72,
    opacity: 90,
    inset: 40,
    rotation: 0,
    blend: "source-over",
    tint: "auto",
    tintColor: "#e6e7e8",
    second: "auto",
    secondColor: "#ff5b1f",
    lineWeight: 40,
    lockupText: "{handle}",
    lockupFont: "Space Grotesk",
    lockupWeight: 500,
    effect: "none",
    effectColor: "#000000",
    effectAmount: 50
};

let LOGO_BLENDS = [
    ["source-over", "Normal"],
    ["multiply", "Multiply"],
    ["screen", "Screen"],
    ["overlay", "Overlay"],
    ["soft-light", "Soft light"],
    ["hard-light", "Hard light"],
    ["color-dodge", "Colour dodge"],
    ["color-burn", "Colour burn"],
    ["difference", "Difference"],
    ["exclusion", "Exclusion"],
    ["luminosity", "Luminosity"],
    ["color", "Colour"]
];

let LOGO_EFFECTS = [
    ["none", "None"],
    ["shadow", "Drop shadow"],
    ["glow", "Glow"],
    ["outline", "Outline"],
    ["emboss", "Embossed"],
    ["deboss", "Debossed (pressed in)"],
    ["plate", "On a plate"],
    ["knockout", "Cut out of a plate"],
    ["glass", "Frosted glass plate"]
];

let LAYOUTS = [
    ["single", "Single photo"],
    ["diptych", "Diptych (this + next)"],
    ["triptych", "Triptych (this + next 2)"],
    ["quad", "Grid of 4 (this + next 3)"],
    ["contact", "Contact sheet (this + next 5)"]
];

let LAYOUT_SIZES = {
    single: 1,
    diptych: 2,
    triptych: 3,
    quad: 4,
    contact: 6
};

let PLATFORMS = {
    instagram: { name: "Instagram", aspect: "3:4", width: 1080, maxKB: 0 },
    threads: { name: "Threads", aspect: "4:5", width: 1080, maxKB: 0 },
    bluesky: { name: "Bluesky", aspect: "16:9", width: 1200, maxKB: 950 }
};

let MOULDINGS = {
    black: { base: "#161616", grain: 0, sheen: 0.1 },
    white: { base: "#f1efea", grain: 0, sheen: 0.05 },
    oak: { base: "#b4875a", grain: 0.22, sheen: 0.08 },
    walnut: { base: "#5b3a25", grain: 0.28, sheen: 0.07 },
    ash: { base: "#d6c4a3", grain: 0.16, sheen: 0.06 },
    gold: { base: "#b8913f", metal: ["#7d5f22", "#f1dc8f", "#a8802f", "#e3c46d"] },
    silver: { base: "#a3a8ad", metal: ["#6f7479", "#f2f3f4", "#8d9297", "#d9dcdf"] }
};

let FILM_STOCKS = {
    color: { base: "#c46a2c", ink: "#3a1a06" },
    bw: { base: "#121212", ink: "#f2b33d" },
    slide: { base: "#0c0c0c", ink: "#ece6d4" }
};

let EDGE_INKS = {
    amber: "#f2b33d",
    white: "#ece6d4",
    dark: "#2a1606"
};

// Photo window sizes relative to the window width (s = sides, t = top, b = bottom chin)
let INSTANT_CARDS = {
    600: { ar: 1, s: 0.057, t: 0.076, b: 0.278 },
    square: { ar: 1, s: 0.081, t: 0.113, b: 0.274 },
    mini: { ar: 46 / 62, s: 0.087, t: 0.152, b: 0.37 },
    wide: { ar: 99 / 62, s: 0.045, t: 0.071, b: 0.172 },
    go: { ar: 47 / 46, s: 0.074, t: 0.085, b: 0.35 }
};

let DEFAULTS = {
    aspect: "3:4",
    width: 1080,
    fit: "contain",
    padX: 7,
    padTop: 7,
    padBottom: 7,
    radius: 0,
    shadow: 0,
    strokeW: 0,
    strokeColor: "#000000",
    bgMode: "solid",
    bgColor: "#f4f2ee",
    bgColor2: "#d9d4ca",
    bgBlur: 70,
    bgTone: 0,
    grain: 0,
    split: "off",
    splitLead: false,
    frame: {
        ...FRAME_DEF
    },
    grade: {
        ...GRADE_DEF
    },
    palette: {
        ...PALETTE_DEF
    },
    watermark: {
        ...WATERMARK_DEF
    },
    groupGap: 12,
    contactMark: true,
    platform: "instagram",
    maxKB: 0,
    bgDominant: 1,
    storyBg: "blur",
    storyScale: 82,
    captionTpl: "{title}\n{place}\n\n{camera} · {exposure}\n\n{hashtags}",
    hashtags: "",
    cap: {
        ...TEXT_DEF
    },
    sig: {
        ...TEXT_DEF
    },
    handle: "",
    film: "",
    counterStart: 1,
    counterPad: 3,
    dateFmt: "YYYY.MM.DD",
    format: "jpeg",
    quality: 95,
    prefix: ""
};

function textStyle(o) {
    return {
        ...TEXT_DEF,
        on: true,
        ...o
    };
}

let TEMPLATES = {
    gallery: {
        name: "Gallery",
        sw: "#f4f2ee",
        s: {
            fit: "contain",
            frame: {
                type: "none"
            },
            padX: 7,
            padTop: 7,
            padBottom: 15,
            radius: 0,
            shadow: 0,
            strokeW: 0,
            grain: 0,
            bgMode: "solid",
            bgColor: "#f4f2ee",
            cap: textStyle({
                tpl: "{camera}\n{focal}  {aperture}  {shutter}  {iso}",
                align: "left",
                font: "Inter",
                weight: 500,
                size: 25,
                lh: 1.45,
                color: "#161616"
            }),
            sig: textStyle({
                tpl: "{handle}",
                align: "right",
                font: "Inter",
                weight: 400,
                size: 25,
                color: "#161616",
                opacity: 55
            })
        }
    },
    darkroom: {
        name: "Darkroom",
        sw: "#0c0c0c",
        s: {
            fit: "contain",
            frame: {
                type: "none"
            },
            padX: 6,
            padTop: 11,
            padBottom: 11,
            radius: 0,
            shadow: 0,
            strokeW: 0,
            grain: 12,
            bgMode: "solid",
            bgColor: "#0c0c0c",
            cap: textStyle({
                tpl: "№ {n}",
                vert: "top",
                align: "left",
                font: "IBM Plex Mono",
                upper: true,
                size: 23,
                tracking: 12,
                color: "#e9e5dc",
                opacity: 90
            }),
            sig: textStyle({
                tpl: "{date}  ·  {place}\n{camera}  ·  {film}",
                align: "right",
                font: "IBM Plex Mono",
                upper: true,
                size: 20,
                tracking: 10,
                lh: 1.6,
                color: "#e9e5dc",
                opacity: 60
            })
        }
    },
    instant: {
        name: "Instant",
        sw: "#fbfaf6",
        s: {
            fit: "cover",
            frame: {
                type: "instant",
                instant: "600",
                instantColor: "#fbfaf6",
                instantText: "{title}",
                instantFont: "Caveat",
                instantSize: 46,
                instantInk: "#2a2a2a",
                tilt: 0
            },
            padX: 9,
            padTop: 9,
            padBottom: 9,
            radius: 0,
            shadow: 30,
            strokeW: 0,
            grain: 6,
            bgMode: "solid",
            bgColor: "#e8e4dc",
            cap: {
                on: false
            },
            sig: {
                on: false
            }
        }
    },
    ambient: {
        name: "Ambient blur",
        sw: "linear-gradient(135deg,#7b8a9a,#3c4652)",
        s: {
            fit: "contain",
            frame: {
                type: "none"
            },
            padX: 9,
            padTop: 9,
            padBottom: 9,
            radius: 22,
            shadow: 55,
            strokeW: 0,
            grain: 4,
            bgMode: "blur",
            bgBlur: 90,
            bgTone: 20,
            cap: {
                on: false
            },
            sig: textStyle({
                tpl: "{handle}",
                align: "center",
                font: "Space Grotesk",
                weight: 500,
                size: 24,
                tracking: 6,
                color: "#ffffff",
                opacity: 80
            })
        }
    },
    tone: {
        name: "Photo tone",
        sw: "#8a7a68",
        s: {
            fit: "contain",
            frame: {
                type: "none"
            },
            padX: 8,
            padTop: 8,
            padBottom: 14,
            radius: 4,
            shadow: 25,
            strokeW: 0,
            grain: 6,
            bgMode: "average",
            bgTone: 35,
            cap: textStyle({
                tpl: "{title}",
                align: "left",
                font: "Playfair Display",
                italic: true,
                size: 40,
                lh: 1.2,
                color: "#ffffff",
                opacity: 92
            }),
            sig: textStyle({
                tpl: "{exposure}",
                align: "right",
                font: "JetBrains Mono",
                size: 20,
                tracking: 4,
                color: "#ffffff",
                opacity: 65
            })
        }
    },
    bleed: {
        name: "Full bleed",
        sw: "#000",
        s: {
            fit: "cover",
            frame: {
                type: "none"
            },
            padX: 0,
            padTop: 0,
            padBottom: 0,
            radius: 0,
            shadow: 0,
            strokeW: 0,
            grain: 0,
            bgMode: "solid",
            bgColor: "#000000",
            cap: textStyle({
                tpl: "{camera}  ·  {focal}  {aperture}  {shutter}",
                zone: "overlay",
                align: "left",
                gap: 40,
                font: "Space Grotesk",
                weight: 500,
                size: 25,
                tracking: 2,
                color: "#ffffff",
                opacity: 88,
                shadow: true
            }),
            sig: {
                on: false
            }
        }
    },
    index: {
        name: "Index card",
        sw: "#e9e4d8",
        s: {
            fit: "contain",
            frame: {
                type: "none"
            },
            padX: 8,
            padTop: 14,
            padBottom: 14,
            radius: 0,
            shadow: 0,
            strokeW: 0,
            grain: 8,
            bgMode: "solid",
            bgColor: "#e9e4d8",
            cap: textStyle({
                tpl: "{n} / {total}",
                vert: "top",
                align: "left",
                font: "JetBrains Mono",
                weight: 500,
                upper: true,
                size: 22,
                tracking: 6,
                color: "#24221e"
            }),
            sig: textStyle({
                tpl: "{title}\n{date} — {exposure}",
                align: "left",
                font: "JetBrains Mono",
                upper: true,
                size: 20,
                tracking: 4,
                lh: 1.7,
                color: "#24221e",
                opacity: 75
            })
        }
    },
    film: {
        name: "Film strip",
        sw: "#121212",
        s: {
            fit: "cover",
            frame: {
                type: "film",
                stock: "bw",
                filmSize: 74,
                filmVertical: false,
                holes: true,
                edgeText: "KODAK 400TX",
                edgeInk: "auto",
                frameNumbers: true,
                tilt: 0
            },
            padX: 0,
            padTop: 14,
            padBottom: 14,
            radius: 0,
            shadow: 0,
            strokeW: 0,
            grain: 10,
            bgMode: "solid",
            bgColor: "#efece6",
            cap: {
                on: false
            },
            sig: textStyle({
                tpl: "{handle}",
                align: "right",
                font: "IBM Plex Mono",
                upper: true,
                size: 20,
                tracking: 10,
                color: "#2a2826",
                opacity: 70
            })
        }
    },
    museum: {
        name: "Museum",
        sw: "linear-gradient(135deg,#5b3a25,#b4875a)",
        s: {
            fit: "contain",
            frame: {
                type: "gallery",
                moulding: "walnut",
                mouldingWidth: 40,
                matColor: "#f7f5f0",
                matWidth: 62,
                matBottom: 14,
                bevel: true,
                glare: true,
                tilt: 0
            },
            padX: 6,
            padTop: 8,
            padBottom: 14,
            radius: 0,
            shadow: 45,
            strokeW: 0,
            grain: 0,
            bgMode: "solid",
            bgColor: "#e9e5de",
            cap: {
                on: false
            },
            sig: textStyle({
                tpl: "{title}\n{camera}, {date}",
                align: "left",
                place: "center",
                font: "Inter",
                weight: 500,
                size: 21,
                lh: 1.5,
                color: "#2b2a27",
                opacity: 85
            })
        }
    },
    slide: {
        name: "Slide mount",
        sw: "#eeede8",
        s: {
            fit: "cover",
            frame: {
                type: "slide",
                slideColor: "#eeede8",
                slideTop: "{film}",
                slideBottom: "{date}  ·  {n}",
                slideInk: "#5a5852",
                slideRadius: 10,
                tilt: 0
            },
            padX: 8,
            padTop: 8,
            padBottom: 8,
            radius: 0,
            shadow: 28,
            strokeW: 0,
            grain: 0,
            bgMode: "solid",
            bgColor: "#232323",
            cap: {
                on: false
            },
            sig: {
                on: false
            }
        }
    },
    print: {
        name: "Darkroom print",
        sw: "#0b0b0b",
        s: {
            fit: "contain",
            frame: {
                type: "carrier",
                carrierColor: "#0b0b0b",
                carrierSize: 30,
                roughness: 55,
                notches: true,
                edgeText: "ILFORD HP5 PLUS",
                edgeInk: "auto",
                frameNumbers: true,
                tilt: 0
            },
            padX: 9,
            padTop: 9,
            padBottom: 16,
            radius: 0,
            shadow: 0,
            strokeW: 0,
            grain: 14,
            bgMode: "solid",
            bgColor: "#f3f1eb",
            cap: textStyle({
                tpl: "№ {n}",
                align: "left",
                font: "IBM Plex Mono",
                upper: true,
                size: 20,
                tracking: 10,
                color: "#1c1b19"
            }),
            sig: textStyle({
                tpl: "{date}",
                align: "right",
                font: "IBM Plex Mono",
                upper: true,
                size: 20,
                tracking: 10,
                color: "#1c1b19",
                opacity: 60
            })
        }
    },
    vintage: {
        name: "Vintage print",
        sw: "#f6f2e8",
        s: {
            fit: "contain",
            frame: {
                type: "deckle",
                deckleEdge: "scallop",
                deckleColor: "#f6f2e8",
                deckleSize: 40,
                deckleWave: 18,
                deckleTone: 45,
                tilt: -2
            },
            padX: 9,
            padTop: 9,
            padBottom: 14,
            radius: 0,
            shadow: 35,
            strokeW: 0,
            grain: 10,
            bgMode: "solid",
            bgColor: "#3b342c",
            cap: {
                on: false
            },
            sig: textStyle({
                tpl: "{place}, {year}",
                align: "center",
                font: "Playfair Display",
                italic: true,
                size: 30,
                color: "#efe6d6",
                opacity: 85
            })
        }
    },
    scrapbook: {
        name: "Scrapbook",
        sw: "#e9dcae",
        s: {
            fit: "contain",
            frame: {
                type: "scrapbook",
                deco: "tape",
                paperColor: "#ffffff",
                paperSize: 26,
                decoColor: "#e9dcae",
                tilt: 2
            },
            padX: 10,
            padTop: 12,
            padBottom: 16,
            radius: 0,
            shadow: 30,
            strokeW: 0,
            grain: 8,
            bgMode: "solid",
            bgColor: "#d9d1c3",
            cap: {
                on: false
            },
            sig: textStyle({
                tpl: "{title}",
                align: "left",
                font: "Permanent Marker",
                size: 34,
                color: "#2a2724",
                opacity: 90
            })
        }
    },
    viewfinder: {
        name: "Viewfinder",
        sw: "#2b2b2b",
        s: {
            fit: "cover",
            frame: {
                type: "viewfinder",
                vfColor: "#ffffff",
                vfWeight: 3,
                vfGrid: true,
                vfCenter: "box",
                vfHud: true,
                vfRec: true,
                tilt: 0
            },
            padX: 0,
            padTop: 0,
            padBottom: 0,
            radius: 0,
            shadow: 0,
            strokeW: 0,
            grain: 6,
            bgMode: "solid",
            bgColor: "#000000",
            cap: {
                on: false
            },
            sig: {
                on: false
            }
        }
    }
};

function starter(kind, name) {
    let settings = clone(DEFAULTS);
    if (kind === "archive") {
        deepMerge(settings, clone(TEMPLATES.darkroom.s));
        settings.handle = "@miscomplete.archive";
        settings.prefix = "miscomplete.archive";
    }
    else {
        deepMerge(settings, clone(TEMPLATES.gallery.s));
        settings.handle = kind === "contemel" ? "@contemel.ia" : name || "";
        settings.prefix = slug(kind === "contemel" ? "contemel.ia" : name);
    }
    return settings;
}



// State
let KEY = "matte.v1";

function loadState() {
    try {
        let j = JSON.parse(localStorage.getItem(KEY));
        if (j && Array.isArray(j.profiles) && j.profiles.length) {
            j.profiles.forEach((p) => {
                p.s = deepMerge(clone(DEFAULTS), p.s || {});
            });
            if (!j.profiles.find((p) => p.id === j.active)) {
                j.active = j.profiles[0].id;
            }
            j.newestFirst = j.newestFirst !== false;
            j.guide = j.guide !== false;
            j.keepPhotos = j.keepPhotos !== false;
            j.profiles.forEach((p) => {
                // older builds had an upload slot here; the built-in mark replaces it
                delete p.s.watermark.data;
                if (!LOGO_VERSIONS.some(([key]) => key === p.s.watermark.version)) {
                    p.s.watermark.version = "mark";
                }
            });
            delete j.logos;
            return j;
        }
    }
    catch (e) {}
    return {
        profiles: [
            {
                id: "p1",
                name: "@contemel.ia",
                kind: "contemel",
                s: starter("contemel")
            },
            {
                id: "p2",
                name: "@miscomplete.archive",
                kind: "archive",
                s: starter("archive")
            }
        ],
        active: "p1",
        newestFirst: true,
        keepPhotos: true,
        guide: true
    };
}

let state = loadState();

function profile() {
    return state.profiles.find((p) => p.id === state.active);
}

function currentSettings() {
    return profile().s;
}

let saveT;

function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
        try {
            localStorage.setItem(KEY, JSON.stringify(state));
        }
        catch (e) {}
    }, 250);
}

let items = []; // photos in the queue (shared across profiles)
let itemPool = new Map(); // every photo loaded this session, so undo can bring removed ones back
let currentIndex = -1; // selected index
let tab = "post";



// EXIF (JPEG / TIFF IFD)
function parseExif(buf) {
    let v = new DataView(buf);
    if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) {
        return {};
    }
    let o = 2;
    while (o + 4 <= v.byteLength) {
        let m = v.getUint16(o);
        if ((m & 0xff00) !== 0xff00) {
            break;
        }
        if (m === 0xff01 || (m >= 0xffd0 && m <= 0xffd7)) {
            o += 2;
            continue;
        }
        let len = v.getUint16(o + 2);
        if (m === 0xffe1 && o + 10 <= v.byteLength && v.getUint32(o + 4) === 0x45786966 && v.getUint16(o + 8) === 0) {
            return readTiff(v, o + 10);
        }
        if (m === 0xffda) {
            break;
        }
        o += 2 + len;
    }
    return {};
}

function readTiff(v, t) {
    let out = {};
    try {
        let bo = v.getUint16(t),
            le = bo === 0x4949;
        if (!le && bo !== 0x4d4d) {
            return out;
        }
        let u16 = (p) => v.getUint16(p, le),
            u32 = (p) => v.getUint32(p, le),
            i32 = (p) => v.getInt32(p, le);
        let SZ = {
            1: 1,
            2: 1,
            3: 2,
            4: 4,
            5: 8,
            7: 1,
            9: 4,
            10: 8,
            13: 4
        };
        let val = (type, cnt, e) => {
            let size = (SZ[type] || 1) * cnt;
            let p = size > 4 ? t + u32(e + 8) : e + 8;
            if (p + size > v.byteLength || p < 0) {
                return undefined;
            }
            switch (type) {
                case 2: {
                    let settings = "";
                    for (let i = 0; i < cnt; i++) {
                        let c = v.getUint8(p + i);
                        if (!c) {
                            break;
                        }
                        settings += String.fromCharCode(c);
                    }
                    return settings.trim();
                }
                case 3:
                    return u16(p);
                case 4:
                case 13:
                    return u32(p);
                case 9:
                    return i32(p);
                case 5: {
                    let d = u32(p + 4);
                    return d ? u32(p) / d : 0;
                }
                case 10: {
                    let d = i32(p + 4);
                    return d ? i32(p) / d : 0;
                }
                default:
                    return undefined;
            }
        };
        let readIFD = (p) => {
            if (p < t || p + 2 > v.byteLength) {
                return;
            }
            let n = u16(p);
            for (let i = 0; i < n; i++) {
                let e = p + 2 + i * 12;
                if (e + 12 > v.byteLength) {
                    break;
                }
                let context = val(u16(e + 2), u32(e + 4), e);
                if (context !== undefined) {
                    out[u16(e)] = context;
                }
            }
        };
        readIFD(t + u32(t + 4));
        if (out[0x8769]) {
            readIFD(t + out[0x8769]);
        }
    }
    catch (e) {}
    return out;
}

function exifInfo(tags) {
    return {
        make: tags[0x010f] || "",
        model: tags[0x0110] || "",
        lens: tags[0xa434] || "",
        date: tags[0x9003] || tags[0x0132] || "",
        exp: tags[0x829a],
        fn: tags[0x829d],
        iso: tags[0x8827],
        fl: tags[0x920a],
        fl35: tags[0xa405]
    };
}

function prettyMake(m) {
    if (!m) {
        return "";
    }
    m = m
        .replace(
            /\b(CORPORATION|Corporation|CORP\.?|IMAGING|Imaging|COMPANY|Company|DIGITAL SOLUTIONS|CAMERA AG|Camera AG)\b/g,
            ""
        )
        .replace(/,?\s*(LTD|Ltd)\.?/g, "")
        .replace(/\bCo\.,?/g, "")
        .replace(/\s+/g, " ")
        .replace(/[,.\s]+$/, "")
        .trim();
    let map = {
        NIKON: "Nikon",
        FUJIFILM: "Fujifilm",
        SONY: "Sony",
        CANON: "Canon",
        OLYMPUS: "Olympus",
        PENTAX: "Pentax",
        RICOH: "Ricoh",
        PANASONIC: "Panasonic",
        LEICA: "Leica",
        SAMSUNG: "Samsung",
        HUAWEI: "Huawei",
        XIAOMI: "Xiaomi",
        GOOGLE: "Google",
        OM: "OM System",
        HASSELBLAD: "Hasselblad",
        SIGMA: "Sigma",
        ONEPLUS: "OnePlus",
        APPLE: "Apple",
        MOTOROLA: "Motorola",
        DJI: "DJI",
        KODAK: "Kodak",
        MINOLTA: "Minolta",
        "KONICA MINOLTA": "Konica Minolta",
        NOTHING: "Nothing"
    };
    return map[m.toUpperCase()] || m;
}

function cameraName(make, model) {
    let mk = prettyMake(make);
    let md = (model || "").trim();
    if (!md) {
        return mk;
    }
    let up = md.toUpperCase(),
        first = (make || "").trim().toUpperCase().split(/\s+/)[0];
    if (first && up.startsWith(first)) {
        md = mk.split(" ")[0] + md.slice(first.length);
    }
    else if (mk && mk !== "Apple" && !up.startsWith(mk.toUpperCase())) {
        md = mk + " " + md;
    }
    return md.replace(/\s+/g, " ").trim();
}

let MON = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December"
];

function parseExifDate(text) {
    let m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2})/.exec(text || "");
    return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) : null;
}

function fmtDate(d, f) {
    if (!d || isNaN(d)) {
        return "";
    }
    let p = (n) => String(n).padStart(2, "0");
    return (f || "YYYY.MM.DD").replace(
        /YYYY|YY|MMMM|MMM|MM|DD|HH|mm/g,
        (t) =>
            ({
                YYYY: d.getFullYear(),
                YY: String(d.getFullYear()).slice(2),
                MMMM: MON[d.getMonth()],
                MMM: MON[d.getMonth()].slice(0, 3),
                MM: p(d.getMonth() + 1),
                DD: p(d.getDate()),
                HH: p(d.getHours()),
                mm: p(d.getMinutes())
            })[t]
    );
}



// Template fields
function itemData(item, idx, settings, total) {
    let e = item.ex || {};
    let camera = cameraName(e.make, e.model);
    let lens = e.lens || "";
    if (lens && e.model && lens.toUpperCase().startsWith(e.model.toUpperCase())) {
        lens = lens.slice(e.model.length).trim();
    }
    let r1 = (n) => (n >= 10 ? String(Math.round(n)) : String(+n.toFixed(1)));
    let focal = e.fl ? r1(e.fl) + "mm" : "";
    let focal35 = e.fl35 ? e.fl35 + "mm" : "";
    let fnv = e.fn ? String(+e.fn.toFixed(1)) : "";
    let aperture = fnv ? "ƒ/" + fnv : "";
    let fnum = fnv ? "f/" + fnv : "";
    let shutter = "";
    if (e.exp) {
        shutter =
            e.exp >= 1
                ? +e.exp.toFixed(1) + "s"
                : e.exp >= 0.3 && Math.abs(1 / e.exp - Math.round(1 / e.exp)) > 0.05
                  ? +e.exp.toFixed(2) + "s"
                  : "1/" + Math.round(1 / e.exp) + "s";
    }
    let iso = e.iso ? "ISO " + e.iso : "";
    let d = parseExifDate(e.date) || (item.file && item.file.lastModified ? new Date(item.file.lastModified) : null);
    let pad = Math.max(1, +settings.counterPad || 1);
    return {
        camera,
        make: prettyMake(e.make),
        model: e.model || "",
        lens,
        focal,
        focal35,
        aperture,
        fnum,
        shutter,
        iso,
        exposure: [focal, aperture, shutter, iso].filter(Boolean).join("  "),
        date: fmtDate(d, settings.dateFmt),
        year: d ? String(d.getFullYear()) : "",
        time: fmtDate(d, "HH:mm"),
        handle: settings.handle || "",
        film: settings.film || "",
        title: item.title || "",
        place: item.place || "",
        n: String(idx + (+settings.counterStart || 0)).padStart(pad, "0"),
        total: String(total - 1 + (+settings.counterStart || 0)).padStart(pad, "0"),
        file: (item.name || "").replace(/\.[^.]+$/, "")
    };
}

let SEPS = "·|•|\\||—|–|/|,";

let SEP_RE = new RegExp(`(\\s*(?:${SEPS})\\s*)?\\u0000(\\s*(?:${SEPS})\\s*)?`, "g");

function buildLines(tpl, data) {
    let out = [];
    for (let raw of String(tpl).split("\n")) {
        let had = false,
            filled = false;
        let line = raw.replace(/\{(\w+)\}/g, (m, k) => {
            if (!(k in data)) {
                return m;
            }
            had = true;
            let v = data[k];
            if (v != null && v !== "") {
                filled = true;
                return String(v);
            }
            return "\u0000";
        });
        if (had && !filled) {
            continue;
        }
        line = line
            .replace(SEP_RE, (m, a, b) => (a && b ? a : ""))
            .replace(/ {3,}/g, "  ")
            .trim();
        if (line) {
            out.push(line);
        }
    }
    return out;
}



// Image utilities
function resample(src, tw, th) {
    tw = Math.max(1, Math.round(tw));
    th = Math.max(1, Math.round(th));
    let cur = src,
        cw = src.naturalWidth || src.width,
        ch = src.naturalHeight || src.height;
    while (cw / 2 >= tw && ch / 2 >= th) {
        let nw = cw / 2,
            nh = ch / 2;
        if (nw * nh > MAX_AREA) {
            let f = Math.sqrt(MAX_AREA / (cw * ch));
            nw = Math.max(tw, cw * f);
            nh = Math.max(th, ch * f);
        }
        let n = createCanvas(nw, nh),
            nx = n.getContext("2d");
        nx.imageSmoothingQuality = "high";
        nx.drawImage(cur, 0, 0, n.width, n.height);
        if (cur !== src) {
            cur.width = 0;
        }
        cur = n;
        cw = n.width;
        ch = n.height;
    }
    let o = createCanvas(tw, th),
        ox = o.getContext("2d");
    ox.imageSmoothingQuality = "high";
    ox.drawImage(cur, 0, 0, tw, th);
    if (cur !== src) {
        cur.width = 0;
    }
    return o;
}

function rotated(src, rot) {
    if (!rot) {
        return src;
    }
    let w = src.width,
        h = src.height;
    let c = rot % 180 ? createCanvas(h, w) : createCanvas(w, h),
        context = c.getContext("2d");
    context.translate(c.width / 2, c.height / 2);
    context.rotate((rot * Math.PI) / 180);
    context.drawImage(src, -w / 2, -h / 2);
    return c;
}

function avgColor(src) {
    let c = createCanvas(24, 24),
        context = c.getContext("2d", {
            willReadFrequently: true
        });
    context.drawImage(src, 0, 0, 24, 24);
    let d = context.getImageData(0, 0, 24, 24).data;
    let r = 0,
        g = 0,
        b = 0,
        n = 0;
    for (let i = 0; i < d.length; i += 4) {
        r += d[i] * d[i];
        g += d[i + 1] * d[i + 1];
        b += d[i + 2] * d[i + 2];
        n++;
    }
    return [r, g, b].map((v) => Math.round(Math.sqrt(v / n)));
}

function thumbURL(src) {
    let scale = 140 / Math.min(src.width, src.height);
    let c = resample(src, src.width * scale, src.height * scale);
    return c.toDataURL("image/jpeg", 0.8);
}

async function loadImage(file) {
    let url = URL.createObjectURL(file);
    let img = new Image();
    img.decoding = "async";
    img.src = url;
    try {
        await img.decode();
    }
    catch (e) {
        await new Promise((res, rej) => {
            if (img.complete && img.naturalWidth) {
                return res();
            }
            img.onload = res;
            img.onerror = rej;
        }).catch(() => {
            URL.revokeObjectURL(url);
            throw new Error("decode");
        });
    }
    return {
        img,
        url
    };
}

function prevSrc(item) {
    if (item._r !== item.rot) {
        item._rc = rotated(item.prev, item.rot);
        item._r = item.rot;
    }
    return item._rc;
}

function rotDims(item) {
    return item.rot % 180 ? [item.nh, item.nw] : [item.nw, item.nh];
}



// Colour grading
function gradeIsNeutral(grade) {
    if (!grade) {
        return true;
    }
    return !grade.mono && !grade.exposure && !grade.contrast && !grade.warmth && !grade.tint && !grade.saturation && !grade.fade;
}

function gradeKey(grade) {
    return [grade.exposure, grade.contrast, grade.warmth, grade.tint, grade.saturation, grade.fade, grade.mono].join("|");
}

function buildGradeTables(grade) {
    let gain = Math.pow(2, grade.exposure / 50);
    let contrast = 1 + grade.contrast / 100;
    let warmth = grade.warmth / 100,
        tint = grade.tint / 100;
    let lift = (grade.fade / 100) * 0.28;
    let channelGain = [gain * (1 + 0.12 * warmth), gain * (1 - 0.08 * tint), gain * (1 - 0.12 * warmth)];
    let tables = [new Uint8ClampedArray(256), new Uint8ClampedArray(256), new Uint8ClampedArray(256)];
    for (let c = 0; c < 3; c++) {
        for (let v = 0; v < 256; v++) {
            let x = (v / 255) * channelGain[c];
            x = (x - 0.5) * contrast + 0.5;
            x = clamp(x, 0, 1);
            x = lift + x * (1 - lift);
            tables[c][v] = Math.round(x * 255);
        }
    }
    return tables;
}

function gradedSource(src, grade) {
    if (gradeIsNeutral(grade)) {
        return src;
    }
    let key = gradeKey(grade);
    if (src._gradeKey === key && src._graded) {
        return src._graded;
    }
    let out = createCanvas(src.width, src.height),
        context = out.getContext("2d", { willReadFrequently: true });
    context.drawImage(src, 0, 0);
    let image = context.getImageData(0, 0, out.width, out.height),
        d = image.data;
    let [tr, tg, tb] = buildGradeTables(grade);
    let saturation = grade.mono ? -1 : grade.saturation / 100;
    for (let i = 0; i < d.length; i += 4) {
        let r = tr[d[i]],
            g = tg[d[i + 1]],
            b = tb[d[i + 2]];
        if (saturation !== 0) {
            let luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            r = luma + (r - luma) * (1 + saturation);
            g = luma + (g - luma) * (1 + saturation);
            b = luma + (b - luma) * (1 + saturation);
        }
        d[i] = r;
        d[i + 1] = g;
        d[i + 2] = b;
    }
    context.putImageData(image, 0, 0);
    if (src._graded && src._graded !== out) {
        src._graded.width = 0;
    }
    src._gradeKey = key;
    src._graded = out;
    return out;
}

function drawVignette(context, rect, amount) {
    if (amount <= 0 || rect.w <= 0) {
        return;
    }
    let cx = rect.x + rect.w / 2,
        cy = rect.y + rect.h / 2,
        radius = Math.hypot(rect.w, rect.h) / 2;
    let g = context.createRadialGradient(cx, cy, radius * 0.35, cx, cy, radius);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, `rgba(0,0,0,${clamp(amount / 100, 0, 1) * 0.85})`);
    context.save();
    context.beginPath();
    context.rect(rect.x, rect.y, rect.w, rect.h);
    context.clip();
    context.fillStyle = g;
    context.fillRect(rect.x, rect.y, rect.w, rect.h);
    context.restore();
}

function drawLightLeak(context, rect, amount, seed) {
    if (amount <= 0 || rect.w <= 0) {
        return;
    }
    let random = seededRandom(seed + 23);
    let strength = clamp(amount / 100, 0, 1);
    let fromLeft = random() < 0.5;
    let x = fromLeft ? rect.x : rect.x + rect.w,
        y = rect.y + rect.h * (0.15 + random() * 0.7);
    let radius = Math.max(rect.w, rect.h) * (0.45 + random() * 0.25);
    context.save();
    context.beginPath();
    context.rect(rect.x, rect.y, rect.w, rect.h);
    context.clip();
    context.globalCompositeOperation = "screen";
    let g = context.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, `rgba(255,120,40,${0.85 * strength})`);
    g.addColorStop(0.35, `rgba(255,60,30,${0.45 * strength})`);
    g.addColorStop(1, "rgba(255,40,0,0)");
    context.fillStyle = g;
    context.fillRect(rect.x, rect.y, rect.w, rect.h);
    let y2 = rect.y + rect.h * random();
    let g2 = context.createRadialGradient(x, y2, 0, x, y2, radius * 0.5);
    g2.addColorStop(0, `rgba(255,220,120,${0.5 * strength})`);
    g2.addColorStop(1, "rgba(255,200,80,0)");
    context.fillStyle = g2;
    context.fillRect(rect.x, rect.y, rect.w, rect.h);
    context.restore();
}



// Dominant colours
function dominantColors(src, count = 6) {
    let size = 48,
        c = createCanvas(size, size),
        context = c.getContext("2d", { willReadFrequently: true });
    context.drawImage(src, 0, 0, size, size);
    let d = context.getImageData(0, 0, size, size).data;
    let buckets = new Map();
    for (let i = 0; i < d.length; i += 4) {
        let key = ((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4);
        let bucket = buckets.get(key);
        if (!bucket) {
            bucket = { n: 0, r: 0, g: 0, b: 0 };
            buckets.set(key, bucket);
        }
        bucket.n++;
        bucket.r += d[i];
        bucket.g += d[i + 1];
        bucket.b += d[i + 2];
    }
    let ranked = [...buckets.values()]
        .map((b) => ({ n: b.n, rgb: [Math.round(b.r / b.n), Math.round(b.g / b.n), Math.round(b.b / b.n)] }))
        .sort((a, b) => b.n - a.n);
    let picked = [];
    for (let entry of ranked) {
        let distinct = picked.every(
            (p) => Math.hypot(p[0] - entry.rgb[0], p[1] - entry.rgb[1], p[2] - entry.rgb[2]) > 42
        );
        if (distinct) {
            picked.push(entry.rgb);
        }
        if (picked.length >= count) {
            break;
        }
    }
    // darkest to lightest reads best as a strip
    picked.sort((a, b) => a[0] * 0.3 + a[1] * 0.59 + a[2] * 0.11 - (b[0] * 0.3 + b[1] * 0.59 + b[2] * 0.11));
    return picked;
}

function rgbHex(c) {
    return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
}



// Layout + compositing
function slideDims(settings, slideWidth) {
    return {
        w: Math.round(slideWidth),
        h: Math.round(slideWidth * RATIOS[settings.aspect])
    };
}

function splitN(item, settings) {
    let m = item.split === "inherit" ? settings.split : item.split;
    if (m === "off") {
        return 1;
    }
    if (m === "auto") {
        let { w, h } = slideDims(settings, 1080);
        let [iw, ih] = rotDims(item);
        return clamp(Math.round(iw / ih / (w / h)), 1, 4);
    }
    return clamp(+m || 1, 1, 6);
}

function layout(iw, ih, settings, item, slideWidth, n) {
    let { w, h } = slideDims(settings, slideWidth);
    let W = w * n,
        H = h,
        k = slideWidth / 1080;
    let px = (settings.padX / 100) * slideWidth,
        pt = (settings.padTop / 100) * slideWidth,
        pb = (settings.padBottom / 100) * slideWidth;
    let area = {
        x: px,
        y: pt,
        w: Math.max(1, W - 2 * px),
        h: Math.max(1, H - pt - pb)
    };
    let frameSettings = settings.frame || FRAME_DEF;
    let photoWindow = frameWindow(frameSettings, iw, ih);
    let box, card = null, insets = null;
    if (photoWindow) {
        // card-style frames: fit the whole card in the area, the photo fills the window
        let ww = Math.min(area.w / (1 + 2 * photoWindow.s), area.h / (1 / photoWindow.ar + photoWindow.t + photoWindow.b));
        let wh = ww / photoWindow.ar;
        let cw = ww * (1 + 2 * photoWindow.s),
            ch = wh + ww * (photoWindow.t + photoWindow.b);
        card = {
            x: area.x + (area.w - cw) / 2,
            y: area.y + (area.h - ch) / 2,
            w: cw,
            h: ch
        };
        box = {
            x: card.x + ww * photoWindow.s,
            y: card.y + ww * photoWindow.t,
            w: ww,
            h: wh
        };
    }
    else {
        insets = frameInsets(frameSettings, k);
        box = {
            x: area.x + insets.l,
            y: area.y + insets.t,
            w: Math.max(1, area.w - insets.l - insets.r),
            h: Math.max(1, area.h - insets.t - insets.b)
        };
    }
    let cover = photoWindow ? true : settings.fit === "cover";
    let base = cover ? Math.max(box.w / iw, box.h / ih) : Math.min(box.w / iw, box.h / ih);
    let sc = base * item.zoom;
    let dw = iw * sc,
        dh = ih * sc;
    let dx = box.x + (box.w - dw) * item.fx,
        dy = box.y + (box.h - dh) * item.fy;
    let x0 = Math.max(dx, box.x),
        y0 = Math.max(dy, box.y),
        x1 = Math.min(dx + dw, box.x + box.w),
        y1 = Math.min(dy + dh, box.y + box.h);
    let vis = {
        x: x0,
        y: y0,
        w: Math.max(0, x1 - x0),
        h: Math.max(0, y1 - y0)
    };
    let outer = card || inflateRect(vis, insets.t, insets.r, insets.b, insets.l);
    return {
        W,
        H,
        w,
        h,
        k,
        n,
        area,
        box,
        sc,
        dx,
        dy,
        dw,
        dh,
        vis,
        outer
    };
}

function traceRoundedRect(context, b, r) {
    context.beginPath();
    if (r <= 0) {
        context.rect(b.x, b.y, b.w, b.h);
        return;
    }
    if (context.roundRect) {
        context.roundRect(b.x, b.y, b.w, b.h, r);
        return;
    }
    context.moveTo(b.x + r, b.y);
    context.arcTo(b.x + b.w, b.y, b.x + b.w, b.y + b.h, r);
    context.arcTo(b.x + b.w, b.y + b.h, b.x, b.y + b.h, r);
    context.arcTo(b.x, b.y + b.h, b.x, b.y, r);
    context.arcTo(b.x, b.y, b.x + b.w, b.y, r);
    context.closePath();
}

let CAN_FILTER = (() => {
    try {
        let c = document.createElement("canvas").getContext("2d");
        if (typeof c.filter !== "string") {
            return false;
        }
        c.filter = "blur(2px)";
        return c.filter === "blur(2px)";
    }
    catch (e) {
        return false;
    }
})();

function coverRect(iw, ih, W, H, over = 1) {
    let sc = Math.max(W / iw, H / ih) * over;
    let w = iw * sc,
        h = ih * sc;
    return [(W - w) / 2, (H - h) / 2, w, h];
}

function blurCover(context, src, W, H, rad) {
    rad = Math.max(1, rad);
    // draw from a small copy: much faster, and the blur hides the softness anyway
    let f = Math.max(1, rad / 6);
    let sw = Math.max(8, Math.round(W / f)),
        sh = Math.max(8, Math.round(H / f));
    let a = createCanvas(sw, sh),
        ax = a.getContext("2d");
    ax.imageSmoothingQuality = "high";
    let over = 1 + (4 * rad) / Math.min(W, H);
    ax.drawImage(src, ...coverRect(src.width, src.height, sw, sh, over));
    context.save();
    context.imageSmoothingQuality = "high";
    if (CAN_FILTER) {
        context.filter = `blur(${rad}px)`;
        context.drawImage(a, -rad * 2, -rad * 2, W + rad * 4, H + rad * 4);
    }
    else {
        let t = createCanvas(Math.max(4, sw / 4), Math.max(4, sh / 4)),
            tx = t.getContext("2d");
        tx.imageSmoothingQuality = "high";
        tx.drawImage(a, 0, 0, t.width, t.height);
        let m = createCanvas(t.width * 3, t.height * 3),
            mx2 = m.getContext("2d");
        mx2.imageSmoothingQuality = "high";
        mx2.drawImage(t, 0, 0, m.width, m.height);
        context.drawImage(m, 0, 0, W, H);
    }
    context.restore();
}

function rgbStr(c) {
    return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function toneColor(c, tone) {
    let t = clamp(tone / 100, -1, 1) * 0.9,
        tgt = t > 0 ? 0 : 255,
        a = Math.abs(t);
    return rgbStr(c.map((v) => Math.round(v + (tgt - v) * a)));
}

function drawBg(context, settings, geometry, src, item) {
    let { W, H } = geometry;
    if (settings.bgMode === "gradient") {
        let g = context.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, settings.bgColor);
        g.addColorStop(1, settings.bgColor2);
        context.fillStyle = g;
        context.fillRect(0, 0, W, H);
        return;
    }
    if (settings.bgMode === "dominant") {
        let colors = item.palette || [],
            pick = colors.length ? colors[clamp((settings.bgDominant || 1) - 1, 0, colors.length - 1)] : item.avg;
        context.fillStyle = toneColor(pick, settings.bgTone);
        context.fillRect(0, 0, W, H);
        return;
    }
    if (settings.bgMode === "average") {
        context.fillStyle = toneColor(item.avg, settings.bgTone);
        context.fillRect(0, 0, W, H);
        return;
    }
    if (settings.bgMode === "blur") {
        context.fillStyle = rgbStr(item.avg);
        context.fillRect(0, 0, W, H);
        blurCover(context, src, W, H, settings.bgBlur * geometry.k);
        let t = settings.bgTone / 100;
        if (t > 0) {
            context.fillStyle = `rgba(0,0,0,${t * 0.85})`;
            context.fillRect(0, 0, W, H);
        }
        else if (t < 0) {
            context.fillStyle = `rgba(255,255,255,${-t * 0.85})`;
            context.fillRect(0, 0, W, H);
        }
        return;
    }
    context.fillStyle = settings.bgColor;
    context.fillRect(0, 0, W, H);
}

let NOISE = null;

function noiseTile() {
    if (NOISE) {
        return NOISE;
    }
    let S2 = 160,
        c = createCanvas(S2, S2),
        context = c.getContext("2d"),
        d = context.createImageData(S2, S2);
    for (let i = 0; i < d.data.length; i += 4) {
        let v = 128 + (Math.random() - 0.5) * 230;
        d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
        d.data[i + 3] = 255;
    }
    context.putImageData(d, 0, 0);
    return (NOISE = c);
}

function grain(context, geometry, amt) {
    context.save();
    context.globalCompositeOperation = "overlay";
    context.globalAlpha = clamp(amt / 100, 0, 1) * 0.55;
    let p = context.createPattern(noiseTile(), "repeat");
    if (geometry.k > 1.05 && p.setTransform && window.DOMMatrix) {
        p.setTransform(new DOMMatrix().scale(geometry.k));
    }
    context.fillStyle = p;
    context.fillRect(0, 0, geometry.W, geometry.H);
    context.restore();
}

let HAS_LS = typeof CanvasRenderingContext2D !== "undefined" && "letterSpacing" in CanvasRenderingContext2D.prototype;

function fontString(t, px) {
    let fam = t.font === "system-ui" ? "system-ui" : `"${t.font}"`;
    return `${t.italic ? "italic " : ""}${t.weight} ${px}px ${fam}, system-ui, sans-serif`;
}

function drawLine(context, text, xa, y, align, track) {
    if (!track) {
        context.textAlign = align;
        context.fillText(text, xa, y);
        return;
    }
    if (HAS_LS) {
        context.letterSpacing = track + "px";
        let w = context.measureText(text).width - track;
        context.textAlign = "left";
        context.fillText(text, align === "left" ? xa : align === "right" ? xa - w : xa - w / 2, y);
        context.letterSpacing = "0px";
        return;
    }
    let ch = [...text],
        ws = ch.map((c) => context.measureText(c).width);
    let w = ws.reduce((a, b) => a + b, 0) + track * (ch.length - 1);
    let cx = align === "left" ? xa : align === "right" ? xa - w : xa - w / 2;
    context.textAlign = "left";
    ch.forEach((c, i) => {
        context.fillText(c, cx, y);
        cx += ws[i] + track;
    });
}

function drawText(context, style, data, geometry) {
    if (!style || !style.on || !style.tpl) {
        return;
    }
    let lines = buildLines(style.tpl, data);
    if (!lines.length) {
        return;
    }
    if (style.upper) {
        lines = lines.map((l) => l.toUpperCase());
    }
    let k = geometry.k,
        size = style.size * k,
        lh = size * style.lh,
        track = (style.tracking / 100) * size,
        gap = style.gap * k;
    context.save();
    context.font = fontString(style, size);
    context.fillStyle = style.color;
    context.globalAlpha = clamp(style.opacity / 100, 0, 1);
    context.textBaseline = "alphabetic";
    let capH = context.measureText("H").actualBoundingBoxAscent || size * 0.72;
    let blockH = (lines.length - 1) * lh + capH;
    let visible =
        geometry.outer.w > 0 && geometry.outer.h > 0
            ? {
                  ...geometry.outer
              }
            : {
                  ...geometry.box
              };
    if (geometry.n > 1 && style.align === "center") {
        // keep centred text off the seams: centre it on the last slide
        let sx = geometry.w * (geometry.n - 1),
            x0 = Math.max(visible.x, sx),
            x1 = Math.min(visible.x + visible.w, geometry.W);
        if (x1 > x0) {
            visible = {
                ...visible,
                x: x0,
                w: x1 - x0
            };
        }
    }
    let xa = style.align === "left" ? visible.x : style.align === "right" ? visible.x + visible.w : visible.x + visible.w / 2;
    let top;
    if (style.zone === "overlay") {
        xa += style.align === "left" ? gap : style.align === "right" ? -gap : 0;
        top = style.vert === "top" ? visible.y + gap : visible.y + visible.h - gap - blockH;
        if (style.shadow) {
            context.shadowColor = "rgba(0,0,0,.55)";
            context.shadowBlur = 16 * k;
            context.shadowOffsetY = 1 * k;
        }
    }
    else if (style.vert === "bottom") {
        let a = visible.y + visible.h,
            b = geometry.H;
        top = style.place === "hug" ? a + gap : style.place === "edge" ? b - gap - blockH : a + (b - a - blockH) / 2;
    }
    else {
        let a = 0,
            b = visible.y;
        top = style.place === "hug" ? b - gap - blockH : style.place === "edge" ? a + gap : a + (b - a - blockH) / 2;
    }
    lines.forEach((ln, i) => drawLine(context, ln, xa, top + capH + i * lh, style.align, track));
    context.restore();
}

// Frames
function hashString(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

function seededRandom(seed) {
    let a = seed >>> 0;
    return function () {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function inflateRect(rect, top, right = top, bottom = top, left = right) {
    return {
        x: rect.x - left,
        y: rect.y - top,
        w: rect.w + left + right,
        h: rect.h + top + bottom
    };
}

function frameInsets(frameSettings, k) {
    let f = frameSettings;
    let all = (a) => ({ t: a, r: a, b: a, l: a });
    switch (f.type) {
        case "card": {
            let a = f.cardSize * k;
            return { t: a, r: a, b: a + f.cardBottom * k, l: a };
        }
        case "keyline": {
            return all((f.lineGap + f.lineWidth) * f.lineCount * k);
        }
        case "gallery": {
            let a = (f.mouldingWidth + f.matWidth) * k;
            return { t: a, r: a, b: a + f.matBottom * k, l: a };
        }
        case "film": {
            let band = f.filmSize * k,
                side = band * 0.28;
            if (f.filmVertical) {
                return { t: side, r: band, b: side, l: band };
            }
            return { t: band, r: side, b: band, l: side };
        }
        case "carrier": {
            return all(f.carrierSize * k);
        }
        case "deckle": {
            return all(f.deckleSize * k);
        }
        case "scrapbook": {
            return all(f.paperSize * k);
        }
        case "toy": {
            return all(f.toySize * k);
        }
        case "stamp": {
            return all(f.stampSize * k);
        }
        default: {
            return all(0);
        }
    }
}

// Card-style frames have a fixed photo window inside the card
function frameWindow(frameSettings, iw, ih) {
    let f = frameSettings;
    if (f.type === "instant") {
        let variant = f.instant;
        if (variant === "auto") {
            let ar = iw / ih;
            variant = ar > 1.15 ? "wide" : ar < 0.87 ? "mini" : "square";
        }
        return INSTANT_CARDS[variant] || INSTANT_CARDS[600];
    }
    if (f.type === "slide") {
        if (iw >= ih) {
            return { ar: 1.5, s: 0.194, t: 0.361, b: 0.361 };
        }
        return { ar: 2 / 3, s: 0.5417, t: 0.2917, b: 0.2917 };
    }
    return null;
}

function imageRadiusFor(settings, geometry) {
    let f = settings.frame,
        visible = geometry.vis,
        limit = Math.min(visible.w / 2, visible.h / 2);
    if (f.type === "slide") {
        return Math.min(f.slideRadius * geometry.k, limit);
    }
    if (["none", "card", "keyline", "gallery", "scrapbook", "viewfinder", "label"].includes(f.type)) {
        return Math.min(settings.radius * geometry.k, limit);
    }
    return 0;
}

function tracePolygon(context, points) {
    context.beginPath();
    context.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) {
        context.lineTo(points[i][0], points[i][1]);
    }
    context.closePath();
}

// The four mitred pieces between an outer and an inner rectangle
function mitredSides(outer, inner) {
    let o = outer,
        i = inner;
    return {
        top: [
            [o.x, o.y],
            [o.x + o.w, o.y],
            [i.x + i.w, i.y],
            [i.x, i.y]
        ],
        right: [
            [o.x + o.w, o.y],
            [o.x + o.w, o.y + o.h],
            [i.x + i.w, i.y + i.h],
            [i.x + i.w, i.y]
        ],
        bottom: [
            [o.x + o.w, o.y + o.h],
            [o.x, o.y + o.h],
            [i.x, i.y + i.h],
            [i.x + i.w, i.y + i.h]
        ],
        left: [
            [o.x, o.y + o.h],
            [o.x, o.y],
            [i.x, i.y],
            [i.x, i.y + i.h]
        ]
    };
}

function traceDeckle(context, frameSettings, outer, k, seed) {
    let f = frameSettings,
        o = outer,
        random = seededRandom(seed + 7);
    let wave = Math.max(4, f.deckleWave * k);
    let corners = [
        [o.x, o.y],
        [o.x + o.w, o.y],
        [o.x + o.w, o.y + o.h],
        [o.x, o.y + o.h]
    ];
    context.beginPath();
    context.moveTo(o.x, o.y);
    for (let side = 0; side < 4; side++) {
        let [ax, ay] = corners[side],
            [bx, by] = corners[(side + 1) % 4];
        let length = Math.hypot(bx - ax, by - ay),
            count = Math.max(1, Math.round(length / wave));
        let ux = (bx - ax) / length,
            uy = (by - ay) / length;
        let nx = uy,
            ny = -ux;
        for (let i = 0; i < count; i++) {
            let tEnd = (i + 1) / count,
                tMid = (i + 0.5) / count;
            let ex = ax + (bx - ax) * tEnd,
                ey = ay + (by - ay) * tEnd;
            let mx = ax + (bx - ax) * tMid,
                my = ay + (by - ay) * tMid;
            if (f.deckleEdge === "scallop") {
                context.quadraticCurveTo(mx + nx * wave * 0.5, my + ny * wave * 0.5, ex, ey);
            }
            else {
                let offset = (random() - 0.4) * wave * 0.55;
                context.lineTo(mx + nx * offset, my + ny * offset);
                if (i < count - 1) {
                    let offsetEnd = (random() - 0.4) * wave * 0.4;
                    context.lineTo(ex + nx * offsetEnd, ey + ny * offsetEnd);
                }
                else {
                    context.lineTo(ex, ey);
                }
            }
        }
    }
    context.closePath();
}

// The outline used for the drop shadow
function traceFrameShape(context, frameSettings, geometry, seed) {
    let f = frameSettings,
        o = geometry.outer,
        k = geometry.k;
    switch (f.type) {
        case "none":
        case "label":
        case "viewfinder": {
            traceRoundedRect(context, geometry.vis, geometry.imageRadius);
            break;
        }
        case "card": {
            traceRoundedRect(context, o, Math.min(f.cardRadius * k, o.w / 2, o.h / 2));
            break;
        }
        case "instant": {
            traceRoundedRect(context, o, o.w * 0.012);
            break;
        }
        case "slide": {
            traceRoundedRect(context, o, o.w * 0.05);
            break;
        }
        case "deckle": {
            traceDeckle(context, f, o, k, seed);
            break;
        }
        default: {
            traceRoundedRect(context, o, 0);
        }
    }
}

function applyTone(context, rect, amount, color) {
    if (amount <= 0) {
        return;
    }
    context.save();
    context.beginPath();
    context.rect(rect.x, rect.y, rect.w, rect.h);
    context.clip();
    context.globalAlpha = clamp(amount / 100, 0, 1);
    context.globalCompositeOperation = "color";
    context.fillStyle = color;
    context.fillRect(rect.x, rect.y, rect.w, rect.h);
    context.globalAlpha = clamp(amount / 100, 0, 1) * 0.22;
    context.globalCompositeOperation = "source-over";
    context.fillStyle = "#fff4e0";
    context.fillRect(rect.x, rect.y, rect.w, rect.h);
    context.restore();
}

function drawWoodGrain(context, rect, horizontal, strength, random, k) {
    let across = horizontal ? rect.h : rect.w,
        along = horizontal ? rect.w : rect.h;
    let count = Math.max(6, Math.round(across / (2.2 * k)));
    for (let i = 0; i < count; i++) {
        let position = random() * across,
            wobble = (1 + random() * 3) * k,
            period = (80 + random() * 260) * k,
            phase = random() * 6.28;
        context.beginPath();
        for (let s = 0; s <= along; s += 12 * k) {
            let offset = position + Math.sin(s / period + phase) * wobble;
            let x = horizontal ? rect.x + s : rect.x + offset,
                y = horizontal ? rect.y + offset : rect.y + s;
            if (s === 0) {
                context.moveTo(x, y);
            }
            else {
                context.lineTo(x, y);
            }
        }
        let dark = random() < 0.7;
        context.strokeStyle = dark ? `rgba(40,20,6,${strength * random()})` : `rgba(255,235,200,${strength * 0.6 * random()})`;
        context.lineWidth = (0.5 + random() * 1.6) * k;
        context.stroke();
    }
}

function drawGallery(context, frameSettings, geometry, seed) {
    let f = frameSettings,
        k = geometry.k,
        o = geometry.outer;
    let mw = f.mouldingWidth * k;
    let inner = { x: o.x + mw, y: o.y + mw, w: o.w - 2 * mw, h: o.h - 2 * mw };
    context.fillStyle = f.matColor;
    context.fillRect(inner.x, inner.y, inner.w, inner.h);
    if (mw <= 0) {
        return;
    }
    let moulding = MOULDINGS[f.moulding] || MOULDINGS.black;
    let sides = mitredSides(o, inner);
    let light = { top: 0.16, left: 0.06, right: -0.08, bottom: -0.2 };
    let random = seededRandom(seed + 3);
    for (let side of ["top", "right", "bottom", "left"]) {
        let horizontal = side === "top" || side === "bottom";
        let band =
            side === "top"
                ? { x: o.x, y: o.y, w: o.w, h: mw }
                : side === "bottom"
                  ? { x: o.x, y: o.y + o.h - mw, w: o.w, h: mw }
                  : side === "left"
                    ? { x: o.x, y: o.y, w: mw, h: o.h }
                    : { x: o.x + o.w - mw, y: o.y, w: mw, h: o.h };
        context.save();
        tracePolygon(context, sides[side]);
        context.clip();
        // gradient runs from the outer edge to the inner lip
        let g;
        if (side === "top") {
            g = context.createLinearGradient(0, band.y, 0, band.y + mw);
        }
        else if (side === "bottom") {
            g = context.createLinearGradient(0, band.y + mw, 0, band.y);
        }
        else if (side === "left") {
            g = context.createLinearGradient(band.x, 0, band.x + mw, 0);
        }
        else {
            g = context.createLinearGradient(band.x + mw, 0, band.x, 0);
        }
        if (moulding.metal) {
            g.addColorStop(0, moulding.metal[0]);
            g.addColorStop(0.35, moulding.metal[1]);
            g.addColorStop(0.62, moulding.metal[2]);
            g.addColorStop(0.85, moulding.metal[3]);
            g.addColorStop(1, moulding.metal[0]);
            context.fillStyle = g;
            context.fillRect(band.x, band.y, band.w, band.h);
        }
        else {
            context.fillStyle = moulding.base;
            context.fillRect(band.x, band.y, band.w, band.h);
            if (moulding.grain) {
                drawWoodGrain(context, band, horizontal, moulding.grain, random, k);
            }
            g.addColorStop(0, "rgba(0,0,0,0.18)");
            g.addColorStop(0.3, `rgba(255,255,255,${moulding.sheen})`);
            g.addColorStop(0.75, "rgba(0,0,0,0)");
            g.addColorStop(1, "rgba(0,0,0,0.35)");
            context.fillStyle = g;
            context.fillRect(band.x, band.y, band.w, band.h);
        }
        let l = light[side];
        context.fillStyle = l > 0 ? `rgba(255,255,255,${l})` : `rgba(0,0,0,${-l})`;
        context.fillRect(band.x, band.y, band.w, band.h);
        context.restore();
    }
    // shadow the moulding casts onto the mat
    context.save();
    context.beginPath();
    context.rect(inner.x, inner.y, inner.w, inner.h);
    context.clip();
    context.beginPath();
    let ring = inflateRect(inner, 60 * k);
    context.rect(ring.x, ring.y, ring.w, ring.h);
    context.rect(inner.x, inner.y, inner.w, inner.h);
    context.shadowColor = "rgba(0,0,0,0.38)";
    context.shadowBlur = 12 * k;
    context.shadowOffsetY = 3 * k;
    context.fillStyle = "#000";
    context.fill("evenodd");
    context.restore();
}

function drawGalleryOver(context, frameSettings, geometry) {
    let f = frameSettings,
        k = geometry.k,
        visible = geometry.vis,
        o = geometry.outer;
    if (f.bevel && f.matWidth > 0) {
        let bw = Math.max(2, 5 * k);
        let sides = mitredSides(inflateRect(visible, bw), visible);
        let tones = {
            top: "rgba(255,255,255,0.96)",
            left: "rgba(246,244,239,0.96)",
            right: "rgba(222,219,212,0.96)",
            bottom: "rgba(204,200,192,0.96)"
        };
        for (let side of ["top", "right", "bottom", "left"]) {
            context.fillStyle = tones[side];
            tracePolygon(context, sides[side]);
            context.fill();
        }
    }
    if (f.glare) {
        let mw = f.mouldingWidth * k;
        let inner = { x: o.x + mw, y: o.y + mw, w: o.w - 2 * mw, h: o.h - 2 * mw };
        let g = context.createLinearGradient(inner.x, inner.y, inner.x + inner.w, inner.y + inner.h);
        g.addColorStop(0, "rgba(255,255,255,0)");
        g.addColorStop(0.38, "rgba(255,255,255,0.09)");
        g.addColorStop(0.46, "rgba(255,255,255,0.02)");
        g.addColorStop(0.6, "rgba(255,255,255,0.06)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        context.fillStyle = g;
        context.fillRect(inner.x, inner.y, inner.w, inner.h);
    }
}

function edgeInkFor(frameSettings) {
    let f = frameSettings;
    if (f.edgeInk && f.edgeInk !== "auto" && EDGE_INKS[f.edgeInk]) {
        return EDGE_INKS[f.edgeInk];
    }
    if (f.type === "carrier") {
        return EDGE_INKS.amber;
    }
    return (FILM_STOCKS[f.stock] || FILM_STOCKS.bw).ink;
}

function frameNumberLabel(data) {
    let number = parseInt(data.n, 10);
    if (isNaN(number)) {
        number = 1;
    }
    return `${number}  ▸  ${number}A`;
}

function drawFilmStrip(context, frameSettings, geometry, data) {
    let f = frameSettings,
        k = geometry.k,
        o = geometry.outer;
    let stock = FILM_STOCKS[f.stock] || FILM_STOCKS.bw;
    // drawn as a horizontal strip, then turned for vertical strips
    let length = f.filmVertical ? o.h : o.w,
        across = f.filmVertical ? o.w : o.h;
    let layer = createCanvas(length, across),
        lc = layer.getContext("2d");
    let band = f.filmSize * k;
    lc.fillStyle = stock.base;
    lc.fillRect(0, 0, layer.width, layer.height);
    if (f.stock === "color") {
        let g = lc.createLinearGradient(0, 0, layer.width, 0);
        g.addColorStop(0, "rgba(90,30,0,0.12)");
        g.addColorStop(0.5, "rgba(255,200,140,0.06)");
        g.addColorStop(1, "rgba(90,30,0,0.14)");
        lc.fillStyle = g;
        lc.fillRect(0, 0, layer.width, layer.height);
    }
    let holeH = band * 0.36,
        holeW = holeH * 0.72,
        pitch = holeH * 1.7;
    let holeTop = band * 0.2,
        holeBottom = across - band * 0.2 - holeH;
    if (f.holes) {
        lc.globalCompositeOperation = "destination-out";
        lc.fillStyle = "#000";
        for (let x = pitch * 0.35; x + holeW < length; x += pitch) {
            traceRoundedRect(lc, { x, y: holeTop, w: holeW, h: holeH }, holeH * 0.18);
            lc.fill();
            traceRoundedRect(lc, { x, y: holeBottom, w: holeW, h: holeH }, holeH * 0.18);
            lc.fill();
        }
        lc.globalCompositeOperation = "source-over";
    }
    // edge print sits between the perforations and the picture
    let textCentre = f.holes ? holeTop + holeH + (band - holeTop - holeH) / 2 : band / 2;
    let size = band * 0.17;
    lc.fillStyle = edgeInkFor(f);
    lc.font = `700 ${size}px "IBM Plex Mono", ui-monospace, monospace`;
    lc.textBaseline = "middle";
    lc.textAlign = "left";
    if (f.edgeText) {
        let text = f.edgeText.toUpperCase(),
            width = lc.measureText(text).width;
        let spacing = Math.max(width * 1.9, 460 * k);
        for (let x = length * 0.06; x + width < length; x += spacing) {
            lc.fillText(text, x, textCentre);
        }
    }
    if (f.frameNumbers) {
        let label = frameNumberLabel(data),
            width = lc.measureText(label).width;
        for (let x = length * 0.1; x + width < length; x += Math.max(width * 2.6, length * 0.5)) {
            lc.fillText(label, x, across - textCentre);
        }
    }
    if (!f.filmVertical) {
        context.drawImage(layer, o.x, o.y);
    }
    else {
        context.save();
        context.translate(o.x + o.w, o.y);
        context.rotate(Math.PI / 2);
        context.drawImage(layer, 0, 0);
        context.restore();
    }
    layer.width = 0;
}

function drawCarrier(context, frameSettings, geometry, data) {
    let f = frameSettings,
        k = geometry.k,
        o = geometry.outer;
    let layer = createCanvas(o.w, o.h),
        lc = layer.getContext("2d");
    let border = f.carrierSize * k;
    lc.fillStyle = f.carrierColor;
    lc.fillRect(0, 0, layer.width, layer.height);
    if (f.notches) {
        // the notch code you get on the edge of sheet film
        let depth = border * 0.45,
            size = border * 0.5;
        lc.globalCompositeOperation = "destination-out";
        lc.fillStyle = "#000";
        let x = layer.width;
        tracePolygon(lc, [
            [x, border * 1.4],
            [x - depth, border * 1.4 + size * 0.5],
            [x, border * 1.4 + size]
        ]);
        lc.fill();
        lc.fillRect(x - depth * 0.8, border * 1.4 + size * 1.5, depth, size * 0.6);
        lc.beginPath();
        lc.arc(x, border * 1.4 + size * 2.9, depth * 0.55, 0, Math.PI * 2);
        lc.fill();
        lc.globalCompositeOperation = "source-over";
    }
    let size = Math.min(border * 0.36, 22 * k);
    lc.fillStyle = edgeInkFor(f);
    lc.font = `700 ${size}px "IBM Plex Mono", ui-monospace, monospace`;
    lc.textBaseline = "middle";
    if (f.edgeText) {
        lc.textAlign = "left";
        lc.fillText(f.edgeText.toUpperCase(), border * 1.2, border / 2);
    }
    if (f.frameNumbers) {
        lc.textAlign = "right";
        lc.fillText(frameNumberLabel(data), layer.width - border * 1.2, layer.height - border / 2);
    }
    context.drawImage(layer, o.x, o.y);
    layer.width = 0;
}

// Filed-out negative carrier: a ragged black edge that bites into the picture
function drawCarrierEdge(context, frameSettings, geometry, seed) {
    let f = frameSettings,
        k = geometry.k,
        v = geometry.vis;
    let depth = (f.roughness / 100) * 26 * k + 1.5 * k,
        step = 5 * k;
    let random = seededRandom(seed + 11);
    let points = [];
    let noise = 0;
    function walk(ax, ay, bx, by, nx, ny) {
        let length = Math.hypot(bx - ax, by - ay),
            count = Math.max(2, Math.round(length / step));
        for (let i = 0; i < count; i++) {
            let t = i / count;
            noise = noise * 0.62 + random() * 0.38;
            let bite = random() < 0.03 ? random() * 1.8 : 0;
            let offset = depth * (0.25 + noise * 0.75 + bite);
            points.push([ax + (bx - ax) * t + nx * offset, ay + (by - ay) * t + ny * offset]);
        }
    }
    walk(v.x, v.y, v.x + v.w, v.y, 0, 1);
    walk(v.x + v.w, v.y, v.x + v.w, v.y + v.h, -1, 0);
    walk(v.x + v.w, v.y + v.h, v.x, v.y + v.h, 0, -1);
    walk(v.x, v.y + v.h, v.x, v.y, 1, 0);
    context.save();
    context.beginPath();
    context.rect(v.x, v.y, v.w, v.h);
    context.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) {
        context.lineTo(points[i][0], points[i][1]);
    }
    context.closePath();
    context.fillStyle = f.carrierColor;
    context.fill("evenodd");
    context.restore();
}

function drawInstant(context, frameSettings, geometry, seed) {
    let f = frameSettings,
        o = geometry.outer;
    context.save();
    traceFrameShape(context, f, geometry, seed);
    context.fillStyle = f.instantColor;
    context.fill();
    context.clip();
    let g = context.createLinearGradient(0, o.y, 0, o.y + o.h);
    g.addColorStop(0, "rgba(255,255,255,0.04)");
    g.addColorStop(1, "rgba(0,0,0,0.025)");
    context.fillStyle = g;
    context.fillRect(o.x, o.y, o.w, o.h);
    context.restore();
}

function drawInstantOver(context, frameSettings, geometry, data) {
    let f = frameSettings,
        k = geometry.k,
        o = geometry.outer,
        v = geometry.vis;
    context.save();
    context.strokeStyle = "rgba(0,0,0,0.22)";
    context.lineWidth = Math.max(1, 1.5 * k);
    context.strokeRect(v.x, v.y, v.w, v.h);
    context.restore();
    let lines = buildLines(f.instantText || "", data);
    if (!lines.length) {
        return;
    }
    let chinTop = v.y + v.h,
        chinHeight = o.y + o.h - chinTop;
    let size = Math.min(f.instantSize * k, chinHeight * 0.42);
    let style = { font: f.instantFont, weight: 400, italic: false };
    context.save();
    context.font = fontString(style, size);
    context.fillStyle = f.instantInk;
    context.textBaseline = "middle";
    context.textAlign = "left";
    let shown = lines.slice(0, 2),
        lineHeight = size * 1.15;
    let first = chinTop + chinHeight / 2 - ((shown.length - 1) * lineHeight) / 2;
    shown.forEach((line, i) => context.fillText(line, v.x + v.w * 0.03, first + i * lineHeight, v.w * 0.94));
    context.restore();
}

function drawSlideMount(context, frameSettings, geometry, data, seed) {
    let f = frameSettings,
        k = geometry.k,
        o = geometry.outer,
        v = geometry.vis;
    context.save();
    traceFrameShape(context, f, geometry, seed);
    context.fillStyle = f.slideColor;
    context.fill();
    // pressed panel around the window
    let pad = o.w * 0.035;
    let panel = inflateRect(v, pad);
    traceRoundedRect(context, panel, pad * 0.8);
    context.fillStyle = "rgba(0,0,0,0.035)";
    context.fill();
    context.strokeStyle = "rgba(0,0,0,0.08)";
    context.lineWidth = Math.max(1, 1.5 * k);
    context.stroke();
    // labels
    let size = o.w * 0.04;
    context.font = `600 ${size}px "Space Grotesk", system-ui, sans-serif`;
    context.fillStyle = f.slideInk;
    context.textBaseline = "middle";
    let topLine = buildLines(f.slideTop || "", data)[0],
        bottomLine = buildLines(f.slideBottom || "", data)[0];
    if (topLine) {
        drawLine(context, topLine.toUpperCase(), o.x + o.w / 2, (o.y + panel.y) / 2, "center", size * 0.14);
    }
    if (bottomLine) {
        drawLine(context, bottomLine.toUpperCase(), o.x + o.w / 2, (panel.y + panel.h + o.y + o.h) / 2, "center", size * 0.14);
    }
    context.restore();
}

function drawTape(context, cx, cy, width, height, angle, color, random, k) {
    context.save();
    context.translate(cx, cy);
    context.rotate(angle);
    let teeth = 7,
        tooth = height / teeth,
        jag = height * 0.07;
    context.beginPath();
    context.moveTo(-width / 2, -height / 2);
    context.lineTo(width / 2, -height / 2);
    for (let i = 1; i <= teeth; i++) {
        context.lineTo(width / 2 + (i % 2 ? jag : -jag * random()), -height / 2 + i * tooth);
    }
    context.lineTo(-width / 2, height / 2);
    for (let i = teeth - 1; i >= 0; i--) {
        context.lineTo(-width / 2 + (i % 2 ? -jag : jag * random()), -height / 2 + i * tooth);
    }
    context.closePath();
    context.shadowColor = "rgba(0,0,0,0.18)";
    context.shadowBlur = 6 * k;
    context.shadowOffsetY = 2 * k;
    context.globalAlpha = 0.84;
    context.fillStyle = color;
    context.fill();
    context.shadowColor = "transparent";
    let g = context.createLinearGradient(0, -height / 2, 0, height / 2);
    g.addColorStop(0, "rgba(255,255,255,0.28)");
    g.addColorStop(0.5, "rgba(255,255,255,0.04)");
    g.addColorStop(1, "rgba(0,0,0,0.06)");
    context.fillStyle = g;
    context.fill();
    context.restore();
}

function drawDecoration(context, frameSettings, geometry, seed) {
    let f = frameSettings,
        k = geometry.k,
        o = geometry.outer;
    let random = seededRandom(seed + 5);
    let tapeHeight = Math.max(30 * k, o.w * 0.075);
    if (f.deco === "tape") {
        let angle = ((random() - 0.5) * 6 * Math.PI) / 180;
        drawTape(context, o.x + o.w / 2, o.y, o.w * 0.32, tapeHeight, angle, f.decoColor, random, k);
    }
    else if (f.deco === "tapes") {
        let width = o.w * 0.24,
            inset = tapeHeight * 0.55;
        drawTape(context, o.x + inset, o.y + inset, width, tapeHeight, (-40 * Math.PI) / 180, f.decoColor, random, k);
        drawTape(context, o.x + o.w - inset, o.y + inset, width, tapeHeight, (40 * Math.PI) / 180, f.decoColor, random, k);
    }
    else if (f.deco === "corners") {
        let leg = Math.min(o.w, o.h) * 0.11,
            lip = leg * 0.06;
        let corners = [
            [o.x, o.y, 1, 1],
            [o.x + o.w, o.y, -1, 1],
            [o.x + o.w, o.y + o.h, -1, -1],
            [o.x, o.y + o.h, 1, -1]
        ];
        context.save();
        context.shadowColor = "rgba(0,0,0,0.25)";
        context.shadowBlur = 4 * k;
        context.shadowOffsetY = 1.5 * k;
        for (let [x, y, sx, sy] of corners) {
            tracePolygon(context, [
                [x - sx * lip, y - sy * lip],
                [x + sx * leg, y - sy * lip],
                [x - sx * lip, y + sy * leg]
            ]);
            context.fillStyle = f.cornerColor;
            context.fill();
        }
        context.restore();
    }
    else if (f.deco === "pin") {
        let r = o.w * 0.022,
            cx = o.x + o.w / 2,
            cy = o.y + Math.max(r * 1.6, o.h * 0.035);
        context.save();
        context.shadowColor = "rgba(0,0,0,0.35)";
        context.shadowBlur = 8 * k;
        context.shadowOffsetX = 3 * k;
        context.shadowOffsetY = 5 * k;
        let g = context.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.1, cx, cy, r);
        g.addColorStop(0, "rgba(255,255,255,0.75)");
        g.addColorStop(0.25, f.pinColor);
        g.addColorStop(1, f.pinColor);
        context.fillStyle = g;
        context.beginPath();
        context.arc(cx, cy, r, 0, Math.PI * 2);
        context.fill();
        context.restore();
        context.save();
        context.fillStyle = "rgba(0,0,0,0.25)";
        context.beginPath();
        context.arc(cx, cy, r * 1.04, 0.15 * Math.PI, 0.85 * Math.PI);
        context.arc(cx, cy, r * 0.82, 0.85 * Math.PI, 0.15 * Math.PI, true);
        context.fill();
        context.restore();
    }
}

function drawKeylines(context, frameSettings, geometry) {
    let f = frameSettings,
        k = geometry.k,
        v = geometry.vis;
    context.save();
    context.strokeStyle = f.lineColor;
    context.lineWidth = f.lineWidth * k;
    for (let i = 1; i <= f.lineCount; i++) {
        let offset = (f.lineGap + f.lineWidth) * k * i - (f.lineWidth * k) / 2;
        let rect = inflateRect(v, offset);
        context.strokeRect(rect.x, rect.y, rect.w, rect.h);
    }
    context.restore();
}

function drawViewfinder(context, frameSettings, geometry, data) {
    let f = frameSettings,
        k = geometry.k,
        v = geometry.vis;
    let m = Math.min(v.w, v.h),
        inset = m * 0.05,
        arm = m * 0.09,
        lw = f.vfWeight * k;
    context.save();
    context.beginPath();
    context.rect(v.x, v.y, v.w, v.h);
    context.clip();
    context.strokeStyle = f.vfColor;
    context.fillStyle = f.vfColor;
    context.lineWidth = lw;
    context.lineCap = "square";
    context.shadowColor = "rgba(0,0,0,0.35)";
    context.shadowBlur = 4 * k;
    let l = v.x + inset,
        r = v.x + v.w - inset,
        t = v.y + inset,
        b = v.y + v.h - inset;
    let brackets = [
        [l, t + arm, l, t, l + arm, t],
        [r - arm, t, r, t, r, t + arm],
        [r, b - arm, r, b, r - arm, b],
        [l + arm, b, l, b, l, b - arm]
    ];
    for (let p of brackets) {
        context.beginPath();
        context.moveTo(p[0], p[1]);
        context.lineTo(p[2], p[3]);
        context.lineTo(p[4], p[5]);
        context.stroke();
    }
    if (f.vfGrid) {
        context.save();
        context.globalAlpha = 0.45;
        context.lineWidth = Math.max(1, lw * 0.4);
        for (let i = 1; i <= 2; i++) {
            let x = v.x + (v.w * i) / 3,
                y = v.y + (v.h * i) / 3;
            context.beginPath();
            context.moveTo(x, v.y);
            context.lineTo(x, v.y + v.h);
            context.moveTo(v.x, y);
            context.lineTo(v.x + v.w, y);
            context.stroke();
        }
        context.restore();
    }
    let cx = v.x + v.w / 2,
        cy = v.y + v.h / 2;
    if (f.vfCenter === "box") {
        let s = m * 0.12;
        context.strokeRect(cx - s / 2, cy - s / 2, s, s);
    }
    else if (f.vfCenter === "cross") {
        let s = m * 0.035;
        context.beginPath();
        context.moveTo(cx - s, cy);
        context.lineTo(cx + s, cy);
        context.moveTo(cx, cy - s);
        context.lineTo(cx, cy + s);
        context.stroke();
    }
    else if (f.vfCenter === "dot") {
        context.beginPath();
        context.arc(cx, cy, Math.max(2 * k, m * 0.008), 0, Math.PI * 2);
        context.fill();
    }
    let size = m * 0.032;
    context.font = `500 ${size}px "JetBrains Mono", ui-monospace, monospace`;
    context.textBaseline = "middle";
    let hudTop = t + arm * 0.5,
        hudBottom = b - arm * 0.5,
        hudLeft = l + arm * 0.35,
        hudRight = r - arm * 0.35;
    if (f.vfRec) {
        context.save();
        context.fillStyle = "#ff3b30";
        context.beginPath();
        context.arc(hudLeft + size * 0.4, hudTop, size * 0.38, 0, Math.PI * 2);
        context.fill();
        context.restore();
        context.textAlign = "left";
        context.fillText("REC", hudLeft + size * 1.2, hudTop);
    }
    if (f.vfHud) {
        // battery
        let bw = size * 1.9,
            bh = size * 0.9;
        context.lineWidth = Math.max(1, lw * 0.5);
        context.strokeRect(hudRight - bw, hudTop - bh / 2, bw, bh);
        context.fillRect(hudRight - bw + bh * 0.2, hudTop - bh / 2 + bh * 0.2, bw * 0.62, bh * 0.6);
        context.fillRect(hudRight, hudTop - bh * 0.22, size * 0.15, bh * 0.44);
        if (data.time) {
            context.textAlign = "right";
            context.fillText(data.time, hudRight - bw - size * 0.8, hudTop);
        }
        let readout = [data.shutter, data.aperture, data.iso].filter(Boolean).join("   ");
        if (readout) {
            context.textAlign = "left";
            context.fillText(readout, hudLeft, hudBottom);
        }
        if (data.focal) {
            context.textAlign = "right";
            context.fillText(data.focal, hudRight, hudBottom);
        }
    }
    context.restore();
}

function drawToyOver(context, frameSettings, geometry, seed) {
    let f = frameSettings,
        k = geometry.k,
        v = geometry.vis;
    // the soft, uneven edge a plastic lens and a black mask give you
    context.save();
    context.beginPath();
    context.rect(v.x, v.y, v.w, v.h);
    context.clip();
    let ring = inflateRect(v, 80 * k);
    context.beginPath();
    context.rect(ring.x, ring.y, ring.w, ring.h);
    context.rect(v.x, v.y, v.w, v.h);
    context.shadowColor = "rgba(0,0,0,0.95)";
    context.shadowBlur = (6 + f.toySoft * 0.9) * k;
    context.fillStyle = "#000";
    context.fill("evenodd");
    context.restore();
    drawVignette(context, v, f.toyVignette);
    drawLightLeak(context, v, f.toyLeak, seed);
}

function drawStamp(context, frameSettings, geometry) {
    let f = frameSettings,
        k = geometry.k,
        o = geometry.outer;
    let layer = createCanvas(o.w, o.h),
        lc = layer.getContext("2d");
    lc.fillStyle = f.stampColor;
    lc.fillRect(0, 0, layer.width, layer.height);
    // perforations: holes centred on the paper edge
    let r = Math.max(2, f.perfSize * k),
        pitch = r * 2.7;
    lc.globalCompositeOperation = "destination-out";
    lc.fillStyle = "#000";
    function row(length, place) {
        let count = Math.max(2, Math.round(length / pitch));
        let step = length / count;
        for (let i = 0; i <= count; i++) {
            place(i * step);
        }
    }
    row(layer.width, (x) => {
        lc.beginPath();
        lc.arc(x, 0, r, 0, Math.PI * 2);
        lc.arc(x, layer.height, r, 0, Math.PI * 2);
        lc.fill();
    });
    row(layer.height, (y) => {
        lc.beginPath();
        lc.arc(0, y, r, 0, Math.PI * 2);
        lc.arc(layer.width, y, r, 0, Math.PI * 2);
        lc.fill();
    });
    lc.globalCompositeOperation = "source-over";
    context.drawImage(layer, o.x, o.y);
    layer.width = 0;
}

function drawStampOver(context, frameSettings, geometry, data) {
    let f = frameSettings,
        v = geometry.vis;
    let m = Math.min(v.w, v.h);
    let value = buildLines(f.stampValue || "", data)[0],
        text = buildLines(f.stampText || "", data)[0];
    context.save();
    context.fillStyle = f.stampInk;
    context.shadowColor = "rgba(0,0,0,0.35)";
    context.shadowBlur = m * 0.012;
    if (value) {
        context.font = `700 ${m * 0.12}px "Playfair Display", Georgia, serif`;
        context.textAlign = "right";
        context.textBaseline = "top";
        context.fillText(value, v.x + v.w - m * 0.05, v.y + m * 0.04);
    }
    if (text) {
        context.font = `600 ${m * 0.045}px "Space Grotesk", system-ui, sans-serif`;
        context.textAlign = "left";
        context.textBaseline = "alphabetic";
        drawLine(context, text.toUpperCase(), v.x + m * 0.05, v.y + v.h - m * 0.05, "left", m * 0.006);
    }
    context.restore();
}

function drawMuseumLabel(context, frameSettings, geometry, data) {
    let f = frameSettings,
        k = geometry.k,
        v = geometry.vis;
    let title = buildLines(f.labelTitle || "", data),
        body = buildLines(f.labelBody || "", data);
    if (!title.length && !body.length) {
        return;
    }
    let width = f.labelWidth * k,
        pad = 18 * k,
        titleSize = 21 * k,
        bodySize = 16 * k;
    let height = pad * 2 + title.length * titleSize * 1.3 + (title.length && body.length ? 8 * k : 0) + body.length * bodySize * 1.45;
    let gap = 34 * k;
    let x, y;
    if (f.labelSide === "right") {
        x = v.x + v.w + gap;
        y = v.y + v.h - height;
        if (x + width > geometry.W - 8 * k) {
            x = v.x + v.w - width;
            y = v.y + v.h + gap;
        }
    }
    else if (f.labelSide === "below-left") {
        x = v.x;
        y = v.y + v.h + gap;
    }
    else {
        x = v.x + v.w - width;
        y = v.y + v.h + gap;
    }
    context.save();
    context.shadowColor = "rgba(0,0,0,0.12)";
    context.shadowBlur = 8 * k;
    context.shadowOffsetY = 2 * k;
    context.fillStyle = f.labelColor;
    context.fillRect(x, y, width, height);
    context.restore();
    context.save();
    context.fillStyle = f.labelInk;
    context.textBaseline = "top";
    context.textAlign = "left";
    let cursor = y + pad;
    context.font = `600 ${titleSize}px "Inter", system-ui, sans-serif`;
    for (let line of title) {
        context.fillText(line, x + pad, cursor, width - pad * 2);
        cursor += titleSize * 1.3;
    }
    if (title.length && body.length) {
        cursor += 8 * k;
    }
    context.globalAlpha = 0.72;
    context.font = `400 ${bodySize}px "Inter", system-ui, sans-serif`;
    for (let line of body) {
        context.fillText(line, x + pad, cursor, width - pad * 2);
        cursor += bodySize * 1.45;
    }
    context.restore();
}

function drawPaletteStrip(context, paletteSettings, geometry, colors) {
    let p = paletteSettings;
    if (!p || !p.on || !colors || !colors.length) {
        return;
    }
    let k = geometry.k,
        o = geometry.outer;
    let shown = colors.slice(0, p.count),
        size = p.size * k,
        gap = p.gap * k;
    let total = shown.length * size + (shown.length - 1) * gap;
    let x = p.align === "left" ? o.x : p.align === "center" ? o.x + o.w / 2 - total / 2 : o.x + o.w - total;
    let y = p.vert === "top" ? o.y - p.offset * k - size : o.y + o.h + p.offset * k;
    context.save();
    shown.forEach((color, i) => {
        let cx = x + i * (size + gap);
        context.fillStyle = rgbStr(color);
        if (p.shape === "circle") {
            context.beginPath();
            context.arc(cx + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
            context.fill();
        }
        else {
            context.fillRect(cx, y, size, size);
        }
        if (p.hex) {
            let luma = color[0] * 0.3 + color[1] * 0.59 + color[2] * 0.11;
            context.font = `500 ${Math.max(8, size * 0.2)}px "JetBrains Mono", ui-monospace, monospace`;
            context.textAlign = "center";
            context.textBaseline = "top";
            context.fillStyle = luma > 140 ? "rgba(0,0,0,0.6)" : "rgba(255,255,255,0.75)";
            context.fillText(rgbHex(color).toUpperCase(), cx + size / 2, y + size + size * 0.12);
        }
    });
    context.restore();
}

// Logo
// The Contemelia mark is drawn straight from its vector paths (Assets/contemelia.svg),
// so it stays sharp at any size, works offline, and takes any colour.
// Sizes are pixels at 1080 wide, so the logo is the same size on every post, ratio and platform.
let LOGO_VIEW = 598.88;

let LOGO_OUTER =
    "M492.5,353.33c-23.71,84-100.91,145.55-192.5,145.55-110.78,0-200-89.22-200-200,0-91.58,61.55-168.79,145.55-192.5,32.25-9.1,54.45-38.62,54.45-72.12v-9.25c0-14.73-12.67-26.22-27.34-24.9C119.78,13.91,0,142.4,0,298.87c0,165.55,134.45,300.01,300,300,156.47,0,284.96-119.78,298.77-272.66,1.33-14.67-10.17-27.34-24.9-27.34h-9.25c-33.51,0-63.02,22.2-72.12,54.45Z";

let LOGO_INNER =
    "M200.41,289.71c4.67-51.4,48.23-91.56,101.01-90.83s97.82,44.71,98.57,98.57c.67,47.85-32.29,88.13-76.75,98.71-13.58,3.23-23.24,15.26-23.24,29.22v13.13c0,5.81,4.93,10.39,10.72,9.98,77.83-5.5,139.28-70.39,139.28-149.62,0-82.95-67.05-150.01-150-150-69.85,0-128.56,47.76-145.24,112.4-4.91,19.03,9.37,37.6,29.03,37.6h6.67c5.2,0,9.49-3.99,9.96-9.16Z";

// where the inner arc sits inside the full mark (from Assets/contemelia-inner.svg)
let LOGO_INNER_BOX = { x: 153.77, y: 148.87, w: 296.22, h: 299.65 };

let LOGO_BRAND = "#e6e7e8";

let LOGO_DARK = "#141414";

let LOGO_VERSIONS = [
    ["mark", "Mark"],
    ["outer", "Outer arc"],
    ["inner", "Inner arc"],
    ["outline", "Outline"],
    ["twotone", "Two-tone"],
    ["disc", "Disc"],
    ["ring", "In a ring"],
    ["lockup", "Mark + name"],
    ["stacked", "Stacked"]
];

let logoPaths = null;

function logoPath(which) {
    if (!logoPaths) {
        logoPaths = { outer: new Path2D(LOGO_OUTER), inner: new Path2D(LOGO_INNER) };
    }
    return logoPaths[which];
}

function lumaOf(color) {
    let v = String(color || "#000000").replace("#", "");
    if (v.length === 3) {
        v = v
            .split("")
            .map((ch) => ch + ch)
            .join("");
    }
    let n = parseInt(v, 16) || 0;
    return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
}

function photoAccent(item) {
    if (!item || !item.palette || !item.palette.length) {
        return null;
    }
    // the photo's most saturated colour
    let pick = item.palette.reduce((best, c) => (Math.max(...c) - Math.min(...c) > Math.max(...best) - Math.min(...best) ? c : best));
    return rgbHex(pick);
}

function logoColors(w, behind, item) {
    let primary;
    switch (w.tint) {
        case "brand":
            primary = LOGO_BRAND;
            break;
        case "dark":
            primary = LOGO_DARK;
            break;
        case "white":
            primary = "#ffffff";
            break;
        case "black":
            primary = "#000000";
            break;
        case "photo":
            primary = photoAccent(item) || LOGO_BRAND;
            break;
        case "custom":
            primary = w.tintColor;
            break;
        default:
            primary = behind < 0.55 ? LOGO_BRAND : LOGO_DARK;
    }
    let second;
    switch (w.second) {
        case "brand":
            second = LOGO_BRAND;
            break;
        case "dark":
            second = LOGO_DARK;
            break;
        case "photo":
            second = photoAccent(item) || LOGO_DARK;
            break;
        case "custom":
            second = w.secondColor;
            break;
        default:
            second = lumaOf(primary) > 0.5 ? LOGO_DARK : LOGO_BRAND;
    }
    return { primary, second };
}

function lockupText(settings) {
    let w = settings.watermark;
    return String(w.lockupText || "")
        .replace(/\{handle\}/g, settings.handle || "")
        .trim();
}

function lockupFont(w, size) {
    let family = w.lockupFont === "system-ui" ? "system-ui" : `"${w.lockupFont}"`;
    return `${w.lockupWeight} ${size}px ${family}, system-ui, sans-serif`;
}

// Box layout of a version for a mark of size S (pixels)
function logoLayout(w, text, S) {
    let measure = createCanvas(4, 4).getContext("2d");
    if (w.version === "inner") {
        let ar = LOGO_INNER_BOX.w / LOGO_INNER_BOX.h;
        return { w: S * ar, h: S, mark: { x: 0, y: 0, s: S } };
    }
    if ((w.version === "lockup" || w.version === "stacked") && text) {
        let fontSize = w.version === "lockup" ? S * 0.46 : S * 0.32;
        measure.font = lockupFont(w, fontSize);
        let textW = measure.measureText(text).width;
        if (w.version === "lockup") {
            let gap = S * 0.3;
            return {
                w: S + gap + textW,
                h: S,
                mark: { x: 0, y: 0, s: S },
                text: { x: S + gap, y: S / 2, size: fontSize, align: "left" }
            };
        }
        let gap = S * 0.16;
        let width = Math.max(S, textW);
        return {
            w: width,
            h: S + gap + fontSize * 1.1,
            mark: { x: (width - S) / 2, y: 0, s: S },
            text: { x: width / 2, y: S + gap + fontSize * 0.55, size: fontSize, align: "center" }
        };
    }
    return { w: S, h: S, mark: { x: 0, y: 0, s: S } };
}

function drawLogoVersion(lc, w, lay, colors, text) {
    let m = lay.mark,
        scale = m.s / LOGO_VIEW;
    lc.save();
    if (w.version === "inner") {
        let s = m.s / LOGO_INNER_BOX.h;
        lc.translate(m.x - LOGO_INNER_BOX.x * s, m.y - LOGO_INNER_BOX.y * s);
        lc.scale(s, s);
        lc.fillStyle = colors.primary;
        lc.fill(logoPath("inner"));
        lc.restore();
        return;
    }
    lc.translate(m.x, m.y);
    lc.scale(scale, scale);
    let c = LOGO_VIEW / 2;
    switch (w.version) {
        case "outer": {
            lc.fillStyle = colors.primary;
            lc.fill(logoPath("outer"));
            break;
        }
        case "outline": {
            lc.strokeStyle = colors.primary;
            lc.lineWidth = 6 + w.lineWeight * 0.4;
            lc.lineJoin = "round";
            // pull the shape in so the stroke stays inside the logo's box
            let fit = (LOGO_VIEW - lc.lineWidth) / LOGO_VIEW;
            lc.translate(c, c);
            lc.scale(fit, fit);
            lc.translate(-c, -c);
            lc.stroke(logoPath("outer"));
            lc.stroke(logoPath("inner"));
            break;
        }
        case "twotone": {
            lc.fillStyle = colors.primary;
            lc.fill(logoPath("outer"));
            lc.fillStyle = colors.second;
            lc.fill(logoPath("inner"));
            break;
        }
        case "disc": {
            lc.fillStyle = colors.primary;
            lc.beginPath();
            lc.arc(c, c, c, 0, Math.PI * 2);
            lc.fill();
            lc.translate(c, c);
            lc.scale(0.62, 0.62);
            lc.translate(-c, -c);
            lc.fillStyle = colors.second;
            lc.fill(logoPath("outer"));
            lc.fill(logoPath("inner"));
            break;
        }
        case "ring": {
            lc.strokeStyle = colors.primary;
            lc.lineWidth = 8 + w.lineWeight * 0.3;
            lc.beginPath();
            lc.arc(c, c, c - lc.lineWidth / 2, 0, Math.PI * 2);
            lc.stroke();
            lc.translate(c, c);
            lc.scale(0.66, 0.66);
            lc.translate(-c, -c);
            lc.fillStyle = colors.primary;
            lc.fill(logoPath("outer"));
            lc.fill(logoPath("inner"));
            break;
        }
        default: {
            lc.fillStyle = colors.primary;
            lc.fill(logoPath("outer"));
            lc.fill(logoPath("inner"));
        }
    }
    lc.restore();
    if (lay.text && text) {
        lc.save();
        lc.font = lockupFont(w, lay.text.size);
        lc.fillStyle = colors.primary;
        lc.textAlign = lay.text.align;
        lc.textBaseline = "middle";
        lc.fillText(text, lay.text.x, lay.text.y);
        lc.restore();
    }
}

function sampleLuma(context, rect) {
    let c = createCanvas(8, 8),
        sc = c.getContext("2d", { willReadFrequently: true });
    let x = clamp(rect.x, 0, context.canvas.width - 1),
        y = clamp(rect.y, 0, context.canvas.height - 1);
    let w = Math.max(1, Math.min(rect.w, context.canvas.width - x)),
        h = Math.max(1, Math.min(rect.h, context.canvas.height - y));
    sc.drawImage(context.canvas, x, y, w, h, 0, 0, 8, 8);
    let d = sc.getImageData(0, 0, 8, 8).data;
    let total = 0;
    for (let i = 0; i < d.length; i += 4) {
        total += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
    }
    return total / 64;
}

function logoSize(watermarkSettings, ar, k) {
    let base = watermarkSettings.px * k;
    if (watermarkSettings.sizeMode === "width") {
        return { w: base, h: base / ar };
    }
    if (watermarkSettings.sizeMode === "height") {
        return { w: base * ar, h: base };
    }
    // same visual weight: a wide lockup and the bare mark cover the same area
    return { w: base * Math.sqrt(ar), h: base / Math.sqrt(ar) };
}

// A version rendered at a given size, for the panel's preview tiles
function logoPreview(w, settings, version, colors, height) {
    let v = { ...w, version };
    let text = lockupText(settings);
    let lay = logoLayout(v, text, 100);
    let scale = height / lay.h;
    let c = createCanvas(Math.max(1, lay.w * scale), height),
        lc = c.getContext("2d");
    drawLogoVersion(lc, v, logoLayout(v, text, 100 * scale), colors, text);
    return c;
}

function logoPlace(watermarkSettings, area, size, k) {
    let inset = watermarkSettings.inset * k,
        row = watermarkSettings.pos[0],
        col = watermarkSettings.pos[1];
    let x = col === "l" ? area.x + inset : col === "r" ? area.x + area.w - inset - size.w : area.x + (area.w - size.w) / 2;
    let y = row === "t" ? area.y + inset : row === "b" ? area.y + area.h - inset - size.h : area.y + (area.h - size.h) / 2;
    return { x, y, w: size.w, h: size.h };
}

function silhouette(src, color) {
    let c = createCanvas(src.width, src.height),
        context = c.getContext("2d");
    context.drawImage(src, 0, 0);
    context.globalCompositeOperation = "source-in";
    context.fillStyle = color;
    context.fillRect(0, 0, c.width, c.height);
    return c;
}

function hexAlpha(hex, alpha) {
    let v = String(hex || "#000000").replace("#", "");
    if (v.length === 3) {
        v = v
            .split("")
            .map((ch) => ch + ch)
            .join("");
    }
    let n = parseInt(v, 16) || 0;
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

function drawWatermark(context, settings, geometry, item) {
    let w = settings.watermark;
    if (!w || !w.on) {
        return;
    }
    let k = geometry.k;
    let area = w.zone === "photo" ? geometry.vis : { x: 0, y: 0, w: geometry.W, h: geometry.H };
    if (geometry.n > 1 && w.zone !== "photo") {
        // keep the logo on the last slide of a split post
        area = { x: geometry.w * (geometry.n - 1), y: 0, w: geometry.w, h: geometry.H };
    }
    let text = lockupText(settings);
    let unit = logoLayout(w, text, 100);
    let size = logoSize(w, unit.w / unit.h, k);
    let rect = logoPlace(w, area, size, k);
    // what sits behind the logo decides the Auto colour
    let behind = sampleLuma(context, rect);
    let strength = clamp(w.effectAmount / 100, 0, 1);
    if (w.effect === "plate") {
        // on a plate the logo sits on the plate colour, not on the photo
        let cover = 0.25 + 0.75 * strength;
        behind = behind * (1 - cover) + lumaOf(w.effectColor) * cover;
    }
    else if (w.effect === "glass") {
        behind = behind * 0.84 + 0.16;
    }
    let colors = logoColors(w, behind, item);
    let layer = createCanvas(rect.w, rect.h),
        lc = layer.getContext("2d");
    lc.imageSmoothingQuality = "high";
    drawLogoVersion(lc, w, logoLayout(w, text, 100 * (rect.h / unit.h)), colors, text);
    let cx = rect.x + rect.w / 2,
        cy = rect.y + rect.h / 2;
    let pad = Math.min(rect.w, rect.h) * 0.45 + 10 * k;
    let plate = { x: -rect.w / 2 - pad, y: -rect.h / 2 - pad, w: rect.w + pad * 2, h: rect.h + pad * 2 };
    let plateRadius = Math.min(plate.h / 2, 18 * k);
    if (w.effect === "glass") {
        // frosted plate: blur whatever is behind it (drawn before rotation, axis-aligned)
        let source = { x: cx + plate.x, y: cy + plate.y, w: plate.w, h: plate.h };
        let copy = createCanvas(source.w, source.h);
        copy.getContext("2d").drawImage(context.canvas, source.x, source.y, source.w, source.h, 0, 0, copy.width, copy.height);
        context.save();
        traceRoundedRect(context, source, plateRadius);
        context.clip();
        let blurred = createCanvas(source.w, source.h),
            bc = blurred.getContext("2d");
        if (CAN_FILTER) {
            bc.filter = `blur(${(4 + 26 * strength) * k}px)`;
            bc.drawImage(copy, -source.w * 0.1, -source.h * 0.1, source.w * 1.2, source.h * 1.2);
        }
        else {
            let tiny = createCanvas(Math.max(2, source.w / (4 + 12 * strength)), Math.max(2, source.h / (4 + 12 * strength)));
            tiny.getContext("2d").drawImage(copy, 0, 0, tiny.width, tiny.height);
            bc.imageSmoothingQuality = "high";
            bc.drawImage(tiny, 0, 0, source.w, source.h);
        }
        context.drawImage(blurred, source.x, source.y);
        context.fillStyle = "rgba(255,255,255,0.16)";
        context.fillRect(source.x, source.y, source.w, source.h);
        context.restore();
        context.save();
        traceRoundedRect(context, source, plateRadius);
        context.strokeStyle = "rgba(255,255,255,0.35)";
        context.lineWidth = Math.max(1, 1.2 * k);
        context.stroke();
        context.restore();
    }
    context.save();
    context.translate(cx, cy);
    context.rotate(((w.rotation || 0) * Math.PI) / 180);
    let alpha = clamp(w.opacity / 100, 0, 1);
    if (w.effect === "plate") {
        context.save();
        context.globalAlpha = alpha * (0.25 + 0.75 * strength);
        context.fillStyle = w.effectColor;
        traceRoundedRect(context, plate, plateRadius);
        context.fill();
        context.restore();
    }
    if (w.effect === "knockout") {
        // a solid plate with the logo cut out, so the picture shows through the letters
        let cut = createCanvas(plate.w, plate.h),
            cc = cut.getContext("2d");
        cc.fillStyle = w.effectColor;
        traceRoundedRect(cc, { x: 0, y: 0, w: cut.width, h: cut.height }, plateRadius);
        cc.fill();
        cc.globalCompositeOperation = "destination-out";
        cc.drawImage(layer, pad, pad, rect.w, rect.h);
        context.globalAlpha = alpha * (0.35 + 0.65 * strength);
        context.globalCompositeOperation = w.blend || "source-over";
        context.drawImage(cut, plate.x, plate.y, plate.w, plate.h);
        context.restore();
        return;
    }
    let x = -rect.w / 2,
        y = -rect.h / 2;
    if (w.effect === "outline") {
        let edge = silhouette(layer, w.effectColor),
            d = (1 + 6 * strength) * k;
        context.save();
        context.globalAlpha = alpha;
        for (let i = 0; i < 16; i++) {
            let a = (i / 16) * Math.PI * 2;
            context.drawImage(edge, x + Math.cos(a) * d, y + Math.sin(a) * d, rect.w, rect.h);
        }
        context.restore();
    }
    if (w.effect === "emboss" || w.effect === "deboss") {
        let d = (1 + 3 * strength) * k;
        let light = silhouette(layer, "#ffffff"),
            dark = silhouette(layer, "#000000");
        let raised = w.effect === "emboss";
        context.save();
        context.globalAlpha = alpha * (0.35 + 0.4 * strength);
        context.drawImage(raised ? light : dark, x - d, y - d, rect.w, rect.h);
        context.drawImage(raised ? dark : light, x + d, y + d, rect.w, rect.h);
        context.restore();
    }
    context.globalAlpha = alpha;
    context.globalCompositeOperation = w.blend || "source-over";
    if (w.effect === "shadow") {
        context.shadowColor = hexAlpha(w.effectColor, 0.35 + 0.4 * strength);
        context.shadowBlur = (4 + 30 * strength) * k;
        context.shadowOffsetY = (2 + 10 * strength) * k;
    }
    else if (w.effect === "glow") {
        context.shadowColor = hexAlpha(w.effectColor, 0.6 + 0.4 * strength);
        context.shadowBlur = (6 + 40 * strength) * k;
        context.drawImage(layer, x, y, rect.w, rect.h);
    }
    context.drawImage(layer, x, y, rect.w, rect.h);
    context.restore();
}

// Everything behind the photo
function drawFrameBehind(context, frameSettings, geometry, data, seed) {
    let f = frameSettings;
    switch (f.type) {
        case "card": {
            context.save();
            traceFrameShape(context, f, geometry, seed);
            context.fillStyle = f.cardColor;
            context.fill();
            context.restore();
            break;
        }
        case "gallery": {
            drawGallery(context, f, geometry, seed);
            break;
        }
        case "film": {
            drawFilmStrip(context, f, geometry, data);
            break;
        }
        case "carrier": {
            drawCarrier(context, f, geometry, data);
            break;
        }
        case "instant": {
            drawInstant(context, f, geometry, seed);
            break;
        }
        case "slide": {
            drawSlideMount(context, f, geometry, data, seed);
            break;
        }
        case "deckle": {
            context.save();
            traceFrameShape(context, f, geometry, seed);
            context.fillStyle = f.deckleColor;
            context.fill();
            context.restore();
            break;
        }
        case "scrapbook": {
            let o = geometry.outer;
            context.fillStyle = f.paperColor;
            context.fillRect(o.x, o.y, o.w, o.h);
            break;
        }
        case "toy": {
            let o = geometry.outer;
            context.fillStyle = "#050505";
            context.fillRect(o.x, o.y, o.w, o.h);
            break;
        }
        case "stamp": {
            drawStamp(context, f, geometry);
            break;
        }
    }
}

// Everything on top of the photo
function drawFrameOver(context, frameSettings, geometry, data, seed) {
    let f = frameSettings;
    switch (f.type) {
        case "keyline": {
            drawKeylines(context, f, geometry);
            break;
        }
        case "gallery": {
            drawGalleryOver(context, f, geometry);
            break;
        }
        case "carrier": {
            drawCarrierEdge(context, f, geometry, seed);
            break;
        }
        case "instant": {
            drawInstantOver(context, f, geometry, data);
            break;
        }
        case "slide": {
            context.save();
            context.strokeStyle = "rgba(0,0,0,0.28)";
            context.lineWidth = Math.max(1, 2 * geometry.k);
            traceRoundedRect(context, geometry.vis, geometry.imageRadius);
            context.stroke();
            context.restore();
            break;
        }
        case "scrapbook": {
            drawDecoration(context, f, geometry, seed);
            break;
        }
        case "viewfinder": {
            drawViewfinder(context, f, geometry, data);
            break;
        }
        case "toy": {
            drawToyOver(context, f, geometry, seed);
            break;
        }
        case "stamp": {
            drawStampOver(context, f, geometry, data);
            break;
        }
        case "label": {
            drawMuseumLabel(context, f, geometry, data);
            break;
        }
    }
}



function frame(item, idx, total, settings, src, slideWidth, n) {
    let geometry = layout(src.width, src.height, settings, item, slideWidth, n);
    let c = createCanvas(geometry.W, geometry.H),
        context = c.getContext("2d");
    context.imageSmoothingQuality = "high";
    drawBg(context, settings, geometry, src, item);
    let frameSettings = settings.frame || FRAME_DEF;
    let data = itemData(item, idx, settings, total);
    let seed = hashString(String(item.id || item.name || "matte"));
    let visible = geometry.vis,
        outer = geometry.outer;
    geometry.imageRadius = imageRadiusFor(settings, geometry);
    if (visible.w > 0 && visible.h > 0) {
        context.save();
        if (frameSettings.tilt && frameSettings.type !== "none" && frameSettings.type !== "viewfinder") {
            let cx = outer.x + outer.w / 2,
                cy = outer.y + outer.h / 2;
            context.translate(cx, cy);
            context.rotate((frameSettings.tilt * Math.PI) / 180);
            context.translate(-cx, -cy);
        }
        if (settings.shadow > 0) {
            let a = settings.shadow / 100;
            context.save();
            context.shadowColor = `rgba(0,0,0,${0.18 + 0.42 * a})`;
            context.shadowBlur = (6 + 70 * a) * geometry.k;
            context.shadowOffsetY = (2 + 22 * a) * geometry.k;
            context.fillStyle = "#000";
            traceFrameShape(context, frameSettings, geometry, seed);
            context.fill();
            context.restore();
        }
        drawFrameBehind(context, frameSettings, geometry, data, seed);
        context.save();
        traceRoundedRect(context, visible, geometry.imageRadius);
        context.clip();
        context.drawImage(src, geometry.dx, geometry.dy, geometry.dw, geometry.dh);
        context.restore();
        if (frameSettings.type === "instant") {
            applyTone(context, visible, frameSettings.instantFade * 0.6, "#a8865a");
        }
        else if (frameSettings.type === "deckle") {
            applyTone(context, visible, frameSettings.deckleTone, "#704214");
        }
        if (settings.grade) {
            drawVignette(context, visible, settings.grade.vignette);
            drawLightLeak(context, visible, settings.grade.leak, seed);
        }
        if (settings.strokeW > 0) {
            context.save();
            context.lineWidth = settings.strokeW * geometry.k;
            context.strokeStyle = settings.strokeColor;
            let hw = context.lineWidth / 2;
            traceRoundedRect(
                context,
                {
                    x: visible.x + hw,
                    y: visible.y + hw,
                    w: visible.w - 2 * hw,
                    h: visible.h - 2 * hw
                },
                Math.max(0, geometry.imageRadius - hw)
            );
            context.stroke();
            context.restore();
        }
        drawFrameOver(context, frameSettings, geometry, data, seed);
        context.restore();
    }
    if (settings.grain > 0) {
        grain(context, geometry, settings.grain);
    }
    drawText(context, settings.cap, data, geometry);
    drawText(context, settings.sig, data, geometry);
    drawPaletteStrip(context, settings.palette, geometry, item.palette);
    drawWatermark(context, settings, geometry, item);
    return {
        canvas: c,
        geometry
    };
}

function compose(item, idx, total, settings, src, slideWidth) {
    let n = splitN(item, settings),
        lead = n > 1 && settings.splitLead,
        slides = [];
    if (lead) {
        let f = frame(item, idx, total, settings, src, slideWidth, 1);
        f.canvas._geometry = f.geometry;
        slides.push(f.canvas);
    }
    let f = frame(item, idx, total, settings, src, slideWidth, n);
    if (n === 1) {
        f.canvas._geometry = f.geometry;
        slides.push(f.canvas);
    }
    else {
        for (let i = 0; i < n; i++) {
            let c = createCanvas(f.geometry.w, f.geometry.h);
            c.getContext("2d").drawImage(
                f.canvas,
                i * f.geometry.w,
                0,
                f.geometry.w,
                f.geometry.h,
                0,
                0,
                f.geometry.w,
                f.geometry.h
            );
            c._geometry = f.geometry;
            slides.push(c);
        }
        f.canvas.width = 0;
    }
    return {
        slides,
        n,
        lead
    };
}



// Posts and multi-photo layouts
// A post is one photo, or a photo plus the next few in the queue when it uses a multi-photo layout.
function buildPosts() {
    let posts = [];
    let i = 0;
    while (i < items.length) {
        let item = items[i];
        let size = LAYOUT_SIZES[item.layout] || 1;
        let members = items.slice(i, i + size);
        posts.push({
            index: i,
            item,
            members,
            number: posts.length
        });
        i += members.length;
    }
    return posts;
}

function postFor(itemIndex, posts = buildPosts()) {
    return posts.find((post) => itemIndex >= post.index && itemIndex < post.index + post.members.length) || null;
}

function settingsFor(item) {
    return item && item.lock ? item.lock : currentSettings();
}

function isGroup(post) {
    return post.members.length > 1;
}

// The leader's numbers and text, but the group always fills the frame as one picture
function groupStandIn(post) {
    return {
        ...post.item,
        zoom: 1,
        fx: 0.5,
        fy: 0.5,
        rot: 0,
        split: "off"
    };
}

function groupCells(post, W, H, gap) {
    let count = post.members.length;
    if (post.item.layout === "contact") {
        // strips of 35mm frames, laid out like a real contact sheet and centred on the paper
        let cols = W >= H ? 3 : 2,
            rows = Math.ceil(count / cols);
        let margin = Math.min(W, H) * 0.06;
        let frameW = (W - margin * 2 - gap * (cols - 1)) / cols,
            frameH = frameW / 1.5,
            labelH = frameH * 0.18;
        let blockH = rows * (frameH + labelH) + (rows - 1) * gap;
        if (blockH > H - margin * 2) {
            let shrink = (H - margin * 2) / blockH;
            frameW *= shrink;
            frameH *= shrink;
            labelH *= shrink;
            blockH = H - margin * 2;
        }
        let blockW = cols * frameW + (cols - 1) * gap;
        let left = (W - blockW) / 2,
            top = (H - blockH) / 2;
        let cells = [];
        for (let i = 0; i < count; i++) {
            let col = i % cols,
                row = Math.floor(i / cols);
            cells.push({
                x: left + col * (frameW + gap),
                y: top + row * (frameH + labelH + gap),
                w: frameW,
                h: frameH
            });
        }
        return cells;
    }
    let ratios = post.members.map((member) => {
        let [w, h] = rotDims(member);
        return w / h;
    });
    let average = ratios.reduce((a, b) => a + b, 0) / ratios.length;
    let options = count === 4 ? [[2, 2], [4, 1], [1, 4]] : [[count, 1], [1, count]];
    let best = null;
    for (let [cols, rows] of options) {
        let cellW = (W - gap * (cols - 1)) / cols,
            cellH = (H - gap * (rows - 1)) / rows;
        let score = Math.abs(Math.log(cellW / cellH / average));
        if (!best || score < best.score) {
            best = { cols, rows, cellW, cellH, score };
        }
    }
    let cells = [];
    for (let i = 0; i < count; i++) {
        let col = i % best.cols,
            row = Math.floor(i / best.cols);
        cells.push({
            x: col * (best.cellW + gap),
            y: row * (best.cellH + gap),
            w: best.cellW,
            h: best.cellH
        });
    }
    return cells;
}

function buildGroupCanvas(post, settings, sources, W, H, k) {
    let canvas = createCanvas(W, H),
        context = canvas.getContext("2d");
    context.imageSmoothingQuality = "high";
    let contact = post.item.layout === "contact";
    let gap = (contact ? 18 : settings.groupGap) * k;
    let cells = groupCells(post, W, H, gap);
    if (contact) {
        context.fillStyle = "#111";
        context.fillRect(0, 0, W, H);
    }
    canvas._cells = [];
    post.members.forEach((member, i) => {
        let cell = cells[i],
            src = sources[i];
        if (!cell || !src) {
            return;
        }
        let base = Math.max(cell.w / src.width, cell.h / src.height),
            sc = base * member.zoom;
        let dw = src.width * sc,
            dh = src.height * sc;
        let dx = cell.x + (cell.w - dw) * member.fx,
            dy = cell.y + (cell.h - dh) * member.fy;
        context.save();
        context.beginPath();
        context.rect(cell.x, cell.y, cell.w, cell.h);
        context.clip();
        context.drawImage(src, dx, dy, dw, dh);
        context.restore();
        canvas._cells.push({ ...cell, dw, dh, member });
        if (contact) {
            let size = cell.h * 0.075;
            context.save();
            context.fillStyle = "#f2b33d";
            context.font = `700 ${size}px "IBM Plex Mono", ui-monospace, monospace`;
            context.textBaseline = "top";
            context.textAlign = "left";
            let number = post.number * 6 + i + 1;
            context.fillText(`${number}  ▸  ${number}A`, cell.x, cell.y + cell.h + size * 0.6);
            context.restore();
            if (i === 0 && settings.contactMark) {
                // grease pencil around the pick of the roll
                context.save();
                context.strokeStyle = "rgba(220,40,30,0.85)";
                context.lineWidth = Math.max(2, cell.w * 0.018);
                context.lineJoin = "round";
                for (let pass = 0; pass < 2; pass++) {
                    let wobble = cell.w * 0.012 * (pass + 1);
                    traceRoundedRect(context, inflateRect(cell, cell.w * 0.035 + wobble * 0.5), cell.w * 0.05);
                    context.stroke();
                }
                context.restore();
            }
        }
    });
    return canvas;
}

function groupBox(post, settings, slideWidth) {
    return layout(1, 1, settings, groupStandIn(post), slideWidth, 1).box;
}

function previewSourceFor(post, settings, slideWidth) {
    if (!isGroup(post)) {
        return gradedSource(prevSrc(post.item), settings.grade);
    }
    let box = groupBox(post, settings, slideWidth);
    let sources = post.members.map((member) => gradedSource(prevSrc(member), settings.grade));
    return buildGroupCanvas(post, settings, sources, box.w, box.h, slideWidth / 1080);
}

function composePost(post, posts, settings, src, slideWidth) {
    let item = isGroup(post) ? groupStandIn(post) : post.item;
    let res = compose(item, post.number, posts.length, settings, src, slideWidth);
    if (isGroup(post) && src._cells) {
        res.slides.forEach((slide) => {
            slide._cells = src._cells;
        });
    }
    return res;
}

// Which member of a group sits under a point on a preview canvas
function memberAt(canvas, clientX, clientY) {
    if (!canvas || !canvas._cells || !canvas._geometry) {
        return null;
    }
    let rect = canvas.getBoundingClientRect(),
        ratio = canvas.width / rect.width,
        geometry = canvas._geometry;
    let x = ((clientX - rect.left) * ratio - geometry.dx) / geometry.sc,
        y = ((clientY - rect.top) * ratio - geometry.dy) / geometry.sc;
    return canvas._cells.find((cell) => x >= cell.x && x <= cell.x + cell.w && y >= cell.y && y <= cell.y + cell.h) || null;
}



// Fonts
let fontsReady = new Set();

async function ensureFonts(settings) {
    if (!document.fonts || !document.fonts.load) {
        return;
    }
    let need = [];
    let styles = [settings.cap, settings.sig, { on: true, font: "IBM Plex Mono", weight: 700, italic: false }];
    let f = settings.frame || FRAME_DEF;
    if (f.type === "instant") {
        styles.push({ on: true, font: f.instantFont, weight: 400, italic: false });
    }
    if (f.type === "slide") {
        styles.push({ on: true, font: "Space Grotesk", weight: 600, italic: false });
    }
    if (f.type === "film" || f.type === "carrier") {
        styles.push({ on: true, font: "IBM Plex Mono", weight: 700, italic: false });
    }
    if (f.type === "viewfinder" || (settings.palette && settings.palette.on && settings.palette.hex)) {
        styles.push({ on: true, font: "JetBrains Mono", weight: 500, italic: false });
    }
    if (f.type === "stamp") {
        styles.push({ on: true, font: "Playfair Display", weight: 700, italic: false });
        styles.push({ on: true, font: "Space Grotesk", weight: 600, italic: false });
    }
    if (f.type === "label") {
        styles.push({ on: true, font: "Inter", weight: 600, italic: false });
    }
    let logo = settings.watermark;
    if (logo && logo.on && (logo.version === "lockup" || logo.version === "stacked")) {
        styles.push({ on: true, font: logo.lockupFont, weight: logo.lockupWeight, italic: false });
    }
    for (let style of styles) {
        if (!style || !style.on || style.font === "system-ui") {
            continue;
        }
        let f = fontString(style, 32);
        if (fontsReady.has(f)) {
            continue;
        }
        need.push(
            document.fonts
                .load(f, "AaBb19№ƒ")
                .then((r) => {
                    if (r && r.length) {
                        fontsReady.add(f);
                    }
                })
                .catch(() => {})
        );
    }
    if (need.length) {
        await Promise.race([Promise.all(need), new Promise((r) => setTimeout(r, 2000))]);
    }
}

if (document.fonts && document.fonts.addEventListener) {
    document.fonts.addEventListener("loadingdone", () => schedule());
}

$("#gfonts").addEventListener("load", () => schedule());



// Adding photos
async function createItem(file, id = uid()) {
    let { img, url } = await loadImage(file);
    let nw = img.naturalWidth,
        nh = img.naturalHeight;
    let pf = Math.min(1, PREVIEW_MAX / Math.max(nw, nh));
    let prev = resample(img, nw * pf, nh * pf);
    URL.revokeObjectURL(url);
    img.src = "";
    let ex = {};
    if (/jpe?g/i.test(file.type) || /\.jpe?g$/i.test(file.name || "")) {
        try {
            ex = exifInfo(parseExif(await file.slice(0, 512 * 1024).arrayBuffer()));
        }
        catch (e) {}
    }
    return {
        id,
        file,
        name: file.name || "photo.jpg",
        nw,
        nh,
        ex,
        prev,
        rot: 0,
        zoom: 1,
        fx: 0.5,
        fy: 0.5,
        split: "inherit",
        layout: "single",
        lock: null,
        title: "",
        place: "",
        avg: avgColor(prev),
        palette: dominantColors(prev),
        thumb: thumbURL(prev)
    };
}

async function addFiles(list) {
    let files = [...list].filter(
        (f) => (f.type || "").startsWith("image/") || /\.(jpe?g|png|webp|heic|heif|avif|gif|bmp|tiff?)$/i.test(f.name)
    );
    if (!files.length) {
        return;
    }
    let first = items.length;
    showProgress(0, `Loading ${files.length} photo${files.length > 1 ? "s" : ""}…`);
    for (let i = 0; i < files.length; i++) {
        let f = files[i];
        try {
            let item = await createItem(f);
            items.push(item);
            itemPool.set(item.id, item);
            storePhoto(item);
        }
        catch (e) {
            toast(
                `Couldn't open ${f.name}` +
                    (/\.hei[cf]$/i.test(f.name) ? " (HEIC only decodes in Safari, export it as JPEG first)" : "")
            );
        }
        showProgress((i + 1) / files.length, `Loading ${i + 1}/${files.length}…`);
    }
    showProgress(-1);
    if (items.length > first) {
        currentIndex = first;
    }
    renderStrip();
    schedule();
}



// Export
async function fullSource(item, settings, targetLong = 0) {
    let [iw, ih] = rotDims(item),
        n = splitN(item, settings);
    let f;
    if (targetLong) {
        f = Math.min(1, targetLong / Math.max(item.nw, item.nh));
    }
    else {
        let sc = layout(iw, ih, settings, item, settings.width, n).sc;
        if (n > 1 && settings.splitLead) {
            sc = Math.max(sc, layout(iw, ih, settings, item, settings.width, 1).sc);
        }
        f = Math.min(1, sc);
    }
    let tw = item.nw * f,
        th = item.nh * f;
    if (tw * th > MAX_AREA) {
        let g = Math.sqrt(MAX_AREA / (tw * th));
        tw *= g;
        th *= g;
    }
    let { img, url } = await loadImage(item.file);
    let r = resample(img, tw, th);
    URL.revokeObjectURL(url);
    img.src = "";
    let out = rotated(r, item.rot);
    if (out !== r) {
        r.width = 0;
    }
    return out;
}

// Full-size source for a post: one graded photo, or a graded group picture
async function fullSourceFor(post, settings) {
    if (!isGroup(post)) {
        let raw = await fullSource(post.item, settings);
        let graded = gradedSource(raw, settings.grade);
        if (graded !== raw) {
            raw.width = 0;
        }
        return graded;
    }
    let box = groupBox(post, settings, settings.width);
    let sources = [];
    for (let member of post.members) {
        let raw = await fullSource(member, settings, Math.max(box.w, box.h) * 1.2);
        let graded = gradedSource(raw, settings.grade);
        if (graded !== raw) {
            raw.width = 0;
        }
        sources.push(graded);
    }
    let canvas = buildGroupCanvas(post, settings, sources, box.w, box.h, settings.width / 1080);
    sources.forEach((source) => {
        source.width = 0;
    });
    return canvas;
}

function toBlob(c, type, q) {
    return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("encode failed"))), type, q));
}

// JPEG that stays under a file size cap (Bluesky rejects anything near 1 MB)
async function encodeCapped(canvas, settings) {
    let type = settings.format === "png" ? "image/png" : "image/jpeg";
    let q = settings.quality / 100;
    let blob = await toBlob(canvas, type, q);
    if (type === "image/jpeg" && settings.maxKB > 0) {
        while (blob.size > settings.maxKB * 1024 && q > 0.45) {
            q -= 0.05;
            blob = await toBlob(canvas, type, q);
        }
    }
    return { blob, type };
}

function postFileName(settings, post, posts, slideNumber, slideCount, suffix = "") {
    let prefix = slug(settings.prefix || profile().name);
    let digits = Math.max(2, String(posts.length).length);
    let ext = settings.format === "png" ? "png" : "jpg";
    return `${prefix}_${String(post.number + 1).padStart(digits, "0")}${slideCount > 1 ? "-" + slideNumber : ""}${suffix}.${ext}`;
}

async function renderFiles(postNumbers) {
    let posts = buildPosts();
    let files = [];
    showProgress(0, "Rendering full size…");
    try {
        for (let j = 0; j < postNumbers.length; j++) {
            let post = posts[postNumbers[j]];
            if (!post) {
                continue;
            }
            let settings = settingsFor(post.item);
            await ensureFonts(settings);
            let src = await fullSourceFor(post, settings);
            let res = composePost(post, posts, settings, src, settings.width);
            for (let k = 0; k < res.slides.length; k++) {
                let c = res.slides[k];
                let encoded = await encodeCapped(c, settings);
                files.push({
                    name: postFileName(settings, post, posts, k + 1, res.slides.length),
                    blob: encoded.blob,
                    type: encoded.type
                });
                c.width = 0;
            }
            src.width = 0;
            showProgress((j + 1) / postNumbers.length, `Rendered ${j + 1}/${postNumbers.length}`);
            await new Promise((r) => setTimeout(r, 0));
        }
    }
    catch (e) {
        console.error(e);
        showProgress(-1);
        toast("Export failed: " + e.message);
        return null;
    }
    showProgress(-1);
    return files;
}



// Story
function composeStory(post, posts, settings, src, slideCanvas, width = 1080) {
    let W = width,
        H = Math.round((width * 16) / 9),
        k = width / 1080;
    let c = createCanvas(W, H),
        context = c.getContext("2d");
    context.imageSmoothingQuality = "high";
    if (settings.storyBg === "blur") {
        context.fillStyle = rgbStr(post.item.avg);
        context.fillRect(0, 0, W, H);
        blurCover(context, src, W, H, 90 * k);
        context.fillStyle = "rgba(0,0,0,0.28)";
        context.fillRect(0, 0, W, H);
    }
    else if (settings.storyBg === "dark") {
        context.fillStyle = "#0e0e0e";
        context.fillRect(0, 0, W, H);
    }
    else {
        drawBg(context, settings, { W, H, k, w: W, h: H, n: 1 }, src, post.item);
    }
    let scale = clamp(settings.storyScale / 100, 0.4, 1);
    let pw = W * scale,
        ph = (pw * slideCanvas.height) / slideCanvas.width;
    if (ph > H * 0.72) {
        ph = H * 0.72;
        pw = (ph * slideCanvas.width) / slideCanvas.height;
    }
    // sits a little high so the lower third stays free for a sticker
    let x = (W - pw) / 2,
        y = H * 0.4 - ph / 2;
    context.save();
    context.shadowColor = "rgba(0,0,0,0.45)";
    context.shadowBlur = 50 * k;
    context.shadowOffsetY = 18 * k;
    context.fillStyle = "#000";
    context.fillRect(x, y, pw, ph);
    context.restore();
    context.drawImage(slideCanvas, x, y, pw, ph);
    c._stickerZone = { x: W * 0.15, y: y + ph + 70 * k, w: W * 0.7, h: Math.min(260 * k, H - (y + ph + 70 * k) - 180 * k) };
    return c;
}

async function saveStory() {
    let posts = buildPosts(),
        post = postFor(currentIndex, posts);
    if (!post) {
        return;
    }
    let settings = settingsFor(post.item);
    showProgress(0, "Rendering story…");
    try {
        await ensureFonts(settings);
        let src = await fullSourceFor(post, settings);
        let res = composePost(post, posts, settings, src, settings.width);
        let story = composeStory(post, posts, settings, src, res.slides[0]);
        let encoded = await encodeCapped(story, { ...settings, maxKB: 0 });
        let name = postFileName(settings, post, posts, 1, 1, "_story");
        showProgress(-1);
        if (canShareFiles) {
            pendingShare = [new File([encoded.blob], name, { type: encoded.type })];
            $("#shareBtn").textContent = "Tap to share story";
            toast("Story ready. Tap Share to send it, or it's also downloading");
        }
        download(encoded.blob, name);
        res.slides.forEach((slide) => {
            slide.width = 0;
        });
        src.width = 0;
    }
    catch (e) {
        console.error(e);
        showProgress(-1);
        toast("Story export failed: " + e.message);
    }
}



function download(blob, name) {
    let a = makeElement("a", {
        href: URL.createObjectURL(blob),
        download: name
    });
    document.body.append(a);
    a.click();
    setTimeout(() => {
        URL.revokeObjectURL(a.href);
        a.remove();
    }, 5000);
}

let CRC_T = (() => {
    let t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) {
            c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        }
        t[n] = c >>> 0;
    }
    return t;
})();

function crc32(u8) {
    let c = 0xffffffff;
    for (let i = 0; i < u8.length; i++) {
        c = CRC_T[(c ^ u8[i]) & 255] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
}

async function makeZip(files) {
    let enc = new TextEncoder(),
        parts = [],
        central = [];
    let off = 0;
    let d = new Date();
    let dosT = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    let dosD = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    for (let f of files) {
        let data = new Uint8Array(await f.blob.arrayBuffer()),
            name = enc.encode(f.name),
            crc = crc32(data);
        let h = new DataView(new ArrayBuffer(30));
        h.setUint32(0, 0x04034b50, true);
        h.setUint16(4, 20, true);
        h.setUint16(6, 0x0800, true);
        h.setUint16(8, 0, true);
        h.setUint16(10, dosT, true);
        h.setUint16(12, dosD, true);
        h.setUint32(14, crc, true);
        h.setUint32(18, data.length, true);
        h.setUint32(22, data.length, true);
        h.setUint16(26, name.length, true);
        h.setUint16(28, 0, true);
        parts.push(h.buffer, name, data);
        let c = new DataView(new ArrayBuffer(46));
        c.setUint32(0, 0x02014b50, true);
        c.setUint16(4, 20, true);
        c.setUint16(6, 20, true);
        c.setUint16(8, 0x0800, true);
        c.setUint16(10, 0, true);
        c.setUint16(12, dosT, true);
        c.setUint16(14, dosD, true);
        c.setUint32(16, crc, true);
        c.setUint32(20, data.length, true);
        c.setUint32(24, data.length, true);
        c.setUint16(28, name.length, true);
        c.setUint16(30, 0, true);
        c.setUint16(32, 0, true);
        c.setUint16(34, 0, true);
        c.setUint16(36, 0, true);
        c.setUint32(38, 0, true);
        c.setUint32(42, off, true);
        central.push(c.buffer, name);
        off += 30 + name.length + data.length;
    }
    let cdSize = central.reduce((a, b) => a + b.byteLength, 0);
    let e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true);
    e.setUint16(8, files.length, true);
    e.setUint16(10, files.length, true);
    e.setUint32(12, cdSize, true);
    e.setUint32(16, off, true);
    return new Blob([...parts, ...central, e.buffer], {
        type: "application/zip"
    });
}

function stamp() {
    let d = new Date(),
        p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

async function saveFiles(postNumbers, zipName) {
    if (!items.length) {
        return;
    }
    let files = await renderFiles(postNumbers);
    if (!files || !files.length) {
        return;
    }
    if (files.length === 1) {
        download(files[0].blob, files[0].name);
    }
    else {
        download(await makeZip(files), zipName);
    }
    toast(`Saved ${files.length} image${files.length > 1 ? "s" : ""}`);
}

let pendingShare = null;

let canShareFiles = (() => {
    try {
        return !!(
            navigator.canShare &&
            navigator.canShare({
                files: [
                    new File([new Blob(["x"])], "a.jpg", {
                        type: "image/jpeg"
                    })
                ]
            })
        );
    }
    catch (e) {
        return false;
    }
})();

async function share() {
    if (pendingShare) {
        let fs = pendingShare;
        pendingShare = null;
        $("#shareBtn").textContent = "Share";
        try {
            await navigator.share({
                files: fs
            });
        }
        catch (e) {
            if (e.name !== "AbortError") {
                toast("Sharing failed here. Use Save instead.");
            }
        }
        return;
    }
    let post = postFor(currentIndex);
    if (!post) {
        return;
    }
    let files = await renderFiles([post.number]);
    if (!files) {
        return;
    }
    copyCaption(true);
    // rendering takes a moment, and iOS needs a fresh tap to open the share sheet
    pendingShare = files.map(
        (f) =>
            new File([f.blob], f.name, {
                type: f.type
            })
    );
    $("#shareBtn").textContent = `Tap to share (${files.length})`;
    toast("Ready. Tap Share again to open the share sheet");
}



// Controls (schema-driven)
function SEG(k, label, opts, context = {}) {
    return {
        k,
        type: "seg",
        label,
        opts,
        ...context
    };
}

function RNG(k, label, min, max, step, unit, context = {}) {
    return {
        k,
        type: "range",
        label,
        min,
        max,
        step,
        unit,
        ...context
    };
}

function COL(k, label, context = {}) {
    return {
        k,
        type: "color",
        label,
        ...context
    };
}

function TOG(k, label, context = {}) {
    return {
        k,
        type: "toggle",
        label,
        ...context
    };
}

function TXT(k, label, context = {}) {
    return {
        k,
        type: "text",
        label,
        ...context
    };
}

function NUM(k, label, min, max, context = {}) {
    return {
        k,
        type: "num",
        label,
        min,
        max,
        ...context
    };
}

function SEL(k, label, opts, context = {}) {
    return {
        k,
        type: "select",
        label,
        opts,
        ...context
    };
}

function LOGOS(k, label, context = {}) {
    return {
        k,
        type: "logos",
        label,
        ...context
    };
}

function logoOn(settings) {
    return !!settings.watermark.on;
}

function AREA(k, label, context = {}) {
    return {
        k,
        type: "area",
        label,
        ...context
    };
}

function NOTE(text, context = {}) {
    return {
        type: "note",
        text,
        ...context
    };
}

function textSection(p, title, id) {
    let on = (settings) => !!getPath(settings, p + ".on");
    let ov = (settings) => on(settings) && getPath(settings, p + ".zone") === "overlay";
    let mg = (settings) => on(settings) && getPath(settings, p + ".zone") === "margin";
    return {
        title,
        id,
        items: [
            TOG(p + ".on", "Show"),
            AREA(p + ".tpl", "Template", {
                show: on,
                tokens: true
            }),
            SEG(
                p + ".zone",
                "Where",
                [
                    ["margin", "In the border"],
                    ["overlay", "On the photo"]
                ],
                {
                    show: on
                }
            ),
            SEG(
                p + ".vert",
                "Edge",
                [
                    ["top", "Top"],
                    ["bottom", "Bottom"]
                ],
                {
                    show: on
                }
            ),
            SEG(
                p + ".align",
                "Align",
                [
                    ["left", "Left"],
                    ["center", "Center"],
                    ["right", "Right"]
                ],
                {
                    show: on
                }
            ),
            SEG(
                p + ".place",
                "Position in border",
                [
                    ["hug", "Near photo"],
                    ["center", "Middle"],
                    ["edge", "Near edge"]
                ],
                {
                    show: mg
                }
            ),
            RNG(p + ".gap", "Spacing", 0, 160, 1, "px", {
                show: (settings) => ov(settings) || (mg(settings) && getPath(settings, p + ".place") !== "center")
            }),
            SEL(
                p + ".font",
                "Font",
                FONTS.map((f) => [f, f]),
                {
                    show: on
                }
            ),
            SEG(
                p + ".weight",
                "Weight",
                [
                    [300, "Light"],
                    [400, "Regular"],
                    [500, "Medium"],
                    [700, "Bold"]
                ],
                {
                    show: on
                }
            ),
            TOG(p + ".italic", "Italic", {
                show: on
            }),
            TOG(p + ".upper", "Uppercase", {
                show: on
            }),
            RNG(p + ".size", "Size", 10, 96, 1, "px", {
                show: on
            }),
            RNG(p + ".tracking", "Letter spacing", 0, 40, 1, "", {
                show: on
            }),
            RNG(p + ".lh", "Line height", 1, 2.2, 0.05, "×", {
                show: on
            }),
            COL(p + ".color", "Colour", {
                show: on
            }),
            RNG(p + ".opacity", "Opacity", 10, 100, 1, "%", {
                show: on
            }),
            TOG(p + ".shadow", "Soft shadow behind text", {
                show: ov
            })
        ]
    };
}

function frameIs(...types) {
    return (settings) => types.includes(getPath(settings, "frame.type"));
}

let SCHEMA = [
    {
        title: "Format",
        id: "format",
        open: true,
        items: [
            SEG("platform", "Made for", [
                ["instagram", "Instagram"],
                ["threads", "Threads"],
                ["bluesky", "Bluesky"]
            ]),
            NOTE(
                "Picking a platform sets the ratio, width and file-size cap it likes. Threads uses 1080×1350 (4:5). Bluesky shows a 16:9 crop in the feed and rejects files around 1 MB, so exports there get squeezed under 950 KB.",
                { show: (settings) => settings.platform !== "instagram" }
            ),
            SEG("aspect", "Post ratio", [
                ["3:4", "3:4"],
                ["4:5", "4:5"],
                ["1:1", "1:1"],
                ["1.91:1", "1.91"],
                ["16:9", "16:9"]
            ]),
            NOTE(
                "3:4 (1080×1440) is the same shape as the profile grid, so nothing gets trimmed there. 4:5 loses about 34px per side on the grid. 1:1 and 1.91:1 lose a lot more."
            ),
            SEG("fit", "Photo", [
                ["contain", "Fit the whole photo"],
                ["cover", "Fill & crop"]
            ]),
            SEG("width", "Export width", [
                [1080, "1080px"],
                [1200, "1200px"],
                [1440, "1440px"]
            ])
        ]
    },
    {
        title: "Frame",
        id: "frametype",
        open: true,
        items: [
            SEL("frame.type", "Frame type", FRAME_TYPES),
            NOTE("Frames sit inside the border, so give them room with Sides / Top / Bottom under Border. Instant film and slide mounts always fill their window.", {
                show: frameIs("card", "keyline", "gallery", "film", "carrier", "instant", "slide", "deckle", "scrapbook", "toy", "stamp")
            }),
            COL("frame.cardColor", "Card colour", { show: frameIs("card") }),
            RNG("frame.cardSize", "Card margin", 4, 160, 1, "px", { show: frameIs("card") }),
            RNG("frame.cardBottom", "Extra at the bottom", 0, 220, 1, "px", { show: frameIs("card") }),
            RNG("frame.cardRadius", "Card corners", 0, 80, 1, "px", { show: frameIs("card") }),
            SEG(
                "frame.lineCount",
                "Lines",
                [
                    [1, "1"],
                    [2, "2"],
                    [3, "3"]
                ],
                { show: frameIs("keyline") }
            ),
            RNG("frame.lineGap", "Gap to photo", 2, 80, 1, "px", { show: frameIs("keyline") }),
            RNG("frame.lineWidth", "Line weight", 1, 12, 0.5, "px", { show: frameIs("keyline") }),
            COL("frame.lineColor", "Line colour", { show: frameIs("keyline") }),
            SEL(
                "frame.moulding",
                "Moulding",
                [
                    ["black", "Black"],
                    ["white", "White"],
                    ["oak", "Oak"],
                    ["walnut", "Walnut"],
                    ["ash", "Ash"],
                    ["gold", "Gold"],
                    ["silver", "Silver"]
                ],
                { show: frameIs("gallery") }
            ),
            RNG("frame.mouldingWidth", "Moulding width", 0, 140, 1, "px", { show: frameIs("gallery") }),
            COL("frame.matColor", "Mat colour", { show: frameIs("gallery") }),
            RNG("frame.matWidth", "Mat width", 0, 240, 1, "px", { show: frameIs("gallery") }),
            RNG("frame.matBottom", "Weighted bottom", 0, 200, 1, "px", { show: frameIs("gallery") }),
            TOG("frame.bevel", "Bevelled mat edge", { show: frameIs("gallery") }),
            TOG("frame.glare", "Glass reflection", { show: frameIs("gallery") }),
            SEG(
                "frame.stock",
                "Film",
                [
                    ["bw", "B&W neg"],
                    ["color", "Colour neg"],
                    ["slide", "Slide"]
                ],
                { show: frameIs("film") }
            ),
            RNG("frame.filmSize", "Strip edge", 30, 170, 1, "px", { show: frameIs("film") }),
            TOG("frame.holes", "Sprocket holes", { show: frameIs("film") }),
            TOG("frame.filmVertical", "Run the strip vertically", { show: frameIs("film") }),
            COL("frame.carrierColor", "Border colour", { show: frameIs("carrier") }),
            RNG("frame.carrierSize", "Border width", 6, 140, 1, "px", { show: frameIs("carrier") }),
            RNG("frame.roughness", "Ragged edge", 0, 100, 1, "", { show: frameIs("carrier") }),
            TOG("frame.notches", "Notch code", { show: frameIs("carrier") }),
            TXT("frame.edgeText", "Edge print", { placeholder: "e.g. ILFORD HP5 PLUS", show: frameIs("film", "carrier") }),
            SEG(
                "frame.edgeInk",
                "Edge print colour",
                [
                    ["auto", "Auto"],
                    ["amber", "Amber"],
                    ["white", "White"],
                    ["dark", "Dark"]
                ],
                { show: frameIs("film", "carrier") }
            ),
            TOG("frame.frameNumbers", "Frame numbers ({n})", { show: frameIs("film", "carrier") }),
            SEL(
                "frame.instant",
                "Format",
                [
                    ["600", "Polaroid 600 / SX-70"],
                    ["go", "Polaroid Go"],
                    ["square", "Instax Square"],
                    ["mini", "Instax Mini"],
                    ["wide", "Instax Wide"],
                    ["auto", "Auto (by photo shape)"]
                ],
                { show: frameIs("instant") }
            ),
            COL("frame.instantColor", "Card colour", { show: frameIs("instant") }),
            TXT("frame.instantText", "Written on the chin", { placeholder: "{title}", show: frameIs("instant") }),
            SEL(
                "frame.instantFont",
                "Handwriting",
                FONTS.map((font) => [font, font]),
                { show: frameIs("instant") }
            ),
            RNG("frame.instantSize", "Writing size", 14, 96, 1, "px", { show: frameIs("instant") }),
            COL("frame.instantInk", "Ink", { show: frameIs("instant") }),
            RNG("frame.instantFade", "Faded look", 0, 100, 1, "", { show: frameIs("instant") }),
            COL("frame.slideColor", "Mount colour", { show: frameIs("slide") }),
            TXT("frame.slideTop", "Label above", { placeholder: "{film}", show: frameIs("slide") }),
            TXT("frame.slideBottom", "Label below", { placeholder: "{date}", show: frameIs("slide") }),
            COL("frame.slideInk", "Label colour", { show: frameIs("slide") }),
            RNG("frame.slideRadius", "Window corners", 0, 40, 1, "px", { show: frameIs("slide") }),
            SEG(
                "frame.deckleEdge",
                "Edge",
                [
                    ["scallop", "Scalloped"],
                    ["torn", "Torn"]
                ],
                { show: frameIs("deckle") }
            ),
            COL("frame.deckleColor", "Paper colour", { show: frameIs("deckle") }),
            RNG("frame.deckleSize", "Paper margin", 8, 140, 1, "px", { show: frameIs("deckle") }),
            RNG("frame.deckleWave", "Edge detail", 6, 60, 1, "px", { show: frameIs("deckle") }),
            RNG("frame.deckleTone", "Sepia", 0, 100, 1, "", { show: frameIs("deckle") }),
            SEG(
                "frame.deco",
                "Held by",
                [
                    ["tape", "Tape"],
                    ["tapes", "2 tapes"],
                    ["corners", "Corners"],
                    ["pin", "Pin"]
                ],
                { show: frameIs("scrapbook") }
            ),
            COL("frame.paperColor", "Print border colour", { show: frameIs("scrapbook") }),
            RNG("frame.paperSize", "Print border", 0, 120, 1, "px", { show: frameIs("scrapbook") }),
            COL("frame.decoColor", "Tape colour", {
                show: (settings) => frameIs("scrapbook")(settings) && ["tape", "tapes"].includes(settings.frame.deco)
            }),
            COL("frame.cornerColor", "Corner colour", {
                show: (settings) => frameIs("scrapbook")(settings) && settings.frame.deco === "corners"
            }),
            COL("frame.pinColor", "Pin colour", {
                show: (settings) => frameIs("scrapbook")(settings) && settings.frame.deco === "pin"
            }),
            COL("frame.vfColor", "Colour", { show: frameIs("viewfinder") }),
            RNG("frame.vfWeight", "Line weight", 1, 10, 0.5, "px", { show: frameIs("viewfinder") }),
            TOG("frame.vfGrid", "Rule-of-thirds grid", { show: frameIs("viewfinder") }),
            SEG(
                "frame.vfCenter",
                "Centre mark",
                [
                    ["none", "None"],
                    ["box", "Box"],
                    ["cross", "Cross"],
                    ["dot", "Dot"]
                ],
                { show: frameIs("viewfinder") }
            ),
            TOG("frame.vfHud", "Exposure readout", { show: frameIs("viewfinder") }),
            TOG("frame.vfRec", "REC light", { show: frameIs("viewfinder") }),
            RNG("frame.toySize", "Black border", 0, 120, 1, "px", { show: frameIs("toy") }),
            RNG("frame.toySoft", "Soft edge", 0, 100, 1, "", { show: frameIs("toy") }),
            RNG("frame.toyVignette", "Vignette", 0, 100, 1, "", { show: frameIs("toy") }),
            RNG("frame.toyLeak", "Light leak", 0, 100, 1, "", { show: frameIs("toy") }),
            COL("frame.stampColor", "Paper colour", { show: frameIs("stamp") }),
            RNG("frame.stampSize", "Paper margin", 8, 120, 1, "px", { show: frameIs("stamp") }),
            RNG("frame.perfSize", "Perforation size", 3, 24, 0.5, "px", { show: frameIs("stamp") }),
            TXT("frame.stampValue", "Value (top corner)", { placeholder: "{n} or 50c", show: frameIs("stamp") }),
            TXT("frame.stampText", "Text (bottom)", { placeholder: "{place}", show: frameIs("stamp") }),
            COL("frame.stampInk", "Text colour", { show: frameIs("stamp") }),
            SEG(
                "frame.labelSide",
                "Label",
                [
                    ["right", "Right"],
                    ["below-right", "Below right"],
                    ["below-left", "Below left"]
                ],
                { show: frameIs("label") }
            ),
            TXT("frame.labelTitle", "Label title", { placeholder: "{title}", show: frameIs("label") }),
            AREA("frame.labelBody", "Label text", { show: frameIs("label"), tokens: true }),
            RNG("frame.labelWidth", "Label width", 160, 520, 1, "px", { show: frameIs("label") }),
            COL("frame.labelColor", "Card colour", { show: frameIs("label") }),
            COL("frame.labelInk", "Text colour", { show: frameIs("label") }),
            RNG("frame.tilt", "Tilt", -10, 10, 0.5, "°", {
                show: frameIs("card", "keyline", "gallery", "film", "carrier", "instant", "slide", "deckle", "scrapbook", "toy", "stamp")
            })
        ]
    },
    {
        title: "Colour",
        id: "colour",
        items: [
            SEL(
                "grade.preset",
                "Film look",
                Object.entries(GRADE_PRESETS).map(([key, preset]) => [key, preset.name])
            ),
            RNG("grade.exposure", "Exposure", -100, 100, 1, ""),
            RNG("grade.contrast", "Contrast", -100, 100, 1, ""),
            RNG("grade.warmth", "Warmth", -100, 100, 1, ""),
            RNG("grade.tint", "Tint", -100, 100, 1, "", { hint: "− green / + magenta" }),
            RNG("grade.saturation", "Saturation", -100, 100, 1, "", { show: (settings) => !settings.grade.mono }),
            RNG("grade.fade", "Fade", 0, 100, 1, ""),
            TOG("grade.mono", "Black & white"),
            RNG("grade.vignette", "Vignette", 0, 100, 1, ""),
            RNG("grade.leak", "Light leak", 0, 100, 1, ""),
            NOTE("A film look fills in the sliders, then you can tweak them. Hold Original above the preview (or the \\ key) to compare with the untouched photo.")
        ]
    },
    {
        title: "Palette strip",
        id: "palette",
        items: [
            TOG("palette.on", "Show the photo's colours"),
            RNG("palette.count", "Colours", 2, 6, 1, "", { show: (settings) => settings.palette.on }),
            RNG("palette.size", "Swatch size", 12, 120, 1, "px", { show: (settings) => settings.palette.on }),
            RNG("palette.gap", "Gap", 0, 40, 1, "px", { show: (settings) => settings.palette.on }),
            SEG(
                "palette.shape",
                "Shape",
                [
                    ["square", "Square"],
                    ["circle", "Circle"]
                ],
                { show: (settings) => settings.palette.on }
            ),
            SEG(
                "palette.vert",
                "Edge",
                [
                    ["top", "Top"],
                    ["bottom", "Bottom"]
                ],
                { show: (settings) => settings.palette.on }
            ),
            SEG(
                "palette.align",
                "Align",
                [
                    ["left", "Left"],
                    ["center", "Center"],
                    ["right", "Right"]
                ],
                { show: (settings) => settings.palette.on }
            ),
            RNG("palette.offset", "Distance from frame", 0, 220, 1, "px", { show: (settings) => settings.palette.on }),
            TOG("palette.hex", "Hex codes", { show: (settings) => settings.palette.on })
        ]
    },
    {
        title: "Logo",
        id: "watermark",
        items: [
            TOG("watermark.on", "Put my logo on posts"),
            LOGOS("watermark.version", "Version", { show: logoOn }),
            TXT("watermark.lockupText", "Name next to the mark", {
                placeholder: "{handle} or contemelia",
                show: (settings) => logoOn(settings) && ["lockup", "stacked"].includes(settings.watermark.version)
            }),
            SEL("watermark.lockupFont", "Name font", FONTS.map((font) => [font, font]), {
                show: (settings) => logoOn(settings) && ["lockup", "stacked"].includes(settings.watermark.version)
            }),
            SEG(
                "watermark.lockupWeight",
                "Name weight",
                [
                    [300, "Light"],
                    [400, "Regular"],
                    [500, "Medium"],
                    [700, "Bold"]
                ],
                { show: (settings) => logoOn(settings) && ["lockup", "stacked"].includes(settings.watermark.version) }
            ),
            RNG("watermark.lineWeight", "Line weight", 0, 100, 1, "", {
                show: (settings) => logoOn(settings) && ["outline", "ring"].includes(settings.watermark.version)
            }),
            SEL(
                "watermark.tint",
                "Colour",
                [
                    ["auto", "Auto (light or dark, whichever shows)"],
                    ["brand", "Contemelia grey (#e6e7e8)"],
                    ["dark", "Dark"],
                    ["white", "White"],
                    ["black", "Black"],
                    ["photo", "Taken from the photo"],
                    ["custom", "Custom"]
                ],
                { show: logoOn }
            ),
            COL("watermark.tintColor", "Custom colour", {
                show: (settings) => logoOn(settings) && settings.watermark.tint === "custom"
            }),
            SEL(
                "watermark.second",
                "Second colour",
                [
                    ["auto", "Auto (contrasts the first)"],
                    ["brand", "Contemelia grey"],
                    ["dark", "Dark"],
                    ["photo", "Taken from the photo"],
                    ["custom", "Custom"]
                ],
                { show: (settings) => logoOn(settings) && ["twotone", "disc"].includes(settings.watermark.version) }
            ),
            COL("watermark.secondColor", "Custom second colour", {
                show: (settings) =>
                    logoOn(settings) && ["twotone", "disc"].includes(settings.watermark.version) && settings.watermark.second === "custom"
            }),
            SEG(
                "watermark.sizeMode",
                "Keep the same",
                [
                    ["area", "Visual size"],
                    ["width", "Width"],
                    ["height", "Height"]
                ],
                { show: logoOn }
            ),
            RNG("watermark.px", "Size", 16, 600, 1, "px", { show: logoOn }),
            NOTE(
                "Size is in pixels at 1080 wide, so the logo comes out identical on every post, whatever the photo, ratio or platform. Visual size keeps the mark and the wider lockups equally heavy.",
                { show: logoOn }
            ),
            SEL(
                "watermark.pos",
                "Position",
                [
                    ["tl", "Top left"],
                    ["tc", "Top centre"],
                    ["tr", "Top right"],
                    ["ml", "Middle left"],
                    ["mc", "Centre"],
                    ["mr", "Middle right"],
                    ["bl", "Bottom left"],
                    ["bc", "Bottom centre"],
                    ["br", "Bottom right"]
                ],
                { show: logoOn }
            ),
            SEG(
                "watermark.zone",
                "Measured from",
                [
                    ["canvas", "Post edge"],
                    ["photo", "Photo edge"]
                ],
                { show: logoOn }
            ),
            RNG("watermark.inset", "Inset", 0, 200, 1, "px", { show: logoOn }),
            RNG("watermark.rotation", "Rotation", -90, 90, 1, "°", { show: logoOn }),
            RNG("watermark.opacity", "Opacity", 5, 100, 1, "%", { show: logoOn }),
            SEL("watermark.blend", "Blending", LOGO_BLENDS, { show: logoOn }),
            SEL("watermark.effect", "Effect", LOGO_EFFECTS, { show: logoOn }),
            COL("watermark.effectColor", "Effect colour", {
                show: (settings) => logoOn(settings) && ["shadow", "glow", "outline", "plate", "knockout"].includes(settings.watermark.effect)
            }),
            RNG("watermark.effectAmount", "Effect strength", 0, 100, 1, "", {
                show: (settings) => logoOn(settings) && settings.watermark.effect !== "none"
            })
        ]
    },
    {
        title: "Multi-photo posts",
        id: "multi",
        items: [
            NOTE(
                "Pick a layout for a photo in the bar under the preview: diptych, triptych, a grid of 4 or a contact sheet. It takes that photo plus the next ones in the queue and makes one post. Drag inside a cell to move that photo."
            ),
            RNG("groupGap", "Gap between photos", 0, 80, 1, "px"),
            TOG("contactMark", "Grease-pencil mark on the contact sheet")
        ]
    },
    {
        title: "Caption",
        id: "caption",
        items: [
            AREA("captionTpl", "Caption template", { tokens: true }),
            AREA("hashtags", "{hashtags}"),
            NOTE("The finished caption shows under the preview with a Copy button, and gets copied for you when you Share.")
        ]
    },
    {
        title: "Story",
        id: "story",
        items: [
            SEG("storyBg", "Background", [
                ["blur", "Blurred photo"],
                ["match", "Post background"],
                ["dark", "Dark"]
            ]),
            RNG("storyScale", "Post size", 50, 95, 1, "%"),
            NOTE("A 1080×1920 version of the post for sharing to your story, with the lower third left free for the post sticker. Preview it in the Story tab.")
        ]
    },
    {
        title: "Border",
        id: "frame",
        open: true,
        items: [
            RNG("padX", "Sides", 0, 25, 0.5, "%"),
            RNG("padTop", "Top", 0, 40, 0.5, "%"),
            RNG("padBottom", "Bottom", 0, 40, 0.5, "%"),
            RNG("radius", "Corner radius", 0, 120, 1, "px"),
            RNG("shadow", "Drop shadow", 0, 100, 1, ""),
            RNG("strokeW", "Keyline", 0, 24, 1, "px"),
            COL("strokeColor", "Keyline colour", {
                show: (settings) => settings.strokeW > 0
            })
        ]
    },
    {
        title: "Background",
        id: "bg",
        open: true,
        items: [
            SEL("bgMode", "Fill", [
                ["solid", "Solid colour"],
                ["gradient", "Gradient"],
                ["average", "Photo's average tone"],
                ["dominant", "Photo's dominant colour"],
                ["blur", "Blurred photo"]
            ]),
            SEG(
                "bgDominant",
                "Which colour",
                [
                    [1, "1st"],
                    [2, "2nd"],
                    [3, "3rd"],
                    [4, "4th"]
                ],
                { show: (settings) => settings.bgMode === "dominant" }
            ),
            COL("bgColor", "Colour", {
                show: (settings) => settings.bgMode === "solid" || settings.bgMode === "gradient"
            }),
            COL("bgColor2", "Bottom colour", {
                show: (settings) => settings.bgMode === "gradient"
            }),
            RNG("bgBlur", "Blur amount", 10, 240, 1, "px", {
                show: (settings) => settings.bgMode === "blur"
            }),
            RNG("bgTone", "Tone", -100, 100, 1, "", {
                show: (settings) => ["average", "blur", "dominant"].includes(settings.bgMode),
                hint: "− lighter / + darker"
            }),
            RNG("grain", "Film grain", 0, 100, 1, "")
        ]
    },
    {
        title: "Carousel & panoramas",
        id: "carousel",
        items: [
            SEG("split", "Split wide photos", [
                ["off", "Off"],
                ["auto", "Auto"],
                ["2", "2"],
                ["3", "3"],
                ["4", "4"]
            ]),
            TOG("splitLead", "Add a full-view slide first", {
                show: (settings) => settings.split !== "off"
            }),
            NOTE(
                "Splitting cuts a wide photo into seamless slides you swipe through. Auto picks the count from the photo's width. You can override it per photo in the bar under the preview. The profile grid only ever shows slide 1."
            )
        ]
    },
    textSection("cap", "Text 1", "cap"),
    textSection("sig", "Text 2", "sig"),
    {
        title: "Fields",
        id: "fields",
        items: [
            TXT("handle", "{handle}", {
                placeholder: "@yourname"
            }),
            TXT("film", "{film}", {
                placeholder: "e.g. Portra 400, or a lens/camera for film scans"
            }),
            NUM("counterStart", "{n} starts at", 0, 999999),
            SEG("counterPad", "{n} digits", [
                [1, "7"],
                [2, "07"],
                [3, "007"],
                [4, "0007"]
            ]),
            TXT("dateFmt", "{date} format", {
                placeholder: "YYYY.MM.DD"
            }),
            NOTE(
                "Date tokens: YYYY YY MMMM MMM MM DD HH mm. Dates come from EXIF, or from the file date when EXIF is missing. {title} and {place} are set per photo. Separators (· — | / ,) next to an empty field disappear on their own."
            )
        ]
    },
    {
        title: "Export",
        id: "export",
        items: [
            SEG("format", "File type", [
                ["jpeg", "JPEG"],
                ["png", "PNG"]
            ]),
            RNG("maxKB", "Max file size (0 = no cap)", 0, 4000, 50, " KB", {
                show: (settings) => settings.format === "jpeg"
            }),
            RNG("quality", "JPEG quality", 70, 100, 1, "", {
                show: (settings) => settings.format === "jpeg"
            }),
            TXT("prefix", "File name prefix", {
                placeholder: "defaults to the profile name"
            }),
            NOTE(
                "Files are re-encoded, so GPS and other metadata are stripped. Names follow queue order (prefix_01, prefix_02-1, prefix_02-2…). Post them in that order."
            )
        ]
    }
];

let ctrls = [];

let openState = (() => {
    try {
        return JSON.parse(localStorage.getItem("matte.open")) || {};
    }
    catch (e) {
        return {};
    }
})();

// Logos are stored inside the profile, so keep them small
async function logoDataURL(file) {
    let { img, url } = await loadImage(file);
    let longest = Math.max(img.naturalWidth || 800, img.naturalHeight || 800);
    let scale = Math.min(1, 720 / longest);
    let c = createCanvas((img.naturalWidth || 800) * scale, (img.naturalHeight || 800) * scale);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    return c.toDataURL("image/png");
}

function insertAt(ta, text) {
    let a = ta.selectionStart ?? ta.value.length,
        b = ta.selectionEnd ?? ta.value.length;
    ta.value = ta.value.slice(0, a) + text + ta.value.slice(b);
    ta.focus();
    ta.selectionStart = ta.selectionEnd = a + text.length;
}

function makeControl(entry) {
    if (entry.type === "note") {
        let r = makeElement(
            "p",
            {
                class: "note"
            },
            entry.text
        );
        ctrls.push({
            entry,
            row: r,
            update() {}
        });
        return r;
    }
    let row = makeElement("div", {
        class: "row"
    });
    let lab = makeElement(
        "div",
        {
            class: "lab"
        },
        makeElement("span", {}, entry.label)
    );
    if (entry.hint) {
        lab.append(
            makeElement(
                "span",
                {
                    class: "hint"
                },
                entry.hint
            )
        );
    }
    row.append(lab);
    let update = () => {};
    switch (entry.type) {
        case "seg": {
            let g = makeElement("div", {
                class: "seg"
            });
            entry.opts.forEach(([v, t]) => {
                let b = makeElement(
                    "button",
                    {
                        type: "button",
                        onclick: () => set(entry.k, v)
                    },
                    t
                );
                b._v = v;
                g.append(b);
            });
            row.append(g);
            update = () => {
                let cv = getPath(currentSettings(), entry.k);
                [...g.children].forEach((b) => b.classList.toggle("on", String(b._v) === String(cv)));
            };
            break;
        }
        case "range": {
            let inp = makeElement("input", {
                type: "range",
                min: entry.min,
                max: entry.max,
                step: entry.step
            });
            let out = makeElement("output", {
                title: "Double-click to type a value"
            });
            inp.addEventListener("input", () => set(entry.k, +inp.value));
            out.addEventListener("dblclick", () => {
                let v = prompt(entry.label, getPath(currentSettings(), entry.k));
                if (v != null && v !== "" && !isNaN(+v)) {
                    set(entry.k, +v);
                }
            });
            row.append(
                makeElement(
                    "div",
                    {
                        class: "rng"
                    },
                    inp,
                    out
                )
            );
            update = () => {
                let v = getPath(currentSettings(), entry.k);
                inp.value = v;
                out.textContent = formatNumber(v) + (entry.unit || "");
            };
            break;
        }
        case "color": {
            let inp = makeElement("input", {
                type: "color"
            });
            let hex = makeElement("input", {
                type: "text",
                class: "hex",
                maxlength: 7,
                spellcheck: "false"
            });
            inp.addEventListener("input", () => set(entry.k, inp.value));
            hex.addEventListener("change", () => {
                let v = hex.value.trim().replace("#", "");
                if (/^[0-9a-f]{6}$/i.test(v)) {
                    set(entry.k, "#" + v.toLowerCase());
                }
                else if (/^[0-9a-f]{3}$/i.test(v)) {
                    set(
                        entry.k,
                        "#" +
                            v
                                .split("")
                                .map((c) => c + c)
                                .join("")
                                .toLowerCase()
                    );
                }
            });
            row.append(
                makeElement(
                    "div",
                    {
                        class: "col"
                    },
                    inp,
                    hex
                )
            );
            update = () => {
                let v = getPath(currentSettings(), entry.k);
                inp.value = v;
                if (document.activeElement !== hex) {
                    hex.value = v;
                }
            };
            break;
        }
        case "toggle": {
            let inp = makeElement("input", {
                type: "checkbox"
            });
            inp.addEventListener("change", () => set(entry.k, inp.checked));
            row.classList.add("inline");
            row.append(
                makeElement(
                    "label",
                    {
                        class: "switch"
                    },
                    inp,
                    makeElement("i")
                )
            );
            update = () => {
                inp.checked = !!getPath(currentSettings(), entry.k);
            };
            break;
        }
        case "text":
        case "num": {
            let inp = makeElement("input", {
                type: entry.type === "num" ? "number" : "text",
                placeholder: entry.placeholder || "",
                min: entry.min,
                max: entry.max,
                spellcheck: "false"
            });
            inp.addEventListener("input", () => set(entry.k, entry.type === "num" ? +inp.value || 0 : inp.value, true));
            row.append(inp);
            update = () => {
                if (document.activeElement !== inp) {
                    inp.value = getPath(currentSettings(), entry.k) ?? "";
                }
            };
            break;
        }
        case "select": {
            let sel = makeElement("select", {});
            entry.opts.forEach(([v, t]) =>
                sel.append(
                    makeElement(
                        "option",
                        {
                            value: v
                        },
                        t
                    )
                )
            );
            sel.addEventListener("change", () => set(entry.k, sel.value));
            row.append(sel);
            update = () => {
                sel.value = getPath(currentSettings(), entry.k);
            };
            break;
        }
        case "logos": {
            let shelf = makeElement("div", { class: "logo-shelf" });
            row.append(shelf);
            update = () => {
                let settings = currentSettings(),
                    chosen = getPath(settings, entry.k);
                let colors = logoColors(settings.watermark, 0.15, null);
                shelf.replaceChildren(
                    ...LOGO_VERSIONS.map(([key, name]) =>
                        makeElement(
                            "button",
                            {
                                type: "button",
                                class: "logo-tile" + (chosen === key ? " on" : ""),
                                title: name,
                                onclick: () => set(entry.k, key)
                            },
                            logoPreview(settings.watermark, settings, key, colors, 80),
                            makeElement("span", { class: "logo-name" }, name)
                        )
                    )
                );
            };
            break;
        }
        case "area": {
            let ta = makeElement("textarea", {
                rows: 2,
                spellcheck: "false"
            });
            ta.addEventListener("input", () => set(entry.k, ta.value, true));
            row.append(ta);
            if (entry.tokens) {
                let chips = makeElement("div", {
                    class: "tokens"
                });
                TOKENS.forEach((tk) =>
                    chips.append(
                        makeElement(
                            "button",
                            {
                                type: "button",
                                title: "Insert {" + tk + "}",
                                onmousedown: (e) => e.preventDefault(),
                                onclick: () => {
                                    insertAt(ta, "{" + tk + "}");
                                    set(entry.k, ta.value, true);
                                }
                            },
                            tk
                        )
                    )
                );
                row.append(chips);
            }
            update = () => {
                if (document.activeElement !== ta) {
                    ta.value = getPath(currentSettings(), entry.k) ?? "";
                }
            };
            break;
        }
    }
    ctrls.push({
        entry,
        row,
        update
    });
    return row;
}

function buildControls() {
    let root = $("#controls");
    root.innerHTML = "";
    ctrls = [];
    for (let sec of SCHEMA) {
        let d = makeElement("details", {
            class: "sec"
        });
        d.open = sec.id in openState ? openState[sec.id] : !!sec.open;
        d.addEventListener("toggle", () => {
            openState[sec.id] = d.open;
            try {
                localStorage.setItem("matte.open", JSON.stringify(openState));
            }
            catch (e) {}
        });
        let body = makeElement("div", {
            class: "secbody"
        });
        sec.items.forEach((entry) => body.append(makeControl(entry)));
        d.append(makeElement("summary", {}, sec.title), body);
        root.append(d);
    }
    syncControls();
}

function syncControls() {
    let settings = currentSettings();
    for (let c of ctrls) {
        c.update();
        if (c.entry.show) {
            c.row.hidden = !c.entry.show(settings);
        }
    }
}

function set(k, v, typing) {
    let settings = currentSettings();
    setPath(settings, k, v);
    if (k === "platform" && PLATFORMS[v]) {
        settings.aspect = PLATFORMS[v].aspect;
        settings.width = PLATFORMS[v].width;
        settings.maxKB = PLATFORMS[v].maxKB;
    }
    if (k === "grade.preset" && GRADE_PRESETS[v]) {
        let preset = GRADE_PRESETS[v];
        for (let field of ["exposure", "contrast", "warmth", "tint", "saturation", "fade"]) {
            settings.grade[field] = preset[field] || 0;
        }
        settings.grade.mono = !!preset.mono;
    }
    if (typing) {
        for (let c of ctrls) {
            if (c.entry.show) {
                c.row.hidden = !c.entry.show(currentSettings());
            }
        }
    }
    else {
        syncControls();
    }
    changed();
}

function changed() {
    save();
    schedule();
}

function renderTemplates() {
    let box = $("#templates");
    box.innerHTML = "";
    for (let [key, template] of Object.entries(TEMPLATES)) {
        box.append(
            makeElement(
                "button",
                {
                    class: "chip",
                    type: "button",
                    onclick: () => {
                        deepMerge(currentSettings(), clone(template.s));
                        syncControls();
                        changed();
                        toast(`${template.name} applied to ${profile().name}. Handle, counter and export settings kept`);
                    }
                },
                makeElement("i", {
                    style: `background:${template.sw}`
                }),
                template.name
            )
        );
    }
}



// Profiles
function renderProfiles() {
    let nav = $("#profiles");
    nav.innerHTML = "";
    state.profiles.forEach((p) =>
        nav.append(
            makeElement(
                "button",
                {
                    class: "ptab" + (p.id === state.active ? " on" : ""),
                    onclick: () => switchProfile(p.id)
                },
                p.name
            )
        )
    );
    nav.append(
        makeElement(
            "button",
            {
                class: "ptab new",
                title: "New profile",
                onclick: () => {
                    let name = prompt("New profile name (e.g. your @handle)", "@");
                    if (!name) {
                        return;
                    }
                    let p = {
                        id: uid(),
                        name: name.trim(),
                        kind: "custom",
                        s: starter("custom", name.trim())
                    };
                    state.profiles.push(p);
                    switchProfile(p.id);
                }
            },
            "+"
        )
    );
}

function switchProfile(id) {
    state.active = id;
    pendingShare = null;
    $("#shareBtn").textContent = "Share";
    save();
    renderProfiles();
    syncControls();
    schedule();
}

function exportJSON(list, name) {
    download(
        new Blob(
            [
                JSON.stringify(
                    {
                        app: "matte",
                        version: 1,
                        profiles: list.map((p) => ({
                            name: p.name,
                            kind: p.kind,
                            s: p.s
                        }))
                    },
                    null,
                    2
                )
            ],
            {
                type: "application/json"
            }
        ),
        name
    );
}

async function importJSON(file) {
    try {
        let j = JSON.parse(await file.text());
        let list = Array.isArray(j.profiles) ? j.profiles : j.s ? [j] : [];
        if (!list.length) {
            throw new Error("no profiles in file");
        }
        let added = 0,
            updated = 0;
        for (let p of list) {
            let settings = deepMerge(clone(DEFAULTS), p.s || {});
            let ex = state.profiles.find((q) => q.name === p.name);
            if (ex) {
                ex.s = settings;
                updated++;
            }
            else {
                state.profiles.push({
                    id: uid(),
                    name: p.name || "Imported",
                    kind: p.kind || "custom",
                    s: settings
                });
                added++;
            }
        }
        save();
        renderProfiles();
        syncControls();
        schedule();
        toast(`Imported: ${updated} updated, ${added} added`);
    }
    catch (e) {
        toast("Couldn’t import that file: " + e.message);
    }
}

$("#menu").addEventListener("click", (e) => {
    let b = e.target.closest("button[data-act]");
    if (b && b.dataset.act === "install") {
        return;
    }
    if (!b) {
        return;
    }
    $("#menu").open = false;
    let p = profile();
    switch (b.dataset.act) {
        case "rename": {
            let n = prompt("Profile name", p.name);
            if (n) {
                p.name = n.trim();
                save();
                renderProfiles();
                schedule();
            }
            break;
        }
        case "duplicate": {
            let q = {
                id: uid(),
                name: p.name + " copy",
                kind: p.kind,
                s: clone(p.s)
            };
            state.profiles.push(q);
            switchProfile(q.id);
            break;
        }
        case "reset":
            if (confirm(`Reset ${p.name} to its starter style?`)) {
                p.s = starter(p.kind, p.name);
                save();
                syncControls();
                schedule();
            }
            break;
        case "export":
            exportJSON([p], `matte-${slug(p.name)}.json`);
            break;
        case "exportAll":
            exportJSON(state.profiles, `matte-profiles-${stamp()}.json`);
            break;
        case "import":
            $("#importIn").click();
            break;
        case "clear":
            if (items.length && confirm("Remove all photos from the queue?")) {
                items.length = 0;
                currentIndex = -1;
                renderStrip();
                schedule();
                persistQueueSoon();
            }
            break;
        case "delete":
            if (state.profiles.length < 2) {
                toast("Keep at least one profile");
                break;
            }
            if (confirm(`Delete ${p.name}? Its settings will be gone (export first if you want a backup).`)) {
                state.profiles = state.profiles.filter((q) => q !== p);
                switchProfile(state.profiles[0].id);
            }
            break;
    }
});

document.addEventListener("click", (e) => {
    let m = $("#menu");
    if (m.open && !m.contains(e.target)) {
        m.open = false;
    }
});

$("#importIn").addEventListener("change", (e) => {
    let f = e.target.files[0];
    if (f) {
        importJSON(f);
    }
    e.target.value = "";
});



// Filmstrip
let dragFrom = -1;

function renderStrip() {
    let film = $("#film"),
        add = $("#addBtn");
    $$(".th", film).forEach((n) => n.remove());
    let posts = buildPosts();
    items.forEach((item, i) => {
        let post = postFor(i, posts);
        let member = post && post.item !== item;
        let classes = ["th"];
        if (i === currentIndex) {
            classes.push("on");
        }
        if (post && isGroup(post)) {
            classes.push(member ? "member" : "leader");
        }
        let b = makeElement("div", {
            class: classes.join(" "),
            draggable: "true",
            title: member ? `${item.name} (part of post ${post.number + 1})` : item.name
        });
        let badges = [];
        if (post && post.item === item && isGroup(post)) {
            badges.push("▦" + post.members.length);
        }
        if (post && post.item === item && item.lock) {
            badges.push("🔒");
        }
        if (post && !isGroup(post) && wideSuggestion(item, settingsFor(item))) {
            badges.push("↔");
        }
        if (badges.length) {
            b.append(makeElement("span", { class: "badge" }, badges.join(" ")));
        }
        b.style.backgroundImage = `url(${item.thumb})`;
        b.append(
            makeElement(
                "span",
                {
                    class: "num"
                },
                String(i + 1)
            ),
            makeElement(
                "button",
                {
                    class: "x",
                    title: "Remove",
                    onclick: (e) => {
                        e.stopPropagation();
                        removeItem(i);
                    }
                },
                "×"
            )
        );
        b.addEventListener("click", () => select(i));
        b.addEventListener("dragstart", (e) => {
            dragFrom = i;
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", String(i));
        });
        b.addEventListener("dragover", (e) => {
            if (dragFrom < 0) {
                return;
            }
            e.preventDefault();
            b.classList.add("over");
        });
        b.addEventListener("dragleave", () => b.classList.remove("over"));
        b.addEventListener("drop", (e) => {
            if (dragFrom < 0) {
                return;
            }
            e.preventDefault();
            e.stopPropagation();
            b.classList.remove("over");
            moveItem(dragFrom, i);
            dragFrom = -1;
        });
        b.addEventListener("dragend", () => {
            dragFrom = -1;
        });
        film.insertBefore(b, add);
    });
    $("#saveOne").disabled = currentIndex < 0;
    $("#saveAll").disabled = !items.length;
    $("#saveAll").textContent = posts.length > 1 ? `Save all (${posts.length}) .zip` : "Save all";
    $("#shareBtn").hidden = !canShareFiles || currentIndex < 0;
    let on = $(".th.on", film);
    if (on) {
        on.scrollIntoView({
            block: "nearest",
            inline: "nearest"
        });
    }
}

function select(i) {
    if (i < 0 || i >= items.length) {
        return;
    }
    currentIndex = i;
    pendingShare = null;
    $("#shareBtn").textContent = "Share";
    renderStrip();
    schedule();
}

function removeItem(i) {
    // the photo stays in itemPool so undo can bring it back
    items.splice(i, 1);
    if (currentIndex >= items.length) {
        currentIndex = items.length - 1;
    }
    else if (i < currentIndex) {
        currentIndex--;
    }
    renderStrip();
    schedule();
}

function moveItem(from, to) {
    if (from === to || to < 0 || to >= items.length) {
        return;
    }
    let sel = items[currentIndex];
    let [item] = items.splice(from, 1);
    items.splice(to, 0, item);
    currentIndex = items.indexOf(sel);
    renderStrip();
    schedule();
}



// Per-photo bar
function wideSuggestion(item, settings) {
    if (item.layout !== "single" || splitN(item, settings) > 1) {
        return 0;
    }
    let { w, h } = slideDims(settings, 1080);
    let [iw, ih] = rotDims(item);
    let ratio = iw / ih / (w / h);
    return ratio >= 1.7 ? clamp(Math.round(ratio), 2, 4) : 0;
}

function syncItemBar(post, settings) {
    let item = items[currentIndex];
    if (!item) {
        return;
    }
    post = post || postFor(currentIndex);
    settings = settings || settingsFor(post.item);
    let posts = buildPosts();
    let d = itemData(item, post.number, settings, posts.length);
    let where = isGroup(post) ? ` · photo ${currentIndex - post.index + 1} of post ${post.number + 1}` : ` · post ${post.number + 1}`;
    $("#ibName").textContent = `${currentIndex + 1}. ${item.name}`;
    $("#ibMeta").textContent =
        [`${item.nw}×${item.nh}`, d.camera, d.lens, d.exposure, d.date].filter(Boolean).join(" · ") + where;
    $("#ibZoom").value = item.zoom;
    $("#ibZoomOut").textContent = Math.round(item.zoom * 100) + "%";
    $("#ibSplit").value = item.split;
    $("#ibSplit").disabled = isGroup(post);
    $("#ibLayout").value = post.item === item ? item.layout : "member";
    $("#ibLayout").disabled = post.item !== item;
    if (document.activeElement !== $("#ibTitle")) {
        $("#ibTitle").value = item.title;
    }
    if (document.activeElement !== $("#ibPlace")) {
        $("#ibPlace").value = item.place;
    }
    $("#ibLeft").disabled = currentIndex <= 0;
    $("#ibRight").disabled = currentIndex >= items.length - 1;
    let locked = !!post.item.lock;
    $("#ibLock").textContent = locked ? "🔒 Locked" : "🔓 Lock look";
    $("#ibLock").classList.toggle("on", locked);
    let suggestion = isGroup(post) ? 0 : wideSuggestion(item, settings);
    $("#ibSuggest").hidden = !suggestion;
    if (suggestion) {
        $("#ibSuggestText").textContent = `This photo is wide, so it'll come out small in one post.`;
        $("#ibSuggestGo").textContent = `Split into ${suggestion} slides`;
        $("#ibSuggestGo").dataset.n = String(suggestion);
    }
    if (document.activeElement !== $("#ibCaption")) {
        $("#ibCaption").value = captionFor(post, posts, settings);
    }
}

function currentItem() {
    return items[currentIndex];
}

function editable(item) {
    let post = postFor(currentIndex);
    if (post && post.item.lock) {
        toast("This post's look is locked. Unlock it first");
        return false;
    }
    return !!item;
}

$("#ibZoom").addEventListener("input", (e) => {
    let item = currentItem();
    if (editable(item)) {
        item.zoom = +e.target.value;
        schedule();
    }
});

$("#ibSplit").addEventListener("change", (e) => {
    let item = currentItem();
    if (item) {
        item.split = e.target.value;
        schedule();
    }
});

$("#ibLayout").addEventListener("change", (e) => {
    let item = currentItem();
    if (!item || e.target.value === "member") {
        return;
    }
    item.layout = e.target.value;
    let size = LAYOUT_SIZES[item.layout] || 1;
    if (currentIndex + size > items.length) {
        toast(`That layout needs ${size} photos from here on. Add more, or the post uses what's there`);
    }
    renderStrip();
    schedule();
});

$("#ibRot").addEventListener("click", () => {
    let item = currentItem();
    if (!editable(item)) {
        return;
    }
    item.rot = (item.rot + 90) % 360;
    item.thumb = thumbURL(prevSrc(item));
    item.palette = dominantColors(prevSrc(item));
    renderStrip();
    schedule();
});

$("#ibReset").addEventListener("click", () => resetItem());

$("#ibLeft").addEventListener("click", () => moveItem(currentIndex, currentIndex - 1));

$("#ibRight").addEventListener("click", () => moveItem(currentIndex, currentIndex + 1));

$("#ibTitle").addEventListener("input", (e) => {
    let item = currentItem();
    if (item) {
        item.title = e.target.value;
        schedule();
    }
});

$("#ibPlace").addEventListener("input", (e) => {
    let item = currentItem();
    if (item) {
        item.place = e.target.value;
        schedule();
    }
});

$("#ibLock").addEventListener("click", () => {
    let post = postFor(currentIndex);
    if (!post) {
        return;
    }
    if (post.item.lock) {
        post.item.lock = null;
        toast("Unlocked. This post follows the profile style again");
    }
    else {
        post.item.lock = clone(currentSettings());
        toast("Locked. Style changes won't touch this post, and its crop is frozen");
    }
    renderStrip();
    schedule();
});

$("#ibApplyAll").addEventListener("click", () => {
    let source = currentItem();
    if (!source) {
        return;
    }
    let changed = 0;
    for (let post of buildPosts()) {
        if (post.item.lock) {
            continue;
        }
        for (let member of post.members) {
            if (member === source) {
                continue;
            }
            member.zoom = source.zoom;
            member.fx = source.fx;
            member.fy = source.fy;
            member.split = source.split;
            changed++;
        }
    }
    toast(`Copied zoom, position and split to ${changed} photo${changed === 1 ? "" : "s"} (locked posts skipped)`);
    schedule();
});

$("#ibStory").addEventListener("click", () => saveStory());

$("#ibSuggestGo").addEventListener("click", (e) => {
    let item = currentItem();
    if (item) {
        item.split = e.target.dataset.n || "auto";
        schedule();
    }
});

$("#ibCopy").addEventListener("click", () => copyCaption(false));

function resetItem() {
    let item = currentItem();
    if (!editable(item)) {
        return;
    }
    item.zoom = 1;
    item.fx = 0.5;
    item.fy = 0.5;
    if (item.rot) {
        item.rot = 0;
        item.thumb = thumbURL(prevSrc(item));
        item.palette = dominantColors(prevSrc(item));
        renderStrip();
    }
    schedule();
}



// Caption writer
function captionFor(post, posts, settings) {
    let data = {
        ...itemData(post.item, post.number, settings, posts.length),
        hashtags: (settings.hashtags || "").trim()
    };
    let out = [];
    for (let line of String(settings.captionTpl || "").split("\n")) {
        if (!line.trim()) {
            out.push("");
            continue;
        }
        let built = buildLines(line, data);
        if (built.length) {
            out.push(built[0]);
        }
    }
    return out
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}

async function copyCaption(quiet) {
    let post = postFor(currentIndex);
    if (!post) {
        return;
    }
    let text = captionFor(post, buildPosts(), settingsFor(post.item));
    if (!text) {
        return;
    }
    try {
        await navigator.clipboard.writeText(text);
        toast(quiet ? "Caption copied too, paste it in Instagram" : "Caption copied");
    }
    catch (e) {
        if (!quiet) {
            let box = $("#ibCaption");
            box.focus();
            box.select();
            toast("Couldn't copy automatically. It's selected, copy it from the box");
        }
    }
}



// Rendering views
let pending = false;

function schedule() {
    if (pending) {
        return;
    }
    pending = true;
    requestAnimationFrame(() => {
        pending = false;
        renderView();
    });
}

function renderView() {
    $("#itembar").hidden = tab !== "post" || currentIndex < 0;
    $("#guideTog").hidden = tab !== "post";
    if (tab === "post") {
        renderPost();
    }
    else if (tab === "grid") {
        renderGrid();
    }
    else if (tab === "story") {
        renderStory();
    }
    else {
        renderFeed();
    }
    rememberSoon();
}

let slidesEl = $("#slides"),
    slidesIn = $("#slidesIn");

let postTok = 0;

function stageInfo(res, post) {
    let settings = post ? settingsFor(post.item) : currentSettings(),
        { w, h } = slideDims(settings, settings.width);
    if (!res) {
        $("#stageinfo").textContent = `${profile().name} · ${PLATFORMS[settings.platform]?.name || "Instagram"} · ${w}×${h}`;
        return;
    }
    let parts = [`${w}×${h}`, `${res.slides.length} slide${res.slides.length > 1 ? "s" : ""}`];
    if (settings.platform === "instagram") {
        let cut = h * 0.75 < w ? Math.round((w - h * 0.75) / 2) : 0;
        parts.push(cut ? `grid trims ${cut}px/side` : "grid: no trim");
    }
    else {
        parts.push(PLATFORMS[settings.platform]?.name || "");
    }
    if (post && isGroup(post)) {
        parts.push(`${post.members.length} photos in one post`);
    }
    if (post && post.item.lock) {
        parts.push("locked look");
    }
    $("#stageinfo").textContent = parts.filter(Boolean).join(" · ");
}

function fillSlides(canvases, tagFor) {
    let wraps = [...slidesIn.children];
    let same =
        wraps.length === canvases.length &&
        wraps.every((w, i) => {
            let c = w.querySelector("canvas");
            return c.width === canvases[i].width && c.height === canvases[i].height;
        });
    if (!same) {
        slidesIn.innerHTML = "";
        canvases.forEach((c) =>
            slidesIn.append(
                makeElement("div", { class: "slide" }, createCanvas(c.width, c.height), makeElement("span", { class: "tag" }))
            )
        );
        wraps = [...slidesIn.children];
    }
    canvases.forEach((c, i) => {
        let vc = wraps[i].querySelector("canvas"),
            context = vc.getContext("2d");
        context.clearRect(0, 0, vc.width, vc.height);
        context.drawImage(c, 0, 0);
        vc._geometry = c._geometry;
        vc._cells = c._cells || null;
        wraps[i].querySelector(".tag").textContent = tagFor ? tagFor(i) : "";
    });
    return wraps;
}

async function renderPost() {
    let tok = ++postTok,
        item = items[currentIndex];
    $("#empty").hidden = !!item;
    slidesEl.hidden = !item;
    if (!item) {
        slidesIn.innerHTML = "";
        stageInfo();
        return;
    }
    let posts = buildPosts(),
        post = postFor(currentIndex, posts),
        settings = settingsFor(post.item);
    await ensureFonts(settings);
    if (tok !== postTok || items[currentIndex] !== item) {
        return;
    }
    if (showOriginal) {
        // before / after: the untouched photo
        let src = prevSrc(item),
            scale = Math.min(1, 1400 / Math.max(src.width, src.height));
        let c = createCanvas(src.width * scale, src.height * scale);
        c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
        let wraps = fillSlides([c], () => "original");
        drawGuide(wraps, { ...settings, platform: "none" });
        layoutSlides();
        return;
    }
    let src = previewSourceFor(post, settings, PREVIEW_U);
    let res = composePost(post, posts, settings, src, PREVIEW_U);
    let wraps = fillSlides(res.slides, (i) =>
        res.slides.length > 1 ? (res.lead && i === 0 ? "full view" : `slide ${i + 1}/${res.slides.length}`) : ""
    );
    drawGuide(wraps, settings);
    layoutSlides();
    stageInfo(res, post);
    syncItemBar(post, settings);
}

function drawGuide(wraps, settings) {
    wraps.forEach((w) => {
        let g = $(".guide", w);
        if (g) {
            g.remove();
        }
    });
    if (!state.guide || !wraps.length || settings.platform !== "instagram") {
        return;
    }
    let c = wraps[0].querySelector("canvas"),
        ar = c.width / c.height;
    if (ar <= 0.751) {
        return;
    }
    let side = ((1 - 0.75 / ar) / 2) * 100;
    wraps[0].append(
        makeElement(
            "div",
            { class: "guide" },
            makeElement("div", { class: "sh", style: `left:0;width:${side}%` }),
            makeElement("div", { class: "sh", style: `right:0;width:${side}%` }),
            makeElement("div", { class: "ln", style: `left:${side}%` }),
            makeElement("div", { class: "ln", style: `left:${100 - side}%` }),
            makeElement("span", { class: "gl" }, "grid thumbnail")
        )
    );
}

function layoutSlides() {
    let ws = [...slidesIn.children];
    if (!ws.length) {
        return;
    }
    let c0 = ws[0].querySelector("canvas"),
        ar = c0.width / c0.height,
        n = ws.length,
        gap = 10;
    let W = slidesEl.clientWidth - 40,
        H = slidesEl.clientHeight - 40 - (n > 1 ? 22 : 0);
    if (W <= 0 || H <= 0) {
        return;
    }
    let h = Math.min(H, (W - gap * (n - 1)) / n / ar);
    let solo = Math.min(H, W / ar);
    if (n > 1 && h < solo * 0.55) {
        h = solo * 0.82;
    }
    ws.forEach((w) => {
        let c = w.querySelector("canvas");
        c.style.height = h + "px";
        c.style.width = h * ar + "px";
    });
}

new ResizeObserver(() => layoutSlides()).observe(slidesEl);

let MULTI_ICON =
    '<svg viewBox="0 0 24 24" fill="#fff"><path d="M7 3h11a3 3 0 0 1 3 3v11h-2V6a1 1 0 0 0-1-1H7z"/><rect x="3" y="7" width="14" height="14" rx="2.5"/></svg>';

let gridDragFrom = -1;

async function renderGrid() {
    let wrap = $("#gridwrap");
    stageInfo();
    let name = profile().name;
    let posts = buildPosts();
    let grid = makeElement("div", { class: "iggrid" });
    let order = posts.map((post) => post.number);
    if (state.newestFirst) {
        order.reverse();
    }
    let current = postFor(currentIndex, posts);
    for (let number of order) {
        let post = posts[number],
            settings = settingsFor(post.item);
        await ensureFonts(settings);
        let res = composePost(post, posts, settings, previewSourceFor(post, settings, 300), 300);
        let cell = makeElement(
            "div",
            {
                class: "cell" + (current && current.number === number ? " cur" : ""),
                title: `Post ${number + 1}: ${post.item.name}`,
                draggable: "true",
                onclick: () => {
                    currentIndex = post.index;
                    renderStrip();
                    setTab("post");
                }
            },
            res.slides[0]
        );
        if (res.slides.length > 1 || isGroup(post)) {
            let badge = makeElement("span", { class: "multi" });
            badge.innerHTML = MULTI_ICON;
            cell.append(badge);
        }
        cell.addEventListener("dragstart", (e) => {
            gridDragFrom = number;
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", String(number));
        });
        cell.addEventListener("dragover", (e) => {
            if (gridDragFrom < 0) {
                return;
            }
            e.preventDefault();
            cell.classList.add("over");
        });
        cell.addEventListener("dragleave", () => cell.classList.remove("over"));
        cell.addEventListener("drop", (e) => {
            if (gridDragFrom < 0) {
                return;
            }
            e.preventDefault();
            e.stopPropagation();
            movePost(gridDragFrom, number);
            gridDragFrom = -1;
        });
        cell.addEventListener("dragend", () => {
            gridDragFrom = -1;
        });
        grid.append(cell);
    }
    // the posts that are already on the account
    for (let existing of existingPosts) {
        let img = makeElement("img", { src: existing.url, alt: "" });
        let remove = makeElement(
            "button",
            {
                class: "x",
                title: "Remove",
                onclick: (e) => {
                    e.stopPropagation();
                    removeExisting(existing.id);
                }
            },
            "×"
        );
        grid.append(makeElement("div", { class: "cell existing", title: "Already posted" }, img, remove));
    }
    let shown = posts.length + existingPosts.length;
    let pad = (3 - (shown % 3)) % 3;
    for (let i = 0; i < pad + (shown ? 3 : 6); i++) {
        grid.append(makeElement("div", { class: "cell ph" }));
    }
    let tog = makeElement(
        "label",
        { class: "tog" },
        makeElement(
            "span",
            { class: "switch" },
            makeElement("input", {
                type: "checkbox",
                onchange: (e) => {
                    state.newestFirst = e.target.checked;
                    save();
                    schedule();
                }
            }),
            makeElement("i")
        ),
        "Newest first"
    );
    $("input", tog).checked = state.newestFirst;
    let addExisting = makeElement(
        "button",
        {
            class: "btn sm",
            onclick: () => $("#existingIn").click()
        },
        "+ Your current posts"
    );
    wrap.replaceChildren(
        makeElement(
            "div",
            { class: "gridopts" },
            makeElement(
                "span",
                {},
                posts.length ? "Drag tiles to reorder. Thumbnails are a 3:4 centre crop of slide 1." : "Add photos to see your grid"
            ),
            tog
        ),
        makeElement(
            "div",
            { class: "gridopts" },
            makeElement(
                "span",
                {},
                existingPosts.length
                    ? `${existingPosts.length} existing post${existingPosts.length === 1 ? "" : "s"} below the new ones`
                    : "Add screenshots or exports of what's already posted, newest first, to see how it all fits"
            ),
            addExisting
        ),
        makeElement(
            "div",
            { class: "igprofile" },
            makeElement(
                "div",
                { class: "ighead" },
                makeElement("div", { class: "avatar" }, (name.replace(/^@/, "")[0] || "?").toUpperCase()),
                makeElement(
                    "div",
                    {},
                    makeElement("div", { class: "nm" }, name.replace(/^@/, "")),
                    makeElement("div", { class: "st" }, `${posts.length} new · ${existingPosts.length} posted`)
                )
            ),
            makeElement(
                "div",
                { class: "igtabs" },
                makeElement("span", { class: "on" }, "▦"),
                makeElement("span", {}, "▷"),
                makeElement("span", {}, "◎")
            ),
            grid
        )
    );
}

let ICONS = {
    heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z"/>',
    comment: '<path d="M20.5 12a8.5 8.5 0 1 1-3.3-6.7A8.4 8.4 0 0 1 20.5 12zM20.5 20.5l-2.2-4"/>',
    send: '<path d="M21 3 10 13.8M21 3l-6.5 18-4.5-7.2L3 9.5z"/>',
    save: '<path d="M18.5 21 12 15.5 5.5 21V4.5a1.5 1.5 0 0 1 1.5-1.5h10a1.5 1.5 0 0 1 1.5 1.5z"/>'
};

function icon(k) {
    let svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.innerHTML = ICONS[k];
    return svg;
}

async function renderFeed() {
    let wrap = $("#feedwrap"),
        item = items[currentIndex];
    stageInfo();
    if (!item) {
        wrap.replaceChildren(makeElement("p", { class: "muted" }, "Add photos to preview the feed."));
        return;
    }
    let posts = buildPosts(),
        post = postFor(currentIndex, posts),
        settings = settingsFor(post.item);
    await ensureFonts(settings);
    let res = composePost(post, posts, settings, previewSourceFor(post, settings, 540), 540);
    let name = profile().name.replace(/^@/, "");
    let car = makeElement("div", { class: "fcar" }, ...res.slides);
    let count = makeElement("span", { class: "fcount" }, `1/${res.slides.length}`);
    let dots = makeElement("div", { class: "fdots" }, ...res.slides.map((_, i) => makeElement("i", { class: i ? "" : "on" })));
    car.addEventListener(
        "scroll",
        () => {
            let i = Math.round(car.scrollLeft / car.clientWidth);
            count.textContent = `${i + 1}/${res.slides.length}`;
            [...dots.children].forEach((d, j) => d.classList.toggle("on", j === i));
        },
        { passive: true }
    );
    let caption = captionFor(post, posts, settings);
    let captionBox = makeElement("div", { class: "fcap" }, makeElement("b", {}, name));
    captionBox.append(document.createTextNode(caption));
    wrap.replaceChildren(
        makeElement(
            "div",
            { class: "phone" },
            makeElement(
                "div",
                { class: "fhead" },
                makeElement("div", { class: "avatar" }, (name[0] || "?").toUpperCase()),
                makeElement("span", {}, name),
                makeElement("span", { class: "more" }, "•••")
            ),
            makeElement("div", { class: "fcarw" }, car, res.slides.length > 1 ? count : null),
            makeElement(
                "div",
                { class: "fact" },
                icon("heart"),
                icon("comment"),
                icon("send"),
                res.slides.length > 1 ? dots : null,
                makeElement("span", { class: "sp" }),
                icon("save")
            ),
            captionBox
        )
    );
}

async function renderStory() {
    let wrap = $("#storywrap"),
        item = items[currentIndex];
    stageInfo();
    if (!item) {
        wrap.replaceChildren(makeElement("p", { class: "muted" }, "Add photos to preview a story."));
        return;
    }
    let posts = buildPosts(),
        post = postFor(currentIndex, posts),
        settings = settingsFor(post.item);
    await ensureFonts(settings);
    let src = previewSourceFor(post, settings, 540);
    let res = composePost(post, posts, settings, src, 540);
    let story = composeStory(post, posts, settings, src, res.slides[0], 540);
    let zone = story._stickerZone;
    let sticker = makeElement("div", {
        class: "sticker",
        style: `left:${(zone.x / story.width) * 100}%;top:${(zone.y / story.height) * 100}%;width:${(zone.w / story.width) * 100}%;height:${(Math.max(0, zone.h) / story.height) * 100}%`
    });
    sticker.textContent = "space for the post sticker";
    let options = makeElement(
        "div",
        { class: "gridopts" },
        makeElement("span", {}, "Story canvas: 1080×1920. The dashed box only shows here."),
        makeElement("button", { class: "btn sm", onclick: () => saveStory() }, "Save story")
    );
    wrap.replaceChildren(options, makeElement("div", { class: "storyphone" }, story, sticker));
}

function setTab(t) {
    tab = t;
    $$("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
    $("#view-post").hidden = t !== "post";
    $("#view-grid").hidden = t !== "grid";
    $("#view-feed").hidden = t !== "feed";
    $("#view-story").hidden = t !== "story";
    schedule();
}


$("#tabs").addEventListener("click", (e) => {
    let b = e.target.closest("button[data-tab]");
    if (b) {
        setTab(b.dataset.tab);
    }
});

$("#guide").checked = state.guide;

$("#guide").addEventListener("change", (e) => {
    state.guide = e.target.checked;
    save();
    schedule();
});



// Direct manipulation on the preview
let ptrs = new Map();

let drag = null;

function pointerDistance() {
    let [a, b] = [...ptrs.values()];
    return Math.hypot(a.x - b.x, a.y - b.y) || 1;
}
slidesEl.addEventListener("pointerdown", (e) => {
    let c = e.target.closest(".slide canvas");
    if (!c || !currentItem() || showOriginal) {
        return;
    }
    let post = postFor(currentIndex);
    if (post && post.item.lock) {
        return;
    }
    e.preventDefault();
    try {
        slidesEl.setPointerCapture(e.pointerId);
    }
    catch (err) {}
    ptrs.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY
    });
    if (!drag) {
        let cell = memberAt(c, e.clientX, e.clientY);
        drag = {
            idx: [...slidesIn.children].indexOf(c.parentNode),
            member: cell ? cell.member : null
        };
        if (cell && items.indexOf(cell.member) >= 0 && items.indexOf(cell.member) !== currentIndex) {
            currentIndex = items.indexOf(cell.member);
            renderStrip();
        }
    }
    if (ptrs.size === 2) {
        drag.pinch0 = pointerDistance();
        drag.z0 = (drag.member || currentItem()).zoom;
    }
});
slidesEl.addEventListener("pointermove", (e) => {
    if (!drag || !ptrs.has(e.pointerId)) {
        return;
    }
    let item = currentItem();
    if (!item) {
        return;
    }
    let prev = ptrs.get(e.pointerId),
        now = {
            x: e.clientX,
            y: e.clientY
        };
    ptrs.set(e.pointerId, now);
    let target = drag.member || item;
    if (ptrs.size >= 2) {
        if (drag.pinch0) {
            target.zoom = clamp((drag.z0 * pointerDistance()) / drag.pinch0, drag.member ? 1 : 0.5, 4);
        }
    }
    else if (drag.member) {
        // inside a multi-photo post: move the photo within its cell
        let c = slidesIn.children[drag.idx]?.querySelector("canvas");
        let cell = c && c._cells ? c._cells.find((entry) => entry.member === drag.member) : null;
        if (!cell || !c.clientWidth) {
            return;
        }
        let r = c.width / c.clientWidth / c._geometry.sc;
        let ex = cell.w - cell.dw,
            ey = cell.h - cell.dh;
        if (Math.abs(ex) > 1) {
            target.fx = clamp(target.fx + ((now.x - prev.x) * r) / ex, 0, 1);
        }
        if (Math.abs(ey) > 1) {
            target.fy = clamp(target.fy + ((now.y - prev.y) * r) / ey, 0, 1);
        }
    }
    else {
        let c = slidesIn.children[drag.idx]?.querySelector("canvas");
        if (!c || !c._geometry || !c.clientWidth) {
            return;
        }
        let r = c.width / c.clientWidth,
            geometry = c._geometry;
        let ex = geometry.box.w - geometry.dw,
            ey = geometry.box.h - geometry.dh;
        if (Math.abs(ex) > 1) {
            item.fx = clamp(item.fx + ((now.x - prev.x) * r) / ex, 0, 1);
        }
        if (Math.abs(ey) > 1) {
            item.fy = clamp(item.fy + ((now.y - prev.y) * r) / ey, 0, 1);
        }
    }
    schedule();
});

function releasePointer(e) {
    ptrs.delete(e.pointerId);
    if (drag && ptrs.size < 2) {
        drag.pinch0 = null;
    }
    if (!ptrs.size) {
        drag = null;
    }
}
slidesEl.addEventListener("pointerup", releasePointer);
slidesEl.addEventListener("pointercancel", releasePointer);
slidesEl.addEventListener(
    "wheel",
    (e) => {
        if (!e.target.closest(".slide canvas") || !currentItem()) {
            return;
        }
        e.preventDefault();
        let post = postFor(currentIndex);
        if (post && post.item.lock) {
            return;
        }
        let cell = memberAt(e.target.closest(".slide canvas"), e.clientX, e.clientY);
        let target = cell ? cell.member : currentItem();
        target.zoom = clamp(target.zoom * Math.exp(-e.deltaY * 0.0015), cell ? 1 : 0.5, 4);
        schedule();
    },
    {
        passive: false
    }
);
slidesEl.addEventListener("dblclick", (e) => {
    if (e.target.closest(".slide canvas")) {
        resetItem();
    }
});



// File input, drop, paste, keys
$("#addBtn").addEventListener("click", () => $("#fileIn").click());

$("#empty").addEventListener("click", () => $("#fileIn").click());

$("#fileIn").addEventListener("change", (e) => {
    addFiles(e.target.files);
    e.target.value = "";
});

function hasFiles(e) {
    return [...(e.dataTransfer?.types || [])].includes("Files");
}

let dragDepth = 0;

window.addEventListener("dragenter", (e) => {
    if (hasFiles(e)) {
        dragDepth++;
        $("#drop").classList.add("on");
    }
});

window.addEventListener("dragleave", (e) => {
    if (hasFiles(e)) {
        dragDepth = Math.max(0, dragDepth - 1);
        if (!dragDepth) {
            $("#drop").classList.remove("on");
        }
    }
});

window.addEventListener("dragover", (e) => {
    if (hasFiles(e)) {
        e.preventDefault();
    }
});

window.addEventListener("drop", (e) => {
    if (hasFiles(e)) {
        e.preventDefault();
        dragDepth = 0;
        $("#drop").classList.remove("on");
        addFiles(e.dataTransfer.files);
    }
});

window.addEventListener("paste", (e) => {
    let fs = [...(e.clipboardData?.files || [])];
    if (fs.length) {
        e.preventDefault();
        addFiles(fs);
    }
});

window.addEventListener("keydown", (e) => {
    let t = e.target;
    let typing = t.matches("input,textarea,select");
    if ((e.metaKey || e.ctrlKey) && !typing) {
        let key = e.key.toLowerCase();
        if (key === "z" && !e.shiftKey) {
            undo();
            e.preventDefault();
        }
        else if ((key === "z" && e.shiftKey) || key === "y") {
            redo();
            e.preventDefault();
        }
        return;
    }
    if (typing || e.metaKey || e.ctrlKey || e.altKey) {
        return;
    }
    if (e.key === "\\" && !e.repeat) {
        setOriginal(true);
        return;
    }
    if (e.key === "ArrowLeft") {
        select(currentIndex - 1);
        e.preventDefault();
    }
    else if (e.key === "ArrowRight") {
        select(currentIndex + 1);
        e.preventDefault();
    }
});

$("#saveOne").addEventListener("click", () => {
    let post = postFor(currentIndex);
    if (post) {
        saveFiles(
            [post.number],
            `${slug(currentSettings().prefix || profile().name)}_${String(post.number + 1).padStart(2, "0")}.zip`
        );
    }
});

$("#saveAll").addEventListener("click", () =>
    saveFiles(
        buildPosts().map((post) => post.number),
        `${slug(currentSettings().prefix || profile().name)}_${stamp()}.zip`
    )
);

$("#shareBtn").addEventListener("click", share);



// Saved queue (IndexedDB)
// Photos, their crops and the "already posted" grid tiles survive a reload. Settings stay in localStorage.
let DB_NAME = "matte";

let DB_VERSION = 1;

let DB_STORES = ["photos", "existing", "inbox", "meta"];

let dbPromise = null;

function openDatabase() {
    if (!("indexedDB" in window)) {
        return Promise.resolve(null);
    }
    if (!dbPromise) {
        dbPromise = new Promise((resolve) => {
            let request = indexedDB.open(DB_NAME, DB_VERSION);
            request.onupgradeneeded = () => {
                let db = request.result;
                for (let name of DB_STORES) {
                    if (!db.objectStoreNames.contains(name)) {
                        db.createObjectStore(name, { keyPath: "id" });
                    }
                }
            };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => resolve(null);
        });
    }
    return dbPromise;
}

async function dbRun(storeName, mode, action) {
    let db = await openDatabase();
    if (!db) {
        return null;
    }
    return new Promise((resolve) => {
        let tx;
        try {
            tx = db.transaction(storeName, mode);
        }
        catch (e) {
            resolve(null);
            return;
        }
        let request = action(tx.objectStore(storeName));
        tx.oncomplete = () => resolve(request && "result" in request ? request.result : null);
        tx.onerror = () => resolve(null);
        tx.onabort = () => resolve(null);
    });
}

function storePhoto(item) {
    if (!state.keepPhotos) {
        return;
    }
    dbRun("photos", "readwrite", (store) => store.put({ id: item.id, file: item.file }));
}

function queueRecord() {
    return {
        id: "queue",
        order: items.map((item) => item.id),
        items: items.map((item) => ({
            id: item.id,
            name: item.name,
            rot: item.rot,
            zoom: item.zoom,
            fx: item.fx,
            fy: item.fy,
            split: item.split,
            layout: item.layout,
            lock: item.lock,
            title: item.title,
            place: item.place
        }))
    };
}

let persistT;

let persistedQueue = "";

function persistQueueSoon() {
    if (!state.keepPhotos) {
        return;
    }
    clearTimeout(persistT);
    persistT = setTimeout(persistQueue, 800);
}

async function persistQueue() {
    let record = queueRecord();
    let text = JSON.stringify(record);
    if (text === persistedQueue) {
        return;
    }
    persistedQueue = text;
    await dbRun("meta", "readwrite", (store) => store.put(record));
    let keys = (await dbRun("photos", "readonly", (store) => store.getAllKeys())) || [];
    let wanted = new Set(record.order);
    await dbRun("photos", "readwrite", (store) => {
        for (let key of keys) {
            if (!wanted.has(key)) {
                store.delete(key);
            }
        }
        for (let item of items) {
            if (!keys.includes(item.id)) {
                store.put({ id: item.id, file: item.file });
            }
        }
        return null;
    });
}

async function restoreQueue() {
    if (!state.keepPhotos) {
        return;
    }
    let record = await dbRun("meta", "readonly", (store) => store.get("queue"));
    let photos = (await dbRun("photos", "readonly", (store) => store.getAll())) || [];
    if (record && record.order && record.order.length && photos.length) {
        let files = new Map(photos.map((photo) => [photo.id, photo.file]));
        let saved = new Map((record.items || []).map((meta) => [meta.id, meta]));
        let order = record.order.filter((id) => files.has(id));
        showProgress(0, `Restoring ${order.length} photo${order.length === 1 ? "" : "s"}…`);
        for (let i = 0; i < order.length; i++) {
            try {
                let item = await createItem(files.get(order[i]), order[i]);
                Object.assign(item, saved.get(order[i]) || {});
                if (item.rot) {
                    item.thumb = thumbURL(prevSrc(item));
                    item.palette = dominantColors(prevSrc(item));
                }
                items.push(item);
                itemPool.set(item.id, item);
            }
            catch (e) {}
            showProgress((i + 1) / order.length, `Restoring ${i + 1}/${order.length}…`);
        }
        showProgress(-1);
        if (items.length) {
            currentIndex = 0;
        }
        persistedQueue = JSON.stringify(queueRecord());
    }
    let existing = (await dbRun("existing", "readonly", (store) => store.getAll())) || [];
    existing.sort((a, b) => a.order - b.order);
    for (let entry of existing) {
        existingPosts.push({ id: entry.id, file: entry.file, order: entry.order, url: URL.createObjectURL(entry.file) });
    }
}

async function clearLibrary() {
    for (let name of ["photos", "existing", "meta"]) {
        await dbRun(name, "readwrite", (store) => store.clear());
    }
    persistedQueue = "";
}

// Photos shared into the installed app from the phone's share sheet land here (see sw.js)
async function takeSharedPhotos() {
    let params = new URLSearchParams(location.search);
    if (!params.has("shared")) {
        return;
    }
    history.replaceState(null, "", location.pathname);
    let entries = (await dbRun("inbox", "readonly", (store) => store.getAll())) || [];
    await dbRun("inbox", "readwrite", (store) => store.clear());
    let files = entries.map((entry) => entry.file).filter(Boolean);
    if (files.length) {
        await addFiles(files);
        toast(`Got ${files.length} photo${files.length === 1 ? "" : "s"} from the share sheet`);
    }
}



// Already-posted tiles for the grid planner
let existingPosts = [];

async function addExisting(list) {
    let files = [...list].filter((f) => (f.type || "").startsWith("image/"));
    let start = existingPosts.length ? Math.max(...existingPosts.map((e) => e.order)) + 1 : 0;
    files.forEach((file, i) => {
        let entry = { id: uid(), file, order: start + i, url: URL.createObjectURL(file) };
        existingPosts.push(entry);
        if (state.keepPhotos) {
            dbRun("existing", "readwrite", (store) => store.put({ id: entry.id, file: entry.file, order: entry.order }));
        }
    });
    schedule();
}

function removeExisting(id) {
    let i = existingPosts.findIndex((entry) => entry.id === id);
    if (i < 0) {
        return;
    }
    URL.revokeObjectURL(existingPosts[i].url);
    existingPosts.splice(i, 1);
    dbRun("existing", "readwrite", (store) => store.delete(id));
    schedule();
}

function movePost(fromNumber, toNumber) {
    let posts = buildPosts();
    let from = posts[fromNumber],
        to = posts[toNumber];
    if (!from || !to || from === to) {
        return;
    }
    let selected = items[currentIndex];
    let block = items.splice(from.index, from.members.length);
    let target = items.indexOf(to.item);
    let insertAt = fromNumber < toNumber ? target + to.members.length : target;
    items.splice(insertAt, 0, ...block);
    currentIndex = Math.max(0, items.indexOf(selected));
    renderStrip();
    schedule();
}



// Undo / redo
let undoStack = [];

let undoAt = -1;

let undoLast = "";

let restoring = false;

let rememberT;

function snapshot() {
    return JSON.stringify({
        profiles: state.profiles,
        active: state.active,
        items: items.map((item) => ({
            id: item.id,
            rot: item.rot,
            zoom: item.zoom,
            fx: item.fx,
            fy: item.fy,
            split: item.split,
            layout: item.layout,
            lock: item.lock,
            title: item.title,
            place: item.place
        }))
    });
}

function rememberSoon() {
    if (restoring) {
        return;
    }
    clearTimeout(rememberT);
    rememberT = setTimeout(remember, 350);
}

function remember() {
    let snap = snapshot();
    if (snap === undoLast) {
        return;
    }
    undoStack = undoStack.slice(0, undoAt + 1);
    undoStack.push(snap);
    if (undoStack.length > 60) {
        undoStack.shift();
    }
    undoAt = undoStack.length - 1;
    undoLast = snap;
    persistQueueSoon();
    updateUndoButtons();
}

function restoreSnapshot(snap) {
    restoring = true;
    let data = JSON.parse(snap);
    let selected = items[currentIndex];
    state.profiles = data.profiles;
    state.active = data.active;
    items.length = 0;
    for (let meta of data.items) {
        let item = itemPool.get(meta.id);
        if (!item) {
            continue;
        }
        let turned = item.rot !== meta.rot;
        Object.assign(item, meta);
        if (turned) {
            item.thumb = thumbURL(prevSrc(item));
            item.palette = dominantColors(prevSrc(item));
        }
        items.push(item);
    }
    currentIndex = selected && items.includes(selected) ? items.indexOf(selected) : Math.min(currentIndex, items.length - 1);
    undoLast = snap;
    save();
    renderProfiles();
    syncControls();
    renderStrip();
    schedule();
    persistQueueSoon();
    updateUndoButtons();
    setTimeout(() => {
        restoring = false;
    }, 400);
}

function undo() {
    if (undoAt > 0) {
        undoAt--;
        restoreSnapshot(undoStack[undoAt]);
    }
}

function redo() {
    if (undoAt < undoStack.length - 1) {
        undoAt++;
        restoreSnapshot(undoStack[undoAt]);
    }
}

function updateUndoButtons() {
    $("#undoBtn").disabled = undoAt <= 0;
    $("#redoBtn").disabled = undoAt >= undoStack.length - 1;
}

$("#undoBtn").addEventListener("click", undo);

$("#keepTog").addEventListener("change", async (e) => {
    state.keepPhotos = e.target.checked;
    save();
    if (state.keepPhotos) {
        items.forEach((item) => storePhoto(item));
        existingPosts.forEach((entry) =>
            dbRun("existing", "readwrite", (store) => store.put({ id: entry.id, file: entry.file, order: entry.order }))
        );
        persistQueue();
        toast("Photos will still be here next time you open MATTE");
    }
    else {
        await clearLibrary();
        toast("Saved photos cleared. The queue now only lives until you close the tab");
    }
});

$("#redoBtn").addEventListener("click", redo);



// Before / after
let showOriginal = false;

function setOriginal(on) {
    if (showOriginal === on) {
        return;
    }
    showOriginal = on;
    $("#origBtn").classList.toggle("on", on);
    schedule();
}

$("#origBtn").addEventListener("pointerdown", (e) => {
    e.preventDefault();
    setOriginal(true);
});

$("#origBtn").addEventListener("pointerup", () => setOriginal(false));

$("#origBtn").addEventListener("pointerleave", () => setOriginal(false));

$("#origBtn").addEventListener("pointercancel", () => setOriginal(false));



// Install as an app
let installPrompt = null;

window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installPrompt = e;
    $("#installBtn").hidden = false;
});

$("#installBtn").addEventListener("click", async () => {
    $("#menu").open = false;
    if (installPrompt) {
        installPrompt.prompt();
        await installPrompt.userChoice.catch(() => null);
        installPrompt = null;
        $("#installBtn").hidden = true;
    }
});

function registerServiceWorker() {
    let local = location.hostname === "localhost" || location.hostname === "127.0.0.1";
    if (!("serviceWorker" in navigator) || (location.protocol !== "https:" && !local)) {
        return;
    }
    navigator.serviceWorker.register("sw.js").catch(() => {});
    if (navigator.storage && navigator.storage.persist) {
        navigator.storage.persist().catch(() => {});
    }
}



window.addEventListener("keyup", (e) => {
    if (e.key === "\\") {
        setOriginal(false);
    }
});

$("#existingIn").addEventListener("change", (e) => {
    addExisting(e.target.files);
    e.target.value = "";
});



// Toast + progress
let toastT;

function toast(msg) {
    let t = $("#toast");
    t.textContent = msg;
    t.classList.add("on");
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove("on"), 3200);
}

function showProgress(p, label) {
    let box = $("#progress");
    if (p < 0) {
        box.classList.remove("on");
        return;
    }
    box.classList.add("on");
    if (label) {
        $("#progLabel").textContent = label;
    }
    $("#progBar").style.width = Math.round(p * 100) + "%";
}



// Boot
async function boot() {
    renderProfiles();
    renderTemplates();
    buildControls();
    $("#keepTog").checked = state.keepPhotos;
    renderStrip();
    schedule();
    await restoreQueue();
    await takeSharedPhotos();
    renderStrip();
    schedule();
    remember();
    registerServiceWorker();
}

boot();
