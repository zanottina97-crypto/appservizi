export type UserRole = 'customer' | 'partner' | 'admin';

export type PillarId = 'pet' | 'persona' | 'casa' | 'sanita';

export type ProviderStatus =
  | 'registrato'
  | 'in_verifica'
  | 'approvato'
  | 'attivo'
  | 'sospeso'
  | 'rifiutato';

export type BookingStatus =
  | 'in_attesa'
  | 'confermato'
  | 'in_corso'
  | 'completato'
  | 'cancellato';

export type PaymentMethod = 'carta_online' | 'apple_google_pay' | 'paypal' | 'contanti_operatore' | 'pos_operatore';

export type PaymentStatus = 'in_attesa' | 'pagato_online' | 'da_incassare_operatore' | 'incassato_da_riconciliare' | 'riconciliato' | 'rimborsato';

export type SlotIndicatorColor = 'verde' | 'blu' | 'arancione' | 'rosso';

export interface Municipality {
  name: string;
  zoneCluster: string;
  lat: number;
  lng: number;
  baseLogisticsFee: number;
}

export interface UserAccount {
  id: string;
  uid?: string;
  role: UserRole;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  createdAt: string;
}

export interface CustomerProfile {
  id: string;
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  addresses: {
    id: string;
    label: string;
    street: string;
    municipality: string;
    notes?: string;
    isDefault: boolean;
  }[];
  taxCode?: string;
  referralCode: string;
  referredBy?: string;
  loyaltyPoints: number;
  createdAt: string;
}

export interface ProviderDocument {
  id: string;
  providerId: string;
  type: 'visura_camerale' | 'assicurazione_rc' | 'abilitazione_sanitaria' | 'documento_identita' | 'altro';
  title: string;
  status: 'in_attesa' | 'verificato' | 'rifiutato';
  uploadedAt: string;
}

export interface Provider {
  id: string;
  userId: string;
  businessName: string;
  vatOrTaxCode: string;
  contactName: string;
  email: string;
  phone: string;
  headquarters: string;
  municipality: string;
  ibanMasked: string; // Masked for UI display; raw IBAN restricted
  servedMunicipalities: string[];
  categories: PillarId[];
  rawServicesDescription: string;
  status: ProviderStatus;
  customCommissionRate?: number;
  availabilityHours: string;
  rating: number;
  punctualityScore: number;
  completedJobsCount: number;
  isTransportCapable?: boolean;
  documents: ProviderDocument[];
  createdAt: string;
}

export interface CategoryConfig {
  id: PillarId;
  name: string;
  subtitle: string;
  defaultCommissionRate: number;
  defaultLogisticsFee: number;
  requiresQualification: boolean;
}

export interface ServiceItem {
  id: string;
  pillar: PillarId;
  categoryLabel: string;
  title: string;
  description: string;
  whatsIncluded: string[];
  basePrice: number;
  pricingMode: 'fisso' | 'orario';
  logisticsFeeOverride?: number;
  requiresTransport: boolean;
  isMultiProviderPackage: boolean;
  packageSteps?: {
    roleLabel: string;
    pillar: PillarId;
    shareRatio: number; // fraction of servicePrice allocated to this step
  }[];
  durationMinutes: number;
  providerId: string;
  providerName: string;
  coveredMunicipalities: string[];
  supplements: {
    id: string;
    label: string;
    price: number;
  }[];
  active: boolean;
  requiresQualifiedProvider: boolean;
  imageUrl?: string;
}

export interface RouteStop {
  id: string;
  bookingId: string;
  orderNumber: string;
  municipality: string;
  streetMasked: string; // Only visible to assigned operator/admin, never other customers
  stopType: 'ritiro' | 'riconsegna' | 'accompagnamento' | 'intervento';
  timeWindow: string;
  sequenceOrder: number;
  estimatedTravelMinutesFromPrev: number;
}

export interface LogisticsRoute {
  id: string;
  code: string;
  date: string; // YYYY-MM-DD
  dayLabel: string; // e.g., "Martedì 22 Dicembre"
  timeSlot: '09:00-12:30' | '14:00-17:30';
  zoneCluster: string;
  primaryMunicipality: string;
  coveredMunicipalities: string[];
  operatorId: string;
  operatorName: string;
  vehicleName: string;
  maxCapacity: number;
  bookedCount: number;
  allowedPillars: PillarId[];
  status: 'pianificato' | 'in_corso' | 'completato';
  stops: RouteStop[];
}

