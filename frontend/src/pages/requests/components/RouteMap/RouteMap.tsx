import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { LocateFixed } from 'lucide-react'
import { Button } from '@/components/Button'
import { classNames } from '@/utils/classNames'
import {
  ARACAJU_CENTER,
  getPointAlongRoute,
  type GeoPoint,
} from '../../utils/routeGeometry'
import './leafletIcons'
import styles from './RouteMap.module.scss'

const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors · <a href="https://routing.openstreetmap.de/about.html">Rotas OSRM/FOSSGIS</a> · <a href="https://www.openstreetmap.org/fixthemap">Corrigir mapa</a>'
const INITIAL_ZOOM = 13
const MAX_ZOOM = 19
const EMPTY_POINTS: GeoPoint[] = []
const SERGIPE_BOUNDS: [L.LatLngTuple, L.LatLngTuple] = [
  [-11.5624, -38.2383],
  [-9.515, -36.3959],
]
/** Folga, em px, entre a rota e a borda do mapa ao enquadrar o trajeto. */
const FIT_PADDING_PX = 32

const CAR_SVG =
  '<svg viewBox="-8 -8 16 16" aria-hidden="true" focusable="false">' +
  '<path d="M-6 2 L-6 -1 L-4 -5 L4 -5 L6 -1 L6 2 Z" fill="currentColor"/>' +
  '<circle cx="-3.5" cy="3" r="1.5" fill="currentColor"/>' +
  '<circle cx="3.5" cy="3" r="1.5" fill="currentColor"/></svg>'

/** `minimal`: rota em contorno azul e pontas discretas, como no Figma da solicitação. */
export type RouteMapVariant = 'detailed' | 'minimal'

export interface RouteMapProps {
  points?: GeoPoint[]
  /** Texto alternativo do mapa. */
  label: string
  variant?: RouteMapVariant
  /** Fração do trajeto já percorrida (0 a 1). Sem ela, o mapa mostra só a rota. */
  progress?: number | undefined
  /** Posição medida pelo aparelho, independente do trajeto planejado. */
  livePosition?: GeoPoint | undefined
  /** Selos e cards exibidos por cima do mapa. */
  children?: ReactNode
  className?: string
  onLocationSelect?: (point: GeoPoint) => void
}

function toLatLng({ lat, lng }: GeoPoint): L.LatLngTuple {
  return [lat, lng]
}

function showVehiclePosition(map: L.Map, lat: number, lng: number, zoom: number) {
  const [[south, west], [north, east]] = SERGIPE_BOUNDS
  if (lat < south || lat > north || lng < west || lng > east) {
    // Um GPS real pode sair do recorte viário. Mantém espaço para mostrar o ponto.
    map.setMaxBounds([
      [Math.min(south, lat - 0.02), Math.min(west, lng - 0.02)],
      [Math.max(north, lat + 0.02), Math.max(east, lng + 0.02)],
    ])
  }
  map.setView([lat, lng], zoom)
}

/**
 * Marcador desenhado só com CSS (cores dos tokens). A âncora tem tamanho zero no
 * ponto exato e o conteúdo se centraliza nela, então o tamanho fica todo no SCSS.
 */
function cssIcon(html: string): L.DivIcon {
  return L.divIcon({ className: styles.markerAnchor, iconSize: [0, 0], html })
}

function addMarker(map: L.Map, point: GeoPoint, html: string): L.Marker {
  // O texto alternativo do mapa já descreve a rota; os marcadores são decorativos.
  return L.marker(toLatLng(point), {
    icon: cssIcon(html),
    interactive: false,
    keyboard: false,
  }).addTo(map)
}

