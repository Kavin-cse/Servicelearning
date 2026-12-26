import { PublicTour } from "./public-tour";
import { getPublicRoomAvailability } from "@/lib/public-tour-data";
import Link from "next/link";
import {
  ArrowUpRight,
  Building2,
  Check,
  Coffee,
  Compass,
  Dumbbell,
  MapPin,
  Shirt,
  Sparkles,
  Utensils,
  WashingMachine,
  Wifi,
  Zap,
} from "lucide-react";
import { landingData } from "@/lib/landing";
import { money } from "@/lib/format";

const amenityIcons = {
  meals: Utensils,
  snacks: Coffee,
  wifi: Wifi,
  power: Zap,
  gym: Dumbbell,
  "washing-machines": WashingMachine,
  "drying-area": Shirt,
};

const galleryCards = [
  {
    src: "/tour/scenes/room-2sh-1600.webp",
    mobileSrc: "/tour/scenes/room-2sh-960.webp",
    title: "2-sharing residence",
    subtitle: "Teak beds, wardrobes, study corner & natural light",
    tag: "Concept render",
    featured: true,
  },
  {
    src: "/tour/scenes/room-3sh-1600.webp",
    mobileSrc: "/tour/scenes/room-3sh-960.webp",
    title: "3-sharing residence",
    subtitle: "Balanced layout with personal storage & overhead lofts",
    tag: "Concept render",
    featured: false,
  },
  {
    src: "/tour/scenes/lobby-1600.webp",
    mobileSrc: "/tour/scenes/lobby-960.webp",
    title: "Reception lobby & lift",
    subtitle: "Walnut-slat entry wall, marble floor & elevator access",
    tag: "Concept render",
    featured: false,
  },
  {
    src: "/tour/scenes/corridor-1600.webp",
    mobileSrc: "/tour/scenes/corridor-960.webp",
    title: "Residential corridors",
    subtitle: "Bright daylight passageways with laminated wooden doors",
    tag: "Concept render",
    featured: false,
  },
];

const rooftopSpaces = [
  {
    icon: Dumbbell,
    title: "Top-floor shared gym",
    detail: "Dedicated workout area included with every stay.",
  },
  {
    icon: WashingMachine,
    title: "Four washing machines",
    detail: "Shared laundry floor to keep weekdays effortless.",
  },
  {
    icon: Shirt,
    title: "Covered drying area",
    detail: "Ventilated shared terrace line for everyday laundry.",
  },
];

