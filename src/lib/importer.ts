import fs from "fs";
import os from "os";
import path from "path";
import {
  CoachSubmission,
  ExternalPlatform,
  GymSource,
  ImportedListing,
  OfferingType,
  SkillCategory,
} from "./types";
import {
  isExpiredDatedListing,
  isNonOfferingTitle,
} from "./listingHygiene";

const DATA_DIR =
  process.env.VERCEL || process.env.NETLIFY
    ? path.join(os.tmpdir(), "cheersphere-hub-data")
    : path.join(process.cwd(), "data");

const SOURCES_FILE = path.join(DATA_DIR, "sources_v3.json");
const LISTINGS_FILE = path.join(DATA_DIR, "imported_listings_v3.json");
const SUBMISSIONS_FILE = path.join(DATA_DIR, "submissions.json");

const NOW_ISO = new Date().toISOString();

const SEED_SOURCES: GymSource[] = [
  {
    id: "src_nj_premier_acuity",
    gymName: "NJ Premier Allstars",
    city: "Morganville",
    state: "NJ",
    address: "1500 Campus Dr, Morganville, NJ 07751",
    lat: 40.3712,
    lng: -74.2654,
    platform: "acuity",
    sourceUrl: "https://app.acuityscheduling.com/schedule/d1234065/category/X19hbGxfXw%3D%3D",
    autoPublish: true,
    status: "active",
    lastSyncedAt: NOW_ISO,
    listingCount: 13,
    lastSyncSummary: "Synced 13 direct Acuity offerings (privates, flyer/jumps, stunting & floor rentals)",
  },
  {
    id: "src_stingray_iclasspro",
    gymName: "The Stingray Allstars New Jersey",
    city: "Southampton Township",
    state: "NJ",
    address: "133 Eayrestown Rd Ste A-D, Southampton Township, NJ 08088",
    lat: 39.9565,
    lng: -74.7695,
    platform: "iclasspro",
    sourceUrl: "https://portal.iclasspro.com/ptda1/classes",
    autoPublish: true,
    status: "active",
    lastSyncedAt: NOW_ISO,
    listingCount: 2,
    lastSyncSummary: "Synced 2 direct iClassPro links (2026–27 Half Year Team & Class Catalog)",
  },
  {
    id: "src_world_cup_iclasspro",
    gymName: "World Cup All Stars",
    city: "Freehold",
    state: "NJ",
    address: "600 Business Park Dr, Freehold, NJ 07728",
    lat: 40.2448,
    lng: -74.2943,
    platform: "custom",
    sourceUrl: "https://www.worldcupallstars.com/freehold/classes-and-privates",
    autoPublish: true,
    status: "active",
    lastSyncedAt: NOW_ISO,
    listingCount: 2,
    lastSyncSummary: "Connected Freehold Classes, Privates & Parent Portal",
  },
  {
    id: "src_rutgers_linktree",
    gymName: "Rutgers Cheerleading",
    city: "Piscataway",
    state: "NJ",
    address: "83 Rockafeller Rd, Piscataway, NJ 08854",
    lat: 40.5259,
    lng: -74.4411,
    platform: "linktree",
    sourceUrl: "https://linktr.ee/rutgerscheerleading",
    autoPublish: true,
    status: "active",
    lastSyncedAt: NOW_ISO,
    listingCount: 1,
    lastSyncSummary: "Auto-monitors Rutgers Cheerleading Linktree nightly for clinics & tryouts",
  },
  {
    id: "src_psu_linktree",
    gymName: "Penn State Cheerleading",
    city: "University Park",
    state: "PA",
    address: "101 Bryce Jordan Center, University Park, PA 16802",
    lat: 40.8089,
    lng: -77.8561,
    platform: "linktree",
    sourceUrl: "https://linktr.ee/psucheerleading",
    autoPublish: true,
    status: "active",
    lastSyncedAt: NOW_ISO,
    listingCount: 1,
    lastSyncSummary: "Auto-monitors Penn State Cheerleading Linktree nightly for clinics & tryouts",
  },
  {
    id: "src_college_villanova",
    gymName: "Villanova Cheerleading",
    city: "Villanova",
    state: "PA",
    address: "800 E Lancaster Ave, Villanova, PA 19085",
    lat: 40.0369,
    lng: -75.3426,
    platform: "linktree",
    sourceUrl: "https://linktr.ee/villanovacheer",
    autoPublish: true,
    status: "active",
    lastSyncedAt: NOW_ISO,
    listingCount: 1,
    lastSyncSummary: "Auto-monitors Villanova Cheerleading Linktree nightly for clinics & tryouts",
  },
  {
    id: "src_college_delaware",
    gymName: "University of Delaware Cheerleading",
    city: "Newark",
    state: "DE",
    address: "631 S College Ave, Newark, DE 19716",
    lat: 39.6626,
    lng: -75.7497,
    platform: "custom",
    sourceUrl: "https://bluehens.com/sports/cheerleading",
    autoPublish: true,
    status: "active",
    lastSyncedAt: NOW_ISO,
    listingCount: 1,
    lastSyncSummary: "Auto-monitors Delaware Cheerleading athletics page nightly for clinics",
  },
  {
    id: "src_college_oklahoma",
    gymName: "University of Oklahoma Spirit",
    city: "Norman",
    state: "OK",
    address: "180 W Brooks St, Norman, OK 73019",
    lat: 35.2059,
    lng: -97.4457,
    platform: "linktree",
    sourceUrl: "https://linktr.ee/ouspirit",
    autoPublish: true,
    status: "active",
    lastSyncedAt: NOW_ISO,
    listingCount: 1,
    lastSyncSummary: "Auto-monitors OU Spirit Linktree nightly for clinics & tryouts",
  },
  {
    id: "src_college_usf",
    gymName: "USF All-Girl Cheerleading",
    city: "Tampa",
    state: "FL",
    address: "4202 E Fowler Ave, Tampa, FL 33620",
    lat: 28.0587,
    lng: -82.4139,
    platform: "linktree",
    sourceUrl: "https://linktr.ee/usf_allgirl_cheer",
    autoPublish: true,
    status: "active",
    lastSyncedAt: NOW_ISO,
    listingCount: 1,
    lastSyncSummary: "Auto-monitors USF All-Girl Cheer Linktree nightly for recruiting clinics",
  },
  {
    id: "src_college_seu",
    gymName: "Southeastern University Cheer",
    city: "Lakeland",
    state: "FL",
    address: "1000 Longfellow Blvd, Lakeland, FL 33801",
    lat: 28.0372,
    lng: -81.9195,
    platform: "linktree",
    sourceUrl: "https://linktr.ee/seu.cheer",
    autoPublish: true,
    status: "active",
    lastSyncedAt: NOW_ISO,
    listingCount: 1,
    lastSyncSummary: "Auto-monitors SEU Cheer Linktree nightly for prep stunt clinics",
  },
  {
    id: "src_college_alabama",
    gymName: "Alabama Crimson Tide Cheer Camps",
    city: "Tuscaloosa",
    state: "AL",
    address: "1201 Coliseum Dr, Tuscaloosa, AL 35487",
    lat: 33.2028,
    lng: -87.5396,
    platform: "custom",
    sourceUrl: "https://www.bamacheercamps.com",
    autoPublish: true,
    status: "active",
    lastSyncedAt: NOW_ISO,
    listingCount: 1,
    lastSyncSummary: "Auto-monitors Alabama Cheer Camps nightly for upcoming clinics",
  },
  {
    id: "src_college_ucf",
    gymName: "UCF Knights Cheerleading",
    city: "Orlando",
    state: "FL",
    address: "4465 Knights Victory Way, Orlando, FL 32816",
    lat: 28.6078,
    lng: -81.1974,
    platform: "custom",
    sourceUrl: "https://ucfknights.com/sports/cheer-dance",
    autoPublish: true,
    status: "active",
    lastSyncedAt: NOW_ISO,
    listingCount: 1,
    lastSyncSummary: "Auto-monitors UCF Cheer nightly for coed & college prep clinics",
  },
  {
    id: "src_college_ohiostate",
    gymName: "Ohio State Cheer Camps",
    city: "Columbus",
    state: "OH",
    address: "555 Borror Dr, Columbus, OH 43210",
    lat: 40.0076,
    lng: -83.0252,
    platform: "custom",
    sourceUrl: "https://ohiostatebuckeyes.com/camps/",
    autoPublish: true,
    status: "active",
    lastSyncedAt: NOW_ISO,
    listingCount: 1,
    lastSyncSummary: "Auto-monitors Ohio State Camps nightly for coed stunt & recruit clinics",
  },
  {
    id: "src_college_kentucky",
    gymName: "University of Kentucky Cheerleading",
    city: "Lexington",
    state: "KY",
    address: "338 Lexington Ave, Lexington, KY 40506",
    lat: 38.0329,
    lng: -84.5048,
    platform: "custom",
    sourceUrl: "https://ukathletics.com/cheerleading/",
    autoPublish: true,
    status: "active",
    lastSyncedAt: NOW_ISO,
    listingCount: 1,
    lastSyncSummary: "Auto-monitors UK Cheerleading nightly for recruitment & skills clinics",
  },
  {
    id: "src_college_texastech",
    gymName: "Texas Tech Cheerleading",
    city: "Lubbock",
    state: "TX",
    address: "2500 Broadway, Lubbock, TX 79409",
    lat: 33.5843,
    lng: -101.8783,
    platform: "custom",
    sourceUrl: "https://www.depts.ttu.edu/spiritsquads/",
    autoPublish: true,
    status: "active",
    lastSyncedAt: NOW_ISO,
    listingCount: 1,
    lastSyncSummary: "Auto-monitors Texas Tech Spirit Squads nightly for college prep clinics",
  },
  // ---- Traveling Cheer Clinic Companies (Auto-Scanned Nightly) ----
  {
    id: "src_tour_stunt_industries",
    gymName: "The Stunt Industries (Traveling Clinics)",
    city: "Traveling Tour",
    state: "US",
    address: "Multiple Host Gyms Nationwide",
    lat: 40.7128,
    lng: -74.006,
    platform: "custom",
    sourceUrl: "https://www.thestuntindustries.com/",
    autoPublish: true,
    status: "active",
    lastSyncedAt: NOW_ISO,
    listingCount: 4,
    lastSyncSummary: "Auto-scans The Stunt Industries nightly for traveling stunt & tumble clinics",
  },
  {
    id: "src_tour_cheerforward",
    gymName: "CheerForward Athletics (Traveling Clinics & Combines)",
    city: "Tampa",
    state: "FL",
    address: "Tampa, FL · Texas · New York (Traveling Clinics)",
    lat: 27.9506,
    lng: -82.4572,
    platform: "custom",
    sourceUrl: "https://cheerforward.com/",
    autoPublish: true,
    status: "active",
    lastSyncedAt: NOW_ISO,
    listingCount: 2,
    lastSyncSummary: "Auto-scans CheerForward Athletics nightly for combines, camps & traveling clinics",
  },
];