export interface FinancialSnapshot {
  customerTotal: number;
  servicePrice: number;
  logisticsFee: number;
  supplementsTotal: number;
  promoDiscount: number;
  commissionRate: number;
  commissionAmount: number;
  providerPayout: number;
  logisticsRevenue: number;
  platformGrossRevenue: number;
  estimatedOperatingCost: number;
  estimatedOperatingMargin: number;
  capturedAt: string;
}

export interface ProviderAssignment {
  id: string;
  bookingId: string;
  orderNumber: string;
  providerId: string;
  providerName: string;
  stepTitle: string;
  serviceTitle: string;
  date: string;
  timeSlot: string;
  municipality: string;
  customerAddress: string;
  grossShare: number;
  commissionRate: number;
  commissionAmount: number;
  netPayout: number;
  status: 'da_accettare' | 'accettato' | 'rifiutato' | 'modifica_richiesta' | 'in_corso' | 'completato';
  operationalNotes?: string;
}

export interface BookingHistoryEntry {
  timestamp: string;
  actor: string;
  action: string;
}

export interface Booking {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  serviceId: string;
  serviceTitle: string;
  pillar: PillarId;
  providerId: string;
  providerName: string;
  municipality: string;
  address: string;
  date: string;
  dayLabel: string;
  timeSlot: '09:00-12:30' | '14:00-17:30';
  notes: string;
  selectedSupplementIds: string[];
  promoCode?: string;
  usedGiaInZona: boolean;
  logisticsRouteId?: string;
  status: BookingStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  collectedAmount?: number;
  financialSnapshot: FinancialSnapshot;
  assignments: ProviderAssignment[];
  history: BookingHistoryEntry[];
  createdAt: string;
}

export interface PromoCode {
  code: string;
  description: string;
  discountAmount: number;
  newCustomersOnly: boolean;
  active: boolean;
}

export interface ReviewItem {
  id: string;
  bookingId: string;
  providerId: string;
  customerName: string;
  rating: number;
  punctuality: number;
  comment: string;
  createdAt: string;
}

export interface SettlementRecord {
  id: string;
  providerId: string;
  providerName: string;
  periodLabel: string;
  grossServices: number;
  commissionsWithheld: number;
  cashCollectedByProvider: number;
  netTransferDue: number;
  status: 'da_saldare' | 'saldato';
}

export interface NotificationItem {
  id: string;
  targetRole: UserRole | 'all';
  targetId?: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning';
  read: boolean;
  createdAt: string;
}

export interface ComplaintTicket {
  id: string;
  bookingId: string;
  orderNumber: string;
  customerName: string;
  subject: string;
  description: string;
  status: 'aperto' | 'in_gestione' | 'risolto';
  createdAt: string;
}

export interface AIRecommendation {
  id: string;
  type: 'catalogazione' | 'logistica' | 'commerciale';
  title: string;
  summary: string;
  impactLabel: string;
  status: 'proposto' | 'approvato' | 'ignorato';
  createdAt: string;
}

export interface PlatformSettings {
  platformName: string;
  territory: string;
  supportPhone: string;
  supportWhatsapp: string;
  supportEmail: string;
  defaultVehicleCapacity: number;
  giaInZonaDiscountEuro: number;
  paymentProcessingFeePercent: number;
  estimatedDriverStopCostEuro: number;
  categories: Record<PillarId, CategoryConfig>;
  serviceZones: {
    id: string;
    name: string;
    municipalities: string[];
    extraLogisticsFee: number;
  }[];
}

export interface SlotAvailabilityProposal {
  date: string;
  dayLabel: string;
  timeSlot: '09:00-12:30' | '14:00-17:30';
  indicator: SlotIndicatorColor;
  badgeTitle: string;
  message: string;
  remainingSpots: number;
  maxCapacity: number;
  matchedRouteId?: string;
  matchedRouteCode?: string;
  nearbyMunicipality?: string;
  logisticsFeeAdjusted: number;
  isGiaInZona: boolean;
  requiresConfirmation: boolean;
}