export default async function PublicLanding() {
  const [{ amenities, notices }, availability] = await Promise.all([
    landingData(),
    getPublicRoomAvailability(),
  ]);
  const vacancies = availability.totalConfiguredBeds > 0;
  const summaries = availability.floors.flatMap((f) => f.sharingSummaries);
  const phone = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "";
  const whatsapp = /^[1-9][0-9]{9,14}$/.test(phone)
    ? `https://wa.me/${phone}?text=${encodeURIComponent("Hi, I would like to enquire about a bed at Unistay Boys PG, Kanmanike. Please share availability and move-in details.")}`
    : null;
  return (
    <div className="landing">
      <header className="landing-header">
        <div className="landing-header-inner">
          <Link href="/" className="brand">
            <span className="brand-mark">
              <Building2 size={21} strokeWidth={1.85} />
            </span>
            <span className="brand-text">
              <span className="brand-name">UniStay</span>
              <small>BOYS PG · KANMANIKE</small>
            </span>
          </Link>
          <nav aria-label="Public navigation">
            <a href="#included">Amenities</a>
            <a href="#rooms">Rooms & rent</a>
            <a href="#tour">Virtual tour</a>
            <a href="#location">Location</a>
            <Link href="/login" className="button secondary small-button">
              Staff sign in <ArrowUpRight size={14} />
            </Link>
          </nav>
        </div>
      </header>
      <main id="main">
        <section className="landing-hero">
          <div className="hero-copy">
            <p className="eyebrow">
              <span className="eyebrow-rule" aria-hidden="true" />
              <MapPin size={13} /> KANMANIKE, BENGALURU
            </p>
            <h1>
              A calm place
              <br />
              to settle in.
              <br />
              <em>Room to grow.</em>
            </h1>
            <p className="hero-description">
              Thoughtfully managed, all-inclusive shared living with daily
              meals, unlimited internet, power, laundry and gym access under one
              predictable rent.
            </p>
            <div className="hero-actions">
              <a href="#rooms" className="button primary">
                View rooms & rent <ArrowUpRight size={16} />
              </a>
              <a href="#tour" className="button secondary">
                <Compass size={16} /> Explore the PG
              </a>
            </div>
            <div className="availability-pill">
              <span className={vacancies ? "live-dot" : "offline-dot"} />
              <span>
                {vacancies
                  ? `${availability.totalFreeBeds} beds available right now · live availability`
                  : "Contact staff for current bed availability"}
              </span>
            </div>
            <div className="hero-facts">
              <span>
                <Check size={14} /> Three meals + snacks
              </span>
              <span>
                <Check size={14} /> Wi-Fi & power included
              </span>
              <span>
                <Check size={14} /> Gym & laundry access
              </span>
            </div>
          </div>
          <figure className="hero-visual">
            <div className="hero-media-frame">
              <picture>
                <source
                  media="(max-width: 640px)"
                  srcSet="/tour/scenes/exterior-960.webp"
                />
                <img
                  src="/tour/scenes/exterior-1600.webp"
                  alt="Illustrative concept render of Unistay Boys PG stone and wood-louver exterior in Kanmanike, Bengaluru"
                  width="1344"
                  height="756"
                  fetchPriority="high"
                />
              </picture>
              <div className="hero-glass-card">
                <span className="hero-glass-icon">
                  <Sparkles size={17} />
                </span>
                <div>
                  <strong>
                    {vacancies
                      ? `${availability.totalFreeBeds} free / ${availability.totalConfiguredBeds} beds`
                      : "All-inclusive residence"}
                  </strong>
                  <small>
                    {vacancies
                      ? "Updated directly from property records"
                      : "2-sharing & 3-sharing · Kanmanike"}
                  </small>
                </div>
              </div>
            </div>
            <figcaption>
              <strong>UNISTAY BOYS PG · RESIDENCE EXTERIOR</strong>
              <span>Illustrative concept render · actual photos soon</span>
            </figcaption>
          </figure>
        </section>

        <section id="included" className="landing-band included-band">
          <div className="landing-section">
            <div className="section-title">
              <div>
                <p className="eyebrow">
                  <span className="eyebrow-rule" aria-hidden="true" />
                  ONE RENT. EVERYDAY ESSENTIALS.
                </p>
                <h2>All-inclusive. All taken care of.</h2>
              </div>
              <p>
                Less to organise each month, more time for work, study and rest.
              </p>
            </div>
            <div className="amenities-grid">
              {amenities.map((a, idx) => {
                const Icon =
                  amenityIcons[a.slug as keyof typeof amenityIcons] ?? Check;
                return (
                  <article
                    key={a.slug}
                    className={`amenity-card ${idx === 0 ? "is-featured" : ""}`}
                  >
                    <span className="amenity-icon">
                      <Icon size={20} strokeWidth={1.85} />
                    </span>
                    <div>
                      <h3>{a.name}</h3>
                      <p>{a.description}</p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section id="rooms" className="landing-section">
          <div className="section-title">
            <div>
              <p className="eyebrow">
                <span className="eyebrow-rule" aria-hidden="true" />
                YOUR SPACE, YOUR PACE
              </p>
              <h2>Pick the sharing that suits you.</h2>
            </div>
            <p>
              Transparent monthly rent per bed. Every plan includes our full set
              of daily essentials.
            </p>
          </div>
          {!vacancies && (
            <p className="rate-note rate-banner">
              Guide prices shown below. Live rates and availability are
              temporarily unavailable; confirm with the warden.
            </p>
          )}
          <div className="rent-grid">
            {[2, 3].map((sharing) => {
              const rows = summaries.filter((v) => v.sharing === sharing);
              const row = rows[0];
              const freeCount = rows.reduce((sum, v) => sum + v.freeBeds, 0);
              const rate = row
                ? row.rentPerBed
                : vacancies
                  ? null
                  : sharing === 2
                    ? 12000
                    : 9000;
              return (
                <article
                  className={`rent-card ${sharing === 2 ? "is-primary" : ""}`}
                  key={sharing}
                >
                  <div className="rent-card-top">
                    <span className="rent-tier">
                      {sharing === 2 ? "QUIETER OPTION" : "VALUE OPTION"}
                    </span>
                    <span
                      className={`badge ${row && freeCount > 0 ? "vacant" : "occupied"}`}
                    >
                      {row
                        ? `${freeCount} ${freeCount === 1 ? "bed" : "beds"} available`
                        : "Enquire for availability"}
                    </span>
                  </div>
                  <h3>{sharing}-sharing</h3>
                  <p className="rent-price">
                    <span className="tabular-nums">
                      {rate === null ? "Enquire" : money(rate)}
                    </span>
                    <small>per bed / month</small>
                  </p>
                  <p className="rent-subtitle">
                    {sharing === 2
                      ? "Extra personal space with dedicated study corner."
                      : "Balanced shared living designed for a steady routine."}
                  </p>
                  <ul>
                    <li>
                      <Check size={15} /> Three meals daily + 5:30 PM snacks
                    </li>
                    <li>
                      <Check size={15} /> Unlimited internet & power included
                    </li>
                    <li>
                      <Check size={15} /> Personal cupboard & shared gym access
                    </li>
                    <li>
                      <Check size={15} /> Four washing machines & drying terrace
                    </li>
                  </ul>
                  <a
                    className={`button ${sharing === 2 ? "primary" : "secondary"}`}
                    href={whatsapp ?? "#location"}
                    target={whatsapp ? "_blank" : undefined}
                    rel="noopener noreferrer"
                  >
                    Enquire for {sharing}-sharing <ArrowUpRight size={16} />
                  </a>
                </article>
              );
            })}
          </div>
          <p className="rate-note">
            Availability changes as beds are allocated. Confirm the bed, deposit
            and move-in arrangements directly with staff.
          </p>
        </section>

        <section id="tour" className="tour-band" aria-label="Explore rooms">
          <div className="landing-section tour-band-head">
            <div className="section-title">
              <div>
                <p className="eyebrow">
                  <span className="eyebrow-rule" aria-hidden="true" />
                  INTERACTIVE WALKTHROUGH
                </p>
                <h2>Explore rooms by floor.</h2>
              </div>
              <a className="text-link" href="#availability">
                Jump to availability <ArrowUpRight size={15} />
              </a>
            </div>
          </div>
          <PublicTour availability={availability} whatsapp={whatsapp} />
        </section>

        <section id="spaces" className="landing-section gallery-section">
          <div className="section-title">
            <div>
              <p className="eyebrow">
                <span className="eyebrow-rule" aria-hidden="true" />
                INTERIORS & SHARED SPACES
              </p>
              <h2>Get to know the place.</h2>
            </div>
            <p>
              Illustrative concept renders. Actual property photographs coming
              soon.
            </p>
          </div>
          <div className="gallery-grid">
            {galleryCards.map((item) => (
              <figure
                key={item.src}
                className={item.featured ? "is-featured" : ""}
              >
                <div className="gallery-media">
                  <picture>
                    <source
                      media="(max-width: 640px)"
                      srcSet={item.mobileSrc}
                    />
                    <img
                      src={item.src}
                      alt={`${item.title} — illustrative concept render, not an actual property photograph`}
                      width="1344"
                      height="756"
                      loading="lazy"
                    />
                  </picture>
                  <span className="gallery-tag">{item.tag}</span>
                </div>
                <figcaption>
                  <strong>{item.title}</strong>
                  <span>{item.subtitle}</span>
                </figcaption>
              </figure>
            ))}
          </div>
          <div className="rooftop-strip" aria-label="Additional top-floor amenities">
            {rooftopSpaces.map(({ icon: Icon, title, detail }) => (
              <div className="rooftop-item" key={title}>
                <span className="rooftop-icon">
                  <Icon size={18} strokeWidth={1.85} />
                </span>
                <div>
                  <strong>{title}</strong>
                  <small>{detail}</small>
                </div>
              </div>
            ))}
          </div>
        </section>

        {notices.length > 0 && (
          <section className="landing-band notices-band">
            <div className="landing-section">
              <div className="section-title">
                <div>
                  <p className="eyebrow">
                    <span className="eyebrow-rule" aria-hidden="true" />
                    FROM THE UNISTAY TEAM
                  </p>
                  <h2>Public notices</h2>
                </div>
              </div>
              <div className="public-notices">
                {notices.map((n) => (
                  <article
                    className={`panel notice-card ${n.pinned ? "is-pinned" : ""}`}
                    key={n.id}
                  >
                    <small className="tabular-nums">
                      {n.pinned ? "Pinned · " : ""}
                      {new Date(n.created_at).toLocaleDateString("en-IN", {
                        timeZone: "Asia/Kolkata",
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </small>
                    <h3>{n.title}</h3>
                    <p className="plain-text">{n.body}</p>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}

        <section
          id="location"
          tabIndex={-1}
          className="landing-section location-wrap"
        >
          <div className="location-card">
            <div className="location-copy">
              <p className="eyebrow">
                <span className="eyebrow-rule" aria-hidden="true" />
                COME SAY HELLO
              </p>
              <h2>
                Your next home,
                <br />
                in Kanmanike.
              </h2>
              <p className="location-address">
                Unistay Boys PG · Kanmanike, Bengaluru, Karnataka
              </p>
              <p className="location-note">
                The map opens the locality. Confirm the exact property pin and
                visit timing with staff before dropping by.
              </p>
              {!whatsapp && (
                <p className="location-note">
                  Online WhatsApp enquiries activate once the property contact
                  number is confirmed.
                </p>
              )}
            </div>
            <div className="location-actions">
              {whatsapp && (
                <a
                  className="button location-primary"
                  href={whatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Enquire on WhatsApp <ArrowUpRight size={16} />
                </a>
              )}
              <a
                className="button location-secondary"
                href="https://www.google.com/maps?q=Kanmanike%2C%20Bengaluru"
                target="_blank"
                rel="noopener noreferrer"
              >
                <MapPin size={16} /> View on Google Maps
              </a>
            </div>
          </div>
        </section>
      </main>
      <footer className="landing-footer">
        <div className="landing-footer-inner">
          <span className="brand">
            <span className="brand-mark small-mark">
              <Building2 size={17} strokeWidth={1.85} />
            </span>
            <span className="brand-text">
              <span className="brand-name">UniStay</span>
              <small>BOYS PG · KANMANIKE</small>
            </span>
          </span>
          <div className="footer-links">
            <a href="#included">Amenities</a>
            <a href="#rooms">Rooms & rent</a>
            <a href="#tour">Virtual tour</a>
            <a href="#spaces">Spaces</a>
          </div>
          <Link href="/login" className="footer-staff-link">
            Staff workspace <ArrowUpRight size={13} />
          </Link>
        </div>
      </footer>
    </div>
  );
}
