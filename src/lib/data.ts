import { Coach, GymLocation, Service, SkillCategory } from "./types";
import { CANCELLATION_POLICY } from "./policies";
export { formatPrice, getLowestPriceCents } from "./pricing";

export const SKILL_SUBCATEGORIES: Record<SkillCategory, string[]> = {
  Tumbling: [
    "Level 1",
    "Level 2",
    "Level 3",
    "Level 4",
    "Level 5",
    "Level 6",
    "Level 7",
    "Level 8+",
  ],
  "Coed Stunting": [
    "Flyer · Beginner",
    "Flyer · Intermediate",
    "Flyer · Elite",
    "Flyer · Elite+",
    "Base · Beginner",
    "Base · Intermediate",
    "Base · Elite",
    "Base · Elite+",
  ],
  "All-Girl & Group Stunting": [
    "Group Stunt · Beginner",
    "Group Stunt · Intermediate",
    "Group Stunt · Elite",
    "Group Stunt · Elite+",
    "2-Man Stunting",
  ],
  Jumps: ["Technique", "Flexibility", "Power"],
  "Flyer Training": ["Body Positions", "Air Awareness", "Flexibility"],
  Acro: ["Beginner", "Intermediate", "Advanced"],
  "Strength & College Prep": [
    "Conditioning",
    "College Tryout Prep",
    "Recruiting Readiness",
  ],
};

export const SKILL_CATEGORIES: {
  name: SkillCategory;
  tagline: string;
  description: string;
}[] = [
  {
    name: "Tumbling",
    tagline: "Levels 1–8+ · handsprings, tucks, layouts & fulls",
    description:
      "Structured 1-on-1 floor progressions from Level 1 through Level 8+ focused on clean mechanics and safe mastery.",
  },
  {
    name: "Coed Stunting",
    tagline: "Flyer or base · beginner through elite+ & college prep",
    description:
      "Build explosive tosses, clean grip transitions, and rock-solid single-base extensions.",
  },
  {
    name: "All-Girl & Group Stunting",
    tagline: "Group stunt & 2-man · beginner through elite+",
    description:
      "Dial in all-girl stunt groups, 2-man stunting, inversions, full-ups, and competition-ready transitions.",
  },
  {
    name: "Flyer Training",
    tagline: "Body positions, air awareness & active flexibility",
    description:
      "Master heel stretches, bows, scales, scorpions, and confident top-girl air control.",
  },
  {
    name: "Jumps",
    tagline: "Technique, hyper-flexibility & explosive power",
    description:
      "Sharpen toe touches, pikes, hurdlers, and jump-to-tumbling connections.",
  },
  {
    name: "Acro",
    tagline: "Beginner, intermediate & advanced acro skills",
    description:
      "Build balance, flexibility, and fluid acro progressions tailored to cheer and dance athletes.",
  },
  {
    name: "Strength & College Prep",
    tagline: "Conditioning, injury prevention & college tryout prep",
    description:
      "Cheer-specific athletic strength, core stability, and collegiate recruiting readiness.",
  },
];

