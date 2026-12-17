import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  AIRecommendation,
  Booking,
  ComplaintTicket,
  CustomerProfile,
  LogisticsRoute,
  NotificationItem,
  PaymentMethod,
  PillarId,
  PlatformSettings,
  PromoCode,
  Provider,
  ProviderAssignment,
  ProviderStatus,
  ReviewItem,
  ServiceItem,
  SettlementRecord,
  SlotAvailabilityProposal,
  UserRole,
} from '../types/marketplace';
import {
  INITIAL_AI_RECOMMENDATIONS,
  INITIAL_BOOKINGS,
  INITIAL_COMPLAINTS,
  INITIAL_CUSTOMERS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PLATFORM_SETTINGS,
  INITIAL_PROMO_CODES,
  INITIAL_PROVIDERS,
  INITIAL_REVIEWS,
  INITIAL_ROUTES,
  INITIAL_SERVICES,
  INITIAL_SETTLEMENTS,
} from '../data/demoData';
import { buildAssignmentsForBooking, calculateDoubleRevenue } from '../lib/pricingEngine';
import { optimizeRouteStopsOrder } from '../lib/logisticsEngine';
import {
  auth,
  db,
  handleFirestoreError,
  loginWithGoogle,
  logoutFirebase,
  OperationType,
  testConnection,
} from '../lib/firebase';

const STORAGE_KEY = 'bergamovicina_workspace_v1';

export interface CreateBookingPayload {
  serviceId: string;
  municipality: string;
  address: string;
  slot: SlotAvailabilityProposal;
  notes: string;
  selectedSupplementIds: string[];
  promoCode?: string;
  paymentMethod: PaymentMethod;
  guestCustomer?: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
  };
}

export interface RegisterCustomerPayload {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  street: string;
  municipality: string;
  taxCode?: string;
  referralUsed?: string;
}

export interface RegisterPartnerPayload {
  businessName: string;
  vatOrTaxCode: string;
  contactName: string;
  email: string;
  phone: string;
  headquarters: string;
  municipality: string;
  iban: string;
  servedMunicipalities: string[];
  categories: PillarId[];
  rawServicesDescription: string;
  availabilityHours: string;
  proposedServices?: {
    title: string;
    pillar: PillarId;
    categoryLabel: string;
    basePrice: number;
    durationMinutes: number;
    requiresQualification: boolean;
  }[];
}

interface PersistedWorkspace {
  customers: CustomerProfile[];
  providers: Provider[];
  services: ServiceItem[];
  bookings: Booking[];
  routes: LogisticsRoute[];
  promoCodes: PromoCode[];
  reviews: ReviewItem[];
  settlements: SettlementRecord[];
  notifications: NotificationItem[];
  complaints: ComplaintTicket[];
  aiRecommendations: AIRecommendation[];
  settings: PlatformSettings;
  activeCustomerId: string;
  activeProviderId: string;
}

function loadInitialWorkspace(): PersistedWorkspace {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedWorkspace>;
      if (parsed && Array.isArray(parsed.services) && Array.isArray(parsed.bookings)) {
        return {
          customers: parsed.customers || INITIAL_CUSTOMERS,
          providers: parsed.providers || INITIAL_PROVIDERS,
          services: parsed.services || INITIAL_SERVICES,
          bookings: parsed.bookings || INITIAL_BOOKINGS,
          routes: parsed.routes || INITIAL_ROUTES,
          promoCodes: parsed.promoCodes || INITIAL_PROMO_CODES,
          reviews: parsed.reviews || INITIAL_REVIEWS,
          settlements: parsed.settlements || INITIAL_SETTLEMENTS,
          notifications: parsed.notifications || INITIAL_NOTIFICATIONS,
          complaints: parsed.complaints || INITIAL_COMPLAINTS,
          aiRecommendations: parsed.aiRecommendations || INITIAL_AI_RECOMMENDATIONS,
          settings: parsed.settings || INITIAL_PLATFORM_SETTINGS,
          activeCustomerId: parsed.activeCustomerId || INITIAL_CUSTOMERS[1].id, // Default 2nd client (Giovanni) so Zanica demo is ready!
          activeProviderId: parsed.activeProviderId || INITIAL_PROVIDERS[0].id,
        };
      }
    }
  } catch {
    // fallback to clean seed
  }
  return {
    customers: INITIAL_CUSTOMERS,
    providers: INITIAL_PROVIDERS,
    services: INITIAL_SERVICES,
    bookings: INITIAL_BOOKINGS,
    routes: INITIAL_ROUTES,
    promoCodes: INITIAL_PROMO_CODES,
    reviews: INITIAL_REVIEWS,
    settlements: INITIAL_SETTLEMENTS,
    notifications: INITIAL_NOTIFICATIONS,
    complaints: INITIAL_COMPLAINTS,
    aiRecommendations: INITIAL_AI_RECOMMENDATIONS,
    settings: INITIAL_PLATFORM_SETTINGS,
    activeCustomerId: INITIAL_CUSTOMERS[1].id,
    activeProviderId: INITIAL_PROVIDERS[0].id,
  };
}