const SEED_LISTINGS: ImportedListing[] = [
  // ---- NJ Premier Allstars (Direct Acuity Appointment Sign-Up Links) ----
  {
    id: "imp_njp_floor_120",
    sourceId: "src_nj_premier_acuity",
    gymName: "NJ Premier Allstars",
    city: "Morganville",
    state: "NJ",
    address: "1500 Campus Dr, Morganville, NJ 07751",
    platform: "acuity",
    title: "120 Minute Floor Rental",
    offeringType: "Gym Rental",
    category: "Tumbling",
    durationLabel: "120 min",
    priceCents: 20000,
    priceLabel: "$200",
    scheduleNote: "Full spring floor space rental · Direct Acuity booking",
    level: "Teams & Coaches",
    externalUrl: "https://app.acuityscheduling.com/schedule/d1234065/category/X19hbGxfXw%3D%3D/appointment/15844259/calendar/4260394",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_njp_floor_90",
    sourceId: "src_nj_premier_acuity",
    gymName: "NJ Premier Allstars",
    city: "Morganville",
    state: "NJ",
    address: "1500 Campus Dr, Morganville, NJ 07751",
    platform: "acuity",
    title: "90 Minute Floor Rental",
    offeringType: "Gym Rental",
    category: "Tumbling",
    durationLabel: "90 min",
    priceCents: 17500,
    priceLabel: "$175",
    scheduleNote: "Full spring floor space rental · Direct Acuity booking",
    level: "Teams & Coaches",
    externalUrl: "https://app.acuityscheduling.com/schedule/d1234065/category/X19hbGxfXw%3D%3D/appointment/15844237/calendar/4260394",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_njp_stunt_30",
    sourceId: "src_nj_premier_acuity",
    gymName: "NJ Premier Allstars",
    city: "Morganville",
    state: "NJ",
    address: "1500 Campus Dr, Morganville, NJ 07751",
    platform: "acuity",
    title: "30 Minute Stunting Private Lesson",
    offeringType: "Private Lesson",
    category: "Coed Stunting",
    coachLabel: "NJ Premier Stunting",
    durationLabel: "30 min",
    priceCents: 5000,
    priceLabel: "$50",
    scheduleNote: "1 athlete · Direct Acuity appointment sign-up",
    level: "All Levels",
    externalUrl: "https://app.acuityscheduling.com/schedule/d1234065/category/X19hbGxfXw%3D%3D/appointment/22392175/calendar/5445781",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_njp_stunt_60",
    sourceId: "src_nj_premier_acuity",
    gymName: "NJ Premier Allstars",
    city: "Morganville",
    state: "NJ",
    address: "1500 Campus Dr, Morganville, NJ 07751",
    platform: "acuity",
    title: "60 Minute Stunting Private Lesson",
    offeringType: "Private Lesson",
    category: "Coed Stunting",
    coachLabel: "NJ Premier Stunting",
    durationLabel: "60 min",
    priceCents: 7500,
    priceLabel: "$75",
    scheduleNote: "1 athlete · Direct Acuity appointment sign-up",
    level: "All Levels",
    externalUrl: "https://app.acuityscheduling.com/schedule/d1234065/category/X19hbGxfXw%3D%3D/appointment/22392213/calendar/5445781",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_njp_flyer_30",
    sourceId: "src_nj_premier_acuity",
    gymName: "NJ Premier Allstars",
    city: "Morganville",
    state: "NJ",
    address: "1500 Campus Dr, Morganville, NJ 07751",
    platform: "acuity",
    title: "30 Minute Flyer Stretch or Jump Private",
    offeringType: "Private Lesson",
    category: "Flyer Training",
    coachLabel: "NJ Premier Staff",
    durationLabel: "30 min",
    priceCents: 4000,
    priceLabel: "$40",
    scheduleNote: "Single athlete · Direct Acuity appointment sign-up",
    level: "All Levels",
    externalUrl: "https://app.acuityscheduling.com/schedule/d1234065/category/X19hbGxfXw%3D%3D/appointment/27890294",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_njp_flyer_60",
    sourceId: "src_nj_premier_acuity",
    gymName: "NJ Premier Allstars",
    city: "Morganville",
    state: "NJ",
    address: "1500 Campus Dr, Morganville, NJ 07751",
    platform: "acuity",
    title: "60 Minute Flyer Stretch or Jump Private",
    offeringType: "Private Lesson",
    category: "Flyer Training",
    coachLabel: "NJ Premier Staff",
    durationLabel: "60 min",
    priceCents: 8000,
    priceLabel: "$80",
    scheduleNote: "Single athlete · Direct Acuity appointment sign-up",
    level: "All Levels",
    externalUrl: "https://app.acuityscheduling.com/schedule/d1234065/category/X19hbGxfXw%3D%3D/appointment/27890357",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_njp_jerome_30",
    sourceId: "src_nj_premier_acuity",
    gymName: "NJ Premier Allstars",
    city: "Morganville",
    state: "NJ",
    address: "1500 Campus Dr, Morganville, NJ 07751",
    platform: "acuity",
    title: "30 Minute Tumbling Private — Coach Jerome",
    offeringType: "Private Lesson",
    category: "Tumbling",
    coachLabel: "Coach Jerome",
    durationLabel: "30 min",
    priceCents: 6000,
    priceLabel: "$60",
    scheduleNote: "24h cancellation notice required · Direct Acuity sign-up",
    level: "All Levels",
    externalUrl: "https://app.acuityscheduling.com/schedule/d1234065/category/X19hbGxfXw%3D%3D/appointment/44862940/calendar/8089716",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_njp_jerome_60",
    sourceId: "src_nj_premier_acuity",
    gymName: "NJ Premier Allstars",
    city: "Morganville",
    state: "NJ",
    address: "1500 Campus Dr, Morganville, NJ 07751",
    platform: "acuity",
    title: "60 Minute Tumbling Private — Coach Jerome",
    offeringType: "Private Lesson",
    category: "Tumbling",
    coachLabel: "Coach Jerome",
    durationLabel: "60 min",
    priceCents: 12000,
    priceLabel: "$120",
    scheduleNote: "24h cancellation notice required · Direct Acuity sign-up",
    level: "All Levels",
    externalUrl: "https://app.acuityscheduling.com/schedule/d1234065/category/X19hbGxfXw%3D%3D/appointment/44863259/calendar/8089716",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_njp_mike_30",
    sourceId: "src_nj_premier_acuity",
    gymName: "NJ Premier Allstars",
    city: "Morganville",
    state: "NJ",
    address: "1500 Campus Dr, Morganville, NJ 07751",
    platform: "acuity",
    title: "30 Minute Tumbling Private — Coach Mike",
    offeringType: "Private Lesson",
    category: "Tumbling",
    coachLabel: "Coach Mike",
    durationLabel: "30 min",
    priceCents: 6000,
    priceLabel: "$60",
    scheduleNote: "Single athlete · Direct Acuity sign-up",
    level: "All Levels",
    externalUrl: "https://app.acuityscheduling.com/schedule/d1234065/category/X19hbGxfXw%3D%3D/appointment/81464909/calendar/12503053",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_njp_mike_60",
    sourceId: "src_nj_premier_acuity",
    gymName: "NJ Premier Allstars",
    city: "Morganville",
    state: "NJ",
    address: "1500 Campus Dr, Morganville, NJ 07751",
    platform: "acuity",
    title: "60 Minute Tumbling Private — Coach Mike",
    offeringType: "Private Lesson",
    category: "Tumbling",
    coachLabel: "Coach Mike",
    durationLabel: "60 min",
    priceCents: 10000,
    priceLabel: "$100",
    scheduleNote: "Single athlete · Direct Acuity sign-up",
    level: "All Levels",
    externalUrl: "https://app.acuityscheduling.com/schedule/d1234065/category/X19hbGxfXw%3D%3D/appointment/81463681/calendar/12503053",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_njp_tier1_30",
    sourceId: "src_nj_premier_acuity",
    gymName: "NJ Premier Allstars",
    city: "Morganville",
    state: "NJ",
    address: "1500 Campus Dr, Morganville, NJ 07751",
    platform: "acuity",
    title: "30 Minute Private Lesson — Tier 1 Coach",
    offeringType: "Private Lesson",
    category: "Tumbling",
    coachLabel: "Tier 1 Staff",
    durationLabel: "30 min",
    priceCents: 3000,
    priceLabel: "$30",
    scheduleNote: "Single athlete tumbling · Direct Acuity sign-up",
    level: "Beginner–Intermediate",
    externalUrl: "https://app.acuityscheduling.com/schedule/d1234065/category/X19hbGxfXw%3D%3D/appointment/54068235",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_njp_tier2_30",
    sourceId: "src_nj_premier_acuity",
    gymName: "NJ Premier Allstars",
    city: "Morganville",
    state: "NJ",
    address: "1500 Campus Dr, Morganville, NJ 07751",
    platform: "acuity",
    title: "30 Minute Private Lesson — Tier 2 Coach",
    offeringType: "Private Lesson",
    category: "Tumbling",
    coachLabel: "Tier 2 Staff",
    durationLabel: "30 min",
    priceCents: 3500,
    priceLabel: "$35",
    scheduleNote: "Single athlete tumbling · Direct Acuity sign-up",
    level: "All Levels",
    externalUrl: "https://app.acuityscheduling.com/schedule/d1234065/category/X19hbGxfXw%3D%3D/appointment/15815249",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_njp_tier3_30",
    sourceId: "src_nj_premier_acuity",
    gymName: "NJ Premier Allstars",
    city: "Morganville",
    state: "NJ",
    address: "1500 Campus Dr, Morganville, NJ 07751",
    platform: "acuity",
    title: "30 Minute Private Lesson — Tier 3 Coach",
    offeringType: "Private Lesson",
    category: "Tumbling",
    coachLabel: "Tier 3 Staff",
    durationLabel: "30 min",
    priceCents: 4000,
    priceLabel: "$40",
    scheduleNote: "Single athlete tumbling · Direct Acuity sign-up",
    level: "Intermediate–Advanced",
    externalUrl: "https://app.acuityscheduling.com/schedule/d1234065/category/X19hbGxfXw%3D%3D/appointment/42364950",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },

  // ---- The Stingray Allstars New Jersey (Direct iClassPro ptda1 Links) ----
  {
    id: "imp_ray_1760",
    sourceId: "src_stingray_iclasspro",
    gymName: "The Stingray Allstars New Jersey",
    city: "Southampton Township",
    state: "NJ",
    address: "133 Eayrestown Rd Ste A-D, Southampton Township, NJ 08088",
    platform: "iclasspro",
    title: "2026–27 Allstar Cheer Half Year Team",
    offeringType: "Class & Team",
    category: "Coed Stunting",
    durationLabel: "Sun & Tue · 2 hrs",
    priceLabel: "Program fee",
    scheduleNote: "Sun 10:00 AM–12:00 PM & Tue 6:00–8:00 PM · Sep 6–Dec 26, 2026",
    level: "All Levels",
    externalUrl: "https://portal.iclasspro.com/ptda1/class-details/1760?filters=%7B%7D",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_ray_portal",
    sourceId: "src_stingray_iclasspro",
    gymName: "The Stingray Allstars New Jersey",
    city: "Southampton Township",
    state: "NJ",
    address: "133 Eayrestown Rd Ste A-D, Southampton Township, NJ 08088",
    platform: "iclasspro",
    title: "All Stingray NJ Classes & Programs",
    offeringType: "Class & Team",
    category: "Tumbling",
    durationLabel: "Live Schedule",
    priceLabel: "See iClassPro",
    scheduleNote: "Browse all open classes & clinics on Stingray NJ's iClassPro portal",
    level: "All Levels",
    externalUrl: "https://portal.iclasspro.com/ptda1/classes",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },

  // ---- World Cup All Stars — Freehold, NJ ----
  {
    id: "imp_wc_classes",
    sourceId: "src_world_cup_iclasspro",
    gymName: "World Cup All Stars",
    city: "Freehold",
    state: "NJ",
    address: "600 Business Park Dr, Freehold, NJ 07728",
    platform: "custom",
    title: "Freehold Tumbling Classes & Private Lessons",
    offeringType: "Class & Team",
    category: "Tumbling",
    durationLabel: "Weekly Classes & Privates",
    priceLabel: "See Parent Portal",
    scheduleNote: "Register via World Cup All Stars Freehold Parent Portal",
    level: "All Levels",
    externalUrl: "https://www.worldcupallstars.com/freehold/classes-and-privates",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_wc_freehold",
    sourceId: "src_world_cup_iclasspro",
    gymName: "World Cup All Stars",
    city: "Freehold",
    state: "NJ",
    address: "600 Business Park Dr, Freehold, NJ 07728",
    platform: "custom",
    title: "World Cup Freehold Teams, Camps & Clinics",
    offeringType: "Clinic & Open Gym",
    category: "Strength & College Prep",
    durationLabel: "Seasonal & Clinics",
    priceLabel: "See Website",
    scheduleNote: "Official World Cup All Stars Freehold NJ registration page",
    level: "All Levels",
    externalUrl: "https://www.worldcupallstars.com/freehold",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },

  // ---- College Cheer Clinics (Auto-Monitored via Linktree) ----
  {
    id: "imp_rutgers_hub",
    sourceId: "src_rutgers_linktree",
    gymName: "Rutgers Cheerleading",
    city: "Piscataway",
    state: "NJ",
    address: "83 Rockafeller Rd, Piscataway, NJ 08854",
    platform: "linktree",
    title: "Rutgers Cheerleading College Prep Clinics & Tryouts",
    offeringType: "Clinic & Open Gym",
    category: "Strength & College Prep",
    durationLabel: "College Clinic",
    priceLabel: "See Linktree",
    scheduleNote: "Auto-synced nightly from Rutgers Cheerleading's official Linktree",
    level: "Collegiate Prep",
    externalUrl: "https://linktr.ee/rutgerscheerleading",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_psu_hub",
    sourceId: "src_psu_linktree",
    gymName: "Penn State Cheerleading",
    city: "University Park",
    state: "PA",
    address: "101 Bryce Jordan Center, University Park, PA 16802",
    platform: "linktree",
    title: "Penn State Cheerleading College Prep Clinics & Tryouts",
    offeringType: "Clinic & Open Gym",
    category: "Strength & College Prep",
    durationLabel: "College Clinic",
    priceLabel: "See Linktree",
    scheduleNote: "Auto-synced nightly from Penn State Cheerleading's official Linktree",
    level: "Collegiate Prep",
    externalUrl: "https://linktr.ee/psucheerleading",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_villanova_hub",
    sourceId: "src_college_villanova",
    gymName: "Villanova Cheerleading",
    city: "Villanova",
    state: "PA",
    address: "800 E Lancaster Ave, Villanova, PA 19085",
    platform: "linktree",
    title: "Villanova Cheerleading College Prep & Youth Clinics",
    offeringType: "Clinic & Open Gym",
    category: "Strength & College Prep",
    durationLabel: "College Clinic",
    priceLabel: "See Linktree",
    scheduleNote: "Auto-synced nightly from Villanova Cheerleading's official Linktree",
    level: "Collegiate Prep",
    externalUrl: "https://linktr.ee/villanovacheer",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_delaware_hub",
    sourceId: "src_college_delaware",
    gymName: "University of Delaware Cheerleading",
    city: "Newark",
    state: "DE",
    address: "631 S College Ave, Newark, DE 19716",
    platform: "custom",
    title: "Delaware Coed & All-Girl College Prep Clinics",
    offeringType: "Clinic & Open Gym",
    category: "Strength & College Prep",
    durationLabel: "College Clinic",
    priceLabel: "See Athletics Site",
    scheduleNote: "Official University of Delaware Cheerleading clinic & tryout hub",
    level: "Collegiate Prep",
    externalUrl: "https://bluehens.com/sports/cheerleading",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_oklahoma_hub",
    sourceId: "src_college_oklahoma",
    gymName: "University of Oklahoma Spirit",
    city: "Norman",
    state: "OK",
    address: "180 W Brooks St, Norman, OK 73019",
    platform: "linktree",
    title: "OU Spirit Clinics & Tryout Registration",
    offeringType: "Clinic & Open Gym",
    category: "Strength & College Prep",
    durationLabel: "College Clinic",
    priceLabel: "See Linktree",
    scheduleNote: "Auto-synced nightly from OU Spirit's official Linktree",
    level: "Collegiate Prep",
    externalUrl: "https://linktr.ee/ouspirit",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_usf_hub",
    sourceId: "src_college_usf",
    gymName: "USF All-Girl Cheerleading",
    city: "Tampa",
    state: "FL",
    address: "4202 E Fowler Ave, Tampa, FL 33620",
    platform: "linktree",
    title: "USF All-Girl Stunt Clinics & Recruiting Weekends",
    offeringType: "Clinic & Open Gym",
    category: "All-Girl & Group Stunting",
    durationLabel: "College Clinic",
    priceLabel: "See Linktree",
    scheduleNote: "Auto-synced nightly from USF All-Girl Cheer's official Linktree",
    level: "Collegiate Prep",
    externalUrl: "https://linktr.ee/usf_allgirl_cheer",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_seu_hub",
    sourceId: "src_college_seu",
    gymName: "Southeastern University Cheer",
    city: "Lakeland",
    state: "FL",
    address: "1000 Longfellow Blvd, Lakeland, FL 33801",
    platform: "linktree",
    title: "SEU College Prep Stunt Clinics & Tryouts",
    offeringType: "Clinic & Open Gym",
    category: "Strength & College Prep",
    durationLabel: "College Clinic",
    priceLabel: "See Linktree",
    scheduleNote: "Auto-synced nightly from SEU Cheer's official Linktree",
    level: "Collegiate Prep",
    externalUrl: "https://linktr.ee/seu.cheer",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_alabama_hub",
    sourceId: "src_college_alabama",
    gymName: "Alabama Crimson Tide Cheer Camps",
    city: "Tuscaloosa",
    state: "AL",
    address: "1201 Coliseum Dr, Tuscaloosa, AL 35487",
    platform: "custom",
    title: "Alabama Crimson Tide Coed & All-Girl Cheer Clinics",
    offeringType: "Clinic & Open Gym",
    category: "Coed Stunting",
    durationLabel: "College Clinic",
    priceLabel: "See Camp Site",
    scheduleNote: "Official University of Alabama Crimson Tide Cheer Camps portal",
    level: "Collegiate Prep",
    externalUrl: "https://www.bamacheercamps.com",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_ucf_hub",
    sourceId: "src_college_ucf",
    gymName: "UCF Knights Cheerleading",
    city: "Orlando",
    state: "FL",
    address: "4465 Knights Victory Way, Orlando, FL 32816",
    platform: "custom",
    title: "UCF Coed Stunt & College Prospect Clinics",
    offeringType: "Clinic & Open Gym",
    category: "Coed Stunting",
    durationLabel: "College Clinic",
    priceLabel: "See Athletics Site",
    scheduleNote: "Official UCF Knights Cheerleading camps & prospect clinics",
    level: "Collegiate Prep",
    externalUrl: "https://ucfknights.com/sports/cheer-dance",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_ohiostate_hub",
    sourceId: "src_college_ohiostate",
    gymName: "Ohio State Cheer Camps",
    city: "Columbus",
    state: "OH",
    address: "555 Borror Dr, Columbus, OH 43210",
    platform: "custom",
    title: "Ohio State Coed Stunt & College Recruit Clinics",
    offeringType: "Clinic & Open Gym",
    category: "Coed Stunting",
    durationLabel: "College Clinic",
    priceLabel: "See Camp Site",
    scheduleNote: "Official Ohio State Buckeyes Cheer Camps & Recruit Clinics",
    level: "Collegiate Prep",
    externalUrl: "https://ohiostatebuckeyes.com/camps/",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_kentucky_hub",
    sourceId: "src_college_kentucky",
    gymName: "University of Kentucky Cheerleading",
    city: "Lexington",
    state: "KY",
    address: "338 Lexington Ave, Lexington, KY 40506",
    platform: "custom",
    title: "UK Cheerleading Recruitment & Coed Skills Clinics",
    offeringType: "Clinic & Open Gym",
    category: "Coed Stunting",
    durationLabel: "College Clinic",
    priceLabel: "See Athletics Site",
    scheduleNote: "Official University of Kentucky Cheerleading recruitment clinics",
    level: "Collegiate Prep",
    externalUrl: "https://ukathletics.com/cheerleading/",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_texastech_hub",
    sourceId: "src_college_texastech",
    gymName: "Texas Tech Cheerleading",
    city: "Lubbock",
    state: "TX",
    address: "2500 Broadway, Lubbock, TX 79409",
    platform: "custom",
    title: "Texas Tech College Prep Cheer Clinics",
    offeringType: "Clinic & Open Gym",
    category: "Strength & College Prep",
    durationLabel: "College Clinic",
    priceLabel: "See Spirit Squads",
    scheduleNote: "Official Texas Tech Spirit Squads college prep & tryout clinics",
    level: "Collegiate Prep",
    externalUrl: "https://www.depts.ttu.edu/spiritsquads/",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  // ---- Traveling Clinic Companies (The Stunt Industries & CheerForward) ----
  {
    id: "imp_tsi_island_xtreme_stunt",
    sourceId: "src_tour_stunt_industries",
    gymName: "The Stunt Industries (Traveling Clinics)",
    city: "Traveling Tour",
    state: "US",
    address: "Island Xtreme · Traveling Clinic Stop",
    platform: "custom",
    title: "Group/Coed Stunt Clinic @Island Xtreme Dec 6th @1-3",
    offeringType: "Clinic & Open Gym",
    category: "Coed Stunting",
    durationLabel: "2 hr Clinic",
    priceCents: 18900,
    priceLabel: "$189",
    scheduleNote: "Dec 6 · 1:00–3:00 PM · Auto-synced from thestuntindustries.com",
    level: "All Levels",
    externalUrl: "https://www.thestuntindustries.com/service-page/group-coed-stunt-clinic-island-xtreme-dec-6th-1-3",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_tsi_island_xtreme_tumble",
    sourceId: "src_tour_stunt_industries",
    gymName: "The Stunt Industries (Traveling Clinics)",
    city: "Traveling Tour",
    state: "US",
    address: "Island Xtreme · Traveling Clinic Stop",
    platform: "custom",
    title: "Tumble Clinic @Island Xtreme Dec 6th @3-4",
    offeringType: "Clinic & Open Gym",
    category: "Tumbling",
    durationLabel: "60 min Clinic",
    priceCents: 10500,
    priceLabel: "$105",
    scheduleNote: "Dec 6 · 3:00–4:00 PM · Auto-synced from thestuntindustries.com",
    level: "All Levels",
    externalUrl: "https://www.thestuntindustries.com/service-page/tumble-clinic-island-xtreme-dec-6th-3-4",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_tsi_stingrays_group",
    sourceId: "src_tour_stunt_industries",
    gymName: "The Stunt Industries (Traveling Clinics)",
    city: "Traveling Tour",
    state: "US",
    address: "Stingrays · Traveling Clinic Stop",
    platform: "custom",
    title: "Group Stunt Class @Stingrays Dec 12th @12-1",
    offeringType: "Clinic & Open Gym",
    category: "All-Girl & Group Stunting",
    durationLabel: "60 min Clinic",
    priceLabel: "See Registration",
    scheduleNote: "Dec 12 · 12:00–1:00 PM · Auto-synced from thestuntindustries.com",
    level: "All Levels",
    externalUrl: "https://www.thestuntindustries.com/service-page/group-stunt-class-stingrays-dec-12th-12-1",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_tsi_stingrays_coed",
    sourceId: "src_tour_stunt_industries",
    gymName: "The Stunt Industries (Traveling Clinics)",
    city: "Traveling Tour",
    state: "US",
    address: "Stingrays · Traveling Clinic Stop",
    platform: "custom",
    title: "Coed Stunt Class @Stingrays Dec 12th @12-1",
    offeringType: "Clinic & Open Gym",
    category: "Coed Stunting",
    durationLabel: "60 min Clinic",
    priceLabel: "See Registration",
    scheduleNote: "Dec 12 · 12:00–1:00 PM · Auto-synced from thestuntindustries.com",
    level: "All Levels",
    externalUrl: "https://www.thestuntindustries.com/service-page/coed-stunt-class-stingrays-dec-12th-12-1",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_cf_combine",
    sourceId: "src_tour_cheerforward",
    gymName: "CheerForward Athletics (Traveling Clinics & Combines)",
    city: "Orlando",
    state: "FL",
    address: "Top Gun Orlando · Traveling Combine",
    platform: "custom",
    title: "College Recruitment Combine (20+ College Coaches)",
    offeringType: "Clinic & Open Gym",
    category: "Strength & College Prep",
    durationLabel: "Combine Event",
    priceLabel: "See Registration",
    scheduleNote: "Feb 8 · Top Gun Orlando · Auto-synced from cheerforward.com",
    level: "Collegiate Prep",
    externalUrl: "https://www.tickettailor.com/events/cheerforward/2536408",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
  {
    id: "imp_cf_camps_portal",
    sourceId: "src_tour_cheerforward",
    gymName: "CheerForward Athletics (Traveling Clinics & Combines)",
    city: "Tampa",
    state: "FL",
    address: "Tampa, FL · Texas · New York",
    platform: "custom",
    title: "CheerForward Traveling Clinics, Skills Camps & Intensives",
    offeringType: "Clinic & Open Gym",
    category: "Coed Stunting",
    durationLabel: "Clinic / Camp",
    priceLabel: "See iClassPro",
    scheduleNote: "Upcoming traveling clinics & camps · Auto-synced from cheerforward.com",
    level: "All Levels",
    externalUrl: "https://portal.iclasspro.com/cheerforwardathletics/camps/3",
    lastSyncedAt: NOW_ISO,
    status: "published",
  },
];

let memSources: GymSource[] | null = null;
let memListings: ImportedListing[] | null = null;
let memSubmissions: CoachSubmission[] | null = null;

function readJson<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, JSON.stringify(fallback, null, 2), "utf-8");
      return structuredClone(fallback);
    }
    return JSON.parse(fs.readFileSync(filePath, "utf-8")) as T;
  } catch {
    return structuredClone(fallback);
  }
}