export const LOCATIONS: GymLocation[] = [
  {
    id: "nj-premier-allstars",
    slug: "nj-premier-allstars",
    name: "NJ Premier Allstars",
    shortName: "NJ Premier (Morganville)",
    address: "1500 Campus Dr, Morganville, NJ 07751",
    city: "Morganville",
    state: "NJ",
    zip: "07751",
    county: "Monmouth County",
    lat: 40.3712,
    lng: -74.2654,
    description:
      "Premier Monmouth County cheer training facility featuring full competition spring floors, tumble track, and dedicated private lesson bays.",
    amenities: [
      "9-Panel Spring Floors",
      "Tumble Track & Rod Floor",
      "Parent Viewing Area",
      "Free On-Site Parking",
    ],
    waiverNote:
      "First-time visitors complete NJ Premier Allstars' quick facility waiver at check-in.",
    googleMapsUrl:
      "https://www.google.com/maps/search/?api=1&query=1500+Campus+Dr+Morganville+NJ+07751",
    coachIds: ["zach-lemunyon", "antonella-rinaldo", "theodore-barr"],
  },
  {
    id: "stingray-allstars-nj",
    slug: "stingray-allstars-nj",
    name: "The Stingray Allstars New Jersey",
    shortName: "Stingray NJ (Southampton)",
    address: "133 Eayrestown Rd Ste A-D, Southampton Township, NJ 08088",
    city: "Southampton Township",
    state: "NJ",
    zip: "08088",
    county: "Burlington County",
    lat: 39.9565,
    lng: -74.7695,
    description:
      "South Jersey's home for elite all-star cheer training, equipped with championship spring floors, high ceilings for coed stunting, and conditioning stations.",
    amenities: [
      "Championship Spring Floors",
      "High-Ceiling Stunt Zone",
      "Strength & Conditioning Area",
      "Easy Route 206 Access",
    ],
    waiverNote:
      "First-time visitors sign Stingray Allstars NJ's gym liability waiver upon arrival.",
    googleMapsUrl:
      "https://www.google.com/maps/search/?api=1&query=133+Eayrestown+Rd+Southampton+Township+NJ+08088",
    coachIds: ["zach-lemunyon"],
  },
  {
    id: "world-cup-freehold",
    slug: "world-cup-freehold",
    name: "World Cup All Stars",
    shortName: "World Cup (Freehold)",
    address: "600 Business Park Dr, Freehold, NJ 07728",
    city: "Freehold",
    state: "NJ",
    zip: "07728",
    county: "Monmouth County",
    lat: 40.2448,
    lng: -74.2943,
    description:
      "Iconic New Jersey cheerleading facility with expansive spring floors, stunting lanes, and athlete strength & conditioning space.",
    amenities: [
      "Competition Spring Floors",
      "Dedicated Stunting Lanes",
      "Athletic Training Equipment",
      "Ample Parking",
    ],
    waiverNote:
      "Athletes new to World Cup complete a standard facility waiver at the front desk.",
    googleMapsUrl:
      "https://www.google.com/maps/search/?api=1&query=World+Cup+All+Stars+Freehold+NJ",
    coachIds: ["theodore-barr"],
  },
];

