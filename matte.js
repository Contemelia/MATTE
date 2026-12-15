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
    "1.91:1": 566 / 1080
};

let FONTS = ["Inter", "Space Grotesk", "IBM Plex Mono", "JetBrains Mono", "Instrument Serif", "Playfair Display", "system-ui"];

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
    "fnum"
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
            padX: 5.5,
            padTop: 5.5,
            padBottom: 24,
            radius: 0,
            shadow: 0,
            strokeW: 0,
            grain: 6,
            bgMode: "solid",
            bgColor: "#fbfaf6",
            cap: textStyle({
                tpl: "{title}",
                align: "left",
                font: "Instrument Serif",
                italic: true,
                size: 56,
                lh: 1.15,
                color: "#1d1c1a",
                opacity: 92
            }),
            sig: textStyle({
                tpl: "{date}",
                align: "right",
                font: "IBM Plex Mono",
                size: 21,
                tracking: 4,
                color: "#1d1c1a",
                opacity: 50
            })
        }
    },
    ambient: {
        name: "Ambient blur",
        sw: "linear-gradient(135deg,#7b8a9a,#3c4652)",
        s: {
            fit: "contain",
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
            return j;
        }
    } catch (e) {}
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
        } catch (e) {}
    }, 250);
}

let items = []; // photos in the queue (shared across profiles)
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
    } catch (e) {}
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
    } catch (e) {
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
    let box = {
        x: px,
        y: pt,
        w: Math.max(1, W - 2 * px),
        h: Math.max(1, H - pt - pb)
    };
    let base = settings.fit === "cover" ? Math.max(box.w / iw, box.h / ih) : Math.min(box.w / iw, box.h / ih);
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
    return {
        W,
        H,
        w,
        h,
        k,
        n,
        box,
        sc,
        dx,
        dy,
        dw,
        dh,
        vis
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
    } catch (e) {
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
        geometry.vis.w > 0 && geometry.vis.h > 0
            ? {
                  ...geometry.vis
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

function frame(item, idx, total, settings, src, slideWidth, n) {
    let geometry = layout(src.width, src.height, settings, item, slideWidth, n);
    let c = createCanvas(geometry.W, geometry.H),
        context = c.getContext("2d");
    context.imageSmoothingQuality = "high";
    drawBg(context, settings, geometry, src, item);
    let visible = geometry.vis,
        r = Math.min(settings.radius * geometry.k, visible.w / 2, visible.h / 2);
    if (visible.w > 0 && visible.h > 0) {
        if (settings.shadow > 0) {
            let a = settings.shadow / 100;
            context.save();
            context.shadowColor = `rgba(0,0,0,${0.18 + 0.42 * a})`;
            context.shadowBlur = (6 + 70 * a) * geometry.k;
            context.shadowOffsetY = (2 + 22 * a) * geometry.k;
            context.fillStyle = "#000";
            traceRoundedRect(context, visible, r);
            context.fill();
            context.restore();
        }
        context.save();
        traceRoundedRect(context, visible, r);
        context.clip();
        context.drawImage(src, geometry.dx, geometry.dy, geometry.dw, geometry.dh);
        context.restore();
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
                Math.max(0, r - hw)
            );
            context.stroke();
            context.restore();
        }
    }
    if (settings.grain > 0) {
        grain(context, geometry, settings.grain);
    }
    let data = itemData(item, idx, settings, total);
    drawText(context, settings.cap, data, geometry);
    drawText(context, settings.sig, data, geometry);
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



// Fonts
let fontsReady = new Set();

async function ensureFonts(settings) {
    if (!document.fonts || !document.fonts.load) {
        return;
    }
    let need = [];
    for (let style of [settings.cap, settings.sig]) {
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
            let { img, url } = await loadImage(f);
            let nw = img.naturalWidth,
                nh = img.naturalHeight;
            let pf = Math.min(1, PREVIEW_MAX / Math.max(nw, nh));
            let prev = resample(img, nw * pf, nh * pf);
            URL.revokeObjectURL(url);
            img.src = "";
            let ex = {};
            if (/jpe?g/i.test(f.type) || /\.jpe?g$/i.test(f.name)) {
                try {
                    ex = exifInfo(parseExif(await f.slice(0, 512 * 1024).arrayBuffer()));
                } catch (e) {}
            }
            items.push({
                id: uid(),
                file: f,
                name: f.name,
                nw,
                nh,
                ex,
                prev,
                rot: 0,
                zoom: 1,
                fx: 0.5,
                fy: 0.5,
                split: "inherit",
                title: "",
                place: "",
                avg: avgColor(prev),
                thumb: thumbURL(prev)
            });
        } catch (e) {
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
async function fullSource(item, settings) {
    let [iw, ih] = rotDims(item),
        n = splitN(item, settings);
    let sc = layout(iw, ih, settings, item, settings.width, n).sc;
    if (n > 1 && settings.splitLead) {
        sc = Math.max(sc, layout(iw, ih, settings, item, settings.width, 1).sc);
    }
    let f = Math.min(1, sc);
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

function toBlob(c, type, q) {
    return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("encode failed"))), type, q));
}

async function renderFiles(idxs) {
    let settings = currentSettings(),
        type = settings.format === "png" ? "image/png" : "image/jpeg",
        ext = settings.format === "png" ? "png" : "jpg",
        q = settings.quality / 100;
    let prefix = slug(settings.prefix || profile().name);
    let digits = Math.max(2, String(items.length).length);
    await ensureFonts(settings);
    let files = [];
    showProgress(0, "Rendering full size…");
    try {
        for (let j = 0; j < idxs.length; j++) {
            let i = idxs[j],
                item = items[i];
            let src = await fullSource(item, settings);
            let res = compose(item, i, items.length, settings, src, settings.width);
            for (let k = 0; k < res.slides.length; k++) {
                let c = res.slides[k];
                files.push({
                    name: `${prefix}_${String(i + 1).padStart(digits, "0")}${res.slides.length > 1 ? "-" + (k + 1) : ""}.${ext}`,
                    blob: await toBlob(c, type, q),
                    type
                });
                c.width = 0;
            }
            src.width = 0;
            showProgress((j + 1) / idxs.length, `Rendered ${j + 1}/${idxs.length}`);
            await new Promise((r) => setTimeout(r, 0));
        }
    } catch (e) {
        console.error(e);
        showProgress(-1);
        toast("Export failed: " + e.message);
        return null;
    }
    showProgress(-1);
    return files;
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

async function saveFiles(idxs, zipName) {
    if (!items.length) {
        return;
    }
    let files = await renderFiles(idxs);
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
    } catch (e) {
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
        } catch (e) {
            if (e.name !== "AbortError") {
                toast("Sharing failed here. Use Save instead.");
            }
        }
        return;
    }
    if (currentIndex < 0) {
        return;
    }
    let files = await renderFiles([currentIndex]);
    if (!files) {
        return;
    }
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

let SCHEMA = [
    {
        title: "Format",
        id: "format",
        open: true,
        items: [
            SEG("aspect", "Post ratio", [
                ["3:4", "3:4"],
                ["4:5", "4:5"],
                ["1:1", "1:1"],
                ["1.91:1", "1.91:1"]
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
                [1440, "1440px"]
            ])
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
            SEG("bgMode", "Fill", [
                ["solid", "Solid"],
                ["gradient", "Gradient"],
                ["average", "Photo tone"],
                ["blur", "Blur"]
            ]),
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
                show: (settings) => settings.bgMode === "average" || settings.bgMode === "blur",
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
    } catch (e) {
        return {};
    }
})();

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
            } catch (e) {}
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
    setPath(currentSettings(), k, v);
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
    } catch (e) {
        toast("Couldn’t import that file: " + e.message);
    }
}