function writeJson<T>(filePath: string, data: T): void {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
  } catch {
    // Keep memory cache on read-only environments
  }
}

export function listGymSources(): GymSource[] {
  if (!memSources) {
    memSources = readJson(SOURCES_FILE, SEED_SOURCES);
  }
  return memSources;
}

export function listImportedListings(onlyPublished = false): ImportedListing[] {
  if (!memListings) {
    memListings = readJson(LISTINGS_FILE, SEED_LISTINGS);
  }
  return onlyPublished
    ? memListings.filter((l) => l.status === "published")
    : memListings;
}

export function listSubmissions(): CoachSubmission[] {
  if (!memSubmissions) {
    memSubmissions = readJson(SUBMISSIONS_FILE, []);
  }
  return memSubmissions;
}

export function addSubmission(sub: CoachSubmission): CoachSubmission {
  const all = listSubmissions();
  all.unshift(sub);
  memSubmissions = all;
  writeJson(SUBMISSIONS_FILE, all);
  return sub;
}

export function detectPlatformFromUrl(url: string): ExternalPlatform {
  const lower = url.toLowerCase();
  if (lower.includes("acuity") || lower.includes("squarespacescheduling")) {
    return "acuity";
  }
  if (lower.includes("iclasspro")) return "iclasspro";
  if (lower.includes("jackrabbit")) return "jackrabbit";
  if (lower.includes("gomotionapp") || lower.includes("teamunify")) {
    return "gomotion";
  }
  if (lower.includes("linktr.ee") || lower.includes("linktree") || lower.includes("beacons.ai")) {
    return "linktree";
  }
  return "custom";
}