export const COACHES: Coach[] = [
  {
    id: "zach-lemunyon",
    slug: "zach-lemunyon",
    name: "Zach LeMunyon",
    initials: "ZL",
    plan_tier: "pro",
    pro_override: true,
    role: "Founder & Head Coed / Tumbling Coach",
    city: "Moorestown",
    state: "NJ",
    yearsExperience: 8,
    sinceYear: 2018,
    homeGymId: "stingray-allstars-nj",
    locationIds: ["nj-premier-allstars", "stingray-allstars-nj"],
    accentGradient: "from-brand-600 to-indigo-700",
    photoUrl: "/images/coaches/zach-lemunyon.jpg",
    photoPosition: "object-[50%_18%]",
    headline:
      "Coed stunting, college prep & tumbling progressions built on clean technique.",
    bio: "Coaching since 2018 across New Jersey's top all-star gyms, Zach founded CheerSphere to make booking high-level private cheer training effortless. His sessions emphasize safe progressions, strong fundamentals, and measurable skill breakthroughs for all-star athletes and collegiate hopefuls.",
    specialties: [
      "Coed Stunting",
      "Collegiate Tryout Prep",
      "Running & Standing Tumbling",
      "Safe Spotting Progressions",
    ],
    certifications: [
      "USA Cheer / AACCA",
      "USASF Certified",
      "CPR & First Aid",
      "EduRisk Minors Training",
    ],
    paymentMethods: ["Venmo", "Zelle", "Cash at Lesson"],
    instagram: "@zach_lemun",
    email: "zachjlemunyon@gmail.com",
    rating: 5.0,
    reviewCount: 42,
    leadTimeHours: 8,
    cancellationPolicy: CANCELLATION_POLICY.shortSummary,
    schedule: [
      { dayOfWeek: 1, startHour: 15, endHour: 20, locationId: "stingray-allstars-nj" },
      { dayOfWeek: 2, startHour: 15, endHour: 20, locationId: "nj-premier-allstars" },
      { dayOfWeek: 3, startHour: 15, endHour: 20, locationId: "stingray-allstars-nj" },
      { dayOfWeek: 4, startHour: 15, endHour: 20, locationId: "nj-premier-allstars" },
      { dayOfWeek: 5, startHour: 15, endHour: 19, locationId: "stingray-allstars-nj" },
      { dayOfWeek: 6, startHour: 10, endHour: 16, locationId: "nj-premier-allstars" },
      { dayOfWeek: 0, startHour: 10, endHour: 15, locationId: "stingray-allstars-nj" },
    ],
    reviews: [
      {
        id: "rev-z1",
        authorName: "Danielle M.",
        authorRole: "Cheer Parent · Moorestown, NJ",
        rating: 5,
        text: "Zach broke down my daughter's coed toss-to-hands in a single hour. She walked out more confident than she's been all season.",
        serviceName: "Coed Stunting",
        date: "2 weeks ago",
      },
      {
        id: "rev-z2",
        authorName: "Kaitlyn R.",
        authorRole: "High School Senior · College Prep",
        rating: 5,
        text: "Super structured lessons with clear drills every week. Booking online and seeing exact open times makes scheduling so easy.",
        serviceName: "Coed Stunting",
        date: "1 month ago",
      },
    ],
  },
  {
    id: "antonella-rinaldo",
    slug: "antonella-rinaldo",
    name: "Antonella Rinaldo",
    initials: "AR",
    plan_tier: "pro",
    pro_override: true,
    role: "Coed Stunting & Flyer Flexibility Coach",
    city: "New Brunswick",
    state: "NJ",
    yearsExperience: 10,
    sinceYear: 2016,
    homeGymId: "nj-premier-allstars",
    locationIds: ["nj-premier-allstars"],
    accentGradient: "from-sky-500 to-brand-700",
    photoUrl: "/images/coaches/antonella-rinaldo.jpg",
    photoPosition: "object-[50%_58%]",
    headline:
      "10+ years developing confident coed bases, flyers & elite body positions.",
    bio: "With over a decade in competitive cheerleading, Antonella specializes in technical coed stunting for bases and flyers as well as high-impact flyer flexibility training. Her coaching blends precision body alignment with encouraging, high-rep drills that translate straight to the competition mat.",
    specialties: [
      "Coed Stunting for Bases",
      "Flyer Body Positions",
      "Active Flexibility",
      "Collegiate Prep",
    ],
    certifications: [
      "USASF Certified",
      "USA Cheer Safety",
      "CPR & First Aid",
    ],
    paymentMethods: ["Venmo", "Zelle", "Cash at Lesson"],
    instagram: "@antonellarinaldo_",
    email: "antonella.rinaldo27@gmail.com",
    rating: 4.9,
    reviewCount: 31,
    leadTimeHours: 12,
    cancellationPolicy: CANCELLATION_POLICY.shortSummary,
    schedule: [
      { dayOfWeek: 1, startHour: 16, endHour: 20, locationId: "nj-premier-allstars" },
      { dayOfWeek: 3, startHour: 16, endHour: 20, locationId: "nj-premier-allstars" },
      { dayOfWeek: 4, startHour: 16, endHour: 20, locationId: "nj-premier-allstars" },
      { dayOfWeek: 6, startHour: 11, endHour: 16, locationId: "nj-premier-allstars" },
      { dayOfWeek: 0, startHour: 11, endHour: 15, locationId: "nj-premier-allstars" },
    ],
    reviews: [
      {
        id: "rev-a1",
        authorName: "Melissa T.",
        authorRole: "All-Star Parent · Marlboro, NJ",
        rating: 5,
        text: "Antonella's flyer flexibility sessions transformed my daughter's bow and arrow and scorpion stability in just four lessons.",
        serviceName: "Flyer Flexibility & Body Positions",
        date: "3 weeks ago",
      },
      {
        id: "rev-a2",
        authorName: "Marcus D.",
        authorRole: "Collegiate Base",
        rating: 5,
        text: "Best detail-oriented base coaching in NJ. Fixed my dip timing and footwork immediately.",
        serviceName: "Coed Stunting",
        date: "1 month ago",
      },
    ],
  },
  {
    id: "theodore-barr",
    slug: "theodore-barr",
    name: "Theodore Barr",
    initials: "TB",
    plan_tier: "pro",
    pro_override: true,
    role: "Coed Flying & Athletic Performance Coach",
    city: "Freehold",
    state: "NJ",
    yearsExperience: 10,
    sinceYear: 2016,
    homeGymId: "world-cup-freehold",
    locationIds: ["world-cup-freehold", "nj-premier-allstars"],
    accentGradient: "from-slate-700 to-brand-800",
    photoUrl: "/images/coaches/theodore-barr.jpg",
    photoPosition: "object-[50%_28%]",
    headline:
      "Single-base coed flying, college tryout prep & cheer-specific strength training.",
    bio: "A 10-year All-Star veteran out of World Cup in Freehold, Theodore helps flyers master single-base coed stunting and prepares athletes for college tryouts. He also builds customized strength and conditioning programs so athletes jump higher, stunt stronger, and stay injury-free all season.",
    specialties: [
      "Single-Base Coed Flying",
      "College Tryout Prep",
      "Strength & Conditioning",
      "Tumbling Power",
    ],
    certifications: [
      "USASF Certified",
      "USA Cheer",
      "CPR & AED Certified",
    ],
    paymentMethods: ["Venmo", "Zelle", "Cash at Lesson"],
    email: "teddybarr7@gmail.com",
    rating: 5.0,
    reviewCount: 27,
    leadTimeHours: 12,
    cancellationPolicy: CANCELLATION_POLICY.shortSummary,
    schedule: [
      { dayOfWeek: 2, startHour: 16, endHour: 20, locationId: "world-cup-freehold" },
      { dayOfWeek: 3, startHour: 16, endHour: 20, locationId: "nj-premier-allstars" },
      { dayOfWeek: 5, startHour: 16, endHour: 20, locationId: "world-cup-freehold" },
      { dayOfWeek: 6, startHour: 10, endHour: 15, locationId: "world-cup-freehold" },
      { dayOfWeek: 0, startHour: 11, endHour: 16, locationId: "nj-premier-allstars" },
    ],
    reviews: [
      {
        id: "rev-t1",
        authorName: "Lauren S.",
        authorRole: "Flyer · Freehold, NJ",
        rating: 5,
        text: "Teddy got me college-tryout ready in one spring. His single-base timing cues and strength drills made a massive difference.",
        serviceName: "Coed Flying & College Tryout Prep",
        date: "2 weeks ago",
      },
    ],
  },
];

