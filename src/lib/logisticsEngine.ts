import {
  Booking,
  LogisticsRoute,
  Municipality,
  PillarId,
  PlatformSettings,
  RouteStop,
  ServiceItem,
  SlotAvailabilityProposal,
} from '../types/marketplace';

export const BERGAMO_MUNICIPALITIES: Municipality[] = [
  { name: 'Bergamo', zoneCluster: 'Bergamo e Hinterland', lat: 45.6983, lng: 9.6773, baseLogisticsFee: 10 },
  { name: 'Zanica', zoneCluster: 'Area Sud - Zanica / Azzano / Grassobbio', lat: 45.6408, lng: 9.6836, baseLogisticsFee: 10 },
  { name: 'Azzano San Paolo', zoneCluster: 'Area Sud - Zanica / Azzano / Grassobbio', lat: 45.6589, lng: 9.6736, baseLogisticsFee: 10 },
  { name: 'Grassobbio', zoneCluster: 'Area Sud - Zanica / Azzano / Grassobbio', lat: 45.6556, lng: 9.7261, baseLogisticsFee: 10 },
  { name: 'Seriate', zoneCluster: 'Area Est - Seriate / Gorle / Pedrengo', lat: 45.6844, lng: 9.7225, baseLogisticsFee: 10 },
  { name: 'Gorle', zoneCluster: 'Area Est - Seriate / Gorle / Pedrengo', lat: 45.7025, lng: 9.7192, baseLogisticsFee: 10 },
  { name: 'Pedrengo', zoneCluster: 'Area Est - Seriate / Gorle / Pedrengo', lat: 45.6975, lng: 9.7364, baseLogisticsFee: 10 },
  { name: 'Dalmine', zoneCluster: 'Area Ovest - Dalmine / Stezzano / Treviolo', lat: 45.6472, lng: 9.6019, baseLogisticsFee: 10 },
  { name: 'Stezzano', zoneCluster: 'Area Ovest - Dalmine / Stezzano / Treviolo', lat: 45.6514, lng: 9.6531, baseLogisticsFee: 10 },
  { name: 'Treviolo', zoneCluster: 'Area Ovest - Dalmine / Stezzano / Treviolo', lat: 45.6756, lng: 9.6156, baseLogisticsFee: 10 },
  { name: 'Treviglio', zoneCluster: 'Bassa Bergamasca - Treviglio', lat: 45.5214, lng: 9.5922, baseLogisticsFee: 14 },
  { name: 'Osio Sotto', zoneCluster: 'Area Ovest - Dalmine / Stezzano / Treviolo', lat: 45.6161, lng: 9.5906, baseLogisticsFee: 12 },
];

export function getMunicipalityCoords(name: string): { lat: number; lng: number } {
  const found = BERGAMO_MUNICIPALITIES.find(
    (m) => m.name.toLowerCase() === name.toLowerCase(),
  );
  return found ? { lat: found.lat, lng: found.lng } : { lat: 45.6983, lng: 9.6773 };
}

/**
 * Haversine distance in km multiplied by 1.28 urban road factor for Bergamo province.
 */
export function estimateRoadDistanceKm(fromName: string, toName: string): number {
  if (fromName.toLowerCase() === toName.toLowerCase()) return 1.8;
  const a = getMunicipalityCoords(fromName);
  const b = getMunicipalityCoords(toName);
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lng - a.lng) * Math.PI) / 180;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      sinDLon *
      sinDLon;
  const straightKm = 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Math.round(straightKm * 1.28 * 10) / 10;
}

export function estimateTravelMinutes(fromName: string, toName: string): number {
  const km = estimateRoadDistanceKm(fromName, toName);
  return Math.max(5, Math.round((km / 34) * 60));
}

export function arePillarsCompatible(routePillars: PillarId[], servicePillar: PillarId): boolean {
  // Never mix incompatible tasks (e.g., transport of pets with clinical sterile/sanitary transport)
  if (servicePillar === 'sanita' && routePillars.includes('pet') && !routePillars.includes('sanita')) {
    return false;
  }
  return routePillars.includes(servicePillar);
}

/**
 * Core "GIÀ IN ZONA" slot matching algorithm.
 * Never invents availability, never counts cancelled bookings, never exposes other customers' personal info.
 */