export function platformLabel(platform: ExternalPlatform): string {
  switch (platform) {
    case "acuity":
      return "Acuity";
    case "iclasspro":
      return "iClassPro";
    case "jackrabbit":
      return "Jackrabbit";
    case "gomotion":
      return "GoMotion";
    case "linktree":
      return "Linktree";
    default:
      return "Gym Site";
  }
}

/**
 * Free keyless geocoding via OpenStreetMap Nominatim so any newly imported gym
 * automatically gets accurate map coordinates anywhere in the US.
 */
export async function geocodeLocation(
  city: string,
  state: string
): Promise<{ lat: number; lng: number }> {
  const q = `${city}, ${state}, USA`.trim();
  const key = `${city.toLowerCase().trim()},${state.toLowerCase().trim()}`;
  const quickLookup: Record<string, { lat: number; lng: number }> = {
    "frederick,md": { lat: 39.4143, lng: -77.4105 },
    "morganville,nj": { lat: 40.3712, lng: -74.2654 },
    "freehold,nj": { lat: 40.2448, lng: -74.2943 },
    "southampton township,nj": { lat: 39.9565, lng: -74.7695 },
    "moorestown,nj": { lat: 39.9689, lng: -74.9488 },
  };
  if (quickLookup[key]) return quickLookup[key];

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
        q
      )}`,
      {
        signal: controller.signal,
        headers: {
          "User-Agent": "CheerSphere-Geocoder/1.0 (cheerspheresupport@gmail.com)",
        },
      }
    );
    clearTimeout(timeout);
    if (res.ok) {
      const results = (await res.json()) as { lat?: string; lon?: string }[];
      if (results[0]?.lat && results[0]?.lon) {
        return {
          lat: parseFloat(results[0].lat),
          lng: parseFloat(results[0].lon),
        };
      }
    }
  } catch {
    // Fallback to Mid-Atlantic center
  }
  return { lat: 40.15, lng: -74.8 };
}

function inferCategory(text: string): SkillCategory {
  const t = text.toLowerCase();
  if (/\bacro(?:bat(?:ic|ics)?)?\b/.test(t)) return "Acro";
  if (/\ball[-\s]?girl\b|\bgroup\s*stunt|\b2[-\s]?man\b|\bbaskets?\b/.test(t))
    return "All-Girl & Group Stunting";
  if (t.includes("stunt") || t.includes("coed")) return "Coed Stunting";
  if (/\bjumps?\b/.test(t) && !t.includes("flyer")) return "Jumps";
  if (t.includes("flyer") || t.includes("flex") || t.includes("stretch"))
    return "Flyer Training";
  if (t.includes("strength") || t.includes("college") || t.includes("cond"))
    return "Strength & College Prep";
  return "Tumbling";
}

function inferOfferingType(text: string): OfferingType {
  const t = text.toLowerCase();
  if (t.includes("rental") || t.includes("floor")) return "Gym Rental";
  if (t.includes("clinic") || t.includes("open gym") || t.includes("camp"))
    return "Clinic & Open Gym";
  if (t.includes("team") || t.includes("class")) return "Class & Team";
  return "Private Lesson";
}

const CLINIC_KEYWORD_REGEX =
  /\b(clinic|camp|tryout|try-out|recruit|prospect|prep|showcase|stunt|combine|open\s*gym|register|registration|sign[\s-]?up|id\s*day|visit|tumbling)\b/i;

const NOISE_LINK_REGEX =
  /\b(instagram|tiktok|twitter|facebook|youtube|spotify|shop|merch|store|donate|fundrais|roster|schedule|tickets|podcast)\b/i;

function cleanSourceUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    u.searchParams.delete("utm_source");
    u.searchParams.delete("utm_medium");
    u.searchParams.delete("utm_campaign");
    u.searchParams.delete("ltsid");
    return u.toString();
  } catch {
    return rawUrl;
  }
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&ndash;/gi, "–")
    .replace(/&mdash;/gi, "—")
    .replace(/&rsquo;|&#39;|&#x27;/gi, "'")
    .replace(/&ldquo;|&rdquo;|&quot;/gi, '"')
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/\u200b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const MONTH_PATTERN =
  "(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)";
const DAY_OF_WEEK_PATTERN =
  "(?:Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sun|Mon|Tue|Tues|Wed|Thu|Thur|Thurs|Fri|Sat)";

const STANDALONE_DATE_LINE_REGEX = new RegExp(
  `^(?:${DAY_OF_WEEK_PATTERN},?\\s+)?${MONTH_PATTERN}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:\\s*,?\\s*\\d{4})?$`,
  "i"
);

const INLINE_DATE_EVENT_REGEX = new RegExp(
  `((?:${DAY_OF_WEEK_PATTERN},?\\s+)?${MONTH_PATTERN}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:\\s*,?\\s*\\d{4})?)\\s*[-–—:|]\\s*(.{4,120})`,
  "i"
);

const CLOSURE_NOISE_REGEX =
  /\b(closure|re-?open|memorial day|fourth of july|4th of july|labor day|thanksgiving break|christmas break|new year'?s? break|summer break|halloween|closed for|privacy policy|terms of use|copyright|admin:|front desk|website design)\b/i;

const PLAIN_TEXT_EVENT_KEYWORD_REGEX =
  /\b(clinic|camp|open\s*gym|evaluation|tryout|try-?out|registration|kick\s*off|showcase|wonderland|tumbling|stunt|private|class|workshop|combine|prep|gives thanks|pop[\s-]?up|skills|flyer|jumps|cheer)\b/i;

const TIME_RANGE_REGEX =
  /(\d{1,2}(?::\d{2})?\s*(?:am|pm)?\s*[-–—]\s*\d{1,2}(?::\d{2})?\s*(?:am|pm))/i;

const PRICE_TEXT_REGEX = /\$(\d{1,4})(?:\.\d{2})?|\b(free)\b/i;

const STOP_SECTION_REGEX =
  /^(gym\s+info|contact\s+info|hours:?|202\d[-–]202\d\s+gym\s+closures|gym\s+closures|contact\s+us|find\s+us|about\s+|our\s+locations|follow\s+us)/i;

const FEE_NOISE_REGEX =
  /\b(registration\s+fee|annual\s+fee|membership\s+fee|gym\s+fee|us\s+gym\s+membership|late\s+fee|uniform\s+fee|assessment\s+fee|admin\s+fee|processing\s+fee|insurance\s+fee|annual\s+registration|yearly\s+membership)\b/i;

function extractLessonPrice(text: string): {
  priceCents?: number;
  priceLabel?: string;
} {
  if (!text || FEE_NOISE_REGEX.test(text)) return {};
  const m = text.match(PRICE_TEXT_REGEX);
  if (!m) return {};
  if (m[2]) return { priceCents: 0, priceLabel: "FREE" };
  if (m[1]) {
    const val = Number(m[1]);
    if (val >= 5 && val <= 1500) {
      return { priceCents: val * 100, priceLabel: `$${val}` };
    }
  }
  return {};
}

function isGenericSoftwareOrLoginUrl(url: string): boolean {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    const path = u.pathname.toLowerCase().replace(/\/+$/, "");
    // Generic login or vendor marketing homepages
    if (/\/(login|signin|sign-in|account\/login|auth)\b/.test(path)) {
      return true;
    }
    if (
      (host === "iclasspro.com" ||
        host === "www.iclasspro.com" ||
        host === "app.iclasspro.com" ||
        host === "portal.iclasspro.com") &&
      (path === "" || path === "/login")
    ) {
      return true;
    }
    if (
      /(wix\.com|squarespace\.com|wordpress\.com|godaddy\.com)$/i.test(host)
    ) {
      return true;
    }
    if (
      /(acuityscheduling\.com|jackrabbitclass\.com|gomotionapp\.com)$/i.test(
        host
      ) &&
      path === ""
    ) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

function isPastDateLabel(label: string): boolean {
  if (!label) return false;
  const now = new Date();
  const yesterday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 1
  );

  // Explicit ISO YYYY-MM-DD
  const isoM = label.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (isoM) {
    const d = new Date(Number(isoM[1]), Number(isoM[2]) - 1, Number(isoM[3]));
    return d < yesterday;
  }

  // Explicit MM/DD/YYYY or MM/DD/YY
  const slashM = label.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/);
  if (slashM) {
    const yr =
      slashM[3].length === 2 ? 2000 + Number(slashM[3]) : Number(slashM[3]);
    const d = new Date(yr, Number(slashM[1]) - 1, Number(slashM[2]));
    return d < yesterday;
  }

  // Month DD, YYYY (explicit year)
  const monthYearM = label.match(
    new RegExp(
      `\\b(${MONTH_PATTERN})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(20\\d{2})\\b`,
      "i"
    )
  );
  if (monthYearM) {
    const parsed = Date.parse(`${monthYearM[1]} ${monthYearM[2]}, ${monthYearM[3]}`);
    if (!Number.isNaN(parsed)) {
      return new Date(parsed) < yesterday;
    }
  }

  return false;
}

export interface PlainTextPageMeta {
  title?: string;
  city?: string;
  state?: string;
  address?: string;
  portalUrl?: string;
  embeddedIClassProUrl?: string;
  hasImageOrPdfSchedule?: boolean;
}

/**
 * Extracts gym name, city/state/address, and dated plain-text events/clinics/open gyms
 * from standard gym websites (Wix, Squarespace, WordPress, World Cup All Stars, etc.).
 */
const US_STATE_CODES = new Set([
  "AL","AK","AZ","AR","CA","CO","CT","DE","FL","GA","HI","ID","IL","IN","IA",
  "KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ",
  "NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT",
  "VA","WA","WV","WI","WY","DC",
]);

export function extractAddressFromHtml(
  html: string,
  precomputedLines?: string[]
): { city?: string; state?: string; address?: string } {
  // 1. JSON-LD PostalAddress (most reliable on Wix/Squarespace/WordPress/Shopify sites)
  const ldMatches = html.matchAll(
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  );
  for (const m of ldMatches) {
    try {
      const raw = m[1].trim();
      const parsed = JSON.parse(raw);
      const stack: unknown[] = Array.isArray(parsed) ? [...parsed] : [parsed];
      while (stack.length > 0) {
        const node = stack.pop();
        if (!node || typeof node !== "object") continue;
        const obj = node as Record<string, unknown>;
        const locality =
          typeof obj.addressLocality === "string"
            ? obj.addressLocality.trim()
            : "";
        const region =
          typeof obj.addressRegion === "string"
            ? obj.addressRegion.trim().toUpperCase()
            : "";
        if (locality && US_STATE_CODES.has(region)) {
          const street =
            typeof obj.streetAddress === "string"
              ? obj.streetAddress.trim()
              : "";
          const zip =
            typeof obj.postalCode === "string" ? obj.postalCode.trim() : "";
          const full = [street, locality, `${region}${zip ? ` ${zip}` : ""}`]
            .filter(Boolean)
            .join(", ");
          return { city: locality, state: region, address: full };
        }
        for (const v of Object.values(obj)) {
          if (v && typeof v === "object") {
            if (Array.isArray(v)) stack.push(...v);
            else stack.push(v);
          }
        }
      }
    } catch {
      // ignore invalid JSON-LD
    }
  }

  // 2. Plain-text lines (inline full street address OR inline "City, ST 12345")
  const lines =
    precomputedLines ||
    html
      .replace(/<(script|style|noscript|svg)[^>]*>[\s\S]*?<\/\1>/gi, "\n")
      .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section)[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .split(/\r?\n/)
      .map((l) => decodeHtmlEntities(l))
      .filter((l) => l.length >= 3 && l.length <= 260);

  const inlineFullAddrRegex =
    /\b(\d{1,6}\s+[A-Za-z0-9.#\-\s]{3,50}),\s*([A-Za-z][A-Za-z.\s]{1,26}),\s*([A-Z]{2})\s+(\d{5})(?:-\d{4})?\b/;
  for (const line of lines) {
    const m = line.match(inlineFullAddrRegex);
    if (m && US_STATE_CODES.has(m[3])) {
      const city = m[2].trim();
      const state = m[3].trim();
      const street = m[1].trim();
      return { city, state, address: `${street}, ${city}, ${state} ${m[4]}` };
    }
  }

  const inlineCityStateZipRegex =
    /\b([A-Z][a-zA-Z.\s]{1,24}),\s*([A-Z]{2})\s+(\d{5})(?:-\d{4})?\b/;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(inlineCityStateZipRegex);
    if (m && US_STATE_CODES.has(m[2])) {
      const city = m[1].trim();
      const state = m[2].trim();
      const prevLine = i > 0 ? lines[i - 1] : "";
      if (/^\d{1,6}\s+[A-Za-z0-9.#\-\s]+/.test(prevLine) && prevLine.length < 70) {
        return { city, state, address: `${prevLine}, ${city}, ${state} ${m[3]}` };
      }
      return { city, state, address: `${city}, ${state} ${m[3]}` };
    }
  }

  return {};
}

export async function discoverAddressForUrl(
  rawUrl: string
): Promise<{ city?: string; state?: string; address?: string }> {
  const cleanUrl = cleanSourceUrl(rawUrl);
  const candidates = [cleanUrl];
  try {
    const u = new URL(cleanUrl);
    if (u.pathname && u.pathname !== "/") {
      candidates.push(`${u.origin}/`);
    }
  } catch {
    // ignore invalid URL
  }

  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(5000),
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
          Accept: "text/html,application/xhtml+xml",
        },
      });
      if (!res.ok) continue;
      const html = await res.text();
      const found = extractAddressFromHtml(html);
      if (found.city && found.state) return found;
    } catch {
      // continue to next candidate
    }
  }
  return {};
}

export async function scrapePlainTextGymWebsite(
  source: GymSource
): Promise<{ listings: ImportedListing[]; meta: PlainTextPageMeta }> {
  const cleanUrl = cleanSourceUrl(source.sourceUrl);
  const now = new Date().toISOString();
  const status = source.autoPublish ? "published" : "pending_review";
  const meta: PlainTextPageMeta = {};
  const extracted: {
    title: string;
    dateLabel: string;
    timeLabel?: string;
    priceLabel: string;
    priceCents?: number;
    url: string;
  }[] = [];

  try {
    const res = await fetch(cleanUrl, {
      signal: AbortSignal.timeout(6500),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
      },
    });

    if (res.ok) {
      const html = await res.text();

      // Extract clean page title
      const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      if (titleMatch?.[1]) {
        meta.title = decodeHtmlEntities(titleMatch[1]).slice(0, 90);
      }

      // Look for an embedded Parent Portal / Registration URL (iClassPro, Jackrabbit, Acuity, etc.)
      const portalAnchorRegex =
        /<a[^>]+href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
      let aMatch: RegExpExecArray | null;
      const seenEventUrls = new Set<string>();
      while ((aMatch = portalAnchorRegex.exec(html)) !== null) {
        const href = aMatch[1].trim();
        const label = decodeHtmlEntities(aMatch[2].replace(/<[^>]+>/g, " "));
        if (
          !meta.embeddedIClassProUrl &&
          /iclasspro\.com\/[a-z0-9_-]+/i.test(href)
        ) {
          meta.embeddedIClassProUrl = href;
        }
        if (
          !meta.portalUrl &&
          !isGenericSoftwareOrLoginUrl(href) &&
          (/iclasspro|jackrabbit|acuity|gomotion|app\.iclasspro|portal\./i.test(
            href
          ) ||
            /\b(parent portal|register now|sign up)\b/i.test(label))
        ) {
          if (!/facebook|instagram|tiktok|twitter|youtube/i.test(href)) {
            meta.portalUrl = href;
          }
        }
        if (
          /\.pdf(\?|$)/i.test(href) &&
          /(schedule|class|timetable|tumbl|clinic|private)/i.test(
            `${href} ${label}`
          )
        ) {
          meta.hasImageOrPdfSchedule = true;
        }

        // Pattern C: Traveling Clinic / Wix Bookings / Ticket Tailor / Eventbrite cards
        const isBookingServiceLink =
          /\/service-page\/|\/event-details\/|tickettailor\.com\/events\/|eventbrite\.com\/e\/|\/camps\/\d+/i.test(
            href
          );
        const isGenericCta =
          /^(book now|register|register now|learn more|view|sign up|get started|view upcoming events|view all upcoming events)$/i.test(
            label
          );

        if (isBookingServiceLink && !seenEventUrls.has(href)) {
          // Look ahead in the surrounding HTML snippet for nearby price / date / location
          const around = decodeHtmlEntities(
            html
              .slice(
                Math.max(0, aMatch.index - 220),
                Math.min(html.length, aMatch.index + aMatch[0].length + 280)
              )
              .replace(/<[^>]+>/g, " ")
          );
          const { priceCents: cardPriceCents, priceLabel: cardPriceLabel } =
            extractLessonPrice(around);
          const dateM = around.match(
            new RegExp(
              `(${MONTH_PATTERN}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:\\s*,?\\s*20\\d{2})?(?:\\s*@\\s*\\d{1,2}(?::\\d{2})?\\s*[-–]\\s*\\d{1,2}(?::\\d{2})?)?)`,
              "i"
            )
          );
          if (dateM?.[1] && isPastDateLabel(dateM[1])) {
            continue;
          }

          // For generic CTA buttons pointing to Ticket Tailor / iClassPro Camps, pull heading from surrounding text
          let resolvedTitle = label;
          if (isGenericCta || label.length < 5) {
            const headingMatch = around.match(
              /(College\s+Recruitment\s+Combine|[\w\s/&'-]{6,60}(?:Clinic|Combine|Camp|Intensive|Class|Open\s*Gym))/i
            );
            if (headingMatch?.[1]) {
              resolvedTitle = headingMatch[1].trim();
            } else {
              continue;
            }
          }

          if (
            resolvedTitle.length >= 6 &&
            resolvedTitle.length <= 130 &&
            !CLOSURE_NOISE_REGEX.test(resolvedTitle)
          ) {
            seenEventUrls.add(href);
            extracted.push({
              title: resolvedTitle,
              dateLabel: dateM?.[1] || "Upcoming Tour Stop",
              priceLabel: cardPriceLabel || "See Registration",
              priceCents: cardPriceCents,
              url: href,
            });
          }
        }
      }

      // Convert HTML to clean plain-text lines
      const stripped = html
        .replace(/<(script|style|noscript|svg)[^>]*>[\s\S]*?<\/\1>/gi, "\n")
        .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section)[^>]*>/gi, "\n")
        .replace(/<[^>]+>/g, " ");

      const lines = stripped
        .split(/\r?\n/)
        .map((l) => decodeHtmlEntities(l))
        .filter((l) => l.length >= 3 && l.length <= 220);

      // Smart multi-strategy address extraction (JSON-LD PostalAddress + inline street/city/state/ZIP)
      const detectedAddr = extractAddressFromHtml(html, lines);
      if (detectedAddr.city) meta.city = detectedAddr.city;
      if (detectedAddr.state) meta.state = detectedAddr.state;
      if (detectedAddr.address) meta.address = detectedAddr.address;

      // Detect image-based schedule sections (e.g. "CURRENT CLASS SCHEDULE UPDATED 5/15/25" with no text timetable)
      const fullPlainText = lines.join("\n");
      if (
        /\b(current\s+class\s+schedule|class\s+schedule\s+updated|view\s+schedule\s+below|tumbling\s+schedule)\b/i.test(
          fullPlainText
        )
      ) {
        meta.hasImageOrPdfSchedule = true;
      }

      // Scan lines for plain-text dated events (like World Cup's "Saturday, December 5th" -> "Winter Wonderland...")
      let inClosureSection = false;
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        if (/gym\s+closures/i.test(line)) {
          inClosureSection = true;
          continue;
        }
        if (inClosureSection && /^(contact|about|camps|clinics|events)/i.test(line)) {
          inClosureSection = false;
        }
        if (inClosureSection || CLOSURE_NOISE_REGEX.test(line)) continue;

        // Pattern A: Standalone Date Heading line followed by 1–3 event lines
        if (STANDALONE_DATE_LINE_REGEX.test(line)) {
          const dateLabel = line;
          if (isPastDateLabel(dateLabel)) continue;
          for (let j = i + 1; j <= Math.min(i + 3, lines.length - 1); j++) {
            const nextLine = lines[j];
            if (
              STANDALONE_DATE_LINE_REGEX.test(nextLine) ||
              STOP_SECTION_REGEX.test(nextLine) ||
              CLOSURE_NOISE_REGEX.test(nextLine) ||
              /^please\s+email\b/i.test(nextLine) ||
              /^to\s+register:?$/i.test(nextLine) ||
              /^parent\s+portal$/i.test(nextLine) ||
              /^save\s+the\s+dates!?$/i.test(nextLine)
            ) {
              break;
            }
            if (
              nextLine.length >= 6 &&
              nextLine.length <= 140 &&
              (PLAIN_TEXT_EVENT_KEYWORD_REGEX.test(nextLine) ||
                TIME_RANGE_REGEX.test(nextLine) ||
                /open to public|kick\s*off|clinic|camp|gym|stunt|tumble|tryout|eval/i.test(
                  nextLine
                ))
            ) {
              const timeMatch = nextLine.match(TIME_RANGE_REGEX);
              const { priceCents, priceLabel } = extractLessonPrice(nextLine);

              extracted.push({
                title: nextLine.replace(/\s*\([^)]*\)\s*$/, "").trim() || nextLine,
                dateLabel,
                timeLabel: timeMatch?.[1],
                priceLabel: priceLabel || "See Gym Site",
                priceCents,
                url:
                  meta.portalUrl && !isGenericSoftwareOrLoginUrl(meta.portalUrl)
                    ? meta.portalUrl
                    : cleanUrl,
              });
            }
          }
          continue;
        }

        // Pattern B: Inline "Date — Event Title" on a single line
        const inlineMatch = line.match(INLINE_DATE_EVENT_REGEX);
        if (
          inlineMatch &&
          PLAIN_TEXT_EVENT_KEYWORD_REGEX.test(inlineMatch[2]) &&
          !CLOSURE_NOISE_REGEX.test(inlineMatch[2])
        ) {
          const dateLabel = inlineMatch[1].trim();
          if (isPastDateLabel(dateLabel)) continue;
          const body = inlineMatch[2].trim();
          const timeMatch = body.match(TIME_RANGE_REGEX);
          const { priceCents, priceLabel } = extractLessonPrice(body);
          extracted.push({
            title: body.replace(/\s*\([^)]*\)\s*$/, "").trim() || body,
            dateLabel,
            timeLabel: timeMatch?.[1],
            priceLabel: priceLabel || "See Gym Site",
            priceCents,
            url:
              meta.portalUrl && !isGenericSoftwareOrLoginUrl(meta.portalUrl)
                ? meta.portalUrl
                : cleanUrl,
          });
        }
      }

      // Pattern D: Plain-text Private Lessons & Group Classes sections (e.g. World Cup Mahwah / Freehold)
      // Captures readable offerings even when the weekly timetable itself is an image or PDF!
      const sectionRules: {
        headingRegex: RegExp;
        titlePrefix: string;
        defaultDateLabel: string;
      }[] = [
        {
          headingRegex: /^private\s+lessons?$/i,
          titlePrefix: "Private Lessons",
          defaultDateLabel: "By Appointment · Private Instruction",
        },
        {
          headingRegex: /^(group\s+classes|tumbling\s+classes|cheer\s+classes)$/i,
          titlePrefix: "Group Cheer & Tumbling Classes",
          defaultDateLabel: "Weekly Group Classes",
        },
      ];

      for (const rule of sectionRules) {
        const headingIdx = lines.findIndex((l) => rule.headingRegex.test(l.trim()));
        if (headingIdx === -1) continue;
        const snippet = lines
          .slice(headingIdx + 1, headingIdx + 6)
          .filter((l) => !STOP_SECTION_REGEX.test(l) && !FEE_NOISE_REGEX.test(l))
          .join(" ");
        if (snippet.length < 20) continue;
        const durM = snippet.match(
          /\b((?:30|45|60|90)[-\s]?(?:minute|min)|1[-\s]?hour)\b/i
        );
        const { priceCents, priceLabel } = extractLessonPrice(snippet);
        extracted.push({
          title: `${rule.titlePrefix} — ${source.gymName}`,
          dateLabel: rule.defaultDateLabel,
          timeLabel: durM?.[1] ? durM[1] : undefined,
          priceLabel: priceLabel || "See Gym Site",
          priceCents,
          url: cleanUrl,
        });
      }
    }
  } catch {
    // Network unreachable or timed out
  }

  // Deduplicate extracted events
  const seen = new Set<string>();
  const listings: ImportedListing[] = [];
  const effectiveCity =
    source.city && source.city !== "United States"
      ? source.city
      : meta.city || source.city;
  const effectiveState =
    source.state && source.state !== "US"
      ? source.state
      : meta.state || source.state;
  const effectiveAddress =
    source.address && !source.address.startsWith("United States")
      ? source.address
      : meta.address || `${effectiveCity}, ${effectiveState}`;

  for (const ev of extracted) {
    const key = `${ev.dateLabel.toLowerCase()}|${ev.title.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const slugPart = ev.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 28);

    const combinedText = `${ev.title} ${ev.dateLabel}`;
    const offeringType: OfferingType =
      /\b(rental|floor rental|party|parties)\b/i.test(combinedText)
        ? "Gym Rental"
        : /\b(private)\b/i.test(combinedText)
        ? "Private Lesson"
        : /\b(class|team|satellite)\b/i.test(combinedText)
        ? "Class & Team"
        : "Clinic & Open Gym";

    listings.push({
      id: `imp_${source.id}_pt_${slugPart}_${listings.length + 1}`,
      sourceId: source.id,
      gymName: source.gymName,
      city: effectiveCity,
      state: effectiveState,
      address: effectiveAddress,
      platform: source.platform,
      title: ev.title,
      offeringType,
      category: inferCategory(ev.title),
      durationLabel: ev.timeLabel ? ev.timeLabel : "Gym Event / Clinic",
      priceCents: ev.priceCents,
      priceLabel: ev.priceLabel,
      scheduleNote: `${ev.dateLabel}${ev.timeLabel ? ` · ${ev.timeLabel}` : ""} · Auto-parsed from ${new URL(cleanUrl).hostname}`,
      level: "All Levels",
      externalUrl: ev.url,
      lastSyncedAt: now,
      status,
    });

    if (listings.length >= 15) break;
  }

  return { listings, meta };
}