interface MarketplaceContextValue extends PersistedWorkspace {
  activePanel: UserRole;
  setActivePanel: (role: UserRole) => void;
  setActiveCustomerId: (id: string) => void;
  setActiveProviderId: (id: string) => void;
  firebaseUser: User | null;
  authReady: boolean;
  firestoreConnected: boolean;
  cloudSyncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  signInGoogle: () => Promise<void>;
  signOutGoogle: () => Promise<void>;
  activeCustomer: CustomerProfile;
  activeProvider: Provider;
  registerCustomer: (payload: RegisterCustomerPayload) => CustomerProfile;
  updateCustomerProfile: (customerId: string, updates: Partial<CustomerProfile>) => void;
  addCustomerAddress: (customerId: string, addr: { label: string; street: string; municipality: string; notes?: string }) => void;
  registerPartner: (payload: RegisterPartnerPayload) => Provider;
  createBooking: (payload: CreateBookingPayload) => Booking;
  cancelBooking: (bookingId: string, reason?: string) => void;
  updateBookingStatus: (bookingId: string, status: Booking['status'], actor?: string) => void;
  reassignBookingProvider: (bookingId: string, newProviderId: string) => void;
  reconcilePayment: (bookingId: string, collectedAmount: number, markReconciled?: boolean) => void;
  updateAssignmentStatus: (bookingId: string, assignmentId: string, status: ProviderAssignment['status']) => void;
  partnerAddService: (service: Omit<ServiceItem, 'id' | 'providerName'>) => void;
  partnerToggleService: (serviceId: string) => void;
  partnerUpdateAvailability: (providerId: string, hours: string, municipalities: string[]) => void;
  adminUpdateProviderStatus: (providerId: string, status: ProviderStatus) => void;
  adminUpdateProviderCommission: (providerId: string, rate: number | undefined) => void;
  adminUpdateSettings: (updater: (prev: PlatformSettings) => PlatformSettings) => void;
  adminOptimizeRoute: (routeId: string) => LogisticsRoute | null;
  adminMarkSettlementPaid: (settlementId: string) => void;
  submitReview: (review: Omit<ReviewItem, 'id' | 'createdAt'>) => void;
  submitComplaint: (complaint: Omit<ComplaintTicket, 'id' | 'status' | 'createdAt'>) => void;
  adminUpdateComplaintStatus: (id: string, status: ComplaintTicket['status']) => void;
  adminUpdateAiRecommendation: (id: string, status: AIRecommendation['status']) => void;
  markNotificationRead: (id: string) => void;
  resetDemo: () => void;
}

const MarketplaceContext = createContext<MarketplaceContextValue | null>(null);