export const SERVICES: Service[] = [
  {
    id: "coed-stunting-zach",
    slug: "coed-stunting-zach",
    coachId: "zach-lemunyon",
    title: "Coed Stunting",
    category: "Coed Stunting",
    shortDescription:
      "Learn coed flying fundamentals, toss technique, and elite progressions for collegiate cheerleading.",
    description:
      "Learn coed flying fundamentals, toss technique, and elite progressions for collegiate cheerleading.",
    highlights: [
      "Coed Stunting",
      "Direct-to-coach payment (Venmo, Zelle, or Cash)",
      "1-on-1 personalized drills and progression plan",
    ],
    level: "All Levels",
    ageRange: "Ages 6–22",
    locationIds: ["nj-premier-allstars", "stingray-allstars-nj"],
    popular: true,
    options: [
      {
        id: "coed-stunting-zach_opt1",
        durationMinutes: 60,
        priceCents: 13500,
        label: "60-Minute Private",
        popular: true,
      },
      {
        id: "coed-stunting-zach_opt2",
        durationMinutes: 90,
        priceCents: 17000,
        label: "90-Minute Extended",
      },
    ],
  },
  {
    id: "tumbling-zach",
    slug: "tumbling-zach",
    coachId: "zach-lemunyon",
    title: "Private Tumbling",
    category: "Tumbling",
    shortDescription:
      "Targeted 1-on-1 tumbling progressions from back handsprings and tucks to layouts and fulls.",
    description:
      "Focused private tumbling on full competition spring floors. Whether your athlete is unlocking their first standing back handspring, cleaning up running passes, or pushing toward layouts and fulls, every minute is structured around clean mechanics and safe drills.",
    highlights: [
      "Standing & running pass mechanics",
      "Targeted drill stations for power & block",
      "Confidence-building progressions with hands-on spotting",
      "Full 9-panel spring floor at Stingray Allstars NJ",
    ],
    level: "All Levels",
    ageRange: "Ages 7+",
    locationIds: ["stingray-allstars-nj"],
    options: [
      {
        id: "zach-tumble-45",
        durationMinutes: 45,
        priceCents: 9000,
        label: "45 min Private",
        popular: true,
      },
      {
        id: "zach-tumble-60",
        durationMinutes: 60,
        priceCents: 11500,
        label: "60 min Private",
      },
    ],
  },
  {
    id: "coed-stunting-antonella",
    slug: "coed-stunting-antonella",
    coachId: "antonella-rinaldo",
    title: "Coed Stunting (Bases)",
    category: "Coed Stunting",
    shortDescription:
      "Private coed stunting tailored for bases developing skills for collegiate cheerleading.",
    description:
      "Private coed stunting tailored for bases developing skills for collegiate cheerleading.",
    highlights: [
      "Coed Stunting",
      "Direct-to-coach payment (Venmo, Zelle, or Cash)",
      "1-on-1 personalized drills and progression plan",
    ],
    level: "All Levels",
    ageRange: "Ages 6–22",
    locationIds: ["nj-premier-allstars"],
    popular: true,
    options: [
      {
        id: "coed-stunting-antonella_opt1",
        durationMinutes: 60,
        priceCents: 10000,
        label: "60-Minute Private",
        popular: true,
      },
    ],
  },
  {
    id: "flyer-flexibility-antonella",
    slug: "flyer-flexibility-antonella",
    coachId: "antonella-rinaldo",
    title: "Flyer Training",
    category: "Flyer Training",
    shortDescription:
      "Work on conditioning, training to build muscle, increasing body control, and stretching body positions.",
    description:
      "Work on conditioning, training to build muscle, increasing body control, and stretching body positions.",
    highlights: [
      "Flyer Training",
      "Direct-to-coach payment (Venmo, Zelle, or Cash)",
      "1-on-1 personalized drills and progression plan",
    ],
    level: "All Levels",
    ageRange: "Ages 6–22",
    locationIds: ["nj-premier-allstars"],
    options: [
      {
        id: "flyer-flexibility-antonella_opt1",
        durationMinutes: 30,
        priceCents: 5000,
        label: "30-Minute Private",
        popular: true,
      },
    ],
  },
  {
    id: "svc_theodore-barr_coed-stunting_6sju",
    slug: "svc_theodore-barr_coed-stunting_6sju",
    coachId: "theodore-barr",
    title: "Coed Stunting",
    category: "Coed Stunting",
    shortDescription:
      "1-on-1 coed stunting training (All Levels) with Theodore Barr.",
    description:
      "Customized coed stunting private lesson tailored to your athlete's current skill progression.",
    highlights: [
      "Coed Stunting",
      "Direct-to-coach payment (Venmo, Zelle, or Cash)",
      "1-on-1 personalized drills and progression plan",
    ],
    level: "All Levels",
    ageRange: "Ages 6–22",
    locationIds: ["world-cup-freehold", "nj-premier-allstars"],
    popular: true,
    options: [
      {
        id: "svc_theodore-barr_coed-stunting_6sju_opt1",
        durationMinutes: 60,
        priceCents: 13700,
        label: "60-Minute Private",
        popular: true,
      },
    ],
  },
  {
    id: "strength-conditioning-theodore",
    slug: "strength-conditioning-theodore",
    coachId: "theodore-barr",
    title: "Cheer Strength & Conditioning",
    category: "Strength & College Prep",
    shortDescription:
      "Cheer-specific power, jump explosiveness, core stability, and injury-prevention programming.",
    description:
      "Athletic performance training engineered specifically for cheerleaders. Improve jump height, tumbling snap, overhead stunting stability, and durability across long competition seasons with a custom take-home plan.",
    highlights: [
      "Explosive jump & plyometric power work",
      "Shoulder, ankle & core stability for stunting",
      "Custom weekly workout plan included",
      "Ideal for flyers, bases & tumblers",
    ],
    level: "All Levels",
    ageRange: "Ages 10+",
    locationIds: ["world-cup-freehold", "nj-premier-allstars"],
    options: [
      {
        id: "theodore-strength-60",
        durationMinutes: 60,
        priceCents: 8000,
        label: "60 min Session",
        popular: true,
      },
    ],
  },
];