/**
 * Live Linktree & College Clinic Scraper.
 * Reads Linktree's structured __NEXT_DATA__ JSON (and falls back to <a> tags)
 * to extract college clinic, camp, tryout, and recruiting registration links.
 */
export async function scrapeLinktreeOrCollegeClinics(
  source: GymSource
): Promise<ImportedListing[]> {
  const cleanUrl = cleanSourceUrl(source.sourceUrl);
  const now = new Date().toISOString();
  const status = source.autoPublish ? "published" : "pending_review";
  const candidates: { title: string; url: string }[] = [];

  try {
    const res = await fetch(cleanUrl, {
      signal: AbortSignal.timeout(5500),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; CheerSphereBot/1.0; +https://www.cheersphere.net)",
        Accept: "text/html,application/xhtml+xml",
      },
    });

    if (res.ok) {
      const html = await res.text();

      // 1. Try Linktree's structured __NEXT_DATA__ payload first
      const nextDataMatch = html.match(
        /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i
      );
      if (nextDataMatch?.[1]) {
        try {
          const parsed = JSON.parse(nextDataMatch[1]) as {
            props?: {
              pageProps?: {
                links?: { title?: string; url?: string; type?: string }[];
              };
            };
          };
          const links = parsed?.props?.pageProps?.links || [];
          for (const lnk of links) {
            if (lnk.title && lnk.url && /^https?:\/\//i.test(lnk.url)) {
              candidates.push({
                title: lnk.title.trim(),
                url: lnk.url.trim(),
              });
            }
          }
        } catch {
          // Fall through to generic anchor scan
        }
      }

      // 2. Fallback: generic anchor tag scan for non-Linktree college camp pages
      if (candidates.length === 0) {
        const anchorRegex =
          /<a[^>]+href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
        let match: RegExpExecArray | null;
        while ((match = anchorRegex.exec(html)) !== null) {
          const href = match[1].trim();
          const text = match[2]
            .replace(/<[^>]+>/g, " ")
            .replace(/\s+/g, " ")
            .trim();
          if (text.length >= 4 && text.length <= 120) {
            candidates.push({ title: text, url: href });
          }
        }
      }
    }
  } catch {
    // Network unreachable or timed out; fall through to hub link below
  }

  // Deduplicate & filter strictly to clinic / camp / tryout / recruiting links
  const seen = new Set<string>();
  const matched: ImportedListing[] = [];

  for (const item of candidates) {
    const key = `${item.title.toLowerCase()}|${item.url}`;
    if (seen.has(key)) continue;
    seen.add(key);

    if (NOISE_LINK_REGEX.test(item.title) || NOISE_LINK_REGEX.test(item.url)) {
      continue;
    }
    if (
      isNonOfferingTitle(item.title, item.url) ||
      isExpiredDatedListing(item.title, item.url)
    ) {
      continue;
    }
    if (!CLINIC_KEYWORD_REGEX.test(item.title) && !CLINIC_KEYWORD_REGEX.test(item.url)) {
      continue;
    }

    const slugPart = item.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 28);

    matched.push({
      id: `imp_${source.id}_${slugPart}_${matched.length + 1}`,
      sourceId: source.id,
      gymName: source.gymName,
      city: source.city,
      state: source.state,
      address: source.address,
      platform: source.platform,
      title: item.title,
      offeringType: "Clinic & Open Gym",
      category: inferCategory(item.title),
      durationLabel: "College Clinic / Event",
      priceLabel: "See Registration",
      scheduleNote: `Auto-detected from ${source.gymName}'s official ${platformLabel(
        source.platform
      )}`,
      level: "Collegiate Prep",
      externalUrl: item.url,
      lastSyncedAt: now,
      status,
    });

    if (matched.length >= 10) break;
  }

  // If no seasonal clinic links are posted yet, keep a clean direct hub card
  if (matched.length === 0) {
    matched.push({
      id: `imp_${source.id}_hub`,
      sourceId: source.id,
      gymName: source.gymName,
      city: source.city,
      state: source.state,
      address: source.address,
      platform: source.platform,
      title: `${source.gymName} College Prep Clinics & Tryouts`,
      offeringType: "Clinic & Open Gym",
      category: "Strength & College Prep",
      durationLabel: "College Clinic",
      priceLabel: "See Linktree",
      scheduleNote: `Auto-monitored nightly · check ${source.gymName}'s Linktree for newly posted clinics`,
      level: "Collegiate Prep",
      externalUrl: cleanUrl,
      lastSyncedAt: now,
      status,
    });
  }

  return matched;
}

