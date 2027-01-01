"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CalendarCheck,
  Check,
  CheckCircle2,
  Clock,
  LocateFixed,
  MapPin,
  Repeat,
  Search,
  ShieldCheck,
  User,
  Wallet,
} from "lucide-react";
import {
  COACHES,
  LOCATIONS,
  SERVICES,
  SKILL_CATEGORIES,
  getCoachById,
  resolveServiceAliasId,
} from "@/lib/data";
import {
  formatPrice,
  formatServiceStartingPrice,
  getDefaultOptionForService,
} from "@/lib/pricing";
import { Coach, GymLocation, Service, ServiceOption } from "@/lib/types";
import { AvailableSlot } from "@/lib/availability";
import { Coordinates, formatDistance, getDistanceMiles } from "@/lib/geo";
import { CoachAvatar } from "./CoachAvatar";
import type { MapGymItem } from "./GymMap";
import {
  CANCELLATION_POLICY,
  PAYMENT_POLICY,
  getSelectedPaymentCopy,
} from "@/lib/policies";

const GymMap = dynamic(() => import("./GymMap").then((m) => m.GymMap), {
  ssr: false,
  loading: () => (
    <div className="h-[260px] rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center text-xs text-slate-500">
      Loading interactive map...
    </div>
  ),
});

interface UpcomingDate {
  date: string;
  dayLabel: string;
  monthDay: string;
  openCount: number;
}

export interface BookingWizardProps {
  initialCoaches?: Coach[];
  initialLocations?: GymLocation[];
  initialServices?: Service[];
}

