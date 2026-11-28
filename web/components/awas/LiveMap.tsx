'use client';

import { useEffect, useRef, useState } from 'react';
import { LngLatBounds, Map as MapLibre, Marker, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { INK, STATUS_STYLE, type Status } from './theme';

export interface MapArea {
  id: string;
  name: string;
  lat: number;
  lng: number;
  status: Status;
  /** True while an operator-verified warning covers the area. */
  warning: boolean;
}

export interface MapSite {
  id: string;
  name: string;
  lat: number;
  lng: number;
  /** The area the site is in, so the map can show every site in an area together. */
  areaId?: string;
  status: Status;
  /** True while an alert at this site waits for an operator. */
  alert: boolean;
}

// The map library runs part of itself in a worker. It is served from public/
// (a copy of node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs: copy it again
// after upgrading the library).
setWorkerUrl('/maplibre-gl-worker.mjs');

// OpenStreetMap tiles need no key. If they cannot load, the plain background
// stays and every marker still shows, so the map never goes blank.
const STYLE = {
  version: 8 as const,
  sources: {
    osm: {
      type: 'raster' as const,
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors',
    },
  },
  layers: [
    { id: 'paper', type: 'background' as const, paint: { 'background-color': '#e3e9e6' } },
    { id: 'osm', type: 'raster' as const, source: 'osm', paint: { 'raster-saturation': -0.6, 'raster-opacity': 0.85 } },
  ],
};

function areaElement() {
  const el = document.createElement('div');
  el.style.pointerEvents = 'none';
  el.innerHTML =
    '<div data-ring style="width:120px;height:120px;border-radius:9999px;border:2px solid;display:flex;align-items:flex-end;justify-content:center">' +
    '<span data-label style="transform:translateY(130%);white-space:nowrap;font:600 11px system-ui;padding:2px 8px;border-radius:9999px"></span></div>';
  return el;
}

function siteElement(onClick: () => void) {
  const el = document.createElement('button');
  el.type = 'button';
  el.style.cursor = 'pointer';
  el.style.background = 'transparent';
  el.style.border = '0';
  el.style.padding = '0';
  el.innerHTML =
    '<span style="position:relative;display:flex;flex-direction:column;align-items:center">' +
    '<span data-ping class="animate-ping" style="position:absolute;top:0;width:28px;height:28px;border-radius:9999px"></span>' +
    '<span data-dot style="position:relative;width:28px;height:28px;border-radius:9999px;border:3px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.45)"></span>' +
    '<span data-name style="margin-top:3px;white-space:nowrap;font:700 12px system-ui;padding:2px 8px;border-radius:6px;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.25)"></span></span>';
  el.addEventListener('click', onClick);
  return el;
}

/** The live map: each area as a ring and each kiosk site as a dot, coloured by level. */
export default function LiveMap({
  areas,
  sites,
  selectedSiteId,
  onSelectSite,
  frameAreaId = null,
  focusTick = 0,
}: {
  areas: MapArea[];
  sites: MapSite[];
  selectedSiteId: string | null;
  onSelectSite: (siteId: string) => void;
  /** Show this whole area together with the chosen site, for a warning that covers the area. */
  frameAreaId?: string | null;
  /** Goes up each time the operator asks to see the chosen site, so asking twice moves the map again. */
  focusTick?: number;
}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibre | null>(null);
  const areaMarkers = useRef(new Map<string, Marker>());
  const siteMarkers = useRef(new Map<string, Marker>());
  const fitted = useRef(false);
  const select = useRef(onSelectSite);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    select.current = onSelectSite;
  }, [onSelectSite]);

  useEffect(() => {
    if (!container.current) return;
    const areaStore = areaMarkers.current;
    const siteStore = siteMarkers.current;
    let map: MapLibre;
    try {
      map = new MapLibre({
        container: container.current,
        style: STYLE,
        center: [101.495, 3.04],
        zoom: 11,
        attributionControl: { compact: true },
      });
    } catch {
      setFailed(true);
      return;
    }
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      areaStore.clear();
      siteStore.clear();
      fitted.current = false;
    };
  }, []);

  // Keep markers in step with the data.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    for (const a of areas) {
      let marker = areaMarkers.current.get(a.id);
      if (!marker) {
        marker = new Marker({ element: areaElement() }).setLngLat([a.lng, a.lat]).addTo(map);
        areaMarkers.current.set(a.id, marker);
      }
      const style = STATUS_STYLE[a.status];
      const el = marker.getElement();
      const ring = el.querySelector<HTMLElement>('[data-ring]')!;
      const label = el.querySelector<HTMLElement>('[data-label]')!;
      const calm = a.status === 'SAFE' && !a.warning;
      ring.style.borderColor = style.bg;
      ring.style.background = `${style.bg}${calm ? '14' : a.warning ? '66' : '40'}`;
      ring.style.borderStyle = a.warning ? 'solid' : 'dashed';
      ring.className = a.warning ? 'animate-pulse' : '';
      label.textContent = `${a.name} · ${a.warning ? 'WARNING' : style.label.en}`;
      label.style.background = calm ? '#ffffffcc' : style.bg;
      label.style.color = calm ? INK : style.fg;
    }

    for (const s of sites) {
      let marker = siteMarkers.current.get(s.id);
      if (!marker) {
        const id = s.id;
        marker = new Marker({ element: siteElement(() => select.current(id)) })
          .setLngLat([s.lng, s.lat])
          .addTo(map);
        siteMarkers.current.set(s.id, marker);
      }
      const style = STATUS_STYLE[s.status];
      const el = marker.getElement();
      el.setAttribute('aria-label', `${s.name}: ${style.label.en}${s.alert ? ', alert waiting' : ''}`);
      el.style.zIndex = s.alert ? '3' : s.status === 'SAFE' ? '1' : '2';
      el.querySelector<HTMLElement>('[data-dot]')!.style.background = style.bg;
      const ping = el.querySelector<HTMLElement>('[data-ping]')!;
      ping.style.background = style.bg;
      ping.style.display = s.alert ? 'block' : 'none';
      const name = el.querySelector<HTMLElement>('[data-name]')!;
      name.textContent = s.name;
      name.style.outline = s.id === selectedSiteId ? `2px solid ${INK}` : 'none';
    }

    if (!fitted.current && sites.length > 0) {
      const bounds = new LngLatBounds();
      for (const s of sites) bounds.extend([s.lng, s.lat]);
      for (const a of areas) bounds.extend([a.lng, a.lat]);
      map.fitBounds(bounds, { padding: 70, duration: 0, maxZoom: 14 });
      fitted.current = true;
    }
  }, [areas, sites, selectedSiteId]);

  // Go to the chosen site.
  useEffect(() => {
    const map = mapRef.current;
    const site = sites.find((s) => s.id === selectedSiteId);
    if (!map || !site) return;
    const area = frameAreaId ? areas.find((a) => a.id === frameAreaId) : undefined;
    if (area) {
      // The chosen site, the area's centre and every other site in the area,
      // with room for the area's ring and its label.
      const bounds = new LngLatBounds().extend([site.lng, site.lat]).extend([area.lng, area.lat]);
      for (const s of sites) if (s.areaId === area.id) bounds.extend([s.lng, s.lat]);
      map.fitBounds(bounds, { padding: 110, maxZoom: 14, duration: 800 });
    } else {
      map.flyTo({ center: [site.lng, site.lat], zoom: 14, duration: 800 });
    }
    // Only when the choice changes, not on every data refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSiteId, frameAreaId, focusTick]);

  if (failed) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-sm">
        The map could not start in this browser. The list beside it shows the same kiosks and levels.
      </div>
    );
  }
  return <div ref={container} className="h-full w-full" aria-label="Map of kiosks and areas" />;
}