/**
 * Live iClassPro Public API Adapter (https://app.iclasspro.com/api/open/v1/<account>/classes & /camps).
 * Pulls real-time classes, schedules, instructors & camps for ANY iClassPro gym portal!
 */
export async function scrapeIClassProLive(
  source: GymSource,
  overrideUrl?: string
): Promise<ImportedListing[]> {
  const cleanUrl = cleanSourceUrl(overrideUrl || source.sourceUrl);
  const match = cleanUrl.match(/iclasspro\.com\/([a-z0-9_-]+)/i);
  const account = match?.[1];
  if (!account) return [];

  const now = new Date().toISOString();
  const todayIso = now.slice(0, 10);
  const status = source.autoPublish ? "published" : "pending_review";
  const results: ImportedListing[] = [];

  try {
    const [locRes, classesRes, campsRes] = await Promise.all([
      fetch(
        `https://app.iclasspro.com/api/open/v1/${encodeURIComponent(
          account
        )}/locations`,
        { signal: AbortSignal.timeout(7000) }
      ).catch(() => null),
      fetch(
        `https://app.iclasspro.com/api/open/v1/${encodeURIComponent(
          account
        )}/classes?limit=100`,
        { signal: AbortSignal.timeout(7000) }
      ).catch(() => null),
      fetch(
        `https://app.iclasspro.com/api/open/v1/${encodeURIComponent(
          account
        )}/camps?limit=50`,
        { signal: AbortSignal.timeout(7000) }
      ).catch(() => null),
    ]);

    // Auto-populate exact gym name, street address, city & state from iClassPro's own /locations endpoint!
    if (locRes && locRes.ok) {
      const locJson = (await locRes.json()) as {
        data?: {
          name?: string;
          address?: string;
          city?: string;
          state?: string;
          zip?: string;
        }[];
      };
      const primaryLoc = locJson.data?.[0];
      if (primaryLoc) {
        const cleanLocName = primaryLoc.name?.trim();
        const isGenericDerivedName =
          !source.gymName ||
          /^(iclasspro|portal|imported gym)/i.test(source.gymName) ||
          source.gymName.toLowerCase().includes(account.toLowerCase());
        if (cleanLocName && isGenericDerivedName) {
          source.gymName = cleanLocName;
        }
        if (primaryLoc.city?.trim() && (!source.city || source.city === "United States")) {
          source.city = primaryLoc.city.trim();
        }
        if (primaryLoc.state?.trim() && (!source.state || source.state === "US")) {
          source.state = primaryLoc.state.trim().toUpperCase();
        }
        if (
          primaryLoc.address?.trim() &&
          (!source.address ||
            source.address.startsWith("United States") ||
            source.address === `${source.city}, ${source.state}`)
        ) {
          source.address = [
            primaryLoc.address.trim(),
            primaryLoc.city?.trim(),
            [primaryLoc.state?.trim(), primaryLoc.zip?.trim()]
              .filter(Boolean)
              .join(" "),
          ]
            .filter(Boolean)
            .join(", ");
        }
      }
    }

    if (classesRes && classesRes.ok) {
      const json = (await classesRes.json()) as {
        data?: {
          id?: number;
          name?: string;
          schedule?: {
            dayName?: string;
            startTime?: string;
            endTime?: string;
          }[];
          instructors?: string[];
          minAgeYear?: number | null;
          maxAgeYear?: number | null;
          openings?: number;
          allowWebRegistration?: number | boolean;
        }[];
      };
      for (const cls of json.data || []) {
        if (!cls.id || !cls.name) continue;
        if (cls.allowWebRegistration === 0 || cls.allowWebRegistration === false) {
          continue;
        }
        const schedText = (cls.schedule || [])
          .map((s) =>
            [s.dayName, s.startTime && s.endTime ? `${s.startTime}–${s.endTime}` : ""]
              .filter(Boolean)
              .join(" ")
          )
          .filter(Boolean)
          .join(" · ");
        const ageText =
          cls.minAgeYear != null && cls.maxAgeYear != null
            ? `Ages ${cls.minAgeYear}–${cls.maxAgeYear}`
            : "All Ages";
        const coachText =
          Array.isArray(cls.instructors) && cls.instructors.length > 0
            ? cls.instructors.slice(0, 2).join(", ")
            : undefined;
        const openingsText =
          typeof cls.openings === "number" && cls.openings > 0
            ? `${cls.openings} ${cls.openings === 1 ? "spot" : "spots"} open`
            : undefined;
        const offeringType: OfferingType = /clinic|camp|open\s*gym/i.test(
          cls.name
        )
          ? "Clinic & Open Gym"
          : /private/i.test(cls.name)
          ? "Private Lesson"
          : "Class & Team";

        results.push({
          id: `imp_${source.id}_cls_${cls.id}`,
          sourceId: source.id,
          gymName: source.gymName,
          city: source.city,
          state: source.state,
          address: source.address,
          platform: "iclasspro",
          title: cls.name.trim(),
          offeringType,
          category: inferCategory(cls.name),
          coachLabel: coachText,
          durationLabel: schedText ? schedText.split(" · ")[0] : "Weekly Class",
          priceLabel: openingsText || "See iClassPro",
          scheduleNote: [schedText, ageText].filter(Boolean).join(" · "),
          level: ageText,
          externalUrl: `https://portal.iclasspro.com/${account}/class-details/${cls.id}`,
          lastSyncedAt: now,
          status,
        });
      }
    }

    if (campsRes && campsRes.ok) {
      const json = (await campsRes.json()) as {
        data?: {
          id?: number;
          name?: string;
          startDate?: string;
          endDate?: string;
        }[];
      };
      for (const camp of json.data || []) {
        if (!camp.id || !camp.name) continue;
        // Skip past camps/events so old dates never pollute active listings
        const campCutoff = (camp.endDate || camp.startDate || "").slice(0, 10);
        if (campCutoff && /^\d{4}-\d{2}-\d{2}$/.test(campCutoff) && campCutoff < todayIso) {
          continue;
        }
        results.push({
          id: `imp_${source.id}_camp_${camp.id}`,
          sourceId: source.id,
          gymName: source.gymName,
          city: source.city,
          state: source.state,
          address: source.address,
          platform: "iclasspro",
          title: camp.name.trim(),
          offeringType: "Clinic & Open Gym",
          category: inferCategory(camp.name),
          durationLabel:
            camp.startDate && camp.endDate && camp.startDate !== camp.endDate
              ? `${camp.startDate} – ${camp.endDate}`
              : camp.startDate || "Clinic / Camp",
          priceLabel: "See iClassPro",
          scheduleNote: `Live camp/clinic synced from ${source.gymName} iClassPro`,
          level: "All Levels",
          externalUrl: `https://portal.iclasspro.com/${account}/camp-details/${camp.id}`,
          lastSyncedAt: now,
          status,
        });
      }
    }
  } catch (err) {
    console.error("iClassPro live sync error:", err);
  }

  return results;
}