// Preserved legacy service records for historical booking reference (do not delete)
export const LEGACY_SERVICES: Service[] = [
  {
    id: "coed-flying-theodore",
    slug: "coed-flying-theodore",
    coachId: "theodore-barr",
    title: "Coed Flying & College Tryout Prep",
    category: "Coed Stunting",
    shortDescription:
      "Single-base coed flying sessions focused on timing, elite extensions, and college tryout readiness.",
    description:
      "High-rep single-base coed flying lessons built for flyers learning coed technique or preparing for collegiate tryouts. Focus on clean flicks, tight hollow body positions, walk-ins, and confident elite skills.",
    highlights: [
      "Single-base flying technique & flick timing",
      "Walk-in hands, extensions, libs & rewinds",
      "College tryout rubric feedback & strategy",
      "Available at World Cup Freehold & NJ Premier",
    ],
    level: "Collegiate Prep",
    ageRange: "Ages 12+",
    locationIds: ["world-cup-freehold", "nj-premier-allstars"],
    popular: true,
    options: [
      {
        id: "theodore-coed-60",
        durationMinutes: 60,
        priceCents: 11000,
        label: "60 min Private",
        popular: true,
      },
      {
        id: "theodore-coed-90",
        durationMinutes: 90,
        priceCents: 15000,
        label: "90 min Extended",
      },
    ],
  },
];

export const LEGACY_SERVICE_ALIASES: Record<string, string> = {
  "coed-flying-theodore": "svc_theodore-barr_coed-stunting_6sju",
};

export function resolveServiceAliasId(idOrSlug: string): string {
  return LEGACY_SERVICE_ALIASES[idOrSlug] || idOrSlug;
}

export function getCoachById(id: string): Coach | undefined {
  return COACHES.find((c) => c.id === id || c.slug === id);
}

export function getLocationById(id: string): GymLocation | undefined {
  return LOCATIONS.find((l) => l.id === id || l.slug === id);
}

export function getServiceById(id: string): Service | undefined {
  const direct = SERVICES.find((s) => s.id === id || s.slug === id);
  if (direct) return direct;
  const aliased = resolveServiceAliasId(id);
  if (aliased !== id) {
    return SERVICES.find((s) => s.id === aliased || s.slug === aliased);
  }
  return undefined;
}

export function getServicesByCoach(coachId: string): Service[] {
  return SERVICES.filter((s) => s.coachId === coachId);
}
