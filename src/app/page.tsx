import { Landing } from "@/components/site/landing";
import { COURTS, VENUE } from "@/lib/venue";

export default function Home() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SportsActivityLocation",
    name: VENUE.name,
    address: VENUE.address,
    telephone: VENUE.phone,
    openingHours: "Mo-Su 06:00-24:00",
    amenityFeature: COURTS.map((c) => ({ "@type": "LocationFeatureSpecification", name: c.name })),
  };
  return (
    <>
      <Landing />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </>
  );
}