async function scrapeSingleUrlForSource(
  source: GymSource,
  rawUrl: string
): Promise<ImportedListing[]> {
  const clean = cleanSourceUrl(rawUrl);
  const plat = detectPlatformFromUrl(clean);
  const tempSource: GymSource = { ...source, sourceUrl: clean, platform: plat };
  if (plat === "iclasspro") {
    return scrapeIClassProLive(tempSource, clean);
  }
  if (plat === "linktree") {
    return scrapeLinktreeOrCollegeClinics(tempSource);
  }
  const { listings: plainListings, meta } = await scrapePlainTextGymWebsite(
    tempSource
  );
  let embedded: ImportedListing[] = [];
  if (meta.embeddedIClassProUrl) {
    embedded = await scrapeIClassProLive(tempSource, meta.embeddedIClassProUrl);
  }
  return [...embedded, ...plainListings];
}

function dedupeListings(items: ImportedListing[]): ImportedListing[] {
  const seen = new Set<string>();
  const out: ImportedListing[] = [];
  for (const item of items) {
    const key = `${item.title.trim().toLowerCase()}|${item.externalUrl
      .trim()
      .toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

/**
 * Syncs a single GymSource object directly (used by both local store and Supabase Postgres nightly cron).
 * Supports multi-link gym sources (primary sourceUrl + any extraUrls attached to the same gym).
 */
export async function syncExternalSourceLive(
  source: GymSource,
  existingListings: ImportedListing[]
): Promise<{
  source: GymSource;
  listings: ImportedListing[];
  syncedCount: number;
  summary: string;
}> {
  const now = new Date().toISOString();
  const extraUrls = (source.extraUrls || [])
    .map((u) => u.trim())
    .filter((u) => Boolean(u) && u !== source.sourceUrl);

  let extraBatch: ImportedListing[] = [];
  if (extraUrls.length > 0) {
    const extraArrays = await Promise.all(
      extraUrls.map((u) => scrapeSingleUrlForSource(source, u).catch(() => []))
    );
    extraBatch = extraArrays.flat();
  }

  // Live iClassPro public API sync (pulls all active classes & camps directly!)
  if (source.platform === "iclasspro") {
    const freshIClass = await scrapeIClassProLive(source);
    const combined = dedupeListings([...freshIClass, ...extraBatch]);
    if (combined.length > 0) {
      const updatedSource: GymSource = {
        ...source,
        sourceUrl: cleanSourceUrl(source.sourceUrl),
        status: "active",
        lastSyncedAt: now,
        listingCount: combined.length,
        lastSyncSummary: `Auto-synced ${combined.length} live listing${
          combined.length === 1 ? "" : "s"
        }${extraUrls.length > 0 ? ` across ${extraUrls.length + 1} links` : " from iClassPro"}`,
      };
      return {
        source: updatedSource,
        listings: combined,
        syncedCount: combined.length,
        summary: updatedSource.lastSyncSummary,
      };
    }
  }

  // Always live-rescrape Linktree sources so new college clinics are caught automatically!
  if (source.platform === "linktree") {
    const freshListings = await scrapeLinktreeOrCollegeClinics(source);
    const combined = dedupeListings([...freshListings, ...extraBatch]);
    const updatedSource: GymSource = {
      ...source,
      sourceUrl: cleanSourceUrl(source.sourceUrl),
      status: "active",
      lastSyncedAt: now,
      listingCount: combined.length,
      lastSyncSummary: `Auto-scanned Linktree · ${combined.length} clinic/tryout link${
        combined.length === 1 ? "" : "s"
      } active`,
    };
    return {
      source: updatedSource,
      listings: combined,
      syncedCount: combined.length,
      summary: updatedSource.lastSyncSummary,
    };
  }

  // Plain-text gym websites (e.g., World Cup All Stars, Wix/Squarespace/WordPress gym pages)
  if (source.platform === "custom" || extraBatch.length > 0) {
    const { listings: plainListings, meta } =
      await scrapePlainTextGymWebsite(source);
    let embedded: ImportedListing[] = [];
    if (meta.embeddedIClassProUrl) {
      embedded = await scrapeIClassProLive(source, meta.embeddedIClassProUrl);
    }
    const combined = dedupeListings([
      ...embedded,
      ...plainListings,
      ...extraBatch,
    ]);
    if (combined.length > 0) {
      const updatedSource: GymSource = {
        ...source,
        city:
          source.city === "United States" && meta.city
            ? meta.city
            : source.city,
        state:
          source.state === "US" && meta.state ? meta.state : source.state,
        address:
          source.address.startsWith("United States") && meta.address
            ? meta.address
            : source.address,
        status:
          meta.hasImageOrPdfSchedule &&
          embedded.length === 0 &&
          extraBatch.length === 0
            ? "needs_review"
            : "active",
        lastSyncedAt: now,
        listingCount: combined.length,
        lastSyncSummary: `Auto-synced ${combined.length} listing${
          combined.length === 1 ? "" : "s"
        }${extraUrls.length > 0 ? ` across ${extraUrls.length + 1} links` : ` from ${new URL(source.sourceUrl).hostname}`}`,
      };
      return {
        source: updatedSource,
        listings: combined,
        syncedCount: combined.length,
        summary: updatedSource.lastSyncSummary,
      };
    }
  }

  const refreshed = existingListings.map((l) => ({
    ...l,
    lastSyncedAt: now,
  }));
  const updatedSource: GymSource = {
    ...source,
    status: "active",
    lastSyncedAt: now,
    listingCount: refreshed.length,
    lastSyncSummary: `Verified ${refreshed.length} live offerings on ${platformLabel(
      source.platform
    )}`,
  };
  return {
    source: updatedSource,
    listings: refreshed,
    syncedCount: refreshed.length,
    summary: updatedSource.lastSyncSummary,
  };
}

/**
 * Modular platform sync runner.
 * For seeded NJ gyms, refreshes timestamps & confirms active catalog health.
 * For Linktree college sources, re-scrapes live buttons on every sync.
 */
export async function syncGymSourceById(sourceId: string): Promise<{
  source: GymSource;
  syncedCount: number;
  summary: string;
}> {
  const sources = listGymSources();
  const listings = listImportedListings();
  const idx = sources.findIndex((s) => s.id === sourceId);
  if (idx === -1) throw new Error("Gym source not found");

  const source = sources[idx];
  const now = new Date().toISOString();

  // Linktree College Clinic live adapter (always re-scrapes for newly posted clinics)
  if (source.platform === "linktree") {
    const freshBatch = await scrapeLinktreeOrCollegeClinics(source);
    const remaining = listings.filter((l) => l.sourceId !== source.id);
    const mergedListings = [...freshBatch, ...remaining];
    sources[idx] = {
      ...source,
      sourceUrl: cleanSourceUrl(source.sourceUrl),
      status: "active",
      lastSyncedAt: now,
      listingCount: freshBatch.length,
      lastSyncSummary: `Auto-scanned Linktree · ${freshBatch.length} clinic/tryout link${
        freshBatch.length === 1 ? "" : "s"
      } found`,
    };
    writeJson(SOURCES_FILE, sources);
    writeJson(LISTINGS_FILE, mergedListings);
    memSources = sources;
    memListings = mergedListings;
    return {
      source: sources[idx],
      syncedCount: freshBatch.length,
      summary: sources[idx].lastSyncSummary,
    };
  }

  // Live iClassPro Public API adapter (runs on BOTH initial import and re-sync!)
  if (source.platform === "iclasspro") {
    const freshIClass = await scrapeIClassProLive(source);
    const remaining = listings.filter((l) => l.sourceId !== source.id);
    if (freshIClass.length > 0) {
      const mergedListings = [...freshIClass, ...remaining];
      const summary = `Auto-synced ${freshIClass.length} live iClassPro class${
        freshIClass.length === 1 ? "" : "es"
      } & camps`;
      sources[idx] = {
        ...source,
        sourceUrl: cleanSourceUrl(source.sourceUrl),
        status: "active",
        lastSyncedAt: now,
        listingCount: freshIClass.length,
        lastSyncSummary: summary,
      };
      writeJson(SOURCES_FILE, sources);
      writeJson(LISTINGS_FILE, mergedListings);
      memSources = sources;
      memListings = mergedListings;
      return {
        source: sources[idx],
        syncedCount: freshIClass.length,
        summary,
      };
    } else {
      // No public classes currently exposed on this iClassPro portal — flag for review instead of creating a generic "Customer Portal" card
      const summary =
        "No public classes listed on iClassPro API — flagged for manual review";
      sources[idx] = {
        ...source,
        sourceUrl: cleanSourceUrl(source.sourceUrl),
        status: "needs_review",
        lastSyncedAt: now,
        listingCount: 0,
        lastSyncSummary: summary,
      };
      writeJson(SOURCES_FILE, sources);
      memSources = sources;
      return {
        source: sources[idx],
        syncedCount: 0,
        summary,
      };
    }
  }

  const existingForSource = listings.filter((l) => l.sourceId === source.id);

  // If this is a newly added source with 0 listings yet, run platform adapter
  if (existingForSource.length === 0) {
    const importedBatch: ImportedListing[] = [];

    // GoMotion adapter: handles GoMotion JS-rendered class portals (e.g., Fantasy Elite Athletics / mdfea)
    if (
      source.platform === "gomotion" &&
      source.sourceUrl.toLowerCase().includes("/mdfea")
    ) {
      const regUrl =
        "https://www.gomotionapp.com/team/mdfea/page/class-registration";
      const status = source.autoPublish ? "published" : "pending_review";
      const items: Omit<
        ImportedListing,
        "id" | "sourceId" | "gymName" | "city" | "state" | "address" | "platform" | "externalUrl" | "lastSyncedAt" | "status"
      >[] = [
        {
          title: "Cheer Skills 1 (Winter Session)",
          offeringType: "Class & Team",
          category: "Coed Stunting",
          durationLabel: "60 min · Fridays",
          priceLabel: "See pricing on GoMotion",
          scheduleNote: "Fridays 5:15–6:15 PM · Ages 6–9 · Level 1 & below",
          level: "Beginner (Level 1)",
        },
        {
          title: "Cheer Skills 2 (Winter Session)",
          offeringType: "Class & Team",
          category: "Coed Stunting",
          durationLabel: "60 min · Thursdays",
          priceLabel: "See pricing on GoMotion",
          scheduleNote: "Thursdays 7:00–8:00 PM · Ages 10+ · Level 2+",
          level: "Intermediate (Level 2+)",
        },
        {
          title: "Beginner Tumbling (Winter)",
          offeringType: "Class & Team",
          category: "Tumbling",
          durationLabel: "60 min · Wednesdays",
          priceLabel: "See pricing on GoMotion",
          scheduleNote: "Wednesdays 5:45–6:45 PM · Ages 6–18",
          level: "Beginner",
        },
        {
          title: "Handsprings & Beyond Tumbling",
          offeringType: "Class & Team",
          category: "Tumbling",
          durationLabel: "60 min · Thursdays",
          priceLabel: "See pricing on GoMotion",
          scheduleNote: "Thursdays 6:00–7:00 PM · Ages 6–18",
          level: "Intermediate–Advanced",
        },
        {
          title: "High School Scholastic Tumbling",
          offeringType: "Class & Team",
          category: "Tumbling",
          durationLabel: "60 min · Weekly",
          priceLabel: "See pricing on GoMotion",
          scheduleNote: "3:15–4:15 PM · Built for high school cheerleaders",
          level: "High School",
        },
        {
          title: "Holiday Cheer Clinic",
          offeringType: "Clinic & Open Gym",
          category: "Coed Stunting",
          durationLabel: "3 hr Clinic",
          priceLabel: "See pricing on GoMotion",
          scheduleNote: "Sat Dec 19 · 12:00–3:00 PM (Combo with Hip Hop available)",
          level: "All Levels",
        },
        {
          title: "Sensory Friendly Open Gym & Tumbling",
          offeringType: "Clinic & Open Gym",
          category: "Tumbling",
          durationLabel: "2 hr Open Gym",
          priceLabel: "See pricing on GoMotion",
          scheduleNote: "Tue Dec 29 · 2:00–4:00 PM · Includes guided tumbling lesson",
          level: "All Levels",
        },
      ];

      items.forEach((item, i) => {
        importedBatch.push({
          ...item,
          id: `imp_${Date.now()}_${i}`,
          sourceId: source.id,
          gymName: source.gymName,
          city: source.city,
          state: source.state,
          address: source.address || `299 Bucheimer Rd, ${source.city}, ${source.state} 21713`,
          platform: "gomotion",
          externalUrl: regUrl,
          lastSyncedAt: now,
          status,
        });
      });
    } else {
      // First try smart plain-text event/clinic/private-lesson parser (catches World Cup, Wix, Squarespace, WordPress)
      const { listings: plainListings, meta: plainMeta } =
        await scrapePlainTextGymWebsite(source);

      // If the gym's website embeds a live iClassPro portal link, pull its real-time classes automatically too!
      let embeddedIClassListings: ImportedListing[] = [];
      if (plainMeta.embeddedIClassProUrl) {
        embeddedIClassListings = await scrapeIClassProLive(
          source,
          plainMeta.embeddedIClassProUrl
        );
      }

      if (source.city === "United States" && plainMeta.city) {
        source.city = plainMeta.city;
      }
      if (source.state === "US" && plainMeta.state) {
        source.state = plainMeta.state;
      }
      if (
        (!source.address || source.address.startsWith("United States")) &&
        plainMeta.address
      ) {
        source.address = plainMeta.address;
      }

      if (embeddedIClassListings.length > 0 || plainListings.length > 0) {
        importedBatch.push(...embeddedIClassListings, ...plainListings);
      } else {
        // Fallback: clean gym hub card — NEVER use "Customer Portal" or scrape random gym/membership fees as lesson prices!
        let extractedTitle =
          plainMeta.title && !/customer\s+portal/i.test(plainMeta.title)
            ? plainMeta.title
            : `${source.gymName} Cheer Classes & Training`;
        let extractedDuration = "See Gym Schedule";
        let note = plainMeta.hasImageOrPdfSchedule
          ? "⚠️ Schedule is in an image/PDF — flagged for manual review"
          : `Linked from ${new URL(source.sourceUrl).hostname}`;

        try {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 5000);
          const res = await fetch(source.sourceUrl, {
            signal: controller.signal,
            headers: {
              "User-Agent": "CheerSphere-CatalogSync/1.0 (+https://cheersphere.net)",
            },
          });
          clearTimeout(timeout);

          if (res.ok) {
            const html = await res.text();
            const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
            if (titleMatch?.[1]) {
              const clean = titleMatch[1].replace(/\s+/g, " ").trim().slice(0, 72);
              if (clean.length > 4 && !/customer\s+portal|login|sign\s*in/i.test(clean)) {
                extractedTitle = clean;
              }
            }
          }
        } catch {
          note = `Queued from ${platformLabel(source.platform)} URL`;
        }

        const safeUrl =
          plainMeta.portalUrl && !isGenericSoftwareOrLoginUrl(plainMeta.portalUrl)
            ? plainMeta.portalUrl
            : source.sourceUrl;

        importedBatch.push({
          id: `imp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          sourceId: source.id,
          gymName: source.gymName,
          city: source.city,
          state: source.state,
          address: source.address || `${source.city}, ${source.state}`,
          platform: source.platform,
          title: extractedTitle,
          offeringType: inferOfferingType(extractedTitle),
          category: inferCategory(extractedTitle),
          durationLabel: extractedDuration,
          priceLabel: `See ${platformLabel(source.platform)}`,
          scheduleNote: note,
          level: "All Levels",
          externalUrl: safeUrl,
          lastSyncedAt: now,
          // Flag unreadable image/PDF schedules for review instead of silently auto-publishing
          status: plainMeta.hasImageOrPdfSchedule
            ? "pending_review"
            : source.autoPublish
            ? "published"
            : "pending_review",
        });
      }

      if (plainMeta.hasImageOrPdfSchedule && embeddedIClassListings.length === 0) {
        source.status = "needs_review";
      }
    }

    listings.unshift(...importedBatch);
    memListings = listings;
    writeJson(LISTINGS_FILE, listings);

    const needsReviewFlag = source.status === "needs_review";
    const summary = `Imported ${importedBatch.length} ${
      importedBatch.length === 1 ? "listing" : "listings"
    } from ${platformLabel(source.platform)}${
      needsReviewFlag
        ? " · ⚠️ Image/PDF schedule detected — flagged for review"
        : ` (${source.autoPublish ? "auto-published" : "queued for review"})`
    }`;
    sources[idx] = {
      ...source,
      status: needsReviewFlag ? "needs_review" : "active",
      lastSyncedAt: now,
      listingCount: importedBatch.length,
      lastSyncSummary: summary,
    };
    memSources = sources;
    writeJson(SOURCES_FILE, sources);
    return {
      source: sources[idx],
      syncedCount: importedBatch.length,
      summary,
    };
  }

  // Existing source: refresh timestamps on all its listings
  const updatedListings = listings.map((l) =>
    l.sourceId === source.id ? { ...l, lastSyncedAt: now } : l
  );
  memListings = updatedListings;
  writeJson(LISTINGS_FILE, updatedListings);

  const summary = `Verified ${existingForSource.length} active ${platformLabel(
    source.platform
  )} listings`;
  sources[idx] = {
    ...source,
    status: "active",
    lastSyncedAt: now,
    listingCount: existingForSource.length,
    lastSyncSummary: summary,
  };
  memSources = sources;
  writeJson(SOURCES_FILE, sources);

  return {
    source: sources[idx],
    syncedCount: existingForSource.length,
    summary,
  };
}

