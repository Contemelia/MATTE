"use strict";

// MATTE service worker: offline app shell, cached fonts, and the share-sheet inbox.



let VERSION = "matte-2026121701";

let FONT_CACHE = "matte-fonts";

let SHELL = [
    "./",
    "./index.html",
    "./skin.css",
    "./matte.js",
    "./manifest.webmanifest",
    "./Assets/contemelia.svg",
    "./Assets/contemelia-inner.svg",
    "./Assets/contemelia-outer.svg",
    "./Assets/icon-192.png",
    "./Assets/icon-512.png",
    "./Assets/apple-touch-icon.png"
];



// Install and clean-up
self.addEventListener("install", (event) => {
    event.waitUntil(
        caches
            .open(VERSION)
            .then((cache) => cache.addAll(SHELL))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) => Promise.all(keys.filter((key) => key !== VERSION && key !== FONT_CACHE).map((key) => caches.delete(key))))
            .then(() => self.clients.claim())
    );
});



// Share target: photos shared from the gallery are parked in IndexedDB for the page to pick up
function openInbox() {
    return new Promise((resolve, reject) => {
        let request = indexedDB.open("matte", 1);
        request.onupgradeneeded = () => {
            let db = request.result;
            for (let name of ["photos", "existing", "inbox", "meta"]) {
                if (!db.objectStoreNames.contains(name)) {
                    db.createObjectStore(name, { keyPath: "id" });
                }
            }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

async function receiveShare(request) {
    let data = await request.formData();
    let files = data.getAll("photos").filter((file) => file && file.size);
    let db = await openInbox();
    await new Promise((resolve) => {
        let tx = db.transaction("inbox", "readwrite");
        let store = tx.objectStore("inbox");
        files.forEach((file, i) => {
            store.put({ id: Date.now() + "-" + i, file });
        });
        tx.oncomplete = resolve;
        tx.onerror = resolve;
    });
    return Response.redirect("./?shared=1", 303);
}



// Fetch: network first for the app (so updates land), cache first for fonts
self.addEventListener("fetch", (event) => {
    let request = event.request;
    let url = new URL(request.url);
    if (request.method === "POST" && url.pathname.endsWith("/share-target")) {
        event.respondWith(receiveShare(request));
        return;
    }
    if (request.method !== "GET") {
        return;
    }
    if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
        event.respondWith(
            caches.open(FONT_CACHE).then(async (cache) => {
                let cached = await cache.match(request);
                if (cached) {
                    return cached;
                }
                let response = await fetch(request);
                if (response.ok || response.type === "opaque") {
                    cache.put(request, response.clone());
                }
                return response;
            })
        );
        return;
    }
    if (url.origin !== location.origin) {
        return;
    }
    event.respondWith(
        fetch(request)
            .then((response) => {
                if (response.ok) {
                    let copy = response.clone();
                    caches.open(VERSION).then((cache) => cache.put(request, copy));
                }
                return response;
            })
            .catch(async () => (await caches.match(request)) || (await caches.match("./index.html")))
    );
});