export function BookingWizard({
  initialCoaches,
  initialLocations,
  initialServices,
}: BookingWizardProps = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [liveCoaches, setLiveCoaches] = useState<Coach[]>(
    initialCoaches && initialCoaches.length > 0 ? initialCoaches : COACHES
  );
  const [liveLocations, setLiveLocations] = useState<GymLocation[]>(
    initialLocations && initialLocations.length > 0
      ? initialLocations
      : LOCATIONS
  );
  const [liveServices, setLiveServices] = useState<Service[]>(
    initialServices && initialServices.length > 0 ? initialServices : SERVICES
  );

  const initialServiceId = useMemo(() => {
    const svcParam = searchParams.get("service");
    if (!svcParam) return "";
    const resolved = resolveServiceAliasId(svcParam);
    const seedPool =
      initialServices && initialServices.length > 0 ? initialServices : SERVICES;
    const match = seedPool.find(
      (s) => s.id === resolved || s.slug === resolved
    );
    return match ? match.id : "";
  }, [searchParams, initialServices]);

  const eventIdParam = searchParams.get("event") || "";
  const [step, setStep] = useState<1 | 2 | 3>(
    searchParams.get("service") ? 2 : 1
  );
  const [stepDirection, setStepDirection] = useState<"forward" | "backward">(
    "forward"
  );

  function goToStep(next: 1 | 2 | 3) {
    setStepDirection(next >= step ? "forward" : "backward");
    setStep(next);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }
  const [eventExcludedCategories, setEventExcludedCategories] = useState<
    string[]
  >([]);
  const [discoveryStage, setDiscoveryStage] = useState<
    "skill" | "location" | "lessons"
  >(
    searchParams.get("coach") || searchParams.get("service")
      ? "lessons"
      : "skill"
  );
  const [lessonSearch, setLessonSearch] = useState("");
  const [locationSearch, setLocationSearch] = useState("");
  const [userCoords, setUserCoords] = useState<Coordinates | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [mapSelectedLocId, setMapSelectedLocId] = useState<string>("");
  const gymListRef = useRef<HTMLDivElement>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [locationFilterId, setLocationFilterId] = useState<string>(
    searchParams.get("location") || "All"
  );
  const [coachFilterId, setCoachFilterId] = useState<string>(
    searchParams.get("coach") || ""
  );
  const [visibleLimit, setVisibleLimit] = useState<number>(6);

  useEffect(() => {
    Promise.all([
      fetch("/api/coaches").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/locations").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/services").then((r) => (r.ok ? r.json() : null)),
      eventIdParam
        ? fetch(`/api/events?slug=${encodeURIComponent(eventIdParam)}`).then(
            (r) => (r.ok ? r.json() : null)
          )
        : Promise.resolve(null),
    ])
      .then(([cData, lData, sData, eData]) => {
        if (Array.isArray(cData?.coaches) && cData.coaches.length > 0) {
          setLiveCoaches(cData.coaches);
        }
        if (Array.isArray(lData?.locations) && lData.locations.length > 0) {
          setLiveLocations(lData.locations);
        }
        const baseServices: Service[] =
          Array.isArray(sData?.services) && sData.services.length > 0
            ? sData.services
            : SERVICES;
        const evt = eData?.event;
        if (evt && Array.isArray(evt.excludedCategories)) {
          setEventExcludedCategories(evt.excludedCategories);
        } else {
          setEventExcludedCategories([]);
        }
        const customEventServices: Service[] = [];
        if (evt && Array.isArray(evt.coaches)) {
          for (const slot of evt.coaches) {
            if (Array.isArray(slot.customOffers)) {
              for (const offer of slot.customOffers) {
                customEventServices.push({
                  id: offer.id,
                  slug: offer.id,
                  coachId: slot.coachId,
                  title: offer.title,
                  category: "Flyer Training",
                  shortDescription: `${offer.title} at ${evt.title}`,
                  description: `${offer.title} at ${evt.title}`,
                  highlights: ["Clinic Special Offer", "Pay Coach Directly"],
                  level: "All Levels",
                  ageRange: "All Ages",
                  locationIds: [evt.locationId],
                  options: [
                    {
                      id: `${offer.id}_opt`,
                      label: `${offer.durationMinutes} min`,
                      durationMinutes: offer.durationMinutes,
                      priceCents: offer.priceCents,
                    },
                  ],
                });
              }
            }
          }
        }
        const allLoaded = [...customEventServices, ...baseServices];
        setLiveServices(allLoaded);

        // Resolve deep-linked ?service= against live catalog (never auto-select or substitute a different coach's lesson!)
        const reqService = searchParams.get("service");
        const reqOption = searchParams.get("option");
        if (reqService) {
          const resolvedReq = resolveServiceAliasId(reqService);
          const matchedSvc = allLoaded.find(
            (s) => s.id === resolvedReq || s.slug === resolvedReq
          );
          if (matchedSvc) {
            setServiceId(matchedSvc.id);
            const matchedOpt = reqOption
              ? matchedSvc.options.find((o) => o.id === reqOption)
              : null;
            const defaultOpt = getDefaultOptionForService(matchedSvc);
            setOptionId(matchedOpt?.id || defaultOpt?.id || "");
            if (!searchParams.get("location") && matchedSvc.locationIds[0]) {
              setLocationId(matchedSvc.locationIds[0]);
            }
          }
        }
      })
      .catch(() => {});
  }, [eventIdParam, searchParams]);

  const filteredServices = useMemo(() => {
    const q = lessonSearch.trim().toLowerCase();
    return liveServices.filter((s) => {
      if (coachFilterId && s.coachId !== coachFilterId) return false;
      if (
        eventIdParam &&
        eventExcludedCategories.length > 0 &&
        eventExcludedCategories.includes(s.category)
      ) {
        return false;
      }
      if (categoryFilter !== "All" && s.category !== categoryFilter) {
        return false;
      }
      if (locationFilterId !== "All" && !eventIdParam) {
        const sCoach = liveCoaches.find((c) => c.id === s.coachId);
        const teachesAtLoc =
          s.locationIds.includes(locationFilterId) ||
          (sCoach?.locationIds || []).includes(locationFilterId) ||
          (sCoach?.schedule || []).some(
            (r) => r.locationId === locationFilterId
          );
        if (!teachesAtLoc) return false;
      }
      if (!q) return true;
      const sCoach = liveCoaches.find((c) => c.id === s.coachId);
      const sGyms = s.locationIds
        .map((id) => liveLocations.find((l) => l.id === id))
        .filter(Boolean)
        .map((l) => `${l!.name} ${l!.city} ${l!.state}`)
        .join(" ");
      const haystack = `${s.title} ${s.category} ${s.subcategory || ""} ${
        sCoach?.name || ""
      } ${sCoach?.city || ""} ${sGyms}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [
    liveServices,
    liveCoaches,
    liveLocations,
    lessonSearch,
    categoryFilter,
    locationFilterId,
    coachFilterId,
    eventIdParam,
    eventExcludedCategories,
  ]);

  function handleUseMyLocation() {
    setGeoError(null);
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoError("Location access isn't supported by this browser.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setLocating(false);
      },
      () => {
        setGeoError(
          "Could not access your location — please allow location permission or type your city/gym."
        );
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }

  // Locations that match the selected skill for Question 2 ("Where are you looking to train?")
  const matchingLocationsForSkill = useMemo(() => {
    const servicesForSkill =
      categoryFilter === "All"
        ? liveServices
        : liveServices.filter((s) => s.category === categoryFilter);
    const locIds = new Set<string>();
    for (const s of servicesForSkill) {
      s.locationIds.forEach((id) => locIds.add(id));
      const sCoach = liveCoaches.find((c) => c.id === s.coachId);
      (sCoach?.locationIds || []).forEach((id) => locIds.add(id));
    }
    const q = locationSearch.trim().toLowerCase();
    const list = liveLocations.filter((loc) => {
      if (locIds.size > 0 && !locIds.has(loc.id)) return false;
      if (!q) return true;
      return `${loc.name} ${loc.city} ${loc.state} ${loc.address}`
        .toLowerCase()
        .includes(q);
    });
    if (userCoords) {
      return [...list].sort(
        (a, b) =>
          getDistanceMiles(userCoords, { lat: a.lat, lng: a.lng }) -
          getDistanceMiles(userCoords, { lat: b.lat, lng: b.lng })
      );
    }
    return list;
  }, [
    categoryFilter,
    liveServices,
    liveCoaches,
    liveLocations,
    locationSearch,
    userCoords,
  ]);

  const mapGymItems = useMemo<MapGymItem[]>(() => {
    const servicesForSkill =
      categoryFilter === "All"
        ? liveServices
        : liveServices.filter((s) => s.category === categoryFilter);
    return matchingLocationsForSkill
      .filter((loc) => typeof loc.lat === "number" && typeof loc.lng === "number")
      .map((loc) => {
        const count = servicesForSkill.filter((s) => {
          const sCoach = liveCoaches.find((c) => c.id === s.coachId);
          return (
            s.locationIds.includes(loc.id) ||
            (sCoach?.locationIds || []).includes(loc.id)
          );
        }).length;
        return {
          location: loc,
          totalOfferings: Math.max(count, 1),
          nativeCount: Math.max(count, 1),
          externalCount: 0,
        };
      });
  }, [matchingLocationsForSkill, categoryFilter, liveServices, liveCoaches]);

  const [serviceId, setServiceId] = useState(initialServiceId);
  const service = useMemo<Service | null>(() => {
    if (!serviceId) return null;
    const resolvedId = resolveServiceAliasId(serviceId);
    return (
      liveServices.find(
        (s) => s.id === resolvedId || s.slug === resolvedId
      ) ?? null
    );
  }, [serviceId, liveServices]);
  const coach = useMemo<Coach | null>(() => {
    if (!service) return null;
    return liveCoaches.find((c) => c.id === service.coachId) ?? null;
  }, [service, liveCoaches]);

  const availableLocationIds = useMemo(() => {
    if (!service || !coach) return [];
    const ids = new Set<string>(service.locationIds);
    for (const id of coach.locationIds || []) ids.add(id);
    for (const rule of coach.schedule || []) ids.add(rule.locationId);
    const locParam = searchParams.get("location");
    if (eventIdParam && locParam) ids.add(locParam);
    return Array.from(ids);
  }, [service, coach, eventIdParam, searchParams]);

  const [optionId, setOptionId] = useState(() => {
    if (!service) return "";
    const optParam = searchParams.get("option");
    if (optParam && service.options.some((o) => o.id === optParam)) {
      return optParam;
    }
    return getDefaultOptionForService(service)?.id || "";
  });

  const [locationId, setLocationId] = useState(() => {
    const locParam = searchParams.get("location");
    if (!service) return locParam || "";
    if (locParam && (eventIdParam || service.locationIds.includes(locParam))) {
      return locParam;
    }
    return service.locationIds[0] || "";
  });

  useEffect(() => {
    if (!service) return;
    if (!service.options.some((o) => o.id === optionId)) {
      setOptionId(getDefaultOptionForService(service)?.id || "");
    }
    if (availableLocationIds.length > 0 && !availableLocationIds.includes(locationId)) {
      setLocationId(availableLocationIds[0] || service.locationIds[0] || "");
    }
  }, [service, optionId, locationId, availableLocationIds]);

  const selectedOption = useMemo<ServiceOption | null>(() => {
    if (!service) return null;
    return (
      service.options.find((o) => o.id === optionId) ||
      getDefaultOptionForService(service) ||
      null
    );
  }, [service, optionId]);
  const selectedLocation =
    service && locationId
      ? liveLocations.find((l) => l.id === locationId)
      : undefined;

  const [upcomingDates, setUpcomingDates] = useState<UpcomingDate[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(
    searchParams.get("date") || ""
  );
  const [slots, setSlots] = useState<AvailableSlot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<AvailableSlot | null>(null);
  const [repeatWeeks, setRepeatWeeks] = useState<1 | 2 | 4 | 8>(1);
  const [loadingSlots, setLoadingSlots] = useState(false);

  const recurringPreviewDates = useMemo(() => {
    if (!selectedDate || repeatWeeks <= 1) return [];
    const [y, m, d] = selectedDate.split("-").map(Number);
    return Array.from({ length: repeatWeeks }, (_, i) => {
      const dt = new Date(y, m - 1, d + i * 7);
      return dt.toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
      });
    });
  }, [selectedDate, repeatWeeks]);

  const [athleteName, setAthleteName] = useState("");
  const [athleteAge, setAthleteAge] = useState("");
  const [athleteLevel, setAthleteLevel] = useState("Level 3–4");
  const [parentName, setParentName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [guardianAttested, setGuardianAttested] = useState(false);
  const [waiverAcknowledged, setWaiverAcknowledged] = useState(false);
  const [acceptedCancellationPolicy, setAcceptedCancellationPolicy] =
    useState(false);
  const [paymentChoice, setPaymentChoice] = useState<"online" | "in_person">(
    "online"
  );

  // Reset facility waiver acknowledgement whenever the selected gym changes
  useEffect(() => {
    setWaiverAcknowledged(false);
  }, [locationId]);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [availabilityError, setAvailabilityError] = useState<string | null>(
    null
  );
  const [availRetryTick, setAvailRetryTick] = useState(0);

  useEffect(() => {
    if (!service || !coach || !selectedOption || !locationId) {
      setUpcomingDates([]);
      setSlots([]);
      setSelectedSlot(null);
      setAvailabilityError(null);
      setLoadingSlots(false);
      return;
    }
    const activeCoachId = coach.id;
    const activeDuration = selectedOption.durationMinutes;
    let cancelled = false;
    async function load() {
      setLoadingSlots(true);
      setAvailabilityError(null);
      try {
        const params = new URLSearchParams({
          coachId: activeCoachId,
          locationId,
          duration: String(activeDuration),
        });
        if (selectedDate) params.set("date", selectedDate);
        if (eventIdParam) params.set("eventId", eventIdParam);
        const res = await fetch(`/api/availability?${params.toString()}`);
        if (!res.ok) {
          throw new Error("Availability service unavailable");
        }
        const data = await res.json();
        if (cancelled) return;

        setUpcomingDates(data.upcomingDates || []);
        if (data.selectedDate && data.selectedDate !== selectedDate) {
          setSelectedDate(data.selectedDate);
        }
        setSlots(data.slots || []);
        const reqTime = searchParams.get("time");
        const preselected = reqTime
          ? (data.slots || []).find(
              (s: AvailableSlot) => s.startTime === reqTime && s.available
            ) || null
          : null;
        setSelectedSlot(preselected);
      } catch {
        if (!cancelled) {
          setSlots([]);
          setAvailabilityError(
            "We couldn't check open times right now. Please try again."
          );
        }
      } finally {
        if (!cancelled) setLoadingSlots(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [
    service,
    coach,
    locationId,
    selectedOption,
    selectedDate,
    eventIdParam,
    availRetryTick,
    searchParams,
  ]);

  const isMinor = athleteAge.trim() === "" ? true : Number(athleteAge) < 18;
  const balanceDueCents = selectedOption?.priceCents ?? 0;
  const coachAcceptsOnline = Boolean(
    coach &&
      (coach.onlineCheckoutEnabled ||
        (coach.stripe_account_id && coach.stripe_charges_enabled))
  );
  const willPayOnline = coachAcceptsOnline && paymentChoice === "online";
  const selectedPaymentCopy = coach
    ? getSelectedPaymentCopy({
        coachName: coach.name,
        paymentMethods: coach.paymentMethods,
        onlineEnabled: coachAcceptsOnline,
        choice: paymentChoice,
      })
    : null;

  async function handleConfirmSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!service || !coach || !selectedOption) {
      setErrorMsg("Please select a lesson first.");
      goToStep(1);
      return;
    }

    if (!selectedDate || !selectedSlot) {
      setErrorMsg("Please select a date and time slot first.");
      goToStep(2);
      return;
    }

    if (!athleteName.trim() || !contactEmail.trim() || !contactPhone.trim()) {
      setErrorMsg("Please fill in athlete name, email, and phone number.");
      return;
    }

    const parsedAge = Number(athleteAge);
    if (!athleteAge.trim() || Number.isNaN(parsedAge) || parsedAge < 4 || parsedAge > 99) {
      setErrorMsg("Please enter the athlete's age (4–99).");
      return;
    }

    if (isMinor && !guardianAttested) {
      setErrorMsg(
        "Parent or legal guardian consent is required for athletes under 18."
      );
      return;
    }

    if (!waiverAcknowledged) {
      setErrorMsg(
        "Please acknowledge the gym waiver and cancellation policy."
      );
      return;
    }

    if (!acceptedCancellationPolicy) {
      setErrorMsg(
        "Please accept the cancellation policy before confirming your booking."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceId: service.id,
          optionId: selectedOption.id,
          locationId,
          date: selectedDate,
          startTime: selectedSlot.startTime,
          repeatWeeks: eventIdParam ? 1 : repeatWeeks,
          eventId: eventIdParam || undefined,
          athleteName,
          athleteAge: Number(athleteAge) || 14,
          athleteLevel,
          parentName: isMinor ? parentName : undefined,
          contactEmail,
          contactPhone,
          notes,
          guardianAttested: isMinor ? guardianAttested : true,
          waiverAcknowledged,
          acceptedCancellationPolicy,
          acceptedCancellationPolicyAt: new Date().toISOString(),
          paymentChoice: willPayOnline ? "online" : "in_person",
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Unable to confirm reservation.");
        setSubmitting(false);
        return;
      }

      if (willPayOnline && data.stripeOnlineEligible && data.bookingId) {
        try {
          const stripeRes = await fetch("/api/stripe/checkout", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              mode: "payment",
              bookingId: data.bookingId,
              confirmationCode: data.booking?.confirmationCode,
              contactEmail,
            }),
          });
          const stripeData = await stripeRes.json().catch(() => ({}));
          if (
            stripeRes.ok &&
            !stripeData.stub &&
            typeof stripeData.url === "string" &&
            stripeData.url
          ) {
            window.location.href = stripeData.url;
            return;
          }
        } catch {
          // Fall through cleanly to confirmation page if Stripe session could not start
        }
      }

      if (data.redirectUrl) {
        router.push(data.redirectUrl);
      }
    } catch {
      setErrorMsg("Network error while reserving slot. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start pb-24 lg:pb-0">
      {/* LEFT: 3-STEP WIZARD */}
      <div className="lg:col-span-8 space-y-6">
        {/* Progress Stepper */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:px-6 shadow-sm space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {[
              { num: 1 as const, label: "Lesson & Gym", shortLabel: "Lesson" },
              { num: 2 as const, label: "Date & Time", shortLabel: "Time" },
              { num: 3 as const, label: "Confirm Slot", shortLabel: "Confirm" },
            ].map((item) => {
              const isActive = step === item.num;
              const isDone = step > item.num;
              return (
                <button
                  key={item.num}
                  type="button"
                  onClick={() => {
                    if (
                      item.num < step ||
                      (item.num === 2 && service && coach && selectedOption)
                    ) {
                      goToStep(item.num);
                    }
                  }}
                  className={`flex items-center justify-center sm:justify-start gap-2 p-2 rounded-xl text-left transition-all duration-300 ${
                    isActive
                      ? "bg-brand-50 text-brand-800"
                      : isDone
                      ? "text-slate-700 hover:bg-slate-50"
                      : "text-slate-600 cursor-default"
                  }`}
                >
                  <span
                    className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition-all duration-300 ${
                      isDone
                        ? "bg-emerald-500 text-white scale-100"
                        : isActive
                        ? "bg-brand-600 text-white scale-105 shadow-sm"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {isDone ? (
                      <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    ) : (
                      item.num
                    )}
                  </span>
                  <span className="text-xs font-semibold sm:hidden">
                    {item.shortLabel}
                  </span>
                  <span className="hidden sm:inline text-sm font-semibold truncate">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-brand-500 to-brand-600 rounded-full transition-all duration-500 ease-out"
              style={{ width: `${(step / 3) * 100}%` }}
            />
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-2xl bg-red-50 border border-red-200 p-4 flex items-start gap-3 text-sm text-red-800">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* STEP 1: GUIDED Q&A DISCOVERY -> LESSON, GYM & DURATION */}
        {step === 1 && (
          <div
            key={`step-1-${discoveryStage}`}
            className={`bg-white rounded-2xl border border-slate-200/90 shadow-card p-5 sm:p-8 space-y-6 ${
              stepDirection === "forward"
                ? "animate-step-forward"
                : "animate-step-backward"
            }`}
          >
            {/* QUESTION 1: WHAT ARE YOU LOOKING TO TRAIN? */}
            {discoveryStage === "skill" && (
              <div className="space-y-5">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-brand-600">
                    Question 1 of 2
                  </p>
                  <h2 className="font-display font-extrabold text-xl sm:text-2xl text-slate-900 mt-0.5">
                    What are you looking to train?
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1">
                    Pick a skill below and we&apos;ll narrow down matching
                    gyms, coaches, and open times for you.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {SKILL_CATEGORIES.map((cat) => {
                    const count = liveServices.filter(
                      (s) => s.category === cat.name
                    ).length;
                    const coachCount = new Set(
                      liveServices
                        .filter((s) => s.category === cat.name)
                        .map((s) => s.coachId)
                    ).size;
                    return (
                      <button
                        key={cat.name}
                        type="button"
                        onClick={() => {
                          setCategoryFilter(cat.name);
                          setLocationFilterId("All");
                          setServiceId("");
                          setOptionId("");
                          setLocationId("");
                          setSelectedDate("");
                          setSelectedSlot(null);
                          setDiscoveryStage("location");
                        }}
                        className="text-left p-4 rounded-2xl border-2 border-slate-200 hover:border-brand-500 hover:bg-brand-50/40 transition-all group flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="font-display font-bold text-base text-slate-900 group-hover:text-brand-700">
                            {cat.name}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {count > 0
                              ? `${count} lesson${count === 1 ? "" : "s"} · ${coachCount} coach${coachCount === 1 ? "" : "es"}`
                              : "Browse available coaches"}
                          </p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-brand-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                      </button>
                    );
                  })}
                </div>

                <div className="pt-1 flex justify-between items-center border-t border-slate-100">
                  <span className="text-xs text-slate-500">
                    {liveServices.length} total lessons across{" "}
                    {liveCoaches.length} verified coaches
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryFilter("All");
                      setLocationFilterId("All");
                      setServiceId("");
                      setOptionId("");
                      setLocationId("");
                      setSelectedDate("");
                      setSelectedSlot(null);
                      setDiscoveryStage("location");
                    }}
                    className="text-xs font-semibold text-brand-600 hover:underline"
                  >
                    Show all skills →
                  </button>
                </div>
              </div>
            )}

            {/* QUESTION 2: WHERE ARE YOU LOOKING TO TRAIN? */}
            {discoveryStage === "location" && (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-brand-600">
                      Question 2 of 2 ·{" "}
                      {categoryFilter === "All" ? "All Skills" : categoryFilter}
                    </p>
                    <h2 className="font-display font-extrabold text-xl sm:text-2xl text-slate-900 mt-0.5">
                      Where are you looking to train?
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 mt-1">
                      Tap a pin on the map, use your location, or pick a gym
                      below.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMapSelectedLocId("");
                      setServiceId("");
                      setOptionId("");
                      setSelectedDate("");
                      setSelectedSlot(null);
                      setDiscoveryStage("skill");
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-brand-600 shrink-0"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back
                  </button>
                </div>

                {/* Search + Use My Location */}
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      aria-label="Filter by gym name, city, or state"
                      value={locationSearch}
                      onChange={(e) => {
                        setLocationSearch(e.target.value);
                        setMapSelectedLocId("");
                      }}
                      placeholder="Filter by gym name, city, or state..."
                      className="w-full h-10 pl-10 pr-4 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 text-sm placeholder:text-slate-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleUseMyLocation}
                    disabled={locating}
                    className={`inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl text-xs font-semibold border transition-colors shrink-0 ${
                      userCoords
                        ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                        : "bg-brand-50 border-brand-200 text-brand-700 hover:bg-brand-100"
                    }`}
                  >
                    <LocateFixed className="w-3.5 h-3.5" />
                    {locating
                      ? "Locating..."
                      : userCoords
                      ? "Sorted by Nearest ✓"
                      : "Use My Location"}
                  </button>
                </div>

                {geoError && (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 px-3 py-2 rounded-xl">
                    {geoError}
                  </p>
                )}

                {/* Interactive Map that Reacts with the List Below */}
                {mapGymItems.length > 0 && (
                  <div className="overflow-hidden rounded-2xl">
                    <GymMap
                      gyms={mapGymItems}
                      selectedLocationId={mapSelectedLocId}
                      onSelectLocation={(id) => setMapSelectedLocId(id)}
                      userCoords={userCoords}
                      onScrollToListings={() =>
                        gymListRef.current?.scrollIntoView({
                          behavior: "smooth",
                          block: "nearest",
                        })
                      }
                    />
                  </div>
                )}

                {/* Reactive Gym List Below Map */}
                <div ref={gymListRef} className="space-y-2.5">
                  {mapSelectedLocId && (
                    <div className="flex items-center justify-between text-xs bg-brand-50 border border-brand-200 rounded-xl px-3.5 py-2">
                      <span className="font-semibold text-brand-900">
                        Selected on map:{" "}
                        {
                          matchingLocationsForSkill.find(
                            (l) => l.id === mapSelectedLocId
                          )?.name
                        }
                      </span>
                      <button
                        type="button"
                        onClick={() => setMapSelectedLocId("")}
                        className="font-bold text-brand-700 hover:underline"
                      >
                        Show all gyms
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {!mapSelectedLocId && (
                      <button
                        type="button"
                        onClick={() => {
                          setLocationFilterId("All");
                          setLocationId("");
                          setServiceId("");
                          setOptionId("");
                          setSelectedDate("");
                          setSelectedSlot(null);
                          setDiscoveryStage("lessons");
                        }}
                        className="text-left p-3.5 rounded-2xl border-2 border-brand-200 bg-brand-50/40 hover:border-brand-500 transition-all group flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="font-display font-bold text-sm text-brand-900">
                            Any Gym / Show All Nearby
                          </p>
                          <p className="text-[11px] text-brand-700/80 mt-0.5">
                            See every matching coach &amp; gym
                          </p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-brand-600 shrink-0" />
                      </button>
                    )}

                    {(mapSelectedLocId
                      ? matchingLocationsForSkill.filter(
                          (l) => l.id === mapSelectedLocId
                        )
                      : matchingLocationsForSkill
                    ).map((loc) => {
                      const dist = userCoords
                        ? formatDistance(
                            getDistanceMiles(userCoords, {
                              lat: loc.lat,
                              lng: loc.lng,
                            })
                          )
                        : null;
                      const isPinned = loc.id === mapSelectedLocId;
                      return (
                        <button
                          key={loc.id}
                          type="button"
                          onClick={() => {
                            setLocationFilterId(loc.id);
                            setLocationId(loc.id);
                            setServiceId("");
                            setOptionId("");
                            setSelectedDate("");
                            setSelectedSlot(null);
                            setDiscoveryStage("lessons");
                          }}
                          className={`text-left p-3.5 rounded-2xl border-2 transition-all group flex items-center justify-between gap-3 ${
                            isPinned
                              ? "border-brand-600 bg-brand-50/60 shadow-sm sm:col-span-2"
                              : "border-slate-200 hover:border-brand-500 hover:bg-brand-50/40"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <MapPin className="w-4 h-4 text-brand-600 shrink-0" />
                              <p className="font-display font-bold text-sm text-slate-900 truncate">
                                {loc.name}
                              </p>
                              {dist && (
                                <span className="px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold shrink-0">
                                  {dist}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5 pl-5 truncate">
                              {loc.address}
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 shrink-0">
                            {isPinned ? "Choose" : ""}
                            <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* STAGE 3: MATCHING LESSONS, FACILITY & DURATION */}
            {discoveryStage === "lessons" && (
              <>
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display font-bold text-xl text-slate-900">
                    Choose your coach &amp; lesson
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                    {PAYMENT_POLICY.noParentBookingFeeBadge} — pay online (where
                    available) or directly to your coach.
                  </p>
                </div>
                {coachFilterId ? (
                  <button
                    type="button"
                    onClick={() => {
                      setCoachFilterId("");
                      setServiceId("");
                      setOptionId("");
                      setSelectedDate("");
                      setSelectedSlot(null);
                      setDiscoveryStage("skill");
                    }}
                    className="text-xs font-semibold text-brand-600 hover:underline"
                  >
                    Showing selected coach · Change
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setServiceId("");
                      setOptionId("");
                      setSelectedDate("");
                      setSelectedSlot(null);
                      setDiscoveryStage("skill");
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Change Skill / Location
                  </button>
                )}
              </div>

              {/* Active Q&A Filter Chips */}
              {!coachFilterId && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setServiceId("");
                      setOptionId("");
                      setSelectedDate("");
                      setSelectedSlot(null);
                      setDiscoveryStage("skill");
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-50 border border-brand-200 text-xs font-semibold text-brand-800 hover:bg-brand-100"
                  >
                    Skill: {categoryFilter === "All" ? "Any" : categoryFilter}
                    <span className="text-brand-500">✎</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setServiceId("");
                      setOptionId("");
                      setSelectedDate("");
                      setSelectedSlot(null);
                      setDiscoveryStage("location");
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-50 border border-brand-200 text-xs font-semibold text-brand-800 hover:bg-brand-100"
                  >
                    Gym:{" "}
                    {locationFilterId === "All"
                      ? "Any Location"
                      : liveLocations.find((l) => l.id === locationFilterId)
                          ?.shortName ||
                        liveLocations.find((l) => l.id === locationFilterId)
                          ?.name ||
                        "Selected"}
                    <span className="text-brand-500">✎</span>
                  </button>
                  {filteredServices.length > 4 && (
                    <div className="relative flex-1 min-w-[180px]">
                      <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        aria-label="Filter by coach name"
                        value={lessonSearch}
                        onChange={(e) => {
                          setLessonSearch(e.target.value);
                          setVisibleLimit(6);
                        }}
                        placeholder="Filter by coach name..."
                        className="w-full h-8 pl-8 pr-3 rounded-full border border-slate-200 bg-slate-50 focus:bg-white text-xs placeholder:text-slate-500"
                      />
                    </div>
                  )}
                </div>
              )}

              {filteredServices.length === 0 ? (
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                  No lessons match that filter yet. Try clearing your search or
                  switching categories.
                </div>
              ) : (
                <>
                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {filteredServices.slice(0, visibleLimit).map((s) => {
                      const sCoach =
                        liveCoaches.find((c) => c.id === s.coachId) ||
                        getCoachById(s.coachId);
                      const selected = Boolean(service && s.id === service.id);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            setServiceId(s.id);
                            setOptionId(getDefaultOptionForService(s)?.id || "");
                            const nextLocValid =
                              locationFilterId !== "All" &&
                              (s.locationIds.includes(locationFilterId) ||
                                (sCoach?.locationIds || []).includes(
                                  locationFilterId
                                ) ||
                                (sCoach?.schedule || []).some(
                                  (r) => r.locationId === locationFilterId
                                ));
                            setLocationId(
                              nextLocValid
                                ? locationFilterId
                                : s.locationIds[0] || ""
                            );
                            setSelectedDate("");
                            setSelectedSlot(null);
                          }}
                          className={`text-left p-4 rounded-xl border-2 transition-all ${
                            selected
                              ? "border-brand-600 bg-brand-50/50 shadow-sm"
                              : "border-slate-200 hover:border-brand-300 bg-white"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-brand-700 truncate">
                              {s.category}
                              {s.subcategory ? ` · ${s.subcategory}` : ""}
                            </span>
                            <span className="font-display font-extrabold text-sm text-slate-900 shrink-0">
                              {formatServiceStartingPrice(s)}
                            </span>
                          </div>
                          <p className="font-display font-bold text-base text-slate-900 mt-1">
                            {s.title}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Coach: {sCoach?.name}
                            {sCoach?.city ? ` · ${sCoach.city}, ${sCoach.state}` : ""}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                  {filteredServices.length > visibleLimit && (
                    <div className="mt-3 text-center">
                      <button
                        type="button"
                        onClick={() => setVisibleLimit((n) => n + 6)}
                        className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                      >
                        Show more lessons ({filteredServices.length - visibleLimit}{" "}
                        more)
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>

            {service && coach && selectedOption && (
              <>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 mb-3">
                    Training Facility
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {availableLocationIds.map((locId) => {
                      const loc = liveLocations.find((l) => l.id === locId);
                      if (!loc) return null;
                      const active = loc.id === locationId;
                      return (
                        <button
                          key={loc.id}
                          type="button"
                          onClick={() => {
                            setLocationId(loc.id);
                            setSelectedDate("");
                            setSelectedSlot(null);
                          }}
                          className={`text-left p-4 rounded-xl border-2 transition-all ${
                            active
                              ? "border-brand-600 bg-brand-50/50"
                              : "border-slate-200 hover:border-brand-300"
                          }`}
                        >
                          <p className="font-semibold text-sm text-slate-900 flex items-center gap-1.5">
                            <MapPin className="w-4 h-4 text-brand-600 shrink-0" />
                            {loc.name}
                          </p>
                          <p className="text-xs text-slate-500 mt-1 pl-5">
                            {loc.address}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-slate-900 mb-3">
                    Session Length &amp; Coach Rate
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {service.options.map((opt) => {
                      const active = opt.id === selectedOption.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setOptionId(opt.id);
                            setSelectedSlot(null);
                          }}
                          className={`flex items-center justify-between p-4 rounded-xl border-2 transition-all ${
                            active
                              ? "border-brand-600 bg-brand-50/50"
                              : "border-slate-200 hover:border-brand-300"
                          }`}
                        >
                          <div className="text-left">
                            <p className="font-semibold text-sm text-slate-900">
                              {opt.label}
                            </p>
                            <p className="text-xs text-slate-500">
                              {opt.durationMinutes} min ·{" "}
                              {coachAcceptsOnline
                                ? "Pay online or in person"
                                : "Pay coach directly"}
                            </p>
                          </div>
                          <span className="font-display font-extrabold text-lg text-brand-700">
                            {formatPrice(opt.priceCents)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                disabled={!service || !coach || !selectedOption}
                onClick={() => goToStep(2)}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-semibold text-sm shadow-sm transition-transform active:scale-[0.98]"
              >
                Choose Date &amp; Time
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
              </>
            )}
          </div>
        )}

        {/* STEP 2: DATE & TIME */}
        {step === 2 && service && coach && selectedOption && (
          <div
            key="step-2"
            className={`bg-white rounded-2xl border border-slate-200/90 shadow-card p-6 sm:p-8 space-y-6 ${
              stepDirection === "forward"
                ? "animate-step-forward"
                : "animate-step-backward"
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-xl text-slate-900">
                  2. Pick a date &amp; time
                </h2>
                <p className="text-sm text-slate-500 mt-0.5">
                  All times shown in Eastern Time (ET) · Book at least{" "}
                  {coach.leadTimeHours}h ahead.
                </p>
              </div>
              <button
                type="button"
                onClick={() => goToStep(1)}
                className="text-xs font-semibold text-brand-600 hover:underline self-start sm:self-auto"
              >
                Change lesson or gym
              </button>
            </div>

            {/* Quick Lesson Switcher right inside Step 2 when coach has multiple lessons */}
            {(() => {
              const coachAllowedLessons = liveServices.filter(
                (s) =>
                  s.coachId === coach.id &&
                  (!eventIdParam ||
                    !eventExcludedCategories.includes(s.category))
              );
              if (coachAllowedLessons.length <= 1) return null;
              return (
                <div className="space-y-1.5 pb-2 border-b border-slate-100">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Lesson Type with {coach.name.split(" ")[0]}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {coachAllowedLessons.map((s) => {
                      const active = s.id === service.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            setServiceId(s.id);
                            setOptionId(s.options[0]?.id || "");
                            setSelectedSlot(null);
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                            active
                              ? "bg-brand-600 text-white border-brand-600"
                              : "bg-slate-50 text-slate-700 border-slate-200 hover:border-brand-300"
                          }`}
                        >
                          {s.title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {((!eventIdParam && availableLocationIds.length > 1) ||
              service.options.length > 1) && (
              <div className="flex flex-wrap gap-2 pb-2 border-b border-slate-100">
                {!eventIdParam &&
                  availableLocationIds.length > 1 &&
                  availableLocationIds.map((locId) => {
                    const loc = liveLocations.find((l) => l.id === locId);
                    if (!loc) return null;
                    return (
                      <button
                        key={loc.id}
                        type="button"
                        onClick={() => {
                          setLocationId(loc.id);
                          setSelectedDate("");
                          setSelectedSlot(null);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                          loc.id === locationId
                            ? "bg-brand-600 text-white border-brand-600"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:border-brand-300"
                        }`}
                      >
                        {loc.shortName}
                      </button>
                    );
                  })}

                {service.options.length > 1 &&
                  service.options.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setOptionId(opt.id);
                        setSelectedSlot(null);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        opt.id === selectedOption.id
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400"
                      }`}
                    >
                      {opt.durationMinutes} min · {formatPrice(opt.priceCents)}
                    </button>
                  ))}
              </div>
            )}

            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-3">
                Available Dates at {selectedLocation?.shortName}
              </p>
              {availabilityError ? (
                <div
                  role="alert"
                  className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900 flex items-center justify-between gap-3"
                >
                  <span>{availabilityError}</span>
                  <button
                    type="button"
                    onClick={() => setAvailRetryTick((t) => t + 1)}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0"
                  >
                    Try Again
                  </button>
                </div>
              ) : upcomingDates.length === 0 && !loadingSlots ? (
                <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-600">
                  No open dates found in the next 3 weeks at this facility. Try
                  selecting another gym location above.
                </div>
              ) : (
                <div className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory gap-2.5 pb-1 -mx-1 px-1 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-4 md:grid-cols-6">
                  {upcomingDates.slice(0, 12).map((d) => {
                    const active = d.date === selectedDate;
                    return (
                      <button
                        key={d.date}
                        type="button"
                        onClick={() => setSelectedDate(d.date)}
                        className={`min-w-[88px] sm:min-w-0 snap-start shrink-0 p-3 rounded-xl border-2 text-center transition-all ${
                          active
                            ? "border-brand-600 bg-brand-50 text-brand-900 shadow-sm"
                            : "border-slate-200 hover:border-brand-300 bg-white text-slate-700"
                        }`}
                      >
                        <span className="block text-[11px] font-semibold uppercase text-slate-500">
                          {d.dayLabel}
                        </span>
                        <span className="block font-display font-bold text-sm mt-0.5">
                          {d.monthDay}
                        </span>
                        <span className="block text-[10px] font-semibold text-emerald-600 mt-1">
                          {d.openCount} open
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-3">
                Select Start Time ({selectedOption.durationMinutes} min session)
              </p>
              {loadingSlots ? (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-11 rounded-xl bg-slate-100 animate-pulse"
                    />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {slots.map((slot) => {
                    const active = selectedSlot?.startTime === slot.startTime;
                    return (
                      <button
                        key={slot.startTime}
                        type="button"
                        disabled={!slot.available}
                        onClick={() => setSelectedSlot(slot)}
                        className={`py-3 px-3 rounded-xl text-sm font-semibold border-2 transition-all ${
                          !slot.available
                            ? "bg-slate-50 border-slate-100 text-slate-500 line-through cursor-not-allowed"
                            : active
                            ? "bg-brand-600 border-brand-600 text-white shadow-sm"
                            : "bg-white border-slate-200 text-slate-800 hover:border-brand-400"
                        }`}
                      >
                        {slot.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Repeat Weekly Selector (1-Tap Recurring Lessons — hidden for Pop-Up Events) */}
            {selectedSlot && !eventIdParam && (
              <div className="rounded-2xl border border-brand-200/90 bg-brand-50/40 p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Repeat className="w-4 h-4 text-brand-600 shrink-0" />
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      Make this a Weekly Recurring Lesson? (Optional)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Lock in the same day &amp; time every week in one tap. Any
                      date the coach is unavailable is automatically skipped.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { weeks: 1 as const, label: "One-Time", sub: "Single lesson" },
                    { weeks: 2 as const, label: "2 Weeks", sub: "Repeat weekly" },
                    { weeks: 4 as const, label: "4 Weeks", sub: "1 month" },
                    { weeks: 8 as const, label: "8 Weeks", sub: "2 months" },
                  ].map((item) => {
                    const active = repeatWeeks === item.weeks;
                    return (
                      <button
                        key={item.weeks}
                        type="button"
                        onClick={() => setRepeatWeeks(item.weeks)}
                        className={`p-2.5 rounded-xl border-2 text-left transition-all ${
                          active
                            ? "border-brand-600 bg-white shadow-xs"
                            : "border-slate-200/90 bg-white/70 hover:border-brand-300"
                        }`}
                      >
                        <span
                          className={`block text-xs font-bold ${
                            active ? "text-brand-700" : "text-slate-800"
                          }`}
                        >
                          {item.label}
                        </span>
                        <span className="block text-[10px] text-slate-500">
                          {item.sub}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {repeatWeeks > 1 && recurringPreviewDates.length > 0 && (
                  <div className="rounded-xl bg-white border border-brand-200/80 px-3 py-2 text-[11px] text-slate-700">
                    <span className="font-bold text-brand-800">
                      Weekly Dates ({selectedSlot.label} ET):{" "}
                    </span>
                    {recurringPreviewDates.join(" · ")}
                    <span className="block text-[10px] text-slate-500 mt-0.5">
                      Each week is booked individually so you or your coach can
                      cancel or reschedule a single date anytime.
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="pt-3 flex items-center justify-between">
              <button
                type="button"
                onClick={() => goToStep(1)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <button
                type="button"
                disabled={!selectedSlot}
                onClick={() => {
                  setErrorMsg(null);
                  goToStep(3);
                }}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-semibold text-sm shadow-sm transition-all active:scale-[0.98]"
              >
                Continue to Confirm
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: ATHLETE DETAILS & DIRECT-TO-COACH CONFIRMATION (NO ONLINE PAYMENT) */}
        {step === 3 && service && coach && selectedOption && selectedPaymentCopy && (
          <form
            id="booking-checkout-form"
            key="step-3"
            onSubmit={handleConfirmSubmit}
            className={`bg-white rounded-2xl border border-slate-200/90 shadow-card p-6 sm:p-8 space-y-7 ${
              stepDirection === "forward"
                ? "animate-step-forward"
                : "animate-step-backward"
            }`}
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display font-bold text-xl text-slate-900">
                  3. Athlete details &amp; confirm slot
                </h2>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold whitespace-nowrap shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  {PAYMENT_POLICY.noParentBookingFeeBadge}
                </span>
              </div>
              <p className="text-sm text-slate-500 mt-1">
                {selectedPaymentCopy.step3Intro}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="booking-athlete-name"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Athlete Full Name *
                </label>
                <input
                  id="booking-athlete-name"
                  type="text"
                  autoComplete="name"
                  required
                  value={athleteName}
                  onChange={(e) => setAthleteName(e.target.value)}
                  placeholder="e.g. Jordan Taylor"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 text-sm placeholder:text-slate-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="booking-athlete-age"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Athlete Age *
                  </label>
                  <input
                    id="booking-athlete-age"
                    type="number"
                    inputMode="numeric"
                    min={4}
                    max={99}
                    required
                    placeholder="Age"
                    value={athleteAge}
                    onChange={(e) => setAthleteAge(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="booking-skill-level"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Skill Level
                  </label>
                  <select
                    id="booking-skill-level"
                    value={athleteLevel}
                    onChange={(e) => setAthleteLevel(e.target.value)}
                    className="appearance-none w-full h-11 px-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 text-sm"
                  >
                    <option>Level 1–2</option>
                    <option>Level 3–4</option>
                    <option>Level 5–6</option>
                    <option>Collegiate Prep</option>
                  </select>
                </div>
              </div>

              {isMinor && (
                <div>
                  <label
                    htmlFor="booking-parent-name"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Parent / Guardian Name *
                  </label>
                  <input
                    id="booking-parent-name"
                    type="text"
                    autoComplete="name"
                    required
                    value={parentName}
                    onChange={(e) => setParentName(e.target.value)}
                    placeholder="e.g. Sarah Taylor"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 text-sm placeholder:text-slate-500"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="booking-contact-email"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Confirmation Email *
                </label>
                <input
                  id="booking-contact-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="parent@example.com"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 text-sm placeholder:text-slate-500"
                />
              </div>

              <div>
                <label
                  htmlFor="booking-contact-phone"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Mobile Phone *
                </label>
                <input
                  id="booking-contact-phone"
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  required
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="(732) 555-0199"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 text-sm placeholder:text-slate-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="booking-notes"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Goals or Skills to Focus On (Optional)
                </label>
                <textarea
                  id="booking-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Working on standing tuck, toss-to-hands, or college tryout video..."
                  className="w-full p-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 text-sm placeholder:text-slate-500"
                />
              </div>
            </div>

            {/* Payment Method Choice */}
            {coachAcceptsOnline ? (
              <div className="space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Choose How You&apos;d Like to Pay
                </p>
                <div
                  role="radiogroup"
                  aria-label="Payment method"
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={paymentChoice === "online"}
                    onClick={() => setPaymentChoice("online")}
                    className={`min-h-[64px] p-3.5 rounded-2xl border text-left transition-all space-y-1.5 ${
                      paymentChoice === "online"
                        ? "border-brand-600 bg-brand-50/70 ring-1 ring-brand-600"
                        : "border-slate-200 bg-white hover:border-brand-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-sm text-slate-900">
                        Pay Online Now
                      </span>
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full whitespace-nowrap">
                        Card / Apple Pay
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-snug">
                      Pay{" "}
                      <strong className="text-slate-900">
                        {formatPrice(balanceDueCents)}
                      </strong>{" "}
                      upfront via secure Stripe checkout.
                    </p>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={paymentChoice === "in_person"}
                    onClick={() => setPaymentChoice("in_person")}
                    className={`min-h-[64px] p-3.5 rounded-2xl border text-left transition-all space-y-1.5 ${
                      paymentChoice === "in_person"
                        ? "border-brand-600 bg-brand-50/70 ring-1 ring-brand-600"
                        : "border-slate-200 bg-white hover:border-brand-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-sm text-slate-900">
                        Pay Coach in Person
                      </span>
                      <span className="text-[10px] font-bold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-full whitespace-nowrap">
                        $0 due now
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-snug">
                      Settle{" "}
                      <strong className="text-slate-900">
                        {formatPrice(balanceDueCents)}
                      </strong>{" "}
                      directly with <strong>{coach.name}</strong> via{" "}
                      <strong>{coach.paymentMethods.join(", ")}</strong>.
                    </p>
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-brand-200/80 bg-brand-50/60 p-5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-display font-bold text-base text-slate-900">
                    <Wallet className="w-5 h-5 text-brand-600" />
                    {`Pay Coach Directly (${formatPrice(balanceDueCents)})`}
                  </div>
                  <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                    $0 due now
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Settle{" "}
                  <strong className="text-slate-900">
                    {formatPrice(balanceDueCents)}
                  </strong>{" "}
                  directly with <strong>{coach.name}</strong> via{" "}
                  <strong>{coach.paymentMethods.join(", ")}</strong>.
                </p>
              </div>
            )}

            <div className="space-y-3">
              {isMinor && (
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={guardianAttested}
                    onChange={(e) => {
                      setGuardianAttested(e.target.checked);
                      if (e.target.checked) setErrorMsg(null);
                    }}
                    className="mt-1 w-4 h-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                  />
                  <span className="text-xs text-slate-600 leading-relaxed">
                    I confirm I am the parent or legal guardian of this minor
                    athlete and authorize participation in private cheer
                    training.
                  </span>
                </label>
              )}

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={waiverAcknowledged}
                  onChange={(e) => {
                    setWaiverAcknowledged(e.target.checked);
                    if (e.target.checked) setErrorMsg(null);
                  }}
                  className="mt-1 w-4 h-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                <span className="text-xs text-slate-600 leading-relaxed">
                  I understand first-time visitors complete{" "}
                  {selectedLocation?.name
                    ? selectedLocation.name.endsWith("s")
                      ? `${selectedLocation.name}'`
                      : `${selectedLocation.name}'s`
                    : "the gym's"}{" "}
                  facility waiver at check-in.
                  {selectedLocation?.waiverUrl && (
                    <>
                      {" "}
                      <a
                        href={selectedLocation.waiverUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-brand-700 underline hover:text-brand-900"
                      >
                        Open Gym Waiver ↗
                      </a>
                    </>
                  )}
                </span>
              </label>

              {/* Required Pre-Checkout Cancellation Policy Disclosure */}
              <label className="flex items-start gap-3 cursor-pointer rounded-xl bg-amber-50/70 border border-amber-200 p-3.5">
                <input
                  type="checkbox"
                  checked={acceptedCancellationPolicy}
                  onChange={(e) => {
                    setAcceptedCancellationPolicy(e.target.checked);
                    if (e.target.checked) setErrorMsg(null);
                  }}
                  className="mt-0.5 w-4 h-4 rounded border-amber-400 text-brand-600 focus:ring-brand-500 shrink-0"
                />
                <span className="text-xs text-slate-800 leading-relaxed font-medium">
                  {CANCELLATION_POLICY.checkoutAcknowledgement}{" "}
                  <a
                    href="/cancellation-policy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold text-brand-700 underline hover:text-brand-900"
                  >
                    Read policy
                  </a>
                </span>
              </label>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700"
              >
                {errorMsg}
              </div>
            )}

            <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => goToStep(2)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Time
              </button>

              <button
                type="submit"
                disabled={submitting || !acceptedCancellationPolicy}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-sm shadow-md transition-all duration-200 active:scale-[0.98]"
              >
                {submitting ? (
                  <>
                    <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                    Confirming Slot...
                  </>
                ) : (
                  <>
                    <CalendarCheck className="w-4 h-4" />
                    {willPayOnline
                      ? `Confirm & Pay ${formatPrice(balanceDueCents)}`
                      : "Confirm Reservation (Pay in Person)"}
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* RIGHT: STICKY BOOKING SUMMARY */}
      <aside className="lg:col-span-4 lg:sticky lg:top-24">
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-6 space-y-5">
          <h3 className="font-display font-bold text-base text-slate-900 border-b border-slate-100 pb-3">
            Reservation Summary
          </h3>

          {!service || !coach || !selectedOption || !selectedPaymentCopy ? (
            <div className="py-4 text-center space-y-2">
              <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
                <Calendar className="w-5 h-5" />
              </div>
              <p className="font-display font-bold text-sm text-slate-900">
                No lesson selected yet
              </p>
              <p className="text-xs text-slate-500 leading-relaxed max-w-[260px] mx-auto">
                Choose a skill, gym, and lesson to see coach details and pricing
                here.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-start gap-3">
                <CoachAvatar coach={coach} size="md" shape="rounded" />
                <div>
                  <p className="font-display font-bold text-slate-900 leading-snug">
                    {service.title}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                    <User className="w-3.5 h-3.5" />
                    with {coach.name}
                  </p>
                </div>
              </div>

              <div className="space-y-3 text-xs text-slate-600 pt-2 border-t border-slate-100">
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-brand-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-slate-900">
                      {selectedLocation?.name}
                    </p>
                    <p className="text-slate-500">{selectedLocation?.address}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <Clock className="w-4 h-4 text-brand-600 shrink-0" />
                  <span className="font-medium text-slate-800">
                    {selectedOption.durationMinutes} min private 1-on-1 session
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <Calendar className="w-4 h-4 text-brand-600 shrink-0" />
                  <span className="font-medium text-slate-800">
                    {selectedDate && selectedSlot
                      ? `${selectedDate} at ${selectedSlot.label} ET${
                          repeatWeeks > 1 ? ` · Repeats weekly (${repeatWeeks} wks)` : ""
                        }`
                      : "Pick your date & time in Step 2"}
                  </span>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">
                    {repeatWeeks > 1
                      ? `Coach Rate (per lesson × ${repeatWeeks})`
                      : "Coach Rate"}
                  </p>
                  <div className="mt-0.5 space-y-0.5">
                    {selectedPaymentCopy.rateSubtextLines.map((line) => (
                      <p
                        key={line}
                        className="text-[11px] leading-snug text-emerald-700 font-semibold"
                      >
                        {line}
                      </p>
                    ))}
                  </div>
                </div>
                <span className="font-display font-extrabold text-2xl text-slate-900 shrink-0 tabular-nums">
                  {formatPrice(balanceDueCents)}
                </span>
              </div>

              <div className="rounded-xl bg-slate-50 p-3.5 flex items-start gap-2.5 text-xs text-slate-600">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{selectedPaymentCopy.summaryMethodText}</span>
              </div>
            </>
          )}
        </div>
      </aside>

      {/* MOBILE STICKY BOTTOM ACTION BAR (sits cleanly above the persistent MobileBottomNav) */}
      {service && coach && selectedOption && selectedPaymentCopy && (
      <div className="lg:hidden fixed bottom-[calc(54px+env(safe-area-inset-bottom))] md:bottom-0 pwa-above-nav inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_18px_rgba(15,23,42,0.08)] px-4 py-2.5">
        <div className="flex items-center justify-between gap-3 max-w-xl mx-auto">
          <div className="min-w-0">
            <p className="font-display font-extrabold text-lg leading-none text-slate-900">
              {formatPrice(balanceDueCents)}{" "}
              <span className="text-[11px] font-semibold text-emerald-600">
                {selectedPaymentCopy.mobilePriceSuffix}
              </span>
            </p>
            <p className="text-[11px] text-slate-500 truncate mt-1">
              {selectedDate && selectedSlot
                ? `${selectedDate} · ${selectedSlot.label} ET`
                : `${selectedOption.durationMinutes} min · ${coach.name.split(" ")[0]}`}
            </p>
          </div>

          {step === 1 && (
            <button
              type="button"
              onClick={() => goToStep(2)}
              className="inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm shadow-sm active:scale-[0.98] transition-transform shrink-0"
            >
              Pick Time
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          {step === 2 && (
            <button
              type="button"
              disabled={!selectedSlot}
              onClick={() => {
                setErrorMsg(null);
                goToStep(3);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:bg-slate-300 text-white font-semibold text-sm shadow-sm active:scale-[0.98] transition-all shrink-0"
            >
              Continue
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          {step === 3 && (
            <button
              type="submit"
              form="booking-checkout-form"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:bg-brand-500 text-white font-bold text-sm shadow-sm active:scale-[0.98] transition-all duration-200 shrink-0"
            >
              {submitting ? (
                <>
                  <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                  Confirming...
                </>
              ) : (
                <>
                  <CalendarCheck className="w-4 h-4" />
                  Confirm Slot
                </>
              )}
            </button>
          )}
        </div>
      </div>
      )}
    </div>
  );
}
