// Winzige Server-Komponente, die ein JSON-LD-Objekt in einem Script-Tag ausgibt.
// Sicher: `data` ist immer unser eigenes Objekt (kein Nutzer-HTML).
export default function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }} />;
}