/** Mapa real (Leaflet + OpenStreetMap); a altura é definida pelo pai via `className`. */
export function RouteMap({
  points = EMPTY_POINTS,
  label,
  variant = 'detailed',
  progress,
  livePosition,
  children,
  className,
  onLocationSelect,
}: RouteMapProps) {
  const locationSelect = useRef(onLocationSelect)
  useEffect(() => {
    locationSelect.current = onLocationSelect
  }, [onLocationSelect])
  const mapElement = useRef<HTMLElement>(null)
  const mapInstance = useRef<L.Map | null>(null)
  const vehicleMarker = useRef<L.Marker | null>(null)
  const liveMarker = useRef<L.Marker | null>(null)
  const [loadingTiles, setLoadingTiles] = useState(false)
  const [tileError, setTileError] = useState(false)
  const isTracking = progress !== undefined
  const isMinimal = variant === 'minimal'
  const liveLat = livePosition?.lat
  const liveLng = livePosition?.lng
  const mapSettings = useMemo(
    () => ({ isMinimal, isTracking, points }),
    [isMinimal, isTracking, points],
  )

  useEffect(() => {
    const element = mapElement.current
    if (!element) return
    const {
      isMinimal: minimalRoute,
      isTracking: simulatedProgress,
      points: routePoints,
    } = mapSettings

    const map = L.map(element, {
      center: toLatLng(
        routePoints.length === 1 ? (routePoints[0] ?? ARACAJU_CENTER) : ARACAJU_CENTER,
      ),
      zoom: INITIAL_ZOOM,
      zoomControl: false,
      maxBounds: SERGIPE_BOUNDS,
      maxBoundsViscosity: 1,
      // Roda do mouse e arrasto de um dedo ficam com a página: o mapa não prende o
      // scroll. No celular ele se move com pinça (dois dedos) e pelos botões de zoom.
      scrollWheelZoom: false,
      dragging: !L.Browser.mobile,
    })
    mapInstance.current = map
    L.control
      .zoom({
        position: 'bottomright',
        zoomInTitle: 'Aproximar',
        zoomOutTitle: 'Afastar',
      })
      .addTo(map)
    const tileEvents = {
      loading: () => setLoadingTiles(true),
      load: () => {
        setLoadingTiles(false)
        setTileError(false)
      },
      tileerror: () => {
        setLoadingTiles(false)
        setTileError(true)
      },
    }
    const tiles = L.tileLayer(OSM_TILE_URL, {
      maxZoom: MAX_ZOOM,
      attribution: OSM_ATTRIBUTION,
    })
      .on(tileEvents)
      .addTo(map)

    const origin = routePoints[0]
    const destination = routePoints[routePoints.length - 1]
    const lineOptions = { interactive: false }
    if (routePoints.length >= 2) {
      const latLngs = routePoints.map(toLatLng)
      const route = L.polyline(latLngs, {
        ...lineOptions,
        className: minimalRoute
          ? styles.routeOutline
          : simulatedProgress
            ? styles.routeTracking
            : styles.route,
      }).addTo(map)
      if (minimalRoute) {
        L.polyline(latLngs, {
          ...lineOptions,
          className: styles.routeOutlineInner,
        }).addTo(map)
      }
      map.fitBounds(route.getBounds(), { padding: [FIT_PADDING_PX, FIT_PADDING_PX] })
    }

    if (origin) {
      const originStyle = minimalRoute ? styles.endOutline : styles.originMarker
      addMarker(map, origin, `<span class="${originStyle}"></span>`)
    }
    if (destination && routePoints.length >= 2) {
      addMarker(
        map,
        destination,
        minimalRoute
          ? `<span class="${styles.endOutline}"></span>`
          : simulatedProgress
            ? `<span class="${styles.pin}"><span class="${styles.pinCenter}"></span></span>`
            : `<span class="${styles.destinationMarker}"></span>`,
      )
    }
    vehicleMarker.current =
      simulatedProgress && origin
        ? addMarker(map, origin, `<span class="${styles.vehicle}">${CAR_SVG}</span>`)
        : null

    function selectMapCenter(event: KeyboardEvent) {
      if (!locationSelect.current || event.key !== 'Enter' || event.target !== element)
        return
      event.preventDefault()
      const { lat, lng } = map.getCenter().wrap()
      locationSelect.current?.({ lat, lng })
    }
    map.on('click', (event: L.LeafletMouseEvent) => {
      const { lat, lng } = event.latlng.wrap()
      locationSelect.current?.({ lat, lng })
    })
    element.addEventListener('keydown', selectMapCenter)

    // O mapa precisa remedir os blocos quando o container muda de tamanho (giro do
    // celular, menu lateral abrindo, janela redimensionada).
    const handleResize = () => map.invalidateSize()
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(handleResize)
    if (observer) observer.observe(element)
    else window.addEventListener('resize', handleResize)

    return () => {
      if (observer) observer.disconnect()
      else window.removeEventListener('resize', handleResize)
      vehicleMarker.current = null
      liveMarker.current = null
      mapInstance.current = null
      tiles.off(tileEvents)
      element.removeEventListener('keydown', selectMapCenter)
      map.remove()
    }
  }, [mapSettings])

  // Roda depois do efeito acima (mesma ordem de declaração), então o marcador do
  // veículo já existe; mover o veículo não recria o mapa.
  useEffect(() => {
    if (progress === undefined) return
    const position = getPointAlongRoute(points, progress)
    if (position) vehicleMarker.current?.setLatLng(toLatLng(position))
  }, [progress, points])

  useEffect(() => {
    const map = mapInstance.current
    if (!map) return
    if (liveLat === undefined || liveLng === undefined) {
      liveMarker.current?.remove()
      liveMarker.current = null
      return
    }
    const position = { lat: liveLat, lng: liveLng }
    if (liveMarker.current) {
      liveMarker.current.setLatLng(toLatLng(position))
    } else {
      liveMarker.current = addMarker(
        map,
        position,
        `<span class="${styles.vehicle}">${CAR_SVG}</span>`,
      )
      if (mapSettings.points.length < 2)
        showVehiclePosition(map, liveLat, liveLng, INITIAL_ZOOM)
    }
  }, [liveLat, liveLng, mapSettings])

  function centerOnVehicle() {
    if (liveLat === undefined || liveLng === undefined) return
    const map = mapInstance.current
    if (map) showVehiclePosition(map, liveLat, liveLng, map.getZoom())
  }

  return (
    <div className={classNames(styles.map, isMinimal && styles.minimal, className)}>
      <section ref={mapElement} className={styles.canvas} aria-label={label} />
      {loadingTiles && <output className={styles.loading}>Carregando mapa…</output>}
      {tileError && (
        <output className={styles.tileError}>
          Algumas partes do mapa não carregaram. Tente novamente em instantes.
        </output>
      )}
      {livePosition && (
        <Button
          className={styles.centerVehicle}
          variant="secondary"
          iconStart={<LocateFixed size={16} aria-hidden="true" />}
          onClick={centerOnVehicle}
        >
          Centralizar GPS
        </Button>
      )}
      {children}
    </div>
  )
}