$("#menu").addEventListener("click", (e) => {
    let b = e.target.closest("button[data-act]");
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
    items.forEach((item, i) => {
        let b = makeElement("div", {
            class: "th" + (i === currentIndex ? " on" : ""),
            draggable: "true",
            title: item.name
        });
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
    $("#saveAll").textContent = items.length > 1 ? `Save all (${items.length}) .zip` : "Save all";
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
    let item = items.splice(i, 1)[0];
    if (item) {
        item.prev.width = 0;
        if (item._rc && item._rc !== item.prev) {
            item._rc.width = 0;
        }
    }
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
function syncItemBar() {
    let item = items[currentIndex];
    if (!item) {
        return;
    }
    let d = itemData(item, currentIndex, currentSettings(), items.length);
    $("#ibName").textContent = `${currentIndex + 1}. ${item.name}`;
    $("#ibMeta").textContent =
        [`${item.nw}×${item.nh}`, d.camera, d.lens, d.exposure, d.date].filter(Boolean).join(" · ") || "no EXIF";
    $("#ibZoom").value = item.zoom;
    $("#ibZoomOut").textContent = Math.round(item.zoom * 100) + "%";
    $("#ibSplit").value = item.split;
    if (document.activeElement !== $("#ibTitle")) {
        $("#ibTitle").value = item.title;
    }
    if (document.activeElement !== $("#ibPlace")) {
        $("#ibPlace").value = item.place;
    }
    $("#ibLeft").disabled = currentIndex <= 0;
    $("#ibRight").disabled = currentIndex >= items.length - 1;
}

function currentItem() {
    return items[currentIndex];
}

$("#ibZoom").addEventListener("input", (e) => {
    let item = currentItem();
    if (item) {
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

$("#ibRot").addEventListener("click", () => {
    let item = currentItem();
    if (!item) {
        return;
    }
    item.rot = (item.rot + 90) % 360;
    item.thumb = thumbURL(prevSrc(item));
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

function resetItem() {
    let item = currentItem();
    if (!item) {
        return;
    }
    item.zoom = 1;
    item.fx = 0.5;
    item.fy = 0.5;
    if (item.rot) {
        item.rot = 0;
        item.thumb = thumbURL(prevSrc(item));
        renderStrip();
    }
    schedule();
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
    else {
        renderFeed();
    }
}

let slidesEl = $("#slides"),
    slidesIn = $("#slidesIn");

let postTok = 0;

function stageInfo(res) {
    let settings = currentSettings(),
        { w, h } = slideDims(settings, settings.width);
    if (!res) {
        $("#stageinfo").textContent = `${profile().name} · ${w}×${h}`;
        return;
    }
    let cut = h * 0.75 < w ? Math.round((w - h * 0.75) / 2) : 0;
    let parts = [
        `${w}×${h}`,
        `${res.slides.length} slide${res.slides.length > 1 ? "s" : ""}`,
        cut ? `grid trims ${cut}px/side` : "grid: no trim"
    ];
    $("#stageinfo").textContent = parts.join(" · ");
}

async function renderPost() {
    let tok = ++postTok,
        item = items[currentIndex],
        settings = currentSettings();
    $("#empty").hidden = !!item;
    slidesEl.hidden = !item;
    if (!item) {
        slidesIn.innerHTML = "";
        stageInfo();
        return;
    }
    await ensureFonts(settings);
    if (tok !== postTok || items[currentIndex] !== item) {
        return;
    }
    let res = compose(item, currentIndex, items.length, settings, prevSrc(item), PREVIEW_U);
    let wraps = [...slidesIn.children];
    let same =
        wraps.length === res.slides.length &&
        wraps.every((w, i) => {
            let c = w.querySelector("canvas");
            return c.width === res.slides[i].width && c.height === res.slides[i].height;
        });
    if (!same) {
        slidesIn.innerHTML = "";
        res.slides.forEach((c) =>
            slidesIn.append(
                makeElement(
                    "div",
                    {
                        class: "slide"
                    },
                    createCanvas(c.width, c.height),
                    makeElement("span", {
                        class: "tag"
                    })
                )
            )
        );
        wraps = [...slidesIn.children];
    }
    res.slides.forEach((c, i) => {
        let vc = wraps[i].querySelector("canvas"),
            context = vc.getContext("2d");
        context.clearRect(0, 0, vc.width, vc.height);
        context.drawImage(c, 0, 0);
        vc._geometry = c._geometry;
        wraps[i].querySelector(".tag").textContent =
            res.slides.length > 1 ? (res.lead && i === 0 ? "full view" : `slide ${i + 1}/${res.slides.length}`) : "";
    });
    drawGuide(wraps, settings);
    layoutSlides();
    stageInfo(res);
    syncItemBar();
}

function drawGuide(wraps, settings) {
    wraps.forEach((w) => {
        let g = $(".guide", w);
        if (g) {
            g.remove();
        }
    });
    if (!state.guide || !wraps.length) {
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
            {
                class: "guide"
            },
            makeElement("div", {
                class: "sh",
                style: `left:0;width:${side}%`
            }),
            makeElement("div", {
                class: "sh",
                style: `right:0;width:${side}%`
            }),
            makeElement("div", {
                class: "ln",
                style: `left:${side}%`
            }),
            makeElement("div", {
                class: "ln",
                style: `left:${100 - side}%`
            }),
            makeElement(
                "span",
                {
                    class: "gl"
                },
                "grid thumbnail"
            )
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

async function renderGrid() {
    let wrap = $("#gridwrap"),
        settings = currentSettings();
    stageInfo();
    await ensureFonts(settings);
    let name = profile().name;
    let grid = makeElement("div", {
        class: "iggrid"
    });
    let order = items.map((_, i) => i);
    if (state.newestFirst) {
        order.reverse();
    }
    for (let i of order) {
        let item = items[i];
        let res = compose(item, i, items.length, settings, prevSrc(item), 300);
        let c = res.slides[0];
        let cell = makeElement(
            "div",
            {
                class: "cell" + (i === currentIndex ? " cur" : ""),
                title: `${i + 1}. ${item.name}`,
                onclick: () => {
                    currentIndex = i;
                    renderStrip();
                    setTab("post");
                }
            },
            c
        );
        if (res.slides.length > 1) {
            cell.append(
                makeElement("span", {
                    class: "multi"
                })
            );
        }
        if (res.slides.length > 1) {
            $(".multi", cell).innerHTML =
                '<svg viewBox="0 0 24 24" fill="#fff"><path d="M7 3h11a3 3 0 0 1 3 3v11h-2V6a1 1 0 0 0-1-1H7z"/><rect x="3" y="7" width="14" height="14" rx="2.5"/></svg>';
        }
        grid.append(cell);
    }
    let pad = (3 - (items.length % 3)) % 3;
    for (let i = 0; i < pad + (items.length ? 3 : 6); i++) {
        grid.append(
            makeElement("div", {
                class: "cell ph"
            })
        );
    }
    let tog = makeElement(
        "label",
        {
            class: "tog"
        },
        makeElement(
            "span",
            {
                class: "switch"
            },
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
        "Newest first (as posted)"
    );
    $("input", tog).checked = state.newestFirst;
    wrap.replaceChildren(
        makeElement(
            "div",
            {
                class: "gridopts"
            },
            makeElement("span", {}, items.length ? "Thumbnails are a 3:4 centre crop of slide 1" : "Add photos to see your grid"),
            tog
        ),
        makeElement(
            "div",
            {
                class: "igprofile"
            },
            makeElement(
                "div",
                {
                    class: "ighead"
                },
                makeElement(
                    "div",
                    {
                        class: "avatar"
                    },
                    (name.replace(/^@/, "")[0] || "?").toUpperCase()
                ),
                makeElement(
                    "div",
                    {},
                    makeElement(
                        "div",
                        {
                            class: "nm"
                        },
                        name.replace(/^@/, "")
                    ),
                    makeElement(
                        "div",
                        {
                            class: "st"
                        },
                        `${items.length} new post${items.length === 1 ? "" : "s"}`
                    )
                )
            ),
            makeElement(
                "div",
                {
                    class: "igtabs"
                },
                makeElement(
                    "span",
                    {
                        class: "on"
                    },
                    "▦"
                ),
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
        item = items[currentIndex],
        settings = currentSettings();
    stageInfo();
    if (!item) {
        wrap.replaceChildren(
            makeElement(
                "p",
                {
                    class: "muted"
                },
                "Add photos to preview the feed."
            )
        );
        return;
    }
    await ensureFonts(settings);
    let res = compose(item, currentIndex, items.length, settings, prevSrc(item), 540);
    let name = profile().name.replace(/^@/, "");
    let car = makeElement(
        "div",
        {
            class: "fcar"
        },
        ...res.slides
    );
    let count = makeElement(
        "span",
        {
            class: "fcount"
        },
        `1/${res.slides.length}`
    );
    let dots = makeElement(
        "div",
        {
            class: "fdots"
        },
        ...res.slides.map((_, i) =>
            makeElement("i", {
                class: i ? "" : "on"
            })
        )
    );
    car.addEventListener(
        "scroll",
        () => {
            let i = Math.round(car.scrollLeft / car.clientWidth);
            count.textContent = `${i + 1}/${res.slides.length}`;
            [...dots.children].forEach((d, j) => d.classList.toggle("on", j === i));
        },
        {
            passive: true
        }
    );
    wrap.replaceChildren(
        makeElement(
            "div",
            {
                class: "phone"
            },
            makeElement(
                "div",
                {
                    class: "fhead"
                },
                makeElement(
                    "div",
                    {
                        class: "avatar"
                    },
                    (name[0] || "?").toUpperCase()
                ),
                makeElement("span", {}, name),
                makeElement(
                    "span",
                    {
                        class: "more"
                    },
                    "•••"
                )
            ),
            makeElement(
                "div",
                {
                    class: "fcarw"
                },
                car,
                res.slides.length > 1 ? count : null
            ),
            makeElement(
                "div",
                {
                    class: "fact"
                },
                icon("heart"),
                icon("comment"),
                icon("send"),
                res.slides.length > 1 ? dots : null,
                makeElement("span", {
                    class: "sp"
                }),
                icon("save")
            ),
            makeElement(
                "div",
                {
                    class: "fcap"
                },
                makeElement("b", {}, name),
                item.title || ""
            )
        )
    );
}

function setTab(t) {
    tab = t;
    $$("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
    $("#view-post").hidden = t !== "post";
    $("#view-grid").hidden = t !== "grid";
    $("#view-feed").hidden = t !== "feed";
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
    if (!c || !currentItem()) {
        return;
    }
    e.preventDefault();
    try {
        slidesEl.setPointerCapture(e.pointerId);
    } catch (err) {}
    ptrs.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY
    });
    if (!drag) {
        drag = {
            idx: [...slidesIn.children].indexOf(c.parentNode)
        };
    }
    if (ptrs.size === 2) {
        drag.pinch0 = pointerDistance();
        drag.z0 = currentItem().zoom;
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
    if (ptrs.size >= 2) {
        if (drag.pinch0) {
            item.zoom = clamp((drag.z0 * pointerDistance()) / drag.pinch0, 0.5, 4);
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
        let item = currentItem();
        item.zoom = clamp(item.zoom * Math.exp(-e.deltaY * 0.0015), 0.5, 4);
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
    if (t.matches("input,textarea,select") || e.metaKey || e.ctrlKey || e.altKey) {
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
    if (currentIndex >= 0) {
        saveFiles(
            [currentIndex],
            `${slug(currentSettings().prefix || profile().name)}_${String(currentIndex + 1).padStart(2, "0")}.zip`
        );
    }
});

$("#saveAll").addEventListener("click", () =>
    saveFiles(
        items.map((_, i) => i),
        `${slug(currentSettings().prefix || profile().name)}_${stamp()}.zip`
    )
);

$("#shareBtn").addEventListener("click", share);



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
renderProfiles();
renderTemplates();
buildControls();
renderStrip();
schedule();