export function findSmartSlotProposals(params: {
  municipality: string;
  service: ServiceItem;
  routes: LogisticsRoute[];
  bookings: Booking[];
  settings: PlatformSettings;
  upcomingDates: { date: string; dayLabel: string }[];
}): SlotAvailabilityProposal[] {
  const { municipality, service, routes, bookings, settings, upcomingDates } = params;
  const timeSlots: ('09:00-12:30' | '14:00-17:30')[] = ['09:00-12:30', '14:00-17:30'];

  const proposals: SlotAvailabilityProposal[] = [];
  const baseFee =
    service.requiresTransport
      ? service.logisticsFeeOverride ?? settings.categories[service.pillar].defaultLogisticsFee
      : 0;

  for (const day of upcomingDates) {
    for (const timeSlot of timeSlots) {
      // Find active routes on this date and timeslot compatible with service pillar
      const candidateRoutes = routes.filter((r) => {
        if (r.date !== day.date || r.timeSlot !== timeSlot) return false;
        if (r.status === 'completato') return false;
        if (!arePillarsCompatible(r.allowedPillars, service.pillar)) return false;

        // Check if municipality is in same cluster or within 10km road distance
        const directMatch = r.coveredMunicipalities.some(
          (m) => m.toLowerCase() === municipality.toLowerCase(),
        );
        const distanceKm = estimateRoadDistanceKm(r.primaryMunicipality, municipality);
        return directMatch || distanceKm <= 10;
      });

      if (candidateRoutes.length > 0) {
        // Pick route with best proximity and available capacity
        const sorted = [...candidateRoutes].sort((a, b) => {
          const distA = estimateRoadDistanceKm(a.primaryMunicipality, municipality);
          const distB = estimateRoadDistanceKm(b.primaryMunicipality, municipality);
          return distA - distB;
        });

        const bestRoute = sorted[0];
        // Count confirmed/pending active bookings linked to this route (exclude cancelled)
        const activeLinkedCount = bookings.filter(
          (bk) => bk.logisticsRouteId === bestRoute.id && bk.status !== 'cancellato',
        ).length;
        const effectiveBooked = Math.max(bestRoute.bookedCount, activeLinkedCount);
        const remaining = Math.max(0, bestRoute.maxCapacity - effectiveBooked);

        if (remaining === 0) {
          proposals.push({
            date: day.date,
            dayLabel: day.dayLabel,
            timeSlot,
            indicator: 'rosso',
            badgeTitle: 'Fascia completa',
            message: 'Capacità massima del giro raggiunta. Seleziona un altro orario disponibile.',
            remainingSpots: 0,
            maxCapacity: bestRoute.maxCapacity,
            matchedRouteId: bestRoute.id,
            matchedRouteCode: bestRoute.code,
            logisticsFeeAdjusted: baseFee,
            isGiaInZona: false,
            requiresConfirmation: false,
          });
        } else {
          const isExactTown =
            bestRoute.primaryMunicipality.toLowerCase() === municipality.toLowerCase();
          const adjustedFee =
            service.requiresTransport && settings.giaInZonaDiscountEuro > 0
              ? Math.max(4, baseFee - settings.giaInZonaDiscountEuro)
              : baseFee;
          const hasUnconfirmedPending = bookings.some(
            (bk) => bk.logisticsRouteId === bestRoute.id && bk.status === 'in_attesa',
          );

          proposals.push({
            date: day.date,
            dayLabel: day.dayLabel,
            timeSlot,
            indicator: hasUnconfirmedPending ? 'arancione' : 'verde',
            badgeTitle: `OPERATORE GIÀ IN ZONA – ${remaining} ${remaining === 1 ? 'POSTO DISPONIBILE' : 'POSTI DISPONIBILI'}`,
            message: isExactTown
              ? `Il nostro operatore sarà già a ${municipality}. Approfitta del passaggio e prenota questo orario a condizioni vantaggiose.`
              : `Operatore già attivo nella vicina ${bestRoute.primaryMunicipality} (${estimateRoadDistanceKm(bestRoute.primaryMunicipality, municipality)} km). Passaggio ottimizzato disponibile.`,
            remainingSpots: remaining,
            maxCapacity: bestRoute.maxCapacity,
            matchedRouteId: bestRoute.id,
            matchedRouteCode: bestRoute.code,
            nearbyMunicipality: bestRoute.primaryMunicipality,
            logisticsFeeAdjusted: adjustedFee,
            isGiaInZona: true,
            requiresConfirmation: hasUnconfirmedPending,
          });
        }
      } else {
        // No existing route yet -> Blu (Nuovo giro pianificabile)
        proposals.push({
          date: day.date,
          dayLabel: day.dayLabel,
          timeSlot,
          indicator: 'blu',
          badgeTitle: 'Nuovo giro pianificabile',
          message: `Fascia libera per aprire un nuovo giro logistico su ${municipality}.`,
          remainingSpots: settings.defaultVehicleCapacity,
          maxCapacity: settings.defaultVehicleCapacity,
          logisticsFeeAdjusted: baseFee,
          isGiaInZona: false,
          requiresConfirmation: false,
        });
      }
    }
  }

  return proposals;
}

/**
 * Nearest-neighbor stop sequence optimizer for a logistics route (IA 3).
 */
export function optimizeRouteStopsOrder(stops: RouteStop[], startMunicipality = 'Bergamo'): RouteStop[] {
  if (stops.length <= 1) return stops;
  const remaining = [...stops];
  const ordered: RouteStop[] = [];
  let currentTown = startMunicipality;

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = estimateRoadDistanceKm(currentTown, remaining[i].municipality);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const chosen = remaining.splice(bestIdx, 1)[0];
    const travelMin = ordered.length === 0 ? 12 : estimateTravelMinutes(currentTown, chosen.municipality);
    ordered.push({
      ...chosen,
      sequenceOrder: ordered.length + 1,
      estimatedTravelMinutesFromPrev: travelMin,
    });
    currentTown = chosen.municipality;
  }

  return ordered;
}
