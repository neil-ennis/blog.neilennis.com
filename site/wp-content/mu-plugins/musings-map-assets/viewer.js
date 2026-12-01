(() => {
    const figures = document.querySelectorAll('.musings-restored-map[data-map]');
    if (!figures.length) return;

    const assetBase = new URL('.', document.currentScript.src);
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = new URL('leaflet/leaflet.css', assetBase);
    document.head.append(css);

    const leaflet = new Promise((resolve, reject) => {
        if (window.L?.geoJSON) {
            resolve(window.L);
            return;
        }
        const script = document.createElement('script');
        script.src = new URL('leaflet/leaflet.js', assetBase);
        script.onload = () => window.L?.geoJSON ? resolve(window.L) : reject(new Error('Leaflet unavailable'));
        script.onerror = reject;
        document.head.append(script);
    });

    function parseTrack(text) {
        const doc = new DOMParser().parseFromString(text, 'application/xml');
        const segments = [...doc.getElementsByTagNameNS('*', 'trkseg')];
        if (doc.documentElement.localName !== 'gpx' || !segments.length) throw new Error('Invalid GPX');
        const lines = segments.map((segment) => ({
            type: 'Feature',
            properties: {},
            geometry: {
                type: 'LineString',
                coordinates: [...segment.getElementsByTagNameNS('*', 'trkpt')].map(
                    (point) => [Number(point.getAttribute('lon')), Number(point.getAttribute('lat'))]
                ),
            },
        }));
        return {type: 'FeatureCollection', features: lines};
    }

    function popup(layer, data) {
        const content = document.createElement('div');
        if (data.name) {
            const name = document.createElement('strong');
            name.textContent = data.name;
            content.append(name);
        }
        if (data.details) {
            const description = document.createElement('p');
            description.textContent = data.details;
            description.style.whiteSpace = 'pre-line';
            content.append(description);
        }
        for (const item of data.links ?? []) {
            const url = new URL(item.url);
            if (!['https:', 'http:'].includes(url.protocol)) continue;
            const link = document.createElement('a');
            link.href = url;
            link.textContent = item.label;
            content.append(document.createElement('br'), link);
        }
        for (const url of data.photos ?? []) {
            if (!url.startsWith('https://cdn.neilennis.com/blog/google-map-archive/photos/')) continue;
            const image = document.createElement('img');
            image.src = url;
            image.alt = data.name || '';
            image.loading = 'lazy';
            image.style.cssText = 'display:block;max-width:100%;max-height:240px;object-fit:contain;margin:.5em 0';
            content.append(image);
        }
        if (content.childNodes.length) layer.bindPopup(content, {maxHeight: 330});
    }

    async function show(figure) {
        const panel = figure.querySelector('.musings-map-panel');
        try {
            const source = new URL(figure.dataset.map, location.origin);
            if (source.origin !== location.origin || !source.pathname.startsWith(assetBase.pathname + 'data/')) throw new Error('Unknown map origin');
            const [L, response] = await Promise.all([leaflet, fetch(source)]);
            if (!response.ok) throw new Error('Map source unavailable');
            const data = source.pathname.endsWith('.gpx') ? parseTrack(await response.text()) : await response.json();
            panel.style.cssText = 'height:450px;max-height:65vh;width:100%;position:relative;margin:0 0 .6em';
            const map = L.map(panel, {scrollWheelZoom: false, preferCanvas: true});
            L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
                maxZoom: 19,
            }).addTo(map);
            const layer = L.geoJSON(data, {
                style: (feature) => ({color: '#17618c', weight: 4, opacity: .9, fillOpacity: .2, ...feature.properties?.style}),
                pointToLayer: (feature, latlng) => L.circleMarker(latlng, {
                    radius: 6, weight: 1, color: 'white', fillColor: feature.properties?.style?.color || '#17618c',
                    fillOpacity: .9,
                }),
                onEachFeature: (feature, child) => popup(child, feature.properties ?? {}),
            }).addTo(map);
            const bounds = layer.getBounds();
            if (!bounds.isValid()) throw new Error('Map has no geometry');
            map.fitBounds(bounds, {padding: [15, 15], maxZoom: 15});
            figure.dataset.mapStatus = 'ready';
        } catch {
            panel.style.cssText = '';
            panel.textContent = 'The map could not load. Use the download links below.';
            figure.dataset.mapStatus = 'unavailable';
        }
    }

    if (!('IntersectionObserver' in window)) {
        figures.forEach(show);
        return;
    }
    const observer = new IntersectionObserver((entries) => {
        for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            observer.unobserve(entry.target);
            show(entry.target);
        }
    }, {rootMargin: '250px'});
    figures.forEach((figure) => observer.observe(figure));
})();