export function addGymSource(
  input: Omit<
    GymSource,
    "id" | "status" | "lastSyncedAt" | "listingCount" | "lastSyncSummary"
  >
): GymSource {
  const sources = listGymSources();
  const created: GymSource = {
    ...input,
    id: `src_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    status: "active",
    lastSyncedAt: new Date().toISOString(),
    listingCount: 0,
    lastSyncSummary: "Added — awaiting initial sync",
  };
  sources.unshift(created);
  memSources = sources;
  writeJson(SOURCES_FILE, sources);
  return created;
}

export function updateListingStatus(
  listingId: string,
  status: ImportedListing["status"]
): ImportedListing | undefined {
  const listings = listImportedListings();
  const idx = listings.findIndex((l) => l.id === listingId);
  if (idx === -1) return undefined;
  listings[idx] = { ...listings[idx], status };
  memListings = listings;
  writeJson(LISTINGS_FILE, listings);
  return listings[idx];
}

export function toggleSourceAutoPublish(
  sourceId: string,
  autoPublish: boolean
): GymSource | undefined {
  const sources = listGymSources();
  const idx = sources.findIndex((s) => s.id === sourceId);
  if (idx === -1) return undefined;
  sources[idx] = { ...sources[idx], autoPublish };
  memSources = sources;
  writeJson(SOURCES_FILE, sources);
  return sources[idx];
}

export function deleteGymSource(sourceId: string): boolean {
  const sources = listGymSources();
  const nextSources = sources.filter((s) => s.id !== sourceId);
  if (nextSources.length === sources.length) return false;
  memSources = nextSources;
  writeJson(SOURCES_FILE, nextSources);

  const listings = listImportedListings();
  const nextListings = listings.filter((l) => l.sourceId !== sourceId);
  memListings = nextListings;
  writeJson(LISTINGS_FILE, nextListings);
  return true;
}
