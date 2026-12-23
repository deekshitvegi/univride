
import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Ride, RideType, Location } from '../types';


interface RadarMapProps {
  rides: Ride[];
  userLocation: Location;
  onRideClick: (ride: Ride) => void;
  selectedRideId?: string | null;
  className?: string; 
}

export const RadarMap: React.FC<RadarMapProps> = ({ rides, userLocation, onRideClick, selectedRideId, className }) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const layersRef = useRef<any[]>([]);
  const resizeObserverRef = useRef<ResizeObserver | null>(null);

  // Tear down the map and observer on unmount (e.g. switching to chat/profile)
  useEffect(() => () => {
    resizeObserverRef.current?.disconnect();
    mapInstanceRef.current?.remove();
    mapInstanceRef.current = null;
  }, []);
  const userMarkerRef = useRef<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!mapContainerRef.current) return;

    try {
        // Initialize Map
        if (!mapInstanceRef.current) {
        mapInstanceRef.current = L.map(mapContainerRef.current, {
            zoomControl: false,
            attributionControl: true
        }).setView([userLocation.lat, userLocation.lng], 11);
        mapInstanceRef.current.attributionControl.setPrefix(false).setPosition('bottomright');

        // Leaflet measures its container once at init; re-measure whenever layout settles or the window resizes
        const map = mapInstanceRef.current;
        resizeObserverRef.current = new ResizeObserver(() => map.invalidateSize());
        resizeObserverRef.current.observe(mapContainerRef.current);

        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap contributors',
            maxZoom: 19
        }).addTo(mapInstanceRef.current);
        
        // Current User "You are here" Marker
        const userIcon = L.divIcon({
            className: 'custom-user-icon',
            html: `<div class="relative cursor-pointer">
                    <div class="w-4 h-4 bg-blue-600 rounded-full border-2 border-white shadow-lg relative z-10"></div>
                    <div class="absolute -top-3 -left-3 w-10 h-10 bg-blue-500/20 rounded-full animate-pulse"></div>
                </div>`,
            iconSize: [16, 16],
            iconAnchor: [8, 8]
        });

        userMarkerRef.current = L.marker([userLocation.lat, userLocation.lng], { icon: userIcon }).addTo(mapInstanceRef.current);

        // Start with every ride in view; on phones the lower two thirds sit under the sheet
        if (rides.length) {
            const covered = window.innerWidth < 768 ? mapContainerRef.current.clientHeight * 0.66 : 30;
            map.fitBounds(L.latLngBounds(rides.flatMap(r => [[r.from.lat, r.from.lng], [r.to.lat, r.to.lng]] as [number, number][])),
                { paddingTopLeft: [30, window.innerWidth < 768 ? 70 : 30], paddingBottomRight: [30, covered], animate: false });
        }
        }
        userMarkerRef.current.setLatLng([userLocation.lat, userLocation.lng]);

        // Clear old layers
        layersRef.current.forEach(l => l.remove());
        layersRef.current = [];

        // Helper to generate Bezier Curve points
        const getBezierPoints = (from: Location, to: Location) => {
            const lat1 = from.lat; const lng1 = from.lng;
            const lat2 = to.lat; const lng2 = to.lng;
            const midLat = (lat1 + lat2) / 2;
            const midLng = (lng1 + lng2) / 2;
            const curveStrength = 0.15; 
            const ctrlLat = midLat + (lng2 - lng1) * curveStrength;
            const ctrlLng = midLng - (lat2 - lat1) * curveStrength;

            const points = [];
            for (let t = 0; t <= 1; t += 0.05) {
                const l1lat = lat1 + (ctrlLat - lat1) * t;
                const l1lng = lng1 + (ctrlLng - lng1) * t;
                const l2lat = ctrlLat + (lat2 - ctrlLat) * t;
                const l2lng = ctrlLng + (lng2 - ctrlLng) * t;
                const lat = l1lat + (l2lat - l1lat) * t;
                const lng = l1lng + (l2lng - l1lng) * t;
                points.push([lat, lng]);
            }
            return points;
        };

        // Render Rides
        rides.forEach(ride => {
            const isSelected = ride.id === selectedRideId;
            const isOffer = ride.type === RideType.OFFER; // Driver
            
            // Visual Styling
            const baseColor = isOffer ? '#10b981' : '#8b5cf6'; // Green vs Purple
            const color = isSelected ? '#ef4444' : baseColor; 
            const zIndex = isSelected ? 1000 : 10;
            const opacity = isSelected ? 1 : (selectedRideId ? 0.1 : 0.8); 
            const weight = isSelected ? 5 : 4;
            
            // Dashed lines for Requests (Need a ride), Solid for Offers (Have a car)
            const dashArray = isOffer ? undefined : '10, 10'; 

            // Icons
            // Driver = Car SVG. Rider = Person SVG.
            const iconSvg = isOffer 
                ? `<svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"></path></svg>` // Nav Arrow/Car
                : `<svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path></svg>`; // Person

            const startMarkerHtml = `
                <div class="flex items-center justify-center w-8 h-8 rounded-full border-2 border-white shadow-md transition-transform hover:scale-110 cursor-pointer" style="background-color: ${color}; transform: scale(${isSelected ? 1.2 : 1})">
                    ${iconSvg}
                </div>
            `;

            const startIcon = L.divIcon({
                html: startMarkerHtml,
                iconSize: [32, 32],
                iconAnchor: [16, 16],
                className: 'custom-marker'
            });

            const startMarker = L.marker([ride.from.lat, ride.from.lng], { icon: startIcon, zIndexOffset: zIndex }).addTo(mapInstanceRef.current);
            
            // Small dot for destination
            const endIcon = L.divIcon({
                html: `<div class="w-3 h-3 border-2 rounded-full shadow-sm cursor-pointer" style="background-color: ${color}; border-color: white;"></div>`,
                className: 'custom-marker',
                iconSize: [12, 12],
                iconAnchor: [6, 6]
            });
            
            const endMarker = L.marker([ride.to.lat, ride.to.lng], { icon: endIcon, zIndexOffset: zIndex }).addTo(mapInstanceRef.current);
            
            layersRef.current.push(startMarker, endMarker);

            const clickHandler = () => {
                onRideClick(ride);
            };

            startMarker.on('click', clickHandler);
            endMarker.on('click', clickHandler);

            // Draw Route
            let routeLine: L.Polyline;
            const routeOptions = {
                color: color,
                weight: weight,
                opacity: opacity,
                lineJoin: 'round' as const,
                dashArray: dashArray, // Solid for Driver, Dashed for Rider
                className: 'cursor-pointer' // Add pointer cursor to line
            };

            if (ride.routeGeometry) {
                routeLine = L.polyline(ride.routeGeometry, routeOptions).addTo(mapInstanceRef.current);
            } else {
                const curvePoints = getBezierPoints(ride.from, ride.to);
                routeLine = L.polyline(curvePoints, routeOptions).addTo(mapInstanceRef.current);
            }

            if (isSelected) {
                routeLine.bindTooltip(isOffer ? `Driver to ${ride.to.name}` : `Needs ride to ${ride.to.name}`, { 
                    permanent: true, 
                    direction: 'center', 
                    className: 'font-bold text-xs text-slate-700 bg-white border border-slate-200 rounded px-2 py-1 shadow-md' 
                }).openTooltip();
            }

            routeLine.on('click', clickHandler);
            // Hover effect
            routeLine.on('mouseover', function(e: any) {
                e.target.setStyle({ weight: weight + 2 });
            });
            routeLine.on('mouseout', function(e: any) {
                e.target.setStyle({ weight: weight });
            });

            layersRef.current.push(routeLine);
        });
    } catch (e) {
        console.error("Map rendering error:", e);
        setError("Error rendering map elements.");
    }

  }, [rides, userLocation, onRideClick, selectedRideId]);

  // Bring the selected route into view, whether it was picked on the map or in the list
  useEffect(() => {
    const ride = rides.find(r => r.id === selectedRideId);
    if (!ride || !mapInstanceRef.current) return;
    mapInstanceRef.current.flyToBounds(L.latLngBounds([ride.from.lat, ride.from.lng], [ride.to.lat, ride.to.lng]),
      { paddingBottomRight: [40, 380], paddingTopLeft: [40, 80], duration: 0.6 });
  }, [selectedRideId]);

  if (error) {
      return (
        <div className={`relative bg-slate-100 flex items-center justify-center text-slate-400 ${className}`}>
             <div className="text-center p-4">
                 <p className="text-xl mb-2">🗺️</p>
                 <p className="text-sm font-medium">{error}</p>
                 <p className="text-xs mt-1">Please check your internet connection and refresh.</p>
             </div>
        </div>
      );
  }

  return (
    <div className={`relative bg-slate-200 z-0 transition-all ${className}`}>
       <div ref={mapContainerRef} className="w-full h-full z-0" />
       
       
       <div className="hidden md:flex absolute top-4 right-4 z-[400] bg-white/95 backdrop-blur px-3 py-2.5 rounded-xl border border-slate-200 shadow pointer-events-none flex-col gap-1.5">
          <p className="flex items-center gap-2 text-xs font-medium text-slate-700"><span className="w-6 border-t-[3px] border-emerald-500" />Driver</p>
          <p className="flex items-center gap-2 text-xs font-medium text-slate-700"><span className="w-6 border-t-[3px] border-dashed border-violet-500" />Needs a ride</p>
      </div>
    </div>
  );
};