export function MarketplaceProvider({ children }: { children: React.ReactNode }) {
  const [workspace, setWorkspace] = useState<PersistedWorkspace>(() => loadInitialWorkspace());
  const [activePanel, setActivePanel] = useState<UserRole>('customer');
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [firestoreConnected, setFirestoreConnected] = useState(false);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const syncTimerRef = useRef<number | null>(null);

  // Startup connection validation required by Firebase guidelines
  useEffect(() => {
    testConnection().then((ok) => setFirestoreConnected(ok));
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        // Check if user has a synced workspace in Firestore
        const wsPath = `workspaces/${user.uid}`;
        try {
          const snap = await getDoc(doc(db, 'workspaces', user.uid));
          if (snap.exists()) {
            const data = snap.data();
            if (data?.payload && Array.isArray(data.payload.bookings)) {
              setWorkspace(data.payload as PersistedWorkspace);
              setCloudSyncStatus('synced');
            }
          }
        } catch (err) {
          // Only surface structured error if permission denied
          if (err instanceof Error && err.message.includes('permission')) {
            handleFirestoreError(err, OperationType.GET, wsPath);
          }
        }
      }
    });
    return () => unsub();
  }, []);

  // Persist workspace locally and debounce sync to Cloud Firestore when authenticated
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
    } catch {
      // ignore quota errors
    }

    if (!authReady || !firebaseUser) return;
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(async () => {
      const wsPath = `workspaces/${firebaseUser.uid}`;
      setCloudSyncStatus('syncing');
      try {
        await setDoc(doc(db, 'workspaces', firebaseUser.uid), {
          ownerUid: firebaseUser.uid,
          payload: workspace,
          updatedAt: serverTimestamp(),
        });
        setCloudSyncStatus('synced');
      } catch (err) {
        setCloudSyncStatus('error');
        if (err instanceof Error && err.message.includes('permission')) {
          handleFirestoreError(err, OperationType.WRITE, wsPath);
        }
      }
    }, 1200);

    return () => {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, [workspace, authReady, firebaseUser]);

  const signInGoogle = useCallback(async () => {
    await loginWithGoogle();
  }, []);

  const signOutGoogle = useCallback(async () => {
    await logoutFirebase();
    setCloudSyncStatus('idle');
  }, []);

  const activeCustomer = useMemo(
    () =>
      workspace.customers.find((c) => c.id === workspace.activeCustomerId) ||
      workspace.customers[0],
    [workspace.customers, workspace.activeCustomerId],
  );

  const activeProvider = useMemo(
    () =>
      workspace.providers.find((p) => p.id === workspace.activeProviderId) ||
      workspace.providers[0],
    [workspace.providers, workspace.activeProviderId],
  );

  const setActiveCustomerId = useCallback((id: string) => {
    setWorkspace((prev) => ({ ...prev, activeCustomerId: id }));
  }, []);

  const setActiveProviderId = useCallback((id: string) => {
    setWorkspace((prev) => ({ ...prev, activeProviderId: id }));
  }, []);

  const registerCustomer = useCallback((payload: RegisterCustomerPayload): CustomerProfile => {
    const id = `cust-${Date.now()}`;
    const refCode = `${payload.firstName.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6) || 'BG'}-${Math.floor(100 + Math.random() * 899)}`;
    const newCustomer: CustomerProfile = {
      id,
      userId: `u-${id}`,
      firstName: payload.firstName.trim(),
      lastName: payload.lastName.trim(),
      email: payload.email.trim(),
      phone: payload.phone.trim(),
      addresses: [
        {
          id: `addr-${Date.now()}`,
          label: 'Indirizzo Principale',
          street: payload.street.trim(),
          municipality: payload.municipality,
          isDefault: true,
        },
      ],
      taxCode: payload.taxCode?.trim() || undefined,
      referralCode: refCode,
      referredBy: payload.referralUsed?.trim() || undefined,
      loyaltyPoints: payload.referralUsed ? 50 : 20,
      createdAt: new Date().toISOString(),
    };

    setWorkspace((prev) => ({
      ...prev,
      customers: [newCustomer, ...prev.customers],
      activeCustomerId: newCustomer.id,
      notifications: [
        {
          id: `notif-${Date.now()}`,
          targetRole: 'customer',
          targetId: newCustomer.id,
          title: 'Benvenuto su BergamoVicina',
          message: `Account creato gratuitamente! Usa il codice BENVENUTOBG per 5 € di sconto sul primo ordine.`,
          type: 'success',
          read: false,
          createdAt: new Date().toISOString(),
        },
        ...prev.notifications,
      ],
    }));
    return newCustomer;
  }, []);

  const updateCustomerProfile = useCallback((customerId: string, updates: Partial<CustomerProfile>) => {
    setWorkspace((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => (c.id === customerId ? { ...c, ...updates } : c)),
    }));
  }, []);

  const addCustomerAddress = useCallback(
    (customerId: string, addr: { label: string; street: string; municipality: string; notes?: string }) => {
      setWorkspace((prev) => ({
        ...prev,
        customers: prev.customers.map((c) =>
          c.id === customerId
            ? {
                ...c,
                addresses: [
                  ...c.addresses,
                  {
                    id: `addr-${Date.now()}`,
                    ...addr,
                    isDefault: c.addresses.length === 0,
                  },
                ],
              }
            : c,
        ),
      }));
    },
    [],
  );

  const registerPartner = useCallback((payload: RegisterPartnerPayload): Provider => {
    const id = `prov-${Date.now()}`;
    const cleanIban = payload.iban.replace(/\s+/g, '').toUpperCase();
    const masked =
      cleanIban.length >= 8
        ? `${cleanIban.slice(0, 4)} •••• •••• •••• ${cleanIban.slice(-4)}`
        : 'IT•• •••• •••• ••••';

    const newProvider: Provider = {
      id,
      userId: `u-${id}`,
      businessName: payload.businessName.trim(),
      vatOrTaxCode: payload.vatOrTaxCode.trim(),
      contactName: payload.contactName.trim(),
      email: payload.email.trim(),
      phone: payload.phone.trim(),
      headquarters: payload.headquarters.trim(),
      municipality: payload.municipality,
      ibanMasked: masked,
      servedMunicipalities:
        payload.servedMunicipalities.length > 0 ? payload.servedMunicipalities : [payload.municipality],
      categories: payload.categories.length > 0 ? payload.categories : ['casa'],
      rawServicesDescription: payload.rawServicesDescription.trim(),
      status: 'in_verifica', // NEVER automatically active until Admin approves!
      availabilityHours: payload.availabilityHours || 'Lun-Sab 08:30 - 18:00',
      rating: 5.0,
      punctualityScore: 100,
      completedJobsCount: 0,
      documents: [
        {
          id: `doc-${Date.now()}`,
          providerId: id,
          type: 'visura_camerale',
          title: 'Documentazione iscrizione inviata (in verifica)',
          status: 'in_attesa',
          uploadedAt: new Date().toISOString().slice(0, 10),
        },
      ],
      createdAt: new Date().toISOString(),
    };

    const proposedServices: ServiceItem[] = (payload.proposedServices || []).map((ps, idx) => ({
      id: `srv-${Date.now()}-${idx}`,
      pillar: ps.pillar,
      categoryLabel: ps.categoryLabel,
      title: ps.title,
      description: payload.rawServicesDescription.trim(),
      whatsIncluded: ['Servizio proposto tramite catalogazione IA', 'Copertura zona Bergamo e provincia'],
      basePrice: ps.basePrice,
      pricingMode: 'fisso',
      requiresTransport: ps.pillar === 'pet' || ps.pillar === 'persona',
      isMultiProviderPackage: false,
      durationMinutes: ps.durationMinutes,
      providerId: id,
      providerName: newProvider.businessName,
      coveredMunicipalities: newProvider.servedMunicipalities,
      supplements: [],
      active: false, // Inactive until Admin approves provider
      requiresQualifiedProvider: ps.requiresQualification,
    }));

    setWorkspace((prev) => ({
      ...prev,
      providers: [newProvider, ...prev.providers],
      services: [...proposedServices, ...prev.services],
      activeProviderId: newProvider.id,
      notifications: [
        {
          id: `notif-${Date.now()}`,
          targetRole: 'admin',
          title: 'Nuova candidatura Partner B2B',
          message: `${newProvider.businessName} (${newProvider.municipality}) in attesa di verifica documentale.`,
          type: 'warning',
          read: false,
          createdAt: new Date().toISOString(),
        },
        ...prev.notifications,
      ],
    }));

    return newProvider;
  }, []);

  const createBooking = useCallback(
    (payload: CreateBookingPayload): Booking => {
      const bookingId = `bk-${Date.now()}`;
      const orderNumber = `BV-2026-${Math.floor(1009 + Math.random() * 8900)}`;

      const service = workspace.services.find((s) => s.id === payload.serviceId)!;
      const provider =
        workspace.providers.find((p) => p.id === service.providerId) || workspace.providers[0];
      const transportProvider =
        workspace.providers.find((p) => p.isTransportCapable && p.status === 'attivo') || provider;

      // Determine customer
      let customer = activeCustomer;
      if (payload.guestCustomer) {
        customer = {
          ...activeCustomer,
          firstName: payload.guestCustomer.firstName,
          lastName: payload.guestCustomer.lastName,
          phone: payload.guestCustomer.phone,
          email: payload.guestCustomer.email,
        };
      }

      // Promo code check
      let promoDiscountEuro = 0;
      const promoClean = payload.promoCode?.trim().toUpperCase();
      if (promoClean) {
        const promo = workspace.promoCodes.find((p) => p.code === promoClean && p.active);
        if (promo) {
          promoDiscountEuro = promo.discountAmount;
        }
      }

      const snapshot = calculateDoubleRevenue({
        service,
        provider,
        municipality: payload.municipality,
        selectedSupplementIds: payload.selectedSupplementIds,
        promoDiscountEuro,
        isGiaInZona: payload.slot.isGiaInZona,
        settings: workspace.settings,
      });

      const assignments = buildAssignmentsForBooking({
        bookingId,
        orderNumber,
        service,
        primaryProvider: provider,
        transportProvider,
        date: payload.slot.date,
        timeSlot: payload.slot.timeSlot,
        municipality: payload.municipality,
        address: payload.address,
        snapshot,
        notes: payload.notes,
      });

      const isOnlinePay =
        payload.paymentMethod === 'carta_online' ||
        payload.paymentMethod === 'apple_google_pay' ||
        payload.paymentMethod === 'paypal';

      const assignedRouteId =
        payload.slot.matchedRouteId || `route-${Date.now()}`;

      const newBooking: Booking = {
        id: bookingId,
        orderNumber,
        customerId: customer.id,
        customerName: `${customer.firstName} ${customer.lastName}`,
        customerPhone: customer.phone,
        serviceId: service.id,
        serviceTitle: service.title,
        pillar: service.pillar,
        providerId: provider.id,
        providerName: provider.businessName,
        municipality: payload.municipality,
        address: payload.address,
        date: payload.slot.date,
        dayLabel: payload.slot.dayLabel,
        timeSlot: payload.slot.timeSlot,
        notes: payload.notes,
        selectedSupplementIds: payload.selectedSupplementIds,
        promoCode: promoDiscountEuro > 0 ? promoClean : undefined,
        usedGiaInZona: payload.slot.isGiaInZona,
        logisticsRouteId: assignedRouteId,
        status: isOnlinePay ? 'confermato' : 'in_attesa',
        paymentMethod: payload.paymentMethod,
        paymentStatus: isOnlinePay ? 'pagato_online' : 'da_incassare_operatore',
        financialSnapshot: snapshot,
        assignments,
        history: [
          {
            timestamp: new Date().toISOString(),
            actor: `${customer.firstName} ${customer.lastName}`,
            action: `Prenotazione ${orderNumber} creata (${payload.slot.isGiaInZona ? 'Già in Zona' : 'Nuovo giro'}).`,
          },
        ],
        createdAt: new Date().toISOString(),
      };

      setWorkspace((prev) => {
        let updatedRoutes = [...prev.routes];
        const existingIdx = updatedRoutes.findIndex((r) => r.id === payload.slot.matchedRouteId);

        const newStop = {
          id: `stop-${Date.now()}`,
          bookingId,
          orderNumber,
          municipality: payload.municipality,
          streetMasked: payload.address,
          stopType: service.requiresTransport ? ('ritiro' as const) : ('intervento' as const),
          timeWindow: payload.slot.timeSlot,
          sequenceOrder: 1,
          estimatedTravelMinutesFromPrev: 10,
        };

        if (existingIdx >= 0) {
          const target = updatedRoutes[existingIdx];
          const updatedStops = optimizeRouteStopsOrder(
            [...target.stops, newStop],
            target.primaryMunicipality,
          );
          const nextMunicipalities = target.coveredMunicipalities.includes(payload.municipality)
            ? target.coveredMunicipalities
            : [...target.coveredMunicipalities, payload.municipality];
          updatedRoutes[existingIdx] = {
            ...target,
            bookedCount: Math.min(target.maxCapacity, target.bookedCount + 1),
            coveredMunicipalities: nextMunicipalities,
            stops: updatedStops,
          };
        } else {
          // Create new logistics route for Blue slot
          const newRoute: LogisticsRoute = {
            id: assignedRouteId,
            code: `GIRO-${payload.municipality.slice(0, 3).toUpperCase()}-${Math.floor(10 + Math.random() * 89)}`,
            date: payload.slot.date,
            dayLabel: payload.slot.dayLabel,
            timeSlot: payload.slot.timeSlot,
            zoneCluster: `Zona ${payload.municipality}`,
            primaryMunicipality: payload.municipality,
            coveredMunicipalities: [payload.municipality],
            operatorId: transportProvider.id,
            operatorName: `${transportProvider.contactName} · ${transportProvider.businessName}`,
            vehicleName: 'Mezzo Territoriale BergamoVicina',
            maxCapacity: prev.settings.defaultVehicleCapacity,
            bookedCount: 1,
            allowedPillars: [service.pillar, 'pet', 'casa'],
            status: 'pianificato',
            stops: [newStop],
          };
          updatedRoutes = [newRoute, ...updatedRoutes];
        }

        // Award loyalty points to customer
        const updatedCustomers = prev.customers.map((c) =>
          c.id === customer.id ? { ...c, loyaltyPoints: c.loyaltyPoints + 25 } : c,
        );

        return {
          ...prev,
          bookings: [newBooking, ...prev.bookings],
          routes: updatedRoutes,
          customers: updatedCustomers,
          notifications: [
            {
              id: `notif-${Date.now()}-p`,
              targetRole: 'partner',
              targetId: provider.id,
              title: `Nuovo ordine ${orderNumber}`,
              message: `${service.title} a ${payload.municipality} (${payload.slot.dayLabel} ${payload.slot.timeSlot}).`,
              type: 'info',
              read: false,
              createdAt: new Date().toISOString(),
            },
            {
              id: `notif-${Date.now()}-a`,
              targetRole: 'admin',
              title: `Nuovo ricavo +${snapshot.platformGrossRevenue.toFixed(2)} €`,
              message: `Ordine ${orderNumber} a ${payload.municipality} (${payload.slot.isGiaInZona ? 'Già in Zona' : 'Nuovo giro'}).`,
              type: 'success',
              read: false,
              createdAt: new Date().toISOString(),
            },
            ...prev.notifications,
          ],
        };
      });

      return newBooking;
    },
    [workspace.services, workspace.providers, workspace.promoCodes, workspace.settings, activeCustomer],
  );

  const cancelBooking = useCallback((bookingId: string, reason = 'Cancellazione richiesta dal cliente') => {
    setWorkspace((prev) => {
      const target = prev.bookings.find((b) => b.id === bookingId);
      if (!target || target.status === 'cancellato') return prev;

      const updatedBookings = prev.bookings.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              status: 'cancellato' as const,
              paymentStatus: b.paymentStatus === 'pagato_online' ? ('rimborsato' as const) : b.paymentStatus,
              history: [
                ...b.history,
                {
                  timestamp: new Date().toISOString(),
                  actor: 'Utente / Piattaforma',
                  action: reason,
                },
              ],
            }
          : b,
      );

      // Automatically free up route capacity when booking is cancelled
      const updatedRoutes = prev.routes.map((r) => {
        if (r.id !== target.logisticsRouteId) return r;
        const nextStops = r.stops.filter((s) => s.bookingId !== bookingId);
        return {
          ...r,
          bookedCount: Math.max(0, r.bookedCount - 1),
          stops: nextStops,
        };
      });

      return {
        ...prev,
        bookings: updatedBookings,
        routes: updatedRoutes,
      };
    });
  }, []);

  const updateBookingStatus = useCallback(
    (bookingId: string, status: Booking['status'], actor = 'Amministratore') => {
      setWorkspace((prev) => ({
        ...prev,
        bookings: prev.bookings.map((b) =>
          b.id === bookingId
            ? {
                ...b,
                status,
                history: [
                  ...b.history,
                  {
                    timestamp: new Date().toISOString(),
                    actor,
                    action: `Stato ordine aggiornato a "${status}"`,
                  },
                ],
              }
            : b,
        ),
      }));
    },
    [],
  );

  const reassignBookingProvider = useCallback((bookingId: string, newProviderId: string) => {
    setWorkspace((prev) => {
      const newProv = prev.providers.find((p) => p.id === newProviderId);
      if (!newProv) return prev;
      return {
        ...prev,
        bookings: prev.bookings.map((b) =>
          b.id === bookingId
            ? {
                ...b,
                providerId: newProv.id,
                providerName: newProv.businessName,
                assignments: b.assignments.map((a) => ({
                  ...a,
                  providerId: newProv.id,
                  providerName: newProv.businessName,
                })),
                history: [
                  ...b.history,
                  {
                    timestamp: new Date().toISOString(),
                    actor: 'Amministratore',
                    action: `Fornitore riassegnato a ${newProv.businessName}`,
                  },
                ],
              }
            : b,
        ),
      };
    });
  }, []);

  const reconcilePayment = useCallback(
    (bookingId: string, collectedAmount: number, markReconciled = false) => {
      setWorkspace((prev) => ({
        ...prev,
        bookings: prev.bookings.map((b) =>
          b.id === bookingId
            ? {
                ...b,
                collectedAmount,
                paymentStatus: markReconciled ? 'riconciliato' : 'incassato_da_riconciliare',
                history: [
                  ...b.history,
                  {
                    timestamp: new Date().toISOString(),
                    actor: markReconciled ? 'Regia Admin' : 'Operatore Partner',
                    action: markReconciled
                      ? `Incasso riconciliato (${collectedAmount.toFixed(2)} €)`
                      : `Incasso registrato sul posto: ${collectedAmount.toFixed(2)} €`,
                  },
                ],
              }
            : b,
        ),
      }));
    },
    [],
  );

  const updateAssignmentStatus = useCallback(
    (bookingId: string, assignmentId: string, status: ProviderAssignment['status']) => {
      setWorkspace((prev) => ({
        ...prev,
        bookings: prev.bookings.map((b) => {
          if (b.id !== bookingId) return b;
          const nextAssignments = b.assignments.map((a) =>
            a.id === assignmentId ? { ...a, status } : a,
          );
          const allCompleted = nextAssignments.every((a) => a.status === 'completato');
          const anyInProgress = nextAssignments.some((a) => a.status === 'in_corso');
          const allAccepted = nextAssignments.every(
            (a) => a.status === 'accettato' || a.status === 'completato',
          );
          let nextStatus = b.status;
          if (allCompleted) nextStatus = 'completato';
          else if (anyInProgress) nextStatus = 'in_corso';
          else if (allAccepted && b.status === 'in_attesa') nextStatus = 'confermato';

          return {
            ...b,
            status: nextStatus,
            assignments: nextAssignments,
            history: [
              ...b.history,
              {
                timestamp: new Date().toISOString(),
                actor: 'Partner B2B',
                action: `Incarico aggiornato a "${status}"`,
              },
            ],
          };
        }),
      }));
    },
    [],
  );

  const partnerAddService = useCallback((service: Omit<ServiceItem, 'id' | 'providerName'>) => {
    setWorkspace((prev) => {
      const prov = prev.providers.find((p) => p.id === service.providerId);
      const newService: ServiceItem = {
        ...service,
        id: `srv-${Date.now()}`,
        providerName: prov?.businessName || 'Partner BergamoVicina',
      };
      return {
        ...prev,
        services: [newService, ...prev.services],
      };
    });
  }, []);

  const partnerToggleService = useCallback((serviceId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      services: prev.services.map((s) => (s.id === serviceId ? { ...s, active: !s.active } : s)),
    }));
  }, []);

  const partnerUpdateAvailability = useCallback(
    (providerId: string, hours: string, municipalities: string[]) => {
      setWorkspace((prev) => ({
        ...prev,
        providers: prev.providers.map((p) =>
          p.id === providerId
            ? { ...p, availabilityHours: hours, servedMunicipalities: municipalities }
            : p,
        ),
      }));
    },
    [],
  );

  const adminUpdateProviderStatus = useCallback((providerId: string, status: ProviderStatus) => {
    setWorkspace((prev) => ({
      ...prev,
      providers: prev.providers.map((p) => (p.id === providerId ? { ...p, status } : p)),
      // When activating a partner, activate their draft services; when suspending, make them unbookable without deleting history
      services:
        status === 'attivo'
          ? prev.services.map((s) => (s.providerId === providerId ? { ...s, active: true } : s))
          : status === 'sospeso' || status === 'rifiutato'
            ? prev.services.map((s) => (s.providerId === providerId ? { ...s, active: false } : s))
            : prev.services,
    }));
  }, []);

  const adminUpdateProviderCommission = useCallback(
    (providerId: string, rate: number | undefined) => {
      setWorkspace((prev) => ({
        ...prev,
        providers: prev.providers.map((p) =>
          p.id === providerId ? { ...p, customCommissionRate: rate } : p,
        ),
      }));
    },
    [],
  );

  const adminUpdateSettings = useCallback((updater: (prev: PlatformSettings) => PlatformSettings) => {
    setWorkspace((prev) => ({
      ...prev,
      settings: updater(prev.settings),
    }));
  }, []);

  const adminOptimizeRoute = useCallback((routeId: string): LogisticsRoute | null => {
    let optimizedResult: LogisticsRoute | null = null;
    setWorkspace((prev) => ({
      ...prev,
      routes: prev.routes.map((r) => {
        if (r.id !== routeId) return r;
        const optimizedStops = optimizeRouteStopsOrder(r.stops, r.primaryMunicipality);
        optimizedResult = { ...r, stops: optimizedStops };
        return optimizedResult;
      }),
    }));
    return optimizedResult;
  }, []);

  const adminMarkSettlementPaid = useCallback((settlementId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      settlements: prev.settlements.map((s) =>
        s.id === settlementId ? { ...s, status: 'saldato' } : s,
      ),
    }));
  }, []);

  const submitReview = useCallback((review: Omit<ReviewItem, 'id' | 'createdAt'>) => {
    setWorkspace((prev) => {
      const newReview: ReviewItem = {
        ...review,
        id: `rev-${Date.now()}`,
        createdAt: new Date().toISOString(),
      };
      const allForProvider = [newReview, ...prev.reviews.filter((r) => r.providerId === review.providerId)];
      const avgRating =
        Math.round(
          (allForProvider.reduce((acc, r) => acc + r.rating, 0) / allForProvider.length) * 100,
        ) / 100;
      return {
        ...prev,
        reviews: [newReview, ...prev.reviews],
        providers: prev.providers.map((p) =>
          p.id === review.providerId ? { ...p, rating: avgRating } : p,
        ),
      };
    });
  }, []);

  const submitComplaint = useCallback(
    (complaint: Omit<ComplaintTicket, 'id' | 'status' | 'createdAt'>) => {
      setWorkspace((prev) => ({
        ...prev,
        complaints: [
          {
            ...complaint,
            id: `cmp-${Date.now()}`,
            status: 'aperto',
            createdAt: new Date().toISOString(),
          },
          ...prev.complaints,
        ],
      }));
    },
    [],
  );

  const adminUpdateComplaintStatus = useCallback(
    (id: string, status: ComplaintTicket['status']) => {
      setWorkspace((prev) => ({
        ...prev,
        complaints: prev.complaints.map((c) => (c.id === id ? { ...c, status } : c)),
      }));
    },
    [],
  );

  const adminUpdateAiRecommendation = useCallback(
    (id: string, status: AIRecommendation['status']) => {
      setWorkspace((prev) => ({
        ...prev,
        aiRecommendations: prev.aiRecommendations.map((r) => (r.id === id ? { ...r, status } : r)),
      }));
    },
    [],
  );

  const markNotificationRead = useCallback((id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  }, []);

  const resetDemo = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setWorkspace({
      customers: INITIAL_CUSTOMERS,
      providers: INITIAL_PROVIDERS,
      services: INITIAL_SERVICES,
      bookings: INITIAL_BOOKINGS,
      routes: INITIAL_ROUTES,
      promoCodes: INITIAL_PROMO_CODES,
      reviews: INITIAL_REVIEWS,
      settlements: INITIAL_SETTLEMENTS,
      notifications: INITIAL_NOTIFICATIONS,
      complaints: INITIAL_COMPLAINTS,
      aiRecommendations: INITIAL_AI_RECOMMENDATIONS,
      settings: INITIAL_PLATFORM_SETTINGS,
      activeCustomerId: INITIAL_CUSTOMERS[1].id,
      activeProviderId: INITIAL_PROVIDERS[0].id,
    });
  }, []);

  return (
    <MarketplaceContext.Provider
      value={{
        ...workspace,
        activePanel,
        setActivePanel,
        setActiveCustomerId,
        setActiveProviderId,
        firebaseUser,
        authReady,
        firestoreConnected,
        cloudSyncStatus,
        signInGoogle,
        signOutGoogle,
        activeCustomer,
        activeProvider,
        registerCustomer,
        updateCustomerProfile,
        addCustomerAddress,
        registerPartner,
        createBooking,
        cancelBooking,
        updateBookingStatus,
        reassignBookingProvider,
        reconcilePayment,
        updateAssignmentStatus,
        partnerAddService,
        partnerToggleService,
        partnerUpdateAvailability,
        adminUpdateProviderStatus,
        adminUpdateProviderCommission,
        adminUpdateSettings,
        adminOptimizeRoute,
        adminMarkSettlementPaid,
        submitReview,
        submitComplaint,
        adminUpdateComplaintStatus,
        adminUpdateAiRecommendation,
        markNotificationRead,
        resetDemo,
      }}
    >
      {children}
    </MarketplaceContext.Provider>
  );
}

export function useMarketplace() {
  const ctx = useContext(MarketplaceContext);
  if (!ctx) throw new Error('useMarketplace must be used inside MarketplaceProvider');
  return ctx;
}
