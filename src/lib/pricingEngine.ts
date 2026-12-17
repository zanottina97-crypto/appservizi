import {
  Booking,
  FinancialSnapshot,
  PlatformSettings,
  Provider,
  ProviderAssignment,
  ServiceItem,
} from '../types/marketplace';

export interface PricingCalculationInput {
  service: ServiceItem;
  provider?: Provider;
  municipality: string;
  selectedSupplementIds: string[];
  promoDiscountEuro: number;
  isGiaInZona: boolean;
  settings: PlatformSettings;
}

export function roundEuro(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function formatEuro(val: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
  }).format(val);
}

/**
 * Single source of truth for the Double Revenue B2C2B economic model.
 * Calculates customer total, logistics revenue, B2B commission, net provider payout,
 * gross platform revenue, and estimated operating margin.
 */
export function calculateDoubleRevenue(input: PricingCalculationInput): FinancialSnapshot {
  const {
    service,
    provider,
    municipality,
    selectedSupplementIds,
    promoDiscountEuro,
    isGiaInZona,
    settings,
  } = input;

  const categoryConfig = settings.categories[service.pillar];
  const servicePrice = roundEuro(service.basePrice);

  // Determine logistics fee: explicit service override -> zone rule -> category default
  let baseLogistics = 0;
  if (service.requiresTransport) {
    baseLogistics =
      service.logisticsFeeOverride !== undefined
        ? service.logisticsFeeOverride
        : categoryConfig.defaultLogisticsFee;

    const matchingZone = settings.serviceZones.find((z) =>
      z.municipalities.some((m) => m.toLowerCase() === municipality.toLowerCase()),
    );
    if (matchingZone && matchingZone.extraLogisticsFee > 0) {
      baseLogistics += matchingZone.extraLogisticsFee;
    }

    if (isGiaInZona && settings.giaInZonaDiscountEuro > 0) {
      baseLogistics = Math.max(4, baseLogistics - settings.giaInZonaDiscountEuro);
    }
  }

  const supplementsTotal = roundEuro(
    service.supplements
      .filter((sup) => selectedSupplementIds.includes(sup.id))
      .reduce((acc, sup) => acc + sup.price, 0),
  );

  const logisticsFee = roundEuro(baseLogistics);
  const grossBeforePromo = roundEuro(servicePrice + logisticsFee + supplementsTotal);
  const promoDiscount = roundEuro(Math.min(promoDiscountEuro, grossBeforePromo));
  const customerTotal = roundEuro(grossBeforePromo - promoDiscount);

  // Commission rate: individual partner override takes precedence over category rate
  const commissionRate =
    provider?.customCommissionRate !== undefined
      ? provider.customCommissionRate
      : categoryConfig.defaultCommissionRate;

  // B2B commission applies on the service + supplements (not on the platform logistics fee)
  const commissionableBase = roundEuro(servicePrice + supplementsTotal);
  const commissionAmount = roundEuro((commissionableBase * commissionRate) / 100);
  const providerPayout = roundEuro(commissionableBase - commissionAmount);

  // Platform gross revenue = logistics fee + B2B commission - promo absorbed by platform
  const logisticsRevenue = logisticsFee;
  const platformGrossRevenue = roundEuro(
    Math.max(0, commissionAmount + logisticsRevenue - promoDiscount),
  );

  // Separate operating costs so gross revenue is never confused with net operating margin
  const paymentCost = roundEuro((customerTotal * settings.paymentProcessingFeePercent) / 100);
  const driverStopCost = service.requiresTransport
    ? isGiaInZona
      ? roundEuro(settings.estimatedDriverStopCostEuro * 0.65) // shared route efficiency
      : settings.estimatedDriverStopCostEuro
    : 0;
  const estimatedOperatingCost = roundEuro(paymentCost + driverStopCost);
  const estimatedOperatingMargin = roundEuro(platformGrossRevenue - estimatedOperatingCost);

  return {
    customerTotal,
    servicePrice,
    logisticsFee,
    supplementsTotal,
    promoDiscount,
    commissionRate,
    commissionAmount,
    providerPayout,
    logisticsRevenue,
    platformGrossRevenue,
    estimatedOperatingCost,
    estimatedOperatingMargin,
    capturedAt: new Date().toISOString(),
  };
}

/**
 * Splits a multi-step package (e.g. Pacchetto Pet Completo) into distinct ProviderAssignments
 * while keeping one unified parent Booking for the customer.
 */
export function buildAssignmentsForBooking(params: {
  bookingId: string;
  orderNumber: string;
  service: ServiceItem;
  primaryProvider: Provider;
  transportProvider?: Provider;
  date: string;
  timeSlot: string;
  municipality: string;
  address: string;
  snapshot: FinancialSnapshot;
  notes: string;
}): ProviderAssignment[] {
  const {
    bookingId,
    orderNumber,
    service,
    primaryProvider,
    transportProvider,
    date,
    timeSlot,
    municipality,
    address,
    snapshot,
    notes,
  } = params;

  const driver = transportProvider || primaryProvider;

  if (service.isMultiProviderPackage && service.packageSteps && service.packageSteps.length > 0) {
    return service.packageSteps.map((step, idx) => {
      const isLogisticsStep =
        step.roleLabel.toLowerCase().includes('ritiro') ||
        step.roleLabel.toLowerCase().includes('riconsegna') ||
        step.roleLabel.toLowerCase().includes('autista');
      const assignedProvider = isLogisticsStep ? driver : primaryProvider;
      const grossShare = roundEuro(snapshot.servicePrice * step.shareRatio);
      const commissionAmount = roundEuro((grossShare * snapshot.commissionRate) / 100);
      const netPayout = roundEuro(grossShare - commissionAmount);

      return {
        id: `${bookingId}-asn-${idx + 1}`,
        bookingId,
        orderNumber,
        providerId: assignedProvider.id,
        providerName: assignedProvider.businessName,
        stepTitle: step.roleLabel,
        serviceTitle: service.title,
        date,
        timeSlot,
        municipality,
        customerAddress: address,
        grossShare,
        commissionRate: snapshot.commissionRate,
        commissionAmount,
        netPayout,
        status: 'da_accettare',
        operationalNotes: notes || undefined,
      };
    });
  }

  return [
    {
      id: `${bookingId}-asn-1`,
      bookingId,
      orderNumber,
      providerId: primaryProvider.id,
      providerName: primaryProvider.businessName,
      stepTitle: 'Esecuzione servizio principale',
      serviceTitle: service.title,
      date,
      timeSlot,
      municipality,
      customerAddress: address,
      grossShare: roundEuro(snapshot.servicePrice + snapshot.supplementsTotal),
      commissionRate: snapshot.commissionRate,
      commissionAmount: snapshot.commissionAmount,
      netPayout: snapshot.providerPayout,
      status: 'da_accettare',
      operationalNotes: notes || undefined,
    },
  ];
}

export function exportBookingsToCsv(bookings: Booking[]): string {
  const headers = [
    'Numero Ordine',
    'Data',
    'Fascia',
    'Comune',
    'Categoria',
    'Servizio',
    'Partner',
    'Stato',
    'Metodo Pagamento',
    'Stato Pagamento',
    'Totale Cliente (€)',
    'Prezzo Servizio (€)',
    'Tariffa Logistica (€)',
    'Commissione %',
    'Commissione (€)',
    'Compenso Partner (€)',
    'Ricavo Lordo Piattaforma (€)',
    'Margine Operativo Stimato (€)',
    'Gia in Zona',
  ];

  const escapeCsv = (value: string | number | boolean) => {
    const str = String(value ?? '');
    if (str.includes(';') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = bookings.map((b) => {
    const f = b.financialSnapshot;
    return [
      b.orderNumber,
      b.date,
      b.timeSlot,
      b.municipality,
      b.pillar,
      b.serviceTitle,
      b.providerName,
      b.status,
      b.paymentMethod,
      b.paymentStatus,
      f.customerTotal.toFixed(2),
      f.servicePrice.toFixed(2),
      f.logisticsFee.toFixed(2),
      f.commissionRate.toFixed(1),
      f.commissionAmount.toFixed(2),
      f.providerPayout.toFixed(2),
      f.platformGrossRevenue.toFixed(2),
      f.estimatedOperatingMargin.toFixed(2),
      b.usedGiaInZona ? 'SI' : 'NO',
    ]
      .map(escapeCsv)
      .join(';');
  });

  return [headers.join(';'), ...rows].join('\n');
}
